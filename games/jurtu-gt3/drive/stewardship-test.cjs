const assert=require('node:assert/strict'),fs=require('node:fs');
const read=n=>fs.readFileSync(n+'.js','utf8');
eval(read('dynamics')+read('strategy')+read('steward')+`
let field={player:{s:0},bots:[{s:4,v:20,id:0}],cars:[{s:0},{s:4}]};
const near=0,wrap=i=>i,track=[{h:0}],separation=(x,y)=>x-y;
track[15]={h:.5};
let c=new Vehicle(),s={t:0,rain:0},logs=[];
c.spec={power:385,mass:1280};
tuneVehicle(c,{compound:'Medium'});
let d=new Steward(c,60,(...a)=>logs.push(a[0]));
const inp={gas:1,turn:0,brake:0};
c.u=51;c.gas=1;
const step=(n,b,lane)=>{for(let i=0;i<n;i++){s.t+=dt;d.step(c,s,inp,b,lane)}};
step(200,0,false);assert(c.fuel<60&&c.runningMass<1324.7);
step(200,10,true);assert.equal(d.penalty,5);
step(210,10,false);assert.equal(d.penalty,10);
d.crash(c,s,20);step(10,0,false);assert(field.yellow&&field.safety>0&&c.wheels.some(w=>w.flat));
field.bots[0].s=-5;step(30,0,false);assert.equal(d.penalty,15);
c.damage=.65;d.crash(c,s,10);assert(c.transmission);
c.brakeTemp=850;c.heat=130;step(2,0,false);assert(c.fade<.7&&c.limp<.6);
d.service(c);assert.equal(c.fuel,60);assert(!c.transmission&&c.wheels.every(w=>!w.flat));
step(4300,0,false);assert(!field.yellow);
console.log('Fuel, heat, fade, gearbox, puncture, repairs, safety car, green restart and 3 penalties passed.')
`)
