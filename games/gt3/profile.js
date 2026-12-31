// The driver profile: what you have done in this game. It stays in this browser (jgt3.driver.v1). js/arcade.js keeps one for each player.
const logbook=(()=>{
 const key='jgt3.driver.v1',p={races:0,wins:0,podiums:0,metres:0,fastest:{},stops:0,top:0,clean:0,endurance:0,last:''};let saveFailed=false;
 try{const old=JSON.parse(localStorage.getItem(key));for(const k in p)if(typeof old?.[k]===typeof p[k]&&old[k])p[k]=old[k]}catch{}
 function save(){
  try{localStorage.setItem(key,JSON.stringify(p));saveFailed=false}catch{saveFailed=true}
 }
 // A lap is done.
 function lap(metres,clean){
  const venue=city?'Harbour':'International';
  p.metres+=metres;if(clean)p.clean++;
  p.fastest[venue]=Math.min(p.fastest[venue]||Infinity,timer.last.time);
  save()
 }
 // The last car has finished.
 function settle(){
  if(!field||!field.player.finish||field.settled)return;
  field.settled=true;
  const place=field.order().indexOf(field.player);
  p.races++;p.wins+=+(place===0);p.podiums+=+(place<3);
  p.top=Math.max(p.top,Math.round(weekend.director.speed));p.stops+=weekend.director.stops;
  if($('session').value==='endurance')p.endurance++;
  p.last='P'+(place+1)+'   /   '+(city?'Harbour':'International');
  save();$('finishCount').textContent=field.resultText=p.last
 }
 // Whoever goes back to the lobby or closes the page before the last car is home gets the result too: the rest is worked out quickly.
 function leave(){
  if(field&&field.player.finish&&!field.settled){
   const limit=field.time+Math.max(180,field.player.penalty||0);
   while(field.time<limit&&field.bots.some(b=>!b.finish))field.advance(field.player.s,field.player.b,field.player.v);
   settle()
  }
  if(saveFailed)save()
 }
 function open(){
  $('driverData').innerHTML='<small>JURTU MOTORSPORT &nbsp; / &nbsp; DRIVER PROFILE</small><h2>Your racing</h2><p>'+(p.last?'Last race &nbsp; '+p.last:'Finish a race, and it counts here.')+'</p>'+
   '<div class="statTiles">'+[[p.races,'Races'],[p.wins,'Wins'],[p.podiums,'Podiums'],[(p.metres/1000).toFixed(1),'Lap km'],[p.top,'Top km/h'],[p.stops,'Stops']].map(([v,k])=>'<div><strong>'+v+'</strong>'+k+'</div>').join('')+'</div>'+
   '<h3>Best laps</h3><p>'+['International','Harbour'].map(k=>k+' &nbsp; '+(p.fastest[k]?time(p.fastest[k]):'—')).join(' &nbsp; / &nbsp; ')+'</p>'+
   '<h3>Achievements</h3><p>'+[[p.clean,'Clean lap'],[p.wins,'First win'],[p.endurance,'Endurance finisher']].map(([n,k])=>'<span class="'+(n?'self':'')+'">'+(n?'◆ ':'◇ ')+k+' &nbsp; </span>').join('')+'</p>';
  $('driverBook').showModal()
 }
 $('profileButton').onclick=open;addEventListener('pagehide',leave);
 return {lap,settle,leave,get saveFailed(){return saveFailed}}
})();
