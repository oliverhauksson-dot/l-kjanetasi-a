// Manhattan Landscape: set-up shared by every part. Data: city.js (packed from New York City's open data, Overture Maps and OpenStreetMap, see LICENSE.txt).
// The number behind the names below: raise it in every file here when one of them has changed (README). Data files have none: they never change.
import {repair,dry} from './repair.js?2'
import {streets} from './streets.js?2'
import {rails} from './rails.js?2'
import * as T from '../../js/vendor/three.module.min.js'
export{T}
const here=f=>new URL(f,import.meta.url).href
export const $=i=>document.getElementById(i),Q=new URLSearchParams(location.search),clamp=(x,a,b)=>x<a?a:x>b?b:x
export const touch=matchMedia('(pointer:coarse)').matches; if(touch)document.body.classList.add('touch')
export const nap=()=>new Promise(r=>setTimeout(r)),hash=n=>{n=Math.imul(n^n>>>15,2246822519);n=Math.imul(n^n>>>13,3266489917);return((n^n>>>16)>>>0)/4294967296}
// The bar on the green sheet: on to k (0 to 1) in so many seconds. The browser moves it by itself, also while the code here is busy.
let far=0;export const bar=(k,s=.3)=>{const p=$('pr');if(!p||k<far)return;far=k;p.style.transition='transform '+s+'s cubic-bezier(.1,.6,.3,1)';p.style.transform=`translateX(${k*100-100}%)`}
// ---------- the map file
export async function unpack(url,seen=()=>{}){
  if(!('DecompressionStream'in window))throw Error('this browser is too old, it needs Safari 16.4 or newer')
  const r=await(window.onTheWay?.[url]?.catch(()=>fetch(url))||fetch(url));if(!r.ok)throw Error('error '+r.status) // (visit.js has asked for it already)
  const rd=r.body.getReader(),bits=[];let n=0
  for(;;){const{done,value}=await rd.read();if(done)break;bits.push(value);n+=value.length;seen(n)}
  const s=await new Blob(bits).text(),b=atob(s.slice(s.indexOf('"')+1,s.lastIndexOf('"'))),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i)
  const raw=await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),hl=new DataView(raw).getUint32(0,true),h=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,4,hl))),o={names:h.names,texts:h.texts,shops:h.shops,stations:h.stations}
  const K={u1:Uint8Array,u2:Uint16Array,u4:Uint32Array,i2:Int16Array,i4:Int32Array}
  for(const[k,t,off,len,pl]of h.a){if(!pl){o[k]=new K[t](raw,4+hl+off,len);continue}
    const q=new Uint8Array(raw,4+hl+off,len*4),v=o[k]=new Int32Array(len);let z=0;for(let i=0;i<len;i++){z+=q[i]|q[len+i]<<8|q[2*len+i]<<16|q[3*len+i]<<24;v[i]=z}} // running sums
  return o
}
// the city and the plan for the traffic come together, and with them the files that put them right (they are big too)
export const load=()=>{let a=0,b=0;const p=()=>bar(.08+.37*Math.min(1,(a+b)/8.05e6));return Promise.all([unpack(here('city.js'),n=>{a=n;p()}),unpack(here('net.js'),n=>{b=n;p()}),import('./photo.js?2'),import('./lanefix.js'),import('./corners.js'),import('./addwalks.js?2')]).then(async([D,N,{photo},{lanefix},{corners},{addWalks}])=>{bar(.5,3)
  // lanes that lay half on the pavement are moved in, and junctions whose lights only OpenStreetMap knows get their posts
  if(N.fi)for(let i=0;i<N.fi.length;i++){const p=N.fi[i];D.la[p*3]=N.f0[i];D.la[p*3+1]=N.f1[i];D.lk[p]=D.lk[p]&~7|N.fn[i]}
  if(N.qx)for(const[a,b]of[['sigx',N.qx],['sigy',N.qy],['siga',N.qa]]){const o=new D[a].constructor(D[a].length+b.length);o.set(D[a]);o.set(b,D[a].length);D[a]=o}
  repair(D,N);if(!N.other){const n0=D.ln.length,cut=lanefix(D,N);await corners(D,N,n0,cut);await photo(D,N);await streets(D,N);await rails(D);await addWalks(N);dry(N)}return[D,N]})}
