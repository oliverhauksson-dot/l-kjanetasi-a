// Puts the traffic and the people of traffic.js and walkers.js on the screen: moving cars, parked cars, people, cyclists, and painted cars far away.
import {T,U,Q,touch,weak,cam,hash,day,clamp} from './core.js?2'
import * as F from './fleet.js?2'
import * as C from './crowd.js?2'
import {makeTraffic} from './traffic.js?2'
import {makeWalkers} from './walkers.js?2'
const light=touch||weak,A1=Math.PI*2/256
// how far things reach (metres) and how many there may be
const S={cars:light?270:520,parked:light?170:400,people:touch?95:weak?110:175,cap:touch?230:weak?260:800,q:1}
let tr,wk,moving,still,crowd,wheels,D,N,ready=false,on=false,T0=0
const fr=new T.Frustum(),m4=new T.Matrix4(),sp=new T.Sphere(new T.Vector3(),1)
export const life=()=>({tr,wk,S,moving,still,crowd,wheels,stat,bump,near,run(sec){for(let i=0;i<sec*20;i++){U.uT.value+=.05;tr.step(.05,U.uT.value);if(wk.all.length)wk.step(.05,U.uT.value)}}})
export const stat={step:0,draw:0,cars:0,people:0,parked:0}
const seen=(x,y,r=3)=>{sp.center.set(x,1,-y);sp.radius=r;return fr.intersectsSphere(sp)}
// ---------- parked cars: the same car always stands in the same place
const PK=[[.24,0],[.36,1],[.13,2],[.03,9],[.075,6],[.02,3],[.012,5],[.02,7]]
function parkedKind(b,two){let r=hash(b*2+7919);if(r>.955)return-1;r=hash(b*3+17)*.887;for(const[p,k]of PK){r-=p;if(r<0)return k==7&&!two?6:k}return 1}
const pseed=b=>hash(b*5+101)*2147483647|0
let near=new Map(),px=1e9,py=1e9,pr=0,pn=0
function park(x,y,h){const R=h>S.parked*1.6?0:S.parked*S.q;if(Math.hypot(x-px,y-py)<Math.min(14,4+h*.1)&&R===pr)return;px=x;py=y;pr=R;near.clear();pn=0;still.begin(x,h,-y);let skip=-1
  if(R)tr.parked(x,y,R,(X,Y,a,b,i,z,next)=>{if(b===skip)return;const k=parkedKind(b,next);if(k<0)return;const K=F.KINDS[k],two=k==7,c=Math.cos(a),s=Math.sin(a),fwd=N_dir(i,b,a);let mx=X,my=Y;if(two){skip=b+1;mx+=c*3.05*fwd;my+=s*3.05*fwd}const room=(two?12.2:6.1)-K.len,j=(hash(b*7+3)-.5)*Math.max(0,room-.5),o=(K.front-K.rear)/2,sd=(hash(b*11+1)-.5)*.16;mx+=c*(j-o)-s*sd;my+=s*(j-o)+c*sd;const yaw=a+Math.PI/2+(hash(b*13+9)-.5)*.035
    still.put(k,pseed(b),mx,0,-my,yaw,hash(b)*6,(hash(b*17)-.5)*(hash(b*19)<.25?.7:.05),8,0);pn++
    if(Math.abs(X-x)<40&&Math.abs(Y-y)<40)near.set(b,[mx,my,a,k])})
  still.end();stat.parked=pn;U.uPark.value.set(x,-y,R)}
// the next slot along the street lies ahead of a car, or behind it on the left side of a two-way street
const N_dir=(i,b,a)=>{const n=N.kn[i],left=b-off[i]<n;return tr.TWO[i]&&left?-1:1};let off
// ---------- cars painted on the road far away: one dot of this picture for every parking place
function paint(){let n=0;off=new Uint32Array(N.kn.length+1);for(let i=0;i<N.kn.length;i++)off[i+1]=off[i]+N.kn[i]*2;n=off[N.kn.length];const W=512,H=Math.ceil(n/W),A=new Uint8Array(W*H*4),bit=(a,i)=>a[i>>3]>>(7-(i&7))&1,tint=F.tint||(()=>[.1,.1,.11]);for(let b=0;b<n;b++)if(bit(N.kb,b)){const k=parkedKind(b,0);if(k<0)continue;const c=tint(k,pseed(b));for(let z=0;z<3;z++)A[b*4+z]=Math.sqrt(clamp(c[z],0,1))*255;A[b*4+3]=k==6?200:k==2||k==9?150:100}
  const t=new T.DataTexture(A,W,H);t.needsUpdate=true;U.uSlots.value=t}
