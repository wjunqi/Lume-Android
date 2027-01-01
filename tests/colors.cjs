const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const sandbox={window:{matchMedia:()=>({matches:false})},document:{documentElement:{classList:{toggle(){}}},addEventListener(){}}}
vm.createContext(sandbox)
const run=code=>vm.runInContext(code,sandbox)
run(fs.readFileSync('app/src/main/assets/material.js','utf8'))
function luminance(str){
  const rgb=str.slice(1).match(/../g).map(n=>parseInt(n,16)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4)
  return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]
}
for(const [hue,paper,layer,tint,tone,deep] of run('albumTones')){
  for(const [light,dark] of [[paper,tone],[paper,deep],[layer,deep],[tint,deep],['#ffffff',tone]]){
    const ratio=(luminance(light)+.05)/(luminance(dark)+.05)
    assert.ok(ratio>=4.5,hue+' '+light+' '+dark+' '+ratio)
  }
}
for(const [rgb,hue] of [['252,72,60',355],['234,186,67',44],['23,205,105',150],['185,185,185',212]]){
  assert.equal(run("albumScheme(['rgb("+rgb+")'])[0]"),hue)
}
console.log('OK: cover hue selection and text contrast in all ten color families')