// ---------- drawing set-up
let r_;try{r_=new T.WebGLRenderer({canvas:$('c'),antialias:true,stencil:true,powerPreference:'high-performance',preserveDrawingBuffer:Q.has('shot')})}catch(e){$('msg').textContent='This browser cannot show 3D graphics (WebGL is off)';throw e}
export const R=r_;R.capabilities.getMaxAnisotropy() // asked now, while the chip has nothing to do: later the page would wait for all its work. (three.js keeps the answer)
{const g=R.getContext(),pv=g.getExtension('WEBGL_provoking_vertex');if(pv)pv.provokingVertexWEBGL(pv.FIRST_VERTEX_CONVENTION_WEBGL)} // much cheaper on Apple's graphics
// small graphics chips (Chromebooks, older laptops) start lighter
export const weak=(()=>{try{if(sessionStorage.nyLight)return true}catch{}try{const g=R.getContext(),x=g.getExtension('WEBGL_debug_renderer_info');return/Intel|Mali|Adreno|PowerVR|Videocore/i.test(g.getParameter(x?x.UNMASKED_RENDERER_WEBGL:g.RENDERER))}catch{return false}})()
R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;R.shadowMap.autoUpdate=false;R.toneMapping=T.ACESFilmicToneMapping;R.toneMappingExposure=1
// when the browser takes the graphics away (little memory), offer to start again in a lighter way
$('c').addEventListener('webglcontextlost',()=>{try{sessionStorage.nyLight=1}catch{}const b=document.createElement('button');b.textContent='The graphics stopped. Tap to start again, lighter';b.style.cssText='position:fixed;left:50%;top:45%;transform:translate(-50%,-50%);z-index:9;background:#00623b;white-space:normal;padding:16px 22px;max-width:86vw';b.onclick=()=>location.reload();document.body.append(b)},{once:true})
export const scene=new T.Scene(),cam=new T.PerspectiveCamera(62,1,.25,27000),view={PR:Math.min(devicePixelRatio||1,weak?1.25:2)}
export function size(){R.setPixelRatio(view.PR);R.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.fov=cam.aspect<1?74:60;cam.updateProjectionMatrix()}addEventListener('resize',size)
export const sunDir=new T.Vector3(),sun=new T.DirectionalLight(0xffffff,3),hemi=new T.HemisphereLight(0xffffff,0x777777,1);scene.add(sun,sun.target,hemi)
sun.castShadow=true;sun.shadow.mapSize.setScalar(touch||weak?2048:4096);sun.shadow.bias=-.0004;sun.shadow.normalBias=.35
export const U={uSun:{value:sunDir},uNight:{value:0},uSky:{value:null},uT:{value:0},uSunC:{value:new T.Color()},uTop:{value:new T.Color()},uHor:{value:new T.Color()},uLamp:{value:null},uLampO:{value:new T.Vector2()},uLampAll:{value:null},uPark:{value:new T.Vector3(0,0,-1)},uSim:{value:new T.Vector4(0,0,-1,1)},uSlots:{value:null},uHop:{value:new T.Vector3()},uPaint:{value:null},uAds:{value:null},uTall:{value:null},uShop:{value:touch?165:305},uWords:{value:null},uSigns:{value:null}}
export const COMMON=`uniform vec3 uSun,uSunC,uTop,uHor;uniform float uNight,uT;uniform sampler2D uSky,uLamp,uLampAll;uniform vec2 uLampO;
float h1(vec2 p){uvec2 q=floatBitsToUint(p+0.);uint n=(q.x^(q.x>>15))*1597334673u^(q.y^(q.y>>13))*3812015801u;n^=n>>15;n*=2246822519u;n^=n>>13;return float(n>>8)*5.9604645e-8;}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return vn(p)*.5+vn(p*2.03+7.1)*.27+vn(p*4.1+3.7)*.15+vn(p*8.3)*.08;}
vec3 skyBase(vec3 d){float y=clamp(d.y,0.,1.);vec3 c=mix(uHor,uTop,1.-pow(max(1.-y,0.),3.2));float s=max(dot(normalize(vec3(d.x,max(d.y,.02),d.z)),uSun),0.);return c+uSunC*(pow(s,6.)*.10+pow(s,40.)*.16)*(1.-uNight);}
vec3 skyFull(vec3 d){vec3 c=skyBase(d);if(d.y>.015){vec2 p=d.xz/(d.y+.12)*1.15+uT*.0025;float n=fb(p),k=smoothstep(.47,.78,n)*smoothstep(.015,.2,d.y);float l=fb(p+uSun.xz*.09);c=mix(c,mix(vec3(1.02,1.,.98)*1.5,uHor*.85,clamp((l-.35)*1.6,0.,1.))*mix(1.,.05,uNight),k*.8);}return c;}
vec3 haze(vec3 c,vec3 w){vec3 d=w-cameraPosition;float L=length(d);d/=L;float dens=.92e-4*mix(1.,.8,uNight),hf=exp(-max(cameraPosition.y,0.)/700.);float f=1.-exp(-L*dens*mix(.55,1.,hf));return mix(c,skyBase(vec3(d.x,max(d.y,.0)+.02,d.z))+vec3(.10,.075,.055)*uNight*smoothstep(2500.,20000.,L),mix(f*.94,1.,smoothstep(11000.,25000.,L)));}
float open(vec3 w){vec2 q=vec2((w.x+3700.)/10398.,(15000.+w.z)/20898.);return mix(.34,1.,texture2D(uSky,vec2(q.x,1.-q.y)).r);}
vec3 lampLight(vec3 w,vec3 n){vec2 q=(w.xz-uLampO)/1024.;vec2 e=abs(q);float k=1.-smoothstep(.40,.49,max(e.x,e.y));vec2 l=k>0.?texture2D(uLamp,q+.5).rg*k:vec2(0.);float up=1.-smoothstep(5.,17.,w.y),lo=1.-smoothstep(1.,6.,w.y);
 vec3 c=vec3(1.,.80,.56)*l.r*4.6*up*mix(.62,1.,max(n.y,0.))+vec3(1.,.84,.62)*l.g*1.5*lo;if(k<1.)c+=vec3(1.,.79,.55)*texture2D(uLampAll,vec2((w.x+3700.)/10398.,(15000.+w.z)/20898.)).r*(1.-k)*4.6*up*mix(.62,1.,max(n.y,0.));
 vec2 a=vec2(-108.,-812.),b=vec2(94.,-1268.),p=w.xz-a,d=b-a;float s=length(p-d*clamp(dot(p,d)/dot(d,d),0.,1.));float t=exp(-s*s/4200.)*(1.-smoothstep(25.,120.,w.y));return c+t*(vec3(.95,.98,1.15)+.35*vec3(sin(uT*.7+s*.05),sin(uT*.9+2.),sin(uT*.6+4.)))*.40;}
float bar(float x,float a,float b,float w){w=max(w,1e-5);return max(0.,clamp((x-a)/w+.5,0.,1.)-clamp((x-b)/w+.5,0.,1.));}
float box(float x,float a,float b,float w){float av=b-a;float s=clamp((x-a)/w+.5,0.,1.)-clamp((x-b)/w+.5,0.,1.);return mix(s,av,smoothstep(.35,1.,w));}
`
// ---------- the graphics programs
// Every kind of surface has a small program of its own, and getting all of them ready takes the graphics chip longer than anything else
// here. So it starts on them while the map is still on its way: begin(material, on: what will wear it, of: what its corners carry).
// on: 0 a thing, 1 many of the same thing, 2 the same with a colour for each. of: only what is not a plain float, [kind of number, how many, 0 to 1],
// and each: the names that are there once for every thing and not for every corner. first() in world.js waits for the last programs.
export const I4=[Int8Array,4,true],B4=[Uint8Array,4,true]
const begun=[],none=new T.BufferGeometry(),one=(g,m,on)=>{const q=on?new T.InstancedMesh(g,m,1):new T.Mesh(g,m);if(on>1)q.instanceColor=new T.InstancedBufferAttribute(new Float32Array(3),3);return q},wear=[0,1,2].map(k=>one(none,null,k))
export const programs=m=>[...R.properties.get(m).programs?.values()||[]]
export function begin(m,on,of={}){wear[on].material=m;try{R.compile(wear[on],cam,scene);begun.push([m,on,of])}catch(e){console.warn(e)}return m}
const breath=()=>new Promise(r=>setTimeout(r,8)) // (not the next picture: while the chip works, that comes late)
// until the chip has drawn everything so far. The page goes on meanwhile
export async function drawn(){const gl=R.getContext(),s=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0),end=performance.now()+3000;gl.flush();do await breath();while(s&&gl.getSyncParameter(s,gl.SYNC_STATUS)!==gl.SIGNALED&&performance.now()<end&&!gl.isContextLost());gl.deleteSync(s)}
// Most browsers make programs in the background. There the first picture with each of them comes early too, because that takes the chip
// another moment: one empty triangle, on a layer that only this camera sees. The canvas is not on the page meanwhile (world.js shows it
// at the end), or the page would wait for the chip before every picture.
let peeking=false,behind=false;const eye=new T.PerspectiveCamera(),EYE=5
export const endPeek=()=>{peeking=false}
export async function peek(){if(!behind)return;const gl=R.getContext();peeking=true;eye.layers.set(EYE);sun.layers.enable(EYE);hemi.layers.enable(EYE)
  while(peeking&&!gl.isContextLost()){const i=begun.slice(0,6).findIndex(([m])=>programs(m).every(p=>p.isReady()));if(i<0){await breath();continue}
    const[m,on,of]=begun.splice(i,1)[0],each=(of.each||'').split(' '),g=on||of.each?new T.InstancedBufferGeometry():new T.BufferGeometry()
    for(const[k,a]of Object.entries({position:{type:gl.FLOAT_VEC3},...programs(m)[0].getAttributes()})){if(/^instance/.test(k))continue
      const[A,n,z]=of[k]||[Float32Array,[gl.FLOAT,gl.FLOAT_VEC2,gl.FLOAT_VEC3,gl.FLOAT_VEC4].indexOf(a.type)+1];g.setAttribute(k,each.includes(k)?new T.InstancedBufferAttribute(new A(n),n,z):new T.BufferAttribute(new A(n*3),n,z))}
    if(g.isInstancedBufferGeometry)g.instanceCount=1
    const q=one(g,m,on);q.frustumCulled=false;q.layers.set(EYE);scene.add(q);R.render(scene,eye);scene.remove(q);g.dispose();await drawn()}}