// ---------- one picture
// the cars and the people can be made while the map is still on its way: they don't need it
export const early=()=>{for(const f of[F.fleet,C.crowd])f().catch(()=>{})} // what goes wrong is heard in start()
export async function start(d,n){D=d;N=n;await Promise.all([F.fleet(),C.crowd()]);const o={bikes:1,sees:(x,y)=>seen(x,y,3),block:(c,m,k)=>wk.block(c,m,k)};tr=makeTraffic(D,N,F.KINDS,o);wk=makeWalkers(D,N,C.person,{cap:S.cap,a1:A1,gap:c=>tr.gap(c),phase:(j,g,t)=>tr.phase(j,g,t),sees:(x,y)=>seen(x,y,1.5)})
  moving=F.layer({near:light?24:60,mid:light?90:260,far:light?500:1500});still=F.layer({near:light?20:46,mid:light?120:360,far:light?900:3600});crowd=C.layer({near:touch?10:20,mid:touch?70:150,far:light?240:900});wheels=C.bikes();paint();night();ready=true}
export function night(){if(!tr)return;tr.scale=(day.night?.72:1)*S.q;wk.base=(day.night?.55:1)*S.q}
// a slow machine gets fewer cars and people
export function more(){if(S.q>.99)return false;S.q=Math.min(1,S.q/.8);S.cars/=.9;S.people/=.92;if(wk)wk.o.cap=S.cap*S.q|0;night();px=1e9;return true}
let thin=false
export function less(){if(S.q<.35)return false;thin=true;S.q*=.8;S.cars*=.9;S.people*=.92;if(wk)wk.o.cap=S.cap*S.q|0;night();px=1e9;return true}
export const kerb=(x,y)=>wk?wk.nearest(x,y):null
export const warm=()=>{px=1e9;if(tr){tr.clear();wk.clear()}}
let far=false,low=false
// me: the bicycle you ride (ride.js), or nothing. This one is always drawn from the same person
export const ME=13020
export function step(dt,walk,me){if(!ready)return;const x=cam.position.x,h=cam.position.y,y=-cam.position.z,t0=performance.now(),time=U.uT.value;m4.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);fr.setFromProjectionMatrix(m4)
  const up=h>900;if(up){if(!far){far=true;tr.clear();wk.clear();for(const l of[moving,crowd,wheels]){l.begin(x,h,-y);l.end()}low=false}U.uSim.value.set(0,0,0,(day.night?.72:1)*S.q);park(x,y,h);return}far=false
  // the circle that is really simulated moves ahead of you, where you look
  const e=cam.matrixWorld.elements,fx=-e[8],fz=-e[10],fl=Math.hypot(fx,fz)||1,ah=clamp(h*.9,0,S.cars*.6),R=S.cars+(light?0:Math.round(clamp(h*.5,0,160)/20)*20),cx=x+fx/fl*ah,cy=y-fz/fl*ah;const X=me?me.x:x,Y=me?me.y:y;for(const o of[tr.o,wk.o]){o.walk=walk?1:0;o.ride=me?1:0;o.vx=me?me.vx:0;o.vy=me?me.vy:0;o.v=me?Math.hypot(me.vx,me.vy):0;o.ring=me&&me.bell>0}
  tr.around(cx,cy,R);tr.o.px=X;tr.o.py=Y;low=h<S.people*(low?1.2:1.05);if(low){const f=S.people*.3;wk.around(x+fx/fl*f,y-fz/fl*f,S.people);wk.o.px=X;wk.o.py=Y}else if(wk.all.length)wk.clear();U.uSim.value.set(cx,-cy,R-25,(day.night?.72:1)*S.q)
  if(thin){thin=false;tr.trim();if(low)wk.trim()}
  if(walk)for(const a of tr.all)a.seen=Math.abs(a.x-X)<34&&Math.abs(a.y-Y)<34?1:0
  if(me&&room){room=false;for(const a of tr.all)if(!a.gone&&Math.hypot(a.x-X,a.y-Y)<9+(a.bus?6:0))tr.kill(a)}
  const n=Math.max(1,Math.ceil(dt/.034));for(let i=1;i<=n;i++){const t=time-dt+dt*i/n;tr.step(dt/n,t);if(low)wk.step(dt/n,t)}if(me&&low)meet(me,dt);const t1=performance.now()
  moving.begin(x,h,-y);wheels.begin(x,h,-y);if(me)U.uHop.value.set(me.x,-me.y,me.z-me.g+.55*Math.sin(me.nose));else U.uHop.value.z=0;if(me){wheels.arms=me.eyes;wheels.put(ME,me.x,me.z+.55*Math.sin(me.nose),-me.y,me.h+Math.PI/2,me.roll,me.tip,me.steer,me.ped,me.pitch-me.nose,me);wheels.arms=false}let nc=0;const B=F.KINDS
  const r2=(R-25)**2;for(const a of tr.all){const l=a.bus?9:5;if((a.x-cx)**2+(a.y-cy)**2>r2||!seen(a.x,a.y,l))continue;if(a.bike){const k=Math.tan(clamp(a.w,-.6,.6))/a.base;wheels.put(a.seed,a.x,0,-a.y,a.h+Math.PI/2,a.roll,clamp(Math.atan(a.v*a.v*k/9.81),-.45,.45),clamp(a.w,-.5,.5));continue}
    const d=a.p,tn=d&&(a.at||a.s>-1&&d.e===a.e&&Llen(a)-a.s<32)?d.kd:0,st=(a.a<-.7||a.v<.3?1:0)|(a.sg||(tn==1||tn==3?2:tn==2?4:0))|(a.hz||a.hold>0?16:0);moving.put(a.k,a.seed,a.x,0,-a.y,a.h+Math.PI/2,a.roll/B[a.k].rad,a.hz?0:a.w,st,a.pit);nc++}
  moving.end();wheels.end();crowd.begin(x,h,-y);let np=0
  if(low)for(const p of wk.all){if(!seen(p.x,p.y,1.2))continue;const s=p.mode==7?7:p.st?(p.pose||4):p.w.clip;crowd.put(p.seed,p.x,p.z??.15,-p.y,p.h+Math.PI/2,(s>3?time*.09+p.wait*7:p.ph)%1,s);np++}
  crowd.end();park(x,y,h);const t2=performance.now();stat.step+=(t1-t0-stat.step)*.05;stat.draw+=(t2-t1-stat.draw)*.05;stat.cars=tr.all.length;stat.people=wk.all.length;stat.seenCars=nc;stat.seenPeople=np}
