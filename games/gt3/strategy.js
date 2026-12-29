const tires={
 Soft:{grip:1.044,life:640,ideal:91},Medium:{grip:1,life:1020,ideal:86},
 Hard:{grip:.974,life:1550,ideal:90},Wet:{grip:.89,life:740,ideal:66}
};
function fitTires(c,name){
 c.compound=name;
 for(let w of c.wheels){w.temp=tires[name].ideal-13;w.wear=0;w.lock=0}
}
function tuneVehicle(c,config){
 c.setup=config;c.damage=0;c.wet=0;c.draft=0;c.impact=0;c.rubber=0;
 fitTires(c,config.compound)
}
function tireFactor(c,w,alpha,long,cap,drive,brake){
 const tire=tires[c.compound],speed=Math.abs(long),wet=c.surfaceWater??c.wet,isWet=c.compound==='Wet';
 const energy=Math.min(2.4,Math.abs(alpha)*5+Math.min(1,(drive+brake)/Math.max(50,cap))*.42+w.lock*.7);
 const target=29+Math.min(40,speed*.85)+energy*54-wet*20+(isWet?25:0);
 w.temp+=dt*(target-w.temp)/18;
 w.wear=Math.min(1,w.wear+dt*Math.min(1.5,speed/40)*(.51+energy)*(isWet&&!wet?2:1)/tire.life);
 const thermal=clamp(1-Math.max(0,Math.abs(w.temp-tire.ideal)-14)*.003,.71,1);
 const water=isWet?1-.05*wet:1-wet*(.265+.0017*speed);
 return tire.grip*water*thermal*(1-.34*w.wear*w.wear)*(1+c.rubber*.026*(1-2*wet))
}
function inServiceLane(n,b){return b>=8.2&&b<14.6&&(n>N-196||n<116)}
function draftAt(self,cars){
 if(self.v<12)return 0;
 let bestWake=0;
 for(let o of cars){
  if(o===self||o.finish||o.v<14)continue;
  const d=separation(o.s,self.s);
  if(d>1&&d<55)bestWake=Math.max(bestWake,clamp(1-Math.abs(o.b-self.b)/(2.15+d*.021),0,1)*clamp((55-d)/46,0,1))
 }
 return bestWake
}
function climate(weather,time,t){
 let rain=weather==='Rain'?1:weather==='Changing'?clamp(.53-.75*Math.cos(t*.032),0,1):0;
 let sun=time==='Night'?0:time==='Day'?1:time==='Day cycle'?.5+.5*Math.cos(t/52):.35;
 return {rain,sun}
}
