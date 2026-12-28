"""Cluster adjacent vertices by material for distant rivals, leaving the source meshes intact."""
import base64,json,array,math
from pathlib import Path
out={}
for model in ['gt3','vela','aero']:
 name=('' if model=='gt3' else model)+'grid.js'
 groups={}
 for group,material,color,raw,indices in json.loads(Path(name).read_text().split('=',1)[1].strip(';\n')):
  if material in ('jurtu','pisteday','Porcelain','Titanium','Forged silver'):continue
  p=array.array('h',base64.b64decode(raw));idx=array.array('I',base64.b64decode(indices))
  bucket=material if material in ('Amethyst','Ruby','LED') else 'Carbon'
  pts,tris=groups.setdefault(bucket,(array.array('h'),array.array('H')))
  cells={};sums=[];mapping=[];count=len(pts)//6
  scale=365 if material=='Amethyst' else 235 if bucket in ('LED','Ruby') else 550
  for i in range(0,len(p),6):
   key=tuple(round(x/scale) for x in p[i:i+3])
   k=cells.setdefault(key,len(cells));mapping.append(k+count)
   if k==len(sums):sums.append([0]*7)
   for j in range(6):sums[k][j]+=p[i+j]
   sums[k][6]+=1
  for v in sums:
   pts.extend(round(x/v[-1]) for x in v[:3]);d=max(1,math.hypot(*v[3:6]))
   pts.extend(round(x*10000/d) for x in v[3:6])
  seen=set()
  for i in range(0,len(idx),3):
   face=tuple(mapping[x] for x in idx[i:i+3])
   key=tuple(sorted(face))
   if len(set(face))==3 and key not in seen:tris.extend(face);seen.add(key)
 enc=lambda a:base64.b64encode(a).decode()
 out[model]=[[k,enc(p),enc(i)] for k,(p,i) in groups.items()]
 print(model,sum(len(i)//3 for p,i in groups.values()))
Path('distance.js').write_text('const distantCars='+json.dumps(out)+';')
