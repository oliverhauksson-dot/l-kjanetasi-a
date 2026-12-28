const T=THREE,$=id=>document.getElementById(id),V=(...a)=>new T.Vector3(...a);
const scene=new T.Scene(),cam=new T.PerspectiveCamera(62,1,.045,4700);
const renderer=new T.WebGLRenderer({canvas:$('view'),antialias:false,powerPreference:'high-performance'});
resize();onresize=resize;
scene.background=new T.Color(0xc3d9e6);scene.fog=new T.FogExp2(0xadbccb,.00068);
scene.add(new T.HemisphereLight(0xdceaff,0x9e8690,1.11));
const sun=new T.DirectionalLight(0xfff0da,3.55);scene.add(sun,sun.target);
renderer.shadowMap.enabled=!!profile.shadow;renderer.shadowMap.type=T.PCFShadowMap;sun.castShadow=true;
sun.shadow.mapSize.set(profile.shadow||1024,profile.shadow||1024);sun.shadow.normalBias=.018;sun.shadow.bias=-.00015;
Object.assign(sun.shadow.camera,{left:-42,right:42,top:42,bottom:-42,near:2,far:260});sun.shadow.camera.updateProjectionMatrix();
const manager=new T.LoadingManager(),loader=new T.TextureLoader(manager);manager.itemStart("scene");
const panorama=loader.load(assets.alpine,tex=>{
 const probe=document.createElement('canvas');probe.width=1024;probe.height=512;
 probe.getContext('2d').drawImage(tex.image,0,0,1024,512);
 const env=new T.CanvasTexture(probe);env.mapping=T.EquirectangularReflectionMapping;env.colorSpace=T.SRGBColorSpace;
 scene.environment=env;
});
panorama.wrapS=T.RepeatWrapping;panorama.colorSpace=T.SRGBColorSpace;
const sky=new T.Mesh(new T.SphereGeometry(3500,48,24),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{pano:{value:panorama}},vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`
uniform sampler2D pano; varying vec3 p;
void main(){
 vec3 d=normalize(p);
 vec2 uv=vec2(.50+atan(d.x,-d.z)/6.283185,.524+asin(d.y)/3.14159+.018*smoothstep(.0,.31,d.y));
 vec3 c=texture2D(pano,uv).rgb;
 float haze=1.-smoothstep(-.040,.072,d.y);
 c=mix(c,vec3(.418,.503,.604),haze);
 gl_FragColor=vec4(mix(c,vec3(.56,.66,.74),.085*smoothstep(.0,.16,d.y)*(1.-smoothstep(.16,.4,d.y))),1.);
 #include <colorspace_fragment>
}`}));
scene.add(sky);
const vehicle=new T.Group(),shell=new T.Group();scene.add(vehicle);vehicle.add(shell);
const pivot=(o,x,y,z)=>{let a=new T.Group();o.add(a);a.position.set(x,y,z);return a};
const groups={body:shell,steer:pivot(shell,-.341,.566,-.125),Brake:pivot(shell,-.409,.318,-.52),Throttle:pivot(shell,-.267,.318,-.52)};
const axles=[];
for(const a of [1,-1])for(const j of [-1,1]){
 let n=(a>0?'Front':'Rear')+(j>0?' left':' right'),o=pivot(vehicle,j*.898,.35,-1.36*a);
 groups[n+' brake']=o;groups[n+' wheel']=pivot(o,0,0,0);axles.push(o)
}
const decode=(data,type)=>{let str=atob(data),u=new Uint8Array(str.length);for(let i=0;i<u.length;i++)u[i]=str.charCodeAt(i);return new type(u.buffer)};
const mats={};let glass;
const carMeshes={gt3:[],vela:[],aero:[]};
function loadCar(parts,id){
for(let [g,m,c,raw,ids] of parts){
 let tex=logos[m],stride=tex?8:6,geo=new T.BufferGeometry(),buffer=new T.InterleavedBuffer(Float32Array.from(decode(raw,Int16Array),v=>v*.0001),stride);
 for(let [name,n,offset] of [['position',3,0],['normal',3,3],['uv',2,6]])if(offset<stride)geo.setAttribute(name,new T.InterleavedBufferAttribute(buffer,n,offset));
 geo.setIndex(new T.BufferAttribute(decode(ids,Uint32Array),1));
 let parent=groups[g];if(parent!==shell){let pos=parent.getWorldPosition(V());geo.translate(-pos.x,-pos.y,-pos.z)}
 if(!mats[m]){
  let material=new T.MeshStandardMaterial({color:new T.Color(...c),side:T.DoubleSide,roughness:.55});
  if(tex){let map=loader.load(tex);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;material.map=map;material.color.set(0xffffff)}
  if(m==='Amethyst'){material=new T.MeshPhysicalMaterial({color:0x6210b4,metalness:.48,roughness:.26,clearcoat:1,clearcoatRoughness:.095,side:T.DoubleSide,envMapIntensity:1.4})}
  if(m.includes('polycarbonate')){glass=material;Object.assign(material,{transparent:true,opacity:.55,depthWrite:false,roughness:.18,side:T.DoubleSide})}
  if(['Ruby','LED','Ice','Amber'].includes(m))material.emissive.copy(material.color);
  if(['Champagne','Glacier trim','Forged silver'].includes(m)){material.metalness=.52;material.roughness=.23}
  mats[m]=material
 }
 const part=new T.Mesh(geo,mats[m]);part.userData.bodywork=g==="body";parent.add(part);part.visible=id==="gt3";carMeshes[id].push(part)
}
parts.length=0;
}
loadCar(parts,"gt3");loadCar(velaparts,"vela");loadCar(aeroparts,"aero");
const canvas=(w,h)=>{let c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d')};
function texture(ctx){let t=new T.CanvasTexture(ctx.canvas);t.colorSpace=T.SRGBColorSpace;return t}
const lcd=canvas(768,288),display=texture(lcd),screen=new T.Mesh(new T.PlaneGeometry(.274,.11),new T.MeshBasicMaterial({map:display}));screen.position.set(-.341,.733,-.253);shell.add(screen);
let shadow=canvas(128,128),gradient=shadow.createRadialGradient(64,64,20,64,64,64);gradient.addColorStop(0,'#000e');gradient.addColorStop(.6,'#0009');gradient.addColorStop(1,'#0000');shadow.fillStyle=gradient;shadow.fillRect(0,0,128,128);
let shade=new T.Mesh(new T.PlaneGeometry(3.65,6.7),new T.MeshBasicMaterial({map:texture(shadow),transparent:true,depthWrite:false}));shade.rotation.x=-Math.PI/2;shade.position.y=.022;vehicle.add(shade);
let seed=43;function rnd(){return (seed=seed*16807%2147483647)/2147483647}
const N=route.length,lengthM=N*2,interval=lengthM/N;
const wrap=i=>(i%N+N)%N;
const track=route.map(([x,y,z,bank],i)=>{
 let p=route[wrap(i-1)],q=route[wrap(i+1)],h=Math.atan2(q[0]-p[0],q[1]-p[1]);
 return {x,y,z,bank,h,dx:Math.cos(h),dy:-Math.sin(h)}
});
function point(i,b=0,z=0){let p=track[wrap(i)];return [p.x+b*p.dx,z+p.z-b*p.bank,-p.y-b*p.dy]}
let near=0;
function locate(x,y,span=10){
 let best=1e10,n=near;
 for(let k=-span;k<=span;k++){let i=wrap(near+k),t=track[i],d=(x-t.x)**2+(y-t.y)**2;if(d<best){best=d;n=i}}
 let p=track[n];return {n,b:(x-p.x)*p.dx+(y-p.y)*p.dy}
}
// Interpolate along cross sections of the banked track, including the start seam.
function surface(x,y){
 let {n,b}=locate(x,y),p=track[n],along=(y-p.y)*p.dx-(x-p.x)*p.dy;
 let dir=along<0?-1:1,q=track[wrap(n+dir)];
 let end=(y-q.y)*q.dx-(x-q.x)*q.dy,t=clamp(along/(along-end||1),0,1);
 let bank=p.bank+(q.bank-p.bank)*t;
 let height=p.z+t*(q.z-p.z)-b*bank;
 let left=track[wrap(n-3)],right=track[wrap(n+3)];
 let grade=(right.z-left.z-b*(right.bank-left.bank))/12;
 let curve=(right.z+left.z-2*p.z)/36;
 return {height,bank,grade,curve,h:p.h}
}
function ground(x,y){
 let {n,b}=locate(x,y,5),d=Math.abs(b);
 if(typeof inServiceLane!=='undefined'&&inServiceLane(n,b))return {height:.016,mu:1.36};
 if(d<7)return {height:0,mu:1.46};
 if(d<8.15)return {height:.033*Math.sin((d-7)*2.732)+.006*Math.sin(6*(x+y)),mu:1.13};
 if(typeof city!=="undefined"&&city)return {height:0,mu:.97};
 return {height:.012*Math.sin(x*2)*Math.cos(y*1.5),mu:.52,grass:true}
}
function tiled(uri,normal=false){
 let map=loader.load(uri);
 if(!normal)map.colorSpace=T.SRGBColorSpace;
 map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=compactBuild?4:8;return map
}
const turf=tiled(assets.grass);
const asphalt=tiled(assets.road),roadBump=tiled(assets.normal,true);
const roadMaterial=new T.MeshStandardMaterial({map:asphalt,normalMap:roadBump,normalScale:new T.Vector2(.42,.42),roughness:.72,side:T.DoubleSide});
roadMaterial.onBeforeCompile=shader=>{
 shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
 vec2 coord=vMapUv;
 vec3 surf=texture2D(map,coord*2.5).rgb;
 float grain=texture2D(map,coord*.62).r;
 float lateral=(coord.x-.5)*14.;
 float line=abs(abs(lateral)-.91-.19*sin(coord.y*.27));
 float rubber=exp(-line*line*2.5)*(.13+.06*sin(coord.y));
 float join=abs(fract(coord.x*3.)-.5);
 float seamFactor=1.-.19*smoothstep(.496,.499,join);
 float tire=exp(-pow(abs(abs(lateral)-3.05)*2.4,2.))*.08;
 diffuseColor.rgb*=mix(vec3(.023,.026,.031),surf.bgr*3.5,.83)*(.97+grain*3.)*seamFactor*(1.-rubber-tire);
 `)
}
// All ground shares world-space detail so the apron and hills meet seamlessly.
const meadow=tiled(assets.meadow);
const sward=new T.MeshLambertMaterial({map:turf,side:T.DoubleSide});
sward.onBeforeCompile=shader=>{
 shader.uniforms.meadow={value:meadow};
 shader.fragmentShader='uniform sampler2D meadow;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
 vec2 p=vMapUv;
 vec3 dry=texture2D(map,p*.125).rgb;
 vec3 field=texture2D(meadow,p*.027).rgb;
 vec3 micro=texture2D(map,mat2(.62,.78,-.78,.62)*p*.41).rgb;
 float patchwork=.5+.22*sin(p.x*.057+p.y*.032)+.15*cos(p.y*.14-p.x*.089)+.13*sin(p.y*.49+p.x*.31);
 vec3 moss=mix(vec3(.36,.99,.50),vec3(.78,1.08,.67),patchwork);
 vec3 turfColor=(dry*.60+micro*.4)*moss;
 vec3 stony=field*vec3(.59,1.03,.78);
 diffuseColor.rgb*=mix(turfColor,stony,.15+.53*patchwork)*(.75+2.4*micro.g);
 `)
};
const circuitStrips=[];
function trimCircuit(index){
 const radius=uhd?N/2:qualityKey==='lite'?365:660;
 for(const g of circuitStrips)g.setDrawRange(wrap(index-radius)*6,radius*12)
}
function groundMesh(geo){
 const p=geo.attributes.position,uv=new Float32Array(p.count*2);
 for(let i=0;i<p.count;i++){uv[i*2]=p.getX(i);uv[i*2+1]=p.getZ(i)}
 geo.setAttribute('uv',new T.BufferAttribute(uv,2));geo.computeVertexNormals();
 const o=new T.Mesh(geo,sward);scene.add(o);return o
}

