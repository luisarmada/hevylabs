import {minute,random,fail} from './storage.mjs'

export async function exchange(env,request,grant){
  const response=await request('https://hevy.com/api/token',{
    method:'POST',redirect:'manual',signal:AbortSignal.timeout(12000),
    body:new URLSearchParams({...grant,client_id:env.HEVY_CLIENT_ID,client_secret:env.HEVY_CLIENT_SECRET})
  })
  const data=await response.json().catch(()=>({}))
  if(!response.ok){
    if(data.error==='invalid_grant'||(response.status===401&&data.error!=='invalid_client')) fail(401,'revoked')
    fail(502,'exchange')
  }
  if(!data.access_token||!data.refresh_token||!(data.expires_in>0)) fail(502,'exchange')
  return {access:data.access_token,refresh:data.refresh_token,expires:Date.now()+1000*data.expires_in,
    ...(grant.code?{id:data.user_id,username:data.username}:{})}
}

export function provider(env,db,user,request){
  let calls=0
  async function revoked(){
    await db.run('DELETE FROM accounts WHERE id=? AND EXISTS(SELECT 1 FROM sessions WHERE id=?)',user.account,user.sid)
    fail(401,'expired')
  }
  async function refresh(access){
    const lock=random()
    for(let attempt=0;attempt<7;attempt++){
      const current=await db.session(user.sid)
      if(!current) fail(401,'expired')
      if(current.access!==access || current.refresh!==user.refresh){
        Object.assign(user,current)
        return
      }
      const now=Date.now()
      if(await db.run('UPDATE sessions SET refreshing=?,lease=? WHERE id=? AND lease<=? AND payload=?',
        lock,now+25000,user.sid,now,current.ciphertext)){
        try{
          const next=await exchange(env,request,{grant_type:'refresh_token',refresh_token:current.refresh})
          const {id,username,tag,consent}=current
          const payload=db.seal(user.sid,{id,username,tag,consent,...next})
          if(!await db.run('UPDATE sessions SET payload=?,refreshing=NULL,lease=0,checked=? WHERE id=? AND refreshing=?',
            payload,Date.now(),user.sid,lock)) fail(401,'expired')
          Object.assign(user,next)
          return
        }catch(error){
          if(error.error==='revoked') return revoked()
          await db.run('UPDATE sessions SET refreshing=NULL,lease=0 WHERE id=? AND refreshing=?',user.sid,lock)
          throw error
        }
      }
      await new Promise(resolve=>setTimeout(resolve,100*(attempt+1)))
    }
    fail(503,'refresh')
  }
  async function send(path,body,method='POST'){
    if(user.expires<Date.now()+30000) await refresh(user.access)
    for(let attempt=0;attempt<2;attempt++){
      if(++calls>31) fail(503,'batch')
      if(!await db.permit(user)) return new Response(null,{status:429})
      const access=user.access
      const response=await request('https://api.hevyapp.com/v1'+path,{
        headers:{Authorization:'Bearer '+access,...(body?{'Content-Type':'application/json'}:{})},
        ...(body?{method,body:JSON.stringify(body)}:{}),redirect:'manual',signal:AbortSignal.timeout(12000)
      })
      if(response.status>=300 && response.status<400) fail(502,'redirect')
      if(response.status===429){
        await db.run("INSERT OR REPLACE INTO limits(scope,bucket,hits) VALUES('pause',0,?)",Date.now()+5*minute)
      }
      if(response.status!==401)return response
      await response.body?.cancel()
      if(attempt) return revoked()
      await refresh(access)
    }
  }
  async function verify(){
    const res=await send('/exercise_templates/1B2B1E7C')
    await res.body?.cancel()
    if(!res.ok) fail(res.status,'verify')
    await db.run('UPDATE sessions SET checked=? WHERE id=?',Date.now(),user.sid)
  }
  Object.defineProperty(send,'calls',{get:()=>calls})
  return {send,verify}
}
