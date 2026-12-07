/* Rooftop Hoops. Loaded on demand by js/arcade.js the first time the game is opened.
   1 on 1 streetball against the computer on a half court on a city rooftop, drawn in 3D with three.js (js/vendor, only
   downloaded for the 3D games). Three levels: Rookie, Starter and All-Star (see LEVELS). First to 11. Baskets inside the arc
   are worth 1, from outside the arc 2. The ball changes hands after every basket (check ball at the top).

   How to play
   - Move: drag anywhere on the left half of the screen (a stick shows up under your thumb), or arrows / WASD.
   - SHOOT (right button, or Space): hold to jump, let go at the top of the jump. The meter by your player shows the
     timing: let go in the green band for a perfect release. Close to the rim you go up for a layup, or a dunk if you are
     running.
   - MOVE (small button, or Shift / E): a crossover. Quick step to the side (the way you are pushing, or to your other hand).
     Done right in front of a defender it can break their ankles: they stumble and you are wide open.
   - On defence the same buttons are JUMP (block and contest shots) and STEAL (reach for the ball: miss and you are slow
     for a moment).
   - Streetball rules: after a steal or a defensive rebound the ball has to be taken back behind the arc before you can
     score. 12 second shot clock.

   The ball flies with real gravity and bounces off the rim, backboard and floor (worked out here, not by three.js).
   Whether a shot is going in is decided at the release from the distance, the timing and how close the defender is;
   then the release is nudged a tiny bit (tried out in advance with the same physics) so the ball really goes in or really
   rims out. So rattles in, in-and-outs and long rebounds all happen by themselves.

   Points for the leaderboard: 1 for every point you score and 20 for winning, all times 1 on Rookie, 2 on Starter
   and 3 on All-Star. */
