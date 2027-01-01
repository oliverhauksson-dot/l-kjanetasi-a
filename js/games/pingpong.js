/* Ping Pong 3D. Loaded on demand by js/arcade.js the first time the game is opened.
   Real table tennis against the computer, drawn in 3D with three.js (js/vendor, only downloaded for the 3D games), seen from high up
   so you see the whole table. Difficulty 0 to 100% on a dial (see levelAt): a little harder every 10%. First to 11 (win by 2),
   best of 3 games.
   Serve changes every 2 points, every point at 10-10.

   The ball physics are worked out here, not by three.js, in metres and seconds, at real size and speed:
   - a 40 mm ball with air drag (a ping pong ball slows down a lot) and the Magnus force from spin: topspin dips, backspin floats,
     side spin curves;
   - the table bounce has friction, so spin changes the bounce: topspin kicks on, backspin checks up;
   - a ball that clips the top of the net slows down and pops up; a lower one hits the net and drops.
   You only move your bat left and right (mouse, finger or arrow keys): it goes forward and back by itself and swings by itself
   when the ball reaches it. Where the ball hits the bat aims the shot: off the left side it goes left, off the right side right.
   Every shot is a normal shot (no power shots). Spin coming at you still throws your return off: topspin flies long,
   backspin drops into the net.
   To serve: tap, click or press Space. The ball goes up and your bat hits it by itself on the way down.
   Points for the leaderboard: 1 for every point you win, 10 for every game you win, 40 more for winning the match,
   all times 1 at 0%, up to 3 at 100% (1 + difficulty / 50). */
