// Rendering only. Simulation remains fixed at 180 Hz on every preset.
// max and min: how many lines the picture has. When it gets slow the game itself goes down from max to min.
const qualityProfiles={
 auto:{title:'AUTO',max:1200,min:720,mirror:20,shadow:1024},
 high:{title:'4K',max:2160,min:2160,mirror:60,shadow:2048},
 balanced:{title:'1080p',max:1080,min:1080,mirror:30,shadow:1024},
 lite:{title:'LIGHT',max:768,min:450,mirror:15,shadow:0}
};
const defaultQuality=compactBuild?'lite':'auto';
let qualityKey=defaultQuality,profile=qualityProfiles[qualityKey],resolution=profile.max,uhd=qualityKey==='high';
let needsFrame=true,frameID=0,meterStart=0,framesSeen=0,slowFrames=0,stableTime=0,lastMirror=-1e5,lastHud=-1e5,tooSlow=0;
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
 qualityKey=key;profile=qualityProfiles[key];resolution=profile.max;uhd=key==='high';
 meterStart=framesSeen=stableTime=slowFrames=tooSlow=0;lastMirror=-1e5;
 resize();
 const size=profile.shadow;
 renderer.shadowMap.enabled=!!size;
 if(size&&sun.shadow.mapSize.x!==size){
  if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}
  sun.shadow.mapSize.set(size,size)
 }
 renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
 if(typeof targetRear!=='undefined')targetRear.setSize(uhd?1024:key==='lite'?384:640,uhd?256:key==='lite'?96:160)
}
function sampleFrames(now,ms){
 if(paused||phase!=='drive'||document.hidden||ms>240){
  meterStart=framesSeen=slowFrames=stableTime=0;return
 }
 if(!meterStart){meterStart=now;return}
 framesSeen++;if(ms>21)slowFrames++;
 let span=now-meterStart;if(span<1100)return;
 let rate=framesSeen*1000/span;
 $('fps').textContent=Math.round(rate)+' FPS';
 if(profile.min!==profile.max){
  let target=resolution;
  if(rate<58||slowFrames>framesSeen*.05){
   target=Math.max(profile.min,resolution-(rate<50?216:120));stableTime=0
  }else if(rate>58.5&&slowFrames<3){
   stableTime+=span;
   if(stableTime>13000){target=Math.min(profile.max,resolution+108);stableTime=0}
  }else stableTime=0;
  if(target!==resolution){resolution=target;resize()}
  // Still slow at the smallest size: light graphics from now on. The next visit loads the light cars and trees too.
  tooSlow=qualityKey==='auto'&&resolution===profile.min&&rate<42?tooSlow+1:0;
  if(tooSlow>3){setQuality('lite');$('graphics').value='lite';storeSetup()}
 }
 meterStart=now;framesSeen=slowFrames=0
}
