/* Jurtu Bowling. Loaded on demand by js/arcade.js the first time the game is opened.
   Ten-pin bowling in one neon alley, drawn in 3D with three.js (js/vendor, only downloaded for the 3D games).
   Swipe up to throw: where you point is where the ball goes, a faster swipe is a faster ball, and a bent swipe bends it.
   Ten rounds with the real rules, so twelve strikes in a row make 300.

   The ball and the pins are worked out here, not by three.js, in metres, seconds and kilos. Every pin is a real solid
   thing with a weight, a balance point and a spin of its own, so what falls and what stays is never decided by luck:
   - the lane is oiled in front and dry near the pins, so side spin only bends the ball at the end, as in a real alley;
   - pins knock over other pins, bounce off the side walls, wobble and sometimes stay up;
   - everything runs in fixed small steps with + - * / and square roots only, so the same throw always ends the same way. */
(() => {
  const { ctx, C, clamp, font, setScore, over, seeded, calm } = Arcade;

  let T = null, failed = false;
  const here = document.currentScript ? document.currentScript.src : location.href;
  // Asked for again each time the game is opened, until it is there. The ?again is for browsers that remember a failed import.
  let tries = 0;
  const load3d = () => {
    failed = false;
    import(new URL('../vendor/three.module.min.js', here).href + (tries++ ? '?again=' + tries : '')).then((m) => { T = m; }, () => { failed = true; });
  };
  if (!window.BOWLING_NO_3D) load3d();

  /* ---------- The lane ---------- */
  // x is to the right, y is up, and the pins are at minus z. The foul line is z = 0. Metres, seconds and kilos.
  // Pins, ball and lane width are the real sizes. The lane is 7 metres to the first pin and not 18, so the pins can be seen on a phone.
  const LONG = 7, HALF = 0.527, GUT = 0.235, ROUND = GUT / 2, WALL = HALF + GUT, DEEP = 0.09;
  const DECK = LONG + 0.87, BACK = LONG + 1.75; // Where the floor under the pins ends, and the curtain behind it.
  const DRY = LONG * 0.48, DRYER = LONG * 0.62, OIL = 0.04, GRIP = 0.27; // The front of the lane is oiled. The ball only gets a grip, and bends, from here on.
  const GRAV = 9.81, STEP = 1 / 480;

  /* ---------- The shape of a pin ---------- */
  const IN = 0.0254;
  // Height and width in inches, from the rules of ten-pin bowling.
  const PROFILE = [[0, 2.031], [0.75, 2.828], [2.25, 3.906], [3.375, 4.51], [4.5, 4.766], [5.875, 4.563], [7.25, 3.703], [8.625, 2.472], [9.375, 1.965], [10, 1.797], [10.875, 1.87], [11.75, 2.094], [12.625, 2.406], [13.5, 2.547], [14.3, 2.15], [14.8, 1.2], [15, 0]];
  // For bumping into things a pin is a row of balls along its middle: height and radius in inches. The flat foot is extra (see touchFloor).
  const BEADS = [[1.75, 1.75], [3.1, 2.18], [4.5, 2.383], [5.9, 2.27], [7.2, 1.87], [8.5, 1.3], [10.1, 0.9], [11.7, 1.04], [12.7, 1.21], [13.72, 1.273]];
  const PIN = (() => {
    // Weight, balance point and how hard it is to turn, added up from thin slices.
    const wide = (h) => { let i = 1; while (i < PROFILE.length - 1 && PROFILE[i][0] < h) i++; const a = PROFILE[i - 1], b = PROFILE[i]; return (a[1] + (b[1] - a[1]) * (h - a[0]) / (b[0] - a[0])) / 2 * IN; };
    let m = 0, mh = 0, mhh = 0, spin = 0, tip = 0;
    for (let i = 0; i < 300; i++) { const h = (i + 0.5) / 20, r = wide(h), d = r * r; m += d; mh += d * h * IN; mhh += d * h * h * IN * IN; spin += d * r * r / 2; tip += d * r * r / 4; }
    const mass = 1.55, mid = mh / m;
    return { mass, mid, im: 1 / mass, ia: m / (spin * mass), it: m / ((tip + mhh - m * mid * mid) * mass), foot: 1.0155 * IN, beads: BEADS.map(([h, r]) => [h * IN - mid, r * IN]), tall: 15 * IN };
  })();
  const BEAD_N = PIN.beads.length, REACH2 = PIN.tall * PIN.tall;
  const BALL = { r: 0.1085, mass: 6.8 }; // 21.7 cm across, 15 pounds.
  BALL.im = 1 / BALL.mass; BALL.ii = 1 / (0.4 * BALL.mass * BALL.r * BALL.r);

  // Where the ten pins stand: pin 1 in front, 7 to 10 in the back row, numbered from left to right.
  const GAP = 12 * IN, SPOTS = [];
  for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) SPOTS.push([(i - row / 2) * GAP, -LONG - row * GAP * 0.8660254]);

  const newPin = (n, x = SPOTS[n - 1][0], z = SPOTS[n - 1][1]) => ({ n, pin: true, x, y: PIN.mid, z, vx: 0, vy: 0, vz: 0, ax: 0, ay: 1, az: 0, wx: 0, wy: 0, wz: 0, im: PIN.im, awake: false, still: 0, gone: false, hit: false });
  const newBall = (x = 0) => ({ pin: false, x, y: BALL.r, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, im: BALL.im, awake: true, still: 0, gone: false, gutter: false });

  /* ---------- Bodies that bump ---------- */
  // How things bounce and rub: [bounce, grip].
  const PIN_PIN = [0.62, 0.16], BALL_PIN = [0.7, 0.12], PIN_FLOOR = [0.35, 0.28], PIN_WALL = [0.5, 0.2], PIN_BACK = [0.12, 0.5], BALL_WALL = [0.3, 0.1];
  // The touching points of one step. The same objects are used again every step, so the phone has nothing to clean up.
  const T_ = []; let nT = 0;
  // a (and b, or null for the lane) touch at px, py, pz. n points from b to a. deep: how far they are into each other.
  function touch(a, b, px, py, pz, nx, ny, nz, deep, mat, grip = mat[1]) {
    const c = T_[nT] || (T_[nT] = {}); nT++;
    c.a = a; c.b = b; c.nx = nx; c.ny = ny; c.nz = nz; c.deep = deep; c.mu = grip; c.jn = 0; c.j1 = 0; c.j2 = 0;
    c.rax = px - a.x; c.ray = py - a.y; c.raz = pz - a.z;
    if (b) { c.rbx = px - b.x; c.rby = py - b.y; c.rbz = pz - b.z; }
    // How fast the two surfaces move past each other here.
    let vx = a.vx + a.wy * c.raz - a.wz * c.ray, vy = a.vy + a.wz * c.rax - a.wx * c.raz, vz = a.vz + a.wx * c.ray - a.wy * c.rax;
    if (b) { vx -= b.vx + b.wy * c.rbz - b.wz * c.rby; vy -= b.vy + b.wz * c.rbx - b.wx * c.rbz; vz -= b.vz + b.wx * c.rby - b.wy * c.rbx; }
    const vn = vx * nx + vy * ny + vz * nz;
    c.vn = vn; c.want = vn < -0.35 ? -mat[0] * vn : 0;
    // The two directions along the surface: first the way it slides, then the one across.
    let tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz, tl = Math.sqrt(tx * tx + ty * ty + tz * tz);
    if (tl < 1e-6) { if (ny > 0.7 || ny < -0.7) { tx = 1 - nx * nx; ty = -nx * ny; tz = -nx * nz; } else { tx = -ny * nx; ty = 1 - ny * ny; tz = -ny * nz; } tl = Math.sqrt(tx * tx + ty * ty + tz * tz); }
    tx /= tl; ty /= tl; tz /= tl;
    c.tx = tx; c.ty = ty; c.tz = tz; c.ux = ny * tz - nz * ty; c.uy = nz * tx - nx * tz; c.uz = nx * ty - ny * tx;
    c.mn = 1 / (weigh(a, c.rax, c.ray, c.raz, nx, ny, nz) + (b ? weigh(b, c.rbx, c.rby, c.rbz, nx, ny, nz) : 0));
    c.m1 = 1 / (weigh(a, c.rax, c.ray, c.raz, tx, ty, tz) + (b ? weigh(b, c.rbx, c.rby, c.rbz, tx, ty, tz) : 0));
    c.m2 = 1 / (weigh(a, c.rax, c.ray, c.raz, c.ux, c.uy, c.uz) + (b ? weigh(b, c.rbx, c.rby, c.rbz, c.ux, c.uy, c.uz) : 0));
  }
  // How easily a body gives way when it is pushed at r in direction n.
  function weigh(o, rx, ry, rz, nx, ny, nz) {
    const cx = ry * nz - rz * ny, cy = rz * nx - rx * nz, cz = rx * ny - ry * nx, q = cx * cx + cy * cy + cz * cz;
    if (!o.pin) return o.im + BALL.ii * q;
    const s = o.ax * cx + o.ay * cy + o.az * cz;
    return o.im + PIN.it * q + (PIN.ia - PIN.it) * s * s;
  }
  function push(o, rx, ry, rz, jx, jy, jz) {
    o.vx += jx * o.im; o.vy += jy * o.im; o.vz += jz * o.im;
    const cx = ry * jz - rz * jy, cy = rz * jx - rx * jz, cz = rx * jy - ry * jx;
    if (!o.pin) { o.wx += BALL.ii * cx; o.wy += BALL.ii * cy; o.wz += BALL.ii * cz; return; }
    const s = (PIN.ia - PIN.it) * (o.ax * cx + o.ay * cy + o.az * cz);
    o.wx += PIN.it * cx + s * o.ax; o.wy += PIN.it * cy + s * o.ay; o.wz += PIN.it * cz + s * o.az;
  }
  // Works out the pushes at every touching point until they agree with each other.
  function settle() {
    for (let k = 0; k < 9; k++) for (let i = 0; i < nT; i++) {
      const c = T_[i], a = c.a, b = c.b;
      for (let d = 0; d < 3; d++) {
        const nx = d === 0 ? c.tx : d === 1 ? c.ux : c.nx, ny = d === 0 ? c.ty : d === 1 ? c.uy : c.ny, nz = d === 0 ? c.tz : d === 1 ? c.uz : c.nz;
        let v = (a.vx + a.wy * c.raz - a.wz * c.ray) * nx + (a.vy + a.wz * c.rax - a.wx * c.raz) * ny + (a.vz + a.wx * c.ray - a.wy * c.rax) * nz;
        if (b) v -= (b.vx + b.wy * c.rbz - b.wz * c.rby) * nx + (b.vy + b.wz * c.rbx - b.wx * c.rbz) * ny + (b.vz + b.wx * c.rby - b.wy * c.rbx) * nz;
        let j;
        if (d === 2) { j = (c.want - v) * c.mn; const o = c.jn; c.jn = o + j > 0 ? o + j : 0; j = c.jn - o; }
        else {
          const max = c.mu * c.jn, o = d ? c.j2 : c.j1; j = o - v * (d ? c.m2 : c.m1); j = j > max ? max : j < -max ? -max : j;
          if (d) c.j2 = j; else c.j1 = j; j -= o;
        }
        if (j === 0) continue;
        push(a, c.rax, c.ray, c.raz, nx * j, ny * j, nz * j);
        if (b) push(b, c.rbx, c.rby, c.rbz, -nx * j, -ny * j, -nz * j);
      }
    }
  }

  /* ---------- What touches what ---------- */
  // A round part (middle cx, cy, cz, radius r) of o against the lane, the gutters, the side walls and the curtain at the back.
  // Behind the pins there is no floor: what goes over the edge falls into the dark.
  function touchRoom(o, cx, cy, cz, r, floor, wall, back, grip) {
    const side = cx < 0 ? -1 : 1, over = cx * side - HALF, past = -cz - DECK;
    if (over <= 0 && past <= 0) { if (cy < r && cy > -0.05) touch(o, null, cx, cy - r, cz, 0, 1, 0, r - cy, floor, grip); }
    else if (over < r && past < r) {
      // Beside the lane or behind it: its edge is a corner to roll over or bump into.
      const ex = over > 0 ? over : 0, ez = past > 0 ? past : 0, ey = cy > 0 ? cy : 0, d = Math.sqrt(ex * ex + ey * ey + ez * ez);
      if (d < r && d > 1e-6) touch(o, null, cx - side * ex, cy - ey, cz + ez, side * ex / d, ey / d, -ez / d, r - d, floor);
    }
    if (over > 0 && past <= 0 && cy < ROUND - DEEP && cy > -DEEP) {
      // In the gutter, which is round: ROUND is how far its bottom is from its middle line.
      const dx = over - ROUND, dy = cy - ROUND + DEEP, d = Math.sqrt(dx * dx + dy * dy);
      if (d + r > ROUND && d > 1e-6) { const nx = -side * dx / d, ny = -dy / d; touch(o, null, cx - nx * r, cy - ny * r, cz, nx, ny, 0, d + r - ROUND, floor); }
    }
    if (cx * side + r > WALL) touch(o, null, side * WALL, cy, cz, -side, 0, 0, cx * side + r - WALL, wall);
    if (-cz + r > BACK) touch(o, null, cx, cy, -BACK, 0, 0, 1, -cz + r - BACK, back);
  }
  // The sweep: a bar that pushes everything in front of it off the back. bar: { z, v (how fast it moves back) }
  function touchBar(o, bar) {
    for (let i = 0; i < BEAD_N; i++) {
      const b = PIN.beads[i], cy = o.y + o.ay * b[0], cz = o.z + o.az * b[0], d = cz + b[1] - bar.z;
      if (d > 0 && cy < 0.4) { touch(o, null, o.x + o.ax * b[0], cy, bar.z, 0, 0, -1, d < 0.02 ? d : 0.02, PIN_WALL); T_[nT - 1].want = bar.v; }
    }
  }
  // A pin on its foot: the lowest point of the round foot, the one across from it, and the two between.
  function touchFoot(o) {
    const bx = o.x - o.ax * PIN.mid, by = o.y - o.ay * PIN.mid, bz = o.z - o.az * PIN.mid;
    if (by > PIN.foot + 0.01 || o.ay < 0.2) return;
    let dx = o.ax * o.ay, dy = o.ay * o.ay - 1, dz = o.az * o.ay, l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (l < 1e-5) { dx = 1; dy = 0; dz = 0; l = 1; }
    dx *= PIN.foot / l; dy *= PIN.foot / l; dz *= PIN.foot / l;
    const ex = o.ay * dz - o.az * dy, ey = o.az * dx - o.ax * dz, ez = o.ax * dy - o.ay * dx;
    for (let k = 0; k < 4; k++) {
      const s = k === 0 ? 1 : k === 1 ? -1 : 0, u = k === 2 ? 1 : k === 3 ? -1 : 0;
      const px = bx + dx * s + ex * u, py = by + dy * s + ey * u, pz = bz + dz * s + ez * u;
      if (py < 0 && py > -0.05 && px < HALF && px > -HALF && pz > -DECK) touch(o, null, px, py, pz, 0, 1, 0, -py, PIN_FLOOR);
    }
  }
  function pinPin(a, b, W) {
    const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
    if (dx * dx + dy * dy + dz * dz > REACH2) return;
    // The two deepest places, so two pins that lie side by side push each other at both ends.
    let d1 = 0, i1 = -1, k1 = 0, d2 = 0, i2 = -1, k2 = 0;
    for (let i = 0; i < BEAD_N; i++) {
      const A = PIN.beads[i], x = dx + a.ax * A[0], y = dy + a.ay * A[0], z = dz + a.az * A[0];
      for (let k = 0; k < BEAD_N; k++) {
        const B = PIN.beads[k], px = x - b.ax * B[0], py = y - b.ay * B[0], pz = z - b.az * B[0], r = A[1] + B[1], q = px * px + py * py + pz * pz;
        if (q >= r * r) continue;
        const d = r - Math.sqrt(q);
        if (d > d1) { if (i1 >= 0 && (i - i1 > 2 || i1 - i > 2)) { d2 = d1; i2 = i1; k2 = k1; } d1 = d; i1 = i; k1 = k; } else if (d > d2 && (i - i1 > 2 || i1 - i > 2)) { d2 = d; i2 = i; k2 = k; }
      }
    }
    for (let q = 0; q < 2; q++) {
      const i = q ? i2 : i1, k = q ? k2 : k1; if (i < 0) break;
      const A = PIN.beads[i], B = PIN.beads[k], x = b.x + b.ax * B[0], y = b.y + b.ay * B[0], z = b.z + b.az * B[0];
      let nx = a.x + a.ax * A[0] - x, ny = a.y + a.ay * A[0] - y, nz = a.z + a.az * A[0] - z; const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (l < 1e-6) continue;
      nx /= l; ny /= l; nz /= l;
      const px = x + nx * B[1], py = y + ny * B[1], pz = z + nz * B[1], deep = q ? d2 : d1;
      if (a.awake && b.awake) touch(a, b, px, py, pz, nx, ny, nz, deep, PIN_PIN);
      else {
        // One of them is at rest. A knock wakes it up, but a pin that only leans on it does not.
        if (a.awake) touch(a, null, px, py, pz, nx, ny, nz, deep, PIN_PIN); else touch(b, null, px, py, pz, -nx, -ny, -nz, deep, PIN_PIN);
        if (T_[nT - 1].vn > -0.04 && deep < 0.002) continue;
        nT--; wake(a); wake(b); touch(a, b, px, py, pz, nx, ny, nz, deep, PIN_PIN);
      }
      if (!q && T_[nT - 1].vn < -0.25) W.ev.push({ k: 'pin', v: -T_[nT - 1].vn, x: a.x, z: a.z });
    }
  }
  function ballPin(a, b, W) {
    const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
    if (dx * dx + dy * dy + dz * dz > 0.12) return;
    let best = 0, at = -1;
    for (let i = 0; i < BEAD_N; i++) { const B = PIN.beads[i], x = dx - b.ax * B[0], y = dy - b.ay * B[0], z = dz - b.az * B[0], r = BALL.r + B[1], q = x * x + y * y + z * z; if (q < r * r) { const d = r - Math.sqrt(q); if (d > best) { best = d; at = i; } } }
    if (at < 0) return;
    const B = PIN.beads[at], x = b.x + b.ax * B[0], y = b.y + b.ay * B[0], z = b.z + b.az * B[0];
    let nx = a.x - x, ny = a.y - y, nz = a.z - z; const l = Math.sqrt(nx * nx + ny * ny + nz * nz); nx /= l; ny /= l; nz /= l;
    wake(b); W.crash = true;
    touch(a, b, x + nx * B[1], y + ny * B[1], z + nz * B[1], nx, ny, nz, best, BALL_PIN);
    if (T_[nT - 1].vn < -0.25) W.ev.push({ k: 'ball', v: -T_[nT - 1].vn, x: b.x, z: b.z });
  }
  function wake(o) { if (!o.awake) { o.awake = true; o.still = 0; o.hit = true; } }

  // How much the lane grips the ball: hardly at first, where it is oiled, and well once it is dry.
  const gripAt = (far) => far < DRY ? OIL : far > DRYER ? GRIP : OIL + (GRIP - OIL) * (far - DRY) / (DRYER - DRY);

  /* ---------- One small step of time ---------- */
  // W: the world of one throw. { ball, pins, t, crash (the ball has hit a pin), ev (what made a sound) }
  function step(W) {
    const dt = STEP, B = W.ball, P = W.pins, all = W.all;
    W.t += dt; nT = 0;
    if (W.bar) W.bar.z -= W.bar.v * dt;
    for (const o of all) if (o.awake && !o.gone) o.vy -= GRAV * dt;
    if (B && !B.gone) {
            touchRoom(B, B.x, B.y, B.z, BALL.r, BALL_LANE, BALL_WALL, PIN_BACK, gripAt(-B.z));
      if (-B.z > LONG - 0.4) for (const p of P) if (!p.gone) ballPin(B, p, W);
    }
    for (let i = 0; i < P.length; i++) {
      const p = P[i]; if (p.gone) continue;
      for (let k = i + 1; k < P.length; k++) if (!P[k].gone && (p.awake || P[k].awake)) pinPin(p, P[k], W);
      if (!p.awake) continue;
      if (W.bar) touchBar(p, W.bar);
      touchFoot(p);
      for (let q = 0; q < BEAD_N; q++) { const b = PIN.beads[q], y = p.y + p.ay * b[0]; if (y < b[1] + 0.02 || p.x > HALF - 0.1 || p.x < 0.1 - HALF || p.z < 0.1 - DECK) touchRoom(p, p.x + p.ax * b[0], y, p.z + p.az * b[0], b[1], PIN_FLOOR, PIN_WALL, PIN_BACK); }
    }
    settle();
    for (let i = 0; i < nT; i++) { // Pull things that are into each other gently apart.
      const c = T_[i], b = c.b, d = (c.deep - 0.0006) * 0.25; if (d <= 0) continue;
      const q = d / (c.a.im + (b ? b.im : 0)), ka = q * c.a.im;
      c.a.x += c.nx * ka; c.a.y += c.ny * ka; c.a.z += c.nz * ka;
      if (b) { const kb = q * b.im; b.x -= c.nx * kb; b.y -= c.ny * kb; b.z -= c.nz * kb; }
    }
    for (const o of all) {
      if (!o.awake || o.gone) continue;
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      if (!o.pin) { if (!o.gutter && (o.x > HALF || o.x < -HALF) && -o.z < DECK && o.y < BALL.r - 0.01) o.gutter = true; if (-o.z > BACK - BALL.r - 0.02 || (-o.z > DECK && o.y < 0)) o.gone = true; continue; }
      const k = 1 - 0.25 * dt; o.wx *= k; o.wy *= k; o.wz *= k;
      const ax = o.ax + (o.wy * o.az - o.wz * o.ay) * dt, ay = o.ay + (o.wz * o.ax - o.wx * o.az) * dt, az = o.az + (o.wx * o.ay - o.wy * o.ax) * dt, l = Math.sqrt(ax * ax + ay * ay + az * az);
      o.ax = ax / l; o.ay = ay / l; o.az = az / l;
      // Lying pins roll to a stop, and one that has been still for a moment goes to sleep.
      if (o.y < 0.1 || o.ay > 0.99) { const r = 1 - 2.2 * dt; o.wx *= r; o.wy *= r; o.wz *= r; o.vx *= 1 - 0.8 * dt; o.vz *= 1 - 0.8 * dt; }
      const e = o.vx * o.vx + o.vy * o.vy + o.vz * o.vz + 0.01 * (o.wx * o.wx + o.wy * o.wy + o.wz * o.wz);
      if (!W.bar && e < (o.ay > 0.9 ? 0.0009 : 0.003)) { o.still += dt; if (o.still > (o.ay > 0.9 && o.ay < 0.9995 ? 0.8 : 0.25)) { o.awake = false; o.vx = o.vy = o.vz = o.wx = o.wy = o.wz = 0; } } else o.still = 0;
      if (o.y < -0.6) o.gone = true;
    }
  }
  const BALL_LANE = [0, 0.2];
  const upright = (p) => !p.gone && p.ay > 0.96 && p.y > PIN.mid - 0.03 && p.y < PIN.mid + 0.05;
  const world = (pins, ball) => ({ ball, pins, all: ball ? [ball, ...pins] : pins.slice(), t: 0, crash: false, ev: [] });
  // Nothing can change any more: the ball is away, and the only pins that still move lie in a gutter or have gone over the edge.
  const quiet = (W) => (!W.ball || W.ball.gone) && !W.pins.some((p) => p.awake && !p.gone && p.y > 0.04);
  /* ---------- A throw ---------- */
  // How fast, which way (sideways per metre forward) and how much side spin (above 0 it bends to the left).
  function launch(ball, speed, slope, spin) {
    const l = Math.sqrt(1 + slope * slope);
    ball.vz = -speed / l; ball.vx = speed * slope / l;
    ball.wx = 0.55 * ball.vz / BALL.r; ball.wz = -0.55 * ball.vx / BALL.r + spin;
  }
  // How far side spin carries a ball sideways before it is at the pins. The same sliding and gripping as in step(), without gutters.
  function bend(speed, spin) {
    const b = newBall(0), dt = 1 / 240; launch(b, speed, 0, spin);
    for (let i = 0; i < 900 && -b.z < LONG - 0.17; i++) {
      const ux = b.vx + b.wz * BALL.r, uz = b.vz - b.wx * BALL.r, u = Math.sqrt(ux * ux + uz * uz);
      if (u > 1e-4) {
        const g = gripAt(-b.z) * GRAV * dt, d = g < u / 3.5 ? g / u : 1 / 3.5, fx = ux * d, fz = uz * d; // 3.5: where sliding ends and rolling begins.
        b.vx -= fx; b.vz -= fz; b.wz -= 2.5 * fx / BALL.r; b.wx += 2.5 * fz / BALL.r;
      }
      b.x += b.vx * dt; b.z += b.vz * dt;
    }
    return b.x;
  }
  // The throw that ends at x = to when it reaches the pins: how far to turn it against the bend.
  const slopeFor = (from, to, speed, spin) => (to - from - bend(speed, spin)) / (LONG - 0.17);

  /* ---------- Where the camera is ----------
     z: metres behind the foul line, y: above the floor, down: how far it looks down (in radians).
     LENS: how long the lens is, in heights of the picture. */
  const EYE = { z: 4.6, y: 1.55, down: 0.1745 }, LENS = 2.16;

  /* ---------- Keeping score ---------- */
  // rolls: how many pins fell with each ball. The ten rounds as they stand on a score sheet: the marks (X, /, - or a
  // number) and the total so far, or null while a strike or a spare still waits for the next balls.
  const MARK = (n) => n === 10 ? 'X' : n ? String(n) : '-';
  function sheet(rolls) {
    const out = []; let i = 0, sum = 0, open = true;
    for (let f = 0; f < 10; f++) {
      const a = rolls[i], b = rolls[i + 1], c = rolls[i + 2], strike = a === 10, spare = !strike && b !== undefined && a + b === 10, marks = [];
      if (a !== undefined) marks.push(MARK(a));
      if (f === 9) {
        if (b !== undefined) marks.push(spare ? '/' : MARK(b));
        if (c !== undefined && (strike || spare)) marks.push(strike && b < 10 && b + c === 10 ? '/' : MARK(c));
      } else if (!strike && b !== undefined) marks.push(spare ? '/' : MARK(b));
      const known = b !== undefined && (!(strike || spare) || c !== undefined);
      if (!known) open = false;
      if (open) sum += a + b + (strike || spare ? c : 0);
      out.push({ marks, total: open ? sum : null });
      i += strike && f < 9 ? 1 : 2;
    }
    return out;
  }
  // What comes next: the round (0 to 9, or 10 when it is all over), which ball of that round, and whether ten new pins stand.
  function turn(rolls) {
    let i = 0;
    for (let f = 0; f < 9; f++) {
      if (rolls[i] === undefined) return { f, ball: 0, fresh: true };
      if (rolls[i] === 10) { i++; continue; }
      if (rolls[i + 1] === undefined) return { f, ball: 1, fresh: false };
      i += 2;
    }
    const [a, b, c] = rolls.slice(i);
    if (a === undefined) return { f: 9, ball: 0, fresh: true };
    if (b === undefined) return { f: 9, ball: 1, fresh: a === 10 };
    if (c === undefined && (a === 10 || a + b === 10)) return { f: 9, ball: 2, fresh: a !== 10 || b === 10 };
    return { f: 10, ball: 0, fresh: true };
  }
  const total = (rolls) => sheet(rolls).reduce((n, r) => r.total === null ? n : r.total, 0);
  // How many strikes in a row a player has just thrown.
  function streak(rolls) { let n = 0; for (let i = rolls.length - 1; i >= 0 && rolls[i] === 10; i--) n++; return n; }
  // A split: pin 1 is down and the pins that stand are in two groups with a gap between them.
  function isSplit(left) {
    if (left.length < 2 || left.includes(1)) return false;
    const seen = [left[0]];
    for (const a of seen) for (const b of left) if (!seen.includes(b)) { const p = SPOTS[a - 1], q = SPOTS[b - 1], dx = p[0] - q[0], dz = p[1] - q[1]; if (dx * dx + dz * dz < GAP * GAP * 1.1) seen.push(b); }
    return seen.length < left.length;
  }

  /* ---------- Sounds ---------- */
  // Short bursts of filtered noise: a low rumble while the ball rolls, a woody crack for every pin that gets hit.
  const sfx = Arcade.sfx;
  let noiseBuf = null, sounds = 0;
  function noise(freq, q, dur, vol, type = 'bandpass') {
    if (!sfx.on || !sfx.ac || vol < 0.003 || sounds > 6) return;
    sounds++;
    try {
      const ac = sfx.ac, t = ac.currentTime;
      if (!noiseBuf) {
        noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.5), ac.sampleRate);
        const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
      g.gain.setValueAtTime(Math.min(vol, 0.6), t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t, Math.random() * 0.3); s.stop(t + dur + 0.02);
    } catch (e) {}
  }
  const tune = (notes, gap, len, type = 'square', vol = 0.045) => notes.forEach((f, i) => setTimeout(() => sfx.tone(f, len, type, vol), i * gap));
  const snd = {
    drop() { noise(280, 0.8, 0.2, 0.4, 'lowpass'); sfx.tone(70, 0.16, 'sine', 0.12, 45); },
    roll(v) { noise(260 + v * 34, 0.7, 0.17, 0.03 + v * 0.011, 'lowpass'); },
    gutter() { noise(240, 0.9, 0.3, 0.35, 'lowpass'); sfx.tone(150, 0.3, 'triangle', 0.06, 70); },
    pin(v) { const k = Math.min(1, v / 5); noise(1300 + Math.random() * 900, 3.2, 0.06 + k * 0.05, 0.07 + k * 0.3); sfx.tone(700 + Math.random() * 500, 0.045, 'triangle', 0.02 + k * 0.05); },
    ball(v) { const k = Math.min(1, v / 8); noise(420, 1.1, 0.16, 0.2 + k * 0.4, 'lowpass'); noise(1700, 2, 0.1, 0.15 + k * 0.25); },
    bar() { noise(300, 1, 0.12, 0.12, 'lowpass'); sfx.tone(180, 0.1, 'triangle', 0.03, 120); },
    set() { [0, 40, 90].forEach((t) => setTimeout(() => noise(900, 3, 0.05, 0.07), t)); },
    strike(n) { const up = Math.min(n - 1, 5); tune([523, 659, 784, 1047, 1319].map((f) => f * (1 + up * 0.0595)), 75, 0.14); },
    spare() { tune([523, 784, 1047], 85, 0.12); },
    split() { tune([330, 247], 150, 0.22, 'triangle', 0.07); },
    tick() { sfx.tone(900, 0.025, 'square', 0.02); },
  };

  /* ---------- The shape of the picture ----------
     Upright on a phone, wide on a computer (and on a phone held sideways), where the lanes next door show too. */
  const view = { W: 400, H: 680, tall: true };
  function layout() {
    const box = Arcade.room && Arcade.room(), r = box ? box.w / Math.max(1, box.h) : innerWidth / Math.max(1, innerHeight); // room: what the site has left for the game under its own bar.
    if (r < 0.95) Object.assign(view, { tall: true, W: 400, H: Math.round(clamp(400 / r, 560, 880)) });
    else Object.assign(view, { tall: false, H: 560, W: Math.round(clamp(560 * r, 700, 1240)) });
  }
  layout();

  /* ---------- The swipe ----------
     path: where the finger was and when, in game pixels and seconds. The ball follows the finger sideways until the
     finger goes up. From there it is a throw: its direction is where the ball goes, its speed is the ball's speed, and
     if it is bent the ball gets side spin and bends the same way. */
  const EDGE = HALF - BALL.r - 0.002; // How far to the side the ball can start.
  const SLOW = 4.7, FAST = 8.2; // The ball's speed for a gentle swipe and for a hard one.
  const RISE = 14; // How far up the finger has to go before it counts as a swipe.
  function readSwipe(path, H) {
    let low = path[0], from = 0;
    path.forEach((p, i) => { if (p.y > low.y) low = p; if (p.y > low.y - RISE) from = i; });
    const s = path[from], e = path[path.length - 1], up = s.y - e.y, dx = e.x - s.x;
    if (up < H * 0.05) return { slow: false };
    let k = path.length - 1; while (k > from && e.t - path[k].t < 0.11) k--;
    const a = path[k], took = Math.max(0.012, e.t - a.t), v = Math.sqrt((e.x - a.x) * (e.x - a.x) + (e.y - a.y) * (e.y - a.y)) / took / H;
    if (v < 0.28) return { slow: up > H * 0.12 }; // The finger had stopped: the ball stays where it is.
    let area = 0;
    for (let i = from; i < path.length - 1; i++) { const p = path[i], q = path[i + 1]; area += (p.x - s.x) * (q.y - s.y) - (q.x - s.x) * (p.y - s.y); }
    const turn_ = -6 * area / (dx * dx + up * up), bent = turn_ < 0 ? -turn_ : turn_; // About how far the swipe turned, in radians. To the left is above 0.
    return {
      speed: SLOW + (FAST - SLOW) * clamp((v - 0.5) / 1.9, 0, 1),
      aim: clamp(dx / up, -1, 1) * 1.6, // Metres to the side at the pins. A swipe straight up goes straight along the lane.
      spin: clamp((bent - 0.16) * 34, 0, 32) * (turn_ < 0 ? -1 : 1),
    };
  }

  /* ---------- The game ---------- */
  const FRONT = 0.36; // The sweep comes down this far in front of pin 1.
  const ORD = ['', '', 'DOUBLE!', 'TURKEY!'];
  let last = null; // The game mode you played last.
  const game = {
    get W() { layout(); return view.W; }, get H() { return view.H; },
    color: 'var(--cyan)', title: 'Jurtu Bowling', label: 'Points', quietScore: true, noBoard: true, letGoAt: true,
    ownQuality: 1, lowest: false, // The shell leaves the picture quality to this game (see quality()); lowest: it can't go lighter.
    hint: 'Swipe up on the lane to throw. Bend the swipe to bend the ball. Or <kbd>←</kbd><kbd>→</kbd> to move, <kbd>Space</kbd> to stop the arrow, <kbd>Space</kbd> again to stop the power (hold <kbd>←</kbd> or <kbd>→</kbd> then to bend the ball)',
    // Closing the game gives the 3D picture's memory back (see Arcade.free3d). draw() builds it again next time.
    stop() { lastQ = null; if (G) { if (Arcade.free3d) Arcade.free3d(G.r); G = null; } },
    reset() {
      if (failed && !T) load3d();
      this.t = 0; this.keys = {}; this.path = null; this.trail = null; this.note = null; this.tip = null; this.bits = [];
      this.players = [{ name: 'YOU', rolls: [], me: true }]; this.who = 0;
      setScore(0);
      this.sign = ''; this.rack(); this.ready();
    },
    get me() { return this.players[this.who]; },
    // Ten new pins.
    rack() { this.pins = SPOTS.map((s, i) => newPin(i + 1)); this.count = 10; },
    // The ball is back and the player can aim.
    ready() {
      const n = turn(this.me.rolls);
      this.round = n.f; this.nth = n.ball;
      this.phase = 'aim'; this.pt = 0; this.x = clamp(this.x || 0, -EDGE, EDGE); this.ball = newBall(this.x); this.world = null; this.crash = 0;
      this.step = 0; this.swing = 0; this.power = 0; this.swept = true;
      this.standing = this.pins.filter(upright).length;
    },

    /* ---------- Aiming and throwing ---------- */
    press(down) {
      if (down) { if (this.phase === 'aim' && !this.step) this.path = []; return; }
      const path = this.path; this.path = null;
      if (!path || path.length < 2 || this.phase !== 'aim') return;
      const s = readSwipe(path, this.H);
      if (s.speed) { this.trail = { path, t: 0 }; this.throw(clamp(this.x + s.aim, -1.4, 1.4), s.speed, s.spin); }
      else if (s.slow) this.tip = { text: 'SWIPE FASTER', t: 0 };
    },
    point(p) {
      const path = this.path; if (!path) return;
      const was = path[path.length - 1], now = this.t + Arcade.lag(), q = { x: p.x, y: p.y, t: was && was.t > now ? was.t : now }; // On a very slow phone the game's clock falls behind: time never goes back here.
      path.push(q);
      // Down low the finger moves the ball sideways, without a jump when it first lands. Once it goes up the ball stays put.
      if (path.length === 1) { this.low = q.y; this.hold = this.x - q.x / this.wide(); return; }
      if (q.y > this.low) this.low = q.y;
      if (q.y > this.low - RISE) this.x = clamp(this.hold + q.x / this.wide(), -EDGE, EDGE); else this.hold = this.x - q.x / this.wide();
      this.ball.x = this.x;
    },
    cancel() { this.path = null; },
    // Game pixels per metre where the ball lies.
    wide() { return LENS * this.H / EYE.z; },
    key(e, down) {
      const k = e.code === 'KeyA' ? 'ArrowLeft' : e.code === 'KeyD' ? 'ArrowRight' : e.code;
      this.keys[k] = down;
      if (!down || e.repeat || this.phase !== 'aim' || this.path) return;
      if (k === 'Space' || k === 'Enter' || k === 'ArrowUp') {
        // First press: the arrow swings from side to side. Second: it stops, and the power goes up and down. Third: the throw.
        this.step++; this.stepT = 0; snd.tick();
        if (this.step === 3) {
          const bent = (this.keys.ArrowLeft ? 1 : 0) - (this.keys.ArrowRight ? 1 : 0);
          this.throw(clamp(this.x + this.swing, -1.4, 1.4), SLOW + (FAST - SLOW) * this.power, bent * 22);
        }
      }
    },
    // to: where the ball should be when it reaches the pins, in metres from the middle.
    throw(to, speed, spin) {
      const b = this.ball = newBall(this.x);
      launch(b, speed, slopeFor(this.x, to, speed, spin), spin);
      this.pins = this.pins.filter(upright);
      this.world = world(this.pins, b); this.standing = this.pins.length;
      this.phase = 'roll'; this.pt = 0; this.acc = 0; this.crash = 0; this.speed = speed; this.rumble = 0; this.thrown = (this.thrown || 0) + 1;
      snd.drop();
    },

    /* ---------- Every frame ---------- */
    update(dt) {
      this.t += dt; this.pt += dt;
      if (this.tip && (this.tip.t += dt) > 1.6) this.tip = null;
      if (this.note) { this.note.t += dt; if (this.note.t > this.note.long) this.note = null; }
      if (this.phase === 'aim') this.aim(dt);
      else if (this.phase === 'roll') this.run(dt);
      else if (this.phase === 'look') { this.go(dt); if (this.pt > this.look) this.clear(); }
      else if (this.phase === 'clear') this.sweep(dt);
      else if (this.phase === 'end') { this.go(dt); if (this.pt > 1.6) this.finishNow(); }
    },
    aim(dt) {
      const side = (this.keys.ArrowRight ? 1 : 0) - (this.keys.ArrowLeft ? 1 : 0);
      if (!this.step) { if (side) { this.x = clamp(this.x + side * dt * 0.42, -EDGE, EDGE); this.ball.x = this.x; } return; }
      this.stepT += dt;
      // Both go to and fro: up in one time, back in the next.
      const zig = (t, long) => { let k = t / long; k -= 2 * Math.floor(k / 2); return k < 1 ? k : 2 - k; };
      if (this.step === 1) this.swing = (zig(this.stepT + 0.45, 0.9) - 0.5) * 1.1;
      else this.power = zig(this.stepT, 0.7);
    },
    // Moves the ball and the pins along in their small steps.
    go(dt) {
      const W = this.world; if (!W) return;
      this.acc += dt; let n = 0;
      while (this.acc >= STEP && n++ < 60) { step(W); this.acc -= STEP; }
      if (n > 60) this.acc = 0; // A very slow moment: the game slows down instead of skipping.
      for (const e of W.ev) { if (e.k === 'ball') snd.ball(e.v); else snd.pin(e.v); }
      W.ev.length = 0;
    },
    run(dt) {
      const W = this.world, b = W.ball, was = b.gutter;
      this.go(W.crash && this.crash < 0.6 ? dt * 0.5 : dt); // Half speed for a moment when the ball meets the pins.
      if (W.crash) this.crash += dt;
      if (!was && b.gutter) snd.gutter();
      if (!b.gone && !W.crash) { this.rumble -= dt; if (this.rumble <= 0) { this.rumble = 0.075; snd.roll(-b.vz); } }
      if (b.gone && (quiet(W) || W.t > 7) && (this.crash > 1.1 || !W.crash)) this.score();
    },
    // Counts the pins that fell and says what it was.
    score() {
      const left = this.pins.filter(upright), down = this.standing - left.length, me = this.me, fresh = this.standing === 10;
      me.rolls.push(down);
      const n = streak(me.rolls), all = !left.length;
      let text = down ? String(down) : 'MISS', col = '#ffffff', long = 0.75;
      if (all && fresh) { text = n > 3 ? n + ' IN A ROW!' : ORD[n] || 'STRIKE!'; col = '#5ce1e6'; long = 1.7; snd.strike(n); this.confetti(); }
      else if (all) { text = 'SPARE!'; col = '#ffd56b'; long = 1.4; snd.spare(); }
      else if (!down && this.ball.gutter) { text = 'GUTTER BALL'; col = '#ff6b9a'; long = 1; }
      else if (fresh && isSplit(left.map((p) => p.n))) { text = 'SPLIT!'; col = '#ff6b9a'; long = 1.1; snd.split(); }
      this.say(text, col, long + 0.5); this.sign = all ? text : '';
      this.look = long; this.phase = 'look'; this.pt = 0;
      setScore(total(me.rolls));
    },
    say(text, col, long) { this.note = { text, col, t: 0, long }; },
    // The machine: pins that still stand are lifted for the next ball, the bar sweeps the rest away, and the pins come down.
    clear() {
      const next = turn(this.me.rolls);
      if (next.f > 9) { this.phase = 'end'; this.pt = 0; return; }
      this.phase = 'clear'; this.pt = 0; this.next = next; this.swept = false; this.set = false; this.sign = '';
      this.kept = next.fresh ? [] : this.pins.filter(upright);
      const gone = this.pins.filter((p) => !p.gone && !this.kept.includes(p));
      let z = FRONT - LONG;
      for (const p of gone) { p.awake = true; p.still = 0; if (p.z + 0.25 > z) z = p.z + 0.25; }
      this.world = world(gone, null); this.bar = { z: Math.min(z, 1.5 - LONG), y: 1.1, from: 0 }; this.bar.from = this.bar.z;
      snd.bar();
    },
    sweep(dt) {
      const t = this.pt, bar = this.bar, W = this.world, ease = (k) => k * k * (3 - 2 * k), part = (a, b) => ease(clamp((t - a) / (b - a), 0, 1));
      bar.y = 1.1 - 0.95 * part(0, 0.22) + 0.95 * part(1.2, 1.45);
      this.lift = part(0.1, 0.36);
      if (t > 0.36 && !this.swept) { W.bar = W.bar || { z: bar.from, v: (bar.from + DECK + 0.14) / 0.55 }; if (W.bar.z <= -DECK - 0.1) { W.bar.v = 0; this.swept = true; } }
      if (W.bar) bar.z = Math.max(W.bar.z, -DECK - 0.1);
      this.go(dt);
      if (this.swept) bar.z = -DECK - 0.1 + (bar.from + DECK + 0.1) * part(0.98, 1.2);
      if (t > 0.98 && !this.set) {
        this.set = true; snd.set();
        // The pins come down again: ten new ones, or the ones that stood, straight up where they were.
        if (this.next.fresh) this.rack(); else { this.pins = this.kept.map((p) => newPin(p.n, p.x, p.z)); }
        this.kept = this.pins;
      }
      if (this.set) this.lift = 1 - part(1.0, 1.36);
      if (t > 1.45) { this.lift = 0; this.ready(); }
    },
    finishNow() {
      if (this.phase !== 'end') return;
      this.phase = 'done';
      over({ score: total(this.players[0].rolls) });
    },
    // Little neon squares that fly up after a strike.
    confetti() {
      if (calm()) return;
      const cols = ['#ff4fa0', '#3fe0ef', '#ffd56b', '#b8e65c', '#a78bfa'];
      for (let i = 0; i < 70; i++) this.bits.push({ x: this.W * (0.5 + (Math.random() - 0.5) * 0.5), y: this.H * 0.5, vx: (Math.random() - 0.5) * this.W * 1.3, vy: -this.H * (0.35 + Math.random() * 0.75), s: 4 + Math.random() * 6, c: cols[i % 5], t: 0, l: 0.9 + Math.random() * 0.7 });
    },

    /* ---------- Drawing ---------- */
    draw() {
      sounds = 0;
      const { W, H } = this;
      if (!G && T && !failed) setup();
      if (!G) {
        ctx.fillStyle = '#07061a'; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = C.ink; ctx.font = font(12); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(failed ? "3D DIDN'T LOAD" : 'TURNING ON THE LIGHTS...', W / 2, H / 2);
        if (failed) { ctx.font = font(8); ctx.fillStyle = C.muted; ctx.fillText(T ? "This device can't show 3D games" : 'Check your connection and try again', W / 2, H / 2 + 24); }
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        return;
      }
      const now = performance.now(), dt = Math.min(0.1, (now - (G.last || now)) / 1000); G.last = now;
      // A phone that can't keep up gets a lighter picture (see quality()), if that helps (see Arcade.gfx.step). Judged on 3 seconds of play.
      if (dt > 0) { G.watch += dt; G.lag = G.lag * 0.95 + dt * 0.05; if (G.watch > 3 && Arcade.gfx && Arcade.gfx.step) { const q = Arcade.gfx.step('bowling', G, G.lag, 1 / 36); if (q !== G.q) { quality(q); G.lag = 1 / 60; } G.watch = 0; } }
      const most = [150e3, 330e3, 620e3, 1150e3][G.q + 1], cw = Math.round(Math.min(ctx.canvas.width, Math.sqrt(most * W / H))), ch = Math.round(cw * H / W);
      if (G.cw !== cw || G.ch !== ch) { G.cw = cw; G.ch = ch; G.r.setSize(cw, ch, false); G.cam.aspect = W / H; G.cam.updateProjectionMatrix(); }
      this.camera(dt); this.place3d(dt); this.lights(dt);
      G.r.render(G.scene, G.cam);
      if (G.r.getContext().isContextLost()) { ctx.fillStyle = '#07061a'; ctx.fillRect(0, 0, W, H); }
      ctx.drawImage(G.r.domElement, 0, 0, W, H);
      this.hud(dt);
    },
    // Behind the ball while you aim. It follows the ball down the lane, stops in front of the pins, and glides back.
    camera(dt) {
      const near = this.phase === 'look' || this.phase === 'end' || this.phase === 'done' || (this.phase === 'clear' && this.pt < 0.3);
      const to = near ? 1 : this.phase === 'roll' ? clamp(-this.ball.z / (LONG * 0.9), 0, 1) : 0, c = G.eye;
      if (c.k === null) { c.k = to; c.x = 0; }
      c.k += (to - c.k) * (1 - Math.exp(-dt * (this.phase === 'roll' ? 6 : 4.5)));
      const aim = this.phase === 'aim' || this.phase === 'roll' ? this.ball.x * 0.42 * (1 - c.k) : 0;
      c.x += (aim - c.x) * (1 - Math.exp(-dt * 9));
      const stop = view.tall ? { y: 1.5, z: 4.9 - LONG, down: 0.2 } : { y: 1.42, z: 3.8 - LONG, down: 0.235 }, mix = (a, b) => a + (b - a) * c.k;
      G.cam.position.set(c.x, mix(EYE.y, stop.y), mix(EYE.z, stop.z));
      G.cam.rotation.set(-mix(EYE.down, stop.down), 0, 0);
    },
    // Puts the pins, the ball, their shadows, the bar and the dots on the lane where the game has them.
    place3d(dt) {
      const { pin, pin2, shade, dots, ball, ball2, m4, q4, v1, v2, up } = G, hide = G.none;
      let n = 0;
      const put = (p, lift) => {
        if (n > 9) return;
        const y = p.y + lift, a = Math.sqrt(p.ax * p.ax + p.az * p.az);
        q4.setFromUnitVectors(up, v1.set(p.ax, p.ay, p.az)); m4.compose(v2.set(p.x, y, p.z), q4, G.one); pin.setMatrixAt(n, m4);
        const over_ = p.x < HALF && p.x > -HALF && p.z > -DECK; // Only the lane itself is shiny enough to mirror.
        if (over_ && y > 0.03 && y < 0.5) pin2.setMatrixAt(n, m4); else pin2.setMatrixAt(n, hide);
        // The shadow gets as long as the pin when it lies down, and fades as it flies up.
        if (over_ && y < 0.55) { q4.setFromAxisAngle(up, Math.atan2(p.ax, p.az)); const k = 1 - clamp((y - PIN.mid) / 0.4, 0, 1) * 0.6; m4.compose(v2.set(p.x + p.ax * 0.03, 0.004, p.z + p.az * 0.03), q4, v1.set(0.2 * k, 1, (0.2 + a * 0.26) * k)); shade.setMatrixAt(n, m4); } else shade.setMatrixAt(n, hide);
        n++;
      };
      const up_ = (this.lift || 0) * 1.0;
      if (this.phase === 'clear' && !this.set) { for (const p of this.world.pins) if (!p.gone) put(p, 0); for (const p of this.kept) put(p, up_); }
      else for (const p of this.pins) if (!p.gone) put(p, this.phase === 'clear' ? up_ : 0);
      for (let i = n; i < 10; i++) { pin.setMatrixAt(i, hide); pin2.setMatrixAt(i, hide); shade.setMatrixAt(i, hide); }
      // The ball turns as fast as it really spins.
      const b = this.ball, show = !b.gone && this.phase !== 'clear' && this.phase !== 'end' && this.phase !== 'done';
      ball.visible = show;
      if (show) {
        const w = Math.sqrt(b.wx * b.wx + b.wy * b.wy + b.wz * b.wz);
        if (this.phase === 'roll' && w > 0.01) { q4.setFromAxisAngle(v1.set(b.wx / w, b.wy / w, b.wz / w), w * dt); ball.quaternion.premultiply(q4); }
        else if (this.phase === 'aim' && this.pt < 0.1) ball.quaternion.copy(G.rest);
        const pop_ = this.phase === 'aim' ? clamp(this.pt / 0.22, 0, 1) : 1;
        ball.position.set(b.x, b.y - (1 - pop_) * 0.25, b.z);
      }
      const flat = show && b.x < HALF && b.x > -HALF && b.z > -DECK;
      ball2.visible = flat; if (flat) { ball2.position.copy(ball.position); ball2.quaternion.copy(ball.quaternion); }
      if (flat) m4.compose(v2.set(b.x + 0.015, 0.004, b.z + 0.02), q4.identity(), v1.set(0.33, 1, 0.33)); shade.setMatrixAt(10, flat ? m4 : hide);
      pin.instanceMatrix.needsUpdate = pin2.instanceMatrix.needsUpdate = shade.instanceMatrix.needsUpdate = true;
      // Dots: straight ahead while you aim.
      const aiming = this.phase === 'aim', busy = this.path || this.step || this.keys.ArrowLeft || this.keys.ArrowRight;
      G.dotsOn += ((aiming ? busy ? 0.8 : 0.3 : 0) - G.dotsOn) * Math.min(1, dt * 9); G.dotMat.opacity = G.dotsOn; dots.visible = G.dotsOn > 0.02;
      if (aiming) {
        const slope = this.step ? this.swing / LONG : 0;
        for (let i = 0; i < 30; i++) { const z = 0.36 + i * 0.24; if (z < LONG - 0.25) m4.compose(v2.set(this.x + slope * z, 0.006, -z), q4.identity(), v1.set(0.026, 1, 0.045)); dots.setMatrixAt(i, z < LONG - 0.25 ? m4 : hide); }
        dots.instanceMatrix.needsUpdate = true;
      }
      // A line of light where the ball went. Its bright end is at the ball.
      const way = G.trail; if (aiming || this.phase === 'clear') { if (aiming) way.length = 0; G.ribMat.opacity = Math.max(0, G.ribMat.opacity - dt * 4); }
      if (this.phase === 'roll') {
        G.ribMat.opacity = 1;
        if (flat && (!way.length || way[way.length - 1][1] - b.z > 0.2) && way.length < TRAIL) way.push([b.x, b.z]);
        const pos = G.ribbon.attributes.position, n_ = way.length;
        for (let i = 0; i < TRAIL; i++) {
          const k = i - (TRAIL - n_), p = way[Math.max(0, k)] || [b.x, b.z], end = i === TRAIL - 1 && flat, x = end ? b.x : p[0], z = end ? b.z : p[1], w = 0.06 * Math.min(1, Math.max(0, k + 1) / 5);
          pos.setXYZ(i * 2, x - w, 0.008, z); pos.setXYZ(i * 2 + 1, x + w, 0.008, z);
        }
        pos.needsUpdate = true;
      }
      G.rib.visible = G.ribMat.opacity > 0.02 && way.length > 1;
      const bar = this.bar; G.bar.visible = this.phase === 'clear' && !!bar; if (G.bar.visible) G.bar.position.set(0, bar.y, bar.z);
    },
    // The neon: it breathes a little, and goes wild after a strike. The sign says what you threw.
    lights() {
      const party = this.phase === 'look' && this.sign ? 1 : 0, t = this.t, still = calm();
      const beat = party && !still ? (Math.floor(t * 9) % 2 ? 1.9 : 0.55) : 1 + (still ? 0 : Math.sin(t * 1.7) * 0.05);
      G.neon[0].color.copy(G.pink).multiplyScalar(beat); G.neon[1].color.copy(G.cyan).multiplyScalar(party && !still ? 2.45 - beat : beat);
      const say = this.sign || '', flip = party && !still ? Math.floor(t * 6) % 2 : 0;
      if (G.said !== say || G.flip !== flip) { G.said = say; G.flip = flip; paintSign(say, flip); }
    },

    /* ---------- On top of the picture ---------- */
    hud(dt) {
      const { W, H } = this;
      this.scores();
      // The finger's trail: a line of neon that fades.
      const trail = this.path && this.path.length > 1 ? this.path : this.trail && this.trail.path;
      if (this.trail && (this.trail.t += dt) > 0.45) this.trail = null;
      if (trail) {
        const a = this.path ? 1 : 1 - (this.trail ? this.trail.t / 0.45 : 1), pts = trail.slice(-26);
        ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
        for (const [w, c, o] of [[13, '#ff4fa0', 0.28], [6, '#ff8fc4', 0.6], [2.5, '#ffffff', 0.95]]) {
          ctx.strokeStyle = c; ctx.lineWidth = w; ctx.globalAlpha = o * Math.max(0, a); ctx.beginPath();
          pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
        }
        ctx.restore();
      }
      if (this.phase === 'aim') this.help();
      if (this.phase === 'roll' && this.pt < 1.1) { ctx.globalAlpha = clamp((1.1 - this.pt) * 3, 0, 1); this.pill(Math.round(this.speed * 3.6) + ' KM/H', W / 2, H - 30, 10, '#5ce1e6'); ctx.globalAlpha = 1; }
      for (const b of this.bits) { b.t += dt; b.vy += H * 1.5 * dt; b.x += b.vx * dt; b.y += b.vy * dt; ctx.globalAlpha = clamp((b.l - b.t) * 3, 0, 1); ctx.fillStyle = b.c; ctx.fillRect(b.x, b.y, b.s, b.s); }
      ctx.globalAlpha = 1; this.bits = this.bits.filter((b) => b.t < b.l && b.y < H + 20);
      if (this.note) this.shout();
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    },
    // What to do, for as long as it is new to you: a finger that shows the swipe.
    help() {
      const { W, H } = this;
      if (this.step) {
        this.pill(this.step === 1 ? 'SPACE: STOP THE ARROW' : 'SPACE: THROW', W / 2, H - 30, 9, '#ffffff');
        if (this.step === 2) { const w = 190, x = W / 2 - w / 2, y = H - 78; ctx.fillStyle = 'rgba(10,8,26,.8)'; rr(x - 5, y - 5, w + 10, 24, 8); ctx.fill(); const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, '#3fe0ef'); g.addColorStop(1, '#ff4fa0'); ctx.fillStyle = g; rr(x, y, Math.max(8, w * this.power), 14, 5); ctx.fill(); }
        return;
      }
      if (this.tip) { this.pill(this.tip.text, W / 2, H - 30, 10, '#ffd56b'); return; }
      if ((this.thrown || 0) > 2 || this.path) return;
      this.pill('SWIPE UP TO THROW', W / 2, H - 30, 10, '#ffffff');
      const k = (this.t % 1.7) / 1.1; if (k > 1 || calm()) return;
      const x = W / 2 + (this.x - G.eye.x) * this.wide(), y0 = H * 0.86, y = y0 - H * 0.3 * k * k;
      ctx.globalAlpha = Math.min(1, k * 6, (1 - k) * 4);
      const g = ctx.createLinearGradient(0, y0, 0, y); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,.55)'); ctx.strokeStyle = g; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.beginPath(); ctx.arc(x, y, 13, 0, 7); ctx.fill(); ctx.strokeStyle = '#ff4fa0'; ctx.lineWidth = 3; ctx.stroke();
      ctx.globalAlpha = 1;
    },
    pill(text, x, y, size, col) {
      ctx.font = font(size); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(text).width + size * 2.6;
      ctx.fillStyle = 'rgba(10,8,26,.8)'; rr(x - w / 2, y - size * 1.25, w, size * 2.5, size * 1.25); ctx.fill();
      ctx.fillStyle = col; ctx.fillText(text, x, y + 1);
    },
    // The big word after a throw.
    shout() {
      const n = this.note, { W, H } = this, k = clamp(n.t / 0.2, 0, 1), s = calm() ? 1 : 1 + 0.9 * (1 - k) * (1 - k), out = clamp((n.long - n.t) * 5, 0, 1);
      let size = view.tall ? 34 : 44; ctx.font = font(size); const w = ctx.measureText(n.text).width; if (w > W * 0.92) size *= W * 0.92 / w;
      ctx.save(); ctx.globalAlpha = Math.min(k * 2, 1) * out; ctx.translate(W / 2, H * 0.44); ctx.scale(s, s);
      ctx.font = font(size); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(7,6,26,.85)'; ctx.lineWidth = size * 0.42; ctx.strokeText(n.text, 0, 0);
      ctx.strokeStyle = n.col === '#ffffff' ? '#ff4fa0' : n.col; ctx.lineWidth = size * 0.2; ctx.strokeText(n.text, 0, 0);
      ctx.fillStyle = '#ffffff'; ctx.fillText(n.text, 0, 0);
      ctx.restore();
    },
    // The score sheet: ten boxes, as on the screen over a real lane.
    scores() {
      const { W } = this, rows = sheet(this.me.rolls), tall = view.tall, gap = tall ? 2 : 4, h = tall ? 44 : 54, y = 7;
      const all = Math.min(W - 10, 760), last_ = tall ? 1.45 : 1.3, w = (all - gap * 9) / (9 + last_), x0 = (W - all) / 2, big = tall ? 10 : 13, small = tall ? 5 : 8;
      ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      for (let f = 0; f < 10; f++) {
        const x = x0 + f * (w + gap), bw = f === 9 ? w * last_ : w, r = rows[f], on = f === this.round && this.phase !== 'done';
        ctx.fillStyle = on ? 'rgba(24,18,54,.94)' : 'rgba(10,8,26,.8)'; rr(x, y, bw, h, 5); ctx.fill();
        ctx.strokeStyle = on ? '#5ce1e6' : 'rgba(255,255,255,.2)'; ctx.lineWidth = on ? 2 : 1; ctx.stroke();
        ctx.font = font(small); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.textAlign = 'left'; ctx.fillText(f + 1, x + 4, y + small / 2 + 4.5); ctx.textAlign = 'center';
        ctx.font = font(big);
        const step_ = big * 1.22, right = x + bw - big * 0.72, slots = f === 9 ? 3 : 2;
        r.marks.forEach((m, i) => {
          const at = f < 9 && m === 'X' ? 1 : i; // A strike goes in the second place.
          ctx.fillStyle = m === 'X' || m === '/' ? '#ff6b9a' : '#ffd56b'; ctx.fillText(m, right - (slots - 1 - at) * step_, y + h * 0.31);
        });
        if (r.total !== null) { ctx.fillStyle = '#ffffff'; ctx.fillText(r.total, x + bw / 2, y + h * 0.73); }
      }
    },
  };
  // A box with round corners, ready to fill or draw round.
  function rr(x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  /* ---------- The alley in 3D ---------- */
  const PITCH = 1.72, LANES = 7; // From the middle of one lane to the middle of the next, and how many there are.
  const TRAIL = 40; // The most places the ball's line of light remembers.
  const SIGN = { low: 0.87, high: 1.63, z: 0.06 - LONG, w: 3 };
  let G = null, lastQ = null;
  function canvasTex(w, h, draw, rx = 0, ry = 0) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    if (rx) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); }
    return t;
  }
  // The alien from jurtu's own icon.
  function alien(g, x, y, k, col = '#b8e65c') {
    g.fillStyle = col; [[1, 0, 10, 3], [0, 3, 12, 3], [0, 6, 2, 3], [10, 6, 2, 3]].forEach(([a, b, c, d]) => g.fillRect(x + a * k, y + b * k, c * k, d * k));
    g.fillStyle = '#15111f'; [[3, 4, 2, 1], [7, 4, 2, 1]].forEach(([a, b, c, d]) => g.fillRect(x + a * k, y + b * k, c * k, d * k));
  }
  function setup() {
    if (lastQ === null) lastQ = Arcade.gfx ? Arcade.gfx.start('bowling', 2, -1) : 2;
    try { G = { r: new T.WebGLRenderer({ antialias: lastQ >= 0, powerPreference: 'high-performance', preserveDrawingBuffer: true }) }; } catch (e) { failed = true; G = null; return; }
    const r = G.r, rnd = seeded(7), R = (a, b) => a + (b - a) * rnd();
    r.setPixelRatio(1); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
    G.lag = 1 / 60; G.watch = 0; G.eye = { k: null, x: 0 }; G.dotsOn = 0; G.trail = [];
    G.m4 = new T.Matrix4(); G.none = new T.Matrix4().makeScale(0, 0, 0); G.q4 = new T.Quaternion(); G.v1 = new T.Vector3(); G.v2 = new T.Vector3(); G.up = new T.Vector3(0, 1, 0); G.one = new T.Vector3(1, 1, 1);
    const S = G.scene = new T.Scene(); S.background = new T.Color('#07061a'); S.fog = new T.Fog('#07061a', 13, 30);
    G.cam = new T.PerspectiveCamera(2 * Math.atan(0.5 / LENS) * 180 / Math.PI, 1, 0.1, 40);
    // A small room of lamps, so shiny things have something to mirror.
    try {
      const pm = new T.PMREMGenerator(r), env = new T.Scene(); env.background = new T.Color('#0b0920');
      for (const [c, k, x, y, z, w, h, d] of [['#ffffff', 6, 0, 6, 0, 3, 0.2, 3], ['#5ce1e6', 7, -6, 2, 0, 0.2, 3, 10], ['#ff4fa0', 7, 6, 2, 0, 0.2, 3, 10], ['#ffffff', 5, 0, 2, -8, 4, 1.4, 0.2], ['#a78bfa', 3, 0, 3, 8, 6, 1, 0.2]]) { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k) })); m.position.set(x, y, z); env.add(m); }
      S.environment = pm.fromScene(env, 0.03).texture; pm.dispose();
    } catch (e) {}
    S.add(new T.HemisphereLight('#b9b4ff', '#3a2a4a', 0.6));
    const key = new T.DirectionalLight('#fff4e4', 1.9); key.position.set(-1.6, 5, 5.5); S.add(key);

    const glow = (c) => new T.MeshBasicMaterial({ color: c, toneMapped: false });
    G.pink = new T.Color('#ff4fa0').multiplyScalar(1.5); G.cyan = new T.Color('#3fe0ef').multiplyScalar(1.5);
    G.neon = [glow(G.pink.clone()), glow(G.cyan.clone())];
    const gold = glow(new T.Color('#ffd56b').multiplyScalar(1.4));
    const M = new T.Group(), M2 = new T.Group(); M2.scale.y = -1; S.add(M, M2); // M2 is upside down under the lanes: that is the mirror picture in the shiny wood.
    const m4 = G.m4, at = (x, y, z) => m4.makeTranslation(x, y, z);
    const many = (geo, mat, n, group, place) => { const m = new T.InstancedMesh(geo, mat, n); m.frustumCulled = false; for (let i = 0; i < n; i++) { place(i); m.setMatrixAt(i, m4); } group.add(m); return m; };
    const mid = (LANES - 1) / 2, laneX = (i) => (i - mid) * PITCH;

    /* The wood. The light over the pins is painted in, and so are the arrows and the dots. */
    const wood = (g, w, h, n, dark) => {
      for (let i = 0; i < n; i++) {
        g.fillStyle = `hsl(${26 + R(-5, 5)},${R(64, 76)}%,${dark + R(-5, 5)}%)`; g.fillRect(i * w / n, 0, w / n + 1, h);
        for (let k = 0; k < 10; k++) { g.fillStyle = `rgba(70,30,5,${R(0.02, 0.09)})`; g.fillRect(i * w / n + R(0, w / n), R(0, h), R(1, 2), R(h * 0.05, h * 0.3)); }
        g.fillStyle = 'rgba(50,20,5,.3)'; g.fillRect(i * w / n, 0, 1, h);
        for (let y = R(0, h * 0.4); y < h; y += R(h * 0.2, h * 0.5)) g.fillRect(i * w / n, y, w / n, 1.5);
      }
    };
    const laneTex = canvasTex(512, 2048, (g, w, h) => {
      wood(g, w, h, 26, 46);
      const y = (z) => h - z / DECK * h; // z: metres past the foul line.
      const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(255,214,150,.3)'); q.addColorStop(0.15, 'rgba(255,205,140,.22)'); q.addColorStop(0.32, 'rgba(24,6,34,.14)'); q.addColorStop(0.6, 'rgba(24,6,34,.36)'); q.addColorStop(1, 'rgba(24,6,34,.1)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
      g.fillStyle = '#3d1809';
      for (let i = -3; i <= 3; i++) { const x = w / 2 + i * w / 8, b = y(2.35 - Math.abs(i) * 0.2); g.beginPath(); g.moveTo(x, b - 38); g.lineTo(x + 15, b + 20); g.lineTo(x, b + 6); g.lineTo(x - 15, b + 20); g.fill(); }
      for (let i = -4; i <= 4; i++) if (i) { g.beginPath(); g.ellipse(w / 2 + i * w / 11, y(0.85), 6, 9, 0, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(30,12,4,.55)'; for (const [x, z] of SPOTS) { g.beginPath(); g.ellipse(w / 2 + x / (2 * HALF) * w, y(-z), 13, 13 * (h / DECK) / (w / (2 * HALF)), 0, 0, 7); g.fill(); }
    });
    G.lane = new T.MeshStandardMaterial({ map: laneTex, roughness: 0.32, envMapIntensity: 0.3, transparent: true, opacity: 0.86 });
    const flat = (w, l) => { const g = new T.PlaneGeometry(w, l); g.rotateX(-Math.PI / 2); return g; };
    many(flat(2 * HALF, DECK), G.lane, LANES, S, (i) => at(laneX(i), 0, -DECK / 2)).renderOrder = 1;
    // The floor you stand on.
    const wide = LANES * PITCH, startTex = canvasTex(512, 1024, (g, w, h) => { wood(g, w, h, 24, 34); g.fillStyle = 'rgba(14,6,34,.42)'; g.fillRect(0, 0, w, h); }, wide / 1.4, 2.4);
    const start = new T.Mesh(flat(wide, 7), new T.MeshStandardMaterial({ map: startTex, roughness: 0.35, envMapIntensity: 0.3 })); start.position.set(0, -0.002, 3.56); S.add(start);
    const foul = new T.Mesh(new T.BoxGeometry(wide, 0.012, 0.035), G.neon[0]); foul.position.set(0, 0.004, 0.05); S.add(foul);
    // Gutters, the strips between the lanes with a line of neon on top, and the glow it throws on the wood.
    const gut = new T.CylinderGeometry(ROUND, ROUND, DECK, 14, 1, true, -Math.PI / 2, Math.PI); gut.rotateX(Math.PI / 2);
    many(gut, new T.MeshStandardMaterial({ color: '#0e0b22', roughness: 0.4, metalness: 0.3, envMapIntensity: 0.55, side: T.DoubleSide }), LANES * 2, S, (i) => at(laneX(i >> 1) + (i % 2 ? 1 : -1) * (HALF + ROUND), ROUND - DEEP, -DECK / 2));
    const between = PITCH - 2 * WALL, dark = new T.MeshStandardMaterial({ color: '#0b0920', roughness: 0.5, envMapIntensity: 0.5 }), edgeX = (i) => (i - LANES / 2) * PITCH;
    many(new T.BoxGeometry(between, 0.12, DECK), dark, LANES + 1, S, (i) => at(edgeX(i), -0.045, -DECK / 2));
    for (const c of [0, 1]) {
      const n = (LANES + 1) / 2, odd = (i) => i * 2 + c;
      for (const g of [M, M2]) many(new T.BoxGeometry(0.045, 0.035, DECK - 0.6), G.neon[c], n, g, (i) => at(edgeX(odd(i)), 0.034, -(DECK - 0.6) / 2));
      many(new T.BoxGeometry(0.03, 0.62, 0.03), G.neon[c], n, S, (i) => at(edgeX(odd(i)), 0.33, 0.6 - DECK));
      const spill = canvasTex(64, 4, (g, w, h) => { const q = g.createLinearGradient(0, 0, w, 0), k = c ? '63,224,239' : '255,79,160'; q.addColorStop(0, `rgba(${k},0)`); q.addColorStop(0.36, `rgba(${k},.06)`); q.addColorStop(0.5, `rgba(${k},.34)`); q.addColorStop(0.64, `rgba(${k},.06)`); q.addColorStop(1, `rgba(${k},0)`); g.fillStyle = q; g.fillRect(0, 0, w, h); });
      many(flat(1.25, DECK), new T.MeshBasicMaterial({ map: spill, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }), n, S, (i) => at(edgeX(odd(i)), 0.012, -DECK / 2)).renderOrder = 2;
    }
    // Walls between the pins of one lane and the next, the dark behind the pins, and the wall above.
    many(new T.BoxGeometry(between, 0.66, BACK - DECK + 0.6), dark, LANES + 1, S, (i) => at(edgeX(i), 0.3, -(BACK + DECK - 0.6) / 2));
    const black = new T.MeshBasicMaterial({ color: '#030209' }), back = new T.Mesh(new T.PlaneGeometry(wide, 3), black); back.position.set(0, 0.2, -BACK); S.add(back);
    const pit = new T.Mesh(flat(wide, BACK - DECK), black); pit.position.set(0, -0.62, -(BACK + DECK) / 2); S.add(pit);
    // The end of the floor, so what has fallen over the edge can't be seen through the shiny wood.
    const lip = new T.Mesh(new T.PlaneGeometry(wide, 0.8), black); lip.position.set(0, -0.403, -DECK); S.add(lip);
    const top = new T.Mesh(new T.PlaneGeometry(wide, 2.6), new T.MeshBasicMaterial({ color: '#0a0820' })); top.position.set(0, SIGN.high + 1.3, SIGN.z); S.add(top);

    /* The sign over the pins. The middle part changes (see paintSign), the parts beside it are full of aliens. */
    const sc = document.createElement('canvas'); sc.width = 1536; sc.height = 389; G.signG = sc.getContext('2d');
    G.signTex = new T.CanvasTexture(sc); G.signTex.colorSpace = T.SRGBColorSpace; G.signTex.anisotropy = 4;
    const signGeo = new T.PlaneGeometry(SIGN.w, SIGN.high - SIGN.low), signY = (SIGN.high + SIGN.low) / 2;
    const face = new T.MeshBasicMaterial({ map: G.signTex, toneMapped: false, fog: false });
    const sideTex = canvasTex(1024, 259, (g, w, h) => { back_(g, w, h, 0); [[60, 60, 7, '#b8e65c'], [250, 120, 9, '#ff6b9a'], [470, 50, 8, '#5ce1e6'], [660, 125, 7, '#ffd56b'], [850, 62, 9, '#a78bfa']].forEach(([x, y, k, c]) => alien(g, x, y, k, c)); });
    const sideMat = new T.MeshBasicMaterial({ map: sideTex, toneMapped: false, fog: false });
    const mid_ = new T.Mesh(signGeo, face); mid_.position.set(0, signY, SIGN.z + 0.002); M.add(mid_);
    many(signGeo, sideMat, 4, M, (i) => at((i < 2 ? i - 2 : i - 1) * SIGN.w, signY, SIGN.z));
    many(new T.BoxGeometry(wide, 0.035, 0.05), gold, 2, M, (i) => at(0, i ? SIGN.high : SIGN.low, SIGN.z + 0.02));
    // In the wood it is only a soft glow.
    const blur = canvasTex(8, 64, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(120,50,170,0)'); q.addColorStop(0.5, 'rgba(150,60,190,.75)'); q.addColorStop(1, 'rgba(120,50,170,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
    const shine = new T.Mesh(new T.PlaneGeometry(wide, 1.5), new T.MeshBasicMaterial({ map: blur, transparent: true, depthWrite: false, toneMapped: false })); shine.position.set(0, signY, SIGN.z); M2.add(shine);
    paintSign('', 0); G.said = ''; G.flip = 0;

    /* Pins: turned on a lathe from the real sizes, white with two red stripes. */
    const curve = new T.SplineCurve(PROFILE.map(([h, d]) => new T.Vector2(d / 2 * IN, h * IN))).getPoints(160);
    const radius = (h) => { h *= IN; let i = 1; while (i < curve.length - 1 && curve[i].y < h) i++; const a = curve[i - 1], b = curve[i]; return Math.max(0, a.x + (b.x - a.x) * clamp((h - a.y) / Math.max(1e-6, b.y - a.y), 0, 1)); };
    const rows = [0, 0.4, 0.75, 1.5, 2.25, 3, 3.75, 4.5, 5.25, 6, 6.75, 7.5, 8.2, 9, 9, 9.35, 9.65, 9.65, 10, 10.25, 10.25, 10.6, 10.9, 10.9, 11.4, 12, 12.6, 13.2, 13.8, 14.3, 14.7, 14.92, 15];
    const pinGeo = new T.LatheGeometry([new T.Vector2(0, 0), ...rows.map((h) => new T.Vector2(h === 15 ? 0 : radius(h), h * IN))], 22);
    { const p = pinGeo.attributes.position, n = rows.length + 1, col = new Float32Array(p.count * 3), white = new T.Color('#fbfaf5'), red = new T.Color('#e0142c'); for (let i = 0; i < p.count; i++) { const k = i % n; ((k >= 15 && k <= 17) || (k >= 21 && k <= 23) ? red : white).toArray(col, i * 3); } pinGeo.setAttribute('color', new T.BufferAttribute(col, 3)); }
    pinGeo.translate(0, -PIN.mid, 0);
    G.pinMat = [new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, envMapIntensity: 0.8 }), new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 0.8 })];
    const none = () => m4.copy(G.none);
    G.pin = many(pinGeo, G.pinMat[0], 10, M, none); G.pin2 = many(pinGeo, G.pinMat[0], 10, M2, none);
    // Next door: some lanes are full, on some the pins that are left still wait for their second ball.
    const next = []; for (let i = 0; i < LANES; i++) if (i !== mid) SPOTS.forEach(([x, z], k) => { const left = { [mid - 1]: [4, 6, 7, 8, 9, 10], [mid + 1]: [2, 4, 7, 8] }[i]; if (!left || left.includes(k + 1)) next.push([laneX(i) + x, z]); });
    G.next = [M, M2].map((g) => many(pinGeo, G.pinMat[0], next.length, g, (i) => at(next[i][0], PIN.mid, next[i][1])));
    const soft = canvasTex(64, 64, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); q.addColorStop(0, 'rgba(8,3,20,.8)'); q.addColorStop(0.45, 'rgba(8,3,20,.5)'); q.addColorStop(1, 'rgba(8,3,20,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); });
    const shadow = new T.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false });
    G.shade = many(flat(1, 1), shadow, 11, S, none); G.shade.renderOrder = 3;
    many(flat(0.2, 0.2), shadow, next.length, S, (i) => at(next[i][0], 0.004, next[i][1])).renderOrder = 3;
    G.dotMat = new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    const dot = new T.CircleGeometry(1, 18); dot.rotateX(-Math.PI / 2); G.dots = many(dot, G.dotMat, 30, S, none); G.dots.renderOrder = 4;
    // The line of light the ball leaves behind: a ribbon on the wood, two points for every place the ball was.
    const rib = G.ribbon = new T.BufferGeometry(), uv = [], idx = [];
    for (let i = 0; i < TRAIL; i++) { uv.push(i / (TRAIL - 1), 0, i / (TRAIL - 1), 1); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
    rib.setAttribute('position', new T.BufferAttribute(new Float32Array(TRAIL * 6), 3)); rib.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); rib.setIndex(idx);
    const ribTex = canvasTex(128, 32, (g, w, h) => { const a = g.createLinearGradient(0, 0, w, 0); a.addColorStop(0, '#000000'); a.addColorStop(0.35, '#7a1f8f'); a.addColorStop(0.75, '#ff4fa0'); a.addColorStop(1, '#ffd0ea'); g.fillStyle = a; g.fillRect(0, 0, w, h); const b = g.createLinearGradient(0, 0, 0, h); b.addColorStop(0, 'rgba(0,0,0,1)'); b.addColorStop(0.5, 'rgba(0,0,0,0)'); b.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = b; g.fillRect(0, 0, w, h); });
    G.ribMat = new T.MeshBasicMaterial({ map: ribTex, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false });
    const ribbon = G.rib = new T.Mesh(rib, G.ribMat); ribbon.frustumCulled = false; ribbon.renderOrder = 4; S.add(ribbon);

    /* The ball: swirls of blue, cyan and purple, and three finger holes. */
    const ballTex = canvasTex(1024, 512, (g, w, h) => {
      g.fillStyle = '#1636c9'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) { g.strokeStyle = ['#21d4fd', '#b721ff', '#1636c9'][i % 3]; g.globalAlpha = R(0.25, 0.8); g.lineWidth = R(6, 32); let a = R(0, w), b = R(0, h); g.beginPath(); g.moveTo(a, b); for (let k = 0; k < 4; k++) g.bezierCurveTo(a += R(-160, 160), b += R(-90, 90), a += R(-160, 160), b += R(-90, 90), a += R(-120, 120), b += R(-60, 60)); g.stroke(); }
    });
    G.ballMat = [new T.MeshStandardMaterial({ map: ballTex, roughness: 0.2, envMapIntensity: 1.2 }), new T.MeshPhysicalMaterial({ map: ballTex, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.3 })];
    const ballGeo = new T.SphereGeometry(BALL.r, 40, 28), hole = new T.CircleGeometry(BALL.r * 0.12, 20), ink = new T.MeshBasicMaterial({ color: '#07060c' });
    const makeBall = (g) => { const b = new T.Mesh(ballGeo, G.ballMat[0]); for (const [x, y, z] of [[0, 0.72, 0.69], [-0.2, 0.88, 0.42], [0.2, 0.88, 0.42]]) { const h = new T.Mesh(hole, ink), v = new T.Vector3(x, y, z).normalize(); h.position.copy(v).multiplyScalar(BALL.r * 1.004); h.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), v); b.add(h); } g.add(b); return b; };
    G.ball = makeBall(M); G.ball2 = makeBall(M2); G.rest = new T.Quaternion();

    /* The sweep. */
    const barTex = canvasTex(1024, 170, (g, w, h) => { g.fillStyle = '#17123c'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff4fa0'; g.fillRect(0, h - 22, w, 10); g.fillStyle = '#3fe0ef'; g.fillRect(0, 12, w, 6); for (let i = 0; i < 9; i++) alien(g, 40 + i * 110, 44, 6, ['#b8e65c', '#5ce1e6', '#ffd56b'][i % 3]); });
    const side = new T.MeshStandardMaterial({ color: '#17123c', roughness: 0.4 }), front = new T.MeshBasicMaterial({ map: barTex, toneMapped: false });
    G.bar = new T.Mesh(new T.BoxGeometry(2 * WALL - 0.03, 0.25, 0.05), [side, side, side, side, front, side]); G.bar.visible = false; S.add(G.bar);
    quality(lastQ);
  }
  // The night sky behind the letters: a purple and blue glow with coloured pixels in it.
  function back_(g, w, h, flip) {
    const q = g.createLinearGradient(0, 0, w, 0), rnd = seeded(5 + flip);
    q.addColorStop(0, '#2b0f55'); q.addColorStop(0.5, flip ? '#4a1168' : '#141a63'); q.addColorStop(1, '#5a0f4c'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { g.fillStyle = ['#5ce1e6', '#ff6b9a', '#ffd56b', '#b8e65c'][i % 4]; g.globalAlpha = 0.15 + rnd() * 0.5; const s = Math.round(w / 512) * (1 + Math.floor(rnd() * 4)) * 2; g.fillRect(rnd() * w, rnd() * h, s, s); }
    g.globalAlpha = 1;
  }
  function paintSign(say, flip) {
    const g = G.signG, w = g.canvas.width, h = g.canvas.height, text = say || 'JURTU BOWLING';
    back_(g, w, h, flip); g.textAlign = 'center'; g.textBaseline = 'middle';
    // The camera is close when the sign has something to say, so those words are smaller and low.
    const wide = say ? (view.tall ? 0.36 : 0.6) : 0.9; let size = 150; g.font = font(size); size = Math.min(170, size * w * wide / g.measureText(text).width); g.font = font(size);
    const y = say ? h * 0.68 : h / 2 + 8, line = say ? (flip ? '#ffd56b' : '#3fe0ef') : '#ff4fa0';
    g.lineJoin = 'round'; g.strokeStyle = line; g.shadowColor = line; g.shadowBlur = 42; g.lineWidth = size * 0.16; g.strokeText(text, w / 2, y); g.shadowBlur = 0; g.strokeText(text, w / 2, y); g.fillStyle = '#ffffff'; g.fillText(text, w / 2, y);
    if (say) for (const d of [-1, 1]) for (const k of [0, 1]) alien(g, w / 2 + d * w * (wide / 2 + 0.07 + k * 0.1) - 42, y - 32 - ((k + flip) % 2) * 26, 7, ['#b8e65c', '#5ce1e6', '#ffd56b'][(k + flip) % 3]); // They dance.
    else { alien(g, 60, 24, 7); alien(g, w - 144, 24, 7); alien(g, w - 144, h - 88, 7, '#5ce1e6'); alien(g, 60, h - 88, 7, '#5ce1e6'); }
    G.signTex.needsUpdate = true;
  }
  // Slow phones get fewer extras: 1 turns off the glossy coat, 0 the pins of the far lanes and fewer pixels, -1 fewer pixels still.
  function quality(q) {
    G.q = q; game.lowest = q <= -1;
    G.pin.material = G.pinMat[q >= 2 ? 1 : 0]; G.ball.material = G.ballMat[q >= 2 ? 1 : 0];
    G.next[1].visible = q >= 1; G.pin2.visible = q >= 0;
  }

  // For tests: the game's own rules and physics.
  game._t = { step, newPin, newBall, world, quiet, launch, bend, slopeFor, upright, readSwipe, sheet, turn, total, isSplit, PIN, BALL, SPOTS, STEP, LONG, HALF, DECK, EDGE, SLOW, FAST };
  Object.defineProperty(game, '_G', { get: () => G });
  if (/[?&]bowlingtest\b/.test(location.search) || window.BOWLING_NO_3D) window.BOWLING = game;
  Arcade.register('bowling', game);
})();
