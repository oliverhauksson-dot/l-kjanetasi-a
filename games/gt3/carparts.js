// The car models out of the packed files. Paint, glass, lights and the two logos are meshes of their own. Everything plain on a
// car is one mesh: each point has the number of a look, and a look is a colour, shiny metal or not, and glowing or not.
// So a whole car is about 18 things to draw instead of 50.
const mats={},carMeshes={gt3:[],vela:[],aero:[]};let glass;
const lookNames=[],lookColours=Array.from({length:24},()=>new T.Vector3()),lookKinds=Array.from({length:24},()=>new T.Vector2());
function lookNumber({name,c,metal,glow}){
 let i=lookNames.indexOf(name);
 if(i<0){i=lookNames.push(name)-1;if(i>=lookColours.length)throw Error('Too many looks');lookColours[i].set(...c);lookKinds[i].set(metal,glow)}
 return i
}
function plainMaterial(name){
 const m=new T.MeshStandardMaterial({roughness:.55,side:T.DoubleSide});
 m.onBeforeCompile=sh=>{
  sh.uniforms.looks={value:lookColours};sh.uniforms.kinds={value:lookKinds};
  sh.vertexShader='attribute float look;uniform vec3 looks[24];uniform vec2 kinds[24];varying vec3 vLook;varying vec2 vKind;\n'+
   sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n int own=int(look+.5);vLook=looks[own];vKind=kinds[own];');
  sh.fragmentShader='varying vec3 vLook;varying vec2 vKind;\n'+sh.fragmentShader
   .replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor.rgb*=vLook;')
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.23,vKind.x);')
   .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n metalnessFactor=.52*vKind.x;')
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+=vLook*vKind.y;')
 };
 m.customProgramCacheKey=()=>name;return m
}
mats.Trim=plainMaterial('trim');mats.RivalTrim=plainMaterial('trim');
function carMaterial(kind,color){
 if(mats[kind])return mats[kind];
 let m;
 if(kind==='Amethyst')m=new T.MeshPhysicalMaterial({color:0x6210b4,metalness:.48,roughness:.26,clearcoat:1,clearcoatRoughness:.095,side:T.DoubleSide,envMapIntensity:1.4});
 else{
  m=new T.MeshStandardMaterial({color:new T.Color(...color),side:T.DoubleSide,roughness:.55});
  if(logos[kind]){let map=loader.load(logos[kind]);if(kind==='pisteday')better(map,kind);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;m.map=map;m.color.set(0xffffff)}
  if(kind==='glass'){glass=m;Object.assign(m,{transparent:true,opacity:.55,depthWrite:false,forceSinglePass:true,roughness:.18})}
  if(kind==='Ruby'||kind==='LED')m.emissive.copy(m.color)
 }
 return mats[kind]=m
}
// Directions for the light, worked out from the triangles. A point gets one direction for each group of triangles around it that
// meet at less than about 30 degrees, so round things look round and edges stay sharp. Returns {from: which point, nor, index}.
function wedges(pos,idx,n,limit=.87){
 const T=idx.length/3,cross=new Float64Array(T*3),unit=new Float64Array(T*3),start=new Uint32Array(n+1);
 for(let t=0;t<T;t++){
  const a=idx[t*3]*3,b=idx[t*3+1]*3,c=idx[t*3+2]*3;
  const ex=pos[b]-pos[a],ey=pos[b+1]-pos[a+1],ez=pos[b+2]-pos[a+2],fx=pos[c]-pos[a],fy=pos[c+1]-pos[a+1],fz=pos[c+2]-pos[a+2];
  const x=ey*fz-ez*fy,y=ez*fx-ex*fz,z=ex*fy-ey*fx,l=Math.sqrt(x*x+y*y+z*z)||1;
  cross[t*3]=x;cross[t*3+1]=y;cross[t*3+2]=z;unit[t*3]=x/l;unit[t*3+1]=y/l;unit[t*3+2]=z/l;
  start[idx[t*3]+1]++;start[idx[t*3+1]+1]++;start[idx[t*3+2]+1]++
 }
 for(let i=0;i<n;i++)start[i+1]+=start[i];
 const at=start.slice(0,n),around=new Uint32Array(T*3);for(let i=0;i<T*3;i++)around[at[idx[i]]++]=(i/3|0)*3;
 const from=new Uint32Array(T*3),nor=new Float32Array(T*9),next=new Int32Array(T*3),index=new Uint32Array(T*3),first=new Int32Array(n).fill(-1);let count=0;
 for(let i=0;i<T*3;i++){
  const v=idx[i],t=i-i%3,ux=unit[t],uy=unit[t+1],uz=unit[t+2];let x=0,y=0,z=0;
  for(let j=start[v],e=start[v+1];j<e;j++){const u=around[j];if(unit[u]*ux+unit[u+1]*uy+unit[u+2]*uz>=limit){x+=cross[u];y+=cross[u+1];z+=cross[u+2]}}
  const l=Math.sqrt(x*x+y*y+z*z);if(l>0){x/=l;y/=l;z/=l}else{x=ux;y=uy;z=uz}
  let w=first[v];while(w>=0&&nor[w*3]*x+nor[w*3+1]*y+nor[w*3+2]*z<.9998)w=next[w];
  if(w<0){w=count++;from[w]=v;nor[w*3]=x;nor[w*3+1]=y;nor[w*3+2]=z;next[w]=first[v];first[v]=w}
  index[i]=w
 }
 return {from:from.subarray(0,count),nor,index}
}
// One part of a car as a geometry. The numbers of a point stand together: place, direction, then the logo's place or the look.
// next reads the shapes of the file one after the other. The paint, the glass and the logos have their own directions in it.
function carGeometry(p,next,looks,step,bits){
 const logo=!!logos[p.kind],plain=p.kind==='Trim',stride=logo?8:plain?7:6,made=[];let points=0,corners=0;
 for(const [look,T,n] of p.pieces){
  const shape=next(T,n,logo?5:3,!!p.smooth);
  if(!p.smooth)Object.assign(shape,wedges(shape.data,shape.index,n));
  shape.look=plain?looks[look]:0;shape.n=shape.from?shape.from.length:n;points+=shape.n;corners+=T*3;made.push(shape)
 }
 const a=new Float32Array(points*stride),index=new (points<65536?Uint16Array:Uint32Array)(corners),m=1/((1<<bits-1)-1);let at=0,c=0;
 for(const {n,data,dirs,from,nor,index:tri,look} of made){
  const s=logo?5:3;
  for(let i=0;i<n;i++){
   const o=(at+i)*stride,v=(from?from[i]:i)*s;a[o]=data[v]*step;a[o+1]=data[v+1]*step;a[o+2]=data[v+2]*step;
   if(from){a[o+3]=nor[i*3];a[o+4]=nor[i*3+1];a[o+5]=nor[i*3+2]}
   else{ // Stored as a place on a folded-out octahedron.
    let x=dirs[i*2]*m,y=dirs[i*2+1]*m;const z=1-Math.abs(x)-Math.abs(y);
    if(z<0){const u=x;x=(1-Math.abs(y))*(u<0?-1:1);y=(1-Math.abs(u))*(y<0?-1:1)}
    const l=1/Math.sqrt(x*x+y*y+z*z);a[o+3]=x*l;a[o+4]=y*l;a[o+5]=z*l
   }
   if(logo){a[o+6]=data[v+3]/2048;a[o+7]=data[v+4]/2048}else if(plain)a[o+6]=look
  }
  for(let i=0;i<tri.length;i++)index[c++]=tri[i]+at;at+=n
 }
 return pointGeometry(a,stride,index)
}
function pointGeometry(a,stride,index){
 const g=new T.BufferGeometry(),buffer=new T.InterleavedBuffer(a,stride);
 for(const [name,size,from] of [['position',3,0],['normal',3,3],stride===8?['uv',2,6]:['look',1,6]])
  if(from<stride)g.setAttribute(name,new T.InterleavedBufferAttribute(buffer,size,from));
 if(index)g.setIndex(new T.BufferAttribute(index,1));return g
}
// The other side of the car. A wheel is turned half round, so that its letters still read right. A brake is mirrored.
function otherSide(g,mirror){
 const b=g.attributes.position.data,a=b.array.slice(),index=g.index.array.slice();
 for(let i=0;i<a.length;i+=b.stride){a[i]*=-1;a[i+3]*=-1;if(!mirror){a[i+2]*=-1;a[i+5]*=-1}}
 if(mirror)for(let i=0;i<index.length;i+=3)[index[i],index[i+1]]=[index[i+1],index[i]];
 return pointGeometry(a,b.stride,index)
}
// Calls use(group, kind, geometry, colour) for every mesh of a model, with the wheels on all four corners. Stops after each part,
// so that whoever has the time can do them all at once, and behind the open menu there is one in each picture.
function* eachPart({looks,parts},next,step,bits,use){
 const numbers=looks.map(lookNumber);
 for(const p of parts){
  const g=carGeometry(p,next,numbers,step,bits),corner=p.group.match(/^(Front|Rear) right (wheel|brake)$/);
  if(!corner)use(p.group,p.kind,g,p.color);
  else{
   const left=otherSide(g,corner[2]==='brake'),both=corner[1]==='Front'&&!parts.some(q=>q.group===p.group.replace('Front','Rear'));
   for(const end of both?['Front','Rear']:[corner[1]]){use(end+' right '+corner[2],p.kind,g,p.color);use(end+' left '+corner[2],p.kind,left,p.color)}
  }
  yield
 }
}
function* buildCar(id){
 const {meta,pieces}=packs[id],list=[];
 yield* eachPart(meta.models[id],pieces(),meta.step,meta.bits,(group,kind,g,color)=>{
  const m=carMaterial(kind,color),mesh=new T.Mesh(g,m);mesh.visible=mesh.matrixAutoUpdate=false; // It stands where its group stands.
  // Only the paint and the plain parts are big enough to throw a shadow.
  mesh.castShadow=m===mats.Amethyst||m===mats.Trim;mesh.receiveShadow=!m.transparent;
  if(/^(Front|Rear) /.test(group))mesh.layers.set(2);
  groups[group].add(mesh);list.push(mesh)
 });
 carMeshes[id]=list;for(const mesh of list)mesh.visible=id===activeBody;needsFrame=true
}
// The materials exist from the start, because other scripts change them. The car you drive is built at once, the other two when they arrive.
for(const [kind,color] of Object.entries({Amethyst:[],glass:[.02,.04,.05],jurtu:[1,1,1],pisteday:[1,1,1],Ruby:[.8,.02,.03],LED:[1,1,1]}))carMaterial(kind,packs[firstCar].meta.models[firstCar].parts.find(p=>p.kind===kind)?.color||color);
let activeBody='';
for(const _ of buildCar(firstCar));
const carWaiting={};
for(const id of carFiles)if(id!==firstCar)withPack(id,async()=>{for(const _ of buildCar(id))await breath();for(const use of carWaiting[id]||[])use()});
// Calls use when that car can be shown, now or later.
const withCar=(id,use)=>carMeshes[id].length?use():(carWaiting[id]??=[]).push(use);
const lcd=canvas(768,288),display=texture(lcd),screen=new T.Mesh(new T.PlaneGeometry(.274,.11),new T.MeshBasicMaterial({map:display}));screen.position.set(-.341,.733,-.253);cabin.add(screen);
let shadow=canvas(128,128),gradient=shadow.createRadialGradient(64,64,20,64,64,64);gradient.addColorStop(0,'#000e');gradient.addColorStop(.6,'#0009');gradient.addColorStop(1,'#0000');shadow.fillStyle=gradient;shadow.fillRect(0,0,128,128);
let shade=new T.Mesh(new T.PlaneGeometry(3.65,6.7),new T.MeshBasicMaterial({map:texture(shadow),transparent:true,depthWrite:false}));shade.rotation.x=-Math.PI/2;shade.position.y=.022;shade.layers.set(2);vehicle.add(shade);
