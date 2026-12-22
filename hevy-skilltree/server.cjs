// Local development server. Nothing outside the client allowlist is public.
const {createServer}=require('node:http')
const {randomBytes,createHash}=require('node:crypto')
const {readFile}=require('node:fs/promises')
const path=require('node:path')
const {loadImages}=require('./exercise-images.cjs')
const {historyTemplates,exerciseHistory}=require('./history.cjs')
const {customExercise,catalogue}=require('./custom-exercise.cjs')
const {pinDemo}=require('./hevy-demos.cjs')
const {linkStore,restoreLinks,purgeExpired}=require('./custom-links.cjs')
const {routineRoute}=require('./routine-export.cjs')
const files=new Set(['demos.js','routine-save.js','routine-save.css','index.html','theme.js','privacy.html','account.css','routine.js','routine.css','skilltree.svg','style.css','skills.js','history.js','motion.js','app.js','auth.js'])
const mime={svg:'image/svg+xml',html:'text/html',css:'text/css',js:'text/javascript'}
const random=()=>randomBytes(32).toString('hex')
const minute=60_000
const sessionSeconds=30*86400
const digest=value=>createHash('sha256').update(value||'').digest('hex')
const {changedExercises}=require('./workout-changes.cjs')

function skilltreeServer({id,secret,origin='http://localhost:3000',request=fetch,storageKey=secret,linkDirectory=path.join(__dirname,'.skilltree-links')}={}){
  const base=new URL(origin)
  if(base.origin!==origin || (base.protocol!=='https:' && origin!=='http://localhost:3000')){
    throw Error('Set HEVY_ORIGIN to http://localhost:3000 or an HTTPS origin without a trailing slash.')
  }
  const configured=Boolean(id && secret)
  const sessions=new Map(), pending=new Map()
  function persist(session){
    if(!session.links) return
    const {access,refresh,expires,username,userId,until,tag}=session
    session.links.saveSession(session.key,{access,refresh,expires,username,userId,until,tag,client:id,origin})
  }
  function attach(key,user,links,restored=false){
    const session={...user,key,links,account:links?.key,checked:restored?0:Date.now(),restored,
      calls:[],controller:new AbortController(),savedLinks:links?.read(),custom:new Map()}
    if(!restored) persist(session)
    sessions.set(key,session)
  }
  const calls=[]
  const signins=new Map()
  // Single-process rolling limit shared by every API route, including retries.
  function allowed(times,max,period){
    const now=Date.now()
    while(times.length && times[0]<=now-period) times.shift()
    if(times.length>=max) return false
    times.push(now)
    return true
  }
  function end(key,erase=true){
    const session=sessions.get(key)
    if(!session) return
    session.controller.abort()
    session.history?.clear()
    session.custom.clear()
    delete session.routineDraft
    sessions.delete(key)
    if(erase) session.links?.saveSession(key,null)
  }
  function disconnect(session){
    for(const [key,item] of sessions){
      if(item===session || (session.account && session.account===item.account)) end(key,false)
    }
    try{session.links?.clear()}catch(error){
      console.warn('Account link deletion failed. Check storage permissions.')
      throw error
    }
  }
  let nextSweep=0
  function prune(starting=false){
    const now=Date.now()
    for(const [key,times] of signins) if(now-times.at(-1)>=5*minute) signins.delete(key)
    if(now>=nextSweep){
      nextSweep=now+60*minute
      try{
        purgeExpired(linkDirectory,configured && storageKey,starting?(key,user,links)=>{
          if(user.client===id && user.origin===origin) attach(key,user,links,true)
        }:null)
      }catch{console.warn('Link retention sweep failed.')}
    }
    for(const [key,session] of sessions){
      if(session.until<=now){
        try{end(key)}catch{console.warn("Session expiry cleanup failed.")}
      }
      else {
        if(session.routineDraft?.until<=now) delete session.routineDraft
        if(session.imagesUntil<=now) delete session.images
        for(const [name,record] of session.history??[]) if(record.until<=now) session.history.delete(name)
      }
    }
    for(const entries of [pending]){
      for(const [key,item] of entries) if(item.until<=Date.now()) entries.delete(key)
    }
  }
  prune(true)
  const timer=setInterval(prune,minute).unref()
  async function tokens(grant){
    const response=await request('https://hevy.com/api/token',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
      body:new URLSearchParams({...grant,client_id:id,client_secret:secret})
    })
    if(!response.ok){
      const reason=await response.json().catch(()=>null)
      throw Object.assign(Error('Token request failed'),{revoked:reason?.error==='invalid_grant' || (response.status===401 && reason?.error!=='invalid_client')})
    }
    const data=await response.json()
    if(!data.access_token || !data.refresh_token || !(data.expires_in>0)) throw Error('Invalid token response')
    return {access:data.access_token,refresh:data.refresh_token,expires:Date.now()+data.expires_in*1000,
      ...(grant.code?{userId:data.user_id,username:data.username}: {})}
  }
  // Hevy rotates refresh tokens. Concurrent calls must share a single exchange.
  async function renew(session){
    if(!session.renewing){
      session.renewing=tokens({grant_type:'refresh_token',refresh_token:session.refresh})
        .then(update=>{
          session.controller.signal.throwIfAborted()
          Object.assign(session,update)
          // Commit the single-use refresh token before allowing another API call.
          try{persist(session)}catch(error){end(session.key);throw error}
        })
        .catch(error=>{
          if(!session.controller.signal.aborted && error.revoked) disconnect(session)
          throw error
        })
        .finally(()=>{delete session.renewing})
    }
    await session.renewing
  }
  const writing=new Set()
  let pauseUntil=0
  async function hevyRequest(session,suffix,body,method='POST'){
    const read=()=>{
      session.controller.signal.throwIfAborted()
      if(Date.now()<pauseUntil || !allowed(session.calls,200,5*minute) || !allowed(calls,900,5*minute)) return new Response(null,{status:429,headers:{'x-local-limit':'1'}})
      return request('https://api.hevyapp.com/v1'+suffix,{
        ...(body?{method,body:JSON.stringify(body)}:{}),
        headers:{Authorization:'Bearer '+session.access,...(body?{'Content-Type':'application/json'}:{})},redirect:'error',signal:AbortSignal.any([session.controller.signal,AbortSignal.timeout(12000)])
      })
    }
    if(session.expires<Date.now()+30000) await renew(session)
    const used=session.access
    let result=await read()
    if(result.status===401){
      if(used===session.access) await renew(session)
      result=await read()
      if(result.status===401 && !session.controller.signal.aborted) disconnect(session)
    }
    if(result.status===429 && !result.headers.has('x-local-limit')) pauseUntil=Date.now()+5*minute
    return result
  }
  async function verifyRestored(session){
    if(!session.verification){
      session.verification=hevyRequest(session,'/exercise_templates/1B2B1E7C').then(async response=>{
        await response.body?.cancel()
        if(response.ok){
          session.restored=false
          session.checked=Date.now()
        }
        return response.ok
      }).finally(()=>{delete session.verification})
    }
    return session.verification
  }
  async function thumbnails(session){
    if(session.imagesUntil>Date.now()) return session.images
    if(!session.loadingImages){
      const custom=session.savedLinks?.size ? [] : null
      session.loadingImages=loadImages(suffix=>hevyRequest(session,'/exercise_templates'+suffix),custom)
        .then(result=>{
          if(result.status===200){
            if(custom && session.savedLinks) restoreLinks(session,custom)
            session.images=result
            session.imagesUntil=Date.now()+30*minute
          }
          return result
        }).finally(()=>{delete session.loadingImages})
    }
    return session.loadingImages
  }
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self' https://hevy.com")
    res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()')
    if(base.protocol==='https:') res.setHeader('Strict-Transport-Security','max-age=31536000')
    const reply=(code,data)=>{
      res.writeHead(code,{'Content-Type':'application/json'})
      res.end(JSON.stringify(data))
    }
    const redirect=location=>{res.writeHead(303,{Location:location});res.end()}
    const cookies=[]
    function cookie(name,value,seconds){
      const secure=base.protocol==='https:'?'; Secure':''
      cookies.push(name+'='+value+'; Max-Age='+seconds+'; HttpOnly; Path=/; SameSite=Lax'+secure)
      res.setHeader('Set-Cookie',cookies)
    }
    try{
      if(req.headers.host!==base.host) return reply(403,{error:'host'})
      const post=req.method==='POST'
      if(post && req.headers.origin!==origin) return reply(403,{error:'origin'})
      if(!post && req.method!=='GET') return reply(405,{error:'method'})
      const url=new URL(req.url,origin)
      const route=req.method+' '+url.pathname
      const file=url.pathname==='/'?'index.html':url.pathname==='/privacy'?'privacy.html':url.pathname.slice(1)
      if(!post && files.has(file)){
        res.setHeader('Referrer-Policy','same-origin')
        const body=await readFile(path.join(__dirname,'public',file))
        res.writeHead(200,{'Content-Type':mime[file.split('.').pop()]+'; charset=utf-8'})
        return res.end(body)
      }
      const jar=Object.fromEntries((req.headers.cookie||'').split(/; */).map(item=>item.split('=')))
      const sid=digest(jar.skilltree_session)
      const session=sessions.get(sid)
      const active=session && session.until>Date.now()
      if(active && req.headers['x-skilltree-session'] && req.headers['x-skilltree-session']!==session.tag) return reply(401,{error:'changed'})
      if(route==='POST /auth/disconnect'){
        if(!active || req.headers['x-skilltree-session']!==session.tag) return reply(401,{error:'expired'})
        disconnect(session)
        cookie('skilltree_session','',0)
        cookie('skilltree_login','',0)
        return reply(200,{deleted:true})
      }
      if(active && session.restored && url.pathname.startsWith('/api/')){
        if(!await verifyRestored(session)) return reply(session.controller.signal.aborted?401:503,{error:'verify'})
      }
      if(route==='GET /api/daily/changes'){
        if(!active || !session.account || req.headers['x-skilltree-session']!==session.tag) return reply(401,{error:'expired'})
        const snapshot=session.links.daily()
        if(!snapshot || snapshot.checkedAt!==Number(url.searchParams.get('checkedAt'))) return reply(200,{names:null})
        const names=await changedExercises(snapshot,session,path=>hevyRequest(session,path))
        if(session.controller.signal.aborted) return reply(401,{error:'expired'})
        return reply(200,{names})
      }
      if(route==='GET /api/connection'){
        if(!active) return reply(401,{error:'expired'})
        if(Date.now()-session.checked>5*minute){
          session.checked=Date.now()
          const probe=await hevyRequest(session,'/exercise_templates/1B2B1E7C')
          await probe.body?.cancel()
          if(!probe.ok) return reply(probe.status,{error:'check'})
        }
        return reply(200,{tag:session.tag})
      }
      if(route==='POST /api/daily'){
        if(!active || !session.account || req.headers['x-skilltree-session']!==session.tag) return reply(401,{error:'expired'})
        let body=''
        for await(const chunk of req){
          body+=chunk
          if(body.length>8192) return reply(413,{error:'size'})
        }
        if(session.controller.signal.aborted) return reply(401,{error:'expired'})
        let data
        try{data=JSON.parse(body)}catch{return reply(400,{error:'invalid'})}
        if(data===null) session.links.saveDaily(null)
        else{
          const {qualified,targets}=data
          if(!Array.isArray(qualified) || qualified.length>150 || qualified.some(n=>!historyTemplates.has(n) && !session.custom.has(n))
            || !Array.isArray(targets) || targets.length!==8 || targets.some(n=>!Number.isInteger(n)||n<1||n>9999)) return reply(400,{error:'invalid'})
          const checkedAt=Date.now()
          const since=Number.isSafeInteger(data.started) && data.started<=checkedAt && data.started>checkedAt-3600000?data.started:null
          const templates=Object.fromEntries([...historyTemplates,...session.custom].map(([name,m])=>[name,String(m.id)]))
          session.links.saveDaily({checkedAt,qualified,targets,since,templates})
          return reply(200,{saved:true,checkedAt})
        }
        return reply(200,{saved:true})
      }
      if(route==='GET /api/session'){
        if(active && session.savedLinks?.size){
          // Use the same catalogue request as the image panel. A provider failure
          // leaves the saved IDs intact for the next refresh.
          try{await thumbnails(session)}catch{}
        }
        const connected=!!active && !session.controller.signal.aborted
        const cached=connected && session.links?.daily()
        const daily=cached && {checkedAt:cached.checkedAt,qualified:cached.qualified,targets:cached.targets}
        return reply(200,{configured,connected,...(connected?{tag:session.tag,account:session.account,daily:daily||null}:{}),username:connected?session.username:null,historySkills:connected?[...historyTemplates.keys(),...(session.custom?.keys()??[])]:[]})
      }
      if(route==='POST /auth/logout'){
        end(sid)
        pending.delete(jar.skilltree_login)
        cookie('skilltree_session','',0)
        cookie('skilltree_login','',0)
        return redirect('/?login=out')
      }
      if(route==='POST /auth/login'){
        let consent=''
        for await(const part of req){
          consent+=part
          if(consent.length>128) return reply(413,{error:'size'})
        }
        if(new URLSearchParams(consent).get('notice')!=='1') return reply(400,{error:'notice'})
        const ip=req.socket.remoteAddress
        if(!signins.has(ip)) signins.set(ip,[])
        if(!allowed(signins.get(ip),20,5*minute)) return reply(429,{error:'rate limit'})
        if(!configured) return redirect('/?login=setup')
        const key=random(),state=random()
        pending.delete(jar.skilltree_login)
        pending.set(key,{state,until:Date.now()+10*minute})
        cookie('skilltree_login',key,600)
        const query=new URLSearchParams({client_id:id,redirect_uri:origin+'/oauth/callback',state})
        return redirect('https://hevy.com/oauth/authorize?'+query)
      }
      if(route==='GET /oauth/callback'){
        const key=jar.skilltree_login
        const flow=pending.get(key)
        const params=url.searchParams
        if(!flow || flow.until<=Date.now() || flow.state!==params.get('state')) return redirect('/?login=invalid')
        pending.delete(key)
        cookie('skilltree_login','',0)
        if(params.has('error') || !params.get('code')) return redirect('/?login=cancelled')
        let user
        try{user=await tokens({grant_type:'authorization_code',code:params.get('code')})}
        catch{return redirect('/?login=failed')}
        const next=random()
        end(sid)
        const links=linkStore(linkDirectory,user,storageKey)
        try{
          attach(digest(next),{...user,tag:random(),until:Date.now()+sessionSeconds*1000},links)
        }catch{return redirect('/?login=storage')}
        cookie('skilltree_session',next,sessionSeconds)
        return redirect('/?login=ok')
      }
      if(route==='POST /api/demos/sync'){
        if(!active || !session.account || req.headers['x-skilltree-session']!==session.tag) return reply(401,{error:'expired'})
        if(writing.has(session.account)) return reply(409,{error:'busy'})
        writing.add(session.account)
        try{
          const send=(path,body)=>hevyRequest(session,path,body)
          const library=await catalogue(send)
          if(!library.items) return reply(library.status,{error:'catalogue'})
          const linked={custom:new Map(),savedLinks:session.links.read()}
          restoreLinks(linked,library.items)
          let added=0
          for(const [name,{id}] of linked.custom){
            if(await pinDemo(send,name,id)) added++
          }
          return reply(200,{added,checked:linked.custom.size})
        }catch(error){
          return reply(error.status||502,{error:'notes'})
        }finally{writing.delete(session.account)}
      }
      if(route==='GET /api/routine/status'){
        if(!active || !session.account || req.headers['x-skilltree-session']!==session.tag) return reply(401,{error:'expired'})
        const result=await routineRoute(session,'status',null,path=>hevyRequest(session,path))
        return reply(result.status,result.body)
      }
      if(route==='POST /api/routine/preview' || route==='POST /api/routine/save'){
        if(!active || !session.account || req.headers['x-skilltree-session']!==session.tag) return reply(401,{error:'expired'})
        const parts=[]
        let length=0
        for await(const part of req){
          if((length+=part.length)>16384) return reply(413,{error:'size'})
          parts.push(part)
        }
        let data
        try{data=JSON.parse(Buffer.concat(parts).toString())}catch{return reply(400,{error:'invalid'})}
        if(writing.has(session.account)) return reply(409,{error:'busy'})
        writing.add(session.account)
        try{
          const send=(path,body,method)=>hevyRequest(session,path,body,method)
          const result=await routineRoute(session,route.endsWith('/save'),data,send)
          return reply(result.status,result.body)
        }finally{writing.delete(session.account)}
      }
      if(route==='GET /api/custom' || route==='POST /api/custom'){
        if(!active) return reply(401,{error:'expired'})
        const name=url.searchParams.get('skill')
        const action=post?url.searchParams.get('action'):'preview'
        if(post && !['create','link'].includes(action)) return reply(400,{error:'action'})
        const key=session.account??session.tag
        if(writing.has(key)) return reply(409,{error:'busy'})
        if(post) writing.add(key)
        try{
          const send=(path,body)=>hevyRequest(session,path,body)
          const result=await customExercise(session,name,action,send)
          if(post && result.body?.linked){
            try{await pinDemo(send,name,session.custom.get(name).id)}
            catch{result.body.notePending=true}
          }
          return reply(result.status,result.body??{error:'custom'})
        }finally{if(post) writing.delete(key)}
      }
      const history=route==='GET /api/history'
      if(history || route==='POST /api/check' || route==='GET /api/images'){
        if(!active) return reply(401,{error:'expired'})
        let result
        const images=route==='GET /api/images'
        try{
          if(history) result=await exerciseHistory(session,url.searchParams.get('skill'),path=>hevyRequest(session,path))
          else if(images) result=await thumbnails(session)
          else result=await hevyRequest(session,'/exercise_templates/1B2B1E7C')
        }
        catch{
          if(!session.controller.signal.aborted) return reply(502,{error:'unavailable'})
        }
        if(!result || result.status===401){
          end(sid)
          cookie('skilltree_session','',0)
          return reply(401,{error:'expired'})
        }
        if(history) return reply(result.status,result.record ?? {error:'history'})
        if(images) return result.status===200 ? reply(200,result.images) : reply(result.status,{error:'images'})
        if(!result.ok) return reply(result.status,{error:'template'})
        const data=await result.json()
        const item=data.exercise_template ?? data
        if(item.id!=='1B2B1E7C') return reply(502,{error:'unexpected'})
        const thumbnail=!Object.hasOwn(item,'thumbnail_url')?'missing':
          typeof item.thumbnail_url==='string' && item.thumbnail_url.startsWith('https://')?'present':'empty'
        return reply(200,{thumbnail})
      }
      return reply(404,{error:'not found'})
    }catch(error){
      if(error.revoked || error.name==='AbortError') return reply(401,{error:'expired'})
      reply(502,{error:'unavailable'})
    }
  })
  server.on('close',()=>clearInterval(timer))
  return server
}

module.exports={skilltreeServer}
if(require.main===module){
  const env=path.join(__dirname,'.env')
  if(require('node:fs').existsSync(env)) process.loadEnvFile(env)
  const {HEVY_CLIENT_ID:id,HEVY_CLIENT_SECRET:secret,HEVY_ORIGIN:origin='http://localhost:3000'}=process.env
  if(origin!=='http://localhost:3000') console.warn('Local privacy notice. Review docs/compliance.md before hosting.')
  skilltreeServer({id,secret,origin,storageKey:process.env.HEVY_STORAGE_KEY||secret}).listen(3000,'127.0.0.1',()=>{
    console.log('Hevy Skilltree · '+origin)
    if(!id || !secret) console.log('OAuth setup required. See docs/hevy-login.md.')
  })
}
