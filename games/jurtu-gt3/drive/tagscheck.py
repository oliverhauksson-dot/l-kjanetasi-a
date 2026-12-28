from pathlib import Path
s=Path('../Jurtu-GT3.html').read_text()
for n,code in [('field',"""document.querySelector('[data-tab=gridTab]').click()"""),('names',"""startEvent();phase='drive';started=true;field.time=2;""")]:
 Path('/tmp/gtplants/'+n+'.html').write_text(s.replace('setupLobby();last=',"""eventSeed=0;while(drawGrid(eventSeed).findIndex(o=>o.id===7)!==4)eventSeed++;eventGrid=drawGrid(eventSeed);setupLobby();"""+code+""";last=""").replace("}catch{\n   // Local",'}catch(err){console.log("V12 error "+err.message);\n   // Local').replace("this.node.connect(this.main)","this.node.connect(this.main);console.log('V12 '+this.node.constructor.name)"))
