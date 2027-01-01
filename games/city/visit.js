// Jurtu City is a page of its own, without js/arcade.js, so this file does the few things the rest of jurtu.com does when a game is
// opened, with the same saved data:
// - arcade:counted: one play a day is counted for "most played", like js/popular.js does (only the game's name is sent).
// - arcade:progress: it counts as tried, for the badges Explorer and Collector (js/progress.js).
// - arcade:recent: it shows in Recently played (js/sidebar.js).
// - /api/oops: a crash is told to the owner (the admin page lists them): what the error said, nothing about the player.
(()=>{
 const ID='city',API=/(^|\.)jurtu\.com$/.test(location.hostname)?'https://pocketarcade.net':'';
 const read=(key,none)=>{try{return JSON.parse(localStorage.getItem(key))??none}catch{return none}},write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{}};
 const was=read('arcade:recent',[]);write('arcade:recent',[ID,...(Array.isArray(was)?was:[]).filter(g=>typeof g==='string'&&g!==ID)].slice(0,12));
 const send=(path,what)=>{if(API)fetch(API+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(what)}).catch(()=>{})};
 let told=0;window.oops=text=>{if(told++<3)send('/api/oops',{game:ID,text:String(text).slice(0,160)})};
 addEventListener('error',e=>{if(e.error)oops((e.message||'Error')+' @'+(String(e.filename).match(/[^/]+\.js/)||'')+':'+e.lineno)});
 // Called by main.js when somebody starts a town: whoever left before that has not played it.
 window.countPlay=()=>{
  const p=read('arcade:progress',{});p.played=p.played&&typeof p.played==='object'?p.played:{};
  if(!p.played[ID]){p.played[ID]=1;write('arcade:progress',p)}
  const day=new Date().toISOString().slice(0,10),c=read('arcade:counted',null),games=c&&c.day===day&&Array.isArray(c.games)?c.games:[];
  if(games.includes(ID))return;
  write('arcade:counted',{day,games:games.concat(ID)});
  send('/api/plays',{game:ID})
 }
})();
