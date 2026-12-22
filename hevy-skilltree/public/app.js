const el = id => document.getElementById(id)
const map = el('map'), popup = el('popup')
let hevyNoticeTimer
function showHevySuccess(message){showHevyNotice(message,false)}
function showHevyError(message){showHevyNotice(message,true)}
function showHevyNotice(message,error){
  const notice=el('hevy-notice')
  clearTimeout(hevyNoticeTimer)
  notice.classList.toggle('error',error)
  notice.setAttribute('role',error?'alert':'status')
  notice.querySelector('path').setAttribute('d',error?'M7 7l6 6M13 7l-6 6':'m5.5 10 3 3 6-6')
  // Keep the announcement inside the active modal's accessibility tree.
  const host=document.querySelector('dialog:modal') || document.body
  if(notice.parentElement!==host) host.append(notice)
  if(!notice.matches(':popover-open')) notice.showPopover()
  notice.querySelector('span').textContent=message
  hevyNoticeTimer=setTimeout(()=>{
    notice.hidePopover()
    notice.querySelector('span').textContent=''
  },error?8000:4000)
}
// Each pair of limbs fans outward from one of six anchors.
const layout = {
  'Vertical pull': [[-180,-219],[-139,-484],[-452,-362],[-201,-719],[-751,-529],[-224,-978],[-762,-880],[0,-1206],[-1223,-1178],[-454,-938],[-476,-676],[-1031,-936],[-849,-1229],[-218,-1478],[129,-1482]],
  'Horizontal pull': [[-330,8],[-570,-143],[-609,128],[-854,-235],[-861,242],[-1066,-419],[-1151,282],[-1348,-453],[-1424,336],[-597,322],[-827,483],[-1081,596],[-1333,650],[-1612,710],[-1825,891],[-885,37],[-1185,-107],[-1431,52],[-1673,279],[-1928,428]],
  'Core': [[-197,238],[-190,461],[-397,481],[-249,702],[-585,679],[-294,959],[-764,908],[-291,1198],[-979,1078],[0,563],[-49,896],[-33,1156],[-78,1466],[-938,756],[-1157,889],[-560,901],[-650,1138],[-762,1384],[155,729],[-475,1400],[-590,1705],[-367,1890],[-1228,1255],[0,313]],
  'Vertical push': [[201,-237],[449,-384],[150,-488],[688,-526],[199,-730],[792,-767],[235,-989],[928,-981],[424,-1224],[412,-683],[415,-917],[386,-1544],[642,-1469],[1051,-579],[1190,-783],[1488,-959],[1069,-1185],[619,-936],[741,-1235],[913,-1526]],
  'Horizontal push': [[325,-3],[607,-158],[579,121],[872,-203],[843,222],[1161,-180],[1083,374],[1393,-329],[1367,432],[887,-370],[1225,-403],[1431,-578],[922,11],[1265,73],[1616,7],[1066,604],[1341,238],[1323,661],[1610,843],[1708,582],[1958,768],[2016,486]],
  'Legs': [[203,222],[466,468],[234,477],[713,604],[302,812],[925,808],[227,1024],[1159,971],[238,1274],[409,253],[714,413],[726,894],[1030,1176],[1402,1087],[513,617],[475,1130],[408,1542],[522,830],[738,1100],[974,1497],[1225,1689]]
}
// Keep the nodes and camera in place when the signed-in catalogue arrives.
// Same silhouette or a shared phase of the movement. Only share the artwork.
const sharedPoses=new Map(Object.entries({
  "Chest-to-bar pull-up": "Pull-up",
  "Strict bar muscle-up": "Muscle-up",
  "Wide row": "Inverted row",
  "Ice cream maker": "Front lever",
  "Front lever row": "Front lever",
  "Lever to inverted hang": "Front lever",
  "Pike hold": "Pike push-up",
  "Support hold": "Parallel bar dip",
  "Wall handstand": "Handstand",
  "Ring support hold": "Ring dip",
  "Rings turned out dip": "Ring dip",
  "Wall handstand push-up": "Handstand push-up",
  "Rings turned out push-up": "Ring push-up",
  "Nordic negative": "Nordic curl",
  "Weighted pistol squat": "Pistol squat"
}))
let exerciseImages=new Map()
function paintImages(root=el('nodes')){
  for(const slot of root.querySelectorAll('.image-slot')){
    const name=slot.dataset.exercise
    const source=exerciseImages.has(name)?name:sharedPoses.get(name)
    const url=exerciseImages.get(source)
    if(!url){slot.replaceChildren();continue}
    if(slot.firstChild?.src===url) continue
    const img=new Image()
    img.alt=''
    img.decoding='async'
    img.draggable=false
    img.referrerPolicy='no-referrer'
    img.hidden=true
    img.onload=()=>{img.hidden=false}
    img.onerror=()=>{
      if(exerciseImages.get(source)===url) exerciseImages.delete(source)
      img.remove()
    }
    slot.replaceChildren(img)
    img.src=url
  }
}
function setExerciseImages(images){
  exerciseImages=new Map(Object.entries(images))
  paintImages()
  if(!el('builder').hidden) paintImages(el('builder'))
  for(const list of document.querySelectorAll('dialog[open] .substitute-options')) paintImages(list)
}
const size = Object.values(routes).flat().length
const sessions = new Map()
const darkMode=el('dark-mode')
darkMode.checked=document.documentElement.dataset.theme==='dark'
darkMode.onchange=()=>{
  const theme=darkMode.checked?'dark':'light'
  document.documentElement.dataset.theme=theme
  try { localStorage.setItem(themeKey,theme) }
  catch { storageWarning() }
}
function storageWarning(){
  el('storage-warning').textContent='Local storage unavailable. Changes last until reload.'
}
// Keep manual progress separate from legacy demo profiles.
const progressKey=branch=>'skilltree:local:v1:'+branch
function manualProgress(branch) {
  if(sessions.has(branch)) return sessions.get(branch)
  let data
  try { data=JSON.parse(localStorage.getItem(progressKey(branch))) }
  catch { storageWarning() }
  const done=Array.isArray(data) ? [...new Set(data.filter(i=>Number.isInteger(i) && routes[branch][i]))] : []
  sessions.set(branch,done)
  return done
}
function save(branch) {
  try { localStorage.setItem(progressKey(branch),JSON.stringify(manualProgress(branch))) }
  catch { storageWarning() }
}

