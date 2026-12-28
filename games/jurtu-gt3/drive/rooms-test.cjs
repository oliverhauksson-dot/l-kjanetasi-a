const {server,update}=require('./server.cjs'),assert=require('node:assert/strict');
let host=update({action:'host',model:'vela',laps:1}),code=host.code,token=host.token;
assert.throws(()=>update({action:'start',code,token}));
const peers=Array.from({length:7},(_,i)=>update({action:'join',model:'aero',name:'Driver '+i,code}));
assert.throws(()=>update({action:'join',model:'vela',code}));
assert.throws(()=>update({action:'start',code,token:peers[0].token}));
let first=update({action:'start',code,token});
assert.equal(first.drivers.length,8);
assert(!first.drivers[0].token);
assert(!first.start);
for(const p of [host,...peers])first=update({action:'sync',code,token:p.token,ready:true});
assert(first.start>Date.now());
const now=Date.now;
let last;
for(let t=0;t<=190;t+=10){
 Date.now=()=>first.start+t*1000;
 for(const p of [host,...peers])last=update({action:'sync',code,token:p.token,s:t*60,b:1,v:60})
}
assert(last.drivers.every(o=>o.finish===180&&!o.dnf));
Date.now=now;
console.log('Eight driver capacity and host controls passed');
if(!process.argv.includes('--browser'))process.exit();
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
let children=[],entry='',drivers=new Set();
const source=fs.readFileSync('../Jurtu-GT3-Chromebook.html','utf8');
server.prependListener('request',(req,res)=>{
 if(req.url==='/room'){
  const end=res.end.bind(res);
  res.end=(str,...args)=>{
   const msg=JSON.parse(str);
   if(msg.error)console.log(msg.error);
   if(!entry&&msg.code){entry=msg.code;launch('guest')}
   return end(str,...args)
  };return
 }
 if(req.url!=='/')return;
 console.log('serving client',children.length);
 const host=children.length===1;
 const hook=`setupLobby();$('session').value='online';$('alias').value='${host?'Oliver':'Rival'}';$('audioMode').value='0';$('code').value='${entry}';tune();$('start').click();
 let startedTest=false;setInterval(()=>console.log('STATUS',phase,$('roomInfo').textContent,$('status').textContent,field?.bots[0]?.v,field?.player?.v),2500);
 setInterval(()=>{
 if(${host}&&!startedTest&&$('roomInfo').textContent.includes('2/8')&&!$('start').disabled){$('start').click();startedTest=true}
 if(phase==='drive'){keys.add('KeyW');if(field.bots.length===1&&field.player.v>2&&field.bots[0].v>2)console.log('TEST NETWORK ${host?'host':'guest'}',field.player.v,field.bots[0].v)}
 },200);last=performance.now();requestAnimationFrame(frame)`;
 const html=source.replace('setupLobby();last=performance.now();requestAnimationFrame(frame)',hook);
 res.writeHead(200,{'Content-Type':'text/html'});res.end(html);req.url='/test-sent'
});
const original=server.listeners('request')[1];server.removeListener('request',original);server.on('request',(req,res)=>{if(!res.writableEnded)original(req,res)});
function launch(name){
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'jurtu-room-'));
 const p=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless','--enable-logging=stderr','--use-angle=metal','--no-first-run','--user-data-dir='+profile,'--window-size=900,620','http://127.0.0.1:'+server.address().port+'/']);
 children.push(p);
 p.stderr.on('data',data=>{
  for(const line of data.toString().split('\n')){
   if(line.includes('TEST NETWORK')&&!drivers.has(name)){console.log(line.slice(0,158));drivers.add(name)}
   if(line.includes('Uncaught')||line.includes('STATUS'))console.log(line.slice(0,155));
  }
  if(drivers.size===2)end(0)
 })
}
function end(code){children.forEach(p=>p.kill());server.close();process.exit(code)}
server.listen(0,'127.0.0.1',()=>launch('host'));
setTimeout(()=>end(1),42000);
