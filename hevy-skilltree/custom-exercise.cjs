const {routes,timedSkills}=require('./public/skills.js')
const {historyTemplates}=require('./history.cjs')
const muscles={'Vertical pull':'lats','Horizontal pull':'upper_back','Vertical push':'shoulders',
  'Horizontal push':'chest',Core:'abdominals',Legs:'quadriceps'}
const templates=new Map()
for(const [branch,list] of Object.entries(routes)){
  for(const [title] of list){
    if(historyTemplates.has(title)) continue
    let muscle=muscles[branch]
    if(/Nordic|deadlift/.test(title)) muscle='hamstrings'
    if(/bridge/i.test(title)) muscle='glutes'
    if(/dip|support hold/i.test(title)) muscle='triceps'
    if(/plank/i.test(title)) muscle='abdominals'
    if(title==='Arch body hold') muscle='lower_back'
    if(/planche|Frog stand|Crow pose/.test(title)) muscle='shoulders'
    const rings=/^Ring|ring push-up|^Bulgarian dip$|^Maltese$/.test(title)
    templates.set(title,{title,muscle_group:muscle,other_muscles:[],
      equipment_category:rings?'suspension':/ab wheel/.test(title)?'other':'none',
      exercise_type:timedSkills.has(title)?'duration':title==='Assisted chin-up'?'bodyweight_assisted_reps':'bodyweight_reps'})
  }
}
const validId=id=>typeof id==='string' && /^[a-zA-Z0-9_-]{1,100}$/.test(id) || Number.isSafeInteger(id) && id>0

// Recheck the whole catalogue before writing, even if thumbnails are cached.
async function catalogue(send){
  const items=[]
  let pages=1
  for(let page=1;page<=pages;page++){
    const response=await send('/exercise_templates?page='+page+'&pageSize=100')
    if(!response.ok) return {status:response.status}
    const data=await response.json()
    pages=data.page_count
    if(!Number.isInteger(pages)||pages<0||pages>100||!Array.isArray(data.exercise_templates)) return {status:502}
    items.push(...data.exercise_templates)
  }
  return {status:200,items}
}
// Hevy uses different type names for bodyweight exercises on create and read.
function matchesType(exercise,type){
  const expected=exercise?.exercise_type
  return !!expected && (type===expected ||
    (expected==='bodyweight_reps' && type==='bodyweight_weighted') ||
    (expected==='bodyweight_assisted_reps' && type==='bodyweight_assisted'))
}
function existingMatch(exercise,items){
  const matches=items.filter(item=>item.title?.trim().toLowerCase()===exercise.title.toLowerCase())
  if(!matches.length) return {status:200}
  const [item]=matches
  if(matches.length!==1 || !item.is_custom || !matchesType(exercise,item.type) || !validId(item.id)) return {status:409}
  return {status:200,id:item.id}
}

async function customExercise(session,name,action,send,checkedItems){
  const exercise=templates.get(name)
  if(!exercise || historyTemplates.has(name)) return {status:404}
  session.custom??=new Map()
  const list=checkedItems?{items:checkedItems}:await catalogue(send)
  if(!list.items) return list
  // A retry may be about to pin notes. Recheck the saved ID before declaring success.
  if(session.custom.has(name)){
    const {id}=session.custom.get(name)
    if(list.items.some(item=>item.is_custom && String(item.id)===String(id) && matchesType(exercise,item.type)))
      return {status:200,body:{linked:true}}
    session.custom.delete(name)
    session.history?.delete(name)
  }
  const existing=existingMatch(exercise,list.items)
  if(existing.status!==200) return existing
  let id=existing.id
  if(action==='preview') return {status:200,body:{exercise,existing:!!id}}
  if(action==='create' && !id){
    // A write can reach Hevy even if the response is lost. Never retry the POST.
    let response
    try{response=await send('/exercise_templates',{exercise})}
    catch(error){if(session.controller?.signal.aborted) throw error}
    if(response && !response.ok){
      const data=await response.json().catch(()=>({}))
      return {status:response.status,body:{error:data?.error==='exceeds-custom-exercise-limit'?'limit':'create'}}
    }
    const data=response && await response.json().catch(()=>null)
    id=data?.id ?? data?.exercise_template?.id
    if(!validId(id)){
      // The preflight found no such title. Only accept one new compatible custom entry.
      const fresh=await catalogue(send)
      if(!fresh.items) return fresh
      const match=existingMatch(exercise,fresh.items)
      if(!match.id || list.items.some(item=>String(item.id)===String(match.id)))
        return {status:502,body:{error:'unconfirmed'}}
      id=match.id
    }
  }else if(action!=='link' || !id) return {status:409}
  if(session.controller?.signal.aborted) return {status:401}
  if(session.links){
    try{await session.links.save(name,id)}
    catch{return {status:503,body:{error:'save-link'}}}
  }
  session.custom.set(name,{id,unit:exercise.exercise_type==='duration'?'s':'reps'})
  return {status:200,body:{linked:true}}
}
module.exports={customExercise,templates,validId,catalogue,existingMatch,matchesType}
