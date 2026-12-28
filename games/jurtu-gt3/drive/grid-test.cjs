const fs=require('fs'),assert=require('assert'),{dt}=require('./dynamics'),T=require('./three.min');
const read=n=>fs.readFileSync(n+'.js','utf8'),world=read('world');
const clamp=(a,l,h)=>Math.max(l,Math.min(a,h)),scene=new T.Scene();
eval(read('route')+world.slice(world.indexOf('const N=route'),world.indexOf('function tiled'))+read('guide')+read('opponents')+`
const guide=racingGuide(),slots=Array(8).fill(0),winners={},colors={},starts={};
for(let seed=0;seed<800;seed++){
 const grid=drawGrid(seed);
 assert.equal(new Set(grid.map(o=>o.name)).size,8);
 assert.equal(new Set(grid.map(o=>o.id)).size,8);
 assert.equal(new Set(grid.filter(o=>o.id!==7).map(o=>o.model)).size,3);
 slots[grid.findIndex(o=>o.id===7)]++
}
assert(Math.min(...slots)>60);
for(let seed=0;seed<16;seed++){
 let field=new Field(.91,1,guide,seed);
 assert.deepEqual(field.order().map(c=>c.name),drawGrid(seed).map(c=>c.name));
 for(let i=0;i<180*460&&!field.bots.every(o=>o.finish);i++)field.advance(field.player.s,field.player.b,0);
 if(!field.bots.every(o=>o.finish))console.log(field.cars.map(o=>[o.name,o.s,o.b,o.v,o.pass?.name]))
 assert(field.bots.every(o=>o.finish),'stuck '+seed);
 let winner=field.order()[0];
 for(let [obj,key] of [[winners,winner.skill],[starts,winner.slot+1],[colors,winner.color]]) obj[key]=(obj[key]||0)+1
}
console.log({slots,winners,colors,starts});assert(Object.keys(winners).length>=3)
`)
