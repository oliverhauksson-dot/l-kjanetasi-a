// The traffic around you: every car keeps its lane, its distance and its speed, stops at red, gives way, changes lanes and turns.
// Only arithmetic in here, no drawing, so that it can also be tested without a browser. All positions are map metres: x east, y north.
const hyp=(a,b)=>Math.sqrt(a*a+b*b)
export const rnd=(a=>()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296})(20261223)
const NONE=65535,bit=(a,i)=>a[i>>3]>>(7-(i&7))&1,clamp=(x,a,b)=>x<a?a:x>b?b:x
const SHARE=[.20,.25,.12,.155,.05,.012,.085,.05,0,.035] // sedan, suv, big suv, taxi suv, taxi sedan, police, van, truck, bus, pickup
// the lanes have gaps where one can simply drive on over free asphalt: N.join tells which end goes on to which start.
// A fourth entry says by hand how to drive there (Columbus Circle): {w how often, v speed, room, m:{lane:[lane there, metres into that street, points on the way]}}.
// N.cut: turns nobody takes
function joined(N){const m=new Map();for(const[a,b,k,V]of N.join||[]){const l=m.get(a);l?l.push([b,k,V]):m.set(a,[[b,k,V]])}const cn=N.cn.slice(),ct=[],ck=[],cv=[],no=new Set((N.cut||[]).map(([a,b])=>a+'>'+b));let c=0;for(let e=0;e<cn.length;e++){for(let k=0;k<N.cn[e];k++,c++){if(no.size&&no.has(e+'>'+N.ct[c])){cn[e]--;continue}ct.push(N.ct[c]);ck.push(N.ck[c])}for(const j of m.get(e)||[]){if(j[2])cv[ct.length]=j[2];ct.push(j[0]);ck.push(j[1]);cn[e]++}}return{...N,cn,cv,ct:N.ct.constructor.from(ct),ck:N.ck.constructor.from(ck)}}
export function makeTraffic(D,N,KINDS,o={}){N=joined(N)
  const NP=D.ln.length,NL=NP*2,q0=new Uint32Array(NP+1),Len=new Float32Array(NP),cum=new Float32Array(D.lx.length),mid=new Float32Array(NP*2),NN=new Uint8Array(NP),TWO=new Uint8Array(NP),BUS=new Uint8Array(NP),BK=new Uint8Array(NP),HW=new Uint8Array(NP),PK=new Uint8Array(NP),VM=new Float32Array(NP),WID=new Float32Array(NP)
  // where the front of a car stops, metres before the end of its street: just behind the stop line
  const SL=new Float32Array(NL).fill(1.9);if(D.sl)for(let e=0;e<NL;e++){const z=D.sl[e&1?e>>1:NP+(e>>1)];if(z)SL[e]=Math.max(.6,z/(z&1?5:10)-8+.85)}
  for(let i=0,q=0;i<NP;i++){q0[i]=q;const n=D.ln[i];let l=0,px=0,py=0,w=0;for(let j=0;j<n;j++){const a=q+j,x=(D.lx[a]+D.lu[a]/2)/20,y=(D.ly[a]+D.lv[a]/2)/20;if(j)l+=hyp(x-px,y-py);cum[a]=l;px=x;py=y;w+=hyp(D.lu[a],D.lv[a])/20/n;if(j==n>>1||n==2&&!j){mid[i*2]=x;mid[i*2+1]=y}}Len[i]=l;WID[i]=w;q+=n;q0[i+1]=q;const k=D.lk[i];TWO[i]=k>>3&1;NN[i]=TWO[i]?Math.max(2,k&7):Math.max(1,k&7);BUS[i]=k>>6;BK[i]=D.lb[i]&7;HW[i]=bit(N.hw,i);PK[i]=N.pk?bit(N.pk,i):0;VM[i]=HW[i]?19:NN[i]>=(TWO[i]?4:3)?10.6:8.2}
  const cv=N.cv,co=new Uint32Array(NL+1);for(let e=0;e<NL;e++)co[e+1]=co[e]+N.cn[e];const NC=co[NL],cf=new Uint16Array(NC),fed=new Uint8Array(NL);for(let e=0;e<NL;e++)for(let c=co[e];c<co[e+1];c++){cf[c]=e;fed[N.ct[c]]=1}
  const nobike=new Uint8Array(NL);for(const c in cv)nobike[cf[c]]=1
  // streets from which no way leads on: nobody drives in there, so nobody has to vanish at the end (highways keep their cars)
  const noway=new Uint8Array(NL);for(const e of N.shut||[])noway[e]=1;for(let g=1;g;){g=0;for(let e=0;e<NL;e++){if(noway[e]||HW[e>>1]||PK[e>>1]||!bit(N.ok,e))continue;let k=0;for(let c=co[e];c<co[e+1];c++){const t=N.ct[c];if(bit(N.ok,t)&&!PK[t>>1]&&!noway[t])k++}if(!k)noway[e]=g=1}}
  const app=[],stops=new Map();for(let e=0;e<NL;e++)if(bit(N.ok,e)&&N.ej[e]<NONE)(app[N.ej[e]]??=[]).push(e);for(let i=0;i<N.bl.length;i++){let l=stops.get(N.bl[i]);if(!l)stops.set(N.bl[i],l=[]);l.push(N.by[i]/4)}
  const lanes=e=>TWO[e>>1]?NN[e>>1]>>1:NN[e>>1],BIKE=7
  // how far from the left kerb the middle of a lane lies, lanes count from the driver's left
  function lx(e,m,W){const i=e>>1,a0=D.la[i*3]/20,a1=D.la[i*3+1]/20,b0=D.la[i*3+2]/20,t=TWO[i];if(m==BIKE){const k=BK[i],w=.1+b0*(D.lb[i]&32?(e&1?.25:.75):.5);if(D.lb[i]&16){if(!t||!(e&1))return W-w;return k>3?a0-.8:a0+.6}if(!t)return(k&3)==1?w:(k&3)==2?b0+.8:W-a1-.55;if(e&1)return(k&3)==1?w:(k&3)==2?b0+.8:a0+.6;return k>3?W-a1+.8:W-a1-.6}
    const n=NN[i],h=n>>1,ix=t?(e&1?h-1-m:n-h+m):m,mw=D.mw?D.mw[i]/10:0;if(mw){const s=D.ms[i]/10,q=t?h:clamp(Math.floor((s-a0)/(W-a0-a1-mw)*n+.5),1,n-1);return ix<q?a0+(ix+.5)*(s-a0)/q:s+mw+(ix-q+.5)*(W-a1-s-mw)/(n-q)}return a0+(ix+.5)*(W-a0-a1)/n}
  // a point on a link: P=[x,y,direction x,direction y]
  const P=new Float64Array(4),A=new Float64Array(4),B=new Float64Array(4)
  function on(e,m,s,lat,R=P){const i=e>>1,b=e&1,q=q0[i],n=q0[i+1]-q,S=b?Len[i]-s:s;let j=q;while(j<q+n-2&&cum[j+1]<S)j++;const f=(S-cum[j])/(cum[j+1]-cum[j]||1),x0=D.lx[j]+(D.lx[j+1]-D.lx[j])*f,y0=D.ly[j]+(D.ly[j+1]-D.ly[j])*f,u=D.lu[j]+(D.lu[j+1]-D.lu[j])*f,v=D.lv[j]+(D.lv[j+1]-D.lv[j])*f,W=hyp(u,v)||1,k=(lx(e,m,W/20)+(b?lat:-lat))/W;
    let hx=D.lx[j+1]-D.lx[j]+(D.lu[j+1]-D.lu[j])/2,hy=D.ly[j+1]-D.ly[j]+(D.lv[j+1]-D.lv[j])/2;const l=hyp(hx,hy)||1;hx/=b?-l:l;hy/=b?-l:l;R[0]=x0/20+u*k;R[1]=y0/20+v*k;R[2]=hx;R[3]=hy;return R}
  // the curve across a junction from lane m of link e to its lane on the next link
  const paths=new Map()
  // a way drawn by hand: a smooth line through the points
  function byhand(k,c,m,e,t){const V=cv[c],[m2,cb,...w]=V.m[m]||V.m[near(V,m)],K=44,X=new Float32Array(K+1),Y=new Float32Array(K+1),C=new Float32Array(K+1);on(e,m,Len[e>>1],0,A);on(t,m2,cb,0,B);const q=[[A[0],A[1]],...w,[B[0],B[1]]],n=q.length,l=[0],T=[];for(let i=1;i<n;i++)l.push(l[i-1]+hyp(q[i][0]-q[i-1][0],q[i][1]-q[i-1][1]));for(let i=0;i<n;i++)T.push(!i?[A[2],A[3]]:i==n-1?[B[2],B[3]]:[0,1].map(z=>{const a=l[i]-l[i-1],b=l[i+1]-l[i];return((q[i][z]-q[i-1][z])/a*b+(q[i+1][z]-q[i][z])/b*a)/(a+b)}))
    for(let i=0,j=0;i<=K;i++){const s=l[n-1]*i/K;while(j<n-2&&l[j+1]<s)j++;const d=l[j+1]-l[j],u=(s-l[j])/d,h=u*u*(3-2*u),g=u*(1-u)*(1-u)*d,f=-u*u*(1-u)*d;X[i]=q[j][0]*(1-h)+q[j+1][0]*h+T[j][0]*g+T[j+1][0]*f;Y[i]=q[j][1]*(1-h)+q[j+1][1]*h+T[j][1]*g+T[j+1][1]*f;if(i)C[i]=C[i-1]+hyp(X[i]-X[i-1],Y[i]-Y[i-1])}
    const x=N.xs[t],y=N.xe[e],p={k,c,e,t,m2,kd:0,ca:0,cb,cx:cb+(V.x||0),L:C[K],K,X,Y,C,x,y,gx:across(x,B[0],B[1]),gy:across(y,A[0],A[1]),v:V.v,room:V.room,l:[],on:0};paths.set(k,p);return p}
  const near=(V,m)=>Object.keys(V.m).sort((a,b)=>Math.abs(a-m)-Math.abs(b-m))[0]
  const across=(x,X,Y)=>{if(x==NONE)return 0;const u=D.xu[x],v=D.xv[x];return((X-D.xa[x]/20)*u+(Y-D.xb[x]/20)*v)/hyp(u,v)}
  // u is already on such a way: is he out of the way of p, or will he be before somebody on p gets there
  const past=new Map();function gone(p,u){const q=u.p,k=p.k*262144+q.k;let h=past.get(k);if(!h){h=[0,1e9];for(let i=0;i<=p.K;i++)for(let j=0;j<=q.K;j++)if((p.X[i]-q.X[j])**2+(p.Y[i]-q.Y[j])**2<9){h[0]=Math.max(h[0],q.C[j]);h[1]=Math.min(h[1],p.C[i])}past.set(k,h)}const d=h[0]-u.s+u.rear;return d<0||p.room&&u.v>3&&d/u.v*1.4+1.5<h[1]/9}
  function path(c,m){const k=c*8+m;let p=paths.get(k);if(p)return p;const e=cf[c],t=N.ct[c],kd=N.ck[c],n=lanes(t);if(cv[c])return byhand(k,c,m,e,t);on(e,m,Len[e>>1],0,A);let m2=0;if(m==BIKE)m2=BIKE;else if(kd){let S=false;for(let z=co[e];z<co[e+1];z++)if(N.ck[z]==0)S=true;const n0=lanes(e);m2=kd==2?n-1-(S?0:Math.min(n-1,n0-1-m)):S?0:Math.min(m,n-1)}else{const n0=lanes(e),of=[];for(let z=0;z<n;z++){on(t,z,0,0,B);of.push(B[0],B[1])}let b=1e9;for(let k=Math.min(0,n-n0);k<=Math.max(0,n-n0);k++){let d=0;for(let q=0;q<n0;q++){on(e,q,Len[e>>1],0,B);const z=clamp(q+k,0,n-1);d+=Math.abs((of[z*2]-B[0])*A[3]-(of[z*2+1]-B[1])*A[2])}if(d<b){b=d;m2=clamp(m+k,0,n-1)}}if(BUS[t>>1]&&m2==n-1&&n>1&&!(BUS[e>>1]&&m==n0-1))m2=n-2}
    if(kd==2&&BUS[t>>1]&&n>1)m2=Math.min(m2,n-2);on(t,m2,0,0,B);
    // where a street only changes its width or bends, the car drifts over gently: the curve then starts before the join and ends after it
    let ca=0,cb=0;if(kd<3){const j=N.ej[e],si=Math.abs((B[0]-A[0])*A[3]-(B[1]-A[1])*A[2]),tn=Math.abs(Math.atan2(A[2]*B[3]-A[3]*B[2],A[2]*B[2]+A[3]*B[3])),need=clamp(kd?tn*6:Math.max(si*7,tn*11),0,26)-hyp(B[0]-A[0],B[1]-A[1]);if(need>.5){const open=j==NONE||!N.jt[j];ca=open?Math.min(need*.5,Len[e>>1]*.35):0;cb=Math.min(need-ca,Len[t>>1]*.35);on(e,m,Len[e>>1]-ca,0,A);on(t,m2,cb,0,B)}}
    const d=hyp(B[0]-A[0],B[1]-A[1]),g=d*(kd?.42:.36),K=14,X=new Float32Array(K+1),Y=new Float32Array(K+1),C=new Float32Array(K+1);for(let i=0;i<=K;i++){const u=i/K,w=1-u,a=w*w*w,b=3*u*w*w,c_=3*u*u*w,q=u*u*u;X[i]=a*A[0]+b*(A[0]+A[2]*g)+c_*(B[0]-B[2]*g)+q*B[0];Y[i]=a*A[1]+b*(A[1]+A[3]*g)+c_*(B[1]-B[3]*g)+q*B[1];if(i)C[i]=C[i-1]+hyp(X[i]-X[i-1],Y[i]-Y[i-1])}
    const x=N.xs[t],y=N.xe[e];let turn=Math.abs(Math.atan2(A[2]*B[3]-A[3]*B[2],A[2]*B[2]+A[3]*B[3]));
    p={k,c,e,t,m2,kd,ca,cb,cx:cb,L:Math.max(.2,C[K]),K,X,Y,C,x,y,gx:across(x,B[0],B[1]),gy:across(y,A[0],A[1]),v:kd==3?2.6:turn>.5?clamp(C[K]/turn*.55,2.9,6.2):turn>.2?8:30,l:[],on:0};paths.set(k,p);return p}
  function along(p,s,R){const C=p.C,K=p.K;let i=1;while(i<K&&C[i]<s)i++;const f=(s-C[i-1])/(C[i]-C[i-1]||1),hx=p.X[i]-p.X[i-1],hy=p.Y[i]-p.Y[i-1],l=hyp(hx,hy)||1;R[0]=p.X[i-1]+hx*f;R[1]=p.Y[i-1]+hy*f;R[2]=hx/l;R[3]=hy/l;return R}
  // do two ways across a junction get in each other's way
  const hit=new Map();function clash(p,q){if(p.k==q.k)return false;const a=p.k<q.k?p:q,b=a===p?q:p,k=a.k*262144+b.k;let h=hit.get(k);if(h===undefined){h=p.t==q.t&&p.m2==q.m2;const side=p.e==q.e&&p.t==q.t&&!h;if(side)h=((a.k&7)<(b.k&7))!=(a.m2<b.m2);else for(let i=p.e==q.e?4:0;i<=p.K&&!h;i++)for(let j=0;j<=q.K;j++)if((p.X[i]-q.X[j])**2+(p.Y[i]-q.Y[j])**2<6.8){h=true;break}hit.set(k,h)}return h}
  // ---------- who is where
  const LL=new Array(NL*8),J=[],all=[],act=new Set(),dead=[];let ids=1,T=0,X0=0,Y0=0,RR=0,scale=1,cx=1e9,cy=1e9,cr=0,busy=[]
  const list=(e,m)=>LL[e*8+m]??=[]
  function insert(l,v){let i=l.length;while(i>0&&l[i-1].s<v.s)i--;l.splice(i,0,v)}
  const last=l=>l&&l.length?l[l.length-1]:null
  function pick(e){let r=rnd();if(BUS[e>>1]?r<.0:false)return 8;for(let k=0;k<SHARE.length;k++){r-=SHARE[k];if(r<0)return k}return 1}
  function add(e,m,s,v,k){const K=KINDS[k],a={id:ids++,k,seed:rnd()*1e9|0,len:K.len,front:K.front,rear:K.rear,base:K.base,rad:K.rad,e,m,s,v,a:0,p:null,q:null,go:0,at:0,lat:0,lat0:0,lp:1,sg:0,w:0,st:0,x:0,y:0,h:0,h0:0,me:0,still:0,stop:-1,hold:0,want:.9+.22*rnd(),react:.3+rnd()*.9,next:rnd(),hz:0,bus:k==8,bike:0,roll:rnd()*9,new:0,seen:0,pit:0,c:-1,jn:undefined,lk:-1,om:0,miss:0,gone:0,rl:0,ll:9,cx:0,cy:0};route(a);insert(list(e,m),a);all.push(a);place(a);a.h0=a.h;return a}
  // choose the way on; near the junction only what this lane allows
  function route(a,forced){const e=a.e,c0=co[e],n=co[e+1]-c0;a.p=null;a.stop=-1;if(!forced&&a.bus){const l=stops.get(e);if(l){const s=l.find(z=>z>a.s+a.front+6);if(s!==undefined&&rnd()<.8)a.stop=s}}
    if(!n){a.c=-1;return}let best=-1,sum=0,S=-1;const nl=lanes(e);for(let c=c0;c<c0+n;c++)if(N.ck[c]==0)S=c;for(let c=c0;c<c0+n;c++){const k=N.ck[c];let w=k==0?1:k==3?.02:a.bus?.05:a.k==7?.10:.17;if(cv[c])w=cv[c].w;if(PK[N.ct[c]>>1]&&!a.bike||noway[N.ct[c]]||a.bike&&nobike[N.ct[c]])w=0;if(a.bike){const t=N.ct[c],i=t>>1;if(!BK[i]&&!PK[i]&&Math.abs(lx(t,BIKE,WID[i])-lx(t,lanes(t)-1,WID[i]))<1.25)w*=.03}if(HW[N.ct[c]>>1]&&!HW[e>>1])w*=a.k==7||a.bus?0:.6;if(forced&&cv[c]){if(!cv[c].m[a.m])w=0}else if(forced&&nl>1&&a.m!=BIKE){if(k==1&&a.m!=0&&(S>=0||a.m>=nl/2))w=0;if(k==2&&a.m!=nl-1&&(S>=0||a.m<nl/2))w=0}if(!w)continue;sum+=w;if(rnd()*sum<w)best=c}
    if(best<0){best=S>=0&&!(PK[N.ct[S]>>1]&&!a.bike)&&!noway[N.ct[S]]?S:-1;for(let c=c0;c<c0+n&&best<0;c++)if((a.bike||!PK[N.ct[c]>>1])&&!noway[N.ct[c]])best=c;if(best<0&&!(PK[N.ct[c0]>>1]&&!a.bike))best=c0}a.c=best}
  const okLane=(a,m)=>{if(a.c<0||m==BIKE)return true;if(cv[a.c])return!!cv[a.c].m[m];const k=N.ck[a.c],nl=lanes(a.e);if(nl<2)return true;let S=false;for(let c=co[a.e];c<co[a.e+1];c++)if(N.ck[c]==0)S=true;const i=a.e>>1;if(k==0)return!(BUS[i]&&m==nl-1&&!a.bus);if(k==2)return S?m==nl-1:m>=nl/2;return S?m==0:m<nl/2||nl==1}
  const phase=(j,g)=>(T+30*g+N.jo[j]/4)%60
  // may this car drive into the junction now; ds = metres to the stop line
  const zip=(p,q,open)=>p.k!=q.k&&p.t==q.t&&p.m2==q.m2&&(open||p.e==q.e)
  function may(a,p,ds){const e=a.e,j=N.ej[e];if(j==NONE)return true;const type=N.jt[j],t=p.t,g=bit(N.eg,e),In=J[j]??=[]
    if(p.y!=NONE&&o.block&&o.block(p.y,p.gy,1))return false
    if(type==1){const f=phase(j,g);if(f>=30)return a.bike&&a.want>1.02&&ds<2&&f>34&&!In.length;if(f>=27&&a.v*a.v/6.2<ds)return false;if(f<a.react&&a.v<1)return false}
    if(!a.bike)for(const u of In)if(u.p&&!zip(p,u.p,!type)&&clash(p,u.p)&&!(u.at&&u.p.room&&gone(p,u)))return false
    if(type==1&&p.kd==1&&!a.bike){const f=phase(j,g);if(f<26.5)for(const e2 of app[j])if(e2!=e&&bit(N.eg,e2)==g)for(let m=0;m<lanes(e2);m++){const u=LL[e2*8+m]?.[0];if(u&&u.c>=0&&N.ck[u.c]!=1){const d=Len[e2>>1]-u.s-u.front;if(d<48&&u.v>1.2&&d/u.v<4.6||d<8){const q=path(u.c,u.m);if(clash(p,q))return false}}}}
    if(type==2){if(g==1){if(!a.st){if(ds>1.6||a.v>1.2)return false;a.st=1}}
      if(g==1||p.kd==1)for(const e2 of app[j])if(e2!=e&&bit(N.eg,e2)==0)for(let m=0;m<lanes(e2);m++){const u=LL[e2*8+m]?.[0];if(u&&u.c>=0&&u.v>1){const d=Len[e2>>1]-u.s-u.front;if(d/u.v<4.2){const q=path(u.c,u.m);if(clash(p,q))return false}}}}
    // somebody at a stop sign who has waited long may go first
    if(type==2&&g==0&&!a.bike)for(const e2 of app[j])if(bit(N.eg,e2)==1)for(let m=0;m<lanes(e2);m++){const u=LL[e2*8+m]?.[0];if(u&&u.st&&u.still>20&&u.c>=0&&clash(p,path(u.c,u.m)))return false}
    // only when there is room behind it: nobody blocks the box
    if(!a.bike){const u=last(LL[t*8+p.m2]);let free=(u?u.s-u.rear:Len[t>>1])+(p.room||0);if(!u&&free<a.len+4)free+=a.len+4;for(const u2 of In)if(u2.p&&u2.p.t==t&&u2.p.m2==p.m2&&u2.at)free-=u2.len+2;for(const u2 of p.l)if(!u2.at)free-=u2.len+2;if(free<a.len+1.6&&!(u&&u.v>4.5&&free>2))return false}
    return true}
  const leave=a=>{if(a.jn!==undefined){const l=J[a.jn],i=l.indexOf(a);if(i>=0)l.splice(i,1);a.jn=undefined}}
  function kill(a){if(a.gone)return;a.gone=1;leave(a);const l=a.at?a.p.l:LL[a.e*8+a.m],i=l.indexOf(a);if(i>=0)l.splice(i,1)}
  // ---------- how hard to press the pedal
  function drive(a,u,dt){const i=a.e>>1;let v0=(a.at?Math.min(VM[i],VM[a.p.t>>1],a.p.v):VM[i])*a.want,ac,S=a.s,gap=1e9,vl=0;if(a.bike)v0=(a.at?4.5:5.6)*a.want;if(a.hz){a.v=0;a.a=0;return}
    const f=a.s+a.front;let L=Len[i],p=a.p,obs=1e9
    if(u){gap=u.s-u.rear-f;vl=u.v}
    const cg=a.at?null:CG.get(a.e);if(cg)for(const w of cg)if(w!==a&&(w.om==a.m||a.lp<.85&&a.om==w.m)&&w.s>a.s){const g=w.s-w.rear-f;if(g<gap){gap=g;vl=w.v}}
    if(!a.at){ // on a street
      const d=L-f
      if(!u&&a.c>=0){const near=d<a.v*a.v/3.4+16;if(near&&!a.go&&!okLane(a,a.m)&&a.lp>=1)route(a,1),p=null;if(near||a.go){if(!p||p.c!=a.c||p.e!=a.e)p=a.p=path(a.c,a.m);const ds=d-SL[a.e];if(!a.go){if(may(a,p,ds)){if(ds<Math.max(1.2,a.v*.7)||N.ej[a.e]==NONE||!N.jt[N.ej[a.e]]){a.go=1;const j=N.ej[a.e],q=j==NONE?65536+a.p.t:j;if(!a.bike){leave(a);a.jn=q;(J[q]??=[]).push(a)}}}else{obs=Math.max(ds,.01);const w=p.ca>0?last(p.l):null;if(w){const g=d-p.ca+w.s-w.rear;if(g<gap){gap=g;vl=w.v}}}}
          if(obs>1e8){const w=last(p.l)||last(LL[p.t*8+p.m2]);if(w){const g=w.at?d-p.ca+w.s-w.rear:d-p.ca+p.L+w.s-p.cb-w.rear;gap=g;vl=w.v}else if(Len[p.t>>1]<45){const z=beyond(p);if(z){gap=d-p.ca+p.L+z[0];vl=z[1]}}const dc=Math.max(0,d-1);if(p.v<v0)v0=Math.min(v0,Math.sqrt(p.v*p.v+3*dc));if(p.x!=NONE&&o.block&&d<14&&o.block(p.x,p.gx,p.kd))obs=Math.max(.01,d-p.ca+p.L-p.cx-5.1)}}}
      if(p&&a.go&&p.e==a.e&&p.y!=NONE&&o.block&&!a.bike&&d>1.2&&d<20&&d-1.6>a.v*a.v/11&&o.block(p.y,p.gy,1))obs=Math.min(obs,Math.max(.01,d-SL[a.e]))
      if(a.stop>=0){const g=a.stop-f;if(g<-3)a.stop=-1;else if(g<45){obs=Math.min(obs,Math.max(.05,g));if(g<1.6&&a.v<.4){a.hold+=dt;if(a.hold>6+9*a.next){a.stop=-1;a.hold=0}}}}
      if(BK[i]===99)v0=0
    }else{const d=p.L-f;if(!u){const w=last(LL[p.t*8+p.m2]);if(w){gap=d+w.s-p.cb-w.rear;vl=w.v}else if(Len[p.t>>1]<45){const z=beyond(p);if(z){gap=d+z[0];vl=z[1]}}}if(d-p.cx>4.6&&p.x!=NONE&&o.block&&o.block(p.x,p.gx,p.kd))obs=Math.max(.01,d-p.cx-5.1);if(d<3)v0=Math.max(v0,VM[p.t>>1]*.7)}
    if(a.seen){const dx=o.px-a.x,dy=o.py-a.y,al=dx*Math.cos(a.h)+dy*Math.sin(a.h),ac_=-dx*Math.sin(a.h)+dy*Math.cos(a.h);a.me=0;if(o.ride){const c=Math.cos(a.h),s=Math.sin(a.h),f_=o.vx*c+o.vy*s,q=-o.vx*s+o.vy*c,g=al-a.front-.95;
        // in the way now, or in a moment because the bicycle comes across
        if(al>0&&al<30&&(Math.abs(ac_)<1.55||Math.abs(ac_)<4.5&&ac_*q<0&&Math.abs(q)>1&&Math.abs(ac_+q*clamp(g/Math.max(2,a.v-f_),0,1.4))<1.6)){const by=a.lp<1&&Math.abs(ac_+a.lat)>1.6;if(!by)a.me=al;if(f_>.7){if(by){if(g<2.5&&Math.abs(ac_)<1.4)v0=Math.min(v0,f_+.3)}else if(g<gap){gap=Math.max(.01,g);vl=f_}}else if(by&&g>.5)v0=Math.min(v0,2.2);else obs=Math.min(obs,Math.max(.01,g-3.6+Math.min(0,f_)*1.3))}}
      else if(al>0&&al<26&&o.walk&&Math.abs(ac_)<1.75){if(a.lp<1&&Math.abs(ac_+a.lat)>1.5&&al-a.front>.5)v0=Math.min(v0,2.2);else obs=Math.min(obs,Math.max(.01,al-a.front-2.9))}}
    if(p&&(a.go||a.at)&&!a.bike&&N.ej[p.e]<NONE)for(const w of J[N.ej[p.e]]||[])if(w!==a&&w.at&&w.p&&w.p!==p&&w.p.e==p.e&&((w.p.k^p.k)&7)==0&&w.s-w.rear<6){const g=(a.at?0:L-p.ca)+w.s-w.rear-f;if(g>-3&&g<gap&&(!a.at||w.s>a.s)){gap=g;vl=w.v}}
    let zg=1e9,zv=0;if(a.go&&a.jn!==undefined&&p){const open=a.jn>=NONE||!N.jt[a.jn],me=a.at?p.L-a.s:L-p.ca-a.s+p.L;for(const w of J[a.jn])if(w!==a&&w.p&&zip(p,w.p,open)){const it=w.e==w.p.t&&!w.at?-w.s:w.at?w.p.L-w.s:Len[w.e>>1]-w.p.ca-w.s+w.p.L;if(it<me||it==me&&w.id<a.id){const g=me-it-a.front-w.rear;if(g<zg){zg=g;zv=w.v}}}}
    if(a.lp<.6&&!a.at){const w=ahead(a.e,a.om,a.s+.01);if(w){const g=w.s-w.rear-f;if(g<30)v0=Math.min(v0,Math.max(1.5,w.v+g*.7))}}const am=a.bus||a.k==7?1.15:a.bike?1.1:1.75,b=2.4;ac=am*(1-Math.pow(a.v/v0,4));if(a.v>v0*1.02)ac=Math.max(-2.6,am*(1-a.v/v0)*4)
    if(gap<200){const s0=a.bike?1:1.9+.6*a.next,ss=s0+Math.max(0,a.v*1.05+a.v*(a.v-vl)/(2*Math.sqrt(am*b)));ac=Math.min(ac,am*(1-Math.pow(a.v/v0,4)-(ss/Math.max(.25,gap))**2));if(gap<.5)ac=-9}
    if(zg<60)ac=Math.min(ac,Math.max(zg<.3?-5:-3.2,am*(1-((2+Math.max(0,a.v*.9+a.v*(a.v-zv)/4))/Math.max(.4,zg))**2)))
    if(obs<200){const ss=.35+Math.max(0,a.v*.55+a.v*a.v/(2*Math.sqrt(am*b)));ac=Math.min(ac,am*(1-(ss/Math.max(.05,obs))**2));if(obs<.3&&a.v<1)ac=-9}
    a.a+=(clamp(ac,-8,am)-a.a)*Math.min(1,dt*(ac<a.a?14:5))}
  function lane(a){ // change lanes when the turn asks for it or when the one in front hardly moves
    const e=a.e,n=lanes(e);if(n<2||a.at||a.lp<1||a.hz||a.bike)return;const L=Len[e>>1],d=L-a.s-a.front;if(d<13)return;let to=-1;const l=LL[e*8+a.m],i=l.indexOf(a),u=l[i-1],me=o.ride&&a.seen&&a.me&&(!u||u.s-u.rear>a.s+a.me)?a.me:0
    if(!okLane(a,a.m)&&d<130){const k=N.ck[a.c];to=cv[a.c]?a.m+(near(cv[a.c],a.m)>a.m?1:-1):k==1||k==3?a.m-1:k==2?a.m+1:a.m-1;if(d<34){a.miss=(a.miss||0)+1}}
    else if(!u&&o.walk&&a.seen&&a.still>2.5||me&&hyp(o.vx,o.vy)<VM[e>>1]*a.want-1.8||u&&(u.hz||u.hold>0||u.v<a.v-2.2||u.v<2&&d>45)&&u.s-a.s<38){let best=a.m,bg=me?me+9:u?u.s-a.s+9:9;for(const m of[a.m-1,a.m+1])if(m>=0&&m<n&&(okLane(a,m)||!u||u.hz||me)&&!(BUS[e>>1]&&m==n-1&&!a.bus)){const w=ahead(e,m,a.s),g=w?w.s-a.s+(w.hz?-30:0):99;if(g>bg){bg=g;best=m}}if(best!=a.m)to=best}
    if(to<0||to>=n)return;const g0=me?me-a.front-.95:u?u.s-u.rear-a.s-a.front:99;
    // the rider beside the car: not into them
    if(o.ride&&a.seen){const W=WID[e>>1],x0=lx(e,a.m,W),x1=lx(e,to,W),c=Math.cos(a.h),s=Math.sin(a.h),dx=o.px-a.x,dy=o.py-a.y,al=dx*c+dy*s,q=-dx*s+dy*c+(e&1?x0-x1:x1-x0),f_=o.vx*c+o.vy*s;if(Math.abs(q)<1.9&&al>-a.rear-2.5-Math.max(0,f_-a.v)*2.2&&al<a.front+3+Math.max(0,a.v-f_)*2)return}
    if(g0<(me?3.5:6)&&!(u&&!me&&(u.hz||u.hold>0)))return;const l2=list(e,to);let A_=null,B_=null;for(const w of l2){if(w.s>=a.s)A_=w;else{B_=w;break}}
    if(A_&&A_.s-A_.rear-a.s-a.front<1.6+Math.max(0,a.v-A_.v)*1.2)return;if(B_&&a.s-a.rear-B_.s-B_.front<1.8+B_.v*.45+Math.max(0,B_.v-a.v)*1.4)return
    for(let m=0;m<n;m++)if(m!=a.m&&m!=to)for(const w of LL[e*8+m]||[])if(w.lp<.6&&Math.abs(w.s-a.s)<9&&Math.abs(m-to)<2)return
    l.splice(i,1);const W=WID[e>>1],x0=lx(e,a.m,W),x1=lx(e,to,W);a.lat0=e&1?x0-x1:x1-x0;a.lat=a.lat0;a.lp=0;a.ll=clamp(g0*1.3+2,7,Math.max(a.base*8,a.v*3));a.om=a.m;a.sg=to<a.m?2:4;a.m=to;a.p=null;insert(l2,a)}
  const ahead=(e,m,s)=>{let r=null;for(const w of LL[e*8+m]||[])if(w.s>=s)r=w;else break;return r}
  // ---------- where to draw it
  function place(a){if(!a.new)a.rl=a.roll;const X=A,Y=B;let s2=a.s+a.base;if(a.at){along(a.p,a.s,X);if(s2<=a.p.L)along(a.p,s2,Y);else on(a.p.t,a.p.m2,s2-a.p.L+a.p.cb,0,Y)}else{const k=a.p&&a.p.e==a.e,L=Len[a.e>>1]-(k?a.p.ca:0);on(a.e,a.m,a.s,a.lat,X);if(s2<=L||!k)on(a.e,a.m,Math.min(s2,L+9),a.lat,Y);else{s2-=L;if(s2<=a.p.L)along(a.p,s2,Y);else on(a.p.t,a.p.m2,s2-a.p.L+a.p.cb,0,Y);if(a.lat){Y[0]-=Y[3]*a.lat;Y[1]+=Y[2]*a.lat}}
      if(a.bend>.002){on(a.e,a.m,a.s-1.2,a.lat,P);X[0]+=(P[0]+P[2]*1.2-X[0])*a.bend;X[1]+=(P[1]+P[3]*1.2-X[1])*a.bend}}
    const hv=a.h,dr=a.roll-(a.rl||0);a.rl=a.roll;a.x=X[0];a.y=X[1];let h=Math.atan2(Y[1]-X[1],Y[0]-X[0]);const h2=Math.atan2(Y[3],Y[2]);if(a.lp<1){a.h=h-Math.atan(6*a.lp*(1-a.lp)*a.lat0/a.ll)}else a.h=h;if(a.new){let q=a.h-hv;q-=Math.round(q/6.2831853)*6.2831853;const k=dr/(a.base*.95)+.003;if(q>k||q<-k)a.h=hv+(q>0?k:-k)}else a.new=1;let st=h2-a.h;st-=Math.round(st/6.2831853)*6.2831853;a.w+=(clamp(st,-.6,.6)-a.w)*.25}
  // ---------- one step
  const CG=new Map(),tidy=l=>{for(let i=1;i<l.length;i++)if(l[i].s>l[i-1].s){const v=l[i];l[i]=l[i-1];l[i-1]=v}}
  // the last car on the ways out of a short street that nobody stands on
  function beyond(p){let g=1e9,r=null;for(const q of busy)if(q.e==p.t&&q.l.length){const w=q.l[q.l.length-1],d=Len[p.t>>1]-q.ca-p.cb+w.s-w.rear;if(d<g){g=d;r=w}}return r?[g,r.v]:null}
  function step(dt,time){T=time;let n=0;CG.clear();for(const a of all)if(a.lp<.85&&!a.at){const l=CG.get(a.e);l?l.push(a):CG.set(a.e,[a])}
    for(const e of act)for(let m=0;m<8;m++){const l=LL[e*8+m];if(l&&l.length>1)tidy(l);if(l)for(let i=0;i<l.length;i++)drive(l[i],i?l[i-1]:null,dt)}
    for(const p of busy){if(p.l.length>1)tidy(p.l);for(let i=0;i<p.l.length;i++)drive(p.l[i],i?p.l[i-1]:null,dt)}
    const moved=new Set()
    for(let i=0;i<all.length;i++){const a=all[i];if(a.gone)continue;a.v=Math.max(0,a.v+a.a*dt);if(a.v<.05&&a.a<=.05)a.v=0;const ds=a.v*dt;a.s+=ds;a.roll+=ds;a.still=a.v<.2?a.still+dt:0;a.pit+=(clamp(-a.a*.006,-.012,.03)-a.pit)*Math.min(1,dt*6)
      if(a.lp<1){a.lp=Math.min(1,a.lp+ds/a.ll);const k=a.lp;a.lat=a.lat0*(1-k*k*(3-2*k));if(k>=1){a.lat=0;a.sg=0}}
      if(!a.at){let L=Len[a.e>>1];if((a.id+(time*2|0))%2==0&&a.lk!==(time*2|0)){a.lk=time*2|0;lane(a);}
        if(a.c>=0&&a.s>L-14){if(!a.p||a.p.e!=a.e||a.p.c!=a.c)a.p=path(a.c,a.m);L-=a.p.ca}
        if(a.s>=L){if(a.c<0){kill(a);continue}const l=LL[a.e*8+a.m],k=l.indexOf(a);l.splice(k,1);a.s-=L;a.at=1;if(!a.go){a.go=1;if(!a.bike&&a.jn===undefined){const j=N.ej[a.e],q=j==NONE?65536+a.p.t:j;a.jn=q;(J[q]??=[]).push(a)}}a.lat=0;a.lp=1;a.sg=0;insert(a.p.l,a);if(!a.p.on){a.p.on=1;busy.push(a.p)}}
        else if(a.jn!==undefined&&!a.go&&a.s>a.rear)leave(a)}
      if(a.at&&a.s>=a.p.L){const p=a.p,k=p.l.indexOf(a);p.l.splice(k,1);a.s+=p.cb-p.L;a.e=p.t;a.m=p.m2;a.at=0;a.go=0;a.st=0;a.miss=0;if(!act.has(a.e)){leave(a);a.gone=1;continue}insert(list(a.e,a.m),a);route(a)}
      place(a);n++}
    for(let i=busy.length;i--;)if(!busy[i].l.length){busy[i].on=0;busy.splice(i,1)}
    let k=0;for(const a of all)if(!a.gone){if(a.still>(jam<.6?38:80)&&!a.hz&&hyp(a.x-X0,a.y-Y0)>90&&!(o.sees&&o.sees(a.x,a.y))){kill(a);continue}all[k++]=a}all.length=k
    let sv=0,sn=0;for(const a of all)if(!a.hz&&!a.bike){sv+=a.v;sn++}jam=clamp((sv/(sn||1)-1.8)/1.4,.05,1)
    inflow(dt);if(rnd()<dt*12)topup()}
  // ---------- keep the streets around the player filled
  const dens=e=>N.ld[e>>1]/60*scale
  function fill(e){if(noway[e])return;const i=e>>1,n=lanes(e),L=Len[i],j=N.ej[e],red=j!=NONE&&N.jt[j]==1&&phase(j,bit(N.eg,e))>=27;if(!PK[i])for(let m=0;m<n;m++){if(BUS[i]&&m==n-1&&n>1){if(rnd()<L/420){const s=rnd()*(L-14);if(s>4)add(e,m,s,6,8)}continue}const gap=100/dens(e);let s=L-2-rnd()*(red?0:gap),q=red;while(s>3){const k=n>2&&m==n-1&&!BUS[i]&&rnd()<.07?8:pick(e),K=KINDS[k];if(s-K.front<K.rear+.5)break;const a=add(e,m,s-K.front,q?0:VM[i]*.6,k);if(q)a.still=1;const f=s-K.len;if(q&&rnd()<.30)q=0;s=f-(q?2.2+rnd():Math.max(5,-Math.log(1-rnd()*.98)*gap*.9))}
      // now and then somebody stands in the second row with the hazard lights on
      if(n>1&&m==n-1&&!TWO[i]&&!HW[i]&&!BUS[i]&&!stops.has(e)&&L>70&&rnd()<.13*o.stand){const k=rnd()<.55?6:7,s=22+rnd()*(L-60),l=list(e,m);if(!l.some(a=>Math.abs(a.s-s)<14)){const a=add(e,m,s,0,k);a.hz=1;a.lat=-.55}}}
    if(o.bikes){const bk=BK[i],w=PK[i]?L/60:bk?L/95:L/420;if(!HW[i]&&!nobike[e]&&rnd()<w*(bk||PK[i]?1:.3))bike(e,rnd()*L*.9)}}
  function bike(e,s){const a=add(e,BIKE,s,4,0);a.bike=1;a.k=-1;a.len=1.8;a.front=1.45;a.rear=.35;a.base=1.05;a.rad=.34;route(a);return a}
  function empty(e){for(let m=0;m<8;m++){const l=LL[e*8+m];if(l){for(const a of l){a.gone=1;leave(a)}l.length=0}}}
  function inflow(dt){let c=0;const more=clamp((want/(all.length+1))**3,.3,4)*jam;for(const e of rim){const i=e>>1,n=lanes(e);if(noway[e]||busy.some(p=>p.t==e))continue;if(!PK[i])for(let m=0;m<n;m++){const b=BUS[i]&&m==n-1&&n>1,q=b?.012:dens(e)/100*4.6*more;if(rnd()<q*dt){const k=b?8:pick(e),u=last(LL[e*8+m]),K=KINDS[k];if(!u||u.s-u.rear>K.len+5){if(o.sees&&o.sees(...on(e,m,0,0))&&hyp(P[0]-X0,P[1]-Y0)<140)continue;add(e,m,K.rear,Math.min(6,u?u.v+1:6),k);c++}}}if(o.bikes&&!nobike[e]&&(BK[i]||PK[i])&&rnd()<dt*(PK[i]?.05:.02))bike(e,1)}}
  // a street far away that has become too quiet gets a car where nobody sees it appear
  function topup(){if(jam<1&&rnd()>jam||all.length>want*.97||!far.length)return;for(let z=0;z<3;z++){const e=far[rnd()*far.length|0],i=e>>1,m=rnd()*lanes(e)|0,s=8+rnd()*(Len[i]-26);if(s>Len[i]-16||BUS[i]&&m==lanes(e)-1||rnd()*30>dens(e)*2)continue;let free=true;for(const w of LL[e*8+m]||[])if(Math.abs(w.s-s)<17){free=false;break}if(!free)continue;for(const w of CG.get(e)||[])if(Math.abs(w.s-s)<17)free=false;on(e,m,s,0);if(!free||hyp(P[0]-X0,P[1]-Y0)<cr*.45||o.sees&&o.sees(P[0],P[1]))continue;add(e,m,s,5,pick(e))}}
  let rim=[],far=[]
  function around(x,y,R){X0=x;Y0=y;o.px=x;o.py=y;if(hyp(x-cx,y-cy)<Math.min(25,R*.1)&&R==cr)return;const jump=hyp(x-cx,y-cy)>R*.8;cx=x;cy=y;cr=R;const fresh=[];for(let i=0;i<NP;i++){const d=hyp(mid[i*2]-x,mid[i*2+1]-y)-Math.min(60,Len[i]*.5);for(let b=0;b<2;b++){const e=i*2+b;if(!bit(N.ok,e))continue;if(d<R){if(!act.has(e)){act.add(e);fresh.push(e)}}else if(d>R+50&&act.has(e)){act.delete(e);empty(e)}}}
    for(const p of busy)if(!act.has(p.t)&&!act.has(p.e)){for(const a of p.l){a.gone=1;leave(a)}p.l.length=0}
    let k=0;for(const a of all)if(!a.gone)all[k++]=a;all.length=k;for(const e of fresh)fill(e)
    rim=[];for(const e of act){let inn=!fed[e];if(!inn){let any=false;for(const[e2,k]of pre(e)){if(act.has(e2))any=true;else if(k==0)inn=true}if(!any)inn=true}if(inn)rim.push(e)}
    want=0;far=[];for(const e of act){if(!noway[e]&&!HW[e>>1]&&!PK[e>>1]&&Len[e>>1]>34&&hyp(mid[e>>1<<1]-x,mid[(e>>1<<1)+1]-y)>R*.4)far.push(e)}for(const e of act)if(!noway[e])want+=dens(e)/100*Len[e>>1]*lanes(e);if(jump||!ratio)ratio=clamp(all.length/(want+1),.8,2);want*=ratio}
  let want=0,ratio=0,jam=1
  const preM=new Map();for(let e=0;e<NL;e++)for(let c=co[e];c<co[e+1];c++){const t=N.ct[c];let l=preM.get(t);if(!l)preM.set(t,l=[]);l.push([e,N.ck[c]])}const pre=e=>preM.get(e)||[]
  // is a street empty enough to step on it: seconds until the first car is there
  const cr2=new Map();for(let e=0;e<NL;e++)if(bit(N.ok,e))for(const[x,w]of[[N.xe[e],1],[N.xs[e],0]])if(x!=NONE){let l=cr2.get(x);if(!l)cr2.set(x,l=[]);l.push([e,w])}
  function gap(x){let g=99;for(const[e,w]of cr2.get(x)||[]){const L=Len[e>>1];if(w)for(let m=0;m<lanes(e);m++)for(const a of LL[e*8+m]||[]){if(a.hz)continue;const d=L-a.s-a.front;if(d<60)g=Math.min(g,a.v>.6?d/a.v:d<2.5?(a.go?0:9):99)}else{for(const p of busy)if(p.t==e)for(const a of p.l)g=Math.min(g,Math.max(0,p.L-a.s-a.front)/Math.max(1.5,a.v));for(let m=0;m<lanes(e);m++){const u=last(LL[e*8+m]);if(u&&u.s<u.rear+1)g=0}}}return g}
  const parked=slots()
  // the parking places near a point: f(x, y, angle, number)
  function slots(){const off=new Uint32Array(NP+1);for(let i=0;i<NP;i++)off[i+1]=off[i]+N.kn[i]*2;return(x,y,R,f)=>{for(let i=0;i<NP;i++){const n=N.kn[i];if(!n||hyp(mid[i*2]-x,mid[i*2+1]-y)-Len[i]*.6>R)continue;const a0=D.la[i*3]/20,a1=D.la[i*3+1]/20,k=BK[i]&3,mr=D.lb[i]&16,xl=k==1&&!mr?a0-1.22:1.18,xr=k==1&&mr?a1-1.22:1.18,W=WID[i];for(let sd=0;sd<2;sd++)for(let z=0;z<n;z++){const b=off[i]+sd*n+z;if(!bit(N.kb,b))continue;const e=i*2,s=4.75+6.1*(z+.5);side=sd?W-xr:xl;on2(e,s,sd?-xr:xl);const dx=P[0]-x,dy=P[1]-y;if(dx*dx+dy*dy<R*R)f(P[0],P[1],Math.atan2(P[3],P[2])+(TWO[i]&&!sd?Math.PI:0),b,i,z,z+1<n&&bit(N.kb,b+1))}}}}
  // where somebody on a bicycle would ride near this point, if possible in the direction h: the bicycle lane, else the lane at the kerb
  function ride(x,y,h){let b=1e9,r=null;for(let i=0;i<NP;i++){if(HW[i]||Len[i]<22||hyp(mid[i*2]-x,mid[i*2+1]-y)-Len[i]*.55>b)continue;for(let z=0;z<2;z++){const e=i*2+z;if(!bit(N.ok,e)||noway[e]||nobike[e]||z&&!TWO[i])continue;const m=BK[i]?BIKE:lanes(e)-1,L=Len[i];for(let s=7;s<L-7;s+=6){on(e,m,s,0);const d=hyp(P[0]-x,P[1]-y)+(1-Math.cos(Math.atan2(P[3],P[2])-h))*14;if(d<b){b=d;r=[P[0],P[1],Math.atan2(P[3],P[2])]}}}}return r}
  let side=0;function on2(e,s,x){const i=e>>1,q=q0[i],n=q0[i+1]-q;let j=q;while(j<q+n-2&&cum[j+1]<s)j++;const f=(s-cum[j])/(cum[j+1]-cum[j]||1),u=D.lu[j]+(D.lu[j+1]-D.lu[j])*f,v=D.lv[j]+(D.lv[j+1]-D.lv[j])*f,W=hyp(u,v)||1,k=(x<0?W/20+x:x)/W;let hx=D.lx[j+1]-D.lx[j]+(D.lu[j+1]-D.lu[j])/2,hy=D.ly[j+1]-D.ly[j]+(D.lv[j+1]-D.lv[j])/2;const l=hyp(hx,hy)||1;P[0]=(D.lx[j]+(D.lx[j+1]-D.lx[j])*f)/20+u*k;P[1]=(D.ly[j]+(D.ly[j+1]-D.ly[j])*f)/20+v*k;P[2]=hx/l;P[3]=hy/l}
  // too many for this computer: some of those far away or out of sight go at once
  function trim(){let n=all.length-want;const L=all.filter(a=>!a.gone&&(hyp(a.x-o.px,a.y-o.py)>110||o.sees&&!o.sees(a.x,a.y)));while(n>0&&L.length){const i=rnd()*L.length|0,a=L[i];L[i]=L[L.length-1];L.pop();kill(a);n--}let k=0;for(const a of all)if(!a.gone)all[k++]=a;all.length=k}
  o.stand??=1;return{trim,all,kill,ride,step,around,gap,parked,clear(){for(const e of act)empty(e);for(const p of busy){for(const a of p.l)a.gone=1;p.l.length=0;p.on=0}busy.length=0;act.clear();for(const l of J)if(l)l.length=0;all.length=0;cx=1e9},get scale(){return scale},set scale(v){if(v!==scale){want*=v/scale;scale=v}},phase:(j,g,t)=>{T=t;return phase(j,g)},act,o,Len,lanes,on,mid,NP,NN,TWO,WID,VM,HW,J,stat:()=>({want:want|0,cars:all.length,links:act.size,rim:rim.length,v:all.reduce((s,a)=>s+a.v,0)/(all.length||1),still:all.filter(a=>a.v<.2).length})}
}
