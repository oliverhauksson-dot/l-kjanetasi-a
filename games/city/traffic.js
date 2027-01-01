/* Jurtu City: cars that find their own way. Every car has somebody in it who lives in a house of the town and wants to get somewhere.
   They keep their distance, wait at crossings, stop at red lights and park at the kerb. No pictures in here. */
import { clamp, hash, rng } from './math.js?1';
import { TYPES, gates } from './net.js?1';
export const CARS = [['sedan', 4.7], ['suv', 4.8], ['hatch', 4], ['taxi', 4.8], ['van', 5.5], ['truck', 7.7], ['bus', 12]];
const SLOT = 6.6, smooth = (t) => t * t * (3 - 2 * t);
export class Traffic {
  constructor(net, town, max = 200) { this.net = net; this.town = town; this.max = max; this.cars = []; this.Q = new Map(); this.N = new Map(); this.K = new Map(); this.X = new Map(); this.P = new Map(); this.id = 1; this.clock = 0; this.R = rng(11); this.ver = net.ver; this.next = 0; this.tick = 0; this.parkVer = 0; this.todo = []; this.hwy = gates(net); this.done = 0; this.lost = 0; }
  key(s, f, l) { return s.id * 8 + (f ? 4 : 0) + l; }
  q(s, f, l) { const k = this.key(s, f, l); let q = this.Q.get(k); if (!q) this.Q.set(k, q = []); return q; }
  from(s, f) { return f ? s.ca : s.cb; }
  end(s, f) { return s.len - (f ? s.cb : s.ca); }
  at(s, f, o, d) { const p = this.net.at(s, f ? d : s.len - d), k = f ? 1 : -1, dx = p.dx * k, dz = p.dz * k; return { x: p.x - dz * o, z: p.z + dx * o, y: p.y, dx, dz }; }
  // ---- the way over a crossing, from lane to lane
  link(a, af, al, b, bf, bl) {
    const k = this.key(a, af, al) + '>' + this.key(b, bf, bl); let c = this.K.get(k); if (c) return c; const p = this.at(a, af, TYPES[a.type].lanes[al], this.end(a, af)), q = this.at(b, bf, TYPES[b.type].lanes[bl], this.from(b, bf)), D = Math.hypot(q.x - p.x, q.z - p.z), h = D * .39, n = 10, X = [], Y = [], Z = [], L = [0];
    for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t, A = u * u * u, B = 3 * u * u * t, C = 3 * u * t * t, E = t * t * t; X.push(A * p.x + B * (p.x + p.dx * h) + C * (q.x - q.dx * h) + E * q.x); Z.push(A * p.z + B * (p.z + p.dz * h) + C * (q.z - q.dz * h) + E * q.z); Y.push(p.y + (q.y - p.y) * t); if (i) L.push(L[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1])); }
    const r = -p.dz * q.dx + p.dx * q.dz; c = { k, from: this.key(a, af, al), to: this.key(b, bf, bl), X, Y, Z, L, len: Math.max(.5, L[n]), turn: r > .35 ? 1 : r < -.35 ? -1 : 0, v: Math.abs(r) > .35 ? clamp(D * .42, 4, 8) : 12 }; this.K.set(k, c); return c;
  }
  clash(a, b) { if (a === b || a.from === b.from) return false; if (a.to === b.to) return true; const k = a.k < b.k ? a.k + '|' + b.k : b.k + '|' + a.k; let r = this.X.get(k); if (r === undefined) { r = false; for (let i = 0; i < a.X.length && !r; i++) for (let j = 0; j < b.X.length; j++) if (Math.hypot(a.X[i] - b.X[j], a.Z[i] - b.Z[j]) < 2.5) { r = true; break; } this.X.set(k, r); } return r; }
  node(id) { let n = this.N.get(id); if (!n) this.N.set(id, n = { in: [], wait: [] }); return n; }
  // traffic lights: the two roads of a crossing take turns. 0 green, 1 yellow, 2 red
  light(n, seg) { if (!n.lights || !n.legs) return 0; if (n.axis === undefined || n.axisN !== n.legs.length) { n.axis = n.legs[0].a; n.axisN = n.legs.length; } const l = n.legs.find((q) => q.s.id === seg); if (!l) return 0; const g = Math.abs(Math.cos(l.a - n.axis)) > .7 ? 0 : 1, t = (this.clock + n.id * 7.3) % 28, u = g ? (t + 14) % 28 : t; return u < 10.5 ? 0 : u < 12.5 ? 1 : 2; }
  // ---- cars come and go
  car(o) { const c = { id: this.id++, k: 0, L: 4.7, col: this.R(), s: null, f: 1, l: 0, d: 0, v: 0, st: 0, path: null, i: 0, link: null, e: 0, ok: false, still: 0, side: 0, hold: 0, x: 0, y: 0, z: 0, a: 0, px: 0, brake: 0, stop: 1e9, to: null, from: null, why: '', seed: this.R(), ...o }; c.L = CARS[c.k][1]; return c; }
  laneFor(c, i) { // which lane to take on piece i of the way, so that the next turn works
    const [s, f] = c.path[i], n = TYPES[s.type].lanes.length; if (n < 2) return 0; if (i === c.path.length - 1) return TYPES[s.type].one ? (c.seed * n) | 0 : n - 1; const [b, bf] = c.path[i + 1], e = f ? s.n : 0, g = bf ? 0 : b.n, k = f ? 1 : -1, m = bf ? 1 : -1, ax = s.DX[e] * k, az = s.DZ[e] * k, r = -az * b.DX[g] * m + ax * b.DZ[g] * m; if (TYPES[s.type].one) return r > .2 || b.type === 'ramp' && r > -.1 ? 1 : TYPES[b.type].one && b.type !== 'ramp' ? (c.seed * 2) | 0 : 1; if (r > .35) return n - 1; if (r < -.35) return 0; const q0 = this.q(s, f, 0).length, q1 = this.q(s, f, n - 1).length; return q0 === q1 ? (c.seed * n) | 0 : q0 < q1 ? 0 : n - 1;
  }
  put(c, d) { // into its lane at a place, if there is room
    const q = this.q(c.s, c.f, c.l); let i = 0; while (i < q.length && q[i].d > d) i++; const a = q[i - 1], b = q[i]; if (a && a.d - a.L / 2 - d < c.L / 2 + 2 || b && d - c.L / 2 - b.d < b.L / 2 + 3 + b.v * 1.1) return false; c.d = d; q.splice(i, 0, c); this.cars.push(c); this.pose(c); return true;
  }
  goal(c) { // where the car stops on its last piece
    const [s, f] = c.path[c.path.length - 1]; if (!c.to) { c.goal = s.len; return; } const d = f ? c.to.at : s.len - c.to.at, big = c.k > 3, lo = this.from(s, f) + 9, hi = this.end(s, f) - 10; c.slot = -1; if (TYPES[s.type].park && hi > lo) { const P = this.slots(s, f); let b = -1, bd = 60; for (let i = 0; i < P.length; i++) { const e = Math.abs(this.slotAt(s, f, i) - d); if (!P[i] && e < bd) { bd = e; b = i; } } if (b >= 0) { c.slot = b; if (!big) P[b] = { by: c.id }; c.goal = this.slotAt(s, f, b); return; } } c.goal = clamp(d, Math.min(lo, s.len / 2), Math.max(hi, s.len / 2));
  }
  slotAt(s, f, i) { return this.from(s, f) + 11 + (i + .5) * SLOT; }
  slots(s, f) { const k = s.id * 2 + (f ? 1 : 0); let P = this.P.get(k); if (!P) { const n = TYPES[s.type].park && !s.bridge && !s.high && !s.lock ? Math.max(0, Math.floor((this.end(s, f) - this.from(s, f) - 22) / SLOT)) : 0; this.P.set(k, P = new Array(n).fill(null)); } return P; }
  free(c) { if (c.slot >= 0 && c.path) { const [s, f] = c.path[c.path.length - 1], P = this.P.get(s.id * 2 + (f ? 1 : 0)); if (P && P[c.slot] && P[c.slot].by === c.id) P[c.slot] = null; } c.slot = -1; }
  kill(c) { c.gone = 1; this.free(c); if (c.s) { const q = this.Q.get(this.key(c.s, c.f, c.l)); if (q) { const i = q.indexOf(c); if (i >= 0) q.splice(i, 1); } } if (c.at) { const n = this.N.get(c.at); if (n) n.in = n.in.filter((e) => e !== c); } const i = this.cars.indexOf(c); if (i >= 0) { this.cars[i] = this.cars[this.cars.length - 1]; this.cars.pop(); } }
  // a drive from one house to another, or from the highway (from = null), or to it (to = null)
  trip(from, to, k, why, who) {
    const net = this.net, [I, O] = this.hwy; let s, d, path; if (from) { s = net.segs.get(from.seg); d = from.at; } else { s = this.R.pick(I); d = 1; } const e = to ? net.segs.get(to.seg) : this.R.pick(O); if (!s || !e || s === e) return null; path = net.route(s, d, e, to ? to.at : e.len, true); if (!path || path.length < 1) return null; const c = this.car({ k, path, to, from, why, who }); [c.s, c.f] = path[0]; c.l = this.laneFor(c, 0); let at = c.f ? d : s.len - d;
    if (from) { const n = TYPES[s.type].lanes.length; c.l = n - 1; at = clamp(at, this.from(s, c.f) + 4, Math.max(this.from(s, c.f) + 5, this.end(s, c.f) - 14)); c.side = k < 4 ? 1 : .6; if (k < 4) { const P = this.slots(s, c.f); let b = -1, bd = 50; for (let i = 0; i < P.length; i++) if (P[i] && P[i].k !== undefined) { const q = Math.abs(this.slotAt(s, c.f, i) - at); if (q < bd) { bd = q; b = i; } } if (b >= 0) { at = this.slotAt(s, c.f, b); if (!this.put(c, at)) return null; c.k = P[b].k; c.col = P[b].col; c.L = CARS[c.k][1]; P[b] = null; this.parkVer++; this.goal(c); return c; } } }
    else { c.v = 20; at = 2 + this.R() * 3; } if (!this.put(c, at)) return null; this.goal(c); return c;
  }
  // ---- who wants to go where
  busy(h) { const g = (m, w) => Math.exp(-((h - m) * (h - m)) / w); return .22 + .8 * g(8, 3.2) + .55 * g(13, 9) + .85 * g(17.6, 5) + .25 * g(21, 5); }
  plan(dt) {
    const T = this.town; while (T.moves && T.moves.length && this.cars.length < this.max + 12) { const b = T.moves[0]; if (!T.B.has(b.id) || !b.seg) { T.moves.shift(); continue; } const c = this.trip(null, b, this.R() < .5 ? 4 : this.R() < .5 ? 1 : 5, 'move'); if (c) { T.moves.shift(); c.move = b; } else { if (b.seg && this.R() < .05) T.moves.shift(); break; } }
    this.next -= dt; if (this.next > 0) return; const people = T.people, want = Math.min(this.max, 9 + (people ? 3 + Math.pow(people, .78) * .36 : 0) * this.busy(T.hour)); this.next = this.cars.length < want * .6 ? .12 : .35; if (this.cars.length >= want) return; if (!this.lists || this.clock - this.listAt > 2) this.list(); const L = this.lists, R = this.R, r = R(), h = T.hour; if (r < .2 || !L.home.length) { const k = R() < .25 ? 5 : R() < .2 ? 4 : this.kind(); this.pass(k); return; }
    const home = R.pick(L.home), work = L.work.length ? R.pick(L.work) : null, shop = L.shop.length ? R.pick(L.shop) : null, fac = L.factory.length ? R.pick(L.factory) : null, am = h > 5 && h < 11, pm = h > 15 && h < 20; if (fac && r < .32) { const t = R() < .5 || !shop ? null : shop; R() < .5 ? this.trip(fac, t, 5, 'goods') : this.trip(t, fac, 5, 'goods'); return; } if (shop && r < .36) { this.trip(null, shop, 4, 'goods'); return; }
    if (work && (am || pm || R() < .3)) { const out = am || !pm && R() < .5; out ? this.trip(home, work, this.kind(), 'work') : this.trip(work, home, this.kind(), 'home'); return; } if (shop) { R() < .5 ? this.trip(home, shop, this.kind(), 'shop') : this.trip(shop, home, this.kind(), 'home'); return; } R() < .5 ? this.trip(home, null, this.kind(), 'out') : this.trip(null, home, this.kind(), 'home');
  }
  kind() { const r = this.R(); return r < .36 ? 0 : r < .62 ? 1 : r < .84 ? 2 : this.town.people > 400 && r < .95 ? 3 : 0; }
  pass(k) { const [I, O] = this.hwy, s = this.R.pick(I), o = O.find((e) => Math.abs(this.net.nodes.get(e.b).z - this.net.nodes.get(s.a).z) < 5); if (!o) return; const path = this.net.route(s, 0, o, o.len); if (!path) return; const c = this.car({ k, path, why: 'pass' }); [c.s, c.f] = path[0]; c.l = (c.seed * 2) | 0; c.v = 22; if (this.put(c, 2)) this.goal(c); }
  list() { const o = { home: [], work: [], shop: [], factory: [] }, gate = this.town.sum.gate; for (const b of this.town.B.values()) { if (b.grow < 1 || !b.seg || b.g !== gate) continue; const n = Math.min(5, 1 + Math.floor((b.cap || b.jobs) / 60)); for (let i = 0; i < n; i++) { if (b.ppl > 0) o.home.push(b); if (b.jobs && b.kind !== 'home' && b.zn) o.work.push(b); if (b.kind === 'shop') o.shop.push(b); if (b.kind === 'factory') o.factory.push(b); } if (b.model === 'coalplant') o.factory.push(b); } this.lists = o; this.listAt = this.clock; }
  // ---- after the player changed the roads
  sync() {
    if (this.ver === this.net.ver) return; this.ver = this.net.ver; this.K.clear(); this.X.clear(); const net = this.net; this.hwy = gates(net); const P = new Map(); for (const [k, v] of this.P) { const s = net.segs.get(k >> 1); if (s) { const n = Math.max(0, Math.floor((this.end(s, k & 1) - this.from(s, k & 1) - 22) / SLOT)); v.length = Math.min(v.length, n); while (v.length < n) v.push(null); P.set(k, v); } } this.P = P; this.parkVer++; for (const [id] of this.N) if (!net.nodes.has(id)) this.N.delete(id);
    const all = this.cars.slice(); this.cars.length = 0; this.Q.clear(); for (const n of this.N.values()) { n.in = []; n.wait = []; } for (const c of all) {
      let s = net.segs.get(c.s.id); if (s && c.st === 0 && c.path.slice(c.i).every(([q]) => net.segs.get(q.id) === q)) { const q = this.q(c.s, c.f, c.l); let i = 0; while (i < q.length && q[i].d > c.d) i++; q.splice(i, 0, c); this.cars.push(c); c.ok = false; c.at = 0; this.free(c); this.goal(c); continue; }
      const r = net.nearest(c.x, c.z, 14, (q) => !q.high || Math.abs(c.y - 14) < 4); if (!r) continue; const e = c.to ? net.segs.get(c.to.seg) : this.hwy[1][0], one = TYPES[r.seg.type].one; if (!e) continue; const path = net.route(r.seg, r.s, e, c.to ? c.to.at : e.len, true); if (!path) continue; this.free(c); Object.assign(c, { path, i: 0, s: path[0][0], f: path[0][1], st: 0, link: null, ok: false, at: 0 }); c.l = this.laneFor(c, 0); if (this.put(c, clamp(one || c.f ? r.s : r.seg.len - r.s, 0, r.seg.len))) this.goal(c);
    }
  }
  // ---- driving
  step(dt) {
    this.sync(); this.clock += dt; this.plan(dt); for (const c of this.cars) c.on = 0; const go = (c, v0, gap, vl) => { // gap: metres to what is in front, vl: how fast that is
      const b = 4.2, safe = Math.sqrt(Math.max(0, vl * vl + 2 * b * (gap - 1.6))), v = Math.min(v0, gap < 1.4 ? 0 : safe), a = v > c.v ? Math.min(v - c.v, (c.k > 3 ? 1.7 : 2.8) * dt) : Math.max(v - c.v, -8.5 * dt); c.brake = a < -.6 * dt || c.v < .3 ? 1 : 0; c.v = Math.max(0, c.v + a); c.still = c.v < .35 ? c.still + dt : 0; return Math.min(c.v * dt, Math.max(0, gap - .5)); };
    for (const [id, n] of this.N) { // cars on crossings
      n.in.sort((a, b) => b.e - a.e); for (const c of n.in.slice()) { if (c.st !== 1 || c.on) continue; c.on = 1; const [s, f] = c.path[c.i + 1], q = this.q(s, f, c.nl), t = q[q.length - 1]; let gap = 1e3, vl = 30; if (t) { gap = c.link.len - c.e + t.d - t.L / 2 - this.from(s, f) - c.L / 2; vl = t.v; } for (const o of n.in) if (o !== c && o.st === 1 && o.link.from === c.link.from && o.e > c.e) { const g = (o.link === c.link ? o.e - c.e : Math.hypot(o.x - c.x, o.z - c.z)) - (o.L + c.L) / 2; if (g < gap) { gap = g; vl = o.v; } } c.e += go(c, Math.min(TYPES[s.type].v, c.link.v), gap, vl); if (c.e >= c.link.len) { n.in = n.in.filter((o) => o !== c); c.i++; c.s = s; c.f = f; c.l = c.nl; c.d = this.from(s, f) + c.e - c.link.len; c.st = 0; c.link = null; c.ok = false; c.at = 0; q.push(c); } }
      n.wait.length = 0; void id;
    }
    for (const q of this.Q.values()) for (let j = 0; j < q.length; j++) { // cars in their lanes, the first one first
      const c = q[j]; if (c.on) continue; c.on = 1; const s = c.s, f = c.f, T = TYPES[s.type], last = c.i === c.path.length - 1, lead = q[j - 1], end = this.end(s, f); let gap = 1e3, vl = 30, v0 = T.v * (.9 + c.seed * .2) * (c.k > 3 ? .88 : 1); if (lead) { gap = lead.d - lead.L / 2 - c.d - c.L / 2; vl = lead.v; }
      if (last) { const g = c.goal - c.d; if (!c.to) { if (g < 2) { this.done++; this.kill(c); j--; continue; } } else { if (g < gap) { gap = Math.max(.0, g) + 1.55; vl = 0; } if (g < 16) { v0 = Math.min(v0, 2.2 + g * .38); c.side = Math.max(c.side, smooth(clamp(1 - g / 15, 0, 1))); } if (g < .7) { c.v = 0; c.hold += dt; if (c.hold > (c.k > 3 ? 5 : .5)) { this.land(c); j--; continue; } } } }
      else if (!lead || lead.d > end - 1) { // the crossing
        const room = end - c.d - c.L / 2; if (c.ok) { const [b, bf] = c.path[c.i + 1], k = this.q(b, bf, c.nl), t = k[k.length - 1]; if (t) { const g = end - c.d + c.link.len + t.d - t.L / 2 - this.from(b, bf) - c.L / 2; if (g < gap) { gap = g; vl = t.v; } } const n = this.node(c.at); for (const o of n.in) if (o.st === 1 && o.link.from === c.link.from) { const g = (o.link === c.link ? end - c.d + o.e : Math.hypot(o.x - c.x, o.z - c.z)) - (o.L + c.L) / 2; if (g < gap) { gap = g; vl = o.v; } } v0 = Math.min(v0, Math.sqrt(c.link.v * c.link.v + 2 * 2.2 * Math.max(0, end - c.d))); }
        else if (room < 6 + c.v * c.v / 7) { if (this.ask(c)) v0 = Math.min(v0, Math.sqrt(c.link.v * c.link.v + 5 * Math.max(0, room))); else if (room + 1.2 < gap) { gap = room + 1.2; vl = 0; } }
      }
      if (c.side > 0 && !(last && c.to && c.goal - c.d < 16)) c.side = Math.max(0, c.side - dt * .55); c.d += go(c, v0, gap, vl); if (!last && c.ok && c.d >= end) { q.splice(j, 1); j--; c.st = 1; c.e = c.d - end; } else if (c.still > (last ? 60 : 48)) { this.lost++; this.kill(c); j--; }
    }
    for (const c of this.cars) this.pose(c); this.tick += dt; if (this.tick > 1) { this.tick = 0; this.jams(); }
  }
  ask(c) { // may this car drive onto the crossing now?
    const [b, bf] = c.path[c.i + 1], s = c.s, id = c.f ? s.b : s.a, N = this.net.nodes.get(id), n = this.node(id); if (!c.link || c.at !== id) { c.nl = this.laneFor(c, c.i + 1); c.link = this.link(s, c.f, c.l, b, bf, c.nl); c.at = id; c.since = this.clock; } const k = c.link, merge = N && N.legs && N.legs.length > 2 && N.legs.some((l) => l.t.one);
    if (N && N.lights && this.light(N, s.id) > 0) return false; const t = this.q(b, bf, c.nl), l = t[t.length - 1]; if (l && N && N.kind === 2 && !merge && l.d - l.L / 2 - this.from(b, bf) < c.L + 1.5 && l.v < 4) return false;
    for (const o of n.in) if (o !== c && o.link && this.clash(k, o.link)) return false; for (const o of n.wait) if (o !== c && !o.gone && o.link && o.since < c.since - .4 && this.clash(k, o.link)) return false;
    if (N && N.lights && k.turn < 0) for (const o of n.wait) if (o !== c && o.link && o.link.turn >= 0 && this.clash(k, o.link)) return false;   // who turns left lets the others go first
    c.ok = true; n.in.push(c); return true;
  }
  land(c) { const [s, f] = [c.s, c.f]; if (c.move) this.town.arrived(c.move); this.done++; const P = this.slots(s, f); if (c.slot >= 0 && c.k < 4 && P[c.slot] && P[c.slot].by === c.id) { P[c.slot] = { k: c.k, col: c.col, t: this.clock, b: c.to ? c.to.id : 0 }; c.slot = -1; this.parkVer++; } this.kill(c); }
  pose(c) { // where it is in the picture
    if (c.st === 1) { const k = c.link; let i = 0; while (i < 9 && k.L[i + 1] < c.e) i++; const t = clamp((c.e - k.L[i]) / Math.max(.01, k.L[i + 1] - k.L[i]), 0, 1); c.x = k.X[i] + (k.X[i + 1] - k.X[i]) * t; c.y = k.Y[i] + (k.Y[i + 1] - k.Y[i]) * t; c.z = k.Z[i] + (k.Z[i + 1] - k.Z[i]) * t; const g = (j) => Math.atan2(k.X[j + 1] - k.X[j], k.Z[j + 1] - k.Z[j]), a0 = g(Math.max(0, t < .5 ? i - 1 : i)), a1 = g(Math.min(9, t < .5 ? i : i + 1)), m = t < .5 ? t + .5 : t - .5; let da = a1 - a0; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI; c.a = a0 + da * m; c.up = 0; return; }
    const T = TYPES[c.s.type], o = T.lanes[c.l] + (T.park ? c.side * (T.park - T.lanes[T.lanes.length - 1]) : 0), p = this.at(c.s, c.f, o, clamp(c.d, 0, c.s.len)); c.x = p.x; c.y = p.y; c.z = p.z; c.a = Math.atan2(p.dx, p.dz) + (c.side > .01 && c.side < .99 ? (c.goal - c.d < 16 && c.to && c.i === c.path.length - 1 ? -1 : 1) * Math.sin(c.side * Math.PI) * .16 : 0); const i = clamp(Math.floor(c.d / c.s.len * c.s.n), 0, c.s.n - 1), j = c.f ? i : c.s.n - 1 - i; c.up = (c.s.Y[j + 1] - c.s.Y[j]) / (c.s.len / c.s.n) * (c.f ? 1 : -1);
  }
  jams() { const m = new Map(); for (const c of this.cars) { const s = c.s, v = TYPES[s.type].v; m.set(s.id, (m.get(s.id) || 0) + (c.v < v * .45 && c.hold === 0 ? c.L + 3 : 0)); } for (const s of this.net.segs.values()) { const T = TYPES[s.type], l = s.len * T.lanes.length * (T.one ? 1 : 2), w = clamp(((m.get(s.id) || 0) / l - .1) * 1.9, 0, 1); s.jam = (s.jam || 0) + (w - (s.jam || 0)) * .08; } }
}