function ribbon(a,b,z1,z2,color,map=null,repeat=1,step=1,start=0,end=N){
 let xyz=[],uv=[];
 for(let i=start;i<end;i+=step){
  let k=i+1,v=i*interval/10,w=k*interval/10;
  xyz.push(...point(i,a,z1),...point(i,b,z2),...point(k,a,z1),...point(k,a,z1),...point(i,b,z2),...point(k,b,z2));
  uv.push(0,v,repeat,v,0,w,0,w,repeat,v,repeat,w)
 }
 let geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(xyz,3));geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geom.computeVertexNormals();
 if(step===1&&end-start===N){
  // Duplicate just the indices, so the visible interval can wrap the timing line.
  geom.setIndex(new T.BufferAttribute(Uint16Array.from({length:12*N},(_,i)=>i%(6*N)),1));
  circuitStrips.push(geom)
 }
 if(map===turf)return groundMesh(geom);
 scene.add(new T.Mesh(geom,map===asphalt?roadMaterial:new T.MeshLambertMaterial({color,map,side:T.DoubleSide})))
}
ribbon(-7,7,0,0,0xffffff,asphalt);
for(let j of [-1,1]){
 ribbon(j*6.76,j*6.95,.012,.012,0xffffff);
 ribbon(j*7,j*8.15,.004,.004,0xeeeae3);ribbon(j*7,j*8.15,.009,.009,0xc83244,null,1,2);

 ribbon(j*8.15,j*15,-.006,-.006,city?0x485568:0xabed99,city?null:turf,1.5);
 // Continuous barriers track bank and pitch
 ribbon(j*15,j*15,-.12,.89,0xb6b7bf);
 ribbon(j*15,j*15.33,.89,.89,0xf3f3f6);
 ribbon(j*14.97,j*14.97,.025,.25,0x7a3fd0);
}
// Exact verge-to-hillside boundary. No skirts or bridge supports.
const land=new T.BufferGeometry();
land.setAttribute('position',new T.BufferAttribute(decode(hills[0],Float32Array),3));
land.setIndex(new T.BufferAttribute(decode(hills[1],Uint32Array),1));
if(!city)groundMesh(land);
const batches=new Map(),dummy=new T.Object3D(),cube=new T.BoxGeometry(),cone=new T.ConeGeometry(1,1,8);
function add(geom,pos,dims,col,angle=0){
 if(!batches.has(geom))batches.set(geom,[]);
 dummy.position.set(...pos);dummy.scale.set(...dims);dummy.rotation.set(0,-angle,0);dummy.updateMatrix();
 batches.get(geom).push([dummy.matrix.clone(),new T.Color(col)])
}
// Grass clumps for the verge.
function plantMat(name,alpha,intensity){
 let tex=loader.load(assets[name]);tex.colorSpace=T.SRGBColorSpace;
 tex.anisotropy=compactBuild?2:4;
 let mat=new T.MeshBasicMaterial({map:tex,side:T.DoubleSide,alphaTest:alpha});
 mat.color.setRGB(...intensity);
 return mat
}
const forest3D=city?{update(){}}:makeForest();
const card=new T.PlaneGeometry(1,1);
function plantBatch(mat,list,cast){
 let mesh=new T.InstancedMesh(card,mat,list.length);
 list.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)});
 mesh.castShadow=cast;mesh.userData.foliage=true;scene.add(mesh);return mesh
}

