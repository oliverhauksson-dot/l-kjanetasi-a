// The main menu. Its words are in gt3.html, its look is in style.css.
// - A panel with four pages: home, race, garage and settings. menu.open(name) shows one, ◀ and Esc go back to home. It works with the
//   mouse, with fingers, with the arrow keys (or WASD) and Enter, and with a gamepad.
// - Behind it your car stands at the finish line, with the rivals behind it. At home a camera goes round it (SHOTS), in the garage you
//   turn it yourself. As long as phase is 'lobby', play.js draws with menu.draw(), also the showroom.
const menu=(()=>{
 const board=$('board'),dip=$('dip'),cursor=$('cursor'),view=$('view'),choice=$('modelChoice'),calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
 const pages={home:$('homePage'),race:$('racePage'),garage:$('garagePage'),settings:$('settingsPage')};
 let page='home',row=$('toRace');

 // ---- Pages ----
 function open(name){
  const home=name==='home',was=page;page=name;
  for(const key in pages)pages[key].hidden=key!==name;
  document.body.dataset.page=name;measure();
  if(home)mark(row);
  // With the mouse or a finger nothing gets the focus: on an iPhone that would open a list.
  if(byKeys())(home?row:name==='race'?$('start'):pages[name].querySelector('select,.go')).focus({preventScroll:true});
  if(was!==name){
   cut();
   if(!calm){
    const move=(el,frames,time)=>el.animate(frames,{duration:time,easing:'cubic-bezier(.2,.8,.2,1)'});
    move(pages[name],[{opacity:0,transform:`translateX(${home?-28:28}px)`},{opacity:1,transform:'none'}],260);
    move($('edge').firstElementChild,[{translate:'0 0'},{translate:`0 ${home?50:-50}%`}],520)
   }
  }
  needsFrame=true
 }
 function back(){if(page!=='home'){sound.back();open('home')}}
 // Race, career and time trial are the same page.
 function race(kind){
  const session=$('session');if(kind==='race'&&session.value==='endurance')kind='endurance';
  if(session.value!==kind){session.value=kind;session.oninput()}
  tab('event');open('race')
 }
 function tab(name){
  for(const b of document.querySelectorAll('[data-tab]')){b.classList.toggle('active',b.dataset.tab===name);$(b.dataset.tab).hidden=b.dataset.tab!==name}
 }
 // The lime bar behind the row that is picked, like your own name in the standings.
 function mark(el){
  row=el;for(const r of pages.home.children)r.classList.toggle('on',r===el);
  cursor.style.height=el.offsetHeight+'px';cursor.style.transform=`translateY(${el.offsetTop}px) skewX(-6deg)`
 }
 for(const [id,go] of [['toRace',()=>race('race')],['toCareer',()=>race('career')],['toTrial',()=>race('solo')],['toGarage',()=>open('garage')],['toSettings',()=>open('settings')]])
  $(id).onclick=()=>{sound.go();mark($(id));go()};
 for(const r of pages.home.querySelectorAll('.row')){
  r.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')mark(r)});r.addEventListener('focus',()=>mark(r))
 }
 for(const b of board.querySelectorAll('.back'))b.onclick=back;
 $('garageDone').onclick=back;
 for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>{sound.tick();tab(b.dataset.tab)};
 for(const b of document.querySelectorAll('[data-kind]'))b.onclick=()=>{sound.tick();$('session').value=b.dataset.kind;$('session').oninput()};
 for(const b of document.querySelectorAll('[data-circuit]'))b.onclick=()=>{sound.go();championship.change(!!+b.dataset.circuit)};
 // Every list gets a ‹ and a › beside it.
 for(const select of board.querySelectorAll('label select')){
  const box=document.createElement('span'),label=select.closest('label');box.className='step';select.replaceWith(box);
  const arrow=(by,text)=>{
   const b=document.createElement('button');b.type='button';b.tabIndex=-1;b.textContent=text;b.setAttribute('aria-hidden','true');b.onclick=e=>{e.preventDefault();step(select,by)};return b
  };
  box.append(arrow(-1,'‹'),select,arrow(1,'›'));label.htmlFor=select.id
 }
 function step(select,by){
  const n=select.options.length;if(select.disabled||n<2)return;
  const change=()=>{select.selectedIndex=(select.selectedIndex+by+n)%n;select.oninput?.()};
  sound.tick();if(select===choice&&!calm){dark(true);setTimeout(change,190)}else change()
 }
 // What stands at the right of the rows, and what belongs to the kind of race. (Called by tune().)
 function refresh(){
  const kind=$('session').value,name=city?'Harbour':'International',text=id=>$(id).selectedOptions[0].textContent;
  $('raceFact').textContent=name+', '+text(kind==='endurance'?'distance':'laps');
  $('careerFact').textContent=championship.title();
  const lap=bestLap();$('trialFact').textContent=lap?'Best '+time(lap):'No lap yet';
  $('garageFact').textContent=text('modelChoice');$('toGarage').style.setProperty('--bar',$('custom').value);
  $('raceTitle').textContent=kind==='career'?'Career':kind==='solo'?'Time trial':'Race';
  $('kinds').hidden=kind==='career'||kind==='solo';
  for(const b of $('kinds').children)b.setAttribute('aria-pressed',b.dataset.kind===kind);
  const grid=document.querySelector('[data-tab=gridTab]');grid.hidden=kind==='solo';if(grid.hidden&&grid.classList.contains('active'))tab('event');
  statBars()
 }
 let lapKey,lapTime;
 function bestLap(){
  const key='jgt3Records.solo'+modelSuffix();
  if(key!==lapKey||phase!=='lobby'){lapKey=key;lapTime=0;try{lapTime=unpackLap(JSON.parse(localStorage.getItem(key)),N)?.trace?.[N]||0}catch{}}
  return lapTime
 }
 // How the three cars compare, from the numbers they drive with.
 const strong={
  'Top speed':m=>Math.cbrt(m.power/m.drag),'Acceleration':m=>m.power/m.mass,'Grip in fast bends':m=>m.aero/m.mass
 };
 $('statBars').innerHTML=Object.keys(strong).map(k=>`<div><span>${k}</span><i><i></i></i></div>`).join('');
 function statBars(){
  Object.values(strong).forEach((value,i)=>{
   const all=Object.values(models).map(value),most=Math.max(...all),least=Math.min(...all);
   $('statBars').children[i].querySelector('i i').style.transform=`scaleX(${.45+.55*(value(models[choice.value])-least)/(most-least)})`
  })
 }

 // ---- Keys and gamepad ----
 const byKeys=()=>document.body.classList.contains('byKeys');
 addEventListener('pointerdown',()=>document.body.classList.remove('byKeys'),true);
 const ways={ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right'};
 function key(e){
  if($('driverBook').open||document.body.classList.contains('starting'))return;
  if(e.code==='Escape'){if(!e.repeat)back();return}
  const way=ways[e.code],on=document.activeElement;
  if(e.code==='Tab')document.body.classList.add('byKeys');
  if(e.code==='Enter'&&page==='home'&&!board.contains(on)){document.body.classList.add('byKeys');row.click()}
  if(!way||/left|right/.test(way)&&on.type==='range'&&/^Arrow/.test(e.code))return;
  e.preventDefault();press(way)
 }
 function press(way){
  document.body.classList.add('byKeys');const on=document.activeElement,by=way==='left'?-1:way==='right'?1:0;
  if(by&&on.tagName==='SELECT')return step(on,by);
  if(by&&on.type==='range'){by<0?on.stepDown():on.stepUp();on.oninput?.();return}
  // The nearest thing in that direction.
  const all=[...pages[page].querySelectorAll('button,select,input'),...board.querySelectorAll('.way a')].filter(el=>el.tabIndex>=0&&!el.disabled&&el.offsetParent);
  if(!all.includes(on)){(page==='home'?row:all.includes($('start'))?$('start'):all[0]).focus();return}
  const middle=el=>{const r=el.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]},[x,y]=middle(on);
  let best=null,least=1e9;
  for(const el of all){
   if(el===on)continue;
   const [u,v]=middle(el),dx=u-x,dy=v-y,[along,across]=by?[dx*by,Math.abs(dy)]:[way==='up'?-dy:dy,Math.abs(dx)];
   if(along<5||by&&across>along*2)continue;
   const far=along+across*(by?3:.3);if(far<least){least=far;best=el}
  }
  if(best){best.focus();best.scrollIntoView({block:'nearest'});sound.tick()}
 }
 let padWas='';
 function gamepad(){
  const pad=navigator.getGamepads?.()[0];if(!pad)return;
  const b=i=>pad.buttons[i]?.pressed,[x=0,y=0]=pad.axes;
  const now=b(12)||y<-.6?'up':b(13)||y>.6?'down':b(14)||x<-.6?'left':b(15)||x>.6?'right':b(0)?'go':b(1)?'back':'';
  if(now===padWas)return;padWas=now;
  if(now==='go'){const on=document.activeElement;if(board.contains(on))on.click();else if(page==='home')row.click()}else if(now==='back')show.active?$('shut').click():back();else if(now)press(now)
 }

 // ---- Sound: short ticks, and the engine in the garage ----
 let ctx=null;const revs={};
 function wake(){
  if(muted||!window.AudioContext||navigator.userActivation?.hasBeenActive===false)return false;
  ctx??=new AudioContext();if(ctx.state!=='running')ctx.resume().catch(()=>{});return true
 }
 function tone(from,to,length,volume,after=0){
  if(!wake())return;
  const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+after;o.type='triangle';
  o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+length);
  g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.0008,t+length);o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+length)
 }
 const sound={
  tick:()=>tone(1500,900,.035,.06),go(){tone(330,480,.06,.1);tone(660,820,.1,.09,.045)},back(){tone(620,360,.09,.08)}
 };
 let revving=0,playing=null;
 $('revEngine').onclick=()=>{
  revving=2.4;if(!wake())return;
  const id=activeBody,src=ctx.createBufferSource(),gain=ctx.createGain();try{playing?.stop()}catch{}
  src.buffer=revs[id]??=previewRev(ctx,id);gain.gain.value=.55;src.connect(gain);gain.connect(ctx.destination);src.start();playing=src;revving=2.4
 };

 // ---- The picture behind the panel ----
 // Each shot is the start and the end of a slow move of the camera: how far round the car (0 = behind it, 3.14 = in front of it, below
 // 0 = at its left), how far away, how high, the point it looks at (x, height, z in metres from the car, -z is ahead), and the lens.
 const SHOTS=[
  [[-2.46,7.9,1.15,0,.62,0,40],[-2.74,6.9,.8,0,.6,-.2,40]],
  [[1.96,7,.6,0,.58,-.6,42],[1.3,7,.74,0,.58,.55,42]],
  [[2.62,16,7.6,0,.3,4.5,42],[2.42,10.8,3,0,.45,1.4,42]],
  [[-.66,7.8,1.6,0,.62,0,41],[-.3,7,1.15,0,.64,.2,41]],
  [[2.98,9.6,.42,0,.75,0,34],[3.22,7.2,.5,0,.72,0,35]]
 ],TIME=8;
 let shot=0,at=0,now=SHOTS[0][0].slice(),from=null,blend=1,turn=-2.46,rise=1.15,spin=0,idle=0,drag=null,roll=0,rolling=false,black=false,panel=0,room=0,clock=0;
 const light={sun:city?0:.6,rain:0,day:0};
 function dark(on){if(black!==on){black=on;dip.classList.toggle('on',on)}}
 // From one page to the next the camera swings over from where it is.
 function cut(){from=now.slice();blend=0;if(page==='home'&&shot){shot=0;at=0}if(page==='garage'){turn=now[0];while(turn>0)turn-=2*Math.PI;while(turn< -2*Math.PI)turn+=2*Math.PI;spin=0;idle=9;rise=1.15}dark(false)}
 // panel: how much of the screen the panel takes, across or upwards. room follows it softly.
 function measure(){panel=innerWidth<innerHeight?board.offsetHeight:board.offsetWidth;if(row&&page==='home')mark(row)}
 addEventListener('resize',()=>{if(phase==='lobby')measure()});
 function wanted(elapsed){
  if(page==='race')return [2.5+.05*Math.sin(clock*.23),10.4,2.5+.25*Math.sin(clock*.17),0,.4,2,43];
  if(page==='garage'){
   if(!drag){spin*=Math.exp(-elapsed*2.6);idle+=elapsed;if(!calm&&idle>5)spin+=(.14-spin)*(1-Math.exp(-elapsed));turn+=spin*elapsed}
   return [turn,7.1,rise,0,.62,0,40]
  }
  if(!calm&&(at+=elapsed)>TIME){at=0;shot=(shot+1)%SHOTS.length;blend=1;dark(false)}else if(at>TIME-.42)dark(true);
  const [a,b]=SHOTS[shot],k=at/TIME;return a.map((v,i)=>v+(b[i]-v)*k)
 }
 function camera(elapsed,spot){
  now=wanted(elapsed);
  if(blend<1){
   blend=calm?1:Math.min(1,blend+elapsed/1.15);const k=blend*blend*blend*(blend*(6*blend-15)+10),to=now;
   now=to.map((v,i)=>{let d=v-from[i];if(!i)d=Math.atan2(Math.sin(d),Math.cos(d));return from[i]+d*k})
  }
  // The numbers are for a wide screen with the panel at the left. Where the car has less room, the camera goes back and sees wider.
  room+=(panel-room)*(calm||!elapsed?1:1-Math.exp(-elapsed*7));
  const w=innerWidth,h=innerHeight,upright=w<h,wide=upright?1:1-room/w,high=upright?1-room/h:1;
  const more=Math.sqrt(Math.max(.94,1.14/(w/h*wide),.74/high)),[a,r,y,tx,ty,tz,lens]=now;
  const put=(x,up,z)=>V(spot.x+x*Math.cos(car.h)-z*Math.sin(car.h),spot.y+up,spot.z+x*Math.sin(car.h)+z*Math.cos(car.h));
  cam.up.set(0,1,0);cam.position.copy(put(Math.sin(a)*r*more,y,Math.cos(a)*r*more));cam.lookAt(put(tx,ty,tz));
  cam.fov=Math.atan(Math.tan(lens*Math.PI/360)*more)*360/Math.PI;
  cam.setViewOffset(w,h,upright?0:-room/2,upright?room/2:0,w,h)
 }
 // The light of the menu is a low sun and one lamp beside the camera. The race page shows the weather and the time you pick.
 function weather(elapsed,spot,state){
  const event=page==='race'&&!show.active?championship.options():null,want=event?climate(event.weather,event.light,0):{sun:city?0:.6,rain:0},k=calm||!elapsed?1:1-Math.exp(-elapsed*2.8);
  light.sun+=(want.sun-light.sun)*k;light.rain+=(want.rain-light.rain)*k;light.day+=(+!!event-light.day)*k;
  Object.assign(state,{sun:light.sun,rain:light.rain,water:light.rain,light:event?.light||'Sunset',t:state.t+elapsed});
  sun.target.position.copy(spot);const d=light.day;sun.position.set(spot.x-70+133*d,spot.y+26+62*d,spot.z-80-5*d);
  weekend.fx.environment(state);
  const lamp=weekend.fx.lamp,side=Math.atan2(cam.position.x-spot.x,cam.position.z-spot.z)+car.h;
  lamp.position.set(Math.sin(side+.5)*8,4.4,Math.cos(side+.5)*8);lamp.target.position.set(0,.4,0);lamp.angle=.44;lamp.penumbra=1;lamp.color.set(0xffffff);
  lamp.intensity=(city?330:195)*(1-.4*light.day*light.sun);
  for(const m of [mats.Amethyst,mats.Trim,glass])m.envMapIntensity=city?.62:1.4-.35*light.day;
  // The lights flash while the engine revs.
  mats.LED.emissiveIntensity=(city?2.2:1.5)+(revving>0?3.5*Math.max(0,Math.sin(revving*9)):0)
 }
 // The rivals stand behind on the grid as soon as they are there. One is made in each picture.
 const standing=new Set();
 function rivals(){
  const seen=rivalsReady&&$('session').value!=='solo'&&!show.active;let made=false,i=0;
  for(const driver of eventGrid){
   if(driver.id===7)continue;
   const n=i++,o=opponents[driver.id];
   if(!seen){if(o)o.visible=false;continue}
   if(o?.name!==driver.model){
    if(made)continue;made=true;buildRivals([driver]);const fresh=opponents[driver.id];fresh.visible=false;standing.delete(fresh);
    prepare(fresh).then(()=>standing.add(fresh),()=>standing.add(fresh));continue
   }
   if(!standing.has(o))continue;
   o.visible=true;o.userData.paint.color.set(driver.color);putRival(o,-14-7*n,n%2?-2.85:2.85);
   const low=o.userData.low,far=o.position.distanceTo(cam.position)>(uhd?72:qualityKey==='lite'?17:27)+(low.visible?-2:2);
   low.visible=far;o.userData.chassis.visible=!far;low.rotation.set(0,0,0);
   for(const w of o.userData.wheels){w.visible=!far;w.rotation.set(0,0,0)}
   o.userData.chassis.position.y=0;o.userData.chassis.rotation.set(0,0,0);if(o.userData.tail)o.userData.tail.emissiveIntensity=.45
  }
 }
 function putRival(o,s,b){const p=place(s,b);o.position.set(p.x,p.z,-p.y);o.rotation.set(Math.atan(p.grade),-p.h,-Math.atan(p.bank),'YXZ')}
 // Another car rolls in.
 function arrive(){if(calm||phase!=='lobby')return;roll=-7;rolling=true;dark(activeBody!==choice.value)}
 function ride(elapsed){
  if(!rolling)return;
  if(activeBody!==choice.value)return; // It is still on its way.
  dark(false);roll*=Math.exp(-elapsed*4.2);if(roll>-.004){roll=0;rolling=false}
 }
 let shadows=0;
 function set(elapsed){
  const road=surface(car.x,car.y),spot=V(car.x,road.height,-car.y),state=weekend.state;clock+=elapsed;
  gamepad();ride(elapsed);if(revving>0)revving-=elapsed;
  vehicle.position.set(spot.x+Math.sin(car.h)*roll,spot.y,spot.z-Math.cos(car.h)*roll);vehicle.rotation.set(Math.atan(road.grade),-car.h,-Math.atan(road.bank),'YXZ');
  shell.position.y=-car.z;shell.rotation.set(car.pitch,0,car.roll+(revving>0?.007*Math.sin(clock*46)*Math.min(1,revving):0));
  axles.forEach((o,i)=>{o.position.y=.35;o.rotation.y=0;o.children[0].rotation.x=-car.wheels[i].spin-roll/.35});
  groups.steer.rotation.z=groups.Brake.rotation.x=groups.Throttle.rotation.x=0;
  camera(elapsed,spot);
  if(show.active)show.camera(elapsed);
  weather(elapsed,spot,state);rivals();
  sky.position.copy(vehicle.position);glass.opacity=.67;
  const to=Math.atan2(vehicle.position.x-cam.position.x,cam.position.z-vehicle.position.z);
  nearbyGrass();forest3D.update(car.x,-car.y,uhd,to,true,qualityKey==='lite');
  details.frame(elapsed,.12,'N');
  if(renderer.shadowMap.enabled&&(needsFrame||rolling||revving>0||show.active||++shadows%20===0))renderer.shadowMap.needsUpdate=true;
  cam.updateProjectionMatrix()
 }
 function draw(elapsed){set(elapsed);renderer.render(scene,cam);heatHaze();needsFrame=false;frameID++}

 // In the garage a finger or the mouse turns the car.
 view.addEventListener('pointerdown',e=>{if(phase==='lobby'&&page==='garage'&&!show.active&&e.isPrimary){drag={id:e.pointerId,x:e.clientX,y:e.clientY,t:e.timeStamp};spin=0;try{view.setPointerCapture(e.pointerId)}catch{}}});
 view.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,step=-dx*2.6*Math.PI/Math.max(600,innerWidth);turn+=step;rise=clamp(rise+(e.clientY-drag.y)*.012,.45,3.6);
  spin=.6*spin+.4*step/Math.max(.008,(e.timeStamp-drag.t)/1000);drag={id:e.pointerId,x:e.clientX,y:e.clientY,t:e.timeStamp}
 });
 for(const end of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(end,e=>{if(drag?.id===e.pointerId){if(e.timeStamp-drag.t>90)spin=0;spin=clamp(spin,-5,5);idle=0;drag=null}});

 return {
  open,race,tab,key,refresh,arrive,set,draw,calm,get page(){return page},
  // The first time, and every time the race is left.
  enter(){rolling=false;roll=revving=0;for(const r of pages.home.querySelectorAll('.row'))if(r.hidden&&r===row)row=$('toRace');measure();needsFrame=true},
  // What sound() of play.js is for the race. The race has its own, so this one sleeps then.
  leave(){try{playing?.stop()}catch{}playing=null;ctx?.suspend().catch(()=>{});document.body.classList.remove('byKeys')},
  // Lights out: the menu is there. The rows come in one after the other.
  begin(name){
   const logo=board.querySelector('h1'),was=logo.getBoundingClientRect().top;document.body.classList.remove('starting');open(name);
   if(!calm&&name==='home')logo.animate([{transform:`translateY(${was-logo.getBoundingClientRect().top}px)`},{transform:'none'}],{duration:480,easing:'cubic-bezier(.2,.8,.2,1)'});
   if(!calm&&name==='home')[...pages.home.querySelectorAll('.row')].filter(r=>!r.hidden).forEach((r,i)=>r.animate([{opacity:0,transform:'translateX(-46px)'},{opacity:1,transform:'none'}],{duration:420,delay:120+i*55,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'}))
  }
 }
})();
