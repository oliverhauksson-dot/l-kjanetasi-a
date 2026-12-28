import tempfile,subprocess,os,sys
from pathlib import Path
os.chdir(Path(__file__).resolve().parent)
cases={
 'chooseRoute':"""if(!city){
 document.querySelector('[data-car=vela]').click();$('session').value='career';tune();run();
 field.player.finish=101;field.bots.forEach((o,i)=>o.finish=100+i*2);
 complete();openLobby();$('start').click()
 }else{
 if(!field&&$('session').value==='career'&&activeBody==='vela'&&championship.options().laps===2&&$('carPicker').hidden)console.log('CHECK circuit switch and career resume');
 else throw Error('circuit switch')
 }""",
 'career':"""$('session').value='career';tune();run();
 if(!field.career||field.laps!==1)throw Error('career start');
 field.player.finish=110;field.time=110;field.bots.forEach((o,i)=>o.finish=100+i*3);field.bots[2].contact=true;
 complete();updateClassification();openLobby();
 const p=JSON.parse(localStorage['jgt3.driver.v1']);
 if(p.round!==1||p.races!==1||!p.heat[2])throw Error('career save');
 console.log('CHECK career',p.last);$('profileButton').click();""",
 'cup':"""$('session').value='career';tune();console.log('CHECK round',championship.options().laps)""",
 'harbour':"""$('session').value='endurance';tune();run();
 if(!city||field.laps!==8||weekend.state.light!=='Night')throw Error('harbour');
 console.log('CHECK harbour',N,corners.length);
 const a=track[345];near=345;car.x=a.x;car.y=a.y;car.h=camH=a.h;weekend.state.water=weekend.state.rain=.42;""",
 'crew':"""$('session').value='career';tune();run();near=N-70;const a=place(-140,11);
 car.x=a.x;car.y=a.y;car.h=camH=a.h;progress=-70;weekend.key('KeyB');
 for(let i=0;i<376;i++)tick({gas:0,brake:1,turn:0});console.log('CHECK service',weekend.state.service)""",
 'choosePaint':"""const tiles=[...$('carList').children];
 const saved=()=>JSON.parse(localStorage.jurtuSetup).modelPaint;
 const swatch=(i,j)=>tiles[i].querySelectorAll('.pickPaint button')[j];
 for(let i=0;i<3;i++){
  const cv=tiles[i].querySelector('canvas'),old=cv.toDataURL();
  swatch(i,[4,1,5][i]).click();
  if(cv.toDataURL()===old||$('carPicker').hidden)throw Error('paint preview');
 }
 console.log('CHECK paints',JSON.stringify(saved()))""",
 'chooseCustom':"""const tile=$('carList').children[1],input=tile.querySelector('input');
 tile.dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}));
 input.value='#ff52ba';input.dispatchEvent(new Event('input'));
 tile.dispatchEvent(new PointerEvent('pointerleave',{pointerType:'mouse'}));
 if($('carPicker').hidden)throw Error('custom selected car');
 tile.firstElementChild.click();
 if(activeBody!=='vela'||mats.Amethyst.color.getHexString()!=='ff52ba'||JSON.parse(localStorage.jurtuSetup).modelPaint.vela!=='#ff52ba')throw Error('custom lost');
 console.log('CHECK custom paint carried into lobby')""",

 'chooseDrag':"""for(const card of document.querySelectorAll('[data-car]')){
  const tile=card.parentNode,frame=()=>card.querySelector('canvas').toDataURL();
  const send=(type,x)=>card.dispatchEvent(new PointerEvent(type,{isPrimary:true,pointerType:'mouse',clientX:x,pointerId:1,button:0}));
  const before=frame();send('pointerdown',300);send('pointermove',300+card.clientWidth*.38);send('pointerup',300+card.clientWidth*.38);
  card.dispatchEvent(new MouseEvent('click',{detail:1,bubbles:true}));
  if($('carPicker').hidden||before===frame())throw Error('drag selected car or failed to rotate');
  tile.dispatchEvent(new PointerEvent('pointerleave',{pointerType:'mouse'}));if(frame()!==before)throw Error('failed to reset');
 }
 const card=document.querySelector('[data-car=aero]');
 for(const type of ['pointerdown','pointerup'])card.dispatchEvent(new PointerEvent(type,{isPrimary:true,pointerId:2,button:0,clientX:150}));
 card.dispatchEvent(new MouseEvent('click',{detail:1,bubbles:true}));if(activeBody!=='aero'||!$('carPicker').hidden)throw Error('click');
 console.log('CHECK drag, release, leave and click passed')""",

 'chooseAudio':"""const cards=[...document.querySelectorAll('[data-car]')],sig=new Set();
 for(const card of cards){
  const tile=card.parentNode;
  tile.onpointerenter({pointerType:'mouse'});
  tile.querySelector('.audition').click();
  if(!card.classList.contains('revving')||document.querySelectorAll('.revving').length!==1)throw Error('rev '+card.dataset.car);
  tile.onpointerleave({pointerType:'mouse'});
  if(card.classList.contains('revving'))throw Error('leave');
 }
 cards[1].parentNode.onpointerenter({pointerType:'mouse'});
 setTimeout(()=>{if(!cards[1].classList.contains('revving'))throw Error('hover');console.log('CHECK three speakers, leave, hover OK')},350)
 """,
 'chooseBlocked':"""document.querySelector('.pickTile').onpointerenter({pointerType:'mouse'});setTimeout(()=>console.log('CHECK blocked',$('revHint').textContent),450)""",

 'pickAll':"""for(const [id,colour] of Object.entries(signaturePaint)){
 document.querySelector('[data-car='+id+']').click();
 if(activeBody!==id||$('custom').value!==colour||mats.Amethyst.color.getHexString()!==colour.slice(1)||!$('carPicker').hidden)throw Error('paint mismatch');
 $('session').value='solo';run();if(car.spec!==models[id])throw Error('wrong model');openLobby();
 }console.log('CHECK all three paints and driving models')""",
 'choose':"""console.log('CHECK picker',!$('carPicker').hidden,$('garage').hidden,$('carList').children.length);""",
 'chooseLite':"""console.log('CHECK compact',compactBuild,!$('carPicker').hidden)""",
 'chooseAero':"""document.querySelector('[data-car=aero]').click();
 if(activeBody!=='aero'||$('custom').value!=='#04ae9a'||$('garage').hidden||!$('carPicker').hidden)throw Error('picker');
 console.log('CHECK selected',activeBody,$('custom').value)""",

 'hinges':"""for(const id of ['gt3','vela','aero']){
  $('modelChoice').value=id;tune();const original=carMeshes[id].map(m=>m.geometry.index);
  $('inspect').click();$('doors').click();for(let k=0;k<14;k++)show.camera(.05);
  let count=0;
  shell.traverse(o=>{if(o.name==='Outer door'){
   count++;if(![mats.Amethyst,glass,mats.jurtu,mats.pisteday,mats.Porcelain].includes(o.material))throw Error('interior');
   const v=o.geometry.attributes.position;
   for(let i=0;i<v.count;i++)if(Math.abs(v.getX(i))<(o.material===glass?.6409:.7899))throw Error('inboard')
  }});
  $('shut').click();if(!count||carMeshes[id].some((m,i)=>m.geometry.index!==original[i]))throw Error('reset');
  console.log('CHECK restored',id,count)
 }""",

 'doorGT':"""$('inspect').click();$('doors').click();for(let i=0;i<35;i++)show.camera(.05)""",
 'doorVR':"""$('modelChoice').value='vela';tune();$('inspect').click();$('doors').click();for(let i=0;i<35;i++)show.camera(.05)""",
 'revtest':"""$('modelChoice').value='aero';tune();$('inspect').click();$('rev').onpointerdown({target:{setPointerCapture(){}},pointerId:1});for(let i=0;i<65;i++)show.camera(.04);console.log('CHECK rev',$('revGauge').textContent,motor.command.limiter);if(!motor.command.limiter)throw Error('limiter');$('rev').onpointerup();show.camera(.05);if(motor.command.limiter)throw Error('release');""",
 'wheel':"""$('cameraMode').value='1';$('modelChoice').value='aero';tune();run();for(let i=0;i<430;i++)tick({gas:1,turn:0,brake:0})""",

 'hands':"""$('cameraMode').value='3';$('modelChoice').value='vela';tune();run();for(let j=0;j<550;j++)tick({gas:1,brake:0,turn:j>488?.5:0})""",
 'garage2':"""$('modelChoice').value='aero';tune();$('inspect').click();$('doors').click();for(let i=0;i<35;i++)show.camera(.05)""",
 'bay':"""$('modelChoice').value='vela';tune();$('inspect').click();$('bay').click();for(let i=0;i<35;i++)show.camera(.05)""",
 'fly':"""$('start').click();show.camera(1)""",
 'yellow':"""run();for(let i=0;i<720;i++)tick({gas:1,turn:0,brake:0});weekend.impact(25);for(let i=0;i<24;i++)tick({gas:1,turn:0,brake:0});console.log('CHECK safety',field.safety,car.damage,car.wheels.some(w=>w.flat),car.fuel);""",
 'stage':"""run();field.time=241;best=241;field.player.finish=241;field.bots.forEach((b,i)=>b.finish=240+i*3);complete();$('celebrate').click();console.log('CHECK stage',show.podium)""",
 'stats':"""run();field.time=245;best=245;field.player.finish=245;field.bots.forEach((b,i)=>b.finish=241+i*3);weekend.director.lap({time:245,splits:[81,87,77]});complete();$('stats').click()""",
 'mixed':"""$('session').value='race';run();
 for(let j=0;j<4;j++){startEvent(true);if(new Set(opponents.map(o=>o.name)).size!==3||field.bots.some(b=>opponents[b.id].name!==b.model))throw Error('model mismatch')}
 console.log('CHECK fleet',opponents.map(o=>o.name).join(' '));lights=1.5;""",
 'gridview':"""document.querySelector('[data-tab=gridTab]').click()""",
 'podium':"""$('session').value='race';$('laps').value='1';run();
 for(let i=0;i<120;i++)tick({gas:1,turn:0,brake:0});
 field.time=234.38;best=234.24;
 field.bots.forEach((b,i)=>{b.s=field.length-[12,21,39,90,264,327,726][i];b.b=(i%3-1)*3.1;b.v=58;b.swerve=0});
 field.advance(field.length,0,64);complete();
 finishView(.23);
 console.log('CHECK podium',field.order().filter(o=>o.finish).length,$('finishCount').textContent);
 """,
 'finaltable':"""$('session').value='race';run();
 for(let i=0;i<180;i++)tick({gas:1,turn:0,brake:0});
 field.time=251;best=251;field.bots.forEach((b,i)=>{b.s=field.length-30-20*i;b.v=50;b.b=i%2?3:-3});
 field.advance(field.length,0,60);complete();finishView(6);
 const saved=field.time;weekend.film.enter();weekend.film.draw(.01,weekend.fx);weekend.film.exit();finishView(.01);
 if(!field.cars.every(o=>o.finish)||field.player.finish!==251+dt||$('order').children.length!==8||phase!=='results')throw Error('finish');
 console.log('CHECK final',field.time,$('finishCount').textContent,$('rank').textContent);
 """,
 'inside':"""$('modelChoice').value='aero';tune();$('cameraMode').value='1';$('session').value='solo';run();for(let i=0;i<470;i++)tick({gas:1,brake:0,turn:0})""",
 'switch':"""for(let id of ['vela','gt3','aero','gt3','vela']){
 $('modelChoice').value=id;$('modelChoice').oninput();
 for(let [key,meshes] of Object.entries(carMeshes))if(meshes.some(m=>m.visible!==(key===id)))throw Error('mesh visibility');
 $('session').value='solo';run();for(let i=0;i<350;i++)tick({gas:1,brake:0,turn:0});
 weekend.film.finishLap(true);if(scene.children.at(-1).name!==id)throw Error('ghost mismatch');
 openLobby()}console.log('CHECK switch ok')""",
 'velarear':"""document.querySelector('[data-tab=paint]').click();$('modelChoice').value='vela';$('preview').selectedIndex=2;tune();""",
 'pack':"""$('session').value='race';$('modelChoice').value='aero';tune();run();
 let log=[],lastMessage='';
 for(let i=0;i<180*46;i++){
 const t=track[(near+9)%N],dir=Math.atan2(t.x-car.x,t.y-car.y)-car.h;
 tick({gas:+(car.u<37),brake:0,turn:clamp(Math.atan2(Math.sin(dir),Math.cos(dir))*1.3-car.r*.11,-1,1),analog:true});
 if($('radio').textContent!==lastMessage)log.push(lastMessage=$('radio').textContent)
 }
 console.log('CHECK pack',log.length,log.slice(-3).join('/'));
 if(log.length<3)throw Error('radio');
 """,
 'vela':"""document.querySelector('[data-tab=paint]').click();$('modelChoice').value='vela';$('custom').value='#db2417';tune();""",
 'aero':"""document.querySelector('[data-tab=paint]').click();$('modelChoice').value='aero';$('custom').value='#144bdc';tune();""",
 'tail':"""document.querySelector('[data-tab=paint]').click();$('modelChoice').value='aero';$('preview').selectedIndex=2;tune();""",
 'radio':"""for(const id of ['vela','aero','gt3']){
 $('modelChoice').value=id;tune();$('session').value='solo';run();
 for(let j=0;j<580;j++)tick({gas:1,brake:0,turn:0});
 console.log('CHECK',id,car.spec.power,car.u,$('radio').textContent);
 if(!Number.isFinite(car.u)||!$('radio').textContent)throw Error(id);
 openLobby()}""",
 'pb':"""$('session').value='solo';run();let calls=0;
 window.addEventListener('jurtugt3:cleanlap',()=>calls++);
 for(let i=0;i<180*600&&lap===1;i++){
 let t=track[(near+9)%N],dir=Math.atan2(t.x-car.x,t.y-car.y)-car.h;
 tick({gas:+(car.u<25),brake:0,turn:clamp(Math.atan2(Math.sin(dir),Math.cos(dir))*1.3-car.r*.11,-1,1),analog:true});
 }
 console.log('CHECK lap',lap,best,calls,JSON.parse(localStorage.jurtuGT3SoloPose).length);
 if(lap!==2||!best||!calls)throw Error('solo');
 openLobby();run();clock=2;displayGame(.016);
 console.log('CHECK solo PB',best,scene.children.at(-1).visible);
 if(best<=0||!scene.children.at(-1).visible)throw Error('solo PB');
 """,
 'changingsky':"""$('weather').value='Changing';$('sunlight').value='Day cycle';run();for(let j=0;j<180*103;j++)tick({turn:0,gas:0,brake:1});console.log('CHECK changing',car.wet,sun.intensity);""",
 'controls':"""document.querySelector('[data-tab=settingsPanel]').click();if($('checkVoice')||$('engineer').querySelector('[value=voice]'))throw Error('voice control');""",
 'weekend':"""$('session').value='race';$('laps').value='1';run();
 for(let i=0;i<180*510&&phase==='drive';i++){
 let t=track[(near+9)%N],dir=Math.atan2(t.x-car.x,t.y-car.y)-car.h;
 tick({gas:+(car.u<27),brake:0,turn:clamp(Math.atan2(Math.sin(dir),Math.cos(dir))*1.3-car.r*.11,-1,1),analog:true})
 }
 console.log('CHECK full race',phase,weekend.director.laps.length,car.fuel,weekend.director.speed);
 if(phase!=='results'||!weekend.director.laps.length)throw Error('race');$('stats').click();
 """,
 'rainview':"""$('weather').value='Rain';$('session').value='race';run();for(let i=0;i<515;i++)tick({gas:1,brake:0,turn:0});""",
 'driver':"""$('cameraMode').value='1';run();for(let i=0;i<460;i++)tick({gas:1,brake:0,turn:0});""",
 'net':"""$('session').value='online';tune();""",
 'night':"""$('modelChoice').value='vela';tune();$('weather').value='Rain';$('sunlight').value='Night';$('compound').value='Wet';$('cameraMode').value='1';run();for(let i=0;i<700;i++)tick({gas:1,brake:0,turn:0});console.log('CHECK night',car.wet,car.u);""",
 'sunset':"""$('weather').value='Rain';$('sunlight').value='Sunset';run();for(let i=0;i<900;i++)tick({gas:1,brake:0,turn:0});console.log('CHECK wet',car.wet,car.u);""",
 'pits':"""$('session').value='solo';run();weekend.impact(23);if(!car.damage)throw Error('damage');weekend.key('KeyT');near=N-82;const a=place(-164,10.3);car.x=a.x;car.y=a.y;progress=-82;
 for(let i=0;i<1750;i++)tick({gas:0,brake:1,turn:0});
 console.log('CHECK repair',car.compound,car.damage,car.wheels[0].temp);if(car.damage||car.compound!=='Hard')throw Error('service');""",
 'film':"""run();for(let i=0;i<1510;i++)tick({gas:1,brake:0,turn:0});
 displayGame(.016);let old=car.x+car.y+field.time+field.bots[2].s;weekend.film.enter();weekend.film.draw(.1,weekend.fx);weekend.film.exit();
 if(Math.abs(old-car.x-car.y-field.time-field.bots[2].s)>.001)throw Error('restore');
 weekend.film.enter();console.log('CHECK replay',phase,$('seek').max);""",
 'solo':"""$('session').value='solo';run();for(let i=0;i<650;i++)tick({gas:1,brake:0,turn:0});
 weekend.film.finishLap(true);let ghost=scene.children.at(-1);openLobby();$('session').value='race';run();displayGame(.016);
 if(ghost.visible)throw Error('ghost in race');openLobby();$('session').value='solo';run();clock=2.4;displayGame(.016);
 console.log('CHECK ghost',ghost.visible,phase);if(!ghost.visible)throw Error('missing ghost');""",
 'startlights':"""$('session').value='race';startEvent();lights=.71;""",
 'setupscreen':"""document.querySelector('[data-tab=strategy]').click();""",
 'smoke':"""run();for(let i=0;i<820;i++)tick({gas:1,brake:0,turn:0});for(let i=0;i<27;i++){car.slip=.34;weekend.impact(5);displayGame(.03);for(let j=0;j<6;j++)tick({gas:0,brake:0,turn:0})}car.slip=.38;""",
}
for model in ('vela','aero'):
 for view in ('front','back'):
  cases[model+'-'+view]=f'''$('modelChoice').value='{model}';$('modelChoice').oninput();
  $('preview').selectedIndex={0 if view=='front' else 2};
  $('garage').hidden=true;
  lobbyCamera=function(){{
    const angle={-2.36 if view=='front' else -.83},d=7.9;
    cam.clearViewOffset();cam.up.set(0,1,0);cam.fov=23;
    cam.position.set(d*Math.sin(angle),vehicle.position.y+1.68,d*Math.cos(angle));
    cam.lookAt(0,vehicle.position.y+.53,{.14 if model=='aero' else 0})
  }};'''
