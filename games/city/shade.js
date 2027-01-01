/* Jurtu City: light. Everything in the town is drawn with these few sums: sun and sky, soft shadows, dark streets between high houses,
   haze, lamps at night, and film-like colours at the end. */
import * as T from '../../js/vendor/three.module.min.js';
export { T };
const V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), u = (value) => ({ value });
export const U = {
  uSun: u(V3(0, 1, 0)), uSunC: u(V3()), uSky: u(V3()), uGnd: u(V3()), uHor: u(V3()), uZen: u(V3()), uWarm: u(V3()), uAz: u(V3()), uEye: u(V3()), uGlow: u(V3()), uNight: u(0), uTime: u(0), uFog: u(.000085), uExpo: u(1), uLit: u(new T.Vector4()),
  uSh: u(null), uShM: u(new T.Matrix4()), uShT: u(new T.Vector3(1 / 2048, .6, 1)), uTown: u(null), uC: u(null), uN: u(null), uNoise: u(null), uH: u(null), uMap: u(null), uMapOn: u(0), uMacro: u(null)
};
export const SIZE = 2304;   // metres of the town maps (height of the land, lamps, dirt)
export const HEAD = `precision highp float;precision highp int;precision highp sampler2DArray;precision highp sampler2DShadow;
uniform vec3 uSun,uSunC,uSky,uGnd,uHor,uZen,uWarm,uAz,uEye,uGlow;uniform float uNight,uTime,uFog,uExpo;uniform mat4 uShM;uniform vec3 uShT;uniform vec4 uLit;
uniform sampler2DShadow uSh;uniform sampler2D uTown,uNoise;
float hash1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
vec3 sky(vec3 d){float y=max(d.y,0.),s=max(dot(d,uSun),0.),w=dot(d.xz,uAz.xy)/max(length(d.xz),.001)*.5+.5;vec3 h=mix(uHor,uWarm,uAz.z*(.16+.84*w*w)),c=mix(h,uZen,1.-exp(-y*3.4));c=mix(c,h,exp(-y*14.)*.55);return c+uGlow*(pow(s,6.)*.28+pow(s,48.)*.5)*exp(-y*1.6);}
float shade(vec3 p,vec3 n){if(uShT.z<.5)return 1.;vec3 c=(uShM*vec4(p+n*uShT.y,1.)).xyz;vec2 e=abs(c.xy-.5)*2.;float m=max(e.x,e.y);if(m>1.||c.z>1.)return 1.;float t=uShT.x;
float s=texture(uSh,c)*2.+texture(uSh,c+vec3(t,t*.5,0.))+texture(uSh,c+vec3(-t,-t*.5,0.))+texture(uSh,c+vec3(-t*.5,t,0.))+texture(uSh,c+vec3(t*.5,-t,0.));return mix(s/6.,1.,smoothstep(.82,1.,m));}
vec4 town(vec3 p){return texture(uTown,p.xz/${SIZE}.+.5);}
float open(vec4 t,float y){return 1./(1.+max(0.,t.r*220.-max(y,0.))*.040);}            // how much sky is left between the houses
vec3 lamps(vec4 t,float y,vec3 n){return vec3(1.,.62,.30)*(t.g*uNight*exp(-max(y,0.)/17.)*(.62+.38*abs(n.y))*.55);}
vec3 lit(vec3 a,vec3 n,vec3 p,float s,float ao,float y){vec4 t=town(p);float o=open(t,y);vec3 m=mix(uGnd,uSky,n.y*.5+.5);return a*(uSunC*max(dot(n,uSun),0.)*s+m*o*ao+uGnd*uSunC*.05*(1.-o)+lamps(t,y,n));}
vec3 haze(vec3 c,vec3 p){vec3 d=p-uEye;float l=length(d);d/=l;float f=1.-exp(-l*uFog*(.35+.65*exp(-max(p.y,0.)/260.)));return mix(c,sky(normalize(vec3(d.x,max(d.y,.015),d.z)))*vec3(.94,.97,1.02),f);}
vec3 film(vec3 v){v*=uExpo;const mat3 a=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
v=a*v;v=clamp(log2(max(v,1e-6)),-12.47393,4.026069);v=(v+12.47393)/16.5;vec3 x=v*v,y=x*x;v=15.5*y*x-40.14*y*v+31.96*y-6.868*x*v+.4298*x+.1191*v-.00232;
float l=dot(v,vec3(.2126,.7152,.0722));v=pow(max(v,0.),vec3(1.16));l=pow(l,1.16);v=l+1.24*(v-l);
const mat3 b=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);return clamp(b*v,0.,1.);}
out vec4 o;
`;
export const VHEAD = `precision highp float;precision highp int;precision highp sampler2DShadow;uniform mat4 viewMatrix,projectionMatrix;uniform vec3 uEye;uniform float uTime;
`;
export const material = (vs, fs, o = {}, more = {}) => new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: VHEAD + vs, fragmentShader: HEAD + fs, uniforms: { ...U, ...more }, ...o });
export const plain = (vs, fs, o = {}, more = {}) => new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: VHEAD + vs, fragmentShader: fs || 'precision mediump float;out vec4 o;void main(){o=vec4(1.);}', uniforms: { ...U, ...more }, ...o });

