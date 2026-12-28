from pathlib import Path
import base64,json,os
os.chdir(Path(__file__).resolve().parent)
logos={name:'data:image/png;base64,'+base64.b64encode(Path('../'+name+'.png').read_bytes()).decode() for name in ('jurtu','pisteday')}
assets={a.stem:'data:image/jpeg;base64,'+base64.b64encode(a.read_bytes()).decode() for a in Path('materials').glob('*.jpg')}
assets.update({a.stem:'data:image/png;base64,'+base64.b64encode(a.read_bytes()).decode() for a in Path('materials').glob('*.png') if a.stem.startswith(('grass_medium','needles','coverage'))})
js=['const assets='+json.dumps(assets),'const logos='+json.dumps(logos)]+[Path(name+'.js').read_text() for name in ['three.min','quality','car','vela','aero','dynamics','route','hills','firs','forest','city','world','grid','velagrid','aerogrid','distance','race','guide','v12','exhaust','traffic','sound','opponents','cars','garage','awareness','strategy','effects','replay','engineer','steward','cockpit','detail','presentation','network','weekend','finish','career','play']]
for compact,name in [(False,'Jurtu-GT3'),(True,'Jurtu-GT3-Chromebook')]:
 if compact:
  for a in Path('lite').glob('*.jpg'):assets[a.stem]='data:image/jpeg;base64,'+base64.b64encode(a.read_bytes()).decode()
 js[0]='const compactBuild='+json.dumps(compact)+',assets='+json.dumps(assets)+';'
 Path('../'+name+'.html').write_text(Path('index.tpl').read_text().replace('<!--scripts-->',Path('lobby.html').read_text()+'<!--scripts-->').replace('<!--scripts-->','\n'.join('<script>'+v+'</script>' for v in js)))
