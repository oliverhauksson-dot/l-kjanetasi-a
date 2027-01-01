// The vehicles: ten kinds, three levels each, shaped by smooth surfaces, painted by one set of drawings, drawn as instances.
import {T,U,R,mat,begin,scene,cam,hash,touch,clamp,weak,nap} from './core.js?2'
import {shadowMat} from './shade.js?2'
// ---------- small tools
const lerp=(a,b,t)=>a+(b-a)*t,PI=Math.PI
// a curve through points that never overshoots (monotone cubic); p = [[x,y],...] in rising x
function curve(p){const n=p.length,X=p.map(a=>a[0]),Y=p.map(a=>a[1]),D=[],M=[];if(n<2)return()=>Y[0];for(let i=0;i<n-1;i++)D[i]=(Y[i+1]-Y[i])/(X[i+1]-X[i]);M[0]=D[0];M[n-1]=D[n-2];for(let i=1;i<n-1;i++)M[i]=D[i-1]*D[i]<=0?0:2/(1/D[i-1]+1/D[i])
  return x=>{if(x<=X[0])return Y[0]+(x-X[0])*0;if(x>=X[n-1])return Y[n-1];let i=0;while(x>X[i+1])i++;const h=X[i+1]-X[i],t=(x-X[i])/h,t2=t*t,t3=t2*t;return Y[i]*(2*t3-3*t2+1)+M[i]*h*(t3-2*t2+t)+Y[i+1]*(3*t2-2*t3)+M[i+1]*h*(t3-t2)}}
// a soft line through 2D points by index; the first and last point lie on the middle of the car, so it is mirrored there
function spline(P){const n=P.length,g=i=>i<0?[-P[-i][0],P[-i][1]]:i>=n?[-P[2*n-2-i][0],P[2*n-2-i][1]]:P[i];return u=>{let i=Math.min(n-2,Math.max(0,Math.floor(u)));const t=u-i,a=g(i-1),b=g(i),c=g(i+1),d=g(i+2);
  const k=(p,q)=>Math.max(1e-4,Math.sqrt(Math.hypot(p[0]-q[0],p[1]-q[1]))),t1=k(a,b),t2=t1+k(b,c),t3=t2+k(c,d),T_=t1+(t2-t1)*t,o=[0,0];for(let j=0;j<2;j++){const A1=(a[j]*(t1-T_)+b[j]*T_)/t1,A2=(b[j]*(t2-T_)+c[j]*(T_-t1))/(t2-t1),A3=(c[j]*(t3-T_)+d[j]*(T_-t2))/(t3-t2),B1=(A1*(t2-T_)+A2*T_)/t2,B2=(A2*(t3-T_)+A3*(T_-t1))/(t3-t1);o[j]=(B1*(t2-T_)+B2*(T_-t1))/(t2-t1)}return o}}
const norm=v=>{const l=Math.hypot(v[0],v[1],v[2])||1;return[v[0]/l,v[1]/l,v[2]/l]},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]

// ---------- the shape of a body: a tub (rings that run round the car), a deck (bonnet, ledge, boot lid), a glass house and a roof
// all lengths in metres, z from the rear axle forward, x half the width, y up
function shape(S){
  const F=S.front,Re=S.zr??-S.rear,B=S.base,w=S.wid/2
  const pl=[...S.fc.map(([x,b])=>[x*w,F-b]),...(S.side||[[1,F*.5+Re*.5]]).map(([x,z])=>[x*w,z]),...S.rc.map(([x,b])=>[x*w,Re+b]).reverse()],sp=spline(pl),M=900,PX=new Float64Array(M+1),PZ=new Float64Array(M+1)
  for(let i=0;i<=M;i++){const p=sp(i/M*(pl.length-1));PX[i]=p[0];PZ[i]=p[1]}
  // even steps along the line
  const L=[0];for(let i=1;i<=M;i++)L[i]=L[i-1]+Math.hypot(PX[i]-PX[i-1],PZ[i]-PZ[i-1]);const QX=new Float64Array(M+1),QZ=new Float64Array(M+1);for(let i=0,j=0;i<=M;i++){const l=L[M]*i/M;while(j<M-1&&L[j+1]<l)j++;const t=clamp((l-L[j])/(L[j+1]-L[j]||1),0,1);QX[i]=lerp(PX[j],PX[j+1],t);QZ[i]=lerp(PZ[j],PZ[j+1],t)}
  const at=(A,s)=>{s=clamp(s,0,1)*M;const i=Math.min(M-1,s|0);return lerp(A[i],A[i+1],s-i)}
  const pn=s=>{const e=.004,ax=s<e?-at(QX,e-s):at(QX,s-e),az=s<e?at(QZ,e-s):at(QZ,s-e),bx=s>1-e?-at(QX,2-e-s):at(QX,s+e),bz=s>1-e?at(QZ,2-e-s):at(QZ,s+e),dx=bx-ax,dz=bz-az,l=Math.hypot(dx,dz)||1;return[-dz/l,dx/l]}
  const sz=z=>{let a=0,b=M;while(b-a>1){const m=a+b>>1;if(QZ[m]>z)a=m;else b=m}return(a+clamp((QZ[a]-z)/(QZ[a]-QZ[b]||1),0,1))/M}
  const sx=(x,rear)=>{let a=rear?M:0,b=M/2|0;while(Math.abs(b-a)>1){const m=a+b>>1;if(QX[m]<x)a=m;else b=m}return(a+(b-a)*clamp((x-QX[a])/(QX[b]-QX[a]||1),0,1))/M}
  const ds=curve(S.ds),df=curve(S.df),dr=curve(S.dr),sh=curve(S.sh.slice().reverse()),cen=curve(S.cen.slice().reverse()),und=curve(S.und.slice().reverse()),AR=S.rad+(S.gap??.055)
  const flare=(z,y)=>{let o=0;for(const c of[0,B]){const d=Math.hypot(z-c,Math.max(y,S.rad)-S.rad)-AR;o+=(S.flare??.014)*Math.exp(-((Math.max(d,-.02)/.075)**2))}return o}
  const arch=z=>{let o=0;for(const c of[0,B]){const d=Math.abs(z-c);if(d<AR-.002)o=Math.max(o,S.rad+Math.sqrt(AR*AR-d*d))}return S.noArch?0:o}
  const wt3=n=>{const a=n[0]*n[0],b=n[1]*n[1];return[a,n[1]>0?b:0,n[1]>0?0:b]}
  const rho=s=>{const k=wt3(pn(s));return k[0]*S.rs+k[1]*S.rf+k[2]*S.rr}
  const top=s=>sh(at(QZ,s)),yT=s=>top(s)-rho(s),bot=s=>Math.max(und(at(QZ,s)),arch(at(QZ,s)))
  const off=(s,y)=>{const n=pn(s),k=wt3(n);return[n,k[0]*(ds(y)+flare(at(QZ,s),y))+k[1]*df(y)+k[2]*dr(y)]}
  // the front of a cab leans back further than its corners are round, so there the plan is narrowed and sheared instead of pushed in along its normal
  const mv=(s,y,e)=>{const x=at(QX,s),z=at(QZ,s);if(!S.cab){const[n,d]=off(s,y);return[x+n[0]*(d-e),z+n[1]*(d-e)]}const t=clamp((z-F+1)/.9,0,1);return[x*(1+(ds(y)+flare(z,y)-e)/w),z+(df(y)-e)*t*t*(3-2*t)]}
  const tub=(s,y)=>{const q=mv(s,y,0);return[q[0],y,q[1]]}
  const fil=(s,a)=>{const y=yT(s),r=rho(s),q=mv(s,y,r*(1-Math.cos(a)));return[q[0],y+r*Math.sin(a),q[1]]}
  // half the width of the deck at a given z
  const EX=[],EZ=[];for(let i=0;i<=300;i++){const p=fil(i/300,PI/2);EX.push(Math.max(0,p[0]));EZ.push(p[2])}
  const wd=z=>{if(z>=EZ[0])return .001;if(z<=EZ[300])return .001;let a=0,b=300;while(b-a>1){const m=a+b>>1;if(EZ[m]>z)a=m;else b=m}return Math.max(.001,lerp(EX[a],EX[b],clamp((EZ[a]-z)/(EZ[a]-EZ[b]||1),0,1)))}
  const H=(x,z)=>{const q=Math.min(1,Math.abs(x)/wd(z)),a=sh(z),c=cen(z);let y=a+(c-a)*(1-Math.pow(q,S.cp??3));if(S.bulge&&z>S.cowl-.1){const b=S.bulge;y+=b[1]*Math.exp(-(((Math.abs(x)-b[0]*wd(z)/w*1.05)/b[2])**2))*clamp((F-.12-z)/.5,0,1)*clamp((z-S.cowl+.1)/.4,0,1)}return y}
  const o={S,F,Re,B,w,AR,at,QX,QZ,pn,sz,sx,sh,cen,und,arch,top,yT,bot,tub,fil,H,wd,rho}
  if(S.gb){const gB=spline(S.gb),gT=spline(S.gt),n=S.gb.length-1,ry=curve(S.ry.slice().reverse()),rc=curve(S.rc_.slice().reverse()),RX=[],RZ=[];for(let i=0;i<=300;i++){const p=gT(i/300*n);RX.push(Math.max(0,p[0]));RZ.push(p[1])}
    const wr=z=>{if(z>=RZ[0]||z<=RZ[300])return .001;let a=0,b=300;while(b-a>1){const m=a+b>>1;if(RZ[m]>z)a=m;else b=m}return Math.max(.001,lerp(RX[a],RX[b],clamp((RZ[a]-z)/(RZ[a]-RZ[b]||1),0,1)))}
    const yb=S.yb?curve(S.yb.slice().reverse()):null
    o.n=n;o.green=(g,v)=>{const a=gB(g),b=gT(g),e=.05,p=gB(Math.max(0,g-e)),q=gB(Math.min(n,g+e)),dx=q[0]-p[0],dz=q[1]-p[1],l=Math.hypot(dx,dz)||1,k=(S.gbul??.022)*4*v*(1-v);return[lerp(a[0],b[0],v)-dz/l*k,lerp(yb?yb(a[1]):H(a[0],a[1]),ry(b[1]),v),lerp(a[1],b[1],v)+dx/l*k]}
    const z0=RZ[300]+(S.sp??.3),z1=RZ[0]-(S.sp??.3);o.roofY=(x,z)=>{const q=Math.min(1,Math.abs(x)/wr(z)),a=ry(z);return a+(rc(z)-a)*(1-Math.pow(q,S.rp??2.4))};o.roof=(g,t)=>{const a=gT(g),z=clamp(a[1],z0,z1),x=lerp(a[0],0,t),zz=lerp(a[1],z,t);return[x,o.roofY(x,zz),zz]}
    const sA=sz(gB(S.gA)[1]),sC=sz(gB(S.gC)[1]);o.sA=sA;o.sC=sC;o.s2g=s=>s<sA?s/sA*S.gA:s<sC?S.gA+(s-sA)/(sC-sA)*(S.gC-S.gA):S.gC+(s-sC)/(1-sC)*(n-S.gC);o.deck=(s,t)=>{const a=fil(s,PI/2),b=o.green(o.s2g(s),0),x=lerp(a[0],b[0],t),z=lerp(a[2],b[2],t);return[x,t<=0?a[1]:t>=1?b[1]:H(x,z),z]}}
  else{const z0=Re+(S.sp??.5),z1=F-(S.sp??.5);o.deck=(s,t)=>{const a=fil(s,PI/2),z=clamp(a[2],z0,z1),x=lerp(a[0],0,t),zz=lerp(a[2],z,t);return[x,t<=0?a[1]:H(x,zz),zz]}}
  return o
}
const nor=(f,a,b,ea,eb,la=0,ha=1e9,lb=0,hb=1e9)=>{const p=f(Math.max(la,a-ea),b),q=f(Math.min(ha,a+ea),b),r=f(a,Math.max(lb,b-eb)),s=f(a,Math.min(hb,b+eb)),n=norm(cross(sub(s,r),sub(q,p)));return n}

// ---------- meshes
class Mesh{
  constructor(ch){this.P=[];this.N=[];this.V=[];this.G=[];this.I=[];this.ch=ch;this.key=new Map()}
  v(p,n,uv,g){const k=[...p,...n,...uv].map(a=>Math.round(a*4096)).join()+g.join();let i=this.key.get(k);if(i==null){i=this.P.length/3;this.key.set(k,i);this.P.push(...p);this.N.push(...n);this.V.push(...uv);this.G.push(...g)}return i}
  // one triangle: corners {p,n}, winding set right by itself, drawing chosen by the way it faces
  tri(a,b,c,o={}){const e=cross(sub(b.p,a.p),sub(c.p,a.p)),A=Math.hypot(...e);if(A<2e-7)return;const m=[a.n[0]+b.n[0]+c.n[0],a.n[1]+b.n[1]+c.n[1],a.n[2]+b.n[2]+c.n[2]];if(dot3(e,m)<0){const t=b;b=c;c=t}
    const g=o.g||[0],uv=o.uv||(p=>this.ch.uv(p,o.c||this.ch.pick(o.flat?[m[0],0,m[2]]:m)));const u=[a,b,c].map(q=>this.v(q.p,q.n,q.uv||uv(q.p),g));this.I.push(...u)}
  quad(a,b,c,d,o){this.tri(a,b,c,o);this.tri(a,c,d,o)}
  // the band between two rows of corners with their own spacing k
  band(A,B,o){let i=0,j=0;while(i<A.length-1||j<B.length-1){const ea=i<A.length-1?A[i+1].k:1e9,eb=j<B.length-1?B[j+1].k:1e9;if(j>=B.length-1||i<A.length-1&&Math.abs(ea-B[j].k)<=Math.abs(eb-A[i].k)){this.both(A[i],A[i+1],B[j],o);i++}else{this.both(A[i],B[j+1],B[j],o);j++}}}
  both(a,b,c,o){this.tri(a,b,c,o);const m=q=>({p:[-q.p[0],q.p[1],q.p[2]],n:[-q.n[0],q.n[1],q.n[2]],uv:q.uv});this.tri(m(a),m(b),m(c),o)}
  bquad(a,b,c,d,o){this.both(a,b,c,o);this.both(a,c,d,o)}
  // a box with sharp edges, centre and size; f picks sides: x X y Y z Z
  box(c,s,o={},f='xXyYzZ',mir=true){const[x,y,z]=c,[a,b,d]=s.map(v=>v/2),q=(n,...p)=>{const C=p.map(e=>({p:[x+e[0]*a,y+e[1]*b,z+e[2]*d],n}));mir?this.bquad(...C,o):this.quad(...C,o)};if(f.includes('X'))q([1,0,0],[1,-1,-1],[1,1,-1],[1,1,1],[1,-1,1]);if(f.includes('x'))q([-1,0,0],[-1,-1,-1],[-1,1,-1],[-1,1,1],[-1,-1,1]);if(f.includes('Y'))q([0,1,0],[-1,1,-1],[1,1,-1],[1,1,1],[-1,1,1]);if(f.includes('y'))q([0,-1,0],[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]);if(f.includes('Z'))q([0,0,1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]);if(f.includes('z'))q([0,0,-1],[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1])}
  // a block with eight free corners, four below and four above, each running (-x-z, +x-z, +x+z, -x+z); no = sides left out
  hull(p,o={},no='',mir=true){const m=[0,1,2].map(j=>p.reduce((a,q)=>a+q[j],0)/8);for(const[k,...i]of['y0123','Y4567','z0154','X1265','Z2376','x3047']){if(no.includes(k))continue;const q=[...i].flatMap(t=>[...t].map(d=>p[+d])),c=[0,1,2].map(j=>(q[0][j]+q[1][j]+q[2][j]+q[3][j])/4);let n=norm(cross(sub(q[2],q[0]),sub(q[3],q[1])));if(dot3(n,sub(c,m))<0)n=n.map(v=>-v);const C=q.map(e=>({p:e,n}));mir?this.bquad(...C,o):this.quad(...C,o)}}
  // a soft lump: rounded box, e = squareness
  lump(c,s,o,nu=8,nv=4,e=.5,mir=true,back=-9){const sg=(v,p)=>Math.sign(v)*Math.pow(Math.abs(v),p),f=(i,j)=>{const a=i/nu*2*PI,b=(j/nv-.5)*PI,p=[sg(Math.cos(b),e)*sg(Math.cos(a),e),sg(Math.sin(b),e),sg(Math.cos(b),e)*sg(Math.sin(a),e)],n=norm([p[0]/s[0],p[1]/s[1],p[2]/s[2]]);return{p:[c[0]+p[0]*s[0]/2,c[1]+p[1]*s[1]/2,c[2]+Math.max(p[2],back)*s[2]/2],n}};for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const q=[f(i,j),f(i+1,j),f(i+1,j+1),f(i,j+1)];mir?this.bquad(...q,o):this.quad(...q,o)}}
  geo(){const g=new T.BufferGeometry(),n=this.P.length/3,N=new Int8Array(n*4);for(let i=0;i<n;i++)for(let j=0;j<3;j++)N[i*4+j]=Math.round(this.N[i*3+j]*127);g.setAttribute('position',new T.BufferAttribute(new Float32Array(this.P),3));g.setAttribute('normal',new T.BufferAttribute(N,4,true));g.setAttribute('aV',new T.BufferAttribute(new Float32Array(this.V),3));g.setAttribute('aG',new T.BufferAttribute(new Float32Array(this.G),1));g.setIndex(this.I);return g}
  get tris(){return this.I.length/3}
}

// ---------- the ten kinds. fc / rc: plan of the front and rear corner [share of the half width, metres back from the end]; ds, df, dr: how far the side, front and rear lie in or out at a height;
// sh: height of the shoulder along the car, cen: height along the middle of bonnet and boot; gb, gt: foot and top of the glass house [x,z]; ry, rc_: roof edge and roof middle
const SEDAN={len:4.88,wid:1.84,hei:1.45,base:2.82,front:3.77,rear:1.11,rad:.335,gap:.05,flare:.016,cp:3.2,rs:.05,rf:.06,rr:.04,cowl:2.36,bulge:[.58,.018,.10],
  fc:[[0,0],[.36,.018],[.63,.065],[.81,.155],[.92,.33],[.972,.66],[.99,1.1]],side:[[1,1.9],[1,.9]],rc:[[0,0],[.38,.02],[.64,.08],[.81,.18],[.91,.36],[.97,.66]],
  und:[[3.77,.19],[3.2,.17],[2.2,.165],[.5,.17],[-.5,.21],[-1.11,.27]],ds:[[.15,-.10],[.20,-.055],[.27,-.018],[.34,-.012],[.46,-.026],[.60,-.014],[.70,.002],[.745,0],[.80,-.012],[.92,-.032],[1.02,-.05]],
  df:[[.17,-.11],[.23,-.035],[.29,-.006],[.40,0],[.50,0],[.54,-.010],[.64,-.026],[.76,-.050]],dr:[[.25,-.12],[.32,-.04],[.42,-.006],[.56,0],[.62,-.022],[.74,-.030],[.90,-.018],[1.0,-.012]],
  sh:[[3.77,.765],[3.6,.80],[3.3,.845],[2.82,.880],[2.3,.905],[1.6,.92],[.8,.935],[0,.965],[-.6,.995],[-1.11,1.005]],cen:[[3.77,.77],[3.6,.825],[3.3,.885],[2.82,.940],[2.36,.975],[2,.98],[0,1.0],[-.55,1.045],[-.95,1.05],[-1.06,1.045],[-1.11,1.02]],
  gA:3,gC:8,gbul:.018,gb:[[0,2.36],[.36,2.32],[.60,2.21],[.735,2.05],[.80,1.80],[.838,1.1],[.835,.45],[.80,-.10],[.735,-.40],[.60,-.52],[.32,-.60],[0,-.62]],gt:[[0,1.46],[.26,1.445],[.44,1.40],[.535,1.31],[.572,1.14],[.60,.80],[.595,.42],[.575,.12],[.535,-.0],[.45,-.06],[.24,-.10],[0,-.11]],
  ry:[[1.46,1.352],[1.2,1.378],[.8,1.398],[.4,1.388],[0,1.350],[-.11,1.335]],rc_:[[1.46,1.356],[1.2,1.410],[.8,1.446],[.4,1.440],[0,1.375],[-.11,1.34]],rows:[.215,.30,.46,.60,.705,.78]}
const SUV={len:4.63,wid:1.86,hei:1.69,base:2.70,front:3.61,rear:1.02,rad:.36,gap:.06,flare:.020,cp:3.4,rs:.055,rf:.07,rr:.05,cowl:2.30,bulge:[.60,.022,.12],
  fc:[[0,0],[.38,.02],[.64,.075],[.82,.18],[.925,.36],[.975,.66],[.995,1.0]],side:[[1,1.8],[1,.8]],rc:[[0,0],[.42,.018],[.68,.07],[.84,.16],[.93,.32],[.98,.60]],
  und:[[3.61,.24],[3.1,.21],[2.1,.20],[.5,.205],[-.5,.25],[-1.02,.32]],ds:[[.18,-.09],[.24,-.045],[.32,-.012],[.40,-.012],[.54,-.030],[.70,-.016],[.82,.002],[.87,0],[.94,-.016],[1.10,-.044]],
  df:[[.22,-.14],[.28,-.06],[.36,-.02],[.48,-.002],[.60,0],[.70,-.008],[.82,-.024],[.98,-.066]],dr:[[.30,-.12],[.38,-.03],[.50,0],[.64,-.004],[.72,-.030],[.88,-.034],[1.02,-.022],[1.1,-.04]],
  sh:[[3.61,.975],[3.45,1.015],[3.1,1.045],[2.70,1.055],[2.2,1.06],[1.5,1.065],[.7,1.07],[0,1.08],[-.6,1.095],[-1.02,1.10]],cen:[[3.61,.98],[3.45,1.035],[3.1,1.09],[2.70,1.125],[2.30,1.14],[2,1.12],[0,1.09],[-.9,1.105],[-1.02,1.10]],
  gA:3,gC:8,gbul:.016,gb:[[0,2.30],[.38,2.265],[.62,2.17],[.745,2.02],[.805,1.80],[.848,1.1],[.850,.40],[.83,-.35],[.775,-.72],[.64,-.835],[.34,-.885],[0,-.90]],gt:[[0,1.58],[.29,1.565],[.48,1.52],[.572,1.43],[.612,1.26],[.642,.85],[.645,.35],[.625,-.15],[.590,-.46],[.49,-.56],[.26,-.60],[0,-.61]],
  ry:[[1.58,1.565],[1.3,1.598],[.8,1.622],[.3,1.618],[-.2,1.595],[-.61,1.560]],rc_:[[1.58,1.57],[1.3,1.635],[.8,1.678],[.3,1.682],[-.2,1.660],[-.61,1.575]],rows:[.26,.36,.54,.70,.83,.90]}
