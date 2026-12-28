"""Build two independent cars from section drawings. Blender X runs nose to tail."""
import bpy as b, bmesh, os, math, sys
from math import sin,cos,pi,sqrt,exp
from mathutils import Vector
from pathlib import Path
D=Path(__file__).resolve().parent
ops=b.ops
def material(name,c,metal=0,rough=.34,light=0):
 m=b.data.materials.new(name);m.diffuse_color=(*c,1);m.use_nodes=True
 sh=m.node_tree.nodes.get('Principled BSDF')
 for n,v in [('Base Color',(*c,1)),('Metallic',metal),('Roughness',rough),('Emission Color',(*c,1)),('Emission Strength',light)]:sh.inputs[n].default_value=v
 return m
def empty(name):
 o=b.data.objects.new(name,None);scene.collection.objects.link(o);return o
def mount(o,name,m,parent=None,smooth=True):
 o.name=name;o.data.materials.append(m);o.parent=parent or root
 if o.type=='MESH' and smooth:
  for f in o.data.polygons:f.use_smooth=True
 return o
def mesh(name,v,f,m,parent=None,smooth=True):
 d=b.data.meshes.new(name);d.from_pydata(v,[],f);d.update()
 o=b.data.objects.new(name,d);scene.collection.objects.link(o)
 return mount(o,name,m,parent,smooth)
def grid(name,rows,m,flip=False):
 n=len(rows[0]);f=[]
 for i in range(len(rows)-1):
  for j in range(n-1):
   a=i*n+j;q=[a,a+n,a+n+1,a+1];f.append(q[::-1] if flip else q)
 return mesh(name,sum(rows,[]),f,m)
def ell(name,p,r,m,parent=None,ang=0):
 ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,location=p)
 o=b.context.object;o.scale=r;o.rotation_euler.y=ang
 return mount(o,name,m,parent)
def tube(name,pts,r,m,parent=None,loop=False):
 d=b.data.curves.new(name,'CURVE');d.dimensions='3D';d.bevel_depth=r;d.bevel_resolution=2;d.resolution_u=5
 sp=d.splines.new('BEZIER');sp.bezier_points.add(len(pts)-1)
 for a,p in zip(sp.bezier_points,pts):
  a.co=p;a.handle_left_type=a.handle_right_type='AUTO'
 sp.use_cyclic_u=loop
 o=b.data.objects.new(name,d);scene.collection.objects.link(o);return mount(o,name,m,parent)
def block(name,p,d,m,r=.01,parent=None,ang=0):
 ops.mesh.primitive_cube_add(size=1,location=p)
 o=b.context.object
 for v in o.data.vertices:v.co=Vector(tuple(v.co[i]*d[i] for i in range(3)))
 o.rotation_euler.y=ang
 mod=o.modifiers.new('Soft edges','BEVEL');mod.width=r;mod.segments=3;mod.harden_normals=True
 return mount(o,name,m,parent,False)
def disc(name,p,r,w,m,parent=None,side=False):
 ops.mesh.primitive_cylinder_add(vertices=48,radius=r,depth=w,location=p,rotation=(pi/2,0,0) if side else (0,pi/2,0))
 o=b.context.object;mod=o.modifiers.new('Rim','BEVEL');mod.width=min(.009,w*.26);mod.segments=2
 return mount(o,name,m,parent,False)
def ring(name,p,r,t,m,parent=None,side=False):
 ops.mesh.primitive_torus_add(major_segments=48,minor_segments=8,major_radius=r,minor_radius=t,location=p,rotation=(pi/2,0,0) if side else (0,pi/2,0))
 return mount(b.context.object,name,m,parent)
def seq(a,z,n):return [a+(z-a)*i/n for i in range(n+1)]
def interp(table,x):
 for i in range(len(table)-1):
  a,c=table[i:i+2]
  if x<=c[0]:break
 l,h=table[max(0,i-1)],table[min(i+2,len(table)-1)]
 d=c[0]-a[0];u=max(0,min(1,(x-a[0])/d))
 return [a[k]+(c[k]-a[k])*u*u*(3-2*u)+d*u*(1-u)*((1-u)*(c[k]-l[k])/(c[0]-l[0])-u*(h[k]-a[k])/(h[0]-a[0])) for k in range(1,len(a))]
def width(x):return interp(sections,x)[0]
def arch(x):
 d=abs(abs(x)-1.36)
 if d<.393:return .35+sqrt(.393**2-d*d)
 return max(.112,.35-(d-.393)*19)
