// Jurtu teaches Jurtu GT3 on a training run. It is the real game, alone on the track, but nothing in it counts, like the practice
// rounds of the other games (js/practice.js). In a strip at the top Jurtu asks for one move at a time, on a phone a hand shows it
// on the buttons, and time only moves while the player makes that move. So there is always time to read. The last move is a
// real bend: whoever leaves the road there starts again before it. SKIP goes to the race right away.
// - It comes by itself with the first START on a device, and any time from Learn to drive in the menu.
// - garage.js asks lesson.launch() at every START and lesson.again() at every restart. play.js uses lesson.pace as the speed of
//   time and lesson.drive() for what the car gets. While lesson.on is set no lap, ghost or damage is kept.
// - Jurtu, the strip and the hand are the site's own: js/mascot.js and css/mascot.css. They are only fetched when there is
//   something to teach. If they can't be, the race just starts, so this can never stop the game.
(()=>{
 // Stations (2 m each): the bend at the end of a long straight, and where the training starts before it.
 const BEND=city?248:3301,FROM=BEND-(city?238:325),AGAIN=BEND-140,GAME='gt3',button=$('teach');
 // say: what Jurtu asks for, for fingers and for keys. keys: the moves, each with its key. All of them, for so many seconds each,
 // or until something has happened. v: how fast the car goes on to the next step. free: the player does everything, in the other
 // steps the car does the rest by itself. skip: not needed with these settings.
 const fingers=()=>document.body.classList.contains('fingers'),helped=()=>$('brakeHelp').value==='1';
 const ALL=[
  {say:['Hold GAS to drive.','Hold W to drive.'],caps:'W',keys:{gas:'KeyW'},until:()=>car.u>24,v:24,skip:()=>fingers()&&$('autoGas').value==='1'},
  {say:[{slide:'Steer: slide left, then right.',arrows:'Steer: hold left, then right.',tilt:'Steer: turn the phone left, then right.'},'Steer: hold A, then D.'],caps:'A D',keys:{left:'KeyA',right:'KeyD'},seconds:.4,v:24},
  {say:['Hold BRAKE before a bend.','Hold S before a bend.'],caps:'S',keys:{brake:'KeyS'},until:()=>car.u<15,v:16,skip:helped},
  {say:['Green arrows: gas. Red arrows: brake!','Green arrows: gas. Red arrows: brake!'],caps:'W A S D',free:true,v:34,
   keys:{gas:'KeyW',left:'KeyA',right:'KeyD',brake:'KeyS'},until:()=>progress>BEND+44}
 ];
 let STEPS=ALL;
 const saved=key=>{try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}},taught=saved('arcade:mascot').taught;
 let wanted=!(saved('arcade:progress').played||{})[GAME]&&!saved('jgt3.driver.v1').races&&!(Array.isArray(taught)&&taught.includes(GAME));

 // Jurtu's files, in the same version as this one.
 const root=new URL('../../',folder).href;
 const get=(tag,more)=>new Promise((done,failed)=>document.head.append(Object.assign(document.createElement(tag),more,{onload:done,onerror:failed})));
 const looks=file=>get('link',{rel:'stylesheet',href:root+file}),script=file=>get('script',{src:root+file+version});
 let files=null,loadedAll=false;
 function load(){
  return files||=Promise.all([looks('fonts/fonts.css'),looks('css/mascot.css'+version),script('js/mascot-art.js').then(()=>script('js/mascot.js'))])
   .then(()=>{loadedAll=!!window.Jurtu},()=>{files=null})
 }

 // T is the strip, and there is one as long as the training goes on. at: which move. made: for how many seconds each move was made.
 // doing: the moves right now. praise: until when the words of praise are up. off: for how long the car is beside the road.
 // tries: how often the bend went wrong. race: START was pressed, so the race comes after it.
 let T=null,at=0,made={},doing={},praise=0,lost=0,off=0,tries=0,rolling=false,race=true,before=0;
 lesson={
  on:false,pace:1,
  launch(){if(!wanted||!loadedAll)return wanted=false;race=true;begin();return true},
  // Start again, from the pause panel or with R.
  again(){paused=false;const last=STEPS[at].free;put(last?AGAIN:FROM,last?17:at?24:0);praise=0;ask()},
  drive(inp){
   if(STEPS[at].free&&!praise&&!lost)return inp;
   if(praise||lost){const v=lost?0:STEPS[at].v;return {turn:home(),gas:+(car.u<v),brake:+(car.u>v+6),reverse:false}}
   const {keys}=STEPS[at];
   if(keys.gas)return {turn:home(),gas:inp.reverse?0:inp.gas,brake:+!(inp.gas||car.u>1),reverse:false};
   if(keys.left)return {turn:inp.turn,gas:+(car.u<24),brake:0,reverse:false,analog:inp.analog};
   const brake=+doing.brake;return {turn:home(),gas:brake?0:+(car.u<24),brake,reverse:false}
  }
 };
 function begin(){
  STEPS=ALL.filter(step=>!step.skip?.());T=Jurtu.teacher(STEPS.length);at=tries=0;lesson.on=true;
  // At the touch itself, like the pause button: with a finger on the gas a second one never makes a click.
  T.skip.onclick=T.skip.onpointerdown=e=>{e.preventDefault();e.stopPropagation();if(T)over()};
  startEvent(false);
  Object.assign(weekend.state,{weather:'Clear',light:city?'Night':'Day'});
  guide.mesh.visible=started=true;put(FROM,0);
  document.body.append(T.show,T.strip);document.body.classList.add('teaching');
  ask();before=performance.now();requestAnimationFrame(watch)
 }
 // Puts the car on the road at a station.
 function put(n,v){
  const p=track[wrap(n)];
  Object.assign(car,{x:p.x,y:p.y,h:p.h,u:v,v:0,r:0,steer:0,ask:0,gas:0,brake:0});near=wrap(n);progress=n;camH=p.h;off=lost=0;needsFrame=true
 }
 // Steers back to the racing line, like a driver who looks a little ahead.
 function home(){
  const n=wrap(near+7+Math.round(car.u*.22)),p=track[n],b=clamp(guide.offset[n],-4,4),x=p.x+p.dx*b-car.x,y=p.y+p.dy*b-car.y;
  const want=Math.atan(5.44*Math.sin(Math.atan2(x,y)-car.h)/Math.hypot(x,y));
  return clamp(want/(.018+.517/(1+(car.u/9.8)**2)),-1,1)
 }
 function ask(){
  const step=STEPS[at],touching=fingers(),say=step.say[touching?0:1];
  made={};praise=0;rolling=false;lesson.pace=0;touch.rest();
  T.step(at);T.ask(say[touch.way]||say,touching?'':step.caps)
 }
 function well(enough){
  const last=at===STEPS.length-1;
  T.strip.classList.remove('oops');T.well(enough);praise=performance.now()+(last?2400:1300);
  if(last)setTimeout(()=>{if(T&&praise)T.tell(Jurtu.SAY.taught.slice(0,2).join(' '),'cheer',1400)},900)
 }
 // The training is over or was skipped. Now comes what was asked for: the race, or the menu.
 function over(){end();wanted=false;Jurtu.learned(GAME);if(race)go();else openLobby()}
 function end(){
  if(!T)return;
  if(at>0){wanted=false;Jurtu.learned(GAME)} // Whoever has made one move has seen how it goes.
  T.strip.remove();T.show.remove();T=null;lesson.on=false;lesson.pace=1;document.body.classList.remove('teaching')
 }
 function watch(now){
  if(!T)return;
  requestAnimationFrame(watch);
  const wait=Math.min(.1,(now-before)/1000);before=now;
  if(phase!=='drive')return end(); // Back to the menu.
  T.strip.hidden=T.show.hidden=paused;
  if(paused)return;
  const inp=input(),step=STEPS[at];
  doing={gas:inp.gas>0&&!inp.reverse,brake:inp.brake>0||!!inp.reverse,left:inp.turn<-.25,right:inp.turn>.25};
  // left: the moves that are still to make. One that was made long enough is done, and stays green in the strip.
  const left=Object.keys(step.keys).filter(k=>step.until||!(made[k]>=step.seconds)),moving=left.some(k=>doing[k]);
  for(const k in step.keys)T.pressed(step.keys[k],doing[k]||!left.includes(k));
  if(lost){
   lesson.pace=.5;T.arrow(now);
   if(now>lost){if(tries>2)well(true);else{put(AGAIN,17);ask()}lost=0}
   return
  }
  if(praise){
   if(now>praise){if(at===STEPS.length-1)return over();at++;ask()}
   lesson.pace+=clamp(1-lesson.pace,-wait*6,wait*6);return
  }
  // Time stops, softly, until the player makes the move. In the bend it goes on once the car is on its way.
  if(moving)rolling=true;
  lesson.pace+=clamp(+(step.free?rolling:moving)-lesson.pace,-wait*6,wait*6);
  if(moving)for(const k of left)if(doing[k])made[k]=(made[k]||0)+wait*lesson.pace;
  if(step.free){
   const p=track[near],aside=Math.abs(locate(car.x,car.y).b)>8.6||Math.cos(p.h-car.h)<.4;
   off=aside?off+wait*lesson.pace:0;
   if(off>.35){tries++;lost=now+1500;T.oops();return}
  }
  if(step.until?step.until():left.every(k=>made[k]>=step.seconds))return well();
  show(now,!moving&&!rolling&&left[0])
 }
 // move: the one to make now, or nothing.
 function show(now,move){
  const way={left:-1,right:1}[move],slide=way&&touch.way==='slide',box=move&&fingers()&&!(way&&touch.way==='tilt')&&$(slide?'dial':move).getBoundingClientRect();
  if(!box||!box.width){T.hush();return}
  const from={x:box.left+box.width/2,y:box.top+box.height/2};
  T.hand(now,slide?'drag':'hold',from,slide&&{x:from.x+way*box.width*.33,y:from.y})
 }

 button.hidden=false;
 button.onclick=()=>{button.blur();load().then(()=>{if(loadedAll&&phase==='lobby'){race=false;begin()}})};
 if(wanted)load()
})();
