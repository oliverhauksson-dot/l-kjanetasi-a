// The engine sound runs beside the page (an AudioWorklet), so that a slow picture never makes the sound stutter.
// sound.js loads v12.js, traffic.js and this file there. It is not a script of the page itself.
registerProcessor('gt-motor',class extends AudioWorkletProcessor{
 constructor(){
  super();this.engine=new V12(sampleRate);this.traffic=new TrafficMixer(sampleRate,exhaustLoops());
  this.port.onmessage=e=>{this.engine.set(e.data);this.traffic.set(e.data.sources||[])}
 }
 process(inputs,outputs){const [l,r]=outputs[0];this.engine.fill(l);r.set(l);this.traffic.mix(l,r);return true}
});
