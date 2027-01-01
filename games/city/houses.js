/* Jurtu City: draws the houses. Every kind of house is one model from Blender that is drawn many times. Far away the small things are left out. */
import { T, U, material, plain } from './shade.js?1';
const LIT = { tenement: 0, brownstone: 0, prewar: 0, project: 0, whitebrick: 0, condo: 0, grid: 0, parts: 0, shops: 2, shops2: 2, lobby: 2, lobbyglass: 2, signs: 2 };   // 0 homes, 1 offices, 2 shops
export class Houses {
  constructor(view, art) {
    this.view = view; this.art = art; this.list = new Map(); this.by = {}; this.n = 0; const L = []; for (let i = 0; i < 40; i++) { const l = art.layers[i]; L.push(l ? new T.Vector4(l[1], l[2], l[1] * l[2] === 1 && l[0] !== 'parts' ? -1 : LIT[l[0]] ?? 1, l[0] === 'signs' ? 1 : 0) : new T.Vector4(1, 1, -1, 0)); }
    const place = (spin) => `\n${spin ? '#define SPIN' : ''}\nin vec4 P;in vec2 V;in vec4 N,C;in vec4 iA,iB,iC;vec3 turn(vec3 q){\n#ifdef SPIN\nfloat r=uTime*(1.1+iB.x*.5)+iB.x*40.,c=cos(r),s=sin(r);q.xy=vec2(q.x*c-q.y*s,q.x*s+q.y*c);\n#endif\nreturn q;}vec3 put(vec3 q){float c=cos(iA.w),s=sin(iA.w);return vec3(q.x*c+q.z*s,q.y,q.z*c-q.x*s);}`;
    const mk = (spin) => material(place(spin) + `out vec3 vP,vN,vT,vI;out vec2 vV;flat out vec4 vB;flat out int vL;out float vY;void main(){vec3 q=turn(P.xyz*.01);vY=q.y;if(P.y<1.&&abs(N.y)<.5)q.y-=3.5;vP=put(q)+iA.xyz;vN=put(turn(N.xyz));vV=V/2048.;vT=C.rgb*C.rgb*6.25;vI=iC.rgb;vB=vec4(iB.x,iB.y,iB.z,iB.w);vL=int(P.w+.5);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`,
      `uniform sampler2DArray uC,uN;uniform vec4 uL[40];uniform float uMapOn;in vec3 vP,vN,vT,vI;in vec2 vV;flat in vec4 vB;flat in int vL;in float vY;
void main(){float top=vB.y;if(vY>top)discard;vec4 L=uL[vL];vec3 t=texture(uC,vec3(vV,float(vL))).rgb,m=texture(uN,vec3(vV,float(vL))).rgb;float g=smoothstep(.42,.95,m.b),far=distance(vP,uEye);
vec3 a=t*mix(vT*vI,vT*.35+.65,g);vec3 N=normalize(vN),V=normalize(uEye-vP);vec3 X=abs(N.y)<.9?normalize(cross(vec3(0.,1.,0.),N)):vec3(1.,0.,0.),Y=cross(N,X);vec2 b=(m.rg-.502)*2.;N=normalize(N+X*b.x+Y*b.y);
if(top<vY+3.4&&top<9000.){a=mix(vec3(.42,.40,.37),vec3(.50,.20,.07),step(.86,fract(vY*.5)))*(.6+.5*fract(vP.x*.5));g=0.;}
vec4 w=town(vP);float op=open(w,vY),s=shade(vP,normalize(vN)),ao=mix(.62,1.,smoothstep(-.5,5.,vY));vec3 c=lit(a*(1.-g*.25),N,vP,s,ao,vY);
float nv=max(dot(N,V),0.),F=mix(0.,.13,g);F+=(1.-F)*pow(1.-nv,5.)*mix(.05,.9,g);vec3 r=reflect(-V,N);vec3 k=sky(r);float hz=(w.r*300.-vY)/95.;float bl=hash1(floor(vec2(atan(r.x,r.z)*9.,1.))+floor(vB.x*9.))*.5+.6;k=mix(k,(uGnd*.8+uSunC*.05)*(.6+.5*bl),smoothstep(.04,-.04,r.y-max(hz*bl,-.02)));c+=k*F*(r.y<0.?.5:1.);
c+=uSunC*pow(max(dot(r,uSun),0.),520.)*3.2*g*s;
if(L.z>-.5&&uNight>.01||L.w>.5){vec2 e=vV*L.xy;vec2 i=floor(e);float f=max(fwidth(e.x),fwidth(e.y));float sh=L.z<.5?uLit.x:L.z<1.5?uLit.y:uLit.z;sh*=vB.z;float h=hash1(i+vB.x*57.+float(vL)*3.);if(L.z>.5&&L.z<1.5)h=mix(h,hash1(vec2(i.y*1.31+vB.x*91.,7.)),.6);float on=mix(step(h,sh),sh,smoothstep(.45,1.4,f));float h2=hash1(i*1.7+vB.x*31.),h3=fract(h2*57.3);vec3 wc=L.z<.5?mix(vec3(1.,.56,.24),vec3(1.,.78,.52),h2):L.z<1.5?mix(vec3(1.,.77,.50),vec3(.94,.95,1.),h2):vec3(1.,.78,.50);float lu=dot(t,vec3(.33));if(L.w>.5)c=mix(c,t*mix(1.25,1.9,uNight)*(.9+.1*vB.z),.9);else c+=wc*on*g*(.16+1.5*lu)*(.24+.95*h3*h3)*mix(.72,1.25,fract(e.y))*.66;}
if(uMapOn>0.)c=mix(vec3(dot(c,vec3(.3,.55,.15)))*1.1+.02,vI*dot(c+.06,vec3(.5)),.75);c+=(vB.w<0.?-vB.w*vec3(.95,.12,.06):vB.w*vec3(.20,.42,.75))*(.35+.65*dot(c,vec3(.33))+.10);o=vec4(film(haze(c,vP)),1.);}`, {}, { uL: { value: L } }); this.mat = mk(0); this.matS = mk(1);
    const dp = (spin) => plain(place(spin) + `void main(){vec3 q=turn(P.xyz*.01);q.y=min(q.y,iB.y);gl_Position=projectionMatrix*viewMatrix*vec4(put(q)+iA.xyz,1.);}`, null, { side: T.DoubleSide }); this.dep = dp(0); this.depS = dp(1);
    for (const m of Object.values(art.models)) this.by[m.id] = { m, H: [], on: [] }; view.draws.push(this);
  }
  geo(m, from, n, max) { const g = new T.InstancedBufferGeometry(); g.setAttribute('P', m.P); g.setAttribute('V', m.V); g.setAttribute('N', m.N); g.setAttribute('C', m.C); g.setIndex(m.I); g.setDrawRange(from, n); for (const k of ['iA', 'iB', 'iC']) { const a = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = 0; return g; }
  room(b, n) { // space for n of them
    if (b.max >= n) return; const max = Math.max(8, n * 2), v = this.view, m = b.m; if (b.mesh) { v.scene.remove(b.mesh, b.meshD); v.casters.remove(b.meshS); for (const q of [b.mesh, b.meshD, b.meshS]) if (q) q.geometry.dispose(); } b.max = max;
    const core = this.geo(m, 0, m.i, max), sh = this.geo(m, 0, m.i, max); b.mesh = v.add(core, m.id === 'rotor' ? this.matS : this.mat, 0); b.meshS = new T.Mesh(sh, m.id === 'rotor' ? this.depS : this.dep); b.meshS.frustumCulled = false; b.meshS.matrixAutoUpdate = false; v.casters.add(b.meshS); b.meshD = m.j ? v.add(this.geo(m, m.i, m.j, max), this.mat, 0) : null;
  }
  // h: {id, model, x, y, z, a, seed, grow 0..1, lit, tint}
  put(h) { const b = this.by[h.model]; h.r = Math.hypot(b.m.w * 4, b.m.d * 4, b.m.h / 2) + 3; h.hh = b.m.h; b.H.push(h); this.list.set(h.id, h); this.room(b, b.H.length); this.dirty(); return h; }
  take(id) { const h = this.list.get(id); if (!h) return; const b = this.by[h.model], i = b.H.indexOf(h); b.H[i] = b.H[b.H.length - 1]; b.H.pop(); this.list.delete(id); this.dirty(); }
  dirty() { this.view.moved = true; this.view.shVer = (this.view.shVer || 0) + 1; }
  write(g, n, h) { const A = g.getAttribute('iA').array, B = g.getAttribute('iB').array, C = g.getAttribute('iC').array, o = n * 4; A[o] = h.x; A[o + 1] = h.y; A[o + 2] = h.z; A[o + 3] = h.a; B[o] = h.seed; B[o + 1] = h.grow >= 1 ? 9999 : h.hh * h.grow + .1; B[o + 2] = h.lit ?? 1; B[o + 3] = h.sel || 0; const t = this.info && h.info || h.tint || [1, 1, 1]; C[o] = t[0]; C[o + 1] = t[1]; C[o + 2] = t[2]; }
  flush(g, n) { g.instanceCount = n; for (const k of ['iA', 'iB', 'iC']) { const a = g.getAttribute(k); a.clearUpdateRanges && a.clearUpdateRanges(); a.addUpdateRange && a.addUpdateRange(0, n * 4); a.needsUpdate = true; } }
  cull(view) {
    const e = view.cam.position, lod = view.level === 2 ? 620 : view.level ? 420 : 240; let n = 0;
    for (const b of Object.values(this.by)) { if (!b.mesh) continue; let k = 0, d = 0; const g = b.mesh.geometry, gd = b.meshD && b.meshD.geometry; for (const h of b.H) { if (!view.seen(h.x, h.y + h.hh / 2, h.z, h.r)) continue; this.write(g, k++, h); if (gd && Math.hypot(h.x - e.x, h.y - e.y, h.z - e.z) < lod + h.r) this.write(gd, d++, h); } this.flush(g, k); b.mesh.visible = k > 0; if (gd) { this.flush(gd, d); b.meshD.visible = d > 0; } n += k; } this.n = n;
  }
  shadow([x, z, r]) { for (const b of Object.values(this.by)) { if (!b.mesh) continue; let k = 0; const g = b.meshS.geometry; for (const h of b.H) if (Math.abs(h.x - x) < r + h.r && Math.abs(h.z - z) < r + h.r) this.write(g, k++, h); this.flush(g, k); b.meshS.visible = k > 0; } }
  hit(o, d, skip) { // the house under a ray: [house, how far]
    let best = null, bt = 1e9; for (const h of this.list.values()) { if (skip && skip(h)) continue; const m = this.by[h.model].m, c = Math.cos(h.a), s = Math.sin(h.a), px = o.x - h.x, py = o.y - h.y, pz = o.z - h.z, O = [px * c - pz * s, py, px * s + pz * c], D = [d.x * c - d.z * s, d.y, d.x * s + d.z * c], lo = [-m.w * 4, 0, -m.d * 4], hi = [m.w * 4, Math.max(3, m.h * h.grow), m.d * 4]; let t0 = 0, t1 = bt; for (let i = 0; i < 3 && t0 <= t1; i++) { const q = 1 / (D[i] || 1e-9); let a = (lo[i] - O[i]) * q, b = (hi[i] - O[i]) * q; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); } if (t0 <= t1 && t0 < bt) { bt = t0; best = h; } } return best ? [best, bt] : null;
  }
}
