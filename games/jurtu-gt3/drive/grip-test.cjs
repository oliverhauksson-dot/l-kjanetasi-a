const fs=require('fs'),assert=require('node:assert/strict')
const read=n=>fs.readFileSync(n+'.js','utf8')
eval(read('dynamics')+'\n'+read('strategy')+'\n'+read('cars').split('function modelSuffix')[0]+`
for(const [id,spec] of Object.entries(models)){
 for(const wet of [0,1]){
 const c=new Vehicle();c.spec=spec;c.u=32
 for(const w of c.wheels)w.base*=spec.mass/1280
 tuneVehicle(c,{compound:'Medium',bias:.57,wing:5,spring:100,tc:4,abs:4})
 c.wet=wet
 let peak=0,exit=0
 for(let i=0;i<650;i++){
  c.step({gas:1,brake:0,turn:i<425?1:0},()=>({height:0,mu:1.46}))
  peak=Math.max(peak,Math.abs(Math.atan2(c.v,c.u))*180/Math.PI)
  if(i===424)exit=c.u
 }
 assert(peak<(wet?7:3.5)&&exit>40&&c.h>.5&&c.h<1);
 console.log(id,wet?'wet':'dry','peak sideslip',peak.toFixed(2),'exit kph',Math.round(exit*3.6),'heading',c.h.toFixed(2))
 }
}
`)