const grassMats=['grass_medium_02c','grass_medium_02e'].map(n=>plantMat(n,.19,[2.1,2.65,1.45]));
const bladeMat=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true});
// Dense, bent blades within the first few metres of each verge. Cull by track section.
function addBlades(start,chunk){
 let vs=[],col=[],idx=[];
 for(let i=start;i<start+50;i++)for(let j of [-1,1]){
  for(let tuft=0;tuft<22;tuft++){
   if(j>0&&(i>=N-196||i<116))continue;
   let t=rnd(),b=8.22+rnd()*6.54,clump=.54+.27*Math.sin(.24*i+1.3*b)+.2*Math.cos(.41*i-b);
   const a=point(i,j*b),e=point(i+1,j*b);
   let x=a[0]+t*(e[0]-a[0]),z=a[2]+t*(e[2]-a[2]),y=a[1]+t*(e[1]-a[1])-.013;
   let h=(.057+.15*rnd())*(.46+clump)*Math.min(1,1.9*(b-8.15))*(i<121||i>N-110?.55:1);
   let tint=.68+.6*rnd(),dry=rnd()>.84;
   for(let k=0;k<3;k++){
    let r=rnd()*6.283,dx=.017*Math.cos(r),dz=.017*Math.sin(r),u=x+dx*3,v=z+dz*3;
    let s=vs.length/3;
    vs.push(u-dx,y,v-dz,u+dx,y,v+dz,u+.032+dz*3,y+h*(.64+rnd()*.54),v-dx*3);
    col.push(.048,.054,.018,.049,.066,.019,tint*(dry?.45:.20),tint*(dry?.32:.26),tint*.056);
    idx.push(s,s+1,s+2)
   }
  }
 }
 let geo=new T.BufferGeometry();geo.setIndex(idx);geo.setAttribute('position',new T.Float32BufferAttribute(vs,3));geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
 let blades=new T.Mesh(geo,bladeMat);blades.userData.foliage=true;chunk.blades=blades;scene.add(blades)
}
const vergeChunks=[];
if(!city)for(let i=0;i<N;i+=50){
 const lists=[[],[]];
 for(let k=i;k<i+50;k++)for(let j of [-1,1]){
  const patch=.5+.3*Math.sin(k*.187+j)+.2*Math.cos(k*.067-j);
  for(let m=0;m<19;m++){
   if(j>0&&(k>=N-196||k<116))continue;
   let b=j*(8.23+6.64*rnd()),a=point(k,b),e=point(k+1,b),t=rnd();
   let height=(.09+patch*.29)*(.51+rnd()*.75)*Math.min(1,(Math.abs(b)-8)*1.25);
   if(k<120||k>N-92)height*=.5;
   dummy.position.set(a[0]+t*(e[0]-a[0]),a[1]+t*(e[1]-a[1])+.37*height,a[2]+t*(e[2]-a[2]));
   dummy.scale.set(height*(1.1+rnd()),height,1);dummy.rotation.set(0,rnd()*Math.PI,0);dummy.updateMatrix();
   lists[m%2].push([dummy.matrix.clone(),new T.Color().setRGB(.7+rnd()*.46,.75+rnd()*.39,.64+rnd()*.32)])
  }
 }
 vergeChunks.push({index:i+25,meshes:lists.map((list,j)=>plantBatch(grassMats[j],list,false))})
}
for(let c of vergeChunks)addBlades(c.index-25,c);
function nearbyGrass(){
 trimCircuit(near);
 for(let chunk of vergeChunks){
  let d=Math.abs(chunk.index-near);
  chunk.blades.visible=qualityKey!=='lite'&&Math.min(d,N-d)<(uhd?57:38);
  for(let o of chunk.meshes)o.visible=Math.min(d,N-d)<(uhd?100:qualityKey==='lite'?34:66)
 }
}
const rock=tiled(assets.rock);rock.repeat.set(4,2);
const crag=new T.DodecahedronGeometry(1,2),cp=crag.attributes.position;
for(let i=0;i<cp.count;i++){
 let x=cp.getX(i),y=cp.getY(i),z=cp.getZ(i),f=1+.095*Math.sin(x*13+y*6+z*4)+.037*Math.cos(y*21-z*6);
 cp.setXYZ(i,x*f,y*f,z*f)
}
crag.computeVertexNormals();
for(let i=0;i<N;i+=5)for(let j of [-1,1]){
 let h=track[i].h;
 if(!city&&i>2410&&i<3510&&j<0&&rnd()<.58){
  let [x,y,z]=point(i,-28-rnd()*3,1);
  add(crag,[x,y,z],[7,5+rnd()*7,11],0xdadbd7,h)
 }
}
for(let i=-80;i<113;i+=12){
 for(let a=0;a<9;a++)add(cube,point(i,-19-a, .46+a*.58),[1.16,.8,23.96],a%3?0x383944:0x585963);
 add(cube,point(i,-26,4.7),[.55,10,1],0x464553);
 add(cube,point(i,-22.6,9.5),[12,.36,24.1],0xeeeeff);
 add(cube,point(i,21,3.3),[9,7,23.9],0x666779);
 add(cube,point(i,16.46,5.6),[.16,1.85,23.85],0x233653);
 add(cube,point(i,21,7),[11,.4,24],0xc6d6e4);
 for(let k=-4;k<=4;k+=8)add(cube,point(i+k,16.36,1.9),[.19,3.85,6.2],0x252439)
}
// Starting boxes, pit garages, sponsor boards and main grandstand.
for(let i=-75;i<108;i+=6){
 const j=wrap(i)%12===3?1:-1;
 add(cube,point(i,j*3,.013),[3,.008,.14],0xecefe9);
 for(let x of [-1.45,1.45])add(cube,point(i-1,j*3+x,.013),[.1,.008,4.1],0xecefe9)
}
for(let i=-76;i<114;i+=4){
 let h=track[wrap(i)].h;
 for(let z of [.48,1.06,1.64,2.22,2.8,3.38])add(cube,point(i,16.21,z),[.12,.035,6.3],0x525368,h);
 add(cube,point(i,16.09,4.1),[.16,.32,8.01],0x943fe2,h);
 add(cube,point(i,16.13,5.62),[.13,2.62,.17],0xd4ddec,h);
 add(cube,point(i,-18.8,8.4),[.2,1.05,.2],0x34414c,h);
 add(cube,point(i,-18.8,7.92),[.55,.12,7.62],0xfafbf8,h);
 for(let row=0;row<8;row++)for(let k=-5;k<=5;k++){
  let [x,y,z]=point(i,-19.3-row,1.19+.58*row);z+=k*.63;
  let col=row===4||k===0?0xd8dfe7:row%2?0x373454:0x52318c;
  add(cube,[x,y,z],[.49,.115,.49],col);
  add(cube,[x-.21,y+.245,z],[.076,.44,.49],col);
 }
}
const windowPane=new T.BoxGeometry(.08,1.95,3.89);
const pitGlass=new T.MeshStandardMaterial({color:0x182638,metalness:.65,roughness:.12,envMapIntensity:1.2});
const grating=canvas(512,512);
grating.strokeStyle='#1d252e';grating.lineWidth=2;
for(let i=-512;i<1024;i+=32){
 grating.beginPath();grating.moveTo(i,0);grating.lineTo(i-512,512);grating.moveTo(i,0);grating.lineTo(i+512,512);grating.stroke()
}
const net=texture(grating);net.wrapS=net.wrapT=T.RepeatWrapping;net.repeat.set(110,1.2);net.anisotropy=8;
const fence=new T.MeshBasicMaterial({map:net,transparent:true,depthWrite:false,side:T.DoubleSide,opacity:.78});
for(let j of [-1,1]){
 let o=new T.Mesh(new T.PlaneGeometry(336,3.1),fence);
 o.rotation.y=-j*Math.PI/2;o.position.set(...point(0,15*j,3.43));o.position.z=-20;scene.add(o);
 for(let i=-74;i<=94;i+=2){
  add(cube,point(i,15*j,3.4),[.082,3.24,.086],0x29303a);
  add(cube,point(i,15*j,4.96),[.068,.065,4.05],0x232935)
 }
}
for(let i=-72;i<94;i+=2){
 add(windowPane,point(i,16.235,5.56),[1,1,1],0xffffff);
 add(cube,point(i,16.13,5.55),[.12,2.1,.097],0x96a3ac);
 add(cube,point(i,16.11,5.04),[.17,.06,4.05],0x9fa3ac);
 add(cube,point(i,15.98,6.64),[.38,.12,4.04],0xe8ecf2);
 add(cube,point(i,-17.08,9.07),[.3,.6,4.08],0x252b36);
 for(let j=0;j<5;j++)add(cube,point(i,-17.35-j*2,9.08),[.11,.43,4.03],0x566473)
}
let ad=canvas(1024,128);
ad.fillStyle='#1c1133';ad.fillRect(0,0,1024,128);ad.font='italic 900 81px Arial';ad.textAlign='center';ad.fillStyle='#ccfa66';ad.fillText('JURTU',224,93);ad.fillStyle='#f0ecff';ad.fillText('MOTORSPORT',684,93);
let adMat=new T.MeshBasicMaterial({map:texture(ad),side:T.DoubleSide});
let guest=canvas(1024,128);
guest.fillStyle='#142b4b';guest.fillRect(0,0,1024,128);guest.font='italic 900 94px Arial';guest.fillStyle='#ffffff';guest.fillText('pisteday.app',232,93);
let secondAd=new T.MeshBasicMaterial({map:texture(guest),side:T.DoubleSide});
loader.load(logos.pisteday,t=>{guest.drawImage(t.image,104,13,102,102);secondAd.map.needsUpdate=true;t.dispose()});
const adA=new T.PlaneGeometry(15.95,1.85),adB=adA.clone();
for(let i=-72;i<108;i+=8)for(let j of [-1,1]){
 add(i%24===0?adB:adA,point(i,j*14.8,1.02),[1,1,1],0xffffff,j*Math.PI/2)
}
for(let j of [-1,1])for(let i=14;i<90;i+=18){
 add(cube,point(i,j*16,6),[.12,12,.12],0x343648);
 add(cube,point(i,j*15,11.98),[2.45,.18,.29],0x464353);
 add(cube,point(i,j*14,11.93),[.9,.19,.6],0xe6e6e5)
}

