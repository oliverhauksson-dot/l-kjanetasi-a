// The ground, in flat layers: water, asphalt, lanes, crossings, kerbs, pavements, parks (the numbers say which lies on top).
// The top layer is drawn first and marks its dots, so every dot is worked out once and nothing flickers from high up.
import {T,U,mat,I4,B4,scene,nap,hash,touch,P2} from './core.js?2'
const TILE=1024,OVER={depthFunc:T.AlwaysDepth,depthWrite:true,stencilWrite:true,stencilRef:1,stencilFunc:T.NotEqualStencilFunc,stencilZPass:T.ReplaceStencilOp}
export const REACH=[] // tiles that are switched off when they are far away
class Mesh{ // collects corners per tile, so that only the tiles in view are drawn
  constructor(n,m,order,o={}){this.t=new Map();this.n=n;this.m=m;this.order=-42-order;this.o=o}
  at(x,y){const k=(Math.floor(x/TILE)+50)*1000+Math.floor(y/TILE)+50;let t=this.t.get(k);if(!t)this.t.set(k,t={p:[],a:[],i:[],nn:[],n:0});return t}
  done(){for(const t of this.t.values()){if(!t.i.length)continue;const g=new T.BufferGeometry(),q=new Int8Array(t.n*4);if(t.nn.length)q.set(t.nn);else for(let i=0;i<t.n;i++)q[i*4+1]=127
      g.setAttribute('position',new T.Float32BufferAttribute(t.p,3));g.setAttribute('normal',new T.BufferAttribute(q,4,true));if(this.n)g.setAttribute('aG',new T.Float32BufferAttribute(t.a,this.n));if(this.o.ex)g.setAttribute('aH',new T.Float32BufferAttribute(t.h,4))
      g.setIndex(new T.BufferAttribute(t.n>65535?new Uint32Array(t.i):new Uint16Array(t.i),1));g.computeBoundingSphere();const m=new T.Mesh(g,this.m);m.receiveShadow=true;m.renderOrder=this.order;m.matrixAutoUpdate=false;if(this.o.far)REACH.push([m,this.o.far]);scene.add(m)}this.t=null}
}
export function groundReach(x,z,h){for(const[m,f]of REACH){const s=m.geometry.boundingSphere;m.visible=Math.hypot(s.center.x-x,s.center.z-z)-s.radius<f+h*2}}
export const WATER=`vec3 V=normalize(cameraPosition-vW);float L=length(cameraPosition-vW),k=1./(1.+L*.004);vec2 p=vW.xz;vec2 g=vec2(vn(p*.35+uT*.5)-vn(p*.35+vec2(1.3,0.)+uT*.5),vn(p*.35+uT*.5+9.)-vn(p*.35+vec2(0.,1.3)+uT*.5+9.))*.10+vec2(vn(p*.06-uT*.12)-.5,vn(p*.06+uT*.1+5.)-.5)*.06;vec3 N=normalize(vec3(g.x*k,1.,g.y*k)),r=reflect(-V,N);r.y=abs(r.y);float f=.03+.97*pow(1.-clamp(dot(V,N),0.,1.),5.);diffuseColor.rgb=mix(vec3(.018,.040,.045),vec3(.03,.055,.05),vn(p*.01));glow=skyFull(r)*f*.85+uSunC*pow(max(dot(r,uSun),0.),220.)*2.2*(1.-uNight*.7);`
// New York asphalt: grey, worn, patched with squares where pipes were dug up, cracked and sealed
const ASPHALT=`
vec2 grid(vec2 p){return mat2(.8746,.4848,-.4848,.8746)*vec2(p.x,-p.y);}
vec3 asphaltQ(vec2 p,vec2 q,float age,float px){float old=clamp(age/6.,0.,1.); // age in years: 0 new, black and whole .. 6 and more: grey, patched, cracked
  float n=fb(p*.11),m=vn(p*1.9)*(1.-smoothstep(.2,1.2,px)),g=vn(p*31.)*(1.-smoothstep(.012,.06,px));vec3 c=vec3(.128,.127,.126)*(.80+.30*n+.12*m+.22*g)*mix(.60,1.08,pow(old,.6));
  vec2 b=q/vec2(5.7,8.3),i=floor(b),f=fract(b);float r=h1(i),r2=h1(i+31.);
  if(r>mix(1.01,.80,old)){vec2 s=vec2(.25+.5*r2,.16+.6*h1(i+7.)),o=vec2(h1(i+3.),h1(i+5.))*(1.-s);vec2 e=(f-o)*vec2(5.7,8.3),z=s*vec2(5.7,8.3);float in_=bar(e.x,0.,z.x,px)*bar(e.y,0.,z.y,px),ed=in_-bar(e.x,.05,z.x-.05,px)*bar(e.y,.05,z.y-.05,px);c*=mix(1.,r2>.5?.78:1.15,in_);c*=1.-.45*max(ed,0.)*(1.-smoothstep(.05,.4,px));}
  if(px<.25){float k=(1.-smoothstep(.05,.25,px))*smoothstep(.15,.7,old);float w=(vn(q*.5)-.5)*.62+(vn(q*3.1)-.5)*.16+(vn(q*9.)-.5)*.05,cy=q.y/9.7+w*.1,cx=q.x/5.3+w*.16;float e1=abs(fract(cy)-.5)*9.7,e2=abs(fract(cx)-.5)*5.3,s1=step(.66,h1(vec2(floor(cy),floor(q.x/7.+w*.2)))),s2=step(.80,h1(vec2(floor(cx)+40.,floor(q.y/13.+w*.2))));float wd=.005+.012*step(.6,h1(vec2(floor(cy),floor(cx))));float f1=fract(q.x/7.+w*.2),f2=fract(q.y/13.+w*.2);c*=1.-.32*k*max((1.-smoothstep(wd,wd+px,e1))*s1*smoothstep(0.,.3,min(f1,1.-f1)),(1.-smoothstep(wd,wd+px,e2))*s2*smoothstep(0.,.25,min(f2,1.-f2)));
    vec2 mb=q/vec2(13.,17.),mi=floor(mb);vec2 mp=(fract(mb)-.2-.6*vec2(h1(mi+11.),h1(mi+13.)))*vec2(13.,17.);float d=length(mp);if(d<.62&&h1(mi+17.)>.30){float ring=smoothstep(.40+px,.38,d),pat=box(fract(mp.x*9.),.2,.6,px*9.)*box(fract(mp.y*9.),.2,.6,px*9.);c=mix(c*mix(1.,.6,smoothstep(.62,.5,d)),vec3(.075,.07,.066)*(1.+.5*pat),ring);}}
  return c;}
vec3 asphalt(vec2 p,float px){return asphaltQ(p,grid(p),6.,px);}
float puddle(vec2 p){return smoothstep(.72,.80,vn(p*.21+2.7)*.75+vn(p*1.1)*.25);}
`
const TOWNGLOW=`float farGlow(vec3 w){return smoothstep(420.,900.,length(cameraPosition-w))*uNight*.45;}`
// words and signs painted on the road
function paintSheet(){const c=document.createElement('canvas');c.width=1024;c.height=256;const x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,1024,256);x.fillStyle=x.strokeStyle='#fff';x.textAlign='center';x.textBaseline='middle'
  const word=(t,i)=>{x.save();x.translate(i*128+64,128);x.scale(1,2.6);x.font='800 58px Overpass,Arial Narrow,Arial';const w=x.measureText(t).width;x.scale(112/w,1);x.fillText(t,0,4);x.restore()}
  word('BUS',0);word('ONLY',1)
  const arrow=(i,f)=>{x.save();x.translate(i*128+64,128);f();x.restore()}
  arrow(2,()=>{x.fillRect(-7,-30,14,130);x.beginPath();x.moveTo(0,-112);x.lineTo(30,-28);x.lineTo(-30,-28);x.fill()})
  for(const[i,s]of[[3,-1],[4,1]])arrow(i,()=>{x.scale(s,1);x.beginPath();x.moveTo(-12,104);x.lineTo(4,104);x.lineTo(4,-20);x.quadraticCurveTo(4,-50,24,-50);x.lineTo(24,-78);x.lineTo(58,-34);x.lineTo(24,8);x.lineTo(24,-20);x.quadraticCurveTo(20,-22,20,-10);x.lineTo(20,104);x.fill()})
  arrow(5,()=>{x.lineWidth=7;x.save();x.scale(1,1.7);for(const y of[-29,31]){x.beginPath();x.arc(y,18,20,0,7);x.stroke()}x.beginPath();x.moveTo(-29,18);x.lineTo(-12,-14);x.lineTo(18,-14);x.lineTo(31,18);x.moveTo(-12,-14);x.lineTo(0,18);x.lineTo(18,-14);x.moveTo(0,18);x.lineTo(-29,18);x.moveTo(-20,-22);x.lineTo(-4,-22);x.moveTo(18,-14);x.lineTo(14,-28);x.lineTo(26,-28);x.stroke();x.restore()})
  arrow(6,()=>{for(const y of[-40,30]){x.lineWidth=16;x.beginPath();x.moveTo(-38,y+40);x.lineTo(0,y);x.lineTo(38,y+40);x.stroke()}})
  word('25',7)
  const t=new T.CanvasTexture(c);t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=8;return t}