def top(x,t,j,off=0):
 w,h,f=interp(sections,x)
 z=h+(f-h)*sin(t*pi*.60)**(3 if lt else 5)-.047*t**14
 if not lt:z-=.064*exp(-((t-.48)/.21)**2-((x+1.52)/.65)**2)
 return (x+rounding(x)*t*t,j*w*t,z+off)
def rounding(x):return (.21 if lt else .31)*max(0,1-(x-front)/.67)**2-(.41 if lt else .165)*max(0,1-(rear-x)/.52)**2
def flank(x,z,j,off=.0):
 w,h,f=interp(sections,x);edge=top(x,1,j)[2];u=max(0,min(1,(edge-z)/max(.01,edge-arch(x))))
 cut=exp(-((x-.25)/.73)**4)
 tuck=(.075*max(0,1-(x-front)/.56)**2-.108*max(0,1-(rear-x)/.49)**2)
 return (x+rounding(x)+tuck*u**3,j*(w+off-.036*u*u-(.036 if lt else .075)*sin(pi*u)*cut),z)
def skin():
 xs=sorted(set(seq(front,rear,140)+[a*1.36+j*d for a in [-1,1] for j in [-1,1] for d in [.38,.39,.393,.397,.402,.406,.41]]))
 for j in [-1,1]:
  panel=grid('Shoulder and bonnet',[[top(x,t,j) for t in seq(0,1,32)] for x in xs],paint,j<0)
  bm=bmesh.new();bm.from_mesh(panel.data)
  bmesh.ops.delete(bm,geom=[f for f in bm.faces if -.679<f.calc_center_median().x<.58 and abs(f.calc_center_median().y)<.66],context='FACES')
  bm.to_mesh(panel.data);bm.free()
  grid('Flank',[[flank(x,z,j) for z in seq(top(x,1,j)[2],arch(x),14)] for x in xs],paint,j<0)
  for a in [-1,1]:
   x0=a*1.36
   ps=[flank(x,arch(x),j,.001) for x in xs if abs(x-x0)<.413]
   grid('Wheel well',[[p,(p[0],j*.685,p[2])] for p in ps],black)
   tube('Rolled lip',ps,.009,paint)
  for x in [front,rear]:
   rows=[]
   for t in seq(0,1,32):
    xx,y,z=top(x,t,j)
    rows.append([(xx+(.075 if x==front else -.108)*t**4*u**3,y*(1-.036*u*u/width(x)),z*(1-u)+.112*u) for u in seq(0,1,12)])
   grid('Fascia',rows,paint,(x==rear)==(j==1))
  for x1,x2 in [(front,-1.78),(1.78,rear)]:
   tube('Corner skirt',[flank(x,.124,j,.014) for x in seq(x1,x2,16)],.033,carbon)
  tube('Rocker blade',[flank(x,.12,j,.036) for x in seq(-.95,.95,15)],.035,carbon)
  tube('Rocker inlay',[flank(x,.15,j,.045) for x in seq(-.92,.92,15)],.007,trim)
 block('Flat floor',((front+rear)/2,0,.117),(rear-front-.21,1.43,.065),carbon,.03)
 for x in [front,rear]:
  tube('Lower blade',[(x+rounding(x)*t*t+(.075 if x==front else -.108)*t**4+(-.028 if x==front else .02),width(x)*t,.117) for t in seq(-1,1,24)],.035,carbon)
def cab(x,t,j):
 w,h,base=interp(canopy,x)
 return x,j*w*sin(t*1.46),base+(h-base)*cos(t*pi/2)**.76
