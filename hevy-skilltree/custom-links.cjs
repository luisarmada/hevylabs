const fs=require('node:fs')
const path=require('node:path')
const {createHash,randomUUID,randomBytes,createCipheriv,createDecipheriv,hkdfSync}=require('node:crypto')
const {templates,validId}=require('./custom-exercise.cjs')

// One small private file per account. Store confirmed exercise links and the saved routine reference.
const lifetime=7*86400000
function purgeExpired(directory){
  if(!directory || !fs.existsSync(directory)) return
  for(const name of fs.readdirSync(directory)){
    if(!/^[a-f0-9]{64}\.json(?:\.[a-f0-9-]+\.tmp)?$/.test(name)) continue
    const file=path.join(directory,name)
    if(Date.now()-fs.statSync(file).mtimeMs>lifetime) fs.rmSync(file,{force:true})
  }
}

function linkStore(directory,user,secret){
  const account=user.userId ? ['id',user.userId] : user.username ? ['username',user.username] : null
  if(!account || !directory) return
  const key=createHash('sha256').update(JSON.stringify(account)).digest('hex')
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
      }else write(data) // Migrate local files from the previous release.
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
  return {read,save,clear,key,routine,saveRoutine:record=>save('_routine',record)}
}

function restoreLinks(session,items){
  const byId=new Map(items.map(item=>[String(item.id),item]))
  for(const [name,id] of session.savedLinks){
    const item=byId.get(String(id))
    if(!item?.is_custom || item.type!==templates.get(name).exercise_type) continue
    if(!session.custom.has(name)) session.custom.set(name,{id,unit:item.type==='duration'?'s':'reps'})
  }
  delete session.savedLinks
}
module.exports={linkStore,restoreLinks,purgeExpired}
