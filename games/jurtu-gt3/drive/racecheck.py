from pathlib import Path
s=Path('../Jurtu-GT3.html').read_text()
for label,step in [('gridstart',0),('pack',860)]:
 Path('/tmp/gtplants/'+label+'.html').write_text(s.replace('setupLobby();last=',f'setupLobby();startEvent();for(let j=0;j<{step};j++)tick({{gas:1,brake:0,turn:0}});last='))
