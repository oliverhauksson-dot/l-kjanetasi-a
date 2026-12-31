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
  this.rate=rate;this.loops=loops;this.seed=8712;this.air=0;this.hiss=new Float32Array(128);
  this.cars=Array.from({length:8},(_,id)=>({id,low:0,left:0,right:0,cut:0,gear:-1,
   targetL:0,targetR:0,rpm:0,model:"gt3",targetRPM:0,coef:0,rush:0,phases:loops.gt3.map(([rpm,data])=>Math.floor((id+.41)*data.length/8))}))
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
  const n=left.length,step=1/this.rate,speed=24000*step,hiss=this.hiss.length===n?this.hiss:this.hiss=new Float32Array(n);
  // One hiss of wind for all cars. Each of them starts at another place in it.
  let seed=this.seed|0,air=this.air;
  for(let i=0;i<n;i++){seed=Math.imul(seed,1664525)+1013904223|0;air+=(seed/2147483648-air)*step*7100;hiss[i]=air}
  this.seed=seed;this.air=air;
  for(const o of this.cars){
   if(o.left+o.right+o.targetR+o.targetL<.0001)continue;
   // Two adjacent RPM recordings blend as the driver accelerates.
   const loops=this.loops[o.model];
   const k=o.rpm<loops[1][0]?0:o.rpm<loops[2][0]?1:2;
   const [slow,a]=loops[k],[fast,b]=loops[k+1],endA=a.length-1,endB=b.length-1,part=1/(fast-slow);
   const goal=o.targetRPM,coef=o.coef,wind=.26*o.rush,goalL=o.targetL,goalR=o.targetR,glide=step*34,fade=step*41,stepA=speed/slow,stepB=speed/fast;
   let x=o.phases[k],y=o.phases[k+1],rpm=o.rpm,cut=o.cut,low=o.low,l=o.left,r=o.right,h=o.id*17%n;
   for(let i=0;i<n;i++){
    rpm+=(goal-rpm)*glide;
    let f=(rpm-slow)*part;if(f<0)f=0;else if(f>1)f=1;
    const p=x|0,q=y|0,s=a[p]+(a[p+1]-a[p])*(x-p),t=b[q]+(b[q+1]-b[q])*(y-q);
    x+=stepA*rpm;y+=stepB*rpm;if(x>=endA)x-=endA;if(y>=endB)y-=endB;
    let wave=s+f*(t-s);
    if(cut>0){wave*=1-.79*Math.sin(cut*34.9066);cut-=step}
    low+=coef*(wave+wind*hiss[h]-low);if(++h===n)h=0;
    l+=(goalL-l)*fade;r+=(goalR-r)*fade;
    left[i]+=low*l;right[i]+=low*r
   }
   o.phases[k]=x;o.phases[k+1]=y;o.rpm=rpm;o.cut=Math.max(0,cut);o.low=low;o.left=l;o.right=r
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
