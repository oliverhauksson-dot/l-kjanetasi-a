// Heading is clockwise from north; each source is locked to its car, including off screen.
function rivalSound(listener,bot,p,cockpit){
 const dx=p.x-listener.x,dy=p.y-listener.y,dz=p.z-listener.z;
 const distance=Math.hypot(dx,dy,dz);
 if(distance>=140||bot.finish)return null;
 const d=Math.max(distance,1),x=dx/d,y=dy/d;
 const sin=Math.sin(listener.h),cos=Math.cos(listener.h),u=Math.sin(p.h),v=Math.cos(p.h);
 const along=x*sin+y*cos,side=x*cos-y*sin;
 const toward=listener.u*along+listener.v*side;
 const away=bot.v*(u*x+v*y)+bot.swerve*(v*x-u*y);
 const doppler=Math.max(.7,Math.min(1.42,(343+toward)/(343+away)));
 const rear=Math.max(0,x*u+y*v);
 const speed=bot.v*3.6,variation=1+(bot.id-3)*.009;
 const ratios=[80,116,153,192,231,bot.model==="aero"?364:bot.model==="vela"?334:302];
 let gear=0;
 while(gear<5&&speed>ratios[gear]*variation*.965)gear++;
 const throttle=bot.braking?.06:Math.min(1,Math.max(.14,.25+bot.accel*.12+bot.v*.006));
 const model=bot.model||'gt3',redline=model==='aero'?6750:model==='vela'?9400:8550;
 const rpm=Math.min(redline,Math.max((model==='aero'?820:990)+bot.id*18+throttle*1400,speed*redline/(ratios[gear]*variation)));
 const fade=Math.min(1,(140-distance)/54);
 const level=fade*(cockpit?.63:1)*(.82+.32*rear)*(.53+.54*throttle)/Math.sqrt(1+(distance/6.8)**2);
 const pan=Math.max(-.97,Math.min(.97,side*1.19));
 const cutoff=(cockpit?3200:7600)*(.64+.36*throttle)*(.76+.24*rear)/(1+distance*.026);
 const rush=Math.min(1,Math.hypot(bot.v*u-listener.u*sin,bot.v*v-listener.u*cos)/26);
 return {id:bot.id,model,level,pan,cutoff,rpm,gear,doppler,rush,throttle}
}
function trafficFrame(car,z,field,cockpit){
 if(!field)return [];
 const ear={x:car.x,y:car.y,z:z+1,h:car.h,u:car.u,v:car.v};
 const sources=[];
 for(const b of field.bots){
  if(b.finish)continue;
  const a=rivalSound(ear,b,place(b.s,b.b),cockpit);
  if(a)sources.push(a)
 }
 return sources
}
class TrafficMixer{
 constructor(rate,loops){
  this.rate=rate;this.loops=loops;this.seed=8712;
  this.cars=Array.from({length:8},(_,id)=>({id,phase:0,phase2:0,low:0,air:0,left:0,right:0,cut:0,gear:-1,
   targetL:0,targetR:0,rpm:0,pan:0,volume:0,model:"gt3",phases:loops.gt3.map(([rpm,data])=>Math.floor((id+.41)*data.length/8))}))
 }
 set(sources){
  for(let o of this.cars)o.targetL=o.targetR=0;
  let power=0;
  for(let a of sources)power+=a.level*a.level;
  const gain=.95/Math.sqrt(1+.34*power);
  for(let a of sources){
   let o=this.cars[a.id];
   const model=a.model||'gt3';
   if(o.model!==model){
    o.model=model;o.gear=-1;o.cut=0;
    o.phases=this.loops[model].map(([rpm,data])=>Math.floor((o.id+.41)*data.length/8))
   }
   if(o.gear>=0&&a.gear>o.gear&&o.left+o.right>.02)o.cut=.09;
   o.gear=a.gear;o.targetL=gain*a.level*Math.sqrt(1-a.pan);o.targetR=gain*a.level*Math.sqrt(1+a.pan);
   o.targetRPM=a.rpm*a.doppler;
   if(o.left+o.right<.001)o.rpm=o.targetRPM;
   o.coef=1-Math.exp(-6.283*a.cutoff/this.rate);
   o.rush=a.rush*a.doppler
  }
 }
 mix(left,right){
  const step=1/this.rate;
  for(let o of this.cars){
   if(o.left+o.right+o.targetR+o.targetL<.0001)continue;
   // Two adjacent RPM recordings blend as the driver accelerates.
   const loops=this.loops[o.model];
   let k=o.rpm<loops[1][0]?0:o.rpm<loops[2][0]?1:2;
   const [low,a]=loops[k],[high,b]=loops[k+1];
   let x=o.phases[k],y=o.phases[k+1];
   for(let i=0;i<left.length;i++){
    o.rpm+=(o.targetRPM-o.rpm)*step*34;
    let f=Math.min(1,Math.max(0,(o.rpm-low)/(high-low)));
    let j=x|0,l=y|0;
    let s=a[j]+(a[j+1]-a[j])*(x-j),t=b[l]+(b[l+1]-b[l])*(y-l);
    x+=24000*step*o.rpm/low;y+=24000*step*o.rpm/high;
    if(x>=a.length-1)x-=a.length-1;if(y>=b.length-1)y-=b.length-1;
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;
    let noise=this.seed/2147483648-1;
    o.air+=(noise-o.air)*step*7100;
    let cut=o.cut>0?1-.79*Math.sin(o.cut*34.9066):1;
    o.cut=Math.max(0,o.cut-step);
    let wave=((1-f)*s+f*t)*cut+.26*o.rush*o.air;
    o.low+=o.coef*(wave-o.low);
    o.left+=(o.targetL-o.left)*step*41;o.right+=(o.targetR-o.right)*step*41;
    left[i]+=o.low*o.left;right[i]+=o.low*o.right
   }
   o.phases[k]=x;o.phases[k+1]=y
  }
 }
}
// The engines of the other cars: loops of about a second at four speeds for each model, made by the V12 of the player's own car.
// The end of a loop runs over into its start, so that it can go round without a click.
function exhaustLoops(){
 const rate=24000,fade=1440,speeds={gt3:[1100,3000,5250,7600],vela:[1150,3300,6100,9100],aero:[920,2350,4300,6500]};
 return Object.fromEntries(Object.entries(speeds).map(([model,list])=>[model,list.map((rpm,k)=>{
  const synth=new V12(rate);synth.rpm=rpm;synth.seed=7111+k*391;
  synth.set({model,rpm,gear:2,cockpit:false,gas:[.13,.65,.85,1][k]});
  synth.fill(new Float32Array(10000));
  const n=Math.round(rate*120*Math.round(rpm/120)/rpm),a=new Float32Array(n+fade);synth.fill(a);
  for(let j=0;j<fade;j++){const mix=.5+.5*Math.cos(Math.PI*j/fade);a[j]=a[j]*(1-mix)+a[j+n]*mix}
  const pcm=a.slice(0,n+1);pcm[n]=pcm[0];return [rpm,pcm]
 })]))
}
if(typeof module!=='undefined')module.exports={rivalSound,TrafficMixer,exhaustLoops};
else Object.assign(globalThis,{TrafficMixer,exhaustLoops}); // For motor.js, which runs beside the page.