const milestoneKey='skilltree:stars:v1'
const stars=new Set(landmarkSkills)
try{
  const saved=JSON.parse(localStorage.getItem(milestoneKey))
  if(Array.isArray(saved)){
    stars.clear()
    for(const name of saved) stars.add(name)
  }
}catch{storageWarning()}
function progress(branch){
  const done=new Set(manualProgress(branch))
  routes[branch].forEach(([name],i)=>{if(autoMarks.has(name)) done.add(i)})
  return [...done]
}
function readPreference(key){
  try{
    const prefix='skilltree_'+key+'='
    const cookie=document.cookie.split(';').map(item=>item.trim()).find(item=>item.startsWith(prefix))
    return cookie && decodeURIComponent(cookie.slice(prefix.length))
  }catch{return undefined}
}
function savePreference(key,value){
  try{
    document.cookie='skilltree_'+key+'='+encodeURIComponent(value)+'; Max-Age=31536000; Path=/; SameSite=Lax'+
      (location.protocol==='https:'?'; Secure':'')
  }catch{ /* View controls still work when cookies are blocked. */ }
}
const view = el('view')
const viewMenu=el('view-menu')
const builderMode='Routine builder'
const building=()=>view.value===builderMode
const chartMode = 'Progression chart'
const isChart = () => view.value === chartMode
const treeDetail=el('tree-detail')
const radial=()=>!view.value
let simpleTree=readPreference('detail')==='simple'
function selectView(value){
  view.value=value
  savePreference('view',value || 'tree')
  view.onchange()
}
const simplified=()=>radial() && simpleTree
for(const button of treeDetail.querySelectorAll('button')){
  const simple=button.value==='simple'
  button.setAttribute('aria-pressed',String(simpleTree===simple))
  button.onclick=()=>{
    if(simpleTree===simple) return
    simpleTree=simple
    savePreference('detail',button.value)
    for(const choice of treeDetail.querySelectorAll('button')){
      choice.setAttribute('aria-pressed',String(choice===button))
    }
    view.onchange()
  }
}
const included=Object.fromEntries(Object.keys(routes).map(b=>[b,simplifiedIndices(b)]))
const isVisible=(branch,i)=>simplified() ? included[branch].has(i) : radial() || isChart() || view.value===branch
const compactLayout=Object.fromEntries(Object.entries(layout).map(([branch,points])=>
  [branch,points.map(([x,y])=>[Math.round(x*.82),Math.round(y*.82)])]))
