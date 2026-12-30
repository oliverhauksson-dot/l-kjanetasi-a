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
const settingIds=['fuel','intro','modelChoice','compound','weather','sunlight','wing','spring','bias','absLevel','tcLevel','engineer','useGhost','motion','tags','session','distance','laps','level','custom','finish','cameraMode','line','graphics','audioMode'];
function storeSetup(){try{localStorage.jurtuSetup=JSON.stringify({qualityVersion:1,paintVersion:1,modelPaint,...Object.fromEntries(settingIds.map(id=>[id,$(id).value]))})}catch{}}
function tune(){
 selectModel();modelPaint[$('modelChoice').value]=$('custom').value;
 needsFrame=true;
 let solo=$('session').value==='solo';
 $('lapsRow').hidden=$('paceRow').hidden=solo;
 $('entries').replaceChildren();
 for(let slider of document.querySelectorAll('#strategy input'))slider.nextElementSibling.textContent=slider.value+(['spring','bias'].includes(slider.id)?'%':slider.id==='fuel'?' L':'');
 tagsOn=$('tags').value==='1';$('shuffle').hidden=solo;
 if(championship.active())eventGrid=championship.grid(eventSeed);
 const lineup=solo?[eventGrid.find(p=>p.id===7)]:eventGrid;
 lineup.forEach((driver,i)=>{
  let you=driver.id===7;
  let row=document.createElement('div');row.innerHTML='<strong>'+(i+1)+'</strong><i></i><b>'+driver.name+'</b><span>'+modelNames[you?$('modelChoice').value:driver.model]+(you?'':', '+driver.skill)+'</span>';
  if(you)row.className='you';
  row.querySelector('i').style.background=you?$('custom').value:'#'+driver.color.toString(16).padStart(6,'0');$('entries').append(row)
 });
 $('format').textContent=solo?'Alone on the track against your own best lap. Its ghost drives with you.':'You start in place '+(lineup.findIndex(p=>p.id===7)+1)+' of 8.';
 if(ready){$('start').disabled=waiting;$('start').textContent=waiting?'Loading':solo?'Start time trial':'Start race'}
 let color=$('custom').value,finish=$('finish').value;
 $('paintName').textContent=paints.find(p=>p[1]===color)?.[0]||'Custom';
 for(let button of $('swatches').children)button.classList.toggle('chosen',button.dataset.color===color);
 let paint=mats.Amethyst;paint.color.set(color);
 paint.roughness=finish==='Satin'?.59:.22;paint.metalness=finish==='Gloss'?.08:.46;paint.clearcoat=finish==='Satin'?.12:1;
 muted=$('audioMode').value==='0';if(qualityKey!==$('graphics').value)setQuality($('graphics').value)
 championship.configure();menu.refresh();storeSetup()
}
function setupLobby(){
 for(let id of settingIds){
  let field=$(id);if(stored?.[id]!==undefined)field.value=stored[id];
  if(field.value==='')field.selectedIndex=0;
  field.oninput=tune
 }
 $('custom').value=modelPaint[$('modelChoice').value];
 $('modelChoice').oninput=()=>{$('custom').value=modelPaint[$('modelChoice').value];tune();menu.arrive()};
 for(let [name,color] of paints){
  let button=document.createElement('button');button.title=name;button.setAttribute('aria-label',name);button.dataset.color=color;button.style.setProperty('--paint',color);
  button.onclick=()=>{$('custom').value=color;tune()};$('swatches').lastElementChild.before(button)
 }
 championship.setup();
 $('shuffle').onclick=reshuffle;$('start').onclick=()=>{countPlay();whenHere(()=>{if(!lesson?.launch())go()})};$('again').onclick=openLobby;
 setQuality($('graphics').value);ready=true;$('start').disabled=false;openLobby()
}
// What START in the menu does.
function go(){
 if(championship.launch())return;
 startEvent(false);if(field&&$('intro').value==='1')show.begin()
}
function openLobby(){
 championship.leave();
 show.reset();details.restore();document.body.classList.remove('helmet','driverView','racing');
 document.body.classList.remove('classified');vehicle.visible=true;cam.clearViewOffset();
 if(field){eventSeed=randomSeed();eventGrid=drawGrid(eventSeed)}
 weekend.close();phase='lobby';document.body.classList.add('lobby');$('lobby').hidden=false;$('results').hidden=true;
 hideRivals();
 field=null;reset();mode=0;guide.mesh.visible=false;keys.clear();if(audio)audio.suspend();
 $('status').textContent='';updateRaceOverlay();drawNames();tune();menu.enter()
}
const modelNames={gt3:'GT3',vela:'Vela R',aero:'Aero LT'};
const rivalTemplates={},rivalLOD={};
const rivalGlass=new T.MeshStandardMaterial({color:0x101825,roughness:.16,side:T.DoubleSide});
function* rivalTemplate(id,next,use){
 const base=new T.Group(),components={body:base},{meta}=packs.rivals;
 yield* eachPart(meta.models[id],next,meta.step,meta.bits,(group,kind,g)=>{
  let o=components[group];
  if(!o){o=components[group]=pivot(base,group.includes('left')?.898:-.898,.35,group.includes('Front')?-1.36:1.36);o.name='axle'}
  const mesh=new T.Mesh(g,kind==='Trim'?mats.RivalTrim:kind==='glass'?rivalGlass:mats[kind]);
  mesh.name=kind;mesh.castShadow=kind==='Amethyst';o.add(mesh)
 });
 use(base)
}
// The seven other cars arrive behind the open menu. rivalsReady: they can be put on the grid.
let rivalsReady=false,rivalsWaiting=null;
withPack('rivals',async({pieces})=>{
 const next=pieces(); // In the order they were packed.
 for(const id of Object.keys(models)){
  for(const _ of rivalTemplate('near'+id,next,o=>rivalTemplates[id]=o))await breath();
  for(const _ of rivalTemplate('far'+id,next,o=>rivalLOD[id]=o));
  rivalTemplates[id].add(shade.clone())
 }
 rivalsReady=true;rivalsWaiting?.();rivalsWaiting=null
});
// A race needs the rivals and the car that was picked. START waits for them, if they are still on their way.
function whenHere(use){
 const id=$('modelChoice').value,wait=()=>{
  if(!carMeshes[id].length)withCar(id,wait);
  else if(!rivalsReady&&$('session').value!=='solo')rivalsWaiting=wait;
  else{waiting=false;finishWork();tune();use();return}
  if(!waiting){waiting=true;tune()}
 };
 wait()
}
let waiting=false;
function hideRivals(){for(const o of opponents)if(o)o.visible=false}
function buildRivals(bots=field.bots){
 for(const bot of bots){
  const id=bot.id,old=opponents[id];
  if(old?.name===bot.model)continue;
  if(old){scene.remove(old);old.userData.paint.dispose();old.userData.tail?.dispose()}
  let model=rivalTemplates[bot.model].clone();model.name=bot.model;model.userData.wheels=[];let chassis=new T.Group();model.add(chassis);model.userData.chassis=chassis;
  for(let child of [...model.children])if(child!==chassis&&child.name!=='axle'&&child.geometry!==shade.geometry)chassis.add(child);
  model.traverse(o=>{
   if(o.name==='Amethyst'){o.material=o.material.clone();model.userData.paint=o.material;o.material.clearcoat=1}
   if(o.name==='Ruby'){o.material=o.material.clone();model.userData.tail=o.material}
   if(o.name==='axle')model.userData.wheels.push(o)
  });
  const low=rivalLOD[bot.model].clone();
  for(const child of low.children){
   if(child.name==='Amethyst')child.material=model.userData.paint;
   if(child.name==='Ruby')child.material=model.userData.tail
  }
  model.userData.low=low;low.visible=false;model.add(low);scene.add(model);opponents[id]=model
 }
}
function startEvent(restart=false){
 if(restart&&lesson?.on)return lesson.again();
 show.reset();details.restore();
 needsFrame=true;
 if(!ready)return;
 vehicle.visible=true;document.body.classList.remove('classified');
 sound();reset();cam.clearViewOffset();mode=+$('cameraMode').value;
 document.body.classList.remove('lobby');$('lobby').hidden=$('results').hidden=true;menu.leave();
 guide.mesh.visible=$('line').value==='1';
 if($('session').value!=='solo'&&!lesson?.on){

  if(restart&&!championship.active())reshuffle();
  const opts=championship.options();
  field=new Field(opts.level,opts.laps,guide,eventSeed,opts.career?eventGrid:null);
  field.career=!!opts.career;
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
 for(let bot of field.bots){
  let o=opponents[bot.id],run=bot.finish?Math.max(0,field.time-bot.finish):0;
  const travel=run*Math.max(12,bot.v),p=place(bot.s+travel,bot.b);
  o.visible=!bot.dnf&&travel<145&&Math.hypot(p.x-viewX,p.y-viewY)<375;if(!o.visible)continue;
  o.position.set(p.x,p.z,-p.y);o.rotation.set(Math.atan(p.grade),-p.h-Math.atan2(bot.swerve,Math.max(13,bot.v))-(bot.yaw||0),-Math.atan(p.bank),'YXZ');
  const lod=o.userData.low,dist=Math.hypot(p.x-viewX,p.y-viewY);
  const far=dist>(uhd?72:qualityKey==='lite'?17:27)+(lod.visible?-2:2);
  lod.visible=far;
  let shell=o.userData.chassis;shell.visible=!far;
  for(const w of o.userData.wheels)w.visible=!far;
  if(far)lod.rotation.set(bot.pitch,0,bot.roll);
  shell.position.y=.35*(1-Math.cos(bot.roll));
  shell.rotation.set(bot.pitch,0,bot.roll);
  for(let w of o.userData.wheels)w.rotation.set(-bot.spin-travel/.35,w.position.z<0?-bot.steer:0,0,'YXZ');
  if(o.userData.tail)o.userData.tail.emissiveIntensity=bot.braking?3:.45
 }
}
function randomSeed(){return crypto.getRandomValues(new Uint32Array(1))[0]}
function reshuffle(){
 let previous=eventGrid.findIndex(p=>p.id===7);
 do{eventSeed=randomSeed();eventGrid=drawGrid(eventSeed)}while(eventGrid.findIndex(p=>p.id===7)===previous)
 tune()
}
let lastLabels=0;
const tagContext=$('names').getContext('2d'),projected=V();
function drawNames(order){
 const c=tagContext,cv=c.canvas;
 if(!field||!tagsOn||phase==='results'){
  cv.hidden=true;return
 }
 if(!cv.hidden&&!uhd&&performance.now()-lastLabels<31)return;
 lastLabels=performance.now();cv.hidden=false;
 const width=innerWidth,height=innerHeight,ratio=Math.min(uhd?2:qualityKey==='lite'&&width>1000?1:1.25,devicePixelRatio);
 if(cv.width!==Math.round(width*ratio)||cv.height!==Math.round(height*ratio)){
  cv.width=Math.round(width*ratio);cv.height=Math.round(height*ratio)
 }
 c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,width,height);
 const visible=[];
 for(const b of field.bots){
  let o=opponents[b.id];if(!o.visible)continue;
  let distance=o.position.distanceTo(cam.position);if(distance>108)continue;
  projected.copy(o.position);projected.y+=1.63;projected.project(cam);
  if(Math.abs(projected.x)>.99||Math.abs(projected.y)>.98||Math.abs(projected.z)>1)continue;
  visible.push({b,distance,x:(1+projected.x)*width/2,y:(1-projected.y)*height/2})
 }
 visible.sort((a,b)=>a.distance-b.distance);
 const boxes=[];
 for(let {b,distance,x,y} of visible){
  let size=clamp(width/105,11,18)*clamp(1.14-distance*.006,.81,1.12);
  c.font='bold '+size+'px Arial';
  const label=distance>55?b.name.split(' ')[0]:b.name;
  const w=c.measureText(label).width+size*3.6,h=size*1.85;
  let left=clamp(x-w/2,5,width-w-5),top=y-h-7;
  for(let box of boxes)if(left<box.right+4&&left+w>box.left-4&&top+h>box.top-4)top=box.top-h-4;
  if(top<height*.095||y-top>height*.25)continue;
  boxes.push({left,right:left+w,top});
  let ink='#'+b.color.toString(16).padStart(6,'0');
  c.globalAlpha=clamp((108-distance)/28,0,1);
  c.fillStyle=ink;c.fillRect(x-1,top+h,2,y-top-h);
  c.beginPath();c.roundRect(left,top,w,h,4);c.fillStyle='rgba(11,14,28,.91)';c.fill();
  c.fillStyle=ink;c.fillRect(left+1,top+1,size*2.25,h-2);
  c.textBaseline='middle';c.fillStyle='#0c1020';c.textAlign='center';c.fillText('P'+(order.indexOf(b)+1),left+size*1.2,top+h*.53);
  c.textAlign='left';c.fillStyle='white';c.fillText(label,left+size*2.85,top+h*.53)
 }
 c.globalAlpha=1
}
