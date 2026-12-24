// These names come from the server's history allowlist, independent of shared artwork.
let historySkills=null
let historyRequest
let shownSkill
let accountTag
function accountFetch(url,options={}){
  return fetch(url,{...options,headers:{'X-Skilltree-Session':accountTag}})
}
// Account data can arrive in parallel. Keep the badge up until the last task ends.
const syncActivity=new Set()
function setSyncActivity(task,busy){
  if(busy) syncActivity.add(task)
  else syncActivity.delete(task)
  el('sync-badge').hidden=!syncActivity.size
}
function setHistorySession(connected,skills,account,daily,tag){
  syncActivity.clear()
  accountTag=tag
  historySkills=connected?new Set(skills):null
  autoSession(account,daily)
  if(popup.open && shownSkill) fillHistory(shownSkill)
}
let historyRange='90D'
function renderHistory(panel,ranges,expanded){
  const periods=['90D','1Y','All time']
  panel.innerHTML=`<details class="exercise-history" ${expanded?'open':''}>
    <summary class="history-line"></summary>
    <div class="history-tools">
      <div class="history-ranges" role="group" aria-label="History period">
        ${periods.map(period=>`<button type="button">${period}</button>`).join('')}
      </div>
      <span class="session-caption" title="Warm-ups excluded"></span>
    </div>
    <div class="history-sets" aria-live="polite"></div>
  </details>`
  const buttons=panel.querySelectorAll('.history-ranges button')
  const date=time=>{
    const day=new Date(time)
    const year=day.getFullYear()===new Date().getFullYear()?undefined:'numeric'
    return day.toLocaleDateString('en-GB',{day:'numeric',month:'short',year})
  }
  const value=set=>set.value+(set.kg?' × '+set.kg+' kg':'')
  function select(period){
    historyRange=period
    for(const button of buttons) button.setAttribute('aria-pressed',button.textContent===period)
    const {unit,best,sessions}=ranges[period]
    const summary=best?
      `Last ${date(sessions[0].date)} · <b>Best ${best.value} ${unit}${best.kg?' × '+best.kg+' kg':''}</b>`:
      'No working sets'
    panel.querySelector('summary').innerHTML=`<b>History · ${period}</b><span>${summary}</span>`
    panel.querySelector('.session-caption').textContent=sessions.length?
      `Last ${sessions.length} ${sessions.length===1?'session':'sessions'} · ${unit}`:''
    panel.querySelector('.history-sets').innerHTML=sessions.map(s=>
      `<div class="session-line"><span>${date(s.date)}</span><b>${s.sets.map(value).join(' / ')}</b></div>`
    ).join('')
  }
  for(const button of buttons) button.onclick=()=>select(button.textContent)
  select(historyRange)
}
function comparisonMarkup(record,target){
  const {best,unit}=record
  const perSide=target.includes('/ side')
  if(!target.includes(' '+unit)) return '<span class="best" title="Different units">—</span>'
  const met=!perSide && best.value>=parseInt(target,10)
  const text=`All-time best: ${best.value} ${unit}. ${perSide?'Hevy does not identify individual sides.':met?'Target met':'Below target'}`
  return `<span class="best${met?' met':''}" aria-label="${text}" title="${text}">${best.value}${perSide?'*':''}</span>`
}
const missingMatch='This exercise isn’t linked to your Hevy library.'
function offerCustom(panel,skill,signal){
  const account=historySkills
  const url='/api/custom?skill='+encodeURIComponent(skill)
  function show(message,label,action){
    panel.innerHTML='<div class="history-line custom-row"><span></span></div>'
    const row=panel.firstChild
    row.firstChild.textContent=message
    if(!label) return
    function button(text,click){
      const btn=document.createElement('button')
      btn.type='button'
      btn.textContent=text
      btn.onclick=click
      row.append(btn)
    }
    if(action==='link') button('Cancel',start)
    button(label,()=>run(action))
  }
  function start(){show('Includes a description and YouTube demo.','+ Create in Hevy','create')}
  function fail(message,label,action){
    showHevyError(skill+' · '+message)
    if(!signal.aborted) show(message,label,action)
  }
  async function run(action){
    show(action==='link'?'Linking…':'Creating in Hevy…')
    try{
      const response=await accountFetch(url+'&action='+action,{method:'POST'})
      const data=await response.json().catch(()=>null) || {}
      if(account!==historySkills) return
      if(response.ok && data.linked){
        account.add(skill)
        if(data.notePending) return fail('Exercise linked. Couldn’t confirm the demo note. Use Sync demo notes to retry.')
        showHevySuccess(skill+(action==='link'?' linked to Hevy.':' saved to Hevy.'))
        if(popup.open && shownSkill===skill) fillHistory(skill)
        return
      }
      if(response.status===401){
        window.dispatchEvent(new Event('hevy-expired'))
        return showHevyError(skill+' · Session ended. Sign in again and check your Hevy library.')
      }
      if(response.status===403) return fail(data.error==='limit'?'Hevy custom exercise limit reached.':
        'Enable modify-exercise in Hevy and sign in again.')
      if(data.error==='save-link') return fail('Exercise in Hevy. Couldn’t save the link locally.','Retry','link')
      if(response.status===409){
        if(data.error==='busy') return fail('Another change is in progress.','Retry',action)
        // Check only after a conflict. Linking an existing exercise is a separate choice.
        const check=await accountFetch(url,{signal})
        const match=await check.json()
        if(signal.aborted || account!==historySkills) return
        if(check.ok && match.existing) return show('This exercise already exists in Hevy.','Link','link')
        if(check.status===409) return fail('Name already in use. Check your Hevy library.')
        return fail('Couldn’t confirm a match in Hevy.','Retry',action)
      }
      if(response.status===429) return fail('Hevy rate limit reached. Try again later.','Retry',action)
      if(data.error==='create') return fail('Hevy rejected the exercise (HTTP '+response.status+'). Check your library before retrying.','Retry',action)
      fail('Couldn’t confirm the exercise in Hevy. Check your library before retrying.','Retry',action)
    }catch(error){
      if(account===historySkills && error.name!=='AbortError') fail('Connection interrupted. Check your Hevy library before retrying.','Retry',action)
    }
  }
  start()
}
function fillHistory(name,expanded=false){
  shownSkill=name
  historyRequest?.abort()
  const controller=new AbortController()
  historyRequest=controller
  const panel=el('exercise-record')
  const targets=prerequisites[name]
  const caption=el('comparison-note')
  if(caption) caption.textContent=''
  async function load(skill,element,target){
    function hint(text,loading=false){
      if(target){
        element.title=text
        element.setAttribute('aria-label',text)
        element.textContent=loading?'…':'—'
        element.className='best'
      }else{
        panel.innerHTML='<div class="history-line"><b>History</b><span></span></div>'
        panel.querySelector('span').textContent=text
      }
    }
    if(!historySkills) return hint('Log in with Hevy to see history')
    if(!historySkills.has(skill)){
      if(target) return hint(missingMatch)
      return offerCustom(panel,skill,controller.signal)
    }
    hint('Loading…',true)
    try{
      const response=await accountFetch('/api/history?skill='+encodeURIComponent(skill),{signal:controller.signal,cache:'no-store'})
      if(controller.signal.aborted) return
      if(response.status===401){
        window.dispatchEvent(new Event('hevy-expired'))
        return
      }
      if(response.status===403) return hint('Hevy workout permission required')
      if(response.status===429) return hint('Rate limited. Try again later')
      if(!response.ok) throw Error()
      const ranges=await response.json()
      if(controller.signal.aborted) return
      const record=ranges['All time']
      if(!record) return hint('Restart the server to load all-time history')
      if(target){
        if(!record.best) return hint('No working sets')
        element.outerHTML=comparisonMarkup(record,target)
        if(target.includes('/ side')) caption.textContent='* Logged set. Individual sides unverified.'
      }else renderHistory(panel,ranges,expanded)
    }catch{
      if(!controller.signal.aborted) hint('Unavailable. Reopen to retry.')
    }
  }
  load(name,panel)
  for(const button of popup.querySelectorAll('.comparisons button')){
    const skill=routes[button.dataset.path][Number(button.dataset.parent)][0]
    load(skill,button.querySelector('.best'),targets[skill])
  }
}

