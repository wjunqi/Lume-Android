'use strict'
let shelf=null,shelfDetail=null,shelfBusy=false,shelfMessage='',shelfGroup='created',shelfPage=100
let shelfForget=false,shelfOrder=[],shelfPosition=0
const libraryCache=new Map()
const localTitles=new Map()
records.forEach((row,i)=>{
  const name=norm(row.title)
  if(!localTitles.has(name))localTitles.set(name,[])
  localTitles.get(name).push(i)
})
function localMatch(item){
  if(!item||!item.duration||item.artist==='未知歌手')return -1
  const candidates=(localTitles.get(norm(item.title))||[]).filter(i=>sameSong(item,records[i]))
  if(candidates.length===1)return candidates[0]
  const exact=candidates.filter(i=>item.album&&norm(item.album)===norm(records[i].album))
  return exact.length===1?exact[0]:-1
}
function shelfCall(action,value=''){
  if(!nativePlayer?.shelf){devices[0]?.notice('请在新版 Lume 安卓应用中使用');return}
  nativePlayer.shelf(action,String(value))
}
function memberDaily(){
  if(shelf?.mode!=='member'||new Date(shelf.updated).toDateString()!==new Date().toDateString())return []
  return shelf.daily||[]
}
function startShelf(){
  renderShelf()
  if(nativePlayer?.shelf)shelfCall('restore')
}
function shelfClock(ts){
  const time=new Date(ts)
  return (time.getMonth()+1)+' 月 '+time.getDate()+' 日 '+String(time.getHours()).padStart(2,'0')+':'+String(time.getMinutes()).padStart(2,'0')
}
function shelfButton(cmd,label,cl=''){
  return '<button class="'+cl+'" data-act="'+cmd+'">'+label+'</button>'
}
function renderShelf(){
  const d=devices[0]
  if(!d)return
  const host=d.$('.shelf'),h=escapeText
  const note=shelfMessage?'<p class="shelfNote" role="status">'+h(shelfMessage)+'</p>':''
  d.$('[data-tab=library]').classList.toggle('showDetail',!!shelfDetail)
  if(!shelf){
    host.innerHTML='<div class="shelfCard"><div class="shelfIntro"><span class="shelfMark">'+icon('cloud')+'</span><div><b>网易云音乐库</b><small>红心歌曲 · 创建和收藏的歌单</small></div></div>'+
     shelfButton(shelfBusy?'sCancel':'sConnect',shelfBusy?'正在同步，点此取消':'网页登录或添加公开主页','sStart')+
     '<small>只读同步歌单，已匹配的本地音乐可直接播放。</small></div>'+note+
     (shelfMessage?shelfButton('sLogout','清除网页登录状态','sBack'):'')
    return
  }
  if(shelfDetail){
    const rows=shelfDetail.songs||[],ready=shelfOrder.filter(i=>i>=0).length
    const total=Math.max(rows.length,shelfDetail.count||0)
    const partial=total>rows.length&&rows.length
    let html=shelfButton('sBack',icon('back')+' 网易云音乐库','sBack')+
      '<h2>'+h(shelfDetail.name)+'</h2><p class="shelfNote">'+(shelfBusy?'正在读取曲目…':partial?'已返回 '+rows.length+' / '+total+' 首':total+' 首')+
      (rows.length?' · 本机匹配 '+ready+' 首':'')+'</p>'+note
    if(rows.length){
      html+='<div class="sTools">'+(ready?shelfButton('sPlay',icon('play')+'播放本机匹配','sStart'):'')+shelfButton('import',icon('plus')+'导入音乐','sImport')+'</div>'
      if(ready<rows.length)html+='<p class="shelfNote">标有「联动」的歌曲需要网易云官方 App 播放。</p>'
      html+=rows.slice(0,shelfPage).map((item,i)=>'<div class="resultSong"><button class="pick" data-act="sSong" data-value="'+i+'"><span class="num">'+(i+1)+'</span><span class="names"><b>'+h(item.title)+'</b><small>'+h(item.artist)+'</small></span><span class="sTag '+(shelfOrder[i]>=0?'matched':'')+'">'+(shelfOrder[i]>=0?'本机':'联动')+'</span></button></div>').join('')
      if(rows.length>shelfPage)html+=shelfButton('sMore','再看 '+Math.min(100,rows.length-shelfPage)+' 首','revealList')
    }else if(!shelfBusy)html+=shelfButton('sRetry',shelfMessage?'重试':'暂无曲目，重新读取','revealList')
    host.innerHTML=html
    return
  }
  const lists=shelf.lists||[],liked=lists.find(x=>x.group==='liked')
  const own=lists.filter(x=>x.group==='created'),saved=lists.filter(x=>x.group==='saved')
  const item=x=>'<button class="sList" data-act="sList" data-value="'+h(x.id)+'"><span class="sIcon">'+icon(x.group==='liked'?'heartfill':'album')+'</span><span class="names"><b>'+h(x.group==='liked'?'我喜欢的音乐':x.name)+'</b><small>'+x.count+' 首</small></span>'+icon('right')+'</button>'
  let html='<div class="shelfCard"><div class="shelfIntro"><span class="shelfMark">'+icon('cloud')+'</span><div><b>'+h(shelf.name)+'</b><small>'+(shelf.mode==='member'?'网易云账号':'公开浏览')+' · '+h(shelf.id)+'</small></div>'+
    shelfButton(shelfBusy?'sCancel':'sRefresh',shelfBusy?'取消':'刷新','sRefresh')+'</div><div class="sSync"><small>'+(shelfBusy?'正在同步…':'上次同步 · '+shelfClock(shelf.updated))+'</small>'+
    shelfButton('sForget',shelf.mode==='member'?'退出':'移除')+'</div></div>'+note
  if(shelfForget)html+='<div class="sConfirm">清除本机网页登录状态和歌单缓存？<div>'+shelfButton('sForget','取消')+shelfButton('sLogout','确认清除')+'</div></div>'
  if(shelf.partial)html+='<p class="shelfNote">服务仅返回部分歌单。</p>'
  if(liked)html+=item(liked)
  else if(shelf.mode!=='playlist')html+='<p class="shelfNote">'+(shelf.mode==='member'?'本次同步未返回红心歌单。':'公开主页可能隐藏红心或私密歌单。')+'</p>'
  if(shelf.mode==='playlist')html+=lists.map(item).join('')
  else {
    html+='<div class="sGroups">'+[['created','创建',own],['saved','收藏',saved]].map(([group,label,items])=>'<button data-act="sGroup" data-value="'+group+'" aria-pressed="'+(shelfGroup===group)+'">'+label+'的歌单 <small>'+items.length+'</small></button>').join('')+'</div>'
    const rows=shelfGroup==='created'?own:saved
    html+=rows.length?rows.slice(0,shelfPage).map(item).join(''):'<p class="shelfNote">暂无可见歌单</p>'
    if(rows.length>shelfPage)html+=shelfButton('sMore','查看更多歌单','revealList')
  }
  host.innerHTML=html
}
function resetShelf(){
  shelf=null;shelfDetail=null;shelfOrder=[];shelfForget=false;shelfPage=100;shelfPosition=0
  libraryCache.clear()
  plan=[];manualPlan=false
  if(devices[0]){clearChoice(devices[0]);updateQueue(devices[0])}
}
function useDetail(row){
  shelfDetail=row
  shelfOrder=(row.songs||[]).map(localMatch)
}
window.lumeShelf=({event,data})=>{
  shelfBusy=event==='busy'
  shelfMessage=''
  switch(event){
    case 'clear':case 'expired':
      resetShelf()
      if(event==='expired')shelfMessage='未检测到有效登录，请在网易云网页完成登录后再同步。'
      break
    case 'forgot':devices[0]?.notice('已清除网页登录状态和歌单缓存');break
    case 'snapshot':
      if(shelf&&(shelf.id!==data.id||shelf.mode!==data.mode))resetShelf()
      libraryCache.clear()
      shelf=data;shelfDetail=null;shelfForget=false;shelfPage=100
      if(!data.lists.some(x=>x.group===shelfGroup))shelfGroup=data.lists.some(x=>x.group==='created')?'created':'saved'
      break
    case 'detail':
      if(data.id!==shelfDetail?.id)return
      useDetail(data)
      if(libraryCache.size>=4)libraryCache.delete(libraryCache.keys().next().value)
      libraryCache.set(data.id,data)
      break
    case 'error':shelfMessage=shelf?'同步失败，仍显示上次的歌单。':'同步失败，请检查网络、网页登录或公开链接。';break
    case 'detailError':shelfMessage='无法读取这张歌单，请检查网络或访问权限。';break
  }
  renderShelf()
  if(devices[0])renderDaily()
}
function shelfBack(d){
  clearChoice(d)
  if(shelfBusy)shelfCall('cancel')
  shelfBusy=false;shelfDetail=null;shelfMessage='';shelfPage=100
  renderShelf();d.$('[data-tab=library]').scrollTop=shelfPosition
}
function playMatched(d,order,index,origin){
  const list=order.filter(n=>n>=0)
  if(!list.length||order[index]<0)return false
  if(d.dialog)d.close()
  d.$('.field input').blur()
  plan=[];manualPlan=false;clearChoice(d)
  d.queue=list;d.nextUp=null;d.isRandom=false;d.origin=origin
  d.select(order[index],true,order.slice(0,index).filter(n=>n>=0).length)
  d.setScene('cover')
  return true
}
function shelfAction(d,cmd,value){
  switch(cmd){
    case 'sConnect':shelfCall('connect');break
    case 'sRefresh':shelfForget=false;shelfCall('refresh');break
    case 'sCancel':shelfCall('cancel');shelfBusy=false;renderShelf();break
    case 'sLogout':shelfCall('logout');break
    case 'sForget':shelfForget=!shelfForget;renderShelf();break
    case 'sGroup':shelfGroup=value;shelfPage=100;renderShelf();break
    case 'sList':case 'sRetry':{
      if(shelfBusy)return true
      const row=cmd==='sRetry'?shelfDetail:shelf?.lists.find(x=>x.id===value)
      if(!row)break
      if(!shelfDetail)shelfPosition=d.$('[data-tab=library]').scrollTop
      shelfMessage='';shelfPage=100
      const cached=libraryCache.get(row.id)
      useDetail(cached||row)
      if(!cached){shelfBusy=true;shelfCall('detail',row.id)}
      renderShelf();d.$('[data-tab=library]').scrollTop=0
      break
    }
    case 'sMore':shelfPage+=100;renderShelf();break
    case 'sBack':shelfBack(d);break
    case 'sPlay':case 'sSong':{
      const index=cmd==='sPlay'?shelfOrder.findIndex(n=>n>=0):Number(value)
      if(!shelfDetail?.songs?.[index])break
      if(!playMatched(d,shelfOrder,index,'网易云歌单 · 本机播放'))playChoice(d,shelfDetail.songs[index])
      break
    }
    default:return false
  }
  return true
}
