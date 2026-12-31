// Only the text silhouettes transmit blurred light. The spaces between
// the letters and their counters remain unpainted.
const frostCache=new Map()
function frostText(el,words){
 el.textContent=words
 el.classList.remove('matte')
 if(!(CSS.supports('mask-image','linear-gradient(white,white)')||CSS.supports('-webkit-mask-image','linear-gradient(white,white)')))return
 let images=frostCache.get(words)
 if(!images){
   const c=document.createElement('canvas')
   const x=c.getContext('2d')
   if(!x)return
   const font='875 112px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif'
   x.font=font;x.letterSpacing='2px'
   const m=x.measureText(words)
   c.width=Math.ceil(m.width)+6;c.height=140
   const baseline=Math.round((c.height+m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2)
   x.font=font;x.letterSpacing='2px';x.lineJoin='round';x.fillStyle='white';x.strokeStyle='white'
   x.fillText(words,3,baseline)
   x.lineWidth=2;x.strokeText(words,3,baseline)
   const mask=c.toDataURL()
   const copy=document.createElement('canvas')
   copy.width=c.width;copy.height=c.height
   const inner=copy.getContext('2d')
   inner.drawImage(c,0,0)
   inner.globalCompositeOperation='destination-in'
   for(const [dx,dy] of [[0,2],[0,-2],[2,0],[-2,0],[1,1],[-1,-1]]){
      inner.drawImage(c,dx,dy)
   }
   x.globalCompositeOperation='destination-out'
   x.drawImage(copy,0,0)
   const edge=document.createElement('canvas')
   edge.width=c.width;edge.height=c.height
   const edgeCtx=edge.getContext('2d')
   edgeCtx.drawImage(c,0,0)
   x.globalCompositeOperation='source-over'
   x.filter='blur(2.25px)';x.globalAlpha=.68
   x.drawImage(edge,0,0)
   images=[mask,c.toDataURL()]
   frostCache.set(words,images)
   if(frostCache.size>18)frostCache.delete(frostCache.keys().next().value)
 }
 el.style.setProperty('--letters','url("'+images[0]+'")')
 el.style.setProperty('--contour','url("'+images[1]+'")')
 el.classList.add('matte')
}
