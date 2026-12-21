const {randomUUID}=require('node:crypto')
const {plan,warmup}=require('./public/routine.js')
const {historyTemplates}=require('./history.cjs')
const {customExercise,templates,validId,catalogue,existingMatch}=require('./custom-exercise.cjs')

const title='Recommended Routine · Skilltree'
const notes='Full body 3× weekly with a rest day between sessions. Alternate each pair for 3 rounds, resting 90s after each set. Finish with 3 rounds of core, resting 60s. Add reps or hold time with good form. At 3×8 (core 3×12) or 3×30s, choose a harder variation and restart at 5 reps (core 8) or 10s. Adapted from the r/bodyweightfitness wiki.'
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
  const work=plan(new Set(),Object.fromEntries(slots.map((s,i)=>[s.label,names[i]])))
  const prep=warmup(work).map(([label,target])=>{
    const name=({'Arch hangs':'Arch hang','Easier squat variation':'Bodyweight squat','Easier hinge variation':'Bodyweight Romanian deadlift'})[label] || label
    return {name,target,group:null,rest:0,options:[]}
  })
  return [...prep,...work.flatMap((b,i)=>b.rows.map(row=>({...row,group:i+1,rest:b.rest})))]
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
  const usable=linked && items.some(item=>item.is_custom && String(item.id)===String(linked.id) && item.type===template?.exercise_type)
  if(verified || usable) return {name,group,target,kind:'linked',id:verified?.id||linked.id,alternatives:[]}
  const alternatives=row.options.filter(n=>n!==name && available(n))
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
  return {id:String(r.id),title:r.title,folder:r.folder_id??null,updated:r.updated_at??null,recovered}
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
function buildRoutine(rows,ids,existing){
  const exercises=rows.map(({name,group,rest,target})=>{
    const warm=group===null
    const hold=target.endsWith(' s')
    const [start,end]=target.split('–').map(n=>parseInt(n,10))
    const set={type:warm?'warmup':'normal',reps:!hold&&!end?start:null,
      rep_range:!hold&&end?{start,end}:null,duration_seconds:hold?start:null}
    return {exercise_template_id:String(ids.get(name)),superset_id:group,
      rest_seconds:rest,sets:Array.from({length:warm?1:3},()=>({...set}))}
  })
  return {routine:{title:existing?.title||title,folder_id:existing?.folder??null,notes,exercises}}
}
async function list(send){
  const data=await catalogue(send)
  if(!data.items) fail(data.status,'catalogue')
  return data.items
}
async function preview(session,data,send){
  const work=entries(data?.names)
  const existing=await destination(session,send)
  const items=await list(send)
  const rows=work.map(row=>resolve(row,items,session.custom))
  const token=randomUUID()
  session.routineDraft={token,rows,existing,names:data.names,until:Date.now()+10*60000}
  return {token,rows:rows.map(({id,...rest})=>rest),title:existing?.title||title,notes,
    update:!!existing,recovered:!!existing?.recovered,includeWarmup:session.links.routine()?.warmup===true}
}
async function save(session,data,send){
  const draft=session.routineDraft
  if(!draft || draft.until<Date.now() || data?.token!==draft.token) fail(409,'changed')
  if(typeof data.warmup!=='boolean'||data.confirm!==true || !Array.isArray(data.choices) ||
    data.choices.length!==draft.rows.length || (draft.existing?.recovered && data.replace!==true)) fail(400,'confirm')
  const chosen=[],unresolved=[]
  const ids=new Map()
  for(const [index,row] of draft.rows.entries()){
    if(!row.group&&!data.warmup) continue
    const choice=data.choices[index]
    if(choice===row.name){
      if(row.kind==='conflict') fail(409,'conflict')
      if(row.kind==='linked') ids.set(choice,row.id)
      else unresolved.push(row)
    }else if(!row.alternatives.includes(choice)) fail(400,'choice')
    else ids.set(choice,historyTemplates.get(choice).id)
    chosen.push(choice)
  }
  if(unresolved.length && data.confirmExercises!==true) fail(400,'confirm')
  delete session.routineDraft
  const existing=await destination(session,send)
  if(JSON.stringify(existing)!==JSON.stringify(draft.existing)) fail(409,'changed')
  const items=await list(send)
  const rows=entries(chosen.slice(-9)).filter(row=>row.group)
  // Warm-up is the one reviewed by the user, even when a work slot is substituted.
  if(data.warmup) rows.unshift(...entries(draft.names).filter(row=>!row.group))
  for(const row of rows){
    const resolved=resolve(row,items,session.custom)
    const pending=unresolved.find(item=>item.name===row.name)
    if(pending ? resolved.kind!==pending.kind || resolved.id!==pending.id :
       resolved.kind!=='linked'||String(resolved.id)!==String(ids.get(row.name))) fail(409,'changed')
  }
  for(const row of unresolved){
    if(ids.has(row.name)) continue
    const result=await customExercise(session,row.name,row.kind,send,items)
    if(result.status!==200) fail(result.status,result.body?.error==='limit'?'exercise-limit':'exercise')
    ids.set(row.name,session.custom.get(row.name).id)
  }
  const payload=buildRoutine(rows,ids,existing)
  const path=existing?'/routines/'+encodeURIComponent(existing.id):'/routines'
  const saved=extract(await remote(send,path,payload,existing?'PUT':'POST'))
  if(existing && String(saved.id)!==existing.id) fail(502,'response')
  session.controller?.signal.throwIfAborted()
  session.links.saveRoutine({id:String(saved.id),warmup:data.warmup})
  return {updated:!!existing,linked:unresolved.map(row=>row.name)}
}
async function routineRoute(session,commit,data,send){
  try{
    const body=await (commit?save:preview)(session,data,send)
    return {status:200,body}
  }catch(error){
    if(session.controller?.signal.aborted) return {status:401,body:{error:'expired'}}
    return {status:error.status||502,body:{error:error.error||'unavailable'}}
  }
}
module.exports={routineRoute,buildRoutine,entries,resolve}

