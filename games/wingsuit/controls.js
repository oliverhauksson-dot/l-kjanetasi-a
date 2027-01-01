// Jurtu's touch controls use the same flight inputs as the keyboard.
(() => {
  const loading=document.getElementById('loading'),bar=document.getElementById('loadBar');
  // The bar creeps on towards share (0 to 1) for so many seconds. The browser moves it by itself, also while the game's code is busy.
  function progress(share,seconds){
    if(!bar)return;
    bar.style.transition='transform '+seconds+'s cubic-bezier(.1,.6,.3,1)';
    bar.style.transform='scaleX('+share+')';
  }
  function message(text){document.getElementById('loadText').textContent=text;if(bar)bar.parentNode.hidden=true}
  let stopped=false,gone=false; // gone: the graphics chip gave up (webglcontextlost, below).
  function failed(error){
    if(stopped)return;
    stopped=true;
    message(/WebGL/.test(error?.message)?'This browser can\'t show 3D games right now. Close other tabs and reload, or try another browser (Chrome works best).'
      :'Wingsuit could not load. Check your connection and reload.');
  }
  // Only Wingsuit's own files: Cloudflare puts a counter in every page outside Europe that the browser doesn't let in, and an ad
  // blocker stops the visitor numbers. The game is fine without them.
  const own=url=>/\/wingsuit\//.test(url);
  function bootError(event){
    if(event.target instanceof HTMLScriptElement?own(event.target.src):event.error&&own(event.filename))failed(event.error);
  }
  window.addEventListener('error',bootError,true);
  // How far the bar may creep after each file. Nearly everything there is to download is in models.js.
  const creep={'three.min.js':[.6,7],'models.js':[.7,3],'hands.js':[.74,1]};
  bar?.getBoundingClientRect(); // So that it starts at zero.
  progress(.12,3);
  window.warmShare=share=>progress(.75+.25*share,.2); // The graphics are getting ready (flight.js).
  document.addEventListener('load',event=>{
    const next=own(event.target.src)&&creep[event.target.src.split('/').pop().split('?')[0]];
    if(next)progress(...next);
  },true);
  // jurtu.com/games/wingsuit.html?debug shows a small box with what the game and the graphics chip are doing, for a
  // screenshot when something goes wrong on one computer (like a black screen). Players never see it.
  if(/[?&]debug\b/.test(location.search)){
    const box=document.createElement('pre'),seen=[];
    box.style.cssText='position:fixed;left:6px;top:6px;z-index:99;margin:0;padding:8px;background:#000c;color:#7f7;font:11px/1.35 monospace;pointer-events:none;white-space:pre-wrap;max-width:60vw';
    addEventListener('error',e=>seen.push('error: '+(e.message||(e.target&&e.target.src))+' @'+(e.lineno||'')),true);
    addEventListener('unhandledrejection',e=>seen.push('rejection: '+e.reason));
    const say=console.log;console.log=(...a)=>{seen.push(a.map(String).join(' ').slice(0,160));say.apply(console,a)};
    document.addEventListener('DOMContentLoaded',()=>{
      document.body.appendChild(box);
      const cv=document.querySelector('canvas');
      cv.addEventListener('webglcontextlost',()=>seen.push('CONTEXT LOST at '+(performance.now()/1000).toFixed(1)+' s'));
      cv.addEventListener('webglcontextrestored',()=>seen.push('context restored'));
      let gpu='?';
      try{const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');gpu=(gl instanceof WebGL2RenderingContext?'WebGL2 ':'WebGL1 ')+(ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER))}catch(e){gpu='error '+e}
      let frames=0,last=performance.now(),fps=0,slowest=0,prev=last;
      const tick=now=>{frames++;slowest=Math.max(slowest,now-prev);prev=now;requestAnimationFrame(tick)};requestAnimationFrame(tick);
      setInterval(()=>{
        const now=performance.now();fps=frames*1000/(now-last);frames=0;last=now;
        let lost='?';try{lost=renderer.getContext().isContextLost()}catch{}
        box.textContent=['Wingsuit debug','gpu: '+gpu,'page fps: '+fps.toFixed(0)+'  slowest frame: '+slowest.toFixed(0)+' ms',
          'state: '+state+'  t: '+t.toFixed(1)+'  paused: '+paused+'  frozen: '+frameFrozen,
          'graphics: '+quality+'  canvas: '+renderer.domElement.width+'x'+renderer.domElement.height+'  window: '+innerWidth+'x'+innerHeight+' @'+devicePixelRatio,
          'context lost: '+lost+'  draws: '+renderer.info.render.calls+'  triangles: '+renderer.info.render.triangles,
          'memory: '+renderer.info.memory.geometries+' geometries, '+renderer.info.memory.textures+' textures, '+renderer.info.programs.length+' programs',
          ...seen.slice(-8)].join('\n');
        slowest=0;
      },1000);
    });
  }
  // When the graphics chip gives up (too much work per frame, or the computer is short of graphics memory), the
  // browser takes the 3D picture away and the screen goes black. Then the page tells the leaderboard server, so it
  // shows under crashes on the admin page, and reloads once with the lightest graphics (Fast). If that happens on
  // Fast too, it says so instead of staying black.
  // Search engines' robots, AI browsers and automatic tests often have no 3D at all. They are no players, so they tell nothing.
  const API=/(^|\.)jurtu\.com$/.test(location.hostname)?'https://pocketarcade.net':'';
  const robot=navigator.webdriver||/bot|crawl|spider|headless|lighthouse|-agent/i.test(navigator.userAgent);
  function oops(text){
    if(robot)return;
    try{fetch(API+'/api/oops',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({game:'wingsuit',text:String(text).slice(0,160)})}).catch(()=>{})}catch{}
  }
  let told=0;
  window.addEventListener('error',e=>{if(told++<3&&e.error)oops((e.message||'Error')+' @'+(e.lineno||0))});
  document.querySelector('canvas').addEventListener('webglcontextlost',e=>{
    e.preventDefault();stopped=gone=true; // Its own message comes now, and it stays.
    let mode=0,tried=false;
    try{mode=parseInt(localStorage.getItem('wingsuit-graphics'))||0;tried=sessionStorage.getItem('wingsuit-lost')==='1'}catch{}
    oops('WebGL context lost (graphics '+mode+(tried?', again':'')+') '+innerWidth+'x'+innerHeight+'@'+devicePixelRatio);
    try{if(typeof state!=='undefined'&&state==='fly')saveFlight(true)}catch{}
    loading.hidden=false;
    if(!tried){
      try{sessionStorage.setItem('wingsuit-lost','1');localStorage.setItem('wingsuit-graphics','3')}catch{}
      message('Switching to lighter graphics…');
      setTimeout(()=>location.reload(),600);
    }else{
      // Phones also take the picture away from a tab that was in the background for a while, so trying again can help.
      message('Your graphics chip could not keep up with Wingsuit. Try closing other tabs, or another browser (Chrome works best). Tap here to try again.');
      loading.style.cursor='pointer';loading.onclick=()=>{try{sessionStorage.removeItem('wingsuit-lost')}catch{}location.reload()};
    }
  });
  document.addEventListener('DOMContentLoaded',async()=>{
    window.removeEventListener('error',bootError,true);
    try {
      if(state!=='home' || !renderer.getContext())return failed();
      await window.warming;
    } catch(error) {return failed(error)}
    if(gone||renderer.getContext().isContextLost())return; // While the game was getting ready.
    loading.hidden=true;
    // The recordings are more than half of the game's download, and nobody hears them on the start screen, so they come now.
    // A phone's connection can stumble, so it tries three times.
    (function sounds(tries){
      const script=Object.assign(document.createElement('script'),{src:'wingsuit/sounds.js'});
      if(tries>1)script.onerror=()=>setTimeout(sounds,4000,tries-1);
      document.head.append(script);
    })(3);
    // Slow computers (Chromebooks, older laptops): if the first seconds on the home screen run under about 22
    // frames a second on the usual graphics, switch to Fast by itself. Only when the player never picked a
    // setting with G; the choice is kept, and G still changes it. While the rest of the graphics gets ready behind the start
    // screen (warmBusy, flight.js) the pictures come slowly, and that says nothing about the computer.
    let picked=null;try{picked=localStorage.getItem('wingsuit-graphics')}catch{}
    if(picked===null&&quality===0){
      const gaps=[];let prev=0;
      const watch=now=>{
        if(document.hidden||state!=='home'||window.warmBusy){prev=0;if(gaps.length<90)requestAnimationFrame(watch);return}
        if(prev)gaps.push(now-prev);prev=now;
        if(gaps.length<90&&gaps.reduce((a,b)=>a+b,0)<6000)return requestAnimationFrame(watch);
        const sorted=gaps.slice(Math.min(15,gaps.length>>2)).sort((a,b)=>a-b),mid=sorted[sorted.length>>1]||0;
        if(mid>45&&quality===0){
          quality=3;try{localStorage.setItem('wingsuit-graphics','3')}catch{}
          daylight.configure(quality);resize();
        }
      };
      setTimeout(()=>requestAnimationFrame(watch),1200);
    }
    const stick=document.getElementById('stick'), thumb=document.getElementById('thumb');
    const fold=document.getElementById('fold');
    let steerId=null,foldId=null;
    function steer(e){
      if(e.pointerId!==steerId || state!=='fly' || paused)return;
      const box=stick.getBoundingClientRect();
      const x=e.clientX-box.left-box.width/2,y=e.clientY-box.top-box.height/2;
      const scale=Math.max(1,Math.hypot(x,y)/35);
      thumb.style.transform='translate('+x/scale+'px,'+y/scale+'px)';
      keys.KeyA=x < -10;keys.KeyD=x>10;
      keys.KeyW=y < -10;keys.KeyS=y>10;
    }
    stick.onpointerdown=e=>{
      if(steerId!==null)return;
      steerId=e.pointerId;
      stick.setPointerCapture(steerId);steer(e);
    };
    stick.onpointermove=steer;
    stick.onlostpointercapture=()=>{
      steerId=null;thumb.style.transform='';
      keys.KeyA=keys.KeyD=keys.KeyW=keys.KeyS=false;
    };
    fold.onpointerdown=e=>{
      if(foldId!==null)return;
      foldId=e.pointerId;fold.setPointerCapture(foldId);
      keys.Space=true;fold.style.background='#a65b0d';
    };
    fold.onlostpointercapture=()=>{foldId=null;keys.Space=false;fold.style.background=''};
    for(const control of [stick,fold])control.onclick=e=>e.stopPropagation();
    document.getElementById('stopFlight').onclick=e=>{e.stopPropagation();pause(true)};
    // A second finger never makes a click while the first one is on the stick, so the pause button reacts to the touch itself.
    // The pause screen is then there before the finger is up, and on a low phone screen Main menu can lie right under it, so
    // its buttons wait a moment.
    let stopAt=-1e9;
    document.getElementById('stopFlight').onpointerdown=e=>{e.stopPropagation();pause(true);stopAt=performance.now()};
    document.getElementById('pause').addEventListener('click',e=>{if(performance.now()-stopAt<700)e.stopPropagation()},true);
    document.getElementById('skip').onclick=()=>{if(state==='intro'&&!paused)launch()};
    if(matchMedia('(pointer:coarse),(hover:none)').matches){
      document.getElementById('retry').textContent='Tap to retry ↗';
      document.getElementById('resume').textContent='Resume';
      document.getElementById('back').textContent='Main menu';
      document.getElementById('start').textContent='Start flight';
    }
  });
})();
