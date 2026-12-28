from pathlib import Path
p=Path('../Jurtu-GT3.html').read_text()
for n,i in [('trees',4484),('peak',3140),('descent',3960),('bridge',1120)]:
 Path(n+'.html').write_text(p+'''<script>
 mode='''+str(int(n=='trees'))+''';near='''+str(i)+''';let pos=track[near];car=new Vehicle(pos.x,pos.y,pos.h);camH=pos.h;
 </script>''')
