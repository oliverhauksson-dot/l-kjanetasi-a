// Combustion pulses drive two unequal exhaust banks and an intake resonator.
// Shared by the worklet and the offline AI loop renderer.
class V12{
 constructor(rate){
  this.rate=rate;this.rpm=970;this.seed=713;this.pipes=new Float32Array(16384);
  this.phase=this.head=this.cylinder=this.gas=this.cabin=this.surge=this.pop=this.after=this.next=this.hold=0;
  this.cut=this.blip=this.over=this.relief=this.boost=this.air=this.crackle=this.rasp=0;
  this.port=this.body=this.dc=this.low=this.dark=this.noise=this.wander=this.boom=this.mouth=0;
  this.amp=[1,.83,1.14,.91,.75,1.1,.92,1.21,.97,.79,1.14,.91,1.16,.72,.9,1.02];
  this.command={gear:0,gas:0,rpm:970}
 }
 random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/2147483648-1}
 set(c){
  const old=this.command;
  if(c.gear&&old.gear&&c.gear!==old.gear){
   if(c.gear>old.gear){this.cut=.085;this.pop=.87}else this.blip=.116
  }
  if(c.gas>.6&&old.gas<.6)this.surge=.79;
  if(old.gas>.6&&c.gas<=.6&&this.rpm>3300){
   this.after=.49;this.next=.048;this.relief=this.boost;this.pop=.91
  }
  this.command=c
 }
 fill(out){
  const sr=this.rate,dt=1/sr,c=this.command,p=this.pipes,turbo=c.model==='aero',bright=c.model==='vela';
  const length=turbo?1.28:bright?.78:1,red=c.redline||(turbo?6750:bright?9400:8550);
  const tap=x=>Math.round(sr*x*length),a=tap(.00383),b=tap(.00521),d=tap(.00835),e=tap(.0278),f=tap(.0463);
  const ring=2*Math.sin(Math.PI*(turbo?106:bright?183:141)/sr);
  for(let i=0;i<out.length;i++){
   this.hold-=dt;
   if(c.limiter&&this.hold<=0){this.hold=.112+.012*this.random();this.pop=.48}
   const cut=c.limiter&&this.hold>.057;
   const throttle=cut||this.cut>0?.01:this.blip>0?.88:c.gas;
   let target=Math.min(red,c.rpm+(this.blip>0?540*this.blip/.116:0))*(cut?.945:1);
   this.rpm+=(target-this.rpm)*dt*(c.limiter?47:this.cut>0?34:18);
   this.gas+=(throttle-this.gas)*dt*59;
   this.cabin+=((c.cockpit?1:0)-this.cabin)*dt*15;
   const n=this.random(),load=this.gas,rev=this.rpm/red;
   this.air+=(n-this.air)*dt*6700;this.noise+=(n-this.noise)*dt*1570;
   this.wander+=(n-this.wander)*dt*62;
   this.phase+=this.rpm/60*(turbo?8:6)*dt*(1+this.wander*.095+this.noise*.025);
   if(this.phase>=1){
    this.phase-=1;this.cylinder=(this.cylinder+1)%(turbo?16:12);
    const bank=this.cylinder%2?1:-1;
    const burn=this.amp[this.cylinder]*(1+this.random()*(.32-.13*load))*(cut?.03:.2+.95*load);
    this.port+=burn*(bank>0?1:.67);
    this.body+=burn*bank*(turbo?.98:.68);
    this.rasp+=burn*this.random()*.77
   }
   this.port*=1-dt*(2900+2900*rev);this.body*=1-dt*1190;this.rasp*=1-dt*1970;
   if(this.after>0&&this.next<=0){this.pop=(.59+.37*this.random())*(.56+this.after);this.next=.126+.067*this.random()}
   this.cut-=dt;this.blip-=dt;this.next-=dt;this.after-=dt;
   this.surge*=1-8*dt;this.relief*=1-dt*6;
   this.boost+=(load*rev-this.boost)*dt*5;
   const bark=this.pop*(.82*this.air+.31*n+1.3*this.noise);
   this.pop*=1-48*dt;
   // Low resonant manifold, fed by fluctuating air and individual firing events.
   this.mouth+=ring*(this.rasp+1.6*this.noise+.35*this.body-this.boom-.52*this.mouth);
   this.boom+=ring*this.mouth;
   const induction=this.surge*(this.noise+.51*this.air)+this.noise*(.45+load*.76);
   const intake=turbo?(.19*this.boost+.87*this.relief)*(this.air-this.noise):0;
   let source=this.port*(bright?1.18:turbo?.73:.91)+this.body*.64+this.rasp*.45+
    this.air*(.12+.39*load+.61*this.port)+induction+intake+bark+this.boom*.61;
   const h=this.head;
   const pressure=source+.37*p[(h-a)&16383]-.21*p[(h-b)&16383]+.21*p[(h-d)&16383];
   p[h]=pressure;this.head=(h+1)&16383;
   const mix=pressure+.165*p[(h-e)&16383]+.102*p[(h-f)&16383];
   this.dc+=(mix-this.dc)*dt*265;
   const x=mix-this.dc;
   this.low+=(x-this.low)*dt*1640;
   this.crackle+=(x-this.crackle)*Math.min(.85,dt*(bright?17500:turbo?9500:13900));
   const dry=this.crackle*(bright?1.1:.89)+this.low*(bright?.82:turbo?1.9:1.38);
   this.dark+=(dry-this.dark)*dt*4220;
   const val=(dry+.76*this.cabin*(this.dark-dry))*(.62+.36*load+.6*this.pop);
   out[i]=c.trackside?0:.77*val/(.89+Math.abs(val))
  }
 }
}
if(typeof module!=='undefined')module.exports=V12;else globalThis.V12=V12 // For motor.js, which runs beside the page.
