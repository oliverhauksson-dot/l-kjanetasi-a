// The line of the mountain circuit, worked out from its 32 bends, so that nothing of it has to be downloaded.
// route: a station every 2 m, [x, y, height, how much it leans]. corners: [station, radius (minus is to the left), length].
// (From the original's circuit.py. city.js puts the harbour's line in their place.)
const route=[],corners=[];
{
 const {sin,cos,tan,atan2,hypot,sqrt,abs,min,max,round,PI}=Math,stations=5400;
 // Every bend: where the straights would meet [x, y, in the upper half or the lower one], and its radius in metres.
 const bends=[[0,0,0,285],[490,320,0,315],[850,95,0,215],[1200,320,0,210],[1530,210,0,270],[1870,390,0,240],[2380,240,0,118],[2190,-120,0,175],
  [1800,-70,0,230],[1550,-375,0,170],[1220,-240,0,270],[790,-450,0,87],[1060,-805,0,162],[1530,-660,0,310],[1880,-850,0,260],[2300,-535,0,155],
  [2770,-635,0,275],[3070,-900,0,160],[2760,-1320,0,205],[2770,-75,-1,160],[3300,-490,-1,82],[2880,-720,-1,280],[2410,-520,-1,210],[2120,-950,-1,135],
  [1690,-1140,-1,285],[1350,-930,-1,168],[990,-1130,-1,200],[450,-940,-1,88],[710,-520,-1,150],[1170,-530,-1,82],[930,-65,-1,210],[0,0,-1,260]];
 // Heights: [metres driven, height], with smooth slopes between them.
 const climbs=[[0,42],[280,42],[930,68],[1960,0],[2460,26],[2950,9],[3670,62],[3990,48],[4850,135],[5320,107],[6150,185],[6600,162],[7190,177],[8430,44],[8790,62],
  [9240,29],[9580,51],[10030,31],[10500,42],[10800,42]];
 let k=0;
 const heights=Array.from({length:stations},(_,i)=>{
  const s=i*2;while(climbs[k+1][0]<=s)k++;
  const [x,h]=climbs[k],[u,v]=climbs[k+1];return h+(v-h)*(.5-.5*cos(PI*(s-x)/(u-x)))
 });
 const steps=heights.map((z,i)=>sqrt(4-(heights[(i+1)%stations]-z)**2)),whole=steps.reduce((a,b)=>a+b,0);
 const angle=a=>{a%=2*PI;return a>PI?a-2*PI:a< -PI?a+2*PI:a},on=([x,y],h,t)=>[x+sin(h)*t,y+cos(h)*t];
 // Straights and bends for a map of this width and height: [start, length, from, direction, radius or 0].
 function line(wide,high){
  const at=bends.map(([x,y,low,r])=>[x*wide,y*.64+low*high,r]);
  const turns=at.map((p,i)=>{
   const before=at[(i+31)%32],after=at[(i+1)%32],d=[p[0]-before[0],p[1]-before[1]],e=[after[0]-p[0],after[1]-p[1]];
   const h=atan2(...d),a=angle(atan2(...e)-h),t=min(.46*min(hypot(...d),hypot(...e)),p[2]*tan(abs(a/2)));
   return [on(p,h,-t),on(p,h+a,t),h,a,t/tan(a/2)]
  });
  const out=[];let s=0,first;
  turns.forEach(([p,q,h,a,r],i)=>{
   const from=turns[(i+31)%32][1],l=hypot(from[0]-p[0],from[1]-p[1]);
   out.push([s,l,from,h,0]);s+=l;first??=l;out.push([s,r*a,p,h,r]);s+=r*a
  });
  return {out,first,total:s}
 }
 // The width and the height that make the lap 10.8 km and the first straight 1.4 km long.
 let wide=.75,high=1850,way;
 for(let i=0;i<48;i++){way=line(wide,high);high+=1424-way.first;wide+=(whole-way.total+way.first-1424)*.000074}
 const start=400,xs=[],ys=[];let s=start,at=0;
 for(let i=0;i<stations;i++){
  const u=s%way.total;if(u<way.out[at][0])at=0;while(way.out[at+1]&&way.out[at+1][0]<=u)at++;
  const [a,,p,h,r]=way.out[at];
  const [x,y]=r?on(p,h+.5*(u-a)/r,2*r*sin(.5*(u-a)/r)):on(p,h,u-a);xs.push(x);ys.push(y);s+=steps[i]
 }
 const smooth=(p,n)=>p.map((_,i)=>{let sum=0;for(let j=i-n;j<=i+n;j++)sum+=p[(j+stations)%stations];return sum/(2*n+1)});
 const [X,Y,Z]=[xs,ys,heights].map(p=>smooth(smooth(p,3),3)),next=i=>(i+1)%stations,back=i=>(i+stations-1)%stations;
 const way2=X.map((_,i)=>atan2(X[next(i)]-X[back(i)],Y[next(i)]-Y[back(i)]));
 const lean=smooth(smooth(way2.map((_,i)=>max(-.085,min(.085,11*angle(way2[next(i)]-way2[back(i)])/4))),12),12);
 const cut=(v,n)=>+v.toFixed(n);
 for(let i=0;i<stations;i++)route.push([cut(X[i]-X[0],4),cut(Y[i]-Y[0],4),cut(Z[i],4),cut(lean[i],6)]);
 let driven=0;const metres=steps.map(d=>driven+=d);
 for(let i=1;i<way.out.length;i+=2){const [a,l,,,r]=way.out[i];corners.push([metres.findIndex(d=>d>a-start)+1,round(r),round(l)])}
}
