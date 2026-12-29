// The car models out of the packed data. Paint, glass, lights and the two logos are meshes of their own. Everything plain on a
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
  if(logos[kind]){let map=loader.load(logos[kind]);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;m.map=map;m.color.set(0xffffff)}
  if(kind==='glass'){glass=m;Object.assign(m,{transparent:true,opacity:.55,depthWrite:false,roughness:.18})}
  if(kind==='Ruby'||kind==='LED')m.emissive.copy(m.color)
 }
 return mats[kind]=m
}
// One part of a car as a geometry. The numbers of a point stand together: place, direction, then the logo's place or the look.
function carGeometry(p,looks,step,bits){
 const n=pack.count(p.id+'p'),plain=p.kind==='Trim',stride=logos[p.kind]?8:plain?7:6,a=new Float32Array(n*stride);
 pack.into(p.id+'p',a,stride,0,step);pack.directions(p.id+'n',a,stride,3,bits);
 if(logos[p.kind])pack.into(p.id+'u',a,8,6,1/8192);
 if(plain){pack.into(p.id+'c',a,7,6);for(let i=6;i<a.length;i+=7)a[i]=looks[a[i]]}
 return pointGeometry(a,stride,pack.triangles(p.id+'t',n))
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
// Calls use(group, kind, geometry, colour) for every mesh of a model, with the wheels on all four corners.
function eachPart(name,step,bits,use){
 const {parts,looks}=pack.meta[name],numbers=looks.map(lookNumber);
 for(const p of parts){
  if(!pack.count(p.id+'t'))continue;
  const g=carGeometry(p,numbers,step,bits),corner=p.group.match(/^(Front|Rear) right (wheel|brake)$/);
  if(!corner){use(p.group,p.kind,g,p.color);continue}
  const left=otherSide(g,corner[2]==='brake'),both=corner[1]==='Front'&&!parts.some(q=>q.group===p.group.replace('Front','Rear'));
  for(const end of both?['Front','Rear']:[corner[1]]){use(end+' right '+corner[2],p.kind,g,p.color);use(end+' left '+corner[2],p.kind,left,p.color)}
 }
}
for(const id of Object.keys(carMeshes))eachPart(id,pack.meta.step,pack.meta.bits,(group,kind,g,color)=>{
 const mesh=new T.Mesh(g,carMaterial(kind,color));groups[group].add(mesh);mesh.visible=id==='gt3';carMeshes[id].push(mesh)
});
const lcd=canvas(768,288),display=texture(lcd),screen=new T.Mesh(new T.PlaneGeometry(.274,.11),new T.MeshBasicMaterial({map:display}));screen.position.set(-.341,.733,-.253);cabin.add(screen);
let shadow=canvas(128,128),gradient=shadow.createRadialGradient(64,64,20,64,64,64);gradient.addColorStop(0,'#000e');gradient.addColorStop(.6,'#0009');gradient.addColorStop(1,'#0000');shadow.fillStyle=gradient;shadow.fillRect(0,0,128,128);
let shade=new T.Mesh(new T.PlaneGeometry(3.65,6.7),new T.MeshBasicMaterial({map:texture(shadow),transparent:true,depthWrite:false}));shade.rotation.x=-Math.PI/2;shade.position.y=.022;vehicle.add(shade);
