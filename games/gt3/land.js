// The land around the mountain circuit: its hills and its 74,000 trees. Only a small map of it is downloaded (land.bin): how high
// the ground is on a net of 16 m, how it goes on right beside the road, and how many trees stand on every square of 32 m.
// The triangles and the place of each tree are worked out from that, the same ones on every device.
const landMap={x:-1120,z:-2571,step:16,wide:265,deep:321,rows:[19.5,26,35],every:4,square:32,across:133,along:161,grain:.1};
// The nearest place of the road for each crossing of the net, and how far it is (squared). It is known on the road itself, and
// then every crossing passes it on to the next ones.
function roadNet(track){
 const {x:x0,z:z0,step,wide,deep}=landMap,near=new Int16Array(wide*deep).fill(-1),far=new Float32Array(wide*deep).fill(1e9);
 function offer(k,i,j,n){if(n<0)return;const t=track[n],a=x0+i*step-t.x,b=z0+j*step+t.y,d=a*a+b*b;if(d<far[k]){far[k]=d;near[k]=n}}
 for(let n=0;n<track.length;n+=2){const i=Math.round((track[n].x-x0)/step),j=Math.round((-track[n].y-z0)/step);for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)offer((j+b)*wide+i+a,i+a,j+b,n)}
 for(let j=1;j<deep;j++)for(let i=1;i<wide-1;i++){const k=j*wide+i;offer(k,i,j,near[k-1]);offer(k,i,j,near[k-wide]);offer(k,i,j,near[k-wide-1]);offer(k,i,j,near[k-wide+1])}
 for(let j=deep-2;j>=0;j--)for(let i=wide-2;i>=0;i--){const k=j*wide+i;offer(k,i,j,near[k+1]);offer(k,i,j,near[k+wide]);offer(k,i,j,near[k+wide+1]);if(i)offer(k,i,j,near[k+wide-1])}
 return {near,far}
}
// Far from the road the heights are stored in bigger steps.
const landGrain=far=>far<1.7e4?.1:far<9e4?.3:.8;
function makeLand(data,track,lite=false){
 const {x:x0,z:z0,step,wide,deep,rows,every,square,across,along,grain}=landMap,N=track.length,wrap=i=>(i%N+N)%N,{near,far}=roadNet(track);
 const clamp=(v,a,b)=>v<a?a:v>b?b:v;
 let seed=48271;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
 // Where a point is, seen from the road: the station, how far to the side (minus is left) and how far away.
 const place={n:0,b:0,d:0};
 function beside(x,z){
  let n=near[clamp(Math.round((z-z0)/step),1,deep-2)*wide+clamp(Math.round((x-x0)/step),1,wide-2)],best=(x-track[n].x)**2+(z+track[n].y)**2;
  for(let s=8;s;s>>=1)for(let way=-s;way<=s;way+=2*s)for(;;){const m=wrap(n+way),t=track[m],a=x-t.x,b=z+t.y,d=a*a+b*b;if(d>=best)break;best=d;n=m}
  const t=track[n];place.n=n;place.b=(x-t.x)*t.dx+(-z-t.y)*t.dy;place.d=Math.sqrt(best);return place
 }
 // The same without a search: only from the nearest crossing of the net, so it can be 12 m wrong.
 const roughly=(x,z)=>Math.sqrt(far[clamp(Math.round((z-z0)/step),1,deep-2)*wide+clamp(Math.round((x-x0)/step),1,wide-2)]);
 // The heights: every 128 m first, then the points between them, each as the difference to a smooth curve through its neighbours.
 const high=new Float32Array(wide*deep),next=data.numbers('heights');
 {
  let last=0;for(let j=0;j<deep;j+=8)for(let i=0;i<wide;i+=8)high[j*wide+i]=last=Math.fround(last+next()*grain);
  const between=(k,by,at,end)=>at<3||at>end-3?(high[k-by]+high[k+by])/2:(9*(high[k-by]+high[k+by])-high[k-3*by]-high[k+3*by])/16;
  for(let s=4;s;s>>=1){
   for(let j=0;j<deep;j+=2*s)for(let i=s;i<wide;i+=2*s){const k=j*wide+i;high[k]=between(k,s,i/s,(wide-1)/s)+next()*landGrain(far[k])}
   for(let j=s;j<deep;j+=2*s)for(let i=0;i<wide;i+=s){const k=j*wide+i;high[k]=between(k,s*wide,j/s,(deep-1)/s)+next()*landGrain(far[k])}
  }
 }
 // The height at any place: a smooth curve through the 16 points of the net around it.
 const curve=(a,b,c,d,t)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
 function height(x,z){
  const u=clamp((x-x0)/step,1,wide-2.001),v=clamp((z-z0)/step,1,deep-2.001),i=Math.floor(u),j=Math.floor(v),s=u-i,t=v-j;let k=(j-1)*wide+i-1;
  const a=curve(high[k],high[k+1],high[k+2],high[k+3],s);k+=wide;const b=curve(high[k],high[k+1],high[k+2],high[k+3],s);k+=wide;
  const c=curve(high[k],high[k+1],high[k+2],high[k+3],s);k+=wide;return curve(a,b,c,curve(high[k],high[k+1],high[k+2],high[k+3],s),t)
 }
 // Beside the road the ground is known better: three rows on each side, a point every 8 m.
 const count=N/every,row=new Float32Array(count*6),step2=data.numbers('rows');
 for(let r=0;r<6;r++){let last=0;for(let k=0;k<count;k++)row[r*count+k]=last+=step2()*grain}
 const rowSide=r=>(r<3?1:-1)*rows[r%3];
 function rowHeight(r,n){const f=n/every,k=Math.floor(f)%count,a=row[r*count+k],b=row[r*count+(k+1)%count];return a+(b-a)*(f-Math.floor(f))}
 const plane=(n,b)=>track[n].z-b*track[n].bank;
 // The ground at a tree or any other place.
 function ground(x,z){
  const p=beside(x,z),b=Math.abs(p.b),side=p.b>0?0:3;
  if(b>=35||p.d>b+3)return height(x,z);
  const r=b<19.5?-1:b<26?0:1,from=r<0?15:rows[r],to=rows[r+1],t=clamp((b-from)/(to-from),0,1);
  return plane(p.n,p.b)+(r<0?0:rowHeight(side+r,p.n))*(1-t)+rowHeight(side+r+1,p.n)*t
 }
 // All the points of the ground. Far from the road they stand further apart.
 const xs=[],ys=[],zs=[],put=(x,y,z)=>{xs.push(x);ys.push(y);zs.push(z)};
 const alongRoad=(n,b,y)=>{const t=track[n];put(t.x+b*t.dx,y,-t.y-b*t.dy)};
 for(const j of [1,-1])for(let n=0;n<N;n+=2)alongRoad(n,15*j,plane(n,15*j)-.006);
 const edge=xs.length;
 for(let r=0;r<6;r++)for(let k=0;k<count;k+=lite&&r%3?2:1){
  const n=k*every,b=rowSide(r),t=track[n],p=beside(t.x+b*t.dx,-t.y-b*t.dy);
  if(p.d>Math.abs(b)-1.5)alongRoad(n,b,plane(n,b)+row[r*count+k])
 }
 const spread=lite?1.45:1,sizes=[[42,110,14],[110,260,25],[260,700,42],[700,1e9,70]].map(([a,b,s])=>[a,b,s*spread]);
 for(const [a,b,s] of sizes)for(let j=0,flip=false;j*s<(deep-1)*step;j++,flip=!flip)for(let c=0;c*s<(wide-1)*step;c++){
  const i=flip?Math.ceil((wide-1)*step/s)-1-c:c,x=x0+(i+.2+.6*rand())*s,z=z0+(j+.2+.6*rand())*s;
  if(x>x0+(wide-2)*step||z>z0+(deep-2)*step)continue;
  // Quick first: how far the road is from the next crossing of the net.
  const q=roughly(x,z);if(q<a-12||q>=b+12)continue;
  const d=q<b-12&&q>a+12?q:beside(x,z).d;if(d>=a&&d<b)put(x,height(x,z),z)
 }
 const total=xs.length,pos=new Float32Array(total*3);for(let i=0;i<total;i++){pos[i*3]=xs[i];pos[i*3+1]=ys[i];pos[i*3+2]=zs[i]}
 const all=joinPoints(xs,zs),index=[];
 for(let i=0;i<all.length;i+=3){
  const a=all[i],b=all[i+1],c=all[i+2];
  // No ground on the road itself.
  if(a<edge&&b<edge&&c<edge&&Math.abs(beside((xs[a]+xs[b]+xs[c])/3,(zs[a]+zs[b]+zs[c])/3).b)<14.99)continue;
  index.push(a,b,c)
 }
 // The trees: as many on each square as the map says, not too close to each other, and none where the road and the stands are.
 const list=[],free=data.numbers('free',true),room=new Uint8Array(N/4);for(let i=0;i<room.length;i++)room[i]=free();
 const amount=data.numbers('trees',true),amounts=new Uint8Array(across*along);for(let i=0;i<amounts.length;i++)amounts[i]=amount();
 seed=329;
 const groves=[]; // The trees of a square of 64 m stand together in the list: [middle, middle, from, to].
 for(let I=0;I<across;I+=2)for(let J=0;J<along;J+=2){
  const first=list.length/4;
  for(const [i,j] of [[I,J],[I+1,J],[I+1,J+1],[I,J+1]]){
   if(i>=across||j>=along)continue;const from=list.length;
   for(let m=amounts[j*across+i];m;m--){
    let best=0,X=0,Z=0,away=0;
    for(let turn=0;turn<4&&best<30;turn++){
     const x=x0+(i+rand())*square,z=z0+(j+rand())*square,q=roughly(x,z);
     if(lite&&!turn&&q>70&&rand()>(q<250?.6:.3))break; // Light: fewer trees far away.
     if(q<75){const p=beside(x,z);if(p.d<19||p.d<60&&Math.abs(p.b)<room[(p.n>>3)*2+(p.b>0?1:0)])continue}
     let d=1e4;for(let o=from;o<list.length;o+=4){const a=list[o]-x,b=list[o+2]-z,c=a*a+b*b;if(c<d)d=c}
     if(d>best){best=d;X=x;Z=z;away=q}
    }
    const tall=rand()<.3?3+6.5*rand():8.6+9*rand()+4.5*rand(); // Young ones and old ones.
    if(best<5)continue;
    // Far away the triangles are bigger, so there a tree stands a little deeper.
    list.push(X,(away<50?ground(X,Z):height(X,Z))-clamp((away-40)*.004,0,.5),Z,tall)
   }
  }
  if(list.length/4>first)groves.push({x:x0+(I+1)*square,z:z0+(J+1)*square,from:first,to:list.length/4})
 }
 return {pos,index:Uint32Array.from(index),trees:Float32Array.from(list),groves}
}
// Joins points to triangles that are as even as possible (Delaunay): one point after the other goes into the triangle it lies in,
// and a side between two triangles is turned while the circle through one of them holds the last corner of the other.
function joinPoints(xs,zs){
 const n=xs.length,X=new Float64Array(n+3),Z=new Float64Array(n+3);
 // Points in one straight line or on one circle have no clear answer, so for this each is moved by a hair.
 let s=17;const hair=()=>((s=s*16807%2147483647)/2147483647-.5)*.012;
 for(let i=0;i<n;i++){X[i]=xs[i]+hair();Z[i]=zs[i]+hair()}
 X[n]=-6e4;Z[n]=-6e4;X[n+1]=7e4;Z[n+1]=-6e4;X[n+2]=0;Z[n+2]=9e4;
 const tri=new Int32Array(n*6+9),next=new Int32Array(n*6+9).fill(-1),stack=[]; // next: the same side, seen from the triangle behind it.
 const turn=(a,x,z,b)=>(X[b]-X[a])*(z-Z[a])-(Z[b]-Z[a])*(x-X[a]);
 let count=1;tri.set([n,n+1,n+2]);
 const link=(a,b)=>{next[a]=b;if(b>=0)next[b]=a};
 // The points one square after the other, so that the next one is never far.
 const order=Array.from({length:n},(_,i)=>i),key=new Float64Array(n);
 for(let i=0;i<n;i++){const a=Math.floor((X[i]+4096)/48),b=Math.floor((Z[i]+4096)/48);key[i]=a*1024+(a%2?1023-b:b)}
 order.sort((a,b)=>key[a]-key[b]||a-b);
 let t=0;
 for(const p of order){
  const x=X[p],z=Z[p];
  for(let k=0;k<3;){const a=t*3+k;if(turn(tri[a],x,z,tri[t*3+(k+1)%3])<0){t=next[a]/3|0;k=0}else k++}
  const a=t*3,A=tri[a],B=tri[a+1],C=tri[a+2],nb=next[a+1],nc=next[a+2],u=count*3,v=u+3;count+=2;
  // A B p, B C p, C A p
  tri[a+2]=p;tri[u]=B;tri[u+1]=C;tri[u+2]=p;tri[v]=C;tri[v+1]=A;tri[v+2]=p;
  link(u,nb);link(v,nc);link(a+1,u+2);link(u+1,v+2);link(v+1,a+2);
  stack.push(a,u,v);
  while(stack.length){
   const e=stack.pop(),f=next[e];if(f<0)continue;
   const e0=e-e%3,f0=f-f%3,e1=e0+(e+1)%3,e2=e0+(e+2)%3,f1=f0+(f+1)%3,f2=f0+(f+2)%3; // e: a->b, then b->p, p->a. f: b->a, then a->q, q->b.
   const i=tri[e],j=tri[e1],q=tri[f2],ax=X[i]-X[q],az=Z[i]-Z[q],bx=X[j]-X[q],bz=Z[j]-Z[q],cx=x-X[q],cz=z-Z[q];
   if((ax*ax+az*az)*(bx*cz-cx*bz)-(bx*bx+bz*bz)*(ax*cz-cx*az)+(cx*cx+cz*cz)*(ax*bz-bx*az)<=0)continue;
   // Turn the side: a q p and q b p instead of a b p and b a q.
   const bp=next[e1],aq=next[f1];
   tri[e1]=q;tri[f1]=p;link(e,aq);link(f,bp);link(e1,f1);
   // Now e0: a->q, q->p, p->a and f0: b->p, p->q, q->b.
   stack.push(e,f2)
  }
  t=a/3
 }
 const out=[];for(let i=0;i<count*3;i+=3)if(tri[i]<n&&tri[i+1]<n&&tri[i+2]<n)out.push(tri[i],tri[i+2],tri[i+1]);
 return out
}
if(typeof module!=='undefined')module.exports={landMap,landGrain,roadNet,makeLand,joinPoints};