const TAXI={...SUV,len:4.61,front:3.60,rear:1.01,cowl:2.26,ds:[[.18,-.09],[.24,-.045],[.32,-.010],[.42,-.010],[.56,-.024],[.70,-.012],[.80,0],[.86,-.004],[.94,-.016],[1.10,-.040]],
  fc:[[0,0],[.40,.018],[.68,.07],[.855,.17],[.94,.34],[.98,.64],[.995,1.0]],df:[[.22,-.12],[.28,-.05],[.36,-.012],[.48,0],[.62,-.003],[.74,-.012],[.88,-.028],[1.0,-.058]],
  sh:[[3.60,1.0],[3.45,1.035],[3.1,1.06],[2.70,1.07],[2.2,1.075],[1.5,1.075],[.7,1.08],[0,1.085],[-.6,1.095],[-1.01,1.10]],cen:[[3.60,1.005],[3.45,1.055],[3.1,1.105],[2.70,1.14],[2.26,1.155],[2,1.135],[0,1.09],[-.9,1.105],[-1.01,1.10]],
  gb:[[0,2.26],[.40,2.225],[.64,2.14],[.755,2.0],[.812,1.80],[.850,1.1],[.852,.40],[.838,-.35],[.792,-.76],[.66,-.865],[.34,-.905],[0,-.915]],gt:[[0,1.62],[.31,1.605],[.51,1.56],[.602,1.47],[.638,1.28],[.665,.85],[.668,.35],[.655,-.18],[.625,-.56],[.52,-.665],[.27,-.70],[0,-.71]],
  ry:[[1.62,1.585],[1.3,1.618],[.8,1.636],[.3,1.634],[-.2,1.618],[-.71,1.578]],rc_:[[1.62,1.59],[1.3,1.655],[.8,1.688],[.3,1.690],[-.2,1.672],[-.71,1.592]]}
const POLICE={...SUV,len:5.05,wid:2.0,hei:1.78,base:3.02,front:3.95,rear:1.10,rad:.385,cowl:2.55,bulge:[.62,.024,.12],
  fc:[[0,0],[.42,.018],[.70,.07],[.865,.17],[.945,.34],[.985,.66],[1,1.0]],side:[[1,2.0],[1,.9]],und:[[3.95,.25],[3.4,.22],[2.4,.21],[.5,.215],[-.5,.26],[-1.10,.34]],
  ds:[[.18,-.09],[.25,-.045],[.33,-.012],[.42,-.012],[.58,-.030],[.76,-.014],[.87,.002],[.92,0],[1.0,-.016],[1.16,-.044]],df:[[.22,-.13],[.29,-.05],[.38,-.012],[.50,0],[.68,0],[.82,-.010],[.96,-.028],[1.06,-.052]],dr:[[.32,-.12],[.40,-.03],[.52,0],[.66,-.004],[.75,-.030],[.92,-.034],[1.06,-.022],[1.16,-.04]],
  sh:[[3.95,1.05],[3.8,1.085],[3.4,1.11],[3.0,1.12],[2.4,1.125],[1.6,1.128],[.8,1.132],[0,1.138],[-.6,1.147],[-1.10,1.15]],cen:[[3.95,1.055],[3.8,1.105],[3.4,1.155],[3.0,1.19],[2.55,1.205],[2.2,1.18],[0,1.14],[-1,1.155],[-1.10,1.15]],
  gb:[[0,2.55],[.41,2.515],[.67,2.42],[.80,2.26],[.865,2.02],[.915,1.3],[.918,.50],[.895,-.38],[.84,-.79],[.69,-.91],[.36,-.965],[0,-.98]],gt:[[0,1.78],[.31,1.765],[.52,1.72],[.622,1.62],[.665,1.44],[.70,1.0],[.704,.45],[.682,-.12],[.645,-.52],[.53,-.63],[.28,-.67],[0,-.68]],
  ry:[[1.78,1.645],[1.5,1.68],[1.0,1.708],[.4,1.706],[-.2,1.682],[-.68,1.640]],rc_:[[1.78,1.65],[1.5,1.72],[1.0,1.768],[.4,1.772],[-.2,1.748],[-.68,1.655]],rows:[.27,.38,.58,.75,.88,.95]}
const BIG={...SUV,len:5.70,wid:2.06,hei:1.94,base:3.40,front:4.36,rear:1.34,rad:.415,gap:.07,flare:.022,rs:.05,rf:.10,rr:.05,cowl:2.98,cp:4,bulge:[.66,.03,.13],
  fc:[[0,0],[.46,.012],[.74,.05],[.89,.14],[.955,.32],[.985,.66],[1,1.1]],side:[[1,2.4],[1,.9]],rc:[[0,0],[.46,.010],[.74,.045],[.89,.12],[.955,.28],[.99,.60]],
  und:[[4.36,.28],[3.8,.26],[2.6,.25],[.6,.25],[-.6,.30],[-1.34,.40]],ds:[[.22,-.10],[.29,-.05],[.38,-.010],[.50,-.008],[.70,-.022],[.86,-.010],[.98,.002],[1.03,0],[1.10,-.016],[1.26,-.040]],
  df:[[.26,-.12],[.33,-.04],[.42,-.004],[.58,0],[.76,0],[.92,-.008],[1.02,-.022],[1.12,-.05]],dr:[[.38,-.12],[.45,-.03],[.56,0],[.72,-.002],[.79,-.034],[1.0,-.036],[1.18,-.026],[1.27,-.04]],
  sh:[[4.36,1.10],[4.2,1.13],[3.8,1.155],[3.4,1.165],[2.8,1.175],[1.8,1.18],[.8,1.19],[0,1.205],[-.8,1.225],[-1.34,1.23]],cen:[[4.36,1.105],[4.2,1.155],[3.8,1.205],[3.4,1.23],[2.98,1.245],[2.6,1.23],[0,1.22],[-1.2,1.235],[-1.34,1.23]],
  gb:[[0,2.98],[.44,2.95],[.70,2.87],[.825,2.73],[.89,2.48],[.938,1.6],[.945,.60],[.93,-.55],[.885,-1.07],[.74,-1.19],[.38,-1.225],[0,-1.235]],gt:[[0,2.30],[.35,2.29],[.57,2.245],[.672,2.15],[.712,1.95],[.742,1.3],[.75,.55],[.74,-.40],[.712,-.88],[.60,-.99],[.31,-1.02],[0,-1.03]],
  ry:[[2.30,1.795],[2.0,1.832],[1.3,1.862],[.5,1.868],[-.4,1.852],[-1.03,1.805]],rc_:[[2.30,1.80],[2.0,1.87],[1.3,1.920],[.5,1.932],[-.4,1.915],[-1.03,1.825]],rows:[.31,.44,.70,.86,.985,1.06]}
const PICK={...BIG,len:5.90,wid:2.03,hei:1.94,base:3.68,front:4.63,rear:1.27,rad:.41,cowl:3.22,bed:1,rs:.045,rf:.10,rr:.03,
  fc:[[0,0],[.48,.012],[.76,.05],[.90,.14],[.96,.32],[.985,.66],[1,1.1]],side:[[1,2.6],[1,.9]],rc:[[0,0],[.50,.006],[.80,.02],[.93,.07],[.975,.18],[.995,.5]],
  und:[[4.63,.30],[4.0,.30],[2.8,.31],[.6,.33],[-.6,.42],[-1.27,.46]],df:[[.28,-.10],[.36,-.03],[.46,0],[.62,0],[.80,-.006],[.94,-.012],[1.04,-.026],[1.14,-.05]],dr:[[.42,-.10],[.50,-.01],[.60,0],[.68,-.004],[.72,-.05],[1.0,-.052],[1.2,-.046],[1.3,-.05]],
  sh:[[4.63,1.12],[4.45,1.15],[4.0,1.17],[3.6,1.18],[3.0,1.19],[1.4,1.20],[.60,1.21],[.50,1.27],[-.3,1.275],[-1.27,1.285]],cen:[[4.63,1.125],[4.45,1.175],[4.0,1.225],[3.6,1.25],[3.22,1.262],[2.8,1.24],[.5,1.27],[-1.27,1.285]],
  gb:[[0,3.22],[.44,3.19],[.70,3.11],[.82,2.97],[.875,2.75],[.918,2.15],[.922,1.45],[.915,.90],[.875,.63],[.76,.575],[.40,.56],[0,.555]],gt:[[0,2.52],[.35,2.51],[.57,2.47],[.665,2.38],[.702,2.20],[.728,1.80],[.732,1.35],[.722,.98],[.69,.80],[.59,.75],[.31,.735],[0,.73]],
  ry:[[2.52,1.80],[2.3,1.832],[1.9,1.856],[1.3,1.854],[.73,1.815]],rc_:[[2.52,1.805],[2.3,1.875],[1.9,1.922],[1.3,1.922],[.73,1.835]],rows:[.35,.48,.72,.88,1.0,1.07]}
const VAN={...SUV,len:5.98,wid:2.06,hei:2.76,base:3.75,front:4.77,rear:1.21,rad:.355,gap:.06,flush:1,flare:.016,rs:.002,rf:.13,rr:.012,cowl:4.02,cp:3,bulge:[.6,.03,.14],
  fc:[[0,0],[.36,.03],[.62,.11],[.80,.24],[.905,.44],[.965,.76],[.99,1.15]],side:[[1,2.6],[1,.8]],rc:[[0,0],[.52,.004],[.84,.014],[.95,.05],[.985,.12],[1,.45]],
  und:[[4.77,.24],[4.2,.23],[3,.24],[.6,.26],[-.6,.30],[-1.21,.40]],ds:[[.20,-.09],[.27,-.04],[.36,-.008],[.52,-.004],[.62,-.016],[.90,-.012],[1.0,0],[1.10,-.004],[1.30,-.012]],
  df:[[.22,-.10],[.29,-.03],[.38,0],[.52,0],[.64,-.03],[.80,-.07],[.98,-.14],[1.06,-.18]],dr:[[.36,-.10],[.44,-.01],[.52,0],[.60,-.03],[1.2,-.03]],
  sh:[[4.77,1.02],[4.6,1.09],[4.3,1.16],[4.0,1.20],[3.6,1.235],[3.0,1.25],[-1.21,1.25]],cen:[[4.77,1.03],[4.6,1.115],[4.3,1.215],[4.02,1.28],[3.7,1.29],[3,1.26],[-1.21,1.25]],
  gA:3,gC:8,gbul:.012,gb:[[0,4.02],[.44,3.97],[.70,3.86],[.86,3.68],[.975,3.36],[1.019,2.6],[1.025,1.2],[1.025,-.6],[1.012,-1.10],[.90,-1.197],[.45,-1.205],[0,-1.207]],gt:[[0,2.92],[.36,2.895],[.60,2.83],[.715,2.72],[.772,2.50],[.825,1.8],[.838,.8],[.836,-.5],[.818,-.98],[.73,-1.08],[.38,-1.095],[0,-1.10]],
  ry:[[2.92,2.25],[2.5,2.42],[2.0,2.54],[1.2,2.61],[0,2.63],[-1.10,2.60]],rc_:[[2.92,2.26],[2.5,2.50],[2.0,2.64],[1.2,2.73],[0,2.75],[-1.10,2.68]],rp:3.2,rows:[.30,.44,.62,.80,.98,1.10]}
// the cab of the box truck: a tub up to the roof
const TRUCK={len:7.55,wid:2.06,hei:3.42,base:4.20,front:5.32,rear:2.23,rad:.40,gap:.07,flare:.014,rs:.10,rf:.12,rr:.06,cp:3,sp:.95,cab:1,zr:3.26,
  fc:[[0,0],[.46,.022],[.74,.08],[.89,.18],[.96,.34],[.99,.6]],side:[[1,4.4],[1,4.0]],rc:[[0,0],[.6,.004],[.9,.03],[.98,.11],[1,.3]],und:[[5.32,.32],[4.9,.32],[3.3,.42]],
  ds:[[.30,-.05],[.40,-.01],[.60,0],[.90,-.008],[1.10,0],[1.18,-.004],[1.36,-.03],[2.16,-.15],[2.3,-.18]],df:[[.30,-.08],[.38,-.01],[.52,0],[.66,-.004],[.74,-.03],[1.05,-.06],[1.20,-.09],[1.32,-.13],[2.05,-.37],[2.2,-.43]],dr:[[.3,0],[2.3,-.02]],
  sh:[[5.32,2.22],[4.8,2.26],[3.3,2.28]],cen:[[5.32,2.23],[4.8,2.33],[4.2,2.37],[3.3,2.36]],rows:[.40,.56,.70,.92,1.16,1.30,1.75]}
const BUS={len:12.2,wid:2.59,hei:3.12,base:7.10,front:9.72,rear:2.48,rad:.485,gap:.075,flare:.004,rs:.17,rf:.20,rr:.16,cp:3.4,sp:.7,bus:1,
  fc:[[0,0],[.42,.03],[.70,.11],[.88,.24],[.965,.42],[.995,.70]],side:[[1,7.8],[1,-1.4]],rc:[[0,0],[.55,.008],[.85,.045],[.955,.13],[.99,.28]],und:[[9.72,.28],[8.6,.30],[6,.31],[1,.33],[-1.2,.36],[-2.48,.40]],
  ds:[[.28,-.05],[.36,-.012],[.50,0],[.95,0],[1.10,-.004],[2.4,-.030],[2.9,-.05]],df:[[.26,-.09],[.36,-.02],[.50,0],[.80,-.006],[1.02,-.03],[1.12,-.05],[2.3,-.20],[2.7,-.24],[3,-.26]],dr:[[.36,-.05],[.46,0],[.9,0],[1.2,-.02],[2.9,-.10]],
  sh:[[9.72,2.93],[8.6,2.95],[-2.48,2.95]],cen:[[9.72,2.94],[8.8,3.03],[6,3.05],[-1.5,3.05],[-2.48,2.96]],rows:[.38,.60,.95,1.10,1.7,2.35]}
const SPEC=[SEDAN,SUV,BIG,TAXI,SEDAN,POLICE,VAN,TRUCK,BUS,PICK],NAME=['sedan','suv','bigsuv','taxi','taxisedan','police','van','truck','bus','pickup']
// which sheet of drawings a kind uses (the bus has a second one, 4, for its left side)
const LAY=[0,1,2,3,0,5,6,7,8,9]
// sizes with the parts that stand on the roof
const HEI=[1.45,1.69,1.94,1.90,1.66,1.92,2.76,3.42,3.30,1.94]
export const KINDS=SPEC.map((s,i)=>({name:NAME[i],len:s.front+s.rear,wid:i==7?2.36:s.wid,hei:HEI[i],base:s.base,front:s.front,rear:s.rear,rad:s.rad}))

// ---------- the sheets: side, plan (one half), front (half), rear (half), wheel, small things. Pixels at full size
const SW=1024,SH=784,R_={side:[0,0,1024,316],top:[0,320,640,150],front:[0,474,300,306],rear:[304,474,300,306],wheel:[640,320,190,190],ex:[834,320,190,190],ex2:[608,514,416,266]}
class Chart{
  constructor(k,o){this.k=k;this.o=o;this.L=LAY[k];const S=o.S,z0=-S.rear-.04,z1=S.front+.04,h=(k==7?3.46:k==8?3.14:S.hei)+.03,w=(k==7?1.2:S.wid/2)+.02;this.z0=z0;this.z1=z1;this.h=h;this.w=w}
  pick(n){const x=Math.abs(n[0])*1.05,y=n[1]*(this.k==6?.78:.92),z=Math.abs(n[2]);return x>=y&&x>=z?'side':y>z?'top':n[2]>0?'front':'rear'}
  // metres to pixels
  xy(p,c){const r=R_[c],e=4,W=r[2]-2*e,H=r[3]-2*e,x=Math.abs(p[0]),u=(p[2]-this.z0)/(this.z1-this.z0),v=1-p[1]/this.h;if(c=='side')return[r[0]+e+u*W,r[1]+e+v*H];if(c=='top')return[r[0]+e+u*W,r[1]+e+x/this.w*H];return[r[0]+e+x/this.w*W,r[1]+e+v*H]}
  uv(p,c){const q=this.xy(p,c);return[q[0]/SW,q[1]/SH,this.k==8&&c=='side'&&p[0]>0?4:this.L]}
}
const sw=(ch,i)=>{const r=R_.ex;return()=>[(r[0]+12+(i%8)*23.5)/SW,(r[1]+12+(i>>3)*23.5)/SH,ch.L]} // small squares of one stuff: 0 paint, 1 black plastic, 2 chrome, 3 dark, 4 tyre, 5 white lamp, 6 red lamp, 7 amber lamp, 8 grey metal, 9 white paint, 10 glass, 11 blue lamp

function body(o,M,lv){
  const{S,B,AR,sz,sx,F,Re}=o,near=lv==0,far=lv==2,fx=(f,s,a,ea,eb,ref)=>{let n=nor(f,s,a,ea,eb,0,1);if(dot3(n,ref)<0)n=n.map(v=>-v);if(s<1e-6||s>1-1e-6)n=norm([0,n[1],n[2]]);return n}
  // where the plan turns by a given angle
  const ang=d=>{const c=Math.cos(d*PI/180);let a=0,b=1;for(let i=0;i<24;i++){const m=(a+b)/2;if(o.pn(m)[1]>c)a=m;else b=m}return a}
  let s=near?[0,sx(.26*o.w),ang(14),ang(30),ang(48),ang(66),ang(82)]:S.bus?[0,ang(24),ang(60)]:far?[0,ang(40),ang(82)]:[0,ang(32),ang(78)]
  s.push(...(near?[1,sx(.30*o.w,1),ang(165),ang(149),ang(131),ang(113),ang(98)]:S.bus?[1,ang(150),ang(102)]:far?[1,ang(140),ang(98)]:[1,ang(148),ang(101)]))
  const cs=near?[1,.975,.80,.5,.18,-.18,-.5,-.80,-.975,-1]:far?[]:[1,.95,.42,-.42,-.95,-1]; // the ends stand on the sill, the next ones close beside them: an upright edge
  if(!S.noArch)for(const c of S.cab?[B]:[0,B])for(const k of cs)s.push(sz(c+AR*k))
  if(far){if(!S.cab&&S.bus)s.push(sz(B*.5))}else{const a=S.cab?B-AR:AR,b=S.cab?B-AR:B-AR,n=near?S.bus?7:3:S.bus?2:1;if(!S.cab)for(let i=1;i<n;i++)s.push(sz(lerp(a,b,i/n)))}
  if(o.sA){s.push(o.sA,o.sC)}if(S.bed&&near)s.push(sz(.60))
  s.sort((a,b)=>a-b);s=s.filter((v,i)=>i==0||v==1||v-s[i-1]>.0008&&1-v>.002)
  if(S.noArch)s=s.filter(v=>1)
  const g=o.s2g||(v=>v),ys=near?S.rows:far?[S.rows[S.rows.length-2]]:[S.rows[S.rows.length-2]],n=ys.length,as=near?[0,34,64,90]:far?[60]:[15,90]
  const ref=q=>{const p=o.pn(q);return[p[0],.25,p[1]]},rows=[]
  const hf=(f,p)=>{const e=.02,x=Math.abs(p[0]),z=p[2];return norm([x<1e-4?0:-(f(x+e,z)-f(Math.max(0,x-e),z))/(x<e?x+e:2*e),1,-(f(x,z+e)-f(x,z-e))/(2*e)])},dk=(q,t)=>{const a=o.deck(q,t);if(t<.03||t>.97&&o.green){const b=o.deck(q,.5),k=t<.5?.06:.94;return hf(o.H,[lerp(a[0],b[0],.12),0,lerp(a[2],b[2],.12)])}return hf(o.H,a)}
  const pt=(q,y)=>({p:o.tub(q,y),n:fx(o.tub,q,y,.0035,.012,ref(q)),k:g(q),s:q})
  for(let j=0;j<=n;j++)rows.push(s.map(q=>{const lo=far?Math.max(o.und(o.at(o.QZ,q)),.02+S.rad*.55):o.bot(q),hi=o.yT(q);return pt(q,j?clamp(ys[j-1],lo+j*.012,hi-(n+1-j)*.012):lo)}))
  as.forEach((a,i)=>rows.push(s.map(q=>{let nn=fx(o.fil,q,a*PI/180,.0035,.05,[ref(q)[0],.6,ref(q)[2]]);if(S.flush&&q>=o.sA-1e-6){const p=o.pn(q);nn=[p[0],0,p[1]]}else if(a==90){const d=dk(q,.02);nn=norm([nn[0]*.4+d[0],nn[1]*.4+d[1],nn[2]*.4+d[2]])}return{p:o.fil(q,a*PI/180),n:nn,k:g(q),s:q}})))
  for(let j=0;j+1<rows.length;j++)M.band(rows[j],rows[j+1],far?{flat:1}:undefined)
  // the edge of the wheel arches turned in, the dark inside and the belly
  if(!far){const dark={uv:sw(M.ch,3),g:[1]},lip=S.lip??.035,b=rows[0],xi=o.w*.60,up=[0,1,0];
    const inw=(q,x)=>({p:[Math.min(q.p[0],x),q.p[1],q.p[2]],n:[0,0,0],k:q.k,s:q.s}),A=[],C=[],D=[];for(const q of b){const z=q.p[2],c=Math.abs(z)<Math.abs(z-B)?0:B,ar=o.arch(z)>0&&Math.abs(z-c)<AR,nn=ar?norm([0,S.rad-q.p[1],c-z]):[0,-1,0];const e=inw(q,Math.max(xi,q.p[0]-lip)),f=inw(q,xi),h={...f,p:[f.p[0],o.und(z)+.03,z],n:[1,0,0]};e.n=f.n=nn;A.push(e);C.push(f);D.push(h)}
    const q0=b.map(q=>({...q,n:A[b.indexOf(q)].n}));if(near){M.band(q0,A,dark);M.band(A,C,dark);M.band(C,D,dark);for(let i=0;i+1<D.length;i++){const a=D[i],c=D[i+1],m=q=>({p:[-q.p[0],q.p[1],q.p[2]],n:[0,-1,0]}),k=q=>({p:q.p,n:[0,-1,0]});M.quad(k(a),k(c),m(c),m(a),dark)}}
    else{ // seen from 32 m on: only the roofs of the arches, one wall behind the wheels, one belly
      const lo=o.und(B*.5)+.03,hi=S.rad+AR,z0=S.cab?B-AR-.1:Re+.3,z1=F-.35,P=(x,y,z,n)=>({p:[x,y,z],n}),X=[1,0,0],Y=[0,-1,0];for(let i=0;i+1<b.length;i++)for(const c of S.cab?[B]:[0,B])if(Math.abs(b[i].p[2]-c)<=AR+.002&&Math.abs(b[i+1].p[2]-c)<=AR+.002)M.bquad(q0[i],q0[i+1],C[i+1],C[i],dark)
      M.bquad(P(xi,lo,z0,X),P(xi,lo,z1,X),P(xi,hi,z1,X),P(xi,hi,z0,X),dark);M.quad(P(-xi,lo,z0,Y),P(xi,lo,z0,Y),P(xi,lo,z1,Y),P(-xi,lo,z1,Y),dark)}}
  // bonnet, ledges, boot lid
  const last=rows[rows.length-1],dp=(q,t)=>({p:o.deck(q,t),n:dk(q,t),k:g(q),s:q})
  if(o.green){const ts=near?[.33,.70]:far?[]:[.5],nG=o.n,gA=S.gA,gC=S.gC;
    const G=near?[0,.6,1.3,2,2.6,gA,3.4,4.2,5.5,6.8,7.6,gC,8.4,9.2,10.2,nG]:far?S.flush?[0,gA,3.9,6.9,gC,nG]:[0,gA,gC,nG]:S.flush?[0,1.6,gA,3.9,6.9,gC,9.4,nG]:[0,1.6,gA,6.9,gC,9.4,nG]
    const gp=(q,v)=>({p:o.green(q,v),n:fx((a,b)=>o.green(a*nG,b),q/nG,v,.02,.05,[1,.3,q<gA?1:-.3]),k:q})
    const base=G.map(q=>{const p=o.green(q,0);let e=[0,1,0];return{p,n:e,k:q}})
    const part=(r,a,b)=>r.filter(q=>q.s!=null?q.s>=a-1e-6&&q.s<=b+1e-6:q.k>=g(a)-1e-6&&q.k<=g(b)+1e-6),patch=(a,b,ts,op)=>{let r=part(last,a,b);for(const t of ts){const r2=part(last,a,b).filter((q,i,l)=>far||i==0||i==l.length-1||near||i%2==0).map(q=>dp(q.s,t));M.band(r,r2);r=r2}if(far&&!op)op={c:'top'};if(S.flush&&a>0){op={c:b==1?'rear':'side'};const h=(q,s)=>{const p=o.pn(s);return{...q,n:[p[0],0,p[1]]}},sg=q=>q.k<gA?q.k/gA*o.sA:q.k>gC?o.sC+(q.k-gC)/(nG-gC)*(1-o.sC):o.sA+(q.k-gA)/(gC-gA)*(o.sC-o.sA);M.band(part(last,a,b).map(q=>h(q,q.s)),part(base,a,b).map(q=>h(q,clamp(sg(q),0,1))),op);return}M.band(r,part(base,a,b).map(q=>({...q,n:dk(clamp(q.k<gA?q.k/gA*o.sA:q.k>gC?o.sC+(q.k-gC)/(nG-gC)*(1-o.sC):o.sA+(q.k-gA)/(gC-gA)*(o.sC-o.sA),0,1),.97)})),op)}
    patch(0,o.sA,ts);patch(o.sA,o.sC,[]);if(!S.bed||far)patch(o.sC,1,near&&S.cen.length>9?[.5]:[],S.bed?{uv:sw(M.ch,3)}:undefined)
    else{ // the open bed: rim, inside walls, floor
      const rim=part(last,o.sC,1),zw=.50,fl=.90,ins=.075,row=(d,y,n)=>rim.map(q=>{const z=clamp(q.p[2],Re+.10,zw),x=Math.min(Math.max(q.p[0]-ins,0),o.w-.16);return{p:[x,y,z],n:n(q),k:q.k,s:q.s}}),up=()=>[0,1,0],iw=q=>{const p=o.pn(q.s);return[-p[0],.1,-p[1]]},pl={uv:sw(M.ch,1)};M.band(rim,row(0,1.272,up),{uv:sw(M.ch,1)});M.band(row(0,1.272,iw),row(0,fl,iw),pl);const f=row(0,fl,up);for(let i=0;i+1<f.length;i++){const m=q=>({p:[-q.p[0],q.p[1],q.p[2]],n:q.n});M.quad(f[i],f[i+1],m(f[i+1]),m(f[i]),pl)}
      M.box([.44,(1.272+fl)/2,zw+.01],[.88,1.272-fl,.02],pl,'z');M.box([.43,1.258,.535],[.86,.02,.10],pl,'Y')}
    const vs=near?[0,.4,.75,1]:far?[0,1]:[0,1],rf=(q,t)=>({p:o.roof(q,t),n:(()=>{const a=o.roof(q,Math.max(t,.06));return hf(o.roofY,a)})(),k:q})
    let r=null;for(const v of vs){const c=G.map(q=>{const e=gp(q,v);if(v==1){const u=rf(q,.03).n;e.n=norm([e.n[0]+u[0],e.n[1]+u[1],e.n[2]+u[2]])}return e});if(r)for(const[u,w,ch]of[[0,gA,0],[gA,gC,'side'],[gC,nG,1]]){const cut=l=>l.filter(q=>q.k>=u-1e-6&&q.k<=w+1e-6);const mz=o.green((u+w)/2,.5),n=fx((a,b)=>o.green(a*nG,b),(u+w)/2/nG,.5,.02,.05,[0,.3,u?-1:1]);M.band(cut(r),cut(c),{c:ch=='side'?ch:M.ch.pick([0,n[1],n[2]])})}r=c}
    for(const t of near?[.10,.5,1]:far?[1]:[.2,1]){const c=G.map(q=>rf(q,t));M.band(r,c,far?{c:'top'}:undefined);r=c}
  }else{const ts=near?[.08,.4,1]:far?[1]:[.12,1];let r=last;for(const t of ts){const c=last.map(q=>dp(q.s,t));M.band(r,c,far?{c:'top'}:undefined);r=c}}
}
// a wheel: tyre, rim edge, dish. xo: how far out its face stands
function wheel(M,o,z,xo,lv,tw=.23,front=false,rot=true){const r=o.S.rad,n=lv==0?16:lv==1?8:6,rr=R_.wheel,cx=rr[0]+rr[2]/2,cy=rr[1]+rr[3]/2,g=[front?3:2],flat=q=>[(cx+q[0]*rr[2]*.485)/SW,(cy+q[1]*rr[3]*.485)/SH,M.ch.L],ty=sw(M.ch,4)()
  const pr=lv==0?[[xo-tw,0,-1,0,1],[xo-tw+.01,.985,-.2,1,1],[xo-.018,.99,.45,1,1],[xo,.90,1,.25],[xo-.006,.725,.9,-.3],[xo-.036,.655,.8,-.5],[xo-.030,0,1,0]]:lv==1?[[xo-tw,0,-1,0,1],[xo-tw,.98,-.2,1,1],[xo-.012,.985,.6,.8],[xo-.02,0,1,0]]:[[xo,1,1,0]]
  const P=(i,a)=>{const q=pr[i],c=Math.cos(a),s=Math.sin(a),nn=norm([q[2],q[3]*c,q[3]*s]);return{p:[q[0],r+q[1]*r*c,z+q[1]*r*s],n:nn,uv:q[4]?ty:flat([q[1]*s,-q[1]*c])}}
  const fan=i=>{const C=[];for(let j=0;j<n;j++){const c=P(i,j/n*2*PI);c.n=[i?-1:1,0,0];C.push(c)}for(let j=1;j<n-1;j++)M.both(C[0],C[j],C[j+1],{g})};if(lv==2)return fan(0)
  for(let i=0;i<pr.length-1;i++)if(lv==1&&!i)fan(1);else for(let j=0;j<n;j++){const a=j/n*2*PI,b=(j+1)/n*2*PI,k=[P(i,a),P(i,b),P(i+1,b),P(i+1,a)];if(pr[i][4])for(const c of k)c.uv=ty;M.bquad(...k,{g})}}

