'use strict'
let onlineWords=stored('lume.autoLyric',false),extraWords=stored('lume.extraLyric',false)
let folderWords=!!nativePlayer?.hasFolder?.()
let wordRequest=0,wordTimer=0
const lyricCache=new Map()
function lyricsData(text,source){
  if(typeof text!=='string'||!text.trim())return null
  const rows=parseLrc(text)
  const lines=rows.length?rows.map(x=>x[1]):text.split(/\r?\n/).map(x=>x.trim().slice(0,180)).filter(x=>x&&!/^\[[a-z]+:/i.test(x)).slice(0,2500)
  if(!lines.length)return null
  while(lines.length<3)lines.push(' ')
  return {source,lines,times:rows.length?rows.map(x=>x[0]):null,plain:!rows.length,cursor:0,noLyrics:false}
}
function wordPreview(d,s,at){
  const preview=d.$('.linePreview')
  const msg=s.noLyrics?(s.pending?'正在匹配歌词…':s.message||'轻点封面查看歌词'):s.lines[at]
  if(preview.textContent!==msg)preview.textContent=msg
}
function emptyLyrics(d,s){
  const box=d.$('.lyricsEmpty')
  box.hidden=!s.noLyrics
  d.$('.lyricLines').hidden=!!s.noLyrics
  d.$('.lyricModes').classList.toggle('emptyWords',!!s.noLyrics)
  if(!s.noLyrics)return
  box.querySelector('b').textContent=s.pending?'正在匹配歌词':s.message||'自动匹配歌词'
  box.querySelector('small').textContent=s.pending?'匹配后会自动显示':s.detail||'开启一次，之后切歌自动查找'
  box.querySelector('button').textContent=onlineWords||folderWords?'歌词设置与重试':'开启自动匹配'
}
function wordsSheet(d){
  const song=songs[d.track]
  const row=(act,text,on)=>'<button class="wordSwitch" data-act="'+act+'" role="switch" aria-checked="'+on+'">'+text+'<i></i></button>'
  const option=(act,text,ic)=>'<button class="option" data-act="'+act+'">'+icon(ic)+text+'</button>'
  const active=song.id===cloudId||local
  let out='<h2>歌词设置</h2>'
  if(active)out+='<p class="sourceNote">'+escapeText(song.source||song.message||(song.pending?'正在匹配歌词':'暂未匹配歌词'))+(song.plain?' · 纯文本，需手动翻页':'')+'</p>'
  out+=row('autoWords','网易云自动匹配',onlineWords)
  out+='<p>开启后，仅在需要时用当前歌名和歌手查询网易云公开歌词。无需账号密钥。</p>'
  if(onlineWords)out+=row('extraWords','同时使用 LRCLIB',extraWords)+'<p>网易云缺少同步歌词时，向 lrclib.net 发送歌名和歌手补查。</p>'
  if(active&&(onlineWords||folderWords))out+=option('retryWords','重新匹配本曲','search')
  out+=option('folderWords',folderWords?'更换歌词文件夹':'选择歌词文件夹','album')
  out+='<p>自动匹配所选目录中的「歌手 - 歌名.lrc」或「歌名.lrc」。无需逐首导入。</p>'
  if(folderWords)out+=option('removeFolder','断开歌词文件夹','close')
  if(active)out+=option('importLrc','单独为这首歌指定 LRC','lyrics')
  return out
}
function wordAction(d,cmd){
  switch(cmd){
    case 'words':d.show('words');break
    case 'autoWords':case 'extraWords':
      if(cmd==='autoWords'){onlineWords=!onlineWords;save('lume.autoLyric',onlineWords)}
      else{extraWords=!extraWords;save('lume.extraLyric',extraWords)}
      lyricCache.clear()
      d.close();loadWords(d,true)
      d.notice((cmd==='autoWords'?onlineWords:extraWords)?'已开启，切歌时自动匹配':'已关闭')
      break
    case 'retryWords':d.close();loadWords(d,true);break
    case 'folderWords':case 'removeFolder':d.close();nativePlayer.folder(cmd==='folderWords');break
    default:return false
  }
  return true
}
window.lumeFolder=enabled=>{
  folderWords=enabled
  lyricCache.clear()
  const d=devices[0]
  loadWords(d,true)
  d.notice(enabled?'已连接歌词文件夹':'已断开歌词文件夹')
}
function loadWords(d,force=false){
  const seq=++wordRequest
  clearTimeout(wordTimer)
  if(d.track!==cloudId&&!local)return
  const id=d.track,r=id===cloudId?cloudStatus.track:records[id]
  if(!r)return
  const cacheKey=JSON.stringify([id,r.key,r.duration])
  const base=toSong(r,id)
  const valid=()=>seq===wordRequest&&id===d.track
  function show(value){
    if(!valid())return
    const next=songs[id]={...base,...value}
    if(next.noLyrics)next.lines=[r.title,next.pending?'正在匹配歌词…':next.message||'轻点开启自动匹配',r.artist]
    if(d.scene==='lyrics'){
      if(next.noLyrics&&d.reading)d.setReading(false,true)
      d.renderLyrics()
      if(d.reading)d.setReading(true)
    }
    d.lastIndex=-1
    d.syncLine(true)
    if(d.dialog==='words')d.show('words')
  }
  if(!base.noLyrics){show(base);if(force)d.notice('优先使用单独指定的歌词');return}
  const shared=lyricsData(r.shared,'网易云媒体服务')
  if(shared&&!shared.plain){show(shared);return}
  if(!force&&lyricCache.has(cacheKey)){show(lyricCache.get(cacheKey));return}
  if(!onlineWords&&!folderWords){show(shared||{});return}
  show(shared||{pending:true})
  wordTimer=setTimeout(async()=>{
    if(!valid())return
    let fallback=shared,failed=false,instrumental=false
    const title=r.title,artist=r.artist
    function accept(value){
      if(!value)return false
      if(value.plain){fallback=fallback||value;return false}
      if(lyricCache.size>=20)lyricCache.delete(lyricCache.keys().next().value)
      lyricCache.set(cacheKey,value)
      show(value);return true
    }
    if(folderWords){
      const folder=await query('folder',{title,artist})
      if(!valid())return
      if(!folder)failed=true
      if(accept(lyricsData(folder?.text,'本地歌词文件夹')))return
    }
    if(onlineWords){
      const first=artist.split(/\s*[/、,，&]\s*/)[0]
      const known=first&&!['未知歌手','网易云音乐'].includes(first)
      const hits=await query('match',{title:known?title+' '+first:title})
      if(!valid())return
      if(!hits)failed=true
      let match=bestSong(r,hits)
      if(!known&&hits&&r.duration){
        const exact=hits.filter(t=>norm(t.title)===norm(title)&&Math.abs(t.duration-r.duration)<1500)
        if(exact.length===1)match=exact[0]
      }
      if(match){
        const data=await query('words',{id:match.id})
        if(!valid())return
        if(!data)failed=true
        instrumental=!!data?.instrumental
        if(accept(lyricsData(data?.text,'网易云公开歌词')))return
      }
      if(extraWords&&known&&!instrumental){
        const results=await query('lrclib',{title,artist:first})
        if(!valid())return
        if(!results)failed=true
        if(accept(lyricsData(bestSong(r,results)?.text,'LRCLIB')))return
      }
    }
    if(!valid())return
    if(fallback){show(fallback);return}
    if(instrumental)show({message:'纯音乐',detail:'此版本没有演唱歌词'})
    else if(failed)show({message:'歌词暂时加载失败',detail:'请检查网络或文件夹权限后重试'})
    else show({message:'暂未匹配到歌词',detail:onlineWords&&!extraWords?'可开启 LRCLIB 补查或选择歌词文件夹':'未找到歌名、歌手与时长相符的歌词'})
  },force?0:420)
}
