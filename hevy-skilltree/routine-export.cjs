const {pinDemo,missingContent,skilltreeFolder}=require('./hevy-demos.cjs')
const {randomUUID}=require('node:crypto')
const {restoreLinks}=require('./restore-links.cjs')
const {plan,workFromNames,warmupNote,alternatives:substitutes}=require('./public/routine.js')
const {historyTemplates}=require('./history.cjs')
const {customExercise,templates,validId,catalogue,existingMatch,matchesType}=require('./custom-exercise.cjs')

const title='Recommended Routine · Skilltree'
const notes=`Train 3 days a week with a rest day between sessions.

Warm-up · 5 min
Follow the drills in the Warm Up note.

Strength · 3 pairs
Alternate the two exercises for 3 rounds before moving to the next pair. Rest 90 s after each set.

Core · 3 rounds
Cycle through all three exercises. Rest 60 s after each set.

When to progress
• Strength · 5–8 reps, aim for 3×8
• Core · 8–12 reps, aim for 3×12
• Holds · 10–30 s, aim for 3×30 s

Once all 3 sets are clean at the top of the range, try a harder variation at the bottom of its range.

Adapted from the r/bodyweightfitness wiki.`
function fail(status,error){throw Object.assign(new Error(error),{status,error})}
async function remote(send,path,body,method){
  const response=await send(path,body,method)
  if(!response.ok){
    const data=await response.json().catch(()=>null)
    fail(response.status,data?.error==='routine-limit-exceeded'?'limit':'routine')
  }
  return response.json()
}
function entries(names){
  const slots=plan(new Set()).flatMap(b=>b.rows)
  if(!Array.isArray(names)||names.length!==slots.length || slots.some((s,i)=>!s.options.includes(names[i]))) fail(400,'workout')
  return workFromNames(names).flatMap((b,i)=>b.rows.map(row=>({...row,group:i+1,rest:b.rest})))
}

