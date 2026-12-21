const test=require('node:test')
const assert=require('node:assert/strict')
const {routineRoute}=require('../routine-export.cjs')
const {plan}=require('../public/routine.js')
const {historyTemplates}=require('../history.cjs')
const names=plan(new Set()).flatMap(b=>b.rows.map(r=>r.name))

function fixture(){
  const items=Array.from(historyTemplates.values(),({id})=>({id,is_custom:false}))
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
  async function preview(){
    const result=await routineRoute(session,false,{names},send)
    assert.equal(result.status,200)
    return result.body
  }
  function save(draft,extra={}){
    return routineRoute(session,true,{token:draft.token,choices:draft.rows.map(r=>r.name),
      warmup:false,confirm:true,confirmExercises:true,...extra},send)
  }
  return {writes,preview,save,routines}
}

test('requires consent, validates alternatives and exports reviewed sets only once',async()=>{
  const {writes,preview,save}=fixture()
  const draft=await preview()
  const choices=draft.rows.map(r=>r.name)
  const i=choices.indexOf('Wall push-up')
  assert.ok(draft.rows[i].alternatives.includes('Push-up'))
  assert.deepEqual(draft.rows.find(r=>r.name==='Wrist prep').alternatives,[])
  assert.equal((await save(draft,{confirmExercises:false})).status,400)
  choices[i]='Pull-up'
  assert.equal((await save(draft,{choices})).status,400)
  assert.equal(writes.length,0)
  choices[i]='Push-up'
  assert.equal((await save(draft,{choices,warmup:true})).status,200)
  assert.equal((await save(draft)).status,409)
  assert.ok(!writes.some(w=>w.body.exercise?.title==='Wall push-up'))
  const {method,body:{routine}}=writes.at(-1)
  assert.equal(method,'POST')
  assert.match(routine.notes,/3×8/)
  const work=routine.exercises.slice(-9)
  assert.equal(routine.exercises.length,13)
  assert.ok(routine.exercises.slice(0,4).every(r=>r.sets.length===1 && r.sets[0].type==='warmup' && r.superset_id===null))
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

