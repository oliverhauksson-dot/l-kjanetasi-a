const fs=require('fs'),assert=require('assert');
const localStorage={getItem(k){return this[k]},setItem(k,v){this[k]=v}};
let field,city=false;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),randomSeed=()=>847;
const weekend={director:{speed:275,stops:1}},$=()=>({value:'career'});
const read=n=>fs.readFileSync(n+'.js','utf8');
const reload=()=>eval(read('opponents')+'\n'+read('career')+'\nchampionship');
let name;
for(let i=0;i<12;i++){
 const book=reload(),cars=book.grid(300+i),bots=cars.filter(o=>o.id!==7),player=cars.find(o=>o.id===7);
 if(!i)name=bots.find(o=>o.id===0).name;
 assert.equal(bots.find(o=>o.id===0).name,name);
 player.finish=12;
 field={bots,player,career:true,order:()=>i<3?[...bots,player]:[player,...bots]};
 book.settle();book.settle();book.leave();
 const data=JSON.parse(localStorage['jgt3.driver.v1']);
 assert.equal(data.round,(i+1)%3);assert.equal(data.races,i+1);
 assert.equal(data.tier,Math.min(2,Math.max(0,Math.floor((i-2)/3))));
 assert.equal(data.titles,+(i===11));
 assert(Math.max(...data.heat)>0);
 console.log(data.last)
}
