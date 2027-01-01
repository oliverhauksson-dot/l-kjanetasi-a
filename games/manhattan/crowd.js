// People and cyclists. Bodies and clothes: crowddata.js (made by py/crowd from the CC0 MakeHuman mesh). The way they move is worked out here, for every body on its own.
import {T,U,mat,begin,scene,hash,touch,cam} from './core.js?2'
let MESH,MAPS // crowddata.js, 1 MB: build() gets it, so that nothing else has to wait for it
export const CLIP={walk:0,walkphone:1,walkbag:2,jog:3,stand:4,standphone:5,talk:6,sit:7}
const CYCLE=8,RACE=9,WALKCUP=10,STANDCUP=11,WAIT=12,WAITR=13,STANDBAG=14,TREAD=15,PADDLE=16,SLOW=17,CLIPS=18,FR=40,ROWS=FR+1,NB=29,D2R=Math.PI/180
const SLOTS=['skin','hair','top','bottom','shoe','bag','inner','sole','eye','dark','screen','cup','hat','beard','tie','hair2']
const O={hairA:1,hairB:2,hat:3,beard:4,glasses:5,phone:6,cup:7,tote:8,back:9,cross:10,helmet:11,phones:12,scarf:13}
// ---------- what they wear. Colours as on a screen (sRGB), written often = seen often
const BLK='2f3035',CH='3f4147',GR='5a5d62',LG='9a9c9f',NV='2b3650',WH='e4e2dc',BE='bfae93',KH='8a7a5c',DN='42536f',DD='2d3a54',LD='7387a0',OL='4b4f38',BU='5c2230',CA='a97c50',CR='efe6d4'
const TOP=[BLK,BLK,CH,GR,LG,LG,NV,NV,WH,WH,OL,BU,'2f5d50','c9a227','a3332c',BE],TEE=[BLK,BLK,CH,GR,LG,NV,WH,WH,WH,'5d7690',OL,BU,'c4552d','2c6e63','d8b24a','7c8fb0'],JEAN=[DN,DN,DN,DD,DD,DD,LD,LD,BLK,BLK,CH,'4b5c76','36435e',DN,GR,'7f95b3'],CHINO=[KH,BE,'a08f6f',NV,NV,CH,CH,OL,BLK,GR,'6d5f4c',KH,'3c4450','c9bda4',NV,GR],SUIT=[NV,NV,CH,CH,BLK,'484c55','2f3a52','55585c','3a3f4b',CH,'4b4036','3a4763',NV,BLK,'6a6d70',CH],
 COAT=[CA,CA,BLK,BLK,CH,NV,'8d8f92','b99a6b','d9cfbd','5b3a2c','3b4a3f','6b2130',BE,BLK,GR,'b9b2a6'],DRESS=[BLK,BLK,NV,'8e2f36','2f5b57','c98a3a','d9d2c5','36588c','6c4a6e','b7494b','e0d6c2','48603f','34363f','d27f6a','8fa3b8',BLK],SHOE=['e9e7e2','e9e7e2','dcd9d2',BLK,BLK,'323439','8b8d90','3a4a68','b7b2a6',BLK,'e9e7e2','6e7072','a33a33',CH,'e9e7e2','cfcac0'],LEATHER=['26262a','26262a','38261b','4a2f1d','57381f','26262a','2c211c','66442a'],BAG=[BLK,BLK,CH,'2f3b30',NV,'4b3524','7a5636','8b8172',GR,'35465e','6f2f2b','a08a62',BLK,NV,'c2b59b','383a40'],
 TOTE=['d8cdb6','d8cdb6','e5dfd1',BLK,'b08d60','c7ccd0','7a3b2e','3e5648'],PAPER=['b58f63','b58f63','b58f63','a9824f','dcdad4','dcdad4','313338','c9b48c'],HAT=[BLK,BLK,NV,CH,GR,'5a2a2c','2f4a3d','c2a25a',LG,BLK,NV,'b8b0a0','33507c',BLK,'7a4a2c',CH],SCARF=['8f2f2f','c8b89a',GR,'30394b','b0803e',LG,'4d5e52','71414e'],HIJAB=[BLK,'d9d0c3','8c7466','4b5563','a98c80',NV,'6d2f3a','c9b7a6','39514c',BLK,'b9bcc2','7f5f6b'],INNER=[WH,WH,WH,CR,BLK,LG,'c5d3e3','b7c7dc'],LIGHT=['f3f3f1','e9f0f7','d7e4f1','bdd0e6','f3efe6','e6d9dc','a9bfd8','dfe5ea','8ea9c8','eef0ee','c5cfd8','6f8db2','d9cfe0','2c3a55','e8e2cf','b8c9b8'],TIE=['5a1f2a',NV,'2f4a6b','4b5a3d','7a2b2b',BLK,'5f5f6b','36506b'],
 HAIR=['0f0b09','120d0a','17100b','1d130d','2a1a10','34210f','3f2917','4e3319','5b3c20','6d4a26','8a6534','a5834c','2b1710','5e2f1a','19130f','231710'],DARKHAIR=['0b0908','0e0b09','110d0b','15100c','0c0a0a','1a120d','100c0b','2a1a12'],GREY=['8d8b88','a8a6a2','c3c1bd','6f6c69','d6d3cd','55504b','b1aca5','3a332d'],
 SKIN=['cda891','c9a187','c3987c','bd9072','b68767','ae7d5c','a57352','9b6948','8f5e40','835338','764a31','6a412b','5d3926','503123','45291e','c69c83'],EYE=['2a1a10','2a1a10','22140c','3a2414','3a2414','4b3a22','5b6b4a','4f6b80'],SOLE=['e8e6e1','e8e6e1','dedbd4','1a1a1c','cfccc4','e8e6e1','b98d5e','e8e6e1'],DARKSOLE=['26262a','2a231e','33261b','26262a']
const G0=[0,4,8,12] // which skins are more likely, per person below: from, to
const LOOKS=[ // same order as the bodies in crowddata.js. p: chance of [hat, beard, glasses, backpack, shoulder bag, headphones, scarf], c: chance of [phone, bag in the hand, cup]
 {n:'m_hoodie',f:1.15,skin:[0,13],top:TOP,bottom:JEAN,shoe:SHOE,hat:HAT,p:[.34,0,.12,.42,0,.22,0],c:[.26,0,.14],pr:[5,6]},
 {n:'m_shirt',f:.9,skin:[0,9],top:LIGHT,bottom:CHINO,shoe:LEATHER,sole:DARKSOLE,hair:GREY,hat:HAT,bag:LEATHER,p:[.18,.35,.5,0,.24,0,0],c:[.14,.16,.12],pr:[2,2,3],old:1},
 {n:'m_suit',f:1,skin:[0,12],top:SUIT,bottom:0,shoe:LEATHER,sole:DARKSOLE,inner:INNER,bag:LEATHER,tie:TIE,p:[0,.22,.22,0,.16,0,0],c:[.24,.26,.2],pr:[4]},
 {n:'m_heavy',f:.85,skin:[0,14],top:TEE,bottom:[KH,BE,NV,CH,BLK,OL,GR,DN],shoe:SHOE,hat:HAT,p:[.45,.5,.15,.22,.12,0,0],c:[.2,.12,.1],pr:[1,5,6]},
 {n:'m_puffer',f:1,skin:[7,15],top:[BLK,BLK,BLK,NV,CH,OL,GR,'7a2a26','2b4a78','c28a2c',LG,BLK],bottom:[BLK,BLK,CH,GR,LG,NV,OL,CH],shoe:SHOE,hat:HAT,p:[.42,.35,.1,.28,0,.2,0],c:[.26,0,.12]},
 {n:'f_sport',f:1.1,skin:[0,9],top:[BLK,BLK,CH,GR,LG,WH,CR,'c9a9a6','8fa6b8',NV,'7d8a6b','b9a7c4'],bottom:[BLK,BLK,BLK,CH,NV,'3a2c3a',OL,BLK],shoe:SHOE,p:[0,0,.16,.2,.2,.24,0],c:[.28,0,.16]},
 {n:'f_coat',f:1.15,skin:[0,10],top:COAT,bottom:[BLK,BLK,CH,DD,DN,DD,WH,BLK],shoe:LEATHER,sole:DARKSOLE,inner:[BLK,WH,CR,LG,GR,BLK,NV,BE],hat:SCARF,p:[0,0,.2,0,.42,0,.22],c:[.24,.24,.16]},
 {n:'f_dress',f:.85,skin:[2,14],top:DRESS,shoe:SHOE,p:[0,0,.3,0,.42,0,0],c:[.24,.26,.12],pr:[7,7,1]},
 {n:'f_heavy',f:.9,skin:[4,15],top:[GR,CH,BLK,NV,BU,'5f6f5a',LG,'7a5a48',BE,'46587a','6d3f56',BLK],bottom:JEAN,shoe:SHOE,inner:[WH,BLK,'c9ced4','b5645a',CR,NV,'5c7f86','d3a24a'],p:[0,0,.35,0,.4,0,0],c:[.16,.32,.12],mix:1},
 {n:'f_hijab',f:.45,skin:[2,10],top:[BLK,NV,CH,'5b6470','7a6a5c','3c5148','a59a8c','55384a'],bottom:[BLK,CH,NV,BLK,'4a4038',GR],shoe:LEATHER,sole:DARKSOLE,hat:HIJAB,p:[0,0,.2,0,.5,0,0],c:[.24,.24,.1]},
 {n:'boy',f:.3,skin:[0,14],top:TEE,bottom:[NV,CH,GR,KH,BLK,DN,OL,LG],shoe:SHOE,hat:HAT,p:[.35,0,0,.5,0,0,0],c:[0,0,0],pr:[1,1,5,6],child:1},
 {n:'girl',f:.3,skin:[0,14],top:['d9a3ad','c9d3e2','8fb0a9',WH,'e3c56b',NV,'b7566a','8d7fb0'],bottom:[NV,BLK,CH,'5a3a55',GR,DN,'2f4a4a',BLK],shoe:SHOE,p:[0,0,0,.45,0,0,0],c:[0,0,0],pr:[1,7,5],child:1}]
