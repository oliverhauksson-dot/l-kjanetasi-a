const fs=require('fs'),assert=require('assert'),{dt}=require('./dynamics'),T=require('./three.min');
const read=n=>fs.readFileSync(n+'.js','utf8'),world=read('world');
const clamp=(a,l,h)=>Math.max(l,Math.min(a,h)),scene=new T.Scene();
for(const hash of ['','#harbour']){
 const location={hash};
 eval(read('route')+read('city')+world.slice(world.indexOf('const N=route'),world.indexOf('function tiled'))+read('guide')+read('opponents')+`
 const field=new Field(.91,8,racingGuide(),42);
 for (const o of field.bots){
  o.boxLap=4;o.stint=4;o.s=lengthM*4-800-o.id*24;o.v=70
 }
 for(let i=0;i<dt**-1*100;i++)field.advance(500,0,0);
 for(let o of field.bots){
  console.log(hash,o.id,o.s-lengthM*4,o.stops,o.b);
  assert(o.stops===1&&o.s>lengthM*4+230)
 }
 for(let i=0;i<N;i++){
  const a=track[i],b=track[wrap(i+1)];
  if(city)assert(Math.abs(Math.hypot(a.x-b.x,a.y-b.y)-2)<.002)
 }
 `)
}
