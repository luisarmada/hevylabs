import {day,minute,fail} from './storage.mjs'
import {provider} from './provider.mjs'
import {historyTemplates,exerciseHistory} from '../history.cjs'
import {changedExercises,dailySummary} from '../workout-changes.cjs'
import {customExercise,catalogue,templates} from '../custom-exercise.cjs'
import {restoreLinks} from '../restore-links.cjs'
import {pinDemo} from '../hevy-demos.cjs'
import {routineRoute} from '../routine-export.cjs'
import {loadImages} from '../exercise-images.cjs'

export async function body(req,max=16384){
  let length=0
  const parts=[]
  for await(const chunk of req.body??[]){
    length+=chunk.length
    if(length>max) fail(413,'size')
    parts.push(chunk)
  }
  return new Response(new Blob(parts)).text()
}

async function json(req,max){
  const data=await body(req,max)
  try{return JSON.parse(data)}catch{fail(400,'invalid')}
}

async function links(db,user){
  const data=await db.read(user,'links')??{ids:{}}
  user.custom=new Map()
  for(const [name,id] of Object.entries(data.ids)){
    const exercise=templates.get(name)
    if(exercise && !data.inactive?.includes(name)) user.custom.set(name,{id,unit:exercise.exercise_type==='duration'?'s':'reps'})
  }
  user.links={
    read:()=>new Map(Object.entries(data.ids)),
    verify:items=>verifyLinks(db,user,data,items),
    routine:()=>data.routine,
    save(name,id){
      data.ids[name]=id
      if(data.inactive) data.inactive=data.inactive.filter(n=>n!==name)
      return db.write(user,'links',data)
    },
    saveRoutine(value){
      data.routine=value
      return db.write(user,'links',data)
    }
  }
}

// Each Worker request reloads links from D1. Keep incompatible IDs for future
// checks, but exclude them from history and daily results until verified again.
async function verifyLinks(db,user,data,items){
  const saved=user.links.read()
  user.custom.clear()
  if(!items || !saved.size) return
  user.savedLinks=saved
  restoreLinks(user,items)
  const inactive=[...saved.keys()].filter(name=>!user.custom.has(name))
  if(JSON.stringify(inactive)===JSON.stringify(data.inactive??[])) return
  if(user.owner){
    // A confirmed write already holds the account lease.
    data.inactive=inactive
    return db.write(user,'links',data)
  }
  await db.exclusive(user,async()=>{
    // A routine save or relink could have completed during the catalogue scan.
    const current=await db.read(user,'links')
    if(JSON.stringify(current?.ids)!==JSON.stringify(data.ids)) fail(409,'changed')
    await db.write(user,'links',{...current,inactive})
  })
}

async function custom(user,skill,action,send){
  if(!templates.has(skill)) fail(404,'custom')
  const library=await catalogue(send)
  if(!library.items) fail(library.status,'catalogue')
  await user.links.verify(library.items)
  return customExercise(user,skill,action,send,library.items)
}

async function routine(db,user,send,action,data){
  const key='preview:'+user.sid
  if(action==='save'){
    const row=await db.sql('SELECT payload FROM previews WHERE id=? AND expires>?',user.sid,Date.now()).first()
    if(!row) fail(409,'changed')
    user.routineDraft=db.open(key,row.payload)
    if(user.routineDraft.token!==data?.token) fail(409,'changed')
    // Consume before calling Hevy so a lost response cannot replay writes.
    if(!await db.run('DELETE FROM previews WHERE id=? AND payload=?',user.sid,row.payload)) fail(409,'changed')
  }
  user.noteBatch=3
  const result=await routineRoute(user,action==='status'?'status':action==='save',data,send)
  if(result.status===200 && user.routineDraft){
    const draft=user.routineDraft
    await db.run('INSERT OR REPLACE INTO previews(id,payload,expires) VALUES(?,?,?)',user.sid,db.seal(key,draft),draft.until)
  }
  return Response.json(result.body,{status:result.status})
}

