// The railways on stilts (Park Avenue, the 1 train at 125th Street and from Dyckman Street up) and the High Line. Shapes: the city's survey, put in rows of cross-sections by merge/mkdeck.py.
import {T,mat,scene,P2} from './core.js?2'
const Z=.15
async function list(f){const s=(await import(f)).default,b=Uint8Array.from(atob(s),c=>c.charCodeAt(0)),raw=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),hl=new DataView(raw).getUint32(0,true),K={u1:Uint8Array,u2:Uint16Array,i2:Int16Array,i4:Int32Array},z={}
  for(const[n,t,len,d,off]of JSON.parse(new TextDecoder().decode(new Uint8Array(raw,4,hl)))){const v=new K[t](raw,4+hl+off,len);if(d){const o=z[n]=new Int32Array(len);let q=0;for(let i=0;i<len;i++)o[i]=q+=v[i]}else z[n]=v}return z}
// the list, and what may not stand where a railway stands: trees, lamps and benches inside the shape
export async function rails(D){
  const z=D.rails=await list('./railsdata.js'),w=D.fences=await list('./wallsdata.js')
  const G=new Map(),C=32;let o=0;for(let a=0;a<z.dn.length;o+=z.dn[a++])for(let i=o;i<o+z.dn[a]-1;i++){const q=[[z.lx[i],z.ly[i]],[z.lx[i+1],z.ly[i+1]],[z.rx[i+1],z.ry[i+1]],[z.rx[i],z.ry[i]]].map(p=>[p[0]/20,p[1]/20]),X=q.map(p=>p[0]),Y=q.map(p=>p[1]);for(let u=Math.floor((Math.min(...X)-1.5)/C);u<=(Math.max(...X)+1.5)/C;u++)for(let v=Math.floor((Math.min(...Y)-1.5)/C);v<=(Math.max(...Y)+1.5)/C;v++){const k=u*4096+v;let l=G.get(k);if(!l)G.set(k,l=[]);l.push(q)}}
  // inside, or closer than e to the edge
  z.at=(x,y,e=0)=>{for(const q of G.get(Math.floor(x/C)*4096+Math.floor(y/C))||[]){let s=0,m=1e9;for(let i=0;i<4;i++){const[a,b]=q[i],[c,d]=q[(i+1)%4],l=Math.hypot(c-a,d-b);if(l<.01)continue;const h=((c-a)*(y-b)-(d-b)*(x-a))/l;s+=Math.sign(h);m=Math.min(m,Math.abs(h));if(h>e)m=-1e9}if(m>-1e8)return true}return false}
  const out=(a,q,e,...l)=>{const X=D[a+'x'],Y=D[a+'y'];if(!X)return;const k=[];for(let i=0;i<X.length;i++)if(!z.at(X[i]/q,Y[i]/q,e))k.push(i);if(k.length<X.length&&a=='tr'&&D.kerbs?.tb)D.kerbs.tb=Uint8Array.from(k,i=>D.kerbs.tb[i]);if(k.length<X.length)for(const n of['x','y',...l]){const v=D[a+n];if(v)D[a+n]=v.constructor.from(k,i=>v[i])}}
  out('tr',10,1.5,'d','k');out('lamp',20,.5,'a');out('bench',20,.2,'a')
  for(const i of[42622,43297,43298,43306,44348,44349,44375,47290,55109,55192])if(D.bn.length>=55924&&D.bh[i]>46)D.bh[i]=46
  // nobody walks or rides through a column; walls are boxes (life.js)
  D.pylx=z.cx;D.pyly=z.cy}
