'use strict'
const reducePreference=window.matchMedia('(prefers-reduced-motion: reduce)')
function reducedMotion(){
  return reducePreference.matches||document.documentElement.classList.contains('still')
}
function applyMotionSetting(){
  const off=reducePreference.matches||window.LumeNative?.animations?.()===false
  document.documentElement.classList.toggle('still',off)
}
applyMotionSetting()
document.addEventListener('visibilitychange',()=>{if(!document.hidden)applyMotionSetting()})
reducePreference.addEventListener?.('change',applyMotionSetting)

// Original scalloped disc, cut as a single closed outline to keep the hero lightweight.
function discMark(){
  let edge=''
  for(let i=0;i<240;i++){
    const angle=i*Math.PI/120,r=70+4*Math.cos(12*angle)
    edge+=(i?' L':'M')+(98+r*Math.cos(angle)).toFixed(2)+' '+(90+r*Math.sin(angle)).toFixed(2)
  }
  return '<svg viewBox="0 0 180 178" fill="none" aria-hidden="true">'+
    '<g class="discMark"><path fill="#28725d" d="'+edge+'Z"/>'+
    '<g stroke="#7cc8ac" stroke-width="1.45"><circle cx="98" cy="90" r="55"/><circle cx="98" cy="90" r="49"/><circle cx="98" cy="90" r="43"/></g>'+
    '<path d="M44 69A58 58 0 0 1 93 32M152 111A58 58 0 0 1 103 148" stroke="#c2f1de" stroke-width="3" stroke-linecap="round"/>'+
    '<circle cx="98" cy="90" r="31" fill="#ffdda1"/><circle cx="98" cy="90" r="9" fill="#355846"/></g>'+
    '<path d="M33 12Q34 33 54 34Q34 35 33 56Q31 35 11 34Q31 33 33 12" fill="#fff"/>'+
    '<path d="M159 126Q161 141 175 143Q161 145 159 160Q157 145 143 143Q157 141 159 126" fill="#fff"/>'+
    '<path d="M8 127Q8 123 12 123Q16 123 16 127V143Q16 147 12 147Q8 147 8 143ZM22 117Q22 113 26 113Q30 113 30 117V153Q30 157 26 157Q22 157 22 153ZM36 128Q36 124 40 124Q44 124 44 128V143Q44 147 40 147Q36 147 36 143Z" fill="#315748"/></svg>'
}
function materialInit(d){
  d.el.dataset.destination='home'
  d.$('.ice').innerHTML=discMark()
  d.el.addEventListener('pointerdown',e=>{
    if(reducedMotion()||!e.isPrimary)return
    const b=e.target.closest('button')
    if(!b||b.disabled||b.closest('.stanza,.lyricBox,.transcript,.panorama,.tiles')||b.matches('.album,.pick,.linePreview'))return
    const rect=b.getBoundingClientRect()
    const mask=document.createElement('i'),dot=document.createElement('i')
    mask.className='inkMask';mask.setAttribute('aria-hidden','true')
    const diam=2*Math.hypot(rect.width,rect.height)
    dot.style.cssText='width:'+diam+'px;height:'+diam+'px;left:'+(e.clientX-rect.left)+'px;top:'+(e.clientY-rect.top)+'px'
    mask.append(dot);b.append(mask)
    setTimeout(()=>mask.remove(),480)
  },{passive:true})
  const remeasure=()=>{
    d.measured=null
    if(d.scene==='lyrics'||d.scene==='focus')d.syncLine(true)
  }
  document.fonts?.ready.then(remeasure)
  document.fonts?.addEventListener?.('loadingdone',remeasure)
}

// Each family uses the same lightness hierarchy so artwork never sets text colors directly.
const albumTones=[
  [355,'#fff8f8','#faeaef','#f7dae4','#923c5b','#391b28'],
  [18,'#fff9f6','#ffede4','#ffdcc6','#954522','#3c2218'],
  [44,'#fffbf2','#fbefd9','#f8dfa8','#80550e','#352910'],
  [97,'#fafcf3','#edf3df','#dae9be','#4c692e','#1e3016'],
  [150,'#f5fcf7','#e3f4ec','#c6ecd9','#226748','#102e22'],
  [180,'#f3fbfa','#dff2f0','#bfebe7','#006762','#0e302e'],
  [212,'#f7faff','#e7effc','#cfe3ff','#205999','#142e50'],
  [242,'#f9f9ff','#ebedff','#dce1ff','#464fa0','#1f2450'],
  [279,'#fcf8ff','#f2ebfb','#e8dafa','#6a459c','#301e47'],
  [318,'#fff7fe','#f9eaf5','#f4d7ed','#8c4378','#38172f']
]
function albumScheme(samples){
  let x=0,y=0
  for(const s of samples){
    const rgb=s.match(/^rgb\((\d+),(\d+),(\d+)\)$/)
    if(!rgb)continue
    const [,r,g,b]=rgb.map(Number)
    x+=2*r-g-b;y+=Math.sqrt(3)*(g-b)
  }
  const hue=Math.hypot(x,y)<90?212:(Math.atan2(y,x)*180/Math.PI+360)%360
  const dist=a=>Math.min(Math.abs(hue-a[0]),360-Math.abs(hue-a[0]))
  return albumTones.reduce((a,b)=>dist(b)<dist(a)?b:a)
}
function applyAlbumColors(el,colors){
  const selected=albumScheme(colors)
  ;['paper','layer','tint','tone','deep'].forEach((key,i)=>el.style.setProperty('--'+key,selected[i+1]))
}
function materialPage(d,from,to){
  if(reducedMotion())return
  const tabs=['home','search','library']
  const el=d.$('[data-tab='+to+']')
  if(typeof el.animate!=='function')return
  d.pageAnimation?.cancel()
  d.pageAnimation=el.animate([
    {opacity:.4,transform:'translateX('+(tabs.indexOf(to)>tabs.indexOf(from)?18:-18)+'px)'},
    {opacity:1,transform:'translateX(0)'}
  ],{duration:285,easing:'cubic-bezier(.2,0,0,1)'})
}
function dismissSheet(d){
  const shade=d.$('.shade')
  clearTimeout(d.sheetTimer)
  const hide=()=>{shade.hidden=true;shade.classList.remove('exiting');d.$('.sheetBody').innerHTML=''}
  if(shade.hidden||reducedMotion()){hide();return}
  shade.classList.add('exiting')
  d.sheetTimer=setTimeout(hide,175)
}
