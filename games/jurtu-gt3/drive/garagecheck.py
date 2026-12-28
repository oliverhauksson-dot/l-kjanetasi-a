from pathlib import Path
s=Path('../Jurtu-GT3.html').read_text()
for name,code in [('garage',"""document.querySelector('[data-tab=paint]').click();$('swatches').children[3].click();$('preview').selectedIndex=1;"""),('finish',"""startEvent();field.time=279;field.player.finish=279;field.bots.forEach((p,i)=>{p.s=10400+i*55;if(i<2)p.finish=251+6*i});best=279;complete()""")]:
 Path('/tmp/gtplants/'+name+'.html').write_text(s.replace('setupLobby();last=',f'setupLobby();{code};last='))
