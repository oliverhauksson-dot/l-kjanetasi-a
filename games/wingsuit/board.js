// Wingsuit on Jurtu's leaderboard (leaderboard/worker.js, game id "wingsuit", higher wins).
// Wingsuit runs on its own page without js/arcade.js, so this file does the few things the shell does for the other games,
// with the same saved data, so the name, PIN, best score and waiting scores are shared with the rest of the site:
// - arcade:name / arcade:pin: the player's leaderboard name and 4-digit PIN (the same name works in every game).
// - arcade:wingsuit: this device's best, which js/arcade.js copies to the player's profile on every device.
// - arcade:outbox: scores that could not be sent (offline, or the page closed mid-flight). js/arcade.js sends them
//   at the next sync on any jurtu.com page, and so does this file when the page opens.
// - arcade:counted: one play a day is counted for "most played", like js/popular.js does for the other games.
// Every run is sent at most once: started() gives each flight a number, and ended() does nothing for a number it has seen.
// Zombie Detention's wave mode uses it too: createBoard('zombies','/') (its page is one folder deeper, so the links start at '/').
function createBoard(GAME='wingsuit',HOME='../'){
 const API=/(^|\.)jurtu\.com$/.test(location.hostname)?'https://pocketarcade.net':'';
 const OFFLINE='The leaderboard is offline right now.',LATER='No internet: your score goes on the board when you are back online.';
 const read=k=>{try{return localStorage.getItem(k)}catch{return null}};
 const write=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
 const readJSON=(k,d)=>{try{const v=JSON.parse(read(k));return v??d}catch{return d}};
 const cleanName=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9 _-]/g,'').replace(/\s+/g,' ').trim().slice(0,12);
 const fmt=n=>Math.floor(n).toLocaleString('en-US');
 const $=id=>document.getElementById(id);
 const player=()=>{const name=read('arcade:name')||'',pin=read('arcade:pin')||'';return name&&/^[0-9]{4}$/.test(pin)?{name,pin}:null};
 let run=0,sent=0,mine=null,top=null,ask=0;
 async function api(path,body){
  try{
   const r=await fetch(API+path,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:undefined);
   const data=await r.json().catch(()=>null);
   if(!data)return {error:OFFLINE};
   if(!r.ok)return {error:data.error||'Could not save. Try again.',taken:!!data.taken};
   return {data}
  }catch{return {error:OFFLINE}}
 }
 // This device's best, shared with the site (arcade:wingsuit), so the card, the profile and the game agree.
 function siteBest(){const v=Number(read('arcade:'+GAME));return Number.isFinite(v)&&v>0?v:0}
 function keepBest(score){if(score>siteBest())write('arcade:'+GAME,String(score))}
 const outbox={
  load(){const l=readJSON('arcade:outbox',[]);return Array.isArray(l)?l:[]},
  add(score){ // The same rule as js/arcade.js: only the best waiting score of a game is kept.
   const list=this.load(),same=list.find(o=>o.game===GAME);
   if(same&&same.score>=score)return;
   write('arcade:outbox',JSON.stringify(list.filter(o=>o!==same).concat([{game:GAME,score,lower:false}]).slice(-30)))
  },
  take(){const list=this.load(),w=list.find(o=>o.game===GAME);if(w)write('arcade:outbox',JSON.stringify(list.filter(o=>o!==w)));return w}
 };
 const url=name=>'/api/scores?game='+GAME+'&all=1&name='+encodeURIComponent(name||'');
 function took(data){
  if(!data||!Array.isArray(data.scores))return;
  top=data.scores;mine=data.me||null;
  if(mine)keepBest(mine.score);
  paintHome()
 }
 function paintHome(){
  const el=$('worldBest');if(!el)return;
  const w=top&&top[0];
  el.textContent=!top?'':(w?'World record  '+w.name+'  '+fmt(w.score):'No world record yet. Set the first one.')+(mine?'  ·  You are #'+mine.rank.toLocaleString('en-US'):'')
 }
 // The box in the crash panel: where the run stands, the top 3, a link to the full board, and the name form.
 function panel(lines,form){
  const el=$('board');if(!el)return;
  el.textContent='';
  for(const [cls,text] of lines){const p=document.createElement('span');if(cls)p.className=cls;p.textContent=text;el.appendChild(p)}
  if(top&&top.length){
   const ol=document.createElement('ol');
   top.slice(0,3).forEach((s,i)=>{const li=document.createElement('li');li.textContent=(i+1)+'  '+s.name+'  '+fmt(s.score);if(mine&&mine.rank===i+1)li.className='me';ol.appendChild(li)});
   el.appendChild(ol)
  }
  if(form)el.appendChild(form);
  const a=document.createElement('a');a.href=HOME+'?board='+GAME;a.textContent='Full leaderboard ↗';el.appendChild(a);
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
   const name=cleanName(f.n.value),pin=f.p.value.trim(),msg=f.querySelector('small');
   if(!name){msg.textContent='Type a name first (A-Z, 0-9).';return f.n.focus()}
   if(!/^[0-9]{4}$/.test(pin)){msg.textContent='The PIN is 4 digits, like 2580.';return f.p.focus()}
   f.querySelector('button').disabled=true;msg.textContent='Saving...';
   const r=await api('/api/scores',{game:GAME,name,pin,score});
   if(r.error){msg.textContent=r.error;f.querySelector('button').disabled=false;return}
   write('arcade:name',name);write('arcade:pin',pin);
   took(r.data);if(id===ask)panel([['ok','Saved as '+name],['',where()]])
  };
  return f
 }
 async function send(score,me,id){
  const r=await api('/api/scores',{game:GAME,name:me.name,pin:me.pin,score});
  if(!r.error){took(r.data);if(id===ask)panel([['ok',mine&&mine.score===score?'Saved as '+me.name:'Sent as '+me.name],['',where()]]);return}
  if(r.taken){ // The PIN on this device is wrong (it was reset): forget it and ask again.
   try{localStorage.removeItem('arcade:pin')}catch{}
   if(id===ask)panel([['','The PIN saved on this device is wrong. Type it again.']],nameForm(score,id));return
  }
  if(r.error===OFFLINE||/Slow down/.test(r.error)){outbox.add(score);if(id===ask)panel([['',r.error===OFFLINE?LATER:r.error+' It is kept and sent later.']]);return}
  if(id===ask)panel([['',r.error]])
 }
 // Scores that waited (offline, or the page closed mid-flight) go first, then the board is read.
 async function boot(){
  const me=player(),w=me&&outbox.take();
  if(w){const r=await api('/api/scores',{game:GAME,name:me.name,pin:me.pin,score:w.score});if(r.error===OFFLINE||/Slow down/.test(r.error||''))outbox.add(w.score);else if(!r.error)return took(r.data)}
  const r=await api(url(me&&me.name));if(r.error)return;
  took(r.data);
  // A best on this device that never reached the board (it was refused before the server knew the game, or this
  // device's player played before picking a name): send it now. The server still checks it like any other score.
  const best=siteBest();
  if(me&&best>(mine?mine.score:0)){const s=await api('/api/scores',{game:GAME,name:me.name,pin:me.pin,score:best});if(!s.error)took(s.data)}
 }
 function countPlay(){
  const day=new Date().toISOString().slice(0,10),c=readJSON('arcade:counted',null),games=c&&c.day===day&&Array.isArray(c.games)?c.games:[];
  if(games.includes(GAME))return;
  write('arcade:counted',JSON.stringify({day,games:games.concat(GAME)}));
  fetch(API+'/api/plays',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({game:GAME})}).catch(()=>{})
 }
 // A new flight. Its score can be sent once.
 function started(){run++;ask++;const el=$('board');if(el){el.hidden=true;el.textContent=''}}
 // The flight is over (a crash, a restart or quitting mid-flight). leaving: the page is closing, so the score waits in the outbox.
 function ended(points,leaving){
  const score=Math.floor(points);
  if(sent===run||!run)return;
  sent=run;
  if(!(score>=1))return;
  keepBest(score);
  const me=player(),id=++ask;
  if(leaving){if(me&&!(mine&&score<=mine.score))outbox.add(score);return}
  if(!me){panel([['','Save your score: pick a name and a 4-digit PIN. Already have one? Type it with your PIN.']],nameForm(score,id));return}
  // The server keeps only a name's best, so a lower score is not sent (that also keeps under its limit of 20 in 10 minutes).
  if(mine&&score<=mine.score){panel([['',where()]]);return}
  panel([['','Saving as '+me.name+'...']]);
  send(score,me,id)
 }
 // Clicks and keys in the box must not reach the game (a click anywhere retries, Space and R restart).
 const box=$('board');
 if(box){
  box.style.pointerEvents='auto';
  for(const type of ['click','pointerdown','keydown'])box.addEventListener(type,e=>e.stopPropagation())
 }
 countPlay();boot();
 return {started,ended,siteBest}
}
