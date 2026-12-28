// Full Poly Haven fir meshes near the road, folded boughs at middle distance,
// then solid, tiered crowns. No tree geometry rotates with the camera.
function makeForest(){
 const wood=tiled(assets.bark),needles=tiled(assets.needles),alpha=tiled(assets.coverage,true);
 const bark=new T.MeshLambertMaterial({map:wood,side:T.DoubleSide,color:0xc3b6a8});
 const leaves=new T.MeshLambertMaterial({map:needles,alphaMap:alpha,alphaTest:.22,side:T.DoubleSide});
 leaves.color.setRGB(.89,1.19,1.02);
 // Preserve small needles when the mip chain averages them with clear pixels.
 leaves.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
    float coverageLimit=mix(.26,.095,smoothstep(14.,95.,length(vViewPosition)));
    if(diffuseColor.a < coverageLimit) discard;
  `)
 };
 const crownMat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 const trees=decode(hills[2],Float32Array),cells=new Map();
 let seed=329;const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 const temp=new T.Object3D();
 for(let i=0;i<trees.length;i+=6){
  const x=trees[i],y=trees[i+1],z=trees[i+2],kind=Math.min(2,Math.floor(trees[i+3]*3)),height=trees[i+4],r=trees[i+5];
  let kx=Math.floor(x/64),kz=Math.floor(z/64),key=kx*8192+kz;
  if(!cells.has(key))cells.set(key,{x:kx*64+32,z:kz*64+32,items:[]});
  let width=height*(.69+.31*rand());
  temp.position.set(x,y-.09,z);
  temp.rotation.set(.055*(rand()-.5),r*6.283,.055*(rand()-.5));
  temp.scale.set(width,height,width);temp.updateMatrix();
  let hue=.7+rand()*.57;
  let color=new T.Color(hue*(.77+.31*rand()),hue*(.91+.19*rand()),hue*(.88+.37*rand()));
  cells.get(key).items.push({x,z,lod:.77+.47*r,kind,m:temp.matrix.clone(),color})
 }
 function unpack([p,t]){
  let g=new T.BufferGeometry(),data=new T.InterleavedBuffer(decode(p,Float32Array),5);
  g.setAttribute('position',new T.InterleavedBufferAttribute(data,3,0));
  g.setAttribute('uv',new T.InterleavedBufferAttribute(data,2,3));
  g.setIndex(new T.BufferAttribute(decode(t,Uint16Array),1));g.computeVertexNormals();return g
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
  let o=new T.InstancedMesh(g,mat,capacity);o.frustumCulled=false;o.userData.foliage=true;
  o.castShadow=cast;o.receiveShadow=cast;o.instanceMatrix.setUsage(T.DynamicDrawUsage);o.count=0;
  scene.add(o);return o
 }
 let full=firModels.map(([stem,fan])=>[batch(unpack(stem),bark,300,true),batch(unpack(fan),leaves,300,true)]);
 let mid=[batch(trunk,bark,2300,true),batch(boughs(1),leaves,2300,true)];
 let outer=[batch(crown(6,7),crownMat,11000,false)],far=[batch(crown(2,5),crownMat,trees.length/6,false)];
 let heading=Infinity;let all=[...full.flat(),...mid,...outer,...far],lastX=Infinity,lastZ=Infinity,lastMode;
 function add(group,t){
  for(let o of group){
   if(o.count>=o.instanceMatrix.count)throw Error('Forest batch capacity exceeded');
   o.setMatrixAt(o.count,t.m);o.setColorAt(o.count++,t.color)
  }
 }
 function update(x,z,high,view=0,mirrors=false,lite=false){
  let detail=high?2:lite?0:1,style=detail+(mirrors?4:0);
  if(Math.abs(x-lastX)+Math.abs(z-lastZ)<5&&lastMode===style&&Math.abs(heading-view)<.09)return;
  lastX=x;lastZ=z;lastMode=style;heading=view;
  for(let o of all)o.count=0;
  const close=high?43:lite?0:23,medium=high?151:lite?64:82,detailed=high?418:lite?155:226,limit=high?1180:lite?555:735;
  const forwardX=Math.sin(view),forwardZ=-Math.cos(view);
  for(let o of mid)o.castShadow=high;
  for(let o of outer)o.castShadow=false;
  for(const cell of cells.values()){
   if((x-cell.x)**2+(z-cell.z)**2>(limit*1.15+46)**2)continue;
   for(const t of cell.items){
    let dx=t.x-x,dz=t.z-z,d=(dx*dx+dz*dz)*t.lod;
    let ahead=dx*forwardX+dz*forwardZ;
    if(ahead< -39){
     if(!mirrors||ahead< -255)continue;
     d*=6
    }
    if(Math.abs(dx*forwardZ-dz*forwardX)>Math.abs(ahead)*(mirrors?2.12:1.55)+55)continue;
    if(d>limit*limit)continue;
    add(d<close*close?full[t.kind]:d<medium*medium?mid:d<detailed*detailed?outer:far,t)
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
 return {update,all,count:trees.length/6}
}