for(const [heading,values] of [['Views',['',chartMode,builderMode]],['Categories',Object.keys(routes)]]){
  const group=document.createElement('div')
  group.setAttribute('role','group')
  group.setAttribute('aria-label',heading)
  group.innerHTML=`<div class="group-name">${heading}</div>`
  viewMenu.append(group)
  for(const branch of values){
    const option=document.createElement('button')
    option.value=branch
    const color=branches[branch]?.[2]
    option.style.setProperty('--tint',color || '#64799f')
    if(color) option.innerHTML=`<span aria-hidden="true" class="swatch" style="--color:${color}"></span>${branch}`
    if(!branch) option.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 14V8M8 8L3 3M8 8l5-5M1 3a2 2 0 1 0 4 0 2 2 0 1 0-4 0M11 3a2 2 0 1 0 4 0 2 2 0 1 0-4 0"/></svg>Skill tree'
    if(branch===builderMode) option.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4h1m3 0h8M2 8h1m3 0h8M2 12h1m3 0h8"/></svg>'+builderMode
    if(branch===chartMode) option.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2h12M3 5v9M8 5v6M13 5v8"/></svg>'+chartMode
    option.onclick=()=>{
      viewMenu.hidePopover()
      view.focus({preventScroll:true})
      if(view.value===branch) return
      selectView(branch)
    }
    group.append(option)
  }
}
function alignMenu(){
  viewMenu.style.setProperty('--left',view.getBoundingClientRect().left+'px')
}
window.addEventListener('resize',alignMenu)
viewMenu.onbeforetoggle=e=>{if(e.newState==='open') alignMenu()}
viewMenu.ontoggle=e=>{
  if(e.newState==='open') viewMenu.querySelector('[aria-pressed=true]').focus()
}
view.onkeydown=e=>{
  if(['ArrowDown','ArrowUp'].includes(e.key)){
    e.preventDefault()
    viewMenu.showPopover()
  }
}
viewMenu.onkeydown=e=>{
  const options=Array.from(viewMenu.querySelectorAll('button'))
  const index=options.indexOf(document.activeElement)
  const target={ArrowDown:index+1,ArrowUp:index-1,Home:0,End:options.length-1}[e.key]
  if(typeof target!=='number') return
  e.preventDefault()
  e.stopPropagation()
  options[(target+options.length)%options.length].focus()
}

