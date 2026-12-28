const fs=require('fs'),assert=require('assert'),{dt,Vehicle}=require('./dynamics'),Timing=require('./race.js'),T=require('./three.min');
const read=n=>fs.readFileSync(n+'.js','utf8'),world=read('world'),play=read('play');
const clamp=(a,l,h)=>Math.max(l,Math.min(a,h)),scene=new T.Scene();
eval(read('route')+world.slice(world.indexOf('const N=route'),world.indexOf('function tiled'))+read('guide')+read('opponents')+play.slice(play.indexOf('function tick'),play.indexOf('function time'))+`
let guide=racingGuide(),phase='lights',lights=3,field,car,clock=0,started=false,progress=-20,lap=1,best=0,timer=new Timing(N);
function complete(){phase='results'}
for(let level of [.74,.91,1.04]){
 field=new Field(level,1,guide);
 for(let i=0;i<180*600&&!field.bots.every(o=>o.finish);i++)field.advance(field.player.s,field.player.b,0);
 console.log('Field',level,field.order().map(o=>o.name+':'+o.finish?.toFixed(1)));
 assert(field.bots.every(o=>o.finish));assert(new Set(field.bots.map(o=>o.finish)).size===7)
}
field=new Field(.91,2,guide);
let p=place(field.player.s,field.player.b);car=new Vehicle(p.x,p.y,p.h);progress=field.player.s/interval;near=wrap(progress);
for(let i=0;i<180*1000&&phase!=='results';i++){
 let t=track[(near+9)%N],dir=Math.atan2(t.x-car.x,t.y-car.y)-car.h;
 tick({gas:+(car.u<27),brake:0,turn:clamp(Math.atan2(Math.sin(dir),Math.cos(dir))*1.3-car.r*.11,-1,1),analog:true});
}
console.log(phase,field.time,field.order().indexOf(field.player)+1,timer.last);
assert.equal(phase,'results');assert(timer.last.splits.length===3);assert.equal(lap,3);assert(field.player.finish);assert(timer.record.length===N+1);
`)
