// One 256 m sector owns its terrain and all of the scenery growing on it.
function buildAlps(){
 const L=256,step=4,chunks=new Map(),xs=[0],clock={value:0};
 for(let x=4;x<2050;x+=x<184?4:x<340?8:x<650?16:x<1000?31:53)xs.push(x);
 xs.unshift(...xs.slice(1).reverse().map(x=>-x));
 const W=xs.length;
 function texture(data,size){
  const tex=new T.DataTexture(data,size,size);
  Object.assign(tex,{wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,needsUpdate:true});
  return tex
 }
 const grain=new Uint8Array(256*256*4);
 function tiled(x,y,n){
  const i=floor(x),j=floor(y),u=smooth(x-i),v=smooth(y-j);
  return mix(mix(hash(i%n,j%n),hash((i+1)%n,j%n),u),mix(hash(i%n,(j+1)%n),hash((i+1)%n,(j+1)%n),u),v)
 }
 for(let i=0;i<65536;i++){
  const x=i%256,y=i>>8;
  let a=0,b=0;
  for(let n=4,w=.46;n<=256;n*=2,w*=.565){
   const h=tiled(x*n/256,y*n/256,n);a+=h*w;b+=abs(2*h-1)*w
  }
  grain.set([min(255,a*250),min(255,b*250),hash(x,y)*255,255],i*4)
 }
 const tex=texture(grain,256);
 function geometry(pos,idx,colors,uv){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);
  if(colors)g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  return g
 }
 function add(parent,g,m){
  const obj=new T.Mesh(g,m);parent.add(obj);return obj
 }
 const rock=new T.ShaderMaterial({extensions:{derivatives:true},side:T.DoubleSide,vertexColors:true,uniforms:{...daylight.uniforms,tex:{value:tex},time:clock},
 vertexShader:`varying vec3 p,N,info;
 void main(){p=position;N=normal;info=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
 fragmentShader:daylight.atmosphere+daylight.shadows+`varying vec3 p,N,info;uniform sampler2D tex;uniform float time;
 void main(){
  vec3 face=normalize(cross(dFdx(p),dFdy(p)));
  vec3 n=normalize(mix(N,face,.32)), w=n*n;w*=w;w/=max(.001,dot(w,vec3(1.)));
  vec3 q=p*.026;
  vec2 warp=texture2D(tex,vec2(q.x-.8*q.z,q.y+.65*q.z)*.32).rg-.5;
  q+=vec3(warp.x,warp.y,warp.x-warp.y)*.43;q.y+=.24*q.x+.12*q.z+.24*sin(q.x*.76+q.z*.62)+.112*sin(q.x*1.4-q.z*1.7);
  vec3 a=texture2D(tex,q.zy).rgb*w.x+texture2D(tex,q.xz).rgb*w.y+texture2D(tex,q.xy).rgb*w.z;
  vec3 b=texture2D(tex,vec2(q.x+.43*q.z,q.y+.29*q.z)*5.7).rgb;
  vec3 fine=texture2D(tex,vec2(q.x+.72*q.y,q.z+.26*q.y)*14.7).rgb;
  float detail=(a.r-.5)*.83+(b.r-.5)*.62+(b.b-.5)*.21+(fine.r-.5)*.32;
  vec3 rough=vec3(a.g-.46,b.r-.48,a.r-.5);
  n=normalize(n+rough*.65);
  // Terrain stores creek distance here (within +/- 2200 m). Tunnel vertices
  // encode their lengthwise position below that range.
  if(info.b< -3900.){
   // The two mouths light the passage from opposite ends.
   float u=-info.b-4000.;
   float entrance=exp(-u*8.),exitLight=exp(-(1.-u)*6.);
   vec3 ray=normalize(p-cameraPosition);
   vec3 axis=normalize(vec3(0.,-.271,-1.));
   float facet=dot(n,axis);
   float seam=p.y*.81+p.x*.26-p.z*.09+2.8*a.g+.78*b.r;
   float fracture=pow(1.-abs(sin(seam)),5.);
   float frost=smoothstep(.42,.69,info.r+.55*detail+.17*fracture);
   vec3 slate=mix(vec3(.11,.135,.17),vec3(.42,.39,.36),clamp(.48+detail*1.6+.12*sin(seam),0.,1.));
   vec3 ice=mix(vec3(.065,.29,.37),vec3(.74,.91,.98),clamp(.32+detail*1.5+.55*fracture,0.,1.));
   vec3 surface=mix(slate*(1.-.46*fracture),ice,frost);
   float relief=clamp(.82+detail+.36*facet+.23*n.y,.26,1.45)*info.g;
   vec3 bounce=vec3(.32,.46,.64)+vec3(.62,.75,.96)*entrance*(1.-facet);
   vec3 amber=vec3(1.,.63,.29);
   bounce+=amber*exitLight*(1.7+1.55*facet);
   float shine=pow(max(0.,dot(reflect(ray,n),axis)),17.);
   vec3 wall=surface*bounce*relief+vec3(.04,.14,.19)*frost;
   wall+=amber*(.13+.72*frost)*shine*(.15+exitLight);
   float haze=1.-exp(-min(distance(p,cameraPosition),100.)*.0038);
   wall=mix(wall,mix(vec3(.25,.35,.49),amber,exitLight),haze);
   gl_FragColor=vec4(aerial(wall,p),1.);
   return;
  }
  float up=n.y, h=info.r;
  float snow=smoothstep(.54,.69,up+detail*.62+clamp((h-133.)*.006,-1.2,.64));
  float grass=step(-10.,h)*smoothstep(.56,.86,up+detail*.45)*(1.-smoothstep(95.,185.,h));
  float bands=sin(q.y*11.+a.x*8.+b.r*2.8);
  vec3 stone=mix(vec3(.17,.192,.22),vec3(.51,.47,.43),clamp(.45+detail*1.23+.035*bands-.23*a.g,0.,1.));
  vec3 c=mix(stone, mix(vec3(.12,.21,.135),vec3(.375,.415,.24),a.r+detail),grass);
  c=mix(c,vec3(.89,.943,1.),snow);
  float visibility=cover(p)*sunlit(p,n);
  float diffuse=max(0.,dot(n,solar));
  vec3 viewDir=normalize(p-cameraPosition);
  float glow=pow(max(0.,dot(viewDir,solar)),12.);
  float occlusion=clamp(info.g,.27,1.);
  float light=visibility*diffuse;
  vec3 ambient=mix(vec3(.355,.382,.509),vec3(.65,.703,.853),.5+.5*up);
  vec3 direct=vec3(1.48,.865,.393)*pow(light,.78);
  c*=((ambient+direct)*occlusion)*(1.+detail*.29);
  vec3 ice=vec3(.51,.602,.756)*(.75+.19*up)+vec3(.77,.445,.186)*sqrt(light);
  c=mix(c,ice*(.87+.13*occlusion)+.115*detail,snow);
  c+=vec3(.86,.48,.17)*glow*visibility*pow(1.-max(0.,dot(-viewDir,n)),3.)*.27;
  c+=vec3(.033,.043,.072)*(1.-occlusion);
  // Water flows across the lower shelf, below the lip of the waterfall.
  float down=-p.z,sector=floor(down/1024.);
  float along=down-1024.*sector;
  float side=mod(sector,2.)<1.?-1.:1.;
  float lip=1024.*sector+168.;
  float origin=smoothstep(480.,960.,lip)*(62.*sin(.004*lip)+29.*sin(.007*lip))+100.*side;
  float crossValley=(origin-p.x)*side;
  float branch=along-148.-crossValley*.23-2.3*sin(.13*crossValley);
  float bank=abs(info.b)+detail*3.;
  if(crossValley>0.&&info.b*side>0.&&along<195.)bank=min(bank,abs(branch)*1.92+detail*3.);
  if(bank<7.){
   vec2 flow=vec2(info.b*.086,p.z*.037+time*.21);
   if(abs(info.b)>5.)flow=vec2(branch*.16,crossValley*.037-time*.28);
   float surf=texture2D(tex,flow+warp*.22).r;
   float frost=texture2D(tex,flow*vec2(2.8,3.4)+vec2(.1,time*.2)).g;
   vec3 water=mix(vec3(.061,.26,.28),vec3(.37,.7,.72),surf);
   float foam=smoothstep(.59,.85,frost*.44+surf*.55+bank*.042);
   water=mix(water,vec3(.8,.93,.98),foam)*vec3(.69,.69,.78);
   float reflection=pow(max(0.,dot(reflect(viewDir,n),solar)),16.);
   water+=visibility*vec3(1.,.62,.27)*(.14+.77*reflection);
   c=mix(c,stone*.64,1.-smoothstep(4.3,6.8,bank));
   c=mix(c,water,1.-smoothstep(3.4,4.1,bank));
  }
  c=aerial(c,p);
  // Integrate the lit parts of the view ray through a thin layer of valley mist.
  float haze=0.;
  vec3 endPoint=cameraPosition+viewDir*min(distance(cameraPosition,p),370.);
  vec3 start=(lightView*vec4(cameraPosition,1.)).xyz*.5+.5;
  vec3 stop=(lightView*vec4(endPoint,1.)).xyz*.5+.5;
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  for(int i=0;i<7;i++){
   vec3 point=mix(start,stop,(float(i)+jitter)/7.);
   haze+=step(point.z,texture2D(shadeMap,point.xy).x);
  }
  c+=vec3(1.,.616,.29)*(.037+.089*glow)*(haze/7.)*min(.98,distance(cameraPosition,p)/245.);

  gl_FragColor=vec4(c,1.);
 }`});
 function ground(x,d){
  const k=floor(d/L),patch=chunks.get(k);
  if(!patch||x<=xs[0]||x>=xs.at(-1))return height(x,d);
  let i=0,hi=W-1;
  while(hi-i>1){const mid=(hi+i)>>1;if(xs[mid]<=x)i=mid;else hi=mid}
  const j=floor((d-k*L)/step),u=(x-xs[i])/(xs[i+1]-xs[i]),v=(d-k*L)/step-j;
  const y=patch.heights,n=j*W+i,m=n+W;
  return u+v<=1?y[n]*(1-u-v)+y[n+1]*u+y[m]*v:y[m+1]*(u+v-1)+y[n+1]*(1-v)+y[m]*(1-u)
 }
 function* terrain(k){
  const root=new T.Group(),heights=new Float32Array(W*65),pos=[],idx=[],colors=[];
  const patch={root,heights,trees:[],bands:Array.from({length:32},()=>[])};
  yield patch;
  for(let j=0;j<=64;j++){
   if(j%4===0)yield;
   const d=k*L+j*step,base=slope(d);
   let horizon=-Infinity;
   for(let i=W-1;i>=0;i--){
    const x=xs[i],y=height(x,d),a=j*W+i;
    heights[a]=y;pos[a*3]=x;pos[a*3+1]=y;pos[a*3+2]=-d;
    const shade=clamp((horizon-y)/88,0,1);
    colors[3*a]=y-base;colors[3*a+1]=1-.41*shade;colors[3*a+2]=x-creek(d);
    horizon=max(y,horizon)-(x-xs[max(0,i-1)])*1.27;
    if(j&&i)idx.push(a-W-1,a-W,a-1,a-W,a,a-1)
   }
  }
  const g=geometry(pos,idx,colors);g.computeVertexNormals();daylight.cast(add(root,g,rock));
  yield* forest(patch,k);
  if((k%4+4)%4===0)waterfall(patch,k);
  if((k%4+4)%4===1)yield* cave(patch,k)
 }
 // Draw a seeded fir silhouette including layered, drooping boughs.
 const needles=new Uint8Array(256*256*4);
 function ink(x,y,r,c){
  for(let j=max(0,floor(y-r));j<=min(255,y+r);j++)for(let i=max(0,floor(x-r));i<=min(255,x+r);i++){
   const a=(j*256+i)*4;needles[a]=c*.76;needles[a+1]=c;needles[a+2]=c*.86;needles[a+3]=255
  }
 }
 for(let y=0;y<255;y++)ink(128,y,3.7-y*.013,47);
 for(let j=0;j<72;j++){
  const y=23+j*3.19,r=(1-y/264)*115*(.46+.64*hash(j,52)),s=j%2?1:-1;
  const brightness=42+hash(4,j)*84+j*.63;
  for(let i=0;i<r;i++){
   const x=128+s*i,v=y-.32*i+6*(i/r)**4+hash(i,j)*2;
   ink(x,v,1.1,brightness*.7);
   const length=(1+hash(i,2*j)*7)*(1-i/r*.48);
   if(hash(i+6,j)<.6)for(let u=0;u<length;u+=.95)ink(x+s*u*.95,v+u*.93,.79,brightness*(.87+hash(i,j+54)*.4)+2*u)
  }
 }
 const foliage=texture(needles,256);
 const pine=new T.ShaderMaterial({uniforms:{...daylight.uniforms,fir:{value:foliage}},vertexColors:true,side:T.DoubleSide,alphaTest:.27,
 vertexShader:`varying vec2 v;varying vec3 p,tint;
 void main(){v=uv;p=position;tint=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:daylight.atmosphere+daylight.shadows+`
 varying vec2 v;varying vec3 p,tint;uniform sampler2D fir;
 void main(){
  vec4 tree=texture2D(fir,v);if(tree.a<.27)discard;
  float light=cover(p)*sunlit(p,solar);
  vec3 c=sqrt(tree.rgb*tint)*vec3(.49,.51,.526);
  c+=light*vec3(.41,.259,.063)*(v.y*.76+.21)*tree.g;
  gl_FragColor=vec4(aerial(c,p),1.);
 }`});
 pine.map=foliage;
 function* forest(patch,k){
  const pts=[],idx=[],colors=[],uv=[];
  for(let j=0;j<1950;j++){
   if(j%240===0)yield;
   const seed=k*1123+j,d=k*L+hash(seed,27)*L,x=center(d)+(hash(seed,18)-.5)*430;
   const y=ground(x,d),h=y-slope(d),hill=Math.hypot(ground(x+2,d)-y,ground(x,d+2)-y);
   if(h>136||hill>3.15||abs(x-center(d))<13||noise(x/48,d/68)+hash(seed,89)*.3<.43)continue;
   const size=(7+hash(seed,33)*16)*(1-.48*h/155),r=size*.28,tint=.55+hash(seed,79)*.5;
   if(k%4===0){
    const ledge=fallsX(k*L+168),u=(ledge-x)*(k%8===0?-1:1);
    if(abs(d-(k*L+162))<20&&abs(x-ledge)<15)continue;
    if(u>0&&u<130&&abs(d-k*L-148-u*.23-2.3*sin(.13*u))<4)continue
   }
   const tree=[x,d,y,size,r];
   patch.trees.push(tree);
   patch.bands[floor((d-k*L)/8)].push(tree);
   const attr=patch.root.children[0].geometry.attributes.color;
   const ix=xs.indexOf(Math.round(x/4)*4),iz=Math.round((d-k*L)/step);
   if(ix>0&&iz>0&&iz<64){const m=iz*W+ix;for(const a of [m,m-1,m+W])attr.setY(a,max(.29,attr.getY(a)*.71))}
   for(let n=0;n<2;n++){
    const angle=n*PI/2+hash(seed,281)*PI,l=cos(angle)*r,z=sin(angle)*r,a=pts.length/3;
    pts.push(x-l,y-1,-d-z,x+l,y-1,-d+z,x+l,y+size,-d+z,x-l,y+size,-d-z);
    idx.push(a,a+1,a+2,a,a+2,a+3);uv.push(0,0,1,0,1,1,0,1);
    for(let m=0;m<4;m++){const c=tint*(m<2?.11:.46);colors.push(c*(.57+.27*hash(seed,32)),c,c*.49)}
   }
  }
  if(pts.length){const g=geometry(pts,idx,colors,uv);g.computeVertexNormals();daylight.cast(add(patch.root,g,pine))}
 }
 const water=new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,
 uniforms:{...daylight.uniforms,tex:{value:tex},time:clock},vertexShader:`
 varying vec2 v;varying vec3 world;uniform float time;
 void main(){
  v=uv;world=position;
  float wave=sin(uv.x*38.+uv.y*8.-time*2.1)+.45*sin(uv.x*93.-time*3.);
  world.xz+=vec2(.18,.26)*wave*uv.y;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
 }`,
 fragmentShader:daylight.atmosphere+`
 uniform sampler2D tex;uniform float time;varying vec2 v;varying vec3 world;
 void main(){
  float veil=step(1.5,v.x),x=v.x-2.*veil,y=v.y;
  // The mesh drops quadratically, so equal travel times stretch into longer streaks.
  float travel=y-time*.245;
  float warp=texture2D(tex,vec2(x*.8+veil,travel*.86)).r-.5;
  float s=x+warp*(.08+.16*y);
  float streams=texture2D(tex,vec2(s*1.8,y*.23+veil)).g;
  float plume=texture2D(tex,vec2(s*3.7,travel*1.55+veil)).r;
  float thread=texture2D(tex,vec2(s*12.,travel*2.5)).g;
  float foam=texture2D(tex,vec2(x*2.6+time*.06,travel*6.)).r;
  float air=smoothstep(.15,.95,y);
  float edge=smoothstep(0.,.19,min(x,1.-x)+warp*.16);
  float density=.51*streams+.62*plume+.24*thread+.31*air*foam;
  float alpha=edge*smoothstep(.28+.38*veil,.78+.27*veil,density)*(.94-.24*veil);
  vec3 deep=vec3(.105,.31,.38),cold=vec3(.49,.69,.78),lit=vec3(.95,.96,.95);
  vec3 c=mix(deep,cold,smoothstep(.17,.91,density+air*.17));
  float glint=smoothstep(.76,1.21,density+.15*thread+.13*air);
  c=mix(c,lit,glint*(.53+.47*cover(world)));
  c*=.85+.3*foam;
  gl_FragColor=vec4(aerial(c,world),alpha);
 }`});
 const mist=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time:clock,tex:{value:tex}},
 vertexShader:`uniform float time;varying float alpha,seed;
 void main(){
  seed=fract(position.x*23.7);
  float age=fract(time*(.22+.29*seed)+position.z*3.7);
  vec3 p=position+vec3((seed-.35)*14.,16.-7.*seed,5.+6.*seed)*age;
  vec4 eye=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*eye;
  gl_PointSize=clamp(5200.*(.35+age)/max(1.,-eye.z),1.,180.);
  alpha=.14*sin(3.14159*age)*smoothstep(2.,11.,-eye.z)*exp(-.0015*length(eye.xyz));
 }`,
 fragmentShader:`uniform sampler2D tex;varying float alpha,seed;
 void main(){
  float puff=texture2D(tex,gl_PointCoord*.46+seed).r;
  gl_FragColor=vec4(.88,.94,1.,alpha*puff*(1.-smoothstep(.02,.5,length(gl_PointCoord-.5))));
 }`});
 function waterfall(patch,k){
  const d=k*L+168,x=fallsX(d),y=ground(x,d+8),end=d-21,base=ground(x,end);
  if(y-base<24)return;
  const spray=[],surface=[];
  patch.fall={x,d,surface};
  for(let layer=0;layer<2;layer++){
   const pos=[],uv=[],idx=[],cols=32,rows=48;
   for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const v=j/rows,u=i/cols,a=pos.length/3;
    const stream=noise(u*13,k+layer*7)-.5;
    const px=x+(u-.5)*(17+v*v*(10+6*layer))+sin(v*7)*.68+stream*v;
    const z=-d-8+(29+stream*5+layer*2.8)*v;
    const py=mix(ground(px,d+8)+.46,ground(px,end)-3,v*v);
    pos.push(px,max(py,ground(px,-z)+.34),z);uv.push(u+layer*2,v);
    if(i&&j)idx.push(a-cols-2,a-cols-1,a-1,a-cols-1,a,a-1);
    // Sample the full width and drop, including the lip and landing.
    if(!layer&&i%4===0&&j%2===0)surface.push(V().fromArray(pos,a*3))
   }
   add(patch.root,geometry(pos,idx,null,uv),water).renderOrder=layer+1
  }
  for(let i=0;i<240;i++){
   const px=x+(hash(i,k)-.5)*26,dist=end+hash(i,6)*7;
   spray.push(px,ground(px,dist)+hash(25,i)*4,-dist)
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(spray,3));
  const cloud=new T.Points(g,mist);cloud.renderOrder=3;patch.root.add(cloud)
 }
 const nearby={distance:Infinity,pan:0},right=V();
 function waterfallAt(camera){
  const eye=camera.position;
  let closest=null,best=180*180;
  for(const {fall} of chunks.values()){
   if(!fall||abs(eye.z+fall.d)>210||abs(eye.x-fall.x)>200)continue;
   for(const p of fall.surface){
    const r=eye.distanceToSquared(p);
    if(r<best){closest=p;best=r}
   }
  }
  nearby.distance=closest?Math.sqrt(best):Infinity;
  nearby.pan=closest?clamp(right.set(1,0,0).applyQuaternion(camera.quaternion).dot(closest.clone().sub(eye))/max(12,nearby.distance),-1,1):0;
  return nearby
 }
 const rings=72,sections=64;
 function* cave(patch,k){
  const first=k===1,route=floor(k/4);
  const start=k*L+(first?104:64+floor(30*hash(k,601)));
  const finish=start+(first?124:102+floor(48*hash(k,602))),rows=[],pos=[],colors=[],idx=[];
  const phase=hash(k,81)*PI*2,style=((k-1)/4%3+3)%3;
  for(let j=0;j<=sections;j++){
   if(j%8===0)yield;
   const u=j/sections,d=mix(start,finish,u),lip=min(u,1-u),thick=Math.pow(max(0,sin(PI*u)),.87);
   const bend=first?1.8:min(5.2,2.6+abs(route)*.55);
   const cx=(first?0:center(d))+sin(PI*u*2)*bend+
    (first?0:thick*(style===1?1.4:3)*sin(phase+u*PI*3));
   const cy=(first?128:121)-d*.271+sin(PI*u)*1.4+(first?0:thick*1.4*sin(phase+u*PI*2));
   const row={cx,cy,inside:[],outside:[]};rows.push(row);
   for(let layer=0;layer<2;layer++)for(let i=0;i<rings;i++){
    const a=i*PI*2/rings;
    const ragged=noise(cos(a)*4+u*2,sin(a)*4+d/21);
    const ribs=noise(cos(a)*8+d/13,sin(a)*8+d/18);
    const chamber=thick*(1+sin(phase+u*PI*4))*(first?1:1.8);
    const arch=1.65*sin(3*a+phase+u*4)+1.15*cos(5*a-u*6)+.62*sin(9*a+phase);
    const rad=max(first?12:9, (first?11.8:9.1)+6*smooth(max(0,1-lip*6))+
     ragged*5+2.7*ribs+arch+chamber+hash(i,j)*.84);
    const mass=layer?thick*(.63+.61*noise(i/5,d/69)+.21*hash(j,i)):0;
    const span=rad*(first?1.16:style===1?.91:style===2?1.27:1.08);
    const lean=sin(a)*(2.1*sin(phase+u*5)+1.6*cos(a));
    const x=cx+cos(a)*(span+mass*207)+lean;
    const crest=42+86*abs(cos(a))+36*noise(i/6,d/41)+sin(4*a)*23;
    const rise=sin(a)>0?(first?1.18:style===1?1.19:.91):1.55;
    const py=cy+sin(a)*(rad*rise+mass*(sin(a)>0?crest:170));
    (layer?row.outside:row.inside).push([x,py]);
    const m=pos.length/3;pos.push(x,py,-d);
    if(layer)colors.push(py-slope(d)+11,.64+.36*min(1,thick*3),100);
    else{
     const frost=.49*noise(cos(a)*3+d/33,sin(a)*3+k)+.12*ribs+(style===2?.14:0);
     colors.push(frost,.64+.49*ribs,-4000-u)
    }
    if(j){
     const n=i===rings-1?m-rings+1:m+1,b=m-rings*2,e=n-rings*2;
     if(layer)idx.push(b,m,e,e,m,n);else idx.push(b,e,m,e,n,m)
    }
   }
  }
  const g=geometry(pos,idx,colors);g.computeVertexNormals();daylight.cast(add(patch.root,g,rock));
  patch.cave={start,finish,rows}
 }
 // Intersect a transverse plane with the very same triangle strips as the mesh.
 function caveGap(c,x,y,d,insideOnly=false){
  const t=(d-c.start)*sections/(c.finish-c.start);
  if(t<0||t>sections)return Infinity;
  const j=min(sections-1,floor(t)),u=t-j,a=c.rows[j],b=c.rows[j+1];
  function signed(key){
   const l=a[key],r=b[key];let inside=false,best=Infinity;
   let px=mix(l[0][0],r[0][0],u),py=mix(l[0][1],r[0][1],u);
   function edge(qx,qy){
    const dx=qx-px,dy=qy-py;
    if((py>y)!==(qy>y)&&x<px+dx*(y-py)/dy)inside=!inside;
    const h=clamp(((x-px)*dx+(y-py)*dy)/(dx*dx+dy*dy+1e-9),0,1);
    best=min(best,(x-px-h*dx)**2+(y-py-h*dy)**2);px=qx;py=qy
   }
   for(let i=0;i<rings;i++){
    const n=(i+1)%rings;
    edge(mix(l[n][0],r[i][0],u),mix(l[n][1],r[i][1],u));
    edge(mix(l[n][0],r[n][0],u),mix(l[n][1],r[n][1],u))
   }
   return Math.sqrt(best)*(inside?1:-1)
  }
  return insideOnly?signed('inside'):max(signed('inside'),-signed('outside'))
 }
 function clearance(x,y,d){
  let gap=y-ground(x,d);
  for(let k=floor((d-12)/L);k<=floor((d+12)/L);k++){
   const patch=chunks.get(k);if(!patch)continue;
   if(patch.cave)gap=min(gap,caveGap(patch.cave,x,y,d));
   for(let b=max(0,floor((d-12-k*L)/8));b<=min(31,floor((d+12-k*L)/8));b++){
    for(const [tx,td,ty,h,r] of patch.bands[b]){
     if(abs(tx-x)>12||y>ty+h+6||y<ty-6)continue;
     const radius=max(0,r*(1-(y-ty)/h)*.84);
     const side=Math.hypot(tx-x,td-d)-radius;
     gap=min(gap,y>ty+h?Math.hypot(side,y-ty-h):side)
    }
   }
  }
  return gap
 }
 let pending=null,sector=null;
 function prepare(k){
  const steps=terrain(k);
  return {k,steps,patch:steps.next().value,ready:false}
 }
 function build(job,incremental){
  // Ground queries during construction need access to the new height grid.
  chunks.set(job.k,job.patch);
  do{job.ready=job.steps.next().done}while(!incremental&&!job.ready);
  chunks.delete(job.k)
 }
 function dispose(patch){
  scene.remove(patch.root);patch.root.traverse(o=>o.geometry?.dispose())
 }
 function stream(d){
  const k=floor(d/L);
  if(k!==sector){
   if(pending&&pending.k!==k+9)dispose(pending.patch);
   for(const [i,m] of chunks)if(i<k-2||i>k+9){dispose(m);chunks.delete(i)}
   for(let i=k-2;i<=k+9;i++)if(!chunks.has(i)){
    const job=pending?.k===i?pending:prepare(i);
    if(!job.ready)build(job,false);
    chunks.set(i,job.patch);scene.add(job.patch.root)
   }
   sector=k;pending=prepare(k+10)
  }
  if(!pending.ready)build(pending,true)
 }
 function passage(x,y,d){
  const c=chunks.get(floor(d/L))?.cave;
  if(!c||d<c.start||d>c.finish)return null;
  return caveGap(c,x,y,d,true)>0?c:null
 }
 function keepOutsideRock(p,r){
  const d=-p.z,c=chunks.get(floor(d/L))?.cave;
  if(!c||d<c.start||d>c.finish)return;
  const at=(x,y,z)=>caveGap(c,x,y,z),gap=at(p.x,p.y,d);
  if(gap>=r)return;
  const x=p.x,y=p.y,h=.03;
  const normal=V(at(x+h,y,d)-at(x-h,y,d),at(x,y+h,d)-at(x,y-h,d),at(x,y,d-h)-at(x,y,d+h));
  if(!Number.isFinite(normal.z)){p.z=d<c.start+1?-c.start+r:-c.finish-r;return}
  const size=normal.length();if(size>0)p.addScaledVector(normal,(r-gap)*2*h/(size*size))
 }
 return {waterfallAt,stream,ground,clearance,chunks,clock,passage,keepOutsideRock}
}