// Combine child subtrees with a minimum gap only where their rows overlap.
function categoryLayout(branch) {
  const children = routes[branch].map(()=>[])
  routes[branch].forEach((_,i)=>{
    for(const parent of milestones(branch,i)) children[parent].push(i)
  })
  const points=[]
  function place(i) {
    const group=[]
    const right=[]
    for(const child of children[i]){
      const subtree=place(child)
      const offset=group.length ? Math.max(...subtree.map(p=>
        (right[p.depth] ?? -Infinity) + 222 - p.x)) : 0
      for(const p of subtree){
        p.x+=offset
        right[p.depth]=Math.max(right[p.depth] ?? -Infinity,p.x)
        group.push(p)
      }
    }
    const center=group.length ? right[0]/2 : 0
    for(const p of group){ p.x-=center; p.depth++ }
    return [{i,x:0,depth:0},...group]
  }
  for(const p of place(0)) points[p.i]=[p.x,p.depth*182]
  return points
}
let positions
let fitView
const clampZoom=value=>Math.max(fitView.scale,Math.min(2,value))
let x=0, y=0, scale=1
const mapGrid=el('map-grid')
let gridStep=0
function move() {
  el('world').style.transform = `translate(${x}px,${y}px) scale(${scale})`
  // Pan the two layers with transforms. Only a zoom changes the grid spacing or label.
  const step=Math.round(24 * scale * 2 ** Math.max(0, Math.ceil(Math.log2(.65 / scale))))
  if(step!==gridStep){
    gridStep=step
    mapGrid.style.backgroundSize=`${step}px ${step}px`
  }
  mapGrid.style.transform=`translate(${x%step}px,${y%step}px)`
  const label=Math.round(scale*100)+'%'
  if(el('zoom').textContent!==label) el('zoom').textContent=label
}
// Measure only when the view or viewport changes, never on each wheel or pinch event.
function measureFit(){
  const nodes=Array.from(el('nodes').children)
  const xs=nodes.map(n=>n.offsetLeft), ys=nodes.map(n=>n.offsetTop)
  const halfWidth=Math.max(50,...nodes.map(n=>n.querySelector('.caption').offsetWidth/2))
  const left=Math.min(...xs)-halfWidth, right=Math.max(...xs)+halfWidth
  const top=Math.min(...ys)-55, bottom=Math.max(...ys)+105
  const inset=Math.min(innerWidth<=790 ? 120 : 78,map.clientHeight/3)
  const footer=Math.min(72,map.clientHeight/4)
  const scale=Math.min(1,Math.max(1,map.clientWidth-24)/(right-left),(map.clientHeight-inset-footer)/(bottom-top))
  const x=-(left+right)*scale/2
  const y=(inset-footer-(top+bottom)*scale)/2
  return {x,y,scale}
}
window.addEventListener('resize',()=>{
  if(map.hidden || !fitView) return
  fitView=measureFit()
  if(returnView){
    if(returnView.scale<fitView.scale) returnView=fitView
  }else if(scale<fitView.scale){
    stopFlight()
    ;({x,y,scale}=fitView)
    move()
  }
})
function home(fit=false) {
  stopFlight()
  finishArrival()
  fitView=measureFit()
  if(fit){
    ;({x,y,scale}=fitView)
    move()
    return
  }
  if(!radial()){
    const xs=positions.map(p=>p[0]), ys=positions.map(p=>p[1])
    const left=Math.min(...xs)-115, right=Math.max(...xs)+115
    const height=Math.max(...ys)+174
    const top=innerWidth<=790 ? 120 : 78
    const room=map.clientHeight-top-72
    const full=Math.min((map.clientWidth-20)/(right-left),room/height)
    scale=clampZoom(Math.max(.74, Math.min(1,full)))
    x=full>=.74 ? -(left+right)*scale/2 : 0
    y=top+52*scale-map.clientHeight/2
    move()
    return
  }
  const [width,height]=simplified() ? [2840,2860] : [4320,3720]
  const full = Math.min((map.clientWidth-24)/width,(map.clientHeight-(map.clientWidth<=880?155:100))/height)
  scale = clampZoom(Math.max(Math.min(.82,(map.clientWidth-12)/760), Math.min(1,full)))
  x=0; y=map.clientWidth<680 ? 38 : -8
  move()
}
function zoom(factor, cx=0, cy=0) {
  stopFlight()
  finishArrival()
  const next = clampZoom(scale*factor)
  x=cx+(x-cx)*next/scale
  y=cy+(y-cy)*next/scale
  scale=next
  move()
}
el('plus').onclick=()=>zoom(1.25)
el('minus').onclick=()=>zoom(.8)
el('restore').onclick=()=>home()
el('zoom-menu').onclick=e=>{
  if(e.target.closest('button')) el('zoom-menu').hidePopover()
}
el('fit').onclick=()=>home(true)
map.onwheel=e=>{
  e.preventDefault()
  zoom(Math.exp(-e.deltaY*.002), e.clientX-map.clientWidth/2, e.clientY-map.offsetTop-map.clientHeight/2)
}
const pointers=new Map()
let dragged=false
function gesture() {
  const [a,b=a]=pointers.values()
  return [(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)]
}
map.onpointerdown=e=>{
  if(e.button!==0) return
  stopFlight()
  finishArrival()
  dragged=pointers.size>0
  pointers.set(e.pointerId,e)
  e.target.setPointerCapture(e.pointerId)
  el('world').classList.toggle('panning',pointers.size===1)
}
map.onpointermove=e=>{
  if(!pointers.has(e.pointerId)) return
  const [a,b,d]=gesture()
  if(!dragged && Math.hypot(e.clientX-a,e.clientY-b)<5) return
  dragged=true
  pointers.set(e.pointerId,e)
  const [u,v,r]=gesture()
  x+=u-a; y+=v-b
  if(d && r) zoom(r/d,u-map.clientWidth/2,v-map.offsetTop-map.clientHeight/2)
  else move()
}
map.onpointerup=map.onpointercancel=map.onlostpointercapture=e=>{
  if(pointers.delete(e.pointerId)) el('world').classList.toggle('panning',pointers.size===1)
}
document.addEventListener('keydown',e=>{
  if(building() || isChart() || document.querySelector('dialog[open]') || e.target.matches('input,select') || e.ctrlKey || e.metaKey || e.altKey) return
  if(e.shiftKey && e.code==='Digit1') home(true)
  if(e.key==='Home') home()
  if(e.key==='+' || e.key==='=') zoom(1.25)
  if(e.key==='-') zoom(.8)
})
map.onkeydown=e=>{
  const delta={ArrowUp:[0,80],ArrowDown:[0,-80],ArrowLeft:[80,0],ArrowRight:[-80,0]}[e.key]
  if(delta) { stopFlight(); finishArrival(); e.preventDefault(); x+=delta[0]; y+=delta[1]; move() }
}
function meter(level) {
  return `<span class="meter" title="${levels[level-1]}"><i style="width:${level*25}%"></i></span>`
}
// One segment per exercise, independent of the exercises before it.
const columns=el('columns')
// Give siblings separate tracks. A single child continues on its parent's track.
function chartTree(branch){
  const children=routes[branch].map(()=>[])
  routes[branch].forEach((_,i)=>{
    for(const p of milestones(branch,i)) children[p].push(i)
  })
  const order=[], lane=[]
  let leaves=0
  function visit(i){
    order.push(i)
    const kids=children[i]
    kids.forEach(visit)
    lane[i]=kids.length ? (lane[kids[0]]+lane[kids.at(-1)])/2 : leaves++
  }
  visit(0)
  return {order, lane, leaves}
}
const chartTrees=Object.fromEntries(Object.keys(routes).map(b=>[b,chartTree(b)]))

