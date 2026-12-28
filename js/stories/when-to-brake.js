/* The boxes in the story about race cars (stories/when-to-brake.html). The tracks, outline(), the racing line and the
   speeds are worked out exactly as in the game (js/games/gp.js: outline() and buildTrack()). */
Story.story('when-to-brake', (el) => {
  const { C, num, clamp, calm, stage, slider, picks, text, dot, line, body, display } = Story;
  const G = 9.81, DS = 2, VTOP = 66.5, POWER = 215, TRACTION = 8.2, DRAG = POWER / (VTOP * VTOP * VTOP), GRIP0 = 1.42, GRIPV = 0.0001, CARE = 0.82;
  const engine = (v) => Math.min(TRACTION, POWER / Math.max(v, 4)), brakes = (v) => G * (1.5 + 0.00012 * v * v), kmh = (v) => Math.round(v * 3.6);
  const lapTime = (s) => { const c = Math.round(s * 100); return Math.floor(c / 6000) + ':' + String(Math.floor(c / 100) % 60).padStart(2, '0') + '.' + String(c % 100).padStart(2, '0'); };
  // The corners of the three tracks: x, z and radius in metres.
  const TRACKS = {
    harbour: { name: 'Harbour City', poly: [[0, 0, 36], [520, 0, 30], [560, -170, 140], [500, -330, 40], [330, -360, 30], [300, -470, 28], [420, -520, 14], [250, -560, 30], [60, -600, 240], [-180, -560, 60], [-250, -450, 22], [-200, -400, 22], [-260, -320, 40], [-200, -200, 26], [-280, -110, 34]], start: 0.55, width: 11 },
    valley: { name: 'Pine Valley', poly: [[0, 0, 26], [900, 0, 90], [1080, -160, 120], [960, -360, 150], [1100, -560, 60], [900, -700, 300], [200, -760, 18], [340, -560, 70], [150, -420, 45], [-60, -420, 110]], start: 0.6, width: 14 },
    dunes: { name: 'Dune Lights', poly: [[0, 0, 22], [950, 0, 22], [980, -300, 60], [800, -380, 35], [820, -600, 18], [360, -600, 30], [300, -650, 30], [100, -650, 60], [-140, -620, 40], [-80, -420, 40], [-280, -300, 130]], start: 0.62, width: 15 },
  };

  // Straight lines with a round corner of the right radius between them, as points half a metre apart.
  function outline(poly) {
    const n = poly.length, out = [];
    const bends = poly.map(([x, z, r], i) => {
      const a = poly[(i + n - 1) % n], b = poly[(i + 1) % n], l1 = Math.hypot(x - a[0], z - a[1]), l2 = Math.hypot(b[0] - x, b[1] - z);
      const d1 = [(x - a[0]) / l1, (z - a[1]) / l1], d2 = [(b[0] - x) / l2, (b[1] - z) / l2], th = Math.atan2(d1[0] * d2[1] - d1[1] * d2[0], d1[0] * d2[0] + d1[1] * d2[1]), t = r * Math.tan(Math.abs(th) / 2);
      return { r, d1, th, s: [x - d1[0] * t, z - d1[1] * t], e: [x + d2[0] * t, z + d2[1] * t] };
    });
    let edge = null;
    for (let i = 0; i < n; i++) {
      const c = bends[i], nx = bends[(i + 1) % n], sg = Math.sign(c.th), cx = c.s[0] - c.d1[1] * c.r * sg, cz = c.s[1] + c.d1[0] * c.r * sg, a0 = Math.atan2(c.s[1] - cz, c.s[0] - cx), m = Math.max(1, Math.round(Math.abs(c.th) * c.r / 0.5));
      for (let k = 0; k < m; k++) { const a = a0 + c.th * k / m; out.push([cx + Math.cos(a) * c.r, cz + Math.sin(a) * c.r]); }
      if (!i) edge = [c.e, nx.s];
      const ms = Math.max(1, Math.round(Math.hypot(nx.s[0] - c.e[0], nx.s[1] - c.e[1]) / 0.5));
      for (let k = 0; k < ms; k++) out.push([c.e[0] + (nx.s[0] - c.e[0]) * k / ms, c.e[1] + (nx.s[1] - c.e[1]) * k / ms]);
    }
    return { pts: out, edge };
  }
  // One point every two metres, and the racing line: how far it is from the middle of the road at each of them.
  function build(def) {
    const { pts, edge: [e0, e1] } = outline(def.poly), sx = e0[0] + (e1[0] - e0[0]) * def.start, sz = e0[1] + (e1[1] - e0[1]) * def.start;
    let best = 0, bd = 1e18; pts.forEach((p, i) => { const d = (p[0] - sx) ** 2 + (p[1] - sz) ** 2; if (d < bd) { bd = d; best = i; } });
    const ring = pts.slice(best).concat(pts.slice(0, best)), cum = [0];
    for (let i = 1; i <= ring.length; i++) { const a = ring[i - 1], b = ring[i % ring.length]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const total = cum[ring.length], N = Math.round(total / DS); let x = new Float64Array(N), z = new Float64Array(N);
    for (let i = 0, j = 0; i < N; i++) { const want = i * total / N; while (cum[j + 1] < want) j++; const a = ring[j], b = ring[(j + 1) % ring.length], k = (want - cum[j]) / (cum[j + 1] - cum[j] || 1); x[i] = a[0] + (b[0] - a[0]) * k; z[i] = a[1] + (b[1] - a[1]) * k; }
    for (let pass = 0; pass < 3; pass++) { const nx = new Float64Array(N), nz = new Float64Array(N); for (let i = 0; i < N; i++) { const a = (i + N - 1) % N, b = (i + 1) % N; nx[i] = (x[a] + 2 * x[i] + x[b]) / 4; nz[i] = (z[a] + 2 * z[i] + z[b]) / 4; } x = nx; z = nz; }
    const tx = new Float64Array(N), tz = new Float64Array(N), off = new Float64Array(N), lim = def.width / 2 - 1.5;
    for (let i = 0; i < N; i++) { const a = (i + N - 1) % N, b = (i + 1) % N, l = Math.hypot(x[b] - x[a], z[b] - z[a]); tx[i] = (x[b] - x[a]) / l; tz[i] = (z[b] - z[a]) / l; }
    // The rubber band: every point is pulled towards the middle between its neighbours, 420 times.
    for (const [span, rounds] of [[16, 120], [8, 120], [4, 120], [2, 60]]) for (let r = 0; r < rounds; r++) for (let i = 0; i < N; i++) {
      const a = (i + N - span) % N, b = (i + span) % N, mx = (x[a] - tz[a] * off[a] + x[b] - tz[b] * off[b]) / 2, mz = (z[a] + tx[a] * off[a] + z[b] + tx[b] * off[b]) / 2;
      off[i] = clamp(off[i] + ((mx - x[i] + tz[i] * off[i]) * -tz[i] + (mz - z[i] - tx[i] * off[i]) * tx[i]) * 0.6, -lim, lim);
    }
    const lx = Float64Array.from(x, (v, i) => v - tz[i] * off[i]), lz = Float64Array.from(z, (v, i) => v + tx[i] * off[i]), bend = new Float64Array(N), k = new Float64Array(N);
    for (let i = 0; i < N; i++) { const a = (i + N - 3) % N, b = (i + 3) % N, ax = lx[i] - lx[a], az = lz[i] - lz[a], bx = lx[b] - lx[i], bz = lz[b] - lz[i]; bend[i] = (ax * bz - az * bx) / (Math.hypot(ax, az) * Math.hypot(bx, bz) * Math.hypot(lx[b] - lx[a], lz[b] - lz[a]) / 2 || 1); }
    for (let i = 0; i < N; i++) { let s = 0; for (let j = -2; j <= 2; j++) s += Math.abs(bend[(i + j + N) % N]); k[i] = s / 5; }
    return { ...def, N, x, z, lx, lz, k };
  }
  const built = {}, track = (id) => (built[id] = built[id] || build(TRACKS[id]));
  // The three steps: what the corners allow, then backwards with the brakes, then forwards with the engine.
  function plan(t, grip = 1, stop = 1, pull = 1) {
    const { N, k } = t, a1 = GRIPV * G * grip, corner = Float64Array.from(k, (q) => (q > a1 + 1e-6 ? Math.min(VTOP, Math.sqrt(GRIP0 * G * grip / (q - a1))) : VTOP)), brake = Float64Array.from(corner);
    for (let pass = 0; pass < 2; pass++) for (let i = N - 1; i >= 0; i--) { const v = brake[(i + 1) % N]; brake[i] = Math.min(brake[i], Math.sqrt(v * v + 2 * brakes(v) * stop * CARE * DS)); }
    const gas = Float64Array.from(brake);
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < N; i++) { const n = (i + 1) % N, v = gas[i]; gas[n] = Math.min(gas[n], Math.sqrt(v * v + 2 * Math.max(0, engine(v) * pull - DRAG * v * v) * DS)); }
    return { corner, brake, gas };
  }
  const timeOf = (v) => v.reduce((s, u) => s + DS / Math.max(5, u), 0);
  // The big stops of a lap: from which speed, down to which, and how many metres the plan takes for it.
  function stops(t) {
    const { gas: v } = plan(t), { N } = t, out = [];
    for (let i = 0; i < N; i++) {
      if (!(v[(i + 1) % N] < v[i] - 0.05) || v[i] < v[(i + N - 1) % N] - 0.05) continue;
      let j = i, n = 0; while (v[(j + 1) % N] < v[j] && n < 400) { j = (j + 1) % N; n++; }
      if (v[i] - v[j] > 25) out.push({ name: t.name, from: v[i], to: v[j] });
    }
    return out;
  }
  const need = (from, to, share) => { let s = 0; for (let v = to; v < from; s += 0.1) v = Math.sqrt(v * v + 2 * brakes(v) * share * 0.1); return s; }; // Metres to get from one speed to another, worked out backwards.

  /* ---------- You brake ---------- */
  const go = el('go'), told = el('told'); let jobs = null, job = null, phase = 'ready', car = null, best = null, held = 0;
  function next() {
    jobs = jobs || Object.keys(TRACKS).flatMap((id) => stops(track(id))).filter((s) => s.from * 3.6 > 165);
    let j; do { j = jobs[Math.floor(Math.random() * jobs.length)]; } while (jobs.length > 1 && job && j.name === job.name && j.from === job.from);
    job = { ...j, plan: need(j.from, j.to, CARE), full: need(j.from, j.to, 1) };
  }
  const RUN = 300; // The car comes from 300 metres away.
  const road = stage(el('road'), (w) => (w < 520 ? 0.62 : 0.4), (g, w, h) => {
    const narrow = w < 520, wide = narrow ? 24 : 32, y = h * (narrow ? 0.5 : 0.52), cornerX = w - (narrow ? 74 : 130), k = (cornerX - 10) / (RUN - (narrow ? 90 : 0)), at = (d) => cornerX - d * k, R = wide * 1.35;
    g.fillStyle = '#0c1a2c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#3a3424'; g.beginPath(); g.moveTo(cornerX - 14, y - wide * 1.6); g.lineTo(w, y - wide * 1.6); g.lineTo(w, y + wide * 1.1); g.lineTo(cornerX + R * 0.4, y + wide * 0.4); g.closePath(); g.fill(); // Gravel, where nobody wants to go.
    const lane = (width, color) => { g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'butt'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(-20, y); g.lineTo(cornerX, y); g.arc(cornerX, y + R, R, -Math.PI / 2, 0); g.lineTo(cornerX + R, h + 20); g.stroke(); };
    lane(wide + 5, '#dfe6f5'); lane(wide, '#222a42');
    for (const d of [200, 150, 100, 50]) { const x = at(d); if (x < 14) continue; g.fillStyle = '#eef2ff'; g.fillRect(x - 15, y - wide / 2 - 30, 30, 18); g.fillStyle = '#5b678c'; g.fillRect(x - 1, y - wide / 2 - 12, 2, 9); text(g, String(d), x, y - wide / 2 - 20.5, { size: 11, weight: 600, align: 'center', color: '#0b1026' }); }
    if (!job) return;
    text(g, `${job.name}: ${kmh(job.from)} km/h`, 14, 20, { size: narrow ? 12 : 14, weight: 600, color: C.ink });
    text(g, `The corner allows ${kmh(job.to)}`, 14, 40, { size: narrow ? 12 : 14, color: C.muted });
    if (car && car.pressed !== null) {
      const from = at(car.pressed), to = at(Math.max(car.d, 0)); if (to > from) { g.strokeStyle = C.red; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(from, y); g.lineTo(to, y); g.stroke(); }
      if (phase === 'ready') { const x = at(job.plan), yy = y + wide / 2; g.strokeStyle = C.gold; g.lineWidth = 2; g.beginPath(); g.moveTo(x, yy - 4); g.lineTo(x, yy + 20); g.stroke(); text(g, 'the plan', x, yy + 31, { size: 12, weight: 600, align: 'center', color: C.gold }); g.strokeStyle = C.red; g.beginPath(); g.moveTo(from, y - wide / 2 + 2); g.lineTo(from, y + wide / 2 - 2); g.stroke(); }
    }
    const d = car ? car.d : RUN; let px = at(d), py = y, a = 0;
    if (d < 0 && !car.off) { const u = Math.min(-d * k / R, Math.PI / 2), rest = Math.max(0, -d * k - R * Math.PI / 2); a = u; px = cornerX + Math.sin(u) * R; py = y + R - Math.cos(u) * R + rest; }
    if (d < 0 && car.off) { a = -0.12; py = y - Math.min(-d * k * 0.12, 14); }
    const s = narrow ? 0.85 : 1.1; g.save(); g.translate(px, py); g.rotate(a); g.scale(s, s);
    g.fillStyle = '#0a0d18'; for (const [x, q] of [[-11, -8], [-11, 5], [7, -8], [7, 5]]) g.fillRect(x, q, 6, 3);
    g.fillStyle = C.blue; g.beginPath(); g.moveTo(18, 0); g.lineTo(6, -3.4); g.lineTo(-12, -4.6); g.lineTo(-14, 4.6); g.lineTo(6, 3.4); g.closePath(); g.fill(); g.fillRect(-17, -7, 3.5, 14); g.fillRect(15, -7, 2.5, 14); g.fillStyle = '#fff'; g.beginPath(); g.arc(-2, 0, 2.5, 0, 7); g.fill();
    if (car && car.braking) { g.fillStyle = '#ff3b4d'; g.fillRect(-19, -2.5, 3, 5); }
    g.restore();
  });
  function finish() {
    phase = 'ready'; go.textContent = 'Next corner'; el('ride').classList.remove('on');
    const spare = car.pressed === null ? -job.full : car.pressed - job.full, m = Math.round(Math.abs(spare));
    if (car.off) { told.innerHTML = car.pressed === null ? `<b>You never braked.</b> ${kmh(job.from)} km/h into the gravel. The latest spot was ${num(job.full)} metres before the corner.` : `<b>Too late by ${Math.max(1, m)} metre${m > 1 ? 's' : ''}.</b> At the corner you still had ${kmh(car.end)} km/h, and the tyres only hold ${kmh(job.to)}.`; return; }
    const lost = Math.max(0, spare) * (1 / job.to - 1 / job.from), later = Math.round(job.plan - car.pressed); if (best === null || m < best) best = m;
    told.innerHTML = `<b>${m <= 3 ? 'Perfect!' : m <= 12 ? 'Very good.' : m <= job.plan - job.full + 3 ? 'Good.' : 'Too careful.'}</b> You braked ${num(car.pressed)} metres before the corner, ${later > 1 ? `${later} later than the plan` : later < -1 ? `${-later} earlier than the plan` : 'just like the plan'}. ${m <= 3 ? '' : `It cost you ${num(lost, 2)} seconds. `}Your best is ${best} metre${best === 1 ? '' : 's'} from the latest spot.`;
  }
  function drive(dt) {
    for (let left = dt; left > 0; left -= 0.004) { // Small steps, so that a slow computer brakes at the same spot.
      const t = Math.min(left, 0.004);
      if (car.d > 0) {
        if (car.braking) car.v = Math.max(job.to, car.v - brakes(car.v) * t);
        car.d -= car.v * t;
        if (car.d <= 0) { car.end = car.v; car.off = car.v > job.to + 0.6; car.braking = car.off; car.after = 0; }
      } else {
        car.after += t; if (car.off) car.v = Math.max(0, car.v - 26 * t); else car.v = Math.max(job.to * 0.5, car.v);
        car.d -= car.v * t * (car.off ? 0.8 : 0.45);
        if (car.after > (car.off ? 1.1 : 1.0) || (car.off && car.v <= 0)) { finish(); return false; }
      }
    }
    return true;
  }
  function start() { next(); car = { d: RUN, v: job.from, pressed: null, braking: false, off: false, end: 0, after: 0 }; phase = 'drive'; go.textContent = 'Brake!'; el('ride').classList.add('on'); told.textContent = `${kmh(job.from)} km/h. Wait for it...`; road.play(drive); }
  function stamp() { if (phase !== 'drive' || car.pressed !== null || car.d <= 0) return; car.pressed = car.d; car.braking = true; go.textContent = 'Braking...'; }
  // The brakes answer when the finger goes down, not when it is lifted again. That would be 5 metres later.
  go.addEventListener('pointerdown', () => { if (phase === 'drive') { stamp(); held = performance.now(); } });
  go.addEventListener('click', () => { if (phase === 'drive') stamp(); else if (performance.now() - held > 500) start(); });
  el('road').addEventListener('pointerdown', () => { if (phase === 'drive') stamp(); });
  next(); told.textContent = 'Press the button, and press it again when it is time to brake.';

  /* ---------- The whole lap ---------- */
  let id = 'harbour', step = 1, p = null, spot = 0, wait = 0; const lap = el('lap'), INFO = { road: '#1c2648', edge: 'rgba(220, 230, 255, .28)' };
  const COLORS = { hold: C.gold, stop: C.red, gas: C.green }, paper = document.createElement('canvas');
  const speeds = () => [p.corner, p.brake, p.gas][step - 1];
  const kind = (i) => (step > 2 && p.gas[i] < p.brake[i] - 0.05 ? 'gas' : step > 1 && p.brake[i] < p.corner[i] - 0.05 ? 'stop' : 'hold');
  const zone = (w) => { const mapH = Math.round(w * (w < 520 ? 0.74 : 0.6)); return { mapH, gx: w < 520 ? 38 : 46, gy: mapH + 18, gh: w < 520 ? 118 : 150 }; };
  const view = stage(lap, (w) => { const z = zone(w); return (z.gy + z.gh + 22) / w; }, (g, w, h) => {
    if (!p) return;
    g.drawImage(paper, 0, 0, w, h);
    const t = track(id), i = Math.floor(spot) % t.N, v = speeds()[i], f = paper.fit, x = f.x(t.lx[i]), y = f.y(t.lz[i]), z = zone(w), gx = z.gx + (w - z.gx - 8) * i / t.N;
    line(g, [[gx, z.gy], [gx, z.gy + z.gh]], 'rgba(242, 245, 255, .5)', 1); dot(g, gx, f.s(v), 5, C.ink);
    dot(g, x, y, 9, 'rgba(5, 6, 14, .8)'); dot(g, x, y, 6, C.ink); text(g, `${kmh(v)} km/h`, clamp(x, 44, w - 44), y - 20 < 12 ? y + 22 : y - 20, { size: w < 520 ? 12 : 14, weight: 600, align: 'center', color: C.ink, halo: '#070b1b' });
  });
  function redraw() {
    const { w, h } = view; if (!w) return;
    const t = track(id), g = paper.getContext('2d'), k = lap.width / w, z = zone(w), pad = w < 520 ? 20 : 34;
    paper.width = lap.width; paper.height = lap.height; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h);
    const x0 = Math.min(...t.x), x1 = Math.max(...t.x), z0 = Math.min(...t.z), z1 = Math.max(...t.z), s = Math.min((w - pad * 2) / (x1 - x0), (z.mapH - pad * 2) / (z1 - z0));
    const fit = paper.fit = { x: (v) => w / 2 + (v - (x0 + x1) / 2) * s, y: (v) => z.mapH / 2 + (v - (z0 + z1) / 2) * s, s: (v) => z.gy + z.gh * (1 - v * 3.6 / 250) };
    const all = Array.from({ length: t.N + 1 }, (_, i) => [fit.x(t.x[i % t.N]), fit.y(t.z[i % t.N])]), wide = Math.max(w < 520 ? 8 : 11, t.width * s);
    line(g, all, INFO.edge, wide + 3); line(g, all, INFO.road, wide);
    // Pieces of the same colour are drawn in one go.
    const v = speeds(), pieces = []; for (let i = 0; i < t.N; i++) { const c = kind(i); if (!pieces.length || pieces[pieces.length - 1].c !== c) pieces.push({ c, a: i, b: i }); else pieces[pieces.length - 1].b = i; }
    for (const q of pieces) { const pts = []; for (let i = q.a; i <= q.b + 1; i++) pts.push([fit.x(t.lx[i % t.N]), fit.y(t.lz[i % t.N])]); line(g, pts, COLORS[q.c], w < 520 ? 3 : 3.6); }
    { const [a, b] = [all[0], all[1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l * (wide / 2 + 4), ny = (b[0] - a[0]) / l * (wide / 2 + 4); line(g, [[a[0] - nx, a[1] - ny], [a[0] + nx, a[1] + ny]], '#fff', 3); text(g, 'start', a[0], a[1] + (wide / 2 + 14), { size: 12, align: 'center', color: C.muted }); }
    const X = (i) => z.gx + (w - z.gx - 8) * i / t.N;
    for (const q of [0, 100, 200]) { line(g, [[z.gx, fit.s(q / 3.6)], [w - 8, fit.s(q / 3.6)]], C.dim, 1); text(g, String(q), z.gx - 7, fit.s(q / 3.6), { size: 12, align: 'right' }); }
    text(g, 'km/h', z.gx - 5, z.gy + 5, { size: 12, align: 'right' }); text(g, 'once round the track', w - 8, z.gy + z.gh + 13, { size: 12, align: 'right' });
    if (step > 1) line(g, Array.from(p.corner, (u, i) => [X(i), fit.s(u)]), 'rgba(166, 175, 203, .38)', 1.2, [3, 4]);
    for (const q of pieces) { const pts = []; for (let i = q.a; i <= Math.min(q.b + 1, t.N - 1); i++) pts.push([X(i), fit.s(v[i])]); line(g, pts, COLORS[q.c], 2.4); }
    view.draw();
  }
  function tell() {
    const v = speeds(), t = track(id), top = kmh(Math.max(...v)), low = kmh(Math.min(...v)); let long = 0, run = 0;
    for (let i = 0; i < t.N * 2; i++) { run = kind(i % t.N) === 'stop' ? run + 1 : 0; if (run <= t.N) long = Math.max(long, run); }
    const lost = timeOf(p.gas);
    el('lapsay').innerHTML = step === 1 ? `<b>What every corner allows.</b> On the straights the car could do ${top} km/h, and in the slowest corner only ${low}. But look at the graph: it falls like a cliff, and no car can slow down that fast.`
      : step === 2 ? `<b>Red: brake here.</b> The computer walked backwards from every corner and turned the cliffs into slopes. The longest red piece is ${num(long * DS)} metres.`
        : `<b>Green: full gas.</b> The engine needs time as well, so now the slopes go both ways. This is the finished plan: ${lapTime(lost)} for a lap, and ${top} km/h at the fastest spot.`;
  }
  const dials = {}, change = () => { p = plan(track(id), dials.grip.value / 100, dials.stop.value / 100, dials.pull.value / 100); tell(); redraw(); };
  for (const n of ['grip', 'stop', 'pull']) dials[n] = slider(el(n), (v) => v + '%', change);
  picks(el('tracks'), (v) => { id = v; spot = 0; change(); }); picks(el('steps'), (v) => { step = Number(v); tell(); redraw(); });
  view.resized = redraw; change();
  // On the graph you can put the car anywhere. Everywhere else a finger moves the page.
  view.drag(({ x, y }) => { const z = zone(view.w); if (y < z.mapH) return; const t = track(id); spot = clamp((x - z.gx) / (view.w - z.gx - 8), 0, 0.9995) * t.N; wait = 2.5; view.draw(); });
  if (!calm.matches) view.play((dt) => { if (wait > 0) wait -= dt; else spot = (spot + speeds()[Math.floor(spot) % track(id).N] * dt * 4 / DS) % track(id).N; });
});
