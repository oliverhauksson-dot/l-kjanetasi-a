// Jurtu's touch controls use the same flight inputs as the keyboard.
(() => {
  const loading=document.getElementById('loading');
  function failed(){
    document.getElementById('loadText').textContent='Wingsuit needs WebGL and all its game files. Check your connection and reload.';
  }
  function bootError(event){
    if(event.target instanceof HTMLScriptElement || event.error)failed();
  }
  window.addEventListener('error',bootError,true);
  // When the graphics chip gives up (too much work per frame, or the computer is short of graphics memory), the
  // browser takes the 3D picture away and the screen goes black. Then the page tells the leaderboard server, so it
  // shows under crashes on the admin page, and reloads once with the lightest graphics (Fast). If that happens on
  // Fast too, it says so instead of staying black.
  const API=/(^|\.)jurtu\.com$/.test(location.hostname)?'https://pocketarcade.net':'';
  function oops(text){
    try{fetch(API+'/api/oops',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({game:'wingsuit',text:String(text).slice(0,160)})}).catch(()=>{})}catch{}
  }
  let told=0;
  window.addEventListener('error',e=>{if(told++<3&&e.error)oops((e.message||'Error')+' @'+(e.lineno||0))});
  document.querySelector('canvas').addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    let mode=0,tried=false;
    try{mode=parseInt(localStorage.getItem('wingsuit-graphics'))||0;tried=sessionStorage.getItem('wingsuit-lost')==='1'}catch{}
    oops('WebGL context lost (graphics '+mode+(tried?', again':'')+') '+innerWidth+'x'+innerHeight+'@'+devicePixelRatio);
    try{if(typeof state!=='undefined'&&state==='fly')saveFlight(true)}catch{}
    loading.hidden=false;
    if(!tried){
      try{sessionStorage.setItem('wingsuit-lost','1');localStorage.setItem('wingsuit-graphics','3')}catch{}
      document.getElementById('loadText').textContent='Switching to lighter graphics…';
      setTimeout(()=>location.reload(),600);
    }else document.getElementById('loadText').textContent='Your graphics chip could not keep up with Wingsuit. Try closing other tabs, or another browser (Chrome works best).';
  });
  document.addEventListener('DOMContentLoaded',()=>{
    window.removeEventListener('error',bootError,true);
    try {
      if(state!=='home' || !renderer.getContext())return failed();
    } catch {return failed()}
    loading.hidden=true;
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
    document.getElementById('skip').onclick=()=>{if(state==='intro'&&!paused)launch()};
    if(matchMedia('(pointer:coarse),(hover:none)').matches){
      document.getElementById('retry').textContent='Tap to retry ↗';
      document.getElementById('resume').textContent='Resume';
      document.getElementById('back').textContent='Main menu';
      document.getElementById('start').textContent='Start flight';
    }
  });
})();
