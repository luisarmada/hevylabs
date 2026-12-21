// Independent history allowlist. Never infer a match from a thumbnail or variation.
// Arch body hold uses seconds, while the illustrated Superman template logs reps.
const matches=[
  ['Dead hang','B9380898','s'],
  ['Front lever','0E608350','s'],
  ['L-sit','6D54A050','s'],
  ['Side plank','E3EDA509','s'],
  ['Handstand','BE3615CF','s'],
  ['Reverse plank','99B49684','s'],
  ['Scapular pull-up','C7AE420A','reps'],
  ['Pull-up','1B2B1E7C','reps'],
  ['Chin-up','29083183','reps'],
  ['Muscle-up','9F9C164B','reps'],
  ['Inverted row','425805F4','reps'],
  ['Knee raise','08590920','reps'],
  ['Leg raise','F8356514','reps'],
  ['Toes to bar','B94E35E1','reps'],
  ['Hyperextension','4F5866F8','reps'],
  ['Dragon flag','AFC29472','reps'],
  ['Kneeling ab wheel','99D5F10E','reps'],
  ['Pike push-up','0EFE8162','reps'],
  ['Parallel bar dip','28BB4A95','reps'],
  ['Ring dip','51A0EDAA','reps'],
  ['Handstand push-up','90B04F96','reps'],
  ['Incline push-up','39C99849','reps'],
  ['Push-up','392887AA','reps'],
  ['Diamond push-up','6575F52D','reps'],
  ['One-arm push-up','B140095E','reps'],
  ['Ring push-up','AEA56BDC','reps'],
  ['Bodyweight squat','9694DA61','reps'],
  ['Glute bridge','CDA23948','reps'],
  ['Single-leg bridge','CBC0D834','reps'],
  ['Assisted pistol squat','5BFF35BA','reps'],
  ['Pistol squat','3FF6A22E','reps'],
  ['Nordic curl','108D7A14','reps'],
  ['Step-up','128A2381','reps'],
  ['Pallof press','CC55119B','reps']
]
const historyTemplates=new Map(matches.map(([name,id,unit])=>[name,{id,unit}]))
const dayMs=86400000

function summarize(rows,{id,unit},now){
  const workouts=new Map()
  for(const row of rows){
    if(String(row.exercise_template_id)!==String(id) || row.set_type==='warmup' || !row.workout_id) continue
    const date=Date.parse(row.workout_start_time)
    const value=unit==='s'?row.duration_seconds:row.reps
    if(!Number.isFinite(date) || date<0 || date>now || !Number.isFinite(value) || value<=0) continue
    const kg=Number.isFinite(row.weight_kg)?row.weight_kg:0
    const set={value,kg}
    if(!workouts.has(row.workout_id)) workouts.set(row.workout_id,{date,sets:[]})
    workouts.get(row.workout_id).sets.push(set)
  }
  const ordered=[...workouts.values()].sort((a,b)=>b.date-a.date)
  function range(start){
    let best=null
    const sessions=[]
    for(const workout of ordered){
      if(workout.date<start) break
      if(sessions.length<3) sessions.push(workout)
      for(const set of workout.sets){
        if(!best || set.value>best.value || (set.value===best.value && set.kg>best.kg)) best=set
      }
    }
    return {unit,best,sessions}
  }
  const yearAgo=new Date(now)
  yearAgo.setUTCFullYear(yearAgo.getUTCFullYear()-1)
  if(yearAgo.getUTCMonth()!==new Date(now).getUTCMonth()) yearAgo.setUTCDate(0)
  return {'90D':range(now-90*dayMs),'1Y':range(yearAgo.getTime()),'All time':range(0)}
}

async function exerciseHistory(session,name,read){
  const match=historyTemplates.get(name) ?? session.custom?.get(name)
  if(!match) return {status:404}
  const now=Date.now()
  session.history??=new Map()
  const cached=session.history.get(name)
  if(cached && cached.until>now) return cached.request
  const query=new URLSearchParams({
    start_date:new Date(0).toISOString(),
    end_date:new Date(now).toISOString()
  })
  const request=read('/exercise_history/'+encodeURIComponent(match.id)+'?'+query).then(async response=>{
    if(!response.ok) return {status:response.status}
    const data=await response.json()
    if(!Array.isArray(data.exercise_history)) return {status:502}
    return {status:200,record:summarize(data.exercise_history,match,now)}
  })
  session.history.set(name,{request,until:now+60000})
  try{
    const result=await request
    if(result.status!==200) session.history.delete(name)
    return result
  }catch(error){
    session.history.delete(name)
    throw error
  }
}
module.exports={historyTemplates,exerciseHistory,summarize}
