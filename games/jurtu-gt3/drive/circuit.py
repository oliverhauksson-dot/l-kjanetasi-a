"""Rounded tangents. Solve horizontal scale and straight for 3-D lap length."""
import math as m,json
from bisect import bisect_right
# x northing shown as second coordinate. Target radius in metres.
def layout(w,H):
 return [(x*w,y*.64+h*H,r) for x,y,h,r in [
 (0,0,0,285),(490,320,0,315),(850,95,0,215),(1200,320,0,210),
 (1530,210,0,270),(1870,390,0,240),(2380,240,0,118),(2190,-120,0,175),
 (1800,-70,0,230),(1550,-375,0,170),(1220,-240,0,270),(790,-450,0,87),
 (1060,-805,0,162),(1530,-660,0,310),(1880,-850,0,260),(2300,-535,0,155),
 (2770,-635,0,275),(3070,-900,0,160),(2760,-1320,0,205),(2770,-75,-1,160),
 (3300,-490,-1,82),(2880,-720,-1,280),(2410,-520,-1,210),(2120,-950,-1,135),
 (1690,-1140,-1,285),(1350,-930,-1,168),(990,-1130,-1,200),(450,-940,-1,88),
 (710,-520,-1,150),(1170,-530,-1,82),(930,-65,-1,210),(0,0,-1,260)]]
def diff(p,q):return p[0]-q[0],p[1]-q[1]
def shift(p,h,t):return p[0]+m.sin(h)*t,p[1]+m.cos(h)*t
def turns(w,H):
 P=layout(w,H);A=[]
 for i,p in enumerate(P):
  d=diff(p,P[i-1]);e=diff(P[(i+1)%32],p);h=m.atan2(*d);a=m.remainder(m.atan2(*e)-h,2*m.pi)
  t=min(.46*min(m.hypot(*d),m.hypot(*e)),p[2]*m.tan(abs(a/2)))
  R=t/m.tan(a/2);A.append((shift(p,h,-t),shift(p,h+a,t),h,a,R))
 return A
def solve(w,H):
 A=turns(w,H);out=[];s=0
 for i,(p,q,h,a,R) in enumerate(A):
  l=m.dist(A[i-1][1],p);out.append((s,l,A[i-1][1],h,0));s+=l
  if not i:straight=l
  out.append((s,R*a,p,h,R));s+=R*a
 return out,straight,s
# station in 3D metres, metres above low point
keys=[(0,42),(280,42),(930,68),(1960,0),(2460,26),(2950,9),(3670,62),(3990,48),(4850,135),(5320,107),(6150,185),(6600,162),(7190,177),(8430,44),(8790,62),(9240,29),(9580,51),(10030,31),(10500,42),(10800,42)]
def elevation(s):
 i=bisect_right([k[0] for k in keys],s)-1
 x,h=keys[i];u,v=keys[i+1]
 return h+(v-h)*(.5-.5*m.cos(m.pi*(s-x)/(u-x)))
N=5400
Z=[elevation(i*2) for i in range(N)]
ds=[m.sqrt(4-(Z[(i+1)%N]-z)**2) for i,z in enumerate(Z)]
w=.75;H=1850
for i in range(48):
 out,l,total=solve(w,H);H+=1424-l;w+=(sum(ds)-total+l-1424)*.000074
print('scale',w,H,'straight',l,total)
start=400;s=start;ps=[]
for i in range(N):
 u=s%total
 a,L,o,h,R=next(r for r in reversed(out) if r[0]<=u)
 ps.append(shift(o,h+.5*(u-a)/R,2*R*m.sin(.5*(u-a)/R)) if R else shift(o,h,u-a))
 s+=ds[i]
def smooth(p,n):
 return [sum(p[j%N] for j in range(i-n,i+n+1))/(2*n+1) for i in range(N)]
X,Y=zip(*ps)
X,Y,Z=[smooth(smooth(list(p),3),3) for p in (X,Y,Z)]
D=[m.atan2(X[(i+1)%N]-X[i-1],Y[(i+1)%N]-Y[i-1]) for i in range(N)]
K=[m.remainder(D[(i+1)%N]-D[i-1],2*m.pi)/4 for i in range(N)]
bank=smooth(smooth([max(-.085,min(.085,11*k)) for k in K],12),12)
outpts=[[round(x-X[0],4),round(y-Y[0],4),round(z,4),round(b,6)] for x,y,z,b in zip(X,Y,Z,bank)]
S=[0]
for d in ds:S.append(S[-1]+d)
corners=[]
for i,(a,L,o,h,R) in enumerate(out[1::2]):
 n=bisect_right(S,a-start);corners.append([n,round(R),round(L)])
 print(i+1,n*2,round(R),round(m.degrees(L/R)))
print('distance',sum(m.dist(p[:3],outpts[i-1][:3]) for i,p in enumerate(outpts)),'range',min(Z),max(Z),'max grade',max(abs(z-Z[i-1]) for i,z in enumerate(Z))/2)
open('route.js','w').write('const route='+json.dumps(outpts,separators=(',',':'))+',corners='+json.dumps(corners)+';')