def cockpit():
 xs=seq(canopy[0][0],canopy[-1][0],88)
 for j in [-1,1]:
  grid('Bubble glass',[[cab(x,t,j) for t in seq(0,1,24)] for x in xs],glass,j<0)
  grid('Roof cap',[[tuple(Vector(cab(x,t,j))+Vector((0,j*.006,.009))) for t in seq(0,.44,10)] for x in seq(-.18 if lt else -.24,.85 if lt else .62,24)],carbon if not lt else paint,j<0)
  tube('Glass seal',[cab(x,1,j) for x in xs],.021,black)
  tube('Roof rail',[cab(x,.44,j) for x in seq(-.2,.78 if lt else .6,14)],.015,trim if lt else paint)
  for x1,x2 in [(-.84,-.2),(.94 if lt else .74,.58)]:
   tube('Pillar',[cab(x1+(x2-x1)*u,1-.56*u,j) for u in seq(0,1,12)],.026,carbon)
  for x in [-.19,.61]:
   tube('Header',[cab(x,t,j) for t in seq(0,.44,10)],.016,carbon)
  ell('Bucket',( .45,j*.34,.56),(.104,.235,.39),black,ang=.19)
  ell('Headrest',(.49,j*.34,.91),(.09,.125,.12),black)
  block('Harness',(.323,j*.34,.61),(.033,.06,.36),trim,.014,ang=.16)
 block('Dashboard',(-.52,0,.61),(.52,1.47,.229),carbon,.045)
 block('Console',(-.17,0,.402),(.93,.196,.307),black,.042)
 block('Console plate',(-.127,0,.557),(.42,.176,.015),steel,.006)
 block('Bulkhead',(.56,0,.503),(.15,1.44,.526),carbon,.061)
 for j in [-1,1]:
  block('Door card',(-.05,j*.699,.473),(1.33,.119,.438),black,.048)
  tube('Door insert',[(-.57,j*.639,.622),(-.03,j*.638,.553),(.27,j*.64,.565)],.012,trim)
  for i in range(4):ell('Console switch',(-.259+i*.085,j*.044,.565),(.018,.018,.011),red if i==0 else black)
 tube('Dash accent',[(-.253,y,.596) for y in [-.68,-.22,0,.38,.68]],.008,trim)
 for y in [-.597,-.098,.113,.569]:
  disc('Vent',(-.259,y,.655),.051,.024,black)
  ring('Vent trim',(-.242,y,.655),.048,.005,trim)
  for i in range(-2,3):block('Vent vane',(-.243,y,.655+i*.013),(.008,.077,.004),steel,.002)
 block('Rearview housing',(-.282,0,.99),(.041,.241,.074),black,.013)
 tube('Rearview bracket',[(-.298,0,.99),(-.34,0,1.08)],.013,black)
 block('Column',(-.225,-.341,.546),(.203,.087,.094),black,.023)
 block('Display surround',(-.285,-.341,.732),(.054,.313,.145),black,.02)
 wheel=empty('Steering hub')
 tube('Steering rim',[(-.125,-.341+.158*cos(a),.566+.127*sin(a)) for a in seq(0,2*pi,20)[:-1]],.02,black,wheel,True)
 block('Steering spoke',(-.125,-.341,.566),(.05,.30,.061),carbon,.018,wheel)
 for j in [-1,1]:
  for i in range(3):ell('Switch',(-.097,-.341+j*(.065+.024*i),.57),(.008,.008,.008),trim if i else red,wheel)
 for j in [-1,1]:
  block('Mirror bezel',(-.477,j*1.073,.897),(.039,.195,.083),black,.017)
  ell('Mirror housing',(-.518,j*1.073,.903),(.081,.118,.053),paint)
  tube('Mirror stalk',[(-.57,j*.802,.704),(-.63,j*.945,.825),(-.52,j*1.063,.9)],.015 if not lt else .024,trim if not lt else black)
def wheels():
 for a in [-1,1]:
  x=a*1.36
  for j in [-1,1]:
   y=j*.898;outer=j*1.023
   axle=empty(('Front' if a<0 else 'Rear')+(' left' if j>0 else ' right')+' wheel')
   rows=[]
   profile=[(.254,-.124),(.296,-.131),(.334,-.117),(.35,-.094),(.35,.094),(.334,.117),(.296,.131),(.254,.124),(.254,-.124)]
   for r,d in profile:
    rows.append([(x+r*cos(t),y+j*d,.35+r*sin(t)) for t in seq(0,2*pi,64)])
   meshT=grid('Performance radial',rows,rubber);meshT.parent=axle
   for d in [-.064,-.024,.024,.064]:ring('Tread',(x,y+d,.35),.348,.003,black,axle,True)
   ring('Forged lip',(x,outer,.35),.253,.011,steel,axle,True)
   disc('Rotor',(x,j*.974,.35),.221,.025,carbon,axle,True)
   for rr in [.13,.174,.208]:ring('Rotor groove',(x,j*.987,.35),rr,.002,steel,axle,True)
   block('Caliper',(x+.16,j*.996,.35),(.075,.045,.194),trim,.022)
   disc('Hub',(x,outer,.35),.062,.042,black,axle,True)
   ring('Hub trim',(x,j*1.045,.35),.041,.006,trim,axle,True)
   if lt and a<0:
    disc('Aero cover',(x,outer,.35),.247,.023,carbon,axle,True)
    ring('Cover pinstripe',(x,j*1.036,.35),.222,.004,trim,axle,True)
   for i in range(7 if lt else 5):
    ang=i*2*pi/(7 if lt else 5)
    for k in [-1,1]:
     tube('Y spoke',[(x+r*cos(ang+k*da),j*d,.35+r*sin(ang+k*da)) for r,da,d in [(.045,0,1.032),(.139,.044,1.016),(.25,.19,1.022)]],.014,steel if lt else trim,axle)
