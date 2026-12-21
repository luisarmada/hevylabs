const test=require('node:test')
const assert=require('node:assert/strict')
const {routineRoute}=require('../routine-export.cjs')
const {plan}=require('../public/routine.js')
const {historyTemplates}=require('../history.cjs')
const names=plan(new Set(),{'Push-up':'Frog stand',Squat:'Split squat'}).flatMap(b=>b.rows.map(r=>r.name))

function fixture(){
  const items=Array.from(historyTemplates.values(),({id})=>({id,is_custom:false}))
  items.push({title:'Warm Up',id:'79EF4E4F',is_custom:false,type:'duration'})
  const writes=[]
  let saved
  const routines=[]
  const session={custom:new Map(),links:{routine:()=>saved,saveRoutine:x=>saved=x,save(){}}}
  const ok=data=>({ok:true,json:async()=>data})
  async function send(path,body,method){
    if(body) writes.push({path,body,method})
    if(path.startsWith('/exercise_templates?')) return ok({exercise_templates:items,page_count:1})
    if(path.startsWith('/routines?')) return ok({routines,page_count:1})
    if(path==='/exercise_templates'){
      const item={id:'custom-'+items.length,title:body.exercise.title,is_custom:true,type:body.exercise.exercise_type}
      items.push(item)
      return ok(item)
    }
    if(body) routines[0]={id:'rr',...body.routine}
    return ok({routine:routines[0]})
  }
  async function preview(namesOverride=names){
    const result=await routineRoute(session,false,{names:namesOverride},send)
    assert.equal(result.status,200)
    return result.body
  }
  function save(draft,extra={}){
    return routineRoute(session,true,{token:draft.token,choices:draft.rows.map(r=>r.name),
      confirm:true,confirmExercises:true,...extra},send)
  }
  const status=async()=>(await routineRoute(session,'status',null,send)).body
  return {writes,preview,save,routines,items,status}
}

test('requires consent, validates alternatives and exports reviewed sets only once',async()=>{
  const {writes,preview,save}=fixture()
  const draft=await preview()
  const choices=draft.rows.map(r=>r.name)
  const i=choices.indexOf('Frog stand')
  assert.ok(draft.rows[i].alternatives.includes('Push-up'))
  assert.equal(draft.rows.length,9)
  assert.equal((await save(draft,{confirmExercises:false})).status,400)
  choices[i]='Pull-up'
  assert.equal((await save(draft,{choices})).status,400)
  assert.equal(writes.length,0)
  choices[i]='Push-up'
  assert.equal((await save(draft,{choices})).status,200)
  assert.equal((await save(draft)).status,409)
  assert.ok(!writes.some(w=>w.body.exercise?.title==='Frog stand'))
  const {method,body:{routine}}=writes.at(-1)
  assert.equal(method,'POST')
  assert.match(routine.notes,/3×8/)
  const work=routine.exercises.slice(-9)
  assert.equal(routine.exercises.length,10)
  const prep=routine.exercises[0]
  assert.equal(prep.exercise_template_id,'79EF4E4F')
  assert.equal(prep.superset_id,null)
  assert.deepEqual(prep.sets,[{type:'warmup',duration_seconds:300}])
  assert.match(prep.pinned_notes[0].content,/Wrist prep · 10\+ reps\nDead bugs · 30 s/)
  assert.deepEqual(work.map(r=>r.superset_id),[1,1,2,2,3,3,4,4,4])
  assert.deepEqual(work.map(r=>r.rest_seconds),[90,90,90,90,90,90,60,60,60])
  assert.ok(work.every(r=>r.sets.length===3))
  assert.equal(work[2].sets[0].duration_seconds,10)
  assert.deepEqual(work[5].sets[0].rep_range,{start:5,end:8})
  assert.deepEqual(work[7].sets[0].rep_range,{start:8,end:12})
  assert.equal(work[5].exercise_template_id,historyTemplates.get('Push-up').id)
})

test('updates the saved routine in place and rejects stale previews',async()=>{
  const {writes,preview,save,routines}=fixture()
  assert.equal((await save(await preview())).status,200)
  writes.length=0
  const old=await preview()
  assert.ok(old.update)
  routines[0].folder_id=7
  assert.equal((await save(old)).status,409)
  assert.equal(writes.length,0)
  assert.equal((await save(await preview())).status,200)
  assert.equal(writes.length,1)
  assert.equal(writes[0].method,'PUT')
  assert.equal(writes[0].path,'/routines/rr')
  assert.equal(writes[0].body.routine.folder_id,7)
})