(() => {
  const { ctx, C, clamp, font, setScore, over } = Arcade;

  let T = null, failed = false;
  const here = document.currentScript ? document.currentScript.src : location.href;
  if (!window.HOOPS_NO_3D) import(new URL('../vendor/three.module.min.js', here).href).then((m) => { T = m; }, () => { failed = true; });

  const W = 400, H = 640;
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth01 = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.73;
  const angLerp = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };

  /* ---------- The court ---------- */
  // Metres. The rim's centre is right above (0, 0) on the floor; the court runs towards +z, the baseline is behind the rim.
  // A 3x3 half court: 15 m wide, 11 m deep, the arc 6.75 m from the rim.
  const RIM_Y = 3.05, RIM_R = 0.235, RIM_T = 0.011; // Rim: 45 cm inside, the middle of the 2 cm thick ring.
  const BR = 0.12; // The ball's radius.
  const BOARD_Z = -0.385, BOARD_W = 1.8, BOARD_Y0 = 2.9, BOARD_Y1 = 3.95; // The front face of the backboard.
  const BASE_Z = -1.575, TOP_Z = 9.425, SIDE_X = 7.5;
  const ARC = 6.75, CORNER_X = 6.6, CORNER_Z = Math.sqrt(ARC * ARC - CORNER_X * CORNER_X);
  const KEY_W = 2.45, FT_Z = BASE_Z + 5.8;
  const GRAV = 9.81;
  const SUB = 1 / 240; // Physics step for the ball.
  const isTwo = (x, z) => (z < CORNER_Z ? Math.abs(x) > CORNER_X : Math.hypot(x, z) > ARC);
  const CHECK = { off: [0, 7.7], def: [0, 6.1] }; // Where the players stand for check ball.

  // The three levels. dspeed: how fast the computer moves on defence (m/s). react: how late it reads your moves (s).
  // gap: how close it guards you. steal: how often it reaches, and how often that works. ankle: how easily your crossover
  // drops it. cspeed: how fast it drives. green: how often its release is perfect. err: how far off its timing is otherwise.
  // open: how much room it needs to take a jump shot. contest: how often it jumps at your shots. mult: leaderboard points times this.
  const LEVELS = [
    { id: 'rookie', name: 'ROOKIE', foe: 'MILO', info: 'Slow feet, takes bad shots', color: '#1f9a6a', dspeed: 4.0, react: 0.32, gap: 1.4, stealTry: 0.22, stealP: 0.22, ankle: 0.45, cspeed: 3.9, green: 0.12, err: 0.17, open: 1.5, contest: 0.4, reach: 0.85, mult: 1 },
    { id: 'starter', name: 'STARTER', foe: 'DRE', info: 'Guards you, hits open shots', color: '#2d62d9', dspeed: 4.7, react: 0.22, gap: 1.15, stealTry: 0.4, stealP: 0.3, ankle: 0.3, cspeed: 4.5, green: 0.28, err: 0.12, open: 1.65, contest: 0.75, reach: 1.0, mult: 2 },
    { id: 'allstar', name: 'ALL-STAR', foe: 'KINGSTON', info: 'Quick hands, blocks, buckets', color: '#d8452b', dspeed: 5.3, react: 0.14, gap: 1.0, stealTry: 0.55, stealP: 0.36, ankle: 0.18, cspeed: 5.1, green: 0.42, err: 0.085, open: 1.8, contest: 0.95, reach: 1.12, mult: 3 },
  ];
  const store = { get() { try { return +localStorage.getItem('hoops-level'); } catch (e) { return NaN; } }, set(i) { try { localStorage.setItem('hoops-level', String(i)); } catch (e) { /* Private mode. */ } } };
  const PICK = LEVELS.map((l, i) => [60, 250 + i * 70, W - 120, 58]);
  const TO_WIN = 11;

  /* ---------- Ball physics ---------- */
  // One small step of a free ball. hit(kind) is told about every bounce: 'rim', 'board', 'floor', and 'net' when it drops
  // through the hoop from above.
  function stepBall(b, dt, hit) {
    const py = b.y, pz = b.z;
    b.vy -= GRAV * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    // The rim: a ring. Find the nearest point of the ring to the ball, and push the ball out of it.
    const hd = Math.hypot(b.x, b.z);
    if (Math.abs(b.y - RIM_Y) < BR + RIM_T + 0.02 && hd < RIM_R + BR + RIM_T + 0.02) {
      const ux = hd > 1e-6 ? b.x / hd : 1, uz = hd > 1e-6 ? b.z / hd : 0;
      const qx = ux * RIM_R, qz = uz * RIM_R;
      let nx = b.x - qx, ny = b.y - RIM_Y, nz = b.z - qz;
      const d = Math.hypot(nx, ny, nz), min = BR + RIM_T;
      if (d < min && d > 1e-6) {
        nx /= d; ny /= d; nz /= d;
        b.x += nx * (min - d); b.y += ny * (min - d); b.z += nz * (min - d);
        const vn = b.vx * nx + b.vy * ny + b.vz * nz;
        if (vn < 0) {
          const e = 0.55, f = 0.82;
          const tx = b.vx - vn * nx, ty = b.vy - vn * ny, tz = b.vz - vn * nz;
          b.vx = tx * f - e * vn * nx; b.vy = ty * f - e * vn * ny; b.vz = tz * f - e * vn * nz;
          if (hit) hit('rim', -vn);
        }
      }
    }
    // The backboard (only its front face).
    if (pz - BR >= BOARD_Z - 0.001 && b.z - BR < BOARD_Z && Math.abs(b.x) < BOARD_W / 2 + BR * 0.5 && b.y > BOARD_Y0 - BR * 0.5 && b.y < BOARD_Y1 + BR * 0.5) {
      b.z = BOARD_Z + BR;
      if (b.vz < 0) { const v = -b.vz; b.vz = v * 0.6; b.vx *= 0.85; b.vy *= 0.85; if (hit) hit('board', v); }
    }
    // Through the hoop: the middle of the ball drops through the ring from above.
    if (py >= RIM_Y && b.y < RIM_Y && Math.hypot(b.x, b.z) < RIM_R && hit) hit('net', 0);
    // The net slows a ball that drops through.
    if (b.y < RIM_Y && b.y > RIM_Y - 0.45 && Math.hypot(b.x, b.z) < RIM_R) { const k = Math.exp(-dt * 7); b.vx *= k; b.vz *= k; if (b.vy < -2.5) b.vy *= Math.exp(-dt * 4); }
    // The floor.
    if (b.y < BR) {
      b.y = BR;
      if (b.vy < 0) { const v = -b.vy; b.vy = v > 0.6 ? v * 0.74 : 0; b.vx *= 0.9; b.vz *= 0.9; if (hit) hit('floor', v); }
      const k = Math.exp(-dt * 0.8); b.vx *= k; b.vz *= k;
    }
  }

  // Where a shot goes, without changing anything: 'make', or 'miss' (it touched the rim or board and came off, or fell short).
  function trial(b0) {
    const b = { ...b0 };
    let res = null, touched = false;
    const hit = (k) => { if (k === 'net') res = 'make'; else if (k === 'rim' || k === 'board') touched = true; };
    for (let t = 0; t < 4 && !res; t += SUB) {
      stepBall(b, SUB, hit);
      if (b.vy < 0 && b.y < RIM_Y - 0.5) res = 'miss';
    }
    return { res: res || 'miss', touched };
  }

  // The throw from pos that drops into the middle of the rim, at a set launch angle (radians). es: a little too hard or soft
  // (0.02 = 2 % faster), ey: a little left or right (radians).
  function launch(pos, angle, es = 0, ey = 0, tx = 0, tz = 0) {
    const dx = tx - pos.x, dz = tz - pos.z, D = Math.hypot(dx, dz) || 0.01, h = RIM_Y + 0.02 - pos.y;
    const c = Math.cos(angle), s = Math.sin(angle);
    const den = 2 * c * c * (D * Math.tan(angle) - h);
    const v = Math.sqrt(GRAV * D * D / Math.max(den, 0.05)) * (1 + es);
    const yaw = Math.atan2(dx, dz) + ey;
    return { x: pos.x, y: pos.y, z: pos.z, vx: Math.sin(yaw) * c * v, vy: s * v, vz: Math.cos(yaw) * c * v };
  }
  // A shot that really goes in (make = true) or really misses, near the perfect throw.
  function planShot(pos, angle, make, wide) {
    const perfect = launch(pos, angle);
    if (make) {
      for (let i = 0; i < 14; i++) {
        const s = launch(pos, angle, gauss() * 0.008 * (i < 7 ? 1 : 0.4), gauss() * 0.008 * (i < 7 ? 1 : 0.4));
        if (trial(s).res === 'make') return s;
      }
      return perfect;
    }
    for (let i = 0; i < 16; i++) {
      const k = (wide || 1) * (1 + i * 0.08);
      const s = launch(pos, angle, (Math.random() < 0.5 ? -1 : 1) * (0.014 + Math.random() * 0.026) * k * (Math.random() < 0.7 ? 1 : 0.3),
        (Math.random() - 0.5) * 0.05 * k);
      const r = trial(s);
      if (r.res === 'miss') return s;
    }
    return launch(pos, angle, -0.12, 0.04);
  }

  // How likely a shot is to go in. d: metres from the rim. timing: 'green', or how far off the perfect release (0 = perfect).
  // contest: 0 (wide open) to 1 (a hand in the face).
  function makeChance(d, timing, contest, layup) {
    let p;
    if (layup) p = 0.9;
    else if (d < 3) p = 0.88;
    else if (d < 5) p = 0.82;
    else if (d < ARC) p = 0.76;
    else if (d < 8) p = 0.66;
    else if (d < 10) p = 0.36;
    else p = 0.1;
    if (!layup) {
      if (timing === 'green') p = d < 8 ? Math.min(0.98, p + 0.22) : p + 0.15;
      else p *= clamp(1 - (timing - 0.06) / 0.32, 0.06, 1) * 0.84;
    }
    return clamp(p * (1 - 0.62 * contest), 0.02, 0.99);
  }

  /* ---------- Players ---------- */
  const PSIZE = 0.36; // How close two players can get (centre to centre is twice this).
  function newPlayer(id) {
    return { id, x: 0, z: 0, vx: 0, vz: 0, y: 0, vy: 0, face: Math.PI, mode: 'run', mt: 0, cd: 0, stun: 0, lock: 0, hand: 1,
      drib: 0, cross: null, cleared: true, reach: 0, celebrate: 0, shot: null, anim: null };
  }
  const other = (id) => (id === 'p' ? 'c' : 'p');

  /* ---------- Input ---------- */
  // The stick and the two buttons, in game pixels.
  const BTN = { shoot: { x: 330, y: 560, r: 46 }, act: { x: 236, y: 598, r: 32 } };
  const pads = new Map(); // pointerId -> { kind: 'stick' | 'shoot' | 'act', ... }
  const stick = { on: false, ox: 0, oy: 0, x: 0, y: 0 }; // Where the stick was put down and where the thumb is now.
  let touchy = false;
  let active = null; // The game, while it is open.

  function toGame(e) {
    const r = ctx.canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  }
  function onDown(e) {
    if (!active || !Arcade.playing()) return;
    touchy = e.pointerType === 'touch';
    const p = toGame(e), g = active;
    if (g.phase === 'pick') { const i = g.pickAt(p); if (i >= 0) g.pick(i); return; }
    const near = (b, extra) => Math.hypot(p.x - b.x, p.y - b.y) < b.r + extra;
    if (near(BTN.shoot, 14)) { pads.set(e.pointerId, { kind: 'shoot' }); g.button('shoot', true); return; }
    if (near(BTN.act, 12)) { pads.set(e.pointerId, { kind: 'act' }); g.button('act', true); return; }
    if (p.x < W * 0.62 && p.y > 150) {
      pads.set(e.pointerId, { kind: 'stick' });
      stick.on = true; stick.ox = p.x; stick.oy = p.y; stick.x = p.x; stick.y = p.y;
    }
  }
  function onMove(e) {
    if (!active) return;
    const pad = pads.get(e.pointerId), p = toGame(e);
    if (active.phase === 'pick') { active.pickHover = active.pickAt(p); return; }
    if (!pad || pad.kind !== 'stick') return;
    stick.x = p.x; stick.y = p.y;
    // The base follows a thumb that goes too far, so you never run out of stick.
    const dx = stick.x - stick.ox, dy = stick.y - stick.oy, d = Math.hypot(dx, dy), R = 52;
    if (d > R) { stick.ox = stick.x - dx / d * R; stick.oy = stick.y - dy / d * R; }
  }
  function onUp(e) {
    const pad = pads.get(e.pointerId);
    if (!pad) return;
    pads.delete(e.pointerId);
    if (pad.kind === 'stick') stick.on = false;
    else if (active) active.button(pad.kind, false);
  }
  if (typeof window.addEventListener === 'function' && ctx && ctx.canvas) {
    const cv = ctx.canvas;
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', () => { pads.clear(); stick.on = false; if (active) { active.button('shoot', false); active.button('act', false); } });
  }

  /* ---------- The game ---------- */
  const game = {
    W, H, color: 'var(--amber)', title: 'Rooftop Hoops', label: 'Points', quietScore: true,
    hint: 'Pick Rookie, Starter or All-Star. First to 11: 1 point inside the arc, 2 from outside. Drag on the left to move. Hold <b>SHOOT</b> and let go at the top of your jump (green = perfect). <b>MOVE</b> is a crossover: do it in front of the defender to break their ankles. On defence the buttons are <b>JUMP</b> and <b>STEAL</b>. Keys: <kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> move, <kbd>Space</kbd> shoot / jump, <kbd>Shift</kbd> crossover / steal. <kbd>P</kbd> to pause',
    reset() {
      active = this;
      this.t = 0; this.keys = {}; pads.clear(); stick.on = false;
      this.score = { p: 0, c: 0 }; this.pts = 0; setScore(0);
      this.P = { p: newPlayer('p'), c: newPlayer('c') };
      this.ball = { x: 0, y: 1, z: 6, vx: 0, vy: 0, vz: 0, state: 'held', owner: 'p', last: 'p', shot: null, acc: 0, spin: 0 };
      this.cam = null; this.msg = null; this.flash = null; this.fx = [];
      this.hist = []; // Where you were, for the computer's reaction time.
      this.ai = { think: 0, plan: null, wait: 0, contest: null, stealT: 1 };
      this.shootDown = false; this.actDown = false;
      const saved = store.get();
      this.pickIx = saved >= 0 && saved < LEVELS.length ? saved : 0; this.pickHover = -1;
      this.L = LEVELS[this.pickIx];
      this.netKick = 0; this.wait = 0; this.ending = null; this.clock = 12;
      this.stats = { dunk: false };
      this.setupCheck(Math.random() < 0.5 ? 'p' : 'c', true);
      this.phase = 'pick';
    },
    stop() { active = null; pads.clear(); stick.on = false; },
    pick(i) {
      this.pickIx = i; this.L = LEVELS[i]; store.set(i);
      this.setupCheck(this.ball.owner, false);
      this.say(this.L.name, 'vs ' + this.L.foe + ' · first to 11', { rookie: '#7ee0a8', starter: '#9db8ff', allstar: '#ff9a7d' }[this.L.id], 2, true);
    },
    pickAt(p) { return PICK.findIndex(([x, y, w, h]) => p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h); },
    say(title, sub, color, dur = 1.4, big = false) { this.msg = { title, sub, color, t: dur, dur, big }; },
    pop(text, color, x, z) { this.fx.push({ text, color, t: 1.1, x, z }); },

    // Check ball at the top of the key: off has the ball, the other one guards.
    setupCheck(off, quiet) {
      const o = this.P[off], d = this.P[other(off)];
      for (const pl of [o, d]) Object.assign(pl, { vx: 0, vz: 0, y: 0, vy: 0, mode: 'run', mt: 0, cd: 0, stun: 0, lock: 0, cross: null, reach: 0, shot: null, cleared: true, celebrate: 0 });
      o.x = CHECK.off[0] + (Math.random() - 0.5) * 0.6; o.z = CHECK.off[1]; o.face = Math.PI;
      d.x = o.x * 0.6; d.z = CHECK.def[1]; d.face = 0;
      Object.assign(this.ball, { state: 'held', owner: off, last: off, shot: null, vx: 0, vy: 0, vz: 0 });
      this.clock = 12; this.lastOwner = off;
      this.hist = [];
      this.ai.plan = null; this.ai.wait = 0.4 + Math.random() * 0.8; this.ai.contest = null; this.ai.stealT = 1;
      this.phase = 'check'; this.wait = quiet ? 0 : 1.0;
      if (!quiet) this.flash = { text: off === 'p' ? 'YOUR BALL' : this.L.foe + "'S BALL", color: off === 'p' ? '#5ce1e6' : '#ff9a7d', t: 1.1 };
    },

    /* ---------- Input ---------- */
    key(e, down) {
      this.keys[e.code] = down;
      if (this.phase === 'pick') {
        if (!down || e.repeat) return;
        if (e.code === 'ArrowUp' || e.code === 'ArrowLeft') this.pickIx = (this.pickIx + LEVELS.length - 1) % LEVELS.length;
        if (e.code === 'ArrowDown' || e.code === 'ArrowRight') this.pickIx = (this.pickIx + 1) % LEVELS.length;
        if (/^Digit[123]$/.test(e.code)) this.pick(+e.code[5] - 1);
        else if (e.code === 'Space' || e.code === 'Enter') this.pick(this.pickIx);
        this.pickHover = -1;
        return;
      }
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'KeyJ') this.button('shoot', down);
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE' || e.code === 'KeyK') this.button('act', down);
    },
    button(which, down) {
      if (which === 'shoot') {
        if (down && !this.shootDown) this.shootPress();
        if (!down && this.shootDown) this.shootRelease();
        this.shootDown = down;
      } else {
        if (down && !this.actDown) this.actPress();
        this.actDown = down;
      }
    },
    // Which way the stick or the keys push, as a direction on the court (x across, z towards you), with strength 0..1.
    input() {
      const k = this.keys;
      let ix = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0);
      let iz = (k.ArrowDown || k.KeyS ? 1 : 0) - (k.ArrowUp || k.KeyW ? 1 : 0);
      let m = Math.hypot(ix, iz);
      if (m > 0) { ix /= m; iz /= m; m = 1; }
      if (stick.on) {
        const dx = stick.x - stick.ox, dy = stick.y - stick.oy, d = Math.hypot(dx, dy);
        if (d > 6) { ix = dx / d; iz = dy / d; m = clamp((d - 6) / 38, 0, 1); }
      }
      // Turn the screen direction by the camera's angle, so up on the screen is always away from you.
      const a = this.camYaw || 0, c = Math.cos(a), s = Math.sin(a);
      return { x: ix * c + iz * s, z: -ix * s + iz * c, m };
    },
    hasBall(id) { return this.ball.state === 'held' && this.ball.owner === id; },
    offense() { // Who has (or last had) the ball.
      const b = this.ball;
      if (b.state === 'held') return b.owner;
      if (b.state === 'shot') return b.shot.by;
      return null;
    },
    shootPress() {
      if (this.phase !== 'live') return;
      const p = this.P.p;
      if (this.hasBall('p')) {
        if (!p.cleared) { this.flash = { text: 'TAKE IT BEHIND THE ARC FIRST', color: '#ffd56b', t: 1.2 }; return; }
        this.startShot(p);
      } else if (p.y === 0 && p.mode === 'run' && p.stun <= 0 && p.lock <= 0) this.jump(p);
    },
    shootRelease() {
      const p = this.P.p;
      if (p.mode === 'shoot' && p.shot && !p.shot.released) this.release(p);
    },
    actPress() {
      if (this.phase !== 'live') return;
      const p = this.P.p;
      if (this.hasBall('p')) this.crossover(p, this.input());
      else this.steal(p);
    },

    /* ---------- Moves ---------- */
    jump(pl, power = 1) { pl.vy = 3.9 * power; pl.y = 0.001; pl.mode = 'jump'; pl.mt = 0; },
    startShot(pl) {
      if (pl.mode !== 'run' || pl.y > 0 || pl.stun > 0) return;
      const d = Math.hypot(pl.x, pl.z);
      if (d < 2.3 && pl.z > -0.7) { this.startLayup(pl); return; }
      pl.mode = 'shoot'; pl.mt = 0; pl.shot = { released: false, m: 0, d, two: isTwo(pl.x, pl.z) };
      pl.face = Math.atan2(-pl.x, -pl.z);
      if (pl.id === 'c') this.ai.release = clamp(Math.random() < this.L.green ? 0.81 + gauss() * 0.02 : 0.81 + gauss() * this.L.err, 0.35, 1);
      else this.aiContest(pl);
    },
    startLayup(pl) {
      const sp = Math.hypot(pl.vx, pl.vz), d = Math.hypot(pl.x, pl.z);
      const dunk = sp > 3.2 && d < 2.1 && (pl.id === 'p' || Math.random() < 0.45);
      pl.mode = 'layup'; pl.mt = 0;
      pl.shot = { released: false, layup: true, dunk, two: false, d, fx: pl.x, fz: pl.z };
      pl.face = Math.atan2(-pl.x, -pl.z);
      pl.vy = dunk ? 4.6 : 4.1; pl.y = 0.001;
      if (pl.id === 'p') this.aiContest(pl);
    },
    // The computer sees you shoot and, after its reaction time, runs at you and jumps.
    aiContest(shooter) {
      const c = this.P.c, d = Math.hypot(c.x - shooter.x, c.z - shooter.z);
      if (d > 3.2 || Math.random() > this.L.contest || c.stun > 0) return;
      this.ai.contest = { t: this.L.react * (0.7 + Math.random() * 0.6) + (shooter.mode === 'layup' ? 0.0 : 0.12) };
    },
    // Let go of the ball. Works out the chance, then throws a shot that really goes in or really misses.
    release(pl) {
      const s = pl.shot, b = this.ball, def = this.P[other(pl.id)];
      s.released = true;
      const fx = Math.sin(pl.face), fz = Math.cos(pl.face);
      const pos = s.layup
        ? { x: pl.x + fx * 0.35, y: pl.y + (s.dunk ? 2.75 : 2.45), z: pl.z + fz * 0.35 }
        : { x: pl.x + fx * 0.22, y: pl.y + 2.3, z: pl.z + fz * 0.22 };
      // How close the defender is: in front of you, and in the air, counts most.
      const dx = def.x - pl.x, dz = def.z - pl.z, dd = Math.hypot(dx, dz);
      const front = (dx * fx + dz * fz) / (dd || 1);
      let contest = clamp(1 - (dd - 0.7) / 1.7, 0, 1) * (front > 0.2 ? 1 : 0.35) * (def.y > 0.1 ? 1 : 0.6) * (def.stun > 0 ? 0 : 1);
      if (pl.id === 'c') contest *= 1; else contest *= 0.75 + this.L.reach * 0.25;
      let timing = 0;
      if (!s.layup) {
        s.m = clamp(pl.mt / 0.62, 0, 1);
        const off = Math.abs(s.m - 0.81);
        timing = off < 0.065 ? 'green' : off;
        s.green = timing === 'green';
      }
      const p = s.dunk ? 0.97 * (1 - 0.35 * contest) : makeChance(s.d, timing, contest, s.layup);
      const make = Math.random() < p;
      s.make = make; s.contest = contest;
      let shot;
      if (s.dunk && make) {
        shot = { x: pl.x * 0.25, y: RIM_Y + 0.32, z: pl.z * 0.25, vx: -pl.x * 0.3, vy: -2.5, vz: -pl.z * 0.3 };
        shot.x = clamp(shot.x, -0.08, 0.08); shot.z = clamp(shot.z, -0.08, 0.08);
      } else {
        const angle = s.layup ? 1.08 : clamp(0.95 - s.d * 0.015, 0.82, 0.95);
        shot = planShot(pos, angle, make, s.layup ? 0.7 : s.green ? 0.6 : 1 + contest * 0.5);
      }
      Object.assign(b, shot, { state: 'shot', owner: null, last: pl.id, acc: 0, shot: { by: pl.id, two: s.two, touched: false, t: 0, green: s.green, dunk: s.dunk && make, layup: s.layup, blockable: true } });
      if (s.green && pl.id === 'p') this.pop('GREEN!', '#7dffa0', pl.x, pl.z);
      if (pl.id === 'p') this.ai.contestT = 0;
      this.sound('shot');
    },
    crossover(pl, dir) {
      if (pl.cd > 0 || pl.mode !== 'run' || pl.y > 0 || pl.stun > 0) return;
      // Which way: the way you push, if it's mostly sideways; otherwise to your other hand.
      const fx = Math.sin(pl.face), fz = Math.cos(pl.face), rx = -fz, rz = fx; // The player's right.
      let side = -pl.hand;
      if (dir && dir.m > 0.3) { const sd = dir.x * rx + dir.z * rz; if (Math.abs(sd) > 0.25) side = Math.sign(sd); }
      pl.cross = { t: 0, side, from: pl.hand };
      pl.hand = side;
      pl.cd = 0.85;
      const boost = 7.2;
      pl.vx = rx * side * boost + fx * 1.5; pl.vz = rz * side * boost + fz * 1.5;
      this.sound('cross');
      // Ankles: the defender has to be close and in front.
      const d = this.P[other(pl.id)], dx = d.x - pl.x, dz = d.z - pl.z, dd = Math.hypot(dx, dz);
      const hx = -pl.x, hz = -pl.z, hl = Math.hypot(hx, hz) || 1;
      const ahead = (dx * hx + dz * hz) / hl;
      if (dd < 1.8 && ahead > 0.2 && d.stun <= 0 && d.y === 0) {
        const chance = pl.id === 'p' ? this.L.ankle * (d.lock > 0 ? 1.5 : 1) : 0.06 + this.L.mult * 0.04;
        if (Math.random() < chance) {
          d.stun = 1.05; d.mode = 'stun'; d.vx *= 0.2; d.vz *= 0.2; d.fall = -side;
          this.pop('ANKLES!', '#ffd56b', d.x, d.z);
          if (pl.id === 'p') Arcade.stat('hoopsankles');
          this.sound('ankles');
        } else if (pl.id === 'p') d.lag = 0.12; // Even when they stay up, they are a step late.
      }
    },
    steal(pl) {
      if (pl.mode !== 'run' || pl.y > 0 || pl.stun > 0 || pl.lock > 0) return;
      pl.reach = 0.35;
      const o = this.P[other(pl.id)], b = this.ball;
      const d = Math.hypot(o.x - pl.x, o.z - pl.z);
      const got = this.hasBall(o.id) && d < 1.3 && o.mode === 'run' &&
        Math.random() < (pl.id === 'p' ? 0.42 - this.L.mult * 0.06 : this.L.stealP) * (Math.hypot(o.vx, o.vz) < 1 ? 1.35 : 1) * (o.cross ? 1.4 : 1);
      if (got) {
        const dx = pl.x - o.x, dz = pl.z - o.z, l = Math.hypot(dx, dz) || 1;
        Object.assign(b, { state: 'loose', owner: null, last: pl.id, vx: dx / l * 2.5 + (Math.random() - 0.5), vy: 2.2, vz: dz / l * 2.5 + (Math.random() - 0.5), y: 0.9,
          x: o.x + dx / l * 0.4, z: o.z + dz / l * 0.4, acc: 0, shot: null, grabT: 0.15 });
        this.pop('STEAL!', pl.id === 'p' ? '#7dffa0' : '#ff9a7d', pl.x, pl.z);
        this.sound('steal');
      } else pl.lock = 0.5; // A miss leaves you off balance for a moment.
    },

    /* ---------- Playing ---------- */
    update(dt) {
      dt = Math.min(dt, 0.05);
      this.t += dt;
      if (this.phase === 'pick') return;
      if (this.msg) { this.msg.t -= dt; if (this.msg.t <= 0) this.msg = null; }
      if (this.flash) { this.flash.t -= dt; if (this.flash.t <= 0) this.flash = null; }
      this.fx = this.fx.filter((f) => (f.t -= dt) > 0);
      this.netKick = Math.max(0, this.netKick - dt);
      if (this.phase === 'check') {
        this.wait -= dt;
        if (this.wait <= 0) this.phase = 'live';
      } else if (this.phase === 'score' || this.phase === 'dead' || this.phase === 'end') {
        this.wait -= dt;
        if (this.wait <= 0) {
          if (this.phase === 'end') { const e = this.ending; this.ending = null; this.phase = 'over'; over(e.score, e.msg, e.title); return; }
          this.setupCheck(this.nextBall, false);
        }
      }
      const live = this.phase === 'live';
      if (live) {
        this.clock -= dt;
        if (this.clock <= 0 && this.ball.state === 'held') { this.turnover('SHOT CLOCK', this.ball.owner); }
      }
      // You
      const p = this.P.p, c = this.P.c, inp = this.input();
      this.hist.push({ t: this.t, x: p.x, z: p.z, vx: p.vx, vz: p.vz });
      while (this.hist.length > 2 && this.hist[0].t < this.t - 0.6) this.hist.shift();
      let want = { x: 0, z: 0 };
      if (live || this.phase === 'score' || this.phase === 'dead') {
        const sp = this.hasBall('p') ? 5.0 : 5.4;
        want = { x: inp.x * inp.m * sp, z: inp.z * inp.m * sp };
        // No stick on a loose ball: run to it by yourself.
        if (inp.m < 0.05 && this.ball.state === 'loose' && live) want = this.chase(p, 5.2);
      }
      if (live || this.phase === 'score' || this.phase === 'dead') this.think(dt);
      else this.aiWant = { x: 0, z: 0 };
      this.movePlayer(p, want, dt);
      this.movePlayer(c, this.aiWant, dt);
      this.collide(p, c);
      // The release comes by itself at the end of the meter.
      for (const pl of [p, c]) {
        if (pl.mode === 'shoot' && pl.shot && !pl.shot.released) {
          if (pl.id === 'c' && pl.mt / 0.62 >= this.ai.release) this.release(pl);
          else if (pl.mt >= 0.62 + 0.06) this.release(pl);
        }
        if (pl.mode === 'layup' && pl.shot && !pl.shot.released && pl.mt >= (pl.shot.dunk ? 0.4 : 0.34)) this.release(pl);
      }
      this.updateBall(dt);
      if (this.hasBall('p') && isTwo(p.x, p.z)) p.cleared = true;
      if (this.hasBall('c') && isTwo(c.x, c.z)) c.cleared = true;
    },
    // The point to run at for a loose ball: where it will be in a moment.
    chase(pl, sp) {
      const b = this.ball, la = 0.25;
      const tx = clamp(b.x + b.vx * la, -SIDE_X + 0.3, SIDE_X - 0.3), tz = clamp(b.z + b.vz * la, BASE_Z + 0.3, TOP_Z - 0.3);
      const dx = tx - pl.x, dz = tz - pl.z, d = Math.hypot(dx, dz);
      if (d < 0.05) return { x: 0, z: 0 };
      const s = Math.min(sp, d * 6);
      return { x: dx / d * s, z: dz / d * s };
    },
    movePlayer(pl, want, dt) {
      pl.mt += dt; pl.cd = Math.max(0, pl.cd - dt); pl.lock = Math.max(0, pl.lock - dt); pl.reach = Math.max(0, pl.reach - dt);
      pl.celebrate = Math.max(0, pl.celebrate - dt); pl.lag = Math.max(0, (pl.lag || 0) - dt);
      if (pl.stun > 0) { pl.stun -= dt; want = { x: 0, z: 0 }; if (pl.stun <= 0) { pl.stun = 0; pl.mode = 'run'; } }
      // In the air you go where you jumped. A jump shot stops you first, a layup carries you to the rim.
      const air = pl.y > 0;
      if (pl.mode === 'shoot') want = { x: 0, z: 0 };
      if (pl.mode === 'layup') {
        const s = pl.shot, d = Math.hypot(pl.x, pl.z), tx = s.fx / (Math.hypot(s.fx, s.fz) || 1) * 0.55, tz = s.fz / (Math.hypot(s.fx, s.fz) || 1) * 0.55;
        const dx = tx - pl.x, dz = tz - pl.z, l = Math.hypot(dx, dz);
        want = l > 0.05 && d > 0.5 ? { x: dx / l * Math.min(4.5, l * 4), z: dz / l * Math.min(4.5, l * 4) } : { x: 0, z: 0 };
      }
      if (pl.cross) { pl.cross.t += dt; if (pl.cross.t > 0.26) pl.cross = null; }
      if (pl.lock > 0) { want.x *= 0.25; want.z *= 0.25; }
      const acc = pl.cross ? 4 : air && pl.mode !== 'layup' ? 2 : pl.mode === 'shoot' ? 40 : 28;
      const dvx = want.x - pl.vx, dvz = want.z - pl.vz, dl = Math.hypot(dvx, dvz), mx = acc * dt;
      if (dl > mx) { pl.vx += dvx / dl * mx; pl.vz += dvz / dl * mx; } else { pl.vx = want.x; pl.vz = want.z; }
      pl.x += pl.vx * dt; pl.z += pl.vz * dt;
      pl.x = clamp(pl.x, -SIDE_X + 0.25, SIDE_X - 0.25); pl.z = clamp(pl.z, BASE_Z + 0.25, TOP_Z - 0.2);
      // Stay off the hoop's pole and out from under the backboard.
      if (pl.z < BASE_Z + 0.9 && Math.abs(pl.x) < 0.5) pl.z = BASE_Z + 0.9;
      // Jumping
      if (pl.y > 0) {
        pl.vy -= GRAV * dt; pl.y += pl.vy * dt;
        if (pl.y <= 0) {
          pl.y = 0; pl.vy = 0;
          if (pl.mode === 'jump' || pl.mode === 'shoot' || pl.mode === 'layup') { pl.mode = 'run'; pl.shot = null; }
        }
      } else if (pl.mode === 'shoot' && pl.mt > 0.09 && pl.vy === 0 && !pl.shot.released) { pl.vy = 3.6; pl.y = 0.001; }
      else if (pl.mode === 'shoot' && pl.shot && pl.shot.released && pl.y === 0) { pl.mode = 'run'; pl.shot = null; } // Let go before the jump.
      // Which way you face: the defender faces the ball, the ball handler faces where they go, or the rim.
      const sp = Math.hypot(pl.vx, pl.vz), o = this.P[other(pl.id)];
      let face = pl.face;
      if (pl.mode === 'shoot' || pl.mode === 'layup') face = Math.atan2(-pl.x, -pl.z);
      else if (pl.stun > 0) face = pl.face;
      else if (this.hasBall(pl.id)) face = sp > 1.5 && !pl.cross ? Math.atan2(pl.vx, pl.vz) : Math.atan2(-pl.x, -pl.z);
      else if (this.hasBall(o.id) || (this.ball.state === 'shot' && this.ball.shot.by === o.id)) face = Math.atan2(o.x - pl.x, o.z - pl.z);
      else if (sp > 1) face = Math.atan2(pl.vx, pl.vz);
      pl.face = angLerp(pl.face, face, 1 - Math.exp(-dt * 12));
      // Dribble rhythm and running steps.
      pl.drib += dt * (1.5 + sp * 0.2);
      if (this.hasBall(pl.id) && Math.floor(pl.drib * 2 - 0.5) !== Math.floor((pl.drib - dt * (1.5 + sp * 0.2)) * 2 - 0.5) && pl.drib % 1 > 0.25 && pl.drib % 1 < 0.75) this.sound('bounce');
    },
    collide(a, b) {
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = PSIZE * 2;
      if (d < min && d > 1e-4) {
        const push = (min - d) / 2, nx = dx / d, nz = dz / d;
        // In the air you get pushed less.
        const ka = a.y > 0 ? 0.3 : 1, kb = b.y > 0 ? 0.3 : 1, s = ka + kb;
        a.x -= nx * push * 2 * ka / s; a.z -= nz * push * 2 * ka / s;
        b.x += nx * push * 2 * kb / s; b.z += nz * push * 2 * kb / s;
        const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (rv < 0) { a.vx += nx * rv * 0.5; a.vz += nz * rv * 0.5; b.vx -= nx * rv * 0.5; b.vz -= nz * rv * 0.5; }
      }
    },

    /* ---------- The computer ---------- */
    think(dt) {
      const c = this.P.c, p = this.P.p, b = this.ball, L = this.L, ai = this.ai;
      let want = { x: 0, z: 0 };
      const live = this.phase === 'live';
      const go = (tx, tz, sp) => {
        const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
        if (d < 0.04) return { x: 0, z: 0 };
        const s = Math.min(sp, d * 5);
        return { x: dx / d * s, z: dz / d * s };
      };
      if (!live) {
        // Between plays: walk back towards the top.
        want = go(c.x * 0.5, 6.5, 2.2);
      } else if (this.hasBall('c')) {
        want = this.aiOffense(dt, go);
      } else if (b.state === 'loose') {
        ai.reactLoose = (ai.reactLoose ?? L.react) - dt;
        if (ai.reactLoose <= 0) want = this.chase(c, L.dspeed + 0.3);
      } else {
        ai.reactLoose = L.react;
        want = this.aiDefense(dt, go);
      }
      // Contesting your shot: run at you, then jump.
      if (ai.contest) {
        ai.contest.t -= dt;
        const sh = p;
        if (ai.contest.t <= 0) {
          const d = Math.hypot(sh.x - c.x, sh.z - c.z);
          if (c.y === 0 && c.mode === 'run' && c.stun <= 0 && d < 1.9) this.jump(c, d < 1.2 ? 1.05 : 0.9);
          ai.contest = null;
        } else if (sh.mode === 'shoot' || sh.mode === 'layup') want = go(sh.x - sh.x / (Math.hypot(sh.x, sh.z) || 1) * 0.75, sh.z - sh.z / (Math.hypot(sh.x, sh.z) || 1) * 0.75, L.dspeed);
      }
      this.aiWant = want;
    },
    aiDefense(dt, go) {
      const c = this.P.c, p = this.P.p, L = this.L, ai = this.ai;
      // Where you were a moment ago: that is what the computer reacts to.
      const lag = L.react + (c.lag || 0);
      let h = this.hist[0];
      for (const s of this.hist) { if (s.t <= this.t - lag) h = s; else break; }
      const px = h.x + h.vx * L.react * 0.6, pz = h.z + h.vz * L.react * 0.6;
      const hd = Math.hypot(px, pz) || 1;
      let gap = L.gap;
      if (!p.cleared && this.hasBall('p')) gap = 2.2; // You have to take it back: it lets you.
      else if (hd > 8.5) gap += (hd - 8.5) * 0.8; // Far out: it doesn't come all the way.
      if (!this.hasBall('p') && this.ball.state !== 'shot') gap = 1.2;
      const tx = px - px / hd * gap, tz = pz - pz / hd * gap;
      // Reach in for the ball now and then.
      ai.stealT -= dt;
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      if (this.hasBall('p') && ai.stealT <= 0 && d < 1.2 && c.mode === 'run' && c.lock <= 0) {
        ai.stealT = 0.45;
        if (Math.random() < L.stealTry * 0.45) this.steal(c);
      }
      return go(tx, tz, L.dspeed);
    },
    aiOffense(dt, go) {
      const c = this.P.c, p = this.P.p, L = this.L, ai = this.ai;
      const hd = Math.hypot(c.x, c.z) || 1, hx = -c.x / hd, hz = -c.z / hd;
      if (c.mode !== 'run' || c.stun > 0) return { x: 0, z: 0 };
      // Take it back behind the arc first.
      if (!c.cleared) {
        const a = Math.atan2(c.x, Math.max(c.z, 0.5));
        return go(Math.sin(a) * 7.5, Math.max(Math.cos(a) * 7.5, 2), L.cspeed * 0.85);
      }
      const dx = p.x - c.x, dz = p.z - c.z, dd = Math.hypot(dx, dz);
      const ahead = dx * hx + dz * hz; // How far the defender is between it and the rim.
      const side = dx * -hz + dz * hx; // Which side the defender leans to.
      const open = p.stun > 0 || ahead < 0.15 ? 9 : dd;
      ai.think -= dt;
      if (ai.wait > 0) { ai.wait -= dt; if (dd > 1.0) return { x: 0, z: 0 }; }
      if (hd < 2.1) { this.startShot(c); return { x: 0, z: 0 }; }
      if (ai.think <= 0) {
        ai.think = 0.22;
        const range = hd < 8.2;
        const two = isTwo(c.x, c.z);
        // A shot: open enough and in range. More likely from mid-range and when the shot clock runs down.
        if (this.clock < 1.8 || (range && open > L.open && Math.random() < (two ? 0.28 + L.mult * 0.06 : 0.35)) || (range && open > 3 && Math.random() < 0.6)) {
          this.startShot(c); return { x: 0, z: 0 };
        }
        // A crossover when the defender is right in front.
        if (ahead > 0.3 && dd < 1.6 && c.cd <= 0 && Math.random() < 0.2 + L.mult * 0.08) {
          this.crossover(c, { x: -hz * -Math.sign(side || 1), z: hx * -Math.sign(side || 1), m: 1 });
          return { x: c.vx, z: c.vz };
        }
        // Where to drive: at the rim, round the side the defender isn't on.
        const s = Math.abs(side) < 0.3 ? (ai.lean || (ai.lean = Math.random() < 0.5 ? -1 : 1)) : -Math.sign(side);
        ai.plan = ahead > 0 && dd < 2.4 ? { x: c.x + hx * 2.2 + -hz * s * 1.6, z: c.z + hz * 2.2 + hx * s * 1.6 } : { x: hx * -0.4, z: 0.6 };
        if (Math.random() < 0.04) ai.wait = 0.4 + Math.random() * 0.5; // Size you up.
      }
      const t = ai.plan || { x: 0, z: 0.6 };
      return go(clamp(t.x, -SIDE_X + 0.5, SIDE_X - 0.5), clamp(t.z, 0.2, TOP_Z - 0.5), L.cspeed);
    },

    /* ---------- The ball ---------- */
    handPos(pl) {
      // Where the dribbling hand is, on the court.
      const fx = Math.sin(pl.face), fz = Math.cos(pl.face), rx = -fz, rz = fx; // The player's right.
      let side = pl.hand;
      if (pl.cross) { const k = smooth01(pl.cross.t / 0.24); side = lerp(pl.cross.from, pl.hand, k); }
      return { x: pl.x + rx * side * 0.34 + fx * 0.3, z: pl.z + rz * side * 0.34 + fz * 0.3 };
    },
    updateBall(dt) {
      const b = this.ball;
      if (b.state === 'held') {
        const pl = this.P[b.owner];
        if (pl.mode === 'shoot' || pl.mode === 'layup') {
          // Up in both hands over the head (shot), or carried in front (layup).
          const fx = Math.sin(pl.face), fz = Math.cos(pl.face);
          const k = pl.mode === 'shoot' ? smooth01(pl.mt / 0.25) : smooth01(pl.mt / 0.3);
          const hp = this.handPos(pl);
          b.x = lerp(hp.x, pl.x + fx * 0.22, k); b.z = lerp(hp.z, pl.z + fz * 0.22, k);
          b.y = lerp(b.y, pl.y + (pl.mode === 'shoot' ? 2.2 : 1.6 + k * 0.8), 1 - Math.exp(-dt * 25));
        } else {
          const hp = this.handPos(pl);
          b.x = hp.x; b.z = hp.z;
          let ph = pl.drib % 1;
          if (pl.cross) ph = 0.5 * clamp(pl.cross.t / 0.26, 0, 1) + 0.25; // A low, quick bounce across.
          b.y = BR + (0.9 - BR) * Math.abs(Math.cos(Math.PI * ph)) * (pl.cross ? 0.5 : 1) * (pl.stun > 0 ? 0.6 : 1);
        }
        b.vx = b.vz = b.vy = 0;
        b.spin += dt * 6;
        return;
      }
      // A free ball: fixed physics steps, the same as the shot was planned with.
      b.acc += dt;
      const sh = b.shot;
      while (b.acc >= SUB) {
        b.acc -= SUB;
        stepBall(b, SUB, (k, v) => this.ballHit(k, v));
        if (sh) sh.t += SUB;
        if (b.state === 'shot') this.blockCheck();
        if (b.state === 'shot' && b.vy < 0 && b.y < RIM_Y - 0.45 && !this.scoredNow) { b.state = 'loose'; } // Short, or off the rim.
      }
      this.scoredNow = false;
      b.spin += dt * 10;
      if (b.grabT) b.grabT = Math.max(0, b.grabT - dt);
      // Out of bounds.
      if (b.state === 'loose' && this.phase === 'live' && b.y < 1.2 && (Math.abs(b.x) > SIDE_X || b.z > TOP_Z || b.z < BASE_Z)) {
        this.turnover('OUT OF BOUNDS', b.last);
        return;
      }
      // Picking up a loose ball.
      if (b.state === 'loose' && (this.phase === 'live') && !b.grabT) {
        let best = null, bd = 9;
        for (const pl of [this.P.p, this.P.c]) {
          if (pl.stun > 0 || pl.mode === 'shoot' || pl.mode === 'layup') continue;
          const d = Math.hypot(b.x - pl.x, b.z - pl.z), reach = 2.55 + pl.y;
          if (d < 0.62 && b.y < reach && d < bd) { best = pl; bd = d; }
        }
        if (best) this.grab(best);
      }
    },
    ballHit(kind, v) {
      const b = this.ball;
      if (kind === 'rim' || kind === 'board') {
        if (b.shot && !b.shot.touched) { b.shot.touched = true; if (this.phase === 'live') this.clock = 12; }
        if (b.state === 'shot') b.shot.blockable = false;
        this.sound(kind, v);
        if (kind === 'rim') this.netKick = 0.25;
      } else if (kind === 'floor') {
        if (v > 0.8) this.sound('bounce', v);
        if (b.state === 'shot') b.state = 'loose';
      } else if (kind === 'net' && b.state === 'shot' && this.phase === 'live') {
        this.scored();
      }
    },
    // A defender's hand gets to the ball early in its flight: blocked.
    blockCheck() {
      const b = this.ball, sh = b.shot;
      if (!sh.blockable || sh.t > 0.45 || sh.dunk) return;
      const d = this.P[other(sh.by)];
      if (d.y < 0.08 || d.stun > 0) return;
      const hand = { x: d.x + Math.sin(d.face) * 0.25, y: d.y + 2.55, z: d.z + Math.cos(d.face) * 0.25 };
      const reach = d.id === 'c' ? 0.2 * this.L.reach : 0.3;
      if (Math.hypot(b.x - hand.x, b.y - hand.y, b.z - hand.z) < reach + BR) {
        sh.blockable = false;
        // The computer gets a hand to it, but only sometimes cleanly: otherwise it's only a contest.
        if (d.id === 'c' && Math.random() > 0.25 + this.L.mult * 0.12) return;
        const s = this.P[sh.by], dx = b.x - s.x, dz = b.z - s.z, l = Math.hypot(dx, dz) || 1;
        // Swatted back the way it came, and down.
        b.vx = -dx / l * 3 + (Math.random() - 0.5) * 2; b.vz = -dz / l * 3 + (Math.random() - 0.5) * 2; b.vy = -1.5;
        b.state = 'loose'; b.last = d.id; sh.blockable = false;
        this.pop('BLOCKED!', d.id === 'p' ? '#7dffa0' : '#ff9a7d', d.x, d.z);
        this.sound('block');
      }
    },
    grab(pl) {
      const b = this.ball, sh = b.shot;
      const offReb = sh && sh.by === pl.id && sh.touched; // Your own miss, off the rim: no need to take it back.
      const keep = (sh && sh.by === pl.id) || (!sh && b.last === pl.id && this.lastOwner === pl.id);
      const change = this.lastOwner !== pl.id;
      Object.assign(b, { state: 'held', owner: pl.id, last: pl.id, shot: null });
      if (change || (sh && !offReb && !keep)) { pl.cleared = isTwo(pl.x, pl.z); this.clock = 12; }
      else if (offReb) pl.cleared = true;
      if (change && !pl.cleared) this.flash = { text: pl.id === 'p' ? 'TAKE IT BACK' : this.L.foe + ' TAKES IT BACK', color: '#ffd56b', t: 1.2 };
      this.lastOwner = pl.id;
      pl.hand = 1; pl.drib = 0.5;
      this.sound('grab');
    },
    scored() {
      const b = this.ball, sh = b.shot, who = sh.by, pts = sh.two ? 2 : 1;
      this.scoredNow = true;
      this.score[who] += pts;
      b.state = 'loose'; b.shot = null; b.last = who;
      this.netKick = 0.6;
      const shooter = this.P[who];
      shooter.celebrate = 1.2;
      const word = sh.dunk ? 'SLAM DUNK!' : sh.green && !sh.touched ? 'SPLASH!' : !sh.touched ? 'SWISH!' : sh.layup ? 'LAYUP' : 'BUCKET';
      if (who === 'p') {
        this.pts += pts * this.L.mult; setScore(this.pts);
        if (sh.dunk) Arcade.stat('hoopsdunk');
        this.pop('+' + pts, '#7dffa0', shooter.x, shooter.z);
      }
      this.say(word, (who === 'p' ? 'YOU ' : this.L.foe + ' ') + this.score.p + ' - ' + this.score.c, who === 'p' ? '#7dffa0' : '#ff9a7d', 1.4, sh.dunk || pts === 2);
      this.sound(who === 'p' ? 'swish' : 'swishC');
      if (this.score[who] >= TO_WIN) { this.finish(who); return; }
      this.phase = 'score'; this.wait = 1.6; this.nextBall = other(who);
      this.lastOwner = null;
    },
    turnover(why, by) {
      this.flash = { text: why, color: '#ffd56b', t: 1.4 };
      this.phase = 'dead'; this.wait = 1.3; this.nextBall = other(by);
      const b = this.ball;
      if (b.state === 'held') { b.state = 'loose'; b.vx = 0; b.vy = 1.5; b.vz = 0; b.shot = null; }
      this.lastOwner = null;
      this.sound('whistle');
    },
    finish(who) {
      const youWon = who === 'p';
      if (youWon) { this.pts += 20 * this.L.mult; setScore(this.pts); if (this.L.id !== 'rookie') Arcade.stat('hoopswin'); }
      const s = this.score.p + '-' + this.score.c, nice = (w) => w.charAt(0) + w.slice(1).toLowerCase();
      this.ending = {
        score: this.pts,
        msg: (youWon ? 'You beat ' + nice(this.L.foe) + ' ' + s + ' on ' : nice(this.L.foe) + ' won ' + this.score.c + '-' + this.score.p + ' on ') + nice(this.L.name) + '. Points: ' + this.pts + '.',
        title: youWon ? 'You win!' : null,
      };
      this.phase = 'end'; this.wait = 2.4;
      this.say(youWon ? 'GAME!' : this.L.foe + ' WINS', 'Final ' + this.score.p + ' - ' + this.score.c, youWon ? '#7dffa0' : '#ff9a7d', 2.4, true);
    },
    sound(kind, v = 1) {
      const s = Arcade.sfx;
      if (!s || !s.on) return;
      if (kind === 'bounce') s.tone(95, 0.07, 'triangle', clamp(0.05 * v, 0.02, 0.09), 60);
      else if (kind === 'rim') s.tone(520 + Math.random() * 80, 0.18, 'square', clamp(0.012 * v, 0.008, 0.035), 380);
      else if (kind === 'board') s.tone(150, 0.1, 'square', 0.03, 90);
      else if (kind === 'shot') s.tone(300, 0.08, 'sine', 0.03, 420);
      else if (kind === 'swish') { s.tone(1800, 0.18, 'sawtooth', 0.012, 700); setTimeout(() => s.win(), 120); }
      else if (kind === 'swishC') s.tone(1600, 0.18, 'sawtooth', 0.01, 600);
      else if (kind === 'cross') s.tone(140, 0.05, 'triangle', 0.06, 90);
      else if (kind === 'ankles') { s.tone(700, 0.1, 'square', 0.04, 1200); setTimeout(() => s.tone(300, 0.25, 'sawtooth', 0.03, 80), 90); }
      else if (kind === 'steal') s.tone(900, 0.08, 'square', 0.04, 1400);
      else if (kind === 'block') s.tone(120, 0.18, 'sawtooth', 0.06, 50);
      else if (kind === 'grab') s.tone(200, 0.04, 'triangle', 0.05);
      else if (kind === 'whistle') s.tone(2200, 0.3, 'sine', 0.04, 2100);
    },

    /* ---------- Drawing ---------- */
    draw() {
      if (!G && T && !failed) setup();
      if (!G) {
        ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = C.ink; ctx.font = font(12); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(failed ? "3D DIDN'T LOAD" : 'HEADING UP TO THE ROOF...', W / 2, H / 2);
        if (failed) { ctx.font = font(8); ctx.fillStyle = C.muted; ctx.fillText('Check your connection and try again', W / 2, H / 2 + 24); }
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        return;
      }
      const cw = Math.min(ctx.canvas.width, QUAL[G.q].px), ch = Math.round(cw * H / W);
      if (G.cw !== cw) { G.cw = cw; G.r.setSize(cw, ch, false); }
      const now = performance.now(), fdt = G.lastT ? now - G.lastT : 16; G.lastT = now;
      if (fdt < 150 && this.phase === 'live') {
        G.ft += (fdt - G.ft) * 0.05;
        G.slow = G.ft > 25 ? G.slow + fdt / 1000 : Math.max(0, G.slow - fdt / 1000);
        if (G.slow > 3 && G.q > 0) { setQuality(G.q - 1); G.slow = 0; G.ft = 16; }
      }
      const gdt = clamp(this.t - (G.lt ?? this.t), 0, 0.05); G.lt = this.t;
      this.place3d(gdt);
      this.placeCamera(gdt);
      G.r.render(G.scene, G.cam);
      ctx.drawImage(G.r.domElement, 0, 0, W, H);
      this.hud();
    },
    placeCamera(dt) {
      // Behind the play, looking at the rim: the camera swings round the rim to stay behind the ball (or your player
      // when the ball is in the air), so the ball and the rim are always in view.
      const b = this.ball, p = this.P.p;
      const free = b.state !== 'held';
      const fx = clamp(free ? lerp(b.x, p.x, 0.5) : b.x, -7, 7), fz = clamp(free ? lerp(b.z, p.z, 0.5) : b.z, -0.5, 9.3);
      if (!this.cam) this.cam = { x: fx, z: fz };
      const k = 1 - Math.exp(-dt * 3);
      this.cam.x = lerp(this.cam.x, fx, k); this.cam.z = lerp(this.cam.z, fz, k);
      const cx = this.cam.x, cz = this.cam.z;
      const a = clamp(Math.atan2(cx, cz + 1.2), -1.0, 1.0), sa = Math.sin(a), ca = Math.cos(a);
      const dist = Math.hypot(cx, cz);
      const lx = cx * 0.45, lz = cz * 0.45, ly = 2.3;
      const back = 9.6 + Math.max(0, 6 - dist) * 0.3;
      const px = lx + sa * back, pz = lz + ca * back, py = 5.0 + Math.max(0, dist - 5) * 0.1;
      G.cam.position.set(px, py, pz); G.cam.lookAt(lx, ly, lz);
      this.camYaw = Math.atan2(px - lx, pz - lz);
    },
    place3d(dt) {
      const b = this.ball;
      G.ball.position.set(b.x, b.y, b.z);
      G.ball.rotation.x = -b.spin * 1.7; G.ball.rotation.z = b.spin * 0.4;
      G.bshadow.position.set(b.x, 0.004, b.z);
      G.bshadow.material.opacity = clamp(0.42 - b.y * 0.08, 0.08, 0.42);
      G.bshadow.scale.setScalar(1 + b.y * 0.25);
      for (const id of ['p', 'c']) posePlayer(this, this.P[id], G.models[id], dt);
      // The net jumps when the ball goes through it, and shivers when the rim is hit.
      const nk = this.netKick, s = nk > 0.25 ? Math.sin((0.6 - nk) * 20) * (nk - 0.25) * 0.7 : Math.sin(nk * 60) * nk * 0.25;
      G.net.scale.set(1 - s * 0.25, 1 + s, 1 - s * 0.25);
      G.rimGroup.rotation.x = nk > 0 && nk <= 0.25 ? Math.sin(nk * 80) * nk * 0.04 : 0;
      // The player you control has a ring at their feet; the ring shows who has the ball.
      const p = this.P.p, c = this.P.c;
      G.ringP.position.set(p.x, 0.01, p.z); G.ringC.position.set(c.x, 0.01, c.z);
      G.ringP.material.opacity = this.hasBall('p') ? 0.95 : 0.55;
      G.ringC.material.opacity = this.hasBall('c') ? 0.85 : 0.35;
      G.ringP.rotation.z += dt * 1.5;
    },
    // Where a spot on the court shows up on the screen.
    toScreen(x, y, z) {
      const v = G.v1.set(x, y, z).project(G.cam);
      return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H };
    },
    hud() {
      ctx.save();
      if (this.phase === 'pick') { this.drawPick(); ctx.restore(); return; }
      this.scoreboard();
      const p = this.P.p;
      // Shot meter by your player while you shoot.
      if (p.mode === 'shoot' && p.shot) {
        const s = this.toScreen(p.x, p.y + 1.2, p.z), x = clamp(s.x + 38, 20, W - 30), y = clamp(s.y - 40, 60, H - 140), h = 84, w = 12;
        const m = p.shot.released ? p.shot.m : clamp(p.mt / 0.62, 0, 1);
        const box = (bx, by, bw, bh, r, fill) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, by, bw, bh, r) : ctx.rect(bx, by, bw, bh); ctx.fillStyle = fill; ctx.fill(); };
        box(x - 3, y - 3, w + 6, h + 6, 6, 'rgba(15, 18, 30, 0.78)');
        box(x, y + h * (1 - 0.875), w, h * 0.13, 2, 'rgba(90, 230, 130, 0.55)'); // The green band.
        const col = p.shot.released ? (p.shot.green ? '#5ef08a' : Math.abs(m - 0.81) < 0.16 ? '#ffd56b' : '#ff6b5a') : '#ffffff';
        box(x + 2, y + h * (1 - m), w - 4, h * m, 2, col);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 5, y + h * (1 - 0.81) - 1, w + 10, 2);
      }
      // Take it back: an arrow pointing out past the arc.
      if (this.phase === 'live' && this.hasBall('p') && !p.cleared) {
        this.pill('TAKE IT BACK PAST THE ARC', H - 150, '#ffd56b');
        const s = this.toScreen(p.x, 0, p.z), a = Math.atan2(p.x, Math.max(p.z, 0.4));
        const e = this.toScreen(p.x + Math.sin(a) * 1.2, 0, p.z + Math.cos(a) * 1.2), d = Math.hypot(e.x - s.x, e.y - s.y) || 1;
        const ux = (e.x - s.x) / d, uy = (e.y - s.y) / d, bob = Math.sin(this.t * 8) * 4;
        const tx = s.x + ux * (40 + bob), ty = s.y + uy * (40 + bob);
        ctx.beginPath(); ctx.moveTo(tx + ux * 12, ty + uy * 12); ctx.lineTo(tx - uy * 9, ty + ux * 9); ctx.lineTo(tx + uy * 9, ty - ux * 9); ctx.closePath();
        ctx.fillStyle = '#ffd56b'; ctx.fill();
      }
      // Words that float up from the court (GREEN!, ANKLES!, +2).
      for (const f of this.fx) {
        const s = this.toScreen(f.x, 2.6 + (1.1 - f.t) * 0.8, f.z);
        ctx.globalAlpha = clamp(f.t * 2.5, 0, 1);
        ctx.font = font(11); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10, 12, 24, 0.85)'; ctx.strokeText(f.text, s.x, s.y);
        ctx.fillStyle = f.color; ctx.fillText(f.text, s.x, s.y);
        ctx.globalAlpha = 1;
      }
      if (this.flash) { ctx.globalAlpha = clamp(this.flash.t * 3, 0, 1); this.pill(this.flash.text, 140, this.flash.color); ctx.globalAlpha = 1; }
      this.drawMsg();
      this.controls();
      ctx.restore();
    },
    pill(msg, y, col) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = font(8);
      const tw = ctx.measureText(msg).width + 24;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(W / 2 - tw / 2, y - 12, tw, 24, 12) : ctx.rect(W / 2 - tw / 2, y - 12, tw, 24);
      ctx.fillStyle = 'rgba(15, 18, 30, 0.86)'; ctx.fill();
      ctx.fillStyle = col; ctx.fillText(msg, W / 2, y + 1);
    },
    // The stick and the two buttons. Their words change with the play: SHOOT / MOVE with the ball, JUMP / STEAL without.
    controls() {
      const p = this.P.p, mine = this.hasBall('p'), live = this.phase === 'live' || this.phase === 'check';
      if (!live) return;
      if (stick.on) {
        ctx.beginPath(); ctx.arc(stick.ox, stick.oy, 50, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.stroke();
        ctx.beginPath(); ctx.arc(stick.x, stick.y, 24, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
      } else if (touchy) {
        ctx.font = font(6); ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillText('DRAG HERE TO MOVE', 100, H - 40);
      }
      const near = Math.hypot(p.x, p.z) < 2.3 && p.z > -0.7;
      const shootWord = mine ? (!p.cleared ? 'CLEAR' : near ? (Math.hypot(p.vx, p.vz) > 3.2 && Math.hypot(p.x, p.z) < 2.1 ? 'DUNK' : 'LAYUP') : 'SHOOT') : 'JUMP';
      const actWord = mine ? 'MOVE' : 'STEAL';
      const btn = (b, word, on, col, dim) => {
        ctx.globalAlpha = dim ? 0.45 : 1;
        ctx.beginPath(); ctx.arc(b.x, b.y + 3, b.r, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
        ctx.beginPath(); ctx.arc(b.x, b.y + (on ? 3 : 0), b.r, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.stroke();
        ctx.font = font(b.r > 40 ? 9 : 7); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff';
        ctx.fillText(word, b.x, b.y + (on ? 4 : 1));
        ctx.globalAlpha = 1;
      };
      btn(BTN.shoot, shootWord, this.shootDown, mine ? 'rgba(240, 120, 40, 0.88)' : 'rgba(45, 98, 217, 0.85)', mine && !p.cleared);
      btn(BTN.act, actWord, this.actDown, mine ? 'rgba(30, 150, 140, 0.85)' : 'rgba(200, 60, 60, 0.85)', (mine ? p.cd : p.lock) > 0);
    },
    // The scoreboard: you, the computer, and the shot clock.
    scoreboard() {
      const x0 = 10, y0 = 10, w = 150, rh = 20;
      const box = (x, y, bw, bh, r, fill) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, bw, bh, r) : ctx.rect(x, y, bw, bh); ctx.fillStyle = fill; ctx.fill(); };
      box(x0, y0, w, rh * 2, 8, 'rgba(15, 18, 30, 0.86)');
      const off = this.offense();
      ctx.textBaseline = 'middle';
      [['p', 'YOU', '#5ce1e6'], ['c', this.L.foe, '#ff9a7d']].forEach(([who, name, col], i) => {
        const y = y0 + i * rh, cy = y + rh / 2 + 1;
        ctx.textAlign = 'left'; ctx.font = font(8); ctx.fillStyle = col; ctx.fillText(name, x0 + 10, cy);
        if (off === who) { ctx.beginPath(); ctx.arc(x0 + w - 44, cy - 1, 4, 0, Math.PI * 2); ctx.fillStyle = '#f08a28'; ctx.fill(); } // Has the ball.
        box(x0 + w - 32, y + 2, 28, rh - 4, 4, 'rgba(255,255,255,0.1)');
        ctx.textAlign = 'center'; ctx.font = font(9); ctx.fillStyle = '#ffffff'; ctx.fillText(String(this.score[who]), x0 + w - 18, cy);
      });
      ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(x0 + 6, y0 + rh, w - 12, 1);
      ctx.textAlign = 'left'; ctx.font = font(6); ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.85;
      ctx.fillText(this.L.name + ' · TO ' + TO_WIN, x0 + 2, y0 + rh * 2 + 11); ctx.globalAlpha = 1;
      // Shot clock.
      const cx = W - 34, cy = 32, sc = Math.max(0, Math.ceil(this.clock));
      ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI * 2); ctx.fillStyle = 'rgba(15, 18, 30, 0.86)'; ctx.fill();
      ctx.beginPath(); ctx.arc(cx, cy, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(this.clock / 12, 0, 1));
      ctx.lineWidth = 3; ctx.strokeStyle = this.clock < 4 ? '#ff5a4a' : '#ffd56b'; ctx.stroke();
      ctx.textAlign = 'center'; ctx.font = font(11); ctx.fillStyle = this.clock < 4 ? '#ff8a7a' : '#ffffff'; ctx.fillText(String(sc), cx + 1, cy + 1);
    },
    drawPick() {
      ctx.fillStyle = 'rgba(14, 16, 30, 0.62)'; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = font(16); ctx.fillStyle = '#ffd56b'; ctx.fillText('ROOFTOP HOOPS', W / 2, 150);
      ctx.font = font(10); ctx.fillStyle = '#ffffff'; ctx.fillText('PICK YOUR OPPONENT', W / 2, 196);
      ctx.font = font(7); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillText('1 on 1 · first to 11 · 2s from deep', W / 2, 220);
      const sel = this.pickHover >= 0 ? this.pickHover : this.pickIx;
      LEVELS.forEach((l, i) => {
        const [x, y, w, h] = PICK[i], on = i === sel;
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, 14) : ctx.rect(x, y, w, h);
        ctx.fillStyle = on ? '#ffffff' : 'rgba(255,255,255,0.12)'; ctx.fill();
        ctx.lineWidth = 1.5; ctx.strokeStyle = on ? '#ffffff' : 'rgba(255,255,255,0.35)'; ctx.stroke();
        ctx.beginPath(); ctx.arc(x + 20, y + 21, 6, 0, Math.PI * 2); ctx.fillStyle = l.color; ctx.fill();
        ctx.textAlign = 'left'; ctx.font = font(10); ctx.fillStyle = on ? '#141626' : '#ffffff'; ctx.fillText(l.name, x + 34, y + 21);
        ctx.font = font(6); ctx.fillStyle = on ? '#4a4d60' : 'rgba(255,255,255,0.7)'; ctx.fillText(('vs ' + l.foe + ': ' + l.info).toUpperCase(), x + 34, y + 40);
        ctx.textAlign = 'right'; ctx.font = font(7); ctx.fillStyle = on ? '#4a4d60' : 'rgba(255,255,255,0.7)'; ctx.fillText('x' + l.mult, x + w - 14, y + 21);
      });
      ctx.textAlign = 'center'; ctx.font = font(7); ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillText(touchy ? 'Tap a level to start' : 'Click a level, or arrows and Space', W / 2, PICK[2][1] + 92);
    },
    drawMsg() {
      const m = this.msg;
      if (!m) return;
      const age = m.dur - m.t, a = clamp(Math.min(age / 0.12, m.t / 0.3), 0, 1), pop = 1 + 0.18 * Math.max(0, 1 - age / 0.18);
      ctx.globalAlpha = a;
      const ts = m.big ? 16 : 12;
      ctx.font = font(ts); const tw = ctx.measureText(m.title).width;
      ctx.font = font(7); const sw = m.sub ? ctx.measureText(m.sub).width : 0;
      const bw = Math.min(W - 30, Math.max(tw, sw) + 44), bh = m.sub ? ts + 32 : ts + 20;
      ctx.save(); ctx.translate(W / 2, 100); ctx.scale(pop, pop);
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 10) : ctx.rect(-bw / 2, -bh / 2, bw, bh);
      ctx.fillStyle = 'rgba(15, 18, 30, 0.9)'; ctx.fill();
      ctx.fillStyle = m.color; ctx.fillRect(-bw / 2 + 14, -bh / 2, bw - 28, 3);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = font(ts); ctx.fillStyle = m.color; ctx.fillText(m.title, 0, m.sub ? -8 : 1);
      if (m.sub) { ctx.font = font(7); ctx.fillStyle = '#ffffff'; ctx.fillText(m.sub, 0, ts - 1); }
      ctx.restore();
      ctx.globalAlpha = 1;
    },
  };

  /* ---------- Player poses ---------- */
  // Every joint is turned towards a target pose, smoothly. Angles in radians. For arms and legs, minus x swings them forward.
  function posePlayer(g, pl, M, dt) {
    const sp = Math.hypot(pl.vx, pl.vz), has = g.hasBall(pl.id), k = 1 - Math.exp(-dt * 16);
    M.root.position.set(pl.x, pl.y, pl.z);
    M.root.rotation.y = pl.face;
    const P = { lean: 0.08, drop: 0, hipL: 0, hipR: 0, kneeL: 0.1, kneeR: 0.1, shLx: 0.1, shRx: 0.1, shLz: 0.12, shRz: -0.12, elL: -0.25, elR: -0.25, tilt: 0, twist: 0, head: 0 };
    // Running steps
    M.step += dt * (2.2 + sp * 1.25) * (sp > 0.4 ? 1 : 0);
    const st = Math.min(1, sp / 5), ph = M.step;
    if (sp > 0.4) {
      P.hipL = -Math.sin(ph) * 0.75 * st; P.hipR = Math.sin(ph) * 0.75 * st;
      P.kneeL = 0.2 + Math.max(0, Math.sin(ph + 1.4)) * 1.3 * st; P.kneeR = 0.2 + Math.max(0, Math.sin(ph + 1.4 + Math.PI)) * 1.3 * st;
      P.shLx = Math.sin(ph) * 0.65 * st; P.shRx = -Math.sin(ph) * 0.65 * st; P.elL = P.elR = -1.1 * st - 0.2;
      P.lean = 0.12 + st * 0.18; P.drop = Math.abs(Math.sin(ph)) * 0.04 * st;
    }
    const o = g.P[other(pl.id)];
    const defending = !has && (g.hasBall(o.id)) && pl.mode === 'run';
    if (defending) {
      // Low stance, arms out wide.
      P.drop += 0.14; P.kneeL += 0.55; P.kneeR += 0.55; P.hipL -= 0.45; P.hipR -= 0.45; P.lean = 0.32;
      P.shLz = 0.75; P.shRz = -0.75; P.shLx = -0.55; P.shRx = -0.75; P.elL = -0.95; P.elR = -0.7;
    }
    if (has && pl.mode === 'run') {
      // The dribbling hand pumps with the ball; the other arm guards it.
      const ballY = g.ball.y, hand = pl.cross ? 0 : pl.hand;
      const push = clamp((ballY - 0.4) / 0.5, 0, 1);
      const dr = { x: -0.55 - push * 0.25, el: -0.35 - (1 - push) * 0.1, z: 0.25 };
      if (hand >= 0) { P.shRx = dr.x; P.elR = dr.el; P.shRz = -dr.z; P.shLx = -0.7; P.elL = -0.9; P.shLz = 0.55; }
      else { P.shLx = dr.x; P.elL = dr.el; P.shLz = dr.z; P.shRx = -0.7; P.elR = -0.9; P.shRz = -0.55; }
      if (pl.cross) { P.shLx = P.shRx = -0.6; P.shLz = 0.2; P.shRz = -0.2; P.drop += 0.12; P.kneeL += 0.4; P.kneeR += 0.4; P.hipL -= 0.3; P.hipR -= 0.3; P.twist = -pl.cross.side * 0.35; P.lean = 0.35; }
      P.drop += 0.06; P.kneeL += 0.2; P.kneeR += 0.2; P.hipL -= 0.15; P.hipR -= 0.15; P.lean += 0.1;
    }
    if (pl.mode === 'shoot') {
      const rel = pl.shot && pl.shot.released;
      const air = pl.y > 0;
      const crouch = air ? 0 : smooth01(pl.mt / 0.09);
      P.drop = crouch * 0.18; P.kneeL = P.kneeR = 0.15 + crouch * 0.8; P.hipL = P.hipR = -crouch * 0.5; P.lean = 0.05;
      if (air) { P.kneeL = 0.35; P.kneeR = 0.2; P.hipL = -0.15; P.hipR = 0.05; }
      // Ball up over the head, then the follow-through: shooting arm straight, wrist down.
      P.shRx = rel ? -2.7 : -2.35; P.elR = rel ? -0.05 : -1.35; P.shRz = -0.1;
      P.shLx = rel ? -2.2 : -2.15; P.elL = rel ? -0.4 : -1.3; P.shLz = 0.35;
    }
    if (pl.mode === 'layup') {
      P.hipL = -1.1; P.kneeL = 1.3; P.hipR = 0.2; P.kneeR = 0.4; P.lean = 0.0;
      const up = pl.shot && pl.shot.dunk ? -3.0 : -2.7;
      P.shRx = up; P.elR = -0.15; P.shLx = pl.shot && pl.shot.dunk ? up : -1.2; P.elL = -0.6; P.shLz = 0.3;
    }
    if (pl.mode === 'jump') {
      // Both hands up to block.
      P.shLx = P.shRx = -2.95; P.elL = P.elR = -0.08; P.shLz = 0.18; P.shRz = -0.18; P.kneeL = P.kneeR = 0.45; P.hipL = P.hipR = -0.2; P.lean = -0.05;
    }
    if (pl.reach > 0) { P.shRx = -1.5; P.elR = -0.1; P.lean = 0.45; P.drop += 0.08; P.hipL -= 0.4; P.kneeL += 0.5; }
    if (pl.stun > 0) {
      // Ankles gone: the legs slide out and down they go.
      const t = 1.05 - pl.stun, f = smooth01(t / 0.3) * (1 - smooth01((t - 0.75) / 0.3));
      P.drop = 0.55 * f; P.tilt = (pl.fall || 1) * 0.5 * f; P.lean = -0.35 * f; P.kneeL = 0.3 + 1.6 * f; P.kneeR = 0.3 + 0.4 * f; P.hipL = -0.6 * f; P.hipR = -1.4 * f;
      P.shLz = 1.3 * f; P.shRz = -1.3 * f; P.shLx = -0.4; P.shRx = -0.4; P.elL = P.elR = -0.3;
    }
    if (pl.celebrate > 0 && pl.mode === 'run' && !has) { P.shRx = -2.9; P.elR = -0.3; P.shRz = -0.25; }
    const J = M.j, kk = (name, v) => { J[name] = lerp(J[name] ?? v, v, k); return J[name]; };
    kk('drop', P.drop);
    M.pelvis.rotation.z = kk('tilt', P.tilt);
    M.spine.rotation.x = kk('lean', P.lean);
    M.spine.rotation.y = kk('twist', P.twist);
    M.hipL.rotation.x = kk('hipL', P.hipL); M.hipR.rotation.x = kk('hipR', P.hipR);
    M.kneeL.rotation.x = kk('kneeL', P.kneeL); M.kneeR.rotation.x = kk('kneeR', P.kneeR);
    M.shL.rotation.x = kk('shLx', P.shLx); M.shR.rotation.x = kk('shRx', P.shRx);
    M.shL.rotation.z = kk('shLz', P.shLz); M.shR.rotation.z = kk('shRz', P.shRz);
    M.elL.rotation.x = kk('elL', P.elL); M.elR.rotation.x = kk('elR', P.elR);
    // The hips sit as high as the straighter leg reaches, so a foot is always on the floor (or under you in the air).
    const reach = (h, kn) => 0.46 * Math.cos(h) + 0.49 * Math.cos(h + kn);
    M.pelvis.position.y = 0.08 + Math.max(reach(J.hipL, J.kneeL), reach(J.hipR, J.kneeR)) - 0.02;
  }

  /* ---------- 3D ---------- */
  let G = null;
  function canvasTex(w, h, paint) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  const QUAL = [{ px: 440, shadow: 0 }, { px: 560, shadow: 1024 }, { px: 760, shadow: 2048 }];
  function setQuality(q) {
    G.q = q;
    const k = G.sun, n = QUAL[q].shadow, was = k.castShadow;
    k.castShadow = n > 0; G.r.shadowMap.enabled = n > 0;
    if (n) k.shadow.mapSize.set(n, n);
    if (k.shadow.map) { k.shadow.map.dispose(); k.shadow.map = null; }
    G.bshadow.visible = n === 0;
    if (was !== n > 0) G.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
  }

  // A player built from simple shapes. Feet at y = 0, facing +z.
  function makePlayer(look) {
    const mat = (c, r = 0.7) => new T.MeshStandardMaterial({ color: c, roughness: r });
    const skin = mat(look.skin, 0.6), jersey = mat(look.jersey, 0.8), trim = mat(look.trim, 0.8), shorts = mat(look.shorts, 0.8), shoe = mat(look.shoe, 0.5), sole = mat('#f2f2f2', 0.6);
    const root = new T.Group();
    const limb = (len, r0, r1, m) => { const g = new T.Mesh(new T.CylinderGeometry(r0, r1, len, 10), m); g.position.y = -len / 2; return g; };
    const pelvis = new T.Group(); pelvis.position.y = 1.0; root.add(pelvis);
    // Shorts
    const sh = new T.Mesh(new T.CylinderGeometry(0.2, 0.23, 0.34, 12), shorts); sh.position.y = -0.08; pelvis.add(sh);
    const band = new T.Mesh(new T.CylinderGeometry(0.235, 0.235, 0.04, 12), trim); band.position.y = -0.23; band.scale.set(1, 1, 0.9); pelvis.add(band);
    // Body
    const spine = new T.Group(); spine.position.y = 0.06; pelvis.add(spine);
    const torso = new T.Mesh(new T.CylinderGeometry(0.25, 0.2, 0.6, 14), jersey); torso.position.y = 0.3; torso.scale.set(1, 1, 0.7); spine.add(torso);
    const collar = new T.Mesh(new T.TorusGeometry(0.1, 0.02, 6, 14), trim); collar.rotation.x = Math.PI / 2; collar.position.y = 0.6; spine.add(collar);
    // The number on the back and the front.
    const num = canvasTex(128, 128, (c, w, h) => {
      c.clearRect(0, 0, w, h); c.font = 'bold 84px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 8; c.strokeStyle = look.trim; c.strokeText(look.num, w / 2, h / 2 + 4); c.fillStyle = look.numc; c.fillText(look.num, w / 2, h / 2 + 4);
    });
    const nm = new T.MeshBasicMaterial({ map: num, transparent: true, depthWrite: false });
    const back = new T.Mesh(new T.PlaneGeometry(0.24, 0.24), nm); back.position.set(0, 0.33, -0.168); back.rotation.set(-0.06, Math.PI, 0); spine.add(back);
    const front = new T.Mesh(new T.PlaneGeometry(0.16, 0.16), nm); front.position.set(0, 0.36, 0.168); front.rotation.x = -0.06; spine.add(front);
    // Head
    const neck = new T.Mesh(new T.CylinderGeometry(0.055, 0.06, 0.12, 8), skin); neck.position.y = 0.66; spine.add(neck);
    const head = new T.Group(); head.position.y = 0.8; spine.add(head);
    const skull = new T.Mesh(new T.SphereGeometry(0.115, 16, 12), skin); skull.scale.set(0.92, 1.06, 1); head.add(skull);
    const hair = new T.Mesh(new T.SphereGeometry(0.12, 16, 8, 0, Math.PI * 2, 0, Math.PI * (look.hairCut || 0.42)), mat(look.hair, 0.9)); hair.position.y = 0.012; hair.rotation.x = -0.2; head.add(hair);
    if (look.band) { const hb = new T.Mesh(new T.TorusGeometry(0.112, 0.016, 6, 18), mat(look.band, 0.7)); hb.rotation.x = Math.PI / 2 + 0.15; hb.position.y = 0.04; head.add(hb); }
    const nose = new T.Mesh(new T.SphereGeometry(0.022, 6, 6), skin); nose.position.set(0, -0.005, 0.11); head.add(nose);
    // Arms: shoulder -> upper arm -> elbow -> forearm -> hand.
    const arm = (s) => {
      const shp = new T.Group(); shp.position.set(s * 0.27, 0.53, 0); spine.add(shp);
      const cap = new T.Mesh(new T.SphereGeometry(0.075, 10, 8), jersey); shp.add(cap);
      shp.add(limb(0.3, 0.058, 0.048, skin));
      const el = new T.Group(); el.position.y = -0.3; shp.add(el);
      el.add(limb(0.27, 0.046, 0.038, skin));
      if (look.sleeve && s > 0) { const sl = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.14, 10), mat(look.sleeve, 0.7)); sl.position.y = -0.12; el.add(sl); }
      const hand = new T.Mesh(new T.SphereGeometry(0.052, 10, 8), skin); hand.position.y = -0.3; hand.scale.set(0.8, 1.1, 0.6); el.add(hand);
      return [shp, el];
    };
    const [shL, elL] = arm(1), [shR, elR] = arm(-1); // +x is the player's left (they face +z).
    // Legs: hip -> thigh -> knee -> shin -> shoe.
    const leg = (s) => {
      const hp = new T.Group(); hp.position.set(s * 0.11, -0.08, 0); pelvis.add(hp);
      hp.add(limb(0.46, 0.085, 0.062, skin));
      const kn = new T.Group(); kn.position.y = -0.46; hp.add(kn);
      kn.add(limb(0.42, 0.06, 0.045, skin));
      const sock = new T.Mesh(new T.CylinderGeometry(0.048, 0.046, 0.14, 10), mat(look.sock, 0.8)); sock.position.y = -0.35; kn.add(sock);
      const sh1 = new T.Mesh(new T.BoxGeometry(0.11, 0.08, 0.27), shoe); sh1.position.set(0, -0.45, 0.05); kn.add(sh1);
      const so = new T.Mesh(new T.BoxGeometry(0.115, 0.025, 0.28), sole); so.position.set(0, -0.49, 0.05); kn.add(so);
      return [hp, kn];
    };
    const [hipL, kneeL] = leg(1), [hipR, kneeR] = leg(-1);
    root.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = false; } });
    back.castShadow = front.castShadow = false;
    return { root, pelvis, spine, head, shL, shR, elL, elR, hipL, hipR, kneeL, kneeR, j: {}, step: 0 };
  }

  function setup() {
    try { G = { r: new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }) }; } catch (e) { failed = true; G = null; return; }
    const r = G.r, phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    r.setPixelRatio(1); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true; r.shadowMap.type = phone ? T.PCFShadowMap : T.PCFSoftShadowMap;
    G.v1 = new T.Vector3(); G.ft = 16; G.slow = 0; G.lastT = 0;
    const S = G.scene = new T.Scene();
    G.cam = new T.PerspectiveCamera(46, W / H, 0.1, 400);
    const add = (m, cast = true, recv = true) => { m.castShadow = cast; m.receiveShadow = recv; S.add(m); return m; };
    const std = (c, r2 = 0.7, m = 0) => new T.MeshStandardMaterial({ color: c, roughness: r2, metalness: m });

    // Sky: late afternoon, warm low sun.
    const sky = canvasTex(8, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#3d6fc4'); gr.addColorStop(0.45, '#7fa8de'); gr.addColorStop(0.72, '#f3c592'); gr.addColorStop(0.86, '#ff9e6b'); gr.addColorStop(1, '#f7b98a');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    S.background = sky;
    S.fog = new T.Fog('#f2b98f', 70, 260);
    S.add(new T.HemisphereLight('#cfe0ff', '#a26a4a', 0.95));
    const sun = G.sun = new T.DirectionalLight('#ffe2b8', 2.4);
    sun.position.set(-10, 16, 12); sun.target.position.set(0, 0, 4);
    const sc = sun.shadow.camera; sc.left = -11; sc.right = 11; sc.top = 11; sc.bottom = -11; sc.near = 1; sc.far = 50;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    S.add(sun, sun.target);

    // The rooftop around the court.
    const roofTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#8b8f97'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 6000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2; for (let x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); g.beginPath(); g.moveTo(0, x); g.lineTo(w, x); g.stroke(); }
    });
    roofTex.wrapS = roofTex.wrapT = T.RepeatWrapping; roofTex.repeat.set(8, 8);
    const roof = add(new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshStandardMaterial({ map: roofTex, roughness: 0.95 })), false, true);
    roof.rotation.x = -Math.PI / 2; roof.position.set(0, -0.01, 4);

    // The court: painted blue with an orange key, white lines, a big painted logo at the centre.
    const PX = 64; // Pixels a metre on the court picture.
    const cw = (SIDE_X * 2 + 1) * PX, chh = (TOP_Z - BASE_Z + 1) * PX;
    const courtTex = canvasTex(cw, chh, (g, w, h) => {
      const X = (x) => (x + SIDE_X + 0.5) * PX, Z = (z) => (z - BASE_Z + 0.5) * PX;
      g.fillStyle = '#c65a3a'; g.fillRect(0, 0, w, h); // The apron round the edge.
      g.fillStyle = '#2f68b5'; g.fillRect(X(-SIDE_X), Z(BASE_Z), SIDE_X * 2 * PX, (TOP_Z - BASE_Z) * PX);
      // Inside the arc, a lighter blue.
      g.save(); g.beginPath(); g.moveTo(X(-CORNER_X), Z(BASE_Z)); g.lineTo(X(-CORNER_X), Z(CORNER_Z));
      g.arc(X(0), Z(0), ARC * PX, Math.PI - Math.atan2(CORNER_Z, CORNER_X), Math.atan2(CORNER_Z, CORNER_X), true);
      g.lineTo(X(CORNER_X), Z(BASE_Z)); g.closePath(); g.fillStyle = '#3d7ccc'; g.fill(); g.restore();
      // The key.
      g.fillStyle = '#e9773d'; g.fillRect(X(-KEY_W), Z(BASE_Z), KEY_W * 2 * PX, (FT_Z - BASE_Z) * PX);
      // Speckles, so it looks like painted concrete.
      for (let i = 0; i < 26000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      // The logo: a crown over a ball, at the top of the court.
      g.save(); g.translate(X(0), Z(8.2)); g.globalAlpha = 0.28;
      g.fillStyle = '#ffd56b'; g.beginPath(); g.arc(0, 0, 0.9 * PX, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#2f68b5'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 0.9 * PX, 0, Math.PI * 2); g.moveTo(-0.9 * PX, 0); g.lineTo(0.9 * PX, 0); g.moveTo(0, -0.9 * PX); g.lineTo(0, 0.9 * PX); g.stroke();
      g.restore();
      // Lines
      g.strokeStyle = '#f7f4ec'; g.lineWidth = 0.05 * PX;
      g.strokeRect(X(-SIDE_X), Z(BASE_Z), SIDE_X * 2 * PX, (TOP_Z - BASE_Z) * PX);
      g.strokeRect(X(-KEY_W), Z(BASE_Z), KEY_W * 2 * PX, (FT_Z - BASE_Z) * PX);
      g.beginPath(); g.arc(X(0), Z(FT_Z), 1.8 * PX, 0, Math.PI); g.stroke();
      g.setLineDash([0.3 * PX, 0.25 * PX]); g.beginPath(); g.arc(X(0), Z(FT_Z), 1.8 * PX, Math.PI, Math.PI * 2); g.stroke(); g.setLineDash([]);
      g.beginPath(); g.arc(X(0), Z(0), 1.25 * PX, 0, Math.PI); g.stroke(); // No-charge circle.
      g.beginPath(); g.moveTo(X(-CORNER_X), Z(BASE_Z)); g.lineTo(X(-CORNER_X), Z(CORNER_Z));
      g.arc(X(0), Z(0), ARC * PX, Math.PI - Math.atan2(CORNER_Z, CORNER_X), Math.atan2(CORNER_Z, CORNER_X), true);
      g.lineTo(X(CORNER_X), Z(BASE_Z)); g.stroke();
      // ROOFTOP painted under the basket.
      g.save(); g.translate(X(0), Z(-1.05)); g.fillStyle = 'rgba(247,244,236,0.85)'; g.font = 'bold ' + Math.round(0.5 * PX) + 'px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('R O O F T O P', 0, 0); g.restore();
    });
    const court = add(new T.Mesh(new T.PlaneGeometry(SIDE_X * 2 + 1, TOP_Z - BASE_Z + 1), new T.MeshStandardMaterial({ map: courtTex, roughness: 0.82 })), false, true);
    court.rotation.x = -Math.PI / 2; court.position.set(0, 0, (BASE_Z + TOP_Z) / 2);

    // A low wall round the roof's edge, and a tall fence behind the basket and down both sides.
    const wallM = std('#b9a58c', 0.9);
    const wall = (x, z, w, d) => { const m = add(new T.Mesh(new T.BoxGeometry(w, 1.0, d), wallM)); m.position.set(x, 0.5, z); };
    wall(0, BASE_Z - 3.5, 30, 0.4); wall(-13, 6, 0.4, 19); wall(13, 6, 0.4, 19);
    const fenceTex = canvasTex(128, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(40,44,52,0.85)'; g.lineWidth = 2;
      for (let i = -w; i < w * 2; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke(); }
    });
    fenceTex.wrapS = fenceTex.wrapT = T.RepeatWrapping;
    const fence = (x, z, len, rotY) => {
      const t = fenceTex.clone(); t.needsUpdate = true; t.repeat.set(len / 0.8, 5);
      const m = new T.Mesh(new T.PlaneGeometry(len, 4), new T.MeshBasicMaterial({ map: t, transparent: true, side: T.DoubleSide, depthWrite: false, fog: true }));
      m.position.set(x, 2, z); m.rotation.y = rotY; S.add(m);
      const rail = add(new T.Mesh(new T.CylinderGeometry(0.035, 0.035, len, 6), std('#3a3f48', 0.4, 0.6))); rail.rotation.z = Math.PI / 2; rail.rotation.y = rotY; rail.position.set(x, 4, z);
      for (let i = 0; i <= len; i += 3) {
        const pz = Math.cos(rotY) * (i - len / 2), px = Math.sin(rotY) * (i - len / 2);
        const post = add(new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 4, 6), std('#3a3f48', 0.4, 0.6))); post.position.set(x + pz, 2, z - px);
      }
    };
    fence(0, BASE_Z - 3.0, 22, 0);
    fence(-10.5, 5, 16, Math.PI / 2); fence(10.5, 5, 16, Math.PI / 2);
    // Benches, a cooler and a water tower: little things that make it a place.
    const bench = (x, z) => {
      const seat = add(new T.Mesh(new T.BoxGeometry(2.2, 0.08, 0.45), std('#d98b3a', 0.7))); seat.position.set(x, 0.45, z); seat.rotation.y = Math.PI / 2;
      for (const s of [-0.9, 0.9]) { const l = add(new T.Mesh(new T.BoxGeometry(0.06, 0.45, 0.4), std('#2b2f38', 0.5, 0.5))); l.position.set(x, 0.22, z + s); }
    };
    bench(-9.2, 3); bench(9.2, 6.5);
    const cooler = add(new T.Mesh(new T.BoxGeometry(0.6, 0.45, 0.4), std('#e24b3b', 0.5))); cooler.position.set(-9.2, 0.23, 5.2);
    const tower = new T.Group(); tower.position.set(-13, 0, -9); S.add(tower);
    const tank = new T.Mesh(new T.CylinderGeometry(2.2, 2.2, 4, 16), std('#7a5236', 0.9)); tank.position.y = 7; tower.add(tank);
    const capT = new T.Mesh(new T.ConeGeometry(2.4, 1.4, 16), std('#5a3c28', 0.9)); capT.position.y = 9.7; tower.add(capT);
    for (const [lx, lz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) { const lg = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 5, 6), std('#3a3f48', 0.6, 0.4)); lg.position.set(lx, 2.5, lz); tower.add(lg); }
    tower.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    // Floodlights on poles in the corners.
    for (const [x, z] of [[-9.5, BASE_Z - 2.5], [9.5, BASE_Z - 2.5]]) {
      const pole = add(new T.Mesh(new T.CylinderGeometry(0.08, 0.1, 9, 8), std('#3a3f48', 0.5, 0.5))); pole.position.set(x, 4.5, z);
      const lamp = add(new T.Mesh(new T.BoxGeometry(1.2, 0.6, 0.3), std('#2a2d33', 0.5, 0.4))); lamp.position.set(x * 0.95, 9, z + 0.2); lamp.rotation.x = 0.4;
      const glow = new T.Mesh(new T.PlaneGeometry(1.0, 0.45), new T.MeshBasicMaterial({ color: '#fff6d8' })); glow.position.set(x * 0.95, 8.95, z + 0.37); glow.rotation.x = 0.4 - Math.PI / 2 + Math.PI / 2; S.add(glow);
    }

    // The city: blocks of buildings all round, with lit windows, getting hazier with distance.
    const winTex = (base, lit) => canvasTex(64, 128, (g, w, h) => {
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      for (let y = 6; y < h - 4; y += 10) for (let x = 4; x < w - 4; x += 10) {
        g.fillStyle = Math.random() < lit ? (Math.random() < 0.5 ? '#ffd998' : '#ffe9c2') : 'rgba(20,28,45,0.55)';
        g.fillRect(x, y, 6, 6);
      }
    });
    const bmats = ['#a9b6cc', '#c9b3a2', '#93a6c0', '#d8c7b8', '#b7a3b3', '#9fb2c8'].map((c, i) => {
      const t = winTex(c, 0.18 + (i % 3) * 0.06); t.wrapS = t.wrapT = T.RepeatWrapping; return new T.MeshStandardMaterial({ map: t, roughness: 0.85 });
    });
    const rnd = Arcade.seeded(7);
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * Math.PI * 2 + rnd() * 0.05, dist = 45 + rnd() * 75;
      const x = Math.sin(a) * dist, z = 4 - Math.cos(a) * dist;
      if (z > 20 && Math.abs(x) < 25) continue; // Not in front of the camera.
      const w = 7 + rnd() * 12, d = 7 + rnd() * 12, hgt = 6 + rnd() * (dist > 75 ? 55 : 26) - (z > 0 ? 12 : 0);
      if (hgt < 4) continue;
      const m = bmats[Math.floor(rnd() * bmats.length)].clone();
      m.map = m.map.clone(); m.map.needsUpdate = true; m.map.repeat.set(Math.max(1, Math.round(w / 6)), Math.max(1, Math.round(hgt / 12)));
      const b = new T.Mesh(new T.BoxGeometry(w, hgt, d), m); b.position.set(x, hgt / 2 - 6, z); b.rotation.y = rnd() * 0.3; S.add(b);
      if (rnd() < 0.3) { const ant = new T.Mesh(new T.CylinderGeometry(0.15, 0.15, 6, 5), std('#444a55', 0.6)); ant.position.set(x, hgt - 3, z); S.add(ant); }
    }

    // The hoop: a padded pole, an arm, a glass backboard, an orange rim and a white net.
    const pole = add(new T.Mesh(new T.BoxGeometry(0.22, 3.9, 0.22), std('#25324a', 0.5, 0.4))); pole.position.set(0, 1.95, BASE_Z - 0.9);
    const pad = add(new T.Mesh(new T.BoxGeometry(0.36, 1.8, 0.36), std('#e9773d', 0.8))); pad.position.set(0, 0.9, BASE_Z - 0.9);
    const armM = add(new T.Mesh(new T.BoxGeometry(0.14, 0.14, Math.abs(BOARD_Z - (BASE_Z - 0.9)) + 0.1), std('#25324a', 0.5, 0.4))); armM.position.set(0, 3.5, (BOARD_Z + BASE_Z - 0.9) / 2 - 0.05);
    const glass = new T.Mesh(new T.BoxGeometry(BOARD_W, BOARD_Y1 - BOARD_Y0, 0.03), new T.MeshStandardMaterial({ color: '#dff3ff', transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.1, depthWrite: false }));
    glass.position.set(0, (BOARD_Y0 + BOARD_Y1) / 2, BOARD_Z - 0.015); S.add(glass);
    const frameM = std('#f5f5f5', 0.5);
    const bar = (w, h, x, y) => { const m = add(new T.Mesh(new T.BoxGeometry(w, h, 0.05), frameM)); m.position.set(x, y, BOARD_Z - 0.02); };
    bar(BOARD_W, 0.05, 0, BOARD_Y1); bar(BOARD_W, 0.05, 0, BOARD_Y0); bar(0.05, BOARD_Y1 - BOARD_Y0, -BOARD_W / 2, (BOARD_Y0 + BOARD_Y1) / 2); bar(0.05, BOARD_Y1 - BOARD_Y0, BOARD_W / 2, (BOARD_Y0 + BOARD_Y1) / 2);
    const sq = (w, h, x, y) => { const m = new T.Mesh(new T.BoxGeometry(w, h, 0.01), new T.MeshBasicMaterial({ color: '#ffffff' })); m.position.set(x, y, BOARD_Z + 0.002); S.add(m); };
    sq(0.59, 0.04, 0, 3.05 + 0.15); sq(0.59, 0.04, 0, 3.05 + 0.15 + 0.45); sq(0.04, 0.45, -0.275, 3.05 + 0.375); sq(0.04, 0.45, 0.275, 3.05 + 0.375);
    G.rimGroup = new T.Group(); G.rimGroup.position.set(0, RIM_Y, BOARD_Z); S.add(G.rimGroup);
    const rim = new T.Mesh(new T.TorusGeometry(RIM_R, RIM_T, 8, 32), std('#f0591f', 0.4, 0.5)); rim.rotation.x = Math.PI / 2; rim.position.z = -BOARD_Z; rim.castShadow = true; G.rimGroup.add(rim);
    const brk = new T.Mesh(new T.BoxGeometry(0.12, 0.03, 0.16), std('#f0591f', 0.4, 0.5)); brk.position.set(0, -0.01, 0.08); G.rimGroup.add(brk);
    // The net: strings from the rim down to a narrower ring, criss-crossing.
    const netPts = [], N = 12, top = RIM_R, bot = RIM_R * 0.62, NH = 0.42;
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, am = (a0 + a1) / 2;
      const p = (r2, a, y) => new T.Vector3(Math.cos(a) * r2, y, Math.sin(a) * r2);
      netPts.push(p(top, a0, 0), p((top + bot) / 2 + 0.02, am, -NH / 2), p((top + bot) / 2 + 0.02, am, -NH / 2), p(bot, a0 + Math.PI / N * 2, -NH));
      netPts.push(p(top, a1, 0), p((top + bot) / 2 + 0.02, am, -NH / 2));
      netPts.push(p(bot, a0, -NH), p(bot, a1, -NH));
    }
    const net = new T.LineSegments(new T.BufferGeometry().setFromPoints(netPts), new T.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }));
    G.net = new T.Group(); G.net.add(net); G.net.position.set(0, -0.005, -BOARD_Z); G.rimGroup.add(G.net);

    // The ball: orange with black seams.
    const ballTex = canvasTex(256, 128, (g, w, h) => {
      g.fillStyle = '#e8702a'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2500; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,200,150,0.08)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      g.strokeStyle = '#1b1310'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
      g.beginPath(); g.moveTo(w / 4, 0); g.lineTo(w / 4, h); g.moveTo(w * 3 / 4, 0); g.lineTo(w * 3 / 4, h); g.stroke();
      g.beginPath(); for (let x = 0; x <= w; x += 2) { const y = h / 2 + Math.sin(x / w * Math.PI * 2) * h * 0.36; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    });
    G.ball = add(new T.Mesh(new T.SphereGeometry(BR, 24, 16), new T.MeshStandardMaterial({ map: ballTex, roughness: 0.65 })), true, false);
    G.bshadow = new T.Mesh(new T.CircleGeometry(BR * 1.1, 16), new T.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.4, depthWrite: false }));
    G.bshadow.rotation.x = -Math.PI / 2; S.add(G.bshadow);

    // The two players. You: teal and white, #7. The computer: red and black, #23.
    G.models = {
      p: makePlayer({ skin: '#c98d62', jersey: '#14a39a', trim: '#ffffff', shorts: '#14a39a', shoe: '#f4f4f4', sock: '#ffffff', hair: '#2a1b12', num: '7', numc: '#ffffff', band: '#ffffff', hairCut: 0.38 }),
      c: makePlayer({ skin: '#7a4f33', jersey: '#d8452b', trim: '#1a1a1f', shorts: '#1a1a1f', shoe: '#1d1d22', sock: '#1a1a1f', hair: '#111111', num: '23', numc: '#ffffff', sleeve: '#1a1a1f', hairCut: 0.3 }),
    };
    S.add(G.models.p.root, G.models.c.root);
    const ring = (col) => {
      const m = new T.Mesh(new T.RingGeometry(0.42, 0.5, 32, 1, 0, Math.PI * 1.7), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; S.add(m); return m;
    };
    G.ringP = ring('#5ce1e6'); G.ringC = ring('#ff7a5c');
    setQuality(phone ? 1 : 2);
  }

  game._t = { stepBall, trial, launch, planShot, makeChance, isTwo, LEVELS };
  Object.defineProperty(game, '_G', { get: () => G });
  if (typeof location !== 'undefined' && /[?&]hoopstest\b/.test(location.search)) window.HOOPS = game;
  Arcade.register('hoops', game);
})();
