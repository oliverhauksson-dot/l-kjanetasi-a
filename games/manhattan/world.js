// Manhattan Landscape: the flight over the city, walking, flying, riding a bicycle, places, and the loop that draws it all.
import {T,$,Q,clamp,touch,nap,hash,load,bar,drawn,programs,peek,endPeek,R,scene,cam,view,size,sun,sunDir,U,dome,day,setTime,weak} from './core.js?2'
import {index,build,chunks,stat,off,roff,inside,screens} from './build.js?2'
import {ground,groundReach,REACH} from './ground.js?2'
import {build as stilts,looks as stiltLooks,fence} from './rails.js?2'
import {street as furnish,refill as fillStreet,tick,warm,onChange,waiting} from './street.js?2'
import {early,start as enliven,step as live,bump,night as lifeNight,less,more,warm as lifeWarm,life,kerb,lane,things,indoors,cars,inTall,aim} from './life.js?2'
import {makeRide,makeUnder,makeSound} from './ride.js?2'
import {makeTour} from './tour.js?2'
let D,N,alive=false
const v3=new T.Vector3()
// ---------- which street is this
const NG=new Map()
function names(){let q=0;for(let i=0;i<D.cn.length;i++){const n=D.cn[i];for(let j=1;j<n;j++){const x0=D.cx[q+j-1]/4,y0=D.cy[q+j-1]/4,x1=D.cx[q+j]/4,y1=D.cy[q+j]/4,L=Math.hypot(x1-x0,y1-y0),m=Math.max(1,Math.round(L/15));for(let k=0;k<m;k++){const f=(k+.5)/m,X=x0+(x1-x0)*f,Y=y0+(y1-y0)*f,c=(X>>6)+','+(Y>>6);let g=NG.get(c);if(!g)NG.set(c,g=[]);g.push([X,Y,D.cm[i],Math.atan2(x1-x0,y1-y0)])}}q+=n}}
// ---------- moving about
const pos=cam.position;let yaw=0,pit=0,fly=true,vy=0;const key={},vel=new T.Vector3();let jx=0,jy=0,ud=0
const cell=new Map();function solid(){for(let i=0;i<D.bn.length;i++){if(D.bm[i]>25)continue;const a=off[i],n=D.rn[roff[i]];let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(let j=a;j<a+n;j++){x0=Math.min(x0,D.X[j]);x1=Math.max(x1,D.X[j]);y0=Math.min(y0,D.Y[j]);y1=Math.max(y1,D.Y[j])}for(let x=Math.floor(x0/480);x<=x1/480;x++)for(let y=Math.floor(y0/480);y<=y1/480;y++){const k=x*4096+y;let c=cell.get(k);if(!c)cell.set(k,c=[]);c.push(i)}}}
function near(x,y){const cx=Math.floor(x*10/480),cy=Math.floor(y*10/480),o=new Set();for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(const i of cell.get((cx+a)*4096+cy+b)||[])o.add(i);return o}
function push(x,y,r,h,L=near(x,y)){for(const i of L){if(D.bh[i]/10<h)continue;const a=off[i],n=D.rn[roff[i]],In=inside(x*10,y*10,a,n);let b=1e9,nx=0,ny=0;for(let j=0;j<n;j++){const k=a+j,l=a+(j+1)%n,x0=D.X[k]/10,y0=D.Y[k]/10,dx=D.X[l]/10-x0,dy=D.Y[l]/10-y0,t=clamp(((x-x0)*dx+(y-y0)*dy)/(dx*dx+dy*dy||1),0,1),px=x0+dx*t,py=y0+dy*t,d=Math.hypot(x-px,y-py);if(d<b){b=d;nx=px;ny=py}}
  if(In){const l=b||1;x=nx+(nx-x)/l*r;y=ny+(ny-y)/l*r}else if(b<r){x=nx+(x-nx)/(b||1)*r;y=ny+(y-ny)/(b||1)*r}}return[x,y]}