function drawChartPaths(){
  if(!isChart()) return
  for(const section of columns.querySelectorAll('section')){
    const branch=section.dataset.path
    const {lane,leaves}=chartTrees[branch]
    const svg=section.querySelector('svg')
    const top=section.getBoundingClientRect().top
    const step=Math.min(11,47/(leaves-1))
    const points=[]
    for(const row of section.querySelectorAll('.skill-row')){
      const i=+row.querySelector('button').dataset.index
      const box=row.getBoundingClientRect()
      points[i]=[30+(lane[i]-(leaves-1)/2)*step,box.top-top+box.height/2]
    }
    const paths=[], marks=[]
    points.forEach(([x,y],i)=>{
      for(const p of milestones(branch,i)){
        const [px,py]=points[p]
        paths.push(`<path data-edge="${i}" d="M${px} ${py} C${px} ${py+17} ${x} ${py+10} ${x} ${py+26} V${y}"/>`)
      }
      const done=progress(branch).includes(i)
      marks.push(`<rect data-mark="${i}" x="${x-2.6}" y="${y-3}" width="5.2" height="6" rx="1" fill="${done?'#11935d':'var(--panel)'}" stroke="${done?'#11935d':'currentColor'}"/>`)
    })
    svg.innerHTML=paths.join('')+marks.join('')
  }
}
// Trace only the hovered or focused skill's direct ancestry.
function traceRow(target){
  const row=target?.closest('.skill-row')
  const old=columns.querySelector('.tracing')
  if(old){
    old.classList.remove('tracing')
    old.querySelectorAll('.traced').forEach(item=>item.classList.remove('traced'))
  }
  if(!row) return
  const section=row.closest('section')
  const {branch,index}=row.querySelector('button').dataset
  section.classList.add('tracing')
  function trace(i){
    section.querySelectorAll(`[data-edge="${i}"],[data-mark="${i}"],[data-index="${i}"]`).forEach(item=>item.classList.add('traced'))
    for(const p of milestones(branch,i)) trace(p)
  }
  trace(+index)
}
columns.onpointerover=e=>traceRow(e.target)
columns.onpointerleave=()=>traceRow(null)
columns.onfocusin=e=>traceRow(e.target)
columns.onfocusout=()=>traceRow(null)
const chartResize=new ResizeObserver(drawChartPaths)
function renderChart(){
  chartResize.disconnect()
  let total=0
  const scroll=[columns.scrollLeft,columns.scrollTop]
  columns.innerHTML=Object.entries(routes).map(([branch,skills])=>{
    const done=progress(branch)
    total+=done.length
    const groups=levels.map((label,tier)=>{
      const rows=chartTrees[branch].order.map(i=>{
        const [name,level]=skills[i]
        if(level!==tier+1) return ''
        return `<div class="skill-row">
          <label><input type="checkbox" aria-label="Achieved: ${name}" ${done.includes(i)?'checked':''}></label>
          <button data-branch="${branch}" data-index="${i}" aria-haspopup="dialog" class="${stars.has(name)?'starred':''}"><em>${name}</em></button>
        </div>`
      }).join('')
      return `<div class="band"><h3>${label}</h3>${rows || '<p>—</p>'}</div>`
    }).join('')
    return `<section data-path="${branch}" style="--color:${branches[branch][2]}">
      <h2>${branch}<span>${done.length}/${skills.length}</span></h2>${groups}<svg class="tracks" aria-hidden="true"></svg>
    </section>`
  }).join('')
  el('chart-total').textContent=total+' of '+size+' achieved'
  columns.scrollTo(...scroll)
  for(const band of columns.querySelectorAll(".band")) chartResize.observe(band)
  drawChartPaths()
}
function toggleSkill(branch,i){
  const done=manualProgress(branch)
  const name=routes[branch][i][0]
  const removing=progress(branch).includes(i)
  if(removing){
    if(done.includes(i)) done.splice(done.indexOf(i),1)
    if((easierEnabled() || (autoPrefs.enabled && historySkills?.has(name))) && !autoPrefs.excluded.includes(name)){
      autoPrefs.excluded.push(name)
    }
  }else{
    done.push(i)
    autoPrefs.excluded=autoPrefs.excluded.filter(n=>n!==name)
  }
  save(branch)
  saveAuto()
  updateAutoMarks(true)
}
columns.onchange=e=>{
  const skill=e.target.closest('.skill-row').querySelector('button')
  const {branch,index}=skill.dataset
  toggleSkill(branch,+index)
  const row=columns.querySelector(`[data-branch="${branch}"][data-index="${index}"]`).parentElement
  row.querySelector('input').focus({preventScroll:true})
}
columns.onclick=e=>{
  const button=e.target.closest('button')
  if(!button) return
  origin=button.dataset
  show(origin.branch,+origin.index)
}
function draw() {
  if(building()) return routineBuilder.render()
  if(isChart()) return renderChart()
  const tree=simplified()?compactLayout:layout
  let nodes='', edges='', legend='', total=0, visibleCount=0
  for(const [branch,[,,color]] of Object.entries(branches)){
    if(!radial() && branch!==view.value) continue
    const coords=radial() ? tree[branch] : positions
    const done=progress(branch)
    legend+=`<span style="--color:${color}">${branch}</span>`
    routes[branch].forEach(([name,level],i)=>{
      if(!isVisible(branch,i)) return
      visibleCount++
      if(done.includes(i)) total++
      const [a,b]=coords[i], state=skillStatus(done,i,branch)
      for(const p of (i===0 && radial()?[-1]:milestones(branch,i))){
        const [u,v]=coords[p] || [0,0]
        const bend=(i%2===0?1:-1)*.07
        const cx=(u+a)/2-(b-v)*bend, cy=(v+b)/2+(a-u)*bend
        const path=!radial()
          ? `M${u} ${v+93} C${u} ${v+122} ${a} ${b-70} ${a} ${b}`
          : `M${u} ${v} Q${cx} ${cy} ${a} ${b}`
        edges+=`<path d="${path}" stroke="${color}" opacity="${state==='Locked' ? .6 : .93}" stroke-dasharray="${state==='Locked'?'4 5':'none'}"/>`
      }
      if(radial() && name==='Muscle-up'){
        const push='Vertical push'
        const dip=routes[push].findIndex(([title])=>title==='Straight bar dip')
        const [dx,dy]=tree[push][dip]
        edges+=`<path id="dip-link" d="M${dx} ${dy} Q${dx-40} ${b+40} ${a} ${b}" stroke="${branches[push][2]}" opacity=".85" stroke-dasharray="${progress(push).includes(dip)?'none':'4 5'}"/>`
      }
      const landmark=stars.has(name)
      nodes+=`<button class="node ${state}${landmark?" landmark":""}" data-branch="${branch}" data-index="${i}" style="left:${a}px;top:${b}px;--color:${color}" aria-label="${branch}, ${name}, ${levels[level-1]}, ${state}${landmark?", Milestone":""}" aria-haspopup="dialog"><span class="image-slot" data-exercise="${name}" aria-hidden="true"></span><span class="caption"><em>${name}</em><span class="difficulty">${levels[level-1]}</span></span></button>`
    })
  }
  el('edges').innerHTML=edges
  el('nodes').innerHTML=nodes
  paintImages()
  if(stars.size) legend+=`<span class="landmark-key">Milestone</span>`
  el('legend').innerHTML=legend
  el('hub').style.display=radial() ? '' : 'none'
  el('count').textContent=total+' / '+visibleCount
  el('hub').style.setProperty('--angle',total*360/visibleCount+'deg')
}
const skillLocations = new Map(Object.entries(routes).flatMap(([path,route]) =>
  route.map(([name],index)=>[name,{path,index}])
))
function skillLink(name,target,compare=false){
  const {path,index}=skillLocations.get(name)
  const mark='<span class="recorded" aria-label="Exercise achieved" title="Exercise achieved">✓</span>'
  return `<button data-path="${path}" data-parent="${index}"><span>${name} ${mark}</span>${compare?'<span class="best">—</span>':''}<strong>${target}</strong><span aria-hidden="true">›</span></button>`
}
function refreshProgress(){
  const active=document.activeElement
  const focusKey=active?.closest('.skill-row')?.querySelector('button')?.dataset
  draw()
  if(popup.open && shownSkill){
    const {path,index}=skillLocations.get(shownSkill)
    updateChecks(path,index)
    presentSkill(path,index,true)
  }else if(focusKey){
    const row=columns.querySelector(`[data-branch="${focusKey.branch}"][data-index="${focusKey.index}"]`)
    if(row) (active.matches('input')?row.parentElement.querySelector('input'):row).focus({preventScroll:true})
  }
}
function updateChecks(branch,i){
  const name=routes[branch][i][0]
  const done=progress(branch)
  const automatic=autoMarks.has(name) && !manualProgress(branch).includes(i)
  el('skill-state').textContent=branch+' · '+skillStatus(done,i,branch)
  el('toggle').checked=done.includes(i)
  el('star').checked=stars.has(name)
  el('achievement-source').textContent=automatic?(inferredMarks.has(name)?'Inferred':'Auto'):(autoPrefs.enabled || easierEnabled()) && autoPrefs.excluded.includes(name)?'Manual':''
  for(const button of popup.querySelectorAll('[data-parent]')){
    button.querySelector('.recorded').hidden=!progress(button.dataset.path).includes(+button.dataset.parent)
  }
}
let origin
function inspectRoutineSkill(name){
  const {path,index}=skillLocations.get(name)
  show(path,index)
}
el('routine-work').onclick=event=>{
  const row=event.target.closest('.routine-row')
  if(!row) return
  origin=row.dataset
  inspectRoutineSkill(row.dataset.exercise)
}
function demoLink(name){
  if(typeof exerciseDemos==='undefined') return ''
  const demo=exerciseDemos[name]
  if(!demo) return ''
  const [id,seconds]=demo
  const duration=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
  return `<a class="exercise-demo" href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" aria-label="Watch ${name} demo on YouTube, ${duration} (opens in a new tab)" title="Watch on YouTube in a new tab">
    <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 1 11 6 2 11Z" fill="currentColor"/></svg>Demo · ${duration}
    <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 9.5 9.5 2.5M3.5 2.5h6v6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
  </a>`
}
function show(branch,i,refresh=false) {
  const [name,level,desc]=routes[branch][i]
  const targets=prerequisites[name]
  const expanded=refresh && popup.querySelector('.exercise-history')?.open
  const suggestions=typeof targets==='string' ? `<p>${targets}</p>` :
    `<div class="comparisons"><div class="comparison-head"><span>Exercise</span><span title="All-time best">All-time best</span><span>Target</span></div>
    ${Object.entries(targets).map(([skill,target])=>skillLink(skill,target,true)).join('')}</div><p id="comparison-note"></p>`
  popup.style.setProperty('--color',branches[branch][2])
  el('details').innerHTML=`<small id="skill-state"></small>
  <h2 id="title">${name}</h2><div class="grade">${meter(level)} ${levels[level-1]}${demoLink(name)}</div><p>${desc}</p>
  ${origin.slot?'<div id="routine-substitute"></div>':''}
  <div id="exercise-record" aria-live="polite"></div>
  <h3>Suggested prerequisites</h3>
  ${suggestions}
  ${name==='Straight bar dip'?'<div class="next-skill">'+skillLink('Muscle-up','Next skill')+'</div>':''}
  ${variations[name] ? `<details><summary>Related variations</summary><p>${variations[name].join(' · ')}</p></details>` : ''}
  ${origin.slot?'':'<button type="button" id="train-skill">Use in routine →</button>'}
  <div class="skill-actions">
    <span id="achievement-source"></span>
    <label><input type="checkbox" id="star">Milestone</label>
    <label><input type="checkbox" id="toggle">Achieved</label>
  </div>`
  updateChecks(branch,i)
  if(typeof fillHistory==='function') fillHistory(name,expanded)
  else el('exercise-record').textContent='Restart the local server to enable Hevy history.'
  popup.querySelectorAll('[data-parent]').forEach(link=>link.onclick=()=>show(link.dataset.path || branch,+link.dataset.parent))
  if(origin.slot) routineBuilder.popupActions(el('routine-substitute'),origin.slot,name,inspectRoutineSkill)
  else el('train-skill').onclick=()=>{
    const label=routineBuilder.train(name)
    popup.close()
    selectView(builderMode)
    const pick=el('routine-work').querySelector('[data-slot="'+label+'"]')
    pick.scrollIntoView({block:'nearest'})
    pick.focus({preventScroll:true})
  }
  el('toggle').onchange=()=>toggleSkill(branch,i)
  el('star').onchange=e=>{
    if(e.target.checked) stars.add(name)
    else stars.delete(name)
    try{localStorage.setItem(milestoneKey,JSON.stringify([...stars]))}catch{storageWarning()}
    refreshProgress()
  }
  presentSkill(branch,i,refresh)
  el('close').focus()
}
el('nodes').onclick=e=>{
  const node=e.target.closest('button')
  if(!node || (dragged && e.detail)) return
  origin=node.dataset
  show(origin.branch,+origin.index)
}
el('nodes').onfocusin=e=>{
  if(returnView || !e.target.matches(':focus-visible')) return
  const r=e.target.getBoundingClientRect()
  if(r.left<10 || r.right>innerWidth-10 || r.top<70 || r.bottom>innerHeight-120){
    x=-e.target.offsetLeft*scale; y=-e.target.offsetTop*scale
    move()
  }
}
el('close').onclick=()=>popup.close()
popup.onclick=e=>{if(e.target===popup) popup.close()}
popup.onclose=()=>{
  // A queued close event can arrive after a different node has already opened.
  if(popup.open) return
  if(typeof fillHistory==='function'){
    historyRequest?.abort()
    shownSkill=null
  }
  el('details').replaceChildren()
  leaveSkill()
}
function expandLegend(open) {
  el('legend').hidden=!open
  el('layers').setAttribute('aria-expanded',String(open))
}
expandLegend(readPreference('legend')!=='closed')
el('layers').onclick=()=>{
  const open=el('legend').hidden
  expandLegend(open)
  savePreference('legend',open?'open':'closed')
}
const find = el('find')
view.onchange=()=>{
  const previous=captureTree()
  for(const option of viewMenu.querySelectorAll('button')){
    const active=option.value===view.value
    option.setAttribute('aria-pressed',String(active))
    if(active){
      view.innerHTML=option.innerHTML
      view.setAttribute('aria-label','View mode, '+option.textContent)
    }
  }
  treeDetail.hidden=!radial()
  map.hidden=isChart() || building()
  document.querySelector('nav').hidden=map.hidden
  el('builder').hidden=!building()
  if(building()){
    el('builder').scrollTop=0
    el('nodes').replaceChildren()
  }
  el('chart').hidden=!isChart()
  positions=!radial() && !map.hidden ? categoryLayout(view.value) : null
  if(isChart()) { columns.scrollTo(0,0); el("nodes").replaceChildren() }
  else { chartResize.disconnect(); columns.replaceChildren() }
  find.value=''
  find.setCustomValidity('')
  updateChoices()
  draw()
  if(!map.hidden) home()
  arrive(previous)
}
function locate() {
  stopFlight()
  finishArrival()
  const query=find.value.trim().toLowerCase()
  if(!query) return
  const nodes=Array.from(isChart()?columns.querySelectorAll('.skill-row button'):map.querySelectorAll('.node'))
  const name=n=>n.querySelector('em').textContent.toLowerCase()
  const match=nodes.find(n=>name(n)===query)||nodes.find(n=>name(n).includes(query))
    || nodes.find(n=>variations[n.querySelector('em').textContent]?.some(v=>v.toLowerCase().includes(query)))
  if(!match) {
    find.setCustomValidity('No matching exercise')
    find.reportValidity()
    return
  }
  if(isChart()){
    match.scrollIntoView({block:'center',inline:'center'})
    match.focus({preventScroll:true})
    if(!name(match).includes(query)) match.click()
    return
  }
  scale=match.querySelector("em").textContent==="Muscle-up" ? clampZoom(Math.min(.89,(map.clientWidth-16)/690)) : 1.1
  x=-match.offsetLeft*scale
  y=-match.offsetTop*scale
  move()
  match.focus({preventScroll:true})
  if(!name(match).includes(query)) match.click()
}
let choices
function updateChoices(){
  choices=Object.entries(routes).flatMap(([b,skills])=>skills.filter((_,i)=>isVisible(b,i))).flatMap(([name])=>[name,...(variations[name]||[])])
  el('choices').innerHTML=choices.map(name=>`<option value="${name}"></option>`).join('')
}
find.oninput=()=>{find.setCustomValidity('')}
find.onchange=()=>{if(choices.includes(find.value)) locate()}
find.onkeydown=e=>{if(e.key==='Enter') {e.preventDefault(); locate()}}
initAuto()
const lastView=readPreference('view')
view.value=[chartMode,builderMode,...Object.keys(routes)].includes(lastView)?lastView:''
view.onchange()

