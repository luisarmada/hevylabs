const {test}=require('node:test')
const assert=require('node:assert/strict')
const {skilltreeServer}=require('../server.cjs')

const fs=require('node:fs')
function tempLinks(t){
  const directory=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'skilltree-links-'))
  t.after(()=>fs.rmSync(directory,{recursive:true,force:true}))
  return directory
}
async function fixture(t,request,configured=true,linkDirectory=tempLinks(t)){
  const server=skilltreeServer({id:'client',secret:configured?'private':undefined,request,linkDirectory})
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const origin='http://localhost:'+server.address().port
  // Use the assigned port for transport and the configured origin for browser headers.
  const http=require('node:http')
  function call(path,cookie='',method='GET',source='http://localhost:3000',tag='',data=path==='/auth/login'?'notice=1':''){
    return new Promise((resolve,reject)=>{
      const req=http.request(origin+path,{hostname:'127.0.0.1',method,headers:{host:'localhost:3000',cookie,origin:source,'X-Skilltree-Session':tag}},res=>{
        let body=''
        res.on('data',chunk=>body+=chunk)
        res.on('end',()=>resolve({status:res.statusCode,body,location:res.headers.location,
          cookie:res.headers['set-cookie']?.at(-1)}))
      })
      req.on('error',reject)
      req.end(data)
    })
  }
  async function login(){
    const start=await call('/auth/login','','POST')
    assert.equal(start.status,303)
    const auth=new URL(start.location)
    assert.equal(auth.origin+auth.pathname,'https://hevy.com/oauth/authorize')
    assert.equal(auth.searchParams.get('redirect_uri'),'http://localhost:3000/oauth/callback')
    assert.equal(auth.searchParams.get('client_id'),'client')
    assert.ok(!start.location.includes('private'))
    const state=auth.searchParams.get('state')
    assert.ok(state)
    return {callback:'/oauth/callback?state='+state,cookie:start.cookie.split(';')[0]}
  }
  return {call,login}
}
test('HTTP saves recover partial writes and keep the same routine across a restart',async t=>{
  const dir=tempLinks(t)
  const {historyTemplates}=require('../history.cjs')
  const items=Array.from(historyTemplates.values(),({id})=>({id,is_custom:false}))
  items.push({id:'79EF4E4F',type:'duration',is_custom:false})
  const folders=[],pins=[],writes=[]
  let stored,failNote=true,failUpdate=true
  const request=async(url,opts)=>{
    if(url.endsWith('/token')) return Response.json({access_token:'token',refresh_token:'refresh',expires_in:3600,user_id:'account'})
    const {pathname,searchParams}=new URL(url)
    const path=pathname.slice(3)
    const data=opts.body&&JSON.parse(opts.body)
    if(data) writes.push([opts.method,path])
    // Simulate missing thumbnails and a failed image lookup on reconnect.
    if(path.startsWith('/exercise_templates/')) return new Response(null,{status:502})
    if(path==='/exercise_templates'){
      if(!data) return Response.json({page_count:1,exercise_templates:items})
      const item={id:'custom',is_custom:true,title:data.exercise.title,type:'duration'}
      items.push(item)
      return new Response(null,{status:204})
    }
    if(path==='/routine_folders'){
      if(!data) return Response.json({page_count:1,routine_folders:folders})
      folders.push({...data.routine_folder,id:21})
      return Response.json(folders[0],{status:201})
    }
    if(path==='/pinned_notes'){
      if(!data) return Response.json({page_count:1,pinned_notes:pins.filter(n=>n.exercise_template_id===searchParams.get('exercise_template_id'))})
      pins.push(data.pinned_note)
      if(failNote){failNote=false;return Response.json({error:'unavailable'},{status:502})}
      return Response.json(data.pinned_note,{status:201})
    }
    if(path==='/routines'||path==='/routines/rr'){
      if(!data) return Response.json(path==='/routines'?{page_count:1,routines:stored?[stored]:[]}:{routine:stored})
      if(opts.method==='PUT' && failUpdate){failUpdate=false;return Response.json({error:'Invalid request body'},{status:400})}
      stored={...data.routine,id:'rr'}
      return Response.json({routine:stored},{status:opts.method==='POST'?201:200})
    }
    throw Error('Unexpected endpoint '+path)
  }
  async function connect(){
    const {call,login}=await fixture(t,request,true,dir)
    const {callback,cookie}=await login()
    const sid=(await call(callback+'&code=test',cookie)).cookie.split(';')[0]
    const {tag}=JSON.parse((await call('/api/session',sid)).body)
    return (action,data)=>call('/api/routine/'+action,sid,'POST',undefined,tag,JSON.stringify(data))
  }
  let post=await connect()
  const names=['Pull-up','Pistol squat','Pike hold','Glute bridge','Inverted row','Push-up','Knee raise','Side plank','Hyperextension']
  async function review(){
    const res=await post('preview',{names})
    assert.equal(res.status,200)
    return JSON.parse(res.body)
  }
  const commit=({token})=>post('save',{token,choices:names,confirm:true,confirmExercises:true})
  const initial=await review()
  assert.equal(writes.length,0)
  assert.equal(initial.rows[2].kind,'create')
  const partial=await commit(initial)
  assert.equal(partial.status,502)
  assert.equal(JSON.parse(partial.body).error,'notes')
  assert.equal(stored,undefined)
  const retry=await review()
  assert.equal(retry.rows[2].kind,'linked')
  const double=await Promise.all([commit(retry),commit(retry)])
  assert.deepEqual(double.map(r=>r.status).sort(),[200,409])
  assert.equal(stored.notes,retry.notes)
  assert.match(stored.notes,/\n\nWarm-up .*\n/)
  assert.match(stored.notes,/\n\nWhen to progress\n• Strength/)
  assert.equal(stored.folder_id,21)
  assert.equal(stored.exercises[3].exercise_template_id,'custom')
  post=await connect()
  names[0]='Chin-up'
  const update=await review()
  assert.equal(update.update,true)
  assert.equal(update.rows[2].kind,'linked')
  assert.equal((await commit(update)).status,400)
  assert.equal(stored.exercises[1].exercise_template_id,historyTemplates.get('Pull-up').id)
  assert.equal((await commit(await review())).status,200)
  assert.equal(stored.exercises[1].exercise_template_id,historyTemplates.get('Chin-up').id)
  assert.equal(stored.notes,initial.notes)
  assert.deepEqual(writes,[['POST','/exercise_templates'],['POST','/routine_folders'],['POST','/pinned_notes'],
    ['POST','/routines'],['PUT','/routines/rr'],['PUT','/routines/rr']])
})

