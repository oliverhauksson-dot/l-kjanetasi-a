// The slow flight that plays when the page opens: one round over Manhattan, along the points below, about nine minutes long.
// Each point: [latitude, longitude], height in metres, compass heading, look up or down (degrees).
const POINTS=[
  [[40.7352,-73.9985],250,42,-7],   // Greenwich Village, towards Midtown
  [[40.7425,-73.9935],280,40,-9],
  [[40.7505,-73.9925],330,28,-11],  // past the towers of 34th Street
  [[40.7572,-73.9895],300,22,-19],  // Times Square
  [[40.7650,-73.9868],340,40,-12],  // Columbus Circle and the south end of the park
  [[40.7728,-73.9752],210,52,-15],  // over Central Park
  [[40.7835,-73.9665],180,48,-13],
  [[40.7905,-73.9560],220,110,-12], // the corner of the park, and round
  [[40.7850,-73.9445],250,190,-9],
  [[40.7720,-73.9490],240,214,-8],  // down the East River side, the skyline ahead
  [[40.7590,-73.9590],260,232,-9],
  [[40.7475,-73.9660],250,262,-8],
  [[40.7365,-73.9740],240,262,-8],
  [[40.7250,-73.9790],200,238,-10], // East Village
  [[40.7165,-73.9870],210,232,-9],  // Lower East Side, towards Downtown
  [[40.7095,-73.9960],240,262,-7],
  [[40.7010,-74.0045],230,300,-6],  // round the tip of the island
  [[40.6965,-74.0165],220,350,-4],
  [[40.7015,-74.0275],210,45,-3],
  [[40.7120,-74.0265],230,75,-5],   // up the Hudson
  [[40.7230,-74.0205],240,72,-7],
  [[40.7305,-74.0110],250,58,-8],
]
export function makeTour(ll){
  const P=POINTS.map(([a,h,c,t])=>[...ll(...a),h,c,t]),n=P.length
  for(let i=1;i<n;i++)P[i][3]=P[i-1][3]+((P[i][3]-P[i-1][3])%360+540)%360-180 // always turn the short way
  const back=P[n-1][3]+((P[0][3]-P[n-1][3])%360+540)%360-180-P[0][3]
  // the time each stretch takes: higher up it may go a little faster
  const at=[0];for(let i=0;i<n;i++){const a=P[i],b=P[(i+1)%n];at.push(at[i]+Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])/(24+.13*(a[2]+b[2])/2))}
  const all=at[n],get=(i,k)=>P[(i+n)%n][k]+(k==3?back*Math.floor(i/n):0),time=i=>at[(i+n)%n]+all*Math.floor(i/n)
  const slope=(i,k)=>{const a=time(i-1),b=time(i),c=time(i+1),u=(get(i,k)-get(i-1,k))/(b-a),v=(get(i+1,k)-get(i,k))/(c-b);return(u*(c-b)+v*(b-a))/(c-a)}
  const where=t=>{t=(t%all+all)%all;let i=0;while(at[i+1]<=t)i++;const d=at[i+1]-at[i],s=(t-at[i])/d,s2=s*s,s3=s2*s
    return[0,1,2,3,4].map(k=>(2*s3-3*s2+1)*get(i,k)+(s3-2*s2+s)*d*slope(i,k)+(3*s2-2*s3)*get(i+1,k)+(s3-s2)*d*slope(i+1,k))}
  // the moment of the flight that is closest to a place
  const nearest=(x,y)=>{let b=1e9,o=0;for(let t=0;t<all;t+=1){const p=where(t),d=Math.hypot(p[0]-x,p[1]-y);if(d<b){b=d;o=t}}return o}
  return{where,nearest,all}
}
