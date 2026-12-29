// Reads the packed numbers of Jurtu GT3: full.bin and lite.bin, with the cars, the hills and the trees.
// A file is one deflated piece: a list of what is in it, then the numbers. Each column of numbers is stored as the steps
// from one number to the next, with all the low bytes first and all the high bytes after them, because that packs best.
// The tools that make these files are not on the site: see "Jurtu GT3" in the README.
async function unpack(bytes){
 let all;
 try{all=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())}
 catch{all=inflate(bytes)} // Browsers from before 2023.
 const start=4+new DataView(all.buffer).getUint32(0,true),{list,meta}=JSON.parse(new TextDecoder().decode(all.subarray(4,start)));
 const find=name=>{const it=list[name];if(!it)throw Error('Not in the data: '+name);return it};
 // Runs through one column: use(place, number).
 function column({n,s,b,o},k,use){
  const low=start+o+k*n,mid=low+s*n,high=mid+s*n;let p=0;
  for(let i=0;i<n;i++){
   const v=all[low+i]|(b>1?all[mid+i]<<8:0)|(b>2?all[high+i]<<16:0);
   p+=v>>>1^-(v&1);use(i,p)
  }
 }
 return {
  meta,
  count:name=>find(name).n,
  // Puts the columns of a list in `out`, where the numbers of one point stand together: `stride` for each point, from `at` on.
  into(name,out,stride,at=0,scale=1){const it=find(name);for(let k=0;k<it.s;k++)column(it,k,(i,v)=>{out[i*stride+at+k]=v*scale})},
  // Directions are stored as a place on a folded-out octahedron.
  directions(name,out,stride,at,bits){
   const it=find(name),m=1/((1<<bits-1)-1);
   column(it,0,(i,v)=>{out[i*stride+at]=v*m});column(it,1,(i,v)=>{out[i*stride+at+1]=v*m});
   for(let i=at,e=it.n*stride;i<e;i+=stride){
    let x=out[i],y=out[i+1];const z=1-Math.abs(x)-Math.abs(y);
    if(z<0){const u=x;x=(1-Math.abs(y))*(u<0?-1:1);y=(1-Math.abs(u))*(y<0?-1:1)}
    const l=1/Math.hypot(x,y,z);out[i]=x*l;out[i+1]=y*l;out[i+2]=z*l
   }
  },
  // Triangles: every corner says how far back from the newest point it is. points: how many there are.
  triangles(name,points){
   const {n,b,o}=find(name),t=n/3,out=new (points<65536?Uint16Array:Uint32Array)(n),from=start+o;let newest=0;
   for(let i=0;i<t;i++)for(let k=0;k<3;k++){
    const at=from+k*t+i,back=all[at]|(b>1?all[at+n]<<8:0)|(b>2?all[at+2*n]<<16:0);
    out[i*3+k]=newest-back;if(!back)newest++
   }
   return out
  }
 }
}
// The same as the browser's own way, for the browsers that don't have it: RFC 1951.
function inflate(src){
 let out=new Uint8Array(src.length*4),n=0,at=0,hold=0,held=0,last=0;
 const bits=c=>{while(held<c){hold|=src[at++]<<held;held+=8}const v=hold&(1<<c)-1;hold>>>=c;held-=c;return v};
 const room=c=>{if(n+c<=out.length)return;const more=new Uint8Array(Math.max(out.length*2,n+c));more.set(out);out=more};
 function table(lengths){
  const count=new Uint16Array(16),next=new Uint16Array(16),order=new Uint16Array(lengths.length);
  for(const l of lengths)count[l]++;count[0]=0;
  for(let i=1;i<16;i++)next[i]=next[i-1]+count[i-1];
  lengths.forEach((l,i)=>{if(l)order[next[l]++]=i});return {count,order}
 }
 function symbol({count,order}){
  let code=0,first=0,index=0;
  for(let l=1;l<16;l++){code|=bits(1);const c=count[l];if(code-c<first)return order[index+code-first];index+=c;first=first+c<<1;code<<=1}
  throw Error('Damaged data')
 }
 const LB=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],LX=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
 const DB=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577],DX=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
 while(!last){
  last=bits(1);const kind=bits(2);
  if(kind===0){hold=held=0;const len=src[at]|src[at+1]<<8;at+=4;room(len);out.set(src.subarray(at,at+len),n);n+=len;at+=len;continue}
  let lit,dist;
  if(kind===1){lit=table(Array.from({length:288},(_,i)=>i<144?8:i<256?9:i<280?7:8));dist=table(Array(30).fill(5))}
  else{
   const a=bits(5)+257,b=bits(5)+1,c=bits(4)+4,small=Array(19).fill(0),all=[];
   for(let i=0;i<c;i++)small[[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15][i]]=bits(3);
   const t=table(small);
   while(all.length<a+b){const s=symbol(t);if(s<16)all.push(s);else{const v=s===16?all[all.length-1]:0;for(let r=s===16?3+bits(2):s===17?3+bits(3):11+bits(7);r--;)all.push(v)}}
   lit=table(all.slice(0,a));dist=table(all.slice(a))
  }
  for(let s;(s=symbol(lit))!==256;){
   if(s<256){room(1);out[n++]=s;continue}
   const len=LB[s-257]+bits(LX[s-257]),d=symbol(dist),back=DB[d]+bits(DX[d]);room(len);
   for(let i=0;i<len;i++,n++)out[n]=out[n-back]
  }
 }
 return out.slice(0,n)
}
if(typeof module!=='undefined')module.exports={unpack,inflate};
