function raceSpotter(call){
 let side='',clearAt=0,rank=field?field.order().indexOf(field.player)+1:0,next=1,dirty=0,tip=0,alert=0;
 const pick=(...lines)=>lines[Math.floor(Math.random()*lines.length)];
 const notes=['Brake in a straight line. Ease off as you turn in.','Keep it tidy on the exit. Use the width of the track.','Eyes up. Look through the corner to the exit.','Feed the power in as you unwind the wheel.'];
 return (s,b)=>{
  let t=s.t,left=false,right=false,hazard=false;
  if(field)for(const bot of field.bots){
   if(bot.finish)continue;
   const d=separation(bot.s,field.player.s);
   if(bot.mistake>.65&&d>8&&d<80)hazard=true;
   if(Math.abs(d)>4.8||Math.abs(bot.b-b)>7)continue;
   if(bot.b<b)left=true;else right=true
  }
  const overlap=left&&right?'both':left?'left':right?'right':'';
  if(overlap)clearAt=t+.85;
  if(overlap!==side&&t>.45&&(overlap||t>clearAt)){
   const msg=overlap==='both'?'Three wide. Hold the middle.':overlap?
    pick('Car '+overlap+'.','On your '+overlap+'.','Watch your '+overlap+'.'):
    side==='both'?'Both sides clear.':pick('Clear on the '+side+'.','You’ve got room now.','All yours. Back on line.');
   side=overlap;call(msg,true);next=t+4;return
  }
  if(side||s.queued)return;
  if(hazard&&t>alert){call('Careful. Car out of shape ahead.',true);alert=t+12;return}
  if(car.dirt&&t>dirty&&car.u>9){call('Off track. Check traffic before you rejoin.',true);dirty=t+16;return}
  if(t<next||car.u<5||car.dirt)return;
  let msg;
  if(next===1)msg=s.rain>.1?'Wet track. Stay off the painted kerbs.':field?
    pick('Cold tyres. Leave some room into turn one.','Let’s settle in. Watch the pack into the first turn.'):
    timer.best?'You’ve got a time to beat. Build up the pace.':'Let’s get a clean lap in. Build some tyre temperature.';
  if(field){
   const order=field.order(),i=order.indexOf(field.player),ahead=order[i-1],behind=order[i+1];
   if(!msg&&rank!==i+1)msg=(rank>i+1?pick('Nice pass. ','Good move. '):'Stay with them. ')+(i?'You’re P'+(i+1)+'.':'You’re leading.');
   rank=i+1;
   if(!msg&&behind&&field.player.s-behind.s<14)msg=pick('Pressure from behind. Cover the inside.','They’re right on your gearbox.');
   if(!msg&&car.draft>.08)msg=pick('Good tow here. Stay tucked in.','You’ve got the slipstream. Look for a way past.');
   if(!msg&&tip%2===0){
    const rival=ahead||behind;
    if(rival)msg=(ahead?'Gap ahead, ':'Your lead, ')+Math.round(Math.abs(rival.s-field.player.s))+' metres.';
   }
  }else if(!msg&&tip%2===0&&Math.abs(timer.delta)>.09)msg=Math.abs(timer.delta).toFixed(1)+' seconds '+(timer.delta<0?'up on your best. Keep pushing.':'down. Focus on the next exit.');
  if(!msg){
   const turn=corners.find(([n])=>{let distance=wrap(n-near)*interval;return distance>car.u*2.8&&distance<car.u*6});
   msg=turn?(Math.abs(turn[1])<95?'Tight ':'Next ')+(turn[1]>0?'right':'left')+' coming up. '+(s.rain>.1?'Brake early.':'Watch the apex.'):notes[tip%notes.length]
  }
  if(call(msg)){next=t+12+Math.random()*5;tip++}
 }
}
