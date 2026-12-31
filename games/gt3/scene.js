// The stage: camera, renderer, light, sky, and the empty car the models are hung on.
const T=THREE,$=id=>document.getElementById(id),V=(...a)=>new T.Vector3(...a);
// Writes on the page only what has changed. Every change costs the browser time, also when the words stay the same.
const say=(id,text)=>{const o=$(id);text=String(text);if(o.textContent!==text)o.textContent=text};
// Layers say which camera sees a thing. 0: all of them. 1: not the mirrors (small things that nobody misses there).
// 2: not from the driver's seat (the wheels and the shade of the own car). 4 and 5: rivals close by. With light graphics the mirrors show
// simple ones (4), all other pictures those with all their parts (5).
const notInMirror=o=>{o.traverse(part=>part.layers.set(1));return o};
// For things that never move: their place is worked out once and not again in every picture.
const still=o=>{o.updateMatrixWorld(true);o.matrixWorldAutoUpdate=false;return o};
const scene=new T.Scene(),cam=new T.PerspectiveCamera(62,1,.045,4700);for(const layer of [1,2,5])cam.layers.enable(layer);
const renderer=new T.WebGLRenderer({canvas:$('view'),antialias:false,powerPreference:'high-performance'});
resize();addEventListener('resize',resize);
// Makes the shaders of a thing before it is seen, all at the same time where the browser can, so that nothing stands still for them.
// The answer comes when they are ready. (The compileAsync of three.js fails if a material is thrown away while it waits.)
const atOnce=!!renderer.getContext().getExtension('KHR_parallel_shader_compile');
function prepare(thing){
 const made=renderer.compile(thing,cam,scene);
 return new Promise(done=>{
  const look=()=>{
   for(const m of made)if(renderer.properties.get(m).currentProgram?.isReady()!==false)made.delete(m);
   if(atOnce&&made.size)setTimeout(look,10);else done()
  };
  look()
 })
}
scene.background=new T.Color(0xc3d9e6);scene.fog=new T.FogExp2(0xadbccb,.00068);
scene.add(new T.HemisphereLight(0xdceaff,0x9e8690,1.11));
const sun=new T.DirectionalLight(0xfff0da,3.55);scene.add(sun,sun.target);
renderer.shadowMap.enabled=!!profile.shadow;renderer.shadowMap.type=T.PCFShadowMap;sun.castShadow=true;
sun.shadow.mapSize.set(profile.shadow||1024,profile.shadow||1024);sun.shadow.normalBias=.018;sun.shadow.bias=-.00015;
Object.assign(sun.shadow.camera,{left:-42,right:42,top:42,bottom:-42,near:2,far:260});sun.shadow.camera.updateProjectionMatrix();
const manager=new T.LoadingManager(),loader=new T.TextureLoader(manager);manager.itemStart("scene");
const picture3D=name=>assets[name]?better(loader.load(assets[name]),name):texture(canvas(1,1)); // Empty: this circuit doesn't show it.
// What shines back in the paint: the whole sky, small.
const shine=picture3D('mirror');shine.mapping=T.EquirectangularReflectionMapping;shine.colorSpace=T.SRGBColorSpace;scene.environment=shine;
// The sky picture is only the half above the horizon. Below it there is haze.
const panorama=picture3D('sky');
panorama.wrapS=T.RepeatWrapping;panorama.colorSpace=T.SRGBColorSpace;
panorama.generateMipmaps=false;panorama.minFilter=T.LinearFilter; // Small copies would draw a line where the picture meets itself.
const sky=new T.Mesh(new T.SphereGeometry(3500,48,24),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{pano:{value:panorama}},vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`
uniform sampler2D pano; varying vec3 p;
vec4 above(vec2 at){return texture2D(pano,vec2(at.x,max(.002,at.y*2.-1.)));}
void main(){
 vec3 d=normalize(p);
 vec2 uv=vec2(.50+atan(d.x,-d.z)/6.283185,.524+asin(d.y)/3.14159+.018*smoothstep(.0,.31,d.y));
 vec3 c=above(uv).rgb;
 float haze=1.-smoothstep(-.040,.072,d.y);
 c=mix(c,vec3(.418,.503,.604),haze);
 gl_FragColor=vec4(mix(c,vec3(.56,.66,.74),.085*smoothstep(.0,.16,d.y)*(1.-smoothstep(.16,.4,d.y))),1.);
 #include <colorspace_fragment>
}`}));
scene.add(sky);
const vehicle=new T.Group(),shell=new T.Group(),cabin=new T.Group();scene.add(vehicle);vehicle.add(shell);shell.add(cabin); // cabin: what is only seen from the driver's seat and in the showroom.
const pivot=(o,x,y,z)=>{let a=new T.Group();o.add(a);a.position.set(x,y,z);return a};
const groups={body:shell,steer:pivot(shell,-.341,.566,-.125),Brake:pivot(shell,-.409,.318,-.52),Throttle:pivot(shell,-.267,.318,-.52)};
const axles=[];
for(const a of [1,-1])for(const j of [-1,1]){
 let n=(a>0?'Front':'Rear')+(j>0?' left':' right'),o=pivot(vehicle,j*.898,.35,-1.36*a);
 groups[n+' brake']=o;groups[n+' wheel']=pivot(o,0,0,0);axles.push(o)
}
const canvas=(w,h)=>{let c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d')};
function texture(ctx){let t=new T.CanvasTexture(ctx.canvas);t.colorSpace=T.SRGBColorSpace;return t}
function tiled(name,normal=false){
 const map=picture3D(name);
 if(!normal)map.colorSpace=T.SRGBColorSpace;
 map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=compactBuild?4:8;return map
}