// a lit material whose colour, glow and shade come from our own code (o.on, o.of: see begin)
export function mat(o){
  const m=new T.MeshLambertMaterial({side:o.side??T.FrontSide,vertexColors:!!o.vc});if(o.set)Object.assign(m,o.set)
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,U)
    s.vertexShader='varying vec3 vW,vNw;\n'+(o.vh||'')+'\n'+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      vec4 wp_=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      wp_=instanceMatrix*wp_;
      #endif
      vW=(modelMatrix*wp_).xyz;vNw=normalize(mat3(modelMatrix)*objectNormal);
      #ifdef USE_INSTANCING
      vNw=normalize(mat3(instanceMatrix)*objectNormal);
      #endif
      `+(o.vb||''))
    s.fragmentShader='varying vec3 vW,vNw;\n'+COMMON+(o.fh||'')+'\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nvec3 glow=vec3(0.);float ao=1.;{'+o.fb+'}if(uNight>.5)glow+=diffuseColor.rgb*lampLight(vW,normalize(vNw));').replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=glow;').replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=ao;').replace('#include <opaque_fragment>','outgoingLight=haze(outgoingLight,vW);\n#include <opaque_fragment>')}
  m.customProgramCacheKey=()=>o.key;return o.on==null?m:begin(m,o.on,o.of)
}
// ---------- sky
export const dome=new T.Mesh(new T.SphereGeometry(26500,48,30),new T.ShaderMaterial({uniforms:U,side:T.BackSide,depthWrite:false,vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 d;'+COMMON+`void main(){vec3 v=normalize(d);vec3 c=skyFull(v);float s=dot(v,uSun);c+=uSunC*smoothstep(.9996,.9999,s)*(uNight>.5?3.:14.);if(uNight>.5&&v.y>.05){vec2 p=v.xz/(v.y+.3)*140.;c+=step(.9975,h1(floor(p)))*smoothstep(.45,.1,length(fract(p)-.5))*.22*v.y*v.y;}c+=vec3(.10,.075,.055)*uNight*pow(1.-max(v.y,0.),5.);
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`}));dome.renderOrder=-11;dome.frustumCulled=false;scene.add(dome);begin(dome.material,0)
behind=!programs(dome.material)[0]?.isReady() // ready at once: this browser stops and waits for a program instead (or still has it from last time)
export const day={night:false,changed(){}}
export function setTime(n){day.night=n;U.uNight.value=n?1:0;const az=(n?150:221)*Math.PI/180,el=(n?48:45)*Math.PI/180;sunDir.set(Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el))
  U.uSunC.value.set(...(n?[.5,.6,.85]:[1.6,1.25,.85]));U.uTop.value.set(...(n?[.006,.012,.035]:[.10,.27,.62]));U.uHor.value.set(...(n?[.055,.05,.075]:[.62,.74,.90]))
  sun.color.setRGB(...(n?[.45,.6,1]:[1,.86,.68]));sun.intensity=n?.28:4.8;hemi.color.setRGB(...(n?[.30,.34,.55]:[.80,.88,1]));hemi.groundColor.setRGB(...(n?[.35,.25,.16]:[.48,.44,.40]));hemi.intensity=n?.6:2.35
  R.toneMappingExposure=n?1.25:.80;day.changed();$('night').textContent=n?'Day':'Night'}
export class P2{constructor(x,y){this.x=x;this.y=y}equals(o){return this.x===o.x&&this.y===o.y}}