// How every kind of ground looks. They are made right away and not first when the map is there, so that the graphics chip can start on them.
const GREEN=`ao=mix(open(vW),1.,.35);float px=length(fwidth(vW.xz)),n=fb(vW.xz*.09),m=fb(vW.xz*1.7),t=vn(vW.xz*14.)*(1.-smoothstep(.05,.4,px)),b=vn(vW.xz*vec2(60.,47.))*(1.-smoothstep(.01,.05,px));vec3 c=mix(vec3(.075,.13,.035),vec3(.17,.21,.07),n)*(.70+.35*m+.25*t+.35*b);float dirt=smoothstep(.62,.75,vn(vW.xz*.23+5.))*.6;diffuseColor.rgb=mix(c,vec3(.17,.135,.09)*(.7+.5*t),dirt);`
const PAVE=`float px=length(fwidth(vW.xz));ao=mix(open(vW),1.,.12);float a=vG.x;vec2 p=vec2(vW.x,-vW.z),q=vec2(dot(p,vec2(cos(a),sin(a))),dot(p,vec2(-sin(a),cos(a))))/1.52;vec2 i=floor(q),f=fract(q);
    float n=fb(vW.xz*.21),m=vn(vW.xz*2.3),g=vn(vW.xz*40.)*(1.-smoothstep(.01,.05,px)),r=h1(i+vG.y),big=h1(floor(q/vec2(9.,5.))+vG.y);
    vec3 c=mix(vec3(.36,.355,.34),vec3(.31,.305,.30),big)*(.80+.22*n+.10*m+.12*g);c*=mix(.93+.14*r,1.,smoothstep(.3,1.2,px));if(r>.93)c*=mix(.80,1.,smoothstep(.3,1.2,px));
    float w=.011,l=max(box(f.x,-w,w,px/1.52)+box(f.x,1.-w,1.+w,px/1.52),box(f.y,-w,w,px/1.52)+box(f.y,1.-w,1.+w,px/1.52));c*=1.-.50*min(l,1.)*(1.-smoothstep(.12,.7,px));
    if(px<.05){float k=1.-smoothstep(.015,.05,px);vec2 gq=vW.xz/.31,gi=floor(gq),gf=(fract(gq)-.2-.6*vec2(h1(gi+2.),h1(gi+4.)))*.31;c*=1.-.42*k*step(.72,h1(gi+9.))*smoothstep(.026,.018,length(gf));float cr=vn(vW.xz*.8+vn(vW.xz*3.)*.6);c*=1.-.35*k*(1.-smoothstep(.0,.006,abs(cr-.5)))*step(.80,h1(i+3.7));}`