for label,index,seconds in [('chooseBeam',0,1.43),('chooseSide',2,4.44),('chooseRear',1,7.42),('chooseRedGT',0,7.42),('chooseRedLT',2,7.42),('chooseTurnLite',1,1.5)]:
 cases[label]=f'''const tile=$('carList').children[{index}],raf=window.requestAnimationFrame;
 let turn;window.requestAnimationFrame=cb=>{{turn=cb;return 0}};
 tile.dispatchEvent(new PointerEvent('pointerenter',{{pointerType:'mouse'}}));
 turn(performance.now()+{seconds*1000});window.requestAnimationFrame=raf;'''
cases['chooseRotate']='''const tiles=[...$('carList').children],raf=window.requestAnimationFrame;
 let turn;window.requestAnimationFrame=cb=>{turn=cb;return 0};
 for(const tile of tiles){
 const cv=tile.querySelector('canvas'),snapshot=()=>cv.toDataURL('image/png'),before=snapshot();
 tile.dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}));
 const lit=snapshot();if(lit===before)throw Error('headlights');
 turn(performance.now()+4900);if(snapshot()===lit)throw Error('static');
 tile.dispatchEvent(new PointerEvent('pointerleave',{pointerType:'mouse'}));
 if(snapshot()!==before)throw Error('failed to reset')
 }
 window.requestAnimationFrame=raf;console.log('CHECK three lights, turns and resets')'''
