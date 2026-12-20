// Cloud density is sampled in world space, both along view rays and toward the sun.
function makeDaylight(){
 const light=V(.123,.227,-1).normalize(),air=new T.HemisphereLight(0xffe4d4,0x7784a5,1.48);
 const sun=new T.DirectionalLight(0xffb15a,3.6);
 scene.add(cam,air,sun);scene.fog=new T.FogExp2(0xd5b7a0,.00072);
 const field=new Uint8Array(256*256*4);
 for(let i=0;i<65536;i++){
  const x=i%256,y=i>>8;
  field[i*4]=hash(x,y)*255;
  field[i*4+1]=hash((x+37)%256,(y+17)%256)*255;
  field[i*4+3]=255
 }
 const noiseMap=new T.DataTexture(field,256,256);
 Object.assign(noiseMap,{wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,minFilter:T.LinearFilter,magFilter:T.LinearFilter,needsUpdate:true});
 const uniforms={stormCover:{value:0},valleyFog:{value:0},solar:{value:light},windTime:{value:0},cloudNoise:{value:noiseMap},samples:{value:15},
  lightView:{value:new T.Matrix4()},shadeMap:{value:null},texel:{value:1/1024}};
 const atmosphere=`
 uniform vec3 solar;
 uniform float stormCover,valleyFog;
 uniform float windTime;
 uniform sampler2D cloudNoise;
 float value3(vec3 p){
  vec3 cell=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  vec2 uv=cell.xy+f.xy+cell.z*vec2(37.,17.);
  vec2 v=texture2D(cloudNoise,(uv+.5)/256.).rg;
  return mix(v.r,v.g,f.z);
 }
 float altitude(vec3 p){return p.y-.271*p.z;}
 vec3 advect(vec3 p){
  return vec3((p.x-11.*windTime)/235.+12.4,(altitude(p)-460.)/147.+.6,(p.z-3.4*windTime)/276.+8.);
 }
 float field3(vec3 q){
  // An opening in the first cloud bank travels with its density field.
  vec2 gap=q.xz-vec2(12.85,4.86)-vec2(.15,-1.13)*(q.y-1.4);
  float clearing=.129*exp(-dot(gap,gap)*7.);
  return -clearing+.51*value3(q)+.29*value3(q*2.14+5.7)+.20*value3(q*4.35+17.);
 }
 float cover(vec3 p){
  float h=altitude(p);
  vec3 q=advect(p+solar*max(0.,(578.-h)/altitude(solar)));
  float f=field3(q);
  return (1.-.82*stormCover)*(1.-.71*smoothstep(.405,.60,f)*(1.-smoothstep(510.,718.,h)));
 }
 vec3 aerial(vec3 base,vec3 p){
  vec3 r=p-cameraPosition;float d=length(r);
  float glow=pow(max(0.,dot(normalize(r),solar)),7.);
  vec3 haze=mix(vec3(.58,.626,.72),vec3(1.,.718,.456),glow);
  haze=mix(haze,vec3(.54,.61,.69),max(stormCover,valleyFog));
  return mix(base,haze,1.-exp(-d*(.00039+.00046*glow+.004*stormCover+.009*valleyFog)-d*d*.00000036));
 }`;
 const shadows=`
 uniform sampler2D shadeMap;uniform mat4 lightView;uniform float texel;
 float sunlit(vec3 p,vec3 n){
  vec3 q=(lightView*vec4(p+n*(texel*340.),1.)).xyz*.5+.5;
  float edge=max(abs(q.x-.5),abs(q.y-.5));
  if(edge>=.5||q.z<0.||q.z>1.)return 1.;
  float shade=0.;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
   float z=texture2D(shadeMap,q.xy+vec2(float(i),float(j))*texel).x;
   shade+=smoothstep(-.00022,.00022,z-q.z+.00028);
  }
  return mix(shade/9.,1.,smoothstep(.41,.5,edge));
 }`;
 const sky=new T.Mesh(new T.SphereGeometry(5400,48,24),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,uniforms,
  vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:atmosphere+`
  varying vec3 v;uniform int samples;
  float n(vec2 p){return value3(vec3(p,11.));}
  void main(){
   vec3 d=normalize(v);
   float c=max(dot(solar,d),0.),r=length(solar-d);
   vec3 horizon=mix(vec3(.94,.711,.553),vec3(1.,.818,.566),pow(c,4.));
   vec3 sky=mix(horizon,vec3(.143,.353,.59),smoothstep(.06,.84,d.y));
   sky+=vec3(1.,.61,.23)*(.25*pow(c,28.)+.45*exp(-r*23.));
   sky+=vec3(1.,.89,.68)*(1.-smoothstep(.013,.015,r));
   float az=atan(d.x,-d.z),peak=-.5;
   for(int i=0;i<2;i++){
    float k=float(i),x=az*8.+k*81.;
    float crest=.014+.136*n(vec2(x,3.))+.056*n(vec2(x*3.,1.))+.018*n(vec2(x*14.,3.))-.071*k;
    if(d.y<crest){
     vec2 q=vec2(x+1.65*d.y,d.y*3.);
     float f=n(q*17.)*.36+n(q*6.)*.48+n(q*55.)*.16;
     vec3 ridge=mix(vec3(.39,.407,.539),vec3(1.,.815,.67),smoothstep(.33,.57,f+d.y-crest));
     sky=mix(ridge,horizon,.54-.24*k);
    }
    peak=max(peak,crest);
   }
   float dy=altitude(d),origin=altitude(cameraPosition);
   if(d.y>peak&&dy>.035&&origin<735.){
    float a=max(0.,(420.-origin)/dy),b=min(4250.,(735.-origin)/dy);
    float stride=max(0.,b-a)/float(samples);
    float jitter=.43+.14*fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
    float trans=1.;vec3 result=vec3(0.);
    for(int i=0;i<32;i++){
     if(i>=samples||trans<.018)break;
     vec3 p=cameraPosition+d*(a+stride*(float(i)+jitter));
     float h=(altitude(p)-420.)/315.;
     vec3 q=advect(p);
     float f=field3(q);
     vec3 detail=q*vec3(1.8,.72,1.8);
     f+=.127*(value3(detail*6.8)-.5)+.082*(value3(detail*15.)-.5)+.055*(value3(detail*32.)-.5);
     if(samples>20)f+=.032*(value3(detail*68.)-.5);
     float rho=smoothstep(.47,.615,f-.235*pow(abs(h*2.-1.),2.))*smoothstep(0.,.15,h)*(1.-smoothstep(.8,1.,h));
     if(rho>.002){
      float lit=clamp(.62+(f-field3(advect(p+solar*42.)))*4.2-.38*rho,0.,1.);
      vec3 col=mix(vec3(.28,.303,.42),vec3(.834,.676,.604),.51*h+.40*lit);
      col+=vec3(1.,.68,.32)*lit*(.46+.77*pow(c,13.))*(1.-.26*rho);
      col=mix(col,horizon,smoothstep(1600.,4300.,length(p-cameraPosition)));
      float density=1.-exp(-rho*stride*.018);
      result+=col*trans*density;trans*=1.-density;
     }
    }
    sky=result+trans*sky;
   }
   sky+=vec3(1.,.53,.18)*.17*exp(-r*9.);
   sky=mix(sky,vec3(.39,.47,.56)+.15*n(d.xz*4.),stormCover*.88);
   gl_FragColor=vec4(mix(sky,vec3(.54,.61,.69),valleyFog*.95),1.);
  }`}));
 sky.renderOrder=99;scene.add(sky);
 // Render depths from the light, with the same alpha cutout as the fir branches.
 const eye=new T.OrthographicCamera(-270,270,270,-270,1,2100);eye.layers.set(1);
 const depth=new T.MeshBasicMaterial({side:T.DoubleSide});
 const printed=new T.MeshBasicMaterial({side:T.DoubleSide,alphaTest:.27});
 let target,last=-100,focus=V(0,0,0),casters=[];
 function configure(level){
  uniforms.samples.value=[15,23,32,9][level];
  const n=[1024,1536,2048,768][level];
  if(target)target.dispose();
  target=new T.WebGLRenderTarget(n,n,{depthTexture:new T.DepthTexture(n,n,T.UnsignedIntType)});
  uniforms.shadeMap.value=target.depthTexture;uniforms.texel.value=1/n;last=-100;
 }
 function cast(mesh){
  mesh.layers.enable(1);
  if(mesh.material.alphaTest>.1)printed.map=mesh.material.map
 }
 function draw(time){
  uniforms.windTime.value=time;sky.position.copy(cam.position);
  const phase=.048*sin(time*.028);
  light.set(.123+phase,.227+.012*sin(time*.019),-1).normalize();sun.position.copy(light).multiplyScalar(1000);
  if(!renderer.setRenderTarget)return;
  if(time-last<.12&&focus.distanceTo(cam.position)<14)return;
  last=time;focus.copy(cam.position);
  const centre=focus.clone().add(V(0,-38,-105));
  eye.position.copy(centre).addScaledVector(light,1120);eye.lookAt(centre);eye.updateMatrixWorld();
  // Anchor the light frustum to whole shadow texels to reduce shimmer during flight.
  const origin=V().project(eye),unit=2*uniforms.texel.value;
  const delta=V(origin.x-Math.round(origin.x/unit)*unit,origin.y-Math.round(origin.y/unit)*unit,0);
  eye.position.add(delta.multiplyScalar(270).applyQuaternion(eye.quaternion));eye.updateMatrixWorld();
  uniforms.lightView.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
  casters.length=0;
  scene.traverseVisible(o=>{
   if(o.isMesh&&o.layers.test(eye.layers)){casters.push([o,o.material]);o.material=o.material.alphaTest>.1?printed:depth}
  });
  renderer.setRenderTarget(target);renderer.render(scene,eye);renderer.setRenderTarget(null);
  for(const [o,m] of casters)o.material=m
 }
 function weather(storm,fog){
  uniforms.stormCover.value=storm;uniforms.valleyFog.value=fog;
  scene.fog.density=.00072+.004*storm+.008*fog
 }
 function shelter(amount){
  sun.intensity=3.6*(1-.88*amount)*(1-.76*max(uniforms.stormCover.value,uniforms.valleyFog.value));
  air.intensity=1.48*(1-.24*amount)
 }
 return {atmosphere,shadows,uniforms,configure,cast,draw,shelter,weather}
}
