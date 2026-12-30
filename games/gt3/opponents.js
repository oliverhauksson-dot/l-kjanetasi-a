// The seed belongs to the whole event, including the grid preview.
const firstNames='Aron Sóley Mateo Priya Luka Hanna Elias Minji Noah Amara Kai Leif Lucía Zane Ada Victor Sofia Jin Inês Hugo Léo Talia Diego Iris Emil Alva Omar Rafael Maya Ren Elena Oli Anya Leo Aiko Felix Íris Einar Noor Luca Freyja Sora Lin Samira Jules Kári Zoe Nico Alex Ava Mila Ivo Mira Theo Clara Yusuf Isa Anton Nia Erik Bianca Finn Dani Mikkel'.split(' ');
const surnames='Vega Park Olsen Jónsson Yamada Carter Santos Jensen Rossi Berg Khan Martins Müller Nguyen Cruz Singh Andersson Chen Laurent Reed Bianchi Silva Taylor Lee Kowalski García Ahmed Eriksen Brooks Ito Costa Kim Fischer Torres Reyes Diaz Lind Hansen Walsh Ortiz Nakamura Weber Clarke Bae Petrova Tran Marino Ellis Lund Lima Moreau Jensen Lundqvist'.split(' ');
const profiles=[
 ['Elite',1.045,1,8.35,-.86],['Pro',1.032,3,8.54,.52],['Sport',1.019,5,8.15,1.13],
 ['Club',1.006,6,8.3,-1.22],['Amateur',.984,9,7.95,.32],['Rookie',.955,12,7.8,-.68],['Novice',.93,16,7.51,1.27]
];
function drawGrid(seed){
 let state=seed>>>0;
 function rng(){
  state=(state+0x6D2B79F5)>>>0;
  let t=Math.imul(state^(state>>>15),1|state);
  t^=t+Math.imul(t^(t>>>7),61|t);
  return ((t^(t>>>14))>>>0)/4294967296
 }
 function shuffle(a){
  a=a.slice();
  for(let i=a.length-1;i>0;i--){let j=Math.floor(rng()*(i+1));[a[j],a[i]]=[a[i],a[j]]}
  return a
 }
 const names=shuffle(firstNames),last=shuffle(surnames),styles=shuffle(profiles);
 const colors=shuffle([0xffab22,0x1ec6a2,0xec3456,0x4585fa,0xf0f2fd,0xee5ac2,0x80e02d]);
 const fleet=shuffle(['gt3','vela','aero','gt3','vela','aero',['gt3','vela','aero'][seed%3]]);
 return shuffle([0,1,2,3,4,5,6,7]).map((id,slot)=>{
  let start={id,slot,s:-4-slot*6,b:slot%2?2.85:-2.85};
  if(id===7)return {...start,name:'You',skill:'Player'};
  const [skill,base,early,power,line]=styles[id];
  // Independent qualifying form, launches, brake points and throttle confidence.
  return {...start,model:fleet[id],name:names[id]+' '+last[id],skill,color:colors[id],base,
   form:base*(.938+.124*rng()),early:Math.max(0,early+9*rng()-4),
   power:power+.94*(rng()-.5),line:line+.6*(rng()-.5),
   wait:.13+.26*rng()+(1.05-base)*.88}
 })
}
const separation=(a,b)=>{let d=(a-b)%lengthM;return d>lengthM/2?d-lengthM:d< -lengthM/2?d+lengthM:d};
function station(m){
 let t=m/interval,k=Math.floor(t),p=track[wrap(k)],q=track[wrap(k+1)],f=t-k;
 let h=p.h+Math.atan2(Math.sin(q.h-p.h),Math.cos(q.h-p.h))*f;
 return {x:p.x+(q.x-p.x)*f,y:p.y+(q.y-p.y)*f,z:p.z+(q.z-p.z)*f,h,bank:p.bank+(q.bank-p.bank)*f,grade:(q.z-p.z)/interval}
}
function place(s,b){
 let p=station(s);p.x+=b*Math.cos(p.h);p.y-=b*Math.sin(p.h);p.z-=p.bank*b;return p
}
// Drivers plan a line and a braking envelope once per lap, not per frame.
function sampleLine(values,s){
 const f=s/interval,i=Math.floor(f);
 return values[wrap(i)]+(values[wrap(i+1)]-values[wrap(i)])*(f-i)
}
function planLap(bot,lap,seed){
 let state=(seed+7919*bot.id+lap*104729)>>>0;
 function variation(){state=(Math.imul(1664525,state)+1013904223)>>>0;return state/2147483648-1}
 const line=new Float32Array(N),speed=new Float32Array(N).fill((bot.model==="aero"?94:bot.model==="vela"?90:84)*Math.min(1,bot.pace+.09));
 const smooth=t=>t*t*(3-2*t);
 const error=clamp(1.15-bot.base,.07,.42);
 const confidence=1+.016*variation();
 for(let [n,r,len] of corners){
  const sign=Math.sign(r),span=Math.round(len/interval);
  let apex=.5+.065*bot.line+.07*variation();
  let entry=2.95+.58*variation(),cut=4.5-.55*bot.early/32+variation()*error*2;
  let exit=3.15+.65*variation(),minimum=bendSpeed(Math.abs(r))*bot.pace*confidence*(1+variation()*(.026+.12*error));
  const shift=Math.round((bot.line*3+variation()*error*14)/interval);
  for(let j=-54;j<=span+54;j++){
   let f=j/span,k=wrap(n+j+shift),b;
   if(j<0)b=-entry*smooth(1+j/54);
   else if(j>span)b=-exit*smooth(1-(j-span)/54);
   else b=f<apex?-entry+(entry+cut)*smooth(f/apex):cut-(exit+cut)*smooth((f-apex)/(1-apex));
   line[k]+=sign*b;
   if(j>=0&&j<=span){
    // Trail off the brake towards the apex and feed the throttle back in.
    const v=minimum*(1+.35*(f-apex)**2);
    speed[wrap(n+j)]=Math.min(speed[wrap(n+j)],v)
   }
  }
 }
 for(let i=0;i<N;i++)line[i]=clamp(line[i]+bot.line*.36,-4.85,4.85);
 for(let pass=0;pass<8;pass++){
  let old=line.slice();
  for(let i=0;i<N;i++)line[i]=(old[wrap(i-4)]+old[i]+old[wrap(i+4)])/3
 }
 for(let i=N*2-1;i>=0;i--){
  let k=wrap(i),q=wrap(i+1),braking=11.3-bot.early*.103;
  speed[k]=Math.min(speed[k],Math.sqrt(speed[q]**2+2*interval*braking+19.62*(track[q].z-track[k].z)))
 }
 // A driver can miss one braking point and run wide on this lap.
 bot.miss=variation()<(.08+error*1.5)?corners[Math.floor((variation()+1)*.499*corners.length)]:null;
 bot.path=line;bot.speeds=speed;bot.lap=lap
}
class Field{
 constructor(level,laps,guide,seed=Math.floor(Math.random()*4294967296),lineup=null){
  this.seed=seed;
  this.laps=laps;this.length=laps*lengthM;this.guide=guide;this.time=0;
  const grid=lineup||drawGrid(seed);
  this.bots=grid.filter(p=>p.id!==7).sort((a,b)=>a.id-b.id).map(p=>({
   ...p,pace:level*p.form*(p.model==="vela"?1.022:p.model==="aero"?.984:1),startB:p.b,v:0,finish:0,swerve:0,
   braking:false,accel:0,sideAccel:0,roll:0,pitch:0,steer:0,spin:0,pass:null,clearTime:0
  }));
  for(let bot of this.bots)planLap(bot,0,seed);
  this.player={...grid.find(c=>c.id===7),v:0,finish:0};this.cars=[...this.bots,this.player]
 }
 order(){
  return this.cars.slice().sort((a,b)=>a.finish&&b.finish?(a.finish+(a.penalty||0))-(b.finish+(b.penalty||0)):a.finish?-1:b.finish?1:b.s-a.s)
 }
 advance(s,b,v){
  this.time+=dt;
  let self=this.player;self.s=s;self.b=b;self.v=v;
  for(let bot of this.bots){
   if(bot.finish||this.time<bot.wait)continue;
   const lap=Math.max(0,Math.floor(bot.s/lengthM));
   if(lap!==bot.lap)planLap(bot,lap,this.seed);
   const v=bot.v,n=wrap(Math.floor(bot.s/interval)),p=track[n];
   const ahead=track[wrap(n+3)],behind=track[wrap(n-3)];
   const curvature=Math.sin(ahead.h-behind.h)/(6*interval);
   let target=sampleLine(bot.speeds,bot.s+v*.14+bot.early*.18);
   let lane=sampleLine(bot.path,bot.s+v*.44);
   const wet=this.wet||0;
   if(this.career&&!self.finish&&Math.abs(bot.s-self.s)<24&&v>9){
    bot.battle=(bot.battle||0)+dt;
    if(!this.yellow&&bot.s>self.s+6&&!bot.pass)lane+=clamp(self.b-lane,-1,1)*bot.intensity*1.25
   }
   target*=1-.20*wet;
   bot.mistake=0;
   if(bot.miss){
    let [entry,r,len]=bot.miss;
    const d=separation(bot.s,entry*interval)-len*.37;
    bot.mistake=Math.max(0,1-Math.abs(d)/57);
    lane-=Math.sign(r)*bot.mistake*4.2;
    if(d>0)target*=1-.33*bot.mistake;
   }
   if(this.yellow){
    target=Math.min(target,this.safety==null?36:23.7);
    if(this.safety!=null&&this.safety-bot.s<14)target=Math.min(target,18);
    bot.pass=null
   }
   const launch=clamp((bot.s-16)/105,0,1);
   lane=lane*launch+bot.startB*(1-launch);
   let leader=null,gap=100;
   // Select a gap based on closing speed and the room on both sides.
   for(let other of this.cars){
    if(other===bot||other.finish)continue;
    let d=separation(other.s,bot.s);
    if(d>0&&d<gap&&Math.abs(other.b-bot.b)<2.39){leader=other;gap=d}
   }
   if(bot.pass){
    let d=separation(bot.pass.s,bot.s);
    if(d< -8||d>55||bot.pass.finish||this.time>bot.until){
     bot.pass=null;bot.clearTime=this.time+.55
    }
   }
   if(!this.yellow&&!bot.pass&&leader&&this.time>1.2&&this.time>bot.clearTime&&gap<clamp(v*.65+(v-leader.v)*2,13,46)&&target>leader.v+.6-(leader===self?(bot.intensity||0)*.48:0)){
    let chosen=0,score=-Infinity;
    for(let side of [-1,1]){
     let dest=leader.b+side*3.25;
     if(Math.abs(dest)>5.3)continue;
     let merit=-Math.abs(lane-dest)+side*bot.line*.43;
     for(let car of this.cars){
      if(car===bot||car===leader||car.finish)continue;
      let d=separation(car.s,bot.s);
      if(d> -10&&d<gap+9&&Math.abs(car.b-dest)<2.6)merit-=30
     }
     if(merit>score){chosen=side;score=merit}
    }
    if(chosen&&score> -20){bot.pass=leader;bot.side=chosen;bot.until=this.time+5.5}
   }
   if(bot.pass){
    let desired=bot.pass.b+bot.side*3.22;
    lane=bot.side>0?Math.max(lane,desired):Math.min(lane,desired)
   }
   if(leader){
    let closing=v-leader.v;
    // Leave enough room to steer around a stalled car, even from a standing start.
    if(leader.v<2&&gap<15&&this.time>.62){
     let side=leader.b>0?-1:1;
     lane=leader.b+side*3.45
    }
    let safe=5.3+v*(bot.pass?.1:.24);
    if(gap<safe+Math.max(0,closing)*1.85){
     let follow=leader.v+(gap-safe)*.74;
     if(leader.v<2&&gap>4.93&&this.time>1.15)follow=Math.max(follow,1.5);
     target=Math.min(target,Math.max(0,follow))
    }
   }
   const stationary=separation(self.s,bot.s);
   if(!self.finish&&self.v<1&&stationary<Math.max(26,v*1.6)&&stationary> -7&&this.time>.62){
    const side=self.b<0?1:-1;
    if(side*(lane-self.b)<3.2)lane=self.b+3.2*side;
   }
   // Use a staggered box per driver, then blend back onto the straight.
   const toLine=bot.boxLap*lengthM-bot.s;
   const pitting=bot.boxLap<this.laps&&toLine<720&&toLine>=-230;
   if(pitting){
    const box=toLine-94-bot.id*12;
    const entry=clamp((390-toLine)/160,0,1),exit=clamp((230+toLine)/160,0,1);
    lane+=(11.2-lane)*entry*exit;
    target=Math.min(target,Math.sqrt(16**2+17*Math.max(0,toLine-405)));
    if(!bot.serviced){
     target=Math.min(target,Math.sqrt(12*Math.max(0,box)));
     if(box<1.4){
      target=0;
      if(v<.5){
       bot.hold=(bot.hold||0)+dt;
       if(bot.hold>=5+bot.id*.32){bot.serviced=true;bot.hold=0;bot.stops=(bot.stops||0)+1}
      }
     }
    }
    bot.pass=null
   }else if(toLine< -230){bot.boxLap+=bot.stint;bot.serviced=false}
   let minB=-5.28,maxB=pitting?12:5.28;
   for(let other of this.cars){
    if(other===bot||other.finish)continue;
    let d=separation(other.s,bot.s);
    if(Math.abs(d)>5.02+Math.max(0,Math.sign(d)*(v-other.v))*.18)continue;
    if(other.b>bot.b)maxB=Math.min(maxB,other.b-2.45);
    else minB=Math.max(minB,other.b+2.45)
   }
   lane=minB<=maxB?clamp(lane,minB,maxB):bot.b;
   // Damped lateral response. Tire load in a corner reduces room for a lane change.
   const lateral=v*v*curvature;
   const limit=clamp(8.6-Math.abs(lateral)*.36,3.8,8.6);
   // Allow a short low-speed recovery arc if spacing protection has stopped forward travel.
   const creep=leader&&leader.v<1&&gap<7&&this.time>1.6?.95:0;
   const lateralLimit=Math.min(4.9,Math.max(creep,v*.48));
   const aim=clamp((lane-bot.b)*2.2,-lateralLimit,lateralLimit);
   const want=clamp((aim-bot.swerve)*4.6,-limit,limit);
   bot.sideAccel+=clamp(want-bot.sideAccel,-45*dt,45*dt);
   bot.swerve+=bot.sideAccel*dt;
   let next=clamp(bot.b+bot.swerve*dt,-5.55,pitting||bot.b>5.55?12:5.55);
   let slope=(ahead.z-behind.z)/(6*interval);
   let wake=typeof draftAt==="function"?draftAt(bot,this.cars):0;
   let power=Math.min(bot.power,(bot.model==="aero"?425:bot.model==="vela"?394:297)/Math.max(1,v))-(bot.model==="aero"?.00036:.00049)*v*v*(1-.29*wake)-9.81*slope;
   let demand=clamp((target-v)*3.4,-13.2,power);
   bot.accel+=clamp(demand-bot.accel,-39*dt,26*dt);
   bot.v=Math.max(0,v+bot.accel*dt);
   let advance=dt*bot.v/Math.max(.9,1-curvature*next);
   // Last-resort spacing when another driver cuts in or stops.
   for(let other of this.cars){
    if(other===bot||other.finish)continue;
    let d=separation(other.s,bot.s);
    if(Math.abs(d)<5.1&&Math.abs(next-other.b)<2.19&&Math.abs(next-other.b)<Math.abs(bot.b-other.b)){
     next=bot.b;bot.swerve=0;bot.sideAccel=0
    }
    if(d>0&&d<5.1+advance&&Math.abs(next-other.b)<2.19){
     advance=Math.min(advance,Math.max(0,d-4.92));bot.v=Math.min(bot.v,Math.max(0,other.v))
    }
   }
   bot.b=next;bot.s+=advance;bot.spin+=dt*bot.v/.35;
   // After a crash the car shakes and comes straight again.
   if(bot.twist||bot.yaw){bot.twist=(bot.twist||0)*(1-9*dt)-60*(bot.yaw||0)*dt;bot.yaw=(bot.yaw||0)+bot.twist*dt}
   bot.braking=bot.accel<(bot.braking?-.6:-1.8);
   bot.roll+=dt*6*(clamp((lateral+bot.sideAccel)*.00165,-.037,.037)-bot.roll);
   bot.pitch+=dt*7*(bot.accel*.00138-bot.pitch);
   bot.steer+=dt*9*(Math.atan(2.72*(curvature+bot.sideAccel/Math.max(110,v*v)))-bot.steer);
   if(bot.s>=this.length)bot.finish=this.time
  }
  if(s>=this.length&&!self.finish)self.finish=this.time
 }
}
