// Put right after the city's aerial photos of 2024 (NYC OTI, NYC_Orthos_2024): where the bars of every crossing lie, how deep they are and which way they run,
// where the lane lines of about 3,000 streets really are, red bus lanes, stop lines. Made by build/ortho/. Belongs to one edition of the map, like corners.js
import P from './photodata.js'
export async function photo(D,N){
  const u=await new Response(new Blob([Uint8Array.from(atob(P),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),nh=new DataView(u).getUint32(0,true),z={},T={i1:Int8Array,u1:Uint8Array,i2:Int16Array,i4:Int32Array}
  for(const[n,t,l,d,o]of JSON.parse(new TextDecoder().decode(new Uint8Array(u,4,nh)))){const a=new T[t](u.slice(4+nh+o,4+nh+o+l*T[t].BYTES_PER_ELEMENT));z[n]=d?Int32Array.from(a):a;if(d)for(let i=1;i<l;i++)z[n][i]+=z[n][i-1]}
  if(z.k.length!==D.xk.length||z.sl.length!==D.sl.length){console.warn('photo.js belongs to another edition of the map');return}
  D.zo=[D.xa.slice(),D.xb.slice(),D.xu.slice(),D.xv.slice()];for(const k of['zn','zu','zp','zt','zj','za','zb'])D[k]=z[k]
  for(let i=0;i<D.xk.length;i++){const x=D.xu[i],y=D.xv[i],l=Math.hypot(x,y)||1,r=z.ro[i]/100,v=z.v0[i]-r*l/2;D.xa[i]+=Math.round(-y/l*v);D.xb[i]+=Math.round(x/l*v);D.xu[i]-=Math.round(y*r);D.xv[i]+=Math.round(x*r)}
  D.xk=z.k;D.xw=new Uint8Array(z.k.length);for(let i=0,c=0,q=0;i<z.k.length;i++)if(z.k[i]<2){let m=0;const n=z.zn[c++];for(let j=0;j<n;j++)m+=z.zb[q++]/n;D.xw[i]=Math.min(250,m)}
  D.hy=new Uint8Array(D.gk.length);for(const h of z.hl)D.hy[h]=1           // striped areas between two directions are yellow
  z.hs.forEach((h,j)=>{D.ga[h]=z.ht[j];D.hy[h]+=2*z.hp[j]})                 // which way their stripes run and how far apart
  D.sl=z.sl;D.midx=z.qx;D.midy=z.qy;D.midu=z.qu;D.midv=z.qv
  for(let j=0;j<z.id.length;j++){const i=z.id[j];D.lk[i]=D.lk[i]&~7|z.n[j]|(z.bus[j]&1?64:0);if(z.bus[j]&2)D.lb[i]|=64;D.la[i*3]=z.a0[j];D.la[i*3+1]=z.a1[j];D.la[i*3+2]=z.b0[j];D.ms[i]=z.ms[j];D.mw[i]=z.mw[j]}}
