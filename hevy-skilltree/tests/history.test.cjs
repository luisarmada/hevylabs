const {test}=require('node:test')
const assert=require('node:assert/strict')
const {historyTemplates,exerciseHistory,summarize}=require('../history.cjs')
const {verified}=require('../exercise-images.cjs')
const {prerequisites}=require('../public/skills.js')

test('only reviewed templates with compatible units can supply history',()=>{
  assert.equal(historyTemplates.size,34)
  for(const [name,{id,unit}] of historyTemplates){
    assert.equal(verified.get(id),name)
    for(const targets of Object.values(prerequisites)){
      if(targets[name]) assert.equal(targets[name].split(' ')[1],unit)
    }
  }
  for(const name of ['Pike hold','Arch body hold','Strict bar muscle-up','Nordic negative','Weighted pistol squat']){
    assert.equal(historyTemplates.has(name),false)
  }
})
test('workout groups, dates, weight, warm-ups and best outside the latest three',()=>{
  const now=Date.now()
  const pull=historyTemplates.get('Pull-up')
  const row=(days,reps)=>({exercise_template_id:pull.id,workout_id:'id'+days,
    workout_start_time:new Date(now-days*86400000).toISOString(),reps,set_type:'normal'})
  const rows=[row(4,12),row(2,6),row(1,8),row(1,7),row(3,5),row(95,22),row(-1,50),
    {...row(1,25),set_type:'warmup'},{...row(3,20),exercise_template_id:'wrong'}]
  const ranges=summarize([...rows,row(400,32)],pull,now)
  assert.equal(ranges['All time'].best.value,32)
  assert.equal(ranges['1Y'].best.value,22)
  const record=ranges['90D']
  assert.equal(record.best.value,12)
  assert.deepEqual(record.sessions.map(s=>s.sets.map(v=>v.value)),[[8,7],[6],[5]])
  const hang=historyTemplates.get('Dead hang')
  const hold={...row(2,50),exercise_template_id:hang.id,duration_seconds:21}
  assert.equal(summarize([hold],hang,now)['All time'].best.value,21)
  assert.equal(summarize(rows,hang,now)['All time'].best,null)
  const press=historyTemplates.get('Pallof press')
  assert.equal(summarize([{...row(2,10),exercise_template_id:press.id,weight_kg:12.5}],press,now)['All time'].best.kg,12.5)
})
test('history uses exact ids, shares in-flight work only within a session and retries failures',async()=>{
  let calls=0
  const read=async path=>{
    calls++
    assert.match(path,/^\/exercise_history\/1B2B1E7C\?start_date=.*&end_date=/)
    assert.equal(new URL(path,'https://example.org').searchParams.get('start_date'),new Date(0).toISOString())
    return Response.json({exercise_history:[]})
  }
  const session={}
  assert.equal((await exerciseHistory(session,'Chest-to-bar pull-up',read)).status,404)
  assert.equal((await exerciseHistory(session,'Pull-up',async()=>new Response(null,{status:403}))).status,403)
  await Promise.all([session,session,{}].map(s=>exerciseHistory(s,'Pull-up',read)))
  assert.equal(calls,2)
})
test('an empty recent window retains older sets and a leap-year calendar boundary',()=>{
  const now=Date.parse('2024-02-29T10:00:00Z')
  const pull=historyTemplates.get('Pull-up')
  const rows=['2023-02-28','2023-02-27'].map((date,i)=>({
    workout_start_time:date+'T10:00:00Z',workout_id:'id'+i,
    exercise_template_id:pull.id,set_type:'normal',reps:10+i
  }))
  const ranges=summarize(rows,pull,now)
  assert.equal(ranges['90D'].best,null)
  assert.equal(ranges['1Y'].best.value,10)
  assert.equal(ranges['All time'].best.value,11)
})
