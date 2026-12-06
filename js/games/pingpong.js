/* Ping Pong 3D. Loaded on demand by js/arcade.js the first time the game is opened.
   Real table tennis against an extra hard computer player, drawn in 3D with three.js (js/vendor, only downloaded for the 3D games).
   One mode only: you against the computer, first to 11 (win by 2), best of 3 games. Serve changes every 2 points, every point at 10-10.

   The ball physics are worked out here, not by three.js, in metres and seconds, at real size and speed:
   - a 40 mm ball with air drag (a ping pong ball slows down a lot) and the Magnus force from spin: topspin dips, backspin floats,
     side spin curves;
   - the table bounce has friction, so spin changes the bounce: topspin kicks on, backspin checks up;
   - a ball that clips the top of the net slows down and pops up; a lower one hits the net and drops.
   Your bat follows the mouse or your finger. How fast you swing it forward sets the power and the topspin, a sideways swing aims
   and adds side spin. Spin coming at you throws your return off: topspin flies long off a slow bat, backspin drops into the net.
   A fast swing brushes through the spin, but a fast swing is less accurate. Hit the ball off the edge of the bat and it goes wild.
   Points for the leaderboard: 1 for every point you win, 10 for every game you win, 40 more for winning the match. */
(() => {
  const { ctx, C, clamp, font, setScore, over } = Arcade;

  let T = null, failed = false;
  const here = document.currentScript ? document.currentScript.src : location.href;
  if (!window.PP_NO_3D) import(new URL('../vendor/three.module.min.js', here).href).then((m) => { T = m; }, () => { failed = true; });

  const W = 400, H = 640;
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth01 = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const accColor = (a) => a >= 100 ? '#7dff6b' : a >= 90 ? '#b8e65c' : a >= 60 ? '#ffd56b' : a >= 30 ? '#ffb347' : '#ff5a5a';
  const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.73; // About a normal spread, size 1.
  const other = (s) => (s === 'p' ? 'c' : 'p');

  /* ---------- The table and the ball ---------- */
  // A real table: 2.74 m by 1.525 m, 76 cm high, net 15.25 cm. The long side runs along z: you are at +z, the computer at -z.
  const TY = 0.76, TL = 1.37, TW = 0.7625, NET_H = 0.1525, NET_OUT = 0.1525, R = 0.02;
  // Your serve: the ball is thrown about 1 m above the table. Hit it halfway down (a band ACC_BAND either side) for accuracy 100.
  const TOSS_VY = 4.5, ACC_BAND = 0.04;
  const GRAV = 9.81;
  const KD = 0.12; // Air drag: 0.5 x air density x drag coefficient x area / mass. A ping pong ball falls no faster than 9 m/s.
  const KM = 0.0032; // Magnus force from spin.
  const SPIN_FADE = 0.3; // The air slows the spin down a little every second.
  const E_TABLE = 0.88, MU_TABLE = 0.25; // Table bounce and grip.
  const BAT_R = 0.08, REACH = BAT_R + R; // A bat blade is about 15 cm across.
  const SUB = 1 / 600; // Physics step.
  const AI_SPEED = 4.0, AI_REACT = 0.1; // How fast the computer moves (m/s) and how long it takes to read your shot (s).
  const CAM = { p: [0, TY + 0.78, TL + 1.8], l: [0, TY - 0.5, -0.9], fov: 64 };

  // One small step of a flying ball. hit(kind, side) is told about every bounce: 'table', 'net' (into it), 'clip' (over the top), 'floor'.
  function stepBall(b, dt, hit) {
    const px = b.x, py = b.y, pz = b.z;
    const sp = Math.hypot(b.vx, b.vy, b.vz);
    const ax = -KD * sp * b.vx + KM * (b.wy * b.vz - b.wz * b.vy);
    const ay = -GRAV - KD * sp * b.vy + KM * (b.wz * b.vx - b.wx * b.vz);
    const az = -KD * sp * b.vz + KM * (b.wx * b.vy - b.wy * b.vx);
    b.vx += ax * dt; b.vy += ay * dt; b.vz += az * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    const f = 1 - SPIN_FADE * dt; b.wx *= f; b.wy *= f; b.wz *= f;
    // The net
    if (pz !== 0 && (pz > 0) !== (b.z > 0) && Math.abs(b.x) < TW + NET_OUT && b.y - R < TY + NET_H && b.y > TY) {
      if (b.y < TY + NET_H - R * 0.3) {
        b.z = Math.sign(pz) * R * 1.05; b.vz *= -0.1; b.vx *= 0.3; b.vy = Math.min(b.vy, 0) * 0.3; b.wx *= 0.2; b.wy *= 0.2; b.wz *= 0.2;
        if (hit) hit('net', Math.sign(pz));
      } else {
        b.vz *= 0.55; b.vx *= 0.8; b.vy = Math.abs(b.vy) * 0.4 + 0.5 + Math.random() * 0.3;
        if (hit) hit('clip', Math.sign(pz));
      }
    }
    // The table top
    if (py >= TY + R && b.y < TY + R && Math.abs(b.x) <= TW && Math.abs(b.z) <= TL) {
      b.y = TY + R;
      bounce(b);
      if (hit) hit('table', b.z > 0 ? 1 : -1);
    }
    // The floor
    if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy) * 0.6; b.vx *= 0.8; b.vz *= 0.8; if (hit) hit('floor', 0); }
  }

  // The ball bounces on the table. The ball is a hollow sphere. Friction at the touching point pushes the ball towards rolling,
  // up to what the table's grip allows, and changes the spin the same amount.
  function bounce(b) {
    const vin = Math.abs(b.vy);
    b.vy = vin * E_TABLE;
    const N = (1 + E_TABLE) * vin;
    const ux = b.vx + R * b.wz, uz = b.vz - R * b.wx, u = Math.hypot(ux, uz);
    if (u < 1e-6) return;
    const dv = Math.min(0.4 * u, MU_TABLE * N);
    const dvx = -ux / u * dv, dvz = -uz / u * dv;
    b.vx += dvx; b.vz += dvz;
    b.wx += -1.5 * dvz / R; b.wz += 1.5 * dvx / R;
  }

  // Where a ball flies, without changing anything: a list of what it hits. Stops after `until` table bounces,
  // at the net, or when it drops below the table.
  function trial(b0, until, maxT = 2.5) {
    const b = { ...b0 }, ev = [];
    let stop = false, tables = 0, t = 0;
    const dt = 1 / 400;
    const hit = (k) => {
      if (k === 'table') { ev.push({ k, x: b.x, z: b.z, t }); if (++tables >= until) stop = true; }
      else if (k === 'net') { ev.push({ k, x: b.x, z: b.z, t }); stop = true; }
      else if (k === 'clip') ev.push({ k, x: b.x, z: b.z, t });
      else if (k === 'floor') stop = true;
    };
    while (!stop && t < maxT) {
      const pz = b.z;
      stepBall(b, dt, hit); t += dt;
      if ((pz > 0) !== (b.z > 0) && pz !== 0) ev.over = b.y - R - (TY + NET_H); // How far over the net it went.
      if (!stop && b.vy < 0 && b.y < TY - 0.1) { ev.push({ k: 'low', x: b.x, z: b.z, t }); break; }
    }
    return ev;
  }

  // The shot that sends a ball from pos to land on (tx, tz), at a set speed along the table and with a set spin
  // (top: topspin in rad/s, minus for backspin; side: side spin). Finds how high to aim by trying (bisection).
  // Side spin curves the ball, so it aims a little to the other side and tries again.
  function aim(pos, tx, tz, speed, top, side) {
    let ax = tx, shot = null;
    for (let n = 0; n < 3; n++) {
      shot = aimAt(pos, ax, tz, tx, speed, top, side);
      const e = trial(shot, 1).find((q) => q.k !== 'clip');
      if (!e || e.k === 'net' || Math.abs(e.x - tx) < 0.02) break;
      ax += (tx - e.x) * clamp(Math.abs(tz - pos.z) / Math.max(0.3, Math.abs(e.z - pos.z)), 0.5, 1.5);
    }
    return shot;
  }
  function aimAt(pos, tx, tz, realX, speed, top, side) {
    let dx = tx - pos.x, dz = tz - pos.z;
    const L = Math.hypot(realX - pos.x, dz) || 1, l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const base = { x: pos.x, y: pos.y, z: pos.z, vx: dx * speed, vy: 0, vz: dz * speed, wx: top * dz, wy: side, wz: -top * dx };
    let lo = -12, hi = 7;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2, ev = trial({ ...base, vy: mid }, 1), e = ev.find((q) => q.k !== 'clip');
      // Clipping the net counts as hitting it, so shots aim to clear it.
      const s = !e || e.k === 'net' || ev.some((q) => q.k === 'clip') || (ev.over !== undefined && ev.over < 0.025) ? -1 : Math.hypot(e.x - pos.x, e.z - pos.z) * Math.sign((e.z - pos.z) * dz);
      if (s < L) lo = mid; else hi = mid;
    }
    base.vy = hi; // If the spot can't be reached at this speed, this one clears the net and goes long.
    return base;
  }

  // A serve: it must bounce on the server's side, then on the other side. dir is where it goes: -1 towards the computer, 1 towards you.
  // depth: how far past the net the second bounce should land. Tries a few speeds and first bounces all along the server's half,
  // and keeps the one that lands nearest the spot, clears the net by at least 3 cm, stays low and is closest to the asked speed.
  function serveAim(pos, dir, tx, depth, speed, top, side) {
    let best = null;
    for (const f of [1, 0.9, 1.1, 0.8, 1.25, 0.7, 1.4, 1.6, 0.6, 0.5, 0.42, 0.35]) { // Slower ones too: a serve hit high up needs them.
      for (let k = 0.9; k >= 0.2; k -= 0.05) {
        const z1 = -dir * TL * k, x1 = pos.x + (tx - pos.x) * 0.3;
        const s = aimAt(pos, x1, z1, x1, speed * f, top, side);
        const all = trial(s, 2, 3), ev = all.filter((q) => q.k !== 'clip'), a = ev[0], b = ev[1];
        let cost = 99 + k;
        if (a && a.k === 'table' && Math.sign(a.z) === -dir && b && b.k === 'table' && Math.sign(b.z) === dir) {
          cost = Math.abs(Math.abs(b.z) - depth) + Math.abs(b.x - tx) * 0.5 + Math.abs(f - 1) * 0.3 + Math.max(0, all.over - 0.12) * 2;
          if (all.length > ev.length || !(all.over >= 0.03)) cost += 5;
        }
        if (!best || cost < best.cost) best = { s, cost };
      }
      if (best.cost < 0.5) break;
    }
    // Nothing lands? Aim nearer the middle with less side spin, like a player playing it safe.
    if (best.cost >= 99 && (Math.abs(tx) > 0.1 || Math.abs(side) > 20)) return serveAim(pos, dir, tx * 0.5, depth, speed, top, side * 0.5);
    return best.s;
  }

  /* ---------- Pointer to bat ---------- */
  // Across: the full width of the screen is a step of about a metre to each side, and the camera follows you (see cam in update).
  // Up and down: the bottom of the screen is well behind the table, higher up reaches over the table for short balls.
  function screenToTable(sx, sy) {
    const nx = (sx / W) * 2 - 1, fy = sy / H;
    return { x: clamp(nx * 1.05, -0.95, 0.95), z: clamp(TL + 0.6 - (0.95 - fy) * 2.3, 0.35, TL + 0.6) };
  }
  let touchy = false; // The last pointer was a finger: then the bat sits a bit above it, so the finger doesn't hide it.
  if (typeof window.addEventListener === 'function') window.addEventListener('pointerdown', (e) => { touchy = e.pointerType === 'touch'; }, true);

  /* ---------- The game ---------- */
  const game = {
    W, H, color: 'var(--cyan)', title: 'Ping Pong', label: 'Points', quietScore: true,
    hint: 'Move the mouse or your finger to move the bat. Swing it forward (up the screen) through the ball to hit: a faster swing hits harder with more topspin, a sideways swing aims and adds side spin. Watch the spin coming at you! To serve, tap or click to throw the ball up, then swing up through it when it passes 100 on the accuracy bar. Or <kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> to move and <kbd>Space</kbd> to throw up and swing. First to 11, best of 3 games. <kbd>P</kbd> to pause',
    reset() {
      this.t = 0; this.keys = {};
      this.score = { p: 0, c: 0 }; this.games = { p: 0, c: 0 }; this.gameNo = 0; this.pts = 0; setScore(0);
      this.first = Math.random() < 0.5 ? 'p' : 'c';
      this.bat = { x: 0, y: TY + 0.15, z: TL + 0.45, tx: 0, tz: TL + 0.45, hist: [], swing: 0, kz: 0 };
      this.ai = { x: 0, y: TY + 0.15, z: -TL - 0.5, tx: 0, tz: -TL - 0.5, react: 0, swing: 0, swingType: 'drive', serveT: 0 };
      this.ball = { x: 0, y: TY + 0.1, z: TL + 0.3, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, held: true };
      this.cam = { x: 0, v: 0 };
      this.nextGame = false; this.ending = null;
      this.newPoint();
      this.flash = null; this.msg = null;
      this.say('EXTRA HARD', 'First to 11, best of 3 games', '#ff8a3d', 2.4, true);
    },
    serverNow() {
      const n = this.score.p + this.score.c, first = this.gameNo % 2 ? other(this.first) : this.first;
      const turn = n < 20 ? Math.floor(n / 2) % 2 : n % 2;
      return turn ? other(first) : first;
    },
    newPoint() {
      const s = this.serverNow();
      this.phase = 'play';
      this.rally = { server: s, inServe: true, hitter: null, bounces: [], net: false, netHit: false, shots: 0 };
      const b = this.ball;
      Object.assign(b, { vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, held: true });
      this.prevRel = null; this.prevA = null;
      const ai = this.ai;
      if (s === 'c') {
        ai.serveX = (Math.random() - 0.5) * 0.9; ai.tx = ai.serveX; ai.tz = -TL - 0.28; ai.serveT = 1.1 + Math.random() * 0.6; ai.react = 0;
      } else { ai.tx = 0; ai.tz = -TL - 0.55; ai.react = 0; }
      this.placeHeld();
    },
    // A ball waiting to be served sits in the server's hand.
    placeHeld() {
      const b = this.ball;
      if (!b.held) return;
      if (this.rally.server === 'p') { b.x = this.bat.tx; b.z = Math.max(this.bat.tz - 0.18, TL + 0.06); b.y = TY + 0.1; }
      else { b.x = this.ai.x + 0.02; b.z = -TL - 0.12; b.y = TY + 0.1; }
    },
    toss() {
      const b = this.ball, bat = this.bat;
      if (this.phase !== 'play' || !b.held) return;
      if (this.rally.server === 'p') { b.x = bat.tx; b.z = Math.max(bat.tz - 0.18, TL + 0.06); b.y = TY + 0.1; }
      b.held = false; b.vx = 0; b.vz = 0; b.vy = this.rally.server === 'p' ? TOSS_VY : 2.3; b.wx = b.wy = b.wz = 0;
      if (this.rally.server === 'p') { // How high will it go? The accuracy bar runs from there down to the table.
        const c = { ...b }; let top = c.y;
        for (let i = 0; i < 1200 && c.vy > 0; i++) { stepBall(c, 1 / 600, () => {}); top = Math.max(top, c.y); }
        this.tossTop = top;
      }
      this.prevRel = null; this.prevA = null;
    },
    // Your serve: is the ball in the air waiting to be hit?
    serving() { const r = this.rally; return this.phase === 'play' && r && r.server === 'p' && r.hitter === null; },
    // You missed the ball on your serve: no point lost, it comes back to your hand.
    serveAgain() {
      Object.assign(this.ball, { vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, held: true });
      this.prevRel = null; this.placeHeld();
      this.flash = { text: 'MISSED IT. TRY AGAIN', color: '#ffd56b', t: 1.2 };
    },

    /* ---------- Input ---------- */
    point(p) {
      const q = screenToTable(p.x, p.y - (touchy ? 46 : 0));
      const bat = this.bat;
      if (this.serving()) q.z = Math.max(q.z, TL + 0.24); // Serve from behind the end of the table.
      bat.tx = q.x; bat.tz = q.z;
      bat.hist.push({ t: performance.now(), x: q.x, z: q.z });
      if (bat.hist.length > 24) bat.hist.shift();
    },
    press(down) {
      if (down && this.serving() && this.ball.held) this.tossNext = true;
    },
    key(e, down) {
      this.keys[e.code] = down;
      if (down && e.code === 'Space' && !e.repeat) {
        if (this.serving() && this.ball.held) this.tossNext = true;
        else this.bat.kz = 0.18; // A quick forward swing.
      }
    },
    // How fast the bat moves now (m/s), from the last few pointer positions.
    batVel() {
      const now = performance.now(), h = this.bat.hist.filter((s) => now - s.t < 80);
      if (h.length < 2) return { x: 0, z: 0 };
      const a = h[0], b = h[h.length - 1], dt = Math.max(now - a.t, 16) / 1000;
      return { x: (b.x - a.x) / dt, z: (b.z - a.z) / dt };
    },

    /* ---------- Playing ---------- */
    update(dt) {
      this.t += dt;
      const bat = this.bat, ai = this.ai;
      // Keys move the bat. Space swings it forward and back.
      const k = this.keys;
      const kx = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0), kz = (k.ArrowDown || k.KeyS ? 1 : 0) - (k.ArrowUp || k.KeyW ? 1 : 0);
      if (kx || kz || bat.kz) {
        let z = bat.tz + kz * 2.2 * dt;
        if (bat.kz > 0) { z -= 6 * dt; bat.kz -= 6 * dt; if (bat.kz <= 0) { bat.kz = 0; bat.back = 0.18; } }
        else if (bat.back > 0) { z += 3 * dt; bat.back -= 3 * dt; }
        bat.tx = clamp(bat.tx + kx * 2.6 * dt, -0.95, 0.95); bat.tz = clamp(z, 0.35, TL + 0.6);
        bat.hist.push({ t: performance.now(), x: bat.tx, z: bat.tz }); if (bat.hist.length > 24) bat.hist.shift();
      }
      if (this.phase !== 'play') {
        this.wait -= dt;
        if (this.wait <= 0) {
          if (this.phase === 'end') { const e = this.ending; this.ending = null; this.phase = 'over'; over(e.score, e.msg, e.title); return; }
          if (this.nextGame) { this.nextGame = false; this.score = { p: 0, c: 0 }; this.gameNo++; }
          this.newPoint();
        }
      }
      if (this.tossNext) { this.tossNext = false; this.toss(); }
      // While you serve, the bat lines up with the ball by itself: only your timing and swing count.
      // (Your sideways swing still aims the serve: it comes from the pointer, see batVel.)
      if (this.serving() && !this.ball.held) bat.tx = this.ball.x;
      if (this.flash) { this.flash.t -= dt; if (this.flash.t <= 0) this.flash = null; }
      if (this.msg) { this.msg.t -= dt; if (this.msg.t <= 0) this.msg = null; }
      const n = Math.max(1, Math.round(dt / SUB)), sdt = dt / n;
      const bx0 = bat.x, bz0 = bat.z;
      for (let i = 1; i <= n; i++) {
        bat.x = lerp(bx0, bat.tx, i / n); bat.z = lerp(bz0, bat.tz, i / n);
        this.stepAI(sdt);
        this.stepBall(sdt);
      }
      // The bat's height follows the ball when it comes near, like a real player bends down or reaches up.
      const b = this.ball;
      // When you serve, the bat waits just under the tossed ball so you can see it.
      const want = this.serving() && !b.held ? clamp(b.y - 0.15, TY - 0.08, TY + 0.45)
        : Math.abs(b.z - bat.z) < 1.3 && b.vz > -0.5 ? clamp(b.y, TY - 0.08, TY + 0.75) : TY + 0.15;
      bat.y = lerp(bat.y, want, 1 - Math.exp(-dt * 18));
      const aw = Math.abs(b.z - ai.z) < 1.3 && b.vz < 0.5 ? clamp(b.y, TY - 0.08, TY + 0.75) : TY + 0.18;
      ai.y = lerp(ai.y, aw, 1 - Math.exp(-dt * 18));
      bat.swing = Math.max(0, bat.swing - dt); ai.swing = Math.max(0, ai.swing - dt);
      // The camera follows your bat sideways on a soft spring: no jerks, no overshoot.
      const om = 2 / 0.16, xx = om * dt, ex = 1 / (1 + xx + 0.48 * xx * xx + 0.235 * xx * xx * xx);
      const cd = this.cam.x - bat.x * 0.75, ct = (this.cam.v + om * cd) * dt;
      this.cam.v = (this.cam.v - om * ct) * ex; this.cam.x = bat.x * 0.75 + (cd + ct) * ex;
    },

    stepAI(dt) {
      const ai = this.ai, b = this.ball, r = this.rally;
      if (ai.react > 0) { ai.react -= dt; if (ai.react <= 0) this.planAI(); }
      // Serving: throw the ball up, hit it on the way down.
      if (this.phase === 'play' && r.server === 'c' && r.inServe && r.hitter === null) {
        if (b.held) { ai.serveT -= dt; if (ai.serveT <= 0) this.toss(); }
        else if (b.vy < 0 && b.y < TY + 0.2) this.aiServe();
      }
      const dx = ai.tx - ai.x, dz = ai.tz - ai.z, d = Math.hypot(dx, dz), step = AI_SPEED * dt;
      if (d > step) { ai.x += dx / d * step; ai.z += dz / d * step; } else { ai.x = ai.tx; ai.z = ai.tz; }
    },

    stepBall(dt) {
      const b = this.ball, bat = this.bat, ai = this.ai;
      if (b.held) { this.placeHeld(); return; }
      stepBall(b, dt, (kind, side) => this.event(kind, side));
      if (this.phase !== 'play') return;
      // Did the ball and your bat meet? The ball crossed the bat's plane (or the bat swung through the ball), close enough sideways.
      const rel = b.z - bat.z;
      if (this.prevRel !== null && this.prevRel < 0 && rel >= 0) {
        const kind = this.canHit('p');
        if (kind && Math.abs(b.x - bat.x) < REACH && this.heightOk()) this.playerHit(kind);
      }
      this.prevRel = rel;
      // The computer also reaches for a slow ball that stops short of its bat.
      const relA = ai.z - b.z;
      if ((this.prevA !== null && this.prevA < 0 && relA >= 0) || (Math.abs(b.vz) < 2 && Math.hypot(b.x - ai.x, relA) < REACH * 0.8)) {
        if (this.canHit('c') === 'rally' && Math.abs(b.x - ai.x) < REACH && this.heightOk()) this.aiHit();
      }
      this.prevA = relA;
      if (this.serving() && !b.held && b.vy < 0 && b.y < TY - 0.06) return this.serveAgain();
      if (this.phase === 'play' && (b.y < TY - 0.3 || Math.abs(b.z) > 5 || Math.abs(b.x) > 4)) this.out();
    },
    heightOk() {
      const b = this.ball;
      const top = this.serving() ? Math.max(TY + 0.85, (this.tossTop || 0) + 0.05) : TY + 0.85; // Your serve: anywhere up the throw.
      return b.y > TY - 0.12 && b.y < top && (Math.abs(b.z) > TL || b.y > TY + R * 0.5);
    },
    canHit(who) {
      const r = this.rally;
      if (this.phase !== 'play') return false;
      if (r.inServe && r.server === who && r.hitter === null && !this.ball.held) return 'serve';
      if (!r.inServe && r.hitter === other(who) && r.bounces.length === 1 && r.bounces[0] === who) return 'rally';
      return false;
    },

    // How accurate your serve is if you hit the ball now: 100 in a small band halfway down, falling to 0 at the top of the
    // throw and at the height of the table. On the way up it is 0 (the real rule: hit it on the way down).
    serveAccuracy() {
      const b = this.ball, half = ((this.tossTop || TY + 1) - TY) / 2;
      if (b.vy > 0) return 0;
      const d = Math.abs(b.y - (TY + half));
      if (d <= ACC_BAND) return 100;
      const x = clamp((d - ACC_BAND) / (half - ACC_BAND), 0, 1);
      return Math.round(99 * (1 - x * x));
    },

    // Your shot. See the top of the file.
    playerHit(kind) {
      const b = this.ball, bat = this.bat, r = this.rally, v = this.batVel();
      const fwd = clamp(-v.z, 0, 16), lat = clamp(v.x, -7, 7);
      const off = (b.x - bat.x) / BAT_R;
      const pos = { x: b.x, y: b.y, z: b.z };
      let s;
      if (kind === 'serve') {
        // Accuracy (see serveAccuracy): 100 goes exactly where you aimed, lower ones less and less so, 0 is wild.
        const acc = this.serveAccuracy(), e = Math.pow(1 - acc / 100, 1.3);
        const early = b.vy > 0 || b.y > (this.tossTop + TY) / 2;
        const side = clamp(-lat * 40, -250, 250), tx = clamp(b.x * 0.3 + lat * 0.18, -0.55, 0.55); // Aim inside the lines.
        if (fwd < 4.5) s = serveAim(pos, -1, tx, 0.4 + fwd * 0.06, 2.4 + 0.35 * fwd, -(240 - 40 * fwd), side);
        else s = serveAim(pos, -1, tx, TL - 0.15, clamp(4 + 0.55 * fwd, 4, 10), clamp(80 + 25 * fwd, 80, 350), side);
        s.vy += gauss() * (0.9 + 0.03 * fwd) * e; s.vx += gauss() * (1.1 + 0.03 * fwd) * e; // 100: none at all. 0: wild.
        this.flash = { text: acc === 100 ? 'PERFECT! ACCURACY 100' : 'ACCURACY ' + acc + (acc < 90 ? (early ? ': TOO EARLY' : ': TOO LATE') : ''), color: accColor(acc), t: 1.2 };
      } else {
        const vin = Math.hypot(b.vx, b.vz), tIn = b.wx, sIn = b.wy;
        let speed, top, depth;
        if (fwd < 1.2) { speed = clamp(0.5 * vin + 1.2, 2.5, 9); top = 20; depth = 0.9; } // A block: the ball comes off the bat.
        else { speed = clamp(4.5 + 0.8 * fwd, 4.5, 17); top = clamp(40 + 28 * fwd, 40, 450); depth = clamp(0.5 + 0.06 * fwd, 0.5, 1.3); }
        const tx = clamp(b.x * 0.35 + lat * 0.17 + off * 0.3, -1.2, 1.2), side = clamp(-lat * 30, -220, 220);
        s = aim(pos, tx, -depth, speed, top, side);
        const kk = 1 / (1 + 0.45 * fwd);
        s.vy += 0.003 * tIn * kk + gauss() * (0.06 + 0.012 * fwd);
        s.vx += 0.002 * sIn * kk + gauss() * (0.1 + 0.02 * fwd);
      }
      if (kind !== 'serve' && Math.abs(off) > 0.85) { // Off the edge of the bat.
        s.vy += gauss() * 1.0; s.vx += gauss() * 1.2; s.vz *= 0.75;
        this.flash = { text: 'OFF THE EDGE OF THE BAT!', color: '#ff6b9a', t: 0.8 };
      }
      this.launch(s, 'p');
      bat.swing = 0.16;
      this.ai.react = AI_REACT + Math.random() * 0.04;
      this.ai.tx = clamp(b.x * 0.3, -0.4, 0.4); this.ai.tz = -TL - 0.55;
    },
    launch(s, who) {
      const b = this.ball, r = this.rally;
      Object.assign(b, { vx: s.vx, vy: s.vy, vz: s.vz, wx: s.wx, wy: s.wy, wz: s.wz });
      r.hitter = who; r.bounces = []; r.shots++; r.netHit = false;
      if (!r.inServe) r.net = false;
      this.sound('bat', Math.hypot(s.vx, s.vy, s.vz));
    },

    // The computer works out where your shot will go and walks there. It plays it at the top of the bounce if it can get there in time.
    planAI() {
      const r = this.rally, ai = this.ai;
      if (this.phase !== 'play' || r.hitter !== 'p') return;
      const b = { ...this.ball }, dt = 1 / 300;
      let t = 0, bounced = false, ok = true, done = false;
      let own = r.inServe && r.bounces.length === 0; // A serve bounces on your side first: that one is fine.
      const hit = (k, side) => {
        if (k === 'table') { if (own && side > 0) { own = false; return; } if (bounced) done = true; else if (side > 0) ok = false; bounced = true; }
        else if (k === 'net') ok = false;
      };
      const samples = [];
      let peak = null;
      while (t < 2 && ok && !done) {
        const vy0 = b.vy;
        stepBall(b, dt, hit); t += dt;
        if (b.y < TY - 0.12 || b.z > TL + 0.5 || b.z < -TL - 1.6) break;
        if (bounced) {
          if (b.vy < 0 && vy0 >= 0 && !peak) peak = { y: b.y };
          if (b.y < TY + 0.85 && (Math.abs(b.z) > TL || b.y > TY + R)) samples.push({ t, x: b.x, y: b.y, z: b.z });
        }
      }
      if (!ok || !bounced || !samples.length) { ai.tx = clamp(this.ball.x * 0.3, -0.4, 0.4); ai.tz = -TL - 0.6; ai.plan = null; return; }
      const yTop = peak ? peak.y : Math.max(...samples.map((s) => s.y));
      let best = null, late = null;
      for (const s of samples) {
        const need = Math.hypot(s.x - ai.x, s.z - ai.z) / AI_SPEED;
        const cost = Math.abs(s.y - yTop) * 2 + Math.abs(s.z + TL + 0.3) * 0.5;
        if (need + 0.02 <= s.t) { if (!best || cost < best.cost) best = { ...s, cost }; }
        else if (!late || need - s.t < late.gap) late = { ...s, gap: need - s.t };
      }
      const go = best || late;
      ai.tx = go.x; ai.tz = go.z; ai.plan = { late: !best };
    },

    aiHit() {
      const b = this.ball, ai = this.ai, pl = this.bat;
      const h = b.y - TY, tIn = -b.wx;
      const st = clamp((Math.hypot(ai.x - ai.tx, ai.z - ai.tz) - 0.04) / 0.15 + (ai.plan && ai.plan.late ? 0.5 : 0), 0, 1); // How stretched it is: 0 = in place.
      const away = pl.x > 0.12 ? -1 : pl.x < -0.12 ? 1 : (Math.random() < 0.5 ? -1 : 1);
      const wide = (0.42 + Math.random() * 0.2) * away;
      let speed, top, depth, tx, type;
      if (h > 0.3 && st < 0.5) { type = 'smash'; speed = 14.5 + Math.random() * 2.5; top = 150; depth = 0.9 + Math.random() * 0.2; tx = wide; }
      else if (tIn < -100 && b.z > -TL - 0.1) {
        if (Math.random() < 0.6) { type = 'push'; speed = 3.8 + Math.random() * 1.2; top = -(180 + Math.random() * 120); depth = Math.random() < 0.5 ? 0.45 : 1.15; tx = wide * 0.9; }
        else { type = 'flick'; speed = 8.5; top = 220; depth = 1.1; tx = wide; }
      } else if (tIn < -100) { type = 'loop'; speed = 8.5 + Math.random() * 1.5; top = 380 + Math.random() * 120; depth = 1.1 + Math.random() * 0.15; tx = wide; }
      else { type = 'drive'; speed = 9.5 + Math.random() * 3; top = 220 + Math.random() * 180; depth = 0.9 + Math.random() * 0.22; tx = Math.random() < 0.2 ? clamp(pl.x, -0.5, 0.5) : wide; }
      if (st > 0.5) speed *= 0.8;
      // A good player knows when a shot is too risky from here: it tries its shot, then slower ones and ones with more or less spin,
      // and plays the first that lands safely (well over the net, inside the lines).
      const sideSpin = gauss() * 60, pos = { x: b.x, y: b.y, z: b.z };
      let s = null;
      search: for (const f of [1, 0.9, 0.8, 0.7, 0.6, 0.5]) {
        for (const g of [1, 1.35, 0.7]) {
          const q = aim(pos, tx, depth, speed * f, top * g, sideSpin), ev = trial(q, 1), e = ev.find((v) => v.k !== 'clip');
          if (!s) s = q;
          if (e && e.k === 'table' && e.z > 0.15 && e.z < TL - 0.1 && Math.abs(e.x) < TW - 0.06 && ev.over >= 0.04) { s = q; break search; }
        }
      }
      s.vy += 0.004 * tIn * 0.15 / (1 + 0.18 * speed) + gauss() * (0.04 + 0.004 * speed) * (1 + 2 * st);
      s.vx += gauss() * 0.05 * (1 + 2 * st);
      if (Math.random() < 0.02 + 0.06 * st) s.vy += (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.6); // Even the best miss sometimes.
      this.launch(s, 'c');
      ai.swing = 0.35; ai.swingType = type;
      ai.tx = clamp(b.x * 0.4, -0.35, 0.35); ai.tz = -TL - 0.5; ai.plan = null;
    },

    aiServe() {
      const b = this.ball, ai = this.ai, side = Math.random() < 0.5 ? -1 : 1, q = Math.random();
      let s;
      const pos = { x: b.x, y: b.y, z: b.z };
      if (q < 0.4) s = serveAim(pos, 1, side * (0.15 + Math.random() * 0.35), 0.45, 2.8, -260, gauss() * 60); // Short backspin.
      else if (q < 0.65) s = serveAim(pos, 1, side * (0.5 + Math.random() * 0.15), TL - 0.15, 8, 260, gauss() * 50); // Long and fast.
      else if (q < 0.85) s = serveAim(pos, 1, side * (0.3 + Math.random() * 0.3), 0.7 + Math.random() * 0.5, 4, 40, side * 260); // Side spin.
      else s = serveAim(pos, 1, side * (0.4 + Math.random() * 0.25), TL - 0.2, 6.5, -200, gauss() * 50); // Long backspin.
      s.vy += gauss() * 0.012; s.vx += gauss() * 0.02;
      this.launch(s, 'c');
      ai.swing = 0.35; ai.swingType = q < 0.4 ? 'push' : 'drive';
      ai.tx = clamp(ai.x * 0.5, -0.3, 0.3); ai.tz = -TL - 0.5;
    },

    /* ---------- Rules ---------- */
    event(kind, side) {
      if (kind === 'table' || kind === 'net' || kind === 'clip') this.sound(kind);
      if (this.phase !== 'play') return;
      const r = this.rally;
      if (kind === 'clip') { r.net = true; if (r.hitter === 'p') this.ai.react = 0.05; return; }
      if (kind === 'net') { r.netHit = true; return; }
      if (kind !== 'table' || r.hitter === null) return;
      const s = side > 0 ? 'p' : 'c';
      r.bounces.push(s);
      if (r.inServe) {
        if (r.bounces.length === 1 && s !== r.hitter) return this.lose(r.hitter, r.hitter === 'p' ? 'Your serve must bounce on your side first' : 'Bad serve');
        if (r.bounces.length === 2) {
          if (s === r.hitter) return this.lose(r.hitter, r.netHit ? 'Serve into the net' : "Serve didn't go over");
          if (r.net) return this.let();
          r.inServe = false; r.bounces = [s];
        }
        return;
      }
      if (r.bounces.length === 1 && s === r.hitter) return this.lose(r.hitter, r.netHit ? 'Into the net' : 'Bounced on your own side');
      if (r.bounces.length >= 2) return this.lose(r.bounces[0], r.bounces[0] === 'p' ? 'You missed it' : 'The computer missed it');
    },
    out() {
      const r = this.rally, b = this.ball;
      if (r.hitter === null) return this.lose(r.server, 'Missed the serve');
      if (r.inServe) return this.lose(r.hitter, r.netHit ? 'Serve into the net' : 'Serve missed the table');
      if (r.bounces.length === 1 && r.bounces[0] !== r.hitter) return this.lose(r.bounces[0], r.bounces[0] === 'p' ? 'You missed it' : 'The computer missed it');
      return this.lose(r.hitter, r.netHit ? 'Into the net' : Math.abs(b.x) > TW + 0.05 && Math.abs(b.z) < TL + 0.4 ? 'Wide' : 'Long');
    },
    let() {
      this.phase = 'point'; this.wait = 1.2;
      this.say('LET', 'It touched the net. Serve again.', '#5ce1e6', 1.2);
    },
    lose(loser, why) {
      const win = other(loser), sc = this.score;
      sc[win]++;
      this.phase = 'point'; this.wait = 1.5;
      if (win === 'p') { this.pts += 1; setScore(this.pts); this.sound('win'); } else this.sound('lose');
      if (win === 'p' && this.rally.shots >= 12) Arcade.stat('pprally');
      const done = sc[win] >= 11 && sc[win] - sc[loser] >= 2;
      const line = sc.p + ' - ' + sc.c;
      if (!done) {
        this.say(win === 'p' ? 'YOUR POINT' : 'CPU POINT', why, win === 'p' ? '#b8e65c' : '#ff6b9a', 1.5);
        return;
      }
      this.games[win]++;
      if (win === 'p') { this.pts += 10; setScore(this.pts); Arcade.stat('ppgame'); }
      if (this.games[win] >= 2) {
        const youWon = win === 'p';
        if (youWon) { this.pts += 40; setScore(this.pts); Arcade.stat('ppwin'); }
        this.phase = 'end'; this.wait = 2.4;
        const gl = this.games.p + '-' + this.games.c;
        this.say(youWon ? 'YOU WIN!' : 'CPU WINS', 'Games ' + gl + '. Last game ' + line, youWon ? '#ffd56b' : '#ff6b9a', 2.4, true);
        this.ending = { score: this.pts, title: youWon ? 'You beat the computer!' : null, msg: youWon ? 'You won the match ' + gl + '! Points: ' + this.pts + '.' : 'The computer won ' + gl + '. Points: ' + this.pts + '.' };
        return;
      }
      this.nextGame = true; this.wait = 2.6;
      this.say(win === 'p' ? 'GAME TO YOU' : 'GAME TO CPU', line + '. Games ' + this.games.p + '-' + this.games.c, win === 'p' ? '#ffd56b' : '#ff6b9a', 2.6, true);
    },

    // A short message in a small card near the top, over the far wall: it never covers the table or the computer.
    say(title, sub, color, dur, big = false) { this.msg = { title, sub, color, t: dur, dur, big }; },

    sound(kind, v = 0) {
      const s = Arcade.sfx;
      if (kind === 'bat') s.tone(700 + Math.min(v, 20) * 25, 0.04, 'triangle', 0.09);
      else if (kind === 'table') s.tone(1500, 0.03, 'triangle', 0.06);
      else if (kind === 'net' || kind === 'clip') s.tone(180, 0.08, 'square', 0.04);
      else if (kind === 'win') s.tone(880, 0.08);
      else if (kind === 'lose') s.tone(260, 0.15, 'sawtooth', 0.035, 160);
    },

    /* ---------- Drawing ---------- */
    draw() {
      if (!G && T && !failed) setup();
      if (!G) {
        ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = C.ink; ctx.font = font(12); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(failed ? "3D DIDN'T LOAD" : 'SETTING UP THE TABLE...', W / 2, H / 2);
        if (failed) { ctx.font = font(8); ctx.fillStyle = C.muted; ctx.fillText('Check your connection and try again', W / 2, H / 2 + 24); }
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        return;
      }
      const cw = Math.min(ctx.canvas.width, QUAL[G.q].px), ch = Math.round(cw * H / W);
      if (G.cw !== cw) { G.cw = cw; G.r.setSize(cw, ch, false); }
      // Running slowly (under about 40 frames a second for a few seconds)? Step the picture quality down.
      const now = performance.now(), fdt = G.lastT ? now - G.lastT : 16; G.lastT = now;
      if (fdt < 150 && this.phase === 'play') {
        G.ft += (fdt - G.ft) * 0.05;
        G.slow = G.ft > 25 ? G.slow + fdt / 1000 : Math.max(0, G.slow - fdt / 1000);
        if (G.slow > 3 && G.q > 0) { setQuality(G.q - 1); G.slow = 0; G.ft = 16; }
      }
      this.place3d();
      const cam = G.cam;
      cam.position.set(CAM.p[0] + this.cam.x, CAM.p[1], CAM.p[2]); cam.lookAt(CAM.l[0] + this.cam.x * 0.75, CAM.l[1], CAM.l[2]);
      G.r.render(G.scene, cam);
      ctx.drawImage(G.r.domElement, 0, 0, W, H);
      this.hud();
    },
    place3d() {
      const b = this.ball, bat = this.bat, ai = this.ai;
      G.ball.position.set(b.x, b.y, b.z);
      // The ball turns with its spin (much slower than real, so you can see it).
      const wl = Math.hypot(b.wx, b.wy, b.wz), gdt = clamp(this.t - (G.lt ?? this.t), 0, 0.05); G.lt = this.t;
      if (wl > 1 && !b.held) { G.spinAxis.set(b.wx / wl, b.wy / wl, b.wz / wl); G.ball.rotateOnWorldAxis(G.spinAxis, Math.min(wl * 0.06, 25) * gdt); }
      // A faint streak behind a fast ball.
      const sp = Math.hypot(b.vx, b.vy, b.vz), sa = b.held ? 0 : clamp((sp - 6) / 10, 0, 1) * 0.28;
      G.streak.visible = sa > 0.01;
      if (G.streak.visible) {
        G.streak.position.set(b.x, b.y, b.z);
        G.streak.quaternion.setFromUnitVectors(G.up, G.v3.set(-b.vx / sp, -b.vy / sp, -b.vz / sp));
        G.streak.scale.set(1, clamp(sp * 0.018, 0.05, 0.32), 1);
        G.streak.material.opacity = sa;
      }
      G.shadow.visible = !G.key.castShadow; // With real shadows on, the ball makes its own.
      const over = Math.abs(b.x) <= TW && Math.abs(b.z) <= TL && b.y >= TY;
      const floorY = over ? TY + 0.002 : 0.002, hgt = Math.max(0, b.y - floorY);
      G.shadow.position.set(b.x, floorY, b.z);
      G.shadow.material.opacity = clamp(0.5 - hgt * 0.35, 0.08, 0.5);
      G.shadow.scale.setScalar(1 + hgt * 0.8);
      // Your bat: see-through, so it never hides the ball. On your forehand (right) you see its black side; take it over to
      // your backhand (left) and it turns round. A fast forward swing tilts it over, a sideways one turns it.
      const v = this.batVel(), P = G.p, k = 1 - Math.exp(-gdt * 16);
      if (bat.x < -0.16) P.fh = false; else if (bat.x > -0.04) P.fh = true;
      P.flip = lerp(P.flip, P.fh ? 0 : Math.PI, 1 - Math.exp(-gdt * 14));
      P.tilt = lerp(P.tilt, -0.3 - clamp(-v.z, 0, 10) * 0.035, k);
      P.yaw = lerp(P.yaw, clamp(-v.x * 0.04, -0.45, 0.45), k);
      G.bat.position.set(bat.x, bat.y, bat.z);
      G.bat.rotation.set(P.tilt - bat.swing * 3, P.flip + P.yaw, 0.45);
      this.placeCPU(gdt);
    },
    // The computer player. Its bat goes back before it hits, then follows through: loops end high, pushes stay short,
    // smashes come down. Its body goes with the bat: it shuffles sideways, bends its knees for low balls and turns with the swing.
    placeCPU(gdt) {
      const b = this.ball, ai = this.ai, r = this.rally, A = G.a;
      const off = G.v1.set(0, 0, 0);
      let rx = 0.3;
      if (this.phase === 'play' && r && r.hitter === 'p' && b.vz < -0.5 && b.z > ai.z) { // The ball is coming: get ready.
        const tc = (b.z - ai.z) / -b.vz;
        const kind = b.y > TY + 0.38 ? 'smash' : b.wx > 100 ? (ai.z > -TL - 0.1 ? 'push' : 'loop') : 'drive';
        const a = tc > 0.12 ? smooth01((0.5 - tc) / 0.22) : tc / 0.12;
        const q = { loop: [-0.08, -0.2, -0.22], drive: [-0.12, -0.05, -0.2], smash: [-0.1, 0.18, -0.25], push: [-0.03, 0.04, -0.08] }[kind];
        off.set(q[0] * a, q[1] * a, q[2] * a);
        rx += (kind === 'push' ? -0.45 : kind === 'smash' ? 0.2 : -0.1) * a;
      }
      if (ai.swing > 0) { // Follow-through after a hit.
        const t = 1 - ai.swing / 0.35, e = Math.sin(Math.min(t * 1.8, 1) * Math.PI / 2) * (1 - smooth01((t - 0.55) / 0.45));
        const f = { loop: [0.15, 0.38, 0.15], drive: [0.2, 0.2, 0.2], smash: [0.22, -0.15, 0.25], push: [0.05, 0.02, 0.14], flick: [0.1, 0.12, 0.12] }[ai.swingType] || [0.15, 0.15, 0.15];
        off.set(off.x + f[0] * e, off.y + f[1] * e, off.z + f[2] * e);
        rx += (ai.swingType === 'push' ? -0.45 : ai.swingType === 'smash' ? 0.7 : 0.45) * e;
      }
      G.aibat.position.set(ai.x + off.x, ai.y + off.y, ai.z + off.z);
      G.aibat.rotation.set(rx, 0, -0.4); G.aibat.updateMatrixWorld();
      // The body: behind and to the left of the bat as we see it (it plays right-handed), moving smoothly.
      if (!A.on) Object.assign(A, { on: true, x: ai.x + 0.36, z: ai.z - 0.36, px: ai.x + 0.36, pz: ai.z - 0.36 });
      const kb = 1 - Math.exp(-gdt * 12);
      A.x = lerp(A.x, ai.x + 0.36, kb); A.z = lerp(A.z, ai.z - 0.36, kb);
      // Never fall so far behind the bat that the arm can't reach it.
      const lx = A.x - (ai.x + 0.36), lz = A.z - (ai.z - 0.36), lg = Math.hypot(lx, lz);
      if (lg > 0.12) { A.x -= lx * (1 - 0.12 / lg); A.z -= lz * (1 - 0.12 / lg); }
      const spd = gdt > 0 ? Math.hypot(A.x - A.px, A.z - A.pz) / gdt : 0; A.px = A.x; A.pz = A.z;
      A.amp = lerp(A.amp, clamp(spd / 1.2, 0, 1), 1 - Math.exp(-gdt * 10));
      A.ph += Math.min(spd, 4) * gdt * 10; // Steps.
      const low = r && r.hitter === 'p' ? clamp(0.45 + (TY + 0.25 - b.y) * 2, 0.3, 1) : 0.35;
      A.crouch = lerp(A.crouch, low, 1 - Math.exp(-gdt * 6));
      A.twist = lerp(A.twist, clamp(off.z * 2.2 - off.x * 0.8, -0.7, 0.7), 1 - Math.exp(-gdt * 20));
      const step = Math.sin(A.ph) * A.amp;
      const hipY = 0.9 - A.crouch * 0.15 - Math.abs(step) * 0.02;
      G.torso.position.set(A.x, hipY, A.z);
      G.torso.rotation.set(0.15 + A.crouch * 0.25, A.twist, 0);
      G.hips.position.set(A.x, hipY, A.z); G.hips.rotation.y = A.twist * 0.35;
      G.torso.updateMatrixWorld();
      // Legs: feet planted wide; when it moves, they shuffle and lift in turn.
      for (const [sx, i] of [[-1, 0], [1, 1]]) {
        const s2 = i ? -step : step;
        const foot = G.v2.set(A.x + sx * 0.27 + s2 * 0.07, 0.07 + Math.max(0, s2) * 0.06, A.z + sx * 0.05);
        const hip = G.v3.set(A.x + sx * 0.1, hipY - 0.04, A.z);
        const knee = bend(hip, foot, 0.45, 0.45, G.fwd, G.v4);
        limb(G.legs[i * 2], hip, knee); limb(G.legs[i * 2 + 1], knee, foot);
        G.shoes[i].position.set(foot.x, 0.035, foot.z + 0.04);
      }
      // Arms: the right one holds the bat, the left one stays out in front for balance.
      const grip = G.aibat.localToWorld(G.v5.set(0, -BAT_R - 0.05, 0));
      for (const [sx, i] of [[-1, 0], [1, 1]]) {
        const sh = G.torso.localToWorld(G.v6.set(sx * 0.2, 0.5, 0.02));
        const hand = i ? G.torso.localToWorld(G.v7.set(0.3, 0.18, 0.32)) : G.v7.copy(grip);
        const el = bend(sh, hand, 0.32, 0.3, i ? G.poleL : G.poleR, G.v4);
        limb(G.arms[i * 2], sh, el); limb(G.arms[i * 2 + 1], el, hand);
        G.hands[i].position.copy(hand);
      }
    },
    hud() {
      ctx.save();
      this.scoreboard();
      this.drawMsg();
      // Your serve: an accuracy bar beside the tossed ball, from 0 at the top of the throw, through a small 100 band halfway
      // down, to 0 at the table. A ring round the ball shows the accuracy you would get now.
      const label = (msg, y, col) => {
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = font(8); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(6,11,31,0.85)'; ctx.lineJoin = 'round';
        ctx.strokeText(msg, W / 2, y); ctx.fillStyle = col; ctx.fillText(msg, W / 2, y);
      };
      if (this.serving()) {
        const b = this.ball;
        if (b.held) label(touchy ? 'TAP TO THROW THE BALL UP' : 'CLICK OR SPACE: THROW THE BALL UP', H - 26, '#ffd56b');
        else {
          const sy = (y) => { const p = G.v1.set(b.x, y, b.z).project(G.cam); return (1 - p.y) / 2 * H; };
          const p0 = G.v1.set(b.x, b.y, b.z).project(G.cam), ballX = (p0.x + 1) / 2 * W, ballY = (1 - p0.y) / 2 * H;
          const half = (this.tossTop - TY) / 2, mid = TY + half;
          const at = (v) => ACC_BAND + Math.sqrt(1 - v / 99) * (half - ACC_BAND); // How far from the middle a number is.
          const yTop = sy(this.tossTop), yBot = sy(TY), bw = 10;
          const dir = ballX > W - 90 ? -1 : 1, bx = dir > 0 ? ballX + 28 : ballX - 28 - bw; // The bar goes beside the ball.
          ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx - 3, yTop - 3, bw + 6, yBot - yTop + 6, 4) : ctx.rect(bx - 3, yTop - 3, bw + 6, yBot - yTop + 6);
          ctx.fillStyle = 'rgba(6, 11, 31, 0.75)'; ctx.fill();
          const gr = ctx.createLinearGradient(0, yTop, 0, yBot);
          gr.addColorStop(0, '#ff5a5a'); gr.addColorStop(0.28, '#ffb347'); gr.addColorStop(0.42, '#ffd56b'); gr.addColorStop(0.5, '#b8e65c');
          gr.addColorStop(0.58, '#ffd56b'); gr.addColorStop(0.72, '#ffb347'); gr.addColorStop(1, '#ff5a5a');
          ctx.fillStyle = gr; ctx.fillRect(bx, yTop, bw, yBot - yTop);
          const b1 = sy(mid + ACC_BAND), b2 = sy(mid - ACC_BAND); // The 100 band.
          ctx.fillStyle = '#7dff6b'; ctx.fillRect(bx - 2, b1, bw + 4, b2 - b1);
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.strokeRect(bx - 2, b1, bw + 4, b2 - b1);
          // Numbers on the far side of the bar.
          ctx.textBaseline = 'middle'; ctx.textAlign = dir > 0 ? 'left' : 'right';
          const lx = dir > 0 ? bx + bw + 5 : bx - 5;
          for (const [v, y] of [[0, yTop], [50, sy(mid + at(50))], [100, (b1 + b2) / 2], [50, sy(mid - at(50))], [0, yBot]]) {
            ctx.font = font(v === 100 ? 9 : 7); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(6,11,31,0.9)'; ctx.strokeText(String(v), lx, y);
            ctx.fillStyle = v === 100 ? '#7dff6b' : '#ffffff'; ctx.fillText(String(v), lx, y);
          }
          // A pointer on the bar at the ball's height, and the ring round the ball, in the colour of the accuracy now.
          const acc = this.serveAccuracy(), col = b.vy > 0 ? 'rgba(255,255,255,0.6)' : accColor(acc);
          const my = clamp(ballY, yTop, yBot), tip = dir > 0 ? bx - 2 : bx + bw + 2;
          ctx.beginPath(); ctx.moveTo(tip, my); ctx.lineTo(tip - 7 * dir, my - 5); ctx.lineTo(tip - 7 * dir, my + 5); ctx.closePath();
          ctx.fillStyle = '#ffffff'; ctx.fill();
          ctx.beginPath(); ctx.arc(ballX, ballY, acc === 100 ? 12 : 15, 0, Math.PI * 2);
          ctx.lineWidth = acc === 100 ? 3.5 : 2; ctx.strokeStyle = col; ctx.stroke();
          label(b.vy > 0 ? 'WAIT FOR IT...' : 'SWING UP AT 100!', H - 26, b.vy > 0 ? '#ffd56b' : col);
        }
      }
      if (this.flash) { ctx.globalAlpha = clamp(this.flash.t * 3, 0, 1); label(this.flash.text, H - 48, this.flash.color); ctx.globalAlpha = 1; }
      ctx.restore();
    },
    // A small TV-style scoreboard in the top left corner: who serves, games won, points.
    scoreboard() {
      const sc = this.score, srv = this.rally ? this.rally.server : null;
      const x0 = 10, y0 = 10, w = 132, rh = 20;
      const box = (x, y, bw, bh, r, fill) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, bw, bh, r) : ctx.rect(x, y, bw, bh); ctx.fillStyle = fill; ctx.fill(); };
      box(x0, y0, w, rh * 2, 6, 'rgba(6, 11, 31, 0.82)');
      ctx.textBaseline = 'middle';
      [['p', 'YOU', '#5ce1e6'], ['c', 'CPU', '#ff6b9a']].forEach(([who, name, col], i) => {
        const y = y0 + i * rh, cy = y + rh / 2 + 1;
        ctx.fillStyle = col; ctx.fillRect(x0, y + (i ? 0 : 3), 3, rh - 3); // Colour stripe.
        ctx.textAlign = 'left'; ctx.font = font(8); ctx.fillStyle = C.ink; ctx.fillText(name, x0 + 11, cy);
        if (srv === who) { ctx.beginPath(); ctx.arc(x0 + 56, cy - 1, 3.5, 0, Math.PI * 2); ctx.fillStyle = '#ff8a3d'; ctx.fill(); } // Serving.
        ctx.textAlign = 'center';
        ctx.font = font(8); ctx.fillStyle = this.games[who] ? col : 'rgba(255,255,255,0.35)'; ctx.fillText(String(this.games[who]), x0 + w - 42, cy); // Games.
        box(x0 + w - 28, y + 2, 26, rh - 4, 3, i ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.14)');
        ctx.font = font(9); ctx.fillStyle = '#fff'; ctx.fillText(String(sc[who]), x0 + w - 15, cy); // Points.
      });
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(x0 + 6, y0 + rh, w - 12, 1);
    },
    drawMsg() {
      const m = this.msg;
      if (!m) return;
      const age = m.dur - m.t, a = clamp(Math.min(age / 0.15, m.t / 0.3), 0, 1), pop = 1 + 0.1 * Math.max(0, 1 - age / 0.2);
      ctx.globalAlpha = a;
      const ts = m.big ? 14 : 11;
      ctx.font = font(ts); const tw = ctx.measureText(m.title).width;
      ctx.font = font(7); const sw = m.sub ? ctx.measureText(m.sub).width : 0;
      const bw = Math.min(W - 40, Math.max(tw, sw) + 40), bh = m.sub ? ts + 30 : ts + 18;
      ctx.save(); ctx.translate(W / 2, 90); ctx.scale(pop, pop);
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 8) : ctx.rect(-bw / 2, -bh / 2, bw, bh);
      ctx.fillStyle = 'rgba(6, 11, 31, 0.86)'; ctx.fill();
      ctx.fillStyle = m.color; ctx.fillRect(-bw / 2 + 12, -bh / 2, bw - 24, 2); // A thin coloured line on top.
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = font(ts); ctx.fillStyle = m.color; ctx.fillText(m.title, 0, m.sub ? -8 : 1);
      if (m.sub) { ctx.font = font(7); ctx.fillStyle = C.ink; ctx.fillText(m.sub, 0, ts - 1); }
      ctx.restore();
      ctx.globalAlpha = 1;
    },
  };

  /* ---------- 3D ---------- */
  let G = null;
  function canvasTex(w, h, paint) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  // Picture quality. Phones start one step down, and it steps down by itself if the game runs slowly.
  // px: the most pixels across the 3D picture, shadow: shadow detail (0 = no shadows).
  const QUAL = [{ px: 440, shadow: 0 }, { px: 560, shadow: 1024 }, { px: 760, shadow: 2048 }];
  // A two-bone reach (an arm or a leg) from joint a towards c, bones l1 and l2 long, bending towards the direction pole.
  // Writes the middle joint (elbow or knee) into out.
  function bend(a, c, l1, l2, pole, out) {
    const d = G.t1.subVectors(c, a), len = d.length() || 1e-6, dist = Math.min(len, l1 + l2 - 1e-4);
    d.divideScalar(len);
    const x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const p = G.t2.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
    return out.copy(a).addScaledVector(d, x).addScaledVector(p, h);
  }
  // Put a unit-tall cylinder between two points.
  function limb(m, a, b) {
    const d = G.t3.subVectors(b, a), l = d.length() || 1e-6;
    m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(G.up, d.divideScalar(l));
  }
  function setQuality(q) {
    G.q = q;
    const k = G.key, n = QUAL[q].shadow;
    k.castShadow = n > 0; G.r.shadowMap.enabled = n > 0;
    if (n) k.shadow.mapSize.set(n, n);
    if (k.shadow.map) { k.shadow.map.dispose(); k.shadow.map = null; }
    G.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
  }
  function setup() {
    try { G = { r: new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true }) }; } catch (e) { failed = true; G = null; return; }
    const r = G.r, phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    r.setPixelRatio(1); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
    r.shadowMap.enabled = true; r.shadowMap.type = phone ? T.PCFShadowMap : T.PCFSoftShadowMap;
    G.v1 = new T.Vector3(); G.v2 = new T.Vector3(); G.v3 = new T.Vector3(); G.up = new T.Vector3(0, 1, 0);
    G.ft = 16; G.slow = 0; G.lastT = 0;
    const S = G.scene = new T.Scene();
    S.background = new T.Color('#0a0f22'); S.fog = new T.Fog('#0a0f22', 8, 20);
    G.cam = new T.PerspectiveCamera(CAM.fov, W / H, 0.05, 40);
    const add = (m, cast = true, recv = true) => { m.castShadow = cast; m.receiveShadow = recv; S.add(m); return m; };
    // A box from point a to point b (for the table's metal frame).
    const beam = (a, b, s, mat) => {
      const d = new T.Vector3().subVectors(b, a), m = new T.Mesh(new T.BoxGeometry(s, d.length(), s), mat);
      m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(G.up, d.normalize()); return add(m);
    };

    // Light: a darker hall, with big lamps right over the table like at a real match.
    S.add(new T.HemisphereLight('#c3d0ff', '#2a1914', 0.55));
    const key = G.key = new T.SpotLight('#fff3e0', 70, 0, 0.78, 0.45, 2);
    key.position.set(0.15, 4.6, 0.25); key.target.position.set(0, TY, 0);
    key.shadow.bias = -0.0003; key.shadow.normalBias = 0.008; key.shadow.camera.near = 2.5; key.shadow.camera.far = 7;
    S.add(key, key.target);
    const far = new T.SpotLight('#ffe6c4', 30, 0, 0.8, 0.7, 2); far.position.set(0, 4.4, -3); far.target.position.set(0, 0.9, -2.1); S.add(far, far.target);
    const fill = new T.DirectionalLight('#9fb2ff', 0.45); fill.position.set(-3, 3, 5); S.add(fill);

    // The court: a red-brown sports floor with a thin white line round it. Dark grey floor outside.
    const BX = 3.5, BZ = 6;
    const floorTex = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#7a2d25'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,220,200,0.03)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 1); }
    });
    floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping; floorTex.repeat.set(3, 5);
    const court = add(new T.Mesh(new T.PlaneGeometry(BX * 2, BZ * 2), new T.MeshStandardMaterial({ map: floorTex, roughness: 0.5 })), false);
    court.rotation.x = -Math.PI / 2;
    const outer = add(new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshStandardMaterial({ color: '#1f2128', roughness: 0.9 })), false);
    outer.rotation.x = -Math.PI / 2; outer.position.y = -0.003;
    const lineMat = new T.MeshStandardMaterial({ color: '#d9d2cc', roughness: 0.6 }), IN = 0.35;
    for (const [w, d, x, z] of [[BX * 2 - IN * 2, 0.04, 0, -BZ + IN], [BX * 2 - IN * 2, 0.04, 0, BZ - IN], [0.04, BZ * 2 - IN * 2, -BX + IN, 0], [0.04, BZ * 2 - IN * 2, BX - IN, 0]]) {
      const l = add(new T.Mesh(new T.PlaneGeometry(w, d), lineMat), false); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.002, z);
    }
    // Blue barriers round the court, in panels with small gaps.
    const panelTex = canvasTex(256, 96, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2850ad'); gr.addColorStop(1, '#142a66');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(0, 7, w, 2);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, h - 8, w, 8);
    });
    const panelMat = new T.MeshStandardMaterial({ map: panelTex, roughness: 0.45, emissive: '#16307a', emissiveIntensity: 0.35 });
    const row = (len, place) => {
      const n = Math.round(len / 2), pw = len / n, geo = new T.BoxGeometry(pw - 0.05, 0.72, 0.03);
      for (let i = 0; i < n; i++) { const m = add(new T.Mesh(geo, panelMat), false); place(m, -len / 2 + pw * (i + 0.5)); m.position.y = 0.36; }
    };
    row(BX * 2, (m, u) => m.position.set(u, 0, -BZ));
    row(BZ * 2, (m, u) => { m.position.set(-BX, 0, u); m.rotation.y = Math.PI / 2; });
    row(BZ * 2, (m, u) => { m.position.set(BX, 0, u); m.rotation.y = Math.PI / 2; });
    // The hall: dark walls with panels, and seats going up behind the far end.
    const wallTex = canvasTex(256, 128, (g, w, h) => {
      g.fillStyle = '#141a36'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(0,0,0,0.25)'; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 2, h);
      g.fillStyle = 'rgba(255,255,255,0.04)'; g.fillRect(0, h * 0.7, w, 3);
    });
    wallTex.wrapS = T.RepeatWrapping; wallTex.repeat.set(6, 1);
    const wallMat = new T.MeshStandardMaterial({ map: wallTex, roughness: 0.9 });
    const back = add(new T.Mesh(new T.PlaneGeometry(30, 9), wallMat), false, false); back.position.set(0, 4.5, -12);
    for (const x of [-9, 9]) { const w = add(new T.Mesh(new T.PlaneGeometry(30, 9), wallMat), false, false); w.position.set(x, 4.5, 0); w.rotation.y = -Math.sign(x) * Math.PI / 2; }
    const seatMat = new T.MeshStandardMaterial({ color: '#1c2244', roughness: 0.8 }), seatEdge = new T.MeshStandardMaterial({ color: '#2b3570', roughness: 0.7 });
    for (let i = 0; i < 6; i++) {
      const hgt = 0.45 * (i + 1), s = add(new T.Mesh(new T.BoxGeometry(14, hgt, 0.8), [seatMat, seatMat, seatMat, seatMat, seatEdge, seatMat]), false, false);
      s.position.set(0, hgt / 2, -7.4 - i * 0.8);
    }
    // Lamps high up.
    const lampMat = new T.MeshBasicMaterial({ color: new T.Color(3, 3, 2.7) });
    for (const z of [-8, -4.5, -1]) for (const x of [-3, 0, 3]) { const l = new T.Mesh(new T.BoxGeometry(1.0, 0.06, 0.4), lampMat); l.position.set(x, 6.5, z); S.add(l); }

    // The table: a 25 mm blue top with white lines and a dark edge, a metal frame under it, and legs on wheels.
    const topTex = canvasTex(512, 1024, (g, w, h) => {
      g.fillStyle = '#1b4a95'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.03)'; g.fillRect(Math.random() * w, Math.random() * h, 1, 1); }
      const px = w / (TW * 2), line = 0.02 * px;
      g.fillStyle = '#f4f6ff';
      g.fillRect(0, 0, w, line); g.fillRect(0, h - line, w, line); g.fillRect(0, 0, line, h); g.fillRect(w - line, 0, line, h);
      g.fillRect(w / 2 - 0.0015 * px, 0, 0.003 * px, h);
    });
    const edge = new T.MeshStandardMaterial({ color: '#0c1a36', roughness: 0.45 });
    const top = add(new T.Mesh(new T.BoxGeometry(TW * 2, 0.025, TL * 2), [edge, edge, new T.MeshStandardMaterial({ map: topTex, roughness: 0.36 }), edge, edge, edge]));
    top.position.set(0, TY - 0.0125, 0);
    const metal = new T.MeshStandardMaterial({ color: '#30343e', roughness: 0.35, metalness: 0.75 });
    const rail = (w, d, x, z) => { const m = add(new T.Mesh(new T.BoxGeometry(w, 0.05, d), metal)); m.position.set(x, TY - 0.05, z); };
    for (const sz of [-1, 1]) { rail(TW * 2 - 0.12, 0.03, 0, sz * (TL - 0.06)); rail(TW * 2 - 0.12, 0.03, 0, sz * 0.05); }
    for (const sx of [-1, 1]) rail(0.03, TL * 2 - 0.12, sx * (TW - 0.06), 0);
    const tyre = new T.MeshStandardMaterial({ color: '#111216', roughness: 0.7 }), hub = new T.MeshStandardMaterial({ color: '#8a8f99', roughness: 0.3, metalness: 0.8 });
    const wheelGeo = new T.CylinderGeometry(0.045, 0.045, 0.03, 16), hubGeo = new T.CylinderGeometry(0.02, 0.02, 0.034, 10);
    for (const sz of [-1, 1]) {
      const lz = sz * (TL - 0.42);
      for (const sx of [-1, 1]) {
        const lx = sx * (TW - 0.2);
        beam(new T.Vector3(lx, 0.1, lz), new T.Vector3(lx, TY - 0.075, lz), 0.04, metal); // Leg.
        beam(new T.Vector3(lx, 0.32, lz), new T.Vector3(sx * (TW - 0.12), TY - 0.075, sz * 0.25), 0.025, metal); // Brace.
        const w = add(new T.Mesh(wheelGeo, tyre)); w.rotation.z = Math.PI / 2; w.position.set(lx, 0.045, lz + sz * 0.05);
        const hb = new T.Mesh(hubGeo, hub); hb.rotation.z = Math.PI / 2; hb.position.copy(w.position); S.add(hb);
        beam(new T.Vector3(lx, 0.1, lz), new T.Vector3(lx, 0.06, lz + sz * 0.05), 0.03, metal); // Wheel fork.
      }
      beam(new T.Vector3(-(TW - 0.2), 0.12, lz), new T.Vector3(TW - 0.2, 0.12, lz), 0.035, metal); // Foot bar.
      beam(new T.Vector3(-(TW - 0.2), TY - 0.1, lz), new T.Vector3(TW - 0.2, TY - 0.1, lz), 0.03, metal); // Top bar.
    }
    // The net: a fine dark mesh with a white band on top, posts out at the sides, clamped to the table's edge.
    const netTex = canvasTex(512, 64, (g, w, h) => {
      g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(14,18,36,0.9)'; g.lineWidth = 1;
      for (let x = 0; x <= w; x += 5) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h); g.stroke(); }
      for (let y = 0; y <= h; y += 5) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); g.stroke(); }
      g.fillStyle = 'rgba(14,18,36,0.95)'; g.fillRect(0, h - 3, w, 3);
    });
    netTex.wrapS = T.RepeatWrapping; netTex.repeat.set(3, 1);
    const netW = (TW + NET_OUT) * 2;
    const net = new T.Mesh(new T.PlaneGeometry(netW, NET_H), new T.MeshBasicMaterial({ map: netTex, transparent: true, side: T.DoubleSide, depthWrite: false }));
    net.position.set(0, TY + NET_H / 2, 0); S.add(net);
    const band = add(new T.Mesh(new T.BoxGeometry(netW, 0.015, 0.007), new T.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.55 })));
    band.position.set(0, TY + NET_H - 0.0075, 0);
    for (const sx of [-1, 1]) {
      const px = sx * (TW + NET_OUT);
      const p = add(new T.Mesh(new T.BoxGeometry(0.022, NET_H + 0.012, 0.022), metal)); p.position.set(px, TY + NET_H / 2 + 0.006, 0);
      const arm = add(new T.Mesh(new T.BoxGeometry(NET_OUT + 0.03, 0.016, 0.03), metal)); arm.position.set(sx * (TW + NET_OUT / 2 - 0.005), TY + 0.008, 0);
      const clamp1 = add(new T.Mesh(new T.BoxGeometry(0.04, 0.06, 0.04), metal)); clamp1.position.set(sx * (TW + 0.005), TY - 0.02, 0);
      const knob = add(new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.03, 10), tyre)); knob.position.set(sx * (TW + 0.005), TY - 0.065, 0);
    }

    // The ball: white with a small orange stamp, so you can see it spin. A faint streak behind it when it flies fast.
    const ballTex = canvasTex(128, 64, (g, w, h) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(0, h / 2 - 0.5, w, 1); // The seam.
      g.strokeStyle = '#e8641e'; g.lineWidth = 3; g.beginPath(); g.arc(w * 0.25, h / 2, 9, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#e8641e'; g.beginPath(); g.arc(w * 0.25, h / 2, 3.5, 0, Math.PI * 2); g.fill();
      g.fillRect(w * 0.75 - 9, h / 2 - 2, 18, 4);
    });
    G.ball = add(new T.Mesh(new T.SphereGeometry(R * 1.15, 24, 16), new T.MeshStandardMaterial({ map: ballTex, emissive: '#404040', roughness: 0.3 })), true, false);
    G.spinAxis = new T.Vector3();
    G.streak = new T.Mesh(new T.ConeGeometry(R * 1.0, 1, 14, 1, true), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
    G.streak.geometry.translate(0, 0.5, 0); S.add(G.streak);
    // A soft round shadow under the ball, only used when the real shadows are off.
    G.shadow = new T.Mesh(new T.CircleGeometry(R * 1.2, 20), new T.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.45, depthWrite: false }));
    G.shadow.rotation.x = -Math.PI / 2; S.add(G.shadow);

    // Bats: a red face, black back, wooden edge and handle. The face points towards the net (-z) for you, +z for the computer.
    const makeBat = (see) => {
      const g = new T.Group();
      const mat = (c) => new T.MeshStandardMaterial({ color: c, roughness: 0.55, transparent: see, opacity: see ? 0.5 : 1, depthWrite: !see });
      const blade = new T.Mesh(new T.CylinderGeometry(BAT_R, BAT_R, 0.006, 28), mat('#c9a06a')); blade.rotation.x = Math.PI / 2; g.add(blade);
      const red = new T.Mesh(new T.CylinderGeometry(BAT_R - 0.002, BAT_R - 0.002, 0.003, 28), mat('#d3202e')); red.rotation.x = Math.PI / 2; red.position.z = -0.004; g.add(red);
      const blk = new T.Mesh(new T.CylinderGeometry(BAT_R - 0.002, BAT_R - 0.002, 0.003, 28), mat('#16161a')); blk.rotation.x = Math.PI / 2; blk.position.z = 0.004; g.add(blk);
      const handle = new T.Mesh(new T.BoxGeometry(0.026, 0.1, 0.022), mat('#b8895a')); handle.position.y = -BAT_R - 0.045; g.add(handle);
      return g;
    };
    G.bat = makeBat(true); S.add(G.bat);
    G.aibat = makeBat(false); G.aibat.children.forEach((c) => { if (c.position.z) c.position.z *= -1; }); S.add(G.aibat);
    // The computer player, with joints: hips, knees, shoulders and elbows (see placeCPU).
    const shirt = new T.MeshStandardMaterial({ color: '#c62a3c', roughness: 0.65 }), shorts = new T.MeshStandardMaterial({ color: '#15182a', roughness: 0.8 });
    const skin = new T.MeshStandardMaterial({ color: '#e0b08c', roughness: 0.7 }), white = new T.MeshStandardMaterial({ color: '#f1f1f4', roughness: 0.6 });
    const ppl = [];
    const part = (geo, mat) => { const m = new T.Mesh(geo, mat); S.add(m); ppl.push(m); return m; };
    const limbGeo = (ra, rb) => new T.CylinderGeometry(rb, ra, 1, 10); // ra at the joint it starts from.
    G.torso = new T.Group(); G.torso.rotation.order = 'YXZ'; S.add(G.torso);
    const tp = (geo, mat, y, sx = 1) => { const m = new T.Mesh(geo, mat); m.position.y = y; m.scale.x = sx; G.torso.add(m); ppl.push(m); return m; };
    tp(new T.CapsuleGeometry(0.17, 0.3, 6, 16), shirt, 0.32, 1.3).scale.z = 0.8; // Body and shoulders.
    tp(new T.CylinderGeometry(0.045, 0.05, 0.1, 10), skin, 0.6);
    tp(new T.SphereGeometry(0.105, 16, 12), skin, 0.74);
    tp(new T.SphereGeometry(0.11, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), shorts, 0.76).rotation.x = -0.25; // Hair.
    G.hips = part(new T.CylinderGeometry(0.17, 0.19, 0.24, 14), shorts); G.hips.scale.x = 1.15;
    G.legs = [0, 1, 2, 3].map((i) => part(i % 2 ? limbGeo(0.055, 0.04) : limbGeo(0.075, 0.055), skin));
    G.shoes = [0, 1].map(() => part(new T.BoxGeometry(0.1, 0.07, 0.25), white));
    G.arms = [0, 1, 2, 3].map((i) => part(i % 2 ? limbGeo(0.038, 0.032) : limbGeo(0.05, 0.04), i % 2 ? skin : shirt));
    G.hands = [0, 1].map(() => part(new T.SphereGeometry(0.04, 10, 8), skin));
    G.a = { on: false, amp: 0, ph: 0, crouch: 0.35, twist: 0 };
    G.p = { fh: true, flip: 0, tilt: -0.3, yaw: 0 };
    G.fwd = new T.Vector3(0, 0.15, 1).normalize(); // Knees bend towards the table.
    G.poleR = new T.Vector3(-0.6, -1, -0.4).normalize(); G.poleL = new T.Vector3(0.6, -1, -0.2).normalize(); // Elbows: down and out.
    G.v4 = new T.Vector3(); G.v5 = new T.Vector3(); G.v6 = new T.Vector3(); G.v7 = new T.Vector3();
    G.t1 = new T.Vector3(); G.t2 = new T.Vector3(); G.t3 = new T.Vector3();
    for (const m of ppl) m.castShadow = true;
    for (const o of [G.bat, G.aibat]) o.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    setQuality(phone ? 1 : 2);
  }

  game._t = { stepBall, bounce, trial, aim, serveAim, screenToTable, TY, TL, TW, NET_H, R };
  Object.defineProperty(game, '_G', { get: () => G });
  if (typeof location !== 'undefined' && /[?&]pptest\b/.test(location.search)) window.PP = game;
  Arcade.register('pingpong', game);
})();