test('a title match alone never authorises replacement',async()=>{
  const {writes,preview,save,routines}=fixture()
  routines.push({title:'Recommended Routine · Skilltree',id:'rr'})
  const draft=await preview()
  assert.ok(draft.recovered)
  assert.equal((await save(draft)).status,400)
  assert.equal(writes.length,0)
})


test('remembers verified substitutions by source across rebuilds and clears them on reverting',async()=>{
  const {preview,save,items}=fixture()
  const draft=await preview()
  const choices=draft.rows.map(r=>r.name==='Frog stand'?'Push-up':r.name)
  const preferred=d=>d.rows.find(r=>r.name==='Frog stand')?.preferred
  assert.equal((await save(draft,{choices,confirmExercises:false})).status,400)
  assert.equal(preferred(await preview()),undefined)
  assert.equal((await save(await preview(),{choices})).status,200)
  const changed=await preview(names.map(n=>n==='Frog stand'?'Diamond push-up':n))
  assert.ok(changed.rows.every(r=>!r.preferred))
  assert.equal((await save(changed)).status,200)
  assert.equal(preferred(await preview()),'Push-up')
  const [removed]=items.splice(items.findIndex(i=>i.id===historyTemplates.get('Push-up').id),1)
  assert.equal(preferred(await preview()),undefined)
  items.push(removed)
  assert.equal((await save(await preview())).status,200)
  assert.equal(preferred(await preview()),undefined)
})

test('required warm-up follows substitutions on update and ignores custom name collisions',async()=>{
  const {items,preview,save,writes}=fixture()
  items.push({title:'Wrist prep',id:'other',is_custom:true,type:'duration'})
  const first=await preview(names.map(n=>n==='Split squat'?'Bodyweight squat':n))
  assert.equal((await save(first,{warmup:false})).status,200)
  assert.equal(writes.at(-1).body.routine.exercises[0].exercise_template_id,'79EF4E4F')
  const draft=await preview()
  const choices=draft.rows.map(r=>r.name==='Split squat'?'Pistol squat':r.name)
  assert.equal((await save(draft,{choices})).status,200)
  const exercises=writes.at(-1).body.routine.exercises
  assert.equal(exercises.length,10)
  assert.match(exercises[0].pinned_notes[0].content,/Easier squat variation · 10 reps/)
  assert.ok(!writes.some(w=>w.body.exercise?.title==='Wrist prep'))
})

test('missing built-in Warm Up stops the save before any writes',async()=>{
  const {items,preview,save,writes}=fixture()
  const draft=await preview()
  items.splice(items.findIndex(item=>item.id==='79EF4E4F'),1)
  assert.equal((await save(draft)).body.error,'warmup')
  assert.equal(writes.length,0)
})

test('status follows only successful saves and remembers the builder selection before substitutions',async()=>{
  const {preview,save,status,writes}=fixture()
  assert.deepEqual(await status(),{update:false})
  assert.equal(writes.length,0)
  const draft=await preview()
  const choices=draft.rows.map(row=>row.name==='Frog stand'?'Push-up':row.name)
  assert.equal((await save(draft,{choices})).status,200)
  assert.deepEqual(await status(),{update:true,selection:names})
  const rebuilt=names.map(name=>name==='Dead hang'?'Pull-up':name)
  const next=await preview(rebuilt)
  assert.deepEqual(next.selection,names)
  assert.equal((await save(next,{confirm:false})).status,400)
  assert.deepEqual((await status()).selection,names)
  assert.equal((await save(next)).status,200)
  assert.deepEqual((await status()).selection,rebuilt)
})
test('verified Hevy options cannot downgrade a skill',async()=>{
  const {preview,save}=fixture()
  const draft=await preview(names.map(n=>n==='Frog stand'?'Archer push-up':n))
  const row=draft.rows.find(r=>r.name==='Archer push-up')
  assert.deepEqual(row.alternatives,['One-arm push-up'])
  const choices=draft.rows.map(r=>r===row?'Push-up':r.name)
  assert.equal((await save(draft,{choices})).status,400)
})

