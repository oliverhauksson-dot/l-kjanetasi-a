function presentation(){
 let freeRPM=0,limiting=false;
 let inspect=false,angle=-2.32,elevation=.25,distance=6.8,drag=null,doors=false,engine=false,running=false;
 let intro=0,podium=false,celebration=null,clock=0,panels=null,rev=false;
 const intake=[];
 const engineBlock=pivot(shell,0,.51,1.38);
 engineBlock.visible=false;
 box3(engineBlock,0x161822,0,0,0,1.11,.22,1.04);
 for(let j of [-1,1]){
  const cover=box3(engineBlock,0xaa211d,j*.34,.142,0,.31,.118,.93);cover.rotation.z=-j*.26;
  for(let i=0;i<8;i++){
   const pipe=ball3(engineBlock,0xadb4bd,j*.147,.19,-.39+.153*i,.27,.126,.101);pipe.rotation.z=j*.3;
   const rib=box3(engineBlock,0x262529,j*.388,.225,-.386+.15*i,.16,.016,.017);intake.push({pipe,rib,i})
  }
 }
 box3(engineBlock,0x161621,0,.264,0,.23,.04,.89);
 function split(){
  const list=[],hinges=[pivot(shell,-.83,.48,-.79),pivot(shell,.83,.48,-.79),pivot(shell,0,.76,2.13)];
  // Clip crossing triangles on each hinge boundary, carrying UVs and normals across the seam.
  function clip(poly,planes,keep,move){
   for(const [axis,sign,dist] of planes){
    let inside=[],outside=[],a=poly.at(-1),da=a[axis]*sign-dist;
    for(const b of poly){
     const db=b[axis]*sign-dist;
     if((da<0)!==(db<0)){
      const t=da/(da-db),edge=a.map((q,i)=>q+(b[i]-q)*t);
      inside.push(edge);outside.push(edge)
     }
     (db<0?outside:inside).push(b);a=b;da=db
    }
    append(keep,outside);poly=inside;
    if(poly.length<3)return
   }
   append(move,poly)
  }
  function append(out,polygon){
   for(let i=1;i<polygon.length-1;i++)out.push(...polygon[0],...polygon[i],...polygon[i+1])
  }
  const geo=(data,stride)=>pointGeometry(new Float32Array(data),stride);
  const lidPlanes=[[2,1,.81],[2,-1,-2.12],[0,1,-.604],[0,-1,-.604],[1,1,.635],[1,-1,-1.08]];
  for(const o of carMeshes[activeBody]){
   if(o.parent!==shell)continue;
   const mat=o.material,paint=mat===mats.Amethyst,glassPanel=mat===glass,plain=mat===mats.Trim;
   const logo=mat===mats.jurtu||mat===mats.pisteday;
   if(!paint&&!glassPanel&&!logo&&!plain)continue;
   const g=o.geometry,arr=g.index.array,p=g.attributes.position,out=[[],[],[]],keep=[],rest=[];
   const stride=p.data.stride,buffer=p.data.array;
   const doorPlanes=[-1,1].map(j=>[[0,j,glassPanel?.641:.79],[0,-j,-1.004],[1,1,glassPanel?.608:.18],[1,-1,glassPanel?-1.038:-.777],[2,1,glassPanel?-.513:-.795],[2,-1,-.555]]);
   for(let n=0;n<arr.length;n+=3){
    const a=arr[n],b=arr[n+1],c=arr[n+2],look=plain?lookNames[buffer[a*stride+6]]:'';
    const decal=logo||look==='Porcelain',trim=look==='Woven carbon'||look==='Carbon'||look==='Obsidian';
    if(plain&&!decal&&!trim){keep.push(a,b,c);continue}
    const x=(p.getX(a)+p.getX(b)+p.getX(c))/3,z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3,y=p.getY(a);
    const door=!trim&&Math.abs(x)>.57&&z>-.92&&z<.693&&y>.095&&y<1.13;
    const lid=!decal&&z>.702&&z<2.24&&Math.abs(x)<.76&&y>.5&&y<1.18;
    if(!door&&!lid){keep.push(a,b,c);continue}
    const poly=[a,b,c].map(i=>Array.from(buffer.subarray(i*stride,(i+1)*stride)));
    const side=x<0?0:1;
    clip(poly,lid?lidPlanes:doorPlanes[side],rest,out[lid?2:side])
   }
   if(out.every(data=>!data.length))continue;
   const fixed=geo(rest,stride),patch=new T.Mesh(fixed,o.material);
   shell.add(patch);list.push([o,g.index,patch]);g.setIndex(keep);
   hinges.forEach((h,i)=>{
    if(!out[i].length)return;
    const panel=new T.Mesh(geo(out[i],stride),o.material);panel.position.copy(h.position).negate();panel.name=i===2?'Engine cover':'Outer door';h.add(panel)
   })
  }
  return {list,hinges}
 }
 function reset(){
  inspect=running=doors=engine=rev=podium=false;intro=0;
  freeRPM=0;limiting=false;engineBlock.visible=false;document.body.classList.remove('inspecting','flyover','ceremony');
  $('roomTools').hidden=$('flyby').hidden=$('winners').hidden=true;
  if(panels){
   for(const [o,index,patch] of panels.list){o.geometry.setIndex(index);shell.remove(patch);patch.geometry.dispose()}
   for(const h of panels.hinges){shell.remove(h);for(const m of h.children)m.geometry.dispose()}
   panels=null
  }
  if(celebration){celebration.dispose();celebration=null}
  cam.clearViewOffset();needsFrame=true
 }
 $('inspect').onclick=()=>{
  const banks=activeBody==='aero'?8:6;
  for(const {pipe,rib,i} of intake){
   pipe.visible=rib.visible=i<banks;pipe.position.z=rib.position.z=-.39+.78*i/(banks-1);
   pipe.scale.z=banks===8?.079:.101
  }
  inspect=true;panels=split();angle=-2.32;distance=6.8;elevation=.25;doors=engine=running=false;
  document.body.classList.add('inspecting');$('roomTools').hidden=false;
  $('revGauge').textContent='';$('ignition').textContent='Start engine';$('showName').textContent=$('modelTitle').textContent;measure()
 };
 let tools=0;const measure=()=>{if(inspect)tools=$('roomTools').offsetHeight};addEventListener('resize',measure);
 $('shut').onclick=()=>{reset();if(audio)audio.suspend()};
 $('doors').onclick=()=>{doors=!doors;distance=7.4};
 $('bay').onclick=()=>{engine=!engine;angle=engine?-1.94:-2.32;elevation=engine?1.06:.25;distance=engine?4.75:6.8};
 $('ignition').onclick=()=>{running=!running;freeRPM=0;limiting=false;if(running)sound();else if(audio)audio.suspend();$('ignition').textContent=running?'Stop engine':'Start engine'};
 $('rev').onpointerdown=e=>{if(!running)$('ignition').click();e.target.setPointerCapture(e.pointerId);rev=true};
 $('rev').onlostpointercapture=$('rev').onpointerup=()=>rev=false;
 const view=$('view');
 view.onpointerdown=e=>{if(inspect&&e.isPrimary){view.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]}};
 view.onpointermove=e=>{if(inspect&&drag&&e.isPrimary){angle-=(e.clientX-drag[0])*.009;elevation=clamp(elevation+(e.clientY-drag[1])*.006,.025,1.45);drag=[e.clientX,e.clientY]}};
 view.onlostpointercapture=()=>drag=null;
 view.onwheel=e=>{if(inspect)distance=clamp(distance+e.deltaY*.007,2.5,11)};
 function begin(){
  intro=7;document.body.classList.add('flyover');$('flyby').hidden=false;
  $('lineup').textContent='P'+(field.player.slot+1)+'  /  '+modelNames[activeBody]+'   ·   '+field.laps+' LAP'+(field.laps>1?'S':'')
 }
 function skip(){intro=0;document.body.classList.remove('flyover');$('flyby').hidden=true;acc=0}
 $('skip').onclick=skip;
 function camera(elapsed){
  if(inspect){
   // The car stands in the room that the buttons leave.
   cam.setViewOffset(innerWidth,innerHeight,0,tools*.45,innerWidth,innerHeight);cam.fov=clamp(54/cam.aspect,32,71);
   cam.position.copy(vehicle.position).add(V(Math.sin(angle)*Math.cos(elevation)*distance,.53+distance*Math.sin(elevation),Math.cos(angle)*Math.cos(elevation)*distance));
   cam.lookAt(vehicle.position.clone().add(V(0,.56,engine?1.16:0)));
   panels.hinges.forEach((h,i)=>{
    const k=i===2?'x':'y',target=i===2?(engine?1.08:0):doors?(i?1:-1)*1.04:0;
    h.rotation[k]+=(target-h.rotation[k])*(1-Math.exp(-elapsed*8))
   });
   engineBlock.visible=engine;
   const redline=models[activeBody].redline;
   if(running){
    const step=Math.min(.055,elapsed);
    freeRPM=rev?Math.min(1,freeRPM+step*(1.58-.68*freeRPM)):Math.max(.115,freeRPM-step*(.49+freeRPM*.54));
    limiting=rev&&freeRPM>=1;
    const indicated=freeRPM-(limiting?.022*(1+Math.sin(performance.now()*.054)):0);
    $('revGauge').textContent=Math.round(indicated*redline).toLocaleString('en-US')+' RPM'+(limiting?'  /  LIMIT':'');
    $('revGauge').style.color=limiting?'#ff7258':'#c5fa49';
    if(motor)motor.update({...car,gas:rev?1:.015,limited:limiting},freeRPM,0,false,muted)
   }else $('revGauge').textContent='';
   return
  }
  if(!intro)return;
  intro-=elapsed;
  if(intro<=0){skip();return}
  const t=7-intro;
  cam.up.set(0,1,0);cam.fov=47;
  if(t<3.5){
   const a=place(-95+t*25,-12+t*3),b=place(-42+t*15,0);
   cam.position.set(a.x,a.z+16-t*3,-a.y);cam.lookAt(b.x,b.z+.5,-b.y);
   $('shot').textContent=city?'HARBOUR CIRCUIT':'JURTU INTERNATIONAL'
  }else if(t<5.1){
   const bot=field.bots.find(o=>o.slot===0)||field.bots.find(o=>o.slot===1);
   const a=place(bot.s+4,bot.b+3-(t-3.5)*2),b=place(bot.s,bot.b);
   cam.position.set(a.x,a.z+.75,-a.y);cam.lookAt(b.x,b.z+.67,-b.y);
   $('shot').textContent='P'+(bot.slot+1)+'   /   '+bot.name.toUpperCase()
  }else{
   const a=2.36+(t-5.1)*.69;
   cam.position.copy(vehicle.position).add(V(5.6*Math.sin(a),1.24,5.6*Math.cos(a)));
   cam.lookAt(vehicle.position.clone().add(V(0,.51,0)));
   $('shot').textContent=$('modelTitle').textContent.toUpperCase()
  }
 }
 function report(on){
  $('order').hidden=on;$('report').hidden=!on;
  $('stats').classList.toggle('selected',on);$('classification').classList.toggle('selected',!on)
 }
 $('classification').onclick=()=>report(false);$('stats').onclick=()=>report(true);
 $('celebrate').onclick=()=>{
  if(!field||$('celebrate').disabled)return;
  podium=true;clock=0;document.body.classList.add('ceremony');$('winners').hidden=false;celebration=makeStage();
  if(audio)audio.suspend()
 };
 $('leaveStage').onclick=()=>{reset();if(audio&&!muted)audio.resume()};
 function makeStage(){
  const room=new T.Scene(),items=[],floating=[],tops=field.order().filter(o=>!o.dnf).slice(0,3);
  room.environment=scene.environment;room.background=new T.Color(0x0b1020);
  room.add(new T.HemisphereLight(0xfffaff,0x9176bb,2.1));
  const key=new T.DirectionalLight(0xffefe0,3.3);key.position.set(1,6,3);room.add(key);
  box3(room,0x181d34,0,-.14,0,26,.27,18);
  const gold=new T.MeshStandardMaterial({color:0xffba38,metalness:.7,roughness:.21});
  const label=(text,x,y,z,w,h,colour)=>{
   let c=canvas(1024,144);c.fillStyle='#14182c';c.fillRect(0,0,1024,144);c.font='italic 900 95px Arial';c.fillStyle=colour;c.textAlign='center';c.fillText(text,512,105,968);
   const mat=new T.MeshBasicMaterial({map:texture(c)});
   part3(room,new T.PlaneGeometry(w,h),mat,x,y,z,1,1,1)
  };
  label('JURTU    /    PODIUM',0,4.45,-3,13,1.8,'#c5fa49');
  tops.forEach((o,i)=>{
   const x=[0,-4,4][i],y=[1.28,.82,.53][i],col=['#ffce62','#d2ddee','#ed9868'][i];
   const platform=box3(room,0x292b48,x,y/2,0,3.87,y,5.6);
   box3(room,new T.MeshBasicMaterial({color:col}),x,y,0,3.89,.035,5.61);
   const copy=rivalTemplates[o.model].clone();copy.position.set(x,y+.02,0);copy.rotation.y=Math.PI+(i===1?-.25:i===2?.25:0);
   copy.traverse(m=>{if(m.name==='Amethyst'){m.material=m.material.clone();m.material.color.set(o===field.player?$('custom').value:o.color);items.push(m.material)}});
   room.add(copy);label((i+1)+'   '+o.name,x,y*.49,2.81,3.76,Math.min(.59,y*.91),col);
   const cup=pivot(room,x+1.29,y+.03,2.27);
   box3(cup,0x241e3a,0,.085,0,.4,.17,.4);
   part3(cup,new T.CylinderGeometry(.09,.13,.39,16),gold,0,.34,0,1,1,1);
   part3(cup,new T.CylinderGeometry(.28,.09,.45,20),gold,0,.69,0,1,1,1);
   for(const j of [-1,1])part3(cup,new T.TorusGeometry(.132,.026,6,20),gold,j*.24,.72,0,.78,1.18,1);
   const bottle=pivot(room,x-1.38,y+.035,2.3);
   ball3(bottle,0x134731,0,.23,0,.17,.51,.17);box3(bottle,gold,0,.472,0,.067,.18,.067)
  });
  for(let i=0;i<2;i++){
   let n=i?370:620,buffer=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(n*3),3),col=new T.BufferAttribute(new Float32Array(n*3),3);
   buffer.setAttribute('position',pos);buffer.setAttribute('color',col);
   for(let k=0;k<n;k++)col.setXYZ(k,...new T.Color(i?0xfff4ce:[0xc5fa49,0x9282ff,0xffc642,0xf6576e][k%4]).toArray());
   const particles=new T.Points(buffer,new T.PointsMaterial({vertexColors:true,size:i?.041:.093,transparent:true,opacity:.9}));room.add(particles);particles.frustumCulled=false;
   floating.push(pos)
  }
  return {room,draw(t){
   floating.forEach((a,i)=>{for(let k=0;k<a.count;k++){
    const u=(k*.618+t*(i?.96:.31))%1;
    if(!i)a.setXYZ(k,8*Math.sin(k*16)+.51*Math.cos(t+k),7-7*u,4*Math.cos(k*19));
    else{let j=k%tops.length;a.setXYZ(k,[0,-4,4][j]-1.38-u*(1.18+.53*Math.sin(k)),[1.85,1.39,1.1][j]+u*(7+Math.cos(k))-8*u*u,2.3+u*1.14*Math.cos(k*13))}
   }a.needsUpdate=true})
  },dispose(){
   for(const m of items)m.dispose();
   room.traverse(o=>{if(o.geometry?.type==='PlaneGeometry'&&o.material.map?.isCanvasTexture&&o.parent===room)o.material.map.dispose();
    if(o.parent===room&&o.isPoints){o.geometry.dispose();o.material.dispose()}
    if(o.isMesh&&!o.parent?.userData?.paint&&!Object.values(rivalTemplates).some(b=>b.children.some(x=>x.geometry===o.geometry))&&o.geometry!==unitBox&&o.geometry!==unitBall&&o.parent===room)o.geometry.dispose()
   })
  }}
 }
 function stage(dt){
  clock+=dt;celebration.draw(clock);cam.clearViewOffset();cam.fov=clamp(51/cam.aspect,31,82);
  cam.position.set(Math.sin(clock*.43)*1.3,3.95,15.6*Math.max(1,.62/cam.aspect));cam.lookAt(0,1.98,0);cam.updateProjectionMatrix();renderer.render(celebration.room,cam)
 }
 function key(code){
  if(intro){if(['Escape','Space','Enter'].includes(code))skip();return true}
  if(inspect&&code==='Escape'){$('shut').click();return true}
  if(podium){if(code==='Escape')$('leaveStage').click();return true}
  return false
 }
 return {get running(){return inspect&&running},get active(){return inspect||!!intro||podium},get intro(){return intro},get podium(){return podium},reset,key,begin,camera,stage}
}
