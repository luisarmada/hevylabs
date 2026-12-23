import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Miniflare,Response,convertV4MiniflareOptions} from 'miniflare'
import {historyTemplates} from '../history.cjs'
import routine from '../public/routine.js'

const origin='https://skilltree.example'
const config=JSON.parse(await readFile('wrangler.json'))
async function fixture(t){
  const items=[...historyTemplates.values()].map(({id})=>({id,is_custom:false,thumbnail_url:'https://images.example/'+id}))
  items.push({id:'79EF4E4F',type:'duration',is_custom:false})
  const pins=[],routines=[],folders=[],writes=[]
  const state={refresh:0,revoked:false}
  async function mock(req){
    const url=new URL(req.url)
    if(url.hostname==='hevy.com'){
      const form=new URLSearchParams(await req.text())
      if(form.has('refresh_token')){
        state.refresh++
        if(state.revoked) return Response.json({error:'invalid_grant'},{status:400})
      }
      return Response.json({access_token:'private-token'+state.refresh,refresh_token:'private-refresh'+state.refresh,
        expires_in:form.get('code')==='renew'?1:3600,user_id:form.get('code'),username:'private-user'})
    }
    assert.equal(url.hostname,'api.hevyapp.com')
    const path=url.pathname.slice(3)
    if(state.revoked) return new Response(null,{status:401})
    const data=req.method==='GET'?null:await req.json()
    if(data) writes.push(req.method+' '+path)
    const list=obj=>Response.json({page_count:1,...obj})
    if(path.startsWith('/exercise_history/')) return list({exercise_history:[]})
    if(path.startsWith('/exercise_templates/')) return Response.json(items[0])
    if(path==='/exercise_templates'){
      if(!data){
        if(state.catalogueDown) return new Response(null,{status:503})
        const page=Number(url.searchParams.get('page'))
        return Response.json({page_count:6,exercise_templates:page===1?items:[]})
      }
      const item={id:'custom-'+items.length,is_custom:true,title:data.exercise.title,type:data.exercise.exercise_type}
      items.push(item)
      return new Response(null,{status:204})
    }
    if(path==='/routine_folders'){
      if(!data) return list({routine_folders:folders})
      folders.push({id:12,...data.routine_folder})
      return Response.json(folders[0])
    }
    if(path==='/pinned_notes'){
      if(!data) return list({pinned_notes:pins.filter(p=>p.exercise_template_id===url.searchParams.get('exercise_template_id'))})
      pins.push(data.pinned_note)
      return Response.json(data.pinned_note)
    }
    if(path==='/routines'||path==='/routines/rr'){
      if(!data && path==='/routines') return list({routines})
      if(data) routines[0]={id:'rr',...data.routine}
      return Response.json({routine:routines[0]})
    }
    throw Error('Unexpected '+path)
  }
  const mf=new Miniflare(convertV4MiniflareOptions({
    modules:true,scriptPath:'.wrangler/bundle/worker.js',compatibilityDate:config.compatibility_date,
    compatibilityFlags:config.compatibility_flags,d1Databases:['DB'],outboundService:mock,
    bindings:{HEVY_ORIGIN:origin,HEVY_ENABLED:'true',HEVY_CLIENT_ID:'test',HEVY_CLIENT_SECRET:'secret',HEVY_STORAGE_KEY:'x'.repeat(48)}
  }))
  t.after(()=>mf.dispose())
  const db=await mf.getD1Database('DB')
  const schema=await readFile('migrations/0001_skilltree.sql','utf8')
  for(const sql of schema.replace(/^--.*$/gm,'').match(/CREATE TRIGGER[\s\S]*?END;|CREATE [^;]+;/g)) await db.prepare(sql).run()
  const call=(path,cookie='',tag='',body,site=origin)=>mf.dispatchFetch(origin+path,{
    method:body===undefined?'GET':'POST',redirect:'manual',headers:{cookie,origin:site,'X-Skilltree-Session':tag},
    body:typeof body==='string'?body:JSON.stringify(body)})
  async function login(code){
    const login=await call('/auth/login','','','notice=1&consent=yes')
    assert.equal(login.status,303,await login.text())
    const state=new URL(login.headers.get('location')).searchParams.get('state')
    const callback='/oauth/callback?state='+state+'&code='+code
    const key=login.headers.get('set-cookie').split(';')[0]
    const result=await call(callback,key)
    assert.equal(result.headers.get('location'),'/?login=ok',await result.text())
    assert.equal((await call(callback,key)).headers.get('location'),'/?login=invalid')
    const cookie=result.headers.getSetCookie().find(c=>c.startsWith('__Host-skilltree_session='))
    assert.match(cookie,/HttpOnly; SameSite=Lax; Max-Age=2592000; Secure/)
    const sid=cookie.split(';')[0]
    const session=await (await call('/api/session',sid)).json()
    assert.equal(session.connected,true,JSON.stringify(session))
    return (path,body)=>call(path,sid,session.tag,body)
  }
  return {login,call,db,writes,state,pins,items,mf}
}

