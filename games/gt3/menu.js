// The lobby: the menu between the races. Its words are in gt3.html, its look is in style.css, and garage.js puts its settings into the
// game (tune). Here are the tabs, the keys and the gamepad (for "Choose your car" too, see picker.js), and the picture behind it: your
// car at the finish line, and a camera that moves slowly round it. In the garage the mouse or a finger turns the car.
// While phase is 'lobby', play.js draws with menu.draw(), also the showroom.
const menu=(()=>{
 const lobby=$('garage'),view=$('view'),choice=$('modelChoice'),body=document.body,calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
 const tabs=[...lobby.querySelectorAll('[data-tab]')];let page='event';
 function tab(name){
  if(page!==name)stopWaiting();
  page=body.dataset.tab=name;
  for(const b of tabs){b.classList.toggle('active',b.dataset.tab===name);$(b.dataset.tab).hidden=b.dataset.tab!==name}
 }
 for(const b of tabs)b.onclick=()=>tab(b.dataset.tab);

 // ---- Keys and gamepad ----
 // The arrow keys, WASD or the stick go from one thing to the next, and left and right change a list or a slider.
 addEventListener('pointerdown',()=>body.classList.remove('byPad'),true);
 const ways={ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right'};
 const room=()=>picker.open?$('carPicker'):lobby,first=()=>picker.open?picker.first:$('start'),inside=()=>room().contains(document.activeElement);
 function key(e){
  if($('driverBook').open||$('loading')||show.active)return; // show: the showroom has buttons of its own.
  const way=ways[e.code];
  if(e.code==='Enter'&&!inside()&&!e.repeat){if(picker.open){body.classList.add('byPad');first().focus()}else $('start').click()}
  if(way){e.preventDefault();press(way)}
 }
 function press(way){
  body.classList.add('byPad');const on=document.activeElement,by=way==='left'?-1:way==='right'?1:0;
  if(!inside())return first().focus();
  if(by&&on.tagName==='SELECT'){
   const n=on.options.length;if(!on.disabled&&n>1){on.selectedIndex=(on.selectedIndex+by+n)%n;on.oninput?.();on.onchange?.()}
   return
  }
  if(by&&on.type==='range'){by<0?on.stepDown():on.stepUp();on.oninput?.();return}
  // The nearest thing in that direction. From one car it goes to the next one.
  const all=[...room().querySelectorAll(by&&on.dataset.car?'[data-car]':'button,select,input,a')].filter(el=>!el.disabled&&el.offsetParent);
  const middle=el=>{const r=(el.querySelector('.studio')||el).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]},[x,y]=middle(on); // A car's paints are below its picture.
  let best=null,least=1e9;
  for(const el of all){
   if(el===on)continue;
   const [u,v]=middle(el),dx=u-x,dy=v-y,[along,across]=by?[dx*by,Math.abs(dy)]:[way==='up'?-dy:dy,Math.abs(dx)];
   if(along<5||by&&across>along*2)continue;
   const far=along+across*(by?3:.3);if(far<least){least=far;best=el}
  }
  if(best){best.focus();best.scrollIntoView({block:'nearest'})}
 }
 let padWas='';
 function gamepad(){
  const pad=navigator.getGamepads?.()[0];if(!pad)return;
  const b=i=>pad.buttons[i]?.pressed,[x=0,y=0]=pad.axes;
  const now=b(12)||y<-.6?'up':b(13)||y>.6?'down':b(14)||x<-.6?'left':b(15)||x>.6?'right':b(0)?'go':b(1)?'back':b(4)?'before':b(5)?'after':'';
  if(now===padWas)return;padWas=now;
  if(!now||$('loading'))return;
  if($('driverBook').open){if(now==='go'||now==='back')$('driverBook').close();return}
  if(show.active){if(now==='back')$('shut').click();return}
  if(now==='go'){if(inside())document.activeElement.click();else first().focus()}
  else if(now==='before'||now==='after'){if(!picker.open)tab(tabs[(tabs.findIndex(t=>t.dataset.tab===page)+(now==='after'?1:tabs.length-1))%tabs.length].dataset.tab)}
  else if(now!=='back')press(now)
 }

 // ---- The picture behind it ----
 // How far round the car the camera stands in each of the three views (0: behind it, -1.57: at its left, -3.14: in front of it).
 const VIEWS=[-2.38,-1.57,-.79];
 // base: the view that is picked. hand and rise: how far the player has turned the car. near: under 1 the camera is closer.
 let base=VIEWS[0],chosen=0,hand=0,rise=0,spin=0,drag=null,near=1,long=1,clock=0,roll=0,rolling=false;
 const light={sun:city?0:1,rain:0};
 function camera(elapsed,spot){
  const soft=rate=>calm||!elapsed?1:1-Math.exp(-elapsed*rate),upright=cam.aspect<1,view=$('preview').selectedIndex;
  if(view!==chosen){chosen=view;hand=Math.atan2(Math.sin(hand),Math.cos(hand));base+=hand;hand=rise=spin=0}
  else if(page!=='paint'&&hand){base+=Math.atan2(Math.sin(hand),Math.cos(hand));hand=spin=0}
  if(page!=='paint')rise+=-rise*soft(3);
  if(!drag){hand+=spin*elapsed;spin*=Math.exp(-elapsed*2.6)}
  base+=(VIEWS[view]-base)*soft(3);near+=(1-near)*soft(1.7);long+=((activeBody==='gt3'?1:1.15)-long)*soft(4);
  const sway=calm?0:1,a=base+hand+sway*.075*Math.sin(clock*.27)+car.h,far=(upright?8.65:Math.max(8.65,12.6/cam.aspect))*long*near*(1-sway*.02*Math.sin(clock*.19));
  cam.up.set(0,1,0);cam.position.set(spot.x+Math.sin(a)*far,spot.y+1.52+rise+sway*.13*Math.sin(clock*.16),spot.z+Math.cos(a)*far);
  cam.lookAt(spot.x,spot.y+.63,spot.z);cam.fov=upright?Math.atan(.31/cam.aspect)*114.6:Math.min(63,36/cam.aspect*1.48);
  // The menu is at the left and the car beside it. On an upright screen the car is above the menu.
  cam.setViewOffset(innerWidth,innerHeight,upright?0:-innerWidth*.176,upright?innerHeight*.27:0,innerWidth,innerHeight)
 }
 // The sky and the time of day are those of the race. The lamp of the car stands beside the camera here, so that the paint shines.
 function weather(elapsed,spot,state){
  const event=raceOptions(),want=climate(event.weather,event.light,0),k=calm||!elapsed?1:1-Math.exp(-elapsed*2.8);
  light.sun+=(want.sun-light.sun)*k;light.rain+=(want.rain-light.rain)*k;const night=1-light.sun;
  Object.assign(state,{sun:light.sun,rain:light.rain,water:light.rain,light:event.light,t:state.t+elapsed});
  sun.target.position.copy(spot);sun.position.set(spot.x+63,spot.y+78,spot.z-85);weekend.fx.environment(state);
  const lamp=weekend.fx.lamp,side=Math.atan2(cam.position.x-spot.x,cam.position.z-spot.z)+car.h;
  lamp.position.set(Math.sin(side+.5)*8,4.4,Math.cos(side+.5)*8);lamp.target.position.set(0,.4,0);lamp.angle=.44;lamp.penumbra=1;lamp.color.set(0xffffff);
  lamp.intensity=40+20*night;
  for(const m of [mats.Amethyst,mats.Trim,glass])m.envMapIntensity=1.05-.43*night
 }
 // Another car rolls to its place.
 function arrive(){if(!calm&&phase==='lobby'){roll=-7;rolling=true}}
 function ride(elapsed){
  if(!rolling||activeBody!==choice.value)return; // It is still on its way.
  roll*=Math.exp(-elapsed*4.2);if(roll>-.004){roll=0;rolling=false}
 }
 // The rivals are put together behind the menu, one in each picture, and the graphics chip makes their shaders. So START has nothing to
 // wait for. The answer is whether there was one to make.
 function rivals(){
  if(!rivalsReady||$('session').value==='solo')return false;
  const next=eventGrid.find(o=>o.id!==7&&opponents[o.id]?.name!==o.model);
  if(next){buildRivals([next]);opponents[next.id].visible=false;prepare(opponents[next.id])}
  return !!next
 }
 let shadows=0;
 function set(elapsed){
  const road=surface(car.x,car.y),spot=V(car.x,road.height,-car.y);clock+=elapsed;ride(elapsed);
  vehicle.position.set(spot.x+Math.sin(car.h)*roll,spot.y,spot.z-Math.cos(car.h)*roll);vehicle.rotation.set(Math.atan(road.grade),-car.h,-Math.atan(road.bank),'YXZ');
  shell.position.y=-car.z;shell.rotation.set(car.pitch,0,car.roll);
  axles.forEach((o,i)=>{o.position.y=.35;o.rotation.y=0;o.children[0].rotation.x=-car.wheels[i].spin-roll/.35});
  groups.steer.rotation.z=groups.Brake.rotation.x=groups.Throttle.rotation.x=0;
  camera(elapsed,spot);if(show.active)show.camera(elapsed);
  weather(elapsed,spot,weekend.state);
  sky.position.copy(vehicle.position);glass.opacity=.67;
  const to=Math.atan2(vehicle.position.x-cam.position.x,cam.position.z-vehicle.position.z);
  nearbyGrass();forest3D.update(car.x,-car.y,uhd,to,true,qualityKey==='lite');
  details.frame(elapsed,.12,'N');
  if(renderer.shadowMap.enabled&&!weekend.fx.overcast&&(needsFrame||rolling||show.active||++shadows%20===0))renderer.shadowMap.needsUpdate=true;
  cam.updateProjectionMatrix()
 }
 function draw(elapsed){set(elapsed);renderer.render(scene,cam);heatHaze();needsFrame=false;frameID++}

 view.addEventListener('pointerdown',e=>{if(phase==='lobby'&&page==='paint'&&!show.active&&e.isPrimary){drag={id:e.pointerId,x:e.clientX,y:e.clientY,t:e.timeStamp};spin=0;try{view.setPointerCapture(e.pointerId)}catch{}}});
 view.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return;
  const step=(drag.x-e.clientX)*2.6*Math.PI/Math.max(600,innerWidth);hand+=step;rise=clamp(rise+(e.clientY-drag.y)*.012,-1,2.4);
  spin=.6*spin+.4*step/Math.max(.008,(e.timeStamp-drag.t)/1000);drag={id:e.pointerId,x:e.clientX,y:e.clientY,t:e.timeStamp}
 });
 for(const end of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(end,e=>{if(drag?.id===e.pointerId){spin=e.timeStamp-drag.t>90?0:clamp(spin,-5,5);drag=null}});

 return {
  calm,tab,key,arrive,set,draw,rivals,
  // In every picture of the loop, also while "Choose your car" covers the lobby.
  turn(){gamepad();rivals()},
  // The first time, and every time a race is left: the camera comes from close by.
  enter(){rolling=false;roll=0;near=calm?1:.84;needsFrame=true},
  leave(){body.classList.remove('byPad')}
 }
})();
