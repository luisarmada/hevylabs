const {routes}=require('./public/skills.js')
const {historyTemplates}=require('./history.cjs')
const holds=new Set([
  'Tuck front lever','Advanced tuck lever','Straddle front lever','German hang','Tuck back lever',
  'Straddle back lever','Back lever','Tuck hold','Hollow hold','Tuck L-sit','V-sit','Tuck flag',
  'Straddle flag','Human flag','Arch body hold','Dragon press','Manna','One-arm plank','High plank',
  'Pike hold','Support hold','Wall handstand','Ring support hold','Wall headstand','One-arm handstand',
  'Ring shoulder stand','Ring handstand','Frog stand','Crow pose','Tuck planche','Planche','Elbow lever',
  'Straddle planche','Ring planche','Maltese','Table bridge','Bridge','One-leg bridge'
])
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
      exercise_type:holds.has(title)?'duration':title==='Assisted chin-up'?'bodyweight_assisted_reps':'bodyweight_reps'})
  }
}
// The builder also offers movements that do not have tree nodes.
const {plan}=require('./public/routine.js')
function addVariation(title,muscle_group,exercise_type='bodyweight_reps',equipment_category='none'){
  if(!templates.has(title) && !historyTemplates.has(title)){
    templates.set(title,{title,muscle_group,exercise_type,equipment_category,other_muscles:[]})
  }
}
for(const block of plan(new Set())) for(const row of block.rows) for(const name of row.options){
  const muscle=({'Dip':'triceps','Hinge':'hamstrings','Extension':'lower_back'})[row.label] || muscles[row.path]
  const equipment=name.startsWith('Banded')?'resistance_band':name.startsWith('Ring ')?'suspension':'none'
  addVariation(name,muscle,name.endsWith(' plank')?'duration':'bodyweight_reps',equipment)
}
addVariation('Shoulder band warm-up','shoulders','reps_only','resistance_band')
addVariation('Squat sky reaches','quadriceps')
addVariation('Wrist prep','forearms','reps_only')
addVariation('Dead bugs','abdominals','duration')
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
function existingMatch(exercise,items){
  const matches=items.filter(item=>item.title?.trim().toLowerCase()===exercise.title.toLowerCase())
  if(!matches.length) return {status:200}
  const [item]=matches
  if(matches.length!==1 || !item.is_custom || item.type!==exercise.exercise_type || !validId(item.id)) return {status:409}
  return {status:200,id:item.id}
}

async function customExercise(session,name,action,send,checkedItems){
  const exercise=templates.get(name)
  if(!exercise || historyTemplates.has(name)) return {status:404}
  session.custom??=new Map()
  if(!checkedItems && session.custom.has(name)) return {status:200,body:{linked:true}}
  const list=checkedItems?{items:checkedItems}:await catalogue(send)
  if(!list.items) return list
  const existing=existingMatch(exercise,list.items)
  if(existing.status!==200) return existing
  let id=existing.id
  if(action==='preview') return {status:200,body:{exercise,existing:!!id}}
  if(action==='create' && !id){
    const response=await send('/exercise_templates',{exercise})
    if(!response.ok){
      const data=await response.json().catch(()=>({}))
      return {status:response.status,body:{error:data.error==='exceeds-custom-exercise-limit'?'limit':'create'}}
    }
    const data=await response.json()
    id=data.id ?? data.exercise_template?.id
    if(!validId(id)) return {status:502}
  }else if(action!=='link' || !id) return {status:409}
  if(session.controller?.signal.aborted) return {status:401}
  if(session.links){
    try{session.links.save(name,id)}
    catch{return {status:503,body:{error:'save-link'}}}
  }
  session.custom.set(name,{id,unit:exercise.exercise_type==='duration'?'s':'reps'})
  return {status:200,body:{linked:true}}
}
module.exports={customExercise,templates,validId,catalogue,existingMatch}