// ---------- the drawings. Every kind is drawn once from the side, above, the front and the back, in metres, into three canvases: colour; glass, shine, lamp; paint, height
const PNT={c:[204,204,204],p:1},BLK={c:[36,36,38],m:.03},GLO={c:[9,9,10],m:.08},CHR={c:[112,114,118],m:.66,h:.62},GLS={c:[20,22,24],g:1},DRK={c:[7,7,8]},GAP={c:[52,52,52],p:1,h:.26},RED={c:[172,10,8],l:1,m:.06},WHT={c:[232,235,238],l:1,m:.10},AMB={c:[212,98,5],l:1,m:.05},LNS={c:[40,43,47],m:.10},SIL={c:[165,167,170],m:.45}
class Pen{
  constructor(k,o,K){this.k=k;this.o=o;this.ch=new Chart(k,o);this.K=K;this.x=[0,1,2].map(()=>{const c=document.createElement('canvas');c.width=SW*K;c.height=SH*K;const g=c.getContext('2d',{willReadFrequently:true});g.scale(K,K);g.lineCap='round';g.lineJoin='round';return g});for(const c in R_)this.rect(c,PNT)
    const r=R_.ex;[PNT,BLK,CHR,DRK,{c:[27,27,28]},{c:[255,255,255],l:1},{c:[190,12,10],l:1},{c:[255,128,6],l:1},{c:[120,122,124],m:.2},{c:[225,225,222],m:.02},GLS,{c:[20,60,255],l:1},{c:[62,63,64]},{c:[250,235,190],l:1},{c:[25,50,150],m:.25},{c:[160,20,18],m:.25}].forEach((s,i)=>this.raw(r[0]+(i%8)*23.5,r[1]+(i>>3)*23.5,23.5,23.5,s))}
  sty(s){const a=s.a??1,q=(r,g,b)=>`rgba(${r*255|0},${g*255|0},${b*255|0},${a})`;return[`rgba(${s.c.join()},${a})`,q(s.g||0,s.m||0,s.l||0),q(s.p||0,s.h??.5,0)]}
  raw(x,y,w,h,s){const q=this.sty(s);this.x.forEach((g,i)=>{g.fillStyle=q[i];g.fillRect(x,y,w,h)})}
  rect(c,s){this.raw(...R_[c],s)}
  // place on the sheet; q = [across, up] in the drawing: side [z,y], top [x,z], front and rear [x,y]
  m(c,q){const r=R_[c],e=4,W=r[2]-2*e,H=r[3]-2*e,C=this.ch;return c=='side'?[r[0]+e+(q[0]-C.z0)/(C.z1-C.z0)*W,r[1]+e+(1-q[1]/C.h)*H]:c=='top'?[r[0]+e+(q[1]-C.z0)/(C.z1-C.z0)*W,r[1]+e+q[0]/C.w*H]:[r[0]+e+q[0]/C.w*W,r[1]+e+(1-q[1]/C.h)*H]}
  px(c){const a=this.m(c,[0,0]),b=this.m(c,[1,1]);return(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1]))/2}
  path(g,P,r,close){const n=P.length;g.beginPath();if(!close){P.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));return}
    if(!r){P.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();return}
    const h=[(P[n-1][0]+P[0][0])/2,(P[n-1][1]+P[0][1])/2];g.moveTo(...h);for(let i=0;i<n;i++){const a=P[i],b=P[(i+1)%n],p=P[(i+n-1)%n],l=Math.min(Math.hypot(a[0]-b[0],a[1]-b[1]),Math.hypot(a[0]-p[0],a[1]-p[1]))*.5;g.arcTo(a[0],a[1],b[0],b[1],Math.min(r,l))}g.closePath()}
  draw(c,P,s,r=0,w=0,only){const R=R_[c],q=this.sty(s),k=this.px(c);this.x.forEach((g,i)=>{if(only&&!only.includes(i))return;g.save();g.beginPath();g.rect(...R);g.clip();this.path(g,P,r*k,!w||s.close);if(w){g.strokeStyle=q[i];g.lineWidth=Math.max(w*k,.6);g.stroke()}else{g.fillStyle=q[i];g.fill()}g.restore()})}
  // a filled shape or a line (w = width in metres) in one drawing
  f(c,P,s,r=0){this.draw(c,P.map(q=>this.m(c,q)),s,r)}
  l(c,P,s,w=.012){this.draw(c,P.map(q=>this.m(c,q)),s,0,w)}
  soft(P){const o=[];const sp=spline2(P);for(let i=0;i<=(P.length-1)*8;i++)o.push(sp(i/8));return o}
  gap(c,P,w=.011){const Q=this.soft(P);this.l(c,Q.map(q=>[q[0],q[1]-.007]),{...PNT,c:[255,255,255],a:.5},.007);this.l(c,Q,GAP,w)}
  ridge(c,P,ax,a,b,up=.34){const Q=this.soft(P).map(q=>[...q]),n=26,g=this.x[2],k=this.px(c),R=R_[c];g.save();g.beginPath();g.rect(...R);g.clip();g.lineCap='butt';for(let i=0;i<=n;i++){const t=i/n,d=lerp(-a,b,t),h=d<0?lerp(.5,.5+up,(d+a)/a):lerp(.5+up,.5,Math.pow(d/b,.8));g.strokeStyle=`rgb(255,${h*255|0},0)`;g.lineWidth=Math.max((a+b)/n*k*1.25,1);this.path(g,Q.map(q=>this.m(c,ax?[q[0],q[1]+d]:[q[0]+d,q[1]])),0,false);g.stroke()}g.restore()}
  dot(c,q,r,s,w=0){const P=[];for(let i=0;i<48;i++){const a=i/48*2*PI;P.push([q[0]+Math.cos(a)*r,q[1]+Math.sin(a)*(s.ry??r)])}w?this.l(c,[...P,P[0]],s,w):this.f(c,P,s)}
  // a shape on the skin itself, given by corners in the skin's own measures: drawn in every drawing that can see it
  skin(fn,pts,s,r=0,w=0,close=true,cs=['side','front','rear','top']){const P=[],n=pts.length;for(let i=0;i<n-(close&&!w?0:1);i++){const a=pts[i],b=pts[(i+1)%n];for(let j=0;j<10;j++)P.push(fn(lerp(a[0],b[0],j/10),lerp(a[1],b[1],j/10)))}if(!close||w)P.push(fn(...pts[n-1]))
    const g=[0,0,0];const k=[P.reduce((a,p)=>a+p[0],0)/P.length,P.reduce((a,p)=>a+p[1],0)/P.length,P.reduce((a,p)=>a+p[2],0)/P.length]
    for(const c of cs){const Q=P.map(p=>p[0]<2e-3?[-.05,p[1],p[2]]:p).map(p=>this.m(c,c=='side'?[p[2],p[1]]:c=='top'?[p[0],p[2]]:[p[0],p[1]]));if((c=='front')&&k[2]<this.o.B*.5||c=='rear'&&k[2]>this.o.B*.5)continue;let A=0;for(let i=0;i<Q.length;i++){const a=Q[i],b=Q[(i+1)%Q.length];A+=a[0]*b[1]-a[1]*b[0]}if(!w&&Math.abs(A)<12)continue;this.draw(c,Q,s,r,w)}}
}
function spline2(P){const n=P.length;return u=>{let i=Math.min(n-2,Math.max(0,Math.floor(u)));const t=u-i,b=P[i],c=P[i+1],a=P[i-1]||[2*b[0]-c[0],2*b[1]-c[1]],d=P[i+2]||[2*c[0]-b[0],2*c[1]-b[1]];return[0,1].map(j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t*t*t))}}

// wheels as seen from outside: n spokes, kind of rim
function rim(p,D){const r=R_.wheel,cx=r[0]+r[2]/2,cy=r[1]+r[3]/2,R0=r[2]*.485,g=p.x,fill=(P,s)=>{const q=p.sty(s);g.forEach((c,i)=>{c.fillStyle=q[i];p.path(c,P.map(a=>[cx+a[0]*R0,cy+a[1]*R0]),0,true);c.fill()})},ring=(a,s,b=0)=>{const q=p.sty(s);g.forEach((c,i)=>{c.fillStyle=q[i];c.beginPath();c.arc(cx,cy,a*R0,0,7);if(b)c.arc(cx,cy,b*R0,0,7,true);c.fill()})}
  p.raw(...r,{c:[24,24,25]});ring(1,{c:[30,30,31]});ring(.93,{c:[40,40,41]},.915);ring(.86,{c:[23,23,24]},.84);const t=D.rim??.72;ring(t+.012,{c:[14,14,14]});const M=D.dark?{c:[46,47,49],m:.35}:D.steel?{c:[128,128,127],m:.10}:{c:[138,140,144],m:.30},L=D.dark?{c:[90,92,95],m:.4}:{c:[176,178,182],m:.40};ring(t,L);ring(t-.028,{c:[9,9,10]});ring(t-.10,{c:[46,44,42],m:.05},.22);ring(t-.2,{c:[34,33,32],m:.05},.3)
  const n=D.spokes??5,arm=(a,w0,w1,r0,r1,s)=>{const c=Math.cos(a),d=Math.sin(a);fill([[c*r0-d*w0,d*r0+c*w0],[c*r1-d*w1,d*r1+c*w1],[c*r1+d*w1,d*r1-c*w1],[c*r0+d*w0,d*r0-c*w0]],s)}
  if(D.steel){ring(t-.06,{...M});ring(.38,{c:[118,118,116],m:.15});ring(.34,M);for(let i=0;i<(D.holes??8);i++){const a=i/(D.holes??8)*2*PI;const h=[];for(let j=0;j<12;j++){const b=j/12*2*PI;h.push([Math.cos(a)*.49+Math.cos(b)*.055,Math.sin(a)*.49+Math.sin(b)*.055])}fill(h,{c:[10,10,10]})}for(let i=0;i<8;i++){const a=(i+.5)/8*2*PI,h=[];for(let j=0;j<8;j++){const b=j/8*2*PI;h.push([Math.cos(a)*.25+Math.cos(b)*.028,Math.sin(a)*.25+Math.sin(b)*.028])}fill(h,{c:[80,80,80],m:.3})}}
  else for(let i=0;i<n;i++){const a=(i/n)*2*PI-PI/2,k=n<8?1:.62;if(D.twin){for(const e of[-.17,.17])arm(a+e*5/n,.052,.034,.10,t-.015,M)}else{arm(a,.105*k,.085*k,.08,t-.012,M);arm(a,.030*k,.022*k,.1,t-.02,L)}}
  ring(.175,M);ring(.10,{c:[60,61,63],m:.4});ring(.085,{c:[28,28,29],m:.2})
  // the same wheel turning fast, 200 pixels lower: every ring in its mean colour
  g.forEach(c=>{const K=p.K,n=r[2]*K,d=c.getImageData(r[0]*K,r[1]*K,n,n),e=c.createImageData(n,n),m=n>>1,S=new Float64Array((n+2)*4),C=new Float64Array(n+2);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const q=Math.hypot(x-m+.5,y-m+.5)|0,i=(y*n+x)*4;C[q]++;for(let j=0;j<3;j++)S[q*4+j]+=d.data[i+j]**2}
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){const h=Math.max(0,Math.hypot(x-m+.5,y-m+.5)-.5),a=h|0,t=h-a,i=(y*n+x)*4;for(let j=0;j<3;j++)e.data[i+j]=lerp(Math.sqrt(S[a*4+j]/(C[a]||1)),Math.sqrt(S[a*4+4+j]/(C[a+1]||1)),t);e.data[i+3]=255}c.putImageData(e,r[0]*K,(r[1]+200)*K)})
}
// the drawing of a car: D says where its doors, lamps and grilles are
function car(p,o,D){
  const{S}=o,B=S.base,F=S.front,Re=o.Re,X=(x,r)=>o.sx(x,r),Z=z=>o.sz(z),tb=(s,y)=>o.tub(s,y),gr=(g,v)=>o.green(g,v),nG=o.n,gA=S.gA,gC=S.gC,PL={c:[43,43,45],m:.02}
  rim(p,D)
  for(const[c,P,ax,a,b,u]of D.ridges||[])p.ridge(c,P,ax,a,b,u)
  // belly edge and plastic cladding
  if(D.clad){const y=D.clad;p.f('side',[[Re-.1,0],[F+.1,0],[F+.1,y+.02],[B,y],[0,y],[Re-.1,y+.05]],PL,0);for(const z of[0,B])p.dot('side',[z,S.rad],o.AR+.075,PL);p.l('side',[[AR(o)+.07,y],[B-AR(o)-.07,y]],{...PNT,c:[60,60,60],h:.3},.012);for(const c of['front','rear'])p.f(c,[[-.1,0],[2,0],[2,D.clad+(c=='rear'?.05:.0)],[-.1,D.clad+(c=='rear'?.05:0)]],PL)}
  else{p.l('side',[[o.AR,S.rows[0]-.01],[B-o.AR,S.rows[0]-.01]],{...PNT,c:[110,110,110],h:.35},.014);p.f('side',[[Re-.1,0],[F+.1,0],[F+.1,S.rows[0]-.045],[Re-.1,S.rows[0]-.045]],BLK)}
  for(const z of[0,B])p.dot('side',[z,S.rad],o.AR+.008,DRK)
  // doors
  for(const d of D.doors)p.gap('side',d,D.gw??.010);if(D.sill)p.gap('side',D.sill,.009)
  if(D.clad)for(const z of[0,B]){p.dot('side',[z,S.rad],o.AR+.075,PL);p.dot('side',[z,S.rad],o.AR+.008,DRK)}
  // bumper seams
  for(const d of D.seams||[])p.gap('side',d,.007)
  // the glass of the sides: one dark graphic, panes let in, posts on top
  if(D.dlo){const[a,b,c,d]=D.dlo,q=(i,j)=>[[a+i,.03+j],[lerp(a,b,.3)+i*.3,.03+j],[b-i,.03+j],[c-i,D.dv??.955-j],[lerp(c,d,.5),(D.dv??.955)-j],[d+i,.955-j]];p.skin(gr,q(-.05,-.02),D.trim||GLO,0,0,true,['side']);p.skin(gr,q(.0,.0),GLO,0,0,true,['side']);p.skin(gr,q(.06,.045),GLS,0,0,true,['side']);for(const[z0,z1,w,st]of D.posts){const yz=(z,v)=>{let i=gA,j=gC+.5;for(let n=0;n<20;n++){const m=(i+j)/2;if(gr(m,v)[2]>z)i=m;else j=m}return gr(i,v)[1]},y0=yz(z0,.035),y1=yz(z1,.94);p.f('side',[[z0-w/2,y0],[z0+w/2,y0],[z1+w/2,y1],[z1-w/2,y1]],st||GLO)}}
  // windscreen and back window
  const a=gA-.28;p.skin(gr,[[0,.0],[a,.0],[a+.02,.5],[a,.985],[0,.985]],GLO,0,0,true,['top','front']);p.skin(gr,[[0,.05],[a-.12,.05],[a-.09,.5],[a-.14,.93],[0,.93]],GLS,0,0,true,['top','front']);p.skin(gr,[[0,.93],[.4,.93],[.3,.86],[0,.84]],GLO,0,0,true,['top','front'])
  p.skin(gr,[[.08,.03],[.9,.055],[1.75,.12]],BLK,0,.020,false,['top','front']);p.skin(gr,[[.55,.02],[1.0,.04]],BLK,0,.035,false,['top','front'])
  if(!D.noRear){const c=D.rg??gC+.42,e=D.rgv??[.05,.93];p.skin(gr,[[nG,e[0]-.05],[c,e[0]-.05],[c-.02,.5],[c+.05,e[1]+.04],[nG,e[1]+.04]],GLO,0,0,true,['top','rear']);p.skin(gr,[[nG,e[0]+.01],[c+.13,e[0]+.01],[c+.1,.5],[c+.17,e[1]-.03],[nG,e[1]-.03]],GLS,0,0,true,['top','rear']);p.skin(gr,[[nG,e[1]-.01],[nG-.45,e[1]-.01]],{...RED,c:[170,14,12]},0,.018,false,['top','rear']);if(D.rw)p.skin(gr,[[nG-.02,.05],[nG-.9,.16]],BLK,0,.022,false,['top','rear'])}
  // the black strip at the foot of the windscreen, bonnet edges
  {const P=[];for(let i=0;i<=10;i++){const q=o.green(i/10*(gA-.1),0);P.push([q[0],q[2]-.016])}const Q=P.map(q=>[q[0],q[1]+D.cowl+.028]).reverse();p.f('top',[[-.05,P[0][1]],...P,...Q,[-.05,Q[Q.length-1][1]]],BLK);p.gap('top',[[-.02,Q[Q.length-1][1]],...Q.slice().reverse().filter((q,i)=>i%2==0)],.008)}
  if(D.hood)p.gap('top',D.hood,.009)
  for(const d of D.top||[])p.gap('top',d,.008)
  // roof: two pressed lines
  p.l('top',[[.40*S.wid/1.84,S.gt[0][1]-.22],[.42*S.wid/1.84,(S.gt[0][1]+S.gt[nG][1])/2],[.40*S.wid/1.84,S.gt[nG][1]+.15]],{...PNT,c:[150,150,150],h:.36},.014)
  // front
  for(const[P,s,r]of D.front||[])p.f('front',P,s,r??.02)
  for(const[P,s,w]of D.frontL||[])p.l('front',P,s,w)
  const lamp=(L,rear)=>{const pts=L.map(([m,v,y])=>[m=='x'?X(v,rear):Z(v),y]);return pts}
  if(D.head){p.skin(tb,lamp(D.head),GLO);p.skin(tb,lamp(D.head2||D.head),LNS);for(const[x,y,r]of D.beam)for(const[k,st]of[[1.75,{c:[62,66,71],m:.22,h:.46}],[1.42,{c:[98,102,108],m:.42,h:.40}],[1.12,{c:[30,32,35],m:.15}],[.92,{c:[118,126,138],l:1,m:.38,h:.7}],[.62,{c:[150,158,170],l:1,m:.30,h:.75}]])p.dot('front',[x,y],r*k,st);for(const[x,y,r]of D.beam)p.dot('front',[x+r*.3,y+r*.38],r*.2,{c:[240,244,250],l:1});if(D.drl)p.skin(tb,lamp(D.drl),WHT,0,D.drlw??.014,false);if(D.vent)p.skin(tb,lamp(D.vent),BLK);if(D.turn)p.skin(tb,lamp(D.turn),AMB,0,.022,false)}
  if(D.tail){p.skin(tb,lamp(D.tail,1),{c:[92,10,9],m:.12,l:.0});for(const t of D.tails)p.skin(tb,lamp(t,1),RED);if(D.tturn)p.skin(tb,lamp(D.tturn,1),AMB);if(D.rev)p.skin(tb,lamp(D.rev,1),{c:[205,205,208],m:.3})}
  for(const[P,s,r]of D.rear||[])p.f('rear',P,s,r??.02)
  for(const[P,s,w]of D.rearL||[])w?p.l('rear',P,s,w):p.gap('rear',P)
  for(const[P,s,r]of D.side||[])p.f('side',P,s,r??.02)
  for(const[P,s,w]of D.sideL||[])p.l('side',P,s,w)
  for(const[z0,y]of D.han||[]){p.f('side',[[z0+.02,y-.035],[z0+.17,y-.035],[z0+.17,y+.02],[z0+.02,y+.02]],{...PNT,c:[128,128,128],h:.30},.03);p.f('side',[[z0,y-.004],[z0+.19,y-.004],[z0+.19,y+.026],[z0,y+.026]],D.hans||{...PNT,h:.85,c:[214,214,214]},.012);p.l('side',[[z0+.01,y-.012],[z0+.18,y-.012]],{...PNT,c:[70,70,70],h:.4},.008)}
  if(D.fuel)p.l('side',[[D.fuel[0]-.07,D.fuel[1]-.07],[D.fuel[0]+.07,D.fuel[1]-.07],[D.fuel[0]+.07,D.fuel[1]+.07],[D.fuel[0]-.07,D.fuel[1]+.07],[D.fuel[0]-.07,D.fuel[1]-.07]],{...GAP,c:[140,140,140],h:.36},.006)
  if(D.fp)p.f('front',[[-.2,D.fp-.088],[.166,D.fp-.088],[.166,D.fp+.088],[-.2,D.fp+.088]],{c:[24,24,24],m:.02},.01)
  if(D.rp)p.f('rear',[[-.2,D.rp-.10],[.20,D.rp-.10],[.20,D.rp+.10],[-.2,D.rp+.10]],{c:[34,34,35],m:.02,h:.35},.02)
}
const AR=o=>o.AR,bars=(P,n,s,w)=>{const o=[];for(let i=0;i<n;i++){const y=lerp(P[2],P[3],(i+.5)/n);o.push([[[-.1,y],[lerp(P[0],P[1],(i+.5)/n),y]],s,w])}return o}
const MESHG={c:[30,30,31],m:.05,h:.6}
const DRAW=[]
DRAW[0]=(p,o)=>car(p,o,{vent:[['x',.835,.30],['x',.862,.31],['x',.880,.455],['x',.862,.465]],spokes:5,twin:1,rim:.735,doors:[[[2.10,.90],[2.04,.74],[1.97,.48],[2.0,.22]],[[1.0,.92],[1.02,.6],[1.02,.22]],[[-.18,.955],[-.10,.82],[.14,.67],[.33,.52],[.405,.36],[.405,.22]]],sill:[[2.0,.222],[1.2,.222],[.405,.222]],seams:[[[3.18,.62],[3.22,.45],[3.20,.32]],[[-.42,.72],[-.46,.52],[-.42,.30]],[[3.19,.60],[3.30,.60]]],
  dlo:[3.28,7.72,7.35,3.18],posts:[[1.03,.98,.085],[-.10,.02,.03]],trim:CHR,cowl:.05,hood:[[.70,3.62],[.755,3.2],[.775,2.7],[.79,2.30],[.80,2.05]],top:[[[.72,-.52],[.70,-.75],[.68,-1.04]]],
  head:[['x',.47,.585],['x',.76,.570],['z',3.22,.640],['z',3.05,.70],['z',3.25,.715],['x',.80,.70],['x',.47,.665]],beam:[[.60,.632,.026],[.705,.636,.026]],drl:[['x',.50,.598],['x',.76,.586],['z',3.30,.640],['z',3.12,.692]],turn:[['z',3.30,.665],['z',3.16,.690]],
  front:[[[[-.1,.605],[.52,.592],[.50,.655],[-.1,.668]],GLO],[[[-.1,.235],[.66,.25],[.52,.505],[-.1,.52]],DRK,.03]],frontL:[...bars([.63,.53,.25,.51],7,{c:[34,35,36],m:.06,h:.72},.014),[[[-.1,.636],[.50,.624]],CHR,.010],[[[-.1,.205],[.7,.215]],{c:[100,100,102],m:.2},.014],[[[-.1,.525],[.52,.51],[.67,.25]],{c:[96,97,99],m:.35,h:.7},.012]],fp:.43,ridges:[['top',[[.40,3.66],[.50,3.2],[.55,2.7],[.56,2.3]],0,.035,.30,.42],['side',[[-1.1,.80],[.2,.775],[1.6,.755],[3.2,.735]],1,.025,.14,.30],['side',[[.35,.36],[1.2,.345],[2.4,.37]],1,.03,.12,.34],['rear',[[-.1,.94],[.5,.935],[.85,.93]],1,.02,.08,.3]],
  tail:[['x',.40,.79],['x',.80,.775],['z',-.76,.82],['z',-.62,.915],['x',.80,.925],['x',.40,.90]],tails:[[['x',.44,.80],['x',.80,.79],['z',-.80,.825],['z',-.74,.85],['x',.80,.83],['x',.44,.83]],[['x',.62,.85],['x',.80,.85],['z',-.72,.872],['z',-.68,.90],['x',.80,.905],['x',.62,.895]]],tturn:[['x',.44,.85],['x',.59,.85],['x',.59,.89],['x',.44,.885]],
  rearL:[[[[-.05,.665],[.52,.665],[.60,.70],[.63,.79]]],[[[.62,.93],[.64,.99]]],[[[.63,.62],[.95,.62]]]],rear:[[[[-.1,.2],[.78,.2],[.74,.37],[-.1,.38]],BLK,.03],[[[.50,.30],[.64,.30],[.64,.35],[.50,.35]],CHR,.02],[[[.62,.43],[.80,.43],[.80,.455],[.62,.455]],{c:[150,12,10],m:.15}],[[[-.1,.93],[.10,.93],[.10,.945],[-.1,.945]],CHR]],rp:.765,han:[[1.11,.775],[.02,.79]],fuel:[-.42,.80]})
