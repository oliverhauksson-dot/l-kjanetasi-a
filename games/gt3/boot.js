// Starts Jurtu GT3 (games/gt3.html). Everything is fetched in two turns, so that the menu opens fast:
// 1. what the menu shows: the scripts, the ground, your own car and small pictures;
// 2. behind the open menu: the other cars, and on a computer the firs beside the road and big pictures (fetchRest).
// The scripts are plain ones that share their names with each other, so the order in SCRIPTS matters. What each one does stands
// at its top, and the README has a list.
const SCRIPTS=['quality','dynamics','route','land','forest','city','scene','carparts','world','race','guide','v12','traffic','sound','opponents','cars','garage',
 'awareness','strategy','effects','replay','engineer','steward','cockpit','detail','presentation','weekend','finish','profile','touch','play','menu','picker','teach'];
const {href:folder}=new URL('.',document.currentScript.src),{search:version}=new URL(document.currentScript.src);
// Scripts get the ?v= of the page, so that a new version is used right away. Pictures and packed files hardly ever change: a new
// version of one of those needs a new name.
const fileURL=name=>folder+name+(/\.js$/.test(name)?version:'');
// Light or full? Light has cars, trees and pictures with much less in them, for Chromebooks, phones, tablets and simple graphics chips.
// Whoever picks other graphics in Settings gets the full ones from the next visit on.
let savedSetup={};try{savedSetup=JSON.parse(localStorage.jurtuSetup||'{}')||{}}catch{}
const tabName=(()=>{try{return sessionStorage['jgt3.tab']??=Math.random().toString(36).slice(2)}catch{return 'x'}})(); // The same after this tab was loaded again.
const compactBuild=(()=>{
 let light;
 if(savedSetup.graphics)light=savedSetup.graphics==='lite';
 else{
  const n=navigator,gl=document.createElement('canvas').getContext('webgl2');let chip='';
  if(gl){const info=gl.getExtension('WEBGL_debug_renderer_info');chip=String(gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER));gl.getExtension('WEBGL_lose_context')?.loseContext()}
  light=/CrOS|Android|iPhone|iPad/.test(n.userAgent)||matchMedia('(pointer:coarse)').matches||/Mac/.test(n.platform)&&n.maxTouchPoints>1||n.deviceMemory<4||
   /SwiftShader|llvmpipe|Software|Basic Render/i.test(chip)||/Intel/.test(chip)&&!/Iris|Arc|Xe/.test(chip)
 }
 // The browser gave up last time while the full cars were loading or just after (see risky): light ones this time.
 // Not when another tab wrote that a moment ago: that one is loading right now.
 try{
  const [who,when]=(localStorage['jgt3.full']||'').split(' ');
  if(who&&(who===tabName||Date.now()-when>6e4)){localStorage.removeItem('jgt3.full');if(!light){light=true;savedSetup.graphics='lite';localStorage.jurtuSetup=JSON.stringify(savedSetup)}}
 }catch{}
 return light
})();
// Written down while something big is on its way, and taken away when that went well.
function risky(on){if(!compactBuild)try{if(on)localStorage['jgt3.full']=tabName+' '+Date.now();else localStorage.removeItem('jgt3.full')}catch{}}
// Every device starts with the small pictures. In the harbour nothing grows.
const picture=name=>fileURL('lite/'+name+'.webp'),pictureNames=['sky','mirror','road','normal',...location.hash==='#harbour'?[]:['grass','meadow','rock','bark','needles','02c','02e']];
const assets=Object.fromEntries(pictureNames.map(n=>[n,picture(n)])),logos={jurtu:picture('jurtu'),pisteday:picture('pisteday')};

// The packed files: how the ground goes, the cars, the rivals. withPack calls use(pack) when a file is there, now or later.
const carFiles=['gt3','vela','aero'],firstCar=carFiles.includes(savedSetup.modelChoice)?savedSetup.modelChoice:'gt3';
const packs={},packing={},packWaiting={},packSizes={land:3.05e4,car:compactBuild?7e4:1e5};
const packURL=name=>fileURL((name==='land'?'':compactBuild?'lite/':'full/')+name+'.bin');
function withPack(name,use){if(packs[name])use(packs[name]);else(packWaiting[name]??=[]).push(use)}
async function fetchBytes(url,got=()=>{}){
 for(let turn=0;;turn++)try{
  const answer=await fetch(url);if(!answer.ok)throw Error(answer.status+' '+url);
  const parts=[],reader=answer.body.getReader();let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;parts.push(value);size+=value.length;got(size)}
  const bytes=new Uint8Array(size);size=0;for(const p of parts){bytes.set(p,size);size+=p.length}return bytes
 }catch(e){
  if(turn>1)throw e; // Three tries: a phone's connection can stumble.
  await new Promise(done=>setTimeout(done,700+turn*1800))
 }
}
function fetchPack(name,got){
 return packing[name]??=fetchBytes(packURL(name),got).then(unpack).then(pack=>{packs[name]=pack;for(const use of packWaiting[name]||[])use(pack);return pack}).catch(e=>{delete packing[name];throw e})
}

