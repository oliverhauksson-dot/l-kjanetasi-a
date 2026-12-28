from pathlib import Path
import subprocess,tempfile,sys,os,time,select,signal
os.chdir(Path(__file__).resolve().parent)
label=sys.argv[1]
src=Path('../Jurtu-GT3.html').read_text()
code="""
const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
console.log('RUNINFO '+(ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown'));
$('graphics').value='MODE';$('session').value='race';$('weather').value='Rain';$('modelChoice').value='gt3';$('audioMode').value='1';tune();
eventSeed=742;startEvent();phase='drive';started=true;
renderer.info.autoReset=false;
const tests=[[0,0],[4530,0],[0,1],[4530,3]];
let idx=0,prev=0,begin=0,frames=[],cost=[],tris=[],calls=[],t=0,minCars=7;
function run(){
 let now=performance.now(),ms=prev?now-prev:16.67;prev=now;
 const [stationIndex,camera]=tests[idx];
 if(!begin){begin=now;t=0;mode=camera;meterStart=0}
 const age=now-begin;
 sampleFrames(now,ms);
 const n=wrap(stationIndex+Math.floor(t*15)),pointAt=place(n*2,0);
 near=n;progress=n;car.u=30;car.v=car.r=0;car.x=pointAt.x;car.y=pointAt.y;car.h=camH=pointAt.h;
 for(const bot of field.bots){bot.s=n*2+9+bot.id*8;bot.b=bot.id%2?2.6:-2.6;bot.v=30}
 for(let k=0;k<Math.max(1,Math.round(Math.min(100,ms)*.18));k++)tick({gas:.17,brake:0,turn:0});
 renderer.info.reset();displayGame(Math.min(.1,ms*.001));t+=Math.min(.1,ms*.001);
 if(age>=1600){
  frames.push(ms);cost.push(performance.now()-now);tris.push(renderer.info.render.triangles);calls.push(renderer.info.render.calls);
  minCars=Math.min(minCars,opponents.filter(o=>o.visible).length)
 }
 if(age>16600){
  const avg=a=>a.reduce((x,y)=>x+y,0)/a.length,p95=a=>a.slice().sort((a,b)=>a-b)[Math.floor(a.length*.95)];
  console.log('RUNINFO '+JSON.stringify({scene:idx,fps:+(1000/avg(frames)).toFixed(2),p95:+p95(frames).toFixed(2),late:frames.filter(x=>x>21).length,samples:frames.length,cpu:+avg(cost).toFixed(2),tri:Math.round(avg(tris)),calls:Math.round(avg(calls)),height:gl.drawingBufferHeight,cars:minCars+1,wet:car.wet.toFixed(2)}));
  if(++idx===tests.length){console.log('RUNINFO DONE');return}
  begin=0;frames=[];cost=[];tris=[];calls=[];minCars=7
 }
 requestAnimationFrame(run)
}
requestAnimationFrame(run);
""".replace('MODE',sys.argv[2])
src=src.replace('setupLobby();last=performance.now();requestAnimationFrame(frame)','setupLobby();'+code)
with tempfile.TemporaryDirectory() as d:
 f=Path(d)/'bench.html';f.write_text(src)
 cmd=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','--headless','--autoplay-policy=no-user-gesture-required','--mute-audio','--use-angle=metal','--enable-gpu','--enable-logging=stderr','--no-first-run','--no-default-browser-check','--user-data-dir='+d+'/profile','--window-size=1920,1080',f.as_uri()]
 with open(label+'.log','w') as out:
  proc=subprocess.Popen(cmd,stderr=out,stdout=out,start_new_session=True)
  for i in range(178):
   time.sleep(.5)
   if proc.poll()!=None or 'RUNINFO DONE' in Path(label+'.log').read_text(errors='ignore'):break
  if proc.poll()==None:
   proc.terminate()
   proc.wait(timeout=8)
 for l in Path(label+'.log').read_text(errors='ignore').splitlines():
  if 'RUNINFO' in l or 'Uncaught' in l:print(l[:320])