function closeReset(){
  el('reset-confirm').hidden=true
  el('reset-progress').hidden=autoPrefs.enabled
}
el('settings').addEventListener('beforetoggle',event=>{
  if(event.newState==='closed'){
    el('auto-thresholds').open=false
    closeReset()
    el('reset-message').textContent=''
  }
})
el('reset-progress').onclick=()=>{
  if(autoPrefs.enabled) return
  el('reset-message').textContent=''
  el('reset-progress').hidden=true
  el('reset-scope').textContent='Clear manual achievements and restore default stars on this device.'+
    (autoPrefs.excluded.length?' Your manual exclusions will also be cleared.':'')+' Hevy data and settings stay unchanged.'
  el('reset-confirm').hidden=false
  el('reset-cancel').focus()
}
el('reset-cancel').onclick=()=>{
  closeReset()
  el('reset-progress').focus()
}
el('reset-apply').onclick=()=>{
  if(autoPrefs.enabled || el('reset-confirm').hidden) return
  try{
    for(const branch of Object.keys(routes)) localStorage.removeItem(progressKey(branch))
    localStorage.removeItem(milestoneKey)
    el('reset-message').textContent='Local progress reset.'
  }catch{
    storageWarning()
    el('reset-message').textContent='Reset in this tab only. Browser storage is unavailable.'
  }
  sessions.clear()
  routineBuilder.resetAchievements()
  stars.clear()
  for(const name of landmarkSkills) stars.add(name)
  autoPrefs.excluded=[]
  saveAuto()
  updateAutoMarks(true)
  closeReset()
  el('reset-progress').focus()
}