// ---------- how it looks: v.x along the line, v.y up (or across), v.z which material
const LOOK=()=>mat({key:'rail',on:0,side:T.DoubleSide,vh:'attribute vec3 aR;varying vec3 vR;\n',vb:'vR=aR;',fh:'varying vec3 vR;\n',fb:`
  float px=length(fwidth(vW)),k=floor(vR.z+.5),s=vR.x,t=vR.y,g=vn(vW.xz*.7+vW.y*.9);vec3 c;ao=mix(open(vW),1.,.45);
  if(k<.5){ // painted steel, plate girders with ribs and rivets, rust below the edges
    c=vec3(.150,.185,.165)*(.86+.25*g);float rib=bar(fract(s/1.55)*1.55,.0,.09,px);c*=1.+.35*rib*(1.-smoothstep(.02,.25,px));c*=1.-.30*bar(fract(s/1.55)*1.55,.09,.20,px);
    float r=smoothstep(.55,.8,vn(vec2(s*1.3,vW.y*.6)))*.55;c=mix(c,vec3(.19,.085,.045),r*.75);}
  else if(k<1.5){ // seen from below: cross-beams, sleepers with light between them
    float u=fract(s/2.4)*2.4;c=vec3(.052,.055,.052)*(.8+.4*g);c=mix(c,vec3(.11,.13,.115),bar(u,.0,.34,px));float tie=box(fract(s/.55),.0,.52,px/.55);c+=vec3(.20,.25,.30)*(1.-tie)*(1.-bar(u,.0,.34,px))*bar(fract(t/4.2)*4.2,.9,3.3,px)*(1.-uNight*.95);ao*=.55;}
  else if(k<2.5){ // the bed: gravel, sleepers, two rails
    float a=abs(t);vec3 st=vec3(.19,.175,.16)*(.65+.6*h1(floor(vW.xz*18.))*(1.-smoothstep(.02,.12,px))+.3*g*smoothstep(.02,.12,px));float tie=box(fract(s/.6),.1,.52,px/.6)*step(a,1.3);c=mix(st,vec3(.12,.095,.075)*(.8+.4*g),tie);float r=bar(a,.68,.76,px);c=mix(c,vec3(.42,.40,.38),r);}
  else if(k<3.5){ // rough blocks of stone in rows
    float h=.52,row=floor(t/h),w=1.05+.5*h1(vec2(row,3.)),q=s/w+h1(vec2(row,7.))*9.,id=h1(vec2(floor(q),row));float j=min(bar(fract(t/h)*h,.022,h-.022,px),bar(fract(q)*w,.022,w-.022,px));c=mix(vec3(.21,.185,.155),vec3(.31,.28,.24),id)*(.72+.45*vn(vec2(s*3.1,t*4.3))+.15*vn(vec2(s*13.,t*17.))*(1.-smoothstep(.02,.1,px)));c*=mix(.52,1.,j);c*=1.-.35*smoothstep(1.4,.1,vW.y)*g;if(vNw.y>.6)c=vec3(.33,.31,.28)*(.85+.3*g);}
  else if(k<4.5){ // the High Line: planks of concrete that run out into the beds of grass
    float m=sin(s*.031)*1.6+sin(s*.011+2.)*1.2,a=t-m,e=1.9+.5*sin(s*.05),pl=floor(t/.3),id=h1(vec2(pl,floor(s/3.6+h1(vec2(pl,1.)))));float in_=step(abs(a),e+(id-.5)*1.6);vec3 p=vec3(.40,.385,.36)*(.85+.25*id)*(1.-.35*(1.-bar(fract(t/.3)*.3,.012,.288,px)));
    float n=fb(vW.xz*.55);vec3 gr=mix(vec3(.07,.12,.03),mix(vec3(.24,.21,.08),vec3(.17,.22,.05),vn(vW.xz*.21)),n)*(.6+.8*vn(vW.xz*7.));gr=mix(gr,vec3(.30,.13,.24),smoothstep(.72,.85,vn(vW.xz*1.3))*.6);c=mix(gr,p,in_);}
  else if(k<5.5){c=vec3(.085,.09,.088)*(.85+.3*g);float u=fract(s/2.6)*2.6;c*=1.+.5*bar(u,.0,.2,px);if(vNw.y<-.5)ao*=.6;} // its dark girders
  else if(k<6.5){c=vec3(.42,.415,.40)*(.75+.3*fb(vW.xz*.9+vW.y*2.))*(1.-.5*box(fract(s/6.1),0.,.006,px/6.1))*mix(.72,1.,smoothstep(.0,.3,vW.y));ao=mix(open(vW),1.,.2);} // concrete barriers
  else{ // wind screens of the platforms
    float u=fract(s/2.2)*2.2;c=mix(vec3(.55,.56,.52),vec3(.20,.29,.24),max(1.-bar(u,.07,2.13,px),1.-bar(vR.y,.9,2.3,px)));}
  if(vNw.y<-.5&&k<.5)ao*=.6;diffuseColor.rgb=c;`})
