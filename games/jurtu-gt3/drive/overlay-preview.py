import os,subprocess,tempfile
from pathlib import Path
os.chdir(Path(__file__).resolve().parent)
for lite in (False,True):
 name='passing-lite' if lite else 'passing'
 src=Path('../Jurtu-GT3'+('-Chromebook' if lite else '')+'.html').read_text()
 code="""
 setupLobby();startEvent();phase='drive';started=true;near=300;
 car=new Vehicle(track[near].x,track[near].y,track[near].h);car.u=52;camH=car.h;mode=CAMERA;
 field.player.s=600;field.time=clock=12;
 let positions=[[-5,-3.1],[-3,3.4],[34,-1.8],[48,2],[75,0],[-49,2],[-32,0]];
 for(const bot of field.bots){bot.s=600+positions[bot.id][0];bot.b=positions[bot.id][1]}
 displayGame(.016);
 let first=performance.now();
 function pass(now){
  if(now-first>0){field.bots[0].s=602;field.bots[1].s=599}
  displayGame(.016);document.getAnimations().filter(a=>a.transitionProperty==='transform').forEach(a=>a.finish());requestAnimationFrame(pass)
 }
 requestAnimationFrame(pass);
 """.replace('CAMERA','1' if lite else '0')
 with tempfile.TemporaryDirectory() as d:
  file=Path(d)/'index.html';file.write_text(src.replace('setupLobby();last=performance.now();requestAnimationFrame(frame)',code))
  r=subprocess.run(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','--headless','--enable-logging=stderr','--no-first-run','--no-default-browser-check','--user-data-dir='+d+'/profile','--window-size='+('1366,768' if lite else '1600,900'),'--screenshot='+name+'.png','--virtual-time-budget=2600',file.as_uri()],capture_output=True)
  for line in r.stderr.decode(errors='replace').splitlines():
   if 'Uncaught' in line or 'bytes written' in line:print(line[:280])
