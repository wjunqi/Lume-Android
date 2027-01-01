'use strict'
const nativePlayer=window.LumeNative
const records=nativePlayer ? JSON.parse(nativePlayer.library()) : []
const local=records.length>0
const escapeText=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
function parseLrc(text){
  const offset=Number(text.match(/\[offset:\s*([+-]?\d+)\s*\]/i)?.[1]||0)/1000
  const rows=[]
  for(const line of text.split(/\r?\n/)){
    const marks=[...line.matchAll(/\[(\d{1,3}):(\d\d)(?:[.:](\d{1,3}))?\]/g)]
    if(!marks.length)continue
    const last=marks[marks.length-1]
    let words=line.slice(last.index+last[0].length).replace(/<\d+:\d+(?:\.\d+)?>/g,'').trim().slice(0,180)
    if(!words)continue
    for(const m of marks)rows.push([Math.max(0,+m[1]*60 + +m[2] + Number('0.'+(m[3]||0))-offset),words])
  }
  rows.sort((a,b)=>a[0]-b[0])
  return rows.slice(0,2500)
}
function toSong(row,id){
  const base={id,title:row.title,artist:row.artist,album:row.album,dur:Math.max(.001,row.duration/1000),cover:row.cover}
  let lrc=[]
  try{lrc=JSON.parse(localStorage.getItem(row.key?'cloud.lyric.'+row.key:'lyric.'+id)||'[]')}catch{}
  if(!lrc.length)return {...base,noLyrics:true,lines:[row.title,'轻点开启自动匹配',row.artist]}
  const lines=lrc.map(x=>x[1]),times=lrc.map(x=>x[0])
  while(lines.length<3)lines.push(' ')
  return {...base,lines,times,source:'单独指定的 LRC'}
}
function nowLine(song,pos){
  if(song.noLyrics)return 1
  if(song.plain)return song.cursor||0
  if(!song.times)return Math.min(song.lines.length-1,Math.floor(pos/song.dur*song.lines.length))
  let l=0,r=song.times.length
  while(l<r){let mid=(l+r)>>1;if(song.times[mid]<=pos)l=mid+1;else r=mid}
  return Math.max(0,l-1)
}
function daily(items){
  const order=items.slice()
  if(!local)return order
  const d=new Date()
  let seed=d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate()
  for(let i=order.length-1;i>0;i--){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const j=seed%(i+1)
    ;[order[i],order[j]]=[order[j],order[i]]
  }
  return order
}
function grouping(){
  const map=new Map([['全部歌曲',[]]])
  records.forEach((row,id)=>{
    map.get('全部歌曲').push(id)
    const name=row.album==='全部歌曲'?'本地专辑':row.album
    if(!map.has(name))map.set(name,[])
    map.get(name).push(id)
  })
  return [...map.entries()]
}
function restorePlayback(d){
  let saved
  try{saved=JSON.parse(nativePlayer.resumeState())}catch{return}
  if(!Number.isInteger(saved?.id)||!records[saved.id]||!Array.isArray(saved.queue))return
  const order=saved.queue.filter(i=>Number.isInteger(i)&&records[i])
  if(!order.includes(saved.id))return
  d.queue=order;d.track=saved.id
  d.slot=order[saved.slot]===d.track?saved.slot:order.indexOf(d.track)
  d.position=Math.min(songs[d.track].dur,Math.max(0,(Number(saved.ms)||0)/1000))
  d.isRandom=!!saved.random;d.repeat=[1,2].includes(saved.repeat)?saved.repeat:0
  d.nextUp=order.includes(saved.priority)?saved.priority:null
}
function sendCommand(d,act,extra={}){
  if(d.track===-2){
    if(act==='seek')cloudCommand('seek',extra.ms)
    return
  }
  if(!local)return
  let cmd={act,id:d.track,...extra}
  if(act==='play'||act==='options')Object.assign(cmd,{queue:d.queue,slot:d.queue[d.slot]===d.track?d.slot:d.queue.indexOf(d.track),random:d.isRandom,repeat:d.repeat,priority:d.nextUp??-1})
  nativePlayer.control(JSON.stringify(cmd))
  if(act!=='options')d.holdUntil=performance.now()+450
}
function setRecent(id){
  recent=[id,...recent.filter(i=>i!==id)].slice(0,100)
  if(local)try{localStorage.setItem('lume.recent',JSON.stringify(recent))}catch{}
}
function followAudio(d,now){
  if(d.track===-2||d.scrubbing||now<(d.holdUntil||0))return
  let state
  try{state=JSON.parse(nativePlayer.state())}catch{return}
  if(!Number.isInteger(state.id)||!songs[state.id]){
    if(d.running){d.running=false;d.transport()}
    return
  }
  const changed=d.track!==state.id
  if(Number.isInteger(state.slot)&&d.queue[state.slot]===state.id)d.slot=state.slot
  if(changed){
    d.track=state.id;setRecent(state.id)
    if(d.track===d.nextUp)d.nextUp=null
  }
  d.position=Math.min(songs[d.track].dur,Math.max(0,state.ms/1000))
  if(changed){
    d.running=state.playing;d.refresh()
  }else{
    if(d.running!==state.playing){d.running=state.playing;d.transport()}
    d.syncTime()
  }
}
function seekToLine(d,i){
  const song=songs[d.track]
  if(song.noLyrics){d.show('words');return}
  if(song.plain){song.cursor=i===song.cursor?(i+1)%song.lines.length:i;d.syncLine();return}
  if(d.track===-2&&!cloudStatus.track?.seekable){d.notice('网易云暂未提供进度跳转');return}
  if(song.times&&song.times[i]==null)return
  d.position=Math.min(song.dur,song.times?song.times[i]+.02:song.dur*i/song.lines.length+.02)
  d.lastTick=performance.now()
  d.syncTime()
  if(local||d.track===-2)sendCommand(d,'seek',{ms:Math.round(d.position*1000)})
}
window.addLyrics=(id,text,key=null)=>{
  const d=devices[0],rows=parseLrc(text)
  if(!rows.length){d.notice('没有找到带时间标记的 LRC 歌词');return}
  if(id===-2&&!key)return
  try{localStorage.setItem(key?'cloud.lyric.'+key:'lyric.'+id,JSON.stringify(rows))}catch{d.notice('本地存储空间不足');return}
  if(key&&key!==cloudStatus.track?.key){d.notice('已保存上一首歌的歌词');return}
  songs[id]=toSong(key?cloudStatus.track:records[id],id)
  if(id===d.track)d.refresh()
  d.notice('已同步 '+rows.length+' 行歌词')
}
window.lumeBack=()=>{
  const d=devices[0]
  if(!d||(!d.dialog&&d.scene==='base'&&d.page==='home'))return false
  d.back()
  return true
}
function updateCover(d){
  const i=d.track
  if(i<0||!local||!songs[i].cover||palettes.has(i))return
  const img=new Image()
  img.onload=()=>{
    palette(i,img)
    if(d.track===i)d.wash()
  }
  img.src='cover/'+i
}
function installTheme(){
  document.documentElement.style.setProperty('--artimg','url("art.png")')
  document.documentElement.style.setProperty('--heroimg','url("hero.png")')
  if(!local)return
  const css=document.createElement('style')
  css.textContent=records.map((r,i)=>r.cover?'.art.song'+i+'{background-image:url("cover/'+i+'");background-size:cover;background-position:center}':'').join('\n')
  document.head.append(css)
}
