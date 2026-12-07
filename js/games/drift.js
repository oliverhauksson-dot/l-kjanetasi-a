/* Drift King. Loaded on demand by js/arcade.js the first time the game is opened.
   A top-down drift game: slide your car sideways around the corners of a closed circuit and score drift points.
   The camera turns with the car, so the road ahead is always up the screen (made for a phone held upright).

   One run is 90 seconds. The car speeds up by itself; you steer, and hold DRIFT (the handbrake) to throw it sideways.
   Steering hard at speed also breaks the back loose. Scoring:
   - While the car slides (at least 12 degrees sideways and fast enough), drift points pile up: more for more speed and angle,
     and twice as many inside a corner (the red and white kerbs).
   - Drifts that follow each other quickly are one combo, with a multiplier that grows from x1 to x5 the longer it lasts.
   - A combo is banked (added to your score) about a second after the car stops sliding.
   - Hitting the wall, going off the road or spinning round loses the points of the combo that is still open.
   - Clip: slide past the yellow marker on the inside of a corner for +300 (times the multiplier).
   - Every lap you finish is +1,000.
   Ranks at the end: Rookie, Street, Pro, Legend and DRIFT KING (100,000).

   Seven cars, picked in the garage before a run. Hornet and Kitsune are open from the start; your best score unlocks
   Pizza Van (5,000), Sakura (10,000), Ghost (20,000), Thunder (35,000) and Nova (60,000).

   Controls. Computer: ← → or A D steer, Space or Shift drift (handbrake), ↓ or S brake, C (or V) changes the camera view.
   Phone or tablet: ◀ ▶ buttons bottom left, DRIFT and BRAKE bottom right.

   Units are the game's own pixels: the screen is 480 x 720 and the track is about 10,000 long and 160 wide. */