const kerbM=`vec3 kc=vec3(.40,.395,.38)*(.82+.3*vn(vW.xz*3.)+.12*vn(vW.xz*30.));`
const LOOK={};for(const[k,o]of Object.entries({
  water:{of:{},fb:WATER},
  far:{on:null,fb:`ao=open(vW);diffuseColor.rgb=vec3(.27,.27,.26)*(.75+.4*fb(vW.xz*.03));`},
  green:{fb:GREEN},
  road:{fh:ASPHALT+TOWNGLOW,fb:`float px=length(fwidth(vW.xz));ao=open(vW);vec3 c=asphalt(vW.xz,px);diffuseColor.rgb=c;glow=c*vec3(1.,.66,.34)*farGlow(vW)*.8;`},
  pave:{vh:'attribute vec2 aG;flat varying vec2 vG;\n',vb:'vG=aG;',fh:'flat varying vec2 vG;\n'+TOWNGLOW,fb:PAVE+`diffuseColor.rgb=c;glow=c*vec3(1.,.66,.34)*farGlow(vW)*.35;`},
  lot:{fh:ASPHALT,fb:`float px=length(fwidth(vW.xz));ao=open(vW);diffuseColor.rgb=asphalt(vW.xz,px)*1.12;`},
  plaza:{vh:'attribute vec2 aG;flat varying vec2 vG;\n',vb:'vG=aG;',fh:'flat varying vec2 vG;\n',fb:`float px=length(fwidth(vW.xz));ao=mix(open(vW),1.,.12);vec2 q=mat2(.8746,.4848,-.4848,.8746)*vec2(vW.x,-vW.z);if(vG.x>.5){vec2 s=q/vec2(.92,2.76);s.y+=.5*mod(floor(s.x),2.);vec2 i=floor(s),f=fract(s);float r=h1(i);vec3 c=mix(vec3(.115,.115,.12),vec3(.19,.19,.195),r*r)*(.85+.3*vn(vW.xz*2.)+.15*vn(vW.xz*40.));float l=max(box(f.x,-.008,.008,px/.92)+box(f.x,.992,1.01,px/.92),box(f.y,-.004,.004,px/2.76)+box(f.y,.996,1.01,px/2.76));c*=1.-.45*l*(1.-smoothstep(.1,.5,px));vec2 d=(fract(q/vec2(.46,.92))-.5)*vec2(.46,.92);c=mix(c,vec3(.62,.62,.60),smoothstep(.034,.026,length(d))*step(.55,h1(floor(q/vec2(.46,.92))))*(1.-smoothstep(.02,.08,px)));diffuseColor.rgb=c;}else diffuseColor.rgb=vec3(.40,.35,.28)*(.82+.25*fb(vW.xz*.4)+.2*vn(vW.xz*26.)*(1.-smoothstep(.02,.1,px)));`},
  pitch:{vh:'attribute vec2 aG;flat varying vec2 vG;\n',vb:'vG=aG;',fh:'flat varying vec2 vG;\n',fb:`ao=open(vW);if(vG.x>.5){vec2 p=vW.xz/7.,i=floor(p),f=fract(p)-.5;float r=h1(i+vG.y),px=length(fwidth(vW.xz));vec3 c=vec3(.21,.21,.205)*(.85+.25*fb(vW.xz*.7));vec2 o=vec2(h1(i+3.),h1(i+5.))*.3-.15;float d=length(f-o)*7.;vec3 k=r<.35?vec3(.07,.17,.33):r<.6?vec3(.33,.10,.07):vec3(.09,.24,.13);c=mix(c,k*(.85+.25*vn(vW.xz*3.)),smoothstep(2.1+px,2.1-px,d)*step(r,.8));diffuseColor.rgb=c;}else diffuseColor.rgb=mix(vec3(.13,.20,.12),vec3(.30,.24,.17),smoothstep(.42,.6,vn(vW.xz*.012)))*(.85+.25*fb(vW.xz*.7));`},
  pond:{fb:WATER},
  hatch:{vh:'attribute vec2 aG;flat varying vec2 vG;\n',vb:'vG=aG;',fh:'flat varying vec2 vG;\n'+ASPHALT,fb:`float px=length(fwidth(vW.xz));ao=open(vW);vec3 c=asphalt(vW.xz,px);float an=vG.x+.79;float s=dot(vec2(vW.x,-vW.z),vec2(cos(an),sin(an))),P=max(1.2,floor(vG.y/2.)/10.),Q=vG.y<2.?2.1:P,w=box(fract(s/Q),0.,.38/Q,px/Q),wear=.5+.5*smoothstep(.25,.6,fb(vW.xz*2.3));diffuseColor.rgb=mix(c,mod(vG.y,2.)>.5?vec3(.60,.38,.045):vec3(.62,.62,.58),w*wear);`},
  edge:{fb:`ao=open(vW);diffuseColor.rgb=mix(vec3(.13),vec3(.64,.64,.60),.45+.55*smoothstep(.25,.6,fb(vW.xz*2.3)));`},
  edgey:{fb:`ao=open(vW);diffuseColor.rgb=mix(vec3(.13),vec3(.60,.38,.045),.45+.55*smoothstep(.25,.6,fb(vW.xz*2.3)));`},
  kerbside:{fb:kerbM+`ao=open(vW)*(vW.y<-.05?.6:.75);diffuseColor.rgb=kc*(vW.y<-.05?.6:.86);`},
  lip:{vh:'attribute float aG;varying float vG;\n',vb:'vG=aG;',fh:'varying float vG;\n',fb:kerbM+`ao=mix(open(vW),1.,.12);float px=fwidth(vG);diffuseColor.rgb=kc*1.05*(1.-.4*bar(vG,.88,1.05,px)*(1.-smoothstep(.2,.8,px)));`},
  lane:{of:{normal:I4,aE:B4},vh:'attribute vec4 aG,aH;attribute vec4 aK,aE;varying vec4 vG,vE;flat varying vec4 vH,vK;\n',vb:'vG=aG;vH=aH;vK=aK;vE=aE;',fh:'varying vec4 vG,vE;flat varying vec4 vH,vK;uniform sampler2D uPaint;\n'+ASPHALT+TOWNGLOW+`vec2 gX,gY;float ink(float i,vec2 q,float w,float l){if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)return 0.;vec2 s=vec2(1./(8.*w),1./l);return textureGrad(uPaint,vec2((i+q.x)/8.,q.y),gX*s,gY*s).r;}
uniform sampler2D uSlots;uniform vec3 uPark;uniform vec4 uSim;vec3 cGlow;
// a car seen from far above: body, glass, a dark rim on the road. p: metres to the side and to the front of its middle
vec4 topCar(vec3 c,vec2 p,float len,vec3 col,float px,float py){float b=bar(p.x,-.92,.92,px)*bar(p.y,-len*.5,len*.5,py),g=bar(p.x,-.74,.74,px)*(bar(p.y,len*.10,len*.24,py)+bar(p.y,-len*.40,-len*.29,py)),sh=bar(p.x,-1.25,1.25,px+.3)*bar(p.y,-len*.5-.35,len*.5+.35,py+.3);return vec4(mix(c*(1.-.55*sh),mix(col*(.8+.25*bar(p.y,-len*.29,len*.10,py)),vec3(.03,.035,.045),g*.9),b),b);}
vec3 carTint(float r,float q){return r<.17?vec3(.92,.43,.005):r<.42?vec3(.012):r<.63?vec3(.80):r<.90?vec3(.05+.45*q*q):r<.95?vec3(.02,.06,.2):vec3(.30,.02,.02);}`,fb:`
    gX=dFdx(vG.xy);gY=dFdy(vG.xy);float x=vG.x,y=vG.y,W=vG.z,L=vG.w,k=mod(vK.x,256.),ms=mod(floor(vK.x/256.),256.)*.1,mw=floor(vK.x/65536.)*.1,bk=vK.y,mir=mod(floor(bk/16.),2.),trk=mod(floor(bk/32.),2.),bb=mod(floor(bk/64.),2.),sd=vK.z,a0=vH.x,a1=vH.y,b0=vH.z,px=fwidth(x)+1e-4,py=fwidth(y)+1e-4,pw=length(fwidth(vW.xz));ao=open(vW);
    float sS=mod(floor(sd),200.),sE=floor(sd/200.),oS=mod(sS,2.),oE=mod(sE,2.),nS=step(.5,mod(sS,4.))*step(mod(sS,4.),1.5),nE=step(.5,mod(sE,4.))*step(mod(sE,4.),1.5);sS=sS*(.1+.1*oS)-8.;sE=sE*(.1+.1*oE)-8.;sd=fract(sd);float n=max(1.,mod(k,8.)),two=mod(floor(k/8.),2.),c0=mod(floor(k/16.),2.),c1=mod(floor(k/32.),2.),bus=floor(k/64.),cob=mod(floor(bk/8.),2.),kind=mod(bk,4.);bk=mod(bk,8.);
    float age=vE.z*25.5,shr=vE.w;vec3 c=asphaltQ(vW.xz,vec2(x+floor(sd*97.)*5.7,y+floor(sd*531.)*8.3+3.),age,pw);float wear=.62+.38*smoothstep(.22,.55,fb(vW.xz*2.3)),old=.72+.28*vn(vW.xz*.15);vec3 white=vec3(.66,.66,.63),yel=vec3(.60,.38,.045);float e=min(x,W-x),in_=W-a0-a1-mw,h=mw>.05?(two>.5?n*.5:clamp(floor((ms-a0)/in_*n+.5),1.,n-1.)):0.,rs=mw>.05?step(ms+mw*.5,x):0.,lw=mw>.05?(rs>.5?(W-a1-ms-mw)/(n-h):(ms-a0)/h):in_/n,u=rs>.5?h+(x-ms-mw)/lw:(x-a0)/lw,on=step(a0,x)*step(x,W-a1)*(mw>.05?1.-step(ms,x)*step(x,ms+mw):1.),paint=0.;
    float xb=mir>.5?W-x:x,ab=mir>.5?a1:a0;
    // darker oil line in the middle of a lane, lighter where the wheels go
    float mid=abs(fract(u)-.5)*lw;c*=1.-.16*on*(1.-smoothstep(.1,.55,mid))+.07*on*smoothstep(.5,.75,mid)*(1.-smoothstep(.95,1.25,mid));
    float kb=x<W*.5?vE.x:vE.y;c*=1.-kb*(.34*(1.-smoothstep(.05,.55,e))+.10*(1.-smoothstep(.3,2.3,e))); // vE.xy: is there really a kerb at the left, at the right
    float ends=(1.-step(-7.95,sE)*(1.-smoothstep(-py,py,L-y-sE-.05)))*(1.-step(-7.95,sS)*(1.-smoothstep(-py,py,y-sS-.05)));
    if(bus>.5&&(x>W*.5||bb>.5)){float lf=step(x,W*.5),xs=lf>.5?W-x:x,ar=lf>.5?a0:a1,bx=W-ar-lw,ib=bar(xs,bx+.08,W-ar-.05,px);c=mix(c,vec3(.36,.085,.065)*(.72+.4*vn(vW.xz*1.3)),ib*ends*(.72+.25*wear));float yy=mod(lf>.5?L-y:y,58.);if(pw<.6){float lx=(xs-bx)/lw;paint=max(paint,ink(0.,vec2((lx-.14)/.72,(yy-8.)/2.6),.72*lw,2.6));paint=max(paint,ink(1.,vec2((lx-.14)/.72,(yy-13.)/2.6),.72*lw,2.6));}paint=max(paint,bar(xs,bx-.07,bx+.07,px));}
    if(kind>.5&&kind<2.5){float w=kind<1.5?b0:1.55;b0=kind<1.5?.1:b0;float ib=bar(xb,b0+.05,b0+w,px);if(kind<1.5)c=mix(c,vec3(.10,.26,.12)*(.8+.35*vn(vW.xz*1.1)),ib*ends*(.7+.25*wear));paint=max(paint,bar(xb,b0+w,b0+w+.12,px));if(trk>.5)c=mix(c,yel,bar(xb,b0+w*.5-.05,b0+w*.5+.06,px)*box(fract(y/4.),0.,.5,py/4.)*wear);
      if(kind<1.5){float be=min(ab,b0+w+1.0),bz=bar(xb,b0+w+.1,be,px)*step(b0+w+.5,ab);paint=max(paint,max(bz*box(fract((y+x*1.5)/3.),0.,.10,(px+py)/3.),max(bar(xb,be-.10,be,px),bar(xb,ab-.10,ab,px)*step(be+.6,ab))));}else paint=max(paint,bar(xb,b0,b0+.1,px));
      if(pw<.4){float yy=mod(y,44.);float ww=min(w,1.75)-.55;vec2 q=vec2((xb-b0-.3)/ww,(yy-6.)/1.9);if(mir>.5)q.x=1.-q.x;paint=max(paint,ink(5.,q,ww,1.9));paint=max(paint,ink(2.,vec2(q.x,(yy-8.6)/1.9),ww,1.9));}
      if(bk>3.5){float bx=W-(mir>.5?a0:a1),xo=mir>.5?W-x:x;paint=max(paint,bar(xo,bx-.05,bx+.05,px)+bar(xo,bx+1.5,bx+1.6,px));}}
    if(on>.5&&in_>5.2){float idx=floor(u+.5),d=(u-idx)*lw,mainR=max(step(9.8,W),(1.-two)*step(2.65,lw));
      if(mw>.05&&abs(idx-h)<.3)idx=0.;else if(two>.5&&n>1.5&&abs(idx-n*.5)<(mod(n,2.)>.5?.6:.3)){float ad=abs(d);paint=min(paint,1.-bar(ad,0.,.25,px));if(vK.w>1.9e6)c=mix(c,yel,bar(ad,.06,.17,px)*wear*ends);}
      else if(idx>.5&&idx<n-.5&&mainR>.5){float near=max(c1*step(L-y,17.),two*c0*step(y,17.)*step(x,W*.5));paint=max(paint,bar(d,-.055,.055,px)*max(near,box(fract(y/12.2),0.,.27,py/12.2)));}
      if(W>12.&&a1>1.)paint=max(paint,bar(x,W-a1-.05,W-a1+.05,px)*.9);if(mw>.05){float il=max(bar(x,ms-.16,ms-.04,px),bar(x,ms+mw+.04,ms+mw+.16,px));if(two>.5)c=mix(c,yel,il*wear*ends);else paint=max(paint,il);}if(W>12.&&a0>1.&&(kind<.5||mir>.5))paint=max(paint,bar(x,a0-.05,a0+.05,px)*.9);}
    // shared lanes: a bicycle and two arrows every 45 m
    if(shr>.5&&pw<.5){float yy=mod(y-4.,45.),xx=W-(a1<1.?1.35:a1+1.35);vec2 q=vec2(x-xx+.5,yy/1.83);paint=max(paint,ink(5.,q,1.,1.83));paint=max(paint,ink(6.,vec2(q.x,(yy-2.)/1.9),1.,1.9));if(two>.5){yy=mod(L-y-4.,45.);xx=a0<1.?1.35:a0+1.35;q=vec2(xx-x+.5,yy/1.83);paint=max(paint,ink(5.,q,1.,1.83));paint=max(paint,ink(6.,vec2(q.x,(yy-2.)/1.9),1.,1.9));}}
    // stop lines, only for the traffic that arrives
    float hs=step(two>.5?(mw>.05?ms+mw:W*.5):0.,x)*step(.35,W-x)*step(.35,x);paint*=ends;paint=max(paint,step(-7.95,sE)*(1.-nE)*hs*bar(L-y,sE,sE+.40,py));if(two>.5)paint=max(paint,step(-7.95,sS)*(1.-nS)*step(x,mw>.05?ms:W*.5)*step(.35,x)*bar(y,sS,sS+.40,py));
    // turning arrows at the corners of the avenues
    if(pw<.35&&n>2.5&&two<.5&&c1>.5&&W>14.){float q=(L-y-5.)/3.2;float lx=fract(u);if(u>0.&&u<1.&&sd>.45&&kind<.5)paint=max(paint,ink(3.,vec2((lx-.25)/.5,1.-q),.5*lw,3.2));if(u>n-1.&&u<n&&sd<.45&&bus<.5)paint=max(paint,ink(4.,vec2((lx-.25)/.5,1.-q),.5*lw,3.2));}
    if(cob>.5){ // the old stone streets: rows of blocks across the road
     vec2 s=vec2(x/.24,y/.13);s.x+=.5*mod(floor(s.y),2.)+.2*h1(vec2(floor(s.y),1.));vec2 i=floor(s),f=fract(s);float fa=1.-smoothstep(.05,.13,py),r=h1(i+sd*50.);vec3 st_=mix(vec3(.135,.128,.122),vec3(.225,.21,.20),r)*(.8+.35*vn(vW.xz*7.));vec3 av=vec3(.150,.143,.137);float j=.75*max(1.-box(f.x,.035,.965,px/.24),1.-box(f.y,.06,.94,py/.13));c=mix(av*(.8+.4*fb(vW.xz*.6))*(.82+.36*vn(vec2(x*2.6,y*1.1)+sd*40.)),mix(st_*(.9+.25*sin(f.y*3.14)),vec3(.05,.047,.042),j),fa);c*=.9+.25*fb(vW.xz*.25);c*=1.-kb*.34*(1.-smoothstep(.05,.55,e));paint*=step(L-y,sE+1.)*.5;}
    if(vK.y>127.5){ // a path for bicycles only: thin white edges, a broken yellow line in the middle
     c=asphalt(vW.xz,pw)*1.08;paint=max(bar(e,.10,.20,px),0.);c=mix(c,yel,bar(x,W*.5-.05,W*.5+.05,px)*box(fract(y/12.),0.,.25,py/12.)*wear);if(pw<.4){float yy=mod(y,60.);paint=max(paint,ink(5.,vec2((x-W*.75)/1.1+.5,(yy-6.)/1.9),1.1,1.9));paint=max(paint,ink(2.,vec2((x-W*.75)/1.1+.5,(yy-8.6)/1.9),1.1,1.9));}}
    c=mix(c,white,clamp(paint,0.,1.)*wear*old);
    cGlow=vec3(0.);float away=length(vW-cameraPosition);if(away>90.){float kn=mod(vK.w,1000.),dens=mod(floor(vK.w/1000.),1000.)/60.*uSim.w;
     if(kn>.5&&distance(vW.xz,uPark.xy)>uPark.z){float s=(y-4.75)/6.1,i=floor(s),lf=step(x,W*.5),kr=step(.5,kind)*step(kind,1.5),xc=lf>.5?(kr*(1.-mir)>.5?a0-1.22:1.18):W-(kr*mir>.5?a1-1.22:1.18);if(i>=0.&&i<kn){int b=int(vH.w+(lf>.5?0.:kn)+i+.5);vec4 t=texelFetch(uSlots,ivec2(b&511,b>>9),0);if(t.a>.1)c=topCar(c,vec2(x-xc,(fract(s)-.5)*6.1*(two>.5&&lf>.5?-1.:1.)),t.a>.7?5.9:t.a>.5?5.6:4.7,t.rgb*t.rgb,px,py).rgb;}}
     if(dens>.05&&on>.5&&distance(vW.xz,uSim.xy)>uSim.z){float m=clamp(floor(u),0.,n-1.),dir=two>.5&&m<n*.5?-1.:1.,isB=bus*step(n-1.5,m),sp=max(9.,(isB>.5?380.:48.)/dens*(isB>.5?dens:1.)),q=(y*dir-uT*(isB>.5?5.:7.2+2.*h1(vec2(sd*61.,m))))/sp+sd*37.,i=floor(q),r=h1(vec2(i,m+sd*97.)),r2=h1(vec2(i+.5,m*3.+sd*31.)),len=isB>.5?12.2:r2>.93?7.4:4.75;
      if(r<(isB>.5?.8:.9)){vec2 p=vec2((u-m-.5)*lw*dir,(fract(q)-.5-(r2-.5)*.35*(1.-len/sp))*sp);vec4 k=topCar(c,p,len,isB>.5?vec3(.02,.08,.36):len>7.?vec3(.75):carTint(r/.9,r2),px,py);c=k.rgb;
       float side=bar(abs(p.x),.35,.85,px),nt=uNight;cGlow=nt*(vec3(1.,.90,.72)*(side*bar(p.y,len*.5-.5,len*.5+.3,py)*2.2+.20*smoothstep(9.,0.,p.y-len*.5)*step(len*.5,p.y)*smoothstep(1.9,.4,abs(p.x)))+vec3(1.,.03,.02)*side*bar(p.y,-len*.5-.3,-len*.5+.4,py)*1.7);}}}
    diffuseColor.rgb=c;glow=c*vec3(1.,.66,.34)*farGlow(vW)*.8+cGlow;`},
  zebra:{vh:'attribute vec4 aG;varying vec4 vG;\n',vb:'vG=aG;',fh:'varying vec4 vG;\n'+ASPHALT+TOWNGLOW,fb:`float x=vG.x,y=vG.y,L=vG.z,px=fwidth(x),py=fwidth(y),pw=length(fwidth(vW.xz));ao=open(vW);float bars=step(.5,mod(floor(vG.w+.5),2.));vec3 c=asphaltQ(vW.xz,vec2(x+L*3.7,y),floor(vG.w*.5)*.1,pw);float m=max(1.,floor(L/.914+.5)),w=L/m,b=bars>.5?box(fract(x/w),.32,.68,px/w)*bar(y,.04,3.46,py):0.;b=max(b,(bar(y,.15,.45,py)+bar(y,3.05,3.35,py))*(1.-bars));float wear=.42+.58*smoothstep(.25,.6,fb(vW.xz*1.6))*(.8+.2*vn(vW.xz*9.));wear*=.72+.28*smoothstep(.0,.6,abs(fract(x/3.2)-.5)*2.);c=mix(c,vec3(.70,.70,.67),b*wear);diffuseColor.rgb=c;glow=c*vec3(1.,.66,.34)*farGlow(vW)*.8;`},
  junc:{vh:'attribute float aG;flat varying float vG;\n',vb:'vG=aG;',fh:'flat varying float vG;\n'+ASPHALT+TOWNGLOW,fb:`float px=length(fwidth(vW.xz));ao=open(vW);vec3 c=asphaltQ(vW.xz,grid(vW.xz),vG,px);diffuseColor.rgb=c;glow=c*vec3(1.,.66,.34)*farGlow(vW)*.8;`},
  drain:{vh:'attribute vec2 aG;varying vec2 vG;\n',vb:'vG=aG;',fh:'varying vec2 vG;\n',fb:`ao=open(vW);vec2 q=vG;float px=length(fwidth(vW.xz));float rim=1.-bar(q.x,.05,.80,px)*bar(q.y,.05,.57,px),hole=box(fract((q.x-.05)/.075),.28,.95,px/.075)*(1.-bar(q.y,.29,.33,px));diffuseColor.rgb=mix(vec3(.115,.105,.095)*(.8+.4*vn(vW.xz*9.)),vec3(.008),hole*(1.-rim));`},
  xbike:{vh:'attribute vec4 aG;varying vec4 vG;\n',vb:'vG=aG;',fh:'varying vec4 vG;\n'+ASPHALT+TOWNGLOW,fb:`float gr=step(0.,vG.z),x=vG.x,y=vG.y,w=abs(vG.z),px=fwidth(x),py=fwidth(y),pw=length(fwidth(vW.xz));ao=open(vW);vec3 c=asphaltQ(vW.xz,grid(vW.xz),vG.w,pw);float wear=.6+.4*smoothstep(.22,.55,fb(vW.xz*2.3)),d=box(fract(y/1.83),0.,.334,py/1.83);c=mix(c,vec3(.10,.26,.12),bar(x,.25,w-.25,px)*d*.85*wear*gr);c=mix(c,vec3(.66,.66,.63),(bar(x,0.,.15,px)+bar(x,w-.15,w,px))*d*wear);diffuseColor.rgb=c;glow=c*vec3(1.,.66,.34)*farGlow(vW)*.8;`},
  hump:{vh:'attribute vec4 aG;varying vec4 vG;\n',vb:'vG=aG;',fh:'varying vec4 vG;\n'+ASPHALT,fb:`float x=vG.x,y=vG.y,W=vG.z,px=fwidth(x),py=fwidth(y);ao=open(vW);vec3 c=asphaltQ(vW.xz,vec2(x+31.,y+17.),min(vG.w,3.),length(fwidth(vW.xz)))*(.92+.10*sign(y));float lw=W>8.?W*.25:W*.5,X=abs(x-lw*(1.+2.*floor(x/(lw*2.)))),yy=abs(y),e=yy-(.25+X*1.35),ch=max(bar(e,0.,.3,py+px),bar(e,.6,.9,py+px))*step(X,1.)*step(yy,1.9);c=mix(c,vec3(.66,.66,.63),ch*(.6+.4*smoothstep(.2,.55,fb(vW.xz*2.3))));diffuseColor.rgb=c;`},
  bed:{vh:'attribute vec4 aG;varying vec4 vG;\n',vb:'vG=aG;',fh:'varying vec4 vG;\n',fb:`vec2 q=vG.xy,z=vG.zw;float px=length(fwidth(vW.xz)),in_=bar(q.x,.05,z.x-.05,px)*bar(q.y,.05,z.y-.05,px),n=vn(vW.xz*7.),m=vn(vW.xz*31.);ao=mix(open(vW),1.,.12);vec3 c=mix(vec3(.105,.08,.058),vec3(.16,.125,.09),n)*(.75+.5*m);float gr=smoothstep(.62,.72,vn(vW.xz*2.1+z))*.8;c=mix(c,vec3(.10,.17,.05)*(.6+.8*m),gr);diffuseColor.rgb=mix(vec3(.20,.195,.185),c,in_);`},
  ramp:{vh:'attribute vec3 aG;varying vec3 vG;\n',vb:'vG=aG;',fh:'varying vec3 vG;\n',fb:`float px=length(fwidth(vW.xz));ao=mix(open(vW),1.,.12);float x=vG.x,y=vG.y;vec3 c=vec3(.42,.415,.40)*(.82+.2*fb(vW.xz*.7)+.12*vn(vW.xz*30.)*(1.-smoothstep(.02,.08,px)));float pl=bar(x,-.62,.62,px)*bar(y,.10,.72,px);vec3 pc=(vG.z<.55?vec3(.085,.088,.09):vec3(.26,.075,.05))*(.8+.3*vn(vW.xz*3.));vec2 d=(fract(vec2(x,y)/.06)-.5);pc*=1.+.5*smoothstep(.34,.22,length(d))*(1.-smoothstep(.01,.03,px));c=mix(c,pc,pl);c*=1.-.35*max(bar(abs(x),.98,1.0,px),bar(y,1.62,1.65,px));diffuseColor.rgb=c;`},
  path:{fb:`ao=mix(open(vW),1.,.3);diffuseColor.rgb=vec3(.30,.285,.26)*(.8+.35*fb(vW.xz*1.3));`},
  rim:{of:{},set:null,side:T.DoubleSide,fb:`ao=open(vW);diffuseColor.rgb=vec3(.40,.39,.36)*(.8+.3*vn(vW.xz*2.)+.15*vn(vW.xz*19.));`}
}))LOOK[k]=mat({key:k,on:0,of:{normal:I4},set:OVER,...o})
export async function ground(D,N){
  U.uPaint.value=paintSheet();const V2=(x,y)=>new P2(x,y)
  // sea
  const pl=new T.Mesh(new T.PlaneGeometry(76000,76000).rotateX(-Math.PI/2),LOOK.water);pl.position.set(0,-2.4,-4000);pl.renderOrder=-12;pl.frustumCulled=false;scene.add(pl)
  // ---- the flat shapes
  const farM=new Mesh(0,LOOK.far,-28)
  const fg=new Mesh(0,LOOK.green,-27)
  const road=new Mesh(0,LOOK.road,-26)
  const pave=new Mesh(2,LOOK.pave,-20),lot=new Mesh(0,LOOK.lot,-18),lawn=new Mesh(0,LOOK.green,-17)
  // Broadway's plazas at Times Square are dark stone with steel dots; the others are tan gravel in epoxy
  const plaza=new Mesh(2,LOOK.plaza,-16)
  const pitch=new Mesh(2,LOOK.pitch,-15),pond=new Mesh(0,LOOK.pond,-14)
  const hatch=new Mesh(2,LOOK.hatch,-23)
  const edge=new Mesh(0,LOOK.edge,-22.5,{far:1500}),edgeY=new Mesh(0,LOOK.edgey,-22.5,{far:1500}),side=new Mesh(0,LOOK.kerbside,-22),lip=new Mesh(1,LOOK.lip,-19,{far:900}),lip2=new Mesh(1,LOOK.lip,-16.5,{far:900})
  const KIND=[road,farM,fg,pave,lot,lawn,plaza,lawn,pitch,pond,hatch];let p=0,r=0,e=0,tt=performance.now()
  const wall=(t,x0,y0,x1,y1,lo,hi)=>{const dx=x1-x0,dy=y1-y0,L=Math.hypot(dx,dy)||1,nx=dy/L*127,nz=dx/L*127,i=t.n;t.p.push(x0,lo,-y0,x1,lo,-y1,x1,hi,-y1,x0,hi,-y0);for(let k=0;k<4;k++)t.nn.push(nx,0,nz,0);t.i.push(i,i+1,i+2,i,i+2,i+3);t.n+=4}
  for(let s=0;s<D.gk.length;s++){const k=D.gk[s],M=KIND[k],A=D.ga[s]/255*Math.PI/2,sd=hash(s)*90|0,y=k==3||k>3&&k<10?.15:0,all=[],con=[],hol=[];let t=null
    for(let z=0;z<D.gr[s];z++){const n=D.gn[r++],l=[];for(let j=0;j<n;j++)l.push(V2(D.gx[p+j]/20,D.gy[p+j]/20));if(!t)t=M.at(l[0].x,l[0].y);
      if(k==3||k==0||k==7||k==10){const ts=side.at(l[0].x,l[0].y),tl=k==3?lip.at(l[0].x,l[0].y):k==7?lip2.at(l[0].x,l[0].y):k==10?(D.hy&&D.hy[s]&1?edgeY:edge).at(l[0].x,l[0].y):null,W=k==7?.24:.16,Y0=k==10?0:.15,nn=[]
        for(let j=0;j<n;j++){const a=l[j],b=l[(j+1)%n],dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy)||1;nn.push([-dy/L,dx/L])} // to the inside
        for(let j=0;j<n;j++){const a=l[j],b=l[(j+1)%n],shore=k==0||k==3&&D.gs[e>>3]>>(7-(e&7))&1;if(k==3)e++;if(k==3||k==0)wall(ts,a.x,a.y,b.x,b.y,shore?-2.7:-.02,k==0?0:.15)
          if(tl&&!shore){const c=(u,v)=>{const x=u[0]+v[0],y=u[1]+v[1],q=Math.max(.45,1+u[0]*v[0]+u[1]*v[1]);return[x/q*W,y/q*W]},m0=c(nn[(j+n-1)%n],nn[j]),m1=c(nn[j],nn[(j+1)%n]),i=tl.n;tl.p.push(a.x,Y0,-a.y,b.x,Y0,-b.y,b.x+m1[0],Y0,-b.y-m1[1],a.x+m0[0],Y0,-a.y-m0[1]);if(k!=10)tl.a.push(0,0,1,1);tl.i.push(i,i+1,i+2,i,i+2,i+3);tl.n+=4}}}
      p+=n;z?hol.push(l):con.push(...l)}
    const tr=T.ShapeUtils.triangulateShape(con,hol),i0=t.n;for(const v of con.concat(...hol)){t.p.push(v.x,y,-v.y);if(M.n==2)t.a.push(k==6||k==8?D.ga[s]:k==10?D.ga[s]/255*Math.PI:A,k==10?(D.hy?D.hy[s]:0):sd);t.n++}
    for(const[a,b,c]of tr)t.i.push(i0+a,i0+b,i0+c)
    if(performance.now()-tt>40){await nap();tt=performance.now()}}
  // three.js wants the corners counter-clockwise seen from above: outer rings already are, so nothing to turn
  // ---- lanes: strips from kerb to kerb
  const lane=new Mesh(4,LOOK.lane,-25)
  const ST=D.kerbs;lane.at0=lane.at;const NP=D.ln.length;let q=0,sl=0;for(let i=0;i<D.ln.length;i++){const n=D.ln[i];if(ST&&ST.draw[i]&1){q+=n;sl+=N.kn[i]*2;continue}const t=lane.at(D.lx[q]/20,D.ly[q]/20);t.h??=[];t.k??=[];t.e??=[];const l=[0];for(let j=1;j<n;j++){const a=q+j;l.push(l[j-1]+Math.hypot(D.lx[a]-D.lx[a-1]+(D.lu[a]-D.lu[a-1])/2,D.ly[a]-D.ly[a-1]+(D.lv[a]-D.lv[a-1])/2)/20)}
    const L=l[n-1],i0=t.n,R=l.map((s,j)=>{const a=q+j;return[D.lx[a]/20,D.ly[a]/20,D.lu[a]/20,D.lv[a]/20,s,a]}),far=(a,b,e,s)=>{const x=a[0]-b[0]+(a[2]-b[2])/2,y=a[1]-b[1]+(a[3]-b[3])/2,h=Math.hypot(x,y)||1;return[a[0]+x/h*e,a[1]+y/h*e,a[2],a[3],a[4]+s*e,a[5]]};if(D.xt){const a=D.xt[i]/10,b=D.xt[NP+i]/10,A=a&&far(R[0],R[1],a,-1),B=b&&far(R[n-1],R[n-2],b,1);if(A)R.unshift(A);if(B)R.push(B)}
    for(let j=0;j<R.length;j++){const[x,y,u,v,s,a]=R[j],W=Math.hypot(u,v);t.p.push(x,0,-y,x+u,0,-y-v);t.a.push(0,s,W,L,W,s,W,L);for(let z=0;z<2;z++){t.e.push(ST?ST.edge[a*2]:255,ST?ST.edge[a*2+1]:255,ST?ST.age[i]*10:60,ST&&ST.shr[i>>3]>>(7-(i&7))&1?255:0);t.h.push(D.la[i*3]/20,D.la[i*3+1]/20,D.la[i*3+2]/20,sl);t.k.push(D.lk[i]+(D.ms?D.ms[i]*256+D.mw[i]*65536:0),D.lb[i],hash(i*3+1)*.996+(D.sl?D.sl[i]+200*D.sl[NP+i]:0),N.kn[i]+1000*(N.ok[i>>2]>>(6-(i&3)*2)&3?N.ld[i]:0)+(ST?ST.draw[i]&2:2)*1e6)}t.n+=2;if(j){const o=i0+j*2-2;t.i.push(o,o+1,o+2,o+1,o+3,o+2)}}q+=n;sl+=N.kn[i]*2}
  if(ST&&ST.en)for(let i=0,q=0;i<ST.en.length;i++){const n=ST.en[i],t=lane.at(ST.ex[q]/20,ST.ey[q]/20),i0=t.n;t.h??=[];t.k??=[];t.e??=[];let s=0,L=0;const mx=j=>(ST.ex[j]+ST.eu[j]/2)/20,my=j=>(ST.ey[j]+ST.ev[j]/2)/20;for(let j=1;j<n;j++)L+=Math.hypot(mx(q+j)-mx(q+j-1),my(q+j)-my(q+j-1))
    for(let j=0;j<n;j++){const a=q+j,x=ST.ex[a]/20,y=ST.ey[a]/20,u=ST.eu[a]/20,v=ST.ev[a]/20,W=Math.hypot(u,v);if(j)s+=Math.hypot(mx(a)-mx(a-1),my(a)-my(a-1));t.p.push(x,0,-y,x+u,0,-y-v);t.a.push(0,s+ST.eo[i],W,L+ST.eo[i],W,s+ST.eo[i],W,L+ST.eo[i]);for(let z=0;z<2;z++){t.e.push(0,0,(ST.eg[i]&127)*10,0);t.h.push(ST.e0[i]/20,ST.e1[i]/20,0,0);t.k.push(ST.ek[i],0,.3,ST.eg[i]>127?2e6:0)}t.n+=2;if(j){const o=i0+j*2-2;t.i.push(o,o+1,o+2,o+1,o+3,o+2)}}q+=n}
  finishLane(lane)
  // ---- crossings
  const zebra=new Mesh(4,LOOK.zebra,-22.4)
  // every crossing with its own shape: the first bar, how far apart they are, which way they run, and from where to where they reach (knots: bar, from, to)
  if(D.zn){const[xa,xb,xu,xv]=D.zo;for(let i=0,c=0,q=0;i<D.xk.length;i++){if(D.xk[i]>1)continue;const X=xa[i]/20,Y=xb[i]/20,L=Math.hypot(xu[i],xv[i])/20,cx=xu[i]/20/L,cy=xv[i]/20/L,n=D.zn[c],u0=D.zu[c]/100,p=D.zp[c]/100,tn=D.zt[c++]/1000,t=zebra.at(X,Y),k=D.xk[i]+(ST?ST.xage[i]*20:120);let e=0,o=0;for(let j=0;j<n;j++)o+=D.zj[q+j];const Lc=.914*(o+1)
    for(let j=0;j<n;j++,q++){e+=D.zj[q];const f=e+(j?j==n-1?.38:0:-.38),a=D.za[q]/20,b=a+D.zb[q]/20;for(const[v,y]of[[a,0],[b,3.5]]){const s=u0+f*p+tn*v;t.p.push(X+cx*s-cy*v,0,-(Y+cy*s+cx*v));t.a.push((f+.5)*.914,y,Lc,k)}if(j){const w=t.n;t.i.push(w-2,w,w+1,w-2,w+1,w-1)}t.n+=2}}}
  else for(let i=0;i<D.xk.length;i++){if(D.xk[i]>1)continue;const x=D.xa[i]/20,y=D.xb[i]/20,u=D.xu[i]/20,v=D.xv[i]/20,L=Math.hypot(u,v),nx=-v/L*3.5,ny=u/L*3.5,t=zebra.at(x,y),i0=t.n,e=1.5,ex=u/L*e,ey=v/L*e;t.p.push(x-ex,0,-y+ey,x+u+ex,0,-y-v-ey,x+u+nx+ex,0,-y-v-ny-ey,x+nx-ex,0,-y-ny+ey);const k=D.xk[i]+(ST?ST.xage[i]*20:120);t.a.push(-e,0,L,k,L+e,0,L,k,L+e,3.5,L,k,-e,3.5,L,k);t.i.push(i0,i0+1,i0+2,i0,i0+2,i0+3);t.n+=4}
  // stop lines at crossings in the middle of a street: only the first line of the two-line crossing
  if(D.midx)for(let i=0;i<D.midx.length;i++){const x=D.midx[i]/20,y=D.midy[i]/20,u=D.midu[i]/20,v=D.midv[i]/20,L=Math.hypot(u,v),nx=-v/L*.4,ny=u/L*.4,t=zebra.at(x,y),o=t.n;t.p.push(x,0,-y,x+u,0,-y-v,x+u+nx,0,-y-v-ny,x+nx,0,-y-ny);t.a.push(0,.1,L,120,L,.1,L,120,L,.5,L,120,0,.5,L,120);t.i.push(o,o+1,o+2,o,o+2,o+3);t.n+=4}
  if(ST){
  // ---- the junctions, with the asphalt of the newest street that meets there
  const junc=new Mesh(1,LOOK.junc,-25.5,{far:1000})
  for(let i=0,q=0;i<ST.jn.length;i++){const n=ST.jn[i],x=ST.jx[q]/10,y=ST.jy[q]/10,t=junc.at(x,y),i0=t.n;for(let j=0;j<n;j++){t.p.push(ST.jx[q+j]/10,0,-ST.jy[q+j]/10);t.a.push(ST.jage[i])}for(let j=2;j<n;j++)t.i.push(i0,i0+j-1,i0+j);t.n+=n;q+=n}
  // ---- the real drains: a grate 0.85 m along the kerb and 0.62 m deep
  const drain=new Mesh(2,LOOK.drain,-23.6,{far:240})
  for(let i=0;i<ST.bx.length;i++){const a=ST.ba[i]*Math.PI/128,u=Math.cos(a),v=Math.sin(a),x=ST.bx[i]/20,y=ST.by[i]/20,t=drain.at(x,y),i0=t.n;for(const[p,q]of[[-.425,.02],[.425,.02],[.425,.64],[-.425,.64]]){t.p.push(x+u*p+v*q,0,-(y+v*p-u*q));t.a.push(p+.425,q-.02)}t.n+=4;t.i.push(i0,i0+2,i0+1,i0,i0+3,i0+2)}
  // ---- bicycle lanes across the junctions: two broken lines, with green blocks where the lane is green
  const xb=new Mesh(4,LOOK.xbike,-24.5,{far:700})
  for(let i=0;i<ST.qk.length;i++){const o=i*2,X=j=>ST['qx'+j][i]/20,Y=j=>ST['qy'+j][i]/20,w=Math.hypot(X(1)-X(0),Y(1)-Y(0)),L=(Math.hypot(X(3)-X(0),Y(3)-Y(0))+Math.hypot(X(2)-X(1),Y(2)-Y(1)))/2,t=xb.at(X(0),Y(0)),i0=t.n,W=(ST.qk[i]&1?1:-1)*w,A=ST.qk[i]>>1;for(let j=0;j<4;j++)t.p.push(X(j),0,-Y(j));t.a.push(0,0,W,A,w,0,W,A,w,L,W,A,0,L,W,A);t.i.push(i0,i0+1,i0+2,i0,i0+2,i0+3);t.n+=4}
  // ---- speed humps: 3.96 m (13 ft) long, 9 cm high, flat gutters of 0.3 m, white arrow heads
  const hump=new Mesh(4,LOOK.hump,-24.2,{far:600})
  D.humps=[];for(let i=0;i<ST.mx.length;i++){const x=ST.mx[i]/20,y=ST.my[i]/20,W=ST.mw[i]/20,a=ST.ma[i]*Math.PI/32768,ux=Math.cos(a),uy=Math.sin(a),t=hump.at(x,y),K=10,i0=t.n;D.humps.push([x,y,ux,uy,W]);for(let k=0;k<=K;k++){const s=(k/K-.5)*3.96,h=.09*(1-(s/1.98)**2);for(const e of[.3,W-.3]){t.p.push(x+ux*e-uy*s,h,-(y+uy*e+ux*s));t.a.push(e,s,W,ST.mage[i]);t.n++}if(k){const o=i0+k*2-2;t.i.push(o,o+1,o+2,o+1,o+3,o+2)}}}
  // ---- the beds of the street trees: dark earth with a steel edge
  const bed=new Mesh(4,LOOK.bed,-12.5,{far:210})
  for(let i=0;i<ST.tb.length;i++){if(!ST.tb[i])continue;const a=(ST.tb[i]-1)*Math.PI/127,u=Math.cos(a),v=Math.sin(a),l=hash(i*7+5)<.4?1.35:.76,d=.66,x=D.trx[i]/10,y=D.try[i]/10,t=bed.at(x,y),i0=t.n;for(const[p,q]of[[-l,-d],[l,-d],[l,d],[-l,d]]){t.p.push(x+u*p-v*q,.15,-(y+v*p+u*q));t.a.push(p+l,q+d,l*2,d*2)}t.n+=4;t.i.push(i0,i0+1,i0+2,i0,i0+2,i0+3)}
  for(const m of[junc,drain,xb,hump,bed])m.done()}
  // ---- ramps at the crossings, with the bumpy plate for blind people
  const ramp=new Mesh(3,LOOK.ramp,-12,{far:420})
  for(let i=0;i<D.rpx.length;i++){const x=D.rpx[i]/20,y=D.rpy[i]/20,a=D.rpa[i]*Math.PI/128,u=Math.cos(a),v=Math.sin(a),t=ramp.at(x,y),i0=t.n,h=hash(i>>1);for(const[p,q]of[[-.66,.05],[.66,.05],[1,.5],[1,1.65],[-1,1.65],[-1,.5]]){t.p.push(x+u*q+v*p,Math.min(.15,.012+.084*q),-(y+v*q-u*p));t.a.push(p,q,h)}for(let z=1;z<5;z++)t.i.push(i0,i0+z,i0+z+1);t.n+=6}
  // ---- park paths
  const path=new Mesh(0,LOOK.path,-13);q=0
  for(let i=0;i<D.pn.length;i++){const n=D.pn[i],h=D.pw[i]/20,t=path.at(D.px[q]/10,D.py[q]/10),i0=t.n;for(let j=0;j<n;j++){const a=q+Math.max(0,j-1),b=q+Math.min(n-1,j+1),dx=D.px[b]-D.px[a],dy=D.py[b]-D.py[a],l=Math.hypot(dx,dy)||1,x=D.px[q+j]/10,y=D.py[q+j]/10;t.p.push(x-dy/l*h,.15,-y-dx/l*h,x+dy/l*h,.15,-y+dx/l*h);t.n+=2;if(j){const o=i0+j*2-2;t.i.push(o,o+1,o+2,o+1,o+3,o+2)}}q+=n}
  for(const m of[farM,fg,road,pave,lot,lawn,plaza,pitch,pond,hatch,edge,edgeY,side,lip,lip2,zebra,ramp,path])m.done();rims(D)
}
// a stone rim around fountains and small basins
function rims(D){const P=[],I=[];let p=0,r=0,n=0;for(let s=0;s<D.gk.length;s++)for(let z=0;z<D.gr[s];z++){const m=D.gn[r++];if(D.gk[s]==9&&!z){let a=0;const X=j=>D.gx[p+(j%m+m)%m]/20,Y=j=>D.gy[p+(j%m+m)%m]/20;for(let j=0;j<m;j++)a+=X(j)*Y(j+1)-X(j+1)*Y(j);if(Math.abs(a)/2<1100){const N=[];for(let j=0;j<m;j++){const nx=Y(j+1)-Y(j-1),ny=X(j-1)-X(j+1),l=Math.hypot(nx,ny)||1;N.push([nx/l,ny/l])}
    for(let j=0;j<m;j++){const k=(j+1)%m,a=[X(j),Y(j)],b=[X(k),Y(k)],q=(u,v,w)=>[u[0]+v[0]*w,u[1]+v[1]*w],f=(u,v,y0,y1)=>{P.push(u[0],y0,-u[1],v[0],y0,-v[1],v[0],y1,-v[1],u[0],y1,-u[1]);I.push(n,n+1,n+2,n,n+2,n+3);n+=4},A=q(a,N[j],.5),B=q(b,N[k],.5),h=.62;f(A,B,.15,h);f(b,a,.1,h);P.push(A[0],h,-A[1],B[0],h,-B[1],b[0],h,-b[1],a[0],h,-a[1]);I.push(n,n+1,n+2,n,n+2,n+3);n+=4}}}p+=m}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setIndex(I);g.computeVertexNormals();const m=new T.Mesh(g,LOOK.rim);m.castShadow=m.receiveShadow=true;scene.add(m)}
function finishLane(l){for(const t of l.t.values()){const g=new T.BufferGeometry(),q=new Int8Array(t.n*4);for(let i=0;i<t.n;i++)q[i*4+1]=127;g.setAttribute('position',new T.Float32BufferAttribute(t.p,3));g.setAttribute('normal',new T.BufferAttribute(q,4,true));g.setAttribute('aG',new T.Float32BufferAttribute(t.a,4));g.setAttribute('aH',new T.Float32BufferAttribute(t.h,4));g.setAttribute('aK',new T.Float32BufferAttribute(t.k,4));g.setAttribute('aE',new T.BufferAttribute(new Uint8Array(t.e),4,true));g.setIndex(t.n>65535?t.i:new T.BufferAttribute(new Uint16Array(t.i),1));g.computeBoundingSphere();const m=new T.Mesh(g,l.m);m.receiveShadow=true;m.renderOrder=l.order;m.matrixAutoUpdate=false;scene.add(m)}}
