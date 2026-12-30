// Shared primitives for the cockpit, paddock and podium.
const unitBox=new T.BoxGeometry(),unitBall=new T.SphereGeometry(.5,14,10);
function part3(parent,geo,colour,x,y,z,w,h,d){
 const mat=colour.isMaterial?colour:new T.MeshStandardMaterial({color:colour,roughness:.52,userData:{plain:true}});
 const mesh=new T.Mesh(geo,mat);parent.add(mesh);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);return mesh
}
const box3=(o,...a)=>part3(o,unitBox,...a),ball3=(o,...a)=>part3(o,unitBall,...a);
// Joins the still parts of a thing into one mesh, and one more for each material that isn't just a colour.
const plainPaint=new T.MeshStandardMaterial({vertexColors:true,roughness:.52});
function bake(group){
 group.updateMatrixWorld(true);
 const back=group.matrixWorld.clone().invert(),sets=new Map(),parts=[],m=new T.Matrix4(),v=V(),turn=new T.Matrix3();
 group.traverse(o=>{if(o.isMesh)parts.push(o)});
 for(const o of parts){const key=o.material.userData.plain?plainPaint:o.material;if(!sets.has(key))sets.set(key,[]);sets.get(key).push(o)}
 for(const [mat,list] of sets){
  const pos=[],nor=[],uv=[],col=[],index=[];
  for(const o of list){
   const from=pos.length/3,{position:p,normal:n,uv:u}=o.geometry.attributes,c=o.material.color;
   m.multiplyMatrices(back,o.matrixWorld);turn.getNormalMatrix(m);
   for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i).applyMatrix4(m);pos.push(v.x,v.y,v.z);v.fromBufferAttribute(n,i).applyMatrix3(turn).normalize();nor.push(v.x,v.y,v.z);
    if(mat.map)uv.push(u.getX(i),u.getY(i));if(mat===plainPaint)col.push(c.r,c.g,c.b)
   }
   for(let i=0,e=o.geometry.index?o.geometry.index.count:p.count;i<e;i++)index.push(from+(o.geometry.index?o.geometry.index.getX(i):i));
   if(mat===plainPaint)o.material.dispose()
  }
  const g=new T.BufferGeometry();
  for(const [name,list,size] of [['position',pos,3],['normal',nor,3],['uv',uv,2],['color',col,3]])if(list.length)g.setAttribute(name,new T.Float32BufferAttribute(list,size));
  g.setIndex(index);sets.set(mat,new T.Mesh(g,mat))
 }
 group.clear();for(const mesh of sets.values())group.add(mesh);return group
}
// The people in the stand: a body and a head each, and arms that wave. Light graphics leave the arms out.
function crowd(){
 const parts=[[],[],[],[]],flags=[],shape=compactBuild?new T.OctahedronGeometry(.56,0):new T.IcosahedronGeometry(.52,0),armShape=new T.OctahedronGeometry(.56,0);
 let seed=21;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=-74;i<108;i+=4)for(let row=0;row<8;row++)for(let k=-5;k<=5;k++){
  if(!k||rand()<(compactBuild?.35:.23))continue;
  const [x,y,z]=point(i,-19.22-row,1.55+.58*row),list=parts[Math.floor((i+74)/46)];
  const colour=[0x9529ed,0xf9faff,0x303856,0xed3923,0x44a8ff,0xffab31][Math.floor(rand()*6)];
  list.push([0,x,y,z+.63*k,.37,.55,.42,colour],[0,x,y+.397,z+.63*k,.22,.26,.23,rand()>.5?0xc68a64:0x895641]);
  if(!compactBuild)for(const j of [-1,1])list.push([1,x+.05,y+.26,z+.63*k+j*.25,.108,.49,.106,colour])
 }
 const dummy=new T.Object3D(),clock={value:0},still=new T.MeshLambertMaterial(),waving=new T.MeshLambertMaterial(),colour=new T.Color();
 waving.onBeforeCompile=s=>{
  s.uniforms.cheer=clock;s.vertexShader='uniform float cheer;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n float wave=sin(cheer*4.+instanceMatrix[3].z*13.+instanceMatrix[3].x);transformed.x+=(position.y+.5)*wave*2.;transformed.y+=wave*.3;')
 };
 for(const part of parts)for(const arms of [0,1]){
  const list=part.filter(p=>p[0]===arms);if(!list.length)continue;
  const people=new T.InstancedMesh(arms?armShape:shape,arms?waving:still,list.length);
  list.forEach(([,x,y,z,w,h,d,c],i)=>{dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.updateMatrix();people.setMatrixAt(i,dummy.matrix);people.setColorAt(i,colour.set(c))});
  scene.add(notInMirror(people))
 }
 for(let i of [-58,-33,-7,14,46,85,...corners.map(c=>c[0])]){
  const p=track[wrap(i)],s=i%2?1:-1,person=new T.Group(),still=new T.Group();scene.add(person);person.position.set(...point(i,15.85*s,.04));person.rotation.y=-p.h-s*Math.PI/2;
  person.add(still);
  const photographer=i===14||i===46||i===-7;
  ball3(still,photographer?0x263548:0xff6916,0,1.12,0,.53,.81,.41);
  ball3(still,0xffdfbe,0,1.68,0,.29,.34,.3);
  ball3(still,0xffffff,0,1.8,0,.34,.18,.35);
  for(const j of [-1,1]){
   box3(still,0x212339,j*.14,.44,0,.19,.88,.22);
   box3(still,0xff9c38,j*.24,1.32,.22,.14,.16,.52)
  }
  if(photographer){
   box3(still,0x0a0a11,0,1.54,.31,.44,.29,.27);
   ball3(still,0x222333,0,1.54,.59,.23,.23,.59)
  }else{
   const pole=pivot(person,.24,1.34,.43);
   box3(pole,0xeceef5,0,.49,0,.04,1.2,.04);
   const cloth=box3(pole,0xc6fc62,.48,.83,0,.96,.59,.028);
   flags.push({pole,cloth,i,person})
  }
  bake(still);notInMirror(person)
 }
 return (t,yellow)=>{
  clock.value=t;
  for(const {i,pole,cloth,person} of flags){
   person.visible=Math.abs(separation(i*interval,near*interval))<280;if(!person.visible)continue;
   pole.rotation.z=.85*Math.sin(t*5+i);cloth.rotation.y=.24*Math.sin(t*7+i);
   cloth.material.color.set(yellow?0xffc400:0x54e78d)
  }
 }
}
function vehicleDetails(){
 const splinter=new T.MeshStandardMaterial({color:0x15161f,roughness:.55});
 const cheer=crowd(),hands=[],interiors={},debris=[],rotors=[];let serviceCrew=()=>{};
 later(()=>serviceCrew=pitTeam());later(()=>hands.push(...makeDriver()));
 for(const [key,col] of [['gt3',0xa058fc],['vela',0xfcbc58],['aero',0x65e2ff]]){
  const group=interiors[key]=new T.Group();cabin.add(group);
  const mat=new T.MeshBasicMaterial({color:col});
  if(key==='aero'){
   box3(group,0x080f17,.219,.736,-.248,.506,.115,.032);
   box3(group,mat,.215,.692,-.227,.48,.004,.004)
  }
  if(key==='vela')for(const j of [-1,1]){
   const c=pivot(group,-.341+j*.222,.729,-.236);
   part3(c,new T.TorusGeometry(.056,.005,6,32),mat,0,0,0,1,1,1);
   ball3(c,0x0c0f17,0,0,0,.112,.112,.019);
   const needle=box3(c,0xff4322,0,0,.012,.004,.087,.003);needle.name='needle'
  }
 }
 for(const axle of axles){
  const m=new T.MeshBasicMaterial({color:0xff4c08,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending});
  const o=part3(axle,new T.RingGeometry(.103,.218,32),m,Math.sign(axle.position.x)*.106,0,0,1,1,1);o.rotation.y=Math.sign(axle.position.x)*Math.PI/2;o.layers.set(2);rotors.push(o)
 }
 const jets=new T.Group();shell.add(jets);
 const outlets={gt3:[.44,.255,2.37],aero:[.38,.247,2.65],vela:[.071,.53,2.33]};
 for(const j of [-1,1]){
  const flame=ball3(jets,new T.MeshBasicMaterial({color:0xff8222,transparent:true,opacity:.84,blending:T.AdditiveBlending}),0,0,0,.11,.11,.48);
  ball3(flame,new T.MeshBasicMaterial({color:0x96cdff}),0,0,-.21,.73,.73,.65)
 }
 let lastGear=0,gas=0,burst=0,body=null,pace=null;
 // A board that was hit flies away and lands behind the car.
 function fly(o){
  scene.add(o);const side=Math.random()*5-2.5;
  debris.push({o,own:true,life:5,floor:vehicle.position.y+.3,v:V(Math.sin(car.h)*car.u*.75+Math.cos(car.h)*side,3.5+Math.abs(car.u)*.07,-Math.cos(car.h)*car.u*.75+Math.sin(car.h)*side)})
 }
 function restore(){
  standBoards();
  if(body){for(const [o,indices] of body)o.geometry.setIndex(indices);body=null}
  for(const d of debris){scene.remove(d.o);if(d.own)d.o.geometry.dispose()}
  debris.length=0;jets.visible=false;burst=lastGear=gas=0;
  if(pace)pace.visible=false
 }
 function hit(force){
  if(force<6||debris.length>60)return;
  const emit=(o,local,own=false)=>{
   scene.add(o);o.position.copy(local.applyQuaternion(vehicle.quaternion).add(vehicle.position));o.quaternion.copy(vehicle.quaternion);
   debris.push({o,own,life:4,floor:vehicle.position.y+.06,v:V(Math.random()*6-3,Math.random()*3+1,3+Math.random()*5).applyQuaternion(vehicle.quaternion)})
  };
  for(let i=0;i<Math.min(12,force);i++)emit(new T.Mesh(unitBox,i%2?splinter:mats.Amethyst),V(Math.random()-.5,.49,-2.19));
  if(car.damage<.34)return;
  body??=[];
  for(const o of carMeshes[activeBody]){
   if(o.parent!==shell)continue;
   const g=o.geometry,p=g.attributes.position,a=g.index.array,keep=[],loss=[];
   for(let i=0;i<a.length;i+=3){
    const k=a[i],x=p.getX(k),y=p.getY(k),z=p.getZ(k);
    const snap=(z< -2.075&&y<.32&&x<.32)||(z< -1.7&&o.material===mats.LED&&x<0)||(z>1.82&&y>(activeBody==='gt3'?1.09:.78)&&x<-.12&&car.damage>.47);
    (snap?loss:keep).push(a[i],a[i+1],a[i+2])
   }
   if(!loss.length)continue;
   if(!body.some(([mesh])=>mesh===o))body.push([o,g.index]);g.setIndex(keep);
   const {array,stride}=p.data,piece=new Float32Array(loss.length*stride),origin=V(0,0,0);
   loss.forEach((k,i)=>{piece.set(array.subarray(k*stride,(k+1)*stride),i*stride);origin.x+=p.getX(k);origin.y+=p.getY(k);origin.z+=p.getZ(k)});
   origin.multiplyScalar(1/loss.length);
   for(let i=0;i<piece.length;i+=stride){piece[i]-=origin.x;piece[i+1]-=origin.y;piece[i+2]-=origin.z}
   emit(new T.Mesh(pointGeometry(piece,stride),o.material),origin,true)
  }
 }
 function frame(elapsed,rpm,gear){
  const live=phase==='drive'||phase==='lights',t=weekend.state.t||0;
  cheer(t,field?.yellow);serviceCrew(weekend.state);
  const inside=live&&(mode===1||mode===3);
  cabin.visible=groups.steer.visible=groups.Brake.visible=groups.Throttle.visible=inside||phase==='lobby'||show.active;
  for(const {glove,arm,j} of hands){
   arm.visible=glove.visible=inside;
   if(!inside)continue;
   const a=V(.028*j,-.079,.122).applyQuaternion(glove.quaternion).add(glove.position).applyQuaternion(groups.steer.quaternion).add(groups.steer.position);
   const b=V(-.341+.245*j,.345,.313);
   arm.position.lerpVectors(a,b,.5);arm.scale.y=a.distanceTo(b)+.066;arm.quaternion.setFromUnitVectors(V(0,1,0),a.clone().sub(b).normalize())
  }
  for(const [k,g] of Object.entries(interiors)){
   g.visible=activeBody===k;
   if(g.visible)g.traverse(o=>{if(o.name==='needle')o.rotation.z=2.34-rpm*4.7;})
  }
  rotors.forEach((o,i)=>{
   const heat=live?clamp((car.brakeTemp*(i<2?1:.88)-200)/430,0,1):0;
   o.material.color.setRGB(1,.026+.51*heat**3,.012+.08*heat**5);
   o.material.opacity=heat;o.visible=heat>.01;axles[i].children[0].scale.y=car.wheels[i].flat?.82:1});
  if(live&&car.u>25&&(gear<lastGear||gas>.68&&car.gas<=.68))burst=gear<lastGear?.24:.13;
  lastGear=gear;gas=car.gas;burst-=elapsed;
  jets.visible=live&&burst>0;
  if(jets.visible)jets.children.forEach((o,i)=>{const [x,y,z]=outlets[activeBody];o.position.set(i?x:-x,y,z+.13);o.scale.z=(.2+Math.random()*.47)*Math.min(1,burst*12);o.material.opacity=.55+Math.random()*.44});
  for(let i=debris.length-1;i>=0;i--){
   const d=debris[i],o=d.o;
   if(!d.own)o.scale.set(.135,.048,.077);
   o.position.addScaledVector(d.v,elapsed);d.v.y-=elapsed*10;
   if(o.position.y<d.floor){o.position.y=d.floor;d.v.y=Math.abs(d.v.y)*.27;d.v.multiplyScalar(.66)}
   o.rotateX(d.v.y*elapsed*2);o.rotateZ(d.v.x*elapsed);
   if((d.life-=elapsed)<0){scene.remove(o);if(d.own)o.geometry.dispose();debris.splice(i,1)}
  }
  if(live&&field?.safety!=null){
   if(!pace){
    pace=rivalTemplates.gt3.clone();scene.add(pace);
    pace.traverse(o=>{if(o.name==='Amethyst'){o.material=o.material.clone();o.material.color.set(0xffbd00)}});
    box3(pace,0x171722,0,1.213,0,.79,.051,.15);
    box3(pace,new T.MeshBasicMaterial({color:0xff9c00}),0,1.28,0,.72,.09,.12)
   }
   const p=place(field.safety,0);pace.visible=true;pace.position.set(p.x,p.z,-p.y);pace.rotation.set(Math.atan(p.grade),-p.h,0,'YXZ');pace.children.at(-1).visible=Math.sin(t*23)>0
  }else if(pace)pace.visible=false
 }
 function stow(){
  for(const {arm,glove} of hands)arm.visible=glove.visible=false;
  if(pace)pace.visible=false;
  jets.visible=false;
  for(const d of debris)d.o.visible=false
 }
 return {frame,hit,fly,restore,stow}
}
// Refract a small patch immediately above the exhausts without a second world render.
function makeHeatHaze(){
 const lens=new T.OrthographicCamera(-1,1,1,-1,0,2),layer=new T.Scene(),at=new T.Vector2(),size=new T.Vector2();
 const grab=new T.FramebufferTexture(256,128),u={frame:{value:grab},t:{value:0},force:{value:0},bounds:{value:new T.Vector4()}};
 const mat=new T.ShaderMaterial({uniforms:u,depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 v;uniform vec4 bounds;void main(){v=uv;gl_Position=vec4(bounds.xy+uv*bounds.zw,0.,1.);}',
  fragmentShader:`uniform sampler2D frame;uniform float t,force;varying vec2 v;
  void main(){
   float f=force*(1.-smoothstep(.14,.48,length(v-.5)));
   vec2 warp=vec2(sin(29.*v.y-11.*t+cos(34.*v.x)),cos(42.*v.x+v.y*8.-17.*t));
   gl_FragColor=texture2D(frame,v+warp*f*vec2(.005,.012));
  }`});
 const pane=new T.Mesh(new T.PlaneGeometry(2,2),mat);pane.frustumCulled=false;layer.add(pane);
 const haze=()=>{
  if(qualityKey==='lite'||phase!=='drive'||mode!==0||car.u<12||car.gas<.4||paused)return;
  renderer.getDrawingBufferSize(size);
  const pixel=V(0,activeBody==='vela'?.58:.33,activeBody==='aero'?2.8:2.5).applyMatrix4(vehicle.matrixWorld).project(cam);
  at.set(Math.floor((pixel.x+1)*size.x*.5)-128,Math.floor((pixel.y+1)*size.y*.5)-64);
  if(at.x<0||at.y<0||at.x+256>size.x||at.y+128>size.y)return;
  u.bounds.value.set(at.x*2/size.x-1,at.y*2/size.y-1,512/size.x,256/size.y);
  u.t.value=weekend.state.t;u.force.value=car.gas;
  renderer.copyFramebufferToTexture(at,grab);
  const clear=renderer.autoClear;renderer.autoClear=false;renderer.render(layer,lens);renderer.autoClear=clear
 };
 haze.prepare=()=>{if(qualityKey!=='lite')renderer.compile(layer,lens)};return haze
}

