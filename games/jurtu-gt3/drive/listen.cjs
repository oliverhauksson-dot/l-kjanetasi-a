const V12=require('./v12'),synth=new V12(24000),fs=require('fs');
const model=process.argv[2]||'gt3';
let bytes=Buffer.alloc(44+24000*2*9);
bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);bytes.writeUInt32LE(16,16);
bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);bytes.writeUInt32LE(24000,24);bytes.writeUInt32LE(48000,28);bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(bytes.length-44,40);
for(let k=0;k<540;k++){
 let t=k/60,rpm=t<1?970:t<4?1700+2200*(t-1):t<6?5650+1300*(t-4):t<7?6400+800*(t-6):t<8?7200-3300*(t-7):5900-3000*(t-8);
 synth.set({model,rpm:rpm*(model==="aero"?.79:model==="vela"?1.1:1),gas:+(t>=1&&t<7),gear:t<4?1:t<6?2:t<8?3:2,cockpit:false});
 let a=new Float32Array(400);synth.fill(a);
 a.forEach((v,i)=>bytes.writeInt16LE(v*32767,44+2*(k*400+i)))
}
fs.writeFileSync(model+'-engine.wav',bytes)
