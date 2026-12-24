const {test}=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const path=require('node:path')
const {routes,milestones}=require('../public/skills.js')
const {historyTemplates}=require('../history.cjs')

test('popup creates immediately and only offers Link for an existing match',async()=>{
  for(const existing of [false,true]){
    const calls=[],buttons=[],notices=[]
    const panel={
      set innerHTML(value){buttons.length=0},
      firstChild:{firstChild:{},append:button=>buttons.push(button)}
    }
    const ctx=vm.createContext({
      document:{createElement:()=>({})},el:()=>({}),popup:{open:false},showHevySuccess:text=>notices.push(text),
      async fetch(url,options){
        const action=new URL(url,'http://localhost').searchParams.get('action')
        calls.push([options.method||'GET',action])
        if(existing && action==='create') return Response.json({},{status:409})
        return Response.json(action?{linked:true}:{existing:true})
      }
    })
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../public/history.js'),'utf8'),ctx)
    const skills=vm.runInContext('historySkills=new Set()',ctx)
    ctx.offerCustom(panel,'Pike hold',new AbortController().signal)
    assert.equal(calls.length,0)
    assert.equal(buttons[0].textContent,'+ Create in Hevy')
    await buttons[0].onclick()
    assert.deepEqual(calls[0],['POST','create'])
    if(existing){
      assert.deepEqual(calls[1],['GET',null])
      assert.equal(skills.size,0)
      assert.equal(buttons[1].textContent,'Link')
      await buttons[1].onclick()
      assert.deepEqual(calls[2],['POST','link'])
    }
    assert.equal(calls.length,existing?3:1)
    assert.ok(skills.has('Pike hold'))
    assert.deepEqual(notices,[existing?'Pike hold linked to Hevy.':'Pike hold saved to Hevy.'])
  }
})

test('exercise writes distinguish errors from pending notes and never announce success on either',async()=>{
  for(const [status,data,reason] of [
    [403,{error:'limit'},/limit reached/],
    [429,{},/rate limit/],
    [503,{error:'save-link'},/save the link locally/],
    [200,{linked:true,notePending:true},/Exercise linked.*demo note/],
    [0,null,/Connection interrupted/]
  ]){
    const notices=[],buttons=[]
    const panel={firstChild:{firstChild:{},append:button=>buttons.push(button)}}
    const ctx=vm.createContext({
      document:{createElement:()=>({})},popup:{open:false},
      showHevySuccess:()=>notices.push('unexpected success'),showHevyError:text=>notices.push(text),
      async fetch(){
        if(!status) throw new TypeError('network')
        return Response.json(data,{status})
      }
    })
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../public/history.js'),'utf8'),ctx)
    const skills=vm.runInContext('historySkills=new Set()',ctx)
    ctx.offerCustom(panel,'Pike hold',new AbortController().signal)
    await buttons[0].onclick()
    assert.equal(notices.length,1)
    assert.match(notices[0],/^Pike hold/)
    assert.match(notices[0],reason)
    assert.equal(skills.has('Pike hold'),status===200)
  }
})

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
    async run(fetcher,automatic){
      document.hidden=false
      accountFetch=fetcher
      setTimeout=callback=>callback()
      await syncAchievements(automatic)
    },
    el,setSyncActivity,cancelHistorySync,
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
test('the badge follows automatic sync, overlapping images and a failed manual resync',async()=>{
  const f=fixture()
  f.login(true,['Pull-up'],'sam')
  const badge=f.el('sync-badge'),label=f.el('sync-label'),status=f.el('auto-status')
  assert.equal(badge.hidden,true)
  const pending=Promise.withResolvers()
  const automatic=f.run(async url=>url==='/api/daily'?Response.json({}):pending.promise,true)
  assert.equal(badge.hidden,false)
  assert.equal(label.textContent,'Syncing…')
  assert.match(status.textContent,/^Syncing Hevy/)
  f.setSyncActivity('images',true)
  pending.resolve(Response.json({'All time':{best:null,unit:'reps'}}))
  await automatic
  assert.equal(label.textContent,'Resync now')
  assert.match(status.textContent,/^Last synced today/)
  assert.equal(badge.hidden,false)
  f.setSyncActivity('images',false)
  assert.equal(badge.hidden,true)

  const manual=f.run(async()=>new Response(null,{status:429}),false)
  assert.equal(badge.hidden,false)
  assert.equal(label.textContent,'Resyncing…')
  assert.match(status.textContent,/^Resyncing Hevy/)
  await manual
  assert.match(status.textContent,/rate limit/)
  assert.equal(badge.hidden,true)
  assert.equal(f.el('auto-refresh').disabled,false)
})

test('cancelling or signing out clears the badge without interrupting a later sync',async()=>{
  const f=fixture()
  f.login(true,['Pull-up'],'sam')
  const pending=Promise.withResolvers()
  const old=f.run(()=>pending.promise,true)
  f.cancelHistorySync()
  assert.equal(f.el('sync-badge').hidden,true)
  assert.equal(f.el('auto-refresh').disabled,false)
  const next=Promise.withResolvers()
  const newer=f.run(()=>next.promise,false)
  pending.resolve(Response.json({}))
  await old
  assert.equal(f.el('sync-badge').hidden,false)
  assert.equal(f.el('sync-label').textContent,'Resyncing…')
  f.setSyncActivity('notes',true)
  f.login(false,[])
  assert.equal(f.el('sync-badge').hidden,true)
  next.resolve(Response.json({}))
  await newer
  assert.equal(f.el('sync-badge').hidden,true)
})

test('incremental scans retain untouched achievements and manual resync visits every skill',async()=>{
  const f=fixture()
  const names=['Pull-up','Push-up','Handstand']
  const previous={checkedAt:Date.now()-86400000,targets:[10,5,3,1,30,15,10,5],qualified:['Pull-up','Push-up']}
  f.login(true,names,'sam',previous)
  f.thresholds().easier=false
  const calls=[]
  let cached
  const fetcher=async(url,opts)=>{
    calls.push(url)
    if(url==='/api/daily'){
      cached=JSON.parse(opts.body)
      return Response.json({saved:true,checkedAt:Date.now()})
    }
    if(url.startsWith('/api/daily/changes')) return Response.json({names:['Push-up','Handstand']})
    const value=url.endsWith('Handstand')?45:0
    return Response.json({'All time':{best:{value},unit:value?'s':'reps'}})
  }
  await f.run(fetcher,true)
  assert.equal(calls.filter(url=>url.startsWith('/api/history')).length,2)
  assert.deepEqual(cached.qualified.sort(),['Handstand','Pull-up'])
  assert.deepEqual([...f.result()].sort(),['Handstand','Pull-up'])
  calls.length=0
  await f.run(fetcher,false)
  assert.equal(calls.filter(url=>url.startsWith('/api/history')).length,3)
  assert.deepEqual(cached.qualified,['Handstand'])
})