// lamps and grille moved up with the nose
const lift=(D,d)=>{const f=y=>y+d*clamp((y-.40)/.28,0,1);for(const k of['head','drl','turn','vent'])if(D[k])D[k]=D[k].map(([m,v,y])=>[m,v,f(y)]);D.beam=D.beam.map(([x,y,r])=>[x,f(y),r]);D.front=D.front.map(([P,...q])=>[P.map(([x,y])=>[x,f(y)]),...q]);D.frontL=D.frontL.map(([P,...q])=>[P.map(([x,y])=>[x,f(y)]),...q]);D.doors=D.doors.map((d,i)=>i?d:[[d[0][0],d[0][1]+.05],...d.slice(1)]);return D}
const drawSuv=(D,up)=>(p,o)=>car(p,o,{spokes:5,rim:.74,clad:.40,cowl:.05,rw:1,rg:8.5,rgv:[.06,.90],sill:[[1.92,.36],[1.2,.36],[.43,.36]],seams:[[[3.05,.78],[3.10,.62],[3.06,.42]],[[-.40,.88],[-.48,.66],[-.44,.44]]],
  dlo:[3.28,7.86,7.72,3.18],posts:[[.94,.91,.09],[-.28,-.20,.05]],hood:[[.66,3.50],[.75,3.15],[.78,2.7],[.80,2.25],[.81,2.05]],han:[[1.05,.885],[-.06,.905]],...(D.doors||(D.doors=[[[2.06,1.0],[1.98,.80],[1.90,.52],[1.92,.36]],[[.92,1.03],[.95,.65],[.95,.36]],[[-.36,1.07],[-.22,.92],[.06,.80],[.32,.62],[.42,.46],[.43,.36]]]),D.up?D:(D.up=1,lift(D,up)))})
DRAW[1]=drawSuv({trim:GLO,head:[['x',.45,.755],['x',.78,.735],['z',3.10,.80],['z',2.92,.87],['z',3.12,.885],['x',.80,.855],['x',.45,.825]],beam:[[.56,.79,.026],[.665,.79,.028]],drl:[['x',.47,.767],['x',.78,.752],['z',3.14,.812],['z',2.98,.866]],turn:[['z',3.16,.835],['z',3.02,.866]],
  vent:[['x',.62,.44],['x',.78,.46],['x',.76,.62],['x',.66,.60]],
  front:[[[[-.1,.50],[.34,.51],[.45,.64],[.42,.80],[-.1,.83]],GLO,.03],[[[-.1,.27],[.66,.29],[.60,.42],[-.1,.43]],DRK,.03],[[[-.1,.235],[.5,.245],[.48,.29],[-.1,.29]],SIL]],frontL:[...bars([.36,.44,.53,.80],8,{c:[40,41,43],m:.12,h:.74},.013),[[[-.1,.835],[.43,.805],[.46,.64],[.35,.50],[-.1,.49]],{c:[120,122,125],m:.4,h:.7},.014],...bars([.62,.60,.30,.42],3,MESHG,.014)],fp:.40,ridges:[['top',[[.42,3.48],[.53,3.1],[.58,2.7],[.60,2.3]],0,.035,.30,.44],['side',[[-1.0,.90],[.2,.875],[1.6,.86],[3.1,.86]],1,.028,.16,.34],['side',[[.45,.50],[1.2,.475],[2.2,.52]],1,.03,.13,.36]],
  tail:[['x',.46,.865],['x',.80,.85],['z',-.62,.89],['z',-.48,1.0],['z',-.66,1.03],['x',.80,1.03],['x',.46,.985]],tails:[[['x',.50,.88],['x',.80,.868],['z',-.62,.905],['z',-.56,.935],['x',.80,.91],['x',.50,.91]],[['x',.70,.94],['x',.80,.94],['z',-.62,.965],['z',-.60,1.0],['x',.80,1.01],['x',.70,1.0]]],tturn:[['x',.50,.935],['x',.68,.94],['x',.68,.985],['x',.50,.965]],
  rearL:[[[[-.05,.64],[.60,.64],[.70,.70],[.74,.86]]],[[[.74,1.03],[.72,1.10]]]],rear:[[[[-.1,.25],[.6,.25],[.56,.36],[-.1,.37]],SIL],[[[.62,.55],[.82,.55],[.82,.575],[.62,.575]],{c:[150,12,10],m:.15}],[[[-.1,.99],[.30,.99],[.30,1.01],[-.1,1.01]],CHR]],rp:.80},.065)
DRAW[3]=drawSuv({seams:[[[3.05,.78],[3.10,.62],[3.06,.42]],[[-.50,.95],[-.43,.82],[-.345,.69]]],trim:BLK,spokes:5,twin:1,rim:.70,clad:.38,head:[['x',.50,.795],['x',.80,.78],['z',3.18,.815],['z',2.98,.875],['z',3.2,.905],['x',.84,.90],['x',.50,.885]],beam:[[.60,.84,.026],[.715,.842,.028]],drl:[['x',.52,.872],['x',.80,.888],['z',3.22,.890],['z',3.04,.875]],turn:[['z',3.24,.84],['z',3.08,.866]],
  vent:[['x',.66,.42],['x',.80,.44],['x',.80,.64],['x',.68,.62]],
  front:[[[[-.1,.79],[.48,.80],[.48,.885],[-.1,.90]],GLO],[[[-.1,.34],[.64,.36],[.50,.72],[-.1,.74]],BLK,.03],[[[-.1,.25],[.55,.255],[.55,.30],[-.1,.30]],SIL]],frontL:[...bars([.62,.50,.38,.71],8,{c:[18,18,19],h:.3},.018),[[[-.1,.845],[.48,.845]],{c:[90,92,95],m:.4},.014]],fp:.52,ridges:[['top',[[.44,3.48],[.55,3.1],[.60,2.7],[.62,2.28]],0,.035,.30,.46],['side',[[-1.0,.90],[.2,.86],[1.6,.835],[3.1,.90]],1,.028,.16,.36],['side',[[.45,.50],[1.2,.47],[2.2,.54]],1,.03,.13,.40]],
  tail:[['x',.48,.88],['x',.82,.865],['z',-.64,.895],['z',-.50,.97],['z',-.62,1.02],['x',.82,1.02],['x',.48,.965]],tails:[[['x',.52,.895],['x',.82,.88],['z',-.66,.91],['z',-.60,.935],['x',.82,.915],['x',.52,.92]],[['x',.70,.945],['x',.82,.945],['z',-.64,.96],['z',-.62,.995],['x',.82,1.0],['x',.70,.985]]],tturn:[['x',.52,.935],['x',.68,.94],['x',.68,.972],['x',.52,.955]],
  rearL:[[[[-.05,.66],[.62,.66],[.72,.71],[.76,.86]]],[[[.77,1.03],[.75,1.10]]]],rear:[[[[.62,.55],[.82,.55],[.82,.575],[.62,.575]],{c:[150,12,10],m:.15}],[[[-.1,.985],[.42,.975],[.42,1.0],[-.1,1.01]],BLK]],rp:.80},.065)
DRAW[5]=drawSuv({trim:GLO,spokes:8,steel:1,holes:10,rim:.68,clad:.42,doors:[[[2.36,1.06],[2.26,.84],[2.16,.54],[2.18,.38]],[[1.10,1.09],[1.13,.68],[1.13,.38]],[[-.38,1.13],[-.24,.97],[.06,.85],[.34,.66],[.45,.48],[.46,.38]]],sill:[[2.18,.38],[1.3,.38],[.46,.38]],seams:[[[3.38,.84],[3.43,.66],[3.40,.44]],[[-.46,.94],[-.54,.70],[-.50,.46]]],posts:[[1.12,1.09,.09],[-.30,-.22,.05]],hood:[[.72,3.84],[.81,3.4],[.84,3.0],[.86,2.5],[.87,2.3]],han:[[1.24,.94],[-.06,.96]],
  head:[['x',.52,.79],['x',.85,.775],['z',3.50,.83],['z',3.34,.93],['z',3.52,.945],['x',.87,.925],['x',.52,.905]],beam:[[.63,.85,.030],[.755,.852,.030]],drl:[['x',.54,.80],['x',.85,.79],['z',3.54,.842],['z',3.40,.922]],turn:[['z',3.54,.87],['z',3.42,.915]],
  vent:[['x',.68,.48],['x',.84,.50],['x',.82,.66],['x',.72,.64]],
  front:[[[[-.1,.54],[.46,.56],[.52,.76],[.47,.89],[-.1,.91]],GLO,.03],[[[-.1,.29],[.70,.31],[.64,.45],[-.1,.46]],DRK,.03]],frontL:[...bars([.47,.50,.58,.89],5,{c:[60,61,64],m:.3,h:.72},.018),...bars([.66,.64,.32,.45],3,MESHG,.014)],fp:.0,ridges:[['top',[[.48,3.80],[.60,3.4],[.64,3.0],[.66,2.55]],0,.035,.32,.46],['side',[[-1.1,.97],[.2,.95],[1.6,.935],[3.4,.93]],1,.028,.16,.32]],
  tail:[['x',.52,.92],['x',.86,.905],['z',-.70,.94],['z',-.56,1.05],['z',-.72,1.08],['x',.86,1.08],['x',.52,1.04]],tails:[[['x',.56,.935],['x',.86,.922],['z',-.72,.955],['z',-.64,.985],['x',.86,.965],['x',.56,.965]],[['x',.74,.99],['x',.86,.99],['z',-.70,1.01],['z',-.68,1.05],['x',.86,1.06],['x',.74,1.045]]],tturn:[['x',.56,.985],['x',.72,.99],['x',.72,1.035],['x',.56,1.02]],
  rearL:[[[[-.05,.68],[.66,.68],[.76,.74],[.80,.90]]],[[[.80,1.08],[.78,1.15]]]],rear:[[[[-.1,.27],[.66,.27],[.62,.38],[-.1,.39]],DRK],[[[.66,.58],[.86,.58],[.86,.605],[.66,.605]],{c:[150,12,10],m:.15}]],rp:.86,
  side:[[[[-1.2,.80],[3.98,.70],[3.98,.80],[-1.2,.90]],{c:[20,52,150],m:.04}],[[[-1.2,.755],[3.98,.655],[3.98,.675],[-1.2,.775]],{c:[20,52,150],m:.04}]]},.085)
DRAW[2]=(p,o)=>car(p,o,{spokes:7,rim:.74,cowl:.055,rw:1,rg:8.45,rgv:[.10,.90],trim:CHR,doors:[[[2.72,1.15],[2.62,.92],[2.52,.60],[2.54,.33]],[[1.36,1.17],[1.40,.7],[1.40,.33]],[[-.05,1.20],[.06,1.02],[.28,.86],[.45,.66],[.50,.48],[.50,.33]]],sill:[[2.54,.335],[1.5,.335],[.50,.335]],seams:[[[3.80,.92],[3.84,.72],[3.82,.46]],[[-.62,.92],[-.68,.70],[-.62,.48]]],
  dlo:[3.26,7.88,7.80,3.16],posts:[[1.39,1.36,.10],[-.02,.02,.10],[-.62,-.6,.0]],hood:[[.76,4.22],[.84,3.8],[.87,3.3],[.88,2.9],[.89,2.72]],han:[[1.50,1.0],[.20,1.02]],hans:CHR,fuel:[-.78,1.05],top:[[[-.05,1.75],[.40,1.75],[.40,.95],[-.05,.95]]],
  head:[['x',.60,.80],['x',.88,.79],['z',3.98,.82],['z',3.84,1.0],['z',3.98,1.045],['x',.90,1.045],['x',.60,1.03]],beam:[[.70,.87,.032],[.70,.965,.032],[.80,.87,.03]],drl:[['x',.615,1.015],['x',.88,1.03],['z',4.0,1.03],['z',3.90,.98],['z',3.98,.85]],turn:[['z',4.0,.95],['z',3.92,.95]],
  vent:[['x',.70,.52],['x',.86,.54],['x',.86,.66],['x',.72,.64]],
  front:[[[[-.1,.60],[.55,.61],[.57,.80],[.56,1.03],[-.1,1.05]],CHR,.03],[[[-.1,.63],[.525,.64],[.54,.80],[.53,1.0],[-.1,1.02]],GLO,.02],[[[-.1,.34],[.74,.35],[.68,.50],[-.1,.51]],DRK,.03]],frontL:[...bars([.53,.53,.65,1.0],5,CHR,.022),...bars([.70,.68,.36,.50],4,MESHG,.014),[[[-.1,.30],[.8,.31]],{c:[150,151,154],m:.5},.018]],fp:.545,ridges:[['top',[[.56,4.2],[.66,3.8],[.70,3.4],[.72,2.98]],0,.035,.34,.46],['side',[[-1.3,1.05],[.6,1.04],[2.2,1.03],[3.9,1.02]],1,.028,.16,.32],['side',[[.5,.50],[1.4,.48],[2.6,.51]],1,.03,.12,.3]],
  tail:[['x',.76,.86],['x',.92,.85],['z',-1.10,.88],['z',-1.06,1.16],['x',.92,1.19],['x',.76,1.18]],tails:[[['x',.78,.89],['x',.92,.88],['z',-1.11,.90],['z',-1.09,1.14],['x',.92,1.16],['x',.80,1.15]]],tturn:[['x',.785,.955],['x',.86,.95],['x',.86,1.0],['x',.785,1.0]],rev:[['x',.785,.90],['x',.86,.895],['x',.86,.945],['x',.785,.945]],
  rearL:[[[[-.05,.74],[.70,.74],[.76,.80],[.765,1.2]]]],rear:[[[[-.1,.30],[.9,.30],[.88,.50],[-.1,.51]],BLK,.03],[[[-.1,1.09],[.52,1.09],[.52,1.12],[-.1,1.12]],CHR],[[[.66,.60],[.88,.60],[.88,.63],[.66,.63]],{c:[150,12,10],m:.15}]],rp:.955})

