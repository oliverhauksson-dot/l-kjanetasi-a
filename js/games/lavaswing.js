/* Lava Swing (working name, game id "lavaswing"). Loaded on demand by js/arcade.js the first time the game is opened.
   A snow monkey swings over a river of lava, up cliffs and down lavafalls. One button:
   - HOLD: throw the rope to the next ring and swing. (Held in the air, it hooks on as soon as a ring is close enough.)
   - LET GO: fly. Letting go on the gold line is a perfect: it takes you all the way to the next ring, faster, and several
     in a row make a combo.
   Touching the lava ends the run. The score is metres.

   Places: the world is y down, so higher up is a smaller y. x is along the way, M units are one metre. A ring's x, y is the
   point the rope is tied to. The lava lies at a different height all the time: lavaAt(x).

   The jumps (KINDS, and the course further down):
   - rock:  a floating rock with a ring. A short while after you hook on it cracks and falls. Some move, some are red hot.
   - small: a small rock with a short rope, close together: quick hops.
   - long:  a big rock high up with a long rope: slow and wide.
   - spin:  a hub that whirls you round and round at full speed.
   - lift:  a counterweight falls and pulls you straight up.
   - zip:   a cable. You slide down along it and up again at its end.
   - vent:  not a ring but a hole in the lava that blows hot steam: fly into it and it shoots you up.

   How it moves (step()): in the air plain gravity. On the rope the monkey is kept on a circle round the ring:
   - catching (CATCH seconds after hooking on): the speed is turned along the circle, not lost, so a catch never feels like a stop.
   - the rope is pulled in a little (REEL), which lifts you clear of the lava.
   - a small push or brake along the way keeps the swing near the speed it should have (see cruise()), so one bad swing never
     leaves you hanging still.
   Letting go on the gold line always reaches the next ring: aim() works out the throw that takes you there. Next to the gold
   line it helps less and less.

   Everything that decides the game is in reset(), update() and press(), uses only + - * / and Math.sqrt, and takes its
   dice from Math.random there. What is only for show (looks(), draw(), sound) has dice of its own (fizz). So the game can
   be on Jurtu TV later (see README, "Jurtu TV").

   The picture is real 3D, made with three.js (js/vendor, only downloaded for the 3D games) and copied onto the arcade's canvas. */
(() => {
  const { ctx, clamp, sfx, setScore, over } = Arcade;
  const calm = () => !!(Arcade.calm && Arcade.calm());
  const TAU = Math.PI * 2, M = 25;
  const FONT = '"Lilita One", "Arial Black", Impact, sans-serif';
  if (typeof FontFace === 'function' && typeof document !== 'undefined' && document.fonts) {
    try { const f = new FontFace('Lilita One', 'url(' + (Arcade.root || '') + 'fonts/lilita-one.woff2)'); document.fonts.add(f); f.load().catch(() => {}); } catch (e) {}
  }

  /* ---------- How it feels ---------- */
  // The knobs of the try-out page. 1 is normal.
  const TUNE = { speed: 1, float: 1, reach: 1, gap: 1, hold: 1, boost: 1, zone: 1, height: 1 };
  const GRAV = 1300;       // How hard things fall.
  const CATCH = 0.14;      // Seconds it takes to turn your speed along the circle after hooking on.
  const KEEP = 0.94;       // How much of your speed a catch keeps.
  const REEL = 150, PULL = 0.86; // The rope is pulled in this fast, down to this part of its length ...
  const LOW = 58;          // ... and always at least so far that the lowest point of the swing is this high over the lava.
  const SHORT = 95;        // No rope is shorter than this.
  const PUSH = 1500, BRAKE = 1.1; // How hard the swing is pushed up to, or braked down to, the speed it should have.
  const TOP = 1500;        // Nobody flies faster than this.
  const HALF = 18;         // How far under its middle the monkey touches the lava (its toes may go in a little).
  // reach: how long the rope can be. clear: how high over the lava the ring must be. hold: how long it lasts, against a rock.
  const KINDS = {
    rock:  { reach: 270, clear: 320, hold: 1 },
    small: { reach: 205, clear: 245, hold: 0.8 },
    long:  { reach: 540, clear: 580, hold: 1.5 },
    spin:  { reach: 300, clear: 330, hold: 1.5 },
    lift:  { reach: 290, clear: 320, hold: 1.2 },
    zip:   { reach: 290, clear: 250, hold: 1 },
  };
  // The gold line on a swing: how far past the lowest point (sine of the angle) a perfect starts and ends. It lies earlier
  // when the way goes down and later when it goes up.
  const GOLD = { down: [0.3, 0.66], flat: [0.42, 0.76], up: [0.55, 0.88] };
  const SPIN = 1010, SPIN_L = 165;    // How fast and how wide the hub whirls you round.
  const LIFT_V = 860, LIFT_A = 3000;  // How fast the counterweight pulls you up.
  const HANG = 62;                    // How far under the cable you hang.

  // 0 at the start, 1 from 900 m on: how hard it is by now.
  const hard = (x) => clamp(x / M / 900, 0, 1);
  // The same again from 900 m to 3000 m, for the very good: more special rocks, and rocks that break sooner.
  const harder = (x) => clamp((x / M - 900) / 2100, 0, 1);
  // The speed at the lowest point of a swing. A longer rope swings slower round but faster along.
  const cruise = (x, combo, L) => (690 + 110 * hard(x) + Math.min(combo, 8) * 9) * clamp(Math.sqrt(L / 225), 0.88, 1.32);
  // How many seconds a rock carries you: at first long enough to miss the gold line and swing back for it once more.
  const holds = (r) => (r.hot ? 1.5 - 0.3 * harder(r.x) : 4.6 - 1.1 * hard(r.x) - harder(r.x)) * KINDS[r.kind].hold * TUNE.hold;

  // What to say after a short run.
  const TIPS = {
    tap: 'Keep holding: the rope only holds while you do.', early: 'You let go too early. Wait for the gold line.', late: 'You let go too late. Let go on the gold line.',
    hold: 'Hold again sooner, while you are still flying.', broke: 'The rock broke. Let go on the gold line before it does.', end: 'Let go on the gold part of the cable, before it ends.',
  };

  const lerp = (a, b, k) => a + (b - a) * k;
  const rand = (a, b) => a + Math.random() * (b - a);
  const whole = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const ease = (k) => k * k * (3 - 2 * k);
  // Dice for what is only for show.
  let dice = 20261222;
  const fizz = (a = 1, b) => { dice = (dice * 16807) % 2147483647; const v = dice / 2147483647; return b === undefined ? v * a : a + v * (b - a); };
  // The same number for the same i, for the scenery.
  const hash = (i, s = 0) => { let h = Math.imul((i | 0) ^ Math.imul(s + 11, 0x9e3779b1), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  /* ---------- The course ----------
     Made of pieces. Every piece is a short list of rings, each placed from the one before: dx along, dy down (minus is up).
     The first pieces are always the same and show every kind of jump. After that they come in random order, never the same
     one twice in a row, and pieces that go up are picked more when you are low, and the other way round. */
  const LEDGE = { x: 0, y: -186 };
  const DEEP = 260;        // How far under y = 0 the lava lies at the start.
  const START = () => [
    { k: 'rock', dx: 560, dy: 70 },
    { k: 'rock', dx: 720, dy: 430, far: 1, name: 'THE DROP' },
    { k: 'small', dx: 440, dy: -30, name: 'QUICK HOPS' }, { k: 'small', dx: 405, dy: -45 },
    { k: 'lift', dx: 560, dy: 10, rise: 430, name: 'GOING UP' }, { k: 'rock', dx: 480, dy: -170 },
    { k: 'zip', dx: 590, dy: -20, len: 980, fall: 330, name: 'ZIP LINE' }, { k: 'rock', dx: 600, dy: -20 },
    { k: 'spin', dx: 600, dy: 0, name: 'SPINNER' }, { k: 'long', dx: 1020, dy: -120, name: 'GIANT SWING' },
    { k: 'rock', dx: 1080, dy: -430, vent: 0.55, name: 'GEYSER' }, { k: 'rock', dx: 640, dy: 60 },
  ];
  const PIECES = {
    // up: how much higher (minus: lower) it takes you, about, so the course can be kept from running away up or down.
    flat:   { up: 0,  make: (k) => Array.from({ length: whole(2, 3) }, () => ({ k: 'rock', dx: 620 + 90 * k + rand(-50, 50), dy: rand(-70, 70), odd: 1 })) },
    zigzag: { up: 0,  make: (k) => { const s = Math.random() < 0.5 ? -1 : 1; return Array.from({ length: 4 }, (_, i) => ({ k: 'rock', dx: 585 + 70 * k, dy: (i % 2 ? -s : s) * rand(115, 160), odd: 1 })); } },
    climb:  { up: 1,  make: (k) => Array.from({ length: whole(3, 5) }, (_, i) => ({ k: 'rock', dx: 530 + 50 * k + rand(-20, 20), dy: -rand(110, 145 + 30 * k), odd: 1, name: i ? '' : 'BIG CLIMB' })) },
    stairs: { up: 1,  make: (k) => Array.from({ length: whole(4, 6) }, (_, i) => ({ k: 'small', dx: 385 + 35 * k, dy: -rand(60, 90), name: i ? '' : 'STAIRS' })) },
    hops:   { up: 0,  make: (k) => Array.from({ length: whole(3, 6) }, (_, i) => ({ k: 'small', dx: 415 + 45 * k + rand(-15, 15), dy: rand(-40, 40), name: i ? '' : 'QUICK HOPS' })) },
    leaps:  { up: 0,  make: (k) => Array.from({ length: whole(1, 3) }, (_, i) => ({ k: 'rock', dx: 860 + 110 * k + rand(-30, 30), dy: rand(-60, 90), name: i ? '' : 'BIG LEAP' })) },
    giants: { up: 0,  make: (k) => Array.from({ length: whole(1, 3) }, (_, i) => ({ k: 'long', dx: (i ? 1120 : 900) + 90 * k, dy: rand(-90, 90), name: i ? '' : 'GIANT SWING' })) },
    drop:   { up: -1, make: (k) => [{ k: 'rock', dx: 800 + 80 * k, dy: rand(430, 560 + 120 * k), far: 1, name: 'THE DROP' }, { k: 'rock', dx: 700 + 60 * k, dy: -30 }] },
    down:   { up: -1, make: (k) => Array.from({ length: whole(3, 4) }, (_, i) => ({ k: i === 2 ? 'long' : 'rock', dx: (i === 2 ? 950 : 680) + 60 * k, dy: rand(140, 200), name: i ? '' : 'DOWNHILL' })) },
    lift:   { up: 1,  make: (k) => [{ k: 'lift', dx: 570 + 40 * k, dy: rand(-20, 40), rise: rand(400, 520), name: 'GOING UP' }, { k: 'rock', dx: 490 + 30 * k, dy: -rand(150, 190) }] },
    zip:    { up: -1, make: (k) => [{ k: 'zip', dx: 590 + 40 * k, dy: rand(-40, 20), len: rand(950, 1300), fall: rand(280, 420), name: 'ZIP LINE' }, { k: 'rock', dx: 620 + 40 * k, dy: rand(-60, 20) }] },
    spin:   { up: 0,  make: (k) => { const n = whole(1, 2); return [...Array.from({ length: n }, (_, i) => ({ k: 'spin', dx: i ? 880 : 600 + 40 * k, dy: i ? rand(-160, 60) : rand(-40, 40), name: i ? '' : 'SPINNER' })), { k: 'rock', dx: 900 + 60 * k, dy: rand(-200, -40) }]; } },
    vent:   { up: 1,  make: (k) => [{ k: 'rock', dx: 1060 + 40 * k, dy: -rand(400, 500), vent: 0.55, name: 'GEYSER' }] },
  };

  /* ---------- Sound ----------
     Made on the fly. The wind and the lava's rumble are told how loud to be all the time while the game runs and fade out by
     themselves when it stops telling them, so nothing hums on in a pause. */
  const SCALE = [523.25, 587.33, 659.26, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];
  const snd = {
    ready() { return sfx.on && sfx.ac && sfx.ac.state === 'running'; },
    hum: null,
    buffer() {
      if (!this.noise || this.of !== sfx.ac) { this.of = sfx.ac; this.noise = sfx.ac.createBuffer(1, sfx.ac.sampleRate, sfx.ac.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = fizz() * 2 - 1; }
      return this.noise;
    },
    env(vol, dur, when, rise = 0.006) { const g = sfx.ac.createGain(); g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(vol, when + rise); g.gain.exponentialRampToValueAtTime(0.0001, when + dur); g.connect(sfx.ac.destination); return g; },
    note(f, dur, type, vol, delay = 0, to = 0) {
      if (!this.ready()) return;
      try { const t = sfx.ac.currentTime + delay, o = sfx.ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur); o.connect(this.env(vol, dur, t)); o.start(t); o.stop(t + dur + 0.02); } catch (e) {}
    },
    hiss(dur, vol, kind, f, to = 0, delay = 0, rise = 0.01) {
      if (!this.ready()) return;
      try { const t = sfx.ac.currentTime + delay, s = sfx.ac.createBufferSource(), q = sfx.ac.createBiquadFilter(); s.buffer = this.buffer(); s.loop = true; q.type = kind; q.Q.value = kind === 'bandpass' ? 1.2 : 0.7; q.frequency.setValueAtTime(f, t); if (to) q.frequency.exponentialRampToValueAtTime(to, t + dur); s.connect(q); q.connect(this.env(vol, dur, t, rise)); s.start(t, fizz() * 0.5); s.stop(t + dur + 0.02); } catch (e) {}
    },
    air(speed, low) {
      if (!this.ready()) return;
      try {
        const ac = sfx.ac, t = ac.currentTime;
        if (!this.hum || this.hum.ac !== ac) {
          const mk = (type, f) => { const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = this.buffer(); s.loop = true; q.type = type; q.frequency.value = f; g.gain.value = 0; s.connect(q); q.connect(g); g.connect(ac.destination); s.start(); return { q, g }; };
          this.hum = { ac, wind: mk('bandpass', 700), lava: mk('lowpass', 130) };
        }
        const set = (h, v) => { h.g.gain.cancelScheduledValues(0); h.g.gain.setTargetAtTime(v, t, 0.05); h.g.gain.setTargetAtTime(0, t + 0.2, 0.06); };
        const k = clamp((speed - 260) / 800, 0, 1);
        this.hum.wind.q.frequency.cancelScheduledValues(0); this.hum.wind.q.frequency.setTargetAtTime(420 + k * 1500, t, 0.05); set(this.hum.wind, k * k * 0.075); set(this.hum.lava, 0.07 + low * 0.12);
      } catch (e) {}
    },
    leap() { this.hiss(0.16, 0.05, 'bandpass', 500, 1500); this.note(300, 0.14, 'triangle', 0.05, 0, 620); },
    hook(r) { const z = r && r.kind; if (z === 'zip') { this.hiss(0.9, 0.05, 'bandpass', 1500, 5200, 0.05, 0.3); } if (z === 'lift') { this.hiss(0.5, 0.08, 'bandpass', 300, 1500, 0.04); for (let i = 0; i < 9; i++) this.note(520 + i * 40, 0.05, 'square', 0.018, 0.05 + i * 0.045); } if (z === 'spin') this.note(110, 0.7, 'sawtooth', 0.035, 0.04, 330); this.hiss(0.07, 0.06, 'bandpass', 1400, 4200); this.note(2093, 0.16, 'sine', 0.035, 0.045); this.note(3322, 0.1, 'sine', 0.02, 0.045); this.note(170, 0.1, 'triangle', 0.11, 0.045, 90); },
    fly(n) { this.hiss(0.26, n ? 0.06 : 0.16, 'bandpass', 700, 2300, 0, 0.05); if (!n) this.note(420, 0.16, 'triangle', 0.045, 0, 700); else { const f = SCALE[Math.min(n - 1, SCALE.length - 1)]; this.note(f, 0.26, 'triangle', 0.085); this.note(f * 1.5, 0.3, 'sine', 0.045, 0.06); this.note(f * 2, 0.34, 'sine', 0.03, 0.12); } },
    crack(k) { this.hiss(0.07, 0.05 + 0.26 * k * k, 'bandpass', 2100, 900); this.note(fizz(190, 260), 0.07, 'square', 0.02 + 0.045 * k * k, 0, 90); },
    snap() { this.hiss(0.3, 0.13, 'lowpass', 1700, 160); this.note(120, 0.24, 'square', 0.05, 0, 45); },
    plop(k) { this.hiss(0.35, 0.1 * k, 'lowpass', 900, 120); this.note(120, 0.22, 'sine', 0.12 * k, 0, 48); },
    blub() { this.note(fizz(70, 110), 0.13, 'sine', 0.045, 0, fizz(170, 260)); },
    vent() { this.hiss(0.9, 0.24, 'bandpass', 500, 2600, 0, 0.05); this.note(90, 0.5, 'sine', 0.14, 0, 260); },
    toes() { this.hiss(0.3, 0.05, 'highpass', 3600, 6500); this.note(900, 0.12, 'triangle', 0.04, 0, 1500); },
    ouch() { this.note(520, 0.12, 'sawtooth', 0.05, 0, 1250); this.note(1250, 0.34, 'sawtooth', 0.045, 0.12, 380); this.hiss(1, 0.09, 'highpass', 2600, 5200); this.plop(1); },
    place() { [392, 523.25, 659.26].forEach((f, i) => this.note(f, 0.7, 'sine', 0.035, i * 0.09)); },
    best() { [659.26, 783.99, 1046.5, 1318.51].forEach((f, i) => this.note(f, 0.2, 'triangle', 0.06, i * 0.08)); },
  };

  /* ---------- The game ---------- */
  const game = {
    color: 'var(--amber)', title: 'Lava Swing', label: 'Metres', quietScore: true, TUNE,
    intro: 'Hold to hook on and swing over the lava. Let go to fly to the next ring.',
    hint: 'Hold <kbd>Space</kbd>, the mouse or a finger to swing. Let go to fly. <kbd>P</kbd> to pause',
    get W() { layout(); return view.W; }, get H() { return view.H; },
    best: 0, runs: 0, learned: false, golds: 0,

    reset() {
      this.t = 0; this.state = 'ledge'; this.held = false; this.score = 0; this.combo = 0; this.top = 0; this.perfects = 0;
      this.p = { x: 0, y: LEDGE.y - 29, vx: 0, vy: 0 };
      this.rope = null; this.rings = []; this.vents = []; this.air = 0; this.freeze = 0; this.slow = 1; this.low = false; this.deadT = 0; this.n = 0; this.swings = 0; this.runs++; this.passed = false; this.why = 'tap'; this.blow = null;
      if (this.best > 100) this.learned = true;
      this.teach = !this.learned; // The slow first swings. A recorded run must note it (see README, "Jurtu TV").
      this.falls = []; this.level = DEEP; this.slack = 900; // Where the lava changes height, and how high it is after the last of them.
      this.plan = START(); this.piece = ''; this.last = { x: 0, y: LEDGE.y };
      this.place({ k: 'rock', dx: 215, dy: -176 });
      while (this.last.x < 3400) this.next();
      freshLooks();
    },

    /* ---------- The way ahead ---------- */
    next() {
      if (!this.plan.length) {
        // Pick a piece. Too high up: rather one that goes down, and the other way round.
        const up = -this.last.y / 1000, names = Object.keys(PIECES), w = names.map((n) => (n === this.piece ? 0 : Math.max(0.15, 1 - PIECES[n].up * up) * (!PIECES[n].up && this.piece && !PIECES[this.piece].up ? 0.25 : 1))); // Seldom two level pieces in a row.
        let at = Math.random() * w.reduce((a, b) => a + b, 0), i = 0; while (i < names.length - 1 && (at -= w[i]) > 0) i++;
        this.piece = names[i]; this.plan = PIECES[this.piece].make(hard(this.last.x));
      }
      this.place(this.plan.shift());
    },
    place(o) {
      const l = this.last, m = l.x / M, k = hard(l.x), k2 = harder(l.x), c = KINDS[o.k], h = TUNE.height;
      const x = l.x + (o.dx + (l.k === 'long' ? 110 : 0)) * TUNE.gap, y = l.y + o.dy * h, prev = this.rings.length ? this.rings[this.rings.length - 1] : null;
      const r = { kind: o.k, x, y, bx: x, by: y, vx: 0, vy: 0, ax: 0, ay: 0, per: 0, ph: 0, reach: c.reach + (o.far ? 90 : 0), gold: GOLD.flat, hot: false, used: 0, state: 0, wait: 0, n: this.n++, name: o.name || '', vent: null, rise: 0, up: 0, x2: x, y2: y, sag: 0 };
      // From 120 m some rocks float to and fro, from 240 m some are red hot and break sooner. Never two in a row before 400 m.
      if (o.odd && (!l.odd || m > 400)) {
        const p = 0.24 + 0.2 * k + 0.16 * k2;
        if (m > 120 && Math.random() < p) { const v = Math.random() < 0.5; r.ax = v ? 0 : 46 + 26 * k + 20 * k2; r.ay = v ? 44 + 18 * k + 12 * k2 : 0; r.per = rand(2.6, 3.6) - 0.5 * k; r.ph = Math.random(); }
        else if (m > 240 && Math.random() < p) r.hot = true;
      }
      if (o.k === 'lift') { r.rise = o.rise * h; r.gold = [0.42, 0.97]; }
      if (o.k === 'zip') { r.x2 = x + o.len; r.y2 = y + o.fall * h; r.sag = 0.3 * o.fall * h + 70; r.gold = [0.72, 0.95]; }
      // Where the gold line of the ring before lies: earlier when it goes down from there, later when it goes up.
      if (prev && prev.kind !== 'lift' && prev.kind !== 'zip') { const d = o.vent ? 60 : y - l.y; prev.gold = d > 90 ? GOLD.down : d < -90 || (prev.kind === 'long' && d < 90) ? GOLD.up : GOLD.flat; if (prev.kind === 'spin') prev.gold = [prev.gold[0] - 0.12, prev.gold[1] + 0.08]; } // You fly round so fast there that the line must be longer.
      // The lava follows the rings up and down, but in steps: flat for as long as it can, then a fall. The step lies between two rings.
      const need = c.clear * (o.far ? 1.1 : 1), top = Math.max(r.y, r.y2) + need, bottom = top + this.slack, from = l.x, gap = x - l.x;
      if (o.vent) { const v = { x: from + gap * o.vent, y: l.y + 190, n: r.n, wide: 92, used: false, t: 0 }; this.vents.push(v); if (prev) prev.vent = v; }
      if (o.k === 'zip') {
        // Under a cable the lava goes down with it.
        if (this.level < y + need + 60) this.fall(from + gap * 0.6, 150, y + need + 60);
        if (this.level < top) this.fall(x + o.len * 0.17, 240, top + rand(20, 90));
      } else if (this.level < top || this.level > bottom) {
        // Down: right behind the ring before. Up: right in front of this one.
        const at = o.vent ? x - 235 : this.level < top ? Math.min(from + 310, x - 250) : Math.max(from + gap * 0.4, x - c.reach - 70);
        this.fall(at, o.vent ? 110 : 150, top + rand(30, 130)); this.slack = Math.random() < 0.3 ? rand(420, 640) : rand(150, 300);
      }
      this.rings.push(r);
      this.last = { k: o.k, x: r.x2, y: r.y2 - r.rise, odd: !!(r.per || r.hot) };
    },
    fall(x, w, y) { this.falls.push({ x: x - w / 2, w, y0: this.level, y }); this.level = y; },
    // How high the lava is there.
    lavaAt(x) {
      const f = this.falls; for (let i = f.length - 1; i >= 0; i--) if (x > f[i].x) return x >= f[i].x + f[i].w ? f[i].y : lerp(f[i].y0, f[i].y, ease((x - f[i].x) / f[i].w));
      return f.length ? f[0].y0 : this.level;
    },
    // The highest lava under a swing.
    lavaNear(x, d) { return Math.min(this.lavaAt(x - d), this.lavaAt(x), this.lavaAt(x + d * 0.6), this.lavaAt(x + d)); },
    // The point on a cable, k from 0 to 1.
    cable(r, k) { return { x: lerp(r.bx, r.x2, k), y: lerp(r.by, r.y2, k) + r.sag * 4 * k * (1 - k) }; },

    /* ---------- Hooking on and letting go ---------- */
    // How far a rope can be thrown to this ring. The first ropes are longer, down to the normal length at 200 m.
    reachOf(r) { return (r.reach + 60 * (1 - clamp(this.p.x / M / 200, 0, 1))) * TUNE.reach; },
    // The ring the rope would go to right now: ahead of you, not too steep, not too far.
    pick() {
      const p = this.p; let best = null, low = 1e9;
      for (const r of this.rings) {
        if (r.state > 1) continue;
        const R = this.reachOf(r), dx = r.x - p.x, dy = p.y - r.y; if (dx > R || dx < -R) continue;
        // Below the ring always works. Level with it or a bit above only while it is still ahead: then you drop into the swing.
        if (dy < (dx > 50 ? -200 : 24)) continue;
        const d = Math.sqrt(dx * dx + dy * dy); if (d > R) continue;
        // A ring behind you is only the last way out.
        const s = Math.abs(dx - 170) + 0.35 * Math.abs(dy - 130) + (dx < -20 ? 400 - dx * 2 : 0);
        if (s < low) { low = s; best = r; }
      }
      return best;
    },
    hook(r) {
      const p = this.p, dx = p.x - r.x, dy = p.y - r.y, d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      const ux = dx / d, uy = dy / d, along = p.vx * uy - p.vy * ux, v = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      // Which way round: forward, unless you already are past the ring and going back.
      this.rope = { r, L: d, t: 0, dir: dx < 40 || along > 0 ? 1 : -1, ux, uy, loops: 0, want: 0, k: 0, v: clamp(v * 0.8, 380, 900), fast: 0 };
      this.state = 'rope'; r.state = 1; this.swings++; this.blow = null;
      snd.hook(r); onHook(this, v);
    },
    // Is the monkey on the gold line? mark() is 0 where it starts and 1 where it ends.
    mark(q) {
      const r = q.r, [a, b] = r.gold;
      if (r.kind === 'zip' || (r.kind === 'lift' && r.up < 1)) return ((r.kind === 'zip' ? q.k : r.up) - a) / (b - a);
      if (r.kind === 'spin' && !q.loops) return -9; // First one whole turn.
      const w = (TUNE.zone - 1) * 0.12, [c, d] = r.kind === 'lift' ? GOLD.flat : r.gold, lo = c - w, hi = d + w;
      return q.uy > 0 ? (q.ux - lo) / (hi - lo) : q.ux > 0 ? 9 : -9;
    },
    golden(q) { const k = this.mark(q); return k > 0 && k < 1; },
    // The throw from this ring: into the steam, or to the spot from where the next rope is just right.
    throwTo(r, lo, hi) {
      if (r.vent && !r.vent.used) return this.aim({ x: r.vent.x - 20, y: r.vent.y }, lo, hi);
      const n = this.rings.find((o) => o.n === r.n + 1); return n ? this.aimAt(n, 0.6, 0.44, lo, hi) : null;
    },
    aimAt(n, fx, fy, lo, hi) {
      const R = this.reachOf(n); let x = n.x, y = n.y, a = null;
      // A ring that moves will be somewhere else by the time you get there.
      for (let i = 0; i < 3; i++) { a = this.aim({ x: x - R * fx, y: y + R * fy }, lo, hi); if (!a || !n.per) break; const s = this.wave(n, this.t + (x - R * fx - this.p.x) / Math.max(60, a.vx)); x = n.bx + n.ax * s; y = n.by + n.ay * s; }
      return a;
    },
    // The speed that takes you from where you are to that point, as close as can be to the speed you have.
    aim(to, lo, hi) {
      const p = this.p, g = GRAV / TUNE.float, dx = to.x - p.x, up = p.y - to.y, v0 = Math.max(1, Math.sqrt(p.vx * p.vx + p.vy * p.vy));
      if (dx < 40) return null;
      // Keep the direction if the speed for it is not too far off. It can't be flatter than the line to the point.
      let s = clamp(-p.vy / Math.max(60, p.vx), up / dx + 0.22, Math.max(2.6, up / dx + 0.5));
      const need = Math.sqrt(g * dx * dx * (1 + s * s) / (2 * (s * dx - up))), v = Math.min(TOP, clamp(need, v0 * lo, v0 * hi));
      if (v !== need) {
        // Otherwise the nearest speed, and the direction that goes with it: the flatter or the steeper of the two that hit.
        const k = g * dx * dx / (2 * v * v), q = dx * dx - 4 * k * (up + k);
        if (q <= 0) s = dx / (2 * k); // Too far for this speed: the best there is.
        else { const w = Math.sqrt(q), a = (dx - w) / (2 * k), b = (dx + w) / (2 * k); s = Math.abs(a - s) < Math.abs(b - s) ? a : b; }
      }
      const c = v / Math.sqrt(1 + s * s); return { vx: c, vy: -s * c };
    },
    letGo(forced) {
      const p = this.p, q = this.rope; if (!q) return;
      const r = q.r, special = r.kind === 'zip' || (r.kind === 'lift' && r.up < 1);
      const along = special ? 1 : (p.vx - r.vx) * q.uy - (p.vy - r.vy) * q.ux, v = Math.sqrt(p.vx * p.vx + p.vy * p.vy), k = this.mark(q);
      const good = !forced && k > 0 && k < 1 && along > 0 && v > 330;
      this.rope = null; this.state = 'air'; this.air = 0; this.slow = 1;
      if (good) { this.combo++; this.perfects++; } else this.combo = 0;
      const b = (good ? 1.08 : 1.02) + (TUNE.boost - 1) * (good ? 0.2 : 0.1), c = Math.min(TOP, v * b) / Math.max(1, v);
      p.vx *= c; p.vy *= c;
      // On the gold line the throw goes to the next ring. Close to it, part of the way there: more of it in the first 400 m.
      const off = k < 0 ? -k : k - 1, help = good ? 1 : along > 0 && v > 200 ? (special ? clamp(1.35 - off, 0, 1) : clamp(1.15 - off / (1.15 + 1.2 * (1 - clamp(p.x / M / 400, 0, 1))), 0, 0.92)) : 0, a = help ? this.throwTo(r, 0.72, good ? Math.max(1.5, (r.kind === 'lift' ? TOP : 900) / Math.max(v, 1)) : r.kind === 'lift' ? 2.6 - 1.2 * hard(p.x) : 1.25) : null;
      if (a) { p.vx = lerp(p.vx, a.vx, help); p.vy = lerp(p.vy, a.vy, help); }
      this.why = forced ? 'end' : along < 0 || k >= 1 ? 'late' : k <= 0 ? 'early' : 'hold';
      // The help for the first swings goes away once somebody has got the hang of it.
      if (good) this.golds++; if (this.golds > 2 || this.score > 150) { this.learned = true; this.teach = false; }
      // A rock you fly away from falls behind you. One you let go of too early, or so late that you go straight up beside it,
      // stays, so you can grab it again (its cracks stay too).
      if (special || (p.x > r.x + 20 && p.vx > 170)) { r.state = 2; r.wait = 0.16; } else r.state = 0;
      snd.fly(good ? this.combo : 0); onFly(this, good, r);
    },

    press(down) {
      if (down === this.held) return;
      this.held = down;
      if (this.state === 'dead') { if (down && this.deadT > 0.45) this.finish(); return; }
      if (down && this.state === 'ledge') { this.state = 'air'; this.air = 0; this.p.vx = 330; this.p.vy = -400; snd.leap(); onLeap(this); return; }
      if (!down && this.state === 'rope') this.letGo();
    },
    key(e, down) { if (['Space', 'ArrowUp', 'KeyW', 'Enter', 'ArrowRight', 'KeyD'].includes(e.code) && !e.repeat) this.press(down); },
    stop() { if (typeof closeStage === 'function') closeStage(); },

    /* ---------- One small step in time ---------- */
    update(dt) {
      looks(this, dt);
      if (this.freeze > 0) { this.freeze -= dt; return; }
      dt *= this.slow * TUNE.speed;
      this.t += dt;
      for (const r of this.rings) this.moveRing(r, dt);
      for (const v of this.vents) if (v.used) v.t += dt;
      if (this.state === 'ledge') return;
      if (this.state === 'dead') { this.sink(dt); return; }
      this.step(dt);
      const p = this.p, m = Math.floor(Math.max(0, p.x) / M), sea = this.lavaAt(p.x);
      if (m > this.score) { this.score = m; setScore(m); if (this.best && !this.passed && m > this.best) { this.passed = true; onBest(this); snd.best(); } }
      // Close to the lava and up again.
      if (p.y > sea - HALF - 26) this.low = true; else if (this.low && p.y < sea - HALF - 60) { this.low = false; snd.toes(); onToes(this); }
      while (this.last.x < p.x + 3400) this.next();
      if (this.rings.length && this.rings[0].x < p.x - 1700 && this.rings[0].x2 < p.x - 1700) this.rings.shift();
      if (this.vents.length && this.vents[0].x < p.x - 1700) this.vents.shift();
      if (this.falls.length > 1 && this.falls[1].x < p.x - 2600) this.falls.shift();
      if (p.y > sea - HALF) this.die(sea);
    },
    // To and fro, from -1 to 1: a wave made of plain sums.
    wave(r, t) { const u = (t / r.per + r.ph) % 1, w = 4 * Math.abs(u - 0.5) - 1; return w * (1.5 - 0.5 * w * w); },
    moveRing(r, dt) {
      if (r.state === 2) { r.wait -= dt; if (r.wait < 0 && r.kind !== 'zip' && r.kind !== 'spin' && r.kind !== 'lift') { r.vx = 0; r.vy += GRAV * 0.8 * dt; r.y += r.vy * dt; if (r.y > this.lavaAt(r.x) + 60) { r.state = 3; plunge(this, r); } } return; }
      if (r.state === 3) return;
      if (r.per) { const s = this.wave(r, this.t), x = r.bx + r.ax * s, y = r.by + r.ay * s; if (dt > 0) { r.vx = (x - r.x) / dt; r.vy = (y - r.y) / dt; } r.x = x; r.y = y; }
      // The counterweight pulls the ring up.
      if (r.kind === 'lift' && r.state === 1 && r.up < 1) {
        r.vy = -Math.min(LIFT_V, -r.vy + LIFT_A * dt); r.y += r.vy * dt; r.up = (r.by - r.y) / r.rise;
        if (r.up >= 1) { r.up = 1; r.y = r.by - r.rise; r.vy = 0; onLiftTop(this, r); }
      }
    },
    step(dt) {
      const p = this.p, g = GRAV / TUNE.float;
      if (this.state === 'air') {
        this.air += dt;
        const v = this.blow;
        if (v) {
          // In the steam: up, and towards its middle, then out over the top with the speed that takes you to the next ring.
          p.vy = Math.max(-1080, p.vy - 5200 * dt); p.vx += ((v.x - p.x) * 5 - p.vx) * Math.min(1, dt * 7); p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.y < v.y - 170 && p.vy < -600) { this.blow = null; const n = this.rings.find((o) => o.n === v.n), a = n && this.aimAt(n, 0.55, 0.38, 0.6, 1.6); if (a) { p.vx = a.vx; p.vy = a.vy; } this.why = 'hold'; onVentTop(this, v); }
          return;
        }
        p.vy += g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        for (const o of this.vents) if (!o.used && p.y > o.y - 40 && p.x > o.x - o.wide && p.x < o.x + o.wide) { o.used = true; this.blow = o; snd.vent(); onVent(this, o); return; }
        if (this.held && this.air > 0.16) { const r = this.pick(); if (r) this.hook(r); }
        // Started with a quick tap? Then time slows down once, so there is time to read HOLD!
        this.slow = this.teach && !this.held && p.vy > -60 && this.pick() ? 0.22 : 1;
        return;
      }
      const q = this.rope, r = q.r; q.t += dt;
      if (r.kind === 'zip') this.slide(q, r, dt); else this.swing(q, r, dt, g);
    },
    // Along a cable: faster and faster, hanging under a small wheel.
    slide(q, r, dt) {
      const p = this.p, dx = r.x2 - r.bx, dy = r.y2 - r.by + r.sag * 4 * (1 - 2 * q.k), d = Math.sqrt(dx * dx + dy * dy);
      q.v = clamp(q.v + (dy / d * GRAV * 0.9 + 380) * dt, 300, 1120); q.k += q.v * dt / d;
      const c = this.cable(r, Math.min(1, q.k)); r.vx = dx / d * q.v; r.vy = dy / d * q.v; r.x = c.x; r.y = c.y;
      // The rope gets as short as it should be, and you trail behind a little.
      const s = Math.min(1, dt * 7); q.L += (HANG - q.L) * s; let ux = q.ux + (-0.3 * (1 - q.k) - q.ux) * s, uy = q.uy + (1 - q.uy) * s; const n = Math.sqrt(ux * ux + uy * uy) || 1; ux /= n; uy /= n;
      const x = r.x + ux * q.L, y = r.y + uy * q.L; q.ux = ux; q.uy = uy; p.x = x; p.y = y; p.vx = r.vx; p.vy = r.vy;
      this.slow = this.teach && this.golden(q) ? 0.3 : 1;
      if (q.k >= 0.985) this.letGo(true);
    },
    // Round a ring. The sums are done as if the ring stood still; its own speed is added at the end.
    swing(q, r, dt, g) {
      const p = this.p, spin = r.kind === 'spin'; r.used += dt;
      if (r.used > holds(r)) { r.state = 2; r.wait = 0; this.rope = null; this.state = 'air'; this.air = -0.25; this.combo = 0; this.slow = 1; this.why = 'broke'; snd.snap(); onSnap(this, r); return; }
      let wx = p.vx - r.vx, wy = p.vy - r.vy + (spin ? 0.25 : 1) * g * dt; p.x += (wx + r.vx) * dt; p.y += (wy + r.vy) * dt;
      let dx = p.x - r.x, dy = p.y - r.y, d = Math.max(1, Math.sqrt(dx * dx + dy * dy)), ux = dx / d, uy = dy / d;
      let along = wx * uy - wy * ux, out = wx * ux + wy * uy;
      if (q.t < CATCH) {
        // Catching: turn the speed along the circle bit by bit. The rope takes up any slack.
        const k = Math.min(1, dt / (CATCH - q.t + dt)), v = Math.sqrt(along * along + out * out) * (1 - (1 - KEEP) * k);
        out *= 1 - k; along += (q.dir * v - along) * k; q.L = Math.max(SHORT * 0.6, d);
        // Mixing the two directions makes the speed shorter than v. Give that back, or hooking on feels like braking.
        if (q.dir * along > 0) { const n = v / Math.max(1, Math.sqrt(along * along + out * out)); along *= n; out *= n; }
      } else {
        const sea = this.lavaNear(r.x, q.L * 0.8), want = spin ? SPIN_L : Math.max(SHORT, Math.min(q.want || (q.want = q.L * PULL), sea - LOW - r.y));
        let L = q.L; const pull = REEL * (spin ? 2 : 1) * dt; if (L > want) L = Math.max(want, L - pull); else if (L < want && (spin || q.L < SHORT)) L = Math.min(want, L + pull);
        // Keep the speed (sqrt), and gain a little when the rope gets shorter, like a skater pulling in their arms.
        const s = along < 0 ? -1 : 1, v = Math.sqrt(along * along + out * out) * (1 + 0.5 * (q.L / L - 1));
        q.L = L; along = s * v; out = 0;
        p.x = r.x + ux * L; p.y = r.y + uy * L;
        if (spin) along += clamp(SPIN - along, -2600 * dt, 2600 * dt); // The hub whirls you round, always forward.
        else if (r.kind === 'lift' && r.up < 1) along -= along * Math.min(1, dt * 5); // On the way up you just hang.
        else {
          // Push or brake towards the speed this swing should have at its lowest point.
          const low = Math.sqrt(v * v + 2 * g * Math.max(0, L - (p.y - r.y))), aim = cruise(p.x, this.combo, L) * (s < 0 ? 0.78 : 1);
          along += s * dt * (low < aim ? PUSH * (1 - low / aim) + 40 : -BRAKE * (low - aim));
        }
        if (q.uy < 0 && uy < 0 && q.ux * ux < 0) { q.loops++; onLoop(this); }
      }
      q.ux = ux; q.uy = uy;
      p.vx = uy * along + ux * out + r.vx; p.vy = -ux * along + uy * out + r.vy;
      // The very first swings: time slows down on the gold line until you let go.
      this.slow = this.teach && this.golden(q) && along > 0 ? 0.14 : 1;
    },

    /* ---------- The end ---------- */
    die(sea) {
      const p = this.p; this.state = 'dead'; this.deadT = 0; this.rope = null; this.slow = 1; this.freeze = 0.07; this.sea = sea;
      p.y = sea - HALF; snd.ouch(); onDeath(this);
      p.vx = clamp(p.vx * 0.25, 40, 150); p.vy = -560; this.bounced = false;
    },
    sink(dt) {
      const p = this.p; this.deadT += dt;
      if (!this.bounced) { p.vy += GRAV * dt; p.x += p.vx * dt; p.y += p.vy * dt; const sea = this.lavaAt(p.x); if (p.y > sea + 8 && p.vy > 0) { this.bounced = true; this.sea = sea; p.vy = 95; onSink(this); } } else { p.y += p.vy * dt; }
      if (this.deadT > 1.25) this.finish();
    },
    finish() {
      if (this.done === this.runs) return; this.done = this.runs;
      over(this.score, (this.score < 400 && TIPS[this.why]) || 'You swung ' + this.score + ' m over the lava.');
    },
  };

  /* ==========================================================================================================
     From here on everything is only for show. Nothing below changes the game.
     ========================================================================================================== */

  /* ---------- The picture's size and the camera ----------
     W, H: the size of the picture in the arcade's own points (the words are drawn in those). S.cx, S.cy is the point of the
     world in the middle of the picture and S.z how many points one world unit is, for everything at the depth of the game
     (z = 0). toX(), toY() turn a place in the world into a place in the picture. */
  const view = { W: 960, H: 540, base: 0.74, ax: 0.3, tall: false };
  // Wide on a computer or a phone on its side, tall on a phone held upright.
  function layout() {
    const r = innerWidth / Math.max(1, innerHeight);
    if (r < 0.95) Object.assign(view, { tall: true, W: 540, H: Math.round(clamp(540 / r, 640, 1180)), base: 0.62, ax: 0.2 });
    else Object.assign(view, { tall: false, W: Math.round(clamp(540 * r, 720, 1260)), H: 540, base: 0.74, ax: 0.3 });
  }
  const toX = (x) => view.W / 2 + (x - S.cx) * S.z, toY = (y) => view.H / 2 + (y - S.cy) * S.z;

  // How big the monkey is drawn (a bit bigger on an upright phone), and where its hands hold the rope: on the line to the ring.
  const big = () => (view.tall ? 1.5 : 1.12);
  const hands = (g) => { const p = g.p, q = g.rope; if (!q) return null; const dx = q.r.x - p.x, dy = q.r.y - p.y, d = Math.max(1, Math.sqrt(dx * dx + dy * dy)), a = Math.min(d * 0.8, 40 * big()); return { x: p.x + dx / d * a, y: p.y + dy / d * a }; };
  // What is only for show, made new at every start.
  let S = null;
  function freshLooks() {
    const keep = S || {};
    S = {
      cx: 160, cy: -250, z: view.base, cvx: 0, cvy: 0, mvx: 0, mvy: 0, fresh: true, t: keep.t || 0, d: 0, acc: 0, shake: 0, shakeX: 0, shakeY: 0, bits: [], pops: [], ripples: [], trail: [],
      rot: 0, spin: 0, turns: 0, leg: 0, legV: 0, sq: 0, sqV: 0, mood: 'calm', moodT: 0, blink: 2, throwT: 9, old: null, hot: 0, fire: 0, title: 1, zone: 0, from: 0, zoneK: 1, zoneT: 9, run: game.runs, flash: 0, sunk: false, seen: keep.seen || {}, head: null, blub: 1,
    };
  }
  const say = (x, y, text, color, size = 26, hold = 0.75) => { for (const o of S.pops) if (o.t < 0.5 && Math.abs(o.oy - (y - game.p.y)) < 34) y = game.p.y + o.oy - 36; S.pops.push({ ox: x - game.p.x, oy: y - game.p.y, text, color, size, t: 0, hold }); if (S.pops.length > 5) S.pops.shift(); };
  // Little flying things. kind: 'spark' (a bright streak), 'puff' (smoke or steam), 'lava' (a glowing drop), 'rock' (a chip), 'conf' (confetti).
  const bit = (o) => { if (S.bits.length < 260) S.bits.push({ kind: 'spark', z: 0, vx: 0, vy: 0, vz: 0, g: 900, life: 0.8, t: 0, r: 3, c: [1, 1, 1], ...o }); };
  const C = { gold: [1, 0.78, 0.25], white: [1, 0.95, 0.82], lava: [1, 0.34, 0.06], hot: [1, 0.72, 0.2], smoke: [0.16, 0.13, 0.15], steam: [0.8, 0.8, 0.84], rock: [0.13, 0.11, 0.13], dust: [0.45, 0.38, 0.36] };
  const splash = (x, y, k) => {
    for (let i = 0; i < 34 * k; i++) { const a = fizz(-1.1, 1.1); bit({ kind: 'lava', x: x + a * 20, y: y - 4, z: fizz(-40, 40), vx: a * 230 * k, vy: -fizz(180, 640) * k, vz: fizz(-140, 140) * k, r: fizz(3, 9) * (0.6 + 0.4 * k), life: 1.5, c: fizz() < 0.4 ? C.hot : C.lava }); }
    for (let i = 0; i < 8 * k; i++) bit({ kind: 'puff', x: x + fizz(-30, 30), y: y - 10, z: fizz(-30, 30), vx: fizz(-60, 60), vy: -fizz(60, 190), r: fizz(20, 46), life: fizz(0.8, 1.5), g: -40, c: C.smoke });
    S.ripples.push({ x, y, t: 0, k });
  };
  const mood = (m, s) => { S.mood = m; S.moodT = s; };

  function onLeap(g) { S.spin = 5; S.sqV = 5; mood('happy', 0.7); for (let i = 0; i < 10; i++) bit({ kind: 'puff', x: g.p.x + fizz(-18, 18), y: LEDGE.y, vx: fizz(-90, 40), vy: -fizz(20, 90), r: fizz(6, 13), c: C.dust, g: 60, life: 0.6 }); }
  function onHook(g, v) {
    S.throwT = 0; S.sqV = -4; if (!S.turns) { S.spin = 0; S.rot = Math.atan2(Math.sin(S.rot), Math.cos(S.rot)); } const r = g.rope.r; r.jolt = clamp(v * 0.28, 60, 260);
    for (let i = 0; i < 9; i++) bit({ x: r.x, y: r.y, vx: fizz(-190, 190), vy: fizz(-210, 80), r: fizz(1.5, 3), c: C.gold, life: 0.35 });
    if (S.mood !== 'happy') mood('calm', 0); if (v > 950) { S.shake = Math.max(S.shake, 5); mood('happy', 0.8); }
    // The name of a new kind of jump, the first few times you meet it.
    if (r.name && (S.seen[r.name] = (S.seen[r.name] || 0) + 1) < 4) S.head = { text: r.name, t: 0 };
  }
  function onFly(g, good, r) {
    const p = g.p; S.old = { r, t: 0, x: p.x, y: p.y, L: Math.sqrt((p.x - r.x) ** 2 + (p.y - r.y) ** 2) }; S.sqV = 7;
    S.turns = good && !calm() ? (Math.sqrt(p.vx * p.vx + p.vy * p.vy) > 1000 ? 2 : 1) : 0; S.spin = S.turns ? 15 : calm() ? 0 : p.vx * 0.0085;
    if (!good) { mood('calm', 0); return; }
    const n = g.combo; mood('happy', 0.9); S.fire = Math.min(1, 0.3 + n * 0.14); if (n > 1) S.shake = Math.max(S.shake, Math.min(6, 1.5 + n * 0.6)); S.flash = 1;
    say(p.x - 34, p.y - 78, n > 1 ? 'PERFECT x' + n : 'PERFECT', '#ffd84a', Math.min(38, 26 + n * 2), 0.6);
    for (let i = 0; i < 18; i++) { const a = fizz(TAU); bit({ x: p.x, y: p.y, vx: Math.cos(a) * 260 - p.vx * 0.1, vy: Math.sin(a) * 260, vz: fizz(-120, 120), r: fizz(1.6, 3.4), c: i % 2 ? C.gold : C.white, life: 0.5, g: 200 }); }
  }
  function onLoop(g) { if (g.rope && g.rope.r.kind !== 'spin') say(g.p.x, g.p.y - 50, 'LOOP!', '#8ff0e0', 30); }
  function onToes(g) { say(g.p.x, g.p.y - 46, 'HOT FEET!', '#ff9a5a', 24); S.hot = 1.4; }
  function onSnap(g, r) { S.shake = 9; S.old = null; mood('scared', 2); say(g.p.x, g.p.y - 60, 'IT BROKE!', '#ffb39a', 24); crumble(r, 22); }
  function crumble(r, n) { for (let i = 0; i < n; i++) bit({ kind: i % 4 ? 'rock' : 'puff', x: r.x + fizz(-56, 56), y: r.y - fizz(20, 80), z: fizz(-40, 40), vx: fizz(-80, 80), vy: fizz(-70, 60), vz: fizz(-50, 50), r: i % 4 ? fizz(2.5, 8) : fizz(12, 24), c: i % 4 ? C.rock : C.dust, life: 1.4, g: i % 4 ? 900 : 60 }); }
  function plunge(g, r) { if (!S || Math.abs(r.x - S.cx) > 1500) return; splash(r.x, g.lavaAt(r.x), 1); snd.plop(0.6); if (Math.abs(r.x - g.p.x) < 600) S.shake = Math.max(S.shake, 3); }
  function onBest(g) { say(g.p.x + 20, g.p.y - 74, 'NEW BEST!', '#8ff0e0', 34, 1.1); for (let i = 0; i < 40; i++) bit({ kind: 'conf', x: g.p.x, y: g.p.y - 20, vx: fizz(-300, 380), vy: -fizz(60, 460), vz: fizz(-120, 160), r: fizz(4, 7), c: [[0.3, 0.9, 0.8], C.gold, [1, 0.4, 0.35], C.white][i % 4], life: 1.4, g: 520 }); }
  function onDeath(g) { S.shake = 15; S.fire = 0; S.turns = 0; S.spin = calm() ? 0 : 13; mood('ouch', 9); splash(g.p.x, g.sea, 1.4); }
  function onSink(g) { splash(g.p.x, g.sea, 0.8); snd.plop(0.7); S.spin = 0; S.rot = 0; S.sunk = true; mood('ouch', 9); }
  function onVent(g) { S.shake = Math.max(S.shake, 6); S.turns = 0; S.spin = calm() ? 0 : 9; mood('happy', 1.2); S.sqV = 8; S.head = { text: 'WHOOSH!', t: 0.4 }; }
  function onVentTop(g, v) { for (let i = 0; i < 16; i++) bit({ kind: 'puff', x: g.p.x + fizz(-40, 40), y: g.p.y + 30, z: fizz(-30, 30), vx: fizz(-160, 160), vy: fizz(-260, -20), r: fizz(18, 40), life: 0.9, g: -30, c: C.steam }); }
  function onLiftTop(g, r) { r.jolt = 220; S.shake = Math.max(S.shake, 4); for (let i = 0; i < 10; i++) bit({ x: r.x, y: r.y - 10, vx: fizz(-190, 190), vy: fizz(-160, 80), r: fizz(1.5, 3), c: C.gold, life: 0.4 }); }

  // The camera shows the monkey, the ring it hangs on and the next one, and backs off when they are far apart. It moves in
  // every step, like the monkey. Once a frame is not enough: Safari counts frames in whole milliseconds, and the picture then
  // stands still in some and jumps in the next.
  function camera(g, d) {
    const p = g.p, q = g.rope, { W, H, base, ax, tall } = view, live = g.state === 'rope' || g.state === 'air', b = g.blow;
    let n = null; for (const r of g.rings) if (r.state === 0 && r.x > (q ? Math.max(q.r.x, q.r.kind === 'zip' ? q.r.x2 : 0) + 60 : p.x + 20)) { n = r; break; }
    const above = (r) => (r.kind === 'long' ? 225 : r.kind === 'small' ? 105 : 160); // Room for the rock over a ring.
    const from = q ? Math.min(p.x, q.r.x - (q.r.kind === 'spin' ? SPIN_L + 45 : 60)) : p.x, right = n && live ? n.x + 100 : p.x + 300, top = n && live ? Math.min(p.y - 120, n.y - above(n), q ? q.r.y - 120 : 1e9) : n ? Math.min(p.y - 200, n.y - above(n)) : p.y - 200, low = live && n ? Math.max(p.y, Math.min(n.y + 150, p.y + 620)) + 90 : p.y + 160;
    // How close: as near as can be with all that in the picture. (Along a cable the end is far away, so there only what comes soon.)
    const zip = q && q.r.kind === 'zip', soon = !zip || q.k > 0.2, wide = soon ? right - from + 170 : 1050, high = low - top;
    const up = q && q.r.kind === 'lift'; // Going up fast: the camera hurries ahead, so you see the next ring in time.
    const tz = clamp(Math.min(base * (g.state === 'ledge' && tall ? 1.12 : 1), W / wide, H / high), base * (tall ? 0.6 : 0.7), base * 1.12); S.z += (tz - S.z) * (1 - Math.exp(-d * (S.fresh ? 99 : up ? 9 : tz < S.z ? 4.2 : 1.8)));
    const w = W / S.z, h = H / S.z;
    // Where to look: a bit ahead, the monkey never close to the edge.
    let x = (q && !zip ? q.r.x * 0.5 + p.x * 0.5 : p.x) + w * (0.5 - ax); if (n && live && soon) x = Math.max(x, right - w / 2); x = Math.min(x, p.x + w * 0.5 - (tall ? 95 : 130), from + w * 0.5 - 70);
    let y = q && !zip ? q.r.y * 0.6 + p.y * 0.4 + 60 : p.y + clamp(p.vy * 0.14, -120, 190) - 20;
    // The lava belongs in the picture whenever it is not too far down.
    const sea = g.lavaAt(p.x + w * 0.15); y = Math.max(y, Math.min(sea - h * 0.5 + (tall ? h * 0.2 : 120), y + (tall ? 420 : 150))); if (tall) y = Math.min(y, sea - h * 0.27);
    if (n && live) { y = Math.min(y, n.y - above(n) + 10 + h / 2); if (n.y + 60 > y + h / 2) y = Math.min(n.y + 60 - h / 2, p.y - 110 + h / 2); }
    else if (n) y = tall ? Math.min(y, n.y - above(n) + h / 2) : n.y - above(n) + h / 2;
    y = clamp(y, p.y + (up && q.r.up < 1 ? 95 : 150) - h / 2, p.y - 120 + h / 2); if (g.state === 'dead') y = Math.min(y, g.sea + 150 - h / 2);
    if (S.fresh) { S.cx = x; S.cy = y; S.fresh = false; }
    // A spring that follows without lagging behind: it knows how fast the monkey goes on average.
    const run = live ? clamp(p.vx, -200, 1300) * g.slow : 0, fall = live && !q || zip || b || (q && q.r.kind === 'lift' && q.r.up < 1) ? p.vy * g.slow : 0; S.mvx += (run - S.mvx) * (1 - Math.exp(-d * 3.4)); S.mvy += (fall * 0.8 - S.mvy) * (1 - Math.exp(-d * 5));
    const k = 5.5, m = S.cm = lerp(S.cm || 6, up ? 11 : 6, 1 - Math.exp(-d * 9)); S.cvx += ((x - S.cx) * k * k - 2 * k * (S.cvx - S.mvx)) * d; S.cx += S.cvx * d; S.cvy += ((y - S.cy) * m * m - 2 * m * (S.cvy - S.mvy)) * d; S.cy += S.cvy * d;
    // And never lose it.
    S.cx = clamp(S.cx, p.x - w * 0.5 + 60, p.x + w * 0.5 - 60); S.cy = clamp(S.cy, p.y + 75 - h / 2, p.y - 45 + h / 2);
  }

  // Moves what is only for show, on every step (so nothing stutters on a 90 or 120 Hz screen).
  const PLACE = 150, NAMES = ['SUNSET CANYON', 'MOONLIT CRYSTALS', 'ASH STORM', 'FROZEN FIRE', 'SKY TEMPLE'];
  function looks(g, dt) {
    camera(g, dt); S.acc += dt; if (S.acc < 1 / 250) return; const d = Math.min(S.acc, 0.05); S.acc = 0; S.t += d; S.d = d;
    const p = g.p, v = Math.sqrt(p.vx * p.vx + p.vy * p.vy), q = g.rope, slow = g.slow < 1 ? 0.35 : 1, e = d * slow, sea = g.lavaAt(p.x);
    S.shake = Math.max(0, S.shake - d * 26); const sh = calm() ? 0 : S.shake; S.shakeX = fizz(-sh, sh); S.shakeY = fizz(-sh, sh); S.flash = Math.max(0, S.flash - d * 4);
    if (g.state !== 'ledge') S.title = Math.max(0, S.title - d * 3.2);
    if (S.head) { S.head.t += d; if (S.head.t > 1.9) S.head = null; }
    // The monkey's body. rot: how far it is turned (0 is upright), leg: how far its legs swing, sq: how much it is stretched (minus is squashed).
    S.throwT += e; S.moodT -= d; if (S.moodT < 0 && S.mood !== 'calm') S.mood = 'calm'; S.blink -= d; if (S.blink < -0.12) S.blink = fizz(1.4, 4);
    S.fire = Math.max(0, S.fire - d * (g.combo ? 0.12 : 1.1)); S.hot = Math.max(0, S.hot - d);
    if (q && S.turns) { S.rot += S.spin * e; if (S.rot > TAU * 0.96) { S.turns = 0; S.spin = 0; S.rot -= TAU; } }
    else if (q) {
      const want = Math.atan2(q.r.x - p.x, p.y - q.r.y); let df = want - S.rot; df = Math.atan2(Math.sin(df), Math.cos(df)); S.rot += df * (1 - Math.exp(-e * 17));
      const swing = ((p.vx - q.r.vx) * q.uy - (p.vy - q.r.vy) * q.ux) / Math.max(80, q.L), back = q.r.kind === 'zip' ? -0.7 : -swing * 0.16; S.legV += ((back - S.leg) * 120 - S.legV * 11) * e;
    } else if (g.state === 'air') {
      if (S.turns) { S.rot += S.spin * e; if (S.rot > TAU * 0.96) { S.turns--; S.rot -= TAU; if (!S.turns) S.spin = 1.5; } }
      else { S.spin *= Math.exp(-e * 2.6); S.rot += S.spin * e; const lean = clamp(p.vy * 0.0007 + 0.15, -0.35, 0.75); S.rot += (lean - S.rot) * (1 - Math.exp(-e * 3.5)); }
      S.legV += ((clamp(p.vy * 0.0009, -0.7, 0.5) - S.leg) * 90 - S.legV * 9) * e;
      if (p.vy > 420 && p.y > sea - 260 && S.mood === 'calm') mood('scared', 0.4);
    } else if (g.state === 'dead' && !S.sunk) S.rot += S.spin * d;
    S.leg += S.legV * e; S.sqV += (-S.sq * 260 - S.sqV * 14) * d; S.sq += S.sqV * d;
    // The trail.
    if (g.state === 'air' || g.state === 'rope') { S.trail.push({ x: p.x, y: p.y, v }); if (S.trail.length > 26) S.trail.shift(); } else if (S.trail.length) S.trail.shift();
    if (S.fire > 0.2 && g.state !== 'dead' && fizz() < S.fire) bit({ x: p.x + fizz(-10, 10), y: p.y + fizz(-12, 12), z: fizz(-12, 12), vx: -p.vx * 0.12, vy: fizz(-80, 10), r: fizz(1.6, 3.6), c: fizz() < 0.5 ? C.gold : C.lava, life: 0.5, g: -120 });
    if (g.state === 'dead' && !S.sunk) for (let i = 0; i < 2; i++) bit({ kind: fizz() < 0.35 ? 'spark' : 'puff', x: p.x + fizz(-6, 6), y: p.y + 12, vx: fizz(-30, 30), vy: fizz(20, 80), r: fizz(5, 13), c: C.smoke, life: 0.7, g: -160 });
    if (S.hot > 0 && fizz() < 0.5) bit({ kind: 'puff', x: p.x, y: p.y + 24, vx: fizz(-20, 20), vy: -20, r: fizz(5, 10), c: C.steam, life: 0.6, g: -120 });
    if (q && q.r.kind === 'zip' && fizz() < 0.8) bit({ x: q.r.x, y: q.r.y - 4, z: fizz(-3, 3), vx: -q.r.vx * 0.25 + fizz(-60, 60), vy: fizz(-160, 40), r: fizz(1.2, 2.6), c: C.gold, life: 0.4, g: 700 });
    if (g.blow) for (let i = 0; i < 2; i++) bit({ kind: 'puff', x: g.blow.x + fizz(-46, 46), y: p.y + fizz(10, 90), z: fizz(-90, -45), vx: fizz(-60, 60), vy: -fizz(300, 700), r: fizz(16, 34), c: C.steam, life: 0.6, g: 0 });
    // Rings: they dip when you hang on (dip), lean (tilt), crack, shake and spill gravel (cr: how many cracks so far).
    for (const r of g.rings) {
      if (r.dip === undefined) { r.dip = 0; r.dipV = 0; r.tilt = 0; r.cr = 0; r.turn = fizz(TAU); r.jolt = 0; } if (r.x2 < S.cx - 1800 || r.x > S.cx + 2400) continue;
      if (r.jolt) { r.dipV += r.jolt; r.jolt = 0; } r.dipV += (-r.dip * 130 - r.dipV * 7) * d; r.dip += r.dipV * d; const on = q && q.r === r; r.tilt += ((on && r.kind !== 'zip' ? clamp(q.ux * 0.14, -0.14, 0.14) : 0) - r.tilt) * (1 - Math.exp(-d * 6));
      if (r.kind === 'spin') r.turn += d * slow * (on ? 6 : 2.2);
      if (r.state === 1 && r.kind !== 'zip') { const k = r.used / holds(r), step = Math.floor(k * 6); if (step > r.cr) { r.cr = step; snd.crack(k); crumble(r, 3 + step); r.dipV += 26; } }
      if (r.state === 2 && r.wait < 0) r.tilt += d * 1.2;
    }
    if (S.old) { S.old.t += d; if (S.old.t > 0.45) S.old = null; }
    for (const b of S.bits) { b.t += d; b.vy += b.g * d; if (b.kind === 'puff') { const k = Math.exp(-d * 2.4); b.vx *= k; b.vy *= k; b.vz *= k; } b.x += b.vx * d; b.y += b.vy * d; b.z += b.vz * d; if ((b.kind === 'lava' || b.kind === 'rock') && b.vy > 0 && b.y > g.lavaAt(b.x) + 2) b.t = b.life; }
    S.bits = S.bits.filter((b) => b.t < b.life);
    for (const o of S.pops) { o.t += d; o.oy -= d * 24; } S.pops = S.pops.filter((o) => o.t < o.hold + 0.25);
    for (const w of S.ripples) w.t += d; S.ripples = S.ripples.filter((w) => w.t < 2.2);
    // Nothing hums or bubbles on under the end card.
    if (g.done !== g.runs) { S.blub -= d; if (S.blub < 0) { S.blub = fizz(0.35, 1.5); snd.blub(); } snd.air(g.state === 'rope' || g.state === 'air' ? v : 0, clamp(1 - (sea - p.y) / 420, 0, 1)); }
    // The next place.
    const z = Math.floor(g.score / PLACE); if (z !== S.zone && g.state !== 'ledge') { S.from = S.zone; S.zone = z; S.zoneK = 0; S.zoneT = 0; snd.place(); } S.zoneK = Math.min(1, S.zoneK + d / 2.6); S.zoneT += d;
  }

  /* ---------- The stage: three.js, the light, the camera and the finish ----------
     The 3D world uses the game's numbers: x is x, three.js's y is minus the game's y, and z comes towards you. The game
     itself is flat, at z = 0. The camera looks straight ahead, so everything at z = 0 lies exactly where toX() and toY() say.
     Everything in the world is lit in the same way, by three things: the sun (or the moon) from behind, the sky from above
     and the lava from below. That is shade() in COMMON. air() puts the haze in front of what is far away.
     PARTS holds the pieces of the world (the lava, the canyon, the sky, the rings, the monkey, the sparks). Each is made
     once: PARTS.name = (k) => ({ reset(g), update(g, d) }), see K for what k has. */
  let T = null, failed = '', K = null; // failed: what to say when there is no picture.
  const PARTS = {};
  const HERE = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  let tries = 0;
  const loadThree = () => import(new URL('../vendor/three.module.min.js' + (tries++ ? '?again=' + tries : ''), HERE).href).then((m) => { T = m; }, () => { failed = 'The 3D part did not load. Try again in a while.'; });
  if (HERE) loadThree();

  // The five places, PLACE metres each, then round again. The light of one flows into the next. Colours are light, not paint:
  // they are linear and may go over 1. sunDir points to the sun. fog: near the lava, fogHi: higher up. dense: how thick it is.
  const LIGHTS = [
    { name: 'SUNSET CANYON', sunDir: [0.55, 0.32, -0.77], sun: [3.4, 1.55, 0.72], up: [0.24, 0.23, 0.62], dn: [0.5, 0.15, 0.06], rim: [1.7, 0.72, 0.32], sky0: [0.045, 0.02, 0.11], sky1: [0.42, 0.1, 0.17], sky2: [1.5, 0.5, 0.17], fog: [0.52, 0.15, 0.1], fogHi: [0.2, 0.095, 0.27], dense: 0.0004, hot: [5.2, 1.5, 0.22], mid: [1.5, 0.2, 0.02], stars: 0.15, rock: [0.18, 0.15, 0.2] },
    { name: 'MOONLIT CRYSTALS', sunDir: [0.4, 0.62, -0.68], sun: [0.75, 0.98, 1.75], up: [0.07, 0.1, 0.26], dn: [0.42, 0.11, 0.05], rim: [0.42, 0.62, 1.4], sky0: [0.006, 0.01, 0.045], sky1: [0.02, 0.035, 0.13], sky2: [0.1, 0.09, 0.27], fog: [0.2, 0.06, 0.1], fogHi: [0.03, 0.04, 0.13], dense: 0.00044, hot: [5.2, 1.35, 0.2], mid: [1.35, 0.16, 0.03], stars: 1, rock: [0.12, 0.12, 0.18] },
    { name: 'ASH STORM', sunDir: [0.6, 0.42, -0.68], sun: [2.1, 1.35, 0.62], up: [0.26, 0.2, 0.15], dn: [0.62, 0.17, 0.04], rim: [1.0, 0.62, 0.3], sky0: [0.05, 0.038, 0.034], sky1: [0.2, 0.125, 0.08], sky2: [0.72, 0.4, 0.16], fog: [0.46, 0.2, 0.08], fogHi: [0.19, 0.125, 0.085], dense: 0.0006, hot: [5.4, 1.45, 0.16], mid: [1.6, 0.2, 0.015], stars: 0, rock: [0.15, 0.13, 0.12] },
    { name: 'FROZEN FIRE', sunDir: [-0.5, 0.36, -0.79], sun: [0.9, 1.9, 2.5], up: [0.08, 0.2, 0.36], dn: [0.46, 0.14, 0.06], rim: [0.45, 1.2, 1.7], sky0: [0.008, 0.028, 0.08], sky1: [0.02, 0.13, 0.26], sky2: [0.24, 0.72, 0.82], fog: [0.17, 0.16, 0.2], fogHi: [0.035, 0.15, 0.24], dense: 0.00044, hot: [5.2, 1.4, 0.2], mid: [1.4, 0.18, 0.03], stars: 0.6, rock: [0.13, 0.16, 0.2] },
    { name: 'SKY TEMPLE', sunDir: [-0.42, 0.5, -0.75], sun: [3.5, 2.35, 1.4], up: [0.3, 0.36, 0.62], dn: [0.52, 0.17, 0.08], rim: [1.6, 1.05, 0.75], sky0: [0.07, 0.15, 0.42], sky1: [0.36, 0.31, 0.58], sky2: [1.35, 0.72, 0.5], fog: [0.44, 0.17, 0.12], fogHi: [0.22, 0.2, 0.38], dense: 0.00033, hot: [5.2, 1.5, 0.3], mid: [1.5, 0.22, 0.06], stars: 0, rock: [0.3, 0.25, 0.26] },
  ];
  const LAVA_N = 512, LAVA_W = 7200; // The lava's height is handed to the shaders as a row of numbers round the camera.

  const COMMON = `
    uniform float uT, uFogD, uNear, uZone, uQ; uniform vec3 uCam, uSunDir, uSun, uUp, uDn, uRim, uFog, uFogHi, uHot, uMid, uSky0, uSky1, uSky2, uRock, uHero; uniform sampler2D uNoise, uBump, uLava; uniform vec2 uLavaX;
    float sat(float x) { return clamp(x, 0., 1.); }
    float sq(float x) { return x * x; } // Never pow(x, 2.): with a minus in front of x some graphics chips give black patches.
    // How high the lava is at x, in three.js's y.
    float lavaY(float x) { float u = clamp((x - uLavaX.x) * uLavaX.y, 0., ${LAVA_N - 1}. - .001); int i = int(u); return mix(texelFetch(uLava, ivec2(i, 0), 0).r, texelFetch(uLava, ivec2(i + 1, 0), 0).r, fract(u)); }
    // uNoise: r soft clouds, g rock (0 low, 1 high), b cracks (1 in the crack), a fine grain. It repeats every 1.
    // tri(): the noise laid on a shape from three sides, so nothing stretches. p in noise units (world / size). A side that hardly
    // counts is not read at all, which saves half the work.
    #ifdef FRAG
    float lodOf(vec3 p) { vec3 a = dFdx(p), b = dFdy(p); return .5 * log2(max(max(dot(a, a), dot(b, b)), 1e-12) * 1048576.) - .6; }
    #else
    float lodOf(vec3 p) { return 0.; }
    #endif
    vec3 sides(vec3 n) { vec3 w = n * n; w *= w; w = max(w / (w.x + w.y + w.z) - .05, 0.); return w / (w.x + w.y + w.z); }
    vec4 tri(vec3 p, vec3 n) { vec3 w = sides(n); float l = lodOf(p); vec4 s = vec4(0.); if (w.x > 0.) s += textureLod(uNoise, p.zy, l) * w.x; if (w.y > 0.) s += textureLod(uNoise, p.xz, l) * w.y; if (w.z > 0.) s += textureLod(uNoise, p.xy, l) * w.z; return s; }
    // The normal with bumps from the noise: the rock's (big) and the grain's (small).
    vec3 bump(vec3 p, vec3 n, float big, float small) {
      vec3 w = sides(n), m = n; float l = lodOf(p); vec4 k = vec4(big, big, small, small), a;
      if (w.x > 0.) { a = (textureLod(uBump, p.zy, l) * 2. - 1.) * k; m += vec3(0., a.y + a.w, a.x + a.z) * w.x; }
      if (w.y > 0.) { a = (textureLod(uBump, p.xz, l) * 2. - 1.) * k; m += vec3(a.x + a.z, 0., a.y + a.w) * w.y; }
      if (w.z > 0.) { a = (textureLod(uBump, p.xy, l) * 2. - 1.) * k; m += vec3(a.x + a.z, a.y + a.w, 0.) * w.z; } return normalize(m);
    }
    // The lava's height under this pixel, looked up once (see mat()).
    float SEA;
    float flick() { return .92 + .08 * sin(uT * 7.) * sin(uT * 3.1 + 1.); }
    // Light on something: alb its colour, n where it faces, w where it is, rough 0 (mirror) to 1, metal 0 or 1, ao 0 (in a hole) to 1.
    vec3 shade(vec3 alb, vec3 n, vec3 w, float rough, float metal, float ao) {
      vec3 v = normalize(uCam - w); float nl = dot(n, uSunDir), nv = clamp(dot(n, v), 0., 1.), h = max(0., w.y - SEA);
      float glow = exp(-h / 210.) * 1.5 + exp(-h / 700.) * .35; vec3 lava = uHot * vec3(.5, .42, .6) * glow * flick();
      vec3 up = mix(uDn * (.35 + glow), uUp, sat(n.y * .5 + .5)) * ao, sun = uSun * sat(nl * .85 + .15) * mix(ao, 1., .5);
      vec3 low = lava * sat(-n.y * .62 + .3 + n.z * .12) * ao, spec0 = mix(vec3(.04), alb, metal), col = alb * (1. - metal * .85) * (up + sun * .62 + low * .5);
      // Shine: the sun, the lava from below, and the sky in what is smooth.
      float k = exp2(10. * (1. - rough) + 1.); vec3 hs = normalize(uSunDir + v), hl = normalize(vec3(0., -.75, .35) + v), f = spec0 + (1. - spec0) * pow(max(1. - nv, 0.), 5.) * (1. - rough);
      col += f * (uSun * pow(max(dot(n, hs), 0.), k) * (k + 6.) * .05 * step(0., nl) + lava * pow(max(dot(n, hl), 0.), k * .5) * (k * .5 + 6.) * .035) * ao;
      vec3 r = reflect(-v, n); col += f * mix(lava * .5 + uDn, mix(uSky2 * .5, uSky1, sat(r.y * 2.)), smoothstep(-.3, .25, r.y)) * (1. - rough * .7) * ao;
      // A bright edge against the light, so shapes stand out from what is behind them.
      col += (alb * .6 + .06) * uRim * pow(max(1. - nv, 0.), 3.2) * sat(n.y * .4 + .6) * sat(dot(-v, uSunDir) * .5 + .6) * ao; return col;
    }
    // The haze in front of what is far away (nothing at the depth of the game), thicker and redder down at the lava.
    vec3 hazeAt(vec3 w) { float h = max(0., w.y - SEA); return mix(uFogHi, uFog, exp(-h / 420.)); }
    vec3 air(vec3 col, vec3 w) { float d = max(0., distance(w, uCam) - uNear), h = max(0., w.y - SEA); float f = 1. - exp(-d * uFogD * (1. + 1.4 * exp(-h / 260.))); return mix(col, hazeAt(w), f); }
  `;

  // Made when the game is first drawn, given back when it is closed.
  function openStage() {
    const canvas = document.createElement('canvas'), R = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    { const gl = R.getContext(); if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('This graphics chip cannot paint bright light.'); }
    R.setPixelRatio(1); R.autoClear = false; R.outputColorSpace = T.LinearSRGBColorSpace; R.toneMapping = T.NoToneMapping; R.info.autoReset = false;
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 20, 30000); scene.matrixAutoUpdate = false; cam.matrixAutoUpdate = true;
    const lava = new Float32Array(LAVA_N), v3 = () => ({ value: new T.Vector3() });
    const U = { uT: { value: 0 }, uFogD: { value: 0 }, uNear: { value: 1300 }, uZone: { value: 0 }, uQ: { value: 2 }, uCam: v3(), uSunDir: v3(), uSun: v3(), uUp: v3(), uDn: v3(), uRim: v3(), uFog: v3(), uFogHi: v3(), uHot: v3(), uMid: v3(), uSky0: v3(), uSky1: v3(), uSky2: v3(), uRock: v3(), uHero: v3(), uNoise: { value: null }, uBump: { value: null }, uLava: { value: null }, uLavaX: { value: new T.Vector2() } };
    const tex = new T.DataTexture(lava, LAVA_N, 1, T.RedFormat, T.FloatType); tex.needsUpdate = true; U.uLava.value = tex;
    K = {
      T, R, canvas, scene, cam, U, COMMON, S: () => S, q: 3, lava, tex, parts: [], place: { a: 0, b: 0, k: 1 }, light: {},
      /* A material that is lit like everything else. head: extra GLSL before main(), vert: changes pos and nor (the shape's own place
         and normal) or fills your own varyings, frag: sets col (light, linear) and a (how solid), from vW (place in the world), vN (normal
         in the world), vO (place in the shape itself, before it moves), vUv and vC (the colour of this copy, if the shape has copies).
         after: runs last, once the shape's copy and place are known: may change w (vec4, the place in the world). fog: false leaves the haze out. */
      mat({ head = '', vert = '', after = '', frag, uniforms = {}, fog = true, ...rest }) {
        const vary = 'varying vec3 vW; varying vec3 vN; varying vec3 vO; varying vec2 vUv; varying vec3 vC;\n';
        return new T.ShaderMaterial({ uniforms: { ...U, ...uniforms }, ...rest,
          vertexShader: COMMON + vary + head.replace(/\/\/ *fragment[\s\S]*$/, '') + `
            void main() { SEA = 0.; vec3 pos = position, nor = normal; vO = position; vUv = uv; vC = vec3(1.);
              ${vert}
              mat4 m = modelMatrix;
              #ifdef USE_INSTANCING
                m = m * instanceMatrix;
              #endif
              #ifdef USE_INSTANCING_COLOR
                vC = instanceColor;
              #endif
              vec4 w = m * vec4(pos, 1.); mat3 q = mat3(m); vN = normalize(vec3(dot(q[0], q[0]) > 0. ? q[0] / dot(q[0], q[0]) : q[0]) * nor.x + q[1] / max(dot(q[1], q[1]), 1e-9) * nor.y + q[2] / max(dot(q[2], q[2]), 1e-9) * nor.z);
              ${after}
              vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
          fragmentShader: '#define FRAG\n' + COMMON + vary + head.replace(/\/\/ *vertex[\s\S]*?(\/\/ *fragment|$)/, '') + `
            void main() { SEA = lavaY(vW.x); vec3 n = normalize(vN), col = vec3(1.); float a = 1.; if (!gl_FrontFacing) n = -n;
              ${frag}
              ${fog ? 'col = air(col, vW);' : ''}
              gl_FragColor = vec4(clamp(col, 0., 60.), clamp(a, 0., 1.)); }` });
      },
      // A new mesh in the world. The camera decides what is seen, so three.js needn't.
      add(geo, mat, n = 0) { const m = n ? new T.InstancedMesh(geo, mat, n) : new T.Mesh(geo, mat); m.frustumCulled = false; scene.add(m); return m; },
    };
    makeNoise(); K.post = makePost();
    for (const name of Object.keys(PARTS)) { const n = scene.children.length, p = PARTS[name](K); p.name = name; p.kids = scene.children.slice(n); K.parts.push(p); }
    // Let the graphics chip get everything ready before the first picture, so nothing stutters in the first swings.
    const k = K, go = () => { k.warm = true; Object.assign(pace, { last: performance.now(), list: [], seen: -1500, trial: 0, stuck: false }); }; if (R.compileAsync) { cam.updateMatrixWorld(); R.compileAsync(scene, cam).then(go, go); } else go();
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (K && K.canvas === canvas) K = null; });
    K.q = typeof window.LAVA_Q === 'number' ? window.LAVA_Q : Arcade.gfx && Arcade.gfx.start ? Arcade.gfx.start('lavaswing', 2, 0) : 2;
  }
  function closeStage() {
    if (failed) { failed = ''; oops = 0; if (!T) loadThree(); } // The next time it may work.
    if (!K) return; const k = K; K = null;
    k.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); k.R.dispose(); if (k.R.forceContextLoss) k.R.forceContextLoss(); k.canvas.width = k.canvas.height = 0;
  }

  // A picture painted by the graphics chip: the given GLSL sets c for every uv.
  const quad = () => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const m = new T.Mesh(g, null); m.frustumCulled = false; const s = new T.Scene(); s.add(m); return { s, m, cam: new T.Camera() }; };
  const flat = (frag, uniforms = {}, rest = {}) => new T.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, ...rest, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 vUv;\n' + frag });

  // The noise all surfaces are made of, painted once. It repeats without a seam.
  function makeNoise() {
    const size = 1024, o = (type) => ({ type, format: T.RGBAFormat, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: 2 });
    const a = new T.WebGLRenderTarget(size, size, o(T.UnsignedByteType)), b = new T.WebGLRenderTarget(size, size, o(T.UnsignedByteType)), q = quad();
    const base = `
      vec2 h2(vec2 p, float per) { p = floor(mod(p + .5, per)); vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
      float vn(vec2 p, float per) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(h2(i, per).x, h2(i + vec2(1, 0), per).x, f.x), mix(h2(i + vec2(0, 1), per).x, h2(i + vec2(1, 1), per).x, f.x), f.y); }
      float fbm(vec2 p, float per, int n) { float s = 0., a = .5, t = 0.; for (int i = 0; i < 8; i++) { if (i >= n) break; s += a * vn(p * per, per); t += a; a *= .52; per *= 2.; p += .137; } return s / t; }
      vec3 cell(vec2 p, float per) { p *= per; vec2 i = floor(p), f = fract(p); float a = 9., b = 9., id = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = h2(i + g, per); float d = length(g + .5 + (o - .5) * .9 - f); if (d < a) { b = a; a = d; id = o.x; } else if (d < b) b = d; } return vec3(a, b, id); }
      vec4 noise(vec2 u) {
        vec2 w = vec2(fbm(u, 5., 5), fbm(u + .37, 5., 5)) - .5; float r = fbm(u + w * .12, 4., 7);
        vec3 c1 = cell(u + w * .09, 7.), c2 = cell(u + w * .05 + .2, 19.), c3 = cell(u + w * .1, 5.);
        float ridge = 1. - abs(fbm(u + w * .1 + .7, 6., 6) * 2. - 1.); float g = clamp(c1.z * .34 + (c1.y - c1.x) * .28 + c2.z * .16 + (c2.y - c2.x) * .1 + ridge * .3 - .12, 0., 1.);
        float e = c3.y - c3.x, crack = 1. - smoothstep(0., .055 + .05 * r, e); float fine = fbm(u, 48., 4) * .6 + vn(u * 256., 256.) * .4; return vec4(r, g, crack, fine); }`;
    q.m.material = flat(base + 'void main() { gl_FragColor = noise(vUv); }'); K.R.setRenderTarget(a); K.R.render(q.s, q.cam); q.m.material.dispose();
    q.m.material = flat('uniform sampler2D t; void main() { float e = 1. / 1024.; vec4 l = texture2D(t, vUv - vec2(e, 0.)), r = texture2D(t, vUv + vec2(e, 0.)), d = texture2D(t, vUv - vec2(0., e)), u = texture2D(t, vUv + vec2(0., e)); gl_FragColor = vec4(vec2(l.g - r.g, d.g - u.g) * 6., vec2(l.a - r.a, d.a - u.a) * 1.6) * .5 + .5; }', { t: { value: a.texture } }); K.R.setRenderTarget(b); K.R.render(q.s, q.cam); q.m.material.dispose(); K.R.setRenderTarget(null);
    K.U.uNoise.value = a.texture; K.U.uBump.value = b.texture;
  }

  // The finish: bright things glow (bloom), hot air shimmers over the lava, then the light is turned into colours of a screen.
  function makePost() {
    const { R } = K, q = quad(), half = { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false }; let main = null, chain = [], key = '';
    const down = flat('uniform sampler2D t; uniform vec2 e; uniform float first; void main() { vec3 c = texture2D(t, vUv + e * vec2(-1., -1.)).rgb + texture2D(t, vUv + e * vec2(1., -1.)).rgb + texture2D(t, vUv + e * vec2(-1., 1.)).rgb + texture2D(t, vUv + e).rgb; c *= .25; if (first > .5) { c = min(c, vec3(14.)); float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.75, 2.2, l); } gl_FragColor = vec4(c, 1.); }', { t: { value: null }, e: { value: new T.Vector2() }, first: { value: 0 } });
    const up = flat('uniform sampler2D t; uniform vec2 e; uniform float k; void main() { vec3 c = texture2D(t, vUv).rgb * 4.; c += (texture2D(t, vUv + vec2(e.x, 0.)).rgb + texture2D(t, vUv - vec2(e.x, 0.)).rgb + texture2D(t, vUv + vec2(0., e.y)).rgb + texture2D(t, vUv - vec2(0., e.y)).rgb) * 2.; c += texture2D(t, vUv + e).rgb + texture2D(t, vUv - e).rgb + texture2D(t, vUv + vec2(e.x, -e.y)).rgb + texture2D(t, vUv + vec2(-e.x, e.y)).rgb; gl_FragColor = vec4(c / 16. * k, 1.); }', { t: { value: null }, e: { value: new T.Vector2() }, k: { value: 1 } }, { blending: T.AdditiveBlending, transparent: true });
    const HEAT = 12, heat = new Float32Array(HEAT);
    const end = flat(`uniform sampler2D t, b, uNoise; uniform float uT, shimmer, aspect, flash, glow; uniform float heat[${HEAT}];
      vec3 film(vec3 x) { x *= .82; vec3 a = x * (x + .0245786) - .000090537, b2 = x * (.983729 * x + .4329510) + .238081; return a / b2; }
      void main() { vec2 u = vUv; float f = clamp(u.x, 0., .999) * ${HEAT - 1}., i = floor(f), sea = mix(heat[int(i)], heat[int(i) + 1], f - i), h = u.y - sea;
        float k = shimmer * smoothstep(.42, .02, h) * smoothstep(-.12, .0, h); vec2 n = texture2D(uNoise, vec2(u.x * aspect * .55, u.y * .5 - uT * .11)).ra - .5; u += n * vec2(.007, .005) * k;
        vec3 c = texture2D(t, u).rgb + texture2D(b, u).rgb * glow; c = film(mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * c * 1.35);
        c = clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.); float l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, 1.1); c = mix(c, c * c * (3. - 2. * c), .28);
        vec2 v = (vUv - .5) * vec2(min(aspect, 1.6), 1.); c *= 1. - .42 * smoothstep(.3, 1.05, length(v)); c *= 1. + flash * .12;
        c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c)); gl_FragColor = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255., 1.); }`,
      { t: { value: null }, b: { value: null }, uNoise: K.U.uNoise, uT: K.U.uT, shimmer: { value: 1 }, aspect: { value: 1 }, flash: { value: 0 }, glow: { value: 0.85 }, heat: { value: heat } });
    const pass = (m, to) => { q.m.material = m; R.setRenderTarget(to); R.render(q.s, q.cam); };
    return {
      size(w, h, samples, levels) {
        const k = w + 'x' + h + 'x' + samples + 'x' + levels; if (k === key) return; key = k; if (main) main.dispose(); chain.forEach((c) => c.dispose()); chain = [];
        main = new T.WebGLRenderTarget(w, h, { ...half, depthBuffer: true, samples }); for (let i = 0; i < levels; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); chain.push(new T.WebGLRenderTarget(w, h, half)); }
      },
      render(w, h) {
        R.setRenderTarget(main); R.clear(); R.render(K.scene, K.cam);
        let from = main; chain.forEach((c, i) => { down.uniforms.t.value = from.texture; down.uniforms.e.value.set(0.5 / c.width, 0.5 / c.height); down.uniforms.first.value = i ? 0 : 1; pass(down, c); from = c; });
        for (let i = chain.length - 1; i > 0; i--) { up.uniforms.t.value = chain[i].texture; up.uniforms.e.value.set(1 / chain[i].width, 1 / chain[i].height); up.uniforms.k.value = 0.9; pass(up, chain[i - 1]); }
        for (let i = 0; i < HEAT; i++) heat[i] = 1 - toY(game.lavaAt(S.cx + (i / (HEAT - 1) - 0.5) * view.W / S.z)) / view.H;
        const u = end.uniforms; u.t.value = main.texture; u.b.value = chain[0].texture; u.aspect.value = w / h; u.shimmer.value = calm() || K.q < 1 ? 0 : 1; u.flash.value = calm() ? 0 : S.flash; u.glow.value = 0.62; pass(end, null);
      },
    };
  }

  // How sharp the 3D picture is. It starts at the top. When it runs slowly it goes one step down, and back up for good if that didn't help.
  const STEPS = [{ px: 0.45e6, aa: 0, bloom: 4 }, { px: 0.95e6, aa: 0, bloom: 5 }, { px: 2.1e6, aa: 4, bloom: 6 }, { px: 4.2e6, aa: 4, bloom: 6 }];
  const pace = { last: 0, list: [], seen: 0, trial: 0, stuck: false };
  // Slow or not is decided by the middle one of all pictures of 3 seconds, so one hiccup doesn't cost you the sharp picture.
  function watch(now) {
    const ms = now - pace.last; pace.last = now; if (typeof window.LAVA_Q === 'number' || ms <= 0 || ms > 1500) return; pace.list.push(ms); pace.seen += ms; if (pace.seen < 3000 || pace.list.length < 5) return;
    const mid = pace.list.sort((a, b) => a - b)[pace.list.length >> 1]; pace.list = []; pace.seen = 0;
    const keep = () => { if (Arcade.gfx && Arcade.gfx.keep) Arcade.gfx.keep('lavaswing', K.q); };
    if (pace.trial) { if (mid > pace.trial * 0.85) { K.q++; pace.stuck = true; } else keep(); pace.trial = 0; }
    else if (mid > 21.5 && !pace.stuck && K.q > 0) { pace.trial = mid; K.q--; }
  }

  const LIFT = 150; // The camera stands this much higher than what it looks at, so you see the lava from above.
  function stage(g) {
    const { W, H } = view, k = K, { U, cam } = k, w = W / S.z, h = H / S.z; watch(performance.now());
    // Size.
    const cw = ctx.canvas.width, ch = ctx.canvas.height, st = STEPS[k.q], f = Math.min(1, Math.sqrt(st.px / (cw * ch))), gw = Math.max(2, Math.round(cw * f)), gh = Math.max(2, Math.round(ch * f));
    if (k.canvas.width !== gw || k.canvas.height !== gh) k.R.setSize(gw, gh, false); k.post.size(gw, gh, st.aa, st.bloom);
    // The camera: as far away as gives a natural view, whatever the shape of the screen.
    const far = 1.36 * Math.sqrt(w * h), n = cam.near = 60, y = -S.cy + S.shakeY / S.z, x = S.cx + S.shakeX / S.z, lift = LIFT * (view.tall ? 1.5 : 1), s = n / far; cam.far = 26000;
    cam.position.set(x, y + lift, far); cam.updateMatrixWorld(); cam.projectionMatrix.makePerspective(-w / 2 * s, w / 2 * s, (h / 2 - lift) * s, (-h / 2 - lift) * s, n, cam.far); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    U.uCam.value.copy(cam.position); U.uQ.value = k.q; U.uT.value = S.t % 3600; U.uNear.value = far * 1.02; k.far = far; k.w = w; k.h = h;
    // The light of this place, or between two.
    const m = LIGHTS.length, A = LIGHTS[S.from % m], B = LIGHTS[S.zone % m], e = ease(S.zoneK), L = k.light; k.place.a = S.from % m; k.place.b = S.zone % m; k.place.k = e;
    for (const key of Object.keys(B)) if (key !== 'name') L[key] = Array.isArray(B[key]) ? B[key].map((v, i) => lerp(A[key][i], v, e)) : lerp(A[key], B[key], e);
    U.uSunDir.value.set(...L.sunDir).normalize(); for (const [u, key] of [['uSun', 'sun'], ['uUp', 'up'], ['uDn', 'dn'], ['uRim', 'rim'], ['uFog', 'fog'], ['uFogHi', 'fogHi'], ['uHot', 'hot'], ['uMid', 'mid'], ['uSky0', 'sky0'], ['uSky1', 'sky1'], ['uSky2', 'sky2'], ['uRock', 'rock']]) U[u].value.set(...L[key]); U.uFogD.value = L.dense; U.uZone.value = lerp(S.from % m, S.zone % m, e);
    U.uHero.value.set(g.p.x, -g.p.y, 0);
    // The lava's height, for the shaders.
    const x0 = Math.floor((S.cx - LAVA_W * 0.42) / 50) * 50, step = LAVA_W / (LAVA_N - 1); for (let i = 0; i < LAVA_N; i++) k.lava[i] = -g.lavaAt(x0 + i * step); k.tex.needsUpdate = true; U.uLavaX.value.set(x0, 1 / step);
    if (k.run !== S.run) { k.run = S.run; for (const p of k.parts) if (p.reset) p.reset(g); }
    const d = Math.min(0.05, Math.max(0, S.t - (k.t || 0))); k.t = S.t; for (const p of k.parts) p.update(g, d);
    k.R.info.reset(); k.post.render(gw, gh);
    ctx.drawImage(k.canvas, 0, 0, W, H);
  }
  /* ---------- The lava ----------
     One river along x, in steps, with a fall at every step. JS lays out a row of columns at fixed places in the world (every
     18 units, closer together down a fall) and writes what is known about each into a small texture (uCols). The river and the bank
     in front are swept along those columns, so nothing swims or pops when the camera moves and the two always fit together.
     The lava flows out of a fall's foot and towards the next lip. Patterns are laid along the stream (vA.x) and move with it. */
  PARTS.lava = (k) => {
    const COLS = 470, STEP = 18, TILE = 1200, WRAP = 4800, SLOW = 26, FAST = 300; // TILE: size of the painted crust, WRAP: where the moving patterns start again.
    const BACK = -660, FRONT = 262;

    /* The crust, painted once. uCrust: r how far to the edge of the plate, g the same for small pieces, b and a their numbers.
       uSkin: rg how steep the crust is, b how high, a how wrinkled. */
    const paint = (frag) => {
      const t = new T.WebGLRenderTarget(1024, 1024, { type: T.UnsignedByteType, format: T.RGBAFormat, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: 4 }), q = quad();
      q.m.material = flat(`
        vec2 h2(vec2 p, float per) { p = floor(mod(p + .5, per)); vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
        float vn(vec2 p, float per) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i, per).x, h2(i + vec2(1, 0), per).x, f.x), mix(h2(i + vec2(0, 1), per).x, h2(i + vec2(1, 1), per).x, f.x), f.y); }
        float fbm(vec2 p, float per, int n) { float s = 0., a = .5, t = 0.; for (int i = 0; i < 7; i++) { if (i >= n) break; s += a * vn(p * per, per); t += a; a *= .5; per *= 2.; p += .137; } return s / t; }
        // The cell p is in: x how far to its edge, y its number, zw from p to its middle (in cells).
        vec4 cell(vec2 p, float per, float loose) {
          p *= per; vec2 i = floor(p), f = fract(p), mg = vec2(0.), mr = vec2(0.); float d = 9., e = 9.;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), r = g + .5 + (h2(i + g, per) - .5) * loose - f; float q = dot(r, r); if (q < d) { d = q; mg = g; mr = r; } }
          for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 g = mg + vec2(x, y), r = g + .5 + (h2(i + g, per) - .5) * loose - f, q = r - mr; if (dot(q, q) > 1e-5) e = min(e, dot(.5 * (mr + r), normalize(q))); }
          return vec4(e, h2(i + mg + 5., per).y, mr);
        }
        const float S = ${TILE}.;
        vec2 warp(vec2 u) { return (vec2(fbm(u, 6., 4), fbm(u + .37, 6., 4)) - .5) * .07 + (vec2(fbm(u + .11, 40., 3), fbm(u + .71, 40., 3)) - .5) * .011; }
        // The plates: big ones, half of them broken into smaller ones. x edge in world units, y number, zw to the middle in world units.
        vec4 plates(vec2 u) { vec4 a = cell(u, 5., .86), b = cell(u + .31, 13., .9); a.xzw *= S / 5.; b.xzw *= S / 13.; if (a.y < .5) { if (b.x < a.x) a = vec4(b.x, fract(a.y * 7. + b.y), b.zw); else a = vec4(a.x, fract(a.y * 7. + b.y), b.zw); } return a; }
        float skin(vec2 u) {
          vec2 v = u + warp(u); vec4 p = plates(v), c = cell(v + .53, 46., .9); float a = p.y * 40., wob = fbm(u, 14., 4);
          vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.zw; q.x += q.y * q.y * .007 * (fract(p.y * 9.) > .5 ? 1. : -1.) + (wob - .5) * 90.;
          float rope = 1. - pow(abs(sin(q.x * (.12 + .06 * fract(p.y * 3.7)) + fbm(u + .4, 40., 3) * 2.)), .6), kind = fract(p.y * 5.3), ropy = smoothstep(.62, .7, kind) * smoothstep(.42, .62, fbm(u + .2, 9., 3)), rubble = smoothstep(.3, .2, kind);
          vec4 d = cell(v + .29, 90., .9); return ropy * (-rope * 3.6) + rubble * (min(c.x, .2) * 17. + fract(c.y * 3.) * 4.) + (1. - rubble) * (min(d.x, .2) * 1.6 + fract(d.y * 7.) * .7) * (1. - ropy * .7) + fbm(u + .6, 22., 5) * 11. + fbm(u + .3, 8., 3) * 18. - smoothstep(9., 0., p.x) * 3.;
        }
        void main() { ${frag} }`); k.R.setRenderTarget(t); k.R.render(q.s, q.cam); k.R.setRenderTarget(null); q.m.material.dispose(); q.m.geometry.dispose(); return t.texture;
    };
    const crust = paint('vec2 v = vUv + warp(vUv); vec4 p = plates(v), c = cell(v + .17, 27., .92); gl_FragColor = vec4(p.x / 90., c.x * S / 27. / 26., p.y, c.y);');
    const skin = paint('float e = 1. / 1024., d = 2. * S * e, h = skin(vUv); vec2 s = vec2(skin(vUv + vec2(e, 0.)) - skin(vUv - vec2(e, 0.)), skin(vUv + vec2(0., e)) - skin(vUv - vec2(0., e))) / d; gl_FragColor = vec4(s * .5 + .5, clamp(h / 30., 0., 1.), 1.);');

    // What is known about each column: 0 place (x, y) and which way is up (nx, ny), 1 along the stream, along the fall, how much it falls, how hot,
    // 2 how far below the foot, how far above the lip (minus: on the fall), how high the fall is, its own number, 3 lava running over the edge (how far to its middle, how much), how much it bends with the falls, which way it flows,
    // 4 how far to the line where the river parts, and if it parts (1), meets (-1) or neither (0).
    const data = new Float32Array(COLS * 5 * 4), cols = new T.DataTexture(data, COLS, 5, T.RGBAFormat, T.FloatType);
    const U = { uCols: { value: cols }, uCrust: { value: crust }, uSkin: { value: skin }, uFlow: { value: new T.Vector4() }, uRip: { value: Array.from({ length: 5 }, () => new T.Vector4(0, 0, 99, 0)) } };

    const head = `
      uniform sampler2D uCols, uCrust, uSkin; uniform vec4 uFlow; uniform vec4 uRip[5];
      varying vec4 vA, vB; varying vec4 vD;
      // A picture seen at a slant: sharp on the better steps, one plain read on the lighter ones.
      #ifdef FRAG
      vec4 near(sampler2D t, vec2 u, vec2 a, vec2 b) { if (uQ > 2.5) return textureGrad(t, u, a, b); return textureLod(t, u, max(0., log2(max(dot(a, a), dot(b, b))) * .5 + 9.)); }
      #endif
      // Where the bank begins, at the level of the lava.
      float shore(float x) { vec4 q = textureLod(uNoise, vec2(x / 1500., .31), 0.), r = textureLod(uNoise, vec2(x / 420., .77), 0.); return 214. + (q.r - .5) * 90. + (r.g - .5) * 40.; }
      // The falls don't lie straight across: they curve, so that you look into them. How far, at this depth, and the slope of that.
      float curve(float z) { return z > 0. ? 135. * sin(min(z / 300., 1.) * 1.5708) : -185. * sin(min(-z / 420., 1.) * 1.5708) + 40. * smoothstep(-460., -640., z); }
      // The light of lava, t from 0 (cold) over .5 (orange) to 1 (the hottest).
      vec3 fire(float t) { vec3 c = uMid * .1 * smoothstep(0., .22, t); c = mix(c, uMid * 1.05, smoothstep(.16, .5, t)); c = mix(c, uHot * vec3(.42, .42, .4), smoothstep(.46, .8, t)); return mix(c, uHot * vec3(1., 1.2, 1.5), smoothstep(.78, 1.15, t)); }
      // Rock standing in a fall: over 0 where it parts the lava (1 in its middle). z across, s down from the lip, H the height of the fall.
      float rib(float z, float s, float H, float id) {
        float w = textureLod(uNoise, vec2(z / 520. + id * 7., s / 760.), 4.5).r - .5, best = -1.;
        for (int i = 0; i < 2; i++) { float f = float(i), h1 = fract(id * (71.3 + f * 37.) + f * .37), h2 = fract(id * (113.7 + f * 59.) + .6 * f), from = -90. + f * H * (.25 + .3 * h2), to = from + 130. + H * (.35 + .35 * h1), m = (s - from) / (to - from), wide = (34. + 46. * h2) * sqrt(max(0., 4. * m * (1. - m))) * (1.2 - .5 * m); best = max(best, 1. - abs(z - mix(-400., 30., f > .5 ? fract(h1 + .4) : h1) - (s - from) * .05 + w * 120.) / max(wide, 1.) - 1.2 * smoothstep(.3, 0., m) - 1.2 * smoothstep(.8, 1., m)); }
        return clamp(max(best * smoothstep(110., 260., H), smoothstep(-440. + w * 160., -540. + w * 160., z)), 0., 1.);
      }
      // vertex
      vec4 col(int i, int r) { return texelFetch(uCols, ivec2(i, r), 0); }
    `;

    /* The river and its falls. Where the falls on both sides pull the river apart (or push it together), the plates part along a hot line. */
    const zs = []; { let z = FRONT; while (z > BACK) { zs.push(z); z -= 11 + (FRONT - z) * 0.013; } zs.push(BACK); }
    const sweep = (rows, turn) => {
      const R = rows.length, g = new T.BufferGeometry(), p = new Float32Array(COLS * R * 3), ix = new Uint32Array((COLS - 1) * (R - 1) * 6); let n = 0;
      for (let i = 0; i < COLS; i++) for (let j = 0; j < R; j++) { const o = (i * R + j) * 3; p[o] = i; p[o + 1] = j; p[o + 2] = rows[j]; }
      for (let i = 0; i < COLS - 1; i++) for (let j = 0; j < R - 1; j++) { const a = i * R + j, b = a + R; if (turn) { ix[n++] = a; ix[n++] = a + 1; ix[n++] = b; ix[n++] = b; ix[n++] = a + 1; ix[n++] = b + 1; } else { ix[n++] = a; ix[n++] = b; ix[n++] = a + 1; ix[n++] = b; ix[n++] = b + 1; ix[n++] = a + 1; } }
      g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(p.length), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(COLS * R * 2), 2)); g.setIndex(new T.BufferAttribute(ix, 1));
      return { g, use(c) { g.setDrawRange(0, (c - 1) * (R - 1) * 6); } };
    };
    const river = sweep(zs);
    const riverMat = k.mat({ uniforms: U, fog: false, head: head + `
      // How far the falling lava bulges out. z across, a along the fall, s down from the lip.
      float bulge(float z, float a, float s, float H, float id) {
        float big = textureLod(uNoise, vec2(z / 560. + id * 37., (a - uFlow.y) / 2400.), 4.5).r, rope = textureLod(uNoise, vec2(z / 230. + id * 11., (a - uFlow.y) / 1600.), 5.).r, r = smoothstep(0., .5, rib(z, s, H, id));
        return (big - .5) * 60. + (rope - .5) * 50. * (1. - r) + r * (34. + 60. * (textureLod(uNoise, vec2(z / 420., s / 420.) + id, 4.5).g - .4)) + 26. * exp(-sq((s - 30.) / 46.));
      }
      float swell(vec2 p, vec4 b) {
        float h = sin(p.x / 170. + uT * .5) * 2.4 + sin(p.y / 120. - uT * .62 + p.x / 330.) * 2.6, f = max(b.x, 0.), pool = exp(-f / 130.) * step(-.5, b.x) * smoothstep(60., 260., b.z);
        h += pool * ((textureLod(uNoise, p / 330. + vec2(uT * .09, -uT * .07), 5.).r - .5) * 80. + sin(f / 17. - uT * 6.) * 3.5 * smoothstep(0., 60., f));
        return h;
      }
    `, after: `
      int i = int(pos.x + .5); vec4 c = col(i, 0); vA = col(i, 1); vB = col(i, 2); vec4 st = col(i, 3); vec3 N = vec3(c.zw, 0.); float kk = vA.z, e = 9., bend = st.z * curve(pos.z);
      w = vec4(c.x + bend, c.y, pos.z, 1.); vec4 pt = col(i, 4); vD = vec4(st.w, c.x, pt.x + bend, pt.y); vA.x += st.w * bend * (1. - kk);
      float s0 = swell(w.xz, vB), sx = swell(w.xz + vec2(e, 0.), vB + vec4(st.w * e * step(0., vB.x), 0., 0., 0.)), sz = swell(w.xz + vec2(0., e), vB), h = s0, gx = (sx - s0) / e, gz = (sz - s0) / e;
      if (kk > .001) { float b0 = bulge(pos.z, vA.y, -vB.y, vB.z, vB.w), bz = bulge(pos.z + e, vA.y, -vB.y, vB.z, vB.w); h = mix(s0, b0 - 60. * smoothstep(-14., 26., pos.z - shore(c.x)), kk); gx *= 1. - kk; gz = mix(gz, (bz - b0) / e, kk); }
      w.xyz += N * h; N.z = -N.x * st.z * (curve(pos.z + 6.) - curve(pos.z - 6.)) / 12.;
      vN = normalize(normalize(N) - vec3(c.w, -c.z, 0.) * gx - vec3(0., 0., 1.) * gz);
    `, frag: `
      vec3 W3 = vec3(vD.y, vW.yz), V = normalize(uCam - vW); float K = vA.z, heat = vA.w, foot = vB.x, lip = vB.y, dir = vD.x, along = vA.x;
      vec3 up = n, tx = normalize(vec3(n.y, -n.x, 0.));
      float part = 0.; if (abs(vD.w) > .5) { float m = vD.z + (texture2D(uNoise, vec2(vW.z / 900., .2), 2.).r - .5) * 260. + 14. * sin(vW.z / 31.); dir = vD.w * sign(m); along = abs(m) * vD.w; part = 1.1 * exp(-sq(m / (14. + 10. * sin(vW.z / 47.)))) + 1.2 * exp(-sq(m / 170.) - sq((vW.z + 60.) / 130.)); }
      float shoreZ = shore(vD.y), bank = max(smoothstep(46., 0., shoreZ - vW.z), smoothstep(60., 0., vW.z + 540.));
      // Rings from what fell in.
      float ring = 0.; for (int i = 0; i < 5; i++) { vec4 r = uRip[i]; if (r.z < 2.2) { float d = length(vec2(vW.x - r.x, vW.z)) , R = 30. + r.z * 190. * (1. - r.z * .16); ring += (exp(-sq((d - R) / (9. + r.z * 9.))) + .6 * exp(-sq((d - R * .62) / (8. + r.z * 7.))) + exp(-d * d / 3000.) * max(0., 1. - r.z)) * r.w * (1. - r.z / 2.2); } }
      vec3 flatCol = vec3(0.), fallCol = vec3(0.);

      /* ---- On the flat: plates of crust with depth, hot lava in between ---- */
      vec2 P = vec2(along - uFlow.x, vW.z + 26. * sin(vW.x / 380.) + 60.), Px = dFdx(P), Py = dFdy(P);
      vec4 g1 = texture2D(uNoise, vec2(along - uFlow.z, vW.z) / 1600.), g2 = texture2D(uNoise, vec2(along - uFlow.x, vW.z * 1.3 + 300.) / 600.);
      if (K < .97) {
        float hot = clamp((heat + part) * (.75 + .6 * g2.r) + (g1.r - .44) * 2.3 + (g2.r - .5) * .55 + bank * .3 + ring * .9, 0., 1.3);
        float W = 1. + 5. * smoothstep(-.05, .3, hot) + 95. * pow(smoothstep(.42, 1.05, hot), 1.7), Ws = 2. + 26. * smoothstep(.62, 1.15, hot), some = smoothstep(.45, .85, hot);
        float lod = max(0., log2(max(length(Px), length(Py)) * 1024. / ${TILE}.) - 1.2), deep = 17. * (1. - K), D = 0.; vec2 to = -vec2(V.x * dir, V.z) / max(V.y, .2) * deep, q = P; float sd = 0., hh = 0., t = 0., t0 = 0., h0 = 0.;
        int steps = uQ > 2.5 ? 9 : uQ > 1.5 ? 6 : 3; bool hit = false;
        #define LOOK(p) { vec4 c = textureLod(uCrust, (p) / ${TILE}., lod); sd = max(c.r * 90. - W, c.g * 26. - Ws - 30. * smoothstep(some * .75 - .02, some * .75 + .02, c.a) - 30. * step(some, .02)); }
        for (int i = 0; i <= 9; i++) { if (i > steps) break; t = float(i) / float(steps); LOOK(P + to * t) hh = smoothstep(-.5, 6.5, sd); if (hh >= 1. - t) { hit = true; break; } t0 = t; h0 = hh; }
        if (hit && t > 0.) { float a = 1. - t0 - h0, b = hh - (1. - t); t = mix(t0, t, a / max(a + b, 1e-4)); LOOK(P + to * t) hh = smoothstep(-.5, 6.5, sd); }
        q = P + to * t; vec4 cr = near(uCrust, q / ${TILE}., Px / ${TILE}., Py / ${TILE}.), sk = near(uSkin, q / ${TILE}., Px / ${TILE}., Py / ${TILE}.), fine = near(uNoise, q / 240., Px / 240., Py / 240.), fb = near(uBump, q / 240., Px / 240., Py / 240.) * 2. - 1.;
        // The open lava: bright streams, and darker skin that forms on it.
        vec4 s1 = texture2D(uNoise, vec2(along - uFlow.x - uFlow.w * .4, vW.z * 1.5 + 14. * sin(along / 60. + uT * .3)) / 480.), s2 = texture2D(uNoise, vec2(along - uFlow.x - uFlow.w * .8, vW.z * 1.7) / 240. + (s1.rg - .5) * .16);
        float skinny = smoothstep(.4, .68, s1.r * .6 + s2.r * .55 - hot * .08), T0 = .56 + .12 * smoothstep(.1, .5, hot) + .6 * (s2.r - .5) + .1 * smoothstep(.6, 1.2, hot) - .4 * skinny + .3 * smoothstep(.5, .9, s2.b) * skinny + ring * .4;
        vec3 lavaCol = fire(T0);
        // The crust.
        float top = smoothstep(.55, 1., hh); vec2 slope = (sk.rg * 2. - 1.) * 1.1 + fb.rg * .6 + fb.ba * .3 + (fract(vec2(cr.b * 13.7, cr.b * 31.1)) - .5) * .34;
        vec3 cn = normalize(up - tx * (slope.x * dir) - vec3(0., 0., 1.) * slope.y);
        if (hh < .98 && uQ > .5) { float e = 5., s = sd; vec2 gr; LOOK(q + vec2(e, 0.)) gr.x = sd - s; LOOK(q + vec2(0., e)) gr.y = sd - s; sd = s; vec3 side = normalize(vec3(-gr.x * dir, .35, -gr.y) + 1e-4); cn = normalize(mix(side, cn, top)); }
        float tone = .45 + 1.1 * fract(cr.b * 57.3); vec3 alb = mix(vec3(.02, .017, .019), uRock * .05 / dot(uRock, vec3(.33)), sk.b * .8 * tone + .2 * fine.a) * (.5 + 1. * fine.g);
        float ao = mix(.35, 1., top) * (.4 + .6 * smoothstep(.1, .5, sk.b));
        vec3 cc = shade(alb, cn, W3, .5 + .25 * fine.a, 0., ao);
        // Glow: from the crack onto its walls, thin places and fine cracks in the plates, the light of a fall close by.
        float lit = smoothstep(-.35, .25, hot); cc += (fire(.62 - .3 * hh) * (1. - hh) * .9 + uMid * .5 * exp(-max(sd, 0.) / 5.)) * (.35 + .65 * lit);
        float fis = near(uNoise, q / 320. + cr.b * 3., Px / 320., Py / 320.).b; cc += fire(.22 + .45 * fis) * smoothstep(.4, .95, fis) * smoothstep(.36, .66, hot + (cr.b - .5) * .6) * .7;
        cc += uMid * .2 * smoothstep(.4, .9, hot) * (1. - sk.b);
        cc += (alb + .01) * uHot * 1.3 * exp(-max(foot, 0.) / 240.) * smoothstep(60., 260., vB.z) * sat(.4 - cn.x * -dir * .8);
        flatCol = mix(lavaCol * (.5 + .55 * lit), cc, hit ? smoothstep(.0, .12, hh) : 0.);
        flatCol += uHot * vec3(.5, .4, .4) * ring * .35;
      }
      /* ---- Down the fall: strands of lava, dark rafts of crust on them, rock that parts them ---- */
      if (K > .03) {
        float s = -lip, z = vW.z, id = vB.w, m = vA.y - uFlow.y, down = sat(s / 420.), R = rib(z, s, vB.z, id);
        vec4 w0 = texture2D(uNoise, vec2(z / 520. + id, m / 2400.), 1.); float zz = z + (w0.r - .5) * 130. + (w0.g - .4) * 22. + R * 24.;
        vec2 u1 = vec2(zz / 400. + id * 11., m / 2400.), u2 = vec2(zz / 165. + id * 5., m / 1600.), dz = vec2(5., 0.);
        float n1 = texture2D(uNoise, u1, 2.).r, n2 = texture2D(uNoise, u2, 1.).r, n3 = texture2D(uNoise, vec2(zz / 290., m / 2400.)).a, n1b = texture2D(uNoise, u1 + dz / 400., 2.).r, n2b = texture2D(uNoise, u2 + dz / 165., 1.).r;
        // Ropes: thick and bright in the middle, a dark groove where two meet.
        float r1 = sat(abs(n1 - .5) / .17), r2 = sat(abs(n2 - .5) / .17), k1 = sqrt(r1), k2 = sqrt(r2), gz = (sqrt(sat(abs(n1b - .5) / .17)) - k1) * 1.5 + (sqrt(sat(abs(n2b - .5) / .17)) - k2) * .9;
        vec3 cn = normalize(n - vec3(0., 0., 1.) * gz * 1.6 + vec3(0., 0., (n3 - .5) * .5)); float turn = .62 + .5 * sat(dot(cn, V));
        float T0 = .07 + .3 * k1 + .24 * k2 + .5 * (n3 - .5) + .05 * down + .22 * smoothstep(.56, .75, w0.r) + .1 * exp(-max(-foot, 0.) / 50.);
        // Crust that rides on them, torn long by the fall.
        vec4 cr = texture2D(uCrust, vec2(m * .5, zz * 2.3) / ${TILE}. + id), cg = texture2D(uNoise, vec2(z / 700. + id * 3., m / 2400.));
        float W = 3. + 70. * smoothstep(.36, .66, cg.r + .12 * down - .06 * k1), sd = cr.r * 90. - W, c = smoothstep(-1., 5., sd);
        vec3 L = fire(T0) * turn, cc = shade(uRock * .3 * (.3 + n3), cn, W3, .5, 0., .9) + vec3(.012) * uHot + (fire(.5) * .8 + uMid * .3) * exp(-max(sd, 0.) / 6.) + fire(.36) * smoothstep(.4, .1, k2) * .7;
        fallCol = mix(L, cc, c);
        // The bare rock.
        vec4 rk = texture2D(uNoise, vec2(z, s) / 230. + id); float bare = smoothstep(.16, .3, R + (rk.g - .42) * .3 + (n2 - .5) * .3);
        if (bare > .0) { vec3 rn = bump(vec3(z, s, z) / 190. + id, n, 1.1, .4), rc = shade(uRock * .5 * (.3 + rk.g), rn, W3, .7, 0., .35 + .65 * rk.g) + uRock * .05 * uHot * sat(.55 - rn.y); rc += (fire(.55) * .8 + uMid * .4) * exp(-max(R - .16, 0.) * 11.); fallCol = mix(fallCol, rc, bare); }
      }
      col = air(mix(flatCol, fallCol, smoothstep(.03, .97, K)), W3);
    ` });
    k.add(river.g, riverMat);

    /* The bank in front: a rocky edge, then a dark face going down. */
    const EDGE = [[176, -34], [200, -14], [212, 2], [222, 12], [234, 19], [247, 21], [260, 18], [271, 10], [280, -2], [287, -18], [292, -38], [296, -64]], FACE = [95, 130, 170, 215, 265, 320, 385, 460, 545, 645, 760, 900, 1070, 1280, 1550, 1900, 2400];
    const bank = sweep([...EDGE.map((e) => e[0]), ...FACE.map(() => 300)], true); { const p = bank.g.attributes.normal, R = EDGE.length + FACE.length; for (let i = 0; i < p.count; i++) { const j = i % R; p.setXYZ(i, 0, j < EDGE.length ? EDGE[j][1] : -FACE[j - EDGE.length], 0); } }
    const bankMat = k.mat({ uniforms: U, fog: false, head: head + `
      // How far the rock stands out, at a place of the face.
      float rim(float x, float z) { vec2 u = vec2(x, z) / 330. + vec2(0., .4); return .3 + 1.3 * textureLod(uNoise, u, 4.).g + .7 * smoothstep(.45, .62, textureLod(uNoise, u * .8 + .3, 4.).r); }
      float crag(vec2 p) { vec4 a = textureLod(uNoise, p / vec2(1100., 1700.) + .2, 4.), b = textureLod(uNoise, p / vec2(420., 760.) + .6, 4.5); return (a.r - .5) * 190. + (b.g - .45) * 70.; }
    `, after: `
      int i = int(position.x + .5); vec4 c = col(i, 0); vA = col(i, 1); vB = col(i, 2); vec4 st = col(i, 3); float z = position.z, h = normal.y, s0 = shore(c.x);
      float way = c.x + c.y * .8, steep = h < 0. && z > 270. ? smoothstep(0., .3, vA.z) : 0., e = 14., hill = rim(way, z), slope = h > 0. ? h * (rim(way + e, z) - hill) / e : 0.;
      z = mix(z + (s0 - 214.) * smoothstep(300., 212., z), 300., steep); float up = h * (h > 0. ? hill : 1.);
      float run = st.y * smoothstep(34., 8., abs(st.x)); up -= max(up, 0.) * run * .95 + run * 3.;
      float bend = st.z * curve(z), low = max(smoothstep(10., -60., h), steep); vD = vec4(st.xy, c.x, mix(position.z, 300., steep));
      w = vec4(c.x + bend, c.y, z, 1.); w.xy += h > 0. || position.z < 230. ? c.zw * up : vec2(0., up);
      vec2 p = vec2(c.x, w.y); float d0 = crag(p), dx = crag(p + vec2(e, 0.)), dy = crag(p + vec2(0., e)); w.z += low * (d0 - 6.); vO = vec3(w.x - bend, w.yz);
      vec3 face = normalize(vec3(-(dx - d0) / e, -(dy - d0) / e, 1.)), topn = normalize(vec3(c.zw, 0.) - vec3(c.w, -c.z, 0.) * slope + vec3(0., 0., (z - 236.) / 40.)); vN = normalize(mix(topn, face, low));
    `, frag: `
      vec3 W3 = vec3(vD.z, vW.yz); float sea = lavaY(W3.x), deep = sea - vW.y;
      // Blocks of rock with cracks between them.
      float zz = vD.w - 300.; vec2 u = vec2(vO.x * 1.15 + zz * mix(.3, 1.3, vA.z), vW.y * .5 + vO.x * .12 - zz * mix(1.1, .1, vA.z)) / ${TILE}.; vec4 c = texture2D(uCrust, u), c1 = texture2D(uCrust, u + vec2(4., 0.) / ${TILE}.), c2 = texture2D(uCrust, u + vec2(0., 4.) / ${TILE}.), r = tri(vO / 260., n), f = uQ > .5 ? tri(vO / 90., n) : r.barg;
      float e = c.r * 90., small = c.g * 26. + 12. * step(fract(c.b * 91.), .5), gap = max(smoothstep(4.2, .4, e + (f.g - .4) * 4.), smoothstep(2.6, .3, small) * .8); vec2 g = vec2(c1.r - c.r, c2.r - c.r) * 40. * smoothstep(16., 8., e) + vec2(c1.g - c.g, c2.g - c.g) * 5. * smoothstep(7., 1., small), t = fract(vec2(c.b * 13.7, c.b * 31.1)) - .5;
      vec3 cn = normalize(n + vec3(t.x * .9 - g.x, t.y * .8 - g.y * .5, 0.)); // Broken ledges: every block has its own, light on top and dark underneath.
      float stair = fract(vW.y / 170. + c.b * 7. + t.x * vO.x / 260. + (f.g - .4) * .07), shelf = smoothstep(.9, .96, stair) * smoothstep(1., .985, stair), under = smoothstep(.3, 0., stair) * smoothstep(0., .02, stair);
      cn.y += (shelf * 1.6 * smoothstep(.25, .6, r.g) - under * .5) * smoothstep(0., 40., deep); cn.x += t.y * 1.1; cn = normalize(cn); if (uQ > .5) cn = bump(vO / 260., cn, 1., .2); if (uQ > 1.5) cn = bump(vO / 80., cn, .55, .4);
      float dark = 1. / (1. + max(deep, 0.) / 460.);
      vec3 alb = mix(vec3(.02, .017, .02), uRock * .6, r.g * .6 + f.g * .25 + fract(c.b * 57.) * .25);
      col = shade(alb, cn, W3, .75, 0., (.35 + .65 * r.g) * dark * (1. - gap * .9) * (1. - .55 * under));
      col += alb * (uUp * 1.7 + uSun * .14) * sat(dot(cn, vec3(-.55, .72, .42))) * (.35 + .65 * dark) * (1. - gap * .9);
      col += (alb + .01) * uHot * exp(-max(-deep, 0.) / 14.) * smoothstep(30., -5., deep) * 1.2 * smoothstep(262., 215., vW.z);
      // Some of the cracks glow.
      float zone = smoothstep(.52, .7, texture2D(uNoise, vO.xy / 1500. + .3).r + (f.r - .5) * .2) * smoothstep(10., 70., deep), beat = .75 + .25 * sin(uT * .8 + W3.x / 300.);
      float vein = smoothstep(.35, .7, texture2D(uNoise, vO.xy / 370. + .6).r + .1 * zone); col += (fire(.3 + .22 * zone) * smoothstep(3.4, .4, e) + uMid * .1 * exp(-e / 11.)) * zone * vein * beat;
      // Lava that runs over the edge.
      float x = vD.x + (texture2D(uNoise, vec2(.13, vW.y / 2100.), 3.).r - .5) * 150. * smoothstep(0., 160., deep) + (texture2D(uNoise, vec2(.4, vW.y / 500.), 2.).r - .5) * 26., wide = mix(9., 2.5, smoothstep(-10., 520., deep)) * (.75 + .5 * f.r) * (.35 + .75 * vD.y), arm = x - (30. + 50. * vD.y) * smoothstep(90. + 200. * vD.y, 420., deep) - 1., run = min(1., vD.y * 2.) * max(smoothstep(wide + 1.5, wide - 2.5, abs(x)), smoothstep(wide * .5 + 1.2, wide * .5 - 1.2, abs(arm)) * smoothstep(100., 160., deep)) * smoothstep(900., 500., deep);
      col += (alb + .01) * uHot * vD.y * exp(-abs(x) / 26.) * .5 * smoothstep(800., 100., deep) * smoothstep(-20., 20., deep);
      if (run > .01) { vec4 q = texture2D(uNoise, vec2(vW.x / 40., (vW.y + uT * 55.) / 420.)); col = mix(col, fire(.74 - .4 * smoothstep(0., 600., deep) - .35 * sq(min(abs(x), abs(arm) * 2.) / wide) + (q.r - .5) * .7), run); }
      col = air(col, W3);
    ` });
    k.add(bank.g, bankMat);

    /* Loose rock: on the bank, at the far side, islands in the river, slabs of crust that drift and go over the falls. Cut from a ball, every one in its own way. */
    const many = (geo, n) => {
      const g = new T.InstancedBufferGeometry(); g.index = geo.index; for (const a of ['position', 'normal', 'uv']) g.setAttribute(a, geo.attributes[a]);
      const at = ['iA', 'iB', 'iC'].map((name) => { const a = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(T.DynamicDrawUsage); g.setAttribute(name, a); return a; }); g.instanceCount = 0;
      return { g, n: 0, start() { this.n = 0; }, add(...v) { if (this.n >= n) return; for (let i = 0; i < 12; i++) at[i >> 2].array[this.n * 4 + (i & 3)] = v[i]; this.n++; }, end() { g.instanceCount = this.n; for (const a of at) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } } };
    };
    // iA: place and size, iB: how flat, how turned (round y, x and z), iC: number, height of the lava there, how hot, how much of the bank's dark.
    const stones = many(new T.IcosahedronGeometry(1, 2), 120);
    k.add(stones.g, k.mat({ uniforms: U, head: 'varying vec4 vK;' + head + 'attribute vec4 iA, iB, iC; vec3 h3(float n) { return fract(sin(vec3(n, n + 1.7, n + 4.1)) * vec3(43758.5, 22578.1, 19642.3)); }', vert: `
      float r = 1.; for (int i = 0; i < 11; i++) { vec3 h = h3(iC.x * 91. + float(i) * 7.3), d = normalize(h - .5 + vec3(0., i < 1 ? 2. : 0., 0.)); r = min(r, (.44 + .26 * h.x) / max(dot(position, d), 1e-3)); }
      vec3 sz = vec3(1. + .5 * fract(iC.x * 7.7), iB.x, .8 + .4 * fract(iC.x * 3.3)); pos = position * r * sz * iA.w * 1.35; vO = pos + iC.x * 400.;
      float ca = cos(iB.y), sa = sin(iB.y), cb = cos(iB.z), sb = sin(iB.z), cc = cos(iB.w), sc = sin(iB.w); pos.xz = mat2(ca, sa, -sa, ca) * pos.xz; pos.yz = mat2(cb, sb, -sb, cb) * pos.yz; pos.xy = mat2(cc, sc, -sc, cc) * pos.xy; nor = normalize(pos); pos += iA.xyz; vD = iC; vK = vec4(min(1., iA.w * iB.x / 26.), 0., 0., 0.);
    `, frag: `
      vec3 f = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(f, uCam - vW) < 0.) f = -f; n = normalize(mix(n, f, .92)); vec4 r = tri(vO / 170., n); vec3 cn = bump(vO / 170., n, .7, .3); float over = vW.y - vD.y;
      col = shade(mix(vec3(.02), uRock * .5, r.g * .8 + r.a * .2), cn, vec3(vW.x, max(vW.y, vD.y), vW.z), .7, 0., (.35 + .65 * r.g) * vD.w); col += fire(.52) * smoothstep((3. + 8. * r.r) * vK.x, 0., over) + (uRock * .1 + .004) * uHot * exp(-max(over, 0.) / 16.) * sat(1. - cn.y);
      col += (fire(.3 + .3 * r.b) * smoothstep(.45, .95, r.b) + uMid * .5) * vD.z;
    ` }));

    /* Vents: a crater of dark rock with a glowing throat. */
    const ring = [[150, -46], [122, -12], [108, 8], [97, 27], [86, 43], [76, 51], [66, 46], [58, 30], [52, 6], [47, -26], [0, -34]], crater = (() => {
      const N = 44, R = ring.length, g = new T.BufferGeometry(), p = new Float32Array(N * R * 3), ix = [], no = new Float32Array(N * R * 3), uv = new Float32Array(N * R * 2);
      for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const o = i * R + j, a = i / N * TAU; p.set([Math.cos(a) * ring[j][0], ring[j][1], Math.sin(a) * ring[j][0]], o * 3); no.set([Math.cos(a), 0.6, Math.sin(a)], o * 3); uv.set([i / N, j / (R - 1)], o * 2); if (j < R - 1) { const b = ((i + 1) % N) * R + j; ix.push(o, o + 1, b, b, o + 1, b + 1); } }
      g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(no, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(ix); return g;
    })();
    const vents = many(crater, 3);
    k.add(vents.g, k.mat({ uniforms: U, head: head + 'attribute vec4 iA, iB, iC;', vert: `
      vec2 d = normalize(position.xz + 1e-3); float R = length(position.xz), a = textureLod(uNoise, d * .16 + iC.x, 1.).g, b = textureLod(uNoise, d * .4 + iC.x + position.y / 300., 1.).r, out1 = smoothstep(56., 70., R);
      pos.y += out1 * smoothstep(-20., 40., position.y) * ((a - .45) * 60. + (b - .5) * 34.); pos.xz += d * ((a - .45) * 34. + (b - .5) * 26.) * smoothstep(20., 60., R); vD = vec4(R, position.y, iA.y, 0.); vO = pos; pos += iA.xyz;
    `, frag: `
      vec3 f = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(f, uCam - vW) < 0.) f = -f; vec4 r = tri(vO / 150., f), q = tri(vO / 60., f); n = bump(vO / 150., f, .9, .4); float in1 = smoothstep(74., 62., vD.x), over = vW.y - vD.z;
      col = shade(mix(vec3(.02), uRock * .5, r.g * .8 + q.a * .2), n, vW, .7, 0., .35 + .65 * r.g); col += fire(.62) * smoothstep(9. + 6. * r.r, 0., over) * step(74., vD.x) + (uRock * .12 + .005) * uHot * exp(-max(over, 0.) / 20.);
      col += in1 * (fire(.95 - .55 * smoothstep(0., 50., vD.y) + .3 * (q.r - .5)) * .8 + (uRock * .3) * uHot * .5); col += fire(.3 + .4 * q.b) * smoothstep(.35, .9, r.b) * smoothstep(60., 10., vD.y) * .9;
    ` }));

    /* Bubbles: a skin that swells, tears open and is gone. iA: place and size, iB: how far it is (0 to 1). */
    const bubbles = many(new T.SphereGeometry(1, 20, 9, 0, TAU, 0, Math.PI * 0.56), 14);
    k.add(bubbles.g, k.mat({ uniforms: U, side: T.DoubleSide, head: head + 'attribute vec4 iA, iB, iC;', vert: 'pos = position * iA.w; pos.y *= .86; pos += iA.xyz; vD = vec4(iB.x, iC.x, position.y, 0.); nor = position;', frag: `
      vec4 q = tri(vO * .16 + vD.y, normalize(vO)), r = tri(vO * .5 + vD.y, normalize(vO)); float t = vD.x, open = smoothstep(.72, 1., t); if (vD.z + (q.r - .5) * .7 > 1.15 - open * 1.5) discard;
      float thin = smoothstep(.25, .72, t); if (!gl_FrontFacing) col = fire(.85 - .3 * vD.z); else { col = shade(uRock * .3, bump(vO * .16 + vD.y, n, .6, .2), vW, .35, 0., 1.) * (1. - .5 * thin); col += fire(.2 + .26 * thin + .4 * q.b + (r.r - .5) * .6 + (q.r - .5) * .5 - .22 * vD.z) * (.35 + .65 * thin) + uMid * sq(1. - abs(dot(n, normalize(uCam - vW)))) * .6; }
    ` }));

    /* Soft things: drops, mist at the falls, the steam of the vents. iA: place and half the width, iB: kind (0 drop, 1 mist, 2 steam), half the height, turn, how solid, iC: number, age, how hot, 0. */
    const soft = many(new T.PlaneGeometry(2, 2), 190);
    const haze = k.add(soft.g, k.mat({ uniforms: U, transparent: true, depthWrite: false, head: 'varying vec4 vK, vS;' + head + 'attribute vec4 iA, iB, iC;', vert: `
      vK = iB; vS = vec4(iC.xyz, iA.w); vec2 v = position.xy * vec2(iA.w, iB.y); float c = cos(iB.z), s = sin(iB.z); if (iB.x < 1.5) v = mat2(c, s, -s, c) * v; pos = iA.xyz + vec3(v, 0.); nor = vec3(0., 0., 1.);
    `, frag: `
      vec2 u = vUv * 2. - 1.;
      if (vK.x < .5) { float d = length(u); a = smoothstep(1., .55, d); col = fire(vS.z + .25 * (1. - d) - .1); }
      else if (vK.x < 1.5) {
        vec2 p = u * .16 + vS.x * vec2(3.1, 7.7); vec4 q = texture2D(uNoise, p + vec2(0., -uT * .012), 1.), l = texture2D(uNoise, p + vec2(uSunDir.x, uSunDir.y) * .012 + vec2(0., -uT * .012), 1.); float d = length(u) + (q.r - .5) * 1.3;
        a = smoothstep(.95, .1, d) * vK.w; float h = max(0., vW.y - lavaY(vW.x)); col = (uUp + uDn * .4) * .55 + uSun * .16 * sat(.6 + (q.r - l.r) * 7.) + uHot * vec3(.17, .11, .09) * vS.z * exp(-h / 150.);
      } else {
        // The steam: v up the column from 0 to 1, y in world units. Billows on the outside, a fast jet in the middle, hot at the bottom.
        float v = vUv.y, y = v * vK.y * 2., t = uFlow.y * 3., x = u.x * vS.w, id = vS.x; vec4 w = texture2D(uNoise, vec2(x / 700. + id, (y - t * .8) / 1440.), 2.);
        float wide = 40. + 120. * pow(max(v, 0.), .8), xx = x + (w.r - .5) * 150. * v, e = 1. - abs(xx) / wide; vec2 p = vec2(xx / (260. + 160. * v) + id, (y - t * .8) / 720.) + (w.rg - .5) * .1, up = vec2(uSunDir.x, .6) * .022;
        vec4 q = texture2D(uNoise, p, 2.), l = texture2D(uNoise, p + up, 2.), q2 = texture2D(uNoise, p * 2., 1.5), jet = texture2D(uNoise, vec2(xx / 130. + (q.r - .5) * .3, (y - t) / 1800.), 1.);
        float d = e + .1 + (q.r - .5) * 1.5 * (.3 + .7 * v) + (q2.r - .5) * .7 * (.4 + .6 * v);
        a = smoothstep(.0, .34, d) * smoothstep(1.02, .74, v + (q.r - .5) * .5) * smoothstep(0., .02, v) * smoothstep(1., .9, v) * smoothstep(1., .86, abs(u.x)) * mix(.97, .85, v);
        float core = smoothstep(.1, .95, e + (jet.r - .5) * .8), lit = sat(.42 + (q.r - l.r) * 6. + (q2.r - .5) * .9), hotv = exp(-y / 190.);
        vec3 sky = uUp + uDn * .25; sky = mix(sky, vec3(dot(sky, vec3(.33))), .35) + .1; col = sky * (.3 + 1.1 * lit) + uSun * .2 * lit * lit + (.2 + .15 * uSky2) * core * smoothstep(.35, .7, jet.r); col *= .8 + .35 * d; col = min(col, vec3(.3, .26, .32));
        col += uHot * vec3(.2, .15, .13) * exp(-y / 330.) * (.35 + lit); col = mix(col, fire(.5 + .5 * jet.r + .12 * hotv), core * hotv * .95);
      }
      if (a < .004) discard;
    ` })); haze.renderOrder = 4;

    /* ---- Laying out the columns ---- */
    const known = new WeakMap(); // The columns of each fall, worked out once.
    const fallOf = (f) => {
      let o = known.get(f); if (o) return o;
      const H = f.y - f.y0, n = 60, len = [0], at = (u) => [f.x + f.w * u, -(f.y0 + H * ease(u))]; let p = at(0); for (let i = 1; i <= n; i++) { const q = at(i / n); len.push(len[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); p = q; }
      const L = len[n], m = Math.max(12, Math.min(58, Math.ceil(L / 12))), c = []; for (let i = 0, j = 0; i <= m; i++) { const s = L * i / m; while (j < n - 1 && len[j + 1] < s) j++; const u = (j + (s - len[j]) / (len[j + 1] - len[j])) / n, d = 6 * u * (1 - u) * H / f.w, q = at(u), nn = Math.hypot(d, 1); c.push({ x: q[0], y: q[1], nx: d / nn, ny: 1 / nn, s, k: ease(clamp((Math.abs(d) / nn - 0.2) / 0.6, 0, 1)) }); }
      o = { L, c, H: Math.abs(H), down: H > 0, seed: hash(Math.round(f.x), 3) }; known.set(f, o); return o;
    };
    let n = 0, now = null; const parts = []; // parts: the flat pieces in the picture: {a, b: the falls beside it, xa, xb: from where to where, y, dir, mid, src: see row 4}.
    // Lava runs over the edge here and there: at most once every 620 units, never at a fall.
    const spillAt = (c) => (c + 0.25 + 0.5 * hash(c, 21)) * 620, spills = (c) => hash(c, 22) < 0.52 && Math.abs(now.lavaAt(spillAt(c) - 70) - now.lavaAt(spillAt(c) + 70)) < 4;
    const put = (x, y, nx, ny, F, a, kk, heat, foot, lip, H, seed, dir, bend, mid, src) => {
      if (n >= COLS) return; let o = n * 4; data[o] = x; data[o + 1] = y; data[o + 2] = nx; data[o + 3] = ny; o += COLS * 4; data[o] = F; data[o + 1] = a; data[o + 2] = kk; data[o + 3] = heat; o += COLS * 4; data[o] = foot; data[o + 1] = lip; data[o + 2] = H; data[o + 3] = seed;
      const c = Math.floor(x / 620), dx = x - spillAt(c), on = Math.abs(dx) < 130 && spills(c) ? clamp((130 - Math.abs(dx)) / 30, 0, 1) * (0.45 + 0.75 * hash(c, 23)) : 0;
      o += COLS * 4; data[o] = dx; data[o + 1] = on; data[o + 2] = bend; data[o + 3] = dir; o += COLS * 4; data[o] = mid; data[o + 1] = src; n++;
    };
    const fallTime = (s) => { const v0 = 110, a = 300, v = Math.sqrt(v0 * v0 + 2 * a * Math.max(0, s)); return s < 0 ? s / v0 * FAST * 0.4 : (v - v0) / a * FAST; };
    // How much the river follows the curve of the falls beside it.
    const bendAt = (p, x) => { const { a, b, xa, xb } = p, D = Math.min(400, (xb - xa) / 2); return (a ? (a.down ? -1 : 1) * (1 - ease(clamp((x - xa - 20) / D, 0, 1))) : 0) + (b ? (b.down ? -1 : 1) * (1 - ease(clamp((xb - x - 20) / D, 0, 1))) : 0); };
    // A flat piece between two falls (either may be missing).
    const flatPart = (A, B, xa, xb) => {
      const a = A && fallOf(A), b = B && fallOf(B), da = a ? (a.down ? 1 : -1) : 0, db = b ? (b.down ? 1 : -1) : 0, src = da && db && da !== db ? db : 0;
      return { a, b, xa, xb, y: -(A ? A.y : B ? B.y0 : now.level), dir: da || db || -1, mid: src ? (xa + xb) / 2 : 0, src };
    };
    const layFlat = (p, x0, x1) => {
      const { a, b, xa, xb, y, mid, src } = p;
      for (let i = Math.ceil(Math.max(xa + 1, x0) / STEP); i * STEP < Math.min(xb, x1); i++) {
        const x = i * STEP, dir = src ? (x < mid ? -src : src) : p.dir, foot = Math.min(a && a.down ? x - xa : 1e4, b && !b.down ? xb - x : 1e4), lip = Math.min(a && !a.down ? x - xa : 1e4, b && b.down ? xb - x : 1e4), near = b && xb - x < x - xa ? b : a || b, H = near ? near.H : 0, big = H / (H + 160);
        put(x, y, 0, 1, dir * x, -lip * 0.4 * FAST / 110, 0, Math.max(1.25 * big * Math.exp(-foot / (180 + H * 0.5)), 0.34 * Math.exp(-lip / 90)), foot, lip, H, near ? near.seed : 0, dir, bendAt(p, x), x - mid, src);
      }
    };
    const bends = 60, stretch = (s) => bends * (1 - Math.exp(-s / bends));
    const layFall = (f, l, r) => {
      const o = fallOf(f), dir = o.down ? 1 : -1; for (const c of o.c) { const s = o.down ? c.s : o.L - c.s, up = o.L - s, high = s < o.L / 2, F = high ? (o.down ? f.x : -(f.x + f.w)) + stretch(s) : (o.down ? f.x + f.w : -f.x) - stretch(up), p = c.s < o.L / 2 ? l : r; put(c.x, c.y, c.nx, c.ny, F, fallTime(s), c.k, high ? 0.34 : 1.2 * o.H / (o.H + 160), -up, -s, o.H, o.seed, dir, -dir, c.x - p.mid, p.src); }
    };
    const lay = (g) => {
      now = g; n = 0; parts.length = 0; const half = k.w / 2 * (k.far - BACK) / k.far + 230, x0 = S.cx - half, x1 = S.cx + half, fs = g.falls; let last = null, p = flatPart(null, fs[0] || null, -1e7, fs.length ? fs[0].x : 1e7);
      for (let i = 0; i <= fs.length; i++) {
        const f = fs[i]; if (p.xb > x0 && p.xa < x1) { parts.push(p); layFlat(p, x0, x1); } if (!f) break;
        last = p; p = flatPart(f, fs[i + 1] || null, f.x + f.w, fs[i + 1] ? fs[i + 1].x : 1e7); if (f.x + f.w > x0 && f.x < x1) layFall(f, last, p);
      }
      cols.needsUpdate = true; river.use(n); bank.use(n); scatter(g, x0, x1);
    };

    // The same curve as in the shaders, and the river's own height and bend at any x.
    const curve = (z) => (z > 0 ? 135 * Math.sin(Math.min(z / 300, 1) * 1.5708) : -185 * Math.sin(Math.min(-z / 420, 1) * 1.5708) + 40 * ease(clamp((-z - 460) / 180, 0, 1)));
    const river1 = (x) => { for (const p of parts) if (x >= p.xa && x <= p.xb) return p; return null; };
    const scatter = (g, x0, x1) => {
      const t = S.t; stones.start(); vents.start(); bubbles.start(); soft.start(); const low = k.q < 2;
      // On the bank in front.
      for (let c = Math.ceil(x0 / 58); c * 58 < x1; c++) {
        const h = hash(c, 31), p = river1(c * 58); if (!p || h < 0.3) continue; const x = (c + hash(c, 32) * 0.8) * 58; if (x < p.xa + 8 || x > p.xb - 8 || (Math.abs(x - spillAt(Math.floor(x / 620))) < 46 && spills(Math.floor(x / 620)))) continue; const z = 204 + 42 * hash(c, 33), s = 9 + 24 * hash(c, 34) * hash(c, 35) + (h > 0.93 ? 12 : 0);
        stones.add(x + bendAt(p, x) * curve(z), p.y + (z < 214 ? 0 : 7) - s * 0.16, z, s, 0.75, h * 40, 0.3 * (h - 0.5), 0.5 * (hash(c, 36) - 0.5), hash(c, 37), z < 220 ? p.y : -1e6, 0, 0.8);
      }
      // At the far side, and islands.
      for (let c = Math.ceil((x0 - 60) / 96); c * 96 < x1 + 60; c++) {
        const h = hash(c, 41), x = (c + hash(c, 42) * 0.8) * 96, p = river1(x); if (!p) continue; const isle = h > 0.94 && x > p.xa + 260 && x < p.xb - 260, z = isle ? -130 - 230 * hash(c, 43) : -478 - 60 * hash(c, 43), s = isle ? 26 + 26 * hash(c, 44) : 22 + 46 * hash(c, 44); if (h < 0.25) continue;
        stones.add(x + bendAt(p, x) * curve(z), p.y - s * 0.04, z, s, 0.8, h * 50, 0.2, 0.4 * (hash(c, 45) - 0.5), hash(c, 46), p.y, 0, 1);
      }
      // The vents.
      for (const v of g.vents) { if (v.x < x0 - 200 || v.x > x1 + 200) continue; const y = -g.lavaAt(v.x), top = -(v.y - 190), h = Math.max(200, top - y); vents.add(v.x, y, 0, 1, 0, 0, 0, 0, (v.n * 0.37) % 1, 0, 0, 0); soft.add(v.x, y + 18 + h * 0.6, -52, 250, 2, h * 0.6, 0, 1, (v.n * 0.37) % 1, 0, 1, 0); }
      for (const p of parts) {
        const { a, b, xa, xb, y } = p;
        // Bubbles, mostly where it is hot.
        for (let c = Math.ceil(Math.max(x0, xa) / 170); c * 170 < Math.min(x1, xb); c++) {
          const life = 2.6 + 2 * hash(c, 51), n = Math.floor(t / life + hash(c, 52)), f = (t / life + hash(c, 52)) % 1, e = c * 7 + n * 131, x = (c + 0.15 + 0.7 * hash(e, 53)) * 170, z = 150 - 480 * hash(e, 54); if (hash(e, 55) < 0.35 || x < xa + 30 || x > xb - 30) continue;
          const s = (13 + 22 * hash(e, 56)) * Math.min(1, ease(Math.min(1, f / 0.7)) * 0.9 + 0.1 + (f > 0.72 ? 0.12 : 0)), X = x + bendAt(p, x) * curve(z); if (f < 0.93) bubbles.add(X, y - 4 - (f > 0.8 ? (f - 0.8) * 60 : 0), z, s, f / 0.93, 0, 0, 0, hash(e, 57), y, 0, 0);
          if (f > 0.72 && !low) for (let i = 0; i < 4; i++) { const u = (f - 0.72) * life, vx = (hash(e + i, 58) - 0.5) * 170, vy = 110 + 130 * hash(e + i, 59), Y = s * 0.7 + vy * u - 420 * u * u; if (Y > -4) soft.add(X + vx * u, y + Y, z, 2.6 + 3 * hash(e + i, 60), 0, 2.6 + 3 * hash(e + i, 60), 0, 1, 0, 0, 0.75, 0); }
        }
      }
      // The falls: drops and mist at the foot, crust that comes down.
      for (const f of g.falls) {
        const o = fallOf(f); if (f.x > x1 + 250 || f.x + f.w < x0 - 250 || o.H < 90) continue; const sgn = o.down ? 1 : -1, fx = o.down ? f.x + f.w : f.x, fy = -Math.max(f.y, f.y0), big = Math.min(1, o.H / 420), id = Math.round(o.seed * 9999);
        const at = (s, z) => { const c = o.c[Math.round((o.down ? s : o.L - s) / o.L * (o.c.length - 1))]; return c && [c.x - sgn * curve(z), c.y, c.nx, c.ny]; };
        for (let i = 0; i < (low ? 8 : 20); i++) { const life = 0.75 + 0.5 * hash(id + i, 61), n = Math.floor(t / life + hash(id + i, 62)), u = ((t / life + hash(id + i, 62)) % 1) * life, e = id + i * 17 + n * 97, z = 200 - 640 * hash(e, 63), vy = (130 + 240 * hash(e, 64)) * (0.5 + 0.6 * big), vx = sgn * (20 + 150 * hash(e, 65)), Y = vy * u - 400 * u * u; if (Y < -6) continue; const r = (2.4 + 5 * hash(e, 66) * hash(e, 67)) * (0.7 + 0.5 * big), sp = Math.hypot(vx, vy - 800 * u); soft.add(fx - sgn * curve(z) + vx * u, fy + Y + 6, z, r * (1 + sp / 380), 0, r, Math.atan2(vy - 800 * u, vx), 1, 0, 0, 0.62 + 0.3 * hash(e, 68), 0); }
        for (let i = 0; i < (low ? 3 : 7); i++) { const life = 3 + 1.5 * hash(id + i, 71), n = Math.floor(t / life + hash(id + i, 72)), u = (t / life + hash(id + i, 72)) % 1, e = id + i * 13 + n * 89, z = 190 - 560 * hash(e, 73), r = (50 + 90 * u + 40 * hash(e, 74)) * (0.6 + 0.6 * big); soft.add(fx - sgn * curve(z) + sgn * (20 + 90 * u), fy + 18 + u * (90 + 190 * big), z, r, 1, r * 0.85, hash(e, 75) * TAU, Math.sin(Math.PI * Math.sqrt(u)) * 0.27 * (0.5 + 0.5 * big), hash(e, 76), u, 1, 0); }
        for (let i = 0; i < 9; i++) { const T1 = Math.sqrt(2 * o.L / 260), life = T1 + 0.4 + 1.6 * hash(id + i, 81), n = Math.floor(t / life + hash(id + i, 82)), u = ((t / life + hash(id + i, 82)) % 1) * life, s = 30 * u + 130 * u * u, e = id + i * 19 + n * 83, z = 190 - 580 * hash(e, 83); if (s > o.L) continue; const c = at(s, z), r = 9 + 15 * hash(e, 84); if (c) stones.add(c[0] + c[2] * r * 0.9, c[1] + c[3] * r * 0.9, z, r, 0.45, e % 7, u * (1 + 3 * hash(e, 85)), -sgn * u * (1.2 + 2 * hash(e, 86)), hash(e, 87), -1e6, 0.35, 0.8); }
      }
      // Slabs that drift with the river, up to the lip.
      for (const p of parts) for (let lane = 0; lane < 3; lane++) {
        const { a, b, xa, xb, y, dir } = p; if (p.src) continue; const gap = 330, z = [130, -120, -330][lane], F0 = dir > 0 ? Math.max(xa, x0) : -Math.min(xb, x1), F1 = dir > 0 ? Math.min(xb, x1) : -Math.max(xa, x0);
        for (let j = Math.ceil((F0 - t * SLOW) / gap - 1); j * gap + t * SLOW < F1; j++) { const e = j * 3 + lane, F = (j + 0.8 * hash(e, 91)) * gap + t * SLOW, x = F * dir; if (hash(e, 92) < 0.66 || x < xa + 10 || x > xb - 10) continue; const foot = Math.min(a && a.down ? x - xa : 1e4, b && !b.down ? xb - x : 1e4), s = (20 + 24 * hash(e, 93)) * clamp((foot - 60) / 260, 0, 1); if (s < 4) continue; const Z = z + 60 * (hash(e, 94) - 0.5), bob = Math.sin(t * 0.9 + e); stones.add(x + bendAt(p, x) * curve(Z), y + 3 - s * 0.04 + bob * 1.6, Z, s, 0.36, hash(e, 95) * 6 + t * 0.02, 0.1 + 0.05 * bob, 0.12 * (hash(e, 96) - 0.5), hash(e, 97), y + 2, 0, 1); }
      }
      stones.end(); vents.end(); bubbles.end(); soft.end();
    };

    return {
      reset() {},
      update(g) {
        lay(g); const t = S.t; U.uFlow.value.set(t * SLOW % WRAP, t * FAST % WRAP, t * SLOW * 0.7 % WRAP, t * 60 % WRAP);
        U.uRip.value.forEach((v, i) => { const r = S.ripples[S.ripples.length - 1 - i]; if (r && Math.abs(r.y - g.lavaAt(r.x)) < 80) v.set(r.x, 0, r.t, r.k); else v.z = 99; });
      },
    };
  };
  /* ---------- The canyon ----------
     Everything solid behind the river, in three layers: near (0), middle (1) and far (2). Every place has its own scenery.
     All shapes are made once and used again on the next round of the five places: a piece of a layer is one mesh, SEG long.
     How high the lava is there is only known while you play, so every shape remembers the x it stands on (aX) and the
     graphics chip lifts it to the height of the land at that spot (uLand). A new course needs no new shapes.
     Shapes are written with a pen: pen says what they are made of, put() moves the paper, loft(), block(), stamp() draw. */
  PARTS.canyon = (k) => {
    const LONG = PLACE * M, ROUND = LONG * 5, SEG = [1250, 1875, 3750], CELL = 40, LAND = 1024, DEEPER = -1250;
    // What things are made of, see the shader.
    const ROCK = 0, CARVED = 1, ICE = 2, CRYSTAL = 3, BURNT = 4, LEAF = 5, CLOTH = 6, STREAM = 7, FIRE = 8;

    /* ----- The pen ----- */
    const MAX = 70000, pos = new Float32Array(MAX * 3), nor = new Float32Array(MAX * 3), col = new Uint8Array(MAX * 4), lit = new Uint8Array(MAX * 4), par = new Uint8Array(MAX * 4), anc = new Float32Array(MAX), idx = new Uint32Array(MAX * 6);
    let nv = 0, ni = 0, seed = 1, m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], lamps = [], halos = [];
    const rnd = (a = 1, b) => { seed = (seed * 16807) % 2147483647; const v = seed / 2147483647; return b === undefined ? v * a : a + v * (b - a); };
    const any = (l) => l[Math.floor(rnd(l.length))], mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    const pen = { c: [0.2, 0.2, 0.2], kind: 0, r: 0, cover: 0, place: 0, glow: 0, ax: 0, ao: 1 };
    // Draw with other settings for a while.
    const using = (o, fn) => { const was = { ...pen }; Object.assign(pen, o); fn(); Object.assign(pen, was); };
    // Move, turn (yaw round y, roll round z, pitch round x) and size what fn draws.
    const put = (x, y, z, o, fn) => {
      const { yaw = 0, roll = 0, pitch = 0, s = 1, sx = 1, sy = 1, sz = 1 } = o, a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(roll), d = Math.sin(roll), e = Math.cos(pitch), f = Math.sin(pitch), was = m;
      // yaw * roll * pitch * size
      const r = [a * c, -a * d * e + b * f, a * d * f + b * e, d, c * e, -c * f, -b * c, b * d * e + a * f, -b * d * f + a * e], q = [sx * s, sy * s, sz * s], n = [];
      for (let i = 0; i < 3; i++) { const [p0, p1, p2, p3] = was.slice(i * 4, i * 4 + 4); for (let j = 0; j < 3; j++) n.push((p0 * r[j] + p1 * r[3 + j] + p2 * r[6 + j]) * q[j]); n.push(p0 * x + p1 * y + p2 * z + p3); }
      m = n; fn(); m = was;
    };
    const vert = (x, y, z, ao = 1, b = 1, glow = pen.glow) => {
      const i = nv++, j = i * 3, q = i * 4, c = pen.c; if (nv >= MAX - 4) { nv = MAX - 5; } pos[j] = m[0] * x + m[1] * y + m[2] * z + m[3]; pos[j + 1] = m[4] * x + m[5] * y + m[6] * z + m[7]; pos[j + 2] = m[8] * x + m[9] * y + m[10] * z + m[11]; nor[j] = nor[j + 1] = nor[j + 2] = 0;
      col[q] = Math.sqrt(Math.min(1, c[0] * b)) * 255; col[q + 1] = Math.sqrt(Math.min(1, c[1] * b)) * 255; col[q + 2] = Math.sqrt(Math.min(1, c[2] * b)) * 255; col[q + 3] = clamp(ao * pen.ao, 0, 1) * 255;
      par[q] = pen.kind; par[q + 1] = pen.r * 255; par[q + 2] = pen.cover * 255; par[q + 3] = pen.place; lit[q] = lit[q + 1] = lit[q + 2] = 0; lit[q + 3] = clamp(glow, 0, 1) * 255; anc[i] = pen.ax; return i;
    };
    // A triangle. It is left out if the camera can never see that side of it.
    const tri = (a, b, c) => {
      const i = a * 3, j = b * 3, l = c * 3, ux = pos[j] - pos[i], uy = pos[j + 1] - pos[i + 1], uz = pos[j + 2] - pos[i + 2], vx = pos[l] - pos[i], vy = pos[l + 1] - pos[i + 1], vz = pos[l + 2] - pos[i + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; nor[i] += x; nor[j] += x; nor[l] += x; nor[i + 1] += y; nor[j + 1] += y; nor[l + 1] += y; nor[i + 2] += z; nor[j + 2] += z; nor[l + 2] += z;
      if (z + Math.abs(x) * 0.62 + Math.max(y, -y * 0.4) * 0.8 > 0 || pen.kind === LEAF || pen.kind === CLOTH) { idx[ni++] = a; idx[ni++] = b; idx[ni++] = c; }
    };
    const quad4 = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
    // A flat face with corners of its own. pts: [x, y, z, ao, brightness, glow] each, in the order against the clock.
    const face = (...pts) => { const i = pts.map((p) => vert(...p)); for (let n = 2; n < i.length; n++) tri(i[0], i[n - 1], i[n]); };
    // A skin over rings of points, from the bottom up. Each ring: a list of [x, y, z], all as long. ao, br, gl: numbers for each ring.
    // smooth: round, not cut. open: the rings are not closed. cap: close the top.
    const loft = (rings, o = {}) => {
      const n = rings[0].length, { smooth, open, cap, ao, br, gl } = o, last = open ? n - 1 : n, A = (r) => (ao ? ao[r] : 1), Q = (r) => (br ? br[r] : 1), G = (r) => (gl ? gl[r] : pen.glow);
      if (smooth) { const at = rings.map((p, r) => p.map((q) => vert(q[0], q[1], q[2], A(r), Q(r), G(r)))); for (let r = 1; r < rings.length; r++) for (let i = 0; i < last; i++) { const j = (i + 1) % n; quad4(at[r - 1][i], at[r - 1][j], at[r][j], at[r][i]); } }
      else for (let r = 1; r < rings.length; r++) for (let i = 0; i < last; i++) { const j = (i + 1) % n, a = rings[r - 1][i], b = rings[r - 1][j], c = rings[r][j], d = rings[r][i]; quad4(vert(a[0], a[1], a[2], A(r - 1), Q(r - 1), G(r - 1)), vert(b[0], b[1], b[2], A(r - 1), Q(r - 1), G(r - 1)), vert(c[0], c[1], c[2], A(r), Q(r), G(r)), vert(d[0], d[1], d[2], A(r), Q(r), G(r))); }
      if (cap) { const r = rings.length - 1; face(...rings[r].map((p) => [p[0], p[1], p[2], A(r), Q(r) * (cap === true ? 1 : cap), G(r)])); }
    };
    // Points round a middle, against the clock seen from above turned to the camera (so that a loft of them shows its outside).
    const round = (n, r, y, o = {}) => { const { x = 0, z = 0, turn = 0, f = null, sz = 1, tx = 0, tz = 0 } = o, l = []; for (let i = 0; i < n; i++) { const a = turn - i / n * TAU, q = f ? r * f[i % f.length] : r, px = Math.cos(a) * q, pz = Math.sin(a) * q * sz; l.push([x + px, y + px * tx + pz * tz, z + pz]); } return l; };
    // Soft noise in the shapes themselves.
    const vn = (x, y, z, s = 0) => { const i = Math.floor(x), j = Math.floor(y), l = Math.floor(z); let u = x - i, v = y - j, w = z - l; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w); const h = (a, b, c) => hash(i + a + (j + b) * 157 + (l + c) * 9973, s); return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v), lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w); };
    // A shape from a formula: f(x, y, z) is under 0 inside. Made once, drawn with stamp(). It takes a while, so it is made in slices.
    function* carve(f, a, b, step) {
      const n = [0, 1, 2].map((i) => Math.ceil((b[i] - a[i]) / step)), [X, Y, Z] = n, W = X + 1, L = W * (Y + 1), d = new Float32Array(L * (Z + 1)), id = new Int32Array(L * (Z + 1)).fill(-1), P = [], N = [], A = [], F = [];
      for (let z = 0; z <= Z; z++) { for (let y = 0; y <= Y; y++) for (let x = 0; x <= X; x++) d[x + y * W + z * L] = f(a[0] + x * step, a[1] + y * step, a[2] + z * step); yield; }
      const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], O = [0, 1, W, W + 1, L, L + 1, L + W, L + W + 1];
      for (let z = 0; z < Z; z++) { yield; for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) {
        const c = x + y * W + z * L; let s = 0; for (let i = 0; i < 8; i++) if (d[c + O[i]] < 0) s |= 1 << i; if (!s || s === 255) continue;
        let px = 0, py = 0, pz = 0, m = 0; for (const [i, j] of E) { if (!(s >> i & 1) === !(s >> j & 1)) continue; const u = d[c + O[i]], t = u / (u - d[c + O[j]]); px += lerp(i & 1, j & 1, t); py += lerp(i >> 1 & 1, j >> 1 & 1, t); pz += lerp(i >> 2, j >> 2, t); m++; }
        const wx = a[0] + (x + px / m) * step, wy = a[1] + (y + py / m) * step, wz = a[2] + (z + pz / m) * step, e = step * 0.5, f0 = f(wx, wy, wz); let gx = f(wx + e, wy, wz) - f0, gy = f(wx, wy + e, wz) - f0, gz = f(wx, wy, wz + e) - f0; const g = Math.hypot(gx, gy, gz) || 1; gx /= g; gy /= g; gz /= g;
        id[c] = P.length / 3; P.push(wx, wy, wz); N.push(gx, gy, gz); const h = step * 4; A.push(clamp(0.3 + 0.7 * Math.min(f(wx + gx * h, wy + gy * h, wz + gz * h) / h, 1.5 * f(wx + gx * h * 0.35, wy + gy * h * 0.35, wz + gz * h * 0.35) / (h * 0.35)), 0.12, 1));
      } }
      for (let z = 1; z < Z; z++) for (let y = 1; y < Y; y++) for (let x = 1; x < X; x++) {
        const c = x + y * W + z * L, s = d[c] < 0, q = (u, v, w, t, r) => { if (r) F.push(u, v, w, u, w, t); else F.push(u, w, v, u, t, w); };
        if (s !== d[c + 1] < 0) q(id[c - W - L], id[c - L], id[c], id[c - W], s); if (s !== d[c + W] < 0) q(id[c - 1 - L], id[c - 1], id[c], id[c - L], s); if (s !== d[c + L] < 0) q(id[c - 1 - W], id[c - W], id[c], id[c - 1], s);
      }
      return { P, N, A, F };
    }
    // ms: work on it for so long. Gives the shape, or null if it isn't ready yet.
    const sculpted = (...what) => { let work = null, shape = null; return (ms = 1e9) => { if (shape) return shape; work = work || carve(...what); const t = performance.now(); let r; do r = work.next(); while (!r.done && performance.now() - t < ms); return r.done ? (shape = r.value) : null; }; };
    const stamp = (g, br = null) => {
      const at = nv, n = g.P.length / 3, q = [0, 1, 2].map((j) => 1 / (m[j] * m[j] + m[4 + j] * m[4 + j] + m[8 + j] * m[8 + j])); if (nv + n > MAX) return;
      for (let i = 0; i < n; i++) { const x = g.P[i * 3], y = g.P[i * 3 + 1], z = g.P[i * 3 + 2], v = vert(x, y, z, g.A[i], br ? br(x, y, z) : 1) * 3, a = g.N[i * 3] * q[0], b = g.N[i * 3 + 1] * q[1], c = g.N[i * 3 + 2] * q[2]; nor[v] = m[0] * a + m[1] * b + m[2] * c; nor[v + 1] = m[4] * a + m[5] * b + m[6] * c; nor[v + 2] = m[8] * a + m[9] * b + m[10] * c; }
      for (let i = 0; i < g.F.length; i += 3) { const a = at + g.F[i], b = at + g.F[i + 1], c = at + g.F[i + 2], z = nor[a * 3 + 2] + nor[b * 3 + 2] + nor[c * 3 + 2], x = nor[a * 3] + nor[b * 3] + nor[c * 3], y = nor[a * 3 + 1] + nor[b * 3 + 1] + nor[c * 3 + 1], l = Math.hypot(x, y, z); if (z + Math.abs(x) * 0.62 + Math.max(y, -y * 0.4) * 0.8 > -l * 0.2) { idx[ni++] = a; idx[ni++] = b; idx[ni++] = c; } }
    };
    // A light in the scenery: it colours what is near it for good (painted into the shapes), and has a soft glow in the air.
    const lamp = (x, y, z, c, r, halo = 0, beat = 0) => { const p = [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]], s = Math.hypot(m[0], m[4], m[8]); lamps.push({ p, c, r: r * s }); if (halo) halos.push({ x: p[0], y: p[1], z: p[2], ax: pen.ax, s: halo * s, c, beat }); };

    /* ----- Things of several places ----- */
    // A rock: a ball cut by a few flat planes.
    const ball = (() => { const g = new T.IcosahedronGeometry(1, 2), p = g.attributes.position, P = [], key = {}, F = []; for (let i = 0; i < p.count; i++) { const q = [p.getX(i), p.getY(i), p.getZ(i)], s = q.map((v) => v.toFixed(3)).join(); if (key[s] === undefined) { key[s] = P.length; P.push(q); } F.push(key[s]); } g.dispose(); return { P, F }; })();
    const rocks = Array.from({ length: 7 }, () => { const cuts = Array.from({ length: 11 }, () => { const a = rnd(TAU), y = rnd(-1, 1), r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r, rnd(0.55, 0.85)]; }); return ball.P.map((p) => { let [x, y, z] = p; for (let t = 0; t < 2; t++) for (const [a, b, c, d] of cuts) { const h = x * a + y * b + z * c - d; if (h > 0) { x -= a * h; y -= b * h; z -= c * h; } } return [x, y, z]; }); });
    const boulder = (x, y, z, r, o = {}) => put(x, y, z, { yaw: rnd(TAU), roll: rnd(-0.4, 0.4), sx: r * rnd(0.85, 1.3), sy: r * rnd(0.6, 1), sz: r * rnd(0.8, 1.2), ...o }, () => { pen.r = rnd(); const at = any(rocks).map((p) => vert(p[0], p[1], p[2], 0.45 + 0.55 * clamp(p[1] + 0.6, 0, 1), rnd(0.9, 1.1))); for (let i = 0; i < ball.F.length; i += 3) tri(at[ball.F[i]], at[ball.F[i + 1]], at[ball.F[i + 2]]); });
    // A six-sided basalt column with its top at y, standing on the ground, broken into drums. low: from where down it can't be seen.
    const HEX = Math.PI / 6;
    const column = (x, z, r, top, low, o = {}) => {
      const { lean = 0, far = 0, turn = 0, foot = null } = o, tx = rnd(-0.12, 0.12), tz = rnd(-0.05, 0.22), at = (y, q, a, b) => round(6, q, y, { x: x + lean * (y - low) + a, z: z + b, turn: HEX + turn, tx: 0, tz: 0 }); let y = top, first = true; pen.r = rnd(); const tint = rnd(0.72, 1.25);
      const c = pen.c; pen.c = mixc(c, any(BASALT), rnd(0.55)); const end = foot === null ? low : foot, dark = (h) => clamp(0.3 + (h - low) / (r * 5), 0.3, 1), b = Math.min(7, r * 0.13);
      while (y > end + 1) {
        let d = y - (first ? rnd(0.7, 2.6) : rnd(1.6, 5.5)) * r * (far ? 2.2 : 1); if (d < end + r * 0.8) d = end; const q = first ? r * 0.97 : r * rnd(0.93, 1), a = first ? 0 : rnd(-1, 1) * r * 0.035, e = first ? 0 : rnd(-1, 1) * r * 0.035, up = at(y, q - b, a, e), mid = at(y - b, q, a, e);
        if (first) for (const l of [up, mid]) for (const p of l) p[1] += (p[0] - x) * tx + (p[2] - z) * tz;
        loft([at(d, q, a, e), mid, up], { cap: first ? 1.25 : 0, ao: [dark(d) * 0.7, dark(y), dark(y) * (first ? 1 : 0.45)], br: [0.85 * tint, tint, tint * (first ? 1.25 : 0.9)] }); y = d; first = false;
      }
      if (foot === null) loft([at(DEEPER, r * 0.97, 0, 0), at(low, r * 0.97, 0, 0)], { ao: [0.3, 0.3], br: [0.7 * tint, 0.85 * tint] });
      else face(...at(end, r * 0.96, 0, 0).reverse().map((p) => [...p, 0.5, 0.7])); // hanging: you see it from below
      pen.c = c;
    };
    const BASALT = [[0.2, 0.135, 0.13], [0.15, 0.12, 0.14], [0.26, 0.15, 0.105], [0.12, 0.1, 0.12]];
    // A bundle of columns, highest in the middle, lower in steps to the sides.
    const bundle = (cx, cz, w, d, h, r, o = {}) => {
      const dx = r * 1.76, dz = r * 1.53, nx = Math.ceil(w / dx), nz = Math.ceil(d / dz), { lean = 0, flatTop = 0.45, step = r * 1.5, base = 0 } = o, tops = {};
      for (let j = -nz; j <= nz; j++) for (let i = -nx; i <= nx; i++) { const x = i * dx + (j & 1) * dx / 2, z = j * dz, e = Math.hypot(x / (w + r * 0.4), z / (d + r * 0.4)); if (e > 1) continue; const s = e < flatTop ? 1 : 1 - Math.pow((e - flatTop) / (1 - flatTop), 1.3) * 0.82; tops[i + ',' + j] = base + Math.max(r, Math.round(h * s * (1 - 0.1 * (j / (nz || 1))) / step + rnd(-0.6, 0.6)) * step + rnd(-0.22, 0.22) * r); }
      for (const key in tops) { const [i, j] = key.split(',').map(Number), f = (j & 1) ? 1 : 0, n = [tops[(i - 1 + f) + ',' + (j + 1)], tops[(i + f) + ',' + (j + 1)]], low = n[0] && n[1] ? Math.min(n[0], n[1]) - r * 0.5 : Math.max(-60, Math.min(tops[key] - r, base - 60)); const x = cx + i * dx + (j & 1) * dx / 2; pen.ax = o.one === undefined ? x : o.one; if (tops[key] > low) column(x, cz + j * dz, r, tops[key], Math.min(low, tops[key] - r), { lean: lean + (o.fan || 0) * i / (nx || 1), far: o.far }); }
    };

    // A jagged splinter of rock, leaning, cut off at a slant.
    const shard = (x, z, r, h, low, o = {}) => {
      const n = o.n || 5 + Math.floor(rnd(2)), f = Array.from({ length: n }, () => rnd(0.72, 1.2)), { lean = 0, back = 0, sz = 0.85, tip = rnd(0.12, 0.4), turn = rnd(TAU) } = o, tint = rnd(0.75, 1.25), sl = rnd(0.5, 1.4) * (rnd() < 0.5 ? -1 : 1), at = (y, q, t = 0) => round(n, r * q, y, { x: x + lean * (y - low), z: z - back * (y - low), f, turn: turn + t, sz }); pen.r = rnd();
      const top = round(n, r * tip, h, { x: x + lean * (h - low) + rnd(-0.3, 0.3) * r, z: z - back * (h - low) - r * 0.2, f, turn, sz, tx: o.snow ? sl * 0.36 : sl * 0.8, tz: o.snow ? 0.3 : 0.5 }), a = lerp(low, h, rnd(0.35, 0.5)), b = lerp(low, h, rnd(0.68, 0.84));
      if (o.snow) { const S = (q, y) => top.map((p) => [lerp(top[0][0] * 0.5 + top[n >> 1][0] * 0.5, p[0], q), p[1] + y, lerp(top[0][2] * 0.5 + top[n >> 1][2] * 0.5, p[2], q)]); const sag = top.map(() => rnd(0.2, 1.7)), T = (q, y, k2) => S(q, y).map((p, i) => [p[0], p[1] - sag[i] * o.snow * k2, p[2]]); using({ c: [0.72, 0.83, 0.95], cover: 1 }, () => loft([T(1.0, 0, 1), T(1.06, 0, 0.55), S(1.03, o.snow * 0.18), S(0.8, o.snow * 0.5), S(0.35, o.snow * 0.78)], { smooth: true, cap: 1, ao: [0.6, 0.85, 1, 1, 1] })); }
      const deep = [], da = [], db = []; if (!o.short) for (const [y, q] of [[-1250, 1.5], [-820, 1.42], [-800, 1.24], [-430, 1.32], [-410, 1.16], [-170, 1.24], [-150, 1.12]]) { deep.push(round(n, r * q, y, { x, z, f: f.map((v) => v * rnd(0.94, 1.06)), turn, sz })); da.push(q > 1.23 ? 0.6 : 0.35); db.push((q > 1.23 ? 1 : 0.65) * tint); }
      loft([...deep, at(low, 1.12), at(a, 1.02, 0.05), at(b, rnd(0.78, 0.92), 0.1), top], { cap: 1.4, ao: [...da, 0.42, 0.8, 1, 1], br: [...db, 0.8 * tint, tint, 1.12 * tint, 1.35 * tint] });
    };
    // A jagged cliff: thin splinters, the highest in the middle, leaning outwards.
    const crag = (w, h, n = 9, o = {}) => { for (let i = 0; i < n; i++) { const u = n > 1 ? i / (n - 1) * 2 - 1 : 0, back = i & 1, q = (1 - 0.72 * Math.pow(Math.abs(u), 1.2)) * rnd(0.72, 1.08); shard(u * w, back ? -w * 0.22 : w * 0.12 + rnd(w * 0.1), w * rnd(0.17, 0.27), h * q * (back ? 1 : 0.72), -40, { lean: u * 0.16 + (o.lean || 0) + rnd(-0.05, 0.05), tip: rnd(0.08, 0.22), ...o.shard }); } };
    // A big glowing crystal along the paper's y. ao holds how far up it is, glow 1 on the edges.
    const crystal = (r, len, c, bright = 1) => using({ kind: CRYSTAL, c: c.map((v) => v * bright), r: rnd(), cover: 0 }, () => {
      const n = 6, turn = rnd(TAU), f = Array.from({ length: n }, () => rnd(0.82, 1.12)), tx = rnd(-0.3, 0.3) * r, tz = rnd(-0.3, 0.3) * r, at = [0, 0.2, rnd(0.68, 0.8), 1], R = [0.7, 1, 0.94].map((q, i) => round(n, r * q, len * at[i], { turn, f })), tip = [tx, len, tz], mid = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)];
      for (let i = 0; i < n; i++) { const j = (i + 1) % n, shade = rnd(0.55, 1.35); for (let l = 0; l < 3; l++) { const up = l < 2, a = R[l][i], b = R[l][j], c1 = up ? R[l + 1][j] : tip, d = up ? R[l + 1][i] : tip, e = 0.07, cols = [[0, 1], [e, 0], [1 - e, 0], [1, 1]].map(([t, w]) => [vert(...mid(a, b, t), at[l], shade, w), vert(...mid(d, c1, t), at[l + 1], shade, up ? w : 0.6)]); for (let t = 0; t < 3; t++) quad4(cols[t][0], cols[t + 1][0], cols[t + 1][1], cols[t][1]); } }
    });
    const CYAN = [0.05, 0.62, 0.95], VIOLET = [0.5, 0.12, 0.98], PINK = [0.95, 0.12, 0.6];
    // A bunch of crystals that grow out of one spot, lighting up the rock round it.
    const geode = (x, y, z, r, len, c, o = {}) => put(x, y, z, {}, () => {
      const { n = 7, spread = 0.75, lean = 0, dim = 1, two = null } = o; for (let i = 0; i < n; i++) { const e = i / Math.max(1, n - 1), side = i % 2 ? -1 : 1, a = lean + side * spread * Math.pow(e, 0.8) * rnd(0.75, 1.15), l = len * (1 - 0.62 * e) * rnd(0.85, 1.12), w = r * (1 - 0.5 * e) * rnd(0.85, 1.15); put(side * r * e * 0.9, -len * 0.06, -r * 0.4 + e * r * 1.5, { roll: -a, pitch: 0.12 + e * 0.35 }, () => crystal(w, l, two && i % 3 === 2 ? two : c, dim)); }
      lamp(Math.sin(lean) * len * 0.35, len * 0.42, r * 1.8, c.map((v) => v * 3.4 * dim), len * 1.9 + 160, len * 1.6 * dim);
    });
    // Layered ledges of rock, flat on top, broken at the edges, still glowing in the cracks at the foot.
    const slab = (x, z, w, d, h, o = {}) => {
      const n = o.n || 8, sh = (s) => Array.from({ length: n }, (_, i) => s[i] * rnd(0.84, 1.12)), f = Array.from({ length: n }, (_, i) => (i % 2 ? rnd(0.62, 0.95) : rnd(0.95, 1.35))), turn = rnd(TAU); let q = 1.2, ox = 0, y = -40; const steps = []; let left = h + 40; while (left > 1) { let t = rnd(24, 62) * Math.max(1, h / 130) * (steps.length ? 1 : 1.3); if (left - t < 24) t = left; steps.push(t); left -= t; }
      const deep = [], da = [], db = []; for (const e of [-1250, -900, -880, -620, -600, -330, -310, -120, -100, -40]) { const out = deep.length % 2; deep.push(round(n, w * (out ? 1.34 : 1.18) * rnd(0.97, 1.03), e, { x, z, f: sh(f), turn, sz: d / w })); da.push(out ? 0.7 : 0.35); db.push(out ? 1 : 0.6); } loft(deep, { ao: da, br: db });
      steps.forEach((t0, i) => { const y1 = y + t0, F = sh(f), t = rnd(0.6, 1.3), over = t0 > 80 ? rnd(0.96, 1.02) : rnd(0.92, 1.08), hot = o.hot === undefined ? clamp(0.95 - (y + 40) / 150, 0, 1) : o.hot, tx = rnd(-0.05, 0.05), at = (yy, k2, a = 0) => round(n, w * q * k2, yy, { x: x + ox, z, f: F, turn: turn + a, sz: d / w, tx, tz: 0.04 }); pen.r = rnd(); loft([at(y - 6, over * 0.86), at(lerp(y, y1, 0.3), over * 0.97, 0.05), at(lerp(y, y1, 0.62), over * 1.03), at(y1 - 6, over), at(y1, over * 0.955)], { cap: 1.4, ao: [0.32, 0.75, 1, 1, 1], br: [0.55 * t, 0.85 * t, 1.1 * t, t, 1.45 * t], gl: [hot, hot * 0.8, hot * 0.4, 0, 0] }); y = y1; q *= t0 > 45 ? rnd(0.78, 0.92) : rnd(0.86, 1.02); ox += rnd(-0.1, 0.1) * w; });
    };
    // A bent black thorn of rock, crooked, with sharp ribs and smaller ones at its foot.
    const thorn = (x, z, r, h, o = {}) => {
      const { bend = rnd(-0.35, 0.35), n = 7, y0 = -60 } = o, f = Array.from({ length: n }, (_, i) => (i % 2 ? rnd(0.5, 0.7) : rnd(1, 1.25))), R = [], ao = [], br = [], t = rnd(0.75, 1.15), turn = rnd(TAU), tw = rnd(-0.9, 0.9); pen.r = rnd(); let kx = 0;
      if (!o.hang) { R.push(round(n, r * 1.9, DEEPER, { x, z, f, turn })); ao.push(0.2); br.push(0.5); }
      for (const e of [0, 0.08, 0.2, 0.34, 0.48, 0.62, 0.76, 0.89, 1]) { kx += e > 0.1 && e < 1 ? rnd(-0.28, 0.28) * r * (1 - e * 0.5) : 0; const F = f.map((v) => v * rnd(0.86, 1.14)); R.push(round(n, r * Math.max(0.025, Math.pow(1 - e, 0.8) * (e < 0.05 ? 1.7 : e < 0.1 ? 1.25 : rnd(0.88, 1.1))), lerp(y0, h, e), { x: x + bend * h * e * e + kx, z: z - 0.1 * h * e * e, f: F, turn: turn + tw * e, tx: -bend * e + rnd(-0.25, 0.25) })); ao.push(0.4 + 0.6 * Math.min(1, e * 2.5)); br.push(t * (0.8 + 0.6 * e)); }
      loft(R, { ao, br }); if (r > 30 && !o.alone) for (let i = 0; i < 3; i++) thorn(x + rnd(0.8, 1.5) * r * (i % 2 ? -1 : 1), z + r * rnd(0.3, 0.8), r * rnd(0.25, 0.42), h * rnd(0.14, 0.34), { bend: rnd(0.1, 0.4) * (i % 2 ? -1 : 1), alone: 1 });
    };
    // A tube along a bent line. path: [x, y, z, radius] each.
    const tube = (path, n, o = {}) => {
      const R = path.map((p, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; let ux = dy, uy = -dx, uz = 0; const q = Math.hypot(ux, uy) || 1; if (q < 0.05) { ux = 1; uy = 0; } else { ux /= q; uy /= q; } const vx = uy * dz - uz * dy, vy = uz * dx - ux * dz, vz = ux * dy - uy * dx; return Array.from({ length: n }, (_, j) => { const t = j / n * TAU + (o.turn || 0), c = Math.cos(t) * p[3] * (o.f ? o.f[j % o.f.length] : 1), s = Math.sin(t) * p[3] * (o.f ? o.f[j % o.f.length] : 1); return [p[0] + ux * c + vx * s, p[1] + uy * c + vy * s, p[2] + uz * c + vz * s]; }); });
      loft(R, { smooth: !o.flat, ...o });
    };
    // A dead, burnt tree.
    const tree = (x, y, z, h, o = {}) => using({ kind: BURNT, c: o.c || [0.05, 0.042, 0.042], cover: 0.35 }, () => {
      pen.r = rnd(); const deep = o.deep || 4, grow = (p, d, len, r, left, bend) => {
        const N = left === deep ? 6 : 4, path = [[p[0], p[1], p[2], r]]; let q = [...p], [dx, dy, dz] = d; const gl = [left === deep ? 0.9 : 0.25 + 0.15 * left]; if (left === deep) { path[0][3] = r * 1.9; path.unshift([p[0], p[1] - 260, p[2], r * 2.1]); gl.push(0.9); }
        for (let i = 1; i <= N; i++) { dx += rnd(-0.3, 0.3) + bend * 0.12; dy += rnd(-0.12, 0.2); dz += rnd(-0.2, 0.2); const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l; const s = len / N; q = [q[0] + dx * s, q[1] + dy * s, q[2] + dz * s]; path.push([...q, r * lerp(1, left ? 0.62 : 0.12, i / N) * (left === deep && i === 1 ? 1.12 : 1)]); gl.push(clamp(0.2 + 0.16 * left - 0.1 * i / N, 0, 1));
          if (left && i > 1 && i < N && rnd() < 0.5) grow(q, [dx + rnd(0.5, 1) * (rnd() < 0.5 ? -1 : 1), dy * 0.5 + rnd(-0.1, 0.5), dz + rnd(-0.5, 0.5)], len * rnd(0.35, 0.6), r * 0.42, left - 1 > 1 ? left - 2 : 0, rnd(-1, 1)); }
        tube(path, left > 2 ? 7 : left > 0 ? 5 : 4, { gl, ao: path.map((_, i) => (left === deep && i < 2 ? 0.5 : 1)), f: left > 2 ? [1.15, 0.85, 1.05, 0.8, 1.1, 0.9, 1] : null });
        if (left) { const c = left === deep ? 3 : 2; for (let i = 0; i < c; i++) { const a = (i - (c - 1) / 2) * rnd(0.75, 1.15) * (c === 2 ? 1.2 : 0.95) + rnd(-0.2, 0.2); const t = Math.atan2(dx, dy) + a; grow(q, [Math.sin(t), Math.cos(t), dz * 0.5 + rnd(-0.4, 0.4)], len * rnd(0.6, 0.82), r * 0.6, left - 1, rnd(-1, 1)); } }
      };
      grow([x, y, z], [o.lean || rnd(-0.25, 0.25), 1, 0], h * 0.36, h * (o.r || 0.045), deep, o.lean || 0);
    });
    // A wall of ice, broken in facets, deep blue in its folds and white at the top.
    const icewall = (x, z, w, h, o = {}) => {
      const { nu = Math.round(w / 21), nv = Math.max(6, Math.round(h / 52)), deep = 46, y0 = -60, lean = 0.14 } = o, ph = rnd(100), prof = Array.from({ length: nu + 1 }, (_, i) => { const u = i / nu, e = Math.min(u, 1 - u) * 5; return y0 + (h - y0) * (0.55 + 0.45 * Math.min(1, e)) * (0.8 + 0.4 * vn(u * w / 105, ph, 0, 3)); });
      using({ kind: ICE, r: rnd() }, () => {
        const P = [], nice = (a) => a * a * (3 - 2 * a); for (let j = 0; j <= nv + 2; j++) { const l = [], t = Math.min(1, j / nv); for (let i = 0; i <= nu; i++) { const u = i / nu, up = j > nv ? j - nv : 0, xx = x - w / 2 + u * w + (j && !up ? rnd(-8, 8) : 0), top = prof[i], y = lerp(y0, top, t) + (j && j < nv ? rnd(-14, 14) : 0) + up * 9, a = vn(xx / 62, y / 260, ph), b = vn(xx / 150, y / 420, ph + 5), c = vn(xx / 27, y / 70, ph + 9), fold = nice(a) * 0.6 + b * 0.55 + (c - 0.5) * 0.28, side = Math.pow(Math.abs(u - 0.5) * 2, 5);
          l.push([xx, y, z + (fold - 0.5) * deep * 2 - (y - y0) * lean - side * 90 - up * up * 32 - (up ? 6 : 0), clamp(0.12 + fold * 0.85 + t * 0.12, 0, 1), 0.72 + 0.42 * t + (c - 0.5) * 0.3, 0.3 + 0.4 * t]); } P.push(l); }
        for (let j = 1; j < P.length; j++) for (let i = 0; i < nu; i++) { const a = P[j - 1][i], b = P[j - 1][i + 1], c = P[j][i + 1], d = P[j][i]; if ((i + j) & 1) { face(a, b, c); face(a, c, d); } else { face(a, b, d); face(b, c, d); } }
        for (let i = 0; i < nu; i++) { const a = P[0][i], b = P[0][i + 1]; face([a[0], DEEPER, a[2], 0.2, 0.4], [b[0], DEEPER, b[2], 0.2, 0.4], b, a); }
      });
    };
    // A frozen waterfall: strands of ice side by side, long ones in front.
    const frozen = (x, z, w, top, foot, o = {}) => using({ kind: ICE, c: o.c || [0.34, 0.66, 0.84], cover: 0.4 }, () => {
      const n = Math.round(w / 9), lean = o.lean === undefined ? 0.13 : o.lean; for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, mid = 1 - Math.pow(Math.abs(u - 0.5) * 2, 2), r = rnd(8, 17) * (0.7 + 0.5 * mid), len = (top - foot) * (rnd() < 0.55 + 0.4 * mid ? 1 : rnd(0.35, 0.8)), full = len > (top - foot) * 0.95, xx = x + (u - 0.5) * w + rnd(-4, 4), zz = z + rnd(-10, 10) + mid * 14, y1 = top - rnd(0, 0.14) * (top - foot) - (1 - mid) * 50, b = rnd(0.55, 1.2); pen.r = rnd();
        const R = [], ao = [], br = [], gl = []; for (const e of full ? [1, 0.93, 0.8, 0.6, 0.4, 0.2, 0.09, 0] : [1, 0.85, 0.6, 0.35, 0.15, 0]) { const q = full ? 0.8 + e * e * 0.7 + (e === 1 ? 0.5 : 0) + rnd(-0.1, 0.1) : Math.max(0.05, 1 - e * e); R.push(round(6, r * q * (e ? 1 : 0.25), y1 - len * e, { x: xx, z: zz + (e ? e < 0.16 ? -4 : 0 : -34) - (y1 - len * e - foot) * lean + rnd(-2, 2) })); ao.push(e === 0 ? 1 : 0.62 + rnd(0.3)); br.push(b * (0.8 + 0.45 * (1 - e))); gl.push(0.55 + 0.3 * rnd()); }
        loft(R, { smooth: true, ao, br, gl }); }
      for (let i = 0; i < w / 26; i++) { pen.c = [0.6, 0.82, 0.95]; blob(x + rnd(-0.55, 0.55) * w, foot + rnd(-4, 10), z + 24 + rnd(-8, 14), rnd(16, 30), rnd(12, 26), rnd(12, 20), 0.3); }
    });
    const icicles = (x0, x1, y, z, len, gap = 13) => using({ kind: ICE, c: [0.55, 0.82, 0.95], cover: 0 }, () => { for (let x = x0; x < x1; x += gap * rnd(0.6, 1.5)) { const l = len * Math.pow(rnd(), 1.8) + len * 0.18, r = 3 + l * 0.055, yy = typeof y === 'function' ? y(x) : y, zz = z + rnd(-4, 4); pen.r = rnd(); loft([0, 0.35, 0.75, 1].map((e) => round(5, r * (1 - e) + 0.4, yy + 5 - l * e, { x, z: zz })).reverse(), { smooth: true, ao: [1, 1, 0.9, 0.6], gl: [1, 0.9, 0.7, 0.5] }); } });
    // Something round and soft: snow on a ledge, moss, treetops.
    const small = (() => { const g = new T.IcosahedronGeometry(1, 1), p = g.attributes.position, P = [], key = {}, F = []; for (let i = 0; i < p.count; i++) { const q = [p.getX(i), p.getY(i), p.getZ(i)], s = q.map((v) => v.toFixed(3)).join(); if (key[s] === undefined) { key[s] = P.length; P.push(q); } F.push(key[s]); } g.dispose(); return { P, F }; })();
    const blob = (x, y, z, sx, sy, sz, wob = 0.18) => { const s = rnd(50), at = small.P.map((p) => { const w = 1 + (vn(p[0] * 1.6 + s, p[1] * 1.6, p[2] * 1.6) - 0.5) * wob * 2; return vert(x + p[0] * sx * w, y + p[1] * sy * w, z + p[2] * sz * w, 0.6 + 0.4 * clamp(p[1] + 0.7, 0, 1)); }); for (let i = 0; i < small.F.length; i += 3) tri(at[small.F[i]], at[small.F[i + 1]], at[small.F[i + 2]]); };
    const snow = (x, y, z, sx, sy, sz) => using({ c: [0.74, 0.84, 0.95], cover: 1, r: 0 }, () => blob(x, y, z, sx, sy, sz, 0.3));
    // A cut stone with worn edges. x, y, z: the middle of its foot.
    const block = (x, y, z, w, h, d, o = {}) => {
      const e = Math.min(o.edge || 5, w * 0.2, h * 0.3), t = o.t || rnd(0.8, 1.2), a = w / 2, b = d / 2, g = 1.35 * t, foot = o.ao || 0.62; pen.r = rnd(); const j = o.wob === undefined ? 1.6 : o.wob, q = () => rnd(-j, j);
      const B = (y1, i) => { const A = a - i, D = b - i, c = Math.min(e, A * 0.5); return [[x - A + c, y1, z + D], [x + A - c, y1, z + D], [x + A, y1, z + D - c], [x + A, y1, z - D], [x - A, y1, z - D], [x - A, y1, z + D - c]].map((p) => [p[0] + q() * 0.4, p[1] + (i ? q() * 0.5 : 0), p[2]]); };
      loft([B(y, 0), B(y + h * 0.3, 0), B(y + h - e, 0), B(y + h, e)], { cap: 1.25, ao: [foot * 0.8, foot + 0.3, 1, 1], br: [0.8 * t, t, t * 1.05, g * 1.1] });
    };

    // A gate of basalt: two legs and a roof from which columns hang down like organ pipes.
    const organ = (cx, cz, w, h, r) => { const dx = r * 1.76, dz = r * 1.53, n = Math.round(w / 2 / dx); for (let j = 1; j >= -1; j--) for (let i = -n - 1; i <= n + 1; i++) { const x = cx + i * dx + (j & 1) * dx / 2, u = (x - cx) / (w / 2), leg = Math.abs(u) > 0.74, top = h * (1 - 0.1 * u * u) + rnd(-0.6, 0.6) * r, arc = h * (0.72 - 0.62 * Math.pow(Math.abs(u), 2.6)); pen.ax = cx; if (Math.abs(u) > 1.12) continue; if (leg) column(x, cz + j * dz, r, top - (Math.abs(u) > 0.98 ? h * 0.2 : 0), j === 1 ? -50 : h * 0.3, {}); else column(x, cz + j * dz, r, top, arc, { foot: arc + rnd(-0.9, 1.2) * r * 1.3 }); } };

    /* ----- The temple's stones ----- */
    const wide = (v) => Math.max(v, 0), sball = (x, y, z, a, b, c) => { const q = Math.hypot(x / a, y / b, z / c); return q * (q - 1) / Math.max(1e-4, Math.hypot(x / (a * a), y / (b * b), z / (c * c))); }, sbox = (x, y, z, a, b, c, r) => { const u = Math.abs(x) - a + r, v = Math.abs(y) - b + r, w = Math.abs(z) - c + r; return Math.hypot(wide(u), wide(v), wide(w)) + Math.min(Math.max(u, v, w), 0) - r; };
    const melt = (a, b, r) => { const h = clamp(0.5 + 0.5 * (b - a) / r, 0, 1); return lerp(b, a, h) - r * h * (1 - h); }, dig = (a, b, r) => -melt(-a, b, r);
    const stick = (x, y, z, a, b, r) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], t = clamp(((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz), 0, 1); return Math.hypot(x - a[0] - ux * t, y - a[1] - uy * t, z - a[2] - uz * t) - r; };
    // The great monkey: 2 wide, looking at you, with an open mouth.
    const monkey = (px, y, z) => {
      const x = Math.abs(px), a = Math.atan2(x, y + 0.05), far = Math.hypot(x, y); if (Math.hypot(far * 0.86, z) < 0.42) return -0.2; if (Math.hypot(far, z) > 1.95) return 0.4; let d = sball(x, y - 0.12, z, 0.9, 0.92, 0.7);
      d = melt(d, sbox(x, y + 0.86, z - 0.02, 0.8, 0.24, 0.6, 0.1), 0.16);                        // neck and chest
      d = melt(d, sball(x, y + 0.08, z - 0.16, 1.1, 0.98, 0.42) + 0.05 * Math.abs(Math.sin(a * 9)) * clamp((far - 0.6) * 4, 0, 1), 0.05); // the ruff of fur
      d = melt(d, sball(x - 0.25, y - 0.2, z - 0.5, 0.36, 0.36, 0.32), 0.05);                     // the bare face, like a heart
      d = melt(d, sball(x, y + 0.38, z - 0.62, 0.6, 0.38, 0.5), 0.07);                            // muzzle
      d = melt(d, stick(x, y, z, [0, 0.37, 0.86], [0.46, 0.4, 0.66], 0.1), 0.05);                 // brow
      d = melt(d, stick(x, y, z, [0, 0.3, 0.84], [0, 0.0, 0.98], 0.055), 0.07);                   // nose
      d = melt(d, sball(x, y + 0.1, z - 1.05, 0.18, 0.1, 0.12), 0.05);
      d = dig(d, sball(x - 0.235, y - 0.175, z - 0.9, 0.15, 0.115, 0.2), 0.03);                   // eyes
      d = dig(d, sball(x - 0.08, y + 0.13, z - 1.15, 0.045, 0.04, 0.1), 0.02);                    // nostrils
      const lip = y + 0.5 - 0.22 * x * x; d = dig(d, sbox(x, lip, z - 1.0, 0.44, 0.075, 0.42, 0.06), 0.03); // mouth
      const t = Math.abs(((x + 0.055) % 0.11) - 0.055) - 0.042; if (x < 0.4) d = Math.min(d, Math.max(t, Math.abs(lip - 0.05) - 0.035, Math.abs(z - 0.9 + x * x * 0.7) - 0.05)); // teeth
      d = Math.min(d, stick(x, y, z, [0.3, -0.42, 0.93], [0.3, -0.56, 0.97], 0.045));             // fangs
      let ear = sball(x - 1.1, y - 0.2, z + 0.02, 0.27, 0.36, 0.14); ear = dig(ear, sball(x - 1.13, y - 0.2, z - 0.13, 0.16, 0.24, 0.12), 0.03); d = melt(d, ear, 0.05);
      d = Math.min(d, sbox(x - 1.14, y + 0.24, z - 0.02, 0.09, 0.13, 0.09, 0.03));                // ear rings
      let hat = sbox(x, y - 0.8, z - 0.05, 0.84 - (y - 0.8) * 0.2, 0.12, 0.7, 0.03); hat = Math.min(hat, sbox(x, y - 1.02, z, 0.68, 0.12, 0.52, 0.03), sbox(x, y - 1.26, z - 0.02, 0.44, 0.15, 0.38, 0.03), sbox(x, y - 0.96, z - 0.66, 0.15, 0.26, 0.12, 0.04), sbox(x - 0.62, y - 1.12, z + 0.02, 0.13, 0.22, 0.24, 0.04));
      hat = dig(hat, sbox(((x + 0.09) % 0.18) - 0.09, y - 0.8, z - 0.76, 0.045, 0.055, 0.05, 0.01), 0.015); d = Math.min(d, hat);
      return d > 0.12 || d < -0.12 ? d : d + (vn(px * 5, y * 5, z * 5) - 0.5) * 0.03 + (vn(px * 13, y * 13, z * 13, 2) - 0.5) * 0.012;
    };
    const theHead = sculpted(monkey, [-1.45, -1.14, -0.7], [1.45, 1.52, 1.27], 0.08);
    const EYES = [1, 0.5, 0.08], STONE = [[0.24, 0.185, 0.15], [0.19, 0.16, 0.145], [0.3, 0.215, 0.15], [0.16, 0.145, 0.14]];
    const head = (x, y, z, s, o = {}) => put(x, y, z, { s, yaw: o.yaw || 0, roll: o.roll || 0 }, () => {
      using({ kind: CARVED, c: o.c || [0.25, 0.2, 0.165], cover: 0.75, r: rnd() }, () => stamp(theHead(), (a, b, c) => (b > 0.66 ? 1.1 : c > 0.62 && Math.abs(a) < 0.62 && b < 0.5 ? 1.3 : 0.8)));
      using({ kind: FIRE, c: EYES, glow: 1, r: 0 }, () => { for (const q of [-1, 1]) blob(q * 0.235, 0.175, 0.79, 0.105, 0.09, 0.07, 0); face([-0.4, -0.62, 0.68, 1, 0.4], [0.4, -0.62, 0.68, 1, 0.4], [0.4, -0.3, 0.68, 1, 0.6], [-0.4, -0.3, 0.68, 1, 0.6]); });
      for (const q of [-1, 1]) lamp(q * 0.24, 0.17, 1.12, [2.2, 1.0, 0.16], 0.7, 0.8); lamp(0, -0.5, 1.2, [2.4, 0.9, 0.14], 0.8, 0.6);
    });
    // Leaves: a tuft of blades, a hanging vine, a bush.
    const GREENS = [[0.06, 0.15, 0.035], [0.1, 0.2, 0.04], [0.045, 0.12, 0.05], [0.16, 0.22, 0.05]];
    const tuft = (x, y, z, s, n = 9, c = null) => using({ kind: LEAF, cover: 0 }, () => { for (let i = 0; i < n; i++) { const a = (i / n - 0.5) * 2.6 + rnd(-0.15, 0.15), l = s * rnd(0.7, 1.15), w = l * 0.085, dx = Math.sin(a), dz = rnd(-0.5, 0.7), up = Math.cos(a) * 0.9 + 0.35; pen.c = c || any(GREENS); pen.r = rnd(); const p = [0, 0.4, 0.75, 1].map((e) => [x + dx * l * e, y + up * l * e - 0.55 * l * e * e, z + dz * l * e * 0.5]), wd = [0.5, 1.1, 0.8, 0.05], v = p.map((q, j) => [vert(q[0] - w * wd[j] * Math.cos(a), q[1] + w * wd[j] * Math.sin(a), q[2], 0.35 + 0.65 * j / 3, 0.6 + 0.3 * j, j / 3 * 0.35), vert(q[0] + w * wd[j] * Math.cos(a), q[1] - w * wd[j] * Math.sin(a), q[2] + w * 0.6, 0.35 + 0.65 * j / 3, 0.8 + 0.35 * j, j / 3 * 0.35)]); for (let j = 1; j < 4; j++) quad4(v[j - 1][0], v[j - 1][1], v[j][1], v[j][0]); } });
    const vine = (x, y, z, len, thick = 1) => using({ kind: LEAF, cover: 0, r: rnd() }, () => { const n = Math.max(3, Math.round(len / (9 * Math.sqrt(thick)))); let sx = 0; pen.c = [0.05, 0.08, 0.03]; const a = []; for (let i = 0; i <= n; i += 2) { const e = i / n; a.push([vert(x - 1.5 * thick, y - len * e, z, 0.8, 1, e), vert(x + 1.5 * thick, y - len * e, z, 0.8, 1, e)]); } for (let i = 1; i < a.length; i++) quad4(a[i][0], a[i][1], a[i - 1][1], a[i - 1][0]); for (let i = 1; i <= n; i++) { const e = i / n, q = (i % 2 ? 1 : -1) * (5.5 + 5 * (1 - e)) * Math.sqrt(thick) * rnd(0.7, 1.4), yy = y - len * e; pen.c = any(GREENS); face([x, yy + 5, z, 0.7, 0.8, e], [x + q * 0.6, yy + 4 * Math.sqrt(thick), z + 5, 1, 1.1, e], [x + q * 1.25, yy - 8 * Math.sqrt(thick), z + 3, 1, 1.25, e], [x + q * 0.35, yy - 4 * Math.sqrt(thick), z + 2, 0.8, 0.9, e]); } });
    const bush = (x, y, z, r, o = {}) => using({ kind: LEAF, cover: 0, r: rnd() }, () => { const n = o.n || 60, sy = o.sy || 0.75; for (let i = 0; i < n; i++) { const u = rnd(-0.55, 1), a = rnd(TAU), q = Math.sqrt(1 - u * u), nx = Math.cos(a) * q, nz = Math.abs(Math.sin(a)) * q, l = r * rnd(0.86, 1.08), px = x + nx * l, py = y + u * l * sy, pz = z + nz * l * 0.8, s = r * rnd(0.17, 0.3), t = rnd(TAU), v0 = nv, c = any(GREENS), hi = 0.55 + 0.75 * clamp(u + 0.3, 0, 1); pen.c = c; const X = Math.cos(t) * s, Y = Math.sin(t) * s; face([px - X, py - Y, pz, 0.5 + 0.5 * u, hi * 0.8, 0.15], [px + Y * 0.55, py - X * 0.55, pz + s * 0.35, 0.8, hi, 0.15], [px + X, py + Y, pz + s * 0.15, 1, hi * 1.3, 0.2], [px - Y * 0.55, py + X * 0.55, pz + s * 0.2, 0.8, hi, 0.15]); for (let v = v0; v < nv; v++) { nor[v * 3] = nx * 3e3; nor[v * 3 + 1] = (u + 0.35) * 3e3; nor[v * 3 + 2] = nz * 3e3; } } });
    // A wall of cut stones. miss: how many are gone at the top.
    const masonry = (x, y, z, w, h, d, rows, o = {}) => { const H = h / rows, W = o.len || H * 2; for (let r = 0; r < rows; r++) { const n = Math.max(1, Math.round(w / W)), s = w / n, off = (r & 1) && n > 1 ? 0.5 : 0; for (let i = 0; i < n + (off ? 1 : 0); i++) { const a = off && i === 0, b = off && i === n, cw = a || b ? s / 2 : s, cx = x - w / 2 + (a ? s / 4 : b ? w - s / 4 : (i + 0.5 - off) * s); if (o.miss && r >= rows - 2 && rnd() < o.miss * (r === rows - 1 ? 1 : 0.4)) continue; pen.c = any(STONE); block(cx, y + r * H, z + rnd(-2.5, 2.5), cw - 1.5, H - 1, d, { ao: r ? 0.72 : 0.5 }); } } };
    // A pillar with rings, a head stone, maybe broken.
    const pillar = (x, y, z, r, h, o = {}) => { pen.c = any(STONE); pen.r = rnd(); block(x, y, z, r * 3, r * 0.8, r * 3); block(x, y + r * 0.8, z, r * 2.5, r * 0.5, r * 2.5); const n = 12, y0 = y + r * 1.3, top = y + h, R = [], ao = [], br = [], add = (yy, q, a = 1, b = 1) => { R.push(round(n, r * q, yy, { x, z })); ao.push(a); br.push(b); }; const L = Math.max(2, Math.round(h / (r * 2.4))); for (let i = 0; i < L; i++) { const a = lerp(y0, top, i / L), b = lerp(y0, top, (i + 1) / L), t = rnd(0.85, 1.15), e = rnd(-0.03, 0.03); add(a, 0.93 + e, 0.5, 0.7 * t); add(a + r * 0.12, 1 + e, 0.9, t); add(b - r * 0.42, 0.97 + e, 1, t); add(b - r * 0.4, 1.07 + e, 1, t * 1.25); add(b - r * 0.16, 1.07 + e, 1, t * 1.25); add(b - r * 0.12, 0.95 + e, 0.6, t * 0.8); }
      if (o.broken) { R.push(round(n, r * 0.8, top + r * 0.3, { x, z, tx: 0.5, tz: 0.3 })); ao.push(1); br.push(1.2); loft(R, { ao, br, cap: 1.2 }); } else { loft(R, { ao, br }); block(x, top, z, r * 2.5, r * 0.5, r * 2.5); block(x, top + r * 0.5, z, r * 3.1, r * 0.8, r * 3.1); } };
    // A torch bowl with fire.
    const fire = (x, y, z, s) => { using({ kind: CARVED, c: [0.16, 0.12, 0.09], cover: 0 }, () => loft([round(8, s * 0.35, y, { x, z }), round(8, s * 0.3, y + s * 0.4, { x, z }), round(8, s * 0.9, y + s * 0.8, { x, z }), round(8, s, y + s * 1.05, { x, z }), round(8, s * 0.85, y + s * 1.1, { x, z })], { cap: 0.4, smooth: false })); using({ kind: FIRE, c: [1, 0.42, 0.07], glow: 0.9 }, () => { for (let i = 0; i < 3; i++) { pen.r = rnd(); const q = (i - 1) * s * 0.35, h = s * (i === 1 ? 2.1 : 1.35); tube([0, 0.3, 0.7, 1].map((e, j) => [x + q * (1 - e * 0.5), y + s * 1.05 + h * e, z + (i === 1 ? 0 : 5), s * [0.42, 0.46, 0.22, 0.02][j]]), 5, { gl: [0, 0.25, 0.7, 1] }); } }); lamp(x, y + s * 2, z + s, [2.6, 1.05, 0.2], s * 13, s * 6.5, 1); };
    // A stepped pyramid with stairs and a shrine on top.
    const pyramid = (x, z, w, h, steps, o = {}) => using({ kind: CARVED, cover: 0.85, ax: x }, () => {
      const y0 = o.y || -20, H = (h - y0) / steps, d = w * 0.42, small2 = o.plain; pen.c = [0.26, 0.23, 0.2]; block(x, DEEPER, z, w * 1.02, y0 - DEEPER, d, { t: 0.8 });
      for (let i = 0; i < steps; i++) { const q = 1 - i / steps * 0.72, ww = w * q, dd = d * q, y = y0 + i * H; if (small2) { pen.c = any(STONE); block(x, y, z, ww, H * 0.86, dd, { edge: 8 }); block(x, y + H * 0.86, z, ww * 1.03, H * 0.14, dd * 1.04, { t: 1.2 }); } else { masonry(x, y, z, ww, H * 0.82, dd, o.rows || 2, { len: o.len || H * 0.9 }); pen.c = any(STONE); block(x, y + H * 0.82, z, ww * 1.025, H * 0.18, dd * 1.05, { t: 1.18, edge: 3 }); } }
      const sw = w * 0.17, front = (i) => z + d * (1 - i / steps * 0.72) / 2; for (let i = 0; i < steps; i++) { const n = small2 ? 2 : 4; for (let j = 0; j < n; j++) { const e = (i + j / n), y = y0 + e * H; pen.c = any(STONE); block(x, y0 - 5, front(e) + d * 0.72 / steps * 0.5, sw, y - y0 + H / n + 5, d * 0.72 / steps, { t: 1.1 - 0.0 * j, wob: 0.6, ao: 0.8, edge: 3 }); } for (const q of [-1, 1]) { pen.c = any(STONE); block(x + q * sw * 0.62, y0 + i * H, front(i) + d * 0.36 / steps, sw * 0.2, H * 1.22, d * 0.9 / steps, { t: 1.1 }); } }
      const tw = w * 0.24, ty = h; pen.c = any(STONE); for (const q of [-1, 1]) block(x + q * tw * 0.38, ty, z, tw * 0.26, H * 1.15, d * 0.2, {}); block(x, ty, z - d * 0.04, tw * 0.5, H * 1.15, d * 0.1, { t: 0.5 }); block(x, ty + H * 1.15, z, tw * 1.2, H * 0.3, d * 0.27, { t: 1.2 }); block(x, ty + H * 1.45, z, tw * 0.85, H * 0.36, d * 0.22, {}); block(x, ty + H * 1.81, z, tw * 0.4, H * 0.5, d * 0.14, { t: 1.15 });
      using({ kind: FIRE, c: EYES, glow: 0.8 }, () => face([x - tw * 0.24, ty, z + d * 0.02, 1, 0.9], [x + tw * 0.24, ty, z + d * 0.02, 1, 0.9], [x + tw * 0.24, ty + H * 1.1, z + d * 0.02, 1, 0.35], [x - tw * 0.24, ty + H * 1.1, z + d * 0.02, 1, 0.35])); lamp(x, ty + H * 0.5, z + d * 0.16, [2.4, 1, 0.2], w * 0.4, w * 0.4);
    });
    // An arch of wedge stones. broken: from this part of the way on the stones are gone.
    const arch = (x, y, z, r, o = {}) => { const { n = 11, thick = r * 0.34, d = r * 0.55, broken = 1, legs = r * 0.9 } = o; using({ kind: CARVED, cover: 0.8, ax: x }, () => { for (const q of [-1, 1]) { const rows = Math.max(2, Math.round(legs / (thick * 0.9))); if (q > 0 && broken < 0.8) { for (let i = 0; i < Math.ceil(rows * 0.5); i++) { pen.c = any(STONE); block(x + q * (r + thick / 2), y + i * legs / rows, z, thick * 1.12, legs / rows - 1.5, d * 1.05); } continue; } for (let i = 0; i < rows; i++) { pen.c = any(STONE); block(x + q * (r + thick / 2), y + i * legs / rows, z, thick * (i ? 1.05 : 1.4), legs / rows - 1.5, d * (i ? 1.02 : 1.3)); } } for (let i = 0; i < n; i++) { const e = (i + 0.5) / n; if (e > broken) break; const a = Math.PI * (1 - e); pen.c = any(STONE); put(x + Math.cos(a) * (r + thick * 0.0), y + legs + Math.sin(a) * r, z + rnd(-2, 2), { roll: a - Math.PI / 2 }, () => block(0, 0, 0, Math.PI * (r + thick * 0.35) / n * 0.97, thick * (i === (n >> 1) ? 1.35 : rnd(0.96, 1.05)), d, { ao: 0.75 })); } }); };
    // A long cloth that waves.
    const banner = (x, y, z, w, h, c) => using({ kind: CLOTH, cover: 0, r: rnd() }, () => { const N = 10, J = 6, bar = [0.42, 0.24, 0.05], SIGN = { 3: [2, 3], 4: [1, 4], 5: [1, 4], 6: [2, 3] }; for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N, cut = i === N - 1 ? h / N * 0.8 : 0; for (let j = 0; j < J; j++) { const u = j / J - 0.5, v = (j + 1) / J - 0.5; pen.c = i === 1 || i === N - 2 || (SIGN[i] && SIGN[i].includes(j)) ? bar : c; const zz = (q) => z + Math.cos(q * 9) * w * 0.05; face([x + u * w, y - h * b + cut * (0.5 - Math.abs(u)) * 2, zz(u), 0.9, 1, b], [x + v * w, y - h * b + cut * (0.5 - Math.abs(v)) * 2, zz(v), 0.9, 1, b], [x + v * w, y - h * a, zz(v), 1, 1.1, a], [x + u * w, y - h * a, zz(u), 1, 1.1, a]); } } using({ kind: CARVED, c: [0.2, 0.12, 0.06] }, () => block(x, y - 2, z - 3, w * 1.25, 7, 7)); });

    /* ----- The places, near ----- */
    // How high the wall is along the way: [middle, half width, height] of each part of it.
    const RISE = [
      [[180, 330, 250], [900, 200, 330], [1480, 300, 90], [2120, 360, 270], [2850, 260, 360], [3450, 340, 170]],
      [[250, 330, 260], [980, 280, 430], [1600, 260, 80], [2250, 330, 330], [2950, 300, 480], [3500, 300, 140]],
      [[200, 300, 170], [880, 260, 240], [1500, 340, 90], [2200, 300, 260], [2900, 340, 180], [3450, 260, 110]],
      [[260, 340, 300], [1000, 300, 420], [1650, 260, 70], [2250, 320, 260], [2920, 320, 470], [3480, 260, 120]],
      [[300, 360, 200], [1050, 300, 150], [1650, 260, 90], [2250, 380, 240], [2950, 300, 130], [3480, 260, 190]],
    ];
    const lift = (p, x, floor) => { let h = floor; for (const [c, w, t] of RISE[p]) { const e = Math.abs(x - c) / w; if (e < 1) h = Math.max(h, floor + (t - floor) * (e < 0.55 ? 1 : ease((1 - e) / 0.45))); } return h; };
    const STRAW = [[0.42, 0.23, 0.06], [0.5, 0.3, 0.08], [0.3, 0.15, 0.05]];
    const SLATE = [0.075, 0.075, 0.13], CHAR = [0.055, 0.048, 0.05], DARKROCK = [0.085, 0.1, 0.135], MOSSY = [0.13, 0.11, 0.1];

    const near = [
      // Sunset canyon: walls, towers and organ pipes of basalt.
      { pen: { c: [0.17, 0.125, 0.125], cover: 0.8 }, fill(x0, x1, own) {
        const r = 44, dx = r * 1.76, dz = r * 1.53;
        for (let i = Math.floor(x0 / dx); i * dx < x1; i++) for (let j = 5; j >= 0; j--) { const x = i * dx + (j & 1) * dx / 2; if (x < x0 || x >= x1 || !own(x, j)) continue;
          const top = (a, l) => { const t = lift(0, (a * dx) % LONG, 46), k = 0.3 + 0.7 * Math.min(1, (l + 0.6) / 4.6), q = hash(Math.floor(a / 3), l + 40); return Math.max(8, Math.round((t * k * (0.82 + 0.36 * q) + 44 * (hash(a, l) - 0.5)) / 26) * 26 + 10 * hash(a, l + 9)); };
          const f = j & 1, h = top(i, j), low = j ? Math.min(top(i - 1 + f, j - 1), top(i + f, j - 1)) - 24 : -50; pen.ax = x; column(x, -535 - j * dz, r, h, Math.min(low, h - 40)); if (hash(i, j + 80) < 0.2) tuft(x + rnd(-15, 15), h, -530 - j * dz + rnd(5, 25), rnd(26, 48), 8, any(STRAW)); else if (j < 3 && hash(i, j + 81) < 0.16) boulder(x, h + 9, -520 - j * dz, rnd(12, 24)); }
        },
        big: [
          [905, () => { bundle(905, -700, 150, 110, 820, 31, { fan: 0.02 }); bundle(1050, -650, 90, 70, 430, 24); bundle(770, -650, 80, 60, 360, 27); }],
          [180, () => { bundle(120, -720, 170, 90, 470, 36); }],
          [1480, () => { organ(1480, -690, 400, 520, 30); }],
          [2130, () => { bundle(2050, -720, 170, 90, 520, 30, { lean: -0.05 }); bundle(2230, -670, 80, 60, 300, 24, { lean: 0.09 }); }],
          [2860, () => { bundle(2820, -720, 140, 100, 930, 34, {}); bundle(2990, -660, 100, 70, 560, 26); bundle(2700, -650, 60, 50, 420, 22); }],
          [3420, () => { bundle(3420, -700, 160, 80, 330, 28); }],
        ] },
      // Moonlit crystals: jagged dark cliffs, great glowing crystals.
      { pen: { c: SLATE, cover: 0.55 }, fill(x0, x1, own) {
          for (let i = Math.floor(x0 / 62); i * 62 < x1; i++) for (let j = 3; j >= 0; j--) { const x = i * 62 + (j & 1) * 31; if (x < x0 || x >= x1 || !own(x, j)) continue; const t = lift(1, x % LONG, 50), lean = (hash(Math.floor(i / 5), 3) - 0.5) * 0.7, h = t * (0.35 + 0.22 * j) * (0.6 + 0.8 * hash(i, j)); pen.ax = x; pen.c = mixc(SLATE, any([[0.05, 0.05, 0.11], [0.11, 0.09, 0.17], [0.07, 0.1, 0.16]]), 0.6); shard(x, -530 - j * 80 + rnd(-14, 14), rnd(38, 60), Math.max(24, h), -30, { lean, back: 0.05 }); }
        },
        big: [
          [330, () => { for (const [x, z, r, h, l] of [[250, -770, 74, 640, 0.1], [330, -760, 60, 520, 0.16], [180, -750, 60, 430, -0.06], [400, -720, 56, 360, 0.22], [120, -710, 52, 280, -0.2]]) { pen.ax = x; shard(x, z, r, h, -40, { lean: l, tip: 0.16 }); } pen.ax = 330; geode(300, 190, -600, 40, 330, CYAN, { lean: 0.12 }); geode(470, 60, -560, 18, 120, CYAN, { n: 5 }); geode(110, 90, -570, 16, 110, VIOLET, { n: 5 }); }],
          [1010, () => { for (const [x, z, r, h, l] of [[970, -780, 84, 900, -0.08], [1060, -770, 66, 700, 0.06], [890, -760, 64, 620, -0.18], [1130, -740, 58, 500, 0.18], [1010, -710, 56, 420, 0.02], [830, -710, 50, 340, -0.26]]) { pen.ax = x; shard(x, z, r, h, -40, { lean: l, tip: 0.14 }); } pen.ax = 1000; geode(1130, 210, -610, 38, 300, VIOLET, { lean: 0.35, two: PINK }); geode(870, 330, -640, 26, 210, VIOLET, { lean: -0.45 }); geode(1000, 40, -545, 20, 130, CYAN, { n: 6 }); }],
          [1620, () => { pen.ax = 1620; geode(1620, 6, -580, 26, 170, CYAN, { n: 9, spread: 1.05 }); geode(1790, 0, -555, 14, 90, VIOLET, { n: 5 }); }],
          [2260, () => { for (const [x, z, r, h, l] of [[2160, -770, 66, 480, -0.15], [2240, -780, 60, 600, -0.04], [2330, -760, 76, 700, 0.08], [2410, -740, 54, 430, 0.2]]) { pen.ax = x; shard(x, z, r, h, -40, { lean: l }); } pen.ax = 2260; geode(2230, 150, -600, 50, 430, CYAN, { lean: -0.2, n: 9, two: VIOLET }); geode(2430, 80, -560, 18, 130, VIOLET, { n: 5 }); }],
          [2960, () => { for (const [x, z, r, h, l] of [[2900, -780, 78, 760, 0.02], [2990, -790, 80, 960, 0.05], [3070, -760, 66, 640, 0.14], [2820, -740, 60, 500, -0.12], [3140, -720, 50, 360, 0.24], [2760, -710, 46, 300, -0.22]]) { pen.ax = x; shard(x, z, r, h, -40, { lean: l, tip: 0.12 }); } pen.ax = 2960; geode(2870, 260, -620, 34, 280, VIOLET, { lean: -0.3, two: CYAN }); geode(3090, 170, -600, 28, 220, CYAN, { lean: 0.4 }); geode(2980, 30, -545, 16, 110, PINK, { n: 5 }); }],
          [3480, () => { pen.ax = 3480; geode(3480, 40, -590, 22, 150, VIOLET, { n: 7 }); }],
        ] },
      // Ash storm: burnt trees, thorns of black rock, ledges under ash.
      { pen: { c: CHAR, cover: 0.95 }, fill(x0, x1, own) {
          for (let i = Math.floor(x0 / 150); i * 150 < x1; i++) for (let j = 2; j >= 0; j--) { const x = i * 150 + (j & 1) * 75 + 30 * hash(i, j + 5); if (x < x0 || x >= x1 || !own(x, j)) continue; const t = lift(2, x % LONG, 44); pen.ax = x; pen.c = mixc(CHAR, [0.1, 0.075, 0.07], rnd()); slab(x, -560 - j * 95, rnd(80, 130), rnd(50, 75), Math.max(14, t * (0.35 + 0.3 * j) * rnd(0.7, 1.15)));
            if (rnd() < 0.55) { const r = rnd(13, 24); thorn(x + rnd(-60, 60), -535 - j * 90, r, rnd(5, 9) * r * 0.9 + t * 0.35 * j); } pen.c = mixc(CHAR, [0.09, 0.07, 0.065], rnd()); for (let b = 0; b < 3; b++) if (rnd() < 0.6) shard(x + rnd(-80, 80), -528 - j * 88 + rnd(-20, 20), rnd(15, 34), rnd(30, 70) + t * 0.4 * j, -30, { lean: rnd(-0.3, 0.3), tip: rnd(0.1, 0.4) }); if (rnd() < 0.22) tree(x + rnd(-50, 50), 20 + t * 0.2 * j, -540 - j * 90, rnd(110, 190), { deep: 2, r: 0.04 }); }
        },
        big: [
          [230, () => { pen.ax = 230; for (const [x, z, r, h, b] of [[160, -740, 62, 620, -0.18], [250, -700, 44, 430, 0.2], [90, -690, 34, 300, -0.3]]) thorn(x, z, r, h, { bend: b }); }],
          [620, () => { pen.ax = 620; tree(620, 40, -590, 560, { lean: 0.2 }); }],
          [900, () => { pen.ax = 900; slab(900, -740, 190, 90, 330); slab(980, -670, 120, 60, 210); tree(860, 325, -730, 430, { lean: -0.25 }); thorn(1080, -640, 40, 380, { bend: 0.3 }); }],
          [1560, () => { pen.ax = 1560; tree(1560, 20, -600, 400, { lean: -0.35, deep: 3 }); }],
          [2210, () => { pen.ax = 2210; for (const [x, z, r, h, b] of [[2130, -760, 84, 880, 0.16], [2270, -720, 56, 560, 0.3], [2020, -700, 48, 440, -0.25], [2180, -650, 34, 270, -0.2]]) thorn(x, z, r, h, { bend: b }); }],
          [2700, () => { pen.ax = 2700; tree(2720, 90, -600, 640, { lean: 0.12, r: 0.052 }); }],
          [3000, () => { pen.ax = 3000; slab(3020, -720, 170, 80, 230); thorn(3150, -660, 36, 320, { bend: 0.25 }); }],
          [3420, () => { pen.ax = 3420; tree(3420, 20, -620, 460, { lean: 0.35 }); }],
        ] },
      // Frozen fire: glaciers and frozen falls over dark rock.
      { pen: { c: DARKROCK, cover: 1 }, fill(x0, x1, own) {
          for (let i = Math.floor(x0 / 84); i * 84 < x1; i++) for (let j = 2; j >= 0; j--) { const x = i * 84 + (j & 1) * 42; if (x < x0 || x >= x1 || !own(x, j)) continue; const t = lift(3, x % LONG, 46), h = Math.max(18, t * (0.3 + 0.18 * j) * (0.6 + 0.8 * hash(i, j + 3))), z = -540 - j * 74 + rnd(-12, 12), r = rnd(46, 66); pen.ax = x; pen.c = mixc(DARKROCK, [0.12, 0.12, 0.14], rnd()); shard(x, z, r, h, -30, { lean: rnd(-0.16, 0.16), tip: rnd(0.5, 0.92), snow: rnd(12, 24) }); if (h > 110 && rnd() < 0.5) icicles(x - r * 0.5, x + r * 0.5, h - 8, z + r * 0.55, h * 0.3, 10); }
        },
        big: [
          [270, () => { pen.c = [0.2, 0.5, 0.72]; icewall(260, -710, 540, 460); frozen(330, -640, 90, 330, 60); }],
          [1010, () => { pen.c = [0.18, 0.47, 0.7]; icewall(1010, -760, 460, 830); frozen(1050, -660, 150, 610, 70); pen.c = DARKROCK; shard(820, -690, 90, 420, -30, { tip: 0.6, snow: 24 }); }],
          [1660, () => { for (let i = 0; i < 6; i++) using({ kind: ICE, c: [0.3, 0.66, 0.86], cover: 0.3, glow: 0.7 }, () => shard(1530 + i * 50, -600 + rnd(-20, 20), rnd(18, 34), rnd(80, 230), -20, { lean: rnd(-0.35, 0.35), tip: 0.05 })); }],
          [2240, () => { pen.c = [0.2, 0.5, 0.73]; icewall(2240, -720, 560, 430); frozen(2120, -655, 110, 330, 50); frozen(2350, -650, 70, 260, 60); }],
          [2920, () => { pen.c = [0.17, 0.46, 0.7]; icewall(2920, -770, 520, 960); frozen(2860, -655, 170, 700, 80); pen.c = DARKROCK; shard(3100, -700, 100, 520, -30, { tip: 0.6, snow: 26 }); }],
        ] },
      // Sky temple: ruins in the green.
      { pen: { c: MOSSY, cover: 0.95 }, fill(x0, x1, own) {
          for (let i = Math.floor(x0 / 110); i * 110 < x1; i++) for (let j = 2; j >= 0; j--) { const x = i * 110 + (j & 1) * 55; if (x < x0 || x >= x1 || !own(x, j)) continue; const t = lift(4, x % LONG, 40), h = Math.max(16, t * (0.4 + 0.3 * j) * (0.7 + 0.6 * hash(i, j + 3))); pen.ax = x; if (hash(i, j + 60) < 0.45) using({ kind: CARVED }, () => { pen.c = [0.2, 0.18, 0.16]; block(x, DEEPER, -545 - j * 84, 116, h - 44 - DEEPER, 80, { t: 0.9 }); masonry(x, h - 44, -545 - j * 84, 116, 44, 80, 1, { len: 58 }); }); else { pen.c = mixc(MOSSY, [0.15, 0.14, 0.13], rnd()); shard(x, -545 - j * 84, rnd(62, 80), h, -30, { tip: rnd(0.65, 0.85), lean: rnd(-0.05, 0.05) }); } if (rnd() < 0.5) bush(x + rnd(-40, 40), h + 4, -530 - j * 84, rnd(22, 42), { n: 40 }); else if (rnd() < 0.6) tuft(x + rnd(-40, 40), h, -520 - j * 84, rnd(40, 70)); }
        },
        big: [
          [330, () => { pyramid(330, -760, 620, 440, 5); for (const [x, y, z, l] of [[90, 100, -640, 110], [150, 190, -655, 120], [205, 275, -668, 80], [455, 275, -668, 95], [520, 190, -655, 140], [575, 100, -640, 100], [265, 330, -700, 60]]) vine(x, y, z, l); bush(120, 205, -680, 40); bush(545, 292, -700, 36); fire(150, 130, -560, 15); fire(510, 130, -560, 15); }],
          [1050, () => { pen.ax = 1050; using({ kind: CARVED, cover: 0.8 }, () => { block(1050, DEEPER, -640, 300, 60 - DEEPER, 150); }); head(1050, 225, -640, 165); bush(900, 80, -600, 44); bush(1210, 70, -590, 52); tuft(960, 60, -550, 80); }],
          [1650, () => { arch(1650, 20, -640, 120, { broken: 0.72 }); pen.ax = 1650; for (const [x, y, l] of [[1560, 205, 90], [1600, 240, 60], [1640, 255, 110], [1690, 248, 70]]) vine(x, y, -606, l); bush(1540, 40, -590, 40); tuft(1780, 30, -590, 60); }],
          [2250, () => { pen.ax = 2250; for (const x of [1990, 2120, 2380, 2510]) using({ kind: CARVED, cover: 0.7 }, () => pillar(x, 90, -620, 24, x === 2380 ? 170 : 300, { broken: x === 2380 })); banner(2055, 330, -610, 64, 200, [0.26, 0.018, 0.03]); using({ kind: CARVED, cover: 0.8 }, () => { pen.c = STONE[0]; block(2055, 372, -620, 210, 26, 60); block(2445, 372, -620, 60, 26, 60); }); vine(1968, 378, -588, 130); vine(2146, 374, -588, 80); vine(2100, 374, -588, 50); vine(2520, 370, -592, 150); bush(1990, 395, -620, 34); fire(2450, 100, -560, 15); }],
          [2950, () => { pen.ax = 2950; head(2950, 170, -620, 120, { yaw: 0.3, roll: 0.12 }); }],
          [3480, () => { pyramid(3480, -740, 460, 330, 4); vine(3330, 155, -650, 100); vine(3620, 155, -650, 120); vine(3580, 235, -665, 70); fire(3350, 110, -570, 13); fire(3610, 110, -570, 13); }],
        ] },
    ];

    /* ----- The places, further back ----- */
    // Draw something at x, z, s times as big, standing on one spot.
    const huge = (x, z, s, fn, o = {}) => { const v0 = nv, h0 = halos.length; put(x, o.y || 0, z, { s, ...o }, fn); for (let i = v0; i < nv; i++) anc[i] = x; for (let i = h0; i < halos.length; i++) halos[i].ax = x; };
    // A natural bridge of rock, 1 to each side of its middle.
    const theBridge = sculpted((x, y, z) => {
      const w = vn(x * 1.3 + 7, y * 1.3, z * 1.3), a = Math.max(0, y), r = Math.hypot(x * (1 + 0.1 * w), a * 1.12), thick = 0.24 + 0.16 * clamp(a - 0.3, 0, 1) + (y < 0.3 ? (0.3 - y) * 0.12 : 0) + (x > 0 ? 0.05 : -0.02); let d = Math.hypot(r - 1, z * 0.8) - thick; if (y < 0) d = Math.hypot(Math.abs(x) - 1, z * 0.8) - thick;
      const band = Math.abs(((y * 4.2 + w * 1.4) % 1) - 0.5); return d * 0.85 + (0.25 - band) * 0.09 + (vn(x * 3.1, y * 3.1, z * 3.1, 1) - 0.5) * 0.2 + (vn(x * 7.7, y * 5, z * 7.7, 2) - 0.5) * 0.08;
    }, [-1.65, -0.9, -0.62], [1.65, 1.45, 0.62], 0.085);
    // A table mountain: a slope of rubble, a wall with folds and layers, flat on top.
    const butte = (w, d, h, o = {}) => {
      const n = 22, f = Array.from({ length: n }, (_, i) => 0.86 + 0.3 * vn(i * 0.9, h, w) + (i % 2 ? -0.06 : 0.05)), R = [], ao = [], br = [], L = o.layers || 6, slope = o.slope === undefined ? 0.34 : o.slope, add = (y, q, a, b) => { R.push(round(n, w * q, y, { f, sz: d / w })); ao.push(a); br.push(b); }; pen.r = rnd();
      add(DEEPER, 1.9, 0.2, 0.6); add(-40, 1.6, 0.5, 0.75); add(h * slope * 0.55, 1.28, 0.7, 0.8); add(h * slope, 1.07, 0.6, 0.75); let q = 1; for (let i = 0; i < L; i++) { const a = h * lerp(slope, 1, i / L), b = h * lerp(slope, 1, (i + 1) / L), t = rnd(0.78, 1.25); add(a + 2, q, 0.62, 0.8 * t); add(b - (b - a) * 0.12, q * rnd(0.98, 1.05), 1, 1.05 * t); add(b, q * 0.98, 1, 1.25 * t); q *= rnd(0.9, 0.985); }
      loft(R, { ao, br, cap: 1.4 });
    };
    // A pillar of rock with a wood on top.
    const karst = (w, h, o = {}) => { const n = 20, sharp = Array.from({ length: n }, (_, i) => (i % 2 ? rnd(0.7, 0.88) : rnd(0.94, 1.18))), R = [], ao = [], br = []; let ox = 0; for (const [e, q] of [[-2, 1.6], [0, 1.3], [0.1, 1.05], [0.22, 0.98], [0.235, 0.9], [0.38, 0.84], [0.5, 0.9], [0.515, 0.8], [0.64, 0.84], [0.76, 0.92], [0.775, 0.82], [0.9, 0.98], [0.97, 1.02], [1, 0.84]]) { ox += rnd(-0.035, 0.035) * w; R.push(round(n, w * q * rnd(0.96, 1.04), h * e, { f: sharp.map((v) => v * rnd(0.95, 1.05)), x: ox })); ao.push(clamp((q < 0.92 && e > 0.2 && e < 0.8 ? 0.6 : 0.85) + e * 0.15, 0.3, 1)); br.push(rnd(0.75, 1.2)); } pen.r = rnd(); loft(R, { ao, br, cap: 1.2 });
      for (const [e, u] of [[0.235, rnd(-0.8, 0.8)], [0.515, rnd(-0.8, 0.8)], [0.775, rnd(-0.8, 0.8)]]) bush(u * w * 0.8, h * e + w * 0.05, w * (0.95 - Math.abs(u) * 0.5), w * rnd(0.14, 0.24), { n: 22 });
      const c = o.n || 5; for (let i = 0; i < c; i++) bush((i / (c - 1) - 0.5) * w * 1.6, h * rnd(1, 1.05) + w * 0.08, w * rnd(0.1, 0.6), w * rnd(0.32, 0.52), { n: 64, sy: 0.62 }); for (let i = 0; i < 4; i++) vine(rnd(-0.8, 0.8) * w, h * 0.97, w * rnd(0.7, 0.95), h * rnd(0.12, 0.34), w * 0.022); };
    // A tree of the green forest.
    const jungle = (x, y, z, h, o = {}) => { using({ kind: BURNT, glow: 0, c: [0.17, 0.12, 0.08], cover: 0 }, () => { pen.r = rnd(); const b = rnd(-0.2, 0.2); tube([[x, y - h * 0.4, z, h * 0.06], [x, y, z, h * 0.052], [x + b * h * 0.3, y + h * 0.35, z, h * 0.034], [x + b * h * 0.8, y + h * 0.75, z, h * 0.026]], 7, { gl: [0, 0, 0, 0] }); for (const q of [-1, 1]) tube([[x + b * h * 0.35, y + h * 0.42, z, h * 0.02], [x + b * h * 0.4 + q * h * 0.16, y + h * 0.62, z + 5, h * 0.015], [x + b * h * 0.5 + q * h * 0.28, y + h * 0.74, z, h * 0.01]], 5, { gl: [0, 0, 0] }); const c = [[b * 0.8, 0.86, 0.27], [b * 0.5 - 0.28, 0.76, 0.2], [b * 0.5 + 0.28, 0.78, 0.21], [b * 0.8 + 0.1, 0.98, 0.18]]; for (const [u, v, r] of c) bush(x + u * h, y + v * h, z + rnd(-0.05, 0.1) * h, r * h, { n: o.n || 60, sy: 0.62 }); }); };
    // Lava running down a wall. path: [x, y, z, half width] from the top.
    const stream = (path) => { using({ kind: STREAM, c: [1, 1, 1], cover: 0, glow: 1, r: rnd() }, () => loft(path.map(([x, y, z, w]) => [[-1, 0], [-0.62, 0.42], [0, 0.6], [0.62, 0.42], [1, 0]].map(([a, b]) => [x + a * w, y, z + b * w])).reverse(), { open: true, smooth: true })); path.forEach(([x, y, z, w], i) => lamp(x, y, z + w * 1.6, [2.8, 0.75, 0.1], w * 9, i === path.length - 1 ? w * 13 : i ? 0 : w * 6)); };

    const mid = [
      [[260, () => huge(260, -1300, 1, () => { bundle(0, 0, 300, 140, 380, 50, { step: 64 }); bundle(-110, -40, 110, 80, 560, 42, { step: 64 }); })],
        [1200, () => huge(1200, -1330, 330, () => stamp(theBridge()), { y: 250, yaw: 0.12 })],
        [2060, () => huge(2060, -1400, 1, () => { bundle(-190, 0, 170, 110, 640, 50, { step: 76 }); bundle(200, 10, 180, 100, 500, 46, { step: 64 }); bundle(0, -70, 160, 70, 430, 46); stream([[10, 470, 40, 28], [12, 430, 70, 24], [6, 290, 80, 21], [16, 150, 92, 28], [10, 50, 124, 44], [10, -30, 160, 66]]); })],
        [2800, () => huge(2800, -1250, 1, () => bundle(0, 0, 230, 110, 170, 46))],
        [3480, () => huge(3480, -1400, 1, () => { bundle(0, 0, 150, 110, 760, 44, { step: 72 }); bundle(180, 40, 140, 80, 380, 40, { step: 60 }); })]],
      [[420, () => huge(420, -1300, 1.35, () => { crag(190, 470, 10); geode(20, 70, 70, 26, 210, VIOLET, { dim: 0.9 }); })],
        [1330, () => huge(1330, -1350, 1.45, () => { shard(0, 0, 110, 150, -40, {}); geode(-20, 70, 60, 38, 330, CYAN, { lean: 0.15, n: 9, dim: 0.85 }); })],
        [2150, () => huge(2150, -1400, 1.4, () => { crag(200, 580, 11, { lean: 0.06 }); })],
        [2780, () => huge(2780, -1250, 1.3, () => { shard(-40, 0, 90, 90, -40); geode(30, 30, 60, 28, 220, PINK, { n: 7, lean: -0.1, dim: 0.8, two: VIOLET }); })],
        [3450, () => huge(3450, -1400, 1.4, () => { crag(180, 450, 9, { lean: -0.05 }); geode(-100, 70, 70, 20, 160, CYAN, { lean: -0.4 }); })]],
      [[330, () => huge(330, -1300, 1.25, () => { slab(0, 0, 230, 110, 190); thorn(-60, -20, 56, 540, { bend: 0.2 }); thorn(40, 0, 44, 400, { bend: 0.3 }); thorn(120, 10, 34, 260, { bend: 0.4 }); thorn(-150, 0, 36, 300, { bend: -0.25 }); })],
        [1180, () => huge(1180, -1330, 1.35, () => { slab(0, 0, 160, 90, 60); tree(0, 50, 20, 560, { lean: -0.15, c: [0.045, 0.04, 0.042] }); })],
        [1980, () => huge(1980, -1400, 1.2, () => { slab(-190, 0, 190, 110, 330, { n: 11 }); slab(180, 10, 180, 100, 250, { n: 11 }); slab(0, -50, 140, 60, 235); stream([[0, 250, 10, 25], [2, 215, 40, 22], [-6, 130, 52, 20], [6, 40, 70, 30], [0, -30, 100, 48]]); })],
        [2750, () => huge(2750, -1350, 1.3, () => { crag(230, 230, 9); for (const [x, r, h, b] of [[0, 60, 640, -0.2], [90, 48, 460, 0.18], [-110, 44, 380, -0.3], [180, 34, 270, 0.34], [-190, 30, 210, -0.42]]) thorn(x, 30, r, h, { bend: b }); })],
        [3450, () => huge(3450, -1300, 1.3, () => { slab(0, 0, 200, 100, 110); tree(40, 90, 0, 400, { lean: 0.3, deep: 3 }); })]],
      [[330, () => huge(330, -1330, 1.2, () => { pen.c = [0.2, 0.5, 0.73]; icewall(0, 0, 480, 440, { nu: 18 }); pen.c = DARKROCK; shard(-240, 40, 90, 220, -30, { snow: 26, tip: 0.6 }); shard(230, 50, 100, 160, -30, { snow: 26, tip: 0.6 }); })],
        [1400, () => huge(1400, -1300, 1.3, () => { crag(200, 350, 9, { shard: { snow: 22, tip: 0.45 } }); })],
        [2120, () => huge(2120, -1400, 1.3, () => { pen.c = [0.18, 0.47, 0.7]; icewall(0, 0, 400, 600, { nu: 16 }); frozen(30, 74, 110, 430, 20); pen.c = DARKROCK; shard(-190, 40, 90, 300, -30, { snow: 30, tip: 0.55 }); })],
        [2850, () => huge(2850, -1300, 1.2, () => { using({ kind: ICE, c: [0.28, 0.62, 0.84], glow: 0.6 }, () => { for (let i = 0; i < 6; i++) shard(-180 + i * 70, rnd(-30, 30), rnd(30, 52), rnd(120, 330), -20, { lean: rnd(-0.25, 0.25), tip: 0.06 }); }); })],
        [3480, () => huge(3480, -1380, 1.2, () => { pen.c = [0.2, 0.5, 0.73]; icewall(0, 0, 420, 400, { nu: 16 }); pen.c = DARKROCK; shard(210, 50, 90, 240, -30, { snow: 28, tip: 0.55 }); })]],
      [[250, () => huge(250, -1380, 1, () => { karst(130, 640); })],
        [1000, () => { huge(1000, -1400, 1, () => pyramid(0, 0, 700, 520, 6, { plain: 1 })); huge(1000, -1300, 1, () => { jungle(-330, 40, 60, 300); jungle(370, 30, 0, 340); }); }],
        [2010, () => huge(2010, -1350, 1, () => { using({ kind: CARVED, cover: 0.85 }, () => { block(0, DEEPER, -60, 640, 60 - DEEPER, 300, { edge: 12 }); }); head(0, 290, -20, 250); jungle(-340, 50, 60, 320); jungle(330, 40, 30, 260); })],
        [2820, () => huge(2820, -1300, 1, () => { for (let i = 0; i < 3; i++) arch(-280 + i * 280, 20, 0, 104, { legs: 210, thick: 44, d: 90, n: 9, broken: i < 2 ? 1 : 0.6 }); using({ kind: CARVED, cover: 0.9 }, () => masonry(-140, 380, 0, 600, 50, 96, 1, { len: 90 })); for (let i = 0; i < 6; i++) vine(-400 + i * 98 + rnd(-30, 30), 392, 52, rnd(80, 200), 2.2); })],
        [3520, () => huge(3520, -1400, 1, () => { karst(100, 400); })]],
    ];
    const far = [
      [[420, () => huge(420, -2200, 1, () => butte(420, 260, 560))], [1500, () => huge(1500, -2150, 480, () => stamp(theBridge()), { y: 330, yaw: -0.15 })], [2350, () => huge(2350, -2350, 1, () => { butte(230, 190, 980, { slope: 0.24, layers: 8 }); })], [3350, () => huge(3350, -2200, 1, () => { butte(480, 280, 520); stream([[-60, 512, 210, 36], [-50, 380, 280, 30], [-60, 230, 320, 30], [-50, 30, 430, 52]]); })]],
      [[400, () => huge(400, -2200, 2.2, () => { crag(230, 340, 9); })], [1500, () => huge(1500, -2250, 2.2, () => { shard(0, 0, 110, 120, -40); geode(0, 50, 60, 30, 260, VIOLET, { n: 7, two: CYAN }); })], [2500, () => huge(2500, -2300, 2.4, () => { crag(240, 400, 10); })], [3350, () => huge(3350, -2150, 2, () => { shard(0, 0, 120, 190, -40, { lean: 0.1 }); geode(-60, 60, 60, 24, 190, CYAN, { n: 6 }); })]],
      [[500, () => huge(500, -2200, 2.2, () => { crag(210, 190, 9); for (const [x, r, h, b] of [[0, 62, 380, 0.2], [-110, 44, 270, -0.25], [90, 40, 240, 0.35], [-190, 32, 160, -0.4], [170, 30, 150, 0.4]]) thorn(x, 20, r, h, { bend: b }); })], [1500, () => huge(1500, -2300, 1, () => { butte(400, 240, 500, { slope: 0.6 }); stream([[40, 498, 170, 42], [60, 380, 250, 32], [50, 260, 330, 36], [70, 40, 520, 62]]); })], [2500, () => huge(2500, -2250, 2.3, () => { crag(230, 210, 9); for (const [x, r, h, b] of [[-30, 66, 430, -0.15], [80, 46, 300, 0.3], [-140, 42, 260, -0.3], [170, 34, 190, 0.4], [-220, 28, 140, -0.3]]) thorn(x, 20, r, h, { bend: b }); })], [3380, () => huge(3380, -2200, 2.2, () => { slab(0, 0, 200, 100, 120); tree(20, 110, 0, 330, { deep: 3, lean: 0.2 }); })]],
      [[400, () => huge(400, -2250, 2.2, () => { crag(240, 340, 9, { shard: { snow: 24, tip: 0.35 } }); })], [1450, () => huge(1450, -2250, 1.9, () => { pen.c = [0.2, 0.5, 0.73]; icewall(0, 0, 420, 300, { nu: 14, nv: 7 }); })], [2480, () => huge(2480, -2300, 2.3, () => { crag(260, 420, 11, { shard: { snow: 24, tip: 0.3 } }); })], [3380, () => huge(3380, -2200, 1.9, () => { pen.c = [0.18, 0.47, 0.7]; icewall(0, 0, 340, 270, { nu: 12, nv: 7 }); using({ kind: ICE, c: [0.28, 0.62, 0.84], glow: 0.6 }, () => { for (let i = 0; i < 4; i++) shard(150 + i * 40, 20, 30, rnd(100, 230), -20, { lean: rnd(-0.2, 0.2), tip: 0.05 }); }); })]],
      [[450, () => { huge(330, -2200, 1, () => karst(190, 760)); huge(720, -2300, 1, () => karst(130, 520, { n: 4 })); }], [1500, () => huge(1500, -2250, 1.9, () => pyramid(0, 0, 520, 380, 6, { plain: 1 }))], [2400, () => { huge(2400, -2300, 1, () => karst(200, 980)); huge(2760, -2200, 1, () => karst(130, 560, { n: 4 })); }], [3400, () => huge(3400, -2250, 1, () => karst(200, 640))]],
    ];
    // Smaller things between them, so that no place is empty.
    const between = [
      (x, z, a) => bundle(x, z, rnd(70, 130), rnd(46, 70), 30 + 130 * a, rnd(26, 36), { step: 40, far: 1, one: x }),
      (x, z, a) => { put(x, 0, z, { s: 1.1 }, () => crag(rnd(60, 100), 50 + 150 * a, 5)); if (rnd() < 0.3) { pen.ax = x; geode(x + rnd(-40, 40), 10 + 30 * a, z + 50, rnd(12, 18), rnd(80, 130), any([CYAN, VIOLET]), { n: 5, dim: 0.8 }); } },
      (x, z, a) => { slab(x, z, rnd(80, 150), 70, 24 + 90 * a); if (rnd() < 0.6) thorn(x + rnd(-60, 60), z, rnd(16, 28), 90 + 190 * a); if (rnd() < 0.3) tree(x, 20, z + 40, rnd(170, 280), { deep: 3 }); },
      (x, z, a) => put(x, 0, z, { s: 1.2 }, () => crag(rnd(60, 100), 40 + 120 * a, 5, { shard: { snow: 15, tip: 0.6 } })),
      (x, z, a) => { if (rnd() < 0.35) using({ kind: CARVED }, () => { masonry(x, 0, z, 150, 40 + 80 * a, 80, a > 0.5 ? 3 : 2, { miss: 0.5 }); }); else shard(x, z, rnd(80, 120), 40 + 120 * a, -30, { tip: 0.8, lean: rnd(-0.05, 0.05) }); for (let i = 0; i < 2; i++) bush(x + rnd(-90, 90), 40 + 90 * a, z + 50, rnd(40, 70), { n: 34 }); if (rnd() < 0.35) jungle(x + rnd(-50, 50), 40 + 40 * a, z + 20, rnd(170, 260), { n: 40 }); },
    ];
    const BACKPEN = [{ c: [0.17, 0.12, 0.12], cover: 0.8 }, { c: SLATE, cover: 0.5 }, { c: CHAR, cover: 0.85 }, { c: DARKROCK, cover: 1 }, { c: [0.13, 0.115, 0.105], cover: 0.95 }];

    /* ----- Putting a piece of a layer together ----- */
    // Which place the scenery at x belongs to: at the end of a place more and more of the next one.
    const ownerAt = (x, dice) => { const p = Math.floor(x / LONG), t = (x - p * LONG - (LONG - 520)) / 520; return (t > 0 && dice < ease(t) ? p + 1 : p) % 5; };
    const GROUND = [[0.17, 0.115, 0.095], [0.085, 0.085, 0.14], [0.1, 0.09, 0.085], [0.12, 0.15, 0.19], [0.2, 0.19, 0.13]];
    const groundAt = (x) => { x = (x + ROUND) % ROUND; const p = Math.floor(x / LONG) % 5, t = (x % LONG - (LONG - 520)) / 520; return t > 0 ? mixc(GROUND[p], GROUND[(p + 1) % 5], ease(Math.min(1, t))) : GROUND[p]; };
    const ground = (x0, x1, rows) => {
      const n = Math.ceil((x1 - x0) / CELL), at = []; using({ kind: ROCK, cover: 0.55 }, () => {
        for (const [z, y, w] of [[rows[0][0], DEEPER, 0], ...rows]) { const l = []; for (let i = 0; i <= n; i++) { const x = x0 + i * CELL; pen.ax = x; pen.c = groundAt(x); pen.place = Math.floor((x + ROUND) % ROUND / LONG); const e = Math.min(1, Math.min(i, n - i) / 5); l.push(vert(x, y + (vn(x / 130, 0, z / 130, 5) - 0.4) * w * e, z + (vn(x / 90, 3, z / 90, 6) - 0.5) * 30 * e * (w ? 1 : 0), y < 0 ? 0.35 : 0.7)); } at.push(l); }
        for (let r = 1; r < at.length; r++) for (let i = 0; i < n; i++) quad4(at[r - 1][i], at[r - 1][i + 1], at[r][i + 1], at[r][i]); });
    };
    const things = (list, x0, len) => { const p = Math.floor(x0 / LONG); for (const [x, fn] of list[p]) if (x + p * LONG >= x0 && x + p * LONG < x0 + len) using({ ...BACKPEN[p], place: p, r: 0 }, () => put(p * LONG, 0, 0, {}, () => { const v0 = nv, h0 = halos.length; fn(); for (let i = v0; i < nv; i++) anc[i] += p * LONG; for (let i = h0; i < halos.length; i++) halos[i].ax += p * LONG; })); };
    const make = [
      (s) => { const x0 = s * SEG[0], x1 = x0 + SEG[0], p = Math.floor(x0 / LONG);
        ground(x0, x1, [[-475, -70, 0], [-520, -8, 14], [-565, 16, 26], [-640, 34, 40], [-800, 50, 60], [-1000, 60, 60]]);
        for (const q of [p, (p + 1) % 5]) using({ ...near[q].pen, place: q }, () => put(0, 0, -20, {}, () => near[q].fill(x0, x1, (x, j) => ownerAt(x, hash(Math.floor(x / 90), j + 77)) === q)));
        for (const [x, fn] of near[p].big) if (x + p * LONG >= x0 && x + p * LONG < x1) using({ ...near[p].pen, place: p, ax: x }, () => put(p * LONG, 0, -20, {}, () => { const v0 = nv, h0 = halos.length; fn(); for (let i = v0; i < nv; i++) anc[i] += p * LONG; for (let i = h0; i < halos.length; i++) halos[i].ax += p * LONG; })); },
      (s) => { const x0 = s * SEG[1]; ground(x0, x0 + SEG[1], [[-930, 20, 0], [-1000, 60, 60], [-1300, 90, 90], [-1700, 100, 90]]);
        for (let c = Math.ceil(x0 / 170); c * 170 < x0 + SEG[1]; c++) for (let j = 0; j < 2; j++) { const x = c * 170 + j * 85 + 60 * (hash(c, j + 20) - 0.5), z = -1010 - j * 190 - 60 * hash(c, j + 30), q = ownerAt(clamp(x, 0, ROUND - 1), hash(c, j + 50)), a = hash(c, j + 60); if (hash(c, j + 70) < 0.24) continue; using({ ...BACKPEN[q], place: q, ax: x }, () => { const v0 = nv; between[q](x, z, a * a); for (let i = v0; i < nv; i++) anc[i] = x; }); }
        things(mid, x0, SEG[1]); },
      (s) => { const x0 = s * SEG[2]; ground(x0, x0 + SEG[2] + 10, [[-1600, 40, 0], [-1800, 90, 90], [-2300, 130, 120], [-2700, 220, 140], [-2950, 330, 170]]); things(far, x0, SEG[2]); },
    ];
    // Made into a mesh the first time it is needed.
    const COUNT = [15, 10, 5], store = [[], [], []];
    function build(layer, id) {
      nv = ni = 0; lamps = []; halos = []; seed = 7919 * (id + 1) + 104729 * (layer + 1); pen.ao = 1; make[layer](id);
      const x0 = id * SEG[layer]; for (let i = 0; i < nv; i++) { const j = i * 3; let x = nor[j], y = nor[j + 1], z = nor[j + 2]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; nor[j] = x; nor[j + 1] = y; nor[j + 2] = z;
        // The painted light.
        if (lamps.length) { let r = 0, g = 0, b = 0; for (const o of lamps) { const dx = o.p[0] - pos[j], dy = o.p[1] - pos[j + 1], dz = o.p[2] - pos[j + 2], d2 = dx * dx + dy * dy + dz * dz; if (d2 > o.r * o.r) continue; const d = Math.sqrt(d2) || 1, f = 1 - d / o.r, q = f * f * clamp((dx * x + dy * y + dz * z) / d * 0.75 + 0.25, 0, 1) * 0.25; r += o.c[0] * q; g += o.c[1] * q; b += o.c[2] * q; } lit[i * 4] = Math.sqrt(Math.min(1, r)) * 255; lit[i * 4 + 1] = Math.sqrt(Math.min(1, g)) * 255; lit[i * 4 + 2] = Math.sqrt(Math.min(1, b)) * 255; }
        pos[j] -= x0; anc[i] -= x0; }
      const g = new T.BufferGeometry(), n8 = new Int8Array(nv * 4); for (let i = 0; i < nv; i++) { n8[i * 4] = nor[i * 3] * 127; n8[i * 4 + 1] = nor[i * 3 + 1] * 127; n8[i * 4 + 2] = nor[i * 3 + 2] * 127; }
      g.setAttribute('position', new T.BufferAttribute(pos.slice(0, nv * 3), 3)); g.setAttribute('normal', new T.BufferAttribute(n8, 4, true)); g.setAttribute('aC', new T.BufferAttribute(col.slice(0, nv * 4), 4, true)); g.setAttribute('aL', new T.BufferAttribute(lit.slice(0, nv * 4), 4, true)); g.setAttribute('aP', new T.BufferAttribute(par.slice(0, nv * 4), 4)); g.setAttribute('aX', new T.BufferAttribute(anc.slice(0, nv), 1)); g.setIndex(new T.BufferAttribute(idx.slice(0, ni), 1)); g.boundingSphere = new T.Sphere(new T.Vector3(SEG[layer] / 2, 0, [-650, -1250, -2250][layer]), 4000); const gone = function () { this.array = null; }; g.index.onUpload(gone); for (const a of Object.values(g.attributes)) a.onUpload(gone); // The graphics chip has them now.
      return { geo: g, halos: halos.map((h) => ({ ...h, x: h.x - x0, ax: h.ax - x0 })) };
    }
    const piece = (layer, id) => store[layer][id] || (store[layer][id] = build(layer, id));

    /* ----- What it looks like ----- */
    const land = new Float32Array(LAND * 3), landTex = new T.DataTexture(land, LAND, 3, T.RedFormat, T.FloatType); landTex.needsUpdate = true;
    const HEAD = `
      varying vec4 vA, vB; flat varying vec4 vP; uniform int uRow; uniform float uFine, uThin;
      // vertex
      attribute vec4 aC, aL, aP; attribute float aX; uniform sampler2D uLand;
      float landAt(float x) { return texelFetch(uLand, ivec2(int(floor(x / ${CELL}.)) & ${LAND - 1}, uRow), 0).r; }
      // fragment
      vec3 topOf(float p) { return p < .5 ? vec3(.5, .27, .15) : p < 1.5 ? vec3(.15, .18, .34) : p < 2.5 ? vec3(.4, .37, .35) : p < 3.5 ? vec3(.8, .88, .98) : vec3(.1, .17, .025); }
    `;
    const FRAG = `
      float kind = vP.x, ao = vA.a, glow = vB.a, rough = .84, rd = vP.y / 255.; vec3 alb = vA.rgb * vA.rgb, lampl = vB.rgb * vB.rgb * 4., v = normalize(uCam - vW), n0 = n; float nv = max(dot(n, v), 0.);
      vec3 key = uUp * .95 + uSun * .05; const vec3 KEY = vec3(-.42, .34, .84);
      if (kind == 3.) { // crystal
        float up = vA.a, face = .35 + .9 * sat(dot(n, vec3(.45, .5, .74))), fr = sq(1. - nv); vec2 in1 = vW.xy + v.xy / max(.3, v.z) * -46. + n.xy * 60.;
        vec4 s = texture2D(uNoise, vec2(in1.x / 150., in1.y / 620.) + rd), s2 = texture2D(uNoise, in1 / 420. + rd * 3.); vec3 r = reflect(-v, n); float core = .1 + .85 * up * up + .5 * pow(max(1. - up, 0.), 3.), beat = .9 + .1 * sin(uT * 1.6 + rd * 40.);
        col = alb * (core * (.45 + 1.3 * s2.r) * face + s.g * s.g * s.g * 2.2 + fr * .5) * 1.5 * beat + mix(alb, vec3(1.), .4) * smoothstep(.35, 1., glow) * (.25 + .75 * up) * .55 * nv;
        col += uSun * pow(sat(dot(r, uSunDir)), 30.) * 1.2 + uSky1 * (.2 + fr) * .8;
      } else if (kind == 8.) { // fire
        float s = texture2D(uNoise, vec2(vW.x / 60. + rd, vW.y / 90. - uT * .9)).r; col = mix(alb, vec3(1., .85, .5), sat(1. - glow * 1.3 + s * .3)) * (2.2 + 2.6 * s) * vA.a;
      } else if (kind == 7.) { // lava
        vec2 u = vec2(vW.x / 90. + vW.z / 90., vW.y / 460. + uT * .13); vec4 a1 = texture2D(uNoise, u), a2 = texture2D(uNoise, u * vec2(2.3, 1.7) + vec2(.3, uT * .1)); float h = sat(a1.g * .8 + a2.r * .7 - .25) * (.35 + .65 * nv);
        col = mix(uMid * .35, uHot * vec3(1., 1.1, 1.4), smoothstep(.2, .85, h)) * (.6 + .6 * glow);
      } else {
        vec4 q = tri(vW / 460., n), f = uQ > (uRow == 2 ? 1.5 : .5) ? tri(kind == 4. ? vW / vec3(50., 210., 50.) : vW / vec3(120., 200., 120.) + .3, n) : q.barg; float top = vP.z / 255., hole = q.b * .6 * smoothstep(.56, .7, q.r) + f.b * .14 * smoothstep(.4, .6, q.g);
        if (kind == 2.) { // ice
          n = bump(vec3(vW.x / 160., vW.y / 420., vW.z / 160.), n, .34, .12); rough = .22; float deep = 1. - vA.a, side1 = dot(n0, normalize(vec3(sign(uSunDir.x) * .8, .35, .45))); alb *= (.7 + .6 * q.r) * (.62 + .75 * sat(side1 * .5 + .5)); ao *= .55 + .45 * vA.a; alb = mix(alb, vec3(.8, .95, 1.), (f.b * .35 + smoothstep(.55, .8, f.g) * .3) * glow);
          alb = mix(alb, alb * vec3(.1, .42, .8), deep); top *= smoothstep(.35, .75, n0.y + (q.r - .5) * .4); alb = mix(alb, vec3(.8, .88, .98), top); rough = mix(rough, .9, top);
        } else if (kind == 5. || kind == 6.) { alb *= .75 + .5 * f.g; rough = .7; top = 0.; if (kind == 6.) alb *= .8 + .4 * f.a; }
        else {
          n = bump(vW / vec3(230., 330., 230.), n, kind == 1. ? .3 : .5, .2); if (uRow == 0 && uQ > 1.5 && abs(uFine) > .5) { n = bump(vW / 71. + .4, n, .22, .34); vec4 g = tri(vW / vec3(43., 64., 43.) + .7, n0); alb *= .5 + .62 * g.g + .4 * g.a; ao *= 1. - .35 * g.b * smoothstep(.45, .7, q.g); }
          alb *= (.3 + .7 * q.g + .85 * f.g) * (1. - .7 * hole); ao *= (1. - .55 * hole) * (.75 + .4 * f.g); alb = mix(alb, alb * vec3(1.5, .95, .7), smoothstep(.45, .75, q.r) * .5 * step(kind, .5));
          if (kind == 1.) alb = mix(alb, topOf(4.) * .55, smoothstep(.52, .8, q.r + hole * .3 + (1. - vA.a) * .25) * .7 * top);
          top *= smoothstep(.45, .8, n0.y + (n.y - n0.y) * .6 + (q.g - .5) * .35); alb = mix(alb, topOf(vP.w) * (.65 + .6 * f.a), top); rough = mix(rough, .95, top);
        }
        vec3 side = normalize(vec3(uSunDir.x * 1.9, .55, .5)); vec3 fill = key * sat(dot(n, KEY) * .85 + .15) * ao + uSun * .5 * pow(sat(dot(n, side)), 1.6) * ao * ao; col = shade(alb, n, vW, rough, 0., ao) + alb * fill + alb * lampl * (.5 + f.g) * (kind == 6. ? .4 : 1.);
        if (kind == 2.) col += alb * uSun * (.12 + .4 * pow(sat(dot(-v, uSunDir)), 3.)) * (.35 + glow) * (1. - top * .6) * (.5 + .5 * vA.a);
        if (kind == 5.) col += alb * uSun * .55 * sat(dot(-v, uSunDir) * .6 + .4) * vA.a;
        if (kind == 6.) col += alb * uSun * .1;
        if (kind == 0. && glow > .02) col += uHot * smoothstep(.45, .95, f.b * .8 + q.b * .55) * glow * (.55 + .35 * sin(uT * 1.1 + vW.x * .013 + rd * 9.)) * .6;
        if (kind == 4.) { float e = f.b * smoothstep(.35, .75, q.r + glow * .35) * glow; col += uHot * e * (.45 + .3 * sin(uT * 1.7 + vW.y * .02 + rd * 30.)) * .8; }
      }
    `;
    // Leaves and cloth move in the wind, flames lick up.
    const SWAY = 'if (aP.x == 5. || aP.x == 6.) { float s = aL.a * aL.a; w.x += s * (sin(uT * 1.7 + w.x * .013 + aP.y) * 9. + sin(uT * 2.9 + w.y * .03) * 4.); w.z += s * sin(uT * 2.3 + w.x * .02) * 10.; } if (aP.x == 8. && aL.a > .01) { w.x += aL.a * sin(uT * 9. + aP.y + pos.y * .06) * 5.; w.y += aL.a * sin(uT * 13. + aP.y * 3.) * 6.; } ';
    const shared = { uLand: { value: landTex }, uFine: { value: 1 }, uThin: { value: 1 } }, mats = [0, 1, 2].map((r) => k.mat({ head: HEAD, vert: 'vA = aC; vB = aL; vP = aP;', after: SWAY + 'w.y += landAt(aX + modelMatrix[3].x);', frag: FRAG + `{ float d = max(0., distance(vW, uCam) - uNear), h = max(0., vW.y - lavaY(vW.x)); col = mix(col, hazeAt(vW), 1. - exp(-d * uFogD * uThin * ${[0.72, 0.74, 0.68][r]} * (1. + 1.4 * exp(-h / 230.)))); }`, fog: false, uniforms: { ...shared, uRow: { value: r } }, side: T.DoubleSide }));
    const SLOTS = [5, 5, 4], blank = new T.BufferGeometry(), slots = SLOTS.map((n, l) => Array.from({ length: n }, () => { const o = k.add(blank, mats[l]); o.renderOrder = l + 7; /* after all that stands in front, before the sky: hidden rock costs nothing */ o.visible = false; return o; }));
    // The soft glow round the lights: flat discs of light.
    const HALOS = 90, hg = new T.InstancedBufferGeometry(), ha = [0, 1].map(() => new T.InstancedBufferAttribute(new Float32Array(HALOS * 4), 4).setUsage(T.DynamicDrawUsage)); hg.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); hg.setIndex([0, 1, 2, 0, 2, 3]); hg.setAttribute('iA', ha[0]); hg.setAttribute('iB', ha[1]); hg.instanceCount = 0;
    const glows = k.add(hg, k.mat({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: shared, fog: false, head: `varying vec4 vG;
      // vertex
      attribute vec4 iA, iB; uniform sampler2D uLand; uniform float uFine;`,
      after: `int row = int(floor(iB.w / 10.)); float beat = iB.w - float(row) * 10.; w = vec4(iA.xyz, 1.); w.y += texelFetch(uLand, ivec2(int(floor(iA.x / ${CELL}.)) & ${LAND - 1}, row), 0).r; float far1 = max(0., uCam.z - w.z - uNear); w.z += iA.w * .25; w.xy += pos.xy * iA.w; vO = pos; vG = vec4(iB.rgb * exp(-far1 * uFogD * .8), 1.); if (beat > .5 && uFine > -.5) vG.rgb *= .85 + .15 * sin(uT * 11. + iA.x) * sin(uT * 7.3);`,
      frag: 'float d = 1. - length(vO.xy); if (d < 0.) discard; col = vG.rgb * d * d * (.4 + .6 * d); a = 1.;' })); glows.renderOrder = 3;
    // Mist between the layers, thick at the ground.
    const MIST = [[-885, 3920, 40, 360, 0.5, 0], [-1590, 6120, 60, 560, 0.55, 1]].map(([z, w, step, h, thick, row]) => { const g = new T.PlaneGeometry(1, 1, w / step, 2); g.translate(0, 0.5, 0); const o = k.add(g, k.mat({ transparent: true, depthWrite: false, fog: false, uniforms: { ...shared, uRow: { value: row } }, head: `
      varying vec2 vM;
      // vertex
      uniform sampler2D uLand; uniform int uRow;`, after: `w.x = floor(uCam.x / 120.) * 120. + pos.x * ${w}.; int c = int(floor(w.x / ${CELL}. + .5)); w.y = texelFetch(uLand, ivec2(c & ${LAND - 1}, uRow), 0).r * .5 + texelFetch(uLand, ivec2((c - 1) & ${LAND - 1}, uRow), 0).r * .5 - 30. + pos.y * ${h}.; w.z = ${z}.; vM = vec2(w.x, pos.y);`,
      frag: `float q = texture2D(uNoise, vec2(vM.x / 1500. + uT * .006, vM.y * .3 - uT * .004)).r; a = ${thick} * pow(max(1. - vM.y, 0.), 1.6) * smoothstep(.15, .75, q + .25 * (1. - vM.y)); col = mix(hazeAt(vW), uFog, .25) * 1.08;` })); o.renderOrder = row ? 1 : 2; return o; });
    // Dark shapes close to the camera, out of focus: they slide by at the lower or upper edge now and then.
    const FRONT = 8, fg = new T.InstancedBufferGeometry(), fa = [0, 1].map(() => new T.InstancedBufferAttribute(new Float32Array(FRONT * 4), 4).setUsage(T.DynamicDrawUsage)); fg.setAttribute('position', hg.attributes.position); fg.setIndex(hg.index); fg.setAttribute('iA', fa[0]); fg.setAttribute('iB', fa[1]); fg.instanceCount = 0;
    const front = k.add(fg, k.mat({ transparent: true, depthWrite: false, depthTest: false, fog: false, side: T.DoubleSide, head: `varying vec3 vK;
      // vertex
      attribute vec4 iA, iB;
      // fragment
      float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
      float h1(float i) { uint n = uint(int(floor(i + .5)) + 64) * 1597334677u ^ uint(int(floor(vK.z))) * 3812015801u; n = (n ^ (n >> 15)) * 2246822519u; n ^= n >> 13; return float(n >> 8) / 16777216.; } // Whole numbers: the same on every graphics chip.`,
      after: 'w = vec4(iA.x + pos.x * iB.x, iA.y + (pos.y * .5 + .5) * iB.y, iA.z, 1.); vO = vec3(pos.x, pos.y * .5 + .5, 0.); vK = vec3(iB.z, iB.x / abs(iB.y), iA.w * 97.);',
      // p.y: 0 at the edge of the picture, 1 as far in as it reaches.
      frag: `vec2 p = vO.xy; float d = 1., b = .1; int kd = int(vK.x + .5); float env = 1. - p.x * p.x;
        if (kd == 0) { float u = (p.x + 1.) * 3.1, c = floor(u), e = fract(u), h = mix(h1(c), h1(c + 1.), smoothstep(.78, 1., e)); h = (.3 + .72 * h) * (1. - p.x * p.x * .75) - .05 * smoothstep(.1, 0., min(e, 1. - e)); d = (p.y - h) * .8; b = .09; }
        else if (kd == 1) { for (int i = 0; i < 6; i++) { float c = (float(i) - 2.5) * .22, l = c * .6, h = (.4 + .58 * h1(float(i))) * (1. - c * c * .9), x = p.x - c - l * p.y; d = min(d, max(abs(x) - .19 * min(1., (h - p.y) * 2.2), p.y - h)); } b = .16; }
        else if (kd == 2) { float a = p.x * 1.3; d = seg(p, vec2(-1., -.1), vec2(-.35, .42)) - .07; d = min(d, seg(p, vec2(-.35, .42), vec2(.25, .5)) - .055); d = min(d, seg(p, vec2(.25, .5), vec2(.8, .86)) - .03); d = min(d, seg(p, vec2(-.2, .44), vec2(.1, .9)) - .03); d = min(d, seg(p, vec2(.3, .52), vec2(.72, .3)) - .028); d = min(d, seg(p, vec2(-.55, .27), vec2(-.5, .8)) - .03); b = .07; }
        else if (kd == 3) { for (int i = 0; i < 11; i++) { float c = (float(i) - 5.) * .17, h = (.3 + .65 * h1(float(i))) * (1. - c * c); d = min(d, abs(p.x - c) - .085 * pow(max(0., 1. - p.y / h), .8) + step(h, p.y)); } d = min(d, p.y - .12 * env); b = .05; }
        else { for (int i = 0; i < 6; i++) { float c = (float(i) - 2.5) * .27, h = (.45 + .5 * h1(float(i))) * (1. - c * c * .6), x = p.x - c - .04 * sin(p.y * 5. + uT + float(i)); d = min(d, max(abs(x) - .07 * (.35 + .65 * abs(sin(p.y * 13. + float(i)))) * min(1., (h - p.y) * 4.), p.y - h)); } d = min(d, p.y - .16 * env); b = .06; }
        a = smoothstep(b, -b * .7, d) * smoothstep(1., .8, abs(p.x)) * .93; float lit = smoothstep(-b * 1.6, b * .4, d); col = (uFogHi * .1 + uUp * .03) + lit * (uRim * .09 + (kd == 1 ? mix(vec3(.02, .2, .3), vec3(.16, .04, .3), h1(3.)) * .12 : vec3(0.)));` })); front.renderOrder = 40;
    const dodge = {};
    function shapes(g) {
      const c = k.cam.position, far1 = k.far, H = k.h, A = fa[0].array, B = fa[1].array; let n = 0; for (let i = Math.floor((c.x - k.w) / 1500); i <= Math.ceil((c.x + k.w) / 1500) && n < FRONT; i++) {
        if (hash(i, 90) < 0.12) continue; const x = (i + 0.2 + 0.6 * hash(i, 91)) * 1500, z = 360 + 320 * hash(i, 92), f = 1 - z / far1, half = (0.17 + 0.09 * hash(i, 93)) * k.h * f * (hash(i, 90) < 0.5 ? 1 : 1.4), sx = (x - c.x) / f; if (Math.abs(sx) > k.w / 2 + half / f) { delete dodge[i]; continue; }
        const p = Math.floor((((x / LONG) % 5) + 5) % 5), kind = [0, 1, 2, 3, 4][x < 0 ? 0 : p], up = kind === 3 || kind === 4 || (kind === 2 && hash(i, 94) < 0.5), reach = (view.tall ? 0.11 : 0.17) * H;
        // Out of the way when the monkey or a ring is there.
        const gx = c.x + sx, hw = half / f + 90, edge = up ? S.cy - H / 2 : S.cy + H / 2, near1 = (px, py, r) => Math.abs(px - gx) < hw + r && (up ? py - r < edge + reach * 1.25 : py + r > edge - reach * 1.25); let hide = near1(g.p.x, g.p.y, 60) || near1(g.p.x + g.p.vx * 0.4, g.p.y + g.p.vy * 0.4, 60); if (!hide) for (const r of g.rings) if (r.state < 2 && (near1(r.x, r.y, 60) || near1(r.x2, r.y2, 60))) { hide = true; break; }
        const was = dodge[i] === undefined ? (hide ? 1 : 0) : dodge[i], e = dodge[i] = was + ((hide ? 1 : 0) - was) * (1 - Math.exp(-(S.d || 0.016) * 12)); if (e > 0.98) continue;
        const y0 = c.y + (-edge - c.y) * f, hh = reach * f * (1 - e), j = n++ * 4; A[j] = x; A[j + 1] = y0; A[j + 2] = z; A[j + 3] = hash(i, 95); B[j] = half; B[j + 1] = up ? -hh : hh; B[j + 2] = kind; B[j + 3] = 0; }
      fg.instanceCount = n; fa[0].needsUpdate = fa[1].needsUpdate = true;
    }
    const wrap = (s, n) => (s < 0 ? (n === 15 ? s & 1 : 0) : s % n); // Left of the start the first place goes on.

    /* ----- The height of the land ----- */
    // Row 0 is the lava itself, row 1 and 2 are smoother: further away the land follows more slowly.
    const THIN = [0.95, 1, 0.8, 1, 0.72]; // Less haze where it would hide too much.
    let done = 0, lit2 = 0, idle = 0;
    const measure = (g, from, to) => {
      for (let c = from; c < to; c++) { const x = c * CELL + CELL / 2, i = c & (LAND - 1); land[i] = -g.lavaAt(x); let a = 0; for (let j = -6; j <= 6; j++) a += g.lavaAt(x + j * 60); land[LAND + i] = -a / 13; a = 0; for (let j = 0; j < 16; j++) a += g.lavaAt(x + 300 - j * 110); land[LAND * 2 + i] = -a / 16; }
      landTex.needsUpdate = true;
    };

    return {
      reset(g) { done = Math.floor((g.p.x + 3030) / CELL); measure(g, Math.floor((g.p.x - 4200) / CELL), done + 40); },
      update(g) {
        const to = Math.floor((g.p.x + 3030) / CELL); if (to < done - 99) this.reset(g); if (to > done) { measure(g, done, to + 40); done = to; }
        for (let l = 0; l < 3; l++) {
          const z = [-900, -1500, -2700][l], half = k.w / 2 * (1 - z / k.far) + [320, 560, 900][l], a = Math.floor((k.cam.position.x - half) / SEG[l]), b = Math.floor((k.cam.position.x + half) / SEG[l]), used = slots[l]; for (const o of used) o.visible = false; if (!l) lit2 = 0;
          for (let s = a; s <= b; s++) { const o = used[((s % used.length) + used.length) % used.length], p = piece(l, wrap(s, COUNT[l])); o.geometry = p.geo; o.position.x = s * SEG[l]; o.visible = true;
            for (const h of p.halos) { if (lit2 >= HALOS) break; const i = lit2++ * 4, A = ha[0].array, B = ha[1].array; A[i] = h.x + o.position.x; A[i + 1] = h.y; A[i + 2] = h.z; A[i + 3] = h.s; B[i] = h.c[0] * 0.16; B[i + 1] = h.c[1] * 0.16; B[i + 2] = h.c[2] * 0.16; B[i + 3] = l * 10 + (h.beat ? 1 : 0); } }
        }
        hg.instanceCount = lit2; ha[0].needsUpdate = ha[1].needsUpdate = true; shared.uThin.value = lerp(THIN[k.place.a], THIN[k.place.b], k.place.k); shared.uFine.value = calm() ? -1 : k.q > 1 ? 1 : 0; for (const o of MIST) o.visible = k.q > 0; shapes(g);
        // Make what comes later bit by bit, the nearest first, most of it before the first jump.
        if (++idle % (g.state === 'ledge' ? 3 : 20) || !(idle < 60 || theHead(3))) return;
        for (let i = 0; i < 15; i++) for (let l = 0; l < 3; l++) { const id = wrap(Math.floor(k.cam.position.x / SEG[l]) + Math.floor(i * COUNT[l] / 15), COUNT[l]); if (!store[l][id]) { piece(l, id); return; } }
      },
    };
  };

  /* ---------- The sky and the distance ----------
     All of this lies so far away that it hardly moves. Places in the sky are given as slopes: s = how far to the side and up for
     every step away from the camera (the mountains' feet are at about s.y = -0.1, the top of the picture at 0.16 on a computer, 0.41 on a phone).
     What is dear to draw is painted into small pictures first, and the sky only looks those up:
       vol      a block of cloud noise, once
       terrain  the mountains of one place seen from above (height, shade, light), once for every place, a bit at a time
       clouds   real clouds with depth, lit by the sun, painted a few lines a frame. Two finished ones are blended while the next is made
       smoke    the volcano's smoke, every frame, small
       beams    light shafts and northern lights, every frame, very small */
  PARTS.sky = (k) => {
    const { R, U } = k, q = quad(), HF = T.HalfFloatType, V3 = T.Vector3, V4 = T.Vector4;
    // What the five places look like. sunAt: where the sun stands (x: 1 is the right edge, y: a slope, plus a share of the way to the top), disc: its size, disk: its light, moon: 1 or 0.
    // s0 top, s1 middle, s2 low: the sky. glow round the sun. cSun, cAmb, cLow: light on the clouds from the sun, the sky and the lava.
    // cl: how many clouds, where they begin and end, how small. cir: thin ones high up. mt...: the mountains (dark rock, light rock, light from the sun, the sky and the lava),
    // light: where theirs comes from, haze: what they stand in, thick: how much of it, snow: below 0 it is moss. vol: the volcano's x, size, height, lava. sm: its smoke, how much and how wide.
    const PL = [
      { sunAt: [0.62, 0.035, 0], disc: 0.019, moon: 0, s0: [0.03, 0.018, 0.1], s1: [0.2, 0.05, 0.13], s2: [0.62, 0.17, 0.09], glow: [2.2, 0.75, 0.2], disk: [14, 7.5, 2.6], cSun: [1.45, 0.49, 0.155], cAmb: [0.15, 0.055, 0.15], cLow: [0.34, 0.075, 0.05],
        cl: [0.46, 0.3, 2.1, 0.4], cir: 0.5, stars: 0.12, milky: 0, aurora: 0, storm: 0, mtA: [0.1, 0.045, 0.06], mtB: [0.24, 0.1, 0.075], mtSun: [3.0, 1.15, 0.42], mtAmb: [0.34, 0.17, 0.42], mtLow: [1.3, 0.3, 0.07], haze: [0.36, 0.09, 0.085], snow: 0, thick: 1, light: [0.8, 0.42, 0.34], vol: [-0.05, 1, 1, 1], sm: [1, 1.05], isle: 0, crys: 0, birds: 0 },
      { sunAt: [0.56, 0.085, 0], disc: 0.026, moon: 1, s0: [0.004, 0.006, 0.03], s1: [0.012, 0.02, 0.085], s2: [0.05, 0.05, 0.17], glow: [0.16, 0.24, 0.55], disk: [1.5, 1.75, 2.1], cSun: [0.34, 0.45, 0.78], cAmb: [0.016, 0.022, 0.07], cLow: [0.09, 0.02, 0.03],
        cl: [0.27, 0.32, 1.7, 0.42], cir: 0.3, stars: 1, milky: 1, aurora: 0, storm: 0, mtA: [0.05, 0.05, 0.11], mtB: [0.13, 0.13, 0.24], mtSun: [0.95, 1.3, 2.4], mtAmb: [0.045, 0.06, 0.2], mtLow: [0.5, 0.1, 0.12], haze: [0.09, 0.075, 0.24], snow: 0.15, thick: 0.8, light: [0.75, 0.5, 0.4], vol: [-0.12, 0.8, 0.86, 0.8], sm: [0.9, 1.05], isle: 0, crys: 1, birds: 0 },
      { sunAt: [0.62, 0.028, 0], disc: 0.019, moon: 0, s0: [0.03, 0.022, 0.02], s1: [0.085, 0.05, 0.034], s2: [0.28, 0.135, 0.055], glow: [0.8, 0.38, 0.13], disk: [5, 2.6, 0.9], cSun: [1.3, 0.62, 0.22], cAmb: [0.13, 0.095, 0.085], cLow: [0.42, 0.11, 0.02],
        cl: [0.8, 0.26, 2.0, 0.42], cir: 0, stars: 0, milky: 0, aurora: 0, storm: 1, mtA: [0.05, 0.038, 0.034], mtB: [0.13, 0.09, 0.07], mtSun: [2.0, 1.0, 0.4], mtAmb: [0.24, 0.16, 0.13], mtLow: [1.9, 0.42, 0.06], haze: [0.27, 0.135, 0.065], snow: 0, thick: 1.5, light: [0.7, 0.45, 0.4], vol: [0.02, 1.1, 1.08, 1.7], sm: [1.5, 1.4], isle: 0, crys: 0, birds: 0 },
      { sunAt: [-0.75, 0.1, 0], disc: 0.012, moon: 1, s0: [0.004, 0.014, 0.045], s1: [0.01, 0.055, 0.12], s2: [0.07, 0.24, 0.3], glow: [0.08, 0.3, 0.38], disk: [1.3, 1.8, 2], cSun: [0.2, 0.46, 0.6], cAmb: [0.012, 0.045, 0.08], cLow: [0.08, 0.05, 0.05],
        cl: [0.22, 0.3, 1.2, 0.5], cir: 0.2, stars: 0.9, milky: 0.35, aurora: 1, storm: 0, mtA: [0.07, 0.1, 0.15], mtB: [0.2, 0.27, 0.35], mtSun: [0.5, 1.2, 1.35], mtAmb: [0.1, 0.24, 0.42], mtLow: [0.6, 0.18, 0.12], haze: [0.07, 0.19, 0.25], snow: 1, thick: 0.8, light: [-0.7, 0.55, 0.45], vol: [0.08, 0.85, 0.95, 0.8], sm: [0.9, 0.9], isle: 0, crys: 0, birds: 0 },
      { sunAt: [-0.72, 0.06, 0.55], disc: 0.018, moon: 0, s0: [0.035, 0.1, 0.36], s1: [0.17, 0.2, 0.44], s2: [0.86, 0.5, 0.3], glow: [1.9, 1.05, 0.5], disk: [14, 9.5, 5], cSun: [1.25, 0.76, 0.42], cAmb: [0.62, 0.5, 0.7], cLow: [0.24, 0.13, 0.13],
        cl: [0.5, 0.28, 2.1, 0.4], cir: 0.5, stars: 0, milky: 0, aurora: 0, storm: 0, mtA: [0.13, 0.1, 0.12], mtB: [0.33, 0.25, 0.23], mtSun: [3.4, 2.0, 1.0], mtAmb: [0.34, 0.33, 0.6], mtLow: [0.6, 0.25, 0.16], haze: [0.74, 0.44, 0.33], snow: -0.9, thick: 1, light: [-0.75, 0.5, 0.4], vol: [0.16, 0.7, 0.72, 0.5], sm: [0.7, 0.9], isle: 1, crys: 0, birds: 1 },
    ];
    const V = {}, PX = {}; for (const key of Object.keys(PL[0])) { const v = PL[0][key], n = Array.isArray(v) ? v.length : 1; PX['p_' + key] = V[key] = { value: n === 1 ? v : n === 2 ? new T.Vector2(...v) : n === 3 ? new V3(...v) : new V4(...v) }; }
    const DECL = Object.keys(V).map((n) => { const v = V[n].value; return `uniform ${typeof v === 'number' ? 'float' : v.isVector2 ? 'vec2' : v.isVector3 ? 'vec3' : 'vec4'} p_${n};`; }).join(' ');
    const target = (w, h, wrap = false, type = HF) => new T.WebGLRenderTarget(w, h, { type, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, wrapS: wrap ? T.RepeatWrapping : T.ClampToEdgeWrapping, wrapT: T.ClampToEdgeWrapping, depthBuffer: false });
    // Paints rows a to b of a picture (all of it without a and b).
    const paint = (m, to, a = 0, b = to.height, layer) => { q.m.material = m; to.scissorTest = true; to.scissor.set(0, a, to.width, b - a); R.setRenderTarget(to, layer); R.render(q.s, q.cam); };

    // ---- The block of noise the clouds are cut from. r: billows, g: small ones for the edges.
    const vol = new T.WebGL3DRenderTarget(64, 64, 64, { depthBuffer: false });
    Object.assign(vol.texture, { format: T.RGBAFormat, type: T.UnsignedByteType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, wrapR: T.RepeatWrapping });
    {
      const m = flat(`uniform float z;
        vec3 h3(vec3 p, float per) { p = floor(mod(p + .5, per)); p = fract(p * vec3(.1031, .1030, .0973) + .013); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
        float worley(vec3 p, float per) { p *= per; vec3 i = floor(p), f = fract(p); float d = 1.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 g = vec3(x, y, z), r = g + h3(i + g, per) - f; d = min(d, dot(r, r)); } return 1. - sqrt(d); }
        float grad(vec3 p, float per) { p *= per; vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.); float s = 0.; for (int x = 0; x <= 1; x++) for (int y = 0; y <= 1; y++) for (int z = 0; z <= 1; z++) { vec3 g = vec3(x, y, z), w = mix(1. - u, u, g); s += w.x * w.y * w.z * dot(h3(i + g, per) * 2. - 1., f - g); } return s; }
        void main() { vec3 p = vec3(vUv, z); float n = grad(p, 4.) + grad(p, 8.) * .5 + grad(p, 16.) * .25; n = clamp(n * .75 + .5, 0., 1.);
          float w = worley(p, 4.) * .6 + worley(p, 8.) * .28 + worley(p, 16.) * .12, e = worley(p, 6.) * .62 + worley(p, 12.) * .38;
          gl_FragColor = vec4(clamp((w + (n - .5) * .55 - .22) * 1.7, 0., 1.), e, n, 1.); }`, { z: { value: 0 } });
      for (let i = 0; i < 64; i++) { m.uniforms.z.value = (i + 0.5) / 64; paint(m, vol, 0, 64, i); } m.dispose();
    }

    // ---- The mountains, seen from above. One picture holds a strip 16 long (it repeats) and 2 deep, the volcano's is 3 by 2 with its middle at (1.5, 1.45).
    // Height first, with gullies that run down the slopes, then the light: r height, g how open it is, b sunlight with shadows, a steepness (volcano: where the lava runs).
    const TW = 2048, TH = 256, bare = target(TW, TH, true), land = [], VOLCANO = 5;
    const rise = flat(`uniform int kind; const float P = 6.28318;
      vec2 h2(vec2 p, float per) { p.x = floor(mod(p.x + .5, per)); vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973) + .031); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
      float vn(vec2 p, float per) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(h2(i, per).x, h2(i + vec2(1, 0), per).x, f.x), mix(h2(i + vec2(0, 1), per).x, h2(i + vec2(1, 1), per).x, f.x), f.y); }
      float fbm(vec2 p, float per, int n) { float s = 0., a = .5, t = 0.; for (int i = 0; i < 7; i++) { if (i >= n) break; s += a * vn(p, per); t += a; a *= .5; p = p * 2. + vec2(0., 7.3); per *= 2.; } return s / t; }
      float ridge(vec2 p, float per, int n) { float s = 0., a = .5, t = 0., w = 1.; for (int i = 0; i < 6; i++) { if (i >= n) break; float r = 1. - abs(vn(p, per) * 2. - 1.); r *= r * w; w = clamp(r * 2., 0., 1.); s += a * r; t += a; a *= .5; p = p * 2. + vec2(0., 3.7); per *= 2.; } return s / t; }
      // Stripes that run along dir, cell by cell: water's way down.
      vec3 gully(vec2 p, vec2 dir, float per) { vec2 i = floor(p), f = fract(p); vec3 s = vec3(0.); float t = 0.; for (int x = -1; x <= 2; x++) for (int y = -1; y <= 2; y++) { vec2 o = vec2(x, y), r = f - o - h2(i + o, per) * .5; float w = exp(-dot(r, r) * 2.), m = dot(r, dir) * P; t += w; s += vec3(cos(m), -sin(m) * dir * P) * w; } return s / t; }
      float base(vec2 p) {
        if (kind == ${VOLCANO}) { vec2 d = p - vec2(1.5, 1.45); float a = fbm(d * 2.3 + 9., 999., 3) - .5, r = length(d) * (1. + a * .28); float c = pow(max(0., 1. - r / 1.36), 1.75) * 1.62; float rim = .1 + a * .03; return r < rim ? c - (rim - r) * 2.2 : c; }
        float big = fbm(p * .5 + vec2(0., 5.), 8., 2), e = smoothstep(.02, .75, p.y) * smoothstep(2., 1.35, p.y) * mix(.38, 1.2, smoothstep(.3, .66, vn(vec2(p.x * .5, 3.5), 8.) * .75 + vn(vec2(p.x, 9.5), 16.) * .25));
        if (kind == 0) { float f = fbm(p * vec2(1., .8), 16., 4) * .75 + big * .25; float m = smoothstep(.45, .475, f) * .42 + smoothstep(.53, .55, f) * .42 + smoothstep(.61, .63, f) * .36; return (m + f * .5 + ridge(p, 16., 4) * .22) * e; }
        if (kind == 1) { float h = 0.; for (int o = 0; o < 2; o++) { vec2 g = p * (o == 0 ? 1. : 2.5); float per = o == 0 ? 16. : 40.; vec2 i = floor(g); for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) { vec2 c = i + vec2(x, y), r = h2(c, per), r2 = h2(c + 31., per); vec2 d = g - c - r; d.x += r2.x * .3 * d.y; float n = max(abs(d.x) * 1.15, max(abs(d.x * .5 + d.y * .87), abs(d.x * .5 - d.y * .87))); float k = (o == 0 ? 1.5 : .62) * (.35 + r2.y * .9); h = max(h, k - n * (o == 0 ? 2.2 : 1.7) * (.7 + r2.x * .8)); } } return (h * (.55 + big * .9) + .1 + ridge(p, 16., 4) * .22) * e; }
        if (kind == 2) { float h = 0.; vec2 g = p * .75, i = floor(g); for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) { vec2 c = i + vec2(x, y), r = h2(c, 12.), r2 = h2(c + 17., 12.); float d = length(g - c - r) * (1. + (vn(p * 2., 32.) - .5) * .3), k = .45 + r2.x * .9, v = k * pow(max(0., 1. - d / 1.25), 1.6) * 1.5; float rim = .1; if (d < rim) v -= (rim - d) * 3.; h = max(h, v); } return (h + ridge(p, 16., 4) * .4 * big + .06) * e; }
        if (kind == 3) { float r = ridge(p * vec2(1., .9), 16., 5); return (pow(max(r, 0.), 1.15) * 1.65 * (.45 + big) + .06) * e; }
        float h = 0.; for (int o = 0; o < 2; o++) { vec2 g = p * (o == 0 ? 1. : 2.), i = floor(g); float per = o == 0 ? 16. : 32.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 c = i + vec2(x, y), r = h2(c, per), r2 = h2(c + 7., per); float d = length((g - c - r) * vec2(1., .8)) * (1. + (vn(p * 5., 80.) - .5) * .7), w = (o == 0 ? .2 : .14) + r2.x * .2; h = max(h, smoothstep(w, w * .25, d) * (.35 + r2.y * .85) * (o == 0 ? 1.35 : .6)); } } return (h * (.4 + big) + ridge(p * .5, 8., 5) * .5) * e;
      }
      void main() {
        vec2 p = vUv * ${'(kind == ' + VOLCANO + ' ? vec2(3., 2.) : vec2(16., 2.))'}; float per = kind == ${VOLCANO} ? 9999. : 16., h = base(p), e = .012; vec2 g = vec2(base(p + vec2(e, 0.)) - h, base(p + vec2(0., e)) - h) / e;
        float cut = kind == 0 ? .5 : kind == 1 ? .22 : kind == 4 ? .6 : 1.; vec3 s = vec3(0.); vec2 dir = vec2(-g.y, g.x) * .55; float a = .085 * cut * smoothstep(.0, .35, h), f = 3.;
        for (int i = 0; i < 5; i++) { vec2 d = dir + vec2(-s.z, s.y) * .5; float l = length(d); d *= min(1., 1.6 / max(l, .001)); vec3 r = gully(p * f, d, per * f) * vec3(1., f, f); s += r * a; a *= .52; f *= 2.; }
        float amt = smoothstep(.05, .7, length(g)); gl_FragColor = vec4(h + s.x * amt, s.x, 0., 1.);
      }`, { kind: { value: 0 } });
    const lit = flat(`uniform sampler2D t; uniform vec2 px; uniform vec3 sun; uniform int kind; uniform vec2 size;
      float H(vec2 u) { return texture2D(t, u).r; }
      void main() { vec4 c = texture2D(t, vUv); float h = c.r; vec2 e = px, g = vec2(H(vUv + vec2(e.x, 0.)) - H(vUv - vec2(e.x, 0.)), H(vUv + vec2(0., e.y)) - H(vUv - vec2(0., e.y))) / (2. * e * size); vec3 n = normalize(vec3(-g.x, 1., -g.y));
        float sh = 1., o = 0.; vec2 d = sun.xz; for (int i = 1; i <= 24; i++) { float l = .012 * float(i) * (1. + float(i) * .09); float y = H(vUv + d * l / size) - h - sun.y * l; sh = min(sh, 1. - smoothstep(0., .012 + l * .16, y)); }
        for (int i = 0; i < 8; i++) { float a = float(i) * .785 + .3; vec2 r = vec2(cos(a), sin(a)); o += clamp((H(vUv + r * .03 / size) - h) / .03, 0., 1.6) + clamp((H(vUv + r * .1 / size) - h) / .1, 0., 1.6); }
        float ao = 1. / (1. + o * .16), way = n.y; if (kind == ${VOLCANO}) { vec2 q = vUv * size - vec2(1.5, 1.45); float r = length(q), a = atan(q.x, -q.y), wide = .05 + .1 * smoothstep(.1, 1.2, r); way = 0.;
          for (int i = 0; i < 6; i++) { float f = float(i), b = -1.25 + f * .5 + sin(f * 7.) * .16 + sin(r * (5. + f) + f * 3.) * .09 * r, end = .45 + .75 * fract(f * .618 + .2); way = max(way, smoothstep(wide / max(r, .1) * (.36 + .3 * fract(f * .37)), 0., abs(a - b)) * smoothstep(end, end * .35, r)); } way *= smoothstep(.5, -.7, c.g / .05) * .75 + .25; way = max(way, smoothstep(.105, .075, r)); }
        gl_FragColor = vec4(h, ao * (.8 + .2 * smoothstep(-.1, .1, c.g)), max(dot(n, sun), 0.) * sh, way); }`, { t: { value: null }, px: { value: new T.Vector2() }, sun: { value: new V3() }, kind: { value: 0 }, size: { value: new T.Vector2() } });
    const VW = 1024, VH = 680, vbare = target(VW, VH);
    // Paints n more rows of a place's mountains. true when they are done.
    function terrain(i, n = 1e9) {
      const v = i === VOLCANO, l = land[i] || (land[i] = { rt: v ? target(VW, VH) : target(TW, TH, true), row: 0 }), h = l.rt.height; if (l.row >= h * 2) return true;
      const from = v ? vbare : bare; if (l.row && from.of !== i) l.row = 0; from.of = i; rise.uniforms.kind.value = lit.uniforms.kind.value = i;
      while (n > 0 && l.row < h * 2) {
        const a = l.row % h, b = Math.min(h, a + n);
        if (l.row < h) paint(rise, from, a, b);
        else { const s = v ? PL[0].light : PL[i].light; lit.uniforms.t.value = from.texture; lit.uniforms.px.value.set(1 / l.rt.width, 1 / h); lit.uniforms.size.value.set(v ? 3 : 16, 2); lit.uniforms.sun.value.set(s[0], s[1], -s[2]).normalize(); paint(lit, l.rt, a, b); }
        l.row += b - a; n -= b - a;
      }
      if (l.row < h * 2) return false; if (v) vbare.dispose(); return true;
    }

    // ---- The clouds: a walk through a layer of real clouds. r: sunlight, g: light from the sky, b: light from below, a: what shines through.
    const cu = { ...U, ...PX, uVol: { value: vol.texture }, box: { value: new V4() }, sunS: { value: new T.Vector2() }, drift: { value: new V3() }, steps: { value: 40 }, rough: { value: 1 }, lens: { value: 1.9 } };
    const CLOUD_E = 'uniform float lens; float up(float y) { return (y + .105) * lens; }';
    const cloudM = flat(`precision highp sampler3D; uniform sampler3D uVol; uniform sampler2D uNoise; uniform vec4 box; uniform vec2 sunS; uniform vec3 drift; uniform float steps, rough; ${DECL} ${CLOUD_E}
      vec3 sunL;
      // How thick the cloud is at p; below 0: how far it is from being one.
      float cloud(vec3 p, bool fine) {
        float h = (p.y - p_cl.y) / (p_cl.z - p_cl.y); if (h < 0. || h > 1.) return -.3; vec3 w = p + drift; float g = textureLod(uNoise, w.xz * .03, 3.).r;
        float away = p.x / max(p.z, .1) - sunS.x, cover = p_cl.x + (g - .5) * 2.2 - .16 * exp(-away * away * 60.); if (cover < .02) return -.3; w.y /= lens; vec4 n = texture(uVol, w * p_cl.w); float top = clamp(cover * 1.1, .12, 1.), d = n.r - 1. + min(cover, .86) * smoothstep(-.02, .14 + .3 * p_storm, h) * (1. - smoothstep(top * .3, top, h)); if (d <= -.12) return d;
        if (fine) { float e = mix(texture(uVol, w * p_cl.w * 3.7 + .4).g, texture(uVol, w * p_cl.w * 10.3 + .1).g, .36 * smoothstep(5., 1.5, p.z)); d -= (1. - mix(1. - e, e, smoothstep(.0, .3, h))) * .25 * smoothstep(9., 2., p.z); } return d;
      }
      void main() {
        vec2 s = box.xy + vUv * box.zw; float e = up(s.y); vec3 v = vec3(s.x, max(e, .012), 1.); sunL = normalize(vec3(sunS.x, up(sunS.y), 1.)); float c = dot(normalize(v), sunL); vec3 L = normalize(sunL * vec3(1., 1., .6) + vec3(0., .5, 0.)); vec4 o = vec4(0., 0., 0., 1.);
        float t0 = max(p_cl.y / v.y, .3), t1 = min(p_cl.z / v.y, 9.);
        if (t1 > t0) {
          float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), t = t0 + j * (.006 + .006 * t0), was = t, ph = .1 + .06 / pow(max(1.29 - 1.2 * c, 0.), 1.5);
          for (float i = 0.; i < steps; i++) {
            if (t > t1 || o.a < .02) break; vec3 p = v * t; float d = cloud(p, true);
            if (d > 0. && was < t) { float lo = was, hi = t; for (int k = 0; k < 4; k++) { float m = (lo + hi) * .5; if (cloud(v * m, true) > 0.) hi = m; else lo = m; } t = hi; p = v * t; d = max(cloud(p, true), .0001); }
            float dt = rough * (.014 + .015 * t) * (d < 0. ? 1. + min(-d, .3) * 5. : 1.);
            if (d > 0.) { float k = min(d * 6., 1.) * p_thick * 26.; float f = max(cloud(p + L * .06, false), 0.) * .07 + max(cloud(p + L * .16, false), 0.) * .12 + max(cloud(p + L * .34, false), 0.) * .22 + max(cloud(p + L * .7, false), 0.) * .4; f *= 38.;
              float sh = exp(-f * 1.1) * .82 + exp(-f * .22) * .18, h = (p.y - p_cl.y) / (p_cl.z - p_cl.y), a = 1. - exp(-k * dt), z = o.a * a * exp(-max(t - 1.5, 0.) * .14);
              o.r += z * sh * ph * (.35 + .65 * (1. - exp(-d * 14.))); o.g += z * (.25 + .75 * smoothstep(.0, .6, h)) * (.55 + .45 * exp(-f * .5)); o.b += z * exp(-max(h, 0.) * mix(3., 10., p_storm)) * exp(-max(cloud(p - vec3(0., .17, 0.), false), 0.) * 7.) * 1.5; o.a *= 1. - a * exp(-max(t - 3., 0.) * .2) * smoothstep(9., 6., t);
            }
            was = d > 0. ? 99. : t; t += dt;
          }
        }
        // Thin streaks of ice, high up behind them.
        if (p_cir > .01) { float t = 1.3 / max(e, .05); vec2 w = vec2(s.x * t, t) + drift.xz * .6; w = mat2(.88, .47, -.47, .88) * w; vec2 wa = vec2(texture2D(uNoise, w * .07).r, texture2D(uNoise, w * .07 + .5).r) - .5; float m = texture2D(uNoise, w * .055 + .2).r, n = texture2D(uNoise, w * vec2(.12, .3) + wa * .22).r, n2 = texture2D(uNoise, w * vec2(.5, 1.1) + wa * .5).r; float a = smoothstep(.34, .8, n * .65 + n2 * .35) * smoothstep(.42, .62, m) * p_cir * smoothstep(9., 3., t); o.r += o.a * a * (.06 + .035 / pow(max(1.29 - 1.2 * c, 0.), 1.5)); o.g += o.a * a * .4; o.a *= 1. - a * .5; }
        gl_FragColor = o;
      }`, cu);
    const CS = { sets: null, key: '', row: 0, start: 0, at: -99, off: 0, hurry: 0 }, CYCLE = 1.3;

    // ---- Looking all of that up.
    const L3 = { volK: { value: 1 }, cA: { value: null }, cB: { value: null }, bA: { value: new V4() }, bB: { value: new V4() }, cK: { value: 0 }, wA: { value: 0 }, wB: { value: 0 }, sunS: { value: new T.Vector2() }, lens: cu.lens, sunK: { value: 1 }, uTop: { value: 0.16 }, uSide: { value: 0.5 }, smoke: { value: null }, smBox: { value: new V4() }, beams: { value: null }, boxS: { value: new V4() }, vent: { value: new V4() }, bolt: { value: new V4() }, boltT: { value: 0 }, fine: { value: 1 } };
    const LOOK = `uniform sampler2D cA, cB, smoke, beams; uniform vec4 bA, bB, smBox, boxS, vent, bolt; uniform float cK, wA, wB, sunK, uTop, uSide, boltT, fine, volK; uniform vec2 sunS; ${DECL} ${CLOUD_E}
      vec4 clouds(vec2 s) { float e = max(up(s.y), .06) * 1.7; vec2 a = (s + vec2(wA * e, 0.) - bA.xy) / bA.zw, b = (s + vec2(wB * e, 0.) - bB.xy) / bB.zw; vec4 c = mix(texture2D(cA, a), texture2D(cB, b), cK); return mix(vec4(0., 0., 0., 1.), c, smoothstep(-.09, .0, s.y)); }
      vec3 skyBase(vec2 s) {
        float h = (s.y + .1) / (uTop + .1); vec3 c = mix(p_s2, mix(p_s1, p_s0, smoothstep(.25, 1.05, h)), smoothstep(-.1, .55, h)); vec2 d = (s - sunS) * vec2(1., 1.3); float r = length(d);
        c = mix(c * vec3(.78, .72, .9), c, exp(-max(0., abs(d.x) - .05) * 2.2)); c += p_glow * sunK * (.12 * exp(-r * 7.) + .4 * exp(-r * 26.)); return c;
      }
    `;
    const STARS = `
      // The haze the mountains stand in: the sky's colour higher up, the place's own lower down, with slow clouds in it.
      vec3 fogOn(vec2 s, vec3 c) { return mix(p_haze, c, sat(.42 + s.y * 3.4)) * mix(1., .5, smoothstep(-.2, -.55, s.y)) * (.72 + .56 * texture2D(uNoise, vec2(s.x * .5 + uCam.x * .00006 + uT * .0011, s.y * 1.3 - uT * .0005)).r); }
      vec3 fogAt(vec2 s) { return fogOn(s, skyBase(vec2(s.x, max(s.y, -.03)))); }

      vec2 hh(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
      float stars(vec2 s, float n, float px) { vec2 g = s * n, i = floor(g), r = hh(i), r2 = hh(i + 71.); vec2 d = (fract(g) - .15 - r * .7) / n; float m = pow(max(r2.x, 0.), 7.), w = px * (.75 + m * .9); return exp(-dot(d, d) / (w * w)) * (.12 + 2.6 * m) * (.75 + .35 * sin(uT * (1.5 + r2.y * 4.) + r.x * 40.)); }
      vec3 skyAll(vec2 s) {
        vec3 c = mix(skyBase(s), fogAt(s), smoothstep(.0, -.1, s.y)); vec4 q = clouds(s), b = texture2D(beams, (s - boxS.xy) / boxS.zw); vec3 far = vec3(0.);
        if (p_stars > .02) { float up1 = smoothstep(-.06, .12, s.y) * p_stars, px = .00052 + uSide * .0006; far += (stars(s, 34., px) * vec3(1., .93, .86) + (fine > .5 ? stars(s + 3.3, 62., px * .85) * .6 : 0.) * vec3(.8, .9, 1.1)) * up1;
          if (p_milky > .02) { vec2 m = vec2(s.x * .8 + s.y * .6 - .02, s.y * .8 - s.x * .6 - .13); float w = exp(-m.y * m.y * 90.), n = texture2D(uNoise, m * vec2(1.1, 1.7) + .3).r, l = texture2D(uNoise, m * vec2(2.3, 5.) + .1).r; float o = w * smoothstep(.25, .8, n) * (1. - .85 * smoothstep(.42, .66, l) * exp(-m.y * m.y * 420.)); far += (vec3(.07, .085, .2) * o + vec3(.16, .1, .17) * o * o + stars(s + 7.7, 130., px * .7) * o * vec3(.7, .75, .9)) * p_milky * up1; } }
        far += b.gba * p_aurora; vec2 d = s - sunS; float r = length(d), m = r / p_disc;
        if (m < 1.6) { float o = smoothstep(1., 1. - .0011 / p_disc, m); vec3 f = p_disk; if (p_moon > .5) { vec2 u = d / p_disc; float z = sqrt(max(0., 1. - dot(u, u))); vec4 t = texture2D(uNoise, u * .17 + .3); f *= (.42 + .75 * smoothstep(.3, .62, t.r)) * (.86 + .14 * t.g) * (.35 + .65 * z) * smoothstep(-.9, .5, dot(vec3(u, z), vec3(.5, .35, .6))); c = mix(c, c * .3, o * sunK); } far += f * o * sunK; }
        c += far; float near = exp(-dot((s - vent.xy) * vec2(1., .8), (s - vent.xy) * vec2(1., .8)) * 55.);
        c = c * q.a + p_cSun * q.r * (sunK * .8 + .2) + p_cAmb * q.g + q.b * (p_cLow * .6 + uHot * .05 * p_vol.w * p_vol.w * (1. - .6 * p_moon) * near * volK * (1. + vent.w));
        if (boltT > .001) { vec2 e = s - bolt.xy; float g = exp(-dot(e, e) * bolt.z); c += vec3(.72, .7, 1.) * boltT * g * ((1. - q.a) * .16 + q.g * q.g * 2.6 + .03);
          if (bolt.w > .001 && s.y < bolt.y && s.y > -.12) { float x = bolt.x + (texture2D(uNoise, vec2(bolt.x * 7., s.y * .9)).r - .5) * .16 + (texture2D(uNoise, vec2(bolt.x * 9., s.y * 4.)).r - .5) * .05, m = abs(s.x - x); c += vec3(.8, .82, 1.2) * bolt.w * (smoothstep(.0011, .0003, m) * 7. + .0011 / (m + .002)) * smoothstep(bolt.y, bolt.y - .03, s.y); } }
        c += p_glow * b.r * sunK; vec2 u = (s - smBox.xy) / smBox.zw; if (u.x > 0. && u.x < 1. && u.y > 0. && u.y < 1.) { vec4 m = texture2D(smoke, u); float o = smoothstep(0., .1, u.x) * smoothstep(1., .75, u.x) * volK; /* smoke only while its mountain is there */ c = c * mix(1., m.a, o) + (p_cSun * (.42 * sunK + .06) * m.r + (p_cAmb * .7 + p_s2 * .05) * m.g + vec3(2.6, .52, .07) * m.b) * o; }
        return c;
      }`;
    const slope = 'vec2 s = (vW.xy - uCam.xy) / (uCam.z - vW.z);';
    const sky = k.add(new T.PlaneGeometry(1, 1), k.mat({ uniforms: { ...L3, ...PX }, head: '// fragment\n' + LOOK + STARS, after: 'w = vec4(uCam.x + pos.x * 40000., uCam.y + pos.y * 40000., uCam.z - 24000., 1.);', frag: slope + ' col = skyAll(s);', fog: false, depthWrite: false })); sky.renderOrder = 20;

    // ---- The smoke over the volcano: a widening column of billows, thicker further down, with fire in its foot. Channels as in the clouds.
    const sm = { rt: null, m: flat(`precision highp sampler3D; uniform sampler3D uVol; uniform float side2, uT, steps, side, rage; uniform vec4 smBox, vent; uniform vec2 p_sm;
      float puff(vec3 p, bool fine) { float y = max(p.y, 0.), r = (1. + y * .36 + smoothstep(0., 3., y) * .6) * p_sm.y, c = side * (y * .16 + y * y * .011); vec3 u = vec3((p.x - c) / r, log(1. + y * .3) / .3, p.z / r); float a = u.y * .5 * side; u.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * u.xz; float d = length(u.xz); if (d > 1.25) return 0.;
        vec3 w = vec3(u.x * .21, u.y * .16 - uT * .045, u.z * .21); vec4 n = texture(uVol, w); float v = n.r * .95 + .3 - d * d * .95 - y * .014 + .3 * exp(-y * .7); if (v <= 0.) return 0.; if (fine) v -= (1. - texture(uVol, w * 3.1 + vec3(0., -uT * .02, n.b * .2)).g) * .5 * (1. - min(v, 1.)); return clamp(v * 2.6, 0., 1.); }
      void main() { vec2 s = smBox.xy + vUv * smBox.zw, q = (s - vent.xy) / vent.z; vec4 o = vec4(0., 0., 0., 1.); if (q.y > -1.) {
          float y = max(q.y, 0.), W = 1.25 * (1.6 + y * .36) * p_sm.y, c = side * (y * .16 + y * y * .011), x = abs(q.x - c);
          if (x < W) { float z1 = sqrt(W * W - x * x), dz = 2. * z1 / steps, j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), z = -z1 + dz * j, thin = exp(-y * .035) * p_sm.x * smoothstep(-1., .4, q.y);
            for (float i = 0.; i < steps; i++) { vec3 p = vec3(q, z); float d = puff(p, true); if (d > .01) { float r = (1.5 + y * .36) * p_sm.y, a = 1. - exp(-d * thin * dz * 4. / sqrt(r)), b = puff(p - vec3(0., .55 * r, 0.) * .7, false), l = puff(p + vec3(side2, .5, .35) * .42 * r, false), k = o.a * a;
              o.r += k * exp(-l * 2.4) * (.4 + .6 * d); o.g += k * (.45 + .55 * (1. - l)); o.b += k * exp(-b * 1.7) * (exp(-y * .6) * 1.6 + exp(-y * .16) * .2) * (1. + rage); o.a *= 1. - a; if (o.a < .02) break; } z += dz; } } }
        gl_FragColor = o; }`, { uVol: cu.uVol, uT: U.uT, steps: { value: 14 }, side: { value: 1 }, side2: { value: 1 }, rage: { value: 0 }, smBox: L3.smBox, vent: L3.vent, p_sm: V.sm }) };

    // ---- Light shafts (r) and northern lights (gba).
    const bm = { rt: null, m: flat(`uniform float uT; uniform sampler2D uNoise; ${LOOK}
      void main() { vec2 s = boxS.xy + vUv * boxS.zw, d = (sunS - s) / 22.; float r = length(sunS - s), j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), b = 0., w = 1., t = 0.; vec2 p = s + d * j; for (int i = 0; i < 22; i++) { b += clouds(vec2(p.x, max(p.y, -.055))).a * w; t += w; w *= .97; p += d; } b /= t; vec4 o = vec4(b * b * (exp(-r * 6.) * .3 + .03 * exp(-r * 1.5)), 0., 0., 0.);
        // Four curtains, one behind the other: each hangs along a winding line far away.
        if (p_aurora > .01) { vec3 a = vec3(0.); float H = (uTop + .1) * 7.5; for (int i = 0; i < 4; i++) { float k = float(i), z0 = 6. + k * 1.15, z = z0, x = 0.; for (int m = 0; m < 3; m++) { x = s.x * z + k * 3.7; z = z0 + 1.25 * sin(x * .62 + uT * .045 + k * 2.1) + .55 * sin(x * 1.45 - uT * .06 + k) + .2 * sin(x * 3.7 + uT * .11); }
          float h = ((s.y + .1) * z - 1.) / H, r1 = texture2D(uNoise, vec2(x * .07 + uT * .0022, k * .31)).r, r2 = texture2D(uNoise, vec2(x * .55 + uT * .006, k * .21 + h * .03)).r, r3 = texture2D(uNoise, vec2(x * 1.7 - uT * .01, k * .11 + h * .05)).r; if (h < 0.) continue;
          a += smoothstep(0., .045, h) * exp(-h * 2.7) * smoothstep(.32, .62, r1) * (.25 + 1.5 * smoothstep(.36, .7, r2 * .65 + r3 * .35)) * mix(mix(mix(vec3(.9, .25, .5), vec3(.1, 1., .42), smoothstep(.0, .07, h)), vec3(.05, .62, .85), smoothstep(.12, .5, h)), vec3(.5, .14, .9), smoothstep(.4, .95, h)); } o.gba = a * .3; }
        gl_FragColor = o; }`, { ...L3, ...PX, uT: U.uT, uNoise: U.uNoise }) };

    // ---- The mountains in the picture: three ranges and the volcano, one mesh, from front to back.
    // Where they are: z of the front edge, depth and size (units for 1 in the pictures of the ground), and how much of the width is shown.
    const RANGE = [{ z: -3300, s: 620, n: 210, m: 15, u: 0.13, h: 0.92 }, { z: -5900, s: 1050, n: 200, m: 15, u: 0.47, h: 0.98 }, { z: -9300, s: 1650, n: 88, m: 40, u: 0, h: 1 }, { z: -11600, s: 1500, n: 170, m: 12, u: 0.8, h: 1.06 }];
    const GROUND = 1330, rgeo = new T.BufferGeometry(); { const p = [], ix = []; RANGE.forEach((r, l) => { const o = p.length / 3; for (let j = 0; j <= r.m; j++) for (let i = 0; i <= r.n; i++) p.push(i / r.n, l === 2 ? j / r.m * 0.78 : j / r.m * 0.86, l); for (let j = 0; j < r.m; j++) for (let i = 0; i < r.n; i++) { const a = o + j * (r.n + 1) + i, b = a + r.n + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); } }); rgeo.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); rgeo.setIndex(p.length / 3 > 65535 ? new T.BufferAttribute(new Uint32Array(ix), 1) : new T.BufferAttribute(new Uint16Array(ix), 1)); }
    const mu = { ...L3, ...PX, terr: { value: null }, volc: { value: null }, ly: { value: RANGE.map(() => new V4()) }, lz: { value: RANGE.map((r) => new V4(r.z, r.s, r.h, r.u)) }, show: { value: new T.Vector2(1, 1) }, foot: { value: 0 }, hurl: { value: 0 } };
    const range = k.add(rgeo, k.mat({ uniforms: mu, fog: false,
      head: `uniform sampler2D terr, volc; uniform vec4 ly[4], lz[4]; uniform vec2 show; uniform float foot, hurl; varying vec4 vT;
        // fragment
        ` + LOOK + STARS,
      vert: `int l = int(position.z + .5); vec4 A = ly[l], B = lz[l]; vec2 u; nor = vec3(0., 0., 1.); pos.x = A.x + position.x * A.y; pos.z = B.x - position.y * 2. * B.y;
        if (l == 2) { u = vec2(B.w > .5 ? 1. - position.x : position.x, position.y); vec4 t = textureLod(volc, u, 0.); pos.y = t.r * B.y * B.z * A.z; } else { u = vec2(pos.x / (16. * B.y) + B.w, position.y); vec4 t = textureLod(terr, u, 0.); float a = (pos.x - ly[2].x) / ly[2].y - .5; pos.y = t.r * B.y * B.z * (l == 3 ? 1. - .62 * exp(-a * a * 14.) : l == 1 ? 1. - .4 * exp(-a * a * 16.) : 1.); } vT = vec4(u, position.z, pos.y); pos.y += foot + A.w;`,
      frag: `${slope} int l = int(vT.z + .5); vec4 A = ly[l], B = lz[l], t = l == 2 ? texture2D(volc, vT.xy) : texture2D(terr, vT.xy); vec2 g = vT.xy * (l == 2 ? vec2(3., 2.) : vec2(16., 2.)); float hi = vT.w / (B.y * B.z);
        vec4 f = texture2D(uNoise, g * .9 + vec2(0., hi * .7)), r2 = texture2D(uNoise, g * 3.1 + vec2(hi * .5, hi * 2.)); vec3 alb = mix(p_mtA, p_mtB, f.g * .7 + r2.g * .5 - .1); vec4 b = texture2D(uBump, g * 1.7 + hi * .3) * 2. - 1.; float sun = t.b * (.6 + .8 * r2.g) * clamp(1. + dot(b.rg, vec2(p_light.x, -p_light.z)) * 1.1 + dot(b.ba, vec2(p_light.x, -p_light.z)) * .5, 0., 2.2) + max(0., dot(b.rg, vec2(p_light.x, -.3))) * .06 * t.g, open = t.g * (.7 + .5 * f.a);
        if (p_snow > .01 && l != 2) { float w = smoothstep(.62, .3, abs(1. - t.a) + (r2.r - .5) * .7 - hi * .22 * p_snow) * smoothstep(.1, .5, hi + p_snow * .25) * p_snow; alb = mix(alb, vec3(.62, .72, .85) * (p_mtB / dot(p_mtB, vec3(.3333)) * .3 + .7), w); }
        if (p_snow < -.01 && l != 2) alb = mix(alb, mix(vec3(.05, .1, .03), vec3(.2, .24, .07), r2.r), smoothstep(.34, .62, t.a + (r2.r - .5) * .5) * -p_snow);
        col = alb * (p_mtSun * sun + p_mtAmb * open + p_mtLow * exp(-hi * 3.2) * open);
        if (l == 2) { vec2 q = g - vec2(1.5, 1.45); float d = length(q), a = atan(q.x, -q.y); float w = texture2D(uNoise, vec2(a * .8, d * 1.1 - uT * .012)).r * .6 + texture2D(uNoise, vec2(a * 2.6, d * 2.6 - uT * .03)).g * .6, m = t.a * p_vol.w; float o = smoothstep(.3, .8, m * (.62 + w * .9)); col = mix(col, vec3(.02, .01, .01), smoothstep(.1, .5, m) * .7); col += uHot * o * (.16 + 1.5 * w * w * w) * (1. + hurl * .5) + uHot * vec3(.2, .13, .1) * smoothstep(.0, .6, m) * .7; col += uHot * vec3(.3, .2, .15) * exp(-max(0., d - .06) * 11.) * open * (1. + hurl); }
        float far = uCam.z - vW.z, h = max(0., vT.w), mist = texture2D(uNoise, vec2(vW.x * .00009 + uT * .0012, vW.z * .00008 + h * .0002)).r; vec3 fog = skyBase(vec2(s.x, max(s.y, -.03)));
        float thin = min(1. - exp(-(far - 1700.) * .00013 * p_thick), l == 2 ? .6 : .84), low = exp(-h / (l < 1 ? 170. : l < 2 ? 300. : 420.) * (1.6 - mist)); low = mix(low, 1., smoothstep(-.17, -.235, s.y)); col = mix(col, fog, thin); col = mix(col, fogOn(s, fog), low); col += p_glow * texture2D(beams, (s - boxS.xy) / boxS.zw).r * sunK * .6;
        float v = l == 2 ? show.x : l == 3 ? show.x : show.y; if (v < .995) col = mix(skyAll(s), col, v);` }));
    range.renderOrder = 10;


    // ---- Shapes made by hand: a floating island with a temple, a bunch of crystals, a bird.
    // Each corner has a place, a normal and what it is made of (uv.x): 0 rock, 1 grass, 2 stone, 3 gold, 4 water, 5 leaves.
    function solid() {
      const P = [], N = [], C = [], face = (a, b, c, m) => { const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; for (const p of [a, b, c]) { P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); C.push(m, 0); } };
      const o = {
        face, quad: (a, b, c, d, m) => { face(a, b, c, m); face(a, c, d, m); },
        // Rings of points on top of each other: at(i, j) gives a point, smooth: soft normals.
        skin(n, m, at, mat, smooth) {
          const g = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) g.push(at(i % n, j)); const v = (i, j) => g[j * (n + 1) + i], from = P.length;
          for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const k = typeof mat === 'function' ? mat(j) : mat; o.quad(v(i, j), v(i, j + 1), v(i + 1, j + 1), v(i + 1, j), k); }
          if (smooth) { const sum = new Map(), key = (i) => P[i].toFixed(3) + P[i + 1].toFixed(3) + P[i + 2].toFixed(3); for (let i = from; i < P.length; i += 3) { const k = key(i), s = sum.get(k) || [0, 0, 0]; s[0] += N[i]; s[1] += N[i + 1]; s[2] += N[i + 2]; sum.set(k, s); } for (let i = from; i < P.length; i += 3) { const s = sum.get(key(i)), l = Math.hypot(...s) || 1; N[i] = s[0] / l; N[i + 1] = s[1] / l; N[i + 2] = s[2] / l; } }
        },
        // A box (or a piece of a pyramid, when the top is smaller): middle of the foot, half sizes, height, size of the top.
        box(x, y, z, a, b, h, t, m) { const q = (s, u, v) => [x + s * a * (v ? t : 1), y + v * h, z + u * b * (v ? t : 1)], c = [[-1, 1], [1, 1], [1, -1], [-1, -1]]; for (let i = 0; i < 4; i++) { const d = c[i], e = c[(i + 1) % 4]; o.quad(q(d[0], d[1], 0), q(e[0], e[1], 0), q(e[0], e[1], 1), q(d[0], d[1], 1), m); } o.quad(q(-1, 1, 1), q(1, 1, 1), q(1, -1, 1), q(-1, -1, 1), m); },
        post(x, y, z, a, h, n, m, t = 1) { o.skin(n, 1, (i, j) => [x + Math.sin(-i / n * TAU) * a * (j ? 1 : t), y + (j ? 0 : h), z + Math.cos(i / n * TAU) * a * (j ? 1 : t)], m, true); },
        done() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(N), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(C), 2)); return g; },
      }; return o;
    }
    const wob = (a, b, s) => { const i = Math.floor(a), j = Math.floor(b), f = ease(a - i), g = ease(b - j), h = (x, y) => hash(((x % 24) + 24) % 24 + y * 57, s); return lerp(lerp(h(i, j), h(i + 1, j), f), lerp(h(i, j + 1), h(i + 1, j + 1), f), g) - 0.5; };
    const isle = solid(); {
      const prof = [[0, 0.1], [0.5, 0.09], [0.84, 0.03], [1, -0.05], [0.99, -0.16], [0.86, -0.34], [0.74, -0.52], [0.52, -0.8], [0.36, -1.05], [0.2, -1.34], [0.07, -1.6], [0, -1.72]], n = 24;
      isle.skin(n, prof.length - 1, (i, j) => { const [r, y] = prof[j], a = i / n * TAU, q = 1 + (j > 0 && j < 11 ? wob(i / n * 6, 3, 5) * 0.5 + wob(i / n * 12, 7, 5) * 0.34 * Math.min(1, j / 4) + wob(i / n * 24, y * 5 + 20, 6) * 0.28 : 0); const low = Math.max(0, j - 3) / 8; return [Math.sin(-a) * r * q * (1 + wob(i / n * 12, j * 0.6, 21) * low * 1.3) * 1.15 + wob(j * 0.9, 1, 8) * low * 0.5, y * (1 + (j > 3 ? wob(i / n * 12, 2, 9) * 0.9 : 0)), Math.cos(a) * r * q * 0.8]; }, (j) => (j < 3 ? 1 : 0), true);
      for (const [x, z, w, y, h] of [[-0.62, 0.1, 0.3, -0.12, 0.72], [0.56, 0.16, 0.34, -0.12, 0.95], [0.86, -0.05, 0.2, -0.06, 0.5], [-0.24, 0.34, 0.24, -0.3, 0.85], [0.2, 0.42, 0.2, -0.24, 0.55]]) isle.skin(8, 4, (i, j) => { const r = w * [1, 0.86, 0.6, 0.3, 0][j] * (1 + wob(i * 1.5, j + x * 20, 14) * 0.7), a = i / 8 * TAU; return [x + Math.sin(-a) * r + wob(j, x * 9, 15) * 0.2 * j / 4, y - h * [0, 0.2, 0.5, 0.78, 1][j], z + Math.cos(a) * r * 0.8]; }, 0, true);
      // The temple: steps, two rows of pillars, a roof of three tiers and a golden tip.
      isle.box(0.02, 0.06, 0, 0.46, 0.34, 0.06, 0.96, 2); isle.box(0.02, 0.12, 0, 0.4, 0.29, 0.05, 0.96, 2); for (let i = 0; i < 6; i++) for (const z of [0.21, -0.21]) isle.post(0.02 - 0.31 + i * 0.124, 0.17, z, 0.026, 0.24, 6, 2, 0.8);
      isle.box(0.02, 0.17, 0, 0.2, 0.13, 0.24, 1, 0); isle.box(0.02, 0.41, 0, 0.38, 0.28, 0.035, 1, 2); isle.box(0.02, 0.445, 0, 0.43, 0.33, 0.1, 0.62, 3); isle.box(0.02, 0.545, 0, 0.24, 0.18, 0.08, 1, 2); isle.box(0.02, 0.625, 0, 0.3, 0.23, 0.09, 0.5, 3); isle.box(0.02, 0.715, 0, 0.1, 0.08, 0.06, 1, 2); isle.box(0.02, 0.775, 0, 0.14, 0.11, 0.12, 0.08, 3); isle.post(0.02, 0.88, 0, 0.012, 0.1, 5, 3, 0.1);
      isle.post(-0.66, 0.03, 0.22, 0.035, 0.3, 6, 2, 0.85); isle.post(-0.8, 0.0, 0.02, 0.035, 0.17, 6, 2, 0.85); isle.post(0.72, 0.03, 0.2, 0.035, 0.24, 6, 2, 0.85);
      for (const [x, z, r, y] of [[-0.62, -0.2, 0.17, 0.2], [-0.5, -0.32, 0.13, 0.32], [0.68, -0.22, 0.19, 0.2], [0.84, -0.04, 0.12, 0.12]]) isle.skin(8, 4, (i, j) => { const e = (j / 4 - 0.5) * Math.PI, a = i / 8 * TAU, q = r * (1 + wob(i * 3, j + x * 9, 4) * 0.5); return [x + Math.sin(-a) * Math.cos(e) * q, y - Math.sin(e) * q * 0.72, z + Math.cos(a) * Math.cos(e) * q]; }, 5, true);
      for (let j = 0; j < 6; j++) { const y0 = -0.02 - j * 0.42, y1 = y0 - 0.42, w = 0.07 + j * 0.012, z = 0.8 + 0.05 * Math.min(j, 1); isle.quad([-0.36 - w, y1, z + 0.05], [-0.36 + w, y1, z + 0.05], [-0.36 + w, y0, z], [-0.36 - w, y0, z], 4); }
    }
    const gems = solid(); for (const [x, z, h, a, lx, lz] of [[0, 0, 1, 0.13, 0.02, 0], [0.2, 0.08, 0.7, 0.1, 0.32, 0.1], [-0.2, 0.06, 0.78, 0.11, -0.26, 0.08], [0.1, -0.14, 0.86, 0.1, 0.12, -0.2], [-0.36, 0.02, 0.44, 0.075, -0.62, 0.1], [0.38, 0.1, 0.4, 0.07, 0.7, 0.2], [0.02, 0.2, 0.42, 0.08, -0.06, 0.4]]) {
      const n = 6, at = (i, j) => { const y = [0, 0.78, 1][j] * h, r = [0.8, 1, 0][j] * a, t = i / n * TAU + x * 7; return [x + lx * y + Math.sin(-t) * r, y + (j === 1 ? hash(i, x * 50 + 9) * 0.1 * h : 0), z + lz * y + Math.cos(t) * r]; }; for (let i = 0; i < n; i++) { const p = [0, 1, 2].map((j) => [at(i, j), at((i + 1) % n, j)]); gems.quad(p[0][0], p[0][1], p[1][1], p[1][0], h); gems.face(p[1][0], p[1][1], p[2][0], h); }
    }
    const bird = solid(); for (const e of [-1, 1]) { const w = (x, y, z) => [x * e, y, z]; if (e > 0) { bird.face(w(0, 0, 0.2), w(0.55, 0, 0.1), w(0, 0, -0.18), 0); bird.face(w(0, 0, -0.18), w(0.55, 0, 0.1), w(0.62, 0, -0.1), 0); bird.face(w(0.55, 0, 0.1), w(1.25, 0, -0.22), w(0.62, 0, -0.1), 0); } else { bird.face(w(0, 0, 0.2), w(0, 0, -0.18), w(0.55, 0, 0.1), 0); bird.face(w(0, 0, -0.18), w(0.62, 0, -0.1), w(0.55, 0, 0.1), 0); bird.face(w(0.55, 0, 0.1), w(0.62, 0, -0.1), w(1.25, 0, -0.22), 0); } } bird.face([-0.07, 0, 0.42], [0.07, 0, 0.42], [0, 0.06, -0.5], 0); bird.face([0, -0.08, 0.1], [-0.07, 0, 0.42], [0, 0.06, -0.5], 0);
    // Light and haze for these: like the mountains.
    const lightDir = { value: new V3() }, extra = { ...L3, ...PX, lightDir };
    const FAR = `uniform vec3 lightDir;
      vec3 farLight(vec3 alb, vec3 n, float open) { return alb * (p_mtSun * sat(dot(n, lightDir)) * open + p_mtAmb * (.35 + .65 * sat(n.y * .5 + .5)) * open * 1.2 + p_mtLow * sat(-n.y * .7 + .2) * .35); }
      vec3 farHaze(vec3 c, vec2 s, float far, float k) { vec3 f = mix(p_haze, skyBase(vec2(s.x, max(s.y, -.02))), sat(.42 + s.y * 3.4)); return mix(c, f, clamp((1. - exp(-(far - 2200.) * .00013 * p_thick)) * k, 0., .86)); }`;
    const ISLES = 9, isles = k.add(isle.done(), k.mat({ uniforms: extra, fog: false, head: 'varying vec3 vP; varying float vM;\n// fragment\n' + LOOK + FAR, vert: 'vM = uv.x; vP = position; if ((vM > 1.5 && vM < 3.5 || vM > 4.5) && position.y > .05 && instanceColor.x < .5) pos = vec3(0.); if (vM > 3.5 && vM < 4.5 && instanceColor.y < .5) pos = vec3(0.);',
      frag: `${slope} int m = int(vM + .5); vec4 q = tri(vP * .9 + vC.z * 7., n), q2 = tri(vP * 2.7, n); vec3 alb; float open = .55 + .45 * q.g, glow = 0.;
        if (m == 4) { float y = -vP.y / 2.5, x = (vP.x + .36) / (.075 + .07 * y), w = texture2D(uNoise, vec2(vP.x * 9., vP.y * .22 + uT * .13)).r * .55 + texture2D(uNoise, vec2(vP.x * 23., vP.y * .5 + uT * .24)).r * .45; if (w < .3 + y * .4 + x * x * .24) discard; col = mix(p_mtSun * .16 + p_mtAmb * .8, skyBase(s), .25 + .5 * y) * (.8 + .5 * w); }
        else { n = bump(vP * .9 + vC.z * 7., n, .55, .25); float up2 = smoothstep(.35, .7, n.y + (q2.r - .5) * .6);
          if (m == 0) alb = mix(p_mtA * 1.1, p_mtB * 1.25, q.g * .8 + q2.g * .4 - .1), alb = mix(alb, vec3(.12, .16, .05), up2 * step(-.6, vP.y) * .8), open *= .55 + .45 * smoothstep(-1.4, .0, vP.y); else if (m == 1) alb = mix(vec3(.1, .17, .04), vec3(.26, .27, .08), q2.r); else if (m == 2) alb = vec3(.52, .45, .4) * (.55 + .6 * q2.g); else if (m == 3) { alb = vec3(.62, .3, .09) * (.6 + .5 * q2.g); glow = .3; } else alb = mix(vec3(.05, .11, .03), vec3(.2, .24, .06), q2.r + n.y * .3);
          col = farLight(alb, n, open); vec3 v = normalize(uCam - vW); col += p_mtSun * glow * alb * pow(sat(dot(reflect(-v, n), lightDir)), 6.) * 2.; col += (alb * .5 + .04) * p_glow * pow(max(1. - sat(dot(n, v)), 0.), 3.) * sat(n.y + .5) * .8; }
        col = farHaze(col, s, uCam.z - vW.z, .9); ` }), ISLES);
    const GEMS = 15, gem = k.add(gems.done(), k.mat({ uniforms: extra, fog: false, head: 'varying vec3 vP; varying float vM;\n// fragment\n' + LOOK + STARS + FAR, vert: 'vM = uv.x; vP = position;',
      frag: `${slope} vec3 v = normalize(uCam - vW); float nv = sat(dot(n, v)); vec4 q = texture2D(uNoise, vP.xy * vec2(1.3, .5) + n.xz * .3); vec3 r = refract(-v, n, .8); vec4 in1 = texture2D(uNoise, vP.xy * .8 + r.xy * .5); float edge = pow(max(1. - nv, 0.), 2.5), y = vP.y; col = vC * (.1 + .5 * in1.g * in1.g + .9 * in1.b * .5 + edge * .55) * (.35 + .9 * exp(-y * 1.6)) + p_mtAmb * .25; col += p_mtSun * mix(vec3(1.), vC, .55) * (sat(dot(n, lightDir)) * .1 + pow(sat(dot(reflect(-v, n), lightDir)), 18.) * .8) * (.35 + q.g);
        col = farHaze(col, s, uCam.z - vW.z, 1.); col = mix(col, fogAt(s), exp(-max(0., vP.y) * 5.5));` }), GEMS);
    const BIRDS = 17, birds = k.add(bird.done(), k.mat({ uniforms: { ...extra, flock: { value: new V4() } }, fog: false, side: T.DoubleSide, head: 'uniform vec4 flock;\n// fragment\n' + LOOK + FAR,
      vert: 'float ph = instanceMatrix[3].z, f = sin(uT * (5.5 + fract(ph) * 1.5) + ph * 6.); pos.y += abs(pos.x) * (f * .55 + .1) + pos.x * pos.x * -.12 * f; pos.x *= 1. - .16 * abs(f); pos = vec3(pos.z * .9 + pos.x * .35, pos.y, pos.x);', after: 'vec3 at = instanceMatrix[3].xyz; w = vec4(uCam + vec3(flock.x + at.x + sin(uT * .5 + at.z) * .004, flock.y + at.y + sin(uT * .8 + at.z * 3.) * .003, -1.) * flock.z, 1.); w.xyz += pos * flock.w * (.8 + .4 * fract(at.z * 7.)); w.z -= at.z * 40.;',
      frag: `${slope} col = mix(p_mtA * .25, skyBase(s), .22) + p_glow * .05;` }), BIRDS);
    const HOT = 56, blobs = k.add(new T.PlaneGeometry(2, 2), k.mat({ uniforms: { ...L3, hurlT: { value: 99 }, spot: { value: new V4() } }, fog: false, transparent: true, depthWrite: false, blending: T.AdditiveBlending, head: 'uniform float hurlT; uniform vec4 spot; varying float vHeat;',
      after: `float i = float(gl_InstanceID), r1 = fract(sin(i * 12.99) * 437.58), r2 = fract(sin(i * 78.23) * 937.1), r3 = fract(sin(i * 39.42) * 137.7); bool big = i < 34.; float t = big ? hurlT - r3 * .5 : mod(uT * (.5 + r1 * .3) + r2 * 9., 2.4), k = big ? 1. : .42; vec3 v = vec3((r1 - .5) * 1.7, .8 + r2 * 1.7, (r3 - .3) * .8) * k; vec3 p = v * t; p.y -= .42 * t * t * mix(1.6, 1., k);
        vHeat = t < 0. || t > 5. ? 0. : exp(-t * .55) * smoothstep(-1.6, -.9, p.y); vec3 c = spot.xyz + p * spot.w; float z = spot.w * (big ? .022 + r2 * r2 * r2 * .1 : .024) * smoothstep(0., .2, t) * (1. - t * .1); w = vec4(c, 1.); vec2 go = v.xy - vec2(0., .84 * t * mix(1.6, 1., k)), up1 = normalize(go + 1e-4); w.xy += (up1 * pos.y * (1. + length(go) * .9) + vec2(up1.y, -up1.x) * pos.x) * max(z, 0.) * step(.001, vHeat);`,
      frag: 'float d = length(vUv - .5) * 2.; if (d > 1. || vHeat < .001) discard; col = mix(vec3(2.2, .35, .03), vec3(8., 4., 1.1), smoothstep(.75, .1, d) * vHeat) * vHeat; a = smoothstep(1., .45, d);' }), HOT); blobs.renderOrder = -8;
    // ---- Banks of mist: one behind the canyon and one between the ranges, warm from below.
    const mgeo = new T.PlaneGeometry(1, 1, 1, 1); const mistM = k.mat({ uniforms: { ...L3, ...PX }, fog: false, transparent: true, depthWrite: false, head: 'varying float vI;\n// vertex\nuniform float uSide;\n// fragment\n' + LOOK + STARS, after: 'float i = float(gl_InstanceID), z = i < .5 ? -2740. : -5750., f = uCam.z - z; vI = i; w = vec4(uCam.x + pos.x * f * (uSide * 2.1), uCam.y + f * mix(-.8, i < .5 ? -.065 : -.045, pos.y + .5), z, 1.);',
      frag: `${slope} float x = vW.x * .00012, y = vW.y * .0002, n1 = texture2D(uNoise, vec2(x + uT * .0025, y + uT * .001)).r, n2 = texture2D(uNoise, vec2(x * 2.3 - uT * .004, y * 2.6 + vI * .37)).r, h = sat(((vI < .5 ? -.065 : -.045) - s.y) * 4.2); float m = n1 * .62 + n2 * .38; a = smoothstep(.62, .3, m - h * .75 + .18) * smoothstep(.0, .3, h) * (vI < .5 ? .92 : .7);
        vec3 low = mix(p_haze, uFog * .7, .4) * mix(1., .45, smoothstep(-.2, -.55, s.y)); col = mix(fogAt(s), low, sat(h * 1.3 - .35)) * (.8 + .5 * n2); col += uHot * vec3(.016, .013, .02) * smoothstep(.35, 1., h) * (1.4 - m) + p_glow * texture2D(beams, (s - boxS.xy) / boxS.zw).r * sunK * .4; a = clamp(a, 0., 1.) * (vI < .5 ? 1. : smoothstep(-.27, -.17, s.y));` });
    const mists = new T.InstancedMesh(mgeo, mistM, 2); mists.frustumCulled = false; k.scene.add(mists); mists.renderOrder = -9;
    const O = new T.Object3D(), tint = new T.Color();
    // Where the islands and the crystals of place n stand (the same every time).
    let laid = -1;
    function lay(n) {
      if (laid === n) return; laid = n; const mid = (n + 0.5) * PLACE * M;
      for (let i = 0; i < ISLES; i++) { const h = (j) => hash(i + n * 31, 40 + j), near = i < 3, z = near ? -3600 - 900 * h(0) : -5200 - 5200 * h(0), dist = 1330 - z, wide = PLACE * M + dist * 1.05, r = (near ? 330 : 470) * (0.75 + 0.7 * h(1)), u = near ? (i + 0.25 + 0.5 * h(2)) / 3 : (i - 3 + 0.2 + 0.6 * h(2)) / (ISLES - 3); O.position.set(mid + (u - 0.5) * wide, dist * (near ? -0.02 + 0.1 * h(3) : -0.03 + 0.13 * h(3)), z); O.rotation.set(0, h(4) * 1.2 - 0.6, 0); O.scale.setScalar(r); O.updateMatrix(); isles.setMatrixAt(i, O.matrix); isles.setColorAt(i, tint.setRGB(h(5) < 0.62 || near ? 1 : 0, h(6) < 0.6 ? 1 : 0, h(7))); }
      for (let i = 0; i < GEMS; i++) { const h = (j) => hash(i + n * 37, 60 + j), near = i < 6, z = near ? -3400 - 1500 * h(0) : -5600 - 3000 * h(0), dist = 1330 - z, wide = PLACE * M + dist * 1.05, u = near ? (i + h(2)) / 6 : (i - 6 + h(2)) / (GEMS - 6), r = near ? 520 + 420 * h(1) : 900 + 900 * h(1); O.position.set(mid + (u - 0.5) * wide, near ? 60 : 200, z); O.rotation.set(0, h(4) * TAU, (h(5) - 0.5) * 0.3); O.scale.set(r * 0.9, r, r * 0.9); O.updateMatrix(); gem.setMatrixAt(i, O.matrix); const c = [[0.1, 0.75, 1.5], [0.55, 0.2, 1.6], [1.3, 0.2, 0.95], [0.08, 1.2, 1.0]][Math.floor(h(6) * 4)]; gem.setColorAt(i, tint.setRGB(...c)); }
      for (const m of [isles, gem]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    }
    lay(0); for (let i = 0; i < BIRDS; i++) { const b = i < 11, j = b ? i : i - 11, e = j % 2 ? 1 : -1, r = Math.ceil(j / 2); O.rotation.set(0, 0, 0); O.scale.setScalar(1); O.position.set((b ? 0 : 0.11) + r * 0.011 + hash(i, 3) * 0.005, (b ? 0 : 0.02) + e * r * 0.0052 + hash(i, 4) * 0.004, hash(i, 5) * 3 + 0.1); O.updateMatrix(); birds.setMatrixAt(i, O.matrix); }

    // ---- Every frame.
    let foot = 0, seenY = null, lastT = -99, frame = 0, painted = -1;
    function mixPlaces(a, b, e) { for (const key of Object.keys(V)) { const x = PL[a][key], y = PL[b][key], v = V[key].value; if (typeof x === 'number') V[key].value = lerp(x, y, e); else v.fromArray(x.map((n, i) => lerp(n, y[i], e))); } }
    function sizes(Q, tall) {
      const key = Q + '|' + tall; if (key === CS.key) return false; CS.key = key;
      const [w, h] = (tall ? [[320, 320], [512, 512], [896, 896], [1024, 1024]] : [[640, 192], [1024, 288], [1536, 448], [1792, 512]])[Q]; if (CS.sets) CS.sets.forEach((c) => c.rt.dispose()); CS.sets = [0, 1, 2].map(() => ({ rt: target(w, h), box: new V4(), wind: 0 }));
      cu.steps.value = [36, 52, 76, 110][Q]; if (sm.rt) sm.rt.dispose(); const z = [[128, 128], [192, 176], [288, 256], [352, 320]][Q]; sm.rt = target(z[0], z[1]); sm.m.uniforms.steps.value = [8, 11, 14, 16][Q]; L3.smoke.value = sm.rt.texture;
      if (bm.rt) bm.rt.dispose(); const y = Q < 1 ? 0.6 : Q < 2 ? 0.8 : 1; bm.rt = target(Math.round((tall ? 176 : 288) * y), Math.round((tall ? 256 : 112) * y)); L3.beams.value = bm.rt.texture; L3.fine.value = Q > 1 ? 1 : 0; return true;
    }
    return {
      reset() { seenY = null; CS.hurry = 2; CS.moved = true; },
      update(g, d) {
        const Q = k.q, far = k.far, W = view.W, side = k.w / 2 / far, top = (k.h / 2 - LIFT * (view.tall ? 1.5 : 1)) / far, high = 0.3676 / Math.sqrt(k.w / k.h) - 0.118, back = 1.36 * Math.sqrt(W * view.H) / view.base / (view.tall ? 0.6 : 0.7), { a, b, k: e } = k.place, cam = U.uCam.value, now = S.t, step = now - lastT, n = e < 0.5 ? S.from : S.zone, me = n % PL.length; lastT = now; frame++;
        const fresh = sizes(Q, view.tall) || step > 1.4 || step < 0; if (a + b * 10 + e * 100 !== painted) { painted = a + b * 10 + e * 100; mixPlaces(a, b, e); }
        // The sun goes and the next one comes.
        const P = PL[me], gone = a === b ? 1 : ease(clamp(Math.abs(e - 0.5) * 2.6 - 0.15, 0, 1)); L3.sunK.value = gone; L3.uTop.value = high; L3.uSide.value = side; cu.lens.value = clamp(0.34 / (high + 0.105), 0.6, 1.3); L3.sunS.value.set(P.sunAt[0] * side, P.sunAt[1] + P.sunAt[2] * high);
        for (const key of ['disc', 'moon', 'disk']) if (typeof P[key] === 'number') V[key].value = P[key]; else V[key].value.fromArray(P[key]);
        mu.show.value.set(a === b ? 1 : ease(clamp((Math.abs(e - 0.5) - 0.12) * 3.2, 0, 1)), a === b ? 1 : ease(clamp((Math.abs(e - 0.5) - 0.03) * 3.2, 0, 1))); L3.volK.value = mu.show.value.x;
        // The ground of this place, and of the next one bit by bit.
        terrain(VOLCANO); terrain(me); if (e >= 1) terrain((S.zone + 1) % PL.length, 8); mu.terr.value = land[me].rt.texture; mu.volc.value = land[VOLCANO].rt.texture;
        // The foot of the mountains goes up and down with the camera, a little late.
        if (seenY === null || step > 1.4 || step < 0) seenY = cam.y; seenY += (cam.y - seenY) * (1 - Math.exp(-d / 2.5)); foot = cam.y - GROUND - clamp(cam.y - seenY, -900, 900) * 0.3 - cam.y * 0.03;
        mu.foot.value = foot;
        RANGE.forEach((r, l) => { const v = mu.ly.value[l]; if (l === 2) { const s = r.s * P.vol[1], X = (n + 0.5) * PLACE * M + P.vol[0] * (3700 - r.z); v.set(X - 1.5 * s, 3 * s, P.vol[2], 0); mu.lz.value[l].set(r.z, r.s, r.h, P.light[0] < 0 ? 1 : 0); return; } const wide = 2 * (side + 0.02) * (back - r.z + 1.9 * r.s), c = wide / (r.n - 2), x = Math.floor((cam.x - wide / 2) / c) * c; v.set(x, c * r.n, 1, 0); });
        // Fire: small eruptions, now and then. Lightning in the ash.
        { const c = Math.floor(now / 11), t = now - c * 11 - 1 - 6 * hash(c, 71); L3.vent.value.w = t > 0 ? ease(Math.min(1, t * 1.6)) * Math.exp(-t * 0.7) * (calm() ? 0.4 : 1) : 0; mu.hurl.value = sm.m.uniforms.rage.value = L3.vent.value.w * 1.4; blobs.material.uniforms.hurlT.value = t > 0 && L3.volK.value > 0.7 ? t : 99; }
        { const c = Math.floor(now / 1.9), t = now - c * 1.9 - 0.2 - 0.9 * hash(c, 72), on = V.storm.value > 0.4 && t > 0 && hash(c, 73) < 0.8 && !calm(), f = on ? Math.min(1, t * 14) * Math.exp(-t * 5) + 0.7 * (t > 0.22 ? Math.min(1, (t - 0.22) * 12) * Math.exp(-(t - 0.22) * 4.5) : 0) : 0; L3.boltT.value = f * V.storm.value * (0.9 + 0.8 * hash(c, 74)); L3.bolt.value.set((hash(c, 75) * 2 - 1) * side * 0.95, 0.02 + hash(c, 76) * high * 0.8, 60 + 90 * hash(c, 77), hash(c, 78) < 0.4 ? Math.exp(-Math.max(0, t) * 9) * f : 0); }
        const vz = RANGE[2].z - 1.45 * RANGE[2].s, vd = far - vz, vx = mu.ly.value[2].x + mu.ly.value[2].y / 2, vy = foot + 1.62 * 0.86 * RANGE[2].s * P.vol[2]; L3.vent.value.set((vx - cam.x) / vd, (vy - cam.y) / vd, 0.105 * RANGE[2].s * P.vol[1] / vd, L3.vent.value.w); blobs.material.uniforms.spot.value.set(vx, vy - 20, vz + 60, RANGE[2].s * 0.42);
        lightDir.value.set(...P.light).normalize(); lay(n); const show = mu.show.value.y; for (const [m, on] of [[isles, P.isle], [gem, P.crys], [birds, P.birds]]) { m.visible = on > 0 || frame < 3; m.count = on > 0 ? m.instanceMatrix.count : 0; } isles.position.y = gem.position.y = foot + (1 - show) * -900; isles.position.y += GROUND + Math.sin(now * 0.4) * (calm() ? 0 : 10); for (const m of [isles, gem]) m.updateMatrix(), m.updateMatrixWorld(true);
        { const t = (now * 0.0075 + 0.35) % 1; birds.material.uniforms.flock.value.set(side * (1.5 - 3.2 * t), high * (0.35 + 0.25 * Math.sin(now * 0.05)), 5200, 5200 * 0.0062); }
        // The clouds.
        let wind = now * 0.014 + cam.x * 0.00002 + CS.off; if (CS.moved) { CS.moved = false; if (CS.wind !== undefined) { CS.off += CS.wind - wind; wind = CS.wind; } } if (Math.abs(wind - (CS.wind || wind)) > 0.06) CS.at = -99; CS.wind = wind;
        const begin = (c) => { c.wind = wind; c.box.set(-side * 1.08 - 0.03, -0.105, side * 2.16 + 0.06, top + 0.155); cu.box.value.copy(c.box); cu.drift.value.set(wind + 3.7, now * 0.0012, now * 0.004 + 1.3 + n * 5.1); cu.sunS.value.copy(L3.sunS.value); CS.row = 0; CS.start = now; };
        const h = CS.sets[2].rt.height, cycle = CS.hurry > 0 ? 0.5 : CYCLE;
        if (fresh || CS.at < 0) { begin(CS.sets[0]); cu.rough.value = 1.5; paint(cloudM, CS.sets[0].rt); cu.rough.value = 1; const c = CS.sets; c[1].box.copy(c[0].box); c[1].wind = c[0].wind; CS.twin = true; begin(c[2]); CS.at = now; }
        const want = Math.min(h, Math.ceil(h * (now - CS.start) / cycle)); if (want > CS.row) { cu.box.value.copy(CS.sets[2].box); paint(cloudM, CS.sets[2].rt, CS.row, want); CS.row = want; }
        L3.cK.value = CS.twin ? 0 : clamp((now - CS.start) / cycle, 0, 1);
        if (CS.row >= h) { CS.hurry--; const c = CS.sets; if (CS.twin) { CS.twin = false; CS.sets = [c[0], c[2], c[1]]; } else CS.sets = [c[1], c[2], c[0]]; L3.cK.value = 0; begin(CS.sets[2]); }
        { const [x, y] = CS.sets, u = CS.twin ? x : y; L3.cA.value = x.rt.texture; L3.bA.value.copy(x.box); L3.wA.value = wind - x.wind; L3.cB.value = u.rt.texture; L3.bB.value.copy(u.box); L3.wB.value = wind - u.wind; }
        // Smoke and light.
        const Z = L3.vent.value.z; L3.smBox.value.set(L3.vent.value.x - 7 * Z, L3.vent.value.y - Z, 23 * Z, top + 0.03 - L3.vent.value.y + Z); sm.m.uniforms.side2.value = Math.sign(P.sunAt[0]);
        L3.boxS.value.set(-side * 1.02, -0.12, side * 2.04, top + 0.13);
        if (Q > 2 || frame % 2 || fresh) paint(sm.m, sm.rt); paint(bm.m, bm.rt); R.setRenderTarget(null);
      },
    };
  };

  /* ---------- Rocks, rings, ropes and machines ----------
     Everything the monkey swings on. The shapes are cut from blocks like real stone: hull() keeps what lies behind a set of planes,
     carve() turns a heap of such stones into one mesh with worn edges and dark gaps. All of it is painted by one material (paint),
     which tells stone, iron, bronze, wood and the rest apart by a number at each corner. lay() puts a copy of a shape into the picture.
     Then there are the cords (ropes and cables), the gold line and small lights (signs). */
  PARTS.rings = (k) => {
    const STONE = 0, IRON = 1, BRONZE = 2, WOOD = 3, FIRE = 4, HEMP = 5, GRASS = 6, GEM = 7, RING = 8, CLOTH = 9, LAMP = 10, SCALE = 11;
    const FLOAT = 1, SINK = 10, TALL = 11, SWAY = 12, WAVE = 13; // How a corner moves: see the material.
    const RUNG = 17; // The middle of a ring's iron lies this far from the ring's middle.

    /* ----- Shapes ----- */
    const dies = (s) => { let i = 0; return (a = 1, b) => { const v = hash(i++, s); return b === undefined ? v * a : a + v * (b - a); }; };
    const mesh = () => ({ p: [], n: [], a: [], b: [], u: [], i: [], mat: STONE, grp: 0, pivot: [0, 0, 0], at: null });
    const vA = new T.Vector3(), vB = new T.Vector3();
    const put = (m, x, y, z, nx, ny, nz, ao, edge, u = 0, v = 0) => {
      if (m.at) { vA.set(x, y, z).applyMatrix4(m.at); vB.set(nx, ny, nz).transformDirection(m.at); x = vA.x; y = vA.y; z = vA.z; nx = vB.x; ny = vB.y; nz = vB.z; }
      m.p.push(x, y, z); m.n.push(nx, ny, nz); m.a.push(m.mat, ao, edge, m.grp); m.b.push(m.pivot[0], m.pivot[1], m.pivot[2]); m.u.push(u, v); return m.p.length / 3 - 1;
    };
    const place = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'ZYX')), new T.Vector3(s, s, s));
    const done = (m) => {
      const g = new T.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new T.BufferAttribute(new Float32Array(a), s));
      f('position', m.p, 3); f('normal', m.n, 3); f('aA', m.a, 4); f('aB', m.b, 3); f('uv', m.u, 2); g.setIndex(m.i); return g;
    };
    // A plane through a point: [normal, how far out].
    const cut = (nx, ny, nz, x, y, z) => { const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; return [nx, ny, nz, nx * x + ny * y + nz * z]; };
    const hull = (pl) => {
      const f = [];
      for (const a of pl) {
        const t = Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; let u = [t[1] * a[2] - t[2] * a[1], t[2] * a[0] - t[0] * a[2], t[0] * a[1] - t[1] * a[0]]; const l = Math.hypot(...u); u = u.map((c) => c / l);
        const v = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]], S0 = 3000;
        let q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, r]) => [0, 1, 2].map((i) => a[i] * a[3] + (u[i] * s + v[i] * r) * S0));
        for (const b of pl) {
          if (b === a || !q.length) continue; const o = [], d = q.map((p) => b[0] * p[0] + b[1] * p[1] + b[2] * p[2] - b[3]);
          for (let i = 0; i < q.length; i++) { const j = (i + 1) % q.length; if (d[i] <= 0) o.push(q[i]); if ((d[i] < 0 && d[j] > 0) || (d[i] > 0 && d[j] < 0)) { const w = d[i] / (d[i] - d[j]); o.push([0, 1, 2].map((c) => q[i][c] + (q[j][c] - q[i][c]) * w)); } }
          q = o;
        }
        q = q.filter((p, i) => { const o = q[(i + 1) % q.length]; return Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]) > 0.3; }); if (q.length > 2) f.push({ n: a, q });
      }
      return { pl, f };
    };
    const inside = (hs, x, y, z, skip) => { let s = 1e9; for (const h of hs) { if (h === skip) continue; let d = -1e9; for (const p of h.pl) { const e = p[0] * x + p[1] * y + p[2] * z - p[3]; if (e > d) d = e; if (d >= s) break; } if (d < s) s = d; } return s; };
    // Uneven surfaces: a sum of waves in all directions.
    const WAVES = Array.from({ length: 7 }, (_, i) => { const a = hash(i, 5) * TAU, y = hash(i, 6) * 1.6 - 0.8, r = Math.sqrt(1 - y * y), l = 18 + i * 9, w = TAU / l; return [Math.cos(a) * r * w, y * w, Math.sin(a) * r * w, hash(i, 7) * TAU, l / 200]; });
    /* A heap of stones becomes one mesh. max: no side of a triangle longer than this. bevel: how wide the worn edges are.
       amp: how uneven. plain: fewer corners. grain: which way the wood grows. back: sides that look away more than this are left out. */
    const carve = (m, hs, { max = 13, bevel = 4, amp = 2.2, plain = false, grain = null, keep = false, back = -0.6 } = {}) => {
      const e = m.at && m.at.elements, tall = 0.12;
      for (const h of hs) { const c = h.box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const { q } of h.f) for (const p of q) for (let i = 0; i < 3; i++) { if (p[i] < c[i]) c[i] = p[i]; if (p[i] > c[i + 3]) c[i + 3] = p[i]; } }
      for (const h of hs) {
        const near = hs.filter((o) => { for (let i = 0; i < 3; i++) if (o.box[i] > h.box[i + 3] + 45 || o.box[i + 3] < h.box[i] - 45) return false; return true; }); // (only these can hide or darken it)
        const pts = [], find = (p) => { for (const c of pts) if (Math.abs(c.x - p[0]) + Math.abs(c.y - p[1]) + Math.abs(c.z - p[2]) < 0.15) return c; const c = { x: p[0], y: p[1], z: p[2], nx: 0, ny: 0, nz: 0, e: 1, id: 0 }; pts.push(c); return c; };
        const loops = h.f.map(({ n, q }) => {
          const o = []; q.forEach((p, i) => { const r = q[(i + 1) % q.length], l = Math.hypot(p[0] - r[0], p[1] - r[1], p[2] - r[2]); o.push(find(p)); if (!plain && l > bevel * 3) for (const w of [bevel * 1.1 / l, 1 - bevel * 1.1 / l]) o.push(find([0, 1, 2].map((c) => p[c] + (r[c] - p[c]) * w))); });
          for (const c of o) { c.nx += n[0]; c.ny += n[1]; c.nz += n[2]; } return o;
        });
        for (const c of pts) { const l = Math.hypot(c.nx, c.ny, c.nz) || 1; c.nx /= l; c.ny /= l; c.nz /= l; }
        h.f.forEach(({ n }, fi) => {
          if ((m.grp < 1 || m.grp >= SINK) && (e ? e[2] * n[0] + e[6] * n[1] + e[10] * n[2] : n[2]) < back) return;
          const o = loops[fi]; let id = 1; const c = { x: 0, y: 0, z: 0, nx: n[0], ny: n[1], nz: n[2], e: 0, id: id++ }; for (const p of o) { c.x += p.x / o.length; c.y += p.y / o.length; c.z += p.z / o.length; }
          const own = o.map((p) => ({ ...p, id: id++, at: -1 })), inner = o.map((p) => { const w = Math.min(0.5, bevel / Math.max(1, Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z))); return { x: lerp(p.x, c.x, w), y: lerp(p.y, c.y, w), z: lerp(p.z, c.z, w), nx: n[0], ny: n[1], nz: n[2], e: 0, id: id++ }; });
          const mids = new Map(), mid = (a, b) => { const key = a.id < b.id ? a.id * 4096 + b.id : b.id * 4096 + a.id; let v = mids.get(key); if (!v) { const nx = a.nx + b.nx, ny = a.ny + b.ny, nz = a.nz + b.nz, l = Math.hypot(nx, ny, nz) || 1; v = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, nx: nx / l, ny: ny / l, nz: nz / l, e: (a.e + b.e) / 2, id: id++ }; mids.set(key, v); } return v; };
          // Buried: deep in another stone, or (columns) with another column right in front of it.
          const buried = (v) => { if (v.in === undefined) v.in = hs.length > 1 && !keep && !h.whole ? inside(near, v.x, v.y, v.z, h) < sink || (!!h.col && Math.abs(n[1]) < 0.1 && inside(near, v.x + n[0] * h.A * 0.75, v.y, v.z + n[2] * h.A * 0.75, h) < -h.A * 0.3) : false; return v.in; }, sink = -1.5 - amp * 1.7;
          const out = (v) => {
            if (v.i !== undefined) return v.i; let d = 0, gx = 0, gy = 0, gz = 0;
            if (amp) { for (const w of WAVES) { const a = w[0] * v.x + w[1] * v.y + w[2] * v.z + w[3], c2 = Math.cos(a) * w[4]; d += Math.sin(a) * w[4]; gx += w[0] * c2; gy += w[1] * c2; gz += w[2] * c2; } d *= amp; gx *= amp; gy *= amp; gz *= amp; const ch = hash(Math.round(v.x * 3) * 73 + Math.round(v.y * 3) * 179 + Math.round(v.z * 3) * 283, 3); if (h.col && d < 0) d *= 0.2; d -= v.e * ch * ch * bevel * 0.45; }
            const x = v.x + v.nx * d, y = v.y + v.ny * d, z = v.z + v.nz * d, gn = gx * v.nx + gy * v.ny + gz * v.nz; let nx = v.nx - (gx - gn * v.nx), ny = v.ny - (gy - gn * v.ny), nz = v.nz - (gz - gn * v.nz); const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
            let ao = 0; for (const [s, w] of [[5, 0.3], [13, 0.3], [30, 0.25], [60, 0.15]]) ao += w * clamp(inside(near, x + v.nx * s, y + v.ny * s, z + v.nz * s) / s, 0, 1);
            return (v.i = put(m, x, y, z, nx, ny, nz, 0.08 + 0.92 * ao, v.e, grain ? v.x * grain[0] + v.y * grain[1] + v.z * grain[2] : h.col || 0, grain ? v.x * (1 - grain[0]) + v.y * (1 - grain[1]) * 0.8 + v.z * (1 - grain[2]) * 0.6 : h.col ? 1 : 0));
          };
          const side = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 * (h.col ? tall : 1) + (a.z - b.z) ** 2 > max * max;
          const tri = (a, b, d, deep) => {
            const ab = side(a, b), bd = side(b, d), da = side(d, a), s = ab + bd + da;
            if (!s || deep > 7) { if (!(buried(a) && buried(b) && buried(d) && buried({ x: (a.x + b.x + d.x) / 3, y: (a.y + b.y + d.y) / 3, z: (a.z + b.z + d.z) / 3 }))) m.i.push(out(a), out(b), out(d)); return; }
            if (s === 3) { const x = mid(a, b), y = mid(b, d), z = mid(d, a); tri(a, x, z, deep + 1); tri(x, b, y, deep + 1); tri(z, y, d, deep + 1); tri(x, y, z, deep + 1); return; }
            // Turn it so that the first side is long and the last is not.
            if (!ab || da) { tri(b, d, a, deep); return; }
            const x = mid(a, b); if (s === 1) { tri(a, x, d, deep + 1); tri(x, b, d, deep + 1); return; } const y = mid(b, d); tri(x, b, y, deep + 1); tri(a, x, y, deep + 1); tri(a, y, d, deep + 1);
          };
          own.forEach((p, i) => { const j = (i + 1) % own.length; tri(p, own[j], inner[i], 0); tri(own[j], inner[j], inner[i], 0); tri(inner[i], inner[j], c, 0); });
        });
      }
    };
    // Stones. r: dice. A round lump with n faces, a thorn that gets thinner downwards (thin: at its end), and a flat layer.
    const lump = (r, x, y, z, a, b, c, n, ex = []) => { const pl = [...ex], t = r(TAU); for (let i = 0; i < n; i++) { const v = 1 - 2 * (i + 0.5) / n, w = i * 2.39996 + t, h = Math.sqrt(1 - v * v); let d = [Math.cos(w) * h + r(-0.22, 0.22), v + r(-0.22, 0.22), Math.sin(w) * h + r(-0.22, 0.22)]; const l = Math.hypot(...d); d = d.map((q) => q / l); pl.push([...d, Math.hypot(a * d[0], b * d[1], c * d[2]) * r(0.8, 1) + d[0] * x + d[1] * y + d[2] * z]); } return hull(pl); };
    const thorn = (r, x, z, R, top, bot, thin = 0.2, n = 6, lx = 0, lz = 0, tilt = 0.2) => { const pl = [], t = r(TAU), H = top - bot; for (let i = 0; i < n; i++) { const a = t + (i + r(-0.22, 0.22)) / n * TAU, R1 = R * r(0.85, 1.1), c = Math.cos(a), s = Math.sin(a), sl = R1 * (1 - thin) / H + (c * -lx + s * -lz) / H; pl.push(cut(c, -sl, s, x + c * R1, top, z + s * R1)); } pl.push(cut(r(-tilt, tilt), 1, r(-tilt, tilt), x, top, z), cut(r(-0.35, 0.35), -1, r(-0.35, 0.35), x + lx, bot, z + lz)); return hull(pl); };
    const layer = (r, x, y, z, a, h, c, n = 8, tx = 0, tz = 0) => { const pl = [cut(tx, 1, tz, x, y + h / 2, z), cut(-tx + r(-0.05, 0.05), -1, -tz + r(-0.05, 0.05), x, y - h / 2, z)], t = r(TAU); for (let i = 0; i < n; i++) { const w = t + (i + r(-0.25, 0.25)) / n * TAU, cx = Math.cos(w), sz = Math.sin(w), R = Math.hypot(a * cx, c * sz) * r(0.86, 1.04); pl.push(cut(cx, r(-0.45, 0.2), sz, x + cx * R, y, z + sz * R)); } return hull(pl); };
    // A six-sided column of basalt at place gx, gz of a honeycomb. A: from its middle to a side.
    const column = (r, gx, gz, A, top, bot, x = 0, z = 0) => { const pl = [], X = x + gx * A * 1.732, Z = z + (gz + (gx & 1) / 2) * A * 2; for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 3 * Math.PI, c = Math.cos(a), s = Math.sin(a), R = A * r(1.01, 1.1); pl.push([c, 0, s, c * (X + c * R) + s * (Z + s * R)]); } pl.push(cut(r(-0.16, 0.16), 1, r(-0.1, 0.2), X, top, Z), cut(r(-0.2, 0.2), -1, r(-0.2, 0.2), X, bot, Z)); const h = hull(pl); h.col = Math.floor(A) + Math.round(r(3, 61)) / 64; h.A = A; return h; };
    const brick = (x, y, z, w, h, d) => hull([[1, 0, 0, x + w / 2], [-1, 0, 0, w / 2 - x], [0, 1, 0, y + h / 2], [0, -1, 0, h / 2 - y], [0, 0, 1, z + d / 2], [0, 0, -1, d / 2 - z]]);
    // A beam of wood, iron or bronze from one point to another.
    const beam = (m, mat, a, b, w, d = w, o = {}) => { const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...v), was = m.at, mm = m.mat; const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(v[0] / l, v[1] / l, v[2] / l)); m.at = new T.Matrix4().compose(new T.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new T.Vector3(1, 1, 1)); if (was) m.at.premultiply(was); m.mat = mat; carve(m, [brick(0, 0, 0, w, l, d)], { max: 60, bevel: Math.min(w, d) * 0.16, amp: mat === WOOD ? 0.7 : 0.15, plain: true, grain: [0, 1, 0], ...o }); m.at = was; m.mat = mm; };
    // A round bar along a row of points.
    const bar = (m, pts, r, n = 7, loop = false, thick = null) => {
      const N = pts.length, rows = [], up = new T.Vector3(0, 0, 1); let len = 0;
      for (let i = 0; i < N; i++) {
        const a = pts[loop ? (i + N - 1) % N : Math.max(0, i - 1)], b = pts[loop ? (i + 1) % N : Math.min(N - 1, i + 1)], t = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new T.Vector3().crossVectors(up, t); if (s.lengthSq() < 0.01) s.set(1, 0, 0).cross(t); s.normalize(); const v = new T.Vector3().crossVectors(t, s); up.copy(v); if (i) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
        const R = r * (thick ? thick(i / N) : 1), row = []; for (let j = 0; j <= n; j++) { const w = j / n * TAU, c = Math.cos(w), d = Math.sin(w), nx = s.x * c + v.x * d, ny = s.y * c + v.y * d, nz = s.z * c + v.z * d; row.push(put(m, pts[i][0] + nx * R, pts[i][1] + ny * R, pts[i][2] + nz * R, nx, ny, nz, 1, 0, len, j / n)); } rows.push(row);
      }
      for (let i = 0; i < (loop ? N : N - 1); i++) for (let j = 0; j < n; j++) { const a = rows[i], b = rows[(i + 1) % N]; m.i.push(a[j], a[j + 1], b[j], a[j + 1], b[j + 1], b[j]); }
    };
    const circle = (x, y, z, R, n, flat = 0, from = 0, to = TAU) => Array.from({ length: n }, (_, i) => { const a = from + (to - from) * i / (to - from >= TAU - 0.01 ? n : n - 1), c = Math.cos(a) * R, s = Math.sin(a) * R; return flat === 0 ? [x + c, y + s, z] : flat === 1 ? [x + c, y, z + s] : [x, y + s, z + c]; });
    // Something turned on a lathe round the z axis (or, with m.at, any other): prof is a row of [radius, z].
    const turned = (m, x, y, z, prof, n = 20, bevel = 1.2) => {
      const N = prof.length - 1, nr = []; for (let i = 0; i < N; i++) { const [r0, z0] = prof[i], [r1, z1] = prof[i + 1], l = Math.hypot(r1 - r0, z1 - z0) || 1; nr.push([(z1 - z0) / l, (r0 - r1) / l, l]); }
      for (let i = 0; i < N; i++) {
        const a = nr[i], b = nr[i - 1] || a, c = nr[i + 1] || a, w = Math.min(0.4, bevel / a[2]), P = [[0, [a[0] + b[0], a[1] + b[1]], 1], [w, a, 0], [1 - w, a, 0], [1, [a[0] + c[0], a[1] + c[1]], 1]], rows = P.map(([t, nn, e]) => { const R = lerp(prof[i][0], prof[i + 1][0], t), Z = lerp(prof[i][1], prof[i + 1][1], t), l = Math.hypot(nn[0], nn[1]) || 1; return Array.from({ length: n + 1 }, (_, j) => { const q = j / n * TAU; return put(m, x + Math.cos(q) * R, y + Math.sin(q) * R, z + Z, Math.cos(q) * nn[0] / l, Math.sin(q) * nn[0] / l, nn[1] / l, 1, e, j / n * TAU * R, R); }); });
        for (let e = 0; e < 3; e++) for (let j = 0; j < n; j++) { const A = rows[e], B = rows[e + 1]; m.i.push(A[j], B[j + 1], B[j], A[j], A[j + 1], B[j + 1]); }
      }
    };
    // A cog wheel seen from the front, with a hole in it.
    const cog = (m, x, y, z0, z1, R0, R1, R2, teeth) => {
      const o = []; for (let i = 0; i < teeth; i++) for (const [t, R] of [[0.02, R1], [0.42, R1], [0.54, R2], [0.88, R2]]) { const a = (i + t) / teeth * TAU; o.push([Math.cos(a), Math.sin(a), R]); } const N = o.length, b = 1.3;
      const row = (f, Z, nz, e, nr) => o.map((p, i) => { const q = o[(i + 1) % N], w = o[(i + N - 1) % N]; let nx = q[1] * q[2] - w[1] * w[2], ny = -(q[0] * q[2] - w[0] * w[2]); const l = Math.hypot(nx, ny) || 1; const R = f(p[2]); return put(m, x + p[0] * R, y + p[1] * R, Z, nx / l * nr, ny / l * nr, nz, 1, e, i * 4, R); });
      const strip = (A, B) => { for (let i = 0; i < N; i++) { const j = (i + 1) % N; m.i.push(A[i], A[j], B[i], A[j], B[j], B[i]); } };
      const back = row((R) => R, z0, 0, 0, 1), rim = row((R) => R, z1 - b, 0.5, 1, 0.8), face = row((R) => R - b, z1, 1, 0.2, 0), mid = row(() => (R0 + R1) / 2, z1, 1, 0, 0), hole = row(() => R0 + b, z1, 1, 0.6, 0); strip(back, rim); strip(rim, face); strip(face, mid); strip(mid, hole);
      const in0 = o.map((p) => put(m, x + p[0] * R0, y + p[1] * R0, z1 - b, -p[0] * 0.8, -p[1] * 0.8, 0.5, 1, 1)), in1 = o.map((p) => put(m, x + p[0] * R0, y + p[1] * R0, z0, -p[0], -p[1], 0, 0.5, 0)); strip(hole, in0); strip(in0, in1);
    };
    const rivet = (m, x, y, z, r = 1.8) => turned(m, x, y, z, [[r, 0], [r * 0.8, r * 0.6], [0.01, r * 0.85]], 7, 0.4);
    // Blades of grass, a crystal, small stones that float along.
    const grass = (m, r, x, y, z, n, h) => { const mm = m.mat, gg = m.grp; m.mat = GRASS; m.grp = SWAY; for (let i = 0; i < n; i++) { const a = r(TAU), X = x + r(-6, 6), Z = z + r(-5, 5), H = h * r(0.5, 1.1), w = r(1.1, 1.9), lx = Math.cos(a) * H * r(0.2, 0.7), lz = Math.sin(a) * H * 0.4, c = r(); const v = [0, 0.5, 1].map((t) => [X + lx * t * t, y + H * t * (1 - 0.18 * t), Z + lz * t * t, w * (1 - t * 0.55)]); const id = v.map(([px, py, pz, pw], j) => j === 2 ? [put(m, px, py, pz, 0, 0.6, 0.8, 1, 1, c, 1)] : [put(m, px - pw, py, pz, -0.3, 0.5, 0.8, 0.45 + j * 0.3, 0, c, j / 2), put(m, px + pw, py, pz, 0.3, 0.5, 0.8, 0.45 + j * 0.3, 0, c, j / 2)]); m.i.push(id[0][0], id[0][1], id[1][0], id[0][1], id[1][1], id[1][0], id[1][0], id[1][1], id[2][0]); } m.mat = mm; m.grp = gg; };
    const gem = (m, r, x, y, z, R, H, rx, rz) => { const mm = m.mat, at = m.at; m.mat = GEM; m.at = place(x, y, z, rx, 0, rz); if (at) m.at.premultiply(at); const pl = [], t = r(TAU); for (let i = 0; i < 6; i++) { const a = t + i / 6 * TAU, R1 = R * r(0.85, 1.05); pl.push(cut(Math.cos(a), 0.03, Math.sin(a), Math.cos(a) * R1, 0, Math.sin(a) * R1), cut(Math.cos(a), 0.55, Math.sin(a), Math.cos(a) * R1, H * r(0.68, 0.8), Math.sin(a) * R1)); } pl.push([0, -1, 0, 5]); carve(m, [hull(pl)], { max: 60, bevel: 0.9, amp: 0, plain: true }); m.mat = mm; m.at = at; };
    const dustlings = (m, r, n, y, a, h, c) => { const gg = m.grp; for (let i = 0; i < n; i++) { const w = (i + r(0.6)) / n * TAU, s = r(3, 7.5); m.grp = FLOAT + r(0.1, 0.9); carve(m, [lump(r, Math.cos(w) * a * r(0.95, 1.2), y + r(-h, h), Math.sin(w) * c * r(0.7, 1.1), s * 1.2, s, s, 9)], { max: 40, bevel: 1.2, amp: 0.4, plain: true }); } m.grp = gg; };
    // The iron that holds the chain, under a rock: a collar round its lowest thorn, two straps and an eye.
    const holder = (m, y, R, s = 1) => {
      const mm = m.mat; m.mat = IRON; const was = m.at; m.at = place(0, y, 0, -Math.PI / 2, 0, 0); turned(m, 0, 0, 0, [[4 * s, -2 * s], [R + 1, -1.5 * s], [R + 3.2 * s, 1.5 * s], [R + 4 * s, 8 * s], [R + 2 * s, 9.5 * s], [R - 3, 9.5 * s]], 10, 1.1); m.at = was;
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.6; m.at = place(Math.cos(a) * (R + 3 * s), y + 5 * s, Math.sin(a) * (R + 3 * s), 0, Math.PI / 2 - a, 0); rivet(m, 0, 0, 0, 2 * s); } m.at = was;
      bar(m, circle(0, y - 7 * s, 0, 6.6 * s, 16), 2.5 * s, 7, true, (t) => 1 + 0.25 * Math.max(0, Math.sin(t * TAU))); m.mat = mm;
    };

    /* ----- The rocks. The ring's middle is at 0, 0, 0; the eye that holds the chain is at EYE. ----- */
    const EYE = { rock: 51, small: 42, long: 104 };
    const ROCKS = [
      // A broken-off piece of ground with thorns below.
      (r) => [layer(r, -14, 126, -2, 62, 26, 50, 9, 0.05, 0.08), layer(r, 34, 116, 4, 44, 28, 44, 8, -0.1, 0.06), lump(r, -4, 104, 0, 54, 24, 44, 13), thorn(r, 0, 0, 30, 108, 57, 0.34, 7), ...[[-50, 6, 19, 66], [-26, 22, 17, 58], [30, 22, 18, 62], [56, 2, 17, 78], [20, -20, 16, 70], [-34, -20, 16, 72]].map(([x, z, R, b]) => thorn(r, x, z, R * r(0.9, 1.15), 118, b + r(-5, 5), 0.1, 6, x * 0.08)), lump(r, -34, 144, -10, 24, 15, 20, 10), lump(r, 26, 136, 10, 14, 9, 13, 9)],
      // Basalt: six-sided columns, broken off at different heights.
      (r) => { const h = [column(r, 0, 0, 12, 150, 57)]; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 2; j++) { const x = i * 20.8, z = (j + (i & 1) / 2) * 24, d = Math.hypot(x / 74, z / 58); if (d > 1 || (!i && !j)) continue; h.push(column(r, i, j, 12, 148 - d * d * 36 + r(-17, 12), 64 + d * 30 + r(-10, 16))); } return h; },
      // Layers, tilted, with steps.
      (r) => [layer(r, 22, 140, -4, 34, 18, 30, 7, 0.16, 0.05), layer(r, -20, 127, 0, 54, 19, 42, 8, 0.18, 0.06), layer(r, 16, 114, 2, 64, 18, 50, 8, 0.15, 0.03), layer(r, -12, 101, 0, 58, 19, 46, 8, 0.17, 0.05), layer(r, 14, 88, 0, 40, 18, 38, 7, 0.14, 0), layer(r, -4, 76, 0, 30, 18, 30, 7, 0.16, 0), lump(r, 2, 108, 0, 34, 38, 28, 9), thorn(r, 0, 0, 21, 82, 57, 0.5, 6), thorn(r, -52, 8, 12, 104, 66, 0.12, 5), thorn(r, 52, -4, 13, 110, 70, 0.12, 5), lump(r, 34, 153, 0, 13, 10, 12, 9)],
      // A crag: lumps with a tall tooth.
      (r) => [lump(r, -8, 108, 0, 58, 29, 50, 13), lump(r, 46, 104, 10, 34, 23, 36, 11), lump(r, -52, 100, 12, 28, 18, 32, 10), thorn(r, 0, 0, 32, 100, 57, 0.36, 7), thorn(r, 34, 12, 18, 92, 62, 0.1, 5, 4), thorn(r, -34, 14, 17, 92, 68, 0.1, 5, -5), hull([cut(-1, 0.25, 0.1, -44, 120, 0), cut(0.9, 0.42, 0.2, 2, 120, 0), cut(0.1, 0.2, 1, 0, 120, 26), cut(-0.1, 0.25, -1, 0, 120, -26), cut(0.5, 0.35, 0.8, 0, 128, 18), cut(0, -1, 0, 0, 95, 0), cut(0.4, 1, 0.2, -22, 170, 0), cut(-0.5, 0.8, 0.5, -26, 168, 6)]), lump(r, 30, 126, -8, 20, 12, 18, 9)],
      // Wide on top, with a gap in it, narrow below.
      (r) => [layer(r, -38, 122, 0, 40, 30, 46, 8, -0.1, 0.06), layer(r, 40, 118, 2, 37, 36, 48, 8, 0.12, 0.05), lump(r, 0, 100, 0, 56, 24, 46, 12), thorn(r, 0, 2, 38, 100, 57, 0.28, 8), thorn(r, -50, 0, 16, 112, 74, 0.1, 5), thorn(r, 52, 6, 15, 108, 70, 0.1, 5, 3), thorn(r, 26, 24, 14, 98, 68, 0.1, 5), lump(r, 46, 142, -6, 21, 13, 18, 10), lump(r, -52, 142, 6, 12, 8, 11, 8)],
    ];
    const SMALLS = [
      (r) => [lump(r, 0, 84, 0, 42, 24, 36, 12, [cut(-0.1, 1, 0.12, 0, 100, 0)]), thorn(r, 0, 0, 25, 86, 48, 0.36, 7), thorn(r, -22, 6, 12, 82, 56, 0.1, 5), thorn(r, 24, 4, 12, 84, 60, 0.1, 5), lump(r, 14, 100, 0, 15, 11, 13, 9)],
      (r) => { const h = [column(r, 0, 0, 10, 108, 48)]; for (const [i, j] of [[1, 0], [1, -1], [0, 1], [0, -1], [-1, 0], [-1, -1], [2, 0], [-2, 0], [2, -1]]) h.push(column(r, i, j, 10, 104 - Math.abs(i) * 8 + r(-9, 9), 55 + Math.abs(i) * 6 + r(-5, 10))); return h; },
    ];
    const LONGS = [
      (r) => [layer(r, -20, 214, 0, 118, 40, 80, 11, 0.03, 0.05), layer(r, 62, 202, 6, 78, 42, 70, 10, -0.04, 0.05), layer(r, -60, 190, 6, 74, 40, 66, 10, 0.02, 0.02), lump(r, 10, 176, 0, 92, 36, 68, 15), thorn(r, 0, 0, 58, 176, 112, 0.24, 8), ...[-96, -66, -36, 34, 62, 98].map((x, i) => thorn(r, x, r(-22, 34), r(18, 30), 190, 128 + Math.abs(x) * 0.36 + r(-14, 12), 0.1, 6, r(-6, 6))), lump(r, -86, 238, -16, 28, 24, 26, 11), lump(r, -56, 236, -30, 18, 14, 18, 9), lump(r, 88, 226, -14, 26, 17, 24, 10)],
      (r) => { const h = [layer(r, 30, 224, 0, 96, 30, 72, 10, 0.04, 0.05), layer(r, -50, 208, 4, 92, 34, 74, 10, -0.03, 0.05), layer(r, 20, 192, 0, 112, 34, 74, 11, 0.02, 0.03), lump(r, 0, 172, 0, 82, 30, 60, 13), thorn(r, 0, 0, 52, 172, 112, 0.27, 8)]; for (let i = -4; i <= 4; i++) for (let j = -1; j <= 1; j++) { if (Math.abs(i) < 1) continue; h.push(column(r, i, j, 13.5, 196, 130 + Math.abs(i) * 9 + r(-18, 18), 0, 4)); } h.push(lump(r, 74, 246, -14, 26, 22, 24, 11), lump(r, 50, 242, -26, 16, 14, 16, 9)); return h; },
    ];
    // Where the top is at x, z.
    const topOf = (hs, x, z, y0 = 320) => { for (let y = y0; y > 40; y -= 2) if (inside(hs, x, y, z) < 0) return y; return null; };
    const rock = (kind, i, seed) => {
      const r = dies(seed), hs = (kind === 'rock' ? ROCKS : kind === 'small' ? SMALLS : LONGS)[i](r), m = mesh(), long = kind === 'long', small = kind === 'small', wide = long ? 120 : small ? 34 : 62, mid = long ? 190 : small ? 80 : 104;
      carve(m, hs, long ? { max: 26, bevel: 5, amp: 3.4, back: -2 } : small ? { max: 15, bevel: 3, amp: 1.5, back: -2 } : { max: 18, bevel: 3.8, amp: 2.2, back: -2 });
      holder(m, EYE[kind] + (long ? 9 : 7), long ? 14 : small ? 8.5 : 11, long ? 1.25 : small ? 0.85 : 1);
      for (let j = 0; j < (long ? 34 : small ? 4 : 9); j++) { const x = r(-wide, wide), z = r(-0.3, 0.75) * (long ? 66 : small ? 22 : 40), y = topOf(hs, x, z); if (y !== null && y > mid) grass(m, r, x, y - 2, z, long ? 9 : 6, long ? 17 : 11); }
      for (let j = 0; j < (long ? 9 : small ? 3 : 5); j++) { const a = r(TAU), x = Math.cos(a) * wide * r(0.5, 0.95), z = Math.abs(Math.sin(a)) * (long ? 50 : small ? 18 : 34), y = topOf(hs, x, z); if (y !== null) { const s = long ? r(5, 9) : small ? r(3, 5) : r(3.5, 6.5); gem(m, r, x, y - 4, z, s, s * r(3.4, 5.5), r(0, 0.5), -x / wide * r(0.3, 0.8)); gem(m, r, x + s, y - 4, z + 2, s * 0.6, s * r(2, 3), r(0.2, 0.7), -x / wide * 1.1); } }
      if (long) { m.mat = WOOD; m.grp = SWAY; for (let j = 0; j < 11; j++) { const x = r(-104, 104), z = r(0, 44), l = r(34, 84); let y = 100; while (y < 230 && inside(hs, x, y, z) > -4) y += 4; const p = r(TAU), q = r(4, 10); bar(m, Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [x + Math.sin(p + t * 5) * q * t, y - l * t, z + Math.cos(p + t * 4) * q * t + 4]; }), r(1.3, 2.6), 5, false, (t) => 1.1 - t * 0.9); } m.mat = STONE; m.grp = 0; }
      dustlings(m, r, long ? 9 : small ? 4 : 6, mid - 14, long ? 146 : small ? 48 : 80, long ? 40 : small ? 16 : 26, long ? 70 : small ? 30 : 46); return done(m);
    };

    /* ----- The one material for all of it ----- */
    const uDark = { value: 0 }; // 0 before a bright sky, where iron and rope must be dark to be seen, 1 at night.
    // The sun stands behind everything, so what you see is lit by the sky on this side: from above on the left, and by the lava's shine.
    const FRONT = `vec3 front(vec3 alb, vec3 n, float ao) { float a = sat(dot(n, vec3(-.46, .58, .67)) * .62 + .38), b = sat(dot(n, vec3(.25, -.8, .54)) * .7 + .3); vec3 sky = uUp * 1.3 + uSky1 * .5 + uSky2 * .2; float l = dot(sky, vec3(.3, .55, .15)); sky = mix(sky, vec3(l), .4) * max(1., .5 / l); return alb * ao * (sky * a * a * 1.7 + uHot * (vec3(.13, .11, .13) * b * b + vec3(.30, .22, .2) * sat(-n.y * .9 - .1))); }`;
    const paint = k.mat({
      uniforms: { uFine: { value: 1 }, uDark },
      head: `
        flat varying vec4 vI, vJ; flat varying vec3 vX, vY; flat varying float vK; varying vec3 vP, vM; varying vec2 vA; flat varying vec2 vC0;
        ${FRONT}
        // vertex
        attribute vec4 aA, iA, iB; attribute vec3 aB;
        // fragment
        uniform float uFine, uDark;
        const vec3 TOPS[5] = vec3[5](vec3(.50, .27, .13), vec3(.07, .15, .19), vec3(.40, .37, .35), vec3(.62, .78, .90), vec3(.20, .30, .08));
        const vec3 LEAF[5] = vec3[5](vec3(.62, .36, .10), vec3(.08, .30, .32), vec3(.20, .16, .13), vec3(.55, .78, .88), vec3(.30, .46, .10));
        const vec3 GEMS[5] = vec3[5](vec3(1., .4, .2), vec3(.62, .22, 1.5), vec3(1., .4, .1), vec3(.18, .95, 1.5), vec3(1., .8, .3));
        vec3 toW(vec3 v) { return normalize(vX * v.x + vY * v.y + cross(vX, vY) * v.z) * .9995; } // (A hair short: 1 - n.v must not go below 0.)
        // How hot stone and iron glow: dark red, orange, then yellow.
        vec3 ember(float t) { return uHot * vec3(t, t * t, t * t * t * 1.3); }
        vec3 shine(vec3 n, float k) { vec3 v = normalize(uCam - vW), h = normalize(vec3(-.5, .72, .48) + v), s = uSky2 * .3 + uUp + uSky1 * .3; return mix(s, vec3(dot(s, vec3(.33))), .5) * pow(max(dot(n, h), 0.), k); }

      `,
      vert: `
        vK = aA.x; vA = aA.yz; vI = iA; vJ = iB; vec3 tx = vec3(1., 0., 0.), ty = vec3(0., 1., 0.); float mv = aA.w;
        if (mv >= 1. && mv < 2.) pos += vec3(sin(uT * .9 + mv * 40.), 1.4 * sin(uT * 1.4 + mv * 61.), 0.) * 3.;
        else if (mv > 9.5 && mv < 10.5) pos.y -= iB.w;
        else if (mv > 10.5 && mv < 11.5) pos.y = pos.y > -120. ? pos.y : pos.y > -220. ? -120. + (pos.y + 120.) * iB.w : pos.y + 100. - 100. * iB.w;
        else if (mv > 11.5 && mv < 12.5) pos.x += sin(uT * 1.7 + position.x * .06 + iA.x * 9.) * uv.y * (vK > 5.5 ? 3. : .06);
        else if (mv > 12.5) { float h = uv.x; pos.z += sin(uT * 7. - h * 6. + iA.x * 9.) * h * 7. * iB.x; pos.y += (sin(uT * 5.3 - h * 5. + iA.x * 9.) * 3. - 5. * h) * h * iB.x; nor = normalize(vec3(-cos(uT * 7. - h * 6. + iA.x * 9.) * .7 * h * sign(nor.z), 0., nor.z)); }
        if (vK > 6.5 && vK < 7.5 && !(iA.w > .5 && iA.w < 1.5) && !(iA.w > 2.5 && iA.w < 3.5)) pos = vec3(pos.x * .4, pos.y * .8, pos.z * .4);
        vP = mv > 10.5 && mv < 11.5 ? pos : position; vM = nor;
        if (aB.z != 0.) { float t = iB.z * aB.z, c = cos(t), s = sin(t); mat2 R = mat2(c, s, -s, c); pos.xy = R * (pos.xy - aB.xy) + aB.xy; nor.xy = R * nor.xy; tx = vec3(c, s, 0.); ty = vec3(-s, c, 0.); }
      `,
      after: 'mat3 r3 = mat3(m); float sc = length(r3[0]); vX = r3 * tx / sc; vY = r3 * ty / sc; vP *= sc; vC0 = m[3].xy;',
      frag: `
        int m = int(vK + .5), zone = int(vI.w + .5); float ao = sat(vA.x), edge = sat(vA.y), heat = vI.y, hot = vI.z; vec3 no = normalize(vM), p = vP; if (!gl_FrontFacing) no = -no; vec3 at = p + vI.x * vec3(371., 97., 211.);
        if (m == ${STONE}) {
          // (Columns: vUv.x is how thick they are plus a die, and their grain runs upwards.)
          bool six = vUv.y > .5; float thick = floor(vUv.x), die = floor((vUv.x - thick) * 64. + .5) / 64.; vec3 P = at / 128.; if (six) P.y *= .42; vec4 q = tri(P, no), f = uFine > .5 ? tri(P * 2.9 + .37, no) : q; vec3 bn = bump(P, no, .55, .22); if (uFine > .5) bn = normalize(bn + (bump(P * 2.9 + .37, no, .42, .2) - no) * .8);
          n = toW(bn); vec3 wn = toW(no);
          // Layers of older and younger stone, rust, worn edges, dust or moss on top.
          float y = p.y + (q.r - .5) * 30.; float band = texture2D(uNoise, vec2(y / 230., vI.x + .13)).r, thin = texture2D(uNoise, vec2(y / 60., vI.x + .5)).r;
          vec3 alb = mix(uRock, vec3(dot(uRock, vec3(.33))), .35) * (.45 + .8 * q.g) * (.55 + .85 * smoothstep(.32, .68, band)) * (.8 + .4 * thin); alb = mix(alb, alb * vec3(1.4, .92, .68), smoothstep(.5, .72, q.r) * .55);
          float cav = ao * ao * mix(.4, 1., smoothstep(.12, .55, q.g * .55 + f.g * .45)) * (1. - .6 * q.b * smoothstep(.42, .6, f.r));
          float wear = edge * smoothstep(.22, .6, f.g * .7 + q.a * .5 + (six ? .22 : 0.));
          // Basalt columns are cracked across, and no two are the same.
          if (six) { float len = thick * 4.2, jy = p.y / len + die * 9. + (q.r - .5) * .16 + .34 * sin(p.y * 1.7 / len + die * 40.), jf = fract(jy), e = min(jf, 1. - jf) * len, real = step(.38, fract(sin(floor(jy + .5) * 7.3 + die * 51.) * 917.3)); cav *= mix(1., smoothstep(.1, 1.7, e), .62 * real); wear = max(wear, smoothstep(4.5, 1.8, e) * smoothstep(1., 1.8, e) * real * step(jf, .5) * .8 * f.g); alb *= .84 + .32 * fract(sin(floor(jy) * 12.9 + die * 78.) * 4375.85); } alb = mix(alb, uRock * 1.7 + .07, wear * .62); cav = mix(cav, 1., wear * .5);
          float top = smoothstep(.5, .74, wn.y * .72 + n.y * .2 + (f.r - .5) * .7 - edge * .12) * smoothstep(.25, .6, ao); alb = mix(alb, TOPS[zone] * (.55 + .7 * f.a) * (.7 + .5 * f.g), top * .92);
          col = shade(alb, n, vW, .86, 0., cav) + front(alb, n, cav);
          // Shining runes on a rock that moves, with arrows along its way.
          if (abs(vJ.x) + abs(vJ.y) > .1) {
            vec2 c = vW.xy - vC0 - vec2(0., vJ.z); float s = abs(vJ.x) > .1 ? abs(c.x) : abs(c.y), t = abs(vJ.x) > .1 ? c.y : c.x, d = length(c), g = 0.;
            g = smoothstep(2., .8, abs(d - 17.)) + smoothstep(1.6, .6, abs(abs(c.x) + abs(c.y) - 10.) * .7) + smoothstep(3.6, 2.4, d);
            float lim = abs(vJ.x) > .1 ? 64. : 46., ch = (s - 25. + abs(t) * .75) / 13., id = floor(ch); if (s > 21. && s < lim && abs(t) < 10.5 && id >= 0.) g += smoothstep(.0, .1, fract(ch)) * smoothstep(.42, .3, fract(ch)) * (.35 + .9 * smoothstep(.5, 1., sin(uT * 6. - id * 1.5)));
            float on = g * smoothstep(.12, .4, wn.z); col = mix(col, col * .3, sat(on * 1.4)) + vec3(.12, 2.3, 3.1) * on * (.8 + .2 * f.g) + vec3(.02, .22, .3) * smoothstep(44., 8., d) * smoothstep(0., .5, wn.z) * (.4 + q.g) * .55;
          }
          // Cracks: they start at the iron and spread, brighter and brighter. A red hot rock has them from the beginning, and is molten below.
          float far = length(p - vec3(0., vJ.w * .4, 0.)) / vJ.w, grow = smoothstep(0., .3, heat * 1.55 - far + (q.r - .5) * .55) * step(.001, heat), molten = 0.;
          if (hot > .5) { molten = smoothstep(.56, .3, q.g * .55 + f.g * .35 + (p.y / vJ.w - .62) * .9 - heat * .2); grow = max(grow, .7); }
          if (grow + molten > .001) {
            float line = max(q.b * q.b, uFine > .5 ? f.b * f.b * smoothstep(.55, .95, heat) * grow * .7 : 0.), soft = (texture2D(uNoise, P.xy, 4.).b * abs(no.z) + texture2D(uNoise, P.zy, 4.).b * abs(no.x) + texture2D(uNoise, P.xz, 4.).b * abs(no.y)) * 2.2, beat = .8 + .2 * sin(uT * (5. + heat * 12.) + p.x * .05);
            float t = line * grow * (.62 + heat * .45) + molten * (.18 + .75 * smoothstep(.35, .7, f.r + .15 * sin(uT * .8 + q.r * 20.))); col = mix(col, col * .25, max(grow * .7, molten)) + ember(min(t * beat, 1.1)) + uHot * vec3(.24, .11, .05) * soft * grow * (.12 + heat * .4) * beat + uHot * vec3(.03, .006, .0) * heat * heat;
          }
        } else if (m == ${IRON} || m == ${RING} || m == ${BRONZE} || m == ${SCALE}) {
          vec3 P = at / (m == ${BRONZE} ? 62. : 34.); vec4 q = tri(P, no); n = toW(m == ${RING} ? bump(P * .55, no, .75, .2) : bump(P, no, .3, .2)); float rust = smoothstep(.5, .7, q.r + (1. - ao) * .35 - edge * .3), up = no.y; vec3 alb; float rough, metal = 1.;
          if (m == ${BRONZE}) { float pat = smoothstep(.46, .66, q.r * .8 + (1. - ao) * .5 + (.5 - q.g) * .4 - edge * .4); alb = mix(vec3(.50, .27, .085), vec3(.07, .20, .16), pat * .8) * (.6 + .6 * q.g); alb = mix(alb, vec3(.95, .62, .26), edge * .6); metal = 1. - pat * .75; rough = mix(.34, .8, pat); }
          else if (m == ${SCALE}) { alb = vec3(1., .66, .2); rough = .28; }
          else { alb = mix(m == ${RING} ? vec3(.30, .285, .29) : vec3(.26, .245, .25), vec3(.22, .085, .035), rust * (m == ${RING} ? .35 : .8)) * (.55 + .8 * q.g); alb = mix(alb, vec3(.6, .57, .55), edge * .6); metal = 1. - rust * .7; rough = mix(.34, .8, rust); alb *= mix(.5, 1.1, uDark); }
          col = shade(alb, n, vW, rough, metal, ao) + front(alb, n, ao) * (1. - .55 * metal) + alb * shine(n, 10.) * .7 + alb * shine(n, 110.) * 5. * (1. - rough);
          if (m == ${RING}) { float f = sq(sat(1. - abs(dot(n, normalize(uCam - vW))))); col += (uRim * .3 + uUp * .5) * f * (.5 + .5 * n.y) + vec3(3., 1.5, .3) * vJ.w * (.1 + f); }
          col += ember(heat * (.35 + .5 * q.g)) * heat * (m == ${BRONZE} ? .6 : .35);
        } else if (m == ${WOOD}) {
          vec4 g = texture2D(uNoise, vec2(vUv.x / 420. + vI.x, vUv.y / 34.)), h = texture2D(uNoise, vec2(vUv.x / 900., vUv.y / 11.)); float grain = g.r * .6 + h.a * .5; n = toW(normalize(no + vec3(0., 0., 0.) + (texture2D(uBump, vec2(vUv.x / 420., vUv.y / 34.)).ggg * 2. - 1.) * vec3(.5, .1, .3)));
          vec3 alb = mix(vec3(.045, .026, .018), vec3(.20, .11, .055), smoothstep(.3, .8, grain)); alb = mix(alb, vec3(.36, .23, .13), edge * .35 * h.a); alb *= 1. - .5 * g.b; col = shade(alb, n, vW, .75, 0., ao) + front(alb, n, ao) * 1.15;
        } else if (m == ${HEMP}) {
          float t = vUv.x / 7. + vUv.y * 3., s = abs(fract(t) - .5) * 2.; vec3 alb = vec3(.42, .26, .12) * (.3 + .75 * sqrt(max(0., 1. - s * s))); n = toW(no); col = shade(alb, n, vW, .85, 0., 1.) + front(alb, n, 1.);
        } else if (m == ${GRASS}) {
          float tip = sat(vUv.y); vec3 alb = LEAF[zone] * mix(.35, 1.25, tip) * (.7 + .6 * sat(vUv.x)); n = toW(no); col = shade(alb, n, vW, .8, 0., ao) + front(alb, n, ao) + alb * uSun * .35 * tip;
        } else if (m == ${GEM}) {
          vec3 g = GEMS[zone]; n = toW(no); float f = sq(1. - max(dot(n, normalize(uCam - vW)), 0.)); col = shade(g * .3, n, vW, .12, 0., 1.) + g * (.22 + .55 * sat(n.y * .4 + .5) * sat(n.x * -.5 + .6) + f * 1.1 + edge * .5) * (.85 + .15 * sin(uT * 1.5 + vI.x * 40.)) + shine(n, 60.) * 1.6;
        } else if (m == ${CLOTH}) {
          vec3 alb = vI.yzw * (.8 + .3 * texture2D(uNoise, vUv * vec2(1., .6)).a) * (1. - .35 * step(.86, abs(vUv.y * 2. - 1.))); n = toW(no); col = shade(alb, n, vW, .8, 0., 1.) + front(alb, n, 1.) + alb * uSun * .1;
        } else if (m == ${LAMP}) { float f = .85 + .15 * sin(uT * 9. + vI.x * 40.) * sin(uT * 5.3 + vI.x * 11.); col = vUv.x < -.5 ? vec3(.3, 3.4, 4.4) : mix(vec3(7., 3.4, .9), vec3(3.6, 1.1, .16), edge) * f; }
        else { // fire inside a machine
          n = no;
          vec2 c = vUv; float d = length(c), a = atan(c.y, c.x), w = texture2D(uNoise, vec2(a / 6.2832 * 2. + d * .6 - uT * .16 - vJ.z * .05, d * .55 - uT * .22)).r, w2 = texture2D(uNoise, c * .8 + vec2(uT * .1, -uT * .13)).r; float t = smoothstep(1.05, .1, d) * .8 + (w - .5) * 1.1 + (w2 - .5) * .7; col = ember(sat(t + .15 + heat * .2) * 1.05) * (.9 + .35 * heat);
        }
        col = mix(col, hazeAt(vW), .4 * smoothstep(-20., -100., vW.z)); // (what stands behind the monkey steps back a little)`,
    });

    /* ----- Copies ----- */
    const all = [];
    const many = (geo, n) => { const m = k.add(geo, paint, n), A = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4), B = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); A.setUsage(T.DynamicDrawUsage); B.setUsage(T.DynamicDrawUsage); m.instanceMatrix.setUsage(T.DynamicDrawUsage); geo.setAttribute('iA', A); geo.setAttribute('iB', B); m.visible = false; const o = { m, A, B, n: 0, max: n }; all.push(o); return o; };
    // One more copy: where, how big, turned round the upright axis and then in the picture; a: seed, cracks, hot, place; b: see the material.
    const lay = (o, x, y, z, s, yaw, roll, a0, a1, a2, a3, b0 = 0, b1 = 0, b2 = 0, b3 = 0) => {
      if (o.n >= o.max) return; const i = o.n++, e = o.m.instanceMatrix.array, j = i * 16, c = Math.cos(yaw), d = Math.sin(yaw), u = Math.cos(roll), v = Math.sin(roll);
      e[j] = u * c * s; e[j + 1] = v * c * s; e[j + 2] = -d * s; e[j + 3] = 0; e[j + 4] = -v * s; e[j + 5] = u * s; e[j + 6] = 0; e[j + 7] = 0; e[j + 8] = u * d * s; e[j + 9] = v * d * s; e[j + 10] = c * s; e[j + 11] = 0; e[j + 12] = x; e[j + 13] = y; e[j + 14] = z; e[j + 15] = 1;
      const A = o.A.array, B = o.B.array, q = i * 4; A[q] = a0; A[q + 1] = a1; A[q + 2] = a2; A[q + 3] = a3; B[q] = b0; B[q + 1] = b1; B[q + 2] = b2; B[q + 3] = b3;
    };
    const rocks = ROCKS.map((_, i) => many(rock('rock', i, 31 + i * 7), 6)), smalls = SMALLS.map((_, i) => many(rock('small', i, 90 + i * 7), 6)), longs = LONGS.map((_, i) => many(rock('long', i, 130 + i * 7), 3));

    // The ring: hand-forged, so not quite round, thinner where the chain has worn it.
    const ringGeo = (() => { const m = mesh(); m.mat = RING; bar(m, circle(0, 0, 0, RUNG + 0.4, 40).map(([x, y, z], i) => { const w = 1 + 0.02 * Math.sin(i / 40 * TAU * 3 + 1) + 0.012 * Math.sin(i / 40 * TAU * 5); return [x * w, y * w, z]; }), 4.8, 11, true, (t) => 1 + 0.05 * Math.sin(t * 50) - 0.2 * Math.max(0, Math.sin(t * TAU)) ** 6); return done(m); })();
    const linkGeo = (() => { const m = mesh(); m.mat = IRON; const p = []; for (let i = 0; i < 6; i++) { const a = i / 5 * Math.PI; p.push([Math.cos(a) * 4.6, 4.6 + Math.sin(a) * 4.6, 0]); } for (let i = 0; i < 6; i++) { const a = Math.PI + i / 5 * Math.PI; p.push([Math.cos(a) * 4.6, -4.6 + Math.sin(a) * 4.6, 0]); } bar(m, p, 2.1, 6, true); return done(m); })();
    const ring = many(ringGeo, 10), links = many(linkGeo, 170);
    // A chain from one point to another.
    const PITCH = 13.6;
    const chain = (x0, y0, z0, x1, y1, z1, seed, heat = 0, s = 1) => { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy, z1 - z0), a = Math.atan2(-dx, dy), n = Math.max(1, Math.round(l / PITCH / s)); for (let i = 0; i < n; i++) { const w = (i + 0.5) / n; lay(links, x0 + dx * w, y0 + dy * w, lerp(z0, z1, w), s * clamp(l / n / PITCH / s, 0.8, 1.3), i & 1 ? 1.35 : -0.22, a, seed + i * 0.13, heat, 0, 0); } };


    /* ----- What stands in the lava ----- */
    // A pillar of basalt. Its top is at 0; between 120 and 220 below that it is stretched until it reaches the lava.
    const pillarGeo = (seed) => {
      const r = dies(seed), m = mesh(), hs = [layer(r, 0, -9, -32, 64, 20, 46, 10)]; m.grp = TALL;
      // (Nothing of it comes forward of z = 16: the monkey swings past in front.)
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 0; j++) { const x = i * 29.4, z = (j + (i & 1) / 2) * 34 - 18, d = Math.hypot(x / 78, (z + 46) / 62); if (d > 1.25) continue; hs.push(column(r, i, j, 17, d < 0.72 ? -8 : d < 0.95 ? -d * 40 + r(-60, 20) : r(-300, -80), -390, 0, -18)); }
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, q = r(24, 42); hs.push(lump(r, Math.cos(a) * 72, -300 + r(-14, 14), Math.sin(a) * 34 - 34, q, q * 1.2, q * 0.8, 10)); }
      const core = brick(0, -205, -56, 104, 370, 40); core.col = 17.5; core.A = 17; core.whole = true; hs.push(core); // (no light may fall through between the columns)
      hs.push(lump(r, -44, -8, -10, 16, 11, 14, 9), lump(r, 50, -20, -14, 14, 16, 13, 9)); carve(m, hs, { max: 34, bevel: 4.2, amp: 2.6, back: -0.9 });
      m.grp = 0; for (let j = 0; j < 7; j++) grass(m, r, r(-48, 48), -1, r(-40, 6), 5, 12); return done(m);
    };
    const pillars = [201, 208].map((s) => many(pillarGeo(s), 4));
    const footing = (g, x, y, z, seed, s = 1) => { const sea = -Math.max(g.lavaAt(x - 60), g.lavaAt(x), g.lavaAt(x + 60)), H = (y - sea) / s; lay(pillars[seed < 0.5 ? 0 : 1], x, y, z, s, (seed * 7 % 1) * 0.9 - 0.45, 0, seed, 0, 0, Math.floor(x / M / PLACE) % 5, 0, 0, 0, Math.max(0.05, (H - 205) / 100)); sign(HALO, x, sea + 8, -34, 150 * s, 46, 0, 1.5, 0.4, 0.04, 0.5); };

    // The cliff the run starts from, with the camp. It is made in its place in the world.
    const cliff = many((() => {
      const r = dies(300), m = mesh(), top = -LEDGE.y, hs = [layer(r, -196, top - 23, -40, 76, 46, 86, 10), layer(r, -92, top - 27, -34, 80, 54, 92, 10), layer(r, 6, top - 21, -22, 55, 42, 70, 9), layer(r, -150, top - 66, -34, 112, 50, 90, 10), layer(r, -34, top - 62, -26, 74, 48, 78, 9), thorn(r, 22, 6, 34, top - 40, top - 128, 0.14, 7, -8), thorn(r, 8, -30, 40, top - 40, top - 190, 0.3, 7, -22), brick(-130, top - 420, -60, 210, 720, 100)];
      for (let i = 0; i < 8; i++) for (let j = -1; j <= 1; j++) { const e = Math.max(0, i - 4) * 60; hs.push(column(r, i, j, 22, top - 66 - e - (j === 1 ? r(30, 260) : j ? r(0, 40) : r(0, 130)), top - 800, -250, 0)); }
      for (let i = 0; i < 9; i++) { const q = r(30, 58); hs.push(lump(r, -290 + i * 44, -DEEP + r(-16, 26), r(18, 60), q, q, q * 0.8, 10)); }
      hs.push(lump(r, -238, top + 12, -46, 34, 30, 30, 11), lump(r, -205, top + 2, -14, 17, 13, 15, 9), lump(r, 44, top - 2, -34, 15, 11, 14, 9), lump(r, -262, top - 90, 10, 32, 60, 40, 10)); carve(m, hs, { max: 32, bevel: 5, amp: 3 });
      for (let j = 0; j < 26; j++) { const x = r(-262, 50); if (x > -30 && x < 24) continue; grass(m, r, x, topOf(hs, x, 30, 240) || top - 3, r(24, 44), 8, 17); } for (let j = 0; j < 10; j++) grass(m, r, r(-180, 44), top - 2, r(-60, -20), 7, 20);
      // The post with a lamp and a coil of rope.
      beam(m, WOOD, [-96, top - 8, -34], [-93, top + 104, -34], 13); beam(m, WOOD, [-110, top + 90, -34], [-42, top + 96, -34], 9); beam(m, WOOD, [-92, top + 58, -34], [-62, top + 91, -34], 6.5); beam(m, IRON, [-100.5, top + 74, -34], [-86.5, top + 74.6, -34], 16, 6); m.mat = BRONZE; m.at = place(-93, top + 103, -34, -Math.PI / 2, 0, 0); turned(m, 0, 0, 0, [[9.5, 0], [9.5, 3], [5, 6], [0.1, 13]], 8, 1); m.at = null;
      m.mat = HEMP; for (let i = 0; i < 4; i++) bar(m, circle(-93 + i * 0.7, top + 36 - i, -25 + i * 1.6, 15 - i * 0.6, 20).map(([x, y, z]) => [x, (y - top - 36) * 1.35 + top + 36, z]), 2.5, 6, true); bar(m, [[-97, top + 58, -26], [-93, top + 60, -20], [-89, top + 57, -22], [-90, top + 46, -20], [-92, top + 34, -19]], 2.4, 6); for (let i = 0; i < 3; i++) bar(m, circle(-48 + i * 3, top + 95.6 + i * 0.3, -34, 6.2, 12, 2), 1.8, 5, true);
      // The flag pole, a chest, a keg and two low posts with a rope at the edge.
      beam(m, WOOD, [-172, top - 10, -52], [-166, top + 176, -52], 7); m.mat = BRONZE; turned(m, -166, top + 180, -52, [[0.1, -6], [4.5, -4], [6, 0], [4.5, 4], [0.1, 6]], 10, 1); beam(m, WOOD, [-150, top + 13, -20], [-112, top + 13, -24], 25, 24, { bevel: 2.2 }); beam(m, IRON, [-144, top + 13, -20.6], [-140, top + 13, -21], 26.4, 25.4); beam(m, IRON, [-122, top + 13, -23], [-118, top + 13, -23.4], 26.4, 25.4); m.mat = BRONZE; rivet(m, -131, top + 16, -9, 3.4);
      m.mat = WOOD; m.at = place(-196, top - 1, 14, -Math.PI / 2, 0, 0); turned(m, 0, 0, 0, [[10.5, 0], [13.5, 9], [14, 14], [13.5, 19], [10.5, 28], [9.5, 27], [0.1, 27]], 14, 1); m.mat = IRON; turned(m, 0, 0, 0, [[12.6, 6], [13.9, 6], [14.4, 9.5], [13, 9.5]], 14, 0.6); turned(m, 0, 0, 0, [[13, 18.5], [14.3, 18.5], [13.6, 22], [12, 22]], 14, 0.6); m.at = null;
      return done(m);
    })(), 1);

    // The spinner: a ring of old stone, a fire inside, a bronze wheel with blades that turns, a small wheel that turns with it.
    const hub = many((() => {
      const r = dies(400), m = mesh(), hs = []; for (let i = 0; i < 11; i++) { const a0 = (i + 0.03) / 11 * TAU + 0.2, a1 = (i + 0.97) / 11 * TAU + 0.2, a = (a0 + a1) / 2, c = Math.cos(a), s = Math.sin(a), R1 = 82 + r(-2, 3); hs.push(hull([cut(c, s, 0, c * R1, s * R1, 0), cut(-c, -s, 0, c * 57, s * 57, 0), cut(Math.sin(a0), -Math.cos(a0), 0, 0, 0, 0), cut(-Math.sin(a1), Math.cos(a1), 0, 0, 0, 0), [0, 0, 1, -19 + r(-2, 2)], [0, 0, -1, 66], cut(c, s, 1.1, c * (R1 - 1), s * (R1 - 1), -25)])); }
      carve(m, hs, { max: 24, bevel: 3, amp: 1.1 }); carve(m, [layer(r, 0, -88, -44, 58, 34, 34, 9), lump(r, -44, -78, -40, 24, 20, 24, 10), lump(r, 46, -80, -42, 22, 18, 24, 10)], { max: 24, bevel: 3.4, amp: 1.6 });
      m.mat = BRONZE; for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + 0.2; m.at = place(Math.cos(a) * 69.5, Math.sin(a) * 69.5, -18, 0, 0, a); carve(m, [brick(0, 0, 0, 24, 8, 5)], { max: 60, bevel: 1.3, amp: 0, plain: true }); rivet(m, -8, 0, 2.5, 2.2); rivet(m, 8, 0, 2.5, 2.2); } m.at = null;
      turned(m, 0, 0, 0, [[59.5, -40], [60.5, -17], [57, -14.5], [54, -17], [54, -50]], 44, 1.2);
      m.mat = FIRE; const c0 = put(m, 0, 0, -50, 0, 0, 1, 1, 0, 0, 0), ro = circle(0, 0, -50, 56, 30).map(([x, y, z]) => put(m, x, y, z, 0, 0, 1, 1, 0, x / 56, y / 56)); ro.forEach((a, i) => m.i.push(c0, a, ro[(i + 1) % 30]));
      m.mat = BRONZE; m.pivot = [0, 0, 1]; cog(m, 0, 0, -32, -20, 37, 45, 51.5, 20); for (let i = 0; i < 10; i++) { const a = (i + 0.3) / 10 * TAU; rivet(m, Math.cos(a) * 41, Math.sin(a) * 41, -20, 1.7); }
      for (let b = 0; b < 9; b++) { const rows = []; for (let i = 0; i <= 6; i++) { const t = i / 6, R = lerp(10, 39, t), row = []; for (let j = 0; j <= 3; j++) { const w = j / 3, a = b / 9 * TAU + t * 0.75 + (w - 0.5) * lerp(0.55, 0.42, t), z = -30 + w * 12 - t * 3, l = 0.55; row.push(put(m, Math.cos(a) * R, Math.sin(a) * R, z, Math.sin(a) * l, -Math.cos(a) * l, 0.83, 0.35 + 0.65 * w, j === 3 ? 1 : 0, R, w * 12)); } rows.push(row); } for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const A = rows[i], B = rows[i + 1]; m.i.push(A[j], B[j], A[j + 1], B[j], B[j + 1], A[j + 1]); } }
      turned(m, 0, 0, 0, [[13, -36], [13, -17], [10, -12], [6.5, -9], [6.5, 6], [4.5, 8.5], [0.1, 9]], 18, 1.2); for (let i = 0; i < 6; i++) rivet(m, Math.cos(i / 6 * TAU) * 10, Math.sin(i / 6 * TAU) * 10, -12, 1.5);
      m.pivot = [-57, -57, -51.5 / 24]; cog(m, -57, -57, -20, -9, 6, 19, 25, 10); m.mat = IRON; turned(m, -57, -57, 0, [[6.5, -20], [6.5, -6], [4, -4], [0.1, -3.5]], 10, 1); m.pivot = [0, 0, 0]; return done(m);
    })(), 3);

    // The lift: a gallows with two wheels, and the counterweight (SINK: let down by iB.w). 0, 0 is where the ring ends up.
    const WHEEL = 20, WA = [-WHEEL, 80, 0], WB = [-152, 80, -62];
    const wheel = (m, x, y, z, R, f) => { m.pivot = [x, y, f]; m.mat = BRONZE; turned(m, x, y, z, [[R - 5, -5.5], [R + 4, -5.5], [R + 4, -3.5], [R - 1, -1.2], [R - 1, 1.2], [R + 4, 3.5], [R + 4, 5.5], [R - 4, 5.5], [R - 5, 3], [R - 5, -5.5]], 26, 0.9); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; beam(m, BRONZE, [x + Math.cos(a) * 3, y + Math.sin(a) * 3, z], [x + Math.cos(a) * (R - 3), y + Math.sin(a) * (R - 3), z], 4.6, 5); } turned(m, x, y, z, [[6.5, -7], [6.5, 6], [4, 8], [0.1, 8.4]], 12, 1); m.pivot = [0, 0, 0]; };
    const gallows = many((() => {
      const r = dies(500), m = mesh(), X = -86, Z = -32; beam(m, WOOD, [X, -336, Z], [X + 2, 122, Z], 19); beam(m, WOOD, [-196, 90, Z], [26, 94, Z], 17, 18); beam(m, WOOD, [X + 2, 8, Z], [-24, 86, Z], 11); beam(m, WOOD, [X - 2, 8, Z], [-146, 84, Z], 11); beam(m, WOOD, [X, -240, Z - 6], [X - 34, -334, Z - 14], 11); beam(m, WOOD, [X, -240, Z - 4], [X + 36, -334, Z - 8], 11);
      for (const [x0, x1, y, h] of [[X - 11.5, X + 14, 92, 7], [X - 11, X + 13, 4, 6], [X - 11, X + 12, -244, 7]]) beam(m, IRON, [x0, y, Z], [x1, y + 0.6, Z], h * 1.6, 23); for (const [x, y] of [[X - 6, 92], [X + 8, 92], [X - 6, 4], [X + 7, 4]]) { m.mat = IRON; rivet(m, x, y, Z + 11.5, 2.2); }
      m.mat = BRONZE; m.at = place(X + 2, 121, Z, -Math.PI / 2, 0, 0); turned(m, 0, 0, 0, [[13.5, 0], [13.5, 4], [8, 8], [3, 10], [0.1, 24]], 8, 1.2); m.at = place(-196, 90, Z, 0, -Math.PI / 2, 0); turned(m, 0, 0, 0, [[12, -6], [12.5, 2], [8, 4], [0.1, 5]], 8, 1); m.at = place(26, 94, Z, 0, Math.PI / 2, 0); turned(m, 0, 0, 0, [[12, -6], [12.5, 2], [8, 4], [0.1, 5]], 8, 1); m.at = null;
      beam(m, IRON, [WA[0], WA[1], Z], [WA[0], WA[1], 9], 6); beam(m, IRON, [WB[0], WB[1], WB[2] - 6], [WB[0], WB[1], Z], 6); beam(m, IRON, [WA[0], WA[1] - 2, 9], [WA[0], WA[1] + 26, 9], 5, 3); beam(m, IRON, [WA[0], WA[1] + 25, 9.5], [WA[0], WA[1] + 23, Z], 5, 4); wheel(m, ...WA, WHEEL, 1); wheel(m, ...WB, WHEEL, 1);
      m.mat = HEMP; for (let i = 0; i < 5; i++) bar(m, circle(X + 1, 44 + i * 4.4, Z, 12.6, 14, 1), 2.3, 5, true); for (let i = 0; i < 4; i++) bar(m, circle(X, -130 + i * 4.4, Z, 12.6, 14, 1), 2.3, 5, true);
      m.mat = STONE; carve(m, [layer(r, X, -330, -60, 42, 26, 30, 9), lump(r, X + 34, -326, -48, 15, 12, 14, 9)], { max: 24, bevel: 3, amp: 1.6 });
      // The weight: a block of stone in iron bands.
      m.grp = SINK; m.mat = STONE; const cx = WB[0] - WHEEL, cz = WB[2], y0 = 80, cy = y0 - 64, box = (w, h, dp, c) => { const pl = brick(cx, cy, cz, w, h, dp).pl; for (const [a, b, e] of [[1, 1, 0], [1, 0, 1], [0, 1, 1]]) for (const s of [1, -1]) for (const t of [1, -1]) { const nx = a * s, ny = b * (a ? t : s), nz = e * t; pl.push(cut(nx, ny, nz, cx + nx * (w / 2 - c), cy + ny * (h / 2 - (a ? 0 : c)), cz + nz * dp / 2)); } return hull(pl); };
      carve(m, [box(68, 78, 58, 13)], { max: 15, bevel: 4.5, amp: 1.6 }); m.mat = IRON; for (const [y, w] of [[cy + 17, 70.5], [cy - 17, 70.5]]) carve(m, [brick(cx, y, cz, w, 9, 60.5)], { max: 60, bevel: 1.4, amp: 0.1, plain: true }); for (const x of [-17, 17]) { carve(m, [brick(cx + x, cy, cz, 9, 80.5, 61.5)], { max: 60, bevel: 1.4, amp: 0.1, plain: true }); for (const y of [17, -17]) rivet(m, cx + x, cy + y, cz + 30.6, 3); }
      bar(m, circle(cx, y0 - 14, cz, 8, 14), 3, 7, true); beam(m, IRON, [cx - 22, y0 - 22, cz], [cx + 22, y0 - 22, cz], 7, 14); m.grp = 0; return done(m);
    })(), 2);

    // A post of the cable. 0, 0 is where the cable ends, UP above the place the ring starts from, so the trolley hangs below the cable.
    const UP = 30;
    const posts = many((() => {
      const r = dies(600), m = mesh(), Z = -46; beam(m, WOOD, [0, -178, Z], [0, 34, Z], 22); beam(m, WOOD, [-46, -178, Z - 4], [-7, -70, Z], 12); beam(m, WOOD, [46, -178, Z - 4], [7, -70, Z], 12); beam(m, WOOD, [-34, 8, Z - 2], [34, 8, Z - 2], 13, 12);
      for (const y of [22, -62, -150]) beam(m, IRON, [-13.5, y, Z], [13.5, y + 0.5, Z], 10, 26); m.mat = IRON; for (const y of [22, -62, -150]) for (const x of [-7, 7]) rivet(m, x, y, Z + 13, 2.2);
      m.mat = BRONZE; m.at = place(0, 33, Z, -Math.PI / 2, 0, 0); turned(m, 0, 0, 0, [[16, 0], [16, 5], [10, 10], [4, 12], [0.1, 24]], 8, 1.4); m.at = null; beam(m, IRON, [0, 0, Z + 8], [0, -3, -4], 8, 10); beam(m, IRON, [0, -28, Z + 10], [0, -5, -6], 5, 6);
      turned(m, 0, 0, 0, [[8, -7], [12.5, -7], [12.5, -4.5], [9.5, -2], [9.5, 2], [12.5, 4.5], [12.5, 7], [6, 7], [5, 9.5], [0.1, 10]], 20, 1);
      m.mat = HEMP; for (let i = 0; i < 5; i++) bar(m, circle(0, -34 + i * 4.4, Z, 15, 14, 1), 2.3, 5, true); m.mat = STONE; carve(m, [layer(r, 0, -176, Z - 14, 50, 22, 30, 9)], { max: 24, bevel: 3, amp: 1.4 }); return done(m);
    })(), 4);
    const trolley = many((() => {
      const m = mesh(); for (const x of [-14, 14]) { m.pivot = [x, UP + 11, 1]; m.mat = BRONZE; turned(m, x, UP + 11, 0, [[5, -5], [12.5, -5], [12.5, -3.5], [9, -1], [9, 1], [12.5, 3.5], [12.5, 5], [4, 5]], 18, 0.8); m.mat = IRON; for (let i = 0; i < 3; i++) rivet(m, x + Math.cos(i * 2.1) * 8, UP + 11 + Math.sin(i * 2.1) * 8, 5, 1.6); m.pivot = [0, 0, 0]; }
      for (const z of [8, -8]) { beam(m, IRON, [-19, UP + 11, z], [19, UP + 11, z], 6, 3.4); beam(m, BRONZE, [-14, UP + 10, z], [0, 17, z * 0.45], 6, 3.4); beam(m, BRONZE, [14, UP + 10, z], [0, 17, z * 0.45], 6, 3.4); } m.mat = IRON; for (const x of [-14, 14]) rivet(m, x, UP + 11, 9.6, 3); beam(m, IRON, [0, 19, -5], [0, 19, 5], 8, 8); m.mat = BRONZE; rivet(m, 0, 19, 5, 3); return done(m);
    })(), 3);
    // A lamp (its hook is at 0, 0), a piece of cloth, and the engine of a rock that moves.
    const lamps = many((() => {
      const m = mesh(); m.mat = IRON; bar(m, circle(0, -3, 0, 3, 10), 0.9, 5, true); m.at = place(0, 0, 0, -Math.PI / 2, 0, 0); turned(m, 0, 0, 0, [[9.5, -10], [8, -8.5], [3, -6], [2, -5], [0.1, -5]], 8, 0.7); turned(m, 0, 0, 0, [[7, -28], [8.4, -27], [8.4, -24.5], [5, -24]], 8, 0.6); m.mat = LAMP; turned(m, 0, 0, 0, [[5.6, -25], [6.4, -17], [5.6, -9]], 8, 3); m.at = null; m.mat = IRON;
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.5; bar(m, [[Math.cos(a) * 7.4, -9, Math.sin(a) * 7.4], [Math.cos(a) * 8.2, -17, Math.sin(a) * 8.2], [Math.cos(a) * 7.4, -26, Math.sin(a) * 7.4]], 0.9, 4); } return done(m);
    })(), 16);
    const flags = many((() => { const m = mesh(); m.mat = CLOTH; m.grp = WAVE; for (const s of [1, -1]) { const rows = []; for (let i = 0; i <= 8; i++) { const t = i / 8; rows.push([0, 0.5, 1].map((v) => put(m, t * 30 - (v === 0.5 && i === 8 ? 7 : 0), (v - 0.5) * 17 * (1 - 0.35 * t), 0, 0, 0, s, 1, 0, t, v))); } for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) { const A = rows[i], B = rows[i + 1], q = [A[j], B[j], B[j + 1], A[j], B[j + 1], A[j + 1]]; m.i.push(...(s > 0 ? q : q.reverse())); } } return done(m); })(), 36);
    const jets = many((() => { const m = mesh(); m.mat = BRONZE; m.at = place(0, 0, 0, -Math.PI / 2, 0, 0); turned(m, 0, 0, 0, [[9, -8], [9, 1], [7, 3], [7, 7], [11.5, 16], [10, 17], [6, 8], [4, 7]], 14, 0.9); m.mat = LAMP; turned(m, 0, 0, 0, [[7, 8.5], [0.1, 8.6]], 12, 0.2); for (let i = m.u.length - 1; i > m.u.length - 2 * 13 * 4 - 1; i--) m.u[i] = -1; m.at = null; m.mat = IRON; m.at = place(0, 0, 0, -Math.PI / 2, 0, 0); turned(m, 0, 0, 0, [[9.2, -3], [10.6, -3], [10.6, 0], [9.2, 0]], 14, 0.5); return done(m); })(), 10);

    /* ----- Cords: the rope, the cables, the lines with flags -----
       Every cord is a row of 64 points in a small picture, which the shader reads to bend a round bar along it. */
    const PTS = 64, ROWS = 14, way = new Float32Array(PTS * ROWS * 4), wayTex = new T.DataTexture(way, PTS, ROWS, T.RGBAFormat, T.FloatType);
    const cordA = new T.InstancedBufferAttribute(new Float32Array(ROWS * 4), 4), cordB = new T.InstancedBufferAttribute(new Float32Array(ROWS * 4), 4);
    const cords = (() => {
      const N = 8, g = new T.InstancedBufferGeometry(), p = [], ix = []; for (let i = 0; i < PTS; i++) for (let j = 0; j <= N; j++) p.push(i, j / N, 0); for (let i = 0; i < PTS - 1; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, b = a + N + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(p.length), 3)); g.setIndex(ix); g.setAttribute('cA', cordA); g.setAttribute('cB', cordB); g.instanceCount = 0;
      const mat = k.mat({
        uniforms: { uWay: { value: wayTex }, uDark },
        head: `flat varying vec4 vB; flat varying float vT; varying vec3 vC2; uniform float uDark; ${FRONT}
          // vertex
          attribute vec4 cA, cB; uniform sampler2D uWay; vec4 pt(int i) { return texelFetch(uWay, ivec2(clamp(i, 0, ${PTS - 1}), int(cA.x)), 0); }`,
        after: `int i = int(pos.x); vec4 A = pt(i - 1), P = pt(i), B = pt(i + 1); vec3 t = normalize(B.xyz - A.xyz + vec3(1e-4, 0., 0.)), s = normalize(vec3(-t.y, t.x, 0.) + vec3(0., 1e-4, 0.)), b = cross(t, s); float an = pos.y * 6.28318;
          vN = s * cos(an) + b * sin(an); w = vec4(P.xyz + vN * cA.y * (i == 0 || i == ${PTS - 1} ? .55 : 1.), 1.); vUv = vec2(P.w, pos.y); vT = cA.z; vB = cB; vC2 = t;`,
        frag: `
          float day = mix(.6, 1.1, uDark);
          if (vT < .5) { // twisted hemp
            float ph = vUv.y * 3. - vUv.x / 13., s = abs(fract(ph) - .5) * 2., f = texture2D(uNoise, vec2(ph * .7, vUv.x / 60.)).a; vec3 alb = mix(vec3(.46, .27, .11), vec3(.70, .46, .21), f) * day * (.1 + .95 * sqrt(max(0., 1. - s * s * .96)));
            n = normalize(n + vC2 * (fract(ph) - .5) * -1.1) * .9995; col = shade(alb, n, vW, .82, 0., 1.) + front(alb, n, 1.) * 1.25;
          } else { // steel wire, or a thin line; the last part of a cable is gold
            float ph = vUv.y * 5. - vUv.x / 16., s = abs(fract(ph) - .5) * 2.; vec3 alb = (vT < 1.5 ? vec3(.21, .20, .21) : vec3(.20, .12, .07)) * day * (.15 + .9 * sqrt(1. - s * s * .95)); n = normalize(n + vC2 * (fract(ph) - .5) * -.8) * .9995;
            float gold = smoothstep(vB.x - 12., vB.x + 12., vUv.x) * smoothstep(vB.y + 12., vB.y - 12., vUv.x); alb = mix(alb, vec3(1., .66, .2) * (.5 + .5 * sqrt(1. - s * s * .95)), gold); col = shade(alb, n, vW, .5, vT < 1.5 ? .4 : 0., 1.) + front(alb, n, 1.) * .9;
            col += vec3(2.6, 1.25, .22) * gold * (.35 + vB.z * .5 + .8 * pow(max(.5 + .5 * sin(vUv.x * .05 - uT * 7.), 0.), 6.));
          }`,
      });
      const m = k.add(g, mat); return { g, m, n: 0 };
    })();
    // One more cord: f(t) gives the point at t (0 to 1), as [x, y, z].
    const cord = (f, R, type = 0, b0 = 0, b1 = 0, b2 = 0) => {
      const c = cords.n; if (c >= ROWS) return 0; cords.n++; let l = 0, X = 0, Y = 0, Z = 0; for (let i = 0; i < PTS; i++) { const [x, y, z] = f(i / (PTS - 1)), o = (c * PTS + i) * 4; if (i) l += Math.hypot(x - X, y - Y, z - Z); X = x; Y = y; Z = z; way[o] = x; way[o + 1] = y; way[o + 2] = z; way[o + 3] = l; }
      const A = cordA.array, B = cordB.array; A[c * 4] = c; A[c * 4 + 1] = R; A[c * 4 + 2] = type; B[c * 4] = b0 < 0 ? 1e6 : b0 * l; B[c * 4 + 1] = b1 * l; B[c * 4 + 2] = b2; return l;
    };

    /* ----- Lights: laid over the picture. How solid they are is apart from how bright, so gold is seen before a bright sky too. ----- */
    const glow = { transparent: true, depthWrite: false, fog: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor };
    const MAXS = 150, sP = new T.InstancedBufferAttribute(new Float32Array(MAXS * 4), 4), sS = new T.InstancedBufferAttribute(new Float32Array(MAXS * 4), 4), sC = new T.InstancedBufferAttribute(new Float32Array(MAXS * 4), 4);
    const HALO = 0, DOT = 1, AIM = 2, JET = 3, DROP = 4, STAR = 5, SHADE = 6;
    const signs = (() => {
      const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('sP', sP); g.setAttribute('sS', sS); g.setAttribute('sC', sC); g.instanceCount = 0;
      const m = k.add(g, k.mat({ ...glow,
        head: `flat varying vec4 vS, vL; varying vec2 vQ;
          // vertex
          attribute vec4 sP, sS, sC;`,
        after: 'float c = cos(sP.w), s = sin(sP.w); vec2 z = pos.xy * sS.xy; w = vec4(sP.xyz + vec3(z.x * c - z.y * s, z.x * s + z.y * c, 0.), 1.); vQ = pos.xy; vS = sS; vL = sC;',
        frag: `float d = length(vQ), al = vS.w; int t = int(vS.z + .5); col = vec3(0.); a = 0.;
          if (t == ${HALO}) { float g = pow(sat(1. - d), 2.2); col = vL.rgb * g * al; }
          else if (t == ${DOT}) { float e = fwidth(d); float core = smoothstep(.62 + e, .62 - e, d), rim = smoothstep(1., .72, d); col = vL.rgb * core * al; a = rim * al * mix(.55, 1., core); }
          else if (t == ${AIM}) { // the circle round the next ring; vL.a: 0 to 1, how far its beat is
            float R = d * 60., e = max(fwidth(R), .6), an = atan(vQ.y, vQ.x), r1 = 30. + 2.5 * sin(vL.a * 6.2832), w1 = smoothstep(2.4 + e, 2.4 - e, abs(R - r1)), dark = smoothstep(10., 2.5, abs(R - r1)) * .6;
            float q = an + uT * .7, seg = abs(fract(q / 1.5708) - .5) * 1.5708, tip = 38. + 2.5 * sin(vL.a * 6.2832), hook = smoothstep(e, -e, max(abs(R - tip - 4.) - 4.5, seg * R - (R - tip) * .95)); float wave = fract(vL.a), r2 = 30. + wave * 26., w2 = smoothstep(2.6, .4, abs(R - r2)) * (1. - wave) * (1. - wave);
            float on = max(w1, hook), inside = smoothstep(r1, r1 * .4, R) * .0 + exp(-abs(R - r1) * .12) * .32; col = (vL.rgb * (on * 1.7 + w2 * .9) + vec3(1.6, .75, .15) * inside * (1. - on)) * al; a = sat(max(on, dark + w2 * .6)) * al; }
          else if (t == ${JET}) { float u = vQ.y * .5 + .5, x = abs(vQ.x), w1 = mix(.55, .08, u) * (.85 + .15 * sin(uT * 40. + u * 9. + vL.a)), g = smoothstep(w1, w1 * .2, x) * (1. - u) * smoothstep(0., .06, u), h = smoothstep(w1 * 1.9, 0., x) * (1. - u) * .5; col = (vL.rgb * h + mix(vL.rgb, vec3(2.4), .55) * g * g * 1.6) * al; a = g * .55 * al; }
          else if (t == ${DROP}) { vec2 q = vQ; q.x /= mix(1., .16, smoothstep(-.4, 1., q.y)); float r = length(vec2(q.x, min(0., q.y + .4) * 1.6 + max(0., q.y + .4) * .72)); float g = smoothstep(.62, .4, r); col = (mix(uHot, vec3(9., 4.5, 1.2), smoothstep(.45, .0, r)) * g + uHot * .12 * sq(sat(1. - d))) * al; a = g * al; }
          else if (t == ${STAR}) { vec2 q = abs(vQ); float g = sat(1. - d); g = pow(max(g, 0.), 3.) * .6 + smoothstep(.09, .0, q.x * q.y * 6. + d * .06) * g * g; col = vL.rgb * g * al; }
          else { a = pow(sat(1. - d), 1.4) * al; col = vL.rgb * a; }`,
      })); m.renderOrder = 6; return { g, m, n: 0 };
    })();
    const sign = (t, x, y, z, w, h, rot, r, g, b, al, more = 0) => { const i = signs.n; if (i >= MAXS || al < 0.004) return; signs.n++; const p = sP.array, s = sS.array, c = sC.array, j = i * 4; p[j] = x; p[j + 1] = y; p[j + 2] = z; p[j + 3] = rot; s[j] = w; s[j + 1] = h; s[j + 2] = t; s[j + 3] = al; c[j] = r; c[j + 1] = g; c[j + 2] = b; c[j + 3] = more; };

    // The gold line: a band along the part of the way where letting go is perfect.
    const gold = (() => {
      const N = 80, g = new T.BufferGeometry(), p = [], ix = []; for (let i = 0; i <= N; i++) for (const s of [-1, 1]) p.push(i / N, s, 0); for (let i = 0; i < N; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(p.length), 3)); g.setIndex(ix); const u = { gA: { value: new T.Vector4() }, gB: { value: new T.Vector4() }, gC: { value: new T.Vector4() }, gD: { value: new T.Vector4() } };
      const m = k.add(g, k.mat({ ...glow, side: T.DoubleSide, uniforms: { ...u, uDark },
        head: `varying vec2 vQ; uniform float uDark; uniform vec4 gA, gB, gC, gD; // gA: middle, radius, kind; gB: from, to, length, how wide; gC: how strong, on it, where the monkey is, burst; gD: the cable
          // vertex
          vec2 at(float t) { float q = mix(gB.x, gB.y, t); if (gA.w < .5) return gA.xy + vec2(sin(q), -cos(q)) * gA.z; if (gA.w < 1.5) return vec2(gA.x, q); return mix(gA.xy, gD.xy, q) - vec2(0., gD.z * 4. * q * (1. - q)); }`,
        after: 'vec2 c = at(pos.x), t = normalize(at(pos.x + .01) - at(pos.x - .01)); w = vec4(c + vec2(t.y, -t.x) * pos.y * gB.w, -14., 1.); vQ = vec2(pos.x * gB.z, pos.y * 46.);',
        frag: `float L = gB.z, x = vQ.x, y = abs(vQ.y), cap = 26., dx = max(0., max(cap - x, x - L + cap)), D = length(vec2(dx * .55, y)), on = gC.y, thick = (6.5 + 2.5 * on) * mix(.3, 1.08, smoothstep(0., .42, min(x, L - x) / L)) + gC.w * 7.;
          float soft = smoothstep(0., cap * 1.3, min(x, L - x)), core = smoothstep(thick, thick - 2.6, D), rim = smoothstep(thick + 3.6, thick + .8, D) - core, near = exp(-sq((x - cap - gC.z * (L - 2. * cap)) / 26.)) * on;
          float flow = texture2D(uNoise, vec2(x / 260. - uT * .32, vQ.y / 90.)).r, run = pow(max(.5 + .5 * sin(x * .06 - uT * 7.), 0.), 4.), glow = exp(-max(0., D - thick) * .095) * (.55 + .45 * on);
          // Before a bright sky the gold is deep and has a dark edge; at night it shines.
          float shineK = mix(.62, 1., uDark); col = mix(vec3(1.5, .58, .04), vec3(2.3, 1.3, .26), smoothstep(thick, 0., D) * .75 + run * .4 + .35 * smoothstep(.25, .1, abs(fract(x / 30. - abs(vQ.y) * -.035 - uT * 1.6) - .5))) * core * shineK * (.7 + .45 * flow + .5 * on + 1.2 * near) + mix(vec3(.30, .06, .0), vec3(.75, .20, .0), uDark) * rim * .9; a = max(core * .98, rim * .9); a = max(a, glow * mix(.5, .25, uDark)); col += vec3(1.5, .5, .04) * glow * (1. - core) * (.42 + .5 * on + near) * mix(.55, 1., uDark);
          // Sparkles that run along it.
          for (int i = 0; i < 2; i++) { float f = float(i), s = 22. + f * 9., u = x / s - uT * (1.6 + f * .8), id = floor(u); vec2 h = texture2D(uNoise, vec2(id * .137 + f * .3, .31 + id * .071)).ra, q = vec2((fract(u) - .5) * s, vQ.y - (h.x - .5) * 78.); float tw = sq(.5 + .5 * sin(uT * 6. + id * 2.4)), e = length(q); col += vec3(3.2, 2.1, .8) * (exp(-e * e * .22) + exp(-abs(q.x * q.y) * .7 - e * .32) * .5) * tw * (.7 + .8 * on); }
          float edge = smoothstep(46., 26., y); col *= soft * gC.x * edge; a *= soft * gC.x * edge;`,
      })); m.renderOrder = 5; m.visible = false; return { m, u, L: null, k: 0, fade: 0, burst: 0 };
    })();

    /* ----- Every picture ----- */
    const kinds = { rock: [rocks, 51, 104, 140], small: [smalls, 42, 80, 100], long: [longs, 104, 190, 250] }, FLAGS = [[0.62, 0.05, 0.03], [0.80, 0.36, 0.04], [0.22, 0.05, 0.26], [0.03, 0.28, 0.30]];
    const lamp = (x, y, z, s, seed, a = 1) => { const w = calm() ? 0 : Math.sin(S.t * 1.7 + seed * 30) * 0.12; lay(lamps, x, y, z, s, seed * 6, w, seed, 0, 0, 0); const f = 0.88 + 0.12 * Math.sin(S.t * 9 + seed * 40); sign(HALO, x + Math.sin(w) * 17 * s, y - 17 * s, z + 12, 58 * s, 58 * s, 0, 1.5, 0.62, 0.14, 0.75 * f * a); sign(HALO, x + Math.sin(w) * 17 * s, y - 17 * s, z + 13, 20 * s, 20 * s, 0, 2.6, 1.5, 0.5, 0.8 * f * a); };
    const flag = (x, y, z, s, roll, seed, wave) => { const c = FLAGS[Math.floor(seed * 97) % 4]; lay(flags, x, y, z, s, 0, roll, seed, c[0], c[1], c[2], calm() ? 0.15 : wave, 0, 0, 0); };
    const aim = { r: null, k: 0 };
    let dark = 0, plump = 1; // plump: on a small screen rings, rope and gold line are drawn thicker, or nobody would see them.
    const SIZE = { rock: 1, small: 0.92, long: 1.3, lift: 1.08, spin: 1.1, zip: 1 }, rim = (r) => RUNG * SIZE[r.kind] * plump;
    const flush = () => {
      for (const o of all) { o.m.visible = o.n > 0; o.m.count = o.n; if (o.n) { o.m.instanceMatrix.needsUpdate = o.A.needsUpdate = o.B.needsUpdate = true; } }
      cords.m.visible = cords.n > 0; cords.g.instanceCount = cords.n; if (cords.n) { wayTex.needsUpdate = cordA.needsUpdate = cordB.needsUpdate = true; } signs.m.visible = signs.n > 0; signs.g.instanceCount = signs.n; sP.needsUpdate = sS.needsUpdate = sC.needsUpdate = true;
    };

    const drawRock = (r, id, seed, y, zone, heat, next, still) => {
      const [set, eye, mid, size] = kinds[r.kind], big = SIZE[r.kind], tilt = -(r.tilt || 0), t = S.t + seed * 50, sh = still || r.state !== 1 ? 0 : heat * heat * 3, sx = Math.sin(t * 71) * sh, sy = Math.sin(t * 89 + 1) * sh, bob = still ? 0 : Math.sin(t * 1.1) * 1.5, c = Math.cos(tilt), s = Math.sin(tilt);
      // The rock turns round its own middle; its eye goes with it, and the chain links the eye to the ring.
      const px = r.x + sx, py = y + sy + bob + mid, ex = px + s * (mid - eye + 7), ey = py - c * (mid - eye + 7), loose = r.state === 2 && r.wait < 0, rx = loose ? ex + s * 40 : r.x, ry = loose ? ey - c * 40 * big : y, ax = r.ax ? 1 : 0, ay = r.ay ? 1 : 0;
      // (The shape's own middle is mid above its 0.)
      lay(set[Math.floor(hash(id, 43) * set.length)], px + s * mid, py - c * mid, 0, 1, (hash(id, 44) < 0.5 ? 0 : Math.PI) + (hash(id, 45) - 0.5) * 1.1, tilt, seed, heat, r.hot ? 1 : 0, zone, ax, ay, mid, size); chain(rx, ry + rim(r) - 1, 0, ex, ey - 4, 0, seed, heat * 0.6, big); hoop(r, rx, ry, seed, heat, next, zone);
      if (ax || ay) {
        const w = ax ? 68 : 62; for (const d of [-1, 1]) { const go = ax ? -d * (r.vx || 0) / 90 : (r.vy || 0) / -90, f = 0.18 + clamp(go, 0, 1) * 0.82, jx = px + d * w, jy = py + (ax ? 0 : -4), a = ax ? -d * Math.PI / 2 : Math.PI, fl = 1 + 0.12 * Math.sin(t * 47 + d); lay(jets, jx, jy, 6, 1, 0, a + tilt, seed, 0, 0, zone); const len = 18 + 40 * f * fl, ox = ax ? d * (14 + len) : 0, oy = ax ? 0 : -(14 + len); sign(JET, jx + ox, jy + oy, 8, 15 + 4 * f, len, a, 0.1, 1.3, 1.9, 0.45 + 0.5 * f, d); sign(HALO, jx + (ax ? d * 16 : 0), jy - (ax ? 0 : 16), 9, 30, 30, 0, 0.1, 1.2, 1.7, 0.6 * f); }
      }
      if (r.hot && r.state < 2) { const n = k.q > 0 ? 4 : 2; for (let i = 0; i < n; i++) { const p = (S.t * 0.55 + hash(i, id + 60)) % 1, j = Math.floor(S.t * 0.55 + hash(i, id + 60)), dx = (hash(i + j * 7, id + 61) - 0.5) * 86, y0 = py - 26 - (1 - Math.abs(dx) / 43) * 14, fall = Math.max(0, p - 0.35) * 1.6, al = p < 0.35 ? p / 0.35 : 1 - clamp((p - 0.8) / 0.2, 0, 1); sign(DROP, px + dx, y0 - fall * fall * 190, 14, 5.5, 11 + fall * 16, 0, 1, 1, 1, al); } sign(HALO, px, py - 26, -30, 130, 92, 0, 1.5, 0.36, 0.04, 0.42); }
      if (heat > 0.35 && r.state < 2) sign(HALO, px, py - 8, -30, size, size * 0.72, 0, 1.6, 0.36, 0.04, (heat - 0.35) * 0.9);
    };
    // The ring you hang on, with a soft shadow behind it so that it stands out from a bright sky, and a glint.
    const hoop = (r, x, y, seed, heat, next, zone) => {
      const t = S.t + seed * 50, big = SIZE[r.kind] * plump, on = r.state === 1, free = r.state === 0; let yaw = 0.34 + Math.sin(t * 0.8) * 0.12, roll = 0; const q = game.rope; if (on && q && q.r === r) { yaw = 0.16; roll = Math.atan2(q.ux, q.uy) * 0.35; }
      lay(ring, x, y, 0, big, yaw, roll, seed, heat * 0.3, 0, zone, 0, 0, 0, next); sign(SHADE, x, y, -16, 40 * big, 40 * big, 0, 0.1, 0.03, 0.02, (free || on ? 0.42 : 0.15) * (1.1 - dark)); if (free || on) sign(HALO, x, y, -15, 52 * big, 52 * big, 0, 1.1, 0.55, 0.2, (free ? 0.75 : 0.36) + 0.3 * (plump - 1));
      if (free) { const g = (t * 0.45) % 1; if (g < 0.22) sign(STAR, x - 11 * big, y + 13 * big, 7, 17, 17, 0.2, 1.6, 1.45, 1.1, Math.sin(g / 0.22 * Math.PI) * 0.9); }
    };
    const drawLift = (r, seed, y, zone, heat, next) => {
      const x = r.x, y0 = -(r.by - r.rise), l1 = y0 + WA[1] - y, arc = WHEEL * Math.PI / 2, D = Math.hypot(WA[0] - WB[0], WB[2]), down = 66 + r.rise * (1 - (y0 - y) / r.rise), total = l1 + arc * 2 + D + down, first = rim(r) + 4, n = Math.round((total + 5 - first) / PITCH) + 1, step = (total + 5 - first) / (n - 1), turn = -l1 / WHEEL;
      lay(gallows, x, y0, 0, 1, 0, 0, seed, heat * 0.5, 0, zone, 0, 0, -turn, down); footing(game, x - 86, y0 - 322, -58, seed);
      for (let i = 0; i < n; i++) {
        let s = first + i * step, X, Y, Z, a = 0; const odd = i & 1;
        if (s < l1) { X = x; Y = y + s; Z = 0; } else if ((s -= l1) < arc) { const w = s / WHEEL; X = x + WA[0] + Math.cos(w) * WHEEL; Y = y0 + WA[1] + Math.sin(w) * WHEEL; Z = 0; a = w; } else if ((s -= arc) < D) { const w = s / D; X = x + lerp(WA[0], WB[0], w); Y = y0 + WA[1] + WHEEL; Z = WB[2] * w; a = Math.PI / 2; } else if ((s -= D) < arc) { const w = s / WHEEL + Math.PI / 2; X = x + WB[0] + Math.cos(w) * WHEEL; Y = y0 + WB[1] + Math.sin(w) * WHEEL; Z = WB[2]; a = w; } else { X = x + WB[0] - WHEEL; Y = y0 + WB[1] - (s - arc); Z = WB[2]; }
        lay(links, X, Y, Z, 1, odd ? 1.35 : -0.22, a, seed + i * 0.13, i < 6 ? heat * 0.5 : 0, 0, zone);
      }
      hoop(r, x, y, seed, heat, next, zone); lamp(x - 62, y0 + 82, -20, 1.15, seed); flag(x - 84, y0 + 136, -32, 1.5, 0.05, seed, 1);
    };
    const drawSpin = (r, seed, y, zone, heat, next) => { lay(hub, r.x, y, 0, 1, 0, 0, seed, heat, 0, zone, 0, 0, -(r.turn || 0), 0); footing(game, r.x, y - 98, -58, seed, 1.05); hoop(r, r.x, y, seed, heat, next, zone); sign(SHADE, r.x, y, -4, 34, 34, 0, 0.12, 0.03, 0.01, 0.55); sign(HALO, r.x, y, -14, 96, 96, 0, 1.5, 0.42, 0.05, 0.22 + heat * 0.25); };
    const drawZip = (r, seed, y, zone, next) => {
      const q = game.rope, on = q && q.r === r, A = [r.bx, -r.by + UP], B = [r.x2, -r.y2 + UP], k1 = clamp((r.x - r.bx) / (r.x2 - r.bx), 0, 1), dir = Math.atan2(-(r.y2 - r.by + r.sag * 4 * (1 - 2 * k1)), r.x2 - r.bx), dip = (r.dip || 0) * 0.5;
      for (const [P, d] of [[A, -1], [B, 1]]) { const s = hash(r.n, 70 + d); lay(posts, P[0], P[1], 0, 1, 0, 0, s, 0, 0, Math.floor(P[0] / M / PLACE) % 5); footing(game, P[0], P[1] - 172, -58, s); lamp(P[0] - 32 * d, P[1] + 1, -40, 1.1, s); flag(P[0] + 2, P[1] + 46, -46, 1.1, 0.05, s, 1); cord((t) => [P[0] + d * 62 * t, P[1] - 176 * t, -46 * t - 4 * t], 2.4, 1, -1, 0, 0); }
      const len = cord((t) => { const c = game.cable(r, t); return [c.x, -c.y + UP - dip * Math.sin(Math.PI * t), 0]; }, 3.9, 1, ...r.gold, on ? 1 : 0);
      // A second line behind it, with flags and lamps.
      const behind = (t) => { const c = game.cable(r, t); return [c.x, -c.y + UP - 4 - 26 * 4 * t * (1 - t), -44]; }; cord(behind, 1.5, 2, -1, 0, 0); const n = Math.round(len / 62); for (let i = 1; i < n; i++) { const [x, Y, z] = behind(i / n); if (Math.abs(x - S.cx) > k.w / 2 + 60) continue; if (i % 5 === 3) lamp(x, Y, z, 0.8, hash(i, r.n)); else flag(x, Y - 1, z, 0.9, -Math.PI / 2 + Math.sin(S.t * 2 + i) * 0.1 + (on ? -0.25 : 0), hash(i, r.n + 5), 0.7); }
      lay(trolley, r.x, y, 0, 1, 0, dir * 0.6, seed, 0, 0, zone, 0, 0, -(r.x - r.bx) / 9, 0); hoop(r, r.x, y, seed, 0, next, zone);
    };
    // The rope from the ring to the hands, its knot, and the rope that curls back after you let go.
    const knot = (r, ux, uy, R, f) => { const cx = r.x + ux * R, cy = -(r.y + (r.dip || 0) * 0.5) - uy * R, tx = uy, ty = ux; cord((t) => { if (t < 0.72) { const a = t / 0.72 * TAU * 2.6 + 2, w = (t / 0.72 - 0.5) * 13, c = Math.cos(a) * 6.8 * plump; return [cx + tx * w + ux * c, cy + ty * w - uy * c, Math.sin(a) * 6.8 * plump]; } const s = (t - 0.72) / 0.28; return [cx + tx * (6 + s * 5) + ux * -5 + Math.sin(S.t * 4 + s * 3) * s * 3, cy + ty * 6 + uy * 5 - s * 25, 4 + s * 3]; }, 2.1 * f * plump, 0, -1); };
    const drawRope = (g) => {
      const q = g.rope, o = S.old;
      if (q) { const h = hands(g), r = q.r, y = -(r.y + (r.dip || 0) * 0.5), s = S.throwT, R = rim(r), x0 = r.x + q.ux * (R + 4), y0 = y - q.uy * (R + 4), x1 = h.x + q.ux * 7, y1 = -h.y - q.uy * 7, reach = Math.min(1, 0.25 + s / 0.07), amp = 24 * Math.exp(-s * 9.5), nx = q.uy, ny = q.ux; cord((t) => { const u = 1 - reach * (1 - t), w = amp * Math.sin(t * 13 - s * 46) * Math.sin(Math.PI * t); return [lerp(x0, x1, u) + nx * w, lerp(y0, y1, u) + ny * w, 0]; }, 2.75 * plump, 0, -1); if (reach >= 1) knot(r, q.ux, q.uy, R, 1); }
      else if (o && o.r.state !== 3) { const e = o.t / 0.45, r = o.r, ry = -(r.y + (r.dip || 0) * 0.5), L = o.L * (1 - 0.72 * ease(clamp(e, 0, 1))), a0 = Math.atan2(-(o.y - r.y), o.x - r.x), sw = -Math.sin(e * 2.6) * 0.9; const R = rim(r); let x = r.x + Math.cos(a0) * R, y = ry + Math.sin(a0) * R, was = 0; cord((t) => { const a = a0 + sw * t + Math.sin(t * 9 - e * 14) * 0.8 * Math.min(1, e * 4) + t * t * t * e * 9, st = (t - was) * L; was = t; x += Math.cos(a) * st; y += Math.sin(a) * st; return [x, y, t * e * 12]; }, 2.75 * plump * (1 - e ** 4), 0, -1); knot(r, (o.x - r.x) / o.L, (o.y - r.y) / o.L, R, 1 - e ** 3); }
    };
    const drawGold = (g, d) => {
      const q = g.rope, u = gold.u; let show = 0;
      if (q) {
        const r = q.r, v = r.gold, mk = g.mark(q), m = clamp(mk, 0, 1);
        // Dim on the way back, where letting go is no good, and hidden for the first turn of a spinner.
        const wait = r.kind === 'spin' && !q.loops, back = !(r.kind === 'zip' || (r.kind === 'lift' && r.up < 1)) && (g.p.vx - r.vx) * q.uy - (g.p.vy - r.vy) * q.ux < 0, on = g.golden(q) && !back;
        // The rope is still being pulled in: the line lies where you will be, not where you would be now.
        const end = r.kind === 'spin' ? SPIN_L : Math.max(SHORT, Math.min(q.want || q.L * PULL, g.lavaNear(r.x, q.L * 0.8) - LOW - r.y)), L = q.L > end ? lerp(end, q.L, clamp(mk + 1, 0, 1)) : q.L; gold.k = Math.min(1, gold.k + d * 6); gold.fade = 0; gold.on = lerp(gold.on || 0, on ? 1 : 0, 1 - Math.exp(-d * 18)); gold.see = lerp(gold.see || 0, wait ? 0 : back ? 0.3 : 1, 1 - Math.exp(-d * 14)); show = gold.k * gold.see;
        if (r.kind === 'zip') { const a = v[0] - 0.02, b = v[1] + 0.02; u.gA.value.set(r.bx, -r.by + UP, 0, 2); u.gD.value.set(r.x2, -r.y2 + UP, r.sag, 0); u.gB.value.set(a, b, (b - a) * Math.hypot(r.x2 - r.bx, r.y2 - r.by), 46 * plump); show *= 0.8; }
        else if (r.kind === 'lift' && r.up < 1) { const a = -(r.by - r.rise * v[0] + L) - 14, b = -(r.by - r.rise * v[1] + L) + 14; u.gA.value.set(r.x, 0, 0, 1); u.gB.value.set(a, b, b - a, 46 * plump); }
        else { const z = r.kind === 'lift' ? GOLD.flat : v, w = (TUNE.zone - 1) * 0.12, e = 15 / L, a = Math.asin(clamp(z[0] - w, -1, 1)) - e, b = Math.asin(clamp(z[1] + w, -1, 1)) + e; u.gA.value.set(r.x, -r.y, L, 0); u.gB.value.set(a, b, (b - a) * L, 46 * plump); }
        u.gC.value.set(show, gold.on, m, 0); gold.good = on;
      } else if (gold.k > 0) { gold.fade += d; const e = gold.fade / (gold.good ? 0.35 : 0.15); if (e >= 1) gold.k = 0; else { show = 1 - e; u.gC.value.set((1 - e) * gold.k, gold.good ? 1 : 0, u.gC.value.z, gold.good ? e : 0); } }
      gold.m.visible = show > 0.01;
    };
    // The ring the rope would go to: a circle round it, and dots on the way there.
    const drawAim = (g, d, still) => {
      const n = g.state === 'air' || g.state === 'ledge' ? g.pick() : null; if (n && n !== aim.r) { aim.r = n; aim.k = 0; } aim.k = clamp(aim.k + (n ? d * 7 : -d * 9), 0, 1); const r = aim.r; if (!r || aim.k <= 0) return; const y = -(r.y + (r.dip || 0) * 0.5), big = Math.max(1, SIZE[r.kind]) * plump, p = g.p, e = aim.k; sign(AIM, r.x, y, 12, 60 * big * (1.35 - 0.35 * e), 60 * big * (1.35 - 0.35 * e), 0, 1.75, 1.45, 0.75, e, still ? 0.25 : S.t * 1.25 % 1000);
      if (g.state === 'air' && n) { const dx = r.x - p.x, dy = y + p.y, l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, from = 46 * big_(), to = l - 44 * big, st = 19, off = still ? 0 : (S.t * 60) % st, dot = 6.4 * plump; for (let s = from + off; s < to; s += st) { const a = clamp((s - from) / 30, 0, 1) * clamp((to - s) / 20, 0, 1) * e; sign(DOT, p.x + ux * s, -p.y + uy * s, 6, dot, dot, 0, 3, 2.3, 0.9, a); } }
    };
    const big_ = big;

    return {
      reset() { gold.k = 0; gold.m.visible = false; aim.r = null; aim.k = 0; },
      update(g, d) {
        for (const o of all) o.n = 0; plump = 1 + 0.4 * clamp((k.far - 1400) / 500, 0, 1); cords.n = 0; signs.n = 0; paint.uniforms.uFine.value = k.q > 0 ? 1 : 0;
        const sk = k.light; dark = clamp(1.25 - (sk.sky1[0] + sk.sky1[1] + sk.sky2[0] + sk.sky2[1]) * 0.28, 0.4, 1); uDark.value = dark;
        const L = S.cx - k.w / 2 - 210, R = S.cx + k.w / 2 + 210, still = calm(); drawAim(g, d, still); const next = aim.r && aim.k > 0 ? aim.r : null;
        for (const r of g.rings) {
          if (r.state === 3 || Math.max(r.x, r.x2) < L || Math.min(r.x, r.bx) > R) continue;
          const seed = hash(r.n, 41), y = -(r.y + (r.dip || 0) * 0.5), zone = Math.floor(r.x / M / PLACE) % 5, heat = r.kind === 'zip' ? 0 : clamp(r.used / holds(r), 0, 1), lit = r === next ? aim.k * (0.7 + 0.3 * Math.sin(S.t * 8)) : r.state === 1 ? 0.45 : r.state === 0 ? 1 + (plump - 1) : 0;
          if (r.kind === 'zip') drawZip(r, seed, y, zone, lit); else if (r.kind === 'lift') drawLift(r, seed, y, zone, heat, lit); else if (r.kind === 'spin') drawSpin(r, seed, y, zone, heat, lit); else drawRock(r, r.n, seed, y, zone, heat, lit, still);
        }
        if (L < 100) { lay(cliff, 0, 0, 0, 1, 0, 0, 0.37, 0, 0, 0); lamp(-45, -LEDGE.y + 90, -34, 1.25, 0.31); flag(-165, -LEDGE.y + 158, -52, 2.5, 0.03, 0.083, 1); }
        drawRope(g); drawGold(g, d); flush();
      },
    };
  };

  /* ---------- The monkey ----------
     A snow monkey made in code. Its body and head are soft blobs melted into each other and turned into a skin of triangles
     (blobs(), skin()). The body hangs on bones (bend() works them out), the fur is the same skin drawn again and again, each
     time a bit further out, with only the hairs left standing. Sizes: 90 units tall, feet at y = 0, looking along z, its left
     is +x. In the game it is turned to the right, half towards you, so its left hand is the far one. */
  PARTS.monkey = (k) => {
    const { U } = k, soft = (a, b, x) => { const v = clamp((x - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }, V3 = T.Vector3, v = (x, y, z) => new V3(x, y, z);

    /* ----- How shapes are made ----- */
    // Blobs melt into each other. ball: an ellipsoid. limb: a stick with two thicknesses. k: how softly it melts into what came before. cut: taken away instead.
    const ball = (x, y, z, rx, ry, rz, o = {}) => ({ limb: false, x, y, z, rx, ry, rz, ux: 0, uy: 0, uz: 0, r: 0, dr: 0, uu: 1, c: Math.cos(o.turn || 0), s: Math.sin(o.turn || 0), k: 3, cut: false, bone: 0, len: 0, comb: [0, -1, 0], ...o });
    const limb = (a, b, ra, rb, o = {}) => { const u = b.map((v, i) => v - a[i]); return { ...ball(...a, 1, 1, 1), limb: true, ux: u[0], uy: u[1], uz: u[2], uu: u[0] * u[0] + u[1] * u[1] + u[2] * u[2], r: ra, dr: rb - ra, ...o }; };
    // How far a point is from the skin of all blobs together (minus: inside). D gets the distance to each one.
    const blobs = (list) => (x, y, z, D) => {
      let d = 1e3;
      for (let i = 0; i < list.length; i++) {
        const o = list[i]; let a = x - o.x, b = y - o.y, c = z - o.z, e;
        if (o.limb) { const h = Math.max(0, Math.min(1, (a * o.ux + b * o.uy + c * o.uz) / o.uu)); a -= o.ux * h; b -= o.uy * h; c -= o.uz * h; e = Math.sqrt(a * a + b * b + c * c) - o.r - o.dr * h; }
        else { const p = (a * o.c - c * o.s) / o.rx, q = (a * o.s + c * o.c) / o.rz; b /= o.ry; const n = Math.sqrt(p * p + b * b + q * q), m = Math.sqrt(p * p / (o.rx * o.rx) + b * b / (o.ry * o.ry) + q * q / (o.rz * o.rz)); e = m > 1e-6 ? n * (n - 1) / m : -Math.min(o.rx, o.ry, o.rz); }
        if (D) D[i] = e; if (o.cut) { const h = Math.max(o.k - Math.abs(d + e), 0) / o.k; d = Math.max(d, -e) + h * h * o.k * 0.25; } else { const h = Math.max(o.k - Math.abs(d - e), 0) / o.k; d = Math.min(d, e) - h * h * o.k * 0.25; }
      } return d;
    };
    // The skin where f is 0, in a box, with triangles of about size s. Only looks closely where the skin is near.
    function skin(f, lo, hi, s) {
      const nx = Math.ceil((hi[0] - lo[0]) / s) + 1, ny = Math.ceil((hi[1] - lo[1]) / s) + 1, nz = Math.ceil((hi[2] - lo[2]) / s) + 1, v = new Float32Array(nx * ny * nz), at = (i, j, l) => i + nx * (j + ny * l), B = 4, near = B * s * 0.87 * 1.25 + s, live = [];
      for (let l = 0; l < nz; l += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
        const d = f(lo[0] + (i + B / 2) * s, lo[1] + (j + B / 2) * s, lo[2] + (l + B / 2) * s), on = Math.abs(d) < near; if (on) live.push(i, j, l);
        for (let c = l; c < Math.min(nz, l + B); c++) for (let b = j; b < Math.min(ny, j + B); b++) for (let a = i; a < Math.min(nx, i + B); a++) v[at(a, b, c)] = on ? f(lo[0] + a * s, lo[1] + b * s, lo[2] + c * s) : d;
      }
      const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], nor = [], idx = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], q = new Float32Array(8), g = [0, 0, 0];
      const slope = (x, y, z) => { const e = 0.3; g[0] = f(x + e, y, z) - f(x - e, y, z); g[1] = f(x, y + e, z) - f(x, y - e, z); g[2] = f(x, y, z + e) - f(x, y, z - e); const n = Math.sqrt(g[0] * g[0] + g[1] * g[1] + g[2] * g[2]) || 1; g[0] /= n; g[1] /= n; g[2] /= n; };
      // One point in every small box the skin goes through, moved onto the skin.
      for (let m = 0; m < live.length; m += 3) for (let l = live[m + 2]; l < Math.min(nz - 1, live[m + 2] + B); l++) for (let j = live[m + 1]; j < Math.min(ny - 1, live[m + 1] + B); j++) for (let i = live[m]; i < Math.min(nx - 1, live[m] + B); i++) {
        let neg = 0; for (let c = 0; c < 8; c++) { q[c] = v[at(i + (c & 1), j + (c >> 1 & 1), l + (c >> 2))]; if (q[c] < 0) neg++; } if (!neg || neg === 8) continue;
        let x = 0, y = 0, z = 0, n = 0; for (const [a, b] of E) if (q[a] < 0 !== q[b] < 0) { const t = q[a] / (q[a] - q[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
        x = lo[0] + (i + x / n) * s; y = lo[1] + (j + y / n) * s; z = lo[2] + (l + z / n) * s; for (let t = 0; t < 2; t++) { slope(x, y, z); const d = f(x, y, z); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; } slope(x, y, z);
        id[at(i, j, l)] = pos.length / 3; pos.push(x, y, z); nor.push(g[0], g[1], g[2]);
      }
      const face = (a, b, c, d, turn) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (turn) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); };
      for (let m = 0; m < live.length; m += 3) for (let l = live[m + 2]; l < Math.min(nz - 1, live[m + 2] + B); l++) for (let j = live[m + 1]; j < Math.min(ny - 1, live[m + 1] + B); j++) for (let i = live[m]; i < Math.min(nx - 1, live[m] + B); i++) {
        const a = v[at(i, j, l)] < 0, o = at(i, j, l);
        if (j && l && a !== v[o + 1] < 0) face(id[at(i, j - 1, l - 1)], id[at(i, j, l - 1)], id[at(i, j - 1, l)], id[o], !a);
        if (i && l && a !== v[o + nx] < 0) face(id[at(i - 1, j, l - 1)], id[at(i, j, l - 1)], id[at(i - 1, j, l)], id[o], a);
        if (i && j && a !== v[o + nx * ny] < 0) face(id[at(i - 1, j - 1, l)], id[at(i, j - 1, l)], id[at(i - 1, j, l)], id[o], !a);
      } return { pos, nor, idx };
    }

    /* ----- The bones: where each one starts, in the standing monkey with its arms stretched out ----- */
    const HIPS = 0, CHEST = 1, ARM = [2, 5], LEG = [8, 11], TAIL = 14, BONES = 19, SIDE = [1, -1]; // Side 0 is its left: the far one.
    const J = Array.from({ length: BONES + 1 }, () => v(0, 0, 0)), TAILS = [[0, 20, -7.5], [0, 19, -15], [0, 19, -23], [0, 20, -31], [0, 21.5, -38.5], [0, 23, -45]], NECK = v(0, 48.5, -0.5);
    J[HIPS].set(0, 25, 0); J[CHEST].set(0, 33, 0); SIDE.forEach((s, i) => { J[ARM[i]].set(9.5 * s, 44, 0); J[ARM[i] + 1].set(28.5 * s, 44, 0); J[ARM[i] + 2].set(47 * s, 44, 0); J[LEG[i]].set(5.6 * s, 23.5, 0); J[LEG[i] + 1].set(6.6 * s, 13.8, 1.2); J[LEG[i] + 2].set(7 * s, 4.4, 0); }); TAILS.forEach((p, i) => J[TAIL + i].set(...p));

    /* ----- The shapes ----- */
    const body = [
      ball(0, 21, -1, 10.4, 7.8, 9.8, { len: 3.8 }), ball(0, 27, 1.8, 11.6, 9.8, 10.8, { k: 6, len: 3.6 }), ball(0, 38.5, 0.4, 9.2, 8.8, 8, { k: 9, bone: CHEST, len: 4.6 }), limb([0, 43, 0], [0, 53, 0.5], 6, 5.4, { k: 5, bone: CHEST, len: 2.4 }),
      ...SIDE.flatMap((s, i) => [ball(8.2 * s, 43.2, -0.3, 4.4, 4.4, 4.4, { k: 4, bone: CHEST, len: 3.3 }),
        limb([9.5 * s, 44, 0], [28.5 * s, 44, 0], 3.8, 3.1, { k: 4, bone: ARM[i], len: 3, comb: [s, -0.35, -0.1] }), limb([28.5 * s, 44, 0], [46.8 * s, 44, 0], 3.5, 2.6, { k: 3, bone: ARM[i] + 1, len: 3.8, comb: [s, -0.4, -0.1] }),
        limb([5.6 * s, 23, 0], [6.6 * s, 13.8, 1.2], 6, 4.2, { k: 4, bone: LEG[i], len: 3.5 }), limb([6.6 * s, 13.8, 1.2], [7 * s, 5.6, 0], 4, 3, { k: 3, bone: LEG[i] + 1, len: 3.3 })]),
      ...TAILS.slice(0, 5).map((p, i) => limb(p, TAILS[i + 1], 2.7 - i * 0.12, 2.6 - i * 0.12, { k: 2.5, bone: TAIL + i, len: 3.6 + i * 0.75, comb: [0, 0, -2.4] })),
    ];
    const hand = [ball(50.6, 44, 0, 4.2, 2.4, 3.9), limb([45, 44, 0], [49, 44, 0], 2.3, 2.6), ...[[2.9, 4.6], [1, 5.4], [-1, 5.1], [-2.8, 4]].map(([z, l]) => limb([53, 44, z * 0.92], [53 + l, 43.8, z * 1.4], 1.5, 1.35, { k: 0.8 })), limb([49, 43.4, 2.4], [52.4, 42.4, 6.8], 1.75, 1.45, { k: 1.8 })];
    const foot = [ball(7, 3, -1, 3.4, 3, 3.6), limb([7, 7, 0], [7, 4, 0], 2.7, 3), ball(7, 2.5, 4, 4.2, 2.4, 5.6), ...[3.1, 1.1, -0.9].map((x, i) => limb([7 + x, 2.1, 7.8], [7 + x * 1.25, 1.8, 11.6 - (i ? 0 : 0.9)], 1.75, 1.6, { k: 1.3 })), limb([4.4, 2.2, 3], [2.2, 1.9, 7.8], 2, 1.7, { k: 2 })];
    // The head has its own middle at (0, 0, 0), about 65 units up, and turns round its neck.
    const PIVOT = v(0, -15.5, -2.5), EYE = [6.4, 0.9, 10.2, 5.8], EARS = 9;
    const head = [
      ball(0, 1.8, -1.8, 15.9, 12.8, 14), ball(0, -5, -0.5, 15.2, 9.6, 12, { k: 7 }), ball(0, -0.5, 5.5, 13.2, 11, 9.2, { k: 5 }), limb([-6.6, 7, 11.2], [6.6, 7, 11.2], 3, 3, { k: 4 }),
      ball(0, -6.4, 13.4, 7.8, 5.6, 6, { k: 4 }), ball(3.5, -5.7, 16.6, 4.1, 3.9, 3.7, { k: 3 }), ball(-3.5, -5.7, 16.6, 4.1, 3.9, 3.7, { k: 3 }), ball(0, -10.4, 13.2, 5, 3.4, 4.4, { k: 3 }), limb([0, 3.4, 12.6], [0, -1.6, 18], 2.1, 2.1, { k: 3 }),
      ...SIDE.map((s) => ball(18.2 * s, 3.4, -2.4, 5.6, 6.2, 2.4, { k: 2, turn: 0.45 * s })), ...SIDE.map((s) => ball(18.7 * s, 3.2, 0.4, 3.7, 4.2, 2, { k: 1, turn: 0.45 * s, cut: true })),
      ball(0, -1.9, 19.7, 2.7, 1.8, 1.7, { k: 1.6 }),
    ];
    // Where the bare face ends (minus: inside). The same sum is in FACE below.
    const faceD = (x, y, z) => { x = Math.abs(x); const a = Math.hypot(x - 6.2, y - 1.4) - 7.9, b = Math.hypot(x * 0.92, y + 6.8) - 9.5, h = Math.max(4 - Math.abs(a - b), 0) / 4; return Math.min(a, b) - h * h + Math.max(0, 4 - z) * 1.3; };

    /* ----- From shapes to meshes ----- */
    // Everything a mesh needs, for every point. mark: 0 fur, 1 or -1 a hand (left, right), 2 a foot, 3 an ear, 4 a brow.
    const join = (list, layers) => {
      const n = list.reduce((s, m) => s + m.pos.length / 3, 0), geo = layers ? new T.InstancedBufferGeometry() : new T.BufferGeometry(), idx = []; let at = 0;
      const A = { position: 3, normal: 3, aFur: 4, aBone: 3, aWeight: 3, aMark: 1 }, B = {}; for (const key in A) B[key] = new Float32Array(n * A[key]);
      for (const m of list) { B.position.set(m.pos, at * 3); B.normal.set(m.nor, at * 3); B.aFur.set(m.fur, at * 4); if (m.bone) { B.aBone.set(m.bone, at * 3); B.aWeight.set(m.weight, at * 3); } B.aMark.fill(m.mark || 0, at, at + m.pos.length / 3); if (m.marks) B.aMark.set(m.marks, at);
        for (let i = 0; i < m.idx.length; i += 3) { const [a, b, c] = [m.idx[i], m.idx[i + 1], m.idx[i + 2]]; if (!layers || m.fur[a * 4] + m.fur[b * 4] + m.fur[c * 4] > 0.15) idx.push(a + at, b + at, c + at); } at += m.pos.length / 3; }
      for (const key in A) geo.setAttribute(key, new T.BufferAttribute(B[key], A[key])); geo.setIndex(idx); geo.setAttribute('aLayer', layers ? new T.InstancedBufferAttribute(new Float32Array(layers).map((_, i) => i + 1), 1) : new T.BufferAttribute(new Float32Array(n), 1)); return geo;
    };
    // Which bones move a point, and how long the fur is there: a mix of the blobs nearby.
    const dress = (m, list) => { const f = blobs(list), D = new Float32Array(list.length), w = new Float32Array(BONES); m.fur = []; m.bone = []; m.weight = [];
      for (let i = 0; i < m.pos.length; i += 3) {
        f(m.pos[i], m.pos[i + 1], m.pos[i + 2], D); const low = Math.min(...D); w.fill(0); let sum = 0, len = 0, x = 0, y = 0, z = 0; list.forEach((o, j) => { const u = Math.exp((low - D[j]) / 1.7); if (u < 0.02) return; w[o.bone] += u; sum += u; len += o.len * u; x += o.comb[0] * u; y += o.comb[1] * u; z += o.comb[2] * u; });
        const top = [0, 0, 0], tw = [0, 0, 0]; for (let c = 0; c < 3; c++) { let b = 0; for (let j = 1; j < BONES; j++) if (w[j] > w[b]) b = j; top[c] = b; tw[c] = w[b]; w[b] = 0; } const t = tw[0] + tw[1] + tw[2]; m.fur.push(len / sum, x / sum, y / sum, z / sum); m.bone.push(...top); m.weight.push(tw[0] / t, tw[1] / t, tw[2] / t);
      } return m; };
    const bare = (m, bone, mark) => { const n = m.pos.length / 3; m.fur = new Array(n * 4).fill(0); m.bone = []; m.weight = []; for (let i = 0; i < n; i++) { m.bone.push(bone, 0, 0); m.weight.push(1, 0, 0); } m.mark = mark; return m; };
    const mirror = (m) => ({ pos: m.pos.map((q, i) => (i % 3 ? q : -q)), nor: m.nor.map((q, i) => (i % 3 ? q : -q)), idx: m.idx.map((_, i) => m.idx[i % 3 ? i + (i % 3 === 1 ? 1 : -1) : i]) });
    const dressHead = (m) => { const f = blobs(head), D = new Float32Array(head.length); m.fur = []; m.marks = [];
      for (let i = 0; i < m.pos.length; i += 3) {
        const x = m.pos[i], y = m.pos[i + 1], z = m.pos[i + 2], n = [m.nor[i], m.nor[i + 1], m.nor[i + 2]], d = faceD(x, y, z); f(x, y, z, D); const ear = soft(2.2, 0.2, Math.min(D[EARS], D[EARS + 1])) * soft(13, 15.5, Math.abs(x));
        let len = 0.5 + soft(-0.6, 5, d) * (4.4 + 5.4 * soft(14, 3, Math.hypot(Math.abs(x) - 14, y + 6, (z - 3) * 0.7)) + 1.8 * soft(9, 15, y) * soft(4, 9, z) * soft(9, 2, Math.abs(x))); if (d < -1.2) len = 0; len = lerp(len, n[2] > 0.3 ? 0.3 : 1.6, ear);
        // Combed away from the face, down at the cheeks, and up over the crown.
        const side = soft(3, -4, y) * soft(9, 14, Math.abs(x)), c = [x * (0.9 + 0.5 * side), (y + 1) * 0.8 - 7 * soft(5, -5, y), (z - 15) * (0.75 - 0.5 * side)], q = c[0] * n[0] + c[1] * n[1] + c[2] * n[2]; c.forEach((_, j) => { c[j] -= n[j] * q; }); const l = Math.hypot(...c) || 1; m.fur.push(len, c[0] / l, c[1] / l, c[2] / l); m.marks.push(ear > 0.4 ? 3 : 0);
      } return m; };
    const MOST = 16, fHead = blobs(head), front = (x, y) => { let z = 26; for (let i = 0; i < 24; i++) z -= fHead(x, y, z) * 0.8; return z; };
    // The brows: two bent tufts, thick at the nose and thin outside.
    const brow = (s) => { const A = 13, B = 8, m = { pos: [], nor: [], fur: [], idx: [], mark: 4 }; for (let i = 0; i <= A; i++) for (let j = 0; j < B; j++) {
      const u = i / A, b = j / B * TAU, x = 3 + 8 * u, y = 10 + 1.7 * Math.sin(u * 2.9) - 1.5 * u, w = Math.sqrt(Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.09))) * (1.05 - 0.4 * u) * (i % A ? 1 : 0.3), c = Math.cos(b), d = Math.sin(b); m.pos.push(x * s, y + c * 1.2 * w, front(x * s, y) + 1.7 + d * 1.1 * w); m.nor.push((i ? i === A ? 0.8 : 0 : -0.8) * s, c * 0.75, d); m.fur.push(1.25, s * 1.3, 0.2, 0.1);
      if (i < A) { const p = i * B + j, q = i * B + (j + 1) % B; if (s > 0) m.idx.push(p, q, p + B, q, q + B, p + B); else m.idx.push(p, p + B, q, q, p + B, q + B); } } return m; }, brows = [brow(1), brow(-1)];
    const box = [[-26, -17, -18], [26, 20, 24]], H = join([dressHead(skin(fHead, ...box, 1.3)), ...brows]), HF = join([dressHead(skin(fHead, ...box, 2.6)), ...brows], MOST);
    const torso = dress(skin(blobs(body), [-52, 1, -50], [52, 58, 16], 2.6), body), h1 = skin(blobs(hand), [42, 39, -7], [61, 48, 10], 0.9), f1 = skin(blobs(foot), [0, -1, -7], [14, 11, 18], 1.1), h2 = mirror(h1), f2 = mirror(f1);
    const G0 = join([torso, bare(h1, ARM[0] + 2, 1), bare(h2, ARM[1] + 2, -1), bare(f1, LEG[0] + 2, 2), bare(f2, LEG[1] + 2, 2)]), GF = join([torso], MOST);

    /* ----- The fur: a block of hairs. r: how high the hair here stands, g: which hair, b: tufts, a: which tuft ----- */
    const N = 64, hairs = new Uint8Array(N * N * N * 4);
    const grow = (cells, R, low, ch) => { const c = N / cells; let n = 0; for (let l = 0; l < cells; l++) for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) { n++; const x = (i + hash(n, 1 + ch)) * c, y = (j + hash(n, 2 + ch)) * c, z = (l + hash(n, 3 + ch)) * c, h = low + (1 - low) * hash(n, 4 + ch), id = 255 * hash(n, 5 + ch);
      for (let q = Math.ceil(z - R); q <= z + R; q++) for (let p = Math.ceil(y - R); p <= y + R; p++) for (let o = Math.ceil(x - R); o <= x + R; o++) { const d = Math.sqrt((o - x) ** 2 + (p - y) ** 2 + (q - z) ** 2) / R; if (d >= 1) continue; const a = (((q + N) % N * N + (p + N) % N) * N + (o + N) % N) * 4 + ch, e = 255 * h * (1 - d); if (e > hairs[a]) { hairs[a] = e; hairs[a + 1] = id; } } } };
    grow(18, 3.7, 0.55, 0); grow(4, 13.5, 0.8, 2);
    const block = new T.Data3DTexture(hairs, N, N, N); block.format = T.RGBAFormat; block.type = T.UnsignedByteType; block.wrapS = block.wrapT = block.wrapR = T.RepeatWrapping; block.minFilter = T.LinearMipmapLinearFilter; block.magFilter = T.LinearFilter; block.generateMipmaps = true; block.needsUpdate = true;

    /* ----- How it is painted ----- */
    const own = { uKey: { value: v(1, 1, 1) }, uHeadB: { value: new T.Vector4(0, 0, 0, 1) }, uBelly: { value: new T.Vector4(0, 0, 0, 1) }, uFire: { value: 0 }, uToes: { value: 0 }, uChar: { value: 0 }, uCut: { value: -1e9 }, uWind: { value: v(0, 0, 0) }, uHair: { value: MOST }, tFur: { value: block }, uBones: { value: Array.from({ length: BONES * 3 }, () => new T.Vector4()) }, uCurl: { value: new T.Vector2() } };
    const headU = { ...own, uWind: { value: v(0, 0, 0) }, uMouth: { value: new T.Vector4() }, uBrow: { value: new T.Vector4() }, uLid: { value: new T.Vector4() }, uGaze: { value: v(0, 0, 1) }, uEar: { value: 0 } };
    // Puts pieces of GLSL together. Each has a part for both, then one after "// vertex" and one after "// fragment".
    const glue = (...list) => { const out = ['', '', '']; for (const s of [LIT, ...list]) { const [a, r = ''] = s.split('// vertex'), [b, c = ''] = r.split('// fragment'); out[0] += a; out[1] += b; out[2] += c; } return out[0] + '\n// vertex\n' + out[1] + '\n// fragment\n' + out[2]; };
    // The hero has a light of its own from the front, so it stands out everywhere. The rest (sun behind, lava below, sky) is that of the place.
    const LIT = `
      uniform vec3 uKey; uniform vec4 uHeadB, uBelly; uniform float uFire, uChar, uCut, uToes; const vec3 KEY = vec3(.36, .52, .775);
      varying float vH; varying vec4 vF; varying float vMark; varying vec3 vT;
      // vertex
      // fragment
      vec3 lit(vec3 alb, vec3 n, float ao, float wrap, vec3 bleed) {
        float h = max(0., vW.y - lavaY(vW.x)), glow = exp(-h / 210.) * 1.5 + exp(-h / 700.) * .35; vec3 key = vec3(sat((dot(n, KEY) + wrap) / (1. + wrap))); key = pow(max(key, 0.), bleed);
        vec3 sky = mix(uDn * (.3 + glow * .4), uUp, sat(n.y * .5 + .5)), lava = uHot * vec3(.5, .4, .5) * glow * flick() * sat(-n.y * .6 + .22 + n.z * .1) * .22, sun = uSun * sat(dot(n, uSunDir) * .8 + .2) * .3;
        return alb * (uKey * key * mix(ao, 1., .25) + (sky * .9 + lava + sun) * ao);
      }
      float near(vec3 n, vec4 b) { vec3 d = b.xyz - vW; float l = dot(d, d); return 1. - sat(dot(n, d) / sqrt(l) * .75 + .25) * min(1., b.w * b.w / l); }
      float edge(vec3 n, float p) { return pow(max(1. - sat(dot(n, normalize(uCam - vW))), 0.), p); }
      // The bright edge from the sun behind.
      vec3 back(vec3 n, float p) { return (uRim * .7 + uSun * .5) * edge(n, p) * sat(dot(n, uSunDir) * .55 + .5); }
      // Where it touches the lava it is cut off, with a glowing edge.
      void dip(inout vec3 c) { float d = vW.y - uCut; if (d < 0.) discard; c += uHot * .8 * exp(-d * .35) * step(-1e8, uCut); }
      vec3 burnt(vec3 c) { return mix(c, vec3(.05, .042, .045) + c * .09, uChar); }
    `;
    const SHELL = `
      // vertex
      attribute vec4 aFur; attribute vec3 aBone, aWeight; attribute float aMark, aLayer; uniform float uHair; uniform vec3 uWind;
      // Out along the hair: it starts straight up and bends over the way it is combed, and with the wind.
      void hair(inout vec3 p, vec3 n, vec3 comb) { float h = aLayer / uHair; vH = h; vF = aFur; vMark = aMark; vec3 d = normalize(n + (comb * .75 + uWind * (.4 + aFur.x * .1)) * (.2 + h)); d = normalize(d + n * max(0., .15 - dot(d, n))); vT = d; p += d * aFur.x * h; }
      // fragment
      uniform highp sampler3D tFur;
      // How much of a hair is here (0: none), and its colour. len: 0 to 1, for places where the fur ends.
      float bristle(vec3 p, float h, out vec4 t) { t = texture(tFur, p * vec3(.35, 1.3, 1.3) / 14.5); return smoothstep(h - .15, h + .1, .45 + .75 * t.r) * (1. - h * .4); }
      float strand(vec3 p, float h, float len, out vec4 t) { t = texture(tFur, p / 14.5); vec4 u = texture(tFur, p / 23. + .37); float l = (t.r * 1.1 + .2) * (.5 + .3 * t.b + .42 * u.b) * len; t.b = t.b * .4 + u.b * .6; return smoothstep(h - .12, h + .05, l) * (1. - h * h * .35); }
      vec3 fur(vec3 cream, vec3 tan, vec3 n, float h, vec4 t, float shut) {
        vec3 alb = mix(tan, cream, smoothstep(.0, .6, h)) * (.84 + .22 * t.g); alb = burnt(alb); float ao = mix(.42, 1.1, smoothstep(-.1, .75, h)) * mix(.88, 1.04, t.b) * shut;
        vec3 v = normalize(uCam - vW), T = normalize(vT), c = lit(alb, normalize(n + T * .35), ao, .32, vec3(.9, 1., 1.05)) * 1.04; vec3 H = normalize(KEY + v); float th = dot(T, H); c += uKey * pow(sqrt(max(0., 1. - th * th)), 24.) * .1 * h * (1. - uChar);
        c += back(n, 2.) * (.15 + .85 * h * h) * (.3 + .7 * alb) * .9; c += vec3(2.6, 1.15, .16) * uFire * h * h * (.16 + 1.1 * edge(n, 1.4)) * (.7 + .3 * sin(uT * 13. + vO.y * .4)); return c;
      }
    `;
    const BEND = `
      // vertex
      uniform vec4 uBones[${BONES * 3}]; uniform vec2 uCurl;
      void bend(inout vec3 p, inout vec3 n, inout vec3 c) {
        // Fingers curl round towards the palm.
        if (abs(aMark) == 1.) { float s = aMark, thumb = smoothstep(4.2, 5.4, p.z), a = s * p.x - mix(52.6, 49.4, thumb), u = (s > 0. ? uCurl.x : uCurl.y) * mix(1., .55, thumb) + .001; if (a > 0.) { float f = a * u, b = 44. - p.y; vec2 d = vec2(sin(f), cos(f)); p.x = s * (mix(52.6, 49.4, thumb) + d.x / u - b * d.x); p.y = 44. - (1. - d.y) / u - b * d.y; float nx = s * n.x, nb = -n.y; n.x = s * (nx * d.y - nb * d.x); n.y = -(nx * d.x + nb * d.y); } }
        ivec3 i = ivec3(aBone) * 3; vec4 a = uBones[i.x] * aWeight.x + uBones[i.y] * aWeight.y + uBones[i.z] * aWeight.z, b = uBones[i.x + 1] * aWeight.x + uBones[i.y + 1] * aWeight.y + uBones[i.z + 1] * aWeight.z, d = uBones[i.x + 2] * aWeight.x + uBones[i.y + 2] * aWeight.y + uBones[i.z + 2] * aWeight.z;
        vec4 q = vec4(p, 1.); p = vec3(dot(a, q), dot(b, q), dot(d, q)); n = normalize(vec3(dot(a.xyz, n), dot(b.xyz, n), dot(d.xyz, n))); c = vec3(dot(a.xyz, c), dot(b.xyz, c), dot(d.xyz, c));
      }
      // fragment
      vec3 coat(out vec3 tan) { float b = smoothstep(4., -7., vO.z) * smoothstep(-22., -12., vO.z); tan = mix(vec3(.9, .64, .46), vec3(.7, .46, .31), b); return mix(vec3(1., .94, .83), vec3(.92, .8, .64), b * .7); }
    `;
    const SKIN = `// vertex
      // fragment
      vec3 flesh(vec3 alb, vec3 n, float ao) { vec3 c = lit(alb, n, ao, .85, vec3(.6, 1.05, 1.15)); vec3 v = normalize(uCam - vW), H = normalize(KEY + v); c += uKey * pow(max(dot(n, H), 0.), 26.) * .16 * (1. - uChar * .8); c += back(n, 3.4) * (.1 + .9 * alb) * .28; return c * .84; }`;
    const bodyMat = k.mat({ uniforms: own, head: glue(SHELL, BEND, SKIN), vert: 'vec3 c = aFur.yzw; bend(pos, nor, c); hair(pos, nor, c);', frag: `
      if (vMark != 0.) { float tip = abs(vMark) == 1. ? smoothstep(52., 58., abs(vO.x)) : smoothstep(8., 15., vO.z); vec3 s = mix(vec3(.86, .45, .35), vec3(.8, .29, .24), tip * .7); n = bump(vO / 26., n, .12, .1); col = flesh(burnt(s), n, mix(.55, 1., sat(n.y * .3 + .8)) * near(n, uHeadB) * near(n, uBelly)); if (vMark > 1.5) col += uHot * vec3(.22, .12, .1) * uToes * (.4 + .6 * smoothstep(6., 0., vO.y)); }
      else { vec3 tan, cr = coat(tan); col = lit(burnt(tan * .5), n, .5, .5, vec3(1.)); } dip(col);` });
    const bodyFur = k.mat({ uniforms: own, transparent: true, head: glue(SHELL, BEND), vert: 'vec3 c = aFur.yzw; bend(pos, nor, c); hair(pos, nor, c);', frag: `
      vec4 t; a = strand(vO * (1. - .52 * abs(normalize(vF.yzw)) * smoothstep(-24., -10., vO.z)), vH, mix(1.25, 1., smoothstep(-24., -10., vO.z)), t); if (a < .12) discard; vec3 tan, cr = coat(tan); col = fur(cr, tan, n, vH, t, near(n, uHeadB) * mix(1., near(n, uBelly), smoothstep(9., 16., length(vO.xz)))); dip(col);` });

    /* The face: the shape opens its mouth (uMouth: open, smile, wide, pout) and everything finer is painted on, in the head's own numbers. */
    const FACE = `
      uniform vec4 uMouth, uBrow; uniform float uEar;
      float faceD(vec3 p) { float x = abs(p.x), a = length(vec2(x - 6.2, p.y - 1.4)) - 7.9, b = length(vec2(x * .92, p.y + 6.8)) - 9.5, h = max(4. - abs(a - b), 0.) / 4.; return min(a, b) - h * h + max(0., 4. - p.z) * 1.3; }
      // vertex
      void pull(inout vec3 p) {
        float o = uMouth.x, s = uMouth.y, x = abs(p.x), g = sign(p.x), front = smoothstep(5., 13., p.z), low = smoothstep(-6.8, -11.5, p.y) * front * smoothstep(12., 5., x);
        p.y -= o * 6.2 * low; p.z -= o * 1.4 * low; float c = exp(-dot(vec3(x - 7., p.y + 5.5, p.z - 14.) / vec3(3.6, 3.4, 5.), vec3(x - 7., p.y + 5.5, p.z - 14.) / vec3(3.6, 3.4, 5.)));
        p.y += s * 1.5 * c; p.x += g * (max(s, 0.) * 1.1 + uMouth.z) * c; float b = exp(-dot(vec2(x - 6.5, p.y - 8.) / vec2(6., 2.6), vec2(x - 6.5, p.y - 8.) / vec2(6., 2.6))) * front; p.y += b * uBrow.x * .5; if (aMark > 3.5) p.y += uBrow.x * 1.5 + uBrow.y * (1.8 - (x - 3.) * .5); }
      // fragment
      vec3 face(vec3 p, inout vec3 n, vec3 e, out float ao) {
        float x = abs(p.x), o = uMouth.x, s = uMouth.y; ao = 1.; vec3 c = mix(vec3(.95, .5, .39), vec3(.92, .31, .24), smoothstep(8.6, 5., length(vec2(x - 6.8, p.y - 1.)))); c = mix(c, vec3(.97, .6, .47), smoothstep(1.2, -.8, length(vec2(x * .8, p.y + 6.6)) - 6.4) * smoothstep(12., 16., p.z)); c = mix(c, vec3(.9, .26, .22), .55 * exp(-dot(vec2(x - 9.5, p.y + 4.8), vec2(x - 9.5, p.y + 4.8)) * .09));
        n = bump(p / 30., n, .1, .08); float eye = length(vec3(x - 6.4, p.y - .9, p.z - 10.2)) - 5.8; c *= mix(vec3(.32, .16, .15), vec3(1.), smoothstep(.0, .9, eye)); ao *= mix(.7, 1., smoothstep(0., 2.4, eye));
        // The nose.
        float f = smoothstep(16.5, 18.5, p.z), nose = length(vec2(p.x / 2.9, (p.y + 1.7) / 1.8)); c = mix(c, vec3(.78, .2, .17), smoothstep(1.15, .75, nose) * f); float hole = length(vec2((x - 1.15) / .78, (p.y + 2.35 + x * .18) / .5)); c *= mix(.12, 1., smoothstep(.7, 1.25, hole) * f + 1. - f);
        // The mouth.
        float front = smoothstep(9., 13., p.z), W = 5. + 1.5 * max(s, 0.) + uMouth.z * 1.6 - uMouth.w * 1.8, u = p.x / W, line = -7.5 + s * .062 * min(p.x * p.x, 44.) - .32 * (1. - smoothstep(.1, .4, o)) * exp(-p.x * p.x * 1.4), arch = sqrt(max(0., 1. - u * u)), deep = o * 4.4 * arch; line += uMouth.w * o * 2.4 * arch; deep *= 1. + uMouth.w * .5; float y = p.y - line;
        float crease = smoothstep(.34, .1, abs(p.x)) * smoothstep(-7.6, -6.8, p.y) * smoothstep(-3.2, -4.2, p.y) * front; c *= 1. - .4 * crease;
        float lip = smoothstep(1.3, .1, max(max(y, -y - deep), abs(p.x) - W)) * front; c = mix(c, vec3(.74, .17, .16), lip * .6); float gap = max(max(y, -y - deep), (abs(p.x) - W) * .8), hem = smoothstep(.22, -.1, gap - .1 * (1. - o)) * front;
        c = burnt(c); if (hem > 0.) { vec2 q = p.xy - e.xy / max(.35, e.z) * 1.6; float back = q.y - line; vec3 m = mix(vec3(.2, .02, .025), vec3(.045, .006, .01), smoothstep(-.5, -3., back)); float teeth = (1. - uMouth.w) * smoothstep(.0, -.18, y) * smoothstep(-1.35, -1.1, y + q.x * q.x * .02) * smoothstep(W * .93, W * .8, abs(p.x)); vec2 tq = (q - vec2(0., line - deep - .2)) / vec2(W * .62, 2.3 * o + .1); float tongue = smoothstep(1.05, .8, length(tq));
          m = mix(m, vec3(.82, .2, .2) * (.65 + .5 * tq.y), tongue); m = mix(m, vec3(.95, .9, .82), teeth * smoothstep(.12, .35, o)); c = mix(c, m, hem); ao = mix(ao, .75, hem); n = normalize(mix(n, vec3(n.x, n.y + .35, n.z), hem)); }
        return c;
      }
    `;
    const EARV = 'if (aMark == 3.) { float a = uEar * sign(pos.x); vec2 r = vec2(abs(pos.x) - 13.5, pos.z + 2.); r = vec2(r.x * cos(uEar) - r.y * sin(uEar), r.x * sin(uEar) + r.y * cos(uEar)); pos.x = sign(pos.x) * (13.5 + r.x); pos.z = r.y - 2.; }';
    const EARF = 'if (vMark > 2. && vMark < 3.5) { vec3 s = mix(vec3(.88, .36, .3), vec3(.62, .16, .13), smoothstep(4., .5, length(vec2(abs(vO.x) - 18.4, vO.y - 3.2)))); s = burnt(s); bare = smoothstep(1.1, .7, vF.x); skin = s; }';
    const headMat = k.mat({ uniforms: headU, head: glue('varying vec3 vE;', SHELL, FACE, SKIN), vert: 'pull(pos);' + EARV + ' vec3 c = aFur.yzw; hair(pos, nor, c); vE = vec3(0.);', after: 'vE = transpose(mat3(modelMatrix)) * (uCam - w.xyz);', frag: `
      float d = faceD(vO), bare = vMark > 3.5 ? 0. : smoothstep(3.2, 1.2, d), ao; vec3 skin = face(vO, n, normalize(vE), ao); ${EARF}
      vec3 a0 = flesh(skin, n, ao), b0 = lit(burnt(vMark > 3.5 ? vec3(.15, .06, .032) : vMark > 2. ? vec3(.95, .85, .74) : vec3(.62, .44, .33)), n, .55, .5, vec3(1.)); col = mix(b0, a0, bare); dip(col);` });
    const headFur = k.mat({ uniforms: headU, transparent: true, head: glue(SHELL, FACE), vert: 'pull(pos);' + EARV + ' vec3 c = aFur.yzw; hair(pos, nor, c);', frag: `
      float d = faceD(vO), bare = 0.; vec3 skin = vec3(0.); ${EARF} vec4 t; a = vMark > 3.5 ? bristle(vO, vH, t) : strand(vO * vec3(1., 1., .5), vH, smoothstep(-1., 2.2, d) * (1. - bare), t); if (a < .12) discard;
      float top = smoothstep(4., 15., vO.y - vO.z * .3); vec3 cr = mix(vec3(.99, .93, .84), vec3(.9, .79, .64), top * .6), ta = mix(vec3(.9, .64, .46), vec3(.68, .44, .3), top); if (vMark > 3.5) { cr = vec3(.24, .105, .055); ta = vec3(.15, .06, .032); } col = fur(cr, ta, n, vH, t, 1.); dip(col);` });

    /* ----- The eyes: a ball with a painted iris and two lids that close over it. uLid: upper, lower, slant, size of the pupil ----- */
    const ball0 = new T.SphereGeometry(1, 26, 20, 0.1, Math.PI - 0.2), eyes = new T.BufferGeometry(); { const n = ball0.attributes.position.count, p = new Float32Array(n * 6), s = new Float32Array(n * 2), idx = []; for (let e = 0; e < 2; e++) { p.set(ball0.attributes.position.array, e * n * 3); s.fill(SIDE[e], e * n, e * n + n); for (const i of ball0.index.array) idx.push(i + e * n); } eyes.setAttribute('position', new T.BufferAttribute(p, 3)); eyes.setAttribute('normal', new T.BufferAttribute(p.slice(), 3)); eyes.setAttribute('aSide', new T.BufferAttribute(s, 1)); eyes.setIndex(idx); }
    const eyeMat = k.mat({ uniforms: headU, head: glue(SKIN, `uniform vec4 uLid; uniform vec3 uGaze; varying float vSide;
      vec2 lids(vec3 e, float s) { float f = atan(e.y, e.z), x = e.x * s; return vec2(f - (uLid.x + uLid.z * x), -(uLid.y - x * .12) - f); }
      // vertex
      attribute float aSide;
      // fragment
      `), vert: `vSide = aSide; vH = 0.; vF = vec4(0.); vT = nor; vMark = 0.; vec2 l = lids(position, aSide); pos *= 1. + .07 * smoothstep(-.06, .04, max(l.x, l.y)); pos = pos * ${EYE[3].toFixed(2)} + vec3(${EYE[0]} * aSide, ${EYE[1]}, ${EYE[2]});`, frag: `
      vec3 e = normalize(vO); vec2 l = lids(e, vSide); float lid = max(l.x, l.y), aa = fwidth(lid) + .012;
      vec3 g = normalize(uGaze), sx = normalize(cross(vec3(0., 1., 0.), g)), sy = cross(g, sx); vec2 q = vec2(dot(e, sx), dot(e, sy)); float r = dot(e, g) > 0. ? length(q) : 2., ri = .74, rp = .4 * uLid.w, an = atan(q.y, q.x), w = fwidth(r) + .01;
      vec3 white = vec3(.95, .9, .85) * mix(vec3(.9, .55, .48), vec3(1.), smoothstep(1.05, .5, length(e.xy))); float fib = .8 + .35 * sin(an * 23. + 3. * sin(an * 5.)) * smoothstep(rp, ri, r);
      vec3 iris = mix(vec3(.16, .045, .012), vec3(.95, .42, .08), smoothstep(.35, -.75, q.y / ri) * smoothstep(rp * .8, ri * .9, r) + .12) * fib; iris *= 1. - .85 * smoothstep(ri * .78, ri, r); iris = mix(iris, vec3(.008, .005, .006), smoothstep(rp + w, rp - w, r));
      vec3 c = mix(white, iris, smoothstep(ri + w, ri - w, r)); float under = smoothstep(.0, .55, -l.x) * .55 + .45; vec3 m = lit(c, normalize(n + vec3(0., .2, .3)), under, .75, vec3(1.));
      m += uHot * .02 * smoothstep(-.1, -.7, q.y) * smoothstep(ri + .05, ri - .1, r); float h1 = length((q - vec2(-.2, .3)) * vec2(1., .92)) , h2 = length(q - vec2(.24, -.27)); m += (vec3(1.5) * smoothstep(.2, .15, h1) + vec3(.55, .5, .45) * smoothstep(.11, .06, h2)) * step(lid, 0.) * (1. - uChar * .3);
      vec3 sk = mix(vec3(.86, .3, .24), vec3(.6, .13, .11), smoothstep(.5, .0, lid)); vec3 s = flesh(burnt(sk), n, .85); float lash = smoothstep(.24, .16, l.x) * step(l.y, l.x); s = mix(s, vec3(.035, .012, .01), max(lash, .6 * smoothstep(.09, .04, l.y) * step(l.x, l.y))); col = mix(m, s, smoothstep(-aa, aa, lid)); dip(col);` });

    /* ----- The scarf: a thick ring round the neck with a knot, and two ends of cloth that fly behind ----- */
    const ROWS = 34, COLS = 8, LINKS = 11, ENDS = 2, cloth = new T.BufferGeometry(), cp = new Float32Array(ENDS * ROWS * COLS * 3), cn = new Float32Array(cp.length), cu = new Float32Array(ENDS * ROWS * COLS * 2); { const idx = []; for (let e = 0; e < ENDS; e++) for (let i = 0; i < ROWS; i++) for (let j = 0; j < COLS; j++) { const o = (e * ROWS + i) * COLS + j; cu[o * 2] = j / (COLS - 1); cu[o * 2 + 1] = i / (ROWS - 1) + e * 2; if (i < ROWS - 1 && j < COLS - 1) idx.push(o, o + COLS, o + 1, o + 1, o + COLS, o + COLS + 1); } cloth.setIndex(idx); cloth.setAttribute('position', new T.BufferAttribute(cp, 3)); cloth.setAttribute('normal', new T.BufferAttribute(cn, 3)); cloth.setAttribute('uv', new T.BufferAttribute(cu, 2)); }
    const TEAL = `// vertex
      // fragment
      vec3 teal(vec3 p, vec3 n) { vec4 q = tri(p, n); return mix(vec3(.004, .17, .2), vec3(.012, .36, .35), .2 + q.a * .5 + q.r * .4); }
      vec3 wool(vec3 alb, vec3 n, float ao) { alb = burnt(alb); vec3 c = lit(alb, n, ao, .45, vec3(1.)); c += min(alb, vec3(.5)) * uSun * .4 * sat(-dot(n, uSunDir) * .6 + .3) + back(n, 2.4) * (alb * .6 + .06); c += vec3(2.6, 1.2, .16) * uFire * (.06 + .8 * edge(n, 1.8)); return c; }`;
    const clothMat = k.mat({ uniforms: own, side: T.DoubleSide, head: glue(TEAL), vert: 'vH = 0.; vF = vec4(0.); vT = nor; vMark = 0.;', frag: `
      float y = fract(vUv.y * .5) * 2., x = vUv.x; if (y > .9 && (fract(x * 9.) > .68 || y > .97 + .03 * sin(floor(x * 9.) * 7.))) discard;
      vec3 c = teal(vec3(x * .16, y * .7, 0.), vec3(0., 0., 1.)); float st = smoothstep(.02, .012, abs(y - .8)) + smoothstep(.02, .012, abs(y - .72)); c = mix(c, vec3(.78, .68, .52), st); c = mix(c, c * .55, smoothstep(.07, .02, min(x, 1. - x))); if (y > .9) c *= .8;
      float e = floor(vUv.y * .5), v = x * 2. - 1., fold = (sin(v * 5. + y * 3. + e * 2. + sin(y * 7. - uT * 4.)) * .8 + .3 * sin(v * 11. - y * 5. + e)) * (gl_FrontFacing ? 1. : -1.); col = wool(c * (.8 + .25 * fold), n, (gl_FrontFacing ? 1. : .75) * (.66 + .38 * fold)); dip(col);` });
    const ring = new T.BufferGeometry(); { const A = 52, B = 20, p = [], idx = []; const add = (P) => { p.push(...P); };
      for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) { const a = i / A * TAU, b = j / B * TAU, f = 1 + 0.2 * Math.sin(b * 4 + a * 2 + Math.sin(a * 3) * 0.9) + 0.07 * Math.sin(b * 7 - a * 3), r = 10.2 + Math.cos(b) * 3.9 * f, y = Math.sin(b) * 4.4 * f + 0.7 * Math.sin(a * 2 + 1); add([Math.cos(a) * r, y, Math.sin(a) * r * 0.95]); if (i < A && j < B) { const o = i * (B + 1) + j; idx.push(o, o + 1, o + B + 1, o + 1, o + B + 2, o + B + 1); } }
      const at = p.length / 3, C = 18, D = 12; for (let i = 0; i <= C; i++) for (let j = 0; j <= D; j++) { const a = i / C * TAU, b = j / D * Math.PI, f = 1 + 0.1 * Math.sin(a * 4 + b * 2); add([-10.6 + Math.sin(b) * Math.cos(a) * 3.8 * f, -0.4 + Math.cos(b) * 4.6 * f, -8.6 + Math.sin(b) * Math.sin(a) * 3.8 * f]); if (i < C && j < D) { const o = at + i * (D + 1) + j; idx.push(o, o + D + 1, o + 1, o + 1, o + D + 1, o + D + 2); } }
      ring.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); ring.setIndex(idx); ring.computeVertexNormals(); }
    const ringMat = k.mat({ uniforms: own, head: glue(TEAL), vert: 'vH = 0.; vF = vec4(0.); vT = nor; vMark = 0.;', frag: 'float an = atan(vO.z, vO.x), bn = atan(vO.y, length(vO.xz) - 10.2), fold = sin(bn * 4. + an * 2. + sin(an * 3.) * .9); vec3 c = teal(vO / 30., n) * (.8 + .22 * fold); col = wool(c, n, (.78 + .24 * fold) * mix(.3, 1., smoothstep(8.5, 14., length(vO.xz))) * mix(.6, 1., sat(n.y * .5 + .6))); dip(col);' });

    /* ----- Into the world ----- */
    const meshes = [], mesh = (geo, mat, order) => { const m = k.add(geo, mat); m.matrixAutoUpdate = false; m.renderOrder = order; meshes.push(m); return m; };
    const mBody = mesh(G0, bodyMat, 4), mHead = mesh(H, headMat, 4), mEyes = mesh(eyes, eyeMat, 4), mRing = mesh(ring, ringMat, 4), mCloth = mesh(cloth, clothMat, 4), mFur = mesh(GF, bodyFur, 5), mHair = mesh(HF, headFur, 6);

    /* ----- How it stands: a list of numbers (place of the hips, where hands and feet are, the face ...). Every state of the game
       has its own list (aim()), and the monkey glides from the one it has to the one it should have. ----- */
    const YAW = 0.86, QA = () => new T.Quaternion(), rootQ = QA(), rootI = QA(), spinQ = QA(), yawQ = QA().setFromAxisAngle(v(0, 1, 0), YAW), Z = v(0, 0, 1), Y = v(0, 1, 0), X = v(1, 0, 0), e0 = new T.Euler();
    const want = {}, has = {}, root = new T.Matrix4(), rootInv = new T.Matrix4(), headM = new T.Matrix4(), m0 = new T.Matrix4(), m1 = new T.Matrix4(), scale = v(1, 1, 1), bq = Array.from({ length: BONES }, QA), bp = Array.from({ length: BONES }, () => v(0, 0, 0)), bs = new Float32Array(BONES).fill(1), headQ = QA(), headP = v(0, 0, 0), q0 = QA(), q1 = QA(), q2 = QA(), a0 = v(0, 0, 0), a1 = v(0, 0, 0), a2 = v(0, 0, 0), a3 = v(0, 0, 0), a4 = v(0, 0, 0), a5 = v(0, 0, 0);
    // The turn that brings one pair of directions (along, and the hinge) to another.
    const frame = (q, along, hinge) => { a3.copy(along).normalize(); a4.copy(hinge).addScaledVector(a3, -hinge.dot(a3)).normalize(); a5.crossVectors(a3, a4); return q.setFromRotationMatrix(m0.makeBasis(a3, a4, a5)); };
    const rest = [];
    const setRest = (b, to, hinge) => { rest[b] = frame(QA(), v(0, 0, 0).copy(to).sub(J[b]), hinge).invert(); };
    SIDE.forEach((s, i) => { const A = ARM[i], L = LEG[i]; setRest(A, J[A + 1], v(0, -s, 0)); setRest(A + 1, J[A + 2], v(0, -s, 0)); setRest(A + 2, v(60 * s, 44, 0), v(0, -1, 0)); setRest(L, J[L + 1], X); setRest(L + 1, J[L + 2], X); });
    const long = (b) => J[b].distanceTo(J[b + 1]);
    // An arm or a leg: from the shoulder (bp[b]) to a point, the elbow bent towards pole. Reaches a bit further if it must.
    const reach = (b, to, pole) => {
      const l1 = long(b), l2 = long(b + 1), S0 = bp[b]; a0.copy(to).sub(S0); let d = a0.length(); const most = (l1 + l2) * 0.995, st = Math.min(1.3, Math.max(1, d / most)); if (d > most * st) d = most * st; d = Math.max(d, 6); a0.normalize();
      const A = l1 * st, C = l2 * st, x = (A * A - C * C + d * d) / (2 * d), h = Math.sqrt(Math.max(0, A * A - x * x)); a1.copy(pole).addScaledVector(a0, -pole.dot(a0)).normalize(); a2.crossVectors(a1, a0).normalize();
      const E = bp[b + 1]; E.copy(S0).addScaledVector(a0, x).addScaledVector(a1, h); const end = bp[b + 2]; end.copy(S0).addScaledVector(a0, d);
      const hinge = a2.clone(); bq[b].copy(frame(q0, a1.copy(E).sub(S0), hinge)).multiply(rest[b]); bq[b + 1].copy(frame(q0, a1.copy(end).sub(E), hinge)).multiply(rest[b + 1]); bs[b] = bs[b + 1] = st;
    };
    const put = (b) => { const u = own.uBones.value, q = bq[b], s = bs[b]; m0.makeRotationFromQuaternion(q); const e = m0.elements, j = J[b], p = bp[b];
      // Stretched along itself.
      if (s !== 1 && rest[b]) { a0.copy(J[b + 1]).sub(j).normalize(); for (let r = 0; r < 3; r++) { const w = (e[r] * a0.x + e[r + 4] * a0.y + e[r + 8] * a0.z) * (s - 1); e[r] += w * a0.x; e[r + 4] += w * a0.y; e[r + 8] += w * a0.z; } }
      for (let r = 0; r < 3; r++) u[b * 3 + r].set(e[r], e[r + 4], e[r + 8], (r ? r === 1 ? p.y : p.z : p.x) - e[r] * j.x - e[r + 4] * j.y - e[r + 8] * j.z); };

    // The next ring to look at and to reach for.
    const nextRing = (g) => { const p = g.p, q = g.rope, from = q ? Math.max(q.r.x, q.r.kind === 'zip' ? q.r.x2 : 0) + 60 : p.x + 20; for (const r of g.rings) if (r.state === 0 && r.x > from) return r; return null; };
    const grip = v(0, 0, 0), eyeTo = v(0, 0, 0), st = { run: -1, yaw: 0, look: 0, tx: 0, ty: 0 };
    const wave = (t, a, b) => soft(a, a + 0.25, t) * (1 - soft(b - 0.3, b, t));
    function aim(g, d) {
      const w = want, B = big(), t = S.t, p = g.p, q = g.rope, sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy), F = -29 / B, quiet = calm() ? 0.3 : 1, r = nextRing(g);
      // Standard: at ease in the air.
      Object.assign(w, { px: 0, py: -13, pz: 0, pitch: 0.12, roll: 0, twist: 0, cPitch: 0.05, cRoll: 0, cTwist: 0, upright: 0.45, hYaw: 0.14, hPitch: 0, hRoll: 0, own: 0,
        lx: 26, ly: 20, lz: 8, rx: -27, ry: 16, rz: 4, lpx: 0.4, lpy: -0.7, lpz: -0.6, rpx: -0.4, rpy: -0.7, rpz: -0.6, lt: 0, rt: 0, onL: 0, onR: 0, curlL: 0.07, curlR: 0.07,
        flx: 9, fly: -30, flz: 4, frx: -9, fry: -31, frz: -4, toeL: 0.5, toeR: 0.6, knee: 0.3, tail: 0.4,
        up: 1.02, low: 0.95, slant: 0.1, pupil: 1, browY: 0, browT: 0.45, open: 0.12, smile: 0.6, wide: 0, pout: 0, ear: 0, spike: 0 });
      let tx = r ? r.x : p.x + 400, ty = r ? r.y : p.y - 60, atYou = 0; // Where it looks.
      if (g.state === 'ledge') {
        const br = Math.sin(t * 2.3), n = Math.floor(t / 5.2), at = t % 5.2, pick = hash(n, 77); let hop = 0, wv = 0; if (pick < 0.45) wv = wave(at, 1, 3.4); else if (pick < 0.8) hop = wave(at, 0.8, 2.6); atYou = Math.max(wv, wave(at, 3.6, 5));
        const b = hop * Math.abs(Math.sin(at * 9)) * quiet; w.py = F + 24.3 + br * 0.35 + b * 5 - hop * 1.5; w.pitch = 0.05; w.cPitch = 0.04 + br * 0.015; w.upright = 0; w.px = Math.sin(t * 1.1) * 0.7;
        w.flx = 8; w.fly = F + 4.4 + b * 3.4; w.flz = 2; w.frx = -8; w.fry = F + 4.4 + b * 3.4; w.frz = 0; w.toeL = b * 0.5; w.toeR = b * 0.5;
        w.lx = 19 + hop * 2; w.ly = F + 24 + br * 0.5 + hop * (10 + b * 8); w.lz = 7; w.rx = -20 - hop * 2; w.ry = F + 25 + br * 0.5 + hop * (10 + b * 8); w.rz = 6; w.lpx = 0.7; w.lpy = -0.2; w.lpz = -0.7; w.rpx = -0.7; w.rpy = -0.2; w.rpz = -0.7; w.lt = w.rt = -0.9; w.curlL = w.curlR = 0.16;
        w.rx = lerp(w.rx, -40 + Math.sin(at * 11) * 7 * quiet, wv); w.ry = lerp(w.ry, F + 64, wv); w.rz = lerp(w.rz, -9, wv); w.rt = lerp(w.rt, 0.2, wv); w.curlR = lerp(w.curlR, 0.03, wv); w.rpz = lerp(w.rpz, -0.2, wv);
        w.tail = 0.9; w.open = 0.1 + 0.75 * Math.max(wv, hop * 0.7); w.smile = 0.75 + 0.25 * wv; w.hRoll = 0.09 * Math.sin(t * 0.9) + 0.13 * wv; w.browY = 0.4 * atYou; w.low = 0.95 - 0.3 * wv;
      } else if (g.state === 'rope' && q) {
        const kind = q.r.kind, ux = q.ux, dir = ((p.vx - q.r.vx) * q.uy - (p.vy - q.r.vy) * q.ux) >= 0 ? 1 : -1, pull = kind === 'lift' && q.r.up < 1;
        w.px = -2.5; w.py = -26; w.pitch = 0.08; w.cPitch = -0.08; w.upright = 0.55; w.onL = 1; w.onR = soft(0.16, 0.34, S.throwT); w.curlL = w.curlR = 0.42; w.rx = -28; w.ry = -6; w.rz = -14; w.rt = -0.4; w.lpx = 1; w.lpy = -0.3; w.lpz = 0.1; w.rpx = -1; w.rpy = -0.3; w.rpz = 0.25;
        // On the way down the legs kick forward, on the way up they are tucked first, then stretched out behind.
        let f = 0.2, L = 0.96, sp2 = 1.4; const phase = ux * dir; if (kind === 'zip') { f = -0.75 + 0.12 * Math.sin(t * 9); w.smile = 1; w.open = 0.85; w.low = 0.7; w.browY = 0.7; } else if (pull) { f = -0.12; L = 1.02; w.py = -29; w.open = 0.8; w.smile = 0.7; w.browY = 1; w.hPitch = 0.3; } else if (kind === 'spin') { f = -0.35 + 0.2 * Math.sin(t * 13); L = 1; w.open = 0.8; w.smile = 0.9; w.browY = 0.6; sp2 = 2.2; }
        else { const down = soft(0.15, -0.35, phase), high = soft(0.35, 0.75, phase); f = lerp(lerp(0.75, 1.15, down), -0.45, high); L = lerp(lerp(0.66, 0.98, down), 1, high); w.pitch = lerp(-0.1, 0.2, high); w.open = 0.15 + 0.4 * soft(500, 900, sp); w.smile = 0.8; w.browY = 0.3; w.onR *= 1 - high; w.rx = -27; w.ry = -4 + high * 10; w.rz = -14; }
        f += S.leg * 0.45; const arc = Math.sin(clamp(f, -1, 1)); w.px += arc * 4; w.pz = arc * 8; w.py += Math.abs(arc) * 1.5; w.pitch -= arc * 0.42; w.cPitch += arc * 0.2; const fx = Math.sin(f) * 20 * L, fy = -Math.cos(f) * 20 * L; w.flx = w.px + 5.5 * sp2 * 0.8 + fx * 0.45; w.fly = w.py - 1.5 + fy; w.flz = w.pz + fx * 0.89; w.frx = w.px - 5.5 * sp2 * 0.8 + fx * 0.36; w.fry = w.py - 0.5 + fy * 0.96; w.frz = w.pz + fx * 0.76 + (kind === 'zip' ? 3 : -2); w.toeL = 0.45 - f * 0.4; w.toeR = 0.6 - f * 0.4; w.tail = 0.2 + soft(300, 900, sp) * 0.3;
      } else if (g.state === 'air') {
        const fast = soft(380, 760, p.vy), rise = soft(100, -500, p.vy);
        if (S.turns) { w.py = -10; w.pitch = 0.45; w.cPitch = 0.45; w.hPitch = 0.62; w.hYaw = -0.2; w.upright = 0; w.own = 1; w.lx = 9; w.ly = -17; w.lz = 17; w.rx = -10; w.ry = -17; w.rz = 17; w.lpx = 1; w.lpy = 0; w.rpx = -1; w.rpy = 0; w.curlL = w.curlR = 0.2; w.flx = 6; w.fly = -23; w.flz = 7; w.frx = -6; w.fry = -23; w.frz = 7; w.knee = 0.25; w.smile = 1; w.open = 0.8; w.low = 0.6; w.tail = 1.4; }
        else {
          const s = Math.sin(t * 2.2 * Math.PI * 4) * fast * quiet; w.pitch = lerp(0.2, -0.3, fast); w.lx = lerp(24, 31, fast); w.ly = lerp(lerp(8, 24, rise), 20 + s * 13, fast); w.lz = lerp(12, 4, fast); w.rx = lerp(-24, -25, fast); w.ry = lerp(lerp(8, 18, rise), 24 - s * 14, fast); w.rz = lerp(-14, -24, fast); w.upright = lerp(0.45, 0.8, fast);
          w.flx = lerp(8, 12, fast); w.fly = lerp(-30, -31, fast); w.flz = lerp(lerp(8, -6, rise), 6 - s * 3, fast); w.frx = lerp(-8, -13, fast); w.fry = lerp(-27, -29, fast); w.frz = lerp(lerp(2, -14, rise), 4 + s * 3, fast); const fear = S.mood === 'happy' ? 0 : soft(480, 760, p.vy); w.tail = lerp(0.3, 1, fast); w.open = lerp(0.35, 0.6 + 0.1 * Math.sin(t * 31), fear); w.smile = lerp(0.8, -0.9, fear); w.wide = 0.5 * fear; w.up = lerp(1.02, 1.35, fear); w.low = lerp(0.95, 1.25, fear); w.pupil = lerp(1, 0.62, fear); w.browY = 1.2 * fear; w.browT = lerp(0.45, 1, fear); w.slant = 0.1 * (1 - fear);
          // One arm reaches for the ring.
          if (r && !fast) { const a = Math.max(1, Math.hypot(r.x - p.x, r.y - p.y)), k0 = soft(620, 330, a) * (g.air > 0.12 ? 1 : 0); grip.set((r.x - p.x) / a * 46, (p.y - r.y) / a * 46 + 4, 4).applyQuaternion(rootI); w.lx = lerp(w.lx, grip.x, k0); w.ly = lerp(w.ly, grip.y, k0); w.lz = lerp(w.lz, grip.z, k0); w.curlL = lerp(w.curlL, 0.02, k0); w.lt = 0.3 * k0; }
        }
      } else if (g.state === 'dead') {
        const s = Math.sin(t * 24) * quiet; atYou = 1; w.upright = 0; w.own = S.sunk ? 1 : 0; w.py = -14; w.lx = 25; w.ly = 26 + s * 6; w.lz = 8; w.rx = -24; w.ry = 24 - s * 6; w.rz = -20; w.flx = 13; w.fly = -30 + s * 3; w.flz = 6; w.frx = -13; w.fry = -30 - s * 3; w.frz = 6; w.curlL = w.curlR = 0; w.spike = 1; w.tail = 1.5;
        if (S.sunk) { w.py = -5; w.rx = -36 + Math.sin(t * 12) * 9; w.ry = 62; w.rz = -6; w.rt = 0.2; w.hRoll = -0.15; w.lx = 14; w.ly = -20; w.lz = 6; w.pitch = -0.1; }
      }
      // Hot feet: it can't keep them still.
      if (S.hot > 0 && g.state !== 'dead') { const s = Math.sin(t * 34) * 3.5 * Math.min(1, S.hot) * quiet; w.fly += 3 + s; w.fry += 3 - s; }
      // The face.
      if (S.mood === 'happy') { w.smile = 1; w.open = Math.max(w.open, 0.9); w.low = Math.min(w.low, 0.62); w.browY = Math.max(w.browY, 0.9); }
      if (S.mood === 'scared') { w.smile = -0.9; w.open = 0.6 + 0.1 * Math.sin(t * 31); w.wide = 0.5; w.up = 1.35; w.low = 1.25; w.pupil = 0.62; w.browY = 1.2; w.browT = 1; w.slant = 0; w.ear = -0.4; }
      if (S.mood === 'ouch' || g.state === 'dead') { w.smile = -0.35; w.open = 1; w.pout = 0.75; w.wide = -0.4; w.up = 1.5; w.low = 1.4; w.pupil = 0.5; w.browY = 1.7; w.browT = 0.9; w.slant = 0; w.ear = -0.5; }
      w.atYou = atYou; st.tx = tx; st.ty = ty;
    }

    /* ----- Tail and scarf: rows of points that hang on the body. They live in a frame that flies along with the monkey (at g.p,
       y up, never turned), so the air rushes past them. ----- */
    const rope = (n) => ({ at: new Float32Array(n * 3), old: new Float32Array(n * 3), n }), tail = rope(6), ends = [rope(LINKS + 1), rope(LINKS + 1)], vel = v(0, 0, 0), velOld = v(0, 0, 0), knot = v(0, 0, 0), chestAt = v(0, 0, 0), headAt = v(0, 0, 0), bellyAt = v(0, 0, 0), aimT = Array.from({ length: 6 }, () => v(0, 0, 0));
    const shift = (r, h, drag, fall, wx, wy, wz) => { const { at, old } = r, keep = Math.exp(-h * drag), push = (1 - keep) / drag; for (let i = 3; i < r.n * 3; i += 3) for (let c = 0; c < 3; c++) { const o = at[i + c], w = c ? (c === 1 ? wy : wz) : wx, a = c === 1 ? -fall : 0; at[i + c] = o + (o - old[i + c]) * keep + (w * (1 - keep) + a * push) * h; old[i + c] = o; } };
    const hold = (r, len) => { const { at } = r; for (let i = 3; i < r.n * 3; i += 3) { const x = at[i] - at[i - 3], y = at[i + 1] - at[i - 2], z = at[i + 2] - at[i - 1], s = len / (Math.sqrt(x * x + y * y + z * z) || 1); at[i] = at[i - 3] + x * s; at[i + 1] = at[i - 2] + y * s; at[i + 2] = at[i - 1] + z * s; } };
    // Two points kept apart: at least low, at most high. Both give way, only the first of all (at the knot) is fixed.
    const link = (a, i, j, low, high) => { const x = a[j] - a[i], y = a[j + 1] - a[i + 1], z = a[j + 2] - a[i + 2], l = Math.sqrt(x * x + y * y + z * z) || 1, t = l < low ? low : l > high ? high : l; if (t === l) return; const f = (t - l) / l, p = i ? 0.5 : 0, q = 1 - p; a[i] -= x * f * p; a[i + 1] -= y * f * p; a[i + 2] -= z * f * p; a[j] += x * f * q; a[j + 1] += y * f * q; a[j + 2] += z * f * q; };
    const cord = (r, len) => { const { at, n } = r; for (let k = 0; k < 5; k++) { for (let i = 1; i < n; i++) link(at, i * 3 - 3, i * 3, len * 0.9, len); for (let i = 2; i < n; i++) link(at, i * 3 - 6, i * 3, len * 1.72, 1e9); } for (let i = 1; i < n; i++) { const o = i * 3, x = at[o] - at[o - 3], y = at[o + 1] - at[o - 2], z = at[o + 2] - at[o - 1], l = Math.sqrt(x * x + y * y + z * z), f = len * 1.12 / l - 1; if (f < 0) { at[o] += x * f; at[o + 1] += y * f; at[o + 2] += z * f; r.old[o] += x * f; r.old[o + 1] += y * f; r.old[o + 2] += z * f; } } };
    // What crosses the body goes behind it, never through it or over the face.
    const keepOut = (r, c, R) => { const { at, old } = r; for (let i = 3; i < r.n * 3; i += 3) { const x = at[i] - c.x, y = at[i + 1] - c.y, z = at[i + 2] - c.z, q = R * R - x * x - y * y; if (q <= 0) continue; const back = -Math.sqrt(q); if (z > back) { const e = (back - z) * 0.3; at[i + 2] += e; old[i + 2] += e; } const l = Math.sqrt(x * x + y * y + z * z); if (l < R && l > 0.01) { const f = (R / l - 1) * 0.25; at[i] += x * f; at[i + 1] += y * f; old[i] += x * f; old[i + 1] += y * f; } } };
    const TL = 7.8;
    function dangle(g, d, fresh) {
      const B = big(), p = g.p, slow = g.slow, live = g.state !== 'ledge', t = S.t; vel.set(live ? p.vx * slow : 0, live ? -p.vy * slow : 0, 0); const dx = clamp(vel.x - velOld.x, -500, 500), dy = clamp(vel.y - velOld.y, -500, 500); velOld.copy(vel);
      const n = fresh ? 60 : d > 0 ? clamp(Math.round(d * 120), 1, 6) : 0, h = fresh ? 1 / 60 : d / Math.max(1, n), speed = Math.min(1, vel.length() / 900), quiet = calm() ? 0.35 : 1;
      // Where the tail would like to be: up in a curl behind.
      const u = aimT; u[0].copy(J[TAIL]).sub(J[HIPS]).applyQuaternion(bq[HIPS]).add(bp[HIPS]); let f = -0.45; for (let i = 1; i < 6; i++) { f += has.tail * (0.25 + i * 0.13); const side = Math.sin(t * 2.1 - i * 0.55) * 0.3 * (0.4 + i * 0.15) - 0.55; a0.set(side, Math.sin(f), -Math.cos(f)).normalize().multiplyScalar(TL).applyQuaternion(bq[HIPS]); u[i].copy(u[i - 1]).add(a0); } for (const o of u) { o.applyMatrix4(root); o.x -= p.x; o.y += p.y; }
      if (fresh) { u.forEach((o, i) => { tail.at.set([o.x, o.y, o.z], i * 3); }); tail.old.set(tail.at); ends.forEach((r) => { for (let i = 0; i < r.n; i++) { r.at.set([knot.x - i * 0.6 * B, knot.y - i * 5 * B, knot.z - 1 - i * 0.3], i * 3); } r.old.set(r.at); }); }
      for (const r of [tail, ...ends]) for (let i = 3; i < r.n * 3; i += 3) { r.old[i] += dx * h * 0.55; r.old[i + 1] += dy * h * 0.55; }
      for (let s = 0; s < n; s++) {
        const at = tail.at; shift(tail, h, 5, 150, -vel.x * 0.35, -vel.y * 0.35, 0); at[0] = u[0].x; at[1] = u[0].y; at[2] = u[0].z; for (let i = 1; i < 6; i++) { const o = u[i], b = 1 - Math.exp(-h * (30 - i * 4.4)); at[i * 3] += (o.x - at[i * 3]) * b; at[i * 3 + 1] += (o.y - at[i * 3 + 1]) * b; at[i * 3 + 2] += (o.z - at[i * 3 + 2]) * b; } hold(tail, TL * B);
        ends.forEach((r, e) => {
          const w = Math.sin(t * 1.3 + e) * 26 - 30; shift(r, h, 4.6 - e * 0.5, 430, w - vel.x, -vel.y + Math.sin(t * 1.9) * 12, Math.sin(t * 2.3 + e * 2) * 20); const a = r.at, k1 = (0.4 + speed * 4.6) * quiet, part = (e ? -1 : 1) * (0.03 + speed * 0.09) * h * 60;
          for (let i = 1; i < r.n; i++) { const x = a[i * 3] - a[i * 3 - 3], y = a[i * 3 + 1] - a[i * 3 - 2], l = Math.sqrt(x * x + y * y) || 1, q = Math.sin((t + s * h) * (11 + speed * 13) - i * 0.95 + e * 2.1) * k1 * h * 60 * 0.09 * (0.25 + i / r.n); a[i * 3] += -y / l * (q - part); a[i * 3 + 1] += x / l * (q - part); a[i * 3 + 2] += Math.cos((t + s * h) * (9 + speed * 9) - i * 0.8 + e * 3) * k1 * h * 60 * 0.05; }
          a[0] = knot.x; a[1] = knot.y; a[2] = knot.z; keepOut(r, chestAt, 12.5 * B); keepOut(r, bellyAt, 15 * B); keepOut(r, headAt, 19 * B); cord(r, (e ? 5.2 : 6.3) * B); if (!live) for (let i = 1; i < r.n; i++) a[i * 3 + 1] = Math.max(a[i * 3 + 1], -27.5);
        });
      }
    }
    // The cloth between the points: a smooth line, folds across, turning as it flies.
    const line = (r, u, out) => { const n = r.n - 1, f = Math.min(u * n, n - 0.001), i = Math.floor(f), w = f - i, a = r.at; for (let c = 0; c < 3; c++) { const P1 = a[i * 3 + c], P2 = a[i * 3 + 3 + c], P0 = i ? a[i * 3 - 3 + c] : 2 * P1 - P2, P3 = i < n - 1 ? a[i * 3 + 6 + c] : 2 * P2 - P1; out[c] = P1 + 0.5 * w * (P2 - P0 + w * (2 * P0 - 5 * P1 + 4 * P2 - P3 + w * (3 * (P1 - P2) + P3 - P0))); } };
    const l0 = [0, 0, 0], l1 = [0, 0, 0];
    function weave() {
      const B = big(), t = S.t; ends.forEach((r, e) => {
        for (let i = 0; i < ROWS; i++) {
          const u = i / (ROWS - 1); line(r, u, l0); line(r, Math.min(1, u + 0.02), l1); if (u > 0.97) line(r, u - 0.02, l1); let x = l1[0] - l0[0], y = l1[1] - l0[1], z = l1[2] - l0[2]; if (u > 0.97) { x = -x; y = -y; z = -z; } const l = Math.sqrt(x * x + y * y + z * z) || 1; x /= l; y /= l; z /= l;
          // Across: in the picture's plane, turned round the line by a slow wave.
          const s = Math.sqrt(x * x + y * y) || 1, tw = 0.55 * Math.sin(u * 5.5 - t * 3.1 + e * 2.4) + 0.25 + e * 0.35, c = Math.cos(tw), q = Math.sin(tw), ax = -y / s, ay = x / s, bx = -z * ay, by = z * ax, bz = x * ay - y * ax, wx = ax * c + bx * q, wy = ay * c + by * q, wz = bz * q, nx = bx * c - ax * q, ny = by * c - ay * q, nz = bz * c, half = B * (2.2 + 5.4 * soft(0, 0.5, u)) * (e ? 0.86 : 1);
          for (let j = 0; j < COLS; j++) { const a = j / (COLS - 1) * 2 - 1, f = B * ((2.2 - 0.9 * u) * Math.sin(a * 5 + u * 3 + e * 2 + Math.sin(u * 7 - t * 4)) + 0.7 * Math.sin(a * 11 - u * 5 + e)) * (0.55 + 0.45 * u), o = ((e * ROWS + i) * COLS + j) * 3; cp[o] = l0[0] + wx * a * half + nx * f; cp[o + 1] = l0[1] + wy * a * half + ny * f; cp[o + 2] = l0[2] + wz * a * half + nz * f; }
        }
        for (let i = 0; i < ROWS; i++) for (let j = 0; j < COLS; j++) { const at = (a, b) => ((e * ROWS + clamp(a, 0, ROWS - 1)) * COLS + clamp(b, 0, COLS - 1)) * 3, a = at(i + 1, j), b = at(i - 1, j), c = at(i, j + 1), q = at(i, j - 1), x0 = cp[a] - cp[b], y0 = cp[a + 1] - cp[b + 1], z0 = cp[a + 2] - cp[b + 2], x1 = cp[c] - cp[q], y1 = cp[c + 1] - cp[q + 1], z1 = cp[c + 2] - cp[q + 2], o = at(i, j); cn[o] = y0 * z1 - z0 * y1; cn[o + 1] = z0 * x1 - x0 * z1; cn[o + 2] = x0 * y1 - y0 * x1; }
      });
      cloth.attributes.position.needsUpdate = cloth.attributes.normal.needsUpdate = true;
    }

    // Its shadow on the ledge, and a very soft shade behind it that keeps it clear against a bright sky. Both darken what is there.
    const dim = (r, g, b, z, more = {}) => { const own = { uDark: { value: 1 } }, m = mesh(new T.PlaneGeometry(2, 2), k.mat({ uniforms: own, head: 'uniform float uDark;', fog: false, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor, frag: `float d = length(vUv - .5) * 2.; d = 1. - min(1., d); col = mix(vec3(1.), vec3(${r}, ${g}, ${b}), uDark * d * d * (3. - 2. * d));`, ...more }), z); m.dark = own.uDark; return m; };
    const mShade = dim('.2', '.14', '.2', 3, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 }), mBehind = dim('.66', '.55', '.6', 3); mShade.geometry.applyMatrix4(m1.makeRotationX(-Math.PI / 2));
    const still = QA(), hairs4 = [9, 12, MOST, MOST], ropeW = v(0, 0, 0), handQ = QA(), look = v(0, 0, 1), gaze = v(0, 0, 1);
    function update(g, d) {
      const fresh = st.run !== S.run, B = big(), p = g.p, rot = Math.atan2(Math.sin(S.rot), Math.cos(S.rot)), sy = 1 + clamp(S.sq, -0.6, 0.6) * 0.34; st.run = S.run;
      // Where the whole monkey is. The stretching goes along its body.
      spinQ.setFromAxisAngle(Z, -rot); rootQ.multiplyQuaternions(spinQ, yawQ); rootI.copy(rootQ).invert(); scale.set(B / Math.sqrt(sy), B * sy, B / Math.sqrt(sy)); root.compose(a0.set(p.x, -p.y, 0), spinQ, scale).multiply(m1.makeRotationFromQuaternion(yawQ)); rootInv.copy(root).invert();
      aim(g, d); for (const key in want) { const rate = key === 'onL' || key === 'onR' ? 22 : S.turns && g.state === 'air' ? 17 : 12; has[key] = fresh || has[key] === undefined ? want[key] : has[key] + (want[key] - has[key]) * (1 - Math.exp(-d * rate)); } const w = has;
      // The trunk.
      bq[HIPS].setFromEuler(e0.set(w.pitch, w.twist, w.roll, 'YXZ')); bp[HIPS].set(w.px, w.py, w.pz); bq[CHEST].copy(bq[HIPS]).multiply(q0.setFromEuler(e0.set(w.cPitch, w.cTwist, w.cRoll, 'YXZ')));
      const hang = (b, from, to = bp[b]) => to.copy(J[b]).sub(J[from]).applyQuaternion(bq[from]).add(bp[from]); hang(CHEST, HIPS);
      // The arms. A hand on the rope is exactly at hands(g), the other one just above it.
      const hd = g.rope ? hands(g) : null; if (hd) { grip.set(hd.x, -hd.y, 0).applyMatrix4(rootInv); st.gx = grip.x; st.gy = grip.y; st.gz = grip.z; ropeW.set(g.rope.r.x - p.x, p.y - g.rope.r.y, 0).normalize(); }
      SIDE.forEach((s, i) => {
        const A = ARM[i], on = i ? w.onR : w.onL, to = a4.set(i ? w.rx : w.lx, i ? w.ry : w.ly, i ? w.rz : w.lz).clone(), pole = a5.set(i ? w.rpx : w.lpx, i ? w.rpy : w.lpy, i ? w.rpz : w.lpz).clone(); hang(A, CHEST); bp[A].y += 3.2 * soft(8, 34, to.y - bp[A].y) * (1 - on) + on * 3.4; bp[A].x -= s * on * 1.6;
        if (on > 0.001 && st.gy !== undefined) {
          // Fingers point to the right across the rope and a bit up along it, thumbs up. The near hand holds it from the front.
          const fx = a0.set(ropeW.y, -ropeW.x, 0).multiplyScalar(0.8).addScaledVector(ropeW, 0.6).normalize().applyQuaternion(rootI).clone(), pn = a1.set(0, 0, i ? -1 : 1).applyQuaternion(rootI).clone(); frame(handQ, fx, pn).multiply(rest[A + 2]);
          a2.set(st.gx, st.gy, st.gz).addScaledVector(a3.copy(ropeW).applyQuaternion(rootI), i ? 0 : 8.5).addScaledVector(fx, -7).addScaledVector(pn, -3.4); to.lerp(a2, on);
        }
        reach(A, to, pole); const H2 = bq[A + 2]; H2.copy(bq[A + 1]).multiply(q0.setFromAxisAngle(X, (i ? w.rt : w.lt) * s)); if (on > 0.001) H2.slerp(handQ, on); bs[A + 2] = 1;
      });
      SIDE.forEach((s, i) => { const L = LEG[i]; hang(L, HIPS); a4.set(s * w.knee, 0.15, 1).applyQuaternion(bq[HIPS]); reach(L, a5.set(i ? w.frx : w.flx, i ? w.fry : w.fly, i ? w.frz : w.flz).clone(), a4.clone()); bq[L + 2].copy(bq[HIPS]).multiply(q0.setFromAxisAngle(Y, s * 0.22)).multiply(q1.setFromAxisAngle(X, (i ? w.toeR : w.toeL) - (g.state === 'ledge' ? w.pitch : 0))); });
      // The head looks at the next ring or at you.
      hang(CHEST, HIPS); headP.copy(NECK).sub(J[CHEST]).applyQuaternion(bq[CHEST]).add(bp[CHEST]); a0.copy(headP).applyMatrix4(root); const ex = st.tx - a0.x, ey = -st.ty - a0.y - 16, el = Math.atan2(ey, Math.max(60, Math.abs(ex))), ya = lerp(0.54, 0.14, w.atYou), pi = clamp(el * 0.6, -0.45, 0.5) * (1 - w.atYou) + 0.05 * w.atYou, f0 = fresh ? 1 : 1 - Math.exp(-d * 7); st.yaw += (ya - st.yaw) * f0; st.look += (pi - st.look) * f0;
      const keep = w.upright * (1 - soft(1.5, 2.7, Math.abs(rot))); q0.setFromAxisAngle(Z, -rot * (1 - keep)).multiply(q1.setFromAxisAngle(Y, st.yaw)).multiply(q1.setFromEuler(e0.set(-st.look - w.hPitch, 0, w.hRoll))); headQ.multiplyQuaternions(rootI, q0); q0.copy(bq[CHEST]).multiply(q1.setFromEuler(e0.set(-w.hPitch, w.hYaw, w.hRoll))); headQ.slerp(q0, w.own);
      m0.compose(headP, headQ, a5.set(1, 1, 1)); headM.multiplyMatrices(root, m0).multiply(m1.makeTranslation(-PIVOT.x, -PIVOT.y, -PIVOT.z));
      mRing.matrix.multiplyMatrices(root, m0.compose(headP, q0.copy(bq[CHEST]).slerp(headQ, 0.35), a5)); knot.set(-11, -1, -9.5).applyMatrix4(mRing.matrix); knot.x -= p.x; knot.y += p.y; chestAt.copy(bp[CHEST]).applyMatrix4(root); chestAt.x -= p.x; chestAt.y += p.y; headAt.set(0, 0, -1).applyMatrix4(headM); headAt.x -= p.x; headAt.y += p.y; bellyAt.set(0, 25.5, 0.5).sub(J[HIPS]).applyQuaternion(bq[HIPS]).add(bp[HIPS]).applyMatrix4(root); bellyAt.x -= p.x; bellyAt.y += p.y;
      dangle(g, d, fresh); weave(); mCloth.matrix.makeTranslation(p.x, -p.y, 0);
      // The tail's bones follow its points.
      for (let i = 0; i < 6; i++) aimT[i].set(tail.at[i * 3] + p.x, tail.at[i * 3 + 1] - p.y, tail.at[i * 3 + 2]).applyMatrix4(rootInv); for (let i = 0; i < 5; i++) { a0.copy(J[TAIL + i + 1]).sub(J[TAIL + i]).normalize(); a1.copy(aimT[i + 1]).sub(aimT[i]).normalize(); bq[TAIL + i].setFromUnitVectors(a0, a1); bp[TAIL + i].copy(aimT[i]); }
      for (let b = 0; b < BONES; b++) put(b); mBody.matrix.copy(root); mFur.matrix.copy(root); mHead.matrix.copy(headM); mHair.matrix.copy(headM); mEyes.matrix.copy(headM); const off = LEDGE.y - 29 - p.y; mShade.visible = p.x < 60 && off > -5 && off < 90; if (mShade.visible) { mShade.dark.value = 0.95 * (1 - off / 90) * (1 - soft(20, 60, p.x)); mShade.matrix.compose(a0.set(p.x - 1, -LEDGE.y + 0.6, 2), still, a1.set(27 * B, 1, 18 * B)); }
      mBehind.dark.value = clamp((k.light.sky2[0] * 0.3 + k.light.sky2[1] * 0.6 + k.light.sky2[2] * 0.1) * 1.3 - 0.1, 0, 0.6) * (g.state === 'dead' ? 0 : 1); mBehind.visible = mBehind.dark.value > 0.02; mBehind.matrix.compose(a0.set(p.x - 4, -p.y + 6 * B, -48), still, a1.set(150 * B, 150 * B, 1)); for (const m of meshes) m.matrixWorldNeedsUpdate = true;
      // Eyes: they look where the head can't turn. A blink closes them.
      q0.setFromRotationMatrix(headM).invert(); a0.set(ex, ey, 0).normalize().lerp(a1.set(0, 0.1, 1), w.atYou).applyQuaternion(q0); const i0 = Math.floor(S.t * 1.7); look.set(clamp(a0.x, -0.24, 0.24) + (hash(i0, 5) - 0.5) * 0.1, clamp(a0.y, -0.3, 0.36) + (hash(i0, 6) - 0.5) * 0.08, 1); gaze.lerp(look, fresh ? 1 : 1 - Math.exp(-d * 18)); headU.uGaze.value.copy(gaze); const shut = S.blink < 0 && w.up < 1.25 ? Math.sin(Math.min(1, -S.blink / 0.12) * Math.PI) : 0; headU.uLid.value.set(lerp(w.up + gaze.y * 0.35, -0.22, shut), lerp(w.low, 0.24, shut * 0.6), w.slant, w.pupil);
      headU.uMouth.value.set(w.open, w.smile, w.wide, w.pout); headU.uBrow.value.set(w.browY, w.browT, 0, 0); headU.uEar.value = w.ear;
      // Light, fire, soot, and the wind in the fur.
      const L = k.light, key = own.uKey.value; key.set(L.up[0] + L.sun[0] * 0.25, L.up[1] + L.sun[1] * 0.25, L.up[2] + L.sun[2] * 0.25); const lum = key.x * 0.3 + key.y * 0.55 + key.z * 0.15; key.multiplyScalar(0.42 / lum).add(a0.set(0.52, 0.5, 0.48)); own.uHeadB.value.set(headAt.x + p.x, headAt.y - p.y, headAt.z, 18 * B); own.uBelly.value.set(bellyAt.x + p.x, bellyAt.y - p.y, bellyAt.z, 11.5 * B); own.uFire.value += (S.fire - own.uFire.value) * (fresh ? 1 : 1 - Math.exp(-d * 6)); own.uChar.value = g.state === 'dead' ? Math.min(1, g.deadT * 9) : 0; own.uToes.value = Math.min(1, S.hot); own.uCut.value = g.state === 'dead' ? -g.sea : -1e9;
      const sp = Math.min(1, vel.length() / 900); a0.copy(vel).multiplyScalar(-0.0011); a0.y -= 0.22; a0.x += Math.sin(S.t * 17) * 0.12 * sp + Math.sin(S.t * 1.7) * 0.06; a0.y += Math.sin(S.t * 21 + 1) * 0.12 * sp; if (g.state === 'dead') a0.set(0, 0.4, 0); own.uWind.value.copy(a0).applyQuaternion(rootI); headU.uWind.value.copy(a0).applyQuaternion(q0);
      const n = hairs4[k.q]; own.uHair.value = n; HF.instanceCount = GF.instanceCount = n;
    }
    return { reset() { st.run = -1; }, update };
  };
  /* ---------- Sparks, smoke, the trail and the air ----------
     Ten drawings at most: what flies about (S.bits) as smoke, streaks, lava drops, stone chips and paper; the trail behind
     the monkey; the rings of light; and the air itself: embers, what the wind carries in each place, and wind streaks.
     The air has no JavaScript per ember: each has a few fixed random numbers, and the graphics chip works out where it is. */
  PARTS.sparks = (k) => {
    // Light that also covers a little of what is behind it, so it shows against a bright sky too. col is multiplied by a in the shader.
    const GLOW = { transparent: true, depthWrite: false, side: T.DoubleSide, fog: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor };
    // uPx: how big a pixel is at the depth of the game. uEye: the middle of the picture (x, y), the camera's distance, and that distance when it is furthest away.
    const X = { uPx: { value: 1 }, uEye: { value: new T.Vector4() }, uBox: { value: new T.Vector2() }, uMove: { value: new T.Vector2() }, uDrift: { value: new T.Vector2() } };
    const HEAD = `uniform float uPx; uniform vec4 uEye; uniform vec2 uBox, uMove, uDrift; varying vec4 vA, vB;
      vec3 heat(float t) { vec3 c = mix(vec3(.22, .012, .004), vec3(2.3, .3, .025), smoothstep(0., .4, t)); c = mix(c, vec3(6.2, 1.9, .24), smoothstep(.32, .72, t)); return mix(c, vec3(11., 6.4, 2.2), smoothstep(.72, 1.05, t)); }
      float rnd(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
      mat3 turn(vec3 a, float r) { a = normalize(a); float s = sin(r), c = cos(r), o = 1. - c; return mat3(o * a.x * a.x + c, o * a.x * a.y + a.z * s, o * a.z * a.x - a.y * s, o * a.x * a.y - a.z * s, o * a.y * a.y + c, o * a.y * a.z + a.x * s, o * a.z * a.x + a.y * s, o * a.y * a.z - a.x * s, o * a.z * a.z + c); }
      // How far a spot in front of the monkey is from it, as you see it. Nothing in front may hide it.
      float clear(vec3 w, float a, float b) { vec2 p = uCam.xy + (w.xy - uCam.xy) * uEye.z / max(1., uEye.z - w.z); return w.z < -24. ? 1. : smoothstep(a, b, distance(p, uHero.xy)); }
      // vertex
      attribute vec4 aA, aB, aC;
      // The same spot again and again to the left and right of the camera (and above and below it), always outside the picture.
      float wrap(float x, float mid, float size) { return mid + (fract((x - mid) / size + .5) - .5) * size; }
      vec2 box(float z) { return uBox * (uEye.w - z) / uEye.w; }
      vec2 middle(float z) { return vec2(uCam.x, uCam.y + (uEye.y - uCam.y) * (uEye.z - z) / uEye.z); }
      // Not thinner than a pixel, or it flickers: rather paler. Gives how much paler.
      float thick(inout float r, float z, float px) { float m = px * uPx * (uEye.z - z) / uEye.z, f = min(1., r / m); r = max(r, m); return f; }
      // fragment
    `;
    // Copies of one shape with three times four numbers each. put() adds one, show() draws what was put.
    const pool = (geo, n, order, { both = '', head = '', low = '', after, uniforms, ...mat }) => {
      const g = new T.InstancedBufferGeometry(); g.setIndex(geo.index); for (const a of ['position', 'normal', 'uv']) if (geo.attributes[a]) g.setAttribute(a, geo.attributes[a]);
      const at = ['aA', 'aB', 'aC'].map((name) => { const a = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(T.DynamicDrawUsage); g.setAttribute(name, a); return a; }), [A, B, D] = at.map((a) => a.array);
      const m = k.add(g, k.mat({ ...mat, uniforms: { ...X, ...uniforms }, after: '{' + after + '}', head: HEAD.replace('// vertex', both + '\n// vertex').replace('// fragment', head + '\n// fragment\n' + low) })); m.renderOrder = order; m.visible = false; let i = 0;
      return { m, g, n, put(a, b, c, d, e, f, h, j, l, o, p, q) { if (i >= n) return; const w = i++ * 4; A[w] = a; A[w + 1] = b; A[w + 2] = c; A[w + 3] = d; B[w] = e; B[w + 1] = f; B[w + 2] = h; B[w + 3] = j; D[w] = l; D[w + 1] = o; D[w + 2] = p; D[w + 3] = q; }, show() { g.instanceCount = i || warm; m.visible = i + warm > 0; if (i) for (const a of at) a.needsUpdate = true; i = 0; } };
    };
    const QUAD = new T.PlaneGeometry(2, 2);
    // The first picture draws one invisible copy of everything, so nothing has to be made ready in the middle of a jump.
    let warm = 1;

    // Smoke and steam: lumps of noise that swell and fall apart, lit by the lava from below and shining where the sun comes through.
    // The same drawing does the mist over the lava (aB.w > 0.5): wide, thin veils.
    // aA: place and size. aB: age 0 to 1, a random number, how hot at the start, mist or not. aC: colour, how solid.
    const smoke = pool(QUAD, 280, 5, { ...GLOW,
      low: `float lump(vec2 p, mat2 rt, vec2 o, float age) { vec2 q = rt * p; float f = texture2D(uNoise, q * (.26 - age * .07) + o, 1.5).r; f = f * .64 + texture2D(uNoise, q * .62 + o.yx + (f - .5) * .4 - age * .06, 1.).r * .36; return (1. - dot(p, p)) * 1.35 + (f - .5) * 3.6 - .34 - age * age * 1.4; }`,
      after: 'vA = aB; vB = aC; w = vec4(aA.xyz, 1.); w.xy += pos.xy * (aB.w > .5 ? aA.w * vec2(1., .3) : vec2(aA.w));',
      frag: `vec2 p = vUv * 2. - 1.; float h = vW.y - lavaY(vW.x), den, age = vA.x, glow = exp(-max(h, 0.) / 210.) * 1.5 + exp(-max(h, 0.) / 700.) * .35;
        if (vA.w > .5) {
          float s = vA.y * 7.; vec2 u = vec2(vW.x / 1500. + uT * .006 + s, vW.y / 620. - uT * .028); float f = texture2D(uNoise, u + texture2D(uNoise, u * .5 + uT * .004).r * .3).r; f = f * .65 + texture2D(uNoise, u * vec2(2.3, 2.7) - uT * .013).r * .35;
          float e = 1. - p.x * p.x; a = smoothstep(.4, .72, f) * e * e * smoothstep(0., 60., h) * smoothstep(1., -.5, p.y) * smoothstep(-1., -.55, p.y) * vB.w; if (a < .003) discard;
          col = (hazeAt(vW) * 1.25 + uHot * .14 * glow + uSun * .05) * vB.rgb; col = air(col, vW) * a;
        } else {
          if (dot(p, p) > 1.) discard; float an = vA.y * 6.2832 + age * (vA.y - .5) * 2.; mat2 rt = mat2(cos(an), sin(an), -sin(an), cos(an)); vec2 o = vec2(vA.y * 3.7, vA.y * 9.1), sd = uSunDir.xy / max(.2, length(uSunDir.xy)) * .2;
          // How thick it is here, a bit further down and a bit further to the sun: that tells which side is lit.
          den = lump(p, rt, o, age); float dn = lump(p + vec2(0., -.2), rt, o, age), ds = lump(p + sd, rt, o, age); a = smoothstep(0., .75, den) * smoothstep(1., .6, dot(p, p));
          vec3 v = normalize(vW - uCam); float below = sat(.42 + (den - dn) * .8), above = sat(.5 + (dn - den) * .7), sunny = sat(.4 + (den - ds) * .8), thin = 1. - smoothstep(.05, 1., den), back = pow(max(dot(v, uSunDir), 0.), 3.);
          vec3 up = mix(uUp, vec3(dot(uUp, vec3(.34))), .6), li = up * (.5 + 1.2 * above) + uSun * (.34 * sunny + (.12 + .5 * back) * thin) + uHot * .5 * glow * flick() * below * below;
          li /= 1. + dot(li, vec3(.14)); col = vB.rgb * li * 1.35; col += heat(.54 - age * 1.5 - thin * .4 + (den - .6) * .3) * vA.z * smoothstep(.45, .1, age) * smoothstep(.1, .9, den);
          a *= vB.w * smoothstep(0., .08, age) * smoothstep(-8., 26., h) * mix(.16, 1., clear(vW, 24., 84.)); if (a < .003) discard; col = air(col, vW) * a;
        }` });

    // Sparks: thin streaks along their speed, white hot in front, cooling as they fly.
    // aA: place and size. aB: speed, age 0 to 1. aC: colour, a random number.
    const sparks = pool(QUAD, 280, 9, { ...GLOW,
      after: `vec2 v = aB.xy - uMove * .5; float s = max(length(v), 1.), r = aA.w * (1. - .55 * aB.w), z = aA.z, f = thick(r, z, .7), L = clamp(s * .03, r, 74.) * (1. - .3 * aB.w); vec2 d = v / s;
        r *= 3.; w = vec4(aA.xy + d * (pos.x * (L * .5 + r) - L * .5) + vec2(-d.y, d.x) * pos.y * r, z, 1.); vA = vec4((L * .5 + r) / r, f, aB.w, aC.w); vB = vec4(aC.rgb, 1.);`,
      frag: `float x = (vUv.x * 2. - 1.) * vA.x, e = vA.x - 1., y = vUv.y * 2. - 1., d = length(vec2(max(abs(x) - e, 0.), y)), u = sat((x + e) / max(2. * e, .01)), wd = mix(.06, .36, u * u);
        float core = smoothstep(wd, wd * .25, d) * mix(.1, 1., u), halo = pow(max(1. - d, 0.), 3.) * mix(.02, .3, u * u), life = 1. - vA.z * vA.z, tw = .75 + .25 * sin(uT * 60. + vA.w * 90.);
        vec3 c = mix(pow(max(vB.rgb, 0.), vec3(1.7)), vec3(1., .2, .02), vA.z * .8); col = (c * 7. + vec3(4.4, 3., 1.5) * smoothstep(.55, 1., core) * (1. - vA.z) * vB.r) * core + c * 1.6 * halo; col *= life * tw * vA.y; a = min(1., core * .8) * life * vA.y;` });

    // Lava drops: thick, stretched along their speed, with a skin that goes dark as they cool.
    // aA: place and size. aB: speed, age 0 to 1. aC.x: a random number, aC.y: how hot.
    const drops = pool(new T.SphereGeometry(1, 9, 7), 420, 0, {
      both: 'varying vec3 vP;',
      after: `float s = length(aB.xyz), e = min(s * .0021, 1.9), t = uT * 13. + aC.x * 40.; vec3 d = s > 1. ? aB.xyz / s : vec3(0., 1., 0.), l = normalize(cross(d, abs(d.z) > .9 ? vec3(1., 0., 0.) : vec3(0., 0., 1.))), m = cross(l, d);
        float r = aA.w / pow(max(1. + e, 0.), .4), y = pos.y, tail = smoothstep(.35, -1., y) * min(1., e * 1.3), f = 1. - .72 * tail; vec2 o = pos.xz * f + vec2(sin(y * 3.2 + t), cos(y * 2.7 + t * .8)) * .16 * (1. - y) * min(1., .4 + e);
        w = vec4(aA.xyz + (d * y * (y < 0. ? 1. + e * 1.7 : 1. + .08 * sin(t)) + l * o.x + m * o.y) * r, 1.); vN = normalize(l * pos.x + m * pos.z + d * (y * (y < 0. ? .5 / (1. + e) : 1.) - tail * .25)); vP = pos; vA = vec4(aB.w, aC.xy, 0.);`,
      frag: `vec3 v = normalize(uCam - vW); vec4 q = tri(vP * .23 + vA.y * 5., normalize(vP)); float nv = sat(dot(n, v)), age = vA.x, skin = smoothstep(.52, .74, q.g * .55 + q.r * .5 + age * .85 - .12), t = vA.z * (1.16 - age * .75) - (1. - nv) * .34 + (q.r - .5) * .6;
        col = heat(t) * (.6 + .4 * nv); vec3 cr = shade(vec3(.05, .035, .035), n, vW, .45, 0., 1.) + heat(t * .55) * (.12 + q.b * .8); col = mix(col, cr, skin * .92); col *= 1. - .3 * smoothstep(.85, 1., age);` });

    // Stone chips, broken off with flat faces and tumbling. Paper (aB.w = 1) is the same shape pressed flat: it flutters and flashes when it turns to the light.
    const chip = new T.IcosahedronGeometry(1, 1), cp = chip.attributes.position;
    for (let i = 0; i < cp.count; i++) { const v = new T.Vector3().fromBufferAttribute(cp, i), j = Math.round(v.x * 50) * 7 + Math.round(v.y * 50) * 131 + Math.round(v.z * 50) * 1709; v.multiplyScalar(0.82 + 0.36 * hash(j, 3)); for (let c = 0; c < 4; c++) { const n = new T.Vector3(hash(c, 5) - 0.5, hash(c, 6) - 0.5, hash(c, 7) - 0.5).normalize(), o = v.dot(n) - 0.5; if (o > 0) v.addScaledVector(n, -o); } cp.setXYZ(i, v.x, v.y * 0.72, v.z * 0.9); }
    chip.computeVertexNormals();
    const chips = pool(chip, 260, 0, {
      both: 'varying vec3 vP, vQ;',
      after: `float s = aB.y; mat3 m = turn(vec3(rnd(s) - .5, rnd(s + 1.) - .5, rnd(s + 2.) - .4), s * 40. + aB.x * (4. + 9. * rnd(s + 3.)) * aB.z); vec3 z = vec3(1., .7 + .5 * rnd(s + 4.), .7 + .6 * rnd(s + 5.)), b = pos; if (aB.w > .5) { z = vec3(1.25, 1.1, .05); b.z += pos.x * pos.x * 7.; } vP = pos; vQ = nor; vA = aB; vB = aC; vN = normalize(m * (nor / z)); w = vec4(aA.xyz + m * (b * z) * aA.w, 1.);`,
      frag: `if (vA.w > .5) { vec3 v = normalize(uCam - vW), k1 = normalize(vec3(.3, .8, .7)), c = pow(max(vB.rgb, 0.), vec3(1.6)); float g = pow(max(dot(n, normalize(k1 + v)), 0.), 30.); col = c * (.35 + .6 * sat(dot(n, k1)) + .3 * sat(-dot(n, k1))) * (uUp * .6 + .55) + (vB.rgb + .5) * g * 6.; } else { vec4 q = tri(vP * .19 + vA.y * 3., vQ); n = normalize(n + (vec3(q.r, q.a, q.g) - .5) * .7); float e = smoothstep(.62, 1., length(vP)); col = shade((uRock * 1.5 + vB.rgb) * (.4 + q.g * .9 + e * .5), n, vW, .72, 0., .55 + .45 * q.r); col += heat(.75 - vA.x * .9) * q.b * vB.w; }` });

    // The crown of lava that jumps up where something falls in: a ring of tongues, torn to pieces as it falls back.
    // aA: place and size. aB.x: time 0 to 1, aB.y: a random number.
    const crown = pool(new T.CylinderGeometry(1, 1, 1, 60, 8, true), 4, 0, { side: T.DoubleSide, both: 'varying vec3 vP;',
      after: `float t = aB.x, y = uv.y, o = 1. - (1. - t) * (1. - t), an = uv.x * 6.2831853, si = sin(an), co = cos(an), f = textureLod(uNoise, vec2(uv.x, aB.y), 6.).r, H = (70. + 170. * f) * 4. * t * (1. - t) * mix(1., .5, sat(si * 1.3)) + 6., R = mix(14., 66., o) * (1. + (.25 + .75 * t) * y * y * (.4 + f)), b = (textureLod(uNoise, vec2(uv.x * 3., aB.y + .37 + y * .1), 5.).r - .5) * 26. * y;
        w = vec4(aA.xyz + vec3(co * (R + b), H * y - 16. * t, si * (R + b) * .85) * aA.w, 1.); vN = normalize(vec3(co, .5 - y * .8, si)); vP = vec3(uv.x, y, H); vA = aB;`,
      // Fingers of lava: thick at the rim, where it catches the light, and thin and dark red in between.
      frag: `float t = vA.x, u = vP.x, y = vP.y; float n1 = textureLod(uNoise, vec2(u * 3., vA.y + y * .05), 4.).r, n2 = textureLod(uNoise, vec2(u * 6., vA.y + .5 + y * .16 - t * .1), 4.2).r, n3 = textureLod(uNoise, vec2(u * 4., vA.y + y * .3 - t * .35), 3.5).r;
        float top = .2 + smoothstep(.3, .72, n1) * .5 + (n2 - .5) * 1.1, den = min(top - y, .5) + .1 + (n3 - .5) * (.5 + t * 1.6) - max(t - .35, 0.) * .9; if (den < 0.) discard;
        vec2 g = vec2(dFdx(den), dFdy(den)); g /= max(length(g), 1e-4); float rim = smoothstep(.16, 0., den); n = normalize(mix(n, vec3(-g, .35), rim * .8)); float nv = sat(dot(n, normalize(uCam - vW)));
        float h = .58 - t * .2 + rim * .1 - y * .12 + (n3 - .5) * .8 - (1. - nv) * .22; col = heat(h) * (.6 + .4 * nv); float skin = smoothstep(.55, .8, texture2D(uNoise, vec2(u * 2., y * .5 - t * .2 + vA.y), 1.).g * .9 + t * .5 - .12) * (1. - rim * .6); vec3 sh = shade(vec3(.06, .035, .03), n, vW, .38, 0., 1.); col = mix(col, sh + heat(h * .55) * .25, skin * .85) + sh * rim * .6;` });

    // Rings of light. aA: place and size. aB: kind, time 0 to 1, a random number, how bright. aC: colour, direction.
    // Kinds: 0 the perfect's ring, which you fly through, 1 the rays and the light behind the monkey, 2 the rope hooks on, 3 a wave of air.
    const rings = pool(QUAD, 8, 8, { ...GLOW, after: `vA = aB; vB = aC; vec3 e = vec3(pos.xy, 0.); if (aB.x < .5) { float b = aC.w * 6.2831853; vec3 d = vec3(cos(b), sin(b), 0.); e = vec3(-d.y, d.x, 0.) * pos.y + (d * .42 + vec3(0., 0., .9)) * pos.x; } w = vec4(aA.xyz + e * aA.w, 1.);`,
      frag: `vec2 p = vUv * 2. - 1.; float r = length(p), t = vA.y, o = 1. - pow(max(1. - t, 0.), 3.), an = atan(p.y, p.x) / 6.2831853, nz = texture2D(uNoise, vec2(an * 2., vA.z + t * .15)).r - .5, l = 0., wh = 0.; if (r > 1.) discard;
        if (vA.x < .5) {
          float R = mix(.3, .82, o), th = mix(.11, .02, o), q = r - R - nz * .1 * o, gap = smoothstep(t * 1.3 - .62, t * 1.3 - .3, nz + .12); l = (smoothstep(th, th * .15, abs(q)) + exp(-abs(q) * 26.) * .16) * gap + exp(min(q, 0.) * 11.) * step(q, 0.) * .1 * (1. + nz * 3.); wh = l * (1. - t) * .8;
        } else if (vA.x < 1.5) {
          float g = max(1. - r, 0.), N = 22., u = (an + .5 + vA.z) * N, id = mod(floor(u), N), a1 = rnd(id + vA.z * 50.), a2 = rnd(id + 31.7), d = abs(fract(u) - .5) / N * 6.2831853 * r, from = mix(.12, .3 + .42 * a1, o), to = from + (.1 + .3 * a2) * (1. - t * .6), y = (r - from) / (to - from);
          float ray = step(.25, a2) * smoothstep(0., .3, y) * smoothstep(1., .2, y) * smoothstep(1., 0., d / (.012 * (1. - y * .7) * (1. - t * .5))); l = ray * (1. - t) * 1.3 + g * g * g * .5 * (1. - t) * (1. - t); wh = ray * .7;
        } else if (vA.x < 2.5) { float R = mix(.16, .86, o), q = r - R - nz * .06; l = smoothstep(mix(.1, .012, o), 0., abs(q)) * .9 + exp(-abs(q) * 16.) * .16; float d = abs(fract(an * 8. + vA.z) - .5) / 8. * 6.28 * r; l += smoothstep(.03 * (1. - t), 0., d) * smoothstep(R - .1, R, r) * smoothstep(R + .3 * (1. - t), R, r) * .8; wh = l * .4; }
        else { float da = abs(fract(an - vB.w + .5) - .5) * 2., R = mix(.3, .9, o), q = r - R; l = (smoothstep(mix(.12, .05, o), 0., abs(q)) * .22 + exp(min(q, 0.) * 9.) * step(q, 0.) * .32) * smoothstep(.55, .05, da) * (.75 + nz * 2.2); }
        l = max(l, 0.) * (1. - t * t) * vA.w; col = (vB.rgb + vec3(1., .85, .6) * wh) * l; a = min(.8, l * .4);` });

    // Wind rushing past the edges when you are very fast. aA: random numbers.
    const wind = { uGo: { value: new T.Vector4(1, 0, 0, 0) } }, STREAKS = 46;
    const rush = pool(QUAD, STREAKS, 10, { ...GLOW, uniforms: wind, depthTest: false, head: 'uniform vec4 uGo;',
      after: `vec2 d = uGo.xy, e = vec2(-d.y, d.x), h = uBox * .5 * uEye.z / uEye.w; float al = abs(d.x) * h.x + abs(d.y) * h.y, ac = abs(d.y) * h.x + abs(d.x) * h.y, L = mix(70., 260., aA.z), z = 60., r = mix(.4, 1.3, aA.w * aA.w), f = thick(r, 0., .5), u = fract(aA.x - uGo.z * (.7 + .6 * aA.w)), y = (aA.y < .5 ? -1. : 1.) * mix(.58, 1.02, sqrt(fract(aA.y * 2.)));
        vec2 c = uEye.xy + d * (u * 2. - 1.) * (al + L) + e * y * ac; w = vec4(c + d * pos.x * L + e * pos.y * r * 2., 0., 1.); vA = vec4(uGo.w * f * mix(.35, 1., aA.w), 0., 0., 0.);`,
      frag: 'float y = 1. - abs(vUv.y * 2. - 1.), x = vUv.x; a = smoothstep(0., .8, y) * x * x * smoothstep(1., .88, x) * vA.x * .7; col = (vec3(.8, .95, 1.15) + uSky2 * .4) * 1.4 * a; a *= .3;' });
    for (let i = 0; i < STREAKS; i++) rush.put(hash(i, 1), hash(i, 2), hash(i, 3), hash(i, 4), 0, 0, 0, 0, 0, 0, 0, 0); rush.show(); rush.m.visible = false;

    // Embers: they are born on the lava, rise in curls, cool and go out. Every time round they start somewhere else.
    // aA: random, random, depth, random. aB: speed, size, how rare, random.
    const many = { uMany: { value: 1 }, uTop: { value: 1200 } };
    const EMBERS = 760, embers = pool(QUAD, EMBERS, 7, { ...GLOW, uniforms: many,
      head: `
        uniform float uMany, uTop; float up;
        vec3 fly(float t) {
          float top = mix(140., uTop, pow(max(aA.y, 0.), 2.2)), n = aA.w * 9. + t * mix(38., 135., aB.x) / top, s = aB.w * 6.2832; up = fract(n); float h = up * top, a = 9. + .12 * h, x = rnd(aA.x * 77. + floor(n) * .618) * 7919.;
          return vec3(x + uDrift.x * (.5 + aB.x) + sin(h * .0125 + s) * a + sin(h * .033 + t * .8 + s * 3.) * a * .45, h + sin(t * 2.1 + s * 5.) * 7., aA.z + cos(h * .0125 + s) * a * .8);
        }`,
      after: `vec3 p0 = fly(uT - .03), p = fly(uT); float z = p.z, near = smoothstep(180., 330., aA.z), wide = box(aA.z).x, x = wrap(p.x, uCam.x, wide); p0.x += x - p.x; p.x = x; float base = lavaY(x), h0 = p.y; 
        vec2 v = (p.xy - p0.xy) / .03 - uMove; float s = max(length(v), 1.); vec2 d = v / s; p.y += base;
        float r = mix(1., 3.1, aB.y * aB.y * aB.y) * (1. - .35 * up) * mix(1., 5. + 11. * aB.w * aB.w, near), f = thick(r, z, .75), L = min(s * mix(.011, .006, near), 60.), R = r * mix(3.2, 1.7, near);
        float show = smoothstep(uMany, uMany - .1, aB.z) * smoothstep(0., .05, up) * smoothstep(1., .6, up), tw = mix(.55 + .45 * sin(uT * (4. + 11. * aB.w) + aA.x * 60.), 1., near * .7);
        w = vec4(p, 1.); show *= mix(1., clear(p, 60., 190.), near); vA = vec4((L * .5 + R) / R, show * f * f * sqrt(r / (r + L * .35)), near, mix(.92 - up * .62 - h0 * .00026, .5, near) + (aB.w - .5) * .3); vB = vec4(tw, aB.w, 0., 0.);
        w.xy = show < .004 ? uCam.xy - 1e5 : p.xy + d * pos.x * (L * .5 + R) + vec2(-d.y, d.x) * pos.y * R;`,
      frag: `float x = (vUv.x * 2. - 1.) * vA.x, y = vUv.y * 2. - 1., m = max(abs(x) - .3, 0.) / vA.x, d = vA.z > .5 ? min(1., length(vec2(vUv.x * 2. - 1., y))) : min(1., length(vec2(m * 1.3, y / max(.08, 1. - m * m * 1.6)))); vec3 c = heat(vA.w * (.7 + .3 * vB.x)); float t = vA.y * vB.x;
        if (vA.z > .5) { float b = max(1. - d, 0.); a = b * b * (3. - 2. * b) * .16 * vA.y * (.6 + .4 * vB.x); col = c * a * .75; a *= .35; }
        else { float core = smoothstep(.4, .1, d), halo = pow(max(1. - d, 0.), 3.); col = (c * (1. + core * .8) * core + c * halo * .14) * t; a = core * .85 * min(1., t * 1.4); col = mix(col, hazeAt(vW) * a, sat((-vW.z - 250.) / 2600.)); }` });
    for (let i = 0; i < EMBERS; i++) { const n = hash(i, 9), u = hash(i, 8); embers.put(hash(i, 1), hash(i, 2), n < 0.07 ? 330 + 230 * u : n < 0.42 ? -150 + 300 * u : -900 + 760 * u, hash(i, 4), hash(i, 5), hash(i, 6), n < 0.07 ? 0.2 + 0.5 * hash(i, 7) : hash(i, 7), hash(i, 10), 0, 0, 0, 0); } embers.show();

    // What else is in the air, by place. While one place turns into the next, the bits change over one after the other.
    // aA: random, random, depth, random. aB: random numbers. aC.x: when it changes over, aC.y: how rare.
    const place = { uTo: { value: new T.Vector3(0, 0, 1) } };
    const BLOWN = 740, blown = pool(QUAD, BLOWN, 6, { ...GLOW, uniforms: place, both: 'varying vec4 vK;', head: 'uniform vec3 uTo;',
      after: `float kind = aC.x < uTo.z ? uTo.y : uTo.x, show = smoothstep(0., .1, abs(aC.x - uTo.z)), z = aA.z, near = smoothstep(180., 330., z), t = uT, r = 1., many = 1., petal = 0.; vec2 v = vec2(0.), o = vec2(0.); vec3 c = vec3(1.);
        vec4 b = aB; float s = aA.w * 6.2832;
        if (kind < .5) { many = .16; r = mix(.7, 1.6, b.y); v = vec2(-14. - 20. * b.x, 6. * (b.z - .3)); o = vec2(sin(t * .5 + s), cos(t * .7 + s * 2.)) * 26.; c = vec3(2.4, .95, .22); }
        else if (kind < 1.5) { many = .62; r = mix(.9, 3., b.y * b.y); v = vec2(9. * (b.x - .5), 7. + 17. * b.z); o = vec2(sin(t * .35 + s) + .5 * sin(t * .9 + s * 3.), cos(t * .42 + s * 2.)) * 42.; c = b.w < .55 ? vec3(.18, 1.7, 2.7) : vec3(1.35, .38, 2.9); }
        else if (kind < 2.5) { r = mix(1.6, 5.6, b.y * b.y); v = vec2(0., -28. - 60. * b.z); o = vec2(uDrift.y * (.65 + .7 * b.x) + sin(t * 1.1 + s) * 30., sin(t * 1.7 + s) * 26. + sin(t * .6 + s * 2.) * 40.); c = vec3(.26, .235, .22) * (.6 + .8 * b.w); }
        else if (kind < 3.5) { many = .92; r = mix(.9, 3.2, b.y * b.y); v = vec2(-34. - 30. * b.x, -52. - 74. * b.z); o = vec2(sin(t * .9 + s) * 24. + sin(t * .37 + s * 2.) * 40., cos(t * .8 + s) * 10.); c = vec3(.86, .95, 1.); }
        else { petal = step(.86, b.w) * (1. - near); many = petal > .5 ? 1. : .5; r = petal > .5 ? mix(5., 9., b.y) : mix(.8, 2.4, b.y * b.y); v = petal > .5 ? vec2(-46. - 40. * b.x, -26. - 34. * b.z) : vec2(-12. * b.x, 7. * (b.z - .4)); o = vec2(sin(t * .7 + s), cos(t * .53 + s * 2.)) * (petal > .5 ? 46. : 30.); c = petal > .5 ? (b.x < .3 ? vec3(.42, .5, .1) : mix(vec3(1., .42, .46), vec3(1., .72, .7), b.y)) : vec3(3., 1.9, .55); }
        show *= smoothstep(many, many - .08, aC.y); vec2 bx = box(z), md = middle(z), p = vec2(aA.x * bx.x, aA.y * bx.y) + v * t + o; p = vec2(wrap(p.x, md.x, bx.x), wrap(p.y, md.y, bx.y));
        float h = p.y - lavaY(p.x); show *= kind > 1.5 && kind < 2.5 ? smoothstep(-10., 30., h) : smoothstep(0., 130., h); r *= mix(1., 3.5 + 5. * b.w * b.w, near);
        vec2 m = v + (kind > 1.5 && kind < 2.5 ? vec2(-420. * (.65 + .7 * b.x), 0.) : vec2(0.)) - uMove; float sp = max(length(m), 1.), f = thick(r, z, .8), L = petal > .5 ? 0. : min(sp * mix(.011, .007, near), 46.), R = r * (petal > .5 ? 1. : kind > 1.5 && kind < 3.5 ? mix(1.5, 1.6, near) : mix(3.4, 1.7, near)); vec2 d = m / sp;
        w = vec4(p, z, 1.); show *= mix(1., clear(w.xyz, 60., 190.), step(0., z)) * f * f; vA = vec4((L * .5 + R) / R, show * sqrt(r / (r + L * .35)), near, kind); vB = vec4(c, aA.w); vK = vec4(petal, b.w, t * (.8 + b.x) + s, b.y);
        if (petal > .5) { mat3 q = turn(vec3(b.x - .5, .6, b.z - .5), t * (1.2 + 1.8 * b.z) + s) * turn(vec3(1., 0., 0.), sin(t * 1.9 + s) * .9); vec3 l = vec3(pos.x, pos.y * .62, pos.x * pos.x * .35 - pos.y * pos.y * .2); w.xyz += q * l * r; vN = normalize(q * vec3(-pos.x * .6, pos.y * .3, 1.)); }
        else if (kind > 1.5 && kind < 2.5 && near < .5) { float an = s + t * (b.x - .5) * 5., fl = cos(t * (1.5 + 3. * b.z) + s * 2.); vec2 u1 = vec2(cos(an), sin(an)); w.xy += (u1 * pos.x + vec2(-u1.y, u1.x) * pos.y * mix(.22, 1., abs(fl)) + d * dot(d, u1 * pos.x) * L / R) * R; vA.x = 1.; vK.z = fl; } else w.xy += d * pos.x * (L * .5 + R) + vec2(-d.y, d.x) * pos.y * R; if (show < .004) w.xy = uCam.xy - 1e5;`,
      frag: `vec2 p = vUv * 2. - 1.; float x = p.x * vA.x, m = max(abs(x) - .3, 0.) / vA.x, d = mix(length(p), length(vec2(m * 1.3, p.y / max(.08, 1. - m * m * 1.6))), step(1.25, vA.x) * step(vA.z, .5)), kind = vA.w; col = vB.rgb;
        if (vK.x > .5) { float e = p.y * p.y / max(.02, (1. - p.x * p.x) * (.55 + .45 * p.x)); a = smoothstep(1., .82, e); if (a < .02) discard; float vein = smoothstep(.06, .0, abs(p.y)) * .25; vec3 alb = vB.rgb * (.8 + .3 * p.x - vein); col = shade(alb, n, vW, .6, 0., 1.) + alb * uSun * .28 * sat(dot(-n, uSunDir) + .4); a *= vA.y; col = air(col, vW) * a; }
        else if (kind > 1.5 && kind < 3.5) {
          bool ash = kind < 2.5; vec4 q = texture2D(uNoise, vec2(x, p.y) * .13 + vB.w * 7.), q2 = texture2D(uNoise, vec2(x, p.y) * .05 + vB.w * 13.); float e = d + (ash ? ((q.r - .5) * 1.5 + (q2.r - .5) * 1.6) * (1. - vA.z) : 0.), glow = exp(-max(vW.y - lavaY(vW.x), 0.) / 260.);
          a = ash ? smoothstep(.7, .52, e) * .92 : smoothstep(1., .15, d) * .85; a = mix(a, max(1. - d, 0.) * max(1. - d, 0.) * (1. + 2. * d) * (ash ? .42 : .34), vA.z) * vA.y; if (a < .003) discard; float side = ash ? sat(vK.z * .6 + .45) : .5;
          vec3 li = uUp * (1.3 + .5 * p.y) + uSun * (ash ? mix(.05, .5, side) : .36) + uRim * .16 + uHot * .2 * glow * sat(.5 - p.y * .6); col = vB.rgb * li * (ash ? .7 + q.g * .7 : 1.25); if (ash && vK.y > .92 && vA.z < .5) col = mix(col, heat(.52 + .16 * sin(uT * 9. + vB.w * 60.)), .25 + .7 * smoothstep(.1, .5, e + (q.r - .5) * 2.)); col = air(col, vW) * a;
        } else {
          float tw = .35 + .65 * sq(.5 + .5 * sin(vK.z * 2.1)), core = smoothstep(.34, .06, d), halo = pow(max(1. - d, 0.), 2.6); if (vA.z > .5) { float b = max(1. - d, 0.); a = b * b * (3. - 2. * b) * .18 * vA.y; col *= a * tw * 1.5; a *= .3; }
          else { float star = kind > .5 && kind < 1.5 && vK.w > .8 ? max(0., 1. - abs(p.y) * 22.) * max(0., 1. - abs(p.x)) + max(0., 1. - abs(p.x) * 22.) * max(0., 1. - abs(p.y)) : 0.; col = (col * (core * 1.6 + halo * .32 + star * .5) + core * .8) * tw * vA.y; a = core * .55 * vA.y * tw; col = mix(col, hazeAt(vW) * a, sat((-vW.z - 200.) / 2400.)); }
        }` });
    for (let i = 0; i < BLOWN; i++) { const n = hash(i, 29), u = hash(i, 28); blown.put(hash(i, 21), hash(i, 22), n < 0.07 ? 330 + 220 * u : n < 0.45 ? -160 + 330 * u : -900 + 760 * u, hash(i, 23), hash(i, 24), hash(i, 25), hash(i, 26), hash(i, 27), hash(i, 30) * 0.9 + 0.05, hash(i, 31), 0, 0); } blown.show();

    // The trail: a ribbon of thin threads of air along the way you came, golden with flames when you are on a streak.
    const LEN = 72, tg = new T.BufferGeometry(), tp = new Float32Array(LEN * 6), ta = new Float32Array(LEN * 8), tb = new Float32Array(LEN * 8), ti = []; for (let i = 0; i < LEN - 1; i++) ti.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    const TA = [[tp, 'position', 3], [ta, 'aA', 4], [tb, 'aB', 4]].map(([a, n, s]) => { const b = new T.BufferAttribute(a, s); b.setUsage(T.DynamicDrawUsage); tg.setAttribute(n, b); return b; }); tg.setIndex(ti); tg.setDrawRange(0, 6);
    // aA: age 0 to 1, side -1 to 1, how far along, fire. aB: how fast, how solid.
    const ribbon = k.add(tg, k.mat({ ...GLOW, uniforms: X, head: HEAD, vert: 'nor = vec3(0., 0., 1.); vA = aA; vB = aB;',
      frag: `float age = vA.x, y = vA.y, s = vA.z, e = 1. - y * y, wa = texture2D(uNoise, vec2(s / 900., .31 + uT * .02)).r - .5;
        float n1 = texture2D(uNoise, vec2(s / 2600. + uT * .015, y * .11 + wa * .3 + .13)).r, n2 = texture2D(uNoise, vec2(s / 1700. - uT * .02, y * .23 - wa * .36 + .57)).r, th = pow(max(1. - abs(n1 * 2. - 1.), 0.), 14.) + pow(max(1. - abs(n2 * 2. - 1.), 0.), 18.) * .8, fade = (1. - age) * (1. - age) * smoothstep(0., .1, age) * vB.y;
        float air1 = (th * .5 + .1 * e) * e * fade; vec3 c = mix(vec3(1., .92, .85) * .8 + uSky2 * .2, vec3(.75, 1.05, 1.5) * 1.7, vB.x); c = mix(c, vec3(3.1, 1.35, .24), vA.w * .9);
        col = c * air1 * (.55 + max(vB.x * .8, vA.w * .75)); a = air1 * .3;
        if (vA.w > .01) { vec2 u = vec2(s / 420. + uT * 1.05, y * .13 + s / 1900.); float f = texture2D(uNoise, u).r * .62 + texture2D(uNoise, u * 2.3 + vec2(uT * .7, .4)).r * .38, den = e * .8 + (f - .5) * 6. - .62 - age * .8 + y * vB.z * .35; float fl = smoothstep(0., .45, den) * vA.w * vB.y * smoothstep(0., .1, age); col += heat(den * .34 + .3 - age * .2) * fl * (.5 - .16 * vB.x); a = min(1., a + fl * .45); }` })); ribbon.renderOrder = 4; ribbon.position.z = -16;
    // The way behind the monkey, newest first: place, time, speed, fire, how far along.
    let way = [], last = null, along = 0;

    let thrown = 9, left = null, leftAt = 0, go = 0, phase = 0, dir = [1, 0], drift = 0, blow = 0, orient = null;
    return {
      reset() { way = []; last = null; thrown = 9; go = 0; },
      update(g, d) {
        const p = g.p, q = k.q, soft = calm(), t = S.t, low = q < 1 ? 0.4 : q < 2 ? 0.6 : q < 3 ? 0.85 : 1, v = Math.sqrt(p.vx * p.vx + p.vy * p.vy), live = g.state === 'air' || g.state === 'rope';
        // How wide the wrapped world must be: what you see when the camera is furthest away, and a bit.
        const zf = view.base * (view.tall ? 0.6 : 0.7), bw = view.W / zf, bh = view.H / zf; X.uBox.value.set(bw * 1.12, bh * 1.12); X.uEye.value.set(S.cx, -S.cy, k.far, 1.36 * Math.sqrt(bw * bh)); X.uPx.value = k.h / k.canvas.height;
        X.uMove.value.set(live ? S.cvx : 0, live ? -S.cvy : 0); drift += d * -16; blow += d * -420 * (1 + 0.35 * Math.sin(t * 0.9) + 0.2 * Math.sin(t * 2.3)); X.uDrift.value.set(drift, blow);
        // The air of this place.
        const A = k.place.a, B = k.place.b, e = k.place.k; many.uMany.value = lerp([1.1, 0.62, 0.95, 0.75, 0.6][A], [1.1, 0.62, 0.95, 0.75, 0.6][B], e); many.uTop.value = view.tall ? 2300 : 1350; place.uTo.value.set(A, B, e * 1.02);
        embers.g.instanceCount = Math.round(EMBERS * low); embers.m.visible = true; blown.g.instanceCount = Math.round(BLOWN * low); blown.m.visible = true;

        // Mist over the lava: the ones behind first, then smoke, then the ones in front.
        const mist = (front) => { const n = q < 1 ? 0 : q < 2 ? 5 : 10; for (let i = 0; i < n; i++) { const z = lerp(-620, 240, hash(i, 41)); if (z > 0 !== front) continue; const b = bw * 1.9, u = (hash(i, 42) * b + t * (6 + 12 * hash(i, 43)) - S.cx) / b + 0.5, x = S.cx + (u - Math.floor(u) - 0.5) * b, s = 300 + 260 * hash(i, 44), y = g.lavaAt(x); if (y - s * 0.6 > S.cy + k.h * 0.75) continue; smoke.put(x, -y + s * 0.26, z, s, 0, hash(i, 45), 0, 1, 1, 1, 1, front ? 0.2 : 0.34); } };
        mist(false);
        for (const b of S.bits) {
          if (b.s === undefined) b.s = fizz(); const a = Math.min(1, b.t / b.life), z = b.z, c = b.c;
          if (b.kind === 'puff') { const dark = c[0] < 0.3; smoke.put(b.x, -b.y, z * 0.8 - 34, b.r * (1.15 + 2 * Math.sqrt(a)), a, b.s, dark ? 1 : 0, 0, c[0], c[1], c[2], dark ? 0.85 : 0.5); }
          else if (b.kind === 'lava') { const hot = 0.46 + 0.32 * c[1]; drops.put(b.x, -b.y, z, b.r, b.vx, -b.vy, b.vz, a, b.s, hot, 0, 0); for (let i = 1; i < 3; i++) { const f = b.t * 62, h = (n) => hash(Math.floor(b.s * 1e6) + i, n) - 0.5; drops.put(b.x + h(1) * f, -b.y + h(2) * f, z + h(3) * f, b.r * (0.2 + 0.3 * (h(4) + 0.5)), b.vx + h(1) * 62, -b.vy + h(2) * 62, b.vz, a, b.s + i * 0.31, hot, 0, 0); } }
          else if (b.kind === 'rock') chips.put(b.x, -b.y, z, b.r, b.t, b.s, soft ? 0.3 : 1, 0, c[0], c[1], c[2], 0);
          else if (b.kind === 'conf') chips.put(b.x, -b.y, z, b.r * 1.25 * (a > 0.8 ? (1 - a) * 5 : 1), b.t, b.s, soft ? 0.3 : 1, 1, c[0], c[1], c[2], 0);
          else { const dark = c[0] < 0.3; sparks.put(b.x, -b.y, z + 6, (dark ? b.r * 0.22 : b.r) * (0.45 + 1.1 * b.s * b.s), b.vx, -b.vy, b.vz, a, dark ? 1 : c[0], dark ? 0.42 : c[1], dark ? 0.1 : c[2], b.s); }
        }
        mist(true);

        // The rope hooks on: a small ring, and a wave of air when you come in fast.
        if (S.throwT < thrown && g.rope && S.throwT < 0.3 && v > 880) { const n = v, x = p.vx / n, y = p.vy / n; for (let i = 0; i < 9; i++) { const w = fizz(-0.9, 0.9); bit({ kind: 'puff', x: p.x + x * 26 - y * w * 30, y: p.y + y * 26 + x * w * 30, z: fizz(-20, 20), vx: x * 230 - y * w * 330, vy: y * 230 + x * w * 330, r: fizz(7, 15), life: fizz(0.35, 0.6), g: -20, c: C.steam }); } orient = { x: p.x, y: p.y, a: Math.atan2(-p.vy, p.vx) / TAU, k: Math.min(1, (v - 700) / 500) }; } thrown = S.throwT;
        const u = S.throwT / 0.25; if (g.rope && u < 1) { const r = g.rope.r; rings.put(r.x, -r.y, 26, 74, 2, u, hash(r.n, 50), soft ? 0.5 : 1, 2.6, 1.7, 0.7, 0); if (orient) rings.put(orient.x, -orient.y, -20, 170, 3, u, hash(r.n, 51), orient.k * (soft ? 0.4 : 0.9), 1, 1.15, 1.35, orient.a); } else if (u >= 1) orient = null;
        // A perfect: the ring stays where you let go and you fly out of it, the rays go with you.
        if (S.old !== left) { left = S.old; if (left) leftAt = Math.atan2(-p.vy + 1300 * left.t, p.vx) / TAU; }
        if (S.old && g.combo > 0) { const o = S.old, u = o.t / 0.34, f = o.t / 0.26, s = hash(Math.round(o.x), 52), big = 1 + 0.05 * Math.min(8, g.combo); if (u < 1) rings.put(lerp(o.x, p.x, 0.25), -lerp(o.y, p.y, 0.25), 0, 128 * big, 0, u, s, soft ? 0.4 : 1, 3.6, 1.8, 0.36, leftAt); if (f < 1) rings.put(lerp(o.x, p.x, 0.7), -lerp(o.y, p.y, 0.7), -34, 185 * big, 1, f, s, soft ? 0.25 : 1, 3.2, 1.7, 0.42, 0); }
        for (const r of S.ripples) if (r.t < 0.72) crown.put(r.x, -r.y, 0, 0.55 + 0.6 * r.k, r.t / 0.72, hash(Math.round(r.x), 53), 0, 0, 0, 0, 0, 0);
        smoke.show(); drops.show(); chips.show(); crown.show(); sparks.show(); rings.show();

        // The trail. S.trail has the last 26 spots; way keeps them longer.
        const T0 = S.trail; if (T0.length && live) { let i = last ? T0.lastIndexOf(last) + 1 : 0; if (last && !i) way = []; for (; i < T0.length; i++) { const o = T0[i], b = way[0]; if (b) along += Math.hypot(o.x - b.x, o.y - b.y); way.unshift({ x: o.x, y: o.y, t: t - (T0.length - 1 - i) * (S.d || 0.016), v: o.v, f: S.fire, s: along }); } last = T0[T0.length - 1]; if (way.length > LEN) way.length = LEN; } else if (!live) last = null;
        const hold = (w) => 0.34 + w.f * 0.5; while (way.length && t - way[way.length - 1].t > 0.9) way.pop();
        const n = way.length; ribbon.visible = n > 2 || warm > 0; if (n > 2) {
          for (let i = 0; i < n; i++) {
            const w = way[i], a = way[Math.max(0, i - 1)], b = way[Math.min(n - 1, i + 1)], dx = a.x - b.x, dy = a.y - b.y, l = Math.hypot(dx, dy) || 1, age = Math.min(1, (t - w.t) / hold(w)), end = Math.min(1, (n - 1 - i) / 5), fast = clamp((w.v - 950) / 250, 0, 1), wd = (13 + 9 * w.f + 5 * fast) * (0.45 + 0.55 * Math.min(1, i / 5)) * (1 + age * 0.7 * (1 - w.f * 0.6)), rise = age * age * 26 * w.f, still = clamp((w.v - 180) / 300, 0, 1);
            for (let j = 0; j < 2; j++) { const s = j ? 1 : -1, o = i * 2 + j; tp[o * 3] = w.x - dy / l * wd * s; tp[o * 3 + 1] = -(w.y + dx / l * wd * s) + rise; tp[o * 3 + 2] = 0; ta[o * 4] = age; ta[o * 4 + 1] = s; ta[o * 4 + 2] = w.s; ta[o * 4 + 3] = w.f; tb[o * 4] = fast; tb[o * 4 + 1] = end * still * Math.min(1, i / 2); }
          }
          tg.setDrawRange(0, (n - 1) * 6); for (const a of TA) a.needsUpdate = true;
        }

        // Wind at the edges of the picture.
        const want = live && !soft && !g.freeze ? clamp((v - 960) / 260, 0, 1) : 0; go += (want - go) * (1 - Math.exp(-d * (want > go ? 7 : 4))); if (v > 200) { const f = 1 - Math.exp(-d * 6), x = lerp(dir[0], p.vx / v, f), y = lerp(dir[1], -p.vy / v, f), l = Math.hypot(x, y) || 1; dir = [x / l, y / l]; } phase += d * Math.max(v, 900) / 900; wind.uGo.value.set(dir[0], dir[1], phase % 1000, go); rush.m.visible = go > 0.02 || warm > 0; warm = 0;
      },
    };
  };

  /* ---------- Words on top, and one picture ---------- */
  const DARK = '#1c0f22';
  const text = (t, x, y, size, color, align = 'center', dark = DARK, lw = size * 0.2) => { ctx.font = '400 ' + size + 'px ' + FONT; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.strokeStyle = dark; ctx.lineWidth = lw; ctx.strokeText(t, x, y); ctx.fillStyle = color; ctx.fillText(t, x, y); };
  function hud(g) {
    const { W, H, tall } = view, p = g.p, q = g.rope, top = tall ? Math.max(96, H * 0.13) : 46;
    if (g.state !== 'ledge') {
      const a = 1 - S.title, big = tall ? 76 : 54, beat = 1 + 0.12 * Math.max(0, 1 - S.throwT * 4) * (g.combo > 0 ? 1 : 0); ctx.globalAlpha = a;
      ctx.save(); ctx.translate(W / 2, top); ctx.scale(beat, beat); text(g.score + ' m', 0, 0, big, '#fff'); ctx.restore();
      if (g.best) text(g.passed ? 'New best!' : 'Best ' + g.best + ' m', W / 2, top + (tall ? 56 : 40), tall ? 26 : 19, g.passed ? '#8ff0e0' : '#ffe9b8');
      if (S.head && g.state !== 'dead') { const h = S.head, k = clamp(h.t / 0.16, 0, 1), o = clamp((1.9 - h.t) / 0.4, 0, 1); ctx.globalAlpha = a * o * k; ctx.save(); ctx.translate(W / 2, tall ? H * 0.9 : H - 40); ctx.scale(1.5 - 0.5 * k, 1.5 - 0.5 * k); text(h.text, 0, 0, tall ? 44 : 38, '#ffb52e'); ctx.restore(); }
      else if (S.zoneT < 2.6 && g.state !== 'dead') { ctx.globalAlpha = a * clamp(Math.min(S.zoneT * 4, (2.6 - S.zoneT) * 3), 0, 1); text(LIGHTS[S.zone % LIGHTS.length].name, W / 2, tall ? H * 0.9 : H - 40, tall ? 36 : 32, '#fff3d0'); }
      ctx.globalAlpha = 1;
    }
    for (const o of S.pops) { const k = Math.min(1, o.t / 0.12), a = clamp((o.hold + 0.25 - o.t) / 0.25, 0, 1), size = o.size * (tall ? 0.95 : 0.88); ctx.font = '400 ' + size + 'px ' + FONT; const hw = (ctx.measureText(o.text).width / 2 + 10) * (1.5 - 0.5 * k); ctx.globalAlpha = a; ctx.save(); ctx.translate(clamp(toX(p.x + o.ox), hw, W - hw), toY(p.y + o.oy)); ctx.rotate(-0.06); ctx.scale(1.5 - 0.5 * k, 1.5 - 0.5 * k); text(o.text, 0, 0, size, o.color); ctx.restore(); } ctx.globalAlpha = 1;
    // Help for the first swings.
    if (g.teach && g.state === 'rope' && q.t > 0.1) {
      const on = g.slow < 1, x = toX(p.x), y = toY(p.y);
      if (on) text('LET GO!', clamp(x + 60, 10, W - 150), y + 6, 38 + Math.sin(S.t * 14) * 3, '#fff3b0', 'left'); else if (q.r.kind !== 'rock' || (p.x < q.r.x && p.vx > 0)) text('KEEP HOLDING', clamp(x, 100, W - 100), y + 62, 24, '#fff');
    }
    if (g.teach && g.state === 'air' && !g.held && p.vy > -60 && !g.blow) text('HOLD!', clamp(toX(p.x), 60, W - 60), toY(p.y) + 66, 38, '#ffd84a');
    if (S.title > 0.01) {
      // On a wide screen the title stands to the right of the monkey.
      let y; const k = S.title, mid = tall ? W / 2 : W * 0.66, two = tall && H >= 1000, s = two ? 92 : tall ? 78 : Math.min(88, W * 0.1), b = 0.5 + 0.5 * Math.sin(S.t * 5); ctx.globalAlpha = k;
      y = two ? H * 0.14 : tall ? Math.max(80, H * 0.14) : H * 0.5; if (tall && g.rings[0] && toY(g.rings[0].y) < y + (two ? 230 : 130)) y = H * 0.5; y -= (1 - k) * 50; // Never over the first ring.
      ctx.font = '400 ' + s + 'px ' + FONT; const a = ctx.measureText('LAVA ').width, w = a + ctx.measureText('SWING').width, x = two ? mid : Math.min(mid, W - w / 2 - 24);
      if (two) { text('LAVA', x, y, s, '#ffb52e', 'center', DARK, 20); text('SWING', x, y + 88, s, '#fff6d8', 'center', DARK, 20); }
      else { text('LAVA', x - w / 2, y, s, '#ffb52e', 'left', DARK, 20); text('SWING', x - w / 2 + a, y, s, '#fff6d8', 'left', DARK, 20); }
      const yy = y + (two ? 164 : tall ? 66 : 76); text('Hold to hook on, let go to fly', x, yy, tall ? 28 : 26, '#fff'); if (g.best && (!tall || H >= 860)) text('Best ' + g.best + ' m', x, yy + 38, 22, '#ffe9b8');
      ctx.globalAlpha = k * (0.7 + 0.3 * b); text(Arcade.touch ? 'Hold anywhere to start' : document.hasFocus() ? 'Hold Space or the mouse button' : 'Hold the mouse button to start', W / 2, tall ? H * 0.9 : H - 34, tall ? 31 : 27, '#fff'); ctx.globalAlpha = 1;
    }
  }
  // Nothing moves until the picture is there.
  game.ready = () => failed || !!(K && K.warm); game.ownQuality = true;
  for (const f of ['press', 'update']) { const was = game[f]; game[f] = function (v) { if (!failed && K && K.warm) was.call(this, v); else if (f === 'press' && !v) this.held = false; }; }
  let oops = 0;
  const notice = (t, size) => { const { W, H } = view; ctx.fillStyle = '#1a0b26'; ctx.fillRect(0, 0, W, H); text(t, W / 2, H / 2, size, '#ffe9b8'); };
  game.draw = function () {
    layout(); if (failed) { notice(failed, Math.min(24, view.W / 22)); return; } if (!T) { notice('Loading...', 30); return; }
    try { if (!K) { notice('Loading...', 30); if (!game.shown) { game.shown = true; return; } openStage(); } if (!K.warm) { notice('Loading...', 30); return; } stage(this); }
    catch (e) { console.error(e); closeStage(); if (oops++) failed = 'This game needs 3D graphics (WebGL 2).'; notice(failed || 'Loading...', Math.min(24, view.W / 22)); return; } // One more try before giving up.
    hud(this);
  };

  Arcade.register('lavaswing', game);
})();
