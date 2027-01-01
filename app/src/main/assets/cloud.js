'use strict'
// Reserve a single transient slot outside the local queue. Cloud metadata never
// becomes a fake local track, and only user-selected LRC text is saved.
const cloudId=-2
let cloudStatus={enabled:false},cloudReady=false,openWhenConnected=false,cloudCover=''
function cloudCommand(action,value=''){
  nativePlayer?.cloud?.(action,String(value))
}
function cloudQueueSheet(items,active,selectable){
  let html='<div class="planHeading">网易云队列</div>'
  if(!items.length)html+='<p class="planHelp">网易云暂未共享后续歌曲。</p>'
  else{
    if(items.length===200)html+='<p>最多显示队列中的前 200 首。</p>'
    if(!selectable)html+='<p>网易云 App 只允许查看此队列。</p>'
    html+=items.map((item,i)=>'<button class="cloudItem" data-act="cloudJump" data-value="'+escapeText(item.id)+'" aria-current="'+(active===item.id)+'" '+(selectable?'':'disabled')+'><small>'+(i+1)+'</small><span class="names"><b>'+escapeText(item.title)+'</b><small>'+escapeText(item.artist)+'</small></span></button>').join('')
  }
  return html+'<button class="option" data-act="official">'+icon('cloud')+'在网易云 App 中查看</button>'
}
window.lumeQueue=result=>{
  const d=devices[0]
  remoteQueue=result
  if(d)updateQueue(d)
}
function connectionNote(){
  const status={trying:'正在连接媒体服务',unavailable:'未发现可用媒体服务',denied:'媒体服务未接受连接',disconnected:'媒体服务已断开',timeout:'媒体服务连接超时',connected:'媒体服务已连接'}
  if(cloudStatus.route==='direct')return '已直连网易云媒体服务'
  return (status[cloudStatus.service]||'等待连接')+(cloudStatus.route==='notification'?' · 使用通知联动':'')
}
function cloudLabel(){
  if(!cloudStatus.enabled)return '连接官方 App 的当前播放'
  if(cloudStatus.track)return cloudStatus.route==='direct'?'媒体服务已连接':'通知联动已连接'
  if(!cloudStatus.granted&&cloudStatus.service!=='connected')return connectionNote()
  return cloudStatus.installed?'等待网易云音乐开始播放':'请先安装网易云音乐'
}
function cloudSheet(d){
  const {enabled,track,granted,installed}=cloudStatus
  const option=(act,label,ic,value='')=>'<button class="option" data-act="'+act+'" data-value="'+value+'">'+icon(ic)+label+'</button>'
  let body='<h2>网易云音乐</h2><p class="linkStatus">'+escapeText(cloudLabel())+'</p>'
  if(track)body+='<p>'+escapeText(track.title)+' · '+escapeText(track.artist)+'</p>'
  if(enabled&&track)body+='<p>'+connectionNote()+'。'+(track.shared?'本曲已共享歌词。':'本曲未共享歌词，可开启自动匹配。')+'</p>'
  if(!track)body+='<p>先在网易云 App 登录并播放一首歌。Lume 优先连接它公开的媒体服务。如果服务不可用，可选择通知联动。</p>'
  if(!enabled)body+='<button class="primary" data-act="link">连接网易云媒体服务</button>'
  else if(track&&d.scene==='base')body+='<button class="primary" data-act="nowCloud">进入播放页</button>'
  else if(!track)body+='<button class="primary" data-act="official">打开网易云音乐</button>'
  body+='<div class="cloudActions">'
  if(track){
    body+=option('words','歌词设置','lyrics')
    body+=option('focus','横屏播放','expand')
  }
  if(track||!enabled)body+=option('official','打开网易云音乐','cloud')
  if(enabled&&cloudStatus.route!=='direct'&&cloudStatus.service!=='trying')body+=option('link','重新尝试直连','cloud')
  if(enabled&&!granted&&!track&&cloudStatus.service!=='trying')body+='<p>通知使用权允许访问系统媒体会话，Lume 不处理通知正文。</p>'+option('permissions','开启通知联动','right')
  if(enabled)body+=option('unlink','断开联动，返回本地音乐','close')
  if(granted)body+=option('permissions','管理通知使用权','right')
  return body+'</div>'
}
function cloudAction(d,act){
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
  remoteQueue=null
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
  const previous=cloudStatus
  cloudStatus=status
  if(!cloudReady)return
  const d=devices[0],r=status.track
  d.$('.profile small').textContent=cloudLabel()
  if(status.service!=='connected'&&serviceDaily.length){serviceDaily=[];renderDaily()}
  if(!r||!status.enabled||(!status.granted&&status.route!=='direct')){
    leaveStream(d)
  }else{
    r.received=performance.now()
    if(requestedSong&&sameSong(r,requestedSong))clearChoice(d)
    const changed=d.track!==cloudId||old?.key!==r.key||old?.duration!==r.duration||old?.shared!==r.shared
    trackPlay(r)
    if(d.track!==cloudId){
      d.savedLocal={id:d.track,position:d.position}
      if(local&&d.running)sendCommand(d,'pause')
      if(d.dialog&&!['cloud','cloudQueue','words'].includes(d.dialog))d.close()
    }
    d.track=cloudId
    if(changed){
      trackChanged(r)
      updateQueue(d)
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
  if(d.dialog==='cloud'&&(!r||old?.key!==r.key||previous.route!==status.route||previous.service!==status.service))d.show('cloud')
}
window.lumeCloud=receiveCloud
