const paints=[['Amethyst','#6210b4'],['Glacier','#cfe7fb'],['Vermilion','#db2417'],['Lagoon','#04ae9a'],['Solar','#ffb814'],['Cobalt','#144bdc'],['Obsidian','#202237']];
let phase='lobby',field=null,lights=0,ready=false,guide=racingGuide(),motor;
let opponents=[],eventSeed=randomSeed(),eventGrid=drawGrid(eventSeed),tagsOn=true;
let stored={};try{stored=JSON.parse(localStorage.jurtuSetup||'{}')}catch{}
if(!stored?.qualityVersion || !qualityProfiles[stored.graphics] || (compactBuild&&!stored.compact))stored={...stored,graphics:defaultQuality};
const signaturePaint={gt3:'#6210b4',vela:'#db2417',aero:'#04ae9a'};
const modelPaint={...signaturePaint,...stored.modelPaint};
if(!stored.modelPaint&&stored.custom)modelPaint[stored.modelChoice||'gt3']=stored.custom;
if(!stored.paintVersion&&modelPaint.aero==='#144bdc')modelPaint.aero=signaturePaint.aero;
const settingIds=['fuel','intro','modelChoice','compound','weather','sunlight','wing','spring','bias','absLevel','tcLevel','engineer','useGhost','motion','tags','session','distance','laps','level','custom','finish','cameraMode','line','graphics','audioMode','preview'];
function storeSetup(){try{localStorage.jurtuSetup=JSON.stringify({qualityVersion:1,paintVersion:1,modelPaint,compact:compactBuild,...Object.fromEntries(settingIds.map(id=>[id,$(id).value]))})}catch{}}
function tune(){
 selectModel();modelPaint[activeBody]=$('custom').value;
 needsFrame=true;
 let solo=$('session').value==='solo',online=$('session').value==='online';
 $('onlinePanel').hidden=!online;
 $('lapsRow').hidden=$('paceRow').hidden=solo;$('paceRow').hidden=solo||online;
 $('entries').replaceChildren();
 for(let slider of document.querySelectorAll('#strategy input'))slider.nextElementSibling.textContent=slider.value+(['spring','bias'].includes(slider.id)?'%':slider.id==='fuel'?' L':'');
 tagsOn=$('tags').value==='1';$('shuffle').hidden=solo;
 if(championship.active())eventGrid=championship.grid(eventSeed);
 const lineup=solo?[eventGrid.find(p=>p.id===7)]:eventGrid;
 lineup.forEach((driver,i)=>{
  let you=driver.id===7;
  let row=document.createElement('div');row.innerHTML='<span>0'+(i+1)+'</span><i></i>'+driver.name+'<span>'+modelNames[you?activeBody:driver.model]+' · '+(solo?'Solo':driver.skill)+'</span>';
  if(you)row.style.color='#c5fa49';
  row.querySelector('i').style.background=you?$('custom').value:'#'+driver.color.toString(16).padStart(6,'0');$('entries').append(row)
 });
 $('format').textContent=solo?'Set a personal best. Compare sector splits and chase your best lap on the map.':'Starting P'+(lineup.findIndex(p=>p.id===7)+1)+' of 8  •  Mixed skill grid';
 if(online)$('format').textContent=location.protocol==='file:'?'Launch Host Jurtu GT3.command to play with friends.':'2–8 players · Leave code blank to host. Use the same server address as your friends.';
 if(ready)$('start').innerHTML=(online?'HOST / JOIN ROOM':solo?'START TIME TRIAL':'START RACE')+'<span>→</span>';
 let color=$('custom').value,finish=$('finish').value;
 $('paintName').textContent=paints.find(p=>p[1]===color)?.[0]||'Custom';
 for(let button of $('swatches').children)button.classList.toggle('chosen',button.dataset.color===color);
 let paint=mats.Amethyst;paint.color.set(color);
 paint.roughness=finish==='Satin'?.59:.22;paint.metalness=finish==='Gloss'?.08:.46;paint.clearcoat=finish==='Satin'?.12:1;
 muted=$('audioMode').value==='0';if(qualityKey!==$('graphics').value)setQuality($('graphics').value)
 championship.configure();storeSetup()
}
function setupLobby(){
 for(let id of settingIds){
  let field=$(id);if(stored?.[id]!==undefined)field.value=stored[id];
  if(field.value==='')field.selectedIndex=0;
  field.oninput=tune
 }
 $('custom').value=modelPaint[$('modelChoice').value];
 $('modelChoice').oninput=()=>{$('custom').value=modelPaint[$('modelChoice').value];tune()};
 for(let [name,color] of paints){
  let button=document.createElement('button');button.title=name;button.setAttribute('aria-label',name);button.dataset.color=color;button.style.setProperty('--paint',color);
  button.onclick=()=>{$('custom').value=color;tune()};$('swatches').append(button)
 }
 for(let tab of document.querySelectorAll('[data-tab]'))tab.onclick=()=>{
  for(let item of document.querySelectorAll('[data-tab]')){
   item.classList.toggle('active',item===tab);$(item.dataset.tab).hidden=item!==tab
  }
 };
 championship.setup();let ctx=$('layout').getContext('2d');ctx.beginPath();
 for(let p of track)ctx.lineTo((city?28:39)+p.x*(city?.087:.043),69-p.y*(city?.087:.043));
 ctx.closePath();ctx.lineWidth=4;ctx.strokeStyle='#c5fa49';ctx.stroke();
 $('shuffle').onclick=reshuffle;$('start').onclick=()=>{if(championship.launch())return;if($('session').value==='online')rooms.enter();else{startEvent(false);if(field&&$('intro').value==='1')show.begin()}};$('again').onclick=openLobby;
 setQuality($('graphics').value);ready=true;$('start').disabled=false;tune();openLobby();let switching=false;
 try{switching=!!sessionStorage.getItem('jgt3Switch');sessionStorage.removeItem('jgt3Switch')}catch{}
 if(!switching)carPicker()
}
function openLobby(){
 championship.leave();
 show.reset();rooms.leave();details.restore();document.body.classList.remove('helmet');
 document.body.classList.remove('classified');vehicle.visible=true;cam.clearViewOffset();
 if(field){eventSeed=randomSeed();eventGrid=drawGrid(eventSeed)}
 weekend.close();phase='lobby';document.body.classList.add('lobby');$('garage').hidden=false;$('results').hidden=true;
 for(let o of opponents)o.visible=false;
 field=null;reset();mode=0;guide.mesh.visible=false;keys.clear();if(audio)audio.suspend();
 $('status').textContent='';tune()
}
function lobbyCamera(){
 const a=[-2.38,-1.57,-.79][$('preview').selectedIndex],height=vehicle.position.y;
 let dist=Math.max(8.65,12.6/cam.aspect)*($('modelChoice').value==='gt3'?1:1.15);
 cam.position.set(Math.sin(a)*dist,height+1.52,Math.cos(a)*dist);
 cam.up.set(0,1,0);cam.lookAt(0,height+.63,0);cam.fov=Math.min(63,36/cam.aspect*1.48);
 cam.setViewOffset(innerWidth,innerHeight,-innerWidth*.176,0,innerWidth,innerHeight)
}
const modelNames={gt3:'GT3',vela:'Vela R',aero:'Aero LT'};
const rivalTemplates={},rivalLOD={};
function distantTemplate(model){
 const base=new T.Group();
 for(const [m,raw,indices] of distantCars[model]){
  const g=new T.BufferGeometry(),buf=new T.InterleavedBuffer(Float32Array.from(decode(raw,Int16Array),v=>v*.0001),6);
  g.setAttribute('position',new T.InterleavedBufferAttribute(buf,3,0));
  g.setAttribute('normal',new T.InterleavedBufferAttribute(buf,3,3));
  g.setIndex(new T.BufferAttribute(decode(indices,Uint16Array),1));
  const o=new T.Mesh(g,mats[m]);o.name=m;base.add(o)
 }
 return base
}
function rivalTemplate(dataSet){
 let base=new T.Group(),components={body:base};
 for(let [g,m,c,data,indices] of dataSet){
  let geo=new T.BufferGeometry(),stride=logos[m]?8:6;
  let v=new T.InterleavedBuffer(Float32Array.from(decode(data,Int16Array),x=>x*.0001),stride);
  geo.setAttribute('position',new T.InterleavedBufferAttribute(v,3,0));geo.setAttribute('normal',new T.InterleavedBufferAttribute(v,3,3));
  if(stride===8)geo.setAttribute('uv',new T.InterleavedBufferAttribute(v,2,6));
  geo.setIndex(new T.BufferAttribute(decode(indices,Uint32Array),1));
  let o=components[g];
  if(!o){
   o=components[g]=pivot(base,g.includes('left')?.898:-.898,.35,g.includes('Front')?-1.36:1.36);o.name='axle'
  }
  if(g!=='body')geo.translate(-o.position.x,-o.position.y,-o.position.z);
  let mat=mats[m]||mats.Carbon;
  if(m==='Tinted polycarbonate')mat=new T.MeshStandardMaterial({color:0x101825,roughness:.16,side:T.DoubleSide});
  let mesh=new T.Mesh(geo,mat);mesh.name=m;mesh.castShadow=m==='Amethyst';o.add(mesh)
 }
 base.add(shade.clone());
 dataSet.length=0;
 return base
}
function buildRivals(){
 if(!rivalTemplates.gt3){
  rivalTemplates.gt3=rivalTemplate(gridData);
  rivalTemplates.vela=rivalTemplate(velagridData);
  rivalTemplates.aero=rivalTemplate(aerogridData)
 }
 for(const bot of field.bots){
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
  const low=(rivalLOD[bot.model]??=distantTemplate(bot.model)).clone();
  for(const child of low.children){
   if(child.name==='Amethyst')child.material=model.userData.paint;
   if(child.name==='Ruby')child.material=model.userData.tail
  }
  model.userData.low=low;low.visible=false;model.add(low);scene.add(model);opponents[id]=model
 }

}
function startEvent(restart=false){
 $('carPicker').hidden=true;
 show.reset();details.restore();
 needsFrame=true;
 if(!ready)return;
 vehicle.visible=true;document.body.classList.remove('classified');
 sound();reset();cam.clearViewOffset();mode=+$('cameraMode').value;
 document.body.classList.remove('lobby');$('garage').hidden=$('results').hidden=true;
 guide.mesh.visible=$('line').value==='1';
 if($('session').value!=='solo'){

  if(restart&&!championship.active())reshuffle();
  const opts=championship.options();
  field=rooms.race()||new Field(opts.level,opts.laps,guide,eventSeed,opts.career?eventGrid:null);
  field.career=!!opts.career;
  if(!field.online&&field.laps>=6){
   for(const bot of field.bots){
    bot.stint=city?6:4;
    bot.boxLap=Math.min(field.laps-1,bot.stint+bot.id%3-1)
   }
  }
  field.player.model=activeBody;for(const o of opponents)o.visible=false;buildRivals();
  for(let b of field.bots)opponents[b.id].userData.paint.color.set(b.color);
  let p=place(field.player.s,field.player.b);car=new Vehicle(p.x,p.y,p.h);progress=field.player.s/interval;near=wrap(progress);camH=p.h;
  lights=field.online?rooms.lights():3;phase='lights'
 }else{field=null;phase='drive';for(let o of opponents)o.visible=false}
 weekend.start();last=performance.now();acc=0;$('start').blur()
}
function showBots(viewX=car.x,viewY=car.y){
 if(!field)return;
 for(let bot of field.bots){
  let o=opponents[bot.id],run=bot.finish?Math.max(0,field.time-bot.finish):0;
  const travel=run*Math.max(12,bot.v),p=place(bot.s+travel,bot.b);
  o.visible=!bot.dnf&&travel<145&&Math.hypot(p.x-viewX,p.y-viewY)<375;if(!o.visible)continue;
  o.position.set(p.x,p.z,-p.y);o.rotation.set(Math.atan(p.grade),-p.h-Math.atan2(bot.swerve,Math.max(13,bot.v)),-Math.atan(p.bank),'YXZ');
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
 if(!cv.hidden&&qualityKey==='auto'&&performance.now()-lastLabels<31)return;
 lastLabels=performance.now();cv.hidden=false;
 const width=innerWidth,height=innerHeight,ratio=Math.min(uhd?2:1.25,devicePixelRatio);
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

// Still cards share one studio. Only the active tile runs the turntable.
function carPicker(){
 const list=$('carList'),panel=$('carPicker'),preview=pickerAudio(panel);
 const studio=new T.Scene(),camera=new T.PerspectiveCamera(21,1.72,.1,35);
 studio.environment=scene.environment;
 const key=new T.DirectionalLight(0xfff5e8,3),rim=new T.DirectionalLight(0xc4d6ff,3.2);
 key.position.set(-4,7,-3);rim.position.set(4,3,5);
 studio.add(key,rim,new T.HemisphereLight(0xf3f6ff,0x9299b9,1.55));
 const width=compactBuild?602:860,height=compactBuild?350:500;
 const target=new T.WebGLRenderTarget(width,height);
 target.texture.colorSpace=T.SRGBColorSpace;
 const pixels=new Uint8Array(width*height*4),frame=new ImageData(width,height),rowBytes=width*4;
 const showcase=new T.Group();studio.add(showcase);vehicle.updateMatrixWorld(true);
 const inv=vehicle.matrixWorld.clone().invert(),paint=mats.Amethyst.clone();
 const lamps=new T.MeshBasicMaterial({color:0x8194a3,side:T.DoubleSide});
 const glow=canvas(128,128),gradient=glow.createRadialGradient(64,64,0,64,64,64);
 for(const [r,a] of [[0,1],[.09,.94],[.2,.48],[.43,.17],[1,0]])gradient.addColorStop(r,'rgba(167,218,255,'+a+')');
 glow.fillStyle=gradient;glow.fillRect(0,0,128,128);
 const halo=texture(glow),lights=new T.Group();showcase.add(lights);
 const flare=new T.SpriteMaterial({map:halo,transparent:true,depthWrite:false});
 const beam=new T.MeshBasicMaterial({map:halo,transparent:true,depthWrite:false,side:T.DoubleSide,opacity:.64});
 const tailLens=new T.MeshBasicMaterial({color:0x641022,side:T.DoubleSide});
 const rearGlow=new T.SpriteMaterial({map:halo,color:0xff0b04,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
 const rearPool=new T.MeshBasicMaterial({map:halo,color:0xff1005,transparent:true,opacity:.55,depthWrite:false,side:T.DoubleSide});
 const plane=new T.PlaneGeometry(1,1);
 function addTails(group,id){
  const back=new T.Group();group.add(back);
  for(const sign of [-1,1]){
   const spots=id==='vela'?[[.494,.46,2.31],[.717,.46,2.27]]:
    id==='aero'?[[.12,.44,2.77],[.37,.43,2.66],[.61,.42,2.49]]:
    [[.14,.62,2.32],[.43,.61,2.28],[.74,.6,2.2]];
   for(const [x,y,z] of spots){
    const light=new T.Sprite(rearGlow);light.position.set(sign*x,y,z);
    light.scale.set(id==='vela'?.51:.79,id==='vela'?.47:.27,1);back.add(light)
   }
   const ground=new T.Mesh(plane,rearPool);ground.rotation.x=-Math.PI/2;
   ground.position.set(sign*.54,.015,id==='aero'?2.72:2.39);ground.scale.set(1.17,.88,1);back.add(ground)
  }
  return back
 }
 const mounts={gt3:[.711,.61,-2.035],vela:[.746,.629,-2.133],aero:[.536,.435,-2.345]};
 for(const side of [-1,1]){
  const lamp=new T.Group();lights.add(lamp);
  const glow=new T.Sprite(flare);glow.scale.set(.89,.65,1);lamp.add(glow);
  const glint=new T.Sprite(flare);glint.scale.set(1.24,.082,1);lamp.add(glint);
  const pool=new T.Mesh(plane,beam);pool.rotation.x=-Math.PI/2;pool.scale.set(1.08,1.45,1);lamp.add(pool)
 }
 const entries=new Map();
 let drag=null,active=null,request=0,startedAt=0,lastDraw=0,disposed=false;
 function draw(entry,angle,on){
  if(!entry.group.visible){
   for(const item of entries.values())item.group.visible=item===entry
  }
  const {id,ctx}=entry;
  paint.color.set(modelPaint[id]);lamps.color.set(on?0xf1fbff:0x8194a3);
  entry.tails.visible=on;tailLens.color.set(on?0xff132d:0x641022);
  rearGlow.opacity=.74*Math.max(0,-Math.cos(angle-.753));
  entry.angle=angle;
  showcase.rotation.y=angle;lights.visible=on;
  const [x,y,z]=mounts[id];
  lights.children.forEach((lamp,i)=>{
   lamp.position.set(i?x:-x,y,z);
   lamp.children[2].position.set(0,.016-y,-.31)
  });
  flare.opacity=Math.min(1,Math.max(0,1.6*Math.cos(angle-.753)));
  camera.position.set(-5.6,2.02,-5.98).multiplyScalar(id==='aero'?1.065:1);
  camera.fov=21+2.5*Math.min(1,Math.abs(angle)/.55);
  camera.lookAt(0,.74,0);camera.updateProjectionMatrix();
  const prev=renderer.getRenderTarget(),alpha=renderer.getClearAlpha();
  try{
   renderer.setClearAlpha(0);renderer.setRenderTarget(target);renderer.render(studio,camera);
   renderer.readRenderTargetPixels(target,0,0,width,height,pixels)
  }finally{renderer.setRenderTarget(prev);renderer.setClearAlpha(alpha)}
  for(let row=0;row<height;row++)frame.data.set(pixels.subarray(row*rowBytes,(row+1)*rowBytes),(height-1-row)*rowBytes);
  ctx.putImageData(frame,0,0)
 }
 function stop(){
  cancelAnimationFrame(request);
  if(drag){drag.button.classList.remove('dragging');drag=null}
  if(active){active.ctx.putImageData(active.still,0,0);active=null}
 }
 function animate(now){
  if(!active||panel.hidden||document.hidden){stop();return}
  if(now-lastDraw>=(compactBuild?40:30)){
   const t=Math.max(0,(now-startedAt)/1000);
   draw(active,t*Math.PI/6,true);lastDraw=now
  }
  request=requestAnimationFrame(animate)
 }
 function start(entry){
  if(active===entry||disposed||panel.hidden)return;
  stop();active=entry;startedAt=lastDraw=performance.now();draw(entry,0,true);
  request=requestAnimationFrame(animate)
 }
 function close(){
  if(disposed)return;
  disposed=true;stop();preview.close();window.removeEventListener('blur',stop);
  for(const e of entries.values())e.still=null;
  entries.clear();showcase.clear();target.dispose();paint.dispose();lamps.dispose();
  tailLens.dispose();rearGlow.dispose();rearPool.dispose();halo.dispose();flare.dispose();plane.dispose();beam.dispose()
 }
 window.addEventListener('blur',stop);
  for(const [id,spec] of Object.entries(models)){
   const color=modelPaint[id],button=document.createElement('button');
   button.type='button';button.dataset.car=id;button.style.setProperty('--paint',color);
   button.innerHTML='<div class="studio"><canvas width="860" height="500"></canvas><span class="pickColour"></span></div><div class="pickInfo"><strong>Jurtu '+modelNames[id]+'</strong><small>AWD &nbsp; / &nbsp; '+spec.power+' KW &nbsp; / &nbsp; '+spec.mass.toLocaleString('en-US')+' KG</small><span>'+spec.note+'</span><b>SELECT CAR</b></div>';
   button.querySelector('.pickColour').textContent=paints.find(p=>p[1]===color)?.[0]||'Custom paint';
   let moved=false;
   button.onclick=e=>{
    if(moved&&e.detail){e.preventDefault();return}
    close();
    $('modelChoice').value=id;$('modelChoice').oninput();
    panel.hidden=true;$('garage').hidden=false;
    document.querySelector('[data-tab=event]').click();needsFrame=true
   };
   const tile=document.createElement('div'),speaker=document.createElement('button');
   tile.className='pickTile';speaker.type='button';speaker.className='audition';
   speaker.setAttribute('aria-label','Rev Jurtu '+modelNames[id]);speaker.title='Rev Jurtu '+modelNames[id];
   speaker.innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14"/></svg>';
   tile.append(button,speaker);list.append(tile);preview.bind(tile,button,speaker);
   const group=new T.Group();group.visible=false;showcase.add(group);
   for(const mesh of carMeshes[id]){
    const mat=mesh.material===mats.Amethyst?paint:mesh.material===mats.LED?lamps:mesh.material===mats.Ruby?tailLens:mesh.material;
    const part=new T.Mesh(mesh.geometry,mat);
    part.applyMatrix4(inv.clone().multiply(mesh.matrixWorld));group.add(part)
   }
   const ctx=button.querySelector('canvas').getContext('2d');
   ctx.canvas.width=width;ctx.canvas.height=height;
   const entry={group,id,ctx,tails:addTails(group,id)};entries.set(id,entry);draw(entry,0,false);
   entry.still=new ImageData(frame.data.slice(),width,height);
   const palette=document.createElement('div'),custom=document.createElement('input');
   palette.className='pickPaint';palette.setAttribute('role','group');
   palette.setAttribute('aria-label','Jurtu '+modelNames[id]+' paint');
   function markPaint(value){
    const name=paints.find(p=>p[1]===value)?.[0];
    button.style.setProperty('--paint',value);
    button.querySelector('.pickColour').textContent=name||'Custom paint';
    for(const dot of palette.querySelectorAll('button'))dot.setAttribute('aria-pressed',String(dot.dataset.paint===value));
    custom.value=value;custom.classList.toggle('customChosen',!name)
   }
   function repaint(value){
    if(disposed||value===modelPaint[id])return;
    modelPaint[id]=value;markPaint(value);
    if(id===activeBody)$('custom').value=value;
    storeSetup();
    // Refresh the resting thumbnail without losing a manually chosen angle.
    const angle=entry.angle;
    draw(entry,0,false);entry.still.data.set(frame.data);
    if(active===entry)draw(entry,angle,true)
   }
   for(const [name,value] of paints){
    const dot=document.createElement('button');dot.type='button';dot.dataset.paint=value;
    dot.title=name;dot.setAttribute('aria-label',name);dot.style.setProperty('--swatch',value);
    dot.onclick=()=>repaint(value);palette.append(dot)
   }
   custom.type='color';custom.title='Custom paint';custom.setAttribute('aria-label','Custom paint');
   custom.oninput=custom.onchange=()=>repaint(custom.value);
   palette.append(custom);tile.append(palette);markPaint(color);
   button.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary||drag)return;
    moved=false;start(entry);
    drag={button,pointer:e.pointerId,x:e.clientX,width:button.clientWidth};
    if(e.isTrusted)button.setPointerCapture(e.pointerId)
   });
   button.addEventListener('pointermove',e=>{
    if(drag?.button!==button||drag.pointer!==e.pointerId)return;
    const dx=e.clientX-drag.x;
    if(!moved){
     if(Math.abs(dx)<5)return;
     moved=true;drag.angle=entry.angle;button.classList.add('dragging');
     cancelAnimationFrame(request)
    }
    // One card width turns the model through a complete revolution.
    drag.next=drag.angle-dx*2*Math.PI/drag.width;
    if(!drag.scheduled){
     const current=drag;current.scheduled=true;
     request=requestAnimationFrame(()=>{
      current.scheduled=false;
      if(drag===current)draw(entry,current.next,true)
     })
    }
   });
   function release(e){
    if(drag?.button!==button||drag.pointer!==e.pointerId)return;
    if(moved){cancelAnimationFrame(request);draw(entry,drag.next,true)}
    drag=null;button.classList.remove('dragging');
    if(e.type==='pointercancel')stop()
   }
   button.addEventListener('pointerup',release);
   button.addEventListener('pointercancel',release);
   button.addEventListener('lostpointercapture',release);
   tile.addEventListener('pointerenter',e=>{if(!drag&&e.pointerType!=='touch')start(entry)});
   tile.addEventListener('pointerleave',e=>{if(!drag&&e.pointerType!=='touch'&&active===entry)stop()});
   tile.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))start(entry)});
   tile.addEventListener('focusout',e=>{if(active===entry&&!tile.contains(e.relatedTarget)&&!tile.matches(':hover'))stop()});
   speaker.addEventListener('click',()=>start(entry))
  }
 $('garage').hidden=true;panel.hidden=false;
 list.onkeydown=e=>{
  if(e.target.closest('.pickPaint'))return;
  const index=[...list.children].indexOf(e.target.closest('.pickTile'));
  if(index<0||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();list.children[(index+(/Left|Up/.test(e.key)?2:1))%3].firstElementChild.focus()
 }
}
