// Riding a bicycle: how it rolls, brakes, leans and hops, what it bumps into, what lies under the wheels, and how it sounds.
// Map metres: x east, y north. h = where it points, counted from east against the clock. A lean and a turn to the left are positive.
const hyp=Math.hypot,clamp=(x,a,b)=>x<a?a:x>b?b:x,G=9.81
// top speed when pedalling and when sprinting (metres a second; they follow from the power of the legs), walking the bike backwards; where the wheels touch the ground, how far the tyre reaches in front
export const RIDE={cruise:7,sprint:10.8,back:1.1,front:.55,rear:-.5,nose:.62,tail:-.55,r:.3}
// rider and bicycle in kilos; metres for one turn of the pedals in the three gears
const MASS=98,GEARS=[3.1,4.6,6.2],BASE=RIDE.front-RIDE.rear,T2=Math.PI*2
export function makeRide(w){
  // lean: how far bike and rider lean, tip: the same with the small wobble of somebody who keeps balance, up: out of the saddle, foot: a foot on the ground, slow: braking body, nose: the back wheel lifts at a wall
  const b={x:0,y:0,h:0,v:0,turn:0,lean:0,tip:0,steer:0,z:0,air:false,pitch:0,roll:0,ped:.62,cad:0,gear:0,push:0,brake:0,up:0,foot:1,slow:0,pad:0,head:0,nose:0,rough:0,hit:0,jolt:0,thud:0,click:0,top:0,km:0,vx:0,vy:0,bell:0,g:0,gf:0,gr:0}
  let zf=0,zr=0,vf=0,vr=0,kf=false,kr=false,jump=0,lv=0,inp=0,nv=0,still=1,blk=0,shift=0,stand=0,clock=0,free=[],ax=0,ay=0,ah=0,tf=0,tb=0
  const at=(x,y)=>w.under(x,y),hf=()=>at(b.x+Math.cos(b.h)*RIDE.front,b.y+Math.sin(b.h)*RIDE.front).h,hr=()=>at(b.x+Math.cos(b.h)*RIDE.rear,b.y+Math.sin(b.h)*RIDE.rear).h
  function rest(){lv=inp=nv=vf=vr=blk=shift=stand=jump=0;still=1;kf=kr=false;Object.assign(b,{v:0,turn:0,lean:0,tip:0,steer:0,air:false,pitch:0,cad:0,gear:0,push:0,brake:0,up:0,foot:1,slow:0,pad:0,nose:0,hit:0,jolt:0,thud:0,click:0,vx:0,vy:0})}
  function place(x,y,h){rest();b.x=x;b.y=y;b.h=h;b.ped=Math.floor(b.ped)+.62;solid();zf=b.gf=hf();zr=b.gr=hr();b.g=b.z=(zf+zr)/2;b.wet=wet();free=[];ax=1e9}
  // out of houses, cars and things that stand on the pavement: first the front wheel, which turns the bike, then the back wheel, then the middle
  function solid(){
    let moved=0;for(let k=0;k<2;k++){let c=Math.cos(b.h),s=Math.sin(b.h);const q=w.out(b.x,b.y,.2,b.z),g=hyp(q[0]-b.x,q[1]-b.y);if(g>1e-4){b.x=q[0];b.y=q[1];moved+=g}let fx=b.x+c*RIDE.nose,fy=b.y+s*RIDE.nose,rx=b.x+c*RIDE.tail,ry=b.y+s*RIDE.tail,p=w.out(fx,fy,RIDE.r,b.z);const d=hyp(p[0]-fx,p[1]-fy);if(d>1e-4){fx=p[0];fy=p[1];moved+=d}
      p=w.out(rx,ry,RIDE.r,b.z);const e=hyp(p[0]-rx,p[1]-ry);if(e>1e-4){rx=p[0];ry=p[1];moved+=e}
      if(d<=1e-4&&e<=1e-4){if(g<=1e-4)break;continue}b.h=Math.atan2(fy-ry,fx-rx);const m=(RIDE.nose+RIDE.tail)/2;c=Math.cos(b.h);s=Math.sin(b.h);b.x=(fx+rx)/2-c*m;b.y=(fy+ry)/2-s*m}
    return moved}
  const wet=()=>{const c=Math.cos(b.h),s=Math.sin(b.h);return at(b.x+c*(RIDE.nose+.3),b.y+s*(RIDE.nose+.3)).wet||at(b.x+c*(RIDE.tail-.2),b.y+s*(RIDE.tail-.2)).wet||at(b.x,b.y).wet}
  // 2 cm away from the water that lies around the front, the middle and the back
  function away(){let u=0,v=0;const c=Math.cos(b.h),q=Math.sin(b.h);for(const l of[RIDE.nose+.3,0,RIDE.tail-.2])for(let k=0;k<8;k++){const i=Math.cos(k*.7854),j=Math.sin(k*.7854);for(const r of[.3,.9])if(at(b.x+c*l+i*r,b.y+q*l+j*r).wet){u-=i;v-=j}}const g=hyp(u,v);if(g>.1){b.x+=u/g*.02;b.y+=v/g*.02}}
  // back to a spot where there was room, or else to the nearest one around here
  function loose(){const x=b.x,y=b.y,h=b.h,l=free.filter(l=>hyp(l[0]-x,l[1]-y)>.8);for(const r of[.8,1.4,2.2,3.2,4.5,6,9,13])for(let k=0;k<12;k++)l.push([x+Math.cos(k*.5236)*r,y+Math.sin(k*.5236)*r,h],[x+Math.cos(k*.5236)*r,y+Math.sin(k*.5236)*r,k*.5236]);b.v=b.turn=0
    for(const[X,Y,H]of l){b.x=X;b.y=Y;b.h=H;lv=inp=0;if(!w.inside(X,Y)&&!wet()&&solid()<.02&&!w.inside(b.x,b.y))return true}b.x=x;b.y=y;b.h=h;return false}
  // f: pedal (1) or brake (-1), s: turn right (1) or left (-1), run: sprint, hop: jump
  function step(dt,f,s,run,hop){if(!(dt>0))return;dt=Math.min(dt,.1);const n=Math.max(1,Math.ceil(dt/.017));for(let i=0;i<n;i++)one(dt/n,f,s,run,hop&&!i);b.hit=Math.max(0,b.hit-dt*2.2)}
  const near=(a,t,k)=>a+clamp(t-a,-k,k)
  function one(dt,f,s,run,hop){
    const u=at(b.x,b.y),grass=u.grass,stone=u.stone,wheel=zr<=b.gr+.015,v=b.v,V=Math.abs(v),back=v<-.05?-1:1;clock+=dt;b.rough+=(Math.max(stone,grass*.35)-b.rough)*(1-Math.exp(-dt*12))
    // a key is all or nothing, hands and legs are not
    inp=near(inp,s,dt*(!s||s*inp<0?8:4));b.brake=near(b.brake,f<0&&v>0?-f:0,dt*(f<0?4.5:9));const br=b.brake
    // ---- the legs: power on the pedals, three gears. Nobody pedals while leaning far over: the pedal would touch the road
    const go=f>0&&v>-.05&&wheel,tight=Math.abs(b.lean)>.37&&V>3;let F=0;const cw=Math.max(0,v)/GEARS[b.gear]
    if(shift>0)shift-=dt
    if(go&&!tight&&b.foot<.6){
      b.cad=b.cad<cw?Math.min(cw,b.cad+dt*5):cw
      if(shift<=0&&b.cad>=cw-.002){const P=(run?560+900*Math.max(0,1-v/10.5):185+520*Math.max(0,1-v/7))*Math.pow(f,1.6),q=1+(.35+.3*b.up)*Math.cos(2*T2*(b.ped-.25));F=Math.min((run?360:270)*(.35+.65*f),P/Math.max(v,.6))*q
        if(b.cad>(run?1.62:1.36)&&b.gear<2){b.gear++;shift=.16;b.click=1}else if(b.cad<.70&&b.gear>0){b.gear--;shift=.12;b.click=1}}
      b.ped+=b.cad*dt;b.push=1}
    else{ // the pedals stand still and the wheels roll on: level, the inner one up in a turn, and ready for the next start when one stands
      b.cad=0;b.push=0;if(b.gear&&cw<.70)b.gear--;const p=b.ped-Math.floor(b.ped),t=V<.9||b.foot>.1?.62:b.lean>.2?0:b.lean<-.2?.5:p<.5?.25:.75;let d=t-p;d-=Math.round(d);if(V<.2&&d>.02)d-=1;b.ped+=clamp(d,-dt*1.1,dt*1.1)}
    // ---- weight: air, tyres, brakes
    const roll=v?MASS*G*(.008+.055*grass+.02*stone):0,air=(b.up>.5?.40:run?.35:.37)*v*V;let a=(F-(wheel?Math.sign(v)*roll:0)-air)/MASS-.05*Math.abs(v*b.turn)*Math.sign(v)
    if(v>0&&br>0&&(wheel||zf<=b.gf+.015)){const m=5-1.5*grass-.7*stone,l=v*b.turn;a-=Math.min(br*m,Math.sqrt(Math.max(1,46-l*l)))}
    if(!f&&v>0&&v<2.5)a-=v<1?.6:.25 // whoever wants to stop does not wait for the last metre
    if(v<0)a+=f>0?4:f<0?0:2.5
    let w1=v+a*dt;if(v>0&&w1<0||v<0&&f>=0&&w1>0&&F<=0)w1=0
    // stood still for a moment: walk the bicycle backwards
    if(f<0&&(v<0||v===0&&still>.3))w1=Math.max(-RIDE.back*-f,v-1.6*dt)
    b.v=w1
    // ---- balance: first the rider leans, then the bicycle turns; at walking pace the bar decides
    const rm=1.5+.35*V,most=Math.min(.5-.12*br,Math.atan(V*V/(rm*G))),wn=7.2,al=b.air?0:wn*wn*(-inp*most-b.lean)-1.75*wn*lv;lv=b.air?lv*Math.exp(-dt*9):lv+al*dt;b.lean=clamp(b.lean+lv*dt,-.6,.6)
    const w2=clamp((V-1.2)/1.6,0,1),fast=(G*Math.tan(b.lean)-.3*al)/Math.max(V,1.2),slow=-inp*back*(V/rm+1.05*Math.max(0,1-V/.8)),n1=Math.sin(clock*2.3)+.6*Math.sin(clock*3.9+1),wob=V>.35&&v>0?clamp((2.7-V)/2,0,1)*(1-b.foot):0
    if(!b.air)b.turn+=(slow*(1-w2)+fast*w2+wob*.085*n1-b.turn)*(1-Math.exp(-dt*(8+16*w2)))
    const h0=b.h,x0=b.x,y0=b.y;b.h+=b.turn*dt;const k=-RIDE.rear;b.x+=(Math.cos(b.h)-Math.cos(h0))*k+Math.cos(b.h)*b.v*dt;b.y+=(Math.sin(b.h)-Math.sin(h0))*k+Math.sin(b.h)*b.v*dt
    // ---- what was in the way
    const m=solid(),deep=wet();let gone=false;if(!deep)b.wet=false;if(w.inside(b.x,b.y)||deep){const undo=()=>{b.x=x0;b.y=y0;b.h=h0};undo();gone=true;if(deep&&(s||b.wet)){away();solid();if(w.inside(b.x,b.y)||!b.wet&&wet())undo()}}
    const c=Math.cos(b.h),q=Math.sin(b.h),got=gone?0:((b.x-x0)*c+(b.y-y0)*q)/dt,stuck=m>1e-3||gone
    if(stuck&&b.v>0){const lost=b.v-clamp(got,0,b.v);if(lost>.02){if(lost>2.2){b.hit=Math.min(1,lost/8);b.bang=Math.min(1,lost/8);nv=Math.min(2.7,1+lost*.24);b.v=0;b.turn*=.2;lv=0;b.cad=0}else b.v=Math.max(0,b.v-lost*Math.min(1,dt*60))}}else if(stuck&&b.v<0)b.v=0
    // wedged in: whoever has tried forwards and backwards in vain is put back to the last spot where there was room
    if(m<1e-3&&!gone){const l=free[0];if(!l||hyp(l[0]-b.x,l[1]-b.y)>1.2){free.unshift([b.x,b.y,b.h]);free.length=Math.min(free.length,3)}}
    if(hyp(b.x-ax,b.y-ay)>.15||Math.abs(b.h-ah)>.3){ax=b.x;ay=b.y;ah=b.h;tf=tb=0}else if(stuck){if(f>0)tf+=dt;else if(f<0)tb+=dt;if(tf>1&&tb>1){tf=tb=0;loose()}}
    // ---- each wheel on its own: up a kerb as fast as the tyre rolls over it, down by its own weight. A hop lifts the front wheel first
    const gf=b.gf=hf(),gr=b.gr=hr(),up=Math.max(.9,V*.6)*dt;let land=0;if(hop&&!b.air&&!jump&&b.v>-.1&&b.foot<.5){vf=2.35;zf+=.001;jump=.07}
    if(jump&&(jump-=dt)<=0){jump=0;vr=2.3;zr+=.001}
    if(zf<gf){if(gf-zf>.055&&!kf){kf=true;if(V>1.2){b.v*=V>3?.82:.7;b.thud=Math.max(b.thud,clamp(V/8,.2,1));b.jolt=.4}}zf=Math.min(gf,zf+up);vf=0}else{kf=false;if(zf>gf||vf>0){vf-=G*dt;zf+=vf*dt;if(zf<=gf){land=-vf;zf=gf;vf=0}}}
    if(zr<gr){if(gr-zr>.055&&!kr){kr=true;if(V>1.2){b.v*=.95;b.thud=Math.max(b.thud,clamp(V/11,.15,.8));b.jolt=.4}}zr=Math.min(gr,zr+up);vr=0}else{kr=false;if(zr>gr||vr>0){vr-=G*dt;zr+=vr*dt;if(zr<=gr){land=Math.max(land,-vr);zr=gr;vr=0}}}
    if(land>1){b.thud=Math.max(b.thud,clamp(land*.28,.2,.9));b.jolt=.4}b.jolt=Math.max(0,b.jolt-dt)
    b.g=(gf+gr)/2;b.z=(zf+zr)/2;b.air=zf>gf+.015&&zr>gr+.015
    // a wall: the back wheel comes up and drops again
    if(nv||b.nose>0){nv-=9*dt;b.nose+=nv*dt;if(b.nose<=0){if(nv<-1)b.thud=Math.max(b.thud,.3);b.nose=nv=0}}
    const rat=b.rough*Math.min(1,V/6)*.007,pt=Math.atan2(zf-zr,BASE)+rat*Math.sin(b.roll*31);b.pitch+=(pt-b.pitch)*(1-Math.exp(-dt*32))
    // ---- the rider's body
    const N=Math.abs(b.v);still=N<.3?still+dt:0;blk=stuck&&f>0&&N<.4?blk+dt:blk>0&&f>0&&N<.4?blk:0
    b.pad=near(b.pad,b.v<-.05?1:0,dt*6);b.foot=near(b.foot,b.pad>0||N<.3&&still>.12&&!(f>0&&blk<.4)?1:0,dt/.3);stand=run&&b.push&&b.v<9.4?Math.min(9,stand+dt):Math.max(0,stand-dt*1.5)
    const rise=b.foot>0?0:b.air?.7:b.jolt>0?.45:run&&b.push&&b.v<9.4&&stand<7?1:b.push&&b.v<2.4?.4:b.rough>.3&&!b.push&&N>2?.25:0;b.up+=(rise-b.up)*(1-Math.exp(-dt*(b.jolt>0||b.air?12:5)));if(b.foot>0)b.up=near(b.up,0,dt*4)
    b.slow=near(b.slow,b.up<.06&&b.foot<=0&&br>.25&&N>1.2?br:0,dt*4)
    // what one sees: the bar turns more when slow, and small corrections keep the balance
    b.tip=b.lean+wob*.018*Math.sin(clock*2.3-.6)+rat*.8*Math.sin(b.roll*23+1);const st=clamp(Math.atan(BASE*b.turn/Math.max(.9,N))*back,-.6,.6)*Math.min(1,N/.6)-inp*.5*(1-Math.min(1,N/.6));b.steer+=(st+wob*.05*n1-b.steer)*(1-Math.exp(-dt*14))
    b.roll+=b.v*dt;b.km+=N*dt;b.top=Math.max(b.top,b.v);b.vx=c*b.v;b.vy=q*b.v}
  return Object.assign(b,{place,step,solid})}
