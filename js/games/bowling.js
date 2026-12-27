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
  const RAILS = 0.35 - LONG; // The bumpers beside the lane end here, just before pin 1.

  /* ---------- The shape of a pin ---------- */
  const IN = 0.0254;
  // Height and width in inches, from the rules of ten-pin bowling.
  const PROFILE = [[0, 2.031], [0.75, 2.828], [2.25, 3.906], [3.375, 4.51], [4.5, 4.766], [5.875, 4.563], [7.25, 3.703], [8.625, 2.472], [9.375, 1.965], [10, 1.797], [10.875, 1.87], [11.75, 2.094], [12.625, 2.406], [13.5, 2.547], [14.3, 2.15], [14.8, 1.2], [15, 0]];
  // For bumping into things a pin is a row of balls along its middle: height and radius in inches. The flat foot is extra (see touchFoot).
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
  const PIN_PIN = [0.62, 0.16], BALL_PIN = [0.7, 0.12], PIN_FLOOR = [0.35, 0.28], PIN_WALL = [0.5, 0.2], PIN_BACK = [0.12, 0.5], BALL_WALL = [0.3, 0.1], BALL_RAIL = [0.55, 0.04];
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
  // W: the world of one throw. { ball, pins, t, crash (the ball has hit a pin), ev (what made a sound), rails (the bumpers are up), bar (the sweep) }
  function step(W) {
    const dt = STEP, B = W.ball, P = W.pins, all = W.all;
    W.t += dt; nT = 0;
    if (W.bar) W.bar.z -= W.bar.v * dt;
    for (const o of all) if (o.awake && !o.gone) o.vy -= GRAV * dt;
    if (B && !B.gone) {
            touchRoom(B, B.x, B.y, B.z, BALL.r, BALL_LANE, BALL_WALL, PIN_BACK, gripAt(-B.z));
      if (W.rails && B.z > RAILS && B.x * (B.x < 0 ? -1 : 1) + BALL.r > HALF) {
        const s = B.x < 0 ? -1 : 1; touch(B, null, s * HALF, B.y, B.z, -s, 0, 0, B.x * s + BALL.r - HALF, BALL_RAIL);
        if (T_[nT - 1].vn < -0.1) W.ev.push({ k: 'rail', v: -T_[nT - 1].vn, x: B.x, z: B.z });
      }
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
  // The slow replays, one after the other: where the camera starts and ends, what it looks at, and its lens for an upright and for a wide picture.
  const SHOTS = [
    { from: [0.3, 0.42, -8.6], to: [-0.3, 0.6, -8.56], at: [0, 0.16, -7.1], lens: [0.6, 0.85] }, // From behind the pins.
    { from: [1.12, 0.98, -6.35], to: [0.9, 0.86, -6.05], at: [0, 0.12, -7.4], lens: [0.85, 1.15] }, // From the side.
    { from: [0.2, 1.95, -7.02], to: [-0.15, 1.6, -7.06], at: [0, 0, -7.4], lens: [0.8, 1] }, // From above.
    { from: [-0.44, 0.2, -4.7], to: [-0.3, 0.32, -5.5], at: [0.03, 0.2, -7.4], lens: [1, 1.2] }, // Low, beside the ball.
  ];

  /* ---------- The balls ----------
     Only the look is different. paint(g, w, h, R) paints the map that goes round the ball: its middle at the front is at a
     quarter of the width. R(a, b): a random number that is the same every time. tint: the line of light behind the ball. */
  const LAND = [ // The outlines of the continents, very roughly: how far east and north, in degrees.
    [-168, 66, -156, 71, -128, 70, -110, 68, -95, 72, -82, 70, -92, 60, -82, 54, -78, 62, -65, 60, -56, 52, -66, 45, -70, 42, -76, 35, -81, 31, -80, 25, -84, 30, -90, 29, -97, 27, -97, 21, -91, 18, -87, 21, -88, 16, -83, 14, -82, 9, -78, 8, -85, 12, -95, 16, -105, 20, -110, 25, -115, 31, -121, 35, -124, 42, -124, 48, -132, 55, -145, 60, -155, 58, -165, 60],
    [-55, 60, -44, 60, -25, 70, -18, 78, -32, 83, -58, 81, -68, 77, -55, 70],
    [-78, 8, -72, 12, -62, 10, -52, 5, -44, -2, -35, -6, -39, -15, -41, -22, -48, -27, -54, -34, -62, -39, -66, -46, -69, -54, -75, -50, -73, -38, -71, -25, -70, -18, -76, -14, -81, -5, -79, 1],
    [-17, 15, -16, 22, -10, 30, -6, 35, 10, 37, 20, 32, 32, 31, 37, 21, 43, 12, 51, 12, 48, 5, 41, -2, 40, -11, 35, -20, 32, -28, 26, -34, 18, -34, 14, -24, 12, -15, 13, -6, 9, 1, 8, 5, -4, 5, -9, 5],
    [-9, 37, -9, 43, -1, 44, -4, 48, 3, 51, 8, 54, 10, 58, 5, 59, 6, 62, 14, 68, 25, 71, 42, 67, 55, 69, 70, 73, 90, 76, 105, 78, 115, 73, 140, 73, 160, 70, 180, 69, 180, 65, 170, 60, 162, 58, 156, 51, 155, 58, 140, 59, 138, 53, 140, 48, 130, 42, 127, 35, 122, 40, 120, 35, 122, 30, 117, 23, 108, 21, 109, 12, 105, 9, 100, 13, 103, 2, 100, 6, 97, 17, 91, 22, 86, 20, 80, 14, 77, 8, 73, 16, 71, 21, 66, 25, 57, 26, 51, 30, 56, 25, 59, 22, 52, 16, 43, 13, 35, 28, 35, 36, 27, 37, 20, 40, 13, 45, 18, 40, 12, 42, 3, 43, -1, 37],
    [114, -22, 122, -18, 130, -12, 137, -12, 140, -17, 143, -11, 146, -19, 153, -26, 150, -37, 141, -38, 135, -33, 125, -33, 115, -34],
    [-6, 50, 1, 51, -2, 56, -5, 58], [44, -17, 49, -13, 49, -20, 45, -25], [131, 32, 140, 36, 142, 42, 133, 35], [109, 1, 117, 6, 118, 0, 113, -3], [95, 5, 105, -5, 100, -2], [131, -1, 141, -3, 150, -10, 139, -7], [173, -35, 178, -38, 167, -46],
  ];
  const LOOKS = [
    { name: 'NEON', tint: '#ff4fa0', paint(g, w, h, R) {
      g.fillStyle = '#1636c9'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) { g.strokeStyle = ['#21d4fd', '#b721ff', '#1636c9'][i % 3]; g.globalAlpha = R(0.25, 0.8); g.lineWidth = R(6, 32); let a = R(0, w), b = R(0, h); g.beginPath(); g.moveTo(a, b); for (let k = 0; k < 4; k++) g.bezierCurveTo(a += R(-160, 160), b += R(-90, 90), a += R(-160, 160), b += R(-90, 90), a += R(-120, 120), b += R(-60, 60)); g.stroke(); }
    } },
    { name: '8 BALL', tint: '#e9e4ff', holes: '#3a3650', paint(g, w, h) {
      g.fillStyle = '#0b0a10'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const x of [w / 4, w * 0.75]) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, h * 0.52, 76, 0, 7); g.fill(); g.fillStyle = '#0b0a10'; g.font = '900 118px Arial, Helvetica, sans-serif'; g.fillText('8', x, h * 0.53); }
    } },
    { name: 'DUNK', tint: '#ff9a3c', paint(g, w, h, R) {
      g.fillStyle = '#e8752a'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 5000; i++) { g.fillStyle = i % 2 ? 'rgba(120,45,5,.28)' : 'rgba(255,190,130,.2)'; g.fillRect(R(0, w), R(0, h), 2.5, 2.5); }
      g.strokeStyle = '#1c0f08'; g.lineWidth = 11; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); for (const x of [0, w / 4, w / 2, w * 0.75, w]) { g.moveTo(x, 0); g.lineTo(x, h); } g.stroke();
      for (const x of [0, w / 2, w]) { g.beginPath(); g.ellipse(x, h / 2, w * 0.13, h * 0.3, 0, 0, 7); g.stroke(); }
    } },
    { name: 'MELON', tint: '#8be36a', paint(g, w, h, R) {
      g.fillStyle = '#63bf4a'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 12; i++) for (const [k, col] of [[34, 'rgba(25,95,35,.45)'], [20, '#175a26']]) { const x = (i + 0.5) * w / 12; g.fillStyle = col; g.beginPath(); for (let y = 0; y <= h; y += 16) g.lineTo(x - k - R(-9, 9), y); for (let y = h; y >= 0; y -= 16) g.lineTo(x + k + R(-9, 9), y); g.fill(); }
      for (const y of [0, h]) { g.fillStyle = '#c9b27a'; g.fillRect(0, y ? h - 12 : 0, w, 12); }
    } },
    { name: 'EARTH', tint: '#4fb4ff', paint(g, w, h, R) {
      const x = (e) => (e + 180) / 360 * w, y = (n) => (90 - n) / 180 * h, q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#2f7fd6'); q.addColorStop(0.5, '#1452b8'); q.addColorStop(1, '#2f7fd6'); g.fillStyle = q; g.fillRect(0, 0, w, h);
      g.lineJoin = 'round'; g.strokeStyle = '#d9c98a'; g.lineWidth = 4; g.fillStyle = '#3f9e4d';
      for (const c of LAND) { g.beginPath(); for (let i = 0; i < c.length; i += 2) g.lineTo(x(c[i]), y(c[i + 1])); g.closePath(); g.stroke(); g.fill(); }
      g.fillStyle = '#c9a45c'; g.beginPath(); g.ellipse(x(14), y(24), 62, 17, 0, 0, 7); g.ellipse(x(47), y(23), 18, 14, 0.5, 0, 7); g.fill(); // The deserts.
      g.fillStyle = '#f4f8ff'; g.fillRect(0, y(-71), w, h); g.fillRect(0, 0, w, 12); g.beginPath(); g.ellipse(x(-42), y(74), 36, 18, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.4)'; for (let i = 0; i < 26; i++) { const a = R(0, w), b = R(h * 0.15, h * 0.85); g.lineWidth = R(3, 10); g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(a + 40, b + R(-22, 22), a + R(60, 130), b + R(-16, 16)); g.stroke(); }
    } },
    { name: 'JURTU', tint: '#b8e65c', holes: '#2c3d10', paint(g, w, h, R) {
      g.fillStyle = '#86cf1c'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) { g.fillStyle = i % 2 ? 'rgba(80,125,20,.35)' : 'rgba(225,255,150,.35)'; const s = 16 * Math.ceil(R(0, 2)); g.fillRect(Math.floor(R(0, w) / 16) * 16, Math.floor(R(0, h) / 16) * 16, s, s); }
      const px = (x, y, a, b, c = '#15111f') => { g.fillStyle = c; g.fillRect(x, h * 0.47 + y, a, b); };
      for (const x of [w / 4, w * 0.75]) { for (const s of [-1, 1]) { px(x + s * 48 - 27, 0, 54, 40); px(x + s * 48 - 19, 6, 15, 15, '#ffffff'); } px(x - 42, 58, 16, 14); px(x - 28, 70, 56, 14); px(x + 26, 58, 16, 14); }
    } },
  ];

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
  // How many strikes in a row a player has just thrown. (Ten pins with the second ball are a spare, not a strike.)
  function streak(rolls) {
    let n = 0, i = 0;
    for (let f = 0; f < 9 && i < rolls.length; f++) if (rolls[i] === 10) { n++; i++; } else { n = 0; i += 2; }
    for (let up = 10; i < rolls.length; i++) if (up === 10 && rolls[i] === 10) n++; else { n = 0; up = up === 10 ? 10 - rolls[i] : 10; }
    return n;
  }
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
    // low: how much lower it sounds in a slow replay.
    pin(v, low = 1) { const k = Math.min(1, v / 5); noise((1300 + Math.random() * 900) * low, 3.2, (0.06 + k * 0.05) / low, 0.07 + k * 0.3); sfx.tone((700 + Math.random() * 500) * low, 0.045 / low, 'triangle', 0.02 + k * 0.05); },
    ball(v, low = 1) { const k = Math.min(1, v / 8); noise(420 * low, 1.1, 0.16 / low, 0.2 + k * 0.4, 'lowpass'); noise(1700 * low, 2, 0.1 / low, 0.15 + k * 0.25); },
    rail(v) { noise(520, 1.4, 0.1, Math.min(0.4, 0.1 + v * 0.25)); sfx.tone(210, 0.08, 'triangle', 0.05, 150); },
    bar() { noise(300, 1, 0.12, 0.12, 'lowpass'); sfx.tone(180, 0.1, 'triangle', 0.03, 120); },
    set() { [0, 40, 90].forEach((t) => setTimeout(() => noise(900, 3, 0.05, 0.07), t)); },
    strike(n) { const up = Math.min(n - 1, 5); tune([523, 659, 784, 1047, 1319].map((f) => f * (1 + up * 0.0595)), 75, 0.14); },
    spare() { tune([523, 784, 1047], 85, 0.12); },
    split() { tune([330, 247], 150, 0.22, 'triangle', 0.07); },
    tick() { sfx.tone(900, 0.025, 'square', 0.02); },
    // For the cartoons.
    smash() { noise(700, 0.7, 0.35, 0.45, 'lowpass'); for (let i = 0; i < 6; i++) setTimeout(() => snd.pin(3 + Math.random() * 2), 20 + i * 48); },
    splat() { noise(520, 0.8, 0.18, 0.4, 'lowpass'); sfx.tone(240, 0.18, 'sine', 0.12, 55); },
    splash() { noise(900, 0.5, 0.45, 0.35, 'lowpass'); noise(2600, 0.6, 0.4, 0.2); },
    thud() { noise(220, 0.8, 0.16, 0.4, 'lowpass'); sfx.tone(100, 0.16, 'sine', 0.14, 45); },
    boing() { sfx.tone(150, 0.12, 'triangle', 0.12, 420); setTimeout(() => sfx.tone(420, 0.1, 'triangle', 0.09, 210), 110); setTimeout(() => sfx.tone(210, 0.16, 'triangle', 0.08, 360), 200); },
    pop(up = 1) { sfx.tone(420 * up, 0.09, 'sine', 0.12, 900 * up); },
    zip(from, to, long = 0.32, vol = 0.07) { sfx.tone(from, long, 'sine', vol, to); }, // A slide whistle, up or down.
    gobble() { for (let i = 0; i < 9; i++) setTimeout(() => sfx.tone((i % 2 ? 700 : 960) - i * 22, 0.05, 'sawtooth', 0.04), i * 46); },
    haha() { [470, 430, 400, 370].forEach((f, i) => setTimeout(() => sfx.tone(f, 0.08, 'triangle', 0.07, f * 0.8), i * 120)); },
    rip() { noise(2600, 0.9, 0.28, 0.4); noise(1300, 0.9, 0.2, 0.3); },
    bang() { noise(700, 0.5, 0.45, 0.35, 'lowpass'); noise(4200, 0.8, 0.4, 0.12); },
    kick() { sfx.tone(130, 0.13, 'sine', 0.15, 42); }, hat() { noise(8000, 1, 0.035, 0.06, 'highpass'); }, clap() { noise(1700, 0.8, 0.1, 0.18); },
  };

  /* ---------- The shape of the picture ----------
     tall: upright on a phone. Else it is wide, and the lanes next door show too. low: a phone held sideways, where everything
     has to be bigger to be easy to tap, and the menu lies beside the ball instead of above it. */
  const view = { W: 400, H: 680, tall: true, low: false };
  function layout() {
    const box = Arcade.room && Arcade.room(), w = box ? box.w : innerWidth, h = Math.max(1, box ? box.h : innerHeight), r = w / h; // room: what the site has left for the game under its own bar.
    if (r < 0.95) Object.assign(view, { tall: true, low: false, W: 400, H: Math.round(clamp(400 / r, 560, 880)) });
    else if (h < 460 && r > 1.25) { const H = Math.max(320, Math.round(Math.max(690, w) / r)); Object.assign(view, { tall: false, low: true, H, W: Math.round(Math.min(H * r, 1240)) }); }
    else Object.assign(view, { tall: false, low: false, H: 560, W: Math.round(clamp(560 * r, 700, 1240)) });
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
    // The finger often lies still for a moment before it lifts. That moment is left out, but a finger that waits doesn't throw.
    const near = (p, q) => (p.x - q.x) * (p.x - q.x) + (p.y - q.y) * (p.y - q.y) < 4, stop = path[path.length - 1];
    let n = path.length - 1; while (n > 0 && near(path[n - 1], stop)) n--;
    path = path.slice(0, n + 1);
    let low = path[0], from = 0;
    path.forEach((p, i) => { if (p.y > low.y) low = p; if (p.y > low.y - RISE) from = i; });
    const s = path[from], e = path[n], up = s.y - e.y, dx = e.x - s.x;
    if (up < H * 0.05) return { slow: false };
    let k = n; while (k > from && e.t - path[k].t < 0.11) k--;
    const a = path[k], took = Math.max(0.012, e.t - a.t), v = Math.sqrt((e.x - a.x) * (e.x - a.x) + (e.y - a.y) * (e.y - a.y)) / took / H;
    if (v < 0.28 || stop.t - e.t > 0.2) return { slow: up > H * 0.12 }; // The ball stays where it is.
    let area = 0;
    for (let i = from; i < path.length - 1; i++) { const p = path[i], q = path[i + 1]; area += (p.x - s.x) * (q.y - s.y) - (q.x - s.x) * (p.y - s.y); }
    const turn_ = -6 * area / (dx * dx + up * up), bent = turn_ < 0 ? -turn_ : turn_; // About how far the swipe turned, in radians. To the left is above 0.
    return {
      speed: SLOW + (FAST - SLOW) * clamp((v - 0.5) / 1.9, 0, 1),
      aim: clamp(dx / up, -1, 1) * 1.6, // Metres to the side at the pins. A swipe straight up goes straight along the lane.
      spin: clamp((bent - 0.16) * 34, 0, 32) * (turn_ < 0 ? -1 : 1),
    };
  }

  /* ---------- Who plays ---------- */
  // The computer is Jurtu, the green face of the site. hand: how far off it throws, in metres at the pins. spin: how much it bends the ball.
  // On average it gets about 85 points on easy, 127 on medium and 185 on hard (150 games of each).
  const LEVELS = [{ name: 'easy', hand: 0.38, spin: 0, speed: 5.4 }, { name: 'medium', hand: 0.2, spin: 6, speed: 6.2 }, { name: 'hard', hand: 0.1, spin: 17, speed: 6.8 }];
  const MODES = [{ label: 'EASY', cpu: 0 }, { label: 'MEDIUM', cpu: 1 }, { label: 'HARD', cpu: 2 }, { label: '2', n: 2 }, { label: '3', n: 3 }, { label: '4', n: 4 }, { label: 'JUST ME', n: 1 }];
  const TINT = ['#5ce1e6', '#ff6b9a', '#ffd56b', '#b8e65c'];
  const kept = (k) => (Arcade.store ? Arcade.store.get('bowling' + k) : null), keep = (k, v) => { if (Arcade.store) Arcade.store.set('bowling' + k, v); };
  const pick = { mode: clamp(kept('mode') || 0, 0, MODES.length - 1), ball: clamp(kept('ball') || 0, 0, LOOKS.length - 1), rails: kept('rails') === 1, thrown: kept('thrown') || 0 };
  const inBox = (p, b) => p.x >= b.x - 4 && p.x <= b.x + b.w + 4 && p.y >= b.y - 4 && p.y <= b.y + b.h + 4;
  const cap = (s) => s.charAt(0) + s.slice(1).toLowerCase();

  /* ---------- The game ---------- */
  const FRONT = 0.36; // The sweep comes down this far in front of pin 1.
  const NAMES = ['', 'STRIKE!', 'DOUBLE!', 'TURKEY!'];
  const LEAD = 0.3; // Seconds the screen takes to come down before a cartoon starts.
  const turns = {}; // Which cartoon came last for a strike, a spare and so on.
  const REPLAY = { from: 0.16, long: 0.8, slow: 0.42 }; // Seconds before the hit, seconds after it, and how slow it plays.
  const game = {
    get W() { layout(); return view.W; }, get H() { return view.H; },
    color: 'var(--cyan)', title: 'Jurtu Bowling', label: 'Score', quietScore: true, noBoard: true, letGoAt: true,
    ownQuality: 1, lowest: false, // The shell leaves the picture quality to this game (see quality()); lowest: it can't go lighter.
    hint: 'Swipe up on the lane to throw. A faster swipe is a faster ball, and a bent swipe bends the ball. Or <kbd>←</kbd><kbd>→</kbd> to move, <kbd>Space</kbd> to start and stop the arrow, <kbd>Space</kbd> again to throw (hold <kbd>←</kbd> or <kbd>→</kbd> then to bend the ball). <kbd>M</kbd> menu',
    shareText: (s) => 'I bowled ' + s.score + ' in Jurtu Bowling on jurtu.com. Can you beat it?',
    // Closing the game gives the 3D picture's memory back (see Arcade.free3d). draw() builds it again next time.
    stop() { this.again = false; if (G) { if (Arcade.free3d) Arcade.free3d(G.r); G = null; } },
    reset() {
      if (failed && !T) load3d();
      this.t = 0; this.keys = {}; this.path = null; this.trail = null; this.note = null; this.tip = null; this.bits = []; this.ask = false; this.fast = false; this.rec = null; this.sign = ''; this.tv = this.next = null;
      // The menu comes first. Play again goes straight on with the same players.
      if (this.again) this.begin(pick.mode); else this.toMenu();
    },
    toMenu() {
      this.players = [{ name: 'YOU', short: 'YOU', rolls: [], ball: pick.ball }]; this.who = 0; this.round = -1; this.mood = 0; this.moodAt = undefined; this.x = 0; this.ask = false; this.world = null; this.lift = 0; this.tv = this.next = null;
      this.ball = newBall(0); this.rack(); this.phase = 'menu'; this.pt = 0; this.step = 0; setScore(0);
    },
    begin(mode) {
      const m = MODES[mode]; pick.mode = mode; keep('mode', mode);
      const last = LOOKS.length - 1, other = (i) => (pick.ball + i) % last; // Every friend gets another ball. The last one is Jurtu's.
      if (m.cpu !== undefined) this.players = [{ name: 'YOU', short: 'YOU', rolls: [], ball: pick.ball }, { name: 'JURTU', short: 'JURTU', rolls: [], ball: pick.ball === last ? 0 : last, cpu: m.cpu }];
      else this.players = Array.from({ length: m.n }, (_, i) => ({ name: m.n > 1 ? 'PLAYER ' + (i + 1) : 'YOU', short: 'P' + (i + 1), rolls: [], ball: i ? other(i) : pick.ball }));
      this.players.forEach((p, i) => { p.tint = p.cpu !== undefined ? TINT[3] : TINT[i]; });
      this.who = 0; this.x = 0; this.sign = ''; this.tv = this.next = null; this.shown = {}; this.balls = 0; setScore(0); this.rack(); this.lift = 0; this.ready();
    },
    get me() { return this.players[this.who]; },
    // Whether a person throws now, and not the computer.
    get mine() { return this.me.cpu === undefined; },
    // Ten new pins.
    rack() { this.pins = SPOTS.map((s, i) => newPin(i + 1)); },
    // The ball is back and the player can aim.
    ready() {
      const n = turn(this.me.rolls);
      this.round = n.f; this.nth = n.ball; this.phase = 'aim'; this.pt = 0; this.world = null; this.crash = 0; this.rec = null;
      this.x = clamp(this.mine ? this.me.x || 0 : 0, -EDGE, EDGE); this.ball = newBall(this.x);
      this.step = 0; this.swing = 0; this.power = 0; this.swept = true; if (this.mine) this.fast = false;
      this.plan = this.mine ? null : this.think();
      if (!n.ball && this.players.length > 1 && !this.note) this.say(this.mine ? (this.me.name === 'YOU' ? 'YOUR TURN' : this.me.name) : "JURTU'S TURN", this.me.tint, 1.1, this.tv ? -0.3 : 0);
      if (this.mine) setScore(total(this.me.rolls));
    },
    // The computer's throw. On ten pins it aims beside pin 1, later at the pin in front, a little to the side of the others.
    think() {
      const L = LEVELS[this.me.cpu], up = this.pins.filter(upright), all = up.length === 10;
      const front = up.reduce((a, p) => (p.z > a.z ? p : a), up[0]), mean = up.reduce((s, p) => s + p.x, 0) / up.length;
      const miss = (Math.random() + Math.random() + Math.random() - 1.5) * 2 * L.hand, spin = all ? L.spin * (0.8 + Math.random() * 0.4) : 0;
      const to = (all ? (L.spin > 9 ? 0.09 : 0.055) : front.x + clamp((mean - front.x) * 0.4, -0.06, 0.06)) + miss;
      return { x: clamp(all && spin > 9 ? 0.2 : to * 0.5, -0.3, 0.3), to: clamp(to, -0.9, 0.9), speed: L.speed + Math.random() * 0.7, spin };
    },

    /* ---------- Fingers and keys ---------- */
    press(down) {
      if (down) { this.path = []; return; }
      const path = this.path; this.path = null;
      if (!path || !path.length || !(G || window.BOWLING_NO_3D)) return;
      const a = path[0], e = path[path.length - 1], tap = Math.abs(a.x - e.x) < 14 && Math.abs(a.y - e.y) < 14;
      if (tap) { const b = this.buttons().find((q) => inBox(a, q)); if (b) { b.go(); return; } }
      if (this.phase === 'menu' || this.ask) return;
      if (this.phase === 'end') { if (tap && this.pt > 0.8) this.finishNow(); return; }
      if (this.phase !== 'aim' || !this.mine) { this.hurry(); return; }
      if (path.length < 2 || this.step) return;
      const s = readSwipe(path, this.H);
      if (s.speed) { this.trail = { path, t: 0 }; this.throw(clamp(this.x + s.aim, -1.4, 1.4), s.speed, s.spin); }
      else if (s.slow) this.tip = { text: 'SWIPE FASTER', t: 0 };
    },
    point(p) {
      const path = this.path; if (!path) return;
      const was = path[path.length - 1], now = this.t + Arcade.lag(), q = { x: p.x, y: p.y, t: was && was.t > now ? was.t : now }; // On a very slow phone the game's clock falls behind: time never goes back here.
      path.push(q);
      if (this.phase !== 'aim' || !this.mine || this.ask || this.step) return;
      // Down low the finger moves the ball sideways, without a jump when it first lands. Once it goes up the ball stays put.
      if (path.length === 1 || this.low === undefined) { this.low = q.y; this.hold = this.x - q.x / this.wide(); return; }
      if (q.y > this.low) this.low = q.y;
      if (q.y > this.low - RISE) this.x = clamp(this.hold + q.x / this.wide(), -EDGE, EDGE); else this.hold = this.x - q.x / this.wide();
      this.ball.x = this.x;
    },
    cancel() { this.path = null; },
    // A tap while the pins fall, during a cartoon, or while the computer plays: go on.
    hurry() {
      const tv = this.tv;
      if (tv && tv.t < tv.long) { if (tv.t > 0.25) tv.t = tv.long; }
      else if (this.phase === 'replay') this.clear();
      else if (this.phase === 'look' && this.pt > 0.35) this.look = 0;
      else if (!this.mine) this.fast = true;
    },
    // Back to the menu. Once somebody has thrown it asks first.
    leave() { if (this.players.some((p) => p.rolls.length)) this.ask = true; else this.toMenu(); },
    // Esc closes the question first (see js/arcade.js).
    esc() { if (!this.ask) return false; this.ask = false; return true; },
    // Game pixels per metre where the ball lies.
    wide() { return LENS * this.H / (EYE.z + 0.18); },
    key(e, down) {
      const k = e.code === 'KeyA' ? 'ArrowLeft' : e.code === 'KeyD' ? 'ArrowRight' : e.code;
      this.keys[k] = down;
      if (!down || e.repeat || !(G || window.BOWLING_NO_3D)) return;
      const go = k === 'Space' || k === 'Enter' || k === 'ArrowUp';
      if (this.ask) { if (k === 'KeyY' || k === 'Enter') this.toMenu(); else if (k === 'KeyN' || k === 'Space' || k === 'KeyM') this.ask = false; return; }
      if (this.phase === 'menu') {
        const n = /^Digit([1-7])$/.exec(k);
        if (n) this.begin(n[1] - 1); else if (go) this.begin(pick.mode);
        else if (k === 'ArrowLeft') this.nextBall(-1); else if (k === 'ArrowRight') this.nextBall(1); else if (k === 'KeyB') this.rails();
        return;
      }
      if (k === 'KeyM') { if (this.phase === 'aim' && this.mine) this.leave(); return; }
      if (this.phase === 'end') { if (go && this.pt > 0.8) this.finishNow(); return; }
      if (this.phase !== 'aim' || !this.mine) { if (go) this.hurry(); return; }
      if (!go || this.path) return;
      // First press: the arrow swings from side to side. Second: it stops, and the power goes up and down. Third: the throw.
      this.step++; this.stepT = 0; snd.tick();
      if (this.step === 3) {
        const bent = (this.keys.ArrowLeft ? 1 : 0) - (this.keys.ArrowRight ? 1 : 0);
        this.throw(clamp(this.x + this.swing, -1.4, 1.4), SLOW + (FAST - SLOW) * this.power, bent * 20);
      }
    },
    nextBall(d) { pick.ball = (pick.ball + d + LOOKS.length) % LOOKS.length; keep('ball', pick.ball); this.players[0].ball = pick.ball; this.pt = 0; snd.tick(); },
    rails() { pick.rails = !pick.rails; keep('rails', pick.rails ? 1 : 0); snd.bar(); },
    // Where the parts of the menu are: the middle of its panel and of the ball to pick, the first row of buttons, and the bumpers.
    spots() { const { W, H } = this; return view.low ? { panel: 200, ball: W / 2 + 235, top: H / 2 - 103, rails: H / 2 + 91 } : { panel: W / 2, ball: W / 2, top: Math.min(H * 0.43, H * 0.725 - 182), rails: H - 42 }; },
    // The buttons that show now: where they are, what they say, and what they do.
    buttons() {
      const { W, H } = this, out = [];
      if (this.ask) return [{ x: W / 2 - 116, y: H / 2 + 6, w: 108, h: 44, label: 'YES', tint: '#3fe0ef', go: () => this.toMenu() }, { x: W / 2 + 8, y: H / 2 + 6, w: 108, h: 44, label: 'NO', on: true, tint: '#3fe0ef', go: () => { this.ask = false; } }];
      if (this.phase === 'menu') {
        const at = this.spots(), x0 = at.panel - 176, y0 = at.top, tints = ['#ff4fa0', '#3fe0ef', '#ffd56b'];
        MODES.forEach((m, i) => { const row = i < 3 ? 0 : i < 6 ? 1 : 2, k = i % 3; out.push({ x: row === 2 ? x0 : x0 + k * 120, y: y0 + [10, 78, 128][row], w: row === 2 ? 352 : 112, h: 44, label: m.label, n: row === 1 ? m.n : 0, tint: tints[row], on: i === pick.mode, go: () => { snd.tick(); this.begin(i); } }); });
        for (const d of [-1, 1]) out.push({ x: at.ball + d * 78 - 23, y: H * 0.78 - 23, w: 46, h: 46, arrow: d, tint: '#ffd56b', go: () => this.nextBall(d) });
        out.push({ x: at.panel - 88, y: at.rails, w: 176, h: 32, label: pick.rails ? 'BUMPERS ON' : 'BUMPERS OFF', small: true, on: pick.rails, tint: '#b8e65c', go: () => this.rails() });
      } else if (this.phase === 'aim' && this.mine && !this.step) out.push({ x: 8, y: H - 46, w: 38, h: 38, bars: true, tint: 'rgba(255,255,255,.35)', go: () => this.leave() });
      return out;
    },
    // to: where the ball should be when it reaches the pins, in metres from the middle.
    throw(to, speed, spin) {
      const b = this.ball = newBall(this.x);
      launch(b, speed, slopeFor(this.x, to, speed, spin), spin);
      this.pins = this.pins.filter(upright); if (this.mine) this.me.x = this.x;
      this.world = world(this.pins, b); this.world.rails = pick.rails; this.standing = this.pins.length;
      this.phase = 'roll'; this.pt = 0; this.acc = 0; this.crash = 0; this.speed = speed; this.rumble = 0; this.step = 0; this.rec = []; this.heard = []; this.hitAt = 0; this.low = undefined;
      if (this.mine && pick.thrown < 9) keep('thrown', ++pick.thrown);
      snd.drop();
    },

    /* ---------- Every frame ---------- */
    update(dt) {
      this.t += dt; if (this.ask) return;
      const tv = this.tv;
      if (tv) {
        const hear = SHOWS[tv.id].hear; tv.t += dt;
        while (tv.t < tv.long && tv.heard < hear.length && hear[tv.heard][0] <= tv.t - LEAD) hear[tv.heard++][1]();
        if (tv.t > tv.long + 0.3) this.tv = null;
      }
      if (this.fast && !this.mine) dt *= 3;
      this.pt += dt;
      if (this.tip && (this.tip.t += dt) > 1.6) this.tip = null;
      if (this.note) { this.note.t += dt; if (this.note.t > this.note.long) this.note = null; }
      if (this.phase === 'aim') this.aim(dt);
      else if (this.phase === 'roll') this.run(dt);
      else if (this.phase === 'look') { this.go(dt); if (this.pt > this.look) this.after(); }
      else if (this.phase === 'replay') {
        const now = this.hitAt - REPLAY.from + this.pt * REPLAY.slow;
        while (this.heard.length && this.heard[0].t < now) { const e = this.heard.shift(); if (e.k === 'ball') snd.ball(e.v, 0.5); else snd.pin(e.v, 0.5); }
        if (now > this.hitAt + REPLAY.long) this.clear();
      }
      else if (this.phase === 'clear') this.sweep(dt);
      else if (this.phase === 'show') { if (!this.busy) this.finish(); } // The last cartoon of a game.
      else if (this.phase === 'end' && this.pt > 5) this.finishNow();
    },
    // Whether a cartoon still plays (after it the screen goes up again, and the next player can already aim).
    get busy() { return !!this.tv && this.tv.t < this.tv.long; },
    aim(dt) {
      if (this.plan) {
        // The computer walks to its place, waits a moment, and throws.
        this.x += (this.plan.x - this.x) * Math.min(1, dt * 5); this.ball.x = this.x;
        if (this.pt > 1) { const p = this.plan; this.plan = null; this.throw(p.to, p.speed, p.spin); }
        return;
      }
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
      for (const e of W.ev) { if (e.k === 'ball') snd.ball(e.v); else if (e.k === 'rail') snd.rail(e.v); else snd.pin(e.v); if (this.phase === 'roll' && e.k !== 'rail' && this.heard.length < 60) this.heard.push({ t: W.t, k: e.k, v: e.v }); }
      W.ev.length = 0;
    },
    run(dt) {
      const W = this.world, b = W.ball, was = b.gutter;
      this.go(W.crash && this.crash < 0.6 ? dt * 0.5 : dt); // Half speed for a moment when the ball meets the pins.
      if (W.crash) { if (!this.crash) this.hitAt = W.t; this.crash += dt; }
      this.film();
      if (!was && b.gutter) snd.gutter();
      if (!b.gone && !W.crash) { this.rumble -= dt; if (this.rumble <= 0) { this.rumble = 0.075; snd.roll(-b.vz); } }
      // Over when nothing moves any more, or sooner when all pins are down: they won't stand up again.
      const flat = W.crash && W.t > this.hitAt + REPLAY.long && this.pins.every((p) => p.gone || p.ay < 0.5);
      if (b.gone && (flat || quiet(W) || W.t > 6.5) && (this.crash > 1 || !W.crash)) this.score();
    },
    // Remembers where everything was around the hit, for the slow replay.
    film() {
      const W = this.world, r = this.rec, last_ = r.length ? r[r.length - 1].t : -1;
      if (-W.ball.z < LONG - 2 || W.t - last_ < 1 / 120 || (this.hitAt && W.t > this.hitAt + REPLAY.long)) return;
      r.push({ t: W.t, b: [W.ball.x, W.ball.y, W.ball.z], p: W.pins.map((p) => [p.x, p.gone ? -9 : p.y, p.z, p.ax, p.ay, p.az]) });
    },
    // Counts the pins that fell and says what it was.
    score() {
      const me = this.me, was = turn(me.rolls), left = this.pins.filter(upright), down = this.standing - left.length, ids = left.map((p) => p.n);
      me.rolls.push(down);
      const n = streak(me.rolls), all = !left.length, strike = all && was.fresh, split = was.fresh && isSplit(ids), sixseven = ids.length === 2 && ids[0] === 6 && ids[1] === 7, points = total(me.rolls);
      const perfect = points === 300;
      let text = down ? String(down) : 'MISS', col = '#ffffff', long = 0.75;
      if (perfect) { text = 'PERFECT GAME!'; col = '#ffd56b'; long = 2.6; snd.strike(6); this.confetti(3); }
      else if (strike) { text = n > 3 ? n + ' IN A ROW!' : NAMES[n]; col = '#5ce1e6'; long = this.mine ? 1.15 : 1; snd.strike(n); this.confetti(1); }
      else if (all) { text = 'SPARE!'; col = '#ffd56b'; long = 1.1; snd.spare(); if (this.hard) this.confetti(1); }
      else if (sixseven) { text = 'SIX SEVEN!'; col = '#b8e65c'; long = 1.8; snd.split(); this.confetti(1); }
      else if (!down && this.ball.gutter) { text = 'GUTTER BALL'; col = '#ff6b9a'; long = 0.95; }
      else if (split) { text = 'SPLIT!'; col = '#ff6b9a'; long = 1.05; snd.split(); }
      this.next = this.choose(perfect ? 'perfect' : strike ? ['', 'strike', 'double', 'turkey'][n] || 'more' : all ? 'spare' : sixseven ? 'sixseven' : !down && this.ball.gutter ? 'gutter' : split ? 'split' : '', text);
      this.replays = this.mine && !calm() && (strike || (all && this.hard)) && !perfect; // A slow replay for a strike, and for a split that you got after all.
      this.hard = split; this.mood = all ? 1 : down ? 0 : -1; this.moodAt = this.t;
      this.say(text, col, long + (this.replays ? 0 : 0.45)); this.sign = all || sixseven ? text : '';
      this.look = long; this.phase = 'look'; this.pt = 0;
      if (this.mine) {
        setScore(points);
        if (Arcade.stat) { if (n >= 3) Arcade.stat('bowlturkey'); if (sixseven) Arcade.stat('bowl67'); if (perfect) Arcade.stat('bowl300'); if (points >= 200 && turn(me.rolls).f > 9) Arcade.stat('bowl200'); }
      }
    },
    after() { if (this.replays && this.rec && this.rec.length > 9) { this.phase = 'replay'; this.pt = 0; this.shot = (this.shot || 0) + 1; } else this.clear(); },
    // The cartoon that comes next, if any. The ones for the same thing take turns, and except for strikes none comes again within
    // six balls. The computer only gets them for its strikes, and not when you want it to hurry.
    choose(what, say) {
      const list = FOR[what], strike = ['strike', 'double', 'turkey', 'more', 'perfect'].includes(what); this.balls++;
      if (!list || (!this.mine && (!strike || this.fast))) return null;
      const at = turns[what] === undefined ? Math.floor(Math.random() * list.length) : turns[what] + 1, id = list[at % list.length];
      if (!strike && this.balls - this.shown[id] < 7) return null;
      turns[what] = at; this.shown[id] = this.balls; return { id, say, t: 0, heard: 0, long: calm() ? 1.9 : LEAD + SHOWS[id].long };
    },
    say(text, col, long, t = 0) { this.note = { text, col, t, long }; }, // t below 0: it waits, until the screen is up again.
    // The machine: pins that still stand are lifted for the next ball, the bar sweeps the rest away, and the pins come down.
    clear() {
      const now = turn(this.me.rolls), same = now.f === this.round, who = same ? this.who : (this.who + 1) % this.players.length;
      if (this.next) { this.tv = this.next; this.next = this.note = null; } // Behind the cartoon the machine does its work.
      if (!same) { this.hard = false; if (turn(this.players[who].rolls).f > 9) { if (this.tv) { this.phase = 'show'; this.pt = 0; } else this.finish(); return; } }
      this.phase = 'clear'; this.pt = 0; this.to = who; this.fresh = same ? now.fresh : true; this.swept = false; this.set = false; this.sign = ''; if (this.note && this.replays) this.note = null;
      this.kept = this.fresh ? [] : this.pins.filter(upright);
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
        this.set = true; snd.set(); this.who = this.to;
        // The pins come down again: ten new ones, or the ones that stood, straight up where they were.
        if (this.fresh) this.rack(); else this.pins = this.kept.map((p) => newPin(p.n, p.x, p.z));
      }
      if (this.set) this.lift = 1 - part(1.0, 1.36);
      if (t > 1.45) { this.lift = 0; if (!this.busy) this.ready(); }
    },
    // Everybody is done. All the score sheets show for a moment before the site's own Game Over box comes.
    finish() {
      const list = this.players.map((p) => ({ name: p.name, points: total(p.rolls), cpu: p.cpu })), top = Math.max(...list.map((p) => p.points)), first = list.filter((p) => p.points === top), me = list[0];
      const e = { title: undefined, msg: '', score: null };
      if (list.length === 1 || me.cpu === undefined && list[1].cpu !== undefined) e.score = me.points;
      if (list.length === 1) {
        const rows = sheet(this.players[0].rolls), n = (m) => rows.reduce((s, r) => s + r.marks.filter((x) => x === m).length, 0), many = (k, w) => (k ? [k + ' ' + w + (k === 1 ? '' : 's')] : []), good = [...many(n('X'), 'strike'), ...many(n('/'), 'spare')];
        e.title = top === 300 ? 'PERFECT GAME!' : top >= 200 ? 'AMAZING!' : top >= 150 ? 'GREAT GAME!' : top >= 100 ? 'NICE BOWLING!' : 'GOOD TRY!';
        e.msg = 'You scored ' + top + ' out of 300' + (good.length ? ', with ' + good.join(' and ') : '') + '.';
      } else if (list[1].cpu !== undefined) {
        const foe = list[1], hard = ' on ' + LEVELS[foe.cpu].name;
        e.title = first.length > 1 ? "IT'S A DRAW!" : first[0] === me ? 'YOU WIN!' : undefined;
        e.msg = (first.length > 1 ? 'You and Jurtu both scored ' + top : first[0] === me ? 'You beat Jurtu ' + me.points + ' to ' + foe.points : 'Jurtu won ' + foe.points + ' to ' + me.points) + hard + '.';
        e.head = e.title || 'JURTU WINS'; if (first[0] === me && first.length === 1 && foe.cpu === 2 && Arcade.stat) Arcade.stat('bowlhard');
      } else {
        e.title = first.length > 1 ? "IT'S A DRAW!" : first[0].name + ' WINS!';
        e.msg = list.slice().sort((a, b) => b.points - a.points).map((p) => cap(p.name) + ' ' + p.points).join(', ') + '.';
      }
      e.head = e.head || e.title || 'GAME OVER'; this.ending = e; this.phase = 'end'; this.pt = 0; this.note = null; this.sign = e.head; this.mood = e.title ? 1 : 0; this.moodAt = this.t;
      if (e.title) { snd.strike(3); this.confetti(2); }
    },
    finishNow() {
      if (this.phase !== 'end') return;
      const e = this.ending; this.phase = 'done'; this.again = true; this.sign = '';
      over(e.score, e.msg, e.title);
    },
    // Little neon squares that fly up after a strike.
    confetti(k) {
      if (calm()) return;
      const cols = ['#ff4fa0', '#3fe0ef', '#ffd56b', '#b8e65c', '#a78bfa'];
      for (let i = 0; i < 60 * k; i++) this.bits.push({ x: this.W * (0.5 + (Math.random() - 0.5) * 0.5 * k), y: this.H * (0.5 + Math.random() * 0.1), vx: (Math.random() - 0.5) * this.W * 1.3, vy: -this.H * (0.35 + Math.random() * 0.75), s: 4 + Math.random() * 6, c: cols[i % 5], t: 0, l: 0.9 + Math.random() * 0.7 * k });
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
      const tv = this.tv;
      if (dt > 0 && !tv) { G.watch += dt; G.lag = G.lag * 0.95 + dt * 0.05; if (G.watch > 3 && Arcade.gfx && Arcade.gfx.step) { const q = Arcade.gfx.step('bowling', G, G.lag, 1 / 36); if (q !== G.q) { quality(q); G.lag = 1 / 60; } G.watch = 0; } }
      const most = [150e3, 330e3, 620e3, 1150e3][G.q + 1], cw = Math.round(Math.min(ctx.canvas.width, Math.sqrt(most * W / H))), ch = Math.round(cw * H / W);
      if (G.cw !== cw || G.ch !== ch) { G.cw = cw; G.ch = ch; G.r.setSize(cw, ch, false); G.cam.aspect = W / H; G.cam.updateProjectionMatrix(); }
      if (!G.toon && this.t > 0.6) { stage(); G.r.compile(G.toon.S, G.toon.cam); } // The cartoons' stage is built while you look at the menu.
      if (this.busy) this.both(dt, tv); else { this.lane(dt); ctx.drawImage(G.r.domElement, 0, 0, W, H); }
      this.hud(dt);
    },
    // The alley in 3D.
    lane(dt) {
      this.camera(dt); this.place3d(dt); this.jurtu(dt); this.lights(); G.r.render(G.scene, G.cam);
      if (G.r.getContext().isContextLost()) { ctx.fillStyle = '#07061a'; ctx.fillRect(0, 0, this.W, this.H); }
    },
    // During a cartoon there are two pictures in 3D: the alley and what is on the screen. A phone that can't do both at once draws them in turn.
    both(dt, tv) {
      const { W, H } = this, gl = G.r.domElement, { cw, ch } = G, first = G.reel !== tv, keep_ = (c, x, y, w, h) => { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } c.getContext('2d').drawImage(gl, x, y, w, h, 0, 0, w, h); };
      if (first) { G.reel = tv; G.owed = 0; G.turn = 0; G.pace = 1 / 60; G.turns = G.q < 1 || G.late > 1; G.behind = G.behind || document.createElement('canvas'); G.pic = G.pic || document.createElement('canvas'); }
      G.pace = G.pace * 0.95 + dt * 0.05; if (G.pace > 1 / 45 && !G.turns) { G.turns = true; G.late++; }
      const all = first || !G.turns; G.owed += dt; G.turn ^= 1;
      if (all || G.turn) { this.lane(G.owed); G.owed = 0; keep_(G.behind, 0, 0, cw, ch); }
      if (all || !G.turn) { const w = Math.min(cw, Math.floor(ch * 1.5), Math.round(this.big().w * cw / W * 1.35)) & ~1, h = Math.round(w / 1.5); film(tv.id, tv.say, calm() ? SHOWS[tv.id].still : Math.max(0, tv.t - LEAD), w, h); keep_(G.pic, 0, ch - h, w, h); }
      ctx.drawImage(G.behind, 0, 0, W, H);
    },
    // Behind the ball while you aim. It follows the ball down the lane, stops in front of the pins, and glides back.
    // A slow replay has a camera of its own (see SHOTS).
    camera(dt) {
      const c = G.eye, cam = G.cam, lens = (l) => { if (G.lens !== l) { G.lens = l; cam.fov = 2 * Math.atan(0.5 / l) * 180 / Math.PI; cam.updateProjectionMatrix(); } };
      if (this.phase === 'replay') {
        const s = SHOTS[this.shot % SHOTS.length], k = clamp(this.pt * REPLAY.slow / (REPLAY.from + REPLAY.long), 0, 1), at = (i) => s.from[i] + (s.to[i] - s.from[i]) * k;
        cam.position.set(at(0), at(1), at(2)); cam.lookAt(s.at[0], s.at[1], s.at[2]); lens(s.lens[view.tall ? 0 : 1]); c.k = 1; c.x = 0; return;
      }
      lens(LENS);
      const near = this.phase === 'look' || this.phase === 'show' || this.phase === 'end' || this.phase === 'done' || (this.phase === 'clear' && this.pt < 0.3);
      const to = near ? 1 : this.phase === 'roll' ? clamp(-this.ball.z / (LONG * 0.9), 0, 1) : 0;
      const aside = this.phase === 'menu' ? (this.W / 2 - this.spots().ball) / this.wide() : 0; // The ball lies beside the menu when that is wide.
      if (c.k === null) { c.k = to; c.x = aside; }
      c.k += (to - c.k) * (1 - Math.exp(-dt * (this.phase === 'roll' ? 6 : 4.5)));
      const aim = this.phase === 'aim' || this.phase === 'roll' ? this.ball.x * (0.42 - 0.16 * c.k) : aside;
      c.x += (aim - c.x) * (1 - Math.exp(-dt * 9));
      const stop = view.tall ? { y: 1.5, z: 4.9 - LONG, down: 0.2 } : { y: 1.42, z: 3.8 - LONG, down: view.low ? 0.205 : 0.225 }, mix = (a, b) => a + (b - a) * c.k;
      cam.position.set(c.x, mix(EYE.y, stop.y), mix(EYE.z, stop.z));
      cam.rotation.set(-mix(EYE.down, stop.down), 0, 0);
    },
    // The moment of the slow replay that shows now: where the ball and the pins were, between two of the kept moments.
    moment() {
      const r = this.rec, t = this.hitAt - REPLAY.from + this.pt * REPLAY.slow; let i = 1; while (i < r.length - 1 && r[i].t < t) i++;
      const a = r[i - 1], b = r[i], k = clamp((t - a.t) / Math.max(1e-6, b.t - a.t), 0, 1), mix = (p, q) => p.map((v, j) => v + (q[j] - v) * k);
      return { ball: mix(a.b, b.b), pins: a.p.map((p, j) => { const [x, y, z, ax, ay, az] = mix(p, b.p[j]), l = Math.sqrt(ax * ax + ay * ay + az * az) || 1; return { x, y, z, ax: ax / l, ay: ay / l, az: az / l, gone: y < -0.5 }; }) };
    },
    // Puts the pins, the ball, their shadows, the bar and the dots on the lane where the game has them.
    place3d(dt) {
      const { pin, pin2, shade, dots, ball, ball2, m4, q4, v1, v2, up } = G, hide = G.none, phase = this.phase, slow = phase === 'replay' ? this.moment() : null;
      let n = 0;
      const put = (p, lift) => {
        if (n > 9) return;
        const y = p.y + lift, a = Math.sqrt(p.ax * p.ax + p.az * p.az);
        q4.setFromUnitVectors(up, v1.set(p.ax, p.ay, p.az)); m4.compose(v2.set(p.x, y, p.z), q4, G.one); pin.setMatrixAt(n, m4);
        const on = p.x < HALF && p.x > -HALF && p.z > -DECK; // Only the lane itself is shiny enough to mirror.
        if (on && y > 0.03 && y < 0.5) pin2.setMatrixAt(n, m4); else pin2.setMatrixAt(n, hide);
        // The shadow gets as long as the pin when it lies down, and fades as it flies up.
        if (on && y < 0.55) { q4.setFromAxisAngle(up, Math.atan2(p.ax, p.az)); const k = 1 - clamp((y - PIN.mid) / 0.4, 0, 1) * 0.6; m4.compose(v2.set(p.x + p.ax * 0.03, 0.004, p.z + p.az * 0.03), q4, v1.set(0.2 * k, 1, (0.2 + a * 0.26) * k)); shade.setMatrixAt(n, m4); } else shade.setMatrixAt(n, hide);
        n++;
      };
      const lift = this.lift || 0;
      if (slow) { for (const p of slow.pins) if (!p.gone) put(p, 0); }
      else if (phase === 'clear' && !this.set) { for (const p of this.world.pins) if (!p.gone) put(p, 0); for (const p of this.kept) put(p, lift); }
      else for (const p of this.pins) if (!p.gone) put(p, phase === 'clear' ? lift : 0);
      for (let i = n; i < 10; i++) { pin.setMatrixAt(i, hide); pin2.setMatrixAt(i, hide); shade.setMatrixAt(i, hide); }
      // The ball turns as fast as it really spins.
      const b = this.ball, at = slow ? { x: slow.ball[0], y: slow.ball[1], z: slow.ball[2] } : b, show = slow ? at.y > -0.3 && at.z > -BACK + 0.12 : !b.gone && phase !== 'clear' && phase !== 'show' && phase !== 'end' && phase !== 'done';
      ball.visible = show; this.wear(this.me.ball);
      if (show) {
        const w = Math.sqrt(b.wx * b.wx + b.wy * b.wy + b.wz * b.wz);
        if (slow) ball.quaternion.premultiply(q4.setFromAxisAngle(v1.set(-1, 0, 0), dt * 20));
        else if (phase === 'roll' && w > 0.01) ball.quaternion.premultiply(q4.setFromAxisAngle(v1.set(b.wx / w, b.wy / w, b.wz / w), w * dt));
        else if (phase === 'aim' && this.pt < 0.1) ball.quaternion.copy(G.rest);
        else if (phase === 'menu') ball.quaternion.setFromAxisAngle(up, calm() ? 0 : Math.sin(this.pt * 0.8) * 0.7);
        const pop = phase === 'aim' || phase === 'menu' ? clamp(this.pt / 0.22, 0, 1) : 1;
        ball.position.set(at.x, at.y - (1 - pop) * 0.25, at.z);
      }
      const flat = show && at.x < HALF && at.x > -HALF && at.z > -DECK;
      ball2.visible = flat; if (flat) { ball2.position.copy(ball.position); ball2.quaternion.copy(ball.quaternion); }
      if (flat) m4.compose(v2.set(at.x + 0.015, 0.004, at.z + 0.02), q4.identity(), v1.set(0.33, 1, 0.33)); shade.setMatrixAt(10, flat ? m4 : hide);
      pin.instanceMatrix.needsUpdate = pin2.instanceMatrix.needsUpdate = shade.instanceMatrix.needsUpdate = true;
      // Dots: straight ahead while you aim.
      const aiming = phase === 'aim', busy = this.path || this.step || this.keys.ArrowLeft || this.keys.ArrowRight;
      G.dotsOn += ((aiming && this.mine ? busy ? 0.8 : 0.3 : 0) - G.dotsOn) * Math.min(1, dt * 9); G.dotMat.opacity = G.dotsOn; dots.visible = G.dotsOn > 0.02;
      if (aiming) {
        const slope = this.step ? this.swing / LONG : 0;
        for (let i = 0; i < 30; i++) { const z = 0.36 + i * 0.24; if (z < LONG - 0.25) m4.compose(v2.set(this.x + slope * z, 0.006, -z), q4.identity(), v1.set(0.026, 1, 0.045)); dots.setMatrixAt(i, z < LONG - 0.25 ? m4 : hide); }
        dots.instanceMatrix.needsUpdate = true;
      }
      // A line of light where the ball went. Its bright end is at the ball.
      const way = G.trail; if (phase !== 'roll' && phase !== 'look' && phase !== 'replay') { if (aiming) way.length = 0; G.ribMat.opacity = Math.max(0, G.ribMat.opacity - dt * 4); }
      if (phase === 'roll') {
        G.ribMat.opacity = 1;
        if (flat && (!way.length || way[way.length - 1][1] - b.z > 0.2) && way.length < TRAIL) way.push([b.x, b.z]);
        const pos = G.ribbon.attributes.position, far = way.length;
        for (let i = 0; i < TRAIL; i++) {
          const k = i - (TRAIL - far), p = way[Math.max(0, k)] || [b.x, b.z], end = i === TRAIL - 1 && flat, x = end ? b.x : p[0], z = end ? b.z : p[1], w = 0.06 * Math.min(1, Math.max(0, k + 1) / 5);
          pos.setXYZ(i * 2, x - w, 0.008, z); pos.setXYZ(i * 2 + 1, x + w, 0.008, z);
        }
        pos.needsUpdate = true;
      }
      G.rib.visible = G.ribMat.opacity > 0.02 && way.length > 1;
      const bar = this.bar; G.bar.visible = phase === 'clear' && !!bar; if (G.bar.visible) G.bar.position.set(0, bar.y, bar.z);
      // The bumpers come up out of the gutters.
      G.railUp += ((pick.rails ? 1 : 0) - G.railUp) * Math.min(1, dt * 9);
      G.rails.forEach((g, i) => { g.visible = G.railUp > (i ? 0.95 : 0.02); g.position.y = (G.railUp - 1) * 0.2; });
      G.gold.visible = !slow; // From above it would lie across the pins.
    },
    // Gives the ball its look (see LOOKS).
    wear(i) {
      if (G.worn === i) return; G.worn = i;
      const m = look(i)[G.q >= 2 ? 1 : 0]; G.ball.material = m; G.ball2.material = m;
      G.ribMat.color.set(LOOKS[i].tint).multiplyScalar(1.1); G.holes.color.set(LOOKS[i].holes || '#07060c');
    },
    // Jurtu. He watches from beside the lane and hops when all the pins fall. When it is his turn he comes to the ball.
    jurtu(dt) {
      const o = G.jurtu, menu = this.phase === 'menu', turn_ = !this.mine && (this.phase === 'aim' || this.phase === 'roll');
      // Beside the lane he stands as close as the picture is wide enough for.
      const x = PITCH / 2, far = clamp(x * LENS * this.H / (this.W / 2 - 40) - EYE.z, 1.4, 5.8), to = menu ? [(view.tall ? -150 : -142) / this.wide(), 0.05, 0.004] : turn_ ? [clamp(this.phase === 'aim' ? this.ball.x : this.x, -0.3, 0.4) - 0.27, 0.12, 0.004] : [x, -far, 0.052];
      if (!o.at) o.at = to.slice();
      const dx = to[0] - o.at[0], dz = to[1] - o.at[1], d = Math.sqrt(dx * dx + dz * dz), go = Math.min(1, dt * 6), still = calm();
      o.at[0] += dx * go; o.at[1] += dz * go; o.at[2] += (to[2] - o.at[2]) * go;
      const since = this.t - (this.moodAt === undefined ? -99 : this.moodAt), glad = this.mood > 0 && since < 3.6, sad = this.mood < 0 && since < 2.6;
      const beat = this.t * (glad ? 5.2 : 1.7) * Math.PI / 2, hop = still ? 0 : Math.abs(Math.sin(beat)) * (glad ? 0.16 : 0.02) + Math.min(0.16, d * 0.35), squash = still ? 1 : 1 - Math.max(0, 0.06 - hop) * (glad ? 3 : 1);
      o.position.set(o.at[0], o.at[2] + hop, o.at[1]); o.scale.set(2 - squash, squash, 1); jurtuFace(glad ? 1 : sad ? -1 : 0);
      o.rotation.set(0, (menu ? 0.35 : turn_ ? 0 : -0.35) + (still ? 0 : sad ? Math.sin(this.t * 14) * 0.35 : glad ? Math.sin(beat) * 0.5 : 0), 0);
      o.visible = this.phase !== 'replay' && this.phase !== 'end' && this.phase !== 'done';
      const soft = o.visible ? 1 - hop * 2 : 0; G.shade.setMatrixAt(11, G.m4.compose(G.v2.set(o.at[0], o.at[2] + 0.001, o.at[1]), G.q4.identity(), G.v1.set(0.33 * soft, 1, 0.25 * soft)));
    },
    // The neon: it breathes a little and blinks after a strike (never faster than three times a second, because fast flashes
    // can hurt some people). The sign says what you threw.
    lights() {
      const party = this.sign && (this.phase === 'look' || this.phase === 'replay' || (this.phase === 'end' && this.ending.title)) ? 1 : 0, t = this.t, still = calm();
      const beat = party && !still ? (Math.floor(t * 5) % 2 ? 1.9 : 0.6) : 1 + (still ? 0 : Math.sin(t * 1.7) * 0.05);
      G.neon[0].color.copy(G.pink).multiplyScalar(beat); G.neon[1].color.copy(G.cyan).multiplyScalar(party && !still ? 2.5 - beat : beat);
      const say = this.sign || '', flip = party && !still ? Math.floor(t * 5) % 2 : 0;
      if (G.said !== say || G.flip !== flip) { G.said = say; G.flip = flip; paintSign(say, flip); }
    },

    /* ---------- On top of the picture ---------- */
    hud(dt) {
      const { W, H } = this, phase = this.phase;
      if (phase === 'menu') this.menu();
      else if (phase === 'replay') this.film_();
      else if (phase === 'end' || phase === 'done') this.results();
      else {
        this.screen();
        this.finger(dt);
        if (phase === 'aim' && this.mine) this.help();
        if (!this.mine && !this.fast && !this.tv && phase !== 'roll') pill(Arcade.touch ? 'TAP: FASTER' : 'SPACE: FASTER', W / 2, H - 30, 8, 'rgba(255,255,255,.7)');
        if (phase === 'roll' && this.pt < 1.1) { ctx.globalAlpha = clamp((1.1 - this.pt) * 3, 0, 1); pill(Math.round(this.speed * 3.6) + ' KM/H', W / 2, H - 30, 10, '#5ce1e6'); ctx.globalAlpha = 1; }
        this.paint(this.buttons());
      }
      for (const b of this.bits) { b.t += dt; b.vy += H * 1.5 * dt; b.x += b.vx * dt; b.y += b.vy * dt; ctx.globalAlpha = clamp((b.l - b.t) * 3, 0, 1); ctx.fillStyle = b.c; ctx.fillRect(b.x, b.y, b.s, b.s); }
      ctx.globalAlpha = 1; this.bits = this.bits.filter((b) => b.t < b.l && b.y < H + 20);
      if (this.note && !(phase === 'look' && this.sign)) this.shout(); // After a strike or a spare the sign over the pins says it.
      if (this.ask) {
        ctx.fillStyle = 'rgba(7,6,26,.72)'; ctx.fillRect(0, 0, W, H);
        box(W / 2 - 140, H / 2 - 62, 280, 132, 'rgba(16,12,38,.97)', '#ff4fa0'); words('BACK TO THE MENU?', W / 2, H / 2 - 34, 12, '#ffffff'); words('This game stops.', W / 2, H / 2 - 14, 8, 'rgba(255,255,255,.65)');
        this.paint(this.buttons());
      }
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    },
    // The finger's trail: a line of neon that fades.
    finger(dt) {
      const trail = this.path && this.path.length > 1 && !this.ask ? this.path : this.trail && this.trail.path;
      if (this.trail && (this.trail.t += dt) > 0.45) this.trail = null;
      if (!trail || !this.mine) return;
      const a = this.path ? 1 : 1 - (this.trail ? this.trail.t / 0.45 : 1), pts = trail.slice(-26);
      ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
      for (const [w, c, o] of [[13, '#ff4fa0', 0.28], [6, '#ff8fc4', 0.6], [2.5, '#ffffff', 0.95]]) {
        ctx.strokeStyle = c; ctx.lineWidth = w; ctx.globalAlpha = o * Math.max(0, a); ctx.beginPath();
        pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
      }
      ctx.restore();
    },
    // What to do, for as long as it is new to you (or when nothing happens for a while): a finger that shows the swipe.
    help() {
      const { W, H } = this;
      if (this.step) {
        pill(this.step === 1 ? 'SPACE: STOP THE ARROW' : 'SPACE: THROW', W / 2, H - 30, 9, '#ffffff');
        if (this.step === 2) { const w = 190, x = W / 2 - w / 2, y = H - 78; box(x - 5, y - 5, w + 10, 24, 'rgba(10,8,26,.8)', '', 8); const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, '#3fe0ef'); g.addColorStop(1, '#ff4fa0'); box(x, y, Math.max(8, w * this.power), 14, g, '', 5); }
        return;
      }
      if (this.tip) { pill(this.tip.text, W / 2, H - 30, 10, '#ffd56b'); return; }
      const fresh = pick.thrown < 3;
      if (this.path || (!fresh && pick.thrown > 7 && this.pt < 9)) return;
      if (!fresh && this.pt < 9) { pill('BEND YOUR SWIPE TO CURVE THE BALL', W / 2 + 14, H - 27, 7.5, '#ffffff'); return; }
      pill(Arcade.touch ? 'SWIPE UP TO THROW' : 'DRAG UP, OR PRESS SPACE', W / 2, H - 30, Arcade.touch ? 10 : 9, '#ffffff');
      const k = (this.t % 1.7) / 1.1; if (k > 1 || calm()) return;
      const x = W / 2 + (this.x - G.eye.x) * this.wide(), y0 = H * 0.86, y = y0 - H * 0.3 * k * k;
      ctx.globalAlpha = Math.min(1, k * 6, (1 - k) * 4);
      const g = ctx.createLinearGradient(0, y0, 0, y); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,.55)'); ctx.strokeStyle = g; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.beginPath(); ctx.arc(x, y, 13, 0, 7); ctx.fill(); ctx.strokeStyle = '#ff4fa0'; ctx.lineWidth = 3; ctx.stroke();
      ctx.globalAlpha = 1;
    },
    // The big word after a throw.
    shout() {
      const n = this.note; if (n.t < 0) return;
      const { W, H } = this, k = clamp(n.t / 0.2, 0, 1), s = calm() ? 1 : 1 + 0.9 * (1 - k) * (1 - k), out = clamp((n.long - n.t) * 5, 0, 1);
      ctx.save(); ctx.globalAlpha = Math.min(k * 2, 1) * out; ctx.translate(W / 2, H * 0.44); ctx.scale(s, s);
      neon(ctx, n.text, 0, 0, fits(ctx, n.text, view.tall || view.low ? 34 : 44, W * 0.92), n.col === '#ffffff' ? '#ff4fa0' : n.col);
      ctx.restore();
    },
    // The screen over the lane: where it hangs when it shows the points, and when it shows a cartoon. pad: how thick its edge is, lip: below.
    small() {
      const { W } = this, n = this.players.length, side = !view.tall && n > 1 ? 156 : 0, h = view.tall ? 40 : view.low ? clamp(this.H * 0.088, 28, 40) : 52, w = view.tall ? W - 10 : Math.min(W - 20, 720 + side);
      return { x: (W - w) / 2, y: view.low ? 5 : 7, w, h: h + 10 + (view.tall && n > 1 ? 18 : 0), pad: 5, lip: 5, side, sheet: h };
    },
    big() {
      const { W, H } = this, pad = view.tall ? 8 : view.low ? 8 : 12, lip = view.tall ? 24 : view.low ? 20 : 28, ih = Math.min((W - (view.tall ? 14 : 40) - pad * 2) / 1.5, H * (view.low ? 0.79 : 0.7)), w = ih * 1.5 + pad * 2, h = ih + pad + lip;
      return { x: (W - w) / 2, y: view.tall ? H * 0.1 : view.low ? 12 : H * 0.075, w, h, pad, lip };
    },
    // It hangs on two rods. For a cartoon it comes down and gets big, and then it goes up again.
    screen() {
      const { W } = this, tv = this.tv, k = !tv ? 0 : calm() ? (this.busy ? 1 : 0) : Math.min(leap(tv.t, 0, 0.42), 1 - ease(tv.t, tv.long, tv.long + 0.28)), s = this.small(), b = this.big();
      const mix = (p) => s[p] + (b[p] - s[p]) * k, x = mix('x'), y = mix('y'), w = mix('w'), h = mix('h'), pad = mix('pad'), lip = mix('lip'), ix = x + pad, iy = y + pad, iw = w - pad * 2, ih = h - pad - lip, deep = 5 + 6 * k;
      if (k > 0) { ctx.fillStyle = `rgba(6,3,20,${0.55 * clamp(k, 0, 1)})`; ctx.fillRect(0, 0, W, this.H); }
      for (const p of [0.15, 0.85]) { const rx = x + w * p; ctx.fillStyle = '#1d1933'; ctx.fillRect(rx - 4, 0, 8, y + 3); ctx.fillStyle = '#6f6a94'; ctx.fillRect(rx - 2.5, 0, 2.5, y + 3); }
      // You look up at it, so its underside shows.
      ctx.fillStyle = '#0a0816'; ctx.beginPath(); ctx.moveTo(x + 5, y + h - 4); ctx.lineTo(x + w - 5, y + h - 4); ctx.lineTo(x + w - 5 - deep * 2, y + h + deep); ctx.lineTo(x + 5 + deep * 2, y + h + deep); ctx.fill();
      const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#5d5780'); g.addColorStop(Math.min(0.2, 5 / h), '#37315a'); g.addColorStop(1, '#1a1631'); box(x, y, w, h, g, '', 9);
      ctx.save(); rr(ctx, ix, iy, iw, ih, 5); ctx.clip(); const q = ctx.createLinearGradient(0, iy, 0, iy + ih); q.addColorStop(0, '#1a1560'); q.addColorStop(1, '#0a0826'); ctx.fillStyle = q; ctx.fillRect(ix, iy, iw, ih);
      const seen = clamp(1 - k * 2.6, 0, 1), show = clamp((k - 0.3) * 3, 0, 1);
      if (seen > 0) {
        ctx.globalAlpha = seen; const n = this.players.length, side = s.side, x0 = s.x + s.pad, y0 = iy;
        board(ctx, this.me.rolls, x0 + side, y0, s.w - s.pad * 2 - side, s.sheet, this.round, this.me.tint);
        if (n > 1) { if (side) this.names(x0, y0, side - 6, s.sheet, n > 2 ? 2 : 1); else this.names(x0, y0 + s.sheet + 2, s.w - s.pad * 2, 16, n); }
      }
      if (show > 0 && G.pic) {
        ctx.globalAlpha = show; ctx.drawImage(G.pic, ix, iy + (ih - iw / 1.5) / 2, iw, iw / 1.5);
        // An old television: thin dark lines, and light on the glass.
        if (!G.lines) { const c = document.createElement('canvas'); c.width = 1; c.height = 3; const l = c.getContext('2d'); l.fillStyle = 'rgba(5,0,25,.5)'; l.fillRect(0, 2, 1, 1); G.lines = ctx.createPattern(c, 'repeat'); }
        ctx.globalAlpha = show * 0.28; ctx.fillStyle = G.lines; ctx.fillRect(ix, iy, iw, ih); ctx.globalAlpha = show;
        const l = ctx.createLinearGradient(ix, iy, ix + iw * 0.5, iy + ih); l.addColorStop(0, 'rgba(255,255,255,.2)'); l.addColorStop(0.42, 'rgba(255,255,255,.05)'); l.addColorStop(0.43, 'rgba(255,255,255,0)'); ctx.fillStyle = l; ctx.fillRect(ix, iy, iw, ih);
      }
      ctx.restore(); ctx.globalAlpha = 1;
      if (k > 0.8) {
        const cy = y + h - lip / 2 + 1; ctx.globalAlpha = clamp((k - 0.8) * 5, 0, 1); ctx.fillStyle = '#7dff6a'; ctx.beginPath(); ctx.arc(ix + 6, cy - 1, 2.6, 0, 7); ctx.fill();
        ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = font(7); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillText('JURTU TV', ix + 15, cy); ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillText(Arcade.touch ? 'TAP TO SKIP' : 'SPACE TO SKIP', ix + iw - 2, cy); ctx.globalAlpha = 1;
      }
    },
    // Everybody's points so far, in columns. Whose turn it is has a bright edge.
    names(x, y, w, h, cols) {
      const n = this.players.length, rows = Math.ceil(n / cols), cw = (w - (cols - 1) * 4) / cols, rh = (h - (rows - 1) * 3) / rows, one = !view.tall && n < 3;
      this.players.forEach((p, i) => {
        const px = x + (i % cols) * (cw + 4), py = y + Math.floor(i / cols) * (rh + 3), on = i === this.who, name = one ? p.name : p.short, size = Math.min(one ? 9 : 8, rh * 0.62), mid = py + rh / 2 + 1;
        rr(ctx, px + 0.75, py + 0.75, cw - 1.5, rh - 1.5, 5); ctx.fillStyle = on ? 'rgba(255,255,255,.14)' : 'rgba(10,8,26,.45)'; ctx.fill(); if (on) { ctx.strokeStyle = p.tint; ctx.lineWidth = 1.5; ctx.stroke(); }
        ctx.font = font(size); ctx.textBaseline = 'middle';
        if (view.tall) { ctx.textAlign = 'center'; const a = name + ' ', b = String(total(p.rolls)), wa = ctx.measureText(a).width, all = wa + ctx.measureText(b).width; ctx.textAlign = 'left'; ctx.fillStyle = p.tint; ctx.fillText(a, px + (cw - all) / 2, mid); ctx.fillStyle = '#ffffff'; ctx.fillText(b, px + (cw - all) / 2 + wa, mid); }
        else { ctx.textAlign = 'left'; ctx.fillStyle = p.tint; ctx.fillText(name, px + 7, mid); ctx.textAlign = 'right'; ctx.fillStyle = '#ffffff'; ctx.fillText(total(p.rolls), px + cw - 6, mid); }
      });
    },
    paint(list) {
      const at = this.path && this.path[0];
      for (const b of list) {
        const hot = at && inBox(at, b), col = b.tint || '#ff4fa0', cy = b.y + b.h / 2;
        box(b.x, b.y, b.w, b.h, hot ? '#ffffff' : b.on ? col : 'rgba(13,10,32,.9)', hot || b.on ? '#ffffff' : col, b.small || b.arrow ? b.h / 2 : 11);
        const ink = hot || b.on ? '#120d24' : '#ffffff';
        if (b.arrow) { ctx.fillStyle = ink; ctx.beginPath(); ctx.moveTo(b.x + b.w / 2 + b.arrow * 8, cy); ctx.lineTo(b.x + b.w / 2 - b.arrow * 6, cy - 9); ctx.lineTo(b.x + b.w / 2 - b.arrow * 6, cy + 9); ctx.fill(); }
        else if (b.bars) { ctx.fillStyle = ink; for (const d of [-7, -1, 5]) ctx.fillRect(b.x + b.w / 2 - 9, cy + d, 18, 2.6); }
        else {
          words(b.label, b.x + b.w / 2, b.n ? cy - 6 : cy + 1, b.small ? 9 : b.n ? 15 : 12, ink);
          for (let i = 0; i < (b.n || 0); i++) { ctx.fillStyle = b.on || hot ? ink : TINT[i]; ctx.beginPath(); ctx.arc(b.x + b.w / 2 + (i - (b.n - 1) / 2) * 12, cy + 12, 3.6, 0, 7); ctx.fill(); }
        }
      }
    },
    menu() {
      const { H } = this, list = this.buttons(), at = this.spots(), x = at.panel, y = at.top + 10;
      box(x - 190, y - 30, 380, 204, 'rgba(10,8,26,.78)', 'rgba(255,79,160,.7)', 18);
      words('PLAY AGAINST JURTU', x, y - 13, 9, '#ff8fc4'); words('WITH FRIENDS ON ONE SCREEN', x, y + 56, 9, '#8ff0f7');
      this.paint(list); words(LOOKS[pick.ball].name, at.ball, H * 0.78 + H * 0.05 + 12, 8, '#ffffff', 3);
    },
    // Black bars above and below the slow replay, as in a film.
    film_() {
      const { W, H } = this, k = clamp(this.pt / 0.18, 0, 1), h = H * 0.085 * k; ctx.fillStyle = '#05040f'; ctx.fillRect(0, 0, W, h); ctx.fillRect(0, H - h, W, h);
      ctx.globalAlpha = k; ctx.fillStyle = '#ff4f6b'; if (calm() || this.t % 0.8 < 0.5) { ctx.beginPath(); ctx.arc(20, H * 0.0425, 5, 0, 7); ctx.fill(); }
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = font(10); ctx.fillStyle = '#ffffff'; ctx.fillText('REPLAY', 33, H * 0.0425 + 1);
      words(Arcade.touch ? 'TAP TO SKIP' : 'SPACE TO SKIP', W / 2, H - H * 0.0425 + 1, 8, 'rgba(255,255,255,.6)'); ctx.globalAlpha = 1;
    },
    // The end: everybody's whole score sheet, under the sign that says who won.
    results() {
      const { W, H } = this, n = this.players.length, k = clamp(this.pt / 0.3, 0, 1), tall = view.tall, all = Math.min(W - 16, 680), x = (W - all) / 2;
      const top = H * (tall ? 0.375 : 0.33), big = n === 1 ? 74 : 0, h = tall ? 46 : view.low ? clamp((H - top - big) / n - 25, 26, 46) : 56, row = h + (tall ? 28 : 24), y0 = top + (H - top - big - n * row) * 0.25;
      ctx.globalAlpha = k; const g = ctx.createLinearGradient(0, top - 40, 0, top + 20); g.addColorStop(0, 'rgba(7,6,26,0)'); g.addColorStop(1, 'rgba(7,6,26,.72)'); ctx.fillStyle = g; ctx.fillRect(0, top - 40, W, H - top + 40);
      if (big) neon(ctx, String(this.ending.score), W / 2, y0 + 30, 56, '#3fe0ef');
      this.players.forEach((p, i) => {
        const y = y0 + big + i * row + 8; ctx.textBaseline = 'middle';
        if (n > 1) { ctx.textAlign = 'left'; ctx.font = font(10); ctx.fillStyle = p.tint; ctx.fillText(p.name, x + 2, y); ctx.textAlign = 'right'; ctx.font = font(13); ctx.fillStyle = '#ffffff'; ctx.fillText(total(p.rolls), x + all - 2, y); }
        board(ctx, p.rolls, x, y + 11, all, h, -1, p.tint);
      });
      ctx.globalAlpha = 1;
    },
    // A square picture of the end with all the score sheets, for "Share picture" in the site's end box (see picture() in js/arcade.js).
    picture() {
      if (!G || !this.ending) return null;
      const S = 1080, c = document.createElement('canvas'), g = c.getContext('2d'), e = this.ending, n = this.players.length; c.width = c.height = S;
      // The alley with ten new pins and its own name on the sign, taken with the same camera.
      const { r, cam, eye } = G, was = { k: eye.k, x: eye.x, phase: this.phase, pins: this.pins };
      try {
        this.rack(); this.phase = 'aim'; eye.k = 0; eye.x = 0; this.lift = 0; this.ball = newBall(0); G.lens = 0; paintSign('', 0); G.said = null; G.neon[0].color.copy(G.pink); G.neon[1].color.copy(G.cyan);
        r.setSize(S, S, false); cam.aspect = 1; this.camera(0); this.place3d(0); G.jurtu.visible = false; G.dots.visible = false; r.render(G.scene, cam); g.drawImage(r.domElement, 0, 0, S, S);
      } catch (err) { g.fillStyle = '#0d0a24'; g.fillRect(0, 0, S, S); }
      Object.assign(eye, { k: was.k, x: was.x }); this.phase = was.phase; this.pins = was.pins; G.cw = 0; G.lens = 0;
      const shade = g.createLinearGradient(0, S * 0.36, 0, S); shade.addColorStop(0, 'rgba(7,6,26,0)'); shade.addColorStop(0.2, 'rgba(7,6,26,.86)'); shade.addColorStop(1, 'rgba(7,6,26,.95)'); g.fillStyle = shade; g.fillRect(0, S * 0.36, S, S * 0.64);
      const h = n > 2 ? 84 : 104, row = h + (n > 2 ? 34 : 52), x = 40, all = S - 80;
      let y = n > 2 ? 484 : 540; neon(g, e.head, S / 2, y, fits(g, e.head, n > 2 ? 40 : 52, S * 0.86), '#ff4fa0');
      if (n === 1) { neon(g, String(e.score), S / 2, y + 140, 130, '#3fe0ef'); y += 216; }
      this.players.forEach((p, i) => {
        const at = y + (n > 2 ? 54 : 84) + i * row; g.textBaseline = 'middle';
        if (n > 1) { g.textAlign = 'left'; g.font = font(n > 2 ? 20 : 26); g.fillStyle = p.tint; g.fillText(p.name, x + 4, at); g.textAlign = 'right'; g.fillStyle = '#ffffff'; g.fillText(total(p.rolls), x + all - 4, at); }
        board(g, p.rolls, x, at + (n > 1 ? n > 2 ? 16 : 24 : -40), all, h, -1, p.tint);
      });
      g.textAlign = 'center'; g.font = font(26); g.fillStyle = '#b8e65c'; g.fillText('PLAY FREE ON JURTU.COM', S / 2, S - 40);
      return new Promise((done) => c.toBlob((b) => done(b ? new File([b], 'jurtu-bowling.jpg', { type: 'image/jpeg' }) : null), 'image/jpeg', 0.9));
    },
  };

  /* ---------- Boxes and letters ---------- */
  // A box with round corners.
  function rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function box(x, y, w, h, fill, edge, r = 12) { rr(ctx, x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 2; ctx.stroke(); } }
  function words(text, x, y, size, col, edge = 0) {
    ctx.font = font(size); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (edge) { ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(7,6,26,.85)'; ctx.lineWidth = edge * 2; ctx.strokeText(text, x, y); }
    ctx.fillStyle = col; ctx.fillText(text, x, y);
  }
  function pill(text, x, y, size, col) { ctx.font = font(size); const w = ctx.measureText(text).width + size * 2.6; box(x - w / 2, y - size * 1.25, w, size * 2.5, 'rgba(10,8,26,.8)', '', size * 1.25); words(text, x, y + 1, size, col); }
  // The biggest size, up to the one asked for, at which a line is not wider than most.
  function fits(g, text, size, most) { g.font = font(size); const w = g.measureText(text).width; return w > most ? size * most / w : size; }
  // White letters in a neon tube.
  function neon(g, text, x, y, size, col) {
    g.font = font(size); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(7,6,26,.85)'; g.lineWidth = size * 0.42; g.strokeText(text, x, y);
    g.strokeStyle = col; g.lineWidth = size * 0.2; g.strokeText(text, x, y);
    g.fillStyle = '#ffffff'; g.fillText(text, x, y);
  }
  // One player's score sheet: ten boxes, as on the screen over a real lane. on: the round being played, with a bright edge.
  function board(g, rolls, x0, y, all, h, on, tint) {
    const rows = sheet(rolls), gap = all / 190, last = 1.4, w = (all - gap * 9) / (9 + last), big = Math.min(h * 0.24, w * 0.285), small = big * 0.55;
    g.textBaseline = 'middle';
    for (let f = 0; f < 10; f++) {
      const x = x0 + f * (w + gap), bw = f === 9 ? w * last : w, r = rows[f], hot = f === on;
      rr(g, x, y, bw, h, h * 0.11); g.fillStyle = hot ? 'rgba(24,18,54,.94)' : 'rgba(10,8,26,.8)'; g.fill();
      g.strokeStyle = hot ? tint : 'rgba(255,255,255,.2)'; g.lineWidth = hot ? h / 22 : h / 44; g.stroke();
      if (!r.marks.length) { g.textAlign = 'left'; g.font = font(small); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillText(f + 1, x + small * 0.8, y + small * 1.4); } // Which round it is, until the marks need the room.
      g.textAlign = 'center'; g.font = font(big);
      const right = x + bw - big * 0.72, slots = f === 9 ? 3 : 2;
      r.marks.forEach((m, i) => {
        const at = f < 9 && m === 'X' ? 1 : i; // A strike goes in the second place.
        g.fillStyle = m === 'X' || m === '/' ? '#ff6b9a' : '#ffd56b'; g.fillText(m, right - (slots - 1 - at) * big * 1.22, y + h * 0.31);
      });
      if (r.total !== null) { g.fillStyle = '#ffffff'; g.fillText(r.total, x + bw / 2, y + h * 0.73); }
    }
  }
  /* ---------- The cartoons on the screen ----------
     After a strike, a spare, a split or a gutter ball the screen over the lane plays a short cartoon, in the goofy style of the
     screens in real bowling alleys (these are our own). Nothing is recorded: every cartoon is a function of the time t that puts
     simple shapes on a little stage, so it can start, stop and stand still anywhere. */
  const ease = (t, a, b) => { const k = clamp((t - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const leap = (t, a, b) => { const k = clamp((t - a) / (b - a), 0, 1) - 1; return 1 + 2.7 * k * k * k + 1.7 * k * k; }; // Shoots a little past the end and comes back.
  const rand = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const TAU = Math.PI * 2, mod = (a, b) => a - b * Math.floor(a / b);

  // The stage has a few kinds of shapes. Every shape is one kind, moved, turned, sized and coloured, so a whole cartoon is about ten drawings for the phone.
  function stage() {
    const S = new T.Scene(), kinds = {}, o = G.toon = { S, cam: new T.PerspectiveCamera(30, 1.5, 0.05, 80), kinds, cols: {}, M: new T.Matrix4(), m: new T.Matrix4(), q: new T.Quaternion(), e: new T.Euler(), v: new T.Vector3(), s: new T.Vector3(), d: new T.Vector3(), up: new T.Vector3(0, 1, 0) };
    S.add(new T.HemisphereLight('#ffffff', '#7a63b8', 1.7)); const sun = new T.DirectionalLight('#fff3dc', 2.3); sun.position.set(-3, 6, 7); S.add(sun);
    const shiny = (more) => new T.MeshPhongMaterial({ shininess: 80, specular: '#6f6f6f', toneMapped: false, ...more }), lamp = (more) => new T.MeshBasicMaterial({ toneMapped: false, ...more }), plastic = shiny();
    const kind = (name, geo, most, mat = plastic) => { const m = new T.InstancedMesh(geo, mat, most); m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(most * 3), 3); m.most = most; m.frustumCulled = false; S.add(m); kinds[name] = m; return m; };
    kind('ball', new T.SphereGeometry(1, 36, 24), 30); kind('bead', new T.SphereGeometry(1, 14, 10), 700); kind('box', new T.BoxGeometry(1, 1, 1), 1100);
    kind('tube', new T.CylinderGeometry(1, 1, 1, 14), 420); kind('cone', new T.ConeGeometry(1, 1, 18), 90); kind('ring', new T.TorusGeometry(1, 0.36, 14, 30), 8); kind('hoop', new T.TorusGeometry(1, 0.08, 8, 36), 24);
    kind('arc', new T.TorusGeometry(1, 0.24, 8, 14, Math.PI).rotateZ(Math.PI), 24); kind('dome', new T.SphereGeometry(1, 28, 14, 0, TAU, Math.PI / 2, Math.PI / 2), 6, shiny({ side: T.DoubleSide }));
    kind('gem', new T.IcosahedronGeometry(1, 3), 4, shiny({ flatShading: true, shininess: 160, specular: '#ffffff' }));
    const fruit = new T.TorusGeometry(1, 0.24, 12, 26, Math.PI * 0.62); // Thin at both ends.
    { const p = fruit.attributes.position, uv = fruit.attributes.uv; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), k = 0.3 + 0.7 * Math.pow(Math.sin(uv.getX(i) * Math.PI), 0.45), x = Math.cos(a), y = Math.sin(a); p.setXYZ(i, x + (p.getX(i) - x) * k, y + (p.getY(i) - y) * k, p.getZ(i) * k); } }
    kind('banana', fruit.rotateZ(Math.PI * 1.19), 6);
    { const p = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + Math.PI / 2, r = i % 2 ? 0.45 : 1; p[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } kind('star', new T.ExtrudeGeometry(p, { depth: 0.2, bevelSize: 0.08, bevelThickness: 0.1, bevelSegments: 1 }).translate(0, 0, -0.1), 60); }
    { const p = new T.Shape(); p.moveTo(-7, -4); for (let x = -7; x <= 7.01; x += 0.1) p.lineTo(x, 0.13 * Math.sin(x * 3.2)); p.lineTo(7, -4); kind('wave', new T.ShapeGeometry(p), 8, lamp()); }
    // A cartoon pin: short, with a big head for the face.
    const line = new T.SplineCurve([[0, 0.13], [0.03, 0.155], [0.13, 0.22], [0.26, 0.25], [0.38, 0.23], [0.5, 0.165], [0.58, 0.132], [0.65, 0.132], [0.72, 0.16], [0.8, 0.198], [0.87, 0.204], [0.94, 0.165], [0.985, 0.085], [1, 0]].map(([h, r]) => new T.Vector2(r, h))).getPoints(52);
    const pin = new T.LatheGeometry([new T.Vector2(0, 0), ...line], 26);
    { const p = pin.attributes.position, c = new Float32Array(p.count * 3), white = new T.Color('#ffffff'), red = new T.Color('#e8142c'); for (let i = 0; i < p.count; i++) { const h = p.getY(i); ((h > 0.505 && h < 0.555) || (h > 0.605 && h < 0.655) ? red : white).toArray(c, i * 3); } pin.setAttribute('color', new T.BufferAttribute(c, 3)); }
    kind('pin', pin, 24, shiny({ vertexColors: true, shininess: 110, specular: '#8a8a8a' }));
    // Things without a shadow side: lamps, glass, the beam, soft shadows and soft lights.
    const soft = (a, b) => canvasTex(64, 64, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); q.addColorStop(0, a); q.addColorStop(0.5, b); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); });
    kind('lamp', new T.SphereGeometry(1, 12, 8), 160, lamp()); kind('disc', new T.CircleGeometry(1, 48), 8, lamp()); kind('glass', new T.SphereGeometry(1, 28, 18), 4, shiny({ transparent: true, opacity: 0.28, shininess: 200, specular: '#ffffff', depthWrite: false })).renderOrder = 5;
    const flat = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), puff = soft('rgba(255,255,255,1)', 'rgba(255,255,255,.55)');
    kind('shade', flat, 40, lamp({ map: puff, transparent: true, opacity: 0.45, depthWrite: false })).renderOrder = 1;
    kind('glow', new T.PlaneGeometry(1, 1), 60, lamp({ map: puff, transparent: true, opacity: 0.6, depthWrite: false, blending: T.AdditiveBlending })).renderOrder = 6;
    const ray = canvasTex(4, 64, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(255,255,255,.95)'); q.addColorStop(1, 'rgba(255,255,255,.25)'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
    kind('beam', new T.CylinderGeometry(0.26, 1, 1, 30, 1, true).translate(0, 0.5, 0), 2, lamp({ map: ray, transparent: true, opacity: 0.5, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending })).renderOrder = 6;
    // What is behind it all: 0 a sky, 1 rays, 2 a swirl, 3 a lava lamp. And the floor: 1 squares, 2 boards, 3 plain. Both slowly, without hard flashes.
    const raw = () => ({ value: new T.Color() }), num = () => ({ value: 0 });
    o.sky = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: num(), k: num(), a: raw(), b: raw(), c: raw() },
      vertexShader: 'varying vec2 v; void main() { v = position.xy * vec2(1.5, 1.0); gl_Position = vec4(position.xy, 0.999, 1.0); }',
      fragmentShader: `varying vec2 v; uniform float t, k; uniform vec3 a, b, c;
        void main() {
          vec2 p = v + vec2(0.0, 0.12); float r = length(p) + 0.001, w = atan(p.y, p.x); vec3 o = mix(b, a, smoothstep(-0.7, 1.0, v.y));
          if (k > 2.5) o = mix(mix(a, b, smoothstep(-0.7, 0.7, sin(v.x * 2.6 + t) + sin(v.y * 3.1 - t * 0.7) + sin((v.x + v.y) * 2.1 + t * 0.6))), c, smoothstep(0.7, 1.9, sin(length(v - vec2(sin(t * 0.5), cos(t * 0.4))) * 4.0 - t) + sin(v.x * 1.7 - t * 0.8)));
          else if (k > 1.5) o = mix(mix(a, b, smoothstep(-0.3, 0.3, sin(w * 3.0 + log(r) * 5.0 - t * 2.0))), c, smoothstep(0.75, 0.0, r));
          else if (k > 0.5) o = mix(mix(a, b, smoothstep(-0.1, 0.1, sin(w * 9.0 + t * 0.8))), c, smoothstep(1.3, 0.0, r));
          gl_FragColor = vec4(o, 1.0);
        }` });
    const sky = new T.Mesh(new T.PlaneGeometry(2, 2), o.sky); sky.frustumCulled = false; sky.renderOrder = -9; S.add(sky);
    o.floor = new T.ShaderMaterial({ uniforms: { k: num(), x: num(), size: num(), a: raw(), b: raw(), c: raw() },
      vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 p; uniform float k, x, size; uniform vec3 a, b, c;
        void main() {
          vec2 q = (p.xz + vec2(x, 0.0)) / size, w = fwidth(q) + 0.001; float m = 0.0;
          if (k < 1.5) { vec2 i = 2.0 * (abs(fract((q - 0.5 * w) * 0.5) - 0.5) - abs(fract((q + 0.5 * w) * 0.5) - 0.5)) / w; m = 0.5 - 0.5 * i.x * i.y; }
          else if (k < 2.5) { float f = fract(q.x), n = floor(q.x); m = 0.45 * fract(sin(n * 91.7) * 43.7) + 0.55 * (1.0 - smoothstep(0.0, 0.06 + w.x, min(f, 1.0 - f))); }
          gl_FragColor = vec4(mix(mix(a, b, m), c, smoothstep(2.5, 15.0, length(p.xz * vec2(0.8, 1.0)))), 1.0);
        }` });
    const ground = o.ground = new T.Mesh(new T.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), o.floor); ground.frustumCulled = false; S.add(ground);
  }
  const ink = (c) => { const m = G.toon.cols; return m[c] || (m[c] = new T.Color(c)); };
  function put(kind, x, y, z, a, b, c, color, rx = 0, ry = 0, rz = 0) {
    const o = G.toon, k = o.kinds[kind]; if (k.count >= k.most) return;
    o.m.compose(o.v.set(x, y, z), o.q.setFromEuler(o.e.set(rx, ry, rz)), o.s.set(a, b, c)).premultiply(o.M); k.setMatrixAt(k.count, o.m); k.setColorAt(k.count++, ink(color));
  }
  // Everything draw() puts down is turned, moved and sized as one thing.
  function on(x, y, z, rx, ry, rz, size, draw) {
    const o = G.toon, was = o.M, s = size.length ? size : [size, size, size];
    o.M = new T.Matrix4().compose(o.v.set(x, y, z), o.q.setFromEuler(o.e.set(rx, ry, rz)), o.s.set(s[0], s[1], s[2])).premultiply(was); draw(); o.M = was;
  }
  // The same, but measured from the camera: 1 is the edge of the picture above, 1.5 the edge at the side, and it is far metres away.
  function glued(x, y, far, draw) {
    const o = G.toon, was = o.M, h = far * Math.tan(o.cam.fov * Math.PI / 360); o.M = new T.Matrix4().compose(o.v.set(x * h, y * h, -far), o.q.identity(), o.s.set(h, h, h)).premultiply(o.cam.matrixWorld); draw(); o.M = was;
  }
  // A straight rod from one point to another, and a rubber hose that bends towards b on its way from a to c.
  function rod(a, b, r, color, kind = 'tube') {
    const o = G.toon, k = o.kinds[kind], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5; if (k.count >= k.most) return;
    o.m.compose(o.v.set(a[0] + dx / 2, a[1] + dy / 2, a[2] + dz / 2), o.q.setFromUnitVectors(o.up, o.d.set(dx / l, dy / l, dz / l)), o.s.set(r, l, r)).premultiply(o.M); k.setMatrixAt(k.count, o.m); k.setColorAt(k.count++, ink(color));
  }
  function hose(a, b, c, r, color) {
    let was = a;
    for (let i = 1; i <= 5; i++) { const k = i / 5, j = 1 - k, p = [0, 1, 2].map((n) => j * j * a[n] + 2 * j * k * b[n] + k * k * c[n]); rod(was, p, r, color); put('bead', p[0], p[1], p[2], r, r, r, color); was = p; }
  }
  const camera = (x, y, z, tx, ty, tz, lens = 30, roll = 0) => { const c = G.toon.cam; c.position.set(x, y, z); if (c.fov !== lens) { c.fov = lens; c.updateProjectionMatrix(); } c.lookAt(tx, ty, tz); if (roll) c.rotateZ(roll); c.updateMatrixWorld(); };
  const paint = (u, ...cols) => cols.forEach((c, i) => u['abc'[i]].value.setStyle(c, T.LinearSRGBColorSpace));
  const sky = (k, t, a, b = a, c = b) => { const u = G.toon.sky.uniforms; u.k.value = k; u.t.value = t; paint(u, a, b, c); };
  const ground = (k, a, b, c, size = 1, x = 0) => { const u = G.toon.floor.uniforms; G.toon.ground.visible = k > 0; u.k.value = k; u.size.value = size; u.x.value = x; paint(u, a, b, c); };
  const shade = (x, z, w, d = w) => put('shade', x, 0.012, z, w, 1, d, '#07030f');

  /* Letters made of blocks, from the site's own pixel font. */
  const glyphs = {};
  function glyph(ch) {
    if (glyphs[ch]) return glyphs[ch];
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), out = []; c.width = c.height = 64; g.font = font(64); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(ch, 0, 64);
    const d = g.getImageData(0, 0, 64, 64).data; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (d[((y * 8 + 4) * 64 + x * 8 + 4) * 4 + 3] > 120) out.push([x, y]);
    return glyphs[ch] = out;
  }
  const FIRE = ['#fff6b8', '#ffec6e', '#ffdc33', '#ffbd1f', '#ff961f', '#ff6a2b', '#f5413a', '#d92a4a'], ICE = ['#ffffff', '#dcfcff', '#a6f4ff', '#66e4ff', '#38c0ff', '#2f92ff', '#4466ff', '#5b48f0'];
  const CANDY = ['#ffffff', '#ffe0f2', '#ffb0dc', '#ff7fc4', '#ff4fa8', '#f0349a', '#c22aa8', '#8a2ab8'], LIME = ['#fbffd0', '#e8ff8a', '#cdf75a', '#a8e83a', '#7fd12a', '#56b52e', '#2f9440', '#1c7550'];
  // One line, its middle at 0,0. u: how big a block is. each(i): how letter i stands: [x, y, turn, size].
  function letters(text, u, cols, each = () => [0, 0, 0, 1], edge = true) {
    for (let i = 0; i < text.length; i++) {
      const [dx, dy, ry, s] = each(i); if (s < 0.02) continue;
      on((i - (text.length - 1) / 2) * 8 * u + dx, dy, 0, 0, ry, 0, s, () => { for (const [x, y] of glyph(text[i])) { const px = (x - 3) * u, py = (4 - y) * u; put('box', px, py, 0, u, u, u * 2, cols[y]); if (edge) put('box', px, py, -u * 0.8, u * 1.7, u * 1.7, u, '#160a33'); } });
    }
  }
  // The word of the cartoon. It pops up letter by letter from time t = 0 on and then waves. rows: 2 puts a long one on two lines.
  function title(say, t, y = 0.68, cols = FIRE, rows = 1) {
    if (calm()) t = 9; // A still picture always has its word.
    if (t < 0) return;
    const cut = rows > 1 ? say.lastIndexOf(' ') : -1, lines = cut > 0 ? [say.slice(0, cut), say.slice(cut + 1)] : [say], long = Math.max(...lines.map((l) => l.length)), u = Math.min(2.62 / (long * 8), lines.length > 1 ? 0.0365 : 0.054); let n = 0;
    glued(0, y, 3, () => lines.forEach((l, j) => { const from = n; n += l.length; on(0, ((lines.length - 1) / 2 - j) * u * 9.2, 0, 0, 0, 0, 1, () => letters(l, u, cols, (i) => { const k = t - (from + i) * 0.045; return [0, Math.sin(t * 5 - i * 0.7) * u * 0.6, Math.sin(t * 3 - i * 0.5) * 0.3, k < 0 ? 0 : leap(k, 0, 0.26)]; })); }));
  }

  /* The cast. */
  const LIMB = '#241c45', GLOVE = '#ffffff', DARK = '#15101f';
  // A pair of eyes in a head: apart: how far from the middle, r: how big. look: where the pupils are, from -1 to 1. brow: above 0 is angry, below 0 is scared.
  function eyes(y, z, apart, r, look, brow, big = 1) {
    for (const d of [-1, 1]) {
      put('bead', d * apart, y, z, r * big, r * big * 1.12, r * big * 0.8, '#ffffff'); put('bead', d * apart + look[0] * r * 0.42, y + look[1] * r * 0.5, z + r * big * 0.62, r * 0.5, r * 0.56, r * 0.3, DARK); put('bead', d * apart + look[0] * r * 0.42 - r * 0.16, y + look[1] * r * 0.5 + r * 0.2, z + r * big * 0.62 + r * 0.25, r * 0.15, r * 0.15, r * 0.1, '#ffffff');
      if (brow !== null) put('box', d * apart * 1.05, y + r * big * 1.4, z + r * 0.7, r * 1.5, r * 0.32, r * 0.4, DARK, 0, 0, d * brow);
    }
  }
  // look: smile, sad, o (a cry), grin (with teeth), flat. w: half as wide as the mouth.
  function mouth(how, y, z, w) {
    if (how === 'smile') put('arc', 0, y + w * 0.4, z, w, w * 0.8, w, DARK); else if (how === 'sad') put('arc', 0, y - w * 0.4, z, w, w * 0.8, w, DARK, 0, 0, Math.PI);
    else if (how === 'flat') put('box', 0, y, z, w * 2, w * 0.35, w * 0.6, DARK);
    else if (how === 'o') { put('bead', 0, y, z, w * 0.75, w * 1.15, w * 0.5, '#4a0a1c'); put('bead', 0, y - w * 0.55, z + w * 0.16, w * 0.45, w * 0.42, w * 0.4, '#ff6b8a'); }
    else { put('bead', 0, y, z, w * 1.35, w * 0.95, w * 0.5, '#4a0a1c'); put('box', 0, y + w * 0.42, z + w * 0.18, w * 2, w * 0.42, w * 0.65, '#ffffff'); put('bead', 0, y - w * 0.5, z + w * 0.12, w * 0.75, w * 0.4, w * 0.45, '#ff6b8a'); }
  }
  // A pin with a face, arms and legs. It is 1 high without its legs. hands: where they are, from the foot of the body. feet: where they are, from the ground.
  function pal({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, tall = 1, wide = 1, flat = 1, look = [0, 0], big = 1, brow = null, says = 'smile', hands = [[-0.34, 0.2, 0.08], [0.34, 0.2, 0.08]], feet = [[-0.12, 0, 0.04], [0.12, 0, 0.04]], leg = 0.24, skin = '#ffffff', limb = LIMB, shoe = '#e8142c', more = null }) {
    on(x, y, z, rx, ry, rz, s, () => {
      on(0, leg, 0, 0, 0, 0, [wide, tall, wide * flat], () => {
        put('pin', 0, 0, 0, 1, 1, 1, skin); eyes(0.875, 0.145, 0.088, 0.08, look, brow, big); mouth(says, 0.73, 0.168, says === 'o' ? 0.072 : 0.06);
        if (hands) hands.forEach((h, i) => {
          const d = i ? 1 : -1, a = [d * 0.17, 0.46, 0.03]; hose(a, [(a[0] + h[0]) / 2 + d * 0.1, (a[1] + h[1]) / 2 - 0.05, (a[2] + h[2]) / 2], h, 0.027, limb);
          put('bead', h[0], h[1], h[2], 0.072, 0.072, 0.066, GLOVE); put('bead', h[0] - d * 0.05, h[1] + 0.045, h[2] + 0.02, 0.028, 0.045, 0.028, GLOVE, 0, 0, d * 0.5);
        });
        if (more) more();
      });
      if (feet) feet.forEach((f, i) => {
        const d = i ? 1 : -1, a = [d * 0.1 * wide, leg + 0.04, 0]; hose(a, [(a[0] + f[0]) / 2 + d * 0.03, (a[1] + f[1]) / 2, (a[2] + f[2]) / 2 + 0.05], [f[0], f[1] + 0.05, f[2] - 0.02], 0.03, limb);
        put('bead', f[0], f[1] + 0.045, f[2] + 0.035, 0.066, 0.05, 0.115, shoe); put('box', f[0], f[1] + 0.012, f[2] + 0.035, 0.115, 0.024, 0.2, '#ffffff');
      });
    });
  }
  // A bowling ball with a face. roll: how far it has turned (its face turns along only if you say so).
  function orb({ x = 0, y = 0, z = 0, r = 0.6, rx = 0, ry = 0, rz = 0, col = '#5a35e0', look = [0, 0], brow = 0.35, says = 'grin', big = 1, tall = 1, face = true, more = null }) {
    on(x, y, z, rx, ry, rz, [r * (2 - tall), r * tall, r * (2 - tall)], () => {
      put('ball', 0, 0, 0, 1, 1, 1, col); for (const [a, b, c] of [[0, 0.93, 0.36], [-0.17, 0.98, 0.1], [0.17, 0.98, 0.1]]) put('bead', a, b, c, 0.1, 0.05, 0.1, '#120b26', 0.3);
      if (face) { eyes(0.28, 0.82, 0.3, 0.25, look, brow, big); mouth(says, -0.3, 0.9, 0.24); }
      if (more) more();
    });
  }
  // Jurtu, the green face of the site.
  function friend(x, y, z, s, mood = 1, ry = 0, rz = 0) {
    on(x, y, z, 0, ry, rz, s, () => jurtuParts(mood).forEach(([a, b, w, h, c, top], i) => put('box', (a + w / 2 - 6) / 12, (9 - b - h / 2) / 12, i < 4 ? 0 : top ? 0.21 : 0.2, w / 12, h / 12, i < 4 ? 0.4 : 0.05, c)));
  }
  // Things that fly off in all directions from one point. n: how many, kind: which shape.
  function burst(t, n, seed, kind, x, y, z, speed, size, cols, down = 7) {
    if (t < 0 || t > 1.6) return;
    for (let i = 0; i < n; i++) {
      const a = rand(seed + i) * TAU, u = rand(seed + i + 50) * 1.6 - 0.35, v = speed * (0.5 + rand(seed + i + 90) * 0.7), f = Math.sqrt(Math.max(0, 1 - Math.min(1, u * u))), s = size * (0.6 + rand(seed + i + 20) * 0.8) * (1 - ease(t, 0.7, 1.6));
      put(kind, x + Math.cos(a) * f * v * t, y + u * v * t - down * t * t / 2, z + Math.sin(a) * f * v * t, s, s, s, cols[i % cols.length], t * 5 + i, t * 4, i);
    }
  }
  const STARS = ['#ffe14a', '#ffffff', '#ffb52e'], PARTY = ['#ff4fa0', '#3fe0ef', '#ffd56b', '#b8e65c', '#a78bfa'];

  /* ---------- Which cartoons there are ----------
     long: seconds. still: the moment that shows when somebody wants no moving pictures. hear: what sounds when. play(t, say): the picture at time t. */
  const SIX = [[0, 0], [-0.46, -0.66], [0.46, -0.66], [-0.92, -1.32], [0, -1.32], [0.92, -1.32]];
  // A tune: the first note at from, one every step seconds, 0 is a rest. And the same sound again and again.
  const notes = (from, step, list, long, type = 'square', vol = 0.035) => list.flatMap((f, i) => (f ? [[from + i * step, () => sfx.tone(f, long, type, vol)]] : []));
  const when = (from, step, times, play) => Array.from({ length: times }, (_, i) => [from + i * step, () => play(i)]);
  const SHOWS = {
    // The pins see the ball come: the camera is the ball. One of them ends up on the inside of the screen.
    scream: { long: 3.4, still: 2.05, hear: [...when(0.1, 0.12, 9, (i) => noise(140 + i * 22, 0.8, 0.17, 0.08 + i * 0.03, 'lowpass')), [0.5, () => snd.zip(820, 1500, 0.78, 0.05)], [1.3, () => snd.smash()], [1.72, () => snd.splat()], [2.3, () => snd.zip(1500, 620, 0.7, 0.035)], ...notes(1.92, 0.09, [523, 659, 784, 1047], 0.13)], play(t, say) {
      const hit = 1.3, k = clamp((t - 0.1) / (hit - 0.1), 0, 1), z = 9.4 - 6.6 * k * k, wild = t > 0.4 && t < hit ? 1 : 0, shake = wild * 0.05 * k;
      camera(Math.sin(t * 61) * shake, 1.1 + Math.sin(t * 47) * shake, z, 0, 0.86, -0.6, 34); sky(0, t, '#170b45', '#6a1f8f'); ground(2, '#e0964a', '#8f4a1c', '#3a1257', 0.3);
      for (const d of [-1, 1]) { put('box', d * 1.75, 0.03, -4, 0.08, 0.06, 26, d < 0 ? '#3fe0ef' : '#ff4fa0'); put('box', d * 1.95, -0.02, -4, 0.3, 0.05, 26, '#120b2e'); }
      SIX.forEach(([x, pz], i) => {
        const jump = Math.abs(Math.sin(t * 17 + i)) * 0.07 * wild, calm_ = 1 - wild;
        if (t < hit) {
          const fear = ease(t, 0.4 + i * 0.03, 0.6 + i * 0.03); shade(x, pz, 0.75);
          pal({ x: x + Math.sin(t * 45 + i * 2) * 0.02 * wild, y: jump, z: pz, rz: Math.sin(t * 3.2 + i) * 0.05 * calm_, look: fear < 0.5 ? [Math.sin(t * 5 + i * 2), 0] : [-x * 0.4, 0.1], big: 1 + fear * 0.5, brow: fear > 0.5 ? -0.45 : null, says: fear > 0.5 ? 'o' : 'smile', tall: 1 + fear * 0.05, hands: fear > 0.5 ? [[-0.2, 0.68, 0.2], [0.2, 0.68, 0.2]] : [[-0.34, 0.2, 0.08], [0.34, 0.2 + (i === 0 ? 0.5 : 0), 0.08]] });
        } else if (i) { const f = t - hit, d = x ? Math.sign(x) : (i % 2 ? 1 : -1); pal({ x: x + d * (1.5 + rand(i) * 2) * f * 1.5, y: 0.2 + (3.4 + rand(i + 9) * 2.4) * f - 5.2 * f * f, z: pz - (1 + rand(i + 5) * 3) * f, rx: -f * (5 + i), rz: -d * f * 6, says: 'o', big: 1.4, hands: [[-0.42, 0.72, 0.1], [0.42, 0.72, 0.1]], feet: [[-0.3, 0.1, 0.1], [0.3, 0.05, 0.1]] }); }
      });
      burst(t - hit, 26, 3, 'star', 0, 0.8, 0.3, 4.2, 0.13, STARS, 3); if (t < hit + 0.4) burst(t - hit, 22, 40, 'bead', 0, 0.35, -0.3, 3.4, 0.16 * (1 - (t - hit) / 0.4), ['#ffffff', '#e8d9ff'], 0);
      if (t > hit) {
        // The first pin flies at the glass, sticks to it, and slides down.
        const f = ease(t, hit, 1.72), stuck = t > 1.72, slide = ease(t, 2.2, 3.4), sq = stuck ? 1 + 0.2 * Math.exp(-(t - 1.72) * 9) * Math.cos((t - 1.72) * 38) : 1;
        glued(0.03, -0.8 + f * 0.05 - slide * 1.7, 4 - f * 2.6, () => pal({ rz: stuck ? 0.16 - slide * 0.3 : (1 - f) * 7, s: 1.14, wide: 1.12 * sq, tall: 1 / sq, flat: stuck ? 0.45 : 1, look: stuck ? [Math.sin(t * 9) * 0.7, 0.2] : [0, 0], big: 1.45, says: stuck ? 'flat' : 'o', hands: [[-0.46, 0.7, 0.16], [0.46, 0.78, 0.16]], feet: [[-0.34, 0.02, 0.1], [0.32, 0.08, 0.1]] }));
      }
      title(say, t - 1.85, 0.7);
    } },
    // Jurtu comes in his saucer and takes all the pins.
    ufo: { long: 3.6, still: 1.75, hear: [...when(0, 0.34, 7, (i) => snd.zip(i % 2 ? 760 : 520, i % 2 ? 520 : 760, 0.34, 0.045)), [0.8, () => sfx.tone(170, 1.25, 'sawtooth', 0.022, 880)], ...[1.67, 1.72, 1.87, 1.97, 2.09].map((at, i) => [at, () => snd.pop(1 + i * 0.12)]), [2.3, () => snd.zip(400, 2400, 0.4)], [2.75, () => sfx.tone(2350, 0.25, 'sine', 0.035)], ...notes(2.32, 0.09, [440, 554, 659, 880], 0.13)], play(t, say) {
      camera(0, 1.35, 8.1, 0, 1.5, 0, 30); sky(0, t, '#0b0633', '#5a2a9a'); ground(3, '#2f8a4a', '#2f8a4a', '#3a2a86');
      for (let i = 0; i < 46; i++) put('lamp', (rand(i) - 0.5) * 17, 0.6 + rand(i + 60) * 7, -9, 0.025 + rand(i + 30) * 0.03, 0.03, 0.02, i % 5 ? '#ffffff' : '#ffe9a0');
      put('disc', -4.4, 4.3, -8.6, 0.75, 0.75, 1, '#fff3c4'); put('disc', -4.1, 4.5, -8.4, 0.66, 0.66, 1, '#1c0e55');
      for (const [x, s] of [[-5.5, 2.4], [0.5, 3.4], [6, 2.7]]) put('disc', x, -1.2, -6.5, s * 1.5, s * 0.72, 1, '#1f6a4a');
      const come = leap(t, 0, 0.75), go_ = ease(t, 2.3, 2.75), x = -5.5 * (1 - come) + go_ * 5.2, y = 2.75 + (1 - come) * 2 + go_ * 2.6 + Math.sin(t * 4.5) * 0.06, z = -go_ * 16, on_ = clamp((t - 0.78) / 0.15, 0, 1) * (1 - clamp((t - 2.1) / 0.14, 0, 1)); let gulp = 0;
      [[-1.3, 0], [-0.62, -0.35], [0, 0.15], [0.62, -0.35], [1.3, 0]].forEach(([px, pz], i) => {
        const from = 0.95 + [0.2, 0.05, 0, 0.3, 0.42][i], k = clamp((t - from) / 0.72, 0, 1), up = k * k, on_ground = t < from;
        if (k >= 1) { gulp += Math.exp(-(t - from - 0.72) * 9); return; }
        const s = 1.02 * (1 - 0.72 * ease(up, 0.45, 1)); shade(px, pz, 0.7 * (1 - up));
        pal({ x: px * (1 - up), y: up * 2.75, z: pz * (1 - up), ry: up * 9, rz: Math.sin(t * 9 + i) * (on_ground ? 0.03 : 0.25), s, look: [clamp(x - px, -1, 1), 0.9], big: t > 0.45 ? 1.35 : 1, brow: t > 0.45 ? -0.35 : null, says: t > 0.45 ? 'o' : 'smile', hands: t > 0.7 ? [[-0.36, 0.86 + Math.sin(t * 18 + i) * 0.07, 0.08], [0.36, 0.86 - Math.sin(t * 18 + i) * 0.07, 0.08]] : undefined, feet: on_ground ? undefined : [[-0.13, Math.sin(t * 20) * 0.08, Math.cos(t * 20) * 0.14], [0.13, -Math.sin(t * 20) * 0.08, -Math.cos(t * 20) * 0.14]] });
      });
      if (on_) { put('beam', x, 0, z, 1.95, y - 0.1, 1.95, '#a8ff6a'); put('glow', 0, 0.02, 0, 5.2 * on_, 5.2 * on_, 1, '#4fae3a', -Math.PI / 2); }
      const fat = 1 + Math.min(0.3, gulp * 0.22);
      const small = 1 - ease(t, 2.55, 2.75); if (small > 0) on(x, y, z, 0, 0, -0.25 * (1 - come) - go_ * 0.35 + Math.sin(t * 3.4) * 0.05, [fat * small, (2 - fat) * small, fat * small], () => {
        put('ball', 0, 0, 0, 1.25, 0.27, 1.25, '#c9cfe6'); put('ball', 0, -0.1, 0, 0.72, 0.24, 0.72, '#7d86ad'); put('hoop', 0, 0, 0, 1.2, 1.2, 1, '#ff4fa0', Math.PI / 2);
        for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + t * 1.5; put('lamp', Math.cos(a) * 1.02, -0.1, Math.sin(a) * 1.02, 0.075, 0.075, 0.075, (i + Math.floor(t * 3)) % 3 ? '#ffe14a' : '#ff4fa0'); }
        friend(0, 0.13, 0.1, 0.78, 1, Math.sin(t * 3) * 0.3); put('glass', 0, 0.2, 0, 0.7, 0.72, 0.7, '#a8f4ff');
      });
      if (t > 2.72) { const k = Math.sin(clamp((t - 2.72) / 0.5, 0, 1) * Math.PI); put('lamp', 4.75, 4.6, -8.8, 0.62 * k, 0.05 * k, 0.02, '#ffffff'); put('lamp', 4.75, 4.6, -8.8, 0.05 * k, 0.62 * k, 0.02, '#ffffff'); }
      title(say, t - 2.2, calm() ? -0.74 : 0.02, LIME);
    } },
    // The pins dance, until the ball under the ceiling comes down.
    disco: { long: 3.5, still: 2.5, hear: [...notes(0, 0.119, [110, 0, 220, 110, 0, 110, 220, 0, 131, 0, 262, 131, 98], 0.1, 'sawtooth', 0.04), ...when(0, 0.476, 4, () => snd.kick()), ...when(0.238, 0.476, 3, () => snd.hat()), ...when(0.476, 0.952, 2, () => snd.clap()), [1.62, () => sfx.tone(1900, 0.06, 'square', 0.05)], [1.66, () => snd.zip(1300, 200, 0.28)], [1.95, () => snd.smash()], [2.32, () => snd.pop(0.7)], ...notes(2.2, 0.09, [587, 740, 880, 1175], 0.13)], play(t, say) {
      const beat = t * 2.1, fall = 1.95, k = clamp((t - 1.62) / (fall - 1.62), 0, 1), flip = Math.floor(t * 2.1) % 2, jolt = t > fall ? Math.exp(-(t - fall) * 7) * 0.12 : 0;
      camera(0, 1.7 + Math.sin(t * 70) * jolt, 7.7, 0, 1.28, 0, 30); sky(3, t, '#2a0b66', '#6a1590', '#a02a8a'); ground(1, flip ? '#ff5fb0' : '#5a4ae0', flip ? '#4a3ad0' : '#ff8a4a', '#2a0b56', 0.85);
      for (let i = 0; i < 22; i++) { const a = rand(i) * TAU + t * 0.9, r = 1.2 + rand(i + 9) * 4.2; put('glow', Math.cos(a) * r, 0.03, Math.sin(a) * r * 0.8, 0.5, 0.5, 1, PARTY[i % 5], -Math.PI / 2); put('glow', Math.cos(a * 0.7 + i) * 5.6, 0.5 + rand(i + 3) * 3.6, -4.5, 0.6, 0.6, 1, PARTY[i % 5]); }
      [[-1.75, 0.1], [-0.9, -0.5], [0, 0.25], [0.9, -0.5], [1.75, 0.1]].forEach(([x, z], i) => {
        const up = (Math.floor(beat + i * 0.5) % 2) === 0, hop = Math.abs(Math.sin(beat * Math.PI + i)) * 0.12, d = x ? Math.sign(x) : 1, f = t - fall;
        if (f < 0) { shade(x, z, 0.75); pal({ x: x + Math.sin(beat * Math.PI) * 0.07, y: hop, z, ry: Math.sin(beat * Math.PI / 2 + i) * 0.45, rz: Math.sin(beat * Math.PI) * 0.1, says: t > 1.7 ? 'o' : 'grin', look: t > 1.66 ? [-x * 0.4, 1] : [0, 0.2], big: t > 1.7 ? 1.45 : 1, hands: up ? [[-0.42, 0.95, 0.12], [0.36, 0.18, 0.14]] : [[-0.36, 0.18, 0.14], [0.42, 0.95, 0.12]], feet: [[-0.15, up ? 0.07 : 0, 0.05], [0.15, up ? 0 : 0.07, 0.05]], shoe: PARTY[i] }); }
        else pal({ x: x + d * (2 + i % 2) * f * 1.4, y: 0.1 + (3.8 + rand(i) * 2) * f - 5 * f * f, z: z + (i === 2 ? 1.6 : -1.5) * f, rx: f * 6, rz: -d * f * 7, says: 'o', big: 1.4, hands: [[-0.42, 0.8, 0.1], [0.42, 0.8, 0.1]], feet: [[-0.28, 0.1, 0.1], [0.28, 0, 0.1]], shoe: PARTY[i] });
      });
      const y = t < fall ? 3.05 - 2.25 * k * k : 0.8 + Math.abs(Math.sin((t - fall) * 7)) * 0.5 * Math.exp(-(t - fall) * 3), awake = t > fall + 0.35;
      if (t < 1.62) rod([0, 3.6, 0.2], [0, 6, 0.2], 0.02, '#d8d8ee'); else rod([Math.sin(t * 12) * 0.1, 4 - ease(t, 1.62, 1.9) * 0.3, 0.2], [0, 6, 0.2], 0.02, '#d8d8ee');
      on(0, y, 0.2, 0, awake ? 0 : t * 1.7, 0, 0.78, () => { put('gem', 0, 0, 0, 1, 1, 1, '#d6d3f2'); if (!awake) put('tube', 0, 1, 0, 0.12, 0.16, 0.12, '#8a86a8'); else { eyes(0.2, 0.86, 0.32, 0.27, [0, 0], 0.4, leap(t, fall + 0.35, fall + 0.6)); mouth('grin', -0.34, 0.92, 0.26); } });
      if (t > fall) shade(0, 0.2, 1.5); burst(t - fall, 26, 7, 'star', 0, 0.7, 0.4, 4.4, 0.13, STARS, 3); burst(t - fall, 40, 90, 'box', 0, 0.9, 0.2, 4.6, 0.09, ['#ffffff', '#d6d3f2', ...PARTY], 6);
      title(say, t - 2.15, 0.7, CANDY);
    } },
    // Something round is hunting the pins on their raft.
    shark: { long: 3.6, still: 2.1, hear: [...[0.1, 0.34, 0.7, 0.92, 1.18, 1.32, 1.44, 1.54].map((at, i) => [at, () => sfx.tone(i % 2 ? 87 : 82, 0.16, 'sawtooth', 0.075)]), [1.66, () => snd.zip(620, 420, 0.24, 0.04)], [1.95, () => { snd.splash(); snd.smash(); }], [3, () => snd.splash()], ...notes(2.38, 0.09, [523, 622, 784, 1047], 0.13)], play(t, say) {
      const out = 1.95, f = t - out, bob = Math.sin(t * 3) * 0.05;
      camera(0, 1.9, 8.2, 0, 1.05, 0, 30); sky(0, t, '#2a7fe0', '#ffd9a0'); ground(0, '#000', '#000', '#000'); put('disc', 3.4, 2.6, -9, 0.8, 0.8, 1, '#fff2b0');
      const wave = (z, y, c, d) => put('wave', Math.sin(t * 1.3 + d) * 0.5 + d, y + Math.sin(t * 2.2 + d) * 0.05, z, 1.3, 1, 1, c);
      wave(-4, 0.75, '#5ab4ea', 1); wave(-2, 0.42, '#3a98dc', 2.2); wave(-0.75, 0.16, '#2a82cc', 0.4); wave(0.62, -0.12, '#1f6db8', 3); wave(1.7, -0.5, '#165aa2', 1.7);
      if (t < out) {
        on(0, 0.12 + bob, 0, 0, 0, Math.sin(t * 2.4) * 0.05, 1, () => {
          for (let i = 0; i < 5; i++) put('tube', 0, 0, (i - 2) * 0.24, 0.13, 3, 0.13, i % 2 ? '#a86a34' : '#c07f42', 0, 0, Math.PI / 2); put('box', -0.9, 0.12, 0, 0.12, 0.07, 1.1, '#7d4a22'); put('box', 0.9, 0.12, 0, 0.12, 0.07, 1.1, '#7d4a22');
          const a = t * 5 + 2.4, calm_ = t > 1.62; [-0.95, -0.32, 0.32, 0.95].forEach((x, i) => pal({ x: x + (calm_ ? 0 : Math.sin(t * 40 + i) * 0.012), y: 0.12, z: i % 2 ? -0.18 : 0.12, s: 0.98, look: calm_ ? [0, 0] : [clamp(Math.cos(a) * 1.6 - x, -1, 1), -0.5], big: calm_ ? 1 : 1.3, brow: calm_ ? null : -0.4, says: calm_ ? 'smile' : i % 2 ? 'o' : 'sad', hands: calm_ ? [[-0.16, 0.95, 0.26], [0.34, 0.2, 0.1]] : [[-0.13, 0.62, 0.24], [0.13, 0.62, 0.24]] }));
        });
        // The fin goes round and round them, and then under water.
        const a = t * 5 + 2.4, sink = ease(t, 1.45, 1.65); on(Math.cos(a) * 2.35, 0.1 - sink * 0.9, Math.sin(a) * 1.15, 0, -a - Math.PI / 2, 0, 1, () => { put('cone', 0, 0.2, 0, 0.4, 0.85, 0.07, '#4c5f86', 0, 0, -0.25); });
      } else {
        const y = 2.05 * Math.sin(clamp(f / 1.15, 0, 1) * Math.PI) - 0.55;
        [-0.95, -0.32, 0.32, 0.95].forEach((x, i) => pal({ x: x + (x * 2.6) * f, y: 0.5 + (4.2 + (i % 2) * 1.1) * f - 4.6 * f * f, z: 0.2 + (i % 2 ? -1 : 0.7) * f, rz: -Math.sign(x) * f * 6, rx: f * 3, says: 'o', big: 1.5, hands: [[-0.44, 0.8, 0.1], [0.44, 0.8, 0.1]], feet: [[-0.28, 0.1, 0.1], [0.28, 0, 0.1]] }));
        for (let i = 0; i < 6; i++) { const d = i - 2.5; put('tube', d * (0.5 + 1.5 * f), 0.3 + (2.6 + rand(i) * 2) * f - 5 * f * f, 0.3, 0.12, 0.9, 0.12, '#b0743a', f * 5, 0, f * (4 + i) * (i % 2 ? 1 : -1)); }
        if (f < 1.2) orb({ x: 0, y, z: 0.1, r: 0.98, rx: -0.28 + f * 0.35, col: '#4f6fa8', face: false, more() {
          eyes(0.42, 0.78, 0.34, 0.22, [0, -0.2], 0.55); put('bead', 0, -0.24, 0.66, 0.66, 0.42, 0.42, '#5a0a20'); put('bead', 0, -0.45, 0.86, 0.34, 0.16, 0.2, '#ff6b8a');
          for (let i = 0; i < 7; i++) { const a = (i - 3) / 3.4; put('cone', a * 0.58, 0.02 - a * a * 0.12, 1.02 - a * a * 0.3, 0.08, 0.2, 0.07, '#ffffff', Math.PI); put('cone', a * 0.5, -0.56 + a * a * 0.15, 0.94 - a * a * 0.27, 0.075, 0.17, 0.07, '#ffffff'); }
          put('cone', 0, 1.15, -0.2, 0.42, 0.8, 0.1, '#3f5a8c', -0.4, Math.PI / 2, 0);
        } });
        burst(f, 60, 11, 'bead', 0, 0.2, 0.4, 5, 0.12, ['#e8fbff', '#9fe0ff', '#ffffff'], 9); burst(f - 0.95, 40, 71, 'bead', 0, 0, 0.6, 3.6, 0.1, ['#e8fbff', '#9fe0ff', '#ffffff'], 9);
      }
      title(say, t - 2.3, -0.7);
    } },
    // Two strikes: two balls, and a pin in the middle.
    squash: { long: 3.4, still: 1.72, hear: [[0.15, () => snd.zip(200, 420, 0.3)], [0.65, () => snd.zip(260, 560, 0.3)], [1.12, () => snd.pop()], [1.45, () => snd.smash()], [1.6, () => snd.boing()], ...notes(1.78, 0.09, [659, 0, 784, 988, 1319], 0.13), ...notes(2.3, 0.12, [740, 659, 587, 523, 440], 0.1, 'triangle', 0.05), [2.92, () => snd.pop(0.6)]], play(t, say) {
      camera(0, 1.55, 7.6, 0, 1.3, 0, 30); sky(1, t, '#ffb52e', '#ff8a2a', '#ffe98a'); ground(3, '#8a3ad0', '#8a3ad0', '#ff8a2a');
      const hit = 1.45, f = t - hit, side = (d, from) => { const come = leap(t, from, from + 0.4), wait = 2.35 - 0.15 * ease(t, 1.05, 1.25), slam = clamp((t - 1.27) / (hit - 1.27), 0, 1), away = f > 0 ? 1.1 * (1 - Math.exp(-f * 5)) : 0; return d * (5 - (5 - wait) * come - (wait - 0.62) * slam * slam + away); };
      for (const [d, from, c] of [[-1, 0.15, '#2f6bff'], [1, 0.65, '#ff3f8f']]) { const x = side(d, from); shade(x, 0, 1.6); orb({ x, y: 0.72 + (f > 0 ? Math.abs(Math.sin(f * 9)) * 0.3 * Math.exp(-f * 3) : 0), r: 0.72, col: c, ry: -d * (f > 0.5 ? 0.35 : 0.85), look: [-d * 0.5, 0], brow: f > 0 ? null : 0.45, rz: -d * (t < hit ? ease(t, 1.05, 1.25) * 0.35 : 0) }); }
      if (f < 0) {
        const l = t < 0.45 ? 0 : t < 0.95 ? -1 : t < 1.12 ? 1 : 0; shade(0, 0, 0.9);
        pal({ s: 1.35, look: [l, l ? 0 : t > 1 ? 0.1 : 0.8], ry: l * 0.35, big: t < 0.45 ? 1 : 1.45, brow: t < 0.45 ? null : -0.4, says: t < 0.45 ? 'smile' : t < 1.12 ? 'o' : 'flat', hands: t > 1.12 ? [[-0.24, 1.32, 0.12], [0.24, 1.32, 0.12]] : undefined, more: t > 1.12 ? () => { put('box', 0, 1.42, 0.14, 0.74, 0.34, 0.04, '#ffffff'); on(0, 1.42, 0.17, 0, 0, 0, 1, () => letters('UH OH', 0.0165, Array(8).fill('#e8142c'), undefined, false)); } : null });
      } else {
        // Flat as paper, it sways down to the floor.
        const wob = Math.sin(f * 11) * Math.exp(-f * 1.6), down = ease(f, 0.95, 1.5), y = 0.1 + 0.3 * Math.sin(clamp(f / 1.1, 0, 1) * Math.PI), spin = f < 0.18 ? Math.PI / 2 : Math.PI / 2 * (1 - ease(f, 0.18, 0.45));
        shade(0, 0.2, 1.1); pal({ x: Math.sin(f * 4.4) * 0.3 * (1 - down), y: y * (1 - down) + 0.05, z: 0.1 - down * 0.6, rx: -down * Math.PI / 2 * 0.97, ry: spin + wob * 0.5, rz: wob * 0.4, s: 1.3, tall: 1.15, wide: 1.35, flat: 0.12, look: [Math.sin(f * 9), Math.cos(f * 9)], big: 1.3, says: 'flat', hands: [[-0.42, 0.75 + wob * 0.1, 0], [0.42, 0.75 - wob * 0.1, 0]], feet: [[-0.26, 0, 0], [0.26, 0, 0]] });
        burst(f, 26, 21, 'star', 0, 1.1, 0.4, 3.8, 0.13, ['#ffffff', '#3fe0ef', '#ff4fa0'], 2);
      }
      title(say, t - 1.7, 0.7, ICE);
    } },
    // Three strikes are called a turkey, so here it is.
    turkey: { long: 4.4, still: 1.9, hear: [[0, () => snd.gobble()], ...when(0.5, 0.4167, 9, () => snd.kick()), ...when(0.708, 0.4167, 9, () => snd.hat()), ...when(0.917, 0.8333, 4, () => snd.clap()), ...notes(0.5, 0.1042, [98, 0, 98, 0, 0, 117, 131, 0, 98, 0, 98, 0, 147, 0, 131, 117, 98, 0, 98, 0, 0, 117, 131, 0, 175, 0, 147, 0, 131, 0, 117, 0, 98], 0.1, 'sawtooth', 0.045), ...notes(1.333, 0.1042, [392, 0, 466, 523, 0, 466, 392, 0, 0, 0, 0, 0, 587, 0, 523, 466, 0, 523, 392], 0.09), [2.55, () => snd.gobble()]], play(t, say) {
      const b = Math.max(0, t - 0.5) * 2.4, on_ = Math.sin(b * Math.PI), step_ = Math.sin(b * Math.PI / 2), fan = leap(t, 0.35, 0.8), hop = Math.abs(on_) * 0.14;
      camera(Math.sin(t * 0.8) * 0.5, 1.5, 7.4, 0, 1.36, 0, 30); sky(1, t, '#e0287a', '#a51a86', '#ffb35c'); ground(1, '#ffd24a', '#ff8a2a', '#a51a86', 0.9);
      for (const d of [-1, 1]) { const up = d * on_ > 0; shade(d * 2.05, -0.5, 0.9); pal({ x: d * 2.05 + step_ * 0.16, y: hop, z: -0.5, s: 1.02, ry: -d * 0.25 + step_ * 0.3, rz: step_ * 0.12, says: 'grin', look: [-d * 0.6, 0], hands: up ? [[-0.42, 0.98, 0.1], [0.2, 0.3, 0.24]] : [[-0.2, 0.3, 0.24], [0.42, 0.98, 0.1]], feet: [[-0.15, up ? 0.08 : 0, 0.05], [0.15, up ? 0 : 0.08, 0.05]], shoe: d < 0 ? '#3fe0ef' : '#ff4fa0' }); }
      shade(step_ * 0.3, 0, 1.9); turkey({ x: step_ * 0.3, y: hop, z: 0, ry: step_ * 0.35, rz: step_ * 0.1, fan, on: b, cool: t > 0.95 });
      for (let i = 0; i < 26; i++) { const y = mod(rand(i) * 5 - t * (0.9 + rand(i + 7) * 0.6), 5); if (t > 0.6) put('box', (rand(i + 40) - 0.5) * 8, y, -2 + rand(i + 80) * 3, 0.08, 0.13, 0.02, PARTY[i % 5], t * 3 + i, t * 2 + i, i); }
      title(say, t - 0.75, 0.7);
    } },
    // Four strikes and more: the pins have had enough.
    chase: { long: 3.6, still: 1.2, hear: [...notes(0, 0.1, [196, 0, 196, 196, 220, 0, 220, 220, 247, 0, 247, 247, 262, 0, 294, 262, 247, 0, 247, 247, 262, 0, 262, 262, 294, 0, 294, 294, 330, 0, 392, 330, 392], 0.08, 'square', 0.03), ...when(0, 0.185, 18, () => noise(500, 1, 0.05, 0.14)), [0.3, () => snd.zip(700, 1250, 0.6, 0.035)], [1.75, () => snd.splat()], [2.4, () => snd.zip(800, 1350, 0.6, 0.03)]], play(t, say) {
      const way = t * 6.4, shake = 0.035; camera(Math.sin(t * 41) * shake, 1.75 + Math.sin(t * 53) * shake, 8.6, 0.1, 1.42, 0, 31); sky(0, t, '#3a6be0', '#ffcf8a'); ground(2, '#e8a860', '#d98f48', '#f0b878', 1.7, way);
      put('disc', 4.4, 3.5, -12, 0.95, 0.95, 1, '#fff2b0'); for (let i = 0; i < 5; i++) { const x = mod(i * 6.4 - way * 0.16, 32) - 16; put('box', x, 0.9, -11, 2.6 + rand(i) * 2, 2.2 + rand(i + 4) * 2.4, 1, '#c8683a'); put('box', x + 1.7, 0.3, -10.5, 2.2, 1.6 + rand(i + 9), 1, '#b05a34'); }
      for (let i = 0; i < 5; i++) { const x = mod(i * 4.1 - way, 20.5) - 10.2, z = i % 2 ? -2.4 : -3.4; put('tube', x, 0.75, z, 0.17, 1.5, 0.17, '#3f9a4a'); hose([x, 0.6, z], [x + 0.5, 0.6, z], [x + 0.46, 1.1, z], 0.11, '#3f9a4a'); hose([x, 0.85, z], [x - 0.5, 0.85, z], [x - 0.46, 1.35, z], 0.11, '#3f9a4a'); }
      const trip = 1.75; [[0.05, 0.35], [0.95, -0.45], [1.75, 0.3], [2.6, -0.35]].forEach(([x0, z], i) => {
        const p = t * 17 + i * 1.7, slow = i ? 0 : ease(t, 1.3, trip) * 1.0, x = x0 - slow + Math.sin(t * 3 + i) * 0.1;
        if (!i && t > trip) { const gone = (t - trip) * 6.4; if (x - gone > -7) on(x - gone - 0.4, 0.03, z + 0.6, -Math.PI / 2, 0, 0.5, 1, () => pal({ tall: 1.1, wide: 1.6, flat: 0.06, says: 'flat', big: 1.2, hands: [[-0.5, 0.7, 0], [0.5, 0.7, 0]], feet: [[-0.3, 0, 0], [0.3, 0, 0]] })); return; }
        shade(x, z, 0.8); pal({ x, y: Math.abs(Math.sin(p)) * 0.13, z, ry: 0.85, rz: -0.16, look: [-0.9, 0.1], big: 1.35, brow: -0.45, says: 'o', hands: [[-0.36, 0.86 + Math.sin(p) * 0.12, 0.1], [0.36, 0.86 - Math.sin(p) * 0.12, 0.1]], feet: [[-0.12, Math.max(0, Math.sin(p)) * 0.2, Math.cos(p) * 0.27], [0.12, Math.max(0, -Math.sin(p)) * 0.2, -Math.cos(p) * 0.27]] });
      });
      const bx = -1.95 + ease(t, 1.45, trip) * 0.45 - ease(t, trip, 2.2) * 0.4, by = 1.3 + Math.abs(Math.sin(t * 9)) * 0.08; shade(bx, 0, 2.9);
      for (let i = 0; i < 16; i++) { const a = mod(rand(i) + t * (1.5 + rand(i + 3)), 1), c = ['#ffe14a', '#ff9a2a', '#ff5a2a'][i % 3]; put('cone', bx - 0.7 - a * 2.1, by + (rand(i + 20) - 0.5) * 2 * (1 - a * 0.5), (rand(i + 60) - 0.5) * 1.3, 0.34 * (1 - a), 0.95 * (1 - a * 0.4), 0.34 * (1 - a), c, 0, 0, Math.PI / 2); }
      orb({ x: bx, y: by, r: 1.28, col: '#e0301f', ry: 0.72, look: [0.5, -0.1], brow: 0.5, rz: -0.12 + Math.sin(t * 18) * 0.03, more() { put('tube', 0, 1.08, -0.05, 0.5, 0.2, 0.5, '#ffcf2e'); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; put('cone', Math.cos(a) * 0.44, 1.32, Math.sin(a) * 0.44 - 0.05, 0.13, 0.32, 0.13, '#ffcf2e'); put('lamp', Math.cos(a) * 0.44, 1.5, Math.sin(a) * 0.44 - 0.05, 0.06, 0.06, 0.06, '#ff4fa0'); } } });
      title(say, t - 0.35, 0.7);
    } },
    // A spare: a spare tyre.
    tyre: { long: 3.4, still: 2.3, hear: [[0.3, () => snd.thud()], [0.72, () => snd.thud()], [0.74, () => snd.zip(300, 900, 0.36)], [1.14, () => snd.boing()], ...notes(1.5, 0.2, [392, 494, 587, 494, 440, 523, 659, 523, 587, 784], 0.17, 'triangle', 0.07), ...when(1.5, 0.4, 5, () => snd.hat())], play(t, say) {
      const on_ = 1.12, f = t - on_, w = Math.max(0, f - 0.15) * 7.5, dance = ease(f, 0.1, 0.4);
      camera(0, 1.5, 7.2, 0, 1.32, 0, 30); sky(1, t, '#22b8c8', '#1a9ab8', '#c8fff0'); ground(3, '#ffc94a', '#ffc94a', '#1a9ab8');
      for (const [x, h] of [[-3.2, 0.9], [3.3, 0.75]]) { put('cone', x, h / 2, -1.6, 0.34, h, 0.34, '#ff7a2a'); put('tube', x, h * 0.42, -1.6, 0.215, h * 0.16, 0.215, '#ffffff'); put('box', x, 0.03, -1.6, 0.8, 0.06, 0.8, '#ff7a2a'); }
      const x = f < 0 ? 0 : Math.cos(w) * 0.16 * dance, z = f < 0 ? 0 : Math.sin(w) * 0.16 * dance; shade(0, 0, 1);
      pal({ x: -x, z: -z, s: 1.5, rz: Math.cos(w) * 0.09 * dance, rx: -Math.sin(w) * 0.07 * dance, look: f < 0 ? [t > 0.35 ? -0.8 : Math.sin(t * 9), t > 0.6 ? 0.9 : 0.6] : [0, 0.2], big: f < 0 && t > 0.4 ? 1.4 : 1, says: f < 0 ? (t > 0.4 ? 'o' : 'smile') : 'grin', brow: f < 0 && t > 0.4 ? -0.35 : null, hands: f < 0 ? (t > 0.5 ? [[-0.3, 0.85, 0.2], [0.3, 0.85, 0.2]] : undefined) : [[-0.46, 0.86 + Math.sin(w) * 0.05, 0.08], [0.46, 0.86 - Math.sin(w) * 0.05, 0.08]], feet: [[-0.17, 0, 0.04], [0.17, 0, 0.04]] });
      // It bounces in from the side, drops over the pin's head, and round and round it goes.
      const wheel = (r = 0.66) => { put('ring', 0, 0, 0, r, r, r * 0.95, '#2a2833'); put('hoop', 0, 0, 0.12, r * 0.78, r * 0.78, r * 0.6, '#ffffff'); for (let i = 0; i < 22; i++) { const a = i / 22 * TAU; put('box', Math.cos(a) * r * 1.35, Math.sin(a) * r * 1.35, 0, 0.09, 0.05, 0.3, '#17151f', 0, 0, a); } };
      if (f < 0) { const a = clamp(t / 0.72, 0, 1), b = clamp((t - 0.72) / (on_ - 0.72), 0, 1), px = t < 0.72 ? -5 + 3.6 * a : -1.4 + 1.4 * b, py = t < 0.3 ? 0.9 + Math.sin(t / 0.3 * Math.PI) * 0.6 : t < 0.72 ? 0.9 + Math.sin((t - 0.3) / 0.42 * Math.PI) * 1.1 : 0.9 + Math.sin(b * Math.PI * 0.66) * 1.95; shade(px, 0, 1); on(px, py, 0, b * Math.PI / 2, 0, -t * 7 * (1 - b), 1, wheel); }
      else { const y = 0.86 + 1.12 * Math.exp(-f * 11) + Math.sin(w * 0.5) * 0.06 * dance; on(x, y, z, Math.PI / 2 + Math.sin(w) * 0.2 * dance, Math.cos(w) * 0.2 * dance, w * 0.7, 1, () => wheel(0.6)); }
      title(say, t - 1.45, 0.7, CANDY);
    } },
    // Another spare: the last pin thinks it is alone.
    boo: { long: 3.6, still: 1.95, hear: [...notes(0.15, 0.36, [262, 277, 294, 311], 0.09, 'triangle', 0.1), [1.5, () => snd.pop(0.8)], [1.61, () => snd.pop(0.8)], [1.78, () => sfx.tone(200, 0.4, 'sawtooth', 0.07, 105)], [1.82, () => snd.zip(700, 1700, 0.45, 0.06)], [2.72, () => snd.thud()], ...notes(2.52, 0.09, [523, 659, 784, 1047], 0.13), ...notes(2.95, 0.1, [1568, 1760, 1568, 1760, 1568, 1760], 0.07, 'sine', 0.03)], play(t, say) {
      const sees = 1.78, f = t - sees, w = clamp(t / 1.5, 0, 1); camera(0, 1.45, 7.2, 0, 1.24, 0, 30); sky(0, t, '#2a1466', '#c2408a'); ground(2, '#d98f48', '#8f4a1c', '#8a2a7a', 0.42);
      put('disc', -3.9, 2.6, -9, 0.95, 0.95, 1, '#ffe9b0');
      const bx = 3.6 - 2.45 * w, up = Math.abs(Math.sin(w * Math.PI * 4)), laugh = f > 1.05 ? Math.abs(Math.sin(t * 13)) * 0.06 : 0; shade(bx, -0.45, 1.5);
      orb({ x: bx, y: 1.05 + up * 0.12 + laugh, z: -0.45, r: 0.78, col: '#6a3af0', ry: f < 0 ? -0.75 : -0.35, rz: Math.sin(w * Math.PI * 4) * 0.1, look: [-0.7, 0], says: f < 0 ? 'smile' : 'grin', brow: 0.3, big: f > 0 && f < 0.6 ? 1.3 : 1, more() {
        for (const d of [-1, 1]) { const st = w < 1 ? Math.max(0, Math.sin(w * Math.PI * 4) * d) : 0; hose([d * 0.3, -0.9, 0], [d * 0.36, -1.1, 0.1], [d * 0.34, -1.24 + st * 0.3, 0.05], 0.06, LIMB); put('bead', d * 0.34, -1.24 + st * 0.3, 0.14, 0.15, 0.1, 0.26, '#ffe14a'); }
        const tap = f < 0 && t > 1.45 ? Math.abs(Math.sin((t - 1.45) * 14)) * 0.12 : 0, h = f < 0 ? (t > 1.4 ? [-1.32, 0.05 + tap, 0.5] : [-1.1, 0.35, 0.5]) : f < 0.9 ? [-1.1, 0.75, 0.5] : [-0.6, -0.3, 0.95];
        hose([-0.85, -0.05, 0.35], [-1.1, -0.1, 0.5], h, 0.055, LIMB); put('bead', h[0], h[1], h[2], 0.15, 0.15, 0.14, GLOVE); hose([0.85, -0.05, 0.35], [1.2, 0.1, 0.4], f < 0 ? [1.05, 0.4, 0.45] : f < 0.9 ? [1.1, 0.75, 0.5] : [0.6, -0.3, 0.95], 0.055, LIMB); put('bead', ...(f < 0 ? [1.05, 0.4, 0.45] : f < 0.9 ? [1.1, 0.75, 0.5] : [0.6, -0.3, 0.95]), 0.15, 0.15, 0.14, GLOVE);
      } });
      if (f < 0) { shade(-0.55, 0, 0.9); const turn_ = ease(t, 1.62, sees); pal({ x: -0.55 + (t < 1.4 ? Math.sin(t * 34) * 0.008 : 0), s: 1.3, ry: turn_ * 0.8, look: t < 0.5 ? [-1, 0.1] : t < 1 ? [0.2, 0.3] : t < 1.55 ? [-0.8, 0] : [1, 0.2], brow: -0.35, big: 1.15 + turn_ * 0.35, says: t > 1.6 ? 'flat' : 'sad', hands: [[-0.12, 0.58, 0.24], [0.12, 0.58, 0.24]] }); }
      else {
        // Out of its skin, and then stiff as a board to the floor.
        const air = Math.sin(clamp(f / 0.5, 0, 1) * Math.PI) * 0.75, fall = clamp((f - 0.55) / 0.4, 0, 1), down = fall * fall; shade(-0.55 - down * 0.7, 0, 0.9 + down * 0.6);
        pal({ x: -0.55 + (f < 0.5 ? Math.sin(t * 60) * 0.025 : 0), y: air + down * 0.22 + (f > 0.95 ? Math.abs(Math.sin((f - 0.95) * 14)) * 0.09 * Math.exp(-(f - 0.95) * 5) : 0), rz: down * Math.PI / 2, s: 1.3, ry: 0.35 * (1 - down), look: [down ? 0 : 1, 0.2], big: f < 0.55 ? 1.75 : 1.2, says: f < 0.55 ? 'o' : 'flat', hands: f < 0.5 ? [[-0.46, 0.92, 0.1], [0.46, 0.92, 0.1]] : [[-0.2, 0.1, 0.12], [0.2, 0.1, 0.12]], feet: f < 0.5 ? [[-0.32, 0.06, 0.05], [0.32, 0.06, 0.05]] : undefined });
        if (f > 1) for (let i = 0; i < 5; i++) { const a = t * 4 + i / 5 * TAU; put('star', -2.35 + Math.cos(a) * 0.42, 0.72 + Math.sin(a) * 0.1, Math.sin(a) * 0.42, 0.1, 0.1, 0.1, '#ffe14a', 0, t * 4); }
      }
      title(say, t - 2.45, 0.7, LIME);
    } },
    // A split: somebody can't do it.
    splits: { long: 3.3, still: 1.75, hear: [...notes(0, 0.16, [392, 494, 587], 0.12, 'triangle', 0.06), [0.52, () => snd.zip(620, 190, 0.82, 0.06)], [1.35, () => snd.rip()], [1.82, () => snd.zip(1050, 1850, 0.55, 0.05)], ...notes(2.45, 0.2, [294, 277, 262, 0], 0.19, 'triangle', 0.08), [3.05, () => sfx.tone(247, 0.4, 'triangle', 0.08, 225)]], play(t, say) {
      const s = ease(t, 0.5, 1.32), rip = t > 1.35, f = t - 1.35, quake = rip ? Math.sin(t * 55) * 0.02 * Math.exp(-f * 1.2) : 0;
      camera(0, 1.45, 7.2, 0, 1.22, 0, 30); sky(1, t, '#ff5f8f', '#e8407a', '#ffd0b0'); ground(2, '#e8b070', '#b87a3c', '#e8407a', 0.55);
      for (const d of [-1, 1]) { put('box', d * 2.5, 0.42, -1.1, 0.1, 0.84, 0.1, '#ffffff'); put('box', d * 3.2, 0.42, -1.1, 0.1, 0.84, 0.1, '#ffffff'); put('tube', d * 2.85, 0.86, -1.1, 0.06, 1.1, 0.06, '#ffd56b', 0, 0, Math.PI / 2); }
      shade(0, 0, 1.1 + s * 1.7, 0.9); const leg = 0.34 - s * 0.32;
      pal({ x: quake, y: 0, s: 1.55, leg, tall: 1 + (rip ? 0.08 * Math.exp(-f * 4) * Math.cos(f * 30) : 0), look: rip ? [Math.sin(f * 2) * 0.2, -0.9 + ease(f, 0.5, 0.9) * 1.7] : t < 0.5 ? [0, 0.3] : [s < 0.5 ? -0.8 : 0.8, -0.7], big: rip ? 1.65 : 1 + s * 0.35, brow: t < 0.45 ? null : -0.5, says: rip ? (f < 0.45 ? 'flat' : 'o') : t < 0.5 ? 'grin' : 'sad', hands: t < 0.5 ? [[-0.24, 1.08, 0.05], [0.24, 1.08, 0.05]] : rip ? [[-0.3, 0.12, 0.28], [0.3, 0.12, 0.28]] : [[-0.48, 0.62 + Math.sin(t * 22) * 0.1, 0.1], [0.48, 0.62 - Math.sin(t * 22) * 0.1, 0.1]], feet: [[-0.13 - s * 0.84, 0, 0.04], [0.13 + s * 0.84, 0, 0.04]], shoe: '#3fe0ef' });
      burst(f, 14, 31, 'star', 0, 0.1, 0.4, 2.4, 0.12, STARS, 5);
      if (rip) for (let i = 0; i < 3; i++) { const k = mod(t * 1.6 + i * 0.33, 1); for (const d of [-1, 1]) put('bead', d * (0.42 + k * 0.5), 1.62 + k * 0.55 - k * k * 0.5, 0.35, 0.05, 0.085, 0.05, '#8fe4ff', 0, 0, -d * 0.7); }
      // The word tears in two as well.
      const k = leap(t, 1.45, 1.8); if (t > 1.45) { const u = 0.048, cut = Math.ceil(say.length / 2), a = say.slice(0, cut), b = say.slice(cut), gap = 0.03 + 0.17 * k + Math.sin(t * 7) * 0.02; glued(0, 0.7, 3, () => { on(-gap - a.length * 4 * u, 0, 0, 0, 0, 0.1 * k, k, () => letters(a, u, FIRE)); on(gap + b.length * 4 * u, 0, 0, 0, 0, -0.1 * k, k, () => letters(b, u, FIRE)); }); }
    } },
    // Another split: a banana split.
    banana: { long: 3.5, still: 2.2, hear: [[0.35, () => snd.pop()], [0.7, () => snd.pop(1.12)], [1.05, () => snd.pop(1.26)], [1.5, () => snd.zip(260, 1100, 0.4)], [1.9, () => snd.splat()], [2.16, () => snd.pop(1.7)], ...notes(2.3, 0.13, [784, 988, 1175, 988, 1319, 0, 1568], 0.12, 'triangle', 0.06)], play(t, say) {
      camera(0, 2.1, 7.6, 0, 1.55, 0, 30); sky(2, t, '#ff9ac8', '#ff7ab4', '#fff0d0'); ground(1, '#ffffff', '#ff5f8f', '#ff7ab4', 0.75); const wob = t > 1.9 ? Math.exp(-(t - 1.9) * 4) * Math.sin((t - 1.9) * 24) * 0.08 : 0;
      shade(0, 0, 3.8, 1.9); put('tube', 0, 0.06, 0, 0.62, 0.12, 0.45, '#8fdcf0'); put('tube', 0, 0.2, 0, 0.16, 0.26, 0.16, '#8fdcf0'); on(0, 0.98, 0, 0, 0, 0, [1.62, 0.72, 0.9], () => put('dome', 0, 0, 0, 1, 1, 1, '#9be8fa')); put('hoop', 0, 0.98, 0, 1.6, 0.89, 0.5, '#ffffff', Math.PI / 2);
      [['#ff8ab8', -0.92, 0.35], ['#fff3d6', 0, 0.7], ['#8a4f2c', 0.92, 1.05]].forEach(([c, x, at], i) => {
        const k = clamp((t - at + 0.3) / 0.3, 0, 1); if (t < at - 0.3) return; const y = 1.36 + (1 - k * k) * 3, sq = t > at ? 1 + Math.exp(-(t - at) * 6) * Math.cos((t - at) * 26) * 0.22 : 0.9;
        on(x, y, 0, 0, 0, wob * (i - 1), [sq * 0.6, 0.6 * (2 - sq), sq * 0.6], () => { put('ball', 0, 0, 0, 1, 1, 1, c); for (let n = 0; n < 7; n++) put('bead', Math.cos(n) * 0.86, -0.42 - rand(n) * 0.2, Math.sin(n) * 0.86, 0.3, 0.2, 0.3, c); eyes(0.14, 0.86, 0.3, 0.2, t > 1.45 && t < 1.95 ? [1 - i, 0] : [0, 0.4], null, t > 1.45 && t < 2.2 ? 1.35 : 1); mouth(t > 1.45 && t < 1.95 ? 'o' : 'smile', -0.24, 0.93, 0.17); });
        if (t > 1.95) { const s = leap(t, 1.95 + i * 0.05, 2.15 + i * 0.05); for (let n = 0; n < 3; n++) put('bead', x, y + 0.56 + n * 0.12, 0, (0.3 - n * 0.09) * s, 0.12 * s, (0.3 - n * 0.09) * s, '#ffffff'); }
      });
      // The banana comes in two halves, one from each side.
      const k = leap(t, 1.5, 1.92); for (const d of [-1, 1]) if (t > 1.5) on(d * (4.6 - 3.3 * k), 1.42 + (1 - k) * 0.6, -0.42, 0, 0, d * 0.62 + wob * d, 1, () => { put('banana', 0, 0.95, 0, 1.15, 1.15, 1.15, '#ffe14a'); put('banana', -d * 0.075, 1.03, 0.13, 1.08, 1.08, 0.75, '#fff6c4'); for (const e of [-1, 1]) put('bead', e * 0.955, 0.33, 0, 0.1, 0.1, 0.1, '#7a4a1c'); });
      if (t > 1.95) { const y = 2.42 + Math.max(0, 1 - (t - 1.95) / 0.22) * 2.4; put('bead', 0, y, 0, 0.17, 0.17, 0.17, '#e8142c'); hose([0, y + 0.12, 0], [0.02, y + 0.32, 0], [0.16, y + 0.42, 0], 0.017, '#3f8a2a'); }
      burst(t - 1.9, 34, 55, 'box', 0, 1.8, 0.3, 3, 0.075, PARTY, 5); title(say, t - 2.1, 0.72, CANDY);
    } },
    // The gutter: not so cool any more.
    dive: { long: 3.6, still: 2.4, hear: [...notes(0.05, 0.17, [784, 880, 988, 784, 988, 880], 0.13, 'sine', 0.05), [1.2, () => snd.zip(950, 180, 0.42)], [1.62, () => snd.splash()], [2.08, () => snd.pop(0.7)], [2.25, () => snd.haha()], [2.85, () => snd.haha()], [3.3, () => snd.pop(1.6)]], play(t, say) {
      const drop = 1.2, wet = 1.62, f = t - wet; camera(0.35, 1.75, 7.9, 0.35, 1.22, 0, 30); sky(0, t, '#170b45', '#8a2a9a'); ground(0, '#000', '#000', '#000');
      // The lane on the left, the gutter full of water in the middle, and two pins on the far side.
      put('box', -3.8, -0.5, -1, 5.2, 1, 7, '#d98f48'); for (let i = 0; i < 9; i++) put('box', -6.1 + i * 0.6, 0.005, -1, 0.02, 0.012, 7, '#8f4a1c'); put('box', -1.23, 0.03, -1, 0.1, 0.07, 7, '#ff4fa0'); put('box', 3.7, -0.5, -1.4, 3.2, 1, 7, '#d98f48'); for (let i = 0; i < 6; i++) put('box', 2.4 + i * 0.6, 0.005, -1.4, 0.02, 0.012, 7, '#8f4a1c'); put('box', 2.13, 0.03, -1.4, 0.1, 0.07, 7, '#3fe0ef');
      const wave = (z, y, c, d) => on(0.45, y + Math.sin(t * 3 + d) * 0.03, z, 0, 0, 0, [0.255, 0.8, 1], () => put('wave', Math.sin(t * 1.7 + d) * 0.5, 0, 0, 1, 1, 1, c)); wave(-1.6, -0.12, '#2a82cc', 1); wave(-0.45, -0.24, '#1f6db8', 2.3); wave(0.75, -0.42, '#165aa2', 0.4);
      if (t < wet) {
        const x = -4.4 + 3.45 * clamp(t / drop, 0, 1) + 1.4 * clamp((t - drop) / (wet - drop), 0, 1), y = 0.72 - (t > drop ? 7 * (t - drop) * (t - drop) - 0.5 * (t - drop) : 0) + Math.abs(Math.sin(t * 7)) * 0.05, bad = t > drop - 0.12; if (!bad) shade(x, 0, 1.5);
        orb({ x, y, r: 0.72, col: '#5a35e0', ry: bad ? 0.1 : 0.45, rz: bad ? -(t - drop + 0.12) * 0.9 : Math.sin(t * 7) * 0.08, face: false, more() { if (bad) { eyes(0.28, 0.82, 0.3, 0.25, [0.4, -1], -0.5, 1.45); mouth('o', -0.32, 0.92, 0.24); } else { for (const d of [-1, 1]) put('box', d * 0.32, 0.3, 0.92, 0.5, 0.26, 0.1, '#0d0a15', 0, d * 0.25); put('box', 0, 0.38, 0.98, 0.3, 0.06, 0.06, '#0d0a15'); mouth('smile', -0.3, 0.94, 0.2); } } });
        if (bad) for (const d of [-1, 1]) put('box', x + d * 0.24, y + 0.95 + (t - drop + 0.12) * 1.1, 0.5, 0.36, 0.19, 0.07, '#0d0a15', 0, 0, d * 0.3 + t);
      } else {
        // Up again, with a snorkel and a rubber duck.
        const up = leap(t, 2.0, 2.4), y = -1.4 + 1.52 * up + Math.sin(t * 3.4) * 0.05; burst(f, 46, 61, 'bead', 0.45, 0.05, 0, 4.2, 0.1, ['#e8fbff', '#9fe0ff', '#ffffff'], 10);
        if (t > 2) orb({ x: 0.45, y, z: 0.1, r: 0.72, col: '#5a35e0', rz: Math.sin(t * 2.4) * 0.08, face: false, more() {
          eyes(0.24, 0.82, 0.3, 0.23, [0, 0.4], null); put('hoop', -0.3, 0.24, 1.0, 0.33, 0.33, 0.8, '#ffe14a'); put('hoop', 0.3, 0.24, 1.0, 0.33, 0.33, 0.8, '#ffe14a'); mouth('flat', -0.32, 0.93, 0.18); hose([0.2, -0.32, 1], [0.95, -0.4, 0.85], [1.05, 0.5, 0.4], 0.07, '#ff7a2a'); hose([1.05, 0.5, 0.4], [1.08, 0.9, 0.3], [1.05, 1.35, 0.25], 0.07, '#ff7a2a');
          on(-0.12, 1.1, 0.1, 0, 0.5, Math.sin(t * 5) * 0.1, 0.42, () => { put('bead', 0, 0, 0, 0.62, 0.42, 0.45, '#ffd91f'); put('bead', 0.36, 0.52, 0, 0.32, 0.32, 0.32, '#ffd91f'); put('cone', 0.76, 0.48, 0, 0.12, 0.26, 0.16, '#ff7a2a', 0, 0, -Math.PI / 2); put('bead', 0.52, 0.62, 0.22, 0.06, 0.07, 0.06, DARK); put('bead', 0.52, 0.62, -0.22, 0.06, 0.07, 0.06, DARK); put('cone', -0.6, 0.2, 0, 0.18, 0.4, 0.2, '#ffd91f', 0, 0, 0.9); });
        } }); const j = mod(t * 1.5, 1); if (t > 2.35) for (let i = 0; i < 3; i++) put('bead', 1.23 + Math.sin(i * 2 + t) * 0.05, y + 1.05 + mod(j + i / 3, 1) * 0.5, 0.2, 0.05, 0.05, 0.05, '#c8f4ff');
      }
      // They think it is very funny.
      [[2.72, -0.75], [3.42, -0.25]].forEach(([x, z], i) => { const ha = t > 2.15, j = ha ? Math.abs(Math.sin(t * 13 + i)) : 0; shade(x, z, 0.8); pal({ x: x - 0.25, y: j * 0.07, z, s: 1.05, ry: -0.5, rx: ha ? -0.12 * j : 0, rz: ha ? Math.sin(t * 6.5 + i) * 0.1 : 0, look: [-0.8, t > drop ? -0.5 : 0.1], says: ha ? 'grin' : t > drop ? 'o' : 'smile', big: t > drop && !ha ? 1.4 : 1, hands: ha ? (i ? [[-0.14, 0.24, 0.26], [0.14, 0.24, 0.26]] : [[-0.5, 0.66, 0.2], [0.14, 0.24, 0.26]]) : undefined }); });
      title(say, t - 2.3, 0.62, ICE, 2);
    } },
    // Another gutter ball: at least somebody enjoys it.
    surf: { long: 3.6, still: 1.3, hear: [...notes(0, 0.115, [165, 165, 196, 165, 220, 165, 247, 220, 165, 165, 196, 165, 294, 247, 220, 196, 165], 0.1, 'sawtooth', 0.04), ...when(0, 0.46, 5, () => snd.kick()), ...when(0.23, 0.46, 4, () => snd.clap()), [2.05, () => snd.boing()], [2.2, () => snd.zip(1000, 250, 0.3)], [2.5, () => snd.splash()], [2.95, () => snd.pop()]], play(t, say) {
      const slip = 2.05, wet = 2.5, f = t - slip; camera(0, 1.9, 8, 0, 1.45, 0, 30); sky(0, t, '#ff7a5a', '#ffd97a'); ground(0, '#000', '#000', '#000'); put('disc', -2.6, 2.2, -10, 1.35, 1.35, 1, '#fff6c8');
      for (const d of [-1, 1]) { const x = d * 4.1; hose([x, 0, -3], [x - d * 0.5, 1.6, -3], [x - d * 0.35, 3, -3], 0.11, '#8a5a34'); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; hose([x - d * 0.35, 3, -3], [x - d * 0.35 + Math.cos(a) * 0.7, 3.5 + Math.sin(a) * 0.3, -3 + Math.sin(a) * 0.3], [x - d * 0.35 + Math.cos(a) * 1.3, 2.7 + Math.sin(a) * 0.55 + Math.sin(t * 2) * 0.05, -3], 0.075, '#3f9a4a'); } }
      const wave = (z, y, c, d, s = 1) => put('wave', Math.sin(t * 1.6 + d) * 0.7 + d, y + Math.sin(t * 2.4 + d) * 0.07, z, 1.4, s, 1, c); wave(-4, 0.55, '#4ac8d8', 1); wave(-2, 0.4, '#2aaac8', 2.4); wave(-0.7, 0.32, '#1f8fb8', 0.6); wave(0.75, -0.02, '#177aa6', 3); wave(1.8, -0.5, '#0f6490', 1.5);
      const tilt = Math.sin(t * 3.1) * 0.16, x = -3.8 + 3.9 * ease(t, 0, 0.7) + Math.sin(t * 1.9) * 0.45, y = 0.35 + Math.sin(t * 3.1 + 0.6) * 0.17;
      const board_ = () => { put('ball', 0, 0, 0, 1.5, 0.07, 0.36, '#ff4fa0'); put('ball', 0, 0.02, 0, 1.42, 0.07, 0.1, '#ffffff'); };
      if (f < 0) on(x, y, 0.1, 0, 0.35, tilt, 1, () => { board_(); orb({ y: 0.95, r: 0.7, col: '#2f6bff', rz: -tilt * 1.5, ry: -0.2, face: false, more() {
        for (const d of [-1, 1]) put('box', d * 0.32, 0.3, 0.92, 0.5, 0.28, 0.1, '#0d0a15', 0, d * 0.25); put('box', 0, 0.38, 0.98, 0.3, 0.06, 0.06, '#0d0a15'); mouth('grin', -0.28, 0.92, 0.24);
        for (const d of [-1, 1]) { hose([d * 0.86, 0, 0.3], [d * 1.25, 0.05, 0.3], [d * 1.5, 0.42 + Math.sin(t * 6) * 0.12 * d, 0.3], 0.055, LIMB); put('bead', d * 1.5, 0.44 + Math.sin(t * 6) * 0.12 * d, 0.3, 0.14, 0.14, 0.13, GLOVE); hose([d * 0.35, -0.9, 0], [d * 0.45, -1.05, 0.1], [d * 0.5, -1.22, 0], 0.06, LIMB); put('bead', d * 0.5, -1.22, 0.08, 0.15, 0.09, 0.24, '#ffe14a'); }
      } }); for (let i = 0; i < 12; i++) { const a = mod(rand(i) + t * 2, 1); put('bead', -1.3 - a * 1.3, 0.1 + Math.sin(a * 3) * 0.5 + rand(i + 5) * 0.2, (rand(i + 9) - 0.5) * 0.5, 0.09 * (1 - a), 0.09 * (1 - a), 0.09, '#ffffff'); } });
      else {
        on(x - f * 2.2, y + 3 * f - 5.5 * f * f, 0, 0, 0, f * 7, 1, board_); if (t < wet) orb({ x: x + f * 1.4, y: y + 1 + 3.4 * f - 9.5 * f * f, z: 0.1, r: 0.7, col: '#2f6bff', rz: -f * 5, look: [0, 0.4], brow: -0.5, big: 1.4, says: 'o' });
        burst(t - wet, 50, 81, 'bead', x + 0.65, 0.2, 0.3, 4.6, 0.11, ['#ffffff', '#c8f8ff', '#9fe8f4'], 10); if (t > wet + 0.25) { const up = leap(t, wet + 0.25, wet + 0.55); on(x + 0.75, -0.6 + 0.85 * up, 0.35, 0, 0, Math.sin(t * 7) * 0.12, 1.7, () => { hose([0, -0.5, 0], [0.05, 0, 0], [0, 0.3, 0], 0.05, LIMB); put('bead', 0, 0.38, 0, 0.13, 0.13, 0.12, GLOVE); put('bead', -0.03, 0.58, 0.02, 0.05, 0.13, 0.05, GLOVE); }); }
      }
      title(say, t - 0.7, 0.62, CANDY, 2);
    } },
    // Pins 6 and 7 are all that is left, and they know it.
    hands: { long: 3.6, still: 1.6, hear: [...notes(0.28, 0.3307, [523, 392, 523, 392, 523, 392, 523, 392, 523, 392], 0.2, 'triangle', 0.09), ...when(0.28, 0.6614, 5, () => snd.kick()), ...when(0.611, 0.6614, 5, () => snd.clap())], play(t, say) {
      const b = Math.sin(Math.max(0, t - 0.2) * 9.5); camera(0, 1.5, 7.2, 0, 1.3, 0, 30); sky(2, t, '#5ac83a', '#3fae4a', '#e8ff9a'); ground(1, '#b8e65c', '#8ad13a', '#3fae4a', 0.85);
      [['6', -1.02], ['7', 1.02]].forEach(([n, x], i) => { const d = i ? -b : b; shade(x, 0, 1.1); pal({ x, y: Math.abs(b) * 0.06, s: 1.5, rz: d * 0.07, ry: i ? -0.14 : 0.14, look: [i ? -0.7 : 0.7, 0.1], says: 'grin', brow: 0.12, hands: [[-0.36, 0.46 + d * 0.2, 0.28], [0.36, 0.46 - d * 0.2, 0.28]], shoe: i ? '#ff4fa0' : '#3fe0ef', more() { on(0, 0.27, 0.262, -0.1, 0, 0, 1, () => letters(n, 0.03, Array(8).fill('#1c1640'), undefined, false)); } }); });
      if (t > 0.35) { const a = say.split(' '), k = leap(t, 0.35, 0.65), u = 0.0375; glued(0, 0.7, 3, () => a.forEach((w, i) => on(i ? 0.54 : -0.94, (i ? -b : b) * 0.09, 0, 0, 0, 0, k, () => letters(w, u, i ? ICE : FIRE)))); }
    } },
    // Twelve strikes. Everybody comes to the party.
    party: { long: 6, still: 2.6, hear: [...notes(0, 0.13, [523, 523, 523, 0, 698, 0, 880, 0, 1047], 0.2, 'square', 0.05), ...[0.9, 1.5, 2.3, 3.4, 4.3, 5].map((at) => [at, () => snd.bang()]), [1.95, () => snd.gobble()], ...when(1.5, 0.4545, 9, () => snd.kick()), ...when(1.955, 0.909, 5, () => snd.clap()), ...notes(1.5, 0.2273, [262, 330, 392, 330, 349, 440, 523, 440, 392, 494, 587, 494, 523, 392, 330, 392, 523], 0.17), ...notes(1.5, 0.4545, [131, 131, 175, 175, 196, 196, 131, 98, 131], 0.3, 'triangle', 0.09), [4.1, () => snd.gobble()]], play(t, say) {
      const b = t * 2.2, hop = (i) => Math.abs(Math.sin(b * Math.PI + i)) * 0.16, up = leap(t, 0.1, 0.8); camera(Math.sin(t * 0.7) * 0.7, 1.85, 9.2, 0, 1.62, 0, 31); sky(1, t, '#2a1070', '#1c0a52', '#7a2ab8'); ground(1, '#ffd24a', '#ff4fa0', '#1c0a52', 0.9);
      for (let i = 0; i < 6; i++) { const at = 0.9 + [0, 0.6, 1.4, 2.5, 3.4, 4.1][i], f = t - at, x = [-3.9, 3.9, -3.2, 3.3, -4.3, 4.3][i], y = [3.2, 2.9, 4.1, 4, 2.7, 3.3][i]; if (f > 0 && f < 1.3) for (let n = 0; n < 24; n++) { const a = n / 24 * TAU, r = 1.6 * (1 - Math.exp(-f * 4)) * (n % 2 ? 1 : 0.62), s = 0.085 * (1 - f / 1.3); put('lamp', x + Math.cos(a) * r, y + Math.sin(a) * r - f * f * 0.5, -3.5, s, s, s, [PARTY[i % 5], '#ffffff'][n % 2]); } }
      put('tube', 0, 0.25 * up, -0.9, 1.0, 0.5 * up, 1.0, '#7a3af0'); put('tube', 0, 0.62 * up, -0.9, 0.72, 0.28 * up, 0.72, '#ff4fa0'); pal({ x: 0, y: 0.76 * up + (1 - up) * -2, z: -0.9, ry: Math.sin(t * 1.8) * 0.6, s: 1.22, skin: '#ffd23a', limb: '#c98a1a', shoe: '#ffb52e', says: 'grin', hands: [[-0.36, 0.98, 0.08], [0.36, 0.98, 0.08]] });
      if (t > 0.5) { const k = leap(t, 0.5, 0.95); shade(-1.75, 0.3, 1.5 * k); turkey({ x: -1.75, y: hop(0), z: 0.3, s: 0.72 * k, ry: 0.35 + Math.sin(b * 1.5) * 0.25, rz: Math.sin(b * 1.5) * 0.1, fan: 1, on: b, cool: true }); shade(1.7, 0.4, 1.3 * k); orb({ x: 1.7, y: 0.62 * k + hop(1), z: 0.4, r: 0.6 * k, col: '#5a35e0', ry: -0.3, rz: Math.sin(b * 1.5) * 0.2, brow: null }); }
      if (t > 0.8) { const k = leap(t, 0.8, 1.2); shade(0.75, 1.2, 0.8 * k); friend(0.75, hop(2) * 1.4, 1.2, 0.8 * k, 1, Math.sin(b * 2) * 0.4); for (const [x, z, i] of [[-3.1, -0.2, 1], [3.05, -0.2, 2], [-0.8, 1.2, 3]]) { shade(x, z, 0.7 * k); pal({ x, y: hop(i), z, s: 0.95 * k, rz: Math.sin(b * Math.PI / 2 + i) * 0.14, says: 'grin', hands: [[-0.42, 0.95, 0.1], [0.42, 0.95, 0.1]], shoe: PARTY[i] }); } }
      for (let i = 0; i < 50; i++) { const y = mod(rand(i) * 5.4 - t * (1 + rand(i + 7) * 0.7), 5.4); if (t > 0.7) put('box', (rand(i + 40) - 0.5) * 10, y, -2.4 + rand(i + 80) * 4, 0.08, 0.13, 0.02, PARTY[i % 5], t * 3 + i, t * 2 + i, i); }
      title(say, t - 1, 0.61, FIRE, 2);
    } },
  };
  for (const s of Object.values(SHOWS)) s.hear.sort((a, b) => a[0] - b[0]);
  // Which ones can come when. More than one: they take turns.
  const FOR = { strike: ['scream', 'ufo', 'disco', 'shark'], double: ['squash'], turkey: ['turkey'], more: ['chase'], perfect: ['party'], spare: ['tyre', 'boo'], split: ['splits', 'banana'], gutter: ['dive', 'surf'], sixseven: ['hands'] };

  // The turkey: fan: how far its tail is open, on: the beat, cool: with sunglasses.
  function turkey({ x = 0, y = 0, z = 0, s = 1, ry = 0, rz = 0, fan = 1, on: b = 0, cool = false }) {
    on(x, y, z, 0, ry, rz, s, () => {
      const nod = Math.sin(b * TAU) * 0.07, flap = Math.sin(b * Math.PI), tails = ['#e8142c', '#ff7a1f', '#ffc21f', '#2ab8a8', '#3a7af0'];
      for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.36 * fan, c = tails[Math.abs(i - 4) % 5]; on(0, 0.98, -0.42 - Math.abs(i - 4) * 0.012, -0.12, 0, -a, 1, () => { put('bead', 0, 0.78, 0, 0.25, 0.8, 0.05, c); put('bead', 0, 1.26, 0.012, 0.17, 0.26, 0.05, '#fff3d0'); put('bead', 0, 1.3, 0.026, 0.1, 0.16, 0.05, '#5a2a14'); }); }
      put('ball', 0, 0.98, 0, 0.68, 0.64, 0.62, '#8a4a22'); put('ball', 0, 0.9, 0.17, 0.52, 0.5, 0.5, '#b86a34');
      for (const d of [-1, 1]) {
        on(d * 0.6, 1.14, 0.08, 0, 0, d * (0.45 + Math.max(0, d * flap) * 1.25), 1, () => { put('bead', d * 0.12, -0.24, 0, 0.17, 0.44, 0.26, '#6a3416'); put('bead', d * 0.16, -0.5, 0.05, 0.12, 0.28, 0.18, '#ffc21f'); });
        const lift = Math.max(0, d * Math.sin(b * Math.PI)) * 0.14; hose([d * 0.24, 0.45, 0.06], [d * 0.3, 0.25, 0.14], [d * 0.27, 0.07 + lift, 0.08], 0.05, '#ff9a1f'); for (const k of [-1, 0, 1]) rod([d * 0.27, 0.05 + lift, 0.08], [d * 0.27 + k * 0.13, 0.03 + lift, 0.36], 0.045, '#ff9a1f');
      }
      on(0, 1.5, 0.34, nod * 1.5, 0, 0, 1, () => {
        hose([0, -0.2, -0.05], [0, 0.1, 0.1], [0, 0.3, 0.04 + nod], 0.15, '#c8783c'); put('ball', 0, 0.42, 0.06 + nod, 0.27, 0.27, 0.26, '#c8783c'); on(0, 0.42, 0.06 + nod, 0, 0, 0, 1, () => {
          put('cone', 0, -0.03, 0.33, 0.1, 0.27, 0.1, '#ffb01f', Math.PI / 2); put('bead', 0.04, -0.16, 0.27, 0.06, 0.15, 0.06, '#e8142c', 0, 0, 0.15); put('bead', 0, 0.27, 0.05, 0.05, 0.12, 0.05, '#e8142c'); put('bead', 0.09, 0.24, 0.03, 0.045, 0.1, 0.045, '#e8142c', 0, 0, -0.5);
          if (cool) { for (const d of [-1, 1]) put('box', d * 0.125, 0.08, 0.25, 0.21, 0.13, 0.05, '#0d0a15', 0, d * 0.28); put('box', 0, 0.11, 0.28, 0.12, 0.03, 0.03, '#0d0a15'); for (const d of [-1, 1]) put('box', d * 0.16, 0.115, 0.285, 0.055, 0.025, 0.012, '#ffffff', 0, d * 0.28); } else eyes(0.09, 0.2, 0.1, 0.085, [0, 0.2], null);
        });
      });
    });
  }

  // Draws cartoon id at time t into the lower left corner of the 3D canvas, w x h pixels.
  function film(id, say, t, w, h) {
    if (!G.toon) stage();
    const { r } = G, o = G.toon, all = Object.values(o.kinds);
    for (const k of all) k.count = 0;
    SHOWS[id].play(t, say);
    for (const k of all) { k.visible = k.count > 0; if (k.count) k.instanceMatrix.needsUpdate = k.instanceColor.needsUpdate = true; }
    r.setViewport(0, 0, w, h); r.setScissor(0, 0, w, h); r.setScissorTest(true); r.render(o.S, o.cam); r.setScissorTest(false); r.setViewport(0, 0, G.cw, G.ch);
  }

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
  // Jurtu, the green face of the site, on his own grid of 12 x 9 squares. k: how big a square is.
  function alien(g, x, y, k, col = '#b8e65c') {
    g.fillStyle = col; [[1, 0, 10, 3], [0, 3, 12, 3], [0, 6, 2, 3], [10, 6, 2, 3]].forEach(([a, b, c, d]) => g.fillRect(x + a * k, y + b * k, c * k, d * k));
    g.fillStyle = '#15111f'; [[3, 4, 2, 1], [7, 4, 2, 1]].forEach(([a, b, c, d]) => g.fillRect(x + a * k, y + b * k, c * k, d * k));
  }
  function setup() {
    if (lastQ === null) lastQ = Arcade.gfx ? Arcade.gfx.start('bowling', 2, -1) : 2;
    try { G = { r: new T.WebGLRenderer({ antialias: lastQ >= 0, powerPreference: 'high-performance', preserveDrawingBuffer: true }) }; } catch (e) { failed = true; G = null; return; }
    const r = G.r, rnd = seeded(7), R = (a, b) => a + (b - a) * rnd();
    r.setPixelRatio(1); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
    G.lag = 1 / 60; G.watch = 0; G.late = 0; G.eye = { k: null, x: 0 }; G.lens = 0; G.dotsOn = 0; G.railUp = pick.rails ? 1 : 0; G.looks = []; G.trail = [];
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
    // The end of the floor, so what has fallen over the edge can't be seen through the shiny wood (nor the mirror picture from behind, in a replay).
    const lip = new T.Mesh(new T.PlaneGeometry(wide, 0.8), new T.MeshBasicMaterial({ color: '#030209', side: T.DoubleSide })); lip.position.set(0, -0.403, -DECK); S.add(lip);
    const top = new T.Mesh(new T.PlaneGeometry(SIGN.w * 7, 2.6), new T.MeshBasicMaterial({ color: '#0a0820' })); top.position.set(0, SIGN.high + 1.3, SIGN.z); S.add(top);

    /* The sign over the pins. The middle part changes (see paintSign), the parts beside it are full of aliens. */
    const sc = document.createElement('canvas'); sc.width = 1536; sc.height = 389; G.signG = sc.getContext('2d');
    G.signTex = new T.CanvasTexture(sc); G.signTex.colorSpace = T.SRGBColorSpace; G.signTex.anisotropy = 4;
    const signGeo = new T.PlaneGeometry(SIGN.w, SIGN.high - SIGN.low), signY = (SIGN.high + SIGN.low) / 2;
    const face = new T.MeshBasicMaterial({ map: G.signTex, toneMapped: false, fog: false });
    const sideTex = canvasTex(1024, 259, (g, w, h) => { back_(g, w, h, 0); [[60, 60, 7, '#b8e65c'], [250, 120, 9, '#ff6b9a'], [470, 50, 8, '#5ce1e6'], [660, 125, 7, '#ffd56b'], [850, 62, 9, '#a78bfa']].forEach(([x, y, k, c]) => alien(g, x, y, k, c)); });
    const sideMat = new T.MeshBasicMaterial({ map: sideTex, toneMapped: false, fog: false });
    const mid_ = new T.Mesh(signGeo, face); mid_.position.set(0, signY, SIGN.z + 0.002); M.add(mid_);
    many(signGeo, sideMat, 6, M, (i) => at((i < 3 ? i - 3 : i - 2) * SIGN.w, signY, SIGN.z));
    G.gold = many(new T.BoxGeometry(SIGN.w * 7, 0.035, 0.05), gold, 2, M, (i) => at(0, i ? SIGN.high : SIGN.low, SIGN.z + 0.02));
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
    G.shade = many(flat(1, 1), shadow, 12, S, none); G.shade.renderOrder = 3;
    many(flat(0.2, 0.2), shadow, next.length, S, (i) => at(next[i][0], 0.004, next[i][1])).renderOrder = 3;
    G.dotMat = new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    const dot = new T.CircleGeometry(1, 18); dot.rotateX(-Math.PI / 2); G.dots = many(dot, G.dotMat, 30, S, none); G.dots.renderOrder = 4;
    // The line of light the ball leaves behind: a ribbon on the wood, two points for every place the ball was.
    const rib = G.ribbon = new T.BufferGeometry(), uv = [], idx = [];
    for (let i = 0; i < TRAIL; i++) { uv.push(i / (TRAIL - 1), 0, i / (TRAIL - 1), 1); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
    rib.setAttribute('position', new T.BufferAttribute(new Float32Array(TRAIL * 6), 3)); rib.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); rib.setIndex(idx);
    const ribTex = canvasTex(128, 32, (g, w, h) => { const a = g.createLinearGradient(0, 0, w, 0); a.addColorStop(0, '#000000'); a.addColorStop(0.4, '#4a4a4a'); a.addColorStop(0.8, '#d0d0d0'); a.addColorStop(1, '#ffffff'); g.fillStyle = a; g.fillRect(0, 0, w, h); const b = g.createLinearGradient(0, 0, 0, h); b.addColorStop(0, 'rgba(0,0,0,1)'); b.addColorStop(0.5, 'rgba(0,0,0,0)'); b.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = b; g.fillRect(0, 0, w, h); });
    G.ribMat = new T.MeshBasicMaterial({ map: ribTex, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false });
    const ribbon = G.rib = new T.Mesh(rib, G.ribMat); ribbon.frustumCulled = false; ribbon.renderOrder = 4; S.add(ribbon);

    /* The ball, with three finger holes (what is painted on it: see LOOKS). */
    G.holes = new T.MeshBasicMaterial({ color: '#07060c' });
    const ballGeo = new T.SphereGeometry(BALL.r, 40, 28), hole = new T.CircleGeometry(BALL.r * 0.12, 20);
    const makeBall = (g) => { const b = new T.Mesh(ballGeo, look(0)[0]); for (const [x, y, z] of [[0, 0.72, 0.69], [-0.2, 0.88, 0.42], [0.2, 0.88, 0.42]]) { const h = new T.Mesh(hole, G.holes), v = new T.Vector3(x, y, z).normalize(); h.position.copy(v).multiplyScalar(BALL.r * 1.004); h.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), v); b.add(h); } g.add(b); return b; };
    G.ball = makeBall(M); G.ball2 = makeBall(M2); G.rest = new T.Quaternion();

    /* The bumpers beside the lane: a soft wall with a line of neon on top. */
    const lime = glow(new T.Color('#b8e65c').multiplyScalar(1.25)), railZ = (RAILS - 0.3) / 2, railLong = -RAILS - 0.3;
    G.rails = [M, M2].map((g) => { const r_ = new T.Group(); g.add(r_); many(new T.BoxGeometry(0.05, 0.1, railLong), side_('#2a1c66'), 2, r_, (i) => at((i ? 1 : -1) * (HALF + 0.027), 0.08, railZ)); many(new T.BoxGeometry(0.034, 0.03, railLong), lime, 2, r_, (i) => at((i ? 1 : -1) * (HALF + 0.027), 0.144, railZ)); return r_; });

    /* Jurtu, made of blocks (see jurtuFace). */
    G.jurtu = many(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ roughness: 0.45, envMapIntensity: 0.9 }), 11, M, none); G.mood = 9; jurtuFace(0);

    /* The sweep. */
    const barTex = canvasTex(1024, 170, (g, w, h) => { g.fillStyle = '#17123c'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff4fa0'; g.fillRect(0, h - 22, w, 10); g.fillStyle = '#3fe0ef'; g.fillRect(0, 12, w, 6); for (let i = 0; i < 9; i++) alien(g, 40 + i * 110, 44, 6, ['#b8e65c', '#5ce1e6', '#ffd56b'][i % 3]); });
    const side = side_('#17123c'), front = new T.MeshBasicMaterial({ map: barTex, toneMapped: false });
    G.bar = new T.Mesh(new T.BoxGeometry(2 * WALL - 0.03, 0.25, 0.05), [side, side, side, side, front, side]); G.bar.visible = false; S.add(G.bar);
    quality(lastQ);
  }
  // The same Jurtu in 3D: head, arms, two legs, eyes with a light in them, and a mouth. mood: 1 glad, 0 as always, -1 sad.
  // Every part: how far from the left and from the top, how wide and how high, its colour, and whether it lies on top.
  function jurtuParts(mood) {
    const lime = '#8ed61e', ink = '#15111f';
    const mouth = mood > 0 ? [[4.3, 3.95, 3.4, 1.4, ink], [5.1, 4.75, 1.8, 0.5, '#ff6b8a', 1], [6, 4, 0, 0, ink]] : mood < 0 ? [[4.9, 4.4, 2.2, 0.5, ink], [4.4, 4.75, 0.6, 0.5, ink], [7, 4.75, 0.6, 0.5, ink]] : [[4.4, 4.1, 0.6, 0.5, ink], [4.9, 4.5, 2.2, 0.5, ink], [7, 4.1, 0.6, 0.5, ink]];
    return [[1, 0, 10, 3, lime], [0, 3, 12, 3, lime], [0, 6, 2, 3, lime], [10, 6, 2, 3, lime], [2.6, 1.9, 2.2, 1.45, ink], [7.2, 1.9, 2.2, 1.45, ink], [2.9, 2.1, 0.6, 0.55, '#ffffff', 1], [7.5, 2.1, 0.6, 0.55, '#ffffff', 1], ...mouth];
  }
  function jurtuFace(mood) {
    if (G.mood === mood) return; G.mood = mood; const k = 0.021;
    jurtuParts(mood).forEach(([x, y, w, h, col, top], i) => {
      const body = i < 4; G.m4.makeScale(w * k, h * k, body ? 0.105 : 0.01).setPosition((x + w / 2 - 6) * k, (9 - y - h / 2) * k, body ? 0 : top ? 0.053 : 0.05);
      G.jurtu.setMatrixAt(i, G.m4); G.jurtu.setColorAt(i, new T.Color(col));
    });
    G.jurtu.instanceMatrix.needsUpdate = G.jurtu.instanceColor.needsUpdate = true;
  }
  const side_ = (color) => new T.MeshStandardMaterial({ color, roughness: 0.4 });
  // What a ball is made of: a plain one and a glossy one. Painted the first time that ball is used.
  function look(i) {
    if (!G.looks[i]) {
      const rnd = seeded(7 + i), map = canvasTex(1024, 512, (g, w, h) => { LOOKS[i].paint(g, w, h, (a, b) => a + (b - a) * rnd()); g.globalAlpha = 1; });
      G.looks[i] = [new T.MeshStandardMaterial({ map, roughness: 0.2, envMapIntensity: 1.2 }), new T.MeshPhysicalMaterial({ map, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.3 })];
    }
    return G.looks[i];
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
    const wide = say ? (view.tall ? 0.36 : 0.5) : 0.9; let size = 150; g.font = font(size); size = Math.min(170, size * w * wide / g.measureText(text).width); g.font = font(size);
    const y = say ? h * (view.tall ? 0.68 : 0.8) : h / 2 + 8, line = say ? (flip ? '#ffd56b' : '#3fe0ef') : '#ff4fa0';
    g.lineJoin = 'round'; g.strokeStyle = line; g.shadowColor = line; g.shadowBlur = 42; g.lineWidth = size * 0.16; g.strokeText(text, w / 2, y); g.shadowBlur = 0; g.strokeText(text, w / 2, y); g.fillStyle = '#ffffff'; g.fillText(text, w / 2, y);
    if (say) for (const d of [-1, 1]) for (const k of [0, 1]) alien(g, w / 2 + d * w * (wide / 2 + 0.07 + k * 0.1) - 42, y - 32 - ((k + flip) % 2) * 26, 7, ['#b8e65c', '#5ce1e6', '#ffd56b'][(k + flip) % 3]); // They dance.
    else { alien(g, 60, 24, 7); alien(g, w - 144, 24, 7); alien(g, w - 144, h - 88, 7, '#5ce1e6'); alien(g, 60, h - 88, 7, '#5ce1e6'); }
    G.signTex.needsUpdate = true;
  }
  // Slow phones get fewer extras: 1 turns off the glossy coat, 0 the pins of the far lanes and fewer pixels, -1 fewer pixels still.
  function quality(q) {
    G.q = q; game.lowest = q <= -1;
    G.pin.material = G.pinMat[q >= 2 ? 1 : 0]; G.worn = -1; // The ball gets its other coat in wear().
    G.next[1].visible = q >= 1; G.pin2.visible = q >= 0;
  }

  // For tests: the game's own rules and physics.
  game._t = { step, newPin, newBall, world, quiet, launch, bend, slopeFor, upright, readSwipe, sheet, turn, total, streak, isSplit, LEVELS, MODES, LOOKS, pick, PIN, BALL, SPOTS, STEP, LONG, HALF, DECK, EDGE, SLOW, FAST, SHOWS, FOR, film };
  Object.defineProperty(game, '_G', { get: () => G });
  if (/[?&]bowlingtest\b/.test(location.search) || window.BOWLING_NO_3D) window.BOWLING = game;
  Arcade.register('bowling', game);
})();
