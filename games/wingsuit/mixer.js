// The recordings are in a script (sounds.js), so the game also works offline from file://. It comes after the start screen
// (controls.js). Who has started before it is there hears the jump and the wind from that moment on, and the rest right away.
function createDropAudio(){
 let context,output,buffers,wind,volume,filter,pan,clip,origin;
 // arcade:sound is the sound button of the whole site ('0' is off), so Wingsuit starts the way the player left it there.
 let muted=(()=>{try{return localStorage.getItem('arcade:sound')==='0'}catch{return false}})();
 let whistle,whistleLevel,caveSend;
 let fallsLevel,fallsPan,fallsFilter;
 function unpackRecordings(){
  if(typeof recordings==='undefined')return;
  buffers=recordings.map(encoded=>{
   const pcm=new Int16Array(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)).buffer,44);
   const buf=context.createBuffer(2,pcm.length/2,32000);
   for(let c=0;c<2;c++){
    const data=buf.getChannelData(c);
    for(let i=0;i<data.length;i++)data[i]=pcm[i*2+c]/32768
   }
   return buf
  });
  wind=context.createBufferSource();wind.buffer=buffers[1];wind.loop=true;wind.connect(filter);wind.start()
 }
 function init(){
  if(!window.AudioContext)return;
  if(context){context.resume();return}
  context=new AudioContext();
  output=context.createGain();output.gain.value=muted?0:.65;output.connect(context.destination);
  filter=context.createBiquadFilter();filter.type='lowpass';filter.Q.value=.35;
  pan=context.createStereoPanner();volume=context.createGain();volume.gain.value=0;
  filter.connect(pan).connect(volume).connect(output);unpackRecordings();
  // Narrow-band air noise gives the whistle a little natural variation.
  const breeze=context.createBufferSource();
  breeze.buffer=context.createBuffer(1,64000,32000);
  const noise=breeze.buffer.getChannelData(0);
  for(let i=0;i<noise.length;i++)noise[i]=Math.random()*2-1;
  breeze.loop=true;
  whistle=context.createBiquadFilter();whistle.type='bandpass';whistle.Q.value=28;
  whistleLevel=context.createGain();whistleLevel.gain.value=0;
  breeze.connect(whistle).connect(whistleLevel).connect(output);breeze.start();
  // Feed only wind into the tunnel. Closing the send leaves the reflections ringing out.
  caveSend=context.createGain();caveSend.gain.value=0;
  volume.connect(caveSend);whistleLevel.connect(caveSend);
  const echo=context.createConvolver(),rate=context.sampleRate;
  const impulse=context.createBuffer(2,Math.ceil(rate*.85),rate);
  for(let side=0;side<2;side++){
   const samples=impulse.getChannelData(side);
   for(let i=Math.ceil(.06*rate);i<samples.length;i++)
    samples[i]=(Math.random()*2-1)*.009*Math.exp(-6*i/rate);
   samples[Math.round(rate*(.052+.013*side))]=.22;
   samples[Math.round(rate*(.117-.019*side))]=.14;
   samples[Math.round(rate*(.173+.022*side))]=.085
  }
  echo.normalize=false;echo.buffer=impulse;
  const damping=context.createBiquadFilter();damping.frequency.value=3800;
  caveSend.connect(damping).connect(echo).connect(output);
  // A shared low roar underneath independent bursts of fine spray in each ear.
  const falls=context.createBufferSource();
  falls.buffer=context.createBuffer(2,128000,32000);
  const left=falls.buffer.getChannelData(0),right=falls.buffer.getChannelData(1);
  let roar=0,froth=0;
  for(let i=0;i<left.length;i++){
   roar=.977*roar+.036*(Math.random()*2-1);
   froth=.79*froth+.12*(Math.random()*2-1);
   const spray=.116+.031*Math.sin(i*2*Math.PI*21/left.length);
   left[i]=roar+froth+spray*(Math.random()*2-1);
   right[i]=roar+froth+spray*(Math.random()*2-1)
  }
  falls.loop=true;
  fallsLevel=context.createGain();fallsLevel.gain.value=0;
  fallsPan=context.createStereoPanner();
  fallsFilter=context.createBiquadFilter();fallsFilter.Q.value=.45;
  falls.connect(fallsFilter).connect(fallsPan).connect(fallsLevel).connect(output);
  falls.start();
  context.resume()
 }
 let air;
 function nearMiss(combo){
  if(!context||muted)return;
  if(!air){
   air=context.createBuffer(1,16000,32000);
   const samples=air.getChannelData(0);
   for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  }
  // Sweep past the listener, rising three semitones per combo tier.
  const now=context.currentTime,pitch=2**((combo-1)/4);
  const rush=context.createBufferSource(),band=context.createBiquadFilter(),level=context.createGain();
  rush.buffer=air;
  band.type='bandpass';band.Q.value=1.7;
  band.frequency.setValueAtTime(630*pitch,now);
  band.frequency.exponentialRampToValueAtTime(1600*pitch,now+.09);
  band.frequency.exponentialRampToValueAtTime(320*pitch,now+.46);
  level.gain.setValueAtTime(0,now);
  level.gain.linearRampToValueAtTime(1.5/Math.sqrt(pitch),now+.09);
  level.gain.exponentialRampToValueAtTime(.001,now+.46);
  rush.connect(band).connect(level).connect(output);
  rush.start(now)
 }
 function cue(offset){
  if(clip){clip.stop();clip.disconnect();clip=null}
  if(offset===null||!buffers)return;
  clip=context.createBufferSource();clip.buffer=buffers[0];clip.connect(output);origin=context.currentTime-offset;clip.start(0,offset)
 }
 function transition(next,prior,time){
  if(next==='intro'||next==='fly')init();
  if(!context)return;
  if(next==='intro')cue(0);
  else if(!(next==='fly'&&prior==='intro'&&time>=7))cue(null)
 }
 function update(state,t,speed,bank,tuck,dive=0,inside=false,falls=null){
  if(!context)return;
  if(!buffers)unpackRecordings();
  const now=context.currentTime;
  const distance=state==='fly'&&falls?falls.distance:Infinity;
  const proximity=Math.max(0,1-distance/180)/(1+distance/37);
  fallsLevel.gain.setTargetAtTime(1.18*proximity,now,.085);
  fallsFilter.frequency.setTargetAtTime(940+9400*proximity,now,.12);
  fallsPan.pan.setTargetAtTime((falls?.pan||0)*.73,now,.1);
  caveSend.gain.setTargetAtTime(state==='fly'&&inside?1:0,now,.07);
  if(state==='intro'&&(!clip||Math.abs(t-(now-origin))>.135))cue(t);
  const v=Math.min(1,(speed||0)/85);
  const rush=Math.max(0,Math.min(1,((speed||0)-19)/78));
  whistle.frequency.setTargetAtTime(460+1190*rush,now,.1);
  whistleLevel.gain.setTargetAtTime(state==='fly'?dive*rush*.76:0,now,.085);
  const level=state==='fly'?(.95+v*1.23)*(1-.21*tuck):state==='crash'?.32*Math.exp(-t*.6):0;
  volume.gain.setTargetAtTime(level,now,state==='fly'&&clip?.19:.065);
  wind?.playbackRate.setTargetAtTime(.73+.64*v,now,.12);
  filter.frequency.setTargetAtTime(1650+v*7800,now,.12);
  pan.pan.setTargetAtTime((bank||0)*.24,now,.09)
 }
 function paintMuted(){
  document.getElementById('muted').hidden=!muted;
  document.getElementById('sound').textContent=muted?'Sound off':'Sound on'
 }
 function mute(){
  muted=!muted;
  try{localStorage.setItem('arcade:sound',muted?'0':'1')}catch{}
  if(output)output.gain.setTargetAtTime(muted?0:.65,context.currentTime,.018);
  paintMuted()
 }
 paintMuted();
 return {transition,update,nearMiss,mute,pause:value=>{if(context)value?context.suspend():context.resume()}}
}
const dropAudio=createDropAudio();
