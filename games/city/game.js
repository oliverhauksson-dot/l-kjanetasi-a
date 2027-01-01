/* Jurtu City: puts the town, the picture and the traffic together. */
import { U } from './shade.js?1';
import { Land } from './land.js?1';
import { Net, start, TYPES } from './net.js?1';
import { View, forest } from './view.js?1';
import { load } from './art.js?1';
import { Roads } from './roads.js?1';
import { Houses } from './houses.js?1';
import { Town, PLACE, MILES, ZONES } from './town.js?1';
import { Traffic } from './traffic.js?1';
import { Life } from './life.js?1';
import { Overlay } from './overlay.js?1';
import { clamp, hash, lerp } from './math.js?1';
const TREE = [0, 1, 3, 2, 4], N = 256, S = 2304 / N;
// The sun is up from 5 to 20:30, so that the nights are short
export const light = (h) => h < 5 ? 6 - (5 - h) / 8.5 * 12 + (5 - h > 5 ? 24 : 0) : h < 20.5 ? 6 + (h - 5) / 15.5 * 12 : 18 + (h - 20.5) / 8.5 * 12;
export class Game {
  constructor(canvas, o = {}) { this.land = new Land(); this.view = new View(canvas, this.land, o); this.speed = 1; this.info = null; this.on = {}; this.t = 0; this.last = 0; this.tell = []; this.slow = 0; }
  async load(f) { this.art = await load(this.view, f); this.view.makeTrees(this.art); this.houses = new Houses(this.view, this.art); }
  begin(save, o = {}) { // a new town, or one that was saved
    const v = this.view; if (this.life) { location.reload(); return; } const net = this.net = new Net(this.land), town = this.town = new Town(this.land, net, this.art.models, o); if (save) town.load(save); else start(net); this.woods = forest(); this.roads = new Roads(v, net); this.traffic = new Traffic(net, town, v.level === 2 ? 320 : v.level ? 230 : 110); town.moves = []; this.life = new Life(v, this.art, net, town, this.traffic); this.over = new Overlay(v, net, town);
    if (save) { for (const b of town.B.values()) this.show(b); if (save.parked) this.parkAll(save.parked); for (let i = 0; i < 700; i++) this.traffic.step(.05); } v.landChanged(); this.clear([-1200, -1200, 1200, 1200]); this.roads.update(); this.life.gatherSignals(); this.life.gatherParked(); this.life.gatherSmoke(); this.maps(); v.hour = light(town.hour); const g = net.nodes.get(net.gate); if (save && save.cam) Object.assign(v.want, save.cam); else Object.assign(v.want, { x: g.x, z: g.z + 60, far: 420, yaw: 0, pitch: .7 }); v.place(0); v.moved = true;
  }
  save() { const P = []; for (const [k, L] of this.traffic.P) L.forEach((c, i) => { if (c && c.k !== undefined) P.push([k, i, c.k, +c.col.toFixed(2)]); }); const w = this.view.want; return { ...this.town.save(), parked: P, cam: { x: Math.round(w.x), z: Math.round(w.z), far: Math.round(w.far), yaw: +w.yaw.toFixed(2), pitch: +w.pitch.toFixed(2) } }; }
  parkAll(P) { for (const [k, i, kind, col] of P) { const s = this.net.segs.get(k >> 1); if (s) { const L = this.traffic.slots(s, k & 1); if (i < L.length) L[i] = { k: kind, col, t: 0 }; } } this.traffic.parkVer++; }
  // ---- houses in the picture
  show(b) { const h = b.seed, t = .88 + .22 * h, m = this.art.models[b.model], w = b.zn ? 1 : 0; b.view = this.houses.put({ id: b.id, model: b.model, x: b.x, y: b.y, z: b.z, a: b.a, seed: h, grow: b.grow, lit: .75 + .5 * h, tint: w ? [t * (1 + .07 * (hash(b.id, 1) - .5)), t, t * (1 + .09 * (hash(b.id, 2) - .5))] : [1, 1, 1] }); if (m.rotor) { const [x, y, z] = [m.rotor[0], m.rotor[2], -m.rotor[1]], [wx, wz] = this.town.world(b, x, z); b.rotor = this.houses.put({ id: 'r' + b.id, model: 'rotor', x: wx, y: b.y + y, z: wz, a: b.a, seed: h, grow: 1 }); } if (b.grow >= 1) this.plant(b); this.fell(b); }
  hide(b) { this.houses.take(b.id); if (b.rotor) this.houses.take('r' + b.id); this.view.setTrees('b' + b.id, null); }
  plant(b) { const L = (this.art.models[b.model].trees || []).map(([x, z, s, k], i) => { const [wx, wz] = this.town.world(b, x, z); return [wx, b.y + .1, wz, s * .62, TREE[k], hash(b.id, i, 8)]; }); this.view.setTrees('b' + b.id, L.length ? L : null); }
  fell(b) { const r = Math.hypot(b.w, b.d) * 4 + 3; let n = 0; for (const t of this.woods || []) if (!t[6] && Math.abs(t[0] - b.x) < r && Math.abs(t[2] - b.z) < r) { const [u, v] = this.town.local(b, t[0], t[2]); if (Math.abs(u) < b.w * 4 + 2.5 && Math.abs(v) < b.d * 4 + 2.5) { t[6] = 1; n++; } } if (n) this.view.treeDirty = true; }
  clear(box) { const L = this.net.inBox(...box); for (const t of this.woods) { if (t[6] || t[0] < box[0] || t[0] > box[2] || t[2] < box[1] || t[2] > box[3]) continue; for (const s of L) { if (s.high) continue; const b = s.box; if (t[0] < b[0] || t[0] > b[2] || t[2] < b[1] || t[2] > b[3]) continue; const q = this.net.nearest(t[0], t[2], TYPES[s.type].hw + 3.2, (e) => e === s); if (q) { t[6] = 1; break; } } } this.view.setTrees('w', this.woods); }
  // ---- soft maps for the light: how high the houses are, lamps, dirt
  maps() {
    const A = this.mA || (this.mA = new Float32Array(N * N)), L = this.mL || (this.mL = new Float32Array(N * N)), D = this.view.townD, T = this.town; A.fill(0); L.fill(0); const splat = (G, x, z, r, v) => { const i0 = Math.max(0, Math.floor((x - r) / S + N / 2)), i1 = Math.min(N - 1, Math.ceil((x + r) / S + N / 2)), j0 = Math.max(0, Math.floor((z - r) / S + N / 2)), j1 = Math.min(N - 1, Math.ceil((z + r) / S + N / 2)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot((i + .5 - N / 2) * S - x, (j + .5 - N / 2) * S - z) / r; if (d < 1) G[j * N + i] += v * (1 - d * d) * (1 - d * d); } };
    for (const b of T.B.values()) splat(A, b.x, b.z, 46, Math.min(b.h, 200) * b.grow * b.w * b.d * 64 / 2215); const P = this.roads.lampAll; for (let i = 0; i < P.length; i += 4) splat(L, P[i], P[i + 2], 30, .55); for (const b of T.B.values()) if (b.grow >= 1 && (b.kind === 'shop' || b.kind === 'park')) splat(L, b.fx, b.fz, 34, .5); for (let i = 0; i < N * N; i++) { D[i * 4] = Math.min(255, A[i] / 220 * 255); D[i * 4 + 1] = Math.min(255, L[i] * 255); } this.view.townChanged(); this.mapIn = 0; this.mapOld = false;
  }
  // ---- what the town tells
  events() {
    const E = this.town.ev; if (!E.length) return; for (const e of E) { const b = e.b; if (e.t === 'new') { this.show(b); this.mapOld = true; this.life.puff(b.x, b.y, b.z, 6); } else if (e.t === 'gone') { this.hide(b); this.mapOld = true; this.life.gatherSmoke(); this.life.puff(b.x, b.y, b.z, Math.hypot(b.w, b.d) * 2.6, 10); } else if (e.t === 'done') { this.plant(b); b.view.grow = 1; this.houses.dirty(); this.life.gatherSmoke(); this.traffic.parkVer++; this.mapOld = true; } else if (e.t === 'road') { this.clear(e.box); this.roads.update(e.box); this.view.landChanged(); this.life.gatherSignals(); this.life.gatherParked(); this.mapOld = true; for (const q of this.town.around((e.box[0] + e.box[2]) / 2, (e.box[1] + e.box[3]) / 2, 400)) void q; } else if (e.t === 'move') this.town.moves.push(b); if (this.on[e.t]) this.on[e.t](e); if (this.on.any) this.on.any(e); } E.length = 0;
  }
  // ---- coloured maps: power, water, dirt, happy, traffic
  setInfo(k) { this.info = k; this.over.flow(k === 'water'); U.uMapOn.value = k ? 1 : 0; this.houses.info = k; this.infoIn = 0; this.houses.dirty(); if (!k) this.view.shVer++; }
  drawInfo() {
    const k = this.info, D = this.view.infoD, T = this.town, good = [.16, .80, .38], bad = [1, .16, .10], none = [.42, .43, .45], hot = [1, .62, .08], blue = [.10, .55, 1], mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], clamp(t, 0, 1))); D.fill(0); const dot = (x, z, c, a, r = 1) => { const i = Math.floor(x / S + N / 2), j = Math.floor(z / S + N / 2); for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) { const q = ((j + v) * N + i + u) * 4; if (i + u < 0 || i + u >= N || j + v < 0 || j + v >= N || D[q + 3] > a * 255) continue; D[q] = c[0] * 255; D[q + 1] = c[1] * 255; D[q + 2] = c[2] * 255; D[q + 3] = a * 255; } };
    if (k === 'dirt' || k === 'parks' || k === 'happy') for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + .5 - N / 2) * S, z = (j + .5 - N / 2) * S, d = T.read(k === 'parks' ? T.field.joy : T.field.dirt, x, z), a = k === 'parks' ? d / 30 : d * 1.1, q = (j * N + i) * 4; if (k === 'happy' || a < .02) continue; const c = k === 'parks' ? [.20, .85, .30] : [.55, .20, .62]; D[q] = c[0] * 255; D[q + 1] = c[1] * 255; D[q + 2] = c[2] * 255; D[q + 3] = clamp(a, 0, .85) * 255; }
    const G = {}; if (k === 'power' || k === 'water') for (const b of T.B.values()) { const p = PLACE[b.model]; if (p && b.g && (k === 'power' ? p.power : p.water) && b.grow >= 1) G[b.g] = b.dirty && k === 'water' ? 2 : 1; } for (const s of this.net.segs.values()) { if (k === 'happy' || k === 'dirt' || k === 'parks') break; const g = T.groupOf(s.id), c = k === 'traffic' ? mix(good, s.jam > .5 ? bad : hot, s.jam > .5 ? s.jam * 1.3 - .3 : s.jam * 2.4) : TYPES[s.type].zone ? G[g] === 2 ? [.5, .5, .1] : G[g] ? k === 'power' ? hot : blue : bad : none; for (let i = 0; i <= s.n; i++) dot(s.X[i], s.Z[i], c, k === 'traffic' ? .9 : TYPES[s.type].zone ? .7 : .2, s.type === 'avenue' ? 1 : 1); }
    for (const b of T.B.values()) { const p = PLACE[b.model]; let c = none; if (k === 'power') c = p && p.power ? hot : b.zn && b.grow >= 1 ? b.noP > 5 ? bad : good : none; else if (k === 'water') c = p && (p.water || p.sewage) ? b.dirty ? bad : blue : b.zn && b.grow >= 1 ? b.noW > 5 || b.noS > 5 ? bad : b.foul ? [.62, .55, .08] : good : none; else if (k === 'happy') c = b.ppl ? b.hp < 50 ? mix(bad, hot, (b.hp - 20) / 30) : mix(hot, good, (b.hp - 50) / 20) : none; else if (k === 'dirt') c = b.kind === 'factory' || p && p.dirt ? [.72, .22, .80] : b.dirt > .3 && b.cap ? mix(hot, bad, b.dirt - .3) : none; else if (k === 'parks') c = p && p.joy ? [.1, .9, .35] : b.cap ? mix(none, good, (b.joy || 0) / 22) : none; if (b.view) b.view.info = c; }
    U.uMap.value.needsUpdate = true; this.houses.dirty(); this.infoIn = .8;
  }
  pick(px, py) { // what is under the finger: a car, a house, or the land
    const [o, d] = this.view.ray(px, py), p = this.view.pick(px, py), t = p ? p.distanceTo(o) : 1e9; let car = null, cb = 1; for (const c of this.traffic.cars) { const [x, y, z] = this.view.screen(c.x, c.y + .7, c.z); void z; const e = Math.hypot(x - px, y - py), r = Math.max(15, 2200 / Math.max(60, this.view.far)); if (e < r && e / r < cb && this.view.seen(c.x, c.y, c.z, 3)) { cb = e / r; car = c; } } const h = this.houses.hit(o, d, (q) => q.model === 'rotor' || q.id === 'ghost'); const near = h && h[1] < t + 2 ? this.town.B.get(h[0].id) : null; return { car: near && car && Math.hypot(car.x - o.x, car.y - o.y, car.z - o.z) > h[1] + 4 ? null : car, house: near, at: p };
  }
  ghost(o) { // the thing you are about to place
    const H = this.houses; if (this.gh && (!o || this.gh.model !== o.id)) { H.take('ghost'); H.take('ghostr'); this.gh = null; } if (!o) return; const c = o.ok ? [.72, 1.05, 1.3] : [1.7, .42, .36], m = this.art.models[o.id]; if (!this.gh) { this.gh = H.put({ id: 'ghost', model: o.id, x: 0, y: 0, z: 0, a: 0, seed: .5, grow: 1, lit: 1, sel: .35 }); if (m.rotor) this.gh.rotor = H.put({ id: 'ghostr', model: 'rotor', x: 0, y: 0, z: 0, a: 0, seed: .5, grow: 1, lit: 1, sel: .35 }); } Object.assign(this.gh, { x: o.x, y: o.y, z: o.z, a: o.a, tint: c }); if (m.rotor) { const c_ = Math.cos(o.a), s = Math.sin(o.a), x = m.rotor[0], z = -m.rotor[1]; Object.assign(this.gh.rotor, { x: o.x + x * c_ + z * s, y: o.y + m.rotor[2], z: o.z + z * c_ - x * s, a: o.a, tint: c }); } H.dirty();
  }
  // ---- one picture
  frame(now) {
    const dt = clamp((now - this.last) / 1000, 0, .1); this.last = now; this.t += dt; const k = this.speed, T = this.town; if (k && !this.stop) { const s = dt * k, n = Math.ceil(s / .05); if (!this.locked) T.step(s); for (let i = 0; i < n; i++) this.traffic.step(s / n); } this.events(); let any = false; for (const b of T.B.values()) if (b.view && b.view.grow < 1) { b.view.grow = b.grow; any = true; } if (any && (this.growT = (this.growT || 0) + dt) > .09) { this.growT = 0; this.houses.dirty(); }
    if (this.mapOld && (this.mapIn += dt) > .5) this.maps(); if (this.info && (this.infoIn -= dt) < 0) this.drawInfo(); this.signIn = (this.signIn || 0) - dt; if (this.signIn < 0) { this.signIn = .5; this.over.tell(!this.info); } this.view.hour = this.info ? 11 : light(T.hour); U.uTime.value = this.t; this.view.place(dt); this.life.frame(k && !this.stop ? dt * Math.min(k, 2) : 0); if (this.over.gridOn) { const o = this.over.key; this.over.refresh(); if (o !== this.over.key) this.view.moved = true; } this.view.render(this.t, dt); this.pace(dt);
  }
  pace(dt) { // a slow machine gets a smaller picture, never a slower town
    if (document.hidden || dt <= 0 || dt >= .1 && this.t < 4) return; this.avg = (this.avg || .02) * .96 + dt * .04; this.slow += dt; if (this.slow < 3) return; this.slow = 0; const v = this.view; if (this.avg > .036 && v.scale > .5) { v.scale = Math.max(.5, v.scale * .85); v.size(); } else if (this.avg < .0185 && v.scale < 1) { v.scale = Math.min(1, v.scale * 1.08); v.size(); }
  }
}
export { MILES, PLACE, ZONES, TYPES };
