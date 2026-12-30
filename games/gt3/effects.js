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
 // Rain, dirt and the wiper on the glass. The graphics chip paints all of it. The page only tells it how late it is and how wet.
 // spot: place on the glass, size (0 to 1), and how much rain or dirt there must be until it is seen.
 // part: which end, which side, and what it is (0 rain, 1 dirt, 2 drop, 3 wiper). The glass is 960 wide.
 const spots=[],parts=[];
 const onGlass=(kind,count)=>{
  for(let i=0;i<count;i++){
   const spot=[Math.random(),Math.random(),Math.random(),i/count];
   for(const [end,side] of [[0,-1],[0,1],[1,1],[0,-1],[1,1],[1,-1]]){spots.push(...spot);parts.push(end,side,kind)}
  }
 };
 onGlass(0,400);onGlass(1,240);onGlass(2,310);onGlass(3,2);
 const wetness={time:{value:0},speed:{value:0},wet:{value:0},dirt:{value:0},swing:{value:-1},inside:{value:0},high:{value:540},px:{value:1}};
 const pane=new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({transparent:true,premultipliedAlpha:true,depthTest:false,depthWrite:false,uniforms:wetness,vertexShader:`
attribute vec4 spot;attribute vec3 part;uniform float time,speed,wet,dirt,swing,inside,high,px;varying vec3 at,more;
void main(){
 float kind=part.z,k=spot.z;bool seen=inside>.5;
 vec2 p,end=vec2(part.x*2.-1.,part.y),place=spot.xy*vec2(960.,high*.55),pivot=vec2(470.4,high*.58);
 float reach=length(vec2(460.8,high*.25));
 if(kind<.5){
  vec2 way=vec2((spot.x-.5)*speed*.42,8.+k*13.);
  p=vec2(spot.x*960.,fract(spot.y+time*(.88+k))*high)+way*part.x+normalize(vec2(-way.y,way.x))*part.y*(.5+px);
  at=vec3(0.,part.y*(.5+px)/px,0.);seen=wet>spot.w;
 }else if(kind<1.5){
  float turn=spot.x*4.;vec2 r=vec2(1.+3.*k,.7+2.*k);
  p=place+mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*(end*(r+px));
  at=vec3(end*(r+px)/r,r.y/px);seen=seen&&dirt>spot.w;
 }else if(kind<2.5){
  float s=.9+2.6*k,side=(atan(place.y-pivot.y,place.x-pivot.x)+1.570796)/1.18;
  if(swing>=0.&&abs(side)<1.&&distance(place,pivot)<reach){
   float a=asin(side);s*=min(1.,min(mod(swing-a,6.283185),mod(swing-3.141593+a,6.283185))*.35);
  }
  at=vec3(end*vec2(s+.5+px,s*1.4+.5+px),s);p=place+at.xy;seen=seen&&wet>spot.w;
 }else{
  float a=-1.570796+sin(swing)*1.18,blade=1.-step(.25,spot.w);
  p=pivot+mat2(cos(a),sin(a),-sin(a),cos(a))*vec2(reach*mix(.23*blade,1.,part.x),part.y*(2.+3.*blade));seen=seen&&swing>=0.;
 }
 more=vec3(k,kind,p.y/high);
 gl_Position=seen?vec4(p.x/480.-1.,1.-2.*p.y/high,0.,1.):vec4(2.,2.,2.,1.);
}`,fragmentShader:`
uniform float inside,px;varying vec3 at,more;
void main(){
 if(inside>.5&&more.z>.55)discard;
 if(more.y<.5)gl_FragColor=vec4(.871,.957,1.,1.)*.533*clamp(.5/px+.5-abs(at.y),0.,1.);
 else if(more.y<1.5)gl_FragColor=vec4(.188,.125,.071,1.)*(.24+.5*more.x)*clamp((1.-length(at.xy))*at.z+.5,0.,1.);
 else if(more.y<2.5){
  float s=max(at.z,.01),angle=atan(at.y,at.x),body=.333*clamp((1.-length(at.xy/vec2(1.,1.4))/s)*s/px+.5,0.,1.);
  float rim=.6*clamp((.5-abs(length(at.xy)-s))/px+.5,0.,1.)*step(.28,angle)*step(angle,2.35)*step(.05,s);
  gl_FragColor=vec4(.824,.953,1.,1.)*rim+vec4(.086,.161,.286,1.)*body*(1.-rim);
 }else gl_FragColor=vec4(.09,.094,.114,1.);
}`}));
 pane.geometry.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(parts.length),3)); // Not used, but three.js counts it.
 pane.geometry.setAttribute('spot',new T.Float32BufferAttribute(spots,4));pane.geometry.setAttribute('part',new T.Float32BufferAttribute(parts,3));
 pane.frustumCulled=false;pane.renderOrder=3;pane.visible=false;scene.add(notInMirror(pane));
 const strokes=new Float32Array(3500*18),geo=new T.BufferGeometry();
 let attr=new T.BufferAttribute(strokes,3);attr.setUsage(T.DynamicDrawUsage);geo.setAttribute('position',attr);geo.setDrawRange(0,0);
 const trails=new T.Mesh(geo,new T.MeshBasicMaterial({color:0x131317,transparent:true,opacity:.59,side:T.DoubleSide,forceSinglePass:true,depthWrite:false}));
 trails.frustumCulled=false;scene.add(notInMirror(trails));
 let pointer=0,prev=[],lastStamp=-1,brakeHeat=0,overcast=false;
 // Smoke, spray, dust and sparks: little clouds that always look at the camera, all of them drawn at once. The matrix of each one holds
 // its place and turn, its size, how strong it is and if it glows, and its colour.
 const clouds=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({transparent:true,premultipliedAlpha:true,depthWrite:false,vertexShader:`
varying vec2 at;varying vec4 tint;varying float glow;
void main(){
 at=position.xy*2.;tint=vec4(instanceMatrix[2].xyz,instanceMatrix[1].z);glow=instanceMatrix[1].w;
 float s=sin(instanceMatrix[0].w),c=cos(instanceMatrix[0].w);
 vec4 seen=viewMatrix*vec4(instanceMatrix[0].xyz,1.);seen.xy+=mat2(c,s,-s,c)*(position.xy*instanceMatrix[1].xy);
 gl_Position=projectionMatrix*seen;
}`,fragmentShader:`
varying vec2 at;varying vec4 tint;varying float glow;
void main(){
 gl_FragColor=vec4(tint.rgb,1.);
 #include <colorspace_fragment>
 float a=tint.a*max(0.,1.-length(at));gl_FragColor=vec4(min(gl_FragColor.rgb,1.)*a,a*(1.-glow));
}`}),88);
 clouds.instanceMatrix.setUsage(T.DynamicDrawUsage);clouds.frustumCulled=false;clouds.renderOrder=2;clouds.count=0;scene.add(notInMirror(clouds));
 const pool=Array.from({length:88},()=>({x:0,y:0,z:0,vx:0,vy:0,vz:0,life:0,duration:1,type:0,turn:0}));
 // 0 smoke, 1 spray, 2 sparks, 3 dust
 const cloudColour=[0xe2e5eb,0xe2e5eb,0xffae30,0x9f784a].map((c,i)=>new T.Color(c).multiplyScalar(i===2?3:1));
 let next=0;
 function puff(pos,type,speed,h){
  const a=pool[next++%pool.length],hot=type===2;
  a.x=pos.x;a.y=pos.y;a.z=pos.z;a.type=type;a.life=a.duration=hot?.13+.23*Math.random():.45+.55*Math.random();
  a.vx=(Math.random()-.5)*5+Math.sin(h)*speed*.19;a.vy=hot?Math.random()*3.7:1.15;a.vz=(Math.random()-.5)*5-Math.cos(h)*speed*.19;
  a.turn=hot?Math.random()*2:0
 }
 const spotOn=new T.Vector3(); // A place on a car, in the world.
 function stripe(w,pos,k){
  let last=prev[k];prev[k]=pos;
  if(!last||last.distanceTo(pos)>3)return;
  const dx=.13*Math.cos(car.h),dz=.13*Math.sin(car.h);let i=18*pointer;
  for(let [v,j] of [[last,-1],[last,1],[pos,1],[last,-1],[pos,1],[pos,-1]]){
   strokes[i++]=v.x+j*dx;strokes[i++]=v.y+.025;strokes[i++]=v.z+j*dz
  }
  attr.addUpdateRange(18*pointer,18);attr.needsUpdate=true;pointer=(pointer+1)%3500;geo.setDrawRange(0,Math.min(21000,geo.drawRange.count+6))
 }
 function particles(state,elapsed){
  const speed=Math.abs(car.u),wet=state.rain;
  if(!paused&&phase==='drive'&&started&&state.t-lastStamp>=.022){
   lastStamp=state.t;
   let scrape=state.collision>0||speed>26&&car.wheels.some(w=>w.travel>.047||w.bump>.028)||speed>67&&car.z>.017&&Math.sin(state.t*17)>.63;
   car.wheels.forEach((w,k)=>{
    const pos=spotOn.set(w.b,0,-w.a*1.36).applyQuaternion(vehicle.quaternion).add(vehicle.position);
    const slide=speed>6&&(car.slip>.15||w.lock>.39);
    if(slide&&!car.dirt&&wet<.56){stripe(w,pos.clone(),k);if(k>=2||w.lock>.3)puff(pos,0,speed,car.h)}
    else prev[k]=null;
    if(k>=2&&speed>9&&(car.dirt||wet>.18))puff(pos,car.dirt?3:1,speed,car.h);
    if(k>=2&&scrape)for(let i=0;i<4;i++)puff(pos.set(.73*w.j,.14,2.32).applyQuaternion(vehicle.quaternion).add(vehicle.position),2,speed,car.h)
   });
   if(field)for(let b of field.bots){
    let o=opponents[b.id];if(!o.visible||b.v<12||o.position.distanceTo(vehicle.position)>68)continue;
    if(wet>.18||b.mistake>.62)puff(spotOn.set(0,.1,1.95).applyQuaternion(o.quaternion).add(o.position),wet>.18?1:0,b.v,b.h||track[wrap(Math.floor(b.s/2))].h)
   }
  }
  const m=clouds.instanceMatrix.array;let i=0,n=0;
  for(const a of pool){
   if(a.life<=0)continue;
   a.life-=elapsed;if(a.life<=0||phase!=='drive')continue;
   const r=a.life/a.duration,hot=a.type===2,w=hot?.095:.54+2*(1-r),c=cloudColour[a.type];
   a.x+=a.vx*elapsed;a.y+=a.vy*elapsed;a.z+=a.vz*elapsed;if(hot)a.vy-=elapsed*11;
   m[i]=a.x;m[i+1]=a.y+(hot?0:w*.32);m[i+2]=a.z;m[i+3]=a.turn; // Smoke stands on the road, or the road would cut it in half.
   m[i+4]=w;m[i+5]=hot?.48:w*.82;m[i+6]=hot?r:r*(a.type===1?.29:.43);m[i+7]=hot?1:0;
   m[i+8]=c.r;m[i+9]=c.g;m[i+10]=c.b;i+=16;n++
  }
  clouds.count=n;clouds.visible=n>0;if(n)clouds.instanceMatrix.needsUpdate=true
 }
 function screenWeather(state){
  const inside=mode===1||mode===3;
  pane.visible=state.rain>=.01||inside&&(state.dirt>.01||state.wiper);if(!pane.visible)return;
  wetness.time.value=state.t;wetness.speed.value=car.u;wetness.wet.value=state.rain;wetness.dirt.value=state.dirt;wetness.swing.value=state.wiper?state.t*5%6.283185:-1;
  wetness.inside.value=inside?1:0;wetness.high.value=960/cam.aspect;wetness.px.value=960/renderer.domElement.width
 }
 function environment(state){
  // In heavy rain there is hardly any sun. On Auto its shadows are left out then: the picture of them is wiped once and not drawn again.
  // They must not be switched off, because then the chip has to make all its shaders new, and the race stands still for a moment.
  const dark=qualityKey==='auto'&&state.rain>.62;
  if(dark&&!overcast&&sun.shadow.map){
   renderer.setRenderTarget(sun.shadow.map);renderer.setClearColor(0xffffff,1);renderer.clear();renderer.setClearColor(0,1);renderer.setRenderTarget(null)
  }
  overcast=dark;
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
  for(let a of [mats.Amethyst,mats.Trim,mats.RivalTrim,fleet.material,glass])a.envMapIntensity=1.05-.93*night
 }
 function clear(){
  headlights();pointer=0;prev=[];lastStamp=-1;geo.setDrawRange(0,0);
  for(const a of pool)a.life=0;
  clouds.visible=pane.visible=false
 }
 return {environment,particles,screenWeather,clear,lamp,pane,get overcast(){return overcast}}
}
