class MotorAudio{
 constructor(ctx){
  this.ctx=ctx;this.main=ctx.createGain();this.main.gain.value=0;
  const comp=ctx.createDynamicsCompressor();comp.threshold.value=-12;comp.ratio.value=3;this.main.connect(comp);comp.connect(ctx.destination);
  this.command={rpm:970,gear:0,gas:0,cockpit:false};
  this.startV12();
  let buf=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),a=buf.getChannelData(0);
  for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;
  for(let [key,hz,type] of [['wind',430,'lowpass'],['tires',1550,'bandpass'],['gravel',280,'bandpass']]){
   let src=ctx.createBufferSource();src.buffer=buf;src.loop=true;this[key]=this.connect(src,hz,type);
   this[key].filter.Q.value=key==='tires'?5:1
  }
  this.rumble=ctx.createOscillator();this.rumble.type='triangle';this.curb=this.connect(this.rumble,200,'lowpass')
 }
 async startV12(){
  let ctx=this.ctx;
  try{
   for(const file of ['v12','traffic','motor'])await ctx.audioWorklet.addModule(fileURL(file+'.js'));
   this.node=new AudioWorkletNode(ctx,'gt-motor',{numberOfInputs:0,outputChannelCount:[2]});
   this.node.port.postMessage(this.command);
  }catch{
   // A browser without AudioWorklet makes the same sound on the page.
   const engine=new V12(ctx.sampleRate),traffic=new TrafficMixer(ctx.sampleRate,exhaustLoops());
   this.node=ctx.createScriptProcessor(1024,0,2);
   this.node.onaudioprocess=e=>{engine.set(this.command);let l=e.outputBuffer.getChannelData(0),r=e.outputBuffer.getChannelData(1);engine.fill(l);r.set(l);traffic.set(this.command.sources||[]);traffic.mix(l,r)}
  }
  this.node.connect(this.main)
 }
 connect(src,hz,type){
  let filter=this.ctx.createBiquadFilter(),gain=this.ctx.createGain();filter.type=type;filter.frequency.value=hz;gain.gain.value=0;
  src.connect(filter);filter.connect(gain);gain.connect(this.main);src.start();return {filter,gain:gain.gain}
 }
 update(car,rpm,gear,cockpit,silent,sources=[],trackside=false){
  let now=this.ctx.currentTime,s=Math.abs(car.u);
  const set=(p,v,d=.036)=>p.setTargetAtTime(v,now,d);
  const model=activeBody,redline=models[model].redline;
  if(trackside)s=0;
  this.command={model,trackside,limiter:!!car.limited,redline,rpm:Math.max((model==='aero'?810:960)+car.gas*1600,Math.min(redline,rpm*redline)),gear:Number(gear)||0,gas:car.gas,cockpit,sources};
  if(this.node?.port)this.node.port.postMessage(this.command);
  set(this.main.gain,silent?0:.76,.065);
  set(this.wind.gain,Math.min(.38,(s/80)**2*(cockpit?.17:.35)));
  set(this.tires.gain,trackside?0:Math.min(.27,Math.max(0,car.slip-.075)*1.45));
  set(this.tires.filter.frequency,1270+s*7);
  set(this.gravel.gain,car.dirt?Math.min(.4,s*.017):0);
  set(this.rumble.frequency,30+1.7*s);
  set(this.curb.gain,!trackside&&car.wheels.some(w=>w.bump>.013)&&!car.dirt?Math.min(.17,s*.008):0,.012)
 }
}

// Short, single-shot revs share the driving engine's firing order and exhaust model.
function previewRev(ctx,model){
 const rate=24000,buffer=ctx.createBuffer(1,rate*2.4,rate),out=buffer.getChannelData(0);
 const engine=new V12(rate),redline=models[model].redline,idle=model==='aero'?810:970;
 engine.rpm=idle;
 for(let i=0;i<out.length;i+=400){
  const t=i/rate,rise=model==='aero'?1.05:model==='vela'?.84:.94;
  const up=Math.min(1,Math.max(0,(t-.07)/rise)),lift=Math.max(0,t-rise-.19);
  const rpm=idle+(redline-idle)*(1-(1-up)**1.32)*Math.exp(-2.4*lift);
  engine.set({model,redline,rpm,gear:0,gas:t>.07&&!lift?1:.02,limiter:up===1&&!lift,cockpit:false});
  engine.fill(out.subarray(i,i+400))
 }
 return buffer
}