const TIPS={tour:'Drag to look around, or pick Fly, Walk or Bike. ',fly:'W A S D to move, drag to look, Shift goes faster, Space and C for up and down. B: ride a bicycle, T: watch the flight. ',walk:'W A S D to walk, drag to look, Shift runs, Space jumps. B: ride a bicycle. ',bike:'W to pedal, S to brake, A and D to steer, Shift to sprint. Space hops, E rings the bell, V changes the view, M turns the sound off, B gets off. '}
let mode='fly'
function setMode(m,at){const was=mode;if(m=='bike'&&!mount(at))m='walk';mode=m;fly=m=='fly'||m=='tour';vy=0;seen();for(const k in TIPS)document.body.classList.toggle(k,k==m);for(const b of $('mode').children){const on=b.dataset.m==m;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)}$('keys').textContent=TIPS[m];if(was=='bike'&&m!='bike')leave(m);if(m=='walk'&&D){const wet=was!='bike'&&(under??=makeUnder(D)).at(pos.x,-pos.z).wet,s=(wet||roof(pos.x,-pos.z)>3)&&street(pos.x,-pos.z,openSky,wet?20:4);if(s){const p=wet&&kerb(s[0],s[1])||s,far=Math.hypot(p[0]-pos.x,p[1]+pos.z)>60;pos.x=p[0];pos.z=-p[1];vel.set(0,0,0);if(far&&window.NY){fresh();shK='';lifeWarm();refill();warm(touch?160:320)}}}}
const setFly=f=>setMode(f?'fly':'walk')
// ---------- the flight over the city: it starts by itself, and stops where you are when you drag the picture or press a key.
// The buttons go away after 5 quiet seconds (12 at the start); moving the mouse or one tap brings them back.
let tour=null,tt=0,quietAt=0
const seen=()=>{quietAt=performance.now();document.body.classList.remove('idle')}
function fly1(t){tour??=makeTour(ll);tt=t??tour.nearest(pos.x,-pos.z);const p=tour.where(tt);pos.set(p[0],p[2],-p[1]);yaw=-p[3]*Math.PI/180;pit=p[4]*Math.PI/180;cam.rotation.set(pit,yaw,0,'YXZ');dome.position.copy(pos);vel.set(0,0,0);setMode('tour');for(const b of $('go').children)b.classList.remove('on');fresh();shK='';if(window.NY){lifeWarm();refill();warm(touch?160:320)}}
const mine=()=>{if(mode=='tour')setMode('fly')}
// (The tap that brings them back must not press the button that comes up under the finger: its click is dropped.)
let woke=false
addEventListener('pointerdown',()=>{woke=document.body.classList.contains('idle')},{passive:true,capture:true})
addEventListener('click',e=>{if(woke&&e.detail){e.preventDefault();e.stopPropagation()}woke=false},true)
for(const e of['pointermove','pointerdown','keydown','focusin','wheel'])addEventListener(e,seen,{passive:true,capture:true})
const openSky=p=>roof(p[0],p[1])<3
function roof(x,y){let h=0;for(const i of near(x,y))if(inside(x*10,y*10,off[i],D.rn[roff[i]]))h=Math.max(h,D.bh[i]/10);return h}
function street(x,y,ok,far=4){let b=1e9,o=null;for(let r=0;r<far&&!o;r++)for(let a=-r;a<=r;a++)for(let c=-r;c<=r;c++)for(const p of NG.get((x>>6)+a+','+((y>>6)+c))||[]){const d=Math.hypot(p[0]-x,p[1]-y);if(d<b&&(!ok||ok(p))){b=d;o=p}}return o}
const ll=(la,lo)=>[(lo+73.98566)*Math.cos(40.7484*Math.PI/180)*111320,(la-40.7484)*111132]
// name, [lat, lon], height, compass heading, look up or down, fly, metres to the right of the middle of the street
const GO=[['Midtown from the air',[40.7418,-73.9962],270,52,-9,1],['Times Square',[40.75775,-73.98570],1.8,24,9,0,4],['East Village',[40.7272,-73.9856],1.8,29,8,0,-3],['Murray Hill',[40.7437,-73.9762],170,300,2,1],['SoHo',[40.7233,-74.0005],1.8,32,9,0,3],['Flatiron',[40.74235,-73.98905],1.8,196,12,0,0],['Park Avenue',[40.7738,-73.9620],1.8,29,5,0,7],['East Village roofs',[40.7265,-73.9865],70,20,-22,1],['Central Park',[40.7652,-73.9735],60,8,-9,1],['Wall Street',[40.70690,-74.01050],1.8,298,12,0,0],['Downtown from the river',[40.7005,-74.0275],70,48,2,1],['Harlem',[40.80960,-73.94960],1.8,118,5,0,6],['Whole island',[40.688,-74.030],1100,31,-17,1]]
function go(i){const g=GO[i],[x,y]=ll(...g[1]);const on=mode=='bike'&&!g[5];fly=true;pos.set(x,g[2],-y);yaw=-g[3]*Math.PI/180;pit=g[4]*Math.PI/180;setMode(g[5]?'fly':on?'bike':'walk',on&&[x,y,yaw+Math.PI/2]);if(!g[5]&&!on){const s=street(x,y);if(s&&Q.get('snap')!=='0'){const o=g[6]||0,w=push(s[0]+Math.cos(s[3])*o,s[1]-Math.sin(s[3])*o,1,1);pos.x=w[0];pos.z=-w[1];const e=(o<0?-1:1)*9,k=kerb(s[0]+Math.cos(s[3])*e,s[1]-Math.sin(s[3])*e);if(k){pos.x=k[0];pos.z=-k[1]}}}vel.set(0,0,0);[...$('go').children].forEach((b,j)=>b.classList.toggle('on',j==i));fresh();shK='';if(window.NY){lifeWarm();refill();warm(touch?160:320)}}
$('go').innerHTML=GO.map((g,i)=>`<button data-i="${i}">${g[0]}</button>`).join('');$('go').onclick=e=>{const i=e.target.dataset.i;if(i!=null){go(+i);$('c').focus()}}
$('mode').onclick=e=>{const m=e.target.dataset.m;if(m=='tour'&&mode!=m)fly1();else if(m&&m!=mode)setMode(m);$('c').focus()};$('night').onclick=()=>{setTime(!day.night);$('c').focus()}
addEventListener('keydown',e=>{if(e.metaKey||e.ctrlKey||e.target.tagName=='BUTTON'&&e.code=='Space')return;key[e.code]=1;if(/^(Key[WASDC]|Arrow.*|Space)$/.test(e.code))mine();if(!e.repeat){if(e.code=='KeyF')setMode(mode=='fly'?'walk':'fly');if(e.code=='KeyT')mode=='tour'?mine():fly1();if(e.code=='KeyB')setMode(mode=='bike'?'walk':'bike');if(e.code=='KeyN')setTime(!day.night);if(mode=='bike'){if(e.code=='Space')hop=1;if(e.code=='KeyE')ring();if(e.code=='KeyV')view1=!view1;if(e.code=='KeyM')mute()}}if(/Space|Arrow/.test(e.code))e.preventDefault()});addEventListener('keyup',e=>{key[e.code]=0;if(e.key=='Meta')for(const k in key)key[k]=0});addEventListener('blur',()=>{for(const k in key)key[k]=0})
const drag=new Map();$('c').addEventListener('contextmenu',e=>e.preventDefault());$('c').addEventListener('pointerdown',e=>{if(e.button)return;drag.set(e.pointerId,[e.clientX,e.clientY]);try{$('c').setPointerCapture(e.pointerId)}catch{}$('c').focus()});$('c').addEventListener('pointermove',e=>{const p=drag.get(e.pointerId);if(!p)return;if(!e.buttons){drag.delete(e.pointerId);return}if(mode=='tour'){if(Math.hypot(e.clientX-p[0],e.clientY-p[1])<8)return;mine()}const k=touch?.0052:.0036;if(mode=='bike'){look+=(e.clientX-p[0])*k;lookT=performance.now()}else yaw+=(e.clientX-p[0])*k;pit=clamp(pit+(e.clientY-p[1])*k,-1.5,1.5);p[0]=e.clientX;p[1]=e.clientY});for(const t of['pointerup','pointercancel'])$('c').addEventListener(t,e=>drag.delete(e.pointerId))
$('c').addEventListener('wheel',e=>{e.preventDefault();mine();if(fly){v3.set(0,0,-1).applyQuaternion(cam.quaternion);pos.addScaledVector(v3,-e.deltaY*.25*clamp(pos.y/150,.3,4))}},{passive:false})
{const p=$('pad'),k=p.firstChild;let id=null;const mv=e=>{const r=p.getBoundingClientRect();let x=(e.clientX-r.left-62)/50,y=(e.clientY-r.top-62)/50;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l}jx=x;jy=y;k.style.transform=`translate(${x*38}px,${y*38}px)`};p.onpointerdown=e=>{id=e.pointerId;p.setPointerCapture(id);mv(e)};p.onpointermove=e=>{if(e.pointerId===id)mv(e)};p.onpointerup=p.onpointercancel=()=>{id=null;jx=jy=0;k.style.transform=''}
for(const[b,s]of[['up',1],['dn',-1]]){$(b).onpointerdown=e=>{ud=s;e.preventDefault()};$(b).onpointerup=$(b).onpointercancel=$(b).onpointerleave=()=>ud=0}
$('sprint').onpointerdown=e=>{fast=1;e.preventDefault()};$('sprint').onpointerup=$('sprint').onpointercancel=$('sprint').onpointerleave=()=>fast=0;$('hop').onpointerdown=e=>{hop=1;e.preventDefault()};$('bell').onpointerdown=e=>{ring();e.preventDefault()};$('view').onpointerdown=e=>{view1=!view1;e.preventDefault()}}
// ---------- on the bicycle
let hop=0,fast=0,view1=false,look=0,lookT=0,follow=0,cd=4,ch=0,hold=0,duck=0,under,close=[],qx=1e9,qy=1e9,quiet=(()=>{try{return localStorage.getItem('arcade:sound')==='0'}catch{return false}})();const sound=makeSound() // arcade:sound is the sound button of the whole site ('0' is off)
// the houses within reach of the bicycle and of the camera behind it
function houses(x,y){if(Math.hypot(x-qx,y-qy)<3)return;qx=x;qy=y;close=[];for(const i of near(x,y)){if(D.bh[i]<10)continue;const a=off[i],n=D.rn[roff[i]];let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(let j=a;j<a+n;j++){x0=Math.min(x0,D.X[j]);x1=Math.max(x1,D.X[j]);y0=Math.min(y0,D.Y[j]);y1=Math.max(y1,D.Y[j])}if(x>x0/10-19&&x<x1/10+19&&y>y0/10-19&&y<y1/10+19)close.push(i)}}
const inHouse=(x,y,h=1)=>{for(const i of close)if(D.bh[i]/10>=h&&inside(x*10,y*10,off[i],D.rn[roff[i]]))return true;return false}
const B=makeRide({under:(x,y)=>under.at(x,y),inside:inHouse,out(x,y,r){let p=push(x,y,r,1,close);p=things(p[0],p[1],r);p=fence(D,p[0],p[1],r);const q=aim(p[0],p[1],r);return q[0]!==p[0]||q[1]!==p[1]?push(q[0],q[1],r,1,close):q}})
function mount(at){if(!D)return false;under??=makeUnder(D);let[x,y,h]=at||[pos.x,-pos.z,yaw+Math.PI/2];if(!at&&fly&&pos.y>40){x-=Math.sin(yaw)*Math.min(160,pos.y*.6);y+=Math.cos(yaw)*Math.min(160,pos.y*.6)}
  // on the road beside you; in the middle of a park right where you stand
  const p=lane(x,y,h),here=!at&&!fly&&!under.at(x,y).wet&&roof(x,y)<1,from=pos.clone();if(p&&!((here||at)&&Math.hypot(p[0]-x,p[1]-y)>(at?40:30)))[x,y,h]=p;else if(!here){const s=street(x,y,openSky);if(!s)return false;x=s[0];y=s[1];h=Math.PI/2-s[3];if(at&&Math.cos(h-at[2])<0)h+=Math.PI}
  qx=1e9;houses(x,y);cars(x,y);indoors(inHouse);B.place(x,y,h);follow=B.h;look=0;pit=rest();cd=9;ch=B.z;vel.set(0,0,0);fast=hop=0;if(!quiet)sound.start();ride(0,0,0,0);if(!at&&from.distanceTo(pos)>30){fresh();refill();warm(touch?160:320)}return true}
