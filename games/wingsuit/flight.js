'use strict';
const T=THREE,V=(...a)=>new T.Vector3(...a),$=id=>document.getElementById(id),
{sin,cos,abs,max,min,floor,PI}=Math,clamp=(x,a,b)=>max(a,min(b,x)),mix=(a,b,t)=>a+(b-a)*t,
smooth=t=>t*t*(3-2*t);
const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true}),
scene=new T.Scene(),cam=new T.PerspectiveCamera(70,1,.04,6800);
const daylight=makeDaylight();
// Sample the antialiased frame before the browser composites the HUD.
function makeSpeedBlur(){
 const origin=new T.Vector2(),screen=new T.Scene(),camera=new T.OrthographicCamera();
 const uniforms={frameMap:{value:null},strength:{value:0},wet:{value:0},aspect:{value:1},time:{value:0}};
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  uniforms,depthTest:false,depthWrite:false,
  vertexShader:`
   varying vec2 vUv;
   void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}
  `,
  fragmentShader:`
   uniform sampler2D frameMap;
   uniform float strength,wet,aspect,time;
   varying vec2 vUv;
   float seed(vec2 p){return fract(sin(dot(p,vec2(41.23,73.17)))*4375.23);}
   void main(){
    vec2 ray=vUv-.5;
    float edge=smoothstep(.28,.57,length(ray));
    if(edge<=0.&&wet<=0.)discard;
    vec2 uv=vUv;
    float haze=0.,highlight=0.;
    if(wet>0.){
     vec2 grid=ray*vec2(aspect,1.)*12.;
     vec2 cell=floor(grid);
     float h=seed(cell+8.);
     float age=fract(time*.72+h);
     vec2 center=.25+.5*vec2(seed(cell),seed(cell+4.));
     center.y-=age*age*.21;
     vec2 drop=(fract(grid)-center)/(.045+.134*h);
     float r=length(drop);
     float opacity=wet*smoothstep(.05,.32,length(ray))*sin(age*3.14159)*smoothstep(.21,.56,seed(cell+17.));
     float bead=opacity*(1.-smoothstep(.67,1.,r));
     uv-=drop*bead*.012;
     highlight=bead*(.08+.55*exp(-16.*dot(drop-vec2(.24,.38),drop-vec2(.24,.38))));
     haze=wet*(.035+.17*edge)*(.81+.19*sin(ray.x*17.+time*6.+sin(ray.y*12.)));
    }
    vec2 stride=ray*(edge*strength/7.);
    vec3 color=vec3(0.);
    for(int i=0;i<8;i++)color+=texture2D(frameMap,uv-float(i)*stride).rgb;
    gl_FragColor=vec4(mix(color*.125,vec3(.86,.93,1.),haze)+highlight,1.);
   }
  `
 }));
 quad.frustumCulled=false;screen.add(quad);
 const blur=(velocity,wet=0)=>{
  if(((quality===3||velocity<=20)&&!wet)||!renderer.copyFramebufferToTexture)return;
  const {width,height}=renderer.domElement;
  uniforms.wet.value=wet;uniforms.aspect.value=width/height;uniforms.time.value=t;
  let map=uniforms.frameMap.value;
  if(!map||map.image.width!==width||map.image.height!==height){
   map?.dispose();
   map=uniforms.frameMap.value=new T.FramebufferTexture(width,height);
   map.minFilter=map.magFilter=T.LinearFilter
  }
  uniforms.strength.value=quality===3?0:.026*clamp((velocity-20)/77,0,1);
  renderer.copyFramebufferToTexture(origin,map);
  const clear=renderer.autoClear;
  renderer.autoClear=false;
  renderer.render(screen,camera);
  renderer.autoClear=clear
 };
 return Object.assign(blur,{prepare:()=>renderer.compile(screen,camera)})
}
const speedBlur=makeSpeedBlur();
const modes=['Balanced','1440p','4K UHD','Fast'];
let quality=0,frameFrozen=false;
try{quality=clamp(parseInt(localStorage.getItem('wingsuit-graphics'))||0,0,modes.length-1)}catch{}
function resize(){
 frameFrozen=false;
 const w=innerWidth,h=innerHeight;
 const ratio=quality===3?min(1,Math.sqrt(810000/(w*h))):quality?min([0,2560,3840][quality]/w,[0,1440,2160][quality]/h):min(devicePixelRatio,1.4,Math.sqrt(1700000/(w*h)));
 const width=Math.round(w*ratio),height=Math.round(h*ratio);
 renderer.setPixelRatio(1);renderer.setSize(width,height,false);
 cam.aspect=w/h;cam.updateProjectionMatrix();
 $('quality').textContent='G  /  '+modes[quality]+'  ·  '+width+' × '+height;
}
function changeGraphics(){
 quality=(quality+1)%modes.length;
 try{localStorage.setItem('wingsuit-graphics',String(quality))}catch{}
 daylight.configure(quality);resize();$('quality').blur();
}
$('quality').onclick=changeGraphics;
daylight.configure(quality);onresize=resize;resize();
function hash(x,y){let v=Math.imul(x,374761393)+Math.imul(y,668265263);v=Math.imul(v^v>>>13,1274126177);return ((v^v>>>16)>>>0)/4294967296}
function noise(x,y){const i=floor(x),j=floor(y),u=smooth(x-i),v=smooth(y-j);return mix(mix(hash(i,j),hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v)}
const center=d=>smooth(clamp((d-480)/480,0,1))*(62*sin(d*.004)+29*sin(d*.007)),
slope=d=>-d*.271+58+11*sin(d*.009),
fallsX=d=>center(d)+(floor(d/1024)%2===0?-100:100);
function creek(d){return center(d)+5*sin(d*.031)+3.7*sin(d*.016)}
function height(x,d){
 const w=abs(x-center(d)),u=clamp((w-28)/211,0,1);
 const ridge=1-abs(noise(x/210,d/340)*2-1),crag=1-abs(noise(x/61,d/99)*2-1);
 const rise=min(w,930)*(.24+ridge*.69+noise(x/407,d/510)*.59+crag*.2);
 const rock=rise*smooth(u)+min(w/190,1)*(crag*31+noise(x/24,d/35)*19+noise(x/8,d/13)*7);
 const lip=floor(d/1024)*1024+168;
 const dx=abs(x-fallsX(lip)),ledge=clamp(1-dx/64,0,1);
 const fault=smooth(clamp((dx-10)/36,0,1))*(noise(x/14,d/22)-.5)*32;
 const falls=96*smooth(min(1,ledge*1.75))*smooth(clamp((d-lip+2+fault)/10,0,1))*smooth(clamp((lip+118-d)/95,0,1));
 const valley=slope(d)+rock+falls+noise(x/44,d/65)*6+min(1,w/146)*(noise(x/9,d/11)*8+noise(x/18,d/20)*13);
 // The creek runs through the arch on a shelf merging into the valley upstream.
 const sector=d-lip+168;
 const shelf=smooth(clamp(sector/340,0,1))*smooth(clamp((775-sector)/265,0,1));
 const bed=(lip===168?118:111)-.271*d+2*noise(x/17,d/38)+.0075*min(w,36)**2;
 const blend=shelf*smooth(clamp((84-w)/60,0,1));
 // Keep the flight corridor intact while the surrounding ridges change character.
 const octave=smooth(clamp((w-95)/255,0,1));
 const peaks=octave*(noise(d/550,x/390)-.46)*min(405,w*.81);
 return mix(valley,max(valley,bed),blend)+peaks-2.8*smooth(clamp(1-abs(x-creek(d))/12,0,1))
}
const alps=buildAlps(),{stream,ground}=alps;
stream(0);
function group(parent,x=0,y=0,z=0){const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g}
function model(parent,name,pivot=V()){
 const node=group(parent);
 for(const [color,[xyz,idx,wind]] of Object.entries(models[name])){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setIndex(idx);
  g.translate(-pivot.x,-pivot.y,-pivot.z);g.computeVertexNormals();
  if(wind){
   const base=g.attributes.position.array.slice(),weights=new Float32Array(base.length/3);
   // Rotate the leading edge with the sleeves, leaving the leg seams anchored.
   for(let i=0;i<weights.length;i++){
    const span=abs(base[3*i]),z=base[3*i+2];
    const influence=clamp((span-.119-.185*max(0,z))/max(.05,.65-.63*z),0,1);
    weights[i]=clamp(1-(z+.24-.43*(span-.123))/(.53+.48*span),0,1)*smooth(min(1,influence*4))
   }
   g.userData.wind={modes:new Float32Array(wind),base,weights};
   g.attributes.position.setUsage(T.DynamicDrawUsage)
  }
  const material=new T.MeshStandardMaterial({color:parseInt(color,16),side:T.DoubleSide,roughness:color==='164766'?.16:.54});
  if(name==='arm1'||name==='arm-1'){
   material.roughness=color==='354456'?.32:.63;
   if(color==='f04019'){
    material.customProgramCacheKey=()=> 'sleeve';
    material.onBeforeCompile=shader=>{
     shader.uniforms.clock=alps.clock;
     shader.vertexShader='uniform float clock;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float flutter=sin(103.*position.x+clock*23.+42.*position.z)*.0016+sin(66.*position.y-clock*17.)*.0013;
      transformed+=normal*flutter;`);
    }
   }
  }
  if(color==='548795'){material.transparent=true;material.opacity=.21;material.depthWrite=false}
  if(color==='83fcca'||color==='25a9d6'){material.emissive.copy(material.color);material.emissiveIntensity=.84}
  if(['body','rotor','tail','door','head'].includes(name)){
   const glass=color==='183447'||color==='17577b',metal=['87949e','475463'].includes(color);
   material.metalness=glass?.67:metal?.5:.14;material.roughness=glass?.14:metal?.28:.35;
   // Analytic alpine reflection keeps the cockpit responsive on integrated graphics.
   if(glass||metal||color==='ffb20a'||color==='eef2f4'){
    material.customProgramCacheKey=()=>color;
    material.onBeforeCompile=shader=>{
     shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float a=atan(ray.z,ray.x);
      float ridge=.13+.09*sin(6.*a)+.055*sin(13.*a)+.018*sin(44.*a);
      vec3 environment=mix(vec3(.022,.043,.06),vec3(.25,.34,.4),smoothstep(-.3,ridge,ray.y));
      environment=mix(environment,mix(vec3(1.,.58,.25),vec3(.08,.19,.36),smoothstep(.08,.85,ray.y)),smoothstep(ridge-.01,ridge+.01,ray.y));
      float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      outgoingLight+=environment*(${glass?'.43':metal?'.25':'.034'}+.28*fresnel);
      #include <opaque_fragment>`);
    };
   }
  }
  node.add(new T.Mesh(g,material))
 }
 node.position.copy(pivot);return node
}
const heli=group(scene,0,145,2),rotor=model(heli,'rotor'),tail=model(heli,'tail',V(7.56,1.36,.23));
model(heli,'body');
const door=model(heli,'door'),cabin=model(heli,'cabin');
const cabinLight=new T.PointLight(0xfff4de,1.32,3.4,1.5);
cabinLight.position.set(-.45,.54,.1);heli.add(cabinLight);
// 30 fps Blender pose cache, coordinates quantized to tenths of a millimetre.
const gloves=group(heli),[poseTimes,poseMeshes]=gloveClip;
for(const [color,[idx,encoded]] of Object.entries(poseMeshes)){
 const samples=new Int16Array(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)).buffer);
 const g=new T.BufferGeometry();g.setIndex(idx);
 g.setAttribute('position',new T.BufferAttribute(new Float32Array(samples.length/poseTimes.length),3).setUsage(T.DynamicDrawUsage));
 const part=new T.Mesh(g,new T.MeshStandardMaterial({color:parseInt(color,16),roughness:.63,side:T.DoubleSide}));
 part.frustumCulled=false;part.userData.samples=samples;gloves.add(part)
}
function poseGloves(seconds){
 const frame=seconds*30+1;
 gloves.visible=frame>=poseTimes[0]&&frame<poseTimes.at(-1);
 if(!gloves.visible)return;
 const i=poseTimes.findIndex(x=>x>frame)-1,u=(frame-poseTimes[i])/(poseTimes[i+1]-poseTimes[i]),weight=smooth(u);
 for(const part of gloves.children){
  const pos=part.geometry.attributes.position,a=pos.array,n=a.length,k=i*n,samples=part.userData.samples;
  for(let j=0;j<n;j++)a[j]=mix(samples[k+j],samples[k+n+j],weight)*.0001;
  pos.needsUpdate=true;part.geometry.computeVertexNormals()
 }
}
const tally=createScoring(),pointsText=n=>floor(n).toLocaleString('en-US');
function bestLabel(){return (tally.persistent?'Personal best':'Session best')+'  '+pointsText(tally.best)}
const records=createRecords(),wildlife=createWildlife();
let flown=0;
const board=createBoard();
// Jurtu's practice flight (teach.js sets lesson). practice: this flight is one, and nothing in it counts. lesson.pace: how fast
// time goes in it, 0 stands still.
let lesson=null,practice=false;
// Every way a flight ends (a crash, a restart or quitting mid-flight) sends its score to the leaderboard once.
function saveFlight(leaving){if(practice)return;tally.save();records.save();board.ended(tally.points,leaving)}
window.addEventListener?.('pagehide',()=>{if(state==='fly'&&!board.reloading)saveFlight(true)});
let state='home',t=0,paused=false,keys={},p=V(),yaw,bank,pitch,speed,tuck;
function enter(next){
 dropAudio.transition(next,state,t);gloves.visible=false;
 for(const trail of trails)trail.visible=next==='fly';
 snow.visible=next==='fly';
 if(next!=='fly')wildlife.reset();
 if(next==='home'||next==='intro'||next==='fly')daylight.weather(0,0);
 if(next!=='crash'&&next!=='end')daylight.shelter(0);
 if(next==='fly'){
  snow.material.uniforms.exposure.value=1;
  snow.material.uniforms.driftOffset.value.set(0,0)
 }
 if(next==='intro')resetPilot();
 door.position.set(0,0,0);cabinLight.visible=next==='intro';
 state=next;t=0;$('inspect').hidden=next!=='home'&&next!=='pilot';$('inspect').textContent=next==='pilot'?'P  /  Back':'P  /  View pilot';$('guide').hidden=next!=='pilot';$('quality').hidden=next!=='home';$('home').hidden=next!=='home';$('hud').hidden=next!=='fly';
 if(next==='crash'&&!practice){tally.finish();records.save();board.ended(tally.points);board.finished()}
 $('records').textContent=records.label();
 $('runRecords').textContent=bestLabel()+'  ·  '+records.label();
 $('skip').hidden=next!=='intro';
 $('homeBest').textContent=bestLabel();
 const retry=canRetry()&&!practice;
 $('hint').hidden=!retry;
 if(retry){
  $('verdict').textContent=tally.record?'New personal best':'Flight complete';
  $('result').textContent=pointsText(tally.points)+' pts';
  $('stats').textContent=pointsText(flown)+' m'+'  ·  Near misses '+tally.misses+'  ·  Caves '+tally.caves+'  ·  Top combo ×'+max(1,tally.peak)
 }
 heli.visible=next==='home'||next==='intro';doll.visible=next==='fly';
}
let enteredCave=null,inCave=null,wetLens=0,nearFalls=null;
let followYaw,followPitch,followRoll,pullback;
let shakeStart=-Infinity,shakeStrength=0;
function resetPilot(){
 for(const node of [body,...bones.map(b=>b.node)])node.rotation.set(0,0,0);
 body.position.set(0,0,0);bones.forEach(({node,root})=>node.position.copy(rest[root]));
 fabric.visible=true
}
function launch(start=V(0,145,0)){if(state==='fly')saveFlight();practice=!!lesson&&lesson.launch();if(!practice)board.started();tally.reset();resetPilot();enteredCave=inCave=null;shakeStart=-Infinity;
 flown=0;wildlife.reset();
 wetLens=0;nearFalls=null;
 $('best').textContent=bestLabel();$('chain').hidden=true;$('bonus').textContent='';$('score').textContent='0';p.copy(start);speed=19;pitch=-.6;yaw=bank=tuck=0;stream(0);enter('fly');
 followYaw=followRoll=pullback=0;followPitch=pitch;followPilot(0)
}
function view(pos,angle,tilt,roll,fov){cam.position.copy(pos);cam.rotation.set(tilt,-angle,-roll,'YXZ');cam.fov=fov;cam.updateProjectionMatrix()}
const ramp=(a,b)=>smooth(clamp((t-a)/(b-a),0,1));
function cinematic(){
 if(state==='home'){
  const a=-.64+.06*sin(t*.42),r=max(14.1,23/cam.aspect);
  cam.position.set(sin(a)*r,145+2.75+.18*sin(t),2+cos(a)*r);
  cam.lookAt(-3.5,144.5,2);cam.fov=53;cam.updateProjectionMatrix();return
 }
 const turn=ramp(.74,2.27),unlock=ramp(2.5,2.8),open=ramp(2.8,4.47),lean=ramp(4.24,5.5),crouch=ramp(5.5,5.91),push=ramp(5.91,6.4),spread=ramp(6.39,6.94);
 door.position.set(open*1.56,0,-unlock*.16);
 const fall=max(0,t-6.25),bob=.009*sin(7*t)*(1-spread);
 poseGloves(t);
 const eye=V(-.1-.14*turn+.14*spread,.34-.10*turn+.025*lean-.13*crouch+.19*push-5.05*fall*fall+bob,
 .36-.14*turn-.312*lean+.057*crouch-1.62*push-2.2*fall-7.5*fall*fall).add(heli.position);
 const tilt=-.26+.183*turn-.153*lean-.09*crouch-.16*push-.12*spread;
 view(eye,-1.49*(1-turn),tilt,.034*sin(turn*PI)-.044*sin(lean*PI)+.06*sin(spread*PI)+bob*.35,78+4*lean-7.44*spread);
 // Pull back only once the jumper has cleared the helicopter skid.
 const pull=ramp(6.51,7);
 if(pull>0){
  const offset=V(0,1.52,3.62).multiplyScalar(pull*max(1,1.02/cam.aspect)).applyEuler(cam.rotation);
  cam.position.add(offset);cam.rotateX(-.155*pull);cam.fov=mix(cam.fov,flightFov(19),pull);cam.updateProjectionMatrix();
  doll.visible=pull>.18;
  if(doll.visible){
   pose({pos:eye,yaw:0,pitch:tilt,bank:0});
   doll.position.add(V(0,-1.7*(1-pull)**3,0).applyEuler(cam.rotation));
   billow(t-7,19,1-spread)
  }
 }
 if(t>=7)launch(eye)
}
function flightFov(v){return 64+v*.143}
function diveAmount(){return smooth(clamp((-pitch-.38)/.57,0,1))}
const maxBank=1.12,turnRateScale=1.1,maxCameraRoll=13*PI/180;
function followPilot(dt,turnRate=0){
 const alpha=1-Math.exp(-12*dt);
 followYaw=mix(followYaw,yaw,alpha);followPitch=mix(followPitch,pitch,alpha);
 // Use the actual turn so the horizon levels out at the heading limit.
 const turn=clamp(turnRate/(sin(maxBank)*turnRateScale),-1,1);
 const lean=maxCameraRoll*turn*(.45+.55*abs(turn));
 followRoll=mix(followRoll,lean,1-Math.exp(-9*dt));
 pose({pos:p,yaw,pitch,bank});billow(t,speed,tuck);
 updateTrails();
 const orientation=new T.Euler(followPitch,-followYaw,-followRoll,'YXZ');
 // Ease out from the helicopter framing, keeping the pilot at the same screen angle.
 const targetPull=.13*clamp((speed-19)/(97-19),0,1);
 pullback=mix(pullback,targetPull,1-Math.exp(-4*dt));
 const offset=V(0,1.52,3.62).multiplyScalar((1+pullback)*max(1,1.02/cam.aspect)).applyEuler(orientation);
 // Test the boom between the pilot and camera so cliff edges cannot hide the suit.
 const probe=V();
 for(let i=1;i<=8;i++){
  probe.copy(p).addScaledVector(offset,i/8);
  probe.y=max(probe.y,ground(probe.x,-probe.z)+.36);
  alps.keepOutsideRock(probe,.32);
  offset.copy(probe).sub(p).multiplyScalar(8/i)
 }
 const eye=p.clone().add(offset);
 view(eye,followYaw,followPitch,followRoll,flightFov(speed));
 cam.rotateX(-.155);
 // Keep turbulence off the camera boom and fade it out at normal glide angles.
 const vibration=.004*diveAmount()*clamp((speed-19)/78,0,1);
 if(vibration>0){
  cam.rotateX(vibration*(.65*sin(56*t)+.35*sin(83*t)));
  cam.rotateY(vibration*(.42*sin(69*t)+.23*sin(41*t)));
  cam.rotateZ(vibration*.35*sin(48*t))
 }
 const age=t-shakeStart;
 if(age<.32){
  const amplitude=shakeStrength*(1-age/.32)**2;
  cam.rotateX(amplitude*sin(74*age));
  cam.rotateY(amplitude*.6*sin(51*age));
  cam.rotateZ(amplitude*.8*sin(93*age))
 }
 cam.updateMatrixWorld();
 snow.material.uniforms.velocity.value.set(0,0,-speed).applyQuaternion(doll.quaternion);
 snow.material.uniforms.time.value=t;
 snow.material.uniforms.heightPx.value=renderer.domElement?.height||innerHeight;
 const aim=V(0,0,-50).applyQuaternion(doll.quaternion).add(p).project(cam);
 const marker=$('aim');if(marker.style){
  marker.style.left=(50+50*aim.x)+'%';marker.style.top=(50-50*aim.y)+'%'
 }
}
function flight(dt){
 const axis=(a,b)=>Number(!!keys[a])-Number(!!keys[b]);
 tuck=mix(tuck,+!!keys.Space,dt*5);
 bank=mix(bank,axis('KeyD','KeyA')*maxBank,dt*4);
 const previousYaw=yaw;
 yaw=clamp(yaw+sin(bank)*dt*turnRateScale,-1.32,1.32);
 const stall=clamp((24-speed)/12,0,1);
 pitch=mix(pitch,-.265-.31*tuck+axis('KeyS','KeyW')*.72-.5*stall-.09*abs(bank),dt*1.85);
 speed=clamp(speed+dt*(-9.81*sin(pitch)-speed*speed*(.00152-.00069*tuck)-abs(bank)*1.2),12,97);
 const vel=V(sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch)).multiplyScalar(speed);
 const weather=conditionsAt(t,-p.z,p.x);
 vel.x+=weather.side;vel.y+=weather.lift;
 // Sample fast passes at sub-metre intervals so a frame cannot skip a trunk.
 const steps=max(1,Math.ceil(vel.length()*dt/.7));
 let gap=Infinity,cleared=false;
 for(let i=0;i<steps;i++){
  const before=-p.z;
  p.addScaledVector(vel,dt/steps);
  gap=min(gap,alps.clearance(p.x,p.y,-p.z));
  if(gap<.75)break;
  const passage=alps.passage(p.x,p.y,-p.z);
  if(passage&&before<=passage.start)enteredCave=passage;
  if(enteredCave&&passage!==enteredCave){
   cleared=-p.z>enteredCave.finish;enteredCave=null
  }
  inCave=passage
 }
 stream(-p.z);
 const missGap=tally.advance(dt,speed*dt,gap,cleared);
 if(gap>=.75&&!practice){
  if(gap<100)flown+=vel.length()*dt; // Metres near the ground, like the points: gliding high above the valley is no record.
  records.merge({distance:flown,speed,gap:missGap})
 }
 if(missGap!==undefined){
  shakeStart=t;
  shakeStrength=mix(.003,.015,clamp((3-missGap)/2.25,0,1));
  dropAudio.nearMiss(tally.combo)
 }

 const shelter=inCave?smooth(clamp(min(-p.z-inCave.start,inCave.finish+p.z)/18,0,1)):0;
 daylight.weather(weather.storm*(1-shelter),weather.fog*(1-shelter));
 daylight.shelter(shelter);
 const flakes=snow.material.uniforms;
 flakes.exposure.value=1-shelter;
 flakes.rain.value=weather.rain;
 flakes.crosswind.value=weather.side;
 flakes.driftOffset.value.x+=weather.side*dt;
 flakes.driftOffset.value.y-=12*weather.rain*dt;
 snow.geometry.setDrawRange(0,1600+floor(5900*weather.snowstorm+3000*weather.rain));
 wildlife.update(-p.z,t);
 const wind=abs(weather.side)<.45?'Calm':(weather.side<0?'← ':'→ ')+abs(weather.side).toFixed(1)+' m/s';
 $('weather').textContent=inCave?'Sheltered':weather.name+'  ·  '+wind+(weather.lift>.65?'  ·  ↑ '+weather.lift.toFixed(1)+' m/s':'');
 $('bonus').textContent=tally.noticeTime>0?tally.notice:inCave?'CAVE  ·  '+Math.ceil(inCave.finish+p.z)+' m':'';
 $('chain').hidden=!tally.combo;
 if(tally.combo){
  $('combo').textContent='Bonus combo ×'+tally.combo;
  $('timer').value=tally.remaining/tally.comboSeconds
 }
 followPilot(dt,dt>0?(yaw-previousYaw)/dt:0);
 nearFalls=alps.waterfallAt(cam);
 const spray=max(.36*weather.rain*(1-shelter),smooth(clamp((24-nearFalls.distance)/20,0,1)));
 wetLens=mix(wetLens,spray,1-Math.exp(-dt*(spray>wetLens?14:3)));
 if(wetLens<.002)wetLens=0;
 $('speed').textContent=Math.round(speed*3.6);$('score').textContent=pointsText(tally.points);
 $('mode').textContent=stall>.7?'Stall':keys.Space?'Tucked':'Spread';
 $('clearance').textContent=max(0,gap).toFixed(gap<5?1:0)+(tally.proximity?' m CLEAR · ×':' m · TOO HIGH · ×')+tally.proximity;
 if(gap<.75){enter('crash');startDoll(vel);doll.visible=true}
}
const doll=group(scene),fabric=model(doll,'fabric'),body=model(doll,'torso');
const rest=[V(0,0,-.24),V(0,0,.29),V(0,.025,-.505),V(-.86,0,.075),V(.86,0,.075),V(-.32,0,1.09),V(.32,0,1.09)];
const bones=['head','arm-1','arm1','leg-1','leg1'].map((name,i)=>{
 const root=i<3?0:1;return {root,node:model(doll,name,rest[root]),axis:rest[i+2].clone().sub(rest[root]).normalize()}
});
// A looping volume of falling snow. Flying through it provides the actual parallax.
function makeSnow(){
 const geometry=new T.BufferGeometry(),flakes=new Float32Array(7500*3);
 for(let i=0;i<flakes.length;i++)flakes[i]=hash(i,71)*60;
 geometry.setAttribute('position',new T.BufferAttribute(flakes,3));
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  uniforms:{velocity:{value:V()},time:{value:0},heightPx:{value:1},exposure:{value:1},rain:{value:0},crosswind:{value:0},driftOffset:{value:new T.Vector2()}},
  vertexShader:`
   uniform vec3 velocity;
   uniform vec2 driftOffset;
   uniform float time,heightPx,exposure,rain,crosswind;
   varying vec2 axis;
   varying float stretch,alpha;
   void main(){
    float seed=fract(position.x*3.71);
    vec3 drift=vec3(.45+crosswind,-.65-seed-12.*rain,.12);
    vec3 delta=mod(position+vec3(.45,-.65-seed,.12)*time+vec3(driftOffset,0.)-cameraPosition+30.,60.)-30.;
    vec3 eye=mat3(viewMatrix)*delta;
    float depth=max(.1,-eye.z);
    vec3 flow=mat3(viewMatrix)*(drift-velocity);
    vec2 motion=flow.xy+eye.xy*flow.z/depth;
    float rate=length(motion);
    axis=rate>.001?normalize(motion):vec2(0.,1.);
    stretch=1.+min(rate*.047,5.)+rain*5.;
    float size=clamp(.045/depth,.0026,.007)*( .7+.6*seed)*(1.-.46*rain);
    gl_PointSize=heightPx*size*stretch;
    gl_Position=projectionMatrix*vec4(eye,1.);
    alpha=exposure*(.46+.35*seed)*smoothstep(1.,5.,depth)*(1.-smoothstep(19.,29.,length(delta)));
   }`,
  fragmentShader:`
   varying vec2 axis;
   varying float stretch,alpha;
   void main(){
    vec2 offset=(gl_PointCoord-.5)*vec2(2.,-2.);
    vec2 uv=vec2(dot(offset,axis),dot(offset,vec2(-axis.y,axis.x))*stretch);
    gl_FragColor=vec4(.93,.97,1.,alpha*(1.-smoothstep(.08,1.,dot(uv,uv))));
   }`
 });
 const particles=new T.Points(geometry,material);
 particles.frustumCulled=false;
 scene.add(particles);
 return particles
}
const snow=makeSnow();
// Anchor to the moving gloves, but let the airflow run aft in pilot space.
const mist=new T.ShaderMaterial({
 transparent:true,depthWrite:false,side:T.DoubleSide,
 uniforms:{opacity:{value:0}},
 vertexShader:`
  varying vec2 vUv;
  void main(){
   vUv=uv;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`,
 fragmentShader:`
  varying vec2 vUv;
  uniform float opacity;
  void main(){
   float haze=exp(-16.*pow(abs(vUv.x-.5),2.));
   gl_FragColor=vec4(.88,.96,1.,opacity*haze*vUv.y);
  }`
});
const trailSteps=16;
const trails=[-1,1].map(side=>{
 const ribbon=new T.Mesh(new T.PlaneGeometry(1,1,1,trailSteps),mist);
 ribbon.geometry.attributes.position.setUsage(T.DynamicDrawUsage);
 ribbon.frustumCulled=false;
 doll.add(ribbon);
 return ribbon
});
function updateTrails(){
 const fast=clamp((speed-12)/85,0,1);
 const length=mix(.32,2.45,fast);
 mist.uniforms.opacity.value=mix(.29,.64,fast);
 for(let i=0;i<2;i++){
  const side=i*2-1,arm=bones[i+1].node,ribbon=trails[i];
  ribbon.position.set(side*.946,-.016,.32).applyQuaternion(arm.quaternion).add(arm.position);
  const vertices=ribbon.geometry.attributes.position;
  for(let j=0;j<=trailSteps;j++){
   const u=j/trailSteps,z=u*length;
   const x=side*z*(.075+.12*tuck)+u*.021*sin(z*9-t*19+side);
   const y=u*(.025*sin(z*6-t*14+side)-.035*z);
   const width=.036+.022*u;
   vertices.setXYZ(2*j,x-width,y,z);
   vertices.setXYZ(2*j+1,x+width,y,z)
  }
  vertices.needsUpdate=true
 }
}
// Reconstruct Blender's four traveling-wave shape keys on the stitched wing cells.
// Reuse the buffers on the deforming suit instead of constructing vectors per face.
function fabricNormals(g){
 const p=g.attributes.position.array,n=g.attributes.normal.array,idx=g.index.array;
 n.fill(0);
 for(let i=0;i<idx.length;i+=3){
  const a=3*idx[i],b=3*idx[i+1],c=3*idx[i+2];
  const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
  const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
  const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
  n[a]+=nx;n[a+1]+=ny;n[a+2]+=nz;
  n[b]+=nx;n[b+1]+=ny;n[b+2]+=nz;
  n[c]+=nx;n[c+1]+=ny;n[c+2]+=nz
 }
 for(let i=0;i<n.length;i+=3){
  const f=1/(Math.sqrt(n[i]**2+n[i+1]**2+n[i+2]**2)||1);
  n[i]*=f;n[i+1]*=f;n[i+2]*=f
 }
 g.attributes.normal.needsUpdate=true
}
function billow(seconds,velocity=42,fold=0){
 const sweep=.76*fold;
 bones[1].node.rotation.y=sweep;bones[2].node.rotation.y=-sweep;
 const ca=cos(sweep),sa=sin(sweep);
 const phase=seconds*PI*.5,amp=clamp(velocity/42,.43,1.52)*(1-.82*fold);
 const modes=[cos(7*phase),-sin(7*phase),cos(17*phase),-sin(17*phase)];
 for(const piece of fabric.children){
  const g=piece.geometry,attr=g.attributes.position,{modes:w,base,weights}=g.userData.wind;
  for(let i=0;i<attr.count;i++){
   const a=i*4,j=i*3+1;
   const x=base[j-1],z=base[j+1],weight=weights[i];
   const dx=abs(x)-.123,dz=z+.24;
   attr.array[j-1]=x+(x<0?-1:1)*weight*(dx*(ca-1)-dz*sa);
   attr.array[j+1]=z+weight*(dx*sa+dz*(ca-1));
   attr.array[j]=base[j]+amp*(w[a]*modes[0]+w[a+1]*modes[1]+w[a+2]*modes[2]+w[a+3]*modes[3])
  }
  attr.needsUpdate=true;fabricNormals(g)
 }
}
let orbit=0;
function inspectPilot(dt){
 orbit+=dt*(.22+1.55*(Number(!!keys.KeyD)-Number(!!keys.KeyA)));
 const radius=3.24*max(1,1.52/cam.aspect);
 doll.position.set(0,156,0);doll.rotation.set(-.11,0,.08*sin(t*.9));doll.visible=fabric.visible=true;
 cam.position.set(radius*.8*sin(orbit+.52),156+radius*(.56-.13*cos(orbit+.52)),-radius*.8*cos(orbit+.52));
 cam.lookAt(0,156,.11);cam.fov=40;cam.updateProjectionMatrix();billow(t)
}
function togglePilot(){if(state==='home'||state==='pilot'){orbit=0;enter(state==='home'?'pilot':'home')}}
let nodes,old,carry;
const links=[[0,1],[0,2],[0,3],[0,4],[1,5],[1,6],[1,2],[1,3],[1,4],[0,5],[0,6],[3,4],[5,6]].map(([a,b])=>[a,b,rest[a].distanceTo(rest[b])]);
function pose(f){doll.position.copy(f.pos);doll.rotation.set(f.pitch,-f.yaw,-f.bank,'YXZ')}
function startDoll(impact){
 fabric.visible=false;
 nodes=rest.map(v=>v.clone().applyQuaternion(doll.quaternion).add(p));
 old=nodes.map((v,i)=>v.clone().addScaledVector(impact,-1/120).add(V(0,.012*sin(i),0)));
 carry=0;
}
function physics(){
 for(let i=0;i<nodes.length;i++){
  const a=nodes[i],b=old[i],delta=a.clone().sub(b).multiplyScalar(.996);b.copy(a);a.add(delta);a.y-=9.81/14400;
 }
 for(let pass=0;pass<6;pass++){
  for(const [a,b,l] of links){
   const diff=nodes[b].clone().sub(nodes[a]),n=max(.0001,diff.length());
   diff.multiplyScalar((n-l)/n*(a+b>2?.2:.5));nodes[a].add(diff);nodes[b].sub(diff)
  }
  nodes.forEach((v,i)=>{
   if(pass===5)alps.keepOutsideRock(v,.16);
   const h=ground(v.x,-v.z)+.15;
   if(v.y<h){const prev=old[i];prev.y=h+min(0,v.y-prev.y)*.24;v.y=h;prev.x=mix(prev.x,v.x,.22);prev.z=mix(prev.z,v.z,.22)}
  })
 }
}
function tumble(points){
 doll.position.set(0,0,0);doll.rotation.set(0,0,0);fabric.visible=false;
 body.quaternion.setFromUnitVectors(V(0,0,1),points[1].clone().sub(points[0]).normalize());
 body.position.copy(points[0]).sub(rest[0].clone().applyQuaternion(body.quaternion));
 bones.forEach(({node,axis,root},i)=>{node.position.copy(points[root]);node.quaternion.setFromUnitVectors(axis,points[i+2].clone().sub(points[root]).normalize())});
 chase(points[0])
}
function chase(target){
 const offset=V(3,2,4);
 cam.position.copy(target).add(offset);
 cam.position.y=max(cam.position.y,ground(cam.position.x,-cam.position.z)+.8);
 alps.keepOutsideRock(cam.position,.4);cam.lookAt(target);cam.fov=54;cam.updateProjectionMatrix()
}
function canRetry(){return state==='crash'||state==='end'}
function retry(){keys={};launch()}
function menu(){
 if(state==='fly')saveFlight();
 pause(false);stream(0);enter('home');cinematic()
}
$('back').onclick=$('quit').onclick=e=>{e.stopPropagation();menu()};
$('resume').onclick=e=>{e.stopPropagation();pause(false)};
$('sound').onclick=e=>{e.stopPropagation();dropAudio.mute()};
// A finger that was on Tuck or the stick often comes up just after the crash, with something else under it by then, and
// Space is the tuck key. So for the first 0.7 s a tap or Space does nothing, like on the other games' Game Over box.
const justCrashed=()=>state==='crash'&&t<.7;
window.addEventListener?.('click',e=>{if(justCrashed()){e.preventDefault();e.stopPropagation()}},true);
// The tap that puts the keyboard away, after typing a name in the crash panel, is not a retry: the form would be gone.
let typing=null;
window.addEventListener?.('pointerdown',()=>{const a=document.activeElement;typing=a?.tagName==='INPUT'?a:null},true);
window.onclick=e=>{
 if(typing&&e.target!==$('retry')){typing.blur();typing=null;return}
 if(!paused&&canRetry())retry()
};
// iPhones and iPads only send a click when the thing under the finger listens for one itself, so these two do.
// The click then goes on to the window, which is what restarts.
for(const el of [$('retry'),renderer.domElement])el.onclick=()=>{};
function pause(value){$('skip').hidden=value||state!=='intro';$('quality').hidden=!value&&state!=='home';dropAudio.pause(value);paused=value;keys={};$('pause').hidden=!paused}
onkeydown=e=>{
 if(e.repeat||e.target?.tagName==='INPUT'||!$('loading').hidden)return;
 if(e.code==='Escape'&&canRetry()){menu();return}
 if(e.target?.tagName==='BUTTON'&&(e.code==='Enter'||e.code==='Space'))return;
 if(e.code==='KeyP'||(state==='pilot'&&e.code==='Escape')){togglePilot();return}
 if(e.code==='KeyG'){changeGraphics();return}
 if(e.code==='KeyM'){dropAudio.mute();return}
 if(['Space','Enter'].includes(e.code))e.preventDefault();
 if(e.code==='Escape'){if(state!=='home')pause(!paused);return}
 if(paused)return;
 if(canRetry()&&(e.code==='KeyR'||(e.code==='Space'&&!justCrashed()))){retry();return}
 keys[e.code]=true;
 if(e.code==='Enter'){if(state==='home'||state==='pilot'||state==='end'){stream(0);enter('intro')}else if(state==='intro')launch()}
 if(e.code==='KeyR'&&!['home','pilot'].includes(state))launch()
};
onkeyup=e=>keys[e.code]=false;
onblur=()=>{if(['fly','intro'].includes(state))pause(true)};
// Another app or tab: on a phone the window doesn't always report that it lost the focus. After a crash nothing is paused, so
// the wind is stopped here, and it comes back with the player.
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){onblur();dropAudio.pause(true)}
 else if(!paused)dropAudio.pause(false)
});
$('inspect').onclick=()=>{$('inspect').blur();togglePilot()};
$('start').onclick=()=>enter('intro');
enter('home');
let last=performance.now();
function update(dt){
 t+=dt;alps.clock.value+=dt;rotor.rotation.y+=dt*31;tail.rotation.z+=dt*43;heli.position.y=145+sin(t*1.7)*.14;
 if(state==='pilot')inspectPilot(dt);
 else if(state==='fly')flight(dt);
 else if(state==='intro'||state==='home')cinematic();
 else if(state==='crash'){
  carry+=dt;
  while(carry>=1/120){physics();carry-=1/120}
  tumble(nodes);
  if(t>=10-1e-9){enter('end');doll.visible=true}
 }
}
function frame(now){
 if((paused||state==='end')&&frameFrozen){last=now;requestAnimationFrame(frame);return}
 let dt=clamp((now-last)/1000,0,.1)*(practice&&state==='fly'?lesson.pace:1);last=now;
 while(!paused&&dt>0){const step=min(dt,1/60);update(step);dt-=step}
 if(!paused)dropAudio.update(state,t,speed,bank,tuck,state==='fly'?diveAmount():0,!!inCave,nearFalls);
 daylight.draw(alps.clock.value);renderer.render(scene,cam);
 if(state==='fly')speedBlur(speed,wetLens)
 frameFrozen=paused||state==='end';
 requestAnimationFrame(frame)
}
// The graphics chip needs a small program for every kind of surface. They are all started at once here and get ready behind the
// loading page, so that the page doesn't stand still for them. Many browsers make them in the background. The others stand still
// for each one, so there is a break every few milliseconds. share hears how much is ready, from 0 to 1.
async function warmUp(compile,share){
 const made=renderer.info.programs,old=new Set(made),gl=renderer.getContext(),latest=performance.now()+20000;
 compile();
 const left=made.filter(program=>!old.has(program)),all=left.length;
 while(left.length&&!gl.isContextLost()){
  for(let i=left.length,since=performance.now();i--&&performance.now()-since<12;)
   if(left[i].isReady()||performance.now()>latest){left[i].getUniforms();left.splice(i,1)}
  share?.(1-left.length/all);
  await new Promise(done=>{requestAnimationFrame(()=>setTimeout(done));setTimeout(done,100)})
 }
}
const shapes=(look,wanted=()=>true)=>{const list=[];scene[look](o=>{if(o.material&&wanted(o.material))list.push(o)});return list};
const compileAll=list=>{for(const o of list)renderer.compile(o,cam,scene)};
// First what the start screen shows. (controls.js waits for warming, and window.warmShare is its bar.)
window.warming=warmUp(()=>compileAll(shapes('traverseVisible')),window.warmShare).catch(e=>console.warn(e)).then(()=>{
 last=performance.now();frame(last+1);
 // Behind the start screen comes the rest: the cabin with its light on (a light changes the program of everything it can shine on),
 // the pilot, the snow and the blur. Whoever starts before it is done doesn't have to wait for it. Until then the pictures can be
 // slow because of it, and not because of the computer: warmBusy is for controls.js, which measures them.
 setTimeout(()=>{
  window.warmBusy=true;
  warmUp(()=>{
   const lit=cabinLight.visible;
   cabinLight.visible=true;compileAll(shapes('traverse',m=>m.isMeshStandardMaterial));
   cabinLight.visible=false;compileAll(shapes('traverse'));
   cabinLight.visible=lit;speedBlur.prepare()
  }).catch(e=>console.warn(e)).then(()=>{window.warmBusy=false})
 },300)
});