const lin=h=>[0,2,4].map(i=>{const v=parseInt(h.slice(i,i+2),16)/255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4)})
// ---------- one person from one number. No objects are made here: the answer stands in P_
const h2=(s,k)=>hash((s|0)*131+k*7919+17)
const P_={kind:0,mask:0,carry:0,scale:1,wide:1,clip:0,stand:4,speed:1.4,stride:1.4}
let CUM=null,KN=0;{let s=0;CUM=LOOKS.map(l=>s+=l.f);KN=s}
function pick(seed){
  let r=h2(seed,1)*KN,k=0;while(k<CUM.length-1&&r>=CUM[k])k++
  const L=LOOKS[k],p=L.p,c=L.c;let m=1;const hat=h2(seed,2)<p[0],B=!hat&&p[0]===0&&h2(seed,3)<.42
  m|=hat?(1<<O.hairB|1<<O.hat):B?1<<O.hairB:1<<O.hairA
  if(h2(seed,4)<p[1])m|=1<<O.beard;if(h2(seed,5)<p[2])m|=1<<O.glasses;const b=h2(seed,6);if(b<p[3])m|=1<<O.back;else if(b>1-p[4])m|=1<<O.cross
  if(!hat&&h2(seed,7)<p[5])m|=1<<O.phones;if(h2(seed,8)<p[6])m|=1<<O.scarf
  const q=h2(seed,9);P_.carry=q<c[0]?1:q<c[0]+c[1]?2:q<c[0]+c[1]+c[2]?3:0;let w=0,st=h2(seed,10)<.3?CLIP.standphone:CLIP.stand
  if(q<c[0]){w=1;st=CLIP.standphone}else if(q<c[0]+c[1]){w=2;st=CLIP.stand}else if(q<c[0]+c[1]+c[2]){w=WALKCUP;st=STANDCUP}
  P_.kind=k;P_.mask=m;P_.clip=w;P_.stand=st;P_.scale=L.child?.90+.18*h2(seed,11):.955+.085*h2(seed,11);P_.wide=.965+.075*h2(seed,12);const f=FIG?FIG[k]:null;P_.stride=(f?f.stride:1.4)*P_.scale;const cad=(L.child?1.02:L.old?.84:.93)+.16*h2(seed,13);P_.speed=Math.min(1.7,Math.max(1.1,P_.stride*cad*(w===1?.92:1)));return P_
}
// (who carries a cup is told to walk or to stand, the cup is put in the hand by the layer)
export function person(seed){pick(seed);return{speed:P_.speed,stride:P_.stride,clip:P_.clip>7?0:P_.clip,stand:P_.stand>7?4:P_.stand,child:!!LOOKS[P_.kind].child,sport:P_.kind===0||P_.kind===3||P_.kind===5,height:(FIG?FIG[P_.kind].H:1.7)*P_.scale}}
// ---------- small matrix tools: 3x3 as nine numbers, row by row
const mul=(a,b)=>[a[0]*b[0]+a[1]*b[3]+a[2]*b[6],a[0]*b[1]+a[1]*b[4]+a[2]*b[7],a[0]*b[2]+a[1]*b[5]+a[2]*b[8],a[3]*b[0]+a[4]*b[3]+a[5]*b[6],a[3]*b[1]+a[4]*b[4]+a[5]*b[7],a[3]*b[2]+a[4]*b[5]+a[5]*b[8],a[6]*b[0]+a[7]*b[3]+a[8]*b[6],a[6]*b[1]+a[7]*b[4]+a[8]*b[7],a[6]*b[2]+a[7]*b[5]+a[8]*b[8]]
const ap=(m,v)=>[m[0]*v[0]+m[1]*v[1]+m[2]*v[2],m[3]*v[0]+m[4]*v[1]+m[5]*v[2],m[6]*v[0]+m[7]*v[1]+m[8]*v[2]],tr=m=>[m[0],m[3],m[6],m[1],m[4],m[7],m[2],m[5],m[8]]
const RX=t=>{t*=D2R;const c=Math.cos(t),s=Math.sin(t);return[1,0,0,0,c,-s,0,s,c]},RY=t=>{t*=D2R;const c=Math.cos(t),s=Math.sin(t);return[c,0,s,0,1,0,-s,0,c]},RZ=t=>{t*=D2R;const c=Math.cos(t),s=Math.sin(t);return[c,-s,0,s,c,0,0,0,1]}
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len=a=>Math.hypot(a[0],a[1],a[2]),sc=(a,k)=>[a[0]*k,a[1]*k,a[2]*k],nor=a=>sc(a,1/Math.max(len(a),1e-9)),crs=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const ID=[1,0,0,0,1,0,0,0,1],yxz=(y,x,z)=>mul(RY(y),mul(RX(x),RZ(z)))
const frame=(d,h)=>{d=nor(d);h=nor(sub(h,sc(d,dot(h,d))));const c=crs(h,d);return[h[0],d[0],c[0],h[1],d[1],c[1],h[2],d[2],c[2]]} // columns: hinge, bone, the third
const turn=(d,h,d0,h0)=>mul(frame(d,h),tr(frame(d0,h0)))
// smooth curve through (x,y) pairs, no overshoot
function curve(k){const n=k.length/2,x=[],y=[],m=[];for(let i=0;i<n;i++){x.push(k[2*i]);y.push(k[2*i+1])}const s=[];for(let i=0;i<n-1;i++)s.push((y[i+1]-y[i])/(x[i+1]-x[i]));const per=Math.abs(y[0]-y[n-1])<1e-6;for(let i=0;i<n;i++){const a=i?s[i-1]:per?s[n-2]:s[0],b=i<n-1?s[i]:per?s[0]:s[n-2];m.push(a*b<=0?0:2*a*b/(a+b))}return t=>{if(t<=x[0])return y[0];if(t>=x[n-1])return y[n-1];let i=0;while(t>x[i+1])i++;const h=x[i+1]-x[i],u=(t-x[i])/h,u2=u*u,u3=u2*u;return y[i]*(2*u3-3*u2+1)+h*m[i]*(u3-2*u2+u)+y[i+1]*(-2*u3+3*u2)+h*m[i+1]*(u3-u2)}}
const TAU=Math.PI*2,cs=t=>Math.cos(TAU*t),sn=t=>Math.sin(TAU*t),wrap=t=>t-Math.floor(t)
// bones
const B={pelvis:0,s1:1,s2:2,s3:3,neck:4,head:5,cL:6,uL:7,lL:8,hL:9,fL:10,cR:11,uR:12,lR:13,hR:14,fR:15,tL:16,kL:17,aL:18,bL:19,tR:20,kR:21,aR:22,bR:23,bag:24,gL:25,mL:26,gR:27,mR:28},PAR=[-1,0,1,2,3,4,3,6,7,8,9,3,11,12,13,14,0,16,17,18,0,20,21,22,-1,10,9,15,14]
const AA=(a,t)=>{t*=D2R;const c=Math.cos(t),s=Math.sin(t),C=1-c,[x,y,z]=a;return[c+x*x*C,x*y*C-z*s,x*z*C+y*s,y*x*C+z*s,c+y*y*C,y*z*C-x*s,z*x*C-y*s,z*y*C+x*s,c+z*z*C]}
class Body{
  constructor(f){this.J=f.J;this.H=f.H;/* hands: direction of the fingers, out of the palm, towards the thumb, and how far the knuckles are from the wrist */this.hand=f.hand.map((h,s)=>{const fd=h.slice(0,3),pn=h.slice(3,6),ac=h.slice(6,9);return{fd,pn,ac,ax:nor(crs(fd,pn)),dm:len(sub(f.J[s?15:10],f.J[s?14:9])),sg:dot(crs(fd,ac),pn)>0?1:-1}});this.k=f.H/1.75;const J=this.J;this.sole=f.sole;this.leg=[16,20].map(i=>({l1:len(sub(J[i+1],J[i])),l2:len(sub(J[i+2],J[i+1]))}));this.R=[];this.P=[];this.arm=[7,12].map(i=>({l1:len(sub(J[i+1],J[i])),l2:len(sub(J[i+2],J[i+1]))}));this.out=new Float32Array(NB*12);this.ay=J[18][1];this.bz=J[19][2]-J[18][2];this.hz=.052*this.k+.012;this.reset()}
  reset(){for(let i=0;i<NB;i++){this.R[i]=ID;this.P[i]=this.J[i]}this.root=[0,0,0];this.pel=ID;return this}
  put(i,Rw){this.R[i]=Rw} // rotation in the world
  at(i){const p=PAR[i];return add(this.P[p],ap(this.R[p],sub(this.J[i],this.J[p])))}
  // trunk: turns of pelvis, spine (spread over three), neck and head, all [yaw, pitch, roll] in degrees; neck and head are given in the world
  trunk(root,pv,ch,hd,mixn=.55){this.P[0]=add(this.J[0],root);this.R[0]=yxz(...pv);let R=this.R[0];for(let i=1;i<4;i++){this.P[i]=this.at(i);R=mul(R,yxz(ch[0]/3,ch[1]/3,ch[2]/3));this.R[i]=R}
    const c=[pv[0]+ch[0],pv[1]+ch[1],pv[2]+ch[2]];this.P[4]=this.at(4);this.R[4]=yxz(c[0]+(hd[0]-c[0])*mixn,c[1]+(hd[1]-c[1])*mixn,c[2]+(hd[2]-c[2])*mixn);this.P[5]=this.at(5);this.R[5]=yxz(...hd)}
  // leg to an ankle point; toe: outwards turn of the knee, foot: world rotation of the foot, ball: bend of the toes
  legTo(s,A,toe,foot,ball){const i=s?20:16,sg=s?-1:1,J=this.J,L=this.leg[s];this.P[i]=this.at(i);const H=this.P[i];let d=sub(A,H),D=len(d);const mx=(L.l1+L.l2)*.9985;if(D>mx){d=sc(d,mx/D);D=mx}const u=nor(d),a=Math.acos(Math.min(1,Math.max(-1,(L.l1*L.l1+D*D-L.l2*L.l2)/(2*L.l1*D)))),t=toe*D2R*sg,f=[Math.sin(t),0,Math.cos(t)],h=nor(crs([0,1,0],f)),hp=nor(sub(h,sc(u,dot(h,u)))),fw=crs(hp,u),fwd=dot(fw,f)>=0?fw:sc(fw,-1);const k=add(H,add(sc(u,Math.cos(a)*L.l1),sc(fwd,Math.sin(a)*L.l1)));this.R[i]=turn(sub(k,H),hp,sub(J[i+1],J[i]),[1,0,0]);this.P[i+1]=k;const e=add(H,d);this.R[i+1]=turn(sub(e,k),hp,sub(J[i+2],J[i+1]),[1,0,0]);this.P[i+2]=e;this.R[i+2]=foot;this.P[i+3]=this.at(i+3);this.R[i+3]=ball?mul(foot,RX(ball)):foot;this.knee=180-Math.acos(Math.min(1,Math.max(-1,(L.l1*L.l1+L.l2*L.l2-D*D)/(2*L.l1*L.l2))))/D2R}
  // free arm: degrees of [forwards, outwards, inward turn] at the shoulder, elbow bend, extra turn of the hand
  armFree(s,fl,ab,tw,el,hx=0,hy=0,fin=0,sh=0){const i=s?11:6,sg=s?-1:1;this.P[i]=this.at(i);this.R[i]=mul(this.R[3],mul(RY(-sh*.5*sg),RZ(sg*0)));this.P[i+1]=this.at(i+1);let R=mul(this.R[3],mul(RX(-fl),mul(RZ(sg*ab),RY(-sg*tw))));this.R[i+1]=R;this.P[i+2]=this.at(i+2);R=mul(R,RX(-el));this.R[i+2]=R;this.P[i+3]=this.at(i+3);this.R[i+3]=mul(R,mul(RX(-hx),RY(-sg*hy)));this.finger(s,fin)}
  // g: bend of [knuckles, the rest of the fingers, thumb, thumb towards the palm]
  finger(s,g){const i=s?14:9,q=s?27:25,h=this.hand[s],[a,m,t,o]=typeof g==='number'?[g,g*1.2,g*.6,0]:g;this.P[i+1]=this.at(i+1);this.R[i+1]=mul(this.R[i],AA(h.ax,a));this.P[q]=this.at(q);this.R[q]=mul(this.R[i+1],AA(h.ax,m));this.P[q+1]=this.at(q+1);this.R[q+1]=mul(this.R[i],mul(AA(h.fd,h.sg*(o||0)),AA(h.ax,t)))}
  // the wrist that brings the point g (along the fingers, out of the palm, towards the thumb) of this hand to C, when the hand looks like [fd, pn]
  wrist(s,C,fd,pn,g){const h=this.hand[s],ac=sc(crs(pn,fd),h.sg);return sub(C,add(sc(fd,h.dm+g[0]),add(sc(pn,g[1]),sc(ac,g[2]))))}
  // arm to a wrist point. pole: where the elbow points; hand: [direction of the fingers, direction out of the palm]
  armTo(s,W,pole,hand,fin=0,lift=0){const i=s?11:6,sg=s?-1:1,J=this.J,L=this.arm[s];this.P[i]=this.at(i);this.R[i]=mul(this.R[3],mul(RY(-sg*lift*.6),RZ(sg*lift)));this.P[i+1]=this.at(i+1);const S=this.P[i+1];let d=sub(W,S),D=len(d);const mx=(L.l1+L.l2)*.995;if(D>mx){d=sc(d,mx/D);D=mx}const u=nor(d),a=Math.acos(Math.min(1,Math.max(-1,(L.l1*L.l1+D*D-L.l2*L.l2)/(2*L.l1*D)))),q=nor(sub(pole,sc(u,dot(pole,u)))),k=add(S,add(sc(u,Math.cos(a)*L.l1),sc(q,Math.sin(a)*L.l1))),e=add(S,d),h=nor(crs(sub(k,S),sub(e,k)));
    // the hinge: at rest the elbow bends forwards, so its axis is -x
    const h0=nor(crs(sub(J[i+2],J[i+1]),sub(J[i+3],J[i+2])));this.R[i+1]=turn(sub(k,S),h,sub(J[i+2],J[i+1]),h0);this.P[i+2]=k;let R=turn(sub(e,k),h,sub(J[i+3],J[i+2]),h0);this.P[i+3]=e;
    if(hand){const f0=this.hand[s].fd,n0=this.hand[s].pn,Rh=turn(hand[0],hand[1],f0,n0);/* half of the turn of the hand happens in the forearm */const ax=nor(sub(e,k)),v=ap(R,n0),w=ap(Rh,n0),v1=nor(sub(v,sc(ax,dot(v,ax)))),w1=nor(sub(w,sc(ax,dot(w,ax))));const an=Math.atan2(dot(crs(v1,w1),ax),dot(v1,w1))*.62;const c=Math.cos(an),sN=Math.sin(an),C=1-c,[x,y,z]=ax;R=mul([c+x*x*C,x*y*C-z*sN,x*z*C+y*sN,y*x*C+z*sN,c+y*y*C,y*z*C-x*sN,z*x*C-y*sN,z*y*C+x*sN,c+z*z*C],R);this.R[i+2]=R;this.R[i+3]=Rh}else{this.R[i+2]=R;this.R[i+3]=R}this.finger(s,fin)}
  bag(sw=0,si=0){const g=sub(this.J[24],this.J[14]);this.P[24]=add(this.P[14],ap(this.R[14],g));this.R[24]=mul(RX(sw),RZ(si))}
  write(a,o){for(let i=0;i<NB;i++){const R=this.R[i],P=this.P[i],J=this.J[i],t=sub(P,ap(R,J));for(let r=0;r<3;r++){a[o++]=R[3*r];a[o++]=R[3*r+1];a[o++]=R[3*r+2];a[o++]=t[r]}}}
}
// ---------- walking: the foot stands still on the ground, everything else follows from that
const PITCH=curve([0,20,.055,8,.10,0,.34,0,.44,-9,.52,-25,.60,-50,.65,-60,.70,-54,.77,-30,.84,-4,.90,13,.95,21,1,20])
function gait(b,f,st,o){ // f: 0..1, left heel lands at 0
  const S=st.S,k=b.k,ay=b.ay,con=st.con||.62;const foot=(s,q)=>{q=wrap(q);const sg=s?-1:1,x=sg*st.w,p=st.pitch(q),jy=b.J[19][1],sT=Math.sin(st.toe*D2R)*sg,cT=Math.cos(st.toe*D2R);
    // the foot turns about its heel while the toes come down, and about the ball while the heel rises: that point does not move
    const F=(q2,pp)=>{const t=-pp*D2R,pz=pp>0?-b.hz:b.bz,hy=pp>0?0:jy,c=Math.cos(t),sN=Math.sin(t),vz=-pz,vy=ay-hy,d=pz+vy*sN+vz*c;return[S*((st.mid||.235)-q2)+d*cT,hy+vy*c-vz*sN,d*sT]};let z,y,xo
    if(q<=con){const r=F(q,p);z=r[0];y=r[1];xo=r[2]}else{const e=.004,a=F(con,st.pitch(con)),a0=F(con-e,st.pitch(con-e)),c=F(0,st.pitch(1)),c1=F(e,st.pitch(e)),T_=1-con,u=(q-con)/T_,va=(a[0]-a0[0])/e*T_,vc=(c1[0]-c[0])/e*T_*.9,u2=u*u,u3=u2*u;z=a[0]*(2*u3-3*u2+1)+va*(u3-2*u2+u)+c[0]*(-2*u3+3*u2)+vc*(u3-u2);y=st.lift(u,a[1],c[1]);xo=a[2]+(c[2]-a[2])*u*u*(3-2*u)}
    return{A:[x+xo,y,z],p}}
  const l=foot(0,f),r=foot(1,f+.5),yaw=-st.yaw*cs(f),roll=st.roll*cs(f-.17),sway=st.sway*cs(f-.29),up=st.bob*cs(2*(f-.29+(st.run?.24:0)));const root=[sway,b.drop+up,0];const cy=st.cy*cs(f)-yaw,lean=st.lean+(o.lean||0)+.8*cs(2*f-.1);b.trunk(root,[yaw,st.tilt,roll],[cy,lean-st.tilt,-roll*1.15+(o.side||0)],[(st.cy*.12)*cs(f)+(o.hy||0),(o.head??2)+.5*cs(2*f),(o.hr||0)+roll*.1])
  const tl=p=>p<0?Math.min(55,-p)*Math.min(1,1):0
  // toes stay flat while the heel rises, and let go in the air
  const ft=(s,e,q)=>{q=wrap(q);const p=e.p,air=q>con?Math.max(0,1-(q-con)/.09):1;b.legTo(s,e.A,st.toe,mul(RY((s?-1:1)*st.toe),RX(-p)),-tl(p)*air)};ft(0,l,f);if(o.k)o.k[0].push(b.knee);ft(1,r,f+.5)
  return st}
const GRIP={fwd:[0,0,1]}
function arms(b,f,st,o={}){ // swinging, against the legs
  for(let s=0;s<2;s++){if(o.skip===s)continue;const c=cs(f-.5*(1-s)-.02),e=cs(f-.5*(1-s)-.10),amp=o.amp?.[s]??1;b.armFree(s,(st.am+st.aa*c)*(amp<.5?amp*2:1)*1,st.ab-1.5*c,6+4*c,(st.e0+st.ea*(.5+.5*e))*(amp<.3?.6:1),4,0,st.fin||6,st.cy*.3*c)}}
