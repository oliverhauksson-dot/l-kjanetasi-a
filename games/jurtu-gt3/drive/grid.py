import bpy as b,os,json,base64,array
from mathutils import Vector
variant='vela' if 'Vela' in b.data.filepath else 'aero' if 'Aero-LT' in b.data.filepath else ''
s=b.context.scene;s.frame_set(1)
for o in s.objects:
 for m in o.modifiers:
  if m.type=='SUBSURF':m.levels=0
 if 'vinyl' in o.name:
  mod=o.modifiers.new('Game','DECIMATE');mod.ratio=.012
 if o.type=='CURVE':o.data.bevel_resolution=0
 if o.type=='MESH' and 'vinyl' not in o.name and len(o.data.polygons)>80:
  mod=o.modifiers.new('Race','DECIMATE');mod.ratio=.22 if variant else .11

b.context.view_layer.update()
dg=b.context.evaluated_depsgraph_get();parts={}
for o in s.objects:
 if o.type not in ('FONT','MESH','CURVE') or not o.parent or o.hide_render or o.name.startswith(('Studio','Track tick','Edge')):continue
 name=o.name.split('.')[0]
 if o.type=='FONT' and (o.data.body.isdigit() or o.data.body in ['N','KM/H','AERO N']):continue
 if o.type=='FONT' or name in ('LCD','Control','Seat shell','Door card','Grip','Slat','Vent','Dashboard','Dial','Sidewall rib','Lug','Pedal arm','Throttle','Brake','Tube','Rotor','Caliper','Projector'):continue
 if variant and name.startswith(('Console','Bucket','Harness','Tread','Rotor groove','Headrest','Vent','Hub trim','Switch','Glass seal','Display surround','Column','Rearview','Door card','Dash','Bulkhead','Grille vane','Intake fin','Wheel well')):continue
 group='body'
 if o.parent.name.endswith(' wheel'):group=o.parent.name
 if o.parent.name.startswith('Steering'):group='steer'
 if name=='Caliper':
  group=('Front' if o.location.x<0 else 'Rear')+(' left' if o.location.y>0 else ' right')+' brake'
 if name in ['Brake','Throttle']:group=name
 ob=o.evaluated_get(dg);mesh=ob.to_mesh()
 if not mesh:continue
 M=ob.matrix_world;N=M.to_3x3().inverted_safe().transposed()
 mat=ob.active_material
 if not mat:ob.to_mesh_clear();continue
 if group not in ('body',) and not group.endswith(' wheel'):continue
 if mat.name in ('jurtu','pisteday') and name not in ('jurtu logo','pisteday logo','jurtu badge','pisteday badge'):continue
 if group=='body' and mat.name in ('Alcantara','Mirror silver'):continue
 key=(group,mat.name if mat.name in ('Amethyst','Titanium','Champagne','Glacier trim','Forged silver','LED','Ruby','jurtu','pisteday','Porcelain','Tinted polycarbonate','Slick') else 'Carbon')
 if key not in parts:parts[key]=(list(mat.diffuse_color[:3]),array.array('f'))
 dst=parts[key][1]
 uv=mesh.uv_layers.active if mat.name in ('jurtu','pisteday') else None
 verts=[(M@v.co,(N@v.normal).normalized()) for v in mesh.vertices]
 for tri in mesh.loop_triangles:
  flat=None if tri.use_smooth else (N@tri.normal).normalized()
  for i,k in zip(tri.vertices,tri.loops):
   v,n=verts[i];n=flat or n
   dst.extend((v.y,v.z,v.x,n.y,n.z,n.x))
   if uv:dst.extend(uv.data[k].uv)
 ob.to_mesh_clear()
def pack(g,m,c,d):
 stride=8 if m in ('jurtu','pisteday') else 6
 a=array.array('h');indices=array.array('I');seen={}
 for i in range(0,len(d),stride):
  t=tuple(round(v*10000) for v in d[i:i+stride])
  if t not in seen:seen[t]=len(seen);a.extend(t)
  indices.append(seen[t])
 return [g,m,c,base64.b64encode(a).decode(),base64.b64encode(indices).decode()]
with open(os.path.join(os.path.dirname(__file__),variant+'grid.js'),'w') as f:
 f.write('const '+variant+'gridData='+json.dumps([pack(g,m,c,d) for (g,m),(c,d) in parts.items()])+';')
print([(k,len(d)//24) for k,(c,d) in parts.items() if len(d)>200000])
print(set(g for g,m in parts))
