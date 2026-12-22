const {routes}=require('./public/skills.js')
const demos=require('./public/demos.js')
const descriptions=new Map(Object.values(routes).flat().map(([name,,description])=>[name,description]))

function fail(status,error){throw Object.assign(new Error(error),{status,error})}

async function pages(send,path,key,size,error){
  const items=[]
  let count=1
  for(let page=1;page<=count;page++){
    const result=await send(path+(path.includes('?')?'&':'?')+'page='+page+'&pageSize='+size)
    if(!result.ok) fail(result.status,error)
    const data=await result.json()
    count=data.page_count
    if(!Number.isInteger(count)||count<0||count>100||!Array.isArray(data[key])) fail(502,error)
    items.push(...data[key])
  }
  return items
}

function missingContent(name,notes){
  const [video]=demos[name]
  const description=descriptions.get(name)
  const text=notes.map(n=>n.content).join('\n')
  const parts=[]
  if(!text.includes(description)) parts.push(description)
  // Recognise the same clip in watch, Shorts, embed and youtu.be URLs.
  if(!new RegExp('(?:[?&]v=|youtu\\.be/|/(?:shorts|embed|live)/)'+video+'(?![\\w-])').test(text))
    parts.push('Demo: https://www.youtube.com/watch?v='+video)
  return parts.join('\n')
}

async function pinDemo(send,name,id){
  const template=String(id)
  const read=async()=>{
    const notes=await pages(send,'/pinned_notes?exercise_template_id='+encodeURIComponent(template),'pinned_notes',100,'notes')
    if(notes.some(n=>String(n.exercise_template_id)!==template || typeof n.content!=='string')) fail(502,'notes')
    return missingContent(name,notes)
  }
  const content=await read()
  if(!content) return false
  const result=await send('/pinned_notes',{pinned_note:{exercise_template_id:template,content}})
  if(!result.ok) fail(result.status,'notes')
  if(await read()) fail(502,'notes')
  return true
}

const folderTitle='Hevy Skilltree'
async function skilltreeFolder(send){
  const find=async()=>{
    const folders=await pages(send,'/routine_folders','routine_folders',10,'folder')
    const matches=folders.filter(f=>f.title?.trim().toLowerCase()===folderTitle.toLowerCase())
    if(matches.length>1) fail(409,'duplicate-folder')
    if(matches.length && !Number.isSafeInteger(matches[0].id)) fail(502,'folder')
    return matches[0]?.id
  }
  const existing=await find()
  if(existing!=null) return existing
  const response=await send('/routine_folders',{routine_folder:{title:folderTitle}})
  if(!response.ok) fail(response.status,'folder')
  const data=await response.json().catch(()=>null)
  const id=data?.id??data?.routine_folder?.id
  if(Number.isSafeInteger(id)) return id
  const created=await find()
  if(created==null) fail(502,'folder')
  return created
}
module.exports={pinDemo,missingContent,skilltreeFolder}
