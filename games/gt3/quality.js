// Rendering only. Simulation remains fixed at 180 Hz on every preset.
// max and min: how many lines the picture has. When it gets slow the game itself goes down from max to min.
const qualityProfiles={
 auto:{title:'AUTO',max:1200,min:720,mirror:20,shadow:1024},
 high:{title:'4K',max:2160,min:2160,mirror:60,shadow:2048},
 balanced:{title:'1080p',max:1080,min:1080,mirror:30,shadow:1024},
 lite:{title:'LIGHT',max:768,min:450,mirror:15,shadow:0}
};
const defaultQuality=compactBuild?'lite':'auto';
// The size that was right last time, for each kind of graphics.
let sizes={};try{sizes=JSON.parse(localStorage['jgt3.lines']||'{}')||{}}catch{}
const firstSize=()=>sizes[qualityKey]>=profile.min&&sizes[qualityKey]<=profile.max?sizes[qualityKey]:profile.max;
let qualityKey=defaultQuality,profile=qualityProfiles[qualityKey],resolution=firstSize(),uhd=qualityKey==='high';
let needsFrame=true,frameID=0,meterStart=0,framesSeen=0,slowFrames=0,stableTime=0,lastMirror=-1e5,tooSlow=0;
let tooMuch=1e5,patience=6e4,beat=16.7,beats=[],lastCall=0,everySecond=false,unsteady=0;
// most: as many pictures as this device gives at best. work: how long the page itself needs for a picture. thrift: that is too long.
let most=60,work=0,workTime=0,thrift=false,trial=null,useless=0;
function qualityLabel(){
 $('quality').textContent=profile.title+'  ·  '+$('view').width+' × '+$('view').height
}
function resize(){
 let scale=resolution/innerHeight;
 // Light: as many dots as a 16:9 picture of this many lines, also on an upright phone, but never finer than the screen itself.
 if(qualityKey==='lite')scale=Math.min(devicePixelRatio||1,Math.sqrt(resolution*resolution*1.78/(innerWidth*innerHeight)));
 if(uhd)scale=Math.max(scale,3840/innerWidth);
 scale=Math.min(scale,renderer.capabilities.maxTextureSize/Math.max(innerWidth,innerHeight));
 renderer.setSize(Math.round(innerWidth*scale),Math.round(innerHeight*scale),false);
 cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();
 needsFrame=true;qualityLabel()
}
function setQuality(key){
 if(!qualityProfiles[key])key=defaultQuality;
 qualityKey=key;profile=qualityProfiles[key];resolution=firstSize();uhd=key==='high';
 meterStart=framesSeen=stableTime=slowFrames=tooSlow=unsteady=0;lastMirror=-1e5;tooMuch=1e5;patience=6e4;everySecond=key==='lite';
 most=60;workTime=useless=0;thrift=false;trial=null;
 resize();
 const size=profile.shadow;
 renderer.shadowMap.enabled=!!size;
 if(size&&sun.shadow.mapSize.x!==size){
  if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}
  sun.shadow.mapSize.set(size,size)
 }
 renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
 if(typeof targetRear!=='undefined'){
  targetRear.setSize(uhd?1024:key==='lite'?384:640,uhd?256:key==='lite'?96:160);rearCam.far=key==='lite'?420:700;rearCam.updateProjectionMatrix();
  rearCam.layers.set(0);rearCam.layers.enable(key==='lite'?4:5) // See scene.js.
 }
}
// Screens can show 60, 90, 120 or more pictures a second. On those with 110 or more, light graphics draw every second one: that is as
// steady as 60, and a phone stays cool. Other graphics do it when they can't keep up with the screen. ms: since the last picture.
function tooSoon(now,ms){
 const step=now-lastCall;lastCall=now;
 if(step>3&&step<40&&beats.push(step)>40){beat=beats.sort((a,b)=>a-b)[4];beats=[]}
 return everySecond&&beat<9.1&&ms<beat*1.5
}
// Counts the pictures, in the race and in the open menu. Too slow: the picture gets fewer lines. Quick for long enough: more again, but
// not as many as were too much before, or it would get slow again and again. What was right is kept for the next visit.
// If even the fewest lines don't make it quicker, the picture is not the reason, and it gets its lines back. Then either the page itself is
// too slow, or the device doesn't give more (phones that save energy often stop at 30 pictures a second).
function sampleFrames(now,ms){
 const racing=phase==='drive',open=phase==='lobby'&&warmed&&!menu.calm&&!picker.open;
 if(paused||!racing&&!open||document.hidden||ms>240){meterStart=framesSeen=slowFrames=workTime=0;return}
 if(!meterStart){meterStart=now;workTime=0;return}
 framesSeen++;if(ms>1260/most)slowFrames++;
 const span=now-meterStart;if(span<1100)return;
 const rate=framesSeen*1000/span,slow=rate<most*.958||slowFrames>framesSeen*.06;
 work=workTime/framesSeen;if(rate>most*1.1)most=60;if(slow&&work>10)thrift=true;
 if(racing)say('fps',Math.round(rate)+' FPS');
 if(beat<9.1&&!everySecond){unsteady=rate<900/beat?unsteady+1:0;if(unsteady>2)everySecond=true}
 if(profile.min!==profile.max){
  let target=resolution;
  if(slow){
   if(stableTime<patience)patience=Math.min(patience*2,6e5);
   stableTime=0;
   if(resolution>profile.min){
    if(now>useless){trial??={lines:resolution,rate};tooMuch=Math.min(tooMuch,resolution);target=Math.max(profile.min,resolution-(rate<50?216:120))}
   }else if(trial){
    if(rate<trial.rate*1.07){target=trial.lines;tooMuch=1e5;useless=now+patience;if(work<9)most=Math.max(rate,trial.rate)}
    trial=null
   }
  }else{
   trial=null;stableTime+=span;const more=Math.min(profile.max,resolution+108);
   if(more>resolution&&(stableTime>patience||stableTime>13000&&more<tooMuch)){if(more>=tooMuch)tooMuch=1e5;target=more;stableTime=0}
  }
  if(target!==resolution){resolution=target;resize();sizes[qualityKey]=resolution;try{localStorage['jgt3.lines']=JSON.stringify(sizes)}catch{}}
  // Still slow at the smallest size: light graphics from now on. The next visit loads the light cars and trees too.
  tooSlow=qualityKey==='auto'&&rate<42&&(resolution===profile.min||now<useless&&most===60)?tooSlow+1:0;
  if(tooSlow>3){setQuality('lite');$('graphics').value='lite';storeSetup()}
 }
 meterStart=now;framesSeen=slowFrames=workTime=0
}
