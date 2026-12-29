// Driving with the fingers, and the pause panel (for keys and the mouse too).
// Left thumb: a wide steering pad. In its middle the wheels are straight, at the arrows they are turned all the way.
// Right thumb: gas and brake. The brake drives backwards once the car stands still, like the S key.
const touch=(()=>{
 const pad=$('steer'),knob=$('knob'),panel=$('pausePanel'),state={turn:0,gas:0,brake:0};let finger=null;
 const byTouch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>1&&!matchMedia('(pointer:fine)').matches;
 document.body.classList.toggle('fingers',byTouch);
 // 1080p and 4K are for computers.
 if(byTouch)for(const o of [...$('graphics').options])if(!/auto|lite/.test(o.value))o.remove();
 // The first real touch also shows the buttons, on a laptop with a touch screen.
 addEventListener('pointerdown',e=>{if(e.pointerType==='touch')document.body.classList.add('fingers')},true);
 addEventListener('keydown',()=>{if(!byTouch)document.body.classList.remove('fingers')},true);
 function steer(e){
  const box=pad.getBoundingClientRect(),x=(e.clientX-box.left-box.width/2)/(box.width/2-box.height*.35);
  state.turn=Math.abs(x)<.06?0:clamp(x,-1,1);knob.style.transform='translateX('+clamp(x,-1,1)*(box.width/2-box.height*.42)+'px)'
 }
 function straight(){finger=null;state.turn=0;knob.style.transform='';pad.classList.remove('down')}
 pad.onpointerdown=e=>{e.preventDefault();finger=e.pointerId;try{pad.setPointerCapture(finger)}catch{}pad.classList.add('down');steer(e)};
 pad.onpointermove=e=>{if(e.pointerId===finger)steer(e)};
 pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{if(e.pointerId===finger)straight()};
 for(const id of ['gas','brake']){
  const b=$(id),up=()=>{state[id]=0;b.classList.remove('down')};
  b.onpointerdown=e=>{e.preventDefault();try{b.setPointerCapture(e.pointerId)}catch{}state[id]=1;b.classList.add('down');if(!paused)sound()};
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=up
 }
 // No menu when a finger rests on a button.
 addEventListener('contextmenu',e=>{if(document.body.classList.contains('fingers')&&!/INPUT|TEXTAREA/.test(e.target.tagName))e.preventDefault()});
 // Two fingers in the showroom: nearer or further away.
 const two=new Map(),apart=()=>{const [a,b]=[...two.values()];return Math.hypot(a[0]-b[0],a[1]-b[1])};
 $('view').addEventListener('pointerdown',e=>two.set(e.pointerId,[e.clientX,e.clientY]));
 $('view').addEventListener('pointermove',e=>{
  if(!two.has(e.pointerId))return;
  const old=two.size===2&&apart();two.set(e.pointerId,[e.clientX,e.clientY]);
  if(old)$('view').onwheel({deltaY:(old-apart())*2.2})
 });
 for(const end of ['pointerup','pointercancel'])$('view').addEventListener(end,e=>two.delete(e.pointerId));
 // Full screen, where the browser has it (not on an iPhone).
 const whole=()=>document.fullscreenElement||document.webkitFullscreenElement,root=document.documentElement;
 for(const b of document.querySelectorAll('.wholeScreen')){
  b.hidden=!(document.fullscreenEnabled||document.webkitFullscreenEnabled);
  b.onclick=()=>{b.blur();try{(whole()?document.exitFullscreen||document.webkitExitFullscreen:root.requestFullscreen||root.webkitRequestFullscreen).call(whole()?document:root)?.catch?.(()=>{})}catch{}}
 }
 for(const n of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(n,()=>{resize();label()});
 const click=(id,use)=>$(id).onclick=()=>{use();$(id).blur();label()};
 click('pauseButton',()=>{if(phase==='drive'||phase==='lights')switchPause()});click('cameraButton',()=>command('KeyC'));
 click('resume',()=>switchPause());click('restart',()=>startEvent(true));click('leave',()=>openLobby());
 click('pauseCamera',()=>command('KeyC'));click('pauseLine',()=>command('KeyL'));click('pauseSound',()=>command('KeyM'));
 click('pausePit',()=>{switchPause();weekend.key('KeyB')});
 function label(){
  $('pauseCamera').textContent='Camera: '+['Chase','Cockpit','Bonnet','Helmet'][mode];
  $('pauseLine').textContent='Racing line: '+(guide.mesh.visible?'on':'off');$('pauseSound').textContent='Sound: '+(muted?'off':'on');
  $('pausePit').hidden=!started||phase!=='drive';$('pausePit').textContent=weekend.state.queued?'Cancel the pit stop':'Pit stop';
  $('pausePanel').querySelector('.wholeScreen').textContent=whole()?'Leave full screen':'Full screen';
  $('pauseCar').textContent=started?weekend.condition():''
 }
 return Object.assign(state,{
  release(){straight();state.gas=state.brake=0;for(const id of ['gas','brake'])$(id).classList.remove('down')},
  // Once for every picture: the panel and the buttons are there when they are wanted.
  frame(){
   const racing=phase==='drive'||phase==='lights',stop=paused&&racing;
   if(panel.hidden===stop){panel.hidden=!stop;if(stop){label();$('resume').focus({preventScroll:true})}}
   document.body.classList.toggle('racing',racing&&!stop&&!show.active)
  }
 })
})();