function leave(m){sound.stop();cam.near=.25;size();if(m=='walk'){let p=[B.x-Math.sin(B.h)*.9,B.y+Math.cos(B.h)*.9];if(roof(p[0],p[1])>1)p=[B.x,B.y];pos.set(p[0],1.8,-p[1]);pit=clamp(pit,-.3,.5)}else pos.y=Math.max(pos.y,6)}
const ring=()=>{B.bell=1.6;if(!quiet)sound.ring()},mute=()=>{quiet=!quiet;quiet?sound.stop():sound.start();try{localStorage.setItem('arcade:sound',quiet?'0':'1')}catch{}told()},told=()=>{$('snd').textContent=quiet?'Sound off':'Sound on';$('snd').setAttribute('aria-pressed',!quiet)};told();$('snd').onclick=()=>{mute();$('c').focus()}
const rest=()=>view1?-.30:innerHeight<420?-.24:-.15,turn=a=>a-Math.round(a/(Math.PI*2))*Math.PI*2
// how low the leaves of the nearest trees hang over a point (street.js gives every tree its size)
let CR=null;function crown(x,y){if(!CR){CR=new Map();for(let i=0;i<D.trx.length;i++){const k=(D.trx[i]/80|0)*4096+(D.try[i]/80|0);let l=CR.get(k);if(!l)CR.set(k,l=[]);l.push(i)}}
  let low=99;const u=x/8|0,v=y/8|0;for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(const i of CR.get((u+a)*4096+v+b)||[]){const d=D.trd[i]/4,k=clamp((3.4+d*.42)/7.6,.55,2)*(.92+.16*hash(i+3)),w=k*clamp(.72+d*.018,.7,1.15);if(Math.hypot(D.trx[i]/10-x,D.try[i]/10-y)<2.5*w+.7)low=Math.min(low,.15+3.1*k)}return low}