for(let i=0;i<24;i++)for(let k=0;k<2;k++)add(cube,point(0,(i-11.5)*.56,.007+k*.0002).map((v,n)=>n===2?v-k*.55:v),[.56,.008,.55],(i+k)%2?0xffffff:0x10121e,track[0].h);
function signboard(i,b,z,w,h,text,color='#d2ff64'){
 let c=canvas(1024,128);c.fillStyle='#18112c';c.fillRect(0,0,1024,128);c.fillStyle=color;c.font='italic 900 94px Arial';c.textAlign='center';c.fillText(text,512,97,960);
 let mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:texture(c),side:T.DoubleSide}));mesh.position.set(...point(i,b,z));mesh.rotation.y=-track[i].h;mesh.material.side=T.FrontSide;scene.add(mesh);
 let back=new T.Mesh(mesh.geometry,new T.MeshLambertMaterial({color:0x242534,side:T.BackSide}));back.position.copy(mesh.position);back.rotation.copy(mesh.rotation);
 if(i===0){
  const flag=canvas(1536,144);
  flag.fillStyle='#131327';flag.fillRect(0,0,1536,144);
  flag.font='italic 1000 92px Arial';flag.fillStyle='#ceff64';flag.textAlign='center';
  flag.fillText('FINISH',875,105);
  for(let k=0;k<32;k++)for(let j=0;j<3;j++)if((k+j)%2===0&&(k<13||k>22)){
   flag.fillStyle='#ecf3ff';flag.fillRect(k*48,j*48,48,48)
  }
  back.material=new T.MeshBasicMaterial({map:texture(flag)});back.rotation.y+=Math.PI
 }
 scene.add(back)
}
for(let j of [-1,1])add(cube,point(0,j*9,3.4),[.54,6.8,.54],0x252337,track[0].h);
signboard(0,0,6.1,19,1.86,'JURTU    /    MOTORSPORT');
for(let [k,[i,r,l]] of corners.entries()){
 let j=Math.sign(r);
 signboard(i+7,-11*j,1.44,4,1.35,j>0?'❯ ❯ ❯':'❮ ❮ ❮');
 for(let d of (k===0?[200,150,100,50]:Math.abs(r)<175?[100,50]:[50]))
  signboard(i-d/2,-9.8*j,1.18,2.5,1.32,String(d));
}
for(let [i,name] of city?[[95,"01   /   MARINA"],[1000,"02   /   FINANCE"],[2000,"03   /   DOCKS"]]:[[95,'01    /    THE VALLEY'],[1800,'02    /    THE MOUNTAIN'],[3600,'03    /    THE DESCENT']]){
 signboard(i,0,6.2,20,1.9,name);
 for(let j of [-1,1])add(cube,point(i,j*9.65,3.25),[.51,7,.55],0x282339,track[i].h)
}
if(city)buildCity();
for(let [geo,items] of batches){
 let mat=geo===adA?adMat:geo===adB?secondAd:geo===windowPane?pitGlass:geo===crag?new T.MeshLambertMaterial({map:rock}):new T.MeshLambertMaterial();
 let inst=new T.InstancedMesh(geo,mat,items.length);
 items.forEach(([matrix,col],i)=>{inst.setMatrixAt(i,matrix);inst.setColorAt(i,col)});scene.add(inst)
}

scene.traverse(o=>{
 if(o.userData.foliage||!o.isMesh||o===sky||o===shade||o.material.transparent)return;
 if(o.isInstancedMesh||o.parent!==scene)o.castShadow=true;
 if(o.parent!==scene&&!o.isInstancedMesh)o.castShadow=o.material===mats.Amethyst||o.material===mats.Slick||o.material===mats['Woven carbon'];
 if(o.material.isMeshLambertMaterial||o.material.isMeshStandardMaterial)o.receiveShadow=true;
});
