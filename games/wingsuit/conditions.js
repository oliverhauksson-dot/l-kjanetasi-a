// Weather fronts travel up the valley. All timings use simulation time, including retries.
function conditionsAt(seconds,d,x){
 const front=(d+seconds*9)/1850;
 const band=(phase,width)=>smooth(clamp(1-abs((front-phase)-Math.round(front-phase))/width,0,1));
 const snowstorm=band(.40,.19),rain=band(.81,.18),fog=band(.61,.19);
 const storm=max(snowstorm,rain);
 const name=snowstorm>.28?'Snowstorm':rain>.28?'Rain':fog>.27?'Valley fog':'Light snow';
 // Fade the current on approach to a tunnel and let it build after the exit.
 const section=((d%1024)+1024)%1024;
 const open=smooth(clamp((abs(section-408)-98)/60,0,1));
 const strength=open*mix(.38,1,smooth(clamp((d-500)/1100,0,1)))*(.7+.55*storm);
 const side=strength*(2.45*sin(d*.026)+.64*sin(seconds*3.7+x*.13)+.34*sin(seconds*7.6));
 const lift=strength*(3.2*smooth(clamp(1-abs(section-686)/98,0,1))+
  1.7*smooth(clamp(1-abs(section-193)/70,0,1))+.48*sin(seconds*4.1+d*.04));
 return {snowstorm,rain,fog,storm,name,side,lift}
}

function createWildlife(){
 const root=group(scene),birds=[],goats=[];
 const stone=new T.DodecahedronGeometry(1),materials=new Map();
 function part(parent,color,x,y,z,w,h,l,shape=stone){
  if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:.93,side:T.DoubleSide}));
  const mesh=new T.Mesh(shape,materials.get(color));
  mesh.position.set(x,y,z);mesh.scale.set(w,h,l);parent.add(mesh);return mesh
 }
 const feathers=new T.BufferGeometry();
 feathers.setAttribute('position',new T.Float32BufferAttribute([
  0,0,-.12,.51,.04,-.2,1.16,0,-.08,1.07,0,.12,.63,.025,.21,0,0,.15
 ],3));
 feathers.setIndex([0,1,4,0,4,5,1,2,3,1,3,4]);feathers.computeVertexNormals();
 for(let i=0;i<9;i++){
  const body=group(root),wings=[];
  body.scale.setScalar(i?.38+.11*hash(i,40):1.18);
  part(body,0x37241c,0,0,0,.12,.115,.38);
  part(body,i?0x332b21:0xe6d6ae,0,.04,-.32,.093,.095,.14);
  part(body,0xaf8030,0,.02,-.46,.043,.045,.08);
  part(body,0x453228,0,0,.36,.17,.04,.2);
  for(const s of [-1,1])wings.push(part(body,0x30241f,0,0,0,s,1,1,feathers));
  birds.push({body,wings})
 }
 const horn=new T.ConeGeometry(1,2,7);
 for(let i=0;i<3;i++){
  const body=group(root),head=group(body,0,.88,-.44);
  part(body,0xe8dec8,0,.67,0,.27,.36,.56);
  part(body,0xf3e9d4,0,.85,-.32,.23,.35,.29);
  part(head,0xe2d7bd,0,.17,-.1,.14,.19,.21);
  part(head,0x574d42,0,.1,-.26,.085,.075,.105);
  for(const s of [-1,1]){
   part(head,0x393329,s*.081,.41,-.04,.036,.19,.036,horn).rotation.x=.42;
   for(const z of [-.32,.32])part(body,0xb4a690,s*.16,.29,z,.067,.32,.079)
  }
  goats.push({body,head})
 }
 let region=-1;
 function reset(){root.visible=false;region=-1}
 function update(d,time){
  root.visible=true;
  const sector=Math.floor((d+64)/512),base=sector*512;
  if(region!==sector){
   region=sector;
   goats.forEach(({body},i)=>{
    const z=base+282+i*3.3,x=center(z)+19+i*1.5;
    body.position.set(x,ground(x,z),-z);body.rotation.y=-1.2+.38*i
   })
  }
  goats.forEach(({body,head},i)=>{
   body.visible=abs(d+body.position.z)<132;
   head.rotation.x=.32+.45*sin(time*1.53+i*3)
  });
  birds.forEach(({body,wings},i)=>{
   const flock=i>0;
   const orbit=time*.74+sector;
   const at=base+(flock?311+hash(i,2)*14:190+17*cos(orbit));
   const distance=at-d;
   body.visible=distance> -65&&distance<264;
   if(!body.visible)return;
   const escape=smooth(clamp((75-distance)/85,0,1));
   const side=i%2?1:-1;
   const x=center(at)+(flock?side*(2+hash(i,7)*11+escape*29):17*sin(orbit));
   const y=max(ground(x,at)+4,134-at*.271)+(flock?hash(i,91)*6+escape*15:5*sin(orbit*2));
   body.position.set(x,y,-at);
   body.rotation.y=flock?-side*(.3+escape):-PI/2-orbit;
   body.rotation.z=flock?side*.26:-.37;
   const flap=flock?.62*sin(time*22+i):.12+.21*sin(time*5)*max(0,sin(time*1.7));
   wings[0].rotation.z=-flap;wings[1].rotation.z=flap
  })
 }
 reset();
 return {root,reset,update}
}
