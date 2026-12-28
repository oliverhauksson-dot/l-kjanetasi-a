import tempfile,subprocess,os
from pathlib import Path
os.chdir(Path(__file__).resolve().parent)
for lite in [True,False]:
 name='Chromebook' if lite else 'M1'
 source=Path('../Jurtu-GT3'+('-Chromebook' if lite else '')+'.html').read_text()
 for pos in [0,4530]:
  script="""startEvent();phase='drive';started=true;let n=INDEX;near=n;let p=track[n];car=new Vehicle(p.x,p.y,p.h);camH=p.h;progress=n;car.u=33;clock=n/17+3;
   for(let bot of field.bots){bot.s=n*2+10+bot.id*7.5;bot.v=33}
   field.time=clock;function capture(){displayGame(0);requestAnimationFrame(capture)} requestAnimationFrame(capture);""".replace('INDEX',str(pos))
  with tempfile.TemporaryDirectory() as d:
   f=Path(d)/'check.html';f.write_text(source.replace('setupLobby();last=performance.now();requestAnimationFrame(frame)','setupLobby();'+script))
   p=subprocess.run(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','--headless','--use-angle=metal','--enable-gpu','--no-first-run','--no-default-browser-check','--user-data-dir='+d+'/profile','--window-size='+('1366,768' if lite else '1920,1080'),'--screenshot='+name+str(pos)+'.png','--virtual-time-budget=1200',f.as_uri()],capture_output=True)
   print(name,pos,p.returncode,p.stderr[-90:])
