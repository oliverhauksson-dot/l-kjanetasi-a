// The trees: full fir meshes near the road, folded boughs at middle distance, then solid crowns in tiers.
// No tree turns with the camera. The trees stand in squares of 64 m. In most squares every tree is drawn in the same way,
// and then the whole square is copied at once: that keeps it quick on a slow computer.
function makeForest(land){
 const wood=tiled('bark'),needles=tiled('needles');
 const bark=new T.MeshLambertMaterial({map:wood,side:T.DoubleSide,color:0xc3b6a8});
 const leaves=new T.MeshLambertMaterial({map:needles,alphaTest:.22,side:T.DoubleSide});
 leaves.color.setRGB(.89,1.19,1.02);
 // Preserve small needles when the mip chain averages them with clear pixels.
 leaves.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
    float coverageLimit=mix(.26,.095,smoothstep(14.,95.,length(vViewPosition)));
    if(diffuseColor.a < coverageLimit) discard;
  `)
 };
 const crownMat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 let seed=329;const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 const place=land.trees,total=place.length/4,cells=land.groves;
 const matrix=new Float32Array(total*16),tint=new Float32Array(total*3),lod=new Float32Array(total),kinds=new Uint8Array(total);
 const temp=new T.Object3D();
 for(let i=0;i<total;i++){
  const x=place[i*4],y=place[i*4+1],z=place[i*4+2],height=place[i*4+3],r=rand();kinds[i]=Math.floor(rand()*3);
  let width=height*(.69+.31*rand());
  temp.position.set(x,y-.09,z);
  temp.rotation.set(.055*(rand()-.5),r*6.283,.055*(rand()-.5));
  temp.scale.set(width,height,width);temp.updateMatrix();temp.matrix.toArray(matrix,i*16);
  let hue=.7+rand()*.57;lod[i]=.77+.47*r;
  tint[i*3]=hue*(.77+.31*rand());tint[i*3+1]=hue*(.91+.19*rand());tint[i*3+2]=hue*(.88+.37*rand())
 }
 function fir({n,data,index}){
  const a=new Float32Array(n*5),g=new T.BufferGeometry(),buffer=new T.InterleavedBuffer(a,5);
  for(let i=0;i<a.length;i++)a[i]=data[i]*(i%5<3?1/4096:1/1024);
  g.setAttribute('position',new T.InterleavedBufferAttribute(buffer,3,0));
  g.setAttribute('uv',new T.InterleavedBufferAttribute(buffer,2,3));
  g.setIndex(new T.BufferAttribute(index,1));g.computeVertexNormals();return g
 }
 function boughs(kind){
  let p=[],uv=[],idx=[];
  for(let layer=0;layer<16;layer++){
   let t=layer/16,level=.105+.845*t;
   for(let j=0;j<7;j++){
    let a=j*Math.PI*2/7+layer*2.408+rand()*.39,dx=Math.cos(a),dz=Math.sin(a);
    let radius=(.249+kind*.022)*Math.pow(1-t,.76)*(.74+.38*rand()),y=level+rand()*.04;
    let i=p.length/3;
    // Each branch has a sloping spine and two drooping, textured needle fans.
    for(let [u,v,lift] of [[0,0,0],[.56,-.51,-.58],[.56,0,-.035],[.56,.51,-.58],[1,0,-.19+t*.53]]){
     p.push(radius*(dx*u-dz*v),y+radius*lift,radius*(dz*u+dx*v));
     uv.push(.474+v*.325,.242+u*.482)
    }
    idx.push(i,i+1,i+2,i,i+2,i+3,i+1,i+4,i+2,i+2,i+4,i+3)
   }
  }
  let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g
 }
 const trunk=new T.CylinderGeometry(.002,.018,1.04,6).translate(0,.45,0);
 function crown(tiers,sides){
  let p=[],color=[],idx=[];
  function cone(y,r,h,base){
   let j=p.length/3;
   p.push(0,y+h,0);color.push(...(base?[.11,.062,.032]:[.083,.128,.052]));
   for(let k=0;k<sides;k++){
    let a=k*2*Math.PI/sides+y*10,f=base?1:.68+rand()*.56;
    p.push(Math.cos(a)*r*f,y+(base?0:.118*rand()),Math.sin(a)*r*f);
    color.push(...(base?[.079,.047,.03]:[.012,.034,.013]));
    idx.push(j,j+1+(k+1)%sides,j+1+k)
   }
  }
  cone(-.055,.022,.68,true);
  for(let j=0;j<tiers;j++){
   let t=j/tiers;cone(.085+.8*t,.26*(1-.86*t),j===tiers-1?.915-.8*t:.34+.22*(1-t),false)
  }
  let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.setIndex(idx);g.computeVertexNormals();return g
 }
 function batch(g,mat,capacity,cast){
  let o=new T.InstancedMesh(g,mat,Math.min(capacity,total));o.frustumCulled=false;o.userData.foliage=true;
  o.instanceColor=new T.InstancedBufferAttribute(new Float32Array(o.count*3),3);
  o.castShadow=cast;o.receiveShadow=cast;o.instanceMatrix.setUsage(T.DynamicDrawUsage);o.count=0;
  scene.add(o);return o
 }
 const mid=[batch(trunk,bark,2300,true),batch(boughs(1),leaves,2300,true)];
 const outer=[batch(crown(6,7),crownMat,11000,false)],far=[batch(crown(2,5),crownMat,total,false)];
 const all=[...mid,...outer,...far],full=[];
 // The full firs come later, and only to computers: light graphics never draw them.
 withPack('firs',async ({meta,pieces})=>{
  const next=pieces();
  for(const kind of meta.firs){const [stem,fan]=kind.map(([t,n])=>fir(next(t,n,5)));full.push([batch(stem,bark,300,true),batch(fan,leaves,300,true)]);await breath()}
  all.unshift(...full.flat());lastX=Infinity
 });
 let heading=Infinity,lastX=Infinity,lastZ=Infinity,lastMode;
 // Puts the trees from a to b in every mesh of the group.
 function add(group,a,b){
  for(const o of group){
   if(o.count+b-a>o.instanceMatrix.count)b=a+o.instanceMatrix.count-o.count; // Full: the rest is left out.
   const places=o.instanceMatrix.array,colours=o.instanceColor.array;let n=o.count*16;
   if(b-a>4){places.set(matrix.subarray(a*16,b*16),n);colours.set(tint.subarray(a*3,b*3),o.count*3)}
   else{for(let k=a*16;k<b*16;k++)places[n++]=matrix[k];n=o.count*3;for(let k=a*3;k<b*3;k++)colours[n++]=tint[k]}
   o.count+=b-a
  }
 }
 function update(x,z,high,view=0,mirrors=false,lite=false){
  let detail=high?2:lite?0:1,style=detail+(mirrors?4:0);
  if(Math.abs(x-lastX)+Math.abs(z-lastZ)<(lite?10:7)&&lastMode===style&&Math.abs(heading-view)<.09)return;
  lastX=x;lastZ=z;lastMode=style;heading=view;
  for(let o of all)o.count=0;
  const close=lite||full.length<3?0:high?43:23,medium=high?151:lite?64:82,detailed=high?418:lite?155:226,limit=high?1180:lite?555:735;
  const kind=d=>d<close*close?0:d<medium*medium?1:d<detailed*detailed?2:d<limit*limit?3:4;
  const forwardX=Math.sin(view),forwardZ=-Math.cos(view),spread=mirrors?2.12:1.55;
  for(let o of mid)o.castShadow=high;
  for(const cell of cells){
   const cx=cell.x-x,cz=cell.z-z,dist=Math.sqrt(cx*cx+cz*cz);
   if(dist>limit*1.15+46)continue;
   const cellAhead=cx*forwardX+cz*forwardZ,behind=cellAhead< -39-46;
   if(behind&&(!mirrors||cellAhead< -255-46))continue;
   if(Math.abs(cx*forwardZ-cz*forwardX)-46>(Math.abs(cellAhead)+46)*spread+55)continue;
   // The nearest and the farthest this square's trees can be.
   const m=Math.max(0,dist-46),n=dist+46,times=behind?6:1,a=kind(m*m*.77*times),b=kind(n*n*1.24*times);
   if(a===4)continue;
   if(a===b&&a>0&&(behind||cellAhead>46-39)){add([full[0],mid,outer,far][a],cell.from,cell.to);continue}
   for(let i=cell.from;i<cell.to;i++){
    let dx=place[i*4]-x,dz=place[i*4+2]-z,d=(dx*dx+dz*dz)*lod[i];
    let ahead=dx*forwardX+dz*forwardZ;
    if(ahead< -39){
     if(!mirrors||ahead< -255)continue;
     d*=6
    }
    if(Math.abs(dx*forwardZ-dz*forwardX)>Math.abs(ahead)*spread+55)continue;
    const k=kind(d);
    if(k<4)add(k?k===1?mid:k===2?outer:far:full[kinds[i]],i,i+1)
   }
  }
  for(let o of all){
   o.visible=o.count>0;
   if(!o.visible)continue;
   for(let buf of [o.instanceMatrix,o.instanceColor]){
    buf.clearUpdateRanges();buf.addUpdateRange(0,o.count*buf.itemSize);buf.needsUpdate=true
   }
  }
 }
 return {update,all,count:total}
}