DRAW[9]=(p,o)=>car(p,o,{spokes:6,rim:.70,cowl:.055,rg:8.42,rgv:[.10,.90],trim:GLO,doors:[[[3.0,1.17],[2.92,.95],[2.84,.62],[2.86,.40]],[[1.90,1.20],[1.93,.7],[1.93,.40]],[[.66,1.22],[.68,1.02],[.66,.86],[.62,.70],[.60,.40]],[[.525,1.28],[.525,1.0],[.525,.80]]],sill:[[2.86,.405],[1.9,.405],[.60,.405]],seams:[[[4.10,.95],[4.13,.74],[4.10,.50]]],
  dlo:[3.26,7.70,7.55,3.16],posts:[[1.93,1.89,.10]],hood:[[.76,4.48],[.83,4.1],[.86,3.6],[.87,3.2],[.88,2.98]],han:[[2.04,1.02],[.78,1.03]],fuel:[-.72,1.08],
  head:[['x',.62,.82],['x',.88,.81],['z',4.28,.84],['z',4.14,1.02],['z',4.28,1.07],['x',.90,1.06],['x',.62,1.05]],beam:[[.71,.94,.034],[.80,.94,.034]],drl:[['x',.635,1.03],['x',.88,1.045],['z',4.30,1.05],['z',4.20,1.0],['z',4.29,.86],['x',.88,.83],['x',.635,.84]],turn:[['z',4.30,.96],['z',4.22,.96]],
  front:[[[[-.1,.66],[.57,.67],[.59,.85],[.57,1.06],[-.1,1.08]],CHR,.04],[[[-.1,.69],[.535,.70],[.55,.85],[.535,1.03],[-.1,1.05]],DRK,.03],[[[-.1,.44],[1.1,.44],[1.1,.66],[-.1,.66]],{c:[104,106,109],m:.60}],[[[-.1,.47],[.50,.47],[.46,.57],[-.1,.57]],DRK,.03],[[[-.1,.2],[1.1,.2],[1.1,.44],[-.1,.44]],BLK]],frontL:[[[[-.1,.87],[.55,.87]],CHR,.045],...bars([.53,.53,.71,1.03],4,{c:[70,71,73],m:.3},.012)],fp:.62,ridges:[['top',[[.56,4.45],[.66,4.1],[.70,3.7],[.72,3.22]],0,.035,.34,.46],['side',[[-1.2,1.10],[.6,1.09],[2.4,1.08],[4.2,1.06]],1,.028,.16,.32],['side',[[.5,.56],[1.6,.53],[2.9,.56]],1,.03,.12,.3]],
  tail:[['x',.86,.86],['z',-1.17,.85],['z',-1.06,.88],['z',-1.06,1.21],['z',-1.17,1.23],['x',.86,1.23]],tails:[[['x',.865,1.02],['z',-1.17,1.02],['z',-1.08,1.03],['z',-1.08,1.19],['z',-1.17,1.21],['x',.865,1.21]]],tturn:[['x',.865,.955],['z',-1.17,.955],['z',-1.09,.96],['z',-1.09,1.0],['z',-1.17,1.0],['x',.865,1.0]],rev:[['x',.865,.88],['z',-1.18,.88],['z',-1.12,.89],['z',-1.12,.935],['z',-1.18,.935],['x',.865,.935]],
  rearL:[[[[.845,1.3],[.845,.72]]],[[[-.05,.725],[.4,.725],[.845,.725]]]],rear:[[[[-.1,.2],[1.1,.2],[1.1,.44],[-.1,.44]],BLK],[[[-.1,.44],[1.1,.44],[1.1,.70],[-.1,.70]],{c:[104,106,109],m:.60}],[[[-.1,1.12],[.12,1.12],[.12,1.19],[-.1,1.19]],BLK,.03]],rp:.62})
DRAW[6]=(p,o)=>{car(p,o,{spokes:5,steel:1,holes:12,rim:.66,cowl:.05,noRear:1,doors:[[[3.68,1.25],[3.56,1.0],[3.36,.76],[3.33,.36]],[[2.52,2.16],[2.52,1.2],[2.52,.34]],[[2.46,2.18],[2.46,1.2],[2.46,.36]],[[1.22,2.18],[1.22,1.2],[1.22,.36]]],sill:[[3.33,.355],[2.3,.355],[1.22,.355]],seams:[[[4.18,.98],[4.24,.76],[4.20,.46]],[[-1.13,2.55],[-1.14,1.5],[-1.13,.45]]],hood:[[.72,4.62],[.84,4.3],[.90,4.0],[.92,3.75]],
  head:[['x',.54,.78],['x',.80,.80],['z',4.32,.92],['z',4.06,1.10],['z',4.24,1.12],['x',.86,1.02],['x',.54,.94]],beam:[[.64,.87,.034],[.76,.90,.034]],drl:[['x',.56,.795],['x',.80,.815],['z',4.34,.94],['z',4.12,1.09]],turn:[['z',4.36,.99],['z',4.22,1.08]],
  vent:[['x',.66,.44],['x',.84,.47],['x',.82,.58],['x',.68,.56]],
  front:[[[[-.1,.2],[1.1,.2],[1.1,.40],[-.1,.40]],BLK],[[[-.1,.42],[.60,.43],[.54,.56],[-.1,.57]],DRK,.03],[[[-.1,.72],[.48,.73],[.47,.93],[-.1,.96]],GLO,.03]],frontL:[...bars([.47,.47,.75,.93],4,{c:[80,81,83],m:.35},.014)],fp:.60,ridges:[['top',[[.44,4.6],[.55,4.3],[.60,4.0]],0,.035,.30,.40],['side',[[-1.1,1.18],[.6,1.18],[2.4,1.18],[3.5,1.16]],1,.03,.10,.35]],
  tail:[['x',.93,.78],['z',-1.17,.78],['z',-1.05,.80],['z',-1.05,1.24],['x',.93,1.24]],tails:[[['x',.94,.98],['z',-1.17,.98],['z',-1.07,.99],['z',-1.07,1.22],['x',.94,1.22]]],tturn:[['x',.94,.90],['z',-1.17,.90],['z',-1.07,.90],['z',-1.07,.96],['x',.94,.96]],rev:[['x',.94,.80],['z',-1.17,.80],['z',-1.08,.81],['z',-1.08,.88],['x',.94,.88]],
  rear:[[[[-.1,.2],[1.1,.2],[1.1,.56],[-.1,.56]],BLK],[[[.13,1.46],[.78,1.46],[.75,2.02],[.13,2.02]],GLO,.05],[[[.16,1.49],[.75,1.49],[.72,1.99],[.16,1.99]],GLS,.04],[[[.05,1.12],[.12,1.12],[.12,1.30],[.05,1.30]],BLK,.02]],rearL:[[[[.012,2.55],[.012,.58]],{c:[28,28,28],h:.2},.022],[[[.90,2.5],[.92,1.5],[.92,.62]]],[[[-.1,2.52],[.90,2.50]]]],rp:.70,
  side:[[[[-1.3,.56],[4.1,.56],[4.1,.66],[-1.3,.66]],BLK]],sideL:[[[[1.20,1.36],[-1.0,1.36]],{c:[60,60,61],p:.4,h:.2},.035],[[[2.42,2.19],[1.3,2.19]],{...GAP},.010]],han:[[2.60,1.10],[2.24,1.10]],hans:BLK})
  for(const z of[0,o.B])p.dot('side',[z,o.S.rad],o.AR+.008,DRK)
  p.f('side',[[3.56,1.31],[2.62,1.31],[2.60,2.06],[2.98,2.06],[3.2,1.86]],GLO,.05);p.f('side',[[3.47,1.35],[2.67,1.35],[2.65,2.01],[2.95,2.01],[3.16,1.80]],GLS,.05);p.f('side',[[3.24,1.33],[3.27,1.33],[3.27,1.76],[3.24,1.80]],GLO)}
DRAW[7]=(p,o)=>{const Z=z=>o.sz(z),X=x=>o.sx(x),tb=(s,y)=>o.tub(s,y),BX={c:[206,207,205],m:.02},RL={c:[150,152,154],m:.35};rim(p,{steel:1,holes:6,rim:.62})
  // cab
  p.f('side',[[3,0],[5.5,0],[5.5,.38],[3,.38]],BLK);p.dot('side',[4.2,.40],o.AR+.07,BLK);p.dot('side',[4.2,.40],o.AR+.008,DRK);p.f('side',[[4.72,.44],[5.5,.44],[5.5,.70],[4.72,.70]],{...PNT,c:[196,196,196],h:.55});p.f('side',[[3.26,.42],[3.68,.42],[3.68,.58],[3.26,.58]],BLK)
  p.gap('side',[[4.99,1.26],[4.96,1.0],[4.74,.92]]);p.gap('side',[[3.52,2.12],[3.50,1.4],[3.50,.92],[3.72,.90]]);p.gap('side',[[4.70,2.10],[4.1,2.14],[3.52,2.12]]);p.f('side',[[5.0,1.32],[3.60,1.32],[3.58,2.06],[4.62,2.06]],GLO,.05);p.f('side',[[4.90,1.37],[3.66,1.37],[3.64,2.01],[4.58,2.01]],GLS,.05);p.f('side',[[4.64,1.35],[4.68,1.35],[4.60,2.02],[4.56,2.02]],GLO);p.f('side',[[3.58,1.13],[3.78,1.13],[3.78,1.17],[3.58,1.17]],BLK,.01)
  p.skin(tb,[[0,1.29],[X(.86),1.29],[X(.83),1.6],[X(.84),2.08],[0,2.10]],GLO,0,0,true,['front']);p.skin(tb,[[0,1.34],[X(.80),1.34],[X(.78),1.6],[X(.79),2.02],[0,2.04]],GLS,0,0,true,['front']);p.skin(tb,[[.001,1.325],[X(.62),1.36]],BLK,0,.02,false,['front'])
  p.f('front',[[-.1,.2],[1.1,.2],[1.1,.40],[-.1,.40]],BLK);p.f('front',[[-.1,.42],[1.02,.42],[1.02,.70],[-.1,.70]],{...PNT,c:[196,196,196]});p.f('front',[[-.1,.45],[.42,.45],[.42,.53],[-.1,.53]],DRK,.02);p.f('front',[[-.1,.76],[.60,.77],[.58,1.02],[-.1,1.03]],BLK,.03);for(const b of bars([.58,.57,.79,1.01],4,{c:[96,97,99],m:.3,h:.7},.018))p.l('front',...b);p.gap('front',[[-.1,1.20],[.5,1.20],[.92,1.19]]);p.gap('front',[[-.1,.725],[.98,.725]])
  const L=[[X(.62),.76],[X(.90),.77],[Z(4.98),.80],[Z(4.94),1.0],[X(.90),1.02],[X(.62),1.0]];p.skin(tb,L,GLO);p.skin(tb,L.map(([a,b])=>[a,lerp(b,.89,.12)]),LNS);p.dot('front',[.73,.89,],.060,{c:[232,235,238],l:1,m:.2});p.dot('front',[.73,.89],.03,WHT);p.skin(tb,[[X(.84),.80],[Z(5.0),.81],[Z(4.97),.98],[X(.84),.98]],AMB)
  // box
  p.f('side',[[-2.3,1.0],[3.2,1.0],[3.2,3.5],[-2.3,3.5]],BX);p.f('top',[[-.1,-2.3],[1.3,-2.3],[1.3,3.2],[-.1,3.2]],{c:[196,197,196]});p.f('front',[[-.1,2.42],[1.3,2.42],[1.3,3.5],[-.1,3.5]],BX);p.f('rear',[[-.1,0],[1.3,0],[1.3,3.6],[-.1,3.6]],BX)
  for(let z=-1.6;z<3.1;z+=.61)p.l('side',[[z,1.05],[z,3.4]],{c:[178,179,178],h:.42},.012);p.f('side',[[-2.3,1.0],[3.2,1.0],[3.2,1.10],[-2.3,1.10]],RL);p.f('side',[[-2.3,3.34],[3.2,3.34],[3.2,3.5],[-2.3,3.5]],RL);for(const z of[-2.05,3.08])p.f('side',[[z-.06,1],[z+.06,1],[z+.06,3.5],[z-.06,3.5]],RL);for(let z=-1.9;z<3;z+=.9)p.dot('side',[z,1.05],.022,{c:[170,16,12],l:0,m:.2});for(let z=-1.5;z<3;z+=.8)p.l('top',[[0,z],[1.2,z]],{c:[176,177,176],h:.44},.014)
  p.f('rear',[[-.1,1.08],[1.04,1.08],[1.04,3.22],[-.1,3.22]],{c:[214,215,213],m:.03});for(let y=1.3;y<3.2;y+=.27)p.l('rear',[[-.1,y],[1.04,y]],{c:[120,121,120],h:.3},.016);p.l('rear',[[1.05,1.05],[1.05,3.25],[-.1,3.25]],RL,.05);p.f('rear',[[-.1,1.16],[.09,1.16],[.09,1.24],[-.1,1.24]],{c:[90,91,92],m:.4},.01);for(const x of[.0,.16,1.0])p.dot('rear',[x,3.32],.024,{...RED});p.f('rear',[[-.1,0],[1.3,0],[1.3,1.03],[-.1,1.03]],BLK)
  p.f('rear',[[.78,.84],[1.12,.84],[1.12,.96],[.78,.96]],{c:[30,30,30]});for(const[x,s]of[[.84,{c:[220,220,222],m:.3}],[.95,AMB],[1.06,RED]])p.dot('rear',[x,.90],.045,s)}
// the bus: right side with doors, left side without
const busSide=(p,o,left)=>{const WH={c:[226,228,230],m:.03},YE={c:[242,178,20],m:.03},W=(a,b,y0=1.20,y1=2.36)=>{p.f('side',[[a,y0],[b,y0],[b,y1],[a,y1]],GLO,.05);p.f('side',[[a+.03,y0+.035],[b-.03,y0+.035],[b-.03,y1-.03],[a+.03,y1-.03]],GLS,.06);if(b-a>1)p.l('side',[[a+.03,y1-.36],[b-.03,y1-.36]],GLO,.028)}
  p.f('side',[[-3,2.50],[10,2.50],[10,3.2],[-3,3.2]],WH);p.f('side',[[-3,2.46],[10,2.46],[10,2.51],[-3,2.51]],YE);p.f('side',[[-3,.98],[10,.98],[10,1.07],[-3,1.07]],WH);p.f('side',[[-3,.93],[10,.93],[10,.965],[-3,.965]],YE);p.f('side',[[-3,1.14],[10,1.14],[10,2.42],[-3,2.42]],GLO)
  p.f('side',[[-3,0],[10,0],[10,.40],[-3,.40]],BLK);for(let z=-2.2;z<9.4;z+=1.36)p.gap('side',[[z,.40],[z,.66],[z,.93]],.012);p.gap('side',[[-2.4,.66],[4,.66],[9.6,.66]],.010)
  for(const z of[0,o.B]){p.dot('side',[z,o.S.rad],o.AR+.05,BLK);p.dot('side',[z,o.S.rad],o.AR+.008,DRK)}
  const door=(a,b)=>{p.f('side',[[a,.34],[b,.34],[b,2.46],[a,2.46]],{c:[24,25,27],m:.06});const m=(a+b)/2;for(const[u,v]of[[a+.03,m-.012],[m+.012,b-.03]]){p.f('side',[[u,.40],[v,.40],[v,2.40],[u,2.40]],{c:[60,62,65],m:.25},.03);p.f('side',[[u+.05,.50],[v-.05,.50],[v-.05,2.33],[u+.05,2.33]],GLS,.05)}p.l('side',[[m-.10,1.0],[m-.10,1.6]],YE,.025);p.l('side',[[m+.10,1.0],[m+.10,1.6]],YE,.025);p.l('side',[[a,.355],[b,.355]],YE,.03)}
  if(left){for(let i=0;i<7;i++)W(-1.72+i*1.36,-.38+i*1.36);W(7.86,8.74);W(8.80,9.38,1.10)}else{for(let i=0;i<3;i++)W(-1.72+i*1.36,-.38+i*1.36);W(4.92,6.24);W(6.28,7.60);W(2.42,3.28);W(7.66,8.22);door(3.38,4.82);door(8.32,9.42)}
  p.f('side',[[-2.42,.62],[-1.5,.62],[-1.5,1.05],[-2.42,1.05]],{...PNT,c:[150,150,150],h:.4},.02);for(let y=.68;y<1.03;y+=.055)p.l('side',[[-2.36,y],[-1.56,y]],{...PNT,c:[60,60,60],h:.25},.018)
  for(const z of[-2.2,1.2,5.4])p.dot('side',[z,.80],.03,{c:[200,110,20],m:.15})}
DRAW[8]=(p,o)=>{const X=(x,r)=>o.sx(x,r),Z=z=>o.sz(z),tb=(s,y)=>o.tub(s,y),WH={c:[226,228,230],m:.03},YE={c:[242,178,20],m:.03};rim(p,{steel:1,holes:10,rim:.60});busSide(p,o,0);p.rect('top',WH);for(let z=-2;z<9;z+=1.2)p.l('top',[[0,z],[.6,z],[1.2,z]],{c:[150,151,152],h:.3},.014);p.l('top',[[1.0,-2.3],[1.0,9.3]],{c:[170,171,172],h:.4},.02)
  p.rect('front',PNT);p.f('front',[[-.1,2.42],[1.4,2.42],[1.4,3.2],[-.1,3.2]],WH);p.f('front',[[-.1,.98],[1.4,.98],[1.4,1.05],[-.1,1.05]],WH);p.f('front',[[-.1,.93],[1.4,.93],[1.4,.965],[-.1,.965]],YE);p.f('front',[[-.1,0],[1.4,0],[1.4,.50],[-.1,.50]],BLK);p.f('front',[[-.1,2.43],[1.05,2.43],[1.0,2.80],[-.1,2.82]],GLO,.06)
  p.f('front',[[-.1,1.10],[1.4,1.10],[1.4,2.42],[-.1,2.42]],GLO);p.skin(tb,[[X(.03),1.16],[X(1.10),1.16],[X(1.09),2.38],[X(.03),2.40]],GLS,0,0,true,['front']);p.skin(tb,[[X(.1),1.13],[X(.95),1.20]],BLK,0,.03,false,['front']);p.skin(tb,[[X(.55),1.12],[X(.75),1.6]],BLK,0,.02,false,['front'])
  const L=[[X(.78),.60],[X(1.16),.60],[Z(9.36),.62],[Z(9.36),.80],[X(1.16),.86],[X(.78),.84]];p.skin(tb,L,GLO);for(const x of[.87,1.02]){p.dot('front',[x,.72],.075,{c:[90,93,96],m:.5,ry:.075});p.dot('front',[x,.72],.055,{c:[236,238,240],l:1,m:.2,ry:.055})}p.skin(tb,[[X(1.12),.63],[Z(9.40),.65],[Z(9.40),.79],[X(1.12),.82]],AMB);p.f('front',[[-.1,.60],[.55,.61],[.52,.84],[-.1,.86]],{c:[30,31,33],m:.05},.03);for(const b of bars([.52,.5,.63,.84],4,{c:[86,87,90],m:.3},.016))p.l('front',...b);p.gap('front',[[-.1,.54],[.6,.54],[1.3,.54]])
  p.rect('rear',PNT);p.f('rear',[[-.1,2.45],[1.4,2.45],[1.4,3.2],[-.1,3.2]],WH);p.f('rear',[[-.1,2.46],[1.4,2.46],[1.4,2.51],[-.1,2.51]],YE);p.f('rear',[[-.1,0],[1.4,0],[1.4,.50],[-.1,.50]],BLK);p.f('rear',[[-.1,.98],[1.4,.98],[1.4,1.07],[-.1,1.07]],WH);p.f('rear',[[-.1,1.62],[1.0,1.62],[.98,2.34],[-.1,2.34]],GLO,.06);p.gap('rear',[[-.1,1.52],[1.02,1.52],[1.04,1.4],[1.04,.56]]);for(let y=.62;y<.92;y+=.05)p.l('rear',[[-.1,y],[.8,y]],{...PNT,c:[70,70,70],h:.25},.018);for(let y=1.15;y<1.46;y+=.05)p.l('rear',[[-.1,y],[.8,y]],{...PNT,c:[90,90,90],h:.3},.016)
  for(const[y,s]of[[1.20,RED],[1.36,RED],[1.52,AMB],[1.05,{c:[220,220,224],m:.3}]])p.dot('rear',[1.15,y],.062,s);for(const[x,y]of[[1.10,2.80],[0,2.86],[.10,2.86]])p.dot('rear',[x,y],.03,{...RED})}
