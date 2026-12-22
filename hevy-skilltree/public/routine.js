const routineBuilder=(()=>{
  const tree=typeof module==='undefined'?{routes,prerequisites,timedSkills,milestones}:require('./skills.js')
  const skills=new Map()
  for(const [path,list] of Object.entries(tree.routes)){
    for(const [index,[name,level]] of list.entries()){
      const needs=tree.prerequisites[name]
      const parents=tree.milestones(path,index).map(i=>list[i][0])
      skills.set(name,{level,parents,needs:typeof needs==='string'?[]:Object.keys(needs)})
    }
  }
  // Keep slot keys stable for existing plans. Each tree node belongs to exactly one slot.
  const posterior=new Set(['Glute bridge','Single-leg bridge','Single-leg deadlift','Natural leg press',
    'Nordic negative','Nordic curl','One-leg Nordic curl','Reverse plank','Table bridge','Bridge','One-leg bridge'])
  const lateral=new Set(['Side plank','One-arm plank','Pallof press','Tuck flag','Straddle flag','Human flag'])
  const compression=new Set(['Tuck hold','Tuck L-sit','L-sit','V-sit','Manna'])
  const back=new Set(['Arch body hold','Hyperextension'])
  function slot(label,path,starter,include=()=>true){
    const options=tree.routes[path].map(([name])=>name).filter(include)
    options.sort((a,b)=>skills.get(a).level-skills.get(b).level)
    return [label,path,options,starter]
  }
  const blocks=[
    ['Pair 1',slot('Pull-up','Vertical pull','Dead hang'),
      slot('Squat','Legs','Bodyweight squat',n=>!posterior.has(n))],
    ['Pair 2',slot('Dip','Vertical push','High plank'),
      slot('Hinge','Legs','Glute bridge',n=>posterior.has(n))],
    ['Pair 3',slot('Row','Horizontal pull','Incline row'),
      slot('Push-up','Horizontal push','Incline push-up')],
    ['Core triplet',
      slot('Anti-extension','Core','Hollow hold',n=>!lateral.has(n)&&!compression.has(n)&&!back.has(n)),
      slot('Anti-rotation','Core','Pallof press',n=>lateral.has(n)),
      slot('Extension','Core','Arch body hold',n=>back.has(n)||compression.has(n))]
  ]
  function movement(label,name){
    if(compression.has(name)) return 'Compression'
    if(lateral.has(name)) return name==='Pallof press'?label:'Lateral core'
    if(label==='Anti-extension' && /raise|Toes|wiper/.test(name)) return 'Hanging core'
    if(label==='Dip' && !/dip|support hold/i.test(name)) return 'Vertical push'
    if(label==='Hinge' && /bridge|plank/i.test(name)) return 'Bridge'
    if(label==='Row' && !/row/.test(name)) return 'Horizontal pull'
    if(label==='Push-up' && !/push-up/.test(name)) return 'Horizontal push'
    if(label==='Pull-up' && !/pull-up/i.test(name)) return 'Vertical pull'
    return label
  }
  function ancestors(name,seen=new Set()){
    const {needs,parents}=skills.get(name)
    for(const need of [...needs,...parents]){
      if(seen.has(need)) continue
      seen.add(need)
      ancestors(need,seen)
    }
    return seen
  }
  const before=new Map([...skills.keys()].map(name=>[name,ancestors(name)]))
  function alternatives({name,options}){
    return options.filter(n=>n!==name && skills.get(n).level>=skills.get(name).level && !before.get(name).has(n))
  }
  function strongest(options,done){
    return options.filter(n=>done.has(n)).sort((a,b)=>skills.get(b).level-skills.get(a).level ||
      before.get(b).size-before.get(a).size)[0]
  }
  const key='skilltree:routine:rr:v1'
  const snapshotKey='skilltree:routine:work:v1'
  // Retired builder-only variations migrate to a tree starting point, never to an achievement.
  const legacy=new Map([
    ['Arch hang','Dead hang'],['Negative pull-up','Scapular pull-up'],['Assisted squat','Bodyweight squat'],
    ['Negative dip','Support hold'],['Bodyweight Romanian deadlift','Glute bridge'],
    ['Banded Nordic negative','Single-leg bridge'],['Banded Nordic curl','Single-leg bridge'],
    ['Vertical row','Incline row'],['Wall push-up','Incline push-up'],['Ring rollout','Kneeling ab wheel'],
    ['Assisted Copenhagen plank','Side plank'],['Copenhagen plank','Side plank'],['Ring Pallof press','Pallof press'],
    ['Arch raises','Arch body hold'],['Reverse hyperextension','Hyperextension'],['Weighted hyperextension','Hyperextension']
  ])
  function restore(label,name){
    if(label==='Anti-extension' && name==='High plank') return 'Hollow hold'
    return legacy.get(name) || name
  }
  let saved={},overrides={},unavailable=false
  function plan(done,picks={},snapshot={}){
    return blocks.map(([title,...slots],i)=>({
      title,rest:i===3?60:90,
      rows:slots.map(([label,path,options,starter])=>{
        const suggested=options.includes(snapshot[label])?snapshot[label]:
          strongest(options,done) || starter
        const manual=options.includes(picks[label])
        const name=manual?picks[label]:suggested
        const target=tree.timedSkills.has(name)?'10–30 s':i===3?'8–12':'5–8'
        return {label,path,options,suggested,manual,name,target}
      })
    }))
  }
  function warmup(work){
    const prep=[['Shoulder band warm-up','5–10'],['Squat sky reaches','5–10'],['Wrist prep','10+'],['Dead bugs','30 s']]
    const [pull,squat,push,hinge]=rows(work).map(row=>row.name)
    if(skills.get(pull).level>=2) prep.push(['Arch hangs','10'])
    if(before.get(push).has('Support hold')) prep.push(['Support hold','30 s'])
    else if(skills.get(push).level>=2) prep.push(['Pike hold','20 s'])
    if(skills.get(squat).level>=2) prep.push(['Easier squat variation','10'])
    if(skills.get(hinge).level>=2) prep.push(['Glute bridge','10'])
    return prep
  }
  const rows=work=>work.flatMap(block=>block.rows)
  function changes(work,done){
    const result=[]
    for(const row of rows(work)){
      const {label,name,manual}=row
      const allowed=alternatives(row)
      const match=strongest(allowed.filter(n=>before.get(n).has(name)),done)
      const ready=allowed.filter(n=>!done.has(n) && skills.get(n).needs.every(need=>done.has(need)))
      const next=ready.filter(n=>skills.get(n).needs.includes(name))
      const others=ready.filter(n=>!next.includes(n))
      const to=match || (done.has(name) && (next[0] || others[0]))
      if(to) result.push({label,name,to,manual,other:!match&&!next.length,
        choices:[...new Set([to,...next,...others])]})
    }
    return result
  }
  function achievements(){
    const done=new Set()
    for(const [branch,list] of Object.entries(routes)){
      for(const index of progress(branch)) done.add(list[index][0])
    }
    return done
  }
  function store(key,value){
    try{localStorage.setItem(key,JSON.stringify(value))}
    catch{unavailable=true}
  }
  function resetAchievements(){
    try{localStorage.removeItem('skilltree:routine:achieved:v1')}catch{unavailable=true}
  }
  function positionGuide(){
    const guide=el('routine-guide')
    if(!guide.matches(':popover-open')) return
    const rect=el('routine-help').getBoundingClientRect()
    guide.style.left=Math.max(12,Math.min(rect.left-12,innerWidth-guide.offsetWidth-12))+'px'
    guide.style.top=Math.max(12,Math.min(rect.bottom+6,innerHeight-guide.offsetHeight-12))+'px'
  }
  function review(){
    const dialog=el('routine-review')
    const list=el('review-list')
    const proposals=changes(plan(new Set(),overrides,saved),achievements())
    el('review-note').textContent=proposals.length?
      'Choose changes you’re ready for. Check that you can complete all three sets at the top of the range.':
      'No new progressions yet. Mark a skill achieved or choose a variation directly in your routine.'
    list.replaceChildren()
    for(const proposal of proposals){
      const {label,name,to,manual,choices,other}=proposal
      const item=document.createElement('label')
      item.innerHTML='<input type="checkbox"><span><small></small><strong></strong></span>'
      const check=item.querySelector('input')
      check.checked=!manual&&!other
      item.querySelector('small').textContent=movement(label,name)+(other?' · Explore another branch':manual?' · Custom':'')
      item.querySelector('strong').textContent=name+' → '+to
      if(choices.length>1){
        item.querySelector('strong').textContent=name+' →'
        const pick=exercisePicker({available:choices,value:to,label:'Next exercise after '+name,
          onPick:n=>{
            proposal.to=n
            check.checked=true
            update()
          }})
        const group=document.createElement('div')
        group.append(item,pick)
        list.append(group)
      }else list.append(item)
    }
    const apply=el('apply-routine')
    const update=()=>{apply.disabled=!list.querySelector('input:checked')}
    list.onchange=update
    update()
    apply.hidden=!proposals.length
    dialog.querySelector('button[value=cancel]').textContent=proposals.length?'Cancel':'Close'
    dialog.querySelector('form').onsubmit=event=>{
      if(event.submitter!==apply) return
      proposals.forEach(({label,to},i)=>{
        if(!list.children[i].querySelector('input').checked) return
        saved[label]=to
        delete overrides[label]
      })
      store(snapshotKey,saved)
      store(key,overrides)
      render()
    }
    dialog.showModal()
  }
  function initialize(){
    let previous={}
    try{
      previous=JSON.parse(localStorage.getItem(snapshotKey))||{}
      const selected=JSON.parse(localStorage.getItem(key))
      for(const {label,options} of rows(plan(new Set()))){
        const choice=restore(label,selected?.[label])
        if(options.includes(choice)) overrides[label]=choice
        previous[label]=restore(label,previous[label])
      }
    }catch{unavailable=true}
    const work=plan(achievements(),overrides,previous)
    saved=Object.fromEntries(rows(work).map(row=>[row.label,row.suggested]))
    store(snapshotKey,saved)
    store(key,overrides)
    el('routine-work').innerHTML=work.map(({title,rest,rows})=>
      `<div class="routine-block"><h2>${title}<span>3 rounds · ${rest}s rest between sets</span></h2>`+
      rows.map(({label,path})=>`<div class="routine-entry">
        <button type="button" class="routine-row" data-slot="${label}" aria-haspopup="dialog" style="--path:${branches[path][2]}">
          <span class="image-slot" aria-hidden="true"></span>
          <span class="routine-identity"><small></small><strong></strong></span>
          <span class="routine-target"></span>
        </button>
      </div>`).join('')+'</div>'
    ).join('')
    el('rebuild').onclick=review
    el('routine-guide').ontoggle=positionGuide
    window.addEventListener('resize',positionGuide)
    el('builder').addEventListener('scroll',positionGuide)
  }
  function render(){
    const root=el('routine-work')
    if(!root.childElementCount) initialize()
    const done=achievements()
    const work=plan(new Set(),overrides,saved)
    const elements=root.querySelectorAll('.routine-entry')
    rows(work).forEach(({label,name,manual,target},index)=>{
      const row=elements[index]
      row.querySelector('.routine-row').dataset.exercise=name
      row.querySelector('small').textContent=movement(label,name)+(manual?' · Custom':'')
      row.querySelector('strong').textContent=name
      row.querySelector('.image-slot').dataset.exercise=name
      row.querySelector('.routine-target').textContent='3 × '+target
      row.classList.toggle('done',done.has(name))
      row.querySelector('button').setAttribute('aria-label',name+(done.has(name)?', achieved':'')+', exercise details')
    })
    el('builder').dispatchEvent(new Event('routine-rendered'))
    paintImages(root)
    el('routine-prep').innerHTML=warmup(work).map(([name,target])=>`<div>${name}<span>${target}</span></div>`).join('')
    el('routine-note').textContent=unavailable?'Storage unavailable. Changes last until reload.':
      ''
  }
  function popupActions(panel,label,name,inspect){
    const row=rows(plan(new Set(),overrides,saved)).find(r=>r.label===label)
    const available=alternatives(row)
    if(name!==row.name){
      const back=document.createElement('button')
      back.type='button'
      back.textContent='← Back'
      back.setAttribute('aria-label','Back to '+row.name)
      back.onclick=()=>inspect(row.name)
      panel.append(back)
      if(!available.includes(name)) return
      const apply=document.createElement('button')
      apply.type='button'
      apply.id='apply-substitute'
      apply.textContent='Replace '+row.name
      apply.onclick=()=>{
        if(name===row.suggested) delete overrides[label]
        else overrides[label]=name
        store(key,overrides)
        render()
        popup.close()
      }
      panel.append(apply)
      return
    }
    if(!available.length){
      panel.textContent='No substitutes at this level or higher.'
      return
    }
    const picker=exercisePicker({available,onPick:inspect})
    picker.id='substitute-picker'
    picker.querySelector('summary').id='substitute-skill'
    panel.append(picker)
  }
  function exercisePicker({available,onPick,value,label,action}){
    const picker=document.createElement('details')
    picker.className='exercise-picker'
    picker.name='routine-substitutes'
    picker.innerHTML='<summary></summary><div class="substitute-options"></div>'
    const summary=picker.querySelector('summary')
    function select(name){
      value=name
      summary.textContent=action && action.name===name?action.text:name || 'Substitute exercise'
      if(label) summary.setAttribute('aria-label',label+', '+summary.textContent)
    }
    select(value)
    function choose(name){
      select(name)
      picker.open=false
      summary.focus({preventScroll:true})
      onPick(name)
    }
    const list=picker.querySelector('.substitute-options')
    picker.ontoggle=()=>{
      // In two-column dialogs the options belong below both the title and the trigger.
      if(!picker.open){
        if(label) picker.append(list)
        return
      }
      if(label) picker.after(list)
      const done=achievements()
      list.replaceChildren(...available.map(n=>{
        const {level}=skills.get(n)
        const button=document.createElement('button')
        button.type='button'
        button.className='substitute-option'
        button.dataset.exercise=n
        button.innerHTML=`<span class="image-slot" aria-hidden="true"></span>
          <span class="substitute-name"></span>
          <span class="substitute-level">${meter(level)}${levels[level-1]}</span>`
        button.style.setProperty('--color',branches[skillLocations.get(n).path][2])
        button.setAttribute('aria-pressed',String(n===value))
        button.querySelector('.image-slot').dataset.exercise=n
        button.querySelector('.substitute-name').textContent=n
        if(done.has(n)){
          button.classList.add('done')
          button.setAttribute('aria-label',n+', '+levels[level-1]+', achieved')
        }
        button.onclick=()=>choose(n)
        return button
      }))
      if(action){
        const original=document.createElement('button')
        original.type='button'
        original.className='substitute-option original-action'
        original.textContent=action.text+' · '+action.name
        original.setAttribute('aria-pressed',String(value===action.name))
        original.onclick=()=>choose(action.name)
        list.prepend(original)
      }
      paintImages(list)
      list.scrollTop=0
      if(label) picker.parentElement.scrollIntoView({block:'nearest'})
    }
    function navigate(event){
      if(!picker.open) return
      if(event.key==='Escape'){
        event.preventDefault()
        picker.open=false
        summary.focus()
        return
      }
      const items=[summary,...list.children]
      const index=items.indexOf(event.target)
      const next={ArrowDown:index+1,ArrowUp:index-1,Home:1,End:items.length-1}
      if(!Object.hasOwn(next,event.key)) return
      event.preventDefault()
      items[Math.max(0,Math.min(items.length-1,next[event.key]))].focus()
    }
    picker.onkeydown=navigate
    if(label) list.onkeydown=navigate
    return picker
  }
  function train(name){
    if(!el('routine-work').childElementCount) initialize()
    const row=rows(plan(new Set(),overrides,saved)).find(r=>r.options.includes(name))
    if(!row) return
    if(row.name!==name){
      overrides[row.label]=name
      store(key,overrides)
    }
    return row.label
  }
  function workFromNames(names){
    const slots=blocks.flatMap(([, ...rows])=>rows)
    return plan(new Set(),Object.fromEntries(slots.map(([label],i)=>[label,names[i]])))
  }
  function warmupNote(names){
    return warmup(workFromNames(names)).map(([name,target])=>
      name+' · '+target+(target.endsWith(' s')?'':' reps')).join('\n')
  }
  function selection(){
    return rows(plan(new Set(),overrides,saved)).map(row=>row.name)
  }
  return {render,plan,train,popupActions,exercisePicker,alternatives,warmup,changes,resetAchievements,selection,workFromNames,warmupNote}
})()
if(typeof module!=='undefined') module.exports=routineBuilder
