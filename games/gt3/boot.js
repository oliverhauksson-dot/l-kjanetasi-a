// Starts Jurtu GT3 (games/gt3.html). First the packed cars, hills and trees are fetched, with a bar that shows how far it is.
// Then the game's own scripts run, one after the other. They are plain scripts that share their names with each other,
// so the order in SCRIPTS matters. What each one does stands at its top, and the README has a list.
const SCRIPTS=['quality','dynamics','route','forest','city','scene','carparts','world','race','guide','v12','traffic','sound','opponents','cars','garage',
 'awareness','strategy','effects','replay','engineer','steward','cockpit','detail','presentation','weekend','finish','career','touch','play','teach'];
const {href:folder}=new URL('.',document.currentScript.src),{search:version}=new URL(document.currentScript.src);
// Scripts get the ?v= of the page, so that a new version is used right away. Pictures and data hardly ever change.
const fileURL=name=>folder+name+(/\.js$/.test(name)?version:'');
// Light or full? Light has cars, trees and pictures of less than half the size, for Chromebooks, phones, tablets and simple graphics chips.
// Whoever picks other graphics in Settings gets the full ones from the next visit on.
const compactBuild=(()=>{
 let setup={};try{setup=JSON.parse(localStorage.jurtuSetup||'{}')||{}}catch{}
 let light;
 if(setup.graphics)light=setup.graphics==='lite';
 else{
  const n=navigator,gl=document.createElement('canvas').getContext('webgl2');let chip='';
  if(gl){const info=gl.getExtension('WEBGL_debug_renderer_info');chip=String(gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER));gl.getExtension('WEBGL_lose_context')?.loseContext()}
  light=/CrOS|Android|iPhone|iPad/.test(n.userAgent)||matchMedia('(pointer:coarse)').matches||/Mac/.test(n.platform)&&n.maxTouchPoints>1||n.deviceMemory<4||
   /SwiftShader|llvmpipe|Software|Basic Render/i.test(chip)||/Intel/.test(chip)&&!/Iris|Arc|Xe/.test(chip)
 }
 // The browser gave up last time while the full cars were loading or just after: light ones this time.
 try{if(localStorage['jgt3.full']){localStorage.removeItem('jgt3.full');if(!light){light=true;localStorage.jurtuSetup=JSON.stringify({...setup,graphics:'lite'})}}}catch{}
 return light
})();
const pictures=folder+(compactBuild?'lite/':'full/'),picture=name=>pictures+name+'.webp';
const assets=Object.fromEntries(['sky','mirror','road','grass','meadow','normal','rock','bark','needles','02c','02e'].map(n=>[n,picture(n)]));
const logos={jurtu:picture('jurtu'),pisteday:picture('pisteday')};
let pack=null;
// The bar: how much of the whole wait each part is.
const loadingParts={data:[0,.62],scripts:[.62,.16],pictures:[.78,.22]};
function loadingPart(part,share){
 const [from,size]=loadingParts[part],bar=document.getElementById('loadingBar');
 if(bar)bar.style.transform='scaleX('+Math.max(from+size*Math.min(1,share),bar.style.transform.slice(7,-1)||0)+')'
}
function loadingFailed(text){
 const box=document.getElementById('loading');if(!box)return;
 box.classList.add('failed');document.getElementById('loadingText').textContent=text
}
// The first picture is drawn. (Called by play.js.)
function loaded(){
 requestAnimationFrame(()=>requestAnimationFrame(()=>document.getElementById('loading')?.remove()));
 if(!compactBuild)setTimeout(()=>{try{localStorage.removeItem('jgt3.full')}catch{}},8000)
}
(async()=>{
 const test=document.createElement('canvas');
 if(!(test.getContext('webgl2')||test.getContext('webgl')))return loadingFailed('This game needs 3D graphics (WebGL), and they are off or missing in this browser.');
 let failed='The game did not load. Check your connection and open the page again.';
 try{
  if(!compactBuild)try{localStorage['jgt3.full']=1;addEventListener('pagehide',()=>localStorage.removeItem('jgt3.full'))}catch{}
  const files=['three.min.js',...SCRIPTS.map(s=>s+'.js')].map(fileURL);
  for(const href of files)document.head.append(Object.assign(document.createElement('link'),{rel:'preload',as:'script',href}));
  const answer=await fetch(fileURL(compactBuild?'lite.bin':'full.bin'));if(!answer.ok)throw Error(answer.status);
  const size=+answer.headers.get('content-length')||(compactBuild?1.2e6:2.3e6),parts=[],reader=answer.body.getReader();let got=0;
  for(;;){const {done,value}=await reader.read();if(done)break;parts.push(value);got+=value.length;loadingPart('data',got/size)}
  const bytes=new Uint8Array(got);got=0;for(const p of parts){bytes.set(p,got);got+=p.length}
  pack=await unpack(bytes);let ran=0;
  await Promise.all(files.map(src=>new Promise((done,no)=>document.head.append(Object.assign(document.createElement('script'),{src,async:false,onerror:no,
   onload(){loadingPart('scripts',++ran/files.length);done()}})))))
  failed='The game could not start in this browser.';
  if(typeof ready==='undefined')throw Error('A script stopped')
 }catch(e){console.error(e);loadingFailed(failed)}
})();
