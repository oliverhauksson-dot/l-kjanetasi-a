// The score and the personal best. The leaderboard is in board.js; this file never touches the network.
function createScoring(getStorage=()=>window.localStorage){
 const key='wingsuit.highScore.v1',comboSeconds=5;
 const game={best:0,persistent:true};
 function read(){
  try{
   // arcade:wingsuit is the best the rest of Jurtu knows (the leaderboard and the player's other devices, see board.js).
   const value=Math.max(Number(getStorage().getItem(key))||0,Number(getStorage().getItem('arcade:wingsuit'))||0);
   return Number.isSafeInteger(value)&&value>0?value:0
  }catch{game.persistent=false;return 0}
 }
 function save(){
  const stored=read();
  game.best=Math.max(game.best,stored,Math.floor(game.points));
  if(game.best>stored){
   try{getStorage().setItem(key,String(game.best));game.persistent=true}
   catch{game.persistent=false}
  }
 }
 function reset(){
  game.best=Math.max(game.best,read());
  Object.assign(game,{points:0,misses:0,caves:0,combo:0,peak:0,remaining:0,closest:Infinity,
   clearTime:0,notice:'',noticeTime:0,proximity:1,record:false})
 }
 function advance(dt,metres,gap,caveExit){
  game.remaining=Math.max(0,game.remaining-dt);
  if(game.remaining<1e-8)game.combo=0;
  game.noticeTime=Math.max(0,game.noticeTime-dt);
  if(gap<.75){game.closest=Infinity;game.clearTime=0;return}
  // Round the displayed multiplier and award exactly that amount per metre. High above everything there are no points:
  // up there the suit glides along the valley by itself, so a flight that nobody steers would score for ever.
  game.proximity=gap<5?Math.round(5+20*Math.min(1,(5-gap)/3.8)):
   gap<10?Math.round(2+3*(10-gap)/5):gap<20?2:gap<100?1:0;
  game.points+=metres*game.proximity;
  // Latch the closest approach until the pilot is safely away from the obstacle.
  if(gap<=3)game.closest=Math.min(game.closest,gap);
  game.clearTime=gap>=5&&game.closest!==Infinity?game.clearTime+dt:0;
  const miss=game.clearTime>=.15-1e-8;
  if(!miss&&!caveExit)return;
  game.combo=Math.min(5,game.combo+1);
  game.peak=Math.max(game.peak,game.combo);
  game.remaining=comboSeconds;
  const awards=[],missGap=miss?game.closest:undefined;
  if(miss){
   awards.push('Near miss · '+game.closest.toFixed(1)+' m');
   game.misses++;game.closest=Infinity;game.clearTime=0
  }
  if(caveExit){awards.push('Cave clear');game.caves++}
  const bonus=((miss?1000:0)+(caveExit?5000:0))*game.combo;
  game.points+=bonus;
  game.notice=awards.join(' + ')+'  +'+bonus.toLocaleString('en-US');game.noticeTime=1.8;
  return missGap
 }
 function finish(){
  game.record=Math.floor(game.points)>Math.max(game.best,read());
  save()
 }
 reset();
 return Object.assign(game,{reset,advance,save,finish,comboSeconds})
}

// Local flight records are independent of the score and its storage format.
function createRecords(storage=()=>window.localStorage){
 const key='wingsuit.flightRecords.v1';
 const best={speed:0,distance:0,gap:null};
 let persistent=true;
 function merge(row){
  for(const field of ['speed','distance'])
   if(Number.isFinite(row?.[field]))best[field]=Math.max(best[field],row[field]);
  if(Number.isFinite(row?.gap)&&row.gap>=.75&&row.gap<=3)
   best.gap=Math.min(best.gap??Infinity,row.gap)
 }
 function read(){
  try{merge(JSON.parse(storage().getItem(key)))}catch{persistent=false}
 }
 function save(){
  read();
  try{storage().setItem(key,JSON.stringify(best));persistent=true}catch{persistent=false}
 }
 function label(){
  const near=best.gap===null?'—':best.gap.toFixed(2)+' m';
  return (persistent?'Records':'Session records')+'  ·  Top '+Math.round(best.speed*3.6)+' km/h  ·  Longest '+Math.floor(best.distance).toLocaleString('en-US')+' m  ·  Closest '+near
 }
 read();
 return {best,merge,save,label}
}
