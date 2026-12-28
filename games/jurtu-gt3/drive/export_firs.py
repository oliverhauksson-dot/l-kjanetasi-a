"""Run in Blender on Poly Haven's fir_sapling_medium.blend (1K)."""
import bpy, os, array, base64, json
models=[]
for letter in 'abc':
 o=bpy.data.objects['fir_sapling_medium_'+letter+'_LOD2']
 mesh=o.data
 height=o.dimensions.z
 group=[]
 for twig in [False,True]:
  v=array.array('f');ids=array.array('H');seen={}
  for t in mesh.loop_triangles:
   if (t.material_index==1)!=twig:continue
   for i,j in zip(t.vertices,t.loops):
    x,y,z=mesh.vertices[i].co/height
    u,w=mesh.attributes["UVMap"].data[j].vector[:2]
    key=(y,z,x,u,w)
    if key not in seen:seen[key]=len(seen);v.extend(key)
    ids.append(seen[key])
  print(letter,twig,len(seen),len(ids)//3)
  group.append([base64.b64encode(a).decode() for a in (v,ids)])
 models.append(group)
open(os.path.join(os.path.dirname(__file__),'firs.js'),'w').write('const firModels='+json.dumps(models)+';')
