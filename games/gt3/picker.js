// "Choose your car", the first screen: three cards, each with a car, its paint and its engine. Its words are in gt3.html, its look is in
// style.css. The cars stand still until the mouse, a finger or a key is on a card. Then that car turns round with its lights on, and its
// engine revs. A finger or the mouse can turn it too. The page opens before the cars are drawn: first the one you had last time, and
// the other two a moment later. The lobby gets ready after them, because nobody sees it yet. show() says when it can start: all three
// are there, one is chosen, or five seconds are over (a slow line).
const picker=(()=>{
 const panel=$('carPicker'),list=$('carList'),byTouch=document.body.classList.contains('fingers');
 function show(){
  const width=compactBuild?602:860,height=compactBuild?350:500,cards=new Map(),sounds=engineSounds();
  // All cars share one small stage. Its lights and its fog are of the same kinds as those of the track, and its picture is made like the
  // one of the screen (see targetRear in play.js). So the same shaders draw both, and nothing has to be made twice.
  const stage=new T.Scene(),camera=new T.PerspectiveCamera(21,width/height,.1,35),turntable=new T.Group();
  const key=new T.DirectionalLight(0xfff5e8,3),rim=new T.SpotLight(0xc4d6ff,3.2,0,1.2,.5,0);
  key.position.set(-4,7,-3);key.castShadow=true;rim.position.set(4,3,5);
  stage.add(turntable,key,rim,new T.HemisphereLight(0xf3f6ff,0x9299b9,1.55));stage.environment=scene.environment;stage.fog=new T.FogExp2(0,0);
  const target=new T.WebGLRenderTarget(width,height,{samples:4});
  target.isXRRenderTarget=true;target.texture.colorSpace=T.SRGBColorSpace;target.texture.internalFormat='RGBA8';
  const pixels=new Uint8Array(width*height*4),picture=new ImageData(width,height),from=new Uint32Array(pixels.buffer),to=new Uint32Array(picture.data.buffer);
  // The lights of a car: a glow with a glint at the front, a red one at the back, and what they throw on the ground.
  const front=new T.MeshBasicMaterial({color:0x8194a3,side:T.DoubleSide}),back=new T.MeshBasicMaterial({color:0x641022,side:T.DoubleSide});
  const glow=canvas(128,128),gradient=glow.createRadialGradient(64,64,0,64,64,64);
  for(const [r,a] of [[0,1],[.09,.94],[.2,.48],[.43,.17],[1,0]])gradient.addColorStop(r,'rgba(167,218,255,'+a+')');
  glow.fillStyle=gradient;glow.fillRect(0,0,128,128);
  const halo=texture(glow),plane=new T.PlaneGeometry(1,1),lamps=new T.Group();turntable.add(lamps);
  const flare=new T.SpriteMaterial({map:halo,transparent:true,depthWrite:false}),beam=new T.MeshBasicMaterial({map:halo,transparent:true,depthWrite:false,side:T.DoubleSide,opacity:.64});
  const rearGlow=new T.SpriteMaterial({map:halo,color:0xff0b04,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),rearPool=new T.MeshBasicMaterial({map:halo,color:0xff1005,transparent:true,opacity:.55,depthWrite:false,side:T.DoubleSide});
  const mounts={gt3:[.711,.61,-2.035],vela:[.746,.629,-2.133],aero:[.536,.435,-2.345]};
  const tails={gt3:[[.14,.62,2.32],[.43,.61,2.28],[.74,.6,2.2]],vela:[[.494,.46,2.31],[.717,.46,2.27]],aero:[[.12,.44,2.77],[.37,.43,2.66],[.61,.42,2.49]]};
  for(const _ of [-1,1]){
   const lamp=pivot(lamps,0,0,0),shine=new T.Sprite(flare),glint=new T.Sprite(flare),pool=new T.Mesh(plane,beam);
   shine.scale.set(.89,.65,1);glint.scale.set(1.24,.082,1);pool.rotation.x=-Math.PI/2;pool.scale.set(1.08,1.45,1);lamp.add(shine,glint,pool)
  }
  function tailLights(group,id){
   const all=pivot(group,0,0,0),vela=id==='vela';
   for(const sign of [-1,1]){
    for(const [x,y,z] of tails[id]){const light=new T.Sprite(rearGlow);light.position.set(sign*x,y,z);light.scale.set(vela?.51:.79,vela?.47:.27,1);all.add(light)}
    const ground=new T.Mesh(plane,rearPool);ground.rotation.x=-Math.PI/2;ground.position.set(sign*.54,.015,id==='aero'?2.72:2.39);ground.scale.set(1.17,.88,1);all.add(ground)
   }
   return all
  }
  // on: with its lights.
  function draw(card,angle,on){
   const {id,ctx}=card,[x,y,z]=mounts[id],paint=mats.Amethyst,own=paint.color.clone(),shadows=renderer.shadowMap.needsUpdate,alpha=renderer.getClearAlpha();
   for(const c of cards.values())if(c.group)c.group.visible=c===card;
   card.angle=turntable.rotation.y=angle;card.tails.visible=lamps.visible=on;front.color.set(on?0xf1fbff:0x8194a3);back.color.set(on?0xff132d:0x641022);
   rearGlow.opacity=.74*Math.max(0,-Math.cos(angle-.753));flare.opacity=clamp(1.6*Math.cos(angle-.753),0,1);
   lamps.children.forEach((lamp,i)=>{lamp.position.set(i?x:-x,y,z);lamp.children[2].position.set(0,.016-y,-.31)});
   camera.position.set(-5.6,2.02,-5.98).multiplyScalar(id==='aero'?1.065:1);camera.fov=21+2.5*Math.min(1,Math.abs(angle)/.55);
   camera.lookAt(0,.74,0);camera.updateProjectionMatrix();
   paint.color.set(modelPaint[id]);for(const m of [paint,mats.Trim,glass])m.envMapIntensity=1.05;
   try{
    renderer.shadowMap.needsUpdate=false;renderer.setClearAlpha(0);renderer.setRenderTarget(target);renderer.render(stage,camera);
    renderer.readRenderTargetPixels(target,0,0,width,height,pixels)
   }finally{renderer.setRenderTarget(null);renderer.setClearAlpha(alpha);renderer.shadowMap.needsUpdate=shadows;paint.color.copy(own)}
   // The graphics chip has the lowest line first, and at the edges of the car the colour is already mixed with nothing.
   for(let row=0;row<height;row++)for(let i=(height-1-row)*width,o=row*width,end=o+width;o<end;i++,o++){
    const v=from[i],a=v>>>24;
    if(!a||a===255)to[o]=v;else{const k=255/a;to[o]=a<<24|Math.min(255,(v>>16&255)*k)<<16|Math.min(255,(v>>8&255)*k)<<8|Math.min(255,(v&255)*k)}
   }
   ctx.putImageData(picture,0,0)
  }

  let allDrawn;const drawn=new Promise(done=>{allDrawn=done;setTimeout(done,5000)});

  // ---- The turntable ----
  let drag=null,active=null,request=0,startedAt=0,lastDraw=0,cost=5,wanted=null;
  function stop(){
   cancelAnimationFrame(request);
   if(drag){drag.card.button.classList.remove('dragging');drag=null}
   if(active){active.ctx.putImageData(active.still,0,0);active=null}
  }
  function animate(now){
   if(!active||!picker.open||document.hidden){stop();return}
   // As many pictures as the device can make with a third of its time.
   if(now-lastDraw>=cost*3-4){
    const t=performance.now();draw(active,Math.max(0,now-startedAt)/1000*Math.PI/6,true);cost+=(performance.now()-t-cost)*.2;lastDraw=now
   }
   request=requestAnimationFrame(animate)
  }
  function start(card){
   if(active===card||!card.still||!picker.open)return;
   stop();active=card;startedAt=lastDraw=performance.now();draw(card,0,true);request=requestAnimationFrame(animate)
  }
  function choose(card){
   // A car that is still on its way opens the lobby as soon as it is there.
   wanted=card;if(!card.still){card.go.textContent='LOADING';return}
   stop();sounds.close();removeEventListener('blur',stop);panel.hidden=true;$('garage').hidden=false;
   target.dispose();for(const o of [front,back,halo,flare,beam,rearGlow,rearPool,plane])o.dispose();list.replaceChildren();cards.clear();
   $('modelChoice').value=card.id;$('modelChoice').oninput();menu.tab('event');menu.enter();menu.arrive();allDrawn();
   if(document.body.classList.contains('byPad'))$('start').focus()
  }
  addEventListener('blur',stop);

  // ---- The cards ----
  const painted=breath(); // The graphics chip makes its shaders after the page has been painted, or the page would wait for them.
  for(const [id,spec] of Object.entries(models)){
   const name='Jurtu '+modelNames[id],tile=document.createElement('div'),button=document.createElement('button'),speaker=document.createElement('button'),palette=document.createElement('div'),custom=document.createElement('input');
   tile.className='pickTile';button.type='button';button.className='pickCar onItsWay';button.dataset.car=id;
   button.innerHTML='<div class="studio"><canvas></canvas><span class="pickColour"></span></div><div class="pickInfo"><strong>'+name+'</strong><small>AWD &nbsp; / &nbsp; '+spec.power+' KW &nbsp; / &nbsp; '+spec.mass.toLocaleString('en-US')+' KG</small><span>'+spec.note+'</span><b>SELECT CAR</b></div>';
   speaker.type='button';speaker.className='audition';speaker.title='Rev '+name;speaker.setAttribute('aria-label',speaker.title);
   speaker.innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14"/></svg>';
   palette.className='pickPaint';palette.setAttribute('role','group');palette.setAttribute('aria-label',name+' paint');
   const ctx=button.querySelector('canvas').getContext('2d'),card={id,button,ctx,go:button.querySelector('.pickInfo b'),angle:0,still:null};cards.set(id,card);
   ctx.canvas.width=width;ctx.canvas.height=height;
   function mark(){
    const value=modelPaint[id],known=paints.find(p=>p[1]===value)?.[0];
    button.style.setProperty('--paint',value);button.querySelector('.pickColour').textContent=known||'Custom paint';
    for(const dot of palette.querySelectorAll('button'))dot.setAttribute('aria-pressed',String(dot.dataset.paint===value));
    custom.value=value;custom.classList.toggle('customChosen',!known)
   }
   function rest(){const {angle}=card;draw(card,0,false);card.still=new ImageData(new Uint8ClampedArray(picture.data),width,height);card.angle=angle}
   function repaint(value){
    if(value===modelPaint[id])return;
    modelPaint[id]=value;mark();if(id===$('modelChoice').value)$('custom').value=value;storeSetup();
    // The picture of the standing car is made new, and a car that was turned by hand stays as it was.
    if(card.still){rest();if(active===card)draw(card,card.angle,true)}
   }
   for(const [title,value] of paints){
    const dot=document.createElement('button');dot.type='button';dot.dataset.paint=value;dot.title=title;dot.setAttribute('aria-label',title);
    dot.style.setProperty('--swatch',value);dot.onclick=()=>repaint(value);palette.append(dot)
   }
   custom.type='color';custom.title='Custom paint';custom.setAttribute('aria-label','Custom paint');custom.oninput=custom.onchange=()=>repaint(custom.value);
   palette.append(custom);tile.append(button,speaker,palette);list.append(tile);mark();sounds.bind(tile,button,speaker,id);

   let moved=false;
   button.onclick=e=>{if(moved&&e.detail)return;choose(card)}; // A click that ends a turn by hand is not a choice.
   button.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary||drag)return;
    moved=false;start(card);if(!card.still)return;
    drag={card,pointer:e.pointerId,x:e.clientX,width:button.clientWidth};
    try{button.setPointerCapture(e.pointerId)}catch{}
   });
   button.addEventListener('pointermove',e=>{
    if(drag?.card!==card||drag.pointer!==e.pointerId)return;
    const dx=e.clientX-drag.x;
    if(!moved){
     if(Math.abs(dx)<5)return;
     moved=true;drag.angle=card.angle;button.classList.add('dragging');cancelAnimationFrame(request)
    }
    // As far as one card is wide turns the car all the way round.
    drag.next=drag.angle-dx*2*Math.PI/drag.width;
    if(!drag.scheduled){const own=drag;own.scheduled=true;request=requestAnimationFrame(()=>{own.scheduled=false;if(drag===own)draw(card,own.next,true)})}
   });
   function release(e){
    if(drag?.card!==card||drag.pointer!==e.pointerId)return;
    if(moved){cancelAnimationFrame(request);draw(card,drag.next,true)}
    drag=null;button.classList.remove('dragging');if(e.type==='pointercancel')stop()
   }
   for(const n of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(n,release);
   tile.addEventListener('pointerenter',e=>{if(!drag&&e.pointerType!=='touch')start(card)});
   tile.addEventListener('pointerleave',e=>{if(!drag&&e.pointerType!=='touch'&&active===card)stop()});
   tile.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible')||document.body.classList.contains('byPad'))start(card)});
   tile.addEventListener('focusout',e=>{if(active===card&&!tile.contains(e.relatedTarget)&&!tile.matches(':hover'))stop()});
   speaker.addEventListener('click',()=>start(card));
   // Here is the car.
   withCar(id,()=>{
    if(!cards.size)return;
    vehicle.updateMatrixWorld(true);const group=card.group=pivot(turntable,0,0,0),inverse=vehicle.matrixWorld.clone().invert();
    for(const {geometry,material:m,parent} of carMeshes[id]){
     const part=new T.Mesh(geometry,m===mats.LED?front:m===mats.Ruby?back:m);part.matrixAutoUpdate=false;part.matrix.multiplyMatrices(inverse,parent.matrixWorld);group.add(part)
    }
    card.tails=tailLights(group,id);
    const here=()=>{
     if(!cards.size)return;
     rest();button.classList.remove('onItsWay');
     if(wanted===card)choose(card);else if(tile.matches(':hover')&&!byTouch)start(card);
     if([...cards.values()].every(c=>c.still))allDrawn()
    };
    painted.then(()=>prepare(group)).then(here,here)
   })
  }
  panel.hidden=false;$('garage').hidden=true;return drawn
 }

 // The engines. A browser plays nothing before the first click, so until then the line below the cards says how to hear them.
 function engineSounds(){
  const hint=$('revHint'),bank={},help=byTouch?'Tap a speaker to hear the engine. Drag a car to turn it.':'Hover for lights and sound. Drag to rotate.',ask='Click a speaker once to enable engine sounds, then hover.';
  let ctx,playing,waiting,timer,closed=false;const off=()=>closed||!picker.open||muted||!window.AudioContext;
  hint.textContent=off()&&!closed&&(muted||!window.AudioContext)?byTouch?'Drag a car to turn it.':'Hover for lights. Drag to rotate.':help;
  function stop(){
   clearTimeout(timer);waiting=null;if(!playing)return;
   const {gain,src,button}=playing,now=ctx.currentTime;playing=null;button.classList.remove('revving');
   gain.gain.cancelScheduledValues(now);gain.gain.setTargetAtTime(0,now,.018);src.stop(now+.09)
  }
  function play(button,id){
   if(off()||waiting!==button||ctx.state!=='running')return;
   waiting=null;hint.textContent=help;
   const src=ctx.createBufferSource(),gain=ctx.createGain(),now=ctx.currentTime;src.buffer=bank[id]??=previewRev(ctx,id);src.connect(gain);gain.connect(ctx.destination);
   gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.55,now+.035);gain.gain.setValueAtTime(.55,now+1.77);gain.gain.linearRampToValueAtTime(0,now+src.buffer.duration);
   playing={button,src,gain};button.classList.add('revving');
   src.onended=()=>{if(playing?.src===src){playing=null;button.classList.remove('revving')}src.disconnect();gain.disconnect()};src.start()
  }
  function request(button,id,direct){
   if(off()||!direct&&(playing?.button===button||waiting===button))return;
   stop();waiting=button;
   const go=()=>{
    if(!direct&&!ctx&&navigator.userActivation?.hasBeenActive===false){hint.textContent=ask;waiting=null;return}
    ctx??=new AudioContext();if(ctx.state==='running')return play(button,id);
    hint.textContent=ask;ctx.resume().then(()=>play(button,id)).catch(()=>{})
   };
   if(direct)go();else timer=setTimeout(go,85)
  }
  addEventListener('blur',stop);
  return {
   bind(tile,button,speaker,id){
    if(muted||!window.AudioContext){speaker.hidden=true;return}
    const quiet=()=>{if(waiting===button||playing?.button===button)stop()};
    tile.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')request(button,id)});tile.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch')quiet()});
    button.addEventListener('focus',()=>{if(button.matches(':focus-visible'))request(button,id)});button.addEventListener('blur',quiet);
    speaker.addEventListener('click',()=>request(button,id,true))
   },
   close(){closed=true;stop();removeEventListener('blur',stop);if(ctx)setTimeout(()=>ctx.close().catch(()=>{}),110)}
  }
 }
 return {show,get open(){return !panel.hidden},get first(){return list.querySelector('[data-car='+$('modelChoice').value+']')}}
})();
