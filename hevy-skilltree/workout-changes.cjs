const {historyTemplates}=require('./history.cjs')

// A skill can be relinked to a different custom exercise between daily checks.
function dailySummary(snapshot,session){
  if(!snapshot) return null
  const {checkedAt,qualified,targets,templates}=snapshot
  for(const name of qualified){
    const match=historyTemplates.get(name)??session.custom.get(name)
    if(!match || templates?.[name]!==String(match.id)) return null
  }
  return {checkedAt,qualified,targets}
}

// The event feed includes the current workout, never a complete before/after diff.
// A deletion, an edit or an incomplete page requires a fresh all-time comparison.
async function changedExercises(snapshot,session,read){
  if(!snapshot?.since || !snapshot.templates) return null
  const matches=new Map([...historyTemplates,...session.custom])
  const changed=new Set()
  for(const [name,match] of matches){
    if(snapshot.templates[name]!==String(match.id)) changed.add(name)
  }
  const since=new Date(snapshot.since-60000).toISOString()
  const response=await read('/workouts/events?page=1&pageSize=10&since='+encodeURIComponent(since))
  if(!response.ok) return null
  const {page,page_count,events}=await response.json()
  if(page!==1 || ![0,1].includes(page_count) || !Array.isArray(events)) return null
  const ids=new Set()
  for(const {type,workout} of events){
    if(type!=='updated' || !Array.isArray(workout?.exercises) ||
       !(Date.parse(workout.created_at)>snapshot.since) ||
       Date.parse(workout.updated_at)!==Date.parse(workout.created_at)) return null
    for(const exercise of workout.exercises){
      if(!exercise?.exercise_template_id) return null
      ids.add(String(exercise.exercise_template_id))
    }
  }
  for(const [name,match] of matches) if(ids.has(String(match.id))) changed.add(name)
  return [...changed]
}
module.exports={changedExercises,dailySummary}
