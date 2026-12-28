// Jurtu teaches Wingsuit in a practice flight. It is the real game, but nothing in it counts, like the practice rounds of the
// other games (js/practice.js). In a strip at the top Jurtu asks for one move at a time, on a phone a hand shows it on the stick
// or the Tuck button, and time only moves while the player makes that move. So there is always time to read. After a crash the
// practice starts again at the same move. SKIP goes to the real flight right away.
// - It comes by itself with the first flight on a device, and any time from Teach me on the home screen.
// - flight.js asks lesson.launch() at every launch if that flight is a practice, and uses lesson.pace as the speed of time in it.
// - Jurtu, the strip and the hand are the site's own: js/mascot.js and css/mascot.css. They are only fetched when there is
//   something to teach. If they can't be, the flight is a normal one, so this can never stop the game.
(()=>{
 try{if(state!=='home')return}catch{return} // The game itself didn't start (no WebGL).
 // say: what Jurtu asks for, for fingers and for keys. caps: the keys to show. keys: what makes the move, each with the way the
 // hand pushes the stick for it (Space is the Tuck button). All of them, for so many seconds each, or until something has happened.
 const STEPS=[
  {say:['Steer: drag the stick left, then right.','Steer: hold A, then D.'],caps:'A D',keys:{KeyA:[-1,0],KeyD:[1,0]},seconds:.7},
  {say:['Hold TUCK to go fast.','Hold Space to go fast.'],caps:'Space',keys:{Space:null},seconds:1.4},
  {say:['Pull the stick down to climb.','Hold S to climb.'],caps:'S',keys:{KeyS:[0,1]},seconds:1.2},
  // What the game is about: the closer, the more points. Under 20 metres it is 2 or more for each metre (scoring.js).
  {say:['Push up to dive. Low is worth more points!','Hold W to dive. Low is worth more points!'],caps:'W',keys:{KeyW:[0,-1]},until:()=>tally.proximity>1,
   mark:'clearance',well:()=>'That is ×'+tally.proximity+'! The closer, the more.'}
 ];
 const GAME='wingsuit',button=$('teach');
 const saved=key=>{try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}};
 const taught=saved('arcade:mascot').taught;
 let wanted=!tally.best&&!(saved('arcade:progress').played||{})[GAME]&&!(Array.isArray(taught)&&taught.includes(GAME));

 // Jurtu's files, in the same version as this one.
 const {href:root}=new URL('../../',document.currentScript.src),{search:version}=new URL(document.currentScript.src);
 const get=(tag,more)=>new Promise((done,failed)=>document.head.append(Object.assign(document.createElement(tag),more,{onload:done,onerror:failed})));
 const looks=file=>get('link',{rel:'stylesheet',href:root+file}),script=file=>get('script',{src:root+file+version});
 let files=null,ready=false;
 function load(){
  files||=Promise.all([looks('fonts/fonts.css'),looks('css/mascot.css'+version),script('js/mascot-art.js').then(()=>script('js/mascot.js'))])
   .then(()=>{ready=!!window.Jurtu},()=>{files=null})
 }

 // T is the strip, and there is one as long as the practice goes on. at: which move. made: for how many seconds each key was down
 // for it. praise: until when the words of praise are up. lost: this flight has crashed.
 let T=null,at=0,made={},praise=0,lost=false,done=false,before=0;
 const fingers=()=>getComputedStyle($('touch')).display!=='none'; // The stick and the Tuck button are there.
 lesson={
  pace:1,
  launch(){
   if(done)end();
   if(!wanted||!ready)return wanted=false;
   if(!T)begin();
   ask();return true
  }
 };
 function begin(){
  T=Jurtu.teacher(STEPS.length);at=0;before=performance.now();
  // At the touch itself, like the pause button: with a finger on the stick a second one never makes a click.
  T.skip.onclick=T.skip.onpointerdown=e=>{e.stopPropagation();wanted=false;Jurtu.learned(GAME);end();launch()};
  $('hud').before(T.strip);$('hint').before(T.show);document.body.classList.add('teaching');
  requestAnimationFrame(watch)
 }
 function ask(){
  const step=STEPS[at],touch=fingers();
  made={};praise=0;lost=false;lesson.pace=1;
  T.step(at);T.ask(step.say[touch?0:1],touch?'':step.caps)
 }
 function well(){
  const {well}=STEPS[at];
  praise=performance.now()+(well?1800:1100);T.well();if(well)T.tell(well(),'cheer',1600);
  dropAudio.nearMiss(at+1)
 }
 // The last move is made. The panel that comes after a crash says that the real flight comes now, and starts it.
 function finish(){
  done=true;wanted=false;Jurtu.learned(GAME);
  enter('end');doll.visible=true;T.show.hidden=true;
  const [title,words]=Jurtu.SAY.taught;
  $('verdict').textContent='Practice flight';$('result').textContent=title;$('stats').textContent=words;$('runRecords').textContent='';
  $('retry').textContent=$('retry').textContent.replace('retry','fly');$('hint').hidden=false
 }
 // Over: finished, skipped, or the player went back to the menu. Whoever has made one move has seen how it goes.
 function end(){
  if(!T)return;
  if(at>0){wanted=false;Jurtu.learned(GAME)}
  T.strip.remove();T.show.remove();T=null;done=false;document.body.classList.remove('teaching');
  $('retry').textContent=$('retry').textContent.replace('fly','retry')
 }
 function watch(now){
  if(!T)return;
  requestAnimationFrame(watch);
  const dt=min(.1,(now-before)/1000);before=now;
  if(state!=='fly'&&state!=='crash'&&!(done&&state==='end'))return end();
  if(done)return;
  T.strip.hidden=T.show.hidden=paused;
  if(paused)return;
  // left: the keys that are still to press. One that was down long enough is done, and stays green in the strip.
  const step=STEPS[at],left=Object.keys(step.keys).filter(key=>step.until||!(made[key]>=step.seconds)),moving=left.some(key=>keys[key]);
  for(const key in step.keys)T.pressed(key,!!keys[key]||!left.includes(key));
  if(state==='crash'){
   if(!lost){lost=true;T.oops();T.arrow(now)}
   if(t>1.6)retry();
   return
  }
  const last=at===STEPS.length-1;
  if(praise&&now>praise){
   if(last)return finish();
   at++;ask();return
  }
  // A flight begins with a moment to look around. Then time stops, softly, until the player makes the move. While the words of
  // praise are up it goes on slowly, and the flight turns back to the middle of the valley, so that the next move begins in a good
  // place. After the last move the ground is too close for that.
  const pace=praise?(last?0:.6):+(moving||t<1.1),ahead=60;
  lesson.pace+=clamp(pace-lesson.pace,-dt*6,dt*6);
  if(praise&&!last)yaw+=clamp(Math.atan2(center(ahead-p.z)-p.x,ahead)-yaw,-dt,dt);
  if(moving&&!praise){
   for(const key of left)if(keys[key])made[key]=(made[key]||0)+dt*lesson.pace;
   if(step.until?step.until():left.every(key=>made[key]>=step.seconds))well()
  }
  show(now,step,!praise&&!moving&&t>=1.1&&left[0])
 }
 // key: the one to press now, or nothing.
 function show(now,step,key){
  const middle=id=>{const box=$(id).getBoundingClientRect();return {x:box.left+box.width/2,y:box.top+box.height/2,r:box.height/2}};
  T.arrow(now,step.mark&&{...middle(step.mark),below:true});
  if(!key||!fingers()){T.hush();return}
  const way=step.keys[key],from=middle(way?'stick':'fold');
  T.hand(now,way?'drag':'hold',from,way&&{x:from.x+way[0]*38,y:from.y+way[1]*38})
 }

 button.hidden=false;
 button.onclick=()=>{button.blur();wanted=true;load();enter('intro')};
 if(wanted)document.addEventListener('DOMContentLoaded',load) // Not earlier: a file that is missing before that looks like the game is broken (controls.js).
})();
