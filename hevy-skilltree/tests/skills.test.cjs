const test = require('node:test')
const assert = require('node:assert/strict')
const {routes,branches,skillStatus,milestones,variations} = require('../public/skills.js')
test('unique exercises and searchable variations',()=>{
  assert.deepEqual(Object.keys(routes),Object.keys(branches))
  const names=new Set(Object.values(routes).flat().map(s=>s[0]))
  assert.equal(names.size,122)
  for(const [name,aliases] of Object.entries(variations)){
    assert.ok(names.has(name),name)
    for(const alias of aliases){
      assert.ok(!names.has(alias),alias)
      names.add(alias)
    }
  }
})
test('all tracks have valid grades and earlier milestones',()=>{
  for(const [branch,route] of Object.entries(routes)){
    route.forEach(([name,level,description],i)=>{
      assert.ok(name && description && Number.isInteger(level) && level>=1 && level<=4)
      assert.ok(milestones(branch,i).every(p=>p>=0 && p<i && route[p][1]<=level),name)
    })
    for(let n=0;n<route.length;n++)
      assert.equal(skillStatus(Array.from({length:n},(_,i)=>i),n,branch),'Available')
  }
})
test('tracks advance independently and manual records take priority',()=>{
  assert.equal(skillStatus([5],7,'Vertical pull'),'Available')
  assert.equal(skillStatus([5],8,'Vertical pull'),'Locked')
  assert.equal(skillStatus([8],8,'Vertical pull'),'Achieved')
  assert.equal(skillStatus([7],13,'Vertical pull'),'Available')
})

test('milestones resolve to exercises in all six categories',()=>{
  const {landmarkSkills}=require('../public/skills.js')
  const names=Object.values(routes).flat().map(([name])=>name)
  for(const skill of landmarkSkills) assert.ok(names.includes(skill),skill)
  for(const route of Object.values(routes)) assert.ok(route.some(([name])=>landmarkSkills.has(name)))
})
test('simplified goals retain their full paths and most landmarks',()=>{
  const {simplifiedIndices,simplifiedGoals,landmarkSkills}=require('../public/skills.js')
  const shown=new Set()
  for(const [branch,skills] of Object.entries(routes)){
    const indices=simplifiedIndices(branch)
    assert.ok(indices.size>0 && indices.size<skills.length)
    for(const i of indices){
      shown.add(skills[i][0])
      assert.ok(milestones(branch,i).every(p=>indices.has(p)))
    }
  }
  assert.ok(shown.size >= 50 && shown.size <= 60)
  assert.ok(simplifiedGoals.every(n=>shown.has(n)))
  assert.ok([...landmarkSkills].filter(n=>shown.has(n)).length>landmarkSkills.size/2)
  assert.ok(shown.has('Straight bar dip') && shown.has('Muscle-up'))
})
test('each exercise has a starting cue or linked prerequisite targets',()=>{
  const {prerequisites}=require('../public/skills.js')
  const names=Object.values(routes).flat().map(([name])=>name)
  assert.deepEqual(Object.keys(prerequisites).sort(),names.sort())
  for(const route of Object.values(routes)) route.forEach(([name],i)=>{
    const targets=prerequisites[name]
    if(!i) return assert.match(targets,/^Start /)
    assert.ok(Object.keys(targets).length>0 && Object.keys(targets).length<=3)
    for(const [target,range] of Object.entries(targets)){
      assert.ok(names.includes(target) && name!==target,target)
      assert.match(range,/^\d+–\d+ (reps|s)( \/ side)?$/)
    }
  })
})
