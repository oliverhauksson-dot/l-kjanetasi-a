// The people around you: they keep to the right of the pavement, pick a way at every corner, wait at the kerb, cross, stop to look at a phone, talk, sit.
// Only arithmetic in here, no drawing, so that it can also be tested without a browser. All positions are map metres: x east, y north.
import {rnd} from './traffic.js?2'
const hyp=(a,b)=>Math.sqrt(a*a+b*b),NONE=65535,bit=(a,i)=>a[i>>3]>>(7-(i&7))&1,clamp=(x,a,b)=>x<a?a:x>b?b:x,TAU=Math.PI*2,turn=a=>a-Math.round(a/TAU)*TAU
// who(seed) tells how fast somebody walks and what they do; o.gap(crossing) = seconds until the next car, o.phase(junction, group, time)
export function makeWalkers(D,N,who,o={}){
  const NL=N.wn.length,NV=N.wx.length,rings=N.wr[0],q0=new Uint32Array(NL+1),X=new Float32Array(NV),Y=new Float32Array(NV),H=new Float32Array(NV),nX=new Float32Array(NV),nY=new Float32Array(NV),len=new Float32Array(NV),own=new Uint16Array(NV),CELL=48
  const low=new Uint8Array(NL);if(N.wl)for(let i=rings;i<NL;i++)low[i]=bit(N.wl,i)
  for(let i=0;i<NV;i++){X[i]=N.wx[i]/10;Y[i]=N.wy[i]/10;H[i]=N.wh[i]/50}
  const nxt=i=>{const l=own[i];return i+1<q0[l+1]?i+1:l<rings?q0[l]:-1},prv=i=>{const l=own[i];return i>q0[l]?i-1:l<rings?q0[l+1]-1:-1}
  for(let l=0,q=0;l<NL;l++){q0[l]=q;q+=N.wn[l];q0[l+1]=q;own.fill(l,q0[l],q)}
  for(let i=0;i<NV;i++){const a=nxt(i),b=prv(i),A=a<0?i:a,B=b<0?i:b;len[i]=a<0?0:hyp(X[a]-X[i],Y[a]-Y[i]);let ux=X[i]-X[B],uy=Y[i]-Y[B],vx=X[A]-X[i],vy=Y[A]-Y[i];const l1=hyp(ux,uy),l2=hyp(vx,vy);if(l1>.01){ux/=l1;uy/=l1}else{ux=vx/(l2||1);uy=vy/(l2||1)}if(l2>.01){vx/=l2;vy/=l2}else{vx=ux;vy=uy}let mx=-(uy+vy),my=ux+vx;const m=hyp(mx,my)||1,k=1/Math.max(.6,Math.min(1,m/2));nX[i]=mx/m*k;nY[i]=my/m*k}
  // segments by place, crossings by corner
  const grid=new Map(),key=(x,y)=>(Math.floor(x/CELL)+4096)*8192+Math.floor(y/CELL)+4096;for(let i=0;i<NV;i++){if(!len[i]||bit(N.wf,i))continue;const a=nxt(i),k=key((X[i]+X[a])/2,(Y[i]+Y[a])/2);let c=grid.get(k);if(!c)grid.set(k,c=[]);c.push(i)}
  const lost=e=>{for(let g=0;g<5;g++){const m=N.wm[e];if(m!=NONE&&m>>1!=e>>1)e=m^1;else return!N.wt[e]}return true}
  const ends=new Map();for(let e=0;e<N.wt.length;e++)if(N.wt[e]&&!lost(e^1)){const i=N.wt[e]-1;let l=ends.get(i);if(!l)ends.set(i,l=[]);l.push(e)}
  const joins=new Map();for(let e=0;e<N.wp.length;e++)if(N.wp[e]){const l=rings+(e>>1),i=e&1?q0[l+1]-1:q0[l],j=N.wp[e]-1;for(const[a,b]of[[i,j],[j,i]]){let z=joins.get(a);if(!z)joins.set(a,z=[]);z.push(b)}}
  // crossings: where they start, how long, who is on them
  const ex=e=>{const c=e>>1;return e&1?[(D.xa[c]+D.xu[c])/20,(D.xb[c]+D.xv[c])/20]:[D.xa[c]/20,D.xb[c]/20]},cl=c=>hyp(D.xu[c],D.xv[c])/20,onX=new Map(),pt=(e,off,back)=>{const c=e>>1,l=cl(c),ux=D.xu[c]/20/l,uy=D.xv[c]/20/l,s=e&1?1:-1,[x,y]=ex(e);return[x-uy*off+ux*s*back,y+ux*off+uy*s*back]}
  const all=[],act=new Set();let T=0,X0=0,Y0=0,cx=1e9,cy=1e9,cr=0,scale=1,want=0,ids=1
  const seats=new Set(),HS=new Map()
  // things that stand on the pavement: x, y, radius, in squares of 4 m
  const SO=new Map(),so=(x,y,r)=>{const k=(Math.floor(x/4)+4096)*8192+Math.floor(y/4)+4096,l=SO.get(k);l?l.push(x,y,r):SO.set(k,[x,y,r])},A1=o.a1||TAU/256
  for(const[n,r,q]of[['sig',.14,20],['lamp',.13,20],['hyd',.18,20],['basket',.32,20],['post',.3,20],['meter',.18,20],['rack',.3,20],['pyl',.32,20],['dock',.42,20],['tr',.17,10]])for(let i=0,a=D[n+'x'],b=D[n+'y'];a&&i<a.length;i++)so(a[i]/q,b[i]/q,r)
  for(const[n,h,r]of[['link',.32,.2],['news',.95,.98],['bench',.65,.26]])for(let i=0;D[n+'x']&&i<D[n+'x'].length;i++)for(const e of n=='news'?[-1.35,-.45,.45,1.35]:[-1,0,1]){const a=D[n+'a'][i]*A1;so(D[n+'x'][i]/20-Math.sin(a)*h*e,D[n+'y'][i]/20+Math.cos(a)*h*e,r)}
  for(let i=0;D.stairsx&&i<D.stairsx.length;i++){const a=D.stairsa[i]*A1,L=D.stairsl[i]/10;for(let t=.8;t<L;t+=.8)so(D.stairsx[i]/20+Math.cos(a)*t,D.stairsy[i]/20+Math.sin(a)*t,.95)}
  function free(p,e,push){let hit=false;for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){const l=SO.get((Math.floor(p.x/4)+a+4096)*8192+Math.floor(p.y/4)+b+4096);if(l)for(let i=0;i<l.length;i+=3){const dx=p.x-l[i],dy=p.y-l[i+1],R=l[i+2]+e,d2=dx*dx+dy*dy;if(d2>=R*R)continue;hit=true;if(!push)return false;const d=Math.sqrt(d2)||.01,m=Math.min(R-d,.05),u=(dx-dy*.5)/d/1.12,v=(dy+dx*.5)/d/1.12;p.x+=u*m;p.y+=v*m;if(p.mode==0){p.ox+=u*m;p.oy+=v*m}}}return!hit}
  // the same for the wheel of a bicycle: gives back where it may be
  function out(x,y,r){for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){const l=SO.get((Math.floor(x/4)+a+4096)*8192+Math.floor(y/4)+b+4096);if(l)for(let i=0;i<l.length;i+=3){const dx=x-l[i],dy=y-l[i+1],R=l[i+2]+r,d2=dx*dx+dy*dy;if(d2>=R*R)continue;const d=Math.sqrt(d2)||.01;x=l[i]+dx/d*R;y=l[i+1]+dy/d*R}}return[x,y]}
  function pos(i,f,q){const a=nxt(i);const ha=H[i]*q,hb=H[a]*q;return[X[i]+nX[i]*ha+(X[a]+nX[a]*hb-X[i]-nX[i]*ha)*f,Y[i]+nY[i]*ha+(Y[a]+nY[a]*hb-Y[i]-nY[i]*ha)*f]}
  const fold=(i,q)=>{const a=nxt(i);if(a<0||!len[i])return false;const ha=H[i]*q,hb=H[a]*q;return(X[a]+nX[a]*hb-X[i]-nX[i]*ha)*(X[a]-X[i])+(Y[a]+nY[a]*hb-Y[i]-nY[i]*ha)*(Y[a]-Y[i])<=0}
  const side=(dir,l)=>{const r=rnd();return l>=rings?-dir*(.1+.75*r):rnd()<.8?-dir*(.12+.8*r):(r*2-1)*.9}
  function person(seed){const w=who(seed);return{id:ids++,seed,w,clip:w.clip,v:0,v0:w.speed,x:0,y:0,h:0,ph:rnd(),i:0,s:0,dir:1,q:0,qt:0,ox:0,oy:0,mode:0,goal:0,far:0,t:0,c:-1,e:0,off:0,k:0,lead:null,fol:null,sd:0,wait:rnd(),skip:-1,jay:rnd()<.35,gone:0,dodge:0,slow:0,hurry:0,want:undefined,mv:0,st:0,pose:4,kx:0,ky:0,kb:undefined,on:undefined,last:undefined,face:0,tx:0,ty:0,z:undefined,b:0,age:0,jog:0}}
  function put(p,i,f,dir){p.i=i;p.s=f*len[i];p.dir=dir;p.q=p.qt=side(dir,own[i]);[p.x,p.y]=pos(i,f,p.q);const a=nxt(i);p.h=Math.atan2((Y[a]-Y[i])*dir,(X[a]-X[i])*dir);p.goal=p.h+(rnd()-.5)*.9;p.far=120+rnd()*500;if(own[i]>=rings&&p.w.sport&&!p.jog&&rnd()<.6){p.jog=1;p.w={...p.w,clip:3,stride:1.22*(p.w.height||1.7)};p.clip=3;p.v0=2.6+rnd()*.7}}
  const seed=()=>rnd()*2147483647|0
  function spawn(i){const l=len[i],n=N.wd[i]/400*l*scale;let k=Math.floor(n+rnd());while(k-->0&&all.length<o.cap){const f=rnd(),park=own[i]>=rings,r=rnd(),wide=H[i]>.75;if(!park&&wide&&r<.045){talk(i,f,2+(rnd()<.35?1:0)+(rnd()<.12?1:0));k--;continue}
      const p=person(seed());put(p,i,f,rnd()<.5?1:-1);if(!park&&wide&&r<.12||park&&r<.05&&!p.jog)stop(p,15+rnd()*70);all.push(p);if(p.mode==0&&!p.jog&&H[i]>.55&&rnd()<.2&&all.length<o.cap)pair(p)}}
  function pair(p){const b=person(seed());b.lead=p;p.fol=b;b.sd=p.q*p.dir>0?-.68:.68;b.v0=p.v0=Math.min(p.v0,b.v0)*.95;if(b.clip>2)b.clip=0;if(p.clip>2)p.clip=0;b.h=p.h;b.x=p.x-Math.sin(p.h)*b.sd;b.y=p.y+Math.cos(p.h)*b.sd;all.push(b)}
  // somebody stands still, near the houses, back to the wall
  function stop(p,t){p.mode=5;p.t=t;p.v=0;const wall=rnd()<.75;p.qt=p.q=wall?.8+.2*rnd():p.q;[p.x,p.y]=pos(p.i,p.s/(len[p.i]||1),p.q);const j=p.i;if(wall)p.h=Math.atan2(-nY[j],-nX[j])+(rnd()-.5)*.9;p.pose=rnd()<.6?5:4}
  function talk(i,f,n){const q=rnd()<.6?.75:rnd()-.5,[x,y]=pos(i,f,q),a0=rnd()*TAU,r=n>2?.62:.48,t=30+rnd()*90;for(let k=0;k<n&&all.length<o.cap;k++){const p=person(seed()),a=a0+TAU*k/n;put(p,i,f,rnd()<.5?1:-1);p.mode=6;p.pose=6;p.tx=x;p.ty=y;p.t=t+rnd()*3;p.x=x+Math.cos(a)*r;p.y=y+Math.sin(a)*r;if(!free(p,.2)){p.mode=0;[p.x,p.y]=[x,y]}p.h=a+Math.PI+(rnd()-.5)*.3;p.v=0;all.push(p)}}
  // every bench near you may have somebody on it
  function sit(){if(!D.benchx)return;for(let b=0;b<D.benchx.length;b++){const x=D.benchx[b]/20,y=D.benchy[b]/20,d=hyp(x-X0,y-Y0);if(d>cr){seats.delete(b);continue}if(seats.has(b))continue;seats.add(b);const r=rnd();if(r>.42*scale||all.length>=o.cap)continue;const a=D.bencha[b]*(o.a1||Math.PI*2/256),n=r<.12*scale?2:1;for(let k=0;k<n;k++){const p=person(seed());p.mode=7;p.pose=7;p.b=b;const w=n==2?(k?.42:-.42):(rnd()-.5)*.9;p.x=x-Math.sin(a)*w;p.y=y+Math.cos(a)*w;p.h=a;p.t=1e9;all.push(p)}}}
  // may somebody on foot step off the kerb now
  function green(c,L,v,p){const j=N.wj[c],g=N.wg[c];if(j==NONE||g>1||N.jt[j]!=1){if(!o.gap)return true;return o.gap(c)>Math.min(6,2.2+L*.32)}const f=o.phase?o.phase(j,1-g,T):0;if(f<20&&f>2.2+p.wait*1.5)return true;if(p.jay&&L<16&&o.gap&&p.wait*3>1)return o.gap(c)>L/v+2.5;return false}
  function take(p,e){ // walk to the kerb of crossing end e
    p.mode=1;spot(p,e,.45,1.6)}
  // a free place at the kerb, on the right-hand side of the crossing
  function spot(p,e,b0,b1){leave(p);p.e=e;p.c=e>>1;let l=kerb.get(e),best=-1;if(!l)kerb.set(e,l=[]);for(let z=0;z<7;z++){const off=(e&1?1.75:.3)+rnd()*1.5,bk=b0+rnd()*(b1-b0)*(1+l.length*.12),[x,y]=pt(e,off,bk);let d=free({x,y},.25)?9:.01;for(const w of l)d=Math.min(d,hyp(w.kx-x,w.ky-y));if(d>best){best=d;p.off=off;p.kx=x;p.ky=y}if(d>.75)break}l.push(p);p.kb=e}
  const kerb=new Map(),leave=p=>{if(p.kb===undefined)return;const l=kerb.get(p.kb),i=l.indexOf(p);if(i>=0)l.splice(i,1);p.kb=undefined}
  function corner(p,i){p.skip=-1;const l=ends.get(i);if(l){const here=p.goal;let best=-1,b=-1;for(const e of l){const c=e>>1;if(c===p.last)continue;const a=Math.atan2(D.xv[c],D.xu[c])+(e&1?Math.PI:0),k=Math.cos(turn(a-here));if(k>b){b=k;best=e}}if(best>=0&&rnd()<(b>.75?.86:b>.35?.4:b>-.2?.10:.02)){take(p,best);return true}}
    const z=joins.get(i);if(z&&rnd()<.45){const j=z[rnd()*z.length|0],a=nxt(j)<0?-1:rnd()<.5&&prv(j)>=0?-1:1;hop(p,j,a);return true}return false}
  // step over onto another line without a jump: the difference melts away while walking
  const seg=(j,d)=>{for(let g=0;g<8;g++){const i=d>0?(nxt(j)<0?-1:j):prv(j);if(i<0||bit(N.wf,i))return-1;if(len[i])return i;j=d>0?nxt(j):i}return-1}
  function hop(p,j,dir){let i=seg(j,dir);if(i<0)i=seg(j,dir=-dir);if(i<0){p.gone=1;return}p.i=i;p.s=dir>0?0:len[i];p.dir=dir;p.qt=p.q=side(dir,own[i]);const[x,y]=pos(i,dir>0?0:1,p.q);p.ox=p.x-x;p.oy=p.y-y;p.mode=0;p.far-=0}
  function land(p,e){const c=e>>1;const m=N.wm[e];if(m!=NONE&&m>>1!=c){p.mode=1;spot(p,m,.1,.7);return}if(!N.wt[e]){p.gone=1;return}const j=N.wt[e]-1;p.last=c;const a=nxt(j),b=prv(j),d1=a<0?-2:Math.cos(turn(Math.atan2(Y[a]-Y[j],X[a]-X[j])-p.goal)),d2=b<0?-2:Math.cos(turn(Math.atan2(Y[b]-Y[j],X[b]-X[j])-p.goal));
    // walk on in the direction one was going, also around the corner
    let g1=d1,g2=d2;let u=j,L=0;while(L<14){const z=nxt(u);if(z<0)break;L+=len[u];u=z}if(u!=j)g1=Math.cos(turn(Math.atan2(Y[u]-Y[j],X[u]-X[j])-p.goal));u=j;L=0;while(L<14){const z=prv(u);if(z<0)break;u=z;L+=len[u]}if(u!=j)g2=Math.cos(turn(Math.atan2(Y[u]-Y[j],X[u]-X[j])-p.goal));hop(p,j,g1+rnd()*.3>g2+rnd()*.3?1:-1)}
  const enter=p=>{let l=onX.get(p.c);if(!l)onX.set(p.c,l=[]);l.push(p);p.on=p.c},exit=p=>{if(p.on===undefined)return;const l=onX.get(p.on),i=l.indexOf(p);if(i>=0)l.splice(i,1);p.on=undefined}
  function go(p,tx,ty,v,dt){const dx=tx-p.x,dy=ty-p.y,d=hyp(dx,dy);p.v+=(Math.min(v,d*2.2+.25)-p.v)*Math.min(1,dt*5);const m=Math.min(d,p.v*dt);if(d>1e-4){p.x+=dx/d*m;p.y+=dy/d*m;p.want=Math.atan2(dy,dx)}p.mv=m;return d-m}
  function walk(p,dt){ // along the line
    let v=p.v0*(p.hurry?1.25:1);if(p.slow>0){v*=1-p.slow;p.slow-=dt*1.4}p.v+=(v-p.v)*Math.min(1,dt*4);let m=p.v*dt;p.far-=m;if(p.far<0){p.far=150+rnd()*500;p.goal+=(rnd()-.5)*2.6;if(rnd()<.1&&own[p.i]<rings&&H[p.i]>.7&&!p.fol){p.last=undefined;stop2(p);return}}
    p.s+=m*p.dir;let g=0;while(g++<6){if(p.dir>0&&p.s>=len[p.i]){const j=nxt(p.i);if(j<0){p.gone=1;return}p.s-=len[p.i];const r=p.s;if(j!==p.skip&&corner(p,j))return;if(nxt(j)<0||bit(N.wf,j)){end(p,j);return}p.i=j;p.s=r;if(fold(j,p.q))p.s=len[j]+r}else if(p.dir<0&&p.s<0){const j=p.i;if(corner(p,j))return;const k=prv(j);if(k<0||bit(N.wf,k)){end(p,j);return}p.i=k;p.s+=len[k];if(fold(k,p.q))p.s-=len[k]}else break}
    p.q+=clamp(p.qt-p.q,-dt*.55/Math.max(.4,H[p.i]),dt*.55/Math.max(.4,H[p.i]));const k=Math.exp(-m*.8);p.ox*=k;p.oy*=k;const[x,y]=pos(p.i,clamp(p.s/(len[p.i]||1),0,1),p.q),dx=x+p.ox-p.x,dy=y+p.oy-p.y,d=hyp(dx,dy),z=d>m*1.22+.003?(m*1.22+.003)/d:1,nx=p.x+dx*z,ny=p.y+dy*z;if(z<1){p.ox=nx-x;p.oy=ny-y}p.mv=d*z;if(p.mv>m*.3&&p.mv>1e-3)p.want=Math.atan2(dy,dx);p.x=nx;p.y=ny}
  // the way is shut (scaffold, no pavement) or a park path ends: turn round
  function end(p,j){const z=joins.get(j);if(z){hop(p,z[rnd()*z.length|0],rnd()<.5?1:-1);return}const d=-p.dir;if(d<0?prv(j)<0||bit(N.wf,prv(j)):nxt(j)<0||bit(N.wf,j)){p.gone=1;return}hop(p,j,d);p.goal=p.h+Math.PI}
  function stop2(p){p.mode=5;p.t=6+rnd()*25;p.pose=rnd()<.7?5:4}
  function step(dt,time){T=time;const slow=(time*5|0)!==(step.l|0);if(slow){step.l=time*5|0;hash()}
    let k=0;for(let i=0;i<all.length;i++){const p=all[i];if(p.gone){exit(p);leave(p);if(p.fol){p.fol.lead=null;p.fol.gone=1}if(p.lead)p.lead.fol=null;continue}all[k++]=p;p.want=undefined;p.mv=0;p.st=0
      if(p.lead){const a=p.lead;let tx,ty;const c=Math.cos(a.h),s=Math.sin(a.h),nar=a.mode==0&&(H[a.i]<.55||Math.abs(a.q+a.dir*p.sd/H[a.i])>1.02);tx=a.x+(nar?-c*.95:-s*p.sd-c*.08);ty=a.y+(nar?-s*.95:c*p.sd-s*.08);const dx=tx-p.x,dy=ty-p.y,d=hyp(dx,dy);if(p.v===0&&d>3||d>6){p.x=tx;p.y=ty}else{const m=Math.min(d,Math.min(2.3,Math.max(a.v,.3)*1.35+d*.6)*dt);if(d>.02){p.x+=dx/d*m;p.y+=dy/d*m}p.mv=m;p.v=m/dt}p.t=a.v<.1?p.t+dt:0;p.want=p.v>.45&&d>.12?Math.atan2(dy,dx):a.v>.15?a.h:a.mode==2?a.h:a.h+(p.sd>0?-1:1)*.9;p.st=a.v<.1&&(p.v<.22||p.t>1.5)?1:0;p.pose=a.mode==5?6:4}
      else switch(p.mode){
        case 0:if(slow&&(p.id+(T*5|0)&1)==0)look(p);walk(p,dt);break
        case 1:{const d=go(p,p.kx,p.ky,p.v0,dt);if(d<1.4&&green(p.c,cl(p.c),p.v0,p)){start(p)}else if(d<.12){p.mode=2;p.v=0;const c=p.c,a=Math.atan2(D.xv[c],D.xu[c])+(p.e&1?Math.PI:0);p.face=a+(rnd()-.5)*.5;p.t=0}break}
        case 2:p.v=0;p.st=1;p.pose=p.clip==1?5:4;p.want=p.face;p.t+=dt;if(slow&&green(p.c,cl(p.c),p.v0,p))start(p);else if(p.t>75){p.t=0;p.goal+=1.5;leave(p);land(p,p.e)}break
        case 3:{const c=p.c,j=N.wj[c],g=N.wg[c];let v=p.v0;if(j!=NONE&&g<2&&N.jt[j]==1&&o.phase&&o.phase(j,1-g,T)>20)v=Math.max(v*1.3,1.75);else v*=1.06;if(p.slow>0){v*=1-p.slow*.6;p.slow-=dt*1.4}const d=go(p,p.tx,p.ty,v,dt);const l=cl(c),x=(p.x-D.xa[c]/20)*D.xu[c]/20/l+(p.y-D.xb[c]/20)*D.xv[c]/20/l;p.k=x;if(d<.3||(p.e&1?x<-.2:x>l+.2)){exit(p);land(p,p.e^1)}break}
        case 5:case 6:if(p.mode==6)p.want=Math.atan2(p.ty-p.y,p.tx-p.x);p.v=0;p.st=1;p.t-=dt;if(p.t<0){p.mode=0;p.goal=p.h=p.h;const[x,y]=pos(p.i,clamp(p.s/(len[p.i]||1),0,1),p.q);p.ox=p.x-x;p.oy=p.y-y;p.qt=side(p.dir,own[p.i]);const a=nxt(p.i);p.goal=Math.atan2((Y[a]-Y[p.i])*p.dir,(X[a]-X[p.i])*p.dir)}break
        case 7:p.st=1;break}
      if(o.ride&&p.mode!=7)aside(p,dt)
      if(p.mode!=7&&p.mv>0)free(p,.24,1)
      {const l=p.lead&&!p.lead.gone?p.lead:p;let z=low[own[l.i]]&&l.mode!=7?0:.15;if(l.mode==3){const L=cl(l.c),k=Math.min(l.k,L-l.k);z=k>.45?0:k<-.35?.15:.15*(.45-k)/.8}p.z=p.z===undefined?z:p.z+(z-p.z)*Math.min(1,dt*12)}
      if(p.want!==undefined){const t=turn(p.want-p.h),m=dt*(p.st?2.6:3.4);p.h+=clamp(t,-m,m)}p.ph+=p.mv/p.w.stride;if(p.ph>1e4)p.ph-=1e4
      if(slow){const d=hyp(p.x-X0,p.y-Y0);if(d>cr+22||all.length>want*1.15&&!p.fol&&!p.lead&&rnd()<.08&&!(o.sees&&o.sees(p.x,p.y)))p.gone=1}}
    all.length=k;if(slow)refill()}
  function start(p){leave(p);p.mode=3;[p.tx,p.ty]=pt(p.e^1,clamp(p.off+(rnd()-.5)*.6,.3,3.2),.3);p.k=p.e&1?cl(p.c):0;p.goal=p.goal;enter(p)}
  // a bicycle comes: whoever is in its way hops aside, whoever is about to step in front of it waits
  function aside(p,dt){const dx=p.x-o.px,dy=p.y-o.py;if(Math.abs(dx)>24||Math.abs(dy)>24)return;const V=o.v;if(V<.8)return;const c=o.vx/V,s=o.vy/V,a=dx*c+dy*s,R=Math.min(15,1.1+V*(o.ring?1.9:1.15));if(a<-.8||a>R)return;let l=-dx*s+dy*c;const L=Math.abs(l);if(L<1){const g=L<.04?(p.id&1?1:-1):l>0?1:-1,m=Math.min(1-L,dt*Math.min(3.1,1.3+V*.24)),x=p.x-s*g*m,y=p.y+c*g*m;if(o.wall&&o.wall(x,y)||!free({x,y},.2)&&L>.45)return;p.x=x;p.y=y;if(p.mode==0){p.ox-=s*g*m;p.oy+=c*g*m}p.mv+=m;if(p.st&&m>dt*.4){p.st=0;p.want=Math.atan2(c*g,-s*g)}p.slow=Math.max(p.slow,.4)}
    else if(L<2.6&&a>.4&&(p.mode==3||p.mode==0)&&(-Math.cos(p.h)*s+Math.sin(p.h)*c)*l<-.3*L)p.slow=Math.max(p.slow,p.mode==3?1.5:.95)}
  function hash(){HS.clear();for(const p of all){const k=(Math.floor(p.x/2.5)+16384)*32768+Math.floor(p.y/2.5)+16384;const l=HS.get(k);l?l.push(p):HS.set(k,[p])}}
  // see who comes towards you and step aside early
  function look(p){const c=Math.cos(p.h),s=Math.sin(p.h),fx=Math.floor((p.x+c*1.6)/2.5),fy=Math.floor((p.y+s*1.6)/2.5);let bd=9,b=null,bl=0,by=0;const see=(x,y,o_)=>{const dx=x-p.x,dy=y-p.y,a=dx*c+dy*s,l=-dx*s+dy*c;if(a>-.45&&a<=.45&&Math.abs(l)<.5&&o_!==1)by=l>0||l==0&&p.id>o_.id?1:-1;if(a>.1&&a<3.4&&Math.abs(l)<.62&&a<bd){bd=a;b=o_;bl=l}};for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const w of HS.get((fx+i+16384)*32768+fy+j+16384)||[])if(w!==p&&w!==p.fol)see(w.x,w.y,w);if(o.walk&&!(o.ride&&o.v>.8))see(o.px,o.py,1);if(by){p.qt=clamp(p.q-by*.55*p.dir/Math.max(.45,H[p.i]),-1,1);p.dodge=T+2.5;if(by>0)p.slow=.35}else if(b){const w=bl>0?-1:1,lat=.75*w*p.dir/Math.max(.45,H[p.i]);p.qt=clamp(p.q+lat,-1,1);if(Math.abs(p.qt-p.q)<.2)p.qt=clamp(p.q-lat,-1,1);const v=b===1?0:b.v*Math.cos(turn(b.h-p.h));p.dodge=T+2.5;if(bd<1.5&&v<p.v)p.slow=bd<.8?.85:.45;else if(v>0&&v<p.v&&bd<2.2)p.slow=.2}else if(p.dodge&&T>p.dodge){p.dodge=0;p.qt=side(p.dir,own[p.i])}}
  // is somebody on this crossing where a car wants to drive: metres along it, room to both sides
  function block(c,m,kd){const l=onX.get(c);if(o.walk&&o.px!==undefined){const L=cl(c),dx=o.px-D.xa[c]/20,dy=o.py-D.xb[c]/20,u=D.xu[c]/20/L,v=D.xv[c]/20/L,a=dx*u+dy*v,b=-dx*v+dy*u;if(b>-1&&b<4.4&&Math.abs(a-m)<2.4&&!(o.ride&&o.v>1.5&&Math.abs(-o.vx*v+o.vy*u)>.6*o.v))return true}if(!l)return false;for(const p of l){const d=(m-p.k)*(p.e&1?-1:1);if(d>-1.9&&d<(kd==1&&p.v>.2?3.2:4.2))return true}return false}
  const segs=[];let cr0=0;const count=(x,y,R)=>{let n=0;for(let a=Math.floor((x-R)/CELL);a<=Math.floor((x+R)/CELL);a++)for(let b=Math.floor((y-R)/CELL);b<=Math.floor((y+R)/CELL);b++)for(const i of grid.get((a+4096)*8192+b+4096)||[])if(hyp(X[i]-x,Y[i]-y)<R)n+=N.wd[i]/400*len[i];return n}

  let tight=1;function around(x,y,R0){X0=x;Y0=y;o.px=x;o.py=y;if(hyp(x-cx,y-cy)<9&&R0==cr0)return;cr0=R0;if(hyp(x-cx,y-cy)>R0){tight=1;let n=0;for(let k=0;k<2;k++){n=count(x,y,R0*tight)*base;if(n>o.cap)tight=Math.max(.62,tight*Math.sqrt(o.cap/n))}}const R=R0*tight;const jump=hyp(x-cx,y-cy)>R||cx>1e8;cx=x;cy=y;const grown=R!=cr;cr=R;const now=new Set();let n=0;segs.length=0;const c0=Math.floor((x-R)/CELL),c1=Math.floor((x+R)/CELL),d0=Math.floor((y-R)/CELL),d1=Math.floor((y+R)/CELL);for(let a=c0;a<=c1;a++)for(let b=d0;b<=d1;b++)for(const i of grid.get((a+4096)*8192+b+4096)||[]){const j=nxt(i);if(hyp((X[i]+X[j])/2-x,(Y[i]+Y[j])/2-y)>R)continue;now.add(i);n+=N.wd[i]/400*len[i];segs.push(i)}
    raw=n;want=Math.min(o.cap*.94,n*base);if(n*base>o.cap)tight=Math.max(.62,Math.min(1,tight*Math.sqrt(o.cap/(n*base))));else if(n*base<o.cap*.8)tight=Math.min(1,tight*1.05);scale=want/(n||1);if(jump)drop();for(const i of now)if(!act.has(i)){if(jump||!see(i))spawn(i)}act.clear();for(const i of now)act.add(i);if(jump||rnd()<.3)sit()}
  let raw=0,base=1;const see=i=>o.sees&&o.sees(X[i],Y[i])&&hyp(X[i]-X0,Y[i]-Y0)<cr*.8
  // people leave the circle, others come in where you do not look
  function refill(){if(all.length>=want||!segs.length)return;for(let z=0;z<6;z++){const i=segs[rnd()*segs.length|0],j=nxt(i),d=hyp((X[i]+X[j])/2-X0,(Y[i]+Y[j])/2-Y0);if(d<cr*.55||rnd()*70>N.wd[i]*Math.min(1,len[i]/20)||d<cr*.86&&o.sees&&o.sees(X[i],Y[i]))continue;const p=person(seed());put(p,i,rnd(),0);const a=Math.atan2(Y[j]-Y[i],X[j]-X[i]);p.dir=Math.cos(a)*(X0-X[i])+Math.sin(a)*(Y0-Y[i])>0?1:-1;put(p,i,p.s/(len[i]||1),p.dir);p.goal=Math.atan2(Y0-p.y,X0-p.x)+(rnd()-.5)*1.4;all.push(p);if(!p.jog&&rnd()<.18&&H[i]>.55)pair(p)}}
  function drop(){for(const p of all){exit(p);p.gone=1}all.length=0;onX.clear();kerb.clear();act.clear();seats.clear()}
  // the nearest place on a pavement, near the kerb
  function spot_(x,y){let b=1e9,r=null;for(let i=0;i<q0[rings];i++){if(Math.abs(X[i]-x)>90||Math.abs(Y[i]-y)>90||!len[i]||bit(N.wf,i)||H[i]<.5)continue;const a=nxt(i),dx=X[a]-X[i],dy=Y[a]-Y[i],f=clamp(((x-X[i])*dx+(y-Y[i])*dy)/(len[i]*len[i]),.02,.98),p=pos(i,f,-.95),d=hyp(p[0]-x,p[1]-y);if(d<b){b=d;r=p}}return r}
  o.cap??=600
  // too many for this computer: some of those far away or out of sight go at once
  function trim(){let n=all.length-want;const L=all.filter(p=>!p.lead&&!p.gone&&(hyp(p.x-o.px,p.y-o.py)>40||o.sees&&!o.sees(p.x,p.y)));while(n>0&&L.length){const i=rnd()*L.length|0,p=L[i];L[i]=L[L.length-1];L.pop();p.gone=1;n-=p.fol?2:1}}
  return{trim,out,nearest:spot_,all,step,around,block,clear(){drop();cx=1e9},get base(){return base},set base(v){if(v!==base){base=v;cr0=-1}},o,rings,NV,X,Y,H,stat:()=>({n:all.length,want:want|0,raw:raw|0,modes:all.reduce((m,p)=>{const k=p.lead?'l':p.mode;m[k]=(m[k]||0)+1;return m},{}),crossing:[...onX.values()].reduce((s,l)=>s+l.length,0)})}
}
