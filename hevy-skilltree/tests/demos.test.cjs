const test=require('node:test')
const assert=require('node:assert/strict')
const {routes}=require('../public/skills.js')
const demos=require('../public/demos.js')

test('every skill has a short, direct YouTube demo',()=>{
  const names=Object.values(routes).flat().map(([name])=>name)
  assert.deepEqual(Object.keys(demos).sort(),[...new Set(names)].sort())
  for(const [name,[id,seconds]] of Object.entries(demos)){
    assert.match(id,/^[\w-]{11}$/,name)
    assert.ok(Number.isInteger(seconds)&&seconds>0&&seconds<=90,name)
  }
})
