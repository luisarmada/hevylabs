// These names come from the server's history allowlist, independent of shared artwork.
let historySkills=null
let historyRequest
let shownSkill
let accountTag
function accountFetch(url,options={}){
  return fetch(url,{...options,headers:{'X-Skilltree-Session':accountTag}})
}
function setHistorySession(connected,skills,account,daily,tag){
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
    if(action!=='preview') button('Cancel',start)
    button(label,()=>run(action))
  }
  function start(){show(missingMatch,'+ Create in Hevy','preview')}
  async function run(action){
    const preview=action==='preview'
    show(preview?'Checking Hevy…':action==='link'?'Linking…':'Creating in Hevy…')
    try{
      const response=await accountFetch(url+'&action='+action,preview?{signal}:{method:'POST'})
      const data=await response.json()
      if(account!==historySkills) return
      if(response.ok && data.linked){
        account.add(skill)
        if(popup.open && shownSkill===skill) fillHistory(skill)
        return
      }
      if(signal.aborted) return
      if(response.status===401) return window.dispatchEvent(new Event('hevy-expired'))
      if(response.status===403) return show(data.error==='limit'?'Hevy custom exercise limit reached.':
        preview?'Exercise read access required.':'Enable modify-exercise in Hevy and sign in again.')
      if(data.error==='save-link') return show('Exercise in Hevy. Couldn’t save the link locally.','Retry','preview')
      if(response.status===409) return show('Name already in use or request pending.','Check again','preview')
      if(response.status===429) return show('Hevy rate limit reached. Try again later.','Retry','preview')
      if(!response.ok || !data.exercise) throw Error()
      const types={duration:'Duration',bodyweight_reps:'Bodyweight reps',bodyweight_assisted_reps:'Assisted reps'}
      const type=types[data.exercise.exercise_type]
      const muscle=data.exercise.muscle_group.replaceAll('_',' ')
      if(data.existing) show('Found in Hevy · '+type,'Link','link')
      else show('New custom exercise · '+type+' · '+muscle,'Create','create')
    }catch{
      if(!signal.aborted) show(preview?'Couldn’t check Hevy.':'Couldn’t confirm. Check Hevy first.','Retry','preview')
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
let autoKey,autoSync,lastAttempt=0
function sameLocalDay(time,now=Date.now()){
  return new Date(time).toDateString()===new Date(now).toDateString()
}
function checkDue(){
  if(!sameLocalDay(lastAttempt)) syncAchievements()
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
  const data=daily?{qualified:daily.qualified,targets:[...autoPrefs.reps,...autoPrefs.s]}:null
  accountFetch('/api/daily',{method:'POST',body:JSON.stringify(data),keepalive:true})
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
function setRechecking(busy){
  el('auto-refresh').disabled=busy
  el('recheck-label').textContent=busy?'Checking…':'Recheck now'
}
function autoSession(account,daily){
  autoSync?.abort()
  autoSync=null
  lastAttempt=0
  setRechecking(false)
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
  if(autoPrefs.enabled && Array.isArray(daily?.qualified) && sameLocalDay(daily.checkedAt)
    && JSON.stringify(daily.targets)===JSON.stringify([...autoPrefs.reps,...autoPrefs.s])){
    autoPrefs.daily=daily
    lastAttempt=daily.checkedAt
    showCheckTime(lastAttempt)
  }
  updateAutoMarks()
  checkDue()
}
function showCheckTime(time){
  const clock=new Date(time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
  autoStatus('Last checked today · '+clock)
}
async function syncAchievements(){
  if(!autoPrefs.enabled || !autoKey || autoSync || document.hidden) return
  const controller=new AbortController()
  autoSync=controller
  const signal=controller.signal
  lastAttempt=Date.now()
  setRechecking(true)
  const names=[...historySkills].filter(name=>skillLocations.has(name))
  let completed=0,failed=0,problem=''
  try{
    for(const name of names){
      if(signal.aborted) return
      autoStatus(`Checking Hevy · ${completed} / ${names.length}`)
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

      autoPrefs.daily={checkedAt:lastAttempt,qualified:qualifyingNames()}
      cacheDaily()
      showCheckTime(lastAttempt)
    }else autoStatus(problem || `${failed} checks failed. Retry later.`)
    updateAutoMarks()
  }finally{
    if(autoSync===controller){
      autoSync=null
      setRechecking(false)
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
      autoPrefs[unit][level]=input.valueAsNumber
      // A restored snapshot has no raw bests to compare with the new target.
      if(autoPrefs.daily && !autoBests.size){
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
      autoSync?.abort()
      autoSync=null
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
  el('auto-refresh').onclick=syncAchievements
  setInterval(checkDue,60000)
  document.addEventListener('visibilitychange',checkDue)
}
