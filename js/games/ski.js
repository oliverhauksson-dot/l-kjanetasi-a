/* Endless Ski. Loaded on demand by js/arcade.js the first time the game is opened.
   Real 3D, made with three.js (js/vendor/three.module.min.js), which is only downloaded for this game.
   The 3D picture is drawn on its own hidden canvas and copied into the game screen every frame,
   with the score and speed drawn on top, so it works with the shared game screen like every other game.

   The mountain is an endless valley: a wide snowy floor between steep rocky sides, with forest on the
   lower slopes, and a terrain park with kickers that throw you into the air. It is built in 60 m long pieces
   (chunks) that are made just ahead of you and thrown away behind you.
   Units are metres. d is how far down the mountain, x is left/right. In three.js, z = -d. */
(() => {
  const { ctx, rand, clamp, sfx, setScore, over, tween } = Arcade;
  const font = (px) => '700 ' + px + 'px "Archivo Wide", "Archivo", "Arial Black", sans-serif'; // It takes the room the pixel letters took (see fonts/fonts.css).
  const THREE_URL = new URL('../vendor/three.module.min.js', document.currentScript.src).href;
  let T = null, failed = false;

  // Wide on a computer or a sideways phone, tall on an upright phone. Picked when the game opens.
  let W = 450, H = 600, locked = false;
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches; // A phone or tablet: show touch hints.
  const CL = 60, CHUNKS = 9;       // Chunk length, and how many are kept (about 500 m ahead).
  // Terrain grid points across a chunk (metres from the middle: every 2 m on the run, further apart up the sides) and along it.
  const COLS = []; for (let u = -28; u <= 28; u += 2) COLS.push(u);
  for (let k = 1; k <= 12; k++) { const u = 28 + 142 * Math.pow(k / 12, 1.6); COLS.push(u); COLS.unshift(-u); }
  const NU = COLS.length, ND = 31;
  const SLOPE = 0.22;              // The mountain drops 22 cm every metre.
  const FLOOR = 27;                // Half the width of the valley floor.
  const G = 9.81;                  // Real gravity, m/s².
  const CYCLE = 1800;              // Metres from one morning to the next.
  const RAILS = ['50-50', 'BOARDSLIDE', 'LIPSLIDE', 'NOSE PRESS', 'TAIL PRESS'], BOXES = ['BOX SLIDE', 'BOARDSLIDE', '50-50', 'NOSE PRESS'];
  const SIDEWAYS = ['BOARDSLIDE', 'LIPSLIDE', 'BOX SLIDE']; // Slides done with the skis across the rail.
  /* The whole run is one endless terrain park, built from sections one after another. You stand on a flat shelf at the top (from
     SHELF to EDGE_D), drop in over its edge, and the first section starts at PARK_AT, at the foot of the drop. The fence starts
     at the shelf. */
  const SHELF = -20, EDGE_D = 4, PARK_AT = 66;
  const inPark = (d) => d >= SHELF;
  const FENCE = FLOOR - 0.9; // The safety fence along both sides of the park.
  const LIFT_SPAN = 48; // Metres between chairlift towers.
  const MAX_FANS = 700;
  const HIP_THROW = 5.5; // How hard a side hit throws you towards the middle.
  /* The halfpipe. Going up a wall costs speed and coming down it gives it back, like a ball in a bowl. On the flat you steer at
     the next wall (PIPE_LINE radians across the hill, turning PIPE_TURN a second), and at the coping you pump (PIPE_PUMP m/s)
     for what the snow and the air took. Up and down the walls all the time, you go down the hill slower (PIPE_DRAG). */
  const PIPE_LINE = 0.7, PIPE_TURN = 2.2, PIPE_PUMP = 1.6, PIPE_DRAG = 1.7;
  /* ---------- Park physics ----------
     Speed comes from the hill, not from a number that says how fast you should go. Gravity pulls you down the slope, the snow
     rubs a little (MU), and the air pushes back with the square of your speed. cruise(d) is the speed where the three balance
     on the plain slope when you stand up; steeper snow, a tuck, a kicker or the brakes all move you away from it.
     Tucked, you only have TUCK_DRAG of the air drag. S skids the skis sideways (BRAKE_DEC m/s²). A hard carve scrubs EDGE_DEC m/s².
     Slower than SKATE_V you push with your poles, so nobody ever stands still. */
  const MU = 0.045, TUCK_DRAG = 0.45, BRAKE_DEC = 6.5, BRAKE_MIN = 5, EDGE_DEC = 0.9, SKATE_V = 9;
  /* Tricks. A pop (ollie) pushes you off the snow at OLLIE m/s, up to CHARGE_POP more with a full charge. On a kicker the
     curve of the snow has used some of your legs already, so there a pop is worth LIP_POP of that. */
  const OLLIE = 2.6, LIP_POP = 0.62, RAIL_POP = 3.3, SWAP_T = 0.35;
  /* Spins and flips have momentum. You throw them at the lip: in the first THROW_T seconds in the air you can put the most
     into them, later only a little more. Hold the key and you stay small and turn fast; let go and you open up, which slows the
     turn to about half. The other way throws your arms against it. Let go in time, and you spot the landing and finish the
     half turn you are in by yourself (see turnBody() and settle()).
     Rates are in radians a second when you are pulled in tight. */
  const SPIN_MAX = 9.6, SPIN_THROW = 42, SPIN_AIR = 13, FLIP_MAX = 7.4, FLIP_THROW = 34, FLIP_AIR = 11, THROW_T = 0.5, OPEN = 1.85;
  /* Corks. FLAT: how much slower a body tips over than it spins. CORK_MIX: how much of a flip you get in while you also throw a spin.
     BOTH_MAX: spin and flip together never have much more in them than one alone. Tilted less than CORK_TILT it counts as a cork.
     A flip key pressed at most THROW_EARLY seconds before the lip already counts, and the last LET_GO seconds the keys do nothing. */
  const FLAT = 2.2, CORK_MIX = 0.66, BOTH_MAX = 1.12, CORK_TILT = 1.22, THROW_EARLY = 0.4, LET_GO = 0.2;
  /* Charged jumps: hold Space (on a phone, swipe up and keep your finger down) to crouch, and let go to pop.
     A full charge takes CHARGE_T seconds and pops CHARGE_POP m/s harder. Let go of a good charge (at least PERFECT_C)
     in the last LIP_WIN metres of a kicker, or up to LATE_POP seconds after leaving it, for a PERFECT POP. */
  const CHARGE_T = 0.55, CHARGE_POP = 2.2, LIP_WIN = 2.2, LATE_POP = 0.14, PERFECT_C = 0.6, PERFECT_PTS = 150, PERFECT_POP = 0.5;
  const LIP_TYPES = ['kick', 'big', 'mega', 'hip'];
  /* Grabs: hold a grab key in the air (1 to 9 pick one, E takes the next one; on a phone, the GRAB button).
     A grab counts once you hold it GRAB_MIN seconds: GRAB_PTS, plus GRAB_RATE for every second, up to GRAB_MAX seconds. */
  const GRAB_MIN = 0.3, GRAB_PTS = 120, GRAB_RATE = 180, GRAB_MAX = 2.5;
  // Park challenges: one in every section of the park, worth CHAL_PTS when you do it before the section ends.
  const CHAL_PTS = 2500;
  /* A shifty: Z (or a quick tap of GRAB on a phone) in the air twists the skis sideways and back in SHIFTY_T seconds,
     for SHIFTY_PTS. Touch down while still twisted (more than SHIFTY_OFF radians) and the landing is sketchy. */
  const SHIFTY_T = 0.45, SHIFTY_PTS = 150, SHIFTY_TW = 1.25, SHIFTY_OFF = 0.6, TAP_T = 0.15;
  /* Carving. Hold left or right and the skis roll onto their edges (EDGE_RATE a second, slower when you are fast). The more
     edge, the tighter the turn: up to TURN_K radians a second for every m/s, but the snow never holds more than GRIP m/s²
     sideways, so fast turns are wider. Sideways you go at most HEAD_MAX times 5 m/s plus 0.3 of your speed.
     Let go and the skis flatten and drift back to the fall line (FALL_LINE a second). */
  const EDGE_RATE = 7, TURN_K = 0.11, GRIP = 21, HEAD_MAX = 1.15, FALL_LINE = 2.4;
  /* Landings. What counts is how hard you hit the snow, not how high you were: come down along a steep landing and it is soft,
     drop into the flat and it is not. The hit is measured as the height of a plain drop that would feel the same.
     Over HEAVY metres your legs can't take it all: you lose speed and the multiplier. Over SLAM metres you go down.
     Deep snow on a roof takes most of it (ROOF_SOFT). Come round less than SIDE_OUT of a half turn off and you ride away;
     more than that, after a real jump, and an edge catches. Leaning over more than LEAN_OUT radians you land on your head or your
     back. In between (over SIDE_OK or LEAN_OK) it is sketchy: you keep SKETCHY of the points. */
  const HEAVY = 5.6, SLAM = 13, ROOF_SOFT = 0.35, SIDE_OK = 0.24, SIDE_OUT = 0.44, LEAN_OK = 0.6, LEAN_OUT = 1.25, SKETCHY = 0.5, CORK_PTS = 150;
  // Camera views: V (or the camera button on a phone) goes to the next one. back and up are metres behind and above you.
  const CAMS = [{ name: 'NORMAL', back: 6.6, up: 2.9, fov: 2 }, { name: 'CLOSE', back: 4.2, up: 1.75, fov: 6 }, { name: 'HIGH', back: 13, up: 8, fov: -4 }];
  const SPIN_PTS = [0, 100, 200, 350, 500, 700, 900];
  // Points for time in the air, a second, and how long a flight must be for the BIG AIR bonus (two times that a second more).
  const AIR_PTS = 65, BIG_AIR = 2.3;
  const CRASH_T = 2.1; // How long you tumble before the run is over.
  const spinPts = (k) => (k < SPIN_PTS.length ? SPIN_PTS[k] : 900 + (k - 6) * 200);


  const times = (n) => (n === 1 ? '' : ['', '', 'DOUBLE ', 'TRIPLE ', 'QUAD '][n] || n + 'X ');
  // What nf flips and n half turns are called (see trick()).
  function trickName(nf, n, cork) {
    const a = Math.abs(nf), s = Math.abs(n) * 180;
    if (!a) return n ? String(s) : '';
    if (!n && !cork) return times(a) + (nf > 0 ? 'FRONTFLIP' : 'BACKFLIP');
    return times(a) + (cork ? (nf > 0 ? 'BIO ' : 'CORK ') : nf > 0 ? 'MISTY ' : 'RODEO ') + (s + 360 * a);
  }

  /* ---------- The mountain ---------- */
  let ph = [0, 0, 0, 0], SEED = 1;
  const hash = (i, j) => {
    let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + SEED) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  function noise(x, y) {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), e = hash(i + 1, j + 1);
    return (a + (b - a) * sx + (c - a) * sy + (a - b - c + e) * sx * sy) * 2 - 1;
  }
  const center = (d) => 30 * Math.sin(d / 260 + ph[0]) + 14 * Math.sin(d / 120 + ph[1]);
  // Rollers: bumpy stretches that come and go. Hit a crest fast and you take off.
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  /* ---------- Slopes ----------
     The mountain is not one even slope. After every section of the park the snow rolls over a crest into a steeper pitch
     (fast enough, and the crest throws you into the air), and the big jumps have real landing hills: a short table, a
     knuckle, then a steep landing that eases back out into the run. Each is a drop: from a to b the snow falls e more per
     metre than the plain slope, easing in over ri metres and back out over ro metres. Drops are planned with the park,
     always ahead of the mountain already built, and never overlap. sum is how much lower all the drops before it have made
     the snow. */
  let DROPS = [];
  const S3 = (t) => t * t * t - (t * t * t * t) / 2; // smooth() added up from 0 to t.
  function dropIn(r, d) { // How much drop r has lowered the snow at d, in metres of full pitch.
    if (d <= r.a) return 0;
    if (d < r.a + r.ri) return r.ri * S3((d - r.a) / r.ri);
    const m = r.b - r.ro;
    if (d < m) return r.ri / 2 + d - r.a - r.ri;
    if (d < r.b) { const t = (d - m) / r.ro; return r.ri / 2 + m - r.a - r.ri + r.ro * (t - S3(t)); }
    return r.ri / 2 + m - r.a - r.ri + r.ro / 2;
  }
  function dropAt(d) { // How much lower than the plain slope the snow is at d.
    let lo = 0, hi = DROPS.length - 1, k = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (DROPS[m].a < d) { k = m; lo = m + 1; } else hi = m - 1; }
    return k < 0 ? 0 : DROPS[k].sum + DROPS[k].e * dropIn(DROPS[k], d);
  }
  function addDrop(a, b, e, ri, ro) {
    const last = DROPS[DROPS.length - 1];
    if (last && a < last.b) a = last.b;
    if (b - a < ri + ro) return;
    DROPS.push({ a, b, e, ri, ro, sum: last ? last.sum + last.e * dropIn(last, last.b) : 0 });
  }
  function height(x, d) {
    const u = x - center(d), t = Math.max(0, Math.abs(u) - FLOOR);
    const side = t < 40 ? 0.02 * t * t : 32 + 1.6 * (t - 40); // The valley sides get steeper, then rise straight on.
    // The park is groomed: only long, soft rolls. The bumps are outside the fence.
    const flat = 1 - 0.72 * clamp((FLOOR + 6 - Math.abs(u)) / 6, 0, 1);
    return -SLOPE * d - dropAt(d) + 0.0016 * u * u + side
      + (noise(x * 0.04, d * 0.04) * 1.4 + noise(x * 0.17, d * 0.17) * 0.3 + noise(x * 0.5, d * 0.35) * 0.06) * flat + t * 0.12 * noise(x * 0.02 + 40, d * 0.02);
  }
  function normalAt(x, d) {
    const e = 0.6, hx = (height(x + e, d) - height(x - e, d)) / (2 * e), hd = (height(x, d + e) - height(x, d - e)) / (2 * e);
    const l = Math.hypot(hx, 1, hd); // In three.js z = -d, so the slope along z is -hd.
    return [-hx / l, 1 / l, hd / l];
  }
  // How steep the mountain is at d, as a drop per metre, without the bumps: the plain slope and the drops.
  const pitchAt = (d) => SLOPE + dropAt(d + 0.5) - dropAt(d - 0.5);
  const level = (d) => clamp(d / 5000, 0, 1);
  // The speed a standing skier settles at on the plain slope: 61 km/h at the top, up to 97 as the snow gets harder and faster,
  // and after 4 km a little more with every kilometre, up to 104.
  const cruise = (d) => 17 + 10 * (1 - Math.exp(-Math.max(0, d) / 3500)) + clamp((d - 4000) / 2500, 0, 2);
  const SIN0 = SLOPE / Math.hypot(1, SLOPE), COS0 = 1 / Math.hypot(1, SLOPE);
  const dragK = (d) => (G * (SIN0 - MU * COS0)) / (cruise(d) * cruise(d)); // The air drag that gives that speed.
  const scrub = (d, v) => 0.5 * Math.max(0, v - 1.15 * cruise(d)); // Well over it, a skier who isn't in a tuck lets the skis skid a little to keep it in hand.

  /* ---------- Building jumps ----------
     Jumps are planned the way a park crew does it. It takes the speed you come in with (want), and picks the angle of the kicker so
     that rolling off the lip without a pop, at that speed, you fly for T seconds and come down just past the knuckle. Then it makes
     the landing long enough for a full pop. Come in slower and you land on the table, come in much faster and you fly past the
     landing into the flat: that is what the brakes and the tuck are for.
     h is how high the lip stands over the snow, table how high the table behind it is (as a share of h), e how much steeper than
     the run the landing is, gap leaves the first part of the table out. All distances are from the lip. */
  function fly(v, vy, surf, each) { // Fly from the lip until you are back on surf(x): the time and the distance.
    let t = 0, x = 0, y = 0;
    for (; t < 8; t += 0.02) { const nx = x + v * 0.02, ny = y + vy * 0.02 - G * 0.0002; vy -= G * 0.02; if (t > 0.1 && ny <= surf(nx)) break; x = nx; y = ny; if (each) each(x, y); }
    return { t, x };
  }
  // Rolling up the kicker, from the snow at its foot to the lip: how fast ahead and how fast up you leave it. k is the air drag there.
  function lipOff(want, r, h, len, k) {
    const n = 8, bend = r / len; let v = want;
    for (let i = 0; i < n; i++) { const a = -SLOPE + bend * (i + 0.5) * (len / n), l = Math.hypot(1, a); v = Math.max(5, v + ((-G * a - MU * G) / l - MU * v * v * bend - k * v * v) * ((len / n) * l) / v); }
    const a = r * (1 - 1.3 / len) - SLOPE; v /= Math.hypot(1, a); // The skis are longer than the last bit of the lip, so it feels a little flatter.
    return { v, vy: v * a };
  }
  const FULL_POP = LIP_POP * (OLLIE + CHARGE_POP) + PERFECT_POP;
  function planJump(want, T, h, o = {}) {
    const ht = h * (o.table === undefined ? 0.78 : o.table), e = o.e || 0;
    let lo = 0.16, hi = 0.75, J = null;
    for (let i = 0; i < 14; i++) {
      const r = (lo + hi) / 2, len = (2 * h) / r, off = lipOff(want, r, h, len, o.k || 0), kn = 0.74 * off.v * T;
      const make = (end) => {
        const drop = { a: kn - 2, b: end, e, ri: 5, ro: Math.min(16, (end - kn) * 0.5) };
        return (x) => -h - SLOPE * x - (e ? e * dropIn(drop, x) : 0) + (x < kn ? ht : ht * (1 - smooth((x - kn) / (end - kn))));
      };
      let end = kn + 14, one = null; // The landing goes on past where a full pop comes down.
      for (let k = 0; k < 4; k++) { one = fly(off.v, off.vy + FULL_POP, make(end)); end = Math.max(kn + 10, one.x + (e ? 22 : 8)); }
      const surf = make(end), none = fly(off.v, off.vy, surf);
      J = { want, r, len, h, ht, kn, end, e, v: off.v, vy: off.vy, x0: none.x, t0: none.t, x1: one.x, t1: one.t, surf };
      if (none.t < T) lo = r; else hi = r;
    }
    return J;
  }

  /* ---------- Time of day ----------
     Stops along CYCLE. elev and az place the sun (or the moon at night). exp is the camera exposure. */
  const SKY = [
    { at: 0.00, top: '#1f5fb8', hor: '#b5d3ee', fog: '#c3d8ec', sun: '#fff1d8', sunI: 3.7, hs: '#a9caf5', hg: '#8ea4c8', hI: 1.35, elev: 0.56, az: 0.95, night: 0, exp: 0.98, cl: '#ffffff', cov: 0.36 },
    { at: 0.30, top: '#2a66b8', hor: '#c6d9ea', fog: '#cbdae8', sun: '#ffe9c4', sunI: 3.6, hs: '#aec9ef', hg: '#8e9fc0', hI: 1.25, elev: 0.38, az: 0.85, night: 0, exp: 1.0, cl: '#fffaf2', cov: 0.42 },
    { at: 0.42, top: '#3f62ab', hor: '#ffd9ae', fog: '#ead2bf', sun: '#ffc07c', sunI: 3.5, hs: '#a9b6e2', hg: '#7a7c9c', hI: 1.05, elev: 0.2, az: 0.62, night: 0, exp: 1.0, cl: '#ffe3c6', cov: 0.46 },
    { at: 0.52, top: '#28346f', hor: '#ffa56a', fog: '#a596a6', sun: '#ff9355', sunI: 2.5, hs: '#8aa0d0', hg: '#46506f', hI: 0.95, elev: 0.07, az: 0.42, night: 0, exp: 1.05, cl: '#ffa27c', cov: 0.45 },
    { at: 0.62, top: '#03050f', hor: '#13204a', fog: '#111a38', sun: '#a9bcff', sunI: 0.7, hs: '#3c4d7e', hg: '#12141f', hI: 0.55, elev: 0.6, az: -0.5, night: 1, exp: 1.2, cl: '#1b2340', cov: 0.22 },
    { at: 0.86, top: '#03050f', hor: '#13204a', fog: '#111a38', sun: '#a9bcff', sunI: 0.7, hs: '#3c4d7e', hg: '#12141f', hI: 0.55, elev: 0.6, az: -0.5, night: 1, exp: 1.2, cl: '#1b2340', cov: 0.22 },
    { at: 0.94, top: '#35508f', hor: '#f7c6ae', fog: '#c6bfcb', sun: '#ffbd92', sunI: 2.5, hs: '#a4b6de', hg: '#566079', hI: 1.0, elev: 0.1, az: -0.6, night: 0, exp: 1.05, cl: '#f6c4bc', cov: 0.4 },
  ];
  SKY.push({ ...SKY[0], at: 1 });

  /* ---------- Sound ----------
     Short bursts made with Web Audio, scheduled from update(), so they stop by themselves on pause or game over. */
  const snd = {
    noise: null,
    ready() { return sfx.on && sfx.ac && sfx.ac.state === 'running'; },
    out(vol, when, dur) {
      const g = sfx.ac.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(vol, when + Math.min(0.03, dur / 3));
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      g.connect(sfx.ac.destination);
      return g;
    },
    note(f, dur, type, vol, when, to) {
      if (!this.ready()) return;
      try {
        const t = when || sfx.ac.currentTime, o = sfx.ac.createOscillator();
        o.type = type; o.frequency.setValueAtTime(f, t);
        if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
        o.connect(this.out(vol, t, dur)); o.start(t); o.stop(t + dur + 0.02);
      } catch (e) {}
    },
    hiss(dur, vol, kind, f, to) {
      if (!this.ready()) return;
      try {
        const ac = sfx.ac, t = ac.currentTime;
        if (!this.noise) {
          this.noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
          const d = this.noise.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        const src = ac.createBufferSource(), flt = ac.createBiquadFilter();
        src.buffer = this.noise; src.loop = true;
        flt.type = kind; flt.frequency.setValueAtTime(f, t);
        if (to) flt.frequency.exponentialRampToValueAtTime(to, t + dur);
        src.connect(flt); flt.connect(this.out(vol, t, dur));
        src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
      } catch (e) {}
    },
    coin() { if (!this.ready()) return; const t = sfx.ac.currentTime; this.note(988, 0.08, 'square', 0.03, t); this.note(1319, 0.18, 'square', 0.03, t + 0.07); },
    jump() { this.hiss(0.35, 0.06, 'bandpass', 500, 2800); },
    land() { this.note(130, 0.16, 'sine', 0.13, 0, 50); this.hiss(0.18, 0.07, 'lowpass', 700); },
    crash() { this.hiss(0.6, 0.16, 'lowpass', 1800, 150); this.note(110, 0.35, 'square', 0.05, 0, 40); },
    trick() { if (!this.ready()) return; const t = sfx.ac.currentTime; [784, 988, 1175, 1568].forEach((f, i) => this.note(f, 0.1, 'square', 0.025, t + i * 0.06)); },
    sketchy() { this.note(200, 0.25, 'sawtooth', 0.04, 0, 90); },
    perfect() { if (!this.ready()) return; const t = sfx.ac.currentTime; this.note(1319, 0.07, 'triangle', 0.05, t); this.note(1976, 0.16, 'triangle', 0.05, t + 0.05); },
    chal() { if (!this.ready()) return; const t = sfx.ac.currentTime; [659, 880, 1047, 1319, 1760].forEach((f, i) => this.note(f, i === 4 ? 0.3 : 0.1, 'square', 0.03, t + i * 0.08)); },
    clank() { this.note(1500, 0.09, 'square', 0.03, 0, 900); this.note(2300, 0.12, 'triangle', 0.03); },
    gate() { if (!this.ready()) return; const t = sfx.ac.currentTime; this.note(1047, 0.07, 'triangle', 0.05, t); this.note(1568, 0.14, 'triangle', 0.05, t + 0.06); },
  };

  /* ---------- 3D scene ---------- */
  let S = null; // Everything three.js, made when the game is opened and given back when it is closed (see stop()).
  let glCanvas = document.createElement('canvas'), lastQ = null; // lastQ: the picture quality this phone ended up at.
  const SHADER_END = '#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

  // Several shapes, each with its own colour, glued into one shape so a whole tree is drawn in one go.
  function merged(parts) {
    const pos = [], nor = [], col = [];
    for (const p of parts) {
      const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone(); g.applyMatrix4(p.m);
      const c = new T.Color(p.color), P = g.attributes.position.array, N = g.attributes.normal.array;
      for (let i = 0; i < P.length; i += 3) {
        pos.push(P[i], P[i + 1], P[i + 2]); nor.push(N[i], N[i + 1], N[i + 2]);
        const k = p.vary ? 1 + (Math.random() - 0.5) * p.vary : 1;
        col.push(c.r * k, c.g * k, c.b * k);
      }
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    out.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    return out;
  }
  const at = (x, y, z, ry = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, ry, 0)), new T.Vector3(1, 1, 1));

  /* A snowy spruce: tiers of branches that hang down and end in points, dark green underneath with snow lying on top.
     tiers from the ground up, pts points round each one. fine adds a ring half-way out, so the branches sag. */
  function pineGeo(tiers, pts, fine) {
    const pos = [], nor = [], col = [], G1 = new T.Color('#16352a'), G2 = new T.Color('#2a5440'), DARK = new T.Color('#0c1f19'), SNOW = new T.Color('#f1f6fd'), BARK = new T.Color('#3d2a1e');
    let k = 3; const r = () => { k = (k * 16807) % 2147483647; return k / 2147483647; }; // Its own random numbers, so the course stays the same.
    const v = (x, y, z, c, up) => { const l = Math.hypot(x, z) || 1, n = Math.hypot(1, up); pos.push(x, y, z); nor.push((x / l) / n, up / n, (z / l) / n); col.push(c.r, c.g, c.b); };
    const tri = (a, b, c) => { for (const q of [a, b, c]) v(q[0], q[1], q[2], q[3], q[4]); };
    const S0 = 5;
    for (let i = 0; i < S0; i++) { const a = (i / S0) * 6.283, b = ((i + 1) / S0) * 6.283, P1 = (t, y, w) => [Math.sin(t) * w, y, Math.cos(t) * w, BARK, 0]; tri(P1(a, 0, 0.16), P1(b, 0, 0.16), P1(b, 1.5, 0.1)); tri(P1(a, 0, 0.16), P1(b, 1.5, 0.1), P1(a, 1.5, 0.1)); }
    for (let i = 0; i < tiers; i++) {
      const q = i / tiers, R = 1.55 * Math.pow(1 - q, 0.85) + 0.1, h = 1.75 - q * 0.6, y0 = 0.75 + q * 4.55, turn = i * 1.9 + r(), n = pts * 2;
      const top = [0, y0 + h, 0, SNOW.clone().lerp(G2, 0.25), 1.2], rim = [], mid = [];
      for (let j = 0; j < n; j++) {
        const a = turn + (j / n) * 6.283, out = j % 2 === 0, w = R * (out ? 0.9 + r() * 0.2 : 0.62 + r() * 0.1), y = y0 + (out ? -0.12 - r() * 0.14 : 0.14 + r() * 0.1);
        rim.push([Math.sin(a) * w, y, Math.cos(a) * w, out ? G1.clone().lerp(SNOW, 0.12 + r() * 0.5) : DARK.clone().lerp(G1, r()), out ? 0.35 : -0.1]);
        const m = R * (out ? 0.5 : 0.4), snow = clamp((out ? 0.85 : 0.35) + (r() - 0.5) * 0.7, 0, 1);
        if (fine) mid.push([Math.sin(a) * m, y0 + h * 0.4 + (out ? 0.06 : -0.03), Math.cos(a) * m, G2.clone().lerp(SNOW, snow), 1.1]);
      }
      for (let j = 0; j < n; j++) {
        const b = (j + 1) % n;
        if (fine) { tri(top, mid[j], mid[b]); tri(mid[j], rim[j], rim[b]); tri(mid[j], rim[b], mid[b]); } else tri(top, rim[j], rim[b]);
      }
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    return out;
  }
  function rockGeo() {
    const g = new T.IcosahedronGeometry(1, 1), p = g.attributes.position, v = new T.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      v.multiplyScalar((0.75 + 0.35 * Math.abs(Math.sin(v.x * 3.1 + v.z * 2.3) + Math.cos(v.y * 4.2))) * 0.55);
      p.setXYZ(i, v.x, Math.max(v.y * 0.75, -0.2) + 0.25, v.z);
    }
    const ng = g.index ? g.toNonIndexed() : g; ng.computeVertexNormals();
    const n = ng.attributes.normal, col = [], snow = new T.Color('#eef3fb'), rock = new T.Color('#4f5566');
    for (let i = 0; i < n.count; i++) { const c = n.getY(i) > 0.55 ? snow : rock; col.push(c.r, c.g, c.b); }
    ng.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    return ng;
  }
  // Like at(), but turned round all three axes and stretched.
  const atR = (x, y, z, rx, ry, rz, sx = 1, sy = 1, sz = 1) => new T.Matrix4().compose(new T.Vector3(x, y, z),
    new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
  // A soft ball of powder: thin at the edge, a little uneven.
  function puffTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); let k = 5; const r = () => { k = (k * 16807) % 2147483647; return k / 2147483647; };
    for (let i = 0; i < 26; i++) {
      const a = r() * 6.283, d = r() * 13, x = 32 + Math.cos(a) * d, y = 32 + Math.sin(a) * d, R = 8 + r() * 10, gr = g.createRadialGradient(x, y, 0, x, y, R);
      gr.addColorStop(0, 'rgba(255,255,255,0.075)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    }
    return new T.CanvasTexture(c);
  }
  function dotTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new T.CanvasTexture(c);
  }

  // The snow's own bumps, as a small picture that repeats: how the surface leans in red and green.
  function snowTexture() {
    const N = 128, h = new Float32Array(N * N), px = new Uint8Array(N * N * 4);
    let k = 11; const r = () => { k = (k * 16807) % 2147483647; return k / 2147483647; };
    for (const [n, a] of [[4, 1], [8, 0.6], [16, 0.4], [32, 0.24], [64, 0.12]]) {
      const g = Array.from({ length: n * n }, r);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = (x * n) / N, w = (y * n) / N, i = u | 0, j = w | 0, s = smooth(u - i), t = smooth(w - j), at2 = (p, q) => g[((q % n) * n) + (p % n)];
        h[y * N + x] += a * ((at2(i, j) * (1 - s) + at2(i + 1, j) * s) * (1 - t) + (at2(i, j + 1) * (1 - s) + at2(i + 1, j + 1) * s) * t);
      }
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const o = (y * N + x) * 4, dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)], dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
      px[o] = clamp(128 + dx * 620, 0, 255); px[o + 1] = clamp(128 + dy * 620, 0, 255); px[o + 2] = 255; px[o + 3] = 255;
    }
    const t = new T.DataTexture(px, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    return t;
  }
  // What shiny things (rails, goggles, helmets, skis) reflect: a blue sky, a bright horizon, the sun and the snow.
  function shineMap(renderer) {
    const g = new T.SphereGeometry(10, 24, 16), c = new T.Color(), col = [], P = g.attributes.position, sky = new T.Color('#3f7fd0'), hor = new T.Color('#e6f1fc'), snow = new T.Color('#d3deee');
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i) / 10, sun = Math.max(0, (P.getX(i) * 0.6 + P.getY(i) * 0.6 - P.getZ(i) * 0.5) / 10);
      if (y > 0) c.copy(hor).lerp(sky, Math.pow(y, 0.6)); else c.copy(hor).lerp(snow, Math.min(1, -y * 3));
      c.multiplyScalar(1 + 6 * Math.pow(sun, 30)); col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    const sc = new T.Scene(), m = new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide }), gen = new T.PMREMGenerator(renderer);
    sc.add(new T.Mesh(g, m));
    const out = gen.fromScene(sc, 0.02).texture; gen.dispose(); g.dispose(); m.dispose();
    return out;
  }

  const CROWD = ['#e8333a', '#2a63e8', '#ffb020', '#2fd6a0', '#ff7ab8', '#7a4dff', '#f4f6fa']; // Fans' jackets.
  /* ---------- Outfits ----------
     Pick your jacket, pants, hat, goggles, skis and how baggy it all fits in the locker at the top of the park.
     Some things are locked until your best score in Endless Ski gets high enough. Your pick is saved in the browser. */
  const OUTFIT = {
    // Two skis, or one snowboard. The SKIS row below paints the top of either.
    ride: [{ name: 'SKIS' }, { name: 'SNOWBOARD', board: true }],
    jacket: [
      { name: 'SUNNY', pat: 'solid', c: ['#ffb020'], acc: '#1f2740' },
      { name: 'GLACIER', pat: 'band', c: ['#eef3fa', '#2fb5c8', '#1f2740'], acc: '#2fb5c8' },
      { name: 'RED PLAID', pat: 'plaid', c: ['#c8302b', '#1a1416', '#f2d1a0'], acc: '#1a1416' },
      { name: 'PINE CAMO', pat: 'camo', c: ['#5d6b45', '#2f3a26', '#a39a6a'], acc: '#2f3a26', at: 2500 },
      { name: 'MINT', pat: 'band', c: ['#8fe3c4', '#f4f6fa', '#e8433a'], acc: '#f4f6fa', at: 5000 },
      { name: 'NEON FADE', pat: 'fade', c: ['#b6ff3b', '#ff2fd0'], acc: '#5a2fd6', at: 10000 },
      { name: 'BARBER', pat: 'stripe', c: ['#f4f6fa', '#e8333a'], acc: '#2a63e8', at: 20000 },
      { name: 'NIGHT RIDER', pat: 'band', c: ['#1b2033', '#c8ff2f', '#1b2033'], acc: '#c8ff2f', at: 35000 },
      { name: 'GALAXY', pat: 'stars', c: ['#160f33', '#6b3bd6'], acc: '#c39bff', at: 60000 },
      { name: 'GOLD RUSH', pat: 'solid', c: ['#ffd23f'], acc: '#fff3c2', shiny: true, at: 120000 },
    ],
    pants: [
      { name: 'NAVY', pat: 'solid', c: ['#1f2740'] },
      { name: 'SNOW WHITE', pat: 'solid', c: ['#eef1f6'] },
      { name: 'TOMATO', pat: 'solid', c: ['#d9452f'] },
      { name: 'TRACK', pat: 'track', c: ['#1a1c24', '#f4f6fa'], at: 2500 },
      { name: 'DENIM', pat: 'denim', c: ['#3d5f8f', '#2a4468'], at: 7500 },
      { name: 'URBAN CAMO', pat: 'camo', c: ['#8a8f99', '#4a4f5a', '#c9ccd2'], at: 15000 },
      { name: 'CHECKS', pat: 'plaid', c: ['#2f6b3a', '#162a1c', '#e3b04b'], at: 30000 },
      { name: 'LAVA', pat: 'fade', c: ['#18181c', '#ff5a1f'], at: 80000 },
    ],
    hat: [
      { name: 'WHITE HELMET', type: 'helmet', c: ['#f4f6fa', '#1f2740'] },
      { name: 'BLACK HELMET', type: 'helmet', c: ['#1a1c24', '#ff5a36'] },
      { name: 'RED BEANIE', type: 'beanie', pat: 'solid', c: ['#d9302b'], pom: '#f4f6fa' },
      { name: 'STRIPY BEANIE', type: 'beanie', pat: 'stripe', c: ['#2a63e8', '#ffd23f'], pom: '#ffd23f', at: 2500 },
      { name: 'BUBBLEGUM', type: 'beanie', pat: 'solid', c: ['#ff7ab8'], pom: '#ffffff', at: 7500 },
      { name: 'CAT BEANIE', type: 'beanie', pat: 'solid', c: ['#2a2d36'], ears: true, at: 20000 },
      { name: 'TEAL HELMET', type: 'helmet', c: ['#2fb5c8', '#f4f6fa'], at: 40000 },
      { name: 'GOLD HELMET', type: 'helmet', c: ['#ffd23f', '#1a1c24'], shiny: true, at: 100000 },
    ],
    lens: [
      { name: 'ORANGE', c: ['#ff8a20'] },
      { name: 'BLUE MIRROR', c: ['#3b8cff'] },
      { name: 'GREEN', c: ['#3ee07a'], at: 2500 },
      { name: 'PURPLE', c: ['#a15bff'], at: 10000 },
      { name: 'GOLD', c: ['#ffcf3a'], at: 25000 },
      { name: 'RAINBOW', c: ['#ff4d8a'], rainbow: true, at: 50000 },
    ],
    skis: [
      { name: 'FIRE', pat: 'flame', c: ['#ff5a36', '#ffd23f'] },
      { name: 'POWDER', pat: 'solid', c: ['#eef1f6'] },
      { name: 'CHECKER', pat: 'checker', c: ['#1a1c24', '#f4f6fa'], at: 5000 },
      { name: 'WOODY', pat: 'wood', c: ['#a8743f', '#6b4524'], at: 12000 },
      { name: 'ZEBRA', pat: 'zebra', c: ['#f4f6fa', '#1a1c24'], at: 25000 },
      { name: 'LIGHTNING', pat: 'bolt', c: ['#2a63e8', '#ffe14a'], at: 45000 },
      { name: 'GOLD', pat: 'solid', c: ['#ffd23f'], shiny: true, at: 90000 },
    ],
    fit: [
      { name: 'REGULAR', leg: 1, top: 1, long: 0 },
      { name: 'BAGGY', leg: 1.3, top: 1.15, long: 1, hood: true },
      { name: 'RACE', leg: 0.85, top: 0.9, long: 0 },
    ],
  };
  const SLOTS = [['ride', 'RIDE'], ['jacket', 'JACKET'], ['pants', 'PANTS'], ['hat', 'HAT'], ['lens', 'GOGGLES'], ['skis', 'SKIS'], ['fit', 'FIT']];
  const bestScore = () => (Arcade.store && Arcade.store.get('ski')) || 0;
  const unlocked = (it) => !it.at || bestScore() >= it.at;
  let outfit = (() => { try { return JSON.parse(localStorage.getItem('arcade:ski-outfit')) || {}; } catch (e) { return {}; } })();
  const pick = (slot, o = outfit) => { const list = OUTFIT[slot], i = clamp(o[slot] | 0, 0, list.length - 1); return list[i]; };
  function saveOutfit() { try { localStorage.setItem('arcade:ski-outfit', JSON.stringify(outfit)); } catch (e) {} }

  // Patterns for clothes and ski top sheets, painted once on small canvases.
  const TEX = {};
  function patTex(pat, c) {
    const key = pat + c.join();
    if (TEX[key]) return TEX[key];
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    // Their own random numbers, so painting a pattern never changes the course (a Daily Challenge must stay the same).
    let seed = 7; for (const ch of key) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
    const rnd = Arcade.seeded(seed), g = cv.getContext('2d'), R = (a, b) => a + rnd() * (b - a);
    g.fillStyle = c[0]; g.fillRect(0, 0, 128, 128);
    if (pat === 'band') { g.fillStyle = c[1]; g.fillRect(0, 50, 128, 30); g.fillStyle = c[2]; g.fillRect(0, 46, 128, 4); g.fillRect(0, 80, 128, 4); }
    else if (pat === 'plaid') {
      g.globalAlpha = 0.55; g.fillStyle = c[1];
      for (let i = 0; i < 128; i += 32) { g.fillRect(i, 0, 14, 128); g.fillRect(0, i, 128, 14); }
      g.globalAlpha = 0.8; g.fillStyle = c[2]; for (let i = 22; i < 128; i += 32) { g.fillRect(i, 0, 2, 128); g.fillRect(0, i, 128, 2); }
      g.globalAlpha = 1;
    } else if (pat === 'camo') {
      for (const col of [c[1], c[2], c[1]]) { g.fillStyle = col; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(R(0, 128), R(0, 128), R(8, 20), R(5, 12), R(0, 3), 0, 7); g.fill(); } }
    } else if (pat === 'fade' || pat === 'stars') {
      const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, c[0]); gr.addColorStop(1, c[1]); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      if (pat === 'stars') { g.fillStyle = '#ffffff'; for (let i = 0; i < 60; i++) { const r = R(0.5, 1.8); g.fillRect(R(0, 128), R(0, 128), r, r); } }
    } else if (pat === 'stripe') { g.fillStyle = c[1]; for (let y = 0; y < 128; y += 32) g.fillRect(0, y, 128, 14); }
    else if (pat === 'track') { g.fillStyle = c[1]; for (const x of [28, 92]) { g.fillRect(x, 0, 5, 128); g.fillRect(x + 8, 0, 5, 128); } }
    else if (pat === 'denim') { g.globalAlpha = 0.35; g.fillStyle = c[1]; for (let i = 0; i < 300; i++) g.fillRect(R(0, 128), R(0, 128), R(4, 14), 1); g.globalAlpha = 1; }
    else if (pat === 'flame') { g.fillStyle = c[1]; g.beginPath(); g.moveTo(0, 128); for (let x = 0; x <= 128; x += 16) g.lineTo(x, 40 + (x / 16 % 2 ? 0 : 50)); g.lineTo(128, 128); g.fill(); }
    else if (pat === 'checker') { g.fillStyle = c[1]; for (let y = 0; y < 8; y++) for (let x = 0; x < 2; x++) if ((x + y) % 2) g.fillRect(x * 64, y * 16, 64, 16); }
    else if (pat === 'wood') { g.strokeStyle = c[1]; g.lineWidth = 2; for (let x = 4; x < 128; x += R(8, 16)) { g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + R(-6, 6), 40, x + R(-6, 6), 90, x, 128); g.stroke(); } }
    else if (pat === 'zebra') { g.fillStyle = c[1]; for (let y = 0; y < 128; y += 14) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y + R(-4, 6)); g.lineTo(128, y + 6); g.lineTo(0, y + R(3, 8)); g.fill(); } }
    else if (pat === 'bolt') { g.fillStyle = c[1]; g.beginPath(); g.moveTo(40, 0); g.lineTo(88, 0); g.lineTo(60, 56); g.lineTo(92, 56); g.lineTo(30, 128); g.lineTo(52, 70); g.lineTo(24, 70); g.fill(); }
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4;
    return (TEX[key] = t);
  }

  /* ---------- The skier ----------
     A body with real proportions, about 1.75 m tall. Every frame poseSkier() works out where the joints go (the knees and elbows
     follow from where the feet and hands are), and drawSkier() puts the parts between them. In a crash the joints fall by
     themselves instead: see Ragdoll. Forward is -z, right is x. */
  const SHIN = 0.42, THIGH = 0.43, SPINE = 0.48, UPPER = 0.28, FORE = 0.3, HIP_W = 0.095, SHO_W = 0.18;
  // A limb from y 0 to 1, round at both ends. prof: how thick it is on the way, [where, radius].
  function limbGeo(prof, seg = 12) {
    const a = prof[0], z = prof[prof.length - 1], pts = [[0, a[0] - 0.13], [a[1] * 0.62, a[0] - 0.1], [a[1] * 0.9, a[0] - 0.05], ...prof.map(([y, r]) => [r, y]), [z[1] * 0.9, z[0] + 0.05], [z[1] * 0.62, z[0] + 0.1], [0, z[0] + 0.13]];
    return new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), seg);
  }
  /* A ski or a snowboard, lying along z: narrow in the middle, wide at both ends, and both ends turned up. top gives the top
     sheet, otherwise the base and the edges. */
  function boardGeo(len, waist, wide, flat, rise, thick, top) {
    const pos = [], uv = [], idx = [], n = 28, L = len / 2;
    const ring = [];
    for (let i = 0; i <= n; i++) {
      const t = -1 + (2 * i) / n, tt = Math.sign(t) * Math.pow(Math.abs(t), 0.8), z = tt * L, q = Math.abs(tt), y = Math.max(0, (Math.abs(z) - flat) / (L - flat)) ** 1.7 * rise;
      const w = Math.max(0.004, (waist + (wide - waist) * Math.min(1, q / 0.8) ** 2.2) * (q > 0.8 ? Math.sqrt(Math.max(0, 1 - ((q - 0.8) / 0.2) ** 2)) : 1));
      ring.push([w, y, z]);
    }
    const put = (x, y, z) => { pos.push(x, y, z); uv.push(0.5 + x / (2 * wide), z / len + 0.5); return pos.length / 3 - 1; };
    for (const [w, y, z] of ring) { if (top) { put(-w, y + thick, z); put(w, y + thick, z); } else { put(-w, y + thick, z); put(-w, y, z); put(w, y, z); put(w, y + thick, z); } }
    const c = top ? 2 : 4;
    for (let i = 0; i < n; i++) for (let j = 0; j < c - 1; j++) { const a = i * c + j, b = a + c; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  // A shape seen from the side (x is forward, y up), made w thick with soft edges.
  function sideGeo(points, w) {
    const g = new T.ExtrudeGeometry(new T.Shape(points.map(([x, y]) => new T.Vector2(x, y))), { depth: w - 0.03, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 2, curveSegments: 4 });
    g.translate(0, 0, -(w - 0.03) / 2); g.rotateY(Math.PI / 2); // Now forward is -z.
    return g;
  }
  function makeSkier() {
    const mat = (c, r = 0.55) => new T.MeshStandardMaterial({ color: c, roughness: r });
    const M = {
      jacket: mat('#ffffff', 0.6), accent: mat('#1f2740', 0.6), pants: mat('#ffffff', 0.75), helmet: mat('#f4f6fa', 0.3), stripe: mat('#1f2740', 0.4),
      beanie: mat('#ffffff', 0.9), pom: mat('#ffffff', 1),
      lens: new T.MeshStandardMaterial({ color: '#ff8a20', roughness: 0.08, metalness: 0.9, emissive: '#ff8a20', emissiveIntensity: 0.12, side: T.DoubleSide }),
      skis: mat('#ffffff', 0.35), gloves: mat('#1a1c24', 0.7),
    };
    const dark = mat('#1a1c24', 0.45), face = mat('#e9b893', 0.6), strap = mat('#15161c', 0.7), metal = mat('#c9cdd8', 0.3), base = mat('#20232c', 0.5);
    metal.metalness = 0.8; strap.side = T.DoubleSide;
    // root stands on the snow and follows your heading and the slope, flip tips you head over heels round your middle, turn is the spin, lean leans into turns.
    const root = new T.Group(), flip = new T.Group(), turn = new T.Group(), lean = new T.Group();
    root.rotation.order = 'YXZ';
    root.add(flip); flip.add(turn); turn.add(lean); flip.position.y = 0.8; turn.position.y = -0.8;
    const ball = new T.SphereGeometry(1, 14, 10);
    const add = (geo, m, to = lean) => { const o = new T.Mesh(geo, m); o.castShadow = true; to.add(o); return o; };
    // The head turns as one piece: face, a helmet with a stripe or a beanie, curved goggles with a strap round the back, and a neck tube.
    const head = new T.Group(); lean.add(head);
    const skull = add(ball, face, head); skull.scale.set(0.105, 0.128, 0.118); skull.position.set(0, -0.005, 0.005);
    const nose = add(ball, face, head); nose.scale.set(0.016, 0.024, 0.02); nose.position.set(0, -0.04, -0.118);
    const helmet = new T.Group(); head.add(helmet);
    const shellG = new T.SphereGeometry(1, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.6);
    const shell = add(shellG, M.helmet, helmet); shell.scale.set(0.13, 0.142, 0.15); shell.position.set(0, 0.022, 0.012); shell.rotation.x = 0.28;
    const stripe = add(new T.SphereGeometry(1, 6, 14, Math.PI * 1.5 - 0.13, 0.26, 0, Math.PI * 0.42), M.stripe, helmet); stripe.scale.set(0.132, 0.145, 0.153); stripe.position.copy(shell.position); stripe.rotation.x = 0.28;
    const stripe2 = add(new T.SphereGeometry(1, 6, 14, Math.PI * 0.5 - 0.13, 0.26, 0, Math.PI * 0.55), M.stripe, helmet); stripe2.scale.set(0.132, 0.145, 0.153); stripe2.position.copy(shell.position); stripe2.rotation.x = 0.28;
    for (const s of [-1, 1]) { const e = add(ball, M.helmet, helmet); e.scale.set(0.025, 0.05, 0.045); e.position.set(s * 0.108, -0.045, 0.02); } // Ear pads.
    // A beanie: a soft dome with a folded cuff, and a pom-pom or cat ears on top.
    const beanie = new T.Group(); head.add(beanie);
    const dome = add(new T.SphereGeometry(0.124, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), M.beanie, beanie); dome.scale.set(1, 1.3, 1.08); dome.position.y = 0.03;
    const cuff = add(new T.CylinderGeometry(0.128, 0.13, 0.06, 18, 1, true), M.beanie, beanie); cuff.position.y = 0.05; cuff.scale.z = 1.08;
    const pom = add(new T.SphereGeometry(0.05, 10, 8), M.pom, beanie); pom.position.y = 0.215;
    const ears = [-1, 1].map((sd) => { const e = add(new T.ConeGeometry(0.038, 0.08, 4), M.beanie, beanie); e.position.set(sd * 0.07, 0.175, 0); e.rotation.z = -sd * 0.35; return e; });
    const visor = (r, a, b, m) => { const o = add(new T.SphereGeometry(1, 18, 6, Math.PI * 1.5 - a, a * 2, Math.PI / 2 - b, b * 1.9), m, head); o.scale.set(r * 0.93, r, r * 1.06); o.position.set(0, 0.004, 0.012); return o; };
    visor(0.134, 0.98, 0.33, strap); visor(0.139, 0.86, 0.25, M.lens);
    const ring = add(new T.CylinderGeometry(0.1355, 0.1355, 0.032, 24, 1, true, Math.PI + 0.95, Math.PI * 2 - 1.9), strap, head); ring.scale.z = 1.12; ring.position.set(0, 0.008, 0.012);
    const tube = add(limbGeo([[0, 1.05], [0.6, 0.92], [1, 0.95]], 14), M.accent, head); tube.scale.set(0.083, 0.13, 0.086); tube.position.set(0, -0.165, 0.012); // A neck tube pulled up over the chin.
    const two = (f) => [0, 1].map(f);
    const shinG = limbGeo([[0, 0.094], [0.12, 0.09], [0.45, 0.082], [0.8, 0.076], [1, 0.078]]), thighG = limbGeo([[0, 0.079], [0.3, 0.09], [0.7, 0.105], [1, 0.112]]);
    const bootG = sideGeo([[-0.12, 0], [0.15, 0], [0.16, 0.045], [0.115, 0.075], [0.045, 0.11], [0.062, 0.235], [-0.04, 0.25], [-0.082, 0.14], [-0.125, 0.07]], 0.1);
    const skiTop = boardGeo(1.78, 0.043, 0.058, 0.6, 0.15, 0.02, true), skiBase = boardGeo(1.78, 0.043, 0.058, 0.6, 0.15, 0.02, false);
    const deckTop = boardGeo(1.54, 0.126, 0.148, 0.54, 0.12, 0.014, true), deckBase = boardGeo(1.54, 0.126, 0.148, 0.54, 0.12, 0.014, false);
    const sk = {
      root, flip, turn, lean, M, head, helmet, beanie, pom, ears, metal, fit: OUTFIT.fit[0], board: false,
      deck: add(deckTop, M.skis), deckBase: add(deckBase, base),
      straps: two(() => add(new T.BoxGeometry(0.13, 0.03, 0.27), dark)),
      skis: two(() => add(skiTop, M.skis)), soles: two(() => add(skiBase, base)),
      boots: two(() => add(bootG, dark)),
      bindings: two(() => add(new T.BoxGeometry(0.075, 0.035, 0.42), metal)),
      shins: two(() => add(shinG, M.pants)), thighs: two(() => add(thighG, M.pants)),
      pelvis: add(ball, M.pants),
      torso: add(limbGeo([[0, 0.15], [0.2, 0.146], [0.5, 0.158], [0.8, 0.166], [0.95, 0.135], [1.02, 0.085]], 18), M.jacket),
      hem: add(new T.CylinderGeometry(0.153, 0.166, 1, 18, 1, true), M.jacket),
      belt: add(new T.CylinderGeometry(0.167, 0.168, 1, 18, 1, true), M.accent),
      zip: add(new T.BoxGeometry(0.014, 1, 0.01), M.accent),
      hood: add(new T.SphereGeometry(0.15, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), M.jacket),
      sholds: two(() => add(ball, M.jacket)),
      uppers: two(() => add(limbGeo([[0, 0.066], [0.4, 0.06], [1, 0.052]]), M.jacket)),
      fores: two(() => add(limbGeo([[0, 0.053], [0.4, 0.052], [0.85, 0.043]]), M.jacket)),
      cuffs: two(() => add(new T.CylinderGeometry(0.046, 0.05, 0.07, 12), M.accent)),
      gloves: two(() => add(ball, M.gloves)), thumbs: two(() => add(ball, M.gloves)),
      poles: two(() => add(new T.CylinderGeometry(0.008, 0.006, 1, 6), metal)),
      baskets: two(() => add(new T.CylinderGeometry(0.035, 0.035, 0.012, 10), dark)),
    };
    M.jacket.side = M.accent.side = T.DoubleSide; // The hem is open at the bottom.
    // Everything stands in body, which turns side-on to the hill on a snowboard.
    sk.body = new T.Group();
    [...lean.children].forEach((o) => sk.body.add(o));
    lean.add(sk.body);
    return sk;
  }
  // Dress the skier in an outfit (a pick for every slot, like the saved one).
  function applyOutfit(sk, o = outfit) {
    const J = pick('jacket', o), P = pick('pants', o), H = pick('hat', o), L = pick('lens', o), K = pick('skis', o), F = pick('fit', o), M = sk.M;
    const dress = (m, it, rough) => { m.map = patTex(it.pat || 'solid', it.c); m.color.set('#ffffff'); m.metalness = it.shiny ? 0.75 : 0; m.roughness = it.shiny ? 0.25 : rough; m.needsUpdate = true; };
    dress(M.jacket, J, 0.6); dress(M.pants, P, 0.75); dress(M.skis, K, 0.35);
    M.accent.color.set(J.acc); M.gloves.color.set(J.shiny ? '#2a2418' : '#1a1c24');
    sk.helmet.visible = H.type === 'helmet'; sk.beanie.visible = H.type === 'beanie';
    if (H.type === 'helmet') { M.helmet.color.set(H.c[0]); M.stripe.color.set(H.c[1]); M.helmet.metalness = H.shiny ? 0.75 : 0; M.helmet.roughness = H.shiny ? 0.2 : 0.3; }
    else { dress(M.beanie, H, 0.95); M.beanie.metalness = 0; M.pom.color.set(H.pom || H.c[0]); sk.pom.visible = !!H.pom; sk.ears.forEach((e) => { e.visible = !!H.ears; }); }
    M.lens.color.set(L.c[0]); M.lens.emissive.set(L.c[0]); sk.rainbow = !!L.rainbow;
    sk.fit = F; sk.hood.visible = !!F.hood;
    // Skis and poles, or a snowboard ridden side-on.
    const B = !!pick('ride', o).board; sk.board = B;
    [sk.skis, sk.soles, sk.bindings, sk.poles, sk.baskets].forEach((l) => l.forEach((m) => { m.visible = !B; }));
    [sk.deck, sk.deckBase, ...sk.straps].forEach((m) => { m.visible = B; });
    sk.body.rotation.y = B ? Math.PI / 2 : 0;
  }
  // Small sums with points ({ x, y, z }).
  const V3 = (x, y, z) => ({ x, y, z }), plus = (a, b, k = 1) => V3(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k), minus = (a, b) => V3(a.x - b.x, a.y - b.y, a.z - b.z);
  const dot3 = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z, cross3 = (a, b) => V3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
  const len3 = (a) => Math.hypot(a.x, a.y, a.z), unit = (a) => { const l = len3(a) || 1; return V3(a.x / l, a.y / l, a.z / l); }, mix3 = (a, b, t) => V3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
  const FWD = V3(0, 0, -1), UPV = V3(0, 1, 0);
  let vA = null, vB = null, vC = null, mA = null, mB = null;
  // Turn a part: its y along up, its -z towards fwd (as near as it can).
  function aim(o, p, up, fwd) {
    const y = unit(up); let z = plus(V3(-fwd.x, -fwd.y, -fwd.z), y, dot3(fwd, y)); z = len3(z) < 0.01 ? unit(cross3(y, V3(1, 0.1, 0))) : unit(z);
    const x = cross3(y, z);
    o.position.set(p.x, p.y, p.z);
    mA.makeBasis(vA.set(x.x, x.y, x.z), vB.set(y.x, y.y, y.z), vC.set(z.x, z.y, z.z)); o.quaternion.setFromRotationMatrix(mA);
  }
  // Stretch a part from a to b.
  function bone(o, a, b, fwd, rx = 1, rz = rx) { const d = minus(b, a); aim(o, a, d, fwd); o.scale.set(rx, len3(d) || 0.01, rz); }
  // The middle joint of an arm or a leg from a to b, bending towards pole. Gives back b too, pulled in if it was out of reach.
  function bend2(a, b, l1, l2, pole) {
    let d = minus(b, a), l = len3(d) || 0.001; const max = l1 + l2 - 0.004;
    if (l > max) { b = plus(a, d, max / l); d = minus(b, a); l = max; }
    const n = unit(d), k = clamp((l1 * l1 - l2 * l2 + l * l) / (2 * l), -l1, l1), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), out = unit(plus(pole, n, -dot3(pole, n)));
    return [plus(plus(a, n, k), out, h), b];
  }
  /* Grabs. main is where the grabbing hand goes (x is towards that hand's own side, so a minus x reaches across),
     off is the other hand (null: up in the air for balance), cross crosses the skis into an X, tuck pulls you lower. */
  const GRAB_POSES = [
    { name: 'SAFETY GRAB', main: [0.17, 0.14, 0.05] },
    { name: 'MUTE GRAB', main: [-0.12, 0.2, -0.4], pitch: 0.2 },
    { name: 'TAIL GRAB', main: [0.16, 0.12, 0.66], pitch: -0.6 },
    { name: 'NOSE GRAB', main: [0.13, 0.14, -0.72], tuck: 1, pitch: 0.65 },
    { name: 'JAPAN', main: [-0.14, 0.16, 0.24], cross: 1, pitch: -0.45 },
    { name: 'TRUCK DRIVER', main: [0.16, 0.2, -0.32], off: [0.16, 0.2, -0.32], tuck: 1, pitch: 0.2 },
    { name: 'OCTOGRAB', main: [0.13, 0.14, -0.5], off: [0.13, 0.14, 0.42], tuck: 1 },
    { name: 'BLUNT GRAB', main: [0.13, 0.18, 0.82], pitch: -0.75 },
    { name: 'INDY', main: [-0.14, 0.16, -0.05] },
    { name: 'MUTE CROSS', main: [-0.12, 0.2, -0.4], cross: 1 },
    { name: 'SCREAMING SEAMAN', main: [0.17, 0.14, 0.05], off: [0.17, 0.14, 0.05], tuck: 1 },
    { name: 'CRITICAL', main: [0.14, 0.2, -0.2], cross: 1 },
  ];
  /* Grabs on a snowboard, one for each grab above (same keys). The board lies along x under the feet, the toe edge
     is at minus z and the nose at plus x. hand is which hand grabs (1: the front hand), at where it goes, off where
     the other hand goes (null: up for balance), tuck pulls the knees up. */
  const BOARD_POSES = [
    { name: 'MELON', hand: 1, at: [0.02, 0.1, 0.15] },
    { name: 'MUTE', hand: 1, at: [0.12, 0.1, -0.15] },
    { name: 'TAIL GRAB', hand: -1, at: [-0.68, 0.12, 0] },
    { name: 'NOSE GRAB', hand: 1, at: [0.7, 0.12, 0], tuck: 1 },
    { name: 'JAPAN', hand: 1, at: [0.18, 0.12, -0.16], tuck: 1 },
    { name: 'TRUCK DRIVER', hand: 1, at: [0.2, 0.1, -0.15], off: [-0.2, 0.1, -0.15], tuck: 1 },
    { name: 'STALEFISH', hand: -1, at: [-0.05, 0.1, 0.16] },
    { name: 'METHOD', hand: 1, at: [0.0, 0.16, 0.17] },
    { name: 'INDY', hand: -1, at: [-0.02, 0.1, -0.15] },
    { name: 'ROAST BEEF', hand: -1, at: [0.05, 0.1, 0.16], tuck: 1 },
    { name: 'CRAIL', hand: -1, at: [0.6, 0.12, -0.08], tuck: 1 },
    { name: 'SEATBELT', hand: 1, at: [-0.6, 0.12, -0.06] },
  ];
  /* Park challenges: one for every section of the park, picked at random from its list. kind is what counts
     (see chal() in the game), need how much of it. Spins count in half turns: spin4 is a 720. */
  const CHALLENGES = {
    rails: [['GRIND 4 RAILS OR BOXES', 'grind', 4], ['SLIDE RAILS FOR 5 SECONDS', 'grindT', 5], ['SPIN ONTO A RAIL', 'spinOn', 1], ['LAND 3 GRABS', 'grab', 3]],
    jumps: [['LAND 3 GRABS', 'grab', 3], ['LAND A 720', 'spin4', 1], ['LAND A FLIP WITH A GRAB', 'flipgrab', 1], ['2 PERFECT POPS', 'perfect', 2], ['LAND 2 SHIFTIES', 'shifty', 2]],
    gap: [['CLEAR THE GAP WITH A GRAB', 'gapgrab', 1], ['CLEAR THE GAP WITH A 360', 'gapspin', 1], ['CLEAR THE GAP WITH A SHIFTY', 'gapshifty', 1]],
    pipe: [['4 CLEAN HITS IN THE PIPE', 'pipehit', 4], ['LAND A 540 IN THE PIPE', 'pipe540', 1], ['LAND 3 GRABS IN THE PIPE', 'grab', 3]],
    street: [['SLIDE A HANDRAIL', 'hand', 1], ['CLEAR A STAIR GAP', 'stairs', 1], ['GRIND 3 RAILS OR LEDGES', 'grind', 3]],
    walls: [['RIDE 3 WALLS', 'wall', 3], ['LAND A BACKFLIP', 'backflip', 1], ['LAND A 540', 'spin3', 1]],
    village: [['ROOFTOP RUN', 'roofrun', 1], ['2 ROOF GAPS', 'roofgap', 2]],
    mega: [['BACKFLIP THE MEGA JUMP', 'backflip', 1], ['HOLD A GRAB 1.5 S ON THE MEGA', 'longgrab', 1], ['LAND A 900 ON THE MEGA JUMP', 'spin5', 1]],
  };
  // Keys 1 to 9 (on the number row or the number pad) each hold one grab. E, and the GRAB button on a phone, take
  // the next grab in GRAB_CYCLE every time you press, so a run of grabs looks different each time.
  const GRAB_KEYS = {}, GRAB_KEY_ORDER = [8, 1, 0, 2, 3, 4, 5, 6, 7]; // INDY, MUTE, SAFETY, TAIL, NOSE, JAPAN, TRUCK DRIVER, OCTOGRAB, BLUNT
  GRAB_KEY_ORDER.forEach((g, i) => { GRAB_KEYS['Digit' + (i + 1)] = g; GRAB_KEYS['Numpad' + (i + 1)] = g; });
  GRAB_KEYS.KeyE = -1;
  const GRAB_CYCLE = [8, 1, 2, 3, 0, 4, 9, 5, 11, 7, 6, 10];
  /* Work out where every joint is. q: c how low you crouch (0 to 1), roll how far you lean into the turn, air (1 in the air), tight how
     small you make yourself for a spin, spin which way you turn (-1 to 1), reach (1 just before touching down), rail (1 on a rail), sway a
     wobble for balance, look turns the head, tw twists the legs under you (a shifty, or skidding sideways to brake), grab { pose, side, k },
     tuck (1: racing), snow(p) how deep a point is under the snow, and out which way is out of it (see fitFeet()). */
  function poseSkier(sk, q) {
    const F = sk.fit, B = sk.board, g = q.grab, gk = g ? g.k : 0, P = g ? g.pose : null, m = (a, b, t) => a + (b - a) * t, air = q.air;
    const c = clamp(m(q.c, P && P.tuck ? 0.86 : 0.78, gk), 0, 1.12), pitch = P && P.pitch ? P.pitch * gk : 0, tc = Math.cos(q.tw), ts = Math.sin(q.tw), rot = (v) => V3(v.x * tc + v.z * ts, v.y, -v.x * ts + v.z * tc); // Turned by tw.
    const cross = !B && P && P.cross ? 0.42 * gk * (g.side || 1) : 0, level2 = B ? 0 : Math.tan(clamp(q.roll, -0.95, 0.95));
    const up = 0.17 * air * (1 - q.reach) * (0.4 + 0.6 * c) + 0.09 * gk; // In the air the knees come up.
    const J = { sk: [], hips: [], knees: [], ankles: [], shs: [], els: [], hands: [], tips: [] };
    // Hips, and the back bending forward from them.
    const hipY = 0.93 - 0.43 * c + (B ? 0.02 : 0), hipZ = (B ? 0.02 + 0.13 * c : 0.0 + 0.27 * c);
    const back = m(0.32 + 0.72 * c + 0.3 * q.tuck, 0.5 + 0.5 * c, air * (1 - gk)) * (B ? 0.72 : 1) - q.rail * 0.15, tip = clamp(q.roll * 0.55, -0.45, 0.45) * (B ? 0 : 1); // The upper body stays more upright than the legs.
    const pel = V3(0, hipY, hipZ), dir = unit(V3(-Math.sin(tip) + 0.05 * q.sway, Math.cos(back) * Math.cos(tip), -Math.sin(back))), neck = plus(pel, dir, SPINE);
    // The shoulders turn into a spin, stay facing down the hill in a carve, and open up towards the nose on a snowboard.
    const yaw = q.spin * (0.55 * q.tight + 0.15) * air + clamp(q.roll, -1, 1) * 0.3 * (1 - air) + (B ? -0.4 * (1 - air) * (q.sw ? -1 : 1) : 0) + (P && !B ? -(g.side || 1) * 0.35 * gk * (P.main[0] < 0 ? 1 : -0.2) : 0), hy = yaw * 0.3;
    const across = unit(plus(V3(Math.cos(yaw), 0.04 * q.sway, -Math.sin(yaw)), dir, -dot3(V3(Math.cos(yaw), 0, -Math.sin(yaw)), dir))), fwd = cross3(dir, across); // Out of the chest.
    J.pel = pel; J.neck = neck; J.fwd = fwd;
    J.pfwd = V3(-Math.sin(hy), 0, -Math.cos(hy));
    // Feet.
    const wide = B ? 0.26 : 0.115 + 0.05 * q.reach + 0.03 * Math.min(1, Math.abs(q.roll)) + 0.05 * q.brake + 0.04 * q.rail, stag = clamp(q.roll, -1, 1) * 0.07;
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, r = s * cross;
      const x = s * wide, lift = clamp(up + x * level2 * (1 - air), -0.1, 0.36), foot = rot(V3(x, lift, B ? 0 : -s * stag));
      // Which way the ski points, and its own up.
      const f0 = rot(V3(Math.sin(r), 0, -Math.cos(r))), f = V3(f0.x * cp, sp, f0.z * cp), n = unit(V3(-f0.x * sp, cp, -f0.z * sp));
      J.sk.push({ p: foot, f, n });
    }
    if (B) { const f = rot(V3(1, 0, 0)); J.deck = { p: mix3(J.sk[0].p, J.sk[1].p, 0.5), f, n: UPV }; } // One board under both feet.
    if (q.snow) fitFeet(J, q, B);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, { p: foot, f, n } = J.sk[i];
      J.ankles.push(plus(plus(foot, n, 0.12), f, 0.0));
      J.hips.push(plus(plus(pel, V3(s * HIP_W * Math.cos(hy), 0, -s * HIP_W * Math.sin(hy))), V3(0, -0.03, 0)));
      const pole = B ? V3(s * 0.55, 0.1, -1) : plus(f, V3(s * 0.12, 0.25, 0));
      const [k, a] = bend2(J.hips[i], J.ankles[i], THIGH, SHIN, pole); J.knees.push(k);
      if (a !== J.ankles[i]) { const d = minus(a, J.ankles[i]); J.ankles[i] = a; J.sk[i].p = plus(foot, d); }
    }
    if (B) J.deck.p = mix3(J.sk[0].p, J.sk[1].p, 0.5);
    // Hands. low: held in front at the waist. out: spread for balance. hug: pulled in to the chest for a fast spin.
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, sh = plus(plus(neck, across, s * SHO_W * (0.94 + 0.06 * F.top)), dir, -0.055), at3 = (a, b, f) => plus(plus(plus(neck, across, s * a), dir, b), J.fwd, f);
      const turnIn = clamp(q.roll * s, -1, 1); // 1 for the arm on the inside of the turn.
      const low = B ? at3(0.44, -0.3 + 0.06 * turnIn, 0.12) : at3(0.27 + 0.05 * Math.abs(q.roll), -0.33 - 0.07 * turnIn, 0.32 + 0.07 * (s > 0 ? q.sway : -q.sway)), race = at3(0.1, -0.12, 0.42);
      const out = at3(0.52, -0.1 + 0.07 * q.sway * s + 0.1 * q.rail, 0.08), hug = at3(s * q.spin > 0 ? 0.02 : 0.2, -0.24, 0.24), land = at3(0.4, -0.22, 0.34);
      let hand = mix3(low, race, B ? 0 : q.tuck * (1 - air)); hand = mix3(hand, mix3(mix3(out, hug, q.tight), land, q.reach * (1 - q.tight)), Math.max(air, q.rail));
      const mine = P && (B ? (s === P.hand ? P.at : P.off || null) : (s === (g.side || 1) ? P.main : P.off));
      if (P && !mine) hand = mix3(hand, at3(0.5, 0.12, -0.02), gk); // The free hand goes up for balance.
      if (mine) { // To its spot on the ski, which may be tipped up towards it.
        const own = J.sk[mine[0] >= 0 ? i : 1 - i], base = B ? J.deck : own, z0 = -mine[2];
        const spot = B ? rot(V3(mine[0], base.p.y + mine[1] - 0.04, mine[2])) : plus(plus(own.p, own.f, z0), own.n, mine[1] - 0.08);
        if (!B) spot.x += s * (mine[0] >= 0 ? 0.05 : -0.05);
        hand = mix3(hand, spot, gk);
      }
      const [el, h] = bend2(sh, hand, UPPER, FORE, plus(plus(V3(0, -0.6, 0), across, s * 0.7), J.fwd, -0.55));
      J.shs.push(sh); J.els.push(el); J.hands.push(h);
      // Poles trail behind you, or stick out in the air.
      const trail = V3(s * 0.25 + (h.x - sh.x) * 0.25, -0.78 + 0.3 * q.tuck + 0.45 * air, 0.62 + 0.5 * q.tuck * (1 - air));
      let tip2 = plus(h, unit(trail), 1.12);
      if (q.snow) { const deep = q.snow(tip2) + 0.02; if (deep > 0) tip2 = plus(h, unit(minus(plus(tip2, q.out, deep * 1.1), h)), 1.12); } // The baskets drag on the snow, not under it.
      J.tips.push(tip2);
    }
    J.head = plus(plus(neck, dir, 0.17), V3(0, 0.02, -0.03)); J.hup = unit(plus(V3(-Math.sin(tip * 0.4), 1, 0), dir, 0.35));
    const lk = q.look + yaw * 0.6 + q.spin * 0.5 * air; J.hfwd = V3(Math.sin(-lk), -0.12 - 0.25 * q.reach, -Math.cos(lk));
    drawSkier(sk, J); return J;
  }
  /* Lay the skis (or the board) on the snow. Each one is felt along both edges at the tip, the middle and the tail: it tips and
     lifts until no part is under the snow. On the ground it also reaches down, so it follows the hollow at the foot of a kicker and
     bends over its lip. In the air and on a rail it only gets out of the way. */
  function fitFeet(J, q, B) {
    const out = q.out, on = q.rail > 0.01 ? 0 : 1 - q.air, half = B ? 0.52 : 0.62, hw = B ? 0.115 : 0.045;
    const fit = (p, f, n) => {
      const side = cross3(f, n), at = (z) => Math.max(q.snow(plus(plus(p, f, z), side, hw)), q.snow(plus(plus(p, f, z), side, -hw)));
      const m = Math.max(at(0), at(half / 2), at(-half / 2)), a0 = at(half), b0 = at(-half), top = Math.max(a0, b0, m);
      if (top <= 0 && on < 0.01) return { p, f, n };
      if (on < 0.5) return { p: plus(p, out, Math.min(Math.max(top, 0), 0.7)), f, n };
      const a = Math.max(a0, m - 0.12), b = Math.max(b0, m - 0.12); // Out over a lip or a step the ski sticks out straight.
      const tilt = clamp((a - b) / (2 * half), -0.5, 0.5), up = Math.max((a + b) / 2, m), f2 = unit(plus(f, out, tilt)), k = up > 0 ? Math.min(up, 0.7) : Math.max(up, -0.14) * on;
      return { p: plus(p, out, k), f: f2, n: unit(plus(n, f2, -dot3(n, f2))) };
    };
    if (B) {
      const D = J.deck = fit(J.deck.p, J.deck.f, J.deck.n), f = cross3(D.n, D.f);
      J.sk = [-0.26, 0.26].map((k) => ({ p: plus(D.p, D.f, k), f, n: D.n }));
    } else J.sk = J.sk.map((s) => fit(s.p, s.f, s.n));
  }
  // Put the parts of the body between the joints.
  function drawSkier(sk, J) {
    const F = sk.fit, B = sk.board, axis = minus(J.neck, J.pel), side = unit(cross3(J.fwd, axis));
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, K = J.sk[i], bn = J.bootUp ? J.bootUp[i] : K.n, bf = B ? V3(K.f.x + s * 0.2 * J.deck.f.x, K.f.y, K.f.z + s * 0.2 * J.deck.f.z) : K.f;
      if (!B) {
        const Q = J.off ? J.off[i] : K; aim(sk.skis[i], plus(Q.p, Q.n, 0.004), Q.n, Q.f); sk.soles[i].position.copy(sk.skis[i].position); sk.soles[i].quaternion.copy(sk.skis[i].quaternion);
        aim(sk.bindings[i], plus(Q.p, Q.n, 0.038), Q.n, Q.f);
      } else aim(sk.straps[i], plus(plus(J.deck.p, J.deck.f, s * 0.26), J.deck.n, 0.03), J.deck.n, bf);
      aim(sk.boots[i], plus(J.ankles[i], bn, -0.075), bn, bf);
      const L = F.leg * (B ? 1.05 : 1);
      bone(sk.shins[i], plus(J.ankles[i], bn, 0.05), J.knees[i], bf, L); bone(sk.thighs[i], J.knees[i], J.hips[i], bf, L);
      const T1 = 0.5 + 0.5 * F.top; // Baggy jackets are wider, but not the hands in them.
      aim(sk.sholds[i], J.shs[i], axis, J.fwd); sk.sholds[i].scale.setScalar(0.073 * F.top);
      bone(sk.uppers[i], J.shs[i], J.els[i], J.fwd, F.top); bone(sk.fores[i], J.els[i], J.hands[i], J.fwd, F.top);
      const h = unit(minus(J.hands[i], J.els[i])); aim(sk.cuffs[i], plus(J.hands[i], h, -0.05), h, J.fwd); sk.cuffs[i].scale.set(T1, 1, T1);
      aim(sk.gloves[i], plus(J.hands[i], h, 0.02), h, J.fwd); sk.gloves[i].scale.set(0.042, 0.062, 0.05);
      aim(sk.thumbs[i], plus(plus(J.hands[i], h, 0.01), J.fwd, 0.04), h, J.fwd); sk.thumbs[i].scale.set(0.018, 0.035, 0.02);
      if (!B) {
        const t = J.tips[i], d = minus(t, J.hands[i]), a = plus(J.hands[i], d, -0.06);
        aim(sk.poles[i], mix3(a, t, 0.5), d, J.fwd); sk.poles[i].scale.set(1, len3(minus(t, a)), 1); aim(sk.baskets[i], plus(J.hands[i], d, 0.93), d, J.fwd);
      }
    }
    if (B) { const D = J.deck; aim(sk.deck, plus(D.p, D.n, 0.004), D.n, D.f); sk.deckBase.position.copy(sk.deck.position); sk.deckBase.quaternion.copy(sk.deck.quaternion); }
    const low = 0.05 + 0.1 * F.long, u = unit(axis);
    aim(sk.pelvis, plus(J.pel, V3(0, -0.02, 0)), u, J.pfwd || J.fwd); sk.pelvis.scale.set(0.155 * (0.6 + 0.4 * F.leg), 0.12, 0.125 * (0.6 + 0.4 * F.leg));
    bone(sk.torso, plus(J.pel, u, -0.01), J.neck, J.fwd, 1.1 * F.top, 0.84 * F.top);
    aim(sk.hem, plus(J.pel, u, 0.03 - low / 2), u, J.fwd); sk.hem.scale.set(1.1 * F.top, low + 0.09, 0.9 * F.top);
    aim(sk.belt, plus(J.pel, u, -0.005 - low), u, J.fwd); sk.belt.scale.set(1.1 * F.top, 0.022, 0.9 * F.top);
    const fr = 0.133 * F.top; aim(sk.zip, plus(plus(mix3(J.pel, J.neck, 0.45), J.fwd, fr), u, 0), u, J.fwd); sk.zip.scale.set(1, SPINE * 0.8, 1);
    aim(sk.hood, plus(plus(J.neck, u, -0.03), J.fwd, -0.1), plus(u, J.fwd, -1.1), J.fwd); sk.hood.scale.set(1, 0.7, 0.85);
    aim(sk.head, J.head, J.hup || u, J.hfwd || J.fwd);
  }

  /* ---------- Falling ----------
     In a crash nobody holds the body up any more: 15 joints, tied together by bones, fall, roll and slide on the snow, starting with
     the speed and the turn you had. The skis come off and slide on alone; a snowboard stays on. Only for the picture: where the run
     ends is worked out in tumble(). Points are x, y, z in the 3D scene, from where you crashed. */
  class Ragdoll {
    constructor(g, sk, crash) {
      this.of = crash; this.t = 0; this.o = V3(g.x, g.y, -g.d); this.board = sk.board;
      const J = S.joints; sk.root.updateMatrixWorld(true);
      const m = sk.body.matrixWorld, w = (p) => { const v = vA.set(p.x, p.y, p.z).applyMatrix4(m); return V3(v.x - this.o.x, v.y - this.o.y, v.z - this.o.z); }, dirW = (p) => { const v = vA.set(p.x, p.y, p.z).transformDirection(m); return V3(v.x, v.y, v.z); };
      const all = J ? [J.pel, J.neck, J.head, ...J.hips, ...J.knees, ...J.ankles, ...J.shs, ...J.els, ...J.hands].map(w) : Array.from({ length: 15 }, (_, i) => V3((i % 3) * 0.1, 0.3 + i * 0.08, 0));
      const off = V3(all[0].x, all[0].y - 0.7, all[0].z); if (len3(off) > 2.5) for (const q of all) { q.x -= off.x; q.y -= off.y; q.z -= off.z; } // (A dropped frame or two: start from where you are now.)
      const turn = -(g.spinRate || 0) * (g.air ? 1 : 0), over2 = -(g.flipRate || 0) * (g.air ? 1 : 0), up = g.vy, mid = all[0], stop = crash.what === 'the safety fence' || /tree|house|rock|tower|wall|deck/.test(crash.what) ? 0.35 : 1;
      let k = (crash.m * 7919 + 17) % 2147483647; const r = () => { k = (k * 16807) % 2147483647; return k / 2147483647 - 0.5; };
      this.p = all.map((q, i) => {
        const rx = q.x - mid.x, ry = q.y - mid.y, rz = q.z - mid.z, high = clamp(ry, -0.8, 0.8); // The feet stop first, so the head goes on: you fall forward.
        const v = V3(g.vx * stop + turn * rz + r() * 1.5, up + 0.8 - over2 * rz * 0.8 + r() * 1.2, -g.v * stop * (1 + (g.air ? 0.05 : 0.28) * high) - turn * rx + over2 * ry * 0.8 + r() * 1.5);
        return { x: q.x, y: q.y, z: q.z, px: q.x - v.x / 120, py: q.y - v.y / 120, pz: q.z - v.z / 120, r: [0.12, 0.09, 0.12, 0.1, 0.1, 0.06, 0.06, 0.07, 0.07, 0.07, 0.07, 0.05, 0.05, 0.04, 0.04][i] };
      });
      const P = this.p, L = (a, b, min) => ({ a, b, l: Math.hypot(P[a].x - P[b].x, P[a].y - P[b].y, P[a].z - P[b].z), min });
      const fix = (a, b, l, min) => ({ a, b, l, min });
      this.c = [L(0, 1), L(0, 3), L(0, 4), L(3, 4), L(1, 3), L(1, 4), L(1, 9), L(1, 10), L(9, 10), L(9, 3), L(10, 4), L(9, 4), L(10, 3), fix(1, 2, 0.19), fix(2, 9, 0.2, true), fix(2, 10, 0.2, true),
        fix(3, 5, THIGH), fix(4, 6, THIGH), fix(5, 7, SHIN), fix(6, 8, SHIN), fix(9, 11, UPPER), fix(10, 12, UPPER), fix(11, 13, FORE), fix(12, 14, FORE),
        fix(3, 7, 0.38, true), fix(4, 8, 0.38, true), fix(5, 6, 0.17, true), fix(7, 8, 0.2, true), fix(13, 0, 0.18, true), fix(14, 0, 0.18, true), fix(5, 1, 0.34, true), fix(6, 1, 0.34, true)];
      if (this.board) this.c.push(fix(7, 8, 0.52));
      this.skis = J && !this.board ? J.sk.map((q, i) => { const c = w(q.p), f = dirW(q.f), v = V3(g.vx * stop + r() * 5 + (i ? 1.5 : -1.5), up + 2.5 + r() * 2.5, -g.v * stop * (0.85 + r() * 0.3)); return { c, f, v, yaw: Math.atan2(f.x, -f.z), pitch: Math.asin(clamp(f.y, -1, 1)), roll: 0, wy: r() * 14, wp: r() * 16, wr: r() * 22, rest: false }; }) : null;
    }
    ground(g, x, z) { return g.ground(x + this.o.x, -(z + this.o.z)) - this.o.y; }
    step(g) {
      const h = 1 / 120, P = this.p;
      for (const p of P) {
        const vx = p.x - p.px, vy = (p.y - p.py) * 0.999 - G * h * h, vz = p.z - p.pz;
        p.px = p.x; p.py = p.y; p.pz = p.z; p.x += vx; p.y += vy; p.z += vz;
        const y = this.ground(g, p.x, p.z) + p.r;
        if (p.y < y) { // On the snow: it does not bounce much, and it rubs.
          const deep = Math.min(0.3, y - p.y), sp = Math.hypot(vx, vz) || 1e-6, k = Math.max(0, 1 - (0.38 * G * h * h + Math.max(0, -vy) * 0.16) / sp); // Rubbing slows it by a share of how hard it presses.
          p.y += deep; p.px = p.x - vx * k; p.pz = p.z - vz * k; p.py = p.y - Math.min(0.02, Math.max(0, -vy) * 0.06);
        }
      }
      for (let n = 0; n < 7; n++) for (const c of this.c) {
        const a = P[c.a], b = P[c.b]; let dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; const l = Math.hypot(dx, dy, dz) || 1e-4;
        if (c.min && l >= c.l) continue;
        const k = ((l - c.l) / l) * 0.5; dx *= k; dy *= k; dz *= k; a.x += dx; a.y += dy; a.z += dz; b.x -= dx; b.y -= dy; b.z -= dz;
      }
      if (this.skis) for (const q of this.skis) {
        q.v.y -= G * h; q.c.x += q.v.x * h; q.c.y += q.v.y * h; q.c.z += q.v.z * h;
        const y = this.ground(g, q.c.x, q.c.z) + 0.02;
        if (q.c.y < y) {
          q.c.y = y; const y2 = this.ground(g, q.c.x + q.v.x * 0.05, q.c.z + q.v.z * 0.05) + 0.02, along = (y2 - y) / 0.05; q.v.y = Math.max(q.v.y * -0.25, along);
          const s = Math.max(0, 1 - 1.1 * h); q.v.x *= s; q.v.z *= s; q.wy *= 1 - 3 * h; q.pitch *= 1 - 14 * h; q.wp *= 1 - 10 * h; q.wr *= 1 - 8 * h; const flat = Math.round(q.roll / Math.PI) * Math.PI; q.roll += (flat - q.roll) * 14 * h;
        }
        q.yaw += q.wy * h; q.pitch += q.wp * h; q.roll += q.wr * h;
      }
    }
    run(g) {
      while (this.t < Math.min(this.of.t, 4)) { this.t += 1 / 120; this.step(g); }
      const sk = S.skier, P = this.p, u = (q) => { const l = len3(q) || 1; return V3(q.x / l, q.y / l, q.z / l); };
      sk.root.position.set(this.o.x, this.o.y, this.o.z); sk.root.rotation.set(0, 0, 0); sk.flip.position.y = 0; sk.turn.position.y = 0; sk.flip.rotation.set(0, 0, 0); sk.turn.rotation.set(0, 0, 0); sk.lean.rotation.set(0, 0, 0); sk.body.rotation.y = 0;
      const up = u(minus(P[1], P[0])), fwd = u(cross3(up, minus(P[10], P[9]))), pf = u(cross3(up, minus(P[4], P[3])));
      const J = { pel: P[0], neck: P[1], fwd, pfwd: pf, head: P[2], hup: u(minus(P[2], P[1])), hfwd: fwd, hips: [P[3], P[4]], knees: [P[5], P[6]], ankles: [P[7], P[8]], shs: [P[9], P[10]], els: [P[11], P[12]], hands: [P[13], P[14]], tips: [], sk: [], bootUp: [] };
      for (let i = 0; i < 2; i++) {
        const shin = u(minus(J.knees[i], J.ankles[i])), f = u(cross3(shin, cross3(pf, shin)));
        J.bootUp.push(shin); J.sk.push({ p: plus(J.ankles[i], shin, -0.12), f: len3(f) > 0.1 ? f : pf, n: shin });
        const h = u(minus(J.hands[i], J.els[i])), tip = plus(J.hands[i], u(plus(h, V3(0, -0.5, 0.2))), 1.12); tip.y = Math.max(tip.y, this.ground(g, tip.x, tip.z) + 0.02); J.tips.push(tip);
      }
      if (this.board) { const f = u(minus(P[8], P[7])), sh = u(plus(J.bootUp[0], J.bootUp[1])), n = u(plus(sh, f, -dot3(sh, f))); J.deck = { p: plus(mix3(P[7], P[8], 0.5), n, -0.12), f, n }; J.bootUp = [n, n]; for (const q of J.sk) { q.n = n; q.f = cross3(n, f); } }
      if (this.skis) J.off = this.skis.map((q) => { const cp = Math.cos(q.pitch), f = V3(Math.sin(q.yaw) * cp, Math.sin(q.pitch), -Math.cos(q.yaw) * cp), r = V3(Math.cos(q.yaw), 0, Math.sin(q.yaw)), n0 = cross3(r, f), n = plus(V3(n0.x * Math.cos(q.roll), n0.y * Math.cos(q.roll), n0.z * Math.cos(q.roll)), r, Math.sin(q.roll));
        return { p: q.c, f, n }; });
      drawSkier(sk, J);
    }
  }

  function initScene() {
    let renderer;
    if (lastQ === null) lastQ = Arcade.gfx ? Arcade.gfx.start('ski', 2, -1) : 2;
    try { renderer = new T.WebGLRenderer({ canvas: glCanvas, antialias: lastQ >= 0, powerPreference: 'high-performance' }); }
    catch (e) { failed = true; return; }
    vA = new T.Vector3(); vB = new T.Vector3(); vC = new T.Vector3(); mA = new T.Matrix4(); mB = new T.Matrix4();
    LAMP_ON = new T.Color('#fff2c4'); TMP_C = new T.Color();
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.toneMapping = T.NeutralToneMapping;
    const scene = new T.Scene();
    scene.fog = new T.FogExp2('#d9e4ef', 0.002);
    const camera = new T.PerspectiveCamera(66, W / H, 0.2, 1600);

    const hemi = new T.HemisphereLight('#d2e2ff', '#8d93a6', 1.2); scene.add(hemi);
    const sun = new T.DirectionalLight('#fff1dc', 3);
    // Shadows fade out towards the edge of the area that has them, instead of stopping in a line.
    const SC = T.ShaderChunk, SK = 'shadowmap_pars_fragment';
    if (!SC[SK].includes('edgeFade')) SC[SK] = SC[SK].replace('return shadow;', 'vec2 edgeFade = abs(shadowCoord.xy * 2.0 - 1.0); return mix(shadow, 1.0, smoothstep(0.7, 0.98, max(edgeFade.x, edgeFade.y)));');
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 300 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.09;
    scene.add(sun, sun.target);
    const lamp = new T.SpotLight('#fff3df', 0, 90, 0.6, 0.9, 1); // Head torch at night.
    scene.add(lamp, lamp.target);

    // Sky: a big ball around the camera, coloured from the horizon up, with the sun (or moon) painted in,
    // a soft glow round it, and puffy clouds drifting slowly across. Clouds catch the sun's colour at sunset.
    const skyMat = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, toneMapped: false,
      uniforms: { top: { value: new T.Color() }, hor: { value: new T.Color() }, sunDir: { value: new T.Vector3() }, sunCol: { value: new T.Color() }, size: { value: 1 },
        cloudCol: { value: new T.Color() }, cover: { value: 0.5 }, time: { value: 0 } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }',
      fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; uniform float size; uniform vec3 cloudCol; uniform float cover; uniform float time; varying vec3 vDir;
        float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
        void main(){ vec3 d = normalize(vDir); vec3 c = mix(hor, top, pow(max(d.y, 0.0), 0.55));
          float s = max(dot(d, normalize(sunDir)), 0.0);
          float disc = smoothstep(1.0 - 0.0009 * size, 1.0 - 0.0006 * size, s);
          c += sunCol * (pow(s, 14.0) * 0.4 * size + pow(s, 120.0) * 0.5 * size);
          // Clouds: layers of noise on a flat ceiling above the valley.
          if (d.y > 0.0) {
            vec2 p = d.xz / (d.y + 0.12) * 1.6 + vec2(time * 0.004, time * 0.0015);
            float f = n2(p) * 0.5 + n2(p * 2.1 + 3.7) * 0.27 + n2(p * 4.3 + 9.1) * 0.15 + n2(p * 9.0) * 0.08;
            float m = smoothstep(1.0 - cover, 1.0 - cover + 0.28, f) * smoothstep(0.0, 0.16, d.y);
            float lit = 0.75 + 0.25 * smoothstep(0.2, 0.9, f) + pow(s, 6.0) * 0.6;
            c = mix(c, cloudCol * lit, m * 0.92);
            disc *= 1.0 - m * 0.85;
          }
          c += sunCol * disc * 4.0;
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const sky = new T.Mesh(new T.SphereGeometry(1000, 32, 16), skyMat); sky.renderOrder = -2; sky.frustumCulled = false; scene.add(sky);
    const starPos = [];
    for (let i = 0; i < 1400; i++) { const a = rand(0, Math.PI * 2), y = rand(0.05, 1), r = Math.sqrt(1 - y * y); starPos.push(Math.cos(a) * r * 900, y * 900, Math.sin(a) * r * 900); }
    const starGeo = new T.BufferGeometry(); starGeo.setAttribute('position', new T.Float32BufferAttribute(starPos, 3));
    const stars = new T.Points(starGeo, new T.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    stars.renderOrder = -1; stars.frustumCulled = false; scene.add(stars);
    // Northern lights: wavy curtains far ahead, glowing on top of the sky.
    const auroraMat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      uniforms: { time: { value: 0 }, night: { value: 0 } },
      vertexShader: `uniform float time; varying vec2 vUv; void main(){ vUv = uv; vec3 p = position;
          p.z += sin(p.x * 0.004 + time * 0.12) * 160.0 + sin(p.x * 0.011 - time * 0.2) * 50.0; p.y += sin(p.x * 0.006 + time * 0.15) * 30.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform float time; uniform float night; varying vec2 vUv;
        void main(){ float v = vUv.y; vec3 c = mix(vec3(0.15, 1.0, 0.55), vec3(0.6, 0.35, 1.0), smoothstep(0.35, 1.0, v));
          float rays = 0.55 + 0.45 * sin(vUv.x * 160.0 + sin(vUv.x * 23.0 + time * 0.7) * 3.0 + time * 0.5);
          float a = smoothstep(0.0, 0.18, v) * pow(1.0 - v, 1.4) * rays * night * 0.75;
          gl_FragColor = vec4(c * a, a);
          ${SHADER_END} }`,
    });
    const aurora = new T.Group();
    [[0, 0], [180, 120]].forEach(([dz, dy]) => { const m = new T.Mesh(new T.PlaneGeometry(2200, 260, 120, 1), auroraMat); m.position.set(0, 150 + dy * 0.6, -620 + dz); m.frustumCulled = false; aurora.add(m); });
    scene.add(aurora);

    // Big peaks at the far end of the valley, faded by the haze.
    const peaks = (() => {
      const g = new T.PlaneGeometry(3200, 700, 360, 30), p = g.attributes.position, col = [];
      const snow = new T.Color('#f2f6fc'), rock = new T.Color('#6f7a92'), c = new T.Color();
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i) + 350;
        let h = 40; [[0.0019, 120], [0.0043, 95], [0.0097, 45], [0.021, 18], [0.047, 6]].forEach(([f, a], j) => { h += a * Math.pow(1 - Math.abs(Math.sin(x * f + j * 1.7)), 1.6) * (0.6 + 0.9 * Math.abs(x) / 1600); });
        const yy = (y / 700) * h;
        p.setXYZ(i, x, yy, -Math.abs(x) * 0.25);
        c.copy(rock).lerp(snow, clamp((yy / h - 0.4) * 3 + noise(x * 0.02, yy * 0.02) * 0.6, 0, 1));
        col.push(c.r, c.g, c.b);
      }
      g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
      const m = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true })); m.frustumCulled = false;
      scene.add(m); return m;
    })();
    // Two more ranges far behind them, flat shapes in the colour of the haze, each paler than the one in front.
    const ranges = [[0, 330, 1.0], [2.3, 430, 1.5]].map(([seed, amp, wide]) => {
      const n = 260, pos = [], idx2 = [];
      for (let i = 0; i <= n; i++) {
        const x = (i / n - 0.5) * 4400 * wide;
        let h = 0.25 * amp; [[0.0011, 0.5], [0.0029, 0.3], [0.0071, 0.13], [0.017, 0.05]].forEach(([f, a], j) => { h += amp * a * Math.pow(1 - Math.abs(Math.sin(x * f / wide + seed + j * 2.1)), 1.5); });
        const z = -Math.abs(x) * 0.3;
        pos.push(x, -260, z, x, h, z);
        if (i < n) { const a = i * 2; idx2.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx2);
      const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: '#ffffff', fog: false, side: T.DoubleSide }));
      m.frustumCulled = false; m.renderOrder = -1; scene.add(m); return m;
    });

    // Terrain tiles, one per chunk, all sharing one list of triangles.
    const idx = [];
    for (let j = 0; j < ND - 1; j++) for (let i = 0; i < NU - 1; i++) { const a = j * NU + i; idx.push(a, a + 1, a + NU, a + 1, a + NU + 1, a + NU); }
    const index = new T.Uint32BufferAttribute(idx, 1);
    const groundMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.74 });
    const snowMap = { value: snowTexture() }, relief = { value: 1 };
    // Sparkly snow: tiny glints that twinkle as you move, on the snow close to you (not on rock).
    const sparkle = { value: 1 };
    groundMat.onBeforeCompile = (sh) => {
      sh.uniforms.sparkle = sparkle; sh.uniforms.snowMap = snowMap; sh.uniforms.relief = relief;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aU; varying vec3 vWPos; varying float vU;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vU = aU;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying float vU; uniform float sparkle; uniform float relief; uniform sampler2D snowMap;\nfloat glintHash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifndef PLAIN
        {
          // The run is groomed: corduroy ridges down the fall line, in passes of the groomer a few metres wide. Beside it the snow
          // is lumpy and blown by the wind. Small bumps fade out where they get too fine to see, so they don't flicker far away.
          float groomed = smoothstep(${(FLOOR + 0.5).toFixed(1)}, ${(FLOOR - 2.5).toFixed(1)}, abs(vU)), far = length(vViewPosition);
          float fine = 1.0 - smoothstep(0.1, 0.32, fwidth(vU * 5.25)), pass = vU / 4.6;
          vec2 small = (texture2D(snowMap, vWPos.xz * 0.31).xy - 0.5) * mix(0.9, 0.3, groomed) * smoothstep(60.0, 6.0, far);
          vec2 broad = (texture2D(snowMap, vWPos.zx * 0.043 + 0.3).xy - 0.5) * mix(1.0, 0.2, groomed);
          vec3 dn = vec3(small.x + broad.x + groomed * fine * 0.17 * cos(vU * 33.0), 0.0, small.y + broad.y);
          normal = normalize(normal + (viewMatrix * vec4(dn, 0.0)).xyz * relief);
          diffuseColor.rgb *= 1.0 - groomed * (0.04 * fine * (0.5 + 0.5 * sin(vU * 33.0)) + 0.03 * glintHash(vec3(floor(pass), 3.0, 1.0)));
        }
        #endif`)
        .replace('#include <tonemapping_fragment>', `#ifndef PLAIN
        {
          vec2 cell = floor(vWPos.xz * 5.0); vec2 inCell = fract(vWPos.xz * 5.0) - 0.5;
          vec3 toCam = normalize(cameraPosition - vWPos);
          float pick = glintHash(vec3(cell, floor(toCam.x * 9.0) + floor(toCam.z * 9.0) * 7.0));
          float spot = smoothstep(0.22, 0.0, length(inCell - (vec2(glintHash(vec3(cell, 1.0)), glintHash(vec3(cell, 2.0))) - 0.5) * 0.5));
          float snowy = smoothstep(0.75, 0.9, min(vColor.r, vColor.b));
          float near = smoothstep(55.0, 6.0, length(cameraPosition - vWPos));
          gl_FragColor.rgb += vec3(1.0, 0.98, 0.92) * step(0.975, pick) * spot * snowy * near * sparkle * 2.2;
        }
        #endif
        #include <tonemapping_fragment>`);
    };
    const tiles = [];
    for (let k = 0; k < CHUNKS + 4; k++) {
      const g = new T.BufferGeometry();
      g.setIndex(index);
      for (const a of ['position', 'normal', 'color']) g.setAttribute(a, new T.BufferAttribute(new Float32Array(NU * ND * 3), 3));
      g.setAttribute('aU', new T.BufferAttribute(new Float32Array(NU * ND), 1)); // How far across the run, for the corduroy.
      const m = new T.Mesh(g, groundMat); m.receiveShadow = true; m.frustumCulled = false; m.visible = false; m.chunk = null;
      scene.add(m); tiles.push(m);
    }

    const treeMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    const trees = new T.InstancedMesh(pineGeo(7, 7, true), treeMat, 1200);
    // The forest on the valley sides: lots of lighter trees that don't cast shadows, so phones keep up.
    // (At the extra-low quality the forest's trees are simpler shapes: a third of the triangles.)
    const forest = new T.InstancedMesh(lastQ < 0 ? pineGeo(3, 4) : pineGeo(6, 5), treeMat, 7000);
    forest.count = 0; forest.frustumCulled = false; scene.add(forest);
    // At the best quality the trees near you do throw shadows: simple cones that only the sun sees.
    const shade = new T.InstancedMesh(merged([{ geo: new T.ConeGeometry(1.25, 5.2, 6), m: at(0, 3.4, 0), color: '#ffffff' }]), new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), 1500);
    shade.count = 0; shade.frustumCulled = false; shade.castShadow = true; scene.add(shade);
    const rocks = new T.InstancedMesh(rockGeo(), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), 400);
    const coins = new T.InstancedMesh(new T.CylinderGeometry(0.42, 0.42, 0.08, 20).rotateX(Math.PI / 2),
      new T.MeshStandardMaterial({ color: '#ffc531', metalness: 0.35, roughness: 0.3, emissive: '#ff9d00', emissiveIntensity: 0.45 }), 400);
    for (const m of [trees, rocks, coins]) { m.count = 0; m.frustumCulled = false; m.castShadow = m !== coins; m.receiveShadow = true; scene.add(m); }

    const skier = makeSkier(); scene.add(skier.root); applyOutfit(skier);
    const blob = new T.Mesh(new T.CircleGeometry(0.7, 20).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#1b2140', transparent: true, opacity: 0.25, depthWrite: false }));
    scene.add(blob);

    // Ski tracks: two ribbons lying on the snow behind you.
    const tracks = [0, 1].map(() => {
      const g = new T.BufferGeometry(), id = [];
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(TRACK * 2 * 3), 3));
      g.setAttribute('normal', new T.BufferAttribute(new Float32Array(TRACK * 2 * 3).map((v, i) => (i % 3 === 1 ? 1 : 0)), 3));
      for (let i = 0; i < TRACK - 1; i++) { const a = i * 2; id.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      g.setIndex(id);
      const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: '#b9c7e2', roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      m.frustumCulled = false; m.receiveShadow = true; scene.add(m); return m;
    });

    const dot = dotTexture();
    const points = (n, size, color, opacity) => {
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
      const m = new T.Points(g, new T.PointsMaterial({ map: dot, size, color, transparent: true, opacity, depthWrite: false }));
      m.frustumCulled = false; scene.add(m); return m;
    };
    // Powder: soft puffs of snow that grow and fade, lit like the snow around them.
    const PUFFS = 700;
    const spray = (() => {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(PUFFS * 3), 3));
      g.setAttribute('aSize', new T.BufferAttribute(new Float32Array(PUFFS), 1));
      g.setAttribute('aAlpha', new T.BufferAttribute(new Float32Array(PUFFS), 1));
      const m = new T.Points(g, new T.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { map: { value: puffTexture() }, tint: { value: new T.Color('#ffffff') }, scale: { value: 400 } },
        vertexShader: `attribute float aSize; attribute float aAlpha; varying float vA; uniform float scale;
          void main(){ vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(aSize * scale / -mv.z, 220.0); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform sampler2D map; uniform vec3 tint; varying float vA;
          void main(){ float a = texture2D(map, gl_PointCoord).a * vA; if (a < 0.01) discard; gl_FragColor = vec4(tint, a);
          ${SHADER_END} }`,
      }));
      m.frustumCulled = false; scene.add(m); return m;
    })();
    const sparks = points(120, 0.35, '#ffd65a', 1), flakes = points(900, 0.12, '#ffffff', 0.85);
    const rampMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: T.DoubleSide });
    const dye = (color) => new T.MeshStandardMaterial({ color, roughness: 0.9, transparent: true, opacity: 0.78, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const dyeMat = dye('#1c62d6'), dyeMat2 = dye('#e0306a');
    const railMat = new T.MeshStandardMaterial({ color: '#e8433a', metalness: 0.6, roughness: 0.3 });
    const legMat = new T.MeshStandardMaterial({ color: '#4a5266', metalness: 0.4, roughness: 0.5 });
    const parkMap = bannerTexture(), bannerMat = new T.MeshStandardMaterial({ map: parkMap, roughness: 0.7, emissive: '#ffffff', emissiveMap: parkMap, emissiveIntensity: 0.35 });
    const bannerSide = new T.MeshStandardMaterial({ color: '#1b2350', roughness: 0.7 });
    // One banner for each park section, each in its own colour.
    const banners = {};
    for (const [text, col] of [['RAIL GARDEN', '#14405a'], ['JUMP LINE', '#5a2a10'], ['GAP JUMP', '#0f4a3a'], ['WALL RIDE', '#4a2a5a'], ['MEGA JUMP', '#5a1030'], ['SKI VILLAGE', '#6a1f1f'], ['HALFPIPE', '#123a6a'], ['STREET', '#3a3f4a']])
      { const map = bannerTexture(text, col); banners[text] = new T.MeshStandardMaterial({ map, roughness: 0.7, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.35 }); }
    const railMat2 = new T.MeshStandardMaterial({ color: '#2fd6a0', metalness: 0.6, roughness: 0.3 });
    const tubeMat = new T.MeshStandardMaterial({ color: '#ff7a1a', metalness: 0.1, roughness: 0.45 });
    const handMat = new T.MeshStandardMaterial({ color: '#ffd23f', metalness: 0.5, roughness: 0.35 });
    const wallMat = new T.MeshStandardMaterial({ color: '#b98a55', roughness: 0.8 });
    // Fans along the park, cheering, and big speakers.
    const fan = [{ geo: new T.CapsuleGeometry(0.19, 0.36, 3, 8), m: atR(0, 0.24, 0, 0, 0, 0, 1.12, 1, 0.8), color: '#ffffff' }];
    for (const s of [-1, 1]) { // Legs, and arms up in the air.
      fan.push({ geo: new T.CylinderGeometry(0.08, 0.075, 0.72, 6), m: atR(s * 0.1, -0.32, 0, 0, 0, s * 0.05), color: '#33384a' });
      fan.push({ geo: new T.CylinderGeometry(0.05, 0.06, 0.34, 6), m: atR(s * 0.27, 0.52, -0.02, 0, 0, s * -0.75), color: '#e4e4e4' }, { geo: new T.CylinderGeometry(0.045, 0.05, 0.34, 6), m: atR(s * 0.37, 0.8, -0.05, -0.2, 0, s * -0.1), color: '#e4e4e4' }, { geo: new T.SphereGeometry(0.055, 6, 5), m: at(s * 0.385, 0.99, -0.08), color: '#23262f' });
    }
    const crowdBody = new T.InstancedMesh(merged(fan), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), MAX_FANS);
    const crowdHead = new T.InstancedMesh(merged([{ geo: new T.SphereGeometry(0.115, 10, 8), m: at(0, 0, 0), color: '#e9b893' }, { geo: new T.SphereGeometry(0.128, 10, 6, 0, 6.3, 0, 1.5), m: atR(0, 0.02, 0, 0.2, 0, 0, 1, 1.15, 1), color: '#2b3040' }]), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), MAX_FANS);
    crowdBody.setColorAt(0, new T.Color('#ffffff'));
    const speakers = new T.InstancedMesh(merged([
      { geo: new T.BoxGeometry(1.1, 1.8, 0.9), m: at(0, 0.9, 0), color: '#1a1c24' },
      { geo: new T.CylinderGeometry(0.34, 0.34, 0.05, 16).rotateX(Math.PI / 2), m: at(0, 1.25, -0.46), color: '#565a66' },
      { geo: new T.CylinderGeometry(0.2, 0.2, 0.05, 16).rotateX(Math.PI / 2), m: at(0, 0.55, -0.46), color: '#565a66' },
    ]), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), 40);
    // The safety fence: posts and orange netting along both edges.
    const fencePosts = new T.InstancedMesh(new T.CylinderGeometry(0.05, 0.05, 1.3, 5).translate(0, 0.65, 0), new T.MeshStandardMaterial({ color: '#d9dde6', roughness: 0.5 }), 500);
    const fenceNet = new T.InstancedMesh(new T.PlaneGeometry(1, 1.05).rotateY(Math.PI / 2).translate(0, 0.62, 0),
      new T.MeshStandardMaterial({ color: '#ff6a1a', roughness: 0.8, side: T.DoubleSide, transparent: true, opacity: 0.88 }), 500);
    // Light towers: a tall pole with a bank of lamps that glow at night.
    const lightPoles = new T.InstancedMesh(merged([
      { geo: new T.CylinderGeometry(0.14, 0.2, 10, 8), m: at(0, 5, 0), color: '#59606f' },
      { geo: new T.BoxGeometry(0.15, 0.15, 2.2), m: at(0, 10, 0), color: '#59606f' },
    ]), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.4 }), 40);
    const lampMat = new T.MeshBasicMaterial({ color: '#fff2c4' });
    const lamps = new T.InstancedMesh(new T.BoxGeometry(0.5, 0.45, 2.2), lampMat, 40);
    const glow = points(40, 9, '#ffe4a0', 0); glow.material.blending = T.AdditiveBlending;
    // The chairlift: towers, two cables, and chairs that go round.
    const towers = new T.InstancedMesh(merged([
      { geo: new T.CylinderGeometry(0.3, 0.45, 12, 8), m: at(0, 6, 0), color: '#6d7484' },
      { geo: new T.BoxGeometry(4.2, 0.3, 0.4), m: at(0, 12, 0), color: '#6d7484' },
      { geo: new T.CylinderGeometry(0.35, 0.35, 0.2, 12).rotateZ(Math.PI / 2), m: at(-1.8, 11.8, 0), color: '#2a2d36' },
      { geo: new T.CylinderGeometry(0.35, 0.35, 0.2, 12).rotateZ(Math.PI / 2), m: at(1.8, 11.8, 0), color: '#2a2d36' },
    ]), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 }), 20);
    const cables = new T.InstancedMesh(new T.CylinderGeometry(0.035, 0.035, 1, 4).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: '#22252d', roughness: 0.6 }), 40);
    const chairs = new T.InstancedMesh(merged([
      { geo: new T.CylinderGeometry(0.03, 0.03, 2.2, 4), m: at(0, -1.1, 0), color: '#2a2d36' },
      { geo: new T.BoxGeometry(1.5, 0.1, 0.55), m: at(0, -2.2, 0.05), color: '#3a6fd8' },
      { geo: new T.BoxGeometry(1.5, 0.6, 0.08), m: at(0, -1.9, 0.33), color: '#3a6fd8' },
      { geo: new T.BoxGeometry(1.5, 0.04, 0.04), m: at(0, -1.75, -0.3), color: '#2a2d36' },
    ]), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), 120);
    // DJ booth lights pulse to the beat.
    const boothGlow = new T.MeshStandardMaterial({ color: '#ff2fd0', emissive: '#ff2fd0', emissiveIntensity: 1, roughness: 0.4 });
    const boothGlow2 = new T.MeshStandardMaterial({ color: '#3bf0ff', emissive: '#3bf0ff', emissiveIntensity: 1, roughness: 0.4 });
    for (const m of [crowdBody, crowdHead, speakers, fencePosts, fenceNet, lightPoles, lamps, towers, cables, chairs]) { m.count = 0; m.frustumCulled = false; m.castShadow = m !== lamps; scene.add(m); }
    // Little flags along both edges of a park.
    const flags = new T.InstancedMesh(merged([
      { geo: new T.CylinderGeometry(0.03, 0.03, 1.6, 5), m: at(0, 0.8, 0), color: '#ffffff' },
      { geo: new T.ShapeGeometry(new T.Shape([new T.Vector2(0, 1.15), new T.Vector2(0.6, 1.38), new T.Vector2(0, 1.6)])), m: at(0, 0, 0), color: '#ffffff' },
    ]), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: T.DoubleSide }), 200);
    flags.setColorAt(0, new T.Color('#ffffff')); flags.count = 0; flags.frustumCulled = false; flags.castShadow = true; scene.add(flags);

    // The village: houses, glowing windows, coloured lights along the eaves, chimney smoke and snowmen.
    const box1 = new T.BoxGeometry(1, 1, 1), icicle = new T.ConeGeometry(0.06, 0.5, 4);
    const clock = new T.CylinderGeometry(0.75, 0.75, 0.08, 20).rotateX(Math.PI / 2), spire = new T.ConeGeometry(2.4, 5.2, 4);
    const houseMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    const winMat = new T.MeshStandardMaterial({ color: '#2a3550', emissive: '#ffc96a', emissiveIntensity: 0.1, roughness: 0.2, metalness: 0.3 });
    const bulbMat = new T.PointsMaterial({ map: dot, size: 0.5, vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false });
    const smoke = points(400, 1.9, '#d4d9e2', 0.35);
    const snowmen = new T.InstancedMesh(snowmanGeo(), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), 40);
    snowmen.count = 0; snowmen.frustumCulled = false; snowmen.castShadow = true; scene.add(snowmen);
    const cableMat = new T.MeshStandardMaterial({ color: '#2a2d36', roughness: 0.5, metalness: 0.6 });
    const iceMat = new T.MeshStandardMaterial({ color: '#cdeefc', roughness: 0.08, metalness: 0.1 });
    const starMat = new T.MeshStandardMaterial({ color: '#ffd23f', emissive: '#ffb000', emissiveIntensity: 0.9, roughness: 0.3, metalness: 0.5 });
    // The banner on the gate at the top of the park.
    const startSign = textCanvas(1024, 160, (g) => {
      g.fillStyle = '#1b2350'; g.fillRect(0, 0, 1024, 160); g.fillStyle = '#ffd23f'; g.fillRect(0, 0, 1024, 12); g.fillRect(0, 148, 1024, 12);
      g.font = '800 92px "Archivo Wide", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.fillText('DROP IN', 512, 86); g.fillStyle = '#7fe3ff'; g.fillText('★', 110, 82); g.fillText('★', 914, 82);
    });
    startSign.draw();

    S = { shade, groundMat, dyeMat, dyeMat2, relief, renderer, scene, camera, hemi, sun, lamp, sky, skyMat, stars, aurora, auroraMat, peaks, ranges, tiles, trees, forest, rocks, coins, flags, rampMat, railMat, legMat, bannerMat, bannerSide, banners, railMat2, tubeMat, handMat, fencePosts, fenceNet, lightPoles, lampMat, lamps, glow, towers, cables, chairs, boothGlow, boothGlow2, wallMat, crowdBody, crowdHead, speakers, feats: [], skier, blob, tracks, spray, sparks, flakes, box1, icicle, clock, spire, houseMat, winMat, bulbMat, smoke, snowmen, cableMat, iceMat, starMat, treeMat, startMat: startSign.mat, start: null, built: '', sparkle, q: 2, lag: 1 / 60, watch: 0, last: null };
    // Metal, goggles and helmets reflect the sky and the snow.
    if (lastQ >= 0) try {
      const env = shineMap(renderer); S.env = env; S.shiny = [railMat, railMat2, handMat, legMat, tubeMat, cableMat, iceMat, winMat, skier.M.lens, skier.M.helmet, skier.M.skis, skier.metal];
      for (const m of S.shiny) if (m) { m.envMap = env; m.envMapIntensity = 0.9; }
    } catch (e) {}
    setQuality(lastQ);
  }
  // Before the 3D picture is given back, every shape, material and texture of the scene is let go too.
  function forgetScene() {
    try {
      S.scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) for (const m of [].concat(o.material)) { for (const k in m) { const v = m[k]; if (v && v.isTexture) v.dispose(); } m.dispose(); }
      });
      if (S.sun.shadow.map) S.sun.shadow.map.dispose();
      S.renderer.renderLists.dispose();
    } catch (e) {}
  }
  /* Picture quality. 2 = everything (sharper shadows on a computer), 1 = a smaller picture with lighter shadows,
     0 = also no shadows and no sparkle, -1 = a much smaller picture with no smooth edges, for a computer whose browser
     has no usable graphics chip (it starts there, see Arcade.gfx). A phone that can't keep up steps down by itself. */
  function setQuality(q) {
    const s = S, sh = s.sun.shadow, size = q === 2 && !coarse ? 2048 : 1024;
    s.q = q; s.watch = 0; s.lag = 1 / 60;
    const half = size > 1024 ? 56 : 42;
    Object.assign(sh.camera, { left: -half, right: half, top: half, bottom: -half }); sh.camera.updateProjectionMatrix(); s.shadeAhead = half * 0.62;
    if (sh.mapSize.x !== size) { sh.mapSize.set(size, size); if (sh.map) { sh.map.dispose(); sh.map = null; } }
    s.sun.castShadow = q >= 1;
    if (!!s.groundMat.defines.PLAIN !== q < 0) { if (q < 0) s.groundMat.defines.PLAIN = 1; else delete s.groundMat.defines.PLAIN; s.groundMat.needsUpdate = true; } // Extra low: smooth snow, no bumps or glints.
    s.pixels = q === 2 ? 1e6 : q === 1 ? 6e5 : q === 0 ? 4.2e5 : 1.4e5;
    s.crowdBody.visible = s.crowdHead.visible = q >= 0; // The extra-low quality has no crowd by the park.
    ski.lowest = q <= -1;
  }
  const TRACK = 90;

  /* ---------- Turning chunks into 3D ---------- */
  function fillTile(tile, ch) {
    const g = tile.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array, U = g.attributes.aU.array;
    const snow = new T.Color('#f8fafd'), blue = new T.Color('#e3eaf6'), rock = new T.Color('#4b4a4f'), rock2 = new T.Color('#77747a'), c = new T.Color(), r = new T.Color();
    for (let j = 0; j < ND; j++) {
      const d = ch.d0 + (j * CL) / (ND - 1), cx = center(d);
      for (let i = 0; i < NU; i++) {
        const x = cx + COLS[i], k = (j * NU + i) * 3;
        const n = normalAt(x, d);
        P[k] = x; P[k + 1] = height(x, d); P[k + 2] = -d; U[k / 3] = x - cx;
        N[k] = n[0]; N[k + 1] = n[1]; N[k + 2] = n[2];
        // Snow everywhere, with bare rock where it is too steep for snow to stay.
        const steep = clamp((0.42 - n[1]) / 0.15 + noise(x * 0.08, d * 0.08) * 0.35, 0, 1);
        c.copy(snow).lerp(blue, clamp(0.45 + noise(x * 0.03, d * 0.03) * 0.7 + noise(x * 0.3, d * 0.12) * 0.35, 0, 1) * 0.8);
        if (steep > 0) c.lerp(r.copy(rock2).lerp(rock, clamp(0.5 + noise(x * 0.2, d * 0.2), 0, 1)), steep);
        C[k] = c.r; C[k + 1] = c.g; C[k + 2] = c.b;
      }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.color.needsUpdate = g.attributes.aU.needsUpdate = true;
    tile.chunk = ch; tile.visible = true;
  }
  // Park features. Kickers are curved ramps of snow with a dyed lip, boxes are flat-topped slides,
  // and rails are metal bars on legs. All of them follow the slope.
  const STAIR_UP = 0.28, STAIR_TOP = 0.52; // Along the street stairs: the ramp up ends, then the platform ends and the steps start.
  /* The halfpipe: a flat bottom (hw each side of the middle), curved walls R high that go straight up at the top
     (the coping), and a flat deck behind them. The walls grow out of the snow at the start and sink back at the end. */
  function pipeWall(f, u, d) {
    const a = Math.abs(u) - f.hw, P = f.whole || f; // The pipe is built in pieces; the walls grow and sink at the ends of the whole pipe.
    if (a <= 0 || a > f.R + f.deck) return 0;
    const e = smooth((d - P.d) / 14) * smooth((P.d + P.len - d) / 14);
    return e * (a < f.R ? f.R - Math.sqrt(Math.max(0, f.R * f.R - a * a)) : f.R);
  }
  // Where a kicker is across the run at d. Most stand still, a ramp that follows the valley bends with it.
  const fxAt = (f, d) => (f.follow ? center(d) + f.u : f.x);
  // How high a kicker, a table or another built thing lifts the snow, s from 0 to 1 along it.
  function lift(f, s, ride) {
    if (f.type === 'table' || f.type === 'deck') return s < f.kn ? f.h : f.h * (1 - smooth((s - f.kn) / (1 - f.kn))); // Flat to the knuckle, then the landing.
    if (f.type === 'run') return f.h * smooth(s); // Up to a rail or a box, and level with it at the top.
    // Up to the first roof of the village: at the top it is as level as the roof.
    if (f.type === 'ramp') { const m = (SLOPE + 0.03) * f.len; return (3 * f.h - m) * s * s + (m - 2 * f.h) * s * s * s; }
    // The street stairs: a ramp up onto a platform, then a flight of steps down. ride: where skis go, from edge to edge of the steps.
    if (f.type === 'stairs') return s < STAIR_UP ? f.h * smooth(s / STAIR_UP) : s < STAIR_TOP ? f.h : ride ? f.h * (1 - (s - STAIR_TOP) / (1 - STAIR_TOP)) : f.h * (1 - Math.ceil(((s - STAIR_TOP) / (1 - STAIR_TOP)) * f.steps - 1e-6) / f.steps);
    return f.h * s * s;
  }
  // The same at a point: full height across the top, and down the shovelled sides (skirt metres wide).
  function liftAt(f, x, d) {
    if (d < f.d || d > f.d + f.len) return 0;
    const c = Math.abs(x - fxAt(f, d)) - f.w;
    if (c >= (f.skirt || 0)) return 0;
    return lift(f, (d - f.d) / f.len, true) * (c <= 0 ? 1 : smooth(1 - c / f.skirt));
  }
  // The top of a rail or box at d. Rainbow rails arch up and down, kinked rails step down in the middle.
  function bendAt(f, s) {
    if (f.shape === 'rainbow') return 0.85 * Math.sin(Math.PI * s);
    if (f.shape === 'down') return s < 0.35 ? 0 : -0.8 * (s - 0.35) / 0.65; // Flat, then down.
    if (f.shape === 'wave') return -0.45 * (clamp((s - 0.18) / 0.22, 0, 1) + clamp((s - 0.6) / 0.22, 0, 1)); // Down, flat, down, flat.
    if (f.shape === 'kink') return -0.75 * clamp((s - 0.3) / 0.4, 0, 1);
    return 0;
  }
  // A rail on a roof sits on the roof (f.base), not on the snow.
  const railTop = (f, d) => (f.yAt ? f.yAt(d) : (f.base != null ? f.base : height(center(d) + f.u, d)) + f.top + bendAt(f, clamp((d - f.d) / f.len, 0, 1)));
  // Where a rail is across the run. Most follow the valley; a rail from roof to roof has its own line.
  const railX = (f, d) => (f.xAt ? f.xAt(d) : center(d) + f.u);

  /* ---------- The ski village ----------
     Wooden houses in three rows: one down the middle of the run, with a kicker up onto its first roof,
     and one along each side. Roofs are level, so on the slope every house is a step lower than the one
     before: ski off the end of a roof and you drop onto the next one. A house is turned to follow the valley.
     In a house, c is across it (from the middle) and a is along it (from the middle, downhill). */
  const SN = 0.35; // Snow lying on a roof.
  const EDGE = 0.25; // How far past the walls a roof holds you. The eaves stick out further, but only to look at.
  const WALLS = ['#9a6a43', '#b5462f', '#e6cf9c', '#5f86b0', '#7d9a55', '#e9e4d8', '#c27a3a', '#8a3b52'];
  const SHUTTERS = ['#2f5d3a', '#8a2a22', '#2d4a7a', '#f2efe6'];
  const BULBS = ['#ff4d4d', '#ffd23f', '#4dd2ff', '#6dff8a', '#ff7ae0'];
  const TRIM = '#3b2a1e', FRAME = '#f4efe4', SNOWC = '#f4f7fc', ROOFWOOD = '#5a3a26', STONE = '#7b7f8a', ICE = '#dff3ff';
  function houseLocal(f, x, d) { const X = x - f.xm, D = d - f.dm; return [(X - f.k * D) / f.n, (D + f.k * X) / f.n]; }
  function toWorld(f, c, a) { return { x: f.xm + (c + f.k * a) / f.n, d: f.dm + (a - f.k * c) / f.n }; }
  // The top of the snow on a roof, or the church tower.
  function roofLocal(f, c, a) {
    if (f.tower && a < -f.L / 2 + 3.4 && Math.abs(c) < 1.7) return f.towerTop;
    let y = f.roof + f.pitch * (f.hw - Math.abs(c));
    if (f.lip) { const q = (a - (f.L / 2 + EDGE - f.lip.len)) / f.lip.len; if (q > 0) y += f.lip.h * q * q; }
    return y;
  }
  // The roof height over a point, or null if the point is not over the house. Below it is the house itself.
  function roofY(f, x, d) {
    const [c, a] = houseLocal(f, x, d);
    if (Math.abs(a) > f.L / 2 + EDGE || Math.abs(c) > f.hw + EDGE) return null;
    return roofLocal(f, c, a);
  }
  function wedge(f, lift, top, side, edge) {
    const pos = [], col = [], n = 10;
    const quad = (a, b, c, e, cl) => { for (const p of [a, b, c, a, c, e]) { pos.push(p[0], p[1], p[2]); col.push(cl.r, cl.g, cl.b); } };
    const pt = (s, sd, up) => { const d = f.d + s * f.len, x = (f.type === 'box' ? center(d) + f.u : fxAt(f, d)) + sd * f.w; return [x, height(x, d) + (up ? lift(s) : -0.3), -d]; };
    for (let i = 0; i < n; i++) {
      const s0 = i / n, s1 = (i + 1) / n;
      quad(pt(s0, -1, 1), pt(s0, 1, 1), pt(s1, 1, 1), pt(s1, -1, 1), edge && i === n - 1 ? edge : top);
      quad(pt(s0, -1, 0), pt(s0, -1, 1), pt(s1, -1, 1), pt(s1, -1, 0), side);
      quad(pt(s0, 1, 1), pt(s0, 1, 0), pt(s1, 1, 0), pt(s1, 1, 1), side);
    }
    quad(pt(1, -1, 1), pt(1, 1, 1), pt(1, 1, 0), pt(1, -1, 0), side);
    quad(pt(0, 1, 1), pt(0, -1, 1), pt(0, -1, 0), pt(0, 1, 0), side);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = new T.Mesh(g, S.rampMat); m.castShadow = m.receiveShadow = true;
    return m;
  }
  /* ---------- The snow you see ----------
     The 3D snow is made of flat triangles, so between their corners it lies a few centimetres over or under the real curve that you
     ride on. The skis are laid on the triangles (see fitFeet()), or their tips and edges would sink into the snow.
     meshY gives the height of such a mesh: H(j, i) is the height of a corner, j the row along the hill, i the column. */
  function meshY(j, t, cols, u, H) {
    let lo = 0, hi = cols.length - 1; if (u <= cols[0] || u >= cols[hi]) return -Infinity;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cols[m] <= u) lo = m; else hi = m; }
    const s = (u - cols[lo]) / (cols[hi] - cols[lo] || 1), b = H(j, hi), c = H(j + 1, lo);
    if (s + t <= 1) { const a = H(j, lo); return a + (b - a) * s + (c - a) * t; }
    const e = H(j + 1, hi); return e + (c - e) * (1 - s) + (b - e) * (1 - t);
  }
  const tileStep = CL / (ND - 1);
  function tileY(x, d) {
    const j = Math.floor(d / tileStep), t = d / tileStep - j, c0 = center(j * tileStep), c1 = center((j + 1) * tileStep);
    return meshY(j, t, COLS, x - c0 - (c1 - c0) * t, (r, i) => { const dd = r * tileStep; return height((r === j ? c0 : c1) + COLS[i], dd); });
  }
  // The corners of a jump's mesh across it: [metres from the middle, how far down the side (0 to 1)]. And how many rows it has.
  function snowCols(f) {
    const sk = f.skirt || 0.01, cols = [];
    for (const q of [1, 0.8, 0.6, 0.4, 0.2, 0]) cols.push([-f.w - sk * q, q]);
    for (const q of [-0.5, 0, 0.5]) cols.push([f.w * q, 0]);
    for (const q of [0, 0.2, 0.4, 0.6, 0.8, 1]) cols.push([f.w + sk * q, q]);
    return cols;
  }
  const snowRows = (f) => Math.max(8, Math.ceil(f.len / (f.type === 'table' || f.type === 'deck' ? 1.5 : 0.6)));
  function snowY(f, x, d) {
    if (d < f.d || d > f.d + f.len) return -Infinity;
    const C = f.cols || (f.cols = snowCols(f)), U = f.colU || (f.colU = C.map((c) => c[0])), n = snowRows(f), r = ((d - f.d) / f.len) * n, j = Math.min(n - 1, Math.floor(r)), t = r - j;
    const at = (k) => f.d + (k / n) * f.len, x0 = fxAt(f, at(j)), x1 = fxAt(f, at(j + 1));
    return meshY(j, t, U, x - x0 - (x1 - x0) * t, (k, i) => { const X = (k === j ? x0 : x1) + U[i], q = C[i][1]; return height(X, at(k)) + (q === 1 ? -0.12 : lift(f, k / n) * smooth(1 - q) + 0.012); });
  }
  const SNOW_FEATS = ['kick', 'big', 'mega', 'hip', 'table', 'deck', 'run', 'ramp'];
  /* Kickers, tables and landings: shovelled snow, flat on top with sloped sides, in the same snow as the run. Blue dye marks
     the lip, the knuckle and the edges, like the crew sprays on a real jump, so you can see the shape against white snow. */
  function snowMesh(f) {
    const pos = [], col = [], aU = [], idx = [], white = new T.Color('#f8fafd'), side = new T.Color('#e6edf8'), cut = new T.Color('#c3d2ea');
    const long = f.type === 'table' || f.type === 'deck', n = snowRows(f), cols = snowCols(f);
    const H = (x, d, k) => height(x, d) + k;
    const vert = (x, y, d, c) => { pos.push(x, y, -d); col.push(c.r, c.g, c.b); aU.push(x - center(d)); return pos.length / 3 - 1; };
    for (let j = 0; j <= n; j++) {
      const s = j / n, d = f.d + s * f.len, xc = fxAt(f, d), L = lift(f, s);
      for (const [o, q] of cols) { const x = xc + o, k = L * smooth(1 - q); vert(x, H(x, d, q === 1 ? -0.12 : k + 0.012), d, q > 0 ? side : white); }
    }
    const C = cols.length;
    for (let j = 0; j < n; j++) for (let i = 0; i < C - 1; i++) { const a = j * C + i; idx.push(a, a + 1, a + C, a + 1, a + C + 1, a + C); }
    // The straight cut faces: under the lip, and at the front of a gap jump's deck.
    for (const [s, dir] of [[0, -1], [1, 1]]) {
      if (lift(f, s) < 0.15) continue;
      const d = f.d + s * f.len, xc = fxAt(f, d), st = pos.length / 3;
      for (const [o, q] of cols) { const x = xc + o, k = lift(f, s) * smooth(1 - q); vert(x, H(x, d, k + 0.012), d, cut); vert(x, H(x, d, -0.3), d, cut); }
      for (let i = 0; i < C - 1; i++) { const a = st + i * 2; if (dir > 0) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('aU', new T.Float32BufferAttribute(aU, 1));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new T.Mesh(g, S.groundMat); m.castShadow = m.receiveShadow = true;
    const grp = new T.Group(); grp.add(m);
    // The dye: thin ribbons lying on the snow.
    const dp = [], di = [];
    const line = (pts, w) => { // pts: [across, along (0 to 1)]
      for (let i = 0; i < pts.length; i++) {
        const [o, s] = pts[i], d = f.d + s * f.len, along = pts.length > 1 && Math.abs(pts[1][0] - pts[0][0]) < 0.01, k = dp.length / 3;
        for (const e of [-1, 1]) { const dd = along ? d : d + e * w, x = fxAt(f, dd) + o + (along ? e * w : 0), s2 = clamp((dd - f.d) / f.len, 0, 1); dp.push(x, height(x, dd) + lift(f, s2) + 0.035, -dd); }
        if (i) di.push(k - 2, k - 1, k, k - 1, k + 1, k);
      }
    };
    const across = (s, w, a = -1, b = 1) => { const q = []; for (let i = 0; i <= 8; i++) q.push([f.w * (a + (b - a) * (i / 8)) * 0.985, s]); line(q, w); };
    const down = (o, a, b, w) => { const q = [], m2 = Math.max(4, Math.ceil(((b - a) * f.len) / 1.5)); for (let i = 0; i <= m2; i++) q.push([o, a + ((b - a) * i) / m2]); line(q, w); };
    if (LIP_TYPES.includes(f.type)) { across(1 - 0.16 / f.len, 0.13); across(1 - 0.75 / f.len, 0.05); for (const e of [-1, 1]) down(e * (f.w - 0.12), 0.25, 1, 0.05); }
    else if (long) {
      const kn = Math.max(f.kn, 0.02); across(kn, 0.1);
      for (const e of [-1, 1]) { down(e * (f.w - 0.15), kn, 0.96, 0.05); for (let m2 = kn * f.len + 5; m2 < f.len * 0.95; m2 += 5) across(m2 / f.len, 0.05, e > 0 ? 0.62 : -1, e > 0 ? 1 : -0.62); }
      if (f.type === 'deck') across(0.3 / f.len, 0.13);
    }
    if (di.length) {
      const dg = new T.BufferGeometry(); dg.setAttribute('position', new T.Float32BufferAttribute(dp, 3)); dg.setIndex(di); dg.computeVertexNormals();
      const dm = new T.Mesh(dg, f.type === 'mega' ? S.dyeMat2 : S.dyeMat); dm.receiveShadow = true; grp.add(dm);
    }
    return grp;
  }
  function featMesh(f) {
    let m;
    if (SNOW_FEATS.includes(f.type)) { m = snowMesh(f); m.feat = f; return m; }
    if (f.type === 'box') m = wedge(f, () => f.top, new T.Color('#e8eef8'), new T.Color('#2f6fe0'));
    else if (f.type === 'rail') {
      m = new T.Group();
      const pts = [];
      for (let s = 0; s <= f.len + 0.01; s += 0.5) { const d = f.d + s, x = railX(f, d); pts.push(new T.Vector3(x, railTop(f, d) - 0.05, -d)); }
      const tube = f.shape === 'tube', mat = tube ? S.tubeMat : f.shape === 'hand' ? S.handMat : f.shape ? S.railMat2 : S.railMat;
      const bar = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), pts.length * 2, tube ? 0.26 : 0.07, tube ? 14 : 8), mat);
      bar.castShadow = true; m.add(bar);
      if (tube) bar.position.y = -0.2; // A fat tube sits lower, so its top is where you slide.
      for (let s = 0.3; s < f.len; s += f.shape === 'gap' ? f.len - 0.6 : 3) {
        const d = f.d + Math.min(s, f.len - 0.3), x = railX(f, d), y = f.posts ? f.posts(d) : f.base != null ? f.base : height(x, d), h = railTop(f, d) - y;
        const leg = new T.Mesh(new T.CylinderGeometry(0.05, 0.07, h + 0.3, 6), S.legMat);
        leg.position.set(x, y + (h - 0.3) / 2, -d); leg.castShadow = true; m.add(leg);
      }
    } else if (f.type === 'pipe') m = pipeMesh(f);
    else if (f.type === 'stairs') m = stairsMesh(f);
    else if (f.type === 'arch') {
      // The park's entrance: two posts and a banner right across the run.
      m = new T.Group();
      const half = f.half || FLOOR - 1, xl = center(f.d) + f.u - half, xr = center(f.d) + f.u + half, top = Math.max(height(xl, f.d), height(xr, f.d)) + (f.tall || 8);
      for (const x of [xl, xr]) {
        const y0 = height(x, f.d) - 0.5, post = new T.Mesh(new T.CylinderGeometry(0.35, 0.4, top - y0 + 1.6, 10), S.legMat);
        post.position.set(x, (top + 1.6 + y0) / 2, -f.d); post.castShadow = true; m.add(post);
      }
      const bm = S.banners[f.text] || S.bannerMat;
      const banner = new T.Mesh(new T.BoxGeometry(xr - xl, 3, 0.3), [S.bannerSide, S.bannerSide, S.bannerSide, S.bannerSide, bm, S.bannerSide]);
      banner.position.set((xl + xr) / 2, top, -f.d); banner.castShadow = true; m.add(banner);
    } else if (f.type === 'booth') {
      // The DJ booth: a stage with a deck, the DJ, speaker stacks and glowing light bars.
      m = new T.Group();
      const g = new T.Group(); g.position.set(f.x, f.y, -f.d); g.rotation.y = f.side > 0 ? Math.PI / 2 : -Math.PI / 2; m.add(g);
      const box = (w, h, dp, mat, x, y, z) => { const o = new T.Mesh(new T.BoxGeometry(w, h, dp), mat); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
      const dark = S.legMat;
      box(6, 1.2, 4, S.bannerSide, 0, 0.6, 0);
      box(3, 1, 0.8, dark, 0, 1.7, -0.6);
      box(3, 0.12, 0.85, S.boothGlow, 0, 2.25, -0.6);
      for (const x of [-2.6, 2.6]) { box(1.1, 2.6, 1, dark, x, 2.5, -0.4); box(0.2, 4, 0.2, dark, x, 3.2, 1.6); }
      box(5.4, 0.25, 0.25, S.boothGlow2, 0, 5.2, 1.6);
      const dj = new T.Mesh(new T.CapsuleGeometry(0.3, 0.8, 3, 8), S.boothGlow2); dj.position.set(0, 2.25, 0.3); g.add(dj);
      const head = new T.Mesh(new T.SphereGeometry(0.2, 10, 8), S.legMat); head.position.set(0, 3.0, 0.3); g.add(head);
    } else if (f.type === 'house') m = houseMesh(f);
    else if (VILLAGE_MESH[f.type]) m = VILLAGE_MESH[f.type](f);
    else if (f.type === 'wall') {
      // A wooden wall at the side of the run, leaning out a little, on two posts.
      m = new T.Group();
      const dm = f.d + f.len / 2, x = center(dm) + f.u, y = height(x, dm);
      const wall = new T.Mesh(new T.BoxGeometry(0.18, 3.2, f.len), S.wallMat);
      wall.position.set(x, y + 1.5, -dm); wall.rotation.z = -Math.sign(f.u) * 0.3; wall.rotation.x = Math.atan(SLOPE); wall.castShadow = wall.receiveShadow = true; m.add(wall);
      const trim = new T.Mesh(new T.BoxGeometry(0.22, 0.25, f.len), S.railMat);
      trim.position.set(x + Math.sign(f.u) * 0.45, y + 3.0, -dm); trim.rotation.x = Math.atan(SLOPE); m.add(trim);
    }
    m.feat = f;
    return m;
  }
  // Quads into one mesh with a colour per corner, for the stairs.
  function quadMesh(build, mat = S.rampMat) {
    const pos = [], col = [], aU = [], c = new T.Color();
    build((a, b, e, g, cl) => { c.set(cl); for (const p of [a, b, e, a, e, g]) { pos.push(p[0], p[1], p[2]); col.push(c.r, c.g, c.b); aU.push(p[0] - center(-p[2])); } });
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); geo.setAttribute('aU', new T.Float32BufferAttribute(aU, 1));
    geo.computeVertexNormals();
    const m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = true;
    return m;
  }
  // The halfpipe's two walls: cut snow curving up to the coping, with a line of blue dye along it, a flat deck, and the outside wall down.
  function pipeMesh(f) {
    const prof = [], N = 14, white = new T.Color('#f8fafd'), cut = new T.Color('#dfe8f6'), dyeC = new T.Color('#3f86e6');
    for (let i = 0; i <= N; i++) { const t = (i / N) * Math.PI / 2; prof.push([f.R * Math.sin(t), f.hw + f.R * t, i > N - 2 ? cut : white, 0]); }
    prof.push([f.R + 0.02, f.hw + f.R * 1.6, dyeC, 0], [f.R + 0.13, f.hw + f.R * 1.62, dyeC, 0], [f.R + 0.14, 60, white, 0], [f.R + f.deck, 60, white, 0], [f.R + f.deck + 0.5, 60, cut, -1.2], [f.R + f.deck + 1.6, 60, white, -9]);
    const pos = [], col = [], aU = [], idx = [], n = Math.max(1, Math.round(f.len / 2)), C = prof.length;
    for (const side of [-1, 1]) {
      const st = pos.length / 3;
      for (let j = 0; j <= n; j++) for (const [a, u2, c, down] of prof) {
        const dd = f.d + (j / n) * f.len, u = side * (f.hw + a), x = center(dd) + u, top = pipeWall(f, side * Math.min(f.hw + a, f.hw + f.R + f.deck - 0.05), Math.min(dd, f.d + f.len - 0.001));
        pos.push(x, height(x, dd) + (down < -5 ? -0.2 : Math.max(-0.2, top + down)) + 0.012, -dd); col.push(c.r, c.g, c.b); aU.push(u2);
      }
      for (let j = 0; j < n; j++) for (let i = 0; i < C - 1; i++) { const a = st + j * C + i; if (side > 0) idx.push(a, a + 1, a + C, a + 1, a + C + 1, a + C); else idx.push(a, a + C, a + 1, a + 1, a + C, a + C + 1); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('aU', new T.Float32BufferAttribute(aU, 1));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new T.Mesh(g, S.groundMat); m.castShadow = m.receiveShadow = true;
    return m;
  }
  // The street: a snow ramp up to a snowy platform with concrete sides, then the concrete steps down.
  function stairsMesh(f) {
    const n = 90, P = (s, sd, up) => { const d = f.d + s * f.len, x = center(d) + f.u + sd * f.w; return [x, height(x, d) + (up ? lift(f, s) : -0.3), -d]; };
    const each = (fn) => { for (let i = 0; i < n; i++) fn(i / n, (i + 1) / n, i / n >= STAIR_TOP); }, g = new T.Group();
    g.add(quadMesh((quad) => each((s0, s1, stairs) => { if (!stairs) quad(P(s0, -1, 1), P(s0, 1, 1), P(s1, 1, 1), P(s1, -1, 1), '#f5f8fd'); }), S.groundMat));
    g.add(quadMesh((quad) => {
      each((s0, s1, stairs) => {
        const edge = stairs && lift(f, s1) < lift(f, s0) - 0.01, wall = stairs ? '#8e96a6' : '#a3abba';
        if (stairs) quad(P(s0, -1, 1), P(s0, 1, 1), P(s1, 1, 1), P(s1, -1, 1), edge ? '#ffd23f' : '#c9ced8');
        quad(P(s0, -1, 0), P(s0, -1, 1), P(s1, -1, 1), P(s1, -1, 0), wall); quad(P(s0, 1, 1), P(s0, 1, 0), P(s1, 1, 0), P(s1, 1, 1), wall);
      });
    }));
    return g;
  }
  // A house: walls with windows, doors, lanterns and wooden trim, a snowy roof with icicles and
  // a string of coloured lights, a chimney, and for the church a tower with a clock and a spire.
  function houseMesh(f) {
    const g = new T.Group(); g.position.set(f.xm, 0, -f.dm); g.rotation.y = -Math.atan(f.k);
    const P = [], panes = [], lamps = [], bulbs = [], bulbCol = [];
    const box = (list, x, y, z, sx, sy, sz, color, rz = 0) => list.push({ geo: S.box1, m: atR(x, y, z, 0, 0, rz, sx, sy, sz), color });
    const L = f.L, hw = f.hw, E = f.eave, ov = f.ov, p = f.pitch;
    const gnd = (c, a) => { const w = toWorld(f, c, a); return height(w.x, w.d); };
    let yb = Infinity;
    for (const c of [-hw, 0, hw]) for (const a of [-L / 2, 0, L / 2]) yb = Math.min(yb, gnd(c, a));
    yb -= 1.2;
    // Walls, corner posts and bands of trim between the floors.
    box(P, 0, (E + yb) / 2, 0, 2 * hw, E - yb, L, f.col);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(P, sx * hw, (E + yb) / 2, sz * L / 2, 0.32, E - yb, 0.32, TRIM);
    box(P, 0, E - 0.12, 0, 2 * hw + 0.12, 0.24, L + 0.12, TRIM);
    for (let y = E - 2.8; y > yb + 1.4; y -= 2.8) box(P, 0, y, 0, 2 * hw + 0.06, 0.14, L + 0.06, TRIM);
    const win = (x, y, z, across) => { // A window with a frame, a cross and shutters. across: the window faces sideways.
      const W2 = across ? [0.08, 1.35, 1.1] : [1.1, 1.35, 0.08], o = across ? [Math.sign(x), 0] : [0, Math.sign(z)];
      box(P, x, y, z, ...W2, FRAME);
      box(panes, x + o[0] * 0.05, y, z + o[1] * 0.05, across ? 0.04 : 0.85, 1.1, across ? 0.85 : 0.04, '#ffffff');
      box(P, x + o[0] * 0.07, y, z + o[1] * 0.07, across ? 0.03 : 0.07, 1.1, across ? 0.07 : 0.03, FRAME);
      box(P, x + o[0] * 0.07, y, z + o[1] * 0.07, across ? 0.03 : 0.85, 0.07, across ? 0.85 : 0.03, FRAME);
      if (f.shut) for (const k of [-1, 1]) box(P, x + o[0] * 0.02 + (across ? 0 : k * 0.8), y, z + o[1] * 0.02 + (across ? k * 0.8 : 0), across ? 0.05 : 0.42, 1.3, across ? 0.42 : 0.05, f.shut);
    };
    // The long sides that face a street get a door, a lantern and rows of windows.
    const sides = f.u === 0 ? [-1, 1] : [-Math.sign(f.u)];
    for (const s of sides) {
      const ad = -L / 2 + rand(2.2, Math.max(2.4, L * 0.35)), gd = gnd(s * hw, ad), x = s * (hw + 0.04);
      box(P, x, gd + 1.12, -ad, 0.08, 2.3, 1.45, FRAME);
      box(P, x + s * 0.03, gd + 1.05, -ad, 0.08, 2.1, 1.2, '#4a2c1a');
      box(P, s * (hw + 0.5), gd + 2.42, -ad, 1.0, 0.12, 1.8, TRIM);
      box(P, s * (hw + 0.5), gd + 2.52, -ad, 1.0, 0.1, 1.8, SNOWC);
      box(lamps, s * (hw + 0.16), gd + 2.0, -(ad + 1.05), 0.22, 0.32, 0.22, '#ffffff');
      for (let a = -L / 2 + 1.6; a <= L / 2 - 1.3; a += 2.8) {
        for (let y = E - 1.35; ; y -= 2.8) {
          if (y - 0.7 < gnd(s * hw, a) + 0.5) break;
          if (Math.abs(a - ad) < 1.5 && y < gd + 3.2) continue;
          win(x, y, -a, true);
        }
      }
    }
    // Windows on both ends. The downhill end stands tall on the slope, so it has more floors.
    for (const e of [-1, 1]) {
      const a = e * L / 2;
      for (const c of hw > 3 ? [-hw * 0.5, hw * 0.5] : [0])
        for (let y = E - 1.35; y - 0.7 > gnd(c, a) + 0.5; y -= 2.8) win(c, y, -(a + e * 0.04), false);
      if (p * hw > 1.4) win(0, E + p * hw * 0.38, -(a + e * 0.04), false);
    }
    // A balcony on the downhill end of the chalets.
    if (p && !f.tower && E - 2.75 - gnd(0, L / 2) > 1.4) {
      const y = E - 2.75, z = -(L / 2 + 0.6), w = hw * 1.3;
      box(P, 0, y, z, w, 0.14, 1.2, TRIM); box(P, 0, y + 0.1, z, w, 0.08, 1.2, SNOWC);
      box(P, 0, y + 0.95, z - 0.55, w, 0.08, 0.08, TRIM);
      for (let x = -w / 2; x <= w / 2 + 0.01; x += 0.3) box(P, x, y + 0.5, z - 0.55, 0.05, 0.9, 0.05, TRIM);
    }
    // The roof: snow on top of dark wood, with icicles and lights along the eaves.
    let eaveY;
    if (p) {
      const phi = Math.atan(p), cs = Math.cos(phi), sn = Math.sin(phi), Rt = f.roof + p * hw, w = (hw + ov) / cs, len = L + 2 * ov;
      for (const s of [-1, 1]) {
        const tcx = s * (hw + ov) / 2, tcy = Rt - p * (hw + ov) / 2, nx = s * sn, ny = cs;
        box(P, tcx - nx * 0.11, tcy - ny * 0.11, 0, w, 0.22, len, SNOWC, -s * phi);
        box(P, tcx - nx * 0.31 + s * cs * 0.06, tcy - ny * 0.31 - sn * 0.06, 0, w + 0.12, 0.18, len + 0.1, ROOFWOOD, -s * phi);
      }
      box(P, 0, Rt + 0.02, 0, 0.4, 0.16, len, SNOWC);
      const tri = new T.ExtrudeGeometry(new T.Shape([new T.Vector2(-hw, 0), new T.Vector2(hw, 0), new T.Vector2(0, p * hw)]), { depth: 0.2, bevelEnabled: false });
      P.push({ geo: tri, m: at(0, E, L / 2 - 0.2), color: f.col }, { geo: tri, m: at(0, E, -L / 2), color: f.col });
      eaveY = f.roof - p * ov - 0.42;
    } else {
      box(P, 0, E + 0.15, 0, 2 * (hw + ov), 0.3, L + 2 * ov, TRIM);
      box(P, 0, f.roof - 0.06, 0, 2 * (hw + ov) - 0.04, 0.14, L + 2 * ov - 0.04, SNOWC);
      if (f.lip) P.push({ geo: lipGeo(hw + ov - 0.05, L / 2 + EDGE - f.lip.len, L / 2 + EDGE, f.roof, f.lip.h), m: new T.Matrix4(), color: SNOWC });
      eaveY = E - 0.02;
    }
    for (const s of [-1, 1]) for (let a = -L / 2 - ov + 0.3; a < L / 2 + ov; a += 0.7) {
      if (Math.random() < 0.65) { const sy = rand(0.5, 1.5); P.push({ geo: S.icicle, m: atR(s * (hw + ov - 0.08), eaveY - 0.25 * sy, -a, Math.PI, 0, 0, 1, sy, 1), color: ICE }); }
      const bc = new T.Color(BULBS[(Math.round(a / 0.7) + (s > 0 ? 2 : 0)) % BULBS.length] || BULBS[0]);
      bulbs.push(s * (hw + ov + 0.03), eaveY - 0.08 - 0.1 * Math.abs(Math.sin(a * 1.6)), -a); bulbCol.push(bc.r, bc.g, bc.b);
    }
    // Chimneys.
    for (const c of f.chims) {
      const base = roofLocal(f, c.c, c.a) - 0.6;
      box(P, c.c, (base + c.top) / 2, -c.a, 0.75, c.top - base, 0.75, STONE);
      box(P, c.c, c.top + 0.06, -c.a, 0.95, 0.14, 0.95, TRIM);
      box(P, c.c, c.top + 0.17, -c.a, 0.95, 0.1, 0.95, SNOWC);
    }
    // The church tower, with a clock, bell openings, a spire and a gold cross.
    if (f.tower) {
      const T0 = f.towerY, z = L / 2 - 1.7;
      box(P, 0, (yb + T0) / 2, z, 3.2, T0 - yb, 3.2, f.col);
      box(P, 0, T0, z, 3.5, 0.3, 3.5, TRIM);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(P, sx * 1.6, (yb + T0) / 2, z + sz * 1.6, 0.3, T0 - yb, 0.3, TRIM);
      for (const [dx, dz, sx, sz] of [[0, 1.62, 1, 0.06], [0, -1.62, 1, 0.06], [1.62, 0, 0.06, 1], [-1.62, 0, 0.06, 1]]) box(P, dx, T0 - 1.0, z + dz, sx, 1.3, sz, '#1d2130');
      P.push({ geo: S.clock, m: at(0, T0 - 3.0, z + 1.62), color: '#f6f1e2' });
      box(P, 0, T0 - 2.78, z + 1.68, 0.08, 0.5, 0.03, TRIM); box(P, 0.17, T0 - 3.0, z + 1.68, 0.36, 0.07, 0.03, TRIM);
      P.push({ geo: S.spire, m: at(0, T0 + 2.6, z, Math.PI / 4), color: '#3d4a5c' });
      box(P, 0, T0 + 5.6, z, 0.12, 0.9, 0.12, '#ffd23f'); box(P, 0, T0 + 5.75, z, 0.5, 0.12, 0.12, '#ffd23f');
    }
    const body = new T.Mesh(merged(P), S.houseMat); body.castShadow = body.receiveShadow = true; g.add(body);
    if (panes.length) g.add(new T.Mesh(merged(panes), S.winMat));
    if (lamps.length) g.add(new T.Mesh(merged(lamps), S.lampMat));
    const bg = new T.BufferGeometry();
    bg.setAttribute('position', new T.Float32BufferAttribute(bulbs, 3)); bg.setAttribute('color', new T.Float32BufferAttribute(bulbCol, 3));
    g.add(new T.Points(bg, S.bulbMat));
    for (const part of P) if (part.geo !== S.box1 && part.geo !== S.icicle && part.geo !== S.clock && part.geo !== S.spire) part.geo.dispose();
    return g;
  }

  // Parts lists into one group: solid parts, glass, lamps, shiny ice and coloured bulbs. Geometries in `own` are thrown away after.
  function partsGroup(o) {
    const g = new T.Group();
    const add = (list, mat, shadow) => { if (!list || !list.length) return; const m = new T.Mesh(merged(list), mat); if (shadow) m.castShadow = m.receiveShadow = true; g.add(m); };
    add(o.P, S.houseMat, true); add(o.panes, S.winMat); add(o.lamps, S.lampMat); add(o.ice, S.iceMat, true); add(o.star, S.starMat);
    if (o.bulbs && o.bulbs.length) {
      const bg = new T.BufferGeometry();
      bg.setAttribute('position', new T.Float32BufferAttribute(o.bulbs, 3)); bg.setAttribute('color', new T.Float32BufferAttribute(o.bulbCol, 3));
      g.add(new T.Points(bg, S.bulbMat));
    }
    for (const geo of o.own || []) geo.dispose();
    return g;
  }
  // Helpers for building: a box (centre, size, colour, turns), and a coloured bulb.
  function kit() {
    const o = { P: [], panes: [], lamps: [], ice: [], star: [], bulbs: [], bulbCol: [], own: [] };
    o.box = (list, x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0) => list.push({ geo: S.box1, m: atR(x, y, z, rx, ry, rz, sx, sy, sz), color });
    o.geo = (g) => { o.own.push(g); return g; };
    o.bulb = (x, y, z, i) => { const c = new T.Color(BULBS[((i % BULBS.length) + BULBS.length) % BULBS.length]); o.bulbs.push(x, y, z); o.bulbCol.push(c.r, c.g, c.b); };
    return o;
  }
  const VILLAGE_MESH = {
    // Strings of coloured lights across a street, between two lamp posts, with little flags.
    garland(f) {
      const K = kit(), d = f.d, cx = center(d), xs = [cx + f.side * 5.5, cx + f.side * 13.6], ends = [];
      for (const x of xs) {
        const y = height(x, d);
        K.box(K.P, x, y + 3, -d, 0.16, 6, 0.16, '#2a2d36'); K.box(K.P, x, y + 0.3, -d, 0.4, 0.6, 0.4, '#2a2d36');
        K.box(K.P, x, y + 6.08, -d, 0.55, 0.12, 0.55, '#2a2d36'); K.box(K.lamps, x, y + 5.8, -d, 0.38, 0.42, 0.38, '#ffffff');
        K.box(K.P, x + f.side * 0.3, y + 4.2, -d, 0.5, 0.06, 0.06, '#2a2d36');
        ends.push([x, y + 5.5]);
      }
      const flag = K.geo(new T.ConeGeometry(0.2, 0.42, 3)), FL = ['#e8333a', '#ffd23f', '#2fd6a0', '#2a63e8'];
      const pt = (t) => [ends[0][0] + (ends[1][0] - ends[0][0]) * t, ends[0][1] + (ends[1][1] - ends[0][1]) * t - 1.1 * 4 * t * (1 - t)];
      const wire = [];
      for (let i = 0; i <= 24; i++) { const [x, y] = pt(i / 24); wire.push(new T.Vector3(x, y, -d)); if (i % 2 === 0) K.bulb(x, y - 0.12, -d, i / 2); else K.P.push({ geo: flag, m: atR(x, y - 0.25, -d, Math.PI, 0, 0), color: FL[(i >> 1) % 4] }); }
      const g = partsGroup(K), w = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(wire), 24, 0.02, 4), S.cableMat); g.add(w);
      return g;
    },
    // The giant Christmas tree: a huge snowy pine with lights spiralling round it, a gold star and presents.
    xtree(f) {
      const K = kit(), x = f.x, y = f.y, d = f.d, S2 = 2.55;
      for (let i = 0; i < 150; i++) {
        const h = i / 150, a = i * 0.62, r = (3.6 - h * 3.0) * S2 / 2.55 + 0.15, yy = y + 2.8 + h * 12.5;
        K.bulb(x + Math.cos(a) * r, yy, -(d + Math.sin(a) * r), i);
      }
      K.star.push({ geo: K.geo(new T.OctahedronGeometry(0.9)), m: atR(x, y + 17.2, -d, 0, 0, 0, 1, 1.3, 0.45), color: '#ffffff' });
      K.box(K.P, x, y + 16.4, -d, 0.15, 0.8, 0.15, '#ffd23f');
      const PR = ['#e8333a', '#2a63e8', '#ffd23f', '#2fd6a0', '#ff7ab8', '#7a4dff'];
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * 6.28 + 0.3, r = rand(3.2, 4.2), px = x + Math.cos(a) * r, pd = d + Math.sin(a) * r, py = height(px, pd), sz = rand(0.6, 1.1);
        K.box(K.P, px, py + sz / 2, -pd, sz, sz, sz, PR[i % 6], 0, a, 0);
        K.box(K.P, px, py + sz / 2, -pd, sz + 0.04, sz + 0.02, 0.14, '#f4f4f4', 0, a, 0);
        K.box(K.P, px, py + sz / 2, -pd, 0.14, sz + 0.03, sz + 0.04, '#f4f4f4', 0, a, 0);
      }
      // A low fence round it.
      for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.28, px = x + Math.cos(a) * 4.8, pd = d + Math.sin(a) * 4.8; K.box(K.P, px, height(px, pd) + 0.4, -pd, 0.12, 0.8, 0.12, '#c8302b'); }
      const g = partsGroup(K), tree = new T.Mesh(pineGeo(9, 12, true), S.treeMat);
      tree.position.set(x, y - 0.3, -d); tree.scale.set(S2, S2 * 1.05, S2); tree.castShadow = true; g.add(tree);
      return g;
    },
    // The ice rink: a level sheet of ice on a snow terrace, with boards round it, lights and a little hut.
    rink(f) {
      const K = kit(), x = f.x, d = f.d, yl = f.yl, RX = 6, RZ = 7;
      K.P.push({ geo: K.geo(new T.CylinderGeometry(1, 1, 1, 40)), m: atR(x, yl - 2.2, -d, 0, 0, 0, RX + 0.7, 4.4, RZ + 0.7), color: SNOWC });
      K.ice.push({ geo: K.geo(new T.CylinderGeometry(1, 1, 0.1, 40)), m: atR(x, yl - 0.02, -d, 0, 0, 0, RX, 1, RZ), color: '#ffffff' });
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * 6.28, a2 = ((i + 1) / 40) * 6.28, x1 = x + Math.cos(a) * RX, z1 = d + Math.sin(a) * RZ, x2 = x + Math.cos(a2) * RX, z2 = d + Math.sin(a2) * RZ;
        const len = Math.hypot(x2 - x1, z2 - z1), yaw = Math.atan2(x2 - x1, -(z2 - z1));
        K.box(K.P, (x1 + x2) / 2, yl + 0.4, -(z1 + z2) / 2, 0.12, 0.8, len + 0.05, i % 2 ? '#f4f4f4' : '#2a63e8', 0, yaw, 0);
        if (i % 4 === 0) K.bulb(x1, yl + 2.6 - 0.4 * Math.abs(Math.sin(a * 2)), -z1, i / 4);
      }
      for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.28 + 0.78, px = x + Math.cos(a) * (RX + 0.3), pd = d + Math.sin(a) * (RZ + 0.3); K.box(K.P, px, yl + 1.5, -pd, 0.14, 3, 0.14, '#2a2d36'); K.box(K.lamps, px, yl + 3.1, -pd, 0.4, 0.3, 0.4, '#ffffff'); }
      // The skate hut on the far side.
      const hx = x + Math.sign(f.u) * (RX + 2.5), hy = height(hx, d);
      K.box(K.P, hx, hy + 1.3, -d, 2.6, 2.6 + (yl - hy), 3.6, '#8a5a3a'); K.box(K.P, hx, hy + 2.8 + (yl - hy) / 2, -d, 3.2, 0.25, 4.2, SNOWC);
      K.box(K.panes, hx - Math.sign(f.u) * 1.32, yl + 1, -d, 0.05, 1, 1.6, '#ffffff');
      return partsGroup(K);
    },
    // A Christmas market stall: wooden walls, a counter with things to sell, a striped awning and lights.
    stall(f) {
      const K = kit(), y = height(f.x, f.d), P = K.P, box = K.box;
      box(P, 0, -0.3, 0, 4.3, 1.4, 3.8, '#6b4a30');
      box(P, 0, 1.3, -1.6, 4.2, 2.8, 0.15, '#8a5a3a');
      for (const sx of [-1, 1]) { box(P, sx * 2.05, 1.3, -0.1, 0.15, 2.8, 3.1, '#8a5a3a'); box(P, sx * 2.05, 1.4, 1.55, 0.14, 2.8, 0.14, '#5a3a22'); }
      box(P, 0, 0.55, 1.35, 4.2, 1.1, 0.7, '#a0683e'); box(P, 0, 1.13, 1.35, 4.3, 0.08, 0.8, '#5a3a22');
      const GOODS = ['#e8333a', '#ffd23f', '#2fd6a0', '#ff7ab8', '#f4f4f4', '#d98a1a'];
      for (let i = 0; i < 7; i++) box(P, -1.7 + i * 0.57, 1.3, 1.35 + rand(-0.15, 0.15), 0.32, rand(0.18, 0.4), 0.3, GOODS[(Math.random() * 6) | 0]);
      for (let i = 0; i < 7; i++) box(P, -1.8 + i * 0.6, 2.95, 0.15, 0.6, 0.12, 3.9, i % 2 ? '#f4f4f4' : f.col, 0.18, 0, 0);
      box(P, 0, 3.15, 0.0, 4.4, 0.14, 3.8, SNOWC, 0.18, 0, 0);
      box(P, 0, 3.8, -1.0, 2.6, 0.6, 0.1, f.col);
      for (let i = 0; i < 12; i++) K.bulb(-2.1 + i * 0.38, 2.55 - 0.1 * Math.abs(Math.sin(i * 1.7)), 2.0, i);
      box(K.lamps, 0, 2.4, 1.4, 0.3, 0.3, 0.3, '#ffffff');
      const g = partsGroup(K); g.position.set(f.x, y, -f.d); g.rotation.y = -f.side * Math.PI / 2;
      return g;
    },
    // A frozen fountain: a stone basin full of ice, a column, a bowl hung with icicles and a frozen jet on top.
    fountain(f) {
      const K = kit(), x = f.x, d = f.d, y = Math.max(height(x, d - 2), height(x, d + 2)) + 0.75, P = K.P;
      const cyl = K.geo(new T.CylinderGeometry(1, 1, 1, 8));
      P.push({ geo: cyl, m: atR(x, y - 1.2, -d, 0, 0.39, 0, 2.1, 2.4, 2.1), color: '#8e8a82' });
      P.push({ geo: cyl, m: atR(x, y + 0.02, -d, 0, 0.39, 0, 2.2, 0.16, 2.2), color: '#a9a49a' });
      K.ice.push({ geo: cyl, m: atR(x, y + 0.04, -d, 0, 0.39, 0, 1.9, 0.12, 1.9), color: '#ffffff' });
      P.push({ geo: cyl, m: atR(x, y + 1.1, -d, 0, 0, 0, 0.3, 2.2, 0.3), color: '#a9a49a' });
      P.push({ geo: K.geo(new T.CylinderGeometry(1.1, 0.4, 0.4, 12)), m: at(x, y + 2.35, -d), color: '#a9a49a' });
      K.ice.push({ geo: K.geo(new T.ConeGeometry(0.35, 1.3, 8)), m: at(x, y + 3.15, -d), color: '#ffffff' });
      for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.28, sy = rand(1, 2.4); K.ice.push({ geo: S.icicle, m: atR(x + Math.cos(a) * 1.0, y + 2.1 - 0.25 * sy, -(d + Math.sin(a) * 1.0), Math.PI, 0, 0, 1.6, sy, 1.6), color: '#ffffff' }); }
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; K.ice.push({ geo: S.icicle, m: atR(x + Math.cos(a) * 0.5, y + 0.9, -(d + Math.sin(a) * 0.5), Math.PI + Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35, 2.2, 3.2, 2.2), color: '#ffffff' }); }
      return partsGroup(K);
    },
    /* The clock tower gate right across the run: two towers either side of a tall arch, a clock tower on top with a
       clock on both faces and a spire, castle walls out to the fences, flags and lights. */
    clocktower(f) {
      const K = kit(), P = K.P, box = K.box, d = f.d, cx = center(d), y = f.y, ST = '#b9b0a0', ST2 = '#9a9183', z = -d;
      for (const s2 of [-1, 1]) {
        const tx = cx + s2 * 9;
        box(P, tx, y + 7, z, 6, 18, 6, ST); box(P, tx, y + 16.2, z, 6.6, 0.5, 6.6, ST2);
        for (const a of [-1, 1]) for (const b of [-1, 0, 1]) { box(P, tx + a * 2.8, y + 17, z + b * 2.8, 1, 1.2, 1, ST); box(P, tx + b * 2.8, y + 17, z + a * 2.8, 1, 1.2, 1, ST); }
        box(P, tx, y + 17.6, z, 6, 0.12, 6, SNOWC);
        for (const fz of [-3.03, 3.03]) for (const wy of [4, 9, 13]) box(K.panes, tx, y + wy, z + fz, 1.2, 1.8, 0.05, '#ffffff');
        box(P, tx, y + 19.6, z, 0.12, 4, 0.12, '#59606f'); box(P, tx + 0.8, y + 21, z, 1.6, 1, 0.05, s2 < 0 ? '#e8333a' : '#2a63e8');
        // Castle walls out to the edge of the run.
        const wx = cx + s2 * 20;
        box(P, wx, y + 2.5, z, 16, 9, 4, ST2); box(P, wx, y + 7.1, z, 16.4, 0.3, 4.4, SNOWC);
        for (let k = -7; k <= 7; k += 2) box(P, wx + k, y + 7.7, z + 1.6, 1, 1, 0.8, ST2);
        for (const fz of [-1, 1]) { box(K.lamps, cx + s2 * 6.3, y + 4, z + fz * 3.2, 0.35, 0.5, 0.3, '#ffffff'); }
        // The arch: stepped stones in the top corners.
        box(P, cx + s2 * 5.4, y + 11.4, z, 1.2, 1.2, 6, ST); box(P, cx + s2 * 5.0, y + 11.8, z, 0.6, 0.4, 6, ST);
      }
      box(P, cx, y + 14, z, 12, 4, 6, ST); // Over the arch.
      for (let i = 0; i <= 16; i++) { const t = i / 16; K.bulb(cx - 6 + 12 * t, y + 11.6 + 0.5 * Math.sin(t * Math.PI), z + 3.1, i); K.bulb(cx - 6 + 12 * t, y + 11.6 + 0.5 * Math.sin(t * Math.PI), z - 3.1, i + 2); }
      // The clock tower.
      box(P, cx, y + 21, z, 8, 10, 5.6, '#ece6d8'); box(P, cx, y + 26.1, z, 8.8, 0.4, 6.4, TRIM); box(P, cx, y + 16.2, z, 8.6, 0.4, 6.2, TRIM);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(P, cx + sx * 4, y + 21, z + sz * 2.8, 0.4, 10, 0.4, TRIM);
      for (const fz of [-1, 1]) {
        const zz = z + fz * 2.85;
        P.push({ geo: S.clock, m: atR(cx, y + 22, zz, 0, 0, 0, 3.4, 3.4, 1), color: '#c89a2a' });
        P.push({ geo: S.clock, m: atR(cx, y + 22, zz + fz * 0.05, 0, 0, 0, 3, 3, 1), color: '#f6f1e2' });
        for (let h = 0; h < 12; h++) { const a = (h / 12) * 6.28; box(P, cx + Math.sin(a) * 1.9, y + 22 + Math.cos(a) * 1.9, zz + fz * 0.1, 0.14, h % 3 ? 0.25 : 0.45, 0.04, TRIM, 0, 0, -a); }
        const hr = rand(0, 6.28), mn = rand(0, 6.28);
        box(P, cx + Math.sin(hr) * 0.55, y + 22 + Math.cos(hr) * 0.55, zz + fz * 0.13, 0.16, 1.1, 0.04, TRIM, 0, 0, -hr);
        box(P, cx + Math.sin(mn) * 0.8, y + 22 + Math.cos(mn) * 0.8, zz + fz * 0.15, 0.1, 1.6, 0.04, TRIM, 0, 0, -mn);
        box(K.panes, cx, y + 18, zz, 2.4, 1.8, 0.05, '#ffffff');
        box(K.lamps, cx, y + 25.2, zz, 4, 0.12, 0.08, '#ffffff');
      }
      P.push({ geo: S.spire, m: atR(cx, y + 30, z, 0, Math.PI / 4, 0, 2.0, 1.6, 1.5), color: '#3d4a5c' });
      K.star.push({ geo: K.geo(new T.SphereGeometry(0.45, 12, 8)), m: at(cx, y + 34.6, z), color: '#ffffff' });
      box(P, cx, y + 35.5, z, 0.12, 1.6, 0.12, '#ffd23f');
      return partsGroup(K);
    },
  };
  // A snowy kicker on the end of a flat roof: y0 is the roof, it rises by h along the last part (a0 to a1).
  function lipGeo(hw, a0, a1, y0, h) {
    const pos = [], n = 8;
    const pt = (q, c, up) => [c, y0 + (up ? h * q * q : -0.05), -(a0 + (a1 - a0) * q)];
    const quad = (a, b, c, e) => { for (const v of [a, b, c, a, c, e]) pos.push(v[0], v[1], v[2]); };
    for (let i = 0; i < n; i++) {
      const q0 = i / n, q1 = (i + 1) / n;
      quad(pt(q0, -hw, 1), pt(q0, hw, 1), pt(q1, hw, 1), pt(q1, -hw, 1));
      quad(pt(q0, -hw, 0), pt(q0, -hw, 1), pt(q1, -hw, 1), pt(q1, -hw, 0));
      quad(pt(q0, hw, 1), pt(q0, hw, 0), pt(q1, hw, 0), pt(q1, hw, 1));
    }
    quad(pt(1, -hw, 1), pt(1, hw, 1), pt(1, hw, 0), pt(1, -hw, 0));
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    return g;
  }
  // A snowman with a carrot nose, a hat, a scarf and stick arms, looking up the hill.
  function snowmanGeo() {
    const ball = new T.SphereGeometry(1, 14, 10), parts = [
      { geo: ball, m: atR(0, 0.55, 0, 0, 0, 0, 0.6, 0.58, 0.6), color: '#f4f7fc' },
      { geo: ball, m: atR(0, 1.35, 0, 0, 0, 0, 0.44, 0.44, 0.44), color: '#f4f7fc' },
      { geo: ball, m: atR(0, 1.95, 0, 0, 0, 0, 0.3, 0.3, 0.3), color: '#f4f7fc' },
      { geo: new T.ConeGeometry(0.06, 0.35, 6).rotateX(Math.PI / 2), m: at(0, 1.95, 0.42), color: '#ff7a1a' },
      { geo: new T.CylinderGeometry(0.24, 0.24, 0.34, 12), m: at(0, 2.36, 0), color: '#1a1c24' },
      { geo: new T.CylinderGeometry(0.38, 0.38, 0.04, 14), m: at(0, 2.2, 0), color: '#1a1c24' },
      { geo: new T.CylinderGeometry(0.31, 0.34, 0.12, 12), m: at(0, 1.72, 0), color: '#e8333a' },
    ];
    for (const s of [-1, 1]) {
      parts.push({ geo: ball, m: atR(s * 0.1, 2.03, 0.26, 0, 0, 0, 0.045, 0.045, 0.045), color: '#1a1c24' });
      parts.push({ geo: new T.CylinderGeometry(0.025, 0.03, 0.9, 4), m: atR(s * 0.7, 1.55, 0, 0, 0, s * 1.05), color: '#5a3a22' });
    }
    for (const y of [1.2, 1.4, 1.6]) parts.push({ geo: ball, m: atR(0, y, Math.sqrt(Math.max(0, 0.44 * 0.44 - (y - 1.35) ** 2)) - 0.01, 0, 0, 0, 0.045, 0.045, 0.045), color: '#1a1c24' });
    return merged(parts);
  }
  /* The top of the park, where every run starts: a flat shelf with a wooden gate at its edge, a start hut beside it, blue dye
     lines down to the first kicker, and flags along the drop. */
  function startMesh() {
    const grp = new T.Group(), P = [], panes = [], lamps = [], pos = [], at = (u, d) => { const x = center(d) + u; return [x, height(x, d), -d]; };
    const box = (list, x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0) => list.push({ geo: S.box1, m: atR(x, y, z, rx, ry, rz, sx, sy, sz), color });
    // The gate: log posts with braces, a beam, and the banner under it.
    const gd = EDGE_D - 0.4, [gx, gy] = at(0, gd), top = gy + 4.7;
    for (const s of [-1, 1]) {
      const [x, y] = at(s * 4.4, gd); box(P, x, (y + top) / 2 - 0.2, -gd, 0.34, top - y + 0.6, 0.34, '#7a5233');
      box(P, x - s * 0.62, top - 0.62, -gd, 0.16, 1.7, 0.2, '#6b4529', 0, 0, -s * 0.8); box(P, x, y + 0.12, -gd, 1.1, 0.5, 1.1, SNOWC);
      box(lamps, x, top - 1.9, -gd + 0.32, 0.22, 0.32, 0.22, '#ffffff');
    }
    box(P, gx, top + 0.12, -gd, 9.9, 0.34, 0.4, '#7a5233'); box(P, gx, top + 0.36, -gd, 9.7, 0.16, 0.5, SNOWC);
    const sign = new T.Mesh(new T.BoxGeometry(6.6, 1.03, 0.12), [S.bannerSide, S.bannerSide, S.bannerSide, S.bannerSide, S.startMat, S.startMat]);
    sign.position.set(gx, top - 0.62, -gd); sign.castShadow = true; grp.add(sign);
    // The start hut, side on to the run.
    {
      const d = 1.6, [x, y] = at(8.6, d);
      box(P, x, y + 1.25, -d, 4.2, 2.9, 3.6, '#9a6a43'); for (const k of [0.3, 0.9, 1.5, 2.1]) box(P, x, y + k, -d, 4.26, 0.06, 3.66, '#7d5230');
      for (const s of [-1, 1]) { box(P, x + s * 1.35, y + 3.3, -d, 3.1, 0.16, 4.6, ROOFWOOD, 0, 0, -s * 0.5); box(P, x + s * 1.35, y + 3.52, -d, 3.1, 0.3, 4.6, SNOWC, 0, 0, -s * 0.5); }
      box(P, x, y + 3.15, -d, 1.8, 1.0, 3.5, '#9a6a43'); box(panes, x - 2.12, y + 1.75, -d - 0.7, 0.05, 0.9, 1.1, '#ffffff'); box(panes, x, y + 1.75, -d + 1.82, 1.5, 0.9, 0.05, '#ffffff');
      box(P, x - 2.13, y + 1.05, -d + 0.95, 0.06, 2.1, 0.95, '#5c3a22'); box(P, x - 2.6, y + 0.35, -d - 0.7, 0.5, 0.1, 1.7, '#6b4529');
      for (let k = 0; k < 4; k++) box(P, x - 2.35, y + 0.95, -d - 1.3 + k * 0.3, 0.05, 1.75, 0.1, ['#2a63e8', '#e8333a', '#ffd23f', '#1fb58f'][k], 0, 0, -0.14); // Skis leaning on the wall.
    }
    // Feather flags down both sides of the drop.
    for (let k = 0; k < 6; k++) for (const s of [-1, 1]) {
      const d = EDGE_D + 3 + k * 9, [x, y] = at(s * 11, d); box(P, x, y + 1.7, -d, 0.07, 3.6, 0.07, '#d9dde6'); box(P, x - s * 0.42, y + 2.5, -d, 0.75, 1.9, 0.04, ['#2a63e8', '#ff5a3c', '#ffd23f'][k % 3]);
    }
    const body = new T.Mesh(merged(P), S.houseMat); body.castShadow = body.receiveShadow = true; grp.add(body);
    grp.add(new T.Mesh(merged(panes), S.winMat), new T.Mesh(merged(lamps), S.lampMat));
    // The dye: across the edge, and down both sides to the first kicker.
    const quad = (a, b, c, e) => { for (const v of [a, b, c, a, c, e]) pos.push(v[0], v[1] + 0.05, v[2]); };
    for (let u = -4; u < 4; u += 1) quad(at(u, EDGE_D - 0.1), at(u + 1, EDGE_D - 0.1), at(u + 1, EDGE_D + 0.12), at(u, EDGE_D + 0.12));
    for (const u of [-3.6, 3.6]) for (let d = EDGE_D; d < PARK_AT + 14; d += 1) quad(at(u - 0.06, d), at(u + 0.06, d), at(u + 0.06, d + 1), at(u - 0.06, d + 1));
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); lg.computeVertexNormals();
    const dye = new T.Mesh(lg, S.dyeMat); dye.receiveShadow = true; grp.add(dye);
    return grp;
  }
  // A sign with big text on it.
  function textCanvas(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    const api = { mat: new T.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.25, emissiveMap: t }), draw(...a) { draw(c.getContext('2d'), ...a); t.needsUpdate = true; } };
    return api;
  }
  function bannerTexture(word = 'TERRAIN PARK', col = '#1b2350') {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = col; g.fillRect(0, 0, 1024, 64);
    g.fillStyle = '#ffd23f'; g.fillRect(0, 0, 1024, 5); g.fillRect(0, 59, 1024, 5);
    g.font = '800 38px "Archivo Wide", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 3; i++) { g.fillStyle = i === 1 ? '#ffffff' : '#7fe3ff'; g.fillText(i === 1 ? word : '★  ★  ★', 170 + i * 342, 34); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }

  let LAMP_ON = null, TMP_C = null;
  function dropMesh(m) { S.scene.remove(m); m.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }

  /* ---------- The game ---------- */
  const ski = {
    get W() { if (!locked) { const wide = window.innerWidth > window.innerHeight; W = wide ? 640 : 450; H = wide ? 360 : 600; } return W; },
    get H() { return H; },
    color: 'var(--violet)', title: 'Endless Ski', label: 'Score',
    ownQuality: 1, lowest: false, // The shell leaves the picture quality to this game (see setQuality()); lowest: it can't go lighter.
    quietScore: true, // The score goes up every metre, so coins and jumps get their own sounds instead.
    intro: 'Pick skis or a snowboard and your outfit, then drop in to an endless 3D terrain park with real physics. Throw your spins, flips and corks at the lip, let go to land, and come down on the steep part. Grind rails, fly out of the halfpipe, ski over the village rooftops and send the mega jump. Beat the park challenge in every section, and stay off the fence.',
    hint: '<kbd>←</kbd> <kbd>→</kbd> to steer and spin. Hold <kbd>Space</kbd>, let go to jump. In the air: <kbd>W</kbd> <kbd>S</kbd> to flip, flip and spin together for a cork, let go to land. Hold <kbd>1</kbd>-<kbd>9</kbd> or <kbd>E</kbd> to grab, <kbd>Z</kbd> for a shifty. On the snow: <kbd>W</kbd> tuck, <kbd>S</kbd> brake. <kbd>V</kbd> camera, <kbd>P</kbd> pause. Phone: hold a side to steer, swipe up and lift to jump, swipe in the air to flip, hold GRAB to grab, tap it for a shifty',

    reset() {
      locked = true; // Keep the screen shape until the game is closed.
      ph = ph.map(() => rand(0, 6.3)); SEED = (Math.random() * 1e9) | 0; DROPS = [];
      addDrop(SHELF, EDGE_D + 1, -0.2, 7, 5); // The shelf at the top is nearly flat,
      addDrop(EDGE_D + 1, PARK_AT, 0.52, 7, 26); // then you drop in: steep, and easing out into the park.
      this.d = 0; this.x = center(this.d); this.vx = 0; this.v = 0;
      this.go = false; this.gateT = 3; this.locker = null; this.tapP = null; // Waiting at the top of the park: see gateUpdate().
      this.y = height(this.x, this.d); this.vy = 0; this.air = false; this.airT = 0; this.spin = 0;
      this.flip = 0; this.sw = false; this.airSw = false; this.ollie = false; this.fromRail = false; this.jumpCd = 0; this.jumpQ = 0;
      this.spd = 0; this.sig = 0; this.wS = this.wF = 0; this.tilt = 0; this.offS = this.offF = 0; this.N = { x: 0, y: 1, d: 0 }; this.skidS = 1; this.upT = this.downT = 0; this.tight = 0; this.tLand = 9; this.airBend = 0; this.pipeQ = null; this.railOff = 0; this.sus = this.susV = 0; this.gload = 1; this.grip = 0;
      this.swapT = 0; this.look = 0; this.up = this.down = false; this.flipTouch = 0;
      this.plan = []; this.planD = PARK_AT; this.trapD = 0; this.trapV = 5; this.order = []; this.sections = 0;
      this.chunks = []; this.nextChunk = -CL; this.grind = null; this.grindT = 0; this.bump = 0;
      this.parts = []; this.sparks = []; this.pops = []; this.trail = []; this.trailD = -1;
      this.coins = 0; this.bonus = 0; this.score = 0; this.t = 0; this.crash = null; this.shake = 0; this.sndT = 0; this.km = 0;
      this.left = this.right = this.touch = false; this.tx = W / 2;
      this.cam = null; this.camY = null; this.lean = 0; this.edge = 0; this.crouch = 0.3; this.mult = 1; this.multT = 0; this.grab = ''; this.grabI = 0; this.grabSide = 1; this.gk = 0;
      this.pipeAir = null; this.pipeTilt = 0; this.stairFrom = null; this.body = null; this.note = null; this.camAir = 0; this.lookDown = 0;
      // Charged jumps, grabs and park challenges (see CHARGE_T, GRAB_MIN and CHAL_PTS at the top).
      this.charging = false; this.charge = 0; this.jumpQc = 0; this.lipK = false; this.perfect = false;
      this.grabBy = null; this.grabWant = -1; this.grabOn = -1; this.grabHeldT = 0; this.grabs = []; this.grabCycle = 0; this.grabbed = 0; this.airs = 0;
      this.secs = []; this.sec = null; this.chalDone = 0; this.chalN = 0; this.grindSpun = false;
      this.shiftyT = -1; this.shiftyDir = 1; this.shifties = 0; this.tw = 0; this.btnT = -1; this.pitchLock = false; this.shiftyUsed = false;
      this.tucking = false; this.braking = false; this.brakeTouch = false; this.camMsg = 0;
      this.camK = clamp((Arcade.store && Arcade.store.get('ski-cam')) | 0, 0, CAMS.length - 1);
      this.wallR = null; this.line = 0; this.lineT = 0;
      this.fallT = 0;
      this.villages = []; this.marks = []; this.onRoof = null; this.roofFrom = null; this.roofRunV = null;
      this.fans(EDGE_D + 20, PARK_AT - 8, 2); // A crowd along the drop.
      this.at(0, (ch) => { const d = 1.6, x = center(d) + 8.6, y = height(x, d); ch.blocks.push({ d, u: 8.6, hd: 2.1, hw: 2.4, y0: y, y1: y + 4, name: 'the start hut' }); });
      this.gen();
      if (S) { S.tiles.forEach((t) => { t.chunk = null; t.visible = false; }); S.feats.forEach(dropMesh); S.feats = []; S.built = ''; if (S.start) { dropMesh(S.start); S.start = null; } }
    },

    // Closing the game gives the 3D picture's memory back (see Arcade.free3d). draw() builds it again next time, on a new canvas.
    stop() { locked = false; if (S) { lastQ = S.q; forgetScene(); if (Arcade.free3d) Arcade.free3d(S.renderer); S = null; glCanvas = document.createElement('canvas'); } },

    key(e, down) {
      if (e.code === 'KeyV' && down && !e.repeat) { this.nextCam(); return; }
      if (!this.go) { if (down) this.gateKey(e); return; } // At the top of the park, keys work the start gate and the locker.
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.left = down;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.right = down;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') { this.up = down; if (!down) this.pitchLock = false; }
      if (e.code === 'ArrowDown' || e.code === 'KeyS') { this.down = down; if (!down) this.pitchLock = false; if (down && !e.repeat) this.switchUp(); }
      if (e.code === 'KeyZ' && down && !e.repeat) this.shifty();
      if (e.code === 'Space') { if (down && !e.repeat) this.pressJump(); else if (!down) this.releaseJump(); }
      if (GRAB_KEYS[e.code] !== undefined && !(down && e.repeat)) this.grabInput(e.code, down, GRAB_KEYS[e.code]);
    },
    press(down) { this.touch = down && this.go; if (!down) { this.flipTouch = 0; this.brakeTouch = false; this.releaseJump(); } },
    // On a phone: swipe up and keep your finger down to charge a jump, lift it to pop. In the air, swipe up (front flip)
    // or down (back flip) and keep the finger down to keep flipping.
    swipe(dx, dy) {
      if (!this.go) { if (!this.locker && dy < -Math.abs(dx)) this.drop(); return; }
      if (Math.abs(dy) < Math.abs(dx)) return;
      if (this.air && !this.grind) this.flipTouch = dy < 0 ? 1 : -1;
      else if (dy < 0) { if (!this.charging) this.pressJump(); }
      else { this.switchUp(); if (!this.grind) this.brakeTouch = true; } // Swipe down and hold on the snow: brake.
    },
    point(p) { this.tx = p.x; this.tapP = p; },
    tap() { if (!this.go && this.tapP) this.gateTap(this.tapP); },

    /* ----- The start gate and the locker -----
       Every run starts standing at the top of the park. The gate opens by itself after a 3 second countdown,
       or straight away with Space (or a tap). Open the locker first to change your outfit. */
    gateUpdate(dt) {
      if (this.locker) this.locker.t += dt;
      else if ((this.gateT -= dt) <= 0) return this.drop();
      const g = Math.ceil(this.gateT);
      if (!this.locker && g !== this.gateBeep) { this.gateBeep = g; if (g > 0 && g < 4) snd.note(g === 1 ? 660 : 520, 0.12, 'square', 0.03); }
    },
    drop() {
      if (this.go) return;
      if (this.locker) this.closeLocker();
      this.go = true; this.v = this.spd = 5; this.t = 0; snd.note(880, 0.3, 'square', 0.035);
    },
    gateKey(e) {
      const L = this.locker;
      if (!L) {
        if (e.code === 'KeyO' || e.code === 'KeyC') this.openLocker();
        else if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) this.drop();
        return;
      }
      if (e.code === 'ArrowUp' || e.code === 'KeyW') L.row = (L.row + SLOTS.length) % (SLOTS.length + 1);
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') L.row = (L.row + 1) % (SLOTS.length + 1);
      else if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.change(L.row, -1);
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.change(L.row, 1);
      else if (e.code === 'KeyR') this.randomOutfit();
      else if (['Space', 'Enter', 'KeyO', 'KeyC', 'Escape'].includes(e.code) && !e.repeat) this.closeLocker();
    },
    openLocker() { this.locker = { row: 0, t: 0, o: Object.assign({}, outfit) }; snd.gate(); },
    // Leave the locker. Anything still locked goes back to what you had.
    closeLocker() {
      const L = this.locker; if (!L) return;
      for (const [slot] of SLOTS) if (!unlocked(pick(slot, L.o))) L.o[slot] = outfit[slot] | 0;
      outfit = L.o; saveOutfit(); this.locker = null; this.gateT = 3; this.gateBeep = 0;
      if (S) applyOutfit(S.skier);
      snd.gate();
    },
    change(row, by) {
      const L = this.locker;
      if (row >= SLOTS.length) { if (by) this.randomOutfit(); return; }
      const slot = SLOTS[row][0], n = OUTFIT[slot].length;
      L.o[slot] = (((L.o[slot] | 0) + by) % n + n) % n; L.row = row;
      if (S) applyOutfit(S.skier, L.o);
      snd.note(unlocked(pick(slot, L.o)) ? 990 : 330, 0.07, 'square', 0.025);
    },
    // A random outfit from the things you have unlocked. Its own random numbers, so the course stays the same.
    randomOutfit() {
      const L = this.locker, r = () => { try { return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296; } catch (e) { return 0.5; } };
      for (const [slot] of SLOTS) { const ok = OUTFIT[slot].map((it, i) => (unlocked(it) ? i : -1)).filter((i) => i >= 0); L.o[slot] = ok[(r() * ok.length) | 0]; }
      if (S) applyOutfit(S.skier, L.o);
      snd.gate();
    },
    // Where the buttons are, in game screen pixels.
    gateLayout() {
      const wide = W > H;
      if (!this.locker) return { outfit: { x: W / 2 - 80, y: H - (wide ? 52 : 84), w: 160, h: 32 } };
      const p = wide ? { x: W * 0.5, y: 14, w: W * 0.5 - 14, h: H - 28 } : { x: 10, y: H * 0.46, w: W - 20, h: H * 0.54 - 10 };
      const top = p.y + (wide ? 50 : 44), foot = 52, rh = Math.min(42, (p.h - (top - p.y) - foot - 8) / SLOTS.length);
      const rows = SLOTS.map((_, i) => ({ x: p.x + 8, y: top + i * rh, w: p.w - 16, h: rh - 4 }));
      const by = top + SLOTS.length * rh + 6;
      return { panel: p, rows, random: { x: p.x + 8, y: by, w: p.w / 2 - 12, h: 30 }, done: { x: p.x + p.w / 2 + 4, y: by, w: p.w / 2 - 12, h: 30 } };
    },
    gateTap(p) {
      const in_ = (r) => r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y - 4 && p.y <= r.y + r.h + 4, U = this.gateLayout();
      if (!this.locker) { if (in_(U.outfit)) this.openLocker(); else this.drop(); return; }
      if (in_(U.done)) return this.closeLocker();
      if (in_(U.random)) return this.randomOutfit();
      // A row: the left part is its name, then tap the left half of the rest for the one before, the right half for the next.
      U.rows.forEach((r, i) => { if (!in_(r)) return; this.locker.row = i; const mid = r.x + r.w * 0.3; if (p.x >= mid) this.change(i, p.x < (mid + r.x + r.w) / 2 ? -1 : 1); });
    },

    /* ----- The mountain ahead ----- */
    gen() {
      while (this.nextChunk < this.d + CL * (CHUNKS - 1)) { this.chunks.push(this.makeChunk(this.nextChunk)); this.nextChunk += CL; }
      while (this.chunks.length && this.chunks[0].d0 + CL < this.d - 100) this.chunks.shift(); // Kept a while behind you, so long things (like a landing) stay whole.
    },
    makeChunk(d0) {
      const ch = { d0, trees: [], forest: [], rocks: [], coins: [], feats: [], flags: [], crowd: [], speakers: [], booths: [], fence: [], lights: [], towers: [], snowmen: [], blocks: [] };
      const put = (list, x, d, s) => list.push({ x, d, s, y: height(x, d), r: rand(0, 6.3), h: rand(0.9, 1.15) });
      this.park(ch, d0);
      // Thick forest up the valley sides.
      for (let k = 0; k < 560; k++) {
        const u = (Math.random() < 0.5 ? -1 : 1) * (FLOOR - 3 + Math.pow(Math.random(), 1.15) * 120), d = d0 + rand(0, CL), x = center(d) + u;
        if (inPark(d) && (Math.abs(u) < FLOOR + 7 || Math.abs(u + FLOOR + 15) < 5)) continue; // Room for the fans, the lights and the chairlift.
        if (normalAt(x, d)[1] > 0.45 && noise(x * 0.03, d * 0.03) > -0.45) put(ch.forest, x, d, rand(0.9, 2));
      }
      return ch;
    },
    /* A jump at d: a kicker, the table behind it and the landing (see planJump()). T is how long you fly without a pop. o.w is half
       the kicker's width, o.e makes the whole run steeper at the landing, o.gap leaves a hole before the table and makes it a deck,
       o.main: everyone rides it, so the next jumps are set for the speed you land with. Side hits (hips) throw you towards the middle.
       Gives back the plan, with lip (how far down the run the lip is) and done (where the landing ends). */
    buildJump(d, u, T, h, type, o = {}) {
      const J = planJump(this.speedAt(d), T, h, { ...o, k: dragK(d) }), w = o.w || 2.4, lip = (J.lip = d + J.len); J.done = lip + J.end;
      if (o.e) addDrop(lip + J.kn - 2, J.done, o.e, 5, Math.min(16, (J.end - J.kn) * 0.5));
      if (o.main) { // Landing on the steep part turns some of the fall into speed.
        const x = (J.x0 + J.x1) / 2, t = (J.t0 + J.t1) / 2, s = (J.surf(x + 1) - J.surf(x - 1)) / 2, vy = J.vy + FULL_POP / 2 - G * t;
        this.trapD = lip + x; this.trapV = (J.v + vy * s) / Math.hypot(1, s) * 0.97;
      }
      const f = { type, x: 0, u, d, len: J.len, w, h, skirt: 0.5 + h * 0.35, want: J.want, lipSlope: J.r };
      this.at(d, (ch) => {
        f.x = center(d + J.len / 2) + u; ch.feats.push(f);
        // Coins up in the air, where a jump with half a pop goes.
        const side = type === 'hip' ? -Math.sign(u) * HIP_THROW : 0, bend = (center(lip + 1) - center(lip - 1)) / 4, y0 = height(f.x, lip) + h;
        let next = 5;
        fly(J.v, J.vy + FULL_POP / 2, J.surf, (x, y) => { if (x < next) return; next += 5; if (y - J.surf(x) > 0.7) ch.coins.push({ x: center(lip) + u + (side / J.v + bend) * x, d: lip + x, y: y0 + y + 0.3 }); });
      });
      if (J.ht > 0) {
        const from = o.gap ? J.x0 * o.gap : 0, tb = { type: o.gap ? 'deck' : 'table', u, d: lip + from + 0.01, len: J.end - from, w: w + (o.wide || 1), h: J.ht, kn: (J.kn - from) / (J.end - from), skirt: 1.2 + J.ht * 1.1 };
        if (o.gap) f.deck = tb;
        this.at(tb.d, (ch) => { tb.x = center(tb.d + tb.len / 2) + u; ch.feats.push(tb); });
      }
      return J;
    },
    // A rail or a box, with a snow ramp that takes you up to it.
    // Shapes: rainbow (arches up), kink (flat, down, flat), down (flat then down), wave (down and flat, twice), snake (bends left
    // and right) and tube (a fat round pipe).
    rail(ch, d, u, len, box, shape) {
      const top = box ? 0.55 : shape === 'rainbow' ? 0.6 : shape === 'down' ? 1.25 : shape === 'wave' ? 1.3 : shape === 'tube' ? 0.75 : 0.95;
      const f = { type: box ? 'box' : 'rail', x: center(d) + u, u, d, len, top, w: box ? 0.6 : shape === 'tube' ? 0.3 : 0.12, shape };
      if (shape === 'snake') f.xAt = (dd) => center(dd) + u + 1.3 * Math.sin(2 * Math.PI * clamp((dd - d) / len, 0, 1));
      const rl = 3.2 + top * 2.6, h = top - 0.06, rd = d - rl - 0.25;
      ch.feats.push({ type: 'run', x: center(d - rl / 2) + u, u, d: rd, len: rl, w: 1.25, h, skirt: 0.9 });
      ch.feats.push(f);
      for (let s = 3; s < len; s += 3) { const dd = d + s; ch.coins.push({ x: railX(f, dd), d: dd, y: railTop(f, dd) + 0.9 }); }
      return f;
    },
    /* ----- The terrain park -----
       The park is planned ahead as a list of things to build, section after section. Each chunk then
       builds the things that lie in it. Sections: a rail garden, a jump line, a gap jump and wall rides,
       in a shuffled order, with the mega jump after every round of them. */
    park(ch, d0) {
      while (this.planD < d0 + CL + 80) {
        if (!this.order.length) this.order = this.sections++ === 0 ? ['jumps', 'rails', 'pipe', 'gap', 'street', 'village', 'walls', 'mega'] : ['rails', 'jumps', 'gap', 'walls', 'village', 'pipe', 'street'].sort(() => Math.random() - 0.5).concat('mega');
        const type = this.order.shift(), len = this['sec_' + type](this.planD), list = CHALLENGES[type];
        // Each section gets a park challenge, from where its sign stands to where it ends.
        if (list) { const [text, kind, need] = list[(Math.random() * list.length) | 0]; this.secs.push({ type, a: this.planD, b: this.planD + len, text, kind, need, got: 0, done: false }); }
        this.planD += len + 12;
        // Then the snow rolls over a crest into a steeper pitch, a bit steeper the further you go, before the next section.
        const L = rand(38, 55);
        addDrop(this.planD - 10, this.planD - 10 + L, rand(0.13, 0.2) + 0.06 * level(this.planD), rand(6, 9), 16);
        this.planD += L - 14;
      }
      const keep = [];
      for (const it of this.plan) { if (it.d >= d0 && it.d < d0 + CL) it.make(ch); else if (it.d >= d0 + CL) keep.push(it); }
      this.plan = keep;
      if (inPark(d0) || inPark(d0 + CL)) this.parkEdges(ch, d0);
    },
    // Queue something to build at d.
    at(d, make) { this.plan.push({ d, make }); },
    /* How fast someone gets here who just stands on their skis: the speed trap a park crew sets jumps with. It rolls a speed
       down the hill as it is planned so far, from the last place it was asked about (or the last landing). */
    speedAt(d) {
      let v = this.trapV, at = this.trapD;
      for (; at < d; at += 2) { const p = pitchAt(at), l = Math.hypot(1, p); v = Math.max(4, v + ((G * p - MU * G) / l - dragK(at) * v * v - scrub(at, v) - 0.3) * 2 * l / v); }
      this.trapV = v; this.trapD = at;
      return v;
    },
    // The park is laid out for your speed: the further down, the faster you are and the more room there is between things.
    room(d) { return cruise(d) / 17; },
    sign(d, text, opts) { this.at(d, (ch) => ch.feats.push(Object.assign({ type: 'arch', x: center(d), u: 0, d, len: 1, text }, opts))); },
    fans(a, b, rows = 2) {
      for (let d = a; d < b; d += 1.4) this.at(d, (ch) => {
        for (const side of [-1, 1]) for (let r = 0; r < rows; r++) {
          const x = center(d) + side * (FLOOR + 0.6 + r * 1.3 + rand(0, 0.6));
          ch.crowd.push({ x, d: d + rand(-0.4, 0.4), y: height(x, d), c: (Math.random() * 7) | 0, ph: rand(0, 6.3) });
        }
      });
    },
    speakers(d) { this.at(d, (ch) => { for (const side of [-1, 1]) { const x = center(d) + side * (FLOOR + 1.6); ch.speakers.push({ x, d, y: height(x, d), side }); } }); },
    // One random feature in a lane: rails of all shapes, boxes and kickers.
    any(d, u, inner) {
      const r = Math.random(), shape = ['down', 'wave', 'snake', 'tube'][(Math.random() * 4) | 0], k = this.room(d);
      if (r >= 0.64 && (r < 0.86 || !inner)) { this.buildJump(d, u, 0.95, 1.2, 'kick', { w: 2.1 }); return; }
      if (r >= 0.86) { this.buildJump(d, u, 1.15, 1.8, 'big', { w: 2.5 }); return; }
      this.at(d, (ch) => {
        if (r < 0.14) this.rail(ch, d, u, rand(13, 18) * k, false);
        else if (r < 0.26) this.rail(ch, d, u, rand(10, 14) * k, true);
        else if (r < 0.36) this.rail(ch, d, u, rand(15, 19) * k, false, 'rainbow');
        else if (r < 0.46) this.rail(ch, d, u, rand(16, 20) * k, false, 'kink');
        else this.rail(ch, d, u, rand(15, 19) * k, false, shape);
      });
    },
    hip(d, side) { this.buildJump(d, side * (FLOOR - 5.5), 0.85, 1.5, 'hip', { w: 2.4, table: 0 }); },
    wallRide(d, side, len = 18) { this.at(d, (ch) => ch.feats.push({ type: 'wall', x: center(d + len / 2) + side * (FLOOR - 6), u: side * (FLOOR - 6), d, len, w: 0.6 })); },
    // Rows of rails, boxes and kickers across four lanes, with side hits on the edges.
    sec_rails(d) {
      this.sign(d, 'RAIL GARDEN'); this.fans(d - 6, d + 8, 1); this.speakers(d + 4);
      const LANES = [-13.5, -4.5, 4.5, 13.5], gap = 36 * this.room(d);
      for (let i = 0; i < 5; i++) {
        const lanes = LANES.slice().sort(() => Math.random() - 0.5), n = i === 0 ? 4 : Math.random() < 0.5 ? 3 : 4;
        for (let j = 0; j < n; j++) this.any(d + 22 + i * gap, lanes[j] + rand(-1.2, 1.2), Math.abs(lanes[j]) < 9);
      }
      this.hip(d + 22 + gap * 0.6, -1); this.hip(d + 22 + gap * 2.6, 1);
      return 22 + gap * 5;
    },
    // A line of four jumps down the middle, each bigger than the last. A box line and rails run beside it.
    sec_jumps(d) {
      this.sign(d, 'JUMP LINE'); this.fans(d - 6, d + 8, 1);
      const more = 0.25 * level(d);
      let k = d + 20;
      for (const [T, h, w, type, e] of [[1.15, 1.6, 2.4, 'kick', 0.18], [1.4, 2.1, 2.7, 'big', 0.25], [1.65, 2.7, 3, 'big', 0.3], [1.9, 3.3, 3.4, 'big', 0.34]])
        k = this.buildJump(k, 0, T + more, h, type, { w, e, main: 1 }).done + 14 * this.room(d);
      for (let b = d + 24; b < k - 30; b += 26) { const bd = b; this.at(bd, (ch) => this.rail(ch, bd, -14.5, 12, true)); }
      for (let r = d + 30; r < k - 40; r += 46) { const rd = r, shape = ['kink', 'rainbow', ''][(Math.random() * 3) | 0] || undefined; this.at(rd, (ch) => this.rail(ch, rd, 14.5, 17, false, shape)); }
      return k - d;
    },
    // The gap jump: a kicker, a gap, then a deck with a landing behind it. Come up short and you crash into the front of the deck.
    sec_gap(d) {
      this.sign(d, 'GAP JUMP', { half: 6, tall: 10 }); this.fans(d - 6, d + 8, 1);
      const J = this.buildJump(d + 25, 0, 1.6 + 0.25 * level(d), 2.8, 'big', { w: 3.2, wide: 1.4, e: 0.3, gap: 0.55, main: 1 }), end = J.done + 20;
      for (const m of [30, 78]) if (d + m < end - 24) { this.any(d + m, -14.5, false); this.any(d + m, 14.5, false); }
      return end - d;
    },
    // The halfpipe. Ski up a wall and you fly out over the coping, then drop back in and across to the other wall.
    sec_pipe(d) {
      this.sign(d, 'HALFPIPE', { half: 15, tall: 11 }); this.fans(d - 6, d + 8, 1);
      const pd = d + 18, len = 275, f = { type: 'pipe', d: pd, len, x: center(pd), u: 0, hw: 3.6, R: 5, deck: 2.4, hits: 0 };
      // Built in 25 m pieces, so each one is there for as long as you need it.
      for (let sd = pd; sd < pd + len - 0.01; sd += 25) { const s2 = sd; this.at(s2, (ch) => ch.feats.push(Object.assign({}, f, { d: s2, len: Math.min(25, pd + len - s2), whole: f }))); }
      // Coins up in the air over the copings, left and right in turn, to show the rhythm.
      for (let k = 0, cd = pd + 34; cd < pd + len - 25; cd += 26, k++) {
        const c2 = cd, side = k % 2 ? 1 : -1;
        this.at(c2, (ch) => { for (let j = 0; j < 3; j++) { const dd = c2 + j * 2.5, x = center(dd) + side * (f.hw + f.R - 0.6); ch.coins.push({ x, d: dd, y: height(x, dd) + f.R + 2.2 + j * 0.4 }); } });
      }
      this.fans(pd + 40, pd + len - 30, 1); this.speakers(pd + len / 2);
      this.marks.push({ d: pd + len, fn: () => {
        if (f.hits < 2) return;
        const pts = 100 * f.hits * this.mult; this.bonus += pts;
        this.pop('HALFPIPE: ' + f.hits + ' HITS', '+' + pts, '#ffd75e'); snd.trick();
      } });
      return len + 30;
    },
    /* The street: a ramp up onto a platform, then stairs down with a handrail on both sides. Slide a handrail down
       the stairs, or fly off the platform over all the steps. Ledges and tubes along the sides, then a second set. */
    sec_street(d) {
      this.sign(d, 'STREET'); this.fans(d - 6, d + 8, 1);
      let k = d + 18;
      for (const [len, h, steps] of [[34, 1.8, 7], [40, 2.2, 9]]) {
        const sd = k, f = { type: 'stairs', follow: true, x: center(sd), u: 0, d: sd, len, w: 3.4, h, steps };
        this.at(sd, (ch) => {
          ch.feats.push(f);
          const a = sd + len * (STAIR_TOP - 0.1), b = sd + len + 2, top = (dd) => height(center(dd), dd) + lift(f, clamp((dd - sd) / len, 0, 1));
          for (const side of [-1, 1]) {
            // A handrail: starts low over the platform, so you ride straight onto it, then runs down beside the steps.
            const u = side * (f.w - 0.5);
            const r = { type: 'rail', x: center(a) + u, u, d: a, len: b - a, top: 0, w: 0.12, shape: 'hand', entry: 0.75,
              yAt: (dd) => height(center(dd) + u, dd) + 0.35 + h * clamp(1 - ((dd - sd) / len - STAIR_TOP) / (1 - STAIR_TOP), 0, 1),
              posts: (dd) => top(dd) };
            ch.feats.push(r);
            for (let s2 = 2; s2 < b - a; s2 += 4) ch.coins.push({ x: center(a + s2) + u, d: a + s2, y: r.yAt(a + s2) + 0.9 });
          }
        });
        // Ledges and a tube along both sides of the street.
        this.at(sd + 4, (ch) => { this.rail(ch, sd + 4, -13, 16, true); this.rail(ch, sd + 4, 13, 16, false, 'tube'); });
        k += len + 40 * this.room(d);
      }
      this.any(k - 30, -9, true); this.any(k - 30, 9, true);
      return k - d;
    },
    // Wall rides on both sides in turn, with big kickers and boxes down the middle.
    sec_walls(d) {
      this.sign(d, 'WALL RIDE'); this.fans(d - 6, d + 8, 1);
      // Two big kickers down the middle, each with its landing hill.
      let k = d + 40;
      for (let i = 0; i < 2; i++) k = this.buildJump(k, 0, 1.5 + 0.25 * level(d), 2.5, 'big', { w: 2.8, e: 0.27, main: 1 }).done + 14 * this.room(d);
      const end = Math.max(175, k - d);
      for (let i = 0; i < 4; i++) this.wallRide(d + 20 + i * (end - 40) / 3.5, i % 2 ? 1 : -1);
      for (let m = 30; m < end - 25; m += 50) { const bd = d + m, u = (m / 10) % 2 ? 12 : -12; this.at(bd, (ch) => this.rail(ch, bd, u, 13, true)); }
      return end;
    },
    // The mega jump: the longest flight in the park, with a big crowd, speakers and a DJ booth by the landing.
    sec_mega(d) {
      // A steeper in-run for speed, and a long, steep landing.
      const kd = d + 40;
      addDrop(d + 2, kd - 2, 0.13, 7, 7);
      const J = this.buildJump(kd, 0, 2.5 + 0.3 * level(d), 5.4, 'mega', { w: 4.6, wide: 2, e: 0.42, main: 1 }), land = J.lip + (J.x0 + J.x1) / 2;
      this.sign(d + 6, 'MEGA JUMP', { tall: 14 });
      this.fans(d, kd + 20, 2); this.fans(land - 40, land + 25, 3);
      this.speakers(d + 4); this.speakers(kd + 12); this.speakers(land - 30); this.speakers(land + 10);
      const bd = land - 12, side = Math.random() < 0.5 ? -1 : 1;
      this.at(bd, (ch) => { const x = center(bd) + side * (FLOOR + 5); ch.feats.push({ type: 'booth', x, u: side * (FLOOR + 5), d: bd, len: 0, y: height(x, bd), side }); });
      return J.done + 10 - d;
    },
    /* The ski village. A kicker takes you up onto the first roof of the middle row, then each roof is a step
       lower than the last, so you can ski from roof to roof. Two of the chalets have a rail along the ridge,
       the shop has one on its flat roof, and the hotel at the end has a snow kicker to fly off.
       Houses line both sides, with the church on one of them, and snowmen and boxes stand in the streets. */
    sec_village(d) {
      this.sign(d, 'SKI VILLAGE', { tall: 10 }); this.fans(d - 6, d + 8, 1);
      this.villages.push({ a: d, done: false });
      const rd = d + 22, rl = 14, hd = rd + rl, GAP = 4.5;
      // The kicker ends just where the roof starts, so you take off from the snow, not from the roof.
      this.at(rd, (ch) => ch.feats.push({ type: 'ramp', follow: true, x: center(hd), u: 0, d: rd, len: rl + 0.3, w: 4.6, h: 3 + SN }));
      /* The middle row is different every time: the lodge first, then 3 to 5 houses picked at random, each with
         its own size and its own thing on the roof, then the hotel. One gap has a rail across it, from roof to roof.
         Get across every roof without touching the snow for a ROOFTOP RUN. */
      const row = [['lodge', 20]], picks = ['chalet', 'chalet', 'shop', 'kicker'], n = 3 + ((Math.random() * 3) | 0);
      for (let i = 0; i < n; i++) row.push([picks[(Math.random() * picks.length) | 0], rand(11, 17)]);
      row.push(['hotel', 18]);
      const V = { n: row.length, got: new Set(), done: false }, houses = [], bridge = 1 + ((Math.random() * (row.length - 2)) | 0);
      let k = hd;
      row.forEach(([kind, len], i) => {
        const at = k, extra = Math.random();
        this.at(at, (ch) => {
          const f = this.house(ch, at, 0, len, kind === 'kicker' ? 'shop' : kind);
          f.mid = V; f.midI = i; houses[i] = f;
          if (kind === 'kicker') f.lip = { len: 4, h: 0.55 };
          if (kind === 'lodge') { this.roofRail(ch, f, at + 9, 9); this.roofCoins(ch, f, 1, 8); }
          else if (kind === 'hotel' || kind === 'kicker') this.roofCoins(ch, f, 1, len - 5);
          else if (kind === 'chalet' && extra < 0.6 && i !== bridge) this.roofRail(ch, f, at + 1.5, len - 3, true);
          else if (kind === 'shop' && extra < 0.75 && i !== bridge) this.roofRail(ch, f, at + 2, len - 4);
          else this.roofCoins(ch, f, 1, i === bridge ? len - 4 : len);
          // The gap rail: from the back of this roof, over the gap, down onto the next roof.
          if (i === bridge) {
            const a = at + len - 3, b = at + len + GAP + 3;
            this.at(b, (ch2) => this.gapRail(ch2, houses[i], houses[i + 1], a, b));
          }
        });
        k += len + GAP;
      });
      const end = k - GAP; V.endD = end;
      // Behind the hotel the snow is piled up nearly to the roof, and runs out into a landing.
      const bank = 46 * Math.pow(Math.max(1, cruise(end) / 20.5), 1.6); // Longer when you come faster.
      addDrop(end + 2, end + bank - 2, 0.16, 5, 15);
      { const b = { type: 'table', u: 0, d: end + 0.6, len: bank, w: 5, h: 4.8, kn: 0.05, skirt: 5 }; this.at(b.d, (ch) => { b.x = center(b.d + b.len / 2); ch.feats.push(b); }); }
      // Strings of lights across both streets, from the middle row to the side rows.
      for (let gd = hd + 8; gd < end - 5; gd += 22) { const g2 = gd; this.at(g2, (ch) => { for (const side of [-1, 1]) { ch.feats.push({ type: 'garland', d: g2, len: 0, x: center(g2), u: side * 9.5, side }); for (const pu of [5.5, 13.6]) ch.blocks.push({ d: g2, u: side * pu, hw: 0.3, hd: 0.3, y0: -1e9, y1: height(center(g2) + side * pu, g2) + 6, name: 'a lamp post' }); } }); }
      // The side rows. Now and then a big pine or a snowman stands in a gap between two houses.
      const churchSide = Math.random() < 0.5 ? -1 : 1;
      for (const side of [-1, 1]) {
        let s = d + 20 + rand(0, 6), churchAt = side === churchSide ? rand(hd + 15, end - 45) : Infinity;
        while (s < end - 6) {
          const church = s >= churchAt, len = church ? 18 : rand(10, 15), sd = s, u = side * 18.6;
          const kind = church ? 'church' : Math.random() < 0.3 ? 'flat' : 'chalet';
          if (church) churchAt = Infinity;
          this.at(sd, (ch) => this.house(ch, sd, u, len, kind));
          const gap = rand(5, 10), gd = s + len + gap / 2;
          s += len + gap;
          if (s < end - 6 && Math.random() < 0.55) {
            const tree = Math.random() < 0.6;
            this.at(gd, (ch) => {
              const x = center(gd) + u + rand(-1, 1), y = height(x, gd);
              if (tree) ch.trees.push({ x, d: gd, s: rand(1.4, 1.8), y, r: rand(0, 6.3), h: rand(0.95, 1.1) });
              else ch.snowmen.push({ x, d: gd, y, r: rand(-0.4, 0.4) });
            });
          }
        }
      }
      // In the streets: snowmen to dodge, and a box on each side.
      for (const [m, side] of [[22, -1], [56, 1], [96, -1]]) {
        const sd = hd + m, u = side * rand(8, 11);
        this.at(sd, (ch) => { const x = center(sd) + u; ch.snowmen.push({ x, d: sd, y: height(x, sd), r: rand(-0.4, 0.4) }); });
      }
      for (const [m, side] of [[38, 1], [76, -1]]) { const bd = hd + m; this.at(bd, (ch) => this.rail(ch, bd, side * 9.5, 12, true)); }
      // Villagers out in front of the side houses, waving.
      for (let vd = d + 30; vd < end; vd += rand(6, 14)) { const v2 = vd, side = Math.random() < 0.5 ? -1 : 1; this.at(v2, (ch) => { const x = center(v2) + side * 14.3; ch.crowd.push({ x, d: v2, y: height(x, v2), c: (Math.random() * 7) | 0, ph: rand(0, 6.3) }); }); }
      // The town square: a giant Christmas tree, an ice rink with skaters, market stalls and frozen fountains.
      const sq = end + 45, treeSide = Math.random() < 0.5 ? -1 : 1;
      this.at(sq + 25, (ch) => this.place(ch, 'xtree', sq + 25, treeSide * 16, { hw: 2.6, hd: 2.6, h: 16, name: 'the Christmas tree' }));
      this.at(sq + 12, (ch) => {
        const u = -treeSide * 17.5, x = center(sq + 12) + u, yl = Math.max(height(x - 6, sq + 5), height(x + 6, sq + 5), height(x, sq + 5)) + 0.25;
        const f = this.place(ch, 'rink', sq + 12, u, { yl });
        ch.blocks.push({ d: sq + 12, u, hw: 6.5, hd: 7.5, y0: f.y - 3, y1: yl + 1, name: 'the ice rink' });
        const dir = Math.random() < 0.5 ? -1 : 1; // Everyone skates round the same way, a few the wrong way.
        for (let i = 0; i < 11; i++) ch.crowd.push({ x, d: sq + 12, y: yl, c: (Math.random() * 7) | 0, ph: rand(0, 6.3), rink: { x, d: sq + 12, a: rand(0, 6.3), r: rand(1.5, 4.8), sp: rand(0.35, 0.7) * (Math.random() < 0.85 ? dir : -dir) } });
      });
      for (const [m, side] of [[0, treeSide], [48, treeSide], [55, -treeSide], [2, -treeSide]]) {
        const sd = sq + m; this.at(sd, (ch) => {
          const f = this.place(ch, 'stall', sd, side * 23, { hw: 2, hd: 2.3, h: 3.6, name: 'a market stall', side, col: ['#c8302b', '#2a63e8', '#2f8a4a', '#d98a1a'][(Math.random() * 4) | 0] });
          const x = f.x + side * 0.7; ch.crowd.push({ x, d: sd + rand(-0.8, 0.8), y: height(x, sd), c: (Math.random() * 7) | 0, ph: rand(0, 6.3) });
        });
      }
      for (const side of [-1, 1]) { const fd = sq + 38 + side * 3; this.at(fd, (ch) => this.place(ch, 'fountain', fd, side * 9.5, { hw: 2.1, hd: 2.1, h: 3.8, name: 'a frozen fountain' })); }
      // The clock tower gate: ski through the arch in the middle. There is no kicker in front of it: at top speed
      // it threw you right into the stone over the arch.
      const gd = sq + 75;
      this.at(gd, (ch) => this.place(ch, 'clocktower', gd, 0, {}));
      this.marks.push({ d: gd, fn: () => {
        if (Math.abs(this.x - center(this.d)) > 6) return;
        const pts = 300 * this.mult; this.bonus += pts;
        this.pop('THROUGH THE CLOCK TOWER', '+' + pts, '#ffd75e'); snd.trick();
      } });
      return gd + 30 - d;
    },
    // A house, turned to follow the valley, with a level roof. kind: lodge, shop, hotel or flat (flat roofs), chalet or church.
    house(ch, d, u, len, kind) {
      const xf = center(d) + u, xb = center(d + len) + u, k = (xb - xf) / len, n = Math.hypot(1, k);
      const church = kind === 'church', flat = kind !== 'chalet' && !church;
      const hw = kind === 'lodge' || kind === 'hotel' ? 4.5 : church ? 4.6 : u ? 3.8 : 4, e0 = church ? 5.2 : 3;
      const f = { type: 'house', kind, u, x: (xf + xb) / 2, xm: (xf + xb) / 2, d, dm: d + len / 2, len, k, n, L: len * n, hw, ov: 0.5,
        eave: height(xf, d) + e0, pitch: flat ? 0 : church ? 0.8 : 0.42, chims: [],
        col: church ? '#ece6d8' : WALLS[(Math.random() * WALLS.length) | 0], shut: Math.random() < 0.6 ? SHUTTERS[(Math.random() * SHUTTERS.length) | 0] : null };
      f.roof = f.eave + SN;
      if (kind === 'hotel') f.lip = { len: 5, h: 0.6 };
      if (church) { f.tower = true; f.towerY = f.eave + 8; f.towerTop = f.towerY + 4; }
      if (kind === 'chalet' || kind === 'flat') {
        const c = (Math.random() < 0.5 ? -1 : 1) * f.hw * (u ? 0.62 : 0.85), a = rand(-f.L / 2 + 2, f.L / 2 - 2), w = toWorld(f, c, a);
        f.chims.push({ c, a, top: roofLocal(f, c, a) + 1.4, x: w.x, d: w.d });
      }
      ch.feats.push(f);
      return f;
    },
    // A low rail along the middle of a roof, so you ride straight onto it: on a flat roof it stands on short legs,
    // on a chalet it runs along the ridge.
    roofRail(ch, f, d, len, ridge) {
      const r = { type: 'rail', x: center(d) + f.u, u: f.u, d, len, top: ridge ? 0.12 : 0.25, w: 0.12, base: ridge ? f.roof + f.pitch * f.hw : f.roof };
      ch.feats.push(r);
      for (let s = 2; s < len; s += 3) { const dd = d + s; ch.coins.push({ x: center(dd) + f.u, d: dd, y: railTop(r, dd) + 0.9 }); }
    },
    // A rail from the back of one roof, down over the gap, onto the next roof.
    gapRail(ch, f1, f2, a, b) {
      if (!f1 || !f2) return;
      const ya = roofY(f1, center(a), a) + 0.25, yb = roofY(f2, center(b), b) + 0.25;
      const r = { type: 'rail', x: center(a), u: 0, d: a, len: b - a, top: 0, w: 0.12, shape: 'gap',
        yAt: (d) => ya + (yb - ya) * clamp((d - a) / (b - a), 0, 1), posts: (d) => (d < (a + b) / 2 ? ya : yb) - 0.25 };
      ch.feats.push(r);
      for (let s = 1.5; s < b - a; s += 2.5) ch.coins.push({ x: center(a + s), d: a + s, y: r.yAt(a + s) + 0.9 });
    },
    // A thing in the village with a box you crash into: hw across, hd along, h tall.
    place(ch, type, d, u, o) {
      const x = center(d) + u, f = Object.assign({ type, d, len: 0, x, u, y: height(x, d) }, o);
      ch.feats.push(f);
      if (o.hw) ch.blocks.push({ d, u, hw: o.hw, hd: o.hd, y0: f.y - 1, y1: f.y + o.h, name: o.name });
      if (type === 'clocktower') { // The two sides, and the beam over the arch.
        for (const s2 of [-1, 1]) ch.blocks.push({ d, u: s2 * 17, hw: 11, hd: 3, y0: f.y - 5, y1: f.y + 40, name: 'the clock tower' });
        ch.blocks.push({ d, u: 0, hw: 6.2, hd: 3, y0: f.y + 12, y1: f.y + 40, name: 'the clock tower' });
      }
      return f;
    },
    roofCoins(ch, f, a, b) {
      for (let s = a; s < b; s += 3) { const dd = f.d + s, x = center(dd) + f.u, y = roofY(f, x, dd); if (y != null) ch.coins.push({ x, d: dd, y: y + 0.9 }); }
    },
    // Along both edges of the park: the safety fence with flags, light towers, and the chairlift up the left side.
    parkEdges(ch, d0) {
      for (let d = Math.ceil(d0 / 4) * 4; d < d0 + CL; d += 4) if (inPark(d)) for (const s of [-1, 1]) {
        const x = center(d) + s * FENCE; ch.fence.push({ x, d, y: height(x, d), s });
        if (d % 20 === 0) ch.flags.push({ x: x - s * 0.1, d, y: height(x, d) + 0.1, c: (d / 20 + (s > 0 ? 1 : 0)) & 1 });
      }
      for (let d = Math.ceil(d0 / 64) * 64; d < d0 + CL; d += 64) if (inPark(d)) { const s = (d / 64) % 2 ? 1 : -1, x = center(d) + s * (FLOOR + 3.2); ch.lights.push({ x, d, y: height(x, d), s }); }
      for (let d = Math.ceil(d0 / LIFT_SPAN) * LIFT_SPAN; d < d0 + CL; d += LIFT_SPAN) { const x = center(d) - (FLOOR + 15); ch.towers.push({ x, d, y: height(x, d) }); }
    },
    // The snow height under a point, kickers and roofs included.
    ground(x, d) {
      let y = height(x, d), roof = -Infinity;
      for (const ch of this.chunks) {
        if (d < ch.d0 - 30 || d > ch.d0 + CL + 100) continue;
        for (const f of ch.feats) {
          if (f.type === 'house') { if (d > f.d - 2 && d < f.d + f.len + 2) { const r = roofY(f, x, d); if (r != null && r > roof) roof = r; } }
          else if (f.type === 'pipe') { if (d >= f.d && d <= f.d + f.len) y += pipeWall(f, x - center(d), d); }
          else if (f.h && f.len) y += liftAt(f, x, d);
        }
      }
      return Math.max(y, roof);
    },
    // The snow you see near you (see meshY()): how deep the point x, y, d is under it, and less than 0 above it. feats: the things close by.
    under(x, y, d, feats) {
      let top = tileY(x, d);
      for (const f of feats) {
        let h = -Infinity;
        if (f.type === 'pipe') { // A wall is felt square to it, not from above.
          const a = Math.abs(x - center(d)) - f.hw, P = f.whole || f; if (a <= 0 || d < f.d || d > f.d + f.len) continue;
          const y0 = height(x, d) + 0.015, full = d > P.d + 14 && d < P.d + P.len - 14;
          if (full && y < y0 + f.R + 0.05 && a < f.R + 0.6) return Math.hypot(a, Math.max(0, f.R - (y - y0))) - f.R;
          if (full && a < f.R) return a - f.R;
          h = y0 + pipeWall(f, x - center(d), d);
        } else if (f.type === 'house') { const r = roofY(f, x, d); if (r != null) h = r; }
        else if (f.type === 'stairs') { const k = liftAt(f, x, d); if (k > 0) h = height(x, d) + k; }
        else if (f.type === 'box') { if (d >= f.d && d <= f.d + f.len && Math.abs(x - railX(f, d)) < f.w) h = railTop(f, d); }
        else if (f.h) h = snowY(f, x, d);
        if (h > top && h < y + 0.9) top = h; // (Not a roof high over you.)
      }
      return (top - y) * this.N.y;
    },
    // The halfpipe you are in (on its bottom or a wall, not near the ends where the walls are low), or null.
    pipeAt(x, d) {
      for (const ch of this.chunks) for (const f of ch.feats) if (f.type === 'pipe' && d >= f.d && d < f.d + f.len && d > f.whole.d + 14 && d < f.whole.d + f.whole.len - 14 && Math.abs(x - center(d)) < f.hw + f.R) return f;
      return null;
    },
    kickerAt(x, d) {
      for (const ch of this.chunks) for (const f of ch.feats) if (f.h && f.type !== 'table' && f.type !== 'run' && d >= f.d - 0.5 && d <= f.d + f.len + 0.5 && Math.abs(x - fxAt(f, d)) < f.w + 0.3) return f;
      return null;
    },
    // The kicker you are heading for, if it is close.
    nextKicker() {
      let best = null;
      for (const ch of this.chunks) if (ch.d0 < this.d + 70) for (const f of ch.feats) if (f.want && f.d > this.d - 1 && f.d < this.d + 60 && Math.abs(f.u - this.x + center(this.d)) < f.w + 1.5 && (!best || f.d < best.d)) best = f;
      return best;
    },
    // The house at a point.
    houseAt(x, d) {
      for (const ch of this.chunks) for (const f of ch.feats) if (f.type === 'house' && d > f.d - 2 && d < f.d + f.len + 2 && roofY(f, x, d) != null) return f;
      return null;
    },
    // The house whose roof you are on (or just above, by up to `above`).
    roofAt(x, d, y, above = 0.25) {
      for (const ch of this.chunks) for (const f of ch.feats) {
        if (f.type !== 'house' || d < f.d - 2 || d > f.d + f.len + 2) continue;
        const r = roofY(f, x, d);
        if (r != null && y >= r - 0.25 && y <= r + above) return f;
      }
      return null;
    },
    wallAt(x, d) {
      for (const ch of this.chunks) for (const f of ch.feats) if (f.type === 'wall' && d >= f.d && d <= f.d + f.len) {
        const u = x - center(d); if (Math.sign(u) === Math.sign(f.u) && Math.abs(u) > Math.abs(f.u) - 0.5) return f;
      }
      return null;
    },
    railAt(x, d) {
      for (const ch of this.chunks) for (const f of ch.feats) if ((f.top || f.yAt) && d >= f.d && d <= f.d + f.len && Math.abs(x - railX(f, d)) < f.w + 0.5) return f;
      return null;
    },

    /* ----- Moving ----- */
    pop(text, sub, col) {
      const p = { text, sub, col, life: 1.8, s: 0.3, rot: (Math.random() - 0.5) * 0.08 };
      this.pops.push(p);
      tween(p, { s: 1 }, 600, { ease: 'elastic' }); // Trick names spring in instead of just appearing.
    },
    // A big line across the picture for a moment: a new challenge, or another 1,000 metres.
    sign2(text, o) { this.note = { text, sub: o.sub, color: o.color, t: 0 }; },
    // A burst of snow (or sparks). sz is how big each puff starts, grow how much bigger it gets as it fades.
    puff(n, x, y, d, speed, up, list = this.parts, sz = 0.35, grow = 1.2, a = 0.85) {
      for (let i = 0; i < n; i++) {
        const th = rand(0, 6.3), sp = rand(0.3, 1) * speed;
        list.push({ x, y, d, vx: Math.cos(th) * sp, vy: rand(0.5, 1) * up, vd: this.v * rand(0.4, 0.85) + Math.sin(th) * sp, life: rand(0.4, 1), max: 1, sz: sz * rand(0.7, 1.3), grow, a });
      }
    },
    /* A fall. The skier's body itself tumbles in the picture (see ragdoll()); here the middle of it slides, bounces and stops,
       and the camera follows that. */
    tumble(dt) {
      const g0 = this.ground(this.x, this.d);
      this.vy -= G * dt; this.d += this.v * dt; this.x += this.vx * dt; this.y += this.vy * dt;
      const g = this.ground(this.x, this.d), H = Math.hypot(this.v, this.vx);
      if (g - this.y > 1 && g - g0 > 0.8) { this.d -= this.v * dt; this.x -= this.vx * dt; this.v *= -0.2; this.vx *= -0.2; return; } // Into a wall.
      if (this.y <= g + 0.02) {
        const gv = (g - g0) / dt; this.y = g; this.vy = this.vy < gv - 2.5 ? gv + (gv - this.vy) * 0.25 : Math.max(gv, -20);
        const k = Math.max(0, 1 - (MU * 8 * G * dt) / Math.max(H, 0.3)); this.v *= k; this.vx *= k; // Bodies slide worse than skis.
        if (H > 3 && Math.random() < dt * H * 5) this.puff(2, this.x + rand(-0.5, 0.5), g + 0.1, this.d, 2, 2.2, this.parts, 0.22, 3, 0.5);
      }
      const e = inPark(this.d) ? FENCE : FLOOR + 8, u = this.x - center(this.d); // The net holds you.
      if (Math.abs(u) > e) { this.x = center(this.d) + Math.sign(u) * e; this.vx *= -0.3; this.v *= 0.9; }
    },
    hit(what, msg) {
      this.grind = this.wallR = null; this.charging = false;
      this.crash = { t: 0, what, msg, m: Math.floor(this.d), vx: this.vx };
      this.shake = 1; snd.crash();
      this.puff(46, this.x, this.y + 0.3, this.d, 4.5, 4.5, this.parts, 0.4, 3, 0.5);
    },

    update(dt) {
      if (!this.go) { this.gateUpdate(dt); this.moveBits(dt); return; }
      this.t += dt;
      if (this.crash) {
        this.crash.t += dt; this.tumble(dt);
        this.moveBits(dt);
        if (this.crash.t > CRASH_T) {
          const msg = (this.crash.msg || 'You hit ' + this.crash.what) + ' after ' + this.crash.m + ' m';
          // A new best can unlock new things in the locker.
          const was = bestScore(), fresh = [];
          if (this.score > was) for (const [slot] of SLOTS) for (const it of OUTFIT[slot]) if (it.at && it.at > was && it.at <= this.score) fresh.push(it.name.toLowerCase());
          const gear = fresh.length ? ' New in the locker: ' + fresh.slice(0, 3).join(', ') + (fresh.length > 3 ? ' and ' + (fresh.length - 3) + ' more' : '') + '!' : '';
          const chals = this.chalN ? ' Park challenges: ' + this.chalDone + ' of ' + this.chalN + '.' : '';
          return over(this.score, msg + (this.coins ? ' and grabbed ' + this.coins + (this.coins === 1 ? ' coin.' : ' coins.') : '.') + chals + gear);
        }
        return;
      }
      let dir = (this.right ? 1 : 0) - (this.left ? 1 : 0);
      if (this.touch) dir = this.air || Math.abs(this.tx - W / 2) >= 30 ? clamp((this.tx - W / 2) / 70, -1, 1) : 0; // The middle of the screen tucks on the snow.
      const u = this.x - center(this.d), wall = Math.max(0, Math.abs(u) - FLOOR), maxSide = 5 + 0.3 * this.v;
      const bend = (center(this.d + 1) - center(this.d - 1)) / 2;
      this.secUpdate();
      // A line: features one after another. It ends if you ride on the snow too long between them.
      if (this.line && !this.air && !this.grind && !this.wallR && (this.lineT -= dt) <= 0) this.endLine();
      this.fallT += dt;
      if (this.crash) return;
      this.bump = Math.max(0, (this.bump || 0) - dt);
      this.jumpCd = Math.max(0, this.jumpCd - dt); this.jumpQ = Math.max(0, this.jumpQ - dt);
      this.swapT = Math.max(0, this.swapT - dt);
      this.upT = this.up ? this.upT + dt : 0; this.downT = this.down ? this.downT + dt : 0;
      const pitch = (this.pitchLock ? 0 : (this.up ? 1 : 0) - (this.down ? 1 : 0)) || this.flipTouch;
      // A shifty twists the skis out and back.
      if (this.shiftyT >= 0) {
        this.shiftyT += dt;
        if (this.shiftyT >= SHIFTY_T) { this.shiftyT = -1; this.tw = 0; if (this.air) this.shifties++; }
        else this.tw = Math.sin(Math.PI * this.shiftyT / SHIFTY_T) * SHIFTY_TW * this.shiftyDir;
      }
      // The GRAB button on a phone: a quick tap is a shifty, holding it grabs.
      if (this.btnT >= 0) { this.btnT += dt; if (this.btnT >= TAP_T && !this.grabBy) this.grabInput('touch', true, -1); }
      // On the snow: tuck for speed, or brake. On a phone, a finger near the middle of the screen tucks.
      const mid = this.touch && Math.abs(this.tx - W / 2) < 30;
      this.tucking = !this.air && !this.grind && !this.charging && (this.up || mid);
      const onLip = !this.air && this.down && this.downT < THROW_EARLY && LIP_TYPES.includes((this.kickerAt(this.x, this.d) || {}).type); // Up a kicker, S is the start of a backflip.
      const was = this.braking; this.braking = !this.air && !this.grind && (this.down || this.brakeTouch) && !this.tucking && !onLip;
      if (this.braking && !was) this.skidS = Math.abs(this.edge) > 0.15 ? Math.sign(this.edge) : -this.skidS;
      this.camMsg = Math.max(0, this.camMsg - dt);
      // A jump charges up while you hold it on the snow.
      if (this.charging && !this.air && !this.grind) this.charge = Math.min(1, this.charge + dt / CHARGE_T);
      // A grab only happens in the air. Change keys mid-air and the first grab ends and the new one starts.
      if (this.air && this.grabBy && !this.grind) {
        if (this.grabOn !== this.grabWant) { this.endGrab(); this.grabOn = this.grabI = this.grabWant; this.grabbed++; }
        this.grabHeldT += dt;
      } else if (this.grabOn >= 0) this.endGrab();

      if (this.wallR) {
        // Riding up a wall and back down, then off it into the air.
        const w = this.wallR, f = w.f, side = Math.sign(f.u);
        w.t += dt; this.d += this.v * dt;
        const k = Math.min(w.t / 0.85, 1), x = center(this.d) + f.u - side * 0.4;
        this.x += (x - this.x) * Math.min(1, dt * 12); this.vx = 0;
        this.y = height(this.x, this.d) + 2.4 * Math.sin(Math.PI * k);
        if (Math.random() < dt * 30) this.puff(1, this.x, this.y, this.d, 1.5, 1);
        if (k >= 1 || this.d > f.d + f.len) {
          this.wallR = null; this.takeoff(false); this.fromRail = true; this.vy = 2.2; this.vx = -side * 6;
          const pts = 300 * this.mult; this.bonus += pts;
          this.pop('WALLRIDE', '+' + pts + (this.mult > 1 ? '  (x' + this.mult + ')' : ''), '#7fe3ff');
          snd.trick(); this.mult = Math.min(this.mult + 1, 5); this.multT = 7; this.lineHit(); this.chal('wall');
        }
      } else if (this.grind) {
        // Sliding along a rail or box. Hold left or right to hop off early.
        const f = this.grind;
        // Metal is slippery and snow on a box a bit less: gravity pulls you down it and rubs you a little, more when you slide sideways.
        const d1 = this.d, y1 = railTop(f, d1), sig = clamp((railTop(f, d1 + 0.8) - railTop(f, d1 - 0.4)) / 1.2, -0.7, 0.5), l = Math.hypot(1, sig);
        this.spd = Math.max(5, this.spd + (-G * sig / l - (this.grindSide ? 0.09 : 0.05) * G / l - dragK(d1) * this.spd * this.spd) * dt);
        this.v = this.spd / l; this.d += this.v * dt;
        const rx = railX(f, this.d), top = railTop(f, this.d);
        this.x += (rx - this.x) * Math.min(1, dt * 15); this.vx = 0; this.sig = sig;
        this.railOff *= Math.exp(-16 * dt); this.vy = this.v * sig; this.y = top + this.railOff; this.grindT += dt;
        if (this.sw) this.grindSwT += dt;
        this.onRoof = this.roofAt(this.x, this.d, this.y, 1.2);
        if (this.onRoof) this.roofRun();
        if (Math.random() < dt * 50) this.parts.push({ x: this.x + rand(-0.3, 0.3), y: this.y, d: this.d, vx: rand(-2, 2), vy: rand(1, 3), vd: this.v * rand(0.6, 0.9), life: rand(0.2, 0.5), max: 0.5 });
        if (f.type === 'rail' && Math.random() < dt * 40) this.puff(1, this.x, this.y, this.d, 2, 2, this.sparks);
        if (this.d > f.d + f.len) this.endGrind(0);
        else if (Math.abs(dir) > 0.5 && this.grindT > 0.45) this.endGrind(Math.sign(dir) * 4.5);
      } else {
        const pipe = this.air ? null : this.pipeAt(this.x, this.d), y0 = this.y, d0 = this.d, x0 = this.x;
        if (!this.air) this.glide(dt, dir, pipe, wall);
        else {
          this.turnBody(dt, dir, pitch);
          this.edge *= Math.exp(-4 * dt); // The skis flatten out.
          this.v *= 1 - dragK(this.d) * 0.6 * this.v * dt;
        }

        // The valley bends under you. You follow half of a bend by yourself and steer for the rest. In the air you fly straight on.
        if (!pipe) {
          if (!this.air) this.airBend = bend * this.v * 0.5;
          this.d += this.v * dt; this.x += (this.vx + this.airBend) * dt;
        }

        let g = this.ground(this.x, this.d);
        // The village: ski into a wall and you crash. Come in high enough and you are on the roof.
        const hs = this.houseAt(this.x, this.d);
        if (hs && y0 < roofY(hs, this.x, this.d) - 1.4) {
          this.hit(hs.tower ? 'the church' : 'a house', hs.tower ? 'You skied into the church' : 'You skied into a house');
          this.v = -2.5; this.vx = 0; return; // Bounce back off the wall.
        }
        if (pipe) { this.ridePipe(pipe, dt); g = this.ground(this.x, this.d); }
        else if (!this.air) {
          // On the street platform you stay on the ground; the stairs are where you fly.
          const st = this.kickerAt(this.x, this.d), sticky = st && st.type === 'stairs' && (this.d - st.d) / st.len < STAIR_TOP;
          if (g - y0 > 0.5 && !hs && !(st && st.type === 'deck')) {
            // The steep side of a jump, the street or the pipe is a wall: it stops you going that way.
            const du = Math.sign(this.x - center(this.d) - (x0 - center(d0))) || 1;
            this.x = center(this.d) + x0 - center(d0) - du * 0.15; g = this.ground(this.x, this.d);
            this.vx = -du * 3; this.edge = 0; this.slow(0.8);
            if (!this.bump) { this.bump = 0.6; this.shake = 0.4; snd.land(); this.puff(14, this.x, this.y + 0.3, this.d, 3, 2); }
          }
          // The snow falls away under you: your legs reach down for small bumps, but past a lip or over a crest you fly.
          const H = Math.hypot(this.v, this.vx), vy = H * this.sig;
          if (!sticky && g < y0 + vy * dt - G * dt * dt && this.dropsAway(y0, vy)) {
            this.takeoff(false); this.vy = vy; if (vy > 1 || this.lipK) snd.jump();
            const k = this.kickerAt(this.x, this.d - this.v * dt);
            this.lipK = !!(k && LIP_TYPES.includes(k.type)); // Off a kicker: a pop in the next split second still counts.
            if (k && k.type === 'hip') this.vx = -Math.sign(k.u) * HIP_THROW;
            this.gapDeck = k && k.deck ? k.deck : null; // Off the gap jump's kicker: is the deck cleared?
            this.stairFrom = st && st.type === 'stairs' ? st : null; // Off the street platform: over all the steps?
          } else if (g < y0 + vy * dt - 0.4 && !sticky) { this.y = y0 + vy * dt; this.vy = vy; // A crack you glide over.
          } else {
            // How steep the snow is along your way, felt over the length of the skis. Legs soak up what is left.
            const u1 = this.vx / (H || 1), v1 = this.v / (H || 1), s = clamp((g - this.ground(this.x - u1 * 1.1, this.d - v1 * 1.1)) / 1.1, -1.4, 1.2), was = this.sig;
            this.sig += (s - was) * Math.min(1, dt * 40); this.y = g; this.vy = H * this.sig;
            this.gload += (1 + ((this.sig - was) / dt) * H / G - this.gload) * Math.min(1, dt * 20);
          }
        }
        if (this.air) {
          this.airT += dt;
          this.y += this.vy * dt - G * dt * dt / 2; this.vy -= G * dt; this.gload *= Math.exp(-10 * dt);
          this.tLand = this.landIn();
        }
        if (!pipe) {
          // Off the coping you stand square to the wall, come up straighter at the top of the air, and match the wall again on the way down.
          const pa = this.pipeAir, to = pa ? pa.side * (Math.PI / 2) * (0.5 + 0.5 * Math.min(1, (this.vy * this.vy) / (pa.up * pa.up))) : 0;
          this.pipeTilt += (to - this.pipeTilt) * Math.min(1, dt * (pa ? 9 : 8)); this.pipeQ = null;
        }
        // Come down on a rail, or ride onto a box, and you start sliding. Ride into a rail and it knocks you aside.
        const f = this.railAt(this.x, this.d);
        if (f) {
          const top = railTop(f, this.d), fromAbove = y0 >= top - (f.entry || (f.type === 'box' ? 0.6 : 0.3));
          if (fromAbove && this.y <= top + 0.25 && this.vy <= 2.5) { this.startGrind(f, top); if (this.crash) return; }
          else if (!fromAbove && f.type === 'rail' && Math.abs(this.x - railX(f, this.d)) < 0.3 && this.y < top - 0.3 && !this.bump) {
            const side = this.x >= railX(f, this.d) ? 1 : -1;
            this.x = railX(f, this.d) + side * 0.45; this.vx = side * 5; this.slow(0.7); this.bump = 0.5;
            this.mult = 1; this.multT = 0; this.shake = 0.6; snd.clank(); this.pop('OUCH!', 'SPEED LOST', '#ff6b9a');
          }
        }
        // Ride into a wall and you ride up it.
        const wf = this.wallAt(this.x, this.d);
        if (wf && this.y - height(this.x, this.d) < 1.5) { this.wallR = { f: wf, t: 0 }; this.air = false; this.spin = this.flip = this.wS = this.wF = 0; snd.clank(); }
        // The landing deck of a gap jump: come up short into its front and you crash.
        const deck = this.kickerAt(this.x, this.d);
        if (deck && deck.type === 'deck' && !deck.hit && this.d - deck.d < 1.6 && this.d >= deck.d && Math.abs(this.x - deck.x) < deck.w && y0 < height(this.x, this.d) + deck.h - 0.7) {
          deck.hit = true; this.v = -2.5; return this.hit('the gap deck', 'You came up short on the gap jump');
        }
        if (this.air && this.y <= g && !(this.pipeAir && this.airT < 0.15)) { this.land(g); if (this.crash) return; } // Not straight back down onto the coping you just left.
        this.onRoof = this.air ? null : this.roofAt(this.x, this.d, this.y);
        if (!this.air && !this.grind) this.roofRun();
      }

      // Coins, trees and rocks near you.
      for (const ch of this.chunks) {
        for (const c of ch.coins) {
          if (!c.got && Math.abs(c.d - this.d) < 1.2 && Math.abs(c.x - this.x) < 1.2 && Math.abs(c.y - this.y - 0.8) < 1.5) {
            c.got = true; this.coins++; snd.coin(); this.puff(14, c.x, c.y, c.d, 3, 3, this.sparks);
          }
        }
        if (ch.d0 > this.d + 3 || ch.d0 + CL < this.d - 3) continue;
        for (const o of ch.forest) if (Math.abs(o.x - this.x) < 1.6 && Math.abs(o.d - this.d) < 0.6 * o.s + 0.3 && Math.abs(o.x - this.x) < 0.6 * o.s + 0.3) return this.hit('a tree');
        for (const o of ch.trees) if (Math.abs(o.d - this.d) < 0.7 * o.s + 0.3 && Math.abs(o.x - this.x) < 0.75 * o.s + 0.3 && this.y - o.y < 4.5 * o.s) return this.hit('a tree');
        for (const o of ch.rocks) if (Math.abs(o.d - this.d) < 0.6 * o.s + 0.3 && Math.abs(o.x - this.x) < 0.6 * o.s + 0.3 && this.y - o.y < 0.8 * o.s) return this.hit('a rock');
        for (const o of ch.snowmen) if (Math.abs(o.d - this.d) < 0.65 && Math.abs(o.x - this.x) < 0.65 && this.y - o.y < 2.1) return this.hit('a snowman');
        for (const b of ch.blocks) if (Math.abs(b.d - this.d) < b.hd && Math.abs(this.x - center(this.d) - b.u) < b.hw && this.y < b.y1 && this.y + 1.7 > b.y0) return this.hit(b.name);
      }
      for (const ch of this.chunks) for (const f of ch.feats) if (f.chims) for (const o of f.chims)
        if (Math.abs(o.d - this.d) < 0.55 && Math.abs(o.x - this.x) < 0.55 && this.y < o.top - 0.1 && this.y > o.top - 3) return this.hit('a chimney');
      // Into the village.
      for (const v of this.villages) if (!v.done && this.d >= v.a) { v.done = true; this.pop('SKI VILLAGE', 'SKI ON THE ROOFS!', '#ffd75e'); }
      if (this.villages.length && this.villages[0].done) this.villages.shift();
      for (const m of this.marks) if (!m.done && this.d >= m.d) { m.done = true; m.fn(); }
      this.marks = this.marks.filter((m) => !m.done);
      // The safety fence along the edges of the park.
      if (inPark(this.d) && Math.abs(this.x - center(this.d)) > FENCE - 0.35) return this.hit('the safety fence');

      // Snow spray when carving hard or ploughing up the side, and a wall of it when you brake. It flies out of the turn.
      const carve = Math.abs(this.edge) * clamp(this.v / 20, 0.3, 1.3) + (this.braking ? 0.9 : 0);
      if (!this.air && !this.grind && Math.random() < dt * (carve * 90 + wall * 6 + 6)) {
        const s = -Math.sign(this.edge || this.vx || 1);
        this.parts.push({ x: this.x + s * 0.2 + rand(-0.1, 0.1), y: this.y + 0.03, d: this.d - rand(0.2, 0.8), vx: s * rand(1, 5.5) * (0.4 + carve), vy: rand(0.6, 3.2) * (0.4 + carve), vd: this.v * rand(0.45, 0.75), life: rand(0.3, 0.75), max: 0.75, sz: rand(0.12, 0.3) * (0.6 + 0.6 * carve), grow: 2.4, a: 0.6 });
      }
      // Fast on the snow: a thin cloud of powder kicked up behind the skis.
      if (!this.air && !this.grind && this.v > 20 && Math.random() < dt * (this.v - 18) * 1.2) {
        this.parts.push({ x: this.x + rand(-0.3, 0.3), y: this.y + 0.1, d: this.d - 0.8, vx: rand(-0.6, 0.6), vy: rand(0.4, 1.4), vd: this.v * rand(0.75, 0.92), life: rand(0.5, 0.9), max: 0.9, sz: rand(0.2, 0.4), grow: 2.6, a: 0.3 });
      }
      // Ski hiss and wind, louder the faster you go.
      this.sndT -= dt;
      if (this.sndT <= 0) {
        this.sndT = 0.1;
        if (this.grind) snd.hiss(0.18, 0.03, this.grind.type === 'rail' ? 'highpass' : 'bandpass', this.grind.type === 'rail' ? 3500 : 900);
        else if (!this.air) snd.hiss(0.18, 0.006 + carve * 0.02, 'bandpass', 1800 + this.v * 30);
        snd.hiss(0.18, 0.004 + this.v * 0.0005 + (this.air ? 0.01 : 0), 'lowpass', 300 + this.v * 12);
      }
      // Tracks in the snow.
      if (this.d - this.trailD > 0.5) {
        this.trailD = this.d;
        this.trail.unshift(this.air || this.grind ? null : { x: this.x, d: this.d, h: Math.atan2(this.vx + bend * this.v * 0.5, this.v), y: this.y });
        if (this.trail.length > TRACK) this.trail.pop();
      }

      if (this.multT > 0 && !this.air && !this.grind && (this.multT -= dt) <= 0) this.mult = 1;
      const sc = Math.floor(this.d) + this.coins * 10 + this.bonus;
      if (sc !== this.score) { this.score = sc; setScore(sc); }
      // A banner at every 1,000 m down the mountain.
      const km = Math.floor(this.d / 1000);
      if (km > this.km) { this.km = km; this.sign2((km * 1000).toLocaleString('en-US') + ' M!', { color: '#ffd75e', sub: 'KEEP GOING' }); }
      this.moveBits(dt);
      this.gen();
    },
    // Slow down to a share k of your speed.
    slow(k) { this.spd *= k; this.v *= k; this.vx *= k; },
    /* One step along the snow: what gravity, the snow and the air do to your speed (see the top of the file), then the steering.
       this.sig is how steep the way you are going is (up is more than 0). */
    glide(dt, dir, pipe, wall) {
      const s = this.sig, l = Math.hypot(1, s), v = this.spd;
      let a = -G * s / l - MU * G * clamp(this.gload, 0.3, 3) / l;
      a -= dragK(this.d) * v * v * (this.tucking ? TUCK_DRAG : 1) + (this.tucking ? 0 : scrub(this.d, v));
      if (this.braking) a -= BRAKE_DEC * clamp((v - BRAKE_MIN) / 3, 0, 1);
      else if (v < SKATE_V && !pipe) a += 3.2 * clamp((SKATE_V - v) / 2, 0, 1); // Pushing with the poles.
      if (!pipe) a -= EDGE_DEC * this.edge * this.edge * clamp(v / 17, 0.4, 1.4) + (wall > 0 ? 3 : 0);
      this.spd = Math.max(1, v + a * dt);
      if (pipe) return;
      this.carve(dir, dt, this.spd / l);
      // Up the valley side, or on the side of a jump, the slope turns you back down.
      const e = 0.4, gx = clamp((this.ground(this.x + e, this.d) - this.ground(this.x - e, this.d)) / (2 * e), -0.8, 0.8);
      this.vx -= G * gx * (Math.abs(gx) > 0.12 ? 0.55 : 0) * dt;
    },
    /* Carving on the snow: edge and turn (see EDGE_RATE at the top). dir is how hard you steer, -1 to 1. H is your speed
       seen from above: a turn only changes which way it points. */
    carve(dir, dt, H) {
      const v = Math.max(H, 1), hm = Math.atan((5 + 0.3 * v) / v) * HEAD_MAX;
      let h = Math.atan2(this.vx, Math.max(this.v, 0.5));
      // The skis roll onto their edges, slower when you are fast.
      const er = EDGE_RATE * clamp(14 / v, 0.45, 1) * dt;
      this.edge += clamp(dir - this.edge, -er, er);
      // More edge, tighter turn, as much as the snow can hold. grip is the pull to the side you feel, for how deep you lean.
      const turn = this.edge * Math.min(TURN_K * v + 0.3, GRIP / v); let n = h + turn * dt;
      if (Math.abs(dir) < 0.1) n -= n * Math.min(1, dt * FALL_LINE); // Flat skis drift back down the hill.
      n = clamp(n, -hm, hm);
      this.grip += (Math.abs(this.edge) * Math.min(GRIP, (TURN_K * v + 0.3) * v) * Math.sign(this.edge) - this.grip) * Math.min(1, dt * 14);
      this.vx = Math.sin(n) * v; this.v = Math.cos(n) * v;
    },
    /* In the halfpipe. pipeQ is where you are round it, measured along the snow from the middle, pipeW how fast you go round it
       (your speed down the hill is v). Gravity does the rest. */
    ridePipe(f, dt) {
      const arc = (f.R * Math.PI) / 2, c = center(this.d);
      if (this.pipeQ === null) { const u = this.x - c, a = Math.abs(u) - f.hw; this.pipeQ = Math.sign(u) * (a > 0 ? f.hw + f.R * Math.asin(Math.min(1, a / f.R)) : Math.abs(u)); this.pipeW = this.vx; }
      const side = Math.sign(this.pipeQ) || 1, up = Math.max(0, Math.abs(this.pipeQ) - f.hw), phi = Math.min(up / f.R, Math.PI / 2);
      let w = this.pipeW, v = Math.max(3, this.v);
      const dir = (this.right ? 1 : 0) - (this.left ? 1 : 0) || (this.touch ? clamp((this.tx - W / 2) / 70, -1, 1) : 0);
      this.edge += (dir - this.edge) * Math.min(1, dt * 6);
      // Down the hill: the slope, the snow, the air, and what all that turning costs.
      v += G * SIN0 * dt; w -= G * Math.sin(phi) * side * dt;
      { const t = Math.hypot(v, w), k = 1 - ((MU * G * this.gload + dragK(this.d) * t * t * PIPE_DRAG + (this.braking ? 4 : 0)) * dt) / Math.max(t, 1); v *= k; w *= k; }
      if (phi < 0.5) {
        // On the flat you turn towards the wall you are going to (or the one you steer at).
        const to = (Math.abs(dir) > 0.3 ? Math.sign(dir) : Math.sign(w) || 1) * PIPE_LINE, t = Math.hypot(v, w), h = Math.atan2(w, v), n = h + clamp(to - h, -PIPE_TURN * dt, PIPE_TURN * dt);
        v = Math.cos(n) * t; w = Math.sin(n) * t;
      }
      this.d += v * dt; this.pipeQ += w * dt; this.v = v; this.pipeW = w;
      const c2 = center(this.d), s2 = Math.sign(this.pipeQ) || 1, q = Math.abs(this.pipeQ);
      if (q >= f.hw + arc - 0.12 && w * s2 > 0) {
        // Up at the coping: fly straight up out of the pipe, then drop back in.
        this.x = c2 + s2 * (f.hw + f.R - 0.3); this.y = this.ground(this.x, this.d);
        const c = this.charging ? this.charge : 0; this.charging = false; this.charge = 0; // Held Space on the wall: it pops at the coping.
        this.takeoff(true); this.vy = Math.abs(w) + PIPE_PUMP + CHARGE_POP * 0.8 * c; this.vx = -s2 * 0.35; this.airBend = (center(this.d + 1) - center(this.d - 1)) / 2 * v; this.crouch = 0;
        this.pipeAir = { f, side: s2, up: Math.max(2, this.vy) }; this.pipeQ = null; snd.jump();
        this.puff(12, this.x, this.y, this.d, 2, 2, this.parts, 0.4, 1.8);
        return;
      }
      const up2 = Math.max(0, q - f.hw), ph2 = Math.min(up2 / f.R, Math.PI / 2);
      this.x = c2 + s2 * (up2 > 0 ? f.hw + f.R * Math.sin(ph2) : q); this.y = this.ground(this.x, this.d);
      this.vx = w * Math.cos(ph2); this.vy = Math.abs(w) * Math.sin(ph2) * Math.sign(w * s2); this.spd = Math.hypot(v, w); this.sig = -SLOPE;
      this.gload += (1 + (up2 > 0 ? (w * w) / f.R / G : 0) - this.gload) * Math.min(1, dt * 12);
      this.pipeTilt += (s2 * ph2 - this.pipeTilt) * Math.min(1, dt * 16);
    },
    // Is there really air under you, or just a bump the legs can reach down for? Looks a moment ahead along your flight.
    dropsAway(y, vy) {
      const t = 0.26, x = this.x + (this.vx + this.airBend) * t, d = this.d + this.v * t;
      return y + vy * t - (G * t * t) / 2 - this.ground(x, d) > 0.13;
    },
    // How long until you touch down, flying on like this.
    landIn() {
      const at = (t) => this.y + this.vy * t - (G * t * t) / 2 - this.ground(this.x + (this.vx + this.airBend) * t, this.d + this.v * t);
      // Last step's answer is nearly right, so only look around it. Now and then (and at the start) look all the way.
      let t = this.tLand - 0.03;
      if (!(t > 0.05 && t < 5 && at(t) > 0) || this.airT < 0.05) { t = 0; while (t < 5 && at(t + 0.1) > 0) t += 0.1; }
      for (let i = 0; i < 8 && at(t + 0.02) > 0; i++) t += 0.02;
      return t;
    },
    /* Spinning and flipping. wS is the momentum you have round your own axis, wF head over heels, and nothing in the air takes it
       away: you can only be small (tight: fast) or open (slow). Throw both at the lip and they add up to one axis that is tilted
       (tilt: 0 straight up, half a turn of pi a pure flip). A body in the air then does two things at once, like a wobbling top: it
       goes round the tilted axis (flip) and turns round its own (spin). That is a cork. A long body tips over FLAT times slower than it spins.
       Let go of the keys and you open up, look for the landing and bring the turn you are in round to your feet (settle). */
    turnBody(dt, dir, pitch) {
      const early = this.airT < THROW_T, T = this.tLand;
      if (this.airT < (this.ollie || this.fromRail || this.lipK ? 0.03 : 0.1)) dir = 0;
      // Nobody keeps turning into the snow, or starts another flip with no time for even half of it.
      const p = Math.abs(this.flip) % (Math.PI * 2); if (T < 0.5 && Math.abs(this.flip) > 5 && (p < 0.5 || p > 5.9)) this.spotted = true;
      if ((T < LET_GO && this.airT > 0.3) || this.spotted) dir = pitch = 0;
      const both = dir && pitch ? CORK_MIX : 1, cap = Math.hypot(this.wS / SPIN_MAX, this.wF / FLIP_MAX);
      const full = (w, by) => cap > BOTH_MAX && w * by > 0; // All you have is in it already.
      if (dir && !full(this.wS, dir)) this.wS = clamp(this.wS + dir * (this.wS * dir < 0 ? SPIN_THROW * 0.7 : early ? SPIN_THROW : SPIN_AIR) * dt, -SPIN_MAX, SPIN_MAX);
      if (pitch && !full(this.wF, pitch)) this.wF = clamp(this.wF + pitch * both * (this.wF * pitch < 0 ? FLIP_THROW * 0.7 : early ? FLIP_THROW : FLIP_AIR) * dt, -FLIP_MAX, FLIP_MAX);
      const held = Math.max(Math.abs(dir), Math.abs(pitch));
      this.tight += (held - this.tight) * Math.min(1, dt * 9);
      const I = 1 + (OPEN - 1) * (1 - this.tight), aS = Math.abs(this.wS), aF = Math.abs(this.wF), sS = Math.sign(this.wS), sF = Math.sign(this.wF) || 1;
      const to = aF > 0.3 ? Math.atan2(FLAT * aF, aS) : 0, k = Math.abs(this.flip) < 0.2 ? 30 : 4;
      if (aF > 0.3 || Math.abs(this.flip) < 0.05) this.tilt += (to - this.tilt) * Math.min(1, dt * k);
      let f = sF * (Math.hypot(FLAT * aF, aS) / (FLAT * I)) * smooth(this.tilt / 0.35), s = this.wS / I - sS * Math.abs(f) * Math.cos(this.tilt);
      if (!dir && !pitch) {
        const f0 = f, s0 = s; f = this.settle(this.flip, f, Math.PI * 2, 0.55, Math.abs(f) * I + 1); s = this.settle(this.spin, s, Math.PI, 0.4, Math.abs(s) * I + 1.8);
        // Short of time: you pull in again to get round.
        if (Math.abs(f) > Math.abs(f0) * 1.1 || Math.abs(s) > Math.abs(s0) * 1.1 + 1) this.tight = Math.min(1, this.tight + dt * 11);
      }
      this.spinRate += (s - this.spinRate) * Math.min(1, dt * 30); this.flipRate += (f - this.flipRate) * Math.min(1, dt * 30);
      this.spin += this.spinRate * dt; this.flip += this.flipRate * dt;
    },
    /* How fast to turn so that you touch down on a whole turn (full), now turning at rate. You finish the turn you are in, no faster than
       a body can (top: pulled in small), or drop back if you have only just started it (less than slack). */
    settle(now, rate, full, slack, top) {
      const left = Math.max(this.tLand - 0.1, 0.04), sg = Math.sign(rate) || Math.sign(now) || 1, r = Math.abs(rate), at = sg * now, lo = Math.floor(at / full + 1e-6) * full, go = lo + full - at, back = at - lo;
      if (back < slack || (go / left > top && back / left < 1.8 && back < go)) return -sg * Math.min(back / left + back * 3, 1.8); // Back to where it was.
      return sg * Math.min(Math.max(go / left, 0.55 * r * clamp(go / 0.7, 0, 1)), top);
    },
    // Your body in the air: how far it leans from standing up (0 to pi), and how far off a half turn it is sideways (0 to 0.5).
    leanNow() { const c = Math.cos(this.tilt); return Math.acos(clamp(c * c + (1 - c * c) * Math.cos(this.flip), -1, 1)); },
    /* The trick so far: n half turns, nf times round the tilted axis, and its name. A flip and a spin together have names of their own.
       Set at the lip as one tilted turn it is a CORK (leaning back) or a BIO (leaning forward), closer to a flip a RODEO or a MISTY.
       All the turning counts: once round the axis and one more turn is a CORK 720. */
    trick() {
      const n = Math.round(this.spin / Math.PI), nf = Math.round(this.flip / (Math.PI * 2)), cork = nf !== 0 && this.tilt < CORK_TILT;
      return { n, nf, cork, turns: nf && (n || cork) ? Math.abs(n) + 2 * Math.abs(nf) : Math.abs(n), name: trickName(nf, n, cork) };
    },
    takeoff(ollie) {
      this.air = true; this.airT = 0; this.ollie = ollie; this.airSw = this.sw; this.airs++;
      this.lipK = false; this.perfect = false; this.grabs = []; this.grabOn = -1; this.grabHeldT = 0;
      this.shiftyT = -1; this.shifties = 0; this.tw = 0; this.wS = this.wF = this.tilt = 0; this.spotted = false; this.tight = 0; this.spinRate = this.flipRate = 0; this.tLand = 9; this.sus = Math.max(0, this.sus);
      this.pitchLock = (this.up && this.upT > THROW_EARLY) || (this.down && this.downT > THROW_EARLY); // W held to tuck (or S to brake) into a jump doesn't flip you. Pressed just before the lip, it does.
      // Off a roof? Then the landing can be a roof gap or a roof drop. Off the village kicker counts as off the snow.
      const k = this.kickerAt(this.x, this.d);
      this.roofFrom = this.onRoof && !(k && k.type === 'ramp') ? this.onRoof : null; this.onRoof = null;
      this.grabSide = Math.random() < 0.5 ? -1 : 1;
    },
    /* Space down (or swipe up on a phone): start charging a jump. Let go to pop: the longer you held, the higher.
       On a rail the pop comes straight away instead. */
    pressJump() {
      if (this.crash) return;
      if (this.grind) { this.charging = false; this.jump(0); return; }
      this.charging = true; this.charge = 0;
    },
    releaseJump() {
      if (!this.charging) return;
      const c = this.charge;
      this.charging = false; this.charge = 0;
      this.jump(c);
    },
    // Pop off the snow (or off a rail) with a charge from 0 to 1.
    jump(c = 0) {
      if (this.crash) return;
      if (this.grind) { if (this.grindT > 0.05) { this.endGrind(0); this.vy += RAIL_POP - 0.8; this.crouch = 0; snd.jump(); } return; }
      // You can hop any time you are on the snow, or only just off it (a bump threw you up a little), or a split second
      // after flying off a kicker's lip. Let go a moment too early in the air, and the hop happens as soon as you touch down.
      const g = this.ground(this.x, this.d), near = this.air && !this.ollie && !this.fromRail && this.y - g < 0.6 && this.airT < 0.5;
      const late = this.air && this.lipK && !this.ollie && this.airT < LATE_POP;
      if ((this.air && !near && !late) || this.jumpCd > 0) { this.jumpQ = 0.25; this.jumpQc = c; return; }
      this.jumpQ = 0;
      const k = this.air ? null : this.kickerAt(this.x, this.d);
      const atLip = late || (k && LIP_TYPES.includes(k.type) && k.d + k.len - this.d < LIP_WIN);
      if (late) this.ollie = true; // Already flying off the lip: the pop just adds to it.
      else {
        const vy = Math.hypot(this.v, this.vx) * this.sig;
        this.takeoff(true); this.vy = near ? Math.max(this.vy, vy) : vy; // Hop from the snow's own speed, not from the fall.
      }
      const perfect = atLip && c >= PERFECT_C;
      this.vy += (OLLIE + CHARGE_POP * c) * (atLip ? LIP_POP : 1) + (perfect ? PERFECT_POP : 0); this.crouch = 0; this.susV = -3; // Legs snap straight, then tuck up in the air.
      this.puff(10 + Math.round(c * 10), this.x, this.y + 0.1, this.d, 2 + c, 1.5 + c, this.parts, 0.4, 1.8); snd.jump();
      if (perfect) { this.perfect = true; this.pop('PERFECT POP!', 'RIGHT AT THE LIP', '#7fe3ff'); snd.perfect(); this.puff(16, this.x, this.y + 0.2, this.d, 3, 3, this.sparks); }
    },
    /* A grab key went down or up. src is what holds it (a key code, or 'touch' for the GRAB button), g the grab
       (-1: the next one in GRAB_CYCLE). One grab at a time: the first key down holds it until it goes up. */
    grabInput(src, down, g) {
      if (down) {
        if (this.grabBy) return;
        this.grabBy = src; this.grabWant = g < 0 ? GRAB_CYCLE[this.grabCycle++ % GRAB_CYCLE.length] : g;
      } else if (this.grabBy === src) this.grabBy = null;
    },
    // Let go of the grab you are holding: it counts if you held it long enough.
    endGrab() {
      if (this.grabOn >= 0 && this.grabHeldT >= GRAB_MIN) this.grabs.push({ name: this.poseName(this.grabOn), t: this.grabHeldT });
      this.grabOn = -1; this.grabHeldT = 0;
    },
    // Z in the air (or a quick tap of GRAB on a phone): a shifty, the skis twist sideways and back. One at a time.
    shifty() {
      if (!this.air || this.grind || this.crash || this.shiftyT >= 0) return;
      this.shiftyT = 0; this.shiftyDir = -this.shiftyDir; this.shiftyUsed = true;
      snd.hiss(0.2, 0.04, 'bandpass', 1400, 600);
    },
    // The next camera view. Saved, so it stays for the next run.
    nextCam() {
      this.camK = (this.camK + 1) % CAMS.length; this.camMsg = 1.2;
      if (Arcade.store) Arcade.store.set('ski-cam', this.camK);
      snd.note(740, 0.06, 'square', 0.025);
    },
    // A grab's name: snowboard grabs have their own names.
    poseName(i) { return (pick('ride').board ? BOARD_POSES : GRAB_POSES)[i].name; },
    shiftyName(n) { return n ? (n > 1 ? n + 'X SHIFTY' : 'SHIFTY') : ''; },
    // Points for the grabs of one jump, and their names.
    grabPts(list) { return list.reduce((a, g) => a + GRAB_PTS + Math.round(GRAB_RATE * Math.min(g.t, GRAB_MAX)), 0); },
    grabName(list) { return list.map((g) => g.name).join(' + '); },
    // The GRAB button: only on a touch screen, once you are skiing.
    showGrabBtn() { return (coarse || touchSeen) && this.go && !this.crash; },
    grabBtn() { return W > H ? { x: W - 56, y: H - 62, r: 34 } : { x: W - 60, y: H - 78, r: 38 }; },
    camBtn() { return { x: W - 26, y: W > H ? 84 : 92, r: 15 }; },
    // Park challenges: a section's challenge starts as you pass its sign and ends where the section ends.
    secUpdate() {
      if (this.sec && this.d >= this.sec.b) {
        if (!this.sec.done) this.pop('CHALLENGE MISSED', this.sec.text, '#ff6b9a');
        this.sec = null;
      }
      if (!this.sec && this.secs.length && this.d >= this.secs[0].a) {
        this.sec = this.secs.shift(); this.chalN++;
        this.sign2('CHALLENGE', { color: '#7fe3ff', sub: this.sec.text });
      }
    },
    // Something that a park challenge may count happened: kind (see CHALLENGES), n how much of it.
    chal(kind, n = 1) {
      const c = this.sec;
      if (!c || c.done || c.kind !== kind) return;
      c.got += n;
      if (c.got < c.need) return;
      c.done = true; this.chalDone++; this.bonus += CHAL_PTS;
      this.sign2('CHALLENGE DONE!', { color: '#ffd75e', sub: c.text + '  +' + CHAL_PTS.toLocaleString('en-US') });
      snd.chal(); Arcade.stat('skichal'); if (this.chalDone >= 5) Arcade.stat('skichal5');
    },
    // S (or swipe down) on a rail: a quick 180 on the rail, between forwards and backwards.
    switchUp() {
      if (!this.grind || this.swapT > 0 || this.grindT < 0.1) return;
      this.sw = !this.sw; this.swapT = SWAP_T; this.grindSwaps++; snd.clank();
      this.pop('SWITCH-UP', '+75', '#7fe3ff');
    },
    startGrind(f, top) {
      const tr = this.trick(), { n, nf } = tr;
      if (this.leanNow() > LEAN_OUT) return this.hit('the rail upside down');
      if (Math.abs(n) % 2) this.sw = !this.sw; // Land a 180 onto it and you slide backwards.
      if (f.yAt) this.roofFrom = null; // Onto the rail between two roofs: not a roof drop.
      else this.roofScore(f.base != null ? this.roofAt(this.x, this.d, top, 1.2) : null, top, this.airT);
      const names = f.type === 'rail' ? RAILS : BOXES, base = names[(Math.random() * names.length) | 0];
      this.railOff = clamp(this.y - top, -0.4, 0.3); this.sus = Math.min(1, this.sus + Math.max(0, -this.vy) * 0.08); this.sig = -SLOPE; this.spd = Math.hypot(this.v, this.vx * 0.5) * Math.hypot(1, SLOPE);
      this.wS = this.wF = 0; this.grind = f; this.edge = 0; this.grindT = 0; this.grindSwT = 0; this.grindSwaps = 0; this.air = false; this.vy = 0;
      this.grindSide = SIDEWAYS.includes(base);
      // A grab on the way onto the rail counts too.
      this.endGrab(); const grabs = this.grabs; this.grabs = []; this.perfect = false;
      const shifties = this.shifties; this.shifties = 0; this.shiftyT = -1; this.tw = 0;
      this.grindSpun = n !== 0;
      this.grindName = [this.sw ? 'SWITCH' : '', tr.name, this.shiftyName(shifties), this.grabName(grabs), base].filter(Boolean).join(' ');
      this.grindBonus = Math.round(spinPts(Math.abs(n)) * 0.75) + 300 * Math.abs(nf) + Math.round((this.grabPts(grabs) + SHIFTY_PTS * shifties) * 0.75) + (this.airT > 0.8 ? Math.round(this.airT * AIR_PTS) : 0);
      if (shifties) this.chal('shifty', shifties);
      if (grabs.length) this.chal('grab', grabs.length);
      this.spin = this.flip = 0; this.airT = 0; this.fromRail = false; this.flipTouch = 0; snd.clank();
    },
    // Another feature in a line, in the park.
    lineHit() { if (!inPark(this.d)) return; this.line++; this.lineT = 3.5; },
    endLine() {
      if (this.line >= 3) { const pts = 150 * this.line; this.bonus += pts; this.pop('LINE x' + this.line, '+' + pts, '#ffd75e'); }
      this.line = 0; this.lineT = 0;
    },
    endGrind(push) {
      // Points for every second on the rail (half as much again riding backwards), switch-ups, and the trick you landed on it with.
      const sw = this.grindSwaps;
      const pts = (60 + Math.round(this.grindT * 160 + this.grindSwT * 80) + this.grindBonus + 75 * sw) * this.mult;
      this.bonus += pts;
      this.pop(this.grindName + (sw ? ' + ' + sw + ' SWITCH-UP' + (sw > 1 ? 'S' : '') : ''), '+' + pts + (this.mult > 1 ? '  (x' + this.mult + ')' : ''), '#7fe3ff');
      snd.trick(); this.mult = Math.min(this.mult + 1, 5); this.multT = 7; this.lineHit();
      this.chal('grind'); this.chal('grindT', this.grindT); if (this.grindSpun) this.chal('spinOn'); if (this.grind.shape === 'hand') this.chal('hand');
      const vy = this.v * this.sig;
      this.grind = null; this.swapT = 0; this.takeoff(false); this.fromRail = true; this.vy = vy + 0.8; this.vx = push;
      this.airBend = (center(this.d + 1) - center(this.d - 1)) / 4 * this.v;
    },
    // ROOFTOP RUN: every roof of the middle row, one after another, without touching the snow in between.
    // A roof you fly right over counts too: you never touched the snow.
    roofRun() {
      const r = this.onRoof, V = this.roofRunV;
      if (r && r.mid) {
        if (V !== r.mid) { this.roofRunV = r.mid; r.mid.first = r.mid.max = r.midI; }
        else r.mid.max = Math.max(r.mid.max, r.midI);
        return;
      }
      if (!V || r) return;
      if (!V.done && V.first === 0 && (V.max === V.n - 1 || this.d > V.endD)) { // Flying right over the hotel counts too.
        V.done = true; const pts = 2500 * this.mult; this.bonus += pts;
        this.pop('ROOFTOP RUN!', 'ALL ' + V.n + ' ROOFS  +' + pts, '#ffd75e'); snd.trick(); this.chal('roofrun'); this.puff(40, this.x, this.y + 0.5, this.d, 5, 5, this.sparks);
      }
      this.roofRunV = null;
    },
    // Roofs: up onto a roof from the snow, across to another roof, or off a roof down to the snow (or onto a rail).
    // on is the house you came down on (or null), y how high you came down, t how long you were in the air.
    roofScore(on, y, t) {
      const from = this.roofFrom; this.roofFrom = null;
      if (on && from && on !== from) { const pts = 250 * this.mult; this.bonus += pts; this.pop('ROOF GAP', '+' + pts, '#7fe3ff'); this.lineHit(); this.chal('roofgap'); }
      else if (on && !from && t > 0.2) { const pts = 150 * this.mult; this.bonus += pts; this.pop('ON THE ROOF', '+' + pts, '#7fe3ff'); this.lineHit(); }
      else if (!on && from && t > 0.4) {
        const drop = Math.max(0, from.roof - y), pts = (150 + Math.round(drop * 25)) * this.mult; this.bonus += pts;
        this.pop('ROOF DROP ' + Math.round(drop) + ' M', '+' + pts, '#ff9d2f'); this.lineHit();
      }
    },
    land(g) {
      const t = this.airT, H = Math.hypot(this.v, this.vx), roof = this.roofAt(this.x, this.d, g), pipeIn = this.pipeAir;
      if (pipeIn) { pipeIn.down = Math.abs(this.vy); pipeIn.v = this.v; }
      // How steep the snow is where you come down, along the way you are flying, and how hard you hit it.
      const u1 = this.vx / (H || 1), v1 = this.v / (H || 1), s0 = (g - this.ground(this.x - u1 * 0.7, this.d - v1 * 0.7)) / 0.7, s2 = (this.ground(this.x + u1 * 0.7, this.d + v1 * 0.7) - g) / 0.7;
      const sig = clamp(Math.abs(s2 - s0) < 1 ? (s0 + s2) / 2 : Math.abs(s2) < Math.abs(s0) ? s2 : s0, -1.2, 0.6), l = Math.hypot(1, sig); // (On the edge of a roof, only the roof counts.)
      const down = Math.max(0, H * sig - this.vy) / l, along = Math.max(2, (H + this.vy * sig) / l); // Into the snow, and along it: that part you keep.
      const drop = pipeIn ? 0 : (down * down / (2 * G)) * (roof ? ROOF_SOFT : 1); this.lastDrop = drop;
      this.y = g; this.air = false; this.sig = sig; this.tLand = 9;
      if (H > 0.1) { const k = along / l / H; this.v *= k; this.vx *= k; }
      this.vx += this.airBend - (center(this.d + 1) - center(this.d - 1)) / 4 * this.v;
      this.spd = along; this.vy = Math.hypot(this.v, this.vx) * sig;
      this.susV += Math.min(9, down * 0.9);
      if (t > 0.2) { snd.land(); const k = Math.min(1, down / 9); this.puff(10 + Math.round(k * 40), this.x, g + 0.08, this.d, 2 + 3 * k, 1 + 2.2 * k, this.parts, 0.16 + 0.24 * k, 3, 0.5); this.shake = Math.max(this.shake, Math.min(0.6, drop * 0.09)); }
      // Spins count in half turns: an odd number (180, 540...) and you ride away backwards. Flips and corks must come round to your feet.
      const tr = this.trick(), { n, nf } = tr, off = Math.abs(this.spin / Math.PI - n), lean = this.leanNow();
      this.offS = this.spin - n * Math.PI; this.offF = nf || Math.abs(this.flip) > 0.05 ? (this.flip - nf * Math.PI * 2) * Math.sin(this.tilt) : 0; // What is left, the legs take after you touch down.
      const wasSw = this.airSw, out = this.fromRail && n !== 0, perfect = this.perfect;
      this.endGrab(); const grabs = this.grabs; this.grabs = []; this.perfect = false; this.lipK = false;
      this.wS = this.wF = 0;
      const twisted = Math.abs(this.tw) > SHIFTY_OFF, shifties = this.shifties; this.shiftyT = -1; this.tw = 0; this.shifties = 0;
      if (lean > LEAN_OUT) return this.hit('the snow head first');
      if (drop > SLAM) return this.hit('the snow too hard', 'You came down too hard');
      if (off > SIDE_OUT && t > 0.7 && !pipeIn) return this.hit('an edge', 'You landed sideways and caught an edge');
      this.spin = this.flip = 0; this.airT = 0; this.fromRail = false; this.ollie = false; this.flipTouch = 0; this.jumpCd = 0.08;
      const pa = this.pipeAir, sf = this.stairFrom; this.pipeAir = null; this.stairFrom = null;
      if (Math.abs(n) % 2) this.sw = !this.sw;
      // Back into the halfpipe: down the wall and across to the other one.
      const clean = !(off > SIDE_OK || lean > LEAN_OK || twisted); // Still twisted from a shifty: sketchy.
      if (pa) { // The wall takes you round: what was down is now across.
        const f = pa.f; this.pipeQ = pa.side * (f.hw + (f.R * Math.PI) / 2 - 0.15); this.pipeW = -pa.side * Math.max(2, pa.down * 0.97); this.vx = 0; this.v = pa.v; this.spd = Math.hypot(this.v, this.pipeW);
        if (clean) { f.whole.hits++; this.chal('pipehit'); }
      }
      // Off the street platform and over every step.
      if (sf && this.d > sf.d + sf.len * 0.94 && t > 0.3) { const pts = (200 + 25 * sf.steps) * this.mult; this.bonus += pts; this.pop(sf.steps + ' STAIR GAP', '+' + pts, '#7fe3ff'); this.lineHit(); this.chal('stairs'); }
      this.roofScore(roof, g, t);
      // Landed on top of a gap jump's deck: the gap is cleared.
      const dk = this.gapDeck && this.d > this.gapDeck.d + 1 ? this.gapDeck : this.kickerAt(this.x, this.d);
      this.gapDeck = null;
      let gap = false;
      if (dk && dk.type === 'deck' && !dk.hit && !dk.done && t > 0.3) {
        dk.done = true; gap = true; const pts = 300 * this.mult; this.bonus += pts; this.pop('GAP CLEARED', '+' + pts, '#7fe3ff'); this.lineHit();
      }
      // Come down hard in the flat and your legs can't take it all.
      const heavy = drop > HEAVY && !pa;
      if (heavy) { this.slow(clamp(1 - drop * 0.035, 0.6, 1)); this.pop('HEAVY LANDING', 'AIM FOR THE STEEP PART', '#ff9d2f'); this.mult = Math.max(1, this.mult - 2); snd.sketchy(); }
      const did = grabs.length || shifties || n !== 0 || nf !== 0;
      // A trick: spins, flips and grabs. Tricks in a row raise the multiplier. Taking off backwards is worth half as much again,
      // and a perfect pop off the lip adds a little.
      let pts = Math.round(t * AIR_PTS) + spinPts(Math.abs(n)) + (300 + (tr.cork ? CORK_PTS : 0)) * Math.abs(nf) + this.grabPts(grabs) + SHIFTY_PTS * shifties + (out ? 100 : 0) + (perfect ? PERFECT_PTS : 0);
      if (wasSw) pts *= 1.5;
      const name = [wasSw ? 'SWITCH' : '', tr.name, this.shiftyName(shifties), this.grabName(grabs), out ? 'OUT' : ''].filter(Boolean).join(' ');
      if (!clean) { // Not straight on your feet: you ride it out, but it costs speed, the multiplier and half the points.
        this.endLine(); this.slow(1 - 0.5 * Math.min(0.5, off) - 0.08); this.mult = 1; this.multT = 0; snd.sketchy();
        if (did) { pts = Math.round(pts * SKETCHY); this.bonus += pts; }
        this.pop(did ? 'SKETCHY ' + name : 'SKETCHY LANDING', did ? '+' + pts + '  HALF POINTS' : 'SPEED LOST', '#ff6b9a');
      } else {
        if (did) {
          pts = Math.round(pts) * this.mult;
          this.bonus += pts; this.pop(name, '+' + pts + (this.mult > 1 ? '  (x' + this.mult + ')' : ''), '#ffd75e');
          snd.trick(); this.mult = Math.min(this.mult + 1, 5); this.multT = 7;
          if (tr.turns >= 3 || nf) this.puff(30, this.x, g + 0.2, this.d, 5, 4, this.sparks);
          // Park challenges.
          if (grabs.length) this.chal('grab', grabs.length);
          if (grabs.some((gr) => gr.t >= 1.5)) this.chal('longgrab');
          for (let k = 2; k <= tr.turns; k++) this.chal('spin' + k);
          if (nf) this.chal('flip');
          if (nf < 0) this.chal('backflip');
          if (nf && grabs.length) this.chal('flipgrab');
          if (pa && tr.turns >= 3) this.chal('pipe540');
          if (gap && grabs.length) this.chal('gapgrab');
          if (gap && tr.turns >= 2) this.chal('gapspin');
          if (shifties) this.chal('shifty', shifties);
          if (gap && shifties) this.chal('gapshifty');
        }
        else if (perfect) this.bonus += PERFECT_PTS * this.mult; // A perfect pop with no trick still counts a little.
        if (perfect) this.chal('perfect');
        if (t > 0.8) this.lineHit();
        if (t > BIG_AIR && !pa && !heavy) { const big = Math.round(t * AIR_PTS * 2) * this.mult; this.bonus += big; this.pop('BIG AIR ' + t.toFixed(1) + 's', '+' + big, '#ff9d2f'); }
      }
      if (this.jumpQ > 0) this.jump(this.jumpQc); // Let go of Space just before touching down.
    },
    /* N points straight up from your skis: square to the snow under them on the ground, and on a wall of the halfpipe straight out of the
       wall. In the air you tip slowly along your flight, then match the landing you are coming down to. */
    standUp(dt) {
      const H = Math.hypot(this.v, this.vx) || 1, u = H > 1.5 ? this.vx / H : 0, v = H > 1.5 ? this.v / H : 1; let x = 0, d = 0, y = 1, speed = 26;
      const lean = (along, across) => { x = -along * u - across * v; d = -along * v + across * u; }; // How steep the snow is along your way, and across it to the right.
      if (this.pipeQ != null || (this.pipeAir && this.air)) { const t = this.pipeTilt, l = Math.hypot(1, SLOPE); x = -Math.sin(t); y = Math.cos(t) / l; d = Math.cos(t) * SLOPE / l; speed = 40; }
      else if (this.wallR) { const t = Math.sign(this.wallR.f.u) * 1.1 * Math.sin(Math.PI * Math.min(this.wallR.t / 0.85, 1)); x = -Math.sin(t); y = Math.cos(t); d = SLOPE * y; }
      else if (this.grind) { const f = this.grind; lean(clamp((railTop(f, this.d + 0.4) - railTop(f, this.d - 0.4)) / 0.8, -1, 1), 0); }
      else {
        const T = this.air ? this.tLand : 0, X = this.x + (this.vx + this.airBend) * T, D = this.d + this.v * T, at = (a, c) => this.ground(X + u * a + v * c, D + v * a - u * c);
        const c0 = (at(0, 0.3) - at(0, -0.3)) / 0.6, across = Math.abs(c0) > 1.2 ? 0 : clamp(c0, -0.6, 0.6); // (Beside a wall you stand up straight.)
        if (!this.air) lean(clamp(this.go ? this.sig : (at(0.5, 0) - at(-0.5, 0)), -1, 1), across);
        else if (T < 0.7) { lean(clamp((at(0.6, 0) - at(-0.6, 0)) / 1.2, -1, 0.6), across); speed = 7; }
        else { lean(clamp(Math.tan(Math.atan2(this.vy, Math.max(H, 4)) * 0.5), -0.55, 0.55), 0); speed = 5; }
      }
      const N = this.N, k = dt ? Math.min(1, dt * speed) : 1, l = Math.hypot(x, y, d); N.x += (x / l - N.x) * k; N.y += (y / l - N.y) * k; N.d += (d / l - N.d) * k;
      const m = Math.hypot(N.x, N.y, N.d) || 1; N.x /= m; N.y /= m; N.d /= m;
    },
    moveBits(dt) {
      for (const list of [this.parts, this.sparks]) {
        for (const p of list) {
          p.life -= dt; p.vy -= (list === this.parts ? 6 : 9) * dt; p.vx *= 1 - dt * 2.4; p.vd *= 1 - dt * 3; if (list === this.parts) p.vy *= 1 - dt * 2; // Powder is light: the air stops it, and it hangs behind you.
          p.x += p.vx * dt; p.y += p.vy * dt; p.d += p.vd * dt;
        }
      }
      this.parts = this.parts.filter((p) => p.life > 0).slice(-700);
      this.sparks = this.sparks.filter((p) => p.life > 0).slice(-120);
      for (const p of this.pops) p.life -= dt;
      if (this.note && (this.note.t += dt) > 2.2) this.note = null;
      this.pops = this.pops.filter((p) => p.life > 0);
      this.shake = Math.max(0, this.shake - dt * 1.5);

      // Camera: behind and above, swinging round with your direction.
      const head = Math.atan2(this.vx, this.v) * 0.6, k = Math.min(1, dt * 4);
      const CV = CAMS[this.camK || 0];
      this.camAir += ((this.air && !this.crash ? clamp(this.airT * 1.4, 0, 1) : 0) - this.camAir) * Math.min(1, dt * 3);
      this.lookDown += ((this.go ? 1 : 0) - this.lookDown) * Math.min(1, dt * 1.6); // At the gate you look out over the park, then down at the snow.
      const far = CV.back * (W > H ? 1 : 1.12) + 1.5 * this.camAir, tx = this.x - Math.sin(head) * far, td = this.d - Math.cos(head) * far, ty = Math.max(this.y, this.ground(tx, td)) + CV.up + 0.7 * this.camAir; // ground: stay above the roofs behind you too.
      if (!this.cam) this.cam = { x: tx, y: ty, d: td, h: head };
      const c = this.cam;
      const fell = clamp(this.y - (this.camY === null ? this.y : this.camY), -1, 1); this.camY = this.y;
      c.y += fell * (this.air ? 0.55 : 0.85); // It comes down a steep hill with you, and lets you rise in a jump.
      c.x += (tx - c.x) * k; c.d = td; c.y += (ty - c.y) * Math.min(1, dt * 6); c.h += (head - c.h) * k;
      // Leaning into a carve: the more edge and the faster you go, the deeper. In the air you straighten up.
      const lean = this.air || this.grind || !this.go ? 0 : this.edge * (0.5 + 0.75 * clamp((this.v - 8) / 24, 0, 1));
      this.lean += (lean - this.lean) * Math.min(1, dt * 8);
      // How low you are: deeper when you are fast, tucked in the air, and legs reaching down for the landing.
      const near = this.air ? clamp(1 - this.tLand / 0.45, 0, 1) : 0, up2 = this.air ? clamp(this.airT * 4, 0, 1) : 0;
      const tuck = !this.go ? (this.locker ? 0.04 : 0.45) : this.air ? 0.42 + 0.34 * this.tight - 0.3 * near : this.grind || this.wallR ? 0.42 : this.tucking ? 1 : this.braking ? 0.35
        : Math.min(1, 0.26 + 0.24 * clamp((this.v - 12) / 18, 0, 1) + (this.charging ? 0.5 * this.charge : 0) + 0.12 * Math.abs(this.edge));
      this.crouch += (tuck - this.crouch) * Math.min(1, dt * (this.air ? 9 : 5));
      // The legs are springs: a landing or the bottom of a kicker presses you down, a crest lets you up.
      this.susV += ((this.air ? 0 : clamp((this.gload - 1) * 55, -40, 90)) - this.sus * 170 - this.susV * 17) * dt; this.sus = clamp(this.sus + this.susV * dt, -0.35, 0.75);
      const B = this.body || (this.body = { roll: 0, air: 0, near: 0, tuck: 0, rail: 0, brake: 0, spin: 0 }), ease = (k, to, sp) => { B[k] += (to - B[k]) * Math.min(1, dt * sp); };
      ease('roll', (pick('ride').board ? 0.78 : 1) * (this.air || this.grind || !this.go || this.pipeQ != null ? 0 : clamp(Math.atan2(this.grip, G) * 0.74, -0.82, 0.82)), 10);
      ease('air', up2, 14); ease('near', near, 16); ease('tuck', this.tucking && !this.air ? 1 : !this.go || this.locker ? 0 : 0, 6);
      ease('rail', this.grind ? 1 : 0, 10); ease('brake', this.braking && !this.air ? 1 : 0, 8);
      ease('spin', this.air ? -clamp((this.spinRate || 0) / 5, -1, 1) : 0, 10);
      this.standUp(dt);
      { const k = Math.exp(-11 * dt); this.offS *= k; this.offF *= Math.exp(-7 * dt); }
      // Holding a grab, the hand goes to it; let go and it comes back.
      const grabbing = this.grabOn >= 0 && this.air && !this.grind && !this.crash;
      this.gk += ((grabbing ? 1 : 0) - this.gk) * Math.min(1, dt * (grabbing ? 10 : 12));
      // Riding backwards, the skier looks over a shoulder down the hill.
      const board = S && S.skier.board; // On a snowboard you look over your front shoulder (the other one when riding switch).
      this.look += ((board ? (this.sw ? 1.2 : -1.2) : this.sw && !this.air && !this.swapT ? 2.1 : 0) - this.look) * Math.min(1, dt * 6);
    },

    /* ----- Drawing ----- */
    draw() {
      if (T && !S && !failed) initScene();
      if (!S) { this.drawLoading(!failed ? 'LOADING 3D...' : T ? 'SORRY, YOUR BROWSER' : '3D DIDN\'T LOAD', !failed ? '' : T ? 'CAN\'T SHOW 3D GAMES' : 'CHECK YOUR CONNECTION'); return; }
      if (!this.cam) this.moveBits(0);
      this.sync();
      ctx.save();
      if (this.shake > 0) ctx.translate(rand(-1, 1) * this.shake * 8, rand(-1, 1) * this.shake * 6);
      ctx.drawImage(glCanvas, -6, -6, W + 12, H + 12);
      ctx.restore();
      this.drawHud();
    },
    drawLoading(a, b) {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#5f92d4'); g.addColorStop(1, '#e2ecf5');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ffffff'; ctx.font = font(12); ctx.textAlign = 'center';
      ctx.fillText(a, W / 2, H / 2); if (b) ctx.fillText(b, W / 2, H / 2 + 24);
      ctx.textAlign = 'left';
    },

    // Copy the game into the 3D scene, then render it.
    sync() {
      const s = S, scene = s.scene, cam = s.camera;
      // Match the game screen's size, but stay under about a million pixels so phones keep up.
      // A phone that can't keep up (under about 38 frames a second for 3 seconds) gets a lighter picture.
      const now = (document.timeline && document.timeline.currentTime) || performance.now(), fdt = Math.min(0.1, (now - (s.last || now)) / 1000); s.last = now;
      if (fdt > 0 && this.go) { s.watch += fdt; s.lag = s.lag * 0.97 + fdt * 0.03; if (s.watch > 3 && s.lag > 1 / 38 && s.q > -1) { setQuality(s.q - 1); if (Arcade.gfx) Arcade.gfx.keep('ski', s.q); } }
      const cw = ctx.canvas.width, chh = ctx.canvas.height, k = Math.min(1, Math.sqrt(s.pixels / (cw * chh)));
      const rw = Math.round(cw * k), rh = Math.round(chh * k);
      if (glCanvas.width !== rw || glCanvas.height !== rh) s.renderer.setSize(rw, rh, false);

      // Light and sky for this time of day.
      const tod = ((((this.d + CYCLE * 0.05) % CYCLE) + CYCLE) % CYCLE) / CYCLE;
      let i = 0; while (SKY[i + 1].at <= tod) i++;
      const A = SKY[i], B = SKY[i + 1], f0 = (tod - A.at) / (B.at - A.at), f = f0 * f0 * (3 - 2 * f0);
      const col = (key, out) => out.set(A[key]).lerp(new T.Color(B[key]), f), num = (key) => A[key] + (B[key] - A[key]) * f;
      const night = num('night'), elev = num('elev'), az = num('az'), u = s.skyMat.uniforms;
      col('fog', scene.fog.color); col('top', u.top.value); col('hor', u.hor.value);
      col('sun', u.sunCol.value); u.size.value = night > 0.5 ? 0.45 : 1;
      col('cl', u.cloudCol.value); u.cover.value = num('cov'); u.time.value = this.t + this.d * 0.05;
      if (night > 0.5) u.sunCol.value.multiplyScalar(0.5);
      const sd = u.sunDir.value.set(Math.sin(az), Math.sin(elev), -Math.cos(az) * Math.cos(elev)).normalize();
      col('sun', s.sun.color); s.sun.intensity = num('sunI');
      col('hs', s.hemi.color); col('hg', s.hemi.groundColor); s.hemi.intensity = num('hI');
      s.renderer.toneMappingExposure = num('exp');
      s.stars.material.opacity = night; s.auroraMat.uniforms.night.value = night; s.auroraMat.uniforms.time.value = this.t;
      s.lamp.intensity = Math.max(0, night - 0.4) * 25;
      s.sparkle.value = s.q > 0 ? 1 - night * 0.7 : 0;
      if (s.shiny) for (const m of s.shiny) if (m) m.envMapIntensity = 1 - night * 0.8;
      // The gate at the top: built at the start of a run, gone once it is far behind.
      if (!s.start && this.d < 120) { s.start = startMesh(); scene.add(s.start); }
      else if (s.start && this.d > 120) { dropMesh(s.start); s.start = null; }
      // Give every new chunk a terrain tile.
      for (const t of s.tiles) if (t.chunk && !this.chunks.includes(t.chunk)) { t.chunk = null; t.visible = false; }
      for (const ch of this.chunks) {
        if (s.tiles.some((t) => t.chunk === ch)) continue;
        const t = s.tiles.find((q) => !q.chunk); if (t) fillTile(t, ch);
      }
      // Trees, rocks and kickers only change when the chunks do.
      const key = this.chunks.map((c) => c.d0).join(',') + (s.q < 0 ? '|thin' : '') + (this.crash && this.cam ? '|' + Math.floor(Math.min(this.crash.t, 2) * 6) : ''); // After a crash, trees in front of the camera step aside.
      if (key !== s.built) {
        s.built = key;
        const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), sc = new T.Vector3();
        let n = 0, r = 0, f = 0, sd2 = 0;
        const C = this.crash && this.cam, vx = C ? this.x - C.x : 0, vd = C ? this.d - C.d : 0, vv = vx * vx + vd * vd || 1;
        const hides = (o) => { if (!C) return false; const t = clamp(((o.x - C.x) * vx + (o.d - C.d) * vd) / vv, 0, 1); return t < 0.97 && Math.hypot(o.x - C.x - vx * t, o.d - C.d - vd * t) < 1 + 1.5 * o.s; };
        for (const ch of this.chunks) {
          // At the extra-low quality only one forest tree in four is drawn beyond about 150 m. They are all drawn again
          // (this runs each time a new stretch comes into view) well before you can reach them.
          const thin = s.q < 0 && ch.d0 - this.d > 150;
          let skip = 0;
          for (const o of ch.forest) { if (f >= 7000) break; if ((thin && skip++ % 4) || hides(o)) continue; q.setFromEuler(e.set(0, o.r, 0)); p.set(o.x, o.y - 0.2, -o.d); sc.set(o.s, o.s * o.h, o.s); m.compose(p, q, sc); s.forest.setMatrixAt(f++, m); if (s.q > 1 && sd2 < 1500 && ch.d0 < this.d + 130 && Math.abs(o.x - center(o.d)) < 62) s.shade.setMatrixAt(sd2++, m); }
          for (const o of ch.trees) { if (n >= 1200) break; if (hides(o)) continue; q.setFromEuler(e.set(0, o.r, 0)); p.set(o.x, o.y - 0.15, -o.d); sc.set(o.s, o.s * o.h, o.s); s.trees.setMatrixAt(n++, m.compose(p, q, sc)); }
          for (const o of ch.rocks) { if (r >= 400) break; q.setFromEuler(e.set(0, o.r, 0)); p.set(o.x, o.y - 0.1, -o.d); sc.set(o.s, o.s, o.s); s.rocks.setMatrixAt(r++, m.compose(p, q, sc)); }
        }
        let fl = 0;
        const flagCol = [new T.Color('#ff6a2c'), new T.Color('#2fb5ff')];
        for (const ch of this.chunks) for (const o of ch.flags) { if (fl >= 200) break; p.set(o.x, o.y - 0.1, -o.d); s.flags.setMatrixAt(fl, m.compose(p, q.identity(), sc.set(1, 1, 1))); s.flags.setColorAt(fl++, flagCol[o.c]); }
        s.flags.count = fl; s.flags.instanceMatrix.needsUpdate = true; if (s.flags.instanceColor) s.flags.instanceColor.needsUpdate = true;
        this.buildEdges(s);
        let sm = 0;
        for (const ch of this.chunks) for (const o of ch.snowmen) { if (sm >= 40) break; q.setFromEuler(e.set(0, o.r, 0)); p.set(o.x, o.y - 0.1, -o.d); s.snowmen.setMatrixAt(sm++, m.compose(p, q, sc.set(1, 1, 1))); }
        s.snowmen.count = sm; s.snowmen.instanceMatrix.needsUpdate = true;
        s.shade.count = sd2; s.shade.instanceMatrix.needsUpdate = true;
        s.trees.count = n; s.rocks.count = r; s.forest.count = f; s.trees.instanceMatrix.needsUpdate = s.rocks.instanceMatrix.needsUpdate = s.forest.instanceMatrix.needsUpdate = true;
        const all = this.chunks.flatMap((c) => c.feats);
        s.feats = s.feats.filter((mesh) => { if (all.includes(mesh.feat)) return true; dropMesh(mesh); return false; });
        for (const f of all) if (!s.feats.some((mesh) => mesh.feat === f)) { const mesh = featMesh(f); scene.add(mesh); s.feats.push(mesh); }
      }
      // Coins spin and bob.
      {
        const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), one = new T.Vector3(1, 1, 1);
        let n = 0;
        for (const ch of this.chunks) for (const c of ch.coins) {
          if (c.got || n >= 400) continue;
          q.setFromEuler(e.set(0, this.t * 3 + c.d * 0.2, 0)); p.set(c.x, c.y + Math.sin(this.t * 3 + c.d) * 0.1, -c.d);
          s.coins.setMatrixAt(n++, m.compose(p, q, one));
        }
        s.coins.count = n; s.coins.instanceMatrix.needsUpdate = true;
      }

      // Chairs going round the chairlift, lamps that light up at night, and the DJ booth's lights.
      this.moveLift(s);
      s.lampMat.color.set('#6a6658').lerp(LAMP_ON, clamp(night * 1.3 - 0.2, 0, 1));
      s.glow.material.opacity = clamp(night * 1.3 - 0.3, 0, 0.8);
      const beat = 0.6 + 0.6 * Math.max(0, Math.sin(this.t * 8.4)), beat2 = 0.6 + 0.6 * Math.max(0, Math.sin(this.t * 8.4 + 3.1));
      s.boothGlow.emissiveIntensity = beat; s.boothGlow2.emissiveIntensity = beat2;
      // The village: windows light up in the evening, the lights on the eaves twinkle, and the chimneys smoke.
      s.winMat.emissiveIntensity = 0.1 + clamp(night * 1.3 - 0.1, 0, 1) * 1.6;
      s.bulbMat.opacity = 0.45 + 0.55 * clamp(night * 1.5, 0, 1) * (0.75 + 0.25 * Math.sin(this.t * 3));
      {
        const P = s.smoke.geometry.attributes.position.array;
        let n = 0;
        for (const ch of this.chunks) for (const f of ch.feats) if (f.chims) for (const c of f.chims) for (let i = 0; i < 8 && n < P.length; i++) {
          const q = (((this.t * 0.22 + i / 8 + c.a * 0.13) % 1) + 1) % 1;
          P[n++] = c.x + Math.sin(this.t * 0.8 + i * 1.7 + c.a) * 0.3 * (1 + q * 3) + q * 2.5;
          P[n++] = c.top + 0.3 + q * 6;
          P[n++] = -(c.d + q * 1.5);
        }
        s.smoke.geometry.setDrawRange(0, n / 3); s.smoke.geometry.attributes.position.needsUpdate = true;
      }
      // Fans cheering (jumping higher while you are in the air), and the speakers.
      {
        const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), one = new T.Vector3(1, 1, 1), col = new T.Color();
        let n = 0, sp = 0;
        const hype = this.air && inPark(this.d) ? 1 : 0.35;
        for (const ch of this.chunks) {
          for (const c of ch.crowd || []) {
            if (n >= MAX_FANS) break;
            if (c.rink) { // Skaters going round the rink, leaning into the turn.
              const r = c.rink, a = r.a + this.t * r.sp;
              q.setFromEuler(e.set(0, -a * Math.sign(r.sp), 0.18 * Math.sign(r.sp)));
              p.set(r.x + Math.cos(a) * r.r, c.y + 0.65, -(r.d + Math.sin(a) * r.r * 1.15));
            } else {
              const hop = Math.max(0, Math.sin(this.t * 7 + c.ph)) * 0.35 * hype;
              q.setFromEuler(e.set(0, Math.sign(c.x - center(c.d)) > 0 ? -Math.PI / 2 : Math.PI / 2, 0));
              p.set(c.x, c.y + 0.65 + hop, -c.d);
            } s.crowdBody.setMatrixAt(n, m.compose(p, q, one)); s.crowdBody.setColorAt(n, col.set(CROWD[c.c]));
            p.y += 0.68; s.crowdHead.setMatrixAt(n, m.compose(p, q, one)); n++;
          }
          for (const o of ch.speakers || []) {
            if (sp >= 40) break;
            q.setFromEuler(e.set(0, o.side > 0 ? Math.PI / 2 : -Math.PI / 2, 0));
            p.set(o.x, o.y, -o.d); s.speakers.setMatrixAt(sp++, m.compose(p, q, one));
          }
        }
        s.crowdBody.count = s.crowdHead.count = n; s.speakers.count = sp;
        s.crowdBody.instanceMatrix.needsUpdate = s.crowdHead.instanceMatrix.needsUpdate = s.speakers.instanceMatrix.needsUpdate = true;
        if (s.crowdBody.instanceColor) s.crowdBody.instanceColor.needsUpdate = true;
      }
      // The skier.
      const sk = s.skier, heading = Math.atan2(this.vx, this.v), Bd = this.body;
      if (this.crash) { if (!s.rag || s.rag.of !== this.crash) s.rag = new Ragdoll(this, sk, this.crash); s.rag.run(this); }
      else {
        s.rag = null;
        // Facing: your heading, plus the spin, plus half a turn when riding backwards. A switch-up on a rail turns you round with a hop.
        const swap = this.swapT / SWAP_T, skid = Bd.brake * this.skidS, roll = Bd.roll + skid * 0.42, N = this.N, wall = this.pipeQ != null || (this.pipeAir && this.air);
        // Up is N, and forward is the way you move, flat along the snow (up and down the walls of the halfpipe).
        const nn = vA.set(N.x, N.y, -N.d).clone(), ff = vB.set(this.vx, wall ? this.vy : 0, -Math.max(this.v, 0.3)); ff.addScaledVector(nn, -ff.dot(nn)).normalize();
        const xx = ff.clone().cross(nn); mA.makeBasis(xx, nn, ff.clone().negate()); sk.root.quaternion.setFromRotationMatrix(mA);
        sk.root.position.set(this.x, this.y, -this.d).addScaledVector(nn, Math.sin(swap * Math.PI) * 0.35);
        // The trick: round the tilted axis through your middle, then round your own.
        const ct = Math.cos(this.tilt), st = Math.sin(this.tilt);
        sk.flip.position.y = 0.85; sk.turn.position.y = -0.85;
        sk.flip.quaternion.setFromAxisAngle(vC.set(-Math.sign(this.flip) * st, -Math.sign(this.wS || 1) * ct, 0), Math.abs(this.flip));
        sk.turn.rotation.set(0, -this.spin - this.offS - (this.sw ? Math.PI : 0) + swap * Math.PI - (this.grind && this.grindSide ? Math.PI / 2 : 0) + this.tw * 0.3 - skid * 0.75, 0);
        sk.lean.rotation.set(this.offF * (this.sw ? 0.5 : -0.5), 0, (this.sw ? 1 : -1) * roll);
        sk.body.rotation.y = sk.board ? Math.PI / 2 : 0;
        // For the feet: how deep any point of the body is under the snow (see fitFeet()).
        sk.root.updateMatrixWorld(true);
        const M = sk.body.matrixWorld, near = [], up = nn.clone().transformDirection(mB.copy(M).invert()), out = V3(up.x, up.y, up.z), hop = this.wallR ? null : near;
        if (hop) for (const ch of this.chunks) for (const f of ch.feats) if (f.len && f.d < this.d + 2.5 && f.d + f.len > this.d - 2.5) near.push(f);
        const snow = hop && !(this.air && this.tLand > 0.5 && this.airT > 0.5) ? (q) => { const w = vC.set(q.x, q.y, q.z).applyMatrix4(M); return this.under(w.x, w.y, -w.z, near); } : null;
        const wob = Bd.rail * Math.sin(this.t * 7) * 0.5 + (1 - Bd.air) * Math.sin(this.t * 2.3) * 0.12 + Bd.air * 0.25 * Math.sin(this.t * 4.1);
        s.joints = poseSkier(sk, { c: this.crouch + this.sus, roll: this.sw ? -roll : roll, air: Bd.air, tight: this.air ? this.tight : 0, spin: Bd.spin, reach: Bd.near, rail: Bd.rail, sway: wob, brake: Bd.brake, tuck: Bd.tuck,
          look: this.look, snow, out, tw: this.tw - skid * 0.45, sw: this.sw, grab: this.gk > 0.01 ? { pose: (sk.board ? BOARD_POSES : GRAB_POSES)[this.grabI], side: this.grabSide, k: this.gk } : null });
      }
      const gy = this.ground(this.x, this.d);
      s.blob.position.set(this.x, gy + 0.04, -this.d);
      s.blob.material.opacity = this.y - gy > 0.4 ? (0.3 / (1 + (this.y - gy) * 0.4)) * (1 - night * 0.4) : 0; // Helps judge a landing.

      // Ski tracks. A gap in the trail (a jump) squeezes the ribbon to nothing.
      s.tracks.forEach((m, side) => {
        const P = m.geometry.attributes.position.array, off = side ? 0.13 : -0.13;
        let last = { x: this.x, d: this.d, y: this.y, h: 0 };
        for (let j = 0; j < TRACK; j++) {
          const p = this.trail[j], q = p || last, hw = p ? 0.045 : 0; last = q;
          const cx = q.x + Math.cos(q.h) * off, cd = q.d - Math.sin(q.h) * off, y = q.y + 0.035;
          P.set([cx - hw, y, -cd, cx + hw, y, -cd], j * 6);
        }
        m.geometry.attributes.position.needsUpdate = true;
      });

      // Snow spray, coin sparkles and falling snow.
      const fill = (pts, list) => {
        const P = pts.geometry.attributes.position.array; let n = 0;
        for (const p of list) { P[n++] = p.x; P[n++] = p.y; P[n++] = -p.d; }
        pts.geometry.setDrawRange(0, n / 3); pts.geometry.attributes.position.needsUpdate = true;
      };
      fill(s.sparks, this.sparks);
      {
        const g = s.spray.geometry, P = g.attributes.position.array, Z = g.attributes.aSize.array, A = g.attributes.aAlpha.array;
        let n = 0;
        for (const p of this.parts) {
          if (n >= Z.length) break;
          const k = clamp(p.life / p.max, 0, 1);
          P[n * 3] = p.x; P[n * 3 + 1] = p.y; P[n * 3 + 2] = -p.d;
          Z[n] = (p.sz || 0.35) * (1 + (1 - k) * (p.grow || 1.2)); A[n] = (p.a || 0.85) * Math.min(1, k * 2.2); n++;
        }
        g.setDrawRange(0, n);
        g.attributes.position.needsUpdate = g.attributes.aSize.needsUpdate = g.attributes.aAlpha.needsUpdate = true;
        s.spray.material.uniforms.scale.value = s.renderer.domElement.height / (2 * Math.tan((cam.fov * Math.PI) / 360));
        s.spray.material.uniforms.tint.value.copy(s.hemi.color).multiplyScalar(0.62 * s.hemi.intensity).add(TMP_C.copy(s.sun.color).multiplyScalar(0.16 * s.sun.intensity));
        const t = s.spray.material.uniforms.tint.value; t.setRGB(Math.min(1, t.r), Math.min(1, t.g), Math.min(1, t.b));
      }
      {
        // Each flake has a fixed spot in a 70 m box that moves with you; the box scrolls as you ski through it.
        const P = s.flakes.geometry.attributes.position.array, c = this.cam, n = P.length / 3;
        for (let j = 0; j < n; j++) {
          const fall = (this.fallT * (1.2 + hash(j, 4)) + hash(j, 5) * 30) % 30;
          const ahead = (((hash(j, 3) * 70 - this.d - this.t * 2) % 70) + 70) % 70;
          P[j * 3] = c.x + (hash(j, 1) * 60) - 30 + Math.sin(this.t * 0.7 + j) * 0.6;
          P[j * 3 + 1] = c.y + hash(j, 2) * 30 + 7 - fall - ahead * SLOPE;
          P[j * 3 + 2] = -(c.d + ahead - 4);
        }
        s.flakes.geometry.attributes.position.needsUpdate = true;
        s.flakes.material.opacity = 0.8 - night * 0.3;
        s.flakes.material.size = 0.12;
      }

      // Camera, the sun's shadow box, and things that follow the camera.
      const c = this.cam;
      cam.position.set(c.x, c.y, -c.d);
      const lookD = this.d + Math.cos(c.h) * 26, lookX = this.x + Math.sin(c.h) * 26;
      // Look down at the snow ahead when it drops away steeply.
      const lookG = this.ground(lookX, lookD) + 2;
      // At the gate you stand a bit under the middle of the picture.
      const lookJ = c.y - Math.tan(Math.atan((c.y - this.y - 0.9) / Math.max(1, this.d - c.d)) - 0.15) * (lookD - c.d);
      cam.lookAt(lookX, lookJ + (this.y + clamp(lookG - this.y, -16, W > H ? -5.1 : -4.4) - lookJ) * this.lookDown, -lookD);
      cam.rotateZ(-this.lean * 0.05);
      cam.aspect = W / H; cam.fov = (W > H ? 50 : 64) + CAMS[this.camK || 0].fov + clamp(this.v - 14, 0, 30) * 0.3;
      if (this.locker) {
        // In the locker the camera swings round in front of you, and the picture slides over to make room for the list.
        const a = Math.sin(this.locker.t * 0.45) * 0.7, r = W > H ? 3.8 : 5.6;
        cam.position.set(this.x + Math.sin(a) * r, this.y + 1.25, -(this.d + Math.cos(a) * r));
        cam.lookAt(this.x, this.y + (W > H ? 0.85 : 0.75), -this.d); cam.fov = 42;
        const rw = s.renderer.domElement.width, rh = s.renderer.domElement.height;
        cam.setViewOffset(rw, rh, W > H ? rw * 0.25 : 0, W > H ? 0 : rh * 0.22, rw, rh);
      } else if (cam.view && cam.view.enabled) cam.clearViewOffset();
      cam.updateProjectionMatrix();
      const ax = center(this.d + s.shadeAhead), ay = height(ax, this.d + s.shadeAhead); // The area with shadows lies ahead of you.
      s.sun.position.set(ax + sd.x * 150, ay + sd.y * 150, -this.d - s.shadeAhead + sd.z * 150);
      s.sun.target.position.set(ax, ay, -this.d - s.shadeAhead);
      s.lamp.position.set(this.x, this.y + 1.8, -this.d + 0.5);
      s.lamp.target.position.set(this.x + Math.sin(heading) * 20, this.y - 4, -this.d - 20);
      s.sky.position.copy(cam.position); s.stars.position.copy(cam.position); s.aurora.position.copy(cam.position);
      const pd = this.d + 470, pc = center(pd); s.peaks.position.set(pc, height(pc, pd) - 60, -pd);
      s.ranges.forEach((r, i) => {
        r.position.set(pc, height(pc, pd) - 60 - i * 40, -(this.d + 800 + i * 330));
        r.material.color.copy(scene.fog.color).lerp(u.top.value, 0.22 - i * 0.12).multiplyScalar(0.9 + i * 0.07);
      });
      s.renderer.render(scene, cam);
    },

    // The fence, light towers and chairlift towers and cables only change when the chunks do.
    buildEdges(s) {
      const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), p = new T.Vector3(), sc = new T.Vector3(), one = new T.Vector3(1, 1, 1);
      let np = 0, nn = 0, nl = 0, nt = 0, nc = 0;
      const pts = [], towers = [];
      for (const ch of this.chunks) {
        for (const f of ch.fence) {
          if (np >= 500) break;
          p.set(f.x, f.y, -f.d); s.fencePosts.setMatrixAt(np++, m.compose(p, q.identity(), one));
          // A net panel from this post to the next one down the hill.
          const d2 = f.d + 4, x2 = center(d2) + f.s * FENCE, y2 = height(x2, d2);
          if (!inPark(d2)) continue;
          const dx = x2 - f.x, dy = y2 - f.y, len = Math.hypot(dx, dy, 4);
          p.set((f.x + x2) / 2, (f.y + y2) / 2, -(f.d + 2));
          q.setFromEuler(e.set(Math.atan2(dy, Math.hypot(dx, 4)), Math.atan2(-dx, 4), 0));
          s.fenceNet.setMatrixAt(nn++, m.compose(p, q, sc.set(1, 1, len)));
        }
        for (const l of ch.lights) {
          if (nl >= 40) break;
          q.setFromEuler(e.set(0, 0, 0)); p.set(l.x, l.y, -l.d); s.lightPoles.setMatrixAt(nl, m.compose(p, q, one));
          p.set(l.x - l.s * 0.3, l.y + 9.7, -l.d); s.lamps.setMatrixAt(nl, m.compose(p, q, one));
          pts.push(l.x - l.s * 0.6, l.y + 9.6, -l.d); nl++;
        }
        for (const t of ch.towers) towers.push(t);
      }
      for (const t of towers) { if (nt >= 20) break; p.set(t.x, t.y, -t.d); s.towers.setMatrixAt(nt++, m.compose(p, q.identity(), one)); }
      // Cables from tower to tower, on both sides of each tower.
      this.lift = [];
      for (let i = 0; i + 1 < towers.length && nc < 38; i++) {
        const a = towers[i], b = towers[i + 1];
        for (const side of [-1, 1]) {
          const ax = a.x + side * 1.8, bx = b.x + side * 1.8, ay = a.y + 11.8, by = b.y + 11.8;
          const len = Math.hypot(bx - ax, by - ay, b.d - a.d);
          p.set((ax + bx) / 2, (ay + by) / 2, -(a.d + b.d) / 2);
          q.setFromEuler(e.set(Math.atan2(by - ay, Math.hypot(bx - ax, b.d - a.d)), Math.atan2(-(bx - ax), b.d - a.d), 0));
          s.cables.setMatrixAt(nc++, m.compose(p, q, sc.set(1, 1, len)));
          this.lift.push({ ax, ay, ad: a.d, bx, by, bd: b.d, side });
        }
      }
      s.fencePosts.count = np; s.fenceNet.count = nn; s.lightPoles.count = s.lamps.count = nl; s.towers.count = nt; s.cables.count = nc;
      for (const o of [s.fencePosts, s.fenceNet, s.lightPoles, s.lamps, s.towers, s.cables]) o.instanceMatrix.needsUpdate = true;
      const G2 = s.glow.geometry, P = G2.attributes.position.array;
      P.fill(0); P.set(pts.slice(0, P.length)); G2.setDrawRange(0, pts.length / 3); G2.attributes.position.needsUpdate = true;
    },
    // Chairs ride up one cable (towards the top of the mountain) and down the other.
    moveLift(s) {
      const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), one = new T.Vector3(1, 1, 1);
      let n = 0;
      for (const c of this.lift || []) {
        const span = c.bd - c.ad, gap = span / 4;
        for (let k = 0; k < 4 && n < 120; k++) {
          const off = ((((k * gap + c.side * this.t * 3) % span) + span) % span) / span;
          const sag = Math.sin(Math.PI * off) * 0.8;
          p.set(c.ax + (c.bx - c.ax) * off, c.ay + (c.by - c.ay) * off - sag, -(c.ad + span * off));
          q.setFromEuler(e.set(0, c.side > 0 ? Math.PI : 0, Math.sin(this.t * 1.3 + k + c.ad) * 0.04));
          s.chairs.setMatrixAt(n++, m.compose(p, q, one));
        }
      }
      s.chairs.count = n; s.chairs.instanceMatrix.needsUpdate = true;
    },

    // The start gate (lights, countdown and the OUTFIT button), or the locker.
    drawGate(text) {
      const U = this.gateLayout(), box = (r, fill, line, rad = 8) => {
        ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(r.x, r.y, r.w, r.h, rad); else ctx.rect(r.x, r.y, r.w, r.h); ctx.fillStyle = fill; ctx.fill();
        if (line) { ctx.strokeStyle = line; ctx.lineWidth = 2; ctx.stroke(); }
      };
      if (!this.locker) {
        // Three lights go red one by one, then the gate opens.
        const n = 3 - Math.ceil(this.gateT), cy = H * (W > H ? 0.11 : 0.14);
        box({ x: W / 2 - 62, y: cy - 20, w: 124, h: 40 }, 'rgba(14,18,36,0.75)', null, 12);
        for (let i = 0; i < 3; i++) {
          ctx.beginPath(); ctx.arc(W / 2 - 38 + i * 38, cy, 12, 0, 7);
          ctx.fillStyle = i < n ? '#ff3b4a' : 'rgba(255,255,255,0.15)'; ctx.fill();
        }
        const ty = H * (W > H ? 0.36 : 0.39); // Under the banner on the gate.
        text('READY?', W / 2, ty, 14, '#ffffff', 'center');
        text(coarse ? 'TAP OR SWIPE UP TO DROP IN' : 'SPACE TO DROP IN', W / 2, ty + 24, 8, '#ffd75e', 'center');
        const b = U.outfit, pulse = 0.5 + 0.5 * Math.sin(this.gateT * 6);
        box(b, 'rgba(14,18,36,0.8)', 'rgba(127,227,255,' + (0.55 + 0.45 * pulse) + ')');
        text(coarse ? 'OUTFIT' : 'OUTFIT  [O]', b.x + b.w / 2, b.y + 11, 10, '#7fe3ff', 'center');
        return;
      }
      const L = this.locker, P = U.panel, best = bestScore();
      box(P, 'rgba(14,18,36,0.86)', 'rgba(127,227,255,0.6)', 12);
      text('LOCKER', P.x + 14, P.y + 12, 14, '#ffffff', 'left');
      text('BEST ' + best.toLocaleString('en-US'), P.x + P.w - 14, P.y + 16, 7, '#ffd75e', 'right');
      U.rows.forEach((r, i) => {
        const [slot, lbl] = SLOTS[i], label = slot === 'skis' && pick('ride', L.o).board ? 'BOARD' : lbl, list = OUTFIT[slot], k = clamp(L.o[slot] | 0, 0, list.length - 1), it = list[k], ok = unlocked(it), sel = L.row === i;
        if (sel) box(r, 'rgba(255,255,255,0.08)', coarse ? null : 'rgba(255,215,94,0.7)', 6);
        const cy = r.y + r.h / 2, mid = r.x + r.w * 0.3, nx = (mid + r.x + r.w) / 2;
        text(label, r.x + 8, cy - 4, 7, '#9aa8cc', 'left');
        text('<', mid + 8, cy - 5, 10, '#7fe3ff', 'left'); text('>', r.x + r.w - 8, cy - 5, 10, '#7fe3ff', 'right');
        text(it.name, nx, ok ? cy - 5 : cy - 9, 8, ok ? '#ffffff' : '#7b8299', 'center');
        if (!ok) text('BEST ' + it.at.toLocaleString('en-US') + ' TO UNLOCK', nx, cy + 4, 5, '#ff8a9e', 'center');
        text((k + 1) + '/' + list.length, nx, cy + (ok ? 7 : 11), 5, '#5e6788', 'center');
      });
      const rnd = U.random, done = U.done, onBtns = L.row === SLOTS.length && !coarse;
      box(rnd, 'rgba(127,227,255,0.12)', onBtns ? 'rgba(255,215,94,0.7)' : 'rgba(127,227,255,0.5)', 6);
      text(coarse ? 'RANDOM' : 'RANDOM [R]', rnd.x + rnd.w / 2, rnd.y + 11, 8, '#7fe3ff', 'center');
      box(done, '#ffd75e', null, 6);
      text('DONE', done.x + done.w / 2, done.y + 10, 10, '#1b2140', 'center');
      if (!coarse) text('UP/DOWN PICK  LEFT/RIGHT CHANGE  SPACE DONE', P.x + P.w / 2, P.y + P.h - 12, 5, '#c9d2ea', 'center');
    },
    drawHud() {
      ctx.textBaseline = 'top';
      const text = (str, x, y, size, color, align) => {
        ctx.font = font(size); ctx.textAlign = align;
        if (color !== '#1b2140') { ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2.4, size * 0.24); ctx.strokeStyle = 'rgba(14,22,44,0.5)'; ctx.strokeText(str, x, y + 0.5); } // A dark edge, to read on white snow.
        ctx.fillStyle = color; ctx.fillText(str, x, y);
      };
      // The same in the middle, made smaller if it is too wide.
      const fit = (str, x, y, size, color) => { ctx.font = font(size); const w = ctx.measureText(str).width, max = Math.min(W - 24, 2 * Math.min(x, W - x) - (this.showGrabBtn() ? 150 : 120)); text(str, x, y, w > max ? Math.max(6, size * max / w) : size, color, 'center'); };
      if (!this.go) { this.drawGate(text); ctx.textBaseline = 'alphabetic'; return; }
      // Score and coins top left, the trick multiplier top right, speed big at the bottom.
      text('SCORE', 14, 12, 7, '#f4f6fb', 'left');
      text(this.score.toLocaleString('en-US'), 14, 24, 16, '#ffffff', 'left');
      const g = ctx.createRadialGradient(19, 52, 1, 22, 55, 7);
      g.addColorStop(0, '#fff3a8'); g.addColorStop(0.6, '#ffc531'); g.addColorStop(1, '#b97a0c');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(21, 55, 7, 0, 7); ctx.fill();
      text(String(this.coins), 33, 51, 9, '#ffd75e', 'left');
      text('x' + this.mult, W - 14, 14, 16, this.mult > 1 ? '#ffd75e' : '#ffffff', 'right');
      if (this.mult > 1) { ctx.fillStyle = 'rgba(255,215,94,0.9)'; ctx.fillRect(W - 14 - 46 * (this.multT / 7), 36, 46 * (this.multT / 7), 3); }
      if (this.sw && !this.crash) text('SWITCH', W - 14, 46, 8, '#7fe3ff', 'right');
      if (this.line >= 2 && !this.crash) text('LINE x' + this.line, W - 14, 60, 8, '#ffd75e', 'right');
      // The park challenge of this section, and how far along it you are.
      const c = this.sec;
      if (c && !this.crash) {
        const prog = c.done ? 'DONE!' : c.need > 1 ? (c.kind === 'grindT' ? c.got.toFixed(1) + '/' + c.need + 's' : c.got + '/' + c.need) : '';
        text('CHALLENGE', 14, 72, 6, c.done ? '#ffd75e' : '#7fe3ff', 'left');
        ctx.font = font(7); const maxW = W - 120, words = c.text + (prog ? '  ' + prog : '');
        text(ctx.measureText(words).width > maxW ? c.text : words, 14, 83, 7, c.done ? '#ffd75e' : '#ffffff', 'left');
        if (prog && ctx.measureText(words).width > maxW) text(prog, 14, 94, 7, c.done ? '#ffd75e' : '#ffffff', 'left');
      }
      // Charging a jump: a bar that fills up. Let go right at the lip of a kicker for a perfect pop.
      if (this.charging && !this.air && !this.grind && !this.crash) {
        const bw = 96, bx = W / 2 - bw / 2, by = H - 22, full = this.charge >= 1;
        const k = this.kickerAt(this.x, this.d), lip = k && LIP_TYPES.includes(k.type);
        ctx.fillStyle = 'rgba(14,18,36,0.6)'; ctx.fillRect(bx - 2, by - 2, bw + 4, 10);
        ctx.fillStyle = this.charge >= PERFECT_C ? (full && Math.sin(this.t * 20) > 0 ? '#ffffff' : '#7fe3ff') : '#ffd75e';
        ctx.fillRect(bx, by, bw * this.charge, 6);
        ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(bx + bw * PERFECT_C, by - 2, 2, 10);
        text(lip ? 'LET GO AT THE LIP!' : 'POP', W / 2, by - 16, lip ? 9 : 8, lip ? '#7fe3ff' : '#ffffff', 'center');
      }
      if (this.showGrabBtn()) {
        // The GRAB button on a phone: hold it in the air.
        const b = this.grabBtn(), on = this.grabBy === 'touch', live = this.air && !this.grind;
        ctx.globalAlpha = live || on ? 1 : 0.55;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7);
        ctx.fillStyle = on ? 'rgba(255,215,94,0.85)' : 'rgba(14,18,36,0.5)'; ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = on ? '#ffffff' : live ? '#ffd75e' : 'rgba(255,255,255,0.6)'; ctx.stroke();
        ctx.textBaseline = 'middle'; text('GRAB', b.x, b.y - 4, 8, on ? '#1b2140' : '#ffffff', 'center'); text('TAP: SHIFTY', b.x, b.y + 9, 5, on ? '#1b2140' : '#c9d2ea', 'center'); ctx.textBaseline = 'top';
        // The camera button: a little camera.
        const cb = this.camBtn();
        ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.arc(cb.x, cb.y, cb.r, 0, 7); ctx.fillStyle = 'rgba(14,18,36,0.5)'; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.fillRect(cb.x - 8, cb.y - 4, 12, 9); ctx.beginPath(); ctx.moveTo(cb.x + 4, cb.y); ctx.lineTo(cb.x + 9, cb.y - 4); ctx.lineTo(cb.x + 9, cb.y + 5); ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (this.camMsg > 0 && !this.crash) {
        ctx.globalAlpha = clamp(this.camMsg * 2, 0, 1);
        text('CAMERA: ' + CAMS[this.camK].name, W / 2, H * 0.24, 9, '#ffffff', 'center');
        ctx.globalAlpha = 1;
      }
      const kmh = Math.hypot(this.v, this.vx, this.vy) * 3.6;
      text(String(Math.round(kmh)), 14, H - 44, 24, '#ffffff', 'left');
      // Coming up to a kicker: is this the speed it was built for?
      const nk = !this.air && !this.grind && !this.crash && this.nextKicker();
      if (nk) { const r = this.spd / nk.want; text(r > 1.13 ? 'TOO FAST' : r < 0.87 ? 'TOO SLOW' : 'GOOD SPEED', 14, H - 58, 8, r > 1.13 ? '#ff9d2f' : r < 0.87 ? '#7fe3ff' : '#8df0a0', 'left'); }
      { ctx.font = font(24); const w = ctx.measureText(String(Math.round(kmh))).width; text('KM/H', 20 + w, H - 27, 7, '#dfe6f4', 'left'); }
      if (this.air && this.airT > 0.35 && this.t >= 4 && !this.crash) {
        // While you are up: air time, how far round you have spun or flipped so far, and your grab.
        const live = [this.trick().name, this.shiftyName(this.shifties), this.grabName(this.grabs),
          this.grabOn >= 0 ? this.poseName(this.grabOn) + ' ' + this.grabHeldT.toFixed(1) + 's' : ''].filter(Boolean).join(' ');
        text('AIR ' + this.airT.toFixed(1) + 's', W / 2, H - (live ? 40 : 28), 10, '#ffffff', 'center');
        if (live) fit(live, W / 2, H - 23, 9, '#ffd75e');
      }
      if (this.grind) fit(this.grindName + '  ' + this.grindT.toFixed(1) + 's', W / 2, H - 28, 11, '#7fe3ff');
      if (this.note && !this.crash) {
        const q = this.note, a = clamp(Math.min(q.t * 6, (2.2 - q.t) * 3), 0, 1), y = H * 0.33 - (1 - a) * 8;
        ctx.globalAlpha = a; text(q.text, W / 2, y, 16, q.color, 'center'); if (q.sub) text(q.sub, W / 2, y + 24, 8, '#ffffff', 'center'); ctx.globalAlpha = 1;
      }
      // Trick names pop up on a dark tag with a stripe in the trick's colour, and lean a little.
      this.pops.slice(-2).forEach((p, i) => {
        ctx.globalAlpha = clamp(p.life * 2, 0, 1);
        const y = H * 0.12 + i * 46 - (1.8 - p.life) * 10, size = p.text.length > 22 ? 11 : 14;
        ctx.save(); ctx.translate(W / 2, y + 8); ctx.scale(p.s, p.s); ctx.rotate(p.rot);
        ctx.font = font(size); const w = Math.min(W - 20, ctx.measureText(p.text).width + 30);
        ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(-w / 2, -15, w, 42, 10); else ctx.rect(-w / 2, -15, w, 42);
        ctx.fillStyle = 'rgba(14,18,36,0.55)'; ctx.fill();
        ctx.fillStyle = p.col; ctx.fillRect(-w / 2 + 8, 24, w - 16, 3);
        text(p.text, 0, -8, size, '#ffffff', 'center');
        text(p.sub, 0, 11, 9, p.col, 'center');
        ctx.restore();
        ctx.globalAlpha = 1;
      });
      if (this.air && !this.grind && !this.crash && this.airs <= 12 && this.airT > 0.4 && this.tLand < 0.8 && (this.left || this.right || this.up || this.down || this.flipTouch) && Math.abs(this.spinRate) + Math.abs(this.flipRate) > 2) {
        text('LET GO TO LAND!', W / 2, H * 0.36, 11, '#ff9d2f', 'center'); // The first jumps: when to stop turning.
      } else if (this.t < 4 && !this.crash) {
        ctx.globalAlpha = clamp(4 - this.t, 0, 1);
        text('<  STEER  >', W / 2, H - 40, 11, '#ffffff', 'center');
        text(this.showGrabBtn() ? 'SWIPE UP AND HOLD, LIFT TO JUMP' : 'HOLD SPACE, LET GO TO JUMP', W / 2, H - 24, 8, '#ffffff', 'center');
        ctx.globalAlpha = 1;
      } else if (this.air && !this.grind && !this.crash && this.airT > 0.25 && !this.grabbed && this.airs <= 6) {
        // Until you have grabbed once: how to grab.
        text(this.showGrabBtn() ? 'HOLD GRAB TO GRAB!' : 'HOLD 1-9 OR E TO GRAB!', W / 2, H * 0.36, 9, '#ffd75e', 'center');
      } else if (this.air && !this.grind && !this.crash && this.airT > 0.25 && this.grabbed && !this.shiftyUsed && this.airs <= 12) {
        text(this.showGrabBtn() ? 'TAP GRAB FOR A SHIFTY!' : 'Z FOR A SHIFTY!', W / 2, H * 0.36, 9, '#ffd75e', 'center');
      }
      ctx.textBaseline = 'alphabetic';
    },
  };

  /* The GRAB button takes its finger for itself: that finger doesn't steer, swipe or jump. Its events are caught
     on the way down to the game screen (before js/arcade.js sees them), so a second finger can steer at the same time. */
  let touchSeen = false;
  const cv = typeof document !== 'undefined' && document.getElementById && document.getElementById('cv');
  if (cv && typeof window.addEventListener === 'function') {
    const mine = () => { const c = Arcade.current(); return c && c.id === 'ski' && Arcade.playing(); };
    const onBtn = (e) => {
      const r = cv.getBoundingClientRect(), b = ski.grabBtn();
      return Math.hypot((e.clientX - r.left) / r.width * W - b.x, (e.clientY - r.top) / r.height * H - b.y) < b.r + 12;
    };
    const onCam = (e) => {
      const r = cv.getBoundingClientRect(), b = ski.camBtn();
      return Math.hypot((e.clientX - r.left) / r.width * W - b.x, (e.clientY - r.top) / r.height * H - b.y) < b.r + 10;
    };
    let finger = null;
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') touchSeen = true;
      if (e.target !== cv || !mine() || !(coarse || touchSeen)) return;
      if (ski.go && onCam(e)) { e.stopPropagation(); e.preventDefault(); ski.nextCam(); return; }
      if (!ski.showGrabBtn() || !onBtn(e)) return;
      e.stopPropagation(); e.preventDefault();
      // A quick tap is a shifty; held a moment longer, it grabs (see btnT in update).
      finger = e.pointerId; ski.btnT = 0;
    }, true);
    window.addEventListener('pointermove', (e) => { if (e.pointerId === finger) e.stopPropagation(); }, true);
    const up = (e) => {
      if (e.pointerId !== finger) return;
      finger = null; e.stopPropagation();
      if (ski.btnT >= 0 && ski.btnT < TAP_T) ski.shifty();
      ski.btnT = -1; ski.grabInput('touch', false);
    };
    window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
  }

  import(THREE_URL).then((m) => { T = m; }).catch(() => { failed = true; });
  Arcade.register('ski', ski);
})();