DRAW[4]=(p,o)=>busSide(p,o,1)
// ---------- things that stand off the body: mirrors, roof lights, plates, boxes
function parts(k,o,M,lv){const{S}=o,near=lv==0,mid=lv==1,far=lv==2,q=i=>({uv:sw(M.ch,i)}),L=M.ch.L,B=S.base,F=S.front
  const mirror=(x,y,z,a,b,c)=>{if(far)return;if(near){M.lump([x,y+b*.10,z],[a,b*.8,c],q(k==0||k==1||k==2||k==9||k==3||k==4||k==5?0:1),8,4,.6,true,-.55);M.box([x-a*.5-.045,y-b*.42,z+.0],[.17,.035,.07],q(1),'YyZz');const gl=[],pw=v=>Math.sign(v)*Math.pow(Math.abs(v),.6);for(let i=0;i<10;i++){const t=i/10*2*PI;gl.push({p:[x+pw(Math.cos(t))*a*.40,y+b*.10+pw(Math.sin(t))*b*.315,z-c*.275-.003],n:[0,0,-1]})}for(let i=1;i<9;i++)M.both(gl[0],gl[i],gl[i+1],q(2))}else{const i=o.w-.09,e=x+a/2,u=y-b*.30,v=y+b*.47,g=x-a*.42;M.hull([[g,y-b*.24,z-c*.4],[e,u,z-c*.42],[e,u,z+c*.40],[g,y-b*.24,z+c*.4],[g,y+b*.42,z-c*.4],[e,v,z-c*.42],[e,v,z+c*.40],[g,y+b*.42,z+c*.4]],q(k==6?1:0));M.hull([[i,y-b*.42,z-.04],[g+.03,y-b*.30,z-.04],[g+.03,y-b*.30,z+.04],[i,y-b*.42,z+.04],[i,y-b*.20,z-.04],[g+.03,y-b*.02,z-.04],[g+.03,y-b*.02,z+.04],[i,y-b*.20,z+.04]],q(1),'xX')}}
  const arm=(p,q,t)=>{const h=t/2;M.hull([[p[0],p[1]-h,p[2]-h],[q[0],q[1]-h,q[2]-h],[q[0],q[1]-h,q[2]+h],[p[0],p[1]-h,p[2]+h],[p[0],p[1]+h,p[2]-h],[q[0],q[1]+h,q[2]-h],[q[0],q[1]+h,q[2]+h],[p[0],p[1]+h,p[2]+h]],{uv:sw(M.ch,1)},near?'x':'xX')}
  // a plate: flat, corners 0..1 for the shader (part 4), front or back
  const card=(x0,x1,y0,y1,z,dz,back,g)=>{const n=[0,0,back?-1:1],P=(x,y,u,v)=>({p:[x,y,z+dz*(y-y0)],n,uv:[u,v,L]}),a=back?1:0;M.quad(P(x0,y0,a,0),P(x1,y0,1-a,0),P(x1,y1,1-a,1),P(x0,y1,a,1),{g:[g]})}
  const zf=y=>o.tub(0,y)[2],zr=y=>o.tub(1,y)[2]
  const D=PLATE[k];if(!far&&D){if(D[0])card(-.152,.152,D[0]-.076,D[0]+.076,k==5?F+.112:zf(D[0])+.014,0,0,4);if(D[1])card(-.152,.152,D[1]-.076,D[1]+.076,(k==7?-2.262:k==9?-1.342:zr(D[1]))-.012,0,1,4)}
  if(k==0||k==4)mirror(.930,1.005,1.86,.205,.130,.11);if(k==1||k==3)mirror(.955,1.140,1.86,.205,.150,.12);if(k==5)mirror(1.025,1.205,2.10,.22,.165,.13);if(k==2)mirror(1.065,1.30,2.50,.25,.20,.14);if(k==9)mirror(1.055,1.325,2.72,.26,.22,.14);if(k==6)mirror(1.12,1.46,3.52,.17,.30,.13)
  const ry=(x,z)=>o.roofY?o.roofY(x,z):o.H(x,z)
  if(k==3||k==4){const z=k==3?.62:.78,y=ry(0,z);const lampbox=(x0,x1,y0,y1,d0,d1,no)=>M.hull([[-x0,y+y0,z-d0],[x0,y+y0,z-d0],[x0,y+y0,z+d0],[-x0,y+y0,z+d0],[-x1,y+y1,z-d1],[x1,y+y1,z-d1],[x1,y+y1,z+d1],[-x1,y+y1,z+d1]],{...q(9),g:[7]},no,false)
    if(!far){M.box([0,y+.018,z],[.34,.05,.15],q(1),'XxZz',false);if(near){lampbox(.325,.335,.034,.052,.098,.106,'Y');lampbox(.335,.305,.052,.176,.106,.066,'yY');lampbox(.305,.285,.176,.192,.066,.048,'y')}else lampbox(.335,.300,.036,.190,.106,.060,'y');const f=near?[.106,.066,.052,.176]:[.106,.060,.036,.190],k0=(.064-f[2])/(f[3]-f[2]),k1=(f[1]-f[0])/(f[3]-f[2]);for(const b of[0,1])card(-.285,.285,y+.064,y+.166,z+(b?-1:1)*(f[0]+(.064-f[2])*k1+.002),(b?-1:1)*k1,b,5)}else M.box([0,y+.10,z],[.62,.18,.19],{...q(9),g:[7]},'YZz',false)}
  if(k==5){const z=.85,y=ry(0,z);if(!far)M.box([0,y+.02,z],[.9,.05,.16],q(1),near?'XxZz':'Zz',false);if(near){for(let i=0;i<4;i++)M.box([.075+i*.155,y+.085,z],[.150,.085,.24],q(i==0?12:i%2?14:15),'XxYZz')}else if(far)M.box([0,y+.085,z],[1.24,.085,.24],q(14),'YZz',false);else for(const[x,w,i]of[[.15,.30,14],[.46,.32,15]])M.box([x,y+.085,z],[w,.085,.24],q(i),'YZz')
    if(!far){M.box([.30,.68,F+.075],[.05,.58,.05],q(1),near?'XxZY':'XxZ');for(const y of[.935,.545])M.box([0,y,F+.08],[.95,.055,.05],q(1),near?'XxYyZ':'YZ',false);if(near)M.box([.30,.50,F+.02],[.05,.06,.12],q(1),'XxYy')}}
  if(near&&(k==1||k==3||k==5||k==2)){const w=S.wid/1.86*(k==3?.625:.605),a=k==2?1.45:1.0,b=k==2?-.70:-.36;M.box([w,ry(w*.97,(a+b)/2)+.026,(a+b)/2],[.030,.020,a-b],q(k==2?2:1),'XxY');for(const z of[a-.04,b+.04])M.box([w,ry(w*.97,z)+.012,z],[.028,.045,.10],q(1),'XxZz')}
  if(near&&(k<4||k==5||k==2)){const z=o.S.gt[o.n][1]+.28,y=ry(0,z);const d=ry(0,z-.08)-y,e=ry(0,z+.10)-y,a=.017,b=.006;M.hull([[-a,y+d-.01,z-.08],[a,y+d-.01,z-.08],[a*.5,y+e-.01,z+.10],[-a*.5,y+e-.01,z+.10],[-b,y+.062,z-.062],[b,y+.062,z-.062],[b,y+.056,z-.028],[-b,y+.056,z-.028]],q(0),'y',false)}
  if(near&&(k==2||k==9)){const a=k==2?2.75:3.1,b=k==2?.55:.62;M.box([S.wid/2-.045,.36,(a+b)/2],[.13,.045,a-b],q(1),'XYyZz')}
  if(k==9&&!far){const y0=.455,y1=.645,b=(a,z0,c,z1,g,t,i,no)=>M.hull([[a,g,z0],[c,g,z1],[c,g,z1+.13],[a,g,z0+.13],[a,t,z0+.012],[c,t,z1+.012],[c,t,z1+.13],[a,t,z0+.13]],q(i),no);if(!near)b(0,-1.342,.97,-1.27,y0,y1,2,'xZ');else{b(0,-1.342,.70,-1.330,y0,y1,2,'xXZ');b(.70,-1.330,.93,-1.265,y0,y1,2,'xXZ');b(.93,-1.265,1.00,-1.14,y0,y1,2,'xZ');b(.24,-1.312,.86,-1.262,y1-.01,y1+.012,1,'xXZy')}}
  if(k==7){const bx={uv:null};const x=1.18,y0=1.02,y1=3.40,z0=-2.13,z1=3.16,r=near?.035:0
    const f=(n,...P)=>{const C=P.map(p=>({p,n}));M.quad(...C,{})};for(const e of[1,-1])f([e,0,0],[e*x,y0,z0],[e*x,y1,z0],[e*x,y1,z1],[e*x,y0,z1]);f([0,1,0],[-x,y1,z0],[x,y1,z0],[x,y1,z1],[-x,y1,z1]);f([0,0,-1],[-x,y0,z0],[x,y0,z0],[x,y1,z0],[-x,y1,z0]);f([0,0,1],[-x,y0,z1],[x,y0,z1],[x,y1,z1],[-x,y1,z1]);const u=[[-x,y0,z0],[x,y0,z0],[x,y0,z1],[-x,y0,z1]].map(p=>({p,n:[0,-1,0]}));M.quad(...u,q(3))
    if(near){for(const y of[y0,y1])M.box([x,y,(z0+z1)/2],[.045,.075,z1-z0+.03],q(8),'XYy');for(const z of[z0,z1])M.box([x,(y0+y1)/2,z],[.045,y1-y0+.075,.06],q(8),'XZz');for(const y of[y0,y1])M.box([0,y,z0],[2*x,.075,.05],q(8),'zYy',false);M.box([0,y1,z1],[2*x,.075,.05],q(8),'ZYy',false)
      M.box([.80,.58,2.55],[.46,.42,.95],q(8),'XxYyZz');M.box([.72,.60,1.45],[.40,.36,.55],q(1),'XxYyZz');M.box([.80,.44,-.62],[.50,.52,.012],q(1),'Zz');M.box([0,.985,-2.17],[2.3,.07,.10],q(1),'XxYyz',false)}
    if(lv==1)M.box([.80,.58,2.55],[.46,.42,.95],q(8),'XZz');M.box([.42,.86,.55],[.10,.24,5.4],q(3),far?'X':'XyZz');M.box([0,.50,-2.20],[2.1,.11,.10],q(near?8:1),'XxYyz',false);if(!far){M.box([0,.80,-2.235],[.46,.34,.03],q(1),'Xxzy',false);M.box([.75,.75,-2.18],[.08,.45,.08],q(3),'Xxz');M.box([.95,.90,-2.20],[.38,.14,.05],{c:'rear'},'z');M.box([.95,.90,-2.195],[.38,.14,.05],q(3),'XxYy')}
    if(!far){M.box([1.19,1.70,4.86],[.11,.46,.17],q(1),near?'XxYyZz':'XxYZz');for(const y of near?[1.90,1.50]:[1.88])arm(o.tub(o.sz(4.60),y).map((v,i)=>i?v:v-.03),[1.17,y,4.86],near?.03:.05);if(near)M.box([1.19,1.70,4.772],[.085,.42,.01],q(2),'z')}}
  if(k==8){M.box([0,3.12,5.6],[1.75,.24,3.0],q(9),far?'XxY':'XxYZz',false);M.box([0,3.12,-.6],[1.75,.24,2.6],q(9),far?'XxY':'XxYZz',false);if(!far){M.box([1.39,2.0,9.56],[.10,.46,.22],q(1),near?'XxYyZz':'XxYZz');const e=o.tub(o.sx(1.13),2.44);arm([e[0]-.03,e[1],e[2]-.02],[1.39,2.34,9.56],near?.045:.06);if(near){M.box([1.39,2.27,9.56],[.045,.14,.045],q(1),'XxZz');M.box([1.39,2.0,9.445],[.085,.42,.01],q(2),'z')}
      card(-.92,.92,2.47,2.73,o.tub(0,2.47)[2]+.012,(o.tub(0,2.73)[2]-o.tub(0,2.47)[2])/.26,0,6);card(-.62,.62,2.50,2.72,o.tub(1,2.6)[2]-.016,0,1,6)
      const xs=-(o.tub(o.sz(7.8),2.52)[0]+.012),P=(z,y,u,v)=>({p:[xs,y,z],n:[-1,0,0],uv:[u,v,L]});M.quad(P(6.7,2.42,0,0),P(8.0,2.42,1,0),P(8.0,2.62,1,1),P(6.7,2.62,0,1),{g:[6]})}else{const z=o.tub(0,2.6)[2]+.02;M.box([0,2.6,z],[1.8,.24,.02],q(7),'Z',false)}}
}
const PLATE=[[.475,.765],[.50,.80],[.545,.955],[.55,.80],[.475,.765],[.545,.86],[.60,.70],[.56,.72],[.42,0],[.62,.55]]
// ---------- lettering: one sheet with letters, route signs, names, scrawls. DEC says what is painted where: rows of 3 places [z,y,w,h][rect], two on the sides, one on the back
const AH=1408,LT={};const VANS=[['Bright Spark','ELECTRIC','#16407e','#e8a013'],['Hudson & Sons','PLUMBING  HEATING','#8c1c16','#222'],['Five Petal Floral','WEDDINGS  EVENTS','#2c6b3c','#b23c6e'],['Lucky Duck','LAUNDRY & LINEN','#0c6f8c','#e8a013'],['Crumb & Crust','BAKERY  SINCE 1974','#5a3014','#a8571c'],['UPTOWN GLASS','WINDOWS  MIRRORS','#12304e','#4c93b8']],TRUX=[['GOOD EGG MOVERS','YOUR THINGS, HANDLED','#0f4c3a','#e5a81c'],['COLD FRONT','FRESH FISH DAILY','#11508e','#6fb7de'],['TALL ORDER','FURNITURE DELIVERY','#a32019','#2a2a2a'],['Nine Lives Linen','HOTEL & RESTAURANT','#4a2a6e','#8a6ab8'],['PAPER MOON','PRINTING  PAPER  BOXES','#1b1b1b','#c8452a'],['SLICE & SONS','PRODUCE','#2f6b1e','#d7641c']],ROUTE=['M3  UPTOWN','M7  DOWNTOWN','M15  HOUSTON ST','M14  CROSSTOWN','M101  HARLEM','M34  12 AV','M42  CROSSTOWN','M104  BROADWAY']
function letters(){const K=touch||weak?.5:1,c=document.createElement('canvas');c.width=2048*K;c.height=AH*K;const g=c.getContext('2d');g.scale(K,K);g.textAlign='center';g.textBaseline='middle';const F='"Helvetica Neue",Arial,"Liberation Sans",sans-serif'
  const put=(t,x,y,w,h,font,col)=>{g.font=font;const m=g.measureText(t).width,k=Math.min(1.25,w/m);g.save();g.translate(x,y);g.scale(k,1);g.fillStyle=col;g.fillText(t,0,h*.05);g.restore()}
  const AZ='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';for(let i=0;i<36;i++)put(AZ[i],i*56+28,40,46,72,'bold 78px '+F,'#fff')
  ROUTE.forEach((t,i)=>{const x=(i%4)*512,y=88+(i>>2)*72;g.fillStyle='#050505';g.fillRect(x,y,512,68);put(t,x+256,y+36,470,60,'bold 58px '+F,'#ffa21c');g.fillStyle='rgba(0,0,0,.45)';for(let a=0;a<512;a+=6)g.fillRect(x+a,y,2,68);for(let b=0;b<68;b+=6)g.fillRect(x,y+b,512,2)})
  let X=4,Y=240,H=0;const add=(w,h,f)=>{if(X+w+4>2048){X=4;Y+=H+6;H=0}const x=X,y=Y;g.save();g.translate(x,y);g.beginPath();g.rect(0,0,w,h);g.clip();f(w,h);g.restore();X+=w+6;H=Math.max(H,h);if(Y+H>AH)console.error('letters do not fit');return[(x+1)/2048,(y+1)/AH,(x+w-1)/2048,(y+h-1)/AH]}
  LT.taxi=add(420,84,(w,h)=>{put('NYC',88,h/2,160,h,'900 84px '+F,'#111');g.fillStyle='#111';g.beginPath();g.arc(222,h/2,38,0,7);g.fill();put('T',222,h/2,50,h,'900 60px '+F,'#f0b010');put('AXI',334,h/2,146,h,'900 84px '+F,'#111')})
  LT.check=add(420,28,(w,h)=>{g.fillStyle='#111';for(let i=0;i<30;i++)for(let j=0;j<2;j++)if((i+j)%2)g.fillRect(i*14,j*14,14,14)})
  LT.police=add(480,96,(w,h)=>put('POLICE',w/2,h/2,w-20,h,'900 98px '+F,'#10307c'))
  LT.badge=add(110,110,(w,h)=>{g.fillStyle='#10307c';g.beginPath();g.moveTo(55,4);g.lineTo(102,20);g.quadraticCurveTo(104,78,55,106);g.quadraticCurveTo(6,78,8,20);g.closePath();g.fill();g.strokeStyle='#d9b24a';g.lineWidth=5;g.stroke();g.fillStyle='#d9b24a';g.beginPath();for(let i=0;i<10;i++){const a=i*PI/5-PI/2,r=i%2?12:28;g.lineTo(55+Math.cos(a)*r,52+Math.sin(a)*r)}g.fill()})
  const FN=['italic 700 66px Georgia,"Times New Roman",serif','900 66px '+F,'italic 700 66px Georgia,serif','italic 900 66px '+F,'700 66px Georgia,serif','900 60px '+F]
  LT.van=VANS.map((v,i)=>add(500,136,(w,h)=>{put(v[0],w/2,44,w-16,80,FN[i],v[2]);g.fillStyle=v[3];g.fillRect(24,84,w-48,5);put(v[1],w/2,108,w-120,30,'800 27px '+F,v[2])}));LT.tel=[0,1,2].map(i=>add(300,40,(w,h)=>put('212-555-01'+(41+i*13),w/2,h/2,w-10,h,'800 40px '+F,'#1c2733')))
  LT.truck=TRUX.map((v,i)=>add(660,190,(w,h)=>{if(i==1||i==5){g.fillStyle=v[2];g.fillRect(0,18,w,112);put(v[0],w/2,76,w-50,100,'900 98px '+F,'#fff')}else put(v[0],w/2,72,w-16,110,(i==3?'italic 700 96px Georgia,serif':'900 92px '+F),v[2]);g.fillStyle=v[3];if(i!=1&&i!=5)g.fillRect(16,132,w-32,7);put(v[1],w/2,164,w-150,40,'800 36px '+F,v[3]=='#e5a81c'?v[2]:v[3])}))
  // scrawls: fat letters with an outline, thin quick names
  const fat=(t,c1,c2,tilt)=>add(430,190,(w,h)=>{g.translate(w/2,h/2);g.rotate(tilt);const n=t.length,s=(w-70)/n;g.lineJoin='round';for(const[lw,c]of[[34,c2],[22,'#f4f4f0'],[0,c1]])for(let i=0;i<n;i++){g.save();g.translate((i-(n-1)/2)*s,Math.sin(i*2.1)*9);g.rotate(Math.sin(i*1.7+n)*.13);g.scale(1.15,1.12);g.font='900 118px '+F;if(lw){g.strokeStyle=c;g.lineWidth=lw;g.strokeText(t[i],0,6)}else{const q=g.createLinearGradient(0,-50,0,50);q.addColorStop(0,c1);q.addColorStop(1,'#fff');g.fillStyle=q;g.fillText(t[i],0,6)}g.restore()}})
  const thin=(q,c)=>add(260,130,(w,h)=>{g.strokeStyle=c;g.lineWidth=6;g.lineCap='round';g.lineJoin='round';g.beginPath();q.forEach((p,i)=>i?g.quadraticCurveTo(p[2],p[3],p[0],p[1]):g.moveTo(p[0],p[1]));g.stroke();g.lineWidth=4;g.beginPath();g.moveTo(24,112);g.quadraticCurveTo(140,92,240,108);g.stroke()})
  LT.fat=[fat('KEMO','#e2407c','#1c1c22',-.05),fat('ZEB2','#36b0d8','#1a2a5c',.04),fat('OHNO','#f0b424','#5a1a12',-.03)];LT.thin=[thin([[20,30],[50,95,20,80],[74,34,66,90],[90,92,84,60],[128,40,96,20],[122,92,150,60],[164,42,130,40],[160,90,200,70],[214,36,170,110],[236,86,250,30]],'#1a1a1c'),thin([[30,86],[60,24,30,30],[84,90,90,20],[60,62,40,70],[120,40,120,70],[132,90,100,100],[176,30,170,60],[180,92,150,90],[232,48,220,120]],'#8c1420'),thin([[22,36],[96,30,60,26],[36,92,70,40],[110,86,70,100],[126,40,140,60],[150,90,120,96],[196,36,190,80],[226,90,170,80]],'#1d3c8c')]
  const t=new T.CanvasTexture(c);t.flipY=false;t.premultiplyAlpha=true;t.anisotropy=touch?4:8;t.colorSpace=T.NoColorSpace;t.wrapS=t.wrapT=T.ClampToEdgeWrapping;SK.uLet.value=t
  // rows of the table. 0 nothing, 1 taxi, 2 taxi sedan, 3 police, 4-9 vans, 10-15 trucks, 16-21 trucks with scrawls, 22-24 scrawls alone
  const O=[0,0,1,1],N=[0,0,0,0],part_=f=>{const[a,b,c,d]=LT.check;return[a,b,a+(c-a)*f,d]},r=[[O,N,O,N,O,N],[[1.42,.70,.86,.175],LT.taxi,[.70,.52,.46,.052],part_(.6),O,N],[[1.49,.60,.86,.17],LT.taxi,[.70,.42,.54,.05],part_(.7),O,N],[[1.87,1.0,.76,.13],LT.police,[.74,1.005,.17,.18],LT.badge,[0,1.045,.56,.10],LT.police]]
  LT.van.forEach((q,i)=>r.push([[-.02,1.86,1.95,.56],q,[-.02,.90,.95,.13],LT.tel[i%3],[.0,1.36,.01,.01],LT.tel[i%3]]));LT.truck.forEach((q,i)=>r.push([[.5,2.38,4.1,1.18],q,[1.6,1.36,1.3,.17],LT.tel[i%3],[0,2.55,1.75,.50],q]));LT.truck.forEach((q,i)=>r.push([[.7,2.72,3.0,.86],q,[-.55+(i%3)*.7,1.66,2.3,.98],LT.fat[i%3],[.1,1.85,1.6,.75],i%2?LT.fat[(i+1)%3]:LT.thin[i%3]]));for(let i=0;i<3;i++)r.push([[.6,1.75,2.7,1.15],LT.fat[i],[2.3,2.7,1.0,.5],LT.thin[i],[-.2,1.7,1.5,.72],LT.thin[(i+1)%3]])
  const d=new Float32Array(6*r.length*4);r.forEach((w,j)=>w.forEach((v,i)=>d.set(v,(j*6+i)*4)));const q=new T.DataTexture(d,6,r.length,T.RGBAFormat,T.FloatType);q.needsUpdate=true;SK.uDec.value=q}
const variant=(k,h)=>{const r=hash(h*17+11),c=hash(h*7+3);if(k==6&&c>=.88)return 0;return k==3?1:k==4?2:k==5?3:k==6?(r<.55?4+(r/.55*6|0):0):k==7?(r<.52?10+(r/.52*6|0):r<.72?16+((r-.52)/.2*6|0):r<.84?22+((r-.72)/.12*3|0):0):0}

// ---------- the look
// per kind: wheelbase, wheel radius, steering pivot | cabin half width, belt, roof, foot of the windscreen | driver's head z, y, back of the cabin, light let through by the rear side glass
const KT=SPEC.map((q,i)=>[q.base,q.rad,(i==7?2.06:q.wid)/2-.17,0]),CAB=[[.72,.94,1.38,2.0,1.10,1.18,-.35,.62],[.74,1.06,1.60,2.0,1.02,1.36,-.75,.30],[.82,1.20,1.84,2.75,1.52,1.53,-1.0,.10],[.74,1.06,1.62,2.0,1.02,1.37,-.75,.55],[.72,.94,1.38,2.0,1.10,1.18,-.35,.62],[.80,1.12,1.68,2.3,1.22,1.42,-.8,.18],[.86,1.26,2.35,3.7,2.72,1.82,2.2,.6],[.86,1.30,2.15,5.0,4.22,1.84,3.4,.6],[1.2,1.1,2.8,9.5,8.7,1.7,-2.2,1],[.80,1.24,1.82,3.0,2.05,1.55,.65,.22]]
const SK={uSkA:{value:null},uSkB:{value:null},uLet:{value:null},uDec:{value:null},uK:{value:KT.map(a=>new T.Vector4(...a))},uCa:{value:CAB.map(a=>new T.Vector4(...a.slice(0,4)))},uCb:{value:CAB.map(a=>new T.Vector4(...a.slice(4)))},uKs:{value:1}}
// the corners: turned wheels, steered wheels, nose down when braking. Bits in aI.z: 5 state, 6 variant, then the kind
const VERT=pull=>`${pull?'uniform highp sampler2D uMesh;uniform float uRow;':'attribute vec3 aV;attribute float aG;'}attribute vec4 aI,aC;uniform vec4 uK[10];
vec3 gP,gN,gV;float gG;vec4 gK;
void pull(){int k=(int(aI.z+.5)>>11)&15;gK=uK[k];
 ${pull?`int i=int(position.x+.5),y=k*int(uRow)+(i>>9),x=(i&511)*2;vec4 a=texelFetch(uMesh,ivec2(x,y),0),b=texelFetch(uMesh,ivec2(x+1,y),0);gP=a.xyz;gG=a.w;gV=b.xyz;int n=int(b.w);gN=vec3(float(n&255),float((n>>8)&255),float((n>>16)&255))/127.-1.;`:'gP=position;gN=normal.xyz;gV=aV;gG=aG;'}
 if(gG>1.5&&gG<3.5){float c=cos(aI.x),s=sin(aI.x),z=gG>2.5?gK.x:0.;vec2 p=gP.yz-vec2(gK.y,z);gP.yz=vec2(p.x*c-p.y*s+gK.y,p.y*c+p.x*s+z);gN.yz=vec2(gN.y*c-gN.z*s,gN.z*c+gN.y*s);if(gG>2.5){c=cos(aI.y);s=sin(aI.y);float x=sign(gP.x)*gK.z;p=gP.xz-vec2(x,z);gP.xz=vec2(p.x*c+p.y*s+x,p.y*c-p.x*s+z);gN.xz=vec2(gN.x*c+gN.z*s,gN.z*c-gN.x*s);}}
 else gP.y-=(gP.z-gK.x*.5)*aI.w;}
`
const VARY=`varying vec3 vT,vO,vL;varying float vG;flat varying vec4 vA,vS;flat varying vec4 vB;flat varying vec3 vD;
`,VB=`{int q=int(aI.z+.5),st=q&31;float off=(st&8)!=0?1.:0.,on=uNight*(1.-off),bl=step(.45,fract(uT*1.35+aC.w*7.));bool hz=(st&16)!=0;
 vT=gV;vO=gP;vL=gN;vG=gG;vA=aC;vS=vec4(on,on,(st&1)!=0?1.:0.,off);vB=vec4(((st&2)!=0||hz)?bl:0.,((st&4)!=0||hz)?bl:0.,float((q>>5)&63),float(q>>15)/15.);vD=vec3(instanceMatrix[2].x,instanceMatrix[2].z,float((q>>11)&15));}`
