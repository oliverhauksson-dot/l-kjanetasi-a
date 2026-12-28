// Wingsuit on Jurtu's leaderboard (leaderboard/worker.js, game id "wingsuit", higher wins).
// Wingsuit runs on its own page without js/arcade.js, so this file does the few things the shell does for the other games,
// with the same saved data, so the name, PIN, best score and waiting scores are shared with the rest of the site:
// - arcade:name / arcade:pin: the player's leaderboard name and 4-digit PIN (the same name works in every game).
// - arcade:cookie-of: whose name and PIN the server's cookie has, for a browser that forgets the ones above.
// - arcade:wingsuit: this device's best, which js/arcade.js copies to the player's profile on every device.
// - arcade:outbox: scores that could not be sent (offline, or the page closed mid-flight). js/arcade.js sends them
//   at the next sync on any jurtu.com page, and so does this file when the page opens.
// - arcade:counted: one play a day is counted for "most played", like js/popular.js does for the other games.
// - arcade:progress: a finished flight keeps the daily streak going and counts as a game, and a score that was saved
//   counts for the leaderboard badges, like js/progress.js does.
// - arcade:crowns: who is number 1 in Snake, and so wears the golden snake (js/crown.js).
// Every run is sent at most once: started() gives each flight a number, and ended() does nothing for a number it has seen.
function createBoard(){
 const GAME='wingsuit',API=/(^|\.)jurtu\.com$/.test(location.hostname)?'https://pocketarcade.net':'';
 const OFFLINE='The leaderboard is offline right now.',LATER='No internet: your score goes on the board when you are back online.',
  BUSY='The leaderboard is busy. Your score is kept and sent later.',WRONG_PIN='The PIN saved on this device is wrong. Type it again.';
 const read=k=>{try{return localStorage.getItem(k)}catch{return null}};
 const write=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
 const readJSON=(k,d)=>{try{const v=JSON.parse(read(k));return v??d}catch{return d}};
 const AGAIN=/offline right now|Slow down|Server error|Too many wrong PINs/; // Answers that mean "try this score again later", as in js/arcade.js.
 // Icelandic and accented letters become plain ones, as in js/arcade.js: ÞÓRA is THORA (she used to become RA).
 const plainName=v=>String(v||'').toUpperCase().replace(/Þ/g,'TH').replace(/Æ/g,'AE').replace(/Ð/g,'D').replace(/Ø/g,'O').replace(/Ł/g,'L').replace(/Đ/g,'D').replace(/Œ/g,'OE').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const tidyName=s=>s.replace(/[^A-Z0-9 _-]/g,'').replace(/\s+/g,' ').trim().slice(0,12).trim();
 const cleanName=v=>tidyName(plainName(v));
 // SIGRÚN used to be saved as SIGRN: the leaderboard gets the old spelling too, and answers with the name that has this PIN.
 const oldName=v=>{const up=String(v||'').toUpperCase(),name=cleanName(v),was=tidyName(up),mid=cleanName(up.replace(/[ŁĐŒ]/g,''));return{...(was&&was!==name&&{was}),...(mid&&mid!==name&&mid!==was&&{mid})}};
 const fmt=n=>Math.floor(n).toLocaleString('en-US');
 const $=id=>document.getElementById(id);
 const player=()=>{const name=read('arcade:name')||'',pin=read('arcade:pin')||'';return name&&/^[0-9]{4}$/.test(pin)?{name,pin}:null};
 let run=0,sent=0,mine=null,top=null,ask=0,askText='Save your score: pick a name and a 4-digit PIN. Already have one? Type it with your PIN.';
 async function api(path,body){
  try{
   const r=await fetch(API+path,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:undefined);
   const data=await r.json().catch(()=>null);
   if(!data)return {error:OFFLINE};
   if(!r.ok)return {error:data.error||'Could not save. Try again.',taken:!!data.taken};
   return {data}
  }catch{return {error:OFFLINE}}
 }
 // A flight's ticket, as in js/arcade.js ("Real games only"): it is asked for when the flight starts and goes along with its score.
 // arcade:runs keeps the tickets of scores that may still have to be sent.
 let flight=null;
 function runSum(text){
  let a=0x811c9dc5,b=0x41c6ce57;
  for(let i=0;i<text.length;i++){const c=text.charCodeAt(i);a=Math.imul(a^c,0x9e3779b1);b=Math.imul(b^c,0x5f356495);a^=a>>>15;b^=b>>>13}
  return (a>>>0).toString(36)+(b>>>0).toString(36)
 }
 const runs=()=>{const l=readJSON('arcade:runs',[]);return Array.isArray(l)?l:[]};
 function takeRun(){
  const mine=flight={id:'',ready:null};
  mine.ready=(async()=>{
   for(const again of [4000,15000,40000,0]){
    const r=await api('/api/run',{game:GAME});
    if(r.data&&r.data.run){mine.id=r.data.run;return}
    if(r.error!==OFFLINE||!again||flight!==mine)return;
    await new Promise(done=>setTimeout(done,again));
    if(flight!==mine)return
   }
  })()
 }
 function keepRun(score){
  const id=flight&&flight.id;if(!id)return;
  const list=runs().filter(o=>!(o.g===GAME&&o.s===score)).concat([{g:GAME,s:score,r:id,k:runSum([id,GAME,score].join('|'))}]);
  const here=list.filter(o=>o.g===GAME),left=here.slice(-2).concat(here.slice(0,-2).filter(o=>o.s===siteBest()));
  write('arcade:runs',JSON.stringify(list.filter(o=>o.g!==GAME||left.includes(o)).slice(-90)))
 }
 const runOf=score=>{const o=runs().find(x=>x.g===GAME&&x.s===score);return o?{run:o.r,sum:o.k}:{}};
 const HELD='Top 10! Jurtu checks this score first. After that it goes on the board.';
 // This device's best, shared with the site (arcade:wingsuit), so the card, the profile and the game agree.
 function siteBest(){const v=Number(read('arcade:'+GAME));return Number.isFinite(v)&&v>0?v:0}
 function keepBest(score){if(score>siteBest())write('arcade:'+GAME,String(score))}
 const outbox={
  load(){const l=readJSON('arcade:outbox',[]);return Array.isArray(l)?l:[]},
  // The same rules as js/arcade.js: only the best waiting score of a game is kept for each name, and by says whose it is, so
  // on a shared phone nobody's score is sent under someone else's name. (Older entries don't say.)
  add(score,by){
   const list=this.load(),same=list.find(o=>o.game===GAME&&(o.by||by)===by);
   if(same&&same.score>=score)return;
   write('arcade:outbox',JSON.stringify(list.filter(o=>o!==same).concat([{game:GAME,score,lower:false,by}]).slice(-150)))
  },
  find(by){return this.load().find(o=>o.game===GAME&&(o.by||by)===by)},
  // The leaderboard has this score (or doesn't want it): it, and any lower one, no longer has to wait.
  drop(score,by){const list=this.load(),left=list.filter(o=>!(o.game===GAME&&(o.by||by)===by&&o.score<=score));if(left.length<list.length)write('arcade:outbox',JSON.stringify(left))}
 };
 const url=name=>'/api/scores?game='+GAME+'&all=1&name='+encodeURIComponent(name||'');
 function took(data){
  if(!data||!Array.isArray(data.scores))return;
  top=data.scores;mine=data.me||null;
  if(mine)keepBest(mine.score);
  paintHome()
 }
 // A score went on the board: the badges On the board, Top 10 and Number one. js/progress.js gives them on the next page.
 function saved(){
  if(!mine)return;
  const p=readJSON('arcade:progress',{});
  p.saved=(p.saved||0)+1;p.flags=p.flags||{};
  if(mine.rank<=10)p.flags.top10=true;
  if(mine.rank===1)p.flags.number1=true;
  write('arcade:progress',JSON.stringify(p))
 }
 // The PIN on this device is not the name's PIN any more (it was changed): forget it and ask for the new one.
 function wrongPin(me){
  const now=player();askText=WRONG_PIN;
  if(now&&now.name===me.name&&now.pin===me.pin)try{localStorage.removeItem('arcade:pin');localStorage.setItem('arcade:pin-wrong','1')}catch{} // The front page says it too.
 }
 function paintHome(){
  const el=$('worldBest');if(!el)return;
  const w=top&&top[0];
  el.textContent=!top?'':(w?'World record  '+w.name+'  '+fmt(w.score):'No world record yet. Set the first one.')+(mine?'  ·  You are #'+mine.rank.toLocaleString('en-US'):'')
 }
 // A player's profile pic, the same one as on the other leaderboards ("Profile pics" in js/arcade.js): the golden snake for the
 // number 1 in Snake (js/crown.js keeps who that is), else the one they picked, else the one that their name gets.
 const FACES=['alien','shark','skier','ninja','fish','melon','helmet','cube','eight','golf'];
 function face(s){
  const champ=((readJSON('arcade:crowns',{}).champ||{}).snake||{}).name,i=new Image();i.className='pic';i.alt='';
  const own=/^[a-z]+$/.test(s.pic||'')?s.pic:FACES[[...s.name].reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,0)%FACES.length];
  i.src='../icons/pics/'+(s.name===champ?'goldsnake':own)+'.svg';
  return i
 }
 // The box in the crash panel: where the run stands, the top 3, a link to the full board, and the name form.
 function panel(lines,form){
  const el=$('board');if(!el)return;
  el.textContent='';
  for(const [cls,text] of lines){const p=document.createElement('span');if(cls)p.className=cls;p.textContent=text;el.appendChild(p)}
  if(top&&top.length){
   const ol=document.createElement('ol');
   top.slice(0,3).forEach((s,i)=>{const li=document.createElement('li');li.append((i+1)+'  ',face(s),s.name+'  '+fmt(s.score));if(mine&&mine.rank===i+1)li.className='me';ol.appendChild(li)});
   el.appendChild(ol)
  }
  if(form)el.appendChild(form);
  const a=document.createElement('a');a.href='../?board='+GAME;a.textContent='Full leaderboard ↗';el.appendChild(a);
  el.hidden=false
 }
 const where=()=>mine?'You are #'+mine.rank.toLocaleString('en-US')+' of all time  ·  best '+fmt(mine.score):'';
 function nameForm(score,id){
  const f=document.createElement('form');f.className='lbform';
  f.innerHTML='<input name="n" maxlength="12" placeholder="NAME" autocomplete="nickname" aria-label="Your name for the leaderboard">'+
   '<input name="p" maxlength="4" inputmode="numeric" pattern="[0-9]*" placeholder="PIN" autocomplete="off" aria-label="Your 4-digit PIN">'+
   '<button>Save</button><small aria-live="polite"></small>';
  f.n.value=read('arcade:name')||'';
  f.onsubmit=async e=>{
   e.preventDefault();
   let name=cleanName(f.n.value);const pin=f.p.value.trim(),msg=f.querySelector('small');
   if(!name){msg.textContent='Type a name first (A-Z, 0-9).';return f.n.focus()}
   if(!/^[0-9]{4}$/.test(pin)){msg.textContent='The PIN is 4 digits.';return f.p.focus()}
   f.querySelector('button').disabled=true;msg.textContent='Saving...';
   // The first name on this device: every flight on it was this player's, so the best one goes on the board, not just the last.
   const best=read('arcade:name')?score:Math.max(score,siteBest());
   const r=await api('/api/scores',{game:GAME,name,pin,score:best,...runOf(best),...oldName(f.n.value)});
   if(r.error){msg.textContent=r.error;f.querySelector('button').disabled=false;return}
   name=r.data.name||name;
   write('arcade:name',name);write('arcade:pin',pin);try{localStorage.removeItem('arcade:pin-wrong')}catch{}outbox.drop(best,name);
   took(r.data);if(r.data.held){if(id===ask)panel([['ok',HELD]]);return}
   saved();if(id===ask)panel([['ok','Saved as '+name],['',where()]])
  };
  return f
 }
 // auto: it goes by itself, nobody typed the name just now. A name that was set free is then not taken again with an old PIN.
 async function send(score,me,id){
  outbox.add(score,me.name); // It waits there until the board has answered, in case the page is closed before that.
  const r=await api('/api/scores',{game:GAME,name:me.name,pin:me.pin,score,...runOf(score),auto:1});
  if(!r.error||!(r.taken||AGAIN.test(r.error)))outbox.drop(score,me.name);
  if(!r.error&&r.data.held){took(r.data);if(id===ask)panel([['ok',HELD]]);return}
  if(!r.error){took(r.data);saved();if(id===ask)panel([['ok',mine&&mine.score===score?'Saved as '+me.name:'Sent as '+me.name],['',where()]]);return}
  if(r.taken){wrongPin(me);if(id===ask)panel([['',WRONG_PIN]],nameForm(score,id));return}
  if(AGAIN.test(r.error)){if(id===ask)panel([['',r.error===OFFLINE?LATER:BUSY]]);return}
  if(id===ask)panel([['',r.error]])
 }
 // Nobody's name is here: maybe the browser forgot it (Safari does, after a week away). Then the cookie still knows who it was.
 // See "Staying signed in" in js/arcade.js, which does the rest: with arcade:cookie-of there, one of the other pages has asked already.
 async function whoWasIt(){
  if(read('arcade:name')||read('arcade:cookie-of'))return;
  try{
   const d=await(await fetch('/api/me',{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).json();
   if(!d.ok)return;
   if(d.name&&!read('arcade:name')){write('arcade:name',d.name);write('arcade:pin',d.pin)}
   write('arcade:cookie-of',(d.name||'')+'@'+Date.now())
  }catch{} // The server isn't there.
 }
 // Scores that waited (offline, or the page closed mid-flight) go first, then the board is read. The best on this device is
 // not sent from here: it can be another player's, or one that the owner took off the board.
 async function boot(){
  await whoWasIt();
  const me=player(),w=me&&outbox.find(me.name);
  if(w){
   const r=await api('/api/scores',{game:GAME,name:me.name,pin:me.pin,score:w.score,...runOf(w.score),auto:1});
   if(!r.error){outbox.drop(w.score,me.name);took(r.data);if(!r.data.held)saved();return}
   if(r.taken)wrongPin(me);else if(!AGAIN.test(r.error))outbox.drop(w.score,me.name)
  }
  const r=await api(url(me&&me.name));if(r.error)return;
  took(r.data)
 }
 function countPlay(){
  const day=new Date().toISOString().slice(0,10),c=readJSON('arcade:counted',null),games=c&&c.day===day&&Array.isArray(c.games)?c.games:[];
  if(games.includes(GAME))return;
  write('arcade:counted',JSON.stringify({day,games:games.concat(GAME)}));
  fetch(API+'/api/plays',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({game:GAME})}).catch(()=>{})
 }
 // A new flight. Its score can be sent once.
 function started(){run++;ask++;takeRun();const el=$('board');if(el){el.hidden=true;el.textContent=''}}
 // The flight is over (a crash, a restart or quitting mid-flight). leaving: the page is closing, so the score waits in the outbox.
 function ended(points,leaving){
  const score=Math.floor(points);
  if(sent===run||!run)return;
  if(!leaving)sent=run; // The browser's Back button can bring a page that was left back, in the middle of the same flight.
  if(!(score>=1))return;
  keepBest(score);keepRun(score);
  const me=player(),id=++ask;
  if(leaving){if(me&&!(mine&&score<=mine.score))outbox.add(score,me.name);return}
  if(!me){
   // The name is known and only its PIN was wrong: the score waits for that name, like one that was sent with the wrong PIN.
   if(read('arcade:pin-wrong')&&read('arcade:name'))outbox.add(score,read('arcade:name'));
   panel([['',askText]],nameForm(score,id));return
  }
  // The server keeps only a name's best, so a lower score is not sent (that also stays well under its limit for one internet address).
  if(mine&&score<=mine.score){panel([['',where()]]);return}
  panel([['','Saving as '+me.name+'...']]);
  send(score,me,id)
 }
 // A flight that ended in a crash counts for the daily streak and the games finished (js/progress.js, countDay), so a day
 // with only Wingsuit keeps the streak. A flight that was given up doesn't count, as in the other games.
 function finished(){
  const day=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const now=new Date(),near=n=>day(new Date(now.getFullYear(),now.getMonth(),now.getDate()+n,12)),today=day(now),yesterday=near(-1);
  const p=readJSON('arcade:progress',{}),s=p.streak||{n:0,best:0,last:''};
  // A last day of tomorrow (the player has flown west, or the clock was ahead) counts as today.
  if(s.last!==today&&s.last!==near(1)){s.n=s.last===yesterday?s.n+1:1;s.last=today;s.best=Math.max(s.best||0,s.n)}
  p.streak=s;p.total=(p.total||0)+1;
  p.played=p.played||{};p.played[GAME]=(p.played[GAME]||0)+1;
  write('arcade:progress',JSON.stringify(p))
 }
 // Clicks and keys in the box must not reach the game (a click anywhere retries, Space and R restart).
 const box=$('board');
 if(box){
  box.style.pointerEvents='auto';
  for(const type of ['click','pointerdown','keydown'])box.addEventListener(type,e=>e.stopPropagation())
 }
 // The browser's Back button can bring this page back as it was left. If somebody else is playing on this device by then, it
 // still has the first player's best and place, so it starts again.
 const who=()=>read('arcade:name')+' '+read('arcade:pin');
 let left=null,reloading=false;
 window.addEventListener?.('pagehide',()=>{left=who()});
 window.addEventListener?.('pageshow',e=>{if(e.persisted&&left!==null&&who()!==left){reloading=true;location.reload()}});
 // The same when somebody else signed in in another tab while this one was hidden.
 let here=null;
 if(typeof document==='object')document.addEventListener?.('visibilitychange',()=>{if(document.hidden)here=who();else if(here!==null&&who()!==here){reloading=true;location.reload()}});
 countPlay();boot();
 // reloading: a flight that is still on the screen is the first player's. It was saved when the page was left.
 return {started,ended,finished,siteBest,get reloading(){return reloading}}
}
