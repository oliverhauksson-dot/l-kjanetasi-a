// Bearings use the chassis, so switching cameras never swaps the warning sides.
function proximity(player,rival){
 const dx=rival.x-player.x,dy=rival.y-player.y;
 const forward=dx*Math.sin(player.h)+dy*Math.cos(player.h);
 const right=dx*Math.cos(player.h)-dy*Math.sin(player.h);
 const range=Math.hypot(dx,dy);
 if(range>30||forward>13||Math.abs(right)>14)return null;
 const alongside=Math.abs(forward)<4.9&&Math.abs(right)<7;
 const fade=Math.min(1,(30-range)/9,(13-forward)/5,(14-Math.abs(right))/4);
 if(fade<=0)return null;
 return {forward,right,range,alongside,fade,bearing:Math.atan2(right,forward)}
}
// low: the speed stands under the car, so the ring is a little smaller there.
const radarRing=(w,h,camera,low)=>({unit:Math.max(12,Math.min(w*.013,h*.025)),rx:Math.min(.19*w,.314*h),ry:h*(camera!==0?.146:low?.14:.19),cy:h*(camera!==0?.535:low?.59:.653)});
function radarLayout(player,cars,w,h,camera,low=false){
 const list=[];
 for(const car of cars){
  if(car.finish)continue;
  const relative=proximity(player,car);
  if(relative)list.push({...relative,id:car.id})
 }
 list.sort((a,b)=>a.range-b.range);
 const icons=[],{unit,rx,ry,cy}=radarRing(w,h,camera,low);
 for(let hit of list){
  const a=hit.bearing;
  let x,y;
  for(let lane=0;lane<8;lane++){
   const angle=a+(lane===0?0:Math.ceil(lane/2)*(lane%2?1:-1)*unit*2.35/ry);
   x=w*.5+Math.sin(angle)*rx;
   y=cy-Math.cos(angle)*ry;
   if(icons.every(i=>Math.hypot(i.x-x,i.y-y)>unit*2.22))break
  }
  icons.push({...hit,x,y,unit})
 }
 return icons
}
function raceOverlay(){
 const board=$('standings'),body=$('runningOrder'),radar=$('radar'),ctx=radar.getContext('2d');
 let current=null,rows=[],lastGap=-1,ringTop=-1;
 function populate(){
  current=field;body.replaceChildren();lastGap=-1;
  rows=field.cars.map(driver=>{
   const el=document.createElement('div');
   el.className='driverRow'+(driver===field.player?' local':'');
   el.innerHTML='<strong></strong><i></i><span></span><em></em>';
   el.children[1].style.background=driver===field.player?$('custom').value:'#'+driver.color.toString(16).padStart(6,'0');
   el.children[2].textContent=driver.name;
   body.append(el);
   return {el,rank:null,until:0}
  })
 }
 // arrows: it is the turn of the arrows for cars beside you, see displayGame().
 return function update(order,now,arrows=true){
  const active=!!field&&(phase==='drive'||phase==='lights');
  if(board.hidden!==!active)board.hidden=!active;
  if(!active){current=null;radar.hidden=true;return}
  if(current!==field)populate();
  const refresh=now-lastGap>150||lastGap<0;
  if(refresh)lastGap=now;
  for(let i=0;i<order.length;i++){
   const driver=order[i],row=rows[driver.id],el=row.el,badge=el.children[3];
   const changed=row.rank!==i;
   if(changed){
    el.style.transform='translateY('+i*100+'%)';
    el.children[0].textContent=i+1;
    if(row.rank!==null){
     const diff=row.rank-i,up=diff>0;
     row.until=field.time+2.1;
     badge.textContent=(up?'▲ ':'▼ ')+Math.abs(diff);
     el.dataset.move=up?'up':'down';
     if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      el.getAnimations().filter(a=>a.id==='pass').forEach(a=>a.cancel());
      el.animate([{boxShadow:'inset 0 0 0 100px '+(up?'#72ef784d':'#ff57495c')},{boxShadow:'inset 0 0 0 100px transparent'}],{duration:950,id:'pass'})
     }
    }
    row.rank=i
   }
   if(row.until<=field.time&&(refresh||changed)){
    delete el.dataset.move;
    const gap=Math.max(0,order[0].s-driver.s);
    badge.textContent=driver.finish?'FIN':i===0?'LEAD':gap>=lengthM?'LAP':Math.round(gap)+' m'
   }
  }
  if(!arrows)return;
  const low=(innerHeight<=500||innerWidth<=600)&&document.body.classList.contains('fingers');
  const icons=phase==='drive'?radarLayout(car,field.bots.filter(o=>!o.finish).map(b=>{
    const p=opponents[b.id].position;return {id:b.id,x:p.x,y:-p.z}
  }),innerWidth,innerHeight,mode,low):[];
  if(!icons.length){radar.hidden=true;return}
  radar.hidden=false;
  // The arrows stand on a ring round the car. Its canvas is only as big as that ring.
  const dpr=Math.min(2,devicePixelRatio),{rx,ry,cy,unit:big}=radarRing(innerWidth,innerHeight,mode,low),left=Math.floor(innerWidth/2-rx-big*1.7),top=Math.floor(cy-ry-big*1.7);
  const wide=Math.ceil(2*rx+big*3.4)+1,high=Math.ceil(2*ry+big*3.4)+1,w=Math.round(wide*dpr),h=Math.round(high*dpr);
  if(w!==radar.width||h!==radar.height||ringTop!==top){radar.width=w;radar.height=h;ringTop=top;Object.assign(radar.style,{left:left+'px',top:top+'px',width:wide+'px',height:high+'px'})}
  ctx.setTransform(dpr,0,0,dpr,-left*dpr,-top*dpr);ctx.clearRect(left,top,wide,high);
  for(const {bearing,x,y,unit,alongside,fade,range} of icons){
   ctx.save();ctx.translate(x,y);ctx.rotate(bearing);
   const size=unit*(alongside?1.12:1);
   ctx.scale(size,size);ctx.globalAlpha=fade;
   ctx.fillStyle=alongside?'#ff4137':range<12?'#ffbd37':'#fff';
   ctx.strokeStyle='#121421eb';ctx.lineWidth=.13;ctx.lineJoin='round';
   ctx.beginPath();ctx.moveTo(0,-.96);ctx.lineTo(.86,.61);ctx.lineTo(0,.2);ctx.lineTo(-.86,.61);ctx.closePath();ctx.lineWidth=.22;ctx.stroke();ctx.fill();ctx.strokeStyle='#ffffffda';ctx.lineWidth=.065;ctx.stroke();
   if(alongside){
    ctx.beginPath();ctx.moveTo(-.68,.87);ctx.lineTo(0,.54);ctx.lineTo(.68,.87);
    ctx.strokeStyle='#121421eb';ctx.lineWidth=.25;ctx.stroke();ctx.lineWidth=.12;ctx.strokeStyle='#fff';ctx.stroke()
   }
   ctx.restore()
  }
 }
}
if(typeof module!=='undefined')module.exports={proximity,radarLayout}