(() => {
  const { ctx, C, clamp, font, setScore, over, ready3d = (r) => (r ? 1 : 0), bar3d = () => {} } = Arcade;

  let T = null, failed = false;
  const here = document.currentScript ? document.currentScript.src : location.href;
  // Asked for again each time the game is opened, until it is there. The ?again is for browsers that remember a failed import.
  let tries = 0;
  const load3d = () => {
    failed = false;
    import(new URL('../vendor/three.module.min.js', here).href + (tries++ ? '?again=' + tries : '')).then((m) => { T = m; }, () => { failed = true; });
  };
  if (!window.PP_NO_3D) load3d();

  let W, H, WIDE; // The size of the picture. WIDE: a phone held sideways (see place() below).
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth01 = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.73; // About a normal spread, size 1.
  const other = (s) => (s === 'p' ? 'c' : 'p');

  /* ---------- The table and the ball ---------- */
  // A real table: 2.74 m by 1.525 m, 76 cm high, net 15.25 cm. The long side runs along z: you are at +z, the computer at -z.
  const TY = 0.76, TL = 1.37, TW = 0.7625, NET_H = 0.1525, NET_OUT = 0.1525, R = 0.02;
  // Your serve: the ball is thrown about 1 m above the table and your bat hits it by itself halfway down.
  const TOSS_VY = 4.5;
  // The computer hits its serve this far above the table. Lower (it was 20 cm) many short serves had no way over the net
  // without touching it, so "LET" came again and again.
  const AI_SERVE_Y = 0.29;
  const GRAV = 9.81;
  const KD = 0.12; // Air drag: 0.5 x air density x drag coefficient x area / mass. A ping pong ball falls no faster than 9 m/s.
  const KM = 0.0032; // Magnus force from spin.
  const SPIN_FADE = 0.3; // The air slows the spin down a little every second.
  const E_TABLE = 0.88, MU_TABLE = 0.25; // Table bounce and grip.
  const BAT_R = 0.08, REACH = BAT_R + R; // A bat blade is about 15 cm across.
  const SUB = 1 / 600; // Physics step.
  const AI_ACC = 90; // How quickly the computer's bat speeds up and slows down (m/s²): smooth, but still quick.
  // The camera: high up behind your end, so the whole table and both bats are in view.
  let CAM; // Where you stand. On a phone held sideways a bit lower and further back, zoomed in: the picture is wide but not high.
  // Three tuned levels: 0%, 50% and 100% on the dial play exactly like these (see levelAt). speed and react: how fast the computer gets to the ball (m/s) and reads your shot (s). pace and spin: how hard
  // it hits. wide: how far it aims for the corners (0 = straight at you). miss: how often it makes a mistake. serves: which serves
  // it uses. reach: how forgiving your bat is. shot: how hard you hit. err: how often your own shots go wrong (see playerHit).
  // mult: leaderboard points times this.
  const LEVELS = [
    { id: 'chill', name: 'CHILL', info: 'Slow balls, sent to your bat', color: '#1f7a55', speed: 2.4, react: 0.24, pace: 0.55, spin: 0.3, wide: 0.12, smash: false, miss: 0.13, serves: 0, reach: 1.7, shot: 5, err: 0.8, mult: 1 },
    { id: 'moderate', name: 'MODERATE', info: 'Some pace and some corners', color: '#2d52c9', speed: 3.2, react: 0.16, pace: 0.78, spin: 0.65, wide: 0.55, smash: true, miss: 0.1, serves: 0.65, reach: 1.3, shot: 6, err: 1.1, mult: 2 },
    { id: 'pro', name: 'PROFESSIONAL', info: 'Fast spin, into the corners', color: '#c8452a', speed: 4.0, react: 0.1, pace: 0.92, spin: 1, wide: 1, smash: true, miss: 0.05, serves: 1, reach: 1.1, shot: 7, err: 1.2, mult: 3 },
  ];
  // The difficulty for a dial number (0 to 100). It goes up in steps of 10, rounded to the nearest: 64 plays as 60, 65 as 70.
  // 0 plays like Chill, 50 like Moderate, 100 like Professional, and each step in between is part way between the two either side.
  function levelAt(n) {
    const d = clamp(Math.round(n / 10) * 10, 0, 100);
    const [a, b, k] = d <= 50 ? [LEVELS[0], LEVELS[1], d / 50] : [LEVELS[1], LEVELS[2], (d - 50) / 50];
    const L = { d, name: d + '%', color: LEVELS[d < 35 ? 0 : d < 75 ? 1 : 2].color, sayColor: ['#7ee0a8', '#9db8ff', '#ff9a7d'][d < 35 ? 0 : d < 75 ? 1 : 2] };
    for (const p of ['speed', 'react', 'pace', 'spin', 'wide', 'miss', 'serves', 'reach', 'shot', 'err', 'mult']) L[p] = lerp(a[p], b[p], k);
    L.gentle = clamp(1 - d / 50, 0, 1); // How many of its shots and serves are Chill's soft ones (all at 0%, none from 50%).
    L.smash = clamp(d / 50, 0, 1); // How often it smashes a high ball when it can.
    return L;
  }
  // The dial number you set (0 to 100), kept on this device. Players from before the dial had a level (0, 1, 2): that's 0, 50 or 100.
  const store = {
    get() {
      try {
        const n = localStorage.getItem('pp-dial');
        if (n !== null && n !== '' && +n >= 0 && +n <= 100) return Math.round(+n);
        const old = localStorage.getItem('pp-level');
        if (old === '0' || old === '1' || old === '2') return +old * 50;
      } catch (e) { /* Private mode. */ }
      return 50;
    },
    set(n) { try { localStorage.setItem('pp-dial', String(n)); } catch (e) { /* Private mode. */ } },
  };
  /* ---------- The difficulty dial ----------
     The start screen sets the difficulty with a round dial from 0 to 100%, ported from React Bits' CometDial
     (reactbits.dev, MIT + Commons Clause) to plain canvas: no React. It looks like the demo there.
     Drag the bead round the ring (or flick it, it carries on a bit), with a comet trail while it moves. Arrows turn it by 1
     (Shift by 10), Play (or Space) starts. Sizes are in game pixels (400 x 640). */
  const DIAL = { x: 200, y: 300, r: 100, sweep: 320, thick: 6.25, dead: 55, out: 165 }; // CometDial at size 250: ring radius 80 of 100.
  DIAL.start = 90 + (360 - DIAL.sweep) / 2; DIAL.end = DIAL.start + DIAL.sweep; // Degrees, clockwise from 3 o'clock; the gap is at the bottom.
  const PLAY_BTN = [120, 468, 160, 48];
  // The layout. r is 0, or how wide the picture is when a phone is held sideways (see wide() in js/arcade.js): then the dial is on the left, Play on the right.
  function place(r) {
    WIDE = r > 0; H = WIDE ? 360 : 640; W = WIDE ? Math.round(H * r) : 400;
    CAM = WIDE ? { p: [0, TY + 1.5, TL + 2.4], l: [0, TY + 0.03, 0.2], fov: 31 } : { p: [0, TY + 2.3, TL + 2.2], l: [0, TY - 0.2, 0.2], fov: 48 };
    DIAL.x = WIDE ? Math.round(W * 0.29) : 200; DIAL.y = WIDE ? 186 : 300;
    PLAY_BTN[0] = (WIDE ? Math.round(W * 0.71) : 200) - 80; PLAY_BTN[1] = WIDE ? 200 : 468;
  }
  place(0);
  const DIAL_BG = '#120f17', DIAL_EDGE = '#2f293a', DIAL_ACCENT = '#f5f5f5', DIAL_INK = '#fdfdfd'; // As on reactbits.dev.
  const DMIN = 0, DMAX = 100, DRANGE = DMAX - DMIN;
  const DK = 12, V_FULL = 4, TAU_FOLLOW = 0.06, TAU_V = 0.05, DECEL = 0.99, STALE_MS = 80;
  const SPRING = 375, CRIT = 2 * Math.sqrt(SPRING); // CometDial's speed 25.
  const TAP_BOUNCE = 0.2, FLICK_BOUNCE = 0.1, V_FLICK = 2, COMET_REACH = 180, COMET_W = 15;
  const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The dial's words are in Geist (fonts/geist-500.woff2, Latin only, SIL Open Font License), loaded only when Ping Pong opens.
  const GEIST = (px) => '500 ' + px + 'px Geist, Inter, system-ui, sans-serif';
  if (typeof FontFace === 'function' && typeof document !== 'undefined' && document.fonts) {
    new FontFace('Geist', 'url(' + new URL('../../fonts/geist-500.woff2', here).href + ')', { weight: '500' }).load().then((f) => document.fonts.add(f), () => {});
  }
  const inRect = (p, [x, y, w, h]) => p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;

  // One small step of a flying ball. hit(kind, side) is told about every bounce: 'table', 'net' (into it), 'clip' (over the top), 'floor'.
  function stepBall(b, dt, hit) {
    const py = b.y, pz = b.z;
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
  // That is up to 180 tries, too much for one moment on a slow phone, so it can also be done bit by bit: every next() of
  // serveSearch() is one try, and the last one has the serve. serveAim() does all of it at once.
  function* serveSearch(pos, dir, tx, depth, speed, top, side) {
    let best = null;
    for (const f of [1, 0.9, 1.1, 0.8, 1.25, 0.7, 1.4, 1.6, 0.6, 0.5, 0.42, 0.35]) { // Slower ones too: a serve hit high up needs them.
      for (let k = 0.9; k >= 0.2; k -= 0.05) {
        const z1 = -dir * TL * k, x1 = pos.x + (tx - pos.x) * 0.3;
        const s = aimAt(pos, x1, z1, x1, speed * f, top, side);
        const all = trial(s, 2, 3), ev = all.filter((q) => q.k !== 'clip'), a = ev[0], b = ev[1];
        let cost = 99 + k;
        if (a && a.k === 'table' && Math.sign(a.z) === -dir && b && b.k === 'table' && Math.sign(b.z) === dir) {
          cost = Math.abs(Math.abs(b.z) - depth) + Math.abs(b.x - tx) * 0.5 + Math.abs(f - 1) * 0.3 + Math.max(0, all.over - 0.12) * 2;
          if (all.length > ev.length || !(all.over >= 0.03) || Math.abs(b.z) > TL - 0.05 || Math.abs(b.x) > TW - 0.04) cost += 5; // So near the edge it can just miss the table.
        }
        if (!best || cost < best.cost) best = { s, cost };
        yield;
      }
      if (best.cost < 0.5) break;
    }
    // Nothing lands? Aim nearer the middle with less side spin, like a player playing it safe.
    if (best.cost >= 99 && (Math.abs(tx) > 0.1 || Math.abs(side) > 20)) return yield* serveSearch(pos, dir, tx * 0.5, depth, speed, top, side * 0.5);
    return best.s;
  }
  function finish(search) { let r; do r = search.next(); while (!r.done); return r.value; }
  const serveAim = (...a) => finish(serveSearch(...a));

  /* ---------- Pointer to bat ---------- */
  // Your bat goes left and right under the mouse or your finger: the screen x is turned into the x across the table, at the bat's
  // depth, so the bat is always right under the pointer. Before the 3D is ready: the full width of the screen is a step to each side.
  function screenToX(sx, z, y) {
    if (!G) return clamp(((sx / W) * 2 - 1) * 1.05, -1.05, 1.05);
    const c = G.v1.set(0, y, z).project(G.cam).x, k = G.v2.set(1, y, z).project(G.cam).x - c;
    return clamp(((sx / W) * 2 - 1 - c) / (k || 1), -(TW + 0.35), TW + 0.35);
  }
  let touchy = false; // The last pointer was a finger: then the bat sits a bit above it, so the finger doesn't hide it.
  if (typeof window.addEventListener === 'function') window.addEventListener('pointerdown', (e) => { touchy = e.pointerType === 'touch'; }, true);

  /* ---------- The game ---------- */
  const game = {
    W, H, color: 'var(--cyan)', title: 'Ping Pong', label: 'Points', quietScore: true,
    ownQuality: 1, lowest: false, // The shell leaves the picture quality to this game (see setQuality()); lowest: it can't go lighter.
    hint: 'Turn the dial from 0% (easiest) to 100% (hardest) and press Play. Move the mouse or your finger left and right to get in line with the ball: your bat swings by itself. Off the side of the bat, the ball goes that way. To serve, tap or click: the ball goes up and your bat hits it by itself. Or <kbd>←</kbd><kbd>→</kbd> to move and <kbd>Space</kbd> to serve. First to 11, best of 3 games. <kbd>P</kbd> to pause',
    // Closing the game gives the 3D picture's memory back (see Arcade.free3d). draw() builds it again next time.
    stop() { lastQ = null; if (G) { if (Arcade.free3d) Arcade.free3d(G.r); G = null; } },
    // The phone was turned: a new layout. draw() gives the camera its new shape. A finger on the dial lets go, because the dial moves.
    wide(r) { place(r); this.W = W; this.H = H; if (this.dial) Object.assign(this.dial, { grip: null, playDown: false, pending: false }); },
    reset() {
      if (failed && !T) load3d();
      this.t = 0; this.keys = {};
      this.score = { p: 0, c: 0 }; this.games = { p: 0, c: 0 }; this.gameNo = 0; this.pts = 0; setScore(0);
      this.first = Math.random() < 0.5 ? 'p' : 'c';
      this.bat = { x: 0, y: TY + 0.15, z: TL + 0.45, tx: 0, tz: TL + 0.45, hist: [], swing: 0, kz: 0 };
      this.ai = { x: 0, y: TY + 0.15, z: -TL - 0.5, vx: 0, vz: 0, tx: 0, tz: -TL - 0.5, react: 0, swing: 0, swingType: 'drive', serveT: 0, serve: null };
      this.ball = { x: 0, y: TY + 0.1, z: TL + 0.3, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, held: true };
      this.cam = { x: 0, v: 0 };
      this.nextGame = false; this.ending = null;
      this.dialN = store.get(); // The number on the dial.
      this.L = levelAt(this.dialN);
      this.dial = { r: this.dialN, vel: 0, to: this.dialN, c: CRIT, anim: false, grip: null, pending: false, playDown: false, hover: false, v: 0, rPrev: null, last: null };
      this.aimX = 0;
      this.newPoint();
      this.flash = null; this.msg = null;
      this.phase = 'pick'; // First set the difficulty (see pick and drawPick).
    },
    pick() {
      this.L = levelAt(this.dialN); store.set(this.dialN);
      this.phase = 'play'; this.newPoint();
      this.say(this.L.name, 'First to 11, best of 3 games', this.L.sayColor, 2, true);
    },
    // The dial's value (0 to 100, not rounded) where the pointer is, as CometDial's angleAt: past either end of the ring it
    // sticks to the end you were nearer, so dragging round the gap doesn't flip 0 to 100.
    dialAt(p) {
      const g = this.dial.grip, gap = 360 - DIAL.sweep;
      let rel = ((Math.atan2(p.y - DIAL.y, p.x - DIAL.x) * 180) / Math.PI - DIAL.start + 720) % 360;
      if (rel > DIAL.sweep) rel = g && g.side ? (g.side === 'hi' ? DIAL.sweep : 0) : rel < DIAL.sweep + gap / 2 ? DIAL.sweep : 0;
      else if (g) g.side = rel > DIAL.sweep / 2 ? 'hi' : 'lo';
      return DMIN + (rel / DIAL.sweep) * DRANGE;
    },
    // The number on the dial changed (or the dial came to rest: done). A soft tick each time it crosses into a new step of 10.
    dialSet(v, done) {
      const n = clamp(Math.round(v), DMIN, DMAX);
      if (n !== this.dialN) {
        const L = levelAt(n);
        if (L.d !== this.L.d) Arcade.sfx.tone(420 + L.d * 6, 0.025, 'triangle', 0.04);
        this.dialN = n; this.L = L;
      }
      if (done) store.set(n);
    },
    // Send the dial's reading to a level on a spring. bounce: 0 stops dead, more rings a little.
    dialLaunch(to, bounce, vel) {
      const D = this.dial;
      D.to = to; if (vel !== undefined) D.vel = vel; D.c = CRIT * (1 - clamp(bounce, 0, 0.9));
      if (reduceMotion()) { D.r = to; D.vel = 0; D.anim = false; } else D.anim = true;
    },
    dialPoint(p) {
      const D = this.dial; D.last = p;
      if (D.pending) { // The first point of a press: what was pressed?
        D.pending = false;
        if (inRect(p, PLAY_BTN)) { D.playDown = true; return; }
        const d = Math.hypot(p.x - DIAL.x, p.y - DIAL.y);
        if (d < DIAL.dead || d > DIAL.out) return;
        D.grip = { at: null, hist: [], side: null, moved: false, x0: p.x, y0: p.y };
        const at = this.dialAt(p);
        D.grip.hist.push([performance.now(), at]);
        this.dialSet(at, false); this.dialLaunch(clamp(Math.round(at), DMIN, DMAX), TAP_BOUNCE);
        return;
      }
      const g = D.grip;
      if (!g) { D.hover = inRect(p, PLAY_BTN); return; }
      if (!g.moved) { if (Math.hypot(p.x - g.x0, p.y - g.y0) < 8) return; g.moved = true; D.anim = false; }
      g.at = this.dialAt(p);
      g.hist.push([performance.now(), g.at]); if (g.hist.length > 4) g.hist.shift();
      this.dialSet(g.at, false);
    },
    dialUp() {
      const D = this.dial, g = D.grip;
      if (D.playDown) { D.playDown = false; if (!D.last || inRect(D.last, PLAY_BTN)) this.pick(); return; }
      if (!g) return;
      D.grip = null;
      if (!g.moved) { this.dialSet(this.dialN, true); return; }
      // A flick carries on a little past where you let go.
      const h = g.hist, a = h[0], b = h[h.length - 1];
      const stale = performance.now() - b[0] > STALE_MS;
      const v = stale || h.length < 2 ? 0 : ((b[1] - a[1]) / Math.max(1, b[0] - a[0])) * 1000;
      const bounce = TAP_BOUNCE + (FLICK_BOUNCE - TAP_BOUNCE) * clamp(Math.abs(v) / DRANGE / V_FLICK, 0, 1);
      const to = clamp(Math.round((g.at ?? this.dialN) + v * (DECEL / (1 - DECEL)) / 1000), DMIN, DMAX);
      this.dialSet(to, true); this.dialLaunch(to, bounce, v);
    },
    // A key: the reading jumps straight there, as in CometDial.
    dialTurn(to) { to = clamp(Math.round(to), DMIN, DMAX); this.dialSet(to, true); Object.assign(this.dial, { r: to, to, vel: 0, anim: false }); },
    dialStep(dt) {
      const D = this.dial, g = D.grip;
      dt = Math.min(dt, 0.05);
      if (g && g.moved && g.at != null) {
        const was = D.r;
        D.r = reduceMotion() ? g.at : D.r + (g.at - D.r) * (1 - Math.exp(-dt / TAU_FOLLOW));
        D.vel = dt > 0 ? (D.r - was) / dt : 0;
      } else if (D.anim) {
        const steps = Math.ceil(dt / 0.004), h = dt / steps;
        for (let i = 0; i < steps; i++) { D.vel += (-SPRING * (D.r - D.to) - D.c * D.vel) * h; D.r += D.vel * h; }
        if (Math.abs(D.r - D.to) < 0.02 && Math.abs(D.vel) < 0.2) { D.r = D.to; D.vel = 0; D.anim = false; }
      }
      const vRaw = D.rPrev == null || dt === 0 || reduceMotion() ? 0 : (D.r - D.rPrev) / dt / DRANGE;
      D.rPrev = D.r;
      D.v += (vRaw - D.v) * (1 - Math.exp(-dt / TAU_V)); // How fast the bead moves, smoothed: sets the comet's length.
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
        this.planServe({ x: ai.serveX + 0.02, y: TY + AI_SERVE_Y, z: -TL - 0.12 });
      } else { ai.tx = 0; ai.tz = -TL - 0.55; ai.react = 0; }
      this.bat.pz = null; // Where your bat goes to meet the next ball (see planBat). None yet: it waits behind the table.
      if (s === 'p') this.bat.tx = clamp(this.bat.tx, -0.9, 0.9); // You serve from where the bat is. Further out beside the table no serve can land.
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
        // Where will the bat hit it? The serve is worked out bit by bit while the ball is in the air (see update), not in one go at the hit.
        while (c.y > (top + TY) / 2) stepBall(c, SUB, () => {});
        this.planMine({ x: c.x, y: c.y, z: c.z });
      }
      this.prevRel = null; this.prevA = null;
    },
    // Your serve goes where the bat aimed at the tap: across from the ball to the pointer.
    planMine(pos) {
      const lat = clamp((this.aimX - pos.x) * 3, -4, 4), fwd = 6.5;
      const side = clamp(-lat * 40, -250, 250), tx = clamp(pos.x * 0.3 + lat * 0.18, -0.55, 0.55); // Aim inside the lines.
      this.mine = { pos, search: serveSearch(pos, -1, tx, TL - 0.15, clamp(4 + 0.55 * fwd, 4, 10), clamp(80 + 25 * fwd, 80, 350), side), shot: null };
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
    // Is the dial on the screen? While the 3D is on its way (or didn't come), a key or a tap must not start a match that nobody sees.
    ready() { return !!(G && G.on) || !!window.PP_NO_3D; },
    point(p) {
      if (this.phase === 'pick') { if (this.ready()) this.dialPoint(p); return; }
      const bat = this.bat;
      this.aimX = screenToX(p.x, bat.z, bat.y);
      if (!this.serving()) bat.tx = this.aimX; // While you serve the bat stays under the ball; the pointer aims the serve.
      bat.hist.push({ t: performance.now(), x: this.aimX, z: bat.tz });
      if (bat.hist.length > 24) bat.hist.shift();
    },
    press(down) {
      if (this.phase === 'pick') { if (!this.ready()) return; if (down) this.dial.pending = true; else this.dialUp(); return; }
      if (!down) return;
      this.serveTap();
    },
    // A tap, a click or Space serves: the ball goes up and the bat hits it by itself. In a rally a tap does nothing.
    // (Not called tap(): the shell would then call it a second time when the finger or mouse button comes up.)
    serveTap() {
      if (this.serving() && this.ball.held) this.tossNext = true;
    },
    key(e, down) {
      this.keys[e.code] = down;
      if (!down) return;
      if (this.phase === 'pick') { // Arrows turn the dial (held down, they keep turning it).
        if (!this.ready()) return;
        const n = this.dialN, big = e.shiftKey ? 10 : 1;
        if (e.code === 'ArrowDown' || e.code === 'ArrowLeft') this.dialTurn(n - big);
        else if (e.code === 'ArrowUp' || e.code === 'ArrowRight') this.dialTurn(n + big);
        else if (/^(PageDown|PageUp|Home|End)$/.test(e.code)) { // These would scroll the page too.
          if (e.preventDefault) e.preventDefault();
          this.dialTurn(e.code === 'Home' ? DMIN : e.code === 'End' ? DMAX : n + (e.code === 'PageUp' ? 10 : -10));
        }
        else if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) this.pick();
        return;
      }
      if (e.repeat) return;
      if (e.code === 'Space') this.serveTap();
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
      if (ai.serve && !ai.serve.shot) for (let i = 0; i < 2 && !ai.serve.shot; i++) { const r = ai.serve.search.next(); if (r.done) ai.serve.shot = r.value; }
      const my = this.mine;
      if (my && !my.shot) for (let i = 0; i < 2 && !my.shot; i++) { const r = my.search.next(); if (r.done) my.shot = r.value; }
      if (this.phase === 'pick') { this.dialStep(dt); return; } // Waiting for a level.
      // Arrow keys move the bat left and right.
      const k = this.keys, kx = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0);
      if (kx) { this.aimX = clamp((this.serving() ? this.aimX : bat.tx) + kx * 2.6 * dt, -(TW + 0.35), TW + 0.35); if (!this.serving()) bat.tx = this.aimX; }
      // Forward and back is done for you: the bat waits behind the table and goes to meet the ball where it is easiest to hit.
      const wantZ = this.serving() ? TL + 0.3 : bat.pz ?? TL + 0.35;
      bat.tz += clamp(wantZ - bat.tz, -6 * dt, 6 * dt);
      if (this.phase !== 'play') {
        this.wait -= dt;
        if (this.wait <= 0) {
          if (this.phase === 'end') { this.finishNow(); return; }
          if (this.nextGame) { this.nextGame = false; this.score = { p: 0, c: 0 }; this.gameNo++; }
          this.newPoint();
        }
      }
      if (this.tossNext) { this.tossNext = false; this.toss(); }
      // While you serve, the bat lines up with the ball by itself. The pointer aims the serve (aimX).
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
    },

    stepAI(dt) {
      const ai = this.ai, b = this.ball, r = this.rally;
      if (ai.react > 0) { ai.react -= dt; if (ai.react <= 0) this.planAI(); }
      // Serving: throw the ball up, hit it on the way down.
      if (this.phase === 'play' && r.server === 'c' && r.inServe && r.hitter === null) {
        if (b.held) { ai.serveT -= dt; if (ai.serveT <= 0) this.toss(); }
        else if (b.vy < 0 && b.y < TY + AI_SERVE_Y) this.aiServe();
      }
      // Move towards where it wants to be: speed up smoothly, then slow down so it stops right there (no jerky starts and stops).
      const dx = ai.tx - ai.x, dz = ai.tz - ai.z, d = Math.hypot(dx, dz);
      const sp = d > 1e-4 ? Math.min(this.L.speed, Math.sqrt(2 * AI_ACC * d)) / d : 0;
      const ux = dx * sp - ai.vx, uz = dz * sp - ai.vz, ul = Math.hypot(ux, uz), most = AI_ACC * dt;
      if (ul > most) { ai.vx += ux / ul * most; ai.vz += uz / ul * most; } else { ai.vx = dx * sp; ai.vz = dz * sp; }
      ai.x += ai.vx * dt; ai.z += ai.vz * dt;
      if (d < 0.003 && Math.hypot(ai.vx, ai.vz) < 0.3) { ai.x = ai.tx; ai.z = ai.tz; ai.vx = ai.vz = 0; }
    },

    stepBall(dt) {
      const b = this.ball, bat = this.bat, ai = this.ai;
      if (b.held) { this.placeHeld(); return; }
      stepBall(b, dt, (kind, side) => this.event(kind, side));
      if (this.phase !== 'play') return;
      // Did the ball and your bat meet? The ball crossed the bat's plane (or the bat swung through the ball), close enough sideways.
      const rel = b.z - bat.z;
      if (this.prevRel !== null && this.prevRel < 0 && rel >= 0) { // The ball reached your bat: it swings by itself.
        if (this.canHit('p') === 'rally' && Math.abs(b.x - bat.x) < REACH * this.L.reach && this.heightOk()) this.playerHit('rally');
      }
      this.prevRel = rel;
      // The computer also reaches for a slow ball that stops short of its bat.
      const relA = ai.z - b.z;
      if ((this.prevA !== null && this.prevA < 0 && relA >= 0) || (Math.abs(b.vz) < 2 && Math.hypot(b.x - ai.x, relA) < REACH * 0.8)) {
        if (this.canHit('c') === 'rally' && Math.abs(b.x - ai.x) < REACH && this.heightOk()) this.aiHit();
      }
      this.prevA = relA;
      // Your serve: the bat hits the tossed ball by itself, halfway down.
      if (this.serving() && !b.held && b.vy < 0 && b.y <= (this.tossTop + TY) / 2 && this.canHit('p') === 'serve') return this.playerHit('serve');
      if (this.serving() && !b.held && b.vy < 0 && b.y < TY - 0.06) return this.serveAgain();
      if (this.phase === 'play' && (b.y < TY - 0.3 || Math.abs(b.z) > 5 || Math.abs(b.x) > 4)) this.out();
    },
    heightOk() {
      const b = this.ball;
      const top = this.serving() ? Math.max(TY + 0.85, (this.tossTop || 0) + 0.05) : TY + 1.1; // Your serve: anywhere up the throw.
      return b.y > TY - 0.12 && b.y < top && (Math.abs(b.z) > TL || b.y > TY + R * 0.5);
    },
    canHit(who) {
      const r = this.rally;
      if (this.phase !== 'play') return false;
      if (r.inServe && r.server === who && r.hitter === null && !this.ball.held) return 'serve';
      if (!r.inServe && r.hitter === other(who) && r.bounces.length === 1 && r.bounces[0] === who) return 'rally';
      return false;
    },

    // Your shot. See the top of the file.
    playerHit(kind) {
      const b = this.ball, bat = this.bat, L = this.L;
      // The swing is done for you. Where the ball meets the bat aims it (-1 = the left edge, 1 = the right edge).
      const offN = clamp((b.x - bat.x) / (REACH * L.reach), -1, 1);
      const fwd = kind === 'serve' ? 6.5 : L.shot;
      const lat = kind === 'serve' ? clamp((this.aimX - b.x) * 3, -4, 4) : offN * 2;
      const pos = { x: b.x, y: b.y, z: b.z };
      let s;
      if (kind === 'serve') {
        const m = this.mine;
        if (!m || Math.hypot(pos.x - m.pos.x, pos.y - m.pos.y, pos.z - m.pos.z) > 0.01) this.planMine(pos); // Not where it should be? Then once more from here.
        s = this.mine.shot || finish(this.mine.search); this.mine = null;
      } else {
        const vin = Math.hypot(b.vx, b.vz), tIn = b.wx, sIn = b.wy;
        let speed, top, depth;
        if (fwd < 1.2) { speed = clamp(0.5 * vin + 1.2, 2.5, 9); top = 20; depth = 0.9; } // A block: the ball comes off the bat.
        else { speed = clamp(4.5 + 0.8 * fwd, 4.5, 17); top = clamp(40 + 28 * fwd, 40, 450); depth = clamp(0.5 + 0.06 * fwd, 0.5, 1.3); }
        const tx = clamp(b.x * 0.3 + offN * 0.55, -0.7, 0.7), side = clamp(-lat * 30, -220, 220);
        // Too near the net to hit it that hard? Then softer, until it lands (the computer does the same in aiHit).
        for (const f of [1, 0.85, 0.7, 0.6, 0.5, 0.42]) {
          s = aim(pos, tx, -depth, speed * f, top * f, side);
          const e = trial(s, 1).find((q) => q.k !== 'clip');
          if (e && e.k === 'table' && e.z < -0.15 && e.z > -TL + 0.05) break;
        }
        const kk = 1 / (1 + 0.45 * fwd);
        s.vy += 0.003 * tIn * kk + gauss() * (0.06 + 0.012 * fwd);
        s.vx += 0.002 * sIn * kk + gauss() * (0.1 + 0.02 * fwd);
      }
      if (kind !== 'serve') { // Even a good shot goes wrong sometimes: more off the side of the bat, and against pace or spin.
        const vin = Math.hypot(b.vx, b.vz), spin = Math.abs(b.wx);
        const risk = (0.03 + 0.06 * offN * offN + clamp((vin - 8) * 0.012, 0, 0.08) + clamp((spin - 200) / 4000, 0, 0.06)) * L.err;
        if (Math.random() < risk) s.vy += (Math.random() < 0.5 ? -1 : 1) * (0.7 + Math.random() * 0.5); // Into the net or long.
      }
      if (kind !== 'serve' && Math.abs(offN) > 0.92 && Math.random() >= L.gentle) { // Off the very edge of the bat (not at 0%).
        s.vy += gauss() * 0.8; s.vx += gauss() * 1.0; s.vz *= 0.8;
        this.flash = { text: 'OFF THE EDGE OF THE BAT!', color: '#c8452a', t: 0.8 };
      }
      this.launch(s, 'p');
      bat.swing = 0.16; bat.pz = null;
      this.ai.react = L.react + Math.random() * 0.04;
      this.ai.tx = clamp(b.x * 0.3, -0.4, 0.4); this.ai.tz = -TL - 0.55;
    },
    launch(s, who) {
      const b = this.ball, r = this.rally;
      Object.assign(b, { vx: s.vx, vy: s.vy, vz: s.vz, wx: s.wx, wy: s.wy, wz: s.wz });
      r.hitter = who; r.bounces = []; r.shots++; r.netHit = false;
      if (!r.inServe) r.net = false;
      this.sound('bat', Math.hypot(s.vx, s.vy, s.vz));
      if (who === 'c') this.planBat();
    },
    // Where should your bat meet the computer's ball? After it bounces on your side, as near the top of the bounce as it can,
    // between a little over your end of the table and well behind it. Your bat goes there by itself; you only line it up sideways.
    planBat() {
      const b = { ...this.ball }, bat = this.bat;
      let t = 0, bounced = false, peak = null, last = null;
      while (t < 2.5) {
        const vy0 = b.vy; let hit = false;
        stepBall(b, 1 / 300, (k, side) => { if (k === 'table' && side > 0) hit = true; }); t += 1 / 300;
        if (hit) bounced = true;
        if (b.y < TY - 0.1 || b.z > TL + 1.2) break;
        if (bounced && b.z > TL - 1.15) {
          last = { z: b.z, y: b.y };
          if (!peak && vy0 >= 0 && b.vy < 0) peak = last;
        }
      }
      const at = peak || last;
      bat.pz = at ? clamp(at.z, TL - 1.1, TL + 0.75) : null;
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
        const need = Math.hypot(s.x - ai.x, s.z - ai.z) / this.L.speed + this.L.speed / AI_ACC * 0.5; // Plus the time to speed up and slow down.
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
      const L = this.L, away = pl.x > 0.12 ? -1 : pl.x < -0.12 ? 1 : (Math.random() < 0.5 ? -1 : 1);
      // Where it aims: into the corner away from you at 100%, closer to your bat when it's easier.
      const wide = lerp(clamp(pl.x, -0.5, 0.5) * 0.8, (0.42 + Math.random() * 0.2) * away, L.wide);
      let speed, top, depth, tx, type;
      const soft = Math.random() < L.gentle; // Chill's soft shot: always at 0%, less and less up to 50%.
      if (soft) { type = 'drive'; speed = 6.5 + Math.random() * 1.5; top = 120; depth = 0.85 + Math.random() * 0.2; tx = wide; }
      else if (h > 0.3 && st < 0.5 && Math.random() < L.smash) { type = 'smash'; speed = 14.5 + Math.random() * 2.5; top = 150; depth = 0.9 + Math.random() * 0.2; tx = wide; }
      else if (tIn < -100 && b.z > -TL - 0.1) {
        if (Math.random() < 0.6) { type = 'push'; speed = 3.8 + Math.random() * 1.2; top = -(180 + Math.random() * 120); depth = Math.random() < 0.5 ? 0.45 : 1.15; tx = wide * 0.9; }
        else { type = 'flick'; speed = 8.5; top = 220; depth = 1.1; tx = wide; }
      } else if (tIn < -100) { type = 'loop'; speed = 8.5 + Math.random() * 1.5; top = 380 + Math.random() * 120; depth = 1.1 + Math.random() * 0.15; tx = wide; }
      else { type = 'drive'; speed = 9.5 + Math.random() * 3; top = 220 + Math.random() * 180; depth = 0.9 + Math.random() * 0.22; tx = Math.random() < 0.2 ? clamp(pl.x, -0.5, 0.5) : wide; }
      if (st > 0.5) speed *= 0.8;
      speed *= soft ? 1 : L.pace; top *= L.spin;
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
      if (Math.random() < L.miss + 0.08 * st) s.vy += (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.6); // Even the best miss sometimes.
      this.launch(s, 'c');
      ai.swing = 0.35; ai.swingType = type;
      ai.tx = clamp(b.x * 0.4, -0.35, 0.35); ai.tz = -TL - 0.5; ai.plan = null;
    },

    // The computer picks its serve while it still holds the ball, and works out how to hit it bit by bit (see update()).
    // pos: where the ball will be when it hits it.
    planServe(pos) {
      const L = this.L, side = Math.random() < 0.5 ? -1 : 1, q = Math.random() * L.serves;
      let a; // Where to (across, then how far past the net), how fast, topspin (minus: backspin) and side spin.
      if (Math.random() < L.gentle) a = [side * 0.15, 1.0, 4.2, 60, 0]; // A gentle serve down the middle.
      else if (q < 0.4) a = [side * (0.15 + Math.random() * 0.35), 0.7, 3.4, -200, gauss() * 60]; // Short backspin. Shorter or slower (it was 0.45 at 2.8) and it dies behind the net, where no bat can reach it.
      else if (q < 0.65) a = [side * (0.5 + Math.random() * 0.15), TL - 0.15, 8, 260, gauss() * 50]; // Long and fast.
      else if (q < 0.85) a = [side * (0.3 + Math.random() * 0.3), 0.7 + Math.random() * 0.5, 4, 40, side * 260]; // Side spin.
      else a = [side * (0.4 + Math.random() * 0.25), TL - 0.2, 6.5, -200, gauss() * 50]; // Long backspin.
      this.ai.serve = { pos, a, swing: q < 0.4 ? 'push' : 'drive', search: serveSearch(pos, 1, ...a), shot: null };
    },
    aiServe() {
      const b = this.ball, ai = this.ai, p = ai.serve;
      let s = p.shot || finish(p.search);
      // The ball isn't where it thought it would be (it was still on its way there)? Then it aims again from here.
      if (Math.hypot(b.x - p.pos.x, b.y - p.pos.y, b.z - p.pos.z) > 0.01) s = serveAim({ x: b.x, y: b.y, z: b.z }, 1, ...p.a);
      s.vy += gauss() * 0.012; s.vx += gauss() * 0.02;
      this.launch(s, 'c');
      ai.serve = null; ai.swing = 0.35; ai.swingType = p.swing;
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
      if (win === 'p') { this.pts += this.L.mult; setScore(Math.round(this.pts)); this.sound('win'); } else this.sound('lose');
      if (win === 'p' && this.rally.shots >= 12) Arcade.stat('pprally');
      const done = sc[win] >= 11 && sc[win] - sc[loser] >= 2;
      const line = sc.p + ' - ' + sc.c;
      if (!done) {
        this.say(win === 'p' ? 'YOUR POINT' : 'CPU POINT', why, win === 'p' ? '#b8e65c' : '#ff6b9a', 1.5);
        return;
      }
      this.games[win]++;
      if (win === 'p') { this.pts += 10 * this.L.mult; setScore(Math.round(this.pts)); if (this.L.d >= 50) Arcade.stat('ppgame'); } // Badges: 50% or harder.
      if (this.games[win] >= 2) {
        const youWon = win === 'p';
        if (youWon) { this.pts += 40 * this.L.mult; setScore(Math.round(this.pts)); if (this.L.d >= 50) Arcade.stat('ppwin'); }
        this.phase = 'end'; this.wait = 2.4;
        const gl = this.games.p + '-' + this.games.c;
        this.say(youWon ? 'YOU WIN!' : 'CPU WINS', 'Games ' + gl + '. Last game ' + line, youWon ? '#ffd56b' : '#ff6b9a', 2.4, true);
        this.pts = Math.round(this.pts);
        this.ending = { score: this.pts, title: youWon ? 'You beat the computer!' : null, msg: youWon ? 'You won the match ' + gl + '! Points: ' + this.pts + '.' : 'The computer won ' + gl + '. Points: ' + this.pts + '.' };
        return;
      }
      this.nextGame = true; this.wait = 2.6;
      this.say(win === 'p' ? 'GAME TO YOU' : 'GAME TO CPU', line + '. Games ' + this.games.p + '-' + this.games.c, win === 'p' ? '#ffd56b' : '#ff6b9a', 2.6, true);
    },

    // The Game Over box, a moment after the last point, or at once when the player leaves before that.
    finishNow() { if (this.phase === 'end') { const e = this.ending; this.ending = null; this.phase = 'over'; over(e.score, e.msg, e.title); } },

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
    // The 3D picture.
    picture() {
      const cam = G.cam, cw = Math.min(ctx.canvas.width, Math.round(QUAL[G.q].px * (WIDE ? Math.sqrt(1.6 * W / H) : 1))), ch = Math.round(cw * H / W); // A wide picture has as many points as an upright one.
      if (G.cw !== cw || G.ch !== ch) { G.cw = cw; G.ch = ch; G.r.setSize(cw, ch, false); cam.aspect = W / H; cam.fov = CAM.fov; cam.updateProjectionMatrix(); }
      // Running slowly (under about 40 frames a second for 3 seconds)? Step the picture quality down, if that helps (see Arcade.gfx.step).
      // A frame that took longer than 0.15 s counts as 0.15 s (it used to be left out, so the slowest computers never
      // stepped down). Only a real break, like a visit to another tab, is left out.
      const now = performance.now(), gap = G.lastT ? now - G.lastT : 16, fdt = Math.min(gap, 150); G.lastT = now;
      if (gap < 1500 && this.phase === 'play') {
        G.ft += (fdt - G.ft) * 0.05;
        G.watch += fdt / 1000;
        if (G.watch > 3 && Arcade.gfx?.step) { const q = Arcade.gfx.step('pingpong', G, G.ft / 1000, 1 / 40); if (q !== G.q) { setQuality(q); G.ft = 16; } G.watch = 0; }
      }
      this.place3d();
      cam.position.set(CAM.p[0] + this.cam.x, CAM.p[1], CAM.p[2]); cam.lookAt(CAM.l[0] + this.cam.x * 0.75, CAM.l[1], CAM.l[2]);
      G.r.render(G.scene, cam);
    },
    draw() {
      if (!G && T && !failed) setup();
      const on = failed ? 0 : ready3d(G && G.r, G && G.scene, G && G.cam, () => this.picture()); if (G) G.on = on === 1;
      if (on < 1) {
        ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = C.ink; ctx.font = font(12); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(failed ? "3D DIDN'T LOAD" : 'SETTING UP THE TABLE...', W / 2, H / 2); if (!failed) bar3d(on, W / 2, H / 2 + 22);
        if (failed) { ctx.font = font(8); ctx.fillStyle = C.muted; ctx.fillText(T ? 'This device can\'t show 3D games' : 'Check your connection and try again', W / 2, H / 2 + 24); }
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        return;
      }
      this.picture();
      ctx.drawImage(G.r.domElement, 0, 0, W, H);
      this.hud();
    },
    place3d() {
      const b = this.ball, bat = this.bat;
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
      const over = Math.abs(b.x) <= TW && Math.abs(b.z) <= TL && b.y >= TY;
      G.shadow.visible = !G.key.castShadow || !over; // With real shadows on, the ball makes its own on the table (not on the white floor).
      const floorY = over ? TY + 0.002 : 0.002, hgt = Math.max(0, b.y - floorY);
      G.shadow.position.set(b.x, floorY, b.z);
      G.shadow.material.opacity = clamp(0.5 - hgt * 0.35, 0.08, 0.5);
      G.shadow.scale.setScalar(1 + hgt * 0.8);
      // Your bat: a little see-through, so it never hides the ball, with its red side towards you. Moving sideways turns it a little.
      // The swing is done for you: as the ball comes the bat goes back, then forward through the ball and back again.
      const v = this.batVel(), P = G.p, k = 1 - Math.exp(-gdt * 16), r = this.rally;
      P.yaw = lerp(P.yaw, clamp(-v.x * 0.04, -0.45, 0.45), k);
      let back = 0;
      if (this.phase === 'play' && r && r.hitter === 'c' && b.vz > 0.5 && b.z < bat.z) back = smooth01((0.45 - (bat.z - b.z) / b.vz) / 0.3);
      P.back = lerp(P.back, back, 1 - Math.exp(-gdt * 22));
      const thru = Math.sin(clamp(1 - bat.swing / 0.16, 0, 1) * Math.PI) * (bat.swing > 0 ? 1 : 0); // 0, up to 1 halfway, back to 0.
      G.bat.position.set(bat.x, bat.y + P.back * 0.03, bat.z + P.back * 0.16 - thru * 0.16);
      G.bat.rotation.set(P.tilt + P.back * 0.45 - thru * 0.6, P.yaw, 0.45 - bat.x * 0.3);
      this.placeCPU(gdt);
    },
    // The computer's bat. It goes back before it hits, then follows through: loops end high, pushes stay short, smashes come down.
    placeCPU(gdt) {
      const b = this.ball, ai = this.ai, r = this.rally;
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
      G.arx = G.arx === undefined ? rx : lerp(G.arx, rx, 1 - Math.exp(-gdt * 25)); // Its tilt changes smoothly too.
      G.aibat.rotation.set(G.arx, 0, -0.4);
    },
    hud() {
      ctx.save();
      if (this.phase === 'pick') { this.drawPick(); ctx.restore(); return; }
      this.scoreboard();
      this.drawMsg();
      const label = (msg, y, col) => { // A small dark pill with the words in it.
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = font(8);
        const tw = ctx.measureText(msg).width + 22, x = WIDE ? W * 0.82 : W / 2; // Sideways: right of the table, where your bat isn't.
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - tw / 2, y - 11, tw, 22, 11) : ctx.rect(x - tw / 2, y - 11, tw, 22);
        ctx.fillStyle = 'rgba(23, 32, 27, 0.88)'; ctx.fill();
        ctx.fillStyle = col; ctx.fillText(msg, x, y + 1);
      };
      // Your serve: a note to tap. Once the ball is up, the bat hits it by itself.
      if (this.serving() && this.ball.held) label(touchy ? 'TAP TO SERVE' : 'CLICK OR SPACE TO SERVE', H - 26, '#ffd56b');
      if (this.flash) { ctx.globalAlpha = clamp(this.flash.t * 3, 0, 1); label(this.flash.text, H - 52, this.flash.color === '#c8452a' ? '#ff8a6b' : this.flash.color); ctx.globalAlpha = 1; }
      ctx.restore();
    },
    // A small scoreboard in the top left corner: who serves, games won, points, and the level under it.
    scoreboard() {
      const sc = this.score, srv = this.rally ? this.rally.server : null;
      const x0 = 10, y0 = 10, w = 132, rh = 20;
      const box = (x, y, bw, bh, r, fill) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, bw, bh, r) : ctx.rect(x, y, bw, bh); ctx.fillStyle = fill; ctx.fill(); };
      box(x0 - 1, y0 - 1, w + 2, rh * 2 + 2, 9, 'rgba(23, 32, 27, 0.14)'); // A thin edge.
      box(x0, y0, w, rh * 2, 8, 'rgba(255, 255, 255, 0.94)');
      ctx.textBaseline = 'middle';
      [['p', 'YOU', '#2d52c9'], ['c', 'CPU', '#17201b']].forEach(([who, name, col], i) => {
        const y = y0 + i * rh, cy = y + rh / 2 + 1;
        ctx.textAlign = 'left'; ctx.font = font(8); ctx.fillStyle = col; ctx.fillText(name, x0 + 10, cy);
        if (srv === who) { ctx.beginPath(); ctx.arc(x0 + 54, cy - 1, 3.5, 0, Math.PI * 2); ctx.fillStyle = '#e8641e'; ctx.fill(); } // Serving.
        ctx.textAlign = 'center';
        ctx.font = font(8); ctx.fillStyle = this.games[who] ? col : 'rgba(23,32,27,0.3)'; ctx.fillText(String(this.games[who]), x0 + w - 42, cy); // Games.
        box(x0 + w - 28, y + 2, 26, rh - 4, 4, '#f0eee7');
        ctx.font = font(9); ctx.fillStyle = '#17201b'; ctx.fillText(String(sc[who]), x0 + w - 15, cy); // Points.
      });
      ctx.fillStyle = 'rgba(23,32,27,0.1)'; ctx.fillRect(x0 + 6, y0 + rh, w - 12, 1);
      ctx.textAlign = 'left'; ctx.font = font(6); ctx.fillStyle = this.L.color; ctx.fillText(this.L.name, x0 + 2, y0 + rh * 2 + 11);
    },
    // The start screen: set the difficulty on the dial, then Play. Looks just like CometDial's demo on reactbits.dev.
    drawPick() {
      const D = this.dial, { x, y, r: R } = DIAL, rad = (d) => (d * Math.PI) / 180;
      const text = (str, px, tx, ty, alpha = 1, color = DIAL_INK) => {
        ctx.font = GEIST(px); ctx.globalAlpha = alpha; ctx.fillStyle = color;
        if ('letterSpacing' in ctx) ctx.letterSpacing = px >= 24 ? -px * 0.04 + 'px' : '0px';
        ctx.fillText(str, tx, ty); ctx.globalAlpha = 1;
      };
      ctx.fillStyle = DIAL_BG; ctx.globalAlpha = 0.96; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
      ctx.strokeStyle = DIAL_EDGE; ctx.lineWidth = 2; ctx.strokeRect(1, 1, W - 2, H - 2);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const mx = PLAY_BTN[0] + PLAY_BTN[2] / 2, my = PLAY_BTN[1]; // The words are above and under the dial. Sideways they are next to it, round Play.
      text('Difficulty', 26, mx, WIDE ? my - 114 : 112);
      text('First to 11, best of 3 games', 14, mx, WIDE ? my - 82 : 144, 0.5);
      const f = clamp((D.r - DMIN) / DRANGE, 0, 1), ang = DIAL.start + f * DIAL.sweep;
      ctx.lineCap = 'round'; ctx.lineWidth = DIAL.thick;
      // The track, then the lit part from 0 up to the bead.
      ctx.globalAlpha = 0.24; ctx.strokeStyle = DIAL_INK;
      ctx.beginPath(); ctx.arc(x, y, R, rad(DIAL.start), rad(DIAL.end)); ctx.stroke();
      ctx.strokeStyle = DIAL_ACCENT;
      if (f > 0.0005) { ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.arc(x, y, R, rad(DIAL.start), rad(ang)); ctx.stroke(); }
      // The comet: a fading, thickening trail behind the bead, only while it moves.
      const s = clamp(Math.abs(D.v) / V_FULL, 0, 1), dir = Math.sign(D.v) || 1, seg = (COMET_REACH * s) / DK;
      if (seg >= 0.01) for (let j = 0; j < DK; j++) {
        const a0 = clamp(dir > 0 ? ang - (j + 1) * seg : ang + j * seg, DIAL.start, DIAL.end);
        const a1 = clamp(dir > 0 ? ang - j * seg : ang + (j + 1) * seg, DIAL.start, DIAL.end);
        if (a1 - a0 < 0.01) continue;
        const w = 1 - j / DK;
        ctx.globalAlpha = w * s; ctx.lineWidth = DIAL.thick + COMET_W * w * s;
        ctx.beginPath(); ctx.arc(x, y, R, rad(a0), rad(a1)); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // The bead.
      ctx.beginPath(); ctx.arc(x + Math.cos(rad(ang)) * R, y + Math.sin(rad(ang)) * R, DIAL.thick * 1.8, 0, Math.PI * 2);
      ctx.fillStyle = DIAL_ACCENT; ctx.fill();
      // The reading in the middle, like the demo: the number, and a small %.
      const shown = String(Math.round(clamp(D.r, DMIN, DMAX)));
      ctx.font = GEIST(40); if ('letterSpacing' in ctx) ctx.letterSpacing = '-1.6px';
      const fw = ctx.measureText(shown).width, uw = (ctx.font = GEIST(20), ctx.measureText('%').width), gap = 2.4;
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; // Number and % on one baseline, the pair centred in the ring.
      text(shown, 40, x - (fw + gap + uw) / 2, y + 14);
      text('%', 20, x - (fw + gap + uw) / 2 + fw + gap, y + 14, 0.5);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const L = this.L, m = Math.round(L.mult * 10) / 10;
      text('Plays as ' + L.d + '%  \u00b7  Points x' + m, 14, mx, my - (WIDE ? 34 : 40), 0.5);
      // Play
      const [px, py, pw, ph] = PLAY_BTN, down = D.playDown;
      ctx.save(); ctx.translate(px + pw / 2, py + ph / 2); if (down) ctx.scale(0.96, 0.96);
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-pw / 2, -ph / 2, pw, ph, ph / 2) : ctx.rect(-pw / 2, -ph / 2, pw, ph);
      ctx.fillStyle = DIAL_ACCENT; ctx.globalAlpha = D.hover || down ? 0.86 : 1; ctx.fill(); ctx.globalAlpha = 1;
      text('Play', 18, 0, 1, 1, DIAL_BG);
      ctx.restore();
      text('0% is the easiest, 100% the hardest', 13, mx, my + 88, 0.4);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      ctx.lineCap = 'butt';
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
      ctx.save(); ctx.translate(W / 2, WIDE ? 34 : 90); ctx.scale(pop, pop);
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 8) : ctx.rect(-bw / 2, -bh / 2, bw, bh);
      ctx.fillStyle = 'rgba(23, 32, 27, 0.9)'; ctx.fill();
      ctx.fillStyle = m.color; ctx.fillRect(-bw / 2 + 12, -bh / 2, bw - 24, 2); // A thin coloured line on top.
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = font(ts); ctx.fillStyle = m.color; ctx.fillText(m.title, 0, m.sub ? -8 : 1);
      if (m.sub) { ctx.font = font(7); ctx.fillStyle = C.ink; ctx.fillText(m.sub, 0, ts - 1); }
      ctx.restore();
      ctx.globalAlpha = 1;
    },
  };

  /* ---------- 3D ---------- */
  let G = null, lastQ = null; // lastQ: the picture quality the game was opened with (Arcade.gfx knows what helped here before).
  function canvasTex(w, h, paint) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  // Picture quality. Phones start one step down, and it steps down by itself if the game runs slowly.
  // px: the most pixels across the 3D picture (held upright), shadow: shadow detail (0 = no shadows).
  // -1 is the extra-low step: a small picture with no smooth edges. The slowest computers start there (see Arcade.gfx).
  const QUAL = { '-1': { px: 300, shadow: 0 }, 0: { px: 440, shadow: 0 }, 1: { px: 560, shadow: 1024 }, 2: { px: 760, shadow: 2048 } };
  function setQuality(q) {
    G.q = q; game.lowest = q <= -1;
    const k = G.key, n = QUAL[q].shadow, was = k.castShadow;
    k.castShadow = n > 0; G.r.shadowMap.enabled = n > 0;
    if (n) k.shadow.mapSize.set(n, n);
    if (k.shadow.map) { k.shadow.map.dispose(); k.shadow.map = null; }
    // Turning shadows on or off means rebuilding every material, which makes the game stop for a moment. Only do it then.
    if (was !== n > 0) G.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
  }
  function setup() {
    if (lastQ === null) lastQ = Arcade.gfx ? Arcade.gfx.start('pingpong', 2, -1) : 2;
    try { G = { r: new T.WebGLRenderer({ antialias: lastQ >= 0, powerPreference: 'high-performance' }) }; } catch (e) { failed = true; G = null; return; }
    const r = G.r, phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    r.setPixelRatio(1); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
    r.shadowMap.enabled = true; r.shadowMap.type = phone ? T.PCFShadowMap : T.PCFSoftShadowMap;
    G.v1 = new T.Vector3(); G.v2 = new T.Vector3(); G.v3 = new T.Vector3(); G.up = new T.Vector3(0, 1, 0);
    G.ft = 16; G.watch = 0; G.lastT = 0;
    const S = G.scene = new T.Scene();
    S.background = new T.Color('#ffffff');
    G.cam = new T.PerspectiveCamera(CAM.fov, W / H, 0.05, 40);
    const add = (m, cast = true, recv = true) => { m.castShadow = cast; m.receiveShadow = recv; S.add(m); return m; };
    // A box from point a to point b (for the table's metal frame).
    const beam = (a, b, s, mat) => {
      const d = new T.Vector3().subVectors(b, a), m = new T.Mesh(new T.BoxGeometry(s, d.length(), s), mat);
      m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(G.up, d.normalize()); return add(m);
    };

    // Light: a bright, plain white room. One lamp over the table makes the shadows, the rest is soft light from all round.
    S.add(new T.HemisphereLight('#ffffff', '#cfd3dc', 1.0));
    const key = G.key = new T.SpotLight('#ffffff', 55, 0, 0.8, 0.6, 2);
    key.position.set(0.15, 4.6, 0.25); key.target.position.set(0, TY, 0);
    key.shadow.bias = -0.0003; key.shadow.normalBias = 0.008; key.shadow.camera.near = 2.5; key.shadow.camera.far = 7;
    S.add(key, key.target);
    const fill = new T.DirectionalLight('#ffffff', 0.5); fill.position.set(-3, 3, 5); S.add(fill);

    // The floor: plain white, with only a soft, faint shadow under the table so it stands on something.
    const under = new T.Mesh(new T.PlaneGeometry(TW * 2 + 1.4, TL * 2 + 1.4), new T.MeshBasicMaterial({ transparent: true, depthWrite: false,
      map: canvasTex(128, 256, (g, w, h) => {
        const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,0.1)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.05)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.setTransform(1, 0, 0, h / w, 0, 0); g.fillStyle = gr; g.fillRect(0, 0, w, w); }) }));
    under.rotation.x = -Math.PI / 2; under.position.y = 0.001; S.add(under);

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
    // A thin grey rim round the ball, so a white ball still stands out against the white room.
    G.ball.add(new T.Mesh(new T.SphereGeometry(R * 1.15 * 1.16, 20, 12), new T.MeshBasicMaterial({ color: '#59606e', side: T.BackSide })));
    G.spinAxis = new T.Vector3();
    G.streak = new T.Mesh(new T.ConeGeometry(R * 1.0, 1, 14, 1, true), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
    G.streak.geometry.translate(0, 0.5, 0); S.add(G.streak);
    // A soft round shadow under the ball, only used when the real shadows are off.
    G.shadow = new T.Mesh(new T.CircleGeometry(R * 1.2, 20), new T.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.45, depthWrite: false }));
    G.shadow.rotation.x = -Math.PI / 2; S.add(G.shadow);

    // Bats: a red face, black back, wooden edge and handle. The face points towards the net (-z) for you, +z for the computer.
    const makeBat = (see) => {
      const g = new T.Group();
      const mat = (c) => new T.MeshStandardMaterial({ color: c, roughness: 0.55, transparent: see, opacity: see ? 0.8 : 1, depthWrite: !see });
      const blade = new T.Mesh(new T.CylinderGeometry(BAT_R, BAT_R, 0.006, 28), mat('#c9a06a')); blade.rotation.x = Math.PI / 2; g.add(blade);
      const red = new T.Mesh(new T.CylinderGeometry(BAT_R - 0.002, BAT_R - 0.002, 0.003, 28), mat('#d3202e')); red.rotation.x = Math.PI / 2; red.position.z = -0.004; g.add(red);
      const blk = new T.Mesh(new T.CylinderGeometry(BAT_R - 0.002, BAT_R - 0.002, 0.003, 28), mat('#16161a')); blk.rotation.x = Math.PI / 2; blk.position.z = 0.004; g.add(blk);
      const handle = new T.Mesh(new T.BoxGeometry(0.026, 0.1, 0.022), mat('#b8895a')); handle.position.y = -BAT_R - 0.045; g.add(handle);
      return g;
    };
    G.bat = makeBat(true); G.bat.children.forEach((c) => { if (c.position.z) c.position.z *= -1; }); S.add(G.bat); // Your red side faces you.
    G.aibat = makeBat(false); S.add(G.aibat); // The computer shows you its black side: you play red, it plays black.
    G.p = { tilt: -0.55, yaw: 0, back: 0 }; // How your bat is turned (see place3d).
    for (const o of [G.bat, G.aibat]) o.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    setQuality(Math.min(lastQ, phone ? 1 : 2));
  }

  game._t = { stepBall, bounce, trial, aim, serveAim, serveSearch, screenToX, LEVELS, levelAt, TY, TL, TW, NET_H, R };
  Object.defineProperty(game, '_G', { get: () => G });
  if (typeof location !== 'undefined' && /[?&]pptest\b/.test(location.search)) window.PP = game;
  Arcade.register('pingpong', game);
})();
