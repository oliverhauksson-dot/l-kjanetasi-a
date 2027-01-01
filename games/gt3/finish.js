// The official times freeze at the line. Cars coast out of camera range.
let nextBoard=0,finishAccumulator=0,finishIdle=false;
function complete(){
 details.stow();show.reset();document.body.classList.remove('helmet');phase='results';weekend.finish();weekend.film.hideGhost();keys.clear();
 field.yellow=false;field.safety=null; // Nobody waves a flag anymore: the others race on to the line.
 paused=false;guide.mesh.visible=false;
 document.body.classList.add('classified');$('results').hidden=false;
 $('rank').textContent='P'+(field.order().indexOf(field.player)+1);
 $('total').textContent=time(field.player.finish);
 // The best lap of this race. The star says it is also the best one ever.
 const quick=Math.min(...weekend.director.laps.map(l=>l.time));
 $('fastest').textContent=quick<1e9?time(quick)+(quick<=best+.0005?' ★':''):'—';
 $('order').replaceChildren();finishAccumulator=0;nextBoard=0;finishIdle=false;
 raceReport();$('classification').click();updateClassification()
}
function updateClassification(){
 const order=field.order(),done=order.filter(o=>o.finish).length;
 const count=order.length;
 $('rank').textContent='P'+(order.indexOf(field.player)+1);
 $('total').textContent=time(field.player.finish+(field.player.penalty||0));
 $('celebrate').disabled=done<count;
 $('finishCount').textContent=done===count?(field.resultText||'FINAL RESULTS'):'LIVE   /   '+done+' OF '+count+' FINISHED';
 $('finishCount').classList.toggle('live',done<count);
 order.forEach((o,i)=>{
  let row=$('order').children[i];
  if(!row){
   row=document.createElement('li');
   row.innerHTML='<strong></strong><i></i><div><span></span><small></small></div><em></em><time></time>';
   $('order').append(row)
  }
  const [pos,colour,name,gain,mark]=row.children;
  const delta=o.slot-i;
  row.classList.toggle('mine',o===field.player);
  pos.textContent=i+1;colour.style.background=o===field.player?$('custom').value:'#'+o.color.toString(16).padStart(6,'0');
  name.firstChild.textContent=o.name;name.lastChild.textContent=modelNames[o.model];
  gain.textContent=delta>0?'▲ '+delta:delta<0?'▼ '+(-delta):'–';
  gain.className=delta>0?'up':delta<0?'down':'';
  mark.textContent=o.dnf?'DNF':o.finish?time(o.finish+(o.penalty||0)):Math.ceil(field.length-o.s).toLocaleString('en-US')+' m';
  if(o.finish&&row.dataset.done!=='yes'&&nextBoard)row.animate([{background:'#c6fc6266'},{background:'transparent'}],650);
  row.dataset.done=o.finish?'yes':'no'
 });
 if(done===count)logbook.settle();
 nextBoard=field.time+.1
}
function finishView(elapsed){
 const self=field.player;
 finishAccumulator+=elapsed;
 while(finishAccumulator>=dt){
  field.advance(self.s,self.b,self.v);
  finishAccumulator-=dt
 }
 if(field.time>=nextBoard&&!finishIdle)updateClassification();
 finishIdle=field.cars.every(o=>o.dnf||o.finish&&field.time-o.finish>Math.max(.5,165/Math.max(12,o.v)));
 const p=place(13,-10.8),target=place(0,0);
 near=0;glass.opacity=.67;
 cam.position.set(p.x,p.z+3.7,-p.y);
 cam.up.set(0,1,0);cam.lookAt(target.x,target.z+1.88,-target.y);
 cam.fov=Math.max(35,52/cam.aspect);
 cam.setViewOffset(innerWidth,innerHeight,-innerWidth*.16,0,innerWidth,innerHeight);
 cam.updateProjectionMatrix();
 sky.position.copy(cam.position);sun.target.position.set(target.x,target.z,-target.y);
 sun.position.copy(sun.target.position).add(V(63,88,-85));
 forest3D.update(p.x,-p.y,uhd,Math.atan2(target.x-p.x,target.y-p.y),true,qualityKey==='lite');
 nearbyGrass();
 const travel=(field.time-self.finish)*Math.max(12,self.v);
 // Out of sight it waits far below the ground. (With its lamp gone all shaders would have to be made new.)
 if(travel>=145)vehicle.position.y=-1000;else{
  const pose=place(self.s+travel,self.b);
  vehicle.position.set(pose.x,pose.z,-pose.y);vehicle.rotation.set(Math.atan(pose.grade),-pose.h,-Math.atan(pose.bank),'YXZ');
  shell.rotation.set(0,0,0);shell.position.y=0;
  axles.forEach((o,i)=>{o.rotation.y=0;o.children[0].rotation.x=-car.wheels[i].spin-travel/.35})
 }
 showBots(p.x,p.y);
 if(motor){
  const ear={x:p.x,y:p.y,z:cam.position.y,h:Math.atan2(target.x-p.x,target.y-p.y),u:0,v:0};
  let sources=[];
  for(const o of field.cars){
   const d=o.finish?Math.max(12,o.v)*(field.time-o.finish):0;
   if(o.dnf||d>160)continue;
   const source=rivalSound(ear,{swerve:0,accel:0,...o,finish:0},place(o.s+d,o.b),false);
   if(source)sources.push(source)
  }
  motor.update(car,0,0,false,muted,sources,true)
 }
 renderer.shadowMap.needsUpdate=true;renderer.render(scene,cam);
 needsFrame=false
}
