import {createCipheriv,createDecipheriv,createHmac,randomBytes} from 'node:crypto'
import {Buffer} from 'node:buffer'

export const minute=60000, day=1440*minute
export const random=()=>randomBytes(32).toString('hex')
export function fail(status,error){
  throw Object.assign(new Error(error),{status,error})
}

// Each request gets a new store. Only D1 coordinates between Worker isolates.
export function store(env){
  const db=env.DB
  const namespace=env.HEVY_ORIGIN+'|'+env.HEVY_CLIENT_ID
  const hash=value=>createHmac('sha256',env.HEVY_STORAGE_KEY).update(namespace+'|'+value).digest('hex')
  const key=Buffer.from(hash('encryption-v1'),'hex')
  function seal(label,data){
    const iv=randomBytes(12)
    const cipher=createCipheriv('aes-256-gcm',key,iv)
    cipher.setAAD(Buffer.from(label))
    const body=Buffer.concat([cipher.update(JSON.stringify(data),'utf8'),cipher.final()])
    return Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64')
  }
  function open(label,text){
    const b=Buffer.from(text,'base64')
    const cipher=createDecipheriv('aes-256-gcm',key,b.subarray(0,12))
    cipher.setAAD(Buffer.from(label))
    cipher.setAuthTag(b.subarray(12,28))
    return JSON.parse(Buffer.concat([cipher.update(b.subarray(28)),cipher.final()]).toString())
  }
  const sql=(query,...params)=>db.prepare(query).bind(...params)
  const run=async(...args)=>(await sql(...args).run()).meta.changes
  async function login(sid,account,tokens){
    const now=Date.now(),until=now+30*day
    await db.batch([
      sql('DELETE FROM accounts WHERE id=? AND expires<=?',account,now),
      sql('INSERT INTO accounts(id,expires) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET expires=excluded.expires',account,until),
      sql('INSERT INTO sessions(id,account,payload,expires,checked) VALUES(?,?,?,?,?)',
        sid,account,seal(sid,tokens),until,now)
    ])
  }
  async function session(sid){
    const row=await sql('SELECT account,payload,checked FROM sessions WHERE id=? AND expires>?',sid,Date.now()).first()
    return row && {sid,account:row.account,checked:row.checked,ciphertext:row.payload,...open(sid,row.payload)}
  }
  async function read(user,kind){
    const row=await sql('SELECT payload FROM records WHERE account=? AND kind=? AND expires>?',user.account,kind,Date.now()).first()
    return row && open(user.account+':'+kind,row.payload)
  }
  async function write(user,kind,data,ttl=30*day){
    const now=Date.now()
    // Never recreate a deleted account from a stale in-flight request.
    const changed=await run(`INSERT INTO records(account,kind,payload,expires)
      SELECT id,?,?,min(expires,?) FROM accounts WHERE id=? AND expires>?
      AND EXISTS(SELECT 1 FROM sessions WHERE id=? AND account=accounts.id AND expires>?)
      AND (? IS NULL OR (writer=? AND lease>?))
      ON CONFLICT(account,kind) DO UPDATE SET payload=excluded.payload,expires=excluded.expires`,
      kind,seal(user.account+':'+kind,data),now+ttl,user.account,now,user.sid,now,user.owner??null,user.owner??null,now)
    if(!changed) fail(409,'changed')
  }
  async function exclusive(user,fn){
    const owner=random(),now=Date.now()
    if(!await run('UPDATE accounts SET writer=?,lease=? WHERE id=? AND lease<=?',owner,now+120000,user.account,now)) fail(409,'busy')
    user.owner=owner
    try{return await fn()}
    finally{await run('UPDATE accounts SET writer=NULL,lease=0 WHERE id=? AND writer=?',user.account,owner)}
  }
  // Count the entire oldest overlapping minute, so minute boundaries can't double the budget.
  function quota(scope,max,now){
    const bucket=Math.floor(now/minute)
    return sql(`INSERT INTO limits(scope,bucket,hits) SELECT ?,?,1 WHERE
      (SELECT coalesce(sum(hits),0) FROM limits WHERE scope=? AND bucket>=?)<?
      AND NOT EXISTS(SELECT 1 FROM limits WHERE scope='pause' AND hits>?)
      ON CONFLICT(scope,bucket) DO UPDATE SET hits=hits+1`,scope,bucket,scope,bucket-5,max,now)
  }
  async function permit(user){
    const now=Date.now()
    const bucket=Math.floor(now/minute),scope='api:'+user.account
    const changed=await run(`INSERT INTO limits(scope,bucket,hits)
      SELECT ?,?,1 WHERE EXISTS(SELECT 1 FROM sessions JOIN accounts ON sessions.account=accounts.id
        WHERE sessions.id=? AND sessions.expires>? AND (? IS NULL OR (writer=? AND accounts.lease>?)))
      AND (SELECT coalesce(sum(hits),0) FROM limits WHERE scope=? AND bucket>=?)<200
      AND (SELECT coalesce(sum(hits),0) FROM limits WHERE scope='app' AND bucket>=?)<900
      AND NOT EXISTS(SELECT 1 FROM limits WHERE scope='pause' AND hits>?)
      ON CONFLICT(scope,bucket) DO UPDATE SET hits=hits+1`,
      scope,bucket,user.sid,now,user.owner??null,user.owner??null,now,scope,bucket-5,bucket-5,now)
    if(!changed && !await session(user.sid)) fail(401,'expired')
    return !!changed
  }
  return {sql,run,hash,seal,open,login,session,read,write,exclusive,permit,quota}
}

export async function prune(db){
  const now=Date.now()
  await db.batch([
    ...['flows','previews','records','sessions','accounts'].map(table=>
      db.prepare('DELETE FROM '+table+' WHERE expires<=?').bind(now)),
    db.prepare("DELETE FROM limits WHERE bucket<? AND (scope!='pause' OR hits<=?)")
      .bind(Math.floor(now/minute)-5,now)
  ])
}