// ---------- what lies under a point: squares of 64 m are painted once on a small hidden picture. Red: how high (pavement 15 cm, ramps rise to it), green: water, blue: grass (full) or old stone paving (half)
export function makeUnder(D){
  const S=64,N=256,K=N/S,PX=new Map(),box=[],keep=new Map();let r=0,p=0
  for(let s=0;s<D.gk.length;s++){const k=D.gk[s],r0=r,p0=p;let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(let z=0;z<D.gr[s];z++){const n=D.gn[r++];if(!z)for(let j=0;j<n;j++){const x=D.gx[p+j],y=D.gy[p+j];if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}p+=n}
    if(k==1||k==2||k==10)continue;const a=[s,r0,p0],q=20*S;for(let i=Math.floor(x0/q);i<=x1/q;i++)for(let j=Math.floor(y0/q);j<=y1/q;j++){const c=i*4096+j;let l=PX.get(c);if(!l)PX.set(c,l=[]);l.push(a)}}
  // streets paved with stone, and the ramps at the crossings
  const RP=new Map();for(let i=0;i<D.rpx.length;i++){const x=D.rpx[i]/20,y=D.rpy[i]/20;for(let a=Math.floor((x-2.5)/S);a<=(x+2.5)/S;a++)for(let e=Math.floor((y-2.5)/S);e<=(y+2.5)/S;e++){const c=a*4096+e;let l=RP.get(c);if(!l)RP.set(c,l=[]);l.push(i)}}
  const ST=new Map();for(let i=0,q=0;i<D.ln.length;q+=D.ln[i++])if(D.lb[i]&8)for(let j=1;j<D.ln[i];j++){const o=[q+j-1,q+j].map(k=>[D.lx[k]/20,D.ly[k]/20,(D.lx[k]+D.lu[k])/20,(D.ly[k]+D.lv[k])/20]),g=[[o[0][0],o[0][1]],[o[1][0],o[1][1]],[o[1][2],o[1][3]],[o[0][2],o[0][3]]],X=g.map(p=>p[0]),Y=g.map(p=>p[1]);for(let a=Math.floor(Math.min(...X)/S);a<=Math.max(...X)/S;a++)for(let e=Math.floor(Math.min(...Y)/S);e<=Math.max(...Y)/S;e++){const c=a*4096+e;let l=ST.get(c);if(!l)ST.set(c,l=[]);l.push(g)}}
  const HP=new Map(),hm=D.kerbs;if(hm)for(let i=0;i<hm.mx.length;i++){const x=hm.mx[i]/20,y=hm.my[i]/20,w=hm.mw[i]/40+2.5;for(let a=Math.floor((x-w)/S);a<=(x+w)/S;a++)for(let e=Math.floor((y-w)/S);e<=(y+w)/S;e++){const c=a*4096+e;let l=HP.get(c);if(!l)HP.set(c,l=[]);l.push(i)}}
  const cv=document.createElement('canvas');cv.width=cv.height=N;const c=cv.getContext('2d',{willReadFrequently:true})
  const order=k=>k==0?0:k==3?1:k==9?3:2
  function make(i,j){const X=i*S,Y=j*S,l=(PX.get(i*4096+j)||[]).slice().sort((a,b)=>order(D.gk[a[0]])-order(D.gk[b[0]])||a[0]-b[0]);c.setTransform(1,0,0,1,0,0);c.fillStyle='#0f0';c.fillRect(0,0,N,N);let laid=false
    const stones=()=>{laid=true;c.fillStyle='#000080';for(const g of ST.get(i*4096+j)||[]){c.beginPath();for(const[x,y]of g)c.lineTo((x-X)*K,(y-Y)*K);c.closePath();c.fill()}}
    for(const[s,r0,p0]of l){const k=D.gk[s];if(k&&!laid)stones();c.beginPath();let q=p0;for(let z=0;z<D.gr[s];z++){const n=D.gn[r0+z];for(let h=0;h<n;h++){const x=(D.gx[q+h]/20-X)*K,y=(D.gy[q+h]/20-Y)*K;h?c.lineTo(x,y):c.moveTo(x,y)}c.closePath();q+=n}c.fillStyle=k==0?'#000':k==9?'#0f0':k==5||k==7?'#f0f':'#f00';c.fill('evenodd');if(k&&k!=9){c.strokeStyle=c.fillStyle;c.lineWidth=.8;c.stroke()}/* no cracks where two raised shapes meet */}if(!laid)stones()
    // speed humps: 9 cm high, round
    for(const n of HP.get(i*4096+j)||[]){const x=(hm.mx[n]/20-X)*K,y=(hm.my[n]/20-Y)*K,a=hm.ma[n]*Math.PI/32768,u=Math.cos(a)*K,v=Math.sin(a)*K,W=hm.mw[n]/20-.3,g=c.createLinearGradient(x+v*1.98,y-u*1.98,x-v*1.98,y+u*1.98);for(let t=0;t<=10;t++)g.addColorStop(t/10,`rgb(${Math.round(153*(1-(t/5-1)**2))},0,0)`);c.fillStyle=g;c.beginPath();for(const[p,q]of[[.3,-1.98],[W,-1.98],[W,1.98],[.3,1.98]])c.lineTo(x+u*p-v*q,y+v*p+u*q);c.closePath();c.fill()}
    for(const n of RP.get(i*4096+j)||[]){const x=(D.rpx[n]/20-X)*K,y=(D.rpy[n]/20-Y)*K,a=D.rpa[n]*Math.PI/128,u=Math.cos(a)*K,v=Math.sin(a)*K,g=c.createLinearGradient(x,y,x+u*1.7,y+v*1.7);g.addColorStop(0,'#140000');g.addColorStop(1,'#f00');c.fillStyle=g;c.beginPath();for(const[p,q]of[[-1,-.15],[1,-.15],[1,1.7],[-1,1.7]])c.lineTo(x+u*q+v*p,y+v*q-u*p);c.closePath();c.fill()}
    const d=c.getImageData(0,0,N,N).data,o=new Uint8Array(N*N*3);for(let z=0,w=0;z<d.length;z+=4){o[w++]=d[z];o[w++]=d[z+1];o[w++]=d[z+2]}return o}
  const R={h:0,wet:false,grass:0,stone:0}
  return{at(x,y){const i=Math.floor(x/S),j=Math.floor(y/S),k=i*4096+j;let t=keep.get(k);if(!t){if(keep.size>40)keep.delete(keep.keys().next().value);keep.set(k,t=make(i,j))}const q=(clamp((y/S-j)*N|0,0,N-1)*N+clamp((x/S-i)*N|0,0,N-1))*3;R.h=t[q]/255*.15;R.wet=t[q+1]>140;const e=t[q+2];R.grass=e>200?1:0;R.stone=e>90&&e<166?1:0;return R}}}
