const fs=require('fs'),assert=require('node:assert/strict')
const source=n=>fs.readFileSync(n+'.js','utf8')
eval(source('dynamics')+'\n'+source('strategy')+`
const separation=(a,b)=>a-b;
const setup={wing:5,spring:100,tc:4,abs:4,bias:.57,compound:'Medium'};
let road=()=>({height:0,mu:1.46});
function carAt(v,props={}){
 let c=new Vehicle();tuneVehicle(c,{...setup,...props});c.u=v;return c
}
function simulate(c,brake,gas,duration=1){
 for(let i=0;i<180*duration;i++)c.step({gas,brake,turn:0},road);
 return c
}
const leader={s:22,b:.2,v:56},c=carAt(56);
c.draft=draftAt({s:0,b:0,v:56},[leader]);
assert(c.draft>.5);assert.equal(draftAt({s:0,b:5,v:56},[leader]),0);
assert(simulate(c,0,1).u>simulate(carAt(56),0,1).u);
let broken=carAt(45);broken.damage=.8;assert(simulate(broken,0,1).u<simulate(carAt(45),0,1).u);
let rain=carAt(40),wet=carAt(40,{compound:'Wet'});rain.wet=wet.wet=1;
assert(simulate(rain,1,0).u>simulate(wet,1,0).u);
let soft=simulate(carAt(44,{compound:'Soft'}),0,1,10),hard=simulate(carAt(44,{compound:'Hard'}),0,1,10);
assert(soft.wheels[2].wear>hard.wheels[2].wear);assert(soft.wheels[2].temp!==78);
assert(simulate(carAt(65,{wing:1}),0,0).u>simulate(carAt(65,{wing:9}),0,0).u);
assert(climate('Changing','Day cycle',100).rain>.95);assert(climate('Changing','Day cycle',165).sun<.01);
console.log('Slipstream, wet braking, damage, tire heat/wear, aero and dynamic conditions passed.')
`)
