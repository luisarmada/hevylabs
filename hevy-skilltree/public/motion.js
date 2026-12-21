// All motion is presentation-only. The final map stays usable without animation.
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
const easing='cubic-bezier(.2,.78,.25,1)'
let flight=null, returnView=null, selected=null
let arriving=[]
function finishArrival(){
  for(const animation of arriving) animation.cancel()
  arriving=[]
}
// Only animate the world transform. The canvas grid and controls stay still.
function stopFlight(){
  if(!flight) return
  // Capture the displayed position only if input interrupts the transition.
  const world=el('world')
  const matrix=new DOMMatrixReadOnly(getComputedStyle(world).transform)
  x=matrix.e
  y=matrix.f
  scale=matrix.a
  flight.cancel()
  flight=null
  move()
}
function cameraTo(tx,ty,targetScale,ms){
  const world=el('world')
  const from=flight ? getComputedStyle(world).transform : world.style.transform
  flight?.cancel()
  flight=null
  x=tx
  y=ty
  scale=targetScale
  const to=`translate(${x}px,${y}px) scale(${scale})`
  world.style.transform=to
  const syncZoom=()=>{el('zoom').textContent=Math.round(scale*100)+'%'}
  if(!ms || reducedMotion.matches || from===to){
    syncZoom()
    return
  }
  const anim=world.animate([{transform:from},{transform:to}],{
    duration:ms,easing:'cubic-bezier(.25,.1,.25,1)'
  })
  flight=anim
  anim.onfinish=()=>{
    if(flight!==anim) return
    flight=null
    syncZoom()
  }
}
function frameSkill(animate=true){
  if(!selected) return
  const narrow=innerWidth<730
  const height=map.clientHeight
  const targetScale=Math.min(narrow ? 1.2 : Math.min(1.85,innerWidth/840+0.54),Math.max(returnView.scale,narrow ? 1.06 : 1.36))
  const left=narrow ? 0 : -Math.min(202,innerWidth*.24)
  const top=narrow ? Math.min(138,height*.21)-height/2 : -22
  cameraTo(left-selected.offsetLeft*targetScale,top-selected.offsetTop*targetScale,targetScale,animate?320:0)
}
function presentSkill(branch,i,refresh){
  const opening=!popup.open
  const onMap=!isChart() && !building()
  if(onMap){
    finishArrival()
    if(opening){
      stopFlight()
      returnView={x,y,scale}
    }
    selected?.classList.remove('selected')
    map.querySelector('.preview')?.remove()
    selected=map.querySelector(`[data-branch="${branch}"][data-index="${i}"]`)
    // A linked milestone may be outside the current single-category view.
    if(!selected){
      selected=document.createElement('button')
      selected.className='node preview'
      selected.tabIndex=-1
      selected.style.setProperty('--color',branches[branch][2])
      const [title,level]=routes[branch][i]
      selected.innerHTML=`<span class="image-slot" data-exercise="${title}" aria-hidden="true"></span><span class="caption"><em>${title}</em><span class="difficulty">${levels[level-1]}</span></span>`
      selected.classList.add(skillStatus(progress(branch),i,branch))
      const source=map.querySelector(`[data-index="${origin.index}"]`)
      selected.style.left=source.style.left
      selected.style.top=source.style.top
      paintImages(selected)
      el('nodes').append(selected)
    }
    selected.classList.add('selected')
    map.classList.add('inspecting')
    popup.classList.add('anchored')
    if(!refresh) frameSkill()
  }
  if(opening) popup.showModal()
  if(!refresh){
    popup.scrollTop=0
    if(!reducedMotion.matches){
      popup.getAnimations().forEach(a=>a.cancel())
      const from=!onMap?'scale(.97)':innerWidth<730?'translateY(18px)':'translateX(-16px) scale(.97)'
      popup.animate([{opacity:0,transform:from},{opacity:1,transform:'none'}],
        {duration:175,delay:opening&&onMap?105:0,easing,fill:'backwards'})
    }
  }
}
function leaveSkill(){
  if(popup.open) return
  popup.getAnimations().forEach(a=>a.cancel())
  popup.classList.remove('anchored')
  map.classList.remove('inspecting')
  selected?.classList.remove('selected')
  map.querySelector('.preview')?.remove()
  selected=null
  if(origin.slot){
    el('routine-work').querySelector('[data-slot="'+origin.slot+'"]')?.focus({preventScroll:true})
    return
  }
  const source=(isChart()?columns:map).querySelector(`[data-branch="${origin.branch}"][data-index="${origin.index}"]`)
  source?.focus({preventScroll:true})
  if(returnView){
    cameraTo(returnView.x,returnView.y,returnView.scale,275)
    returnView=null
  }
}
window.addEventListener('resize',()=>frameSkill(false))

// Match shared exercises in screen space, including changes in pan and zoom.
let firstView=true
function captureTree(){
  finishArrival()
  stopFlight()
  const rects=new Map()
  for(const node of el('nodes').children){
    rects.set(node.querySelector('em').textContent,node.getBoundingClientRect())
  }
  return rects
}
function arrive(previous){
  const intro=firstView
  firstView=false
  if(reducedMotion.matches) return
  const play=(element,frames,duration,delay=0)=>{
    arriving.push(element.animate(frames,{duration,delay,easing,fill:'backwards'}))
  }
  if(isChart() || building()){
    play(building()?el('builder'):columns,[{opacity:0,translate:'0 10px'},{opacity:1,translate:'0 0'}],180)
    return
  }
  if(radial()) play(el('hub'),[{opacity:0,scale:.6},{opacity:1,scale:1}],220)
  play(el('edges'),[{opacity:0},{opacity:1}],220,105)
  const visible=Array.from(el('nodes').children).map(n=>[n,n.getBoundingClientRect()])
  for(const [node,r] of visible){
    if(r.right<0||r.left>innerWidth||r.top>innerHeight||r.bottom<0) continue
    const prev=previous.get(node.querySelector('em').textContent)
    const dx=prev ? prev.left-r.left : innerWidth/2-r.left-r.width/2
    const dy=prev ? prev.top-r.top : innerHeight/2-r.top-r.height/2
    const dist=Math.hypot(dx,dy)
    const fraction=Math.min(1,(intro?94:prev?420:75)/Math.max(1,dist))
    const from=`translate(-50%,-50%) translate(${dx*fraction/scale}px,${dy*fraction/scale}px) scale(${prev ? .85 : .66})`
    play(node,[{opacity:prev ? .5 : 0,transform:from},{opacity:1,transform:'translate(-50%,-50%)'}],
      intro?285:255,Math.min(90,Math.abs(r.y-innerHeight/2)*.2))
  }
}
