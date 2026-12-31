// Manhattan Landscape is a page of its own, without js/arcade.js, so this file does the few things the rest of jurtu.com
// does when a game is opened, with the same saved data:
// - arcade:counted: one play a day is counted for "most played", like js/popular.js does (only the page's name is sent).
// - arcade:progress: it counts as tried, for the badges Explorer and Collector (js/progress.js).
// - arcade:recent: it shows in Recently played (js/sidebar.js).
(()=>{
  // One of the many files of the city did not arrive: say so, instead of loading for ever. Only the city's own files count: outside
  // Europe Cloudflare puts a counter (also a module) in every page, the browser doesn't let it in, and the city loads fine without it.
  addEventListener('error',e=>{const m=document.getElementById('msg'),f=e.target;if(m&&f&&f.type==='module'&&/\/manhattan\//.test(f.src))m.textContent='The map did not load. Check your connection and open the page again.'},true)
  // The map is by far the biggest part, so it sets off right here and not first when all the code has arrived (core.js takes it over).
  // The code goes first (low). Until then the bar creeps on a little, so that a slow line doesn't look like nothing is happening.
  window.onTheWay={};for(const f of['city.js','net.js']){const u=new URL('manhattan/'+f,document.baseURI).href;(onTheWay[u]=fetch(u,{priority:'low'})).catch(()=>{})}
  const pr=document.getElementById('pr');if(pr){pr.getBoundingClientRect();pr.style.transition='transform 5s cubic-bezier(.1,.6,.3,1)';pr.style.transform='translateX(-92%)'}
  const ID='manhattan',API=/(^|\.)jurtu\.com$/.test(location.hostname)?'https://pocketarcade.net':''
  const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}}
  const was=read('arcade:recent',[]);write('arcade:recent',[ID,...(Array.isArray(was)?was:[]).filter(g=>typeof g=='string'&&g!=ID)].slice(0,12))
  // Called by world.js when the city is on the screen: someone who left while it was loading has not seen it.
  window.seenManhattan=()=>{
    const p=read('arcade:progress',{});p.played=p.played&&typeof p.played=='object'?p.played:{}
    if(!p.played[ID]){p.played[ID]=1;write('arcade:progress',p)}
    const day=new Date().toISOString().slice(0,10),c=read('arcade:counted',null),games=c&&c.day===day&&Array.isArray(c.games)?c.games:[]
    if(games.includes(ID))return
    write('arcade:counted',{day,games:games.concat(ID)})
    fetch(API+'/api/plays',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({game:ID})}).catch(()=>{})
  }
})()
