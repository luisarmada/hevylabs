const fs=require('node:fs')
const path=require('node:path')
const {createHash,randomUUID,randomBytes,createCipheriv,createDecipheriv,hkdfSync}=require('node:crypto')
const {templates,validId,matchesType}=require('./custom-exercise.cjs')

// One small private file per account. Store confirmed exercise links and the saved routine reference.
const lifetime=30*86400000
const dailyLifetime=48*3600000
function purgeExpired(directory,secret,restore){
  if(!directory || !fs.existsSync(directory)) return
  for(const name of fs.readdirSync(directory)){
    if(!/^[a-f0-9]{64}\.json(?:\.[a-f0-9-]+\.tmp)?$/.test(name)) continue
    const file=path.join(directory,name)
    if(Date.now()-fs.statSync(file).mtimeMs>lifetime){fs.rmSync(file,{force:true});continue}
    if(secret && name.endsWith('.json')){
      try{
        const store=accountStore(directory,name.slice(0,-5),secret)
        store.sweep(restore)
      }catch{console.warn('Could not read encrypted account. Check the storage key and permissions.')}
    }
  }
}

function linkStore(directory,user,secret){
  const account=user.userId ? ['id',user.userId] : user.username ? ['username',user.username] : null
  if(!account || !directory) return
  const key=createHash('sha256').update(JSON.stringify(account)).digest('hex')
  return accountStore(directory,key,secret)
}
function accountStore(directory,key,secret){
  const file=path.join(directory,key+'.json')
  const encryptionKey=hkdfSync('sha256',secret,key,'skilltree/links/v1',32)
  function write(data){
    const iv=randomBytes(12)
    const cipher=createCipheriv('aes-256-gcm',encryptionKey,iv)
    const body=Buffer.concat([cipher.update(JSON.stringify(data),'utf8'),cipher.final()])
    const record={version:1,payload:Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64')}
    fs.mkdirSync(directory,{recursive:true,mode:0o700})
    const temp=file+'.'+randomUUID()+'.tmp'
    try{
      fs.writeFileSync(temp,JSON.stringify(record),{mode:0o600,flag:'wx'})
      fs.renameSync(temp,file)
    }finally{fs.rmSync(temp,{force:true})}
  }
  function clear(){fs.rmSync(file,{force:true})}
  function records(){
    try{
      if(Date.now()-fs.statSync(file).mtimeMs>lifetime){clear();return {}}
      let data=JSON.parse(fs.readFileSync(file,'utf8'))
      if(data.version===1){
        const raw=Buffer.from(data.payload,'base64')
        const decipher=createDecipheriv('aes-256-gcm',encryptionKey,raw.subarray(0,12))
        decipher.setAuthTag(raw.subarray(12,28))
        data=JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)),decipher.final()]).toString('utf8'))
      }else{
        // Legacy plaintext files can supply only known exercise links, never sessions.
        data=Object.fromEntries(Object.entries(data).filter(([name,id])=>templates.has(name) && validId(id)))
        write(data)
      }
      if(data._retainUntil && data._retainUntil<=Date.now()){clear();return {}}
      return data
    }catch(error){
      if(error.code==='ENOENT') return {}
      throw error
    }
  }
  function read(){
    return new Map(Object.entries(records()).filter(([name,id])=>templates.has(name) && validId(id)))
  }
  function routine(){
    const saved=records()._routine
    return validId(saved?.id)?saved:null
  }
  function save(name,id){
    // Merge links made by other sessions, then replace the file atomically.
    write({...records(),[name]:id})
  }
  function saveSession(digest,value){
    const data=records()
    data._sessions??={}
    if(value){
      data._sessions[digest]=value
      data._retainUntil=Math.max(data._retainUntil||0,value.until)
    }else{
      if(!data._sessions[digest]) return
      delete data._sessions[digest]
    }
    write(data)
  }
  function daily(){
    const record=records()._daily
    return record && Date.now()-record.checkedAt<dailyLifetime?record:null
  }
  function sweep(restore){
    const data=records()
    let changed=false
    for(const [digest,session] of Object.entries(data._sessions??{})){
      if(session.until<=Date.now()){
        delete data._sessions[digest]
        changed=true
      }else restore?.(digest,session,store)
    }
    if(data._daily && Date.now()-data._daily.checkedAt>=dailyLifetime){
      delete data._daily
      changed=true
    }
    if(changed) write(data)
  }
  const store={read,save,clear,key,routine,saveRoutine:record=>save('_routine',record),
    saveSession,sweep,daily,saveDaily:value=>save('_daily',value)}
  return store
}

function restoreLinks(session,items){
  const byId=new Map(items.map(item=>[String(item.id),item]))
  for(const [name,id] of session.savedLinks){
    const item=byId.get(String(id))
    if(!item?.is_custom || !matchesType(templates.get(name),item.type)) continue
    if(!session.custom.has(name)) session.custom.set(name,{id,unit:item.type==='duration'?'s':'reps'})
  }
  delete session.savedLinks
}
module.exports={linkStore,restoreLinks,purgeExpired}
