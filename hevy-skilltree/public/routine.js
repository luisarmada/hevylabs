// The order is a preference for this template, independent of the tree layout.
// A few RR variations (e.g. negatives) are available only in the builder.
const routineBuilder=(()=>{
  const blocks=[
    ['Pair 1',
      ['Pull-up','Vertical pull',['Scapular pull-up','Arch hang','Negative pull-up','Assisted chin-up','Chin-up','Pull-up','Chest-to-bar pull-up','L-sit pull-up','Archer pull-up','One-arm pull-up']],
      ['Squat','Legs',['Assisted squat','Bodyweight squat','Split squat','Step-up','Bulgarian split squat','Assisted pistol squat','Shrimp squat','Pistol squat','Elevated shrimp squat','Weighted pistol squat']]],
    ['Pair 2',
      ['Dip','Vertical push',['Support hold','Negative dip','Parallel bar dip','Straight bar dip','Ring dip','L-sit dip','Rings turned out dip','Bulgarian dip']],
      ['Hinge','Legs',['Bodyweight Romanian deadlift','Single-leg deadlift','Banded Nordic negative','Banded Nordic curl','Nordic negative','Nordic curl','One-leg Nordic curl']]],
    ['Pair 3',
      ['Row','Horizontal pull',['Vertical row','Incline row','Inverted row','Wide row','Tuck front lever','Tuck lever row','Archer row','Front lever row','One-arm row']],
      ['Push-up','Horizontal push',['Wall push-up','Incline push-up','Push-up','Diamond push-up','Ring push-up','Pseudo planche push-up','Archer push-up','Rings turned out push-up','One-arm push-up']]],
    ['Core triplet',
      ['Anti-extension','Core',['High plank','Hollow hold','Knee raise','Leg raise','Kneeling ab wheel','Ring rollout','Standing ab wheel','One-arm ab wheel']],
      ['Anti-rotation','Core',['Pallof press','Assisted Copenhagen plank','Copenhagen plank','Ring Pallof press']],
      ['Extension','Core',['Arch body hold','Arch raises','Reverse hyperextension','Hyperextension','Weighted hyperextension']]]
  ]
  const holds=new Set(['Support hold','Tuck front lever','High plank','Hollow hold','Assisted Copenhagen plank','Copenhagen plank','Arch body hold'])
  const key='skilltree:routine:rr:v1'
  const snapshotKey='skilltree:routine:work:v1'
  const extraKey='skilltree:routine:achieved:v1'
  let saved={},overrides={},extra=new Set(),unavailable=false
  function plan(done,picks={},snapshot={}){
    return blocks.map(([title,...slots],i)=>({
      title,rest:i===3?60:90,
      rows:slots.map(([label,path,options])=>{
        const suggested=options.includes(snapshot[label])?snapshot[label]:
          options.findLast(name=>done.has(name)) || options[0]
        const manual=options.includes(picks[label])
        const name=manual?picks[label]:suggested
        const target=holds.has(name)?'10–30 s':i===3?'8–12':'5–8'
        return {label,path,options,suggested,manual,name,target}
      })
    }))
  }
  function warmup(work){
    const prep=[['Shoulder band warm-up','5–10'],['Squat sky reaches','5–10'],['Wrist prep','10+'],['Dead bugs','30 s']]
    function reached(block,index,threshold){
      const {name,options}=work[block].rows[index]
      return options.indexOf(name)>=options.indexOf(threshold)
    }
    if(reached(0,0,'Negative pull-up')) prep.push(['Arch hangs','10'])
    if(reached(1,0,'Negative dip')) prep.push(['Support hold','30 s'])
    if(reached(0,1,'Bulgarian split squat')) prep.push(['Easier squat variation','10'])
    if(reached(1,1,'Banded Nordic curl')) prep.push(['Easier hinge variation','10'])
    return prep
  }
  // Alternatives in a slot can belong to different paths. Do not advance
  // someone from e.g. a ring dip to an unrelated variation by list position.
  const next=new Map([
    ['Scapular pull-up','Arch hang','Negative pull-up','Pull-up','Chest-to-bar pull-up'],
    ['Assisted chin-up','Chin-up'],['Archer pull-up','One-arm pull-up'],
    ['Assisted squat','Bodyweight squat','Split squat','Bulgarian split squat','Shrimp squat','Elevated shrimp squat'],
    ['Assisted pistol squat','Pistol squat','Weighted pistol squat'],
    ['Support hold','Negative dip','Parallel bar dip','Ring dip','Rings turned out dip'],
    ['Bodyweight Romanian deadlift','Single-leg deadlift','Banded Nordic negative','Banded Nordic curl','Nordic curl','One-leg Nordic curl'],
    ['Nordic negative','Nordic curl'],
    ['Vertical row','Incline row','Inverted row','Wide row','Archer row','One-arm row'],
    ['Tuck front lever','Tuck lever row','Front lever row'],
    ['Wall push-up','Incline push-up','Push-up','Diamond push-up','Pseudo planche push-up'],
    ['Archer push-up','One-arm push-up'],['Ring push-up','Rings turned out push-up'],
    ['High plank','Kneeling ab wheel','Standing ab wheel','One-arm ab wheel'],
    ['Knee raise','Leg raise'],['Assisted Copenhagen plank','Copenhagen plank'],
    ['Pallof press','Ring Pallof press'],
    ['Arch body hold','Arch raises','Reverse hyperextension','Hyperextension','Weighted hyperextension']
  ].flatMap(path=>path.slice(1).map((name,i)=>[path[i],name])))
  const rows=work=>work.flatMap(block=>block.rows)
  function changes(work,done){
    const result=[]
    for(const {label,name,options,manual} of rows(work)){
      const highest=options.findLast(n=>done.has(n))
      const match=options.indexOf(highest)>options.indexOf(name)?highest:null
      const to=match || (done.has(name) && next.get(name))
      if(to && options.includes(to)) result.push({label,name,to,manual})
    }
    return result
  }
  function achievements(){
    const done=new Set(extra)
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
    extra.clear()
    store(extraKey,[])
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
    for(const {label,name,to,manual} of proposals){
      const item=document.createElement('label')
      item.innerHTML='<input type="checkbox"><span><small></small><strong></strong></span>'
      item.querySelector('input').checked=!manual
      item.querySelector('small').textContent=label+(manual?' · Custom':'')
      item.querySelector('strong').textContent=name+' → '+to
      list.append(item)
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
      const local=JSON.parse(localStorage.getItem(extraKey))
      for(const {label,options} of rows(plan(new Set()))){
        if(options.includes(selected?.[label])) overrides[label]=selected[label]
        for(const name of options){
          if(!skillLocations.has(name) && Array.isArray(local) && local.includes(name)) extra.add(name)
        }
      }
    }catch{unavailable=true}
    const work=plan(achievements(),overrides,previous)
    saved=Object.fromEntries(rows(work).map(row=>[row.label,row.suggested]))
    store(snapshotKey,saved)
    el('routine-work').innerHTML=work.map(({title,rest,rows})=>
      `<div class="routine-block"><h2>${title}<span>3 rounds · ${rest}s rest between sets</span></h2>`+
      rows.map(({label,path})=>`<div class="routine-entry">
        <label class="routine-row" style="--path:${branches[path][2]}">
          <span class="image-slot" aria-hidden="true"></span>
          <span class="routine-identity"><small></small><strong></strong></span>
          <span class="routine-target"></span>
          <select aria-label="${label} variation" data-slot="${label}"></select>
        </label>
        <label class="routine-check"><input type="checkbox"></label>
      </div>`).join('')+'</div>'
    ).join('')
    el('routine-work').onchange=({target})=>{
      if(target.type==='checkbox'){
        const name=target.dataset.exercise
        const location=skillLocations.get(name)
        if(location) return toggleSkill(location.path,location.index)
        if(target.checked) extra.add(name)
        else extra.delete(name)
        store(extraKey,[...extra])
      }else{
        if(target.value) overrides[target.dataset.slot]=target.value
        else delete overrides[target.dataset.slot]
        store(key,overrides)
      }
      render()
    }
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
    rows(work).forEach(({label,name,manual,suggested,target,options},index)=>{
      const row=elements[index],select=row.querySelector('select')
      row.querySelector('small').textContent=label+(manual?' · Custom':'')
      row.querySelector('strong').textContent=name
      row.querySelector('.image-slot').dataset.exercise=name
      row.querySelector('.routine-target').textContent='3 × '+target
      const check=row.querySelector('input')
      check.dataset.exercise=name
      check.checked=done.has(name)
      check.setAttribute('aria-label',name+' achieved')
      check.parentElement.title=(check.checked?'Unmark achievement':'Mark achieved')+
        (skillLocations.has(name)?' · Shared with skill tree':' · Routine only')
      row.classList.toggle('done',check.checked)
      const choices=[new Option('Planned · '+suggested,''),...options.map(n=>new Option((done.has(n)?'✓ ':'')+n,n))]
      if(select.length!==choices.length || [...select.options].some((o,i)=>o.text!==choices[i].text)) select.replaceChildren(...choices)
      select.value=manual?name:''
    })
    paintImages(root)
    el('routine-prep').innerHTML=warmup(work).map(([name,target])=>`<div>${name}<span>${target}</span></div>`).join('')
    el('routine-note').textContent=unavailable?'Storage unavailable. Changes last until reload.':
      ''
  }
  function selection(){
    return rows(plan(new Set(),overrides,saved)).map(row=>row.name)
  }
  return {render,plan,warmup,changes,resetAchievements,selection}
})()
if(typeof module!=='undefined') module.exports=routineBuilder
