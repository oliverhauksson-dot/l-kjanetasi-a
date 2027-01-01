// Fixed-step race systems. No wall-clock timers in the offline simulation.
class Steward{
 constructor(c,litres,call){
  this.call=call;this.tank=litres;this.laps=[];this.best=[Infinity,Infinity,Infinity];
  this.passes=this.speed=this.used=this.penalty=this.warnings=this.out=this.stops=0;
  this.caution=this.safety=this.offence=this.nextYellow=this.pitTime=this.flash=0;
  this.fault='';this.lastGap=new Map();this.fuel(c,litres);this.repair(c)
 }
 fuel(c,n){
  c.fuel=n;
  c.runningMass=c.spec.mass+.745*n;
  for(const w of c.wheels)w.base=c.runningMass*9.81*(w.a>0?.22:.28)
 }
 repair(c){
  c.heat=84;c.brakeTemp=90;c.transmission=false;c.limp=1;c.fade=1;
  for(const w of c.wheels)w.flat=false;
  this.fault='';this.low=false;this.overheated=false;this.faded=false
 }
 service(c){
  this.stops++;this.repair(c);this.fuel(c,this.tank)
 }
 charge(s,n,reason){
  if(!field)return;
  this.penalty+=n;field.player.penalty=this.penalty;
  this.notice=reason+'  +'+n+' s';this.flash=s.t+5;
  this.call(reason+'. '+n+' second penalty.',true)
 }
 yellow(s,major){
  if(!field||s.t<this.nextYellow&&(!major||this.safety>s.t))return;
  this.caution=s.t+(major?23:10);this.nextYellow=this.caution+16;
  if(major){
   this.safety=this.caution;this.safetyS=Math.max(...field.cars.filter(o=>!o.finish).map(o=>o.s))+45;
   this.call('Safety car deployed. Slow down. No overtaking.',true)
  }else this.call('Yellow flag. No overtaking.',true)
 }
 crash(c,s,force){
  // A broken car is slower, but it always gets home.
  if(force>=13)this.yellow(s,force>=20);
  if(c.damage>.55&&force>9)c.transmission=true;
  if((force>=19||c.damage>.9)&&!c.wheels.some(w=>w.flat))c.wheels[c.v<0?2:3].flat=true;
 }
 step(c,s,input,b,lane){
  const v=Math.abs(c.u),power=c.gas;
  this.speed=Math.max(this.speed,v*3.6);
  const burn=Math.min(c.fuel,dt*(.00055+power*(.023+.00054*v)*(c.spec.power/385)));
  this.used+=burn;this.fuel(c,c.fuel-burn);
  if(!this.low&&c.fuel<3){this.low=true;this.call('Low fuel. Box this lap.',true)}
  c.heat+=dt*((78+power*44+c.damage*20-v*.37)-c.heat)/23;
  c.brakeTemp+=dt*(c.brake*v*2.03-(c.brakeTemp-55)*(.027+.00056*v+.045*s.rain));
  c.fade=1-.45*clamp((c.brakeTemp-580)/290,0,1);
  c.limp=(c.transmission?.8:1)*(1-.35*clamp((c.heat-113)/22,0,1));
  if(c.transmission&&s.t%3.8<.25)c.limp=.4;
  for(const w of c.wheels)if(w.wear>.985)w.flat=true;
  const flat=c.wheels.some(w=>w.flat);
  let issue=!c.fuel?'Out of fuel':flat?'Puncture':c.heat>115?'Engine overheating':c.transmission?'Gearbox damage':c.fade<.97?'Brake fade':'';
  if(issue&&issue!==this.fault)this.call(issue+'. '+(!c.fuel?'Press R to restart.':'Box for service.'),true);
  this.fault=issue;
  if(!c.fuel)input={...input,gas:0};
  if(!field)return input;
  if(lane&&v>17.25){
   this.pitTime+=dt;
   if(this.pitTime>.45&&!this.speeding){this.charge(s,5,'Pit speeding');this.speeding=true}
  }else this.pitTime=0;
  if(!lane)this.speeding=false;
  if(!lane&&Math.abs(b)>8.05&&v>7){
   this.out+=dt;
   if(this.out>=.4&&!this.warned){
    this.warned=true;this.warnings++;
    if(this.warnings%3===0)this.charge(s,3,'Track limits');
    else this.call('Track limits. Warning '+this.warnings%3+' of three.',true)
   }
   if(this.out>1.05&&v>21&&!this.cut&&Math.abs(b)>9.1&&track[near].h!==track[wrap(near+15)].h){
    let turn=Math.sin(track[wrap(near+15)].h-track[near].h);
    if(turn*b>.55){this.cut=true;this.charge(s,5,'Corner cut')}
   }
  }else{this.out=0;this.cut=this.warned=false}
  if(s.t< this.safety)this.safetyS+=dt*24;
  field.yellow=this.caution>s.t;field.safety=field.yellow&&s.t<this.safety?this.safetyS:null;
  if(field.yellow){
   let cap=field.safety===null?37:24;
   if(field.safety!==null&&field.safety-field.player.s<13)cap=18;
   if(v>cap)input={...input,gas:0,brake:Math.max(input.brake,Math.min(.53,(v-cap)*.1))};
  }else if(this.caution){this.caution=this.safety=0;this.call('Green flag. Back to racing.',true)}
  if(Math.floor(s.t*10)!==Math.floor((s.t-dt)*10)){
   for(const o of field.bots){
    if(o.finish)continue;
    const gap=o.s-field.player.s,last=this.lastGap.get(o.id);
    if(gap>2)this.lastGap.set(o.id,true);
    if(gap< -2){
     if(last&&s.t>1){
      if(field.yellow&&!o.mistake&&o.v>10&&!(o.b>6))this.charge(s,5,'Pass under yellow'); // Not for a car on its way through the pit lane.
      else this.passes++
     }
     this.lastGap.set(o.id,false)
    }
    if(o.mistake>.8&&Math.abs(separation(o.s,field.player.s))<150)this.yellow(s,false)
   }
  }
  return input
 }
 lap(result){
  this.laps.push(result);
  result.splits.forEach((v,i)=>this.best[i]=Math.min(this.best[i],v))
 }
}
function raceReport(){
 const r=weekend.director,c=car;
 const rows=[['Top speed',Math.round(r.speed)+' km/h'],['Overtakes',r.passes],['Fuel used',r.used.toFixed(1)+' L'],['Tyre wear',Math.round(Math.max(...c.wheels.map(w=>w.wear))*100)+'%'],['Pit stops',r.stops],['Penalties','+'+r.penalty+' s']];
 $('report').innerHTML='<div class="metrics">'+rows.map(([k,v])=>'<div><small>'+k+'</small>'+v+'</div>').join('')+'</div><table><tr><th>Lap</th><th>S1</th><th>S2</th><th>S3</th><th>Total</th></tr>'+r.laps.map((l,i)=>'<tr><td>'+(i+1)+'</td>'+l.splits.map((v,k)=>'<td style="color:'+(v===r.best[k]?'#c5fa49':'inherit')+'">'+v.toFixed(2)+'</td>').join('')+'<td>'+time(l.time)+'</td></tr>').join('')+'</table>'
}
