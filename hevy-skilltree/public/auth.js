// Session status and the template probe never expose OAuth tokens to the page.
;(()=>{
  const menu=document.getElementById('settings')
  const status=document.getElementById('hevy-status')
  const action=document.getElementById('hevy-action')
  const form=document.getElementById('hevy-form')
  const message=document.getElementById('hevy-message')
  const offline=location.protocol==='file:'
  const feedback={
    out:'',
    cancelled:'Sign-in cancelled.',
    invalid:'Login expired or invalid. Please try again.',
    storage:'Could not save your session. Check the server storage key and directory permissions.',
    failed:'Token exchange failed. Check your app credentials and try again.',
    setup:'Hevy linking is unavailable on this site.',
    ok:'Hevy connected.'
  }
  const link=el('link-dialog'),manage=el('data-dialog')
  const connectionFlag='skilltree:was-connected'
  let deletionPending=false
  for(const button of document.querySelectorAll('[data-dismiss]')){
    button.onclick=()=>button.closest('dialog').close()
  }
  function showDialog(dialog){
    menu.hidePopover()
    dialog.showModal()
  }
  el('manage').onclick=()=>showDialog(manage)
  const sync=el('sync-demos')
  sync.onclick=async()=>{
    const tag=accountTag
    function fail(reason){
      message.textContent=reason
      showHevyError('Demo notes · '+reason)
    }
    sync.disabled=true
    setSyncActivity('notes',true)
    message.textContent='Syncing custom exercise notes…'
    try{
      let cursor=0,added=0,checked=0
      do{
        const response=await accountFetch('/api/demos/sync'+(cursor?'?cursor='+cursor:''),{method:'POST'})
        if(tag!==accountTag) return
        if(response.status===401){
          endSession('Session ended. Sign in again to reconnect.')
          return showHevyError('Demo sync stopped. Sign in to Hevy again.')
        }
        if(response.status===409) return fail('Another change is in progress. Try again shortly.')
        if(response.status===429) return fail('Hevy rate limit reached. Try again later.')
        if(response.status===403) return fail('Hevy denied access. Check exercise permissions and link again.')
        if(!response.ok){
          const data=await response.json().catch(()=>null)
          if(tag!==accountTag) return
          return fail(data?.error==='catalogue'?'Couldn’t load your Hevy exercise library. Try again later.':
            'Couldn’t finish syncing (HTTP '+response.status+'). Retry to add missing notes.')
        }
        const page=await response.json()
        added+=page.added
        checked+=page.checked
        cursor=page.next
      }while(cursor && tag===accountTag)
      if(tag!==accountTag) return
      if(added) showHevySuccess(added+(added===1?' demo note':' demo notes')+' added in Hevy.')
      message.textContent=checked?
        checked+' checked · '+added+' notes added in Hevy.':'No linked custom exercises.'
    }catch{
      if(tag===accountTag) fail('No confirmation received. Check your connection and retry to add missing notes.')
    }finally{
      sync.disabled=false
      if(tag===accountTag) setSyncActivity('notes',false)
    }
  }
  const channel=!offline && window.BroadcastChannel?new BroadcastChannel('skilltree-auth'):null
  function endSession(note,erase=false){
    try{sessionStorage.removeItem(connectionFlag)}catch{}
    if(erase && autoKey){
      try{localStorage.removeItem(autoKey)}catch{storageWarning()}
    }
    manage.close()
    if(popup.open) popup.close()
    el('exercise-record')?.replaceChildren()
    display({configured:true},note)
    if(!menu.matches(':popover-open')) menu.showPopover()
  }
  channel?.addEventListener('message',event=>{
    if(accountTag && event.data?.tag===accountTag) endSession('',event.data.erase)
  })
  el('disconnect').onsubmit=async event=>{
    event.preventDefault()
    if(deletionPending) return
    const button=el('disconnect').querySelector('.danger')
    el('delete-error').textContent=''
    deletionPending=button.disabled=true
    try{
      const response=await accountFetch('/auth/disconnect',{method:'POST'})
      if(!response.ok) throw Error()
      channel?.postMessage({tag:accountTag,erase:true})
      endSession('Skilltree data deleted. Revoke access in Hevy under Apps and AI plugins.',true)
    }catch{
      el('delete-error').textContent='Deletion was not confirmed. Sign in again to retry or contact support via Privacy.'
    }finally{deletionPending=button.disabled=false}
  }
  let imageRequest
  async function fetchImages(){
    const controller=new AbortController()
    imageRequest=controller
    setSyncActivity('images',true)
    try{
      const response=await accountFetch('/api/images',{signal:controller.signal})
      if(controller.signal.aborted) return
      if(response.status===401) return display({configured:true},'Session expired. Please sign in again.')
      if(response.status===403){
        message.textContent='Image access denied. Check the read-exercise permission.'
        return
      }
      if(response.status===429){
        message.textContent='Hevy rate limit reached. Try again in five minutes.'
        return
      }
      if(!response.ok) throw Error()
      const images=await response.json()
      if(controller.signal.aborted) return
      setExerciseImages(images)
      if(!Object.keys(images).length) message.textContent='Hevy returned no matching images.'
    }catch{
      if(!controller.signal.aborted) message.textContent='Images unavailable. Reload to retry.'
    }finally{
      if(imageRequest===controller) setSyncActivity('images',false)
    }
  }
  function display({configured,connected,username,historySkills,account,daily,tag},note){
    sync.hidden=!connected || !account || !tag
    el('manage').hidden=!connected
    hevyRoutine.setSession(connected && !!account && !!tag)
    // Discard pre-migration snapshots. Preserve the current user's manual settings.
    try{
      for(const key of Object.keys(localStorage)){
        if(!key.startsWith('skilltree:auto:v1:')) continue
        if(key!=='skilltree:auto:v1:'+username || !account){
          const settings=JSON.parse(localStorage.getItem(key))
          if(settings?.daily){
            delete settings.daily
            localStorage.setItem(key,JSON.stringify(settings))
          }
          continue
        }
        {
          const dest='skilltree:auto:v2:'+account
          try{
            const {daily:old,...settings}=JSON.parse(localStorage.getItem(key))
            if(!localStorage.getItem(dest)) localStorage.setItem(dest,JSON.stringify(settings))
          }catch{}
        }
        localStorage.removeItem(key)
      }
    }catch{storageWarning()}
    if(typeof setHistorySession==='function') setHistorySession(connected,historySkills,account,daily,tag)
    else note='Restart the local server to enable Hevy history.'
    imageRequest?.abort()
    setExerciseImages({})
    if(connected) fetchImages()
    document.getElementById('connect-hevy').hidden=Boolean(connected)
    status.hidden=!connected
    document.getElementById('storage-note').hidden=Boolean(connected)
    status.textContent=connected?(username?'@'+username:'Hevy connected'):''
    status.classList.toggle('connected',connected)
    action.setAttribute('aria-label',connected?'Sign out':'Link Hevy')
    if(connected) action.textContent='Sign out'
    else action.replaceChildren(document.querySelector('#connect-hevy svg').cloneNode(true), 'Link Hevy')
    action.disabled=false
    action.classList.toggle('secondary',connected)
    form.action=connected?'/auth/logout':'/auth/login'
    form.onsubmit=event=>{
      if(connected){
        channel?.postMessage({tag:accountTag,erase:false})
        return
      }
      event.preventDefault()
      el('link-error').textContent=configured?'':offline || configured===undefined?
        'Start the local server and open http://localhost:3000 to link Hevy.':
        location.protocol==='https:'?'Hevy linking is unavailable on this site.':'Configure OAuth in .env and restart the server.'
      el('authorize').querySelector('.primary').disabled=!configured
      showDialog(link)
    }
    message.textContent=note || ''
  }
  async function refresh(){
    if(offline) return display({},'')
    const result=new URLSearchParams(location.search).get('login')
    if(result==='ok') setSyncActivity('login',true)
    if(result && Object.hasOwn(feedback,result)){
      history.replaceState(null,'',location.pathname)
      if(!menu.matches(':popover-open')) menu.showPopover()
    }
    try{
      const response=await fetch('/api/session',{cache:'no-store'})
      if(!response.ok) throw Error()
      const session=await response.json()
      let note=Object.hasOwn(feedback,result)?feedback[result]:null
      // Remember only that this tab was connected, never any account or token data.
      try{
        if(session.connected) sessionStorage.setItem(connectionFlag,'1')
        else{
          if(note===null && sessionStorage.getItem(connectionFlag)){
            note='Session ended. Log in again to see images and history.'
            if(!menu.matches(':popover-open')) menu.showPopover()
          }
          sessionStorage.removeItem(connectionFlag)
        }
      }catch{} // Storage is optional.
      display(session,note)
    }catch{display({configured:true},'Could not verify the connection. Refresh to retry.')}
  }
  window.addEventListener('hevy-expired',()=>{
    if(accountTag && !deletionPending) endSession('Session ended. Sign in again to reconnect.')
  })
  let checking=false
  async function verify(){
    if(!accountTag || document.hidden || checking) return
    const current=accountTag
    checking=true
    try{
      const response=await accountFetch('/api/connection')
      if(current===accountTag && response.status===401) endSession('Session ended. Sign in again to reconnect.')
    }catch{}finally{checking=false}
  }
  document.addEventListener('visibilitychange',verify)
  setInterval(verify,60000)
  window.addEventListener('pageshow',event=>{if(event.persisted) refresh()})
  refresh()
})()