// ---------- the clips
const S1=(a,b,t)=>{t=Math.min(1,Math.max(0,(t-a)/(b-a)));return t*t*(3-2*t)}
function clips(b,style,put){
  const k=b.k,J=b.J,sv=style||{},H=b.H,nk=()=>b.P[4];
  const base={S:(sv.S||.80)*H,w:(sv.w||.046)*k,pitch:PITCH,yaw:sv.yaw||5,roll:sv.roll||3.4,sway:(sv.sway||.017)*k,bob:.024*k,cy:sv.cy||5.5,lean:sv.lean||2.5,tilt:3,toe:sv.toe||7,am:3,aa:sv.aa||19,ab:sv.ab||0,e0:9,ea:16}
  const c1=curve([0,0,.16,.105*k,.34,.128*k,.58,.055*k,.80,.030*k,1,0]);base.lift=(u,a,c)=>a+(c-a)*S1(0,.62,u)+c1(u)
  const low=(st,fr=80)=>{ // the highest hips at which both legs still reach their feet
    let d=.02;for(let it=0;it<60;it++){let ok=true;b.drop=d;for(let i=0;i<fr&&ok;i++){const f=i/fr;b.reset();gait(b,f,st,{});for(let s=0;s<2;s++){const q=wrap(f+s*.5),i0=s?20:16;const L=b.leg[s],D=len(sub(b.P[i0+2],b.P[i0])),lim=q>.50&&q<.7?.996:q<.03||q>.97?.9945:.989;if(D>(L.l1+L.l2)*lim){ok=false;break}}}if(ok)break;d-=.0025}st.drop=b.drop;return st}
  const run=(id,fn)=>{for(let i=0;i<FR;i++){b.reset();fn(i/FR);if(b.R[24]===ID)b.bag(0,0);put(id,i,b)}}
  low(base);const W=(id,o,arm)=>run(id,f=>{b.drop=base.drop;gait(b,f,base,o);arm(f)})
  const PK=13.5e-3*k,C52=Math.cos(52*D2R),S52=Math.sin(52*D2R)
  const hold=(f,d=0)=>{ // phone in the right hand, screen to the face. It lies across the fingers
    const n=nk(),h=b.hand[1],L=nor([.05,.60,.80]),N=nor(sub([.06,.76,-.62],sc(L,dot([.06,.76,-.62],L)))),P=sc(crs(N,L),h.sg),fd=sub(sc(L,C52),sc(P,S52)),C=add(n,[-.035*k,-.215*k+.004*cs(2*f)+d,.300*k]),w=sub(b.wrist(1,C,fd,N,[.010,.0205,0]),sc(L,.012));b.armTo(1,w,[-.50,-1,-.30],[fd,N],[-14,34,4,28],2)}
  const cup=(f,d=0,u=0)=>{const n=nk(),A=nor([-.10*u,1,-.62*u]),f0=[-.34-.40*u,0,.94-.35*u],fd=nor(sub(f0,sc(A,dot(f0,A)))),N=sc(crs(fd,A),b.hand[0].sg),C=add(n,[(.135-.105*u)*k,(-.300+.300*u)*k+.004*cs(2*f)+d,(.285-.125*u)*k]);b.armTo(0,b.wrist(0,C,fd,N,[.012,PK+.034,.012]),[.45+.4*u,-1,-.45+.2*u],[fd,N],[16,22,2,30],0)}
  W(0,{},f=>{arms(b,f,base);b.bag()})
  W(1,{lean:2.5,head:24},f=>{arms(b,f,base,{skip:1,amp:[.8,1]});hold(f)})
  W(2,{side:-2.2},f=>{arms(b,f,base,{amp:[1,.42]});b.finger(1,[46,62,18,20]);b.bag(5*cs(f-.12)-2,-2)})
  W(WALKCUP,{},f=>{arms(b,f,base,{skip:0});cup(f)})
  const lj=curve([0,0,.2,.16*k,.42,.24*k,.7,.11*k,.9,.03*k,1,0]),jog={...base,fin:[40,52,14,12],S:1.22*H,con:.38,mid:.15,w:.03*k,run:1,pitch:curve([0,6,.05,0,.16,0,.24,-16,.33,-42,.38,-56,.46,-66,.58,-50,.72,-14,.86,4,.95,8,1,6]),bob:.030*k,sway:.008*k,yaw:7,cy:9,lean:8,tilt:6,am:-4,aa:30,ab:4,e0:62,ea:26,lift:(u,a,c)=>a+(c-a)*S1(0,.8,u)+lj(u)};low(jog)
  run(3,f=>{b.drop=jog.drop;gait(b,f,jog,{head:3});arms(b,f,jog)})
  // standing: the weight goes slowly from one leg to the other
  const stand=(id,o,arm)=>run(id,f=>{const s=sn(f),br=cs(2*f),wx=.6*s+.25,sx=.026*k*wx;b.trunk([sx,-.012*k-.004*k*Math.abs(wx),-.006],[o.yaw||0,2,2.6*wx],[-(o.yaw||0)*.4+1.2*sn(f+.2),(o.lean??-1)+.5*br-2,-3.1*wx],[(o.hy?o.hy(f):7*sn(f-.13)),o.head?o.head(f):1.5+1.2*sn(2*f+.1),1.2*wx+(o.hr?o.hr(f):0)]);for(let q=0;q<2;q++){const sg=q?-1:1;b.legTo(q,[sg*(o.w||.095)*k,b.ay,(q?o.zr||.035:-.02)*k],12,RY(sg*(q?16:9)),0)}arm(f,br)})
  const rest=(s,f)=>b.armFree(s,-1+1.2*sn(f+.1*s),1+.5*sn(2*f),8,8+2*sn(f+.3),3,0,b.fist&&s?[46,62,18,20]:8,0)
  stand(4,{},f=>{rest(0,f);rest(1,f)})
  b.fist=1;stand(STANDBAG,{},f=>{rest(0,f);rest(1,f);b.bag(1.2*sn(f+.1),-.8)});b.fist=0
  stand(5,{head:f=>27+2*sn(f),hy:f=>-3+2*sn(f),lean:2},f=>{rest(0,f);hold(f*.5,.004*sn(f))})
  stand(STANDCUP,{},f=>{const up=S1(.62,.70,f)*(1-S1(.80,.88,f));rest(1,f);cup(f*.5,0,up)})
  stand(6,{head:f=>1+3*sn(3*f)*S1(.0,.2,f)*(1-S1(.8,1,f)),hy:f=>6*sn(2*f+.1),hr:f=>2.5*sn(2*f),lean:0},f=>{const n=nk(),e=S1(.02,.12,f)*(1-S1(.55,.68,f)),g=S1(.30,.42,f)*(1-S1(.82,.95,f)),t=sn(4*f),A=(s,q)=>{const sg=s?-1:1,w=q*(1+.10*t*(s?1:-1));const p0=add(b.J[s?14:9],[0,0,0]),lo=add(add(b.P[3],ap(b.R[3],sub(p0,b.J[3]))),[0,0,0]),hi=add(n,[sg*(.20+.05*t)*k,(-.30+.05*sn(4*f+.25*s))*k,(.27+.03*t)*k]);const m=add(lo,sc(sub(hi,lo),q));b.armTo(s,m,[sg*.35,-1,-.5],[nor(add(sc([0,-1,.12],1-q),sc([-sg*.35,.30,.85],q))),nor(add(sc([-sg,0,0],1-q),sc([-sg*.45,.72,-.1],q)))],8+6*q,0)};A(0,e);A(1,g)})
  // sitting on a bench: hips over the origin
  run(7,f=>{const hy=Math.max(.46+.088*k,0),y0=J[16][1],br=cs(2*f);b.trunk([0,hy-y0,-J[16][2]],[0,-9,0],[2*sn(f),12+.5*br,0],[12*sn(f+.2),6+3*sn(2*f),1.5*sn(f)]);for(let q=0;q<2;q++){const sg=q?-1:1,L=b.leg[q],ay=Math.max(b.ay,hy-L.l2*.97),zz=(L.l1*.985)+(q?.05:-.03)*k;b.legTo(q,[sg*(.105)*k,ay,zz],7,mul(RY(sg*9),RX(ay>b.ay+.02?14:0)),0);const kn=b.P[q?21:17];b.armTo(q,[kn[0]*1.0,kn[1]+(sv.ab?.134:.112)*k,kn[2]-.15*k],[sg*.75,-.2,-.6],[nor([-sg*.18,-.10,.97]),nor([0,-1,-.10])],2,0)}})
  // riding: hips over the saddle, feet on the pedals, hands on the bar. The bike stands in BIKE
  const bar=(g,R=ID)=>{for(let q=0;q<2;q++){const sg=q?-1:1,m=v=>ap(R,[sg*v[0],v[1],v[2]]),pn0=nor(m(g.pn)),fd=nor(sub(m(g.fd),sc(pn0,dot(m(g.fd),pn0))));b.armTo(q,b.wrist(q,m(g.at),fd,pn0,[g.g[0],PK+g.g[1],0]),[sg*.65,-1,-.1],[fd,pn0],g.fin,3)}}
  const pedal=(q,f,R=ID)=>{const sg=q?-1:1,a=TAU*(f+q*.5),pz=BIKE.bb[2]+Math.sin(a)*BIKE.crank,py=BIKE.bb[1]+Math.cos(a)*BIKE.crank,pt=-14-14*Math.cos(a-.9);/* the ball of the foot stands on the pedal */const c=Math.cos(-pt*D2R),sN=Math.sin(-pt*D2R),vz=-b.bz*.92,vy=b.ay+.012;b.legTo(q,ap(R,[sg*.105,py+(vy*c-vz*sN),pz+(vy*sN+vz*c)]),3,mul(R,mul(RY(sg*3),RX(-pt))),0)}
  for(const[id,g]of[[CYCLE,BIKE.up],[RACE,BIKE.race],[SLOW,{...BIKE.up,hip:[0,1.0,-.325],lean:7,head:6}]])run(id,f=>{const y0=J[16][1],s2=.6*sn(2*f);b.trunk([.006*sn(f),g.hip[1]-y0,g.hip[2]-J[16][2]],[1.2*sn(f),g.lean*.55,1.2*cs(f)],[-1.2*sn(f),g.lean*.45+s2*.3,-1.4*cs(f)],[3*sn(f*1),g.head,0]);pedal(0,f);pedal(1,f);bar(g)})
  // out of the saddle: the whole weight goes from one pedal to the other, and the arms pull the bicycle to the other side
  run(TREAD,f=>{const g=BIKE.up,w=sn(f),R=RZ(SWAY/D2R*w),L=b.leg[0],hy=Math.min(1.13*k,.205+(L.l1+L.l2)*.965)+.018*k*cs(2*f);b.trunk([.022*w,hy-J[16][1],-.085-J[16][2]],[3.5*w,17,-2.5*w],[-3.5*w,13+1.2*cs(2*f),2.2*w],[0,3,0]);pedal(0,f,R);pedal(1,f,R);bar(g,R)})
  // waiting at a light: off the saddle, the left foot on the ground, the other one on its pedal. The bike leans over by LEAN
  // walking it backwards: the same, and the left foot steps
  const wait=(g,f,ph,fz0,up)=>{const L=b.leg[0],x=.25*k,ay=b.ay+x*Math.tan(LEAN),R0=(L.l1+L.l2)*.975,hz=-.07,fz=hz+.05+fz0,hy=Math.min(ay+Math.sqrt(Math.max(R0*R0-(x-J[16][0])**2-.0025,.01)),g.hip[1]+.02)-Math.abs(fz0)*.12,l=g===BIKE.up?9:26;b.trunk([.012,hy-J[16][1],hz-J[16][2]],[3,l*.55,-3],[0,l*.45,3],[14,2,0]);b.legTo(0,[x,ay+up,fz],14,mul(RZ(LEAN/D2R),mul(RY(12),RX(up*180))),0);pedal(1,ph);bar(g)}
  for(const[id,g]of[[WAIT,BIKE.up],[WAITR,BIKE.race]])run(id,f=>wait(g,f,f,0,0))
  run(PADDLE,f=>{const d=f<.55?f/.55:1-(f-.55)/.45;wait(BIKE.up,f,.62,-.17*k+.36*k*(f<.55?d:d*d*(3-2*d)),f<.55?0:.055*k*Math.sin(Math.PI*(f-.55)/.45))})
}
// the bike in the rider's space: origin on the ground between the wheels
const LEAN=.085,SWAY=.075,BIKE={r:.335,back:[0,.335,-.50],front:[0,.335,.55],bb:[0,.285,-.075],crank:.168,up:{hip:[0,1.0,-.275],bar:[.264,1.078,.235],at:[.282,1.058,.231],lean:17,head:3,fd:[.16,-.30,.94],pn:[-.02,-.95,-.30],g:[-.004,.0165],fin:[52,66,30,26]},race:{hip:[0,1.02,-.255],at:[.2085,1.002,.432],lean:44,head:14,fd:[.10,-.42,.90],pn:[-.70,-.62,-.25],g:[-.014,.016],fin:[22,40,16,20]}}
// ---------- the baked data
let FIG=null,G=null,shade=null,TI=384
const bytes=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
async function unpack(){
  const raw=await new Response(new Blob([bytes(MESH)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),n=new DataView(raw).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,4,n))),D=new Uint8Array(raw,4+n)
  const u16=(r,m)=>{const o=new Uint16Array(m),p=r[0];for(let i=0;i<m;i++)o[i]=D[p+i]|D[p+m+i]<<8;return o},sums=(r,m,c)=>{const z=u16(r,m*c),o=new Int32Array(m*c);for(let k=0;k<c;k++){let s=0;for(let i=0;i<m;i++){const v=z[k*m+i];s+=v&1?-(v+1)/2:v/2;o[k*m+i]=s}}return o}
  for(const f of head.figs)for(const l of['near','mid','far']){const e=f[l],m=e.nv,t=e.nt*3,q=u16(e.i,t),I=new Uint16Array(t);let h=0;for(let i=0;i<t;i++){I[i]=h-q[i];if(!q[i])h++}
    const p=sums(e.p,m,3),P=new Float32Array(m*3),ip=new Int32Array(m*3);for(let i=0;i<m;i++)for(let k=0;k<3;k++){ip[i*3+k]=p[k*m+i];P[i*3+k]=p[k*m+i]/head.q+f.lo[k]}
    const b=new Uint8Array(m*4),w=new Uint8Array(m*4),s=D.subarray(e.s[0],e.s[0]+m);for(let i=0;i<m;i++){let r=31;for(let k=0;k<4;k++)b[i*4+k]=D[e.b[0]+k*m+i];for(let k=0;k<3;k++){const v=D[e.w[0]+k*m+i];w[i*4+k+1]=v;r-=v}w[i*4]=r}
    const o=f[l]={nv:m,nt:e.nt,I,P,ip,b,w,s};if(l==='near'){const u=sums(e.u,m,2),U=o.U=new Float32Array(m*2);for(let i=0;i<m;i++){U[i*2]=u[i]/head.uq;U[i*2+1]=u[m+i]/head.uq}
      // smooth directions, shared by points at one place of one piece (the maps were made with the same rule)
      const key=new Map(),id=new Int32Array(m);let c=0;for(let i=0;i<m;i++){const x=((ip[i*3]*8192+ip[i*3+1])*8192+ip[i*3+2])*512+s[i]*2+(U[i*2+1]>.984?1:0);let v=key.get(x);if(v===undefined)key.set(x,v=c++);id[i]=v}const A=new Float64Array(c*3);for(let i=0;i<t;i+=3){const a=I[i]*3,d=I[i+1]*3,g=I[i+2]*3,ux=P[d]-P[a],uy=P[d+1]-P[a+1],uz=P[d+2]-P[a+2],vx=P[g]-P[a],vy=P[g+1]-P[a+1],vz=P[g+2]-P[a+2],nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;for(let k=0;k<3;k++){const j=id[I[i+k]]*3;A[j]+=nx;A[j+1]+=ny;A[j+2]+=nz}}
      const N=o.N=new Float32Array(m*3);for(let i=0;i<m;i++){const j=id[i]*3,q=1/Math.max(Math.hypot(A[j],A[j+1],A[j+2]),1e-12);N[i*3]=A[j]*q;N[i*3+1]=A[j+1]*q;N[i*3+2]=A[j+2]*q}}
    else{o.n=D.subarray(e.n[0],e.n[0]+2*m);o.a=D.subarray(e.a[0],e.a[0]+m)}}
  TI=head.ti;return head.figs
}
async function maps(){
  const N=512,L=MAPS.length,out=new Uint8Array(N*N*4*L),cv=document.createElement('canvas'),x=cv.getContext('2d',{willReadFrequently:true}),im=await Promise.all(MAPS.map(m=>{const i=new Image();i.src='data:image/avif;base64,'+m;return i.decode().then(()=>i,()=>null)}))
  cv.width=cv.height=N;x.imageSmoothingQuality='high'
  for(let l=0;l<L;l++){const o=l*N*N*4;if(!im[l]){for(let i=0;i<N*N*4;i++)out[o+i]=i%4===2?230:128;continue} // no picture: plain cloth
    const part=(c,a,b,w)=>{x.drawImage(im[l],a+(w<N?.25:0),b+(w<N?.25:0),w-(w<N?.5:0),w-(w<N?.5:0),0,0,N,N);const d=x.getImageData(0,0,N,N).data;for(let i=0;i<N*N;i++)out[o+i*4+c]=d[i*4]};part(3,0,0,N);part(0,N,0,TI);part(1,N,TI,TI);part(2,0,N,TI);if(l%3===2)await new Promise(r=>setTimeout(r))}
  const t=new T.DataArrayTexture(out,N,N,L);t.format=T.RGBAFormat;t.type=T.UnsignedByteType;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.anisotropy=touch?2:4;t.needsUpdate=true;return t
}
// ---------- shaders
const BW=()=>FIG.length*NB*3,BH=CLIPS*ROWS,AW=512
// what every body does in the vertex shader. aA: kind, what it carries (bits), seed, how much of the old pose; aB: row of the pose, row of the old pose, bright, old?
const AXIS=[0,.9397,-.3420],PIV=[0,.335,.50]
const VH=near=>`attribute vec4 aA,aB;${near?'attribute vec2 aU,aS;attribute vec4 aBo,aWe;varying vec2 vQ;':'uniform highp sampler2D uAt;uniform vec4 uOff[12];varying float vA;'}
uniform highp sampler2D uBones;uniform highp sampler2D uPal;uniform highp vec4 uFace[12];uniform vec4 uArm[12];varying vec3 vC,vD,vR;flat varying vec4 vS;
vec3 gP,gN,gR;float gSlot,gOpt,gAo;
uint uh(uint n){n=(n^(n>>16))*0x45d9f3bu;n=(n^(n>>16))*0x45d9f3bu;return n^(n>>16);}
float hs(float k){return float(uh(floatBitsToUint(aA.z)+uint(k)*2654435761u)>>8)*5.9604645e-8;}
vec3 oct(vec2 e){vec3 v=vec3(e,1.-abs(e.x)-abs(e.y));if(v.z<0.)v.xy=(1.-abs(v.yx))*vec2(v.x>=0.?1.:-1.,v.y>=0.?1.:-1.);return normalize(v);}
void body_(){vec4 bo,we;float ki=floor(aA.x+.5);
${near?'gP=position;gN=normal;gSlot=aS.x;gOpt=aS.y;bo=aBo;we=aWe/31.;gAo=1.;':`float id=position.x;int n=int(id+.5),K=int(ki);vec4 of=uOff[K];gP=vec3(0.);gN=vec3(0.,1.,0.);gSlot=0.;gOpt=0.;gAo=1.;gR=gP;if(id>=of[LEV+1])return;int t=(int(of[LEV]+.5)+n)*2;vec4 a=texelFetch(uAt,ivec2(t%${AW},t/${AW}),0),b=texelFetch(uAt,ivec2(t%${AW}+1,t/${AW}),0);gP=a.xyz;float s=floor(a.w+.5);gSlot=mod(s,16.);gOpt=mod(floor(s/16.),16.);gAo=floor(s/256.)/31.;float q=floor(b.x+.5);gN=oct(vec2(mod(q,256.)-128.,floor(q/256.)-128.)/127.);q=floor(b.y+.5);bo=vec4(mod(q,32.),mod(floor(q/32.),32.),mod(floor(q/1024.),32.),floor(q/32768.));q=floor(b.z+.5);we.yzw=vec3(mod(q,32.),mod(floor(q/32.),32.),floor(q/1024.))/31.;we.x=1.-we.y-we.z-we.w;if(LEV==0)we.xyz/=max(we.x+we.y+we.z,.01);else we.xy/=max(we.x+we.y,.01);`}
gR=gP;if(gOpt>.5&&mod(floor(aA.y/exp2(gOpt)+.002),2.)<.5){gP=vec3(0.,.02,0.);return;}
if(aB.w!=0.){float w=0.;for(int i=0;i<4;i++){float b=floor(bo[i]+.5);if(b>4.5&&b<5.5)w+=we[i];else if(b>3.5&&b<4.5)w+=we[i]*.45;}if(w>.01){float t=aB.w*w,c=cos(t),s=sin(t),z=uArm[int(ki)].w;gP=vec3(gP.x*c+(gP.z-z)*s,gP.y,z+(gP.z-z)*c-gP.x*s);gN=vec3(gN.x*c+gN.z*s,gN.y,gN.z*c-gN.x*s);}} // this one looks round
${near?'':'if(LEV==0)'}{ // no two heads are quite alike: width, length, jaw and nose
 vec4 f=uFace[int(ki)];float up=smoothstep(f.w-.075,f.w-.030,gP.y);if(up>0.){vec3 c=vec3(0.,f.y-.02,f.z-.115),q=gP-c;float lo=smoothstep(f.y-.015,f.w-.010,gP.y),nz=smoothstep(.020,.004,abs(q.x))*smoothstep(f.w+.006,f.w+.030,gP.y)*smoothstep(f.y+.012,f.y-.020,gP.y)*step(f.z-.045,gP.z);
 q.x*=1.+(.075*(hs(51.)-.5)-.13*(hs(52.)-.5)*lo)*up;q.y*=1.+.075*(hs(53.)-.5)*up;q.z*=1.+.05*(hs(54.)-.5)*up;q.z+=nz*.012*(hs(55.)-.42);q.x*=1.+nz*.5*(hs(56.)-.5);gP=q+c;}}
vec4 r0=vec4(0.),r1=vec4(0.),r2=vec4(0.);float v0=aB.x/${BH.toFixed(1)},v1=aB.y/${BH.toFixed(1)};vec4 x=(ki*${NB*3}.+bo*3.+.5);
for(int i=0;i<${near?'4':'(LEV==0?3:2)'};i++){float w=we[i];if(w<.001)continue;float X=x[i];const float D=1./${(BW()).toFixed(1)};vec4 a=textureLod(uBones,vec2(X*D,v0),0.),b=textureLod(uBones,vec2((X+1.)*D,v0),0.),c=textureLod(uBones,vec2((X+2.)*D,v0),0.);
 if(aA.w>.001){a=mix(a,textureLod(uBones,vec2(X*D,v1),0.),aA.w);b=mix(b,textureLod(uBones,vec2((X+1.)*D,v1),0.),aA.w);c=mix(c,textureLod(uBones,vec2((X+2.)*D,v1),0.),aA.w);}
 r0+=a*w;r1+=b*w;r2+=c*w;}
vec4 h=vec4(gP-vec3(0.,1.,0.),1.);gP=vec3(dot(r0,h),dot(r1,h)+1.,dot(r2,h));gN=normalize(vec3(dot(r0.xyz,gN),dot(r1.xyz,gN),dot(r2.xyz,gN))+vec3(0.,1e-6,0.));
 if(aB.z!=0.){ // the hands of a cyclist go with the bar, the elbows follow half
  float w=0.;for(int i=0;i<4;i++){float b=floor(bo[i]+.5);if(b>6.5&&b<10.5||b>11.5&&b<15.5||b>24.5)w+=we[i];}if(w>.01){vec4 a=uArm[int(ki)];w*=gR.y>a.y?.40*smoothstep(a.x,a.y,gR.y):mix(1.,.40,smoothstep(a.z,a.y,gR.y));vec3 u=vec3(${AXIS.map(v=>v.toFixed(4))}),q=vec3(${PIV.map(v=>v.toFixed(4))}),v=gP-q;float t=aB.z*w,c=cos(t),s=sin(t);gP=q+v*c+cross(u,v)*s+u*dot(u,v)*(1.-c);gN=gN*c+cross(u,gN)*s+u*dot(u,gN)*(1.-c);}}
}
`
const VB=near=>`{float ki=floor(aA.x+.5),sl=gSlot;
 float sk=floor(hs(1.)*16.);vec4 skin=texelFetch(uPal,ivec2(int(sk),int(ki)*16),0);float dk=skin.a,hr=floor(hs(2.)*16.);vec3 hair=texelFetch(uPal,ivec2(int(hr),int(ki)*16+(dk>.5?15:1)),0).rgb;
 float row=sl>12.5&&sl<13.5?1.:sl;float cx=floor(hs(3.+row)*16.);if(row>13.5&&row<14.5)cx=8.+floor(cx*.5);vec4 c=texelFetch(uPal,ivec2(int(cx),int(ki)*16+int(row)),0);
 if(sl<.5)c=skin;if(row>.5&&row<1.5)c.rgb=hair;if(sl>2.5&&sl<3.5&&c.a>1.5)c=texelFetch(uPal,ivec2(int(floor(hs(5.)*16.)),int(ki)*16+2),0);
 float li=sl<.5?1.:sl>7.5&&sl<11.5?1.:.86+.28*hs(20.+row);if(sl>6.5&&sl<7.5&&gR.y>.075){float q=hs(17.);c.rgb=q<.55?vec3(.60,.59,.57):q<.8?vec3(.03,.03,.033):vec3(.16,.165,.18);}vC=c.rgb*li;if(sl>7.5&&sl<8.5)vC=mix(vec3(.024,.012,.006),vC,smoothstep(.16,.34,skin.g));vD=sl>8.5&&sl<9.5?skin.rgb:hair;vec4 o=texelFetch(uPal,ivec2(int(floor(hs(31.)*16.)),int(ki)*16+2),0);float pt=0.;
 if(sl>1.5&&sl<2.5){float r=hs(33.);vec4 p=texelFetch(uPal,ivec2(int(floor(hs(34.)*8.)),int(ki)*16+14),0);pt=r<p.g?floor(p.r+.5):0.;float lu=dot(vC,vec3(.3,.6,.1));vD=lu>.28?o.rgb*.8:o.rgb+.12;if(abs(dot(vD,vec3(.3,.6,.1))-lu)<.09)vD=lu>.2?vD*.25:vD+.35;}
 if(sl>8.5&&sl<9.5)pt=hs(40.)<.62?1.:0.;vS=vec4(sl,ki,pt,mod(floor(aA.y/64.+.002),2.)+2.*floor(aA.y/65536.));vR=gR;${near?'vQ=aU;if(aA.y>65535.5){float b=floor(aBo.x+.5);if(b<6.5||abs(b-11.)<.5||abs(b-24.)<.5)vR.y=9.;}':'vA=gAo;'}}
`
const FH=near=>`varying vec3 vC,vD,vR;flat varying vec4 vS;uniform vec4 uFace[12];${near?'uniform mediump sampler2DArray uMap;varying vec2 vQ;':'varying float vA;'}
vec4 gM;vec3 gWr;vec2 gSp;float gDir,gRim,gKill=0.,gFold=1.;
`
// colour of every kind of surface
const FB=near=>`vec3 wn=normalize(vNw)*(gl_FrontFacing?1.:-1.);float s=floor(vS.x+.5),pw=max(length(fwidth(vR)),1e-5);vec3 c=vC;gWr=vec3(.16);gSp=vec2(12.,.0);gRim=.05;float A=.5;
${near?'gM=texture(uMap,vec3(vQ,vS.y));vec3 wx=dFdx(vW),wy=dFdy(vW);vec2 sx=dFdx(vQ),sy=dFdy(vQ);float a0=pow(max(gM.b,.001),1.43);A=gM.a;if(vS.w>1.5&&vR.y>1.17)gKill=1.;':'gM=vec4(.5,.5,1.,.5);float a0=vA;'}
vec4 fa=uFace[int(vS.y+.5)];float gy=vR.y;
if(s<.5){ // skin
 float fl=.18;
 ${near?'c=mix(c,vD,clamp((.47-A)*2.6,0.,1.));fl=clamp((A-.505)*8.,0.,1.);float l=clamp((A-.64)*4.6,0.,1.);c=mix(c,c*vec3(.90,.50,.47),l);gSp=vec2(22.,.045);':`vec2 e=vec2(abs(vR.x)-fa.x,gy-fa.y);if(vR.z>fa.z-.035){float d=exp(-dot(e*vec2(48.,85.),e*vec2(48.,85.)));c*=1.-.62*d;vec2 b=vec2(abs(vR.x)-fa.x*1.05,gy-fa.y-.021);c=mix(c,vD,.6*exp(-dot(b*vec2(42.,170.),b*vec2(42.,170.))));vec2 m=vec2(vR.x,gy-fa.w);c=mix(c,c*vec3(.76,.44,.41),.8*exp(-dot(m*vec2(42.,120.),m*vec2(42.,120.))));vec2 k=vec2(abs(vR.x)-fa.x*1.2,gy-fa.y+.034);fl+=.5*exp(-dot(k*vec2(50.,60.),k*vec2(50.,60.)));}gSp=vec2(22.,.03);`}
 c*=mix(vec3(1.),vec3(1.10,.80,.72),fl*.75); // blood in cheeks, nose, ears and fingers
 gWr=vec3(.42,.20,.14);gRim=.05;c*=mix(vec3(.93,.80,.76),vec3(1.),smoothstep(.15,.75,a0));
}else if(s==8.){ // eyes
 c=A>.75?vec3(.60,.56,.52)*mix(1.,.62,uNight):A>.33?vC*1.2:A>.2?vC*.5:vec3(.004);gSp=vec2(90.,.6);
}else if(s==1.||s==13.){float k=A*2.;c*=.55+.62*k*k*.5+.14*k;gSp=vec2(18.,near_>.5?.015+.085*k*k:.05);gWr=vec3(.25);gRim=.09;
}else if(s==10.){vec2 q=fract(vR.xy*vec2(37.,31.));c=vec3(.02);glow=mix(vec3(.62,.75,1.),vec3(.95,.97,1.),step(.35,fract(gy*43.)))*(.12+uNight*.75);
}else if(s==9.){if((vS.z>.5||uNight>.5)&&vR.z>fa.z-.03){vec2 e=vec2(abs(vR.x)-fa.x*1.04,gy-fa.y+.004)/vec2(.0205,.0150);if(dot(e,e)<1.)${near?'gKill=1.':'c=vD*(1.-.45*exp(-dot(e,e)*2.5))'};}else c*=.8; // clear glasses: only the frame
 gSp=vec2(60.,.35);
}else{
 c=c*(near_*A*2.+(1.-near_))+(near_>.5?max(A-.5,0.)*.03:0.);gSp=vec2(6.,.035);
 if(s==2.){float p=vS.z,z=0.;vec3 q=vR;float px=pw;
  if(p==1.){z=box(fract(q.y/.055),.0,.42,px/.055);z*=step(.2,1.);}
  else if(p==2.){float u=box(fract(q.x/.062+.12),0.,.38,px/.062),v=box(fract(q.y/.062),0.,.38,px/.062);z=(u+v)*.36+.22*box(fract(q.x/.062+.72),0.,.07,px/.062);}
  else if(p==3.){float u=box(fract(q.x/.085),0.,.030,px/.085),v=box(fract(q.y/.085),0.,.030,px/.085);z=max(u,v)*.8;}
  else if(p==4.){z=box(fract(q.x/.022),0.,.07,px/.022)*.35;}
  else if(p==5.){vec2 e=vec2(q.x,q.y-fa.y+.335);float l=length(e);z=q.z>.02?bar(l,-1.,.062,px)*(1.-bar(fract((e.y+.062)/.0165),-1.,.62*clamp(.55-e.y/.07,0.,1.),px/.0165)):0.;}
  else if(p==6.){vec2 e=vec2(q.x,q.y-fa.y+.335);if(q.z>.02&&abs(e.y)<.032){float x=e.x+.075,h=.028,w=.011;float n=bar(x,0.,w,px)+bar(x,.034,.034+w,px);float dg=bar(x-.0225+e.y*.60,-.008,.008,px)*bar(x,0.,.045,px);z=max(n,dg);x=e.x+.0225;float st=bar(x,.017,.028,px)*step(e.y,.002),ar=(bar(x-.0225-(e.y)*.60,-.0062,.0062,px)+bar(x-.0225+(e.y)*.60,-.0062,.0062,px))*step(-.002,e.y);z=max(z,max(st,min(ar,1.))*bar(x,-.001,.046,px));x=e.x-.031;float c0=bar(x,0.,w,px)+(bar(e.y,h-.011,h,px)+bar(e.y,-h,-h+.011,px))*bar(x,0.,.040,px);z=max(z,min(c0,1.));z*=bar(e.y,-h,h,px);}}
  else if(p==7.){vec3 g=vec3(q.x,q.y,q.z)*26.;vec2 a=vec2(g.x+g.z*.7,g.y),i=floor(a),f=fract(a)-.5;float r=h1(i);vec2 o=(vec2(h1(i+3.),h1(i+7.))-.5)*.5;z=r<.62?smoothstep(.27,.27-min(px*26.,.25)-.03,length(f-o)):0.;z*=1.-smoothstep(.02,.05,px);}
  c=mix(c,vD,clamp(z,0.,1.));}
 if(s==2.&&vS.y==4.&&near_<.5){float e=abs(fract(vR.y/.078+.5)-.5)*.078;c*=1.-.34*exp(-e*e/.00005)*(1.-smoothstep(.008,.03,pw));} // seams of the padded jacket
 if(s==3.){float n=vn(vR.xy*vec2(520.,60.)+vR.z*300.);float dn=smoothstep(.02,.10,vC.b-vC.r);c*=1.+(n-.5)*.30*dn*(1.-smoothstep(.002,.008,pw));}
 else if(s==4.||s==5.){gSp=vec2(20.,.05);}
 gWr=vec3(.20);gRim=.09;c=max(c,vec3(.016,.016,.0175));
}
bool ins=!gl_FrontFacing&&dot(vNw,cameraPosition-vW)<=0.;if(ins)a0=max(a0,vS.w>1.5?.8:.34);
ao=open(vW)*(.12+.88*a0);gDir=smoothstep(.04,.42,a0);c*=.80+.20*smoothstep(.05,.7,a0);
// a small fold that turned over still looks at us with its smooth direction: that is not the inside of the cloth
if(!gl_FrontFacing&&!ins)gFold=-1.;if(ins&&vS.w<1.5){ao*=.62;gDir*=.4;c*=.75;}
// lamps shine from above and from one side, or everybody looks cut out of paper at night
if(uNight>.5){wn*=gFold;${near?'vec3 a=-cross(wy,wn),b=-cross(wn,wx);float fl=dot(cross(wx,wy),wn)<0.?-1.:1.;vec3 tx=a*sx.x+b*sy.x,ty=a*sx.y+b*sy.y;float lx=dot(tx,tx),ly=dot(ty,ty);vec2 m=(gM.xy-.50196)*(s<.5||s==8.?.7:2.)*step(vQ.y,.984);if(lx>1e-24&&ly>1e-24)wn=normalize(wn*sqrt(max(1.-dot(m,m),.08))+(tx*(m.x*inversesqrt(lx))+ty*(m.y*inversesqrt(ly)))*fl);':''}
 float f=dot(wn,vec3(.44,.80,.41));c*=s<.5||s==8.?mix(.42,1.18,smoothstep(-.7,.95,f))*mix(.62,1.,smoothstep(.1,.7,a0)):mix(.20,1.28,smoothstep(-.62,.95,f))*mix(.38,1.,smoothstep(.08,.85,a0));}
if(uNight>.5&&vS.w>.5&&vS.w<1.5&&s<.5)glow+=c*vec3(.55,.70,1.)*.26*clamp(.45-normalize(vNw).y,0.,1.)*step(fa.y-.14,gy); // the light of the telephone on the face
diffuseColor.rgb=c;`
const LITS=`varying vec3 vViewPosition;struct LambertMaterial{vec3 diffuseColor;float specularStrength;};
void RE_Direct_Lambert(const in IncidentLight directLight,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in LambertMaterial material,inout ReflectedLight reflectedLight){
 float d=dot(geometryNormal,directLight.direction);vec3 w=max((vec3(d)+gWr)/(1.+gWr),vec3(0.));w=w*w*(1.-.35*gWr)+w*.35*gWr;w=mix(vec3(max(d,0.)),w,.75);vec3 L=directLight.color*gDir;
 reflectedLight.directDiffuse+=w*L*BRDF_Lambert(material.diffuseColor);vec3 h=normalize(directLight.direction+geometryViewDir+vec3(0.,1e-5,0.));reflectedLight.directDiffuse+=L*(gSp.y*.32*pow(max(dot(geometryNormal,h),1e-4),gSp.x)*smoothstep(0.,.25,d));
 float r=1.-max(dot(geometryNormal,geometryViewDir),0.);reflectedLight.directDiffuse+=L*material.diffuseColor*(gRim*r*r*r*smoothstep(-.35,.5,d));}
void RE_IndirectDiffuse_Lambert(const in vec3 irradiance,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in LambertMaterial material,inout ReflectedLight reflectedLight){float r=1.-max(dot(geometryNormal,geometryViewDir),0.);reflectedLight.indirectDiffuse+=irradiance*(BRDF_Lambert(material.diffuseColor)+vec3(.022+.03*gSp.y)*r*r*r);}
#define RE_Direct RE_Direct_Lambert
#define RE_IndirectDiffuse RE_IndirectDiffuse_Lambert`
// folds from the map, laid on the smooth direction
const BUMP=`{vec3 q0=dFdx(vViewPosition),q1=dFdy(vViewPosition);vec2 s0=dFdx(vQ),s1=dFdy(vQ);vec3 a=cross(q1,normal),b=cross(normal,q0);float fl=dot(cross(q0,q1),normal)<0.?-1.:1.;a*=-1.;b*=-1.;vec3 tx=a*s0.x+b*s1.x,ty=a*s0.y+b*s1.y;float lx=dot(tx,tx),ly=dot(ty,ty);vec2 m=(gM.xy-.50196)*1.6*step(vQ.y,.984);if(lx>1e-20&&ly>1e-20){vec3 n=normal*sqrt(max(1.-dot(m,m),.08))+(tx*(m.x*inversesqrt(lx))+ty*(m.y*inversesqrt(ly)))*fl*BSIGN;normal=normalize(n);}}`
const swap=(m,vs,fs)=>{const f=m.onBeforeCompile;m.onBeforeCompile=s=>{f(s);vs(s);fs?.(s)};return m}
function bodyMat(near,lev,un){
  const m=mat({key:'crowd'+(near?'N':'A'+lev),side:T.DoubleSide,vh:(near?'':`#define LEV ${lev}\n`)+VH(near),vb:VB(near),fh:(near?'#define near_ 1.\n#define BSIGN 1.\n':'#define near_ 0.\n')+FH(near),fb:FB(near)})
  return swap(m,s=>{Object.assign(s.uniforms,un);s.vertexShader=s.vertexShader.replace('#include <beginnormal_vertex>','body_();vec3 objectNormal=gN;').replace('#include <begin_vertex>','vec3 transformed=gP;')},s=>{s.fragmentShader=s.fragmentShader.replace('#include <lights_lambert_pars_fragment>',LITS).replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=gFold;');if(near)s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',BUMP).replace('#include <dithering_fragment>','if(gKill>.5)discard;')})
}
// soft dark spots under the feet: one under each foot, one wide one under the body. Bicycles: two wheels, the frame, and at night the light of the front lamp on the road
const spotMat=(un,wheels)=>new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4,uniforms:{...un,uNight:U.uNight,uHop:U.uHop},vertexShader:`attribute vec4 aA,aB;uniform highp sampler2D uBones;uniform vec4 uFoot[12];uniform vec3 uHop;uniform float uNight;varying vec2 q;varying float k,far_,lit;
vec3 foot(float X,float v,vec4 h){const float D=1./${BW().toFixed(1)};return vec3(dot(textureLod(uBones,vec2(X*D,v),0.),h),dot(textureLod(uBones,vec2((X+1.)*D,v),0.),h)+1.,dot(textureLod(uBones,vec2((X+2.)*D,v),0.),h));}
void main(){q=position.xz*2.;lit=0.;vec3 c=vec3(0.);vec2 sz;${wheels?'float w=position.y;c.z=w<.5?-.5:w<1.5?.55:0.;sz=w<1.5?vec2(.20,.62):vec2(.62,1.9);k=w<1.5?.62:.34;if(w>2.5){lit=1.;k=.42*uNight;c.z=3.1;c.x=-sin(aA.w)*2.2;sz=vec2(1.5,3.6)*step(.5,uNight);}':`int K=int(aA.x+.5);vec4 f=uFoot[K];float w=position.y;k=.40;if(w>2.5)sz=vec2(0.);else if(w<1.5){float b=w<.5?18.:22.,X=float(K)*${NB*3}.+b*3.+.5;vec4 h=vec4((w<.5?1.:-1.)*f.x,-1.,f.y,1.);c=foot(X,aB.x/${BH.toFixed(1)},h);if(aA.w>.001)c=mix(c,foot(X,aB.y/${BH.toFixed(1)},h),aA.w);float y=max(c.y,0.);k=.78*exp(-y*14.);sz=vec2(.20,.42)*f.z*(1.+y*2.);}else{sz=vec2(.62,.62)*f.z;}`}
vec4 p=instanceMatrix*vec4(c.x+position.x*sz.x,.012+position.y*.001,c.z+position.z*sz.y,1.);p.y=instanceMatrix[3].y+.012-(distance(instanceMatrix[3].xz,uHop.xy)<.1?uHop.z:0.);far_=distance(p.xyz,cameraPosition);gl_Position=projectionMatrix*viewMatrix*p;}`,fragmentShader:`uniform float uNight;varying vec2 q;varying float k,far_,lit;void main(){float r=dot(q,q),a=max(1.-r,0.);a=a*a*k*(1.-smoothstep(40.,70.,far_))*mix(.80,.62,uNight);if(a<.004)discard;gl_FragColor=lit>.5?vec4(vec3(.80,.76,.66),a):vec4(.006,.007,.012,a);}`})
function spots(){const P=[],I=[];for(let w=0;w<4;w++){for(const[x,z]of[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]])P.push(x*1.,w,z);const a=w*4;I.push(a,a+2,a+1,a,a+3,a+2)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setIndex(I);return g}
// triangles -> one strip. Pieces are joined by corners said twice, every piece starts at an even place so that it keeps its outside outside
function strips(I){
  const nt=I.length/3,e=new Map(),done=new Uint8Array(nt),o=[],K=(a,b)=>a*65536+b;for(let i=0;i<nt;i++)for(let k=0;k<3;k++)e.set(K(I[i*3+k],I[i*3+(k+1)%3]),i)
  // the triangle on the other side of the edge a-b, which has it as b-a here
  const next=(a,b)=>{const q=e.get(K(a,b));return q===undefined||done[q]?-1:q},third=(q,a,b)=>{for(let k=0;k<3;k++){const v=I[q*3+k];if(v!==a&&v!==b)return v}return-1},free=q=>{let n=0;for(let k=0;k<3;k++)if(next(I[q*3+(k+1)%3],I[q*3+k])>=0)n++;return n}
  const run=(q,k,mark)=>{const s=[I[q*3+k],I[q*3+(k+1)%3],I[q*3+(k+2)%3]],l=[q];done[q]=1;for(;;){const n=s.length,a=s[n-2],b=s[n-1],r=n&1?next(b,a):next(a,b);if(r<0)break;s.push(third(r,a,b));done[r]=1;l.push(r)}if(!mark)for(const z of l)done[z]=0;return s}
  let left=nt,from=0;while(left>0){let b=-1,bf=9;for(let i=from,c=0;i<nt&&c<60;i++){if(done[i]){if(i===from)from++;continue}c++;const f=free(i);if(f<bf){bf=f;b=i;if(f<2)break}}let bk=0,bl=0;for(let k=0;k<3;k++){const l=run(b,k,false).length;if(l>bl){bl=l;bk=k}}const s=run(b,bk,true);left-=s.length-2;if(o.length){o.push(o[o.length-1],s[0]);if(o.length&1)o.push(s[0])}for(const v of s)o.push(v)}
  o.push(o[o.length-1],o[o.length-1]);return o
}
// ---------- build once
let busy=null
export function crowd(){return busy??=build()}
async function build(){
  ({MESH,MAPS}=await import('./crowddata.js'));FIG=await unpack();const uMap={value:await maps()},K=FIG.length,W=BW(),half=T.DataUtils.toHalfFloat,B16=new Uint16Array(W*BH*4),row=new Float32Array(NB*12);
  FIG.forEach((f,k)=>{const b=new Body(f),L=LOOKS[k],o=k*NB*3;f.stride=.80*f.H*(L.old?.92:L.child?1.0:L.n==='m_heavy'||L.n==='f_heavy'?.92:1);const sty={S:f.stride/f.H,lean:L.old?6:2.5,aa:L.old?14:L.n==='m_heavy'?16:19,ab:f.heavy?3:0,roll:L.n[0]==='f'?4.6:3,yaw:L.n[0]==='f'?6:4.5,w:L.n[0]==='f'?.036:L.n==='m_heavy'?.07:.05,toe:L.n==='m_heavy'?11:L.n[0]==='f'?4:7}
    const put=(id,i,b)=>{b.write(row,0);for(const r of i?[i]:[0,FR]){const y=id*ROWS+r;let p=(y*W+o)*4;for(let j=0;j<NB*3;j++){const q=j*4,g=j%3;/* seen from a point one metre up: the numbers stay small and exact */const a=row[q],c=row[q+1],d=row[q+2],t=row[q+3]+c*1-(g===1?1:0);B16[p++]=half(a);B16[p++]=half(c);B16[p++]=half(d);B16[p++]=half(t)}}};b.fist=0;clips(b,sty,put)})
  const bones=new T.DataTexture(B16,W,BH,T.RGBAFormat,T.HalfFloatType);bones.minFilter=bones.magFilter=T.LinearFilter;bones.generateMipmaps=false;bones.needsUpdate=true
  // colours: one line for every slot of every person
  const pal=new Float32Array(16*16*K*4),set=(k,s,i,c,a=0)=>{const o=((k*16+s)*16+i)*4;pal[o]=c[0];pal[o+1]=c[1];pal[o+2]=c[2];pal[o+3]=a},line=(k,s,l,a)=>{const n=l.length;for(let i=0;i<16;i++)set(k,s,i,lin(l[Math.floor(i*n/16)]),a)}
  LOOKS.forEach((L,k)=>{if(k>=K)return;for(let i=0;i<16;i++){const j=Math.round(L.skin[0]+(L.skin[1]-L.skin[0])*i/15);set(k,0,i,lin(SKIN[j]),j>9?1:0)}
    line(k,1,L.hair||HAIR);line(k,2,L.top);if(L.bottom===0)line(k,3,L.top,2);else line(k,3,L.bottom||L.top);line(k,4,L.shoe);line(k,5,L.bag||BAG);line(k,6,L.inner||INNER);line(k,7,L.sole||SOLE);line(k,8,EYE);line(k,9,[BLK,BLK,'101114','2a1d14']);line(k,10,[BLK]);line(k,11,['e9e6df','e9e6df','f1efe9','c9a77c']);line(k,12,L.hat||HAT);line(k,14,L.tie||TIE);line(k,15,L.hair===GREY?['8d8b88','55504b','c3c1bd','2a2523']:DARKHAIR)
    const pr=L.pr||[0],ch={m_hoodie:.34,m_shirt:.42,m_suit:.22,m_heavy:.5,f_dress:.55,boy:.65,girl:.5}[L.n]||0;for(let i=0;i<8;i++){const o=((k*16+14)*16+i)*4;/* the pattern of the top sits in the first half of the tie line, ties use the other half */pal[o]=pr[i%pr.length];pal[o+1]=ch}const tl=L.tie||TIE;for(let i=0;i<8;i++)set(k,14,8+i,lin(tl[i%tl.length]))})
  const uPal={value:new T.DataTexture(pal,16,16*K,T.RGBAFormat,T.FloatType)};uPal.value.needsUpdate=true
  // middle and far bodies: long strips of triangles, so that a point is worked out about once and not for every corner. All bodies share one list of numbers; what stands at a number is looked up in a picture
  const st=FIG.map(f=>['mid','far'].map(l=>strips(f[l].I))),off=[];let tot=0,most=[0,0];for(const s of st){const o=[];s.forEach((a,j)=>{o.push(tot,a.length);tot+=a.length;most[j]=Math.max(most[j],a.length)});off.push(new T.Vector4(...o))}while(off.length<12)off.push(new T.Vector4());const ah=Math.ceil(tot*2/AW),At=new Float32Array(AW*ah*4);let p=0
  FIG.forEach((f,k)=>['mid','far'].forEach((l,j)=>{const e=f[l],m=e.nv,b=e.b,w=e.w;for(const v of st[k][j]){const q=v*4,nx=(e.n[v]<<24>>24)+128,ny=(e.n[m+v]<<24>>24)+128;At[p++]=e.P[v*3];At[p++]=e.P[v*3+1];At[p++]=e.P[v*3+2];At[p++]=e.s[v]+256*Math.round(e.a[v]/8);At[p++]=nx+256*ny;At[p++]=b[q]+32*b[q+1]+1024*b[q+2]+32768*b[q+3];At[p++]=w[q+1]+32*w[q+2]+1024*w[q+3];At[p++]=0}}))
  const uAt={value:new T.DataTexture(At,AW,ah,T.RGBAFormat,T.FloatType)};uAt.value.needsUpdate=true
  const pad=a=>{while(a.length<12)a.push(new T.Vector4());return a},un={uMap,uBones:{value:bones},uPal,uAt,uOff:{value:off},uFace:{value:pad(FIG.map(f=>new T.Vector4(...(f.face||[.03,f.H-.12,.1,f.H-.19]))))},uFoot:{value:pad(FIG.map(f=>new T.Vector4(f.J[18][0],f.J[18][2]+.045*f.H/1.75,f.H/1.75,0)))},uArm:{value:pad(FIG.map(f=>new T.Vector4(f.J[7][1],f.J[8][1],f.J[9][1],f.J[5][2])))}}
  const near=FIG.map(f=>{const e=f.near,g=new T.BufferGeometry(),s=new Uint8Array(e.nv*2);for(let i=0;i<e.nv;i++){s[i*2]=e.s[i]&15;s[i*2+1]=e.s[i]>>4}g.setIndex(new T.BufferAttribute(e.I,1));g.setAttribute('position',new T.BufferAttribute(e.P,3));g.setAttribute('normal',new T.BufferAttribute(e.N,3));g.setAttribute('aU',new T.BufferAttribute(e.U,2));g.setAttribute('aS',new T.BufferAttribute(s,2));g.setAttribute('aBo',new T.BufferAttribute(e.b,4));g.setAttribute('aWe',new T.BufferAttribute(e.w,4));return g})
  const num=n=>{const a=new Float32Array(n*3),I=new Uint16Array((n-2)*3);for(let i=0;i<n;i++)a[i*3]=i;for(let i=0;i<n-2;i++){I[i*3]=i+(i&1);I[i*3+1]=i+1-(i&1);I[i*3+2]=i+2}const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(a,3));g.setIndex(new T.BufferAttribute(I,1));return g}
  G={un,near,mid:num(most[0]),far:num(most[1]),spot:spots(),mN:bodyMat(1,0,un),mM:bodyMat(0,0,un),mF:bodyMat(0,2,un),mS:spotMat(un,false),mW:spotMat(un,true)}
  try{shade=(await import('./shade.js?2')).shadowMat;const mk=(lev,key)=>{const m=shade({key:'crowd'+key,vh:`#define LEV ${lev}\n`+VH(0).replace(/(flat )?varying [^;]*;/g,''),skin:'body_();p=gP;',lift:.02});Object.assign(m.uniforms,un);return m};G.sM=mk(0,'M');G.sF=mk(2,'F')}catch(e){shade=null}
  for(const f of FIG){f.near=f.mid=f.far=null}
  const bike=bikeGeo(),each='aA aB',b4=[Uint8Array,4];begin(G.mN,1,{each,aS:[Uint8Array,2],aBo:b4,aWe:b4});for(const m of[G.mM,G.mF,G.mS,G.mW,G.sM,G.sF,bike.m,bike.s])if(m)begin(m,1,{each})
  return G
}
// ---------- drawing many: lists that are filled anew in every frame
class List{
  constructor(g0,m,cap,o={}){const g=this.g=new T.InstancedBufferGeometry();g.index=g0.index;for(const k in g0.attributes)g.setAttribute(k,g0.attributes[k]);this.cap=cap;this.n=0;this.a=o.a||new T.InstancedBufferAttribute(new Float32Array(cap*4),4).setUsage(T.DynamicDrawUsage);this.b=o.b||new T.InstancedBufferAttribute(new Float32Array(cap*4),4).setUsage(T.DynamicDrawUsage);g.setAttribute('aA',this.a);g.setAttribute('aB',this.b)
    const q=this.m=new T.InstancedMesh(g,m,0);q.instanceMatrix=o.m||new T.InstancedBufferAttribute(new Float32Array(cap*16),16).setUsage(T.DynamicDrawUsage);q.count=0;q.visible=false;q.frustumCulled=false;q.castShadow=false;q.receiveShadow=o.rs??true;q.renderOrder=o.order||0;q.matrixAutoUpdate=false;scene.add(q);this.M=q.instanceMatrix.array;this.A=this.a.array;this.B=this.b.array;for(const a of this.all=[q.instanceMatrix,this.a,this.b])if(!a.fix){a.fix=true;a.updateRanges=[{start:0,count:0}];a.clearUpdateRanges=()=>{}}} // one range for ever: nothing new to throw away in every frame
  // the same person once more, for the shadow and the spots
  like(L,o,r){if(this.n>=this.cap)return;const p=this.n*16,q=this.n*4,M=this.M,A=this.A,B=this.B,m=L.M,a=L.A,b=L.B;for(let j=0;j<16;j++)M[p+j]=m[o+j];for(let j=0;j<4;j++){A[q+j]=a[r+j];B[q+j]=b[r+j]}this.n++}
  end(){const m=this.m,n=this.n;m.count=n;m.visible=n>0;if(!n)return;for(let j=0;j<3;j++){const a=this.all[j];a.updateRanges[0].count=n*a.itemSize;a.version++}}
}
const TS=4096,mx=new T.Matrix4(),fru=new T.Frustum(),RINGS=64,
  Q=new Float64Array(20), // the person that is being put down: 0-8 turn and size, 9-11 place, 12 phase, 13 distance squared, 14 turn of the bar
  slot=seed=>(Math.imul(seed|0,2654435761|0)>>>20)&(TS-1)