export async function api(req,env,db,user,route,url,request){
  const {send,verify}=provider(env,db,user,request)
  const reply=(data,status=200)=>Response.json(data,{status})
  if(Date.now()-user.checked>5*minute) await verify()
  if(route==='GET /api/connection') return reply({tag:user.tag})
  if(route==='GET /api/images'){
    const cached=await db.read(user,'images')
    if(cached) return reply(cached)
    const result=await loadImages(path=>send('/exercise_templates'+path))
    if(result.status!==200) fail(result.status,'images')
    await db.write(user,'images',result.images,30*minute)
    return reply(result.images)
  }
  const skill=url.searchParams.get('skill')
  if(route==='GET /api/history'){
    if(!historyTemplates.has(skill)) await links(db,user)
    const result=await exerciseHistory(user,skill,send)
    return reply(result.record??{error:'history'},result.status)
  }
  if(route==='GET /api/session'){
    await links(db,user)
    if(user.links.read().size) await user.links.verify((await catalogue(send)).items)
    const daily=dailySummary(await db.read(user,'daily'),user)
    return reply({configured:true,connected:true,tag:user.tag,account:user.account,daily,username:user.username,
      historySkills:[...historyTemplates.keys(),...user.custom.keys()]})
  }
  if(route==='GET /api/daily/changes'){
    const snapshot=await db.read(user,'daily')
    if(!snapshot||snapshot.checkedAt!==Number(url.searchParams.get('checkedAt'))) return reply({names:null})
    await links(db,user)
    return reply({names:await changedExercises(snapshot,user,send)})
  }
  if(route==='POST /api/daily'){
    const data=await json(req,8192)
    if(data===null){
      await db.run("DELETE FROM records WHERE account=? AND kind='daily'",user.account)
      return reply({saved:true})
    }
    await links(db,user)
    const {qualified,targets}=data
    const matches=new Map([...historyTemplates,...user.custom])
    if(!Array.isArray(qualified)||qualified.length>150||qualified.some(n=>!matches.has(n))
      ||!Array.isArray(targets)||targets.length!==8||targets.some(n=>!Number.isInteger(n)||n<1||n>9999)) fail(400,'invalid')
    const checkedAt=Date.now()
    const since=Number.isSafeInteger(data.started)&&data.started<=checkedAt&&data.started>checkedAt-3600000?data.started:null
    const ids=Object.fromEntries([...matches].map(([name,m])=>[name,String(m.id)]))
    await db.write(user,'daily',{checkedAt,since,qualified,targets,templates:ids},2*day)
    return reply({saved:true,checkedAt})
  }
  if(route==='GET /api/routine/status'){
    await links(db,user)
    return routine(db,user,send,'status')
  }
  if(route==='GET /api/custom'){
    await links(db,user)
    const result=await custom(user,skill,'preview',send)
    return reply(result.body??{error:'custom'},result.status)
  }
  if(req.method!=='POST') fail(404,'route')
  const data=route.startsWith('POST /api/routine/')?await json(req):null
  return db.exclusive(user,async()=>{
    await links(db,user)
    if(route==='POST /api/routine/preview'||route==='POST /api/routine/save'){
      return routine(db,user,send,url.pathname.split('/').pop(),data)
    }
    if(route==='POST /api/custom'){
      const action=url.searchParams.get('action')
      if(!['create','link'].includes(action)) fail(400,'action')
      const result=await custom(user,skill,action,send)
      if(result.body?.linked){
        try{await pinDemo(send,skill,user.custom.get(skill).id)}
        catch(e){if(e.status===401) throw e
          result.body.notePending=true}
      }
      return reply(result.body??{error:'custom'},result.status)
    }
    if(route==='POST /api/demos/sync'){
      const cursor=Number(url.searchParams.get('cursor'))
      if(!Number.isSafeInteger(cursor)||cursor<0) fail(400,'cursor')
      const library=await catalogue(send)
      if(!library.items) fail(library.status,'catalogue')
      await user.links.verify(library.items)
      const list=[...user.custom].slice(cursor,cursor+5)
      let added=0
      for(const [name,{id}] of list) if(await pinDemo(send,name,id)) added++
      const next=cursor+list.length
      return reply({added,checked:list.length,next:next<user.custom.size?next:null})
    }
    fail(404,'route')
  })
}
