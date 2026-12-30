// Driving with the fingers, and the pause panel (for keys and the mouse too).
// - There are three ways to steer, picked in the settings: slide (a pad for the thumb), arrows (two buttons) and tilt (the phone is the
//   steering wheel). Gas and brake are one area, so a thumb can roll from one to the other. The brake drives backwards once the car
//   stands still, like the S key.
// - "Gas by itself" and "Steering side: right" are settings too. refresh() puts all of them on the body, style.css does the rest.
const touch=(()=>{
 const panel=$('pausePanel'),dial=$('dial'),knob=$('knob'),fill=$('fill'),body=document.body,display=window.screen; // screen is the dashboard's, in the game.
 const byTouch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>1&&!matchMedia('(pointer:fine)').matches,fingers=()=>body.classList.contains('fingers');
 body.classList.toggle('fingers',byTouch);
 // 1080p and 4K are for computers.
 if(byTouch)for(const o of [...$('graphics').options])if(!/auto|lite/.test(o.value))o.remove();
 // The first real touch also shows the buttons, on a laptop with a touch screen.
 let way='slide',ownGas=false,turn=0,gas=0,brake=0,awake=false;
 addEventListener('pointerdown',e=>{if(e.pointerType==='touch')body.classList.add('fingers');awake=true},true);
 addEventListener('keydown',()=>{if(!byTouch)body.classList.remove('fingers')},true);

 // An area knows all fingers that are on it, the newest one last. use(fingers, the one that just came).
 function area(el,use){
  const on=new Map(),tell=fresh=>use([...on.values()],fresh);
  el.onpointerdown=e=>{
   e.preventDefault();on.delete(e.pointerId);const f={x:e.clientX,y:e.clientY};on.set(e.pointerId,f);
   try{el.setPointerCapture(e.pointerId)}catch{}tell(f);if(!paused)sound()
  };
  el.onpointermove=e=>{const f=on.get(e.pointerId);if(f){f.x=e.clientX;f.y=e.clientY;tell()}};
  el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>{if(on.delete(e.pointerId))tell()};
  // Without this a slide that starts at the edge of an iPhone goes back to the last page.
  el.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
  return ()=>{on.clear();tell()}
 }

 // ---- Steering ----
 // x: -1 to 1. A small dead middle without a jump, and soft beside it, because most of the steering at high speed is small.
 function steer(x,dead){
  const a=clamp((Math.abs(x)-dead)/(1-dead),0,1);turn=Math.sign(x)*a**1.25;
  knob.style.transform=`translateX(${(clamp(x,-1,1)*half).toFixed(1)}px)`;fill.style.transform=`scaleX(${clamp(x,-1,1).toFixed(3)})`
 }
 let half=90,middle=0;
 const measure=()=>{const b=dial.getBoundingClientRect();middle=b.left+b.width/2;half=Math.max(20,(dial.offsetWidth-knob.offsetWidth)/2-3)};
 // The pad: nobody can feel the middle of a glass plate. So the middle comes a little towards the thumb when it lands, and at the end of
 // the pad it comes along with it, so the way back works at once.
 function slide(all,fresh){
  const f=all[all.length-1];if(!f)return steer(0,.05);
  if(fresh){measure();f.from=clamp((f.x-middle)/half,-.3,.3)}
  let x=(f.x-middle)/half-(f.from||0);if(Math.abs(x)>1){f.from+=x-Math.sign(x);x=Math.sign(x)}
  steer(x,.05)
 }
 function arrows(all,fresh){
  if(fresh)middle=($('left').getBoundingClientRect().right+$('right').getBoundingClientRect().left)/2;
  const f=all[all.length-1];
  turn=f?f.x<middle?-1:1:0;$('left').classList.toggle('down',turn<0);$('right').classList.toggle('down',turn>0)
 }
 const noSteer=area($('steer'),(all,fresh)=>{$('steer').classList.toggle('down',all.length>0);if(way==='slide')slide(all,fresh);else if(way==='arrows')arrows(all,fresh)});

 // Tilt: how far the phone is turned like a steering wheel, or leaned to one side when it lies flat in the hands. It comes from where
 // "up" is on the screen, so it works in every position. 24 degrees are all the way.
 let sensing=false,felt=false,lean=0,goal=0,before=0;
 function feel(e){
  if(e.beta===null||e.gamma===null||way!=='tilt')return;
  felt=true;const r=Math.PI/180,b=e.beta*r,g=e.gamma*r,a=(display.orientation?.angle??window.orientation??0)*r;
  goal=Math.asin(clamp(Math.cos(b)*Math.sin(g)*Math.cos(a)+Math.sin(b)*Math.sin(a),-1,1))/r
 }
 // Hands are never quite still, so the steering follows softly.
 function follow(){
  const now=performance.now();if(sensing&&way==='tilt'){lean+=(goal-lean)*(1-Math.exp((before-now)/50));steer(lean/24,.06)}before=now
 }
 function noTilt(why){
  if(way!=='tilt')return;
  $('steering').value='slide';refresh();storeSetup();label();$('steerNote').textContent=why
 }
 // An iPhone asks the player first, and only right at a tap. So every tap tries it until there is an answer.
 function sense(){
  if(sensing||way!=='tilt')return;
  const Sensor=window.DeviceOrientationEvent,none='This device can’t feel how you tilt it.';if(!Sensor)return noTilt(none);
  const on=()=>{if(sensing)return;sensing=true;felt=false;addEventListener('deviceorientation',feel);setTimeout(()=>{if(!felt){sensing=false;removeEventListener('deviceorientation',feel);noTilt(none)}},1800)};
  if(!Sensor.requestPermission)return on();
  Sensor.requestPermission().then(answer=>answer==='granted'?on():noTilt('Tilt was not allowed, so you steer by sliding.'),()=>{if(navigator.userActivation?.isActive)noTilt('Tilt was not allowed, so you steer by sliding.')})
 }
 addEventListener('click',sense);

 // ---- Gas and brake: the one that is nearer to the finger ----
 let plates=[];
 const noPedals=area($('pedals'),(all,fresh)=>{
  if(fresh)plates=['gas','brake'].map(id=>({id,box:$(id).getBoundingClientRect()})).filter(p=>p.box.width);
  const far=(f,{left,right,top,bottom})=>Math.hypot(Math.max(left-f.x,0,f.x-right),Math.max(top-f.y,0,f.y-bottom));
  const down=new Set(all.map(f=>plates.length>1&&far(f,plates[1].box)<far(f,plates[0].box)?plates[1].id:plates[0]?.id));
  gas=+down.has('gas');brake=+down.has('brake');for(const id of ['gas','brake'])$(id).classList.toggle('down',down.has(id))
 });

 // No menu when a finger rests on a button.
 addEventListener('contextmenu',e=>{if(fingers()&&!/INPUT|TEXTAREA/.test(e.target.tagName))e.preventDefault()});
 // Two fingers in the showroom: nearer or further away.
 const two=new Map(),apart=()=>{const [a,b]=[...two.values()];return Math.hypot(a[0]-b[0],a[1]-b[1])};
 $('view').addEventListener('pointerdown',e=>two.set(e.pointerId,[e.clientX,e.clientY]));
 $('view').addEventListener('pointermove',e=>{
  if(!two.has(e.pointerId))return;
  const old=two.size===2&&apart();two.set(e.pointerId,[e.clientX,e.clientY]);
  if(old)$('view').onwheel({deltaY:(old-apart())*2.2})
 });
 for(const end of ['pointerup','pointercancel'])$('view').addEventListener(end,e=>two.delete(e.pointerId));

 // Full screen, where the browser has it (not on an iPhone). A phone also turns the game sideways then.
 const whole=()=>document.fullscreenElement||document.webkitFullscreenElement,root=document.documentElement;
 for(const b of document.querySelectorAll('.wholeScreen')){
  b.hidden=!(document.fullscreenEnabled||document.webkitFullscreenEnabled);
  b.onclick=async()=>{
   b.blur();
   try{
    if(whole())await (document.exitFullscreen||document.webkitExitFullscreen).call(document);
    else{await (root.requestFullscreen||root.webkitRequestFullscreen).call(root);if(byTouch&&Math.min(display.width,display.height)<600)await display.orientation?.lock?.('landscape')}
   }catch{}
  }
 }
 for(const n of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(n,()=>{resize();label()});

 // ---- The pause panel ----
 const click=(id,use)=>$(id).onclick=()=>{use();$(id).blur();label()};
 // The two buttons at the top act at the touch itself: with a thumb on the gas, a second finger never makes a click.
 for(const [id,use] of [['pauseButton',()=>{if(phase==='drive'||phase==='lights')switchPause()}],['cameraButton',()=>command('KeyC')]]){
  const b=$(id);let at=-1e4;const act=()=>{const now=performance.now();if(now-at>350){at=now;use();b.blur()}};
  b.onclick=act;b.onpointerdown=e=>{if(e.pointerType!=='mouse')act()};b.addEventListener('touchstart',e=>e.preventDefault(),{passive:false})
 }
 click('resume',()=>switchPause());click('restart',()=>startEvent(true));click('leave',()=>openLobby());
 click('pauseCamera',()=>command('KeyC'));click('pauseLine',()=>command('KeyL'));click('pauseSound',()=>command('KeyM'));
 click('pausePit',()=>{switchPause();weekend.key('KeyB')});click('pauseRoad',()=>{backOnRoad();switchPause()});
 click('pauseSteer',()=>{const s=$('steering');s.selectedIndex=(s.selectedIndex+1)%s.options.length;refresh();storeSetup()});
 function label(){
  $('pauseCamera').textContent='Camera: '+['Chase','Cockpit','Bonnet','Helmet'][mode];
  $('pauseLine').textContent='Racing line: '+(guide.mesh.visible?'on':'off');$('pauseSound').textContent='Sound: '+(muted?'off':'on');
  $('pauseSteer').textContent='Steering: '+way;$('pauseRoad').hidden=!lostRoad();
  $('pausePit').hidden=!started||phase!=='drive'||!!lesson?.on;$('pausePit').textContent=weekend.state.queued?'Cancel the pit stop':'Pit stop';
  panel.querySelector('.wholeScreen').textContent=whole()?'Leave full screen':'Full screen';
  $('pauseCar').textContent=[$('fps').textContent,started&&weekend.condition()].filter(Boolean).join('  ·  ')
 }
 // The screen stays on while you race: with a gamepad, or with tilt and "gas by itself", nobody touches it.
 let racingNow=false,lock=null;
 function stayOn(on){
  lock?.then(l=>l?.release()).catch(()=>{});lock=null;
  if(on)try{lock=navigator.wakeLock?.request('screen').catch(()=>null)||null}catch{}
 }
 // The settings, called by tune(). The class names are for style.css.
 function refresh(){
  const next=$('steering').value;if(next!==way){way=next;lean=goal=0;noSteer();steer(0,.05)}
  ownGas=$('autoGas').value==='1';body.dataset.steer=way;body.classList.toggle('ownGas',ownGas);body.classList.toggle('rightHand',$('hand').value==='right');
  $('goHint').textContent=ownGas?'Touch the screen to go':'Hold GAS to go';if(way!=='tilt')$('steerNote').textContent='';else if(!felt)$('steerNote').textContent='Turn your phone like a steering wheel.'
 }
 return {
  get way(){return way},get turn(){return turn},get brake(){return brake},
  // Gas by itself: in a race from the green light on, else after the first touch.
  get gas(){return gas||+(ownGas&&fingers()&&!brake&&phase==='drive'&&(awake||!!field))},
  // The pad and tilt know every step between a little and all the way.
  get smooth(){return way!=='arrows'&&turn!==0},
  refresh,
  // From here on "gas by itself" waits for a touch again.
  rest(){awake=false},
  release(){noSteer();noPedals()},
  // A phone that can shakes in a crash.
  buzz(force){if(fingers()&&$('motion').value==='1')try{navigator.vibrate?.(Math.min(90,12+force*7))}catch{}},
  // Once for every picture: the panel and the buttons are there when they are wanted.
  frame(){
   follow();
   const racing=phase==='drive'||phase==='lights',stop=paused&&racing;
   if(panel.hidden===stop){panel.hidden=!stop;if(stop){label();$('resume').focus({preventScroll:true})}}
   body.classList.toggle('racing',racing&&!stop&&!show.active);
   if(racingNow!==(racing&&!stop)){racingNow=!racingNow;stayOn(racingNow)}
  }
 }
})();