(() => {
  const { ctx, clamp, font, setScore, over, sfx, shake, store, seeded } = Arcade;

  const W = 480, H = 720, TAU = Math.PI * 2;
  const RUN = 90; // Seconds in a run.
  const HALF = 80, EDGE = 40, WALL = HALF + EDGE; // Half the road's width; the strip of grass and the tyre wall after it.
  const OFF = HALF + 22; // The car's middle this far from the centre line: off the road.
  const STEP = 10; // Distance between the track's points.
  const DRIFT_MIN = 0.21, DRIFT_SPEED = 140; // A slide counts from 12 degrees and this speed.
  const SPIN = 1.75; // 100 degrees sideways: spun out.
  const GRACE = 1.1; // Seconds without sliding before a combo is banked.
  const CLIP_R = 46, CLIP_PTS = 300, LAP_PTS = 1000;
  const RANKS = [[0, 'ROOKIE', '#a39abb'], [10000, 'STREET', '#5ce1e6'], [30000, 'PRO', '#b8e65c'], [60000, 'LEGEND', '#ffb347'], [100000, 'DRIFT KING', '#ffd23a']];
  const rankOf = (s) => RANKS.reduce((r, x) => (s >= x[0] ? x : r), RANKS[0]);
  // Camera views (C or the VIEW button switches): CHASE turns with the car and keeps it pointing up the screen,
  // ANGLED is the same seen at a slant from behind (more road ahead), OVERHEAD never turns (north is always up).
  const VIEWS = [{ id: 'chase', name: 'CHASE', y: 0.56, sq: 1 }, { id: 'tilt', name: 'ANGLED', y: 0.6, sq: 0.58 }, { id: 'top', name: 'OVERHEAD', y: 0.5, sq: 1 }];
  const CAM_BTN = [36, 82, 24]; // The VIEW button on a touch screen: x, y, radius.
  const TOUCH = typeof matchMedia === 'function' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);
  const fmtN = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const wrap = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };

  // The cars. vmax: top speed. acc: how hard it speeds up. grip: the most sideways force before the tyres let go.
  // slide: the sideways force while sliding (lower = longer, wider drifts). steer: how fast it turns (radians a second).
  // unlock: the best score that opens it.
  // Looks: shape 'car' (default), 'van' or 'wedge' (a low supercar). hood: a different colour on the bonnet and boot.
  // stripes / spoiler / glow (a neon light under the car) / sign (a sign on the roof).
  const CARS = [
    { name: 'HORNET', about: 'Small and nimble. Easy to hold a slide.', body: '#ffcf3a', dark: '#c79312', trim: '#1b1b22', L: 50, Wd: 26,
      vmax: 470, acc: 430, grip: 980, slide: 760, steer: 3.7, unlock: 0, stats: [2, 4, 3] },
    { name: 'KITSUNE', about: 'A quick little hatch. Grips hard.', body: '#ff8a2a', dark: '#b85a12', trim: '#1b1b22', hood: '#1b1b22', L: 50, Wd: 27,
      vmax: 495, acc: 450, grip: 1020, slide: 780, steer: 3.8, unlock: 0, stats: [3, 5, 2] },
    { name: 'PIZZA VAN', about: 'Hot pizza, delivered sideways.', body: '#f4f1e8', dark: '#b9b3a2', trim: '#e8473a', shape: 'van', sign: 'PIZZA', L: 60, Wd: 30,
      vmax: 470, acc: 400, grip: 920, slide: 720, steer: 3.5, unlock: 5000, stats: [1, 3, 4] },
    { name: 'SAKURA', about: 'A balanced coupe. Faster, longer drifts.', body: '#ff5d8f', dark: '#b8325e', trim: '#f4ecdc', L: 56, Wd: 28, spoiler: true,
      vmax: 530, acc: 420, grip: 960, slide: 700, steer: 3.6, unlock: 10000, stats: [3, 3, 4] },
    { name: 'GHOST', about: 'Black and white street racer. Smooth slides.', body: '#f4f4f4', dark: '#a9adb6', trim: '#16161a', hood: '#16161a', L: 56, Wd: 28, spoiler: true,
      vmax: 550, acc: 430, grip: 970, slide: 690, steer: 3.65, unlock: 20000, stats: [4, 3, 4] },
    { name: 'THUNDER', about: 'Big V8 muscle. Huge angles, huge points.', body: '#3a7bff', dark: '#1f4bb0', trim: '#f4f4f4', L: 62, Wd: 30, stripes: true,
      vmax: 590, acc: 450, grip: 940, slide: 640, steer: 3.5, unlock: 35000, stats: [4, 2, 5] },
    { name: 'NOVA', about: 'Purple supercar with neon lights. The king car.', body: '#9b5cff', dark: '#5a2fb0', trim: '#5ce1e6', shape: 'wedge', glow: '#5ce1e6', L: 60, Wd: 29,
      vmax: 630, acc: 490, grip: 1000, slide: 660, steer: 3.7, unlock: 60000, stats: [5, 3, 5] },
  ];

  /* ---------- The track ----------
     A closed loop through these points (a smooth curve is drawn through them), driven in this order. */
  const PTS = [[600, 2100], [1100, 2120], [1550, 2090], [1900, 1990], [2120, 1760], [2200, 1460], [2120, 1220], [1900, 1160],
    [1740, 1320], [1680, 1540], [1500, 1680], [1280, 1580], [1230, 1330], [1110, 1100], [1010, 840], [1090, 560], [1360, 490],
    [1780, 500], [2140, 520], [2250, 340], [2080, 180], [1600, 150], [1100, 170], [650, 230], [380, 420], [330, 760],
    [540, 1010], [590, 1250], [420, 1470], [300, 1720], [360, 1970]];

  function buildTrack() {
    const n = PTS.length, raw = [];
    for (let i = 0; i < n; i++) { // Catmull-Rom curve through the points.
      const p0 = PTS[(i - 1 + n) % n], p1 = PTS[i], p2 = PTS[(i + 1) % n], p3 = PTS[(i + 2) % n];
      for (let t = 0; t < 1; t += 0.02) {
        const t2 = t * t, t3 = t2 * t, c = (k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
        raw.push([c(0), c(1)]);
      }
    }
    // Points every STEP along the curve.
    const s = [raw[0]];
    let acc = 0;
    for (let i = 1; i <= raw.length; i++) {
      const a = raw[i - 1], b = raw[i % raw.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let u = 0;
      while (acc + L - u >= STEP) { u += STEP - acc; acc = 0; s.push([a[0] + (b[0] - a[0]) * u / L, a[1] + (b[1] - a[1]) * u / L]); }
      acc += L - u;
    }
    if (Math.hypot(s[s.length - 1][0] - s[0][0], s[s.length - 1][1] - s[0][1]) < STEP * 0.6) s.pop();
    const N = s.length;
    const pts = s.map(([x, y], i) => {
      const a = s[(i - 1 + N) % N], b = s[(i + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const tx = (b[0] - a[0]) / l, ty = (b[1] - a[1]) / l;
      return { x, y, tx, ty, nx: -ty, ny: tx, k: 0, corner: 0 };
    });
    // Curvature (turn per unit of length; + turns toward the normal side), smoothed.
    const K = 4, raw_k = pts.map((p, i) => {
      const a = pts[(i - K + N) % N], b = pts[(i + K) % N];
      return wrap(Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx)) / (2 * K * STEP);
    });
    pts.forEach((p, i) => { let sum = 0; for (let j = -6; j <= 6; j++) sum += raw_k[(i + j + N) % N]; p.k = sum / 13; });
    // Corners: stretches tighter than a 600 radius, at least 12 points long. Each gets an apex marker (the clip)
    // on its inside edge where it turns the most.
    const corners = [];
    let i0 = pts.findIndex((p) => Math.abs(p.k) < 1 / 600);
    for (let j = 0; j < N; j++) {
      const i = (i0 + j) % N;
      if (Math.abs(pts[i].k) >= 1 / 600) {
        let len = 0, best = i;
        while (len < N && Math.abs(pts[(i + len) % N].k) >= 1 / 600 && Math.sign(pts[(i + len) % N].k) === Math.sign(pts[i].k)) {
          if (Math.abs(pts[(i + len) % N].k) > Math.abs(pts[best].k)) best = (i + len) % N;
          len++;
        }
        if (len >= 12) {
          const id = corners.length, side = Math.sign(pts[best].k), a = pts[best];
          for (let m = 0; m < len; m++) pts[(i + m) % N].corner = id + 1;
          corners.push({ from: i, len, apex: best, side, x: a.x + a.nx * side * (HALF - 18), y: a.y + a.ny * side * (HALF - 18) });
        }
        j += Math.max(0, len - 1);
      }
    }
    return { pts, N, corners };
  }
  const T = buildTrack();
  const BOX = (() => {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of T.pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    const m = 400;
    return { x: x0 - m, y: y0 - m, w: x1 - x0 + 2 * m, h: y1 - y0 + 2 * m };
  })();

  // Things beside the track (trees, tyre stacks, containers, light poles), placed once with fixed random numbers.
  // Kept off the road: each must be well away from every track point. A coarse grid makes that check fast.
  const PROPS = (() => {
    const rnd = seeded(20261207), out = [], cell = 200, grid = new Map();
    const key = (x, y) => Math.floor(x / cell) + ',' + Math.floor(y / cell);
    T.pts.forEach((p) => { const k = key(p.x, p.y); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p); });
    const clear = (x, y, r) => {
      for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++) {
        const list = grid.get((Math.floor(x / cell) + gx) + ',' + (Math.floor(y / cell) + gy));
        if (list) for (const p of list) if ((p.x - x) ** 2 + (p.y - y) ** 2 < r * r) return false;
      }
      return out.every((o) => (o.x - x) ** 2 + (o.y - y) ** 2 > (o.r + 8) ** 2);
    };
    for (let i = 0; i < T.N; i += 6) {
      const p = T.pts[i];
      for (const side of [-1, 1]) {
        if (rnd() < 0.35) continue;
        const d = WALL + 40 + rnd() * 200, x = p.x + p.nx * side * d, y = p.y + p.ny * side * d;
        const roll = rnd();
        const kind = roll < 0.62 ? 'tree' : roll < 0.8 ? 'bush' : roll < 0.9 ? 'tyres' : 'box';
        const r = kind === 'tree' ? 22 + rnd() * 16 : kind === 'bush' ? 12 + rnd() * 8 : kind === 'tyres' ? 16 : 34;
        if (clear(x, y, WALL + r + 14)) out.push({ kind, x, y, r, a: rnd() * TAU, c: rnd() });
      }
    }
    // Light poles just behind the wall on the outside of each corner, and chevron boards before each corner.
    T.corners.forEach((c) => {
      const a = T.pts[c.apex], o = -c.side;
      out.push({ kind: 'pole', x: a.x + a.nx * o * (WALL + 26), y: a.y + a.ny * o * (WALL + 26), r: 8, a: 0, c: 0 });
      const b = T.pts[(c.from + 2) % T.N];
      out.push({ kind: 'chev', x: b.x + b.nx * o * (WALL + 16), y: b.y + b.ny * o * (WALL + 16), r: 10, a: Math.atan2(b.ty, b.tx), c: c.side });
    });
    return out;
  })();

  // The road as one path, drawn with several widths on top of each other (wall, grass, white line, asphalt).
  const P2D = typeof Path2D === 'function';
  const road = P2D ? (() => { const p = new Path2D(); T.pts.forEach((q, i) => (i ? p.lineTo(q.x, q.y) : p.moveTo(q.x, q.y))); p.closePath(); return p; })() : null;
  // Kerbs: on both edges of every corner.
  const kerbs = P2D ? (() => {
    const p = new Path2D();
    T.corners.forEach((c) => {
      for (const side of [-1, 1]) {
        for (let m = 0; m <= c.len; m++) {
          const q = T.pts[(c.from + m) % T.N], d = (HALF - 5) * side;
          if (m) p.lineTo(q.x + q.nx * d, q.y + q.ny * d); else p.moveTo(q.x + q.nx * d, q.y + q.ny * d);
        }
      }
    });
    return p;
  })() : null;

  // Skid marks stay on the track for the whole run, painted into a picture of the whole track at half size.
  const MS = 0.5;
  let marks = null, mctx = null;
  function clearMarks() {
    if (typeof document === 'undefined' || !document.createElement) return;
    if (!marks) { marks = document.createElement('canvas'); marks.width = Math.ceil(BOX.w * MS); marks.height = Math.ceil(BOX.h * MS); mctx = marks.getContext('2d'); }
    mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.clearRect(0, 0, marks.width, marks.height);
    mctx.setTransform(MS, 0, 0, MS, -BOX.x * MS, -BOX.y * MS);
    mctx.lineCap = 'round';
  }

  // The ground: a small tile of grass with some texture, repeated.
  let grass = null;
  function grassPattern() {
    if (grass !== null || typeof document === 'undefined' || !document.createElement) return grass;
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), rnd = seeded(7);
    g.fillStyle = '#3d8a3a'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 260; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,40,0,0.10)'; g.fillRect(rnd() * 128, rnd() * 128, 2 + rnd() * 3, 2 + rnd() * 3); }
    grass = ctx.createPattern(c, 'repeat') || '#3d8a3a';
    return grass;
  }

  /* ---------- The game ---------- */
  const game = {
    W, H, color: 'var(--pink)', title: 'Drift King', label: 'Points', quietScore: true,
    intro: 'Slide around the corners for 90 seconds. Long drifts build a combo up to x5.',
    hint: TOUCH
      ? '◀ ▶ steer, hold DRIFT to slide, BRAKE to slow down, 📷 camera. Drift in the corners for double points.'
      : '<kbd>←</kbd><kbd>→</kbd> steer, hold <kbd>Space</kbd> to drift, <kbd>↓</kbd> brake, <kbd>C</kbd> camera. Drift in the corners for double points. <kbd>P</kbd> to pause',
    keys: new Set(),
    fingers: new Map(),
    touchy: TOUCH,

    reset() {
      this.phase = 'menu'; this.keys.clear(); this.fingers.clear();
      const best = store.get('drift') || 0;
      this.pick = clamp(store.get('drift-car') || 0, 0, CARS.length - 1);
      if (best < CARS[this.pick].unlock) this.pick = 0;
      this.menuT = 0; this.t = 0;
      this.view = clamp(store.get('drift-cam') ?? 1, 0, VIEWS.length - 1); // ANGLED until the player picks another.
      this.score = 0; setScore(0);
      this.place(CARS[this.pick]);
      clearMarks();
    },
    stop() { this.keys.clear(); this.fingers.clear(); engineSound(0); },

    // The car on the start line, and everything else back to the start of a run.
    place(spec) {
      const p = T.pts[4];
      this.car = { spec, x: p.x, y: p.y, h: Math.atan2(p.ty, p.tx), vx: 0, vy: 0, w: 0, steer: 0, slide: false,
        seg: 4, half: false, off: false, d: 0, wheel: 0, brake: false, hand: false, beta: 0 };
      this.cam = { x: p.x + p.tx * 30, y: p.y + p.ty * 30, a: VIEWS[this.view || 0].id === 'top' ? -Math.PI / 2 : Math.atan2(p.ty, p.tx), z: 1.3 };
      this.clock = RUN; this.lap = 1; this.score = 0; this.chain = null; this.fx = []; this.toasts = [];
      this.clips = new Set(); this.nClips = 0; this.bestMult = 1; this.bestChain = 0; this.lastMark = null;
      this.flash = 0;
    },
    begin() {
      const best = store.get('drift') || 0, spec = CARS[this.pick];
      if (best < spec.unlock) { sfx.hit(); this.toast('LOCKED: SCORE ' + fmtN(spec.unlock), '#ff6b9a'); return; }
      store.set('drift-car', this.pick);
      this.place(spec); clearMarks();
      this.phase = 'count'; this.count = 3; this.countT = 0;
      sfx.tone(440, 0.12);
    },

    /* ---------- Input ---------- */
    key(e, down) {
      if (e.repeat && down) return;
      if (down) this.keys.add(e.code); else this.keys.delete(e.code);
      if (!down) return;
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'KeyA' || e.code === 'KeyD') this.touchy = false;
      if (e.code === 'KeyC' || e.code === 'KeyV') { this.cycleView(); return; }
      if (this.phase !== 'menu') return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.choose(-1);
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.choose(1);
      else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowUp') this.begin();
    },
    cycleView() {
      this.view = (this.view + 1) % VIEWS.length; store.set('drift-cam', this.view);
      this.toast('VIEW: ' + VIEWS[this.view].name, '#5ce1e6'); sfx.tone(880, 0.05, 'triangle', 0.05);
    },
    choose(d) { this.pick = (this.pick + d + CARS.length) % CARS.length; this.menuT = 0; sfx.tone(660, 0.05, 'triangle', 0.05); },
    // Fingers (and the mouse): in the garage, taps on the arrows and GO; while driving, which buttons are held.
    touch(kind, id, p) {
      if (kind === 'up') { this.fingers.delete(id); return; }
      if (kind === 'down' && this.phase === 'menu' && p.y < 60 && p.x < 200) { this.cycleView(); return; }
      if (kind === 'down' && this.phase !== 'menu' && Math.hypot(p.x - CAM_BTN[0], p.y - CAM_BTN[1]) < CAM_BTN[2] + 12) { this.cycleView(); return; }
      if (kind === 'down' && this.phase === 'menu') {
        if (p.y > 430 && p.y < 540 && p.x < 110) this.choose(-1);
        else if (p.y > 430 && p.y < 540 && p.x > W - 110) this.choose(1);
        else if (p.y > 600) this.begin();
        else if (p.y > 250 && p.y < 560) this.begin();
        return;
      }
      this.fingers.set(id, p);
    },
    buttons() { // Where the touch buttons are (game pixels): [name, x, y, radius].
      return [['left', 70, H - 92, 54], ['right', 186, H - 92, 54], ['drift', W - 82, H - 98, 62], ['brake', W - 186, H - 62, 40]];
    },
    input() {
      const k = this.keys, held = { left: false, right: false, drift: false, brake: false };
      if (this.fingers.size) {
        for (const f of this.fingers.values()) {
          let best = null, bd = 1e9;
          for (const [n, x, y, r] of this.buttons()) { const d = Math.hypot(f.x - x, f.y - y) / (r + 26); if (d < 1 && d < bd) { bd = d; best = n; } }
          if (!best) { // A finger on the open screen: left or right half steers (bottom right corner area excluded above).
            if (f.y > H * 0.55) best = f.x < W / 2 ? (f.x < 128 ? 'left' : 'right') : 'drift';
          }
          if (best) held[best] = true;
        }
      }
      return {
        steer: (k.has('ArrowLeft') || k.has('KeyA') || held.left ? -1 : 0) + (k.has('ArrowRight') || k.has('KeyD') || held.right ? 1 : 0),
        hand: k.has('Space') || k.has('ShiftLeft') || k.has('ShiftRight') || held.drift,
        brake: k.has('ArrowDown') || k.has('KeyS') || held.brake,
        held,
      };
    },

    /* ---------- Update ---------- */
    update(dt) {
      this.t += dt; this.menuT += dt;
      if (this.flash > 0) this.flash -= dt;
      this.toasts.forEach((t) => (t.t += dt)); this.toasts = this.toasts.filter((t) => t.t < 1.6);
      this.updateFx(dt);
      if (this.phase === 'menu') { engineSound(0); return; }
      const inp = this.phase === 'drive' ? this.input() : { steer: 0, hand: false, brake: true, held: {} };
      this.inp = inp;
      if (this.phase === 'count') {
        this.countT += dt;
        if (this.countT >= 0.8) {
          this.countT -= 0.8; this.count--;
          if (this.count > 0) sfx.tone(440, 0.12);
          else { sfx.tone(880, 0.3); this.phase = 'drive'; Arcade.banner('GO!', { style: 'slam', color: '#b8e65c', size: 30, hold: 300 }); }
        }
      }
      this.drive(dt, inp);
      this.follow(dt);
      if (this.phase === 'drive') {
        this.clock -= dt;
        this.score_(dt);
        if (this.clock <= 0) { this.clock = 0; this.finish(); return; }
      }
      const c = this.car, sp = Math.hypot(c.vx, c.vy);
      engineSound(1, clamp(sp / c.spec.vmax, 0, 1), c.slide ? clamp(Math.abs(c.beta) / 0.8, 0, 1) : 0);
    },

    // The car. Its speed is split into along the car (vf) and sideways (vr). The tyres pull vr toward 0, but only up to
    // a limit (grip). Ask for more (steer hard at speed, or pull the handbrake) and they let go: the car slides,
    // with less sideways force (slide) until it straightens up again.
    drive(dt, inp) {
      const c = this.car, s = c.spec;
      c.steer += clamp(inp.steer - c.steer, -7 * dt, 7 * dt);
      c.hand = inp.hand; c.brake = inp.brake;
      let fx = Math.cos(c.h), fy = Math.sin(c.h);
      let vf = c.vx * fx + c.vy * fy, vr = -c.vx * fy + c.vy * fx;
      const speed = Math.hypot(vf, vr);
      c.beta = speed > 30 ? Math.atan2(vr, Math.abs(vf)) : 0; // Sideways angle of the car (+: sliding to its right).
      // Turning. Gripping: the wheel turns the car. Sliding: the car also turns back toward where it is going,
      // so a held slide settles at an angle instead of spinning (unless the handbrake stays on).
      const reach = clamp(speed / 160, 0, 1) * Math.sign(vf || 1);
      let w = c.steer * s.steer * reach;
      if (c.slide) {
        w = c.steer * s.steer * 1.12 * reach + (c.hand ? 1.4 : 4.2) * c.beta;
        if (c.hand) w += c.steer * 1.6;
      } else if (c.hand && speed > 120) w += c.steer * 2.2;
      c.w += (w - c.w) * Math.min(1, (c.slide ? 6 : 12) * dt);
      c.h += c.w * dt;
      fx = Math.cos(c.h); fy = Math.sin(c.h);
      vf = c.vx * fx + c.vy * fy; vr = -c.vx * fy + c.vy * fx;
      // Sideways grip.
      const grip = c.off ? s.grip * 0.55 : s.grip;
      const want = Math.abs(vr) * (1 - Math.exp(-14 * dt)) / dt; // The force it would take to stop the slide now.
      // Sliding: steering into the slide holds a tighter line, steering out of it (counter-steer) lets it run wide.
      const into = clamp(-c.steer * Math.sign(vr), -1, 1);
      let limit = c.slide ? s.slide * (0.85 + 0.3 * into) : grip;
      if (c.hand && speed > 80) limit = s.slide * 0.5;
      if (c.off) limit *= 0.7;
      const force = Math.min(want, limit);
      vr -= Math.sign(vr) * force * dt;
      if (!c.slide && (want > grip * 1.02 || (c.hand && speed > 120 && Math.abs(c.steer) > 0.3))) c.slide = true;
      if (c.slide && !c.hand && Math.abs(vr) < 22) c.slide = false;
      // Along the car: the engine pulls by itself, the brake and handbrake slow it, sliding scrubs speed, grass drags.
      if (c.brake) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 620 * dt);
      else if (vf < s.vmax) vf += s.acc * (1 - Math.max(0, vf) / s.vmax) * dt * (c.hand ? 0.3 : 1);
      if (c.hand) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 140 * dt);
      if (c.slide) vf -= Math.sign(vf) * Math.min(Math.abs(vf), Math.abs(vr) * 0.28 * dt);
      if (c.off) vf *= 1 - 1.4 * dt;
      c.vx = fx * vf - fy * vr; c.vy = fy * vf + fx * vr;
      c.x += c.vx * dt; c.y += c.vy * dt;
      c.wheel += vf * dt;
      this.walls(dt);
      // Smoke and skid marks while sliding.
      if (c.slide && speed > 90) this.skid(dt, Math.abs(c.beta));
      else this.lastMark = null;
    },

    // Where the car is on the track: the nearest track point (looked for near the last one), how far from the centre line,
    // laps, the grass and the wall.
    walls() {
      const c = this.car, N = T.N;
      let best = c.seg, bd = 1e18;
      for (let j = -24; j <= 24; j++) {
        const i = (c.seg + j + N) % N, p = T.pts[i], d = (p.x - c.x) ** 2 + (p.y - c.y) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
      if (bd > 250 * 250) for (let i = 0; i < N; i++) { const p = T.pts[i], d = (p.x - c.x) ** 2 + (p.y - c.y) ** 2; if (d < bd) { bd = d; best = i; } }
      const was = c.seg; c.seg = best;
      // Laps: past the half-way point first, then over the line (point 0).
      if (best > N * 0.45 && best < N * 0.55) c.half = true;
      if (c.half && was > N * 0.8 && best < N * 0.2) { c.half = false; this.lapDone(); }
      const p = T.pts[best];
      const d = (c.x - p.x) * p.nx + (c.y - p.y) * p.ny;
      c.d = d;
      c.off = Math.abs(d) > OFF;
      if (Math.abs(d) > WALL - c.spec.Wd * 0.5) {
        const sd = Math.sign(d), lim = (WALL - c.spec.Wd * 0.5) * sd;
        c.x += p.nx * (lim - d); c.y += p.ny * (lim - d);
        const vn = (c.vx * p.nx + c.vy * p.ny) * sd; // Speed into the wall.
        if (vn > 0) {
          c.vx -= p.nx * sd * vn * 1.35; c.vy -= p.ny * sd * vn * 1.35;
          const keep = vn > 120 ? 0.82 : 0.95;
          c.vx *= keep; c.vy *= keep;
          if (vn > 90) this.crash('WALL!', vn);
        }
      }
    },
    lapDone() {
      if (this.phase !== 'drive') return;
      this.lap++; this.clips.clear();
      this.score += LAP_PTS; setScore(this.score);
      this.toast('LAP ' + this.lap + '  +' + fmtN(LAP_PTS), '#5ce1e6');
      sfx.tone(988, 0.1, 'square', 0.05); setTimeout(() => sfx.tone(1318, 0.14, 'square', 0.05), 90);
    },
    crash(why, hit) {
      const c = this.car;
      if (hit) { shake(Math.min(9, 3 + hit / 60), 260); sfx.tone(110, 0.25, 'sawtooth', 0.07, 50); }
      if (this.chain && this.phase === 'drive') {
        this.toast(why + '  -' + fmtN(this.chain.pts * this.chain.mult), '#ff6b9a');
        this.chain = null; this.flash = 0.35;
      }
      c.w *= 0.5;
    },

    // Drift points and combos.
    score_(dt) {
      const c = this.car, sp = Math.hypot(c.vx, c.vy), ang = Math.abs(c.beta);
      if (ang > SPIN && sp > 80) { this.crash('SPUN OUT'); c.vx *= 0.6; c.vy *= 0.6; c.slide = false; }
      if (c.off && this.chain) this.crash('OFF ROAD');
      const drifting = c.slide && !c.off && sp > DRIFT_SPEED && ang > DRIFT_MIN && ang < SPIN;
      const corner = T.pts[c.seg].corner;
      c.drifting = drifting;
      if (drifting) {
        if (!this.chain) this.chain = { pts: 0, time: 0, mult: 1, grace: GRACE, corner: false };
        const ch = this.chain;
        const deg = Math.min(ang, 1.05) * 180 / Math.PI;
        const rate = Math.pow(sp / 100, 1.3) * deg * 2.2 * (corner ? 2 : 1);
        ch.pts += rate * dt; ch.time += dt; ch.grace = GRACE; ch.corner = !!corner;
        const m = Math.min(5, 1 + Math.floor(ch.time / 2));
        if (m > ch.mult) { ch.mult = m; ch.bump = 0.4; sfx.tone(520 + m * 110, 0.09, 'triangle', 0.06); if (m === 5) Arcade.stat('driftx5'); }
        this.bestMult = Math.max(this.bestMult, ch.mult);
        // The clip marker of this corner.
        if (corner) {
          const k = T.corners[corner - 1];
          if (!this.clips.has(corner) && (c.x - k.x) ** 2 + (c.y - k.y) ** 2 < CLIP_R * CLIP_R) {
            this.clips.add(corner); this.nClips++; ch.pts += CLIP_PTS;
            this.toast('CLIP  +' + fmtN(CLIP_PTS * ch.mult), '#ffd23a');
            sfx.tone(1568, 0.08, 'square', 0.05);
            this.puff(k.x, k.y, '#ffd23a', 10);
          }
        }
      } else if (this.chain) {
        const ch = this.chain;
        ch.corner = false;
        ch.grace -= dt;
        if (ch.grace <= 0) this.bank();
      }
      if (this.chain && this.chain.bump > 0) this.chain.bump -= dt;
    },
    bank() {
      const ch = this.chain; if (!ch) return;
      const add = Math.round(ch.pts) * ch.mult;
      this.chain = null;
      if (add <= 0) return;
      this.score += add; setScore(this.score);
      this.bestChain = Math.max(this.bestChain, add);
      const big = add >= 15000 ? 'INSANE DRIFT' : add >= 7000 ? 'HUGE DRIFT' : add >= 2500 ? 'GREAT DRIFT' : 'DRIFT';
      this.toast(big + '  +' + fmtN(add), add >= 7000 ? '#ffd23a' : '#b8e65c');
      sfx.tone(784, 0.08); setTimeout(() => sfx.tone(1175, 0.12), 70);
      if (this.score >= 10000) Arcade.stat('drift10k');
    },
    finish() {
      this.bank();
      this.phase = 'done'; engineSound(0);
      const r = rankOf(this.score);
      if (r[1] === 'DRIFT KING') Arcade.stat('driftking');
      const nextR = RANKS.find((x) => x[0] > this.score);
      const msg = 'Rank: ' + r[1] + '. ' + fmtN(this.score) + ' points, best combo x' + this.bestMult + ', ' + this.nClips + ' clip' + (this.nClips === 1 ? '' : 's') + ', ' + (this.lap - 1) + ' lap' + (this.lap === 2 ? '' : 's') + '.' +
        (nextR ? ' ' + fmtN(nextR[0]) + ' for ' + nextR[1] + '.' : '');
      const unlocked = CARS.filter((k) => k.unlock > (store.get('drift') || 0) && this.score >= k.unlock).map((k) => k.name);
      const news = unlocked.length ? ' New car' + (unlocked.length > 1 ? 's' : '') + ' unlocked: ' + unlocked.join(', ') + '!' : '';
      over(this.score, msg + news, r[1] === 'DRIFT KING' ? 'DRIFT KING!' : null);
    },
    toast(text, color) { this.toasts = this.toasts.slice(-2); this.toasts.push({ text, color, t: 0 }); },

    /* ---------- Smoke, skid marks ---------- */
    rear() { // The two back wheels.
      const c = this.car, fx = Math.cos(c.h), fy = Math.sin(c.h), b = -c.spec.L * 0.32, s = c.spec.Wd * 0.42;
      return [[c.x + fx * b - fy * s, c.y + fy * b + fx * s], [c.x + fx * b + fy * s, c.y + fy * b - fx * s]];
    },
    skid(dt, ang) {
      const r = this.rear();
      if (mctx && this.lastMark) {
        mctx.strokeStyle = 'rgba(18,18,22,' + clamp(0.12 + ang * 0.35, 0.12, 0.42) + ')'; mctx.lineWidth = 5;
        mctx.beginPath();
        for (let i = 0; i < 2; i++) { mctx.moveTo(this.lastMark[i][0], this.lastMark[i][1]); mctx.lineTo(r[i][0], r[i][1]); }
        mctx.stroke();
      }
      this.lastMark = r;
      if (Math.random() < dt * 40 * clamp(ang * 1.5, 0.3, 1.4)) {
        const w = r[Math.random() < 0.5 ? 0 : 1];
        this.fx.push({ x: w[0], y: w[1], vx: this.car.vx * 0.15 + (Math.random() - 0.5) * 40, vy: this.car.vy * 0.15 + (Math.random() - 0.5) * 40, r: 8, life: 0, max: 0.9 + Math.random() * 0.6, c: null });
      }
    },
    puff(x, y, c, n) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = 60 + Math.random() * 90; this.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 4, life: 0, max: 0.5, c }); } },
    updateFx(dt) {
      for (const f of this.fx) { f.life += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 1 - 1.5 * dt; f.vy *= 1 - 1.5 * dt; f.r += (f.c ? 4 : 26) * dt; }
      this.fx = this.fx.filter((f) => f.life < f.max);
      if (this.fx.length > 160) this.fx.splice(0, this.fx.length - 160);
    },

    // The camera. CHASE and ANGLED turn with the car, aimed between where it points and where it is going, so a drift
    // shows as the car sliding sideways while the road stays steady. The turn is smoothed and capped, so the picture
    // never whips round. OVERHEAD stays still (north up) and only follows the car.
    follow(dt) {
      const c = this.car, cam = this.cam, sp = Math.hypot(c.vx, c.vy), v = VIEWS[this.view];
      let aim = c.h;
      if (v.id === 'top') aim = -Math.PI / 2;
      else if (sp > 40) aim = c.h + clamp(c.beta, -1.2, 1.2) * 0.45;
      const da = wrap(aim - cam.a), turn = clamp(da * 4, -2.4, 2.4) * dt;
      cam.a = wrap(cam.a + (Math.abs(turn) > Math.abs(da) ? da : turn));
      let tx, ty;
      if (v.id === 'top') { tx = c.x + c.vx * 0.3; ty = c.y + c.vy * 0.3; }
      else { const ahead = 30 + sp * (v.id === 'tilt' ? 0.3 : 0.22); tx = c.x + Math.cos(cam.a) * ahead; ty = c.y + Math.sin(cam.a) * ahead; }
      const k = Math.min(1, 8 * dt);
      cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
      const z = (v.id === 'tilt' ? 1.55 : 1.3) - clamp(sp / 600, 0, 1) * (v.id === 'tilt' ? 0.38 : 0.32);
      cam.z += (z - cam.z) * Math.min(1, 1.5 * dt);
    },

    /* ---------- Drawing ---------- */
    draw() {
      if (this.phase === 'menu') { this.drawMenu(); return; }
      const cam = this.cam;
      ctx.save();
      ctx.fillStyle = '#2f6e2d'; ctx.fillRect(0, 0, W, H);
      const v = VIEWS[this.view];
      ctx.translate(W / 2, H * v.y); ctx.scale(cam.z, cam.z * v.sq); ctx.rotate(-cam.a - Math.PI / 2); ctx.translate(-cam.x, -cam.y);
      const R = Math.hypot(W / 2, H * Math.max(v.y, 1 - v.y) / v.sq) / cam.z + 20, vx = cam.x, vy = cam.y;
      const near = (x, y, r) => (x - vx) ** 2 + (y - vy) ** 2 < (R + r) ** 2;
      // Ground.
      ctx.fillStyle = grassPattern() || '#3d8a3a'; ctx.fillRect(vx - R, vy - R, R * 2, R * 2);
      if (road) {
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = WALL * 2 + 30; ctx.stroke(road);
        // Tyre wall: red and white blocks.
        ctx.strokeStyle = '#26262c'; ctx.lineWidth = WALL * 2 + 18; ctx.stroke(road);
        ctx.setLineDash([26, 26]); ctx.strokeStyle = '#e8473a'; ctx.lineWidth = WALL * 2 + 14; ctx.stroke(road);
        ctx.setLineDash([]);
        ctx.strokeStyle = '#4c9a45'; ctx.lineWidth = WALL * 2; ctx.stroke(road); // Grass strip.
        ctx.strokeStyle = '#c9b48a'; ctx.lineWidth = HALF * 2 + 22; ctx.stroke(road); // Sand edge.
        ctx.strokeStyle = '#f4f4f4'; ctx.lineWidth = HALF * 2 + 6; ctx.stroke(road);
        ctx.strokeStyle = '#3c3f48'; ctx.lineWidth = HALF * 2 - 4; ctx.stroke(road);
        ctx.strokeStyle = 'rgba(255,255,255,0.025)'; ctx.lineWidth = HALF; ctx.stroke(road);
        // Kerbs.
        ctx.lineCap = 'butt'; ctx.strokeStyle = '#f4f4f4'; ctx.lineWidth = 12; ctx.stroke(kerbs);
        ctx.setLineDash([16, 16]); ctx.strokeStyle = '#e8473a'; ctx.stroke(kerbs); ctx.setLineDash([]);
      }
      // Start / finish line.
      const s0 = T.pts[0];
      ctx.save(); ctx.translate(s0.x, s0.y); ctx.rotate(Math.atan2(s0.ty, s0.tx));
      for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4'; ctx.fillRect(-10 + j * 10, -HALF + i * 10, 10, 10); }
      ctx.restore();
      if (marks) ctx.drawImage(marks, BOX.x, BOX.y, marks.width / MS, marks.height / MS);
      // Clip markers.
      T.corners.forEach((k, i) => {
        if (!near(k.x, k.y, 30)) return;
        const done = this.clips.has(i + 1);
        const pulse = 0.5 + 0.5 * Math.sin(this.t * 6 + i);
        ctx.fillStyle = done ? 'rgba(184,230,92,0.35)' : 'rgba(255,210,58,' + (0.18 + pulse * 0.2) + ')';
        ctx.beginPath(); ctx.arc(k.x, k.y, CLIP_R, 0, TAU); ctx.fill();
        ctx.fillStyle = done ? '#b8e65c' : '#ffd23a';
        ctx.beginPath(); ctx.moveTo(k.x, k.y - 12); ctx.lineTo(k.x + 9, k.y + 8); ctx.lineTo(k.x - 9, k.y + 8); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(k.x - 6, k.y - 1, 12, 3);
      });
      // Smoke under the cars' height, props after.
      for (const f of this.fx) {
        if (f.c) { ctx.globalAlpha = 1 - f.life / f.max; ctx.fillStyle = f.c; }
        else { ctx.globalAlpha = 0.42 * (1 - f.life / f.max); ctx.fillStyle = '#e9e9ee'; }
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
      drawCar(this.car, this.t);
      for (const o of PROPS) if (near(o.x, o.y, o.r + 40)) drawProp(o, cam.a);
      ctx.restore();
      if (v.id === 'tilt') { // A light haze in the distance, for depth.
        const g = ctx.createLinearGradient(0, 0, 0, H * 0.4);
        g.addColorStop(0, 'rgba(200,220,240,0.5)'); g.addColorStop(1, 'rgba(200,220,240,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H * 0.4);
      }
      this.drawHud();
    },

    drawHud() {
      const c = this.car;
      ctx.save();
      ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      // Flash red after losing a combo.
      if (this.flash > 0) { ctx.fillStyle = 'rgba(255,60,80,' + (this.flash * 0.6) + ')'; ctx.fillRect(0, 0, W, H); }
      // Top bar: time, score, lap.
      ctx.fillStyle = 'rgba(13,10,21,0.6)'; ctx.fillRect(0, 0, W, 46);
      const left = Math.ceil(this.clock);
      ctx.textAlign = 'left'; ctx.font = font(16);
      ctx.fillStyle = left <= 10 && this.phase === 'drive' && (this.t % 0.5 < 0.25) ? '#ff6b9a' : '#f4ecdc';
      ctx.fillText(Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'), 12, 24);
      ctx.textAlign = 'center'; ctx.fillStyle = '#ffd23a'; ctx.font = font(16); ctx.fillText(fmtN(this.score), W / 2, 24);
      ctx.textAlign = 'right'; ctx.fillStyle = '#5ce1e6'; ctx.font = font(11); ctx.fillText('LAP ' + this.lap, W - 12, 24);
      this.drawMap();
      // The open combo.
      const ch = this.chain;
      if (ch) {
        const bump = ch.bump > 0 ? 1 + ch.bump * 0.6 : 1;
        ctx.textAlign = 'center'; ctx.strokeStyle = '#0d0a15'; ctx.lineWidth = 5;
        ctx.font = font(22);
        const txt = '+' + fmtN(ch.pts);
        ctx.strokeText(txt, W / 2, 86); ctx.fillStyle = '#f4ecdc'; ctx.fillText(txt, W / 2, 86);
        ctx.save(); ctx.translate(W / 2, 122); ctx.scale(bump, bump);
        ctx.font = font(20); const mc = ['#f4ecdc', '#5ce1e6', '#b8e65c', '#ffb347', '#ff6b9a'][ch.mult - 1];
        ctx.strokeText('x' + ch.mult, 0, 0); ctx.fillStyle = mc; ctx.fillText('x' + ch.mult, 0, 0);
        ctx.restore();
        // How long until the combo is banked, and progress to the next multiplier.
        const bw = 150;
        ctx.fillStyle = 'rgba(13,10,21,0.6)'; ctx.fillRect(W / 2 - bw / 2, 146, bw, 6);
        ctx.fillStyle = c.drifting ? '#b8e65c' : '#ffb347';
        const f = c.drifting ? (ch.mult >= 5 ? 1 : (ch.time % 2) / 2) : ch.grace / GRACE;
        ctx.fillRect(W / 2 - bw / 2, 146, bw * f, 6);
        if (ch.corner) { ctx.font = font(10); ctx.fillStyle = '#ff6b9a'; ctx.strokeText('CORNER x2', W / 2, 168); ctx.fillText('CORNER x2', W / 2, 168); }
        if (c.drifting) { ctx.font = font(10); ctx.fillStyle = '#a39abb'; const d = Math.round(Math.abs(c.beta) * 180 / Math.PI) + '°'; ctx.strokeText(d, W / 2, ch.corner ? 186 : 168); ctx.fillText(d, W / 2, ch.corner ? 186 : 168); }
      }
      // Toasts.
      ctx.textAlign = 'center';
      this.toasts.forEach((t, i) => {
        const y = 230 + (this.toasts.length - 1 - i) * -26, a = t.t < 1.2 ? 1 : 1 - (t.t - 1.2) / 0.4, s = t.t < 0.12 ? 0.6 + t.t / 0.12 * 0.4 : 1;
        ctx.globalAlpha = Math.max(0, a);
        ctx.save(); ctx.translate(W / 2, y - t.t * 14); ctx.scale(s, s);
        ctx.font = font(13); ctx.strokeStyle = '#0d0a15'; ctx.lineWidth = 5; ctx.strokeText(t.text, 0, 0); ctx.fillStyle = t.color; ctx.fillText(t.text, 0, 0);
        ctx.restore();
      });
      ctx.globalAlpha = 1;
      // Countdown.
      if (this.phase === 'count') {
        ctx.font = font(64); ctx.textAlign = 'center'; ctx.strokeStyle = '#0d0a15'; ctx.lineWidth = 8;
        const s = 1.4 - this.countT * 0.5;
        ctx.save(); ctx.translate(W / 2, H * 0.36); ctx.scale(s, s);
        ctx.strokeText(String(this.count), 0, 0); ctx.fillStyle = '#ffd23a'; ctx.fillText(String(this.count), 0, 0);
        ctx.restore();
        ctx.font = font(10); ctx.fillStyle = '#f4ecdc'; ctx.strokeText(TOUCH && this.touchy ? 'HOLD DRIFT IN THE CORNERS' : 'HOLD SPACE IN THE CORNERS', W / 2, H * 0.36 + 70); ctx.fillText(TOUCH && this.touchy ? 'HOLD DRIFT IN THE CORNERS' : 'HOLD SPACE IN THE CORNERS', W / 2, H * 0.36 + 70);
      }
      // Speed.
      const kmh = Math.round(Math.hypot(c.vx, c.vy) * 0.5);
      ctx.textAlign = 'center'; ctx.font = font(10); ctx.fillStyle = 'rgba(244,236,220,0.75)';
      ctx.fillText(kmh + ' KM/H', W / 2, this.touchy ? H - 22 : H - 20);
      if (this.touchy) {
        this.drawButtons();
        const [bx, by, br] = CAM_BTN;
        ctx.fillStyle = 'rgba(13,10,21,0.45)'; ctx.strokeStyle = 'rgba(92,225,230,0.8)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill(); ctx.stroke();
        // A little camera.
        ctx.fillStyle = '#5ce1e6'; roundRect(bx - 11, by - 7, 22, 14, 3); ctx.fill(); ctx.fillRect(bx - 4, by - 10, 8, 4);
        ctx.fillStyle = '#0d0a15'; ctx.beginPath(); ctx.arc(bx, by, 4.5, 0, TAU); ctx.fill();
      }
      ctx.restore();
    },
    drawButtons() {
      const held = (this.inp && this.inp.held) || {};
      for (const [n, x, y, r] of this.buttons()) {
        const on = held[n];
        ctx.fillStyle = on ? 'rgba(255,255,255,0.38)' : 'rgba(13,10,21,0.38)';
        ctx.strokeStyle = n === 'drift' ? '#ff6b9a' : 'rgba(244,236,220,0.6)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f4ecdc'; ctx.textAlign = 'center';
        if (n === 'left' || n === 'right') {
          const d = n === 'left' ? -1 : 1;
          ctx.beginPath(); ctx.moveTo(x + d * 18, y); ctx.lineTo(x - d * 12, y - 20); ctx.lineTo(x - d * 12, y + 20); ctx.closePath(); ctx.fill();
        } else { ctx.font = font(n === 'drift' ? 12 : 9); ctx.fillText(n.toUpperCase(), x, y + 1); }
      }
    },
    // A small map of the track in the top-right corner.
    drawMap() {
      const s = 0.042, ox = W - 12 - BOX.w * s, oy = 54;
      ctx.save();
      ctx.fillStyle = 'rgba(13,10,21,0.45)'; ctx.fillRect(ox - 4, oy - 4, BOX.w * s + 8, BOX.h * s + 8);
      ctx.translate(ox - BOX.x * s, oy - BOX.y * s); ctx.scale(s, s);
      if (road) { ctx.strokeStyle = 'rgba(244,236,220,0.75)'; ctx.lineWidth = 60; ctx.lineJoin = 'round'; ctx.stroke(road); }
      ctx.fillStyle = '#ff5d8f'; ctx.beginPath(); ctx.arc(this.car.x, this.car.y, 90, 0, TAU); ctx.fill();
      ctx.restore();
    },

    drawMenu() {
      const best = store.get('drift') || 0, spec = CARS[this.pick], locked = best < spec.unlock;
      // A dark garage floor with a turntable.
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#1a1330'); g.addColorStop(1, '#0d0a15');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,93,143,0.12)'; ctx.lineWidth = 2;
      for (let i = -10; i < 20; i++) { ctx.beginPath(); ctx.moveTo(i * 48 + (this.t * 20) % 48, 240); ctx.lineTo(i * 48 - 200 + (this.t * 20) % 48, H); ctx.stroke(); }
      ctx.restore();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      // Title with a crown.
      ctx.font = font(34); ctx.strokeStyle = '#0d0a15'; ctx.lineWidth = 8;
      ctx.save(); ctx.translate(W / 2, 112); ctx.rotate(-0.05);
      ctx.strokeText('DRIFT', 0, -22); ctx.fillStyle = '#ff5d8f'; ctx.fillText('DRIFT', 0, -22);
      ctx.strokeText('KING', 0, 22); ctx.fillStyle = '#ffd23a'; ctx.fillText('KING', 0, 22);
      ctx.restore();
      drawCrown(W / 2 + 4, 44, 1.1);
      ctx.font = font(9); ctx.fillStyle = '#a39abb';
      ctx.fillText('90 SECONDS. SLIDE THE CORNERS.', W / 2, 182);
      ctx.fillText('BEST ' + fmtN(best) + '  ·  ' + rankOf(best)[1], W / 2, 204);
      // The turntable.
      ctx.save(); ctx.translate(W / 2, 400);
      ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.beginPath(); ctx.ellipse(0, 0, 150, 150, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,93,143,0.4)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, 0, 150, 150, 0, 0, TAU); ctx.stroke();
      ctx.scale(2.2, 2.2);
      const fake = { x: 0, y: 0, h: -Math.PI / 2 + Math.sin(this.t * 0.9) * 0.6 + this.t * 0.4, spec, steer: Math.sin(this.t * 1.3), brake: false, slide: false };
      ctx.globalAlpha = locked ? 0.35 : 1;
      drawCar(fake, this.t);
      ctx.globalAlpha = 1;
      ctx.restore();
      if (locked) { ctx.font = font(30); ctx.fillStyle = '#f4ecdc'; ctx.fillText('🔒', W / 2, 400); }
      // The camera view (tap or C to change).
      ctx.save(); ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(92,225,230,0.15)'; roundRect(12, 14, 172, 30, 8); ctx.fill();
      ctx.font = font(8); ctx.fillStyle = '#5ce1e6'; ctx.fillText((this.touchy ? 'VIEW: ' : 'C  VIEW: ') + VIEWS[this.view].name, 24, 30);
      ctx.restore();
      ctx.font = font(8); ctx.fillStyle = '#a39abb'; ctx.fillText((this.pick + 1) + ' / ' + CARS.length, W / 2, 530);
      // Arrows.
      ctx.fillStyle = '#f4ecdc';
      for (const d of [-1, 1]) {
        const x = d < 0 ? 50 : W - 50;
        ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.beginPath(); ctx.arc(x, 485, 32, 0, TAU); ctx.fill();
        ctx.fillStyle = '#f4ecdc'; ctx.beginPath(); ctx.moveTo(x + d * 12, 485); ctx.lineTo(x - d * 8, 471); ctx.lineTo(x - d * 8, 499); ctx.closePath(); ctx.fill();
      }
      // Name and stats.
      ctx.font = font(18); ctx.fillStyle = locked ? '#a39abb' : spec.body; ctx.fillText(spec.name, W / 2, 568);
      ctx.font = font(8); ctx.fillStyle = '#a39abb';
      ctx.fillText(locked ? 'UNLOCKS AT A BEST OF ' + fmtN(spec.unlock) : spec.about.toUpperCase(), W / 2, 592);
      ['SPEED', 'GRIP', 'DRIFT'].forEach((lab, i) => {
        const y = 616 + i * 16;
        ctx.textAlign = 'right'; ctx.fillStyle = '#a39abb'; ctx.fillText(lab, W / 2 - 40, y);
        for (let j = 0; j < 5; j++) { ctx.fillStyle = j < spec.stats[i] ? '#ff5d8f' : 'rgba(255,255,255,0.12)'; ctx.fillRect(W / 2 - 30 + j * 22, y - 5, 18, 10); }
      });
      ctx.textAlign = 'center';
      // GO.
      const pulse = 1 + Math.sin(this.t * 5) * 0.04;
      ctx.save(); ctx.translate(W / 2, 686); ctx.scale(pulse, pulse);
      ctx.fillStyle = locked ? '#3a3450' : '#ff5d8f'; roundRect(-110, -20, 220, 40, 10); ctx.fill();
      ctx.font = font(14); ctx.fillStyle = locked ? '#a39abb' : '#0d0a15'; ctx.fillText(locked ? 'LOCKED' : (this.touchy ? 'TAP TO DRIVE' : 'SPACE TO DRIVE'), 0, 1);
      ctx.restore();
      this.toasts.forEach((t) => { ctx.font = font(10); ctx.fillStyle = t.color; ctx.fillText(t.text, W / 2, 232); });
    },
  };

  /* ---------- Drawing helpers ---------- */
  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function drawCrown(x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = '#ffd23a'; ctx.strokeStyle = '#0d0a15'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-26, 14); ctx.lineTo(-30, -12); ctx.lineTo(-14, 0); ctx.lineTo(0, -18); ctx.lineTo(14, 0); ctx.lineTo(30, -12); ctx.lineTo(26, 14); ctx.closePath();
    ctx.stroke(); ctx.fill();
    ctx.fillStyle = '#ff5d8f'; ctx.beginPath(); ctx.arc(0, 4, 4, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // A car seen from above, pointing along h. Front wheels turn with the steering.
  // The outline of a car's body: a rounded box, or a wedge (narrow nose) for the supercar.
  function bodyPath(s, x, y, L, Wd, r) {
    if (s.shape !== 'wedge') { roundRect(x, y, L, Wd, r); return; }
    const n = Wd * 0.2;
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + L - r * 1.5, y + n); ctx.quadraticCurveTo(x + L, y + n, x + L, y + n + r);
    ctx.lineTo(x + L, y + Wd - n - r); ctx.quadraticCurveTo(x + L, y + Wd - n, x + L - r * 1.5, y + Wd - n); ctx.lineTo(x + r, y + Wd);
    ctx.quadraticCurveTo(x, y + Wd, x, y + Wd - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  // A car seen from above, pointing along h. Front wheels turn with the steering.
  function drawCar(c, t) {
    const s = c.spec, L = s.L, Wd = s.Wd, van = s.shape === 'van';
    ctx.save(); ctx.translate(c.x, c.y);
    ctx.rotate(c.h);
    // Neon under the car, then the shadow.
    if (s.glow) { ctx.fillStyle = s.glow; ctx.globalAlpha *= 0.35; ctx.beginPath(); ctx.ellipse(0, 0, L * 0.68, Wd * 0.85, 0, 0, TAU); ctx.fill(); ctx.globalAlpha /= 0.35; }
    ctx.fillStyle = 'rgba(0,0,0,0.32)'; bodyPath(s, -L / 2 + 3, -Wd / 2 + 4, L, Wd, 6); ctx.fill();
    // Wheels.
    ctx.fillStyle = '#121216';
    const wl = L * 0.2, ww = 5;
    for (const [ax, turn] of [[L * (van ? 0.34 : 0.3), true], [-L * 0.3, false]]) {
      for (const sd of [-1, 1]) {
        ctx.save(); ctx.translate(ax, sd * (Wd / 2 - 1 - (turn && s.shape === 'wedge' ? Wd * 0.12 : 0))); if (turn) ctx.rotate((c.steer || 0) * 0.45);
        ctx.fillRect(-wl / 2, -ww / 2, wl, ww); ctx.restore();
      }
    }
    // Body.
    ctx.fillStyle = s.dark; bodyPath(s, -L / 2, -Wd / 2, L, Wd, van ? 4 : 6); ctx.fill();
    ctx.fillStyle = s.body; bodyPath(s, -L / 2 + 1, -Wd / 2 + 2, L - 2, Wd - 4, van ? 3 : 5); ctx.fill();
    if (s.hood) { // Bonnet and boot in another colour.
      ctx.fillStyle = s.hood;
      ctx.save(); bodyPath(s, -L / 2 + 1, -Wd / 2 + 2, L - 2, Wd - 4, 5); ctx.clip();
      ctx.fillRect(L * 0.22, -Wd / 2, L * 0.3, Wd); ctx.fillRect(-L / 2, -Wd / 2, L * 0.17, Wd);
      ctx.restore();
    }
    if (s.stripes) { ctx.fillStyle = s.trim; ctx.fillRect(-L / 2 + 1, -3.5, L - 2, 2.5); ctx.fillRect(-L / 2 + 1, 1, L - 2, 2.5); }
    if (van) {
      // A tall roof over most of the van, a windscreen at the front and a sign on top.
      ctx.fillStyle = '#1d2a3c'; ctx.fillRect(L * 0.22, -Wd / 2 + 3, L * 0.09, Wd - 6);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-L / 2 + 3, -Wd / 2 + 3.5, L * 0.7, Wd - 7);
      ctx.fillStyle = s.trim; ctx.fillRect(-L / 2 + 3, -Wd / 2 + 3.5, L * 0.7, 2); ctx.fillRect(-L / 2 + 3, Wd / 2 - 5.5, L * 0.7, 2);
      ctx.save(); ctx.translate(-L * 0.12, 0); ctx.rotate(Math.PI / 2);
      ctx.fillStyle = s.trim; roundRect(-10, -5, 20, 10, 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 6px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s.sign || '', 0, 0.5);
      ctx.restore();
    } else {
      // Windows and roof.
      const wed = s.shape === 'wedge';
      ctx.fillStyle = '#1d2a3c';
      const f0 = wed ? 0.12 : 0.2, f1 = wed ? -0.02 : 0.05;
      ctx.beginPath(); ctx.moveTo(L * f0, -Wd / 2 + 4.5); ctx.lineTo(L * f1, -Wd / 2 + 4.5); ctx.lineTo(L * f1, Wd / 2 - 4.5); ctx.lineTo(L * f0, Wd / 2 - 4.5); ctx.closePath(); ctx.fill();
      ctx.fillRect(-L * 0.28, -Wd / 2 + 4.5, L * 0.08, Wd - 9);
      ctx.fillStyle = s.stripes ? s.body : s.hood && !wed ? s.body : s.dark; ctx.fillRect(-L * 0.2, -Wd / 2 + 4, L * (wed ? 0.18 : 0.25), Wd - 8);
      if (s.stripes) { ctx.fillStyle = s.trim; ctx.fillRect(-L * 0.2, -3.5, L * 0.25, 2.5); ctx.fillRect(-L * 0.2, 1, L * 0.25, 2.5); }
      if (wed) { ctx.fillStyle = s.trim; ctx.fillRect(L * 0.2, -1, L * 0.26, 2); ctx.fillRect(-L / 2 + 2, -Wd / 2 + 3, 3, Wd - 6); }
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(L * (f1 + 0.03), -Wd / 2 + 5, L * 0.08, 3);
    }
    // Spoiler.
    if (s.spoiler) { ctx.fillStyle = s.trim === '#16161a' ? '#16161a' : s.trim; ctx.fillRect(-L / 2 - 1, -Wd / 2 + 1, 4, Wd - 2); }
    // Lights.
    const ly = s.shape === 'wedge' ? Wd * 0.2 : 0;
    ctx.fillStyle = '#fff6c8'; ctx.fillRect(L / 2 - 3, -Wd / 2 + 2.5 + ly, 3, 4); ctx.fillRect(L / 2 - 3, Wd / 2 - 6.5 - ly, 3, 4);
    ctx.fillStyle = c.brake || c.hand ? '#ff2a3a' : '#a0141e'; ctx.fillRect(-L / 2, -Wd / 2 + 2.5, 2.5, 4); ctx.fillRect(-L / 2, Wd / 2 - 6.5, 2.5, 4);
    if (c.brake || c.hand) { ctx.fillStyle = 'rgba(255,40,60,0.25)'; ctx.beginPath(); ctx.arc(-L / 2 - 4, 0, 10, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  // Things beside the track. Trees are drawn as round tops; a little shadow toward the bottom right of the world.
  function drawProp(o, camA) {
    const x = o.x, y = o.y, r = o.r;
    switch (o.kind) {
      case 'tree':
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(x + 8, y + 8, r, 0, TAU); ctx.fill();
        ctx.fillStyle = o.c < 0.5 ? '#2a6b2e' : '#1f5a2a'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        ctx.fillStyle = o.c < 0.5 ? '#3d8b3c' : '#2f7a35'; ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.65, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.beginPath(); ctx.arc(x - r * 0.4, y - r * 0.4, r * 0.3, 0, TAU); ctx.fill();
        break;
      case 'bush':
        ctx.fillStyle = '#356f2f'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        ctx.fillStyle = '#4f9440'; ctx.beginPath(); ctx.arc(x - 3, y - 3, r * 0.6, 0, TAU); ctx.fill();
        break;
      case 'tyres':
        for (const [dx, dy] of [[-9, -9], [9, -9], [0, 7]]) {
          ctx.fillStyle = '#18181c'; ctx.beginPath(); ctx.arc(x + dx, y + dy, 10, 0, TAU); ctx.fill();
          ctx.fillStyle = '#3a3a42'; ctx.beginPath(); ctx.arc(x + dx, y + dy, 4, 0, TAU); ctx.fill();
        }
        break;
      case 'box': { // A shipping container.
        ctx.save(); ctx.translate(x, y); ctx.rotate(o.a);
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(-30 + 6, -12 + 6, 60, 24);
        const col = ['#c2412b', '#2f6fb0', '#d8a12a', '#3a8a5a'][Math.floor(o.c * 4)];
        ctx.fillStyle = col; ctx.fillRect(-30, -12, 60, 24);
        ctx.fillStyle = 'rgba(0,0,0,0.18)'; for (let i = -26; i < 30; i += 6) ctx.fillRect(i, -12, 2, 24);
        ctx.restore();
        break;
      }
      case 'pole':
        ctx.fillStyle = 'rgba(255,240,180,0.10)'; ctx.beginPath(); ctx.arc(x, y, 60, 0, TAU); ctx.fill();
        ctx.fillStyle = '#9aa0aa'; ctx.beginPath(); ctx.arc(x, y, 6, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff6c8'; ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill();
        break;
      case 'chev': { // A red and white arrow board pointing the way the corner turns. Turned to face the camera.
        ctx.save(); ctx.translate(x, y); ctx.rotate(camA + Math.PI / 2);
        ctx.fillStyle = '#f4f4f4'; ctx.fillRect(-26, -12, 52, 24);
        ctx.fillStyle = '#e8473a';
        // Which way it points on screen: the corner turns to the car's right (+) or left (-).
        const d = o.c > 0 ? 1 : -1;
        for (const k of [-14, 0, 14]) { ctx.beginPath(); ctx.moveTo(k - d * 5, -9); ctx.lineTo(k + d * 5, 0); ctx.lineTo(k - d * 5, 9); ctx.lineTo(k - d * 1, 9); ctx.lineTo(k + d * 9 - d * 5 + d * 1, 0); ctx.lineTo(k - d * 1, -9); ctx.closePath(); ctx.fill(); }
        ctx.restore();
        break;
      }
    }
  }

  /* ---------- Sound ----------
     The engine (two oscillators through a filter, pitched by speed) and tyre squeal (filtered noise while sliding).
     Silent whenever the game isn't being played. */
  let eng = null;
  function engineSound(level, rev = 0, squeal = 0) {
    if (!sfx.ac || !sfx.on || !level) { if (eng) { eng.g.gain.setTargetAtTime(0, eng.ac.currentTime, 0.05); eng.sg.gain.setTargetAtTime(0, eng.ac.currentTime, 0.05); } return; }
    if (!eng) {
      try {
        const ac = sfx.ac, g = ac.createGain(), f = ac.createBiquadFilter(), a = ac.createOscillator(), b = ac.createOscillator();
        a.type = 'sawtooth'; b.type = 'square'; f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = 0;
        a.connect(f); b.connect(f); f.connect(g); g.connect(ac.destination); a.start(); b.start();
        const len = ac.sampleRate, buf = ac.createBuffer(1, len, ac.sampleRate), data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        const n = ac.createBufferSource(); n.buffer = buf; n.loop = true;
        const nf = ac.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 2400; nf.Q.value = 3;
        const sg = ac.createGain(); sg.gain.value = 0;
        n.connect(nf); nf.connect(sg); sg.connect(ac.destination); n.start();
        eng = { ac, g, f, a, b, sg, nf };
      } catch (e) { return; }
    }
    const t = eng.ac.currentTime, gear = Math.min(3, Math.floor(rev * 4)), r = rev * 4 - gear;
    const hz = 60 + (0.35 + r * 0.65) * 120 + gear * 22;
    eng.a.frequency.setTargetAtTime(hz, t, 0.04); eng.b.frequency.setTargetAtTime(hz / 2, t, 0.04);
    eng.f.frequency.setTargetAtTime(500 + rev * 1400, t, 0.05);
    eng.g.gain.setTargetAtTime(0.016 * level, t, 0.05);
    eng.sg.gain.setTargetAtTime(0.05 * squeal, t, 0.04);
    eng.nf.frequency.setTargetAtTime(1900 + squeal * 900, t, 0.05);
  }
  if (typeof setInterval === 'function' && !window.DK_NO_DOM) setInterval(() => { const c = Arcade.current(); if (eng && (!Arcade.playing() || !c || c.id !== 'drift')) engineSound(0); }, 250);

  /* ---------- Fingers and the mouse ---------- */
  const cv = typeof document !== 'undefined' && typeof document.getElementById === 'function' && document.getElementById('cv');
  if (cv && !window.DK_NO_DOM) {
    const mine = () => { const c = Arcade.current(); return c && c.id === 'drift' && Arcade.playing(); };
    const toGame = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; };
    cv.addEventListener('pointerdown', (e) => { if (!mine()) return; if (e.pointerType === 'touch') game.touchy = true; game.touch('down', e.pointerId, toGame(e)); });
    cv.addEventListener('pointermove', (e) => { if (mine() && game.fingers.has(e.pointerId)) game.touch('move', e.pointerId, toGame(e)); });
    const up = (e) => game.touch('up', e.pointerId);
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  }

  // For tests: ?dktest puts the game on window.DK.
  game._t = { T, CARS, RANKS, PROPS };
  if (typeof location !== 'undefined' && /[?&]dktest/.test(location.search)) window.DK = game;
  Arcade.register('drift', game);
})();
