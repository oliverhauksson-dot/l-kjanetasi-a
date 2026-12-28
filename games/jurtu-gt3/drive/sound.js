class MotorAudio{
 constructor(ctx){
  this.ctx=ctx;this.main=ctx.createGain();this.main.gain.value=0;
  const comp=ctx.createDynamicsCompressor();comp.threshold.value=-12;comp.ratio.value=3;this.main.connect(comp);comp.connect(ctx.destination);
  this.command={rpm:970,gear:0,gas:0,cockpit:false};
  this.samples=decodeExhaust();this.startV12();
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
  const code=V12.toString()+"\n"+TrafficMixer.toString()+`
   class Engine extends AudioWorkletProcessor{
    constructor(options){
     super();this.engine=new V12(sampleRate);
     this.traffic=new TrafficMixer(sampleRate,options.processorOptions.samples);
     this.port.onmessage=e=>{this.engine.set(e.data);this.traffic.set(e.data.sources||[])}
    }
    process(inputs,outputs){const [l,r]=outputs[0];this.engine.fill(l);r.set(l);this.traffic.mix(l,r);return true}
   }
   registerProcessor('gt-motor',Engine)`;
  const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
  try{
   try{await ctx.audioWorklet.addModule(url)}
   catch{await ctx.audioWorklet.addModule('data:text/javascript;charset=utf-8,'+encodeURIComponent(code))}
   this.node=new AudioWorkletNode(ctx,'gt-motor',{numberOfInputs:0,outputChannelCount:[2],processorOptions:{samples:this.samples}});
   this.node.port.postMessage(this.command);
  }catch{
   // Local files on browsers without AudioWorklet use the same synthesizer.
   const engine=new V12(ctx.sampleRate),traffic=new TrafficMixer(ctx.sampleRate,this.samples);
   this.node=ctx.createScriptProcessor(1024,0,2);
   this.node.onaudioprocess=e=>{engine.set(this.command);let l=e.outputBuffer.getChannelData(0),r=e.outputBuffer.getChannelData(1);engine.fill(l);r.set(l);traffic.set(this.command.sources||[]);traffic.mix(l,r)}
  }finally{URL.revokeObjectURL(url)}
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
function pickerAudio(panel){
 const bank=new Map(),hint=$('revHint');
 let ctx,playing,waiting,timer,closed=false;
 const help='Hover for lights and sound. Drag to rotate.';
 function stop(){
  clearTimeout(timer);waiting=null;
  if(!playing)return;
  const {gain,src,card}=playing,now=ctx.currentTime;
  playing=null;card.classList.remove('revving');
  gain.gain.cancelScheduledValues(now);
  gain.gain.setTargetAtTime(0,now,.018);src.stop(now+.09)
 }
 function play(card){
  if(closed||panel.hidden||muted||waiting!==card||ctx.state!=='running')return;
  waiting=null;hint.textContent=help;
  const id=card.dataset.car;
  if(!bank.has(id))bank.set(id,previewRev(ctx,id));
  const src=ctx.createBufferSource(),gain=ctx.createGain(),now=ctx.currentTime;
  src.buffer=bank.get(id);src.connect(gain);gain.connect(ctx.destination);
  gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.55,now+.035);
  gain.gain.setValueAtTime(.55,now+1.77);gain.gain.linearRampToValueAtTime(0,now+src.buffer.duration);
  playing={card,src,gain};card.classList.add('revving');
  src.onended=()=>{
   if(playing?.src===src){playing=null;card.classList.remove('revving')}
   src.disconnect();gain.disconnect()
  };
  src.start()
 }
 function request(card,direct=false){
  if(closed||panel.hidden||muted||!window.AudioContext)return;
  if(!direct&&(playing?.card===card||waiting===card))return;
  stop();waiting=card;
  const start=()=>{
   ctx??=new AudioContext();
   if(ctx.state==='running')play(card);
   else{
    hint.textContent='Click a speaker once to enable engine sounds, then hover.';
    ctx.resume().then(()=>play(card)).catch(()=>{})
   }
  };
  if(direct)start();else timer=setTimeout(start,85)
 }
 function bind(tile,card,speaker){
  if(muted||!window.AudioContext){speaker.hidden=true;hint.textContent='Hover for lights. Drag to rotate.';return}
  tile.onpointerenter=e=>{if(e.pointerType!=='touch')request(card)};
  tile.onpointerleave=e=>{if(e.pointerType!=='touch'&&(waiting===card||playing?.card===card))stop()};
  card.onfocus=()=>{if(card.matches(':focus-visible'))request(card)};
  card.onblur=()=>{if(waiting===card||playing?.card===card)stop()};
  speaker.onclick=()=>request(card,true)
 }
 window.addEventListener('blur',stop);
 function close(){
  if(closed)return;
  closed=true;stop();bank.clear();window.removeEventListener('blur',stop);
  if(ctx)setTimeout(()=>ctx.close().catch(()=>{}),110)
 }
 return {bind,close}
}
