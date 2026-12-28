const fs=require('fs'),assert=require('assert'),{dt}=require('./dynamics'),T=require('./three.min');
const read=n=>fs.readFileSync(n+'.js','utf8'),world=read('world');
const clamp=(a,l,h)=>Math.max(l,Math.min(a,h)),scene=new T.Scene();
eval(read('route')+world.slice(world.indexOf('const N=route'),world.indexOf('function tiled'))+read('guide')+read('opponents')+`
const guide=racingGuide();
for(let seed of [12,801,118]){
 const field=new Field(.91,1,guide,seed);
 let jerk=0,slow=0,passes=0,contacts=0,side=0,emergency=0,prev=field.bots.map(b=>({v:0,w:0,p:null}));
 for(let i=0;i<180*360&&!field.bots.every(b=>b.finish);i++){
  field.advance(field.player.s,field.player.b,0);
  for(let b of field.bots){
   const old=prev[b.id];
   let jump=Math.abs(old.w-b.swerve);
   if(jump>.07)emergency++;
   jerk=Math.max(jerk,jump);slow=Math.max(slow,old.v-b.v);side=Math.max(side,Math.abs(b.b));
   if(old.p&&!b.pass&&b.s>old.p.s+6)passes++;
   old.v=b.v;old.w=b.swerve;old.p=b.pass;
   for(let c of field.bots)if(!b.finish&&!c.finish&&b.id<c.id&&Math.abs(b.s-c.s)<4.7&&Math.abs(b.b-c.b)<2.05)contacts++;
  }
 }
 console.log({seed,jerk,slow,side,passes,contacts,emergency})
 assert(field.bots.every(b=>b.finish));assert(!contacts);assert(side<5.56)
}
`)
