'use strict'
const pendingQueries=new Map()
let serial=0
function query(kind,data={}){
  return new Promise(resolve=>{
    if(!nativePlayer?.query){resolve(null);return}
    const id=++serial
    const timer=setTimeout(()=>finish(null),18000)
    function finish(value){clearTimeout(timer);pendingQueries.delete(id);resolve(value)}
    for(const call of pendingQueries.values())if(call.kind===kind)call.finish(null)
    pendingQueries.set(id,{kind,finish})
    try{nativePlayer.query(id,kind,JSON.stringify(data))}catch{finish(null)}
  })
}
window.lumeResult=(id,value)=>pendingQueries.get(id)?.finish(value)
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\s.,，。·:：!！?？'"’“”【】()[\]（）_—-]/g,'')
const singers=s=>String(s||'').split(/\s*(?:\/|、|,|，|&| feat\.? | ft\.? )\s*/i).map(norm).filter(Boolean)
function sameSong(a,b){
  if(!a||!b||!norm(a.title)||norm(a.title)!==norm(b.title))return false
  if(a.duration&&b.duration&&Math.abs(a.duration-b.duration)>3500)return false
  const artist=singers(b.artist)
  return singers(a.artist).some(s=>artist.includes(s))
}
function bestSong(target,rows){
  const score=r=>(r.timed?30:0)+(norm(r.album)===norm(target.album)?10:0)+(norm(r.artist)===norm(target.artist)?6:0)-
    (target.duration&&r.duration?Math.abs(target.duration-r.duration)/1000:4)
  return (rows||[]).filter(r=>sameSong(target,r)).sort((a,b)=>score(b)-score(a))[0]
}
function stored(key,fallback){
  try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}
}
function save(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch{}}
let chart=[],serviceDaily=[],recommendations=[],matches=[],searchSerial=0,searchTimer=0
let chartDay='',loading=false,expanded=false,round=0,plan=[],remoteQueue=null,searchScope='online'
let requestedSong=null,choiceTimer=0,manualPlan=false
let historyCloud=stored('lume.cloudArtists',[])
function trackPlay(r){
  if(!r?.playing||!r.artist||r.artist==='网易云音乐'||r.artist==='未知歌手')return
  const last=historyCloud[0]
  if(last&&last.title===r.title&&last.artist===r.artist)return
  historyCloud=[{artist:r.artist,title:r.title},...historyCloud.filter(x=>!sameSong(x,r))].slice(0,30)
  save('lume.cloudArtists',historyCloud)
  if(!serviceDaily.length&&!expanded)renderDaily()
}
function ranked(items,history,seed){
  const prefs=new Map()
  history.forEach((item,i)=>singers(item.artist).forEach(a=>prefs.set(a,(prefs.get(a)||0)+1+1/(i+1))))
  return items.map(row=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const bonus=Math.max(0,...singers(row.artist).map(a=>prefs.get(a)||0))
    return {row,score:seed/4294967296+bonus-(history.some(item=>sameSong(item,row))?100:0)}
  }).sort((a,b)=>b.score-a.score).map(x=>x.row)
}
function catalogRows(rows,source){
  return rows.map((item,i)=>'<div class="resultSong"><button class="pick" data-act="chooseOnline" data-value="'+source+':'+i+'"><span class="num">'+String(i+1).padStart(2,'0')+'</span><span class="names"><b>'+escapeText(item.title)+'</b><small>'+escapeText(item.artist+(item.album?' · '+item.album:''))+'</small></span></button><button data-act="planAdd" aria-label="加入 Lume 待播" data-value="'+source+':'+i+'">'+icon('plus')+'</button></div>').join('')
}
function renderDaily(){
  const d=devices[0]
  if(!d)return
  const personal=memberDaily()
  const logged=shelf?.mode==='member'
  const official=personal.length>0||(!logged&&serviceDaily.length>0)
  const day=Number(chartDay)||0
  const history=[...historyCloud,...(local?recent.slice(0,10).map(i=>songs[i]):[])]
  recommendations=logged?personal:official?serviceDaily:ranked(chart,history,day+round*283997).slice(0,20)
  const total=recommendations.length
  const label=logged||official?'网易云 · 每日推荐':'Lume 今日推荐'
  const note=logged?(personal.length?'账号同步 · '+shelfClock(shelf.updated):'账号未返回今日推荐'):official?'网易云音乐媒体服务提供':history.length?'网易云飙升榜 · 根据近期歌手在本机排序':'选自网易云飙升榜 · 每日更新'
  let html='<div class="dailyHeading"><div><h2>'+label+'</h2><small>'+note+'</small></div>'
  if(total&&!official)html+='<button data-act="rerank">换一批</button>'
  html+='</div>'
  if(total){
    html+=catalogRows(recommendations.slice(0,expanded?total:4),'day')
    if(total>4)html+='<button class="revealList" data-act="expandDay">'+(expanded?'收起':'查看全部 '+total+' 首')+'</button>'
  }else if(logged)html+=shelfButton('sRefresh',shelfBusy?'正在同步…':'刷新账号推荐','revealList')
  else html+='<button class="revealList" data-act="reloadDay">'+(loading?'正在加载推荐…':'推荐暂不可用，点此重试')+'</button>'
  d.$('.dailyFeed').innerHTML=html
}
async function loadDaily(force=false){
  const now=new Date(),day=String(now.getFullYear()*10000+(now.getMonth()+1)*100+now.getDate())
  if(loading||(!force&&chartDay===day))return
  chartDay=day;round=0;expanded=false
  const cache=stored('lume.chart',null)
  if(!force&&cache?.day===day&&cache.items?.length){chart=cache.items;renderDaily();return}
  loading=true
  renderDaily()
  const result=await query('chart')
  loading=false
  chart=result||[]
  if(chart.length)save('lume.chart',{day,items:chart})
  renderDaily()
}
window.lumeServiceDaily=rows=>{
  serviceDaily=Array.isArray(rows)?rows:[]
  if(devices[0])renderDaily()
}
function startDiscover(){
  cloudCommand('daily')
  loadDaily()
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){loadDaily();renderDaily()}})
}
function searchOnline(d,instant=false){
  if(!instant)clearChoice(d)
  clearTimeout(searchTimer)
  const serial=++searchSerial
  const online=searchScope==='online'
  d.$$('.scope button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.value===searchScope))
  const input=d.$('.field input'),box=d.$('.catalogResults')
  const q=input.value.trim()
  input.placeholder=online?'搜索网易云歌曲或歌手':'搜索本地歌曲、歌手或专辑'
  box.hidden=!online
  d.$('.suggestions').hidden=online;d.$('.results').hidden=online
  if(!online)return false
  d.$('[data-act=clear]').hidden=!input.value
  matches=[]
  if(!q){
    box.innerHTML='<p class="searchHelp">输入歌名或歌手，在这里直接查看结果。</p>'
    return true
  }
  box.innerHTML='<p class="searchHelp">正在搜索…</p>'
  searchTimer=setTimeout(async()=>{
    const result=await query('search',{title:q})
    if(searchSerial!==serial)return
    matches=result||[]
    box.innerHTML=!result?'<button class="revealList" data-act="runSearch">搜索暂不可用，点此重试</button>':
      !matches.length?'<p class="searchHelp">没有匹配的歌曲，换个关键词试试。</p>':
      '<h2>单曲<span class="count">'+matches.length+' 首</span></h2>'+catalogRows(matches,'search')
  },instant?0:480)
  return true
}
function clearChoice(d){
  clearTimeout(choiceTimer)
  requestedSong=null
  d.$$('.remoteRetry').forEach(b=>b.remove())
}
function playChoice(d,item,open=false){
  if(!item)return
  clearChoice(d)
  if(d.dialog)d.close()
  d.$('.field input').blur()
  if(!cloudStatus.enabled)cloudCommand('link')
  if(item.service)cloudCommand('serviceSong',item.id)
  else cloudCommand(open?'openSong':'choice',JSON.stringify({id:item.id,title:item.title,artist:item.artist}))
  d.notice('已向网易云请求播放')
  if(!open&&!item.service){
    requestedSong=item
    choiceTimer=setTimeout(()=>{
      if(item!==requestedSong)return
      const retry=document.createElement('button')
      retry.className='remoteRetry'
      retry.dataset.act='openSong'
      retry.innerHTML='<span>未切歌？在网易云打开「'+escapeText(item.title)+'」</span>'+icon('right')
      d.$(d.page==='library'?'.shelf':d.page==='search'?'.catalogResults':'.dailyFeed').prepend(retry)
    },3200)
  }
}
function upcoming(){
  return plan.filter(r=>!sameSong(cloudStatus.track,r))
}
function plannedNext(d){
  const item=upcoming()[0]
  if(!item)return false
  playChoice(d,item);return true
}
function trackChanged(r){
  const i=plan.findIndex(p=>sameSong(r,p))
  if(i>=0)plan.splice(i,1)
  if(!plan.length)manualPlan=false
  remoteQueue=null
}
function queueSheet(d){
  const r=cloudStatus.track
  let html='<h2>播放队列</h2>'
  if(r||local)html+='<div class="nowRow">'+art(d.track)+names(d.track,true)+'</div>'
  const list=upcoming()
  if(list.length){
    html+='<div class="planHeading">Lume 待播 · '+list.length+' 首<button data-act="clearPlan">清空</button></div><p class="planHelp">点选或在 Lume 点下一首。自然播完后按网易云队列继续。</p>'
    html+=list.map((x,i)=>'<div class="resultSong"><button class="pick" data-act="playPlan" data-value="'+i+'"><span class="num">'+(i+1)+'</span><span class="names"><b>'+escapeText(x.title)+'</b><small>'+escapeText(x.artist)+'</small></span></button><button data-act="dropPlan" data-value="'+i+'" aria-label="移除">'+icon('close')+'</button></div>').join('')
  }else html+='<p class="planHelp">在搜索或推荐中点「＋」，添加到 Lume 待播。</p>'
  if(r)html+=remoteQueue?cloudQueueSheet(remoteQueue.items,remoteQueue.active,remoteQueue.selectable):'<p>正在读取网易云队列…</p>'
  else if(local)html+='<button class="option" data-act="localQueue">查看本地播放队列</button>'
  return html
}
function updateQueue(d){
  if(d.dialog==='cloudQueue')d.$('.sheetBody').innerHTML=queueSheet(d)
}
window.lumeQueueChanged=()=>{
  if(devices[0]?.dialog==='cloudQueue')cloudCommand('queue')
}
function discoverAction(d,cmd,raw){
  switch(cmd){
    case 'rerank':round++;renderDaily();break
    case 'expandDay':expanded=!expanded;renderDaily();break
    case 'reloadDay':loadDaily(true);break
    case 'runSearch':searchOnline(d,true);break
    case 'openSong':playChoice(d,requestedSong,true);break
    case 'scope':searchScope=raw;d.search();break
    case 'planAdd':case 'chooseOnline':{
      const [src,at]=raw.split(':')
      const list=src==='day'?recommendations:matches
      const item=list[+at]
      if(!item)return true
      if(cmd==='chooseOnline'){
        if(local&&localMatch(item)>=0&&playMatched(d,list.map(localMatch),+at,'本机匹配'))break
        if(!manualPlan||!plan.length)plan=list.slice(+at+1).slice(0,50)
        playChoice(d,item)
      }else if(sameSong(cloudStatus.track,item))d.notice('这首歌正在播放')
      else if(plan.some(r=>r.id===item.id&&!!r.service===!!item.service))d.notice('已在待播列表中')
      else if(plan.length>=100)d.notice('待播列表已满')
      else{manualPlan=true;plan.push(item);d.notice('已加入 Lume 待播 · '+plan.length+' 首')}
      break
    }
    case 'clearPlan':plan=[];manualPlan=false;updateQueue(d);break
    case 'playPlan':playChoice(d,upcoming()[+raw]);break
    case 'dropPlan':plan=plan.filter(p=>p!==upcoming()[+raw]);updateQueue(d);break
    case 'localQueue':d.show('localQueue');break
    default:return false
  }
  return true
}
