const hevyRoutine=(()=>{
  const open=el('hevy-save'),dialog=el('save-review'),preview=el('save-preview')
  const form=el('save-form'),submit=el('save-submit'),cancel=el('save-cancel')
  const consent=el('allow-exercises'),replace=el('allow-replace')
  const list=el('save-rows'),status=el('save-status')
  let draft,choices,request,writing=false
  let savedState,checking
  function syncButton(){
    const update=!!savedState?.update
    const changed=update && routineBuilder.selection().some((name,i)=>{
      if(savedState.selection) return savedState.selection[i]!==name
      return savedState.matches && !savedState.matches[i].includes(name)
    })
    open.textContent=update?'Update in Hevy':'Save to Hevy'
    open.classList.toggle('synced',update&&!changed)
    open.classList.toggle('changed',changed)
    open.title=changed?'Routine changed since the last save':open.textContent
  }
  async function refreshStatus(){
    if(open.hidden || el('builder').hidden || dialog.open || writing) return
    checking?.abort()
    const controller=new AbortController()
    checking=controller
    try{
      const res=await accountFetch('/api/routine/status',{signal:controller.signal,cache:'no-store'})
      if(controller.signal.aborted) return
      if(res.status===401) return window.dispatchEvent(new Event('hevy-expired'))
      if(!res.ok) return
      const data=await res.json()
      if(controller.signal.aborted) return
      savedState=data
      syncButton()
    }catch{ /* The save preview independently checks the destination. */ }
  }
  el('builder').addEventListener('routine-rendered',syncButton)
  new MutationObserver(refreshStatus).observe(el('builder'),{attributes:true,attributeFilter:['hidden']})
  function setSession(connected){
    checking?.abort()
    savedState=null
    syncButton()
    open.hidden=!connected
    if(dialog.open) dialog.close()
    request?.abort()
    draft=null
    list.replaceChildren()
    el('save-name').textContent=''
    el('routine-note').textContent=''
    if(connected) queueMicrotask(refreshStatus)
  }
  function errorMessage(response,data){
    if(response.status===429) return 'Hevy rate limit reached. Try again in five minutes.'
    const messages={
      'folder':'Could not open or create the Hevy Skilltree folder. Check routine permissions.',
      'duplicate-folder':'Multiple Hevy Skilltree folders found. Rename the duplicate before saving.',
      'notes':'Could not verify the demo note for '+data.exercise+'. Reopen to retry without duplicating notes.',
      'warmup':'Hevy’s built-in Warm Up exercise is unavailable. Refresh your library and try again.',
      'limit':'Hevy’s routine limit has been reached.',
      'exercise-limit':'Hevy’s custom exercise limit has been reached.',
      'changed':'The routine or library changed. Reopen the preview to review it again.',
      'ambiguous':'Multiple Hevy routines have this title. Rename the duplicates in Hevy first.',
      'busy':'Another change is in progress. Try again shortly.',
      'conflict':'An exercise name conflicts with your library. Change the variation or choose a verified substitute.',
      'save-link':'Hevy has '+data.exercise+', but Skilltree could not save its link locally.',
      'exercise-response':'Could not confirm creation of '+data.exercise+'. Check your Hevy library before retrying.',
      'exercise':'Could not save '+(data.exercise||'a custom exercise')+' in Hevy (HTTP '+response.status+'). Check exercise permissions and your library.',
      'catalogue':'Could not load the Hevy library (HTTP '+response.status+').',
      'response':'Hevy returned an unexpected routine response. Check your routines before retrying.',
      'routine':response.status===403?'Hevy denied routine access. Check your routine permissions.':
        'Hevy could not process the routine request (HTTP '+response.status+'). Check your routines before retrying.'
    }
    if(messages[data.error]) return messages[data.error]
    if(response.status===403) return 'Hevy denied access. Check modify-routine and modify-exercise permissions, then link again.'
    return 'Could not confirm the request. Check Hevy before retrying.'
  }
  async function send(action,body,signal){
    let res
    try{
      res=await accountFetch('/api/routine/'+action,{method:'POST',body:JSON.stringify(body),signal})
    }catch{
      throw new Error(action==='save'?'Connection lost. Check your Hevy routines before retrying.':'Couldn’t connect. Check your connection and reopen the preview.')
    }
    if(res.status===401 && !signal.aborted){
      window.dispatchEvent(new Event('hevy-expired'))
      showHevyError('Your Hevy session ended. Sign in again and check your routines before retrying.')
      throw new Error('Session ended.')
    }
    const data=await res.json().catch(()=>null)
    if(!data) throw new Error(errorMessage(res,{error:'response'}))
    if(!res.ok) throw new Error(errorMessage(res,data))
    if(action==='save' && data.continueToken) return send(action,{...body,token:data.continueToken},signal)
    return data
  }
  function describe(row){
    if(row.kind==='create') return 'Create · '+(row.target.endsWith(' s')?'time':'reps')
    if(row.kind==='link') return 'Link existing'
    if(row.kind==='conflict') return 'Name conflict'
    return 'Linked'
  }
  function summary(){
    el('warmup-note').textContent=routineBuilder.warmupNote(choices)
    let create=0,link=0,conflict=false
    draft.rows.forEach((row,i)=>{
      if(choices[i]!==row.name) return
      if(row.kind==='create') create++
      if(row.kind==='link') link++
      if(row.kind==='conflict') conflict=true
    })
    const count=create+link
    const actions=[]
    if(create) actions.push('create '+create+' custom exercise'+(create===1?'':'s'))
    if(link) actions.push('link '+link+' existing exercise'+(link===1?'':'s'))
    el('exercise-consent').hidden=!count
    el('exercise-consent').querySelector('span').textContent='I agree to '+actions.join(' and ')+' in Hevy.'
    el('save-conflict').hidden=!conflict
    const hints=[]
    if(draft.rows.some(row=>row.alternatives.length))
      hints.push('Skilltree remembers substitutions for the Hevy copy after saving.')
    if(create) hints.push('New custom exercises stay in your Hevy library even if the routine fails to save.')
    el('save-hint').hidden=!hints.length
    el('save-hint').textContent=hints.length?'Saving to Hevy · '+hints.join(' '):''
    submit.disabled=conflict || (!!count&&!consent.checked) || (draft.recovered&&!replace.checked)
  }
  function showRows(){
    list.replaceChildren()
    draft.rows.forEach((row,i)=>{
      const line=document.createElement('div')
      line.className='save-row'
      const title=document.createElement('span')
      title.textContent=row.name
      line.append(title)
      if(row.kind!=='linked'){
        const flag=document.createElement('small')
        flag.textContent=row.preferred===choices[i]?'Saved substitute':'Unlinked'
        title.append(flag)
      }
      if(row.alternatives.length){
        line.append(routineBuilder.exercisePicker({
          available:row.alternatives,value:choices[i],
          label:row.name+' · action or verified substitute',
          action:{name:row.name,text:describe(row)},
          onPick:name=>{
            choices[i]=name
            consent.checked=false
            title.querySelector('small').textContent=row.preferred===name?'Saved substitute':'Unlinked'
            summary()
          }
        }))
      }else{
        const label=document.createElement('span')
        label.textContent=describe(row)
        line.append(label)
      }
      list.append(line)
    })
    summary()
  }
  consent.onchange=replace.onchange=summary
  dialog.addEventListener('cancel',event=>{if(writing) event.preventDefault()})
  cancel.onclick=()=>dialog.close()
  dialog.onclose=()=>{request?.abort();draft=null}
  open.onclick=async()=>{
    checking?.abort()
    const controller=new AbortController()
    request=controller
    form.reset()
    preview.hidden=submit.hidden=true
    status.textContent='Checking your Hevy routines and exercise library…'
    dialog.showModal()
    try{
      const data=await send('preview',{names:routineBuilder.selection()},controller.signal)
      if(controller.signal.aborted) return
      savedState={update:data.update,selection:data.selection,matches:data.matches}
      syncButton()
      draft=data
      choices=draft.rows.map(row=>row.preferred??row.name)
      el('save-name').textContent=draft.title
      el('save-notes').textContent=draft.notes
      el('save-action').hidden=false
      el('save-action').textContent=(draft.recovered?'Found a routine with this name. ':'')+
        (draft.update?'Replaces exercises, sets and routine instructions. ':'')+
        (draft.defaultFolder?'Saves in the Hevy Skilltree folder. ':'')+
        'Each exercise includes a description and a YouTube demo.'
      el('replace-consent').hidden=!draft.recovered
      submit.textContent=draft.update?'Update in Hevy':'Save to Hevy'
      preview.hidden=submit.hidden=false
      status.textContent=''
      showRows()
    }catch(error){
      if(!controller.signal.aborted){
        status.textContent=error.message
        showHevyError('Routine preview · '+error.message)
      }
    }
  }
  form.onsubmit=async event=>{
    event.preventDefault()
    if(writing||!draft||submit.disabled) return
    const signal=request.signal
    writing=cancel.disabled=submit.disabled=true
    preview.inert=true
    status.textContent='Saving to Hevy…'
    dialog.scrollTop=0
    try{
      const result=await send('save',{token:draft.token,choices,
        confirm:true,confirmExercises:consent.checked,replace:replace.checked},signal)
      if(signal.aborted) return
      savedState={update:true,selection:result.selection}
      syncButton()
      for(const name of result.linked) if(skillLocations.has(name)) historySkills.add(name)
      dialog.close()
      showHevySuccess(result.updated?'Routine updated in Hevy.':'Routine saved to Hevy.')
    }catch(error){
      if(!signal.aborted){
        showHevyError((draft.update?'Routine update':'Routine save')+' · '+error.message)
        status.textContent=error.message+' Close and reopen to refresh your library.'
        preview.hidden=submit.hidden=true
      }
    }finally{
      writing=cancel.disabled=submit.disabled=false
      preview.inert=false
    }
  }
  return {setSession}
})()
