/* Ultimate Drift: the six places to drive (js/games/drift.js loads it after sim.js). Each map is made of roads (smooth
   curves with a width, walls and a height), open paved areas, solid boxes (buildings, containers, parked cars) and posts
   (pillars, lamps, trees). From those it builds a grid, so the physics can ask what is near a point and what the ground
   is like there. The 3D look (gfx.js) is built from the same data. Metres; x east, y south, z up. */
(() => {
  const UD = (typeof window !== 'undefined' ? window : globalThis).UD;
  const { TAU, clamp, wrap, seeded } = UD.util;
  const CELL = 16;

  // A smooth road through control points [x, y, z?]. Samples every 2 m with direction, side normal, curvature and distance.
  function spline(ctrl, closed, step = 2) {
    const n = ctrl.length, raw = [];
    const P = (i) => (closed ? ctrl[(i + n) % n] : ctrl[clamp(i, 0, n - 1)]);
    const last = closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
      const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      for (let t = 0; t < 1; t += 0.05) {
        const t2 = t * t, t3 = t2 * t, c = (k) => 0.5 * (2 * (p1[k] || 0) + (-(p0[k] || 0) + (p2[k] || 0)) * t + (2 * (p0[k] || 0) - 5 * (p1[k] || 0) + 4 * (p2[k] || 0) - (p3[k] || 0)) * t2 + (-(p0[k] || 0) + 3 * (p1[k] || 0) - 3 * (p2[k] || 0) + (p3[k] || 0)) * t3);
        raw.push([c(0), c(1), c(2)]);
      }
    }
    if (!closed) raw.push([...ctrl[n - 1]].concat([ctrl[n - 1][2] || 0]).slice(0, 3));
    const s = [raw[0]];
    let acc = 0;
    const m = closed ? raw.length : raw.length - 1;
    for (let i = 1; i <= m; i++) {
      const a = raw[i - 1], b = raw[i % raw.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let u = 0;
      while (acc + L - u >= step) { u += step - acc; acc = 0; const k = u / L; s.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]); }
      acc += L - u;
    }
    if (closed && Math.hypot(s[s.length - 1][0] - s[0][0], s[s.length - 1][1] - s[0][1]) < step * 0.6) s.pop();
    if (!closed) s.push(raw[raw.length - 1]);
    const N = s.length;
    const pts = s.map(([x, y, z], i) => {
      const a = s[closed ? (i - 1 + N) % N : Math.max(0, i - 1)], b = s[closed ? (i + 1) % N : Math.min(N - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / l, ty = (b[1] - a[1]) / l;
      return { x, y, z, tx, ty, nx: -ty, ny: tx, k: 0, s: i * step };
    });
    const K = 3;
    const rk = pts.map((p, i) => {
      const a = pts[closed ? (i - K + N) % N : Math.max(0, i - K)], b = pts[closed ? (i + K) % N : Math.min(N - 1, i + K)];
      const ds = closed ? 2 * K * step : Math.max(step, (Math.min(N - 1, i + K) - Math.max(0, i - K)) * step);
      return wrap(Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx)) / ds;
    });
    pts.forEach((p, i) => { let sum = 0, c = 0; for (let j = -4; j <= 4; j++) { const q = closed ? (i + j + N) % N : i + j; if (q >= 0 && q < N) { sum += rk[q]; c++; } } p.k = sum / c; });
    return { pts, N, closed, len: N * step, step };
  }
  UD.spline = spline;

  // Where along a road a point is: the nearest sample (searching near a hint index if given).
  UD.locate = (road, x, y, hint = -1, span = 30) => {
    let best = 0, bd = 1e18;
    const { pts, N, closed } = road;
    const from = hint < 0 ? 0 : hint - span, to = hint < 0 ? N : hint + span;
    for (let j = from; j < to; j++) {
      const i = closed ? ((j % N) + N) % N : clamp(j, 0, N - 1), p = pts[i], d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    const p = pts[best];
    return { i: best, d: Math.sqrt(bd), side: (x - p.x) * p.nx + (y - p.y) * p.ny, along: (x - p.x) * p.tx + (y - p.y) * p.ty };
  };

  /* ---------- Building a map from its parts ---------- */
  function make(def) {
    const m = Object.assign({ roads: [], areas: [], boxes: [], posts: [], walls: [], decor: [], lights: [], zones: [], secrets: [], lookouts: [], lanes: [], paved: false, offMu: 0.72, offDrag: 0.05 }, def);
    const segs = [], circles = [], grid = new Map();
    const cellOf = (x, y) => Math.floor(x / CELL) + ',' + Math.floor(y / CELL);
    const cellList = (k) => { let c = grid.get(k); if (!c) { c = { segs: [], circles: [], roads: [], areas: [] }; grid.set(k, c); } return c; };
    const addBox = (x0, y0, x1, y1, list, item, pad = 2) => {
      for (let gx = Math.floor((Math.min(x0, x1) - pad) / CELL); gx <= Math.floor((Math.max(x0, x1) + pad) / CELL); gx++)
        for (let gy = Math.floor((Math.min(y0, y1) - pad) / CELL); gy <= Math.floor((Math.max(y0, y1) + pad) / CELL); gy++) cellList(gx + ',' + gy)[list].push(item);
    };
    const seg = (x0, y0, x1, y1, kind, h = 1) => { const s = [x0, y0, x1, y1, kind, h]; segs.push(s); addBox(x0, y0, x1, y1, 'segs', s, 3); return s; };
    const circle = (x, y, r, kind) => { const c = [x, y, r, kind]; circles.push(c); addBox(x - r, y - r, x + r, y + r, 'circles', c, 3); return c; };
    m.seg = seg; m.circle = circle;

    // Roads: the surface, and walls along the sides where asked (skipping the given stretches).
    m.roads.forEach((rd, ri) => {
      const R = rd.sp || (rd.sp = spline(rd.ctrl, rd.closed, 2));
      rd.index = ri;
      const { pts, N } = R;
      for (let i = 0; i < (rd.closed ? N : N - 1); i++) {
        const a = pts[i], b = pts[(i + 1) % N], w = rd.w + 1;
        addBox(a.x - w, a.y - w, b.x + w, b.y + w, 'roads', { rd, i }, 0);
        addBox(a.x + w, a.y + w, b.x - w, b.y - w, 'roads', { rd, i }, 0);
      }
      for (const side of [-1, 1]) {
        const kind = side < 0 ? rd.wallL : rd.wallR;
        if (!kind || kind === 'none') continue;
        const off = rd.w + (rd.wallOff ?? 1), skip = (side < 0 ? rd.skipL : rd.skipR) || [];
        let prev = null;
        for (let i = 0; i <= (rd.closed ? N : N - 1); i += 2) {
          const p = pts[i % N];
          const skipHere = skip.some(([s0, s1]) => p.s >= s0 && p.s <= s1);
          const q = [p.x + p.nx * side * off, p.y + p.ny * side * off, p.z];
          if (prev && !skipHere) { const s = seg(prev[0], prev[1], q[0], q[1], kind, rd.wallH || 1); s.z0 = prev[2]; s.z1 = q[2]; s.side = side; s.road = rd; }
          prev = skipHere ? null : q;
        }
      }
    });
    // Open areas (rotated rectangles, or circles with r): paved ground.
    m.areas.forEach((a) => {
      const r = a.r || Math.hypot(a.w, a.d) / 2;
      addBox(a.x - r, a.y - r, a.x + r, a.y + r, 'areas', a, 0);
    });
    // Boxes: four walls each (buildings, containers, parked cars).
    m.boxes.forEach((b) => {
      const c = Math.cos(b.a || 0), s = Math.sin(b.a || 0), hw = b.w / 2, hd = b.d / 2;
      const P = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([u, v]) => [b.x + u * c - v * s, b.y + u * s + v * c]);
      if (b.open === undefined) for (let i = 0; i < 4; i++) seg(P[i][0], P[i][1], P[(i + 1) % 4][0], P[(i + 1) % 4][1], b.kind, b.h);
      else for (let i = 0; i < 4; i++) if (i !== b.open) seg(P[i][0], P[i][1], P[(i + 1) % 4][0], P[(i + 1) % 4][1], b.kind, b.h); // A hangar: one side open.
    });
    m.posts.forEach((p) => circle(p.x, p.y, p.r, p.kind));
    m.walls.forEach((w) => { const s = seg(w[0], w[1], w[2], w[3], w[4] || 'wall', w[5] || 1.2); s.z0 = s.z1 = w[6] || 0; });
    // Edges of the map: nothing drives out of it.
    if (m.bounds) {
      const { x0, y0, x1, y1 } = m.bounds, k = m.edge || 'fence';
      seg(x0, y0, x1, y0, k, 2); seg(x1, y0, x1, y1, k, 2); seg(x1, y1, x0, y1, k, 2); seg(x0, y1, x0, y0, k, 2);
    }
    m.segs = segs; m.circles = circles; m.grid = grid;
    const EMPTY = { segs: [], circles: [], roads: [], areas: [] };
    m.near = (x, y) => grid.get(cellOf(x, y)) || EMPTY;

    // The ground at a point: height, slope, grip and whether it's road.
    const g2 = { h: 0 };
    m.ground = (x, y, out) => {
      const c = m.near(x, y);
      out.road = m.paved; out.surface = m.paved ? 'asphalt' : 'grass'; out.mu = m.paved ? 1 : m.offMu; out.drag = m.paved ? 0 : m.offDrag;
      out.h = 0; out.gx = 0; out.gy = 0;
      let bestD = 1e9, best = null, bi = 0, bt = 0;
      for (const r of c.roads) {
        const { rd, i } = r, P = rd.sp.pts, a = P[i], b = P[(i + 1) % rd.sp.N];
        const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
        let t = ((x - a.x) * dx + (y - a.y) * dy) / l2; t = clamp(t, 0, 1);
        const d = Math.hypot(x - a.x - dx * t, y - a.y - dy * t);
        if (d < bestD) { bestD = d; best = rd; bi = i; bt = t; }
      }
      if (best) {
        const P = best.sp.pts, a = P[bi], b = P[(bi + 1) % best.sp.N];
        if (best.z) { out.h = a.z + (b.z - a.z) * bt; const dz = (b.z - a.z) / (best.sp.step); out.gx = dz * a.tx; out.gy = dz * a.ty; }
        if (bestD <= best.w) { out.road = true; out.surface = best.kerbs && bestD > best.w - 1.1 ? 'kerb' : (best.surface || 'asphalt'); out.mu = 1; out.drag = 0; }
      }
      for (const a of c.areas) {
        let inside;
        if (a.r) inside = (x - a.x) ** 2 + (y - a.y) ** 2 < a.r * a.r;
        else { const cs = Math.cos(-(a.a || 0)), sn = Math.sin(-(a.a || 0)), u = (x - a.x) * cs - (y - a.y) * sn, v = (x - a.x) * sn + (y - a.y) * cs; inside = Math.abs(u) <= a.w / 2 && Math.abs(v) <= a.d / 2; }
        if (inside) { out.road = true; out.surface = a.surface || 'asphalt'; out.mu = a.mu || 1; out.drag = 0; if (a.z !== undefined) { out.h = a.z; out.gx = 0; out.gy = 0; } }
      }
      return out;
    };
    m.heightAt = (x, y) => m.ground(x, y, g2).h;

    // Bounds for the minimap.
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const grow = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
    m.roads.forEach((rd) => rd.sp.pts.forEach((p) => grow(p.x, p.y)));
    m.areas.forEach((a) => { const r = a.r || Math.max(a.w, a.d) / 2; grow(a.x - r, a.y - r); grow(a.x + r, a.y + r); });
    m.boxes.forEach((b) => grow(b.x, b.y));
    m.box = m.bounds || { x0: x0 - 30, y0: y0 - 30, x1: x1 + 30, y1: y1 + 30 };
    // The route (for the computer drivers, time attack and the minimap's bright line).
    if (m.route && !m.route.sp) m.route.sp = m.route.road !== undefined ? m.roads[m.route.road].sp : spline(m.route.ctrl, m.route.closed !== false, 2);
    if (m.route) {
      const sp = m.route.sp;
      // A speed for each point that a computer driver can hold: from the curve ahead.
      const vmax = m.route.vmax || 34;
      sp.v = sp.pts.map(() => vmax);
      for (let i = 0; i < sp.N; i++) { const k = Math.abs(sp.pts[i].k); sp.v[i] = Math.min(vmax, Math.sqrt(7.5 / Math.max(k, 1e-4))); }
      for (let pass = 0; pass < 2; pass++) for (let j = sp.N * 2; j > 0; j--) { // Slow down in time for each corner (braking 6 m/s/s).
        const i = j % sp.N, nx = (i + 1) % sp.N;
        if (!sp.closed && i === sp.N - 1) continue;
        sp.v[i] = Math.min(sp.v[i], Math.sqrt(sp.v[nx] ** 2 + 2 * 6 * sp.step));
      }
      m.route.len = sp.len;
    }
    return m;
  }

  /* ---------- The maps ---------- */
  const rect = (x, y, w, d, extra) => Object.assign({ x, y, w, d, a: 0 }, extra);
  const MAPS = {};

  // 1. Sunset Circuit: a closed drift circuit with tyre walls, kerbs and clipping zones at the apexes.
  MAPS.circuit = () => {
    const S = 0.22;
    const P = [[600, 2100], [1100, 2120], [1550, 2090], [1900, 1990], [2120, 1760], [2200, 1460], [2120, 1220], [1900, 1160],
      [1740, 1320], [1680, 1540], [1500, 1680], [1280, 1580], [1230, 1330], [1110, 1100], [1010, 840], [1090, 560], [1360, 490],
      [1780, 500], [2140, 520], [2250, 340], [2080, 180], [1600, 150], [1100, 170], [650, 230], [380, 420], [330, 760],
      [540, 1010], [590, 1250], [420, 1470], [300, 1720], [360, 1970]].map(([x, y]) => [x * S, y * S, 0]);
    const road = { ctrl: P, closed: true, w: 7.5, wallL: 'tyre', wallR: 'tyre', wallOff: 6, kerbs: true };
    road.sp = spline(P, true, 2);
    const sp = road.sp, rnd = seeded(77);
    const zones = [], posts = [], decor = [], lights = [];
    // Corners: stretches with a radius under 90 m. The apex gets a clipping zone on the inside, the exit an outer zone.
    let i0 = sp.pts.findIndex((p) => Math.abs(p.k) < 1 / 90);
    for (let j = 0; j < sp.N; j++) {
      const i = (i0 + j) % sp.N;
      if (Math.abs(sp.pts[i].k) < 1 / 90) continue;
      let len = 0, best = i;
      while (len < sp.N && Math.abs(sp.pts[(i + len) % sp.N].k) >= 1 / 90 && Math.sign(sp.pts[(i + len) % sp.N].k) === Math.sign(sp.pts[i].k)) { if (Math.abs(sp.pts[(i + len) % sp.N].k) > Math.abs(sp.pts[best].k)) best = (i + len) % sp.N; len++; }
      if (len >= 8) {
        const a = sp.pts[best], side = Math.sign(a.k);
        zones.push({ x: a.x + a.nx * side * 5.5, y: a.y + a.ny * side * 5.5, r: 4.5, kind: 'in', i: best });
        const e = sp.pts[(best + Math.floor(len / 2)) % sp.N];
        zones.push({ x: e.x - e.nx * side * 5.5, y: e.y - e.ny * side * 5.5, r: 4.5, kind: 'out', i: (best + Math.floor(len / 2)) % sp.N });
        const o = sp.pts[best];
        lights.push({ x: o.x - o.nx * side * 16, y: o.y - o.ny * side * 16, z: 0, kind: 'flood' });
        decor.push({ kind: 'chevron', x: sp.pts[(i + 2) % sp.N].x - sp.pts[(i + 2) % sp.N].nx * side * 14, y: sp.pts[(i + 2) % sp.N].y - sp.pts[(i + 2) % sp.N].ny * side * 14, a: Math.atan2(sp.pts[(i + 2) % sp.N].ty, sp.pts[(i + 2) % sp.N].tx), side });
      }
      j += Math.max(0, len - 1);
    }
    // Trees and tyre stacks outside the walls.
    const far = (x, y, r) => { let d = 1e9; for (let k = 0; k < sp.N; k += 2) d = Math.min(d, Math.hypot(sp.pts[k].x - x, sp.pts[k].y - y)); return d > r; };
    for (let k = 0; k < sp.N; k += 9) {
      const p = sp.pts[k];
      for (const side of [-1, 1]) {
        if (rnd() < 0.4) continue;
        const d = 17 + rnd() * 40, x = p.x + p.nx * side * d, y = p.y + p.ny * side * d;
        if (far(x, y, 16)) posts.push({ x, y, r: 0.8 + rnd() * 0.5, kind: 'tree', h: 7 + rnd() * 7 });
      }
    }
    const st = sp.pts[0];
    return make({
      id: 'circuit', roads: [road], zones, posts, decor, lights, offMu: 0.7,
      areas: [rect(st.x + 40, st.y + 30, 150, 22, { surface: 'concrete' })], // The paddock behind the pits.
      boxes: [rect(st.x + 40, st.y + 47, 120, 10, { kind: 'pits', h: 6 }), rect(st.x + 30, st.y - 34, 90, 14, { kind: 'stand', h: 9 })],
      start: { x: st.x, y: st.y, h: Math.atan2(st.ty, st.tx) },
      route: { road: 0, vmax: 38 },
      secrets: [{ x: st.x + 100, y: st.y + 30, z: 0 }, { x: sp.pts[Math.floor(sp.N * 0.45)].x, y: sp.pts[Math.floor(sp.N * 0.45)].y + 0, z: 0, onRoute: 0.45 }, { x: st.x - 20, y: st.y + 34, z: 0 }],
    });
  };

  // 2. Kuroyama Pass: a mountain road down a steep hillside, switching back and forth through hairpins, with guardrails,
  // two lookouts and a parking area at the summit.
  MAPS.touge = () => {
    const rnd = seeded(4242), ctrl = [[-200, -40], [-160, -6]];
    const LEGS = 7, GAP = 54, X = 150;
    for (let i = 0; i < LEGS; i++) {
      const y = i * GAP, dir = i % 2 ? -1 : 1, x0 = -X * dir, x1 = X * dir;
      // Bends inside each leg.
      for (let k = 0; k <= 4; k++) {
        const x = x0 + (x1 - x0) * (k / 4), wob = k === 0 || k === 4 ? 0 : (rnd() - 0.5) * 22;
        if (!(i === 0 && k === 0)) ctrl.push([x, y + wob]);
      }
      if (i < LEGS - 1) { // The hairpin at the end.
        const r = 20 + rnd() * 6;
        ctrl.push([x1 + dir * r * 0.9, y + GAP * 0.18], [x1 + dir * r, y + GAP * 0.5], [x1 + dir * r * 0.9, y + GAP * 0.82]);
      }
    }
    const ld = (LEGS - 1) % 2 ? -1 : 1, lx = ctrl[ctrl.length - 1][0];
    ctrl.push([lx + ld * 40, (LEGS - 1) * GAP + 4], [lx + ld * 75, (LEGS - 1) * GAP + 22]);
    const sp = spline(ctrl, false, 2);
    // Height: an even 6.5% downhill from the summit (180 m) to the bottom.
    const Z0 = 175;
    sp.pts.forEach((p) => { p.z = Z0 - 0.065 * p.s; });
    // Lookouts: wide pull-outs on the outside of two hairpins, each with its own guardrail.
    const hairpins = [];
    for (let i = 1; i < sp.N - 1; i++) if (Math.abs(sp.pts[i].k) > 1 / 30 && Math.abs(sp.pts[i].k) >= Math.abs(sp.pts[i - 1].k) && Math.abs(sp.pts[i].k) >= Math.abs(sp.pts[i + 1].k)) { if (!hairpins.length || sp.pts[i].s - sp.pts[hairpins[hairpins.length - 1]].s > 60) hairpins.push(i); }
    const lookouts = [], areas = [], walls = [], skipL = [], skipR = [];
    [1, 4].forEach((hi, n) => {
      const i = hairpins[hi]; if (i === undefined) return;
      const p = sp.pts[i], side = -Math.sign(p.k); // Outside of the bend.
      const cx = p.x + p.nx * side * 15, cy = p.y + p.ny * side * 15, a = Math.atan2(p.ty, p.tx);
      areas.push({ x: cx, y: cy, w: 30, d: 16, a, z: p.z, surface: 'asphalt', lookout: true });
      (side < 0 ? skipL : skipR).push([p.s - 14, p.s + 14]);
      // Its rail: the far side and the two ends.
      const c = Math.cos(a), s = Math.sin(a), q = (u, v) => [cx + u * c - v * s, cy + u * s + v * c];
      const A = q(-15, 8 * side), B = q(15, 8 * side), A0 = q(-15, -8 * side + 1 * side), B0 = q(15, -8 * side + 1 * side);
      walls.push([A[0], A[1], B[0], B[1], 'rail', 1, p.z], [A0[0], A0[1], A[0], A[1], 'rail', 1, p.z], [B0[0], B0[1], B[0], B[1], 'rail', 1, p.z]);
      lookouts.push({ x: cx, y: cy, z: p.z, a: a + (side > 0 ? Math.PI / 2 : -Math.PI / 2), name: n ? 'VALLEY LOOKOUT' : 'CEDAR LOOKOUT' });
    });
    const road = { sp, closed: false, w: 4.8, wallL: 'rail', wallR: 'rail', wallOff: 0.9, z: true, skipL, skipR, kerbs: false };
    // The summit car park at the start.
    const s0 = sp.pts[0];
    areas.push({ x: s0.x - 10, y: s0.y - 18, w: 50, d: 30, a: 0, z: s0.z, surface: 'asphalt' });
    const sx0 = s0.x - 35, sx1 = s0.x + 15, sy0 = s0.y - 33, sy1 = s0.y - 3;
    walls.push([sx0, sy0, sx1, sy0, 'rail', 1, s0.z], [sx0, sy0, sx0, sy1 + 3, 'rail', 1, s0.z], [sx1, sy0, sx1, sy1 - 2, 'rail', 1, s0.z]);
    // The rail on the road's sides is cut where it meets the car park.
    skipL.push([0, 8]); skipR.push([0, 8]);
    const e = sp.pts[sp.N - 1];
    walls.push([e.x - e.nx * 6 + e.tx * 2, e.y - e.ny * 6 + e.ty * 2, e.x + e.nx * 6 + e.tx * 2, e.y + e.ny * 6 + e.ty * 2, 'rail', 1, e.z]); // The road ends at a barrier.
    walls.push([s0.x - 35, sy1 + 3, s0.x - 5, sy1 + 3, 'rail', 1, s0.z]);
    const hp = (k) => sp.pts[hairpins[k] || 0];
    return make({
      id: 'touge', roads: [road], areas, walls, lookouts, offMu: 0.7, z: true,
      start: { x: s0.x + 2 * s0.tx, y: s0.y + 2 * s0.ty, h: Math.atan2(s0.ty, s0.tx) },
      route: { road: 0, vmax: 33 }, finishS: sp.len - 12,
      secrets: [{ x: s0.x - 30, y: s0.y - 28, z: s0.z }, { x: lookouts[1] ? lookouts[1].x : 0, y: lookouts[1] ? lookouts[1].y : 0, z: lookouts[1] ? lookouts[1].z : 0 }, { x: hp(2).x, y: hp(2).y, z: hp(2).z }],
      hairpins,
    });
  };

  // 3. Neon District: a city grid at night with a roundabout in the middle, traffic, street lights and neon signs.
  MAPS.city = () => {
    const rnd = seeded(909), B = 64, ST = 18, P = B + ST, NB = 4; // Block, street width, pitch, blocks per side.
    const boxes = [], posts = [], decor = [], lights = [], areas = [];
    const X = (i) => i * P; // Street centre lines at 0, 82, ...
    const size = X(NB);
    for (let i = 0; i < NB; i++) for (let j = 0; j < NB; j++) {
      const cx = X(i) + P / 2, cy = X(j) + P / 2;
      if ((i === 1 && j === 2)) { // A park: trees and a low wall instead of buildings.
        decor.push({ kind: 'park', x: cx, y: cy, w: B - 6, d: B - 6 });
        for (let k = 0; k < 14; k++) posts.push({ x: cx + (rnd() - 0.5) * (B - 14), y: cy + (rnd() - 0.5) * (B - 14), r: 0.7, kind: 'tree', h: 6 + rnd() * 4 });
        continue;
      }
      if (i === 3 && j === 0) { // An open car park: drivable, with a hidden spot in the corner.
        areas.push(rect(cx, cy, B, B, { surface: 'asphalt' }));
        decor.push({ kind: 'lot', x: cx, y: cy, w: B, d: B });
        boxes.push(rect(cx, cy - B / 2 + 3, B - 4, 2, { kind: 'wall', h: 1.2 }));
        continue;
      }
      // Two to four buildings per block, with an alley between some.
      const split = rnd() < 0.5;
      const parts = split ? [[cx - B / 4 - 1.5, cy, B / 2 - 9, B - 6], [cx + B / 4 + 1.5, cy, B / 2 - 9, B - 6]] : [[cx, cy, B - 6, B - 6]];
      parts.forEach(([x, y, w, d]) => {
        const h = 14 + Math.floor(rnd() * 8) * 6;
        boxes.push(rect(x, y, w, d, { kind: 'building', h, tint: rnd(), neon: Math.floor(rnd() * 6), seed: Math.floor(rnd() * 1e6) }));
      });
    }
    // Street lights along every street, on both sides, every 26 m.
    for (let i = 0; i <= NB; i++) for (let t = 12; t < size; t += 26) {
      for (const side of [-1, 1]) {
        lights.push({ x: X(i) + side * (ST / 2 + 0.8), y: t, z: 0, kind: 'street', a: side > 0 ? Math.PI : 0 });
        lights.push({ x: t, y: X(i) + side * (ST / 2 + 0.8), z: 0, kind: 'street', a: side > 0 ? -Math.PI / 2 : Math.PI / 2 });
      }
    }
    lights.forEach((l) => { if (!((l.x % P + P) % P < ST && (l.y % P + P) % P < ST)) posts.push({ x: l.x, y: l.y, r: 0.22, kind: 'lamp' }); });
    // The roundabout: a fountain in the middle crossing.
    const c = X(2);
    posts.push({ x: c, y: c, r: 6.5, kind: 'fountain' });
    // Traffic: two loops (around the outside and around the middle ring), driving on the left.
    const loop = (a, b, off) => [[X(a) + off, X(a) + off], [X(b) - off, X(a) + off], [X(b) - off, X(b) - off], [X(a) + off, X(b) - off]];
    const lanes = [{ pts: loop(0, NB, 4.5), cars: 5, v: 9 }, { pts: loop(1, 3, -4.5), cars: 3, v: 8 }];
    // A route through the streets for the minimap and time attack: around the outer streets with a jog through the middle.
    const routeCtrl = [[X(0), X(0)], [X(2), X(0)], [X(4), X(0)], [X(4), X(2)], [X(4), X(4)], [X(2), X(4)], [X(0), X(4)], [X(0), X(2)]];
    return make({
      id: 'city', paved: true, boxes, posts, decor, lights, areas, lanes,
      bounds: { x0: -ST / 2 - 1, y0: -ST / 2 - 1, x1: size + ST / 2 + 1, y1: size + ST / 2 + 1 }, edge: 'building',
      start: { x: X(1) - 30, y: X(0), h: 0 },
      route: { ctrl: routeCtrl.map(([x, y]) => [x, y]), closed: true, vmax: 26, square: true },
      secrets: [{ x: X(3) + P / 2 + 26, y: X(0) + P / 2 - 24, z: 0 }, { x: X(1) + P / 2, y: X(2) + P / 2, z: 0 }, { x: X(0) + P / 2, y: X(3) + P / 2 + 0.5, z: 0, alley: true }],
      grid: { B, ST, P, NB },
    });
  };

  // 4. Port Yard: a concrete dock with stacks of containers, cranes on the quay and warehouses.
  MAPS.docks = () => {
    const rnd = seeded(31337), boxes = [], posts = [], decor = [], lights = [];
    const W = 420, D = 300;
    // Warehouses along the top, with an alley between.
    [[60, 22], [190, 22], [330, 22]].forEach(([x, y], i) => boxes.push(rect(x, y, i === 1 ? 100 : 90, 34, { kind: 'warehouse', h: 13, tint: i })));
    // Container blocks: 4 x 2 containers, stacked 1 to 3 high, with lanes between.
    const CL = 12.2, CW = 2.44;
    for (let bx = 0; bx < 5; bx++) for (let by = 0; by < 4; by++) {
      if (bx === 2 && by === 1) continue; // A gap in the middle: room for donuts.
      const x0 = 50 + bx * 70, y0 = 75 + by * 42;
      for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
        if (rnd() < 0.12) continue;
        const h = 1 + Math.floor(rnd() * 3);
        boxes.push(rect(x0 + r * (CL + 0.4), y0 + c * (CW + 0.15), CL, CW, { kind: 'container', h: h * 2.6, stack: h, tint: Math.floor(rnd() * 6) }));
      }
    }
    // Cranes on the quay: four legs each.
    [100, 250, 360].forEach((x) => { for (const [dx, dy] of [[-9, -14], [9, -14], [-9, 6], [9, 6]]) posts.push({ x: x + dx, y: D - 18 + dy, r: 0.8, kind: 'crane' }); decor.push({ kind: 'crane', x, y: D - 22 }); });
    // Bollards along the quay edge and lights in the yard.
    for (let x = 20; x < W; x += 30) posts.push({ x, y: D - 3, r: 0.35, kind: 'bollard' });
    for (let x = 40; x < W; x += 80) for (let y = 60; y < D - 30; y += 90) { lights.push({ x, y, z: 0, kind: 'mast' }); posts.push({ x, y, r: 0.4, kind: 'mast' }); }
    const routeCtrl = [[25, 60], [200, 58], [395, 60], [400, 150], [395, 255], [200, 262], [25, 255], [20, 150]];
    return make({
      id: 'docks', paved: true, boxes, posts, decor, lights,
      bounds: { x0: 0, y0: 0, x1: W, y1: D }, edge: 'quay',
      start: { x: 30, y: 62, h: 0 },
      route: { ctrl: routeCtrl, closed: true, vmax: 30 },
      zones: [{ x: 210, y: 128, r: 5, kind: 'donut' }],
      secrets: [{ x: 125, y: 8, z: 0 }, { x: 410, y: 290, z: 0 }, { x: 260, y: 7, z: 0 }],
    });
  };

  // 5. Old Airfield: a long runway and taxiway on grass, hangars (one open), old planes and a cone course.
  MAPS.airfield = () => {
    const boxes = [], posts = [], decor = [], lights = [], areas = [];
    areas.push(rect(0, 0, 1000, 42, { surface: 'runway' }), rect(0, -110, 1000, 20, { surface: 'asphalt' }));
    [-490, -330, 0, 330, 490].forEach((x) => areas.push(rect(x, -55, 20, 92, { surface: 'asphalt' })));
    areas.push(rect(0, -195, 300, 130, { surface: 'concrete' }));
    // Hangars behind the apron (the middle one is open at the front: drive in).
    [-100, 0, 100].forEach((x, i) => boxes.push(rect(x, -290, 56, 40, { kind: 'hangar', h: 14, open: i === 1 ? 2 : undefined })));
    decor.push({ kind: 'plane', x: -90, y: -205, a: 0.3 }, { kind: 'plane', x: 95, y: -200, a: -0.4 });
    boxes.push(rect(-90, -205, 14, 3, { kind: 'plane', h: 2.5, a: 0.3 }), rect(95, -200, 14, 3, { kind: 'plane', h: 2.5, a: -0.4 }));
    // A cone course on the apron: a slalom and a figure eight.
    for (let k = 0; k < 7; k++) decor.push({ kind: 'cone', x: -60 + k * 20, y: -170 + (k % 2) * 8 });
    [[-30, -215], [30, -215]].forEach(([x, y]) => { for (let k = 0; k < 10; k++) decor.push({ kind: 'cone', x: x + Math.cos(k / 10 * TAU) * 9, y: y + Math.sin(k / 10 * TAU) * 9 }); });
    for (let x = -480; x <= 480; x += 40) { lights.push({ x, y: 23, z: 0, kind: 'edge' }, { x, y: -23, z: 0, kind: 'edge' }); }
    [-150, 150].forEach((x) => { lights.push({ x, y: -260, z: 0, kind: 'mast' }); posts.push({ x, y: -262, r: 0.5, kind: 'mast' }); });
    const routeCtrl = [[-440, 0], [0, 0], [440, 0], [480, -15], [490, -55], [480, -95], [440, -110], [0, -110], [-440, -110], [-480, -95], [-490, -55], [-480, -15]];
    return make({
      id: 'airfield', boxes, posts, decor, lights, areas, offMu: 0.62, offDrag: 0.07,
      bounds: { x0: -560, y0: -340, x1: 560, y1: 120 }, edge: 'fence',
      start: { x: -420, y: 0, h: 0 },
      route: { ctrl: routeCtrl, closed: true, vmax: 60 },
      zones: [{ x: 0, y: -215, r: 22, kind: 'eight' }],
      secrets: [{ x: 0, y: -295, z: 0 }, { x: 540, y: 100, z: 0 }, { x: -520, y: -320, z: 0 }],
    });
  };

  // 6. B2 Garage: an underground car park with rows of pillars, parked cars, a low ceiling and strip lights.
  MAPS.garage = () => {
    const rnd = seeded(2002), boxes = [], posts = [], decor = [], lights = [];
    const W = 190, D = 116;
    const rows = [34, 58, 82];
    for (const y of rows) for (let x = 16; x <= W - 16; x += 15.8) {
      posts.push({ x, y, r: 0.5, kind: 'pillar' });
      // Parked cars between some pillars, nose in from both sides.
      if (x < W - 20) for (const side of [-1, 1]) if (rnd() < 0.45) boxes.push(rect(x + 7.9 + (rnd() - 0.5) * 1.2, y + side * 3.1, 2, 4.4, { kind: 'car', h: 1.4, tint: Math.floor(rnd() * 8), a: (rnd() - 0.5) * 0.06 }));
    }
    for (const y of [3.2, D - 3.2]) for (let x = 12; x < W - 12; x += 3) if (rnd() < 0.35) boxes.push(rect(x, y, 2, 4.4, { kind: 'car', h: 1.4, tint: Math.floor(rnd() * 8) }));
    for (let x = 20; x < W; x += 24) for (let y = 12; y < D; y += 24) lights.push({ x, y, z: 2.9, kind: 'tube' });
    decor.push({ kind: 'ramp', x: W - 10, y: D / 2 }, { kind: 'ceiling', x: W / 2, y: D / 2, w: W, d: D });
    const routeCtrl = [[14, 16], [W - 14, 16], [W - 14, 46], [14, 46], [14, 70], [W - 14, 70], [W - 14, 100], [14, 100]];
    return make({
      id: 'garage', paved: true, boxes, posts, decor, lights, indoor: true,
      bounds: { x0: 0, y0: 0, x1: W, y1: D }, edge: 'concrete',
      start: { x: 10, y: 16, h: 0 },
      route: { ctrl: routeCtrl, closed: true, vmax: 20 },
      zones: rows.flatMap((y) => [{ x: 16 + 15.8 * 3, y, r: 3.2, kind: 'pillar' }, { x: 16 + 15.8 * 8, y, r: 3.2, kind: 'pillar' }]),
      secrets: [{ x: W - 4, y: 4, z: 0 }, { x: 4, y: D - 46, z: 0 }, { x: W / 2, y: D - 8, z: 0 }],
    });
  };

  // What the menu shows for each map. rep: lifetime drift points needed to unlock it.
  UD.MAP_LIST = [
    { id: 'circuit', name: 'SUNSET CIRCUIT', about: 'Pro drift circuit with tyre walls, kerbs and clipping zones.', rep: 0, time: 1 },
    { id: 'garage', name: 'B2 GARAGE', about: 'Underground car park. Tight lines between the pillars.', rep: 0, time: 2 },
    { id: 'docks', name: 'PORT YARD', about: 'Container stacks, cranes and a long quay.', rep: 40000, time: 1 },
    { id: 'airfield', name: 'OLD AIRFIELD', about: 'A huge runway for top speed and long, wide drifts.', rep: 100000, time: 0 },
    { id: 'city', name: 'NEON DISTRICT', about: 'City streets at night with traffic, neon and a roundabout.', rep: 180000, time: 2 },
    { id: 'touge', name: 'KUROYAMA PASS', about: 'Mountain road with hairpins, guardrails and lookouts.', rep: 260000, time: 1 },
  ];
  const cache = {};
  UD.getMap = (id) => cache[id] || (cache[id] = MAPS[id]());
})();
