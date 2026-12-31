const demos=[
 ['潮汐来信','林屿','蓝色时刻',246,
 '把月光折好|放进空的汽水瓶|退潮以后的沙滩|还留着你的脚印|海鸟越过防波堤|带走最后一片云|我坐在这里|等一场迟来的雨|远处的灯塔亮了|照着无人的甲板|日落沉进海岸线|浪花在脚边搁浅|风把昨天吹得很远|我站在潮汐之间|听见你寄来的夏天|一半是咸的海风|一半是你的笑脸|等下一班船靠岸|再和你走一遍|那条蓝色的街'],
 ['白昼花园','夏知南','温室',218,
 '醒来时窗帘还在飘|阳光踩过旧地板|白色花园慢慢舒展|柔软得像你的手腕|有只蝴蝶停在杯沿|像一张会飞的卡片|你轻轻读出我的名字|午后的钟才转了一圈|我不再数着日子|只等一朵花开|让这一瞬的明亮|落在你的指尖|小猫在窗边打盹|睫毛也跟着摇晃|我们坐在藤椅上|把影子藏进书页'],
 ['Somewhere Still','Evan North','Out of Frame',232,
 'A coat on a chair|Half of the sky|A train with no one inside|Passing me by|I lost my words|Out on the hill|If you hear them|Keep them somewhere still|A hand on the glass|A face in the blue|The room turns slowly|Back into you|When the morning breaks|Open the door|Leave the light on|A little bit more'],
 ['风经过的山坡','青石与苔','山野来信',201,
 '风经过的山坡|有一棵很慢的树|把童年刻进年轮|把天空还给白鹭|你提着空空的竹篮|装满鸟鸣和露珠|我沿着溪流往上走|遇见来时的路|走吧走吧|草叶擦过脚踝|走吧走吧|云落进了口袋|走到树影变长|走到晚霞盛开|走到第一颗星星|在屋檐上醒来'],
 ['落日航线','橘子海岸线','日光以西',254,
 '黄昏是一张车票|背面写着你的岛|远方汽笛一声响|橙色爬上了桅杆|我抬头看见海面|有条小小的航线|日落时分向西开|把烦恼留在站台|我们还有多少天|可以这样无所事事|等暮色漫过肩膀|等你把头发放下来|灯火隔着海湾|像另一片星空|我跟着那一点光|慢慢靠岸'],
 ['Blue Hour','Mira Vale','Wings',227,
 'Clouds spill over|The edge of the bay|Nothing to hold us|Here for the day|A gull in the wind|A flash of the sea|I watch you watching|The blue find me|Give me an hour|Before the night|One little hour|In borrowed light|High above the city|Low over the pier|The sky is a letter|I open it here'],
 ['下一站，夜色','迟野','末班车',196,
 '玻璃映着另一座城|有人开灯有人转身|车窗外面那些红点|连成了省略的时间|我把耳机分你一边|听晚风穿过高架桥|下一站是夜色|在我们掌心停靠|不必问往哪里去|不必赶最后一班车|路过凌晨的花店|还亮着一盏黄色的灯|它也在等谁吗|像我等着你一样'],
 ['深红','余曼','花的侧面',263,
 '你穿过旋转的门|带来一阵很轻的风|空房间有了回声|暮色也变成深红|唱针落下的刹那|我们都忘了开口|一束光打在墙上|花影在原地游走|我想记住这夜晚|记住它安静的部分|记住你衬衣袖口|沾着的一粒灰尘|我们就这样坐着|听远方雨声渐浓'],
 ['海风留白','林屿','蓝色时刻',239,
 '在白墙上开一扇窗|就能看见蔚蓝远方|风从拱门下经过|浪从很远处传来|把长长的午后|涂成浅浅的蓝|留一小块空白|等你回来填满|天空一点点变窄|海却慢慢涨起来|我们坐在台阶上|分享一整个夏天|等风把白帆吹远|等回声打个转']
].map(([title,artist,album,dur,verse],id)=>{
 const lines=verse.split('|')
 return {title,artist,album,dur,id,lines:[...lines,...lines.slice(Math.floor(lines.length*.4)),...lines.slice(-6)]}
})
const songs=local?records.map(toSong):demos
const ids=songs.map(s=>s.id)
const mixes=local?grouping():[['沿海公路',[0,4,8,5]],['光落在窗边',[1,3,5,8]],['夜行列车',[6,2,7]]]
const stamp=v=>Math.floor(v/60)+':'+String(Math.floor(v%60)).padStart(2,'0')
const artClass=i=>'art a'+(i%9)+' song'+i
const art=i=>'<span class="'+artClass(i)+'"></span>'
const names=(i,current=false)=>'<span class="names"><b>'+(current?wave:'')+escapeText(songs[i].title)+'</b><small>'+escapeText(songs[i].artist)+'</small></span>'
const palettes=new Map()
const cover=document.querySelector('#art')
installTheme()
function texture(){
 const c=document.createElement('canvas')
 c.width=c.height=128
 const ctx=c.getContext('2d'),img=ctx.createImageData(128,128)
 for(let k=0;k<img.data.length;k+=4){
  img.data[k]=img.data[k+1]=img.data[k+2]=Math.random()*255
  img.data[k+3]=255
 }
 ctx.putImageData(img,0,0)
 document.documentElement.style.setProperty('--grain','url('+c.toDataURL()+')')
 for(let k=3;k<img.data.length;k+=4)img.data[k]=Math.random()*30
 ctx.putImageData(img,0,0)
 document.documentElement.style.setProperty('--frostNoise','url('+c.toDataURL()+')')
}
texture()
// Sample five regions of the selected cover. Limit brightness for white controls.
function palette(i,img=null){
 if(palettes.has(i))return palettes.get(i)
 const c=document.createElement('canvas')
 c.width=c.height=32
 const ctx=c.getContext('2d'),sz=cover.naturalWidth/3
 if(img)ctx.drawImage(img,0,0,32,32)
 else ctx.drawImage(cover,sz*(i%3)+3,sz*(Math.floor(i/3)%3)+3,sz-6,sz-6,0,0,32,32)
 const sample=(x,y,w,h,ceiling,sat)=>{
   const v=ctx.getImageData(x,y,w,h).data
   const rgb=[0,0,0]
   for(let n=0;n<v.length;n+=4)for(let j=0;j<3;j++)rgb[j]+=v[n+j]/(w*h)
   const light=(rgb[0]*.25+rgb[1]*.63+rgb[2]*.12)
   const f=Math.min(ceiling/Math.max(light,1),1.13)
   return 'rgb('+rgb.map(a=>Math.max(0,Math.min(255,Math.round((light+(a-light)*sat)*f+6)))).join(',')+')'
 }
 const colors=[sample(1,5,13,7,143,1.4),sample(19,2,12,6,177,1.56),sample(3,11,23,9,119,1.6),sample(1,18,19,7,92,1.78),sample(20,19,12,8,86,1.65)]
 if(img||!songs[i].cover)palettes.set(i,colors)
 return colors
}