// Manual records remain independent. Cache qualifying names, never the user's working sets.
const autoMarks=new Set()
let inferredMarks=new Set()
const autoBests=new Map()
const autoDefaults={reps:[10,5,3,1],s:[30,15,10,5]}
const offlineAutoKey='skilltree:offline-easier:v1'
const easierEnabled=()=>autoPrefs.easier && (!autoKey || autoPrefs.enabled)
let autoKey,autoSync,lastAttempt=0,baseline,completeBests=false
function sameLocalDay(time,now=Date.now()){
  return new Date(time).toDateString()===new Date(now).toDateString()
}
function checkDue(){
  if(!sameLocalDay(lastAttempt)) syncAchievements(true)
}
let autoPrefs={enabled:false,...autoDefaults,excluded:[]}
const validTarget=n=>Number.isInteger(n) && n>0 && n<=9999
function saveAuto(){
  const {daily,...preferences}=autoPrefs
  const saved=autoKey?preferences:{easier:preferences.easier,excluded:preferences.excluded}
  try{localStorage.setItem(autoKey || offlineAutoKey,JSON.stringify({...saved,easierVersion:1}))}
  catch{storageWarning()}
}
function autoStatus(text){
  el('auto-status').textContent=text
}
function cacheDaily(){
  const daily=autoPrefs.daily
  baseline=daily
  const data=daily?{started:daily.started,qualified:daily.qualified,targets:[...autoPrefs.reps,...autoPrefs.s]}:null
  accountFetch('/api/daily',{method:'POST',body:JSON.stringify(data),keepalive:true})
    .then(async response=>{
      if(response.ok && daily){
        const saved=await response.json()
        if(saved.checkedAt) daily.checkedAt=saved.checkedAt
      }
    })
    .catch(()=>{}) // Optional cache. A miss triggers a fresh check next session.
}
function qualifyingNames(){
  const names=[]
  for(const [name,record] of autoBests){
    const {path,index}=skillLocations.get(name)
    const level=routes[path][index][1]
    if(record.value>=autoPrefs[record.unit][level-1]) names.push(name)
  }
  return names
}
// Rebuild from direct achievements only, so removing a goal releases its ancestors.
function earlierSkills(direct){
  const earlier=new Set()
  if(!easierEnabled()) return earlier
  const pending=[...direct]
  for(const [branch,list] of Object.entries(routes)){
    for(const i of manualProgress(branch)) pending.push(list[i][0])
  }
  const visited=new Set(pending)
  function include(name){
    if(visited.has(name)) return
    visited.add(name)
    pending.push(name)
    if(!autoPrefs.excluded.includes(name)) earlier.add(name)
  }
  while(pending.length){
    const name=pending.pop()
    const {path,index}=skillLocations.get(name)
    for(const parent of milestones(path,index)) include(routes[path][parent][0])
    if(name==='Muscle-up') include('Straight bar dip')
  }
  return earlier
}
function updateAutoMarks(force=false){
  const qualified=autoPrefs.daily?.qualified ?? qualifyingNames()
  const next=new Set(autoPrefs.enabled?qualified.filter(name=>historySkills.has(name) && !autoPrefs.excluded.includes(name)):[])
  const earlier=earlierSkills(next)
  for(const name of earlier) next.add(name)
  const sourceChanged=earlier.size!==inferredMarks.size || [...earlier].some(name=>!inferredMarks.has(name))
  inferredMarks=earlier

  el('restore-auto').hidden=!autoPrefs.excluded.length
  if(!force && !sourceChanged && next.size===autoMarks.size && [...next].every(name=>autoMarks.has(name))) return
  autoMarks.clear()
  for(const name of next) autoMarks.add(name)
  refreshProgress()
}
function rememberBest(name,record){
  if(!autoPrefs.enabled || !historySkills?.has(name) || !skillLocations.has(name)) return
  if(record.best && (record.unit==='reps'||record.unit==='s')){
    autoBests.set(name,{unit:record.unit,value:record.best.value})
  }else autoBests.delete(name)
}
function updateAutoControls(){
  el('hevy-auto').hidden=!autoKey
  el('hevy-checks').hidden=!autoPrefs.enabled
  el('auto-options').hidden=!!autoKey && !autoPrefs.enabled
  el('reset-progress').hidden=autoPrefs.enabled
  el('reset-confirm').hidden=true
  el('reset-message').textContent=''
}
function setHistorySyncing(busy,resync=false){
  setSyncActivity('history',busy)
  for(const input of el('auto-grid').querySelectorAll('input')) input.disabled=busy
  el('auto-refresh').disabled=busy
  el('sync-label').textContent=busy?(resync?'Resyncing…':'Syncing…'):'Resync now'
}
function cancelHistorySync(){
  autoSync?.abort()
  autoSync=null
  setHistorySyncing(false)
}
function autoSession(account,daily){
  cancelHistorySync()
  lastAttempt=0
  baseline=null
  completeBests=false
  autoBests.clear()
  autoKey=historySkills && account?'skilltree:auto:v2:'+account:null
  let prefs
  try{prefs=JSON.parse(localStorage.getItem(autoKey || offlineAutoKey))}
  catch{storageWarning()}
  autoPrefs={enabled:Boolean(autoKey) && prefs?.enabled!==false,excluded:Array.isArray(prefs?.excluded)?prefs.excluded:[]}
  // Earlier releases persisted false even when the switch had never been touched.
  autoPrefs.easier=prefs?.easierVersion!==1 || prefs.easier!==false

  el('auto-easier').checked=autoPrefs.easier
  for(const unit of ['reps','s']){
    autoPrefs[unit]=autoDefaults[unit].map((value,i)=>validTarget(prefs?.[unit]?.[i])?prefs[unit][i]:value)
  }
  el('auto-enable').disabled=!autoKey
  el('auto-enable').checked=autoPrefs.enabled
  updateAutoControls()
  for(const input of el('auto-grid').querySelectorAll('input')){
    input.value=autoPrefs[input.dataset.unit][input.dataset.level]
  }
  autoStatus('')
  if(autoPrefs.enabled && Array.isArray(daily?.qualified)
    && JSON.stringify(daily.targets)===JSON.stringify([...autoPrefs.reps,...autoPrefs.s])){
    baseline=daily
    if(sameLocalDay(daily.checkedAt)){
      autoPrefs.daily=daily
      lastAttempt=daily.checkedAt
      showSyncTime(lastAttempt)
    }
  }
  updateAutoMarks()
  checkDue()
}
function showSyncTime(time){
  const clock=new Date(time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
  autoStatus('Last synced today · '+clock)
}
async function syncAchievements(incremental=false){
  if(!autoPrefs.enabled || !autoKey || autoSync || document.hidden) return
  const controller=new AbortController()
  autoSync=controller
  const signal=controller.signal
  lastAttempt=Date.now()
  const verb=incremental?'Syncing':'Resyncing'
  setHistorySyncing(true,!incremental)
  const started=lastAttempt
  let names=[...historySkills].filter(name=>skillLocations.has(name))
  let retained=[]
  completeBests=false
  let completed=0,failed=0,problem=''
  try{
    if(incremental && baseline){
      autoStatus('Syncing new workouts…')
      try{
        const response=await accountFetch('/api/daily/changes?checkedAt='+baseline.checkedAt,{signal})
        if(response.status===401) return window.dispatchEvent(new Event('hevy-expired'))
        const changes=response.ok?(await response.json()).names:null
        if(signal.aborted) return
        if(Array.isArray(changes)){
          retained=names.filter(n=>!changes.includes(n))
          names=names.filter(n=>changes.includes(n))
        }
      }catch{if(signal.aborted) return} // Fall back to the full scan.
    }
    for(const name of names){
      if(signal.aborted) return
      autoStatus(`${verb} Hevy · ${completed} / ${names.length}`)
      try{
        const response=await accountFetch('/api/history?skill='+encodeURIComponent(name),{signal,cache:'no-store'})
        if(signal.aborted) return
        if(response.status===401){
          window.dispatchEvent(new Event('hevy-expired'))
          return
        }
        if(response.status===403){problem='Hevy workout permission required.';break}
        if(response.status===429){problem='Hevy rate limit reached. Try again later.';break}
        if(!response.ok) throw Error()
        const data=await response.json()
        if(signal.aborted) return
        if(!data['All time']){problem='Restart the server for all-time history.';break}
        rememberBest(name,data['All time'])
      }catch{
        if(signal.aborted) return
        failed++
        if(failed>=3){problem='Hevy unavailable. Try again later.';break}
      }
      completed++
      // Space out first-time requests and update the canvas in batches.
      if(completed%8===0) updateAutoMarks()
      if(completed<names.length) await new Promise(resolve=>setTimeout(resolve,500))
    }
    if(signal.aborted) return
    if(!problem && !failed){
      lastAttempt=Date.now()

      completeBests=!retained.length
      const qualified=qualifyingNames().filter(n=>names.includes(n))
      for(const n of retained) if(baseline.qualified.includes(n)) qualified.push(n)
      autoPrefs.daily={checkedAt:lastAttempt,started,qualified}
      cacheDaily()
      showSyncTime(lastAttempt)
    }else autoStatus(problem || `Couldn’t sync ${failed} ${failed===1?'exercise':'exercises'}. Retry later.`)
    updateAutoMarks()
  }finally{
    if(autoSync===controller){
      autoSync=null
      setHistorySyncing(false)
    }
  }
}
function initAuto(){
  el('auto-grid').innerHTML='<span>Difficulty</span><span>Reps</span><span>Hold (s)</span>'+
    levels.map((label,i)=>`<span>${label}</span>`+['reps','s'].map(unit=>
      `<input type="number" min="1" max="9999" step="1" required inputmode="numeric" data-unit="${unit}" data-level="${i}" aria-label="${label} ${unit==='s'?'hold in seconds':'reps'}">`
    ).join('')).join('')
  el('auto-grid').onchange=e=>{
    const input=e.target
    const {unit,level}=input.dataset
    if(validTarget(input.valueAsNumber)){
      if(autoPrefs[unit][level]===input.valueAsNumber) return
      baseline=null
      autoPrefs[unit][level]=input.valueAsNumber
      // A restored snapshot has no raw bests to compare with the new target.
      if(autoPrefs.daily && !completeBests){
        delete autoPrefs.daily
        syncAchievements()
      }else if(autoPrefs.daily){
        autoPrefs.daily.qualified=qualifyingNames()
        cacheDaily()
      }
      saveAuto()
      updateAutoMarks()
    }else input.value=autoPrefs[unit][level]
  }
  el('auto-easier').onchange=e=>{
    autoPrefs.easier=e.target.checked

    saveAuto()
    updateAutoMarks()
  }
  el('auto-enable').onchange=e=>{
    autoPrefs.enabled=e.target.checked
    delete autoPrefs.daily
    cacheDaily()
    lastAttempt=0
    updateAutoControls()
    saveAuto()
    if(autoPrefs.enabled) syncAchievements()
    else{
      cancelHistorySync()
      autoBests.clear()
      autoStatus('')
      updateAutoMarks()
    }
  }
  el('restore-auto').onclick=()=>{
    autoPrefs.excluded=[]
    saveAuto()
    updateAutoMarks()
  }
  el('auto-refresh').onclick=()=>syncAchievements()
  setInterval(checkDue,60000)
  document.addEventListener('visibilitychange',checkDue)
}
