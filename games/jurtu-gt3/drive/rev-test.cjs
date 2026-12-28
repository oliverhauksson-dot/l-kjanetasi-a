const fs=require('fs'),Engine=require('./v12'),{Vehicle}=require('./dynamics'),assert=require('node:assert/strict');
const models=Function(fs.readFileSync('cars.js','utf8').split('function modelSuffix')[0]+';return models')();
for(const [model,spec] of Object.entries(models)){
 const c=new Vehicle();c.spec=spec;c.u=spec.top/3.6+.1;c.gas=1;
 const step=()=>c.step({gas:1,brake:0,turn:0},()=>({height:0,mu:1.46}));
 step();assert(c.limited&&c.u<spec.top/3.6+.1);c.u*=.96;step();assert(!c.limited);
 const hz=24000,motor=new Engine(hz),pcm=new Int16Array(hz*5);
 let f=.115,peak=0,cuts=0;
 for(let k=0;k<300;k++){
  const rev=k>=17&&k<123||k>=181&&k<218;
  f=rev?Math.min(1,f+(1.58-.68*f)/60):Math.max(.115,f-(.49+f*.54)/60);
  motor.set({model,rpm:spec.redline*f,redline:spec.redline,gas:rev?1:.015,limiter:rev&&f===1,gear:0,cockpit:false});
  const a=new Float32Array(400);let hold=motor.hold;motor.fill(a);if(motor.hold>hold)cuts++;
  for(let i=0;i<400;i++){assert(Number.isFinite(a[i]));pcm[k*400+i]=a[i]*32767;peak=Math.max(peak,Math.abs(a[i]))}
 }
 assert(cuts>5&&peak<1);
 const head=Buffer.alloc(44);
 head.write('RIFF');head.writeUInt32LE(36+pcm.byteLength,4);head.write('WAVEfmt ',8);head.writeUInt32LE(16,16);
 head.writeUInt16LE(1,20);head.writeUInt16LE(1,22);head.writeUInt32LE(hz,24);head.writeUInt32LE(hz*2,28);
 head.writeUInt16LE(2,32);head.writeUInt16LE(16,34);head.write('data',36);head.writeUInt32LE(pcm.byteLength,40);
 fs.writeFileSync(model+'-rev.wav',Buffer.concat([head,Buffer.from(pcm.buffer)]));
 console.log(model,spec.redline,cuts,peak)
}
