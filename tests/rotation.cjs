const fs=require('node:fs')
const vm=require('node:vm')
const assert=require('node:assert/strict')

const turns=[]
const classes=new Set()
const device={
  scene:'lyrics',page:'home',running:true,dialog:'',
  focus(auto){
    assert.equal(auto,true)
    sandbox.wide=this
    this.scene='focus'
  },
  leaveFocus(auto){
    assert.equal(auto,true)
    sandbox.wide=null
    this.scene='lyrics'
    classes.delete('sideways')
  }
}
let frame,timer
const sandbox={
  devices:[device],wide:null,window:{},innerWidth:390,innerHeight:844,
  nativePlayer:{screen:value=>turns.push(value)},
  requestAnimationFrame:fn=>{frame=fn;return 1},
  setTimeout:fn=>{timer=fn;return 1},
  clearTimeout:()=>{timer=null},
  document:{
    documentElement:{style:{setProperty(){}}},
    body:{classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k)}}
  }
}
vm.createContext(sandbox)
vm.runInContext(fs.readFileSync('app/src/main/assets/viewport.js','utf8'),sandbox)
function rotate(landscape,w=landscape?844:390,h=landscape?390:844){
  sandbox.innerWidth=w
  sandbox.innerHeight=h
  sandbox.window.lumeViewport({landscape})
  frame()
}
rotate(false,390,325)
assert.equal(device.scene,'lyrics','opening keyboard must not rotate the player')
for(let i=0;i<6;i++){
  rotate(true)
  assert.equal(device.scene,'focus')
  rotate(false)
  assert.equal(device.scene,'lyrics')
}
assert.deepEqual(turns,[],'automatic turns never request a second rotation')
sandbox.requestTurn(device,true)
assert.equal(device.scene,'lyrics')
rotate(true,390,844)
assert.equal(device.scene,'lyrics','wait until the WebView layout matches the config')
rotate(true)
assert.equal(device.scene,'focus')
assert.equal(timer,null)
sandbox.requestTurn(device,false)
rotate(false)
assert.equal(device.scene,'lyrics')
assert.deepEqual(turns,[true,false])
sandbox.requestTurn(device,true)
timer()
assert.ok(classes.has('sideways'))
assert.equal(device.scene,'focus')
rotate(true)
assert.equal(classes.size,0)
rotate(false)
assert.equal(device.scene,'lyrics')
console.log('OK: automatic rotation, keyboard, viewport races and manual fallback')
