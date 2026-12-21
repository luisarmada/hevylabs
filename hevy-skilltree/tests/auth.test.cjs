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
  let userId='one'
  const request=async(url,options)=>{
    if(url.endsWith('/token')) return Response.json({access_token:'abc',refresh_token:'def',expires_in:3600,username:'sam',user_id:userId})
    if(url.includes('/exercise_history/custom-id?')) return Response.json({exercise_history:[]})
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
  catalogue[0].type='bodyweight_reps'
  assert.equal((await call(history,await connect())).status,404)
  catalogue[0].type='duration'
  catalogue[0].id='different-id'
  assert.equal((await call(history,await connect())).status,404)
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
  assert.equal((await session(await connect())).daily,null)
  revoked=true
  assert.equal((await call('/api/check',other,'POST')).status,401)
  assert.equal((await session(other)).connected,false)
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
  const old=new Date(Date.now()-8*86400000)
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
