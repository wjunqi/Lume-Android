'use strict'
// Android reports display orientation independently of the keyboard-resized WebView.
let viewport=null, pendingTurn=null, turnTimer=0, viewportFrame=0
function horizontal(){
  return viewport ? viewport.landscape : innerWidth>innerHeight
}
function applyViewport(){
  viewportFrame=0
  const d=devices[0]
  if(!nativePlayer||!d)return
  const landscape=horizontal()
  if(landscape&&innerWidth<=innerHeight)return
  if(!landscape&&innerWidth>innerHeight&&wide)return
  if(pendingTurn!==null){
    if(pendingTurn!==landscape)return
    clearTimeout(turnTimer)
    pendingTurn=null
  }
  if(landscape){
    document.body.classList.remove('sideways')
    if(!d.dialog&&!wide&&(d.scene!=='base'||d.running||d.page==='home')){
      if(document.activeElement?.tagName==='INPUT')document.activeElement.blur()
      d.focus(true)
    }
  }else if(wide&&!document.body.classList.contains('sideways'))wide.leaveFocus(true)
}
function requestTurn(d,landscape){
  if(pendingTurn===landscape)return
  clearTimeout(turnTimer)
  pendingTurn=landscape
  nativePlayer.screen(landscape)
  if(horizontal()===landscape){
    pendingTurn=null
    if(landscape)d.focus(true)
    else d.leaveFocus(true)
    return
  }
  // Some multi-window hosts reject an orientation request. Only rotate in CSS
  // when the OS has not supplied a landscape viewport after the normal turn.
  turnTimer=setTimeout(()=>{
    pendingTurn=null
    if(landscape&&!wide){
      if(innerWidth<innerHeight)document.body.classList.add('sideways')
      d.focus(true)
    }else if(!landscape&&wide)d.leaveFocus(true)
  },650)
}
function cancelTurn(){
  clearTimeout(turnTimer)
  pendingTurn=null
  nativePlayer.screen(false)
}
function queueViewport(){
  if(!viewportFrame)viewportFrame=requestAnimationFrame(applyViewport)
}
window.lumeViewport=value=>{
  if(!value)return
  viewport=value
  for(const k of ['top','bottom','left','right']){
    const n=Math.max(0,Number(value[k])||0)
    document.documentElement.style.setProperty('--safe-'+k,n+'px')
  }
  queueViewport()
}
function startViewport(){
  if(!nativePlayer)return
  if(nativePlayer.viewport)window.lumeViewport(JSON.parse(nativePlayer.viewport()))
  queueViewport()
}

// Optional on-device diagnostic. rAF measures page frame spacing, not display hardware.
function toggleMeter(d){
  const meter=d.$('.meter')
  if(!meter.hidden){
    meter.hidden=true
    cancelAnimationFrame(d.measureFrame)
    return
  }
  meter.hidden=false
  meter.textContent='测量中 · 点此关闭'
  let start=0,last=0,frames=0,peak=0
  const step=now=>{
    if(!last||document.hidden||now-last>3000){start=now;last=now;frames=0;peak=0}
    else{
      peak=Math.max(peak,now-last)
      frames++
      if(now-start>=1000){
        meter.textContent=Math.round(frames*1000/(now-start))+' FPS · 最长 '+Math.round(peak)+' ms'
        start=now;frames=0;peak=0
      }
    }
    last=now
    d.measureFrame=requestAnimationFrame(step)
  }
  d.measureFrame=requestAnimationFrame(step)
}