// Tyre crews approach from the side and pull the actual wheel off the hub.
function pitTeam(){
 const team=new T.Group();vehicle.add(team);team.visible=false;
 const plain=color=>new T.MeshStandardMaterial({color,userData:{plain:true}}),suit=plain(0x6034c2),black=plain(0x101420),
  stripe=plain(0xcaff50),visor=new T.MeshStandardMaterial({color:0x152346,metalness:.72,roughness:.13});
 const people=axles.map((axle,i)=>{
  const side=Math.sign(axle.position.x),root=pivot(team,0,0,axle.position.z);
  root.rotation.y=-side*Math.PI/2;
  const upper=pivot(root,0,.53,0),legs=pivot(root,0,0,0);
  ball3(upper,suit,0,.24,0,.48,.66,.32);
  ball3(upper,stripe,0,.34,0,.48,.12,.33);
  ball3(upper,black,0,.58,0,.2,.2,.2);
  ball3(upper,suit,0,.75,.04,.34,.39,.37);
  ball3(upper,visor,0,.76,.125,.35,.18,.28);
  ball3(upper,stripe,0,.86,.05,.31,.065,.32);
  for(const j of [-1,1]){
   ball3(legs,suit,j*.16,.32,.13,.21,.56,.24).rotation.x=-.66;
   ball3(legs,black,j*.16,.14,.2,.22,.22,.3);
   ball3(legs,suit,j*.16,.12,-.05,.19,.19,.61);
   ball3(legs,black,j*.16,.14,-.34,.2,.28,.22);
   ball3(upper,suit,j*.24,.18,.1,.17,.42,.18).rotation.x=-.55;
   const arm=ball3(upper,black,j*.17,.035,.356,.15,.16,.43);
   arm.rotation.y=-j*.45;
   ball3(upper,stripe,j*.09,.04,.53,.14,.15,.18)
  }
  box3(upper,black,0,.04,.61,.15,.15,.35);bake(legs);bake(upper);
  const wheel=axle.children[0];
  return {root,side,upper,wheel,i}
 });
 return s=>{
  const on=!!(phase==='drive'&&field?.career&&s.service>0);
  if(!on&&!team.visible)return;
  team.visible=on;
  for(const {root,side,upper,wheel,i} of people){
   const t=on?clamp((1-s.service/s.duration)*1.1-i*.026,0,1):0;
   const reach=Math.min(1,t*6,(1-t)*6),pull=clamp(1-Math.abs(t-.5)*5,0,1);
   root.position.x=side*(1.91+1.06*(1-reach)+.45*pull);
   upper.rotation.x=reach*(.36+.024*Math.sin(t*96));
   wheel.position.x=side*.49*pull;wheel.position.z=pull*.27
  }
 }
}
