// Render seamless engine loops from our V12 generator at build time.
const V12=require('./v12'),fs=require('fs'),rate=24000;
const samples={};
for(const model of ['gt3','vela','aero'])samples[model]=(model==='aero'?[920,2350,4300,6500]:model==='vela'?[1150,3300,6100,9100]:[1100,3000,5250,7600]).map((rpm,k)=>{
 const synth=new V12(rate);synth.rpm=rpm;synth.seed=7111+k*391;
 synth.set({model,rpm,gear:2,cockpit:false,gas:[.13,.65,.85,1][k]});
 synth.fill(new Float32Array(10000));
 const n=Math.round(rate*120*Math.round(rpm/120)/rpm),fade=1440;
 const a=new Float32Array(n+fade);synth.fill(a);
 const pcm=new Int16Array(n);
 for(let j=0;j<n;j++){
  let mix=j<fade?.5+.5*Math.cos(Math.PI*j/fade):0;
  pcm[j]=Math.round((a[j]*(1-mix)+(mix?a[j+n]*mix:0))*32767)
 }
 return [rpm,Buffer.from(pcm.buffer).toString('base64')]
});
fs.writeFileSync('exhaust.js','const exhaustLoops='+JSON.stringify(samples)+';')
