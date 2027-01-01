const paints=[['Amethyst','#6210b4'],['Glacier','#cfe7fb'],['Vermilion','#db2417'],['Lagoon','#04ae9a'],['Solar','#ffb814'],['Cobalt','#144bdc'],['Obsidian','#202237']];
let phase='lobby',field=null,lights=0,ready=false,guide=racingGuide(),motor;
let lesson=null; // Jurtu's training run (teach.js).
let opponents=[],eventSeed=randomSeed(),eventGrid=drawGrid(eventSeed),tagsOn=true;
let stored={};try{stored=JSON.parse(localStorage.jurtuSetup||'{}')}catch{}
if(!stored?.qualityVersion||!qualityProfiles[stored.graphics])stored={...stored,graphics:defaultQuality};
const signaturePaint={gt3:'#6210b4',vela:'#db2417',aero:'#04ae9a'};
const modelPaint={...signaturePaint,...stored.modelPaint};
if(!stored.modelPaint&&stored.custom)modelPaint[stored.modelChoice||'gt3']=stored.custom;
if(!stored.paintVersion&&modelPaint.aero==='#144bdc')modelPaint.aero=signaturePaint.aero;
const settingIds=['fuel','intro','modelChoice','compound','weather','sunlight','wing','spring','bias','absLevel','tcLevel','engineer','useGhost','motion','tags','session','distance','laps','level','custom','finish','cameraMode','line','graphics','audioMode','preview','steering','autoGas','hand','brakeHelp'];
function storeSetup(){try{localStorage.jurtuSetup=JSON.stringify({qualityVersion:1,paintVersion:1,modelPaint,...Object.fromEntries(settingIds.map(id=>[id,$(id).value]))})}catch{}}
// Every change in the lobby comes here: it puts all settings into the game and writes what follows from them.
function tune(){
 selectModel();modelPaint[$('modelChoice').value]=$('custom').value;
 needsFrame=true;
 const kind=$('session').value,solo=kind==='solo',enduro=kind==='endurance';
 $('lapsRow').hidden=solo||enduro;$('distanceRow').hidden=!enduro;$('paceRow').hidden=solo;
 $('entries').replaceChildren();
 for(let slider of document.querySelectorAll('#strategy input'))slider.nextElementSibling.textContent=slider.value+(['spring','bias'].includes(slider.id)?'%':slider.id==='fuel'?' L':'');
 tagsOn=$('tags').value==='1';$('shuffle').hidden=solo;
 const lineup=solo?[eventGrid.find(p=>p.id===7)]:eventGrid;
 lineup.forEach((driver,i)=>{
  let you=driver.id===7;
  let row=document.createElement('div');row.innerHTML='<span>0'+(i+1)+'</span><i></i>'+driver.name+'<span>'+modelNames[you?$('modelChoice').value:driver.model]+' · '+(solo?'Solo':driver.skill)+'</span>';
  if(you)row.className='you';
  row.querySelector('i').style.background=you?$('custom').value:'#'+driver.color.toString(16).padStart(6,'0');$('entries').append(row)
 });
 $('format').textContent=solo?'Set a personal best. Compare sector splits and chase your best lap on the map.':
  'Starting P'+(lineup.findIndex(p=>p.id===7)+1)+' of 8  •  '+(enduro?'Changing weather'+(city?'':', day and night')+'. Plan fuel and tyres in Setup.':'Mixed skill grid');
 if(ready){$('start').disabled=waiting;$('start').innerHTML=waiting?'LOADING':(solo?'START TIME TRIAL':'START RACE')+'<span>→</span>'}
 // Some races have their own sky and time of day.
 const event=raceOptions();
 for(const [id,value,locked] of [['weather',event.weather,enduro],['sunlight',event.light,enduro||city]]){
  const el=$(id);el.disabled=el.hidden=locked;let fixed=$(id+'Fixed');
  if(!fixed){fixed=document.createElement('strong');fixed.id=id+'Fixed';el.after(fixed)}
  fixed.hidden=!locked;fixed.textContent=value
 }
 let color=$('custom').value,finish=$('finish').value;
 $('paintName').textContent=paints.find(p=>p[1]===color)?.[0]||'Custom';
 for(let button of $('swatches').children)button.classList.toggle('chosen',button.dataset.color===color);
 let paint=mats.Amethyst;paint.color.set(color);
 paint.roughness=finish==='Satin'?.59:.22;paint.metalness=finish==='Gloss'?.08:.46;paint.clearcoat=finish==='Satin'?.12:1;
 muted=$('audioMode').value==='0';if(qualityKey!==$('graphics').value)setQuality($('graphics').value)
 $('profileButton').textContent=logbook.saveFailed?'SAVE UNAVAILABLE':'DRIVER PROFILE ↗';
 helpBrake=$('brakeHelp').value==='1';touch.refresh();storeSetup()
}
function setupLobby(){
 for(let id of settingIds){
  let field=$(id);if(stored?.[id]!==undefined)field.value=stored[id];
  if(field.value==='')field.selectedIndex=0;
  field.oninput=tune
 }
 $('custom').value=modelPaint[$('modelChoice').value];
 $('modelChoice').oninput=()=>{$('custom').value=modelPaint[$('modelChoice').value];tune();menu.arrive()};
 $('session').oninput=()=>{stopWaiting();eventSeed=randomSeed();eventGrid=drawGrid(eventSeed);tune()}; // A time trial needs no rivals.
 $('circuit').value=+city;$('circuit').onchange=()=>changeCircuit(!!+$('circuit').value);
 if(city){
  document.title='Jurtu GT3 · Harbour Circuit';
  document.querySelector('header small').textContent='HARBOUR CIRCUIT  /  6 KM';
  document.querySelector('#results .eyebrow').textContent='HARBOUR CIRCUIT';
  $('trackName').innerHTML='Harbour Circuit<small>6 KM &nbsp; / &nbsp; 16 TURNS &nbsp; / &nbsp; NIGHT</small>'
 }
 const ctx=$('layout').getContext('2d');ctx.beginPath();
 for(const p of track)ctx.lineTo((city?28:39)+p.x*(city?.087:.043),69-p.y*(city?.087:.043));
 ctx.closePath();ctx.lineWidth=4;ctx.strokeStyle='#c5fa49';ctx.stroke();
 for(let [name,color] of paints){
  let button=document.createElement('button');button.title=name;button.setAttribute('aria-label',name);button.dataset.color=color;button.style.setProperty('--paint',color);
  button.onclick=()=>{$('custom').value=color;tune()};$('swatches').append(button)
 }
 $('shuffle').onclick=reshuffle;$('start').onclick=()=>{countPlay();whenHere(()=>{if(!lesson?.launch())go()})};$('again').onclick=openLobby;
 setQuality($('graphics').value);ready=true;$('start').disabled=false;openLobby()
}
// What the race is like: how long, how quick the rivals, the sky and the time of day.
function raceOptions(){
 const enduro=$('session').value==='endurance';
 return {laps:+$(enduro?'distance':'laps').value,level:+$('level').value,weather:enduro?'Changing':$('weather').value,
  light:city?'Night':enduro?'Day cycle':$('sunlight').value}
}
// The other circuit is another world, so the page opens again for it, and then the lobby is there right away.
function changeCircuit(to){
 if(to===city)return;
 storeSetup();try{sessionStorage.setItem('jgt3Switch','1')}catch{}
 history.replaceState(null,'',to?'#harbour':location.pathname+location.search);location.reload() // In the place of this page, so that Back leaves the game.
}
// What START in the lobby does.
function go(){startEvent(false);if(field&&$('intro').value==='1')show.begin()}
function openLobby(){
 logbook.leave();
 show.reset();details.restore();document.body.classList.remove('helmet','driverView','racing');
 document.body.classList.remove('classified');vehicle.visible=true;cam.clearViewOffset();
 if(field){eventSeed=randomSeed();eventGrid=drawGrid(eventSeed)}
 weekend.close();phase='lobby';document.body.classList.add('lobby');$('garage').hidden=false;$('results').hidden=true;
 hideRivals();
 field=null;reset();mode=0;guide.mesh.visible=false;keys.clear();if(audio)audio.suspend();
 $('status').textContent='';updateRaceOverlay();drawNames();tune();menu.enter()
}
const modelNames={gt3:'GT3',vela:'Vela R',aero:'Aero LT'};
const rivalTemplates={};
const rivalGlass=new T.MeshStandardMaterial({color:0x101825,roughness:.16,side:T.DoubleSide});
function* rivalTemplate(id,next,use){
 const base=new T.Group(),components={body:base},{meta}=packs.rivals;
 yield* eachPart(meta.models[id],next,meta.step,meta.bits,(group,kind,g)=>{
  let o=components[group];
  if(!o){o=components[group]=pivot(base,group.includes('left')?.898:-.898,.35,group.includes('Front')?-1.36:1.36);o.name='axle'}
  const mesh=new T.Mesh(g,kind==='Trim'?mats.RivalTrim:kind==='glass'?rivalGlass:mats[kind]);
  mesh.name=kind;mesh.castShadow=kind==='Amethyst';mesh.matrixAutoUpdate=false;o.add(mesh)
 });
 use(base)
}
// Rivals far away are simple cars, and with light graphics also those close by when a mirror shows them. All of one model are drawn at once:
// a car is one shape, and tint says its paint and how much its tail light glows. The dark spot under all rivals is drawn at once too.
const fleet=(()=>{
 const lamp={value:1},material=new T.MeshPhysicalMaterial({clearcoat:1,clearcoatRoughness:.095,side:T.DoubleSide}),rows=[],tilt=new T.Object3D();
 material.onBeforeCompile=sh=>{
  Object.assign(sh.uniforms,{looks:{value:lookColours},kinds:{value:lookKinds},ruby:{value:mats.Ruby.color},led:{value:mats.LED.color},lamp});
  // vKind: how rough, how much metal, how much it glows, and if there is lacquer on it. Looks from 24 on: paint, tail light, front light.
  sh.vertexShader='attribute float look;attribute vec4 tint;uniform vec3 looks[24],ruby,led;uniform vec2 kinds[24];uniform float lamp;varying vec3 vLook;varying vec4 vKind;\n'+
   sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 int own=int(look+.5);
 if(own<24){vLook=looks[own];vKind=vec4(mix(.55,.23,kinds[own].x),.52*kinds[own].x,kinds[own].y,0.);}
 else if(own<25){vLook=tint.rgb;vKind=vec4(.26,.48,0.,1.);}
 else if(own<26){vLook=ruby;vKind=vec4(.55,0.,tint.a,0.);}
 else{vLook=led;vKind=vec4(.55,0.,lamp,0.);}`);
  sh.fragmentShader='varying vec3 vLook;varying vec4 vKind;\n'+sh.fragmentShader
   .replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor.rgb*=vLook;')
   .replace('#include <roughnessmap_fragment>','float roughnessFactor=vKind.x;')
   .replace('#include <metalnessmap_fragment>','float metalnessFactor=vKind.y;')
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+=vLook*vKind.z;')
   .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\n material.clearcoat*=vKind.w;')
 };
 material.customProgramCacheKey=()=>'fleet';
 const row=(g,m,layer,tinted)=>{
  const mesh=new T.InstancedMesh(g,m,7);mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=mesh.matrixWorldAutoUpdate=false;mesh.count=0;mesh.visible=false;
  if(tinted){g.setAttribute('tint',mesh.tint=new T.InstancedBufferAttribute(new Float32Array(28),4));mesh.tint.setUsage(T.DynamicDrawUsage)}
  mesh.layers.set(layer);scene.add(mesh);rows.push(mesh);return mesh
 };
 const spot=shade.geometry.clone().rotateX(-Math.PI/2).translate(0,.022,0),shades=row(spot,shade.material,0),models={};shades.renderOrder=-1;
 const put=(mesh,matrix,color,glow)=>{
  const i=mesh.count++;mesh.setMatrixAt(i,matrix);
  if(color){const a=mesh.tint.array;a[i*4]=color.r;a[i*4+1]=color.g;a[i*4+2]=color.b;a[i*4+3]=glow}
 };
 return {
  material,
  // parts: [what it is, its shape]
  add(id,parts){
   const lists=parts.map(([kind,g])=>[kind,g.attributes.position.data,g.index.array]),points=lists.reduce((n,[,b])=>n+b.count,0);
   const a=new Float32Array(points*7),index=new Uint16Array(lists.reduce((n,[,,i])=>n+i.length,0));let at=0,c=0;
   for(const [kind,{array,stride,count},tri] of lists){
    const own={Amethyst:24,Ruby:25,LED:26}[kind];
    for(let i=0;i<count;i++){for(let k=0;k<6;k++)a[(at+i)*7+k]=array[i*stride+k];a[(at+i)*7+6]=own??array[i*stride+6]}
    for(const i of tri)index[c++]=i+at;at+=count
   }
   const g=pointGeometry(a,7,index),same=new T.BufferGeometry();Object.assign(same.attributes,g.attributes);same.setIndex(g.index);
   models[id]=[row(g,material,0,true),row(same,material,4,true)];models[id][0].castShadow=true
  },
  begin(){for(const mesh of rows)mesh.count=0},
  // One rival. far: the simple car is all there is to see of it. Otherwise only a mirror shows it so.
  put(o,far,pitch,roll,glow){
   o.updateMatrix();put(shades,o.matrix);if(!far&&qualityKey!=='lite')return;
   tilt.rotation.set(pitch,0,roll);tilt.updateMatrix();tilt.matrix.premultiply(o.matrix);put(models[o.name][far?0:1],tilt.matrix,o.userData.paint.color,glow)
  },
  end(){
   lamp.value=mats.LED.emissiveIntensity;
   for(const mesh of rows){mesh.visible=mesh.count>0;if(mesh.visible){mesh.instanceMatrix.needsUpdate=true;if(mesh.tint)mesh.tint.needsUpdate=true}}
  }
 }
})();
// The seven other cars arrive behind the open menu. rivalsReady: they can be put on the grid.
let rivalsReady=false,rivalsWaiting=null;
withPack('rivals',async({pieces})=>{
 const next=pieces(); // In the order they were packed.
 for(const id of Object.keys(models)){
  for(const _ of rivalTemplate('near'+id,next,o=>rivalTemplates[id]=o))await breath();
  const {meta}=packs.rivals,parts=[];for(const _ of eachPart(meta.models['far'+id],next,meta.step,meta.bits,(group,kind,g)=>parts.push([kind,g])));
  fleet.add(id,parts);
  const under=shade.clone();under.layers.set(0);under.updateMatrix();under.matrixAutoUpdate=false;rivalTemplates[id].add(under)
 }
 rivalsReady=true;rivalsWaiting?.();rivalsWaiting=null
});
// A race needs the rivals and the car that was picked. START waits for them, if they are still on their way. Whoever opens another tab
// has changed their mind, and START can be pressed again.
function whenHere(use){
 const id=$('modelChoice').value,mine=++waits,wait=()=>{
  if(mine!==waits)return;
  if(!carMeshes[id].length)withCar(id,wait);
  else if(!rivalsReady&&$('session').value!=='solo')rivalsWaiting=wait;
  else{waiting=false;finishWork();tune();use();return}
  if(!waiting){waiting=true;tune()}
 };
 wait()
}
let waiting=false,waits=0;
function stopWaiting(){if(waiting){waits++;waiting=false;tune()}}
function hideRivals(){for(const o of opponents)if(o)o.visible=false;fleet.begin();fleet.end()}
function buildRivals(bots=field.bots){
 for(const bot of bots){
  const id=bot.id,old=opponents[id];
  if(old?.name===bot.model)continue;
  if(old){scene.remove(old);old.userData.paint.dispose();old.userData.tail?.dispose()}
  let model=rivalTemplates[bot.model].clone();model.name=bot.model;model.userData.wheels=[];let chassis=new T.Group();model.add(chassis);model.userData.chassis=chassis;
  for(let child of [...model.children])if(child.geometry===shade.geometry)model.remove(child);else if(child!==chassis&&child.name!=='axle')chassis.add(child);
  model.traverse(o=>{
   o.layers.set(5);
   if(o.name==='Amethyst'){o.material=o.material.clone();model.userData.paint=o.material;o.material.clearcoat=1}
   if(o.name==='Ruby'){o.material=o.material.clone();model.userData.tail=o.material}
   if(o.name==='axle')model.userData.wheels.push(o)
  });
  scene.add(model);opponents[id]=model
 }
}
// Shows a rival with all its parts close by, and as one of the fleet far away. Not all at the same distance, or it would flicker.
function closeOrFar(o,distance,pitch,roll,glow){
 const far=o.userData.far=distance>(uhd?72:qualityKey==='lite'?17:27)+(o.userData.far?-2:2),{chassis,wheels,tail}=o.userData;
 chassis.visible=!far;for(const w of wheels)w.visible=!far;if(tail)tail.emissiveIntensity=glow;
 fleet.put(o,far,pitch,roll,glow)
}
function startEvent(restart=false){
 if(restart&&lesson?.on)return lesson.again();
 show.reset();details.restore();touch.rest();
 needsFrame=true;
 if(!ready)return;
 vehicle.visible=true;document.body.classList.remove('classified');
 sound();reset();cam.clearViewOffset();mode=+$('cameraMode').value;
 document.body.classList.remove('lobby');$('garage').hidden=$('results').hidden=true;menu.leave();
 guide.mesh.visible=$('line').value==='1';
 if($('session').value!=='solo'&&!lesson?.on){

  if(restart)reshuffle();
  const {level,laps}=raceOptions();
  field=new Field(level,laps,guide,eventSeed);
  if(field.laps>=6){
   // Not all of them on the same lap.
   for(const bot of field.bots){
    bot.stint=city?6:4;
    bot.boxLap=Math.min(field.laps-1-bot.id%3,bot.stint+bot.id%3-1)
   }
  }
  field.player.model=activeBody;hideRivals();buildRivals();
  for(let b of field.bots)opponents[b.id].userData.paint.color.set(b.color);
  let p=place(field.player.s,field.player.b);car=new Vehicle(p.x,p.y,p.h);progress=field.player.s/interval;near=wrap(progress);camH=p.h;
  lights=3;phase='lights'
 }else{field=null;phase='drive';hideRivals()}
 weekend.start();last=performance.now();acc=0;$('start').blur()
}
function showBots(viewX=car.x,viewY=car.y){
 if(!field)return;
 fleet.begin();
 for(let bot of field.bots){
  let o=opponents[bot.id],run=bot.finish?Math.max(0,field.time-bot.finish):0;
  const travel=run*Math.max(12,bot.v),p=place(bot.s+travel,bot.b);
  o.visible=!bot.dnf&&travel<145&&Math.hypot(p.x-viewX,p.y-viewY)<375;if(!o.visible)continue;
  o.position.set(p.x,p.z,-p.y);o.rotation.set(Math.atan(p.grade),-p.h-Math.atan2(bot.swerve,Math.max(13,bot.v))-(bot.yaw||0),-Math.atan(p.bank),'YXZ');
  closeOrFar(o,Math.hypot(p.x-viewX,p.y-viewY),bot.pitch,bot.roll,bot.braking?3:.45);
  const shell=o.userData.chassis;shell.position.y=.35*(1-Math.cos(bot.roll));
  shell.rotation.set(bot.pitch,0,bot.roll);
  for(let w of o.userData.wheels)w.rotation.set(-bot.spin-travel/.35,w.position.z<0?-bot.steer:0,0,'YXZ')
 }
 fleet.end()
}
function randomSeed(){return crypto.getRandomValues(new Uint32Array(1))[0]}
function reshuffle(){
 let previous=eventGrid.findIndex(p=>p.id===7);
 do{eventSeed=randomSeed();eventGrid=drawGrid(eventSeed)}while(eventGrid.findIndex(p=>p.id===7)===previous)
 tune()
}
let lastLabels=0;
const tagContext=$('names').getContext('2d'),projected=V(),plates=[];
// The name of a rival with its place in the race. It is painted once and copied from then on, until its words or its size change.
function namePlate(b,place,size,short,ratio){
 const key=[b.name,b.color,place,size,short,ratio].join();let p=plates[b.id];if(p?.key===key)return p;
 p??=plates[b.id]={ctx:canvas(1,1)};
 const c=p.ctx,name=short?b.name.split(' ')[0]:b.name,font='bold '+size+'px Arial';c.font=font;
 const w=c.measureText(name).width+size*3.6,h=size*1.85;c.canvas.width=Math.ceil(w*ratio);c.canvas.height=Math.ceil(h*ratio);
 c.scale(ratio,ratio);c.font=font;c.textBaseline='middle';
 c.beginPath();c.roundRect(0,0,w,h,4);c.fillStyle='rgba(11,14,28,.91)';c.fill();
 c.fillStyle='#'+b.color.toString(16).padStart(6,'0');c.fillRect(1,1,size*2.25,h-2);
 c.fillStyle='#0c1020';c.textAlign='center';c.fillText('P'+place,size*1.2,h*.53);c.textAlign='left';c.fillStyle='white';c.fillText(name,size*2.85,h*.53);
 return Object.assign(p,{key,w,h})
}
function drawNames(order){
 const c=tagContext,cv=c.canvas;
 if(!field||!tagsOn||phase==='results'){
  cv.hidden=true;return
 }
 if(!needsFrame&&performance.now()-lastLabels<24)return;
 lastLabels=performance.now();
 const width=innerWidth,height=innerHeight,ratio=Math.min(uhd?2:qualityKey==='lite'&&width>1000?1:1.25,devicePixelRatio);
 const visible=[];
 for(const b of field.bots){
  let o=opponents[b.id];if(!o.visible)continue;
  let distance=o.position.distanceTo(cam.position);if(distance>108)continue;
  projected.copy(o.position);projected.y+=1.63;projected.project(cam);
  if(Math.abs(projected.x)>.99||Math.abs(projected.y)>.98||Math.abs(projected.z)>1)continue;
  visible.push({b,distance,x:(1+projected.x)*width/2,y:(1-projected.y)*height/2})
 }
 visible.sort((a,b)=>a.distance-b.distance);
 cv.hidden=!visible.length;if(cv.hidden)return;
 if(cv.width!==Math.round(width*ratio)||cv.height!==Math.round(height*ratio)){
  cv.width=Math.round(width*ratio);cv.height=Math.round(height*ratio)
 }
 c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,width,height);
 const boxes=[];
 for(const {b,distance,x,y} of visible){
  const size=Math.round(2*clamp(width/105,11,18)*clamp(1.14-distance*.006,.81,1.12))/2,p=namePlate(b,order.indexOf(b)+1,size,distance>55,ratio),{w,h}=p;
  const left=Math.round(clamp(x-w/2,5,width-w-5)*ratio)/ratio;let top=y-h-7;
  for(const box of boxes)if(left<box.right+4&&left+w>box.left-4&&top+h>box.top-4)top=box.top-h-4;
  if(top<height*.095||y-top>height*.25)continue;
  top=Math.round(top*ratio)/ratio;boxes.push({left,right:left+w,top});
  c.globalAlpha=clamp((108-distance)/28,0,1);
  c.fillStyle='#'+b.color.toString(16).padStart(6,'0');c.fillRect(x-1,top+h,2,y-top-h);
  c.drawImage(p.ctx.canvas,left,top,p.ctx.canvas.width/ratio,p.ctx.canvas.height/ratio)
 }
 c.globalAlpha=1
}
