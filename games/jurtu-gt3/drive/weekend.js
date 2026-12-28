function raceWeekend(){
 let spotter,director;
 const fx=raceEffects(),film=makeRecorder();
 let state={},radioUntil=0,advised=false,service=0,callCooldown=0,grime=0,lastSector=0;
 let clean=true;
 const defaults=()=>({t:0,rain:0,sun:city?0:1,rubber:0,damage:0,dirt:0,wiper:false,collision:0,queued:false,compound:'Medium'});
 function radio(message,force=false){
  if($('engineer').value==='off')return true;
  if(!force&&state.t<radioUntil+1)return false;
  radioUntil=state.t+clamp(message.length*.089,2.4,5.5);$('radio').textContent='RADIO   /   '+message;
  return true
 }
 function finish(){
  $('telemetry').hidden=$('bulbs').hidden=$('windscreen').hidden=true;$('radio').textContent='';
  $('raceAlert').textContent='';
 }
 function close(){
  finish();film.hideGhost();state=defaults();fx.clear();fx.environment(state);
 }
 function start(){
  close();director=null;spotter=raceSpotter(radio);radioUntil=service=callCooldown=grime=lastSector=0;advised=false;clean=true;
  state.compound=$('compound').value;
  const event=championship.options();
  state.weather=event.weather;state.light=event.light;
  Object.assign(state,climate(state.weather,state.light,0));state.wiper=state.rain>.1;
  car.spec=models[$("modelChoice").value];

  tuneVehicle(car,{compound:state.compound,wing:+$('wing').value,spring:+$('spring').value,bias:+$('bias').value/100,abs:+$('absLevel').value,tc:+$('tcLevel').value});
  director=new Steward(car,+$('fuel').value,radio);
  const key=(field?'race':'solo')+modelSuffix();
  let saved=null;try{saved=JSON.parse(localStorage.getItem('jgt3Records.'+key))}catch{}
  timer=new Timing(N,0,saved);best=timer.best;
  film.reset()
 }
 function impact(force){
  if(force<1.9||state.t<callCooldown)return;
  callCooldown=state.t+.34;state.collision=.17;
  car.damage=clamp(car.damage+force*.015,0,1);state.damage=car.damage;clean=false;
  director.crash(car,state,force);details.hit(force);
  if(car.damage>.28)radio('Damage sustained. Box for repairs.',true)
 }
 function step(inp,b){
  state.t+=dt;state.collision=Math.max(0,state.collision-dt);
  let weather=climate(state.weather,state.light,state.t);
  if(weather.rain>.15&&state.rain<=.15){state.wiper=true;radio('Rain starting. Watch your grip.',true)}
  Object.assign(state,weather);
  // Water remains after showers. Tyres evacuate it faster on the racing line.
  car.wet+=(state.rain-car.wet)*dt*(state.rain>car.wet?.26:.028);
  state.water=car.wet;
  state.drying=clamp((state.drying||0)+dt*((field?.011:.003)*(1-state.rain)-state.rain*.017),0,.79);
  car.surfaceWater=car.wet*(1-state.drying*Math.exp(-((b-guide.offset[near])**2)*.28));
  if(state.t<dt*2)state.water=car.wet=state.rain;
  state.rubber=clamp(state.rubber+dt*(.00063*(field?8:1)-.019*state.rain),0,1);
  car.rubber=state.rubber;
  if(field){field.wet=car.wet*(1-state.drying*.7);car.draft=draftAt(field.player,field.cars)}
  if(car.dirt)clean=false;
  state.dirt=clamp(state.dirt+dt*((car.dirt?.22:.00082)*Math.min(1,Math.abs(car.u)/14)-(state.wiper?.085:0)),0,1);
  const lane=inServiceLane(near,b);
  inp=director.step(car,state,inp,b,lane);
  if(lane&&state.queued){
   if(car.u>16.5)inp={...inp,gas:0,brake:.66};
   if(near>=N-93&&near<=N-38&&Math.abs(car.u)<1.5&&!service){state.duration=service=4+car.damage*8+Math.max(0,director.tank-car.fuel)*.21;radio('Box confirmed. Hold position.',true)}
  }
  if(service>0){
   service-=dt;car.u=car.v=car.r=car.gas=0;inp={turn:0,gas:0,brake:1};
   if(service<=0){
    service=0;fitTires(car,state.compound);state.queued=false;state.damage=car.damage=state.dirt=0;advised=false;
    director.service(car);details.restore();
    radio('Service complete. Go, go, go!',true)
   }
  }
  state.service=service;
  if(state.wiper&&state.rain<.06&&state.dirt===0)state.wiper=false;
  if(car.wheels.some(w=>w.wear>.76)&&!advised){radio('Tires are worn. Plan a stop.',true);advised=true}
  if(!service&&Math.floor(state.t*10)!==Math.floor((state.t-dt)*10))spotter(state,b);
  return inp
 }
 function after(){
  film.record(state);
  if(timer.splits.length>lastSector){lastSector=timer.splits.length;const d=timer.banner?.diff;radio('Sector '+lastSector+'. '+(Math.abs(d)>.09?Math.abs(d).toFixed(1)+' seconds '+(d<0?'quicker. Nice work.':'slower.'):timer.splits.at(-1).toFixed(1)+' seconds.'))}
 }
 function lapDone(){
  championship.sample(lengthM,clean);
  const result=timer.last;director.lap(result);
  const pb=timer.best===result.time;
  try{localStorage.setItem('jgt3Records.'+(field?'race':'solo')+modelSuffix(),JSON.stringify({trace:timer.record,pb:timer.pb}))}catch{}
  film.finishLap(pb);
  // Standalone only. No network calls, site keys or automatic submissions.
  if(!field&&clean&&!city){
   const detail={hundredths:Math.round(result.time*100),lowerWins:true,weather:state.weather};
   try{localStorage.setItem('jgt3LastCleanLap',JSON.stringify(detail))}catch{}
   window.dispatchEvent(new CustomEvent('jurtugt3:cleanlap',{detail}))
  }
  lastSector=0;clean=true;
  radio(pb?'New personal best.':'Lap complete.',true)
 }
 function key(code){
  if(code==='KeyV'){if(phase==='replay')film.exit();else if(phase==='results'||phase==='drive')film.enter();return}
  if(phase!=='drive'&&phase!=='lights')return;
  if(code==='KeyB'&&!service){state.queued=!state.queued;radio(state.queued?'Box this lap. Pit entry on the right.':'Stay out.',true)}
  if(code==='KeyT'&&!service){
   let names=Object.keys(tires);state.compound=names[(names.indexOf(state.compound)+1)%names.length];state.queued=true;
   radio(state.compound+' tires at the stop.',true)
  }
  if(code==='KeyH'){state.wiper=!state.wiper;if(state.wiper)state.dirt=Math.max(state.dirt,.07)}
 }
 function draw(elapsed){
  const live=phase==='drive'||phase==='lights';
  if(!live){$('telemetry').hidden=$('bulbs').hidden=true;return}
  fx.environment(state);fx.particles(state,paused?0:elapsed);fx.screenWeather(state);film.drawGhost();
  let green=!!field&&phase==='drive'&&field.time<.85;
  $('bulbs').hidden=phase!=='lights'&&!green;
  if(!$('bulbs').hidden){
   $('bulbs').classList.toggle('green',green);
   [...$('bulbs').children].forEach((o,i)=>o.classList.toggle('lit',i<Math.floor((3.1-lights)*2)));
   if(!paused)$('status').textContent=field?.online&&lights>3?'WAITING FOR GRID':''
  }
  if(state.t>radioUntil)$('radio').textContent='';
  $('telemetry').hidden=!started||paused;
  if(started&&!paused){
   const d=director;
   $('raceAlert').textContent=[d.caution>state.t?(d.safety>state.t?'SAFETY CAR · 86 KM/H':'YELLOW · 133 KM/H')+' · NO PASSING':'',d.flash>state.t?d.notice:d.penalty?'+'+d.penalty+' s':'',d.fault].filter(Boolean).join('   /   ');
   let wear=Math.max(...car.wheels.map(w=>w.wear)),temp=car.wheels.reduce((a,w)=>a+w.temp,0)/4;
   let pit=state.queued?' • PIT '+state.compound.toUpperCase()+'  /  '+(service?service.toFixed(1)+' s':near>=N-93&&near<=N-38?'STOP RIGHT':Math.round((N-93-near+N)%N*interval)+' m TO BOX'):'';
   $('telemetry').textContent=car.fuel.toFixed(1)+' L  ·  '+Math.round(car.heat)+'°C ENGINE  ·  '+Math.round(car.brakeTemp)+'°C BRAKES  ·  '+car.compound.toUpperCase()+'  '+Math.round(temp)+'°C  ·  '+Math.round(100-100*wear)+'% LEFT  ·  DAMAGE '+Math.round(car.damage*100)+'%'+(car.draft>.08?'  ·  SLIPSTREAM':'')+pit;
  }
  if($('motion').value==='1'&&!paused&&started){
   const f=clamp((Math.abs(car.u)-20)/55,0,1)**2;
   cam.rotateZ(.0016*f*Math.sin(state.t*41));cam.rotateX((.0019*f+.004*state.collision)*Math.sin(state.t*53))
  }
 }
 return {get director(){return director},get state(){return state},start,close,step,impact,after,lapDone,key,draw,finish,film,fx}
}
