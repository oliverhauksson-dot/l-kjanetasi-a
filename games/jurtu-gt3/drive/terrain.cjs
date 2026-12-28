// Offline mesh generation. Requires Delaunator 5.0.1.
const fs=require('fs'),Delaunator=require(process.argv[2]||'delaunator'),assert=require('assert');
const source=fs.readFileSync('world.js','utf8');
const {track,N,point}=Function(fs.readFileSync('route.js','utf8')+source.slice(source.indexOf('const N=route'),source.indexOf('let near='))+';return {track,N,point}')();
let seed=12871;
function rand(){return (seed=16807*seed%2147483647)/2147483647}
const verts=[],distances=[],indices=[],stations=[];
function vertex(x,y,z,d,n){verts.push([x,y,z]);distances.push(d);stations.push(n)}
// Both terrain boundaries share their positions with the outside edges of the grass verge.
for(let j of [1,-1])for(let i=0;i<N;i++)vertex(...point(i,j*15,-.006),15,i);
function sample(x,z){
 let min=Infinity,n=0;
 for(let i=0;i<N;i+=8){
  let p=track[i],d=(x-p.x)**2+(z+p.y)**2;
  if(d<min){min=d;n=i}
 }
 let k=n;
 for(let i=k-8;i<=k+8;i++){
  let t=(i+N)%N,p=track[t],d=(x-p.x)**2+(z+p.y)**2;
  if(d<min){min=d;n=t}
 }
 return [Math.sqrt(min),n]
}
function add(x,z,d,n){
 let p=track[n],side=Math.sign((x-p.x)*p.dx-(z+p.y)*p.dy);
 let u=Math.max(0,d-15),falloff=1-Math.exp(-u/80);
 // Blend elevations of nearby road sections so valleys meet smoothly between switchbacks.
 let sum=0,w=0;
 for(let k=0;k<N;k+=16){
  let q=track[k],r2=(x-q.x)**2+(z+q.y)**2;
  let weight=1/(r2+625)**2;sum+=weight*q.z;w+=weight
 }
 const hill=26*Math.sin(.012*x+.004*z)*Math.cos(.015*z)+18*Math.sin(.007*z-.019*x)+5*Math.sin(x*.056+z*.04)+2*Math.cos(x*.102-z*.085);
 const base=p.z-side*p.bank*Math.min(d,20);
 const cut=(n>2450&&n<3510?-side*22:0);
 let h=base+(sum/w-base)*falloff+(hill+cut-5)*falloff+Math.min(1,u/15)*(rand()-.5)*.66;
 if(n<120||n>N-100)h=base+(h-base)*Math.min(1,Math.max(0,(u-15)/40));
 vertex(x,h,z,d,n)
}
for(let i=0;i<N;i+=2)for(let j of [-1,1]){
 let [x,,z]=point(i,j*(18.4+rand()*.6));add(x,z,...sample(x,z))
}
for(let [step,lo,hi] of [[5,21,48],[10,48,118],[20,118,300],[38,300,Infinity]]){
 for(let X=-1100;X<3100;X+=step)for(let Z=-2500;Z<2500;Z+=step){
  const x=X+step*(rand()-.5)*.77,z=Z+step*(rand()-.5)*.77;
  if(hi<300&&(x< -hi||x>1940+hi||Math.abs(z)>1410+hi))continue;
  let [d,n]=sample(x,z);if(d>=lo&&d<hi)add(x,z,d,n)
 }
}
let tri=Delaunator.from(verts,v=>v[0],v=>v[2]).triangles;
const links=verts.map(()=>new Set()),edges=new Set();
for(let k=0;k<tri.length;k+=3){
 let [a,b,c]=tri.subarray(k,k+3);
 if(Math.max(a,b,c)<2*N){
  let [d]=sample(...[0,2].map(i=>(verts[a][i]+verts[b][i]+verts[c][i])/3));if(d<15)continue;
 }
 indices.push(a,b,c);
 for(let [u,v] of [[a,b],[b,c],[c,a]]){
  links[u].add(v);links[v].add(u);
  if(u<2*N&&v<2*N)edges.add(Math.min(u,v)*2*N+Math.max(u,v))
 }
}
for(let i=0;i<2*N;i++){
 const j=(i+1)%N===0?i+1-N:i+1;
 assert(edges.has(Math.min(i,j)*2*N+Math.max(i,j)),'Missing edge '+i)
}
for(let pass=0;pass<10;pass++){
 let H=verts.map(v=>v[1]);
 for(let i=2*N;i<verts.length;i++){
  let v=verts[i],h=0,w=0;
  for(let j of links[i]){
   let q=verts[j],f=1/Math.hypot(v[0]-q[0],v[2]-q[2]);h+=f*H[j];w+=f
  }
  v[1]=H[i]*.46+.54*h/w
 }
}
let trees=[];
const cells=new Map();
function plant(a,b,c){
 let u=rand(),v=rand();if(u+v>1){u=1-u;v=1-v}
 const w=1-u-v,A=verts[a],B=verts[b],C=verts[c];
 const x=u*A[0]+v*B[0]+w*C[0],z=u*A[2]+v*B[2]+w*C[2],y=u*A[1]+v*B[1]+w*C[1];
 const d=u*distances[a]+v*distances[b]+w*distances[c],n=stations[a];
 if(d<19||d>780||((n<132||n>N-108)&&d<58))return;
 const forest=n>3800&&n<5120,rocky=n>2380&&n<3510;
 const patch=.49+.24*Math.sin(x*.037+z*.023)+.21*Math.sin(z*.073)+.18*Math.cos(x*.053-z*.014);
 const chance=(forest?.89:rocky?.36:.65)*Math.min(1,patch*2)*(d>130?.68:1);
 if(rand()>chance)return;
 const gx=Math.floor(x/4),gz=Math.floor(z/4),key=gx*20000+gz;
 let juvenile=rand()<.24,r=juvenile?1.45:2.35;
 for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
  const group=cells.get(key+i*20000+j);if(!group)continue;
  for(const t of group)if((x-t.x)**2+(z-t.z)**2<(r+t.r)**2)return;
 }
 if(!cells.has(key))cells.set(key,[]);
 cells.get(key).push({x,z,r});
 const height=(juvenile?3+rand()*6:10+rand()*10)*(1+.12*Math.cos(x*.041+z*.029));
 trees.push(x,y,z,rand(),height,rand())
}
for(let k=0;k<indices.length;k+=3){
 let a=indices[k],b=indices[k+1],c=indices[k+2];
 let d=(distances[a]+distances[b]+distances[c])/3;if(d>780)continue;
 const A=verts[a],B=verts[b],C=verts[c];
 let area=.5*Math.abs((B[0]-A[0])*(C[2]-A[2])-(B[2]-A[2])*(C[0]-A[0]));
 let tries=Math.floor(rand()+area/(d<90?15:d<240?32:105));
 for(let t=0;t<tries;t++)plant(a,b,c)
}
const pack=a=>Buffer.from(a.buffer).toString('base64');
console.log(verts.length,'vertices',indices.length/3,'triangles',trees.length/6,'trees',2*N,'verified edges');
fs.writeFileSync('hills.js','const hills='+JSON.stringify([pack(Float32Array.from(verts.flat())),pack(Uint32Array.from(indices)),pack(Float32Array.from(trees))])+';')
