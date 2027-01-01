const stage=document.querySelector('#stage')
const devices=[]
const isMobileDevice=matchMedia('(pointer:coarse)').matches
let gallery=false,score=0,wide=null
const cacheKey=local?'lume.favorites.v1':'lume-preview-favorites-v1'
let likes=new Set(local?[]:[0,3,6])
try{let saved=localStorage.getItem(cacheKey);if(saved)likes=new Set(JSON.parse(saved).filter(i=>ids.includes(i)))}catch{}
let recent=local?[]:[0,3,2,4]
if(local)try{recent=JSON.parse(localStorage.getItem('lume.recent')||'[]').filter(i=>ids.includes(i))}catch{}
const today=daily(ids)
const clean=(s)=>s.toLowerCase().replace(/\s+/g,'').trim()
const btn=(act,name,ic,i='')=>'<button data-act="'+act+'" data-value="'+i+'" aria-label="'+escapeText(name)+'">'+icon(ic)+'</button>'
class Lume{
 constructor(shell,index){
   this.el=shell.firstElementChild
   this.index=index
   this.$=s=>this.el.querySelector(s)
   this.$$=s=>Array.from(this.el.querySelectorAll(s))
   this.page='home';this.scene='base';this.library='liked';this.playlist=null
   this.sort='list';this.track=local?(recent[0]??today[0]):0;this.position=local?0:86;this.running=false
   this.queue=[...ids];this.origin='本地音乐';this.isRandom=false;this.repeat=0
   this.query='';this.dialog='';this.lastIndex=-1;this.paletteSide=0;this.reading=false
   this.$$(' [data-icon]').forEach(b=>b.innerHTML=icon(b.dataset.icon))
   materialInit(this)
   const time=new Date()
   this.$('.date').innerHTML=icon('cal')+ (time.getMonth()+1)+' 月 '+time.getDate()+' 日  ·  星期'+'日一二三四五六'[time.getDay()]
   this.$('.count').textContent=songs.length+' 首'
   this.$('.recommended').innerHTML=this.rows(today)
   this.queue=[...today]
   if(local)restorePlayback(this)
   if(!local){
     this.el.classList.add('demo')
     this.$('.tracksHead h2').innerHTML='单曲<span class="trackNote">无声演示</span>'
     const action=this.$('.actions .primary')
     action.dataset.act='import'
     action.innerHTML=icon('plus')+'导入音乐'
     const demo=this.$('.actions .circle')
     demo.dataset.act='all';demo.innerHTML=icon('play');demo.setAttribute('aria-label','演示播放')
     this.origin='无声演示'
   }else{
     this.$('.count').textContent='本地 · '+songs.length+' 首'
     this.$('[data-value=playlists]').textContent='专辑'
   }
   this.refresh()
   this.bind()
   if(index)this.setScene(index===1?'cover':'lyrics')
   this.observer=new ResizeObserver(()=>{if(this.scene==='lyrics'&&!this.reading)this.syncLine(true)})
   this.observer.observe(this.$('.lyricBox'))
   this.deckResize=new ResizeObserver(()=>{if(this.scene==='focus')this.syncLine(true)})
   this.deckResize.observe(this.$('.stanza'))
 }
 rows(items,queue=false){
   return items.map((i,k)=>'<div class="row" data-id="'+i+'" data-slot="'+k+'"><button data-act="'+(queue?'jump':'pick')+'" data-value="'+i+'" class="pick">'+art(i)+names(i,this.track===i&&(!queue||k===(this.slot??items.indexOf(i))))+'</button>'+
    (queue?'':btn('like','喜欢','heart',i))+btn(queue?'remove':'more',queue?'从队列移除':'更多操作',queue?'close':'dots',i)+'</div>').join('')
 }
 setScene(to){
   if(nativePlayer&&!wide&&!this.leaving&&pendingTurn===null&&horizontal()&&
       (to==='cover'||to==='lyrics')&&innerWidth>innerHeight){
     this.scene=to;this.focus(true);return
   }
   if(to==='base'&&pendingTurn===true)cancelTurn()
   if(this.reading)this.setReading(false,true)
   this.scene=to
   const on=to!=='base',lyric=to==='lyrics'||to==='focus'
   this.el.classList.toggle('playerview',on)
   this.el.classList.toggle('lyricview',lyric)
   this.el.classList.toggle('immersive',to==='focus')
   nativePlayer?.scene?.(to==='focus'?2:on?1:0)
   this.$('.player').inert=!on
   this.$('.base').inert=on
   this.$('.extras [data-act=lyrics]').setAttribute('aria-pressed',lyric)
   if(to==='lyrics')this.renderLyrics()
   if(to==='base'&&this.page==='home')loadDaily()
   if(lyric)this.syncLine(true)
   if(!gallery)this.theme()
 }
 renderLyrics(){
   const song=songs[this.track]
   if(this.rendered===song)return
   emptyLyrics(this,song)
   this.$('.lyricLines').classList.toggle('short',song.lines.length<=3)
   this.$('.lyricLines').innerHTML=song.noLyrics?'':song.lines.map((l,j)=>'<button data-act="seek" data-value="'+j+'">'+escapeText(l)+'</button>').join('')
   this.rendered=song
 }
 setReading(on,leaving=false){
   if(on&&songs[this.track].noLyrics)return
   this.reading=on
   this.el.classList.toggle('reading',on)
   const page=this.$('.transcript')
   page.hidden=!on
   this.$('[data-act=read]').setAttribute('aria-pressed',on)
   this.$('[data-act=follow]').setAttribute('aria-pressed',!on)
   if(on){
     const s=songs[this.track]
     if(this.transcriptSong!==s){
       page.innerHTML='<div class="textTitle"><b>'+escapeText(s.title)+'</b><small>'+escapeText(s.artist)+'</small></div>'+s.lines.map((l,j)=>'<button data-act="line" data-value="'+j+'">'+escapeText(l)+'</button>').join('')
       this.transcriptSong=s
     }
     page.scrollTop=0
   }
   if(!leaving)this.syncLine(true)
 }
 theme(){
   const tone=this.scene==='base'?'#fafaf9':this.el.style.getPropertyValue('--paper')||'#fafaf9'
   document.querySelector('meta[name="theme-color"]').setAttribute('content',tone)
 }
 switchTab(page,focus=true){
   const prev=this.page;this.page=page
   this.$$('.page').forEach(p=>p.hidden=p.dataset.tab!==page)
   this.el.dataset.destination=page
   this.$$('nav button').forEach(b=>b.dataset.value===page?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'))
   if(prev==='library'&&page!=='library'&&shelfDetail)shelfBack(this)
   if(page==='home')loadDaily()
   if(page==='search'){
    this.search()
    if(focus)this.$('.field input').focus()
   }else if(page==='library'){
    if(prev!==page)this.playlist=null
    this.myLibrary()
   }
   this.$('[data-tab='+page+']').scrollTop=0
   this.$('.base').classList.remove('scrolled')
   if(prev!==page)materialPage(this,prev,page)
 }
 search(){
   if(searchOnline(this))return
   const val=this.$('.field input').value
   const q=clean(val);this.query=q
   const k=ids.filter(id=>[songs[id].title,songs[id].artist,songs[id].album].some(s=>clean(s).includes(q)))
   this.$('[data-act=clear]').hidden=!val
   this.$('.suggestions').innerHTML=q?'':'<h2>试试这些</h2>'+today.slice(0,4).map(id=>'<button data-act="term" data-value="'+id+'">'+escapeText(songs[id].title)+'</button>').join('')
   this.$('.results').innerHTML=(k.length?'<h2>'+(q?'搜索结果':'推荐单曲')+'<span class="count">'+k.length+' 首</span></h2>'+this.rows(k):'<div class="empty">'+icon('search')+'没有匹配的歌曲<br>换个歌名、歌手或专辑试试</div>')
   this.updateLikes()
 }
 myLibrary(){
   this.$$('.libnav button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.value===this.library))
   let html=''
   if(this.library==='playlists'){
    if(this.playlist!==null){
      let mix=mixes[this.playlist]
      html='<h2>'+btn('mixBack','返回我的歌单','back')+escapeText(mix[0])+'</h2>'+this.rows(mix[1])
    }else html=mixes.map(([name,items],i)=>'<button data-act="mix" data-value="'+i+'" class="mix pick">'+art(items[0])+'<span class="names"><b>'+escapeText(name)+'</b><small>'+items.length+' 首</small></span>'+icon('right')+'</button>').join('')
   }else if(this.library==='recent')html=recent.length?this.rows(recent):'<div class="empty">还没有播放记录</div>'
   else html=likes.size?this.rows([...likes]):'<div class="empty">'+icon('heart')+'轻点歌曲旁的爱心，收藏到这里</div>'
   this.$('.collection').innerHTML=html
   this.updateLikes()
 }
 updateLikes(){
   this.$$('[data-act=like]').forEach(b=>{
    const id=b.dataset.value==null?this.track:+b.dataset.value
    const on=likes.has(id);b.classList.toggle('hearted',on)
     if(icons.heartfill)b.innerHTML=icon(on?'heartfill':'heart')
    b.setAttribute('aria-label',on?'取消喜欢':'喜欢')
    b.setAttribute('aria-pressed',on)
    if(!b.children.length)b.innerHTML=icon('heart')
   })
 }
 changeLike(i){
   if(likes.has(i))likes.delete(i);else likes.add(i)
   try{localStorage.setItem(cacheKey,JSON.stringify([...likes]))}catch{}
   for(const d of devices){
    d.updateLikes()
    if(d.page==='library'&&d.library==='liked')d.myLibrary()
   }
   if(this.dialog==='more')this.close()
   this.notice(likes.has(i)?'已添加到「本机收藏」':'已取消喜欢')
 }
 wash(){
   const i=this.track
   let layers=this.$$('.wash')
   const idx=this.paletteSide=1-this.paletteSide
   const colors=palette(i)
   applyAlbumColors(this.el,colors)
   colors.forEach((c,n)=>layers[idx].style.setProperty('--'+'abcde'[n],c))
   layers[idx].classList.add('visible');layers[1-idx].classList.remove('visible')
   if(!gallery)this.theme()
 }
 refresh(){
   const t=this.track,s=songs[t]
   this.el.classList.toggle('linked',t===cloudId)
   this.$('.source small').textContent=t===cloudId?'网易云音乐':this.origin
   this.$('.miniTrack').innerHTML=art(t)+names(t)
   this.$('.brief').innerHTML=art(t)+names(t)
   this.$('.album').className='album '+artClass(t)
   this.$('.label').innerHTML=art(t)
   this.$('.deckSong').innerHTML='<b>'+escapeText(s.title)+'</b><small>'+escapeText(s.artist)+'</small>'
   this.$('.meta>div').innerHTML='<b>'+escapeText(s.title)+'</b><small>'+escapeText(s.artist)+'</small>'
   this.$('.time span:last-child').textContent=stamp(s.dur)
   this.$('.scrub input').max=s.dur
   if(s.noLyrics&&this.reading)this.setReading(false,true)
   if(this.scene==='lyrics')this.renderLyrics()
   if(this.scene==='focus'&&this.returnReading!==null&&s!==this.transcriptSong)this.returnReading=0
   if(this.reading)this.setReading(true)
   this.$$('.row[data-id="'+t+'"],.row[data-id="'+this.lastTrack+'"]').forEach(b=>{
     const id=+b.dataset.id
     b.querySelector('.pick').innerHTML=art(id)+names(id,id===t)
   })
   this.lastTrack=t
   if(this.page==='library'&&this.library==='recent')this.myLibrary()
   this.wash()
   updateCover(this)
   this.updateLikes()
   this.transport()
   this.lastIndex=-1
   this.syncTime(true)
   loadWords(this)
 }
 transport(){
   this.el.classList.toggle('moving',this.running)
   this.$('.platter').setAttribute('aria-label',this.running?'暂停唱片':'播放唱片')
   this.$$('[data-act=toggle]').forEach(b=>{
     b.innerHTML=icon(this.running?'pause':'play')
     b.setAttribute('aria-label',this.running?'暂停':'播放')
   })
   this.$('[data-act=shuffle]').setAttribute('aria-pressed',this.isRandom)
   const loop=this.$('[data-act=repeat]')
   loop.setAttribute('aria-pressed',this.repeat>0)
   loop.setAttribute('aria-label',['顺序播放','列表循环','单曲循环'][this.repeat])
   loop.innerHTML=icon(this.repeat===2?'one':'repeat')
   this.lastTick=performance.now()
   this.reveal()
 }
 reveal(){
   clearTimeout(this.fadeTimer)
   this.el.classList.remove('quiet')
   if(this.running)this.fadeTimer=setTimeout(()=>this.el.classList.add('quiet'),2750)
 }
 // Three physical lines only. At either end hold the window and move the highlight.
 stanza(at,force){
   const view=this.$('.stanza'),texts=songs[this.track].lines
   const width=view.clientWidth,height=view.clientHeight
   if(this.measured===texts&&this.lastIndex===at&&this.stanzaWidth===width&&this.stanzaHeight===height)return
   this.measured=texts;this.stanzaWidth=width;this.stanzaHeight=height
   const first=Math.max(0,Math.min(at-1,texts.length-3))
   const old=Array.from(view.children)
   const animate=!force&&Math.abs(this.lastIndex-at)===1&&!reducedMotion()
   const dir=Math.sign(at-this.lastIndex)
   const cell=height/3
   const rows=[]
   for(let k=0;k<3;k++){
     const id=k+first
     const prev=old.findIndex(b=>+b.dataset.value===id)
     const b=prev<0?document.createElement('button'):old[prev]
     if(prev<0){
       b.dataset.act='seek';b.dataset.value=id
       b.append(document.createElement('span'))
     }
     if(b.firstChild.textContent!==texts[id])b.firstChild.textContent=texts[id]
     b.className=id===at?'current':''
     if(id===at)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current')
     rows.push([b,id,prev])
   }
   view.replaceChildren(...rows.map(r=>r[0]))
   const available=width*.99
   const widths=rows.map(([b])=>Math.max(1,b.firstChild.scrollWidth))
   const main=Math.min(1,available/widths[at-first])
   rows.forEach(([b,id,prev],k)=>{
     const text=b.firstChild,active=id===at
     const scale=active?main:Math.min(.71,available/widths[k])
     const opacity=active?1:.60
     const finish={transform:'translateY(0) scale('+scale+')',opacity}
     text.getAnimations().forEach(a=>a.cancel())
     Object.assign(text.style,finish)
     const prevScale=text.dataset.scale
     text.dataset.scale=scale
     if(!animate)return
     const jump=prev===-1?dir*.5:prev-k
     const start={transform:'translateY('+(cell*jump)+'px) scale('+(prev<0?scale*.95:(prevScale||scale))+')',opacity:prev<0?0:(id===this.lastIndex?1:.52)}
     text.animate([start,finish],{duration:350,easing:'cubic-bezier(.18,.66,.21,1)'})
   })
 }
 syncLine(force=false){
   const s=songs[this.track]
   const at=nowLine(s,this.position)
   if(this.dragging||(!force&&at===this.lastIndex))return
   wordPreview(this,s,at)
   if(this.scene==='focus'){
     this.stanza(at,force)
     this.lastIndex=at
     return
   }
   this.lastIndex=at
   if(this.scene!=='lyrics'||s.noLyrics)return
   if(this.reading){
     this.$('.transcript .current')?.classList.remove('current')
     this.$('.transcript').children[at+1]?.classList.add('current')
     return
   }
   const lines=this.$('.lyricLines'),current=lines.children[at]
   Array.from(lines.children).forEach((l,i)=>{
    const d=Math.abs(i-at)
    l.className=d===0?'current':d===1?'near':d>2?'far':''
   })
   const box=this.$('.lyricBox')
   const aim=box.clientHeight*.48-current.offsetTop-current.offsetHeight/2
   const offset=lines.offsetHeight<box.clientHeight*.82?(box.clientHeight-lines.offsetHeight)/2:Math.min(box.clientHeight*.09,Math.max(box.clientHeight*.91-lines.offsetHeight,aim))
   this.lineShift=offset
   if(force)lines.style.transition='none'
   lines.style.transform='translate3d(0,'+offset+'px,0)'
   if(force){void lines.offsetWidth;lines.style.transition=''}
 }
 syncTime(force=false){
   const s=songs[this.track]
   if(this.scene!=='focus'||force){
     const p=this.track===cloudId&&!cloudStatus.track?.duration?'0%':Math.min(100,this.position/s.dur*100)+'%'
     this.$('.miniBar i').style.width=p
     this.$('.rail').style.setProperty('--p',p)
     const time=this.$('.time span:first-child'),label=stamp(this.position)
     if(time.textContent!==label)time.textContent=label
     if(!this.scrubbing)this.$('.scrub input').value=this.position
   }
   this.syncLine(force)
 }
 clock(now){
   if(this.track===cloudId){cloudClock(this,now);return}
   if(local){followAudio(this,now);return}
   if(!this.running||this.scrubbing)return
   this.position+=(now-this.lastTick)/1000;this.lastTick=now
   if(this.position>=songs[this.track].dur){
     if(this.repeat===2)this.select(this.track,true)
     else if(this.repeat===0&&!this.isRandom&&this.track===this.queue.at(-1)){
       this.running=false;this.position=0;this.transport()
     }else this.skip(1)
   }
   this.syncTime()
 }
 select(i,play=true,slot=this.queue.indexOf(i)){
    if(cloudStatus.enabled)disconnectCloud(this)
    this.slot=slot
    this.track=i;this.position=0;this.running=play;this.scrubbing=false
    setRecent(i)
    if(local)sendCommand(this,play?'play':'stop',{restart:true,ms:0})
    this.refresh()
    if(this.scene==='cover'){
     const a=this.$('.album');a.classList.remove('new');void a.offsetWidth;a.classList.add('new')
    }
 }
 skip(n){
   if(this.track===cloudId){if(n>0&&plannedNext(this))return;cloudCommand(n>0?'next':'prev');return}
   let i=this.queue[this.slot]===this.track?this.slot:this.queue.indexOf(this.track)
   if(n>0&&this.nextUp!=null&&this.queue.includes(this.nextUp)){
     const j=this.nextUp;this.nextUp=null;this.select(j);return
   }
   if(this.isRandom&&this.queue.length>1)n=Math.floor(Math.random()*(this.queue.length-1))+1
   const slot=(i+n+this.queue.length)%this.queue.length
   this.select(this.queue[slot],true,slot)
 }
 toggle(){
   if(this.track===cloudId){cloudCommand(this.running?'pause':'play');return}
    this.running=!this.running;this.transport()
   if(local){sendCommand(this,this.running?'play':'pause',this.running?{ms:Math.round(this.position*1000)}:{});return}
    if(this.running&&!this.explained&&this.scene!=='focus'){this.notice('无声演示 · 导入本地音乐后即可听歌');this.explained=true}
 }
 notice(msg){
    const el=this.$('.toast')
    el.textContent=msg;el.classList.add('on')
    clearTimeout(this.toastTimer)
    this.toastTimer=setTimeout(()=>el.classList.remove('on'),1850)
 }
 show(type,i=this.track){
   if(this.track===cloudId&&type==='more'&&i===cloudId)type='cloud'
   if((this.track===cloudId||plan.length)&&type==='queue'){
     type='cloudQueue'
     if(this.track===cloudId)cloudCommand('queue')
   }
   this.dialog=type
   clearTimeout(this.sheetTimer)
   this.$('.shade').classList.remove('exiting')
   const body=this.$('.sheetBody')
   const item=songs[i]
   let html=''
   if(type==='queue'||type==='localQueue'){
     html='<h2>播放队列<span class="count">'+this.queue.length+' 首</span></h2>'+this.rows(this.queue,true)
   }else if(type==='cloudQueue'){
     html=queueSheet(this)
   }else if(type==='words'){
     html=wordsSheet(this)
   }else if(type==='cloud'){
     html=cloudSheet(this)
   }else if(type==='account'){
     html='<h2>关于 Lume</h2><p>版本 0.4.0 · 网易云音乐库测试版</p><p>轻点封面进入歌词，点当前句回到封面。横握手机进入唱片模式。搜索和推荐使用网易云公开曲目信息，自动歌词可在「歌词设置」中管理。</p><p>流畅度监测显示每秒界面帧数和最长帧间隔。点读数即可关闭。</p><button class="primary" data-act="meter">'+(this.$('.meter').hidden?'开启':'关闭')+'流畅度监测</button>'
   }else{
     const option=(a,l,ic)=>'<button class="option" data-act="'+a+'" data-value="'+i+'">'+icon(ic)+escapeText(l)+'</button>'
     html='<div class="optionTrack">'+art(i)+names(i)+'</div>'+
       (i!==this.track&&this.track!==cloudId?option('enqueue','下一首播放','next'):'')+
       option('like',likes.has(i)?'取消喜欢':'添加到本机收藏','heart')+
       (local?i===this.track?option('words','歌词设置','lyrics'):option('importLrc','指定 LRC 歌词','lyrics'):'')+option('lookup','查看歌手 · '+item.artist,'search')+
       option('record','查看专辑 · '+item.album,'album')+
       (i===this.track?option('focus','横屏播放','expand'):'')
   }
   const oldScroll=body.scrollTop
   this.$('.shade').hidden=false
   body.innerHTML=html;body.scrollTop=type==='queue'?oldScroll:0
   this.el.classList.add('hasSheet')
   this.$('.base').inert=true;this.$('.player').inert=true
   this.updateLikes()
 }
 close(){
   this.dialog=''
   dismissSheet(this)
   this.el.classList.remove('hasSheet')
   this.$('.base').inert=this.scene!=='base'
   this.$('.player').inert=this.scene==='base'
   if(nativePlayer&&horizontal()&&this.scene!=='base')queueViewport()
 }
 back(){
   if(this.dialog)this.close()
   else if(pendingTurn===true)cancelTurn()
   else if(this.reading)this.setReading(false)
   else if(this.scene==='focus')this.leaveFocus()
   else if(this.scene==='lyrics')this.setScene('cover')
   else if(this.scene==='cover')this.setScene('base')
   else if(this.page==='library'&&shelfDetail)shelfBack(this)
   else if(this.page==='library'&&this.playlist!==null){this.playlist=null;this.myLibrary()}
   else if(this.page!=='home')this.switchTab('home')
 }
 async focus(automatic=false){
   if(wide)return
   if(this.dialog)this.close()
   if(nativePlayer&&!automatic){requestTurn(this,true);return}
   this.returnReading=this.reading?this.$('.transcript').scrollTop:null
   this.returnScene=this.scene
   wide=this;score=this.index
   this.el.parentElement.classList.add('front')
   document.body.classList.add('cinema')
   this.setScene('focus')
   this.reveal()
   if(nativePlayer)return
   document.body.classList.add('sideways')
   if(automatic)return
   try{
     if(!document.fullscreenElement&&document.documentElement.requestFullscreen)
        await document.documentElement.requestFullscreen({navigationUI:'hide'})
   }catch{}
   if(wide!==this)return
   try{
     if(screen.orientation?.lock){
       await screen.orientation.lock('landscape')
       if(!wide)screen.orientation.unlock()
     }
   }catch{
     // If screen locking is unavailable, CSS orients the viewport instead.
   }
 }
 leaveFocus(automatic=false){
   if(wide!==this)return
   if(nativePlayer&&!automatic){requestTurn(this,false);return}
   wide=null
   if(!nativePlayer)try{screen.orientation?.unlock?.()}catch{}
   document.body.classList.remove('cinema','sideways')
   this.el.parentElement.classList.remove('front')
   this.leaving=true
   this.setScene(this.returnScene||'cover')
   this.leaving=false
   if(this.returnReading!==null&&this.scene==='lyrics'){
     this.setReading(true)
     this.$('.transcript').scrollTop=this.returnReading
   }
   this.syncTime()
   if(!nativePlayer)layout()
   if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
 }
 chooseFrom(button,id){
   const region=button.closest('.recommended,.collection,.results')
   this.queue=Array.from(region.querySelectorAll('.row'),r=>+r.dataset.id)
   this.nextUp=null
   this.origin=this.page==='home'?'本地音乐':this.page==='search'?'搜索结果':(this.playlist===null?(this.library==='liked'?'本机收藏':'最近播放'):mixes[this.playlist][0])
   this.select(id);this.setScene('cover')
 }
 action(b){
   const cmd=b.dataset.act,raw=b.dataset.value,i=raw==null?this.track:+raw
   if(shelfAction(this,cmd,raw)||wordAction(this,cmd)||discoverAction(this,cmd,raw))return
   switch(cmd){
    case 'cloudJump':cloudCommand('jump',raw);this.close();break
    case 'meter':this.close();toggleMeter(this);break
    case 'cloud':this.show('cloud');break
    case 'link':case 'unlink':case 'permissions':case 'official':case 'nowCloud':
      cloudAction(this,cmd);break
    case 'import':this.close();nativePlayer?.pick(-1);break
    case 'importLrc':this.close();nativePlayer?.pick(i);break
    case 'tab':this.switchTab(raw);break
    case 'clear':case 'term':this.$('.field input').value=cmd==='clear'?'':songs[i].title;this.search();if(cmd==='clear')this.$('.field input').focus();break
    case 'lookup':case 'record':
      this.close();this.setScene('base');searchScope='local';this.$('.field input').value=songs[i][cmd==='lookup'?'artist':'album'];this.switchTab('search',false);break
    case 'lib':this.library=raw;this.playlist=null;this.myLibrary();break
    case 'mix':this.playlist=i;this.myLibrary();break
    case 'mixBack':this.playlist=null;this.myLibrary();break
    case 'list':case 'grid':
      this.sort=cmd
      this.$('.recommended').classList.toggle('tiles',cmd==='grid')
      this.$$('.liststyle button').forEach(n=>n.setAttribute('aria-pressed',n===b))
      break
    case 'account':case 'queue':case 'more':this.show(cmd,i);break
    case 'close':this.close();break
    case 'like':this.changeLike(i);break
    case 'all':case 'random':
      this.isRandom=cmd==='random';this.queue=[...today];this.nextUp=null;this.origin=local?'本地音乐':'无声演示'
      this.select(this.isRandom?Math.floor(Math.random()*ids.length):today[0]);this.setScene('cover');break
    case 'pick':this.chooseFrom(b,i);break
    case 'jump':this.select(i,true,+b.closest('.row').dataset.slot);this.close();if(this.scene==='base')this.setScene('cover');break
    case 'remove':
      if(this.queue.length===1){this.notice('已是队列中最后一首');break}
      const ix=+b.closest('.row').dataset.slot
      const current=this.queue[this.slot]===this.track?this.slot:this.queue.indexOf(this.track)
      this.queue.splice(ix,1)
      if(ix===current)this.select(this.queue[ix%this.queue.length],this.running,ix%this.queue.length)
      else this.slot=current-(ix<current?1:0)
      if(i===this.nextUp)this.nextUp=null
      sendCommand(this,'options')
      this.show(this.dialog==='localQueue'?'localQueue':'queue');break
    case 'enqueue':
      this.queue=this.queue.filter(x=>x!==i);this.queue.splice(this.queue.indexOf(this.track)+1,0,i)
      this.nextUp=i;sendCommand(this,'options');this.close();this.notice('已设为下一首播放');break
    case 'open':case 'cover':this.setScene('cover');break
    case 'collapse':this.setScene('base');break
    case 'lyrics':this.setScene(this.scene==='lyrics'?'cover':'lyrics');break
    case 'focus':this.focus();break
    case 'unfocus':this.leaveFocus();break
    case 'read':this.setReading(true);break
    case 'follow':this.setReading(false);break
    case 'line':this.setReading(false);seekToLine(this,i);this.reveal();break
    case 'spin':case 'toggle':this.toggle();break
    case 'prev':case 'next':this.skip(cmd==='next'?1:-1);break
    case 'seek':
      if(this.scene==='lyrics'&&this.lastIndex===i&&!this.dragging)this.setScene('cover')
      else seekToLine(this,i)
      break
    case 'shuffle':
      this.isRandom=!this.isRandom;sendCommand(this,'options');this.transport();this.notice(this.isRandom?'已开启随机播放':'已关闭随机播放');break
    case 'repeat':
      this.repeat=(this.repeat+1)%3;sendCommand(this,'options');this.transport();this.notice(['顺序播放','列表循环','单曲循环'][this.repeat]);break
   }
 }
 bind(){
   const el=this.el,slider=this.$('.scrub input'),field=this.$('.field input')
   el.addEventListener('click',e=>{
     if(performance.now()<(this.ignoreUntil||0))return
     const b=e.target.closest('button[data-act]')
     if(b)this.action(b)
     else if(e.target===this.$('.shade'))this.close()
     else if(this.scene==='cover'&&e.target.closest('.artBox'))this.setScene('lyrics')
     else if(this.scene==='lyrics'&&e.target.closest('.lyricBox'))this.setScene('cover')
     else if(this.scene==='focus')this.reveal()
   })
   el.addEventListener('focusin',()=>score=this.index)
   for(const p of this.$$('.page'))p.addEventListener('scroll',()=>{if(!p.hidden)this.$('.base').classList.toggle('scrolled',p.scrollTop>20)},{passive:true})
   field.addEventListener('input',()=>this.search())
   field.addEventListener('keydown',e=>{if(e.key==='Enter'){if(searchScope==='online')searchOnline(this,true);field.blur()}})
   const settle=()=>{this.scrubbing=false;this.lastTick=performance.now()}
   slider.addEventListener('change',()=>sendCommand(this,'seek',{ms:Math.round(this.position*1000)}))
   slider.addEventListener('pointerdown',()=>this.scrubbing=true)
   slider.addEventListener('input',()=>{this.position=+slider.value;this.syncTime(true)})
   for(const j of ['change','pointerup','pointercancel','blur'])slider.addEventListener(j,settle)
   let drag=null
   el.addEventListener('pointerdown',e=>{
     score=this.index
     if(this.scene==='focus'){
       if(this.el.classList.contains('quiet')&&!e.target.closest('.platter,.stanza'))this.ignoreUntil=performance.now()+300
       else this.ignoreUntil=0
       this.reveal()
     }
     if(e.button!==0||!e.isPrimary||this.dialog)return
     const tap=e.target.closest('.lyricBox,.album,.topbar,.miniTrack')
     if(tap)drag={x:e.clientX,y:e.clientY,tap,scale:el.getBoundingClientRect().width/el.offsetWidth,id:e.pointerId}
   })
   const lines=this.$('.lyricLines')
   const delta=(e)=>[(e.clientX-drag.x)/drag.scale,(e.clientY-drag.y)/drag.scale]
   const endPull=()=>{el.classList.remove('pulling');el.style.removeProperty('--pull')}
   el.addEventListener('pointermove',e=>{
     if(!drag||drag.id!==e.pointerId)return
     const [x,y]=delta(e)
     if(!reducedMotion()&&this.scene!=='focus'&&!drag.tap.classList.contains('lyricBox')){
       const mini=drag.tap.classList.contains('miniTrack')
       if(Math.abs(y)>Math.max(9,Math.abs(x))&&(mini?y<0:y>0)){
         el.style.setProperty('--pull',Math.min(el.clientHeight*.88,Math.abs(y))+'px')
         el.classList.add('pulling')
       }else endPull()
     }
     if(drag.tap.classList.contains('lyricBox')&&!songs[this.track].noLyrics&&Math.abs(y)>7&&Math.abs(y)>Math.abs(x)){
       if(!this.dragging)this.ignoreUntil=0
       this.dragging=true
       lines.classList.add('dragging')
       lines.style.transform='translateY('+(this.lineShift+y)+'px)'
     }
     if(Math.abs(x)>15||Math.abs(y)>15)el.setPointerCapture(e.pointerId)
   })
   el.addEventListener('pointerup',e=>{
     if(!drag||drag.id!==e.pointerId)return
     const [x,y]=delta(e),cls=drag.tap.classList;drag=null
     endPull()
     if(Math.abs(x)>15||Math.abs(y)>15)this.ignoreUntil=performance.now()+175
     if(this.dragging){
       this.dragging=false;lines.classList.remove('dragging')
       const nodes=Array.from(lines.children)
       if(!nodes[this.lastIndex]){this.syncLine(true);return}
       const center=nodes[this.lastIndex].offsetTop-y
       const best=nodes.reduce((a,b)=>Math.abs(a.offsetTop-center)<Math.abs(b.offsetTop-center)?a:b)
       if(Math.abs(y)>18)seekToLine(this,+best.dataset.value)
       this.lastIndex=-1;this.syncLine();return
     }
     if(cls.contains('miniTrack')&&y< -28)this.setScene('cover')
     else if(cls.contains('lyricBox')&&Math.abs(x)>48){
       if(this.scene==='focus')this.leaveFocus();else this.setScene('cover')
     }else if(cls.contains('album')&&Math.abs(x)>48&&Math.abs(x)>Math.abs(y))this.skip(x<0?1:-1)
     else if((cls.contains('topbar')||cls.contains('album'))&&y>50)this.setScene('base')
     else if(cls.contains('album')&&y< -50)this.setScene('lyrics')
   })
   el.addEventListener('pointercancel',()=>{
     endPull()
     drag=null;this.dragging=false;lines.classList.remove('dragging');this.syncLine(true)
   })
   this.$('.lyricBox').addEventListener('wheel',e=>{
     e.preventDefault()
     if(!songs[this.track].noLyrics&&e.deltaY&&performance.now()>(this.wheelTime||0)){
       const i=Math.max(0,Math.min(lines.children.length-1,this.lastIndex+Math.sign(e.deltaY)))
       this.action(lines.children[i]);this.wheelTime=performance.now()+210
     }
   },{passive:false})
 }
}
function mount(index){
 const shell=document.createElement('div')
 shell.className='shell'
 shell.append(document.querySelector('#phone').content.cloneNode(true))
 stage.append(shell)
 devices.push(new Lume(shell,index))
}
function layout(){
 if(wide){wide.syncLine(true);return}
 const w=innerWidth,h=innerHeight
 gallery=!nativePlayer&&!isMobileDevice&&w>=605&&h>=525
 const count=gallery&&w>=990?3:1
 document.body.classList.toggle('gallery',gallery)
 const gap=gallery?Math.min(w*.034,62):0
 const scale=Math.min((w-2*gap-(count-1)*gap)/(412*count),(h-2*Math.min(h*.058,64))/874,1.34)
 stage.style.setProperty('--space',gap+'px')
 stage.style.setProperty('--scale',scale)
 while(devices.length<count)mount(devices.length)
 for(const [i,d] of devices.entries()){
   let shell=d.el.parentElement
   shell.hidden=i>=count
   shell.style.width=gallery?412*scale+'px':''
   shell.style.height=gallery?874*scale+'px':''
   if(i>=count)d.running=false
   d.transport()
   d.syncLine(true)
 }
 if(score>=count)score=0
 if(!gallery)devices[0].theme()
}
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&wide)wide.leaveFocus()})
document.addEventListener('keydown',e=>{
 const d=wide||devices[score];if(!d)return
 if(e.key==='Escape'){d.back();return}
 if(e.target.closest('input,button')||d.dialog)return
 if(e.code==='Space'){e.preventDefault();d.toggle()}
 if(e.key==='ArrowLeft')d.skip(-1)
 if(e.key==='ArrowRight')d.skip(1)
})
async function start(){
 await cover.decode().catch(()=>{})
 layout()
 startViewport()
 startCloud()
 startDiscover()
 startShelf()
 if(local)followAudio(devices[0],performance.now())
 if(gallery&&location.hash!=='#home'){
   const preview=devices[1]||devices[0]
   preview.setScene('cover')
   preview.focus(true)
   preview.running=true
   preview.transport()
 }
 window.addEventListener('resize',nativePlayer?queueViewport:layout)
 setInterval(()=>{if(document.hidden)return;const now=performance.now();for(const d of devices)d.clock(now)},200)
}
start()