const BARS=()=>mat({key:'railb',on:0,side:T.DoubleSide,set:{alphaToCoverage:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.ZeroFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor},vh:'attribute vec3 aR;varying vec3 vR;\n',vb:'vR=aR;',fh:'varying vec3 vR;\n',fb:`float fx=fwidth(vR.x)+1e-5,fy=fwidth(vR.y)+1e-5,w=vR.z>.5?.14:1.6,h=max(max(1.2*box(fract(vR.x/w),.0,vR.z>.5?.13:.045,fx/w),bar(vR.y,1.,1.08,fy)),max(bar(vR.y,.05,.1,fy),vR.z>.5?0.:bar(vR.y,.52,.57,fy)));if(h<.04)discard;diffuseColor.a=min(h,1.);diffuseColor.rgb=vec3(.10,.11,.105);`})
// ---------- the shapes, in pieces of about 400 m; low things are drawn only when they are near
let M,B;export function looks(){M=LOOK();B=BARS()} // (this file is read before core.js is ready, so world.js says when)
export function build(D){const z=D.rails;if(!z)return;D.reach=[];const cells=new Map()
  let Q=440,low=0;const cell=(x,y)=>{const k=low+','+Math.floor(x/Q)+','+Math.floor(y/Q);let c=cells.get(k);if(!c)cells.set(k,c={P:[],N:[],R:[],p:[],n:[],r:[],low});return c}
  // a face with four corners [x, height, y] and what the material needs to know
  const face=(c,a,b,d,e,ra,rb,rd,re,bars)=>{const u=[b[0]-a[0],b[1]-a[1],-(b[2]-a[2])],v=[e[0]-a[0],e[1]-a[1],-(e[2]-a[2])],w=[d[0]-a[0],d[1]-a[1],-(d[2]-a[2])];let n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],l=Math.hypot(...n);if(l<1e-5){n=[w[1]*v[2]-w[2]*v[1],w[2]*v[0]-w[0]*v[2],w[0]*v[1]-w[1]*v[0]];l=Math.hypot(...n);if(l<1e-5)return}
    const P=bars?c.p:c.P,N=bars?c.n:c.N,R=bars?c.r:c.R;for(const[p,r]of[[a,ra],[b,rb],[d,rd],[a,ra],[d,rd],[e,re]]){P.push(p[0],p[1],-p[2]);N.push(n[0]/l,n[1]/l,n[2]/l);R.push(r[0],r[1],r[2])}}
  const box=(c,x,y,z0,z1,an,l,w,k)=>{const C=Math.cos(an),S=Math.sin(an),q=[[-l,-w],[l,-w],[l,w],[-l,w]].map(([u,v])=>[x+u*C-v*S,y+u*S+v*C]);for(let i=0;i<4;i++){const a=q[i],b=q[(i+1)%4],L=i%2?w*2:l*2;face(c,[a[0],z0,a[1]],[b[0],z0,b[1]],[b[0],z1,b[1]],[a[0],z1,a[1]],[.5,z0,k],[.5+L,z0,k],[.5+L,z1,k],[.5,z1,k])}
    face(c,...q.map(p=>[p[0],z1,p[1]]),[.5,0,k],[.5+l*2,0,k],[.5+l*2,w*2,k],[.5,w*2,k]);if(z0>.3)face(c,...[...q].reverse().map(p=>[p[0],z0,p[1]]),[.5,0,k],[.5+l*2,0,k],[.5+l*2,w*2,k],[.5,w*2,k])}
  D.walls=[];let o=0
  for(let a=0;a<z.dn.length;o+=z.dn[a++]){const hi=z.dk[a]==1;let s=0
    const q=i=>{const l=[z.lx[i]/20,z.ly[i]/20],r=[z.rx[i]/20,z.ry[i]/20],W=Math.hypot(l[0]-r[0],l[1]-r[1]);return{l,r,W,n:[(l[0]-r[0])/W,(l[1]-r[1])/W],t:Z+z.dz[i]/10,b:z.db[i]?Z+z.db[i]/10:0,s:0,k:z.ds[i]}}
    let p=q(o);const cap=(c,p,f)=>{const g=[[p.l[0],p.b,p.l[1]],[p.r[0],p.b,p.r[1]],[p.r[0],p.t+.4,p.r[1]],[p.l[0],p.t+.4,p.l[1]]],k=hi?5:p.b?0:3,R=[[0,p.b,k],[p.W,p.b,k],[p.W,p.t,k],[0,p.t,k]];f?face(c,...g,...R):face(c,g[1],g[0],g[3],g[2],R[1],R[0],R[3],R[2])}
    cap(cell(...p.l),p,1)
    for(let i=o+1;i<o+z.dn[a];i++){const e=q(i),c=cell((p.l[0]+e.l[0])/2,(p.l[1]+e.l[1])/2),L=Math.hypot(e.l[0]+e.r[0]-p.l[0]-p.r[0],e.l[1]+e.r[1]-p.l[1]-p.r[1])/2;e.s=p.s+L
      const st=p.k==1&&e.k==1&&!hi,solid=!p.b&&!e.b,K=hi?5:st?3:0,up=hi?.55:st?1:.25,th=st?.45:.12,v=(m,f,h)=>[m.l[0]+(m.r[0]-m.l[0])*f,h,m.l[1]+(m.r[1]-m.l[1])*f]
      if(L>.02){
        // the two sides with their edge above the bed
        for(const f of[0,1]){const A=f?e:p,E=f?p:e,ia=m=>f?1-th/m.W:th/m.W;face(c,v(A,f,A.b),v(E,f,E.b),v(E,f,E.t+up),v(A,f,A.t+up),[A.s,A.b,K],[E.s,E.b,K],[E.s,E.t+up,K],[A.s,A.t+up,K]);face(c,v(A,f,A.t+up),v(E,f,E.t+up),v(E,ia(E),E.t+up),v(A,ia(A),A.t+up),[A.s,0,K],[E.s,0,K],[E.s,th,K],[A.s,th,K]);face(c,v(E,ia(E),E.t),v(A,ia(A),A.t),v(A,ia(A),A.t+up),v(E,ia(E),E.t+up),[E.s,E.t,K],[A.s,A.t,K],[A.s,A.t+up,K],[E.s,E.t+up,K])
          if(!st){const y0=up-.05,g=hi?.18:.06;const w=m=>f?1-g/m.W:g/m.W;face(c,v(A,w(A),A.t+y0),v(E,w(E),E.t+y0),v(E,w(E),E.t+y0+1.1),v(A,w(A),A.t+y0+1.1),[A.s,0,hi?1:0],[E.s,0,hi?1:0],[E.s,1.1,hi?1:0],[A.s,1.1,hi?1:0],1)}}
        const h=m=>m.W/2;face(c,v(p,0,p.t),v(p,1,p.t),v(e,1,e.t),v(e,0,e.t),[p.s,-h(p),hi?4:2.4],[p.s,h(p),hi?4:2.4],[e.s,h(e),hi?4:2.4],[e.s,-h(e),hi?4:2.4])
        if(solid){const n=Math.max(1,Math.ceil(L/8));for(const f of[0,1]){const A=v(p,f?1-.5/p.W:.5/p.W,0),E=v(e,f?1-.5/e.W:.5/e.W,0),an=Math.atan2(E[2]-A[2],E[0]-A[0]);for(let j=0;j<n;j++){const t=(j+.5)/n;D.walls.push([A[0]+(E[0]-A[0])*t,A[2]+(E[2]-A[2])*t,an,{front:L/n/2,rear:L/n/2,wid:1,hei:p.t}])}}
          for(const[m,i_,g]of[[p,i-2,1],[e,i+1,-1]])if(i_<o||i_>=o+z.dn[a]||z.db[i_+0]){const n=Math.ceil(m.W/8),an=Math.atan2(m.r[1]-m.l[1],m.r[0]-m.l[0]),dx=(e.l[0]-p.l[0])/L*g*.5,dy=(e.l[1]-p.l[1])/L*g*.5;for(let j=0;j<n;j++){const q=v(m,(j+.5)/n,0);D.walls.push([q[0]+dx,q[2]+dy,an,{front:m.W/n/2,rear:m.W/n/2,wid:1,hei:p.t}])}}}}
      if(!solid){const k=st||L<.02?3:hi?5:1,g=(m,w)=>k==3?[w,L<.02?m.b:m.s,3]:[m.s,w,k];face(c,v(p,1,p.b),v(p,0,p.b),v(e,0,e.b),v(e,1,e.b),g(p,p.W),g(p,0),g(e,0),g(e,e.W))}
      p=e}
    cap(cell(...p.l),p,0)}
  // the tracks, a hand's breadth above the bed
  for(let a=0,j=0;a<z.tn.length;j+=z.tn[a++]){let s=0,pn=null;const P=k=>[z.tx[k]/20,z.ty[k]/20,Z+z.tz[k]/10+.05],nr=k=>{const a=P(Math.max(j,k-1)),b=P(Math.min(j+z.tn[a_]-1,k+1)),l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return[-(b[1]-a[1])/l*1.45,(b[0]-a[0])/l*1.45]},a_=a
    for(let k=j+1;k<j+z.tn[a];k++){const p=P(k-1),e=P(k),n=nr(k-1),m=nr(k),L=Math.hypot(e[0]-p[0],e[1]-p[1]);face(cell(p[0],p[1]),[p[0]+n[0],p[2],p[1]+n[1]],[p[0]-n[0],p[2],p[1]-n[1]],[e[0]-m[0],e[2],e[1]-m[1]],[e[0]+m[0],e[2],e[1]+m[1]],[s,-1.45,2],[s,1.45,2],[s+L,1.45,2],[s+L,-1.45,2]);s+=L}}
  // concrete barriers along the highways (81 cm), in their middle, and across roads that end at the water; railings at the river
  low=1;Q=330;{const w=D.fences,H=.81,row=(k,f)=>{for(let a=0,j=0;a<w[k+'n'].length;j+=w[k+'n'][a++]){const l=[];for(let i=j;i<j+w[k+'n'][a];i++)l.push([w[k+'x'][i]/20,w[k+'y'][i]/20]);f(l)}},seg=(p,q)=>{const L=Math.hypot(q[0]-p[0],q[1]-p[1]);D.fence.push([p[0],p[1],q[0],q[1]]);return L}
  D.fence=[];const side=(p,q,L,l)=>face(cell(...p),[p[0],0,p[1]],[q[0],0,q[1]],[q[0],H,q[1]],[p[0],H,p[1]],[L,0,6],[L+l,0,6],[L+l,H,6],[L,H,6])
  row('m',l=>{let L=0;for(let i=0;i<l.length;i++){const p=l[i],q=l[(i+1)%l.length],k=seg(p,q);side(p,q,L,k);L+=k}const t=T.ShapeUtils.triangulateShape(l.map(p=>new P2(...p)),[]),c=cell(...l[0]);for(const[a,b,e]of t)face(c,...[a,b,e,e].map(i=>[l[i][0],H,l[i][1]]),[0,0,6],[0,0,6],[0,0,6],[0,0,6])})
  const thick=(l,t)=>{let L=0;for(let i=1;i<l.length;i++){const p=l[i-1],q=l[i],k=seg(p,q),u=-(q[1]-p[1])/k*t,v=(q[0]-p[0])/k*t,P=[p[0]+u,p[1]+v],Q=[q[0]+u,q[1]+v];if(k<.05)continue;side(p,q,L,k);side(Q,P,L,k);face(cell(...p),[p[0],H,p[1]],[q[0],H,q[1]],[Q[0],H,Q[1]],[P[0],H,P[1]],[L,0,6],[L+k,0,6],[L+k,.3,6],[L,.3,6]);if(i==1)side(P,p,0,t);if(i==l.length-1)side(q,Q,0,t);L+=k}}
  row('e',l=>thick(l,.3));row('z',l=>thick(l,.4));row('r',l=>{let L=0;for(let i=1;i<l.length;i++){const p=l[i-1],q=l[i],k=Math.hypot(q[0]-p[0],q[1]-p[1]);face(cell(...p),[p[0],Z,p[1]],[q[0],Z,q[1]],[q[0],Z+1.1,q[1]],[p[0],Z+1.1,p[1]],[L,0,1],[L+k,0,1],[L+k,1.1,1],[L,1.1,1],1);L+=k}})}
  // columns with a foot, and the beam they carry
  low=0;Q=440;
  for(let i=0;i<z.cx.length;i++){const x=z.cx[i]/20,y=z.cy[i]/20,h=Z+z.cz[i]/10,an=z.ca[i]*Math.PI/128,c=cell(x,y);box(c,x,y,Z,h,an,.21,.17,0);box(c,x,y,Z,Z+.32,an,.36,.32,3);D.walls.push([x,y,an,{front:.21,rear:.21,wid:.36,hei:h}])}
  for(let i=0;i<z.mx.length;i++){const x=z.mx[i]/20,y=z.my[i]/20,h=Z+z.mz[i]/10;box(cell(x,y),x,y,h-.85,h+.02,z.ma[i]*Math.PI/128,z.ml[i]/10+.35,.16,0)}
  for(const c of cells.values())for(const[P,N,R,m,sh]of[[c.P,c.N,c.R,M,1],[c.p,c.n,c.r,B,0]]){if(!P.length)continue;const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('aR',new T.Float32BufferAttribute(R,3));g.computeBoundingSphere();const o=new T.Mesh(g,m);o.castShadow=!!sh;o.receiveShadow=true;o.matrixAutoUpdate=false;D.reach.push([o,c.low?500:sh?3500:900]);scene.add(o)}}

