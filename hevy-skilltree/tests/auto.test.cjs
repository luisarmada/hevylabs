const {test}=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const path=require('node:path')
const {routes,milestones}=require('../public/skills.js')
const {historyTemplates}=require('../history.cjs')

function fixture(manual=[]){
  const elements={}
  const storage=new Map()
  const ctx=vm.createContext({
    routes,milestones,manualProgress:branch=>routes[branch].flatMap(([name],i)=>manual.includes(name)?[i]:[]),
    document:{hidden:true}, AbortController,
    el:id=>elements[id]??={querySelectorAll:()=>[]},
    localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)},
    skillLocations:new Map(Object.entries(routes).flatMap(([path,list])=>
      list.map(([name],index)=>[name,{path,index}]))),
    refreshProgress(){},popup:{open:false}
  })
  const script=fs.readFileSync(path.join(__dirname,'../public/history.js'),'utf8')
  vm.runInContext(script,ctx)
  return vm.runInContext(`({
    sameLocalDay,login:setHistorySession,thresholds:()=>autoPrefs,save:saveAuto,
    collect:(name,value,unit)=>rememberBest(name,{best:{value},unit}),
    result:()=>{updateAutoMarks();return autoMarks}
  })`,ctx)
}
test('auto checks use verified exercise, difficulty, metric and inclusive threshold',()=>{
  const f=fixture()
  f.login(true,[...historyTemplates.keys()],'test')
  assert.equal(f.thresholds().enabled,true)
  f.thresholds().easier=false
  f.collect('Pike hold',90,'s')
  f.collect('Dead hang',29,'s')
  f.collect('Push-up',9,'reps')
  f.collect('Pull-up',5,'reps')
  assert.deepEqual([...f.result()],['Pull-up'])
  f.thresholds().s[0]=29
  f.thresholds().reps[0]=9
  assert.equal(f.result().size,3)
  f.thresholds().enabled=false
  assert.equal(f.result().size,0)
})
test('manual exclusions survive login, stay account-specific and override strong records',()=>{
  const f=fixture()
  const skills=[...historyTemplates.keys()]
  f.login(true,skills,'one')
  f.thresholds().enabled=true
  f.thresholds().excluded.push('Push-up')
  f.save()
  f.collect('Push-up',100,'reps')
  assert.equal(f.result().size,0)
  f.login(false,[])
  f.login(true,skills,'two')
  assert.equal(f.thresholds().enabled,true)
  assert.equal(f.thresholds().excluded.length,0)
  f.login(true,skills,'one')
  assert.equal(f.thresholds().enabled,true)
  f.collect('Push-up',100,'reps')
  assert.equal(f.result().size,0)
  f.thresholds().excluded=[]
  assert.deepEqual([...f.result()],['Push-up','Incline push-up'])
  f.login(false,[])
  assert.equal(f.result().size,0)
})
test('auto-mark defaults on only while signed in and remembers explicit opt-out',()=>{
  const f=fixture()
  f.login(false,[])
  assert.equal(f.thresholds().enabled,false)
  f.login(true,['Push-up'],'sam')
  assert.equal(f.thresholds().enabled,true)
  f.thresholds().enabled=false
  f.save()
  f.login(false,[])
  f.login(true,['Push-up'],'sam')
  assert.equal(f.thresholds().enabled,false)
})
test('daily checks use local calendar boundaries and restore only same-day qualifying names',()=>{
  const f=fixture()
  const end=new Date(2026,4,10,23,59).getTime()
  assert.equal(f.sameLocalDay(end-3600000,end),true)
  assert.equal(f.sameLocalDay(end,end+60000),false)
  const names=['Pull-up','Push-up']
  f.login(true,names,'sam')
  f.thresholds().easier=false
  f.thresholds().daily={checkedAt:Date.now(),qualified:[...names,'Pike hold']}
  f.thresholds().excluded=['Push-up']
  f.save()
  const snapshot={...f.thresholds().daily,targets:[10,5,3,1,30,15,10,5]}
  f.login(false,[])
  f.login(true,names,'sam',snapshot)
  assert.deepEqual([...f.result()],['Pull-up'])
  f.thresholds().daily.checkedAt-=48*3600000
  f.save()
  f.login(true,names,'sam',snapshot)
  assert.equal(f.result().size,0)
})

test('earlier exercises follow both Muscle-up paths and respect exclusions',()=>{
  const manual=['Muscle-up']
  const f=fixture(manual)
  f.login(true,['Pull-up'],'test')
  f.collect('Pull-up',10,'reps')
  assert.equal(f.thresholds().easier,true)
  f.thresholds().excluded.push('Support hold')
  const marks=f.result()
  for(const name of ['Dead hang','Scapular pull-up','Chest-to-bar pull-up','Straight bar dip','Parallel bar dip','High plank']){
    assert.ok(marks.has(name),name)
  }
  for(const name of ['Support hold','Pike hold','Chin-up','Assisted chin-up']) assert.ok(!marks.has(name),name)
  manual.pop()
  assert.deepEqual([...f.result()].sort(),['Dead hang','Pull-up','Scapular pull-up'])
  f.thresholds().easier=false
  assert.deepEqual([...f.result()],['Pull-up'])
})

test('offline inference defaults on, respects exclusions and saves independently of Hevy',()=>{
  const manual=['Pull-up']
  const f=fixture(manual)
  f.login(false,[])
  assert.equal(f.thresholds().enabled,false)
  assert.equal(f.thresholds().easier,true)
  assert.deepEqual([...f.result()].sort(),['Dead hang','Scapular pull-up'])
  f.thresholds().excluded.push('Dead hang')
  f.thresholds().easier=false
  f.save()
  assert.equal(f.result().size,0)
  f.login(true,['Pull-up'],'sam')
  assert.equal(f.thresholds().easier,true)
  assert.equal(f.result().size,2)
  f.login(false,[])
  assert.equal(f.thresholds().easier,false)
  f.thresholds().easier=true
  assert.deepEqual([...f.result()],['Scapular pull-up'])
  manual.pop()
  assert.equal(f.result().size,0)
})
