/* Jurtu City: what a road looks like. Roadway, kerbs, pavements, lines, crossings, bridges, lamps and street trees. */
import { T, U, material, plain } from './shade.js?1';
import { TYPES } from './net.js?1';
import { lerp, meet, hash, clamp } from './math.js?1';
const C = 256;   // roads are drawn in squares of this size, so that a new one only changes a little
const up = [0, 127, 0];
export class Roads {
  constructor(view, net) {
    this.view = view; this.net = net; this.cells = new Map(); this.lampN = 0;
    const vs = `in vec3 p;in vec3 n;in vec4 r;in vec2 k;out vec3 vP,vN;out vec4 vR;flat out vec2 vK;void main(){vP=p;vN=n;vR=r;vK=k;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
    const fs = `uniform sampler2DArray uC;uniform sampler2D uMap;uniform float uMapOn;in vec3 vP,vN;in vec4 vR;flat in vec2 vK;
float ln(float x,float c,float w){float f=fwidth(x);return clamp((w*.5-abs(x-c))/max(f,1e-4)+.5,0.,1.)*min(1.,w/max(f,1e-4)*.9);}
void main(){vec3 n=normalize(vN);vec3 c;float ao=1.;int k=int(vK.x+.5),t=int(vK.y+.5);float u=vR.x,a=abs(u),v=vR.y;float g=texture(uNoise,vP.xz/23.).b;
if(k==0||k==5){vec2 q=k==0?vec2(u,v):vP.xz;c=texture(uC,vec3(q/12.,33.)).rgb*mix(.62,.86,g)*(t==2||t==3?1.12:1.);float wear=0.;
if(k==0){float L=t==1?3.3:1.75;float d=t==1?min(abs(a-3.3),abs(a-6.6)):t==2?abs(a-1.9):abs(a-1.75);wear=smoothstep(.55,.0,d)*.16-smoothstep(.28,.0,abs(d-.82))*.10;c*=1.-wear;
float e0=vR.z,e1=vR.w,e=min(e0,e1);vec3 w=vec3(.78,.78,.75)*(.72+.35*texture(uNoise,vP.xz/5.).b),y=vec3(.80,.50,.07)*(.75+.3*g);float in_=smoothstep(4.6,5.,e);
if(t==0){c=mix(c,y,max(ln(u,.16,.11),ln(u,-.16,.11))*in_*.9);c=mix(c,w,ln(a,2.95,.10)*in_*.55);}
if(t==1){c=mix(c,y,ln(a,1.62,.13)*in_*.9);float ds=smoothstep(.0,.06,abs(fract(v/9.)-.5)-.33);c=mix(c,w,max(ln(a,4.95,.13)*ds,ln(a,8.3,.10)*.7)*in_*.85);}
if(t==2){c=mix(c,w,max(ln(u,0.,.14)*smoothstep(.0,.06,abs(fract(v/12.)-.5)-.33),max(ln(u,3.9,.16),0.))*.9);c=mix(c,y,ln(u,-3.9,.16)*.9);}
if(t==3){c=mix(c,w,ln(u,2.5,.14)*.9);c=mix(c,y,ln(u,-2.5,.14)*.9);}
if(t<2&&e<8.){float z=smoothstep(.5,.62,e)*smoothstep(3.5,3.38,e);float s=abs(fract(u/1.24+.5)-.5);z*=smoothstep(.0,fwidth(u/1.24)+.02,.245-s)*step(a,t==1?11.:4.7)*(t==1?step(1.6,a):1.);c=mix(c,w*1.05,z*.92);float side=e0<e1?1.:-1.;float m=t==1?1.6:.2,b=t==1?8.3:2.95;float st=ln(e,4.35,.4)*step(m,-u*side)*step(-u*side,b);c=mix(c,w,st*.9);}}
}else if(k==1){c=texture(uC,vec3(vec2(u,v)/6.,31.)).rgb*mix(.80,.97,g);ao=.9+.1*smoothstep(0.,1.5,abs(vR.z));}
else if(k==2){c=texture(uC,vec3(vec2(v,vP.y)/6.,23.)).rgb*.92;}
else if(k==3){c=texture(uC,vec3(vP.xz/10.,36.)).rgb*1.05;}
else if(k==4){c=texture(uC,vec3(vec2(v,u)/6.,23.)).rgb*.95;}
else{c=texture(uC,vec3(vP.xz/6.,31.)).rgb*mix(.80,.97,g);}
float s=shade(vP,n);vec3 L=lit(c,n,vP,s,ao,vK.y>9.?6.:0.);
if(k==0||k==5){vec3 V=normalize(uEye-vP);float f=pow(1.-max(dot(n,V),0.),5.);L+=sky(reflect(-V,n))*f*.16*open(town(vP),0.);}
if(uMapOn>0.){vec4 i=texture(uMap,vP.xz/2304.+.5);L=mix(L*.5+dot(L,vec3(.33))*.35,i.rgb*.95,i.a*uMapOn*.75);}o=vec4(film(haze(L,vP)),1.);}`;
    this.mat = material(vs, fs, { side: T.DoubleSide }); this.dep = plain(`in vec3 p;void main(){gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`); this.makeLamps();
  }
  // ---- shapes
  seg(s, o) {
    const t = TYPES[s.type], net = this.net, a = s.ca, b = s.len - s.cb, n0 = net.nodes.get(s.a), n1 = net.nodes.get(s.b), ends = [n0.kind === 2 ? 1 : 0, n1.kind === 2 ? 1 : 0], tn = s.type === 'street' ? 0 : s.type === 'avenue' ? 1 : s.type === 'highway' ? 2 : 3, one = !!t.one, kh = one ? .0 : .15; if (b - a < .5) return;
    const straight = Math.abs(s.DX[0] * s.DX[s.n] + s.DZ[0] * s.DZ[s.n]) > .9999, m = Math.max(1, Math.ceil((b - a) / (straight ? 9 : 4.5))), R = []; for (let i = 0; i <= m; i++) { const d = lerp(a, b, i / m), p = net.at(s, d); R.push([p, d]); }
    const strip = (u0, h0, u1, h1, part, nx, ny) => { const base = o.v; for (let i = 0; i <= m; i++) { const [p, d] = R[i], rx = -p.dz, rz = p.dx, e0 = ends[0] ? d - a : 99, e1 = ends[1] ? b - d : 99; o.pt(p.x + rx * u0, p.y + h0, p.z + rz * u0, rx * nx, ny, rz * nx, u0, d + s.ph, e0, e1, part, tn); o.pt(p.x + rx * u1, p.y + h1, p.z + rz * u1, rx * nx, ny, rz * nx, u1, d + s.ph, e0, e1, part, tn); if (i) { const k = base + i * 2; o.quad(k - 2, k - 1, k + 1, k); } } };
    strip(-t.curb, 0, t.curb, 0, 0, 0, 1);
    for (const e of [-1, 1]) { const A = (u0, h0, u1, h1, part, nx, ny) => e > 0 ? strip(u0, h0, u1, h1, part, nx, ny) : strip(-u1, h1, -u0, h0, part, -nx, ny); if (kh) { A(t.curb, 0, t.curb + .02, kh, 2, -1, .3); A(t.curb + .02, kh, t.curb + .22, kh, 2, 0, 1); A(t.curb + .22, kh, t.hw, kh, 1, 0, 1); } else A(t.curb, 0, t.hw, -.02, 2, 0, 1); A(t.hw, kh, t.hw + .02, s.bridge ? -1.1 : -1.4, 4, 1, 0); if (s.bridge) { const w = t.hw; A(w - .35, kh, w - .34, kh + .95, 4, -1, 0); A(w - .34, kh + .95, w, kh + .95, 4, 0, 1); A(w, kh + .95, w + .02, kh, 4, 1, 0); } }
    if (t.med) { strip(-t.med, .0, -t.med + .02, .17, 2, -1, .2); strip(-t.med + .02, .17, t.med - .02, .17, 3, 0, 1); strip(t.med - .02, .17, t.med, .0, 2, 1, .2); }
    if (s.bridge) { strip(t.hw, -1.1, -t.hw, -1.1, 4, 0, -1); const k = Math.max(1, Math.round((b - a) / 34)); for (let i = 0; i < k; i++) { const d = lerp(a, b, (i + .5) / k), p = net.at(s, d), g = Math.min(this.view.land.y0(p.x, p.z), 3); if (p.y - g < 3 || s.high && Math.abs(p.z + 880) < 24) continue; this.pier(o, p, t.hw, p.y - 1.1, g - 4, tn); } }
  }
  pier(o, p, hw, y1, y0, tn) { const rx = -p.dz, rz = p.dx, w = hw * .8, c = [[-w, -.9], [w, -.9], [w, .9], [-w, .9]]; for (let i = 0; i < 4; i++) { const [u0, v0] = c[i], [u1, v1] = c[(i + 1) % 4], nu = (v1 - v0), nv = -(u1 - u0), l = Math.hypot(nu, nv), b = o.v, q = (u, v, y, uu) => o.pt(p.x + rx * u + p.dx * v, y, p.z + rz * u + p.dz * v, (rx * nu + p.dx * nv) / l, 0, (rz * nu + p.dz * nv) / l, y, uu, 99, 99, 4, tn); q(u0, v0, y0, 0); q(u1, v1, y0, 4); q(u1, v1, y1, 4); q(u0, v0, y1, 0); o.quad(b, b + 1, b + 2, b + 3); } }
  node(n, o) { // crossing: the roadway in the middle and a round corner of pavement between two roads
    const L = n.legs, net = this.net; if (!L || n.kind === 0) return; const tn = 0;
    if (n.kind === 3) { // a dead end: a half round of pavement
      const l = L[0], t = l.t, one = t.one; if (one && Math.abs(n.x) > 1100) return; const p = net.at(l.s, l.st ? 0 : l.s.len), dx = -l.dx, dz = -l.dz, rx = -dz, rz = dx, m = 14, ring = (r, h, part, dn) => { const b = o.v; for (let i = 0; i <= m; i++) { const a = Math.PI * i / m, u = Math.cos(a) * r, v = Math.sin(a) * r; o.pt(p.x + rx * u + dx * v, p.y + h, p.z + rz * u + dz * v, 0, 1, 0, u, v, 99, 99, part, tn); } return b; };
      const c = o.v; o.pt(p.x, p.y, p.z, 0, 1, 0, 0, 0, 99, 99, 5, tn); const r0 = ring(t.curb, 0, 5), r1 = ring(t.curb, .15, 6), r2 = ring(t.hw, .15, 6), r3 = ring(t.hw, -1.2, 4); for (let i = 0; i < m; i++) { o.tri(c, r0 + i, r0 + i + 1); o.quad(r0 + i, r1 + i, r1 + i + 1, r0 + i + 1); o.quad(r1 + i, r2 + i, r2 + i + 1, r1 + i + 1); o.quad(r2 + i, r3 + i, r3 + i + 1, r2 + i + 1); } return;
    }
    const E = L.map((l) => { const d = l.st ? l.c : l.s.len - l.c, p = net.at(l.s, d), k = l.st ? 1 : -1, dx = p.dx * k, dz = p.dz * k; return { l, p, dx, dz, rx: -dz, rz: dx }; }), k = E.length, rim = []; let y = 0; for (const e of E) y += e.p.y / k;
    for (let i = 0; i < k; i++) {
      const e = E[i], f = E[(i + 1) % k], side = (w0, w1) => { const ax = e.p.x + e.rx * w0, az = e.p.z + e.rz * w0, bx = f.p.x - f.rx * w1, bz = f.p.z - f.rz * w1; let m = meet(ax, az, -e.dx, -e.dz, bx, bz, -f.dx, -f.dz), mx = (ax + bx) / 2, mz = (az + bz) / 2; if (m && Math.hypot(m[0] - n.x, m[1] - n.z) < 46 && m[2] > -1) { mx = m[0]; mz = m[1]; } const P = [], q = 7; for (let j = 0; j <= q; j++) { const t = j / q, s = 1 - t; P.push([s * s * ax + 2 * s * t * mx + t * t * bx, s * s * az + 2 * s * t * mz + t * t * bz, lerp(e.p.y, f.p.y, t)]); } return P; };
      const te = e.l.t, tf = f.l.t, a = side(te.curb, tf.curb), b = side(te.hw, tf.hw), walk = !te.one || !tf.one, h = walk ? .15 : 0; rim.push([e.p.x - e.rx * te.curb, e.p.z - e.rz * te.curb, e.p.y]); rim.push(...a); const v0 = o.v;
      for (let j = 0; j < a.length; j++) { const [ax, az, ay] = a[j], [bx, bz, by] = b[j], nx = ax - bx, nz = az - bz, l = Math.hypot(nx, nz) || 1; o.pt(ax, ay, az, nx / l, .3, nz / l, 0, 0, 99, 99, 2, tn); o.pt(ax, ay + h, az, nx / l, .3, nz / l, 0, .15, 99, 99, 2, tn); o.pt(ax, ay + h, az, 0, 1, 0, 0, 0, 99, 99, 6, tn); o.pt(bx, by + h, bz, 0, 1, 0, 0, 0, 99, 99, 6, tn); o.pt(bx, by - 1.3, bz, -nx / l, 0, -nz / l, 0, 0, 99, 99, 4, tn); if (j) { const c = v0 + j * 5; o.quad(c - 5, c - 4, c + 1, c); o.quad(c - 3, c - 2, c + 3, c + 2); o.quad(c - 2, c - 1, c + 4, c + 3); } }
    }
    const c = o.v; o.pt(n.x, y, n.z, 0, 1, 0, 0, 0, 99, 99, 5, tn); for (const [x, z, h] of rim) o.pt(x, h, z, 0, 1, 0, 0, 0, 99, 99, 5, tn); for (let i = 0; i < rim.length; i++) o.tri(c, c + 1 + i, c + 1 + (i + 1) % rim.length);
  }
  // ---- put the roads of a square together
  key(x, z) { return Math.floor(x / C) + ',' + Math.floor(z / C); }
  update(box) { // box: where something changed, or nothing for everything
    const want = new Map(); for (const s of this.net.segs.values()) { const m = this.net.at(s, s.len / 2), k = this.key(m.x, m.z); (want.get(k) || want.set(k, [[], []]).get(k))[0].push(s); } for (const n of this.net.nodes.values()) { const k = this.key(n.x, n.z); (want.get(k) || want.set(k, [[], []]).get(k))[1].push(n); }
    for (const [k, m] of this.cells) if (!want.has(k)) { this.view.scene.remove(m); this.view.casters.remove(m.userData.shadow); m.geometry.dispose(); this.cells.delete(k); }
    for (const [k, [S, M]] of want) {
      if (box && this.cells.has(k)) { const [i, j] = k.split(',').map(Number); if (i * C > box[2] + 200 || (i + 1) * C < box[0] - 200 || j * C > box[3] + 200 || (j + 1) * C < box[1] - 200) continue; }
      const P = [], N = [], R = [], K = [], I = [], o = { v: 0, pt(x, y, z, a, b, c, u, v, d0, d1, k0, t0) { const l = Math.hypot(a, b, c) || 1; P.push(x, y, z); N.push(a / l * 127, b / l * 127, c / l * 127); R.push(u, v, d0, d1); K.push(k0, t0); this.v++; }, quad(a, b, c, d) { I.push(a, b, c, a, c, d); }, tri(a, b, c) { I.push(a, b, c); } };
      for (const s of S) this.seg(s, o); for (const n of M) this.node(n, o); let m = this.cells.get(k); const g = new T.BufferGeometry(); g.setAttribute('p', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('n', new T.BufferAttribute(new Int8Array(N), 3, true)); g.setAttribute('r', new T.BufferAttribute(new Float32Array(R), 4)); g.setAttribute('k', new T.BufferAttribute(new Uint8Array(K), 2)); g.setIndex(o.v > 65535 ? new T.BufferAttribute(new Uint32Array(I), 1) : new T.BufferAttribute(new Uint16Array(I), 1));
      if (m) { m.geometry.dispose(); m.geometry = g; m.userData.shadow.geometry = g; } else { m = this.view.add(g, this.mat, 1, this.dep); this.cells.set(k, m); } const [i, j] = k.split(',').map(Number); m.userData.c = [(i + .5) * C, (j + .5) * C];
    }
    this.furnish(); this.view.shVer = (this.view.shVer || 0) + 1; this.view.moved = true;
  }
  cull(view) { for (const m of this.cells.values()) m.visible = view.seen(m.userData.c[0], 8, m.userData.c[1], 300); }
  // ---- lamps and trees along the streets
  makeLamps() {
    const P = [], N = [], I = [], tube = (a, b, r) => { const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d), u = Math.abs(d[1]) / l > .9 ? [1, 0, 0] : [0, 1, 0], c = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], nn = (p) => { const m = Math.hypot(...p); return p.map((v) => v / m); }, x = nn(c(d, u)), y = nn(c(x, d)); const s = P.length / 4; for (let i = 0; i < 4; i++) { const e = i * Math.PI / 2, w = x.map((v, j) => v * Math.cos(e) + y[j] * Math.sin(e)); P.push(a[0] + w[0] * r, a[1] + w[1] * r, a[2] + w[2] * r, 0, b[0] + w[0] * r, b[1] + w[1] * r, b[2] + w[2] * r, 0); N.push(...w, ...w); } for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; I.push(s + i * 2, s + j * 2, s + j * 2 + 1, s + i * 2, s + j * 2 + 1, s + i * 2 + 1); } };
    tube([0, 0, 0], [0, 1, 0], .13); tube([0, 1, 0], [0, 7.4, 0], .075); tube([0, 7.4, 0], [0, 8.3, .7], .06); tube([0, 8.3, .7], [0, 8.5, 2.2], .05); const s = P.length / 4; for (const [x, y, z] of [[-.17, 8.42, 1.9], [.17, 8.42, 1.9], [.17, 8.42, 2.7], [-.17, 8.42, 2.7]]) { P.push(x, y, z, 1); N.push(0, -1, 0); } I.push(s, s + 1, s + 2, s, s + 2, s + 3); for (const [x, y, z] of [[-.17, 8.55, 1.9], [.17, 8.55, 1.9], [.17, 8.5, 2.7], [-.17, 8.5, 2.7]]) { P.push(x, y, z, 0); N.push(0, 1, 0); } I.push(s + 4, s + 6, s + 5, s + 4, s + 7, s + 6);
    const g = this.lampG = new T.InstancedBufferGeometry(); g.setAttribute('p', new T.BufferAttribute(new Float32Array(P), 4)); g.setAttribute('n', new T.BufferAttribute(new Float32Array(N), 3)); g.setIndex(I); this.lampMax = 3000; this.lampA = new T.InstancedBufferAttribute(new Float32Array(this.lampMax * 4), 4); g.setAttribute('a', this.lampA); g.instanceCount = 0; this.lampAll = [];
    this.view.add(g, material(`in vec4 p;in vec3 n;in vec4 a;out vec3 vP,vN;flat out float vL;void main(){float c=cos(a.w),s=sin(a.w);vP=vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s)+a.xyz;vN=vec3(n.x*c+n.z*s,n.y,n.z*c-n.x*s);vL=p.w;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`, `in vec3 vP,vN;flat in float vL;void main(){vec3 L=lit(vec3(.10,.115,.11),normalize(vN),vP,1.,1.,4.);if(vL>.5)L=mix(vec3(.5),vec3(9.,6.3,3.6),uNight);o=vec4(film(haze(L,vP)),1.);}`, { side: T.DoubleSide }), 2);
    const q = this.glowG = new T.InstancedBufferGeometry(); q.setAttribute('p', new T.BufferAttribute(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2)); q.setIndex([0, 1, 2, 2, 1, 3]); q.setAttribute('a', this.lampA); q.instanceCount = 0;
    this.glow = this.view.add(q, material(`in vec2 p;in vec4 a;out vec2 vU;out vec3 vP;void main(){vP=a.xyz+vec3(sin(a.w)*2.3,8.35,cos(a.w)*2.3);vec4 c=viewMatrix*vec4(vP,1.);float r=max(.9,length(c.xyz)*.0042);c.xy+=p*r;c.z+=.6;vU=p;gl_Position=projectionMatrix*c;}`, `in vec2 vU;in vec3 vP;void main(){float d=length(vU);float l=distance(vP,uEye);float a=exp(-d*d*5.)*smoothstep(1.,.7,d)*uNight*(.55+.45*smoothstep(1500.,200.,l))*exp(-l*uFog*1.2);o=vec4(vec3(1.,.70,.40)*a,1.);}`, { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor }), 9);
  }
  furnish() {
    const L = [], net = this.net, seen = new Set();
    for (const s of net.segs.values()) {
      const t = TYPES[s.type], a = s.ca + 3, b = s.len - s.cb - 3, trees = []; seen.add('r' + s.id); if (t.one) { if (s.type === 'highway' && !s.bridge) { const k = Math.round(s.len / 46); for (let i = 0; i < k; i++) { const p = net.at(s, (i + .5) / k * s.len), e = Math.abs(p.z + 868) < 3 ? 1 : 1; L.push(p.x + -p.dz * 6.3 * e, p.y, p.z + p.dx * 6.3 * e, Math.atan2(p.dz * e, -p.dx * e)); } } continue; } if (b - a < 8) { this.view.setTrees('r' + s.id, trees); continue; }
      const k = Math.max(1, Math.round((b - a) / (s.type === 'avenue' ? 26 : 24))); for (let i = 0; i < k; i++) for (const e of [1, -1]) { if (s.type === 'street' && (i + (e > 0 ? 0 : 1) + s.id) % 2) continue; const p = net.at(s, lerp(a, b, (i + .5) / k)), w = (t.curb + .55) * e; L.push(p.x - p.dz * w, p.y + .15, p.z + p.dx * w, Math.atan2(p.dz * e, -p.dx * e)); }
      if (!s.bridge) { const m = Math.floor((b - a) / 9.5); for (let i = 0; i < m; i++) for (const e of [1, -1]) { const h = hash(s.born || s.id, i * 2 + (e > 0), 7); if (h > .72) continue; const p = net.at(s, lerp(a, b, (i + .5) / m) + (h - .36) * 4), w = (t.curb + 1.5) * e, g = hash(s.id, i, 9); trees.push([p.x - p.dz * w, p.y + .1, p.z + p.dx * w, .42 + .18 * g, h < .46 ? 1 : 0, hash(i, s.id, e + 3)]); } if (t.med) { const q = Math.floor((b - a) / 11); for (let i = 0; i < q; i++) { const p = net.at(s, lerp(a, b, (i + .5) / q)); trees.push([p.x, p.y + .1, p.z, .40 + .16 * hash(i, s.id, 4), i % 3 ? 1 : 0, hash(i, s.id, 5)]); } } }
      this.view.setTrees('r' + s.id, trees);
    }
    for (const k of [...this.view.treeAt.keys()]) if (k[0] === 'r' && !seen.has(k)) this.view.setTrees(k, null);
    const n = Math.min(this.lampMax, L.length / 4); this.lampA.array.set(L.slice(0, n * 4)); this.lampA.needsUpdate = true; this.lampG.instanceCount = this.glowG.instanceCount = n; this.lampN = n; this.lampAll = L;
  }
}