const FRAG=near=>`const float uNear=${near?'1.':'0.'};uniform mediump sampler2DArray uSkA,uSkB;uniform float uKs;uniform vec4 uCa[10],uCb[10];uniform highp sampler2D uDec;uniform sampler2D uLet;
// what a shiny panel mirrors: sky, the houses along the street, the road. f = the way the car points, so the street opens ahead and behind it
vec3 env(vec3 r,vec2 f,float op,float rw){float y=r.y,ay=abs(y);vec3 s=skyBase(vec3(r.x,ay,r.z));vec2 h=r.xz+vec2(1e-4,2e-4);float hl=length(h);
 s+=smoothstep(.5,.85,vn(r.xz/(ay+.25)*2.2))*.35*(1.-uNight);float al=abs(dot(h,f))/hl,az=atan(h.x,h.y)*7.,b1=floor(az),k1=h1(vec2(b1,3.)),k2=h1(vec2(floor(az*.47+.3),9.));
 float sil=mix(.66,.07,smoothstep(.50,.98,al))*(.55+.35*k1+.35*k2)*mix(1.,.45,op),hor=smoothstep(sil-.012-rw,sil+.03+rw,y);
 float lit=clamp(-dot(h/hl,uSun.xz)*1.6+.35,0.,1.);vec3 town=mix(vec3(.10,.085,.075),vec3(.36,.29,.23),fract(k1*7.3))*mix(.45,1.25,lit)*mix(1.,.10,uNight);
 float wx=abs(fract(az*4.)-.5),wy=abs(fract(y*15.+k1)-.5);town=mix(town,mix(vec3(.10,.13,.18),vec3(1.,.72,.38)*step(.55,h1(vec2(floor(az*4.),floor(y*15.+k1))))*.55,uNight),.42*(1.-smoothstep(.008,.03,rw))*(1.-smoothstep(.28,.36,wx))*(1.-smoothstep(.28,.36,wy))*smoothstep(.03,.06,y));
 vec3 road=mix(vec3(.205,.20,.195),vec3(.050,.040,.030),uNight);return mix(road*mix(1.,.72,(1.-smoothstep(-.8,0.,y))),mix(town,s,hor),smoothstep(-.02,.02,y));}
bool el(vec3 o,vec3 d,vec3 c,vec3 r,inout float t,inout vec3 n){vec3 p=(o-c)/r,q=d/r;float a=dot(q,q),b=dot(p,q),e=b*b-a*(dot(p,p)-1.);if(e<=0.)return false;float u=(-b-sqrt(e))/a;if(u<.0||u>t)return false;t=u;n=(p+q*u)/r;n/=max(length(n),1e-5);return true;}
// a cushion: a block whose front and back have rounded corners
bool pad(vec3 o,vec3 d,vec3 c,vec3 r,inout float t,inout vec3 n){vec3 p=(o-c)/r,q=d/r;q=vec3(abs(q.x)<1e-3?1e-3:q.x,abs(q.y)<1e-3?1e-3:q.y,abs(q.z)<1e-3?1e-3:q.z);vec3 a=(-sign(q)-p)/q;float u=max(a.x,max(a.y,a.z));vec3 b=(sign(q)-p)/q;if(u<0.||u>t||u>min(b.x,min(b.y,b.z)))return false;vec3 h=p+q*u;vec2 e=h.xy*h.xy;if(dot(e*e,vec2(1.))>1.25)return false;t=u;n=normalize((a.z>=u?vec3(0.,0.,-sign(q.z)):a.y>=u?vec3(0.,-sign(q.y),0.):vec3(-sign(q.x),0.,0.))+vec3(h.xy*h.xy*h.xy,0.)*.8+vec3(0.,1e-4,0.));return true;}
// n letters in a row: q across 0..1 and up 0..1; kinds of letter: 0 number, 1 letter
float glyph(float u,float v,float i,float isL,float sd,vec4 g){float h=h1(vec2(sd*977.+i*3.7,i+1.3)),c=isL>.5?10.+floor(h*25.99):floor(h*9.99);if(u<0.||u>1.||v<0.||v>1.)return 0.;return textureGrad(uLet,vec2((c+.06+u*.88)*56./2048.,(78.-v*74.)/${AH}.),g.xy,g.zw).a;}
// what is painted on the sides and the back
vec4 decal(int vr,vec3 o,vec3 n,vec3 ox,vec3 oy){vec4 c=vec4(0.);bool side=abs(n.x)>.55;if(!side&&n.z>-.55)return c;for(int j=side?0:2;j<(side?2:3);j++){vec4 p=texelFetch(uDec,ivec2(j*2,vr),0),q=texelFetch(uDec,ivec2(j*2+1,vr),0);if(q.z<=q.x)continue;float s=side?(o.x>0.?-1.:1.):-1.;vec2 u=vec2(((side?o.z:o.x)-p.x)/p.z*s+.5,.5-(o.y-p.y)/p.w);if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)continue;vec2 k=q.zw-q.xy;vec4 t=textureGrad(uLet,q.xy+u*k,vec2((side?ox.z:ox.x)/p.z*s,-ox.y/p.w)*k,vec2((side?oy.z:oy.x)/p.z*s,-oy.y/p.w)*k);c=c*(1.-t.a)+t;}return c;}
// somebody seen through a window, top of the head at 0: x = 1 clothes, 2 skin, 3 hair, 4 legs; y = light, darker towards the edges. tw: which way the face points
vec2 who(vec2 m,float wd,float tw){float x=m.x,y=m.y;vec2 h=vec2(x,y+.118)/vec2(.080,.118);float r=dot(h,h);if(r<1.){vec2 f=vec2(x-tw*.022,y+.142)/vec2(.066,.098);return vec2(dot(f,f)<1.?2.:3.,.62+.38*sqrt(1.-r));}
 if(abs(x)<.043&&y>-.33&&y<-.2)return vec2(2.,.55);float t=(y+.60)/.35,s=wd*(1.-.62*smoothstep(.62,1.,t)*smoothstep(.5,1.,t))*(1.-.10*smoothstep(0.,1.,-t));if(abs(t)<1.&&abs(x)<s){float e=x/s;return vec2(1.,(.45+.55*sqrt(1.-e*e))*(1.-.25*step(abs(abs(e)-.68),.05)*step(t,.45)));}
 if(y<=-.90&&abs(abs(x)-wd*.42)<wd*.36)return vec2(4.,.8);return vec2(0.);}
vec3 folk(vec2 w,float h){vec3 c;if(w.x<1.5){float k=fract(h*83.);c=k<.45?vec3(.035,.04,.055):k<.65?vec3(.10,.10,.11):k<.80?vec3(.045,.065,.12):k<.88?vec3(.20,.17,.13):k<.94?vec3(.17,.045,.04):vec3(.06,.10,.075);c*=.7+.6*fract(h*29.);}else if(w.x<2.5)c=mix(vec3(.13,.068,.040),vec3(.52,.335,.24),fract(h*31.));else if(w.x<3.5)c=mix(vec3(.020,.015,.012),vec3(.12,.075,.04),step(.72,fract(h*47.)));else c=vec3(.035,.04,.055);return c*w.y;}
// a bus from outside: ceiling lights, seats, people, poles, the far windows
vec3 busIn(vec3 o,vec3 d,vec3 dw,vec2 f,float op,float sd,float on){vec3 lo=vec3(-1.2,.42,-2.15),hi=vec3(1.2,2.55,9.30),di=vec3(abs(d.x)<1e-4?1e-4:d.x,abs(d.y)<1e-4?1e-4:d.y,abs(d.z)<1e-4?1e-4:d.z),tt=max((lo-o)/di,(hi-o)/di);float te=max(min(tt.x,min(tt.y,tt.z)),0.);vec3 E=o+d*te,c;float L=mix(.13*(1.-uNight)*mix(.6,1.,op)+.01,.62,on);
 if(tt.y<tt.x&&tt.y<tt.z){if(d.y>0.){c=vec3(.74,.75,.74)*L*.9;float s=step(abs(abs(E.x)-.60),.10)*step(.08,abs(fract(E.z/1.5)-.5)*2.);c=mix(c,vec3(1.,.95,.84)*mix(.55,2.6,on),s);}else c=vec3(.10,.10,.105)*L*(.8+.4*h1(floor(E.xz*9.)));}
 else if(tt.x<tt.z){float w=step(1.22,E.y)*step(E.y,2.30)*step(.06,.5-abs(fract((E.z+1.72)/1.36)-.5));vec3 ad=.34+.22*vec3(h1(vec2(floor(E.z/.7),1.)),h1(vec2(floor(E.z/.7),2.)),h1(vec2(floor(E.z/.7),3.)));c=mix(E.y>2.3?ad*L:vec3(.36,.38,.42)*L,env(dw,f,op,.02)*.72,w);}
 else c=d.z>0.?mix(vec3(.05)*L,env(dw,f,op,.02)*.7,step(1.15,E.y)):vec3(.16,.17,.2)*L;
 float s0=d.x>0.?1.:-1.;for(int j=0;j<4;j++){float x=j==0?.80:j==1?.36:j==2?-.36:-.80;x*=s0;bool pole=j==1||j==2;float t=(x-o.x)/di.x;if(t<.0||t>te)continue;vec3 P=o+d*t;if(P.z<-2.05||P.z>8.0||P.y<.42)continue;
  if(pole){float q=abs(fract(P.z/1.56+.2)-.5)*1.56;if(q<.018||abs(P.y-2.12)<.018)c=vec3(.75,.58,.10)*L*1.1;float a=floor(P.z/1.1),h=h1(vec2(a,sd*71.+float(j)));vec2 w=h>.76?who(vec2(fract(P.z/1.1)*1.1-.55+.12*(fract(h*17.)-.5),P.y-2.14+.24*fract(h*61.)),.185+.05*fract(h*13.),fract(h*7.)*2.-1.):vec2(0.);if(w.x>.5)c=folk(w,h)*L*(.75+.35*P.y/1.7);continue;}
  float a=floor(P.z/.78),z=fract(P.z/.78)*.78-.39,h=h1(vec2(a,sd*53.+float(j)));bool door=x<0.&&P.z>3.12&&P.z<4.9;if(door)continue;if(h<.42){vec2 w=who(vec2(z+.03,P.y-1.72+.12*fract(h*61.)),.165+.03*fract(h*19.),fract(h*23.)<.7?1.:-.6);if(w.x>.5)c=folk(w,h)*L*(.6+.45*P.y/1.4);}
  if(abs(z+.24)<.045&&P.y<1.36||z>-.26&&z<.20&&abs(P.y-.84)<.05)c=vec3(.06,.13,.34)*L*1.2;}
 if(d.z<0.||o.z>8.){float t=te;vec3 n;if(pad(o,d,vec3(.58,1.24,8.40),vec3(.24,.46,.06),t,n)||pad(o,d,vec3(.58,.78,8.60),vec3(.24,.38,.25),t,n))c=vec3(.05,.052,.06)*L*(.8+.5*n.y);if(el(o,d,vec3(.58,1.36,8.60),vec3(.23,.29,.13),t,n))c=vec3(.035,.05,.10)*L*(.75+.7*n.y+.3*abs(n.z));if(el(o,d,vec3(.58,1.61,8.60),vec3(.055,.10,.06),t,n))c=vec3(.30,.19,.13)*L*.7;if(el(o,d,vec3(.58,1.79,8.62),vec3(.080,.12,.10),t,n)){vec3 q=o+d*t-vec3(.58,1.79,8.62);c=mix(mix(vec3(.15,.08,.05),vec3(.42,.28,.2),fract(sd*41.)),vec3(.02,.016,.013),max(smoothstep(.04,.055,q.y),1.-smoothstep(-.01,.02,q.z-.2*q.y)))*L*(.8+.5*n.y+.3*abs(n.z));}if(el(o,d,vec3(0.,1.05,9.15),vec3(1.2,.12,.22),t,n))c=vec3(.03)*L;}
 return c;}
// through the glass: seats, driver, the windows on the far side
vec3 inside(vec3 o,vec3 d,vec3 dw,vec4 a,vec4 b,vec2 f,float op,float seed,float parked,float K){
 vec3 lo=vec3(-a.x,.3,b.z),hi=vec3(a.x,a.z+.03,a.w+.25);vec3 di=vec3(abs(d.x)<1e-4?1e-4:d.x,abs(d.y)<1e-4?1e-4:d.y,abs(d.z)<1e-4?1e-4:d.z);vec3 tt=max((lo-o)/di,(hi-o)/di);float te=max(min(tt.x,min(tt.y,tt.z)),0.);vec3 E=o+d*te;
 float day=1.-uNight,amb=mix(.018,.16*mix(.6,1.,op),day),tr=E.z>b.x-.12?.72:b.w;vec3 c=vec3(.10,.095,.09)*amb;
 float band=smoothstep(a.y,a.y+.03,E.y)*(1.-smoothstep(a.z-.09,a.z-.06,E.y)),w=0.;
 if(tt.x<=tt.y&&tt.x<=tt.z)w=band*smoothstep(b.z+.15,b.z+.25,E.z)*(1.-smoothstep(a.w-.35-(E.y-a.y)*1.3,a.w-.3-(E.y-a.y)*1.3,E.z))*smoothstep(.04,.06,abs(E.z-(b.x-.10)));else if(tt.z<tt.y)w=smoothstep(a.y,a.y+.04,E.y)*(1.-smoothstep(a.z-.12,a.z-.08,E.y))*(1.-smoothstep(a.x-.16,a.x-.10,abs(E.x)));
 if(K>5.5&&K<7.5&&d.z<0.)w*=step(tt.x,tt.z);c=mix(c,env(dw,f,op,.02)*tr,w);
 if(uNear<.5)return mix(c,vec3(.02)*amb,.35);
 float t=te;vec3 n=vec3(0.,1.,0.),h=vec3(.37,b.y,b.x);
 for(int i=0;i<2;i++){float x=i==0?h.x:-h.x;if(pad(o,d,vec3(x,h.y-.40,h.z-.21),vec3(.235,.32,.070),t,n)||pad(o,d,vec3(x,h.y-.005,h.z-.20),vec3(.125,.075,.045),t,n))c=vec3(.085,.08,.075)*amb*(1.1+.9*n.y);}
 if(b.z<b.x-1.2){if(pad(o,d,vec3(0.,h.y-.44,h.z-1.14),vec3(a.x*.92,.31,.09),t,n))c=vec3(.085,.08,.075)*amb*(1.1+.9*n.y);for(int i=0;i<2;i++)if(pad(o,d,vec3(i==0?h.x:-h.x,h.y-.075,h.z-1.16),vec3(.13,.07,.045),t,n))c=vec3(.085,.08,.075)*amb*(1.1+.9*n.y);}
 if(el(o,d,vec3(0.,a.y-.07,h.z+.86),vec3(a.x*1.05,.11,.34),t,n))c=vec3(.05)*amb*(1.+n.y);if(el(o,d,vec3(h.x,h.y-.30,h.z+.46),vec3(.185,.17,.035),t,n)){c=vec3(.04)*amb*(1.+n.y);}
 if(parked<.5){float r=fract(seed*37.7);vec3 cl=r<.4?vec3(.05,.055,.07):r<.6?vec3(.30,.31,.33):r<.8?vec3(.10,.14,.24):vec3(.28,.10,.07);if(K>4.5&&K<5.5)cl=vec3(.018,.024,.055);vec3 sk=mix(vec3(.20,.105,.062),vec3(.62,.40,.29),fract(seed*91.3)),hr=mix(vec3(.02,.016,.013),vec3(.16,.10,.05),step(.7,fract(seed*53.1)));
  if(el(o,d,h+vec3(0.,-.335,-.02),vec3(.235,.20,.125),t,n))c=cl*amb*(.9+.7*n.y+.3*n.z);
  if(el(o,d,h+vec3(-.02,-.40,.26),vec3(.27,.055,.20),t,n))c=cl*amb*(.9+.7*n.y);
  if(el(o,d,h+vec3(0.,-.13,-.01),vec3(.055,.09,.06),t,n))c=sk*amb*.8;
  if(el(o,d,h,vec3(.078,.118,.098),t,n)){vec3 q=o+d*t-h;c=mix(sk,hr,clamp(max(smoothstep(.045,.06,q.y),(1.-smoothstep(-.01,.02,q.z-.2*q.y))),0.,1.))*amb*(1.+.6*n.y+.35*n.z)*(1.-.5*(1.-smoothstep(.007,.016,abs(q.y-.012)))*smoothstep(.030,.045,q.z)*smoothstep(.008,.016,abs(q.x))*(1.-smoothstep(.046,.056,abs(q.x))));}
 }
 return c;}
`
const FB=lv=>`
 vec3 V=normalize(cameraPosition-vW),N=normalize(vNw);vec4 a=texture(uSkA,vT),b=texture(uSkB,vT);vec2 dx=dFdx(vT.xy),dy=dFdy(vT.xy),te=vec2(${SW}.,${SH}.)*uKs;float fw=max(length(dx*te),length(dy*te)),mg=clamp(1.1/max(fw,.02),1.,2.),spin=vG>1.5&&vG<3.5&&vT.x<${(R_.ex[0]-2)/SW}?vB.w:0.;
 if(spin>0.){vec3 q=vT+vec3(0.,${200/SH},0.);a=mix(a,textureGrad(uSkA,q,dx,dy)*vec4(.86,.86,.86,1.),spin);b=mix(b,textureGrad(uSkB,q,dx,dy),spin);}
 float paint=clamp((a.a-.5)*mg+.5,0.,1.),glass=clamp((b.r-.5)*mg+.5,0.,1.),li=clamp((b.b-.5)*mg+.5,0.,1.),metal=b.g*(1.-.8*spin),K=vD.z,op=clamp((open(vW)-.34)/.66,0.,1.);
 ${lv==0?`{vec3 sx=dFdx(vW),sy=dFdy(vW);float q1=max(1.,2.4/max(length(dx*te),1e-3)),q2=max(1.,2.4/max(length(dy*te),1e-3)),h1_=(texture(uSkB,vec3(vT.xy+dx*q1,vT.z)).a-b.a)/q1,h2_=(texture(uSkB,vec3(vT.xy+dy*q2,vT.z)).a-b.a)/q2;vec3 R1=cross(sy,N),R2=cross(N,sx);float det=dot(sx,R1);vec3 gr=sign(det)*(h1_*R1+h2_*R2)*.011*step(spin,.01);N=normalize(abs(det)*N*1.0001+N*1e-9-gr);}`:''}
 float nv=clamp(dot(N,V),0.,1.),f5=pow(1.-nv,5.),dark=step(.5,vG)*step(vG,1.5),whl=step(1.5,vG)*step(vG,3.5);
 vec3 gx=vec3(0.),ox=dFdx(vO),oy=dFdy(vO);float cd=0.;int vr=int(vB.z+.5);vec3 cp=clamp(a.rgb/max(.8*a.a,.04),0.,1.12),cn=clamp((a.rgb-.8*a.a)/max(1.-a.a,.06),0.,1.);vec3 col=mix(cn,cp*sqrt(vA.rgb*(.86+.2*nv)),paint);col*=col; // mixed as the eye sees it, so edges stay smooth close up

 // plates, roof lights, route signs, painted names
 if(vG>3.5){paint=0.;glass=0.;li=0.;metal=0.;vec2 q=vT.xy;float sd=vA.w;
  if(vG<4.5){bool old=fract(sd*17.3)<.3;col=old?vec3(.62,.38,.05):vec3(.66,.67,.68);vec3 ik=old?vec3(.02,.03,.10):vec3(.02,.05,.16);float u=(q.x-.075)/.85*7.5,i=u<3.?floor(u):floor(u-.5),w=u<3.?fract(u):fract(u-.5);vec4 g=vec4(dx.x*8.8*.88*56./2048.,-dx.y*1.72*74./${AH}.,dy.x*8.8*.88*56./2048.,-dy.y*1.72*74./${AH}.);if(u>0.&&u<7.5&&!(u>3.&&u<3.5))cd=glyph((w-.06)/.88,(q.y-.20)/.58,i,step(i,2.5),sd,g);col=mix(col,ik,cd);col=mix(col,ik,step(.86,q.y)*step(abs(q.x-.5),.25)*.6+step(q.y,.10)*.5);}
  else if(vG<5.5){float u=(q.x-.14)/.72*4.,i=floor(u);vec4 g=vec4(dx.x*5.55*.8*56./2048.,-dx.y*1.25*74./${AH}.,dy.x*5.55*.8*56./2048.,-dy.y*1.25*74./${AH}.);cd=u>0.&&u<4.?glyph((fract(u)-.1)/.8,(q.y-.10)/.80,i,step(abs(i-1.),.1),sd,g):0.;float on=step(fract(sd*7.7),.62)*(1.-vS.w);col=mix(vec3(.80,.78,.70),vec3(.01),cd);gx=mix(vec3(1.,.86,.50),vec3(.01),cd)*on*mix(.30,1.35,uNight);}
  else if(vG<6.5){float n=floor(sd*7.99);vec2 u=vec2(mod(n,4.)*512.+4.+q.x*504.,88.+floor(n/4.)*72.+66.-q.y*64.)/vec2(2048.,${AH}.);vec3 t=textureGrad(uLet,u,vec2(dx.x*504./2048.,-dx.y*64./${AH}.),vec2(dy.x*504./2048.,-dy.y*64./${AH}.)).rgb;col=vec3(.006);gx=t*t*(1.-vS.w)*mix(1.1,2.2,uNight);}
  else {float on=step(fract(sd*7.7),.62)*(1.-vS.w);col=vec3(.80,.78,.70);gx=vec3(1.,.86,.52)*on*mix(.10,.55,uNight);}
 }else if(vr>0&&vG<.5){vec4 t=decal(vr,vO,vL,ox,oy);float z=1.-max(glass,li);t*=z;col=col*(1.-t.a)+t.rgb*t.rgb/max(t.a,.02);
  if(vr<3&&abs(vL.x)>.6){float s=vO.x>0.?-1.:1.,u=((vO.z+.62)/.36*s+.5)*4.;float y=(vO.y-(vr==1?.60:.70))/.10,i=floor(u);vec4 g=vec4(ox.z*s/.09*.88*56./2048.,-ox.y*10.*74./${AH}.,oy.z*s/.09*.88*56./2048.,-oy.y*10.*74./${AH}.);if(u>0.&&u<4.&&y>0.&&y<1.)col=mix(col,vec3(.012),glyph((fract(u)-.06)/.88,y,i,step(abs(i-1.),.1),vA.w,g));}}
 float low=(1.-smoothstep(.12,.75,vO.y)),dn=vn(vec2(vO.z*2.3,vO.y*5.+vA.w*90.)+vO.x);col=mix(col,vec3(.155,.14,.12),(1.-glass)*(1.-li)*low*low*(.12+.45*dn)*(1.-dark)*mix(.45,.75,paint));
 float sheen=max(paint,max(glass,li)),k=mix(mix(.010+.16*f5,.045+.955*f5,sheen),.18+.70*metal,smoothstep(.10,.32,metal))*(1.-dark);
 vec3 r=reflect(-V,N);float rw=min(max(length(dFdx(r)),length(dFdy(r))),.3);vec3 e=env(r,vD.xy,op,rw);float cav=mix(1.,smoothstep(-.05,.5,vO.y),.6);
 ao=mix(open(vW),1.,.0)*mix(1.,.45,low)*mix(1.,.55,(1.-smoothstep(-.7,.2,N.y)));if(dark>.5){ao*=.35;col*=.6;}
 vec3 tr=vec3(.004);if(glass>.01){vec3 dw=-V;${lv<2?`float c=vD.y,s=vD.x;vec3 d=vec3(dw.x*c-dw.z*s,dw.y,dw.x*s+dw.z*c);if(K>7.5&&K<8.5)tr=busIn(vO,d,dw,vD.xy,op,vA.w,vS.x)*.82;else{vec4 ca=uCa[int(K+.5)],cb=uCb[int(K+.5)];float rear=1.-smoothstep(cb.x-.16,cb.x-.10,vO.z);tr=inside(vO,d,dw,ca,cb,vD.xy,op,vA.w,vS.w,K)*mix(.80,cb.w,rear*step(.5,abs(vL.x)));}`:`tr=mix(vec3(.030,.031,.033),vec3(.003),uNight);if(K>7.5&&K<8.5)tr=mix(tr+.02,vec3(.62,.57,.47)*mix(.13,.34,smoothstep(1.85,2.15,vO.y))*(.55+.6*h1(vec2(floor(vO.z/.78),vA.w*50.))),vS.x);`}}
 col=mix(col,vec3(.004),glass);glow=e*k*cav*mix(1.,.86,whl)+tr*glass*(1.-k);
 glow+=gx;float am=clamp(2.*(a.g-a.b),0.,1.),rd=clamp(a.r-2.*a.g+a.b,0.,1.),sd=vO.x>0.?vB.x:vB.y;
 float fr=step(.8,vO.z);glow+=li*(fr*a.b*vS.x*vec3(1.,.95,.86)*3.4+(1.-fr)*rd*(vS.y*.22+vS.z*mix(.85,.42,uNight))*vec3(1.,.012,.006)+am*sd*vec3(1.,.27,.006)*2.5);
 spk=k*sheen;col*=mix(1.,.34+.66*vS.x,li*a.b);diffuseColor.rgb=col;`
