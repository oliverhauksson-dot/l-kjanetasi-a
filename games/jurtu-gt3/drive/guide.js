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
    speed[j]=Math.min(speed[j],Math.sqrt(10.8*Math.abs(r)))
   }else offset[j]-=sign*2.4*(i<0?1+i/55:1-(i-span)/50)
  }
 }
 for(let k=N*2-1;k>=0;k--){
  let i=wrap(k),next=wrap(i+1);
  speed[i]=Math.min(speed[i],Math.sqrt(speed[next]**2+2*interval*10.8+19.62*(track[next].z-track[i].z)))
 }
 for(let pass=0;pass<12;pass++){
  let buf=offset.slice();
  for(let i=0;i<N;i++)offset[i]=(buf[wrap(i-2)]+buf[i]+buf[wrap(i+2)])/3
 }
 const pos=[],colors=[];
 for(let i=0;i<N;i+=3){
  const color=new T.Color(speed[i]>speed[wrap(i+5)]+.3?0xff422e:speed[i]<48?0xffce49:0x62fdb1);
  let apex=k=>clamp(offset[wrap(k)],-4.65,4.65);
  for(let [k,w] of [[0,-.32],[0,.32],[2,0]]){
   pos.push(...point(i+k,apex(i+k)+w,.053));colors.push(color.r,color.g,color.b)
  }
 }
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 let mesh=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,opacity:.76,depthWrite:false}));
 scene.add(mesh);mesh.visible=false;return {mesh,speed,offset}
}
