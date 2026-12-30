// The circuit: road, verges, hills, stands and signs. What doesn't move is put together in a few big pieces, because every
// single thing to draw costs time on a slow computer. Pieces that are out of sight are skipped.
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
 if(typeof inServiceLane!=='undefined'&&inServiceLane(n,b))return {height:.016,mu:1.5};
 if(d<7)return {height:0,mu:1.6};
 if(d<8.15)return {height:.033*Math.sin((d-7)*2.732)+.006*Math.sin(6*(x+y)),mu:1.5};
 if(typeof city!=="undefined"&&city)return {height:0,mu:1.3};
 return {height:.012*Math.sin(x*2)*Math.cos(y*1.5),mu:.85,grass:true}
}
const turf=tiled('grass');
const asphalt=tiled('road'),roadBump=tiled('normal',true);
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
const meadow=tiled('meadow');
const sward=new T.MeshLambertMaterial({map:turf,side:T.DoubleSide});
sward.onBeforeCompile=shader=>{
 shader.uniforms.meadow={value:meadow};
 // The ground is never moved, so its place in the world is also its place in the picture.
 shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n vMapUv=position.xz;');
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

const linear=hex=>{const c=new T.Color(hex);return [c.r,c.g,c.b].map(v=>Math.round(v*255))};
// Strips along the whole circuit, many in one mesh: first all the pieces of station 0, then those of station 1, and so on.
// So the part near the car is one range. A strip is [side a, side b, height a, height b, colour (even stations, odd ones)].
const circuitStrips=[];
function strips(list,material){
 const each=list.length,quads=N*each,pos=new Float32Array(quads*12),nor=new Int8Array(quads*16),index=new Uint32Array(quads*12);
 const uv=material.map?new Float32Array(quads*8):null,col=material.vertexColors?new Uint8Array(quads*16):null;
 const colours=list.map(s=>s.slice(4).map(linear));
 for(let i=0,v=0;i<N;i++){
  const p=track[i],q=track[(i+1)%N];
  for(let k=0;k<each;k++,v+=4){
   const s=list[k],a=s[0],b=s[1],o=v*3;
   const x=p.x+a*p.dx,y=s[2]+p.z-a*p.bank,z=-p.y-a*p.dy;
   const ex=p.x+b*p.dx-x,ey=s[3]+p.z-b*p.bank-y,ez=-p.y-b*p.dy-z,fx=q.x+a*q.dx-x,fy=s[2]+q.z-a*q.bank-y,fz=-q.y-a*q.dy-z;
   pos[o]=x;pos[o+1]=y;pos[o+2]=z;pos[o+3]=x+ex;pos[o+4]=y+ey;pos[o+5]=z+ez;pos[o+6]=x+fx;pos[o+7]=y+fy;pos[o+8]=z+fz;
   pos[o+9]=q.x+b*q.dx;pos[o+10]=s[3]+q.z-b*q.bank;pos[o+11]=-q.y-b*q.dy;
   const nx=ey*fz-ez*fy,ny=ez*fx-ex*fz,nz=ex*fy-ey*fx,l=127/Math.sqrt(nx*nx+ny*ny+nz*nz),c=col&&colours[k][i%colours[k].length];
   for(let j=0;j<4;j++){
    const g=(v+j)*4;nor[g]=nx*l;nor[g+1]=ny*l;nor[g+2]=nz*l;
    if(c){col[g]=c[0];col[g+1]=c[1];col[g+2]=c[2]}
    if(uv){uv[(v+j)*2]=j%2;uv[(v+j)*2+1]=(i+(j>>1))*interval/10}
   }
   const t=v/4*6;index[t]=v;index[t+1]=v+1;index[t+2]=index[t+3]=v+2;index[t+4]=v+1;index[t+5]=v+3
  }
 }
 // The indices stand there twice, so the range can run over the timing line.
 index.copyWithin(quads*6,0,quads*6);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(nor,4,true));
 if(uv)g.setAttribute('uv',new T.BufferAttribute(uv,2));
 if(col)g.setAttribute('color',new T.BufferAttribute(col,4,true));
 g.setIndex(new T.BufferAttribute(index,1));g.userData.step=each*6;
 circuitStrips.push(g);
 const mesh=new T.Mesh(g,material);mesh.frustumCulled=false;scene.add(mesh);return mesh
}
function trimCircuit(index){
 const radius=uhd?N/2:qualityKey==='lite'?365:660;
 for(const g of circuitStrips)g.setDrawRange(wrap(index-radius)*g.userData.step,radius*2*g.userData.step)
}
strips([[-7,7,0,0]],roadMaterial);
const verges=[-1,1].map(j=>[j*8.15,j*15,-.006,-.006,city?0x485568:0xabed99]);
if(!city)strips(verges.map(s=>s.slice(0,4)),sward);
strips([-1,1].flatMap(j=>[
 [j*6.76,j*6.95,.012,.012,0xffffff],
 [j*7,j*8.15,.004,.004,0xc83244,0xeeeae3],
 // Continuous barriers follow the bank and the climb.
 [j*15,j*15,-.12,.89,0xb6b7bf],[j*15,j*15.33,.89,.89,0xf3f3f6],[j*14.97,j*14.97,.025,.25,0x7a3fd0]
]).concat(city?verges:[]),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
// The hills, in squares of 700 m. Their edge is exactly the edge of the verge.
const land=city?null:makeLand(packs.land,track,compactBuild);
if(!city){
 const {pos,index}=land,n=pos.length/3,whole=new T.BufferGeometry();
 whole.setAttribute('position',new T.BufferAttribute(pos,3));whole.setIndex(new T.BufferAttribute(index,1));whole.computeVertexNormals();
 const nor=whole.attributes.normal.array,tiles=new Map();
 for(let i=0;i<index.length;i+=3){
  const key=Math.floor(pos[index[i]*3]/700)*1e3+Math.floor(pos[index[i]*3+2]/700);let list=tiles.get(key);
  if(!list)tiles.set(key,list=[]);list.push(index[i],index[i+1],index[i+2])
 }
 const seen=new Int32Array(n);
 for(const list of tiles.values()){
  seen.fill(-1);const from=[],index=list.map(v=>seen[v]<0?(seen[v]=from.push(v)-1):seen[v]);
  const p=new Float32Array(from.length*3),q=new Int8Array(from.length*4);
  from.forEach((v,i)=>{for(let k=0;k<3;k++){p[i*3+k]=pos[v*3+k];q[i*4+k]=nor[v*3+k]*127}});
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(q,4,true));
  g.setIndex(new T.BufferAttribute(from.length<65536?Uint16Array.from(index):Uint32Array.from(index),1));scene.add(new T.Mesh(g,sward))
 }
}
// Boxes and other things there are many of: one mesh for each shape and each square of the ground.
const batches=new Map(),dummy=new T.Object3D(),cube=new T.BoxGeometry(),post=cube.clone();
const squares=new Map([[post,1e5]]); // How big a square is for this shape, when it isn't 128 m.
function add(geom,pos,dims,col,angle=0){
 const size=squares.get(geom)||128,key=geom.id+','+Math.floor((pos[0]+64)/size)+','+Math.floor((pos[2]+64)/size);
 if(!batches.has(key))batches.set(key,{geom,items:[]});
 dummy.position.set(...pos);dummy.scale.set(...dims);dummy.rotation.set(0,-angle,0);dummy.updateMatrix();
 batches.get(key).items.push([dummy.matrix.clone(),new T.Color(col)])
}
// Four corners, as rows of [x, y, z] in the order bottom left, bottom right, top left, top right.
function quads(list){
 const p=[],n=[],index=[];
 for(const [a,b,c,d] of list){
  const v=p.length/3,normal=V(...b).sub(V(...a)).cross(V(...c).sub(V(...a))).normalize();
  p.push(...a,...b,...c,...d);for(let i=0;i<4;i++)n.push(normal.x,normal.y,normal.z);index.push(v,v+1,v+2,v+2,v+1,v+3)
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setIndex(index);return g
}
// Grass on the verge: cards with a picture of a tuft, and close to the car real, bent blades. Both come in pieces of 50 stations, made
// when the car comes near: ten stations in each picture, in the memory of a piece that is far behind. So no picture takes longer for it.
function plantMat(name,alpha,intensity){
 let tex=better(loader.load(assets[name]),name);tex.colorSpace=T.SRGBColorSpace;
 tex.anisotropy=compactBuild?2:4;
 let mat=new T.MeshBasicMaterial({map:tex,side:T.DoubleSide,alphaTest:alpha});
 mat.color.setRGB(...intensity);
 return mat
}
const forest3D=city?{update(){}}:makeForest(land);
const card=new T.PlaneGeometry(1,1);
const grassMats=['02c','02e'].map(n=>plantMat(n,.19,[2.1,2.65,1.45]));
const bladeMat=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true});
const pitSide=(k,j)=>j>0&&(k>=N-196||k<116); // No grass where the pit lane is.
// What a piece needs: fresh() makes the meshes, grow(piece, k, rand) puts the grass of one station in them, done(piece) shows it to the chip.
const cards={
 each:compactBuild?12:20,
 fresh(){
  return [0,1].map(j=>{
   const mesh=new T.InstancedMesh(card,grassMats[j],50*this.each);
   mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(150*this.each),3);return mesh
  })
 },
 start(piece){for(const mesh of piece.meshes)mesh.count=0},
 grow(piece,k,rand){
  for(let j=-1;j<2;j+=2){
   if(pitSide(k,j))continue;
   const p=track[wrap(k)],q=track[wrap(k+1)],patch=.5+.3*Math.sin(k*.187+j)+.2*Math.cos(k*.067-j);
   for(let m=0;m<this.each;m++){
    const b=j*(8.23+6.64*rand()),t=rand(),mesh=piece.meshes[m%2],i=mesh.count++;
    let height=(.09+patch*.29)*(.51+rand()*.75)*Math.min(1,(Math.abs(b)-8)*1.25);
    if(k<120||k>N-92)height*=.5;
    const w=height*(1.1+rand()),turn=rand()*Math.PI,c=Math.cos(turn),s=Math.sin(turn),o=mesh.instanceMatrix.array,col=mesh.instanceColor.array;
    const x=p.x+b*p.dx,z=-p.y-b*p.dy,y=p.z-b*p.bank;let n=i*16;
    o[n]=w*c;o[n+2]=-w*s;o[n+5]=height;o[n+8]=s;o[n+10]=c;o[n+1]=o[n+3]=o[n+4]=o[n+6]=o[n+7]=o[n+9]=o[n+11]=0;o[n+15]=1;
    o[n+12]=x+t*(q.x+b*q.dx-x);o[n+13]=y+t*(q.z-b*q.bank-y)+.37*height;o[n+14]=z+t*(-q.y-b*q.dy-z);
    n=i*3;col[n]=.7+rand()*.46;col[n+1]=.75+rand()*.39;col[n+2]=.64+rand()*.32
   }
  }
 },
 done(piece){for(const mesh of piece.meshes){mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;mesh.boundingSphere=piece.round}}
};
const blades={
 fresh(){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(6600*9),3));
  g.setAttribute('color',new T.BufferAttribute(new Uint8Array(6600*12),4,true));return [new T.Mesh(g,bladeMat)]
 },
 start(piece){piece.count=0},
 grow(piece,i,rand){
  const {position,color}=piece.meshes[0].geometry.attributes,vs=position.array,col=color.array;
  for(let j=-1;j<2;j+=2){
   if(pitSide(i,j))continue;
   const p=track[wrap(i)],q=track[wrap(i+1)];
   for(let tuft=0;tuft<22;tuft++){
    const t=rand(),b=8.22+rand()*6.54,clump=.54+.27*Math.sin(.24*i+1.3*b)+.2*Math.cos(.41*i-b),a=j*b;
    let x=p.x+a*p.dx,y=p.z-a*p.bank,z=-p.y-a*p.dy;x+=t*(q.x+a*q.dx-x);y+=t*(q.z-a*q.bank-y)-.013;z+=t*(-q.y-a*q.dy-z);
    const h=(.057+.15*rand())*(.46+clump)*Math.min(1,1.9*(b-8.15))*(i<121||i>N-110?.55:1),tint=(.68+.6*rand())*255,dry=rand()>.84;
    for(let k=0;k<3;k++){
     const r=rand()*6.283,dx=.017*Math.cos(r),dz=.017*Math.sin(r),u=x+dx*3,v=z+dz*3;let n=piece.count*9;
     vs[n]=u-dx;vs[n+1]=y;vs[n+2]=v-dz;vs[n+3]=u+dx;vs[n+4]=y;vs[n+5]=v+dz;vs[n+6]=u+.032+dz*3;vs[n+7]=y+h*(.64+rand()*.54);vs[n+8]=v-dx*3;
     n=piece.count++*12;
     col[n]=12;col[n+1]=13;col[n+2]=4;col[n+4]=12;col[n+5]=16;col[n+6]=4;
     col[n+8]=Math.min(255,tint*(dry?.45:.2));col[n+9]=Math.min(255,tint*(dry?.32:.26));col[n+10]=tint*.056
    }
   }
  }
 },
 done(piece){
  const g=piece.meshes[0].geometry;g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true;
  g.setDrawRange(0,piece.count*3);g.boundingSphere=piece.round
 }
};
const verge=[];let growing=null;
if(!city)for(let i=0;i<N;i+=50)for(const [kind,far] of compactBuild?[[cards,()=>34]]:[[cards,()=>uhd?100:qualityKey==='lite'?34:66],[blades,()=>uhd?57:qualityKey==='lite'?-1:38]])
 verge.push({from:i,kind,far,meshes:null,next:0,seed:0,count:0,round:null});
