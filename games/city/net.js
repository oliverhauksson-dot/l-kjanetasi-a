/* Jurtu City: the roads. Nodes, pieces between them, crossings, and the 8 m plots along every road where the town can grow.
   Everybody drives on the right. right(d) = (-dz, dx), because x runs east and z runs south. */
import { clamp, lerp, near, cross, meet, turn, hash } from './math.js?1';
import { HALF, toRiver } from './land.js?1';
// hw: half of the width with the pavements, curb: half of the roadway, lanes: how far from the middle, v: speed in m/s, cost and upkeep per metre
export const TYPES = {
  street: { name: 'Street', hw: 8, curb: 5, lanes: [1.75], park: 3.95, v: 11, cost: 5, up: .05, zone: 1 },
  avenue: { name: 'Avenue', hw: 16, curb: 11.5, med: 1.5, lanes: [3.3, 6.6], park: 10.2, v: 14, cost: 14, up: .15, zone: 1 },
  highway: { name: 'Highway', hw: 6.4, curb: 6, lanes: [-1.9, 1.9], v: 24, one: 1, cost: 0, up: 0 },
  ramp: { name: 'Ramp', hw: 4.1, curb: 3.7, lanes: [0], v: 14, one: 1, cost: 0, up: 0 }
};
export const ROWS = 4;
const bez = (c, t) => { const u = 1 - t; return [u * u * c[0] + 2 * u * t * c[2] + t * t * c[4], u * u * c[1] + 2 * u * t * c[3] + t * t * c[5]]; };
export const part = (c, t0, t1) => { // a piece of a bent line is a bent line too
  const p = bez(c, t0), q = bez(c, t1), u = 1 - t0, x = u * (1 - t1) * c[0] + (u * t1 + t0 * (1 - t1)) * c[2] + t0 * t1 * c[4], z = u * (1 - t1) * c[1] + (u * t1 + t0 * (1 - t1)) * c[3] + t0 * t1 * c[5]; return [p[0], p[1], x, z, q[0], q[1]];
};
export const line = (x0, z0, x1, z1) => [x0, z0, (x0 + x1) / 2, (z0 + z1) / 2, x1, z1];
export function walk(c, step = 4) { // points at even steps along a line: places, directions, and t for every point
  const M = 48, px = [c[0]], pz = [c[1]], L = [0]; for (let i = 1; i <= M; i++) { const p = bez(c, i / M); px.push(p[0]); pz.push(p[1]); L.push(L[i - 1] + Math.hypot(px[i] - px[i - 1], pz[i] - pz[i - 1])); }
  const len = L[M], n = Math.max(2, Math.round(len / step)), X = new Float32Array(n + 1), Z = new Float32Array(n + 1), DX = new Float32Array(n + 1), DZ = new Float32Array(n + 1), T = new Float32Array(n + 1); let k = 0;
  for (let i = 0; i <= n; i++) {
    const s = len * i / n; while (k < M - 1 && L[k + 1] < s) k++; const t = (k + (s - L[k]) / Math.max(1e-6, L[k + 1] - L[k])) / M, p = bez(c, clamp(t, 0, 1)), u = 1 - t; let dx = 2 * u * (c[2] - c[0]) + 2 * t * (c[4] - c[2]), dz = 2 * u * (c[3] - c[1]) + 2 * t * (c[5] - c[3]); const l = Math.hypot(dx, dz) || 1;
    X[i] = p[0]; Z[i] = p[1]; DX[i] = dx / l; DZ[i] = dz / l; T[i] = clamp(t, 0, 1);
  }
  return { len, n, X, Z, DX, DZ, T };
}
const straight = (s) => Math.abs((s.curve[2] - s.curve[0]) * (s.curve[5] - s.curve[1]) - (s.curve[3] - s.curve[1]) * (s.curve[4] - s.curve[0])) < .5 * s.len;
export class Net {
  constructor(land) { this.land = land; this.nodes = new Map(); this.segs = new Map(); this.id = 1; this.changed = new Set(); this.ver = 0; this.names = 0; this.gate = 0; }
  node(x, z, y) { const id = this.id++, g = this.land.ysoft(x, z); this.nodes.set(id, { id, x, z, y: y !== undefined ? y : g < 3 ? Math.max(5.4, g) : g, fix: y !== undefined, segs: [], lights: 0 }); return this.nodes.get(id); }
  type(s) { return TYPES[s.type]; }
  add(a, b, curve, type, o = {}) {
    const s = { id: o.id || this.id++, type, a: a.id, b: b.id, curve, ph: o.ph || 0, lock: o.lock ? 1 : 0, high: o.high ? 1 : 0, ca: 0, cb: 0, born: o.born || 0, nm: o.nm || 0, paid: o.paid }; this.segs.set(s.id, s); a.segs.push(s.id); b.segs.push(s.id); this.form(s); return s;
  }
  form(s) { // lengths, places and heights of one piece
    Object.assign(s, walk(s.curve)); const a = this.nodes.get(s.a), b = this.nodes.get(s.b), n = s.n, Y = s.Y = new Float32Array(n + 1), g = new Float32Array(n + 1); let low = 99, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i <= n; i++) { g[i] = this.land.ysoft(s.X[i], s.Z[i]); low = Math.min(low, this.land.y0(s.X[i], s.Z[i])); x0 = Math.min(x0, s.X[i]); x1 = Math.max(x1, s.X[i]); z0 = Math.min(z0, s.Z[i]); z1 = Math.max(z1, s.Z[i]); }
    s.bridge = s.high || low < 1.6 ? 1 : 0; s.steep = 0;
    for (let i = 0; i <= n; i++) { const t = i / n, e = t * t * (3 - 2 * t); Y[i] = s.bridge ? lerp(a.y, b.y, e) : lerp(a.y, b.y, t) + (a.fix || b.fix ? (g[i] - lerp(g[0], g[n], t)) * 4 * t * (1 - t) : g[i] - lerp(g[0], g[n], t)); if (i) s.steep = Math.max(s.steep, Math.abs(Y[i] - Y[i - 1]) / (s.len / n)); }
    s.box = [x0 - 40, z0 - 40, x1 + 40, z1 + 40];
  }
  at(s, d) { const f = clamp(d / s.len, 0, 1) * s.n, i = Math.min(s.n - 1, f | 0), t = f - i, dx = lerp(s.DX[i], s.DX[i + 1], t), dz = lerp(s.DZ[i], s.DZ[i + 1], t), l = Math.hypot(dx, dz) || 1; return { x: lerp(s.X[i], s.X[i + 1], t), z: lerp(s.Z[i], s.Z[i + 1], t), y: lerp(s.Y[i], s.Y[i + 1], t), dx: dx / l, dz: dz / l }; }
  nearest(x, z, max = 1e9, ok) { // the road next to a place
    let best = null, bd = max;
    for (const s of this.segs.values()) { const b = s.box; if (x < b[0] - bd || x > b[2] + bd || z < b[1] - bd || z > b[3] + bd || ok && !ok(s)) continue; for (let i = 0; i < s.n; i++) { const [t, d] = near(x, z, s.X[i], s.Z[i], s.X[i + 1], s.Z[i + 1]); if (d < bd) { bd = d; best = { seg: s, s: (i + t) / s.n * s.len, d, x: lerp(s.X[i], s.X[i + 1], t), z: lerp(s.Z[i], s.Z[i + 1], t), y: lerp(s.Y[i], s.Y[i + 1], t), dx: s.DX[i], dz: s.DZ[i] }; } } }
    if (best) best.side = (x - best.x) * -best.dz + (z - best.z) * best.dx > 0 ? 0 : 1;   // 0: on the right of the road, 1: on the left
    return best;
  }
  inBox(x0, z0, x1, z1) { const o = []; for (const s of this.segs.values()) { const b = s.box; if (b[0] <= x1 && b[2] >= x0 && b[1] <= z1 && b[3] >= z0) o.push(s); } return o; }
  out(s, n) { const e = s.a === n.id ? 0 : s.n, k = e ? -1 : 1; return [s.DX[e] * k, s.DZ[e] * k]; }   // the way a piece leaves a node
  // ---- crossings: which pieces meet here, how far each one is cut back, and the round corners between them
  junction(n) {
    const L = n.segs.map((id) => { const s = this.segs.get(id), [dx, dz] = this.out(s, n); return { s, dx, dz, a: Math.atan2(dz, dx), t: this.type(s), c: 0, st: s.a === n.id }; }).sort((p, q) => p.a - q.a), k = L.length;
    n.legs = L; n.kind = k > 2 ? 2 : k === 2 && L[0].s.type === L[1].s.type && Math.abs(turn(L[1].a - L[0].a)) > 3.05 ? 0 : k === 1 ? 3 : 1;   // 0 straight on, 1 bend or other width, 2 crossing, 3 dead end
    if (n.kind === 1 || n.kind === 2) for (let i = 0; i < k; i++) {
      const p = L[i], q = L[(i + 1) % k]; let f = q.a - p.a; if (f <= 0) f += 2 * Math.PI; if (f > 3.05) { if (k === 2 && p.t !== q.t) { p.c = Math.max(p.c, 7); q.c = Math.max(q.c, 7); } continue; }
      // the right edge of p and the left edge of q meet here
      const s = Math.sin(f), c = Math.cos(f); p.c = Math.max(p.c, (q.t.hw + p.t.hw * c) / s + 3); q.c = Math.max(q.c, (p.t.hw + q.t.hw * c) / s + 3);
    }
    let big = 0; for (const l of L) { const m = l.s.len * .46; l.c = n.kind === 0 || n.kind === 3 ? 0 : Math.min(m, Math.max(l.c, n.kind === 2 ? 4 : 2)); if (l.st) l.s.ca = l.c; else l.s.cb = l.c; if (l.s.type === 'avenue') big++; }
    n.lights = k > 2 && big && !L.some((l) => l.t.one) ? 1 : 0; this.changed.add(n.id);
  }
  // ---- what a new road would do. S and E: {x, z, node} or {x, z, seg, s} or {x, z}. C: the bend, or null
  plan(S, C, E, type, blocked) {
    const T = TYPES[type], P = { ok: false, why: '', type, cost: 0, len: 0, pieces: [], stops: [], hit: [], melt: [] }, no = (w) => { P.why = w; return P; };
    const cu = C ? [S.x, S.z, C.x, C.z, E.x, E.z] : line(S.x, S.z, E.x, E.z), W = walk(cu); P.len = W.len; P.curve = cu; P.walk = W; if (W.len < 15.9) return no(W.len < 3 ? '' : 'Too short');
    for (let i = 0; i <= W.n; i++) if (Math.max(Math.abs(W.X[i]), Math.abs(W.Z[i])) > HALF - 4) return no('That is the edge of the map');
    if (C) for (let i = 1; i <= W.n; i++) if (Math.abs(turn(Math.atan2(W.DZ[i], W.DX[i]) - Math.atan2(W.DZ[i - 1], W.DX[i - 1]))) / (W.len / W.n) > 1 / (T.hw + 7)) return no('The bend is too tight');
    // every place where it meets a road that is there already
    const at = [{ t: 0, s: 0, ...S }], end = { t: 1, s: W.len, ...E }, box = [Math.min(S.x, E.x, C ? C.x : S.x) - 30, Math.min(S.z, E.z, C ? C.z : S.z) - 30, Math.max(S.x, E.x, C ? C.x : S.x) + 30, Math.max(S.z, E.z, C ? C.z : S.z) + 30], around = this.inBox(...box), hits = [];
    for (const s of around) for (let i = 0; i < W.n; i++) for (let j = 0; j < s.n; j++) {
      const r = cross(W.X[i], W.Z[i], W.X[i + 1], W.Z[i + 1], s.X[j], s.Z[j], s.X[j + 1], s.Z[j + 1]); if (!r) continue; const d = (i + r[0]) / W.n * W.len, e = (j + r[1]) / s.n * s.len;
      if (d < 4 && (S.node ? s.a === S.node || s.b === S.node : S.seg === s.id) || W.len - d < 4 && (E.node ? s.a === E.node || s.b === E.node : E.seg === s.id)) continue;
      const t = lerp(W.T[i], W.T[i + 1], r[0]); if (s.lock && (this.type(s).one || s.high)) { const y = lerp(this.endY(S), this.endY(E), d / W.len), q = this.at(s, e); if (Math.abs(y - q.y) < 5) return no('Roads can\'t cross the highway'); continue; }
      const na = this.nodes.get(s.a), nb = this.nodes.get(s.b), x = lerp(W.X[i], W.X[i + 1], r[0]), z = lerp(W.Z[i], W.Z[i + 1], r[0]); let n = Math.hypot(na.x - x, na.z - z) < 15 ? na : Math.hypot(nb.x - x, nb.z - z) < 15 ? nb : null; if (n && this.melts(n)) { P.melt.push(n.id); n = null; } hits.push(n ? { t, s: d, x: n.x, z: n.z, node: n.id } : { t, s: d, x, z, seg: s.id, at: e });
    }
    for (const n of this.nodes.values()) if (n.x > box[0] && n.x < box[2] && n.z > box[1] && n.z < box[3] && n.id !== S.node && n.id !== E.node) for (let i = 1; i < W.n; i++) if (Math.hypot(W.X[i] - n.x, W.Z[i] - n.z) < 7) { const q = this.segs.get(n.segs[0]); if (q && q.lock && this.type(q).one || P.melt.includes(n.id)) continue; hits.push({ t: W.T[i], s: W.len * i / W.n, x: n.x, z: n.z, node: n.id }); break; }
    hits.sort((p, q) => p.t - q.t); for (const h of hits) { const l = at[at.length - 1]; if (h.node && (h.node === l.node || h.node === E.node)) continue; if (h.s - l.s < 1 || W.len - h.s < 1) continue; if (at.length > 1 && h.s - l.s < 9) { if (h.node && !l.node) at[at.length - 1] = h; continue; } at.push(h); } at.push(end);
    // from stop to stop, and never longer than 160 m, so that the plots keep their places
    for (let i = 0; i + 1 < at.length; i++) {
      const p = at[i], q = at[i + 1], c = part(cu, p.t, q.t); c[0] = p.x; c[1] = p.z; c[4] = q.x; c[5] = q.z; if (!C) { c[2] = (p.x + q.x) / 2; c[3] = (p.z + q.z) / 2; }
      const w = walk(c), m = Math.ceil((w.len - 12) / 160), each = m > 1 ? Math.round(w.len / m / 8) * 8 : w.len; let last = p, t0 = 0;
      for (let k = 1; k <= Math.max(1, m); k++) { const fin = k >= m, d = fin ? w.len : each * k, f = d / w.len * w.n, j = Math.min(w.n - 1, f | 0), t1 = fin ? 1 : lerp(w.T[j], w.T[j + 1], f - j), g = part(c, t0, t1), e = fin ? q : { x: g[4], z: g[5], s: p.s + d }; P.pieces.push({ curve: g, from: last, to: e, w: walk(g) }); last = e; t0 = t1; }
    }
    P.stops = at; const up = (o) => o.node ? this.nodes.get(o.node).segs.map((id) => this.segs.get(id)) : o.seg ? [this.segs.get(o.seg)] : [], dirs = (o) => o.node ? this.nodes.get(o.node).segs.map((id) => this.out(this.segs.get(id), this.nodes.get(o.node))) : o.seg ? (() => { const s = this.segs.get(o.seg), q = this.at(s, o.at); return [[q.dx, q.dz], [-q.dx, -q.dz]]; })() : [];
    for (const g of P.pieces) {
      const w = g.w; if (w.len < 15) return no('Too close to another crossing');
      for (const [o, dx, dz] of [[g.from, w.DX[0], w.DZ[0]], [g.to, -w.DX[w.n], -w.DZ[w.n]]]) { for (const [ex, ez] of dirs(o)) if (dx * ex + dz * ez > .86) return no('The corner is too sharp'); if (o.node && this.nodes.get(o.node).segs.length > 5) return no('Too many roads meet here'); const l = up(o)[0]; if (l && l.lock && this.type(l).one) return no('Roads can\'t start on the highway'); if (o.seg) { const q = this.segs.get(o.seg); if (o.at < 14 && !this.melts(this.nodes.get(q.a)) || q.len - o.at < 14 && !this.melts(this.nodes.get(q.b))) return no('Too close to another crossing'); } }
      const own = new Set(); for (const o of [g.from, g.to]) for (const q of up(o)) { own.add(q.id); for (const id of [q.a, q.b]) { const n = this.nodes.get(id); if (Math.hypot(n.x - o.x, n.z - o.z) < 44) for (const k of n.segs) own.add(k); } }   // the roads it touches, and how they go on past a joint
      for (let i = 0; i <= w.n; i++) { const d = w.len * i / w.n, e = Math.min(d, w.len - d); for (const s of around) { const mine = own.has(s.id); if (mine && e < 36) continue; if (s.high && s.lock) continue; const r = T.hw + this.type(s).hw - 1; for (let j = 0; j < s.n; j++) if (near(w.X[i], w.Z[i], s.X[j], s.Z[j], s.X[j + 1], s.Z[j + 1])[1] < r) { if (e < 14 && (g.from.seg || g.to.seg || g.from.node || g.to.node)) continue; return no('Too close to another road'); } } }
      const y0 = this.endY(g.from), y1 = this.endY(g.to); let wet = 0, prev = null, st = 0, bank = false; for (let i = 0; i <= w.n; i++) { const gy = this.land.ysoft(w.X[i], w.Z[i]); if (this.land.y0(w.X[i], w.Z[i]) < 1.6) wet++; if (toRiver(w.X[i], w.Z[i]) < 50) bank = true; if (i) st = Math.max(st, Math.abs(gy - prev) / (w.len / w.n)); prev = gy; } if (!wet && st > (bank ? .3 : .19)) return no('Too steep');
      if (Math.abs(y1 - y0) / w.len > .17) return no('Too steep'); g.wet = wet / w.n; P.cost += w.len * (T.cost + (wet ? 22 * g.wet * T.hw / 8 : 0));
    }
    if (blocked) { const b = blocked(P); if (b.why) return no(b.why); P.hit = b.hit; }
    P.cost = Math.round(P.cost / 10) * 10; P.ok = true; return P;
  }
  endY(o) { if (o.node) return this.nodes.get(o.node).y; if (o.seg) { const s = this.segs.get(o.seg); return this.at(s, o.at !== undefined ? o.at : 0).y; } const g = this.land.ysoft(o.x, o.z); return g < 3 ? Math.max(5.4, g) : g; }
  split(s, d) { // a new node in the middle of a piece. Gives back the node and both halves
    const f = clamp(d / s.len, 0, 1) * s.n, i = Math.min(s.n - 1, f | 0), t = lerp(s.T[i], s.T[i + 1], f - i), q = this.at(s, d), a = this.nodes.get(s.a), b = this.nodes.get(s.b), c0 = part(s.curve, 0, t), c1 = part(s.curve, t, 1), n = this.node(c0[4], c0[5]); if (a.fix || b.fix) n.y = q.y; this.drop(s, true);
    const o = { lock: s.lock, high: s.high, born: s.born || s.id, nm: s.nm, paid: s.paid }, p = this.add(a, n, c0, s.type, { ...o, ph: s.ph }), r = this.add(n, b, c1, s.type, { ...o, ph: (8 - ((p.len - s.ph) % 8)) % 8 }); return [n, p, r];
  }
  drop(s, keep) { if (s.zone) for (let k = 0; k < s.zone.length; k++) if (s.zone[k]) { const c = this.cell(s, k); (this.orphans = this.orphans || []).push([c.x, c.z, s.zone[k]]); } this.segs.delete(s.id); for (const id of [s.a, s.b]) { const n = this.nodes.get(id); if (!n) continue; n.segs = n.segs.filter((q) => q !== s.id); if (!n.segs.length && !keep) { this.nodes.delete(id); this.changed.add(id); } } }
  build(P) { // make what plan() promised. Gives back the new pieces and the box of land that changed
    const made = [], where = new Map(), nodeOf = (o) => {
      if (o.node) return this.nodes.get(o.node); if (where.has(o)) return where.get(o); let n;
      if (o.seg) { let s = this.segs.get(o.seg), d = o.at; if (!s) { const q = this.nearest(o.x, o.z, 6); if (q) { s = q.seg; d = q.s; } } if (s) { n = d < 3 ? this.nodes.get(s.a) : s.len - d < 3 ? this.nodes.get(s.b) : this.split(s, d)[0]; } }
      if (!n) n = this.node(o.x, o.z); where.set(o, n); return n;
    };
    const box = [1e9, 1e9, -1e9, -1e9], F = P.pieces[0], Z = P.pieces[P.pieces.length - 1], nm = this.nameFrom(F.from, -F.w.DX[0], -F.w.DZ[0], P.type) || this.nameFrom(Z.to, Z.w.DX[Z.w.n], Z.w.DZ[Z.w.n], P.type) || ++this.names;
    for (const g of P.pieces) { const a = nodeOf(g.from), b = nodeOf(g.to); if (a === b) continue; const c = g.curve.slice(); c[0] = a.x; c[1] = a.z; c[4] = b.x; c[5] = b.z; made.push(this.add(a, b, c, P.type, { nm })); }
    for (const id of P.melt) { const n = this.nodes.get(id); if (n) this.heal(n); } for (let i = made.length; i--;) if (!this.segs.has(made[i].id)) made.splice(i, 1);
    for (const s of made) { box[0] = Math.min(box[0], s.box[0]); box[1] = Math.min(box[1], s.box[1]); box[2] = Math.max(box[2], s.box[2]); box[3] = Math.max(box[3], s.box[3]); }
    this.settle(box); return { made, box };
  }
  nameFrom(o, dx, dz, type) { const n = o.node && this.nodes.get(o.node); if (n) for (const id of n.segs) { const s = this.segs.get(id), [x, z] = this.out(s, n); if (s.type === type && s.nm && x * dx + z * dz > .9) return s.nm; } return 0; }   // a road that goes straight on keeps its name
  remove(s) { const box = s.box.slice(), a = s.a, b = s.b; this.drop(s); for (const id of [a, b]) { const n = this.nodes.get(id); if (n) this.heal(n); } this.settle(box); return box; }
  melts(n) { if (n.segs.length !== 2 || n.fix) return false; const [p, q] = n.segs.map((id) => this.segs.get(id)); return p.type === q.type && !p.lock && !q.lock && n.kind === 0 && straight(p) && straight(q); }
  heal(n) { // two pieces that go straight on become one again, if that is not too long
    if (n.segs.length !== 2 || n.fix) return; const [p, q] = n.segs.map((id) => this.segs.get(id)); if (p.type !== q.type || p.lock || q.lock || p.len + q.len > 164 || p.id === q.id) return; const [ax, az] = this.out(p, n), [bx, bz] = this.out(q, n); if (ax * bx + az * bz > -.9996) return;
    const a = this.nodes.get(p.a === n.id ? p.b : p.a), b = this.nodes.get(q.a === n.id ? q.b : q.a), str = straight; if (a === b || !str(p) || !str(q)) return;
    const ph = p.b === n.id ? p.ph : (p.len - p.ph) % 8; this.drop(p, true); this.drop(q, true); this.nodes.delete(n.id); this.changed.add(n.id); this.add(a, b, line(a.x, a.z, b.x, b.z), p.type, { ph, born: Math.min(p.born || p.id, q.born || q.id), nm: Math.min(p.nm, q.nm) });
  }
  settle(box) { // after a change: crossings, land and plots in this box
    const L = this.inBox(...box), N = new Set(); for (const s of L) { N.add(s.a); N.add(s.b); } for (const id of N) this.junction(this.nodes.get(id)); this.press(box); this.plots([box[0] - 60, box[1] - 60, box[2] + 60, box[3] + 60]); this.ver++;
  }
  press(box) {
    const L = this.inBox(box[0] - 40, box[1] - 40, box[2] + 40, box[3] + 40).filter((s) => !s.high);
    return this.land.adapt(box[0], box[1], box[2], box[3], (x, z) => { let bd = 34, by = 0, hit = false; for (const s of L) { const b = s.box; if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue; const hw = this.type(s).hw; for (let i = 0; i < s.n; i++) { const [t, d] = near(x, z, s.X[i], s.Z[i], s.X[i + 1], s.Z[i + 1]); if (d - hw < bd) { const y = lerp(s.Y[i], s.Y[i + 1], t); if (s.bridge && y - this.land.y0(x, z) > 2.2) continue; bd = d - hw; by = y; hit = true; } } } return hit ? [Math.max(0, bd), by] : null; });
  }
  // ---- plots: squares of 8 x 8 m along both sides of a road, four deep
  cell(s, k) { const side = k >= s.cols * ROWS ? 1 : 0, q = k - side * s.cols * ROWS, row = q % ROWS, col = (q - row) / ROWS, p = this.at(s, s.ph + col * 8 + 4), e = (side ? -1 : 1) * (this.type(s).hw + row * 8 + 4); return { x: p.x - p.dz * e, z: p.z + p.dx * e, side, row, col, a: side ? Math.atan2(-p.dz, p.dx) : Math.atan2(p.dz, -p.dx), y: p.y }; }
  plots(box) {
    const L = this.inBox(...box).filter((s) => this.type(s).zone && !s.high).sort((p, q) => (p.born || p.id) - (q.born || q.id) || p.id - q.id), old = new Map(), key = (x, z) => Math.floor(x / 8) * 4096 + Math.floor(z / 8), all = this.inBox(box[0] - 20, box[1] - 20, box[2] + 20, box[3] + 20), taken = new Map();
    const look = (m, x, z, r) => { let b = null, bd = r; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const c of m.get(key(x + i * 8, z + j * 8)) || []) { const d = Math.hypot(c[0] - x, c[1] - z); if (d < bd) { bd = d; b = c; } } return b; }, put = (m, c) => { const k = key(c[0], c[1]); m.has(k) ? m.get(k).push(c) : m.set(k, [c]); };
    for (const c of this.orphans || []) put(old, c); this.orphans = null; for (const s of L) if (s.zone) for (let k = 0; k < s.zone.length; k++) if (s.zone[k]) { const c = this.cell(s, k); put(old, [c.x, c.z, s.zone[k]]); }
    for (const s of L) {
      s.cols = s.bridge ? 0 : Math.max(0, Math.floor((s.len - s.ph + .8) / 8)); const n = s.cols * ROWS * 2; s.ok = new Uint8Array(n); s.zone = new Uint8Array(n); s.used = new Int32Array(n); const near_ = all.filter((q) => q.box[0] - 40 < s.box[2] && q.box[2] + 40 > s.box[0] && q.box[1] - 40 < s.box[3] && q.box[3] + 40 > s.box[1]);
      for (let k = 0; k < n; k++) {
        const c = this.cell(s, k); if (c.row && !s.ok[k - 1]) continue; if (Math.max(Math.abs(c.x), Math.abs(c.z)) > HALF - 4 || this.land.y0(c.x, c.z) < 1.5 || toRiver(c.x, c.z) < 5) continue; if (Math.abs(this.land.ysoft(c.x + 5, c.z) - this.land.ysoft(c.x - 5, c.z)) + Math.abs(this.land.ysoft(c.x, c.z + 5) - this.land.ysoft(c.x, c.z - 5)) > 3.2) continue; let ok = !look(taken, c.x, c.z, 6.1);
        for (const q of near_) { if (!ok) break; const r = q === s ? this.type(s).hw + c.row * 8 + 2.4 : this.type(q).hw + 3.3; if (c.x < q.box[0] - 8 || c.x > q.box[2] + 8 || c.z < q.box[1] - 8 || c.z > q.box[3] + 8) continue; for (let i = 0; i < q.n; i++) if (near(c.x, c.z, q.X[i], q.Z[i], q.X[i + 1], q.Z[i + 1])[1] < r) { ok = false; break; } }
        if (!ok) continue; s.ok[k] = 1; const z = look(old, c.x, c.z, 5); if (z) s.zone[k] = z[2];
      }
      for (let k = 0; k < n; k++) if (s.ok[k]) { const c = this.cell(s, k); put(taken, [c.x, c.z]); }
    }
    this.touched = L;
  }
  // ---- the way from one place to another: a list of [piece, forwards?]
  route(sa, da, sb, db, slow) { // sa, sb: pieces, da, db: metres along them
    if (sa === sb && !this.type(sa).one) return [[sa, db >= da ? 1 : 0]]; const D = new Map(), F = new Map(), H = [], push = (k, d) => { let i = H.length; H.push([d, k]); while (i) { const p = (i - 1) >> 1; if (H[p][0] <= d) break; H[i] = H[p]; i = p; } H[i] = [d, k]; }, pop = () => { const t = H[0], l = H.pop(); if (H.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= l[0]) break; H[i] = H[c]; i = c; } H[i] = l; } return t; }, v = (s) => this.type(s).v / (slow ? 1 + (s.jam || 0) * 3 : 1);
    const see = (id, d, from) => { if (!D.has(id) || d < D.get(id) - 1e-6) { D.set(id, d); F.set(id, from); push(id, d); } }; if (!this.type(sa).one || 1) see(sa.b, (sa.len - da) / v(sa), [sa, 1, null]); if (!this.type(sa).one) see(sa.a, da / v(sa), [sa, 0, null]); let best = 1e9, last = null;
    while (H.length) {
      const [d, id] = pop(); if (d > D.get(id) + 1e-6) continue; if (d >= best) break; const n = this.nodes.get(id);
      for (const q of n.segs) { const s = this.segs.get(q), f = s.a === id; if (this.type(s).one && !f || s === F.get(id)[0] && n.segs.length > 1) continue; if (s === sb) { const e = d + (f ? db : s.len - db) / v(s); if (e < best) { best = e; last = [s, f ? 1 : 0, id]; } } const o = f ? s.b : s.a; see(o, d + s.len / v(s) + (n.segs.length > 2 ? 2.5 : 0), [s, f ? 1 : 0, id]); }
    }
    if (!last) return null; const R = [[last[0], last[1]]]; let id = last[2]; while (id !== null) { const f = F.get(id); R.push([f[0], f[1]]); id = f[2]; if (R.length > 400) return null; } R.reverse(); R.time = best; return R;
  }
  groups() { // which pieces hang together: {piece id: number of its group}
    const G = new Map(); let g = 0; for (const s of this.segs.values()) { if (G.has(s.id)) continue; g++; const Q = [s]; G.set(s.id, g); while (Q.length) { const q = Q.pop(); for (const id of [q.a, q.b]) for (const r of this.nodes.get(id).segs) if (!G.has(r)) { G.set(r, g); Q.push(this.segs.get(r)); } } } return G;
  }
  save() { return { id: this.id, g: this.gate, k: this.names, n: [...this.nodes.values()].map((n) => [n.id, +n.x.toFixed(2), +n.z.toFixed(2), +n.y.toFixed(2), n.fix ? 1 : 0]), s: [...this.segs.values()].map((s) => [s.id, s.type, s.a, s.b, s.curve.map((v) => +v.toFixed(2)), +s.ph.toFixed(2), s.lock, s.high, s.born || 0, s.zone ? pack(s.zone) : '', s.nm]) }; }
  load(o) {
    this.nodes.clear(); this.segs.clear(); this.id = o.id; this.gate = o.g; this.names = o.k; for (const [id, x, z, y, f] of o.n) this.nodes.set(id, { id, x, z, y, fix: !!f, segs: [], lights: 0 }); const Z = new Map();
    for (const [id, type, a, b, curve, ph, lock, high, born, z, nm] of o.s) { const s = this.add(this.nodes.get(a), this.nodes.get(b), curve, type, { id, ph, lock, high, born, nm }); if (z) Z.set(s, z); } for (const n of this.nodes.values()) this.junction(n); const all = [-1200, -1200, 1200, 1200]; this.press(all); this.plots(all); for (const [s, z] of Z) { const u = unpack(z, s.zone.length); for (let k = 0; k < u.length; k++) if (s.ok[k]) s.zone[k] = u[k]; } this.ver++;
  }
}
// plots as short text: "3x12,0x4"
const pack = (a) => { let o = '', i = 0; while (i < a.length) { let j = i; while (j < a.length && a[j] === a[i]) j++; o += (o ? ',' : '') + a[i] + 'x' + (j - i); i = j; } return o === '0x' + a.length ? '' : o; };
const unpack = (t, n) => { const a = new Uint8Array(n); let i = 0; for (const p of t.split(',')) { const [v, k] = p.split('x').map(Number); for (let j = 0; j < k && i < n; j++) a[i++] = v; } return a; };
// ---- the highway that is there from the start, with its crossing over it
export function start(net) {
  const o = { lock: 1 }, E = -868, W = -892, X = [-1148, -860, -560, -330, 210, 620, 880, 1148], hi = (z, list, back) => { const P = list.map((x) => net.node(x, z, 7.2)); for (let i = 0; i + 1 < P.length; i++) { const [a, b] = back ? [P[i + 1], P[i]] : [P[i], P[i + 1]]; net.add(a, b, line(a.x, a.z, b.x, b.z), 'highway', o); } return P; };
  const e = hi(E, X), w = hi(W, X, true), s = net.node(-60, -808, 14), n = net.node(-60, -952, 14), t = net.node(-60, -712), r = (a, b, cx, cz) => net.add(a, b, [a.x, a.z, cx, cz, b.x, b.z], 'ramp', o);
  net.add(s, n, line(-60, -808, -60, -952), 'street', { lock: 1, high: 1 }); net.add(s, t, line(-60, -808, -60, -712), 'street', { lock: 1 }); r(e[3], s, -170, -860); r(s, e[4], 50, -860); r(w[4], n, 50, -900); r(n, w[3], -170, -900);
  for (const q of net.nodes.values()) net.junction(q); const box = [-1200, -1100, 1200, -600]; net.press(box); net.plots(box); net.gate = t.id; net.ver++; return t;
}
export const gates = (net) => { const I = [], O = []; for (const s of net.segs.values()) if (s.type === 'highway') { const a = net.nodes.get(s.a), b = net.nodes.get(s.b); if (Math.abs(a.x) > 1100) I.push(s); if (Math.abs(b.x) > 1100) O.push(s); } return [I, O]; };