function ride(dt,f,s,run){houses(B.x,B.y);cars(B.x,B.y);const bang=B.hit;B.step(dt,clamp(f,-1,1),clamp(s,-1,1),run,hop);hop=0;B.bell=Math.max(0,B.bell-dt);if(!quiet){if(B.hit>bang)sound.bang(B.hit);if(B.thud)sound.thud(B.thud);if(B.click)sound.click();sound.roll(B)}B.thud=B.click=0
  // the camera swings behind the bicycle; whoever looks round with the mouse gets a moment before it swings back. It never shakes, tilts or zooms: what moves is the bicycle
  const held=drag.size||performance.now()-lookT<1400;look=turn(look);if(!held&&B.v>1){look*=Math.exp(-dt*2.4);pit+=(rest()-pit)*(1-Math.exp(-dt*1.2))}
  follow+=turn(B.h-follow)*(1-Math.exp(-dt*(view1?12:3.6)));ch+=(B.z-ch)*(1-Math.exp(-dt*9));yaw=follow-Math.PI/2+look;B.eyes=view1;const nr=view1?.36:.25;if(cam.near!==nr){cam.near=nr;cam.updateProjectionMatrix()}
  // the rider looks where you look, and into a turn
  const al=Math.abs(look),t=U.uT.value;B.head+=(Math.sign(look)*(al<2.2?Math.min(al,1.1):1.1*(Math.PI-al)/.94)+clamp(B.turn*.3,-.4,.4)+(B.foot<1?0:.5*Math.sin(t*.7)*Math.max(0,Math.sin(t*.23)))-B.head)*(1-Math.exp(-dt*6));const c=Math.cos(B.h),q=Math.sin(B.h)
  if(view1){const H=1.6,l=B.lean,k=-.5;let e=aim(B.x+c*k-q*Math.sin(l)*H,B.y+q*k+c*Math.sin(l)*H,.3);e=push(e[0],e[1],.4,1,close);pos.set(e[0],ch+Math.cos(l)*H,-e[1]);cam.rotation.set(pit,yaw,0,'YXZ');return}
  const a=yaw+Math.PI/2,ux=-Math.cos(a),uy=-Math.sin(a),far=cam.aspect<1?5.6:4.8,cp=Math.cos(pit),dip=innerHeight<420?1:innerHeight<700&&cam.aspect>1?.45:0,y0=ch+2.05-dip-Math.sin(pit)*far;let d=far;for(let k=1;k<=12;k++){const r=far*k/12*cp,x=B.x+ux*r,y=B.y+uy*r;if(inHouse(x,y,y0-.3)||inTall(x,y,Math.min(.3,.05*k))){d=Math.max(.7,far*(k-1)/12-.15);break}}
  if(d<cd-.05){cd=d;hold=.35}else if((hold-=dt)<0)cd+=(d-cd)*(1-Math.exp(-dt*3));const p=push(B.x+ux*cd*cp,B.y+uy*cd*cp,.4,Math.max(1,y0-.3),close);
  // beside a shop the camera sinks a little, to look in under the awning; under a tree it goes below the leaves
  const o=push(p[0],p[1],1.9,1,close),y1=ch+2.05-dip*cd/far-Math.sin(pit)*cd;let low=99;if(pit>-.6&&y1>1.8)for(const[u,v]of[[1,.3],[1,0],[.6,0],[.3,0]])low=Math.min(low,crown(B.x+(p[0]-B.x)*u+B.vx*v,B.y+(p[1]-B.y)*u+B.vy*v))
  const sink=Math.max(Math.hypot(o[0]-p[0],o[1]-p[1])>.15?Math.max(0,y1-ch-1.95):0,y1-Math.max(ch+1.6,low-.25),0)*clamp((pit+.6)/.3,0,1);duck+=(sink-duck)*(1-Math.exp(-dt*(sink>duck?6:2.2)));pos.set(p[0],Math.max(ch+.45,y1-duck),-p[1]);cam.rotation.set(pit,yaw,0,'YXZ')}