def fascia(x,y,z,offset=.008):
 t=abs(y)/width(x)
 u=max(0,1-(z-.112)/max(.1,top(x,t,1)[2]-.112))
 return (x+rounding(x)*t*t+(.075 if x==front else -.108)*t**4*u**3+offset*(-1 if x<0 else 1),y*(1-.036*u*u/width(x)),z)
def inset(name,coords,func,m,r=.008,edge=None):
 # Sample a curved patch with a closed boundary and radial interior.
 ctr=[sum(v[i] for v in coords)/len(coords) for i in (0,1)]
 outline=[]
 for i,p in enumerate(coords):
  q=coords[(i+1)%len(coords)]
  outline.extend([(p[0]*(1-u)+q[0]*u,p[1]*(1-u)+q[1]*u) for u in seq(0,1,6)[:-1]])
 rows=[[func(*[ctr[i]*(1-u)+v[i]*u for i in (0,1)]) for v in outline+[outline[0]]] for u in seq(0,1,10)]
 grid(name,rows,m)
 if r:tube(name+' rim',rows[-1][:-1],r,edge or carbon,loop=True)
def style():
 F=lambda y,z:fascia(front,y,z,.016)
 R=lambda y,z:fascia(rear,y,z,.017)
 for j in [-1,1]:
  f=lambda y,z:F(j*y,z)
  r=lambda y,z:R(j*y,z)
  bonnet=lambda x,t:top(x,t,j,.01)
  side=lambda x,z:flank(x,z,j,.015)
  if lt:
   inset('Intake',[(.274,.149),(.337,.339),(.772,.359),(.844,.302),(.789,.19)],f,black,.014)
   for k in range(3):tube('Grille horizontal',[f(y,.216+k*.042) for y in seq(.34,.79,12)],.006,steel)
   inset('Lamp mask',[(.304,.383),(.77,.398),(.82,.453),(.805,.501),(.316,.468)],f,black)
   for i in range(4):
    y=.372+i*.111
    tube('Matrix LED',[fascia(front,j*(y+d),.425+.047*(y-.38),.037) for d in [-.038,.037]],.017,led)
   inset('Inlet shadow',[(.21,.17),(.75,.18),(.905,.42),(.865,.669),(.68,.643),(.56,.47)],side,carbon,.008)
   tube('Arc',[side(x,z) for x,z in [(-.85,.167),(.21,.171),(.69,.219),(.875,.46),(.83,.61),(.63,.704)]]+[cab(.5,.54,j),cab(.22,.45,j)],.028,trim)
   tube('Lightblade',[fascia(rear,j*y,.443-.058*y**2,.037) for y in seq(0,.72,25)],.017,red)
   tube('Tail accent',[r(y,.406-.055*y**2) for y in seq(0,.72,25)],.012,black)
   inset('Trailing vent',[(.015,.171),(.63,.18),(.707,.342),(.02,.366)],r,black)
   for y in [.43,.56]:
    p=fascia(rear,j*y,.247,.009)
    disc('Titanium outlet',p,.056,.067,steel)
    disc('Exhaust bore',(p[0]+.035,p[1],p[2]),.049,.01,black)
   tube('Longtail seam',[top(x,.66,j,.006) for x in seq(1.12,2.636,28)],.005,black)
  else:
   inset('Split intake',[(.055,.135),(.234,.292),(.495,.37),(.808,.352),(.852,.29),(.79,.14),(.52,.161),(.397,.206),(.301,.165)],f,black,.012)
   for i in range(12):
    y=.25+.046*i
    tube('Intake fin',[f(y,.21),f(y+.018,.289)],.005,carbon)
   tube('Front foil',[fascia(front,j*y,z,.04) for y,z in [(.09,.131),(.32,.182),(.49,.171),(.795,.148)]],.018,carbon)
   inset('Swept lamp pod',[(-2.29,.591),(-2.27,.781),(-2.08,.855),(-1.72,.87),(-1.89,.751),(-2.15,.62)],bonnet,black,.01)
   for x,t,d in [(-2.19,.71,.059),(-2.065,.777,.05),(-1.94,.815,.039)]:
    px,py,pz=bonnet(x,t)
    ell('Lens',(px,py,pz+.007),(d*1.34,d,d*.65),steel,ang=-.45)
    ell('Projector',(px-.014,py,pz+.023),(d*.87,d*.78,d*.47),led,ang=-.45)
   tube('Daylight',[bonnet(x,t) for x,t in [(-2.26,.78),(-2.11,.855),(-1.906,.88),(-1.65,.879)]],.009,led)
   inset('Heat extractor',[(-1.88,.26),(-1.28,.32),(-1.13,.51),(-1.43,.47)],bonnet,carbon,.007)
   tube('Bonnet crease',[bonnet(x,t) for x,t in [(-2.36,.105),(-2.04,.245),(-1.67,.345),(-1.15,.568)]],.006,trim)
   inset('Brake duct',[(.085,.153),(.58,.422),(.728,.602),(.906,.652),(.803,.263),(.66,.157)],side,black,.013)
   tube('Air guide',[side(x,z) for x,z in [(-.29,.174),(.085,.192),(.57,.452),(.727,.623),(.92,.667)]],.022,paint)
   inset('Rear mesh',[(.023,.175),(.828,.185),(.854,.547),(.636,.62),(.17,.58),(.16,.39)],r,black,.012)
   for y in [.494,.717]:
    px,py,pz=fascia(rear,j*y,.46,.038)
    disc('Lamp well',(px,py,pz),.109,.072,carbon)
    ring('Rear halo',(px+.041,py,pz),.081,.015,red)
    disc('Tail centre',(px+.04,py,pz),.054,.014,black)
   for z in [.454,.592]:
    disc('Central exhaust',(rear+.013,j*.071,z),.067,.085,steel)
    disc('Exhaust bore',(rear+.059,j*.071,z),.054,.014,black)
   grid('Air brake',[[top(x,t,j,.014+(x-1.878)*.17) for t in seq(.39,.88,16)] for x in seq(1.88,2.266,14)],paint)
   tube('Brake edge',[top(2.26,t,j,.081) for t in seq(.4,.88,14)],.009,carbon)
  for i in range(4):
   y=j*(.095+i*.16)
   block('Diffuser strake',(rear-.215+rounding(rear)*(y/width(rear))**2,y,.119),(.491,.022,.127),carbon,.005,ang=-.095)
  for i in range(9):
   x=(1.77 if lt else 1.17)+i*.066
   tube('Engine louvre',[top(x,t,j,.014) for t in seq(.03,.405,10)],.015,carbon)
  tube('Door reveal',[side(x,z) for x,z in [(-.756,.667),(-.793,.412),(-.69,.227),(-.41,.184),(.04,.186),(.36,.339),(.556,.62)]],.005,black)
 if lt:
  inset('Horseshoe',[(-.174,.129),(-.245,.359),(-.206,.451),(-.112,.494),(0,.501),(.112,.494),(.206,.451),(.245,.359),(.174,.129)],F,black,.017,trim)
  for y in seq(-.157,.157,11):tube('Grille vane',[fascia(front,y,z,.024) for z in [.154,.452]],.004,carbon)
  tube('Dorsal spine',[cab(x,0,1) for x in seq(.17,1.74,25)]+[top(x,0,1,.012) for x in seq(1.93,2.68,18)],.016,trim)
 else:
  grid('Central spear',[[top(x,t,1,.008) for t in seq(-.09,.09,8)] for x in seq(front,-1.12,24)],carbon)