// The bar: how much of the whole wait each part is.
const loadingParts={data:[0,.25],scripts:[.25,.4],pictures:[.65,.35]},loadingShare={data:0,scripts:0,pictures:0};
function loadingPart(part,share){
 loadingShare[part]=Math.max(loadingShare[part],Math.min(1,share));let all=0;for(const k in loadingParts)all+=loadingParts[k][1]*loadingShare[k];
 const bar=document.getElementById('loadingBar');if(bar)bar.style.transform='scaleX('+all.toFixed(3)+')'
}
function loadingFailed(text){
 const box=document.getElementById('loading');if(!box)return;
 box.classList.add('failed');document.getElementById('loadingText').textContent=text
}
// The menu is there. cards: when "Choose your car" has drawn its cars. (Called by play.js.)
function loaded(cards){document.getElementById('loading')?.remove();breath().then(()=>fetchRest(cards))}
// One small piece of work in each picture, so that the menu goes on moving.
const breath=()=>new Promise(done=>{let on=false;const go=()=>{if(!on){on=true;done()}};requestAnimationFrame(()=>setTimeout(go));setTimeout(go,120)});
// Things nobody sees in the menu, like the driver's hands. They are made behind it, or at START at the latest.
const laterWork=[],later=work=>laterWork.push(work);
function finishWork(){while(laterWork.length)laterWork.shift()()}
let restLoaded=false;
async function fetchRest(cards){
 // "Choose your car" shows all three cars, so they come first then. START needs the rivals. They are on their way while the rest is made.
 if(picker.open)for(const name of carFiles)fetchPack(name).catch(()=>{});
 const rivals=fetchPack('rivals').catch(()=>{});
 await cards;
 while(await breath(),laterWork.length)laterWork.shift()();
 await rivals;
 // No connection for a moment: it tries again until everything is there.
 for(let pause=4;;pause=Math.min(60,pause*2))try{
  for(const name of ['rivals',...carFiles,...compactBuild||city?[]:['firs']])await fetchPack(name);
  break
 }catch(e){console.warn(e);await new Promise(done=>{setTimeout(done,pause*1000);addEventListener('online',done,{once:true})})}
 // The big pictures come after the three cards, and they wait while you drive: to put one into the graphics chip takes a moment.
 if(picker.open)await Promise.all(carFiles.map(id=>new Promise(done=>withCar(id,done))));
 if(!compactBuild)for(const better of betterPictures.splice(0)){
  if(phase==='drive'&&!paused){risky(false);while(phase==='drive'&&!paused)await new Promise(done=>setTimeout(done,500));risky(true)}
  await better();await breath()
 }
 restLoaded=true;warmUp();setTimeout(()=>risky(false),8000)
}
// On a computer a big picture takes the small one's place. Browsers that can't show AVIF keep the small one.
const betterPictures=[];
function better(texture,name,then){
 if(compactBuild)return texture;
 betterPictures.push(async()=>{
  try{
   const image=new Image();image.src=fileURL('full/'+name+'.avif');await image.decode();
   texture.dispose();texture.image=image;texture.needsUpdate=true;needsFrame=true;then?.()
  }catch{}
 });
 return texture
}

(async()=>{
 const test=document.createElement('canvas');
 if(!(test.getContext('webgl2')||test.getContext('webgl')))return loadingFailed('This game needs 3D graphics (WebGL), and they are off or missing in this browser.');
 let failed='The game did not load. Check your connection and open the page again.';
 try{
  risky(true);addEventListener('pagehide',()=>risky(false));
  const files=['three.min.js',...SCRIPTS.map(s=>s+'.js')].map(fileURL),hint=(as,href,more)=>document.head.append(Object.assign(document.createElement('link'),{rel:'preload',as,href,...more}));
  for(const href of files)hint('script',href);
  for(const href of [...Object.values(assets),...Object.values(logos)])hint('image',href,{crossOrigin:'anonymous'});
  const need=location.hash==='#harbour'?[firstCar]:['land',firstCar],size=name=>packSizes[name==='land'?name:'car'],got={},all=need.reduce((a,n)=>a+size(n),0);
  await Promise.all(need.map(name=>fetchPack(name,n=>{got[name]=n;loadingPart('data',Object.values(got).reduce((a,b)=>a+b,0)/all)})));
  loadingPart('data',1);let ran=0;
  await Promise.all(files.map(src=>new Promise((done,no)=>document.head.append(Object.assign(document.createElement('script'),{src,async:false,onerror:no,
   onload(){loadingPart('scripts',++ran/files.length);done()}})))));
  failed='The game could not start in this browser.';
  if(typeof ready==='undefined'||typeof picker==='undefined')throw Error('A script stopped');
  manager.itemEnd('scene')
 }catch(e){console.error(e);loadingFailed(failed)}
})();