document.addEventListener('visibilitychange',()=>{if(document.hidden)sound.stop()})
function move(dt){
  if(mode=='tour'){tt+=dt;const p=tour.where(tt);if(dt)vel.set((p[0]-pos.x)/dt,(p[2]-pos.y)/dt,(-p[1]-pos.z)/dt);pos.set(p[0],p[2],-p[1]);yaw=-p[3]*Math.PI/180;pit=p[4]*Math.PI/180;cam.rotation.set(pit,yaw,0,'YXZ');return}
  const f=(key.KeyW||key.ArrowUp?1:0)-(key.KeyS||key.ArrowDown?1:0)-jy,s=(key.KeyD||key.ArrowRight?1:0)-(key.KeyA||key.ArrowLeft?1:0)+jx,run=key.ShiftLeft||key.ShiftRight||fast,sy=Math.sin(yaw),cy=Math.cos(yaw)
  if(mode=='bike'){ // a thumb on the stick is not as steady as a key
    const k=-jy,g=(key.KeyW||key.ArrowUp?1:0)-(key.KeyS||key.ArrowDown?1:0)+(k>.12?Math.min(1,k*1.5):k<-.45?k:0);ride(dt,g,s-jx+jx*Math.sqrt(Math.abs(jx)),run);return}
  if(fly){const sp=clamp(pos.y*.55,16,420)*(run?3:1),cp=Math.cos(pit),spn=Math.sin(pit);v3.set((-sy*cp*f+cy*s)*sp,(spn*f+(key.Space?1:0)-(key.KeyC?1:0)+ud)*sp,(-cy*cp*f-sy*s)*sp);vel.lerp(v3,1-Math.exp(-dt*5));pos.addScaledVector(vel,dt);pos.y=clamp(pos.y,2,4000)
    if(pos.y<475){const p=push(pos.x,-pos.z,2,pos.y-2);const[a,b]=p;pos.x=a;pos.z=-b}}
  else{const sp=run?11:4.6;v3.set((-sy*f+cy*s)*sp,0,(-cy*f-sy*s)*sp);vel.lerp(v3,1-Math.exp(-dt*10));vel.y=0;let x=pos.x+vel.x*dt,z=pos.z+vel.z*dt;{const hh=pos.y<4?1:pos.y-1;let p=push(x,-z,.7,hh);p=push(p[0],p[1],.7,hh);if(pos.y<3.2){p=fence(D,p[0],p[1],.35);const b=bump(p[0],p[1]);if(b[0]!==p[0]||b[1]!==p[1])p=push(b[0],b[1],.7,1)}if(roof(p[0],p[1])>Math.max(3,hh)){const s=roof(pos.x,-pos.z)>Math.max(3,hh)&&street(pos.x,-pos.z,openSky);p=s?[s[0],s[1]]:[pos.x,-pos.z]}x=p[0];z=-p[1]}pos.x=x;pos.z=z;const onG=pos.y<=1.85;if(onG&&key.Space)vy=5.2;vy-=13*dt;if(pos.y>40)vy=Math.min(vy,-60);pos.y+=vy*dt;if(pos.y<1.8){pos.y=1.8;vy=0}}
  pos.x=clamp(pos.x,-7000,10000);pos.z=clamp(pos.z,-18000,9500);cam.rotation.set(pit,yaw,0,'YXZ')
}
let reach=touch?4500:weak?6000:24000,lx=1e9,ly=1e9,lz=1e9;const fresh=()=>lx=1e9
function refill(){const x=pos.x,z=-pos.z,h=pos.y;if(Math.hypot(x-lx,z-ly)<(h>380?90:h>150?40:14)&&Math.abs(h-lz)<Math.max(12,h*.15))return;lx=x;ly=z;lz=h;for(const c of chunks.values())if(c.m)c.m.visible=Math.hypot(c.cx-x,c.cy-z)<reach+400;groundReach(x,-z,h);fillStreet(x,z,h);shK=''}
let shK=''
function shade(){const h=pos.y,S=Math.exp(Math.round(Math.log(clamp(h*2.2+150,190,touch?1100:1900))*5)/5),f=v3.set(-Math.sin(yaw),0,-Math.cos(yaw)),k=S*.62,x=pos.x+f.x*k,z=pos.z+f.z*k,g=S*.16,K=Math.round(x/g)+','+Math.round(z/g)+','+Math.round(Math.log(S)*5)+day.night;if(K===shK)return;shK=K
  const c=sun.shadow.camera,SS=Math.exp(Math.round(Math.log(S)*5)/5)*1.12;c.left=c.bottom=-SS;c.right=c.top=SS;c.near=10;c.far=5200;c.updateProjectionMatrix();sun.target.position.set(Math.round(x/g)*g,0,Math.round(z/g)*g);sun.position.copy(sun.target.position).addScaledVector(sunDir,2600);sun.target.updateMatrixWorld();sun.shadow.normalBias=SS/900;R.shadowMap.needsUpdate=true}
