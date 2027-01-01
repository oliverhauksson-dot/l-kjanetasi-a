// Records the race 15 times a second, plays it back and keeps the ghost of the best lap alone on the track.
// Playback never moves the race on and never writes a time.
// A saved ghost is five places a second, as whole numbers: centimetres and thousandths of a radian, each the step from the place before.
// That is about 15 KB for a lap. All games on jurtu.com share the same saved space, so a lap of more than ten minutes isn't kept.
const ghostKey=()=>'jurtuGT3SoloPose'+modelSuffix();
function packGhost(poses){
 const p=[],last=[0,0,0];
 for(let i=0;i<poses.length;i+=3)[poses[i][1]*100,poses[i][3]*100,poses[i][4]*1000].forEach((v,k)=>{v=Math.round(v);p.push(v-last[k]);last[k]=v});
 return {from:poses[0][0],p}
}
function unpackGhost(saved){
 if(!Array.isArray(saved?.p)||saved.p.length<6||!saved.p.every(Number.isFinite))return null;
 const poses=[],here=near;let x=0,z=0,h=0;near=0;
 for(let i=0;i+2<saved.p.length;i+=3){
  x+=saved.p[i];z+=saved.p[i+1];h+=saved.p[i+2];
  // The height and the slope are those of the road.
  near=locate(x/100,-z/100,25).n;const s=surface(x/100,-z/100);
  poses.push([saved.from+i/15,x/100,s.height,z/100,h/1000,s.grade,s.bank])
 }
 near=here;return poses
}
function makeRecorder(){
 // Ten minutes of one lap for the ghost. For the replay the last hour, or 20 minutes on a small computer.
 const ghostLimit=9000,replayLimit=compactBuild?18000:54000;
 let frames=[],ghost=null,bestPose=null,current=[],mark=-1,playhead=0,previous=null,playing=false;
 const panel=$('cinema'),seek=$('seek');
 function makeGhost(){
  if(ghost?.name===activeBody)return;
  if(ghost){scene.remove(ghost);ghost.children[0]?.material.dispose()}
  ghost=new T.Group();ghost.name=activeBody;
  const mat=new T.MeshBasicMaterial({color:0x9dceff,transparent:true,opacity:.20,depthWrite:false});
  for(const source of carMeshes[activeBody]){
   if(source.parent===groups.steer||source.parent===groups.Brake||source.parent===groups.Throttle)continue;
   let mesh=new T.Mesh(source.geometry,mat);
   const axle=axles.find(o=>o===source.parent||o===source.parent.parent);
   if(axle)mesh.position.set(axle.position.x,.35,axle.position.z);
   ghost.add(mesh)
  }
  scene.add(ghost)
 }
 function reset(){
  frames=[];current=[];mark=-1;previous=null;playing=false;panel.hidden=true;
  document.body.classList.remove('replay');if(ghost)ghost.visible=false;
  bestPose=null;
  if(phase!=='lobby'&&!field&&!lesson?.on&&$('useGhost').value==='yes'){
   try{bestPose=unpackGhost(JSON.parse(localStorage.getItem(ghostKey())))}catch{}
   if(bestPose)makeGhost()
  }
 }
 function record(state){
  if(state.t-mark<1/15-.0001)return;
  mark=state.t;
  let p=surface(car.x,car.y),pose=[clock,car.x,p.height,-car.y,car.h,p.grade,p.bank];
  if(!field&&current.length<ghostLimit)current.push(pose);
  const bots=field?field.bots.map(b=>[b.s,b.b,b.swerve,b.v,b.spin,b.roll,b.pitch,b.steer,b.finish,b.braking]):[];
  frames.push({t:state.t,pose,near,pitch:car.pitch,roll:car.roll,z:car.z,spin:car.wheels[0].spin,steer:car.steer,bots,rain:state.rain,sun:state.sun,damage:state.damage,rubber:state.rubber});
  if(frames.length>replayLimit)frames.splice(0,900)
 }
 function finishLap(isPB){
  if(!field&&isPB){
   // Of a lap that took too long there is no ghost: the old one would be of another lap than the time it stands next to.
   const whole=current.length>5&&current.length<ghostLimit;
   try{if(whole)localStorage.setItem(ghostKey(),JSON.stringify(packGhost(current)));else localStorage.removeItem(ghostKey())}catch{}
   bestPose=whole&&$('useGhost').value==='yes'?current:null;
   if(bestPose)makeGhost()
  }
  current=[]
 }
 function locatePose(list,t,get){
  let a=0,b=list.length-1;
  while(b-a>1){let m=(a+b)>>1;if(get(list[m])<=t)a=m;else b=m}
  return [list[a],list[b],clamp((t-get(list[a]))/Math.max(.0001,get(list[b])-get(list[a])),0,1)]
 }
 function position(o,a,b,t){
  const q=i=>a[i]+(b[i]-a[i])*t;
  o.position.set(q(1),q(2),q(3));
  o.rotation.set(Math.atan(q(5)),-q(4),-Math.atan(q(6)),'YXZ')
 }
 function drawGhost(){
  if(!ghost)return;
  ghost.visible=!!(!field&&phase==='drive'&&started&&bestPose&&clock<bestPose.at(-1)[0]);
  if(!ghost.visible)return;
  position(ghost,...locatePose(bestPose,clock,x=>x[0]));
  let d=ghost.position.distanceTo(vehicle.position);ghost.visible=d>2&&d<300
 }
 function hideGhost(){if(ghost)ghost.visible=false}
 function enter(){
  if(frames.length<2||previous)return;
  previous={phase,paused,near,mode,raceTime:field?.time,bots:field?.bots.map(o=>({...o}))};
  vehicle.visible=true;phase='replay';playing=true;paused=false;keys.clear();if(audio)audio.suspend();
  document.body.classList.add('replay');document.body.classList.remove('helmet');$('results').hidden=true;panel.hidden=false;
  if(ghost)ghost.visible=false;
  seek.min=frames[0].t;seek.max=frames.at(-1).t;playhead=Math.max(+seek.min,+seek.max-15);
  $('playback').textContent='Pause'
 }
 function exit(){
  if(!previous)return;
  ({phase,paused,near,mode}=previous);
  if(field){field.time=previous.raceTime;field.bots.forEach((o,i)=>Object.assign(o,previous.bots[i]))}
  previous=null;panel.hidden=true;document.body.classList.remove('replay');
  $('results').hidden=phase!=='results';keys.clear();needsFrame=true;last=performance.now();
  if(audio&&!paused&&(phase==='drive'||phase==='results'))audio.resume()
 }
 function draw(elapsed,fx){
  if(playing)playhead=Math.min(+seek.max,playhead+elapsed*Number($('rate').value));
  if(playhead>=+seek.max){playing=false;$('playback').textContent='Play'}
  seek.value=playhead;$('stamp').textContent=time(playhead);
  const [a,b,t]=locatePose(frames,playhead,x=>x.t);
  if(field)field.time=a.t;
  near=a.near;position(vehicle,a.pose,b.pose,t);
  let lerp=k=>a[k]+(b[k]-a[k])*t;
  shell.position.y=-lerp('z');shell.rotation.set(lerp('pitch'),0,lerp('roll'));
  groups.steer.rotation.z=-lerp('steer')*10;
  axles.forEach((o,i)=>{o.rotation.y=i<2?-lerp('steer'):0;o.children[0].rotation.x=-lerp('spin')});
  if(field)field.bots.forEach((bot,i)=>{
   let A=a.bots[i],B=b.bots[i];
   ['s','b','swerve','v','spin','roll','pitch','steer'].forEach((k,j)=>bot[k]=A[j]+(B[j]-A[j])*t);
   bot.finish=A[8];bot.braking=A[9]
  });
  showBots(vehicle.position.x,-vehicle.position.z);glass.opacity=.67;
  const target=vehicle.position.clone();target.y+=.65;const h=a.pose[4];
  cam.up.set(0,1,0);cam.clearViewOffset();
  if($('angle').selectedIndex===0){
   let section=Math.floor((near+20)/40)*40,side=(section/40)%2?1:-1;
   cam.position.set(...point(section,side*12.6,2.34));cam.fov=clamp(760/cam.position.distanceTo(target),17,57)
  }else{
   let aerial=$('angle').selectedIndex===2;
   cam.position.copy(target).add(V(aerial?13:-Math.sin(h)*7,aerial?18:1.8,aerial?8:Math.cos(h)*7));cam.fov=55
  }
  cam.lookAt(target);cam.updateProjectionMatrix();sky.position.copy(target);
  sun.target.position.copy(target);sun.position.copy(target).add(V(63,88,-85));
  forest3D.update(target.x,target.z,uhd,h,true,qualityKey==='lite');nearbyGrass();fx.environment(a);fx.particles(a,0);fx.pane.visible=false;
  renderer.shadowMap.needsUpdate=true;renderer.render(scene,cam)
 }
 $('watch').onclick=enter;$('returnLive').onclick=exit;
 $('playback').onclick=()=>{if(playhead>=+seek.max)playhead=+seek.min;playing=!playing;$('playback').textContent=playing?'Pause':'Play'};
 seek.oninput=()=>{playhead=+seek.value;playing=false;$('playback').textContent='Play'};
 return {record,hideGhost,drawGhost,finishLap,enter,exit,draw,reset}
}
