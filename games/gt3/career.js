const championship=(()=>{
 const schedule=[
  ['Rookie Cup',.74,5,[[0,1,'Clear','Day'],[1,2,'Clear','Night'],[0,2,'Changing','Sunset']]],
  ['Sport Series',.91,3,[[1,3,'Rain','Night'],[0,3,'Changing','Day'],[1,5,'Changing','Night']]],
  ['Masters',1.04,1,[[0,3,'Rain','Sunrise'],[1,6,'Changing','Night'],[0,8,'Changing','Day cycle']]]
 ];
 const points=[25,18,15,12,10,8,6,4],key='jgt3.driver.v1';
 let p={seed:randomSeed(),tier:0,round:0,history:[],scores:Array(8).fill(0),heat:Array(7).fill(0),duels:Array(7).fill(0),
  races:0,wins:0,podiums:0,metres:0,fastest:{},titles:0,stops:0,top:0,clean:0,endurance:0,last:''};
 try{Object.assign(p,JSON.parse(localStorage.getItem(key)))}catch{}
 const roster=drawGrid(p.seed).sort((a,b)=>a.id-b.id);let saveFailed=false;
 const active=()=>$('session').value==='career';
 const cup=()=>schedule[p.tier],round=()=>cup()[3][p.round];
 function save(){
  try{localStorage.setItem(key,JSON.stringify(p));saveFailed=false}catch{saveFailed=true}
 }
 function standings(){
  return roster.map(o=>o.id).sort((a,b)=>p.scores[b]-p.scores[a]||
   p.history.reduce((d,order)=>d||order.indexOf(a)-order.indexOf(b),0)||a-b)
 }
 function rival(){return p.heat.indexOf(Math.max(...p.heat))}
 // The same race always has the same grid. So leaving it and coming back gives no better place.
 function grid(){
  return drawGrid((p.seed+7919*p.races+31*p.round+p.tier)>>>0).map(o=>{
   if(o.id===7)return o;
   const r=roster[o.id];
   return {...r,s:o.s,b:o.b,slot:o.slot,wait:o.wait,form:r.base*o.form/o.base,
    intensity:p.heat[o.id]/100,skill:r.skill+(r.id===rival()&&p.heat[r.id]?' • Rival':'')}
  })
 }
 const where=venue=>venue?'Harbour':'International',laps=n=>n+(n>1?' laps':' lap');
 const title=()=>cup()[0]+', '+(p.round+1)+' of 3';
 // The cup you are in: its three races, and how you stand.
 function card(){
  const box=$('careerCard'),add=(tag,text,to=box,name='')=>{const el=document.createElement(tag);el.textContent=text;el.className=name;to.append(el);return el},id=rival(),target=cup()[2];
  box.replaceChildren();add('strong',cup()[0]);
  add('p',target>1?'Three races. Finish the cup in the first '+target+' to move up.':'Three races. Win the cup to move up.');
  cup()[3].forEach(([venue,n,weather,time],i)=>{
   const row=add('div','',box,'stage'+(i===p.round?' next':i<p.round?' done':''));
   add('b',where(venue),row);add('span',laps(n)+', '+(weather==='Changing'?'changing sky':weather.toLowerCase())+', '+time.toLowerCase(),row);
   add('em',i<p.round?'P'+(p.history[p.round-1-i].indexOf(7)+1):i===p.round?'Next':'',row)
  });
  if(p.round)add('p','You are in place '+(standings().indexOf(7)+1)+' with '+p.scores[7]+' points.');
  if(p.heat[id])add('p','Your rival is '+roster[id].name+' ('+p.heat[id]+'%).')
 }
 function configure(){
  const career=active(),enduro=$('session').value==='endurance',[venue]=round();
  for(const b of $('circuits').children){
   const own=+b.dataset.circuit===(career?venue:+city);b.setAttribute('aria-pressed',own);b.disabled=career;b.hidden=career&&!own
  }
  $('careerCard').hidden=!career;$('distanceRow').hidden=!enduro;
  if(career||enduro)$('lapsRow').hidden=true;
  if(career){
   card();$('paceRow').hidden=$('shuffle').hidden=true;
   if(ready&&!waiting)$('start').textContent=city!==!!venue?'Go to '+where(venue):'Start race '+(p.round+1)
  }
  if(enduro)$('format').textContent+=' The '+(city?'weather changes':'weather and the light change')+'. Plan fuel and tyres in Setup.';
  const opts=options();
  for(const [id,value,locked] of [['weather',opts.weather,career||enduro],['sunlight',opts.light,career||enduro||city]]){
   const el=$(id),box=el.closest('.step')||el;
   el.disabled=box.hidden=locked;
   let fixed=$(id+'Fixed');
   if(!fixed){fixed=document.createElement('strong');fixed.id=id+'Fixed';box.after(fixed)}
   fixed.hidden=!locked;fixed.textContent=value
  }
  $('profileButton').textContent=saveFailed?'This browser can’t save your results':'Driver profile'
 }
 function options(){
  const [venue,laps,weather,light]=round();
  if(active())return {laps,weather,light,level:cup()[1],career:true};
  const enduro=$('session').value==='endurance';
  return {laps:+$(enduro?'distance':'laps').value,level:+$('level').value,weather:enduro?'Changing':$('weather').value,
   light:city?'Night':enduro?'Day cycle':$('sunlight').value}
 }
 function change(to){
  if(to===city)return false;
  storeSetup();try{sessionStorage.setItem('jgt3Switch','1')}catch{}location.hash=to?'harbour':'';location.reload();return true
 }
 function launch(){
  return active()&&change(!!round()[0])
 }
 function sample(metres,clean){
  const venue=city?'Harbour':'International';
  p.metres+=metres;
  if(clean)p.clean++;
  p.fastest[venue]=Math.min(p.fastest[venue]||Infinity,timer.last.time);
  save()
 }
 function settle(){
  if(!field||!field.player.finish||field.awarded)return;
  field.awarded=true;
  const order=field.order().map(o=>o.id),place=order.indexOf(7);
  p.races++;p.wins+=+(place===0);p.podiums+=+(place<3);
  p.top=Math.max(p.top,Math.round(weekend.director.speed));p.stops+=weekend.director.stops;
  if($('session').value==='endurance')p.endurance++;
  let result='P'+(place+1)+'   /   '+(city?'Harbour':'International');
  if(field.career){
   p.history.unshift(order);
   order.forEach((id,i)=>p.scores[id]+=points[i]);
   for(const bot of field.bots){
    const id=bot.id,close=Math.abs(place-order.indexOf(id))===1;
    p.duels[id]+=place<order.indexOf(id)?1:-1;
    p.heat[id]=clamp(Math.round(p.heat[id]*.68)+(close?24:0)+(bot.contact?32:0)+Math.min(24,Math.floor(bot.battle||0)),0,100)
   }
   result=cup()[0]+' · R'+(p.round+1)+' · P'+(place+1)+' · +'+points[place]+' pts';
   if(++p.round===3){
    const rank=standings().indexOf(7)+1,pass=rank<=cup()[2];
    p.previous=standings().map(id=>[id,p.scores[id]]);
    result=cup()[0]+' · P'+rank+' · '+p.scores[7]+' pts';
    if(pass&&p.tier===2){p.titles++;result+=' · Champion! Defend your title'}
    else if(pass){p.tier++;result+=' · Promoted to '+cup()[0]}
    else result+=' · Retry cup';
    p.history=[];p.scores.fill(0);p.round=0
   }
  }
  p.last=result;save();field.resultText=result;$('finishCount').textContent=result;
 }
 function leave(){
  if(field&&field.player.finish&&!field.awarded){
   // Fast-forward unseen finishers when leaving the live finish camera.
   const limit=field.time+Math.max(180,field.player.penalty||0);
   while(field.time<limit&&field.bots.some(b=>!b.finish))field.advance(field.player.s,field.player.b,field.player.v);
   settle()
  }
  if(saveFailed)save()
 }
 function profile(){
  const id=rival(),rows=standings();
  const table=list=>list.map(([i,n],k)=>'<div class="scoreRow '+(i===7?'self':'')+'"><b>'+(k+1)+'</b><span>'+roster[i].name+'</span><span>'+(i===7?'YOU':p.heat[i]+'% rivalry')+'</span><b>'+n+'</b></div>').join('');
  $('driverData').innerHTML='<small>JURTU MOTORSPORT &nbsp; / &nbsp; DRIVER PROFILE</small><h2>'+cup()[0]+'</h2><p>'+(p.last||'Finish three rounds to decide the cup.')+'</p>'+
   '<div class="statTiles">'+[[p.races,'Races'],[p.wins,'Wins'],[p.podiums,'Podiums'],[(p.metres/1000).toFixed(1),'Lap km'],[p.top,'Top km/h'],[p.stops,'Stops']].map(([v,k])=>'<div><strong>'+v+'</strong>'+k+'</div>').join('')+'</div>'+
   '<p>'+['International','Harbour'].map(k=>k+' &nbsp; '+(p.fastest[k]?time(p.fastest[k]):'—')).join(' &nbsp; / &nbsp; ')+'</p>'+
   '<h3>Championship &nbsp; / &nbsp; Target P'+cup()[2]+(cup()[2]>1?' or better':'')+'</h3>'+
   cup()[3].map(([v,l,w,t],i)=>'<p class="'+(p.round===i?'self':'')+'">'+(i<p.round?'✓':i===p.round?'▶':'○')+' '+(v?'Harbour':'International')+' · '+l+' lap'+(l===1?'':'s')+' · '+w+' / '+t+'</p>').join('')+
   '<p>Points &nbsp; '+points.join(' / ')+' &nbsp; · &nbsp; Latest finish breaks ties.</p>'+table(rows.map(i=>[i,p.scores[i]]))+
   '<p>'+(p.heat[id]?roster[id].name+' · Your head-to-head margin '+(p.duels[id]>0?'+':'')+p.duels[id]+' races. ':'')+'Close battles and contact build rivalry. Separated finishes cool it down.</p>'+
   '<h3>Achievements</h3>'+[[p.clean,'Clean lap'],[p.wins,'First win'],[p.endurance,'Endurance finisher'],[p.titles,'Masters champion']].map(([n,k])=>'<span class="'+(n?'self':'')+'">'+(n?'◆ ':'◇ ')+k+' &nbsp; </span>').join('')+
   (p.previous?'<h3>Last cup</h3>'+table(p.previous):'');
  $('driverBook').showModal()
 }
 function setup(){
  if(city){
   document.title='Jurtu GT3 · Harbour Circuit';
   document.querySelector('header small').textContent='HARBOUR CIRCUIT  /  6 KM';
   document.querySelector('#results .eyebrow').textContent='HARBOUR CIRCUIT'
  }
  $('profileButton').onclick=profile;
  $('session').oninput=()=>{eventSeed=randomSeed();eventGrid=drawGrid(eventSeed);tune()};
  window.addEventListener('pagehide',leave)
 }
 return {active,grid,configure,options,launch,change,title,sample,settle,leave,setup}
})();
