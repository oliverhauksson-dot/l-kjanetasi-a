/* Jurtu City: the picture. Camera, sky, land, water, trees and shadows. Houses, roads and cars have files of their own. */
import { T, U, SIZE, HEAD, material, plain, daylight, windows } from './shade.js?1';
import { N, CELL, EDGE, ground, forest, HALF } from './land.js?1';
import { clamp, lerp, smooth, noise, fbm, hash, rng, turn } from './math.js?1';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

// How much this machine can do: 0 phone or old laptop, 1 normal, 2 strong
export function power(gl) {
  const e = gl.getExtension('WEBGL_debug_renderer_info'), g = e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : '', touch = matchMedia('(pointer: coarse)').matches, mem = navigator.deviceMemory || 8;
  if (/swiftshader|llvmpipe|software|basic render/i.test(g)) return 0; if (touch) return /apple/i.test(g) || mem >= 6 ? 1 : 0; if (/mali|adreno|powervr|uhd graphics 6[01]|hd graphics [2-6]|celeron|pentium/i.test(g) || mem < 4) return 0; return /rtx|radeon rx|apple m|arc|geforce/i.test(g) ? 2 : 1;
}
export class View {
  constructor(canvas, land, o = {}) {
    this.canvas = canvas; this.land = land; const gl = canvas.getContext('webgl2', { antialias: o.smooth !== false, alpha: false, powerPreference: 'high-performance', stencil: false }); if (!gl) throw new Error('no-3d');
    const R = this.R = new T.WebGLRenderer({ canvas, context: gl, antialias: true }); this.gl = gl; this.level = o.level ?? power(gl); R.outputColorSpace = T.LinearSRGBColorSpace; R.toneMapping = T.NoToneMapping; R.autoClear = false; R.info.autoReset = false; R.debug.checkShaderErrors = !!o.check;
    this.scene = new T.Scene(); this.casters = new T.Scene(); this.scene.matrixAutoUpdate = false; this.cam = new T.PerspectiveCamera(38, 1, 5, 9000); this.aim = V(-60, 7, -640); this.far = 420; this.yaw = 0; this.pitch = .62; this.want = { x: -60, z: -640, far: 420, yaw: 0, pitch: .62 }; this.hour = 15.2; this.fr = new T.Frustum(); this.pv = new T.Matrix4(); this.moved = true; this.draws = []; this.scale = 1;
    const S = this.level ? 2048 : 1024; this.sh = new T.WebGLRenderTarget(S, S, { depthTexture: new T.DepthTexture(S, S, T.UnsignedIntType) }); this.sh.depthTexture.compareFunction = T.LessEqualCompare; this.sh.depthTexture.minFilter = this.sh.depthTexture.magFilter = T.LinearFilter; U.uSh.value = this.sh.depthTexture; this.shS = S; this.sun = new T.OrthographicCamera(-1, 1, 1, -1, 1, 4000); this.shAt = { k: '' };
    this.noiseTex(); this.maps(); this.makeSky(); this.makeLand(); this.makeWater(); this.size();
  }
  // ---- small pictures made here: noise, and the maps of the town
  tex(data, w, h, f = T.RGBAFormat, type = T.UnsignedByteType, o = {}) { const t = new T.DataTexture(data, w, h, f, type); t.minFilter = o.mip ? T.LinearMipmapLinearFilter : o.near ? T.NearestFilter : T.LinearFilter; t.magFilter = o.near ? T.NearestFilter : T.LinearFilter; t.generateMipmaps = !!o.mip; t.wrapS = t.wrapT = o.wrap ? T.RepeatWrapping : T.ClampToEdgeWrapping; t.needsUpdate = true; return t; }
  noiseTex() { // repeats without a seam. r, g: waves, b: clouds, a: grain
    const n = 256, d = new Uint8Array(n * n * 4), per = (x, y, p, s) => { let v = 0, k = .5, t = 0; for (let o = 0; o < 5; o++) { const q = p << o, u = x / n * q, w = y / n * q, i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, e = a * a * (3 - 2 * a), f = b * b * (3 - 2 * b), h = (c, r) => hash(((c % q) + q) % q, ((r % q) + q) % q, s + o); v += k * lerp(lerp(h(i, j), h(i + 1, j), e), lerp(h(i, j + 1), h(i + 1, j + 1), e), f); t += k; k *= .5; } return v / t; };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4; d[o] = 255 * per(x, y, 8, 1); d[o + 1] = 255 * per(x, y, 8, 9); d[o + 2] = 255 * per(x, y, 4, 17); d[o + 3] = 255 * hash(x, y, 33); } U.uNoise.value = this.tex(d, n, n, T.RGBAFormat, T.UnsignedByteType, { wrap: 1, mip: 1 });
  }
  maps() {
    const m = 256, d = new Uint8Array(m * m * 4); this.townD = d; this.townN = m; U.uTown.value = this.tex(d, m, m); this.infoD = new Uint8Array(m * m * 4); U.uMap.value = this.tex(this.infoD, m, m);
    const k = 384, e = new Uint8Array(k * k * 4); for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const x = (i / (k - 1) - .5) * 6912, z = (j / (k - 1) - .5) * 6912, o = (j * k + i) * 4; e[o] = 255 * smooth(.52, .68, fbm(x / 210, z / 210, 31, 3)); e[o + 1] = 255 * fbm(x / 420, z / 420, 51, 4); e[o + 2] = 255 * fbm(x / 95, z / 95, 61, 3); e[o + 3] = 255 * clamp((fbm(x / 700, z / 700, 71, 2) - .3) * 2.5, 0, 1); } U.uMacro.value = this.tex(e, k, k, T.RGBAFormat, T.UnsignedByteType, { mip: 1 });
    this.heightD = new Float32Array(this.land.h); U.uH.value = this.tex(this.heightD, N, N, T.RedFormat, T.FloatType, { near: 1 });
  }
  landChanged() { this.heightD.set(this.land.h); U.uH.value.needsUpdate = true; this.shAt.k = ''; }
  townChanged() { U.uTown.value.needsUpdate = true; }
  makeSky() {
    const g = new T.BufferGeometry(); g.setAttribute('p', new T.BufferAttribute(new Float32Array([-1, -1, 3, -1, -1, 3]), 2)); g.setIndex([0, 1, 2]); g.boundingSphere = new T.Sphere(V(), 1e9);
    this.skyM = material(`in vec2 p;uniform mat4 uInv;out vec3 vD;void main(){vec4 a=uInv*vec4(p,1.,1.),b=uInv*vec4(p,-1.,1.);vD=a.xyz/a.w-b.xyz/b.w;gl_Position=vec4(p,1.,1.);}`, `in vec3 vD;
void main(){vec3 d=normalize(vD);vec3 c=sky(d);float s=dot(d,uSun);c+=uSunC*smoothstep(.99955,.9998,s)*6.*(1.-uNight*.9);
if(d.y>.0){vec2 q=d.xz/(d.y+.12);float n=texture(uNoise,q*.05+uTime*.0011).b*.62+texture(uNoise,q*.13-uTime*.0006).b*.38;float k=smoothstep(.50,.74,n)*smoothstep(.0,.16,d.y);float e=texture(uNoise,q*.05+uSun.xz*.012+uTime*.0011).b;vec3 w=uSky*1.25+uSunC*.26*clamp(1.-(e-n)*3.,.35,1.3)+uGlow*.25*pow(max(s,0.),4.);c=mix(c,w,k*.78);
if(uNight>.2){vec2 g=d.xz/(d.y+.35)*92.;vec2 i=floor(g);float h=hash1(i),u=fract(h*817.3);c+=mix(vec3(1.,.9,.78),vec3(.78,.87,1.),u)*step(.976,h)*smoothstep(.17,.03,length(fract(g)-.5-(vec2(u,fract(h*331.7))-.5)*.6))*uNight*(.07+.5*u*u*u)*(1.-k)*smoothstep(.06,.4,d.y);}}
o=vec4(film(c),1.);}`, { depthTest: false, depthWrite: false }, { uInv: { value: new T.Matrix4() } });
    this.add(g, this.skyM, -10);
  }
  add(g, m, order = 0, shadow) { const q = new T.Mesh(g, m); q.frustumCulled = false; q.matrixAutoUpdate = false; q.renderOrder = order; this.scene.add(q); if (shadow) { const s = new T.Mesh(shadow.g || g, shadow.m || shadow); s.frustumCulled = false; s.matrixAutoUpdate = false; this.casters.add(s); q.userData.shadow = s; } return q; }
  // ---- land
  makeLand() {
    const C = 32, k = (N - 1) / C, P = [], I = []; for (let j = 0; j <= C; j++) for (let i = 0; i <= C; i++) P.push(i, j); for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const a = j * (C + 1) + i; I.push(a, a + C + 1, a + 1, a + 1, a + C + 1, a + C + 2); }
    const g = new T.InstancedBufferGeometry(); g.setAttribute('p', new T.BufferAttribute(new Uint8Array(P), 2)); g.setIndex(I); this.chunks = []; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) this.chunks.push([i * C, j * C]); this.chunkA = new T.InstancedBufferAttribute(new Float32Array(this.chunks.length * 2), 2); this.chunkA.setUsage(T.DynamicDrawUsage); g.setAttribute('at', this.chunkA); g.instanceCount = this.chunks.length; this.landG = g;
    const fs = `uniform sampler2DArray uC;uniform sampler2D uMacro,uMap;uniform float uMapOn;in vec3 vP,vN;
void main(){vec3 n=normalize(vN);vec4 m=texture(uMacro,vP.xz/6912.+.5);float ds=distance(vP,uEye);float g0=texture(uNoise,vP.xz/61.).b,g1=texture(uNoise,vP.xz/17.).r;
vec3 a=texture(uC,vec3(vP.xz/10.,36.)).rgb,b=texture(uC,vec3(vP.zx/37.+.3,36.)).rgb;vec3 c=mix(a,b,.45)*.74;c*=mix(vec3(.84,.92,.80),vec3(1.22,1.06,.84),clamp(m.g*1.5-.35+(g0-.5)*.5,0.,1.));c*=mix(1.,.62,m.r)*(.80+.42*m.b);
float f=smoothstep(.72,.9,m.a)*(1.-m.r);vec2 q=vP.xz/vec2(168.,232.);q.x+=floor(q.y)*.37;vec2 id=floor(q),e=abs(fract(q)-.5);float h=hash1(id+3.);float out_=smoothstep(1060.,1240.,max(abs(vP.x),abs(vP.z)));vec3 fc=h<.3?vec3(.20,.185,.075):h<.55?vec3(.135,.16,.05):h<.8?vec3(.095,.14,.045):vec3(.17,.125,.07);fc*=.85+.3*texture(uNoise,vec2(h>.5?vP.x:vP.z,1.)/7.).r*(1.-smoothstep(300.,1200.,ds))+.1;c=mix(c,fc*mix(1.,.55,smoothstep(.478,.492,max(e.x,e.y))),f*out_*smoothstep(30.,16.,vP.y)*smoothstep(2.5,5.,vP.y));
float hi=smoothstep(70.,300.,vP.y);if(hi>0.){vec2 u=vP.xz/2300.,w=vP.zx/870.+.37;const vec2 k=vec2(.007,0.);float s0=texture(uNoise,u).r,t0=texture(uNoise,w).g;vec3 r=vec3(texture(uNoise,u+k.xy).r-s0,0.,texture(uNoise,u+k.yx).r-s0)*9.+vec3(texture(uNoise,w+k.yx).g-t0,0.,texture(uNoise,w+k.xy).g-t0)*4.5;n=normalize(n-r*hi);g0=mix(g0,s0*.6+t0*.4,hi);}
float st=smoothstep(.90,.76,n.y+(g1-.5)*.14*(1.-hi));vec3 rk=texture(uC,vec3(vP.xz/19.,28.)).rgb*vec3(.62,.60,.57)*(.7+.6*g1);c=mix(c,rk,st);c=mix(c,vec3(.56,.57,.58)*(.8+.3*g1),smoothstep(300.,470.,vP.y+(g0-.5)*420.)*smoothstep(.50,.78,n.y));
float w=smoothstep(2.3,.5,vP.y+(g1-.5)*1.1);c=mix(c,vec3(.235,.20,.145)*(.8+.4*g0),w);c*=mix(1.,.34,smoothstep(.25,-1.6,vP.y));
vec3 L=lit(c,n,vP,shade(vP,n),1.,0.);if(uMapOn>0.&&max(abs(vP.x),abs(vP.z))<1100.){vec4 i=texture(uMap,vP.xz/${SIZE}.+.5);L=mix(L*.55+dot(L,vec3(.3))*.3,i.rgb*.8,i.a*uMapOn);}o=vec4(film(haze(L,vP)),1.);}`;
    this.landM = material(`precision highp sampler2D;in vec2 p,at;uniform sampler2D uH;out vec3 vP,vN;float h(ivec2 q){return texelFetch(uH,clamp(q,ivec2(0),ivec2(${N - 1})),0).r;}
void main(){ivec2 q=ivec2(p+at);float y=h(q);vP=vec3((p+at).x*${CELL}.-${EDGE}.,y,(p+at).y*${CELL}.-${EDGE}.);vN=vec3(h(q-ivec2(1,0))-h(q+ivec2(1,0)),${CELL * 2}.,h(q-ivec2(0,1))-h(q+ivec2(0,1)));gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`, fs);
    this.landMesh = this.add(g, this.landM, 3);
    // the far land: rings that get wider, down to the sea and up to the mountains
    const A = 192, rings = [EDGE]; for (let r = EDGE, d = 24; r < 7600; d *= 1.16) { r += d; rings.push(r); } const Q = [], J = [], edge = (r, i) => { const s = i / A * 4, k_ = Math.floor(s) % 4, t = (s - Math.floor(s)) * 2 - 1; return k_ === 0 ? [t * r, -r] : k_ === 1 ? [r, t * r] : k_ === 2 ? [-t * r, r] : [-r, -t * r]; };
    for (const r of rings) for (let i = 0; i < A; i++) { const [sx, sz] = edge(r, i), l = Math.hypot(sx, sz), e = smooth(1200, 3600, r), x = lerp(sx, sx / l * r * 1.12, e), z = lerp(sz, sz / l * r * 1.12, e); Q.push(x, ground(x, z), z); }
    for (let k_ = 0; k_ + 1 < rings.length; k_++) for (let i = 0; i < A; i++) { const a = k_ * A + i, b = k_ * A + (i + 1) % A, c = a + A, d = b + A; J.push(a, b, c, b, d, c); } const f = new T.BufferGeometry(); f.setAttribute('p', new T.BufferAttribute(new Float32Array(Q), 3)); f.setIndex(J); f.setAttribute('position', f.getAttribute('p')); f.computeVertexNormals(); f.setAttribute('n', f.getAttribute('normal')); f.deleteAttribute('position'); f.deleteAttribute('normal');
    const nn = f.getAttribute('n'); for (let i = 0; i < nn.count; i++) if (nn.getY(i) < 0) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i)); this.farMesh = this.add(f, material(`in vec3 p,n;out vec3 vP,vN;void main(){vP=p;vN=n;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`, fs, { side: T.DoubleSide }), 4);
  }
  makeWater() {
    const g = new T.BufferGeometry(); g.setAttribute('p', new T.BufferAttribute(new Float32Array([-9000, 0, -9000, 9000, 0, -9000, -9000, 0, 9000, 9000, 0, 9000]), 3)); g.setIndex([0, 2, 1, 1, 2, 3]);
    this.add(g, material(`in vec3 p;out vec3 vP;void main(){vP=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`, `precision highp sampler2D;uniform sampler2D uH;in vec3 vP;float hh(vec2 q){vec2 f=fract(q);ivec2 i=ivec2(floor(q));float a=texelFetch(uH,i,0).r,b=texelFetch(uH,i+ivec2(1,0),0).r,c=texelFetch(uH,i+ivec2(0,1),0).r,d=texelFetch(uH,i+ivec2(1,1),0).r;return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
void main(){vec2 x=vP.xz;float l=distance(vP,uEye);vec2 q=(x+${EDGE}.)/${CELL}.;float h=max(abs(x.x),abs(x.y))<${EDGE - CELL}.?hh(q):-6.;if(h>.35)discard;float dp=-h;
vec2 a=texture(uNoise,x/43.+uTime*vec2(.006,.011)).rg-.5,b=texture(uNoise,x/13.+uTime*vec2(-.017,.012)).gr-.5,c=texture(uNoise,x/190.+uTime*.0016).rg-.5;float k=1./(1.+l*.0016);vec3 n=normalize(vec3((a*.11+b*.085)*k+c*.05,1.).xzy);
vec3 v=normalize(uEye-vP),r=reflect(-v,n);r.y=abs(r.y);float f=.025+.975*pow(1.-max(dot(n,v),0.),5.);vec3 w=mix(vec3(.085,.115,.085),vec3(.012,.040,.052),smoothstep(.0,3.4,dp));float s=shade(vP,vec3(0.,1.,0.));vec4 t=town(vP);
vec3 L=w*(uSky*open(t,0.)+uSunC*.5*s*max(uSun.y,0.));L=mix(L,sky(r)*mix(.42,1.,open(t,0.)),f);L+=uSunC*pow(max(dot(r,uSun),0.),420.)*5.*s;L+=lamps(t,2.,vec3(0.,1.,0.))*.22;float fo=smoothstep(.5,.05,dp+(a.x+b.y)*.5)*.22;L=mix(L,uSky*.8+uSunC*.35*s,fo);o=vec4(film(haze(L,vP)),smoothstep(-.3,.25,dp));}`, { transparent: true, depthWrite: false }), 6);
  }
  // ---- trees: photographs of Blender trees that turn to you
  makeTrees(art) {
    const S = art.trees, kinds = S.map((k) => k[1]); this.treeMax = 16000; this.treeN = 0; const A = this.treeA = new Float32Array(this.treeMax * 4), B = this.treeB = new Float32Array(this.treeMax * 4); this.treeAt = new Map(); this.treeDirty = true;
    const mk = () => { const g = new T.InstancedBufferGeometry(); g.setAttribute('p', new T.BufferAttribute(new Float32Array([-.5, -.5, .5, -.5, -.5, .5, .5, .5]), 2)); g.setIndex([0, 1, 2, 2, 1, 3]); const a = new T.InstancedBufferAttribute(new Float32Array(this.treeMax * 4), 4), b = new T.InstancedBufferAttribute(new Float32Array(this.treeMax * 4), 4); a.setUsage(T.DynamicDrawUsage); b.setUsage(T.DynamicDrawUsage); g.setAttribute('a', a); g.setAttribute('b', b); g.instanceCount = 0; return g; };
    const common = `in vec2 p;in vec4 a,b;uniform float uR[5];out vec2 vU,vW;out float vM;vec2 frame(float f){return vec2(mod(f,8.),floor(f/8.))/8.;}`, place = (dir) => `float R=uR[int(b.x)]*a.w;vec3 ce=a.xyz+vec3(0.,R*.48,0.);vec3 v=${dir};vec3 r=normalize(vec3(v.z,0.,-v.x)+vec3(1e-4,0.,0.));vec3 up=cross(v,r);float e=asin(clamp(v.y,-1.,1.))*57.3;float i=clamp(e<40.?(e-12.)/28.:1.+(e-40.)/30.,0.,2.),j=min(floor(i),1.);vM=i-j;float f=b.x*12.+b.y*3.+j;vec2 q=vec2(p.x+.5,.5-p.y)/8.;vU=frame(f)+q;vW=frame(f+1.)+q;vec3 w=ce+(r*p.x+up*p.y)*R;`;
    this.treeU = { uTc: { value: art.treeC }, uTn: { value: art.treeN }, uR: { value: kinds } }; this.treeG = mk(); this.treeS = mk(); const aa = this.R.getContext().getContextAttributes().antialias;
    const m = material(common + `out vec3 vP,vR,vUp,vV;out float vS,vT;uniform mat4 uShM;uniform vec3 uSun,uShT;uniform sampler2DShadow uSh;void main(){${place('normalize(uEye-ce)')}vP=w;vR=r;vUp=up;vV=v;vT=b.z;vec3 l=a.xyz+vec3(0.,R*(.2+.6*(p.y+.5)),0.)+uSun*R*.62;vec3 c=(uShM*vec4(l,1.)).xyz;vec2 k=abs(c.xy-.5)*2.;vS=uShT.z<.5||max(k.x,k.y)>1.||c.z>1.?1.:texture(uSh,c);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`, `uniform sampler2D uTc,uTn;in vec2 vU,vW;in float vM,vS,vT;in vec3 vP,vR,vUp,vV;
void main(){vec4 a=texture(uTc,vU),b=texture(uTc,vW);vec4 c=mix(a,b,vM);float w=max(fwidth(c.a),.0001);float al=clamp((c.a-.42)/w+.5,0.,1.);${aa ? 'if(al<.02)discard;' : 'if(c.a<.42)discard;al=1.;'}vec3 m=mix(texture(uTn,vU).rgb,texture(uTn,vW).rgb,vM)*2.-1.;vec3 n=normalize(vR*m.x+vUp*m.y+vV*m.z);vec3 k=pow(c.rgb,vec3(2.2));k*=mix(vec3(.84,.95,.74),vec3(1.26,1.14,.90),vT)*1.72;
float d=dot(n,uSun);vec4 t=town(vP);float op=open(t,vP.y-6.);vec3 L=k*(uSunC*vS*(max(d*.78+.22,0.)*.95+.16*max(-dot(vV,uSun),0.))+mix(uGnd,uSky,n.y*.5+.5)*op*.95+lamps(t,5.,n)*1.2);o=vec4(film(haze(L,vP)),al);}`, { alphaToCoverage: aa, side: T.DoubleSide }, this.treeU);
    this.treeMesh = this.add(this.treeG, m, 2, { g: this.treeS, m: plain(common + `uniform vec3 uSun;void main(){${place('uSun')}gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`, `precision mediump float;uniform sampler2D uTc;in vec2 vU,vW;in float vM;out vec4 o;void main(){if(mix(texture(uTc,vU).a,texture(uTc,vW).a,vM)<.45)discard;o=vec4(1.);}`, { side: T.DoubleSide }, this.treeU) });
  }
  // All trees of one owner (the woods, a street, a park) are set together and go together. L: [x, y, z, size, kind, chance]
  setTrees(owner, L) { if (L && L.length) this.treeAt.set(owner, L); else if (!this.treeAt.delete(owner)) return; this.treeDirty = true; }
  gatherTrees() { let n = 0; const A = this.treeA, B = this.treeB; for (const L of this.treeAt.values()) for (const t of L) { if (n >= this.treeMax || t[6]) continue; const o = n++ * 4, h = t[5]; A[o] = t[0]; A[o + 1] = t[1]; A[o + 2] = t[2]; A[o + 3] = t[3]; B[o] = t[4]; B[o + 1] = Math.floor(h * 4) % 4; B[o + 2] = h * 7.13 % 1; B[o + 3] = 0; } this.treeN = n; this.treeDirty = false; this.moved = true; }
  // ---- camera: looks at a point on the land
  size() { const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, d = Math.min(devicePixelRatio || 1, this.level === 2 ? 2 : this.level ? 1.5 : 1.25) * this.scale; this.R.setPixelRatio(d); this.R.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w / h < .8 ? 50 : 38; this.moved = true; this.w = w; this.h = h; }
  place(dt = 0) {
    const q = this.want, k = dt ? 1 - Math.exp(-dt * 11) : 1, lim = HALF - 20; q.x = clamp(q.x, -lim, lim); q.z = clamp(q.z, -lim, lim); q.far = clamp(q.far, 42, 2100); const pm = lerp(.07, .60, smooth(40, 1700, q.far)); q.pitch = clamp(q.pitch, pm, 1.45); const y = Math.max(0, this.land.y(q.x, q.z)), a = this.aim, d0 = Math.abs(a.x - q.x) + Math.abs(a.z - q.z) + Math.abs(a.y - y) + Math.abs(this.far - q.far) + 200 * (Math.abs(this.yaw - q.yaw) + Math.abs(this.pitch - q.pitch)); if (d0 > .004 * this.far * .05) this.moved = true;
    a.x += (q.x - a.x) * k; a.z += (q.z - a.z) * k; a.y += (y - a.y) * k; this.far *= Math.pow(q.far / this.far, k); this.yaw += (q.yaw - this.yaw) * k; this.pitch += (q.pitch - this.pitch) * k; const c = this.cam, r = this.far * Math.cos(this.pitch); c.position.set(a.x + Math.sin(this.yaw) * r, a.y + this.far * Math.sin(this.pitch), a.z + Math.cos(this.yaw) * r);
    const low = this.land.y(c.position.x, c.position.z) + 6; if (c.position.y < low) c.position.y = low; c.near = clamp(this.far * .05, 2, 30); c.far = 9500; c.lookAt(a); c.updateMatrixWorld(); c.updateProjectionMatrix(); c.matrixWorldInverse.copy(c.matrixWorld).invert(); this.pv.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.pv); U.uEye.value.copy(c.position); this.skyM.uniforms.uInv.value.copy(this.pv).invert();
  }
  fit(P, pad, yaw, pitch = .86, near = 240) { // moves the camera until all these points are in the picture. pad: what is covered at the top, right, bottom and left
    const t = Math.tan(this.cam.fov * Math.PI / 360), A = this.w / this.h, s = Math.sin(yaw), c = Math.cos(yaw), q = Math.cos(pitch), u = Math.sin(pitch), xs = P.map((p) => p.x), zs = P.map((p) => p.z); let x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2, far = near;
    for (let i = 0; i < 60; i++) { let l = 1e9, r = -1e9, o = 1e9, b = -1e9; for (const p of P) { const dx = p.x - x, dz = p.z - z, a = dx * c - dz * s, f = dx * s + dz * c, e = far - f * q, X = (a / (e * t * A) + 1) / 2 * this.w, Y = (1 + f * u / (e * t)) / 2 * this.h; l = Math.min(l, X); r = Math.max(r, X); o = Math.min(o, Y); b = Math.max(b, Y); } const W = this.w - pad[1] - pad[3], H = this.h - pad[0] - pad[2], ok = r - l <= W && b - o <= H, mx = (l + r) / 2 - pad[3] - W / 2, my = (o + b) / 2 - pad[0] - H / 2, k = 2 * far * t / this.h; if (ok && Math.hypot(mx, my) < 6) break; x += (mx * c + my / u * s) * k * .9; z += (my / u * c - mx * s) * k * .9; if (!ok && Math.hypot(mx, my) < 60) far *= 1.07; } Object.assign(this.want, { x, z, far, yaw: this.want.yaw + turn(yaw - this.want.yaw), pitch });
  }
  ray(px, py) { const c = this.cam, a = V(px / this.w * 2 - 1, 1 - py / this.h * 2, .5).unproject(c); return [c.position.clone(), a.sub(c.position).normalize()]; }
  pick(px, py) { // the place on the land (or the water) under the finger
    const [o, d] = this.ray(px, py); if (d.y > -.01) return null; let t = 0, l = 0; const step = Math.max(2, this.far * .012); for (let i = 0; i < 900; i++) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, g = Math.max(0, this.land.y(x, z)); if (y <= g) { let a = l, b = t; for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (o.y + d.y * m <= Math.max(0, this.land.y(o.x + d.x * m, o.z + d.z * m))) b = m; else a = m; } return V(o.x + d.x * b, o.y + d.y * b, o.z + d.z * b); } l = t; t += Math.max(step, (y - g) * .35); if (t > 9000) break; } return null;
  }
  seen(x, y, z, r) { const P = this.fr.planes; for (let i = 0; i < 6; i++) { const p = P[i], n = p.normal; if (n.x * x + n.y * y + n.z * z + p.constant < -r) return false; } return true; }
  screen(x, y, z) { const v = V(x, y, z).project(this.cam); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h, v.z < 1]; }
  async warm(textures) { // programs and big pictures go to the graphics chip before the first picture, one after the other, so that the page never stands still
    const R = this.R, soon = new Promise((r) => setTimeout(r, 15000)); this.place(0); try { const a = R.compileAsync(this.scene, this.cam); R.setRenderTarget(this.sh); const b = R.compileAsync(this.casters, this.sun); R.setRenderTarget(null); await Promise.race([Promise.all([a, b]), soon]); for (const t of textures) { R.initTexture(t); await new Promise((r) => setTimeout(r, 0)); } } catch { /* then it all happens at the first picture */ }
  }
  // ---- one picture
  shadows(force) {
    const s = U.uSun.value, on = U.uSunC.value.x > .012; U.uShT.value.z = on ? 1 : 0; if (!on) return; const r = clamp(this.far * .95, 130, 1150), R = Math.pow(1.25, Math.ceil(Math.log(r) / Math.log(1.25))), fx = this.aim.x - Math.sin(this.yaw) * R * .34, fz = this.aim.z - Math.cos(this.yaw) * R * .34, st = R * .12, cx = Math.round(fx / st) * st, cz = Math.round(fz / st) * st, k = [cx, cz, R, (s.x * 240) | 0, (s.z * 240) | 0, (s.y * 240) | 0, this.shVer || 0].join(); if (k === this.shAt.k && !force) return; this.shAt.k = k;
    const c = this.sun, y = this.land.y(cx, cz); c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 1; c.far = 3200; c.position.set(cx + s.x * 1700, y + s.y * 1700, cz + s.z * 1700); c.up.set(0, 1, 0); c.lookAt(cx, y, cz); c.updateMatrixWorld(); c.updateProjectionMatrix(); c.matrixWorldInverse.copy(c.matrixWorld).invert();
    U.uShM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); U.uShT.value.x = 1.15 / this.shS; U.uShT.value.y = R / this.shS * 2.6; this.shBox = [cx, cz, R * 1.5]; for (const f of this.draws) if (f.shadow) f.shadow(this.shBox);
    if (this.treeS) { const g = this.treeS, a = g.getAttribute('a'), b = g.getAttribute('b'), A = this.treeA, B = this.treeB, big = R > 700 ? .5 : .1; let n = 0; for (let i = 0; i < this.treeN; i++) { const o = i * 4; if (Math.abs(A[o] - cx) > R * 1.5 || Math.abs(A[o + 2] - cz) > R * 1.5 || A[o + 3] < big) continue; a.array.set(A.subarray(o, o + 4), n * 4); b.array.set(B.subarray(o, o + 4), n * 4); n++; } g.instanceCount = n; a.needsUpdate = b.needsUpdate = true; }
    const R_ = this.R; R_.setRenderTarget(this.sh); R_.state.buffers.color.setMask(false); R_.clear(false, true, false); R_.render(this.casters, c); R_.setRenderTarget(null); R_.state.buffers.color.setMask(true);
  }
  render(t, dt) {
    U.uTime.value = t; const d = daylight(this.hour); this.night = d.night; U.uLit.value.fromArray(windows(this.hour, d.night)); this.place(dt); if (this.treeDirty && this.treeG) this.gatherTrees();
    if (this.moved) { // only what the camera sees
      let n = 0; for (const [i, j] of this.chunks) { const x = (i + 16) * CELL - EDGE, z = (j + 16) * CELL - EDGE; if (this.seen(x, 20, z, 200)) { this.chunkA.array[n * 2] = i; this.chunkA.array[n * 2 + 1] = j; n++; } } this.landG.instanceCount = n; this.chunkA.needsUpdate = true;
      if (this.treeG) { const g = this.treeG, a = g.getAttribute('a'), b = g.getAttribute('b'), A = this.treeA, B = this.treeB, e = this.cam.position, far = this.level ? 3200 : 1900; let m = 0; for (let i = 0; i < this.treeN; i++) { const o = i * 4, x = A[o], y = A[o + 1], z = A[o + 2], q = A[o + 3] * 11; if (!this.seen(x, y + q * .6, z, q)) continue; if (Math.abs(x - e.x) + Math.abs(z - e.z) > far) continue; a.array.set(A.subarray(o, o + 4), m * 4); b.array.set(B.subarray(o, o + 4), m * 4); m++; } g.instanceCount = m; a.needsUpdate = b.needsUpdate = true; }
      for (const f of this.draws) if (f.cull) f.cull(this); this.moved = false;
    }
    this.R.info.reset(); this.shadows(); this.R.clear(true, true, false); this.R.render(this.scene, this.cam);
  }
}
export { forest };