test('static allowlist, setup and same-origin guards',async t=>{
  const {call}=await fixture(t,null,false)
  assert.equal((await call('/')).status,200)
  for(const path of ['/.env','/server.cjs','/docs/development.md','/../.env']){
    assert.equal((await call(path)).status,404)
  }
  assert.equal((await call('/auth/login','','POST')).location,'/?login=setup')
  assert.equal((await call('/auth/login','','POST','https://other.example')).status,403)
  assert.equal((await call('/api/check','','POST')).status,401)
})
test('state is tied to the initiating browser and consumed on denial',async t=>{
  const {call,login}=await fixture(t,null)
  const {callback,cookie}=await login()
  assert.equal((await call(callback+'&code=abc')).location,'/?login=invalid')
  assert.equal((await call(callback+'bad&code=abc',cookie)).location,'/?login=invalid')
  assert.equal((await call(callback+'&error=access_denied',cookie)).location,'/?login=cancelled')
  assert.equal((await call(callback+'&code=abc',cookie)).location,'/?login=invalid')
})
test('OAuth, single-use refresh, template probe and sign-out',async t=>{
  const grants=[]
  let checks=0
  const {call,login}=await fixture(t,async(url,options)=>{
    if(url==='https://hevy.com/api/token'){
      const fields=Object.fromEntries(options.body)
      assert.equal(fields.client_secret,'private')
      grants.push(fields.grant_type)
      if(fields.code==='abc') return Response.json({access_token:'first',refresh_token:'rotate',expires_in:10,username:'sam',user_id:'123'})
      assert.equal(fields.refresh_token,'rotate')
      await new Promise(resolve=>setTimeout(resolve,30))
      return Response.json({access_token:'second',refresh_token:'rotated',expires_in:3600})
    }
    assert.equal(url,'https://api.hevyapp.com/v1/exercise_templates/1B2B1E7C')
    assert.equal(options.headers.Authorization,'Bearer second')
    return Response.json({id:'1B2B1E7C',thumbnail_url:[undefined,null,'https://example.org/photo'][checks++]})
  })
  const {callback,cookie}=await login()
  const result=await call(callback+'&code=abc',cookie)
  assert.equal(result.location,'/?login=ok')
  assert.match(result.cookie,/HttpOnly.*SameSite=Lax/)
  assert.equal((await call(callback+'&code=abc',cookie)).location,'/?login=invalid')
  const session=result.cookie.split(';')[0]
  const outcomes=await Promise.all([1,2,3].map(()=>call('/api/check',session,'POST')))
  assert.deepEqual(grants,['authorization_code','refresh_token'])
  assert.deepEqual(outcomes.map(r=>JSON.parse(r.body).thumbnail).sort(),['empty','missing','present'])
  const {account,tag,daily,...details}=JSON.parse((await call('/api/session',session)).body)
  assert.ok(account && tag && daily===null)
  assert.deepEqual(details,{configured:true,connected:true,username:'sam',historySkills:[...require('../history.cjs').historyTemplates.keys()]})
  assert.equal((await call('/auth/logout',session,'POST')).location,'/?login=out')
  assert.equal((await call('/api/check',session,'POST')).status,401)
})
test('authenticated history exposes only the summary and ignores image aliases',async t=>{
  const {call,login}=await fixture(t,async(url,options)=>{
    if(url.endsWith('/token'))return Response.json({access_token:'a',refresh_token:'r',expires_in:3600})
    assert.equal(options.headers.Authorization,'Bearer a')
    assert.ok(url.startsWith('https://api.hevyapp.com/v1/exercise_history/1B2B1E7C?'))
    return Response.json({exercise_history:[{exercise_template_id:'1B2B1E7C',workout_id:'sensitive',
      workout_start_time:new Date(Date.now()-5000).toISOString(),reps:12,set_type:'normal'}]})
  })
  const path='/api/history?skill=Pull-up'
  assert.equal((await call(path)).status,401)
  const {callback,cookie}=await login()
  const session=(await call(callback+'&code=abc',cookie)).cookie.split(';')[0]
  assert.equal((await call('/api/history?skill=Pike%20hold',session)).status,404)
  const result=await call(path,session)
  assert.equal(result.status,200)
  assert.equal(JSON.parse(result.body)['All time'].best.value,12)
  assert.ok(!result.body.includes('sensitive'))
})