test('consent, account isolation, caching, logout and cascading deletion',async t=>{
  const {call,login,db,mf}=await fixture(t)
  assert.equal((await call('/auth/login','','','notice=1')).status,400)
  assert.equal((await call('/auth/login','','','notice=1','https://other.example')).status,403)
  // Hyphens keep fixture IDs distinguishable from random Base64 payloads.
  const a=await login('user-alice'),b=await login('user-bob')
  const daily={qualified:['Pull-up'],targets:Array(8).fill(5)}
  assert.equal((await a('/api/daily',daily)).status,200)
  assert.equal((await (await b('/api/session')).json()).daily,null)
  assert.equal((await a('/api/images')).status,200)
  for(const table of ['sessions','records']){
    const rows=await db.prepare('SELECT * FROM '+table).all()
    assert.doesNotMatch(JSON.stringify(rows.results),/private-|user-alice|user-bob|Pull-up|images\.example/)
  }
  await a('/auth/logout','')
  assert.equal((await a('/api/connection')).status,401)
  const c=await login('user-alice'),d=await login('user-alice')
  assert.deepEqual((await (await c('/api/session')).json()).daily.qualified,daily.qualified)
  assert.equal((await c('/auth/disconnect','')).status,200)
  assert.equal((await d('/api/connection')).status,401)
  assert.equal((await b('/api/connection')).status,200)
  assert.equal(await db.prepare('SELECT count(*) FROM records').first('count(*)'),0)
  await db.prepare('UPDATE sessions SET expires=1').run()
  await (await mf.getWorker()).scheduled()
  assert.equal(await db.prepare('SELECT count(*) FROM sessions').first('count(*)'),0)
})

test('parallel refresh, history, rate guard and provider revocation',async t=>{
  const {login,db,state}=await fixture(t)
  const a=await login('renew')
  const results=await Promise.all(Array.from({length:4},()=>a('/api/history?skill=Pull-up')))
  assert.deepEqual(results.map(r=>r.status),[200,200,200,200])
  assert.equal(state.refresh,1)
  await db.prepare("UPDATE limits SET hits=900 WHERE scope='app'").run()
  assert.equal((await a('/api/history?skill=Pull-up')).status,429)
  await db.prepare('DELETE FROM limits').run()
  state.revoked=true
  assert.equal((await a('/api/history?skill=Pull-up')).status,401)
  assert.equal(await db.prepare('SELECT count(*) FROM accounts').first('count(*)'),0)
})

test('a changed tracking type disables the saved link across Worker requests',async t=>{
  const {login,items,pins,writes}=await fixture(t)
  const a=await login('alice')
  const path='/api/custom?skill=Pike%20hold'
  const history='/api/history?skill=Pike%20hold'
  const daily={qualified:['Pike hold'],targets:Array(8).fill(5)}
  assert.equal((await a(path+'&action=create','')).status,200)
  const item=items.at(-1)
  assert.equal((await a('/api/daily',daily)).status,200)
  item.type='bodyweight_reps'
  const session=await (await a('/api/session')).json()
  assert.ok(!session.historySkills.includes('Pike hold'))
  assert.equal((await a(history)).status,404)
  assert.equal((await a('/api/daily',daily)).status,400)
  pins.length=writes.length=0
  assert.equal((await a(path+'&action=create','')).status,409)
  assert.deepEqual(writes,[])
  item.type='duration'
  assert.ok((await (await a('/api/session')).json()).historySkills.includes('Pike hold'))
  assert.equal((await a(history)).status,200)
})

