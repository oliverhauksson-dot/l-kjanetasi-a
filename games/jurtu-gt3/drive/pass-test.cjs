const fs=require('fs'),assert=require('assert');
function decode(s,type){const b=Buffer.from(s,'base64');return new type(b.buffer,b.byteOffset,b.length/type.BYTES_PER_ELEMENT)}
eval(fs.readFileSync('exhaust.js','utf8')+fs.readFileSync('traffic.js','utf8')+`
const sr=24000,loops=decodeExhaust(),mix=new TrafficMixer(sr,loops),ear={x:0,y:0,z:1,h:0,u:27,v:0};
let bot={id:2,v:53,swerve:0,accel:1.4,finish:0},pose={x:-3,y:-20,z:0,h:0};
let approach=rivalSound(ear,bot,pose,false);
assert(approach.doppler>1&&approach.pan<0);
pose.y=0;let beside=rivalSound(ear,bot,pose,false);assert(beside.level>approach.level&&beside.pan<-.8);
pose.y=20;assert(rivalSound(ear,bot,pose,false).doppler<1);
assert(rivalSound(ear,bot,pose,true).level<rivalSound(ear,bot,pose,false).level);
pose.y=170;assert.equal(rivalSound(ear,bot,pose,false),null);
let bytes=Buffer.alloc(44+sr*4*9);
bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);bytes.writeUInt32LE(16,16);
bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(2,22);bytes.writeUInt32LE(sr,24);bytes.writeUInt32LE(sr*4,28);bytes.writeUInt16LE(4,32);bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(bytes.length-44,40);
let peak=0;
for(let k=0;k<540;k++){
 let t=k/60;
 const sources=[[-3,2.8,53],[3.2,6.25,58]].map(([x,time,v],id)=>rivalSound(ear,{...bot,id,v},{...pose,x,y:(v-27)*(t-time)},false)).filter(Boolean);
 mix.set(sources);let l=new Float32Array(400),r=new Float32Array(400);mix.mix(l,r);
 for(let i=0;i<400;i++){
   assert(Number.isFinite(l[i]+r[i]));peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]));
   bytes.writeInt16LE(l[i]*30000,44+4*(k*400+i));bytes.writeInt16LE(r[i]*30000,46+4*(k*400+i))
 }
}
assert(peak>.2&&peak<1);console.log('stereo peak',peak);fs.writeFileSync('Flyby.wav',bytes)
`)
