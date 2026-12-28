const fs=require('fs'),T=require('./three.min'),assert=require('assert');
const scene=new T.Scene(),assets={},tiled=()=>null;
function decode(s,type){let b=Buffer.from(s,'base64');return new type(b.buffer,b.byteOffset,b.length/type.BYTES_PER_ELEMENT)}
let forest,track;
eval(['hills','route','firs','forest'].map(n=>fs.readFileSync(n+'.js','utf8')).join('\n')+';forest=makeForest();track=route');
let max=new Array(10).fill(0),peak=0,count=0;
for(let i=0;i<track.length;i+=8){
 let [x,y]=track[i];forest.update(x,-y,true);
 let tris=0;
 forest.all.forEach((o,k)=>{max[k]=Math.max(max[k],o.count);tris+=o.count*o.geometry.index.count/3});
 peak=Math.max(peak,tris);count++
}
console.log({count,trees:forest.count,max,peak});