test('a same-name replacement needs explicit linking and never receives the old achievement',async t=>{
  const {login,items,pins,writes}=await fixture(t)
  const a=await login('alice')
  const path='/api/custom?skill=Pike%20hold'
  assert.equal((await a(path+'&action=create','')).status,200)
  const item=items.at(-1)
  assert.equal((await a('/api/daily',{qualified:['Pike hold'],targets:Array(8).fill(5)})).status,200)
  item.id='replacement'
  pins.length=writes.length=0
  assert.equal((await a(path+'&action=create','')).status,409)
  assert.deepEqual(writes,[])
  assert.equal((await a('/api/history?skill=Pike%20hold')).status,404)
  assert.equal((await (await a(path)).json()).existing,true)
  assert.equal((await a(path+'&action=link','')).status,200)
  assert.deepEqual(pins.map(pin=>pin.exercise_template_id),['replacement'])
  const session=await (await a('/api/session')).json()
  assert.ok(session.historySkills.includes('Pike hold'))
  assert.ok(!session.daily?.qualified.includes('Pike hold'))
})

test('catalogue failures prevent note writes and a retry reuses the confirmed exercise',async t=>{
  const {login,state,pins,writes}=await fixture(t)
  const a=await login('alice')
  const path='/api/custom?skill=Pike%20hold&action=create'
  assert.equal((await a(path,'')).status,200)
  const original=pins[0].exercise_template_id
  pins.length=writes.length=0
  state.catalogueDown=true
  assert.equal((await a(path,'')).status,503)
  assert.deepEqual(writes,[])
  state.catalogueDown=false
  assert.equal((await a(path,'')).status,200)
  assert.equal((await a(path,'')).status,200)
  assert.deepEqual(writes,['POST /pinned_notes'])
  assert.equal(pins[0].exercise_template_id,original)
})

test('custom exercise, multi-request routine create and update, no replay or duplicate notes',async t=>{
  const {login,writes,pins}=await fixture(t)
  const a=await login('alice')
  assert.equal((await a('/api/custom?skill=Pike%20hold&action=create','')).status,200)
  const names=routine.plan(new Set(),{}).flatMap(b=>b.rows.map(r=>r.name))
  let rounds=0
  for(const updated of [false,true]){
    const draft=await (await a('/api/routine/preview',{names})).json()
    assert.ok(draft.token,JSON.stringify(draft))
    const data={token:draft.token,choices:names,confirm:true,confirmExercises:true}
    for(;;){
      const result=await a('/api/routine/save',data)
      const body=await result.json()
      assert.equal(result.status,200,JSON.stringify(body))
      assert.equal((await a('/api/routine/save',data)).status,409)
      if(!body.continueToken){
        assert.equal(body.updated,updated)
        break
      }
      data.token=body.continueToken
      assert.ok(++rounds<18)
    }
  }
  assert.ok(rounds>0)
  assert.deepEqual(writes.filter(w=>w.includes('/routines')),['POST /routines','PUT /routines/rr'])
  assert.equal(new Set(pins.map(p=>p.exercise_template_id)).size,pins.length)
  let next=0,checked=0
  do{
    const page=await (await a('/api/demos/sync?cursor='+next,'')).json()
    assert.equal(page.added,0)
    checked+=page.checked
    next=page.next
  }while(next)
  assert.equal(checked,pins.length)
  assert.ok((await (await a('/api/session')).json()).historySkills.includes('Pike hold'))
})
test('ten separate accounts scan all verified histories concurrently',async t=>{
  const {login,db}=await fixture(t)
  const accounts=await Promise.all(Array.from({length:10},(_,i)=>login('user-'+i)))
  await Promise.all(accounts.map(async a=>{
    for(const name of historyTemplates.keys()){
      const result=await a('/api/history?skill='+encodeURIComponent(name))
      assert.equal(result.status,200)
      assert.ok((await result.json())['All time'])
    }
  }))
  assert.equal(await db.prepare("SELECT sum(hits) AS total FROM limits WHERE scope='app'").first('total'),accounts.length*historyTemplates.size)
})
