function raceEffects(){
 const water={value:0},rain={value:0},day={value:1},rubber={value:0},damage={value:0},dusk={value:0};
 let dry=0;
 const drift={value:0},flash={value:0},drying={value:0};
 const skyMat=sky.material;Object.assign(skyMat.uniforms,{day,rain,dusk,drift,flash});
 skyMat.fragmentShader='uniform float day,rain,dusk,drift,flash;\n'+skyMat.fragmentShader.replace('#include <colorspace_fragment>',`
   vec3 clouds=mix(gl_FragColor.rgb,vec3(.205,.246,.285),rain*.79);
   vec2 scroll=vec2(drift*.00084,0.);
   float layer=above(uv+scroll).r;
   clouds=mix(clouds,above(uv+scroll).rgb,smoothstep(.04,.22,d.y)*.86*(1.-rain*.62));
   clouds+=smoothstep(.03,.35,d.y)*rain*(layer-.45)*.22;
   if(flash>0.){
    float strike=fract(.72+floor(drift/19.7)*.387);
    float bend=.003*sin(uv.y*341.)+.0016*sin(uv.y*785.)+.009*sin(uv.y*66.);
    float bolt=(1.-smoothstep(.00016,.0012,abs(uv.x-strike+bend)))*smoothstep(.535,.59,uv.y);
    clouds+=vec3(.64,.74,1.)*flash*(1.+bolt*8.);
   }
   float horizon=1.-smoothstep(.0,.38,d.y);
   clouds=mix(clouds,vec3(1.,.30,.065),horizon*dusk*.61);
   gl_FragColor.rgb=clouds*mix(vec3(.012,.023,.061),vec3(1.),day);
   #include <colorspace_fragment>`);
 const hemi=scene.children.find(o=>o.isHemisphereLight);
 const pathTex=new T.DataTexture(Uint8Array.from(guide.offset,v=>Math.round(127.5+clamp(v,-5,5)*25.5)),N,1,T.RedFormat);
 pathTex.minFilter=pathTex.magFilter=T.LinearFilter;pathTex.needsUpdate=true;
 const roadCompile=roadMaterial.onBeforeCompile;
 roadMaterial.onBeforeCompile=sh=>{
  roadCompile(sh);Object.assign(sh.uniforms,{wet:water,rubber,drying,pathTex:{value:pathTex}});
  sh.fragmentShader='uniform sampler2D pathTex;uniform float wet,rubber,drying;\n'+sh.fragmentShader.replace('float rubber=','float grooves=').replace('1.-rubber-tire','1.-grooves-tire').replace('#include <color_fragment>',`
   float puddle=smoothstep(.10,.57,texture2D(map,coord*vec2(.36,.13)).r+.14*sin(coord.y*2.8+coord.x*6.));
   float toLine=lateral-10.*(texture2D(pathTex,vec2(coord.y/${(lengthM/10).toFixed(1)},.5)).r-.5);
   float film=wet*(.53+.47*puddle)*(1.-drying*exp(-toLine*toLine*.28));
   diffuseColor.rgb*=1.-film*.49-rubber*.25*exp(-line*line);
   #include <color_fragment>`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=mix(.73,.058,film);
    ${city?`float shine=pow(abs(lateral)*.142,2.)*(.08+film*.87);
    float streak=pow(.5+.5*cos(coord.y*2.618+grain*1.3),6.);
    totalEmissiveRadiance+=shine*(mix(vec3(.04,.46,.98),vec3(1.,.03,.23),step(0.,lateral))*.41+vec3(.33,.5,.69)*streak);`:''}
   `)
 };
 // Deform the player's body and wing only; rival materials remain independent.
 for(const material of [mats.Amethyst,mats.Trim,mats.LED]){
  const before=material.onBeforeCompile;material.userData.bends=true;
  if(material===mats.Trim)material.customProgramCacheKey=()=>'trim that bends';
  material.onBeforeCompile=sh=>{
   before(sh);sh.uniforms.damage=damage;
   sh.vertexShader='uniform float damage;varying vec3 bodyPos;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    bodyPos=position;
    if(position.z>1.62&&position.y>.94)transformed.y-=damage*(.16+.13*position.x);
    else if(abs(position.z)>1.91)transformed.z-=sign(position.z)*damage*.19*smoothstep(1.91,2.36,abs(position.z));
   `);
   sh.fragmentShader='uniform float damage;varying vec3 bodyPos;\n'+sh.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    float scrape=sin(bodyPos.y*391.+bodyPos.z*19.+sin(bodyPos.z*18.)*1.2);
    if(bodyPos.y<.64&&abs(bodyPos.x)>.72&&scrape>1.-damage*.51)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.41),.77);
   `)
  }
 }
 const lamp=new T.SpotLight(0xfff4df,0,108,.34,.54,1.27);
 vehicle.add(lamp,lamp.target);
 // The headlights. In the menu the same lamp lights the car (menu.js).
 function headlights(){lamp.position.set(0,.66,-2.42);lamp.target.position.set(0,-.9,-33);lamp.angle=.34;lamp.penumbra=.54;lamp.color.set(0xfff4df)}
 headlights();
 const pitMat=new T.MeshBasicMaterial({color:0xa5ff45,side:T.DoubleSide});
 const pitStrip=(left,right,start,end,y,mat)=>{
  let xyz=[];
  for(let i=start;i<end;i++)for(let [k,b] of [[0,left],[0,right],[1,left],[1,left],[0,right],[1,right]])xyz.push(...point(i+k,b,y));
  let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.computeVertexNormals();scene.add(new T.Mesh(g,mat))
 };
 pitStrip(8.15,14.7,-196,116,.016,new T.MeshLambertMaterial({color:0x363944,side:T.DoubleSide}));
 for(let b of [8.35,14.3])pitStrip(b,b+.13,-196,116,.03,pitMat);
 for(let i=-93;i<=-38;i+=6)pitStrip(8.55,14.16,i,i+1,.032,pitMat);
 const glassCtx=$('windscreen').getContext('2d');
 const spots=Array.from({length:550},()=>[Math.random(),Math.random(),Math.random()]);
 const strokes=new Float32Array(3500*18),geo=new T.BufferGeometry();
 let attr=new T.BufferAttribute(strokes,3);attr.setUsage(T.DynamicDrawUsage);geo.setAttribute('position',attr);geo.setDrawRange(0,0);
 const trails=new T.Mesh(geo,new T.MeshBasicMaterial({color:0x131317,transparent:true,opacity:.59,side:T.DoubleSide,depthWrite:false}));
 trails.frustumCulled=false;scene.add(trails);
 let pointer=0,prev=[],lastStamp=-1,brakeHeat=0;
 const particleTex=canvas(64,64),radial=particleTex.createRadialGradient(32,32,0,32,32,32);
 radial.addColorStop(0,'#fff');radial.addColorStop(1,'#ffffff00');particleTex.fillStyle=radial;particleTex.fillRect(0,0,64,64);
 let cloudMap=texture(particleTex);
 const pool=Array.from({length:88},()=>{
  let sprite=new T.Sprite(new T.SpriteMaterial({map:cloudMap,transparent:true,depthWrite:false}));sprite.visible=false;scene.add(sprite);
  return {sprite,life:0,velocity:V()}
 });
 let next=0;
 function puff(pos,type,speed,h){
  const a=pool[next++%pool.length],s=a.sprite;
  s.visible=true;s.position.copy(pos);
  const hot=type===2;
  a.type=type;a.life=a.duration=hot?.13+.23*Math.random():.45+.55*Math.random();
  s.material.color.set(hot?0xffae30:type===3?0x9f784a:0xe2e5eb);if(hot)s.material.color.multiplyScalar(3);
  s.material.blending=hot?T.AdditiveBlending:T.NormalBlending;
  a.velocity.set((Math.random()-.5)*5+Math.sin(h)*speed*.19,hot?Math.random()*3.7:1.15,(Math.random()-.5)*5-Math.cos(h)*speed*.19);
  s.material.rotation=hot?Math.random()*2:0
 }
 function stripe(w,pos,k){
  let last=prev[k];prev[k]=pos;
  if(!last||last.distanceTo(pos)>3)return;
  const dx=.13*Math.cos(car.h),dz=.13*Math.sin(car.h);let i=18*pointer;
  for(let [v,j] of [[last,-1],[last,1],[pos,1],[last,-1],[pos,1],[pos,-1]]){
   strokes[i++]=v.x+j*dx;strokes[i++]=v.y+.025;strokes[i++]=v.z+j*dz
  }
  pointer=(pointer+1)%3500;attr.needsUpdate=true;geo.setDrawRange(0,Math.min(21000,geo.drawRange.count+6))
 }
 function particles(state,elapsed){
  const speed=Math.abs(car.u),wet=state.rain;
  if(!paused&&phase==='drive'&&started&&state.t-lastStamp>=.022){
   lastStamp=state.t;
   let scrape=state.collision>0||speed>26&&car.wheels.some(w=>w.travel>.047||w.bump>.028)||speed>67&&car.z>.017&&Math.sin(state.t*17)>.63;
   car.wheels.forEach((w,k)=>{
    const pos=V(w.b,0,-w.a*1.36).applyQuaternion(vehicle.quaternion).add(vehicle.position);
    const slide=speed>6&&(car.slip>.15||w.lock>.39);
    if(slide&&!car.dirt&&wet<.56){stripe(w,pos,k);if(k>=2||w.lock>.3)puff(pos,0,speed,car.h)}
    else prev[k]=null;
    if(k>=2&&speed>9&&(car.dirt||wet>.18))puff(pos,car.dirt?3:1,speed,car.h);
    if(k>=2&&scrape)for(let i=0;i<4;i++)puff(V(.73*w.j,.14,2.32).applyQuaternion(vehicle.quaternion).add(vehicle.position),2,speed,car.h)
   });
   if(field)for(let b of field.bots){
    let o=opponents[b.id];if(!o.visible||b.v<12||o.position.distanceTo(vehicle.position)>68)continue;
    if(wet>.18||b.mistake>.62)puff(V(0,.1,1.95).applyQuaternion(o.quaternion).add(o.position),wet>.18?1:0,b.v,b.h||track[wrap(Math.floor(b.s/2))].h)
   }
  }
  for(let a of pool){
   if(a.life<=0)continue;
   let p=a.sprite;a.life-=elapsed;
   p.visible=a.life>0&&phase==='drive';if(!p.visible)continue;
   let r=a.life/a.duration;
   p.position.addScaledVector(a.velocity,elapsed);
   if(a.type===2){a.velocity.y-=elapsed*11;p.scale.set(.095,.48,1);p.material.opacity=r}
   else{let w=.54+2*(1-r);p.scale.set(w,w*.82,1);p.material.opacity=r*(a.type===1?.29:.43)}
  }
 }
 function screenWeather(state){
  const c=glassCtx,el=c.canvas,inside=mode===1||mode===3,wet=state.rain;
  el.hidden=phase!=='drive'||(!inside&&wet<.01);
  if(el.hidden)return;
  const w=uhd?1440:960,h=Math.round(w*innerHeight/innerWidth);
  if(el.width!==w||el.height!==h){el.width=w;el.height=h}
  c.clearRect(0,0,w,h);
  if(inside){c.save();c.beginPath();c.rect(0,0,w,h*.55);c.clip()}
  c.strokeStyle='#def4ff88';c.lineWidth=1;c.beginPath();
  for(let i=0;i<wet*400;i++){
   let [x,y,k]=spots[i],u=x*w,v=((y+state.t*(.88+k))%1)*h;
   c.moveTo(u,v);c.lineTo(u+(x-.5)*car.u*.42,v+8+k*13)
  }
  c.stroke();
  if(inside){
   for(let i=0;i<state.dirt*240;i++){
    let [x,y,k]=spots[i];c.fillStyle='rgba(48,32,18,'+(.24+k*.5)+')';c.beginPath();c.ellipse(x*w,y*h*.55,1+3*k,.7+2*k,x*4,0,7);c.fill()
   }
   const phaseW=state.t*5,angle=-Math.PI*.5+Math.sin(phaseW)*1.18;
   const radius=Math.hypot(w*.48,h*.25);
   for(let i=0;i<wet*310;i++){
    const [x,y,k]=spots[i],u=x*w,v=y*h*.55;
    const rel=(Math.atan2(v-h*.58,u-w*.49)+Math.PI*.5)/1.18;
    let size=(.9+2.6*k)*w/960;
    if(state.wiper&&Math.abs(rel)<1&&Math.hypot(u-w*.49,v-h*.58)<radius){
     const a=Math.asin(rel),age=Math.min((phaseW-a+2*Math.PI)% (2*Math.PI),(phaseW-Math.PI+a+2*Math.PI)% (2*Math.PI));
     size*=Math.min(1,age*.35)
    }
    c.beginPath();c.ellipse(u,v,size,size*1.4,.1,0,7);c.fillStyle='#16294955';c.fill();
    c.strokeStyle='#d2f3ff99';c.beginPath();c.arc(u,v,size,.28,2.35);c.stroke()
   }
   if(state.wiper){
    c.translate(w*.49,h*.58);
    c.save();c.globalCompositeOperation='destination-out';c.beginPath();c.moveTo(0,0);c.arc(0,0,radius,angle-.045,angle+.045);c.closePath();c.fillStyle='rgba(0,0,0,.88)';c.fill();c.restore();c.rotate(angle);c.fillStyle='#17181d';c.fillRect(0,-2,radius,4);c.fillRect(radius*.23,-5,radius*.77,10)
   }
   c.restore()
  }
 }
 function environment(state){
  const dynamic=!!profile.shadow&&!(qualityKey==='auto'&&state.rain>.62);
  if(renderer.shadowMap.enabled!==dynamic){renderer.shadowMap.enabled=dynamic;renderer.shadowMap.needsUpdate=true}
  const night=1-state.sun,wet=state.rain,warm=Math.sin(Math.PI*state.sun);
  drift.value=state.t||0;
  flash.value=wet>.68&&drift.value%19.7>19.41?.76*Math.sin(Math.PI*(drift.value%19.7-19.41)/.29)**2:0;
  water.value=state.water??wet;dry=state.drying??0;drying.value=dry;
  rain.value=wet;day.value=state.sun;dusk.value=warm;damage.value=state.damage;rubber.value=state.rubber;
  roadMaterial.roughness=.73-.51*wet;roadMaterial.envMapIntensity=.26+.61*wet;
  hemi.intensity=(.22+.89*state.sun)*(1-.25*wet);
  sun.intensity=flash.value*4+3.55*(1-.84*wet)*state.sun;
  sun.color.setRGB(1,.84-.5*warm,.73-.6*warm);
  sun.position.y=vehicle.position.y+Math.max(15,78*state.sun);
  if(state.light==='Sunrise'||state.light==='Day cycle'&&Math.sin(state.t/52)<0)sun.position.x=vehicle.position.x-63;
  scene.fog.color.setRGB(.42,.49,.57).multiplyScalar(.029+.971*state.sun);
  scene.fog.density=.00078+wet*.0021+night*.00066;
  lamp.intensity=(night*630+wet*133)*(1-.78*state.damage);
  mats.LED.emissiveIntensity=state.damage>.68?.04:1+night*2;
  brakeHeat=car.brake>.05?3:.72;mats.Ruby.emissiveIntensity=brakeHeat;
  for(let a of [mats.Amethyst,mats.Trim,mats.RivalTrim,glass])a.envMapIntensity=1.05-.93*night
 }
 function clear(){
  headlights();pointer=0;prev=[];lastStamp=-1;geo.setDrawRange(0,0);
  for(let a of pool){a.life=0;a.sprite.visible=false}
  $('windscreen').hidden=true
 }
 return {environment,particles,screenWeather,clear,lamp}
}
