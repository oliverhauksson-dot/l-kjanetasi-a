// Reads the packed files of Jurtu GT3 (land.bin, and the cars in full/ and lite/).
// A file is one deflated piece: a list of what is in it, then the numbers: of each list all the low bytes first and all the
// high bytes after them, because that packs best. The tools that make these files are not on the site: see "Jurtu GT3" in the README.
async function unpack(bytes){
 let all;
 try{all=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())}
 catch{all=inflate(bytes)} // Browsers from before 2023.
 return openPack(all)
}
function openPack(all){
 const start=4+new DataView(all.buffer,all.byteOffset).getUint32(0,true),{lists,...meta}=JSON.parse(new TextDecoder().decode(all.subarray(4,start))),at={};
 let end=start;for(const [name,[n,b]] of Object.entries(lists)){at[name]=[end,n,b];end+=n*b}
 // Gives the numbers of a list one after the other. plain: they are only from 0 up. The others stand there as 0, -1, 1, -2, 2 ...
 function numbers(name,plain){
  if(!at[name])throw Error('Not in the data: '+name);
  const [from,n,b]=at[name],high=from+n,top=high+n;let i=0;
  const next=b===1?()=>all[from+i++]:b===2?()=>all[from+i]|all[high+i++]<<8:()=>all[from+i]|all[high+i]<<8|all[top+i++]<<16;
  return plain?next:()=>{const v=next();return v>>>1^-(v&1)}
 }
 // Shapes, one after the other in the order they were packed. A shape is walked over from triangle to triangle. Behind the side
 // a-b, seen from the point d, the next point is mostly close to a+b-d, so only the difference to that is in the file. A number
 // tells what is there: 0 nothing, 1 a new point, 2 and 3 the point before or after this side on the rim, 4 another old one.
 function pieces(){
  const op=numbers('ops',true),ref=numbers('refs',true),col=[...'xyzuv'].filter(k=>at[k]).map(k=>numbers(k)),dir=at.m?[numbers('m'),numbers('n')]:null;
  const last=new Int32Array(5),guess=new Int32Array(5),was=[0,0];
  // T triangles, n points with s numbers each, and their directions if there are any.
  return (T,n,s=3,directions=false)=>{
   const data=new Int32Array(n*s),index=new Uint32Array(T*3),dirs=directions?new Int32Array(n*2):null,cap=T*3+3;
   const rim=new Int32Array(n).fill(-1),A=new Int32Array(cap),B=new Int32Array(cap),D=new Int32Array(cap),prev=new Int32Array(cap),next=new Int32Array(cap),gone=new Uint8Array(cap),stack=new Int32Array(cap);
   let sides=0,done=0,points=0,top=0;
   const side=(a,b,d)=>{A[sides]=a;B[sides]=b;D[sides]=d;rim[a]=sides;return sides++},join=(p,q)=>{next[p]=q;prev[q]=p};
   while(done<T){
    // A new start: three points, old or new.
    const v=[0,0,0];guess.set(last);
    for(let i=0;i<3;i++){
     const back=ref();
     if(back)v[i]=points-back;else{v[i]=points++;for(let k=0;k<s;k++)data[v[i]*s+k]=last[k]=guess[k]+col[k]()}
     for(let k=0;k<s;k++)guess[k]=data[v[i]*s+k]
    }
    const [a,b,c]=v;index.set(v,done++*3);
    const x=side(b,a,c),y=side(a,c,b),z=side(c,b,a);join(x,y);join(y,z);join(z,x);
    stack[0]=x;stack[1]=z;stack[2]=y;top=3;
    while(top&&done<T){
     const e=stack[--top];if(gone[e])continue;
     const kind=op();if(!kind)continue;
     const a=A[e],b=B[e],p=prev[e],q=next[e];let w,l=-1,r=-1,away=-1;
     if(kind===1){w=points++;for(let k=0,d=D[e]*s;k<s;k++)data[w*s+k]=last[k]=data[a*s+k]+data[b*s+k]-data[d+k]+col[k]()}
     else if(kind===2)w=A[p];else if(kind===3)w=B[q];else{w=points-ref();away=rim[w]}
     index[done*3]=a;index[done*3+1]=b;index[done++*3+2]=w;gone[e]=1;
     if(kind!==2)l=side(a,w,b);if(kind!==3)r=side(w,b,a);
     if(kind===2){gone[p]=1;join(prev[p],r);join(r,q)}
     else if(kind===3){gone[q]=1;join(p,l);join(l,next[q])}
     else if(away>=0&&!gone[away]){const x=prev[away];join(p,l);join(l,away);join(x,r);join(r,q)}
     else{join(p,l);join(l,r);join(r,q)}
     if(l>=0)stack[top++]=l;if(r>=0)stack[top++]=r
    }
   }
   if(dirs)for(let i=0;i<n;i++){dirs[i*2]=was[0]+=dir[0]();dirs[i*2+1]=was[1]+=dir[1]()}
   return {n,data,index,dirs}
  }
 }
 return {meta,numbers,pieces}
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
if(typeof module!=='undefined')module.exports={unpack,openPack,inflate};
