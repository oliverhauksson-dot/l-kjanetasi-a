/* Endless Ski. Loaded on demand by js/arcade.js the first time the game is opened.
   Real 3D, made with three.js (js/vendor/three.module.min.js), which is only downloaded for this game.
   The 3D picture is drawn on its own hidden canvas and copied into the game screen every frame,
   with the score and speed drawn on top, so it works with the shared game screen like every other game.

   The mountain is an endless valley: a wide snowy floor between steep rocky sides, with forest on the
   lower slopes, and a terrain park with kickers that throw you into the air. It is built in 60 m long pieces
   (chunks) that are made just ahead of you and thrown away behind you.
   Units are metres. d is how far down the mountain, x is left/right. In three.js, z = -d. */
(() => {
  const { ctx, rand, clamp, font, sfx, setScore, over, tween, banner } = Arcade;
  const THREE_URL = new URL('../vendor/three.module.min.js', document.currentScript.src).href;
  let T = null, failed = false;
  // Asked for again each time the game is opened, until it is there. The ?again is for browsers that remember a failed import.
  let tries = 0;
  const load3d = () => {
    failed = false;
    import(THREE_URL + (tries++ ? '?again=' + tries : '')).then((m) => { T = m; }, () => { failed = true; });
  };

  // Wide on a computer or a sideways phone, tall on an upright phone. Picked when the game opens.
  let W = 450, H = 600, locked = false;
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches; // A phone or tablet: show touch hints.
  const CL = 60, CHUNKS = 9;       // Chunk length, and how many are kept (about 500 m ahead).
  const NU = 49, ND = 31;          // Terrain grid points across and along a chunk.
  const SLOPE = 0.22;              // The mountain drops 22 cm every metre.
  const FLOOR = 27;                // Half the width of the valley floor.
  const G = 24;                    // Gravity, a bit stronger than real so jumps feel snappy.
  const WX_LEN = 600, WX_BLEND = 110; // Metres that every weather lasts, and the metres it takes to change (see WEATHER).
  const RAILS = ['50-50', 'BOARDSLIDE', 'LIPSLIDE', 'NOSE PRESS', 'TAIL PRESS'], BOXES = ['BOX SLIDE', 'BOARDSLIDE', '50-50', 'NOSE PRESS'];
  const SIDEWAYS = ['BOARDSLIDE', 'LIPSLIDE', 'BOX SLIDE']; // Slides done with the skis across the rail.
  /* The whole run is one endless terrain park, built from sections one after another. It starts after the ski jump. */
  const PARK_AT = 330;
  const inPark = (d) => d >= PARK_AT;
  const WILD_ODDS = 0.14; // How often an animal crosses the run between two sections of the park.
  const FENCE = FLOOR - 0.9;
  const LIFT_SPAN = 48;
  const MAX_FANS = 700; // Metres between chairlift towers. // The safety fence along both sides of the park.
  const HIP_THROW = 7; // How hard a side hit throws you towards the middle.
  const PIPE_V = 11; // How fast you go across the halfpipe, at least, once you are on a wall.
  // Tricks. A jump (ollie) pops you up; spins count in half turns (180, 360, 540...), flips in full turns.
  const OLLIE = 7.8, SPIN_RATE = 11, FLIP_RATE = 12.5, SWAP_T = 0.35;
  /* Charged jumps: hold Space (on a phone, swipe up and keep your finger down) to crouch, and let go to pop.
     A full charge takes CHARGE_T seconds and pops CHARGE_POP m/s higher. Let go of a good charge (at least PERFECT_C)
     in the last LIP_WIN metres of a kicker, or up to LATE_POP seconds after leaving it, for a PERFECT POP. */
  const CHARGE_T = 0.55, CHARGE_POP = 3.4, LIP_WIN = 2.2, LATE_POP = 0.14, PERFECT_C = 0.6, PERFECT_PTS = 150;
  const LIP_TYPES = ['kick', 'big', 'mega', 'hip', 'ramp'];
  /* Grabs: hold a grab key in the air (1 to 9 pick one, E takes the next one; on a phone, the GRAB button).
     A grab counts once you hold it GRAB_MIN seconds: GRAB_PTS, plus GRAB_RATE for every second, up to GRAB_MAX seconds. */
  const GRAB_MIN = 0.3, GRAB_PTS = 120, GRAB_RATE = 180, GRAB_MAX = 2.5;
  // Park challenges: one in every section of the park, worth CHAL_PTS when you do it before the section ends.
  const CHAL_PTS = 2500;
  /* A shifty: Z (or a quick tap of GRAB on a phone) in the air twists the skis sideways and back in SHIFTY_T seconds,
     for SHIFTY_PTS. Touch down while still twisted (more than SHIFTY_OFF radians) and the landing is sketchy. */
  const SHIFTY_T = 0.45, SHIFTY_PTS = 150, SHIFTY_TW = 1.25, SHIFTY_OFF = 0.6, TAP_T = 0.15;
  // On the snow: hold W (or up) to tuck for TUCK more speed, S (or down) to brake down to BRAKE of it.
  const TUCK = 1.08, BRAKE = 0.7;
  /* Carving. Hold left or right and the skis roll onto their edges (EDGE_RATE a second, slower when you are fast). The more
     edge, the tighter the turn: up to TURN_K radians a second for every m/s, but never more than GRIP m/s² sideways, so fast
     turns are wider. Sideways you go at most HEAD_MAX times as fast as you used to steer (5 m/s plus 0.3 of your speed).
     Let go and the skis flatten and drift back to the fall line (FALL_LINE a second). Turning doesn't slow you down. */
  const EDGE_RATE = 7, TURN_K = 0.11, GRIP = 32, HEAD_MAX = 1.15, FALL_LINE = 3;
  /* Landings. Land on a slope steeper than the run (a jump's landing hill) and you STOMP it: STOMP_V m/s faster.
     Land in the flats after a long air and you lose FLAT_LOSS of your speed. */
  const STOMP_V = 2, FLAT_LOSS = 0.12;
  // Camera views: V (or the camera button on a phone) goes to the next one. back and up are metres behind and above you.
  const CAMS = [{ name: 'NORMAL', back: 10, up: 5, fov: 0 }, { name: 'CLOSE', back: 6.5, up: 3, fov: 4 }, { name: 'HIGH', back: 15, up: 9.5, fov: -6 }];
  // Photo mode: F (or the PHOTO button on a phone) once you are PHOTO_AIR seconds up in the air. The lodge keeps the last PHOTOS.
  const PHOTO_AIR = 0.4, PHOTOS = 6;
  /* Ghost runs: your best run on this device is written down GHOST_HZ times a second, GHOST_N numbers each time, for at most
     GHOST_MAX seconds, together with the number its mountain was made from. Raise GHOST_V whenever the mountain is built in another
     way: the same number then makes another mountain, so older ghosts are thrown away. */
  const GHOST_V = 1, GHOST_HZ = 10, GHOST_N = 7, GHOST_MAX = 300;
  // Mountain events: the points for no medal, bronze, silver and gold, and how many gates you may miss for each in the slalom.
  const MEDAL_PTS = [0, 750, 1500, 3000], MEDAL_COL = ['#5e6788', '#d98a4a', '#cfd8e6', '#ffd23f'], MEDAL_NAME = ['NO MEDAL', 'BRONZE MEDAL!', 'SILVER MEDAL!', 'GOLD MEDAL!'];
  const SPIN_PTS = [0, 100, 200, 350, 500, 700, 900];
  // Clean tricks give a speed boost on top of cruising speed, as a share of it, that fades over a few seconds.
  const BOOST_MAX = 0.6, BOOST_FADE = 0.6;
  // The speed limit: 200 km/h. Nothing takes you faster, and tricks give no more boost once you are there.
  const VMAX = 200 / 3.6;
  const spinPts = (k) => (k < SPIN_PTS.length ? SPIN_PTS[k] : 900 + (k - 6) * 200);
  const flipName = (n) => { const a = Math.abs(n); return a ? (a === 1 ? '' : ['', '', 'DOUBLE ', 'TRIPLE '][a] || a + 'X ') + (n > 0 ? 'FRONTFLIP' : 'BACKFLIP') : ''; };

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
  // The hill of the ski school is straight (BEND 0), smooth (ROUGH) and never faster than it is at PACE metres.
  let BEND = 1, ROUGH = 1, PACE = null;
  const center = (d) => BEND * (30 * Math.sin(d / 260 + ph[0]) + 14 * Math.sin(d / 120 + ph[1]));
  // Rollers: bumpy stretches that come and go. Hit a crest fast and you take off.
  /* ---------- The ski jump ----------
     Every run starts on a ski jump, and only there. You start at the top of a tall in-run on stilts, speed down it
     in the tracks, and fly off the lip (press Space right at the edge to fly further). Ski jumpers glide, so in the
     air you fall slower than usual. The landing hill below is steeper than the rest of the mountain, then the
     outrun flattens out into the terrain park. */
  const JUMP_LIP = 76, JUMP_HILL = 200, JUMP_K = 95, JUMP_HS = 110, JUMP_V = 27, JUMP_GLIDE = 0.46, JUMP_TOP = -16;
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  // How steep the landing hill is (as a drop per metre), s metres past the lip.
  function hillSlope(s) {
    if (s < 3) return -1.2; // The knoll: the snow falls away right under the lip.
    if (s < 50) return -0.45 - 0.3 * smooth((s - 3) / 47);
    if (s < 125) return -0.75;
    return -0.75 + (0.75 - SLOPE) * smooth((s - 125) / (JUMP_HILL - 125));
  }
  // How steep the in-run is at d.
  function inrunSlope(d) {
    if (d < 2) return -0.05;
    if (d < 10) return -0.05 - 0.57 * smooth((d - 2) / 8);
    if (d < 54) return -0.62;
    if (d < 68) return -0.62 + 0.5 * smooth((d - 54) / 14);
    return -0.12;
  }
  // Both as tables, every 25 cm: how much lower the landing hill is than the normal mountain, and how much higher
  // the in-run is than its lip.
  const HILL = [0], INRUN = [0];
  for (let i = 1; i <= JUMP_HILL * 4; i++) HILL.push(HILL[i - 1] + 0.25 * (hillSlope((i - 0.5) / 4) + SLOPE));
  for (let i = 1; i <= (JUMP_LIP - JUMP_TOP) * 4; i++) INRUN.push(INRUN[i - 1] - 0.25 * inrunSlope(JUMP_LIP - (i - 0.5) / 4));
  const table = (T, k) => { k = clamp(k, 0, T.length - 1); const i = Math.floor(k), f = k - i; return i + 1 < T.length ? T[i] + (T[i + 1] - T[i]) * f : T[i]; };
  const hillDrop = (d) => (d <= JUMP_LIP ? 0 : table(HILL, (d - JUMP_LIP) * 4));
  // 1 on the landing hill, where the snow is groomed smooth, 0 away from it.
  const hillMask = (d) => clamp(Math.min(d - (JUMP_LIP - 20), JUMP_LIP + JUMP_HILL + 30 - d) / 15, 0, 1);
  /* ---------- Slopes ----------
     The mountain is not one even slope. After every section of the park the snow rolls over a crest into a steeper pitch
     (fast enough, and the crest throws you into the air), and the big jumps have real landing hills: a short table, a
     knuckle, then a steep landing that eases back out into the run. Each is a drop: from a to b the snow falls e more per
     metre than the plain slope, easing in over ri metres and back out over ro metres. Drops are planned with the park,
     always ahead of the mountain already built, and never overlap. sum is how much lower all the drops before it have made
     the snow. */
  let DROPS = [];
  // Stretches [from, to] that are groomed smooth, without bumps: the slalom, where you must keep your skis on the snow to turn.
  let FLATS = [];
  const groomed = (d) => { let k = 0; for (const [a, b] of FLATS) k = Math.max(k, clamp(Math.min(d - a, b - d) / 14, 0, 1)); return k; };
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
    const flat = (1 - 0.85 * hillMask(d)) * (1 - 0.92 * groomed(d)) * ROUGH; // The landing hill is smooth: no bumps.
    return -SLOPE * d - dropAt(d) + hillDrop(d) + 0.0016 * u * u + side
      + (noise(x * 0.04, d * 0.04) * 1.4 + noise(x * 0.17, d * 0.17) * 0.3 + noise(x * 0.5, d * 0.35) * 0.06) * flat + t * 0.12 * noise(x * 0.02 + 40, d * 0.02);
  }
  function normalAt(x, d) {
    const e = 0.6, hx = (height(x + e, d) - height(x - e, d)) / (2 * e), hd = (height(x, d + e) - height(x, d - e)) / (2 * e);
    const l = Math.hypot(hx, 1, hd); // In three.js z = -d, so the slope along z is -hd.
    return [-hx / l, 1 / l, hd / l];
  }
  // How steep the mountain is at d, as a drop per metre, without the bumps: the plain slope, the drops and the ski jump's hill.
  const pitchAt = (d) => SLOPE + dropAt(d + 0.5) - dropAt(d - 0.5) - hillDrop(d + 0.5) + hillDrop(d - 0.5);
  const level = (d) => clamp(d / 5000, 0, 1);
  const cruise = (d) => 16 + 22 * (1 - Math.exp(-(PACE === null ? d : PACE) / 2500));

  /* ---------- Weather ----------
     The weather changes every WX_LEN metres, always in this order, and every run starts with the next one. While you ski
     through it, a weather's sky goes from its first stop to its second. elev and az place the sun (or the moon at night), exp is
     the camera's exposure, cov the clouds, fogD how thick the air is, snow how much it snows, wind how hard it blows,
     lit how bright the lamps and windows are, aur the northern lights. more: trick points in fog and in a blizzard, where you see less. */
  const SKY_DAY = { top: '#8fb4e0', hor: '#ecf2f8', fog: '#e1e9f2', sun: '#fff6e2', sunI: 2.2, hs: '#f6faff', hg: '#9ea7b8', hI: 1.9, elev: 0.5, az: 0.95, night: 0, exp: 1.0, cl: '#fbfcfe', cov: 0.34, fogD: 0.0025, snow: 0.2, wind: 0, lit: 0, aur: 0 };
  const SKY_NIGHT = { top: '#03050f', hor: '#13204a', fog: '#111a38', sun: '#a9bcff', sunI: 0.7, hs: '#3c4d7e', hg: '#12141f', hI: 0.55, elev: 0.6, az: -0.5, night: 1, exp: 1.2, cl: '#1b2340', cov: 0.22, fogD: 0.0027, snow: 0.3, wind: 0, lit: 1, aur: 1 };
  const WEATHER = [
    { id: 'sunny', name: 'SUNNY', say: 'BLUE SKY ALL THE WAY', sky: [SKY_DAY, { ...SKY_DAY, top: '#86a9d6', hor: '#f1f0ee', sun: '#fff0d4', sunI: 2.3, elev: 0.38, az: 0.9 }] },
    { id: 'foggy', name: 'FOGGY', say: 'TRICKS +20%', more: 0.2, sky: [
      { top: '#d3dae3', hor: '#dde3ea', fog: '#dbe1e8', sun: '#fff1d8', sunI: 0.75, hs: '#ffffff', hg: '#aeb5c2', hI: 2.0, elev: 0.42, az: 0.8, night: 0, exp: 0.98, cl: '#e2e7ed', cov: 0, fogD: 0.0105, snow: 0.12, wind: 0, lit: 0.75, aur: 0 }] },
    { id: 'sunset', name: 'SUNSET', say: 'GOLDEN SNOW', sky: [
      { top: '#5a6fae', hor: '#ffd2a6', fog: '#efd3bf', sun: '#ffc285', sunI: 2.7, hs: '#e6d4f0', hg: '#7f749e', hI: 1.15, elev: 0.18, az: 0.6, night: 0, exp: 1.0, cl: '#ffe0c4', cov: 0.5, fogD: 0.0027, snow: 0.2, wind: 0, lit: 0.25, aur: 0 },
      { top: '#2c3070', hor: '#ff8a58', fog: '#c78b88', sun: '#ff7840', sunI: 2.0, hs: '#b48cc8', hg: '#4a3a6e', hI: 0.95, elev: 0.04, az: 0.4, night: 0, exp: 1.05, cl: '#ff9a78', cov: 0.45, fogD: 0.0027, snow: 0.2, wind: 0, lit: 0.7, aur: 0 }] },
    { id: 'aurora', name: 'AURORA', say: 'NORTHERN LIGHTS', sky: [SKY_NIGHT, { ...SKY_NIGHT, hs: '#3f6a86', hor: '#12324e', aur: 1.5 }] },
    { id: 'blizzard', name: 'BLIZZARD', say: 'TRICKS +30%', more: 0.3, sky: [
      { top: '#9fabbc', hor: '#c3ccd8', fog: '#c1cad6', sun: '#dfe6f0', sunI: 0.4, hs: '#e4ebf6', hg: '#919bad', hI: 1.75, elev: 0.5, az: 0.95, night: 0, exp: 0.96, cl: '#c9d1dc', cov: 0, fogD: 0.009, snow: 1, wind: 1, lit: 0.9, aur: 0 }] },
  ];
  // The sky d metres down a run that started with weather number wx0: the two stops you are between and how far (0 to 1).
  function skyAt(d, wx0) {
    const k = Math.max(0, Math.floor(d / WX_LEN)), r = d - k * WX_LEN, w = WEATHER[(wx0 + k) % WEATHER.length].sky;
    if (k && r < WX_BLEND) { const was = WEATHER[(wx0 + k - 1) % WEATHER.length].sky; return [was[was.length - 1], w[0], r / WX_BLEND]; }
    return [w[0], w[w.length - 1], clamp((r - WX_BLEND) / (WX_LEN - WX_BLEND), 0, 1)];
  }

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
    combo() { if (!this.ready()) return; const t = sfx.ac.currentTime; [523, 784, 1047, 1319, 1568, 2093].forEach((f, i) => { this.note(f, i === 5 ? 0.45 : 0.12, 'square', 0.03, t + i * 0.07); this.note(f * 1.5, 0.1, 'triangle', 0.03, t + i * 0.07); }); },
    medal() { if (!this.ready()) return; const t = sfx.ac.currentTime; [[523, 0], [659, 0.13], [784, 0.26], [1047, 0.39], [784, 0.55], [1047, 0.68]].forEach(([f, w], i) => { this.note(f, i === 5 ? 0.6 : 0.14, 'square', 0.035, t + w); this.note(f / 2, i === 5 ? 0.6 : 0.14, 'triangle', 0.05, t + w); }); },
    ding(k) { this.note(700 * Math.pow(1.06, k), 0.16, 'triangle', 0.07); this.note(1400 * Math.pow(1.06, k), 0.1, 'square', 0.02); }, // Slalom gates, each a little higher than the last.
    miss() { this.note(240, 0.22, 'square', 0.03, 0, 150); },
    shutter() { this.hiss(0.05, 0.16, 'highpass', 2500); this.note(1800, 0.03, 'square', 0.04); if (this.ready()) this.note(900, 0.04, 'square', 0.04, sfx.ac.currentTime + 0.09); },
    page() { this.hiss(0.09, 0.04, 'bandpass', 2600, 1200); },
    no() { this.note(220, 0.12, 'square', 0.03); },
    animal(kind) {
      if (!this.ready()) return; const t = sfx.ac.currentTime;
      if (kind === 'moose') { this.note(120, 0.5, 'sawtooth', 0.07, t, 78); this.note(92, 0.4, 'sawtooth', 0.05, t + 0.55, 70); }
      else if (kind === 'deer') for (let i = 0; i < 10; i++) this.note(2300 + (i % 3) * 330, 0.09, 'triangle', 0.028, t + i * 0.11); // Sleigh bells.
      else { this.note(900, 0.09, 'triangle', 0.06, t, 1500); this.note(1000, 0.12, 'triangle', 0.06, t + 0.14, 1700); }
    },
    gate() { if (!this.ready()) return; const t = sfx.ac.currentTime; this.note(1047, 0.07, 'triangle', 0.05, t); this.note(1568, 0.14, 'triangle', 0.05, t + 0.06); },
  };

  /* ---------- 3D scene ---------- */
  let S = null; // Everything three.js, made when the game is opened and given back when it is closed (see stop()).
  let glCanvas = document.createElement('canvas'), lastQ = null; // lastQ: the picture quality the game was opened with (Arcade.gfx knows what helped here before).
  const SHADER_END = '#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

  const GATE_W = 3.9; // Half the width of an event's start gate.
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

  // A snowy pine: tiers of needles, each with snow lying on top. sides is how round it is.
  function pineGeo(tiers, sides) {
    const parts = [{ geo: new T.CylinderGeometry(0.11, 0.17, 1.4, 6), m: at(0, 0.7, 0), color: '#4a2f1d' }];
    for (let i = 0; i < tiers; i++) {
      const p = i / tiers, r = 1.5 * (1 - p * 0.8), h = 2.2 - p * 0.9, y = 1.1 + p * 4.3;
      parts.push({ geo: new T.ConeGeometry(r, h, sides, 1, true), m: at(0, y + h / 2, 0, i), color: '#1a3d2c', vary: 0.3 });
      parts.push({ geo: new T.ConeGeometry(r * 0.88, h * 0.62, sides, 1, true), m: at(0, y + h * 0.58, 0, i + 0.4), color: '#eef3fa', vary: 0.06 });
    }
    return merged(parts);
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
  function dotTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new T.CanvasTexture(c);
  }

  const CROWD = ['#e8333a', '#2a63e8', '#ffb020', '#2fd6a0', '#ff7ab8', '#7a4dff', '#f4f6fa']; // Fans' jackets.
  /* ---------- Outfits ----------
     Pick your jacket, pants, hat, goggles, skis and how baggy it all fits in the locker at the top of the ski jump.
     Some things are locked until your best score in Endless Ski gets high enough (at), others until you have done something
     on the mountain (how says what, ok checks it in the trick book). Your pick is saved in the browser as a number for every
     row, so new things go at the end of a list. */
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
      { name: 'WOOL SWEATER', pat: 'knit', c: ['#4a5568', '#f4f1ea', '#1f2633'], acc: '#f4f1ea', how: 'LAND 25 KINDS OF TRICKS', ok: () => tricksDone() >= 25 },
      { name: 'POLAR', pat: 'camo', c: ['#eef3fa', '#b9cbe3', '#d6e1f0'], acc: '#7f9cc4', how: 'SKI 500 M IN A BLIZZARD', ok: () => did('wx', 'blizzard') >= 500 },
      { name: 'NORTHERN LIGHTS', pat: 'aurora', c: ['#0d1836', '#35f0a0', '#a15bff'], acc: '#35f0a0', how: 'SKI 500 M UNDER THE AURORA', ok: () => did('wx', 'aurora') >= 500 },
      { name: 'RACE SUIT', pat: 'race', c: ['#e8333a', '#ffffff', '#1b2350'], acc: '#1b2350', how: 'WIN GOLD IN A SLALOM', ok: () => medalsOf('slalom')[0] > 0 },
      { name: 'SKI TEACHER', pat: 'teacher', c: ['#d9302b', '#ffffff'], acc: '#ffffff', how: 'GET ALL 36 SCHOOL STARS', ok: () => stars() >= 36 },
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
      { name: 'MOOSE HELMET', type: 'helmet', c: ['#6b4a34', '#4a3224'], top: 'moose', how: 'MEET A MOOSE', ok: () => did('wl', 'moose') > 0 },
      { name: 'FOX BEANIE', type: 'beanie', pat: 'solid', c: ['#f6f8fc'], top: 'fox', how: 'MEET AN ARCTIC FOX', ok: () => did('wl', 'fox') > 0 },
      { name: 'REINDEER BEANIE', type: 'beanie', pat: 'solid', c: ['#8d6b4c'], top: 'deer', how: 'MEET THE REINDEER', ok: () => did('wl', 'deer') > 0 },
      { name: 'SCHOOL CAP', type: 'helmet', c: ['#1f2740', '#1f2740'], top: 'cap', how: 'FINISH SKI SCHOOL', ok: () => lessonsDone() >= LESSONS.length },
      { name: 'VIKING HELMET', type: 'helmet', c: ['#aeb6c6', '#c9a24a'], shiny: true, top: 'viking', how: 'LAND 6 JURTU COMBOS', ok: () => combosDone() >= 6 },
      { name: 'PUFFIN HELMET', type: 'helmet', c: ['#1a1c24', '#f4f6fa'], top: 'puffin', how: 'LAND 45 KINDS OF TRICKS', ok: () => tricksDone() >= 45 },
    ],
    lens: [
      { name: 'ORANGE', c: ['#ff8a20'] },
      { name: 'BLUE MIRROR', c: ['#3b8cff'] },
      { name: 'GREEN', c: ['#3ee07a'], at: 2500 },
      { name: 'PURPLE', c: ['#a15bff'], at: 10000 },
      { name: 'GOLD', c: ['#ffcf3a'], at: 25000 },
      { name: 'RAINBOW', c: ['#ff4d8a'], rainbow: true, at: 50000 },
      { name: 'FOG LAMP', c: ['#fff04a'], how: 'SKI 500 M IN FOG', ok: () => did('wx', 'foggy') >= 500 },
      { name: 'SUNSET', c: ['#ff4f3a'], how: 'SKI 500 M AT SUNSET', ok: () => did('wx', 'sunset') >= 500 },
      { name: 'ICE', c: ['#d8f4ff'], how: 'WIN A SLALOM MEDAL', ok: () => medalLevel('slalom') > 0 },
      { name: 'DISCO', c: ['#c05bff'], rainbow: true, how: 'WIN A TRICK CONTEST MEDAL', ok: () => medalLevel('contest') > 0 },
    ],
    skis: [
      { name: 'FIRE', pat: 'flame', c: ['#ff5a36', '#ffd23f'] },
      { name: 'POWDER', pat: 'solid', c: ['#eef1f6'] },
      { name: 'CHECKER', pat: 'checker', c: ['#1a1c24', '#f4f6fa'], at: 5000 },
      { name: 'WOODY', pat: 'wood', c: ['#a8743f', '#6b4524'], at: 12000 },
      { name: 'ZEBRA', pat: 'zebra', c: ['#f4f6fa', '#1a1c24'], at: 25000 },
      { name: 'LIGHTNING', pat: 'bolt', c: ['#2a63e8', '#ffe14a'], at: 45000 },
      { name: 'GOLD', pat: 'solid', c: ['#ffd23f'], shiny: true, at: 90000 },
      { name: 'CANDY CANE', pat: 'candy', c: ['#f4f6fa', '#e8333a'], how: 'SKI THROUGH 40 SLALOM GATES', ok: () => did('st', 'gates') >= 40 },
      { name: 'PUFFIN', pat: 'puffin', c: ['#16181f', '#f4f6fa', '#ff7a1a'], how: 'LAND 3 JURTU COMBOS', ok: () => combosDone() >= 3 },
      { name: 'GHOST', pat: 'ghost', c: ['#cfeaff', '#ffffff'], shiny: true, how: 'BEAT YOUR GHOST', ok: () => did('st', 'ghosts') > 0 },
      { name: 'VOLCANO', pat: 'lava', c: ['#1c1416', '#ff5a1f', '#ffd23f'], how: 'SKI 25 KM IN ALL', ok: () => did('st', 'm') >= 25000 },
      { name: 'CHAMPION', pat: 'champ', c: ['#1b2350', '#ffd23f'], how: 'WIN GOLD IN A TRICK CONTEST', ok: () => medalsOf('contest')[0] > 0 },
    ],
    fit: [
      { name: 'REGULAR', leg: 1, top: 1, long: 0 },
      { name: 'BAGGY', leg: 1.3, top: 1.15, long: 1, hood: true },
      { name: 'RACE', leg: 0.85, top: 0.9, long: 0 },
    ],
  };
  const SLOTS = [['ride', 'RIDE'], ['jacket', 'JACKET'], ['pants', 'PANTS'], ['hat', 'HAT'], ['lens', 'GOGGLES'], ['skis', 'SKIS'], ['fit', 'FIT']];
  const bestScore = () => (Arcade.store && Arcade.store.get('ski')) || 0;
  const unlocked = (it, best = bestScore()) => (it.ok ? it.ok() : !it.at || best >= it.at);
  const howTo = (it) => it.how || 'BEST ' + it.at.toLocaleString('en-US') + ' TO UNLOCK';
  // The things to collect are in these five rows. gearOpen: the names of everything you have, with best as your best score.
  const GEAR = ['jacket', 'pants', 'hat', 'lens', 'skis'];
  const gearAll = GEAR.flatMap((slot) => OUTFIT[slot].map((it) => ({ it, slot })));
  const gearOpen = (best) => gearAll.filter((g) => unlocked(g.it, best));
  const readOutfit = () => { try { return JSON.parse(localStorage.getItem('arcade:ski-outfit')) || {}; } catch (e) { return {}; } };
  let outfit = readOutfit();
  Arcade.on('own', () => { outfit = readOutfit(); if (S) applyOutfit(S.skier); }); // Another player on this device (OWN_SAVES in js/arcade.js).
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
    else if (pat === 'knit') { // A wool sweater: rows of little stitches, and a patterned band across the chest.
      g.fillStyle = 'rgba(0,0,0,0.12)'; for (let y = 0; y < 128; y += 4) for (let x = (y / 4) % 2 * 3; x < 128; x += 6) g.fillRect(x, y, 2, 3);
      const row = (y, art, col) => { g.fillStyle = col; art.forEach((l, j) => { for (let x = 0; x < 128; x += 16) for (let i = 0; i < 8; i++) if (l[i] === '#') g.fillRect(x + i * 2, y + j * 3, 2, 3); }); };
      g.fillStyle = c[2]; g.fillRect(0, 30, 128, 66);
      row(34, ['#...#...', '.#.#.#.#', '..#...#.'], c[1]); row(48, ['...#....', '..###...', '.#####..', '###.###.', '.#####..', '..###...', '...#....'], c[1]); row(76, ['..#...#.', '.#.#.#.#', '#...#...', '#######.'], c[1]);
    } else if (pat === 'aurora') {
      const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, c[0]); gr.addColorStop(0.45, c[0]); gr.addColorStop(1, '#16224a'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      for (let k = 0; k < 3; k++) for (let x = 0; x < 128; x += 2) { const y = 34 + k * 26 + 9 * Math.sin(x * 0.098 + k * 2), v = g.createLinearGradient(0, y - 26, 0, y); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, k % 2 ? c[2] : c[1]); g.globalAlpha = 0.8; g.fillStyle = v; g.fillRect(x, y - 26, 2, 26); }
      g.globalAlpha = 1; g.fillStyle = '#ffffff'; for (let i = 0; i < 26; i++) g.fillRect(R(0, 128), R(0, 128), 1.5, 1.5);
    } else if (pat === 'race') {
      g.fillStyle = c[2]; g.fillRect(0, 88, 128, 40); g.fillStyle = c[1]; for (const x of [0, 64]) { g.beginPath(); g.moveTo(x, 40); g.lineTo(x + 32, 62); g.lineTo(x + 64, 40); g.lineTo(x + 64, 54); g.lineTo(x + 32, 76); g.lineTo(x, 54); g.fill(); g.fillRect(x + 16, 90, 32, 26); }
      g.fillStyle = c[0]; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('1', 32, 104); g.fillText('1', 96, 104);
    } else if (pat === 'teacher') { g.fillStyle = c[1]; g.fillRect(0, 66, 128, 6); g.fillRect(0, 92, 128, 6); for (const x of [32, 96]) { g.fillRect(x - 4, 74, 8, 16); g.fillRect(x - 8, 78, 16, 8); } }
    else if (pat === 'candy') { g.fillStyle = c[1]; for (let i = -128; i < 128; i += 32) { g.beginPath(); g.moveTo(i, 128); g.lineTo(i + 128, 0); g.lineTo(i + 144, 0); g.lineTo(i + 16, 128); g.fill(); } }
    else if (pat === 'puffin') { g.fillStyle = c[1]; g.fillRect(40, 0, 48, 128); g.fillStyle = c[2]; for (let y = 0; y < 128; y += 32) { g.beginPath(); g.moveTo(40, y); g.lineTo(88, y); g.lineTo(64, y + 16); g.fill(); } }
    else if (pat === 'ghost') { const gr = g.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, c[0]); gr.addColorStop(0.5, c[1]); gr.addColorStop(1, c[0]); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); g.fillStyle = '#26406a'; for (let y = 16; y < 128; y += 64) { g.fillRect(48, y, 10, 14); g.fillRect(70, y, 10, 14); g.fillRect(57, y + 20, 14, 8); } }
    else if (pat === 'lava') { for (let k = 0; k < 2; k++) { g.strokeStyle = c[k + 1]; g.lineWidth = k ? 3 : 8; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(i * 20, 0); for (let y = 0; y <= 128; y += 16) g.lineTo(i * 20 + 12 * Math.sin(y * 0.09 + i * 1.9), y); g.stroke(); } } }
    else if (pat === 'champ') { g.fillStyle = c[1]; for (let y = 10; y < 128; y += 40) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r2 = i % 2 ? 7 : 17; g.lineTo(64 + Math.cos(a) * r2 * 1.6, y + 10 + Math.sin(a) * r2); } g.fill(); } g.fillRect(0, 0, 10, 128); g.fillRect(118, 0, 10, 128); }
    else if (pat === 'bolt') { g.fillStyle = c[1]; g.beginPath(); g.moveTo(40, 0); g.lineTo(88, 0); g.lineTo(60, 56); g.lineTo(92, 56); g.lineTo(30, 128); g.lineTo(52, 70); g.lineTo(24, 70); g.fill(); }
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4;
    return (TEX[key] = t);
  }

  // Your ghost: the same skier in one see-through colour. ride: on skis (0) or a snowboard.
  function makeGhost(ride) {
    const g = makeSkier(); applyOutfit(g, { ...outfit, ride });
    g.mat = new T.MeshStandardMaterial({ color: '#c4ecff', emissive: '#4fb8ff', emissiveIntensity: 0.55, roughness: 0.4, transparent: true, opacity: 0.5, depthWrite: false });
    g.root.traverse((o) => { if (o.isMesh) { o.material = g.mat; o.castShadow = false; } });
    return g;
  }
  // The shapes on top of the special hats, around the middle of the head (0.135 m round). Forward is -z.
  function hatTop(kind) {
    const P = [], ball = new T.SphereGeometry(1, 10, 8), rod = new T.CylinderGeometry(1, 1, 1, 6), cone = new T.ConeGeometry(1, 1, 8), box = new T.BoxGeometry(1, 1, 1);
    const put = (geo, color, x, y, z, rx, ry, rz, sx, sy, sz) => P.push({ geo, color, m: atR(x, y, z, rx, ry, rz, sx, sy, sz) });
    for (const s of [-1, 1]) {
      if (kind === 'moose') {
        put(rod, '#c9a878', s * 0.17, 0.14, 0, 0, 0, s * -1.1, 0.016, 0.12, 0.016);
        put(ball, '#d8b988', s * 0.3, 0.23, 0, 0, 0, s * 0.55, 0.12, 0.022, 0.085);
        for (let i = 0; i < 4; i++) put(cone, '#d8b988', s * (0.24 + i * 0.05), 0.27 + i * 0.03, 0.03 - i * 0.012, 0, 0, s * -(0.1 + i * 0.12), 0.016, 0.1, 0.016);
      } else if (kind === 'deer') {
        put(rod, '#c9a878', s * 0.11, 0.26, 0.02, 0, 0, s * -0.55, 0.011, 0.2, 0.011);
        put(rod, '#c9a878', s * 0.19, 0.36, 0.02, 0, 0, s * 0.15, 0.01, 0.12, 0.01);
        put(rod, '#c9a878', s * 0.14, 0.33, -0.02, -0.5, 0, s * 0.35, 0.009, 0.1, 0.009);
        put(cone, '#8d6b4c', s * 0.15, 0.12, 0, 0, 0, s * -1.2, 0.03, 0.1, 0.02);
      } else if (kind === 'fox') {
        put(cone, '#f6f8fc', s * 0.09, 0.24, 0, 0, 0, s * -0.22, 0.06, 0.15, 0.035); put(cone, '#ffb3c4', s * 0.09, 0.235, -0.014, 0, 0, s * -0.22, 0.035, 0.1, 0.03);
      } else if (kind === 'viking') {
        put(cone, '#f2ead6', s * 0.2, 0.15, 0, 0, 0, s * -1.05, 0.04, 0.14, 0.04); put(cone, '#f2ead6', s * 0.27, 0.24, 0, 0, 0, s * -0.15, 0.03, 0.14, 0.03);
        put(ball, '#c9a24a', s * 0.15, 0.1, 0, 0, 0, 0, 0.03, 0.03, 0.03);
      } else if (kind === 'puffin') put(ball, '#ffffff', s * 0.075, 0.13, -0.105, 0, 0, 0, 0.055, 0.055, 0.03), put(ball, '#1a1c24', s * 0.078, 0.135, -0.13, 0, 0, 0, 0.02, 0.02, 0.012);
    }
    if (kind === 'fox') put(ball, '#1a1c24', 0, 0.1, -0.165, 0, 0, 0, 0.025, 0.02, 0.02);
    if (kind === 'deer') put(ball, '#ff3b3b', 0, 0.1, -0.175, 0, 0, 0, 0.032, 0.032, 0.032);
    if (kind === 'puffin') { put(cone, '#ff7a1a', 0, 0.1, -0.21, -Math.PI / 2, 0, 0, 0.045, 0.16, 0.07); put(ball, '#ffd23f', 0, 0.1, -0.15, 0, 0, 0, 0.047, 0.066, 0.02); }
    if (kind === 'viking') put(rod, '#c9a24a', 0, 0.06, 0, 0, 0, 0, 0.164, 0.035, 0.164);
    if (kind === 'cap') { put(box, '#1f2740', 0, 0.2, 0, 0, Math.PI / 4, 0, 0.36, 0.022, 0.36); put(ball, '#ffd23f', 0, 0.215, 0, 0, 0, 0, 0.022, 0.014, 0.022); put(rod, '#ffd23f', 0.12, 0.215, -0.08, 0, 0.6, Math.PI / 2, 0.007, 0.25, 0.007); put(rod, '#ffd23f', 0.225, 0.14, -0.15, 0, 0, 0, 0.012, 0.14, 0.012); }
    const g = merged(P);
    for (const o of [ball, rod, cone, box]) o.dispose();
    return g;
  }

  // The skier: simple shapes, posed every frame. Limbs are capsules stretched between two points.
  function makeSkier() {
    const mat = (c, r = 0.55) => new T.MeshStandardMaterial({ color: c, roughness: r });
    const M = {
      jacket: mat('#ffffff', 0.6), accent: mat('#1f2740', 0.5), pants: mat('#ffffff', 0.75), helmet: mat('#f4f6fa', 0.3), stripe: mat('#1f2740', 0.4),
      beanie: mat('#ffffff', 0.9), pom: mat('#ffffff', 1),
      lens: new T.MeshStandardMaterial({ color: '#ff8a20', roughness: 0.1, metalness: 0.8, emissive: '#ff8a20', emissiveIntensity: 0.25 }),
      skis: mat('#ffffff', 0.35), gloves: mat('#1a1c24', 0.6),
    };
    const dark = mat('#1a1c24', 0.4), face = mat('#f1c7a5', 0.6), strap = mat('#15161c', 0.7), metal = mat('#c9cdd8', 0.3), base = mat('#20232c', 0.5);
    // root follows your heading, flip tips you head over heels round your middle, turn is the spin, lean leans into turns.
    const root = new T.Group(), flip = new T.Group(), turn = new T.Group(), lean = new T.Group();
    root.add(flip); flip.add(turn); turn.add(lean); flip.position.y = 0.7; turn.position.y = -0.7;
    const capsule = new T.CapsuleGeometry(1, 1, 4, 12), ball = new T.SphereGeometry(1, 12, 10);
    const add = (geo, m, to = lean) => { const o = new T.Mesh(geo, m); o.castShadow = true; to.add(o); return o; };
    // The head turns as one piece: face, a helmet with a stripe or a beanie, goggles with a strap round the back.
    const head = new T.Group(); lean.add(head);
    add(new T.SphereGeometry(0.135, 16, 12), face, head);
    const helmet = new T.Group(); head.add(helmet);
    const shell = add(new T.SphereGeometry(0.158, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), M.helmet, helmet); shell.position.y = 0.025;
    const stripe = add(new T.SphereGeometry(0.161, 18, 12, -0.12, 0.24, 0, Math.PI * 0.5), M.stripe, helmet); stripe.position.y = 0.025; stripe.rotation.y = Math.PI;
    const chin = add(new T.BoxGeometry(0.06, 0.03, 0.03), strap, helmet); chin.position.set(0, -0.12, -0.08);
    // A beanie: a soft dome with a folded cuff, and a pom-pom or cat ears on top.
    const beanie = new T.Group(); head.add(beanie);
    const dome = add(new T.SphereGeometry(0.152, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), M.beanie, beanie); dome.scale.set(1, 1.3, 1); dome.position.y = 0.02;
    const cuff = add(new T.CylinderGeometry(0.157, 0.16, 0.07, 18, 1, true), M.beanie, beanie); cuff.position.y = 0.045;
    const pom = add(new T.SphereGeometry(0.06, 10, 8), M.pom, beanie); pom.position.y = 0.235;
    const ears = [-1, 1].map((sd) => { const e = add(new T.ConeGeometry(0.045, 0.09, 4), M.beanie, beanie); e.position.set(sd * 0.085, 0.19, 0); e.rotation.z = -sd * 0.35; return e; });
    // What some hats have on top: antlers, fox ears, horns, a square school cap or a puffin's face. One is shown at a time.
    const tops = {};
    for (const kind of ['moose', 'deer', 'fox', 'viking', 'cap', 'puffin']) { const o = new T.Mesh(hatTop(kind), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })); o.castShadow = true; o.visible = false; head.add(o); tops[kind] = o; }
    const ring = add(new T.TorusGeometry(0.15, 0.018, 6, 24), strap, head); ring.rotation.x = Math.PI / 2; ring.position.y = 0.0;
    const frame = add(new T.BoxGeometry(0.22, 0.085, 0.05), strap, head); frame.position.set(0, 0.0, -0.135);
    const lens = add(new T.BoxGeometry(0.2, 0.068, 0.02), M.lens, head); lens.position.set(0, 0.0, -0.162);
    const sk = {
      root, flip, turn, lean, M, head, helmet, beanie, pom, ears, tops, fit: OUTFIT.fit[0], board: false,
      // The snowboard: a deck with a dark base, the nose and tail turned up, and two bindings.
      deck: add(new T.BoxGeometry(1.22, 0.03, 0.27), M.skis),
      deckBase: add(new T.BoxGeometry(1.22, 0.012, 0.265), base),
      noseTail: [0, 1].map(() => add(new T.BoxGeometry(0.2, 0.03, 0.25), M.skis)),
      straps: [0, 1].map(() => add(new T.BoxGeometry(0.2, 0.1, 0.26), dark)),
      skis: [0, 1].map(() => add(new T.BoxGeometry(0.11, 0.035, 1.75), M.skis)),
      soles: [0, 1].map(() => add(new T.BoxGeometry(0.105, 0.012, 1.74), base)),
      tips: [0, 1].map(() => add(new T.BoxGeometry(0.11, 0.035, 0.22), M.skis)),
      tails: [0, 1].map(() => add(new T.BoxGeometry(0.11, 0.035, 0.18), M.skis)), // Twin tips: the tails turn up too.
      boots: [0, 1].map(() => add(new T.BoxGeometry(0.16, 0.24, 0.32), dark)),
      bindings: [0, 1].map(() => add(new T.BoxGeometry(0.13, 0.05, 0.42), metal)),
      shins: [0, 1].map(() => add(capsule, M.pants)),
      thighs: [0, 1].map(() => add(capsule, M.pants)),
      knees: [0, 1].map(() => add(ball, M.accent)),
      torso: add(capsule, M.jacket),
      zip: add(capsule, M.accent),
      collar: add(new T.CylinderGeometry(0.11, 0.13, 0.12, 12), M.jacket),
      hood: add(new T.SphereGeometry(0.17, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), M.jacket),
      hem: add(new T.CylinderGeometry(0.225, 0.215, 0.08, 14), M.accent),
      arms: [0, 1].map(() => add(capsule, M.jacket)),
      cuffs: [0, 1].map(() => add(ball, M.accent)),
      gloves: [0, 1].map(() => add(ball, M.gloves)),
      poles: [0, 1].map(() => add(new T.CylinderGeometry(0.012, 0.012, 1, 5), metal)),
      baskets: [0, 1].map(() => add(new T.CylinderGeometry(0.05, 0.05, 0.01, 10), dark)),
      pack: add(new T.BoxGeometry(0.26, 0.3, 0.12), M.accent),
    };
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
    for (const k in sk.tops) sk.tops[k].visible = H.top === k;
    if (H.type === 'helmet') { M.helmet.color.set(H.c[0]); M.stripe.color.set(H.c[1]); M.helmet.metalness = H.shiny ? 0.75 : 0; M.helmet.roughness = H.shiny ? 0.2 : 0.3; }
    else { dress(M.beanie, H, 0.95); M.beanie.metalness = 0; M.pom.color.set(H.pom || H.c[0]); sk.pom.visible = !!H.pom; sk.ears.forEach((e) => { e.visible = !!H.ears; }); }
    M.lens.color.set(L.c[0]); M.lens.emissive.set(L.c[0]); sk.rainbow = !!L.rainbow;
    sk.fit = F; sk.hood.visible = !!F.hood;
    // Skis and poles, or a snowboard ridden side-on.
    const B = !!pick('ride', o).board; sk.board = B;
    [sk.skis, sk.soles, sk.tips, sk.tails, sk.bindings, sk.poles, sk.baskets].forEach((l) => l.forEach((m) => { m.visible = !B; }));
    [sk.deck, sk.deckBase, ...sk.noseTail, ...sk.straps].forEach((m) => { m.visible = B; });
    sk.body.rotation.y = B ? Math.PI / 2 : 0;
  }
  const UP = { x: 0, y: 1, z: 0 };
  let vA = null, vB = null;
  function placeLimb(o, a, b, r, stretch) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dy, dz);
    o.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    vA.set(UP.x, UP.y, UP.z); vB.set(dx / len, dy / len, dz / len);
    o.quaternion.setFromUnitVectors(vA, vB);
    if (stretch) o.scale.set(1, len, 1); else o.scale.set(r, len / 3, r); // A capsule of radius 1 and length 1 is 3 long.
  }
  /* Grabs. main is where the grabbing hand goes (x is towards that hand's own side, so a minus x reaches across),
     off is the other hand (null: up in the air for balance), cross crosses the skis into an X, tuck pulls you lower. */
  const GRAB_POSES = [
    { name: 'SAFETY GRAB', main: [0.17, 0.14, 0.05] },
    { name: 'MUTE GRAB', main: [-0.12, 0.2, -0.4] },
    { name: 'TAIL GRAB', main: [0.16, 0.18, 0.62] },
    { name: 'NOSE GRAB', main: [0.12, 0.16, -0.8], tuck: 1 },
    { name: 'JAPAN', main: [-0.14, 0.22, 0.22], cross: 1 },
    { name: 'TRUCK DRIVER', main: [0.16, 0.2, -0.32], off: [0.16, 0.2, -0.32], tuck: 1 },
    { name: 'OCTOGRAB', main: [0.13, 0.16, -0.78], off: [0.13, 0.18, 0.62], tuck: 1 },
    { name: 'BLUNT GRAB', main: [0.15, 0.24, 0.8] },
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
     (see chal() in the game), need how much of it. Spins count in half turns: spin4 is a 720.
     A halfpipe has room for about 4 hits at normal speed, and a rail garden for about 4 seconds of rails. */
  const CHALLENGES = {
    rails: [['GRIND 4 RAILS OR BOXES', 'grind', 4], ['SLIDE RAILS FOR 2 SECONDS', 'grindT', 2], ['SPIN ONTO A RAIL', 'spinOn', 1], ['LAND 3 GRABS', 'grab', 3]],
    jumps: [['LAND 3 GRABS', 'grab', 3], ['LAND A 720', 'spin4', 1], ['LAND A FLIP WITH A GRAB', 'flipgrab', 1], ['2 PERFECT POPS', 'perfect', 2], ['LAND 2 SHIFTIES', 'shifty', 2]],
    gap: [['CLEAR THE GAP WITH A GRAB', 'gapgrab', 1], ['CLEAR THE GAP WITH A 360', 'gapspin', 1], ['CLEAR THE GAP WITH A SHIFTY', 'gapshifty', 1]],
    pipe: [['3 CLEAN HITS IN THE PIPE', 'pipehit', 3], ['LAND A 540 IN THE PIPE', 'pipe540', 1], ['LAND 4 GRABS IN THE PIPE', 'grab', 4]],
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
  /* ---------- The trick book ----------
     What you have done on the mountain, for the lodge (your tricks, numbers, medals, ski school, the animals you met) and for the
     clothes that unlock with it. It is one save, "arcade:ski-book". With a leaderboard name it goes along to your other devices
     (SAVES in js/arcade.js): two books are put together there by taking the bigger of every number. So a number in here may only go up.
     tr: for every trick [times landed, most points]. st: numbers over all runs. md: medals won at the mountain events
     [gold, silver, bronze]. sc: the most stars of every ski school lesson. wl: how often you met an animal. wx: metres skied in
     every weather. bt: your best trick ever, [points, name]. */
  function readBook() {
    const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
    let b = {}; try { b = obj(JSON.parse(localStorage.getItem('arcade:ski-book'))); } catch (e) {}
    return { tr: obj(b.tr), st: obj(b.st), md: obj(b.md), sc: obj(b.sc), wl: obj(b.wl), wx: obj(b.wx), bt: Array.isArray(b.bt) ? b.bt : [0, ''] };
  }
  let book = readBook();
  const saveBook = () => { try { localStorage.setItem('arcade:ski-book', JSON.stringify(book)); } catch (e) {} };
  Arcade.on('own', () => { book = readBook(); }); // Another player on this device.
  Arcade.on('saves', (games) => { if (games.includes('ski')) book = readBook(); }); // What was done on another device came in.
  const did = (part, k) => Number(book[part][k]) || 0;
  const more = (part, k, n) => { book[part][k] = did(part, k) + n; };
  const most = (part, k, v) => { if (v > did(part, k)) book[part][k] = v; };
  const medalsOf = (ev) => (Array.isArray(book.md[ev]) ? book.md[ev] : [0, 0, 0]);
  const medalLevel = (ev) => { const [g, s, b] = medalsOf(ev); return g ? 3 : s ? 2 : b ? 1 : 0; };
  const landed = (k) => (Array.isArray(book.tr[k]) ? Number(book.tr[k][0]) || 0 : 0);

  /* Jurtu combos: names for special jumps and for tricks one after another. What it takes, the points, and for one jump a test.
     j: n half turns, f flips, grabs, kinds of grabs, hold (the longest grab in seconds), shifties, sw (took off backwards),
     pipe, roof (off a roof). The best one that fits is given, so the hardest come first. The last three are given while you ski. */
  const COMBOS = [
    { k: 'c1', name: 'THE JURTUNATOR', how: 'A DOUBLE FLIP, A 720 AND A GRAB IN ONE JUMP', pts: 3000, test: (j) => j.f >= 2 && j.n >= 4 && j.grabs },
    { k: 'c2', name: 'JURTUQUAKE', how: 'A TRIPLE FLIP', pts: 2500, test: (j) => j.f >= 3 },
    { k: 'c3', name: 'JURTORNADO', how: 'A 1080 WITH A GRAB', pts: 2000, test: (j) => j.n >= 6 && j.grabs },
    { k: 'c4', name: 'THE GEYSER', how: 'A DOUBLE FLIP WITH A GRAB', pts: 1500, test: (j) => j.f >= 2 && j.grabs },
    { k: 'c5', name: 'TROLL TOSS', how: 'A FLIP AND A 720 IN ONE JUMP', pts: 1500, test: (j) => j.f >= 1 && j.n >= 4 },
    { k: 'c6', name: 'HOT SPRING', how: 'A FLIP OUT OF THE HALFPIPE', pts: 1200, test: (j) => j.pipe && j.f >= 1 },
    { k: 'c7', name: 'FROZEN PRETZEL', how: '3 DIFFERENT GRABS IN ONE JUMP', pts: 1200, test: (j) => j.kinds >= 3 },
    { k: 'c8', name: 'SANTA\'S SHORTCUT', how: 'A FLIP OFF A ROOF', pts: 1000, test: (j) => j.roof && j.f >= 1 },
    { k: 'c9', name: 'SLEEPY MOOSE', how: 'HOLD ONE GRAB FOR 2 SECONDS', pts: 1000, test: (j) => j.hold >= 2 },
    { k: 'c10', name: 'NORTHERN TWIST', how: 'A FLIP AND A SHIFTY IN ONE JUMP', pts: 800, test: (j) => j.f >= 1 && j.shifties },
    { k: 'c11', name: 'JURTURN', how: 'A 720 WITH A GRAB', pts: 800, test: (j) => j.n >= 4 && j.grabs },
    { k: 'c12', name: 'BACKWARDS PUFFIN', how: 'TAKE OFF BACKWARDS AND LAND A FLIP', pts: 700, test: (j) => j.sw && j.f >= 1 },
    { k: 'c13', name: 'PUFFIN SPIN', how: 'A 360 OR A 540 WITH A GRAB', pts: 300, test: (j) => j.n >= 2 && j.grabs },
    { k: 'c14', name: 'MIDNIGHT SUN', how: 'A SPIN, A FLIP AND A RAIL IN ONE LINE', pts: 1000 },
    { k: 'c15', name: 'JURTU JAM', how: '8 DIFFERENT TRICKS IN A ROW', pts: 1500 },
    { k: 'c16', name: 'RING ROAD', how: 'A LINE OF 10', pts: 2000 },
  ];
  // Every trick there is, on the pages of the book. Each one: its key in the save, its name and how to do it.
  const grabHow = (i) => { const n = GRAB_KEY_ORDER.indexOf(i); return coarse ? 'HOLD GRAB IN THE AIR. EVERY PRESS IS ANOTHER GRAB' : n >= 0 ? 'HOLD ' + (n + 1) + ' IN THE AIR' : 'HOLD E IN THE AIR. EVERY PRESS IS ANOTHER GRAB'; };
  const TRICKS = [
    { name: 'SPINS', list: [180, 360, 540, 720, 900, 1080, 1260, 1440].map((a, i) => ['s' + (i + 1), String(a), coarse ? 'HOLD ONE SIDE OF THE SCREEN IN THE AIR' : 'HOLD LEFT OR RIGHT IN THE AIR'])
      .concat([[1, ''], [2, 'DOUBLE '], [3, 'TRIPLE ']].flatMap(([n, w]) => [['b' + n, w + 'BACKFLIP', coarse ? 'SWIPE DOWN AND HOLD IN THE AIR' : 'HOLD S OR DOWN IN THE AIR'], ['f' + n, w + 'FRONTFLIP', coarse ? 'SWIPE UP AND HOLD IN THE AIR' : 'HOLD W OR UP IN THE AIR']])) },
    { name: 'GRABS', list: GRAB_POSES.map((p, i) => ['g' + i, p.name, grabHow(i)]) },
    { name: 'BOARD', list: BOARD_POSES.map((p, i) => ['h' + i, p.name, 'ON A SNOWBOARD: ' + grabHow(i)]) },
    { name: 'RAILS', list: [['r1', '50-50'], ['r2', 'BOARDSLIDE'], ['r3', 'LIPSLIDE'], ['r4', 'NOSE PRESS'], ['r5', 'TAIL PRESS'], ['r6', 'BOX SLIDE']].map((t) => t.concat('SLIDE A RAIL OR A BOX. EVERY TIME CAN BE ANOTHER SLIDE'))
      .concat([['r7', 'SPIN ONTO A RAIL', 'SPIN BEFORE YOU TOUCH THE RAIL'], ['r8', 'SWITCH-UP', coarse ? 'SWIPE DOWN ON A RAIL' : 'PRESS S ON A RAIL'], ['r9', 'HANDRAIL', 'SLIDE DOWN BESIDE THE STREET STAIRS'],
        ['r10', 'RAINBOW RAIL', 'THE RAIL THAT ARCHES UP'], ['r11', 'SNAKE RAIL', 'THE RAIL THAT BENDS LEFT AND RIGHT'], ['r12', 'BIG TUBE', 'THE FAT ORANGE TUBE']]) },
    { name: 'PARK', list: [['p1', 'PERFECT POP', 'LET GO OF YOUR JUMP RIGHT AT A KICKER\'S EDGE'], ['p2', 'SHIFTY', coarse ? 'TAP GRAB IN THE AIR' : 'PRESS Z IN THE AIR'], ['p3', 'SWITCH TRICK', 'TAKE OFF BACKWARDS'], ['p4', 'BIG AIR', 'STAY UP FOR 1.3 SECONDS'],
      ['p5', 'WALLRIDE', 'SKI INTO A WOODEN WALL'], ['p6', 'HALFPIPE AIR', 'FLY OUT OF THE HALFPIPE AND LAND'], ['p7', 'STAIR GAP', 'JUMP OVER ALL THE STREET STAIRS'], ['p8', 'GAP JUMP', 'LAND ON THE DECK OF THE GAP JUMP'],
      ['p9', 'ROOF GAP', 'JUMP FROM ROOF TO ROOF'], ['p10', 'ROOFTOP RUN', 'ALL THE ROOFS WITHOUT TOUCHING THE SNOW'], ['p11', 'CLOCK TOWER', 'SKI THROUGH THE CLOCK TOWER'], ['p12', 'LINE OF 5', '5 THINGS ONE AFTER ANOTHER'],
      ['p13', 'SKI JUMP 95 M', 'JUMP RIGHT AT THE EDGE OF THE SKI JUMP'], ['p14', 'SKI JUMP 110 M', 'JUMP RIGHT AT THE EDGE OF THE SKI JUMP']] },
    { name: 'COMBOS', combos: true, list: COMBOS.map((c) => [c.k, c.name, c.how]) },
  ];
  const RAIL_KEYS = { '50-50': 'r1', BOARDSLIDE: 'r2', LIPSLIDE: 'r3', 'NOSE PRESS': 'r4', 'TAIL PRESS': 'r5', 'BOX SLIDE': 'r6' };
  const SHAPE_KEYS = { hand: 'r9', rainbow: 'r10', snake: 'r11', tube: 'r12' };
  const pageDone = (p) => p.list.filter((t) => landed(t[0])).length;
  const ALL_TRICKS = TRICKS.reduce((a, p) => a + p.list.length, 0);
  const tricksDone = () => TRICKS.reduce((a, p) => a + pageDone(p), 0);
  const combosDone = () => pageDone(TRICKS[TRICKS.length - 1]);

  /* Ski school: every lesson is one trick on a quiet practice hill. kind is what counts (see chal() in the game), need how often.
     on is what stands on the hill (see sec_school). keys and touch say how to do it. demo: what the skier shows on the lesson's
     card: jump (how high), spin (half turns), flip, grab (a pose), shifty, side (sliding), swap (turning round) or pipe. */
  const LESSONS = [
    { id: 'hop', name: 'HOP', kind: 'hop', need: 3, on: 'open', goal: 'DO 3 HOPS', demo: { jump: 1 },
      keys: ['HOLD SPACE TO CROUCH DOWN.', 'LET GO TO JUMP.', 'HOLD IT LONGER TO JUMP HIGHER.'], touch: ['SWIPE UP AND KEEP HOLDING.', 'LIFT IT TO JUMP.', 'WAIT LONGER TO JUMP HIGHER.'] },
    { id: 'grab', name: 'GRAB', kind: 'grab', need: 3, on: 'kick', goal: 'LAND 3 GRABS', demo: { jump: 1.6, grab: 1 },
      keys: ['SKI OVER A KICKER TO FLY.', 'IN THE AIR, HOLD A KEY, 1 TO 9.', 'EACH KEY IS ANOTHER GRAB.'], touch: ['SKI OVER A KICKER TO FLY.', 'IN THE AIR, HOLD THE GRAB BUTTON.', 'EVERY PRESS IS ANOTHER GRAB.'] },
    { id: '180', name: '180', kind: 'spin1', need: 3, on: 'kick', goal: 'LAND 3 SPINS', demo: { jump: 1.5, spin: 1 },
      keys: ['IN THE AIR, HOLD LEFT OR RIGHT.', 'TURN HALF WAY ROUND AND LET GO.', 'YOU LAND BACKWARDS. GOOD!'], touch: ['IN THE AIR, HOLD ONE SIDE.', 'TURN HALF WAY ROUND AND LET GO.', 'YOU LAND BACKWARDS. GOOD!'] },
    { id: '360', name: '360', kind: 'spin2', need: 3, on: 'kick', goal: 'LAND 3 FULL SPINS', demo: { jump: 1.7, spin: 2 },
      keys: ['IN THE AIR, HOLD LEFT OR RIGHT.', 'TURN ALL THE WAY ROUND.', 'LET GO WHEN YOU FACE DOWNHILL.'], touch: ['IN THE AIR, KEEP HOLDING ONE SIDE.', 'TURN ALL THE WAY ROUND.', 'LET GO WHEN YOU FACE DOWNHILL.'] },
    { id: 'back', name: 'BACKFLIP', kind: 'backflip', need: 3, on: 'kick', goal: 'LAND 3 BACKFLIPS', demo: { jump: 1.8, flip: -1 },
      keys: ['IN THE AIR, HOLD S OR DOWN.', 'LET GO WHEN YOU ARE UPRIGHT.', 'JUMP AT THE EDGE FOR MORE TIME.'], touch: ['IN THE AIR, SWIPE DOWN AND HOLD.', 'LIFT WHEN YOU ARE UPRIGHT.', 'JUMP AT THE EDGE FOR MORE TIME.'] },
    { id: 'front', name: 'FRONTFLIP', kind: 'frontflip', need: 3, on: 'kick', goal: 'LAND 3 FRONTFLIPS', demo: { jump: 1.8, flip: 1 },
      keys: ['IN THE AIR, HOLD W OR UP.', 'LET GO WHEN YOU ARE UPRIGHT.', 'JUMP AT THE EDGE FOR MORE TIME.'], touch: ['IN THE AIR, SWIPE UP AND HOLD.', 'LIFT WHEN YOU ARE UPRIGHT.', 'JUMP AT THE EDGE FOR MORE TIME.'] },
    { id: 'shifty', name: 'SHIFTY', kind: 'shifty', need: 3, on: 'kick', goal: 'LAND 3 SHIFTIES', demo: { jump: 1.5, shifty: 1 },
      keys: ['IN THE AIR, PRESS Z ONCE.', 'YOUR SKIS TWIST OUT AND BACK.', 'LAND WHEN THEY ARE STRAIGHT.'], touch: ['IN THE AIR, TAP GRAB QUICKLY.', 'YOUR SKIS TWIST OUT AND BACK.', 'LAND WHEN THEY ARE STRAIGHT.'] },
    { id: 'pop', name: 'PERFECT POP', kind: 'perfect', need: 3, on: 'kick', goal: 'DO 3 PERFECT POPS', demo: { jump: 2.2 },
      keys: ['HOLD SPACE BEFORE THE KICKER.', 'WAIT FOR THE BAR TO FILL UP.', 'LET GO AT THE KICKER\'S EDGE.'], touch: ['SWIPE UP AND HOLD BEFORE THE KICKER.', 'WAIT FOR THE BAR TO FILL UP.', 'LIFT RIGHT AT THE KICKER\'S EDGE.'] },
    { id: 'rail', name: 'RAIL SLIDE', kind: 'grind', need: 3, on: 'rail', goal: 'SLIDE 3 RAILS', demo: { side: 1 },
      keys: ['SKI UP THE LITTLE RAMP.', 'YOU LAND ON THE RAIL AND SLIDE.', 'PRESS LEFT OR RIGHT TO GET OFF.'], touch: ['SKI UP THE LITTLE RAMP.', 'YOU LAND ON THE RAIL AND SLIDE.', 'HOLD ONE SIDE TO HOP OFF.'] },
    { id: 'switch', name: 'SWITCH-UP', kind: 'swap', need: 3, on: 'rail', goal: 'DO 3 SWITCH-UPS', demo: { swap: 1 },
      keys: ['GET ON A RAIL FIRST.', 'PRESS S TO TURN ROUND ON IT.', 'DO IT AGAIN TO TURN BACK.'], touch: ['GET ON A RAIL FIRST.', 'SWIPE DOWN TO TURN ROUND ON IT.', 'DO IT AGAIN TO TURN BACK.'] },
    { id: 'pipe', name: 'HALFPIPE', kind: 'pipehit', need: 4, on: 'pipe', goal: '4 CLEAN HITS', demo: { pipe: 1 },
      keys: ['STEER UP A WALL AND FLY OUT.', 'YOU DROP BACK IN BY YOURSELF', 'AND GO ACROSS TO THE OTHER WALL.'], touch: ['STEER UP A WALL AND FLY OUT.', 'YOU DROP BACK IN BY YOURSELF', 'AND GO ACROSS TO THE OTHER WALL.'] },
    { id: 'combo', name: 'FIRST COMBO', kind: 'flipgrab', need: 2, on: 'big', goal: 'LAND 2 FLIPS WITH A GRAB', demo: { jump: 2.2, flip: -1, grab: 4 },
      keys: ['HOLD S AND A NUMBER TOGETHER.', 'LET GO OF BOTH BEFORE YOU LAND.', 'JUMP AT THE EDGE FIRST!'], touch: ['SWIPE DOWN AND HOLD TO FLIP,', 'AND HOLD GRAB WITH THE OTHER THUMB.', 'LIFT BOTH BEFORE YOU LAND.'] },
  ];
  const starsOf = (id) => did('sc', id), stars = () => LESSONS.reduce((a, l) => a + starsOf(l.id), 0), lessonsDone = () => LESSONS.filter((l) => starsOf(l.id)).length;

  // The medals on the lodge's wall: the name, how far you are (0 nothing, 1 bronze, 2 silver, 3 gold) and what every step takes.
  const reach = (v, steps) => steps.filter((s) => v >= s).length;
  const MEDALS = [
    ['SLALOM', () => medalLevel('slalom'), ['MISS 4 GATES AT MOST', 'MISS 2 GATES AT MOST', 'TAKE EVERY GATE']],
    ['TRICK CONTEST', () => medalLevel('contest'), ['GET 10 POINTS', 'GET 16 POINTS', 'GET 22 POINTS']],
    ['SKI SCHOOL', () => (lessonsDone() < LESSONS.length ? 0 : 1 + reach(stars(), [24, 36])), ['FINISH ALL 12 LESSONS', 'GET 24 STARS', 'GET ALL 36 STARS']],
    ['SKI JUMP', () => reach(did('st', 'sj'), [80, 95, 110]), ['FLY 80 M', 'FLY 95 M', 'FLY 110 M']],
    ['LONG RUN', () => reach(did('st', 'far'), [1000, 2500, 5000]), ['SKI 1,000 M', 'SKI 2,500 M', 'SKI 5,000 M']],
    ['BIG AIR', () => reach(did('st', 'air'), [1.6, 2.2, 2.8]), ['STAY UP 1.6 S', 'STAY UP 2.2 S', 'STAY UP 2.8 S']],
    ['TRICK BOOK', () => reach(tricksDone(), [20, 40, 60]), ['LAND 20 KINDS', 'LAND 40 KINDS', 'LAND 60 KINDS']],
    ['JURTU COMBOS', () => reach(combosDone(), [4, 9, 16]), ['FIND 4 COMBOS', 'FIND 9 COMBOS', 'FIND ALL 16']],
    ['ANIMAL FRIEND', () => animalsMet(), ['MEET ONE ANIMAL', 'MEET TWO KINDS', 'MEET ALL THREE']],
    ['ALL WEATHER', () => reach(WEATHER.filter((w) => did('wx', w.id) >= 300).length, [2, 4, 5]), ['300 M IN 2 WEATHERS', '300 M IN 4 WEATHERS', '300 M IN ALL 5']],
    ['ROOFTOPS', () => reach(landed('p10'), [1, 5, 15]), ['1 ROOFTOP RUN', '5 ROOFTOP RUNS', '15 ROOFTOP RUNS']],
    ['GHOST RACER', () => reach(did('st', 'ghosts'), [1, 3, 10]), ['BEAT YOUR GHOST', 'BEAT IT 3 TIMES', 'BEAT IT 10 TIMES']],
  ];
  const medalCount = () => MEDALS.reduce((a, m) => { const l = m[1](); if (l) a[3 - l]++; return a; }, [0, 0, 0]); // [gold, silver, bronze]

  // The rare animals: what is said when you meet one, and the points.
  const ANIMALS = {
    moose: { name: 'MOOSE', a: 'A MOOSE', say: 'MOOSE CROSSING!', pts: 500 },
    fox: { name: 'ARCTIC FOX', a: 'AN ARCTIC FOX', say: 'AN ARCTIC FOX!', pts: 750 },
    deer: { name: 'REINDEER', a: 'THE REINDEER', say: 'REINDEER CROSSING!', pts: 500 },
  };
  const animalsMet = () => Object.keys(ANIMALS).filter((k) => did('wl', k)).length;

  /* Little pictures for the lodge, 14 by 14 dots, a row between two bars. A letter is a colour (DOTS), a dot is nothing. */
  const DOTS = { k: '#1a1c24', w: '#ffffff', y: '#ffd75e', o: '#ff9d2f', r: '#e8433a', b: '#3b8cff', c: '#7fe3ff', n: '#8a5a3a', d: '#4a2f1f', g: '#2fd6a0', p: '#a15bff', s: '#c9d2ea', m: '#6d7484', t: '#d8b07a', f: '#f1c7a5', v: '#2a3560' };
  const ICONS = {
    book: '..............|.rrrrrrrrrrr..|.rwrrrrrrrrrr.|.rwrryyyyrrrr.|.rwrryrrrrrrr.|.rwrryyyyrrrr.|.rwrrrrryrrrr.|.rwrryyyyrrrr.|.rwrrrrrrrrrr.|.rwrrrrrrrrrr.|.rwwwwwwwwwww.|.rsssssssssss.|..rrrrrrrrrrr.|..............',
    school: '..............|......bb......|....bbbbbb....|..bbbbbbbbbb..|bbbbbbyybbbbbb|..bbbbbbbbbby.|....bbbbbb..y.|..v...bb..v.y.|..vvv....vv.y.|..vvvvvvvvv.y.|...vvvvvvv.yyy|............y.|..............|..............',
    gear: '..............|....rrrrrr....|...rrwwrrrr...|..rrwwrrrrrr..|..rrwrrrrrrr..|..rrrrrrrrrr..|.kkkkkkkkkkkk.|.kccwbbbbbbck.|.kcwbbbbbbbck.|.kkkkkkkkkkkk.|..rr......rr..|...kk....kk...|....kkkkkk....|..............',
    chart: '..............|.s............|.s........gg..|.s........gg..|.s....bb..gg..|.s....bb..gg..|.s....bb..gg..|.s.oo.bb..gg..|.s.oo.bb..gg..|.s.oo.bb..gg..|.s.oo.bb..gg..|.sssssssssssss|..............|..............',
    medal: '..bb......rr..|..bbb....rrr..|...bbb..rrr...|...bbbbrrrr...|....bbbrrr....|.....yyyy.....|....yyyyyy....|...yywyyyoy...|...ywyyyyoy...|...yyyyyyoy...|...yyyyyooy...|....yooooy....|.....yyyy.....|..............',
    camera: '..............|..............|....mmmm......|...mkkkkm.....|.ssssssssssss.|.sskkkkkkssrs.|.skkbbbbkksss.|.skbcwbbbkmmm.|.skbwbbbbkmmm.|.skbbbbbbkmmm.|.skkbbbbkkmmm.|.sskkkkkkssss.|..............|..............',
    ghost: '..............|....cccccc....|...cwwwwwwc...|..cwwwwwwwwc..|..cwkkwwkkwc..|..cwkkwwkkwc..|..cwwwwwwwwc..|..cwwwkkwwwc..|..cwwwkkwwwc..|..cwwwwwwwwc..|..cwwwwwwwwc..|..cwwcwwcwwc..|..cc.c.c..cc..|..............',
    lodge: '..............|......ww......|....wwwwww.n..|...wwwwwwwwn..|..wwwwwwwwwww.|.wwwwwwwwwwwww|..nnnnnnnnnn..|..nyynnnnyyn..|..nyynnnnyyn..|..nnnnddnnnn..|..nnnnddnnnn..|..nnnnddnnnn..|.wwwwwwwwwwww.|..............',
    flag: '..............|...r..........|...rrrr.......|...rrrrrrr....|...rrrrrrrrr..|...wwwwwwwww..|...rrrrrrrrr..|...rrrrrrr....|...rrrr.......|...r..........|...r..........|...r..........|...r..........|..wwww........',
    star: '..............|......yy......|......yy......|.....yyyy.....|.....yyyy.....|.yyyyyyyyyyyy.|..yyyyyyyyyy..|...yyyyyyyy...|....yyyyyy....|...yyyyyyyy...|...yyyooyyy...|..yyyo..oyyy..|..yo......oy..|..............',
    lock: '..............|.....ssss.....|....ss..ss....|...ss....ss...|...ss....ss...|...ss....ss...|..yyyyyyyyyy..|..yyyyyyyyyy..|..yyyykkyyyy..|..yyyykkyyyy..|..yyyykkyyyy..|..yyyyyyyyyy..|..oooooooooo..|..............',
    sunny: '......yy......|..y...yy...y..|...y......y...|.....yyyy.....|....ywwyyy....|...ywyyyyyy...|yy.ywyyyyyy.yy|yy.yyyyyyyo.yy|...yyyyyyyo...|....yyyyoo....|.....yooo.....|...y......y...|..y...yy...y..|......yy......',
    foggy: '..............|..............|....ssss......|..ssssssss....|.sssssssssss..|..............|.ssssss.sssss.|..............|..ssssssssss..|..............|.ssss.sssssss.|..............|...ssssssss...|..............',
    sunset: '..............|......y.......|..y.......y...|....oooooo....|...oooooooo...|..oooooooooo..|..oorrrrrroo..|.rrrrrrrrrrrr.|..............|.pppppppppppp.|...pppppppp...|..............|....pppppp....|..............',
    aurora: '..............|..g.....g.....|..gg...ggg...g|..ggg.gg.gg.gg|.gg.ggg...ggg.|.gg..g.....g..|.pp..p.....p..|.p..p.....p...|..............|.......w......|......www.....|.w...wwwww..w.|www.wwwwwwwwww|wwwwwwwwwwwwww',
    blizzard: '......c.......|...c..c..c....|....c.c.c.....|..c..ccc..c...|...c..c..c....|....c.c.c.....|ccccccwcccccc.|....c.c.c.....|...c..c..c....|..c..ccc..c...|....c.c.c.....|...c..c..c....|......c.......|..............',
    moose: '..............|t.tt......tt.t|tttt......tttt|tttttt..tttttt|.tttttnnttttt.|....nnnnnn....|...nnnnnnnn...|...nkknnkkn...|....nnnnnn....|....nnnnnn....|...ddnnnndd...|...dkddddkd...|....dddddd....|.....dddd.....',
    fox: '..............|.w..........w.|.ww........ww.|.wfw......wfw.|.wffwwwwwwffw.|.wwwwwwwwwwww.|.wwwwwwwwwwww.|.wwkkwwwwkkww.|.wwkkwwwwkkww.|..wwwwwwwwww..|...swwkkwws...|....swkkws....|.....swws.....|..............',
    deer: '.t..t....t..t.|.t.tt....tt.t.|.ttt......ttt.|..tt......tt..|...tt....tt...|....tnnnnt....|.nnnnnnnnnnnn.|..nnnnnnnnnn..|...nkknnkkn...|...nnnnnnnn...|....wwwwww....|....wwrrww....|.....wrrw.....|......ww......',
  };
  // Draws one with its top left corner at x, y, size pixels wide. col: all in one colour (an animal you haven't met yet).
  // swap: other colours for some of its letters (a silver medal).
  function icon(g, name, x, y, size, col, swap) {
    const p = size / 14;
    ICONS[name].split('|').forEach((row, j) => {
      for (let i = 0; i < 14; i++) {
        const c = row[i]; if (c === '.') continue;
        let n = 1; while (row[i + n] === c) n++; // Dots of one colour side by side in one go.
        g.fillStyle = col || (swap && swap[c]) || DOTS[c]; g.fillRect(x + i * p, y + j * p, n * p + 0.3, p + 0.3); i += n - 1;
      }
    });
  }

  // Pose the skier. c is how low the tuck is (0 to 1), forward is -z. g is a grab ({ pose, side, k } with k from 0 to 1
  // as the hand gets there) or null. look turns the head (radians), to see downhill when riding backwards.
  // tw twists the skis and legs round under the hips (a shifty).
  function poseSkier(sk, c, armsUp, g, look = 0, tw = 0) {
    const V = (x, y, z) => ({ x, y, z }), F = sk.fit, gk = g ? g.k : 0, P = g ? g.pose : null;
    c = Math.min(1, c + (P && P.tuck ? 0.15 * gk : 0));
    const hip = V(0, 0.92 - 0.3 * c, 0.08 + 0.12 * c), bend = 0.3 + 0.75 * c;
    const B = sk.board; // On a snowboard: feet wide apart on one board, and the whole body turned side-on (see applyOutfit).
    const cross = !B && P && P.cross ? 0.38 * gk * (g.side || 1) : 0, lift = 0.12 * gk; // Skis pulled up a little to the hands.
    const tc = Math.cos(tw), ts = Math.sin(tw), rx = (px, pz) => px * tc + pz * ts, rz = (px, pz) => -px * ts + pz * tc; // Turned by tw.
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, x = s * (B ? 0.25 : 0.13), r = s * cross, sn = Math.sin(r), cs = Math.cos(r);
      if (!B) {
        const along = (oz, y, part, pitch) => { const px = x + oz * sn, pz = -0.15 + oz * cs; part.position.set(rx(px, pz), y + lift, rz(px, pz)); part.rotation.set(pitch, r + tw, 0, 'YXZ'); };
        along(0, 0.02, sk.skis[i], 0); along(0, 0.0, sk.soles[i], 0);
        along(-0.92, 0.06, sk.tips[i], 0.45); // Turned-up tips, and twin-tip tails.
        along(0.95, 0.05, sk.tails[i], -0.4);
        sk.bindings[i].position.set(rx(x, 0), 0.05 + lift, rz(x, 0)); sk.bindings[i].rotation.y = r + tw;
      } else {
        // The nose (plus x) and tail turn up, and a binding holds each boot.
        const t = s, ex = t * 0.69;
        sk.noseTail[i].position.set(rx(ex, 0), 0.07 + lift, rz(ex, 0)); sk.noseTail[i].rotation.set(0, tw, t * 0.42, 'YXZ');
        sk.straps[i].position.set(rx(x, 0), 0.09 + lift, rz(x, 0)); sk.straps[i].rotation.set(0, tw + s * 0.2, 0);
      }
      sk.boots[i].position.set(rx(x, 0), 0.15 + lift, rz(x, 0)); sk.boots[i].rotation.y = r + tw + (B ? s * 0.2 : 0);
      const kx = x * (B ? 0.85 : 1.05), kz = -0.2 - 0.12 * c, knee = V(rx(kx, kz), 0.5 - 0.14 * c + lift, rz(kx, kz));
      placeLimb(sk.shins[i], V(rx(x, 0), 0.2 + lift, rz(x, 0)), knee, 0.095 * F.leg);
      placeLimb(sk.thighs[i], knee, V(s * (B ? 0.12 : 0.1), hip.y, hip.z), 0.115 * F.leg);
      sk.knees[i].position.set(knee.x, knee.y, knee.z - 0.05); sk.knees[i].scale.set(0.085, 0.07, 0.06); sk.knees[i].visible = F.leg <= 1; // Knee pads, not on baggy pants.
    }
    if (B) {
      sk.deck.position.set(0, 0.03 + lift, 0); sk.deck.rotation.set(0, tw, 0);
      sk.deckBase.position.set(0, 0.012 + lift, 0); sk.deckBase.rotation.set(0, tw, 0);
    }
    const neck = V(0, hip.y + 0.55 * Math.cos(bend), hip.z - 0.55 * Math.sin(bend));
    // A long (baggy) jacket starts lower down.
    const low = 0.13 * F.long, hipT = V(0, hip.y - low * Math.cos(bend), hip.z + low * Math.sin(bend));
    placeLimb(sk.torso, hipT, neck, 0.2 * F.top);
    // Zip down the front of the jacket, a collar, a coloured hem and (baggy) a hood hanging down the back.
    const fy = -Math.sin(bend), fz = -Math.cos(bend), fr = 0.17 * F.top;
    placeLimb(sk.zip, V(0, hipT.y + 0.06 * Math.cos(bend) + fy * fr, hipT.z - 0.06 * Math.sin(bend) + fz * fr), V(0, neck.y + fy * fr, neck.z + fz * fr), 0.035);
    sk.collar.position.set(0, neck.y + 0.02, neck.z); sk.collar.rotation.x = -bend * 0.6; sk.collar.scale.setScalar(F.top);
    sk.hem.position.set(0, hipT.y + 0.05 * Math.cos(bend), hipT.z - 0.05 * Math.sin(bend)); sk.hem.rotation.x = -bend; sk.hem.scale.set(F.top, 1, F.top);
    sk.hood.position.set(0, neck.y - 0.02 + 0.1 * Math.sin(bend), neck.z + 0.12 + 0.06 * Math.cos(bend)); sk.hood.rotation.set(-bend + 2.3, 0, 0); sk.hood.scale.set(1, 0.75, 0.9);
    sk.pack.position.set(0, (hip.y + neck.y) / 2 + 0.05 * Math.cos(bend), (hip.z + neck.z) / 2 + 0.2 * F.top); sk.pack.rotation.x = -bend;
    sk.head.position.set(0, neck.y + 0.17, neck.z - 0.04); sk.head.rotation.set(-bend * 0.25 + 0.15, look, 0);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, sh = V(s * 0.22 * F.top, neck.y - 0.08, neck.z + 0.02);
      // A grab: the hand goes to its spot on the skis, and a free hand goes up for balance.
      const mine = P && (B ? (s === P.hand ? P.at : P.off || null) : (s === (g.side || 1) ? P.main : P.off)), up = armsUp || (P && !mine);
      // On a snowboard the arms hang out to the sides for balance; on skis they hold the poles.
      const rest = up ? V(s * 0.55, neck.y + 0.15, neck.z - 0.1) : B ? V(s * 0.42, hip.y + 0.2 + 0.1 * c, hip.z - 0.22) : V(s * 0.26, hip.y + 0.05 + 0.1 * c, hip.z - 0.42 - 0.05 * c);
      let hand = rest;
      if (mine && B) { const to = V(rx(mine[0], mine[2]), mine[1] + lift, rz(mine[0], mine[2])); hand = V(rest.x + (to.x - rest.x) * gk, rest.y + (to.y - rest.y) * gk, rest.z + (to.z - rest.z) * gk); }
      else if (mine) { const r = s * cross, tz = mine[2]; hand = V(rest.x + (s * mine[0] + (tz + 0.15) * Math.sin(r) - rest.x) * gk, rest.y + (mine[1] + lift - rest.y) * gk, rest.z + (-0.15 + (tz + 0.15) * Math.cos(r) - rest.z) * gk); }
      placeLimb(sk.arms[i], sh, hand, 0.075 * F.top);
      const tip = mine ? V(hand.x + s * 0.15, hand.y + 0.2, hand.z + 1.1) : up ? V(s * 0.75, hand.y - 0.6, hand.z + 0.9) : V(s * 0.35, 0.05, hand.z + 1.05);
      placeLimb(sk.poles[i], hand, tip, 0, true);
      sk.gloves[i].position.set(hand.x, hand.y, hand.z); sk.gloves[i].scale.setScalar(0.065);
      const k = 0.82; sk.cuffs[i].position.set(sh.x + (hand.x - sh.x) * k, sh.y + (hand.y - sh.y) * k, sh.z + (hand.z - sh.z) * k); sk.cuffs[i].scale.setScalar(0.08 * F.top);
      const b = 0.9; sk.baskets[i].position.set(hand.x + (tip.x - hand.x) * b, hand.y + (tip.y - hand.y) * b, hand.z + (tip.z - hand.z) * b); sk.baskets[i].quaternion.copy(sk.poles[i].quaternion);
    }
  }

  function initScene() {
    let renderer;
    if (lastQ === null) lastQ = Arcade.gfx ? Arcade.gfx.start('ski', 2, -1) : 2;
    try { renderer = new T.WebGLRenderer({ canvas: glCanvas, antialias: lastQ >= 0, powerPreference: 'high-performance' }); }
    catch (e) { failed = true; return; }
    // A computer short of graphics memory can take the 3D picture away. The game stands still until it is back.
    glCanvas.addEventListener('webglcontextlost', () => { if (S && S.renderer === renderer) S.lost = true; });
    glCanvas.addEventListener('webglcontextrestored', () => { if (S && S.renderer === renderer) S.lost = false; });
    vA = new T.Vector3(); vB = new T.Vector3();
    LAMP_ON = new T.Color('#fff2c4'); TMP_C = new T.Color();
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.toneMapping = T.NeutralToneMapping;
    const scene = new T.Scene();
    scene.fog = new T.FogExp2('#d9e4ef', 0.0027);
    const camera = new T.PerspectiveCamera(66, W / H, 0.2, 1600);

    const hemi = new T.HemisphereLight('#d2e2ff', '#8d93a6', 1.2); scene.add(hemi);
    const sun = new T.DirectionalLight('#fff1dc', 3);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 300 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
    scene.add(sun, sun.target);
    const lamp = new T.SpotLight('#ffe7c0', 0, 90, 0.6, 0.9, 1); // Head torch at night.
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
    const groundMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
    // Sparkly snow: tiny glints that twinkle as you move, on the snow close to you (not on rock).
    const sparkle = { value: 1 };
    groundMat.onBeforeCompile = (sh) => {
      sh.uniforms.sparkle = sparkle;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aU; varying vec3 vWPos; varying float vU;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vU = aU;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying float vU; uniform float sparkle;\nfloat glintHash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }')
        .replace('#include <tonemapping_fragment>', `{
          // Groomed corduroy on the run: fine ridges down the fall line, in passes of the groomer a few metres wide.
          // They fade out where they get too fine to see, so they don't flicker in the distance.
          float groomed = smoothstep(${(FLOOR + 0.5).toFixed(1)}, ${(FLOOR - 2.5).toFixed(1)}, abs(vU)) * smoothstep(0.75, 0.9, min(vColor.r, vColor.b));
          float ridge = 0.5 + 0.5 * sin(vU * 19.6), fine = 1.0 - smoothstep(0.12, 0.35, fwidth(vU * 3.12));
          float pass = glintHash(vec3(floor(vU / 4.6), 3.0, 1.0));
          gl_FragColor.rgb *= 1.0 - groomed * (0.09 * ridge * fine + 0.025 * pass);
        }
        {
          vec2 cell = floor(vWPos.xz * 5.0); vec2 inCell = fract(vWPos.xz * 5.0) - 0.5;
          vec3 toCam = normalize(cameraPosition - vWPos);
          float pick = glintHash(vec3(cell, floor(toCam.x * 9.0) + floor(toCam.z * 9.0) * 7.0));
          float spot = smoothstep(0.22, 0.0, length(inCell - (vec2(glintHash(vec3(cell, 1.0)), glintHash(vec3(cell, 2.0))) - 0.5) * 0.5));
          float snowy = smoothstep(0.75, 0.9, min(vColor.r, vColor.b));
          float near = smoothstep(55.0, 6.0, length(cameraPosition - vWPos));
          gl_FragColor.rgb += vec3(1.0, 0.98, 0.92) * step(0.975, pick) * spot * snowy * near * sparkle * 2.2;
        }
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
    const trees = new T.InstancedMesh(pineGeo(6, 10), treeMat, 1200);
    // The forest on the valley sides: lots of lighter trees that don't cast shadows, so phones keep up.
    // (At the extra-low quality the forest's trees are simpler shapes: a third of the triangles.)
    const forest = new T.InstancedMesh(lastQ < 0 ? pineGeo(3, 4) : pineGeo(5, 6), treeMat, 7000);
    forest.count = 0; forest.frustumCulled = false; scene.add(forest);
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
        uniforms: { map: { value: dot }, tint: { value: new T.Color('#ffffff') }, scale: { value: 400 } },
        vertexShader: `attribute float aSize; attribute float aAlpha; varying float vA; uniform float scale;
          void main(){ vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(aSize * scale / -mv.z, 220.0); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform sampler2D map; uniform vec3 tint; varying float vA;
          void main(){ float a = texture2D(map, gl_PointCoord).a * vA; if (a < 0.01) discard; gl_FragColor = vec4(tint, a);
          ${SHADER_END} }`,
      }));
      m.frustumCulled = false; scene.add(m); return m;
    })();
    const sparks = points(120, 0.35, '#ffd65a', 1), flakes = points(FLAKES, 0.12, '#ffffff', 0.85);
    const rampMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: T.DoubleSide });
    const railMat = new T.MeshStandardMaterial({ color: '#e8433a', metalness: 0.6, roughness: 0.3 });
    const legMat = new T.MeshStandardMaterial({ color: '#4a5266', metalness: 0.4, roughness: 0.5 });
    const bannerMat = new T.MeshStandardMaterial({ map: bannerTexture(), roughness: 0.7, emissive: '#ffffff', emissiveIntensity: 0.15 });
    const bannerSide = new T.MeshStandardMaterial({ color: '#1b2350', roughness: 0.7 });
    // One banner for each park section, each in its own colour.
    const banners = {};
    for (const [text, col] of [['RAIL GARDEN', '#14405a'], ['JUMP LINE', '#5a2a10'], ['GAP JUMP', '#0f4a3a'], ['WALL RIDE', '#4a2a5a'], ['MEGA JUMP', '#5a1030'], ['SKI VILLAGE', '#6a1f1f'], ['HALFPIPE', '#123a6a'], ['STREET', '#3a3f4a'], ['SKI SCHOOL', '#7a1f2a'], ['FINISH', '#1a1c24'], ['WILD ANIMALS', '#6a4a10']])
      banners[text] = new T.MeshStandardMaterial({ map: bannerTexture(text, col), roughness: 0.7, emissive: '#ffffff', emissiveIntensity: 0.15 });
    const railMat2 = new T.MeshStandardMaterial({ color: '#2fd6a0', metalness: 0.6, roughness: 0.3 });
    const tubeMat = new T.MeshStandardMaterial({ color: '#ff7a1a', metalness: 0.1, roughness: 0.45 });
    const handMat = new T.MeshStandardMaterial({ color: '#ffd23f', metalness: 0.5, roughness: 0.35 });
    const wallMat = new T.MeshStandardMaterial({ color: '#b98a55', roughness: 0.8 });
    // Fans along the park, cheering, and big speakers.
    const crowdBody = new T.InstancedMesh(new T.CapsuleGeometry(0.28, 0.75, 3, 8), new T.MeshStandardMaterial({ roughness: 0.7 }), MAX_FANS);
    const crowdHead = new T.InstancedMesh(new T.SphereGeometry(0.17, 10, 8), new T.MeshStandardMaterial({ color: '#f1c7a5', roughness: 0.6 }), MAX_FANS);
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
    // The animals: one shape for the body with its head, one for a leg. All animals of a kind are drawn in one go.
    const wild = {};
    for (const kind of Object.keys(ANIMALS)) {
      const mk = (geo, n) => { const m = new T.InstancedMesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), n); m.count = 0; m.frustumCulled = false; m.castShadow = true; scene.add(m); return m; };
      wild[kind] = { body: mk(animalGeo(kind), 10), legs: mk(legGeo(kind), 40) };
    }
    const redNose = new T.Mesh(new T.SphereGeometry(0.075, 10, 8), new T.MeshStandardMaterial({ color: '#ff2a2a', emissive: '#ff2a2a', emissiveIntensity: 1.2, roughness: 0.3 })); // Somebody has to lead the herd.
    redNose.visible = false; scene.add(redNose);
    // Mountain events: a beam of light over the start gate that you see from far up the run, and a slalom gate's curtain
    // of light. Its colour says how it stands: waiting, the next one, passed or missed.
    const beamTex = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = gr; g.fillRect(0, 0, 4, 64); return new T.CanvasTexture(c); })();
    const beamMat = (color) => new T.MeshBasicMaterial({ color, map: beamTex, transparent: true, opacity: 0.55, depthWrite: false, side: T.DoubleSide, fog: false });
    const beams = { slalom: beamMat('#2a7dff'), contest: beamMat('#ff2f8a') };
    const veil = (color, opacity) => new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: T.DoubleSide });
    const veils = { idle: veil('#5a6a8a', 0.12), wait: veil('#3b8cff', 0.28), next: veil('#ffc400', 0.6), hit: veil('#19c46a', 0.45), miss: veil('#ff3b4a', 0.4) };
    const poleMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: T.DoubleSide });
    // Signs with words or a picture on them, painted once.
    const plates = {};
    const plate = (key, w, h, paint) => plates[key] || (plates[key] = (() => { const t = textCanvas(w, h, paint); t.draw(); return t.mat; })());
    // The ski jump's scoreboard and distance boards.
    const sjBoard = textCanvas(512, 256, (g, dist) => {
      g.fillStyle = '#10131c'; g.fillRect(0, 0, 512, 256); g.strokeStyle = '#ffd23f'; g.lineWidth = 8; g.strokeRect(6, 6, 500, 244);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#7fe3ff'; g.font = 'bold 44px sans-serif'; g.fillText('SKI JUMP', 256, 62);
      g.fillStyle = '#ffd23f'; g.font = 'bold 96px sans-serif'; g.fillText(dist == null ? '---.- M' : dist.toFixed(1) + ' M', 256, 168);
    });
    sjBoard.draw(null);
    const boards = {};
    const distBoard = (txt, c) => boards[txt] || (boards[txt] = textCanvas(256, 128, (g) => {
      g.fillStyle = c; g.fillRect(0, 0, 256, 128); g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 72px sans-serif'; g.fillText(txt, 128, 68);
    })).mat;
    for (const k of Object.keys(boards)) boards[k].draw();

    S = { renderer, scene, camera, hemi, sun, lamp, sky, skyMat, stars, aurora, auroraMat, peaks, ranges, tiles, trees, forest, rocks, coins, flags, rampMat, railMat, legMat, bannerMat, bannerSide, banners, railMat2, tubeMat, handMat, fencePosts, fenceNet, lightPoles, lampMat, lamps, glow, towers, cables, chairs, boothGlow, boothGlow2, wallMat, crowdBody, crowdHead, speakers, feats: [], skier, blob, tracks, spray, sparks, flakes, box1, icicle, clock, spire, houseMat, winMat, bulbMat, smoke, snowmen, cableMat, iceMat, starMat, treeMat, sjBoard, distBoard: (t, c) => { const m = distBoard(t, c); boards[t].draw(); return m; }, sjMesh: null, wild, redNose, beams, veils, poleMat, plate, ghost: null, built: '', sparkle, q: 2, lag: 1 / 60, watch: 0, last: null };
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
    if (sh.mapSize.x !== size) { sh.mapSize.set(size, size); if (sh.map) { sh.map.dispose(); sh.map = null; } }
    s.sun.castShadow = q >= 1;
    s.pixels = q === 2 ? 1e6 : q === 1 ? 6e5 : q === 0 ? 4.2e5 : 1.4e5;
    s.crowdBody.visible = s.crowdHead.visible = q >= 0; // The extra-low quality has no crowd by the park.
    ski.lowest = q <= -1;
  }
  const TRACK = 90;
  const FLAKES = 2000; // As many as a blizzard needs. Other weather shows only some of them.

  /* ---------- Animals ----------
     Simple shapes, like the skier, looking down the hill (-z). The four legs are drawn apart, so they can walk. */
  const LEGS = { // Where the legs hang (across, up, along), how long they are, and how big a step they take. The fox is drawn bigger than life: it is white on white.
    moose: { at: [[-0.24, 1.32, -0.62], [0.24, 1.32, -0.62], [-0.24, 1.32, 0.72], [0.24, 1.32, 0.72]], step: 0.42, pace: 4.2 },
    deer: { at: [[-0.16, 0.86, -0.4], [0.16, 0.86, -0.4], [-0.16, 0.86, 0.45], [0.16, 0.86, 0.45]], step: 0.6, pace: 8 },
    fox: { at: [[-0.1, 0.34, -0.26], [0.1, 0.34, -0.26], [-0.1, 0.34, 0.28], [0.1, 0.34, 0.28]], step: 0.85, pace: 15, size: 1.5 },
  };
  function animalGeo(kind) {
    const P = [], ball = new T.SphereGeometry(1, 12, 9), rod = new T.CylinderGeometry(1, 1, 1, 6), cone = new T.ConeGeometry(1, 1, 7);
    const put = (geo, color, x, y, z, rx, ry, rz, sx, sy, sz, vary) => P.push({ geo, color, vary, m: atR(x, y, z, rx, ry, rz, sx, sy, sz) });
    if (kind === 'moose') {
      const B = '#4f3827', D = '#3c2a1e', A = '#cfae7c';
      put(ball, B, 0, 1.58, 0.12, 0, 0, 0, 0.42, 0.5, 1.05, 0.12); put(ball, D, 0, 1.86, -0.5, 0, 0, 0, 0.36, 0.42, 0.5, 0.12); // Body and hump.
      put(ball, B, 0, 1.92, -1.02, 0.55, 0, 0, 0.24, 0.3, 0.5); put(ball, B, 0, 1.96, -1.5, 0.3, 0, 0, 0.18, 0.2, 0.42); put(ball, '#6e5140', 0, 1.8, -1.86, 0.35, 0, 0, 0.17, 0.17, 0.22); // Neck, head, nose.
      put(ball, D, 0, 1.56, -1.3, 0, 0, 0, 0.07, 0.22, 0.1); put(ball, D, 0, 1.66, 1.16, 0, 0, 0, 0.06, 0.14, 0.06);
      for (const s of [-1, 1]) {
        put(cone, B, s * 0.23, 2.16, -1.24, 0, 0, s * -1.0, 0.07, 0.26, 0.05); put(ball, '#15161c', s * 0.15, 2.03, -1.62, 0, 0, 0, 0.03, 0.03, 0.03); put(ball, '#15161c', s * 0.08, 1.84, -2.05, 0, 0, 0, 0.03, 0.025, 0.02);
        put(rod, A, s * 0.32, 2.2, -1.32, 0, 0, s * -1.2, 0.045, 0.42, 0.045); put(ball, A, s * 0.78, 2.42, -1.34, 0.35, 0, s * 0.5, 0.42, 0.06, 0.28);
        for (let i = 0; i < 5; i++) put(cone, A, s * (0.55 + i * 0.13), 2.52 + i * 0.08, -1.5 + i * 0.06, -0.3, 0, s * -(0.05 + i * 0.16), 0.05, 0.36, 0.05);
      }
    } else if (kind === 'deer') {
      const B = '#8a7157', W2 = '#ece5d8', A = '#b08a5e';
      put(ball, B, 0, 1.06, 0.06, 0, 0, 0, 0.25, 0.29, 0.66, 0.12); put(ball, W2, 0, 1.02, -0.5, 0.5, 0, 0, 0.2, 0.3, 0.26); put(ball, W2, 0, 1.2, 0.68, 0, 0, 0, 0.1, 0.12, 0.08);
      put(rod, W2, 0, 1.3, -0.68, 0.75, 0, 0, 0.12, 0.5, 0.13); put(ball, '#7a624a', 0, 1.52, -0.98, 0.25, 0, 0, 0.11, 0.12, 0.25); put(ball, '#5c4837', 0, 1.46, -1.2, 0, 0, 0, 0.075, 0.075, 0.07);
      for (const s of [-1, 1]) {
        put(cone, B, s * 0.15, 1.64, -0.82, 0, 0, s * -1.15, 0.045, 0.18, 0.03); put(ball, '#15161c', s * 0.09, 1.56, -1.04, 0, 0, 0, 0.022, 0.022, 0.022);
        put(rod, A, s * 0.16, 1.84, -0.76, 0.35, 0, s * -0.35, 0.022, 0.46, 0.022); put(rod, A, s * 0.28, 2.18, -0.74, -0.3, 0, s * -0.15, 0.02, 0.36, 0.02);
        put(rod, A, s * 0.2, 1.88, -0.94, -1.0, 0, s * -0.2, 0.017, 0.26, 0.017); put(rod, A, s * 0.34, 2.12, -0.62, 0.8, 0, s * -0.4, 0.016, 0.22, 0.016); put(rod, A, s * 0.3, 2.3, -0.9, -0.9, 0, s * -0.3, 0.015, 0.22, 0.015);
      }
    } else {
      const B = '#f3f6fc', S2 = '#aebbd3';
      put(ball, B, 0, 0.42, 0.02, 0, 0, 0, 0.15, 0.16, 0.38); put(ball, B, 0, 0.5, -0.3, 0.4, 0, 0, 0.13, 0.16, 0.18);
      put(ball, B, 0, 0.63, -0.46, 0, 0, 0, 0.125, 0.115, 0.13); put(cone, B, 0, 0.6, -0.62, -Math.PI / 2, 0, 0, 0.065, 0.17, 0.055); put(ball, '#15161c', 0, 0.6, -0.71, 0, 0, 0, 0.022, 0.02, 0.02);
      put(ball, S2, 0, 0.5, 0.58, -0.35, 0, 0, 0.12, 0.12, 0.33); put(ball, B, 0, 0.6, 0.84, 0, 0, 0, 0.07, 0.07, 0.1);
      for (const s of [-1, 1]) { put(cone, B, s * 0.075, 0.77, -0.42, 0, 0, s * -0.15, 0.05, 0.13, 0.03); put(cone, '#e9b8c0', s * 0.075, 0.765, -0.435, 0, 0, s * -0.15, 0.03, 0.09, 0.025); put(ball, '#15161c', s * 0.055, 0.66, -0.565, 0, 0, 0, 0.018, 0.018, 0.012); }
    }
    const g = merged(P);
    for (const o of [ball, rod, cone]) o.dispose();
    return g;
  }
  function legGeo(kind) { // One leg, hanging from its hip.
    const h = LEGS[kind].at[0][1], w = h * (kind === 'fox' ? 0.085 : 0.062), cols = { moose: ['#6b5644', '#2a211b'], deer: ['#6f5b48', '#2f2720'], fox: ['#c3cee1', '#6f7c97'] }[kind];
    return merged([{ geo: new T.CylinderGeometry(w * 1.5, w * 0.8, h * 0.94, 6), m: at(0, -h * 0.47, 0), color: cols[0] }, { geo: new T.CylinderGeometry(w * 0.95, w * 1.15, h * 0.08, 6), m: at(0, -h * 0.96, 0), color: cols[1] }]);
  }

  /* ---------- Turning chunks into 3D ---------- */
  function fillTile(tile, ch) {
    const g = tile.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array, U = g.attributes.aU.array;
    const snow = new T.Color('#f5f8fd'), blue = new T.Color('#d3def2'), rock = new T.Color('#545a6a'), rock2 = new T.Color('#7a8192'), c = new T.Color(), r = new T.Color();
    for (let j = 0; j < ND; j++) {
      const d = ch.d0 + (j * CL) / (ND - 1), cx = center(d);
      for (let i = 0; i < NU; i++) {
        // Points are packed close together on the valley floor and spread out up the sides.
        const s = (i / (NU - 1)) * 2 - 1, x = cx + 170 * Math.sign(s) * Math.pow(Math.abs(s), 1.7), k = (j * NU + i) * 3;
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
  // Park features. Kickers are curved wedges of snow with a coloured lip, boxes are flat-topped slides,
  // and rails are metal bars on legs. All of them follow the slope.
  const LIPS = { kick: '#ff6a2c', big: '#ff2f55', hip: '#2fb5ff', mega: '#ffd23f', deck: '#ff2f55', ramp: '#2fd6a0' };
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
  // How high a kicker (or the landing deck of a gap jump) lifts the snow, s from 0 to 1 along it.
  function lift(f, s) {
    if (f.type === 'deck') return f.h * (s < 0.08 ? s / 0.08 : s > 0.75 ? (1 - s) / 0.25 : 1);
    // The street stairs: a ramp up onto a platform, then a flight of steps down.
    if (f.type === 'stairs') return s < STAIR_UP ? f.h * smooth(s / STAIR_UP) : s < STAIR_TOP ? f.h : f.h * (1 - Math.ceil(((s - STAIR_TOP) / (1 - STAIR_TOP)) * f.steps - 1e-6) / f.steps);
    return f.h * s * s;
  }
  // The top of a rail or box at d. Rainbow rails arch up and down, kinked rails step down in the middle.
  function bendAt(f, s) {
    if (f.shape === 'rainbow') return 1.5 * Math.sin(Math.PI * s);
    if (f.shape === 'down') return s < 0.35 ? 0 : -0.8 * (s - 0.35) / 0.65; // Flat, then down.
    if (f.shape === 'wave') return 0.4 * Math.sin(Math.PI * 4 * s) * Math.sin(Math.PI * s);
    if (f.shape === 'kink') return s < 0.38 ? 0 : s < 0.55 ? -0.75 * (s - 0.38) / 0.17 : -0.75;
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
  function featMesh(f) {
    let m;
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
    else if (EVENT_MESH[f.type]) m = EVENT_MESH[f.type](f);
    else if (f.type === 'wall') {
      // A wooden wall at the side of the run, leaning out a little, on two posts.
      m = new T.Group();
      const dm = f.d + f.len / 2, x = center(dm) + f.u, y = height(x, dm);
      const wall = new T.Mesh(new T.BoxGeometry(0.18, 3.2, f.len), S.wallMat);
      wall.position.set(x, y + 1.5, -dm); wall.rotation.z = -Math.sign(f.u) * 0.3; wall.rotation.x = Math.atan(SLOPE); wall.castShadow = wall.receiveShadow = true; m.add(wall);
      const trim = new T.Mesh(new T.BoxGeometry(0.22, 0.25, f.len), S.railMat);
      trim.position.set(x + Math.sign(f.u) * 0.45, y + 3.0, -dm); trim.rotation.x = Math.atan(SLOPE); m.add(trim);
    } else m = wedge(f, (s) => lift(f, s), new T.Color('#f7f9ff'), new T.Color(f.type === 'deck' ? '#c4d3ee' : '#9fb5dc'), new T.Color(LIPS[f.type]));
    m.feat = f;
    return m;
  }
  // Quads into one mesh with a colour per corner, for the halfpipe and the stairs.
  function quadMesh(build) {
    const pos = [], col = [], c = new T.Color();
    build((a, b, e, g, cl) => { c.set(cl); for (const p of [a, b, e, a, e, g]) { pos.push(p[0], p[1], p[2]); col.push(c.r, c.g, c.b); } });
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const m = new T.Mesh(geo, S.rampMat); m.castShadow = m.receiveShadow = true;
    return m;
  }
  // The halfpipe's two walls: snow curving up to a blue coping, a flat deck, and the outside wall down to the snow.
  function pipeMesh(f) {
    const prof = [], N = 12;
    for (let i = 0; i <= N; i++) { const t = (i / N) * Math.PI / 2; prof.push([f.R * Math.sin(t), i === N ? '#2fb5ff' : i > N - 3 ? '#e4ecf8' : '#f4f7fd']); }
    prof.push([f.R + 0.12, '#2fb5ff'], [f.R + f.deck, '#f7f9fe'], [f.R + f.deck + 0.01, '#b9c7e2']);
    return quadMesh((quad) => {
      for (let d = f.d; d < f.d + f.len - 0.01; d += 2) {
        const d2 = Math.min(d + 2, f.d + f.len);
        for (const side of [-1, 1]) {
          const P = (a, dd, down) => { const u = side * (f.hw + a), x = center(dd) + u; return [x, height(x, dd) + (down ? -0.4 : pipeWall(f, u, dd)) + 0.01, -dd]; };
          for (let i = 0; i + 1 < prof.length; i++) {
            const [a0] = prof[i], [a1, cl] = prof[i + 1], last = i + 2 === prof.length;
            quad(P(a0, d, 0), P(a0, d2, 0), P(a1, d2, last), P(a1, d, last), cl);
          }
        }
      }
    });
  }
  // The street: a concrete ramp up to a snowy platform, then the steps down, with low walls along the sides.
  function stairsMesh(f) {
    return quadMesh((quad) => {
      const n = 90, P = (s, sd, up) => { const d = f.d + s * f.len, x = center(d) + f.u + sd * f.w; return [x, height(x, d) + (up ? lift(f, s) : -0.3), -d]; };
      for (let i = 0; i < n; i++) {
        const s0 = i / n, s1 = (i + 1) / n, stairs = s0 >= STAIR_TOP, edge = stairs && lift(f, s1) < lift(f, s0) - 0.01;
        quad(P(s0, -1, 1), P(s0, 1, 1), P(s1, 1, 1), P(s1, -1, 1), edge ? '#ffd23f' : stairs ? '#c9ced8' : '#f2f5fb');
        quad(P(s0, -1, 0), P(s0, -1, 1), P(s1, -1, 1), P(s1, -1, 0), '#8e96a6');
        quad(P(s0, 1, 1), P(s0, 1, 0), P(s1, 1, 0), P(s1, 1, 1), '#8e96a6');
      }
      quad(P(0, 1, 1), P(0, -1, 1), P(0, -1, 0), P(0, 1, 0), '#8e96a6');
    });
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
    // The giant pine: a huge snowy tree with a low fence round it.
    bigpine(f) {
      const K = kit(), x = f.x, y = f.y, d = f.d, S2 = 2.55;
      for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.28, px = x + Math.cos(a) * 4.8, pd = d + Math.sin(a) * 4.8; K.box(K.P, px, height(px, pd) + 0.4, -pd, 0.12, 0.8, 0.12, '#8a5a3a'); }
      const g = partsGroup(K), tree = new T.Mesh(pineGeo(9, 16), S.treeMat);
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
    // A market stall: wooden walls, a counter with things to sell, a striped awning and lights.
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
  /* ---------- Mountain events, animal signs and the ghost's flag ---------- */
  const EVENTS = { slalom: { name: 'SLALOM', col: '#1f6fe0' }, contest: { name: 'TRICK CONTEST', col: '#e0287a' } };
  const EVENT_MESH = {
    // The start gate of an event, to one side of the run: a banner, a beam of light over it and arrows on the snow before it.
    evgate(f) {
      const K = kit(), E = EVENTS[f.ev.type], x = f.x, d = f.d, hw = GATE_W, y = Math.max(height(x - hw, d), height(x + hw, d));
      for (const s of [-1, 1]) {
        const px = x + s * hw, py = height(px, d);
        K.box(K.P, px, (py + y + 6) / 2, -d, 0.36, y + 6.4 - py, 0.36, E.col); K.box(K.P, px, y + 6.3, -d, 0.55, 0.4, 0.55, '#ffd23f');
        K.box(K.P, px + s * 0.75, y + 5.2, -d, 1.3, 0.9, 0.06, '#ffd23f'); K.box(K.lamps, px, y + 3.6, -d + 0.25, 0.25, 0.35, 0.12, '#ffffff');
      }
      const g = partsGroup(K);
      const face = S.plate('ev-' + f.ev.type, 512, 128, (c) => {
        c.fillStyle = E.col; c.fillRect(0, 0, 512, 128); c.fillStyle = '#ffd23f'; c.fillRect(0, 0, 512, 10); c.fillRect(0, 118, 512, 10);
        c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold ' + (E.name.length > 8 ? 58 : 84) + 'px sans-serif'; c.fillText(E.name, 256, 68);
      });
      const board = new T.Mesh(new T.BoxGeometry(hw * 2 - 0.3, 2, 0.25), [S.bannerSide, S.bannerSide, S.bannerSide, S.bannerSide, face, S.bannerSide]);
      board.position.set(x, y + 5, -d); board.castShadow = true; g.add(board);
      const beam = new T.Mesh(new T.CylinderGeometry(1.5, 1.5, 70, 18, 1, true), S.beams[f.ev.type]); beam.position.set(x, y + 35, -d - 1); beam.renderOrder = 2; g.add(beam); g.beam = beam;
      g.add(quadMesh((quad) => {
        const pt = (dx, dd) => [x + dx, height(x + dx, d + dd) + 0.07, -(d + dd)];
        for (let k = 0; k < 5; k++) for (const s of [-1, 1]) { const a = -5 - k * 5; quad(pt(0, a), pt(0, a + 1.5), pt(s * 2.6, a - 0.6), pt(s * 2.6, a - 2.1), k % 2 ? '#ffd23f' : E.col); }
      }));
      return g;
    },
    // One slalom gate: two poles with flags and a curtain of light between them.
    sgate(f) {
      const g = new T.Group(), col = f.k % 2 ? '#e0322f' : '#1f6fe0', parts = [], pole = new T.CylinderGeometry(0.06, 0.06, 1, 6), flag = new T.BoxGeometry(1, 1, 0.03);
      for (const s of [-1, 1]) {
        const x = f.x + s * f.hw, y = height(x, f.d);
        parts.push({ geo: pole, m: atR(x, y + 1.2, -f.d, 0, 0, 0, 1, 2.8, 1), color: col }, { geo: flag, m: atR(x + s * 0.5, y + 2.1, -f.d, 0, 0, 0, 0.95, 0.85, 1), color: col }, { geo: flag, m: atR(x + s * 0.5, y + 2.1, -f.d + 0.01, 0, 0, 0, 0.7, 0.16, 1.2), color: '#ffffff' });
      }
      const m = new T.Mesh(merged(parts), S.poleMat); m.castShadow = true; g.add(m); pole.dispose(); flag.dispose();
      g.veil = new T.Mesh(new T.PlaneGeometry(f.hw * 2 - 0.1, 1.5), S.veils.idle); g.veil.position.set(f.x, height(f.x, f.d) + 1.1, -f.d);
      g.veil.rotation.z = Math.atan((height(f.x + f.hw, f.d) - height(f.x - f.hw, f.d)) / (2 * f.hw)); g.add(g.veil);
      return g;
    },
    // The three judges of a trick contest, at a table beside the run: Jurtu, a puffin and a yeti.
    judges(f) {
      const K = kit(), P = K.P, box = K.box, ball = K.geo(new T.SphereGeometry(1, 12, 9)), cone = K.geo(new T.ConeGeometry(1, 1, 7));
      box(P, 0, 0.7, 0, 8, 1.6, 4, '#7a5236'); box(P, 0, 1.56, 0, 8.2, 0.12, 4.2, SNOWC); box(P, 0, 2.2, 1.2, 6.6, 1.3, 0.8, EVENTS.contest.col); box(P, 0, 2.9, 1.2, 6.8, 0.12, 1, '#ffd23f');
      const put = (geo, c, x, y, z, a, b, e, rx = 0) => P.push({ geo, color: c, m: atR(x, y, z, rx, 0, 0, a, b, e) });
      put(ball, '#ffb020', -2.2, 2.9, 0.1, 0.5, 0.75, 0.4); put(ball, '#f1c7a5', -2.2, 3.85, 0.1, 0.34, 0.36, 0.34); put(ball, '#2a63e8', -2.2, 4.05, 0.05, 0.36, 0.26, 0.36); put(ball, '#ffd23f', -2.2, 4.36, 0.05, 0.12, 0.12, 0.12); // Jurtu, in a beanie.
      put(ball, '#1a1c24', 0, 2.8, 0.1, 0.5, 0.7, 0.42); put(ball, '#ffffff', 0, 2.8, 0.28, 0.36, 0.56, 0.3); put(ball, '#1a1c24', 0, 3.7, 0.1, 0.38, 0.36, 0.36); put(ball, '#ffffff', 0, 3.7, 0.22, 0.32, 0.26, 0.28); put(cone, '#ff7a1a', 0, 3.62, 0.62, 0.12, 0.42, 0.2, Math.PI / 2); // The puffin.
      put(ball, '#eef3fb', 2.2, 3.05, 0, 0.72, 1.0, 0.55); put(ball, '#eef3fb', 2.2, 4.25, 0.05, 0.5, 0.48, 0.45); put(ball, '#8fb6e8', 2.2, 4.2, 0.3, 0.32, 0.28, 0.24); // The yeti.
      for (const s of [-1, 1]) { put(ball, '#15161c', -2.2 + s * 0.12, 3.86, 0.42, 0.045, 0.05, 0.03); put(ball, '#15161c', s * 0.13, 3.76, 0.46, 0.045, 0.05, 0.03); put(ball, '#15161c', 2.2 + s * 0.13, 4.26, 0.52, 0.05, 0.055, 0.03); put(cone, '#c9b48a', 2.2 + s * 0.3, 4.7, 0, 0.09, 0.3, 0.09); }
      const g = partsGroup(K), face = S.plate('judges', 512, 96, (c) => { c.fillStyle = '#1a1c24'; c.fillRect(0, 0, 512, 96); c.fillStyle = '#ffd23f'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 60px sans-serif'; c.fillText('★ JUDGES ★', 256, 52); });
      const b = new T.Mesh(new T.BoxGeometry(6.4, 1.1, 0.1), [S.bannerSide, S.bannerSide, S.bannerSide, S.bannerSide, face, S.bannerSide]); b.position.set(0, 2.2, 1.66); g.add(b);
      g.position.set(f.x, f.y, -f.d); g.rotation.y = f.side > 0 ? -Math.PI / 2 + 0.5 : Math.PI / 2 - 0.5;
      return g;
    },
    // A yellow warning sign with the animal on it.
    wildsign(f) {
      const g = new T.Group(), y = height(f.x, f.d), post = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 3.4, 6), S.legMat); post.position.set(f.x, y + 1.6, -f.d); post.castShadow = true; g.add(post);
      const face = S.plate('wild-' + f.kind, 128, 128, (c) => { c.fillStyle = '#ffc91f'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#15161c'; c.lineWidth = 7; c.strokeRect(8, 8, 112, 112); c.save(); c.translate(64, 64); c.rotate(-Math.PI / 4); icon(c, f.kind, -35, -35, 70, '#15161c'); c.restore(); });
      const m = new T.Mesh(new T.BoxGeometry(1.5, 1.5, 0.08), [S.legMat, S.legMat, S.legMat, S.legMat, face, S.legMat]); m.position.set(f.x, y + 3.7, -f.d); m.rotation.z = Math.PI / 4; m.castShadow = true; g.add(m);
      return g;
    },
    // Where your best run ended, when you race your ghost.
    bestflag(f) {
      const g = new T.Group(), y = height(f.x, f.d), post = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 5, 6), S.legMat); post.position.set(f.x, y + 2.4, -f.d); post.castShadow = true; g.add(post);
      const face = S.plate('best-' + f.m, 256, 128, (c) => { c.fillStyle = '#2f6fe0'; c.fillRect(0, 0, 256, 128); c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 40px sans-serif'; c.fillText('YOUR BEST', 128, 42); c.font = 'bold 46px sans-serif'; c.fillText(f.m.toLocaleString('en-US') + ' M', 128, 92); });
      const m = new T.Mesh(new T.BoxGeometry(2.6, 1.3, 0.06), [S.legMat, S.legMat, S.legMat, S.legMat, face, S.legMat]); m.position.set(f.x + 1.35, y + 4.2, -f.d); m.castShadow = true; g.add(m);
      return g;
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
  /* The ski jump, built once per run: the in-run on steel stilts with its tracks and red side walls, the start
     hut and lift tower at the top, the lip, and down the landing hill the K and HS lines, green lines along the
     edges, distance boards, the judges' tower and a scoreboard that shows how far you flew. */
  function skiJumpMesh(g) {
    const grp = new T.Group(), P = [], panes = [], lamps = [];
    const box = (list, x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0) => list.push({ geo: S.box1, m: atR(x, y, z, rx, ry, rz, sx, sy, sz), color });
    const pos = [], col = [], c1 = new T.Color();
    const quad = (a, b, c, e, cl) => { c1.set(cl); for (const v of [a, b, c, a, c, e]) { pos.push(v[0], v[1], v[2]); col.push(c1.r, c1.g, c1.b); } };
    const W2 = 1.9, step = 1;
    for (let d = JUMP_TOP; d < JUMP_LIP - 0.01; d += step) {
      const d2 = Math.min(d + step, JUMP_LIP), x1 = center(d), x2 = center(d2), y1 = g.inrunY(d), y2 = g.inrunY(d2);
      const P1 = (x, dx, y, dd) => [x + dx, y, -dd];
      quad(P1(x1, -W2, y1, d), P1(x1, W2, y1, d), P1(x2, W2, y2, d2), P1(x2, -W2, y2, d2), '#f1f5fb'); // Snow.
      for (const t of [-0.45, -0.2, 0.2, 0.45]) quad(P1(x1, t - 0.06, y1 + 0.02, d), P1(x1, t + 0.06, y1 + 0.02, d), P1(x2, t + 0.06, y2 + 0.02, d2), P1(x2, t - 0.06, y2 + 0.02, d2), '#7d8aa3'); // Icy tracks.
      for (const s2 of [-1, 1]) {
        quad(P1(x1, s2 * W2, y1 - 1.3, d), P1(x1, s2 * W2, y1 + 0.8, d), P1(x2, s2 * W2, y2 + 0.8, d2), P1(x2, s2 * W2, y2 - 1.3, d2), '#c8302b'); // Side walls.
        quad(P1(x1, s2 * (W2 + 0.15), y1 + 0.8, d), P1(x1, s2 * W2, y1 + 0.8, d), P1(x2, s2 * W2, y2 + 0.8, d2), P1(x2, s2 * (W2 + 0.15), y2 + 0.8, d2), '#f4f4f4');
      }
      quad(P1(x1, -W2, y1 - 1.3, d), P1(x2, -W2, y2 - 1.3, d2), P1(x2, W2, y2 - 1.3, d2), P1(x1, W2, y1 - 1.3, d), '#4d5566'); // Underneath.
    }
    // The lip: a red and white edge right across.
    { const x = center(JUMP_LIP), y = g.sj.lipY; box(P, x, y - 0.65, -JUMP_LIP - 0.05, W2 * 2 + 0.3, 1.4, 0.12, '#c8302b'); box(P, x, y + 0.02, -JUMP_LIP + 0.3, W2 * 2, 0.04, 0.6, '#ff4040'); }
    const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); rg.setAttribute('color', new T.Float32BufferAttribute(col, 3)); rg.computeVertexNormals();
    const ramp = new T.Mesh(rg, S.rampMat); ramp.castShadow = ramp.receiveShadow = true; grp.add(ramp);
    // Steel stilts with cross braces.
    for (let d = JUMP_TOP + 2; d < JUMP_LIP - 1; d += 6) {
      const x = center(d), top = g.inrunY(d) - 1.3;
      for (const s2 of [-1, 1]) { const y0 = height(x + s2 * 1.5, d) - 1, h = top - y0; if (h > 0.3) box(P, x + s2 * 1.5, y0 + h / 2, -d, 0.35, h, 0.35, '#5d6675'); }
      const y0 = Math.max(height(x - 1.5, d), height(x + 1.5, d)), h = top - y0;
      for (let y = y0 + 3; y < top - 1; y += 4) box(P, x, y, -d, 3.0, 0.16, 0.16, '#6d7686');
      if (h > 4) for (let y = y0 + 1; y + 4 < top; y += 4) box(P, x, y + 2, -d, 0.12, 4.6, 0.12, '#6d7686', 0, 0, 0.62);
    }
    // At the top: the start hut on its platform, and the lift tower beside the in-run.
    {
      const d = JUMP_TOP + 3, x = center(d), y = g.inrunY(d), gy = height(x + 5, d);
      box(P, x, y + 1.9, -(d - 2), 5.5, 3.8, 4.2, '#b5462f'); box(P, x, y + 3.95, -(d - 2), 6.2, 0.3, 5, TRIM); box(P, x, y + 4.15, -(d - 2), 6.2, 0.15, 5, SNOWC);
      box(panes, x, y + 2.3, -(d - 2) + 2.12, 3.8, 1.3, 0.05, '#ffffff');
      box(P, x + 5, (gy + y + 6) / 2, -d, 3.2, y + 6 - gy, 3.2, '#9aa3b0');
      for (let yy = gy + 3; yy < y + 5; yy += 3) box(panes, x + 5, yy, -d + 1.62, 1.6, 1.2, 0.05, '#ffffff');
      box(P, x + 5, y + 6.15, -d, 3.5, 0.3, 3.5, TRIM); box(P, x + 2.8, y + 0.4, -d, 1.4, 0.2, 2.2, '#6d7686');
      box(lamps, x - 2.6, y + 3.4, -(d - 2) + 2.2, 0.3, 0.4, 0.3, '#ffffff'); box(lamps, x + 2.6, y + 3.4, -(d - 2) + 2.2, 0.3, 0.4, 0.3, '#ffffff');
      for (const fx of [-3.2, 3.2]) { box(P, x + fx, y + 5.5, -(d - 2), 0.08, 3.2, 0.08, '#dddddd'); box(P, x + fx + 0.6 * Math.sign(fx), y + 6.6, -(d - 2), 1.2, 0.7, 0.04, fx < 0 ? '#2a63e8' : '#ffd23f'); }
    }
    // Down the landing hill.
    const hillPt = (u, d) => { const x = center(d) + u; return [x, height(x, d), d]; };
    const line = (s0, color, w) => { // A coloured line across the hill.
      const d = JUMP_LIP + s0;
      for (let u = -12; u < 12; u += 2) { const a = hillPt(u, d), b = hillPt(u + 2, d); quad([a[0], a[1] + 0.06, -(d - w)], [b[0], b[1] + 0.06, -(d - w)], [b[0], b[1] + 0.06, -(d + w)], [a[0], a[1] + 0.06, -(d + w)], color); }
    };
    pos.length = 0; col.length = 0;
    line(JUMP_K, '#e8333a', 0.35); line(JUMP_HS, '#2a63e8', 0.35);
    for (let sd = 30; sd <= JUMP_HS + 20; sd += 10) if (sd !== JUMP_K && sd !== JUMP_HS) line(sd, '#c9d4e6', 0.08);
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); lg.setAttribute('color', new T.Float32BufferAttribute(col, 3)); lg.computeVertexNormals();
    const lines = new T.Mesh(lg, S.rampMat); lines.receiveShadow = true; grp.add(lines);
    // Green spruce lines along both edges, and distance boards.
    for (let sd = 4; sd < JUMP_HILL + 10; sd += 2.5) for (const u of [-12.5, 12.5]) { const [x, y, d] = hillPt(u, JUMP_LIP + sd); box(P, x, y + 0.25, -d, 0.6, 0.5, 1.6, '#24563a'); }
    for (const sd of [60, 80, JUMP_K, JUMP_HS]) for (const u of [-14.5, 14.5]) {
      const [x, y, d] = hillPt(u, JUMP_LIP + sd), b = new T.Mesh(new T.BoxGeometry(1, 1, 1), S.distBoard(sd === JUMP_K ? 'K ' + sd : sd === JUMP_HS ? 'HS ' + sd : String(sd), sd === JUMP_K ? '#e8333a' : sd === JUMP_HS ? '#2a63e8' : '#1b2350'));
      b.position.set(x, y + 1.6, -d); b.scale.set(2.6, 1.3, 0.15); b.rotation.y = -Math.sign(u) * 0.5; b.castShadow = true; grp.add(b);
      box(P, x, y + 0.5, -d, 0.12, 1.0, 0.12, '#59606f');
    }
    // The judges' tower beside the hill.
    {
      const [x, y, d] = hillPt(-21, JUMP_LIP + 70);
      box(P, x, y + 6, -d, 4.5, 12, 4, '#e9e4d8'); box(P, x, y + 12.2, -d, 5.4, 0.4, 5, TRIM); box(P, x, y + 12.5, -d, 5.4, 0.2, 5, SNOWC);
      box(panes, x + 2.27, y + 10.3, -d, 0.05, 2.4, 3.6, '#ffffff');
      for (let yy = y + 2.5; yy < y + 9; yy += 3) box(panes, x + 2.27, yy, -d, 0.05, 1.2, 1.2, '#ffffff');
    }
    // The scoreboard at the bottom of the outrun, facing up the hill.
    {
      const [x, y, d] = hillPt(17, JUMP_LIP + JUMP_HILL - 10);
      for (const s2 of [-1, 1]) box(P, x + s2 * 3.6, y + 3.5, -d, 0.4, 7, 0.4, '#59606f');
      const board = new T.Mesh(new T.BoxGeometry(8, 4, 0.4), [S.legMat, S.legMat, S.legMat, S.legMat, S.sjBoard.mat, S.legMat]);
      board.position.set(x, y + 6, -d); board.rotation.y = 0.35; board.castShadow = true; grp.add(board);
    }
    const body = new T.Mesh(merged(P), S.houseMat); body.castShadow = body.receiveShadow = true; grp.add(body);
    grp.add(new T.Mesh(merged(panes), S.winMat), new T.Mesh(merged(lamps), S.lampMat));
    return grp;
  }
  // A sign with big text on it, for the ski jump's distance boards and scoreboard.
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
    g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 3; i++) { g.fillStyle = i === 1 ? '#ffffff' : '#7fe3ff'; g.fillText(i === 1 ? word : '★  ★  ★', 170 + i * 342, 34); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }

  let LAMP_ON = null, TMP_C = null;
  function dropMesh(m) { S.scene.remove(m); m.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }

  // Text on the game screen, with a soft shadow.
  const text = (str, x, y, size, color, align) => {
    ctx.font = font(size); ctx.textAlign = align;
    ctx.fillStyle = 'rgba(20,24,40,0.45)'; ctx.fillText(str, x + 2, y + 2);
    ctx.fillStyle = color; ctx.fillText(str, x, y);
  };
  const store = Arcade.store || { get: () => null, set() {} };
  const lerp = (a, b, k) => a + (b - a) * k;
  const turnTo = (a, b, k) => a + (((((b - a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI) * k; // From one angle to another, the short way round.

  // A box with round corners. line: its edge.
  function box(r, fill, line, rad = 8, lw = 2) {
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(r.x, r.y, r.w, r.h, rad); else ctx.rect(r.x, r.y, r.w, r.h);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (line) { ctx.strokeStyle = line; ctx.lineWidth = lw; ctx.stroke(); }
  }
  // A button of a menu. main: the one most people want. on: picked with the keys.
  function button(b, on, size = 9) {
    box(b, b.main ? '#ffd75e' : 'rgba(18,24,48,0.8)', on ? '#ffffff' : b.main ? null : 'rgba(127,227,255,0.6)', 7);
    ctx.font = font(size); const w = ctx.measureText(b.label).width; if (w > b.w - 10) size = Math.max(5, Math.floor(size * (b.w - 10) / w));
    ctx.font = font(size); ctx.textAlign = 'center'; ctx.fillStyle = b.main ? '#1b2140' : '#7fe3ff'; ctx.fillText(b.label, b.x + b.w / 2, b.y + (b.h - size) / 2 + 1);
  }
  const within = (p, r, m = 0) => p.x >= r.x - m && p.x <= r.x + r.w + m && p.y >= r.y - m && p.y <= r.y + r.h + m;
  // Words in lines of at most n letters.
  function wrap(str, n) {
    const out = ['']; for (const w of str.split(' ')) { const l = out[out.length - 1]; if (l && l.length + 1 + w.length > n) out.push(w); else out[out.length - 1] = l ? l + ' ' + w : w; }
    return out;
  }
  const medalIcon = (lvl, x, y, size) => icon(ctx, 'medal', x, y, size, null, lvl ? { y: MEDAL_COL[lvl], o: ['', '#a8622f', '#8f9bb0', '#e09a1a'][lvl], w: '#ffffff' } : { y: 'rgba(255,255,255,0.13)', o: 'rgba(255,255,255,0.13)', w: 'rgba(255,255,255,0.13)', b: 'rgba(255,255,255,0.1)', r: 'rgba(255,255,255,0.1)' });
  // Saves a picture as a file, or hands it to the phone's share menu.
  function savePicture(blob, name) {
    if (!blob) return;
    const file = 'endless-ski-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.jpg';
    try {
      const f = new File([blob], file, { type: 'image/jpeg' });
      if (coarse && navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f] }).catch(() => {}); return; }
    } catch (e) {}
    const a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = file; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  // The lodge's wall: thick round logs, darker towards the edges of the room.
  function lodgeWall(g, w, h) {
    const lh = 34;
    for (let y = 0, k = 0; y < h; y += lh, k++) {
      const gr = g.createLinearGradient(0, y, 0, y + lh); gr.addColorStop(0, '#6b4327'); gr.addColorStop(0.3, '#8f5f39'); gr.addColorStop(0.75, '#65401f'); gr.addColorStop(1, '#2c180c');
      g.fillStyle = gr; g.fillRect(0, y, w, lh); g.lineWidth = 1;
      for (let i = 0; i < 7; i++) { const x = hash(i, k) * w, l = 40 + hash(i + 9, k) * 160, yy = y + 6 + hash(i + 20, k) * (lh - 14); g.strokeStyle = i % 2 ? 'rgba(40,20,8,0.28)' : 'rgba(255,220,170,0.1)'; g.beginPath(); g.moveTo(x, yy); g.quadraticCurveTo(x + l / 2, yy + 3, x + l, yy); g.stroke(); }
      if (k % 2) { const x = hash(k, 77) * w; g.fillStyle = 'rgba(50,26,12,0.5)'; g.beginPath(); g.ellipse(x, y + lh / 2, 9, 6, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(30,14,6,0.6)'; g.stroke(); }
    }
    const glow = g.createRadialGradient(w / 2, h * 0.45, h * 0.1, w / 2, h * 0.45, Math.max(w, h) * 0.75); glow.addColorStop(0, 'rgba(255,190,100,0.16)'); glow.addColorStop(1, 'rgba(10,4,0,0.62)'); g.fillStyle = glow; g.fillRect(0, 0, w, h);
  }
  // A dark wooden board. on: picked.
  function plank(b, on) { box(b, on ? 'rgba(74,44,22,0.94)' : 'rgba(38,22,12,0.86)', on ? '#ffd75e' : '#a8743f', 8, on ? 3 : 2); }
  // A small picture of something to wear, in a square of size s. Not yours yet: only its shape.
  function gearPic(slot, it, x, y, s, ok) {
    const g = ctx, cx = x + s / 2, dark = 'rgba(0,0,0,0.42)'; g.save(); g.beginPath();
    if (slot === 'jacket') { g.moveTo(cx - s * 0.14, y + s * 0.06); g.lineTo(cx + s * 0.14, y + s * 0.06); g.lineTo(x + s * 0.8, y + s * 0.16); g.lineTo(x + s * 0.98, y + s * 0.72); g.lineTo(x + s * 0.82, y + s * 0.78); g.lineTo(x + s * 0.76, y + s * 0.5); g.lineTo(x + s * 0.76, y + s * 0.94); g.lineTo(x + s * 0.24, y + s * 0.94); g.lineTo(x + s * 0.24, y + s * 0.5); g.lineTo(x + s * 0.18, y + s * 0.78); g.lineTo(x + s * 0.02, y + s * 0.72); g.lineTo(x + s * 0.2, y + s * 0.16); }
    else if (slot === 'pants') { g.moveTo(x + s * 0.24, y + s * 0.06); g.lineTo(x + s * 0.76, y + s * 0.06); g.lineTo(x + s * 0.84, y + s * 0.94); g.lineTo(x + s * 0.58, y + s * 0.94); g.lineTo(cx, y + s * 0.36); g.lineTo(x + s * 0.42, y + s * 0.94); g.lineTo(x + s * 0.16, y + s * 0.94); }
    else if (slot === 'hat') { g.arc(cx, y + s * 0.6, s * 0.36, Math.PI, 0); g.lineTo(x + s * 0.86, y + s * 0.82); g.lineTo(x + s * 0.14, y + s * 0.82); }
    else if (slot === 'lens') { g.ellipse(cx, y + s * 0.5, s * 0.46, s * 0.27, 0, 0, 7); }
    else { for (const o of [0.2, 0.56]) { g.moveTo(x + s * o, y + s * 0.94); g.lineTo(x + s * o, y + s * 0.16); g.quadraticCurveTo(x + s * (o + 0.12), y - s * 0.02, x + s * (o + 0.24), y + s * 0.16); g.lineTo(x + s * (o + 0.24), y + s * 0.94); } }
    g.closePath();
    if (!ok) { g.fillStyle = dark; g.fill(); g.restore(); return; }
    if (it.pat && T) { g.save(); g.clip(); g.drawImage(patTex(it.pat, it.c).image, x, y, s, s); g.restore(); } else { g.fillStyle = it.c[0]; g.fill(); }
    if (slot === 'lens') { if (it.rainbow) { const gr = g.createLinearGradient(x, y, x + s, y); ['#ff4d4d', '#ffd23f', '#3ee07a', '#3b8cff', '#c05bff'].forEach((c, i) => gr.addColorStop(i / 4, c)); g.fillStyle = gr; g.fill(); } g.lineWidth = s * 0.07; g.strokeStyle = '#15161c'; g.stroke(); g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(cx - s * 0.16, y + s * 0.41, s * 0.12, s * 0.05, -0.4, 0, 7); g.fill(); g.restore(); return; }
    if (slot === 'hat') {
      if (it.type === 'helmet') { g.fillStyle = it.c[1]; g.fillRect(cx - s * 0.05, y + s * 0.24, s * 0.1, s * 0.36); } else { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x + s * 0.14, y + s * 0.68, s * 0.72, s * 0.14); if (it.pom) { g.fillStyle = it.pom; g.beginPath(); g.arc(cx, y + s * 0.18, s * 0.11, 0, 7); g.fill(); } }
      const top = it.top || (it.ears && 'cat');
      if (top) {
        g.fillStyle = g.strokeStyle = { moose: '#d8b07a', deer: '#d8b07a', fox: it.c[0], viking: '#f4f1ea', cap: '#1f2740', puffin: '#ff7a1a', cat: it.c[0] }[top]; g.lineWidth = s * 0.07; g.lineCap = 'round';
        for (const d of [-1, 1]) {
          g.beginPath();
          if (top === 'moose' || top === 'deer') { g.moveTo(cx + d * s * 0.2, y + s * 0.32); g.lineTo(cx + d * s * 0.36, y + s * 0.12); g.moveTo(cx + d * s * 0.3, y + s * 0.2); g.lineTo(cx + d * s * 0.46, y + s * 0.2); g.moveTo(cx + d * s * 0.33, y + s * 0.16); g.lineTo(cx + d * s * 0.26, y + s * 0.03); g.stroke(); }
          else if (top === 'viking') { g.moveTo(cx + d * s * 0.32, y + s * 0.5); g.quadraticCurveTo(cx + d * s * 0.52, y + s * 0.4, cx + d * s * 0.44, y + s * 0.14); g.stroke(); }
          else if (top === 'fox' || top === 'cat') { g.moveTo(cx + d * s * 0.32, y + s * 0.42); g.lineTo(cx + d * s * 0.28, y + s * 0.06); g.lineTo(cx + d * s * 0.08, y + s * 0.28); g.fill(); }
        }
        if (top === 'cap') { g.beginPath(); g.moveTo(cx, y + s * 0.08); g.lineTo(x + s, y + s * 0.26); g.lineTo(cx, y + s * 0.42); g.lineTo(x, y + s * 0.26); g.fill(); g.strokeStyle = '#ffd23f'; g.lineWidth = s * 0.05; g.beginPath(); g.moveTo(x + s * 0.86, y + s * 0.3); g.lineTo(x + s * 0.86, y + s * 0.56); g.stroke(); }
        if (top === 'puffin') { g.beginPath(); g.moveTo(cx - s * 0.1, y + s * 0.5); g.lineTo(cx + s * 0.1, y + s * 0.5); g.lineTo(cx, y + s * 0.8); g.fill(); }
      }
      g.lineCap = 'butt';
    }
    g.restore();
  }
  // A picture from the wall, ready to draw. Each one is only opened once.
  const PICS = new Map();
  function pic(src) { let p = PICS.get(src); if (!p) { p = new Image(); p.src = src; if (PICS.size > 12) PICS.clear(); PICS.set(src, p); } return p; }

  /* ---------- The ghost ----------
     Your best run on this device, in "arcade:ski-ghost": { v, seed, wx, score, m, ride, s }. seed makes the same mountain again and wx
     is the weather it starts with. s is the run itself, GHOST_HZ steps a second and GHOST_N whole numbers for every step (see
     record() in the game), written as text: how far you came (cm), how far you are from the middle (cm), how high over the
     snow (cm), which way you face and how far you have flipped (thousandths), the points you made (tens) and how you stand. */
  function readGhost() {
    try {
      const g = JSON.parse(localStorage.getItem('arcade:ski-ghost'));
      if (!g || g.v !== GHOST_V) return null;
      const b = atob(g.s), n = new Int16Array(b.length >> 1);
      for (let i = 0; i < n.length; i++) n[i] = b.charCodeAt(i * 2) | (b.charCodeAt(i * 2 + 1) << 8);
      return n.length >= GHOST_N * 2 ? { ...g, s: n } : null;
    } catch (e) { return null; }
  }
  let ghost = readGhost();
  Arcade.on('own', () => { ghost = readGhost(); });
  function saveGhost(g) {
    ghost = g;
    let b = ''; for (const n of g.s) b += String.fromCharCode(n & 255, (n >> 8) & 255);
    try { localStorage.setItem('arcade:ski-ghost', JSON.stringify({ ...g, s: btoa(b) })); } catch (e) {}
  }
  // The last photos, newest first, in "arcade:ski-photos": { s: the picture, n: the trick, m: how far down the mountain }.
  const readPhotos = () => { try { const p = JSON.parse(localStorage.getItem('arcade:ski-photos')); return Array.isArray(p) ? p.filter((q) => q && typeof q.s === 'string').slice(0, PHOTOS) : []; } catch (e) { return []; } };
  let photos = readPhotos();
  Arcade.on('own', () => { photos = readPhotos(); });
  // A browser short of room keeps fewer of them.
  function savePhotos() { for (let n = photos.length; n >= 0; n--) try { localStorage.setItem('arcade:ski-photos', JSON.stringify(photos.slice(0, n))); return; } catch (e) {} }

  /* ---------- The game ---------- */
  const ski = {
    get W() { if (!locked || !ski.go) { // Until you drop in, a phone that is turned gets the other shape.
      const wide = window.innerWidth > window.innerHeight; W = wide ? 640 : 450; H = wide ? 360 : 600; } return W; },
    get H() { return H; },
    color: 'var(--violet)', title: 'Endless Ski', label: 'Score',
    ownQuality: 1, lowest: false, // The shell leaves the picture quality to this game (see setQuality()); lowest: it can't go lighter.
    twoThumbs: 'steer', // Swapping thumbs keeps you steering: when one lifts and the other is still down, that one takes over.
    quietScore: true, // The score goes up every metre, so coins and jumps get their own sounds instead.
    intro: 'Pick skis or a snowboard and your outfit, start with a ski jump, then ski down an endless 3D terrain park. Grind rails, fly out of the halfpipe, ski over the village rooftops, and grab, spin and flip off everything. Win slaloms and trick contests, look out for moose, and race the ghost of your best run. Ski school, your trick book and your medals are in the mountain lodge. Stay off the fence.',
    hint: '<kbd>←</kbd> <kbd>→</kbd> to steer and spin. Hold <kbd>Space</kbd>, let go to jump. In the air: <kbd>W</kbd> <kbd>S</kbd> to flip, hold <kbd>1</kbd>-<kbd>9</kbd> or <kbd>E</kbd> to grab, <kbd>Z</kbd> for a shifty. On the snow: <kbd>W</kbd> tuck, <kbd>S</kbd> brake. <kbd>F</kbd> photo in a big jump, <kbd>V</kbd> camera, <kbd>P</kbd> pause. Phone: hold a side to steer, swipe up and lift to jump, swipe in the air to flip, hold GRAB to grab, tap it for a shifty, tap PHOTO in a big jump',

    // o.school: the number of a lesson, for its practice hill. o.ghost: race your ghost down the mountain of your best run.
    reset(o = {}) {
      if (failed && !T) load3d();
      this.bookRun(); // Started again in the middle of a run.
      locked = true; // Keep the screen shape until the game is closed.
      const les = o.school >= 0 ? LESSONS[o.school] : null;
      this.school = les ? { i: o.school, les, phase: 'how', got: 0, slips: 0, t: 0, end: -1, stars: 0, was: starsOf(les.id), sel: 0 } : null;
      this.rival = o.ghost && ghost ? this.wakeGhost() : null;
      BEND = les ? 0 : 1; ROUGH = les ? 0.3 : 1; PACE = les ? 700 : null;
      // Everything on a mountain comes from one number, so that your ghost can race you down the very same one.
      this.seed = this.rival ? ghost.seed : (Math.random() * 1e9) | 0;
      const dice = Arcade.seeded(this.seed);
      this.dice = (make) => Arcade.withRandom(dice, make);
      this.dice(() => { ph = ph.map(() => rand(0, 6.3)); SEED = (Math.random() * 1e9) | 0; }); DROPS = []; FLATS = [];
      this.wx0 = les ? 0 : this.rival ? ghost.wx : (store.get('ski-wx') | 0) % WEATHER.length; // The weather at the start: every run the next one.
      this.wxK = -1; this.wxT = 0;
      // The ski jump: its lip stands 4 m over the snow, and the in-run rises behind it. (Not in ski school.)
      this.sj = les ? null : { lipY: height(center(JUMP_LIP), JUMP_LIP) + 4, done: false, dist: null, mesh: null };
      this.jumpFlight = false;
      this.d = les ? PARK_AT + 3 : 0.5; this.x = center(this.d); this.vx = 0; this.v = 0;
      this.go = false; this.gateT = 3; this.locker = null; this.lodge = null; this.tapP = null; // Waiting at the top of the ski jump: see gate().
      this.photo = null; this.slowT = 0; this.flash = 0;
      this.units = []; this.events = []; this.ev = null; this.evJump = null; this.gaps = []; // Pieces of the practice hill, mountain events, open places in the fence.
      this.booked = false; this.topAir = 0; this.topV = 0; this.fresh = 0; this.dirty = false; this.rec = []; this.recD = this.recP = 0; this.beat = false; // For the trick book and the ghost.
      this.combos = []; this.jam = []; this.lineKinds = new Set(); this.lineSun = false;
      this.y = les ? height(this.x, this.d) : this.inrunY(this.d); this.vy = 0; this.air = false; this.airT = 0; this.spin = 0;
      this.flip = 0; this.sw = false; this.airSw = false; this.ollie = false; this.fromRail = false; this.jumpQ = 0; this.boost = 0; this.boostT = 0;
      this.swapT = 0; this.look = 0; this.up = this.down = false; this.flipTouch = 0;
      this.plan = []; this.planD = PARK_AT; this.order = []; this.sections = 0;
      this.chunks = []; this.nextChunk = les ? PARK_AT - CL : -CL; this.grind = null; this.grindT = 0; this.wasPark = !!les; this.bump = 0;
      this.lastG = this.y;
      this.parts = []; this.sparks = []; this.pops = []; this.trail = []; this.trailD = -1;
      this.coins = 0; this.bonus = 0; this.score = 0; this.t = 0; this.crash = null; this.shake = 0; this.sndT = 0; this.km = 0;
      this.left = this.right = this.touch = false; this.tx = W / 2; this.thumb = this.swiper = null; this.swipeT = -1;
      this.cam = null; this.lean = 0; this.edge = 0; this.crouch = 0.3; this.mult = 1; this.multT = 0; this.grab = ''; this.grabI = 0; this.grabSide = 1; this.gk = 0;
      this.pipeAir = null; this.pipeTilt = 0; this.stairFrom = null;
      // Charged jumps, grabs and park challenges (see CHARGE_T, GRAB_MIN and CHAL_PTS at the top).
      this.charging = false; this.charge = 0; this.jumpQc = 0; this.lipK = false; this.perfect = false;
      this.grabBy = null; this.grabWant = -1; this.grabOn = -1; this.grabHeldT = 0; this.grabs = []; this.grabCycle = 0; this.grabbed = 0; this.airs = 0;
      this.secs = []; this.sec = null; this.chalDone = 0; this.chalN = 0; this.grindSpun = false;
      this.shiftyT = -1; this.shiftyDir = 1; this.shifties = 0; this.tw = 0; this.btnT = -1; this.pitchLock = false; this.shiftyUsed = false;
      this.tucking = false; this.braking = false; this.brakeTouch = false; this.camMsg = 0;
      this.camK = clamp(store.get('ski-cam') | 0, 0, CAMS.length - 1);
      this.wallR = null; this.line = 0; this.lineT = 0; this.bestLine = 0; this.parkStart = 0;
      this.fallT = 0;
      this.villages = []; this.marks = []; this.onRoof = null; this.roofFrom = null; this.roofRunV = null;
      if (!les) this.fans(JUMP_LIP + 150, JUMP_LIP + 215, 3); // A crowd along the ski jump's outrun.
      if (this.rival && this.rival.m > PARK_AT + 40) this.at(this.rival.m, (ch) => ch.feats.push({ type: 'bestflag', m: this.rival.m, x: center(this.rival.m), u: 0, d: this.rival.m, len: 0 }));
      this.gen();
      if (S && S.ghost) { dropMesh(S.ghost.root); S.ghost = null; }
      if (S) { S.tiles.forEach((t) => { t.chunk = null; t.visible = false; }); S.feats.forEach(dropMesh); S.feats = []; S.built = ''; if (S.sjMesh) { dropMesh(S.sjMesh); S.sjMesh = null; } }
    },

    // Closing the game gives the 3D picture's memory back (see Arcade.free3d). draw() builds it again next time, on a new canvas.
    stop() {
      if (this.locker) this.closeLocker(); // Leaving the game from the locker keeps the new outfit.
      this.bookRun(); if (this.dirty) { this.dirty = false; saveBook(); }
      this.go = false; this.lodge = this.photo = null;
      locked = false; lastQ = null; if (T) failed = false; if (S) { forgetScene(); if (Arcade.free3d) Arcade.free3d(S.renderer); S = null; glCanvas = document.createElement('canvas'); }
    },

    key(e, down) {
      // Menus and photo mode take the keys first. A key that is let go is always let go of on the mountain too.
      if (this.photo) { if (down) { this.photoKey(e); return; } delete this.photo.k[e.code]; }
      else if (down && this.lodge) { this.lodgeKey(e); return; }
      else if (down && this.card()) { this.menuKey(e, this.schoolUI(), this.school); return; }
      if (e.code === 'KeyF' && down && !e.repeat) { this.photoStart(); return; }
      if (e.code === 'KeyV' && down && !e.repeat) { this.nextCam(); return; }
      if (!this.go) { if (down) this.gateKey(e); return; } // At the top of the ski jump, keys work the start gate and the locker.
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.left = down;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.right = down;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') { this.up = down; if (!down) this.pitchLock = false; }
      if (e.code === 'ArrowDown' || e.code === 'KeyS') { this.down = down; if (!down) this.pitchLock = false; if (down && !e.repeat) this.switchUp(); }
      if (e.code === 'KeyZ' && down && !e.repeat) this.shifty();
      if (e.code === 'Space') { if (down && !e.repeat) this.pressJump(); else if (!down) this.releaseJump(); }
      if (GRAB_KEYS[e.code] !== undefined && !(down && e.repeat)) this.grabInput(e.code, down, GRAB_KEYS[e.code]);
    },
    // Esc closes what is open here, before the game itself.
    esc() {
      if (this.photo) this.photoEnd();
      else if (this.locker) this.closeLocker();
      else if (this.school) this.leaveSchool();
      else if (this.lodge) { if (this.lodge.page === 'home') this.closeLodge(); else this.lodgeTo(this.lodge.page === 'photo' ? 'wall' : 'home'); }
      else return false;
      return true;
    },
    /* The menus (the lodge, the cards of the ski school, photo mode) are lists of buttons: { x, y, w, h, go, label, main }.
       M.sel is the one picked with the keys: an arrow key goes to the nearest one in its direction. */
    menuKey(e, list, M) {
      const dir = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }[e.code];
      M.sel = clamp(M.sel, 0, list.length - 1); M.keys = true;
      if (dir) {
        const a = list[M.sel], mid = (b) => [b.x + b.w / 2, b.y + b.h / 2], [ax, ay] = mid(a);
        let best = -1, near = Infinity;
        list.forEach((b, i) => {
          const [bx, by] = mid(b), along = (bx - ax) * dir[0] + (by - ay) * dir[1], across = Math.abs((bx - ax) * dir[1]) + Math.abs((by - ay) * dir[0]);
          if (i !== M.sel && along > 6 && along + across * 2.2 < near) { near = along + across * 2.2; best = i; }
        });
        if (best >= 0) { M.sel = best; snd.page(); if (list[best].pick) list[best].pick(); }
      } else if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) list[M.sel].go();
    },
    menuTap(list, M) {
      const p = this.tapP, i = p ? list.findIndex((b) => within(p, b, 3)) : -1;
      if (i < 0) return false;
      M.sel = i; M.keys = false; list[i].go(); return true;
    },
    // thumb is the finger that steers now, swiper the one whose swipe is charging a jump, flipping or braking. A swipe ends
    // when its own finger lifts, so a quick tap with the other thumb doesn't pop the jump (see also the end of this file).
    press(down, e) {
      if (this.photo) { this.photo.drag = down ? { x: null } : null; if (down) return; }
      this.touch = down && this.go && !this.card();
      if (down) { this.thumb = e ? e.pointerId : null; this.swipeT = -1; }
      else if (this.swiper === null || this.swiper === this.thumb) this.endSwipe();
    },
    endSwipe() { this.swiper = null; this.flipTouch = 0; this.brakeTouch = false; this.releaseJump(); },
    // Paused, or the phone took the finger away: a jump that was charging is dropped, not popped.
    cancel() { this.charging = false; this.charge = 0; this.endSwipe(); },
    // On a phone: swipe up and keep your finger down to charge a jump, lift it to pop. In the air, swipe up (front flip)
    // or down (back flip) and keep the finger down to keep flipping.
    swipe(dx, dy) {
      if (this.photo || this.lodge || this.card()) return;
      if (!this.go) { if (!this.locker && dy < -Math.abs(dx)) { this.drop(); this.swipeT = this.t; } return; }
      if (Math.abs(dy) < Math.abs(dx)) return;
      // A long swipe comes in as several short ones. When the first of them dropped in, or popped a jump at once (off the
      // ski jump or a rail), the rest of the same swipe must not go on into a front flip.
      if (dy < 0 && this.swipeT >= 0 && this.t - this.swipeT < 0.3) return;
      this.swiper = this.thumb;
      // The skis skip over tiny bumps all the time: a hair off the snow still counts as on it, or the swipe wouldn't jump.
      if (this.air && !this.grind && this.y - this.ground(this.x, this.d) > 0.1) this.flipTouch = dy < 0 ? 1 : -1;
      else if (dy < 0) { if (!this.charging) { this.pressJump(); if (!this.charging) this.swipeT = this.t; } }
      else { this.switchUp(); if (!this.grind) this.brakeTouch = true; } // Swipe down and hold on the snow: brake.
    },
    point(p) {
      const P = this.photo;
      if (P && P.drag && !P.shot) { // Dragging goes round the skier.
        if (P.drag.x !== null) { P.yaw -= (p.x - P.drag.x) * 0.009; P.pitch = clamp(P.pitch + (p.y - P.drag.y) * 0.007, -0.7, 1.35); }
        P.drag = { x: p.x, y: p.y };
      }
      this.tx = p.x; this.tapP = p;
    },
    tap() {
      const p = this.tapP, L = this.school; if (!p) return;
      if (this.photo) this.menuTap(this.photoUI(), this.photo);
      else if (this.lodge) this.menuTap(this.lodgeUI(), this.lodge);
      else if (this.card()) this.menuTap(this.schoolUI(), L);
      else if (L) { if (within(p, this.leaveBtn(), 6)) this.leaveSchool(); }
      else if (!this.go) this.gateTap(p);
    },

    /* ----- The start gate and the locker -----
       Every run starts standing at the top of the ski jump. The gate opens by itself after a 3 second countdown,
       or straight away with Space (or a tap). Open the locker first to change your outfit. */
    gateUpdate(dt) {
      if (this.lodge) { this.lodge.t += dt; return; }
      if (this.school) { this.school.t += dt; return; }
      if (this.locker) this.locker.t += dt;
      else if ((this.gateT -= dt) <= 0) return this.drop();
      const g = Math.ceil(this.gateT);
      if (!this.locker && g !== this.gateBeep) { this.gateBeep = g; if (g > 0 && g < 4) snd.note(g === 1 ? 660 : 520, 0.12, 'square', 0.03); }
    },
    drop() {
      if (this.go || !S) return;
      if (this.locker) this.closeLocker();
      this.lodge = null;
      this.go = true; this.v = 4; this.t = 0; snd.note(880, 0.3, 'square', 0.035);
      this.had = gearOpen(bestScore()).map((g) => g.it); // What was unlocked before this run (see finishNow).
      if (!this.rival) store.set('ski-wx', (this.wx0 + 1) % WEATHER.length);
    },
    gateKey(e) {
      const L = this.locker;
      if (!L) {
        if (e.code === 'KeyO' || e.code === 'KeyC') this.openLocker();
        else if (e.code === 'KeyL') this.openLodge();
        else if (e.code === 'KeyG') this.raceGhost();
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
    // row: the one to start on. back: the page of the lodge you came from, and go back to.
    openLocker(row = 0, back) { this.lodge = null; this.locker = { row, back, t: 0, o: Object.assign({}, outfit) }; snd.gate(); },
    // Your ghost waits at the top of its own mountain, the one of your best run.
    raceGhost() { if (!ghost) { snd.no(); return; } this.reset({ ghost: true }); snd.note(330, 0.5, 'triangle', 0.05, 0, 660); },
    // Leave the locker. Anything still locked goes back to what you had.
    closeLocker() {
      const L = this.locker; if (!L) return;
      for (const [slot] of SLOTS) if (!unlocked(pick(slot, L.o))) L.o[slot] = outfit[slot] | 0;
      outfit = L.o; saveOutfit(); this.locker = null; this.gateT = 3; this.gateBeep = 0;
      if (S) applyOutfit(S.skier);
      snd.gate();
      if (L.back) this.openLodge(L.back);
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
      if (!this.locker) {
        const y = H * 0.6, w = wide ? 150 : 168, h = wide ? 34 : 40, race = ghost && !this.rival;
        return { outfit: { x: W / 2 - w - 5, y, w, h }, lodge: { x: W / 2 + 5, y, w, h }, ghost: race ? { x: W / 2 - w - 5, y: y + h + 8, w: w * 2 + 10, h } : null };
      }
      const p = wide ? { x: W * 0.5, y: 14, w: W * 0.5 - 14, h: H - 28 } : { x: 10, y: H * 0.46, w: W - 20, h: H * 0.54 - 10 };
      const top = p.y + (wide ? 50 : 44), foot = 52, rh = Math.min(42, (p.h - (top - p.y) - foot - 8) / SLOTS.length);
      const rows = SLOTS.map((_, i) => ({ x: p.x + 8, y: top + i * rh, w: p.w - 16, h: rh - 4 }));
      const by = top + SLOTS.length * rh + 6;
      return { panel: p, rows, random: { x: p.x + 8, y: by, w: p.w / 2 - 12, h: 30 }, done: { x: p.x + p.w / 2 + 4, y: by, w: p.w / 2 - 12, h: 30 } };
    },
    gateTap(p) {
      const in_ = (r) => r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y - 4 && p.y <= r.y + r.h + 4, U = this.gateLayout();
      if (!this.locker) { if (in_(U.outfit)) this.openLocker(); else if (in_(U.lodge)) this.openLodge(); else if (in_(U.ghost)) this.raceGhost(); else this.drop(); return; }
      if (in_(U.done)) return this.closeLocker();
      if (in_(U.random)) return this.randomOutfit();
      // A row: the left part is its name, then tap the left half of the rest for the one before, the right half for the next.
      const i = U.rows.findIndex(in_), r = U.rows[i]; // One row: a tap between two rows must not change both.
      if (r) { this.locker.row = i; const mid = r.x + r.w * 0.3; if (p.x >= mid) this.change(i, p.x < (mid + r.x + r.w) / 2 ? -1 : 1); }
    },

    /* ----- The mountain lodge -----
       A warm hut next to the start gate with everything about you: the trick book, ski school, your clothes, your numbers, medals, the
       animals you met and your photos. lodge.page is the page that is open. Every page is a page_ function: it puts its buttons
       in a list with add(), and draws the rest itself when draw is true. */
    openLodge(page = 'home') {
      if (this.go || !S) return;
      if (this.locker) this.closeLocker();
      this.lodge = { page: 'home', t: 0, sel: 0, tab: 0, pick: 0, row: 0, keys: !coarse, photo: 0 };
      this.lodgeTo(page);
    },
    closeLodge() { this.lodge = null; this.gateT = 3; this.gateBeep = 0; snd.gate(); },
    lodgeTo(page) {
      const L = this.lodge, home = ['book', 'school', 'gear', 'numbers', 'medals', 'wall'].indexOf(L.page);
      Object.assign(L, { page, t: 0, tab: 0, pick: 0, row: 0, sel: page === 'home' ? Math.max(0, home) : page === 'numbers' || page === 'medals' ? 0 : page === 'photo' ? 1 : 1 });
      snd.page();
    },
    lodgeUI(draw) {
      const list = [], L = this.lodge, add = (b) => { list.push(b); return list.length - 1 === L.sel && L.keys; }; // True for the one picked with the keys.
      if (L.page !== 'home') { const b = { x: 12, y: 10, w: 74, h: 26, go: () => this.lodgeTo(L.page === 'photo' ? 'wall' : 'home'), label: 'BACK' }, on = add(b); if (draw) button(b, on, 8); }
      this['page_' + L.page](add, draw, W > H);
      return list;
    },
    lodgeKey(e) { this.menuKey(e, this.lodgeUI(), this.lodge); },
    drawLodge() {
      const L = this.lodge;
      ctx.drawImage(Arcade.cached('ski-lodge' + W, W, H, (g) => lodgeWall(g, W, H)), 0, 0, W, H);
      // The string of lights along the top beam.
      for (let i = 0, n = W > H ? 22 : 15; i < n; i++) {
        const x = (i + 0.5) * W / n, y = 4 + 5 * Math.sin((i % 4 + 0.5) / 4 * Math.PI), c = ['#ff6b6b', '#ffd75e', '#5ee08a', '#7fc4ff'][i % 4];
        ctx.globalAlpha = 0.65 + 0.35 * Math.sin(L.t * 2.4 + i * 1.9); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, 2.4, 0, 7); ctx.fill(); ctx.globalAlpha *= 0.25; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1; ctx.textBaseline = 'top';
      this.lodgeUI(true);
    },
    // A page's name at the top, and what it adds up to on the right.
    lodgeHead(name, sum) { text(name, W / 2, 17, 13, '#ffffff', 'center'); if (sum) text(sum, W - 14, 20, 8, '#ffd75e', 'right'); },
    page_home(add, draw, wide) {
      const cols = wide ? 3 : 2, gap = 10, x0 = 14, w = (W - x0 * 2 - gap * (cols - 1)) / cols, y0 = 46, h = wide ? 112 : 142, open = gearAll.filter((g) => unlocked(g.it)).length;
      if (draw) this.lodgeHead('MOUNTAIN LODGE');
      const tiles = [
        ['book', 'TRICK BOOK', tricksDone() + ' OF ' + ALL_TRICKS + ' TRICKS', () => this.lodgeTo('book')],
        ['school', 'SKI SCHOOL', stars() + ' OF ' + LESSONS.length * 3 + ' STARS', () => this.lodgeTo('school')],
        ['gear', 'OUTFITS', open + ' OF ' + gearAll.length + ' THINGS', () => this.lodgeTo('gear')],
        ['chart', 'MY NUMBERS', did('st', 'runs') + (did('st', 'runs') === 1 ? ' RUN' : ' RUNS'), () => this.lodgeTo('numbers')],
        ['medal', 'MEDALS', null, () => this.lodgeTo('medals')],
        ['moose', 'ANIMALS', animalsMet() + ' OF 3  +  ' + photos.length + (photos.length === 1 ? ' PHOTO' : ' PHOTOS'), () => this.lodgeTo('wall')],
      ];
      tiles.forEach(([pic, name, sub, go], i) => {
        const b = { x: x0 + (i % cols) * (w + gap), y: y0 + Math.floor(i / cols) * (h + gap), w, h, go }, on = add(b);
        if (!draw) return;
        plank(b, on);
        const size = wide ? 48 : 62, cx = b.x + w / 2; icon(ctx, pic, cx - size / 2, b.y + 9, size);
        text(name, cx, b.y + size + 19, 11, '#ffffff', 'center');
        if (sub) text(sub, cx, b.y + size + 37, 7, '#ffdf9e', 'center');
        else medalCount().forEach((n, k) => { const mx = cx - 52 + k * 38; medalIcon(3 - k, mx, b.y + size + 32, 15); text(String(n), mx + 18, b.y + size + 37, 7, '#ffdf9e', 'left'); });
      });
      const by = y0 + (6 / cols) * (h + gap), bh = Math.min(50, H - by - 12), bw = (W - x0 * 2 - gap) / 2;
      const g = { x: x0, y: by, w: bw, h: bh, go: () => this.raceGhost(), label: ghost ? 'RACE YOUR GHOST' : 'NO GHOST YET' }, a = { x: x0 + bw + gap, y: by, w: bw, h: bh, go: () => this.closeLodge(), label: 'SKI!', main: true };
      const on1 = add(g), on2 = add(a);
      if (!draw) return;
      box(g, 'rgba(20,24,52,0.82)', on1 ? '#ffd75e' : 'rgba(127,227,255,0.55)', 8);
      icon(ctx, 'ghost', g.x + 10, g.y + (bh - 28) / 2, 28, ghost ? null : 'rgba(255,255,255,0.2)');
      const tx = g.x + 46, long = bw < 230; text(ghost ? (long ? 'RACE A GHOST' : 'RACE YOUR GHOST') : 'NO GHOST YET', tx, g.y + bh / 2 - 12, long ? 8 : 10, ghost ? '#7fe3ff' : '#9aa8cc', 'left');
      text(ghost ? 'BEST RUN: ' + ghost.score.toLocaleString('en-US') : long ? 'SKI A RUN FIRST' : 'YOUR BEST RUN MAKES ONE', tx, g.y + bh / 2 + 5, long ? 6 : 7, '#c9d2ea', 'left');
      button(a, on2, 14);
    },
    page_numbers(add, draw, wide) {
      if (!draw) return;
      this.lodgeHead('MY NUMBERS');
      const n = (k) => did('st', k), num = (v) => Math.round(v).toLocaleString('en-US');
      const rows = [['RUNS', num(n('runs'))], ['SKIED IN ALL', (n('m') / 1000).toFixed(1) + ' KM'], ['BEST SCORE', num(bestScore())], ['LONGEST RUN', num(n('far')) + ' M'], ['TOP SPEED', num(n('spd')) + ' KM/H'], ['LONGEST AIR', n('air').toFixed(1) + ' S'],
        ['SKI JUMP RECORD', n('sj').toFixed(1) + ' M'], ['LONGEST LINE', 'x' + num(n('line'))], ['COINS', num(n('coins'))], ['CHALLENGES DONE', num(n('chal'))], ['SLALOM GATES', num(n('gates'))], ['GHOSTS BEATEN', num(n('ghosts'))]];
      const cols = wide ? 2 : 1, rh = wide ? 27 : 31, w = (W - 28 - (cols - 1) * 10) / cols, y0 = 46;
      plank({ x: 8, y: y0 - 4, w: W - 16, h: (12 / cols) * rh + 40 }, false);
      rows.forEach(([name, v], i) => {
        const x = 14 + Math.floor(i / (12 / cols)) * (w + 10), y = y0 + (i % (12 / cols)) * rh;
        if (i % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(x, y, w, rh); }
        text(name, x + 10, y + rh / 2 - 4, 8, '#ffdf9e', 'left'); text(v, x + w - 10, y + rh / 2 - 5, 10, '#ffffff', 'right');
      });
      // The best trick, all the way across.
      const by = y0 + (12 / cols) * rh + 4, [bp, bn] = book.bt, best = bp ? String(bn) : 'LAND ONE!';
      text('BEST TRICK', 24, by + 11, 8, '#ffdf9e', 'left');
      let size = 10; const room = W - 150 - (bp ? 90 : 20); ctx.font = font(size); while (size > 5 && ctx.measureText(best).width > room) ctx.font = font(--size);
      text(best, bp ? W - 104 : W - 24, by + 10 + (10 - size) / 2, size, '#ffd75e', 'right'); if (bp) text(num(bp), W - 24, by + 10, 10, '#ffffff', 'right');
      // How far you have skied in every weather.
      const wy = by + 42, wh = H - wy - 10, cw = (W - 16 - 4 * 6) / 5;
      WEATHER.forEach((q, i) => {
        const b = { x: 8 + i * (cw + 6), y: wy, w: cw, h: wh }, size2 = Math.min(56, wh - 34), m = did('wx', q.id); plank(b, false);
        icon(ctx, q.id, b.x + cw / 2 - size2 / 2, wy + 7, size2, m ? null : 'rgba(255,255,255,0.18)');
        text(q.name, b.x + cw / 2, wy + wh - 24, 7, '#ffdf9e', 'center'); text((m / 1000).toFixed(1) + ' KM', b.x + cw / 2, wy + wh - 13, 7, '#ffffff', 'center');
      });
    },
    page_medals(add, draw, wide) {
      if (!draw) return;
      const c = medalCount(), cols = wide ? 4 : 3, gap = 8, w = (W - 20 - gap * (cols - 1)) / cols, y0 = 46, h = (H - y0 - 10 - gap * (12 / cols - 1)) / (12 / cols);
      this.lodgeHead('MEDALS'); c.forEach((n, k) => { const x = W - 112 + k * 36; medalIcon(3 - k, x, 15, 14); text(String(n), x + 17, 19, 7, '#ffdf9e', 'left'); });
      MEDALS.forEach(([name, lvl, goals], i) => {
        const b = { x: 10 + (i % cols) * (w + gap), y: y0 + Math.floor(i / cols) * (h + gap), w, h }, l = lvl(), cx = b.x + w / 2, size = wide ? 42 : 58;
        plank(b, false); medalIcon(l, cx - size / 2, b.y + 5, size);
        text(name, cx, b.y + size + 10, 8, l ? MEDAL_COL[l] : '#ffffff', 'center');
        // What the next step takes.
        const goal = l < 3 ? wrap(goals[l], Math.floor((w - 8) / 7)) : ['ALL DONE!'];
        goal.slice(0, 2).forEach((g, k) => text(g, cx, b.y + size + 25 + k * 11, 7, l < 3 ? '#d9c7a8' : '#ffd75e', 'center'));
      });
    },
    page_book(add, draw, wide) {
      const L = this.lodge, rowsY = wide ? 78 : 112, tw = wide ? (W - 20 - 5 * 5) / 6 : (W - 20 - 2 * 6) / 3, P = TRICKS[L.tab];
      TRICKS.forEach((p, i) => {
        const b = { x: 10 + (wide ? i * (tw + 5) : (i % 3) * (tw + 6)), y: 44 + (wide ? 0 : Math.floor(i / 3) * 33), w: tw, h: wide ? 27 : 28 }, go = () => { if (L.tab !== i) snd.page(); L.tab = i; L.pick = 0; }, on = add({ ...b, go, pick: go });
        if (!draw) return;
        box(b, L.tab === i ? '#ffd75e' : 'rgba(40,24,14,0.85)', on ? '#ffffff' : L.tab === i ? null : '#a8743f', 6);
        ctx.font = font(8); ctx.textAlign = 'center'; ctx.fillStyle = L.tab === i ? '#3a2414' : '#ffdf9e'; ctx.fillText(p.name, b.x + tw / 2, b.y + 6);
        ctx.font = font(6); ctx.fillText(pageDone(p) + '/' + p.list.length, b.x + tw / 2, b.y + 17);
      });
      const cw = (W - 28) / 2, rh = wide ? 24 : 38, half = Math.ceil(P.list.length / 2);
      if (draw) { this.lodgeHead('TRICK BOOK', tricksDone() + '/' + ALL_TRICKS); box({ x: 8, y: rowsY - 3, w: W - 16, h: 8 * rh + 6 }, '#f3e6c8', '#8a5a35', 6); ctx.fillStyle = 'rgba(120,80,40,0.25)'; ctx.fillRect(W / 2 - 1, rowsY, 2, 8 * rh); }
      P.list.forEach(([k, name], i) => {
        const b = { x: 12 + Math.floor(i / half) * (cw + 4), y: rowsY + (i % half) * rh, w: cw, h: rh - 2 }, go = () => { L.pick = i; }, on = add({ ...b, go: () => { go(); snd.page(); }, pick: go });
        if (!draw) return;
        const n = landed(k), sel = L.pick === i;
        if (sel) box(b, 'rgba(255,190,60,0.45)', on ? '#c0622f' : null, 4);
        const my = b.y + b.h / 2; ctx.fillStyle = n ? '#2f9a55' : 'rgba(90,60,30,0.3)'; ctx.fillRect(b.x + 6, my - 5, 10, 10);
        if (n) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(b.x + 8, my); ctx.lineTo(b.x + 10.5, my + 2.5); ctx.lineTo(b.x + 14, my - 2.5); ctx.stroke(); }
        ctx.font = font(8); ctx.textAlign = 'left'; ctx.fillStyle = n ? '#3a2414' : '#a08a68'; ctx.fillText(P.combos && !n ? '?????' : name, b.x + 24, my - 4);
        if (n) { ctx.font = font(7); ctx.textAlign = 'right'; ctx.fillStyle = '#a8622f'; ctx.fillText('x' + n.toLocaleString('en-US'), b.x + b.w - 6, my - 3); }
      });
      if (!draw) return;
      // What the picked trick is and how it goes.
      const [k, name, how] = P.list[clamp(L.pick, 0, P.list.length - 1)], n = landed(k), pts = n ? Number(book.tr[k][1]) || 0 : 0, iy = rowsY + 8 * rh + 10, r = { x: 8, y: iy, w: W - 16, h: H - iy - 8 };
      plank(r, false);
      text(P.combos && !n ? '?????' : name, 20, iy + (wide ? 11 : 16), wide ? 11 : 13, n ? '#ffd75e' : '#ffffff', 'left');
      const hs = wide ? 7 : 9; wrap(how, Math.floor((W - 40 - (wide ? 170 : 0)) / hs)).forEach((l, i) => text(l, 20, iy + (wide ? 30 : 44) + i * (hs + 6), hs, '#ffdf9e', 'left'));
      const say = n ? 'LANDED ' + n.toLocaleString('en-US') + (n === 1 ? ' TIME' : ' TIMES') : 'NOT YET', y2 = wide ? iy + 13 : r.y + r.h - 18;
      text(say, wide ? W - 20 : 20, y2, wide ? 7 : 8, n ? '#8df0b0' : '#c9b48a', wide ? 'right' : 'left'); if (pts) text('BEST ' + pts.toLocaleString('en-US'), W - 20, wide ? y2 + 16 : y2, wide ? 7 : 8, '#ffffff', 'right');
    },
    page_school(add, draw, wide) {
      const cols = wide ? 4 : 3, gap = 8, w = (W - 20 - gap * (cols - 1)) / cols, y0 = 46, h = (H - y0 - 10 - gap * (12 / cols - 1)) / (12 / cols);
      if (draw) this.lodgeHead('SKI SCHOOL', stars() + '/' + LESSONS.length * 3 + (wide ? ' STARS' : ''));
      LESSONS.forEach((l, i) => {
        const b = { x: 10 + (i % cols) * (w + gap), y: y0 + Math.floor(i / cols) * (h + gap), w, h, go: () => this.toSchool(i) }, on = add(b), got = starsOf(l.id), cx = b.x + w / 2;
        if (!draw) return;
        plank(b, on); text(String(i + 1), b.x + 9, b.y + 9, 8, '#c9a06a', 'left');
        const name = wrap(l.name, Math.floor((w - 16) / 9)), ty = b.y + h * 0.3 - (name.length - 1) * 6; name.forEach((q, k) => text(q, cx, ty + k * 13, 9, '#ffffff', 'center'));
        for (let k = 0; k < 3; k++) icon(ctx, 'star', cx - 33 + k * 23, b.y + h * 0.6 - 2, 20, k < got ? null : 'rgba(255,255,255,0.14)');
        if (h > 100) text(got ? 'DONE' : 'START', cx, b.y + h - 16, 7, got ? '#8df0b0' : '#7fe3ff', 'center');
      });
    },
    // Everything to collect for the skier, row by row: a little picture of each thing, and a lock on what you don't have yet.
    page_gear(add, draw, wide) {
      const L = this.lodge, size = wide ? 30 : 40, step = wide ? 35.6 : 53.4, per = wide ? 15 : 8, y0 = 46; let y = y0;
      const [slot, k] = L.at || ['jacket', outfit.jacket | 0];
      if (draw) this.lodgeHead('OUTFITS', gearAll.filter((g) => unlocked(g.it)).length + '/' + gearAll.length);
      for (const sl of GEAR) {
        const list = OUTFIT[sl], label = SLOTS.find((q) => q[0] === sl)[1], x0 = wide ? 92 : 13, rows = Math.ceil(list.length / per);
        if (draw) { if (wide) { box({ x: 6, y: y - 2, w: W - 12, h: 40 }, 'rgba(30,18,10,0.6)', null, 6); text(label, 14, y + 14, 8, '#ffdf9e', 'left'); } else { box({ x: 6, y: y - 2, w: W - 12, h: rows * 44 + 16 }, 'rgba(30,18,10,0.6)', null, 6); text(label, 13, y + 2, 7, '#ffdf9e', 'left'); } }
        const top = wide ? y + 3 : y + 13;
        list.forEach((it, i) => {
          const b = { x: x0 + (i % per) * step, y: top + Math.floor(i / per) * 44, w: size, h: size }, go = () => { L.at = [sl, i]; }, on = add({ ...b, go: () => { go(); snd.page(); }, pick: go });
          if (!draw) return;
          const ok = unlocked(it), mine = (outfit[sl] | 0) === i;
          box(b, mine ? 'rgba(255,215,94,0.3)' : 'rgba(255,255,255,0.07)', on ? '#ffffff' : slot === sl && k === i ? '#ffd75e' : null, 6);
          gearPic(sl, it, b.x + 3, b.y + 3, size - 6, ok);
          if (!ok) icon(ctx, 'lock', b.x + size / 2 - 7, b.y + size / 2 - 7, 14);
        });
        y += wide ? 43 : rows * 44 + 19;
      }
      const it = OUTFIT[slot][k], ok = unlocked(it), worn = (outfit[slot] | 0) === k, r = { x: 6, y: y + 1, w: W - 12, h: H - y - 9 }, bw = wide ? 132 : 150, bh = Math.min(34, r.h - 14);
      const wear = { x: W - bw - 14, y: r.y + (wide ? (r.h - bh) / 2 : r.h - bh - 7), w: bw, h: bh, go: () => (ok && !worn ? this.wear(slot, k) : this.openLocker(SLOTS.findIndex((q) => q[0] === slot), 'gear')), label: ok && !worn ? 'WEAR IT' : 'TRY IT ON', main: true }, on = add(wear);
      if (!draw) return;
      plank(r, false); const ps = wide ? Math.min(58, r.h - 12) : 44; gearPic(slot, it, 16, r.y + (r.h - ps) / 2, ps, true);
      text(it.name, 26 + ps, r.y + (wide ? r.h / 2 - 17 : 14), 11, ok ? '#ffffff' : '#c9b48a', 'left');
      wrap(ok ? (worn ? 'YOU WEAR IT' : 'YOURS') : howTo(it), Math.floor((W - 40 - ps - (wide ? bw + 10 : 0)) / 7)).slice(0, 2).forEach((l, i) => text(l, 26 + ps, r.y + (wide ? r.h / 2 + 3 : 34) + i * 12, 7, ok ? '#8df0b0' : '#ff9d8a', 'left'));
      button(wear, on, 9);
    },
    wear(slot, k) { outfit[slot] = k; saveOutfit(); if (S) applyOutfit(S.skier); snd.gate(); },
    // The animals you met, and your photos.
    page_wall(add, draw, wide) {
      const y0 = 46;
      if (draw) this.lodgeHead('ANIMALS AND PHOTOS');
      Object.keys(ANIMALS).forEach((kind, i) => {
        const b = wide ? { x: 10, y: y0 + i * 102, w: 190, h: 94 } : { x: 10 + i * 145, y: y0 + 4, w: 140, h: 142 }, n = did('wl', kind);
        if (!draw) return;
        plank(b, false); const size = wide ? 62 : 72;
        icon(ctx, kind, wide ? b.x + 12 : b.x + 70 - size / 2, wide ? b.y + 16 : b.y + 14, size, n ? null : 'rgba(0,0,0,0.45)');
        const tx = wide ? b.x + 86 : b.x + 70, al = wide ? 'left' : 'center', ty = wide ? b.y + 24 : b.y + 96, name = wrap(n ? ANIMALS[kind].name : '?????', 7);
        name.forEach((l, j) => text(l, tx, ty + j * 13, 9, '#ffffff', al)); text(n ? 'MET ' + n + 'x' : 'NOT YET', tx, ty + name.length * 13 + 5, 7, n ? '#8df0b0' : '#c9b48a', al);
      });
      const px = wide ? 210 : 10, py = wide ? y0 : y0 + 158, cols = 2, gap = 8, w = (W - px - 10 - gap) / cols, h = (H - py - 10 - gap * 2) / 3;
      for (let i = 0; i < PHOTOS; i++) {
        const b = { x: px + (i % cols) * (w + gap), y: py + Math.floor(i / cols) * (h + gap), w, h }, p = photos[i], on = p ? add({ ...b, go: () => { this.lodgeTo('photo'); this.lodge.photo = i; } }) : false;
        if (!draw) continue;
        if (!p) { box(b, 'rgba(0,0,0,0.25)', 'rgba(201,160,106,0.5)', 4, 1.5); icon(ctx, 'camera', b.x + w / 2 - 12, b.y + h / 2 - 22, 24, 'rgba(255,255,255,0.22)'); text(i ? 'EMPTY' : 'PRESS ' + (coarse ? 'PHOTO' : 'F') + ' IN A JUMP', b.x + w / 2, b.y + h / 2 + 10, 7, '#c9b48a', 'center'); continue; }
        box(b, '#f7f3ea', on ? '#ffd75e' : null, 3, 3);
        const im = pic(p.s), iw = w - 10, ih = h - 24; if (im.width) { const k = Math.max(iw / im.width, ih / im.height), sw = iw / k, sh = ih / k; ctx.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, b.x + 5, b.y + 5, iw, ih); }
        ctx.fillStyle = '#3a2414'; ctx.textAlign = 'center'; let fs = 7; ctx.font = font(fs); while (fs > 5 && ctx.measureText(p.n).width > w - 12) ctx.font = font(--fs); ctx.fillText(p.n, b.x + w / 2, b.y + h - 13);
      }
    },
    page_photo(add, draw, wide) {
      const p = photos[this.lodge.photo]; if (!p) { this.lodge.page = 'wall'; return; }
      const im = pic(p.s), by = H - 46, save = { x: W / 2 - 80, y: by, w: 160, h: 36, go: () => { const b = atob(p.s.split(',')[1]), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); savePicture(new Blob([a], { type: 'image/jpeg' }), p.n); }, label: coarse ? 'SHARE' : 'SAVE', main: true }, on = add(save);
      if (!draw) return;
      if (im.width) {
        const k = Math.min((W - 60) / im.width, (by - 84) / im.height), w = im.width * k, h = im.height * k, x = W / 2 - w / 2, y = 44;
        box({ x: x - 7, y: y - 1, w: w + 14, h: h + 30 }, '#f7f3ea', null, 3); ctx.drawImage(im, x, y + 6, w, h);
        ctx.fillStyle = '#3a2414'; ctx.textAlign = 'center'; let fs = 9; ctx.font = font(fs); while (fs > 5 && ctx.measureText(p.n).width > w - 6) ctx.font = font(--fs); ctx.fillText(p.n, W / 2, y + h + 13);
      }
      button(save, on, 10);
    },

    /* ----- The mountain ahead ----- */
    gen() {
      while (this.nextChunk < this.d + CL * (CHUNKS - 1)) { this.chunks.push(this.dice(() => this.makeChunk(this.nextChunk))); this.nextChunk += CL; }
      while (FLATS.length && FLATS[0][1] < this.d - 200) FLATS.shift();
      while (this.chunks.length && this.chunks[0].d0 + CL < this.d - 45) this.chunks.shift(); // Kept a while behind you, so long things (like the street stairs) stay whole.
    },
    makeChunk(d0) {
      const ch = { d0, trees: [], forest: [], rocks: [], coins: [], feats: [], flags: [], crowd: [], speakers: [], booths: [], fence: [], lights: [], towers: [], snowmen: [], blocks: [], wild: [] };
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
    // A kicker, with coins up in the air where the jump goes. Side hits (hips) throw you towards the middle.
    kicker(ch, d, u, len, w, h, type, noCoins) {
      const f = { type, x: center(d) + u, u, d, len, w, h };
      ch.feats.push(f);
      if (noCoins) return;
      const v = cruise(d), a = Math.min(2 * h / len - SLOPE, 0.5) + SLOPE, side = type === 'hip' ? -Math.sign(u) * HIP_THROW : 0;
      for (let s = 4; s < 90; s += 4) {
        const dd = d + len + s, x = center(dd) + u + (side * s) / v;
        const up = h + a * s - ((G / 2) * s * s) / (v * v) + dropAt(dd) - dropAt(d + len); // Height above the snow where the jump goes.
        if (up < 0.8) break;
        ch.coins.push({ x, d: dd, y: height(x, dd) + up });
      }
    },
    // A rail (with a small kicker to pop onto it) or a box you can ride straight onto.
    // Shapes: rainbow (arches up), kink (steps down), down (flat then down), wave (up and down), snake (bends left
    // and right) and tube (a fat round pipe).
    rail(ch, d, u, len, box, shape) {
      const top = box ? 0.55 : shape === 'rainbow' ? 0.6 : shape === 'down' ? 1.25 : shape === 'wave' ? 0.85 : shape === 'tube' ? 0.75 : 0.95;
      const f = { type: box ? 'box' : 'rail', x: center(d) + u, u, d, len, top, w: box ? 0.6 : shape === 'tube' ? 0.3 : 0.12, shape };
      if (shape === 'snake') f.xAt = (dd) => center(dd) + u + 1.3 * Math.sin(2 * Math.PI * clamp((dd - d) / len, 0, 1));
      if (!box) this.kicker(ch, d - 4.4, u, 4, 1.3, shape === 'down' ? 1.3 : 1.05, 'kick', true);
      ch.feats.push(f);
      for (let s = 3; s < len; s += 3) { const dd = d + s; ch.coins.push({ x: railX(f, dd), d: dd, y: railTop(f, dd) + 0.9 }); }
      return f;
    },
    /* ----- The terrain park -----
       The park is planned ahead as a list of things to build, section after section. Each chunk then
       builds the things that lie in it. Sections: a rail garden, a jump line, a gap jump and wall rides,
       in a shuffled order, with the mega jump after every round of them. The mountain events (a slalom and a trick
       contest) are sections too, and now and then there is a quiet stretch where an animal crosses.
       In ski school the practice hill has only the things of the lesson, over and over. */
    park(ch, d0) {
      while (this.planD < d0 + CL + 80) {
        if (!inPark(this.planD)) { this.planD = PARK_AT; continue; }
        if (this.school) { this.units.push(this.planD); this.planD += this.sec_school(this.planD); continue; }
        if (!this.order.length) this.order = this.sections++ === 0 ? ['street', 'slalom', 'pipe', 'rails', 'contest', 'village', 'jumps', 'gap', 'walls', 'mega'] : ['rails', 'jumps', 'gap', 'walls', 'village', 'pipe', 'street', 'slalom', 'contest'].sort(() => Math.random() - 0.5).concat('mega');
        const type = this.order.shift(), len = this['sec_' + type](this.planD), list = CHALLENGES[type];
        // Each section gets a park challenge, from where its sign stands to where it ends.
        if (list) { const [text, kind, need] = list[(Math.random() * list.length) | 0]; this.secs.push({ type, a: this.planD, b: this.planD + len, text, kind, need, got: 0, done: false }); }
        this.planD += len + 12;
        // Then the snow rolls over a crest into a steeper pitch, a bit steeper the further you go, before the next section.
        const L = rand(38, 55);
        addDrop(this.planD - 10, this.planD - 10 + L, rand(0.13, 0.2) + 0.06 * level(this.planD), rand(6, 9), 16);
        this.planD += L - 14;
        if (type !== 'wild' && Math.random() < WILD_ODDS) this.order.unshift('wild');
      }
      const keep = [];
      for (const it of this.plan) { if (it.d >= d0 && it.d < d0 + CL) it.make(ch); else if (it.d >= d0 + CL) keep.push(it); }
      this.plan = keep;
      if (inPark(d0) || inPark(d0 + CL)) this.parkEdges(ch, d0);
    },
    // Queue something to build at d.
    at(d, make) { this.plan.push({ d, make }); },
    // Roughly how far past the lip you come down off a kicker, at this point's cruising speed (a bit more with a boost).
    landDist(len, h, d) {
      const v = cruise(d) * 1.15, a = Math.min(2 * h / len - SLOPE, 0.5) + SLOPE;
      return (a + Math.sqrt(a * a + 2 * G * h / (v * v))) * v * v / G * 0.8;
    },
    /* A landing hill behind a kicker's lip, for a jump that would come down about L metres past it on the plain slope:
       a short table, a knuckle, then a landing e steeper than the run that eases back out. Returns how far past the lip it ends. */
    landHill(lip, L, e) { addDrop(lip + 0.3 * L, lip + 2.2 * L, e, 0.45 * L, 0.7 * L); return 2.2 * L; },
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
      const r = Math.random(), shape = ['down', 'wave', 'snake', 'tube'][(Math.random() * 4) | 0];
      this.at(d, (ch) => {
        if (r < 0.14) this.rail(ch, d, u, rand(13, 18), false);
        else if (r < 0.26) this.rail(ch, d, u, rand(10, 14), true);
        else if (r < 0.36) this.rail(ch, d, u, rand(14, 18), false, 'rainbow');
        else if (r < 0.46) this.rail(ch, d, u, rand(15, 19), false, 'kink');
        else if (r < 0.64) this.rail(ch, d, u, rand(14, 18), false, shape);
        else if (r < 0.86 || !inner) this.kicker(ch, d, u, 8, 2.2, 2.6, 'kick');
        else this.kicker(ch, d, u, 11, 2.8, 4.2, 'big');
      });
    },
    hip(d, side) { this.at(d, (ch) => this.kicker(ch, d, side * (FLOOR - 5.5), 6, 2.4, 1.8, 'hip')); },
    /* The slalom, an event. Its start gate stands to one side: ski through it and the race is on, ski past it and nothing happens.
       Then 12 gates, left and right in turn, as far apart as you need at the speed you have here. */
    sec_slalom(d) {
      const side = Math.random() < 0.5 ? -1 : 1, E = { type: 'slalom', d: d + 18, u: side * 9, state: 0, gates: [], got: 0, missed: 0 };
      const sp = Math.max(18, cruise(d) * 1.15), at0 = E.d + sp * 2;
      this.at(E.d, (ch) => ch.feats.push({ type: 'evgate', ev: E, x: center(E.d) + E.u, u: E.u, d: E.d, len: 0 }));
      this.fans(E.d - 8, E.d + 6, 2);
      for (let k = 0; k < 12; k++) {
        const gd = at0 + k * sp, u = side * (k % 2 ? -1 : 1) * rand(3.4, 4.8), G2 = { d: gd, u, hw: 3, state: 'idle' };
        E.gates.push(G2);
        this.at(gd, (ch) => ch.feats.push({ type: 'sgate', gate: G2, k, x: center(gd) + u, u, d: gd, len: 0, hw: G2.hw }));
      }
      const fd = at0 + 12 * sp - sp * 0.3;
      E.end = fd; FLATS.push([d - 4, fd + 20]);
      this.sign(fd, 'FINISH', { half: 11, tall: 8 }); this.fans(fd - 14, fd + 8, 2); this.speakers(fd + 2);
      // Boxes and rails along both edges, for who skis past.
      for (let bd = at0; bd < fd - 25; bd += 46) { const b2 = bd, box = Math.random() < 0.5; this.at(b2, (ch) => { this.rail(ch, b2, -19, 14, box); this.rail(ch, b2, 19, 14, !box); }); }
      this.events.push(E);
      return fd + 16 - d;
    },
    /* The trick contest, an event with the same kind of start gate. Then three kickers, and three judges who give points
       for every jump (see judge()). Who skis past the gate can jump the kickers all the same. */
    sec_contest(d) {
      const side = Math.random() < 0.5 ? -1 : 1, E = { type: 'contest', d: d + 18, u: side * 8.5, state: 0, kicks: [], marks: [], names: [] };
      this.at(E.d, (ch) => ch.feats.push({ type: 'evgate', ev: E, x: center(E.d) + E.u, u: E.u, d: E.d, len: 0 }));
      this.fans(E.d - 8, E.d + 6, 2);
      let k = E.d + Math.max(44, cruise(d) * 2.1);
      for (const [i, [len, w, h, e]] of [[11, 3.4, 4.2, 0.32], [13, 3.6, 5, 0.35], [15, 3.8, 5.9, 0.38]].entries()) {
        const kd = k, L = this.landDist(len, h, kd);
        E.kicks.push({ a: kd, b: kd + len + 1.6 * L });
        this.at(kd, (ch) => { this.kicker(ch, kd, 0, len, w, h, 'big'); const f = ch.feats[ch.feats.length - 1]; f.ev = E; f.evI = i; });
        if (i === 1) { const jd = kd + len + L; this.at(jd, (ch) => { const x = center(jd) - side * (FLOOR + 5); ch.feats.push({ type: 'judges', x, u: -side * (FLOOR + 5), d: jd, len: 0, y: height(x, jd), side: -side }); }); }
        this.fans(kd + len, kd + len + 1.4 * L, i === 1 ? 2 : 1);
        k += len + this.landHill(kd + len, L, e) + 14;
      }
      E.end = k;
      this.sign(k, 'FINISH', { half: 11, tall: 8 }); this.speakers(k + 2);
      this.events.push(E);
      return k + 14 - d;
    },
    // A quiet stretch with a warning sign, where a moose or a herd of reindeer crosses, or an arctic fox runs along with you.
    sec_wild(d) {
      const r = Math.random(), kind = r < 0.36 ? 'moose' : r < 0.7 ? 'fox' : 'deer', side = Math.random() < 0.5 ? -1 : 1, wd = d + (kind === 'fox' ? 30 : 82);
      const W2 = { kind, side, d: wd, t: 0, on: false, told: false, met: false, aim: rand(-6, 6), list: [] };
      if (kind === 'moose') W2.list.push({ u: -side * (FLOOR - 4.5), dd: 0 });
      else if (kind === 'fox') W2.list.push({ u: -side * rand(1, 4), dd: 0 });
      else for (let i = 0; i < 7; i++) W2.list.push({ u: -side * (FLOOR - 4 + i * 3.5), dd: (i % 2 ? 3 : -3) + rand(-1, 1) });
      for (const o of W2.list) { o.ph = rand(0, 6.3); o.x = center(wd + o.dd) + o.u; o.d = wd + o.dd; o.y = height(o.x, o.d); o.h = kind === 'fox' ? 0 : -side * Math.PI / 2; o.walk = o.ph; o.v = 0; }
      if (kind !== 'fox') this.gaps.push([wd - 10, wd + 10]); // The fence is open where they cross.
      this.at(d + 8, (ch) => { for (const s2 of [-1, 1]) ch.feats.push({ type: 'wildsign', kind, x: center(d + 8) + s2 * (FENCE - 0.3), u: s2 * FENCE, d: d + 8, len: 0 }); });
      this.at(wd, (ch) => ch.wild.push(W2));
      return 118;
    },
    // One piece of the practice hill: what the lesson is about, with room before it to get ready.
    sec_school(d) {
      const on = LESSONS[this.school.i].on;
      if (this.units.length === 1) this.sign(d + 16, 'SKI SCHOOL', { half: 10, tall: 7.5 });
      for (const side of [-1, 1]) { const sd = d + rand(4, 20), u = side * rand(17, 21); this.at(sd, (ch) => { const x = center(sd) + u; ch.snowmen.push({ x, d: sd, y: height(x, sd), r: rand(-0.4, 0.4) }); }); }
      if (on === 'open') { // Coins in little arches, to hop through.
        this.at(d + 34, (ch) => { for (let k = 0; k <= 5; k++) { const cd = d + 34 + k * 2.4, x = center(cd); ch.coins.push({ x, d: cd, y: height(x, cd) + 1 + 1.5 * Math.sin((k / 5) * Math.PI) }); } });
        return 44;
      }
      if (on === 'rail') {
        const rd = d + 40;
        this.at(rd, (ch) => { this.rail(ch, rd, -4.5, 20, true); this.rail(ch, rd, 0, 20, false); this.rail(ch, rd, 4.5, 20, false); });
        return 72;
      }
      if (on === 'pipe') return this.sec_pipe(d) + 6;
      const big = on === 'big', len = big ? 15 : 11, h = big ? 5.8 : 3.8, kd = d + 42;
      this.at(kd, (ch) => this.kicker(ch, kd, 0, len, 5, h, 'big'));
      return 42 + len + this.landHill(kd + len, this.landDist(len, h, kd), big ? 0.36 : 0.28) + 8;
    },
    wallRide(d, side, len = 18) { this.at(d, (ch) => ch.feats.push({ type: 'wall', x: center(d + len / 2) + side * (FLOOR - 6), u: side * (FLOOR - 6), d, len, w: 0.6 })); },
    // Rows of rails, boxes and kickers across four lanes, with side hits on the edges.
    sec_rails(d) {
      this.sign(d, d < PARK_AT + 60 ? 'TERRAIN PARK' : 'RAIL GARDEN'); this.fans(d - 6, d + 8, 1); this.speakers(d + 4);
      const LANES = [-13.5, -4.5, 4.5, 13.5];
      for (let i = 0; i < 5; i++) {
        const lanes = LANES.slice().sort(() => Math.random() - 0.5), n = i === 0 ? 4 : Math.random() < 0.5 ? 3 : 4;
        for (let j = 0; j < n; j++) this.any(d + 22 + i * 30, lanes[j] + rand(-1.2, 1.2), Math.abs(lanes[j]) < 9);
      }
      this.hip(d + 45, -1); this.hip(d + 105, 1);
      return 175;
    },
    // A line of four kickers down the middle, each bigger than the last, spaced so you land before the next.
    // A box line and rails run beside it.
    sec_jumps(d) {
      this.sign(d, 'JUMP LINE'); this.fans(d - 6, d + 8, 1);
      let k = d + 20;
      for (const [len, w, h, type, e] of [[8, 2.4, 2.6, 'kick', 0.22], [10, 2.8, 3.6, 'big', 0.28], [12, 3.2, 4.6, 'big', 0.33], [14, 3.6, 5.6, 'big', 0.38]]) {
        const at = k; this.at(at, (ch) => this.kicker(ch, at, 0, len, w, h, type));
        k += len + this.landHill(at + len, this.landDist(len, h, at), e) + 8;
      }
      for (let b = d + 24; b < k - 30; b += 19) { const bd = b; this.at(bd, (ch) => this.rail(ch, bd, -14, 12, true)); }
      for (let r = d + 30; r < k - 40; r += 42) { const rd = r, shape = ['kink', 'rainbow', ''][(Math.random() * 3) | 0] || undefined; this.at(rd, (ch) => this.rail(ch, rd, 13.5, 17, false, shape)); }
      return k - d;
    },
    // The gap jump: a kicker, a gap, then a landing deck. Come up short and you crash into it.
    sec_gap(d) {
      this.sign(d, 'GAP JUMP', { half: 6, tall: 10 }); this.fans(d - 6, d + 8, 1);
      const kd = d + 25, dd = kd + 9 + 15;
      const deck = { type: 'deck', x: center(dd), u: 0, d: dd, len: 20, w: 3.8, h: 3.2 };
      this.at(kd, (ch) => { this.kicker(ch, kd, 0, 9, 3.4, 3, 'kick', true); ch.feats[ch.feats.length - 1].deck = deck; });
      this.at(dd, (ch) => ch.feats.push(deck));
      this.any(d + 30, -14, false); this.any(d + 30, 13.5, false); this.any(d + 75, -14, false); this.any(d + 75, 13.5, false);
      this.hip(d + 110, -1);
      return dd + 20 + this.landDist(9, 3, kd) * 0.5 + 15 - d;
    },
    // The halfpipe. Ski up a wall and you fly out over the coping, then drop back in and across to the other wall.
    sec_pipe(d) {
      this.sign(d, 'HALFPIPE', { half: 15, tall: 11 }); this.fans(d - 6, d + 8, 1);
      const pd = d + 18, len = 250, f = { type: 'pipe', d: pd, len, x: center(pd), u: 0, hw: 4.6, R: 5, deck: 2.4, hits: 0 };
      // Built in 25 m pieces, so each one is there for as long as you need it.
      for (let sd = pd; sd < pd + len - 0.01; sd += 25) { const s2 = sd; this.at(s2, (ch) => ch.feats.push(Object.assign({}, f, { d: s2, len: Math.min(25, pd + len - s2), whole: f }))); }
      // Coins up in the air over the copings, left and right in turn, to show the rhythm.
      for (let k = 0, cd = pd + 30; cd < pd + len - 25; cd += 26, k++) {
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
      for (const [len, h, steps] of [[34, 2.2, 7], [40, 2.8, 9]]) {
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
        k += len + this.landDist(6, h, sd) + 30;
      }
      this.any(k - 30, -9, true); this.any(k - 30, 9, true);
      return k - d;
    },
    // Wall rides on both sides in turn, with big kickers and boxes down the middle.
    sec_walls(d) {
      this.sign(d, 'WALL RIDE'); this.fans(d - 6, d + 8, 1);
      // Two big kickers down the middle, each with its landing hill.
      let k = d + 40;
      for (let i = 0; i < 2; i++) { const kd = k; this.at(kd, (ch) => this.kicker(ch, kd, 0, 11, 2.8, 4.2, 'big')); k += 11 + this.landHill(kd + 11, this.landDist(11, 4.2, kd), 0.3) + 8; }
      const end = Math.max(175, k - d);
      for (let i = 0; i < 4; i++) this.wallRide(d + 20 + i * (end - 40) / 3.5, i % 2 ? 1 : -1);
      for (let m = 30; m < end - 25; m += 50) { const bd = d + m, u = (m / 10) % 2 ? 7 : -7; this.at(bd, (ch) => this.rail(ch, bd, u, 13, true)); }
      return end;
    },
    // The mega jump: ten metres high, with a big crowd, speakers and a DJ booth by the landing.
    sec_mega(d) {
      // A steeper in-run for speed, and a long, steep landing hill.
      const kd = d + 32, len = 24, h = 10, L = this.landDist(len, h, kd), land = kd + len + 1.3 * L;
      addDrop(d + 6, kd - 2, 0.12, 7, 7);
      const hill = this.landHill(kd + len, L, 0.42);
      this.sign(d + 6, 'MEGA JUMP', { tall: 14 });
      this.at(kd, (ch) => this.kicker(ch, kd, 0, len, 6, h, 'mega'));
      this.fans(d, kd + 20, 2); this.fans(land - 40, land + 25, 3);
      this.speakers(d + 4); this.speakers(kd + 12); this.speakers(land - 30); this.speakers(land + 10);
      const bd = land - 12, side = Math.random() < 0.5 ? -1 : 1;
      this.at(bd, (ch) => { const x = center(bd) + side * (FLOOR + 5); ch.feats.push({ type: 'booth', x, u: side * (FLOOR + 5), d: bd, len: 0, y: height(x, bd), side }); });
      return Math.max(land + 30, kd + len + hill) - d;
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
      this.at(rd, (ch) => ch.feats.push({ type: 'ramp', follow: true, x: center(hd), u: 0, d: rd, len: rl - EDGE, w: 4.6, h: 3 + SN }));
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
      // The town square: a giant pine, an ice rink with skaters, market stalls and frozen fountains.
      const sq = end + 45, treeSide = Math.random() < 0.5 ? -1 : 1;
      this.at(sq + 25, (ch) => this.place(ch, 'bigpine', sq + 25, treeSide * 16, { hw: 2.6, hd: 2.6, h: 16, name: 'the giant pine' }));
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
        this.pop('THROUGH THE CLOCK TOWER', '+' + pts, '#ffd75e', this.learn(['p11'], pts)); snd.trick();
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
        if (this.gaps.some(([a, b]) => d > a && d < b)) continue; // Open, where animals cross.
        const x = center(d) + s * FENCE; ch.fence.push({ x, d, y: height(x, d), s, end: this.gaps.some(([a, b]) => d + 4 > a && d + 4 < b) });
        if (d % 20 === 0) ch.flags.push({ x: x - s * 0.1, d, y: height(x, d) + 0.1, c: (d / 20 + (s > 0 ? 1 : 0)) % 2 });
      }
      for (let d = Math.ceil(d0 / 64) * 64; d < d0 + CL; d += 64) if (inPark(d)) { const s = (d / 64) % 2 ? 1 : -1, x = center(d) + s * (FLOOR + 3.2); ch.lights.push({ x, d, y: height(x, d), s }); }
      for (let d = Math.ceil(d0 / LIFT_SPAN) * LIFT_SPAN; d < d0 + CL; d += LIFT_SPAN) { const x = center(d) - (FLOOR + 15); ch.towers.push({ x, d, y: height(x, d) }); }
    },
    // The snow height under a point, kickers included.
    // The snow height under a point, kickers and roofs included.
    // The top of the ski jump's in-run.
    inrunY(d) { return this.sj.lipY + table(INRUN, (JUMP_LIP - d) * 4); },
    onInrun(x, d) { return this.sj && d >= JUMP_TOP && d <= JUMP_LIP && Math.abs(x - center(d)) < 1.9; },
    ground(x, d) {
      let y = height(x, d), roof = this.onInrun(x, d) ? this.inrunY(d) : -Infinity;
      for (const ch of this.chunks) {
        if (d < ch.d0 - 30 || d > ch.d0 + CL + 30) continue;
        for (const f of ch.feats) {
          if (f.type === 'house') { if (d > f.d - 2 && d < f.d + f.len + 2) { const r = roofY(f, x, d); if (r != null && r > roof) roof = r; } }
          else if (f.type === 'pipe') { if (d >= f.d && d <= f.d + f.len) y += pipeWall(f, x - center(d), d); }
          else if (f.h && d >= f.d && d <= f.d + f.len && Math.abs(x - fxAt(f, d)) < f.w) y += lift(f, (d - f.d) / f.len);
        }
      }
      return Math.max(y, roof);
    },
    // The halfpipe you are in (on its bottom or a wall, not near the ends where the walls are low), or null.
    pipeAt(x, d) {
      for (const ch of this.chunks) for (const f of ch.feats) if (f.type === 'pipe' && d >= f.d && d < f.d + f.len && d > f.whole.d + 14 && d < f.whole.d + f.whole.len - 14 && Math.abs(x - center(d)) < f.hw + f.R) return f;
      return null;
    },
    kickerAt(x, d) {
      for (const ch of this.chunks) for (const f of ch.feats) if (f.h && d >= f.d - 0.5 && d <= f.d + f.len + 0.5 && Math.abs(x - fxAt(f, d)) < f.w + 0.3) return f;
      return null;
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
    // fresh: a trick you had never landed before gets a NEW! sticker.
    pop(text, sub, col, fresh) {
      if (this.school && sub[0] === '+') sub = ''; // There are no points in ski school.
      const p = { text, sub, col, fresh, life: 1.8, s: 0.3, rot: (Math.random() - 0.5) * 0.08 };
      this.pops.push(p);
      tween(p, { s: 1 }, 600, { ease: 'elastic' }); // Trick names spring in instead of just appearing.
    },
    // Writes tricks you landed down in the trick book (their keys are in TRICKS). True if one of them is new.
    learn(keys, pts = 0) {
      let fresh = false;
      for (const k of keys) {
        const t = Array.isArray(book.tr[k]) ? book.tr[k] : [0, 0];
        if (!t[0]) { fresh = true; this.fresh++; }
        book.tr[k] = [(t[0] | 0) + 1, this.school ? t[1] | 0 : Math.max(t[1] | 0, Math.round(pts))];
      }
      this.dirty = true;
      return fresh;
    },
    // A trick with a name and points: is it your best one ever? And eight different ones in a row are a JURTU JAM.
    bestTrick(name, pts) {
      if (!this.school && pts > (book.bt[0] | 0)) { book.bt = [Math.round(pts), name]; this.dirty = true; }
      if (this.jam.includes(name)) this.jam = [];
      this.jam.push(name);
      if (this.jam.length >= 8) { this.jam = []; this.combo('c15'); }
    },
    // Part of a line: a spin, a flip and a rail in one line are MIDNIGHT SUN.
    lineDid(kind) {
      if (!this.line) return;
      this.lineKinds.add(kind);
      if (this.lineKinds.size === 3 && !this.lineSun) { this.lineSun = true; this.combo('c14'); }
    },
    // A Jurtu combo: its name in big letters, extra points and a line in the trick book.
    combo(k) {
      const c = COMBOS.find((q) => q.k === k), fresh = this.learn([k], c.pts);
      if (!this.school) this.bonus += c.pts;
      this.combos.push({ name: c.name, sub: (this.school ? '' : '+' + c.pts.toLocaleString('en-US')), fresh, t: 0, s: 0.2 });
      if (this.combos.length === 1) this.comboOn();
    },
    comboOn() {
      const c = this.combos[0]; if (!c) return;
      tween(c, { s: 1 }, 700, { ease: 'elastic' }); snd.combo();
      this.puff(30, this.x, this.y + 0.6, this.d, 5, 5, this.sparks);
    },
    // The weather you are in, and the extra trick points it gives.
    wxNow() { return WEATHER[(this.wx0 + Math.floor(Math.max(0, this.d) / WX_LEN)) % WEATHER.length]; },
    wxMore() { return this.school ? 1 : 1 + (this.wxNow().more || 0); },
    // The numbers of this run go into the book, once: when you crash, or when you leave in the middle of it.
    bookRun() {
      if (!this.go || this.booked || this.school) return;
      this.booked = true;
      const m = Math.floor(this.d);
      for (const [k, n] of [['runs', 1], ['m', m], ['coins', this.coins], ['chal', this.chalDone]]) if (n > 0) more('st', k, n);
      for (const [k, v] of [['far', m], ['air', Math.round(this.topAir * 100) / 100], ['spd', Math.round(this.topV * 3.6)], ['line', this.bestLine]]) most('st', k, v);
      for (let a = 0, k = this.wx0; a < m; a += WX_LEN, k++) more('wx', WEATHER[k % WEATHER.length].id, Math.min(WX_LEN, m - a));
      this.dirty = false; saveBook();
    },
    // A burst of snow (or sparks). sz is how big each puff starts, grow how much bigger it gets as it fades.
    puff(n, x, y, d, speed, up, list = this.parts, sz = 0.35, grow = 1.2, a = 0.85) {
      for (let i = 0; i < n; i++) {
        const a = rand(0, 6.3), sp = rand(0.3, 1) * speed;
        list.push({ x, y, d, vx: Math.cos(a) * sp, vy: rand(0.5, 1) * up, vd: this.v * rand(0.4, 0.85) + Math.sin(a) * sp, life: rand(0.4, 1), max: 1, sz: sz * rand(0.7, 1.3), grow, a });
      }
    },
    hit(what, msg) {
      this.jumpFlight = false;
      if (this.school) { // In ski school a crash is only a slip: you stand up again (see standUp()).
        this.school.slips++; this.crash = { t: 0, what, vx: this.vx }; this.charging = false;
        this.shake = 0.6; snd.crash(); this.puff(40, this.x, this.y + 0.5, this.d, 5, 5, this.parts, 0.8, 2.5); this.pop('OOPS!', 'TRY IT AGAIN', '#ff6b9a');
        return;
      }
      // Points won in this same moment (a trick landed right at the fence) count.
      const sc = Math.floor(this.d) + this.coins * 10 + this.bonus; if (sc > this.score) { this.score = sc; setScore(sc); }
      this.crash = { t: 0, what, msg, m: Math.floor(this.d), vx: this.vx };
      this.bookRun();
      this.shake = 1; snd.crash();
      this.puff(60, this.x, this.y + 0.5, this.d, 5, 5, this.parts, 0.8, 2.5);
    },

    // The Game Over box, a moment after the crash, or at once when the player leaves before that.
    finishNow() {
      if (!this.crash || this.crash.told) return;
      this.crash.told = true;
      const msg = (this.crash.msg || 'You hit ' + this.crash.what) + ' after ' + this.crash.m + ' m';
      // What this run unlocked in the locker: with a new best, or with something you did.
      const fresh = gearOpen(Math.max(bestScore(), this.score)).filter((g) => !(this.had || []).includes(g.it)).map((g) => g.it.name.toLowerCase());
      const gear = fresh.length ? ' New in the locker: ' + fresh.slice(0, 2).join(fresh.length > 2 ? ', ' : ' and ') + (fresh.length > 2 ? ' and ' + (fresh.length - 2) + ' more' : '') + '!' : '';
      const chals = this.chalN ? ' Park challenges: ' + this.chalDone + ' of ' + this.chalN + '.' : '';
      const tricks = this.fresh ? ' ' + this.fresh + (this.fresh === 1 ? ' new trick' : ' new tricks') + ' in your book.' : '';
      // The best run is the one your ghost skis from now on.
      const first = !ghost, race = this.beat ? ' You beat your ghost!' : this.rival ? ' Your ghost won this time.' : '';
      if (this.score > (ghost ? ghost.score : 0) && this.rec.length > GHOST_HZ * GHOST_N * 5) saveGhost({ v: GHOST_V, seed: this.seed, wx: this.wx0, score: this.score, m: this.crash.m, ride: outfit.ride | 0, s: Int16Array.from(this.rec) });
      over(this.score, msg + (this.coins ? ' and grabbed ' + this.coins + (this.coins === 1 ? ' coin.' : ' coins.') : '.') + race + chals + tricks + gear + (first && ghost ? ' You can race your ghost now!' : ''));
    },

    update(dt) {
      if (!S || S.lost) return; // Still downloading the 3D engine: the gate stays shut until there is something to see.
      if (this.dirty) { this.dirty = false; saveBook(); }
      if (this.photo) { this.photoUpdate(dt); return; } // The world stands still for a photo.
      if (this.slowT > 0) { this.slowT -= dt; dt *= lerp(1, 0.25, clamp(this.slowT / 0.8, 0, 1)); } // And comes back slowly.
      if (!this.go) { this.gateUpdate(dt); this.moveBits(dt); if (this.school) this.demo(); return; }
      if (this.school && this.school.phase === 'done') { this.school.t += dt; this.moveBits(dt); return; }
      this.t += dt; this.flash = Math.max(0, this.flash - dt * 2);
      if (this.crash) {
        this.crash.t += dt; this.v *= Math.exp(-3 * dt); this.vx *= Math.exp(-3 * dt);
        this.d += this.v * dt; this.x += this.vx * dt;
        this.vy -= G * dt; this.y = Math.max(this.y + this.vy * dt, this.ground(this.x, this.d));
        this.moveAnimals(dt); if (this.rival) this.ghostUpdate(); this.moveBits(dt);
        if (this.school) { if (this.crash.t > 0.9) this.standUp(); }
        else if (this.crash.t > 1.4) this.finishNow();
        return;
      }
      const d0 = this.d; // Where you were, for the gates you ski through.
      if (this.school) this.schoolUpdate(dt); else this.record();
      let dir = (this.right ? 1 : 0) - (this.left ? 1 : 0);
      if (this.touch) dir = this.air || Math.abs(this.tx - W / 2) >= 30 ? clamp((this.tx - W / 2) / 70, -1, 1) : 0; // The middle of the screen tucks on the snow.
      const u = this.x - center(this.d), wall = Math.max(0, Math.abs(u) - FLOOR), maxSide = 5 + 0.3 * this.v;
      const bend = (center(this.d + 1) - center(this.d - 1)) / 2;
      if (inPark(this.d) && !this.wasPark) { this.pop('TERRAIN PARK', 'RAILS, BOXES AND JUMPS', '#7fe3ff'); this.parkStart = this.bonus; this.bestLine = 0; }
      if (!inPark(this.d) && this.wasPark) {
        this.endLine();
        const pts = this.bonus - this.parkStart;
        this.pop('PARK DONE', pts.toLocaleString('en-US') + ' PARK POINTS' + (this.bestLine >= 3 ? ', BEST LINE x' + this.bestLine : ''), '#ffd75e'); snd.trick();
      }
      this.wasPark = inPark(this.d);
      this.secUpdate(); this.wxUpdate(dt);
      // A line: features one after another. It ends if you ride on the snow too long between them.
      if (this.line && !this.air && !this.grind && !this.wallR && (this.lineT -= dt) <= 0) this.endLine();
      this.fallT += dt;
      if (this.crash) return;
      this.bump = Math.max(0, (this.bump || 0) - dt);
      this.jumpQ = Math.max(0, this.jumpQ - dt);
      this.boost *= Math.exp(-BOOST_FADE * dt); this.boostT = Math.max(0, this.boostT - dt);
      this.swapT = Math.max(0, this.swapT - dt);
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
      this.braking = !this.air && !this.grind && (this.down || this.brakeTouch) && !this.tucking;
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
          this.wallR = null; this.takeoff(false); this.fromRail = true; this.vy = 2.5; this.vx = -side * 7;
          const pts = 300 * this.mult; this.bonus += pts;
          this.pop('WALLRIDE', '+' + pts + (this.mult > 1 ? '  (x' + this.mult + ')' : ''), '#7fe3ff', this.learn(['p5'], pts)); this.bestTrick('WALLRIDE', pts);
          this.speedUp(0.15); snd.trick(); this.mult = Math.min(this.mult + 1, 5); this.multT = 7; this.lineHit(); this.chal('wall');
          this.lastG = this.ground(this.x, this.d);
        }
      } else if (this.grind) {
        // Sliding along a rail or box. Hold left or right to hop off early.
        const f = this.grind;
        // A rail keeps your speed.
        this.d += this.v * dt;
        const rx = railX(f, this.d), top = railTop(f, this.d);
        this.x += (rx - this.x) * Math.min(1, dt * 15); this.vx = 0;
        this.vy = (top - this.y) / dt; this.y = top; this.grindT += dt;
        if (this.sw) this.grindSwT += dt;
        this.lastG = this.ground(this.x, this.d);
        this.onRoof = this.roofAt(this.x, this.d, this.y, 1.2);
        if (this.onRoof) this.roofRun();
        if (Math.random() < dt * 50) this.parts.push({ x: this.x + rand(-0.3, 0.3), y: this.y, d: this.d, vx: rand(-2, 2), vy: rand(1, 3), vd: this.v * rand(0.6, 0.9), life: rand(0.2, 0.5), max: 0.5 });
        if (f.type === 'rail' && Math.random() < dt * 40) this.puff(1, this.x, this.y, this.d, 2, 2, this.sparks);
        if (this.d > f.d + f.len) this.endGrind(0);
        else if (Math.abs(dir) > 0.5 && this.grindT > 0.45) this.endGrind(Math.sign(dir) * 6);
      } else {
        // Speed creeps up the further you go. Climbing the valley side slows you and turns you back down.
        const inrun = !this.air && this.onInrun(this.x, this.d) && this.y > this.inrunY(this.d) - 0.5;
        const pipe = this.air ? null : this.pipeAt(this.x, this.d), pu = this.x - center(this.d);
        if (inrun) {
          // In the ski jump's tracks: no steering, and you pick up speed fast.
          this.v += (JUMP_V - this.v) * Math.min(1, dt * 0.9); this.vx = 0;
        } else if (!this.air) {
          const want = Math.min(VMAX, cruise(this.d) * (wall > 0 ? 0.75 : 1) * (this.tucking ? TUCK : this.braking ? BRAKE : 1) + this.boost);
          this.v += (want - this.v) * Math.min(1, dt * (want > this.v ? 0.5 : 1.2));
          if (pipe) {
            // In the halfpipe: on a wall you are carried up it (or back down it); on the flat bottom you keep
            // going across by yourself, and steering changes your way.
            this.edge += (dir - this.edge) * Math.min(1, dt * 6);
            const a = Math.abs(pu) - pipe.hw;
            if (a > 0.05) this.vx = Math.sign(this.vx || pu) * Math.max(Math.abs(this.vx), PIPE_V);
            else if (dir) this.vx += (dir * maxSide - this.vx) * Math.min(1, dt * 3);
          } else {
            this.carve(dir, dt);
            this.vx -= Math.sign(u) * wall * 1.6 * dt; // Up the valley side, the slope turns you back down.
          }
        } else {
          // In the air: hold left or right to spin, up (W) to front flip and down (S) to back flip.
          if (dir && this.airT > (this.ollie || this.fromRail ? 0.05 : 0.2)) this.spin += dir * SPIN_RATE * dt;
          if (pitch) this.flip += pitch * FLIP_RATE * dt;
          this.edge *= Math.exp(-4 * dt); // The skis flatten out.
        }

        // The valley bends under you. You follow half of a bend by yourself and steer for the rest.
        const y0 = this.y;
        this.d += this.v * dt; this.x += (this.vx + bend * this.v * 0.5) * dt;
        if (inrun) this.x = center(this.d);

        // Stay on the snow, or fly when it drops away faster than gravity can pull you down.
        let g = this.ground(this.x, this.d);
        if (!pipe && !this.pipeAir && g - y0 > 1.5) { // Into the tall side of a jump: it knocks you aside, it doesn't lift you to the top.
          const s = Math.sign(this.vx + bend * this.v * 0.5) || 1, x2 = this.x - s * 0.6, g2 = this.ground(x2, this.d);
          if (g2 - y0 < 1.5) {
            this.x = x2; g = g2; this.vx = -s * 6;
            if (!this.bump) { this.v *= 0.7; this.bump = 0.5; this.mult = 1; this.multT = 0; this.shake = 0.6; snd.clank(); this.pop('OUCH!', 'SPEED LOST', '#ff6b9a'); }
          }
        }
        const gv = (g - this.lastG) / dt; this.lastG = g;
        // The village: ski into a wall and you crash. Come in high enough and you are on the roof.
        const hs = this.houseAt(this.x, this.d);
        if (hs && y0 < roofY(hs, this.x, this.d) - 1.4) {
          this.hit(hs.tower ? 'the church' : 'a house', hs.tower ? 'You skied into the church' : 'You skied into a house');
          this.v = -1.5; this.vx = 0; return; // Bounce back off the wall.
        }
        if (pipe) {
          // Up at the coping of a halfpipe wall: fly straight up out of the pipe, then drop back in.
          const side = Math.sign(this.x - center(this.d)), a = Math.abs(this.x - center(this.d)) - pipe.hw;
          if (a >= pipe.R - 0.25 && this.vx * side > 0) {
            this.takeoff(true); snd.jump();
            this.x = center(this.d) + side * (pipe.hw + pipe.R - 0.3); this.y = this.lastG = this.ground(this.x, this.d);
            this.vy = 9 + Math.min(5, this.v * 0.12); this.vx = -side * 0.8; this.pipeAir = { f: pipe, side };
            this.puff(12, this.x, this.y, this.d, 2, 2, this.parts, 0.4, 1.8);
          } else { this.y = g; this.vy = gv; }
          this.pipeTilt += (side * Math.min(1.25, Math.atan(Math.max(0, a) / Math.sqrt(Math.max(0.01, pipe.R * pipe.R - a * a)))) * (a > 0 ? 1 : 0) - this.pipeTilt) * Math.min(1, dt * 12);
        } else if (!this.air) {
          // On the street platform you stay on the ground; the stairs are where you fly.
          const st = this.kickerAt(this.x, this.d), sticky = st && st.type === 'stairs' && (this.d - st.d) / st.len < STAIR_TOP;
          if (gv < this.vy - G * dt * 1.2 && !sticky) {
            this.takeoff(false); if (this.vy > 2) snd.jump();
            const k = this.kickerAt(this.x, this.d - this.v * dt);
            this.lipK = !!(k && LIP_TYPES.includes(k.type)); // Off a kicker: a pop in the next split second still counts.
            if (k && k.type === 'hip') this.vx = -Math.sign(k.u) * HIP_THROW;
            this.gapDeck = k && k.deck ? k.deck : null; // Off the gap jump's kicker: is the deck cleared?
            this.stairFrom = st && st.type === 'stairs' ? st : null; // Off the street platform: over all the steps?
          }
          else { this.y = g; if (gv < this.v * 0.5 || sticky) this.vy = gv; } // Stepping up the side of a kicker is not a launch.
        }
        if (this.air && this.sj && !this.sj.done && this.d > JUMP_LIP && this.d < JUMP_LIP + 3) this.jumpFlight = true; // Hopped a little early, but flying off the edge all the same.
        if (this.air) {
          const was = this.airT; this.airT += dt;
          if (was <= 0.25 && this.airT > 0.25) this.airs++; // A real jump, not one of the little bumps in the snow.
          this.vy -= G * (this.jumpFlight ? JUMP_GLIDE : 1) * dt; this.y += this.vy * dt; // Off the ski jump you glide.
        }
        if (!pipe) this.pipeTilt *= Math.exp(-8 * dt);
        // Come down on a rail, or ride onto a box, and you start sliding. Ride into a rail and it knocks you aside.
        const f = this.railAt(this.x, this.d);
        if (f) {
          const top = railTop(f, this.d), fromAbove = y0 >= top - (f.entry || (f.type === 'box' ? 0.75 : 0.3));
          if (fromAbove && this.y <= top + 0.6) { this.startGrind(f, top); if (this.crash) return; } // Close enough: you pop onto it.
          else if (!fromAbove && f.type === 'rail' && Math.abs(this.x - railX(f, this.d)) < 0.3 && this.y < top - 0.3 && !this.bump) {
            const side = this.x >= railX(f, this.d) ? 1 : -1;
            this.x = railX(f, this.d) + side * 0.45; this.vx = side * 6; this.v *= 0.7; this.bump = 0.5;
            this.mult = 1; this.multT = 0; this.shake = 0.6; snd.clank(); this.pop('OUCH!', 'SPEED LOST', '#ff6b9a');
          }
        }
        // Ride into a wall and you ride up it.
        const wf = this.wallAt(this.x, this.d);
        if (wf && this.y - height(this.x, this.d) < 1.5) { this.wallR = { f: wf, t: 0 }; this.air = false; this.spin = this.flip = 0; snd.clank(); }
        // The landing deck of a gap jump: come up short into its front and you crash.
        const deck = this.kickerAt(this.x, this.d);
        if (deck && deck.type === 'deck' && !deck.hit && this.d - deck.d < 1.6 && y0 < height(this.x, this.d) + deck.h - 0.6) {
          deck.hit = true; return this.hit('the gap deck', 'You came up short on the gap jump');
        }
        if (this.air && this.y <= g && !(this.pipeAir && this.airT < 0.15)) { this.land(g, gv); if (this.crash) return; } // Not straight back down onto the coping you just left.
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
      this.eventUpdate(d0); this.moveAnimals(dt); if (this.rival) this.ghostUpdate();
      if (this.crash) return;
      // Into the village.
      for (const v of this.villages) if (!v.done && this.d >= v.a) { v.done = true; this.pop('SKI VILLAGE', 'SKI ON THE ROOFS!', '#ffd75e'); }
      if (this.villages.length && this.villages[0].done) this.villages.shift();
      for (const m of this.marks) if (!m.done && this.d >= m.d) { m.done = true; m.fn(); }
      this.marks = this.marks.filter((m) => !m.done);
      // The safety fence along the edges of the park. Where it is open for the animals, you just can't leave the run.
      const off = this.x - center(this.d);
      if (inPark(this.d) && Math.abs(off) > FENCE - 0.35) {
        if (!this.gaps.some(([a, b]) => this.d > a - 1 && this.d < b + 1)) return this.hit('the safety fence');
        this.x = center(this.d) + Math.sign(off) * (FENCE - 0.5); this.vx = 0;
      }

      // Snow spray when carving hard or ploughing up the side, and a wall of it when you brake. It flies out of the turn.
      const carve = Math.abs(this.edge) * clamp(this.v / 20, 0.3, 1.3) + (this.braking ? 0.9 : 0);
      if (!this.air && !this.grind && Math.random() < dt * (carve * 90 + wall * 6 + 6)) {
        const s = -Math.sign(this.edge || this.vx || 1);
        this.parts.push({ x: this.x + rand(-0.2, 0.2), y: this.y + 0.05, d: this.d - 0.5, vx: s * rand(1, 5) * (0.5 + carve), vy: rand(1, 4) * (0.5 + carve), vd: this.v * rand(0.5, 0.85), life: rand(0.4, 0.9), max: 0.9, sz: rand(0.25, 0.45) * (0.7 + carve), grow: 1.6 });
      }
      // Fast on the snow: a thin cloud of powder kicked up behind the skis.
      if (!this.air && !this.grind && this.v > 20 && Math.random() < dt * (this.v - 18) * 1.2) {
        this.parts.push({ x: this.x + rand(-0.3, 0.3), y: this.y + 0.1, d: this.d - 0.8, vx: rand(-0.6, 0.6), vy: rand(0.4, 1.4), vd: this.v * rand(0.75, 0.92), life: rand(0.5, 0.9), max: 0.9, sz: rand(0.35, 0.6), grow: 2.2, a: 0.45 });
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
        this.trail.unshift(this.air || this.grind ? null : { x: this.x, d: this.d, h: Math.atan2(this.vx + bend * this.v * 0.5, this.v), r: this.onRoof ? this.y : null });
        if (this.trail.length > TRACK) this.trail.pop();
      }

      if (this.multT > 0 && !this.air && !this.grind && (this.multT -= dt) <= 0) { this.mult = 1; this.jam = []; }
      // Never faster than 200 km/h, and the boost can't build up past it either.
      if (this.v > VMAX) this.v = VMAX;
      this.boost = Math.min(this.boost, Math.max(0, VMAX - cruise(this.d)));
      this.topV = Math.min(VMAX, Math.max(this.topV, Math.hypot(this.v, this.vx)));
      const sc = Math.floor(this.d) + this.coins * 10 + this.bonus;
      if (sc !== this.score && !this.school) { this.score = sc; setScore(sc); }
      // A banner at every 1,000 m down the mountain.
      const km = Math.floor(this.d / 1000);
      if (km > this.km && !this.school) { this.km = km; banner((km * 1000).toLocaleString('en-US') + ' M!', { color: '#ffd75e', sub: 'KEEP GOING', size: 18, y: this.H * 0.36 }); }
      this.moveBits(dt);
      this.gen();
    },
    // Carving on the snow: edge and turn (see EDGE_RATE at the top). dir is how hard you steer, -1 to 1. Your speed stays the same.
    carve(dir, dt) {
      const v = Math.max(this.v, 1), hm = Math.atan((5 + 0.3 * v) / v) * HEAD_MAX;
      let h = Math.atan(this.vx / v);
      // The skis roll onto their edges, slower when you are fast.
      const er = EDGE_RATE * clamp(14 / v, 0.45, 1) * dt;
      this.edge += clamp(dir - this.edge, -er, er);
      // More edge, tighter turn, as much as the snow can hold.
      h += this.edge * Math.min(TURN_K * v + 0.3, GRIP / v) * dt;
      if (Math.abs(dir) < 0.1) h -= h * Math.min(1, dt * FALL_LINE); // Flat skis drift back down the hill.
      this.vx = Math.tan(clamp(h, -hm, hm)) * v;
    },
    takeoff(ollie) {
      this.air = true; this.airT = 0; this.ollie = ollie; this.airSw = this.sw;
      this.lipK = false; this.perfect = false; this.grabs = []; this.grabOn = -1; this.grabHeldT = 0;
      this.shiftyT = -1; this.shifties = 0; this.tw = 0;
      this.pitchLock = this.up || this.down; // Holding W to tuck (or S to brake) into a jump doesn't flip you: press it again in the air.
      if (this.sj && !this.sj.done && this.d > JUMP_LIP - 10 && this.d < JUMP_LIP + 3) this.jumpFlight = true; // Off the ski jump.
      // Off a roof? Then the landing can be a roof gap or a roof drop. Off the village kicker counts as off the snow.
      const k = this.kickerAt(this.x, this.d);
      const lip = k || this.kickerAt(this.x, this.d - 1);
      this.evJump = lip && lip.ev && lip.ev === this.ev ? lip : null; // A kicker of the trick contest: the judges watch.
      this.roofFrom = this.onRoof && !(k && k.type === 'ramp') ? this.onRoof : null; this.onRoof = null;
      this.grabSide = Math.random() < 0.5 ? -1 : 1;
    },
    /* Space down (or swipe up on a phone): start charging a jump. Let go to pop: the longer you held, the higher.
       On a rail, and in the ski jump's tracks, the pop comes straight away instead. */
    pressJump() {
      if (this.crash) return;
      if (this.grind || (!this.air && this.onInrun(this.x, this.d))) { this.charging = false; this.jump(0); return; }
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
      if (this.grind) { if (this.grindT > 0.05) { this.endGrind(0); this.vy += OLLIE - 3; this.crouch = 0; snd.jump(); } return; }
      // You can hop any time you are on the snow, or only just off it (a bump threw you up a little), or a split second
      // after flying off a kicker's lip. Let go a moment too early in the air, and the hop happens as soon as you touch down.
      const g = this.ground(this.x, this.d), near = this.air && !this.ollie && !this.fromRail && this.y - g < 0.6 && this.airT < 0.5;
      const late = this.air && this.lipK && !this.ollie && this.airT < LATE_POP;
      if (this.air && !near && !late) { this.jumpQ = 0.25; this.jumpQc = c; return; }
      this.jumpQ = 0;
      const k = this.air ? null : this.kickerAt(this.x, this.d);
      const atLip = late || (k && LIP_TYPES.includes(k.type) && k.d + k.len - this.d < LIP_WIN);
      if (late) this.ollie = true; // Already flying off the lip: the pop just adds to it.
      else {
        if (near) this.vy = Math.max(this.vy, (g - this.lastG) / (1 / 60)); // Hop from the snow's own speed, not from the fall.
        this.takeoff(true);
      }
      const perfect = atLip && c >= PERFECT_C;
      this.vy = Math.max(this.vy, -this.v) + OLLIE + CHARGE_POP * c + (perfect ? 1.2 : 0); this.crouch = 0; // Legs snap straight, then tuck up in the air.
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
      if (this.grabOn >= 0 && this.grabHeldT >= GRAB_MIN) this.grabs.push({ name: this.poseName(this.grabOn), t: this.grabHeldT, i: this.grabOn });
      this.grabOn = -1; this.grabHeldT = 0;
    },
    // Z in the air (or a quick tap of GRAB on a phone): a shifty, the skis twist sideways and back. One at a time.
    shifty() {
      if (!this.air || this.grind || this.crash || this.shiftyT >= 0 || this.jumpFlight) return;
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
    showGrabBtn() { return (coarse || touchSeen) && this.go && !this.crash && !this.photo && !this.card(); },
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
        banner('CHALLENGE', { color: '#7fe3ff', sub: this.sec.text, size: 14, y: H * 0.3, hold: 1300 });
      }
    },
    // Something that a park challenge may count happened: kind (see CHALLENGES), n how much of it.
    chal(kind, n = 1) {
      if (this.school) return this.lessonDid(kind, n);
      const c = this.sec;
      if (!c || c.done || c.kind !== kind) return;
      c.got += n;
      if (c.got < c.need) return;
      c.done = true; this.chalDone++; this.bonus += CHAL_PTS;
      banner('CHALLENGE DONE!', { color: '#ffd75e', sub: c.text + '  +' + CHAL_PTS.toLocaleString('en-US'), size: 14, y: H * 0.3, style: 'slam', hold: 1100 });
      snd.chal(); Arcade.stat('skichal'); if (this.chalDone >= 5) Arcade.stat('skichal5');
    },
    // S (or swipe down) on a rail: a quick 180 on the rail, between forwards and backwards.
    switchUp() {
      if (!this.grind || this.swapT > 0 || this.grindT < 0.1) return;
      this.sw = !this.sw; this.swapT = SWAP_T; this.grindSwaps++; snd.clank();
      this.pop('SWITCH-UP', '+75', '#7fe3ff', this.learn(['r8'], 75)); this.chal('swap');
    },
    startGrind(f, top) {
      const n = Math.round(this.spin / Math.PI), flips = this.flip / (Math.PI * 2), nf = Math.round(flips);
      if (Math.abs(flips - nf) > 0.22) { this.spin = this.flip = 0; return this.hit('the rail upside down'); }
      if (Math.abs(n) % 2) this.sw = !this.sw; // Land a 180 onto it and you slide backwards.
      if (f.yAt) this.roofFrom = null; // Onto the rail between two roofs: not a roof drop.
      else this.roofScore(f.base != null ? this.roofAt(this.x, this.d, top, 1.2) : null, top, this.airT);
      const names = f.type === 'rail' ? RAILS : BOXES, base = names[(Math.random() * names.length) | 0];
      this.grind = f; this.edge = 0; this.grindT = 0; this.grindSwT = 0; this.grindSwaps = 0; this.air = false; this.y = top; this.vy = 0;
      this.grindSide = SIDEWAYS.includes(base);
      // A grab on the way onto the rail counts too.
      this.endGrab(); const grabs = this.grabs; this.grabs = []; this.perfect = false;
      const shifties = this.shifties; this.shifties = 0; this.shiftyT = -1; this.tw = 0;
      this.grindSpun = n !== 0; this.grindFlip = nf !== 0; this.grindBase = base;
      this.grindName = [this.sw ? 'SWITCH' : '', flipName(nf), n ? Math.abs(n) * 180 : '', this.shiftyName(shifties), this.grabName(grabs), base].filter(Boolean).join(' ');
      this.grindBonus = Math.round(spinPts(Math.abs(n)) * 0.75) + 300 * Math.abs(nf) + Math.round((this.grabPts(grabs) + SHIFTY_PTS * shifties) * 0.75) + (this.airT > 0.55 ? Math.round(this.airT * 100) : 0);
      if (shifties) this.chal('shifty', shifties);
      if (grabs.length) this.chal('grab', grabs.length);
      this.spin = this.flip = 0; this.airT = 0; this.fromRail = false; this.flipTouch = 0; snd.clank();
    },
    // Another feature in a line, in the park.
    lineHit() {
      if (!inPark(this.d)) return;
      this.line++; this.lineT = 3.5; this.bestLine = Math.max(this.bestLine, this.line);
      if (this.line === 5) this.learn(['p12'], 750);
      if (this.line === 10) this.combo('c16');
    },
    endLine() {
      if (this.line >= 3) { const pts = 150 * this.line; this.bonus += pts; this.pop('LINE x' + this.line, '+' + pts, '#ffd75e'); }
      this.line = 0; this.lineT = 0; this.lineKinds.clear(); this.lineSun = false;
    },
    // A speed boost: share is how much faster than cruising, the trick multiplier makes it bigger. quiet: a little push, without BOOST! on the screen.
    speedUp(share, quiet) {
      const c = cruise(this.d), add = Math.min(Math.min(share * (1 + 0.15 * (this.mult - 1)), BOOST_MAX - this.boost / c) * c, VMAX - this.v);
      if (add <= 0.2) return; // Already at (or right by) 200 km/h: no boost.
      this.boost += add; this.v += add; if (quiet) return;
      this.boostT = 1.2;
      snd.hiss(0.6, 0.08, 'bandpass', 400, 3200);
    },
    keepUp() { if (this.mult > 1) this.multT = 7; }, // Your multiplier stays alive a while longer.
    endGrind(push) {
      // Points for every second on the rail (half as much again riding backwards), switch-ups, and the trick you landed on it with.
      const sw = this.grindSwaps;
      const pts = Math.round((60 + Math.round(this.grindT * 160 + this.grindSwT * 80) + this.grindBonus + 75 * sw) * this.wxMore()) * this.mult;
      this.bonus += pts;
      const name = this.grindName + (sw ? ' + ' + sw + ' SWITCH-UP' + (sw > 1 ? 'S' : '') : '');
      const fresh = this.learn([RAIL_KEYS[this.grindBase], this.grindSpun && 'r7', SHAPE_KEYS[this.grind.shape]].filter(Boolean), pts);
      this.pop(name, '+' + pts + (this.mult > 1 ? '  (x' + this.mult + ')' : ''), '#7fe3ff', fresh); this.bestTrick(name, pts);
      this.speedUp(Math.min(0.08 + 0.05 * Math.min(this.grindT, 3) + 0.05 * sw, 0.3));
      snd.trick(); this.mult = Math.min(this.mult + 1, 5); this.multT = 7; this.lineHit();
      this.lineDid('rail'); if (this.grindSpun) this.lineDid('spin'); if (this.grindFlip) this.lineDid('flip');
      this.chal('grind'); this.chal('grindT', this.grindT); if (this.grindSpun) this.chal('spinOn'); if (this.grind.shape === 'hand') this.chal('hand');
      this.grind = null; this.swapT = 0; this.takeoff(false); this.fromRail = true; this.vy += 3; this.vx = push;
      this.lastG = this.ground(this.x, this.d);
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
        this.pop('ROOFTOP RUN!', 'ALL ' + V.n + ' ROOFS  +' + pts, '#ffd75e', this.learn(['p10'], pts)); snd.trick(); this.chal('roofrun'); this.puff(40, this.x, this.y + 0.5, this.d, 5, 5, this.sparks);
      }
      this.roofRunV = null;
    },
    // Roofs: up onto a roof from the snow, across to another roof, or off a roof down to the snow (or onto a rail).
    // on is the house you came down on (or null), y how high you came down, t how long you were in the air.
    roofScore(on, y, t) {
      const from = this.roofFrom; this.roofFrom = null;
      if (on && from && on !== from) { const pts = 250 * this.mult; this.bonus += pts; this.pop('ROOF GAP', '+' + pts, '#7fe3ff', this.learn(['p9'], pts)); this.lineHit(); this.chal('roofgap'); }
      else if (on && !from && t > 0.2) { const pts = 150 * this.mult; this.bonus += pts; this.pop('ON THE ROOF', '+' + pts, '#7fe3ff'); this.lineHit(); }
      else if (!on && from && t > 0.4) {
        const drop = Math.max(0, from.roof - y), pts = (150 + Math.round(drop * 25)) * this.mult; this.bonus += pts;
        this.pop('ROOF DROP ' + Math.round(drop) + ' M', '+' + pts, '#ff9d2f'); this.lineHit();
      }
    },
    land(g, gv) {
      this.y = g; this.vy = Math.min(gv, this.v * 0.5); this.air = false;
      const t = this.airT, hop = this.ollie && !this.fromRail, offRoof = !!this.roofFrom, judged = this.evJump; this.evJump = null;
      if (!this.jumpFlight) this.topAir = Math.max(this.topAir, t);
      if (t > 0.25) { snd.land(); this.puff(16 + Math.min(30, t * 18), this.x, g + 0.1, this.d, 3 + t, 2.5, this.parts, 0.4 + Math.min(0.4, t * 0.2), 1.9, 0.6); this.shake = Math.max(this.shake, Math.min(0.5, t * 0.3)); }
      // Spins count in half turns: an odd number (180, 540...) and you ride away backwards. Flips must come round to your feet.
      const halves = this.spin / Math.PI, n = Math.round(halves), off = Math.abs(halves - n);
      const flips = this.flip / (Math.PI * 2), nf = Math.round(flips), offF = Math.abs(flips - nf);
      const wasSw = this.airSw, out = this.fromRail && n !== 0, perfect = this.perfect;
      this.endGrab(); const grabs = this.grabs; this.grabs = []; this.perfect = false; this.lipK = false;
      const twisted = Math.abs(this.tw) > SHIFTY_OFF, shifties = this.shifties; this.shiftyT = -1; this.tw = 0; this.shifties = 0;
      this.spin = this.flip = 0; this.airT = 0; this.fromRail = false; this.ollie = false; this.flipTouch = 0;
      const pa = this.pipeAir, sf = this.stairFrom; this.pipeAir = null; this.stairFrom = null;
      if (offF > 0.22) return this.hit('the snow head first');
      if (Math.abs(n) % 2) this.sw = !this.sw;
      // Back into the halfpipe: down the wall and across to the other one.
      const clean = !((Math.abs(halves) > 0.3 && off > 0.28) || offF > 0.1 || twisted); // Still twisted from a shifty: sketchy.
      if (pa) { this.vx = -pa.side * PIPE_V * 1.1; if (clean) { pa.f.whole.hits++; this.learn(['p6']); this.chal('pipehit'); } }
      // Off the street platform and over every step.
      if (sf && this.d > sf.d + sf.len * 0.94 && t > 0.3) { const pts = (200 + 25 * sf.steps) * this.mult; this.bonus += pts; this.pop(sf.steps + ' STAIR GAP', '+' + pts, '#7fe3ff', this.learn(['p7'], pts)); this.lineHit(); this.chal('stairs'); }
      this.roofScore(this.roofAt(this.x, this.d, g), g, t);
      // Landed on top of a gap jump's deck: the gap is cleared.
      const dk = this.gapDeck && this.d > this.gapDeck.d + 1 ? this.gapDeck : this.kickerAt(this.x, this.d);
      this.gapDeck = null;
      let gap = false;
      if (dk && dk.type === 'deck' && !dk.hit && !dk.done && t > 0.3) {
        dk.done = true; gap = true; const pts = 300 * this.mult; this.bonus += pts; this.pop('GAP CLEARED', '+' + pts, '#7fe3ff', this.learn(['p8'], pts)); this.lineHit();
      }
      // Momentum: come down on a landing hill (or over a roll-over) and you stomp it, a little faster. Come down hard
      // in the flats after a long air and it costs you speed.
      const onSnow = !pa && !this.onInrun(this.x, this.d) && !this.kickerAt(this.x, this.d) && !this.roofAt(this.x, this.d, g), lp = pitchAt(this.d);
      if (clean && onSnow && t > 0.6 && lp > SLOPE + 0.1) this.speedUp(STOMP_V / cruise(this.d));
      else if (onSnow && t > 2 && lp < SLOPE + 0.05) { this.v *= 1 - FLAT_LOSS; this.vx *= 1 - FLAT_LOSS; this.pop('FLAT LANDING', 'LAND ON THE DOWNSLOPE', '#ff9d2f'); this.shake = Math.max(this.shake, 0.6); }
      let raw = 0, trickName = '';
      const jump = { n: Math.abs(n), f: Math.abs(nf), grabs: grabs.length, kinds: new Set(grabs.map((gr) => gr.name)).size, hold: Math.max(0, ...grabs.map((gr) => gr.t)), shifties, sw: wasSw, pipe: !!pa, roof: offRoof };
      if (!clean) { this.endLine(); this.v *= 0.85; this.boost = 0; this.mult = 1; this.multT = 0; this.jam = []; if (this.school) this.school.slips++; this.pop('SKETCHY LANDING', 'SPEED LOST', '#ff6b9a'); snd.sketchy(); }
      else {
        if (grabs.length || shifties || n !== 0 || nf !== 0) {
          // A trick: spins, flips and grabs. Tricks in a row raise the multiplier. Taking off backwards is worth half as much again,
          // and a perfect pop off the lip adds a little.
          const trick = n !== 0 || nf !== 0;
          let pts = Math.round(t * 100) + spinPts(Math.abs(n)) + 300 * Math.abs(nf) + this.grabPts(grabs) + SHIFTY_PTS * shifties + (out ? 100 : 0) + (perfect ? PERFECT_PTS : 0);
          if (wasSw) pts *= 1.5;
          raw = pts;
          pts = Math.round(pts * this.wxMore()) * this.mult;
          const name = trickName = [wasSw ? 'SWITCH' : '', flipName(nf), n ? Math.abs(n) * 180 : '', this.shiftyName(shifties), this.grabName(grabs), out ? 'OUT' : ''].filter(Boolean).join(' ');
          const keys = [n ? 's' + Math.min(Math.abs(n), 8) : '', nf ? (nf > 0 ? 'f' : 'b') + Math.min(Math.abs(nf), 3) : '', shifties ? 'p2' : '', wasSw ? 'p3' : ''].filter(Boolean);
          for (const gr of grabs) keys.push((pick('ride').board ? 'h' : 'g') + gr.i);
          this.bonus += pts; this.pop(name, '+' + pts + (this.mult > 1 ? '  (x' + this.mult + ')' : ''), '#ffd75e', this.learn(keys, pts)); this.bestTrick(name, pts);
          const cb = COMBOS.find((q) => q.test && q.test(jump)); if (cb) this.combo(cb.k);
          this.speedUp(trick ? Math.min(0.1 * Math.abs(n) + 0.2 * Math.abs(nf) + 0.03 * grabs.length, 0.4) : 0.08);
          snd.trick(); this.mult = Math.min(this.mult + 1, 5); this.multT = 7;
          if (Math.abs(n) >= 3 || nf) this.puff(30, this.x, g + 0.2, this.d, 5, 4, this.sparks);
          // Park challenges.
          if (grabs.length) this.chal('grab', grabs.length);
          if (grabs.some((gr) => gr.t >= 1.5)) this.chal('longgrab');
          for (let k = 1; k <= Math.abs(n); k++) this.chal('spin' + k);
          if (nf) { this.chal('flip'); this.chal(nf < 0 ? 'backflip' : 'frontflip'); }
          if (nf && grabs.length) this.chal('flipgrab');
          if (pa && Math.abs(n) >= 3) this.chal('pipe540');
          if (gap && grabs.length) this.chal('gapgrab');
          if (gap && Math.abs(n) >= 2) this.chal('gapspin');
          if (shifties) this.chal('shifty', shifties);
          if (gap && shifties) this.chal('gapshifty');
        }
        else if (perfect) this.bonus += PERFECT_PTS * this.mult; // A perfect pop with no trick still counts a little.
        if (perfect) { this.learn(['p1'], PERFECT_PTS); this.chal('perfect'); }
        if (hop && t > 0.35) this.chal('hop');
        if (t > 0.5) this.lineHit();
        if (n) this.lineDid('spin');
        if (nf) this.lineDid('flip');
        if (t > 1.3 && !pa) { const big = Math.round(t * 200) * this.mult; this.bonus += big; this.pop('BIG AIR ' + t.toFixed(1) + 's', '+' + big, '#ff9d2f', !this.jumpFlight && this.learn(['p4'], big)); }
      }
      if (judged) this.judge(judged, jump, raw || t * 100, clean, trickName);
      // The ski jump: points for every metre, and more past the K point and the hill size.
      if (this.jumpFlight) {
        this.jumpFlight = false; this.sj.done = true;
        const dist = Math.max(0, this.d - JUMP_LIP); this.sj.dist = dist;
        let pts = Math.round(dist * 15);
        const sub = dist >= JUMP_HS ? 'HILL SIZE! ' : dist >= JUMP_K ? 'K POINT! ' : '';
        if (dist >= JUMP_HS) pts += 1500; else if (dist >= JUMP_K) pts += 500;
        const far = [dist >= JUMP_K && 'p13', dist >= JUMP_HS && 'p14'].filter(Boolean), fresh = this.learn(far, pts);
        most('st', 'sj', Math.round(dist * 10) / 10); this.dirty = true;
        this.bonus += pts; this.pop('SKI JUMP ' + dist.toFixed(1) + ' M', sub + '+' + pts, '#ffd75e', fresh); snd.trick();
        if (S && S.sjBoard) S.sjBoard.draw(dist);
      }
      if (this.jumpQ > 0) this.jump(this.jumpQc); // Let go of Space just before touching down.
    },
    // A new weather: its name comes up for a moment (see drawChips).
    wxUpdate(dt) {
      if (this.school) return;
      const k = Math.floor(Math.max(0, this.d) / WX_LEN);
      if (k !== this.wxK) { this.wxK = k; this.wxT = 4.5; }
      this.wxT = Math.max(0, this.wxT - dt);
    },

    /* ----- Mountain events -----
       A slalom or a trick contest begins when you ski through its start gate (see sec_slalom and sec_contest). state: 0 you
       haven't come to it yet, 1 it is on, 2 it is over or you skied past it. d0 is where you were a moment ago. */
    eventUpdate(d0) {
      const past = (d) => d0 < d && this.d >= d;
      for (const E of this.events) {
        if (!E.told && this.d > E.d - 150) { E.told = true; snd.gate(); }
        if (!past(E.d)) continue;
        if (Math.abs(this.x - center(E.d) - E.u) > GATE_W) { E.state = 2; continue; }
        E.state = 1; this.ev = E; snd.chal();
        banner(EVENTS[E.type].name, { color: '#ffd75e', sub: E.type === 'slalom' ? 'SKI THROUGH EVERY GATE' : '3 JUMPS AND 3 JUDGES', size: 16, y: H * 0.3, style: 'slam', hold: 900 });
      }
      this.events = this.events.filter((E) => !E.state);
      const E = this.ev; if (!E) return;
      if (E.type === 'slalom') {
        const g = E.gates[E.got + E.missed];
        if (g && past(g.d)) {
          if (Math.abs(this.x - center(g.d) - g.u) < g.hw + 0.4) {
            g.state = 'hit'; E.got++; this.bonus += 100; this.keepUp(); this.speedUp(0.04, true); more('st', 'gates', 1); this.dirty = true;
            snd.ding(E.got); this.puff(12, this.x, this.y + 0.8, this.d, 3, 3, this.sparks);
          } else { g.state = 'miss'; E.missed++; snd.miss(); }
        }
        if (this.d >= E.end) this.medal(E, E.missed > 4 ? 0 : E.missed > 2 ? 1 : E.missed ? 2 : 3, E.got + ' OF ' + E.gates.length + ' GATES');
      } else {
        E.kicks.forEach((k, i) => { if (!E.marks[i] && this.d > k.b && !this.air) E.marks[i] = { m: [0, 0, 0], sum: 0, at: this.t }; }); // Skied past a kicker.
        if (this.d >= E.end && !this.air) {
          const sum = E.marks.reduce((a, q) => a + q.sum, 0);
          this.medal(E, sum >= 22 ? 3 : sum >= 16 ? 2 : sum >= 10 ? 1 : 0, sum.toFixed(1) + ' POINTS');
        }
      }
    },
    /* The judges' marks for one jump, 0 to 10 each. All of them like points, and each likes something else on top: Jurtu spins,
       the puffin grabs and the yeti flips. The same trick again, or a sketchy landing, gets less. */
    judge(k, j, raw, clean, name) {
      const E = k.ev; if (E.marks[k.evI]) return;
      const again = name && E.names.includes(name); E.names.push(name);
      const m = [j.n * 110, j.grabs * 130, j.f * 260].map((b) => {
        const v = 10 * (1 - Math.exp(-(raw + b) / 800)) - (again ? 2.5 : 0);
        return Math.round(clamp(clean ? v : Math.min(v, 3), 0, 10) * 10) / 10;
      });
      const sum = Math.round((m[0] + m[1] + m[2]) / 3 * 10) / 10;
      E.marks[k.evI] = { m, sum, again, at: this.t };
      this.bonus += Math.round(sum * 100);
      if (sum >= 7) snd.perfect();
    },
    // The end of an event. lvl: 0 no medal, 1 bronze, 2 silver, 3 gold.
    medal(E, lvl, what) {
      E.state = 2; this.ev = null; this.bonus += MEDAL_PTS[lvl]; this.keepUp();
      if (lvl) {
        const m = medalsOf(E.type).slice(); m[3 - lvl] = (m[3 - lvl] | 0) + 1; book.md[E.type] = m; this.dirty = true;
        snd.medal(); this.puff(60, this.x, this.y + 0.5, this.d, 6, 6, this.sparks);
        if (lvl === 3) Arcade.stat('skigold');
      } else snd.no();
      banner(MEDAL_NAME[lvl], { color: lvl ? MEDAL_COL[lvl] : '#c9d2ea', sub: what + (lvl ? '  +' + MEDAL_PTS[lvl].toLocaleString('en-US') : ''), size: 15, y: H * 0.3, style: 'slam', hold: 1500 });
    },

    /* ----- Rare animals -----
       A moose or a herd of reindeer walks across the run, in time to be right there when you come. Bump into one and the run
       is over (the animal is fine). The arctic fox runs along in front of you for a while and then off into the forest. */
    moveAnimals(dt) {
      for (const ch of this.chunks) for (const w of ch.wild) {
        const A = ANIMALS[w.kind], gap = w.d - this.d, fox = w.kind === 'fox';
        if (gap > 170 || w.gone) continue;
        if (!w.told && gap < 130 && !this.crash) { w.told = true; snd.animal(w.kind); this.pop(A.say, fox ? 'LOOK AHEAD' : 'WATCH OUT', '#ffd75e'); }
        if (!w.on && gap < (fox ? 34 : 160)) {
          w.on = true;
          // How fast they must walk to be in the middle of the run when you get there.
          if (!fox) { const lead = w.list[0], to = w.side * (w.kind === 'deer' ? 9 : w.aim), v = Math.abs(to - lead.u) / Math.max(1, gap / Math.max(12, this.v)); for (const o of w.list) o.v = clamp(v, 1.8, 8) * (0.97 + 0.02 * (o.ph % 3)); }
        }
        if (!w.on) continue;
        w.t += dt;
        let left = 0;
        for (const o of w.list) {
          if (fox) {
            // Ten metres ahead of you, left and right, then off to the side.
            const run = w.t < 3.6;
            o.v += ((run ? this.v + (10 - (o.d - this.d)) * 0.9 : 13) - o.v) * Math.min(1, dt * 5);
            const du = run ? 4.2 * Math.cos(w.t * 1.5) : w.side * 11;
            o.u += du * dt; o.d += o.v * dt; o.h = Math.atan2(-du, Math.max(o.v, 1));
            const hop = Math.floor(o.walk / Math.PI); o.walk += dt * LEGS.fox.pace;
            if (Math.floor(o.walk / Math.PI) !== hop) this.puff(3, o.x, o.y + 0.1, o.d, 1.2, 1.6, this.parts, 0.22);
          } else { o.u += w.side * o.v * dt; o.walk += dt * LEGS[w.kind].pace * (0.5 + o.v / 6); }
          o.x = center(o.d) + o.u; o.y = height(o.x, o.d);
          if (Math.abs(o.u) < FLOOR + 24) left++;
          if (fox || this.crash) continue;
          // Into one, or right over it.
          const tall = w.kind === 'moose' ? 2.1 : 1.25, long = w.kind === 'moose' ? 1.35 : 0.95;
          if (Math.abs(o.d - this.d) < 0.75 && Math.abs(o.x - this.x) < long) {
            if (this.y - o.y < tall) { this.meet(w); this.hit(A.a.toLowerCase(), 'You bumped into ' + (w.kind === 'moose' ? 'a moose' : 'a reindeer') + ' (it is fine)'); return; }
            if (!w.over) { w.over = true; this.bonus += 1000; this.pop('OVER ' + A.a + '!', '+1,000', '#7fe3ff'); snd.trick(); }
          }
        }
        if (!left) w.gone = true;
        if (!w.met && !this.crash && (fox ? w.t > 1 : gap < 12)) this.meet(w);
      }
    },
    meet(w) {
      if (w.met) return; w.met = true;
      const A = ANIMALS[w.kind], first = !did('wl', w.kind);
      more('wl', w.kind, 1); this.dirty = true; this.bonus += A.pts; this.keepUp(); Arcade.stat('skiwild');
      this.pop('YOU MET ' + A.a, '+' + A.pts + (first ? '  NEW HAT!' : ''), '#ffd75e', first); snd.perfect();
    },

    /* ----- The ghost ----- */
    // Writes this run down, GHOST_HZ times a second (see readGhost for what the numbers are).
    record() {
      const R = this.rec;
      if (R.length / GHOST_N > this.t * GHOST_HZ || R.length >= GHOST_MAX * GHOST_HZ * GHOST_N) return;
      const c = (v) => clamp(Math.round(v), -32000, 32000), angle = (a) => c(turnTo(0, a, 1) * 1000);
      const dd = c((this.d - this.recD) * 100), dp = c((this.score - this.recP) / 10);
      this.recD += dd / 100; this.recP += dp * 10;
      const turn = Math.atan2(this.vx, this.v) + this.spin + (this.sw ? Math.PI : 0) + (this.grind && this.grindSide ? Math.PI / 2 : 0);
      R.push(dd, c((this.x - center(this.d)) * 100), c((this.y - height(this.x, this.d)) * 100), angle(turn), angle(this.flip), dp,
        (this.air ? 1 : 0) | (Math.round(clamp(this.crouch, 0, 1) * 7) << 1) | ((this.gk > 0.3 ? this.grabI + 1 : 0) << 4));
    },
    // Your best run, ready to be skied again: how far it was and how many points it had at every step.
    wakeGhost() {
      const s = ghost.s, n = (s.length / GHOST_N) | 0, d = new Float32Array(n), pts = new Float32Array(n);
      for (let i = 0; i < n; i++) { d[i] = (i ? d[i - 1] : 0) + s[i * GHOST_N] / 100; pts[i] = (i ? pts[i - 1] : 0) + s[i * GHOST_N + 5] * 10; }
      return { score: ghost.score, m: ghost.m, ride: ghost.ride, s, n, d, pts, at: null, gone: false };
    },
    // Where the ghost is now, between two steps. Skis past its last step are gone: that is where the run ended.
    ghostUpdate() {
      const R = this.rival, s = R.s, N = GHOST_N, k = this.t * GHOST_HZ, i = Math.min(k | 0, R.n - 2), f = Math.min(1, k - i), a = i * N, b = a + N;
      const d = lerp(R.d[i], R.d[i + 1], f), x = center(d) + lerp(s[a + 1], s[b + 1], f) / 100;
      R.gone = k > R.n - 1;
      R.at = { d, x, y: height(x, d) + lerp(s[a + 2], s[b + 2], f) / 100, turn: turnTo(s[a + 3] / 1000, s[b + 3] / 1000, f), flip: turnTo(s[a + 4] / 1000, s[b + 4] / 1000, f), bits: s[a + 6], pts: R.gone ? R.score : lerp(R.pts[i], R.pts[i + 1], f) };
      if (this.beat || this.score <= R.score) return;
      this.beat = true; more('st', 'ghosts', 1); this.dirty = true; Arcade.stat('skighost'); snd.medal();
      banner('YOU BEAT YOUR GHOST!', { color: '#7fe3ff', sub: 'KEEP GOING', size: 14, y: H * 0.3, style: 'slam', hold: 1500 });
    },

    /* ----- Photo mode -----
       F (or the PHOTO button on a phone) in the middle of a jump: the world stands still and you walk round the skier with the camera.
       SNAP takes the picture. It hangs on the wall of the lodge, and you can save it or share it. */
    photoReady() { return this.go && !this.crash && !this.school && !this.photo && this.air && !this.grind && this.airT > PHOTO_AIR; },
    photoBtn() { return W > H ? { x: W - 56, y: H - 126, r: 21 } : { x: W - 60, y: H - 148, r: 23 }; },
    photoStart() {
      if (!this.photoReady()) return;
      const pipe = this.pipeAir ? -this.pipeAir.side : this.x > center(this.d) ? -1 : 1;
      this.photo = { t: 0, yaw: pipe * 0.75, pitch: 0.06, dist: W > H ? 4.4 : 5.2, k: {}, drag: this.touch ? { x: null } : null, sel: 1, shot: null, flash: 0 };
      this.charging = false; this.charge = 0; snd.gate();
    },
    photoEnd() { this.photo = null; this.slowT = 0.8; snd.gate(); }, // Back into the jump, in slow motion first.
    photoUpdate(dt) {
      const P = this.photo, k = P.k, on = (...c) => c.some((q) => k[q]);
      P.t += dt; P.flash = Math.max(0, P.flash - dt * 2.2);
      if (P.shot) { P.shot.t += dt; return; }
      P.yaw += ((on('ArrowRight', 'KeyD') ? 1 : 0) - (on('ArrowLeft', 'KeyA') ? 1 : 0)) * 1.7 * dt;
      P.pitch = clamp(P.pitch + ((on('ArrowUp', 'KeyW') ? 1 : 0) - (on('ArrowDown', 'KeyS') ? 1 : 0)) * dt, -0.7, 1.35);
      this.photoZoom((on('Minus', 'NumpadSubtract', 'KeyQ') ? 1 : 0) - (on('Equal', 'NumpadAdd', 'KeyE') ? 1 : 0), dt);
    },
    photoZoom(by, dt = 0.25) { const P = this.photo; P.dist = clamp(P.dist * Math.exp(by * dt * 1.2), 2.2, 12); },
    // The buttons of photo mode, and of the picture you just took.
    photoUI() {
      const P = this.photo, wide = W > H, y = H - (wide ? 46 : 62), h = wide ? 34 : 44, btn = (x, w, label, go, main) => ({ x, y, w, h, go, label, main });
      if (P.shot) {
        const w = wide ? 150 : 132, x = W / 2 - w * 1.5 - 8;
        return [btn(x, w, coarse ? 'SHARE' : 'SAVE', () => savePicture(P.shot.blob, P.shot.name), true), btn(x + w + 8, w, 'ONE MORE', () => { P.shot = null; P.sel = 1; }), btn(x + 2 * w + 16, w, 'SKI ON', () => this.photoEnd())];
      }
      const z = wide ? 44 : 52, m = 132, x = W / 2 - m / 2;
      return [btn(x - z - 8, z, '-', () => this.photoZoom(1)), btn(x, m, 'SNAP', () => this.snap(), true), btn(x + m + 8, z, '+', () => this.photoZoom(-1)),
        { x: W - 100, y: 12, w: 88, h: wide ? 28 : 36, go: () => this.photoEnd(), label: 'SKI ON' }];
    },
    photoKey(e) {
      const P = this.photo;
      if (['KeyF', 'Escape'].includes(e.code)) { if (!e.repeat) this.photoEnd(); return; }
      if (P.shot) { if (e.code === 'KeyS') { if (!e.repeat) savePicture(P.shot.blob, P.shot.name); } else this.menuKey(e, this.photoUI(), P); return; }
      if (e.code === 'Space' || e.code === 'Enter') { if (!e.repeat) this.snap(); return; }
      P.k[e.code] = true;
    },
    // Take the picture: the 3D scene once more, bigger, with the trick's name on it. A small one goes on the lodge's wall.
    snap() {
      const P = this.photo, w = W > H ? 1280 : 960, h = Math.round(w * H / W), c = document.createElement('canvas'), g = c.getContext('2d');
      const name = this.airName() || (this.jumpFlight ? 'SKI JUMP' : 'BIG AIR');
      this.sync([w, h]); c.width = w; c.height = h; g.drawImage(glCanvas, 0, 0, w, h);
      const wall = document.createElement('canvas'); wall.width = Math.round(w * 0.375); wall.height = Math.round(h * 0.375); wall.getContext('2d').drawImage(c, 0, 0, wall.width, wall.height);
      const gr = g.createLinearGradient(0, h - 150, 0, h); gr.addColorStop(0, 'rgba(10,14,30,0)'); gr.addColorStop(1, 'rgba(10,14,30,0.75)'); g.fillStyle = gr; g.fillRect(0, h - 150, w, 150);
      let size = 34; do { g.font = font(size); size -= 2; } while (size > 12 && g.measureText(name).width > w - 340);
      g.textBaseline = 'alphabetic'; g.fillStyle = '#ffffff'; g.textAlign = 'left'; g.fillText(name, 34, h - 34);
      g.font = font(16); g.fillStyle = '#ffd75e'; g.fillText('ENDLESS SKI', 34, h - 82); g.textAlign = 'right'; g.fillStyle = '#ffffff'; g.fillText('jurtu.com', w - 34, h - 34);
      P.shot = { c, name, t: 0, blob: null }; P.flash = 1; P.sel = 0;
      try { c.toBlob((b) => { if (P.shot) P.shot.blob = b; }, 'image/jpeg', 0.92); } catch (e) {} // Made now, so that the phone lets you share it the moment you ask.
      try { photos.unshift({ s: wall.toDataURL('image/jpeg', 0.75), n: name, m: Math.floor(this.d) }); photos.length = Math.min(photos.length, PHOTOS); savePhotos(); } catch (e) {}
      snd.shutter(); Arcade.stat('skiphoto');
    },
    // What you have done so far in this jump: flips, spins, shifties and grabs.
    airName() {
      const sp = Math.round(Math.abs(this.spin) / Math.PI) * 180, fl = Math.round(Math.abs(this.flip) / (Math.PI * 2) + (this.photo ? 0.25 : 0));
      return [fl ? flipName(Math.sign(this.flip) * fl) : '', sp || '', this.shiftyName(this.shifties), this.grabName(this.grabs), this.grabOn >= 0 ? this.poseName(this.grabOn) : ''].filter(Boolean).join(' ');
    },

    /* ----- Ski school -----
       A lesson begins with a card (phase how): the skier shows the trick over and over, and the card says how it goes. Then you ski
       the practice hill (phase ski) until you have done it often enough, and get your stars (phase done): three without a slip,
       two for one or two slips, one for more. A slip is a crash or a sketchy landing. */
    card() { const L = this.school; return L && L.phase !== 'ski' ? L.phase : ''; }, // The card that is open: how, done or none.
    lessonGo() {
      const L = this.school;
      L.phase = 'ski'; L.t = 0; this.go = true; this.t = 0; snd.note(880, 0.3, 'square', 0.035);
      Object.assign(this, { x: center(PARK_AT + 3), d: PARK_AT + 3, v: 9, vx: 0, vy: 0, air: false, airT: 0, spin: 0, flip: 0, tw: 0, gk: 0, sw: false, swapT: 0, pipeTilt: 0, grind: null, cam: null });
      this.y = this.lastG = this.ground(this.x, this.d);
    },
    lessonDid(kind, n) {
      const L = this.school;
      if (kind !== L.les.kind || L.end >= 0 || L.phase !== 'ski') return;
      L.got = Math.min(L.les.need, L.got + n);
      if (L.got < L.les.need) { snd.ding(L.got * 3); return; }
      L.end = 0; L.stars = L.slips ? (L.slips > 2 ? 1 : 2) : 3;
      most('sc', L.les.id, L.stars); this.dirty = true; snd.medal();
      if (lessonsDone() === LESSONS.length) Arcade.stat('skischool');
    },
    schoolUpdate(dt) {
      const L = this.school; L.t += dt;
      if (L.end < 0) return;
      // Done: slow down, and the card with the stars comes.
      L.end += dt; this.v *= Math.exp(-dt * 1.2);
      if (L.end > 1.4 && (!this.air || L.end > 3) && !this.grind) { L.phase = 'done'; L.t = 0; L.sel = 0; this.left = this.right = this.up = this.down = this.touch = false; }
    },
    // After a slip: you stand at the start of the next try.
    standUp() {
      const d = this.units.find((u) => u > this.d + 1) || this.d + 5;
      Object.assign(this, { crash: null, d: d + 1, x: center(d + 1), v: 13, vx: 0, vy: 0, air: false, airT: 0, spin: 0, flip: 0, tw: 0, gk: 0, sw: false, edge: 0, lean: 0, grind: null, wallR: null, pipeAir: null, pipeTilt: 0, bump: 0, jumpQ: 0, cam: null, trail: [], trailD: -1, flash: 1, mult: 1, multT: 0, boost: 0, swapT: 0, shifties: 0, shiftyT: -1 });
      this.y = this.lastG = this.ground(this.x, this.d); this.grabs = []; this.grabOn = -1;
      this.gen();
    },
    toSchool(i) { this.reset({ school: i }); snd.gate(); },
    // Out of the school and back into the lodge, on its school page.
    leaveSchool() { const i = this.school.i; this.reset(); this.openLodge('school'); this.lodge.sel = i + 1; },
    schoolUI() {
      const L = this.school, wide = W > H, P = this.schoolPanel(), h = wide ? 32 : 40, y = P.y + P.h - h - 12, w = (P.w - 32) / 2;
      if (L.phase === 'how') return [{ x: P.x + 12, y, w, h, go: () => this.lessonGo(), label: 'START', main: true }, { x: P.x + 20 + w, y, w, h, go: () => this.leaveSchool(), label: 'BACK' }];
      const next = L.i + 1 < LESSONS.length, w3 = (P.w - 40) / 3;
      return [next && { x: P.x + 12, y, w: w3, h, go: () => this.toSchool(L.i + 1), label: 'NEXT', main: true }, { x: P.x + 20 + w3, y, w: w3, h, go: () => this.toSchool(L.i), label: 'AGAIN', main: !next }, { x: P.x + 28 + w3 * 2, y, w: w3, h, go: () => this.leaveSchool(), label: 'LODGE' }].filter(Boolean);
    },
    schoolPanel() {
      if (this.school.phase === 'done') return W > H ? { x: W / 2 - 180, y: H / 2 - 105, w: 360, h: 210 } : { x: 20, y: H / 2 - 125, w: W - 40, h: 250 };
      return W > H ? { x: W * 0.5, y: 14, w: W * 0.5 - 14, h: H - 28 } : { x: 10, y: H * 0.52, w: W - 20, h: H * 0.48 - 10 };
    },
    leaveBtn() { return { x: W - 92, y: 10, w: 82, h: 26 }; }, // While you ski the practice hill.
    // The skier on the lesson's card, showing the trick over and over.
    demo() {
      const L = this.school, D = L.les.demo; if (L.phase !== 'how') return;
      const u0 = this.units[0], T1 = D.pipe ? 3.4 : 2.7, q = (L.t % T1) / T1, k = clamp((q - 0.2) / 0.55, 0, 1), e = smooth(clamp((k - 0.06) / 0.86, 0, 1));
      Object.assign(this, { d: PARK_AT + 3, x: center(PARK_AT + 3), v: 0.01, vx: 0, edge: 0, air: false, airT: 0, spin: 0, flip: 0, tw: 0, sw: false, pipeTilt: 0, grind: null, swapT: 0 });
      let y = this.ground(this.x, this.d);
      this.crouch = q < 0.2 ? smooth(q / 0.2) * 0.95 : k >= 1 ? 0.9 * (1 - clamp((q - 0.75) / 0.12, 0, 1)) + 0.25 : 0.55;
      if (D.jump) {
        y += 4 * D.jump * k * (1 - k); this.air = k > 0 && k < 1; this.airT = this.air ? 1 : 0;
        const spin = (D.spin || 0) * Math.PI * e; if (k >= 1 && D.spin % 2) this.sw = true; else this.spin = k >= 1 ? 0 : spin;
        this.flip = k >= 1 ? 0 : (D.flip || 0) * Math.PI * 2 * e;
        if (D.shifty) this.tw = Math.sin(Math.PI * clamp((k - 0.2) / 0.6, 0, 1)) * SHIFTY_TW;
        if (D.grab !== undefined) { this.grabI = D.grab; this.grabSide = 1; this.gk = smooth(Math.min(k, 1 - k) * 5); }
      } else if (D.side || D.swap) {
        // On the middle rail of the first try.
        this.d = u0 + 50; this.x = center(this.d); y = railTop({ d: u0 + 40, len: 20, u: 0, top: 0.95 }, this.d); this.crouch = 0.45;
        this.grind = { type: 'rail', d: u0 + 40, len: 20, u: 0, top: 0.95, w: 0.12 }; this.grindSide = !!D.side;
        if (D.swap) { const h = clamp((q - 0.35) / 0.14, 0, 1); this.sw = Math.floor(L.t / T1) % 2 === 0 ? q > 0.35 : q <= 0.35; this.swapT = h > 0 && h < 1 ? SWAP_T * (1 - h) : 0; }
      } else if (D.pipe) {
        // Up one wall of the halfpipe, out of it, and back in.
        const f = this.pipeAt(center(u0 + 46), u0 + 46), top = f ? f.hw + f.R - 0.3 : 12, a = clamp(q / 0.34, 0, 1), b = clamp((q - 0.34) / 0.32, 0, 1), c = clamp((q - 0.66) / 0.34, 0, 1);
        this.d = u0 + 46; const off = top * (q < 0.34 ? a * a * 0.5 + a * 0.5 : q < 0.66 ? 1 : 1 - (c * 1.5 - c * c * 0.5));
        this.x = center(this.d) + off; y = this.ground(this.x, this.d) + 4 * 2.2 * b * (1 - b);
        this.pipeTilt = f ? Math.min(1.25, Math.max(0, off - f.hw) / f.R * 1.35) : 0; this.vx = 0.01 * (q < 0.5 ? 6 : -6); this.crouch = 0.4; this.air = b > 0 && b < 1; this.airT = this.air ? 1 : 0;
      }
      this.y = this.lastG = y;
    },
    moveBits(dt) {
      for (const list of [this.parts, this.sparks]) {
        for (const p of list) {
          p.life -= dt; p.vy -= 9 * dt; p.vx *= 1 - dt * 1.5; p.vd *= 1 - dt * 1.2;
          p.x += p.vx * dt; p.y += p.vy * dt; p.d += p.vd * dt;
        }
      }
      this.parts = this.parts.filter((p) => p.life > 0).slice(-700);
      this.sparks = this.sparks.filter((p) => p.life > 0).slice(-120);
      for (const p of this.pops) p.life -= dt;
      if (this.combos.length && (this.combos[0].t += dt) > 2.1) { this.combos.shift(); this.comboOn(); }
      this.pops = this.pops.filter((p) => p.life > 0);
      this.shake = Math.max(0, this.shake - dt * 1.5);

      // Camera: behind and above, swinging round with your direction.
      const head = Math.atan2(this.vx, this.v) * 0.6, k = Math.min(1, dt * 4);
      const CV = CAMS[this.camK || 0];
      const tx = this.x - Math.sin(head) * CV.back, td = this.d - Math.cos(head) * CV.back, ty = Math.max(this.y, this.ground(tx, td)) + CV.up; // ground: stay above the roofs behind you too.
      if (!this.cam) this.cam = { x: tx, y: ty, d: td, h: head };
      const c = this.cam;
      c.x += (tx - c.x) * k; c.d = td; c.y += (ty - c.y) * Math.min(1, dt * 6); c.h += (head - c.h) * k;
      // Leaning into a carve: the more edge and the faster you go, the deeper. In the air you straighten up.
      const lean = this.air || this.grind || !this.go ? 0 : this.edge * (0.5 + 0.75 * clamp((this.v - 8) / 24, 0, 1));
      this.lean += (lean - this.lean) * Math.min(1, dt * 8);
      const tuck = !this.go ? (this.locker ? 0.04 : 0.4) : this.air ? 0.85 : this.tucking ? 1 : this.braking ? 0.15
        : Math.min(1, 0.25 + 0.55 * clamp((this.v - 14) / 24, 0, 1) + (this.charging ? 0.6 * this.charge : 0));
      this.crouch += (tuck - this.crouch) * Math.min(1, dt * 4);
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
      if (S && S.lost) { this.drawLoading('3D IS COMING BACK...', ''); return; }
      if (!S) { this.drawLoading(!failed ? 'LOADING 3D...' : T ? 'SORRY, YOUR BROWSER' : '3D DIDN\'T LOAD', !failed ? '' : T ? 'CAN\'T SHOW 3D GAMES' : 'CHECK YOUR CONNECTION'); return; }
      if (this.lodge) { this.drawLodge(); ctx.textBaseline = 'alphabetic'; return; }
      if (!this.cam) this.moveBits(0);
      this.sync();
      ctx.save();
      if (this.shake > 0 && !this.photo && !Arcade.calm()) ctx.translate(rand(-1, 1) * this.shake * 8, rand(-1, 1) * this.shake * 6);
      ctx.drawImage(glCanvas, -6, -6, W + 12, H + 12);
      ctx.restore();
      if (this.flash > 0) { ctx.globalAlpha = this.flash; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; } // Standing up again in ski school.
      ctx.textBaseline = 'top';
      if (this.photo) this.drawPhoto();
      else if (this.card()) this.drawLesson();
      else if (!this.go) this.drawGate();
      else this.drawHud();
      ctx.textBaseline = 'alphabetic';
    },
    drawLoading(a, b) {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#5f92d4'); g.addColorStop(1, '#e2ecf5');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ffffff'; ctx.font = font(12); ctx.textAlign = 'center';
      ctx.fillText(a, W / 2, H / 2); if (b) ctx.fillText(b, W / 2, H / 2 + 24);
      ctx.textAlign = 'left';
    },

    // Copy the game into the 3D scene, then render it. shot: the size of a photo, bigger than the game screen.
    sync(shot) {
      const s = S, scene = s.scene, cam = s.camera;
      // Match the game screen's size, but stay under about a million pixels so phones keep up.
      // A phone that can't keep up (under about 38 frames a second for 3 seconds) gets a lighter picture, if that helps (see Arcade.gfx.step).
      const now = (document.timeline && document.timeline.currentTime) || performance.now(), fdt = Math.min(0.1, (now - (s.last || now)) / 1000); s.last = now;
      if (fdt > 0 && this.go) {
        s.watch += fdt; s.lag = s.lag * 0.97 + fdt * 0.03;
        if (s.watch > 3 && Arcade.gfx?.step) { const q = Arcade.gfx.step('ski', s, s.lag, 1 / 38); if (q !== s.q) setQuality(q); s.watch = 0; }
      }
      const cw = ctx.canvas.width, chh = ctx.canvas.height, k = Math.min(1, Math.sqrt(s.pixels / (cw * chh)));
      const [rw, rh] = shot || [Math.round(cw * k), Math.round(chh * k)];
      if (glCanvas.width !== rw || glCanvas.height !== rh) s.renderer.setSize(rw, rh, false);

      // Light and sky for this weather.
      const [A, B, f0] = skyAt(this.school ? WX_BLEND : this.d, this.wx0), f = f0 * f0 * (3 - 2 * f0);
      const col = (key, out) => out.set(A[key]).lerp(new T.Color(B[key]), f), num = (key) => A[key] + (B[key] - A[key]) * f;
      const night = num('night'), lit = num('lit'), elev = num('elev'), az = num('az'), u = s.skyMat.uniforms;
      col('fog', scene.fog.color); scene.fog.density = num('fogD'); col('top', u.top.value); col('hor', u.hor.value);
      col('sun', u.sunCol.value); u.size.value = night > 0.5 ? 0.45 : 1;
      col('cl', u.cloudCol.value); u.cover.value = num('cov'); u.time.value = this.t + this.d * 0.05;
      if (night > 0.5) u.sunCol.value.multiplyScalar(0.5);
      const sd = u.sunDir.value.set(Math.sin(az), Math.sin(elev), -Math.cos(az) * Math.cos(elev)).normalize();
      col('sun', s.sun.color); s.sun.intensity = num('sunI');
      col('hs', s.hemi.color); col('hg', s.hemi.groundColor); s.hemi.intensity = num('hI');
      s.renderer.toneMappingExposure = num('exp');
      s.stars.material.opacity = night; s.auroraMat.uniforms.night.value = num('aur'); s.auroraMat.uniforms.time.value = this.t;
      s.lamp.intensity = Math.max(0, night - 0.4) * 25;
      s.sparkle.value = s.q > 0 ? (1 - night * 0.7) * clamp(1.4 - scene.fog.density * 120, 0, 1) : 0;
      // The ski jump: built at the start of a run, gone once it is far behind.
      if (this.sj && !s.sjMesh && this.d < JUMP_LIP + JUMP_HILL + 150) { s.sjMesh = skiJumpMesh(this); scene.add(s.sjMesh); s.sjBoard.draw(this.sj.dist); }
      else if (s.sjMesh && this.d > JUMP_LIP + JUMP_HILL + 150) { dropMesh(s.sjMesh); s.sjMesh = null; }
      // Give every new chunk a terrain tile.
      for (const t of s.tiles) if (t.chunk && !this.chunks.includes(t.chunk)) { t.chunk = null; t.visible = false; }
      for (const ch of this.chunks) {
        if (s.tiles.some((t) => t.chunk === ch)) continue;
        const t = s.tiles.find((q) => !q.chunk); if (t) fillTile(t, ch);
      }
      // Trees, rocks and kickers only change when the chunks do.
      const key = this.chunks.map((c) => c.d0).join(',') + (s.q < 0 ? '|thin' : '');
      if (key !== s.built) {
        s.built = key;
        const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), sc = new T.Vector3();
        let n = 0, r = 0, f = 0;
        for (const ch of this.chunks) {
          // At the extra-low quality only one forest tree in four is drawn beyond about 150 m. They are all drawn again
          // (this runs each time a new stretch comes into view) well before you can reach them.
          const thin = s.q < 0 && ch.d0 - this.d > 150;
          let skip = 0;
          for (const o of ch.forest) { if (f >= 7000) break; if (thin && skip++ % 4) continue; q.setFromEuler(e.set(0, o.r, 0)); p.set(o.x, o.y - 0.2, -o.d); sc.set(o.s, o.s * o.h, o.s); s.forest.setMatrixAt(f++, m.compose(p, q, sc)); }
          for (const o of ch.trees) { if (n >= 1200) break; q.setFromEuler(e.set(0, o.r, 0)); p.set(o.x, o.y - 0.15, -o.d); sc.set(o.s, o.s * o.h, o.s); s.trees.setMatrixAt(n++, m.compose(p, q, sc)); }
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
        s.coins.count = this.card() === 'how' ? 0 : n; s.coins.instanceMatrix.needsUpdate = true; // None in front of the lesson's card.
      }

      // Chairs going round the chairlift, lamps that light up at night, and the DJ booth's lights.
      this.moveLift(s);
      s.lampMat.color.set('#6a6658').lerp(LAMP_ON, clamp(lit * 1.3 - 0.2, 0, 1));
      s.glow.material.opacity = clamp(lit * 1.3 - 0.3, 0, 0.8);
      const beat = 0.6 + 0.6 * Math.max(0, Math.sin(this.t * 8.4)), beat2 = 0.6 + 0.6 * Math.max(0, Math.sin(this.t * 8.4 + 3.1));
      s.boothGlow.emissiveIntensity = beat; s.boothGlow2.emissiveIntensity = beat2;
      // The village: windows light up in the evening, the lights on the eaves twinkle, and the chimneys smoke.
      s.winMat.emissiveIntensity = 0.1 + clamp(lit * 1.3 - 0.1, 0, 1) * 1.6;
      s.bulbMat.opacity = 0.45 + 0.55 * clamp(lit * 1.5, 0, 1) * (0.75 + 0.25 * Math.sin(this.t * 3));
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
            p.y += 0.72; s.crowdHead.setMatrixAt(n, m.compose(p, q, one)); n++;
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
      // The slalom's curtains of light: green for a gate you took, red for one you missed, yellow for the next one.
      // The light over an event's start gate goes out once you are past it.
      s.veils.next.opacity = 0.5 + 0.18 * Math.sin(this.t * 7);
      for (const m of s.feats) {
        const f2 = m.feat;
        if (m.veil) { const g2 = f2.gate, E = this.ev, on = E && E.gates && E.gates.includes(g2); m.veil.material = s.veils[g2.state !== 'idle' ? g2.state : on ? (E.gates[E.got + E.missed] === g2 ? 'next' : 'wait') : 'idle']; }
        else if (m.beam) m.beam.visible = !f2.ev.state;
      }
      // The animals: a body, and four legs that swing from the hips.
      s.redNose.visible = false;
      for (const kind in s.wild) {
        const M = s.wild[kind], LG = LEGS[kind], m = new T.Matrix4(), l = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), p = new T.Vector3(), one = new T.Vector3().setScalar(LG.size || 1);
        let nb = 0, nl = 0;
        for (const ch of this.chunks) for (const w of ch.wild) if (w.kind === kind && !w.gone) w.list.forEach((o, i) => {
          if (nb >= 10) return;
          const go = w.on ? 1 : 0, fox = kind === 'fox', hop = go * (fox ? 0.16 : kind === 'deer' ? 0.07 : 0.03) * Math.abs(Math.sin(o.walk));
          q.setFromEuler(e.set(fox ? go * 0.12 * Math.cos(o.walk) : 0, o.h, 0)); m.compose(p.set(o.x, o.y + hop, -o.d), q, one); M.body.setMatrixAt(nb++, m);
          LG.at.forEach(([x, y, z], j) => {
            const a = go * LG.step * Math.sin(o.walk + (fox ? (j > 1 ? 2.4 : 0) + (j % 2) * 0.4 : (j === 0 || j === 3 ? 0 : Math.PI)));
            l.makeRotationX(a).setPosition(x, y, z).premultiply(m); M.legs.setMatrixAt(nl++, l);
          });
          if (kind === 'deer' && i === 0) { s.redNose.visible = true; s.redNose.position.set(0, 1.47, -1.27).applyMatrix4(m); }
        });
        M.body.count = nb; M.legs.count = nl; M.body.instanceMatrix.needsUpdate = M.legs.instanceMatrix.needsUpdate = true;
      }
      // Your ghost: see-through, and more so when it is right by you.
      if (this.rival && !s.ghost) { s.ghost = makeGhost(this.rival.ride); scene.add(s.ghost.root); }
      if (s.ghost) {
        const g2 = s.ghost, R = this.rival && this.rival.at, show = !!(this.rival && (R || !this.go) && !this.photo);
        g2.root.visible = show && !(this.rival.gone && this.t * GHOST_HZ > this.rival.n + 8);
        if (show) {
          const a = R || { d: this.d, x: this.x, y: this.y, turn: 0, flip: 0, bits: 2 }, near = Math.hypot(a.d - this.d, a.x - this.x, a.y - this.y), grab = a.bits >> 4;
          g2.root.position.set(a.x, a.y, -a.d); g2.flip.rotation.set(-a.flip, 0, 0); g2.turn.rotation.set(0, -a.turn, 0);
          g2.mat.opacity = this.rival.gone ? 0.15 : 0.18 + 0.4 * clamp((near - 1) / 7, 0, 1);
          poseSkier(g2, ((a.bits >> 1) & 7) / 7, !!(a.bits & 1) && Math.abs(a.flip) > 0.2, grab ? { pose: (g2.board ? BOARD_POSES : GRAB_POSES)[clamp(grab - 1, 0, 11)], side: 1, k: 1 } : null);
        }
      }
      // The skier.
      const sk = s.skier, heading = Math.atan2(this.vx, this.v);
      sk.root.position.set(this.x, this.y, -this.d);
      // Facing: your heading, plus the spin, plus half a turn when riding backwards. A switch-up on a rail turns you round with a hop.
      const swap = this.swapT / SWAP_T;
      sk.root.rotation.set(0, -heading, 0);
      sk.root.position.y += Math.sin(swap * Math.PI) * 0.35;
      sk.flip.rotation.set(-this.flip, 0, this.pipeTilt); // On a halfpipe wall you stand square to it.
      sk.turn.rotation.set(0, -this.spin - (this.sw ? Math.PI : 0) + swap * Math.PI - (this.grind && this.grindSide ? Math.PI / 2 : 0) + this.tw * 0.3, 0);
      sk.lean.rotation.set(0, 0, -this.lean * 0.45);
      if (this.wallR) sk.lean.rotation.z = Math.sign(this.wallR.f.u) * 1.1 * Math.sin(Math.PI * Math.min(this.wallR.t / 0.85, 1));
      if (this.crash) {
        const t = Math.min(this.crash.t * 1.5, 1);
        sk.lean.rotation.set(-t * 1.4, 0, (this.crash.vx >= 0 ? -1 : 1) * t * 1.2);
        sk.root.position.y += Math.sin(t * Math.PI) * 0.8;
      }
      const big = this.air && this.airT > 0.3;
      poseSkier(sk, this.crouch, big && !!this.flip, this.gk > 0.01 ? { pose: (sk.board ? BOARD_POSES : GRAB_POSES)[this.grabI], side: this.grabSide, k: this.gk } : null, this.look, this.tw);
      const gy = this.ground(this.x, this.d);
      s.blob.position.set(this.x, gy + 0.04, -this.d);
      s.blob.material.opacity = this.y - gy > 0.4 && !this.card() === 'how' ? (0.3 / (1 + (this.y - gy) * 0.4)) * (1 - night * 0.4) : 0; // Helps judge a landing.

      // Ski tracks. A gap in the trail (a jump) squeezes the ribbon to nothing.
      s.tracks.forEach((m, side) => {
        const P = m.geometry.attributes.position.array, off = side ? 0.13 : -0.13;
        let last = { x: this.x, d: this.d, h: 0 };
        for (let j = 0; j < TRACK; j++) {
          const p = this.trail[j], q = p || last, hw = p ? 0.045 : 0; last = q;
          const cx = q.x + Math.cos(q.h) * off, cd = q.d - Math.sin(q.h) * off, y = q.r != null ? q.r + 0.1 : height(cx, cd) + 0.03; // On a roof, the tracks are up on it.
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
        // The weather says how many there are, and how hard the wind blows them sideways. In a blizzard the box is smaller, so the snow is thicker.
        const P = s.flakes.geometry.attributes.position.array, c = this.cam, wind = num('wind'), n = Math.round(FLAKES * num('snow') * (s.q < 0 ? 0.5 : 1)), wide = 60 - 30 * wind, long = 70 - 34 * wind;
        for (let j = 0; j < n; j++) {
          const fall = (this.fallT * (1.2 + hash(j, 4) + wind * 3) + hash(j, 5) * 30) % 30;
          const ahead = (((hash(j, 3) * long - this.d - this.t * 2) % long) + long) % long, side = (((hash(j, 1) * wide + this.fallT * wind * (11 + 7 * hash(j, 6))) % wide) + wide) % wide;
          P[j * 3] = c.x + side - wide / 2 + Math.sin(this.t * 0.7 + j) * 0.6;
          P[j * 3 + 1] = c.y + hash(j, 2) * 30 + 7 - fall - ahead * SLOPE;
          P[j * 3 + 2] = -(c.d + ahead - 4);
        }
        s.flakes.geometry.setDrawRange(0, n); s.flakes.geometry.attributes.position.needsUpdate = true;
        s.flakes.material.opacity = 0.8 - night * 0.3;
        s.flakes.material.size = 0.12 + wind * 0.13;
      }

      // Camera, the sun's shadow box, and things that follow the camera.
      const c = this.cam;
      cam.position.set(c.x, c.y, -c.d);
      const lookD = this.d + Math.cos(c.h) * 26, lookX = this.x + Math.sin(c.h) * 26;
      // Look down at the snow ahead when it drops away steeply, like off the ski jump.
      const lookG = this.ground(lookX, lookD) + 2;
      cam.lookAt(lookX, clamp(lookG, this.y - 16, this.y - (W > H ? 5.7 : 3.9)), -lookD);
      cam.rotateZ(-this.lean * 0.05);
      cam.aspect = W / H; cam.fov = (W > H ? 50 : 64) + CAMS[this.camK || 0].fov + clamp(this.v - 14, 0, 30) * 0.3;
      if (this.locker) {
        // In the locker the camera swings round in front of you, and the picture slides over to make room for the list.
        const a = Math.sin(this.locker.t * 0.45) * 0.7, r = W > H ? 3.8 : 5.6;
        cam.position.set(this.x + Math.sin(a) * r, this.y + 1.25, -(this.d + Math.cos(a) * r));
        cam.lookAt(this.x, this.y + (W > H ? 0.85 : 0.75), -this.d); cam.fov = 42;
        const rw = s.renderer.domElement.width, rh = s.renderer.domElement.height;
        cam.setViewOffset(rw, rh, W > H ? rw * 0.25 : 0, W > H ? 0 : rh * 0.22, rw, rh);
      } else if (this.card() === 'how') {
        // On a lesson's card you see the trick from the side, with room for the card.
        const D = this.school.les.demo, a = (D.flip ? 1.25 : D.pipe ? 0.5 : D.side || D.swap ? 1.05 : 0.75) + 0.22 * Math.sin(this.school.t * 0.4), r = (W > H ? 5.4 : 7.4) + (D.pipe ? 5 : 0), base = this.ground(this.x, this.d);
        cam.position.set(this.x + Math.sin(a) * r * (D.pipe ? -1 : 1), base + 1.9 + (D.pipe ? 1.5 : 0), -(this.d + Math.cos(a) * r));
        cam.lookAt(this.x, base + (D.jump ? 1.25 + (this.y - base) * 0.35 : 1.1), -this.d); cam.fov = 46;
        const rw = s.renderer.domElement.width, rh = s.renderer.domElement.height;
        cam.setViewOffset(rw, rh, W > H ? rw * 0.25 : 0, W > H ? 0 : rh * 0.24, rw, rh);
      } else {
        if (cam.view && cam.view.enabled) cam.clearViewOffset();
        if (this.photo) {
          // Photo mode: round the skier, but never under the snow.
          const Q = this.photo, r = Q.dist, cx = this.x + Math.sin(Q.yaw) * Math.cos(Q.pitch) * r, cd = this.d + Math.cos(Q.yaw) * Math.cos(Q.pitch) * r;
          cam.position.set(cx, Math.max(this.y + 0.8 + Math.sin(Q.pitch) * r, this.ground(cx, cd) + 0.35), -cd);
          cam.lookAt(this.x, this.y + 0.75, -this.d); cam.fov = W > H ? 46 : 54;
        }
      }
      cam.updateProjectionMatrix();
      s.sun.position.set(this.x + sd.x * 150, this.y + sd.y * 150, -this.d + sd.z * 150);
      s.sun.target.position.set(this.x, this.y, -this.d - 15);
      s.lamp.position.set(this.x, this.y + 1.8, -this.d + 0.5);
      s.lamp.target.position.set(this.x + Math.sin(heading) * 20, this.y - 4, -this.d - 20);
      // Photo mode in the dark: the camera has a light of its own.
      if (this.photo) { s.lamp.position.copy(cam.position); s.lamp.target.position.set(this.x, this.y + 0.8, -this.d); s.lamp.intensity = lit * 11; s.lamp.target.updateMatrixWorld(); }
      s.sky.position.copy(cam.position); s.stars.position.copy(cam.position); s.aurora.position.copy(cam.position);
      const pd = this.d + 470, pc = center(pd); s.peaks.position.set(pc, height(pc, pd) - 60, -pd);
      s.ranges.forEach((r, i) => {
        r.position.set(pc, height(pc, pd) - 60 - i * 40, -(this.d + 800 + i * 330));
        const clear = clamp((0.007 - scene.fog.density) / 0.004, 0, 1); // In fog and snow you can't see that far.
        r.material.color.copy(scene.fog.color).lerp(u.top.value, (0.22 - i * 0.12) * clear).multiplyScalar(lerp(1, 0.9 + i * 0.07, clear));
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
          if (!inPark(d2) || f.end) continue;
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

    // The start gate (lights, countdown, and the buttons for the outfit, the lodge and the ghost), or the locker.
    drawGate() {
      const U = this.gateLayout();
      if (!this.locker) {
        // Three lights go red one by one, then the gate opens.
        const n = 3 - Math.ceil(this.gateT), cy = H * (W > H ? 0.11 : 0.14);
        box({ x: W / 2 - 62, y: cy - 20, w: 124, h: 40 }, 'rgba(14,18,36,0.75)', null, 12);
        for (let i = 0; i < 3; i++) {
          ctx.beginPath(); ctx.arc(W / 2 - 38 + i * 38, cy, 12, 0, 7);
          ctx.fillStyle = i < n ? '#ff3b4a' : 'rgba(255,255,255,0.15)'; ctx.fill();
        }
        text(this.rival ? 'BEAT ' + this.rival.score.toLocaleString('en-US') + '!' : 'READY?', W / 2, cy + 34, 14, this.rival ? '#7fe3ff' : '#ffffff', 'center');
        text(coarse ? 'TAP OR SWIPE UP TO DROP IN' : 'SPACE TO DROP IN', W / 2, cy + 58, 8, '#ffd75e', 'center');
        const pulse = 0.5 + 0.5 * Math.sin(this.gateT * 6), line = 'rgba(127,227,255,' + (0.55 + 0.45 * pulse) + ')', big = coarse ? 10 : 9;
        for (const [b, pic, name, k] of [[U.outfit, 'gear', 'OUTFIT', 'O'], [U.lodge, 'lodge', 'LODGE', 'L'], [U.ghost, 'ghost', 'RACE YOUR GHOST', 'G']]) {
          if (!b) continue;
          const label = coarse ? name : name + ' [' + k + ']'; ctx.font = font(big); const w = ctx.measureText(label).width + 26, x = b.x + (b.w - w) / 2, my = b.y + b.h / 2;
          box(b, 'rgba(14,18,36,0.8)', line); icon(ctx, pic, x, my - 10, 20); text(label, x + 26, my - big / 2, big, '#7fe3ff', 'left');
        }
        const w = WEATHER[this.wx0]; this.chips([{ pic: w.id, str: w.name + (w.more ? '  ' + w.say : ''), col: '#ffffff' }], H - 40);
        return;
      }
      const L = this.locker, P = U.panel;
      box(P, 'rgba(14,18,36,0.86)', 'rgba(127,227,255,0.6)', 12);
      text('LOCKER', P.x + 14, P.y + 12, 14, '#ffffff', 'left');
      text(gearAll.filter((g) => unlocked(g.it)).length + ' OF ' + gearAll.length + ' FOUND', P.x + P.w - 14, P.y + 16, 7, '#ffd75e', 'right');
      U.rows.forEach((r, i) => {
        const [slot, lbl] = SLOTS[i], label = slot === 'skis' && pick('ride', L.o).board ? 'BOARD' : lbl, list = OUTFIT[slot], k = clamp(L.o[slot] | 0, 0, list.length - 1), it = list[k], ok = unlocked(it), sel = L.row === i;
        if (sel) box(r, 'rgba(255,255,255,0.08)', coarse ? null : 'rgba(255,215,94,0.7)', 6);
        const cy = r.y + r.h / 2, mid = r.x + r.w * 0.3, nx = (mid + r.x + r.w) / 2;
        text(label, r.x + 8, cy - 4, 7, '#9aa8cc', 'left');
        text('<', mid + 8, cy - 5, 10, '#7fe3ff', 'left'); text('>', r.x + r.w - 8, cy - 5, 10, '#7fe3ff', 'right');
        text(it.name, nx, ok ? cy - 5 : cy - 9, 8, ok ? '#ffffff' : '#7b8299', 'center');
        if (!ok) text(howTo(it), nx, cy + 4, 5, '#ff8a9e', 'center');
        text((k + 1) + '/' + list.length, nx, cy + (ok ? 7 : 11), 5, '#5e6788', 'center');
      });
      const rnd = U.random, done = U.done, onBtns = L.row === SLOTS.length && !coarse;
      box(rnd, 'rgba(127,227,255,0.12)', onBtns ? 'rgba(255,215,94,0.7)' : 'rgba(127,227,255,0.5)', 6);
      text(coarse ? 'RANDOM' : 'RANDOM [R]', rnd.x + rnd.w / 2, rnd.y + 11, 8, '#7fe3ff', 'center');
      box(done, '#ffd75e', null, 6);
      text('DONE', done.x + done.w / 2, done.y + 10, 10, '#1b2140', 'center');
      if (!coarse) text('UP/DOWN PICK  LEFT/RIGHT CHANGE  SPACE DONE', P.x + P.w / 2, P.y + P.h - 12, 5, '#c9d2ea', 'center');
    },
    // Little signs in a row at y (one under the other on an upright phone): { pic, str, col, small, arrow }. arrow: -1 left, 0 straight on, 1 right.
    chips(list, y) {
      const wide = W > H, h = 24, size = (c) => { ctx.font = font(9); let w = 34 + ctx.measureText(c.str).width; if (c.small) { ctx.font = font(6); w += 8 + ctx.measureText(c.small).width; } return w + (c.arrow === undefined ? 0 : 20); };
      const ws = list.map(size); let x = W / 2 - (ws.reduce((a, w) => a + w, 0) + (list.length - 1) * 8) / 2;
      list.forEach((c, i) => {
        const w = ws[i]; if (!wide) x = W / 2 - w / 2;
        box({ x, y, w, h }, 'rgba(14,18,36,0.72)', c.line || null, 7); icon(ctx, c.pic, x + 6, y + 4, 16);
        text(c.str, x + 27, y + 8, 9, c.col, 'left'); ctx.font = font(9); let ex = x + 35 + ctx.measureText(c.str).width;
        if (c.small) { text(c.small, ex, y + 10, 6, '#c9d2ea', 'left'); ctx.font = font(6); ex += 8 + ctx.measureText(c.small).width; }
        if (c.arrow !== undefined) { ctx.fillStyle = '#ffd75e'; ctx.save(); ctx.translate(ex + 4, y + h / 2); ctx.rotate(c.arrow * Math.PI / 2); ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(6, 5); ctx.lineTo(-6, 5); ctx.fill(); ctx.restore(); }
        if (wide) x += w + 8; else y += h + 5;
      });
    },
    // The top of the screen: the race against your ghost, the way to a mountain event, or the weather when it changes.
    drawChips() {
      const list = [], R = this.rival;
      if (R && R.at) {
        const lead = this.score - Math.round(R.at.pts), gap = Math.round(R.at.d - this.d);
        list.push({ pic: 'ghost', str: (lead < 0 ? '-' : '+') + Math.abs(lead).toLocaleString('en-US'), col: lead < 0 ? '#ff8a9e' : '#8df0b0', small: R.gone ? 'GHOST: ' + R.score.toLocaleString('en-US') : gap ? 'GHOST ' + Math.abs(gap) + ' M ' + (gap > 0 ? 'AHEAD' : 'BEHIND') : 'SIDE BY SIDE' });
      }
      const E = !this.ev && this.events.find((q) => q.d > this.d && q.d - this.d < 170);
      if (E) { const du = E.u - (this.x - center(this.d)); list.push({ pic: E.type === 'slalom' ? 'flag' : 'star', str: EVENTS[E.type].name + ' ' + Math.ceil((E.d - this.d) / 5) * 5 + ' M', col: '#ffd75e', line: 'rgba(255,215,94,' + (0.5 + 0.4 * Math.sin(this.t * 6)) + ')', arrow: Math.abs(du) < 2.4 ? 0 : Math.sign(du) }); }
      else if (this.wxT > 0) { const w = this.wxNow(); ctx.globalAlpha = clamp(this.wxT * 2, 0, 1); list.push({ pic: w.id, str: w.name, col: '#ffffff', small: w.say }); }
      if (list.length) this.chips(list, 7);
      ctx.globalAlpha = 1;
    },
    // How the event you are in is going: the gates of the slalom, or the marks of the judges.
    drawEvent() {
      const E = this.ev, x0 = 14, y = 74; if (!E) return;
      box({ x: 5, y: y - 8, w: 156, h: 38 }, 'rgba(14,18,36,0.6)', null, 7);
      text(EVENTS[E.type].name, x0, y, 7, '#ffd75e', 'left');
      if (E.type === 'slalom') {
        E.gates.forEach((g, i) => { ctx.fillStyle = { hit: '#3ee07a', miss: '#ff4d5e' }[g.state] || (i === E.got + E.missed ? '#ffd75e' : 'rgba(255,255,255,0.35)'); ctx.fillRect(x0 + i * 11, y + 13, 8, 8); });
        return;
      }
      const n = E.marks.filter(Boolean).length, sum = E.marks.reduce((a, q) => a + (q ? q.sum : 0), 0), last = [...E.marks].reverse().find(Boolean);
      text('JUMP ' + Math.min(n + 1, 3) + ' OF 3   ' + sum.toFixed(1), x0, y + 12, 8, '#ffffff', 'left');
      if (!last || this.t - last.at > 2.8) return;
      // The three judges hold up their cards.
      ['JURTU', 'PUFFIN', 'YETI'].forEach((name, i) => {
        const up = smooth(clamp((this.t - last.at - i * 0.16) * 5, 0, 1)) * smooth(clamp((last.at + 2.8 - this.t) * 5, 0, 1)), v = last.m[i], b = { x: 7 + i * 51, y: y + 36 + (1 - up) * 14, w: 48, h: 38 };
        ctx.globalAlpha = up; box(b, '#f7f3ea', ['#ffb020', '#ff7a1a', '#7fb2ff'][i], 5, 3);
        ctx.textAlign = 'center'; ctx.fillStyle = v >= 7 ? '#1f8f4a' : v >= 4 ? '#3a2414' : '#c0392b'; ctx.font = font(12); ctx.fillText(v >= 10 ? '10' : v.toFixed(1), b.x + 25, b.y + 8);
        ctx.fillStyle = '#6a5a48'; ctx.font = font(6); ctx.fillText(name, b.x + 24, b.y + 27); ctx.globalAlpha = 1;
      });
      if (last.again) text('SAME TRICK AGAIN: -2.5', 9, y + 82, 6, '#ff8a9e', 'left');
    },
    // A Jurtu combo's name, big, in the middle.
    drawCombo() {
      const c = this.combos[0]; if (!c) return;
      const y = H * (W > H ? 0.4 : 0.36), a = clamp((2.1 - c.t) * 3, 0, 1); let size = W > H ? 22 : 20; ctx.font = font(size); while (ctx.measureText(c.name).width > W - 40) ctx.font = font(--size);
      const w = ctx.measureText(c.name).width;
      ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, y); ctx.scale(c.s, c.s); ctx.rotate(-0.03);
      ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(20,12,44,0.85)'; ctx.strokeText(c.name, 0, 0);
      const gr = ctx.createLinearGradient(-w / 2, 0, w / 2, 0), t = (this.t * 0.7) % 1; ['#ffd75e', '#ff7ab8', '#7fe3ff', '#8df0b0', '#ffd75e'].forEach((q, i) => gr.addColorStop(i / 4, q)); ctx.fillStyle = gr; ctx.fillText(c.name, 0, 0);
      ctx.globalAlpha = a * 0.55 * clamp(1 - Math.abs(t - 0.5) * 3, 0, 1); ctx.fillStyle = '#ffffff'; ctx.fillText(c.name, 0, 0); ctx.globalAlpha = a;
      text('JURTU COMBO  ' + c.sub, 0, size + 9, 9, '#ffffff', 'center'); if (c.fresh) text('NEW IN YOUR TRICK BOOK!', 0, size + 25, 7, '#ff9ac8', 'center');
      ctx.restore();
    },
    // Ski school while you ski: the lesson, how often you have done it, and how it goes.
    drawPractice() {
      const L = this.school, l = L.les, b = this.leaveBtn(), slow = L.end >= 0, how = coarse ? l.touch : l.keys;
      ctx.font = font(7); const wide = Math.max(...how.map((q) => ctx.measureText(q).width), 150);
      box({ x: 5, y: 5, w: wide + 20, h: slow ? 78 : 102 }, 'rgba(14,18,36,0.6)', null, 8);
      text('SKI SCHOOL', 14, 12, 7, '#7fe3ff', 'left'); text(l.name, 14, 24, 14, '#ffffff', 'left');
      for (let i = 0; i < l.need; i++) { ctx.fillStyle = i < L.got ? '#3ee07a' : 'rgba(255,255,255,0.35)'; ctx.fillRect(14 + i * 18, 46, 14, 10); }
      if (slow) text('YOU DID IT!', 14, 66, 9, '#ffd75e', 'left');
      else how.forEach((q, i) => text(q, 14, 66 + i * 13, 7, '#e8eefc', 'left'));
      box(b, 'rgba(14,18,36,0.6)', 'rgba(127,227,255,0.6)', 7); text('LODGE', b.x + b.w / 2, b.y + 9, 8, '#7fe3ff', 'center');
    },
    // The card of a lesson: before it, how the trick goes; after it, your stars.
    drawLesson() {
      const L = this.school, l = L.les, P = this.schoolPanel(), wide = W > H, done = L.phase === 'done', x = P.x + 16;
      box(P, 'rgba(14,18,36,0.88)', done ? '#ffd75e' : 'rgba(127,227,255,0.6)', 12);
      if (done) {
        text('YOU LEARNED IT!', W / 2, P.y + 18, 13, '#ffffff', 'center'); text(l.name, W / 2, P.y + 40, 9, '#7fe3ff', 'center');
        for (let i = 0; i < 3; i++) {
          const k = clamp((L.t - 0.25 - i * 0.3) * 4, 0, 1), on = i < L.stars, size = (wide ? 44 : 52) * (on ? 0.4 + 0.6 * k + 0.25 * Math.sin(k * Math.PI) : 1), cx = W / 2 + (i - 1) * (wide ? 58 : 72), cy = P.y + (wide ? 88 : 104);
          icon(ctx, 'star', cx - size / 2, cy - size / 2, size, on && k > 0 ? null : 'rgba(255,255,255,0.14)');
          if (on && k > 0 && L['ding' + i] === undefined) { L['ding' + i] = 1; snd.ding(i * 4 + 4); }
        }
        const say = L.stars === 3 ? 'NO SLIPS. PERFECT!' : L.slips + (L.slips === 1 ? ' SLIP. ' : ' SLIPS. ') + 'NO SLIPS GIVES 3 STARS'; text(say, W / 2, P.y + (wide ? 124 : 148), 7, '#ffdf9e', 'center');
        if (L.stars > L.was) text('BEST YET!', W / 2, P.y + (wide ? 140 : 166), 8, '#8df0b0', 'center');
      } else {
        text('SKI SCHOOL ' + (L.i + 1) + ' OF ' + LESSONS.length, x, P.y + 14, 7, '#7fe3ff', 'left'); text(l.name, x, P.y + 28, 15, '#ffffff', 'left');
        for (let i = 0; i < 3; i++) icon(ctx, 'star', P.x + P.w - 66 + i * 18, P.y + 10, 15, i < L.was ? null : 'rgba(255,255,255,0.16)');
        let y = P.y + (wide ? 62 : 64); const z = wide ? 8 : 9, n = Math.floor((P.w - 48) / z);
        (coarse ? l.touch : l.keys).forEach((q, i) => { ctx.fillStyle = '#ffd75e'; ctx.beginPath(); ctx.arc(x + 7, y + 4, 8, 0, 7); ctx.fill(); ctx.fillStyle = '#1b2140'; ctx.font = font(8); ctx.textAlign = 'center'; ctx.fillText(String(i + 1), x + 7.5, y); wrap(q, n).forEach((w) => { text(w, x + 24, y, z, '#ffffff', 'left'); y += 14; }); y += 12; });
        y += wide ? 6 : 2; box({ x: P.x + 12, y, w: P.w - 24, h: 40 }, 'rgba(255,215,94,0.13)', null, 7); text(l.goal, P.x + P.w / 2, y + 9, 10, '#ffd75e', 'center'); text('NO SLIPS GIVES 3 STARS', P.x + P.w / 2, y + 26, 6, '#c9d2ea', 'center');
      }
      this.schoolUI().forEach((b, i) => button(b, L.keys && L.sel === i, 10));
    },
    // Photo mode: the corners of a viewfinder, the buttons, and the picture you took.
    drawPhoto() {
      const P = this.photo, wide = W > H;
      if (P.shot) {
        const c = P.shot.c, top = 30, room = H - top - (wide ? 100 : 130), k = Math.min((W - 60) / c.width, room / c.height), w = c.width * k, h = c.height * k, in_ = smooth(clamp(P.shot.t * 3, 0, 1));
        ctx.fillStyle = 'rgba(8,10,22,' + 0.6 * in_ + ')'; ctx.fillRect(0, 0, W, H);
        ctx.save(); ctx.translate(W / 2, top + h / 2 + 8 + (1 - in_) * 60); ctx.rotate(-0.025 * in_); ctx.scale(0.8 + 0.2 * in_, 0.8 + 0.2 * in_);
        ctx.fillStyle = '#f7f3ea'; ctx.fillRect(-w / 2 - 8, -h / 2 - 8, w + 16, h + 34); ctx.drawImage(c, -w / 2, -h / 2, w, h);
        ctx.fillStyle = '#3a2414'; ctx.textAlign = 'center'; ctx.font = font(8); ctx.fillText('NOW ON THE WALL OF YOUR LODGE', 0, h / 2 + 9); ctx.restore();
      } else {
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3; const m = 26, l = 26, t = wide ? 52 : 60, b2 = H - (wide ? 58 : 78);
        for (const [x, y, dx, dy] of [[m, t, 1, 1], [W - m, t, -1, 1], [m, b2, 1, -1], [W - m, b2, -1, -1]]) { ctx.beginPath(); ctx.moveTo(x + dx * l, y); ctx.lineTo(x, y); ctx.lineTo(x, y + dy * l); ctx.stroke(); }
        if (Math.sin(P.t * 5) > -0.3) { ctx.fillStyle = '#ff3b4a'; ctx.beginPath(); ctx.arc(m + 6, t - 19, 5, 0, 7); ctx.fill(); }
        text('PHOTO', m + 18, t - 24, 9, '#ffffff', 'left'); text(coarse ? 'DRAG TO LOOK AROUND' : 'ARROWS OR DRAG: LOOK AROUND', W / 2, b2 - 20, 7, '#ffffff', 'center');
      }
      this.photoUI().forEach((b, i) => button(b, P.keys && P.sel === i, b.label.length < 2 ? 14 : 9));
      if (P.flash > 0) { ctx.globalAlpha = P.flash; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    },
    drawHud() {
      if (this.school) this.drawPractice(); else this.drawScore();
      this.drawAction();
    },
    // Score and coins top left, the trick multiplier top right.
    drawScore() {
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
      if (!this.crash) { this.drawEvent(); this.drawChips(); }
    },
    // Everything about the jump you are in, the speed (big, at the bottom), the buttons on a phone and the names of tricks.
    drawAction() {
      // Charging a jump: a bar that fills up. Let go right at the lip of a kicker for a perfect pop.
      if (this.charging && !this.air && !this.grind && !this.crash) {
        const bw = 96, bx = W / 2 - bw / 2, by = H - 104, full = this.charge >= 1;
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
      if (this.photoReady()) {
        // In the middle of a jump: photo mode.
        if (coarse || touchSeen) {
          const b = this.photoBtn(); ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fillStyle = 'rgba(14,18,36,0.55)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#ff9ac8'; ctx.stroke();
          icon(ctx, 'camera', b.x - 11, b.y - 15, 22); text('PHOTO', b.x, b.y + 8, 5, '#ffffff', 'center');
        } else { icon(ctx, 'camera', W - 98, H - 39, 20); text('PHOTO [F]', W - 14, H - 32, 6, '#ffffff', 'right'); }
      }
      if (this.camMsg > 0 && !this.crash) {
        ctx.globalAlpha = clamp(this.camMsg * 2, 0, 1);
        text('CAMERA: ' + CAMS[this.camK].name, W / 2, H * 0.24, 9, '#ffffff', 'center');
        ctx.globalAlpha = 1;
      }
      const top = !this.crash && this.v >= VMAX - 0.05;
      text(String(Math.round(Math.hypot(this.v, this.vx) * 3.6)), W / 2, H - 50, 24, top ? (Math.sin(this.t * 10) > 0 ? '#ff6b6b' : '#ffffff') : this.boost > cruise(this.d) * 0.08 && !this.crash ? '#7fe3ff' : '#ffd23f', 'center');
      if (top) text('MAX SPEED', W / 2, H - 66, 8, '#ff6b6b', 'center');
      text('KM/H', W / 2, H - 20, 7, '#f4f6fb', 'center');
      // Boosted: speed lines down both sides of the screen, and BOOST by the speed.
      const bst = this.crash ? 0 : clamp(this.boost / (cruise(this.d) * 0.3), 0, 1);
      if (bst > 0.05) {
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
        for (let i = 0; i < 14; i++) {
          const side = i % 2 ? 1 : -1, k = (i * 0.37 + this.t * 2.6) % 1, y = (i * 53 % H), len = 30 + 60 * k;
          const x = W / 2 + side * (W * 0.32 + k * W * 0.2);
          ctx.globalAlpha = bst * 0.85 * (1 - k);
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + side * len * 0.4, y + len * (y > H / 2 ? 1 : -1) * 0.3); ctx.stroke();
        }
        ctx.globalAlpha = 1;
        if (this.boostT > 0) text('BOOST!', W / 2, H - 82, 11, '#7fe3ff', 'center');
      }
      if (this.air && this.airT > 0.35 && !this.crash) {
        // While you are up: air time, how far round you have spun or flipped so far, and your grab.
        const sp = Math.round(Math.abs(this.spin) / Math.PI) * 180, fl = Math.round(Math.abs(this.flip) / (Math.PI * 2));
        const live = [fl ? flipName(Math.sign(this.flip) * fl) : '', sp ? sp : '', this.shiftyName(this.shifties), this.grabName(this.grabs),
          this.grabOn >= 0 ? this.poseName(this.grabOn) + ' ' + this.grabHeldT.toFixed(1) + 's' : ''].filter(Boolean).join(' ');
        text('AIR ' + this.airT.toFixed(1) + 's', W / 2, H - 100, 10, '#ffffff', 'center');
        if (live) text(live, W / 2, this.jumpFlight ? H - 146 : H - 116, 9, '#ffd75e', 'center');
      }
      if (this.grind) text(this.grindName + '  ' + this.grindT.toFixed(1) + 's', W / 2, H - 100, 11, '#7fe3ff', 'center');
      // Trick names pop up on a dark tag with a stripe in the trick's colour, and lean a little.
      this.drawCombo();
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
        if (p.fresh) { ctx.save(); ctx.translate(w / 2 - 6, -14); ctx.rotate(0.16); box({ x: -22, y: -8, w: 44, h: 16 }, '#ff4f9a', '#ffffff', 5); ctx.font = font(8); ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff'; ctx.fillText('NEW!', 1, -4); ctx.restore(); } // Never landed before.
        ctx.restore();
        ctx.globalAlpha = 1;
      });
      if (this.school) return; // The lesson says what to do.
      if (this.sj && !this.sj.done && !this.crash && this.d < JUMP_LIP) {
        text('SKI JUMP', W / 2, H - 112, 12, '#ffd75e', 'center');
        text(coarse ? 'SWIPE UP RIGHT AT THE EDGE!' : 'PRESS SPACE RIGHT AT THE EDGE!', W / 2, H - 94, 9, '#ffffff', 'center');
      } else if (this.jumpFlight && this.d > JUMP_LIP) text((this.d - JUMP_LIP).toFixed(1) + ' M', W / 2, H - 124, 16, '#ffd75e', 'center');
      else if (this.t < 4 && !this.crash) {
        ctx.globalAlpha = clamp(4 - this.t, 0, 1);
        text('<  STEER  >', W / 2, H - 82, 11, '#ffffff', 'center');
        text(this.showGrabBtn() ? 'SWIPE UP AND HOLD, LIFT TO JUMP' : 'HOLD SPACE, LET GO TO JUMP', W / 2, H - 66, 8, '#ffffff', 'center');
        ctx.globalAlpha = 1;
      } else if (this.air && !this.grind && !this.crash && this.airT > 0.25 && !this.grabbed && this.airs <= 6 && !this.jumpFlight) {
        // Until you have grabbed once: how to grab.
        text(this.showGrabBtn() ? 'HOLD GRAB TO GRAB!' : 'HOLD 1-9 OR E TO GRAB!', W / 2, H * 0.36, 9, '#ffd75e', 'center');
      } else if (this.air && !this.grind && !this.crash && this.airT > 0.25 && this.grabbed && !this.shiftyUsed && this.airs <= 12 && !this.jumpFlight) {
        text(this.showGrabBtn() ? 'TAP GRAB FOR A SHIFTY!' : 'Z FOR A SHIFTY!', W / 2, H * 0.36, 9, '#ffd75e', 'center');
      }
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
    const onPhoto = (e) => {
      const r = cv.getBoundingClientRect(), b = ski.photoBtn();
      return Math.hypot((e.clientX - r.left) / r.width * W - b.x, (e.clientY - r.top) / r.height * H - b.y) < b.r + 8;
    };
    // The wheel goes nearer and further in photo mode.
    cv.addEventListener('wheel', (e) => { if (mine() && ski.photo && !ski.photo.shot) { e.preventDefault(); ski.photoZoom(Math.sign(e.deltaY)); } }, { passive: false });
    let finger = null;
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') touchSeen = true;
      if (e.target !== cv || !mine() || !(coarse || touchSeen)) return;
      if (!ski.showGrabBtn()) return;
      if (onCam(e)) { e.stopPropagation(); e.preventDefault(); ski.nextCam(); return; }
      if (ski.photoReady() && onPhoto(e)) { e.stopPropagation(); e.preventDefault(); ski.photoStart(); return; }
      if (!onBtn(e)) return;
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
    // Swipe up with one thumb and hold, steer with the other, lift the first: the shell only follows the steering thumb by
    // then, so the end of the swipe is caught here.
    const lift = (e) => { if (e.pointerId === ski.swiper && e.pointerId !== ski.thumb && mine()) { if (e.type === 'pointerup') ski.endSwipe(); else ski.cancel(); } };
    window.addEventListener('pointerup', lift); window.addEventListener('pointercancel', lift);
  }

  load3d();
  Arcade.register('ski', ski);
})();
