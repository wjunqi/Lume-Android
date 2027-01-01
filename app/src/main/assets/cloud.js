'use strict'
// Reserve a single transient slot outside the local queue. Cloud metadata never
// becomes a fake local track, and only user-selected LRC text is saved.
const cloudId=-2
let cloudStatus={enabled:false},cloudReady=false,openWhenConnected=false,cloudCover=''
function cloudCommand(action,value=''){
  nativePlayer?.cloud?.(action,String(value))
}
function cloudQueueSheet(items,active,selectable){
  let html='<h2>网易云播放队列</h2>'
  if(!items.length)html+='<p>网易云 App 没有共享队列。你仍可以在播放页切换上一首和下一首。</p>'
  else{
    if(items.length===200)html+='<p>最多显示队列中的前 200 首。</p>'
    if(!selectable)html+='<p>网易云 App 只允许查看此队列。</p>'
    html+=items.map((item,i)=>'<button class="cloudItem" data-act="cloudJump" data-value="'+escapeText(item.id)+'" aria-current="'+(active===item.id)+'" '+(selectable?'':'disabled')+'><small>'+(i+1)+'</small><span class="names"><b>'+escapeText(item.title)+'</b><small>'+escapeText(item.artist)+'</small></span></button>').join('')
  }
  return html+'<button class="option" data-act="official">'+icon('cloud')+'在网易云 App 中查看</button>'
}
window.lumeQueue=result=>{
  const d=devices[0]
  if(d?.dialog==='cloudQueue')d.$('.sheetBody').innerHTML=cloudQueueSheet(result.items,result.active,result.selectable)
}
function cloudLabel(){
  if(!cloudStatus.enabled)return '连接官方 App 的当前播放'
  if(!cloudStatus.granted)return '需要允许通知使用权'
  if(cloudStatus.track)return '已连接 · '+cloudStatus.track.title
  return cloudStatus.installed?'等待网易云音乐开始播放':'请先安装网易云音乐'
}
function cloudSheet(d){
  const {enabled,track,granted,installed}=cloudStatus
  const option=(act,label,ic,value='')=>'<button class="option" data-act="'+act+'" data-value="'+value+'">'+icon(ic)+label+'</button>'
  let body='<h2>网易云音乐</h2><p class="linkStatus">'+escapeText(cloudLabel())+'</p>'
  if(!track){
    body+='<p>在网易云 App 登录、查看每日推荐或歌单，播放一首歌后回到 Lume。联动支持封面、进度、暂停和切歌，具体取决于官方 App 提供的信息。</p>'
    body+='<p>联动需要系统的通知使用权。Lume 仅使用网易云的媒体会话，不读取通知正文或账号密码。可随时在系统设置中撤销。</p>'
  }else body+='<p>音频由网易云 App 播放。可为当前歌曲导入自己的 LRC 歌词，切歌后自动按歌名、歌手与专辑匹配。</p>'
  if(!enabled||!granted)body+='<button class="primary" data-act="link">'+(granted?'连接当前播放':'授权并连接')+'</button>'
  else if(track&&d.scene==='base')body+='<button class="primary" data-act="nowCloud">进入播放页</button>'
  else if(!track)body+='<button class="primary" data-act="official">'+(installed?'打开网易云音乐':'访问网易云官网')+'</button>'
  body+='<div class="cloudActions">'
  if(track){
    body+=option('importLrc','导入 LRC 歌词','lyrics',cloudId)
    body+=option('focus','横屏播放','expand')
  }
  if(track||!enabled||!granted)body+=option('official',installed?'打开网易云音乐':'访问网易云官网','cloud')
  if(enabled)body+=option('unlink','断开联动，返回本地音乐','close')
  if(granted)body+=option('permissions','管理通知使用权','right')
  return body+'</div>'
}
function cloudAction(d,act){
  if(act==='cloudSearch'){
    const q=d.$('.field input').value.trim()
    if(q)cloudCommand('search',q)
    return
  }
  if(act==='nowCloud'){d.close();d.setScene('cover');return}
  if(act==='unlink'){d.close();disconnectCloud(d);d.notice('已断开网易云联动');return}
  if(act==='link'||act==='official')openWhenConnected=true
  cloudCommand(act)
}
function leaveStream(d){
  if(d.track!==cloudId)return
  if(d.dialog==='cloudQueue')d.close()
  d.track=d.savedLocal.id
  d.position=d.savedLocal.position
  d.running=false
  d.scrubbing=false
  d.$('.scrub input').disabled=false
  d.savedLocal=null
  delete songs[cloudId]
  cloudCover=''
  palettes.delete(cloudId)
  d.el.style.removeProperty('--stream-art')
  d.refresh()
}
function disconnectCloud(d){
  openWhenConnected=false
  cloudStatus={...cloudStatus,enabled:false,track:null}
  leaveStream(d)
  cloudCommand('unlink')
  d.$('.profile small').textContent=cloudLabel()
}
function cloudClock(d,now){
  const r=cloudStatus.track
  if(!r||d.scrubbing)return
  const next=(r.ms+(now-r.received)*r.speed)/1000
  d.position=Math.max(0,r.duration?Math.min(next,r.duration/1000):next)
  d.syncTime()
}
function cloudImage(d,path){
  if(path===cloudCover)return
  cloudCover=path
  palettes.delete(cloudId)
  d.el.style.removeProperty('--stream-art')
  if(!path){d.wash();return}
  const img=new Image()
  img.onload=()=>{
    if(cloudCover!==path||d.track!==cloudId)return
    d.el.style.setProperty('--stream-art','url("'+path+'")')
    palette(cloudId,img);d.wash()
  }
  img.src=path
}
function startCloud(){
  cloudReady=true
  if(cloudStatus.track||cloudStatus.enabled)receiveCloud(cloudStatus)
}
function receiveCloud(status){
  const old=cloudStatus.track
  cloudStatus=status
  if(!cloudReady)return
  const d=devices[0],r=status.track
  d.$('.profile small').textContent=cloudLabel()
  if(!r||!status.enabled||!status.granted){
    leaveStream(d)
  }else{
    r.received=performance.now()
    const changed=d.track!==cloudId||old?.key!==r.key||old?.duration!==r.duration
    if(d.track!==cloudId){
      d.savedLocal={id:d.track,position:d.position}
      if(local&&d.running)sendCommand(d,'pause')
      if(d.dialog&&d.dialog!=='cloud')d.close()
    }
    d.track=cloudId
    if(changed){
      if(d.dialog==='cloudQueue')cloudCommand('queue')
      d.$('.streamIntro h1').textContent=r.title
      d.scrubbing=false
      songs[cloudId]=toSong(r,cloudId)
      d.position=r.ms/1000;d.running=r.playing
      if(old?.key!==r.key){cloudCover='';d.el.style.removeProperty('--stream-art');palettes.delete(cloudId)}
      d.refresh()
    }else if(d.running!==r.playing){d.running=r.playing;d.transport()}
    const slider=d.$('.scrub input')
    slider.disabled=!r.seekable
    if(!r.duration)d.$('.time span:last-child').textContent='–:––'
    cloudImage(d,/^\/cloud\/\d+$/.test(r.cover)?r.cover:'')
    cloudClock(d,r.received)
    if(openWhenConnected&&d.dialog==='cloud'){d.close();if(d.scene==='base')d.setScene('cover')}
    openWhenConnected=false
  }
  if(d.dialog==='cloud'&&(!r||old?.key!==r.key))d.show('cloud')
}
window.lumeCloud=receiveCloud