// ---------- sounds, made here: tyres and wind, old stone paving, the freewheel, the brake, a kerb, the gears, a bell, a thud
export function makeSound(){let C=null,out,tyre,tone,stones,stoneS,free,freeS,brk;
  const loop=(sec,fill,type,f,q)=>{const n=C.createBuffer(1,C.sampleRate*sec|0,C.sampleRate);fill(n.getChannelData(0),C.sampleRate);const s=C.createBufferSource(),t=C.createBiquadFilter(),g=C.createGain();s.buffer=n;s.loop=true;t.type=type;t.frequency.value=f;t.Q.value=q;g.gain.value=0;s.connect(t);t.connect(g);g.connect(out);s.start();return[s,t,g]}
  const start=()=>{if(C){if(C.state=='suspended')C.resume();return true}const A=window.AudioContext||window.webkitAudioContext;if(!A)return false;try{C=new A()}catch{return false}
    out=C.createGain();out.gain.value=.55;out.connect(C.destination)
    const hiss=k=>(d,r)=>{let q=0;for(let i=0;i<d.length;i++){q=q*k+(Math.random()*2-1)*(1-k);d[i]=q*(k>.5?2.2:1)}for(let i=0;i<2000;i++){const f=i/2000;d[i]=d[i]*f+d[d.length-2000+i]*(1-f)}}
    ;[,tone,tyre]=loop(2,hiss(.86),'bandpass',300,.5)
    // at five metres a second: 38 stones, 56 clicks of the freewheel
    ;[stoneS,,stones]=loop(1,(d,r)=>{for(let k=0;k<38;k++){const o=(k+(Math.random()-.5)*.5)/38*r|0,a=.5+.5*Math.random(),f=70+60*Math.random();for(let i=0;i<r*.03;i++){const j=(o+i+d.length)%d.length;d[j]+=a*Math.sin(i/r*6.283*f)*Math.exp(-i/r*140)+a*.25*(Math.random()*2-1)*Math.exp(-i/r*420)}}},'lowpass',900,.4)
    ;[freeS,,free]=loop(1,(d,r)=>{for(let k=0;k<56;k++){const o=k/56*r|0;for(let i=0;i<r*.006;i++)d[(o+i)%d.length]+=(k%2?.8:1)*Math.sin(i/r*6.283*3100)*Math.exp(-i/r*1100)}},'highpass',900,.5)
    ;[,,brk]=loop(1.5,hiss(.2),'bandpass',1500,1.4);return true}
  const knock=(f0,f1,len,vol)=>{if(!C||C.state!='running')return;const t=C.currentTime,o=C.createOscillator(),v=C.createGain();o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+len*.7);v.gain.setValueAtTime(vol,t);v.gain.exponentialRampToValueAtTime(.0008,t+len);o.connect(v);v.connect(out);o.start(t);o.stop(t+len+.03)}
  return{start,
    ring(){if(!start())return;const t=C.currentTime+.01;for(const w of[0,.16])for(const[f,g,l]of[[2140,.16,.9],[2163,.10,.9],[4310,.07,.5],[6520,.035,.25]]){const o=C.createOscillator(),v=C.createGain();o.frequency.value=f;v.gain.setValueAtTime(0,t+w);v.gain.linearRampToValueAtTime(g,t+w+.003);v.gain.exponentialRampToValueAtTime(.0004,t+w+l);o.connect(v);v.connect(out);o.start(t+w);o.stop(t+w+l+.02)}},
    bang(k){knock(130,48,.22,.5*k)},thud(k){knock(170,58,.11,.42*k);knock(520,160,.03,.10*k)},click(){knock(1500,900,.014,.05)},
    // b: the bicycle
    roll(b){if(!C||C.state!='running')return;const t=C.currentTime,v=Math.abs(b.v),a=Math.min(1,v/11),on=b.air?0:1,set=(p,x,k=.07)=>p.setTargetAtTime(x,t,k)
      set(tyre.gain,on*.013*Math.min(1,a*8)+.05*a*a+.10*on*a*a);set(tone.frequency,230+560*a,.1);const r=Math.max(.12,v/5);set(stoneS.playbackRate,r);set(stones.gain,on*b.rough*Math.min(1,v/3.5)*.20)
      set(freeS.playbackRate,r);set(free.gain,b.push||v<.4?0:.030*Math.min(1,.35+a),.025);set(brk.gain,b.brake*Math.min(1,v/4)*.035,.04)},
    stop(){if(C&&C.state=='running')for(const g of[tyre,stones,free,brk])g.gain.setTargetAtTime(0,C.currentTime,.08)}}}