let sgn='';function where(){const near=[];const x=pos.x,y=-pos.z;if(pos.y<700)for(let a=-2;a<3;a++)for(let b=-2;b<3;b++)for(const p of NG.get((x>>6)+a+','+((y>>6)+b))||[])near.push([Math.hypot(p[0]-x,p[1]-y),p[2],p[3]]);near.sort((a,b)=>a[0]-b[0]);const a=near[0],b=a&&(near.find(p=>p[1]!=a[1]&&Math.abs(Math.sin(p[2]-a[2]))>.35)||near.find(p=>p[1]!=a[1]));const t=(a?D.names[a[1]]:'')+'|'+(b?D.names[b[1]]:'');if(t!=sgn){sgn=t;const[p,q]=t.split('|');$('s1').textContent=p;$('s2').textContent=q}}
// ---------- run
if(Q.has('fps'))$('fps').style.display='block' // for testing: how many pictures a second
let last=0,fr=0,ft=0,slow=0,good=0,ups=0
// twice a second: a computer that can't keep up gets fewer cars and people, then a simpler picture. What did not help is taken back
let mid=0,tries=0,test=0,was=0,sum=0,what='',pr0=0,pt=0,pu=0;const PR0=view.PR
function tune(f){slow=f<27?slow+1:0;good=f>56?good+1:0;mid=f<50?mid+1:0
  if(test){if(test<5)sum+=f;if(--test)return;slow=mid=good=0;const a=sum/4;if(what=='up'?a<50:a<was*1.06){if(what=='q'){more();tries=9}else{view.PR=pr0;size();if(what=='up')pu=9;else pt=9}}return}
  const lever=w=>{what=w;was=f;sum=0;test=10;slow=mid=good=0},sharp=v=>{pr0=view.PR;view.PR=v;size()}
  if(good>24&&ups<3&&more()){ups++;good=0;tries=Math.max(0,tries-1);return}
  if(good>12&&view.PR<PR0&&pu<9){sharp(Math.min(PR0,view.PR/.8));lever('up');return}
  if((mid>9||slow>3)&&tries<2&&less()){tries++;lever('q')}
  else if(mid>9&&f>26&&pt<4&&view.PR>1){pt++;sharp(Math.max(1,view.PR*.8));lever('dots')}
  else if(slow>4&&sun.shadow.mapSize.x>2048){sun.shadow.mapSize.setScalar(2048);sun.shadow.map?.dispose();sun.shadow.map=null;shK='';slow=0}
  else if(slow>4&&view.PR>.8){view.PR=Math.max(.8,view.PR*.8);slow=0;size()}
  else if(slow>5&&reach>3000){reach=reach>6000?5500:2900;slow=0;fresh()}
  else if(slow>4&&less())slow=0}