const Llen=a=>tr.Len[a.e>>1]
// ---------- riding: a start near a point, cars that stand there are taken away; things on the pavement; people you touch
let room=false;const TWOW={wid:.5,front:1.45,rear:.35,hei:1.7}
export const lane=(x,y,h)=>{room=true;return tr?tr.ride(x,y,h):null}
export const things=(x,y,r)=>wk?wk.out(x,y,r):[x,y]
export const indoors=f=>{if(wk)wk.o.wall=f}
function meet(b,dt){const c=Math.cos(b.h),s=Math.sin(b.h);if(b.z<.6)for(const p of wk.all){const dx=p.x-b.x,dy=p.y-b.y;if(dx*dx+dy*dy>4||p.mode==7)continue;const a=dx*c+dy*s,l=-dx*s+dy*c,f=clamp(a,-.55,.6),u=a-f,d=Math.hypot(u,l);if(d>.46)continue;const g=d||.01,m=.46-d,k=Math.abs(b.v)<.8&&Math.abs(Math.sin(p.h-b.h))>.5?(a>0?1.2:-1.2)*dt:0,X=p.x+((u*c-(l||.01)*s)/g)*m+c*k,Y=p.y+((u*s+(l||.01)*c)/g)*m+s*k;if(!(wk.o.wall&&wk.o.wall(X,Y))){if(p.mode==0){p.ox+=X-p.x;p.oy+=Y-p.y}p.x=X;p.y=Y}if(a>.3&&b.v>1.4){b.jolt=Math.max(b.jolt,.3);b.v=Math.max(1.4,b.v*.72)}}}
// the cars around a point, once for each picture, and those too high to look over
const CL=[];export const tall=[]
// what stands there for good: the two legs of the Washington Square arch, the steps of the Columbus column, the back, the end and the bench of every bus shelter
let FX=null;function fixed(){FX=[];const a=1.0647,p=(x,y,h,l,wid,hei)=>FX.push([x,y,h,{front:l,rear:l,wid,hei}]);if(D.arch)for(const e of[-7,7])p(D.arch[0]-Math.sin(a)*e,D.arch[1]+Math.cos(a)*e,a,3.05,5.2,20);for(const q of D.walls||[])FX.push(q);if(D.column)p(D.column[0],D.column[1],a,4.7,9.4,1)
  for(let i=0;D.shelterx&&i<D.shelterx.length;i++){const x=D.shelterx[i]/20,y=D.sheltery[i]/20,t=D.sheltera[i]*A1,c=Math.cos(t),s=Math.sin(t);p(x-s*2.05,y+c*2.05,t+Math.PI/2,.1,1.35,2.35);p(x-c*.5,y-s*.5,t+Math.PI/2,2.1,.5,.6)}}
