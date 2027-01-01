// The shadows of moving things: the same shape, flattened on to the ground along the sun. The big shadow map only holds the houses and is redrawn only when you move.
import {T,U} from './core.js?2'
// o.key: any name, o.vh: attributes, o.skin: code that changes the local corner p before the thing is put in its place, o.lift: height above its base, o.k: strength
export function shadowMat(o={}){
  const m=new T.ShaderMaterial({lights:true,transparent:true,depthWrite:false,side:T.DoubleSide,
    stencilWrite:true,stencilRef:1,stencilFunc:T.EqualStencilFunc,stencilZPass:T.IncrementStencilOp, // one dot is darkened only once
    uniforms:{...T.UniformsUtils.clone(T.UniformsLib.lights)},
    vertexShader:`#include <common>
#include <shadowmap_pars_vertex>
uniform vec3 uSun,uHop;varying float vF;
${o.vh||''}
void main(){vec3 p=position,transformedNormal=vec3(0.,1.,0.);
${o.skin||''}
vec4 b=instanceMatrix*vec4(p,1.);b/=b.w;float y0=instanceMatrix[3].y+${(o.lift??.025).toFixed(3)}-(distance(instanceMatrix[3].xz,uHop.xy)<.1?uHop.z:0.),h=max(b.y-y0,0.);vec3 w=vec3(b.xz-uSun.xz/max(uSun.y,.05)*h,y0).xzy;vF=distance(w,cameraPosition);
vec4 worldPosition=vec4(w,1.);
#include <shadowmap_vertex>
gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader:`#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
uniform float uNight;varying float vF;
void main(){float s=1.;
#if defined(USE_SHADOWMAP)&&NUM_DIR_LIGHT_SHADOWS>0
DirectionalLightShadow d=directionalLightShadows[0];s=getShadow(directionalShadowMap[0],d.shadowMapSize,d.shadowBias,d.shadowRadius,vDirectionalShadowCoord[0]);
#endif
float a=s*${(o.k??1).toFixed(2)}*mix(.62,.22,uNight)*(1.-smoothstep(90.,150.,vF));if(a<.01)discard;gl_FragColor=vec4(vec3(.012,.016,.028),a);}`})
  m.uniforms.uSun=U.uSun;m.uniforms.uHop=U.uHop;m.uniforms.uNight=U.uNight;m.customProgramCacheKey=()=>'shade'+(o.key||'');return m
}