test('custom exercises require confirmation, avoid duplicates and restore confirmed links by account and template ID',async t=>{
  const catalogue=[]
  const directory=tempLinks(t)
  const pins=[]
  let userId='one'
  const request=async(url,options)=>{
    if(url.endsWith('/token')) return Response.json({access_token:'abc',refresh_token:'def',expires_in:3600,username:'sam',user_id:userId})
    if(url.includes('/pinned_notes?')) return Response.json({page_count:1,pinned_notes:pins})
    if(url.endsWith('/pinned_notes')){
      pins.push(JSON.parse(options.body).pinned_note)
      return Response.json(pins.at(-1))
    }
    if(url.includes('/exercise_history/custom-id?')) return Response.json({exercise_history:[]})
    if(url.includes('/exercise_history/different-id?')) return Response.json({exercise_history:[]})
    if(options.method==='POST'){
      assert.equal(url,'https://api.hevyapp.com/v1/exercise_templates')
      assert.equal(options.headers.Authorization,'Bearer abc')
      const {exercise}=JSON.parse(options.body)
      assert.equal(exercise.title,'Pike hold')
      assert.equal(exercise.exercise_type,'duration')
      catalogue.push({title:exercise.title,type:exercise.exercise_type,id:'custom-id',is_custom:true})
      return Response.json({id:'custom-id'})
    }
    return Response.json({exercise_templates:catalogue,page_count:1})
  }
  let {call,login}=await fixture(t,request,true,directory)
  async function connect(){
    const {callback,cookie}=await login()
    const token=(await call(callback+'&code=abc',cookie)).cookie.split(';')[0]
    await call('/api/session',token)
    return token
  }
  const path='/api/custom?skill=Pike%20hold'
  const history='/api/history?skill=Pike%20hold'
  const session=await connect()
  const post=(url,cookie=session)=>call(url+'&action=create',cookie,'POST')
  assert.equal((await post(path,'')).status,401)
  assert.equal((await post('/api/custom?skill=Pull-up')).status,404)
  assert.equal((await post('/api/custom?skill=Unknown')).status,404)
  assert.equal(JSON.parse((await call(path,session)).body).existing,false)
  assert.equal(catalogue.length,0)
  assert.equal((await post(path)).status,200)
  assert.equal(pins.length,1)
  assert.equal(pins[0].exercise_template_id,'custom-id')
  const tag=JSON.parse((await call('/api/session',session)).body).tag
  const sync=()=>call('/api/demos/sync',session,'POST',undefined,tag)
  assert.deepEqual(JSON.parse((await sync()).body),{checked:1,added:0})
  pins.length=0
  assert.deepEqual(JSON.parse((await sync()).body),{checked:1,added:1})
  assert.equal(JSON.parse((await call(history,session)).body)['All time'].unit,'s')
  await call('/auth/logout',session,'POST')
  ;({call,login}=await fixture(t,request,true,directory))
  const restored=await connect()
  assert.ok(JSON.parse((await call('/api/session',restored)).body).historySkills.includes('Pike hold'))
  assert.equal((await call(history,restored)).status,200)
  userId='two'
  const next=await connect()
  assert.equal((await call(history,next)).status,404)
  assert.equal((await post(path,next)).status,409)
  assert.equal(JSON.parse((await call(path,next)).body).existing,true)
  assert.equal((await call(path+'&action=link',next,'POST')).status,200)
  assert.equal((await call(history,next)).status,200)
  assert.equal(catalogue.length,1)
  assert.equal((await call(history,await connect())).status,200)
  const nextTag=JSON.parse((await call('/api/session',next)).body).tag
  const daily={qualified:['Pike hold'],targets:Array(8).fill(5)}
  assert.equal((await call('/api/daily',next,'POST',undefined,nextTag,JSON.stringify(daily))).status,200)
  catalogue[0].type='bodyweight_reps'
  assert.equal((await call(history,await connect())).status,404)
  catalogue[0].type='duration'
  catalogue[0].id='different-id'
  assert.equal((await call(history,await connect())).status,404)
  pins.length=0
  assert.equal((await post(path,next)).status,409)
  assert.equal(pins.length,0)
  assert.equal((await call(history,next)).status,404)
  assert.equal((await call(path+'&action=link',next,'POST')).status,200)
  assert.equal(pins[0].exercise_template_id,'different-id')
  assert.equal(JSON.parse((await call('/api/session',next)).body).daily,null)
  assert.equal((await call(history,next)).status,200)
  for(const file of fs.readdirSync(directory)){
    assert.ok(!fs.readFileSync(require('node:path').join(directory,file),'utf8').includes('custom-id'))
  }
})
test('notice, privacy, session-bound deletion, account isolation and revocation',async t=>{
  const dir=tempLinks(t)
  let user='first', revoked=false
  const {call,login}=await fixture(t,async(url,opts)=>{
    if(url.endsWith('/token')){
      if(revoked) return Response.json({error:'invalid_grant'},{status:400})
      return Response.json({access_token:'access',refresh_token:'refresh',expires_in:3600,user_id:user,username:user})
    }
    if(revoked) return new Response(null,{status:401})
    if(opts.method==='POST') return Response.json({id:'my-template'})
    return Response.json({page_count:1,exercise_templates:[]})
  },true,dir)
  assert.equal((await call('/privacy')).status,200)
  assert.equal((await call('/auth/login','','POST',undefined,'','')).status,400)
  const session=async c=>JSON.parse((await call('/api/session',c)).body)
  async function connect(){
    const {callback,cookie}=await login()
    return (await call(callback+'&code=abc',cookie)).cookie.split(';')[0]
  }
  const a=await connect(),b=await connect()
  const {tag}=await session(a)
  const post=(url,body='')=>call(url,a,'POST',undefined,tag,body)
  const create='/api/custom?skill=Pike%20hold&action=create'
  assert.equal((await post(create)).status,200)
  assert.equal((await post('/api/daily',JSON.stringify({targets:[10,5,3,1,30,15,10,5],qualified:['Pull-up']}))).status,200)
  assert.deepEqual((await session(b)).daily.qualified,['Pull-up'])
  user='second'
  const other=await connect()
  assert.equal((await call(create,other,'POST')).status,200)
  assert.equal(fs.readdirSync(dir).length,2)
  assert.equal((await call('/auth/disconnect',b,'POST',undefined,tag)).status,401)
  assert.equal((await post('/auth/disconnect')).status,200)
  assert.equal((await session(a)).connected,false)
  assert.equal((await session(b)).connected,false)
  assert.equal((await session(other)).connected,true)
  assert.equal(fs.readdirSync(dir).length,1)
  user='first'
  const fresh=await connect()
  assert.equal((await session(fresh)).daily,null)
  revoked=true
  assert.equal((await call('/api/check',other,'POST')).status,401)
  assert.equal((await session(other)).connected,false)
  assert.equal(fs.readdirSync(dir).length,1)
  assert.equal((await call('/api/check',fresh,'POST')).status,401)
  assert.equal(fs.readdirSync(dir).length,0)
})
test('temporary provider failure leaves the connection intact and a 429 pauses requests',async t=>{
  let code=503,calls=0
  const {call,login}=await fixture(t,async url=>{
    if(url.endsWith('/token'))return Response.json({access_token:'a',refresh_token:'r',expires_in:3600,user_id:'one'})
    calls++
    return new Response(null,{status:code})
  })
  const {callback,cookie}=await login()
  const session=(await call(callback+'&code=abc',cookie)).cookie.split(';')[0]
  assert.equal((await call('/api/check',session,'POST')).status,503)
  code=429
  assert.equal((await call('/api/check',session,'POST')).status,429)
  assert.equal((await call('/api/check',session,'POST')).status,429)
  assert.equal(calls,2)
  assert.ok(JSON.parse((await call('/api/session',session)).body).connected)
})
test('expired links are removed and unrelated files are untouched',t=>{
  const {linkStore,purgeExpired}=require('../custom-links.cjs')
  const path=require('node:path')
  const directory=tempLinks(t)
  const store=linkStore(directory,{userId:'one'},'local-test')
  store.save('Pike hold','example')
  const file=path.join(directory,store.key+'.json')
  assert.equal(store.read().get('Pike hold'),'example')
  const old=new Date(Date.now()-31*86400000)
  fs.utimesSync(file,old,old)
  const keep=path.join(directory,'unrelated.json')
  fs.writeFileSync(keep,'{}')
  fs.utimesSync(keep,old,old)
  purgeExpired(directory)
  assert.equal(fs.existsSync(file),false)
  assert.equal(fs.existsSync(keep),true)
})
test('login attempts are limited and the private storage path is never served',async t=>{
  const {call}=await fixture(t,null)
  for(let i=0;i<20;i++)assert.equal((await call('/auth/login','','POST')).status,303)
  assert.equal((await call('/auth/login','','POST')).status,429)
  assert.equal((await call('/.skilltree-links/example.json')).status,404)
})
test('encrypted login and daily checks survive restarts, refresh once and sign out durably',async t=>{
  const dir=tempLinks(t)
  let refreshes=0,probes=0,status=200
  const request=async(url,options)=>{
    if(url.endsWith('/token')){
      if(options.body.get('grant_type')==='refresh_token'){
        assert.equal(options.body.get('refresh_token'),'private-refresh')
        refreshes++
        return Response.json({access_token:'new-token',refresh_token:'new-refresh',expires_in:3600})
      }
      return Response.json({user_id:'account-private',username:'private-name',access_token:'private-token',refresh_token:'private-refresh',expires_in:15})
    }
    assert.equal(options.headers.Authorization,'Bearer new-token')
    if(url.includes('/workouts/events?')) return Response.json({page:1,page_count:0,events:[]})
    assert.ok(url.endsWith('/exercise_templates/1B2B1E7C'))
    probes++
    return new Response(null,{status})
  }
  const initial=await fixture(t,request,true,dir)
  const start=await initial.login()
  const response=await initial.call(start.callback+'&code=demo',start.cookie)
  assert.match(response.cookie,/Max-Age=2592000; HttpOnly/)
  const cookie=response.cookie.split(';')[0]
  const state=async api=>JSON.parse((await api.call('/api/session',cookie)).body)
  const {tag}=await state(initial)
  const result=await initial.call('/api/daily',cookie,'POST',undefined,tag,JSON.stringify({
    started:Date.now(),targets:[10,5,3,1,30,15,10,5],qualified:['Pull-up']
  }))
  assert.equal(result.status,200)
  const file=require('node:path').join(dir,fs.readdirSync(dir)[0])
  const disk=fs.readFileSync(file,'utf8')
  for(const value of ['private-name','account-private','private-token','private-refresh','Pull-up',cookie.split('=')[1]]) assert.ok(!disk.includes(value))
  const restarted=await fixture(t,request,true,dir)
  const states=await Promise.all([state(restarted),state(restarted)])
  for(const data of states){
    assert.equal(data.connected,true)
    assert.equal(data.tag,tag)
    assert.deepEqual(data.daily.qualified,['Pull-up'])
    assert.ok(!JSON.stringify(data).includes('new-token'))
  }
  assert.equal(probes,1)
  assert.equal(refreshes,1)
  const check=await restarted.call('/api/daily/changes?checkedAt='+states[0].daily.checkedAt,cookie,'GET',undefined,tag)
  assert.deepEqual(JSON.parse(check.body),{names:[]})
  const again=await fixture(t,request,true,dir)
  status=503
  assert.equal((await again.call('/api/session',cookie)).status,503)
  status=200
  assert.equal((await state(again)).connected,true)
  assert.equal(refreshes,1)
  await again.call('/auth/logout',cookie,'POST')
  assert.equal((await state(await fixture(t,request,true,dir))).connected,false)
})

