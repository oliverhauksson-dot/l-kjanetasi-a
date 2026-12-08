/* Drift King. Loaded on demand by js/arcade.js the first time the game is opened.
   A 3D drift game: slide your car sideways around the corners of a closed circuit and score drift points.
   The game itself (physics, scoring) works on a flat 2D track; three.js draws it in 3D, with a camera that turns
   with the car so the road ahead is always up the screen (made for a phone held upright).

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
  // Camera views (C or the camera button switches): CHASE is low behind the car, HIGH is higher up behind it (more road
  // ahead), TOP DOWN looks straight down and never turns (north is always up). d, h: metres behind and above the car in 3D;
  // look: metres ahead of the car it looks at. y, sq: where the car sits and how squashed the picture is in the flat drawing.
  const VIEWS = [{ id: 'chase', name: 'CHASE', y: 0.56, sq: 1, d: 7.5, h: 3.1, look: 7 }, { id: 'high', name: 'HIGH', y: 0.6, sq: 0.58, d: 12, h: 8.5, look: 5 },
    { id: 'top', name: 'TOP DOWN', y: 0.5, sq: 1 }];
  const CAM_BTN = [36, 82, 24]; // The VIEW button on a touch screen: x, y, radius.
  const TOUCH = typeof matchMedia === 'function' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);
  const fmtN = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const wrap = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };

  // The cars. vmax: top speed. acc: how hard it speeds up. grip: the most sideways force before the tyres let go.
  // slide: the sideways force while sliding (lower = longer, wider drifts). steer: how fast it turns (radians a second).
  // unlock: the best score that opens it.
  // Looks: model, the 3D body (SHAPES below); shape 'car' (default), 'van' or 'wedge' in the flat drawing. hood: a second
  // colour on the bonnet (and the roof with roof: true). stripes / spoiler / glow (a neon light under the car) / sign (on the roof).
  const CARS = [
    { name: 'HORNET', model: 'hatch', about: 'Small and nimble. Easy to hold a slide.', body: '#ffcf3a', dark: '#c79312', trim: '#1b1b22', L: 50, Wd: 26,
      vmax: 470, acc: 430, grip: 980, slide: 760, steer: 3.7, unlock: 0, stats: [2, 4, 3] },
    { name: 'KITSUNE', model: 'hatch', about: 'A quick little hatch. Grips hard.', body: '#ff8a2a', dark: '#b85a12', trim: '#1b1b22', hood: '#1b1b22', L: 50, Wd: 27,
      vmax: 495, acc: 450, grip: 1020, slide: 780, steer: 3.8, unlock: 0, stats: [3, 5, 2] },
    { name: 'PIZZA VAN', model: 'van', about: 'Hot pizza, delivered sideways.', body: '#f4f1e8', dark: '#b9b3a2', trim: '#e8473a', shape: 'van', sign: 'PIZZA', L: 60, Wd: 30,
      vmax: 470, acc: 400, grip: 920, slide: 720, steer: 3.5, unlock: 5000, stats: [1, 3, 4] },
    { name: 'SAKURA', model: 'coupe', about: 'A balanced coupe. Faster, longer drifts.', body: '#ff5d8f', dark: '#b8325e', trim: '#f4ecdc', L: 56, Wd: 28, spoiler: true,
      vmax: 530, acc: 420, grip: 960, slide: 700, steer: 3.6, unlock: 10000, stats: [3, 3, 4] },
    { name: 'GHOST', model: 'coupe', roof: true, about: 'Black and white street racer. Smooth slides.', body: '#f4f4f4', dark: '#a9adb6', trim: '#16161a', hood: '#16161a', L: 56, Wd: 28, spoiler: true,
      vmax: 550, acc: 430, grip: 970, slide: 690, steer: 3.65, unlock: 20000, stats: [4, 3, 4] },
    { name: 'THUNDER', model: 'muscle', about: 'Big V8 muscle. Huge angles, huge points.', body: '#3a7bff', dark: '#1f4bb0', trim: '#f4f4f4', L: 62, Wd: 30, stripes: true,
      vmax: 590, acc: 450, grip: 940, slide: 640, steer: 3.5, unlock: 35000, stats: [4, 2, 5] },
    { name: 'NOVA', model: 'wedge', about: 'Purple supercar with neon lights. The king car.', body: '#9b5cff', dark: '#5a2fb0', trim: '#5ce1e6', shape: 'wedge', glow: '#5ce1e6', L: 60, Wd: 29,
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
      this.menuT = 0; this.t = 0; clearSkids3D(); this.snapCam = true;
      this.view = clamp(store.get('drift-view') ?? 0, 0, VIEWS.length - 1); // CHASE until the player picks another.
      this.tod = clamp(store.get('drift-time') ?? 0, 0, TIMES.length - 1); // Time of day: DAY until the player picks another.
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
      this.flash = 0; this.goT = 9; this.scoreBump = 0; this.doneT = 0; this.result = null;
      this.best = store.get('drift') || 0; this.beatBest = this.best <= 0;
    },
    begin() {
      const best = store.get('drift') || 0, spec = CARS[this.pick];
      if (best < spec.unlock) { sfx.hit(); this.toast('LOCKED: SCORE ' + fmtN(spec.unlock), '#ff6b9a'); return; }
      store.set('drift-car', this.pick);
      this.place(spec); clearMarks(); clearSkids3D(); this.snapCam = true;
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
      if (e.code === 'KeyT' && this.phase === 'menu') { this.cycleTime(); return; }
      if (this.phase !== 'menu') return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.choose(-1);
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.choose(1);
      else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowUp') this.begin();
    },
    cycleView() {
      this.view = (this.view + 1) % VIEWS.length; store.set('drift-view', this.view);
      this.toast('VIEW: ' + VIEWS[this.view].name, '#5ce1e6'); sfx.tone(880, 0.05, 'triangle', 0.05);
    },
    cycleTime() {
      this.tod = (this.tod + 1) % TIMES.length; store.set('drift-time', this.tod);
      sfx.tone(740, 0.05, 'triangle', 0.05);
    },
    choose(d) { this.pick = (this.pick + d + CARS.length) % CARS.length; this.menuT = 0; sfx.tone(660, 0.05, 'triangle', 0.05); },
    // Fingers (and the mouse): in the garage, taps on the arrows and GO; while driving, which buttons are held.
    touch(kind, id, p) {
      if (kind === 'up') { this.fingers.delete(id); return; }
      if (kind === 'down' && this.phase === 'menu' && p.y < 60 && p.x < 200) { this.cycleView(); return; }
      if (kind === 'down' && this.phase === 'menu' && p.y < 60 && p.x > W - 200) { this.cycleTime(); return; }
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
      this.t += dt; this.menuT += dt; this.goT += dt;
      if (this.flash > 0) this.flash -= dt;
      if (this.scoreBump > 0) this.scoreBump -= dt;
      this.toasts.forEach((t) => (t.t += dt)); this.toasts = this.toasts.filter((t) => t.t < 1.6);
      this.updateFx(dt);
      if (this.phase === 'menu') { engineSound(0); return; }
      const inp = this.phase === 'drive' ? this.input() : { steer: 0, hand: false, brake: true, held: {} };
      this.inp = inp;
      if (this.phase === 'done') { // The car rolls to a stop under the results, then the arcade's Game Over screen.
        this.doneT += dt; this.drive(dt, inp); this.follow(dt);
        if (this.doneT >= 3 && !this.result.sent) { this.result.sent = true; over(this.score, this.result.msg, this.result.title); }
        return;
      }
      if (this.phase === 'count') {
        this.countT += dt;
        if (this.countT >= 0.8) {
          this.countT -= 0.8; this.count--;
          if (this.count > 0) sfx.tone(440, 0.12);
          else { sfx.tone(880, 0.3); this.phase = 'drive'; this.goT = 0; }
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
      this.addScore(LAP_PTS);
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
      this.addScore(add);
      this.bestChain = Math.max(this.bestChain, add);
      const big = add >= 15000 ? 'INSANE DRIFT' : add >= 7000 ? 'HUGE DRIFT' : add >= 2500 ? 'GREAT DRIFT' : 'DRIFT';
      this.toast(big + '  +' + fmtN(add), add >= 7000 ? '#ffd23a' : '#b8e65c');
      sfx.tone(784, 0.08); setTimeout(() => sfx.tone(1175, 0.12), 70);
      if (this.score >= 10000) Arcade.stat('drift10k');
    },
    addScore(n) {
      this.score += n; setScore(this.score); this.scoreBump = 0.3;
      if (!this.beatBest && this.score > this.best) { this.beatBest = true; this.toast('NEW BEST!', '#ffd23a'); sfx.tone(1318, 0.15, 'triangle', 0.06); }
    },
    finish() {
      this.bank();
      this.phase = 'done'; this.doneT = 0; this.chain = null; engineSound(0);
      const r = rankOf(this.score);
      if (r[1] === 'DRIFT KING') Arcade.stat('driftking');
      const nextR = RANKS.find((x) => x[0] > this.score);
      const msg = 'Rank: ' + r[1] + '. ' + fmtN(this.score) + ' points, best combo x' + this.bestMult + ', ' + this.nClips + ' clip' + (this.nClips === 1 ? '' : 's') + ', ' + (this.lap - 1) + ' lap' + (this.lap === 2 ? '' : 's') + '.' +
        (nextR ? ' ' + fmtN(nextR[0]) + ' for ' + nextR[1] + '.' : '');
      const unlocked = CARS.filter((k) => k.unlock > (store.get('drift') || 0) && this.score >= k.unlock).map((k) => k.name);
      const news = unlocked.length ? ' New car' + (unlocked.length > 1 ? 's' : '') + ' unlocked: ' + unlocked.join(', ') + '!' : '';
      this.result = { score: this.score, rank: r[1], color: r[2], next: nextR, mult: this.bestMult, chain: this.bestChain, clips: this.nClips, laps: this.lap - 1,
        unlocked, newBest: this.score > this.best && this.score > 0, msg: msg + news, title: r[1] === 'DRIFT KING' ? 'DRIFT KING!' : null, sent: false };
      sfx.tone(523, 0.12, 'square', 0.05); setTimeout(() => sfx.tone(392, 0.2, 'square', 0.05), 140);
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
      if (this.lastMark) for (let i = 0; i < 2; i++) skid3D(this.lastMark[i][0], this.lastMark[i][1], r[i][0], r[i][1]);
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

    // The camera. CHASE and HIGH turn with the car, aimed between where it points and where it is going, so a drift
    // shows as the car sliding sideways while the road stays steady. The turn is smoothed and capped, so the picture
    // never whips round. TOP DOWN stays still (north up) and only follows the car.
    follow(dt) {
      const c = this.car, cam = this.cam, sp = Math.hypot(c.vx, c.vy), v = VIEWS[this.view];
      let aim = c.h;
      if (v.id === 'top') aim = -Math.PI / 2;
      else if (sp > 40) aim = c.h + clamp(c.beta, -1.2, 1.2) * 0.45;
      const da = wrap(aim - cam.a), turn = clamp(da * 4, -2.4, 2.4) * dt;
      cam.a = wrap(cam.a + (Math.abs(turn) > Math.abs(da) ? da : turn));
      let tx, ty;
      if (v.id === 'top') { tx = c.x + c.vx * 0.3; ty = c.y + c.vy * 0.3; }
      else { const ahead = 30 + sp * (v.id === 'high' ? 0.3 : 0.22); tx = c.x + Math.cos(cam.a) * ahead; ty = c.y + Math.sin(cam.a) * ahead; }
      const k = Math.min(1, 8 * dt);
      cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
      const z = (v.id === 'high' ? 1.55 : 1.3) - clamp(sp / 600, 0, 1) * (v.id === 'high' ? 0.38 : 0.32);
      cam.z += (z - cam.z) * Math.min(1, 1.5 * dt);
    },

    /* ---------- Drawing ---------- */
    draw() {
      if (this.phase === 'menu') { this.drawMenu(); return; }
      if (ready3D()) { render3D(this); this.drawHud(); return; }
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
      if (v.id === 'high') { // A light haze in the distance, for depth.
        const g = ctx.createLinearGradient(0, 0, 0, H * 0.4);
        g.addColorStop(0, 'rgba(200,220,240,0.5)'); g.addColorStop(1, 'rgba(200,220,240,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H * 0.4);
      }
      this.drawHud();
    },

    drawHud() {
      const c = this.car, sp = Math.hypot(c.vx, c.vy), touch = this.touchy;
      ctx.save();
      ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      if (this.phase === 'drive') speedLines(this.t, clamp((sp / c.spec.vmax - 0.72) / 0.28, 0, 1));
      vignette();
      // Flash red after losing a combo.
      if (this.flash > 0) { ctx.fillStyle = 'rgba(255,60,80,' + (this.flash * 0.55) + ')'; ctx.fillRect(0, 0, W, H); }
      // A soft shade behind the top of the screen, so the numbers read on a bright sky.
      const sh = ctx.createLinearGradient(0, 0, 0, 130);
      sh.addColorStop(0, 'rgba(10,8,20,0.6)'); sh.addColorStop(1, 'rgba(10,8,20,0)');
      ctx.fillStyle = sh; ctx.fillRect(0, 0, W, 130);
      // Time (left), score (middle), lap (right).
      const left = Math.ceil(this.clock), low = left <= 10 && this.phase === 'drive', blink = low && this.t % 0.5 < 0.25;
      pill(10, 10, 104, 46, 12, low ? 'rgba(255,60,90,0.35)' : 'rgba(13,10,21,0.55)', low ? '#ff6b9a' : 'rgba(255,255,255,0.14)');
      text('TIME', 22, 22, 7, '#a39abb', 'left');
      text(Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'), 22, 41, 16, blink ? '#ff6b9a' : '#f4ecdc', 'left');
      pill(W - 114, 10, 104, 46, 12, 'rgba(13,10,21,0.55)', 'rgba(255,255,255,0.14)');
      text('LAP', W - 102, 22, 7, '#a39abb', 'left');
      text(String(this.lap), W - 102, 41, 16, '#5ce1e6', 'left');
      if (this.best > 0) { text('BEST', W - 22, 22, 6, '#a39abb', 'right'); text(fmtN(Math.max(this.best, this.score)), W - 22, 40, 7, this.score > this.best ? '#ffd23a' : '#a39abb', 'right'); }
      const bump = this.scoreBump > 0 ? 1 + this.scoreBump * 0.5 : 1;
      text('SCORE', W / 2, 20, 7, '#a39abb');
      ctx.save(); ctx.translate(W / 2, 43); ctx.scale(bump, bump); text(fmtN(this.score), 0, 0, 20, '#ffd23a', 'center', 6); ctx.restore();
      this.drawMap();
      // The open combo: its points, the multiplier in a ring (the ring fills toward the next multiplier while
      // sliding, and runs down in orange until the combo is banked), the slide angle and the corner bonus.
      const ch = this.chain;
      if (ch && this.phase !== 'done') {
        const y = 136, pop = ch.bump > 0 ? 1 + ch.bump * 0.7 : 1;
        text('+' + fmtN(ch.pts), W / 2, 92, 20, '#f4ecdc', 'center', 6);
        const mc = MULT_COL[ch.mult - 1];
        ctx.save(); ctx.translate(W / 2, y); ctx.scale(pop, pop);
        ctx.fillStyle = 'rgba(13,10,21,0.72)'; ctx.beginPath(); ctx.arc(0, 0, 24, 0, TAU); ctx.fill();
        ctx.lineCap = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.beginPath(); ctx.arc(0, 0, 24, 0, TAU); ctx.stroke();
        const f = c.drifting ? (ch.mult >= 5 ? 1 : (ch.time % 2) / 2) : ch.grace / GRACE;
        ctx.strokeStyle = c.drifting ? mc : '#ffb347'; ctx.beginPath(); ctx.arc(0, 0, 24, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.stroke();
        text('x' + ch.mult, 1, 1, 13, mc);
        ctx.restore();
        if (c.drifting) {
          const deg = Math.round(Math.abs(c.beta) * 180 / Math.PI), q = deg >= 75 ? '#ff6b9a' : deg >= 40 ? '#ffd23a' : deg >= 20 ? '#b8e65c' : '#a39abb';
          pill(W / 2 - 104, y - 13, 66, 26, 13, 'rgba(13,10,21,0.6)', null);
          text(deg + '°', W / 2 - 71, y + 1, 11, q);
        }
        if (ch.corner) { pill(W / 2 + 38, y - 13, 70, 26, 13, '#ff5d8f', null); text('CORNER', W / 2 + 73, y - 4, 7, '#0d0a15'); text('x2', W / 2 + 73, y + 7, 7, '#0d0a15'); }
      }
      // Toasts: little labels that pop up and float away.
      if (this.phase !== 'done') this.toasts.forEach((t, i) => {
        const yy = 196 + (this.toasts.length - 1 - i) * -30, a = t.t < 1.2 ? 1 : 1 - (t.t - 1.2) / 0.4, s = t.t < 0.12 ? 0.6 + t.t / 0.12 * 0.4 : 1;
        ctx.globalAlpha = Math.max(0, a);
        ctx.save(); ctx.translate(W / 2, yy - t.t * 12); ctx.scale(s, s);
        ctx.font = font(11); const w = ctx.measureText(t.text).width + 26;
        pill(-w / 2, -13, w, 26, 13, 'rgba(13,10,21,0.72)', t.color);
        text(t.text, 0, 1, 11, t.color);
        ctx.restore();
      });
      ctx.globalAlpha = 1;
      // Countdown, then GO.
      if (this.phase === 'count') {
        const s = 1.5 - Math.min(1, this.countT / 0.25) * 0.5, y = H * 0.34;
        ctx.strokeStyle = 'rgba(255,210,58,' + (1 - this.countT / 0.8) + ')'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(W / 2, y, 50 + this.countT * 60, 0, TAU); ctx.stroke();
        ctx.save(); ctx.translate(W / 2, y); ctx.scale(s, s); text(String(this.count), 0, 4, 60, '#ffd23a', 'center', 10); ctx.restore();
        ctx.font = font(10); const tip = touch ? 'HOLD DRIFT IN THE CORNERS' : 'HOLD SPACE IN THE CORNERS', w = ctx.measureText(tip).width + 30;
        pill(W / 2 - w / 2, y + 66, w, 30, 15, 'rgba(13,10,21,0.7)', null); text(tip, W / 2, y + 82, 10, '#f4ecdc');
      }
      if (this.goT < 0.9) {
        const s = this.goT < 0.15 ? 2.2 - this.goT / 0.15 * 1.2 : 1 + (this.goT - 0.15) * 0.15;
        ctx.globalAlpha = this.goT < 0.55 ? 1 : 1 - (this.goT - 0.55) / 0.35;
        ctx.save(); ctx.translate(W / 2, H * 0.34); ctx.scale(s, s); text('GO!', 0, 4, 64, '#b8e65c', 'center', 10); ctx.restore();
        ctx.globalAlpha = 1;
      }
      // Speed and slide angle.
      if (this.phase !== 'done') { if (touch) speedo(128, H - 196, 32, c, sp); else speedo(W / 2, H - 52, 40, c, sp); }
      if (touch && this.phase !== 'done') {
        this.drawButtons();
        const [bx, by, br] = CAM_BTN;
        ctx.fillStyle = 'rgba(13,10,21,0.55)'; ctx.strokeStyle = 'rgba(92,225,230,0.7)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#5ce1e6'; roundRect(bx - 11, by - 7, 22, 14, 3); ctx.fill(); ctx.fillRect(bx - 4, by - 10, 8, 4);
        ctx.fillStyle = '#0d0a15'; ctx.beginPath(); ctx.arc(bx, by, 4.5, 0, TAU); ctx.fill();
      }
      if (this.phase === 'done') this.drawResults();
      ctx.restore();
    },
    drawButtons() {
      const held = (this.inp && this.inp.held) || {};
      for (const [n, x, y, r0] of this.buttons()) {
        const on = held[n], r = on ? r0 * 0.93 : r0, drift = n === 'drift', brake = n === 'brake';
        const ring = drift ? '#ff5d8f' : brake ? '#ffb347' : 'rgba(244,236,220,0.75)';
        ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.arc(x, y + 4, r, 0, TAU); ctx.fill();
        const gr = ctx.createRadialGradient(x, y - r * 0.5, r * 0.1, x, y, r);
        if (on) { gr.addColorStop(0, drift ? 'rgba(255,140,180,0.95)' : brake ? 'rgba(255,200,120,0.9)' : 'rgba(255,255,255,0.7)'); gr.addColorStop(1, drift ? 'rgba(255,93,143,0.75)' : brake ? 'rgba(255,150,60,0.6)' : 'rgba(200,200,220,0.45)'); }
        else { gr.addColorStop(0, drift ? 'rgba(255,93,143,0.42)' : 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(13,10,21,0.42)'); }
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        ctx.strokeStyle = ring; ctx.lineWidth = on ? 4 : 3; ctx.stroke();
        const ink = on ? '#0d0a15' : '#f4ecdc';
        if (n === 'left' || n === 'right') {
          const d = n === 'left' ? -1 : 1;
          ctx.fillStyle = ink; ctx.lineJoin = 'round'; ctx.strokeStyle = ink; ctx.lineWidth = 6;
          ctx.beginPath(); ctx.moveTo(x + d * 16, y); ctx.lineTo(x - d * 10, y - 18); ctx.lineTo(x - d * 10, y + 18); ctx.closePath(); ctx.fill(); ctx.stroke();
        } else if (drift) {
          // A little handbrake lever over the word.
          ctx.strokeStyle = ink; ctx.lineWidth = 4; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(x - 10, y - 4); ctx.lineTo(x + 8, y - 24); ctx.stroke();
          ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(x - 10, y - 4, 4, 0, TAU); ctx.fill();
          text('DRIFT', x, y + 16, 11, ink);
        } else text('BRAKE', x, y + 1, 8, ink);
      }
    },
    // A small map of the track: the clip markers (yellow, green once hit), the start line and the car.
    drawMap() {
      const x0 = W - 114, y0 = 62, size = 104, s = (size - 16) / Math.max(TB.w, TB.h);
      pill(x0, y0, size, size, 12, 'rgba(13,10,21,0.55)', 'rgba(255,255,255,0.14)');
      if (!road) return;
      ctx.save();
      ctx.translate(x0 + size / 2 - (TB.x + TB.w / 2) * s, y0 + size / 2 - (TB.y + TB.h / 2) * s); ctx.scale(s, s);
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 150; ctx.stroke(road);
      ctx.strokeStyle = 'rgba(244,236,220,0.9)'; ctx.lineWidth = 70; ctx.stroke(road);
      T.corners.forEach((k, i) => { ctx.fillStyle = this.clips.has(i + 1) ? '#b8e65c' : '#ffd23a'; ctx.beginPath(); ctx.arc(k.x, k.y, 40, 0, TAU); ctx.fill(); });
      const s0 = T.pts[0]; ctx.strokeStyle = '#ff5d8f'; ctx.lineWidth = 50;
      ctx.beginPath(); ctx.moveTo(s0.x + s0.nx * 110, s0.y + s0.ny * 110); ctx.lineTo(s0.x - s0.nx * 110, s0.y - s0.ny * 110); ctx.stroke();
      // The car: an arrow pointing where it goes.
      const c = this.car;
      ctx.translate(c.x, c.y); ctx.rotate(c.h);
      ctx.fillStyle = '#5ce1e6'; ctx.strokeStyle = '#0d0a15'; ctx.lineWidth = 30;
      ctx.beginPath(); ctx.moveTo(150, 0); ctx.lineTo(-90, -95); ctx.lineTo(-40, 0); ctx.lineTo(-90, 95); ctx.closePath(); ctx.stroke(); ctx.fill();
      ctx.restore();
    },
    // The end of a run: TIME UP, then a card with the score counting up, the rank and how the run went.
    drawResults() {
      const r = this.result, t = this.doneT, k = clamp((t - 0.5) / 1.1, 0, 1), e = 1 - Math.pow(1 - k, 3);
      ctx.fillStyle = 'rgba(10,8,20,' + Math.min(0.7, t * 0.9) + ')'; ctx.fillRect(0, 0, W, H);
      const s = t < 0.2 ? 2 - t / 0.2 : 1;
      ctx.save(); ctx.translate(W / 2, 150); ctx.scale(s, s); text('TIME UP!', 0, 0, 36, '#ff6b9a', 'center', 8); ctx.restore();
      if (t < 0.4) return;
      ctx.globalAlpha = Math.min(1, (t - 0.4) / 0.25);
      const y0 = 200;
      pill(40, y0, W - 80, 330, 18, 'rgba(26,19,48,0.95)', r.color);
      text('SCORE', W / 2, y0 + 30, 9, '#a39abb');
      text(fmtN(r.score * e), W / 2, y0 + 66, 30, '#ffd23a', 'center', 6);
      if (r.newBest && k >= 1) { const p = 1 + Math.sin(this.t * 8) * 0.06; ctx.save(); ctx.translate(W / 2, y0 + 102); ctx.scale(p, p); pill(-76, -13, 152, 26, 13, '#ffd23a', null); text('NEW BEST!', 0, 1, 11, '#0d0a15'); ctx.restore(); }
      // The rank badge.
      pill(W / 2 - 100, y0 + 124, 200, 44, 22, 'rgba(13,10,21,0.6)', r.color);
      drawCrown(W / 2 - 72, y0 + 146, 0.5);
      text(r.rank, W / 2 + 12, y0 + 147, 13, r.color);
      const rows = [['BEST COMBO', 'x' + r.mult], ['BIGGEST DRIFT', fmtN(r.chain)], ['CLIPS HIT', String(r.clips)], ['LAPS', String(r.laps)]];
      rows.forEach(([a, b], i) => {
        const yy = y0 + 196 + i * 30, show = clamp((t - 0.9 - i * 0.12) / 0.2, 0, 1);
        if (!show) return;
        ctx.globalAlpha = show;
        text(a, 74, yy, 9, '#a39abb', 'left'); text(b, W - 74, yy, 11, '#f4ecdc', 'right');
        ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(70, yy + 14, W - 140, 1);
      });
      ctx.globalAlpha = 1;
      if (r.next) text(fmtN(r.next[0]) + ' FOR ' + r.next[1], W / 2, y0 + 312, 8, '#a39abb');
      if (r.unlocked.length) { pill(60, y0 + 346, W - 120, 34, 17, '#5ce1e6', null); text('NEW CAR: ' + r.unlocked.join(', '), W / 2, y0 + 364, 9, '#0d0a15'); }
    },

    drawMenu() {
      const best = store.get('drift') || 0, spec = CARS[this.pick], locked = best < spec.unlock, t = this.t;
      // A dark garage with a glowing floor grid.
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#1d1436'); g.addColorStop(0.55, '#120c22'); g.addColorStop(1, '#0a0712');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.strokeStyle = 'rgba(255,93,143,0.16)'; ctx.lineWidth = 1.5;
      const hz = 300;
      for (let i = -12; i <= 12; i++) { ctx.beginPath(); ctx.moveTo(W / 2 + i * 14, hz); ctx.lineTo(W / 2 + i * 120, H); ctx.stroke(); }
      for (let j = 0; j < 9; j++) { const f = ((j + (t * 0.4) % 1) / 9) ** 2, y = hz + f * (H - hz); ctx.globalAlpha = f; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.restore();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      // Title with a crown.
      drawCrown(W / 2 + 4, 38, 1);
      ctx.save(); ctx.translate(W / 2, 108); ctx.rotate(-0.05);
      text('DRIFT', 0, -20, 32, '#ff5d8f', 'center', 8); text('KING', 0, 20, 32, '#ffd23a', 'center', 8);
      ctx.restore();
      // Best score and rank, with how far it is to the next rank.
      const rk = rankOf(best), nx = RANKS.find((x) => x[0] > best);
      pill(W / 2 - 150, 160, 300, 50, 14, 'rgba(13,10,21,0.6)', 'rgba(255,255,255,0.1)');
      text('BEST ' + fmtN(best), W / 2 - 136, 176, 9, '#f4ecdc', 'left');
      text(rk[1], W / 2 + 136, 176, 9, rk[2], 'right');
      const pf = nx ? clamp((best - rk[0]) / (nx[0] - rk[0]), 0, 1) : 1;
      ctx.fillStyle = 'rgba(255,255,255,0.1)'; roundRect(W / 2 - 136, 190, 272, 8, 4); ctx.fill();
      ctx.fillStyle = rk[2]; roundRect(W / 2 - 136, 190, Math.max(8, 272 * pf), 8, 4); ctx.fill();
      // The turntable.
      if (ready3D()) drawGarage3D(spec, t, locked);
      else {
        ctx.save(); ctx.translate(W / 2, 400);
        ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.beginPath(); ctx.ellipse(0, 0, 150, 150, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,93,143,0.4)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, 0, 150, 150, 0, 0, TAU); ctx.stroke();
        ctx.scale(2.2, 2.2);
        const fake = { x: 0, y: 0, h: -Math.PI / 2 + Math.sin(t * 0.9) * 0.6 + t * 0.4, spec, steer: Math.sin(t * 1.3), brake: false, slide: false };
        ctx.globalAlpha = locked ? 0.35 : 1;
        drawCar(fake, t);
        ctx.globalAlpha = 1;
        ctx.restore();
      }
      if (locked) {
        drawLock(W / 2, 384, 1.3);
        const lp = clamp(best / spec.unlock, 0, 1);
        pill(W / 2 - 110, 430, 220, 40, 12, 'rgba(13,10,21,0.8)', '#ff6b9a');
        text('BEST ' + fmtN(spec.unlock) + ' TO UNLOCK', W / 2, 443, 8, '#f4ecdc');
        ctx.fillStyle = 'rgba(255,255,255,0.12)'; roundRect(W / 2 - 96, 456, 192, 6, 3); ctx.fill();
        ctx.fillStyle = '#ff6b9a'; roundRect(W / 2 - 96, 456, Math.max(6, 192 * lp), 6, 3); ctx.fill();
      }
      // The camera view (tap or C to change).
      pill(12, 14, 150, 28, 14, 'rgba(92,225,230,0.14)', 'rgba(92,225,230,0.4)');
      text((this.touchy ? '' : 'C  ') + 'VIEW: ' + VIEWS[this.view].name, 26, 29, 7, '#5ce1e6', 'left');
      if (ready3D()) { // Time of day (only the 3D picture has it).
        pill(W - 162, 14, 150, 28, 14, 'rgba(255,210,58,0.14)', 'rgba(255,210,58,0.45)');
        text((this.touchy ? '' : 'T  ') + 'TIME: ' + TIMES[this.tod].name, W - 148, 29, 7, '#ffd23a', 'left');
      }
      // Which car of how many: a dot for each.
      CARS.forEach((k, i) => {
        const x = W / 2 + (i - (CARS.length - 1) / 2) * 16, on = i === this.pick, open = best >= k.unlock;
        ctx.fillStyle = on ? '#ff5d8f' : open ? 'rgba(244,236,220,0.45)' : 'rgba(244,236,220,0.15)';
        ctx.beginPath(); ctx.arc(x, 530, on ? 5 : 3.5, 0, TAU); ctx.fill();
      });
      // Arrows.
      for (const d of [-1, 1]) {
        const x = d < 0 ? 46 : W - 46, y = 410;
        ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, 28, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f4ecdc'; ctx.beginPath(); ctx.moveTo(x + d * 10, y); ctx.lineTo(x - d * 7, y - 12); ctx.lineTo(x - d * 7, y + 12); ctx.closePath(); ctx.fill();
      }
      // Name, what it's like, and its stats.
      text(spec.name, W / 2, 560, 18, locked ? '#a39abb' : spec.body === '#f4f1e8' || spec.body === '#f4f4f4' ? '#f4ecdc' : spec.body, 'center', 5);
      text(spec.about.toUpperCase(), W / 2, 584, 7, '#a39abb');
      ['SPEED', 'GRIP', 'DRIFT'].forEach((lab, i) => {
        const y = 606 + i * 17;
        text(lab, W / 2 - 52, y, 7, '#a39abb', 'right');
        for (let j = 0; j < 5; j++) { ctx.fillStyle = j < spec.stats[i] ? ['#5ce1e6', '#b8e65c', '#ff5d8f'][i] : 'rgba(255,255,255,0.1)'; roundRect(W / 2 - 42 + j * 26, y - 5, 22, 10, 3); ctx.fill(); }
      });
      // DRIVE.
      const pulse = locked ? 1 : 1 + Math.sin(t * 5) * 0.035;
      ctx.save(); ctx.translate(W / 2, 682); ctx.scale(pulse, pulse);
      if (!locked) { ctx.shadowColor = 'rgba(255,93,143,0.7)'; ctx.shadowBlur = 18; }
      ctx.fillStyle = locked ? '#3a3450' : '#ff5d8f'; roundRect(-120, -22, 240, 44, 22); ctx.fill();
      ctx.shadowBlur = 0;
      text(locked ? 'LOCKED' : this.touchy ? 'TAP TO DRIVE' : 'SPACE TO DRIVE', 0, 1, 13, locked ? '#a39abb' : '#0d0a15');
      ctx.restore();
      this.toasts.forEach((tt) => text(tt.text, W / 2, 232, 9, tt.color));
    },
  };

  /* ---------- Drawing helpers ---------- */
  const MULT_COL = ['#f4ecdc', '#5ce1e6', '#b8e65c', '#ffb347', '#ff6b9a'];
  // The track's own size (the minimap fits this).
  const TB = (() => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of T.pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); } return { x: x0 - 120, y: y0 - 120, w: x1 - x0 + 240, h: y1 - y0 + 240 }; })();
  // Text in the arcade font, with a dark outline when outline > 0.
  function text(s, x, y, size, color, align = 'center', outline = 0) {
    ctx.font = font(size); ctx.textAlign = align;
    if (outline) { ctx.strokeStyle = '#0d0a15'; ctx.lineWidth = outline; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); }
    ctx.fillStyle = color; ctx.fillText(s, x, y);
  }
  function pill(x, y, w, h, r, fill, stroke) {
    roundRect(x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
  }
  // The speedometer: an arc that fills with speed, and a pink needle showing how far the car is sideways.
  function speedo(x, y, r, c, sp) {
    const f = clamp(sp / c.spec.vmax, 0, 1), a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
    ctx.save(); ctx.lineCap = 'round';
    ctx.fillStyle = 'rgba(13,10,21,0.55)'; ctx.beginPath(); ctx.arc(x, y, r + 9, 0, TAU); ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.arc(x, y, r, a0, a1); ctx.stroke();
    ctx.strokeStyle = f > 0.85 ? '#ff6b9a' : f > 0.6 ? '#ffd23a' : '#5ce1e6';
    if (f > 0.01) { ctx.beginPath(); ctx.arc(x, y, r, a0, a0 + (a1 - a0) * f); ctx.stroke(); }
    if (c.slide && Math.abs(c.beta) > 0.05) {
      const b = clamp(c.beta, -1.5, 1.5);
      ctx.strokeStyle = '#ff5d8f'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(x, y, r - 9, -Math.PI / 2, -Math.PI / 2 - b, b > 0); ctx.stroke();
    }
    text(String(Math.round(sp * 0.5)), x, y + 1, r > 35 ? 14 : 12, '#f4ecdc');
    text('KM/H', x, y + (r > 35 ? 18 : 16), 6, '#a39abb');
    ctx.restore();
  }
  // White streaks from the edges of the screen when going fast.
  function speedLines(t, k) {
    if (k <= 0) return;
    const rnd = seeded(Math.floor(t * 24)), cx = W / 2, cy = H * 0.52;
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const a = rnd() * TAU, r0 = 260 + rnd() * 120, len = 40 + rnd() * 90 * k;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.1 + rnd() * 0.18) * k + ')'; ctx.lineWidth = 1.5 + rnd() * 2;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 1.3); ctx.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len) * 1.3); ctx.stroke();
    }
    ctx.restore();
  }
  let vig = null;
  function vignette() {
    if (!vig) { vig = ctx.createRadialGradient(W / 2, H * 0.5, H * 0.32, W / 2, H * 0.5, H * 0.72); vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(8,4,16,0.4)'); }
    ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
  }
  function drawLock(x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.strokeStyle = '#f4ecdc'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(0, -10, 12, Math.PI, 0); ctx.lineTo(12, 0); ctx.moveTo(-12, 0); ctx.lineTo(-12, -10); ctx.stroke();
    ctx.fillStyle = '#f4ecdc'; roundRect(-18, -2, 36, 28, 5); ctx.fill();
    ctx.fillStyle = '#1a1330'; ctx.beginPath(); ctx.arc(0, 9, 4, 0, TAU); ctx.fill(); ctx.fillRect(-1.5, 9, 3, 9);
    ctx.restore();
  }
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

  /* =====================================================================
     3D. The game is drawn with three.js (js/vendor, only downloaded for the 3D games) when it can be; the picture is
     copied onto the arcade's canvas and the score, buttons and map are drawn on top. Where 3D can't run (no WebGL),
     the flat top-down drawing above is used instead, so the game always works.
     The game's pixels become metres: SC metres a pixel (the road is about 13 m wide, a car about 4 m long).
     Game x is 3D x, game y is 3D z, and 3D y is up.
     ===================================================================== */
  const SC = 1 / 12;
  let THREE = null, failed3d = false, G3 = null;
  const here = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  if (!window.DK_NO_DOM && here) import(new URL('../vendor/three.module.min.js', here).href).then((m) => { THREE = m; }, () => { failed3d = true; });
  // True when the 3D picture can be drawn (and makes the renderer the first time).
  function ready3D() {
    if (!G3 && THREE && !failed3d) init3D();
    return !!G3;
  }
  function init3D() {
    const X = THREE;
    let R;
    try { R = new X.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { failed3d = true; return; }
    R.setPixelRatio(1); R.outputColorSpace = X.SRGBColorSpace; R.setClearColor(0x000000, 0);
    R.shadowMap.enabled = true; R.shadowMap.type = X.PCFSoftShadowMap;
    R.toneMapping = X.ACESFilmicToneMapping; R.toneMappingExposure = 1.25;
    G3 = { R, q: 2, lag: 1 / 60, watch: 0, last: 0, cars: new Map() };
    try { buildWorld(); buildGarage(); } catch (e) { console.error(e); failed3d = true; G3 = null; }
  }
  // Reflections for the shiny paint: a blurred picture of a simple scene all round the car.
  function envFrom(scene) {
    try { const pm = new THREE.PMREMGenerator(G3.R), t = pm.fromScene(scene, 0.035).texture; pm.dispose(); return t; } catch (e) { return null; }
  }
  function tex(w, h, paint, repeat) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, o));
  // A flat strip along the track from d0 to d1 (game pixels from the centre line; + is the normal side), y metres up.
  // On the inside of a tight corner the strip is pulled in, so it never folds over itself.
  function strip(from, len, d0, d1, y, mat, vlen, uRep = 1) {
    const X = THREE, n = len + 1, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = [];
    let v = 0;
    for (let k = 0; k < n; k++) {
      const i = (from + k) % T.N, p = T.pts[i];
      const lim = (d) => { const kk = G3.kk[i]; if (kk && Math.sign(d) === Math.sign(kk) && Math.abs(d) > 0.9 / Math.abs(kk)) return Math.sign(d) * 0.9 / Math.abs(kk); return d; };
      const a = lim(d0), b = lim(d1);
      pos.set([(p.x + p.nx * a) * SC, y, (p.y + p.ny * a) * SC, (p.x + p.nx * b) * SC, y, (p.y + p.ny * b) * SC], k * 6);
      if (k) v += STEP / vlen;
      uv.set([0, v, uRep, v], k * 4);
      if (k < n - 1) { const q = k * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    }
    const g = new X.BufferGeometry();
    g.setAttribute('position', new X.BufferAttribute(pos, 3)); g.setAttribute('uv', new X.BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    mat.side = X.DoubleSide; layer(mat, Math.round(y / 0.005));
    const m = new X.Mesh(g, mat); m.receiveShadow = true;
    G3.scene.add(m); return m;
  }
  // Flat things on the ground are drawn a little toward the camera (more for higher k), so they never flicker.
  function layer(mat, k) { mat.polygonOffset = true; mat.polygonOffsetFactor = -k; mat.polygonOffsetUnits = -2 * k; return mat; }
  // A wall along the track at d (game pixels), h metres tall.
  function wall(d, h, mat) {
    const X = THREE, n = T.N + 1, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = [];
    let v = 0;
    for (let k = 0; k < n; k++) {
      const i = k % T.N, p = T.pts[i], kk = G3.kk[i];
      let dd = d; if (kk && Math.sign(d) === Math.sign(kk) && Math.abs(d) > 0.9 / Math.abs(kk)) dd = Math.sign(d) * 0.9 / Math.abs(kk);
      const x = (p.x + p.nx * dd) * SC, z = (p.y + p.ny * dd) * SC;
      pos.set([x, 0, z, x, h, z], k * 6);
      if (k) v += STEP / 52;
      uv.set([v, 0, v, 1], k * 4);
      if (k < n - 1) { const q = k * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    }
    const g = new X.BufferGeometry();
    g.setAttribute('position', new X.BufferAttribute(pos, 3)); g.setAttribute('uv', new X.BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new X.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false;
    G3.scene.add(m); return m;
  }
  function inst(geo, mat, list, cast) {
    if (!list.length) return null;
    const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D();
    list.forEach((it, k) => {
      o.position.set(it.x, it.y || 0, it.z); o.rotation.set(0, it.ry || 0, 0); o.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1); o.updateMatrix();
      m.setMatrixAt(k, o.matrix); if (it.c) m.setColorAt(k, new THREE.Color(it.c));
    });
    m.castShadow = !!cast; m.receiveShadow = true;
    G3.scene.add(m); return m;
  }

  // Times of day (T or the chip in the garage changes it). sky: colour stops from overhead (0) to the horizon (0.5).
  // hemi, sun: the light from the sky and the sun (or moon). lamp, ads, head: how bright the corner lamps, the advertising
  // boards and the car's headlights are. exp: the picture's exposure.
  const TIMES = [
    { name: 'DAY', sky: [[0, '#2350b0'], [0.25, '#3a74d2'], [0.42, '#5f97e0'], [0.48, '#a9c9ec'], [0.5, '#e6ddcd']], ground: ['#7d8f6a', '#4d6640'], cloud: '255,255,255',
      fog: '#e6ddcd', fogNear: 100, fogFar: 320, hemi: ['#e6f2ff', '#5d7a48', 1.5], sun: ['#fff0d6', 2.2], sunDir: [24, 40, 14], sunBall: [6, 5.4, 4.4],
      lamp: 0, ads: 0, head: 0, exp: 1.25, mount: '#8a9fb8', snow: '#f2f5fa', smoke: '#eeeef2' },
    { name: 'SUNSET', sky: [[0, '#2a2563'], [0.28, '#6a3f8f'], [0.4, '#d0607a'], [0.46, '#ff9a5c'], [0.5, '#ffc98a']], ground: ['#6b5a4a', '#3d3a30'], cloud: '255,176,150',
      fog: '#e8a888', fogNear: 80, fogFar: 300, hemi: ['#ffd0b0', '#4a3a58', 1.1], sun: ['#ffa860', 2.6], sunDir: [-34, 12, 40], sunBall: [7, 4, 2],
      lamp: 0.55, ads: 0.35, head: 0.5, exp: 1.2, mount: '#7b5d86', snow: '#ffd2c0', smoke: '#f4dcd2' },
    { name: 'NIGHT', sky: [[0, '#03061a'], [0.3, '#0a1130'], [0.45, '#18234d'], [0.5, '#283062']], ground: ['#1a2218', '#0b100a'], cloud: '70,80,120', stars: true,
      fog: '#141a33', fogNear: 50, fogFar: 240, hemi: ['#6d82c4', '#141a26', 0.65], sun: ['#a8bcff', 0.6], sunDir: [-20, 40, 12], sunBall: [1.2, 1.3, 1.8],
      lamp: 1, ads: 0.9, head: 1, exp: 1.35, mount: '#1f2748', snow: '#8d99bf', smoke: '#7d8398' },
  ];
  // The sky ball's picture for a time of day: colour stops overhead to the horizon, the ground below it, clouds or stars.
  function skyPaint(g, w, h, clouds, t) {
    const gr = g.createLinearGradient(0, 0, 0, h);
    for (const [k, c] of t.sky) gr.addColorStop(k, c);
    gr.addColorStop(0.52, t.ground[0]); gr.addColorStop(1, t.ground[1]);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    if (!clouds) return;
    const rnd = seeded(77);
    if (t.stars) {
      for (let i = 0; i < 700; i++) { const y = rnd() * h * 0.47; g.fillStyle = 'rgba(255,255,255,' + (0.25 + rnd() * 0.75) * (1 - y / (h * 0.55)) + ')'; g.fillRect(rnd() * w, y, rnd() < 0.1 ? 2 : 1, rnd() < 0.1 ? 2 : 1); }
      const mg = g.createRadialGradient(w * 0.3, h * 0.3, 0, w * 0.3, h * 0.3, 40); mg.addColorStop(0, 'rgba(230,236,255,1)'); mg.addColorStop(0.25, 'rgba(230,236,255,1)'); mg.addColorStop(0.3, 'rgba(160,180,255,0.35)'); mg.addColorStop(1, 'rgba(120,140,255,0)');
      g.fillStyle = mg; g.fillRect(w * 0.3 - 40, h * 0.3 - 40, 80, 80);
    }
    for (let i = 0; i < 40; i++) {
      const cx = rnd() * w, cy = h * (0.3 + rnd() * 0.15), sw = 16 + rnd() * 40, sh = sw * (0.26 + rnd() * 0.12);
      for (let j = 0; j < 7; j++) {
        const x = cx + (rnd() - 0.5) * sw, y = cy + (rnd() - 0.5) * sh * 0.8, r = sh * (0.5 + rnd() * 0.6);
        for (const ox of [-w, 0, w]) {
          const cg = g.createRadialGradient(x + ox, y, 0, x + ox, y, r * 1.6);
          cg.addColorStop(0, 'rgba(' + t.cloud + ',0.85)'); cg.addColorStop(0.55, 'rgba(' + t.cloud + ',0.45)'); cg.addColorStop(1, 'rgba(' + t.cloud + ',0)');
          g.fillStyle = cg; g.beginPath(); g.ellipse(x + ox, y, r * 1.6 * 1.8, r * 1.6, 0, 0, TAU); g.fill();
        }
      }
    }
  }
  // Switches the world to time of day i (the sky, fog, lights and reflections are made the first time they're needed).
  function setTime(i) {
    if (!G3 || G3.time === i) return;
    G3.time = i;
    const X = THREE, t = TIMES[i], S = G3.scene;
    if (!G3.skies[i]) { G3.skies[i] = tex(1024, 512, (g, w, h) => skyPaint(g, w, h, true, t)); G3.skies[i].wrapS = X.RepeatWrapping; }
    G3.dome.material.map = G3.skies[i]; G3.dome.material.needsUpdate = true;
    S.fog.color.set(t.fog); S.fog.near = t.fogNear; S.fog.far = G3.q >= 1 ? t.fogFar : Math.min(170, t.fogFar);
    G3.hemi.color.set(t.hemi[0]); G3.hemi.groundColor.set(t.hemi[1]); G3.hemi.intensity = t.hemi[2];
    G3.sun.color.set(t.sun[0]); G3.sun.intensity = t.sun[1];
    if (G3.envs[i] === undefined) {
      const envS = new X.Scene();
      envS.add(new X.Mesh(new X.SphereGeometry(50, 32, 16), new X.MeshBasicMaterial({ map: tex(256, 128, (g, w, h) => skyPaint(g, w, h, false, t)), side: X.BackSide })));
      const ball = new X.Mesh(new X.SphereGeometry(4, 12, 8), new X.MeshBasicMaterial({ color: new X.Color(...t.sunBall) }));
      ball.position.set(...t.sunDir).setLength(44); envS.add(ball);
      G3.envs[i] = envFrom(envS);
    }
    S.environment = G3.envs[i];
    G3.lampM.emissiveIntensity = 0.6 + t.lamp * 2.4; G3.poolM.opacity = t.lamp * 0.5; G3.lampGlowM.opacity = t.lamp;
    for (const m of G3.adMats) m.emissiveIntensity = t.ads;
    G3.head.intensity = t.head * 70; G3.mountM.color.set(t.mount); G3.snowM.color.set(t.snow);
  }

  function buildWorld() {
    const X = THREE, S = G3.scene = new X.Scene();
    G3.skies = []; G3.envs = []; G3.adMats = []; G3.time = -1;
    // The tightest turn near each point (signed like the curvature), for pulling strips in on the inside of corners.
    G3.kk = T.pts.map((p, i) => { let m = 0; for (let j = -8; j <= 8; j++) { const k = T.pts[(i + j + T.N) % T.N].k; if (Math.abs(k) > Math.abs(m)) m = k; } return m; });
    const dome = G3.dome = new X.Mesh(new X.SphereGeometry(480, 40, 20), new X.MeshBasicMaterial({ side: X.BackSide, fog: false, depthWrite: false, toneMapped: false }));
    dome.renderOrder = -10; S.add(dome);
    S.fog = new X.Fog('#e6ddcd', 100, 320);
    G3.cam = new X.PerspectiveCamera(62, W / H, 0.5, 600);
    S.add(G3.hemi = new X.HemisphereLight('#e6f2ff', '#5d7a48', 1.5));
    // Headlights: one wide spotlight that rides on the player's car (off in daylight).
    G3.head = new X.SpotLight('#fff1d8', 0, 70, 0.62, 0.55, 1.3); S.add(G3.head); S.add(G3.head.target);
    const sun = G3.sun = new X.DirectionalLight('#fff0d6', 2.2);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera; sc.left = -22; sc.right = 22; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 120;
    sun.shadow.bias = -0.0008;
    S.add(sun); S.add(sun.target);
    // Ground.
    const grass = tex(256, 256, (g, w, h) => {
      g.fillStyle = '#4b9443'; g.fillRect(0, 0, w, h);
      const rnd = seeded(3);
      for (let i = 0; i < 1600; i++) { g.fillStyle = ['#559e4b', '#41863a', '#5aa64f', '#3c7d35'][i % 4]; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 4, 2 + rnd() * 4); }
    }, true);
    const gw = BOX.w * SC + 900, gh = BOX.h * SC + 900;
    grass.repeat.set(gw / 10, gh / 10);
    const ground = new X.Mesh(new X.PlaneGeometry(gw, gh), lam('#c9d8bd', { map: grass }));
    ground.rotation.x = -Math.PI / 2; ground.position.set((BOX.x + BOX.w / 2) * SC, 0, (BOX.y + BOX.h / 2) * SC); ground.receiveShadow = true;
    S.add(ground);
    // The road: sand edge, white lines, asphalt.
    const asphalt = tex(256, 256, (g, w, h) => {
      g.fillStyle = '#484b53'; g.fillRect(0, 0, w, h);
      const rnd = seeded(5);
      for (let i = 0; i < 6000; i++) { g.fillStyle = ['#50535c', '#3f424a', '#575a63', '#3a3d44', '#5d6069'][i % 5]; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 1.6, 1 + rnd() * 1.6); }
      // Rubber laid down by other cars: darker bands where the tyres usually run.
      for (const [x0, ww, a] of [[0.3, 0.12, 0.1], [0.58, 0.1, 0.08], [0.45, 0.3, 0.05]]) {
        const gr = g.createLinearGradient(w * (x0 - ww), 0, w * (x0 + ww), 0);
        gr.addColorStop(0, 'rgba(20,20,24,0)'); gr.addColorStop(0.5, 'rgba(20,20,24,' + a + ')'); gr.addColorStop(1, 'rgba(20,20,24,0)');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      }
      for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(30,30,36,0.12)'; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 6 + rnd() * 20, 3 + rnd() * 8, rnd() * 3, 0, TAU); g.fill(); }
    }, true);
    strip(0, T.N, WALL + 6, -(WALL + 6), 0.005, lam('#ffffff', { map: grass }), 200, 2);
    const sand = lam('#ffffff', { map: tex(64, 64, (g, w, h) => {
      g.fillStyle = '#d2bd8f'; g.fillRect(0, 0, w, h); const rnd = seeded(8);
      for (let i = 0; i < 500; i++) { g.fillStyle = ['#c9b383', '#dcc89c', '#bfa978'][i % 3]; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
    }, true) });
    strip(0, T.N, HALF + 18, HALF + 2, 0.01, sand, 30); strip(0, T.N, -(HALF + 2), -(HALF + 18), 0.01, sand, 30);
    const white = lam('#f4f4f4');
    strip(0, T.N, HALF + 3, HALF - 3, 0.02, white, 200); strip(0, T.N, -(HALF - 3), -(HALF + 3), 0.02, white, 200);
    strip(0, T.N, HALF - 3, -(HALF - 3), 0.02, lam('#ffffff', { map: asphalt }), 40, 1);
    // Kerbs in every corner, red and white.
    const kerbTex = tex(8, 64, (g) => { g.fillStyle = '#e8473a'; g.fillRect(0, 0, 8, 32); g.fillStyle = '#f4f4f4'; g.fillRect(0, 32, 8, 32); }, true);
    const kerbMat = lam('#ffffff', { map: kerbTex });
    T.corners.forEach((c) => { strip(c.from, c.len, HALF + 2, HALF - 12, 0.03, kerbMat, 36); strip(c.from, c.len, -(HALF - 12), -(HALF + 2), 0.03, kerbMat, 36); });
    // Tyre walls: red and white blocks, a metre tall.
    const wallTex = tex(64, 16, (g) => { g.fillStyle = '#e8473a'; g.fillRect(0, 0, 32, 16); g.fillStyle = '#f4f4f4'; g.fillRect(32, 0, 32, 16); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 13, 64, 3); }, true);
    const wallMat = lam('#ffffff', { map: wallTex, side: X.DoubleSide });
    wall(WALL + 4, 0.95, wallMat); wall(-(WALL + 4), 0.95, wallMat);
    // Start line and a gantry over it.
    const s0 = T.pts[0], h0 = Math.atan2(s0.ty, s0.tx);
    const check = tex(16, 64, (g) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4'; g.fillRect(j * 4, i * 4, 4, 4); } });
    const line = new X.Mesh(new X.PlaneGeometry(1.6, HALF * 2 * SC), lam('#ffffff', { map: check }));
    line.rotation.set(-Math.PI / 2, 0, -h0); line.position.set(s0.x * SC, 0.035, s0.y * SC); line.receiveShadow = true; layer(line.material, 7); S.add(line);
    const gantry = new X.Group();
    const postM = lam('#2a2a33'), span = (HALF + 24) * SC;
    for (const sd of [-1, 1]) { const post = new X.Mesh(new X.BoxGeometry(0.6, 11.5, 0.6), postM); post.position.set(0, 5.75, sd * span); post.castShadow = true; gantry.add(post); }
    const sign = tex(512, 64, (g, w, h) => {
      g.fillStyle = '#1a1330'; g.fillRect(0, 0, w, h);
      g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#ff5d8f'; g.fillText('DRIFT', w / 2 - 70, h / 2 + 2); g.fillStyle = '#ffd23a'; g.fillText('KING', w / 2 + 80, h / 2 + 2);
    });
    const signM = lam('#ffffff', { map: sign, emissive: '#ffffff', emissiveMap: sign, emissiveIntensity: 0 }); G3.adMats.push(signM);
    const beam = new X.Mesh(new X.BoxGeometry(0.6, 2.2, span * 2 + 0.5), [signM, signM, postM, postM, postM, postM]);
    beam.position.set(0, 11.2, 0); beam.castShadow = true; gantry.add(beam);
    gantry.position.set(s0.x * SC, 0, s0.y * SC); gantry.rotation.y = -h0; S.add(gantry);
    // Scenery beside the track.
    const trunks = [], pines = [], rounds = [], bushes = [], tyres = [], boxes = [], poles = [];
    for (const o of PROPS) {
      const x = o.x * SC, z = o.y * SC, r = o.r * SC;
      if (o.kind === 'tree') {
        trunks.push({ x, z, y: 0.8, sx: 1, sy: 1, sz: 1 });
        if (o.c < 0.55) pines.push({ x, z, y: 1.4 + r * 1.6, sx: r * 1.25, sy: r * 3.4, sz: r * 1.25, c: o.c < 0.3 ? '#2a6b2e' : '#24602a' });
        else rounds.push({ x, z, y: 1.6 + r * 0.9, sx: r * 1.15, sy: r * 1.05, sz: r * 1.15, ry: o.a, c: o.c < 0.8 ? '#3d8b3c' : '#4a9a3a' });
      } else if (o.kind === 'bush') bushes.push({ x, z, y: r * 0.5, sx: r, sy: r * 0.8, sz: r, ry: o.a });
      else if (o.kind === 'tyres') for (const [dx, dz] of [[-0.75, -0.75], [0.75, -0.75], [0, 0.6]]) for (let k = 0; k < 3; k++) tyres.push({ x: x + dx, z: z + dz, y: 0.15 + k * 0.3 });
      else if (o.kind === 'box') boxes.push({ x, z, y: 1.3, ry: -o.a, c: ['#c2412b', '#2f6fb0', '#d8a12a', '#3a8a5a'][Math.floor(o.c * 4)] });
      else if (o.kind === 'pole') poles.push({ x, z, y: 4 });
    }
    inst(new X.CylinderGeometry(0.22, 0.32, 1.6, 6), lam('#6b4a2e'), trunks, true);
    inst(new X.ConeGeometry(1, 1, 7), lam('#ffffff'), pines, true);
    inst(new X.IcosahedronGeometry(1, 1), lam('#ffffff', { flatShading: true }), rounds, true);
    inst(new X.IcosahedronGeometry(1, 0), lam('#3f8a3a', { flatShading: true }), bushes, false);
    inst(new X.CylinderGeometry(0.45, 0.45, 0.28, 12), lam('#1c1c20'), tyres, true);
    inst(new X.BoxGeometry(6, 2.6, 2.4), lam('#ffffff'), boxes, true);
    inst(new X.CylinderGeometry(0.12, 0.16, 8, 6), lam('#9aa0aa'), poles, true);
    G3.lampM = lam('#fff6c8', { emissive: '#fff0b0', emissiveIntensity: 0.6 });
    inst(new X.BoxGeometry(1.2, 0.3, 0.5), G3.lampM, poles.map((p) => ({ x: p.x, z: p.z, y: 8 })), false);
    // At sunset and night the lamps light a warm pool on the track and glow.
    const pool = tex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,226,170,1)'); gr.addColorStop(0.5, 'rgba(255,200,130,0.45)'); gr.addColorStop(1, 'rgba(255,190,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
    G3.poolM = layer(new X.MeshBasicMaterial({ map: pool, transparent: true, opacity: 0, depthWrite: false, blending: X.AdditiveBlending, fog: false }), 5);
    G3.lampGlowM = new X.SpriteMaterial({ map: pool, color: '#ffe2a8', transparent: true, opacity: 0, depthWrite: false, blending: X.AdditiveBlending, fog: false });
    T.corners.forEach((c) => {
      const a = T.pts[c.apex], o = -c.side, px = a.x + a.nx * o * (WALL + 26), pz = a.y + a.ny * o * (WALL + 26);
      const pm = new X.Mesh(new X.CircleGeometry(16, 24), G3.poolM); pm.rotation.x = -Math.PI / 2;
      pm.position.set((px - a.nx * o * 90) * SC, 0.05, (pz - a.ny * o * 90) * SC); S.add(pm);
      const gl = new X.Sprite(G3.lampGlowM); gl.scale.set(5, 5, 1); gl.position.set(px * SC, 7.8, pz * SC); S.add(gl);
    });
    // Chevron boards before each corner, facing the cars coming in.
    const chevTex = (d) => tex(128, 64, (g, w, h) => {
      g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8473a';
      g.strokeStyle = '#e8473a'; g.lineWidth = 11; g.lineJoin = 'miter';
      for (const k of [26, 64, 102]) { g.beginPath(); g.moveTo(k - d * 10, 10); g.lineTo(k + d * 10, 32); g.lineTo(k - d * 10, 54); g.stroke(); }
    });
    const chevR = lam('#ffffff', { map: chevTex(1) }), chevL = lam('#ffffff', { map: chevTex(-1) });
    for (const o of PROPS) {
      if (o.kind !== 'chev') continue;
      const b = new X.Mesh(new X.PlaneGeometry(3, 1.5), o.c > 0 ? chevR : chevL);
      b.position.set(o.x * SC, 1.3, o.y * SC); b.rotation.y = Math.atan2(-Math.cos(o.a), -Math.sin(o.a));
      b.castShadow = true; S.add(b);
      const leg = new X.Mesh(new X.BoxGeometry(0.12, 1.3, 0.12), postM); leg.position.set(o.x * SC, 0.6, o.y * SC); S.add(leg);
    }
    // Grandstand beside the start straight, on the outside.
    const stand = new X.Group(), crowd = tex(256, 32, (g, w, h) => {
      g.fillStyle = '#2a2a33'; g.fillRect(0, 0, w, h); const rnd = seeded(11);
      for (let i = 0; i < 300; i++) { g.fillStyle = ['#ff5d8f', '#ffd23a', '#5ce1e6', '#f4f4f4', '#b8e65c', '#e8473a'][i % 6]; g.fillRect(rnd() * w, rnd() * h, 3, 4); }
    }, true);
    crowd.repeat.set(6, 1);
    for (let r = 0; r < 4; r++) { const step = new X.Mesh(new X.BoxGeometry(70, 1, 2.2), [lam('#3a3a44'), lam('#3a3a44'), lam('#ffffff', { map: crowd }), lam('#3a3a44'), lam('#ffffff', { map: crowd }), lam('#3a3a44')]); step.position.set(0, 0.5 + r, -r * 2.2); step.scale.y = 1 + r * 0.0; step.castShadow = true; stand.add(step); }
    const roof = new X.Mesh(new X.BoxGeometry(72, 0.3, 10), lam('#e8e8ee')); roof.position.set(0, 6.5, -3.3); roof.castShadow = true; stand.add(roof);
    const sp = T.pts[Math.floor(T.N * 0.04)], mx = BOX.x + BOX.w / 2, my = BOX.y + BOX.h / 2;
    const side = Math.sign((sp.x - mx) * sp.nx + (sp.y - my) * sp.ny) || 1; // The outside of the start straight.
    stand.position.set((sp.x + sp.nx * side * (WALL + 70)) * SC, 0, (sp.y + sp.ny * side * (WALL + 70)) * SC);
    stand.rotation.y = Math.atan2(-side * sp.nx, -side * sp.ny); // Its front (with the crowd) faces the track.
    S.add(stand);
    // Hills far away, in the haze.
    const cx = (BOX.x + BOX.w / 2) * SC, cz = (BOX.y + BOX.h / 2) * SC, rnd = seeded(9), hills = [], peaks = [], snow = [];
    for (let i = 0; i < 22; i++) { const a = i / 22 * TAU + rnd() * 0.2, d = 175 + rnd() * 40, s = 40 + rnd() * 40; hills.push({ x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d, y: -s * 0.25, sx: s, sy: s * (0.35 + rnd() * 0.25), sz: s * 0.8, ry: rnd() * 3, c: ['#5f9455', '#6a9d5c', '#587f4c'][i % 3] }); }
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU + rnd() * 0.25, d = 290 + rnd() * 50, s = 60 + rnd() * 60, hh = s * (0.7 + rnd() * 0.5), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, ry = rnd() * 3;
      peaks.push({ x, z, y: hh / 2 - 3, sx: s, sy: hh, sz: s, ry });
      snow.push({ x, z, y: hh - 3 - hh * 0.14, sx: s * 0.29, sy: hh * 0.29, sz: s * 0.29, ry });
    }
    inst(new X.IcosahedronGeometry(1, 1), lam('#ffffff', { flatShading: true }), hills, false);
    inst(new X.ConeGeometry(1, 1, 9), G3.mountM = lam('#8a9fb8', { flatShading: true, fog: false }), peaks, false);
    inst(new X.ConeGeometry(1, 1, 9), G3.snowM = lam('#f2f5fa', { flatShading: true, fog: false }), snow, false);
    // Advertising boards behind the wall along the straights.
    const ads = ['JURTU.COM', 'DRIFT KING', 'GO SIDEWAYS', 'TYRE SMOKE', 'FULL SEND', 'PIZZA VAN'], adCol = [['#1a1330', '#ff5d8f'], ['#ffd23a', '#1a1330'], ['#5ce1e6', '#10223a'], ['#f4f4f4', '#e8473a'], ['#e8473a', '#ffffff'], ['#f4f1e8', '#e8473a']];
    let made = 0, lastAd = -99;
    for (let i = 0; i < T.N && made < 12; i += 3) {
      let ok = i - lastAd > 60;
      for (let j = -14; ok && j <= 14; j++) if (Math.abs(T.pts[(i + j + T.N) % T.N].k) > 1 / 900) ok = false;
      if (!ok) continue;
      const p = T.pts[i], sd = made % 2 ? 1 : -1, d = (WALL + 16) * sd, bx = p.x + p.nx * d, bz = p.y + p.ny * d;
      if (PROPS.some((o) => (o.x - bx) ** 2 + (o.y - bz) ** 2 < (o.r + 60) ** 2)) continue;
      const k = made % ads.length, [bg, fg] = adCol[k];
      const t = tex(512, 96, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = 'bold 58px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ads[k], w / 2, h / 2 + 3); g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6); });
      const adM = lam('#ffffff', { map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0 }); G3.adMats.push(adM);
      const bd = new X.Mesh(new X.BoxGeometry(8, 1.5, 0.15), [postM, postM, postM, postM, adM, adM]);
      bd.position.set(bx * SC, 1.75, bz * SC); bd.rotation.y = Math.atan2(-p.ty, p.tx); bd.castShadow = true; S.add(bd);
      for (const o of [-3.4, 3.4]) { const leg = new X.Mesh(new X.BoxGeometry(0.14, 1.1, 0.14), postM); leg.position.set(bx * SC + p.tx * o, 0.55, bz * SC + p.ty * o); S.add(leg); }
      made++; lastAd = i;
    }
    // Clip markers: a yellow cone and a ring on the road.
    G3.clips = T.corners.map((k) => {
      const ringM = layer(new X.MeshBasicMaterial({ color: '#ffd23a', transparent: true, opacity: 0.45, depthWrite: false }), 8);
      const ring = new X.Mesh(new X.RingGeometry(CLIP_R * SC * 0.82, CLIP_R * SC, 32), ringM);
      ring.rotation.x = -Math.PI / 2; ring.position.set(k.x * SC, 0.04, k.y * SC); S.add(ring);
      const coneM = lam('#ffd23a', { emissive: '#ffb000', emissiveIntensity: 0.35 });
      const cone = new X.Mesh(new X.ConeGeometry(0.32, 0.9, 12), coneM); cone.position.set(k.x * SC, 0.45, k.y * SC); cone.castShadow = true; S.add(cone);
      return { ringM, coneM };
    });
    // Skid marks: up to SKIDS dark quads on the road, reused round and round.
    const SKIDS = 3000, spos = new Float32Array(SKIDS * 12), sidx = new Uint32Array(SKIDS * 6);
    for (let q = 0; q < SKIDS; q++) sidx.set([q * 4, q * 4 + 2, q * 4 + 1, q * 4 + 1, q * 4 + 2, q * 4 + 3], q * 6);
    const sg = new X.BufferGeometry(); sg.setAttribute('position', new X.BufferAttribute(spos, 3)); sg.setIndex(new X.BufferAttribute(sidx, 1));
    const skidMesh = new X.Mesh(sg, layer(new X.MeshBasicMaterial({ color: '#141418', transparent: true, opacity: 0.42, depthWrite: false, side: X.DoubleSide }), 9));
    skidMesh.frustumCulled = false; S.add(skidMesh);
    G3.skid = { pos: spos, n: 0, max: SKIDS, geo: sg, dirty: false };
    // Smoke puffs.
    const puffTex = tex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
    G3.puffs = [];
    for (let k = 0; k < 160; k++) { const p = new X.Sprite(new X.SpriteMaterial({ map: puffTex, color: '#eeeef2', transparent: true, depthWrite: false })); p.visible = false; S.add(p); G3.puffs.push(p); }
    G3.player = null;
  }
  function clearSkids3D() { if (!G3) return; G3.skid.pos.fill(0); G3.skid.n = 0; G3.skid.geo.attributes.position.needsUpdate = true; }
  // One piece of skid mark from (x0, y0) to (x1, y1), in game pixels.
  function skid3D(x0, y0, x1, y1) {
    if (!G3) return;
    const s = G3.skid, dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy);
    if (l < 0.5) return;
    const w = 2.2 / l, nx = -dy * w, ny = dx * w, q = s.n % s.max;
    s.pos.set([(x0 + nx) * SC, 0.045, (y0 + ny) * SC, (x0 - nx) * SC, 0.045, (y0 - ny) * SC, (x1 + nx) * SC, 0.045, (y1 + ny) * SC, (x1 - nx) * SC, 0.045, (y1 - ny) * SC], q * 12);
    s.n++; s.dirty = true;
  }

  // Car shapes seen from the side. x runs along the car from the back (-0.5) to the front (0.5) of its length, y is
  // metres up. top: the body's outline over the top, from the bottom of the back to the bottom of the front (the
  // bottom edge with the wheel arches is added). cab: the cabin (windows and roof). fw, rw: the front and back axles.
  const SHAPES = {
    hatch: { top: [[-0.5, 0.4], [-0.5, 0.8], [-0.47, 0.86], [0.2, 0.88], [0.42, 0.8], [0.5, 0.68], [0.5, 0.4], [0.46, 0.3]],
      cab: [[-0.46, 0.84], [-0.42, 1.34], [-0.33, 1.42], [0.02, 1.42], [0.24, 0.86]], fw: 0.31, rw: -0.31, wr: 0.36, cabW: 0.8 },
    coupe: { top: [[-0.5, 0.4], [-0.5, 0.8], [-0.46, 0.86], [-0.3, 0.88], [0.14, 0.87], [0.42, 0.77], [0.5, 0.64], [0.5, 0.4], [0.46, 0.3]],
      cab: [[-0.37, 0.85], [-0.19, 1.27], [-0.08, 1.31], [0.02, 1.3], [0.2, 0.85]], fw: 0.31, rw: -0.31, wr: 0.36, cabW: 0.78 },
    muscle: { top: [[-0.5, 0.42], [-0.5, 0.86], [-0.46, 0.92], [-0.25, 0.93], [0.1, 0.92], [0.46, 0.88], [0.5, 0.8], [0.5, 0.42], [0.47, 0.3]],
      cab: [[-0.28, 0.9], [-0.16, 1.33], [-0.08, 1.36], [0.0, 1.35], [0.13, 0.9]], fw: 0.31, rw: -0.31, wr: 0.38, cabW: 0.8 },
    van: { top: [[-0.5, 0.4], [-0.5, 1.04], [0.24, 1.04], [0.44, 0.94], [0.5, 0.82], [0.5, 0.4], [0.46, 0.3]],
      cab: [[-0.5, 1.0], [-0.5, 2.0], [-0.47, 2.06], [0.12, 2.06], [0.28, 1.02]], fw: 0.33, rw: -0.31, wr: 0.38, cabW: 1 },
    wedge: { top: [[-0.5, 0.4], [-0.5, 0.74], [-0.45, 0.79], [-0.18, 0.77], [0.1, 0.69], [0.44, 0.5], [0.5, 0.44], [0.5, 0.36], [0.46, 0.28]],
      cab: [[-0.28, 0.7], [-0.19, 1.06], [-0.08, 1.12], [0.03, 1.11], [0.3, 0.56]], fw: 0.32, rw: -0.3, wr: 0.36, cabW: 0.76 },
  };
  // Keeps the part of a polygon where f(point) >= 0.
  function clipPoly(poly, f) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
      if (fa >= 0) out.push(a);
      if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    return out;
  }
  // Smooth shading across soft edges (the rounded bevels), keeping hard edges where faces meet at more than crease.
  function smooth(geo, crease = 0.6) {
    const pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count, map = new Map(), fn = [];
    const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < n; i += 3) {
      a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
      const f = new THREE.Vector3().subVectors(c, b).cross(v.subVectors(a, b)).normalize();
      fn.push(f, f, f);
    }
    for (let i = 0; i < n; i++) {
      const k = Math.round(pos.getX(i) * 1e3) + ',' + Math.round(pos.getY(i) * 1e3) + ',' + Math.round(pos.getZ(i) * 1e3);
      if (!map.has(k)) map.set(k, []); map.get(k).push(i);
    }
    const cos = Math.cos(crease);
    for (const list of map.values()) for (const i of list) {
      v.set(0, 0, 0);
      for (const j of list) if (fn[i].dot(fn[j]) > cos) v.add(fn[j]);
      v.normalize(); nor.setXYZ(i, v.x, v.y, v.z);
    }
    nor.needsUpdate = true;
  }
  // A side-on shape pushed out sideways to width w (centred, or at z), with rounded edges.
  function extrude(poly, w, bevel, mat, parent, z = 0, lift = 0) {
    const X = THREE, d = Math.max(0.01, w - bevel * 2);
    const g = new X.ExtrudeGeometry(new X.Shape(poly.map(([x, y]) => new X.Vector2(x, y))),
      { depth: d, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.85, bevelSegments: bevel > 0 ? 3 : 0, steps: 1, curveSegments: 4 });
    g.translate(0, lift, z - d / 2);
    smooth(g);
    const m = new X.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  }
  // Where a horizontal line at y crosses the outline: the frontmost (dir 1) or backmost (dir -1) x.
  function edgeX(poly, y, dir) {
    let best = null;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if ((a[1] - y) * (b[1] - y) > 0 || a[1] === b[1]) continue;
      const x = a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]);
      if (best === null || x * dir > best * dir) best = x;
    }
    return best ?? 0;
  }
  let carTex = null;
  function carTextures() {
    if (carTex) return carTex;
    carTex = {
      // A five-spoke wheel.
      rim: tex(128, 128, (g, w) => {
        g.fillStyle = '#2a2d34'; g.fillRect(0, 0, w, w);
        g.translate(64, 64);
        g.fillStyle = '#d9dde4'; g.beginPath(); g.arc(0, 0, 62, 0, TAU); g.fill();
        g.fillStyle = '#23262d'; g.beginPath(); g.arc(0, 0, 52, 0, TAU); g.fill();
        g.fillStyle = '#c9ced6';
        for (let i = 0; i < 5; i++) { g.save(); g.rotate(i * TAU / 5); g.beginPath(); g.moveTo(-9, 0); g.lineTo(-6, -54); g.lineTo(6, -54); g.lineTo(9, 0); g.fill(); g.restore(); }
        g.beginPath(); g.arc(0, 0, 16, 0, TAU); g.fill();
        g.fillStyle = '#7d828c'; g.beginPath(); g.arc(0, 0, 6, 0, TAU); g.fill();
      }),
      // A soft dark patch under the car (its shadow on the ground, even with shadows off).
      blob: tex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 6, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }),
      glow: tex(64, 64, (c) => { const gr = c.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64); }),
      plate: tex(128, 32, (g, w, h) => { g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, w, h); g.strokeStyle = '#1b1b22'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4); g.fillStyle = '#1b1b22'; g.font = 'bold 22px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('DR1FT', w / 2, h / 2 + 1); }),
    };
    return carTex;
  }

  // A car: a rounded body with wheel arches, a glass cabin with a roof, lights, mirrors and wheels. Points along +x.
  // Returns the parts that move.
  function buildCar(s) {
    const X = THREE, g = new X.Group(), body = new X.Group(); g.add(body);
    const M = SHAPES[s.model] || SHAPES.hatch, L = s.L * SC, Wd = s.Wd * SC * 0.9, van = s.model === 'van', tx = carTextures();
    const paint = new X.MeshPhysicalMaterial({ color: s.body, metalness: 0.25, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.06 });
    const glass = new X.MeshPhysicalMaterial({ color: '#0c1422', metalness: 0.4, roughness: 0.12, clearcoat: 0.6, clearcoatRoughness: 0.12 });
    const black = new X.MeshStandardMaterial({ color: '#15161b', roughness: 0.7 }), trim = new X.MeshStandardMaterial({ color: s.trim, roughness: 0.45, metalness: 0.2 });
    const accent = s.hood ? new X.MeshPhysicalMaterial({ color: s.hood, metalness: 0.2, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }) : null;
    const P = (pts) => pts.map(([x, y]) => [x * L, y]);
    const top = P(M.top), cab = P(M.cab), fw = M.fw * L, rw = M.rw * L, wr = M.wr, by = 0.3;
    // The body: the top line, then along the bottom with an arch over each wheel.
    const out = top.slice(), ar = wr + 0.14;
    for (const ax of [fw, rw]) {
      const t0 = Math.asin((by - wr) / ar);
      for (let k = 0; k <= 12; k++) { const t = t0 + (Math.PI - 2 * t0) * k / 12; out.push([ax + ar * Math.cos(t), wr + ar * Math.sin(t)]); }
    }
    out.push([top[0][0] + 0.04, by]);
    extrude(out, Wd, 0.08, paint, body);
    // Dark wheel wells and underside, so the arches don't show daylight.
    const box = (w, h, d, m, x, y, z, parent = body) => { const b = new X.Mesh(new X.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; parent.add(b); return b; };
    for (const ax of [fw, rw]) box(ar * 2, ar * 0.9, Wd - 0.68, black, ax, wr + ar * 0.3, 0);
    box(L * 0.92, 0.12, Wd * 0.6, black, 0, 0.3, 0);
    const belt = Math.min(...cab.map((p) => p[1])), roofY = Math.max(...cab.map((p) => p[1])), cabW = Wd * M.cabW;
    // The cabin: glass all round with a roof and pillars in the body colour (the van's is all body colour, with windows).
    extrude(cab, cabW, 0.07, van ? paint : glass, body);
    if (van) {
      // Windscreen along the sloping front, and side windows by the driver.
      const a = cab[4], b = cab[3], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, nx = uy, ny = -ux;
      const ws = [[a[0] + ux * 0.12, a[1] + uy * 0.12], [b[0] - ux * 0.12, b[1] - uy * 0.12]];
      extrude([ws[0], ws[1], [ws[1][0] + nx * 0.09, ws[1][1] + ny * 0.09], [ws[0][0] + nx * 0.09, ws[0][1] + ny * 0.09]], cabW * 0.86, 0.02, glass, body);
      extrude([[0.0, 1.24], [0.0, 1.86], [0.12 * L - 0.02, 1.86], [0.22 * L, 1.24]], cabW + 0.04, 0, glass, body);
      box(L * 0.7, 0.16, Wd + 0.03, trim, -0.15 * L, 0.84, 0); // A red band along the side.
      const signT = tex(256, 64, (c, w, h) => { c.fillStyle = s.trim; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = 'bold 44px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.sign || '', w / 2, h / 2 + 2); });
      const sm = new X.MeshStandardMaterial({ map: signT, roughness: 0.5 });
      const sgn = new X.Mesh(new X.BoxGeometry(0.3, 0.55, 1.6), [trim, trim, trim, trim, sm, sm]);
      sgn.rotation.y = Math.PI / 2; sgn.position.set(-L * 0.1, roofY + 0.36, 0); sgn.castShadow = true; body.add(sgn);
    } else {
      const roof = clipPoly(cab, (p) => p[1] - (roofY - 0.06)).map(([x, y]) => [x, y]);
      extrude(roof, cabW + 0.04, 0.075, s.roof ? accent : paint, body, 0, 0.012);
      const mx = (Math.min(...roof.map((p) => p[0])) + Math.max(...roof.map((p) => p[0]))) / 2;
      box(0.13, roofY - belt - 0.02, cabW + 0.02, s.roof ? accent : paint, mx - 0.1, (roofY + belt) / 2, 0); // B pillar.
    }
    // A bonnet in a second colour, and racing stripes over everything.
    if (accent) {
      const hood = clipPoly(clipPoly(out, (p) => p[0] - edgeX(cab, belt + 0.01, 1) + 0.05), (p) => p[1] - (belt - 0.12));
      extrude(hood, Wd * 0.9, 0, accent, body, 0, 0.075);
    }
    if (s.stripes) for (const z of [-0.24, 0.24]) {
      extrude(clipPoly(out, (p) => p[1] - (belt - 0.1)), 0.22, 0, trim, body, z, 0.078);
      extrude(clipPoly(cab, (p) => p[1] - (roofY - 0.04)), 0.22, 0, trim, body, z, 0.085);
    }
    if (s.model === 'muscle') box(0.7, 0.12, 0.6, black, L * 0.22, 0.99, 0); // Bonnet scoop.
    if (s.spoiler) {
      const rx = top[1][0] + 0.18, ry = top[2][1] + 0.08;
      extrude([[0, 0], [0.32, 0.015], [0.34, 0.05], [0.02, 0.07]], Wd * 0.84, 0.015, trim, body).position.set(rx - 0.12, ry + 0.2, 0);
      for (const z of [-0.3, 0.3]) box(0.08, 0.22, 0.06, trim, rx + 0.03, ry + 0.1, z * Wd);
    }
    // Lights, grille, number plate, mirrors, exhaust.
    const ly = van ? 0.72 : s.model === 'wedge' ? 0.48 : 0.66, fx = edgeX(out, ly, 1), bx = edgeX(out, ly + 0.06, -1);
    const headM = new X.MeshStandardMaterial({ color: '#fffbe6', emissive: '#fff4c8', emissiveIntensity: 0.9, roughness: 0.2 });
    const tailM = new X.MeshStandardMaterial({ color: '#7a0d16', emissive: '#ff1a2a', emissiveIntensity: 0.25, roughness: 0.3 });
    for (const z of [-1, 1]) {
      box(0.1, s.model === 'wedge' ? 0.08 : 0.13, Wd * 0.2, headM, fx + 0.04, ly, z * Wd * 0.32);
      box(0.1, 0.13, Wd * 0.24, tailM, bx - 0.03, ly + 0.06, z * Wd * 0.32);
      if (!van) box(0.18, 0.1, 0.14, paint, edgeX(cab, belt + 0.05, 1) - 0.12, belt + 0.1, z * (cabW / 2 + 0.11)); // Mirror.
    }
    box(0.08, 0.14, Wd * 0.36, black, edgeX(out, ly - 0.16, 1) + 0.04, ly - 0.16, 0); // Grille.
    const plate = new X.Mesh(new X.PlaneGeometry(0.52, 0.13), new X.MeshStandardMaterial({ map: tx.plate, roughness: 0.6 }));
    plate.rotation.y = -Math.PI / 2; plate.position.set(edgeX(out, ly - 0.12, -1) - 0.085, ly - 0.12, 0); body.add(plate);
    const pipe = new X.Mesh(new X.CylinderGeometry(0.06, 0.06, 0.25, 10), new X.MeshStandardMaterial({ color: '#9aa0aa', metalness: 0.9, roughness: 0.3 }));
    pipe.rotation.z = Math.PI / 2; pipe.position.set(edgeX(out, 0.4, -1) - 0.04, 0.32, Wd * 0.3); body.add(pipe);
    // Red glow behind the tail lights when braking.
    const glowM = new X.SpriteMaterial({ map: tx.glow, color: '#ff2030', transparent: true, opacity: 0, depthWrite: false, blending: X.AdditiveBlending });
    for (const z of [-1, 1]) { const sp = new X.Sprite(glowM); sp.scale.set(0.8, 0.5, 1); sp.position.set(bx - 0.15, ly + 0.06, z * Wd * 0.32); body.add(sp); }
    // Neon under the car.
    if (s.glow) {
      const glow = new X.Mesh(new X.PlaneGeometry(L * 1.5, Wd * 2.2), new X.MeshBasicMaterial({ map: tx.glow, color: s.glow, transparent: true, opacity: 0.8, depthWrite: false, blending: X.AdditiveBlending }));
      glow.rotation.x = -Math.PI / 2; glow.position.y = 0.07; glow.renderOrder = 3; g.add(glow);
    }
    const blob = new X.Mesh(new X.PlaneGeometry(L * 1.18, Wd * 1.45), new X.MeshBasicMaterial({ map: tx.blob, color: '#000000', transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; blob.renderOrder = 2; g.add(blob);
    // Wheels: the front pair turns with the steering, all four roll.
    const tyreG = new X.CylinderGeometry(wr, wr, 0.3, 22); tyreG.rotateX(Math.PI / 2);
    const rimG = new X.CylinderGeometry(wr * 0.68, wr * 0.68, 0.31, 22); rimG.rotateX(Math.PI / 2);
    const tyreM = new X.MeshStandardMaterial({ color: '#141417', roughness: 0.92 });
    const rimSide = new X.MeshStandardMaterial({ color: '#8d929b', metalness: 0.8, roughness: 0.35 }), rimFace = new X.MeshStandardMaterial({ map: tx.rim, metalness: 0.7, roughness: 0.3 });
    const wheels = [], fronts = [];
    for (const [ax, front] of [[fw, true], [rw, false]]) {
      for (const sd of [-1, 1]) {
        const piv = new X.Group(); piv.position.set(ax, wr, sd * (Wd / 2 - 0.17));
        const w = new X.Group(), t = new X.Mesh(tyreG, tyreM); t.castShadow = true; w.add(t); w.add(new X.Mesh(rimG, [rimSide, rimFace, rimFace]));
        piv.add(w); g.add(piv); wheels.push(w); if (front) fronts.push(piv);
      }
    }
    return { g, body, wheels, fronts, tailM, glowM };
  }
  function carFor(spec) {
    let c = G3.cars.get(spec.name);
    if (!c) { c = buildCar(spec); G3.cars.set(spec.name, c); }
    return c;
  }
  // Moves a 3D car to match a game car.
  function poseCar(m, c, dt) {
    m.g.position.set(c.x * SC, 0, c.y * SC); m.g.rotation.y = -c.h;
    for (const f of m.fronts) f.rotation.y = -(c.steer || 0) * 0.45;
    const roll = (c.wheel || 0) * SC / 0.34;
    for (const w of m.wheels) w.rotation.z = -roll;
    // The body leans out of a turn and dips under braking.
    const sp = Math.hypot(c.vx || 0, c.vy || 0);
    const lean = clamp((c.w || 0) * sp * 0.00016, -0.07, 0.07), dip = c.brake || c.hand ? -0.025 : 0.01;
    m.body.rotation.x += (lean - m.body.rotation.x) * Math.min(1, 8 * dt);
    m.body.rotation.z += (dip - m.body.rotation.z) * Math.min(1, 8 * dt);
    const lit = c.brake || c.hand;
    m.tailM.emissiveIntensity = lit ? 1.8 : m.tailBase || 0.25; m.glowM.opacity = lit ? 0.85 : 0;
  }

  function buildGarage() {
    const X = THREE, S = new X.Scene();
    S.add(new X.HemisphereLight('#f0e6ff', '#2a1a3a', 1.1));
    const key = new X.DirectionalLight('#ffffff', 2.6); key.position.set(4, 8, 5); S.add(key);
    const rim = new X.DirectionalLight('#ff5d8f', 2.2); rim.position.set(-6, 3, -4); S.add(rim);
    const rim2 = new X.DirectionalLight('#5ce1e6', 1.4); rim2.position.set(7, 2, -5); S.add(rim2);
    // A studio for the paint to reflect: a dark room with big soft lights and a pink and a cyan strip light.
    const env = new X.Scene();
    env.add(new X.Mesh(new X.SphereGeometry(30, 24, 12), new X.MeshBasicMaterial({ color: '#160f26', side: X.BackSide })));
    const panel = (w, h, c, x, y, z) => { const m = new X.Mesh(new X.PlaneGeometry(w, h), new X.MeshBasicMaterial({ color: c, side: X.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    panel(18, 7, new X.Color(5, 5, 5.4), 0, 15, 5); panel(10, 5, new X.Color(3, 3, 3.3), 14, 6, 9);
    panel(30, 1.4, new X.Color(4.5, 1.2, 2.4), -12, 3, -12); panel(30, 1.4, new X.Color(1, 3.2, 3.6), 13, 2, -11);
    S.environment = envFrom(env);
    const disk = new X.Mesh(new X.CylinderGeometry(4.2, 4.3, 0.2, 64), new X.MeshStandardMaterial({ color: '#2a1f42', roughness: 0.28, metalness: 0.55 }));
    disk.position.y = -0.1; S.add(disk);
    const pool = new X.Mesh(new X.CircleGeometry(4, 48), new X.MeshBasicMaterial({ map: tex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,190,230,0.35)'); gr.addColorStop(1, 'rgba(255,190,230,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }), transparent: true, depthWrite: false, blending: X.AdditiveBlending }));
    pool.rotation.x = -Math.PI / 2; pool.position.y = 0.01; S.add(pool);
    const ring = new X.Mesh(new X.TorusGeometry(4.25, 0.07, 8, 96), new X.MeshBasicMaterial({ color: '#ff5d8f', toneMapped: false })); ring.rotation.x = Math.PI / 2; S.add(ring);
    const cam = new X.PerspectiveCamera(30, W / H, 1, 120);
    cam.position.set(0, 13, 27); cam.lookAt(0, 0.6, 0);
    cam.setViewOffset(W, H, 0, -40, W, H); // Shift the picture down so the car sits on the drawn turntable.
    G3.garage = { scene: S, cam, holder: new X.Group() };
    S.add(G3.garage.holder);
  }
  // Draws the 3D picture to the arcade canvas. size: how many pixels wide to draw (smaller on slow phones).
  function blit(scene, cam) {
    const R = G3.R, cw = Math.min(ctx.canvas.width, G3.q === 2 ? 900 : G3.q === 1 ? 620 : 440), ch = Math.round(cw * H / W);
    if (G3.cw !== cw) { G3.cw = cw; R.setSize(cw, ch, false); }
    R.render(scene, cam);
    ctx.drawImage(R.domElement, 0, 0, W, H);
  }
  function drawGarage3D(spec, t, locked) {
    const gar = G3.garage, m = carFor(spec);
    if (gar.car !== m) { if (gar.car) gar.holder.remove(gar.car.g); gar.holder.add(m.g); gar.car = m; if (G3.player === m) G3.player = null; }
    m.g.position.set(0, 0, 0); m.g.rotation.y = t * 0.6;
    for (const f of m.fronts) f.rotation.y = Math.sin(t * 1.3) * 0.35;
    m.body.rotation.set(0, 0, 0);
    m.tailM.emissiveIntensity = 0.25; m.glowM.opacity = 0;
    m.g.visible = true;
    const was = G3.R.shadowMap.enabled; G3.R.shadowMap.enabled = false;
    G3.R.toneMappingExposure = 1.25;
    blit(gar.scene, gar.cam);
    G3.R.shadowMap.enabled = was;
    if (locked) { ctx.fillStyle = 'rgba(13,10,21,0.55)'; ctx.beginPath(); ctx.arc(W / 2, 400, 150, 0, TAU); ctx.fill(); }
  }
  // Slow phones step down: 1 drops the shadows and draws a smaller picture, 0 also draws less far away.
  function quality(q) {
    G3.q = q; G3.watch = 0; G3.lag = 1 / 60;
    G3.sun.castShadow = q >= 2;
    const tf = TIMES[Math.max(0, G3.time)].fogFar; G3.scene.fog.far = q >= 1 ? tf : Math.min(170, tf);
    G3.cam.far = q >= 1 ? 600 : 220; G3.cam.updateProjectionMatrix();
    G3.dome.scale.setScalar(q >= 1 ? 1 : 200 / 480);
  }
  function render3D(gm) {
    const now = performance.now(), fdt = G3.last ? Math.min(0.1, (now - G3.last) / 1000) : 1 / 60; G3.last = now;
    if (fdt > 0) { G3.watch += fdt; G3.lag = G3.lag * 0.96 + fdt * 0.04; if (G3.watch > 3 && G3.lag > 1 / 40 && G3.q > 0) quality(G3.q - 1); }
    setTime(gm.tod || 0);
    const S = G3.scene, c = gm.car, m = carFor(c.spec), td = TIMES[G3.time];
    if (G3.player !== m) {
      if (G3.player) S.remove(G3.player.g);
      if (G3.garage && G3.garage.car === m) { G3.garage.holder.remove(m.g); G3.garage.car = null; }
      S.add(m.g); G3.player = m;
      const L = c.spec.L * SC; m.g.add(G3.head); m.g.add(G3.head.target); G3.head.position.set(L * 0.4, 0.8, 0); G3.head.target.position.set(L * 0.4 + 16, 0, 0);
    }
    m.tailBase = 0.25 + td.head * 0.6;
    poseCar(m, c, fdt);
    // Smoke from the game's puffs.
    for (let k = 0; k < G3.puffs.length; k++) {
      const p = G3.puffs[k], f = gm.fx[k];
      if (!f) { p.visible = false; continue; }
      const a = f.life / f.max;
      p.visible = true; p.position.set(f.x * SC, (f.c ? 0.6 : 0.35) + a * (f.c ? 0.6 : 1.4), f.y * SC);
      p.scale.setScalar(f.r * SC * (f.c ? 2 : 2.6));
      p.material.color.set(f.c || td.smoke); p.material.opacity = (f.c ? 1 : 0.55) * (1 - a);
    }
    if (G3.skid.dirty) { G3.skid.geo.attributes.position.needsUpdate = true; G3.skid.dirty = false; }
    // Clip markers glow; a taken one turns green.
    G3.clips.forEach((k, i) => {
      const done = gm.clips.has(i + 1), pulse = 0.5 + 0.5 * Math.sin(gm.t * 6 + i);
      k.ringM.color.set(done ? '#b8e65c' : '#ffd23a'); k.ringM.opacity = done ? 0.35 : 0.3 + pulse * 0.3;
      k.coneM.color.set(done ? '#b8e65c' : '#ffd23a');
    });
    // The camera.
    const v = VIEWS[gm.view], cam = G3.cam, a = gm.cam.a, cx = c.x * SC, cz = c.y * SC, sp = Math.hypot(c.vx, c.vy);
    const want = new THREE.Vector3(), look = new THREE.Vector3();
    if (v.id === 'top') {
      want.set(cx + c.vx * SC * 0.25, 46, cz + c.vy * SC * 0.25 + 0.01);
      look.set(want.x, 0, want.z);
      cam.up.set(0, 0, -1);
    } else {
      const d = v.d + sp * SC * (v.id === 'high' ? 0.035 : 0.03), hgt = v.h;
      want.set(cx - Math.cos(a) * d, hgt, cz - Math.sin(a) * d);
      look.set(cx + Math.cos(a) * v.look, 0.6, cz + Math.sin(a) * v.look);
      cam.up.set(0, 1, 0);
    }
    if (!G3.camPos || G3.camView !== gm.view || gm.snapCam) { G3.camPos = want.clone(); G3.camLook = look.clone(); G3.camView = gm.view; gm.snapCam = false; }
    const k = Math.min(1, 10 * fdt);
    G3.camPos.lerp(want, k); G3.camLook.lerp(look, k);
    cam.position.copy(G3.camPos); cam.lookAt(G3.camLook);
    G3.dome.position.set(cam.position.x, 0, cam.position.z);
    cam.fov = v.id === 'top' ? 50 : 62 + clamp(sp / 600, 0, 1) * 8; cam.aspect = W / H; cam.updateProjectionMatrix();
    // The sun's shadow box follows the car.
    G3.sun.position.set(cx + td.sunDir[0], td.sunDir[1], cz + td.sunDir[2]); G3.sun.target.position.set(cx, 0, cz);
    G3.R.toneMappingExposure = td.exp;
    blit(S, cam);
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
