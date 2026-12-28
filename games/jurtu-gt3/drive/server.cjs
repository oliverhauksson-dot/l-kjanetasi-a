// Private room host. Only the two compiled games and the room endpoint are served.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const rooms=new Map(),token=()=>crypto.randomBytes(18).toString('hex');
const distance=10800;
function update(m){
 const now=Date.now();
 let r=rooms.get(m.code),c=r?.drivers.find(p=>p.token===m.token);
 if(m.action==='host'){
  if(rooms.size>=128)throw Error('Room capacity reached');
  const code=crypto.randomBytes(4).toString('hex').toUpperCase();
  r={code,drivers:[],laps:[1,2,3,5].includes(m.laps)?m.laps:1,weather:['Clear','Rain','Changing'].includes(m.weather)?m.weather:'Clear',light:['Day','Sunset','Night','Sunrise','Day cycle'].includes(m.light)?m.light:'Day',start:0};
  rooms.set(code,r)
 }
 if(!r)throw Error('Room not found');
 if(m.action==='host'||m.action==='join'){
  if(r.staging||r.start||r.drivers.length>=8)throw Error('Room full or already racing');
  if(!['gt3','vela','aero'].includes(m.model))throw Error('Choose a car');
  const slot=r.drivers.length;
  c={token:token(),uid:crypto.randomBytes(5).toString('hex'),name:String(m.name||'Racer').trim().slice(0,16)||'Racer',model:m.model,color:Number(m.color)>>>0,slot,b:slot%2?2.85:-2.85,s:-4-slot*6,v:0,finish:0,penalty:0};
  r.drivers.push(c)
 }
 if(!c)throw Error('Rejoin the room');
 c.seen=r.last=now;
 if(m.action==='leave')c.seen=0;
 if(!r.start&&!r.staging){
  r.drivers=r.drivers.filter(d=>now-d.seen<25000);
  r.drivers.forEach((o,i)=>Object.assign(o,{slot:i,b:i%2?2.85:-2.85,s:-4-i*6}));
  if(m.action==='start'){
   if(c!==r.drivers[0]||r.drivers.length<2)throw Error('Two players required');
   r.staging=true
  }
 }else{
  if(r.staging&&!r.start){
   if(m.ready)c.loaded=true;
   if(r.drivers.every(d=>d.loaded||now-d.seen>25000))r.start=now+3500
  }
  for(const d of r.drivers)if(!d.finish&&now-d.seen>30000){d.finish=1e7;d.dnf=true}
  if(r.start&&now>r.start&&!c.finish&&Number.isFinite(m.s)&&Number.isFinite(m.b)&&Number.isFinite(m.v)){
   const elapsed=(now-r.start)/1000;
   c.s=Math.max(-120,Math.min(m.s,elapsed*125,r.laps*distance));
   c.v=Math.max(-20,Math.min(m.v,120));c.b=Math.max(-14,Math.min(14,m.b));
   c.penalty=Math.max(c.penalty,Math.min(600,Number(m.penalty)||0));c.braking=!!m.braking;
   if(c.s>=r.laps*distance)c.finish=elapsed
  }
 }
 if(!r.drivers.length)rooms.delete(r.code);
 return {...r,now,token:c.token,uid:c.uid,drivers:r.drivers.map(({token,seen,...publicDriver})=>publicDriver)}
}
const server=http.createServer(async(req,res)=>{
 const send=(status,obj)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj))};
 if(req.method==='GET'&&['/','/lite'].includes(req.url)){
  const file=path.join(__dirname,'..',req.url==='/'?'Jurtu-GT3.html':'Jurtu-GT3-Chromebook.html');
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':fs.statSync(file).size});fs.createReadStream(file).pipe(res);return
 }
 if(req.method!=='POST'||req.url!=='/room'||req.headers['content-type']!=='application/json')return send(404,{error:'Missing endpoint'});
 try{
  if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)throw Error('Use this server’s game page');
  let text='';for await(const chunk of req){text+=chunk;if(text.length>2048)throw Error('Message too large')}
  send(200,update(JSON.parse(text)))
 }catch(e){send(400,{error:e.message})}
});
setInterval(()=>{for(const [k,v] of rooms)if(Date.now()-v.last>90000)rooms.delete(k)},30000).unref();
if(require.main===module){
 const lan=process.argv.includes('--lan'),port=Number(process.env.PORT)||8787;
 server.listen(port,lan?'0.0.0.0':'127.0.0.1',()=>{
  console.log('Jurtu GT3   http://127.0.0.1:'+port);
  if(lan)for(const o of Object.values(require('node:os').networkInterfaces()).flat())if(o.family==='IPv4'&&!o.internal)console.log('Friends   http://'+o.address+':'+port);
  console.log('Add /lite for Chromebooks. Press Control-C to stop.');
  if(process.argv.includes('--open'))require('node:child_process').spawn('open',['http://127.0.0.1:'+port])
 })
}
module.exports={server,update}
