const hevyRoutine=(()=>{
  const open=el('hevy-save'),dialog=el('save-review'),preview=el('save-preview')
  const form=el('save-form'),submit=el('save-submit'),cancel=el('save-cancel')
  const warm=el('include-warmup'),consent=el('allow-exercises'),replace=el('allow-replace')
  const list=el('save-rows'),status=el('save-status')
  let draft,choices,request,writing=false
  function setSession(connected){
    open.hidden=!connected
    if(dialog.open) dialog.close()
    request?.abort()
    draft=null
    list.replaceChildren()
    el('save-name').textContent=''
    el('routine-note').textContent=''
  }
  function errorMessage(response,data){
    if(response.status===429) return 'Hevy rate limit reached. Try again in five minutes.'
    const messages={
      'limit':'Hevy’s routine limit has been reached.',
      'exercise-limit':'Hevy’s custom exercise limit has been reached.',
      'changed':'The routine or library changed. Reopen the preview to review it again.',
      'ambiguous':'Multiple Hevy routines have this title. Rename the duplicates in Hevy first.',
      'busy':'Another change is in progress. Try again shortly.',
      'conflict':'An exercise name conflicts with your library. Change the variation or omit the warm-up.',
      'exercise':'Could not save a custom exercise. Check exercise permissions and your library.'
    }
    if(messages[data.error]) return messages[data.error]
    if(response.status===403) return 'Hevy denied access. Check modify-routine and modify-exercise permissions, then link again.'
    return 'Could not confirm the request. Check Hevy before retrying.'
  }
  async function send(action,body,signal){
    const res=await accountFetch('/api/routine/'+action,{method:'POST',body:JSON.stringify(body),signal})
    if(res.status===401) window.dispatchEvent(new Event('hevy-expired'))
    const data=await res.json()
    if(!res.ok) throw new Error(errorMessage(res,data))
    return data
  }
  function included(row){return !!row.group || warm.checked}
  function describe(row){
    if(row.kind==='create') return 'Create · '+(row.target.endsWith(' s')?'time':'reps')
    if(row.kind==='link') return 'Link existing'
    if(row.kind==='conflict') return 'Name conflict'
    return 'Linked'
  }
  function summary(){
    let create=0,link=0,conflict=false
    draft.rows.forEach((row,i)=>{
      if(!included(row)||choices[i]!==row.name) return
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
    el('save-hint').textContent=conflict?'Resolve name conflicts by choosing a substitute, changing the workout or omitting the warm-up.':
      'Substitutes affect only the Hevy copy. Timed holds start at 10s.'+
      (create?' Created exercises remain in Hevy if saving the routine fails.':'')
    submit.disabled=conflict || (!!count&&!consent.checked) || (draft.recovered&&!replace.checked)
  }
  function showRows(){
    list.replaceChildren()
    draft.rows.forEach((row,i)=>{
      if(!included(row)) return
      const line=document.createElement('div')
      line.className='save-row'
      const title=document.createElement('span')
      title.textContent=row.name
      line.append(title)
      if(row.kind!=='linked'){
        const flag=document.createElement('small')
        flag.textContent='Unlinked'
        title.append(flag)
      }
      if(row.alternatives.length){
        const select=document.createElement('select')
        select.setAttribute('aria-label',row.name+' · action or verified substitute')
        const group=document.createElement('optgroup')
        group.label='Verified substitutes'
        for(const name of row.alternatives) group.append(new Option(name,name))
        select.append(new Option(describe(row),row.name),group)
        select.value=choices[i]
        select.onchange=()=>{
          choices[i]=select.value
          consent.checked=false
          summary()
        }
        line.append(select)
      }else{
        const label=document.createElement('span')
        label.textContent=describe(row)
        line.append(label)
      }
      list.append(line)
    })
    summary()
  }
  warm.onchange=()=>{consent.checked=false;showRows()}
  consent.onchange=replace.onchange=summary
  dialog.addEventListener('cancel',event=>{if(writing) event.preventDefault()})
  cancel.onclick=()=>dialog.close()
  dialog.onclose=()=>{request?.abort();draft=null}
  open.onclick=async()=>{
    const controller=new AbortController()
    request=controller
    form.reset()
    preview.hidden=submit.hidden=true
    status.textContent='Checking your Hevy routines and exercise library…'
    dialog.showModal()
    try{
      const data=await send('preview',{names:routineBuilder.selection()},controller.signal)
      if(controller.signal.aborted) return
      draft=data
      choices=draft.rows.map(row=>row.name)
      warm.checked=draft.includeWarmup
      el('save-name').textContent=draft.title
      el('save-notes').textContent=draft.notes
      el('save-action').textContent=draft.update?
        (draft.recovered?'Found a routine with this name. ':'')+'Updating replaces its exercises, sets and notes. Its folder stays the same.':
        'Create a routine with three supersets and a core triplet. Rest timers and rep ranges are included.'
      el('replace-consent').hidden=!draft.recovered
      submit.textContent=draft.update?'Update in Hevy':'Save to Hevy'
      preview.hidden=submit.hidden=false
      status.textContent=''
      showRows()
    }catch(error){
      if(!controller.signal.aborted) status.textContent=error.message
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
      const result=await send('save',{token:draft.token,warmup:warm.checked,choices,
        confirm:true,confirmExercises:consent.checked,replace:replace.checked},signal)
      if(signal.aborted) return
      for(const name of result.linked) if(skillLocations.has(name)) historySkills.add(name)
      dialog.close()
      el('routine-note').textContent=result.updated?'Routine updated in Hevy.':'Routine saved to Hevy.'
    }catch(error){
      if(!signal.aborted){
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
