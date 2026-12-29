// Arc-length sampling keeps physics, racing line and timing on two-metre stations.
const city=location.hash==='#harbour';
if(city){
 const nodes=[[0,0],[0,720],[520,720],[520,410],[910,410],[910,810],[1420,810],[1420,120],[1110,120],[1110,-260],[1510,-260],[1510,-730],[650,-730],[650,-510],[340,-510],[340,-840],[0,-840],[0,0]];
 const path=[];
 let x=0,y=0,h=0,total=0;
 function segment(len,r=0){
  path.push({x,y,h,r,start:total,len});
  const end=h+(r?len/r:0);
  x+=r?r*(Math.cos(h)-Math.cos(end)):len*Math.sin(h);
  y+=r?r*(Math.sin(end)-Math.sin(h)):len*Math.cos(h);
  h=end;total+=len
 }
 for(let i=1;i<nodes.length;i++){
  let [a,b]=nodes[i],d=Math.hypot(a-x,b-y);
  if(i===nodes.length-1){segment(d);break}
  const [u,v]=nodes[i+1],turn=Math.sign(Math.sin(Math.atan2(u-a,v-b)-h));
  const radius=[115,85,72,90,115,152,93,106,82,124,135,85,78,71,96,98][i-1];
  segment(d-radius);segment(radius*Math.PI/2,radius*turn)
 }
 const scale=6000/total;
 route.length=corners.length=0;
 for(const a of path)if(a.r)corners.push([Math.round(a.start*scale/2),a.r*scale,a.len*scale]);
 let j=0;
 for(let i=0;i<3000;i++){
  const s=i*2/scale;
  while(path[j+1]&&path[j+1].start<=s)j++;
  const {x,y,h,r,start}=path[j],d=s-start,t=h+(r?d/r:0);
  route.push([(x+(r?r*(Math.cos(h)-Math.cos(t)):d*Math.sin(h)))*scale,
   (y+(r?r*(Math.sin(t)-Math.sin(h)):d*Math.cos(h)))*scale,12,0])
 }
}
function buildCity(){
 // In pieces of 200 m: one big square lies only 6 cm under the road, and at some places it was drawn over it, so the road turned black.
 const floor=new T.Mesh(new T.PlaneGeometry(5000,5000,25,25),new T.MeshLambertMaterial({color:0x293041}));
 floor.rotation.x=-Math.PI/2;floor.position.y=11.94;scene.add(floor);
 const walls=canvas(256,512);
 walls.fillStyle='#10182c';walls.fillRect(0,0,256,512);
 for(let i=0;i<32;i++){
  const amber=rnd()<.3;
  for(let k=0;k<16;k++){
   walls.fillStyle=rnd()<.34?(amber?'#ffd39c':'#a1dfff'):'#273659';
   walls.globalAlpha=.22+rnd()*.78;walls.fillRect(k*16+1,i*16+2,13,10)
  }
 }
 walls.globalAlpha=1;
 const facade=new T.MeshBasicMaterial({map:texture(walls)}),lights=new T.MeshBasicMaterial();
 const blocks=[],strips=[];
 function put(list,pos,size,color,angle=0){
  dummy.position.set(...pos);dummy.scale.set(...size);dummy.rotation.set(0,-angle,0);dummy.updateMatrix();
  list.push([dummy.matrix.clone(),new T.Color(color)])
 }
 for(let x=-340;x<1530;x+=48)for(let z=-1010;z<1050;z+=48){
  let min=Infinity;
  for(let i=0;i<N;i+=6)min=Math.min(min,(x-track[i].x)**2+(z+track[i].y)**2);
  if(min<48**2||Math.abs(x)<68&&Math.abs(z)<255||rnd()<.14)continue;
  const h=32+Math.floor(176*rnd()**2),w=24+14*rnd(),d=22+15*rnd();
  put(blocks,[x,12+h/2,z],[w,h,d],[0xb1bbee,0x5775b1,0xe7dce2,0x96b7dc][Math.floor(rnd()*4)]);
  if(rnd()<.55)put(strips,[x,12+h,z],[w+.15,.83,d+.15],rnd()<.6?0x62d9ff:0xff5588);
  if(h>130)put(strips,[x,16+h,z],[.5,8,.5],0xff5272)
 }
 for(let i=0;i<N;i+=12)for(let j of [-1,1]){
  const h=track[i].h;
  add(post,point(i,j*15.5,4),[.18,8,.18],0x56677a,h);
  put(strips,point(i,j*14.1,8),[3,.14,.36],0xe3faff,h);
  for(let k=0;k<12;k+=2)put(strips,point(i+k,j*14.92,.74),[.12,.16,4.2],j<0?0x55dbff:0xff3683,track[i+k].h)
 }
 for(const list of [blocks,strips]){
  let mesh=new T.InstancedMesh(cube,list===blocks?facade:lights,list.length);
  list.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)});scene.add(mesh)
 }
}
