// How fast a bend can be driven, in m/s: the faster the car goes, the harder the air presses it on the road. With room to spare.
const bendSpeed=radius=>Math.sqrt(10.8*radius/Math.max(.2,1-.0009*radius));
// Apex offsets blend into approach and exit positions. Work backwards from
// corner speed to allow braking distance, including the local gradient.
function racingGuide(){
 const offset=new Float32Array(N),speed=new Float32Array(N).fill(84);
 for(let [n,r,len] of corners){
  let span=Math.round(len/interval),sign=Math.sign(r);
  for(let i=-55;i<=span+50;i++){
   let j=wrap(n+i),f=i/span;
   if(i>=0&&i<=span){
    offset[j]+=sign*(-2.4+6.6*Math.sin(Math.PI*f));
    speed[j]=Math.min(speed[j],bendSpeed(Math.abs(r)))
   }else offset[j]-=sign*2.4*(i<0?1+i/55:1-(i-span)/50)
  }
 }
 for(let k=N*2-1;k>=0;k--){
  let i=wrap(k),next=wrap(i+1);
  speed[i]=Math.min(speed[i],Math.sqrt(speed[next]**2+2*interval*11.5+19.62*(track[next].z-track[i].z)))
 }
 for(let pass=0;pass<12;pass++){
  let buf=offset.slice();
  for(let i=0;i<N;i++)offset[i]=(buf[wrap(i-2)]+buf[i]+buf[wrap(i+2)])/3
 }
 const pos=[];
 for(let i=0;i<N;i+=3){
  let apex=k=>clamp(offset[wrap(k)],-4.65,4.65);
  for(let [k,w] of [[0,-.32],[0,.32],[2,0]]){
   pos.push(...point(i+k,apex(i+k)+w,.053))
  }
 }
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 const shown=new T.BufferAttribute(new Uint8Array(N*4),4,true),shades=[0x62fdb1,0xffce49,0xff422e].map(hex=>[...new T.Color(hex).toArray(),1].map(v=>Math.round(v*255)));
 g.setAttribute('color',shown);let painted=0;
 // The colours are for the speed of the car right now. Red: at this speed it is too fast there, so brake. Yellow: keep the speed.
 // Green: gas. The speed at every place already leaves the way to brake for the next bend. On a wet road all of it is less.
 function colour(v,wet){
  if(!mesh.visible||performance.now()-painted<60)return;
  painted=performance.now();
  const first=Math.floor(near/3)-4,all=N/3;
  for(let k=0;k<130;k++){
   const j=(first+k+all)%all,most=speed[j*3]*(1-.13*wet),shade=shades[v>most+1?2:v>most-3.5?1:0];
   for(let c=0;c<3;c++)shown.array.set(shade,(j*3+c)*4)
  }
  if(first>=0&&first+130<=all)shown.addUpdateRange(first*12,130*12);else shown.clearUpdateRanges();
  shown.needsUpdate=true
 }
 let mesh=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,forceSinglePass:true,transparent:true,opacity:.76,depthWrite:false}));
 for(let i=0;i<N;i++)shown.array.set(shades[0],i*4);
 scene.add(notInMirror(mesh));mesh.visible=false;return {mesh,speed,offset,colour}
}
