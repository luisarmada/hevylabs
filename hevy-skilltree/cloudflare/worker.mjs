import {store,random,minute,day,fail,prune} from './storage.mjs'
import {exchange,provider} from './provider.mjs'
import {api,body} from './api.mjs'

function configured(env){
  return !!(env.HEVY_CLIENT_ID && env.HEVY_CLIENT_SECRET && env.HEVY_STORAGE_KEY?.length>=32 &&
    env.HEVY_ENABLED==='true' && env.HEVY_ORIGIN)
}

async function routeRequest(req,env,request,headers){
  const url=new URL(req.url)
  if(!/^\/(api|auth|oauth)\//.test(url.pathname)) fail(404,'route')
  if(env.HEVY_ORIGIN && url.origin!==env.HEVY_ORIGIN) fail(403,'host')
  if(req.method==='POST' && req.headers.get('Origin')!==url.origin) fail(403,'origin')
  if(!['GET','POST'].includes(req.method)) fail(405,'method')
  const route=req.method+' '+url.pathname
  const redirect=location=>new Response(null,{status:303,headers:{location}})
  const signedOut=()=>Response.json({connected:false,configured:configured(env),historySkills:[],username:null})
  const jar=Object.fromEntries((req.headers.get('Cookie')||'').split(/; */).map(s=>s.split('=')))
  const prefix=url.protocol==='https:'?'__Host-skilltree_':'skilltree_'
  function cookie(name,value,age){
    headers.append('Set-Cookie',prefix+name+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+
      (url.protocol==='https:'?'; Secure':''))
  }
  const token=jar[prefix+'session']
  if(route==='GET /api/session' && (!token||!configured(env))) return signedOut()
  if(!configured(env) && !['POST /auth/disconnect','POST /auth/logout'].includes(route)) fail(503,'setup')
  if(!env.HEVY_STORAGE_KEY||!env.HEVY_CLIENT_ID) fail(503,'setup')
  const db=store(env)
  const sid=db.hash('session:'+token)
  const flow=db.hash('login:'+jar[prefix+'login'])
  if(route==='POST /auth/login'){
    const form=new URLSearchParams(await body(req,256))
    if(form.get('notice')!=='1'||form.get('consent')!=='yes') fail(400,'notice')
    const now=Date.now()
    const ip=db.hash('ip:'+req.headers.get('CF-Connecting-IP'))
    if(!(await db.quota(ip,20,now).run()).meta.changes) fail(429,'rate')
    const key=random(),state=random()
    await env.DB.batch([
      db.sql('DELETE FROM flows WHERE id=?',flow),
      db.sql('INSERT INTO flows(id,state,expires) VALUES(?,?,?)',db.hash('login:'+key),db.hash(state),now+10*minute)
    ])
    cookie('login',key,600)
    const query=new URLSearchParams({client_id:env.HEVY_CLIENT_ID,redirect_uri:url.origin+'/oauth/callback',state})
    return redirect('https://hevy.com/oauth/authorize?'+query)
  }
  if(route==='GET /oauth/callback'){
    const params=url.searchParams
    if(!await db.run('DELETE FROM flows WHERE id=? AND state=? AND expires>?',flow,db.hash(params.get('state')||''),Date.now())){
      return redirect('/?login=invalid')
    }
    cookie('login','',0)
    if(params.has('error')||!params.get('code')) return redirect('/?login=cancelled')
    let credentials
    try{credentials=await exchange(env,request,{grant_type:'authorization_code',code:params.get('code')})}
    catch{return redirect('/?login=failed')}
    if(!credentials.id) return redirect('/?login=failed')
    const next=random()
    try{
      if(token) await db.run('DELETE FROM sessions WHERE id=?',sid)
      await db.login(db.hash('session:'+next),db.hash('account:'+credentials.id),
        {...credentials,tag:random(),consent:{at:Date.now(),notice:1}})
    }catch{return redirect('/?login=storage')}
    cookie('session',next,30*day/1000)
    return redirect('/?login=ok')
  }
  if(route==='POST /auth/logout'){
    await env.DB.batch([db.sql('DELETE FROM sessions WHERE id=?',sid),db.sql('DELETE FROM flows WHERE id=?',flow)])
    cookie('session','',0)
    cookie('login','',0)
    return redirect('/?login=out')
  }
  const user=token && await db.session(sid)
  if(route==='GET /api/session' && !user) return signedOut()
  if(!user || (route!=='GET /api/session' && req.headers.get('X-Skilltree-Session')!==user.tag)) fail(401,'expired')
  if(route==='POST /auth/disconnect'){
    await env.DB.batch([
      db.sql('DELETE FROM accounts WHERE id=?',user.account),
      db.sql('DELETE FROM flows WHERE id=?',flow)
    ])
    cookie('session','',0)
    cookie('login','',0)
    return Response.json({deleted:true})
  }
  try{return await api(req,env,db,user,route,url,request)}
  catch(e){
    if(e.status===401 && route==='GET /api/session') return signedOut()
    throw e
  }
}

export async function handle(req,env,request=fetch){
  const headers=new Headers({'Cache-Control':'no-store','Referrer-Policy':'no-referrer',
    'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"})
  let response
  try{response=await routeRequest(req,env,request,headers)}
  catch(e){response=Response.json({error:e.error||'unavailable'},{status:e.status||502})}
  for(const [key,value] of headers) response.headers.append(key,value)
  return response
}

export default {
  fetch:(req,env)=>handle(req,env),
  async scheduled(event,env){
    await prune(env.DB)
    if(!configured(env)) return
    // Limit background traffic. A visible page also checks every five minutes.
    const db=store(env)
    const due=await db.sql('SELECT id FROM sessions WHERE checked<? ORDER BY checked LIMIT 3',Date.now()-day).all()
    for(const {id} of due.results){
      const user=await db.session(id)
      if(!user) continue
      try{await provider(env,db,user,fetch).verify()}
      catch(e){if(e.status!==401) throw e}
    }
  }
}