function frame(t){requestAnimationFrame(frame);const raw=Math.min(.2,(t-last)/1000||0),dt=Math.min(.05,raw);last=t;U.uT.value=t/1000+(window.NY?.skip||0);move(dt);dome.position.copy(pos);cam.updateMatrixWorld();refill();tick(pos);live(raw,!fly,mode=='bike'?B:null);if(mode=='bike')$('kmh').textContent=Math.round(Math.abs(B.v)*3.6)+' km/h';fr++;if(t-ft>500){const f=Math.round(fr*1000/(t-ft));fr=0;ft=t;$('fps').textContent=f+' fps';where();if(!Q.has('shot')&&document.hasFocus())tune(f)}
  if(mode=='tour'&&t-quietAt>5000&&!document.activeElement?.matches('button:focus-visible,a:focus-visible'))document.body.classList.add('idle')
  shade();if(!R.getContext().isContextLost())R.render(scene,cam)}
// Shows one of everything behind the green sheet, so that nothing stops when you come down to the street. The program of every surface has
// to be ready (begin in core.js started them long ago), and the first picture with each of them takes the graphics chip a moment more. So
// they come a few at a time: the page never stands still for long, and the bar moves.
const ready=m=>programs(m).every(p=>p.isReady()&&p.getUniforms())
async function first(){
  endPeek();move(0);cam.updateMatrixWorld();shade()
  const old=[],by=new Map(),gl=R.getContext(),end=performance.now()+30000
  scene.traverse(o=>{const m=o.material,g=o.geometry;if(!m)return;old.push([o,o.visible,o.frustumCulled,o.count,g.instanceCount]);o.layers.set(1) // 1: not in the picture
    if(!by.has(m)){by.set(m,[]);o.visible=true;o.frustumCulled=false}
    if(o.isInstancedMesh||g.isInstancedBufferGeometry){o.visible=true;if(o.count===0)o.count=1;if(g.instanceCount===0)g.instanceCount=1}
    by.get(m).push(o)})
  const left=[...by],all=left.length;let few=2;bar(.8,8);await drawn()
  while(left.length&&!gl.isContextLost()){const t=performance.now(),now=[]
    for(let i=0;i<left.length&&now.length<few&&performance.now()-t<12;)if(t>end||ready(left[i][0]))now.push(...left.splice(i,1)[0][1]);else i++
    if(now.length){for(const o of now)o.layers.set(0);if(now.some(o=>o.castShadow))R.shadowMap.needsUpdate=true;R.render(scene,cam);for(const o of now)o.layers.set(1)}
    bar(.75+.25*(1-left.length/all));await drawn();const ms=performance.now()-t;few=document.hidden?99:ms<45?few*2:ms>150?1:few}
  for(const[o,v,f,c,n]of old){o.visible=v;o.frustumCulled=f;o.layers.set(0);if(c!=null)o.count=c;if(n!=null)o.geometry.instanceCount=n}shK='';$('c').style.display=''}