const spare=new Map([[cards,[]],[blades,[]]]);
// Lets some stations of a piece grow. True when all 50 are there.
function grow(piece,stations){
 if(!piece.meshes){
  piece.meshes=spare.get(piece.kind).pop()||piece.kind.fresh().map(o=>{o.userData.foliage=true;scene.add(notInMirror(still(o)));return o});
  for(const o of piece.meshes)o.visible=false;
  piece.next=0;piece.seed=(piece.from*31+7)*16807%2147483647;piece.kind.start(piece);
  if(!piece.round){
   const m=track[piece.from+25],round=new T.Sphere(V(m.x,m.z,-m.y),0);
   for(let k=0;k<=50;k+=10){const p=track[wrap(piece.from+k)];round.radius=Math.max(round.radius,Math.hypot(p.x-m.x,p.y-m.y,p.z-m.z)+18)}
   piece.round=round
  }
 }
 const rand=()=>(piece.seed=piece.seed*16807%2147483647)/2147483647;
 for(const end=Math.min(50,piece.next+stations);piece.next<end;piece.next++)piece.kind.grow(piece,piece.from+piece.next,rand);
 if(piece.next<50)return false;
 piece.kind.done(piece);return true
}
function nearbyGrass(){
 trimCircuit(near);
 for(const piece of verge){
  let d=Math.abs(piece.from+25-near);d=Math.min(d,N-d);
  const far=piece.far(),seen=d<far;
  if(piece.meshes&&d>far+75){
   for(const o of piece.meshes)o.visible=false;
   spare.get(piece.kind).push(piece.meshes);piece.meshes=null;if(growing===piece)growing=null
  }
  // What is in sight has to be there now. What comes soon grows a little in each picture.
  const grown=piece.meshes&&piece.next>=50;
  if(seen){if(!grown)grow(piece,50);if(growing===piece)growing=null}
  else if(far>0&&d<far+45&&!grown&&!growing)growing=piece;
  if(piece.meshes)for(const o of piece.meshes)o.visible=seen
 }
 if(growing&&grow(growing,10))growing=null
}
// Rocks below the mountain road.
const rock=tiled('rock');rock.repeat.set(4,2);
const crag=new T.DodecahedronGeometry(1,compactBuild?1:2),cp=crag.attributes.position;squares.set(crag,512);
for(let i=0;i<cp.count;i++){
 let x=cp.getX(i),y=cp.getY(i),z=cp.getZ(i),f=1+.095*Math.sin(x*13+y*6+z*4)+.037*Math.cos(y*21-z*6);
 cp.setXYZ(i,x*f,y*f,z*f)
}
crag.computeVertexNormals();
if(!city)for(let i=2415;i<3510;i+=5)if(rnd()<.58){
 let [x,y,z]=point(i,-28-rnd()*3,1);
 add(crag,[x,y,z],[7,5+rnd()*7,11],0xdadbd7,track[i].h)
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
// Starting boxes, pit garages and the main grandstand.
const flat=quads([[[-.5,0,.5],[.5,0,.5],[-.5,0,-.5],[.5,0,-.5]]]); // Paint on the road only has a top.
for(let i=-75;i<108;i+=6){
 const j=wrap(i)%12===3?1:-1;
 add(flat,point(i,j*3,.017),[3,1,.14],0xecefe9);
 for(let x of [-1.45,1.45])add(flat,point(i-1,j*3+x,.017),[.1,1,4.1],0xecefe9)
}
// A seat is only the four sides that can be seen from the track.
const seat=quads([[[-.245,.0575,.5],[.245,.0575,.5],[-.245,.0575,-.5],[.245,.0575,-.5]],[[.245,-.0575,.5],[.245,-.0575,-.5],[.245,.0575,.5],[.245,.0575,-.5]],
 [[-.172,.0575,.5],[-.172,.0575,-.5],[-.172,.465,.5],[-.172,.465,-.5]],[[-.248,.465,.5],[-.172,.465,.5],[-.248,.465,-.5],[-.172,.465,-.5]]]);
for(let i=-76;i<114;i+=4){
 let h=track[wrap(i)].h;
 for(let z of [.48,1.06,1.64,2.22,2.8,3.38])add(cube,point(i,16.21,z),[.12,.035,6.3],0x525368,h);
 add(cube,point(i,16.09,4.1),[.16,.32,8.01],0x943fe2,h);
 add(cube,point(i,16.13,5.62),[.13,2.62,.17],0xd4ddec,h);
 add(cube,point(i,-18.8,8.4),[.2,1.05,.2],0x34414c,h);
 add(cube,point(i,-18.8,7.92),[.55,.12,7.62],0xfafbf8,h);
 // On light graphics five seats beside each other are one bench.
 for(let row=0;row<8;row++)for(const [k,wide] of compactBuild?[[-3,3.01],[0,.49],[3,3.01]]:Array.from({length:11},(_,k)=>[k-5,.49])){
  let [x,y,z]=point(i,-19.3-row,1.19+.58*row);
  add(seat,[x,y,z+k*.63],[1,1,wide],row===4||k===0?0xd8dfe7:row%2?0x373454:0x52318c)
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
const fence=new T.MeshBasicMaterial({map:net,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,opacity:.78});
for(let j of [-1,1]){
 let o=new T.Mesh(new T.PlaneGeometry(336,3.1),fence);
 o.rotation.y=-j*Math.PI/2;o.position.set(...point(0,15*j,3.43));o.position.z=-20;scene.add(notInMirror(o));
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
for(let j of [-1,1])for(let i=14;i<90;i+=18){
 add(cube,point(i,j*16,6),[.12,12,.12],0x343648);
 add(cube,point(i,j*15,11.98),[2.45,.18,.29],0x464353);
 add(cube,point(i,j*14,11.93),[.9,.19,.6],0xe6e6e5)
}
for(let i=0;i<24;i++)for(let k=0;k<2;k++)add(flat,point(0,(i-11.5)*.56,.012+k*.0002).map((v,n)=>n===2?v-k*.55:v),[.56,1,.55],(i+k)%2?0xffffff:0x10121e,track[0].h);
// All the signs are one mesh with one picture: a row for each text, and the same text twice uses the same row.
const signs=[],rows=[],rowSize=compactBuild?.5:1;
function row(key,paint){let i=rows.findIndex(r=>r.key===key);return i<0?rows.push({key,paint})-1:i}
// A sign at `pos`, turned by `turn`, w wide and h high. back: the row to show behind it (0 is plain dark).
function sign(pos,turn,w,h,front,back=0){
 for(const [r,t] of [[front,turn],[back,turn+Math.PI]]){
  const x=Math.cos(t)*w/2,z=-Math.sin(t)*w/2;signs.push({r,at:[[-1,-1],[1,-1],[-1,1],[1,1]].map(([a,b])=>[pos[0]+a*x,pos[1]+b*h/2,pos[2]+a*z])})
 }
}
// Paints a row 1024 wide and 128 high for a sign of this shape, so that the letters are not squeezed on it.
const lettering=(shape,back,paint)=>c=>{c.fillStyle=back;c.fillRect(0,0,1024,128);c.save();const wide=128*shape;c.scale(1024/wide,1);c.textAlign='center';c.font='italic 900 94px Arial';paint(c,wide);c.restore()};
row('dark',c=>{c.fillStyle='#242534';c.fillRect(0,0,1024,128)});
function signboard(i,b,z,w,h,text,color='#d2ff64'){
 const front=row(text,lettering(w/h,'#18112c',(c,wide)=>{c.fillStyle=color;c.fillText(text,wide/2,97,wide*.94)}));
 const flag=i===0?row('finish',c=>{
  c.fillStyle='#131327';c.fillRect(0,0,1024,128);c.save();c.scale(2/3,8/9);
  c.font='italic 1000 92px Arial';c.fillStyle='#ceff64';c.textAlign='center';c.fillText('FINISH',875,105);
  for(let k=0;k<32;k++)for(let j=0;j<3;j++)if((k+j)%2===0&&(k<13||k>22)){c.fillStyle='#ecf3ff';c.fillRect(k*48,j*48,48,48)}
  c.restore()
 }):0;
 sign(point(i,b,z),-track[wrap(i)].h,w,h,front,flag)
}
const board=(i,b,z,w,...rest)=>{boards.push({n:wrap(i),b,half:w/2,k:signs.length,was:null});signboard(i,b,z,w,...rest)};
let signMesh;
const badge=new Image(),adShape=15.95/1.85;
const adA=row('jurtu motorsport',lettering(adShape,'#1c1133',(c,wide)=>{c.font='italic 900 81px Arial';c.fillStyle='#ccfa66';c.fillText('JURTU',wide*.22,93);c.fillStyle='#f0ecff';c.fillText('MOTORSPORT',wide*.67,93)}));
const adB=row('pisteday',lettering(adShape,'#142b4b',(c,wide)=>{c.textAlign='left';c.fillStyle='#fff';c.fillText('pisteday.app',wide*.27,93);if(badge.width)c.drawImage(badge,wide*.12,13,102,102)}));
for(let i=-72;i<108;i+=8)for(let j of [-1,1])sign(point(i,j*14.8,1.02),-j*Math.PI/2,15.95,1.85,i%24===0?adB:adA);
// Poles beside the road [station, side], and boards that fall when a car drives into them (play.js).
const poles=[],boards=[];
for(let j of [-1,1]){add(cube,point(0,j*9,3.4),[.54,6.8,.54],0x252337,track[0].h);poles.push([0,j*9])}
signboard(0,0,6.1,19,1.86,'JURTU    /    MOTORSPORT');
for(let [k,[i,r,l]] of corners.entries()){
 let j=Math.sign(r);
 board(i+7,-11*j,1.44,4,1.35,j>0?'❯ ❯ ❯':'❮ ❮ ❮');
 for(let d of (k===0?[200,150,100,50]:Math.abs(r)<175?[100,50]:[50]))
  board(i-d/2,-9.8*j,1.18,2.5,1.32,String(d));
}
for(let [i,name] of city?[[95,"01   /   MARINA"],[1000,"02   /   FINANCE"],[2000,"03   /   DOCKS"]]:[[95,'01    /    THE VALLEY'],[1800,'02    /    THE MOUNTAIN'],[3600,'03    /    THE DESCENT']]){
 signboard(i,0,6.2,20,1.9,name);
 for(let j of [-1,1]){add(cube,point(i,j*9.65,3.25),[.51,7,.55],0x282339,track[i].h);poles.push([i,j*9.65])}
}
signboard(N-101,11.4,2.75,5,.95,'PIT   /   60');signboard(N-36,11.4,2.75,5,.95,'SERVICE');
{
 const high=rows.length>16?32:16,sheet=canvas(1024*rowSize,high*128*rowSize),uv=[];
 rows.forEach((r,i)=>{sheet.setTransform(rowSize,0,0,rowSize,0,i*128*rowSize);r.paint(sheet)});
 const g=quads(signs.map(s=>s.at));
 // Half a dot inside the row, so that the next row doesn't shine through at the edge.
 for(const {r} of signs)for(const v of [1,1,0,0])uv.push(uv.length/2%2,1-(r+(v?.985:.015))/high);
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 const map=texture(sheet);map.anisotropy=compactBuild?2:8;
 signMesh=new T.Mesh(g,new T.MeshBasicMaterial({map}));signMesh.frustumCulled=false;scene.add(signMesh);
 badge.onload=()=>{sheet.setTransform(rowSize,0,0,rowSize,0,adB*128*rowSize);rows[adB].paint(sheet);map.needsUpdate=true};badge.src=logos.pisteday
}
// A board is two pictures in that mesh, front and back. Knocked over, it is a thing of its own that flies away.
function fell(board){
 const {position:p,normal,uv}=signMesh.geometry.attributes,from=board.k*4,part=(a,size)=>a.array.slice(from*size,(from+8)*size);
 board.was=part(p,3);p.array.fill(0,from*3,(from+8)*3);p.needsUpdate=true;
 const at=point(board.n,board.b,1.2),g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(board.was.map((v,i)=>v-at[i%3]),3));g.setAttribute('normal',new T.BufferAttribute(part(normal,3),3));
 g.setAttribute('uv',new T.BufferAttribute(part(uv,2),2));g.setIndex([0,1,2,2,1,3,4,5,6,6,5,7]);
 const flying=new T.Mesh(g,signMesh.material);flying.position.set(...at);return flying
}
function standBoards(){
 for(const board of boards)if(board.was){signMesh.geometry.attributes.position.array.set(board.was,board.k*12);board.was=null;signMesh.geometry.attributes.position.needsUpdate=true}
}
if(city)buildCity();
for(const {geom,items} of batches.values()){
 let mat=geom===windowPane?pitGlass:geom===crag?mats.crag??=new T.MeshLambertMaterial({map:rock}):mats.box??=new T.MeshLambertMaterial();
 let inst=new T.InstancedMesh(geom,mat,items.length);
 items.forEach(([matrix,col],i)=>{inst.setMatrixAt(i,matrix);inst.setColorAt(i,col)});inst.castShadow=geom!==flat;scene.add(inst)
}
batches.clear();
scene.traverse(o=>{
 if(o.userData.foliage||!o.isMesh||o===sky||o===shade||o.material.transparent)return;
 // On a car only the paint and the plain parts are big enough to throw a shadow.
 if(o.parent!==scene)o.castShadow=o.material===mats.Amethyst||o.material===mats.Trim;
 if(o.material.isMeshLambertMaterial||o.material.isMeshStandardMaterial)o.receiveShadow=true;
});
