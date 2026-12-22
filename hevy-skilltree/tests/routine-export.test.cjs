const test=require('node:test')
const assert=require('node:assert/strict')
const {routineRoute}=require('../routine-export.cjs')
const {plan}=require('../public/routine.js')
const {historyTemplates}=require('../history.cjs')
const names=plan(new Set(),{'Push-up':'Frog stand',Squat:'Split squat'}).flatMap(b=>b.rows.map(r=>r.name))

function fixture(createResponse){
  const items=Array.from(historyTemplates.values(),({id})=>({id,is_custom:false}))
  items.push({title:'Warm Up',id:'79EF4E4F',is_custom:false,type:'duration'})
  const writes=[],pins=[],folders=[]
  let saved
  const routines=[]
  const session={custom:new Map(),links:{routine:()=>saved,saveRoutine:x=>saved=x,save(){}}}
  const ok=data=>({ok:true,json:async()=>data})
  async function send(path,body,method){
    if(body) writes.push({path,body,method})
    if(path.startsWith('/routine_folders?')) return ok({page_count:1,routine_folders:folders})
    if(path==='/routine_folders'){
      folders.push({id:55,...body.routine_folder})
      return ok(folders[0])
    }
    if(path.startsWith('/pinned_notes?')){
      const id=new URL(path,'http://localhost').searchParams.get('exercise_template_id')
      return ok({page_count:1,pinned_notes:pins.filter(n=>n.exercise_template_id===id)})
    }
    if(path==='/pinned_notes'){
      pins.push(body.pinned_note)
      return ok(body.pinned_note)
    }
    if(path.startsWith('/exercise_templates?')) return ok({exercise_templates:items,page_count:1})
    if(path.startsWith('/routines?')) return ok({routines,page_count:1})
    if(path==='/exercise_templates'){
      const item={id:'custom-'+items.length,title:body.exercise.title,is_custom:true,type:body.exercise.exercise_type}
      items.push(item)
      return createResponse?createResponse(item):ok(item)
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
  return {writes,preview,save,routines,items,status,pins,folders}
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
  assert.match(exercises[0].notes,/Easier squat variation · 10 reps/)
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
test('Hevy bodyweight read types survive linking, routine updates and session restore',async()=>{
  const {restoreLinks}=require('../custom-links.cjs')
  for(const [name,type] of [['Chest-to-bar pull-up','bodyweight_weighted'],['Assisted chin-up','bodyweight_assisted']]){
    const {items,preview,save,writes}=fixture()
    const selection=[name,'Weighted pistol squat','Straight bar dip','Glute bridge','Tuck front lever',
      'Archer push-up','Dragon press','Tuck flag','Arch body hold']
    const item={id:'existing-id',title:name,is_custom:true,type}
    items.push(item)
    const first=await preview(selection)
    assert.equal(first.rows[0].kind,'link')
    assert.equal((await save(first)).status,200)
    assert.equal(writes.at(-1).body.routine.exercises[1].exercise_template_id,item.id)
    assert.ok(!writes.some(w=>w.body.exercise?.title===name))
    const next=await preview(selection)
    assert.equal(next.rows[0].kind,'linked')
    assert.equal((await save(next)).status,200)
    assert.equal(writes.at(-1).method,'PUT')
    const session={savedLinks:new Map([[name,item.id]]),custom:new Map()}
    restoreLinks(session,items)
    assert.deepEqual(session.custom.get(name),{id:item.id,unit:'reps'})
    item.type='duration'
    assert.equal((await preview(selection)).rows[0].kind,'conflict')
  }
})

test('recovers a committed creation without repeating a POST when the response is missing',async()=>{
  for(const response of [()=>new Response(null,{status:204}),()=>new Response('created'),
    ()=>{throw new Error('connection reset')}]){
    const {preview,save,writes,items}=fixture(item=>{
      if(item.type==='bodyweight_reps') item.type='bodyweight_weighted'
      return response()
    })
    const draft=await preview()
    assert.equal((await save(draft)).status,200)
    const posts=writes.filter(w=>w.path==='/exercise_templates')
    assert.equal(posts.length,draft.rows.filter(r=>r.kind==='create').length)
    const ids=writes.at(-1).body.routine.exercises.map(e=>e.exercise_template_id)
    for(const item of items.filter(i=>i.is_custom)) assert.ok(ids.includes(item.id))
  }
})

test('ambiguous exercise readback stops before writing a routine',async()=>{
  const {preview,save,writes,items}=fixture(item=>{
    items.push({...item,id:'second'})
    return new Response(null,{status:204})
  })
  const result=await save(await preview())
  assert.equal(result.body.error,'exercise-response')
  assert.ok(result.body.exercise)
  assert.equal(writes.length,1)
})

test('saves to one Skilltree folder and pins one demo per custom exercise across updates',async()=>{
  const {preview,save,routines,pins,folders,writes,items}=fixture()
  assert.equal((await save(await preview())).status,200)
  assert.equal(routines[0].folder_id,55)
  assert.equal(folders[0].title,'Hevy Skilltree')
  assert.equal(pins.length,items.filter(i=>i.is_custom).length)
  assert.ok(pins.every(n=>n.content.includes('\nDemo: https://www.youtube.com/watch?v=')))
  const count=pins.length
  routines[0].folder_id=null
  routines[0].exercises[1].pinned_notes=[{content:'Personal reminder'}]
  assert.equal((await save(await preview())).status,200)
  assert.equal(routines[0].folder_id,55)
  const reminders=routines[0].exercises[1].pinned_notes
  assert.equal(reminders.length,2)
  assert.equal(reminders[0].content,'Personal reminder')
  assert.match(reminders[1].content,/Demo: https:/)
  assert.equal((await save(await preview())).status,200)
  assert.deepEqual(routines[0].exercises[1].pinned_notes,reminders)
  assert.ok(routines[0].exercises.every(e=>e.sets.every(s=>s.rep_range!==null)))
  assert.equal(pins.length,count)
  assert.equal(writes.filter(w=>w.path==='/routine_folders').length,1)
})

test('verified substitutes get one routine-only demo while custom exercises keep their global pin',async()=>{
  const {preview,save,routines,pins}=fixture()
  const {missingContent}=require('../hevy-demos.cjs')
  const draft=await preview()
  const choices=draft.rows.map(r=>r.name==='Frog stand'?'Push-up':r.name)
  const id=historyTemplates.get('Push-up').id
  const cue=missingContent('Push-up',[])
  assert.equal((await save(draft,{choices})).status,200)
  const find=()=>routines[0].exercises.find(e=>e.exercise_template_id===id)
  assert.deepEqual(find().pinned_notes,[{content:cue}])
  assert.ok(!pins.some(n=>n.exercise_template_id===id))
  assert.ok(routines[0].exercises.slice(1).every(e=>e.pinned_notes?.length===1 || pins.some(n=>n.exercise_template_id===e.exercise_template_id)))
  for(let i=0;i<2;i++){
    assert.equal((await save(await preview(),{choices})).status,200)
    assert.equal(find().notes,cue)
    assert.equal(find().pinned_notes,undefined)
  }
})

test('matches existing short URLs and descriptions independently',()=>{
  const {missingContent}=require('../hevy-demos.cjs')
  const name='Frog stand'
  const [description,demo]=missingContent(name,[]).split('\n')
  const id=demo.split('v=')[1]
  for(const url of ['https://youtu.be/'+id+'?t=5','https://www.youtube.com/shorts/'+id,demo]){
    assert.equal(missingContent(name,[{content:url}]),description)
    assert.equal(missingContent(name,[{content:url},{content:description}]),'')
  }
  assert.equal(missingContent(name,[{content:description}]),demo)
})

test('verified Hevy options cannot downgrade a skill',async()=>{
  const {preview,save}=fixture()
  const draft=await preview(names.map(n=>n==='Frog stand'?'Archer push-up':n))
  const row=draft.rows.find(r=>r.name==='Archer push-up')
  assert.deepEqual(row.alternatives,['One-arm push-up'])
  const choices=draft.rows.map(r=>r===row?'Push-up':r.name)
  assert.equal((await save(draft,{choices})).status,400)
})

