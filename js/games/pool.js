/* Pool 3D. Loaded on demand by js/arcade.js the first time the game is opened.
   A real-size 8-foot pool table in a games room, drawn in 3D with three.js (js/vendor, only downloaded for the 3D games).
   Three ways to play: 8-ball against the computer (Easy, Medium or Hard), 2 players on one device, and Practice.
   Only games against the computer give points for the leaderboard: points for every ball you pot, a big bonus for a win,
   more on Hard and for winning in fewer shots.

   The ball physics are worked out here, not by three.js, in metres and seconds:
   - a ball slides on the cloth until its spin matches its speed, then rolls (so backspin brings the white ball back,
     topspin makes it follow, and a stun shot stops it dead);
   - balls hit each other with a little friction, so a cut shot throws the object ball a touch and passes on spin;
   - the cushions bounce a ball back a bit slower, and side spin changes the angle it comes off at;
   - the pockets have angled jaws, so a ball that comes in badly can rattle out.
   Everything runs in fixed small steps, so the computer player can try a shot in its head and get the same result. */
(() => {
  const { ctx, C, clamp, font, setScore, over, calm, ready3d = (r) => (r ? 1 : 0), bar3d = () => {} } = Arcade;

  let T = null, failed = false;
  const here = document.currentScript ? document.currentScript.src : location.href;
  // Asked for again each time the game is opened, until it is there. The ?again is for browsers that remember a failed import.
  let tries = 0;
  const load3d = () => {
    failed = false;
    import(new URL('../vendor/three.module.min.js', here).href + (tries++ ? '?again=' + tries : '')).then((m) => { T = m; }, () => { failed = true; });
  };
  if (!window.POOL_NO_3D) load3d();

  let W, H, WIDE; // The size of the picture. WIDE: a phone held sideways (see place() below).
  const TAU = Math.PI * 2;
  const lerp = (a, b, k) => a + (b - a) * k;
  const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const ease = (k) => k * k * (3 - 2 * k);
  // Camera poses: {p: where it is, l: what it looks at} <-> {l, a: facing, e: how steeply it looks down, r: distance}.
  const orbit = (q) => { const v = [q.p[0] - q.l[0], q.p[1] - q.l[1], q.p[2] - q.l[2]], r = Math.hypot(...v); return { l: q.l.slice(), a: Math.atan2(-v[0], v[2]), e: Math.asin(v[1] / r), r, fov: q.fov }; };
  const toP = (o) => { const h = o.r * Math.cos(o.e); return [o.l[0] - h * Math.sin(o.a), o.l[1] + o.r * Math.sin(o.e), o.l[2] + h * Math.cos(o.a)]; };

  /* ---------- The table ---------- */
  // An 8-foot table: the cloth inside the cushions is 2.24 m by 1.12 m. The long side runs along z.
  // The rack is at the far end (-z) and the player breaks from the near end (+z).
  const R = 0.028575; // A pool ball is 57.15 mm across.
  const HX = 0.56, HZ = 1.12; // Half the width and half the length, to the cushion noses.
  const CORNER = 0.124, SIDE = 0.136; // Pocket mouths, from jaw tip to jaw tip. A bit over two balls wide.
  const CW = 0.05; // How deep the cushion rubber is, from the nose to the wooden rail.
  const FOOT = -HZ / 2, HEAD = HZ / 2; // The foot spot (where the rack goes) and the head string (the break line).
  const GRAV = 9.81;
  const MU_SLIDE = 0.2, MU_ROLL = 0.018, SPIN_DROP = 26; // Cloth: sliding friction, rolling drag, side spin dying away (rad/s each second).
  const E_BALL = 0.95, MU_BALL = 0.06; // Ball on ball: bounce and friction.
  const MU_RAIL = 0.18, RAIL_SIN = 0.25; // The cushion nose hits a ball a little above its middle.
  const MAX_SPEED = 8; // m/s: a hard break.

  // The cushions as straight pieces (noses and jaws), and the pockets as a point and a radius: a ball whose middle
  // gets that close to the point drops in.
  const SEGS = [], POCKETS = [], JAWS = {};
  (() => {
    const seg = (ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az; SEGS.push({ ax, az, dx, dz, l2: dx * dx + dz * dz }); };
    const a = CORNER / Math.SQRT2, depth = 0.075, throat = CORNER / 2 - 0.005;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      // Corner pocket: the mouth faces the middle of the table, with jaws that close in a little.
      const mx = sx * (HX - a / 2), mz = sz * (HZ - a / 2), ax = sx / Math.SQRT2, az = sz / Math.SQRT2, px = sx / Math.SQRT2, pz = -sz / Math.SQRT2;
      const t1 = [sx * HX, sz * (HZ - a)], t2 = [sx * (HX - a), sz * HZ];
      // t1 is on the long rail. Its side of the mouth is +p or -p depending on the corner.
      const s1 = Math.sign((t1[0] - mx) * px + (t1[1] - mz) * pz);
      const e1 = [mx + ax * depth + px * throat * s1, mz + az * depth + pz * throat * s1], e2 = [mx + ax * depth - px * throat * s1, mz + az * depth - pz * throat * s1];
      seg(t1[0], t1[1], e1[0], e1[1]); seg(t2[0], t2[1], e2[0], e2[1]);
      JAWS['c' + sx + sz] = { long: [t1, e1], short: [t2, e2] };
      POCKETS.push({ x: mx + ax * 0.06, z: mz + az * 0.06, r: 0.04, corner: true, sx, sz, mx, mz, ax, az, hole: 0.067 });
    }
    for (const sx of [-1, 1]) {
      // Side pocket: the jaws close in a little, so a ball that comes in at a flat angle hits the far jaw.
      for (const sz of [-1, 1]) { seg(sx * HX, sz * SIDE / 2, sx * (HX + 0.05), sz * (SIDE / 2 - 0.012)); JAWS['s' + sx + sz] = [[sx * HX, sz * SIDE / 2], [sx * (HX + 0.05), sz * (SIDE / 2 - 0.012)]]; }
      POCKETS.push({ x: sx * (HX + 0.04), z: 0, r: 0.042, corner: false, sx, sz: 0, mx: sx * HX, mz: 0, ax: sx, az: 0, hole: 0.065 });
      // The long rails, in two halves round the side pocket.
      for (const sz of [-1, 1]) seg(sx * HX, sz * SIDE / 2, sx * HX, sz * (HZ - a));
    }
    for (const sz of [-1, 1]) seg(-HX + a, sz * HZ, HX - a, sz * HZ); // The short rails.
  })();

  /* ---------- Ball physics ---------- */
  // A ball: { n (number, 0 = the white), x, z, vx, vz, wx, wy, wz (spin, rad/s), on (still on the table), mv (moving) }.
  // A shot record keeps what the rules need: the first ball the white touched, and the balls that dropped, in order.
  const newRec = () => ({ first: -1, pots: [], rails: 0, after: false, hits: 0, ev: null });

  // The cloth: a sliding ball's contact point rubs the cloth, which slows the ball and turns its spin toward rolling.
  function cloth(b, dt) {
    let ux = b.vx + R * b.wz, uz = b.vz - R * b.wx;
    const u = Math.hypot(ux, uz);
    let rest = dt;
    if (u > 1e-4) {
      const dec = MU_SLIDE * GRAV, need = u / (3.5 * dec), t = Math.min(dt, need);
      const ax = -dec * ux / u, az = -dec * uz / u;
      b.vx += ax * t; b.vz += az * t;
      b.wx -= 2.5 / R * az * t; b.wz += 2.5 / R * ax * t;
      rest = dt - t;
      if (need > dt) rest = 0;
    }
    if (rest > 0) {
      // Rolling: the spin matches the speed, and the cloth slowly takes the speed away.
      const v = Math.hypot(b.vx, b.vz);
      if (v > 0) { const k = Math.max(0, v - MU_ROLL * GRAV * rest) / v; b.vx *= k; b.vz *= k; }
      b.wx = b.vz / R; b.wz = -b.vx / R;
    }
    if (b.wy) { const s = Math.sign(b.wy), d = SPIN_DROP * dt; b.wy = Math.abs(b.wy) <= d ? 0 : b.wy - s * d; }
  }

  // Two balls touching: put them back to the moment they met, then bounce them.
  function hitBalls(a, b, dt, rec) {
    let px = b.x - a.x, pz = b.z - a.z;
    const rvx = b.vx - a.vx, rvz = b.vz - a.vz, rv2 = rvx * rvx + rvz * rvz, pr = px * rvx + pz * rvz;
    let back = 0;
    if (rv2 > 1e-12) {
      const disc = pr * pr - rv2 * (px * px + pz * pz - 4 * R * R);
      if (disc >= 0) back = clamp((pr + Math.sqrt(disc)) / rv2, 0, dt);
    }
    a.x -= a.vx * back; a.z -= a.vz * back; b.x -= b.vx * back; b.z -= b.vz * back;
    px = b.x - a.x; pz = b.z - a.z;
    let d = Math.hypot(px, pz);
    if (d < 1e-9) { px = 1; pz = 0; d = 1; }
    const nx = px / d, nz = pz / d;
    const vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    if (vn > 0) {
      const jn = (1 + E_BALL) * vn / 2;
      // How the touching surfaces slide past each other (spin counts too).
      const sx = a.wx + b.wx, sy = a.wy + b.wy, sz = a.wz + b.wz;
      let tx = a.vx - b.vx + R * (sy * nz) - vn * nx, ty = R * (sz * nx - sx * nz), tz = a.vz - b.vz - R * (sy * nx) - vn * nz;
      const tl = Math.hypot(tx, ty, tz);
      const jt = tl > 1e-9 ? Math.min(MU_BALL * jn, tl / 7) / tl : 0;
      const Jx = -jn * nx - jt * tx, Jy = -jt * ty, Jz = -jn * nz - jt * tz; // The push on ball a.
      a.vx += Jx; a.vz += Jz; b.vx -= Jx; b.vz -= Jz;
      const k = 2.5 / R, wx = k * (-nz * Jy), wy = k * (nz * Jx - nx * Jz), wz = k * (nx * Jy);
      a.wx += wx; a.wy += wy; a.wz += wz; b.wx += wx; b.wy += wy; b.wz += wz;
      a.mv = b.mv = true;
      if (rec) {
        if (rec.first < 0 && (a.n === 0 || b.n === 0)) rec.first = a.n === 0 ? b.n : a.n;
        rec.hits++;
        if (rec.ev) rec.ev.push({ k: 'ball', v: vn, x: a.x + nx * R, z: a.z + nz * R });
      }
    }
    a.x += a.vx * back; a.z += a.vz * back; b.x += b.vx * back; b.z += b.vz * back;
    // Never leave them overlapping.
    px = b.x - a.x; pz = b.z - a.z; d = Math.hypot(px, pz);
    if (d < 2 * R && d > 1e-9) { const push = (2 * R - d) / 2 + 1e-7; a.x -= px / d * push; a.z -= pz / d * push; b.x += px / d * push; b.z += pz / d * push; }
  }

  // A ball against a cushion or a jaw. q is the nearest point of the cushion, n points from it into the table.
  function hitRail(b, qx, qz, rec) {
    let nx = b.x - qx, nz = b.z - qz;
    const d = Math.hypot(nx, nz);
    if (d < 1e-9) return;
    nx /= d; nz /= d;
    b.x = qx + nx * (R + 1e-7); b.z = qz + nz * (R + 1e-7);
    const vn = b.vx * nx + b.vz * nz;
    if (vn >= 0) return;
    const e = clamp(0.86 - 0.035 * -vn, 0.62, 0.86), jn = (1 + e) * -vn;
    // Where the nose touches the ball: toward the cushion and a little above the middle.
    const cs = Math.sqrt(1 - RAIL_SIN * RAIL_SIN), rx = -nx * cs * R, ry = RAIL_SIN * R, rz = -nz * cs * R;
    // How the ball's surface slides past the nose there.
    let ux = b.vx + (b.wy * rz - b.wz * ry), uy = b.wz * rx - b.wx * rz, uz = b.vz + (b.wx * ry - b.wy * rx);
    const rl = R, ur = (ux * rx + uy * ry + uz * rz) / (rl * rl);
    ux -= ur * rx; uy -= ur * ry; uz -= ur * rz;
    const ul = Math.hypot(ux, uy, uz), jt = ul > 1e-9 ? Math.min(MU_RAIL * jn, ul / 3.5) / ul : 0;
    const Jx = jn * nx - jt * ux, Jy = -jt * uy, Jz = jn * nz - jt * uz;
    b.vx += Jx; b.vz += Jz;
    const k = 2.5 / (R * R);
    b.wx += k * (ry * Jz - rz * Jy); b.wy += k * (rz * Jx - rx * Jz); b.wz += k * (rx * Jy - ry * Jx);
    if (rec) {
      rec.rails++;
      if (rec.first >= 0) rec.after = true;
      if (rec.ev) rec.ev.push({ k: 'rail', v: -vn, x: qx, z: qz, n: b.n });
    }
  }

  function potBall(b, p, rec) {
    b.on = false; b.mv = false; b.pk = p;
    if (rec) { rec.pots.push(b.n); if (rec.ev) rec.ev.push({ k: 'pot', b, p, v: Math.hypot(b.vx, b.vz) }); }
  }

  const EDGE_X = HX - R - 0.004, EDGE_Z = HZ - R - 0.004;
  function substep(B, dt, rec) {
    for (const b of B) if (b.on && b.mv) { cloth(b, dt); b.x += b.vx * dt; b.z += b.vz * dt; if (b.spin) { b.spin[0] += b.wx * dt; b.spin[1] += b.wy * dt; b.spin[2] += b.wz * dt; } }
    for (let i = 0; i < B.length; i++) {
      const a = B[i]; if (!a.on) continue;
      for (let j = i + 1; j < B.length; j++) {
        const b = B[j]; if (!b.on || !(a.mv || b.mv)) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        if (dx * dx + dz * dz < 4 * R * R) hitBalls(a, b, dt, rec);
      }
    }
    for (const b of B) {
      if (!b.on || !b.mv) continue;
      if (Math.abs(b.x) > EDGE_X || Math.abs(b.z) > EDGE_Z) {
        for (const s of SEGS) {
          let t = ((b.x - s.ax) * s.dx + (b.z - s.az) * s.dz) / s.l2;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const qx = s.ax + s.dx * t, qz = s.az + s.dz * t, ex = b.x - qx, ez = b.z - qz;
          if (ex * ex + ez * ez < R * R) hitRail(b, qx, qz, rec);
        }
        for (let p = 0; p < POCKETS.length; p++) {
          const P = POCKETS[p], dx = b.x - P.x, dz = b.z - P.z;
          if (dx * dx + dz * dz < P.r * P.r) { potBall(b, p, rec); break; }
        }
        // A ball that somehow got past the jaws goes into the nearest pocket.
        if (b.on && (Math.abs(b.x) > HX + 0.07 || Math.abs(b.z) > HZ + 0.07)) {
          let best = 0, bd = 1e9;
          POCKETS.forEach((P, p) => { const d = Math.hypot(b.x - P.x, b.z - P.z); if (d < bd) { bd = d; best = p; } });
          potBall(b, best, rec);
        }
      }
      if (b.on) {
        const v2 = b.vx * b.vx + b.vz * b.vz, ux = b.vx + R * b.wz, uz = b.vz - R * b.wx;
        if (v2 < 2.5e-5 && ux * ux + uz * uz < 1e-4) { b.vx = b.vz = b.wx = b.wy = b.wz = 0; b.mv = false; }
      }
    }
  }
  // Moves everything on by h seconds, in steps small enough that a fast ball moves less than a sixth of its width.
  const STEP = 1 / 240;
  function step(B, h, rec) {
    let vmax = 0;
    for (const b of B) if (b.on && b.mv) { const v = Math.hypot(b.vx, b.vz); if (v > vmax) vmax = v; }
    const n = Math.max(1, Math.ceil(vmax * h / (0.16 * R)));
    for (let i = 0; i < n; i++) substep(B, h / n, rec);
  }
  const moving = (B) => B.some((b) => b.on && b.mv);

  // Hitting the white ball. a is the aim (0 = toward the far end... see dir()), speed in m/s,
  // sx and sy are where the cue tip hits the white, from -0.5 to 0.5 of the radius: sx right, sy up.
  const dir = (a) => [Math.sin(a), -Math.cos(a)]; // a = 0 aims at the rack end (-z), and a grows toward +x.
  function strike(cue, a, speed, sx, sy) {
    const [dx, dz] = dir(a);
    cue.vx = dx * speed; cue.vz = dz * speed;
    const k = 2.5 * speed / R;
    cue.wx = k * sy * dz; cue.wy = k * sx; cue.wz = -k * sy * dx;
    cue.mv = true;
  }
  const copyBalls = (B) => B.map((b) => ({ n: b.n, x: b.x, z: b.z, vx: b.vx, vz: b.vz, wx: b.wx, wy: b.wy, wz: b.wz, on: b.on, mv: b.mv, pk: b.pk }));
  // Plays a shot out in the head: returns the record and where the balls stop.
  function simulate(B0, shot) {
    const B = copyBalls(B0), rec = newRec();
    strike(B[0], shot.a, shot.speed, shot.sx || 0, shot.sy || 0);
    for (let t = 0; t < 30 && moving(B); t += STEP) step(B, STEP, rec);
    return { rec, B };
  }

  /* ---------- Racking ---------- */
  const SOLID = (n) => n >= 1 && n <= 7, STRIPE = (n) => n >= 9;
  const inGroup = (n, g) => (g === 'solid' ? SOLID(n) : g === 'stripe' ? STRIPE(n) : false);
  function rackBalls(rnd = Math.random) {
    // The 8 goes in the middle, a solid and a stripe in the two back corners, the rest anywhere.
    const rest = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15];
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    const s = rest.find(SOLID), t = rest.find(STRIPE);
    const others = rest.filter((n) => n !== s && n !== t);
    const order = [];
    let k = 0;
    for (let row = 0; row < 5; row++) for (let j = 0; j <= row; j++) {
      if (row === 2 && j === 1) order.push(8);
      else if (row === 4 && j === 0) order.push(rnd() < 0.5 ? s : t);
      else if (row === 4 && j === 4) order.push(order[order.length - 4] === s ? t : s);
      else order.push(others[k++]);
    }
    // Fix the back corners: the one placed at j=0 decides the other.
    const back0 = order[10];
    order[14] = back0 === s ? t : s;
    const B = [{ n: 0, x: 0, z: HEAD + 0.06, vx: 0, vz: 0, wx: 0, wy: 0, wz: 0, on: true, mv: false }];
    let i = 0;
    const gap = 0.00012;
    for (let row = 0; row < 5; row++) for (let j = 0; j <= row; j++) {
      const n = order[i++];
      const x = (j - row / 2) * (2 * R + gap) + (rnd() - 0.5) * 0.0002, z = FOOT - row * (2 * R + gap) * Math.sqrt(3) / 2 + (rnd() - 0.5) * 0.0002;
      B[n] = { n, x, z, vx: 0, vz: 0, wx: 0, wy: 0, wz: 0, on: true, mv: false };
    }
    return B;
  }

  /* ---------- The rules of 8-ball ---------- */
  // What a shot means for the shooter. pl = { group }, open = no groups yet, brk = this was the break.
  // Returns { foul, why, win, lose, keep (shoots again), group (newly given), own (own balls potted) }.
  function judgeShot(rec, B, pl, open, brk) {
    const pots = rec.pots, cueIn = pots.includes(0), eightIn = pots.includes(8);
    const r = { foul: false, why: '', win: false, lose: false, keep: false, group: null, own: 0, eightBreak: false };
    let group = pl.group;
    const groupLeftBefore = group ? B.filter((b) => inGroup(b.n, group) && (b.on || pots.includes(b.n))).length : 7;
    if (cueIn) { r.foul = true; r.why = 'The white went in'; }
    else if (rec.first < 0) { r.foul = true; r.why = 'No ball was hit'; }
    else if (!open && group && groupLeftBefore > 0 && !inGroup(rec.first, group)) { r.foul = true; r.why = rec.first === 8 ? 'The 8 was hit first' : 'The wrong ball was hit first'; }
    else if (!open && group && groupLeftBefore === 0 && rec.first !== 8) { r.foul = true; r.why = 'The 8 has to be hit first'; }
    else if (open && !brk && rec.first === 8) { r.foul = true; r.why = 'The 8 was hit first'; }
    else if (!brk && !pots.length && !rec.after) { r.foul = true; r.why = 'No ball hit a cushion'; }
    if (eightIn) {
      if (brk) { r.eightBreak = true; } // On the break the 8 just goes back on its spot.
      else if (!open && group && groupLeftBefore === 0 && !r.foul) { r.win = true; return r; }
      else { r.lose = true; r.why = groupLeftBefore > 0 || open ? 'The 8 went in too early' : 'The 8 went in on a foul'; return r; }
    }
    const objPots = pots.filter((n) => n !== 0 && n !== 8);
    if (open && !brk && !r.foul && objPots.length) { group = SOLID(objPots[0]) ? 'solid' : 'stripe'; r.group = group; }
    if (group && !(open && brk)) r.own = objPots.filter((n) => inGroup(n, group)).length;
    r.keep = !r.foul && (brk ? objPots.length > 0 || r.eightBreak : r.own > 0);
    return r;
  }

  /* ---------- The computer player ---------- */
  // Where the computer aims for each pocket: a little inside the mouth.
  const AIMS = POCKETS.map((P) => (P.corner ? { x: P.mx + P.ax * 0.02, z: P.mz + P.az * 0.02 } : { x: P.mx + P.ax * 0.015, z: 0 }));
  // Is the straight line from (x0, z0) to (x1, z1) clear of every ball except the ones in skip?
  function clear(B, x0, z0, x1, z1, skip, room = 2 * R) {
    const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1e-9;
    for (const b of B) {
      if (!b.on || skip.includes(b.n)) continue;
      let t = ((b.x - x0) * dx + (b.z - z0) * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = b.x - (x0 + dx * t), ez = b.z - (z0 + dz * t);
      if (ex * ex + ez * ez < room * room * 0.98) return false;
    }
    return true;
  }
  // Every pot the white could go for from where it is: target ball, pocket, the aim and how hard the cut is.
  function pots(B, cx, cz, targets) {
    const out = [];
    for (const n of targets) {
      const b = B[n]; if (!b || !b.on) continue;
      POCKETS.forEach((P, p) => {
        const A = AIMS[p], ex = A.x - b.x, ez = A.z - b.z, d2 = Math.hypot(ex, ez), ux = ex / d2, uz = ez / d2;
        if (!P.corner && Math.abs(ux) < 0.45) return; // Too flat into a side pocket: it would hit the jaw.
        if (P.corner && ux * P.ax + uz * P.az < 0.35) return; // Along the rail into a corner from the far side: no.
        const gx = b.x - ux * 2 * R, gz = b.z - uz * 2 * R;
        if (Math.abs(gx) > HX - R + 0.002 || Math.abs(gz) > HZ - R + 0.002) return;
        const fx = gx - cx, fz = gz - cz, d1 = Math.hypot(fx, fz);
        if (d1 < 1e-6) return;
        const cut = (fx * ux + fz * uz) / d1;
        if (cut < 0.2) return;
        if (!clear(B, cx, cz, gx, gz, [0, n])) return;
        if (!clear(B, b.x, b.z, A.x, A.z, [0, n])) return;
        const a = Math.atan2(fx, -fz);
        // Easy shots: straight, short, and the ball close to the pocket.
        const ease = cut * cut / (0.35 + d1 * 0.5 + d2 * (P.corner ? 1 : 1.3));
        out.push({ n, p, a, d1, d2, cut, ease });
      });
    }
    return out.sort((x, y) => y.ease - x.ease);
  }
  // How fast the white has to go so the object ball gets to the pocket with a little to spare.
  function speedFor(c) {
    const roll = MU_ROLL * GRAV * 1.6;
    const vObj = Math.sqrt(2 * roll * c.d2 + 0.25);
    const vHit = vObj / (0.95 * Math.max(c.cut, 0.25));
    return clamp(Math.sqrt(vHit * vHit + 2 * roll * 1.4 * c.d1), 0.6, 6.5);
  }
  const LEVELS = [
    { name: 'EASY', noise: 0.045, speedNoise: 0.2, tries: 2, spins: [0], speeds: [1.25], pick: 3, leave: 0, think: 0.8 },
    { name: 'MEDIUM', noise: 0.011, speedNoise: 0.08, tries: 4, spins: [0, -0.3], speeds: [1, 1.4], pick: 1, leave: 2, think: 1.0 },
    { name: 'HARD', noise: 0.0035, speedNoise: 0.04, tries: 6, spins: [0, 0.3, -0.35], speeds: [0.9, 1.25, 1.7], pick: 1, leave: 6, think: 1.1 },
  ];
  // The computer thinks over a few frames (a generator), so a slow phone doesn't freeze while it tries shots.
  // ctx: { B, pl, opp, open, brk, inHand, level }. Ends with ctx.plan = { a, speed, sx, sy, place? }.
  function* think(S) {
    const L = LEVELS[S.level], B = S.B, pl = S.pl;
    const groupLeft = (g) => B.filter((b) => b.on && inGroup(b.n, g)).length;
    const targets = () => {
      if (S.open) return [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15];
      return groupLeft(pl.group) ? B.filter((b) => b.on && inGroup(b.n, pl.group)).map((b) => b.n) : [8];
    };
    if (S.brk) {
      const c = B[0], apex = B.find((b) => b.n !== 0 && b.on && b.z === Math.max(...B.filter((q) => q.n && q.on).map((q) => q.z)));
      S.plan = { a: Math.atan2(apex.x - c.x, -(apex.z - c.z)) + (Math.random() - 0.5) * L.noise, speed: 7.2 + Math.random() * 0.6, sx: 0, sy: 0 };
      return;
    }
    // Rates where the balls ended up: a win, a loss, a foul, or how many easy pots the shooter has next.
    const value = (res) => {
      const j = judgeShot(res.rec, B, pl, S.open, false);
      if (j.win) return 1000;
      if (j.lose) return -1000;
      if (j.foul) return -60;
      const c = res.B[0];
      if (j.keep) {
        let v = 100 + 10 * j.own;
        if (L.leave) {
          const g = j.group || pl.group, next = S.open && !g ? targets() : res.B.filter((b) => b.on && inGroup(b.n, g)).map((b) => b.n);
          const t = next.length ? next : [8];
          const ps = pots(res.B, c.x, c.z, t);
          v += Math.min(4, ps.length) * L.leave + (ps[0] ? ps[0].ease * L.leave * 3 : 0);
        }
        return v;
      }
      // No pot: leave the other player nothing easy.
      if (L.leave) {
        const og = S.opp.group, ot = S.open || !og ? targets() : res.B.filter((b) => b.on && inGroup(b.n, og)).map((b) => b.n);
        const ps = pots(res.B, c.x, c.z, ot.length ? ot : [8]);
        return 5 - Math.min(4, ps.length) * L.leave * 0.5 - (ps[0] ? ps[0].ease * L.leave : 0);
      }
      return 0;
    };
    // Ball in hand: try putting the white behind the easiest pots.
    let starts = [{ x: B[0].x, z: B[0].z }];
    if (S.inHand) {
      starts = [];
      for (const n of targets()) {
        const b = B[n];
        POCKETS.forEach((P, p) => {
          const A = AIMS[p], ex = A.x - b.x, ez = A.z - b.z, d = Math.hypot(ex, ez);
          for (const back of [0.22, 0.4]) {
            const x = b.x - ex / d * (2 * R + back), z = b.z - ez / d * (2 * R + back);
            if (S.kitchen && z < HEAD) continue;
            if (okSpot(B, x, z)) starts.push({ x, z });
          }
        });
      }
      if (!starts.length) starts.push(freeSpot(B, 0, HEAD + 0.2));
      starts.sort(() => Math.random() - 0.5);
      starts = starts.slice(0, 8);
    }
    let best = null;
    for (const st of starts) {
      const B2 = copyBalls(B); B2[0].x = st.x; B2[0].z = st.z; B2[0].on = true;
      const cands = pots(B2, st.x, st.z, targets()).slice(0, S.inHand ? 2 : L.tries);
      for (const c of cands) {
        for (const sp of L.speeds) for (const sy of L.spins) {
          const shot = { a: c.a, speed: clamp(speedFor(c) * sp, 0.5, 7), sx: 0, sy };
          const res = simulate(B2, shot);
          const v = value(res) + c.ease * 20 + (Math.random() * (L.pick > 1 ? 60 : 4));
          if (!best || v > best.v) best = { v, shot, place: S.inHand ? st : null };
          yield;
        }
      }
    }
    if (!best || best.v < 50) {
      // Nothing to pot: hit one of its own balls full on, gently, and look for one that isn't a foul.
      const c = B[0];
      const own = targets().map((n) => B[n]).filter((b) => b && b.on);
      for (const st of S.inHand && !best ? [freeSpot(B, 0, HEAD + 0.25)] : [{ x: c.x, z: c.z }]) {
        const B2 = copyBalls(B); B2[0].x = st.x; B2[0].z = st.z; B2[0].on = true;
        const tries = [];
        for (const b of own) if (clear(B2, st.x, st.z, b.x, b.z, [0, b.n])) for (const sp of [1.2, 2.2, 3.2]) tries.push({ a: Math.atan2(b.x - st.x, -(b.z - st.z)), speed: sp, sx: 0, sy: 0 });
        for (let i = 0; i < 14; i++) tries.push({ a: Math.random() * TAU, speed: 1.5 + Math.random() * 3, sx: 0, sy: 0 });
        for (const shot of tries.slice(0, 22)) {
          const res = simulate(B2, shot), v = value(res) - 10 + Math.random() * 2;
          if (!best || v > best.v) best = { v, shot, place: S.inHand ? st : null };
          yield;
        }
      }
    }
    const s = best.shot;
    S.plan = {
      a: s.a + (Math.random() + Math.random() - 1) * L.noise,
      speed: clamp(s.speed * (1 + (Math.random() + Math.random() - 1) * L.speedNoise), 0.4, 7.5), sx: s.sx, sy: s.sy, place: best.place,
    };
  }
  // Can the white go here? On the cloth and not touching another ball.
  function okSpot(B, x, z, skip = 0) {
    if (Math.abs(x) > HX - R - 0.002 || Math.abs(z) > HZ - R - 0.002) return false;
    for (const b of B) if (b.on && b.n !== skip && Math.hypot(b.x - x, b.z - z) < 2 * R + 0.002) return false;
    return true;
  }
  // The nearest place to (x, z) where the white can go.
  function freeSpot(B, x, z, kitchen = false) {
    const zmin = kitchen ? HEAD + 0.001 : -HZ;
    const fit = (px, pz) => okSpot(B, clamp(px, -HX + R + 0.003, HX - R - 0.003), clamp(pz, Math.max(zmin, -HZ + R + 0.003), HZ - R - 0.003));
    const cl = (px, pz) => ({ x: clamp(px, -HX + R + 0.003, HX - R - 0.003), z: clamp(pz, Math.max(zmin, -HZ + R + 0.003), HZ - R - 0.003) });
    if (fit(x, z)) return cl(x, z);
    for (let r = 0.01; r < 2.5; r += 0.01) for (let k = 0; k < 24; k++) {
      const a = k / 24 * TAU, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (fit(px, pz)) return cl(px, pz);
    }
    return cl(x, z);
  }

  // For testing in the browser console or a test script.
  const PHYS = { R, HX, HZ, SEGS, POCKETS, step, simulate, strike, rackBalls, judgeShot, pots, think, newRec, copyBalls, moving, STEP, okSpot, freeSpot, dir };

  if (window.POOL_NO_3D) window.POOL_PHYS = PHYS;
  /* ---------- Sounds ---------- */
  // Short bursts of filtered noise sound much more like real balls than beeps: a sharp click for balls,
  // a soft thud for cushions, a deep knock and a rattle for the pockets.
  const sfx = Arcade.sfx;
  let noiseBuf = null, soundsThisFrame = 0;
  function noise(freq, q, dur, vol, type = 'bandpass') {
    if (!sfx.on || !sfx.ac || vol < 0.003 || soundsThisFrame > 6) return;
    soundsThisFrame++;
    try {
      const ac = sfx.ac, t = ac.currentTime;
      if (!noiseBuf) {
        noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.3), ac.sampleRate);
        const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
      g.gain.setValueAtTime(Math.min(vol, 0.5), t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t, Math.random() * 0.2); s.stop(t + dur + 0.02);
    } catch (e) {}
  }
  const snd = {
    ball(v) { noise(3200 + Math.random() * 900, 9, 0.05, 0.08 + v * 0.08); sfx.tone(2600 + Math.random() * 400, 0.025, 'sine', Math.min(0.06, 0.01 + v * 0.012)); },
    rail(v) { noise(260, 1.2, 0.09, Math.min(0.35, v * 0.1), 'lowpass'); },
    cue(p) { noise(1700, 4, 0.04, 0.12 + p * 0.25); sfx.tone(420, 0.05, 'triangle', 0.03 + p * 0.04); },
    pot() { noise(140, 1.5, 0.22, 0.4, 'lowpass'); setTimeout(() => { noise(900, 3, 0.06, 0.07); noise(700, 3, 0.05, 0.05); }, 110); },
    chalk() { noise(5000, 0.7, 0.12, 0.04, 'highpass'); },
  };

  /* ---------- Ball colours ---------- */
  const COLS = ['#f6f2e6', '#f4c20d', '#1e4fc2', '#d32a1e', '#5a2a8e', '#f07a12', '#11804a', '#8b1f1f', '#121212', '#f4c20d', '#1e4fc2', '#d32a1e', '#5a2a8e', '#f07a12', '#11804a', '#8b1f1f'];
  const LEVEL_MULT = [1, 2, 3];
  const MODES = ['cpu', 'two', 'practice'];
  // Power (0-1) to the white's speed in m/s. Most of the bar is for gentle and medium shots.
  const speedOf = (p) => 0.25 + (MAX_SPEED - 0.25) * Math.pow(p, 1.5);
  const powerOf = (v) => Math.pow(clamp((v - 0.25) / (MAX_SPEED - 0.25), 0, 1), 1 / 1.5);

  /* ---------- Screen layout ---------- */
  let UI, MENU_BTNS, ASK_BTNS;
  function place(r) {
    WIDE = r > 0;
    if (WIDE) { // A phone held sideways, r times as wide as it is high: the power bar on the right, all other buttons on the left.
      H = 360; W = Math.round(H * r);
      UI = {
        menu: { x: 27, y: 24, r: 16 },
        power: { x: W - 44, y: 74, w: 36, h: 252 },
        spin: { x: 37, y: 316, r: 25 },
        view: { x: 37, y: 224, r: 25 },
        zin: { x: 27, y: 96, r: 17 },
        zout: { x: 27, y: 142, r: 17 },
        fine: { x: W / 2 - 116, y: 328, w: 232, h: 28 },
        ok: { x: W - 80, y: 150, w: 72, h: 60 },
        pick: { x: W / 2 - 130, y: 180, r: 110 },
        rack: { x: 54, y: 8, w: 108, h: 32 },
        move: { x: W - 116, y: 8, w: 108, h: 32 },
      };
    } else {
      W = 400; H = 640;
      UI = {
        menu: { x: 200, y: 24, r: 16 },
        power: { x: 356, y: 120, w: 36, h: 380 },
        spin: { x: 40, y: 598, r: 25 },
        view: { x: W - 40, y: 598, r: 25 },
        zin: { x: 28, y: 286, r: 17 },
        zout: { x: 28, y: 334, r: 17 },
        fine: { x: 84, y: 580, w: 232, h: 36 },
        ok: { x: 130, y: 578, w: 140, h: 42 },
        pick: { x: 200, y: 300, r: 104 },
        rack: { x: 8, y: 8, w: 108, h: 32 },
        move: { x: 284, y: 8, w: 108, h: 32 },
      };
    }
    // The menu's buttons: under the title, or right of it. The two of "Leave this game?" are in the middle of the picture.
    const x = WIDE ? W - 366 : 30, y = WIDE ? 74 : 292, gap = WIDE ? 80 : 92;
    MENU_BTNS = [
      { x, y, w: 104, h: 48, mode: 'cpu', level: 0, label: 'EASY' },
      { x: x + 118, y, w: 104, h: 48, mode: 'cpu', level: 1, label: 'MEDIUM' },
      { x: x + 236, y, w: 104, h: 48, mode: 'cpu', level: 2, label: 'HARD' },
      { x, y: y + gap, w: 340, h: 52, mode: 'two', level: 1, label: '2 PLAYERS', sub: 'TAKE TURNS ON ONE DEVICE' },
      { x, y: y + gap + 68, w: 340, h: 52, mode: 'practice', level: 1, label: 'PRACTICE', sub: 'NO RULES, JUST SHOTS' },
    ];
    ASK_BTNS = [{ x: W / 2 - 130, y: H / 2 + 10, w: 120, h: 44, yes: true, label: 'YES' }, { x: W / 2 + 10, y: H / 2 + 10, w: 120, h: 44, yes: false, label: 'NO' }];
  }
  place(0);
  const inBox = (p, b, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;
  const inCircle = (p, c, pad = 0) => Math.hypot(p.x - c.x, p.y - c.y) <= c.r + pad;

  let last = null;
  const readLast = () => { last = null; try { const v = Arcade.store.get('poolmode'); if (v !== null && MODES[Math.floor(v / 10)]) last = { mode: MODES[Math.floor(v / 10)], level: clamp(v % 10, 0, 2) }; } catch (e) {} };
  readLast();
  Arcade.on('own', readLast); // After Jurtu's practice round (js/practice.js), which plays in PRACTICE: back to the mode from before.

  /* ---------- The game ---------- */
  const game = {
    W, H, color: 'var(--lime)', title: 'Pool', label: 'Points', quietScore: true,
    ownQuality: 1, lowest: false, // The shell leaves the picture quality to this game (see quality()); lowest: it can't go lighter.
    hint: 'Drag on the table to aim, then pull the power bar down and let go. The cue ball button adds spin. Or <kbd>←</kbd><kbd>→</kbd> aim (<kbd>Shift</kbd> for fine), hold <kbd>Space</kbd> for power, <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> spin, <kbd>V</kbd> view, <kbd>M</kbd> menu (there <kbd>1</kbd> to <kbd>5</kbd> pick a mode). Camera: drag up or down to tilt, <kbd>+</kbd><kbd>−</kbd> or the mouse wheel to zoom, <kbd>Q</kbd><kbd>E</kbd> to tilt. <kbd>P</kbd> to pause',
    // Shown at game over where the top 10 would be, when there is no score to save (a 2 player game).
    noScore: ['2 players', 'Points only count in games against the computer.'],
    // The phone was turned: a new layout. draw() gives the camera its new shape. A pull on the power bar is put down, because the bar moves.
    wide(r) { place(r); this.W = W; this.H = H; this.cancel(); },
    // Closing the game gives the 3D picture's memory back (see Arcade.free3d). draw() builds it again next time.
    stop() { lastQ = null; if (G) { if (Arcade.free3d) Arcade.free3d(G.r); G = null; } },
    reset() {
      if (failed && !T) load3d();
      this.t = 0; this.keys = {}; this.drag = null; this.spinOpen = false; this.ask = false; this.fast = false;
      this.view = this.view || '3d'; this.cam = null; this.lookYaw = 0;
      if (this.camZoom === undefined) { this.camZoom = 1; this.camTilt = 0.21; } // Your own camera height and zoom, kept between games.
      this.ending = null; this.charge = null;
      this.aim = { a: 0, p: 0, sx: 0, sy: 0 };
      if (last) this.begin(last.mode, last.level); else this.toMenu();
    },
    toMenu() {
      if (this.ending) { this.ask = false; this.finishNow(); return; } // The game is over already: show the result, so the points are saved.
      this.phase = 'menu'; this.mode = null; this.ask = false; this.spinOpen = false; this.points = 0; setScore(0);
      this.B = this.rack();
      this.cam = null;
    },
    rack() {
      const B = rackBalls();
      for (const b of B) b.spin = [0, 0, 0];
      if (G) for (const v of G.balls) { v.fall = null; v.m.visible = true; }
      return B;
    },
    begin(mode, level) {
      last = { mode, level };
      Arcade.store.set('poolmode', MODES.indexOf(mode) * 10 + level);
      this.mode = mode; this.level = level; this.ask = false; this.spinOpen = false;
      this.players = mode === 'cpu' ? [{ name: 'YOU', group: null }, { name: 'COMPUTER', group: null, cpu: true }]
        : mode === 'two' ? [{ name: 'PLAYER 1', group: null }, { name: 'PLAYER 2', group: null }] : [{ name: 'YOU', group: null }];
      this.B = this.rack();
      this.turn = 0; this.open = true; this.brk = mode !== 'practice'; this.inHand = false; this.kitchen = false;
      this.points = 0; this.turns = 0; this.run = 0; this.ending = null; setScore(0);
      this.aim = { a: 0, p: 0, sx: 0, sy: 0 };
      this.cam = null;
      this.startTurn(true);
    },
    pl() { return this.players[this.turn]; },
    cpuTurn() { return (this.mode === 'cpu' && this.pl().cpu) || (this.auto && this.mode !== 'practice'); }, // auto: the computer plays both sides (for tests).
    // The balls the player whose turn it is should go for.
    targets(pl = this.pl()) {
      if (this.mode === 'practice' || this.open || !pl.group) return this.B.filter((b) => b.on && b.n && b.n !== 8).map((b) => b.n);
      const left = this.B.filter((b) => b.on && inGroup(b.n, pl.group)).map((b) => b.n);
      return left.length ? left : [8];
    },
    // Before every shot. again: the same player shoots again, so the balls potted in this turn (run) keep counting.
    startTurn(first, again) {
      const pl = this.pl();
      this.aim.p = 0; this.aim.sx = 0; this.aim.sy = 0; this.charge = null; this.drag = null; this.fast = false; if (!again) this.run = 0;
      // The computer starts from its easiest pot (or the nearest ball). A player's cue stays where it was:
      // the game never aims for you (Oliver: it made the game too easy).
      const c = this.B[0];
      if (!this.brk && this.cpuTurn()) {
        const best = pots(this.B, c.x, c.z, this.targets())[0];
        if (best) this.aim.a = best.a;
        else {
          const t = this.targets().map((n) => this.B[n]).filter((b) => b && b.on).sort((p, q) => Math.hypot(p.x - c.x, p.z - c.z) - Math.hypot(q.x - c.x, q.z - c.z))[0];
          if (t) this.aim.a = Math.atan2(t.x - c.x, -(t.z - c.z));
        }
      } else if (this.brk) this.aim.a = (Math.random() - 0.5) * 0.02;
      if (this.mode === 'cpu' && !pl.cpu) this.turns++; // Counts shots: potting and shooting again is one more.
      if (this.cpuTurn()) {
        this.phase = 'think'; this.thinkT = 0;
        this.S = { B: this.B, pl, opp: this.players[1 - this.turn], open: this.open, brk: this.brk, inHand: this.inHand, kitchen: this.kitchen, level: this.level };
        this.gen = think(this.S);
      } else this.phase = this.inHand ? 'place' : 'aim';
      if (first) {
        if (this.mode === 'practice') Arcade.banner('PRACTICE', { sub: 'Pot any ball. No score.', color: '#b8e65c' });
        else Arcade.banner(this.mode === 'cpu' ? 'YOUR BREAK' : 'PLAYER 1 BREAKS', { sub: this.mode === 'cpu' ? 'vs ' + LEVELS[this.level].name.toLowerCase() + ' computer' : 'Smash the rack!', color: '#ffd56b' });
      }
    },
    // The white ball is shot.
    fire(a, p, sx, sy) {
      if (p < 0.02) return;
      this.shot = { a, speed: speedOf(p), p, sx, sy };
      this.phase = 'strike'; this.strikeT = 0; this.spinOpen = false; this.drag = null; this.charge = null;
    },
    hit() {
      const s = this.shot, c = this.B[0];
      strike(c, s.a, s.speed, s.sx, s.sy);
      this.rec = newRec(); this.rec.ev = [];
      this.rec.start = { x: c.x, z: c.z };
      this.phase = 'roll'; this.acc = 0; this.rollT = 0; this.camYaw = s.a; this.watchF = null; this.lookYaw = 0;
      snd.cue(s.p);
      if (G) G.chalk = 0.6;
    },
    after() {
      const B = this.B, rec = this.rec, cueIn = rec.pots.includes(0);
      if (this.mode === 'practice') {
        if (cueIn) { this.putBack(); this.inHand = true; Arcade.banner('SCRATCH', { sub: 'Put the white ball back', color: '#ff6b9a' }); } else this.inHand = false;
        if (rec.pots.some((n) => n)) this.pop('+' + rec.pots.filter((n) => n).length, '#b8e65c');
        if (!B.some((b) => b.on && b.n)) { this.B = this.rack(); this.inHand = false; Arcade.banner('TABLE CLEARED!', { sub: 'Here is a new rack', color: '#b8e65c', style: 'slam' }); }
        this.startTurn();
        return;
      }
      const pl = this.pl(), opp = this.players[1 - this.turn];
      const j = judgeShot(rec, B, pl, this.open, this.brk);
      const wasBreak = this.brk;
      this.brk = false;
      if (j.eightBreak) { const s = freeSpot(B, 0, FOOT); Object.assign(B[8], { on: true, mv: false, x: s.x, z: s.z, vx: 0, vz: 0 }); if (G) { G.balls[8].fall = null; G.balls[8].m.visible = true; } }
      if (j.win || j.lose) { this.end(j.win ? this.turn : 1 - this.turn, j); return; }
      if (j.group) {
        pl.group = j.group; opp.group = j.group === 'solid' ? 'stripe' : 'solid'; this.open = false;
        Arcade.banner(j.group === 'solid' ? 'SOLIDS' : 'STRIPES', { sub: (this.mode === 'cpu' ? (pl.cpu ? 'The computer has ' : 'You have ') : nice(pl.name) + ' has ') + (j.group === 'solid' ? 'balls 1 to 7' : 'balls 9 to 15'), color: '#ffd56b' });
      }
      if (this.mode === 'cpu' && !pl.cpu && j.own) {
        const pts = j.own * 10 * LEVEL_MULT[this.level];
        this.points += pts; setScore(this.points); this.pop('+' + pts, '#ffd56b');
        this.run += j.own; if (this.run >= 4) Arcade.stat('poolrun');
      }
      if (cueIn) this.putBack();
      if (j.foul) {
        Arcade.banner('FOUL', { sub: j.why + '. ' + (this.mode === 'cpu' ? (pl.cpu ? 'You get ball in hand' : 'Ball in hand for the computer') : 'Ball in hand for ' + nice(opp.name)), color: '#ff6b9a' });
        this.turn = 1 - this.turn; this.inHand = true; this.kitchen = false;
      } else if (j.keep) {
        this.inHand = false;
        if (!j.group && !wasBreak) this.pop(this.mode === 'cpu' && pl.cpu ? 'COMPUTER AGAIN' : 'GO AGAIN', '#b8e65c');
        if (wasBreak) Arcade.banner('NICE BREAK!', { sub: 'Shoot again. The table is open.', color: '#b8e65c' });
      } else {
        this.turn = 1 - this.turn; this.inHand = false;
        const np = this.pl();
        Arcade.banner(this.mode === 'cpu' ? (np.cpu ? "COMPUTER'S TURN" : 'YOUR TURN') : np.name + "'S TURN", { sub: wasBreak ? 'The table is open' : '', color: '#5ce1e6', hold: 650 });
      }
      this.startTurn(false, j.keep);
    },
    putBack() {
      const s = freeSpot(this.B, 0, HEAD + 0.2);
      Object.assign(this.B[0], { on: true, mv: false, x: s.x, z: s.z, vx: 0, vz: 0, wx: 0, wy: 0, wz: 0 });
      if (G) { G.balls[0].fall = null; G.balls[0].m.visible = true; }
    },
    end(winner, j) {
      const w = this.players[winner];
      this.phase = 'end'; this.endT = 2.2;
      let title, msg, score = null; // null: a 2 player game has no score to save or to challenge a friend with.
      if (this.mode === 'cpu') {
        const mult = LEVEL_MULT[this.level];
        if (!w.cpu) {
          const bonus = 100 * mult + Math.max(0, 15 - this.turns) * 10 * mult;
          this.points += bonus; setScore(this.points);
          Arcade.stat('poolwin'); if (this.level === 2) Arcade.stat('poolhard');
          title = 'YOU WIN!';
          msg = 'You beat the ' + LEVELS[this.level].name.toLowerCase() + ' computer in ' + this.turns + (this.turns === 1 ? ' shot' : ' shots') + '. Points: ' + this.points + '.';
          Arcade.banner('YOU WIN!', { sub: '+' + bonus + ' bonus', color: '#ffd56b', style: 'slam', hold: 1600 });
        } else {
          msg = (j.win ? 'The computer potted the 8-ball.' : j.why + ': the computer wins.') + ' Points: ' + this.points + '.';
          Arcade.banner(j.win ? 'COMPUTER WINS' : 'YOU LOSE', { sub: j.win ? 'It potted the 8-ball' : j.why, color: '#ff6b9a', hold: 1600 });
        }
        score = this.points;
      } else {
        title = w.name + ' WINS!';
        msg = j.win ? nice(w.name) + ' potted the 8-ball.' : j.why + ', so ' + nice(w.name) + ' wins.';
        Arcade.banner(title, { sub: j.win ? 'Potted the 8-ball' : j.why, color: '#ffd56b', style: 'slam', hold: 1600 });
      }
      this.ending = { score, msg, title };
    },
    pop(text, col) { (this.pops || (this.pops = [])).push({ text, col, t: 0 }); },

    /* ---------- Input ---------- */
    ready() { return !!(G && G.on) || !!window.POOL_NO_3D; }, // No buttons to press while the 3D table is still loading.
    canAim() { return (this.phase === 'aim') && !this.ask; },
    key(e, down) {
      this.keys[e.code] = down;
      if (!down) {
        if (e.code === 'Space' && this.charge) { const p = this.aim.p; this.charge = null; if (this.canAim()) this.fire(this.aim.a, p, this.aim.sx, this.aim.sy); else this.aim.p = 0; }
        return;
      }
      if (e.repeat || !this.ready()) return;
      if (this.phase === 'menu') {
        const i = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(e.code);
        if (i >= 0) { const b = MENU_BTNS[i]; this.begin(b.mode, b.level); }
        return;
      }
      if (this.ask) { if (e.code === 'KeyY' || e.code === 'Enter') this.toMenu(); else if (e.code === 'KeyN' || e.code === 'Space') this.ask = false; return; }
      if (e.code === 'KeyV') this.toggleView();
      if (e.code === 'KeyM') this.ask = true;
      if (this.phase === 'place' && (e.code === 'Enter' || e.code === 'Space')) { this.placed(); return; }
      if (this.phase === 'roll' && (e.code === 'Space' || e.code === 'Enter')) { this.fast = true; return; }
      if (this.canAim()) {
        if (e.code === 'Space') { this.charge = { t: 0 }; this.aim.p = 0; }
        const sp = { KeyW: [0, 0.1], KeyS: [0, -0.1], KeyA: [-0.1, 0], KeyD: [0.1, 0] }[e.code];
        if (sp) this.setSpin(this.aim.sx + sp[0], this.aim.sy + sp[1]);
      }
    },
    setSpin(x, y) {
      const l = Math.hypot(x, y);
      if (l > 0.5) { x *= 0.5 / l; y *= 0.5 / l; }
      this.aim.sx = Math.abs(x) < 0.02 ? 0 : x; this.aim.sy = Math.abs(y) < 0.02 ? 0 : y;
      if (G) G.dirty = true;
    },
    zoom(f) { this.camZoom = clamp(this.camZoom * f, 0.6, 1.6); },
    toggleView() { this.view = this.view === '3d' ? 'top' : '3d'; if (G) G.dirty = true; },
    // The game paused or the finger was taken away: a shot that is being pulled back is put down, not played.
    cancel() { if (this.phase === 'aim') this.aim.p = 0; this.charge = null; this.drag = null; },
    press(down) {
      if (down && this.drag && this.drag.kind === 'power') this.aim.p = 0; // Another finger landed: the pull is over.
      if (down) { this.drag = this.pinch ? null : { from: null }; return; }
      const d = this.drag; this.drag = null;
      if (!d || !d.from) return;
      if (d.kind === 'look' && !d.axis && this.phase === 'roll') this.fast = true;
      if (d.kind === 'power') {
        if (this.canAim() && this.aim.p >= 0.02) this.fire(this.aim.a, this.aim.p, this.aim.sx, this.aim.sy);
        else this.aim.p = 0;
      }
    },
    point(p) {
      const d = this.drag;
      if (!d || !this.ready()) return;
      if (!d.from) { d.from = p; d.kind = this.grab(p); d.a0 = this.aim.a; d.t0 = this.camTilt; d.l0 = this.lookYaw; return; }
      if (this.pinch) return;
      // In 3D, a drag goes one way: sideways turns (aims), up or down tilts the camera.
      const mx = p.x - d.from.x, my = p.y - d.from.y;
      if ((d.kind === 'aim' || d.kind === 'look') && !d.axis && Math.hypot(mx, my) > 9) d.axis = Math.abs(mx) >= Math.abs(my) * 0.8 ? 'x' : 'y';
      if (d.kind === 'look') {
        if (d.axis === 'x') this.lookYaw = d.l0 + mx * 0.006;
        else if (d.axis === 'y') this.camTilt = clamp(d.t0 - my * 0.0035, 0, 1);
      } else if (d.kind === 'aim' && this.canAim()) {
        if (this.view === 'top' || this.phase === 'place') this.aimAt(p);
        else if (d.axis === 'y') this.camTilt = clamp(d.t0 - my * 0.0035, 0, 1);
        else if (d.axis === 'x') this.aim.a = d.a0 + mx * 0.0045;
      } else if (d.kind === 'fine' && this.canAim()) this.aim.a = d.a0 + (p.x - d.from.x) * 0.0006;
      else if (d.kind === 'power' && this.canAim()) this.aim.p = clamp((p.y - d.from.y) / (UI.power.h * 0.82), 0, 1);
      else if (d.kind === 'spin') this.spinAt(p);
      else if (d.kind === 'place') this.placeAt(p);
      if (G) G.dirty = true;
    },
    tap() {},
    // What did a finger or the mouse press on?
    grab(p) {
      if (this.phase === 'menu') {
        const b = MENU_BTNS.find((q) => inBox(p, q, 4));
        if (b) this.begin(b.mode, b.level);
        return 'none';
      }
      if (this.ask) { const b = ASK_BTNS.find((q) => inBox(p, q, 4)); if (b) { if (b.yes) this.toMenu(); else this.ask = false; } return 'none'; }
      if (this.phase === 'end') return 'none';
      if (this.spinOpen) {
        if (Math.hypot(p.x - UI.pick.x, p.y - UI.pick.y) < UI.pick.r + 14) { this.spinAt(p); return 'spin'; }
        this.spinOpen = false; return 'none';
      }
      if (inCircle(p, UI.menu, 6)) { this.ask = true; return 'none'; }
      if (inCircle(p, UI.view, 6)) { this.toggleView(); return 'none'; }
      if (this.view === '3d' && this.phase !== 'place') {
        if (inCircle(p, UI.zin, 6)) { this.zoom(1 / 1.2); return 'none'; }
        if (inCircle(p, UI.zout, 6)) { this.zoom(1.2); return 'none'; }
      }
      if (this.mode === 'practice' && inBox(p, UI.rack, 4)) { if (this.phase === 'aim' || this.phase === 'place') { this.B = this.rack(); this.inHand = false; this.phase = 'aim'; this.startTurn(); Arcade.banner('NEW RACK', { color: '#b8e65c', hold: 500 }); } return 'none'; }
      if (this.mode === 'practice' && inBox(p, UI.move, 4)) { if (this.phase === 'aim') { this.inHand = true; this.phase = 'place'; } return 'none'; }
      if ((this.phase === 'roll' || this.phase === 'settle') && this.view === '3d') return 'look'; // drag to look around, tap to speed up
      if (this.phase === 'roll') { this.fast = true; return 'none'; }
      if (this.phase === 'place') {
        if (inBox(p, UI.ok, 6)) { this.placed(); return 'none'; }
        this.placeAt(p); return 'place';
      }
      if (!this.canAim()) return 'none';
      if (inCircle(p, UI.spin, 8)) { this.spinOpen = true; return 'none'; }
      if (p.x > UI.power.x - 16 && p.y > UI.power.y - 20 && p.y < UI.power.y + UI.power.h + 20) return 'power';
      if (inBox(p, UI.fine, 6)) return 'fine';
      if (this.view === 'top') this.aimAt(p);
      return 'aim';
    },
    spinAt(p) {
      const k = 0.5 / (UI.pick.r * 0.8);
      this.setSpin((p.x - UI.pick.x) * k, -(p.y - UI.pick.y) * k);
    },
    // Top view: the cue points from the white toward the finger.
    aimAt(p) {
      const w = this.toTable(p), c = this.B[0];
      if (!w || Math.hypot(w.x - c.x, w.z - c.z) < 0.02) return;
      this.aim.a = Math.atan2(w.x - c.x, -(w.z - c.z));
    },
    placeAt(p) {
      const w = this.toTable(p);
      if (!w) return;
      const s = freeSpot(this.B.map((b) => (b.n === 0 ? { ...b, on: false } : b)), w.x, w.z, this.kitchen);
      this.B[0].x = s.x; this.B[0].z = s.z; this.B[0].on = true;
      if (G) G.dirty = true;
    },
    placed() {
      if (this.phase !== 'place') return;
      this.inHand = false; this.phase = 'aim';
    },
    // A point on the screen to a point on the cloth (or null if it misses the table).
    toTable(p) {
      if (!G) return null;
      const v = G.v.set(p.x / W * 2 - 1, -(p.y / H) * 2 + 1, 0.5).unproject(G.cam).sub(G.cam.position);
      if (v.y > -1e-6) return null;
      const t = (R - G.cam.position.y) / v.y;
      return { x: G.cam.position.x + v.x * t, z: G.cam.position.z + v.z * t };
    },

    /* ---------- Playing ---------- */
    update(dt) {
      this.t += dt;
      if (this.pops) { for (const q of this.pops) q.t += dt; this.pops = this.pops.filter((q) => q.t < 1.4); }
      if (this.phase === 'menu') return;
      if (this.canAim() && !this.spinOpen) {
        const k = this.keys, turn = (k.ShiftLeft || k.ShiftRight) ? 0.06 : 0.7;
        if (k.ArrowLeft) this.aim.a -= turn * dt;
        if (k.ArrowRight) this.aim.a += turn * dt;
        if (k.ArrowUp) this.aim.a += turn * dt * 0.08;
        if (k.ArrowDown) this.aim.a -= turn * dt * 0.08;
        if (this.charge) { this.charge.t += dt; this.aim.p = clamp(this.charge.t / 1.6, 0, 1); }
        if (k.ArrowLeft || k.ArrowRight || k.ArrowUp || k.ArrowDown || this.charge) { if (G) G.dirty = true; }
      }
      { // Camera keys: + and - zoom, Q and E tilt.
        const k = this.keys;
        if (k.Equal || k.NumpadAdd) this.zoom(Math.exp(-dt * 0.9));
        if (k.Minus || k.NumpadSubtract) this.zoom(Math.exp(dt * 0.9));
        if (k.KeyQ) this.camTilt = clamp(this.camTilt + dt * 0.7, 0, 1);
        if (k.KeyE) this.camTilt = clamp(this.camTilt - dt * 0.7, 0, 1);
      }
      if (this.phase === 'place') {
        const k = this.keys, v = 0.6 * dt, c = this.B[0];
        const mx = (k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0), mz = (k.ArrowDown ? 1 : 0) - (k.ArrowUp ? 1 : 0);
        if (mx || mz) {
          const s = freeSpot(this.B.map((b) => (b.n === 0 ? { ...b, on: false } : b)), c.x + mx * v, c.z + mz * v, this.kitchen);
          c.x = s.x; c.z = s.z; if (G) G.dirty = true;
        }
      }
      if (this.phase === 'think') this.cpuThink(dt);
      else if (this.phase === 'cpuplace') {
        this.cpuT += dt;
        const k = ease(clamp(this.cpuT / 0.7, 0, 1)), c = this.B[0], f = this.cpuFrom, to = this.plan.place;
        c.x = lerp(f.x, to.x, k); c.z = lerp(f.z, to.z, k); c.on = true;
        if (this.cpuT >= 0.85) { this.phase = 'cpuaim'; this.cpuT = 0; this.cpuA0 = this.aim.a; }
      } else if (this.phase === 'cpuaim') {
        this.cpuT += dt;
        // A big turn takes longer, so the camera behind the cue doesn't whip round.
        const pl = this.plan, turnT = 0.5 + Math.abs(wrapA(pl.a - this.cpuA0)) / Math.PI * 1.2, k = ease(clamp(this.cpuT / turnT, 0, 1));
        this.aim.a = this.cpuA0 + wrapA(pl.a - this.cpuA0) * k;
        this.aim.sx = pl.sx * k; this.aim.sy = pl.sy * k;
        this.aim.p = powerOf(pl.speed) * clamp((this.cpuT - turnT - 0.1) / 0.6, 0, 1);
        if (this.cpuT > turnT + 0.95) { this.aim.a = pl.a; this.shot = { a: pl.a, speed: pl.speed, p: powerOf(pl.speed), sx: pl.sx, sy: pl.sy }; this.phase = 'strike'; this.strikeT = 0; }
      } else if (this.phase === 'strike') {
        this.strikeT += dt;
        if (this.strikeT >= this.strikeDur()) this.hit();
      } else if (this.phase === 'roll') {
        this.rollT += dt;
        this.acc += dt * (this.fast ? 3 : 1);
        while (this.acc >= STEP) { step(this.B, STEP, this.rec); this.acc -= STEP; }
        this.events();
        const falling = G && G.balls.some((v) => v.fall && v.fall.t < 0.45);
        if (!moving(this.B) && !falling) { this.phase = 'settle'; this.settleT = 0; }
      } else if (this.phase === 'settle') {
        this.settleT += dt;
        if (this.settleT > 0.35) this.after();
      } else if (this.phase === 'end') {
        this.endT -= dt;
        if (this.endT <= 0) this.finishNow();
      }
    },
    // The Game Over box, a moment after the last ball, or at once when the player leaves before that.
    finishNow() { if (this.ending) { const e = this.ending; this.ending = null; over(e.score, e.msg, e.title); } },
    strikeDur() { return 0.16 - 0.08 * (this.shot ? this.shot.p : 0); },
    cpuThink(dt) {
      this.thinkT += dt;
      // At most 7 ms of thinking for each picture. (update() runs up to four times between two pictures on a slow device.)
      if (this.gen && this.thoughtAt !== this.pictures) {
        this.thoughtAt = this.pictures;
        const t0 = performance.now();
        while (performance.now() - t0 < 7) { if (this.gen.next().done) { this.gen = null; break; } }
      }
      if (!this.gen && this.thinkT > LEVELS[this.level].think) {
        this.plan = this.S.plan;
        if (this.plan.place) { this.phase = 'cpuplace'; this.cpuT = 0; this.cpuFrom = { x: this.B[0].on ? this.B[0].x : this.plan.place.x, z: this.B[0].on ? this.B[0].z : this.plan.place.z }; this.inHand = false; }
        else { this.phase = 'cpuaim'; this.cpuT = 0; this.cpuA0 = this.aim.a; }
      }
    },
    // Sounds and the pocket drops for what happened in the last steps.
    events() {
      const ev = this.rec.ev; if (!ev.length) return;
      for (const e of ev) {
        if (e.k === 'ball') snd.ball(e.v);
        else if (e.k === 'rail') snd.rail(e.v);
        else if (e.k === 'pot') {
          snd.pot();
          if (G) G.balls[e.b.n].fall = { t: 0, x: e.b.x, z: e.b.z, vx: e.b.vx, vz: e.b.vz, P: POCKETS[e.p] };
          const pl = this.pl();
          if (this.mode !== 'practice' && !this.brk && pl.group && inGroup(e.b.n, pl.group)) this.pop(String(e.b.n), COLS[e.b.n]);
        }
      }
      ev.length = 0;
    },

    /* ---------- Camera ---------- */
    pose(kind) {
      const c = this.B[0];
      if (kind === 'top') {
        // Sideways the table lies along the picture, with the rack on the right. See: how many metres fit from top to bottom, so the buttons at the sides stay clear of the cloth.
        if (WIDE) { const see = Math.max(1.62, 2.62 * H / (W - 126)), h = see / 0.669; return { p: [h * 0.09 + 0.02, h, 0], l: [0.02, 0, 0], fov: 37 }; }
        return { p: [0, 3.25, 0.34], l: [0, 0, 0.05], fov: 50 };
      }
      if (kind === 'menu') {
        const a = this.t * 0.1 + 0.6, to = WIDE ? 1.25 : 0, x = Math.cos(a) * to, z = -Math.sin(a) * to; // Sideways the table is on the left, next to the buttons.
        return { p: [Math.sin(a) * 2.6 + x, 1.05, Math.cos(a) * 2.9 + z], l: [x, -0.15, z], fov: 50 };
      }
      if (kind === 'aim') {
        // camTilt: 0 = low behind the cue, 1 = high above it. camZoom: under 1 is closer.
        const [dx, dz] = dir(this.aim.a), t = this.camTilt, z = this.camZoom, back = 1.05 * z, ahead = lerp(0.75, 0.35, t) * Math.min(1, z);
        return { p: [c.x - dx * back, lerp(0.3, 1.25, t) * z, c.z - dz * back], l: [c.x + dx * ahead, -0.08, c.z + dz * ahead], fov: WIDE ? 37 : 50 };
      }
      // Watching a shot: from behind and above, looking at the balls that are moving.
      // Faster balls count more, so a ball that slows down fades out of the picture instead of the view jumping when it stops.
      let fx = 0, fz = 0, n = 0;
      for (const b of this.B) if (b.on && b.mv) { const w = Math.min(1, Math.hypot(b.vx, b.vz)) + 0.02; fx += b.x * w; fz += b.z * w; n += w; }
      if (n) { fx /= n; fz /= n; this.watchF = [fx, fz]; } // When everything has stopped, stay where the last ball stopped.
      else [fx, fz] = this.watchF || [c.x, c.z];
      const [dx, dz] = dir(this.camYaw + this.lookYaw), z = this.camZoom;
      fx = clamp(fx, -HX * 0.6, HX * 0.6); fz = clamp(fz, -HZ * 0.75, HZ * 0.75);
      return { p: [fx - dx * 1.25 * z, (0.95 + this.camTilt * 0.6) * z, fz - dz * 1.25 * z], l: [fx + dx * 0.15, -0.05, fz + dz * 0.15], fov: WIDE ? 41 : 52 };
    },
    // The camera glides around the table (like a person walking round it) instead of cutting straight across.
    // It is kept as: the point it looks at, which way it faces, how high it looks down from, how far away, and zoom.
    camera(dt) {
      const ph = this.phase;
      let kind, speed = 5;
      if (ph === 'menu') { kind = 'menu'; speed = 30; }
      else if (ph === 'place' || (this.view === 'top' && ph !== 'end')) { kind = 'top'; speed = 6; }
      else if (ph === 'roll' || ph === 'settle' || ph === 'end') { kind = 'watch'; speed = 2.2; }
      else { kind = 'aim'; speed = ph === 'aim' ? 22 : ph === 'cpuaim' || ph === 'strike' ? 9 : 4; }
      const want = orbit(this.camOverride || this.pose(kind));
      if (!this.cam || calm() || this.camOverride) { this.cam = { o: want, sm: { ...want, l: want.l.slice() }, kind }; this.cam.p = toP(want); this.cam.l = want.l.slice(); this.cam.fov = want.fov; return; }
      const cm = this.cam, o = cm.o;
      // sm follows the wanted view smoothly. On a change to a new kind of view, the camera swings from where it was to sm,
      // starting and ending gently (longer for a bigger turn), so it never jumps or whips round.
      if (cm.kind !== kind) {
        const far = Math.abs(wrapA(want.a - o.a)) / Math.PI + Math.hypot(want.l[0] - o.l[0], want.l[2] - o.l[2]) * 0.4;
        cm.kind = kind; cm.from = { l: o.l.slice(), a: o.a, e: o.e, r: o.r, fov: o.fov }; cm.t = 0; cm.dur = clamp(0.8 + far, 0.8, 1.8);
        cm.sm = { ...want, l: want.l.slice() }; cm.da = wrapA(want.a - o.a);
      }
      const sm = cm.sm, k = 1 - Math.exp(-dt * speed);
      for (let i = 0; i < 3; i++) sm.l[i] = lerp(sm.l[i], want.l[i], k);
      sm.a += wrapA(want.a - sm.a) * k; sm.e = lerp(sm.e, want.e, k); sm.r = lerp(sm.r, want.r, k); sm.fov = lerp(sm.fov, want.fov, k);
      if (cm.from) {
        cm.t += dt;
        const f = cm.from, j = ease(clamp(cm.t / cm.dur, 0, 1));
        cm.da += wrapA(sm.a - f.a - cm.da); // the turn still to go, kept unwrapped so it can't flip to the other way round
        for (let i = 0; i < 3; i++) o.l[i] = lerp(f.l[i], sm.l[i], j);
        o.a = f.a + cm.da * j; o.e = lerp(f.e, sm.e, j); o.r = lerp(f.r, sm.r, j); o.fov = lerp(f.fov, sm.fov, j);
        if (j >= 1) cm.from = null;
      } else { o.l = sm.l.slice(); o.a = sm.a; o.e = sm.e; o.r = sm.r; o.fov = sm.fov; }
      cm.p = toP(o); cm.l = o.l.slice(); cm.fov = o.fov;
    },

    /* ---------- Drawing ---------- */
    // The 3D picture. It is only made again when something in it has changed.
    picture() {
      const now = performance.now(), fdt = Math.min(0.1, (now - (G.last || now)) / 1000); G.last = now;
      // A phone that can't keep up gets a lighter picture (see quality()), if that helps (see Arcade.gfx.step). Judged on 3 seconds of play, not a number of frames.
      if (fdt > 0 && G.rendered) { G.watch += fdt; G.lag = G.lag * 0.95 + fdt * 0.05; if (G.watch > 3 && Arcade.gfx?.step) { const q = Arcade.gfx.step('pool', G, G.lag, 1 / 36); if (q !== G.q) { quality(q); G.lag = 1 / 60; } G.watch = 0; } }
      this.camera(fdt);
      const changed = this.place3d(fdt);
      const cam = G.cam, cp = this.cam;
      const moved = !G.lastCam || cp.p.some((v, i) => Math.abs(v - G.lastCam.p[i]) > 1e-5) || cp.l.some((v, i) => Math.abs(v - G.lastCam.l[i]) > 1e-5) || Math.abs(cp.fov - G.lastCam.fov) > 1e-3;
      // As many points as the graphics chip can take. A wide picture has the same number of them as an upright one.
      const cw = Math.min(ctx.canvas.width, Math.round((G.q === 2 ? 820 : G.q === 1 ? 600 : G.q === 0 ? 440 : 300) * (WIDE ? Math.sqrt(1.6 * W / H) : 1))), ch = Math.round(cw * H / W);
      if (G.cw !== cw || G.ch !== ch) { G.cw = cw; G.ch = ch; G.r.setSize(cw, ch, false); cam.aspect = W / H; cam.updateProjectionMatrix(); G.dirty = true; }
      G.rendered = false;
      if (G.dirty || moved || changed || this.phase !== G.lastPhase) {
        cam.position.set(...cp.p); cam.lookAt(...cp.l);
        if (Math.abs(cam.fov - cp.fov) > 1e-3) { cam.fov = cp.fov; cam.updateProjectionMatrix(); }
        // Hide the lamp when the camera is high up or right above it (it used to fill the screen while watching a shot).
        G.lamp.visible = !(cp.p[1] > 1.5 || (cp.p[1] > 0.86 && Math.abs(cp.p[0]) < 0.42 && Math.abs(cp.p[2]) < 1.0));
        G.r.render(G.scene, cam);
        G.lastCam = { p: cp.p.slice(), l: cp.l.slice(), fov: cp.fov };
        G.dirty = false; G.lastPhase = this.phase; G.rendered = true;
      }
      cam.updateMatrixWorld();
    },
    draw() {
      this.pictures = (this.pictures || 0) + 1; // See cpuThink().
      soundsThisFrame = 0;
      if (!G && T && !failed) setup();
      const on = failed ? 0 : ready3d(G && G.r, G && G.scene, G && G.cam, () => { this.picture(); G.dirty = true; }); if (G) G.on = on === 1;
      if (on < 1) {
        ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = C.ink; ctx.font = font(12); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(failed ? "3D DIDN'T LOAD" : 'SETTING UP THE TABLE...', W / 2, H / 2); if (!failed) bar3d(on, W / 2, H / 2 + 22);
        if (failed) { ctx.font = font(8); ctx.fillStyle = C.muted; ctx.fillText(T ? 'This device can\'t show 3D games' : 'Check your connection and try again', W / 2, H / 2 + 24); }
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        return;
      }
      this.picture();
      if (G.r.getContext().isContextLost()) { ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); }
      ctx.drawImage(G.r.domElement, 0, 0, W, H);
      this.hud();
    },
    // Moves the 3D balls, shadows and cue to where the game has them. Returns true if anything moved.
    place3d(fdt) {
      let any = false;
      const B = this.B;
      for (const b of B) {
        const v = G.balls[b.n], m = v.m;
        if (b.spin) {
          const ax = b.spin[0], ay = b.spin[1], az = b.spin[2], ang = Math.hypot(ax, ay, az);
          if (ang > 1e-7) { G.q4.setFromAxisAngle(G.v2.set(ax / ang, ay / ang, az / ang), ang); m.quaternion.premultiply(G.q4); b.spin[0] = b.spin[1] = b.spin[2] = 0; any = true; }
        }
        if (v.fall) {
          const f = v.fall; f.t += fdt; any = true;
          const k = clamp(f.t / 0.16, 0, 1);
          const x = lerp(f.x, f.P.x, ease(k)), z = lerp(f.z, f.P.z, ease(k)), y = R - 4.9 * Math.max(0, f.t - 0.05) ** 2;
          m.position.set(x, Math.max(y, -0.05), z); m.visible = f.t < 0.6;
          v.sh.visible = false;
          continue;
        }
        m.visible = b.on;
        v.sh.visible = b.on;
        if (!b.on) continue;
        if (m.position.x !== b.x || m.position.z !== b.z) { m.position.set(b.x, R, b.z); v.sh.position.set(b.x + 0.004, 0.0007, b.z + 0.006); any = true; }
      }
      // The cue: behind the white while aiming, then it pushes through on the shot.
      const c = B[0], show = c.on && (['aim', 'cpuaim', 'strike'].includes(this.phase) || (this.phase === 'think' && !this.inHand)) && !this.spinOpen;
      const cue = G.cue;
      cue.visible = show;
      if (show) {
        const [dx, dz] = dir(this.aim.a);
        let pull;
        if (this.phase === 'strike') { const k = clamp(this.strikeT / this.strikeDur(), 0, 1); pull = lerp(0.03 + this.shot.p * 0.24, -0.012, k * k); }
        else if (this.phase === 'think') pull = 0.05 + Math.sin(this.t * 2.2) * 0.012;
        else pull = 0.03 + this.aim.p * 0.24;
        // Lift the back of the cue over the rail when the white is close to it.
        let room = 9;
        if (dx > 1e-3) room = Math.min(room, (c.x + HX + CW) / dx); else if (dx < -1e-3) room = Math.min(room, (HX + CW - c.x) / -dx);
        if (dz > 1e-3) room = Math.min(room, (c.z + HZ + CW) / dz); else if (dz < -1e-3) room = Math.min(room, (HZ + CW - c.z) / -dz);
        const el = clamp(Math.atan2(0.075 - R, Math.max(0.02, room - pull)) + 0.02, 0.09, 0.6);
        const rx = -dz, rz = dx; // Right, seen from behind the cue.
        const ox = rx * this.aim.sx * R * 1.6, oz = rz * this.aim.sx * R * 1.6, oy = this.aim.sy * R * 1.6;
        const tipX = c.x - dx * (R * 0.9 + pull) + ox, tipY = R + oy + Math.sin(el) * (R * 0.9 + pull) * 0.2, tipZ = c.z - dz * (R * 0.9 + pull) + oz;
        const ux = dx * Math.cos(el), uy = -Math.sin(el), uz = dz * Math.cos(el); // From the butt toward the tip.
        cue.quaternion.setFromUnitVectors(G.yAxis, G.v2.set(ux, uy, uz));
        cue.position.set(tipX - ux * CUE_LEN / 2, tipY - uy * CUE_LEN / 2, tipZ - uz * CUE_LEN / 2);
      }
      return any;
    },
    // Where a point on the table is on the screen (or null behind the camera).
    screen(x, y, z) {
      const v = G.v.set(x, y, z).project(G.cam);
      if (v.z > 1) return null;
      return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H };
    },

    /* ---------- The aiming guide and the screen on top ---------- */
    guide() {
      const c = this.B[0];
      if (!c.on) return;
      const [dx, dz] = dir(this.aim.a);
      // The first ball the white would touch, or the first cushion.
      let tHit = 1e9, hit = null;
      for (const b of this.B) {
        if (!b.on || b.n === 0) continue;
        const ox = b.x - c.x, oz = b.z - c.z, along = ox * dx + oz * dz;
        if (along <= 0) continue;
        const side2 = ox * ox + oz * oz - along * along, r2 = 4 * R * R;
        if (side2 >= r2) continue;
        const t = along - Math.sqrt(r2 - side2);
        if (t < tHit) { tHit = t; hit = b; }
      }
      let tRail = 1e9;
      if (dx > 1e-6) tRail = Math.min(tRail, (HX - R - c.x) / dx); if (dx < -1e-6) tRail = Math.min(tRail, (-HX + R - c.x) / dx);
      if (dz > 1e-6) tRail = Math.min(tRail, (HZ - R - c.z) / dz); if (dz < -1e-6) tRail = Math.min(tRail, (-HZ + R - c.z) / dz);
      const t = Math.min(tHit, tRail), gx = c.x + dx * t, gz = c.z + dz * t;
      const lvl = this.mode === 'cpu' ? this.level : 1;
      const long = [0.55, 0.32, 0.14][lvl];
      const from = this.screen(c.x, R, c.z), to = this.screen(gx, R, gz);
      if (!from || !to) return;
      const wrong = hit && this.mode !== 'practice' && !this.targets().includes(hit.n) && !(this.open && hit.n !== 8);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
      // The ghost ball: where the white will be when it touches.
      this.ring(gx, gz, R, wrong ? 'rgba(255,107,154,.95)' : 'rgba(255,255,255,.85)', 1.6);
      if (hit) {
        const nx = (hit.x - gx) / (2 * R), nz = (hit.z - gz) / (2 * R), full = nx * dx + nz * dz;
        const a = this.screen(hit.x, R, hit.z), b = this.screen(hit.x + nx * long * (0.35 + full * 0.65), R, hit.z + nz * long * (0.35 + full * 0.65));
        if (a && b && !wrong) { ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
        // Where the white goes off to after a cut (straight sideways for a shot with no spin).
        const tx = dx - full * nx, tz = dz - full * nz, tl = Math.hypot(tx, tz);
        if (tl > 0.05) {
          const k = long * 0.6 * tl / tl, s = this.screen(gx + tx / tl * k * tl, R, gz + tz / tl * k * tl);
          if (s) { ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(to.x, to.y); ctx.lineTo(s.x, s.y); ctx.stroke(); ctx.setLineDash([]); }
        }
        if (wrong) {
          ctx.strokeStyle = '#ff6b9a'; ctx.lineWidth = 2.5; const z = 6;
          ctx.beginPath(); ctx.moveTo(to.x - z, to.y - z); ctx.lineTo(to.x + z, to.y + z); ctx.moveTo(to.x + z, to.y - z); ctx.lineTo(to.x - z, to.y + z); ctx.stroke();
        }
      } else if (t === tRail) {
        // Off a cushion: a short line for the bounce.
        const bx = Math.abs(gx) >= HX - R - 1e-4 ? -dx : dx, bz = Math.abs(gz) >= HZ - R - 1e-4 ? -dz : dz;
        const s = this.screen(gx + bx * long * 0.5, R, gz + bz * long * 0.5);
        if (s) { ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(to.x, to.y); ctx.lineTo(s.x, s.y); ctx.stroke(); ctx.setLineDash([]); }
      }
      ctx.restore();
    },
    ring(x, z, r, col, lw) {
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
      for (let i = 0; i <= 20; i++) { const a = i / 20 * TAU, s = this.screen(x + Math.cos(a) * r, R, z + Math.sin(a) * r); if (!s) return; if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); }
      ctx.stroke();
    },
    hud() {
      const ph = this.phase;
      ctx.save();
      ctx.textBaseline = 'middle';
      if (ph === 'menu') { this.menuHud(); ctx.restore(); return; }
      if (this.canAim() || ph === 'cpuaim') this.guide();
      if (ph === 'place') { const c = this.B[0]; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(this.t * 6); this.ring(c.x, c.z, R * 1.6, '#ffd56b', 2.5); ctx.globalAlpha = 1; }
      this.topBar();
      // Words for what's going on, near the bottom.
      let msg = '';
      const pl = this.pl(), group = pl.group ? (pl.group === 'solid' ? 'SOLIDS' : 'STRIPES') : 'OPEN TABLE';
      if (ph === 'place') msg = this.kitchen ? 'MOVE THE WHITE BEHIND THE LINE' : 'BALL IN HAND: DRAG THE WHITE BALL';
      else if (ph === 'think' || ph === 'cpuaim' || ph === 'cpuplace') msg = 'COMPUTER IS THINKING' + '...'.slice(0, 1 + Math.floor(this.t * 3) % 3);
      else if (ph === 'aim') msg = this.mode === 'practice' ? 'DRAG TO AIM, PULL THE BAR TO SHOOT' : (this.brk ? 'BREAK! PULL THE BAR DOWN HARD' : (this.mode === 'cpu' ? 'YOUR TURN' : pl.name) + ' · ' + (this.mode === 'practice' ? '' : (this.targets().includes(8) && !this.open ? 'POT THE 8!' : group)));
      else if (ph === 'roll' && !this.fast && this.rollT > 1.2) msg = 'TAP TO SPEED UP';
      if (msg) {
        ctx.font = font(8); ctx.textAlign = 'center';
        const w = ctx.measureText(msg).width + 20, y = WIDE ? 24 : ph === 'place' || this.canAim() ? 548 : 600;
        ctx.fillStyle = 'rgba(8,10,18,.62)'; rr(W / 2 - w / 2, y - 12, w, 24, 12); ctx.fill();
        ctx.fillStyle = ph === 'place' ? '#ffd56b' : '#f4ecdc'; ctx.fillText(msg, W / 2, y + 1);
      }
      if (this.canAim()) { this.powerBar(); this.fineStrip(); }
      if (this.canAim() || ph === 'place' || ph === 'think' || ph === 'cpuaim' || ph === 'roll' || ph === 'settle') {
        if (this.canAim()) this.spinButton();
        this.iconButton(UI.view, this.view === '3d' ? 'TOP' : '3D');
        if (this.view === '3d' && ph !== 'place') { this.iconButton(UI.zin, '+', 'ZOOM'); this.iconButton(UI.zout, '-', ''); }
      }
      if (ph === 'place') {
        const b = UI.ok; ctx.fillStyle = '#b8e65c'; rr(b.x, b.y, b.w, b.h, 10); ctx.fill();
        ctx.fillStyle = '#0d0a15'; ctx.font = font(11); ctx.textAlign = 'center'; ctx.fillText('OK', b.x + b.w / 2, b.y + b.h / 2 + 1);
      }
      // Little pops: points, ball numbers.
      if (this.pops) this.pops.forEach((q, i) => {
        const k = q.t / 1.4; ctx.globalAlpha = clamp((1 - k) * 2, 0, 1);
        ctx.font = font(12); ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#0d0a15';
        const y = (WIDE ? 120 : 210) - k * 40 - i * 22; ctx.strokeText(q.text, W / 2, y); ctx.fillStyle = q.col; ctx.fillText(q.text, W / 2, y);
        ctx.globalAlpha = 1;
      });
      if (this.spinOpen) this.spinPicker();
      if (this.ask) this.askHud();
      ctx.restore();
    },
    topBar() {
      const x1 = WIDE ? 52 : 6, x2 = WIDE ? W - 164 : 236; // The two players.
      ctx.fillStyle = 'rgba(6,8,16,.7)';
      if (WIDE) { // No bar across a picture this low, only what is needed.
        ctx.beginPath(); ctx.arc(UI.menu.x, UI.menu.y, UI.menu.r + 4, 0, TAU); ctx.fill();
        if (this.mode !== 'practice') for (const x of [x1, x2]) { rr(x, 4, 158, 40, 8); ctx.fill(); }
        else for (const b of [UI.rack, UI.move]) { rr(b.x, b.y, b.w, b.h, 8); ctx.fill(); }
      } else {
        ctx.fillRect(0, 0, W, 48);
        ctx.fillStyle = 'rgba(255,213,107,.5)'; ctx.fillRect(0, 48, W, 1);
      }
      if (this.mode === 'practice') {
        for (const [b, label] of [[UI.rack, 'NEW RACK'], [UI.move, 'MOVE WHITE']]) {
          ctx.fillStyle = 'rgba(255,255,255,.1)'; rr(b.x, b.y, b.w, b.h, 8); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1; ctx.stroke();
          ctx.fillStyle = '#f4ecdc'; ctx.font = font(7); ctx.textAlign = 'center'; ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 1);
        }
      } else {
        this.players.forEach((p, i) => {
          const x = i ? x2 : x1, w = 158, on = i === this.turn && this.phase !== 'end';
          if (on) { ctx.fillStyle = 'rgba(92,225,230,.16)'; rr(x, 4, w, 40, 8); ctx.fill(); ctx.strokeStyle = '#5ce1e6'; ctx.lineWidth = 1.5; ctx.stroke(); }
          ctx.font = font(7); ctx.textAlign = i ? 'right' : 'left'; ctx.fillStyle = on ? '#ffffff' : '#a39abb';
          const nx = i ? x + w - 8 : x + 8;
          ctx.fillText(p.name + (p.cpu ? ' · ' + LEVELS[this.level].name : ''), nx, 15);
          // The balls this player still has to pot.
          if (!p.group) { ctx.fillStyle = '#a39abb'; ctx.font = font(6); ctx.fillText(this.brk ? 'BREAK' : 'OPEN TABLE', nx, 32); }
          else {
            const nums = p.group === 'solid' ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15];
            const left = nums.filter((n) => this.B[n].on);
            const list = left.length ? left : [8];
            list.forEach((n, k) => { const bx = i ? nx - 7 - k * 19 : nx + 7 + k * 19; miniBall(bx, 32, 7.5, n); });
          }
        });
      }
      const m = UI.menu;
      ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#f4ecdc'; for (let i = -1; i <= 1; i++) ctx.fillRect(m.x - 7, m.y + i * 5 - 1, 14, 2);
    },
    powerBar() {
      const b = UI.power, p = this.aim.p;
      ctx.fillStyle = 'rgba(6,8,16,.62)'; rr(b.x, b.y, b.w, b.h, 12); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1; ctx.stroke();
      // The fill, from green (soft) to red (hard).
      const fh = (b.h - 12) * p;
      if (fh > 0) {
        const g = ctx.createLinearGradient(0, b.y + 6, 0, b.y + b.h - 6);
        g.addColorStop(0, '#b8e65c'); g.addColorStop(0.55, '#ffd56b'); g.addColorStop(1, '#ff5a6e');
        ctx.fillStyle = g; rr(b.x + 6, b.y + 6, b.w - 12, fh, 7); ctx.fill();
      }
      // A little cue that slides down as you pull.
      const cx = b.x + b.w / 2, top = b.y + 14 + fh;
      ctx.fillStyle = '#3a7bd5'; ctx.fillRect(cx - 2, top - 6, 4, 5);
      ctx.fillStyle = '#f6eedf'; ctx.fillRect(cx - 2, top - 1, 4, 5);
      ctx.fillStyle = '#e1c08b'; ctx.fillRect(cx - 2.5, top + 4, 5, 60);
      ctx.fillStyle = '#4b2a17'; ctx.fillRect(cx - 3.5, top + 64, 7, 40);
      ctx.font = font(6); ctx.textAlign = 'center'; ctx.fillStyle = '#f4ecdc';
      ctx.fillText(p > 0.01 ? Math.round(p * 100) + '%' : 'PULL', cx, b.y - 9);
      if (p < 0.01 && !this.drag) { ctx.globalAlpha = 0.55 + 0.45 * Math.sin(this.t * 5); ctx.fillStyle = '#ffd56b'; ctx.beginPath(); ctx.moveTo(cx - 6, b.y + b.h + 8); ctx.lineTo(cx + 6, b.y + b.h + 8); ctx.lineTo(cx, b.y + b.h + 16); ctx.fill(); ctx.globalAlpha = 1; }
    },
    fineStrip() {
      const b = UI.fine;
      ctx.fillStyle = 'rgba(6,8,16,.62)'; rr(b.x, b.y, b.w, b.h, 10); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1; ctx.stroke();
      // Ridges that roll as the aim turns, like a thumb wheel.
      ctx.save(); rr(b.x + 2, b.y + 2, b.w - 4, b.h - 4, 8); ctx.clip();
      const off = ((this.aim.a / 0.0006) % 12 + 12) % 12;
      for (let x = b.x - 12 + off; x < b.x + b.w + 12; x += 12) { const k = 1 - Math.abs((x - (b.x + b.w / 2)) / (b.w / 2)); ctx.fillStyle = 'rgba(255,255,255,' + (0.08 + k * 0.3).toFixed(2) + ')'; ctx.fillRect(x, b.y + 8, 2, b.h - 16); }
      ctx.restore();
      ctx.font = font(6); ctx.textAlign = 'center'; ctx.fillStyle = '#f4ecdc';
      if (WIDE) { ctx.textAlign = 'right'; ctx.fillText('FINE AIM', b.x - 8, b.y + b.h / 2 + 1); } else ctx.fillText('FINE AIM', b.x + b.w / 2, b.y - 8);
    },
    spinButton() {
      const s = UI.spin;
      ctx.fillStyle = 'rgba(6,8,16,.62)'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r + 4, 0, TAU); ctx.fill();
      cueBallIcon(s.x, s.y, s.r, this.aim.sx, this.aim.sy);
      ctx.font = font(6); ctx.textAlign = 'center'; ctx.fillStyle = '#f4ecdc'; ctx.fillText('SPIN', s.x, s.y - s.r - 10);
    },
    iconButton(b, label, title = 'VIEW') {
      ctx.fillStyle = 'rgba(6,8,16,.62)'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 4, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.stroke();
      ctx.font = font(label.length === 1 ? 12 : 8); ctx.textAlign = 'center'; ctx.fillStyle = '#f4ecdc'; ctx.fillText(label, b.x, b.y + 1);
      if (title) { ctx.font = font(6); ctx.fillText(title, b.x, b.y - b.r - 10); }
    },
    spinPicker() {
      ctx.fillStyle = 'rgba(4,6,12,.6)'; ctx.fillRect(0, 0, W, H);
      const p = UI.pick;
      cueBallIcon(p.x, p.y, p.r, this.aim.sx, this.aim.sy, true);
      const x = WIDE ? W / 2 + 122 : W / 2, y = WIDE ? 170 : p.y + p.r + 30; // The words: right of the ball, or above and under it.
      ctx.textAlign = 'center'; ctx.fillStyle = '#ffd56b'; ctx.font = font(10);
      ctx.fillText('WHERE TO HIT THE WHITE', x, WIDE ? y - 34 : p.y - p.r - 40);
      ctx.font = font(7); ctx.fillStyle = '#f4ecdc';
      ctx.fillText('HIGH = FOLLOW   LOW = COME BACK', x, y);
      ctx.fillText('LEFT / RIGHT = SIDE SPIN', x, y + 18);
      ctx.fillStyle = '#a39abb'; ctx.fillText('TAP OUTSIDE THE BALL WHEN DONE', x, y + 46);
    },
    askHud() {
      ctx.fillStyle = 'rgba(4,6,12,.7)'; ctx.fillRect(0, 0, W, H);
      const y = H / 2;
      ctx.fillStyle = '#1a1530'; rr(W / 2 - 160, y - 80, 320, 160, 14); ctx.fill(); ctx.strokeStyle = '#ffd56b'; ctx.lineWidth = 2; ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillStyle = '#f4ecdc'; ctx.font = font(10); ctx.fillText('LEAVE THIS GAME?', W / 2, y - 40);
      ctx.font = font(7); ctx.fillStyle = '#a39abb'; ctx.fillText('YOU CAN PICK ANOTHER MODE', W / 2, y - 18);
      for (const b of ASK_BTNS) { ctx.fillStyle = b.yes ? '#ff6b9a' : '#5ce1e6'; rr(b.x, b.y, b.w, b.h, 10); ctx.fill(); ctx.fillStyle = '#0d0a15'; ctx.font = font(10); ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1); }
    },
    menuHud() {
      // The title is above the buttons, or left of them on a phone held sideways, on a shade that keeps the words easy to read.
      const x = MENU_BTNS[0].x, y = MENU_BTNS[0].y, tx = WIDE ? x / 2 : W / 2, ty = WIDE ? 90 : 196, bx = x + 170;
      const g = WIDE ? ctx.createLinearGradient(x - 130, 0, x + 40, 0) : ctx.createLinearGradient(0, 120, 0, 560);
      g.addColorStop(0, 'rgba(6,8,16,0)'); g.addColorStop(WIDE ? 1 : 0.25, 'rgba(6,8,16,.72)'); g.addColorStop(1, WIDE ? 'rgba(6,8,16,.8)' : 'rgba(6,8,16,.85)');
      ctx.fillStyle = g; if (WIDE) ctx.fillRect(x - 130, 0, W - x + 130, H); else ctx.fillRect(0, 120, W, H - 120);
      ctx.textAlign = 'center';
      ctx.font = font(30); ctx.lineWidth = 6; ctx.strokeStyle = '#0d0a15'; ctx.strokeText('POOL', tx, ty); ctx.fillStyle = '#ffd56b'; ctx.fillText('POOL', tx, ty);
      ctx.font = font(8); ctx.fillStyle = '#f4ecdc'; ctx.fillText('8-BALL IN 3D', tx, ty + 32);
      ctx.font = font(7); ctx.fillStyle = '#5ce1e6'; ctx.fillText('PLAY THE COMPUTER', bx, y - 16);
      for (const b of MENU_BTNS) {
        ctx.fillStyle = b.mode === 'cpu' ? ['#b8e65c', '#ffd56b', '#ff6b9a'][b.level] : 'rgba(255,255,255,.12)';
        rr(b.x, b.y, b.w, b.h, 10); ctx.fill();
        if (b.mode !== 'cpu') { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5; ctx.stroke(); }
        ctx.fillStyle = b.mode === 'cpu' ? '#0d0a15' : '#f4ecdc'; ctx.font = font(b.mode === 'cpu' ? 9 : 10);
        ctx.fillText(b.label, b.x + b.w / 2, b.y + (b.sub ? 19 : b.h / 2 + 1));
        if (b.sub) { ctx.font = font(6); ctx.fillStyle = '#a39abb'; ctx.fillText(b.sub, b.x + b.w / 2, b.y + 37); }
      }
      ctx.font = font(6); ctx.fillStyle = '#a39abb'; ctx.fillText('POINTS ONLY COUNT AGAINST THE COMPUTER', bx, MENU_BTNS[4].y + 84);
    },
  };

  const nice = (name) => name.charAt(0) + name.slice(1).toLowerCase(); // PLAYER 2 -> Player 2

  /* ---------- Little drawings for the screen ---------- */
  function rr(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function miniBall(x, y, r, n) {
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
    ctx.fillStyle = n >= 9 ? '#f6f2e6' : COLS[n]; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    if (n >= 9) { ctx.fillStyle = COLS[n]; ctx.fillRect(x - r, y - r * 0.55, r * 2, r * 1.1); }
    ctx.fillStyle = '#f6f2e6'; ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0, TAU); ctx.fill();
    const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, 0, x, y, r * 1.1);
    g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.35, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.45)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }
  function cueBallIcon(x, y, r, sx, sy, big) {
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#e9e4d6'); g.addColorStop(1, '#a9a394');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.stroke();
    if (big) { ctx.beginPath(); ctx.arc(x, y, r * 0.8, 0, TAU); ctx.setLineDash([4, 5]); ctx.stroke(); ctx.setLineDash([]); }
    const k = r * 0.8 / 0.5, px = x + sx * k, py = y - sy * k;
    ctx.fillStyle = '#e63946'; ctx.beginPath(); ctx.arc(px, py, big ? 10 : Math.max(3.5, r * 0.22), 0, TAU); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = big ? 2 : 1; ctx.stroke();
  }

  /* ---------- The 3D room ---------- */
  let G = null, lastQ = null; // lastQ: the picture quality the game was opened with (Arcade.gfx knows what helped here before).
  const CUE_LEN = 1.45;
  function canvasTex(w, h, paint, rx = 1, ry = rx) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4;
    return t;
  }
  function seeded(s) { return Arcade.seeded(s); }
  // A shape drawn on the table (x, z) for three.js, which draws shapes on x, y: y = -z, and the shape is laid flat afterwards.
  function shapeOf(pts, holes = []) {
    const s = new T.Shape(pts.map(([x, z]) => new T.Vector2(x, -z)));
    for (const h of holes) s.holes.push(new T.Path(h.map(([x, z]) => new T.Vector2(x, -z))));
    return s;
  }
  function flat(geo, y) { geo.rotateX(-Math.PI / 2); geo.translate(0, y, 0); return geo; }
  const circlePts = (cx, cz, r, n = 28, a0 = 0, a1 = TAU) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; });
  // Where a line through p with direction d crosses x = X (axis 0) or z = Z (axis 1).
  const cross = (p, q, axis, v) => { const d = [q[0] - p[0], q[1] - p[1]], t = (v - p[axis]) / d[axis]; return [p[0] + d[0] * t, p[1] + d[1] * t]; };

  function setup() {
    if (lastQ === null) lastQ = Arcade.gfx ? Arcade.gfx.start('pool', 2, -1) : 2; // Starts where this computer ended last time (Arcade.gfx); -1 is the extra-low step for the slowest computers.
    try { G = { r: new T.WebGLRenderer({ antialias: lastQ >= 0, powerPreference: 'high-performance', preserveDrawingBuffer: true }) }; } catch (e) { failed = true; G = null; return; }
    const r = G.r;
    // The graphics chip was reset (a phone or tablet that was away for a while): paint the table again once it is back.
    r.domElement.addEventListener('webglcontextrestored', () => { if (G && G.r === r) G.dirty = true; });
    r.setPixelRatio(1); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    G.q = 2; G.lag = 1 / 60; G.watch = 0; G.dirty = true;
    G.v = new T.Vector3(); G.v2 = new T.Vector3(); G.q4 = new T.Quaternion(); G.yAxis = new T.Vector3(0, 1, 0);
    const S = G.scene = new T.Scene();
    S.background = new T.Color('#0f0a07'); S.fog = new T.Fog('#0f0a07', 6, 14);
    G.cam = new T.PerspectiveCamera(52, W / H, 0.02, 30);
    G.light = [];
    // Reflections: a dark room with the three bright lamp bulbs over the table. The shiny balls show these as highlights.
    try {
      const pm = new T.PMREMGenerator(r), env = new T.Scene();
      env.add(new T.Mesh(new T.BoxGeometry(7, 3.4, 9), new T.MeshBasicMaterial({ color: '#3a2a20', side: T.BackSide })));
      const bulb = new T.MeshBasicMaterial({ color: new T.Color(14, 12.5, 10) });
      for (const z of [-0.62, 0, 0.62]) { const m = new T.Mesh(new T.BoxGeometry(0.26, 0.02, 0.32), bulb); m.position.set(0, 1.0, z); env.add(m); }
      const glow = new T.MeshBasicMaterial({ color: new T.Color(1.6, 1.2, 0.8) });
      for (const x of [-3.4, 3.4]) { const m = new T.Mesh(new T.BoxGeometry(0.05, 1.0, 1.6), glow); m.position.set(x, 1.2, -1.5); env.add(m); }
      const fl = new T.Mesh(new T.PlaneGeometry(7, 9), new T.MeshBasicMaterial({ color: '#1e5a3a' })); fl.rotation.x = -Math.PI / 2; fl.position.y = -0.2; env.add(fl);
      S.environment = pm.fromScene(env, 0.025).texture; pm.dispose();
    } catch (e) {}
    S.add(new T.HemisphereLight('#ffe8cc', '#2a1a10', 0.9));
    const spot = new T.SpotLight('#fff0d8', 26, 0, 0.86, 0.5, 2);
    spot.position.set(0, 1.7, 0); spot.target.position.set(0, 0, 0);
    S.add(spot, spot.target);

    /* Textures */
    const clothTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
      const rnd = seeded(3);
      for (let i = 0; i < 9000; i++) { const v = 118 + rnd() * 24; g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; g.fillRect(rnd() * w, rnd() * h, 1, 1 + rnd() * 2); }
    }, 10, 20);
    const clothCol = '#2c8a52';
    const M = G.m = {
      cloth: new T.MeshStandardMaterial({ color: new T.Color(clothCol).multiplyScalar(1.9), map: clothTex, roughness: 0.95, metalness: 0, envMapIntensity: 0.35 }),
      cushion: new T.MeshStandardMaterial({ color: new T.Color(clothCol).multiplyScalar(1.65), map: clothTex, roughness: 0.92, metalness: 0, envMapIntensity: 0.35 }),
    };
    const wood = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#3e170a'; g.fillRect(0, 0, w, h);
      const rnd = seeded(7);
      for (let i = 0; i < 120; i++) { g.strokeStyle = rnd() < 0.5 ? 'rgba(15,4,1,.32)' : 'rgba(120,52,22,.22)'; g.lineWidth = 0.6 + rnd() * 1.6; g.beginPath(); const y = rnd() * h; g.moveTo(0, y); for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.03 + i) * 2.5); g.stroke(); }
    }, 4, 4);
    M.wood = new T.MeshStandardMaterial({ map: wood, color: '#93705f', roughness: 0.3, metalness: 0, envMapIntensity: 0.55 });
    M.dark = new T.MeshBasicMaterial({ color: '#030202' });
    M.leather = new T.MeshStandardMaterial({ color: '#0d0907', roughness: 0.7, metalness: 0, envMapIntensity: 0.4 });
    M.pearl = new T.MeshStandardMaterial({ color: '#f1ebdd', roughness: 0.25, envMapIntensity: 1 });
    M.brass = new T.MeshStandardMaterial({ color: '#c8a15a', roughness: 0.3, metalness: 0.9, envMapIntensity: 1.2 });

    const table = new T.Group(); S.add(table);
    /* The cloth bed, with holes for the pockets. */
    const bedOut = [[-HX - 0.16, -HZ - 0.16], [HX + 0.16, -HZ - 0.16], [HX + 0.16, HZ + 0.16], [-HX - 0.16, HZ + 0.16]];
    const bed = new T.Mesh(flat(new T.ShapeGeometry(shapeOf(bedOut, POCKETS.map((P) => circlePts(P.x, P.z, P.hole, 28).reverse())), 2), 0), M.cloth);
    // The cloth texture is laid out in metres.
    const uv = bed.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5, uv.getY(i) * 0.5);
    table.add(bed);
    // Spots: the foot spot (where the rack goes) and the head spot.
    for (const z of [FOOT, HEAD]) { const s = new T.Mesh(flat(new T.CircleGeometry(0.007, 16), 0.0004), M.pearl); s.position.z = z; table.add(s); }

    /* Cushions: the rubber noses, covered in cloth, with angled jaws at the pockets. */
    const back = HX + CW, backZ = HZ + CW, TOPY = 0.037;
    const cush = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const sj = JAWS['s' + sx + sz], cj = JAWS['c' + sx + sz].long;
      cush.push([sj[0], cj[0], cross(cj[0], cj[1], 0, sx * back), cross(sj[0], sj[1], 0, sx * back)]);
    }
    for (const sz of [-1, 1]) {
      const l = JAWS['c-1' + sz].short, rgt = JAWS['c1' + sz].short;
      cush.push([l[0], rgt[0], cross(rgt[0], rgt[1], 1, sz * backZ), cross(l[0], l[1], 1, sz * backZ)]);
    }
    for (const pts of cush) {
      const geo = new T.ExtrudeGeometry(shapeOf(pts), { depth: TOPY - 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 3, curveSegments: 1 });
      flat(geo, 0.006);
      const m = new T.Mesh(geo, M.cushion); table.add(m);
    }
    G.cloth = [M.cloth, M.cushion];

    /* The wooden rails round the outside, cut out round the pockets. */
    const RW = 0.11, out = HX + CW + RW, outZ = HZ + CW + RW, rc = 0.05;
    const outer = [];
    for (const [cx, cz, a0] of [[out - rc, outZ - rc, 0], [-out + rc, outZ - rc, Math.PI / 2], [-out + rc, -outZ + rc, Math.PI], [out - rc, -outZ + rc, Math.PI * 1.5]]) outer.push(...circlePts(cx, cz, rc, 6, a0, a0 + Math.PI / 2));
    const hole = [];
    const arcAround = (P, from, to, rad) => {
      let a0 = Math.atan2(from[1] - P.z, from[0] - P.x), a1 = Math.atan2(to[1] - P.z, to[0] - P.x);
      // Go round the outside of the pocket (away from the table).
      const mid = Math.atan2(P.az, P.ax);
      let d = wrapA(a1 - a0); const test = wrapA(mid - a0);
      if ((d > 0) !== (test > 0) || Math.abs(test) > Math.abs(d)) d = d > 0 ? d - TAU : d + TAU;
      for (let i = 1; i < 18; i++) { const a = a0 + d * i / 18; hole.push([P.x + Math.cos(a) * rad, P.z + Math.sin(a) * rad]); }
    };
    // Walk round the inside edge: along each rail's back edge, round each pocket.
    const PK = (sx, sz) => POCKETS.find((P) => P.sx === sx && P.sz === sz);
    const corner = (sx, sz) => ({ long: cross(JAWS['c' + sx + sz].long[0], JAWS['c' + sx + sz].long[1], 0, sx * back), short: cross(JAWS['c' + sx + sz].short[0], JAWS['c' + sx + sz].short[1], 1, sz * backZ) });
    const side = (sx, sz) => cross(JAWS['s' + sx + sz][0], JAWS['s' + sx + sz][1], 0, sx * back);
    const loop = [];
    // Counter-clockwise seen from above, starting at the +x side pocket.
    loop.push(['pt', side(1, 1)], ['pt', corner(1, 1).long], ['arc', PK(1, 1), corner(1, 1).long, corner(1, 1).short], ['pt', corner(1, 1).short],
      ['pt', corner(-1, 1).short], ['arc', PK(-1, 1), corner(-1, 1).short, corner(-1, 1).long], ['pt', corner(-1, 1).long],
      ['pt', side(-1, 1)], ['arc', PK(-1, 0), side(-1, 1), side(-1, -1)], ['pt', side(-1, -1)],
      ['pt', corner(-1, -1).long], ['arc', PK(-1, -1), corner(-1, -1).long, corner(-1, -1).short], ['pt', corner(-1, -1).short],
      ['pt', corner(1, -1).short], ['arc', PK(1, -1), corner(1, -1).short, corner(1, -1).long], ['pt', corner(1, -1).long],
      ['pt', side(1, -1)], ['arc', PK(1, 0), side(1, -1), side(1, 1)]);
    for (const it of loop) { if (it[0] === 'pt') hole.push(it[1]); else arcAround(it[1], it[2], it[3], it[1].hole + 0.009); } // + the bevel, which grows into the hole.
    const railGeo = new T.ExtrudeGeometry(shapeOf(outer, [hole]), { depth: 0.13, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 3, curveSegments: 4 });
    flat(railGeo, -0.094);
    // Wood grain along the rails.
    const ru = railGeo.attributes.uv; for (let i = 0; i < ru.count; i++) ru.setXY(i, ru.getX(i) * 0.6, ru.getY(i) * 0.6);
    table.add(new T.Mesh(railGeo, M.wood));
    const RAIL_TOP = 0.044;
    // Pockets: a dark leather cup under each hole, and a leather cap on the rail round it.
    for (const P of POCKETS) {
      // It stops above the table's wooden body, so no wood shows inside the hole.
      const cup = new T.Mesh(new T.CylinderGeometry(P.hole, P.hole * 0.85, 0.085, 24, 1, false), new T.MeshBasicMaterial({ color: '#030202', side: T.BackSide }));
      cup.position.set(P.x, -0.0425, P.z); table.add(cup);
      const mid = Math.atan2(-P.az, P.ax); // three.js turns the ring round y, so z is flipped.
      const span = P.corner ? Math.PI * 1.22 : Math.PI * 1.02;
      const cap = new T.Mesh(new T.RingGeometry(P.hole + 0.004, P.hole + 0.032, 24, 1, mid - span / 2, span), M.leather);
      cap.rotation.x = -Math.PI / 2; cap.position.set(P.x, RAIL_TOP + 0.0006, P.z); table.add(cap);
    }
    // Diamonds (sights) on the rails.
    const dia = new T.CircleGeometry(0.0065, 4); dia.rotateX(-Math.PI / 2);
    const railMid = HX + CW + RW / 2, railMidZ = HZ + CW + RW / 2;
    for (let k = 1; k < 8; k++) { if (k === 4) continue; for (const sx of [-1, 1]) { const m = new T.Mesh(dia, M.pearl); m.position.set(sx * railMid, RAIL_TOP + 0.0005, -HZ + k * HZ / 4); m.scale.set(0.7, 1, 1.4); table.add(m); } }
    for (let k = 1; k < 4; k++) for (const sz of [-1, 1]) { const m = new T.Mesh(dia, M.pearl); m.position.set(-HX + k * HX / 2, RAIL_TOP + 0.0005, sz * railMidZ); m.scale.set(1.4, 1, 0.7); table.add(m); }
    // The body of the table and its legs, down to the floor.
    const FLOOR = -0.79;
    const apron = new T.Mesh(new T.BoxGeometry(out * 2 - 0.05, 0.22, outZ * 2 - 0.05), M.wood); apron.position.y = -0.2; table.add(apron);
    const plinth = new T.Mesh(new T.BoxGeometry(out * 2 - 0.02, 0.03, outZ * 2 - 0.02), M.wood); plinth.position.y = -0.315; table.add(plinth);
    for (const sx of [-1, 1]) for (const z of [-1, 0, 1]) {
      const leg = new T.Mesh(new T.CylinderGeometry(0.06, 0.045, -0.33 - FLOOR, 12), M.wood);
      leg.position.set(sx * (out - 0.1), (FLOOR - 0.33) / 2, z * (outZ - 0.12)); table.add(leg);
      const foot = new T.Mesh(new T.CylinderGeometry(0.07, 0.075, 0.05, 12), M.wood); foot.position.set(sx * (out - 0.1), FLOOR + 0.025, z * (outZ - 0.12)); table.add(foot);
    }

    /* The room */
    const room = G.room = new T.Group(); S.add(room);
    const planks = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#5a3a22'; g.fillRect(0, 0, w, h); const rnd = seeded(11);
      for (let y = 0; y < h; y += 32) for (let x = (y / 32) % 2 ? -64 : 0; x < w; x += 128) {
        const k = 0.75 + rnd() * 0.4; g.fillStyle = 'rgb(' + (110 * k | 0) + ',' + (72 * k | 0) + ',' + (44 * k | 0) + ')'; g.fillRect(x + 1, y + 1, 126, 30);
        for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(40,20,10,.25)'; g.fillRect(x + 2, y + 3 + rnd() * 26, 124, 1); }
      }
    }, 5, 5);
    const floor = new T.Mesh(flat(new T.PlaneGeometry(9, 11), FLOOR), new T.MeshStandardMaterial({ map: planks, roughness: 0.55, envMapIntensity: 0.6 }));
    room.add(floor);
    // A rug under the table.
    const rugTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#5a1e22'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c9a25a'; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28);
      g.lineWidth = 2; g.strokeRect(28, 28, w - 56, h - 56);
      const rnd = seeded(12); for (let i = 0; i < 3000; i++) { g.fillStyle = 'rgba(0,0,0,' + (rnd() * 0.15).toFixed(2) + ')'; g.fillRect(rnd() * w, rnd() * h, 1, 1); }
    });
    const rug = new T.Mesh(flat(new T.PlaneGeometry(2.7, 3.9), FLOOR + 0.004), new T.MeshStandardMaterial({ map: rugTex, roughness: 0.95 })); room.add(rug);
    const wallTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#2d4034'; g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 32) { g.fillStyle = 'rgba(255,230,180,.05)'; g.fillRect(x, 0, 14, h); }
    }, 8, 2);
    const wallM = new T.MeshStandardMaterial({ map: wallTex, roughness: 0.9 }), panelM = new T.MeshStandardMaterial({ color: '#3b2416', roughness: 0.6 });
    for (const [x, z, ry, len] of [[0, -4.2, 0, 7], [0, 4.6, Math.PI, 7], [-3.3, 0, Math.PI / 2, 9], [3.3, 0, -Math.PI / 2, 9]]) {
      const wall = new T.Mesh(new T.PlaneGeometry(len, 3.2), wallM); wall.position.set(x, FLOOR + 1.6, z); wall.rotation.y = ry; room.add(wall);
      const pan = new T.Mesh(new T.BoxGeometry(len, 0.9, 0.04), panelM); pan.position.set(x, FLOOR + 0.45, z); pan.rotation.y = ry; pan.translateZ(0.02); room.add(pan);
    }
    // A cue rack on the wall, with cues, and a bead score wire.
    const deco = G.deco = new T.Group(); room.add(deco);
    const rack = new T.Mesh(new T.BoxGeometry(0.06, 1.3, 0.9), M.wood); rack.position.set(-3.26, FLOOR + 1.15, -1.0); deco.add(rack);
    const cueTex = makeCueTex();
    for (let i = 0; i < 6; i++) {
      const c = new T.Mesh(new T.CylinderGeometry(0.006, 0.014, 1.45, 8), new T.MeshStandardMaterial({ map: cueTex, roughness: 0.4 }));
      c.position.set(-3.2, FLOOR + 0.78, -1.32 + i * 0.13); deco.add(c);
    }
    const wire = new T.Mesh(new T.CylinderGeometry(0.003, 0.003, 2.2, 4), M.brass); wire.rotation.z = Math.PI / 2; wire.position.set(0, FLOOR + 2.0, -4.15); deco.add(wire);
    for (let i = 0; i < 20; i++) { const bead = new T.Mesh(new T.SphereGeometry(0.03, 8, 6), i < 10 ? M.pearl : M.leather); bead.rotation.z = Math.PI / 2; bead.position.set(-1.05 + i * 0.07 + (i >= 10 ? 0.55 : 0) - (i < 4 ? 0 : 0), FLOOR + 2.0, -4.15); bead.scale.set(1, 0.7, 1); deco.add(bead); }
    // Framed pictures: a sunset sea and a mountain.
    const art = (paint, x, y, z, ry, w, h) => {
      const tex = canvasTex(128, 96, paint);
      const f = new T.Mesh(new T.BoxGeometry(w + 0.08, h + 0.08, 0.03), new T.MeshStandardMaterial({ color: '#c49a4a', roughness: 0.4, metalness: 0.6 }));
      const p = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
      p.position.z = 0.017; f.add(p); f.position.set(x, y, z); f.rotation.y = ry; deco.add(f);
    };
    art((g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffb36b'); gr.addColorStop(0.55, '#ff6b5a'); gr.addColorStop(0.56, '#1f4a7a'); gr.addColorStop(1, '#0f2440'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#ffe08a'; g.beginPath(); g.arc(w / 2, h * 0.55, 14, Math.PI, 0); g.fill(); }, 3.27, FLOOR + 1.7, 0.8, -Math.PI / 2, 0.9, 0.65);
    art((g, w, h) => { g.fillStyle = '#9fd0ff'; g.fillRect(0, 0, w, h); g.fillStyle = '#5b6b8a'; g.beginPath(); g.moveTo(0, h); g.lineTo(40, 30); g.lineTo(70, 60); g.lineTo(95, 20); g.lineTo(w, h); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(95, 20); g.lineTo(84, 38); g.lineTo(104, 36); g.fill(); g.fillStyle = '#2f7a4a'; g.fillRect(0, h - 14, w, 14); }, 1.4, FLOOR + 1.75, -4.17, 0, 0.8, 0.6);
    art((g, w, h) => { g.fillStyle = '#20203a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) { g.fillStyle = COLS[1 + i]; g.beginPath(); g.arc(20 + i * 17, 48 + Math.sin(i) * 14, 9, 0, TAU); g.fill(); } }, -1.4, FLOOR + 1.75, -4.17, 0, 0.7, 0.55);

    /* The lamp over the table */
    const lamp = G.lamp = new T.Group(); S.add(lamp);
    const shadeM = new T.MeshStandardMaterial({ color: '#173a28', roughness: 0.35, metalness: 0.5, envMapIntensity: 1 });
    const shade = new T.Mesh(new T.BoxGeometry(0.36, 0.12, 1.55), shadeM); shade.position.y = 0.98; lamp.add(shade);
    for (const sx of [-1, 1]) { const tr = new T.Mesh(new T.BoxGeometry(0.012, 0.02, 1.57), M.brass); tr.position.set(sx * 0.185, 0.925, 0); lamp.add(tr); }
    G.lampGlow = new T.Mesh(new T.PlaneGeometry(0.33, 1.5), new T.MeshBasicMaterial({ color: new T.Color(2.4, 2.1, 1.7), transparent: true, opacity: 0.8 }));
    G.lampGlow.rotation.x = Math.PI / 2; G.lampGlow.position.y = 0.918; lamp.add(G.lampGlow);
    for (const z of [-0.6, 0.6]) { const rod = new T.Mesh(new T.CylinderGeometry(0.004, 0.004, 1.4, 4), M.brass); rod.position.set(0, 1.7, z); lamp.add(rod); }

    /* The balls */
    const ballGeo = new T.SphereGeometry(R, 32, 22);
    const shadowTex = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,.8)'); gr.addColorStop(0.45, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
    shadowTex.wrapS = shadowTex.wrapT = T.ClampToEdgeWrapping;
    const shadowGeo = flat(new T.PlaneGeometry(R * 3.4, R * 3.4), 0);
    const shadowM = new T.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.75 });
    G.balls = []; G.ballMats = [];
    for (let n = 0; n < 16; n++) {
      const tex = ballTex(n);
      const mats = [
        new T.MeshPhysicalMaterial({ map: tex, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.1 }),
        new T.MeshStandardMaterial({ map: tex, roughness: 0.14, envMapIntensity: 1.1 }),
      ];
      const m = new T.Mesh(ballGeo, mats[0]);
      // Start with the numbers turned up a bit, like a real rack.
      m.rotation.set(-Math.PI / 2 + (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 0.9);
      const sh = new T.Mesh(shadowGeo, shadowM); sh.renderOrder = 1;
      S.add(m, sh);
      G.balls.push({ m, sh, fall: null }); G.ballMats.push(mats);
    }
    /* The cue */
    const cue = G.cue = new T.Mesh(new T.CylinderGeometry(0.0062, 0.0145, CUE_LEN, 16, 1), new T.MeshStandardMaterial({ map: cueTex, roughness: 0.35, envMapIntensity: 0.9 }));
    S.add(cue);
    quality(lastQ);
  }
  // A cue's look along its length: blue tip, white ferrule, light maple shaft, a brass joint, a dark wrapped butt.
  function makeCueTex() {
    const c = document.createElement('canvas'); c.width = 8; c.height = 512; const g = c.getContext('2d');
    // The canvas top is the tip (the cylinder's top).
    const band = (a, b, col) => { g.fillStyle = col; g.fillRect(0, a * 512, 8, (b - a) * 512); };
    band(0, 1, '#e3c590');
    const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, 'rgba(255,240,210,.25)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 8, 512);
    band(0, 0.008, '#2c6ecb'); band(0.008, 0.024, '#f4efe4');
    band(0.5, 0.512, '#d6b46a'); band(0.512, 0.62, '#3a1d0f'); band(0.62, 0.64, '#e9e1cf'); band(0.64, 0.86, '#1a1a1f');
    for (let y = 0.64; y < 0.86; y += 0.006) band(y, y + 0.002, '#2a2a31');
    band(0.86, 0.985, '#3a1d0f'); band(0.985, 1, '#0d0d0d');
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }
  // A ball's picture, wrapped round it: the colour (or a stripe band), and a white circle with the number on two sides.
  function ballTex(n) {
    return canvasTex(512, 256, (g, w, h) => {
      const col = COLS[n];
      g.fillStyle = n >= 9 || n === 0 ? '#f6f2e6' : col; g.fillRect(0, 0, w, h);
      if (n >= 9) { g.fillStyle = col; g.fillRect(0, h * 0.27, w, h * 0.46); }
      if (n === 0) {
        g.fillStyle = '#c8202a';
        for (const [u, v] of [[0.0, 0.5], [0.25, 0.5], [0.5, 0.5], [0.75, 0.5]]) { g.beginPath(); g.ellipse(u * w, v * h, 9, 9, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(u * w + w, v * h, 9, 9, 0, 0, TAU); g.fill(); }
        g.fillRect(0, 0, w, 5); g.fillRect(0, h - 5, w, 5);
        return;
      }
      for (const u of [0.25, 0.75]) {
        g.fillStyle = '#f6f2e6'; g.beginPath(); g.ellipse(u * w, h / 2, 30, 30, 0, 0, TAU); g.fill();
        g.fillStyle = '#111111'; g.font = 'bold ' + (n >= 10 ? 32 : 38) + 'px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(n), u * w, h / 2 + 2);
        if (n === 6 || n === 9) g.fillRect(u * w - 9, h / 2 + 20, 18, 3); // So a 6 and a 9 can be told apart.
      }
    }, 1, 1);
  }
  // Slow phones get fewer extras: 1 turns off the glossy coat on the balls and the room's details, 0 draws fewer pixels too.
  function quality(q) {
    G.q = q; game.lowest = q <= -1;
    G.balls.forEach((v, n) => { v.m.material = G.ballMats[n][q >= 2 ? 0 : 1]; });
    G.deco.visible = q >= 1;
    G.dirty = true;
  }

  // For tests: the game object and the physics.
  game._t = PHYS;
  Object.defineProperty(game, '_G', { get: () => G });
  if (/[?&]pooltest\b/.test(location.search) || window.POOL_NO_3D) window.POOL = game;
  // Camera zoom: the mouse wheel on a computer, two fingers (pinch) on a phone.
  const cv = typeof document.getElementById === 'function' && document.getElementById('cv');
  if (cv) {
    const mine = () => { const c = Arcade.current(); return c && c.id === 'pool' && game.phase && game.phase !== 'menu' && game.view === '3d'; };
    cv.addEventListener('wheel', (e) => { if (!mine()) return; e.preventDefault(); game.zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0015)); }, { passive: false });
    const fingers = new Map();
    let pinch0 = 0, zoom0 = 1;
    const gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    // Capture on the parent runs before the game's own finger handling, so a second finger never aims or presses a button.
    const host = cv.parentElement || cv;
    host.addEventListener('pointerdown', (e) => {
      if (e.target !== cv || e.pointerType !== 'touch') return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 2 && mine()) {
        game.pinch = true; pinch0 = gap(); zoom0 = game.camZoom;
        if (game.drag && game.drag.kind === 'power') game.aim.p = 0; // never shoot by accident
        if (game.drag && game.drag.kind === 'aim' && game.drag.a0 !== undefined) game.aim.a = game.drag.a0;
        game.drag = null;
      }
    }, true);
    host.addEventListener('pointermove', (e) => {
      if (!fingers.has(e.pointerId)) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (game.pinch && fingers.size === 2 && pinch0 > 0) { game.camZoom = clamp(zoom0 * pinch0 / Math.max(10, gap()), 0.6, 1.6); }
    }, true);
    const up = (e) => { fingers.delete(e.pointerId); if (!fingers.size) game.pinch = false; };
    host.addEventListener('pointerup', up, true); host.addEventListener('pointercancel', up, true);
  }
  Arcade.register('pool', game);
})();