test('revocation during restore removes all persistent sessions before returning cached results',async t=>{
  const dir=tempLinks(t)
  let revoked=false
  const request=async()=>revoked?Response.json({error:'invalid_grant'},{status:401}):
    Response.json({user_id:'one',access_token:'old',refresh_token:'r',expires_in:3600})
  const api=await fixture(t,request,true,dir)
  const cookies=[]
  for(let i=0;i<2;i++){
    const {callback,cookie}=await api.login()
    cookies.push((await api.call(callback+'&code=ok',cookie)).cookie.split(';')[0])
  }
  revoked=true
  const restored=await fixture(t,request,true,dir)
  assert.equal((await restored.call('/api/session',cookies[0])).status,401)
  assert.equal(JSON.parse((await restored.call('/api/session',cookies[1])).body).connected,false)
  assert.deepEqual(fs.readdirSync(dir),[])
})

test('incremental checks isolate new movements and rescan edits, deletions or incomplete responses',async()=>{
  const {changedExercises}=require('../workout-changes.cjs')
  const {historyTemplates}=require('../history.cjs')
  const session={custom:new Map([['Pike hold',{id:'custom'}]])}
  const snapshot={since:10000,templates:Object.fromEntries([...historyTemplates].map(([name,item])=>[name,String(item.id)]))}
  const run=(events,count=1)=>changedExercises(snapshot,session,async()=>Response.json({page:1,page_count:count,events}))
  const time='2026-01-01T00:00:00Z'
  const workout={created_at:time,updated_at:time,exercises:[{exercise_template_id:historyTemplates.get('Pull-up').id}]}
  assert.deepEqual(await run([]),['Pike hold'])
  assert.deepEqual(await run([{type:'updated',workout}]),['Pike hold','Pull-up'])
  assert.equal(await run([{type:'updated',workout:{...workout,updated_at:'2026-01-02T00:00:00Z'}}]),null)
  assert.equal(await run([{type:'deleted'}]),null)
  assert.equal(await run([],2),null)
  assert.equal(await run([{type:'updated',workout:{}}]),null)
})

test('only active sessions restore and expired daily records are purged independently',t=>{
  const {linkStore,purgeExpired}=require('../custom-links.cjs')
  const dir=tempLinks(t)
  const store=linkStore(dir,{userId:'u'},'test')
  store.saveSession('current',{until:Date.now()+60000})
  store.saveSession('old',{until:Date.now()-1})
  store.saveDaily({checkedAt:Date.now()-49*3600000,qualified:['Pull-up']})
  const restored=[]
  purgeExpired(dir,'test',key=>restored.push(key))
  assert.deepEqual(restored,['current'])
  assert.equal(store.daily(),null)
})