def branding():
 for i,name in enumerate(('jurtu','pisteday')):
  m=material(name,(1,1,1));nodes=m.node_tree.nodes;tex=nodes.new('ShaderNodeTexImage')
  tex.image=b.data.images.load(str(D/(name+'.png')));tex.image.pack()
  m.node_tree.links.new(tex.outputs[0],nodes.get('Principled BSDF').inputs['Base Color'])
  for j in [-1,1]:
   z=.525-i*.146
   pos=lambda a,h:flank(-.302-j*a,z+h,j,.01)
   vs=[pos(-.367+.115*u,.115*v) for u,v in [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]]
   o=mesh(name+' badge',vs,[(0,1,2,3)],m);uv=o.data.uv_layers.new()
   for k,pt in enumerate([(0,0),(1,0),(1,1),(0,1)]):uv.data[k].uv=pt
   ops.object.text_add();o=b.context.object;o.data.body=['jurtu.com','pisteday.app'][i];o.data.align_x='CENTER';o.data.align_y='CENTER';o.data.shear=.17
   ops.object.convert(target='MESH');o=b.context.object
   scale=.533/o.dimensions.x
   for v in o.data.vertices:v.co=pos(.025+scale*v.co.x,scale*v.co.y)
   mount(o,name+' lettering',white,smooth=False)