// ---- the time of the day: 0..24. Gives all colours of the light
const mix = (a, b, t) => a + (b - a) * t, sm = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, set = (v, a) => v.set(a[0], a[1], a[2]), mixa = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
export function daylight(h) {
  const a = (h - 12) / 24 * 2 * Math.PI, e = Math.sin(Math.PI / 2 * Math.cos(a) * .98) * .93 - .03 + .0, el = Math.asin(Math.max(-1, Math.min(1, e))), az = a * 1.0 + .62, day = sm(-.10, .22, e), low = sm(.42, .02, Math.abs(e)) * sm(-.16, .0, e);
  let sx = -Math.sin(az) * Math.cos(el), sz = Math.cos(az) * Math.cos(el), sy = Math.sin(el); const air = 1 / (Math.max(.02, sy) + .15 * Math.pow(93.9 - Math.acos(Math.max(0, sy)) * 57.3, -1.253)), sun = [Math.exp(-.055 * air), Math.exp(-.120 * air), Math.exp(-.265 * air)], on = sm(-.03, .05, sy);
  let c = sun.map((v) => v * 3.9 * on), moon = 0; if (sy < .0) { moon = sm(0, -.12, sy); sx = -.42; sz = .38; sy = .82; const l = Math.hypot(sx, sy, sz); sx /= l; sy /= l; sz /= l; c = [.050 * moon, .070 * moon, .115 * moon]; }
  set(U.uSun.value, [sx, sy, sz]); set(U.uSunC.value, c);
  set(U.uZen.value, mixa(mixa([.0045, .0075, .018], [.085, .20, .52], day), [.14, .17, .36], low * .55)); set(U.uHor.value, mixa(mixa([.014, .018, .034], [.50, .64, .80], day), [.40, .38, .48], low * .30)); set(U.uWarm.value, [.96, .50, .29]); set(U.uAz.value, [-Math.sin(az), Math.cos(az), low * .74]);
  set(U.uGlow.value, mixa([0, 0, 0], mixa([.42, .38, .30], [1.9, .82, .28], low), sm(-.14, .05, e))); set(U.uSky.value, mixa(mixa([.018, .026, .050], [.40, .53, .76], day), [.46, .40, .46], low * .5)); set(U.uGnd.value, mixa([.010, .011, .016], [.20, .19, .165], day));
  const night = sm(.10, -.08, e); U.uNight.value = night; U.uExpo.value = mix(1.02, 2.5, sm(.03, -.13, e)); U.uFog.value = .000085 * (1 - .5 * low); return { night, el, e };
}
// Share of the windows with light at an hour: homes, offices, shops, street
export const windows = (h, night) => { const eve = h > 12 ? sm(16, 19, h) * (1 - .82 * sm(22.2, 24.4, h)) : .10 + .30 * sm(5.2, 6.6, h) * (1 - sm(7.5, 9, h)), off = h > 12 ? mix(.55, .22, sm(18, 22.5, h)) : mix(.10, .5, sm(6, 8, h)); return [eve * night, off * night, (h > 12 ? mix(1, .55, sm(22, 24, h)) : mix(.4, 1, sm(5, 7, h))) * night, night]; };
