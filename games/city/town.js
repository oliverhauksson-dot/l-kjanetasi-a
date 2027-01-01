/* Jurtu City: the town itself. Zones that grow, people, jobs, power, water, money and milestones.
   There are no pictures in here, so a test can run a whole town without a browser. One hour in the town is 20 seconds. */
import { clamp, hash, rng } from './math.js?1';
import { ROWS, TYPES } from './net.js?1';
import { HALF, toRiver } from './land.js?1';
export const HOUR = 20;
export const ZONES = [null, ['home', 'low'], ['home', 'medium'], ['home', 'high'], ['shop', 'low'], ['shop', 'medium'], ['shop', 'high'], ['office', 'medium'], ['office', 'high'], ['factory', 'low']];
export const KINDS = ['home', 'shop', 'office', 'factory'];
// What you place by hand: price, what it costs an hour, and what it gives. far: how far its good (or bad) reaches
export const PLACE = {
  windmill: { name: 'Windmill', cost: 6000, up: 55, power: 110 }, coalplant: { name: 'Coal power plant', cost: 26000, up: 480, power: 1500, dirt: 1.3, far: 230 },
  pump: { name: 'Water pump', cost: 3500, up: 50, water: 320, river: 1 }, drain: { name: 'Waste water pipe', cost: 3500, up: 50, sewage: 320, river: 1 }, tankontower: { name: 'Water tower', cost: 5000, up: 50, water: 200 },
  works: { name: 'Waterworks', cost: 24000, up: 260, water: 2400, river: 1 }, eggs: { name: 'Treatment plant', cost: 28000, up: 300, sewage: 2400, river: 1, clean: 1 },
  parklet: { name: 'Pocket park', cost: 900, up: 12, joy: 12, far: 85 }, playground: { name: 'Playground', cost: 2200, up: 25, joy: 18, far: 115 }, citypark: { name: 'City park', cost: 9000, up: 80, joy: 26, far: 190 }, statue: { name: 'Statue of Jurtu', cost: 60000, up: 150, joy: 34, far: 320 }
};
// The town gets a name, money and new things when enough people live in it
export const MILES = [
  { at: 0, name: 'Open fields', opens: ['street', 'z1', 'z4', 'z9', 'windmill', 'pump', 'drain'] }, { at: 60, name: 'Hamlet', cash: 6000, opens: ['parklet'] }, { at: 160, name: 'Village', cash: 10000, opens: ['avenue', 'playground'] },
  { at: 400, name: 'Small town', cash: 18000, opens: ['z2', 'z5', 'tankontower'] }, { at: 900, name: 'Town', cash: 30000, opens: ['z7', 'coalplant', 'citypark'] }, { at: 1800, name: 'Big town', cash: 45000, opens: ['z3', 'z6', 'works', 'eggs'] },
  { at: 3500, name: 'City', cash: 70000, opens: ['z8'] }, { at: 7000, name: 'Big city', cash: 110000, opens: ['statue', 'tall'] }, { at: 15000, name: 'Metropolis', cash: 200000, opens: [] }, { at: 30000, name: 'Megacity', cash: 500000, opens: [] }
];
const USE = { home: [1, 1], shop: [.4, .2], office: [.42, .2], factory: [.6, .45] }, PER = 2.3, F = 128, FS = 2304 / F, TAX = { home: 3, shop: 4.6, office: 5, factory: 4.2 };
const RARE = { pencil: .25, screens: .5, decospire: .6, flatiron: .6, gas: .5, hotel: .8, cinema: .7 }, TALL = { decospire: 4200, pencil: 7000, glasstaper: 7000, glasstiers: 7000 };   // the highest towers wait until the town is big enough for them
const drinks = (id) => PLACE[id] && PLACE[id].water && PLACE[id].river, soils = (id) => PLACE[id] && PLACE[id].sewage && !PLACE[id].clean;   // takes water out of the river, lets dirty water in
const foul = (drain, pump) => pump.z - drain.z > 60 && pump.z - drain.z < 900;   // the river runs down the map, to larger z. Both sides of one street are fine
export class Town {
  constructor(land, net, models, o = {}) {
    this.land = land; this.net = net; this.M = models; this.free = !!o.free; this.B = new Map(); this.id = 1; this.grid = new Map(); this.ev = []; this.R = rng(o.seed || 7); this.money = this.free ? 1e6 : 70000; this.hour = 9; this.day = 1; this.mile = 0; this.people = 0; this.best = 0; this.mood = .7; this.want = { home: 1, shop: 0, office: 0, factory: 0 }; this.pace = 1;
    this.sum = { homes: 0, jobs: 0, staff: 0, shop: 0, office: 0, factory: 0, power: 0, powerUse: 0, water: 0, waterUse: 0, sewage: 0, sewageUse: 0, built: 0, in: {}, out: {}, net: 0 }; this.t = 0; this.acc = 0; this.growIn = 2; this.field = { dirt: new Float32Array(F * F), joy: new Float32Array(F * F), folk: new Float32Array(F * F) }; this.G = new Map(); this.Gver = -1; this.help = 0; this.told = {};
    this.pool = ZONES.map((z) => z ? Object.values(models).filter((m) => m.kind === z[0] && m.dens === z[1]) : []); net.type || 0;
  }
  has(what) { if (this.free) return true; for (let i = 0; i <= this.mile; i++) if (MILES[i].opens.includes(what)) return true; return false; }
  opensAt(what) { return MILES.find((m) => m.opens.includes(what)); }
  // ---- where houses stand
  keys(b, f) { const r = Math.hypot(b.w, b.d) * 4 + 1; for (let i = Math.floor((b.x - r) / 48); i <= Math.floor((b.x + r) / 48); i++) for (let j = Math.floor((b.z - r) / 48); j <= Math.floor((b.z + r) / 48); j++) f(i * 999 + j); }
  around(x, z, r) { const o = new Set(); for (let i = Math.floor((x - r) / 48); i <= Math.floor((x + r) / 48); i++) for (let j = Math.floor((z - r) / 48); j <= Math.floor((z + r) / 48); j++) { const g = this.grid.get(i * 999 + j); if (g) for (const b of g) o.add(b); } return o; }
  local(b, x, z) { const c = Math.cos(b.a), s = Math.sin(b.a), px = x - b.x, pz = z - b.z; return [px * c - pz * s, px * s + pz * c]; }
  on(x, z, m = 0) { for (const b of this.grid.get(Math.floor(x / 48) * 999 + Math.floor(z / 48)) || []) { const [u, v] = this.local(b, x, z); if (Math.abs(u) < b.w * 4 + m && Math.abs(v) < b.d * 4 + m) return b; } return null; }
  over(p, q, gap) { // do two houses stand in each other?
    const C = (b) => [[Math.cos(b.a), -Math.sin(b.a), b.w * 4 - gap], [Math.sin(b.a), Math.cos(b.a), b.d * 4 - gap]], A = C(p), B = C(q), dx = q.x - p.x, dz = q.z - p.z; for (const [x, z] of [A[0], A[1], B[0], B[1]]) { let r = 0; for (const [u, v, h] of [...A, ...B]) r += Math.abs(x * u + z * v) * h; if (Math.abs(dx * x + dz * z) >= r) return false; } return true;
  }
  lot(s, side, at, w, d) { const e = this.net.at(s, at), hw = TYPES[s.type].hw, rx = (side ? 1 : -1) * e.dz, rz = (side ? -1 : 1) * e.dx, l = { x: e.x + rx * (hw + d * 4), z: e.z + rz * (hw + d * 4), a: side ? Math.atan2(-e.dz, e.dx) : Math.atan2(e.dz, -e.dx), fx: e.x + rx * hw, fz: e.z + rz * hw, w, d, y: -99 }; for (const u of [-.48, 0, .48]) for (const v of [-.48, 0, .48]) { const [x, z] = this.world(l, u * w * 8, v * d * 8); l.y = Math.max(l.y, this.land.y(x, z)); } l.y += .03; return l; }
  world(b, u, v) { const c = Math.cos(b.a), s = Math.sin(b.a); return [b.x + u * c + v * s, b.z + v * c - u * s]; }
  put(model, l, zn, o = {}) {
    const m = this.M[model], b = { id: o.id || this.id++, model, kind: m.kind, zn, x: l.x, z: l.z, y: l.y, a: l.a, w: m.w, d: m.d, h: m.h, fx: l.fx, fz: l.fz, seg: 0, at: 0, side: 0, seed: o.seed ?? this.R(), grow: o.grow ?? 0, cap: Math.round((m.homes || 0) * PER), homes: m.homes || 0, jobs: m.jobs || 0, tax: { medium: .76, high: .54 }[m.dens] || 1, ppl: o.ppl || 0, staff: 0, hp: 70, noP: 0, noW: 0, noS: 0, bad: 0, wait: o.grow >= 1 ? 0 : 24, icon: '', born: this.t }; b.time = 6 + m.h * .13;
    this.id = Math.max(this.id, b.id + 1); this.B.set(b.id, b); this.keys(b, (k) => (this.grid.get(k) || this.grid.set(k, new Set()).get(k)).add(b)); this.link(b); this.mark([b.x - 60, b.z - 60, b.x + 60, b.z + 60]); this.smear(b, 1); this.ev.push({ t: 'new', b }); this.lots = null; this.Gver = -1; return b;
  }
  take(b, why) { if (!this.B.has(b.id)) return; this.B.delete(b.id); this.keys(b, (k) => { const g = this.grid.get(k); if (g) g.delete(b); }); this.smear(b, -1); this.mark([b.x - 60, b.z - 60, b.x + 60, b.z + 60]); this.ev.push({ t: 'gone', b, why }); this.lots = null; this.Gver = -1; }
  link(b) { // the road in front of it
    let r = null, e = 3.5; for (const s of this.net.inBox(b.fx - 2, b.fz - 2, b.fx + 2, b.fz + 2)) { if (!TYPES[s.type].zone || s.high || s.bridge) continue; const q = this.net.nearest(b.fx, b.fz, 40, (o) => o === s), d = q && Math.abs(q.d - TYPES[s.type].hw) + (s.id === b.seg ? -.2 : 0); if (q && d < e) { e = d; r = q; } } b.seg = r ? r.seg.id : 0; b.at = r ? r.s : 0; b.side = r ? r.side : 0; return !!r;
  }
  mark(box) { for (const s of this.net.inBox(...box)) { if (!s.cols) continue; for (let k = 0; k < s.ok.length; k++) { if (!s.ok[k]) continue; const c = this.net.cell(s, k); if (c.x < box[0] || c.x > box[2] || c.z < box[1] || c.z > box[3]) continue; const b = this.on(c.x, c.z, .6); s.used[k] = b ? b.id : 0; } } }
  // soft maps: dirty air, nice places, where people live
  splat(f, x, z, r, v) { const i0 = Math.floor((x - r) / FS + F / 2), i1 = Math.ceil((x + r) / FS + F / 2), j0 = Math.floor((z - r) / FS + F / 2), j1 = Math.ceil((z + r) / FS + F / 2); for (let j = Math.max(0, j0); j <= Math.min(F - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(F - 1, i1); i++) { const d = Math.hypot((i + .5 - F / 2) * FS - x, (j + .5 - F / 2) * FS - z) / r; if (d < 1) f[j * F + i] += v * (1 - d * d); } }
  smear(b, k) { const p = PLACE[b.model], f = this.field; if (b.kind === 'factory') this.splat(f.dirt, b.x, b.z, 105, .5 * k); if (p && p.dirt) this.splat(f.dirt, b.x, b.z, p.far, p.dirt * k); if (p && p.joy) this.splat(f.joy, b.x, b.z, p.far, p.joy * k); if (b.kind === 'home') this.splat(f.folk, b.x, b.z, 220, b.cap * k); this.airVer = (this.airVer || 0) + 1; }
  read(f, x, z) { const u = clamp(x / FS + F / 2 - .5, 0, F - 1.001), v = clamp(z / FS + F / 2 - .5, 0, F - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * F + i; return (f[o] * (1 - a) + f[o + 1] * a) * (1 - b) + (f[o + F] * (1 - a) + f[o + F + 1] * a) * b; }
  // ---- roads
  blocked(P) { // what stands in the way of a new road: houses go, things you placed stay
    const hw = TYPES[P.type].hw, hit = new Set(); for (const g of P.pieces) for (let i = 0; i <= g.w.n; i++) { const x = g.w.X[i], z = g.w.Z[i]; for (const b of this.around(x, z, hw + 4)) { const [u, v] = this.local(b, x, z); if (Math.abs(u) < b.w * 4 + hw - .8 && Math.abs(v) < b.d * 4 + hw - .8) { if (!b.zn) return { why: 'The ' + PLACE[b.model].name.toLowerCase() + ' is in the way' }; hit.add(b); } } } return { hit: [...hit] };
  }
  road(S, C, E, type) { return this.net.plan(S, C, E, type, (P) => this.blocked(P)); }
  pay(n) { if (this.free) return true; if (this.money < n) return false; this.money -= n; return true; }
  build(P) { if (!P.ok || !this.pay(P.cost)) return null; for (const b of P.hit) this.take(b, 'road'); const r = this.net.build(P); for (const s of r.made) s.paid = [P.cost * s.len / P.len, this.t]; this.roadsChanged(r.box); this.ev.push({ t: 'road', box: r.box, cost: P.cost }); return r; }
  roadsChanged(box) { const b2 = [box[0] - 70, box[1] - 70, box[2] + 70, box[3] + 70]; for (const b of [...this.around((box[0] + box[2]) / 2, (box[1] + box[3]) / 2, Math.max(box[2] - box[0], box[3] - box[1]) / 2 + 70)]) { const ok = this.link(b); if (!ok && b.zn) this.take(b, 'road'); } this.mark(b2); this.lots = null; this.Gver = -1; }
  unroad(s) { if (s.lock) return null; const back = this.back(s.paid, s.len * TYPES[s.type].cost), box = this.net.remove(s); this.money += back; this.roadsChanged(box); this.ev.push({ t: 'road', box, cost: -back }); return back; }
  back(paid, full) { return this.free ? 0 : Math.round(paid && this.t - paid[1] < 60 ? paid[0] : full * .3); }   // all of the money within a minute, later a third
  // ---- things you place by hand
  spot(id, x, z) {
    const m = this.M[id], p = PLACE[id], o = { ok: false, why: '', id, x, z, a: 0, y: Math.max(0, this.land.y(x, z)), w: m.w, d: m.d, hit: [], cost: p.cost, far: p.far || 0 }, no = (w) => { o.why = w; return o; }; const r = this.net.nearest(x, z, 26 + m.d * 8, (s) => TYPES[s.type].zone && !s.high && !s.bridge && s.len > 12); if (!r) return no('Put it next to a road');
    const s = r.seg, n0 = this.net.nodes.get(s.a), n1 = this.net.nodes.get(s.b), lo = (n0.kind === 2 || n0.kind === 1 ? s.ca - 6 : 0) + m.w * 4, hi = s.len - (n1.kind === 2 || n1.kind === 1 ? s.cb - 6 : 0) - m.w * 4, at = lo > hi ? s.len / 2 : clamp(s.ph + Math.round((r.s - s.ph - m.w * 4) / 8) * 8 + m.w * 4, lo, hi); Object.assign(o, this.lot(s, r.side, at, m.w, m.d), { seg: s.id, at, side: r.side }); return this.check(o, no, m, p);
  }
  check(o, no, m, p) {
    let wet = 1e9, lo = 99, hi = -99; for (const u of [-.5, 0, .5]) for (const v of [-.5, 0, .5]) { const [x, z] = this.world(o, u * m.w * 8, v * m.d * 8); if (Math.max(Math.abs(x), Math.abs(z)) > HALF - 2) return no('That is the edge of the map'); const y = this.land.y(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); wet = Math.min(wet, toRiver(x, z)); if (this.land.y0(x, z) < .9 || toRiver(x, z) < 1) return no('Not in the water'); }
    if (p.river && wet > 64) return no('Put it by the river'); if (hi - lo > 9) return no('Too steep here'); const R = Math.hypot(m.w, m.d) * 4; for (const s of this.net.inBox(o.x - R - 20, o.z - R - 20, o.x + R + 20, o.z + R + 20)) { const hw = TYPES[s.type].hw; for (let i = 0; i <= s.n; i++) { const [u, v] = this.local(o, s.X[i], s.Z[i]); if (Math.abs(u) < m.w * 4 + hw - 1 && Math.abs(v) < m.d * 4 + hw - 1) return no('A road is in the way'); } }
    for (const b of this.around(o.x, o.z, R)) if (this.over(o, b, .6)) { if (!b.zn) return no('The ' + PLACE[b.model].name.toLowerCase() + ' is in the way'); o.hit.push(b); } if (p.river) for (const b of this.B.values()) { if (drinks(o.id) && soils(b.model) && foul(b, o)) o.warn = 'Dirty water here. Go up the river'; if (soils(o.id) && drinks(b.model) && foul(o, b)) o.warn = 'Your pump would drink this. Go down the river'; } o.ok = true; if (!this.free && this.money < o.cost) return no('You need $' + o.cost.toLocaleString('en-US')) && ((o.ok = false), o); return o;
  }
  spots(id, x, z, n = 3) { // good places by the river, the nearest first. Clean water comes from above, waste goes in below
    const o = [], gate = this.groupOf(this.gateSeg()); if (!gate) return o; for (const s of this.net.segs.values()) { if (!TYPES[s.type].zone || s.high || s.bridge || this.G.get(s.id) !== gate) continue; for (let a = 12; a < s.len; a += 16) { const q = this.net.at(s, a); if (toRiver(q.x, q.z) > 100) continue; for (const k of [-24, 24]) { const S = this.spot(id, q.x - q.dz * k, q.z + q.dx * k); if (S.ok || S.why.startsWith('You need')) o.push([Math.hypot(S.x - x, S.z - z) + (drinks(id) ? 2 : soils(id) ? -2 : 0) * S.z + (S.warn ? 1e4 : 0) + S.hit.length * 60, S]); } } }
    const r = []; for (const [, S] of o.sort((a, b) => a[0] - b[0])) { if (r.every((q) => Math.hypot(q.x - S.x, q.z - S.z) > 50)) r.push(S); if (r.length >= n) break; } return r;
  }
  place(o) { if (!o.ok || !this.pay(o.cost)) return null; for (const b of o.hit) this.take(b, 'place'); const b = this.put(o.id, o, 0); b.paid = [o.cost, this.t]; b.time = 2.5 + b.h * .02; return b; }
  raze(b) { const back = b.zn ? 0 : this.back(b.paid, PLACE[b.model].cost); this.money += back; this.take(b, 'raze'); return back; }
  // ---- zones
  plot(x, z) { for (const s of this.net.inBox(x - 1, z - 1, x + 1, z + 1)) { if (!s.cols) continue; const r = this.net.nearest(x, z, 60, (q) => q === s); if (!r) continue; const c = Math.floor((r.s - s.ph) / 8), w = Math.floor((r.d - TYPES[s.type].hw) / 8); if (c < 0 || c >= s.cols || w < 0 || w >= ROWS) continue; const k = r.side * s.cols * ROWS + c * ROWS + w; if (s.ok[k]) return [s, k, r.side]; } return null; }
  strip(s, side) { const o = []; for (let k = side * s.cols * ROWS, e = k + s.cols * ROWS; k < e; k++) if (s.ok[k]) o.push([s, k]); return o; }   // one side of a street
  brush(x, z, r) { const o = []; for (const s of this.net.inBox(x - r, z - r, x + r, z + r)) if (s.cols) for (let k = 0; k < s.ok.length; k++) if (s.ok[k]) { const c = this.net.cell(s, k); if (Math.hypot(c.x - x, c.z - z) < r) o.push([s, k]); } return o; }
  paint(L, zn) { let n = 0; for (const [s, k] of L) if (s.zone[k] !== zn) { s.zone[k] = zn; n++; } if (n) { this.lots = null; this.zoneVer = (this.zoneVer || 0) + 1; } return n; }
  // ---- growing
  find() { // all stretches along the roads where something new could stand
    const o = []; const gate = this.groupOf(this.gateSeg()); for (const s of this.net.segs.values()) { if (!s.cols || !gate || this.G.get(s.id) !== gate) continue; for (let side = 0; side < 2; side++) { let run = null; for (let c = 0; c < s.cols; c++) { const k = (side * s.cols + c) * ROWS, z = s.zone[k], u = s.used[k], b = u ? this.B.get(u) : null, ok = s.ok[k] && z && (!b || b.zn && b.zn !== z); if (ok && run && run.z === z) run.c1 = c + 1; else { run = ok ? { s, side, z, c0: c, c1: c + 1 } : null; if (run) o.push(run); } } } } return this.lots = o;
  }
  fits(r, c, m) { const old = new Set(); for (let i = 0; i < m.w; i++) for (let j = 0; j < Math.min(ROWS, m.d); j++) { const k = (r.side * r.s.cols + c + i) * ROWS + j, s = r.s; if (!s.ok[k] || s.zone[k] && s.zone[k] !== r.z) return null; const u = s.used[k]; if (u) { const b = this.B.get(u); if (!b) continue; if (!b.zn || b.zn === r.z) return null; old.add(b); } } return old; }
  growOne(kind) {
    const L = (this.lots || this.find()).filter((r) => ZONES[r.z][0] === kind && r.c1 - r.c0 >= 2); if (!L.length) return false; const R = this.R, need = this.need[kind]; let best = null, bs = -1e9;
    for (let t = 0; t < 7; t++) {
      const r = R.pick(L), n = r.c1 - r.c0, P = this.pool[r.z].filter((m) => m.w <= n && (this.free || this.best >= (TALL[m.id] || 0)) && (kind === 'home' ? m.homes : m.jobs) < Math.max(need * 2.4, kind === 'home' ? 2.5 : 20)); if (!P.length) continue; let w = P.map((m) => (RARE[m.id] || 1) * (this.last === m.id ? .3 : 1)), q = R() * w.reduce((a, b) => a + b, 0), i = 0; while (i < P.length - 1 && (q -= w[i]) > 0) i++; const m = P[i], left = R() < .5 === !!(n - m.w), c = left ? r.c0 : r.c1 - m.w, old = this.fits(r, c, m); if (!old) continue;
      const l = this.lot(r.s, r.side, r.s.ph + (c + m.w / 2) * 8, m.w, m.d); let bad = false; for (const b of this.around(l.x, l.z, Math.hypot(m.w, m.d) * 4)) if (!old.has(b) && this.over(l, b, 1.1)) { bad = true; break; } if (bad) continue; const f = this.field, dirt = this.read(f.dirt, l.x, l.z), joy = this.read(f.joy, l.x, l.z), folk = this.read(f.folk, l.x, l.z), s = R() * 22 + (kind === 'home' ? joy - dirt * 40 : kind === 'shop' ? Math.min(20, folk * .1) + joy * .4 : kind === 'office' ? joy * .6 + Math.min(12, folk * .03) : dirt * 20) - old.size * 3; if (s > bs) { bs = s; best = [m, l, r.z, old]; }
    }
    if (!best) return false; const [m, l, z, old] = best; for (const b of old) this.take(b, 'new'); this.last = m.id; this.put(m.id, l, z); return true;
  }
  // ---- who hangs together by roads
  gateSeg() { const n = this.net.nodes.get(this.net.gate); return n && n.segs.length ? n.segs[0] : 0; }
  groupOf(id) { if (this.Gver !== this.net.ver) { this.G = this.net.groups(); this.Gver = this.net.ver; } return this.G.get(id) || 0; }
  count() { // once a second: who has power, water, work, and is happy
    const S = { homes: 0, people: 0, cap: 0, jobs: 0, shop: 0, office: 0, factory: 0, staff: 0, power: 0, powerUse: 0, water: 0, waterUse: 0, sewage: 0, sewageUse: 0, built: 0, in: { home: 0, shop: 0, office: 0, factory: 0 }, out: { roads: 0, things: 0 } }, gate = this.groupOf(this.gateSeg()), g = new Map(), at = (id) => g.get(id) || g.set(id, { p: 0, w: 0, s: 0, d: 0 }).get(id), drains = [], dt = 1;
    for (const b of this.B.values()) { const p = PLACE[b.model]; b.g = b.seg ? this.groupOf(b.seg) : 0; if (soils(b.model) && b.grow >= 1) drains.push(b); if (p) { S.out.things += p.up; if (b.grow >= 1 && b.g) { const k = at(b.g); k.p += p.power || 0; k.s += p.sewage || 0; } } }
    for (const b of this.B.values()) { const p = PLACE[b.model]; if (!p || !p.water || b.grow < 1 || !b.g) continue; const k = at(b.g); k.w += p.water; b.dirty = drinks(b.model) && drains.some((d) => foul(d, b)) ? 1 : 0; if (b.dirty) k.d += p.water; }
    for (const k of g.values()) { S.power += k.p; S.water += k.w; S.sewage += k.s; k.foul = k.w ? k.d / k.w : 0; k.ss = k.s; } let W = 0;
    for (const b of this.B.values()) if (b.zn && b.grow >= 1) { S.jobs += b.jobs; S[b.kind] !== undefined && (S[b.kind] += b.jobs); W += b.ppl * .5; } else if (b.zn) { S.jobs += b.jobs; if (S[b.kind] !== undefined) S[b.kind] += b.jobs; }
    const open = [...this.B.values()].reduce((a, b) => a + (b.zn && b.grow >= 1 ? b.jobs : 0), 0), work = open ? Math.min(1, W / open) : 1, idle = W > 10 ? clamp(1 - open / W, 0, 1) : 0, buy = S.shop ? clamp(this.people * .2 / S.shop, 0, 1) : 1; S.work = work; S.idle = idle; S.buy = buy;
    for (const b of this.B.values()) {
      S.cap += b.cap; S.homes += b.homes; if (!b.zn) { b.icon = b.seg ? b.dirty ? 'foul' : '' : 'road'; continue; } S.built++; if (b.grow < 1) { b.icon = ''; continue; }
      const u = USE[b.kind], big = b.homes > 60 ? .7 : b.homes > 5 ? .85 : 1, units = b.homes * u[0] * big + b.jobs * (b.kind === 'home' ? .3 : u[0]), wet = b.homes * u[1] * big + b.jobs * (b.kind === 'home' ? .2 : u[1]), k = at(b.g); S.powerUse += units; S.waterUse += wet; S.sewageUse += wet; const P = b.g && k.p >= units, Q = b.g && k.w >= wet, E = b.g && k.s >= wet; if (P) k.p -= units; if (Q) k.w -= wet; if (E) k.s -= wet;
      b.noP = P ? 0 : b.noP + dt; b.noW = Q ? 0 : b.noW + dt; b.noS = E ? 0 : b.noS + dt; b.foul = Q && k.foul > b.seed ? 1 : 0; b.dirt = this.read(this.field.dirt, b.x, b.z); b.joy = this.read(this.field.joy, b.x, b.z); const seg = this.net.segs.get(b.seg), jam = seg ? seg.jam || 0 : 0;
      let h = 66 + Math.min(26, b.joy) - (b.noP > 5 ? 28 : 0) - (b.noW > 5 ? 28 : 0) - (b.noS > 5 ? 18 : 0) - (b.foul ? 24 : 0) - jam * 14; if (b.kind === 'home') h += (idle > .12 ? -idle * 34 : 5) - clamp(b.dirt * 62 - 6, 0, 46); b.hp += (clamp(h, 0, 100) - b.hp) * .09; b.bad = b.hp < 26 ? b.bad + dt : Math.max(0, b.bad - 2);
      b.icon = !b.seg ? 'road' : b.noP > 5 ? 'power' : b.noW > 5 ? 'water' : b.noS > 5 ? 'waste' : b.foul ? 'foul' : b.kind === 'home' && b.dirt > .55 && b.hp < 48 ? 'air' : b.kind !== 'home' && work < .42 && b.seed > work + .25 ? 'staff' : b.kind === 'shop' && buy < .4 && b.seed > buy + .3 ? 'buyers' : '';
      if (b.cap) { // people move in and out
        const way = b.g === gate && gate, room = this.target - this.people; if (b.bad > 25 || !way && b.ppl) b.ppl = Math.max(0, b.ppl - Math.max(1, b.cap / 22)); else if (way && room > 0 && b.ppl < b.cap && b.hp > 34) { if (b.wait > 0) { if (b.wait === 24) this.ev.push({ t: 'move', b }); b.wait--; } if (b.wait <= 0) b.ppl = Math.min(b.cap, b.ppl + Math.max(1, b.cap / (5 + b.cap * .07) * (.5 + this.R()))); } S.people += b.ppl;
        S.in.home += b.ppl * TAX.home * b.tax * (.6 + b.hp / 180);
      }
      if (b.jobs) { const s = b.jobs * work * (b.noP > 5 || b.noW > 20 ? .3 : 1); b.staff += (s - b.staff) * .25; S.staff += b.staff; S.in[b.kind === 'home' ? 'shop' : b.kind] += b.staff * b.tax * TAX[b.kind === 'home' ? 'shop' : b.kind] * (b.kind === 'shop' ? .35 + .65 * buy : 1); }
    }
    for (const s of this.net.segs.values()) S.out.roads += s.len * TYPES[s.type].up * 1.6; let mood = 0; for (const b of this.B.values()) if (b.ppl) mood += b.ppl * b.hp; this.people = Math.round(S.people); this.mood = S.people > 4 ? mood / S.people / 100 : .7; this.best = Math.max(this.best, this.people); this.shops = S.shop; S.net = S.in.home + S.in.shop + S.in.office + S.in.factory - S.out.roads - S.out.things; S.gate = gate; this.sum = S; this.needs(S);
    while (MILES[this.mile + 1] && this.people >= MILES[this.mile + 1].at) { const m = MILES[++this.mile]; if (!this.free) this.money += m.cash; this.ev.push({ t: 'mile', m, n: this.mile }); }
    if (!this.free && this.money < -3000 && this.t - this.help > 240) { this.help = this.t; this.money += 20000; this.ev.push({ t: 'bank' }); }
  }
  needs(S) { // what the town wants more of
    const P = this.people, off = this.has('z7'), mood = clamp(.52 + this.mood * .68, .45, 1.14), jobsAll = S.jobs; this.target = (150 + 2.2 * jobsAll) * mood; const home = (this.target - S.cap) / PER, shop = 7 + P * .175 - S.shop, all = 12 + P * .37, o = off ? .55 : 0, office = all * o - S.office, factory = all * (1 - o) - S.factory + Math.max(0, office) * .45; this.need = { home, shop, office: off ? office : 0, factory };
    const w = { home: home / (16 + S.homes * .12), shop: shop / (10 + S.shop * .14), office: off ? office / (60 + S.office * .14) : 0, factory: factory / (24 + S.factory * .14) }; for (const k of KINDS) this.want[k] += (clamp(w[k], 0, 1) - this.want[k]) * .35;
  }
  // ---- time
  step(dt) { // dt: seconds, with the speed already in it
    this.t += dt; this.hour += dt / HOUR; while (this.hour >= 24) { this.hour -= 24; this.day++; } if (!this.free) this.money += this.sum.net * dt / HOUR; this.acc += dt; while (this.acc >= 1) { this.acc -= 1; this.count(); }
    for (const b of this.B.values()) if (b.grow < 1) { b.grow = Math.min(1, b.grow + dt / b.time); if (b.grow >= 1) this.ev.push({ t: 'done', b }); }
    this.growIn -= dt; if (this.growIn <= 0 && this.need) { this.growIn = Math.max(.22, 1.5 / (1 + this.people / 500)) / this.pace; const K = KINDS.filter((k) => this.need[k] > (k === 'home' ? .6 : 4)), w = K.map((k) => .15 + this.want[k]); let q = this.R() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < K.length; i++) { q -= w[i]; if (q <= 0) { if (!this.growOne(K[i])) for (const k of K) if (k !== K[i] && this.growOne(k)) break; break; } } if (K.length) this.needs(this.quick()); }
  }
  quick() { const S = this.sum; S.jobs = S.shop = S.office = S.factory = S.cap = S.homes = 0; for (const b of this.B.values()) if (b.zn) { S.jobs += b.jobs; if (b.kind !== 'home') S[b.kind] += b.jobs; S.cap += b.cap; S.homes += b.homes; } return S; }
  arrived(b) { if (this.B.has(b.id)) b.wait = Math.min(b.wait, 0); }
  // ---- save
  save() { return { v: 1, free: this.free ? 1 : 0, money: Math.round(this.money), hour: +this.hour.toFixed(2), day: this.day, t: Math.round(this.t), mile: this.mile, best: this.best, id: this.id, net: this.net.save(), b: [...this.B.values()].map((b) => [b.id, b.model, +b.x.toFixed(2), +b.z.toFixed(2), +b.y.toFixed(2), +b.a.toFixed(4), b.zn, Math.round(b.ppl), +b.grow.toFixed(2), +b.seed.toFixed(4), +b.fx.toFixed(2), +b.fz.toFixed(2), Math.round(b.hp)]) }; }
  load(o) {
    this.free = !!o.free; this.money = o.money; this.hour = o.hour; this.day = o.day; this.t = o.t; this.mile = o.mile; this.best = o.best; this.help = o.t; this.net.load(o.net); this.net.gate = this.net.gate || 0; for (const [id, model, x, z, y, a, zn, ppl, grow, seed, fx, fz, hp] of o.b) { if (!this.M[model]) continue; const b = this.put(model, { x, z, y, a, fx, fz }, zn, { id, ppl, grow, seed }); b.hp = hp; if (ppl) b.wait = 0; } this.id = Math.max(this.id, o.id); this.ev.length = 0; this.count(); this.mark([-1200, -1200, 1200, 1200]);
  }
}
