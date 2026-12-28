import bpy as b,os,math
from mathutils import Vector
D=os.path.dirname(os.path.abspath(__file__))+'/materials/'
m=os.path.basename(b.data.filepath).split('.')[0]
s=b.data.scenes.new('Isolate')
b.context.window.scene=s
s.render.engine='CYCLES';s.cycles.samples=5;s.cycles.transparent_max_bounces=24
s.world=b.data.worlds.new('Ambient');s.world.color=(.83,.88,1)
s.render.film_transparent=True;s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGBA'
s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast'
b.ops.object.light_add(type='SUN');sun=b.context.object;sun.rotation_euler=(.7,-.6,0);sun.data.energy=2.9
b.ops.object.camera_add();cam=s.camera=b.context.object;cam.data.type='ORTHO'
grass='grass' in m
for i,k in enumerate('abc' if not grass else 'ce'):
 name=m+'_'+k+('' if grass else '_LOD1')
 o=b.data.objects.get(name)
 if o is None:print('missing',name);continue
 s.collection.objects.link(o);o.hide_render=False
 b.context.view_layer.update()
 corners=[o.matrix_world@Vector(p) for p in o.bound_box]
 cen=sum(corners,Vector())/8
 cam.location=cen+Vector((0,-35,0));cam.rotation_euler=(math.pi/2,0,0)
 cam.data.ortho_scale=max(o.dimensions)*1.06
 s.render.resolution_percentage=100
 s.render.resolution_y=320 if grass else 1280
 s.render.resolution_x=320 if grass else (620 if m=='fir_tree_01' else 1024)
 s.render.filepath=D+m+k+'.png'
 b.ops.render.render(write_still=True);s.collection.objects.unlink(o)