export function cars(x,y,R=16){CL.length=tall.length=0;if(!ready)return;const f=(X,Y,a,K)=>{const q=[X,Y,a,K];CL.push(q);if(K.hei>2.1)tall.push(q)};if(!FX)fixed();for(const q of FX)if(Math.abs(q[0]-x)<R&&Math.abs(q[1]-y)<R)f(...q);for(const[a,b,h,k]of near.values())if(Math.abs(a-x)<R&&Math.abs(b-y)<R)f(a,b,h,F.KINDS[k]);for(const a of tr.all)if(Math.abs(a.x-x)<R&&Math.abs(a.y-y)<R)f(a.x,a.y,a.h,a.bike?TWOW:F.KINDS[a.k])}
export function inTall(x,y,e){for(const[X,Y,a,K]of tall){const c=Math.cos(a),s=Math.sin(a),u=(x-X)*c+(y-Y)*s,v=(y-Y)*c-(x-X)*s;if(u<K.front+e&&u>-K.rear-e&&Math.abs(v)<K.wid/2+e)return true}return false}
export function aim(x,y,r){for(const[X,Y,a,K]of CL)[x,y]=box(x,y,X,Y,a,K,r);return[x,y]}
function box(x,y,cx,cy,a,K,e){const dx=x-cx,dy=y-cy;if(Math.abs(dx)>11||Math.abs(dy)>11)return[x,y];const c=Math.cos(a),s=Math.sin(a),u=dx*c+dy*s,v=-dx*s+dy*c,w=K.wid/2+e,f0=K.front+e,r0=K.rear+e;if(u>f0||u<-r0||v>w||v<-w)return[x,y];const q=[f0-u,u+r0,w-v,v+w],m=Math.min(...q),i=q.indexOf(m),U_=i==0?f0:i==1?-r0:u,V_=i==2?w:i==3?-w:v;return[cx+U_*c-V_*s,cy+U_*s+V_*c]}
// ---------- you cannot walk through a car: gives back where you may stand
export function bump(x,y){if(!ready)return[x,y];if(!FX)fixed();for(const q of FX)if(Math.abs(q[0]-x)<9&&Math.abs(q[1]-y)<9)[x,y]=box(x,y,...q,.32);for(const[a,b,h,k]of near.values())[x,y]=box(x,y,a,b,h,F.KINDS[k],.32);for(const a of tr.all)if(!a.bike)[x,y]=box(x,y,a.x,a.y,a.h,F.KINDS[a.k],.32);return[x,y]}