// the material: our own colour code inside the lit material, corners moved before the lights see them, a hard glint of the sun where the sun really reaches
function skin(key,near,pull,extra){const o={key:'fleet'+key,vh:VERT(pull)+VARY+'uniform float uNight,uT;\n',vb:VB,fh:VARY+FRAG(near==0)+'float spk;\n',fb:FB(near)},m=mat(o),f=m.onBeforeCompile;
  m.onBeforeCompile=s=>{f(s);Object.assign(s.uniforms,SK,extra||{});s.vertexShader=s.vertexShader.replace('#include <beginnormal_vertex>','pull();vec3 objectNormal=gN;').replace('#include <begin_vertex>','vec3 transformed=gP;')
    s.fragmentShader=s.fragmentShader.replace('reflectedLight.indirectDiffuse*=ao;',`reflectedLight.indirectDiffuse*=ao;{vec3 V=normalize(cameraPosition-vW),N=normalize(vNw);float ns=max(dot(N,uSun),0.),g=max(dot(reflect(-V,N),uSun),0.),vis=clamp(dot(reflectedLight.directDiffuse,vec3(1.))/max(dot(diffuseColor.rgb,vec3(1.))*ns*${'1.35'},1e-4),0.,1.)*step(.02,ns);totalEmissiveRadiance+=0.*g;reflectedLight.directSpecular+=uSunC*vis*(spk*pow(g,1400.)*160.+(spk*.5+.004)*pow(g,90.)*2.5)*(1.-uNight);}`).replace('reflectedLight.indirectDiffuse + totalEmissiveRadiance','reflectedLight.indirectDiffuse + reflectedLight.directSpecular + totalEmissiveRadiance')};return m}

// ---------- everything is made once
const G={near:[],info:{}}
function build(k,lv){const o=G.sh[k]??=shape(SPEC[k]),M=new Mesh(new Chart(k,o)),S=SPEC[k];body(o,M,lv);const xo=o.w-(lv==2?-.012:S.tin??.04);for(const z of[0,S.base])wheel(M,o,z,k==7&&!z?1.12:xo,lv,k==7&&!z?.50:k==8&&!z?.55:.225,z>0);parts(k,o,M,lv);return M}
async function sheets(){const K=touch||weak?.5:1,W=SW*K,H=SH*K,n=10,A=new Uint8Array(W*H*4*n),B=new Uint8Array(W*H*4*n);SK.uKs.value=K
  for(let k=0;k<10;k++){const j=k==4?8:k,p=new Pen(j,G.sh[j]??=shape(SPEC[j]),K);DRAW[k](p,G.sh[j]);const D=p.x.map(g=>g.getImageData(0,0,W,H).data),q=k*W*H*4;for(let i=0;i<W*H*4;i+=4){A[q+i]=D[0][i];A[q+i+1]=D[0][i+1];A[q+i+2]=D[0][i+2];A[q+i+3]=D[2][i];B[q+i]=D[1][i];B[q+i+1]=D[1][i+1];B[q+i+2]=D[1][i+2];B[q+i+3]=D[2][i+1]}for(const g of p.x)g.canvas.width=1;await nap()}
  [['uSkA',A],['uSkB',B]].forEach(([u,d])=>{const t=new T.DataArrayTexture(d,W,H,n);t.format=T.RGBAFormat;t.type=T.UnsignedByteType;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.anisotropy=touch?4:8;t.needsUpdate=true;t.onUpdate=()=>{t.image={width:W,height:H,depth:n,data:null};t.onUpdate=null};SK[u].value=t})}
// all kinds of one level in one float texture, corners read by number
function pulled(Ms){const n=Math.max(...Ms.map(m=>m.I.length)),row=Math.ceil(n/512),d=new Float32Array(1024*row*10*4);Ms.forEach((m,k)=>m.I.forEach((j,i)=>{const q=((k*row+(i>>9))*1024+(i&511)*2)*4,b=a=>Math.round((a+1)*127)&255;d[q]=m.P[j*3];d[q+1]=m.P[j*3+1];d[q+2]=m.P[j*3+2];d[q+3]=m.G[j];d[q+4]=m.V[j*3];d[q+5]=m.V[j*3+1];d[q+6]=m.V[j*3+2];d[q+7]=b(m.N[j*3])+b(m.N[j*3+1])*256+b(m.N[j*3+2])*65536}))
  const t=new T.DataTexture(d,1024,row*10,T.RGBAFormat,T.FloatType);t.needsUpdate=true;const p=new Float32Array(n*3);for(let i=0;i<n;i++)p[i*3]=i;const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));return{g,u:{uMesh:{value:t},uRow:{value:row}}}}
let going;export const fleet=()=>going??=make();async function make(){const t0=performance.now();G.sh=[]
  const near=[],mid=[],far=[];for(let k=0;k<10;k++){near.push(build(k,0));mid.push(build(k,1));far.push(build(k,2));await nap()}
  G.info.tris=NAME.map((n,k)=>[n,near[k].tris,mid[k].tris,far[k].tris]);const t1=performance.now();await sheets();G.info.ms=[t1-t0,performance.now()-t1]
  G.near=near.map(m=>m.geo());G.mid=pulled(mid);G.far=pulled(far);LAMPS.forEach((l,k)=>{const o=G.sh[k],h=FX.uHe.value[k],t=FX.uTa.value[k];h.z=o.tub(o.sx(l[0]),l[1])[2];if(k!=7)t.z=o.tub(o.sx(l[3],1),l[4])[2]});letters();G.gDark=planes([[(a,b)=>[a,0,-b]]]);G.gPool=planes([[(a,b)=>[a,0,-b]],[(a,b)=>[a,1,-b]]]);G.gHalo=planes([0,1,2,3].map(i=>[(a,b)=>[a,b,i]]));G.mDark=DARK();G.mPool=POOL();G.mHalo=HALO();for(const[n,g]of[['mShade',G.mid],['mShadeF',G.far]]){const m=G[n]=shadowMat({key:'fleet',vh:VERT(1),skin:'pull();p=gP;'});m.uniforms.uK=SK.uK;Object.assign(m.uniforms,g.u)}G.mNear=skin('N',0,0);G.mMid=skin('M',1,1,G.mid.u);G.mFar=skin('F',2,1,G.far.u)
  for(const m of[G.mNear,G.mMid,G.mFar,G.mShade,G.mShadeF])begin(m,1,{each:'aI aC',normal:[Int8Array,4,true]});for(const m of[G.mDark,G.mPool,G.mHalo])begin(m,0,{each:'iP iR'})
}
// ---------- flat things on the road and halos: the soft dark under every vehicle, the pool of the headlamps, a red one behind, points of light seen from far away
// where the lamps are: head x,y,z, tail x,y,z
const LAMPS=[[.66,.64,3.72,.66,.85,-1.08],[.62,.865,3.55,.72,.92,-.99],[.78,.92,4.26,.88,1.02,-1.14],[.66,.905,3.55,.72,.93,-.98],[.66,.64,3.72,.66,.85,-1.08],[.70,.935,3.90,.76,.96,-1.07],[.70,.90,4.66,.97,1.10,-1.19],[.73,.89,5.26,1.0,.90,-2.26],[.95,.72,9.60,1.15,1.28,-2.45],[.76,.94,4.57,.90,1.10,-1.25]]
const FX={uBox:{value:KINDS.map(k=>new T.Vector4(k.front,k.rear,k.wid/2,0))},uHe:{value:LAMPS.map(l=>new T.Vector3(...l.slice(0,3)))},uTa:{value:LAMPS.map(l=>new T.Vector3(...l.slice(3)))},uPx:{value:.001}}
const flatMat=(vs,fs,o)=>{const m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{...FX,uNight:U.uNight,uT:U.uT},vertexShader:'attribute vec4 iP,iR;uniform vec4 uBox[10];uniform vec3 uHe[10],uTa[10];uniform float uPx,uNight,uT;varying vec2 q;flat varying vec4 vC;'+vs,fragmentShader:'varying vec2 q;flat varying vec4 vC;uniform float uNight;'+fs,...o});return m}
const OFF={polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4}
const DARK=()=>flatMat(`void main(){vec4 b=uBox[int(iP.w+.5)];vec2 h=vec2(b.z,(b.x+b.y)*.5);q=position.xz*(h+.55);vC=vec4(h,0.,0.);vec2 p=q+vec2(0.,(b.x-b.y)*.5);vec3 w=vec3(iP.x+p.x*iR.y+p.y*iR.x,iP.y+.028,iP.z-p.x*iR.x+p.y*iR.y);float d=distance(w,cameraPosition);w.y+=d*.0002;vC.z=1.-smoothstep(260.,420.,d);gl_Position=vC.z>0.?projectionMatrix*viewMatrix*vec4(w,1.):vec4(2.,2.,2.,1.);}`,
  `void main(){vec2 d=abs(q)-vC.xy+.42;float s=length(max(d,0.))+min(max(d.x,d.y),0.)-.42;float a=1.-smoothstep(-.42,.50,s);a=a*a*(3.-2.*a);gl_FragColor=vec4(.004,.005,.008,a*.86*vC.z);}`,OFF)
// lamps on the road make the road brighter instead of white: what is there times one and a bit
const POOL=()=>flatMat(`void main(){int k=int(iP.w+.5);vec4 b=uBox[k];float f=position.y;vec2 p;if(f<.5){q=position.xz;p=vec2(q.x*(3.3+2.6*(q.y*.5+.5)),b.x+7.2+q.y*7.6);}else{q=position.xz;p=vec2(q.x*(b.z+1.),-b.y-.8+q.y*2.1);}bool br=mod(iR.z,2.)>.5;vC=vec4(f,f<.5?1.:br?1.:.40,f<.5?uHe[k].x:uTa[k].x,b.z+1.);vec3 w=vec3(iP.x+p.x*iR.y+p.y*iR.x,iP.y+.036,iP.z-p.x*iR.x+p.y*iR.y);w.y+=distance(w,cameraPosition)*.0002;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
  `void main(){float a;vec3 c;if(vC.x<.5){float y=q.y*.5+.5,x=q.x*(3.3+2.6*y);float w=.55+y*2.6,l=x-vC.z,r=x+vC.z;a=(exp(-l*l/(w*w))+exp(-r*r/(w*w)))*.34*smoothstep(0.,.10,y)*(1.-smoothstep(.25,1.,y))*(1.-smoothstep(.75,1.,abs(q.x)));c=vec3(1.,.95,.84)*1.0;}else{float s=.8-q.y*2.1,x=q.x*vC.w,w=.50+.30*max(s,0.),l=x-vC.z,r=x+vC.z;a=(exp(-l*l/(w*w))+exp(-r*r/(w*w)))*smoothstep(-.9,.1,s)*(1.-smoothstep(.2,2.8,s))*(1.-smoothstep(.75,1.,abs(q.x)))*vC.y;c=vec3(.26,.013,.009);}gl_FragColor=vec4(c*a,1.);}`,{...OFF,blending:T.CustomBlending,blendSrc:T.DstColorFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
const HALO=()=>flatMat(`void main(){int k=int(iP.w+.5);float i=position.z,sd=mod(i,2.)<.5?1.:-1.;bool tail=i>1.5;vec3 l=tail?uTa[k]:uHe[k];l.x*=sd;l.z+=tail?-.03:.03;vec3 w=vec3(iP.x+l.x*iR.y+l.z*iR.x,iP.y+l.y,iP.z-l.x*iR.x+l.z*iR.y);vec3 v=cameraPosition-w;float d=length(v);v/=max(d,.01);float f=dot(v,vec3(iR.x,0.,iR.y))*(tail?-1.:1.);float br=mod(iR.z,2.);
  float px=d*uPx,on=smoothstep(.02,.30,f),s=tail?(br>.5?.50:.34):.34+.50*pow(max(f,0.),12.);s=max(s,px*(tail?2.7:3.5));float e=(tail?(br>.5?1.:.72):.62+.6*pow(max(f,0.),20.))*on*mix(1.,.6,smoothstep(500.,2500.,d))*smoothstep(1.2,3.5,d);
  vC=vec4((tail?vec3(1.,.05,.02):vec3(1.,.93,.80))*e,0.);q=position.xy;vec4 c=viewMatrix*vec4(w+v*min(.30,d*.3),1.);c.xy+=q*s;gl_Position=e>.005?projectionMatrix*c:vec4(2.,2.,2.,1.);}`,
  `void main(){float r=length(q);float a=pow(max(1.-r,0.),2.6)*.42+(1.-smoothstep(.08,.34,r))*.75;gl_FragColor=vec4(vC.rgb*a,1.);}`,{blending:T.AdditiveBlending})
const planes=n=>{const P=[],I=[];for(const[f,l]of n){const i=P.length/3;for(const[a,b]of[[-1,-1],[1,-1],[1,1],[-1,1]])P.push(...f(a,b,l));I.push(i,i+1,i+2,i,i+2,i+3)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setIndex(I);return g}

// colours of the street, linear
const L3=(r,g,b)=>[r,g,b].map(v=>Math.pow(v/255,2.2)),PAL=[[30,[L3(14,14,16),L3(18,19,23),L3(26,26,29)]],[24,[L3(224,225,226),L3(215,217,218),L3(225,222,213)]],[32,[L3(168,172,176),L3(128,132,137),L3(88,92,97),L3(190,193,196),L3(66,69,73)]],[6,[L3(24,44,92),L3(40,78,130),L3(18,28,56)]],[5,[L3(122,16,20),L3(160,24,22),L3(88,14,20)]],[3,[L3(72,82,66),L3(120,104,82),L3(56,44,38)]]]
function paint(k,h,o){let r=hash(h*7+3)*100;const q=hash(h*13+5);if(k==3||k==4)return L3(246,176,8);if(k==5)return L3(226,227,228);if(k==8)return L3(22,62,140);if(k==2){if(r<82)return L3(13,13,15);r=(r-82)/.18}if(k==6)return r<72?L3(221,222,222):r<88?L3(150,154,158):r<94?L3(36,38,42):L3(40,66,110);if(k==7)return r<78?L3(230,231,230):r<88?L3(178,30,28):L3(34,60,110);let s=0;for(const[w,c]of PAL){s+=w;if(r<s)return c[q*c.length|0]}return PAL[0][1][0]}
const NS=2048,TC=new Float32Array(NS*10*4),TV=new Float32Array(NS*10);let tc=0;function table(){if(tc)return;tc=1;for(let k=0;k<10;k++)for(let i=0;i<NS;i++){const c=paint(k,i+k*NS);TC.set(c,(k*NS+i)*4);TC[(k*NS+i)*4+3]=hash(i*31+k);TV[k*NS+i]=k*2048+variant(k,i+k*NS)*32}}
// the colour of a vehicle, for those that are only a painted dot far away
export const tint=(k,seed)=>{table();const i=(k*NS+(seed&(NS-1)))*4;return k==7?[.55,.55,.54]:k==8?[.55,.56,.57]:[TC[i],TC[i+1],TC[i+2]]}
const V2=new T.Vector2();function fill(L,e,x,y,z,s,c,wheel,steer,state,pitch,blur){const i=L.n++,m=L.M,p=i*16,q=i*4,I=L.I,C=L.C,t=e*4;m[p]=c;m[p+1]=0;m[p+2]=-s;m[p+4]=0;m[p+5]=1;m[p+6]=0;m[p+8]=s;m[p+9]=0;m[p+10]=c;m[p+12]=x;m[p+13]=y;m[p+14]=z;m[p+15]=1;I[q]=wheel;I[q+1]=steer;I[q+2]=TV[e]+(state&31)+blur*32768;I[q+3]=pitch;C[q]=TC[t];C[q+1]=TC[t+1];C[q+2]=TC[t+2];C[q+3]=TC[t+3]}
export function layer(cap={},o={}){table();const cN=cap.near??60,cM=cap.mid??300,cF=cap.far??3000,rN=(o.near??(touch?20:32))**2,rM=(o.mid??(touch?80:130))**2,X=new T.Matrix4()
  const mk=(geo,m,n)=>{const g=new T.InstancedBufferGeometry();g.index=geo.index;for(const k in geo.attributes)g.setAttribute(k,geo.attributes[k]);const I=new T.InstancedBufferAttribute(new Float32Array(n*4),4),C=new T.InstancedBufferAttribute(new Float32Array(n*4),4);I.setUsage(T.DynamicDrawUsage);C.setUsage(T.DynamicDrawUsage);g.setAttribute('aI',I);g.setAttribute('aC',C);const q=new T.InstancedMesh(g,m,n);q.instanceMatrix.setUsage(T.DynamicDrawUsage);q.count=0;q.visible=false;q.frustumCulled=false;q.castShadow=false;q.receiveShadow=true;scene.add(q);return{q,n:0,cap:n,M:q.instanceMatrix.array,I:I.array,C:C.array,at:[[q.instanceMatrix,16],[I,4],[C,4]]}}
  const N=G.near.map(g=>mk(g,G.mNear,cN)),Mi=mk(G.mid.g,G.mMid,cM),Fa=mk(G.far.g,G.mFar,cF),all=[...N,Mi,Fa];let cx=0,cy=0,cz=0,nn=0,nt=false,px=0;const cS=o.shadow??(touch?90:220),rS=(o.shade??(touch?55:115))**2,cA=cN+cM+cF,cP=o.pools??(touch?24:60),rP=75*75,Sh=mk(G.mid.g,G.mShade,Math.min(cS,96)),Sf=mk(G.far.g,G.mShadeF,cS),W0=new Float64Array(65536),W1=new Float32Array(65536);for(const L of[Sh,Sf]){L.q.renderOrder=-3;all.push(L)} // W0, W1: how fast the wheels of a vehicle turn from picture to picture
  const fl=(geo,m,n,ord)=>{const g=new T.InstancedBufferGeometry();g.index=geo.index;g.setAttribute('position',geo.attributes.position);const P=new T.InstancedBufferAttribute(new Float32Array(n*4),4),Q=new T.InstancedBufferAttribute(new Float32Array(n*4),4);P.setUsage(T.DynamicDrawUsage);Q.setUsage(T.DynamicDrawUsage);g.setAttribute('iP',P);g.setAttribute('iR',Q);g.instanceCount=0;const q=new T.Mesh(g,m);q.frustumCulled=false;q.visible=false;q.renderOrder=ord;scene.add(q);return{q,g,n:0,cap:n,P:P.array,Q:Q.array,at:[[P,4],[Q,4]]}},Dk=fl(G.gDark,G.mDark,cA,-4),Po=fl(G.gPool,G.mPool,cP,-2),Ha=fl(G.gHalo,G.mHalo,cA,5),flats=[Dk,Po,Ha]
  const spot=(L,k,x,y,z,s,c,st)=>{if(L.n>=L.cap)return;const i=L.n++*4,P=L.P,Q=L.Q;P[i]=x;P[i+1]=y;P[i+2]=z;P[i+3]=k;Q[i]=s;Q[i+1]=c;Q[i+2]=st;Q[i+3]=0}
  return{all,flats,begin(x,y,z){cx=x;cy=y;cz=z;nn=0;nt=U.uNight.value>.5;Dk.n=Po.n=Ha.n=0;R.getDrawingBufferSize(V2);FX.uPx.value=2/(cam.projectionMatrix.elements[5]*Math.max(V2.y,1))*Math.max(1,R.getPixelRatio()*.8);for(let i=0;i<all.length;i++)all[i].n=0},
    put(k,seed,x,y,z,yaw,wheel,steer,state,pitch=0){const s=Math.sin(yaw),c=Math.cos(yaw),K=KT[k][0]*.5,dx=x+s*K-cx,dy=y-cy,dz=z+c*K-cz,d=dx*dx+dy*dy+dz*dz;let L=Fa;if(d<rN&&nn<cN){L=N[k];nn++}else if(d<rM&&Mi.n<cM)L=Mi;else if(Fa.n>=cF)return
      const e=k*NS+(seed&(NS-1));let bl=0;if(d<rM&&!(state&8)){const h=(Math.imul(seed,-1640531535)>>>16)+k*977&65535,q=Math.abs(wheel-W0[h]);W0[h]=wheel;if(q<4)W1[h]+=(clamp((q-.12)/.34,0,1)-W1[h])*.3;bl=W1[h]*15+.4|0}wheel-=Math.floor(wheel/6.283185307179586)*6.283185307179586
      fill(L,e,x,y,z,s,c,wheel,steer,state,pitch,bl);if(d<rS){const q=d<1225&&Sh.n<Sh.cap?Sh:Sf;if(q.n<q.cap)fill(q,e,x,y,z,s,c,wheel,steer,state,pitch,0)}if(d<17.6e4)spot(Dk,k,x,y,z,s,c,state)
      if(nt&&!(state&8)){spot(Ha,k,x,y,z,s,c,state);if(d<rP)spot(Po,k,x,y,z,s,c,state)}},
    end(){for(const L of all){const q=L.q;q.count=L.n;q.visible=L.n>0;if(L.n)for(const[a,s]of L.at){a.clearUpdateRanges();a.addUpdateRange(0,L.n*s);a.needsUpdate=true}}for(const L of flats){L.g.instanceCount=L.n;L.q.visible=L.n>0;if(L.n)for(const[a,s]of L.at){a.clearUpdateRanges();a.addUpdateRange(0,L.n*s);a.needsUpdate=true}}}}
}
export const LAB={shape,SPEC,Mesh,Chart,body,wheel,Pen,DRAW,G,SK}