cases["harbourLap"]=cases["weekend"]
for label in sys.argv[1:] or cases:
 compact=label in ('harbour','crew','chooseCustom','chooseTurnLite','chooseLite','finaltable','switch','radio','pits','solo','startlights','setupscreen')
 src=Path('../Jurtu-GT3'+('-Chromebook' if compact else '')+'.html').read_text()
 hook=("" if label.startswith('choose') else "document.querySelector('[data-car=gt3]').click();")+"""$('engineer').value='text';function run(){startEvent();phase='drive';started=true;field&&(field.time=1.5)};"""+cases[label]+"""
 function snap(){if(show.podium)show.stage(.016);else if(phase==='results')finishView(0);else if(phase==='replay')weekend.film.draw(.006,weekend.fx);else displayGame(.016);requestAnimationFrame(snap)}requestAnimationFrame(snap);"""
 src=src.replace('setupLobby();last=performance.now();requestAnimationFrame(frame)','setupLobby();'+hook)
 with tempfile.TemporaryDirectory() as d:
  f=Path(d)/'check.html';f.write_text(src)
  r=subprocess.run(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','--headless','--mute-audio','--autoplay-policy='+('no-user-gesture-required' if label=='chooseAudio' else 'document-user-activation-required'),'--enable-logging=stderr','--use-angle=metal','--enable-gpu','--no-first-run','--no-default-browser-check','--user-data-dir='+d+'/profile','--window-size=1366,768','--screenshot='+label+'.png','--virtual-time-budget=1400',f.as_uri()+('#harbour' if label.startswith('harbour') else '')],capture_output=True,timeout=95)
  print(label,flush=True)
  for line in r.stderr.decode(errors='replace').splitlines():
   if any(q in line for q in ['CHECK ','Uncaught','bytes written','ERROR: 0:','Shader Error']):print(line[:230],flush=True)