def setup():
 global root,scene,paint,black,carbon,steel,trim,red,led,rubber,glass,white
 ops.wm.read_factory_settings(use_empty=True);scene=b.context.scene;root=empty('Aero LT' if lt else 'Vela R')
 paint=material('Amethyst',(.018,.147,.49) if lt else (.59,.019,.009),.48,.21)
 black=material('Obsidian',(.006,.009,.014));carbon=material('Woven carbon',(.019,.023,.032),.31)
 steel=material('Forged silver',(.34,.39,.42),.76,.22)
 trim=material('Glacier trim' if lt else 'Champagne',(.61,.81,.95) if lt else (.72,.435,.143),.62,.22)
 red=material('Ruby',(.91,.003,.009),light=2);led=material('LED',(.82,.94,1),light=3)
 rubber=material('Slick',(.014,.015,.019),rough=.78)
 glass=material('Tinted polycarbonate',(.017,.036,.061),.23,.15)
 glass.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value=.72
 white=material('Porcelain',(.94,.94,.96))
for key in ['vela','aero']:
 lt=key=='aero';setup()
 # Longitudinal stations, half beam, centreline and haunch heights.
 if lt:
  sections=[(-2.34,.899,.533,.553),(-2.12,.99,.584,.653),(-1.7,1.047,.657,.805),(-1.36,1.055,.701,.838),(-1,1.038,.732,.795),(-.66,.977,.738,.745),(0,.954,.712,.705),(.7,1.009,.718,.746),(1.36,1.072,.81,.834),(1.77,1.04,.772,.781),(2.29,.929,.651,.664),(2.7,.786,.504,.546)]
  canopy=[(-1.28,.546,.658,.634),(-.94,.708,.84,.665),(-.37,.783,1.096,.693),(.103,.798,1.166,.667),(.51,.771,1.129,.68),(1.15,.609,.977,.715),(1.85,.359,.739,.667)]
 else:
  sections=[(-2.387,.906,.378,.459),(-2.14,1.004,.469,.593),(-1.74,1.049,.568,.783),(-1.36,1.066,.634,.863),(-.96,1.038,.688,.78),(-.56,.938,.721,.691),(0,.934,.679,.645),(.7,.987,.69,.741),(1.36,1.084,.736,.871),(1.86,1.045,.72,.809),(2.27,.943,.688,.677)]
  canopy=[(-1.138,.561,.635,.592),(-.91,.719,.811,.638),(-.346,.776,1.117,.619),(.096,.758,1.181,.598),(.471,.701,1.141,.641),(.89,.542,.945,.689),(1.245,.369,.692,.651)]
 front,rear=sections[0][0],sections[-1][0]
 skin();cockpit();wheels();style();branding()
 for o in scene.objects:
  if o.type=='MESH' and o.name.startswith(('Performance','Flank','Shoulder','Fascia','Bubble','Roof cap')):
   bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.00001);bm.to_mesh(o.data);bm.free()
 for a in b.context.screen.areas:
  if a.type=='VIEW_3D':
   a.spaces.active.region_3d.view_distance=6;a.spaces.active.region_3d.view_location=(0,0,.56);a.spaces.active.shading.color_type='MATERIAL'
 ops.object.select_all(action='DESELECT');b.context.preferences.filepaths.save_version=0
 ops.wm.save_as_mainfile(filepath=str(D/('Jurtu-Aero-LT.blend' if lt else 'Jurtu-Vela-R.blend')))
 import runpy
 runpy.run_path(str(D/'drive/export.py'),init_globals={'variant':key})