async function start(){
  $('c').style.display='none' // (see peek in core.js)
  const map=load();stiltLooks();if(!Q.has('empty'))early();peek().catch(e=>console.warn(e))
  const sky=new T.TextureLoader().loadAsync(new URL('sky.webp',import.meta.url).href).catch(()=>{const t=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);t.needsUpdate=true;return t});[D,N]=await map;const t0=performance.now();$('msg').textContent='Laying the streets';bar(.57,3);U.uSky.value=await sky;U.uSky.value.minFilter=T.LinearFilter;U.uSky.value.generateMipmaps=false;try{await Promise.race([document.fonts.load('800 40px Overpass'),new Promise(r=>setTimeout(r,1500))])}catch{}await nap()
  names();index(D);solid();screens();await ground(D,N);stilts(D);REACH.push(...D.reach);const t1=performance.now();$('msg').textContent='Building 45,624 houses';go(+Q.get('go')||0);setTime(Q.has('night'));const l=[...chunks.values()].sort((a,b)=>Math.hypot(a.cx-pos.x,a.cy+pos.z)-Math.hypot(b.cx-pos.x,b.cy+pos.z));let k=0,tt=performance.now();for(const c of l){build(c);k++;if(performance.now()-tt>40){bar(.57+.13*k/l.length);await nap();tt=performance.now()}}
  $('msg').textContent='Hanging the signs';bar(.72,1);await nap();await furnish(D,N);$('msg').textContent='Letting the people out';bar(.75,2);await nap();if(!Q.has('empty')){await enliven(D,N);go(+Q.get('go')||0)}size();stat.ms=performance.now()-t0;stat.ground=t1-t0;stat.chunks=l.length;window.NY={life,lifeStep:live,bump,U,cam,stat,warm,cam,R,go,setTime,setFly,setMode,tour:fly1,mode:()=>mode,B,ride:()=>mode=='bike'?B:null,under:(x,y)=>(under??=makeUnder(D)).at(x,y),pos,refill:()=>{fresh();refill()},shade,scene,waiting,look:(a,b)=>{yaw=-a*Math.PI/180;pit=b*Math.PI/180},ll,move,key,roof,street,D};if(Q.has('at')){const a=Q.get('at').split(',').map(Number),[x,y]=ll(a[0],a[1]);pos.set(x,a[2],-y);yaw=-a[3]*Math.PI/180;pit=a[4]*Math.PI/180;mode='fly';fly=true}
  if(!Q.has('go')&&!Q.has('at')&&!Q.has('shot')&&!matchMedia('(prefers-reduced-motion:reduce)').matches)fly1(0);else setMode(mode);onChange(()=>shK='');fresh();refill();warm();$('msg').textContent='Mixing the colours';await nap();await first();day.changed=()=>{shK='';fresh();lifeNight()};requestAnimationFrame(t=>{frame(t);requestAnimationFrame(()=>{$('wait').style.opacity=0;setTimeout(()=>$('wait').remove(),500);window.READY=1;seen();quietAt+=7000;window.seenManhattan?.();if(mode=='tour'){$('title').classList.add('on');setTimeout(()=>$('title').classList.remove('on'),8000)}})}) // the second picture: the first one is on the page then
}
start().catch(e=>{const m=String(e.message||e.type||e);$('msg').textContent='The map did not load'+(/fetch|import|load/i.test(m)?'. Check your connection and open the page again.':': '+m);console.error(e)})
