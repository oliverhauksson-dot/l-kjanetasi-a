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
