const {test}=require('node:test')
const assert=require('node:assert/strict')
const {plan,warmup,changes,alternatives}=require('../public/routine.js')
const {routes,prerequisites,timedSkills}=require('../public/skills.js')

test('RR has three strength pairs, a core triplet and four baseline warm-up movements',()=>{
  const blocks=plan(new Set())
  assert.deepEqual(blocks.map(b=>[b.rows.length,b.rest]),[[2,90],[2,90],[2,90],[3,60]])
  assert.equal(warmup(blocks).length,4)
  assert.equal(blocks[1].rows[0].target,'10–30 s')
  assert.equal(blocks[2].rows[1].target,'5–8')
  assert.equal(blocks[3].rows[1].target,'8–12')
  const names=new Set(Object.values(routes).flat().map(([name])=>name))
  for(const {rows} of blocks) for(const row of rows){
    assert.ok(row.options.some(name=>names.has(name)))
    assert.equal(row.manual,false)
  }
})
test('RR suggestions use achieved variations from the correct path and adapt warm-up',()=>{
  const done=new Set(['Pull-up','Bulgarian split squat','Parallel bar dip','Nordic curl','Push-up','Diamond push-up','Handstand'])
  const blocks=plan(done)
  assert.equal(warmup(blocks).length,8)
  assert.deepEqual(blocks[0].rows.map(r=>r.name),['Pull-up','Bulgarian split squat'])
  assert.deepEqual(blocks[2].rows.map(r=>r.name),['Incline row','Diamond push-up'])
})
test('manual choices survive changes to achievements and ignore invalid options',()=>{
  const chosen={'Dip':'Support hold','Row':'Handstand','Anti-extension':'Kneeling ab wheel'}
  const done=new Set(['Parallel bar dip','Inverted row','High plank'])
  const blocks=plan(done,chosen)
  assert.equal(blocks[1].rows[0].suggested,'Parallel bar dip')
  assert.equal(blocks[1].rows[0].name,'Support hold')
  assert.equal(blocks[2].rows[0].name,'Inverted row')
  assert.equal(blocks[3].rows[0].target,'8–12')
  assert.equal(plan(done)[1].rows[0].target,'5–8')
})

test('saved workout stays fixed until an explicit rebuild and never skips ahead of the highest new match',()=>{
  const saved={'Push-up':'Incline push-up',Squat:'Split squat'}
  const done=new Set(['Incline push-up','Push-up','Split squat'])
  const work=plan(done,{},saved)
  assert.equal(work[2].rows[1].name,'Incline push-up')
  assert.deepEqual(changes(work,done).map(r=>[r.name,r.to]),[
    ['Split squat','Bulgarian split squat'],['Incline push-up','Push-up']
  ])
  assert.equal(work[2].rows[1].name,'Incline push-up')
  assert.deepEqual(changes(work,new Set()),[])
})
test('review identifies custom rows and avoids unrelated alternatives at the end of a path',()=>{
  const done=new Set(['Support hold','Push-up','One-arm row','Pistol squat'])
  const work=plan(done,{Squat:'Pistol squat'})
  const proposed=changes(work,done)
  assert.deepEqual(proposed.map(r=>r.to),['Weighted pistol squat','Parallel bar dip','Diamond push-up'])
  assert.equal(proposed[0].manual,true)
  for(const {rows} of plan(new Set())){
    for(const {label,options} of rows){
      for(const name of options){
        const achieved=new Set([name])
        for(const change of changes(plan(achieved),achieved)){
          assert.equal(change.label,label)
          assert.ok(options.includes(change.to))
        }
      }
    }
  }
})

test('each skill is trainable in exactly one slot with the same type as its Hevy export',()=>{
  const {historyTemplates}=require('../history.cjs')
  const {templates}=require('../custom-exercise.cjs')
  const all=Object.values(routes).flat().map(([n])=>n)
  const slots=plan(new Set()).flatMap(b=>b.rows)
  assert.deepEqual(slots.flatMap(row=>row.options).sort(),all.sort())
  for(const {label,options} of slots) for(const name of options){
    const row=plan(new Set(),{[label]:name}).flatMap(b=>b.rows).find(r=>r.label===label)
    assert.equal(row.name,name)
    assert.equal(row.target.endsWith(' s'),timedSkills.has(name))
    const verified=historyTemplates.get(name)
    assert.equal(timedSkills.has(name),verified?verified.unit==='s':templates.get(name).exercise_type==='duration',name)
  }
})

test('variation menus exclude lower levels and earlier prerequisites at the same level',()=>{
  const levels=new Map(Object.values(routes).flat().map(([n,l])=>[n,l]))
  for(const {options} of plan(new Set()).flatMap(b=>b.rows)) for(const name of options){
    for(const n of alternatives({name,options})){
      assert.ok(levels.get(n)>=levels.get(name))
      assert.ok(!Object.keys(prerequisites[name]).includes(n))
    }
  }
  const row=plan(new Set(),{'Push-up':'Push-up'})[2].rows[1]
  assert.ok(!alternatives(row).includes('Incline push-up'))
})
test('forks offer different paths and require cross-branch prerequisites',()=>{
  const work=plan(new Set(),{'Pull-up':'Chest-to-bar pull-up','Push-up':'Push-up'})
  const done=new Set(['Pull-up','Chest-to-bar pull-up','Push-up'])
  const fork=changes(work,done).find(r=>r.label==='Push-up')
  assert.ok(fork.choices.includes('Diamond push-up') && fork.choices.includes('Ring push-up'))
  assert.ok(!changes(work,done).some(r=>r.choices.includes('Muscle-up')))
  done.add('Straight bar dip')
  assert.ok(changes(work,done).some(r=>r.choices.includes('Muscle-up')))
})

