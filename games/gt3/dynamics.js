// SI units. Heading clockwise from north. Local u forward, v right.
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)), dt=1/180;
class Vehicle {
 constructor(x=0,y=0,h=0){
  Object.assign(this,{x,y,h,u:0,v:0,r:0,steer:0,gas:0,brake:0,z:0,pitch:0,roll:0,dz:0,dp:0,dr:0,slip:0});
  this.wheels=[1,-1].flatMap(a=>[-1,1].map(j=>({a,j,f:a>0?1.5232:-1.1968,b:j*.898,base:1280*9.81*(a>0?.22:.28),angle:0,bump:0,spin:0,travel:0})))
 }
 step(input,ground,slope){
  const {sin,cos,abs,atan2,tanh,max,min,sign}=Math;
  const mass=this.runningMass||this.spec?.mass||1280;
  let {u,v,r,h}=this,S=sin(h),C=cos(h),speed=abs(u),q=.6125*(this.spec?.aero||1)*max(0,u)**2;
  const setup=this.setup,wing=setup?(setup.wing-5)/4:0,damage=this.damage||0,draft=this.draft||0;
  const front=1.595*q*(1-.12*draft-.21*damage),rear=1.885*q*(1+.18*wing-.49*damage);

  let fx=-(this.spec?.drag||.628)*u*speed*(1+.105*wing+.22*damage-.29*draft),fy=-.85*v*abs(v),moment=0,Fz=front+rear,Mp=1.1968*rear-1.5232*front,Mr=0;
  // Centripetal acceleration of the road profile affects suspension compression.
  let gx=0,gy=0,progressScale=1;
  if(slope){
   let dh=h-slope.h,c=cos(dh),s=sin(dh);
   let norm=1/Math.hypot(1,slope.grade,slope.bank);
   gx=9.81*norm*(slope.bank*s-slope.grade*c);
   gy=9.81*norm*(slope.bank*c+slope.grade*s);
   Fz+=mass*(9.81*(norm-1)+slope.curve*(u*c-v*s)**2);
   progressScale=1/Math.hypot(1,slope.grade*c-slope.bank*s);
  }
  const analog=input.analog;
  let target=input.turn*(analog?.52:.018+.517/(1+(speed/9.8)**2));
  let rate=(analog?3.3:1.85/(1+speed*.047))*(target*this.steer<=0?1.6:1);
  this.steer+=clamp(target-this.steer,-rate*dt,rate*dt);
  if(Boolean(input.reverse)!==this.reversing)this.gas=0;
  this.reversing=Boolean(input.reverse);
  this.gas+=clamp(input.gas-this.gas,-dt*8,dt*4);
  this.brake+=clamp(input.brake-this.brake,-dt*10,dt*7);
  this.slip=0;this.dirt=false;
  // Total engine torque is unchanged. Transfer torque forward as the rear slips.
  const rearSlip=abs(v-1.1968*r)/max(5,speed);
  const frontShare=clamp(.36+1.4*rearSlip,.36,.49);
  // Cut torque at the top of sixth, then re-engage below the hysteresis band.
  const top=this.spec?.top||302;
  if(u*3.6>=top)this.limited=true;
  else if(u*3.6<top*.994||!input.gas)this.limited=false;
  const axleDrive=(this.limited?0:1)*(this.limp??1)*this.gas*min((this.spec?.power||385)*500/max(1,speed),this.spec?.force||6700)*(input.reverse?-.48:1);
  for(const w of this.wheels){
   let {a,j,f,b,base}=w;
   const road=ground(this.x+f*S+b*C,this.y+f*C-b*S);
   if(road.grass)this.dirt=true;
   let db=clamp((road.height-w.bump)*42,-1.2,1.2);w.bump+=db*dt;
   const travel=this.z-f*this.pitch-b*this.roll+w.bump;
   const rate=this.dz-f*this.dp-b*this.dr+db;
   w.travel=travel;
   let k=(a>0?119000:137000)*(setup?setup.spring/100:1);
   let load=max(0,base+k*travel+5100*rate+max(0,travel-.052)*440000);
   w.load=load;Fz-=load-base;Mp+=(load-base)*f;Mr+=(load-base)*b;
   // Ackermann, per-contact velocity and tire slip angle
   let t=Math.tan(this.steer);
   w.angle=a>0?Math.atan(t/(1-b*t/2.72)):0;
   let c=cos(w.angle),s=sin(w.angle),U=u-r*b,V=v+r*f;
   let long=U*c+V*s,lat=V*c-U*s;
   let alpha=atan2(lat,max(2.8,abs(long)));
   let cap=(w.flat?.27:1)*load*road.mu*clamp(1-.09*(load/3400-1),.72,1.1);
   let drive=axleDrive*(a>0?frontShare:1-frontShare);
   if(input.reverse&&u< -14)drive=0;
   let brake=this.brake*(this.fade??1)*12500*(a>0?(setup?setup.bias:.57):1-(setup?setup.bias:.57));
   if(setup){
    drive*=1-.24*damage;
    cap*=tireFactor(this,w,alpha,long,cap,drive,brake);
    const excess=Math.max(0,Math.max(drive,brake)-cap)/Math.max(200,cap);
    const assist=(drive>brake?setup.tc:setup.abs)/5;
    w.lock+=dt*18*(Math.min(1,excess)*(1-assist)*Math.min(1,Math.abs(long)/5)-w.lock);
    cap*=1-.26*w.lock;
   }
   // ABS / traction control limit demand. Combined forces share one friction circle.
   let demand=drive-clamp(long*48000,-brake,brake)-load*(w.flat?.34:road.grass?.106:.014)*tanh(long*3);
   const traction=setup?(drive>brake?setup.tc:setup.abs):4;
   const peak=cap*(1-traction*.01);
   let X=clamp(demand,-peak,peak);
   let Y=-cap*tanh(alpha*(a>0?11:13))*(1-.17*clamp((abs(alpha)-.15)/.36,0,1));
   // TC reserves contact-patch grip for cornering before applying power.
   if(drive>brake&&cap>0){
    const reserve=Math.sqrt(max(0,cap*cap-Y*Y));
    X-=sign(X)*max(0,abs(X)-reserve)*traction/5
   }
   let scale=min(1,cap/max(.001,Math.hypot(X,Y)));
   X*=scale;Y*=scale;
   let L=X*c-Y*s,T=Y*c+X*s;
   fx+=L;fy+=T;moment+=f*T-b*L;
   w.spin+=long*dt/.35*(1+(drive>brake?1:-1)*(w.lock||0));
   this.slip=max(this.slip,abs(alpha)*min(1,speed/6));
  }
  this.dz+=dt*Fz/mass;this.z+=dt*this.dz;
  this.dp+=dt*(Mp+.34*fx)/1810;this.pitch+=dt*this.dp;
  this.dr+=dt*(Mr+.34*fy-42000*this.roll)/610;this.roll+=dt*this.dr;
  // Limited stability assist, equivalent differential brake yaw moment.
  let desired=clamp(u*Math.tan(this.steer)/2.72,-1,1);
  let limit=(this.dirt?5.2:13.6+q*.0031)/max(speed,3);
  desired=clamp(desired,-limit,limit);
  if(speed>5)moment+=clamp(5200*(desired-r)+18000*v/speed*sign(u),-3200,3200);
  this.r+=dt*moment/1780;this.h+=this.r*dt;
  let rot=this.r*dt,uf=u+(fx/mass+gx)*dt,vf=v+(fy/mass+gy)*dt;
  this.u=uf*cos(rot)+vf*sin(rot);this.v=vf*cos(rot)-uf*sin(rot);
  if(!input.gas&&(input.brake||abs(gx)<.135)&&Math.hypot(this.u,this.v)<.035&&abs(this.r)<.05)this.u=this.v=this.r=0;
  this.x+=(S*uf*progressScale+C*vf)*dt;this.y+=(C*uf*progressScale-S*vf)*dt;
 }
}
if(typeof module!=='undefined')module.exports={Vehicle,dt}