// how far the good bodies may reach so that all who are nearer get one. hist: how many stand in every ring of one step
function reach(hist,step,most,full,now){let n=0,r=0;while(r<RINGS&&(n+=hist[r])<=most)r++;const e=r>=RINGS?full:Math.min(full,Math.max(r*step,2));return e<now?e:e>now+1||e>=full?e:now}
class Layer{
  constructor(cap,o){const kinds=o.kinds||FIG.map((_,i)=>i);this.near=[];const nN=cap.near??24,nM=cap.mid??160,nF=cap.far??900;for(const k of kinds)this.near[k]=new List(G.near[k],G.mN,nN);this.capN=nN;this.mid=new List(G.mid,G.mM,nM);this.far=new List(G.far,G.mF,nF);const ns=Math.min(400,nN+nM+80);if(!o.nospot)this.spot=new List(G.spot,G.mS,ns,{rs:false,order:3});if(shade){this.s1=new List(G.mid,G.sM,Math.min(nN+nM,120),{order:2});this.s2=new List(G.far,G.sF,o.one?80:260,{order:2})}
    this.dN=o.near??(touch?9:14);this.dM=o.mid??(touch?34:50);this.eN=this.dN;this.eM=this.dM;this.cull=o.cull!==false;this.hN=new Uint16Array(RINGS);this.hM=new Uint16Array(RINGS)
    // what is remembered of everybody: who, body, things, sizes, last pose and when it changed, last level
    this.key=new Int32Array(TS).fill(-1);this.kd=new Uint8Array(TS);this.cr=new Uint8Array(TS);this.mk=new Int32Array(TS);this.sc=new Float32Array(TS*2);this.lc=new Uint8Array(TS);this.pc=new Uint8Array(TS);this.lv=new Uint8Array(TS);this.lr=new Float32Array(TS);this.pr=new Float32Array(TS);this.t0=new Float64Array(TS);this.ts=new Float64Array(TS);this.now=0}
  begin(x,y,z){this.x=x;this.y=y;this.z=z;this.nN=0;this.hN.fill(0);this.hM.fill(0);for(const n of this.near)if(n)n.n=0;this.mid.n=this.far.n=0;if(this.spot)this.spot.n=0;if(this.s1)this.s1.n=this.s2.n=0;this.now=performance.now();if(this.cull){cam.updateMatrixWorld();fru.setFromProjectionMatrix(mx.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))}}
  // is any part of this person or of the shadow on the screen?
  seen(x,y,z,r){const p=fru.planes;for(let i=0;i<4;i++){const q=p[i],n=q.normal;if(n.x*x+n.y*(y+.9)+n.z*z+q.constant<-r)return false}return true}
  put(seed,x,y,z,yaw,phase,clip){
    const dx=x-this.x,dy=y-this.y,dz=z-this.z,d2=dx*dx+dy*dy+dz*dz;if(this.cull&&!this.seen(x,y,z,d2<900?2.6:1.2))return
    const i=slot(seed);if(this.key[i]!==(seed|0)){pick(seed);this.key[i]=seed|0;this.kd[i]=P_.kind;this.mk[i]=P_.mask;this.cr[i]=P_.carry;this.sc[i*2]=P_.scale;this.sc[i*2+1]=P_.wide*P_.scale;this.ts[i]=0}
    // nobody drops a bag or a cup to do something else, and a phone stays in the hand
    const c=this.cr[i];if(c===3)clip=clip===0||clip===1?WALKCUP:clip>3&&clip<7?STANDCUP:clip;else if(c===2)clip=clip<2?2:clip>3&&clip<7?STANDBAG:clip;else if(c===1)clip=clip===0?1:clip===4||clip===6?5:clip
    const a=Math.cos(yaw),s=Math.sin(yaw),h=this.sc[i*2],w=this.sc[i*2+1];Q[0]=a*w;Q[1]=0;Q[2]=-s*w;Q[3]=0;Q[4]=h;Q[5]=0;Q[6]=s*h;Q[7]=0;Q[8]=a*h;Q[9]=x;Q[10]=y;Q[11]=z;Q[12]=phase;Q[13]=d2;Q[14]=Q[15]=0;this.place(seed,i,this.kd[i],this.mk[i],clip)}
  // the thing in the hand belongs to the pose
  held(clip){return clip===1||clip===5?1<<O.phone:clip===WALKCUP||clip===STANDCUP?1<<O.cup:clip===2||clip===STANDBAG?1<<O.tote:0}
  // c2, w2, p2: a second pose, how much of it, and its own phase (for the one you ride, who is never faded by the clock)
  place(seed,i,k,m,clip,c2=-1,w2=0,p2=Q[12]){
    const d2=Q[13],row=clip*ROWS+(Q[12]-Math.floor(Q[12]))*FR+.5,d=Math.sqrt(d2);let bl=0,old=row,hc=clip
    if(d2<this.dM*this.dM){const t=this.now;if(t-this.ts[i]<300){if(this.lc[i]!==clip){this.pr[i]=this.lr[i];this.pc[i]=this.lc[i];this.t0[i]=t}const e=(t-this.t0[i])/380;if(e<1){bl=1-e;bl=bl*bl*(3-2*bl);old=this.pr[i];if(e<.5)hc=this.pc[i]}}else this.t0[i]=-1e9;this.lc[i]=clip;this.lr[i]=row;this.ts[i]=t
      const r=d*RINGS/this.dN;if(r<RINGS)this.hN[r|0]++;else{const r=d*RINGS/this.dM;if(r<RINGS)this.hM[r|0]++}}
    if(c2>=0){old=c2*ROWS+(p2-Math.floor(p2))*FR+.5;bl=w2}m|=this.held(hc)
    // near, middle or far: a border is only crossed when one is well over it
    const was=this.lv[i],N=this.near[k];let lv=d<this.eN+(was===1?.5:0)?1:d<this.eM+(was===2?.5:0)?2:3;if(lv===1&&(this.nN>=this.capN||!N||N.n>=N.cap))lv=2;if(lv===2&&this.mid.n>=this.mid.cap)lv=3;this.lv[i]=lv;let L=this.far;if(lv===1){L=N;this.nN++}else if(lv===2)L=this.mid
    if(L.n>=L.cap)return
    const o=L.n*16,r=L.n*4,M=L.M,A=L.A,B=L.B;M[o]=Q[0];M[o+1]=Q[1];M[o+2]=Q[2];M[o+4]=Q[3];M[o+5]=Q[4];M[o+6]=Q[5];M[o+8]=Q[6];M[o+9]=Q[7];M[o+10]=Q[8];M[o+12]=Q[9];M[o+13]=Q[10];M[o+14]=Q[11];M[o+15]=1;A[r]=k;A[r+1]=m;A[r+2]=((Math.imul(seed|0,1597334677)>>>9)+1)/8388610;A[r+3]=bl;B[r]=row;B[r+1]=old;B[r+2]=Q[14];B[r+3]=Q[15];L.n++
    if(this.spot&&d2<4900)this.spot.like(L,o,r);if(this.s1){if(d2<1600&&this.s1.n<this.s1.cap)this.s1.like(L,o,r);else if(d2<14400)this.s2.like(L,o,r)}}
  end(){for(const n of this.near)if(n)n.end();this.mid.end();this.far.end();this.spot?.end();this.s1?.end();this.s2?.end()
    this.eN=reach(this.hN,this.dN/RINGS,this.capN*.92,this.dN,this.eN);const a=Math.max(0,this.mid.cap*.94-Math.max(0,this.sum(this.hN)-this.nN));this.eM=Math.max(this.eN,reach(this.hM,this.dM/RINGS,a,this.dM,this.eM))}
  sum(h){let n=0;for(let i=0;i<RINGS;i++)n+=h[i];return n}
}
export function layer(cap={},o={}){const l=new Layer(cap,o);return l}
// ---------- bicycles: 0 blue share bike, 1 black delivery e-bike with a food bag, 2 road bike
// parts: 0 frame, 1 turns with the bar, 2 front wheel, 3 rear wheel, 4 crank, 5 and 6 pedals. Stuff: 0 paint, 1 tyre, 2 bright metal, 3 black plastic, 4 front lamp, 5 rear lamp, 6 food bag, 7 grey metal
class Shape{
  constructor(){this.p=[];this.n=[];this.a=[];this.i=[];this.k=0;this.part=0;this.st=0}
  v(p,n){this.p.push(p[0],p[1],p[2]);this.n.push(n[0],n[1],n[2]);this.a.push(this.part,this.st,this.k);return this.p.length/3-1}
  of(part,st){this.part=part;this.st=st;return this}
  // a pipe along points; r: one number or one for every point; flat: how much narrower it is sideways
  tube(P,r,n=6,o={}){const m=P.length,R=i=>Array.isArray(r)?r[i]:r;let T0=null,U=null;const base=this.p.length/3,loop=o.loop;for(let i=0;i<m;i++){const a=P[loop?(i+m-1)%m:Math.max(i-1,0)],b=P[loop?(i+1)%m:Math.min(i+1,m-1)],t=nor(sub(b,a));if(!U){const h=o.up||(Math.abs(t[0])<.8?[1,0,0]:[0,1,0]);U=nor(sub(h,sc(t,dot(h,t))))}else U=nor(sub(U,sc(t,dot(U,t))));const V=crs(t,U),f=o.flat||1;for(let k=0;k<n;k++){const q=TAU*k/n,c=Math.cos(q),s=Math.sin(q);this.v(add(P[i],add(sc(U,c*R(i)*f),sc(V,s*R(i)))),nor(add(sc(U,c/f),sc(V,s))))}}
    for(let i=0;i<(loop?m:m-1);i++)for(let k=0;k<n;k++){const a=base+i*n+k,b=base+i*n+(k+1)%n,c=base+((i+1)%m)*n+k,d=base+((i+1)%m)*n+(k+1)%n;this.i.push(a,b,c,b,d,c)}
    if(o.cap)for(const e of[0,m-1]){const t=nor(sub(P[e?m-1:1],P[e?m-2:0])),N=sc(t,e?1:-1),s=this.p.length/3;for(let k=0;k<n;k++){const j=(base+e*n+k)*3;this.v([this.p[j],this.p[j+1],this.p[j+2]],N)}for(let k=1;k<n-1;k++)e?this.i.push(s,s+k,s+k+1):this.i.push(s,s+k+1,s+k)}return this}
  // an open sheet: rows of points
  sheet(rows){const m=rows.length,n=rows[0].length,s=this.p.length/3;for(let i=0;i<m;i++)for(let j=0;j<n;j++){const a=sub(rows[Math.min(i+1,m-1)][j],rows[Math.max(i-1,0)][j]),b=sub(rows[i][Math.min(j+1,n-1)],rows[i][Math.max(j-1,0)]);this.v(rows[i][j],nor(crs(b,a)))}for(let i=0;i<m-1;i++)for(let j=0;j<n-1;j++){const a=s+i*n+j;this.i.push(a,a+1,a+n,a+1,a+n+1,a+n)}return this}
  // a box with soft edges
  box(c,z,e=.0){const h=sc(z,.5),q=e?[[1,1-e],[1-e,1]]:null;for(let a=0;a<3;a++)for(const g of[1,-1]){const b=(a+1)%3,d=(a+2)%3,s=this.p.length/3;const pts=[[-1,-1],[1,-1],[1,1],[-1,1]];for(const[x,y]of pts){const p=[0,0,0],n=[0,0,0];p[a]=g*h[a];p[b]=x*h[b]*(1-e);p[d]=y*h[d]*(1-e);n[a]=1*g;n[b]=x*(e?.35:0);n[d]=y*(e?.35:0);this.v(add(c,p),nor(n))}g>0?this.i.push(s,s+1,s+2,s,s+2,s+3):this.i.push(s,s+2,s+1,s,s+3,s+2);
      if(e&&g>0)for(const x of[1,-1])for(const w of[1,-1]){} }
    if(e){ // the slanted strips between the faces
      for(let a=0;a<3;a++){const b=(a+1)%3,d=(a+2)%3;for(const x of[1,-1])for(const y of[1,-1]){const s=this.p.length/3;for(const w of[-1,1])for(const f of[0,1]){const p=[0,0,0],n=[0,0,0];p[a]=w*h[a]*(1-e);p[b]=x*h[b]*(f?1:1-e);p[d]=y*h[d]*(f?1-e:1);n[b]=x*(f?1:.35);n[d]=y*(f?.35:1);this.v(add(c,p),nor(n))}x*y>0?this.i.push(s,s+2,s+1,s+1,s+2,s+3):this.i.push(s,s+1,s+2,s+1,s+3,s+2)}}
      for(const x of[1,-1])for(const y of[1,-1])for(const z_ of[1,-1]){const s=this.p.length/3,N=nor([x,y,z_]);this.v(add(c,[x*h[0],y*h[1]*(1-e),z_*h[2]*(1-e)]),N);this.v(add(c,[x*h[0]*(1-e),y*h[1],z_*h[2]*(1-e)]),N);this.v(add(c,[x*h[0]*(1-e),y*h[1]*(1-e),z_*h[2]]),N);x*y*z_>0?this.i.push(s,s+1,s+2):this.i.push(s,s+2,s+1)}}return this}
  ring(c,r,m,f0=0){const o=[];for(let i=0;i<m;i++){const q=TAU*i/m+f0;o.push([c[0],c[1]+Math.cos(q)*r,c[2]+Math.sin(q)*r])}return o}
  lathe(c,x0,x1,r,n=10){return this.tube([[c[0]+x0,c[1],c[2]],[c[0]+x1,c[1],c[2]]],r,n,{cap:1})}
  geo(){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3));g.setAttribute('aP',new T.Float32BufferAttribute(this.a,3));g.setIndex(this.i);return g}
}
const lerp3=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t],mir=P=>P.map(p=>[-p[0],p[1],p[2]]),axis=t=>add(PIV,sc(AXIS,t)) // t metres up the steering axis
function bend(P,n){const o=[];for(let i=0;i<P.length-1;i++){const a=P[Math.max(i-1,0)],b=P[i],c=P[i+1],d=P[Math.min(i+2,P.length-1)];for(let k=0;k<n;k++){const t=k/n,t2=t*t,t3=t2*t;o.push([0,1,2].map(j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t2+(3*b[j]-a[j]-3*c[j]+d[j])*t3)))}}o.push(P[P.length-1]);return o}
function bikeShape(S,k,far){
  S.k=k;const BA=BIKE.back,FR_=BIKE.front,BB=BIKE.bb,n=far?3:7,nb=far?2:5,tw=[.021,.025,.0125][k],r=BIKE.r,rm=[.026,.029,.018][k],mm=far?24:30,road=k===2
  for(const[part,c]of[[2,FR_],[3,BA]]){S.of(part,1).tube(S.ring(c,r-tw,mm),tw,far?3:7,{loop:1,flat:1});S.of(part,road||k===1?3:7).tube(S.ring(c,r-2*tw-rm*.35,far?16:mm),rm*.42,far?3:4,{loop:1,flat:k===2?.55:1.1})
    if(far){S.of(part,7).lathe(c,-.04,.04,part===3&&k===1?.062:k===0&&part===2?.045:.021,6);S.of(part,8);const h=S.p.length/3,ri=r-2*tw-rm*.5;S.v(c,[1,0,0]);for(let i=0;i<12;i++)S.v([0,c[1]+Math.cos(TAU*i/12)*ri*1.03,c[2]+Math.sin(TAU*i/12)*ri*1.03],[1,0,0]);for(let i=0;i<12;i++)S.i.push(h,h+1+i,h+1+(i+1)%12)}
    if(!far){S.of(part,7).lathe(c,-.045,.045,part===3&&k===1?.062:k===0&&part===2?.045:.021,12);S.of(part,2);const ns=road?20:28,ri=r-2*tw-rm*.5;for(let i=0;i<ns;i++){const q=TAU*i/ns,sd=i%2?1:-1,tq=q+(i%4<2?.42:-.42)*(road?.5:1),h=part===3&&k===1?.06:.02,a=[sd*.032,c[1]+Math.cos(tq)*h,c[2]+Math.sin(tq)*h],b=[0,c[1]+Math.cos(q)*ri,c[2]+Math.sin(q)*ri];S.tube([a,b],.0013,3)}}
  }
  const top=axis(.60),low=axis(.42),stem=axis(road?.655:.70)
  // fork
  S.of(1,k===0?0:k===1?3:0);for(const s of[1,-1]){const x=s*(tw+.028);S.tube(far?[axis(.40),[x,FR_[1],FR_[2]]]:bend([[s*.018,...axis(.41).slice(1)],[x,...axis(.36).slice(1)],[x,...axis(.17).slice(1)],[x,FR_[1],FR_[2]]],3),road?[...Array(far?2:10)].map((_,i)=>.012-.0006*i):.014,far?3:6)}
  S.of(1,7).tube([axis(.40),stem],.0165,far?3:8,{cap:1})
  if(k===0){ // one thick beam that dips low, so that everybody can step through
    S.of(0,0).tube(bend([add(low,[0,.03,.01]),lerp3(low,BB,.42),add(BB,[0,.065,.055]),add(BB,[0,.035,-.03])],nb),.036,far?4:10,{flat:.82,cap:1}).tube([add(BB,[0,.0,.01]),[0,.60,-.205]],.027,n,{cap:1}).tube([axis(.40),axis(.58)],.026,n,{cap:1})
    S.of(0,7).tube([[0,.58,-.20],[0,.885,-.295]],.0145,far?3:8)
    for(const s of[1,-1]){S.of(0,0).tube(bend([[s*.03,BB[1]+.01,BB[2]-.03],[s*.058,.315,-.26],[s*.062,BA[1],BA[2]]],far?1:3),.013,far?3:6).tube([[s*.03,.60,-.215],[s*.062,BA[1],BA[2]]],.0105,far?3:6)}
    // mudguards
    const guard=(part,c,q0,q1,R,w)=>{S.of(part,0);const rows=[],m=far?6:16;for(let i=0;i<=m;i++){const q=(q0+(q1-q0)*i/m)*D2R;rows.push([-1,-.55,0,.55,1].filter((_,j)=>!far||j%2===0).map(u=>{const rr=R-.020*Math.abs(u)**2.2;return[u*w,c[1]+Math.cos(q)*rr,c[2]+Math.sin(q)*rr]}))}S.sheet(rows)};guard(3,BA,0,0,0,0);S.i.length-=0
    guard(0,BA,-118,48,r+.026,.036);guard(1,FR_,-62,60,r+.026,.036)
    // chain case, basket
    S.of(0,3).tube([[-.052,BB[1],BB[2]+.02],[-.052,BA[1]-.0,BA[2]+.03]],[.062,.040],far?4:10,{flat:.20,cap:1})
    S.of(1,3);const b0=[0,.80,.475];S.sheet([[-.155,.155],[-.165,.165]].map(([a,b],i)=>[[a,b0[1]+i*.02,b0[2]-.05+i*.0],[b,b0[1]+i*.02,b0[2]-.05]]));const wl=(P)=>S.sheet(P);for(const s of[1,-1])wl([[[s*.15,.80,.40],[s*.15,.80,.60]],[[s*.17,.95,.385],[s*.17,.97,.625]]]);wl([[[-.15,.80,.60],[.15,.80,.60]],[[-.17,.97,.625],[.17,.97,.625]]]);wl([[[-.15,.80,.40],[.15,.80,.40]],[[-.17,.95,.385],[.17,.95,.385]]]);wl([[[-.15,.802,.40],[.15,.802,.40]],[[-.15,.802,.60],[.15,.802,.60]]])
    if(!far)S.of(1,7).tube(bend([[-.17,.95,.385],[-.17,.97,.625],[.17,.97,.625],[.17,.95,.385]],1),.006,5,{loop:1})
    for(const s of[1,-1])S.of(1,3).tube(bend([[s*.016,...axis(.565).slice(1)],[s*.05,.805,.40],[s*.06,.795,.57]],far?1:2),.008,far?3:5).tube([[s*.012,...axis(.43).slice(1)],[s*.05,.795,.50]],.007,far?3:5)
    S.of(1,4).box([0,.835,.622],[.075,.040,.02],.2)
  }else if(k===1){ // straight thick frame with the battery on the lower tube
    const st=[0,.70,-.235];S.of(0,0).tube([low,add(BB,[0,.02,.01])],.027,n).tube([top,st],.021,n).tube([BB,[0,.74,-.248]],.018,n).tube([axis(.395),axis(.625)],.024,n,{cap:1})
    S.of(0,3).tube([add(lerp3(low,BB,.16),[0,.045,.022]),add(lerp3(low,BB,.80),[0,.045,.022])],[.040,.044],far?4:8,{flat:.85,cap:1});S.of(0,7).tube([[0,.72,-.242],[0,.885,-.298]],.0145,far?3:7)
    for(const s of[1,-1]){S.of(0,0).tube([[s*.030,BB[1],BB[2]-.03],[s*.062,BA[1],BA[2]]],.012,far?3:6).tube([[s*.016,.70,-.24],[s*.060,BA[1],BA[2]]],.0095,far?3:6);S.of(0,3).tube([[s*.075,BA[1]+.02,BA[2]],[s*.075,.735,BA[2]-.04]],.007,far?3:4).tube([[s*.075,.735,-.34],[s*.075,.735,-.80]],.008,far?3:4)}
    S.of(0,3).box([0,.742,-.57],[.17,.012,.46]);if(!far){const g=[];for(let i=0;i<=10;i++){const q=(-105+140*i/10)*D2R;g.push([-1,0,1].map(u=>[u*.034,BA[1]+Math.cos(q)*(r+.018-.012*u*u),BA[2]+Math.sin(q)*(r+.018-.012*u*u)]))}S.sheet(g);const h=[];for(let i=0;i<=8;i++){const q=(-50+95*i/8)*D2R;h.push([-1,0,1].map(u=>[u*.034,FR_[1]+Math.cos(q)*(r+.018-.012*u*u),FR_[2]+Math.sin(q)*(r+.018-.012*u*u)]))}S.of(1,3).sheet(h);S.of(0,3).lathe([-.055,BB[1],BB[2]],-.004,.004,.088,18)}
    S.of(0,6).box([0,.975,-.615],[.43,.43,.42],far?0:.07);S.of(1,4).lathe([0,0,0],0,0,0,3);S.of(1,4).tube([add(axis(.60),[0,0,.045]),add(axis(.60),[0,0,.085])],[.026,.030],far?4:10,{cap:1})
    if(!far)S.of(1,3).box([.05,1.10,.275],[.074,.150,.010],.1)
  }else{ // thin tubes, bar that bends down
    S.of(0,0).tube([axis(.445),add(BB,[0,.015,.01])],.0185,n).tube([axis(.555),[0,.755,-.232]],.0145,n).tube([BB,[0,.80,-.247]],.0145,n).tube([axis(.42),axis(.58)],.0205,n,{cap:1});S.of(0,3).tube([[0,.78,-.242],[0,.895,-.278]],.0135,far?3:7)
    for(const s of[1,-1])S.of(0,0).tube([[s*.026,BB[1],BB[2]-.03],[s*.056,BA[1],BA[2]]],.0085,far?3:6).tube([[s*.012,.73,-.228],[s*.054,BA[1],BA[2]]],.0070,far?3:6)
    if(!far){S.of(0,3).tube([add(lerp3(axis(.445),BB,.46),[0,.045,.02]),add(lerp3(axis(.445),BB,.72),[0,.045,.02])],[.034,.036],9,{cap:1});S.of(0,7).tube([[-.045,BB[1]+.092,BB[2]],[-.045,BA[1]+.04,BA[2]]],.003,3).tube([[-.045,BB[1]-.092,BB[2]],[-.045,BA[1]-.04,BA[2]]],.003,3)}
    S.of(1,4).box([.05,1.035,.345],[.03,.028,.045],.15)
  }
  // bar and grips
  if(!road){const g=BIKE.up.bar,c=add(stem,[0,.035,.035]),P=[[0,c[1],c[2]],[.075,c[1]+.012,c[2]+.004],[.17,g[1]-.022,g[2]+.040],[.245,g[1]-.020,g[2]+.012],[.325,g[1]-.020,g[2]-.022]];S.of(1,7);const Q=bend(P,far?1:3);S.tube([...mir(Q).reverse(),...Q.slice(1)],.0112,far?3:7);for(const s of[1,-1]){S.of(1,3).tube([[s*.225,g[1]-.020,g[2]+.020],[s*.335,g[1]-.020,g[2]-.026]],.0165,far?3:8,{cap:1});if(!far){S.tube(bend([[s*.20,g[1]-.024,g[2]+.03],[s*.235,g[1]-.030,g[2]+.062],[s*.315,g[1]-.034,g[2]+.040]],3),.0055,4)}}S.of(1,7).tube([stem,add(stem,[0,.036,.036])],.018,far?3:7,{cap:1})}
  else{const c=[0,.995,.335],P=[[0,c[1],c[2]],[.13,c[1],c[2]],[.200,c[1]+.002,c[2]+.03],[.208,c[1]-.005,c[2]+.090],[.212,c[1]-.060,c[2]+.115],[.216,c[1]-.115,c[2]+.075],[.218,c[1]-.125,c[2]-.01]];S.of(1,3);const Q=bend(P,far?1:3);S.tube([...mir(Q).reverse(),...Q.slice(1)],.0145,far?3:7,{cap:1});S.tube([stem,c],.0155,far?3:7,{cap:1});if(!far)for(const s of[1,-1])S.tube([[s*.207,c[1]-.004,c[2]+.07],[s*.209,c[1]+.030,c[2]+.135],[s*.209,c[1]+.052,c[2]+.142]],[.0165,.017,.010],6,{cap:1}).tube([[s*.209,c[1]+.02,c[2]+.142],[s*.212,c[1]-.05,c[2]+.150],[s*.214,c[1]-.085,c[2]+.135]],.0055,4)}
  // saddle
  const sy=road?.925:.905,sz=road?-.275:-.29,w=[.105,.095,.070][k],L=[[-.135,.55,-.004],[-.12,.92,.008],[-.06,1,.010],[0,.62,.004],[.06,.32,.001],[.115,.26,0],[.14,.12,-.012]];S.of(0,3).sheet(L.map(([z,q,y])=>[-1,-.6,0,.6,1].map(u=>[u*w*q,sy+y-.030*Math.abs(u)**3,sz+z]))).sheet(L.map(([z,q])=>[1,0,-1].map(u=>[u*w*q,sy-.030-.012*(1-u*u),sz+z])))
  // cranks and pedals
  for(const s of[1,-1]){S.of(4,road?3:7).tube([[s*.062,BB[1],BB[2]],[s*.075,BB[1]+s*BIKE.crank,BB[2]]],[.016,.011],far?3:6,{cap:1});S.of(s>0?5:6,3).box([s*.118,BB[1]+s*BIKE.crank,BB[2]],[.088,.020,.080])}S.of(4,7).tube([[-.065,BB[1],BB[2]],[.065,BB[1],BB[2]]],.020,far?3:8,{cap:1});if(road&&!far)S.of(4,7).tube(S.ring([-.045,BB[1],BB[2]],.088,20),.004,4,{loop:1}).lathe([-.045,BB[1],BB[2]],-.001,.001,.075,14)
  // rear lamp
  if(k===0)S.of(0,5).box([0,.612,-.760],[.060,.050,.034],.2);else if(k===1)S.of(0,5).box([0,.745,-.812],[.07,.035,.018],.2);else S.of(0,5).tube([[0,.845,-.285],[0,.845,-.302]],.017,far?4:8,{cap:1})
}
const BKV=`attribute vec4 aA,aB;attribute vec3 aP;varying vec3 vR,vC;flat varying vec3 vS;vec3 gP,gN;const vec3 PV=vec3(${PIV.map(v=>v.toFixed(4))}),AX=vec3(${AXIS.map(v=>v.toFixed(4))}),FW=vec3(${BIKE.front.map(v=>v.toFixed(4))}),BW=vec3(${BIKE.back.map(v=>v.toFixed(4))}),BB=vec3(${BIKE.bb.map(v=>v.toFixed(4))});
void rx(vec3 c,float a){float s=sin(a),k=cos(a);gP-=c;gP=vec3(gP.x,gP.y*k-gP.z*s,gP.y*s+gP.z*k)+c;gN=vec3(gN.x,gN.y*k-gN.z*s,gN.y*s+gN.z*k);}
vec3 rod(vec3 v,vec3 u,float a){float c=cos(a),s=sin(a);return v*c+cross(u,v)*s+u*dot(u,v)*(1.-c);}
void bike_(){gP=position;gN=normal;if(abs(aP.z-aA.x)>.5){gP=vec3(0.,.02,0.);return;}float p=aP.x;
 if(p>1.5&&p<2.5)rx(FW,aA.y);else if(p>2.5&&p<3.5)rx(BW,aA.y);else if(p>3.5&&p<4.5)rx(BB,aA.z);else if(p>4.5){float s=p<5.5?1.:-1.;gP+=vec3(0.,${BIKE.crank.toFixed(3)}*s*(cos(aA.z)-1.),${BIKE.crank.toFixed(3)}*s*sin(aA.z));}
 if(p>.5&&p<2.5){gP=PV+rod(gP-PV,AX,aA.w);gN=rod(gN,AX,aA.w);}}
`,BKF=`varying vec3 vR,vC;flat varying vec3 vS;vec3 gWr;vec2 gSp;float gDir,gRim,gKill=0.;
`
function bikeMat(){const m=mat({key:'bike',side:T.DoubleSide,vh:BKV,vb:'vR=position;vC=aB.xyz;vS=vec3(aP.y,aA.x,aB.w);',fh:BKF,fb:`float s=floor(vS.x+.5);vec3 c=vC,q=vR;vec2 pw=fwidth(q.xy)+fwidth(q.z);gWr=vec3(.05);gSp=vec2(40.,.25);gRim=.05;gDir=1.;float low=smoothstep(.0,.5,q.y),env=0.;ao=open(vW)*mix(.55,1.,low);
if(s<.5){env=.5;}
else if(s<1.5){c=vec3(.018);gSp=vec2(8.,.04);}
else if(s<2.5){c=vec3(.50,.51,.53);env=.6;}
else if(s<3.5){c=vec3(.016,.016,.018);gSp=vec2(20.,.12);env=.06;}
else if(s<4.5){c=vec3(.75,.76,.78);glow=vec3(1.,.97,.90)*mix(.0,5.,uNight);env=.3;}
else if(s<5.5){c=vec3(.42,.012,.012);glow=vec3(1.,.012,.006)*mix(.03,1.5,uNight);env=.15;}
else if(s<6.5){float r=h1(vec2(vS.z*97.,3.));c=r<.36?vec3(.020,.021,.024):r<.56?vec3(.30,.016,.016):r<.76?vec3(.012,.17,.15):r<.9?vec3(.42,.13,.012):vec3(.05,.055,.07);float t=q.y-.975;float z=bar(abs(t-.165),-.003,.003,pw.x)+bar(abs(abs(q.x)-.195),-.0025,.0025,pw.x);c*=1.-.55*clamp(z,0.,1.);float b=bar(t,-.045,-.015,pw.y);c=mix(c,vec3(.55,.56,.57),b*.85);glow+=vec3(.55)*b*uNight*.10;c*=.88+.24*vn(q.xy*9.+q.z*7.);gWr=vec3(.18);gSp=vec2(14.,.07);env=.04;ao*=mix(.6,1.,smoothstep(.74,.86,q.y));}
else if(s<7.5){c=vec3(.23,.235,.25);env=.35;}
else{vec2 v=q.zy-(q.z>0.?vec2(.55,.335):vec2(-.5,.335));float r=length(v),n=vS.y>1.5?20.:28.,w=.0026/max(r*6.2832/n,.004);if(h1(floor(gl_FragCoord.xy))>max(w,.06)+.04)gKill=1.;c=vec3(.20,.205,.215);gSp=vec2(8.,.0);gRim=0.;} // the spokes from afar: a thin veil
vec3 vd=normalize(cameraPosition-vW),nn=normalize(vNw);nn*=dot(nn,vd)<0.?-1.:1.;vec3 rf=reflect(-vd,nn);float fr=.05+.95*pow(1.-clamp(dot(nn,vd),0.,1.),5.);vec3 sk=skyBase(vec3(rf.x,abs(rf.y),rf.z))*mix(.35,1.,smoothstep(-.1,.25,rf.y));glow+=sk*env*(fr*.8+(s>1.5&&s<2.5||s>6.5?.30:.04))*open(vW);c*=1.-.30*(1.-smoothstep(.15,.6,q.y))*vn(q.zy*8.);diffuseColor.rgb=c;`})
  return swap(m,s=>{s.vertexShader=s.vertexShader.replace('#include <beginnormal_vertex>','bike_();vec3 objectNormal=gN;').replace('#include <begin_vertex>','vec3 transformed=gP;')},s=>{s.fragmentShader=s.fragmentShader.replace('#include <lights_lambert_pars_fragment>',LITS).replace('#include <dithering_fragment>','if(gKill>.5)discard;')})
}
let BG=null
function bikeGeo(){if(BG)return BG;const near=[0,1,2].map(k=>{const s=new Shape();bikeShape(s,k,false);return s.geo()}),f=new Shape();for(let k=0;k<3;k++)bikeShape(f,k,true);BG={near,far:f.geo(),m:bikeMat()};if(shade)BG.s=shade({key:'bike',vh:BKV.replace(/(flat )?varying [^;]*;/g,''),skin:'bike_();p=gP;',lift:.02});return BG}
const RP=['e7e5df','15161a','8f1d20','1d4f8f','3b3e44','c9581e','2f6f5e','b9bcc0'].map(lin),GEAR=[4.4,5.6,6.1],RID=[[5,0,3,5],[4,0,3,4],[5,0,5,3]]
class Bikes{
  constructor(cap,o){const g=bikeGeo(),nN=cap.near??16,nF=cap.far??200;this.near=g.near.map(q=>new List(q,g.m,nN));this.capN=nN;this.far=new List(g.far,g.m,nF);this.spot=new List(G.spot,G.mW,Math.min(120,nN+nF),{rs:false,order:3});if(g.s)this.sh=new List(g.far,g.s,Math.min(80,nN+nF),{order:2});this.dN=o.near??(touch?10:18);this.cull=o.cull!==false
    this.key=new Int32Array(TS).fill(-1);this.ld=new Float32Array(TS);this.lt=new Float64Array(TS);this.ln=new Float32Array(TS);this.lu=new Float64Array(TS)
    this.men=new Layer({near:o.riders??(touch?6:10),mid:Math.min(60,nF),far:nF},{kinds:[0,3,4,5],nospot:true,one:true,near:o.riderNear??(touch?7:12),mid:o.riderMid??(touch?34:55),cull:false})}
  begin(x,y,z){this.x=x;this.y=y;this.z=z;for(const n of this.near)n.n=0;this.far.n=this.spot.n=0;if(this.sh)this.sh.n=0;this.men.begin(x,y,z);if(this.cull){cam.updateMatrixWorld();fru.setFromProjectionMatrix(mx.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))}}
  // dist: metres ridden, lean: to the left, steer: to the left; turns: of the pedals (else they follow the wheels), tilt: front wheel up
  // me: the one you ride yourself (ride.js): it says how the body stands
  put(seed,x,y,z,yaw,dist,lean=0,steer=0,turns,tilt=0,me){
    const dx=x-this.x,dy=y-this.y,dz=z-this.z,d2=dx*dx+dy*dy+dz*dz;if(this.cull&&!this.men.seen(x,y,z,d2<900?2.8:1.6))return
    const kr=h2(seed,41),k=kr<.45?0:kr<.80?1:2,i=slot(seed),t=this.men.now
    // who has not moved for a moment puts a foot down and lets the bicycle lean on that leg
    if(this.key[i]!==(seed|0)){this.key[i]=seed|0;this.ld[i]=dist;this.lt[i]=t;this.ln[i]=0;this.lu[i]=t}else if(Math.abs(dist-this.ld[i])>.004){this.ld[i]=dist;this.lt[i]=t}
    const down=!me&&t-this.lt[i]>400,dt=Math.min(100,t-this.lu[i])/380;this.lu[i]=t;const e=this.ln[i]=Math.max(0,Math.min(1,this.ln[i]+(down?dt:-dt)));const e_=me?me.foot:e;lean+=(LEAN-lean)*e_*e_*(3-2*e_)
    const c=Math.cos(yaw),s=Math.sin(yaw),cl=Math.cos(lean),sl=Math.sin(lean),ph=turns??dist/GEAR[k]+h2(seed,42);steer=Math.max(-.6,Math.min(.6,steer))
    // T Ry Rz(-lean)
    const lay=(cl,sl)=>{Q[0]=c*cl;Q[1]=-sl;Q[2]=-s*cl;Q[3]=c*sl;Q[4]=cl;Q[5]=-s*sl;Q[6]=s;Q[7]=0;Q[8]=c;if(tilt){const a=Math.cos(tilt),b=Math.sin(tilt);for(let i=0;i<3;i++){const u=Q[3+i],w=Q[6+i];Q[3+i]=u*a-w*b;Q[6+i]=w*a+u*b}}},sit=this.arms?0:me?.up,sw=me&&me.foot<=0?sit*SWAY*sn(ph):0
    if(sw)lay(Math.cos(lean-sw),Math.sin(lean-sw));else lay(cl,sl);Q[9]=x;Q[10]=y;Q[11]=z;Q[12]=ph;Q[13]=d2;Q[14]=steer;Q[15]=me?me.head||0:0
    let L=this.far;if(d2<this.dN*this.dN&&this.near[k].n<this.capN)L=this.near[k]
    if(L.n<L.cap){const o=L.n*16,r=L.n*4,M=L.M,A=L.A,B=L.B,col=k===2?RP[Math.floor(h2(seed,43)*8)]:k===0?SHARE:EB;M[o]=Q[0];M[o+1]=Q[1];M[o+2]=Q[2];M[o+4]=Q[3];M[o+5]=Q[4];M[o+6]=Q[5];M[o+8]=Q[6];M[o+9]=Q[7];M[o+10]=Q[8];M[o+12]=x;M[o+13]=y;M[o+14]=z;M[o+15]=1;A[r]=k;A[r+1]=(dist/BIKE.r)%TAU;A[r+2]=(ph%1)*TAU;A[r+3]=steer;B[r]=col[0];B[r+1]=col[1];B[r+2]=col[2];B[r+3]=h2(seed,44);L.n++;if(this.sh&&d2<8100)this.sh.like(L,o,r);if(d2<4900)this.spot.like(L,o,r)}
    if(sw)lay(cl,sl);const who=RID[k][Math.floor(h2(seed,45)*4)],hel=h2(seed,46)<(k===2?.92:k===1?.55:.45);let m=1;if(hel)m|=1<<O.helmet|(who===5?1<<O.hairA:1<<O.hairB);else if(who!==5&&h2(seed,47)<.4)m|=1<<O.hairB|1<<O.hat;else m|=1<<O.hairA;if(h2(seed,48)<.25)m|=1<<O.glasses;if(k!==1&&h2(seed,49)<.3)m|=1<<O.back
    if(this.arms)m|=1<<16;if(!me){this.men.place(seed*7+3,i,who,m,down?(k===2?WAITR:WAIT):k===2?RACE:CYCLE);return}
    const q=me.foot;if(q>=1)this.men.place(seed*7+3,i,who,m,WAIT,PADDLE,me.pad,-dist*1.5);else if(q>0)this.men.place(seed*7+3,i,who,m,CYCLE,WAIT,q*q*(3-2*q));else if(me.slow>sit)this.men.place(seed*7+3,i,who,m,CYCLE,SLOW,me.slow);else this.men.place(seed*7+3,i,who,m,CYCLE,TREAD,sit)}
  end(){for(const n of this.near)n.end();this.far.end();this.spot.end();this.sh?.end();this.men.end()}
}
// a share bike that stands in its dock (street.js)
export function stillBike(){const f=new Shape();bikeShape(f,0,true);return{g:f.geo(),m:bikeGeo().m,c:SHARE}}
const SHARE=lin('1f5fc4'),EB=lin('1b1c20')
export function bikes(cap={},o={}){return new Bikes(cap,o)}
