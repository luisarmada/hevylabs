const {test}=require('node:test')
const assert=require('node:assert/strict')
const {plan,warmup,changes}=require('../public/routine.js')
const {routes}=require('../public/skills.js')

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
  assert.deepEqual(blocks[2].rows.map(r=>r.name),['Vertical row','Diamond push-up'])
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
  const saved={'Push-up':'Wall push-up',Squat:'Split squat'}
  const done=new Set(['Wall push-up','Push-up','Split squat'])
  const work=plan(done,{},saved)
  assert.equal(work[2].rows[1].name,'Wall push-up')
  assert.deepEqual(changes(work,done).map(r=>[r.name,r.to]),[
    ['Split squat','Bulgarian split squat'],['Wall push-up','Push-up']
  ])
  assert.equal(work[2].rows[1].name,'Wall push-up')
  assert.deepEqual(changes(work,new Set()),[])
})
test('review identifies custom rows and avoids unrelated alternatives at the end of a path',()=>{
  const done=new Set(['Support hold','Ring Pallof press','One-arm row','Pistol squat'])
  const work=plan(done,{Squat:'Pistol squat'})
  const proposed=changes(work,done)
  assert.deepEqual(proposed.map(r=>r.to),['Weighted pistol squat','Negative dip'])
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
