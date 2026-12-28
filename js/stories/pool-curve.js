/* The boxes in "What makes a pool ball curve" (stories/pool-curve.html).
   cloth(), hitBalls() and hitRail() are the ones of js/games/pool.js, with the same numbers. If they change there, change them
   here too, and measure the tables in the text again. Lengths are in metres, x goes to the right and z down the picture. */
Story.story('pool-curve', (el) => {
  const { C, clamp, num, calm, stage, slider, picks, text, dot, line } = Story;
  const R = 0.028575, GRAV = 9.81, MU_SLIDE = 0.2, MU_ROLL = 0.018, SPIN_DROP = 26, E_BALL = 0.95, MU_BALL = 0.06, MU_RAIL = 0.18, RAIL_SIN = 0.25;
  const ball = (x, z) => ({ x, z, vx: 0, vz: 0, wx: 0, wy: 0, wz: 0 });
  const slip = (b) => Math.hypot(b.vx + R * b.wz, b.vz - R * b.wx); // How fast the bottom of the ball rubs over the cloth. 0: it rolls.
  function strike(b, dx, dz, speed, sx, sy) { // sx and sy: where the cue hits, from -0.5 to 0.5 of the radius.
    b.vx = dx * speed; b.vz = dz * speed;
    const k = 2.5 * speed / R;
    b.wx = k * sy * dz; b.wy = k * sx; b.wz = -k * sy * dx;
  }
  function cloth(b, dt) {
    let ux = b.vx + R * b.wz, uz = b.vz - R * b.wx;
    const u = Math.hypot(ux, uz);
    let rest = dt;
    if (u > 1e-4) {
      const dec = MU_SLIDE * GRAV, need = u / (3.5 * dec), t = Math.min(dt, need), ax = -dec * ux / u, az = -dec * uz / u;
      b.vx += ax * t; b.vz += az * t;
      b.wx -= 2.5 / R * az * t; b.wz += 2.5 / R * ax * t;
      rest = need > dt ? 0 : dt - t;
    }
    if (rest > 0) {
      const v = Math.hypot(b.vx, b.vz);
      if (v > 0) { const k = Math.max(0, v - MU_ROLL * GRAV * rest) / v; b.vx *= k; b.vz *= k; }
      b.wx = b.vz / R; b.wz = -b.vx / R;
    }
    if (b.wy) { const s = Math.sign(b.wy), d = SPIN_DROP * dt; b.wy = Math.abs(b.wy) <= d ? 0 : b.wy - s * d; }
  }
  function hitBalls(a, b, dt) {
    // Back to the moment when they really touched, hit, and forward again.
    const rvx = b.vx - a.vx, rvz = b.vz - a.vz, rv2 = rvx * rvx + rvz * rvz, pr = (b.x - a.x) * rvx + (b.z - a.z) * rvz;
    const back = clamp((pr + Math.sqrt(Math.max(0, pr * pr - rv2 * ((b.x - a.x) ** 2 + (b.z - a.z) ** 2 - 4 * R * R)))) / (rv2 || 1), 0, dt);
    a.x -= a.vx * back; a.z -= a.vz * back; b.x -= b.vx * back; b.z -= b.vz * back;
    push(a, b);
    a.x += a.vx * back; a.z += a.vz * back; b.x += b.vx * back; b.z += b.vz * back;
  }
  function push(a, b) {
    const px = b.x - a.x, pz = b.z - a.z, d = Math.hypot(px, pz), nx = px / d, nz = pz / d;
    const vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    if (vn <= 0) return;
    const jn = (1 + E_BALL) * vn / 2, sx = a.wx + b.wx, sy = a.wy + b.wy, sz = a.wz + b.wz;
    const tx = a.vx - b.vx + R * (sy * nz) - vn * nx, ty = R * (sz * nx - sx * nz), tz = a.vz - b.vz - R * (sy * nx) - vn * nz;
    const tl = Math.hypot(tx, ty, tz), jt = tl > 1e-9 ? Math.min(MU_BALL * jn, tl / 7) / tl : 0;
    const Jx = -jn * nx - jt * tx, Jy = -jt * ty, Jz = -jn * nz - jt * tz;
    a.vx += Jx; a.vz += Jz; b.vx -= Jx; b.vz -= Jz;
    const k = 2.5 / R, wx = k * (-nz * Jy), wy = k * (nz * Jx - nx * Jz), wz = k * (nx * Jy);
    a.wx += wx; a.wy += wy; a.wz += wz; b.wx += wx; b.wy += wy; b.wz += wz;
  }
  function hitRail(b, qx, qz) { // (qx, qz) is the nearest point of the cushion.
    let nx = b.x - qx, nz = b.z - qz;
    const d = Math.hypot(nx, nz); nx /= d; nz /= d;
    const vn = b.vx * nx + b.vz * nz;
    if (vn >= 0) return;
    const e = clamp(0.86 - 0.035 * -vn, 0.62, 0.86), jn = (1 + e) * -vn, cs = Math.sqrt(1 - RAIL_SIN * RAIL_SIN), rx = -nx * cs * R, ry = RAIL_SIN * R, rz = -nz * cs * R;
    let ux = b.vx + (b.wy * rz - b.wz * ry), uy = b.wz * rx - b.wx * rz, uz = b.vz + (b.wx * ry - b.wy * rx);
    const ur = (ux * rx + uy * ry + uz * rz) / (R * R);
    ux -= ur * rx; uy -= ur * ry; uz -= ur * rz;
    const ul = Math.hypot(ux, uy, uz), jt = ul > 1e-9 ? Math.min(MU_RAIL * jn, ul / 3.5) / ul : 0;
    const Jx = jn * nx - jt * ux, Jy = -jt * uy, Jz = jn * nz - jt * uz, k = 2.5 / (R * R);
    b.vx += Jx; b.vz += Jz;
    b.wx += k * (ry * Jz - rz * Jy); b.wy += k * (rz * Jx - rx * Jz); b.wz += k * (rx * Jy - ry * Jx);
  }

  /* ---------- A shot at the red ball ---------- */
  const GAP = 0.6, DT = 1 / 2000, KEEP = 8; // The red ball is 60 cm away. Every 8th step is kept for the picture.
  let sx = 0, sy = 0.5, shot = null, others = [], clock = null;
  function play(speed, thick, y) {
    const side = (1 - thick) * 2 * R, a = ball(-GAP, 0), b = ball(0, side); // The red ball lies a little lower, so the white leaves upwards.
    strike(a, 1, 0, speed, 0, y);
    const way = [[a.x, a.z, slip(a) > 1e-3]], red = [[b.x, b.z]];
    let hit = -1, first = 0, last = null, slid = 0;
    for (let i = 1; i < 40000; i++) {
      cloth(a, DT); if (hit >= 0) cloth(b, DT);
      a.x += a.vx * DT; a.z += a.vz * DT; b.x += b.vx * DT; b.z += b.vz * DT;
      if (hit < 0 && Math.hypot(b.x - a.x, b.z - a.z) < 2 * R) { hitBalls(a, b, DT); hit = way.length; first = Math.atan2(-a.vz, a.vx); way.push([a.x, a.z, true]); red.push([b.x, b.z]); }
      if (hit >= 0) { if (slip(a) > 2e-3) slid += Math.hypot(a.vx, a.vz) * DT; else if (last === null) last = Math.atan2(-a.vz, a.vx); }
      if (i % KEEP === 0) { way.push([a.x, a.z, slip(a) > 2e-3]); red.push([b.x, b.z]); }
      if (hit < 0 && Math.hypot(a.vx, a.vz) < 0.004) break; // Too soft to get there.
      if (hit >= 0 && Math.hypot(a.vx, a.vz) < 0.004 && (Math.hypot(b.vx, b.vz) < 0.004 || Math.abs(b.x) > 1.2)) break;
      if (Math.abs(a.x) > 5 && Math.abs(b.x) > 2.4) break;
    }
    const end = way[way.length - 1], short = hit < 0 ? Math.hypot(b.x - a.x, b.z - a.z) - 2 * R : 0;
    if (hit < 0) hit = way.length - 1;
    return { way, red, short, hit, side, first, last: last === null ? first : last, slid, back: end[0] - way[hit][0], thick };
  }
  const deg = (r) => num(Math.abs(r) * 180 / Math.PI);
  const VIEW = 1.55, LEFT = 0.72; // How many metres of the table you see, and how many of them are left of the red ball.
  const table = stage(el('table'), (w) => (w < 520 ? 0.8 : 0.64), (g, w, h) => {
    const s = w / VIEW, X = (x) => (x + LEFT) * s, Z = (z) => h * 0.68 + z * s, r = R * s, P = (p) => [X(p[0]), Z(p[1])];
    g.fillStyle = '#0c3f4a'; g.fillRect(0, 0, w, h);
    const size = w < 520 ? 12 : 13;
    if (!shot) return;
    const at = clock === null ? 1e9 : Math.floor(clock / DT / KEEP), hit = shot.way[shot.hit];
    // The line the white would take without any spin.
    if (shot.thick < 1 && !shot.short) { line(g, [P(hit), [X(hit[0] + Math.cos(shot.first) * 3), Z(hit[1] - Math.sin(shot.first) * 3)]], 'rgba(255, 255, 255, .28)', 1.3, [5, 7]); }
    for (const o of others) if (!o.short) line(g, o.way.slice(o.hit).map(P), 'rgba(255, 255, 255, .13)', 1.6);
    line(g, shot.red.slice(0, at).map(P), 'rgba(255, 123, 139, .8)', 2);
    // Sliding in gold, rolling in white.
    let from = 0; const way = shot.way.slice(0, at);
    for (let i = 1; i <= way.length; i++) if (i === way.length || way[i][2] !== way[from][2]) { line(g, way.slice(Math.max(0, from - 1), i).map(P), way[from][2] ? C.gold : '#f7f5ee', 3); from = i; }
    dot(g, ...P(shot.way[0]), r, 'rgba(247, 245, 238, .25)'); // Where the white began.
    if (!shot.short) { g.strokeStyle = 'rgba(247, 245, 238, .55)'; g.lineWidth = 1.3; g.beginPath(); g.arc(...P(hit), r, 0, 7); g.stroke(); } // Where the two met.
    dot(g, ...P(shot.red[Math.min(at, shot.red.length - 1)]), r, '#e2404f'); if (clock === null) dot(g, ...P(shot.red[0]), r, '#e2404f');
    dot(g, ...P(clock === null ? shot.way[0] : shot.way[Math.min(at, shot.way.length - 1)]), r, '#f7f5ee');
    if (shot.thick < 1 && !shot.short) { const [x, z] = P(hit), l = Math.min(0.42 * s, (z - 26) / Math.max(0.3, Math.sin(shot.first))); text(g, 'no spin', x + Math.cos(shot.first) * l + 8, z - Math.sin(shot.first) * l, { size, color: 'rgba(255, 255, 255, .66)', halo: '#0c3f4a' }); }
    text(g, 'gold: slides', 14, 20, { size, color: C.gold }); text(g, 'white: rolls', 14, 20 + size * 1.5, { size, color: '#f7f5ee' });
  });
  const face = stage(el('face'), 1, (g, w) => {
    const c = w / 2, r = c - 6, k = g.createRadialGradient(c - r * 0.35, c - r * 0.4, r * 0.1, c, c, r);
    k.addColorStop(0, '#ffffff'); k.addColorStop(0.7, '#e9e4d4'); k.addColorStop(1, '#aaa38d');
    dot(g, c, c, r, k);
    g.strokeStyle = 'rgba(20, 30, 60, .28)'; g.lineWidth = 1; g.setLineDash([3, 4]); g.beginPath(); g.arc(c, c, r / 2, 0, 7); g.stroke(); g.setLineDash([]);
    g.beginPath(); g.moveTo(c - r * 0.5, c); g.lineTo(c + r * 0.5, c); g.moveTo(c, c - r * 0.5); g.lineTo(c, c + r * 0.5); g.stroke();
    dot(g, c + sx * r, c - sy * r, Math.max(6, r * 0.14), '#2f6bff');
  });
  const speed = slider(el('speed'), (v) => num(v, 1) + ' m/s', () => aim()), thick = slider(el('thick'), (v) => (v === 100 ? 'full' : v + '%'), () => aim());
  const spins = picks(el('spin'), (v) => { sx = 0; sy = Number(v); face.draw(); aim(); });
  function aim() {
    shot = play(speed.value, thick.value / 100, sy); clock = null;
    others = [0.5, 0, -0.5].filter((y) => Math.abs(y - sy) > 0.05).map((y) => play(speed.value, thick.value / 100, y));
    tell(); table.stop(); table.draw();
  }
  function tell() {
    const s = shot; let t;
    if (s.short) t = `<b>Too soft.</b> The white ball stops ${num(Math.max(1, s.short * 100))} centimetre${s.short < 0.015 ? '' : 's'} before the red one.`;
    else if (s.thick === 1) t = Math.abs(s.back) < 0.015 ? 'The white ball <b>stops dead</b>, where it hit the red one.' : `The white ball goes <b>${s.back > 0 ? 'on' : 'back'} for ${Math.abs(s.back) >= 1 ? num(Math.abs(s.back), 1) + ' metres' : num(Math.abs(s.back) * 100) + ' centimetres'}</b>.`;
    else {
      const turn = Math.abs(s.first - s.last) * 180 / Math.PI, far = Math.max(1, Math.round(s.slid * 100));
      t = `The white leaves at ${deg(s.first)} degrees and `;
      t += turn < 2 ? `goes <b>straight on</b>.` : `bends to <b>${deg(s.last)} degrees</b> within ${far} centimetre${far === 1 ? '' : 's'}.`;
    }
    el('told').innerHTML = t + (sx ? ' The side spin does nothing here. It waits for a cushion.' : '');
  }
  function shoot() { clock = 0; table.play((dt) => { clock += dt; if (clock / DT / KEEP < shot.way.length && clock < 4) return; clock = null; return false; }); }
  el('shoot').addEventListener('click', shoot);
  face.drag(({ x, y }) => {
    const c = face.w / 2, r = c - 6; let dx = (x - c) / r, dy = (c - y) / r; const d = Math.hypot(dx, dy);
    if (d > 0.5) { dx *= 0.5 / d; dy *= 0.5 / d; } // The game doesn't let the cue hit further out than half the radius.
    sx = Math.abs(dx) < 0.06 ? 0 : dx; sy = Math.abs(dy) < 0.06 ? 0 : dy;
    spins.set([0.5, 0, -0.5].includes(sy) && !sx ? String(sy) : ''); face.draw(); aim();
  });
  aim();
  let first = true;
  new IntersectionObserver((l) => { if (first && l[l.length - 1].isIntersecting && !calm.matches) { first = false; shoot(); } }, { threshold: 0.6 }).observe(el('table'));

  /* ---------- Side spin and a cushion ---------- */
  const side = slider(el('side'), (v) => (v ? (v > 0 ? 'right ' : 'left ') + Math.abs(v * 2) + '%' : 'middle'), () => rail()), rspeed = slider(el('rspeed'), (v) => num(v, 1) + ' m/s', () => rail());
  let mine = null, fan = [];
  function off(v, s) { // In at 45 degrees, hit on the side s. Returns the angle it leaves with, measured from straight back.
    const b = ball(0, 0); strike(b, Math.SQRT1_2, -Math.SQRT1_2, v, s, 0);
    for (let d = 0; d < 0.4;) { cloth(b, DT); d += Math.hypot(b.vx, b.vz) * DT; } // 40 cm over the cloth first.
    b.x = 0; b.z = 0; hitRail(b, 0, -R);
    return { a: Math.atan2(b.vx, b.vz), v: Math.hypot(b.vx, b.vz) };
  }
  const rails = stage(el('rail'), (w) => (w < 520 ? 0.62 : 0.46), (g, w, h) => {
    const s = w / 1.0, top = h * 0.17, x0 = w * 0.44, y0 = top + R * s, len = (h - y0) * 0.98, r = Math.max(7, R * s);
    g.fillStyle = '#0c3f4a'; g.fillRect(0, 0, w, h); g.fillStyle = '#5b3a22'; g.fillRect(0, 0, w, top * 0.62); g.fillStyle = '#0a2f38'; g.fillRect(0, top * 0.62, w, top * 0.38);
    line(g, [[x0, y0], [x0, y0 + len * 0.8]], 'rgba(255, 255, 255, .22)', 1.2, [4, 6]);
    const ray = (a) => { const l = Math.min((h - y0 + 20) / Math.cos(a), (w - x0 + 20) / Math.sin(a)); return [x0 + Math.sin(a) * l, y0 + Math.cos(a) * l]; };
    for (const f of fan) line(g, [[x0, y0], ray(f.a)], 'rgba(255, 255, 255, .13)', 1.6);
    line(g, [[x0 - len, y0 + len], [x0, y0]], '#f7f5ee', 3); line(g, [[x0, y0], ray(mine.a)], C.gold, 3);
    const q = len * 0.4, size = w < 520 ? 12 : 13;
    g.strokeStyle = 'rgba(255, 255, 255, .5)'; g.lineWidth = 1.2; g.beginPath(); g.arc(x0, y0, q, Math.PI / 2, Math.PI * 0.75); g.stroke(); g.strokeStyle = C.gold; g.beginPath(); g.arc(x0, y0, q, Math.PI / 2 - mine.a, Math.PI / 2); g.stroke();
    text(g, '45°', x0 - Math.sin(Math.PI / 8) * (q + 20), y0 + Math.cos(Math.PI / 8) * (q + 20), { size, weight: 600, align: 'center', color: '#f7f5ee', halo: '#0c3f4a' });
    text(g, deg(mine.a) + '°', x0 + Math.sin(mine.a / 2) * (q + 20), y0 + Math.cos(mine.a / 2) * (q + 20), { size, weight: 600, align: 'center', color: C.gold, halo: '#0c3f4a' });
    dot(g, x0, y0, r, '#f7f5ee');
    const turn = side.value; if (turn) { g.strokeStyle = '#2f6bff'; g.lineWidth = 2.4; g.beginPath(); g.arc(x0, y0, r * 0.58, turn > 0 ? 0.6 : 2.5, turn > 0 ? 4.7 : 4.7 + 1.9, false); g.stroke(); }
  });
  function rail() {
    mine = off(rspeed.value, side.value / 100); fan = [-0.5, -0.25, 0, 0.25, 0.5].map((s) => off(rspeed.value, s));
    const none = off(rspeed.value, 0).a * 180 / Math.PI, now = mine.a * 180 / Math.PI;
    el('rtold').innerHTML = !side.value ? `In at 45 degrees and out at <b>${num(now)}</b>. The cushion keeps a little of the speed for itself.` : `In at 45 degrees and out at <b>${num(now)}</b>. Without side spin it would be ${num(none)}.`;
    rails.draw();
  }
  mine = off(2, 0.5); rail();
});
