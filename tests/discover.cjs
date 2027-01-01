const fs=require('node:fs')
const vm=require('node:vm')
const assert=require('node:assert/strict')
const sandbox={window:{},console,localStorage:{getItem(){return null}},setTimeout,clearTimeout}
vm.createContext(sandbox)
for(const file of ['mobile','discover','words']){
  vm.runInContext(fs.readFileSync('app/src/main/assets/'+file+'.js','utf8'),sandbox)
}
const {sameSong,bestSong,ranked,lyricsData}=sandbox
const norm=vm.runInContext('norm',sandbox)
const track={title:'夏 日',artist:'示例 / 乙',duration:150000,album:'原版'}
const other={title:'夏日',artist:'甲',duration:150000}
assert.equal(norm('Ｔｅｓｔ！'),'test')
assert.ok(sameSong(track,{...track,title:'夏日',artist:'示例'}))
assert.ok(!sameSong(track,other))
assert.ok(!sameSong(track,{...track,duration:155000}))
assert.ok(!sameSong(track,{...track,title:'夏日（现场）'}))
assert.equal(bestSong(track,[other,{...track,id:1,timed:false},{...track,id:2,timed:true}]).id,2)
assert.equal(bestSong(track,[]),undefined)
const choices=[other,{...track,title:'新歌'},track]
const picks=ranked(choices,[track],20270101)
assert.equal(picks[0].title,'新歌')
assert.equal(picks[2].title,'夏 日')
assert.deepEqual(picks,ranked(choices,[track],20270101))
assert.equal(lyricsData('', 'test'),null)
const words=lyricsData('[00:10.00]二行\n[00:00]一行','test')
assert.equal(words.lines[0],'一行')
assert.equal(words.lines.length,3)
assert.equal(sandbox.nowLine({...words,dur:20},12),1)
const plain=lyricsData('纯文本\n下一行','test')
assert.equal(plain.plain,true)
assert.equal(sandbox.nowLine(plain,160),0)
console.log('OK: title, artist and duration matching, ranking, timed and untimed lyrics')
