from pathlib import Path
import subprocess,tempfile,sys,os,time,select,signal
os.chdir(Path(__file__).resolve().parent)
label=sys.argv[1]
src=Path('../Jurtu-GT3.html').read_text()
code="""
const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
console.log('RUNINFO '+(ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown'));
$('graphics').value='MODE';$('engineer').value='text';$('weather').value='Rain';tune();startEvent();phase='drive';started=true;
let testIndex=0,frames=0,stamp=0,framesMs=[],gpuStart=0,loads=[],startedAt=performance.now();
const pix=new Uint8Array(4);
renderer.info.autoReset=false;
function run(){
 let cur=performance.now();
 if(frames>0)framesMs.push(cur-stamp);
 stamp=cur;
 let n=testIndex===0?0:4540;
 if(frames===0){
  near=n;let p=track[n];car=new Vehicle(p.x,p.y,p.h);camH=p.h;mode=testIndex===2?1:0;
  progress=n;weekend.start();car.u=30;for(let bot of field.bots){bot.s=n*2+9+bot.id*7;bot.v=30}
 }
 if(frames===0)meterStart=framesSeen=slowFrames=0;
 else sampleFrames(cur,framesMs.at(-1));
 for(let k=0;k<3;k++){
   let p=track[(near+12)%N],err=Math.atan2(p.x-car.x,p.y-car.y)-car.h;
   tick({gas:+(car.u<34),brake:0,analog:true,turn:clamp(Math.atan2(Math.sin(err),Math.cos(err))*1.1-car.r*.11,-1,1)})
 }
 renderer.info.reset();displayGame(.01667);
 loads.push(renderer.info.render.triangles);
 if(++frames>6&&((cur-gpuStart>9500&&frames>=20)||frames>=620||cur-startedAt>14500)){
   let a=framesMs.slice(4).sort((x,y)=>x-y);
   console.log('RUNINFO '+JSON.stringify({scene:testIndex,frames:a.length,fps:1000*a.length/a.reduce((x,y)=>x+y,0),p50:a[Math.floor(a.length*.5)],p95:a[Math.floor(a.length*.95)],tris:Math.round(loads.reduce((x,y)=>x+y,0)/loads.length),draws:renderer.info.render.calls,w:gl.drawingBufferWidth,h:gl.drawingBufferHeight}));
   frames=0;framesMs=[];loads=[];startedAt=performance.now();
   if(++testIndex===3){console.log('RUNINFO DONE');return}
 }
 if(frames===5)gpuStart=performance.now();
 requestAnimationFrame(run)
}
requestAnimationFrame(run);
""".replace('MODE',sys.argv[2])
src=src.replace('setupLobby();last=performance.now();requestAnimationFrame(frame)','setupLobby();'+code)
with tempfile.TemporaryDirectory() as d:
 f=Path(d)/'bench.html';f.write_text(src)
 cmd=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','--headless','--use-angle=metal','--enable-gpu','--enable-logging=stderr','--no-first-run','--no-default-browser-check','--user-data-dir='+d+'/profile','--window-size=1920,1167',f.as_uri()]
 with open(label+'.log','w') as out:
  proc=subprocess.Popen(cmd,stderr=out,stdout=out,start_new_session=True)
  for i in range(110):
   time.sleep(.5)
   if proc.poll()!=None or 'RUNINFO DONE' in Path(label+'.log').read_text(errors='ignore'):break
  if proc.poll()==None:
   proc.terminate()
   proc.wait(timeout=8)
 for l in Path(label+'.log').read_text(errors='ignore').splitlines():
  if 'RUNINFO' in l or 'Uncaught' in l:print(l[:320])