// out of the concrete barriers: a point that comes closer than r is put back
let FG=null;export function fence(D,x,y,r){if(!D.fence)return[x,y];if(!FG){FG=new Map();for(const s of D.fence){const n=Math.max(1,Math.ceil(Math.hypot(s[2]-s[0],s[3]-s[1])/8)),seen=new Set();for(let i=0;i<=n;i++){const u=Math.floor((s[0]+(s[2]-s[0])*i/n)/16),v=Math.floor((s[1]+(s[3]-s[1])*i/n)/16);for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){const k=(u+a)*8192+v+b;if(seen.has(k))continue;seen.add(k);let l=FG.get(k);if(!l)FG.set(k,l=[]);l.push(s)}}}}
  const l=FG.get(Math.floor(x/16)*8192+Math.floor(y/16));if(l)for(const s of l){const dx=s[2]-s[0],dy=s[3]-s[1],t=Math.max(0,Math.min(1,((x-s[0])*dx+(y-s[1])*dy)/(dx*dx+dy*dy||1))),u=x-s[0]-dx*t,v=y-s[1]-dy*t,d=Math.hypot(u,v);if(d<r+.12){const k=(r+.12)/(d||1);x=s[0]+dx*t+u*k;y=s[1]+dy*t+v*k}}return[x,y]}