// Never infer a link from artwork or an unreviewed near-match.
function resolve(row,items,custom){
  const {name,group,target}=row
  const available=n=>{
    const match=historyTemplates.get(n)
    return match && items.some(item=>!item.is_custom && item.id===match.id)
  }
  const verified=available(name) && historyTemplates.get(name)
  const template=templates.get(name)
  const linked=custom.get(name)
  const usable=linked && items.some(item=>item.is_custom && String(item.id)===String(linked.id) && matchesType(template,item.type))
  if(verified || usable) return {name,group,target,kind:'linked',id:verified?.id||linked.id,alternatives:[]}
  const alternatives=substitutes(row).filter(available)
  const match=template && existingMatch(template,items)
  const kind=match?.status!==200?'conflict':match.id?'link':'create'
  return {name,group,target,kind,id:match?.id,alternatives}
}
function extract(data){
  const value=data?.routine??data
  const item=Array.isArray(value)?value[0]:value
  if(!validId(item?.id)) fail(502,'response')
  return item
}
function reference(r,recovered=false){
  return {id:String(r.id),title:r.title,folder:r.folder_id??null,updated:r.updated_at??null,recovered,
    notes:r.exercises?.map(row=>row.pinned_notes?.map(n=>({content:n.content}))??(row.notes?[{content:row.notes}]:[])),
    ids:r.exercises?.map(row=>String(row.exercise_template_id))}
}
async function destination(session,send){
  const saved=session.links.routine()
  if(saved){
    const res=await send('/routines/'+encodeURIComponent(saved.id))
    if(res.ok){
      const item=extract(await res.json())
      if(String(item.id)!==String(saved.id)) fail(409,'changed')
      return reference(item)
    }
    if(res.status!==404) fail(res.status,'routine')
  }
  // Recover after local expiry or an interrupted save. Never overwrite by name alone.
  const matches=[]
  let pages=1
  for(let page=1;page<=pages;page++){
    const data=await remote(send,'/routines?page='+page+'&pageSize=10')
    pages=data.page_count
    if(!Array.isArray(data.routines)||!Number.isInteger(pages)||pages<0||pages>100) fail(502,'catalogue')
    for(const item of data.routines) if(item.title===title) matches.push(item)
  }
  if(matches.length>1) fail(409,'ambiguous')
  return matches.length?reference(extract(matches[0]),true):null
}
const warmupId='79EF4E4F'
function buildRoutine(rows,ids,existing){
  const exercises=rows.map(({name,group,rest,target})=>{
    const hold=target.endsWith(' s')
    const [start,end]=target.split('–').map(n=>parseInt(n,10))
    const set={type:'normal',reps:!hold&&!end?start:null,
      rep_range:!hold&&end?{start,end}:null,duration_seconds:hold?start:null}
    const id=String(ids.get(name))
    const pins=[...(existing?.notes?.[existing.ids.indexOf(id)]??[])]
    // Use the final selection after substitutions. Custom templates already have global pins.
    if(historyTemplates.get(name)?.id===id){
      const content=missingContent(name,pins)
      if(content) pins.push({content})
    }
    return {exercise_template_id:id,superset_id:group,...(pins.length?{pinned_notes:pins}:{}),
      rest_seconds:rest,sets:Array.from({length:3},()=>({...set}))}
  })
  exercises.unshift({
    exercise_template_id:warmupId,superset_id:null,rest_seconds:0,
    pinned_notes:[{content:warmupNote(rows.map(row=>row.name))}],
    sets:[{type:'warmup',duration_seconds:300}]
  })
  if(existing?.id){
    // Match the shape Hevy accepts for updates. Omit absent rep ranges on holds.
    for(const exercise of exercises){
      for(const set of exercise.sets){
        set.weight_kg=set.distance_meters=set.custom_metric=null
        set.reps??=null
        if(!set.rep_range) delete set.rep_range
      }
      // Keep multiple routine notes distinct. A single note also fits the legacy PUT field.
      if(!exercise.pinned_notes?.length) exercise.notes=null
      else if(exercise.pinned_notes.length===1){
        exercise.notes=exercise.pinned_notes[0].content
        delete exercise.pinned_notes
      }
    }
  }
  return {routine:{title:existing?.title||title,folder_id:existing?.folder??null,notes,exercises}}
}
async function list(send){
  const data=await catalogue(send)
  if(!data.items) fail(data.status,'catalogue')
  if(!data.items.some(item=>item.id===warmupId && !item.is_custom && item.type==='duration'))
    fail(409,'warmup')
  return data.items
}
function routineState(session,existing){
  if(!existing) return {update:false}
  const saved=session.links.routine()
  if(saved?.id===existing.id && saved.selection){
    return {update:true,selection:saved.selection}
  }
  // Older exports predate the saved selection. Match their work slots by template ID.
  if(!existing.ids?.length) return {update:true}
  const custom=session.links.read()
  const slots=plan(new Set()).flatMap(block=>block.rows)
  const ids=existing.ids.slice(-slots.length)
  const matches=slots.map(({options},i)=>options.filter(name=>{
    const choice=saved?.substitutions?.[name]??name
    const id=historyTemplates.get(choice)?.id??custom.get(choice)
    return id!=null && String(id)===ids[i]
  }))
  return {update:true,matches}
}
async function preview(session,data,send){
  const work=entries(data?.names)
  const existing=await destination(session,send)
  const items=await list(send)
  // A server restart or image request failure can leave saved links pending.
  // The preview has already fetched the complete catalogue, so verify them here too.
  if(session.savedLinks?.size) restoreLinks(session,items)
  const preferences=session.links.routine()
  const rows=work.map(row=>{
    const result=resolve(row,items,session.custom)
    const preferred=preferences?.substitutions?.[row.name]
    if(result.alternatives.includes(preferred)) result.preferred=preferred
    return result
  })
  const token=randomUUID()
  session.routineDraft={token,rows,existing,until:Date.now()+10*60000}
  return {token,defaultFolder:existing?.folder==null,rows:rows.map(({id,...rest})=>rest),title:existing?.title||title,notes,
    ...routineState(session,existing),recovered:!!existing?.recovered}
}
async function save(session,data,send){
  const draft=session.routineDraft
  if(!draft || draft.until<Date.now() || data?.token!==draft.token) fail(409,'changed')
  if(data.confirm!==true || !Array.isArray(data.choices) ||
    data.choices.length!==draft.rows.length || (draft.existing?.recovered && data.replace!==true)) fail(400,'confirm')
  const chosen=[],unresolved=[]
  const substitutions={...session.links.routine()?.substitutions}
  const ids=new Map()
  for(const [index,row] of draft.rows.entries()){
    const choice=data.choices[index]
    if(choice===row.name){
      if(row.kind==='conflict') fail(409,'conflict')
      if(row.kind==='linked') ids.set(choice,row.id)
      else unresolved.push(row)
    }else if(!row.alternatives.includes(choice)) fail(400,'choice')
    else ids.set(choice,historyTemplates.get(choice).id)
    chosen.push(choice)
    if(choice===row.name) delete substitutions[row.name]
    else substitutions[row.name]=choice
  }
  if(unresolved.length && data.confirmExercises!==true) fail(400,'confirm')
  delete session.routineDraft
  const existing=await destination(session,send)
  if(JSON.stringify(existing)!==JSON.stringify(draft.existing)) fail(409,'changed')
  const items=await list(send)
  const rows=entries(chosen)
  for(const row of rows){
    const resolved=resolve(row,items,session.custom)
    const pending=unresolved.find(item=>item.name===row.name)
    if(pending ? resolved.kind!==pending.kind || resolved.id!==pending.id :
       resolved.kind!=='linked'||String(resolved.id)!==String(ids.get(row.name))) fail(409,'changed')
  }
  function resume(done){
    const token=randomUUID()
    const next=draft.rows.map((row,i)=>ids.has(chosen[i])
      ? {...row,name:chosen[i],kind:'linked',id:ids.get(chosen[i]),alternatives:[]}
      : {...row,alternatives:[]})
    session.routineDraft={...draft,rows:next,token,linked:draft.linked??unresolved.map(row=>row.name),
      done:[...(draft.done||[]),...done],selection:draft.selection??draft.rows.map(r=>r.name),
      substitutions:draft.substitutions??substitutions}
    return {continueToken:token}
  }
  for(const row of unresolved){
    if(ids.has(row.name)) continue
    const result=await customExercise(session,row.name,row.kind,send,items)
    if(result.status!==200){
      const reason=result.body?.error
      const error=reason==='limit'?'exercise-limit':reason==='save-link'?'save-link':
        reason==='unconfirmed'?'exercise-response':'exercise'
      throw Object.assign(new Error(error),{status:result.status,error,exercise:row.name})
    }
    ids.set(row.name,session.custom.get(row.name).id)
    // A 204 create can require a second full catalogue read to recover the new ID.
    if(session.noteBatch && row.kind==='create' && send.calls>=12) return resume([])
  }
  const folder=existing?.folder??await skilltreeFolder(send)
  // A Worker can continue the confirmed export across bounded requests.
  // Revalidate the destination and template IDs on each continuation.
  const pendingNotes=chosen.filter(name=>templates.has(name) && !draft.done?.includes(name))
  const batch=pendingNotes.slice(0,session.noteBatch && unresolved.length>4 ? 0 : session.noteBatch??pendingNotes.length)
  for(const name of batch){
    try{await pinDemo(send,name,ids.get(name))}
    catch(error){
      throw Object.assign(new Error('notes'),{status:error.status||502,error:'notes',exercise:name})
    }
  }
  if(batch.length<pendingNotes.length) return resume(batch)
  const payload=buildRoutine(rows,ids,{...existing,folder})
  const path=existing?'/routines/'+encodeURIComponent(existing.id):'/routines'
  const saved=extract(await remote(send,path,payload,existing?'PUT':'POST'))
  if(existing && String(saved.id)!==existing.id) fail(502,'response')
  session.controller?.signal.throwIfAborted()
  const selection=draft.selection??draft.rows.map(row=>row.name)
  await session.links.saveRoutine({id:String(saved.id),substitutions:draft.substitutions??substitutions,selection})
  return {selection,updated:!!existing,linked:draft.linked??unresolved.map(row=>row.name)}
}
async function routineRoute(session,commit,data,send){
  try{
    if(commit==='status'){
      return {status:200,body:routineState(session,await destination(session,send))}
    }
    const body=await (commit?save:preview)(session,data,send)
    return {status:200,body}
  }catch(error){
    if(session.controller?.signal.aborted) return {status:401,body:{error:'expired'}}
    const body={error:error.error||'unavailable'}
    if(templates.has(error.exercise)) body.exercise=error.exercise
    return {status:error.status||502,body}
  }
}
module.exports={routineRoute,buildRoutine,entries,resolve}
