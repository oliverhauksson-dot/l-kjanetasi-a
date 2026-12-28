const fs=require('fs'),assert=require('assert'),{Vehicle,dt}=require('./dynamics');
const road=mu=>()=>({height:0,mu});
function stop(mu){
 const v=new Vehicle();v.u=100/3.6;
 for(let i=0;i<1800&&v.u>.05;i++)v.step({gas:0,brake:1,turn:0},road(mu));
 assert(v.u<.05);return v.y
}
let dry=stop(1.46),grass=stop(.52);console.log({dry,grass});assert(grass>dry*1.7);
let a=new Vehicle();a.u=38;
for(let i=0;i<320;i++)a.step({gas:0,turn:1,brake:0},road(1.46));
assert(a.h>.3&&a.h<1.1&&a.roll>0&&a.wheels[0].load>a.wheels[1].load);
a=new Vehicle();for(let i=0;i<500;i++)a.step({gas:1,turn:0,brake:0},road(1.46));
assert(a.pitch>0&&a.u>18);a.step({gas:0,turn:0,brake:1},(x,y)=>({height:x<0?.03:0,mu:1.4}));
assert(a.wheels[0].travel>a.wheels[1].travel);
const T=require('./three.min'),V=(...a)=>new T.Vector3(...a),clamp=(a,l,h)=>Math.max(l,Math.min(a,h));
let world=fs.readFileSync('world.js','utf8'),play=fs.readFileSync('play.js','utf8');
eval(fs.readFileSync('route.js','utf8')+world.slice(world.indexOf('const N=route'),world.indexOf('function tiled'))+
"let phase='drive',field=null,timer=new (require('./race.js'))(N),car=new Vehicle(0,0,track[0].h),started=false,clock=0,lap=1,progress=0,best=0;"+
play.slice(play.indexOf('function tick'),play.indexOf('function time'))+`
let off=0;
for(let i=0;i<180*550 && lap===1;i++){
 let t=track[(near+9)%N],dir=Math.atan2(t.x-car.x,t.y-car.y)-car.h;
 let turn=clamp(Math.atan2(Math.sin(dir),Math.cos(dir))*1.3-car.r*.11,-1,1);
 tick({gas:+(car.u<25),brake:0,turn,analog:true});
 if(car.dirt)off++;
}
console.log({lap,best,off,lengthM});assert(lap===2&&off===0)
`)
{
 const keys=new Set(),navigator={getGamepads:()=>[]},car=new Vehicle();
 eval(play.slice(play.indexOf('const held='),play.indexOf('function tick'))+`
 function hold(key,n){
  keys.clear();if(key)keys.add(key);
  for(let i=0;i<n;i++)car.step(input(),road(1.46))
 }
 hold('KeyX',100);assert.equal(car.u,0);
 hold('KeyW',320);assert(car.u>10);
 hold('KeyS',60);assert(car.u>0&&car.brake>.9);
 hold('KeyS',360);assert(car.u< -1);
 hold('',90);assert(car.u<0&&car.gas===0);
 hold('KeyW',500);assert(car.u>0);
 hold('Space',500);assert.equal(car.u,0);
 hold('KeyS',90);assert(car.u<0);
 console.log('Brake and reverse controls passed')
 `)
}
