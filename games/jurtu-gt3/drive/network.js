function privateRooms(){
 let gridReady=false,pending=false,room=null,offset=0,timer=0,joining=false,epoch=0,started=false,lastGood=0;
 const msg=t=>$('roomInfo').textContent=t;
 function config(){return {name:$('alias').value,model:activeBody,color:parseInt($('custom').value.slice(1),16),laps:+$('laps').value,weather:$('weather').value,light:$('sunlight').value}}
 const lights=()=>!room.start?3.5:Math.max(0,(room.start-Date.now()-offset)*.001);
 function race(){
  if(!room?.staging)return null;
  const drivers=room.drivers.map(o=>({...o,spin:0,steer:0,roll:0,pitch:0,swerve:0,accel:0,skill:'Online'}));
  const me=drivers.find(o=>o.uid===room.uid),bots=drivers.filter(o=>o!==me);
  const cars=[...bots,me];cars.forEach((c,i)=>c.id=i);
  return {online:true,bots,cars,player:me,laps:room.laps,length:room.laps*lengthM,time:0,order:Field.prototype.order,
   advance(s,b,v){
    this.time=Math.max(0,(Date.now()+offset-room.start)*.001);
    Object.assign(me,{s,b,v});
    for(const o of cars){
     const target=room.drivers.find(d=>d.uid===o.uid);
     if(!target)continue;
     o.penalty=o===me?Math.max(o.penalty,target.penalty):target.penalty;
     o.finish=target.finish;o.dnf=target.dnf;
     if(o===me)continue;
     const lag=clamp((Date.now()+offset-room.now)*.001,0,.22);
     o.s+=dt*(target.v+14*(target.s+target.v*lag-o.s));
     if(o.finish)o.s=target.s;
     o.swerve=clamp((target.b-o.b)*14,-7,7);o.b+=o.swerve*dt;
     o.v=target.v;o.spin+=o.v*dt/.35;o.steer=o.swerve/Math.max(5,o.v);o.braking=target.braking
    }
   }}
 }
 function leave(){
  epoch++;clearTimeout(timer);
  if(room)fetch('/room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'leave',code:room.code,token:room.token}),keepalive:true}).catch(()=>{});
  room=null;gridReady=pending=joining=started=false;
  $('quitRoom').hidden=true;$('start').disabled=!ready;
  $('session').disabled=false;msg('')
 }
 async function send(action){
  if(joining){if(action==='start')pending=true;return}
  clearTimeout(timer);joining=true;
  const version=epoch,begin=Date.now();
  try{
   const data={action,ready:gridReady,token:room?.token,code:room?.code||$('code').value.trim().toUpperCase()};
   if(!room)Object.assign(data,config());
   if(field?.online&&started)Object.assign(data,{s:field.player.s,b:field.player.b,v:field.player.v,braking:car.brake>.1,penalty:field.player.penalty});
   const res=await fetch('/room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(4000)});
   const next=await res.json();if(version!==epoch)return;
   if(next.error)throw Error(next.error);
   lastGood=Date.now();offset=next.now-(begin+lastGood)/2;
   room=next;$('quitRoom').hidden=false;$('session').disabled=true;
   const host=room.uid===room.drivers[0].uid;
   msg(room.code+'  ·  '+room.drivers.length+'/8  ·  '+room.drivers.map(o=>o.name).join(', '));
   $('start').disabled=!host||room.drivers.length<2;
   $('start').textContent=host?'START PRIVATE RACE':'WAITING FOR HOST';
   if(room.staging&&!started){
    started=true;$('start').disabled=false;
    const me=room.drivers.find(o=>o.uid===room.uid);
    $('modelChoice').value=me.model;$('custom').value='#'+me.color.toString(16).padStart(6,'0');
    $('laps').value=room.laps;$('weather').value=room.weather;$('sunlight').value=room.light;
    tune();startEvent();requestAnimationFrame(()=>requestAnimationFrame(()=>{if(version===epoch)gridReady=true}))
   }
  }catch(e){
   if(version!==epoch)return;
   if(room&&Date.now()-lastGood>10000){openLobby();msg('Connection lost. Rejoin a room.');return}
   msg(e.message)
  }finally{
   if(version===epoch){joining=false;if(pending&&room&&!room.start){pending=false;timer=setTimeout(()=>send('start'),0)}else if(room)timer=setTimeout(()=>send('sync'),started?50:430)}
  }
 }
 function enter(){
  if(location.protocol==='file:'){msg('Open Host Jurtu GT3.command on the Mac, then play from the browser window it opens.');return}
  sound();send(room?'start':$('code').value.trim()?'join':'host')
 }
 $('quitRoom').onclick=()=>{leave();tune()};
 addEventListener('pagehide',leave);
 return {enter,race,leave,lights}
}
