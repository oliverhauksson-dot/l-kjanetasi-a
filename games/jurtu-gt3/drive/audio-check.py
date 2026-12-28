from pathlib import Path
s=Path('../Jurtu-GT3.html').read_text()
s=s.replace("setupLobby();last=", """setupLobby();startEvent();phase='drive';started=true;field.time=2;last=""")
s=s.replace('this.traffic.set(e.data.sources||[])','this.traffic.set(e.data.sources||[]);this.n=e.data.sources?.length')
s=s.replace('this.traffic.mix(l,r);return true','''this.traffic.mix(l,r);
if(this.n===7 && !this.checked && l.some((v,i)=>Math.abs(v-r[i])>.0001)){this.checked=1;this.port.postMessage('STEREO_OK')}
return true''')
s=s.replace('this.node.port.postMessage(this.command);\n  }catch','''this.node.port.onmessage=e=>console.log('TEST '+e.data);
   this.node.onprocessorerror=()=>console.log('TEST processor error');
   this.node.port.postMessage(this.command);
  }catch''')
s=s.replace('this.node.connect(this.main)',"console.log('TEST '+this.node.constructor.name);this.node.connect(this.main)")
s=s.replace('comp.connect(ctx.destination)','const sink=ctx.createGain();sink.gain.value=0;comp.connect(sink);sink.connect(ctx.destination)')
s=s.replace('setupLobby();startEvent();', 'setupLobby();startEvent();').replace('last=performance.now();requestAnimationFrame(frame)','last=performance.now()')
s=s.replace("audio=new AudioContext();motor=new MotorAudio(audio)","audio=new OfflineAudioContext(2,4096,48000);motor=new MotorAudio(audio)")
s=s.replace("this.node.connect(this.main)", """this.node.connect(this.main);
setTimeout(async()=>{
 const src=trafficFrame(car,surface(car.x,car.y).height,field,false);
 this.update(car,.7,3,false,false,src);
 console.log('TEST traffic',src.length,src.map(o=>o.model).join('/'));
 await ctx.startRendering();console.log('TEST done')
},10)""")
Path('/tmp/gtplants/stereo.html').write_text(s)
