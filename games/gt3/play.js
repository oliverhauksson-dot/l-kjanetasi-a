const keys=new Set(),map=$('map').getContext('2d');
let car,clock=0,lap=1,progress=0,started=false,paused=false,mode=0,best=0,muted=false,camH=0,lookH=0,stuck=0,audio;
let timer=new Timing(N);
function reset(){
 $('fps').textContent='';
 timer.reset();
 near=0;let p=track[0];car=new Vehicle(p.x,p.y,p.h);camH=p.h;started=false;paused=false;clock=progress=0;lap=1
}
reset();
function sound(){
 if(audio){audio.resume();return}
 if(!window.AudioContext)return;
 audio=new AudioContext();motor=new MotorAudio(audio)
}
const weekend=raceWeekend(),details=vehicleDetails(),show=presentation(),heatHaze=makeHeatHaze();
let updateDashboard=()=>{};later(()=>updateDashboard=makeDash());
function switchPause(){needsFrame=true;paused=!paused;if(paused){if(audio)audio.suspend()}else{sound();last=performance.now();acc=0}}
onkeydown=e=>{
 if(!ready)return;
 // A driving key that is held counts in every phase, also behind the intro and while paused. It ends when it is let go.
 if(/^(Arrow(Up|Down|Left|Right)|Key[WASD]|Space)$/.test(e.code)&&!/INPUT|SELECT|TEXTAREA/.test(e.target.tagName||''))keys.add(e.code);
 if(show.key(e.code))return;
 // Ctrl+R, Cmd+L and the like belong to the browser.
 if((e.ctrlKey||e.metaKey||e.altKey)&&(phase==='lobby'||!/^(Arrow(Up|Down|Left|Right)|Key[WASD]|Space|Escape)$/.test(e.code)))return;
 if(phase==='lobby'){menu.key(e);return}
 if(phase==='replay'){if(!e.repeat&&['KeyV','Escape'].includes(e.code))weekend.film.exit();return}
 if(['KeyV','KeyB','KeyT','KeyH'].includes(e.code)){if(!e.repeat)weekend.key(e.code);return}
 if(phase==='results'){
  if(e.code==='Escape')openLobby();
  if(e.code==='KeyM'&&!e.repeat){muted=!muted;if(!muted)sound()}
  return
 }
 // Esc pauses too. The way to the menu is in the pause panel, so nobody loses a race by one wrong key.
 if(e.code==='Escape'){if(!e.repeat)switchPause();return}
 if(!/^(Arrow(Up|Down|Left|Right)|Key[WASDRPCMQLN]|Space|Escape)$/.test(e.code))return;
 if(paused&&e.code==='Space'&&e.target.tagName==='BUTTON')return; // It presses the button of the pause panel.
 e.preventDefault();if(e.repeat)return;
 if(!paused)sound();
 if(e.code==='KeyR'){startEvent(true);return}
 if(e.code==='KeyP')switchPause();
 else command(e.code)
};
// What a key or a button of the pause panel changes while racing.
function command(code){
 if(code==='KeyN'){tagsOn=!tagsOn;$('tags').value=+tagsOn}
 if(code==='KeyL')guide.mesh.visible=!guide.mesh.visible;
 if(code==='KeyC')mode=(mode+1)%4;
 if(code==='KeyQ')setQuality(({auto:'balanced',balanced:'lite',lite:'high',high:'auto'})[qualityKey]);
 if(code==='KeyM')muted=!muted;
 if(!['KeyN','KeyC','KeyL','KeyQ','KeyM'].includes(code))return;
 $('line').value=+guide.mesh.visible;$('graphics').value=qualityKey;$('cameraMode').value=mode;$('audioMode').value=+!muted;
 storeSetup();needsFrame=true
}
onkeyup=e=>keys.delete(e.code);
function away(){keys.clear();touch.release();if(phase==='lights'||phase==='drive'&&started)paused=true;if(audio)audio.suspend()}
onblur=away;document.addEventListener('visibilitychange',()=>{if(document.hidden)away()});
onfocus=()=>{if((phase==='results'||show.running)&&audio&&!muted)audio.resume()}; // show.running: the engine in the showroom.
const held=(...codes)=>codes.some(c=>keys.has(c));
function input(){
 let pad=navigator.getGamepads?.()[0],axis=pad?.axes[0]||0,analog=Math.abs(axis)>.10;
 let gas=Math.max(+held('KeyW','ArrowUp'),pad?.buttons[7]?.value||0,touch.gas),brake=Math.max(+held('Space'),pad?.buttons[6]?.value||0);
 let turn=+held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')||touch.turn,reverse=held('KeyS','ArrowDown')||pad?.buttons[1]?.pressed||!!touch.brake;
 if(analog)turn=Math.sign(axis)*Math.pow((Math.abs(axis)-.1)/.9,1.7);
 if(reverse){
  if(car.u>.035||Math.abs(car.v)>.3||gas>0){brake=1;reverse=false}
  gas=brake?0:1
 }
 if(gas&&!reverse&&car.u<-.6){gas=0;brake=1} // Going backwards: first the brakes. Not for a car that only rolls back a little on a hill.
 if(brake)gas=0;
 return {gas,turn,reverse,brake,analog:analog||touch.smooth&&turn===touch.turn}
}
// Brake help: the car slows down for a bend by itself, a little earlier than the coloured arrows on the road say, and even more when the
// player already steers all the way. So somebody who only steers gets round.
let helpBrake=false;
function assist(inp){
 const most=guide.speed[wrap(near+2+Math.floor(car.u*.06))];
 if(!helpBrake||inp.reverse||car.u<8||most>=84||Math.cos(track[near].h-car.h)<.5)return inp;
 const over=car.u-most*(.9+.1*clamp((most-60)/24,0,1))*(1-.13*(car.wet||0))+8*clamp((Math.abs(car.ask)-.7)/.3,0,1);
 return over<-.5?inp:{...inp,gas:Math.min(inp.gas,clamp(.5-over,0,1)),brake:Math.max(inp.brake,clamp((over-.5)/2.5,0,1))}
}
function tick(inp){
 if(phase==='lights'){
  lights-=dt;if(lights<=0){phase='drive';started=true}
  return
 }
 if(phase!=='drive')return;
 if(!started&&inp.gas)started=true;
 if(!started)return;
 inp=assist(inp);if(typeof weekend!=='undefined')inp=weekend.step(inp,locate(car.x,car.y).b);
 clock+=dt;car.step(inp,ground,surface(car.x,car.y));
 hitWall(inp);hitThings();
 let {n,b}=locate(car.x,car.y);
 let delta=(n-near+N*1.5)%N-N/2;progress+=delta;near=n;
 let p=track[near],offset=((car.y-p.y)*p.dx-(car.x-p.x)*p.dy)/interval;
 if(field){
  let distance=((lap-1)*N+progress+offset)*interval;
  field.advance(distance,b,car.u);
  for(const bot of field.bots)if(!bot.finish&&Math.abs(separation(distance,bot.s))<7&&Math.abs(b-bot.b)<7)hitRival(bot)
 }
 if(typeof weekend!=='undefined')weekend.after();
 // A timing gate is crossed at its centre, not the nearest sample's leading edge.
 let exact=progress+offset,stationIndex=Math.floor(exact);
 if(timer.advance(stationIndex,clock,exact-stationIndex)){
  lap++;progress-=N;best=timer.best;
  if(typeof weekend!=='undefined')weekend.lapDone();
  clock=0
 }
 if(field&&field.player.finish)complete()
}
// Crashes. A car is a box, turned the way it really stands. Where it touches something it gets a push there: the speed into the thing
// is gone, most of the speed along it stays, and a push beside its middle turns it.
const boxLong=2.34,boxWide=.99,crashTurn=4200;
// px, py: from the middle of the car to the place of the push. nx, ny: the way out. other: speed and weight of the other car.
function push(px,py,nx,ny,bounce,rub,other){
 const S=Math.sin(car.h),C=Math.cos(car.h),m=car.runningMass||1280,light=1/m+(other?1/other.mass:0);
 const vx=S*car.u+C*car.v+car.r*py-(other?.x||0),vy=C*car.u-S*car.v-car.r*px-(other?.y||0);
 const into=-(vx*nx+vy*ny);if(into<=0)return null;
 const arm=py*nx-px*ny,side=-(py*ny+px*nx),hit=(1+bounce)*into/(light+arm*arm/crashTurn);
 const drag=clamp((vx*ny-vy*nx)/(light+side*side/crashTurn),-rub*hit,rub*hit);
 const jx=nx*hit-ny*drag,jy=ny*hit+nx*drag;
 car.u+=(S*jx+C*jy)/m;car.v+=(C*jx-S*jy)/m;car.r=clamp(car.r+(py*jx-px*jy)/crashTurn,-1.7,1.7);
 return {into,jx,jy}
}
function hitWall(inp){
 const {n,b}=locate(car.x,car.y);if(Math.abs(b)<12.3)return;
 const p=track[n],j=Math.sign(b),S=Math.sin(car.h),C=Math.cos(car.h);
 let deep=0,force=0;
 for(const f of [boxLong,-boxLong])for(const r of [boxWide,-boxWide]){
  const px=f*S+r*C,py=f*C-r*S,out=j*(b+px*p.dx+py*p.dy)-14.94;
  if(out<=0)continue;
  deep=Math.max(deep,out);force=Math.max(force,push(px,py,-j*p.dx,-j*p.dy,.12,.2)?.into||0)
 }
 if(!deep)return;
 car.x-=j*p.dx*deep;car.y-=j*p.dy*deep;
 if(force>1.2){car.u*=1-Math.min(.3,.0075*force);if(typeof weekend!=='undefined')weekend.impact(force)}
 // Nose against the wall and the gas down: the car turns along the wall by itself, so nobody is stuck there.
 const off=Math.atan2(Math.sin(car.h-p.h),Math.cos(car.h-p.h));
 if(inp?.gas>.2&&Math.abs(car.u)<4&&off*j>.12)car.r=-j*.9
}
// "Back on the road" in the pause panel, for a car that left it, stands across it or can't get on. It stands still there, so it is no short cut.
function lostRoad(){
 if(phase!=='drive'||!started||lesson?.on||weekend.state.service>0)return false;
 const {n,b}=locate(car.x,car.y);return !inServiceLane(n,b)&&(Math.abs(b)>7.4||Math.cos(track[n].h-car.h)<.6||Math.abs(car.u)<2)
}
function backOnRoad(){
 const p=track[near],free=b=>!field?.bots.some(o=>!o.finish&&Math.abs(separation(o.s,field.player.s))<14&&Math.abs(o.b-b)<2.6);
 const b=[clamp(guide.offset[near],-4,4),-4,4,0].find(free)||0;
 Object.assign(car,{x:p.x+p.dx*b,y:p.y+p.dy*b,h:p.h,u:0,v:0,r:0,steer:0,ask:0,gas:0,brake:0});camH=lookH=p.h;stuck=0;needsFrame=true
}
// Poles stand, boards fall.
function hitThings(){
 if(typeof poles==='undefined'||Math.abs(car.u)<.5)return;
 const {n,b}=locate(car.x,car.y);if(Math.abs(b)<7)return;
 const S=Math.sin(car.h),C=Math.cos(car.h),away=k=>Math.abs((k-n+N*1.5)%N-N/2);
 for(const [k,side] of poles){
  if(away(k)>2||side*b<0)continue;
  const p=track[k],x=p.x+side*p.dx-car.x,y=p.y+side*p.dy-car.y,f=x*S+y*C,r=x*C-y*S,deep=boxWide+.3-Math.abs(r);
  if(Math.abs(f)>boxLong+.3||deep<=0)continue;
  // The car is pushed round the pole, and that costs a lot of speed.
  const step=Math.min(deep,.14)*(r>0?-1:1);car.x+=C*step;car.y-=S*step;
  if(typeof weekend!=='undefined')weekend.impact(Math.min(16,Math.abs(car.u)*.35));
  car.u*=.955
 }
 for(const board of boards)if(!board.was&&away(board.n)<2&&Math.abs(b-board.b)<board.half+.9){
  details.fly(fell(board));car.u*=.985;if(typeof weekend!=='undefined')weekend.state.collision=.17
 }
}
function hitRival(bot){
 const q=place(bot.s,bot.b),S=Math.sin(car.h),C=Math.cos(car.h),dx=car.x-q.x,dy=car.y-q.y;
 const turned=q.h+Math.atan2(bot.swerve,Math.max(13,bot.v))+(bot.yaw||0),s=Math.sin(turned),c=Math.cos(turned);
 // The two boxes touch when they overlap on all four of their axes. The way out is where they overlap least.
 let least=1e9,nx=0,ny=0;
 for(const [x,y] of [[S,C],[C,-S],[s,c],[c,-s]]){
  const reach=boxLong*(Math.abs(S*x+C*y)+Math.abs(s*x+c*y))+boxWide*(Math.abs(C*x-S*y)+Math.abs(c*x-s*y)),d=dx*x+dy*y,over=reach-Math.abs(d);
  if(over<=0)return;
  if(over<least){least=over;nx=d<0?-x:x;ny=d<0?-y:y}
 }
 // They touch at the corners that are inside the other box.
 let px=0,py=0,k=0;
 for(const f of [boxLong,-boxLong])for(const r of [boxWide,-boxWide]){
  let x=f*S+r*C,y=f*C-r*S;const u=dx+x,v=dy+y;
  if(Math.abs(u*s+v*c)<=boxLong+.01&&Math.abs(u*c-v*s)<=boxWide+.01){px+=x;py+=y;k++}
  x=f*s+r*c-dx;y=f*c-r*s-dy;
  if(Math.abs(x*S+y*C)<=boxLong+.01&&Math.abs(x*C-y*S)<=boxWide+.01){px+=x;py+=y;k++}
 }
 if(k){px/=k;py/=k}else{px=-dx/2;py=-dy/2}
 const sin=Math.sin(q.h),cos=Math.cos(q.h),mass=1330;
 const hit=push(px,py,nx,ny,.18,.22,{mass,x:sin*bot.v+cos*bot.swerve,y:cos*bot.v-sin*bot.swerve});
 // Apart again: the rival gives way too, as far as the road goes.
 const give=.4*least,oldB=bot.b;
 bot.b=clamp(bot.b-(nx*cos-ny*sin)*give,-5.55,Math.max(5.55,bot.b));bot.s-=(nx*sin+ny*cos)*give;
 const moved=Math.abs(bot.b-oldB)>1e-4||Math.abs(nx*sin+ny*cos)>.5?.61:1.01;
 car.x+=nx*least*moved;car.y+=ny*least*moved;
 if(!hit)return;
 bot.v=Math.max(0,bot.v-(sin*hit.jx+cos*hit.jy)/mass);
 bot.swerve=clamp(bot.swerve-(cos*hit.jx-sin*hit.jy)/mass,-5,5);bot.sideAccel=0;
 bot.twist=clamp((bot.twist||0)-((py+dy)*hit.jx-(px+dx)*hit.jy)/3200,-1.6,1.6);
 if(typeof weekend!=='undefined')weekend.impact(hit.into*.75)
}
function time(t){return Math.floor(t/60)+':'+(t%60).toFixed(3).padStart(6,'0')}
// The road on the little map and on the height profile never changes, so each is painted once and copied from then on.
const mapSize=city?.19:.094,mapX=x=>(city?62:82)+x*mapSize,mapY=y=>153-y*mapSize,roadMap=canvas(346,300),roadHeights=canvas(348,66),heights=$('profile').getContext('2d');
roadMap.beginPath();for(let i=0;i<N;i+=4)roadMap.lineTo(mapX(track[i].x),mapY(track[i].y));roadMap.closePath();
for(const [wide,colour] of [[14,'#141325'],[6,'white']]){roadMap.lineWidth=wide;roadMap.strokeStyle=colour;roadMap.stroke()}
roadHeights.beginPath();roadHeights.moveTo(0,63);for(let i=0;i<N;i+=12)roadHeights.lineTo(i*346/N,60-track[i].z*.29);roadHeights.lineTo(346,63);roadHeights.closePath();
roadHeights.fillStyle='#151028c9';roadHeights.fill();roadHeights.strokeStyle='#d7bcff';roadHeights.lineWidth=3;roadHeights.stroke();
function drawMap(){
 map.clearRect(0,0,346,300);map.drawImage(roadMap.canvas,0,0);
 const dot=(p,color)=>{map.beginPath();map.arc(mapX(p.x),mapY(p.y),6,0,7);map.fillStyle=color;map.fill()};
 if(field){for(const bot of field.bots)if(!bot.finish)dot(place(bot.s,bot.b),'#'+bot.color.toString(16).padStart(6,'0'))}
 else if($('useGhost').value==='yes'){const index=timer.reference(clock);if(index>=0)dot(track[index],'#c998ff')}
 map.save();map.translate(mapX(car.x),mapY(car.y));map.rotate(car.h);map.beginPath();map.moveTo(0,-17);map.lineTo(12,12);map.lineTo(0,7);map.lineTo(-12,12);map.closePath();map.fillStyle='#c7ff54';map.strokeStyle='#16111d';map.lineWidth=4;map.stroke();map.fill();map.restore()
}
function drawHeights(z){
 heights.clearRect(0,0,348,66);heights.drawImage(roadHeights.canvas,0,0);heights.beginPath();heights.arc(4+near*340/N,60-z*.29,6,0,7);heights.fillStyle='#c7ff54';heights.fill()
}
// Single rear camera. Each mirror shows its own part of the picture. It is painted with the finished colours of the screen, because then
// the same shaders draw both. With others the race stood still for a moment at the first look into the cockpit.
const rearCam=new T.PerspectiveCamera(31,4,.1,700),targetRear=new T.WebGLRenderTarget(1024,256);
targetRear.isXRRenderTarget=true;targetRear.texture.colorSpace=T.SRGBColorSpace;targetRear.texture.internalFormat='RGBA8';
const mirrorGlass=new T.ShaderMaterial({uniforms:{map:{value:targetRear.texture}},vertexShader:'varying vec2 at;void main(){at=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'uniform sampler2D map;varying vec2 at;void main(){gl_FragColor=vec4(texture2D(map,at).rgb,1.);}'});
for(let i of [-1,0,1]){
 let geometry=new T.PlaneGeometry(i?.166:.216,i?.058:.059),uv=geometry.attributes.uv;
 for(let k=0;k<uv.count;k++)uv.setX(k,.5-i*.29+(.5-uv.getX(k))*(i?.43:.64));
 let mirror=new T.Mesh(geometry,mirrorGlass);
 mirror.userData.sideGlass=i!==0;mirror.position.set(i*1.073,i?.897:.99,i?-.457:-.259);shell.add(mirror)
}
function rearView(base,grade){
 let s=Math.sin(car.h),c=Math.cos(car.h);
 rearCam.position.set(car.x-2.47*s,base+1.19-2.47*grade,-car.y+2.47*c);
 rearCam.lookAt(car.x-18*s,base+.02-18*grade,-car.y+18*c);
 // The own car is left out, but not its lamp: with one light less all shaders would have to be made new.
 const hidden=vehicle.children.filter(o=>o.visible&&!o.isLight);for(const o of hidden)o.visible=false;
 renderer.setRenderTarget(targetRear);renderer.render(scene,rearCam);renderer.setRenderTarget(null);
 for(const o of hidden)o.visible=true
}

const updateRaceOverlay=raceOverlay(),bars=$('bars').style;
// The numbers and words round the picture.
function dials(kph,gear,down,order,height,grade){
 const delta=timer.delta,banner=timer.banner,rank=field?order.indexOf(field.player):0,gain=field?field.player.slot-rank:0;
 say('speed',String(kph).padStart(3,'0'));say('gear',gear);say('load',down+' N');say('clock',time(clock));
 say('surface',car.dirt?'GRASS  /  LOW GRIP':car.slip>.15?'SLIDING':'ASPHALT');
 say('best','BEST  '+(best?time(best):'—'));say('lap',field?'LAP '+Math.min(lap,field.laps)+' / '+field.laps:'LAP '+String(lap).padStart(2,'0'));
 say('status',paused?'':stuck>1.2?(document.body.classList.contains('fingers')?'HOLD BRAKE TO GO BACK':'HOLD S TO GO BACK'):Math.cos(track[near].h-car.h)*car.u< -2&&!car.reversing?'WRONG WAY':'');
 $('hint').style.display=!started&&!field&&!paused?'block':'none';
 say('position',field?'P'+(rank+1)+' / '+field.cars.length+(gain?'   '+(gain>0?'▲ ':'▼ ')+Math.abs(gain):''):'TIME TRIAL');
 say('delta',delta===null?'':(delta>0?'+':'')+delta.toFixed(2)+' s');$('delta').style.color=delta>0?'#ff9188':'#c5fa49';
 say('split',banner?banner.label+'   '+time(banner.value)+(banner.diff===null?'':'   '+(banner.diff>0?'+':'')+banner.diff.toFixed(3)):'');
 const section=city?['MARINA','FINANCE','DOCKS'][Math.floor(near/1000)]:near<1800?'VALLEY':near<3600?'MOUNTAIN':'DESCENT';
 say('sector',section+'  /  '+Math.round(height)+' M  /  '+(grade>.005?'+':'')+Math.round(grade*100)+'%')
}
let chores=0;
function displayGame(elapsed){
 const kph=Math.round(Math.abs(car.u)*3.6),gear=car.u<-.1?'R':(!started?'N':1+[76,111,149,186,225].filter(n=>kph>n).length);
 const rpm=clamp(kph/([0,80,116,153,192,231,car.spec?.top||302][gear]||65),.14,1),down=Math.round(.6125*3.48*(car.spec?.aero||1)*Math.max(0,car.u)**2);
 const now=performance.now(),inside=mode===1||mode===3,road=surface(car.x,car.y),base=road.height,dh=car.h-road.h;
 const grade=road.grade*Math.cos(dh)-road.bank*Math.sin(dh),cross=-road.bank*Math.cos(dh)-road.grade*Math.sin(dh);
 // Nose against the barrier and the gas down: say how to get out of there.
 if(phase!=='drive'||Math.abs(car.u)>3)stuck=0;else if(!paused&&started&&car.gas>.5&&car.fuel>0&&Math.abs(car.u)<1)stuck+=elapsed;
 // What stands round the picture is painted in turns, so that no picture has to wait for all of it. When the mirrors are drawn, all of it waits.
 const all=needsFrame,mirrors=inside&&now-lastMirror>=1000/(thrift?6:profile.mirror)-1,turn=all?0:mirrors?-1:chores++%6,words=turn%3===0,order=field?.order();
 if(words)dials(kph,gear,down,order,base,grade);
 if(all||turn%3===1)drawMap();
 if(all||turn===5)drawHeights(base);
 if(all||turn%2===0){bars.transform='scaleX('+rpm.toFixed(3)+')';bars.background=rpm>.9?'#fe6574':'#b793ff'}
 showBots();
 updateRaceOverlay(order,now,all||turn%2===1);
 guide.colour(car.u,car.wet||0);
 nearbyGrass();forest3D.update(car.x,-car.y,uhd,car.h,inside,qualityKey==='lite');
 if(audio&&!show.running&&(all||turn%2===0)){
  const silent=muted||paused||phase==='results';
  motor.update(car,rpm,gear,inside,silent,silent?[]:trafficFrame(car,base,field,inside))
 }
 vehicle.position.set(car.x,base,-car.y);vehicle.rotation.set(Math.atan(grade),-car.h,Math.atan(cross),'YXZ');
 shell.position.y=-car.z;shell.rotation.set(car.pitch,0,car.roll);
 groups.steer.rotation.z=-car.steer*10;groups.Brake.rotation.x=car.brake*.25;groups.Throttle.rotation.x=car.gas*.23;
 car.wheels.forEach((w,i)=>{let o=axles[i];o.position.y=.35+w.bump;o.rotation.y=-w.angle;o.children[0].rotation.x=-w.spin});
 sun.target.position.copy(vehicle.position);sun.position.copy(vehicle.position).add(V(63,88,-85));
 sky.position.copy(vehicle.position);glass.opacity=inside?.025:.67;
 // The camera follows the car softly, so quick little moves of the steering don't shake the picture.
 const turned=a=>Math.atan2(Math.sin(car.h-a),Math.cos(car.h-a));
 camH+=turned(camH)*(1-Math.exp(-elapsed*11));lookH+=turned(lookH)*(Math.abs(turned(lookH))>.6?1:1-Math.exp(-elapsed*16));
 if(inside){
  if(mirrors){rearView(base,grade);lastMirror=now}
  updateDashboard(rpm,gear,kph,down,now);
  cam.position.copy(shell.localToWorld(V(-.341,.96,.285)));cam.up.set(-car.roll,1,0).applyAxisAngle(V(0,1,0),-car.h);
  cam.lookAt(shell.localToWorld(V(-.341,.679,-.88)));cam.fov=86;
  if(mode===3){
   const lateral=clamp(car.r*car.u/16,-1,1);
   cam.translateX(-.039*lateral);cam.translateY(-.023*car.brake);cam.translateZ(.035*car.gas-.054*car.brake);
   cam.rotateY(-car.steer*.44);cam.rotateZ(lateral*.058);cam.rotateX(-car.brake*.044);cam.fov=89+Math.min(6,car.u*.072)
  }
 }else{
  cam.up.set(0,1,0);let h=mode===2?car.h:camH,r=mode===2?-.85:car.spec===models.aero?7.04:6.35;
  cam.position.set(car.x-r*Math.sin(h),base-r*grade+(mode===2?1.065:2.24), -car.y+r*Math.cos(h));
  const to=mode===2?car.h:lookH;cam.lookAt(car.x+5*Math.sin(to),base+5*grade+(mode===2?.78:.55),-car.y-5*Math.cos(to));cam.fov=mode===2?68:55+Math.min(10,kph*.04)
 }
 document.body.classList.toggle('driverView',inside&&phase==='drive');
 document.body.classList.toggle('helmet',mode===3&&phase==='drive');
 details.frame(paused?0:elapsed,rpm,gear);
 weekend.draw(elapsed,words);
 if(weekend.state.service>0&&phase==='drive'){
  cam.position.copy(vehicle.localToWorld(V(-4.4,2.45,4.85)));
  cam.lookAt(vehicle.localToWorld(V(0,.59,0)));cam.fov=48
 }
 show.camera(elapsed);
 if(renderer.shadowMap.enabled&&!weekend.fx.overcast&&(qualityKey!=='auto'||turn%3===2))renderer.shadowMap.needsUpdate=true;
 // On an upright phone the picture is narrow: show more above and below, so that the road beside the car stays in it.
 if(cam.aspect<1&&!show.active)cam.fov=Math.max(cam.fov,Math.atan(.445/cam.aspect)*114.6);
 cam.updateProjectionMatrix();
 if(inside&&phase==='drive'&&!show.active&&!(weekend.state.service>0))cam.layers.disable(2); // See scene.js.
 renderer.render(scene,cam);cam.layers.enable(2);heatHaze();if(all||turn%2===0)drawNames(order);needsFrame=false;frameID++
}
// The cars move in steps of 1/180 s, and a picture hardly ever comes at the end of a step. So a picture shows every car where it is at that
// very moment, a little further on than its last step. Without that the road shakes at high speed, also with 60 pictures a second.
function drawAhead(elapsed){
 const {x,y,h}=car,lapTime=clock,raceTime=field?.time,S=Math.sin(h),C=Math.cos(h);
 car.x+=(S*car.u+C*car.v)*acc;car.y+=(C*car.u-S*car.v)*acc;car.h+=car.r*acc;
 if(started&&phase==='drive')clock+=acc;
 if(field&&phase==='drive'){field.time+=acc;for(const b of field.bots){b.was=b.s;if(!b.finish)b.s+=b.v*acc}}
 displayGame(elapsed);
 car.x=x;car.y=y;car.h=h;clock=lapTime;
 if(field&&phase==='drive'){field.time=raceTime;for(const b of field.bots)b.s=b.was}
}
let last=performance.now(),acc=0;
function frame(now){
 if(!tooSoon(now,now-last)){const start=performance.now();turnOf(now);workTime+=performance.now()-start}
 requestAnimationFrame(frame)
}
function turnOf(now){
 touch.frame();if(phase==='lobby')menu.turn();
 sampleFrames(now,now-last);
 if(!needsFrame&&!warming&&!show.active){
  if(phase==='lobby'&&picker.open)return; // "Choose your car" covers the lobby.
  if((phase==='lobby'?menu.calm:phase==='results'&&finishIdle||paused)&&now-last<200)return
 }
 const elapsed=clamp((now-last)*.001,0,.12);last=now;
 if(show.podium){show.stage(elapsed);return}
 if(phase==='replay'){weekend.film.draw(elapsed,weekend.fx);return}
 warming?.();
 if(phase==='lobby'){menu.draw(elapsed);return}
 if(!paused&&!show.intro&&phase!=='results'){
  const inp=input();acc+=elapsed*(lesson?.pace??1);
  while(acc>=dt){tick(lesson?.on?lesson.drive(inp):inp);acc-=dt}
 }
 if(phase==='results')finishView(elapsed);else drawAhead(elapsed)
}
// Everything a race can show is drawn once behind the open menu, a few things in each picture. They are tiny, and the real picture is
// painted over them right away. After that all their shaders, pictures and shapes are in the graphics chip, and nothing stands still
// when they come into view for the first time.
let warming=null,warmed=false;
async function warmUp(){
 // The rivals belong to it too. The lobby puts them together, but maybe it has no picture yet.
 for(let i=0;i<600&&phase==='lobby'&&(!rivalsReady||menu.rivals());i++)await breath();
 const lights=[],things=[],stage=new T.Scene(),eye=new T.PerspectiveCamera(90,1,.1,9000),size=new T.Vector4();eye.layers.enableAll();
 scene.traverse(o=>{if(o.isLight)lights.push(o);else if(o.material)things.push(o)});
 for(let i=0;i<things.length;i+=12)await prepare({traverse:use=>things.slice(i,i+12).forEach(use),traverseVisible(){}});
 heatHaze.prepare();
 stage.matrixWorldAutoUpdate=false;stage.fog=scene.fog;stage.environment=scene.environment;eye.position.set(0,400,0);
 let next=0;
 await new Promise(done=>{
  warming=()=>{
   const some=things.slice(next,next+=phase==='drive'?1:7),was=some.map(o=>[o.visible,o.frustumCulled]);
   // Shadows have shaders of their own. The picture of the real shadows is made new afterwards.
   const shadow=renderer.shadowMap.enabled&&!weekend.fx.overcast&&some.some(o=>o.castShadow);
   for(const o of some){o.visible=true;o.frustumCulled=false}
   stage.children=[...lights,...some];renderer.shadowMap.needsUpdate=shadow;
   renderer.getViewport(size);renderer.setViewport(0,0,8,8);renderer.render(stage,eye);renderer.setViewport(size);
   renderer.shadowMap.needsUpdate=!weekend.fx.overcast;some.forEach((o,i)=>{[o.visible,o.frustumCulled]=was[i]});
   if(next>=things.length){warming=null;done()}
  };
  needsFrame=true
 });
 stage.children=[];warmed=true
}
// The graphics chip gave up: too much work, or the device is short of memory. Then the picture is gone. Mostly the browser brings it back
// by itself after a moment (phones do that with a page that was in the background), and the game waits in the pause. If it stays away,
// the page opens again with the light cars and trees. If it had those already, it says so.
renderer.domElement.addEventListener('webglcontextlost',()=>{
 away();oops('WebGL context lost, '+qualityKey);let seconds=0;
 const wait=setInterval(()=>{
  if(document.hidden)return;
  if(!renderer.getContext().isContextLost())return clearInterval(wait);
  if(++seconds<4)return;
  clearInterval(wait);
  if(!compactBuild){$('graphics').value='lite';storeSetup();location.reload();return}
  const box=document.createElement('div'),text=document.createElement('p'),again=document.createElement('button');
  box.className='notice';text.textContent='The 3D picture stopped, because this device ran out of graphics memory. Close other tabs and try again.';
  again.textContent='Open again';again.onclick=()=>location.reload();box.append(text,again);document.body.append(box)
 },1000)
});
renderer.domElement.addEventListener('webglcontextrestored',()=>{setQuality(qualityKey);needsFrame=true});
// The land, the stands and the signs never move.
for(const o of scene.children)if(o.isMesh&&o!==sky)still(o);
manager.onProgress=(_,done,total)=>loadingPart('pictures',done/total);
// Everything for the menu is there: "Choose your car" opens, and when its cars are drawn, the lobby gets ready behind it. After a change
// of the circuit the lobby comes right away, with its first picture. The graphics chip makes all shaders of it at the same time, so
// nothing stands still.
manager.onLoad=()=>{
 let switched=false;try{switched=!!sessionStorage.getItem('jgt3Switch');sessionStorage.removeItem('jgt3Switch')}catch{}
 setupLobby();menu.set(0);const cards=switched?breath():picker.show();if(!switched)loaded(cards);
 const seen={traverse:use=>scene.traverseVisible(use),traverseVisible(){}},go=()=>{last=performance.now();requestAnimationFrame(frame);if(switched)breath().then(()=>loaded())};
 cards.then(()=>prepare(seen)).then(go,go)
};

