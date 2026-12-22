/* Lava Swing (working name, game id "lavaswing"). Loaded on demand by js/arcade.js the first time the game is opened.
   A snow monkey swings over a lake of lava, from one floating rock to the next. One button:
   - HOLD: throw the rope to the next rock and swing. (Held in the air, it hooks on as soon as a rock is close enough.)
   - LET GO: fly. Letting go on the gold line is a perfect: it gives extra speed, and several in a row make a combo.
   A rock can't carry you for ever: it cracks, shakes and falls. Touching the lava ends the run. The score is metres.

   Places: the world is y down, the lava's surface is y = 0, so everything above it is negative. x is along the way,
   M units are one metre. A rock's x, y is its iron ring, the point the rope is tied to.

   How it moves (step()): in the air plain gravity. On the rope the monkey is kept on a circle round the ring:
   - catching (CATCH seconds after hooking on): the speed is turned along the circle, not lost, so a catch never feels like a stop.
   - the rope is pulled in a little (REEL), which lifts you clear of the lava.
   - a small push or brake along the way keeps the swing near the speed the run should have (see cruise()), so one bad
     swing never leaves you hanging still.

   Everything that decides the game is in reset(), update() and press(), uses only + - * / and Math.sqrt, and takes its
   dice from Math.random there. What is only for show (looks(), draw(), sound) has dice of its own (fizz). So the game can
   be on Jurtu TV later (see README, "Jurtu TV"). */
(() => {
  const { ctx, clamp, sfx, setScore, over, cached } = Arcade;
  const calm = () => !!(Arcade.calm && Arcade.calm());
  const TAU = Math.PI * 2, M = 25;
  const FONT = '"Lilita One", "Arial Black", Impact, sans-serif';
  if (typeof FontFace === 'function' && typeof document !== 'undefined' && document.fonts) {
    try { const f = new FontFace('Lilita One', 'url(' + (Arcade.root || '') + 'fonts/lilita-one.woff2)'); document.fonts.add(f); f.load().catch(() => {}); } catch (e) {}
  }

  /* ---------- How it feels ---------- */
  // The knobs of the try-out page. 1 is normal.
  const TUNE = { speed: 1, float: 1, reach: 1, gap: 1, hold: 1, boost: 1, zone: 1 };
  const GRAV = 1300;       // How hard things fall.
  const REACH = 265;       // How long a rope can be thrown.
  const CATCH = 0.14;      // Seconds it takes to turn your speed along the circle after hooking on.
  const KEEP = 0.94;       // How much of your speed a catch keeps.
  const REEL = 150, PULL = 0.86; // The rope is pulled in this fast, down to this part of its length ...
  const LOW = 58;          // ... and always at least so far that the lowest point of the swing is this high over the lava.
  const GAP = 465;         // How far apart the rocks are at the start,
  const GROW = 105;        // and how much further when it is hardest.
  const SHORT = 95;        // No rope is shorter than this.
  const PUSH = 1500, BRAKE = 1.1; // How hard the swing is pushed up to, or braked down to, the speed it should have.
  const ZONE = [0.42, 0.76]; // The gold line: how far past the lowest point (sine of the angle) a perfect starts and ends.
  const TOP = 1150;        // Nobody flies faster than this.
  const HALF = 18;         // How far under its middle the monkey touches the lava (its toes may go in a little).

  // 0 at the start, 1 from 900 m on: how hard it is by now.
  const hard = (x) => clamp(x / M / 900, 0, 1);
  // The same again from 900 m to 3000 m, for the very good: more special rocks, and rocks that break sooner.
  const harder = (x) => clamp((x / M - 900) / 2100, 0, 1);
  // The speed at the lowest point of a swing.
  const cruise = (x, combo) => (690 + 130 * hard(x) + Math.min(combo, 8) * 9);
  // How many seconds a rock carries you.
  const holds = (r) => (r.hot ? 1.5 - 0.3 * harder(r.x) : 3.6 - 1.2 * hard(r.x) - 0.8 * harder(r.x)) * TUNE.hold;

  // What to say after a short run.
  const TIPS = {
    tap: 'Keep holding: the rope only holds while you do.', early: 'You let go too early. Wait for the gold line.', late: 'You let go too late. Let go on the gold line.',
    hold: 'Hold again sooner, while you are still flying.', broke: 'The rock broke. Let go on the gold line before it does.',
  };

  const lerp = (a, b, k) => a + (b - a) * k;
  const rand = (a, b) => a + Math.random() * (b - a);
  // Dice for what is only for show.
  let dice = 20261222;
  const fizz = (a = 1, b) => { dice = (dice * 16807) % 2147483647; const v = dice / 2147483647; return b === undefined ? v * a : a + v * (b - a); };
  // The same number for the same i, for the scenery.
  const hash = (i, s = 0) => { let h = Math.imul((i | 0) ^ Math.imul(s + 11, 0x9e3779b1), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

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
    hook() { this.hiss(0.07, 0.06, 'bandpass', 1400, 4200); this.note(2093, 0.16, 'sine', 0.035, 0.045); this.note(3322, 0.1, 'sine', 0.02, 0.045); this.note(170, 0.1, 'triangle', 0.11, 0.045, 90); },
    fly(n) { this.hiss(0.26, n ? 0.06 : 0.16, 'bandpass', 700, 2300, 0, 0.05); if (!n) this.note(420, 0.16, 'triangle', 0.045, 0, 700); else { const f = SCALE[Math.min(n - 1, SCALE.length - 1)]; this.note(f, 0.26, 'triangle', 0.085); this.note(f * 1.5, 0.3, 'sine', 0.045, 0.06); this.note(f * 2, 0.34, 'sine', 0.03, 0.12); } },
    crack(k) { this.hiss(0.07, 0.05 + 0.26 * k * k, 'bandpass', 2100, 900); this.note(fizz(190, 260), 0.07, 'square', 0.02 + 0.045 * k * k, 0, 90); },
    snap() { this.hiss(0.3, 0.13, 'lowpass', 1700, 160); this.note(120, 0.24, 'square', 0.05, 0, 45); },
    plop(k) { this.hiss(0.35, 0.1 * k, 'lowpass', 900, 120); this.note(120, 0.22, 'sine', 0.12 * k, 0, 48); },
    blub() { this.note(fizz(70, 110), 0.13, 'sine', 0.045, 0, fizz(170, 260)); },
    toes() { this.hiss(0.3, 0.05, 'highpass', 3600, 6500); this.note(900, 0.12, 'triangle', 0.04, 0, 1500); },
    ouch() { this.note(520, 0.12, 'sawtooth', 0.05, 0, 1250); this.note(1250, 0.34, 'sawtooth', 0.045, 0.12, 380); this.hiss(1, 0.09, 'highpass', 2600, 5200); this.plop(1); },
    place() { [392, 523.25, 659.26].forEach((f, i) => this.note(f, 0.7, 'sine', 0.035, i * 0.09)); },
    best() { [659.26, 783.99, 1046.5, 1318.51].forEach((f, i) => this.note(f, 0.2, 'triangle', 0.06, i * 0.08)); },
  };

  /* ---------- The game ---------- */
  const game = {
    color: 'var(--amber)', title: 'Lava Swing', label: 'Metres', quietScore: true, TUNE,
    intro: 'Hold to hook on and swing over the lava. Let go to fly to the next rock.',
    hint: 'Hold <kbd>Space</kbd>, the mouse or a finger to swing. Let go to fly. <kbd>P</kbd> to pause',
    get W() { layout(); return view.W; }, get H() { return view.H; },
    best: 0, runs: 0, learned: false, golds: 0,

    reset() {
      this.t = 0; this.state = 'ledge'; this.held = false; this.score = 0; this.combo = 0; this.top = 0; this.flips = 0; this.perfects = 0;
      this.p = { x: 0, y: LEDGE.y - 29, vx: 0, vy: 0 };
      this.rope = null; this.rocks = []; this.air = 0; this.freeze = 0; this.slow = 1; this.low = false; this.deadT = 0; this.n = 0; this.swings = 0; this.runs++; this.passed = false; this.why = 'tap';
      if (this.best > 100) this.learned = true;
      this.teach = !this.learned; // The slow first swings. A recorded run must note it (see README, "Jurtu TV").
      this.last = { x: 215, y: -362 }; this.add(this.last.x, this.last.y, {});
      while (this.last.x < 2600) this.next();
      freshLooks();
    },

    /* ---------- The way ahead ---------- */
    add(x, y, o) { this.rocks.push({ x, y, bx: x, by: y, ax: 0, ay: 0, per: 1, ph: 0, hot: false, used: 0, state: 0, vy: 0, wait: 0, n: this.n++, dip: 0, dipV: 0, tilt: 0, cr: 0, ...o }); },
    next() {
      const l = this.last, k = hard(l.x), k2 = harder(l.x), n = this.n;
      // The first few rocks are close and level. Later the gaps grow and the rocks go up and down more.
      const easy = n < 4 ? 0 : 1;
      const gap = ((easy ? GAP : 420) + GROW * k + easy * rand(-40, 40 + 35 * k)) * TUNE.gap;
      const x = l.x + gap, y = clamp(l.y + easy * rand(-1, 1) * (40 + 55 * k), -400, -300);
      const o = {}, m = x / M, plain = !l.special;
      // From 120 m some rocks float to and fro, from 240 m some are red hot and break sooner. Never two in a row before 400 m.
      if (plain || m > 400) {
        if (m > 120 && Math.random() < 0.22 + 0.2 * k + 0.16 * k2) { const up = Math.random() < 0.5; o.ax = up ? 0 : 46 + 26 * k + 20 * k2; o.ay = up ? 42 + 16 * k + 10 * k2 : 0; o.per = rand(2.6, 3.6) - 0.5 * k; o.ph = Math.random(); }
        else if (m > 240 && Math.random() < 0.22 + 0.2 * k + 0.16 * k2) o.hot = true;
      }
      this.add(x, o.ay ? clamp(y, -362, -338) : y, o);
      this.last = { x, y, special: !!(o.per || o.hot) };
    },

    /* ---------- Hooking on and letting go ---------- */
    // The rock the rope would go to right now: ahead of you, not too steep, not too far.
    pick() {
      // The first ropes are longer, down to the normal length at 200 m.
      const p = this.p, R = (REACH + 70 * (1 - clamp(p.x / M / 200, 0, 1))) * TUNE.reach; let best = null, low = 1e9;
      for (const r of this.rocks) {
        if (r.state > 1) continue;
        const dx = r.x - p.x, dy = p.y - r.y; if (dx > R || dx < -R) continue;
        // Below the ring always works. Level with it or a bit above only while it is still ahead: then you drop into the swing.
        if (dy < (dx > 50 ? -200 : 24)) continue;
        const d = Math.sqrt(dx * dx + dy * dy); if (d > R) continue;
        // A rock behind you is only the last way out.
        const s = Math.abs(dx - 170) + 0.35 * Math.abs(dy - 130) + (dx < -20 ? 400 - dx * 2 : 0);
        if (s < low) { low = s; best = r; }
      }
      return best;
    },
    hook(r) {
      const p = this.p, dx = p.x - r.x, dy = p.y - r.y, d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      const ux = dx / d, uy = dy / d, along = p.vx * uy - p.vy * ux;
      // Which way round: forward, unless you already are past the ring and going back.
      this.rope = { r, L: d, t: 0, dir: dx < 40 || along > 0 ? 1 : -1, ux, uy, loops: 0, want: 0 };
      this.state = 'rope'; r.state = 1; r.dipV += clamp(Math.sqrt(p.vx * p.vx + p.vy * p.vy) * 0.28, 60, 210); this.swings++;
      snd.hook(); onHook(this);
    },
    letGo() {
      const p = this.p, q = this.rope; if (!q) return;
      const r = q.r;
      const along = p.vx * q.uy - p.vy * q.ux, v = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      const good = this.golden(q) && along > 0 && v > 330;
      this.rope = null; this.state = 'air'; this.air = 0; this.slow = 1;
      if (good) { this.combo++; this.perfects++; } else this.combo = 0;
      const b = (good ? 1.1 : 1.02) + (TUNE.boost - 1) * (good ? 0.2 : 0.1), k = Math.min(TOP, v * b) / Math.max(1, v);
      p.vx *= k; p.vy *= k;
      this.why = along < 0 || q.ux > 0.95 ? 'late' : q.ux < 0.35 ? 'early' : 'hold';
      // The help for the first swings goes away once somebody has got the hang of it.
      if (good) this.golds++; if (this.golds > 2 || this.score > 150) { this.learned = true; this.teach = false; }
      // A rock you fly away from falls behind you. One you let go of too early, or so late that you go straight up beside it,
      // stays, so you can grab it again (its cracks stay too).
      if (p.x > r.x + 20 && p.vx > 170) { r.state = 2; r.wait = 0.16; } else r.state = 0;
      snd.fly(good ? this.combo : 0); onFly(this, good, r);
    },
    // Is the monkey on the gold line?
    golden(q) { const w = (TUNE.zone - 1) * 0.12; return q.uy > 0 && q.ux > ZONE[0] - w && q.ux < ZONE[1] + w; },

    press(down) {
      if (down === this.held) return;
      this.held = down;
      if (this.state === 'dead') { if (down && this.deadT > 0.45) this.finish(); return; }
      if (down && this.state === 'ledge') { this.state = 'air'; this.air = 0; this.p.vx = 330; this.p.vy = -400; snd.leap(); onLeap(this); return; }
      if (!down && this.state === 'rope') this.letGo();
    },
    key(e, down) { if (['Space', 'ArrowUp', 'KeyW', 'Enter', 'ArrowRight', 'KeyD'].includes(e.code) && !e.repeat) this.press(down); },
    stop() {},

    /* ---------- One small step in time ---------- */
    update(dt) {
      looks(this, dt);
      if (this.freeze > 0) { this.freeze -= dt; return; }
      dt *= this.slow * TUNE.speed;
      this.t += dt;
      for (const r of this.rocks) {
        if (r.state === 2) { r.wait -= dt; if (r.wait < 0) { r.vy += GRAV * 0.8 * dt; r.y += r.vy * dt; if (r.y > 60) { r.state = 3; plunge(r); } } continue; }
        if (r.state === 3) continue;
        // To and fro: a wave made of plain sums.
        if (r.per > 1) { const u = (this.t / r.per + r.ph) % 1, w = 4 * Math.abs(u - 0.5) - 1, s = w * (1.5 - 0.5 * w * w); r.x = r.bx + r.ax * s; r.y = r.by + r.ay * s; }
      }
      if (this.state === 'ledge') return;
      if (this.state === 'dead') { this.sink(dt); return; }
      this.step(dt);
      const p = this.p, m = Math.floor(Math.max(0, p.x) / M);
      if (m > this.score) { this.score = m; setScore(m); if (this.best && !this.passed && m > this.best) { this.passed = true; onBest(this); snd.best(); } }
      // Close to the lava and up again.
      if (p.y > -HALF - 26) this.low = true; else if (this.low && p.y < -HALF - 60) { this.low = false; snd.toes(); onToes(this); }
      while (this.last.x < p.x + 2600) this.next();
      if (this.rocks.length && this.rocks[0].x < p.x - 1400) this.rocks.shift();
      if (p.y > -HALF) this.die();
    },
    step(dt) {
      const p = this.p, g = GRAV / TUNE.float;
      if (this.state === 'air') {
        this.air += dt;
        p.vy += g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (this.held && this.air > 0.16) { const r = this.pick(); if (r) this.hook(r); }
        // Started with a quick tap? Then time slows down once, so there is time to read HOLD!
        this.slow = this.teach && !this.swings && !this.held && p.vy > -60 && this.pick() ? 0.22 : 1;
        return;
      }
      const q = this.rope, r = q.r;
      q.t += dt; r.used += dt;
      if (r.used > holds(r)) { r.state = 2; r.wait = 0; this.rope = null; this.state = 'air'; this.air = -0.25; this.combo = 0; this.slow = 1; this.why = 'broke'; snd.snap(); onSnap(this, r); return; }
      p.vy += g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      let dx = p.x - r.x, dy = p.y - r.y, d = Math.max(1, Math.sqrt(dx * dx + dy * dy)), ux = dx / d, uy = dy / d;
      let along = p.vx * uy - p.vy * ux, out = p.vx * ux + p.vy * uy;
      if (q.t < CATCH) {
        // Catching: turn the speed along the circle bit by bit. The rope takes up any slack.
        const k = Math.min(1, dt / (CATCH - q.t + dt)), v = Math.sqrt(along * along + out * out) * (1 - (1 - KEEP) * k);
        out *= 1 - k; along += (q.dir * v - along) * k; q.L = Math.max(SHORT * 0.6, d);
        // Mixing the two directions makes the speed shorter than v. Give that back, or hooking on feels like braking.
        if (q.dir * along > 0) { const n = v / Math.max(1, Math.sqrt(along * along + out * out)); along *= n; out *= n; }
      } else {
        const want = Math.max(SHORT, Math.min(q.want || (q.want = q.L * PULL), -LOW - r.y));
        let L = q.L; if (L > want) L = Math.max(want, L - REEL * dt); else if (L < want && q.L < SHORT) L = Math.min(want, L + REEL * dt);
        // Keep the speed (sqrt), and gain a little when the rope gets shorter, like a skater pulling in their arms.
        const s = along < 0 ? -1 : 1, v = Math.sqrt(along * along + out * out) * (1 + 0.5 * (q.L / L - 1));
        q.L = L; along = s * v; out = 0;
        p.x = r.x + ux * L; p.y = r.y + uy * L;
        // Push or brake towards the speed this swing should have at its lowest point.
        const low = Math.sqrt(v * v + 2 * g * Math.max(0, L - (p.y - r.y))), aim = cruise(p.x, this.combo) * (s < 0 ? 0.78 : 1);
        along += s * dt * (low < aim ? PUSH * (1 - low / aim) + 40 : -BRAKE * (low - aim));
        if (q.uy < 0 && uy < 0 && q.ux * ux < 0) { q.loops++; onLoop(this); }
      }
      q.ux = ux; q.uy = uy;
      p.vx = uy * along + ux * out; p.vy = -ux * along + uy * out;
      // The very first swings: time slows down on the gold line until you let go.
      this.slow = this.teach && this.golden(q) && along > 0 ? 0.14 : 1;
    },

    /* ---------- The end ---------- */
    die() {
      const p = this.p; this.state = 'dead'; this.deadT = 0; this.rope = null; this.slow = 1; this.freeze = 0.07;
      p.y = -HALF; snd.ouch(); onDeath(this);
      p.vx = clamp(p.vx * 0.25, 40, 150); p.vy = -560; this.bounced = false;
    },
    sink(dt) {
      const p = this.p; this.deadT += dt;
      if (!this.bounced) { p.vy += GRAV * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.y > 8 && p.vy > 0) { this.bounced = true; p.vy = 95; onSink(this); } } else { p.y += p.vy * dt; }
      if (this.deadT > 1.25) this.finish();
    },
    finish() {
      if (this.done === this.runs) return; this.done = this.runs;
      over(this.score, (this.score < 100 && TIPS[this.why]) || 'You swung ' + this.score + ' m over the lava.');
    },
  };

  /* ==========================================================================================================
     From here on everything is only for show. Nothing below changes the game.
     ========================================================================================================== */
  const LEDGE = { x: 0, y: -186 };

  /* ---------- The picture's size and the camera ---------- */
  // Wide on a computer or a phone on its side, tall on a phone held upright. lava: how high up the picture its surface is.
  const view = { W: 960, H: 540, z: 1, lava: 456, ax: 0.32, tall: false };
  let BIG = 1.24; // The monkey's size. Bigger on an upright phone, where everything else is small.
  function layout() {
    const r = innerWidth / Math.max(1, innerHeight);
    if (r < 0.95) { const H = Math.round(clamp(540 / r, 700, 1180)); Object.assign(view, { tall: true, W: 540, H, z: 0.72, lava: Math.round(H * 0.75), ax: 0.1 }); BIG = 1.5; }
    else { Object.assign(view, { tall: false, W: Math.round(clamp(540 * r, 760, 1260)), H: 540, z: 0.88, lava: 462, ax: 0.32 }); BIG = 1.24; }
  }

  // What is only for show, made new at every start.
  let S = null;
  function freshLooks() {
    const keep = S || {};
    S = {
      cx: 40, cvx: 0, cy: 0, z: 1, t: keep.t || 0, acc: 0, shake: 0, bits: [], pops: [], ripples: keep.ripples || [], trail: [], ghosts: [],
      rot: 0, spin: 0, leg: 0, legV: 0, sq: 0, sqV: 0, mood: 'calm', moodT: 0, blink: 2, throwT: 9, old: null, hot: 0, fire: 0, title: 1, zone: 0, zoneK: 1, zoneT: 9,
      embers: keep.embers || Array.from({ length: 46 }, () => ({ x: fizz(), y: fizz(), s: fizz(0.4, 1.4), p: fizz(TAU), r: fizz(0.9, 2.6) })),
      bubbles: [], scarf: Array.from({ length: 6 }, (_, i) => ({ x: -i * 7, y: LEDGE.y - 36, px: -i * 7, py: LEDGE.y - 36 })), shakeX: 0, shakeY: 0, blub: 1, hand: null, sunk: false,
    };
  }
  const say = (x, y, text, color, size = 26, hold = 0.75) => { for (const o of S.pops) if (o.t < 0.5 && Math.abs(o.y - y) < 34) y = o.y - 36; S.pops.push({ x, y, ox: x - game.p.x, oy: y - game.p.y, text, color, size, t: 0, hold }); if (S.pops.length > 5) S.pops.shift(); };
  const bit = (o) => { if (S.bits.length < 220) S.bits.push({ vx: 0, vy: 0, g: 900, life: 0.8, t: 0, r: 3, c: '#fff', ...o }); };
  const splash = (x, k) => {
    for (let i = 0; i < 26 * k; i++) { const a = fizz(-1.1, 1.1); bit({ x: x + a * 16, y: -4, vx: a * 190 * k, vy: -fizz(160, 560) * k, r: fizz(2.5, 7) * (0.6 + 0.4 * k), life: 1.3, lava: true, c: fizz() < 0.4 ? 'lava0' : 'lava1' }); }
    S.ripples.push({ x, t: 0, k });
  };
  const mood = (m, s) => { S.mood = m; S.moodT = s; };

  function onLeap(g) { S.spin = 5; S.sqV = 5; mood('happy', 0.7); for (let i = 0; i < 9; i++) bit({ x: g.p.x + fizz(-16, 16), y: LEDGE.y, vx: fizz(-90, 40), vy: -fizz(20, 110), r: fizz(2, 5), c: '#cbb7c6', g: 300, life: 0.5, puff: true }); }
  function onHook(g) { S.throwT = 0; S.sqV = -4; if (!S.turns) { S.spin = 0; S.rot = Math.atan2(Math.sin(S.rot), Math.cos(S.rot)); } const r = g.rope.r; for (let i = 0; i < 7; i++) bit({ x: r.x, y: r.y, vx: fizz(-150, 150), vy: fizz(-170, 60), r: fizz(1.2, 2.6), c: '#ffe9a6', life: 0.35, spark: true }); if (S.mood !== 'happy') mood('calm', 0); }
  function onFly(g, good, r) {
    const p = g.p; S.old = { r, t: 0, x: p.x, y: p.y, L: Math.sqrt((p.x - r.x) ** 2 + (p.y - r.y) ** 2) }; S.sqV = 7;
    S.turns = good && !calm() ? 1 : 0; S.spin = S.turns ? 17 : calm() ? 0 : p.vx * 0.0105;
    if (!good) { mood('calm', 0); return; }
    const n = g.combo; mood('happy', 0.9); S.fire = Math.min(1, 0.3 + n * 0.14); if (n > 1) S.shake = Math.min(6, 1.5 + n * 0.6);
    say(p.x - 34, p.y - 72, n > 1 ? 'PERFECT x' + n : 'PERFECT', '#ffd84a', Math.min(36, 24 + n * 2), 0.6);
    for (let i = 0; i < 12; i++) { const a = fizz(TAU); bit({ x: p.x, y: p.y, vx: Math.cos(a) * 190 - p.vx * 0.1, vy: Math.sin(a) * 190, r: fizz(1.5, 3.4), c: i % 2 ? '#ffd84a' : '#fff6d0', life: 0.45, g: 200, spark: true }); }
  }
  function onLoop(g) { say(g.p.x, g.p.y - 50, 'LOOP!', '#8ff0e0', 30); }
  function onToes(g) { say(g.p.x, g.p.y - 46, 'HOT FEET!', '#ff9a5a', 24); S.hot = 1.4; }
  function onSnap(g, r) { S.shake = 7; S.old = null; mood('scared', 2); say(g.p.x, g.p.y - 60, 'IT BROKE!', '#ffb39a', 24); crumble(r, 16); }
  function crumble(r, n) { for (let i = 0; i < n; i++) bit({ x: r.x + fizz(-46, 46), y: r.y - fizz(14, 64), vx: fizz(-70, 70), vy: fizz(-60, 60), r: fizz(2, 6.5), c: fizz() < 0.5 ? '#4b3a55' : '#2e2238', life: 1.2, rock: true }); }
  function plunge(r) { if (!S || Math.abs(r.x - S.cx) > 1500) return; splash(r.x, 0.85); snd.plop(0.6); if (Math.abs(r.x - game.p.x) < 500) S.shake = Math.max(S.shake, 2.5); }
  function onBest(g) { say(g.p.x + 20, g.p.y - 74, 'NEW BEST!', '#8ff0e0', 34, 1.1); for (let i = 0; i < 26; i++) bit({ x: g.p.x, y: g.p.y - 20, vx: fizz(-240, 300), vy: -fizz(40, 380), r: fizz(2.5, 4.5), c: ['#8ff0e0', '#ffd84a', '#ff8f7a', '#fff6d0'][i % 4], life: 1.1, g: 520, conf: true }); }
  function onDeath(g) { S.shake = 13; S.fire = 0; S.turns = 0; S.spin = calm() ? 0 : 13; mood('ouch', 9); splash(g.p.x, 1.25); }
  function onSink(g) { splash(g.p.x, 0.8); snd.plop(0.7); S.spin = 0; S.rot = 0; S.sunk = true; mood('ouch', 9); }

  // The camera: ahead of the monkey, and calm while it swings. It moves in every step, like the monkey. Once a frame is not
  // enough: Safari counts frames in whole milliseconds, and the picture then stands still in some and jumps in the next.
  function camera(g, d) {
    const p = g.p, q = g.rope, W = view.W / view.z, fast = clamp((Math.sqrt(p.vx * p.vx + p.vy * p.vy) - 500) / 700, 0, 1);
    const tz = g.state === 'ledge' ? 1 : 1 - 0.09 * fast - 0.1 * clamp((-p.y - 420) / 260, 0, 1); S.z += (tz - S.z) * (1 - Math.exp(-d * 2.2));
    let at = (q ? q.r.x * 0.5 + p.x * 0.5 : p.x) + W * (0.5 - view.ax) + (g.state === 'dead' ? 0 : view.tall ? 100 : 58);
    // Never let the monkey out of the picture on the left: at the start, on a phone, and most of all when it swings back.
    // The camera runs a little behind a fast monkey, so on a phone it may aim further ahead the faster it goes.
    at = Math.min(at, p.x + W * 0.5 - (g.state === 'ledge' ? 150 : view.tall ? 80 - clamp(p.vx * g.slow, 0, 900) * 0.17 : 70));
    if (p.vx < 60 && (q ? q.t > 0.3 : g.state === 'air')) at = Math.min(at, p.x + W * 0.5 - 150);
    const kk = g.state === 'ledge' ? 30 : 7.5; S.cvx += ((at - S.cx) * kk * kk - 2 * kk * S.cvx) * d; S.cx += S.cvx * d;
    const ty = Math.max(0, -p.y - (view.tall ? 640 : 430)) * 0.85; S.cy += (ty - S.cy) * (1 - Math.exp(-d * 5));
  }

  // Moves what is only for show, about once a frame.
  function looks(g, dt) {
    camera(g, dt); S.acc += dt; if (S.acc < 1 / 90) return; const d = Math.min(S.acc, 0.05); S.acc = 0; S.t += d;
    const p = g.p, v = Math.sqrt(p.vx * p.vx + p.vy * p.vy), q = g.rope, slow = g.slow < 1 ? 0.35 : 1, e = d * slow, W = view.W / view.z; S.px = p.x; S.py = p.y;
    S.shake = Math.max(0, S.shake - d * 26); const sh = calm() ? 0 : S.shake; S.shakeX = fizz(-sh, sh); S.shakeY = fizz(-sh, sh);
    if (g.state !== 'ledge') S.title = Math.max(0, S.title - d * 3.2);
    // The monkey's body.
    S.throwT += e; S.moodT -= d; if (S.moodT < 0 && S.mood !== 'calm') S.mood = 'calm'; S.blink -= d; if (S.blink < -0.12) S.blink = fizz(1.4, 4);
    S.fire = Math.max(0, S.fire - d * (g.combo ? 0.12 : 1.1)); S.hot = Math.max(0, S.hot - d);
    if (q && S.turns) { S.rot += S.spin * e; if (S.rot > TAU * 0.96) { S.turns = 0; S.spin = 0; S.rot -= TAU; } }
    else if (q) {
      const want = Math.atan2(q.r.x - p.x, p.y - q.r.y); let df = want - S.rot; df = Math.atan2(Math.sin(df), Math.cos(df)); S.rot += df * (1 - Math.exp(-e * 17));
      const swing = (p.vx * q.uy - p.vy * q.ux) / Math.max(80, q.L); S.legV += ((-swing * 0.16 - S.leg) * 120 - S.legV * 11) * e;
    } else if (g.state === 'air') {
      if (S.turns) { S.rot += S.spin * e; if (S.rot > TAU * 0.96) { S.turns = 0; S.spin = 1.5; S.rot -= TAU; } }
      else { S.spin *= Math.exp(-e * 2.6); S.rot += S.spin * e; const lean = clamp(p.vy * 0.0007 + 0.15, -0.35, 0.75); S.rot += (lean - S.rot) * (1 - Math.exp(-e * 3.5)); }
      S.legV += ((clamp(p.vy * 0.0009, -0.7, 0.5) - S.leg) * 90 - S.legV * 9) * e;
      if (p.vy > 330 && p.y > -230 && g.state === 'air' && S.mood === 'calm') mood('scared', 0.4);
    } else if (g.state === 'dead' && !S.sunk) S.rot += S.spin * d;
    S.leg += S.legV * e; S.sqV += (-S.sq * 260 - S.sqV * 14) * d; S.sq += S.sqV * d;
    // The scarf hangs from the neck and trails behind.
    const s0 = S.scarf[0], ca = Math.cos(S.rot), sa = Math.sin(S.rot), nx = p.x + 9 * BIG * sa - 5 * ca, ny = p.y - 9 * BIG * ca - 5 * sa; s0.x = nx; s0.y = ny;
    for (let i = 1; i < S.scarf.length; i++) { const c = S.scarf[i], vx = (c.x - c.px) * 0.9, vy = (c.y - c.py) * 0.9; c.px = c.x; c.py = c.y; c.x += vx - (g.state === 'ledge' ? 0.5 : 0) + Math.sin(S.t * 9 + i) * 0.35; c.y += vy + 0.42; const b = S.scarf[i - 1]; let dx = c.x - b.x, dy = c.y - b.y; const l = Math.hypot(dx, dy) || 1; if (l > 8.5) { c.x = b.x + dx / l * 8.5; c.y = b.y + dy / l * 8.5; } }
    // The trail.
    if (g.state === 'air' || g.state === 'rope') { S.trail.push({ x: p.x, y: p.y, v }); if (S.trail.length > 20) S.trail.shift(); } else if (S.trail.length) S.trail.shift();
    if (S.fire > 0.2 && g.state !== 'dead' && fizz() < S.fire) bit({ x: p.x + fizz(-8, 8), y: p.y + fizz(-10, 10), vx: -p.vx * 0.12, vy: fizz(-60, 10), r: fizz(2, 5), c: fizz() < 0.5 ? '#ffd84a' : '#ff8a3a', life: 0.42, g: -120, puff: true });
    if (g.state === 'dead' && !S.sunk) for (let i = 0; i < 2; i++) bit({ x: p.x + fizz(-6, 6), y: p.y + 12, vx: fizz(-30, 30), vy: fizz(20, 80), r: fizz(3, 8), c: fizz() < 0.35 ? '#ffb02e' : '#6d5a66', life: 0.6, g: -160, puff: true });
    if (S.hot > 0 && fizz() < 0.5) bit({ x: p.x, y: p.y + 20, vx: fizz(-20, 20), vy: -20, r: fizz(2, 4.5), c: '#cbbcc6', life: 0.5, g: -120, puff: true });
    // Rocks: they dip when you hang on, crack, shake and spill gravel.
    for (const r of g.rocks) {
      if (Math.abs(r.x - S.cx) > 1100) continue;
      r.dipV += (-r.dip * 130 - r.dipV * 7) * d; r.dip += r.dipV * d; const pull = q && q.r === r ? clamp(q.ux * 0.14, -0.14, 0.14) : 0; r.tilt += (pull - r.tilt) * (1 - Math.exp(-d * 6));
      if (r.state === 1) { const k = r.used / holds(r), step = Math.floor(k * 6); if (step > r.cr) { r.cr = step; snd.crack(k); crumble(r, 2 + step); r.dipV += 26; } }
      if (r.state === 2) r.tilt += d * 1.2;
    }
    if (S.old) { S.old.t += d; if (S.old.t > 0.45) S.old = null; }
    for (const b of S.bits) { b.t += d; b.vy += b.g * d; b.x += b.vx * d; b.y += b.vy * d; if (b.lava || b.rock) { if (b.y > 2 && b.vy > 0) b.t = b.life; } }
    S.bits = S.bits.filter((b) => b.t < b.life);
    for (const o of S.pops) { o.t += d; o.oy -= d * 24; o.x = p.x + o.ox; o.y = p.y + o.oy; } S.pops = S.pops.filter((o) => o.t < o.hold + 0.25);
    for (const w of S.ripples) w.t += d; S.ripples = S.ripples.filter((w) => w.t < 1.6);
    for (const b of S.bubbles) b.t += d; S.bubbles = S.bubbles.filter((b) => b.t < b.life);
    if (S.bubbles.length < 9 && fizz() < d * 7) S.bubbles.push({ x: S.cx + fizz(-0.6, 0.7) * W, t: 0, life: fizz(0.7, 1.5), r: fizz(5, 14) });
    // Nothing hums or bubbles on under the end card.
    if (g.done !== g.runs) { S.blub -= d; if (S.blub < 0) { S.blub = fizz(0.35, 1.5); snd.blub(); } snd.air(g.state === 'rope' || g.state === 'air' ? v : 0, clamp(1 + p.y / 260, 0, 1)); }
    // The next place.
    const z = Math.floor(g.score / PLACE); if (z !== S.zone && g.state !== 'ledge') { S.from = S.zone; S.zone = z; S.zoneK = 0; S.zoneT = 0; snd.place(); } S.zoneK = Math.min(1, S.zoneK + d / 2.2); S.zoneT += d; palette();
  }

  /* ---------- Colours ----------
     Five places, PLACE metres each, then round again. The colours of one flow into the next. */
  const PLACE = 150;
  const KEYS = ['sky0', 'sky1', 'sky2', 'sky3', 'sun', 'far', 'mid', 'near', 'lit', 'haze', 'lava0', 'lava1', 'lava2', 'lava3', 'glow'];
  const PLACES = [
    { name: 'SUNSET', c: ['#2b1145', '#7d1f55', '#e4573f', '#ffc06f', '#ffeebc', '#96365a', '#642349', '#3b163f', '#d9603f', '#ff8a4c', '#fff6c4', '#ffb52e', '#f4551b', '#7d1220', '#ff8a2e'], stars: 0.15 },
    { name: 'NIGHT', c: ['#070c2b', '#161f57', '#473383', '#c4587a', '#f3efff', '#373171', '#251f54', '#141234', '#a8436a', '#e0566a', '#fff0b8', '#ff9d2a', '#ea3f1f', '#5d0c22', '#ff6a3a'], stars: 1 },
    { name: 'ASH STORM', c: ['#2c2320', '#6d5140', '#bd8d59', '#f3d592', '#fff4cf', '#917053', '#624739', '#372720', '#cf7a3c', '#e9a55c', '#ffe9a4', '#ff8b1f', '#dc3a12', '#5e0d0f', '#ff8f3a'], stars: 0 },
    { name: 'BLUE HOUR', c: ['#040818', '#0b1c42', '#184a7d', '#58b2c0', '#e0fcff', '#1d3e68', '#13294c', '#0a162f', '#2ab4d8', '#46c8e6', '#fff6c4', '#ffb52e', '#f4551b', '#5d0c22', '#ff8a2e'], stars: 1 },
    { name: 'DAWN', c: ['#39508f', '#9670b4', '#f69c9d', '#ffe6ba', '#fffceb', '#ad75a2', '#79497f', '#462a5b', '#ff9f74', '#ffb4a0', '#fff6cf', '#ff9a70', '#f03b69', '#74114a', '#ff7f7a'], stars: 0.1 },
  ];
  const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  for (const pl of PLACES) pl.v = pl.c.map(rgb);
  const P = {}, A = {}; // P.sky0 = 'rgb(...)', A.glow(0.5) = 'rgba(...)'.
  function palette() {
    const n = PLACES.length, b = PLACES[S.zone % n], a = PLACES[(S.from || 0) % n], k = S.zoneK < 1 ? S.zoneK * S.zoneK * (3 - 2 * S.zoneK) : 1;
    if (P.k === k && P.b === b) return; P.k = k; P.b = b;
    KEYS.forEach((key, i) => { const v = [0, 1, 2].map((j) => Math.round(lerp(a.v[i][j], b.v[i][j], k))); P[key] = 'rgb(' + v + ')'; A[key] = (o) => 'rgba(' + v + ',' + o + ')'; });
    P.stars = lerp(a.stars, b.stars, k);
  }

  /* ---------- Drawing ---------- */
  const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  // A soft round glow, painted once.
  const glow = (name, c) => cached('ls-glow-' + name, 128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(' + c + ',1)'); r.addColorStop(0.35, 'rgba(' + c + ',.42)'); r.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  const shine = (name, c, x, y, r, a) => { ctx.globalAlpha = a; ctx.drawImage(glow(name, c), x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; };

  // A colour that changes from top to bottom over the full width costs a lot on a computer without a graphics chip. So it is
  // painted 1 pixel wide, exactly as high as it is shown, and stretched sideways.
  const strips = {};
  function strip(name, h, stops) {
    const c = strips[name] || (strips[name] = document.createElement('canvas')), px = Math.max(1, Math.round(h * ctx.getTransform().d)), key = px + stops.join('|'); if (c.key === key) return c;
    c.key = key; c.width = 1; c.height = px; const g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 0, px); for (const [at, col] of stops) l.addColorStop(at, col); g.fillStyle = l; g.fillRect(0, 0, 1, px); return c;
  }
  const wide = (c, y, h) => { ctx.imageSmoothingEnabled = false; ctx.drawImage(c, 0, y, view.W, h); ctx.imageSmoothingEnabled = true; };
  function sky() {
    const { W, H, lava } = view; ctx.fillStyle = P.sky3; ctx.fillRect(0, lava - 1, W, H - lava + 1); wide(strip('sky', lava, [[0, P.sky0], [0.4, P.sky1], [0.78, P.sky2], [1, P.sky3]]), 0, lava);
    if (P.stars > 0.05) { ctx.fillStyle = '#fff'; for (let i = 0; i < 70; i++) { const x = (hash(i, 1) * (W + 200) - S.cx * 0.012) % (W + 20), y = hash(i, 2) * lava * 0.62, s = 1 + hash(i, 3) * 1.4; ctx.globalAlpha = P.stars * (0.35 + 0.5 * hash(i, 4)) * (0.75 + 0.25 * Math.sin(S.t * 2 + i)); ctx.fillRect(x < 0 ? x + W + 20 : x, y, s, s); } ctx.globalAlpha = 1; }
    // The sun, or the moon.
    const sx = W * 0.7 - ((S.cx * 0.01) % (W * 1.5)), x = sx < -160 ? sx + W * 1.5 : sx, y = lava - 210, r = 54;
    ctx.fillStyle = A.sun(0.1); for (const k of [2.5, 1.75, 1.3]) { ctx.beginPath(); ctx.arc(x, y, r * k, 0, TAU); ctx.fill(); }
    ctx.fillStyle = P.sun; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  // A big volcano far away, with a glowing top, lava running down and smoke.
  function volcano() {
    const { W, lava } = view, span = W + 900, base = lava - 26, off = (S.cx * 0.045) % span;
    let x = W * 0.36 - off; if (x < -420) x += span;
    const w = 330, h = view.tall ? 290 : 232, top = base - h;
    // Smoke.
    for (let i = 0; i < 9; i++) { const k = ((S.t * 0.035 + i / 9) % 1), r = 20 + k * 74; ctx.globalAlpha = 0.5 * (1 - k) * Math.min(1, k * 7); ctx.fillStyle = i % 2 ? P.far : P.sky1; ctx.beginPath(); ctx.arc(x + 10 + k * k * 190 + Math.sin(i * 2.4 + S.t * 0.3) * 9, top - k * 190, r, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1;
    shine('lava', '255,150,60', x, top, 120, 0.5 + 0.08 * Math.sin(S.t * 3));
    const L = [[x - w, base], [x - w * 0.62, base - h * 0.28], [x - w * 0.36, base - h * 0.62], [x - 44, top + 3], [x - 24, top + 9], [x, top + 5], [x + 26, top + 11], [x + 42, top + 2], [x + w * 0.33, base - h * 0.6], [x + w * 0.66, base - h * 0.24], [x + w, base]];
    const g = ctx.createLinearGradient(0, top, 0, base); g.addColorStop(0, P.mid); g.addColorStop(1, P.far); ctx.fillStyle = g; poly(ctx, L); ctx.fill();
    ctx.fillStyle = A.haze(0.22); poly(ctx, [[x + 42, top + 2], [x + w * 0.33, base - h * 0.6], [x + w * 0.66, base - h * 0.24], [x + w, base], [x + w * 0.3, base], [x + 40, base - h * 0.5], [x + 14, top + 9]]); ctx.fill();
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const [pts, lw] of [[[[-22, 10], [-30, 46], [-14, 82], [-34, 128], [-22, 172]], 6], [[[8, 8], [16, 40], [4, 70], [22, 104]], 4.5], [[[30, 12], [54, 56], [50, 92]], 3.5]]) {
      ctx.beginPath(); pts.forEach(([a, b], i) => (i ? ctx.lineTo(x + a, top + b) : ctx.moveTo(x + a, top + b))); ctx.strokeStyle = P.lava2; ctx.lineWidth = lw; ctx.stroke(); ctx.strokeStyle = P.lava1; ctx.lineWidth = lw * 0.45; ctx.stroke();
    }
    ctx.fillStyle = P.lava1; ctx.beginPath(); ctx.ellipse(x, top + 5, 38, 4.5, 0, 0, TAU); ctx.fill();
  }
  // Rows of mountains and basalt columns. par: how fast they pass, w: how wide each is.
  function peaks(par, w, low, high, color, seed, base) {
    const { W } = view, off = S.cx * par, a = Math.floor(off / w) - 1, b = Math.ceil((off + W) / w) + 1;
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-60, base + 4);
    for (let i = a; i <= b; i++) { const x = i * w - off, h = low + (high - low) * hash(i, seed); ctx.lineTo(x, base - h * 0.42); ctx.lineTo(x + w * (0.3 + 0.2 * hash(i, seed + 1)), base - h); ctx.lineTo(x + w * 0.62, base - h * 0.66); } ctx.lineTo(W + 60, base + 4); ctx.fill();
  }
  function columns(par, w, low, high, seed, base, col, lit, side) {
    const { W } = view, off = S.cx * par, a = Math.floor(off / w) - 1, b = Math.ceil((off + W) / w) + 1;
    const hs = []; for (let i = a; i <= b; i++) { const big = hash(Math.floor(i / 7), seed), h = big < 0.34 ? 0 : low + (high - low) * (big - 0.34) / 0.66 * (1 - Math.abs((i % 7 + 7) % 7 - 3) * 0.17) * (0.72 + 0.5 * hash(i, seed + 1)); hs.push([i * w - off, h]); }
    ctx.fillStyle = col; ctx.beginPath(); for (const [x, h] of hs) if (h > 6) ctx.rect(x, base - h, w + 0.8, h + 6); ctx.fill();
    ctx.fillStyle = side; ctx.beginPath(); for (const [x, h] of hs) if (h > 6) ctx.rect(x + w * 0.66, base - h + 2, w * 0.36, h + 4); ctx.fill();
    // Tops, lit by the sky.
    ctx.fillStyle = lit; ctx.beginPath(); for (const [x, h] of hs) if (h > 6) { const y = base - h, t = w * 0.13; ctx.moveTo(x, y); ctx.lineTo(x + w * 0.26, y - t); ctx.lineTo(x + w * 0.74, y - t); ctx.lineTo(x + w, y); ctx.lineTo(x + w * 0.66, y + t); ctx.lineTo(x + w * 0.1, y + t); ctx.closePath(); } ctx.fill();
  }
  const haze = (y, h, a) => wide(strip('haze' + h, h, [[0, A.haze(0)], [1, A.haze(a)]]), y - h, h);

  /* ---------- Rocks ---------- */
  const DARK = '#1f1228';
  const mix = (a, b, k) => 'rgb(' + a.map((v, i) => Math.round(clamp(lerp(v, b[i], k), 0, 255))) + ')';
  // A rock is a ring of points. Every edge makes a flat face to the middle: bright on top, dark at the side, warm from below.
  const ROCK_W = 170, ROCK_H = 150;
  function rock(kind, hot) {
    return cached('ls-rock-' + kind + (hot ? 'h' : ''), ROCK_W, ROCK_H, (g) => {
      g.translate(ROCK_W / 2, 58); g.lineJoin = g.lineCap = 'round';
      const base = [[-61, 0], [-55, -19], [-38, -27], [-17, -34], [6, -31], [27, -36], [48, -24], [61, -8], [57, 9], [40, 17], [31, 31], [14, 35], [3, 44], [-13, 38], [-25, 26], [-43, 22], [-52, 10]];
      const j = (i, k) => hash(i, kind * 9 + k) - 0.5, pts = base.map(([x, y], i) => [x * (1 + 0.16 * j(i, 0)), y * (1 + 0.24 * j(i, 1))]), n = pts.length, inner = pts.map(([x, y], i) => [x * (0.52 + 0.16 * j(i, 2)) + 5 * j(i, 3), y * (0.42 + 0.2 * j(i, 4)) - 5]);
      poly(g, pts); g.lineWidth = 7; g.strokeStyle = DARK; g.stroke(); g.fillStyle = DARK; g.fill();
      const body = hot ? [98, 44, 46] : [92, 74, 100], top = hot ? [205, 108, 84] : [186, 164, 190], warm = [255, 122, 48];
      // A flat face is lit by where it looks: up to the sky, down to the lava.
      const face = (a, ny, i, k) => { const up = Math.max(0, -ny), dn = Math.max(0, ny), t = 0.84 + 0.32 * hash(i, kind + k); let c = body.map((v) => v * t * (1 - 0.4 * dn)); c = c.map((v, q) => lerp(v, top[q], up * 0.78)); c = c.map((v, q) => lerp(v, warm[q], dn * (hot ? 0.44 : 0.22))); poly(g, a); g.fillStyle = g.strokeStyle = mix(c, c, 0); g.fill(); g.lineWidth = 1; g.stroke(); };
      pts.forEach((a, i) => { const e = (i + 1) % n, b = pts[e], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ny = -(b[0] - a[0]) / l; if (i % 2) { face([a, b, inner[i]], ny, i, 40); face([b, inner[i], inner[e]], ny * 0.6, i, 50); } else { face([a, b, inner[e]], ny, i, 40); face([a, inner[i], inner[e]], ny * 0.6, i, 50); } });
      const m = [1, -6]; inner.forEach((a, i) => { const e = (i + 1) % n; if (i % 2 === 0) face([a, inner[e], inner[(i + 2) % n], m], a[1] < -8 ? -0.24 : 0.12, i, 60); });
      // Warm light along the underside, a bright line along the top.
      g.lineWidth = 2.6; g.strokeStyle = hot ? '#ffb04a' : 'rgba(255,150,76,.85)'; g.beginPath(); pts.slice(8).forEach(([x, y], i) => (i ? g.lineTo(x * 0.96, y * 0.96 - 1) : g.moveTo(x * 0.96, y * 0.96 - 1))); g.stroke();
      g.lineWidth = 2.4; g.strokeStyle = hot ? '#ffd2a0' : '#e6d3ec'; g.beginPath(); pts.slice(1, 8).forEach(([x, y], i) => (i ? g.lineTo(x * 0.97, y + 1.5) : g.moveTo(x * 0.97, y + 1.5))); g.stroke();
      if (hot) for (const [lw, c] of [[5, '#ff5a1e'], [2, '#ffe08a']]) { g.lineWidth = lw; g.strokeStyle = c; g.beginPath(); g.moveTo(-44, -6); g.lineTo(-26, 2); g.lineTo(-18, -12); g.lineTo(-2, -2); g.lineTo(8, 18); g.moveTo(-2, -2); g.lineTo(18, -10); g.lineTo(34, 2); g.lineTo(48, -4); g.moveTo(-26, 2); g.lineTo(-22, 18); g.stroke(); }
    });
  }
  // The iron ring under a rock. Its middle is the point the rope is tied to.
  const ring = (hot) => cached('ls-ring' + (hot ? 'h' : ''), 60, 60, (g) => {
    g.translate(30, 30); g.lineCap = 'round';
    g.fillStyle = DARK; g.beginPath(); g.rect(-8.5, -25, 17, 15); g.fill(); g.fillStyle = hot ? '#8f3a2c' : '#6f6480'; g.beginPath(); g.rect(-5.5, -22, 11, 10); g.fill();
    g.strokeStyle = DARK; g.lineWidth = 10; g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.stroke();
    g.strokeStyle = hot ? '#ff8b3d' : '#e9e2f0'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.stroke();
    g.strokeStyle = hot ? '#ffe3a1' : '#ffffff'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 12, 3.5, 5.4); g.stroke();
    g.strokeStyle = hot ? '#b83c1c' : '#a194b3'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 10, 0.4, 2.4); g.stroke();
  });
  const CRACKS = [[[0, -28], [-6, -14], [4, -3], [-4, 12], [5, 30]], [[4, -3], [20, -8], [30, 3], [44, 1]], [[-4, 12], [-20, 6], [-32, 12], [-44, 4]], [[-6, -14], [-22, -16], [-34, -8]], [[20, -8], [26, -22]]];
  function drawRock(g, r, aim) {
    const y = r.y + r.dip * 0.5, k = r.state === 1 || r.used > 0 ? clamp(r.used / holds(r), 0, 1) : 0, sh = r.state === 1 && k > 0.55 && !calm() ? (k - 0.55) * 7 : 0;
    ctx.save(); ctx.translate(r.x + fizz(-sh, sh), y + fizz(-sh, sh)); ctx.rotate(r.tilt);
    if (r.hot) shine('lava', '255,150,60', 0, -44, 104 + 5 * Math.sin(S.t * 7 + r.n), 0.45);
    // A moving rock shows which way it goes.
    ctx.drawImage(rock(r.n % 5, r.hot), -ROCK_W / 2, -58 - 60, ROCK_W, ROCK_H);
    if (r.per > 1) { ctx.fillStyle = '#8ff0e0'; ctx.strokeStyle = DARK; ctx.lineWidth = 4; ctx.lineJoin = 'round'; for (const s of [-1, 1]) { ctx.save(); ctx.translate(0, -66); if (r.ay) ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.moveTo(s * 24, 0); ctx.lineTo(s * 11, -9); ctx.lineTo(s * 11, 9); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore(); } }
    if (k > 0.4) { ctx.globalCompositeOperation = 'lighter'; shine('heat', '255,96,30', 0, -60, 84, Math.min(1, (k - 0.4) * 1.3 * (0.8 + 0.2 * Math.sin(S.t * 26)))); ctx.globalCompositeOperation = 'source-over'; }
    if (k > 0.12) { ctx.save(); ctx.translate(0, -60); ctx.lineCap = ctx.lineJoin = 'round'; for (const [w, c] of [[5.5, r.hot ? '#ff7a1f' : P.lava2], [2.4, '#fff']]) { ctx.lineWidth = w * (0.8 + 0.9 * k); ctx.strokeStyle = c; ctx.beginPath(); CRACKS.forEach((c2, i) => { const kk = clamp(k * 6 - i, 0, 1); if (kk <= 0) return; const n = c2.length - 1, upto = kk * n; ctx.moveTo(...c2[0]); for (let j = 1; j <= n; j++) { const f = clamp(upto - (j - 1), 0, 1); if (f <= 0) break; ctx.lineTo(lerp(c2[j - 1][0], c2[j][0], f), lerp(c2[j - 1][1], c2[j][1], f)); } }); ctx.stroke(); } ctx.restore(); }
    if (aim) shine('aim', '255,226,120', 0, 0, 46 + 4 * Math.sin(S.t * 12), 0.85);
    ctx.drawImage(ring(r.hot), -30, -30, 60, 60);
    if (aim) { ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(0, 0, 21 + 2 * Math.sin(S.t * 12), 0, TAU); ctx.stroke(); }
    ctx.restore();
  }
  // Where the monkey stands at the start: a stack of basalt columns.
  function ledge() {
    if (S.cx > 1500) return;
    const y = LEDGE.y, cols = [[-150, 58, 30], [-108, 26, 34], [-70, 12, 36], [-32, 0, 38], [8, 0, 34], [44, 34, 28]];
    const g = ctx.createLinearGradient(0, y, 0, 0); g.addColorStop(0, '#5b4668'); g.addColorStop(0.55, '#3e2a4b'); g.addColorStop(1, P.lava2);
    ctx.lineJoin = 'round'; for (const [x, dy, w] of cols) { const t = y + dy, h = w * 0.16; ctx.strokeStyle = DARK; ctx.lineWidth = 5; ctx.strokeRect(x, t, w, -t + 30); ctx.fillStyle = g; ctx.fillRect(x, t, w, -t + 30); ctx.fillStyle = 'rgba(20,8,30,.36)'; ctx.fillRect(x + w * 0.64, t, w * 0.36, -t + 30); ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fillRect(x + w * 0.1, t, w * 0.12, -t + 30); ctx.fillStyle = '#c6aed0'; poly(ctx, [[x, t], [x + w * 0.24, t - h], [x + w * 0.76, t - h], [x + w, t], [x + w * 0.68, t + h], [x + w * 0.1, t + h]]); ctx.fill(); }
  }

  /* ---------- The monkey ---------- */
  const FUR = '#f7ecd9', FUR2 = '#d9c2a6', FACE = '#f58d7b', TEAL = '#16b8a6', TEAL2 = '#0c7f7c';
  // Bones: every limb is drawn twice, dark and wide first, so all parts share one outline.
  const limb = (pts, w, c, o = 4.5) => { for (const [lw, col] of [[w + o, DARK], [w, c]]) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(...pts[0]); if (pts.length === 3) ctx.quadraticCurveTo(...pts[1], ...pts[2]); else ctx.lineTo(...pts[1]); ctx.stroke(); } };
  const dot = (x, y, r, c, ry = r) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, r, ry, 0, 0, TAU); ctx.fill(); };
  function monkey(g) {
    const p = g.p, q = g.rope, dead = g.state === 'dead', flip = g.state === 'air' && S.turns, sq = calm() ? 0 : clamp(S.sq * 0.35, -0.22, 0.22);
    // The scarf is behind everything and lives in the world, not in the body.
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.save(); ctx.translate(p.x - (S.px ?? p.x), p.y - (S.py ?? p.y));
    for (const [w, c] of [[12.5, DARK], [7.5, TEAL]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); S.scarf.forEach((s, i) => (i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y))); ctx.stroke(); }
    ctx.restore(); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(S.rot); ctx.scale(BIG * (1 - sq), BIG * (1 + sq));
    const L = S.leg, tuck = flip ? 1 : 0, wave = S.mood === 'scared' ? Math.sin(S.t * 30) : 0, stand = g.state === 'ledge';
    const breathe = stand ? Math.sin(S.t * 3) * 0.8 : 0;
    // Tail.
    limb([[-5, 13], [-20 + L * 14, 20], [-26 + L * 26, 6 - tuck * 6]], 4.5, FUR2);
    // Legs: they swing behind the body.
    const leg = (x, k) => { if (stand) return [[x, 11], [x + 1, 17], [x + 1, 23]]; const a = L * k + (k > 1 ? 0.12 : -0.1), kx = Math.sin(a) * 11, ky = Math.cos(a) * 11; return tuck ? [[x, 10], [x + 13, 11], [x + 6, 19]] : [[x, 10], [x + kx, 10 + ky], [x + kx * 1.9 - 3, 10 + ky * 1.85 + wave * k * 2]]; };
    const l1 = leg(-5, 1.35), l2 = leg(4, 1); limb(l1, 6.5, FUR2); limb([l1[2], [l1[2][0] + 5, l1[2][1] + 0.5]], 6.5, FACE);
    // The arm behind.
    if (stand) limb([[-8, -4], [-13, 4 + breathe], [-10, 11]], 5.5, FUR2); else if (q) limb([[-7, -5], [-15 - L * 8, 2], [-19 - L * 16, -6]], 5.5, FUR2); else limb([[-7, -5], [-17, -8 + wave * 5], tuck ? [-2, 14] : [-23, -17 + wave * 9]], 5.5, FUR2);
    // Body.
    dot(0, 3 + breathe * 0.4, 14.2, DARK, 16.2); dot(0, 3 + breathe * 0.4, 12, FUR, 14); dot(2.5, 6, 7.5, '#fff8ec', 9);
    limb(l2, 6.5, FUR); limb([l2[2], [l2[2][0] + 5.5, l2[2][1] + 0.5]], 6.5, FACE);
    // The arm up the rope goes behind the head, so the face stays free.
    if (q) { const a = Math.atan2(q.r.x - p.x, p.y - q.r.y) - S.rot, r = 40, x = Math.sin(a) * r, y = -Math.cos(a) * r; limb([[7, -5], [15, -20], [x, y]], 5.8, FUR); dot(x, y, 5.4, DARK); dot(x, y, 3.4, FACE); }
    // Head: a fluffy ball with ears and a red face.
    const look = q ? 0.1 : clamp(p.vx * 0.0003, 0, 0.2), hx = 2, hy = -17 + breathe;
    dot(hx - 14, hy + 1, 6.3, DARK); dot(hx + 13, hy + 1, 6.3, DARK); dot(hx - 14, hy + 1, 4, FACE); dot(hx + 13, hy + 1, 4, FACE);
    ctx.fillStyle = DARK; ctx.beginPath(); for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + i / 9 * TAU; ctx.moveTo(hx, hy); ctx.arc(hx + Math.cos(a) * 9.4, hy + Math.sin(a) * 8.2, 7.4, 0, TAU); } ctx.fill();
    ctx.fillStyle = FUR; ctx.beginPath(); for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + i / 9 * TAU; ctx.moveTo(hx, hy); ctx.arc(hx + Math.cos(a) * 9.2, hy + Math.sin(a) * 8, 5.4, 0, TAU); } ctx.fill(); dot(hx, hy, 10, FUR);
    // Face.
    const fx = hx + 2.4 + look * 6, m = S.mood, shut = S.blink < 0 && m === 'calm';
    ctx.fillStyle = FACE; ctx.beginPath(); ctx.ellipse(fx - 4, hy - 1.5, 5.6, 6, 0, 0, TAU); ctx.ellipse(fx + 4, hy - 1.5, 5.6, 6, 0, 0, TAU); ctx.ellipse(fx, hy + 4.5, 7.4, 5.6, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = DARK; ctx.lineWidth = 1.8;
    if (m === 'ouch') { for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(fx + s * 4 - 2.4, hy - 4); ctx.lineTo(fx + s * 4 + 2.4, hy); ctx.moveTo(fx + s * 4 + 2.4, hy - 4); ctx.lineTo(fx + s * 4 - 2.4, hy); ctx.stroke(); } dot(fx, hy + 6, 3.4, DARK, 3.8); }
    else if (m === 'happy') { for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(fx + s * 4, hy - 1, 2.6, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke(); } ctx.beginPath(); ctx.arc(fx, hy + 3.4, 4.6, 0, Math.PI); ctx.closePath(); ctx.fill(); }
    else {
      const big = m === 'scared' ? 1.25 : 1; for (const s of [-1, 1]) { if (shut) { ctx.beginPath(); ctx.moveTo(fx + s * 4 - 2.4, hy - 1.5); ctx.lineTo(fx + s * 4 + 2.4, hy - 1.5); ctx.stroke(); } else { dot(fx + s * 4, hy - 2, 3.3 * big, '#fff', 3.8 * big); dot(fx + s * 4 + (big > 1 ? 0 : 1), hy - 1.6 + (big > 1 ? 1 : 0), big > 1 ? 1.5 : 2.1, DARK); } }
      if (big > 1) dot(fx, hy + 6, 2.8, DARK, 3.4); else { ctx.beginPath(); ctx.arc(fx, hy + 3.2, 3.2, 0.25, Math.PI - 0.25); ctx.stroke(); }
    }
    // The knot of the scarf.
    limb([[-7, -5.5], [1, -3], [9, -6]], 5.5, TEAL, 4); limb([[-6, -6], [-7, -4]], 6, TEAL2, 3);
    // The arm in front, waving.
    if (q) { ctx.restore(); return; }
    if (stand) { limb([[8, -4], [17, -9], [19, -22 + Math.sin(S.t * 5) * 1.5]], 5.8, FUR); dot(19, -23 + Math.sin(S.t * 5) * 1.5, 5.2, DARK); dot(19, -23 + Math.sin(S.t * 5) * 1.5, 3.2, FACE); }
    else { const e = tuck ? [12, 12] : [22, -20 - wave * 9]; limb([[8, -5], [18, -6 - wave * 4], e], 5.8, FUR); dot(e[0], e[1], 5.2, DARK); dot(e[0], e[1], 3.2, FACE); }
    ctx.restore();
  }

  /* ---------- Rope and gold line ---------- */
  function ropeLine(x0, y0, x1, y1, wob, a = 1) {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.globalAlpha = a;
    const path = () => { ctx.beginPath(); ctx.moveTo(x0, y0); if (wob > 0.4) for (let i = 1; i <= 14; i++) { const k = i / 14, w = Math.sin(k * 11 - S.t * 40) * wob * Math.sin(k * Math.PI); ctx.lineTo(x0 + dx * k + nx * w, y0 + dy * k + ny * w); } else ctx.lineTo(x1, y1); };
    path(); ctx.strokeStyle = DARK; ctx.lineWidth = 7.5; ctx.stroke(); ctx.strokeStyle = '#f0c987'; ctx.lineWidth = 4; ctx.stroke(); ctx.setLineDash([3.5, 6]); ctx.strokeStyle = '#a9743c'; ctx.lineWidth = 4; ctx.lineCap = 'butt'; ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  function rope(g) {
    const p = g.p, q = g.rope, o = S.old;
    if (o) { const k = o.t / 0.45, r = o.r, ex = lerp(o.x, r.x + 10, k * k), ey = Math.min(-6, lerp(o.y, r.y + o.L * 0.8, k)); ropeLine(r.x, r.y + r.dip * 0.5, ex, ey, 10 * (1 - k), 1 - k); }
    if (!q) return;
    const r = q.r, l = Math.max(1, Math.hypot(r.x - p.x, r.y - p.y)), hx = p.x + (r.x - p.x) / l * 40 * BIG, hy = p.y + (r.y - p.y) / l * 40 * BIG, k = clamp(S.throwT / 0.075, 0, 1);
    ropeLine(hx, hy, lerp(hx, r.x, k), lerp(hy, r.y + r.dip * 0.5 * k, k), 15 * Math.exp(-S.throwT * 13));
  }
  function goldLine(g) {
    const q = g.rope; if (!q || q.t < CATCH * 0.8) return;
    const r = q.r, w = (TUNE.zone - 1) * 0.12, a1 = Math.PI / 2 - Math.asin(clamp(ZONE[0] - w, 0, 1)), a2 = Math.PI / 2 - Math.asin(clamp(ZONE[1] + w, 0, 1)), R = q.L, on = g.golden(q) && g.p.vx > 0, a = clamp((q.t - CATCH * 0.8) / 0.12, 0, 1);
    ctx.lineCap = 'round'; ctx.globalAlpha = a * 0.28; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.setLineDash([2, 13]); ctx.beginPath(); ctx.arc(r.x, r.y, R, a1 + 0.08, Math.PI * 0.86); ctx.stroke(); ctx.setLineDash([]);
    ctx.globalAlpha = a; ctx.strokeStyle = DARK; ctx.lineWidth = on ? 17 : 13; ctx.beginPath(); ctx.arc(r.x, r.y, R, a2, a1); ctx.stroke(); ctx.strokeStyle = on ? '#fff3b0' : '#ffc72e'; ctx.lineWidth = on ? 11 : 7.5; ctx.beginPath(); ctx.arc(r.x, r.y, R, a2, a1); ctx.stroke(); ctx.globalAlpha = 1;
  }

  /* ---------- Lava ---------- */
  function wave(x) {
    let y = Math.sin(x * 0.012 + S.t * 1.1) * 3.6 + Math.sin(x * 0.031 - S.t * 1.7) * 2.2;
    for (const w of S.ripples) { const d = Math.abs(x - w.x), front = w.t * 330; if (d < front + 60) y += Math.cos((d - front) * 0.05) * 15 * w.k * Math.exp(-w.t * 2.6) * Math.exp(-(((d - front) / 70) ** 2)); }
    return y;
  }
  // The lake behind: from the line where you burn back to the far shore.
  function lakeBack(y, y2) {
    const { W } = view; const l = ctx.createLinearGradient(0, y, 0, y2); l.addColorStop(0, P.lava1); l.addColorStop(0.25, P.lava2); l.addColorStop(1, P.lava3); ctx.fillStyle = l; ctx.fillRect(0, y, W, y2 - y);
    ctx.fillStyle = A.lava0(0.75); ctx.fillRect(0, y, W, 1.6); ctx.fillStyle = A.lava1(0.55);
    for (let i = 0; i < 26; i++) { const k = hash(i, 5), par = 0.12 + k * 0.35, x = ((hash(i, 6) * (W + 200) - S.cx * par) % (W + 200) + W + 200) % (W + 200) - 100, w = 26 + 70 * k * hash(i, 7); ctx.fillRect(x, y + 4 + k * 19, w, 1.4 + k * 1.4); }
  }
  // In front: a thick bright wave the monkey sinks behind.
  function lakeFront(g, T) {
    const { W, H } = view, x0 = T.x(0), n = Math.ceil(W / 14) + 1, step = W / (n - 1), top = T.sy(0);
    const line = (dy, k) => { let px = 0, py = 0; ctx.beginPath(); for (let i = 0; i < n; i++) { const sx = i * step, y = T.sy(wave(T.x(sx)) * k + dy); if (i) ctx.quadraticCurveTo(px, py, (px + sx) / 2, (py + y) / 2); else ctx.moveTo(sx, y); px = sx; py = y; } ctx.lineTo(px, py); };
    if (top > H + 30) return;
    line(0, 1); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
    const l = ctx.createLinearGradient(0, top - 6, 0, Math.max(H, top + 80)); l.addColorStop(0, P.lava1); l.addColorStop(view.tall ? 0.12 : 0.26, P.lava2); l.addColorStop(1, P.lava3); ctx.fillStyle = l; ctx.fill();
    // Crust floating by.
    for (let i = 0; i < 30; i++) {
      const w = 40 + 90 * hash(i, 11), span = 2600, wx = ((hash(i, 12) * span - x0) % span + span) % span + x0 - 120, dep = 16 + (view.tall ? 210 : 62) * hash(i, 13), sx = T.sx(wx), sy = T.sy(dep + Math.sin(S.t * 1.2 + i) * 2); if (sx > W + 120 || sx < -160 || sy > H + 20) continue;
      ctx.fillStyle = A.lava3(0.55); ctx.beginPath(); ctx.ellipse(sx, sy, w * 0.5, 4 + 4 * hash(i, 14), 0, 0, TAU); ctx.fill(); ctx.fillStyle = A.lava1(0.5); ctx.beginPath(); ctx.ellipse(sx + 3, sy + 5.5, w * 0.42, 1.6, 0, 0, TAU); ctx.fill();
    }
    line(13, 0.8); ctx.strokeStyle = A.lava0(0.3); ctx.lineWidth = 5; ctx.stroke();
    line(0, 1); ctx.strokeStyle = P.lava0; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke();
    for (const b of S.bubbles) { const k = b.t / b.life, sx = T.sx(b.x), y = T.sy(wave(b.x)), r = b.r * Math.min(1, k * 1.6) * T.z; if (k < 0.85) { ctx.fillStyle = P.lava1; ctx.beginPath(); ctx.arc(sx, y + 1, r, Math.PI, TAU); ctx.fill(); ctx.strokeStyle = P.lava0; ctx.lineWidth = 2.6; ctx.stroke(); } else { ctx.fillStyle = P.lava0; for (const s of [-1, 0, 1]) { ctx.beginPath(); ctx.arc(sx + s * r * 1.4 * (k - 0.6), y - r - (k - 0.85) * 90 * (s ? 0.7 : 1), 2, 0, TAU); ctx.fill(); } } }
  }

  /* ---------- Text ---------- */
  const text = (s, x, y, px, c, al = 'center', edge = DARK, lw = px * 0.24) => { ctx.font = '400 ' + px + 'px ' + FONT; ctx.textAlign = al; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.miterLimit = 2; if (lw) { ctx.strokeStyle = edge; ctx.lineWidth = lw; ctx.strokeText(s, x, y); } ctx.fillStyle = c; ctx.fillText(s, x, y); };

  function trail(g) {
    const t = S.trail, n = t.length; if (n < 4) return; const v = t[n - 1].v, a = clamp((v - 380) / 420, 0, 1); if (a < 0.05) return;
    const f = S.fire, w = 5 + 9 * a; ctx.beginPath(); const up = [], dn = [];
    for (let i = 0; i < n; i++) { const c = t[i], b = t[Math.max(0, i - 1)], e = t[Math.min(n - 1, i + 1)], dx = e.x - b.x, dy = e.y - b.y, l = Math.hypot(dx, dy) || 1, r = w * (i / n) ** 1.3; up.push([c.x - dy / l * r, c.y + dx / l * r]); dn.push([c.x + dy / l * r, c.y - dx / l * r]); }
    poly(ctx, up.concat(dn.reverse())); ctx.fillStyle = f > 0.05 ? 'rgba(255,' + Math.round(216 - 60 * f) + ',74,' + (0.3 + 0.4 * f) + ')' : 'rgba(255,244,220,' + 0.26 * a + ')'; ctx.fill();
  }
  function bits() {
    for (const b of S.bits) {
      const k = 1 - b.t / b.life; ctx.fillStyle = b.lava ? P[b.c] : b.c;
      if (b.spark) { ctx.globalAlpha = k; ctx.strokeStyle = b.c; ctx.lineWidth = b.r; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.045, b.y - b.vy * 0.045); ctx.stroke(); }
      else if (b.puff) { ctx.globalAlpha = k * 0.7; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * (1.7 - k), 0, TAU); ctx.fill(); }
      else if (b.conf) { ctx.globalAlpha = Math.min(1, k * 2); ctx.fillRect(b.x - b.r, b.y - b.r * Math.abs(Math.sin(b.t * 9 + b.r * 5)), b.r * 2, b.r * 2 * Math.abs(Math.sin(b.t * 9 + b.r * 5)) + 0.6); }
      else if (b.rock) { ctx.globalAlpha = 1; ctx.fillRect(b.x - b.r / 2, b.y - b.r / 2, b.r, b.r); }
      else { ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * (0.4 + 0.6 * k), 0, TAU); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  }
  // The flag at your best distance.
  function flag(g) {
    if (!g.best || g.best < 20) return; const x = g.best * M; if (Math.abs(x - S.cx) > 1100) return; const y = wave(x), a = Math.sin(S.t * 1.3) * 0.05;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.lineCap = 'round'; ctx.strokeStyle = DARK; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(0, -128); ctx.stroke(); ctx.strokeStyle = '#e9e2f0'; ctx.lineWidth = 4.5; ctx.stroke();
    const f = Math.sin(S.t * 5) * 4; poly(ctx, [[2, -126], [88, -118 + f], [72, -103 + f], [88, -88 + f], [2, -88]]); ctx.strokeStyle = DARK; ctx.lineWidth = 6; ctx.lineJoin = 'round'; ctx.stroke(); ctx.fillStyle = TEAL; ctx.fill(); text('BEST', 35, -105 + f * 0.5, 20, '#fff', 'center', TEAL2, 0); ctx.restore();
  }

  game.draw = function () {
    if (!S) return;
    layout(); if (!P.sky0) palette();
    const g = this, { W, H, lava, tall } = view, p = g.p, z = view.z * S.z;
    // World to picture. The lava's surface stays at one height unless the monkey flies very high.
    const T = { z, sx: (x) => (x - S.cx) * z + W / 2 + S.shakeX, sy: (y) => (y + S.cy) * z + lava + S.shakeY, x: (sx) => (sx - W / 2 - S.shakeX) / z + S.cx };
    ctx.save(); sky();
    // When the monkey flies high the camera goes up: what is near sinks a lot, what is far only a little.
    const down = S.cy * z, d1 = down * 0.2, d2 = down * 0.36, d3 = down * 0.6;
    ctx.save(); ctx.translate(0, d1); volcano(); peaks(0.09, 120, 46, 128, P.far, 21, lava - 24); haze(lava - 24, 150, 0.4); ctx.restore(); lakeBack(lava - 27 + d1, lava + 10 + down);
    columns(0.2, 17, 40, tall ? 230 : 170, 31, lava - 14 + d2, P.mid, A.lit(0.75), A.near(0.35)); haze(lava - 6 + d2, 130, 0.34); columns(0.42, 30, 40, tall ? 250 : 176, 41, lava + 6 + d3, P.near, A.lit(0.9), 'rgba(0,0,0,.22)');
    haze(T.sy(0), 190, 0.36); ctx.fillStyle = P.lava2; ctx.fillRect(0, T.sy(0) - 1, W, 34);
    // Glowing specks going up.
    for (const e of S.embers) { const par = 0.5 * e.s, x = (((e.x * W * 1.3 - S.cx * par + Math.sin(S.t * e.s + e.p) * 18) % (W * 1.3)) + W * 1.3) % (W * 1.3) - W * 0.15, k = (e.y + S.t * 0.05 * e.s) % 1; ctx.globalAlpha = (1 - k) * (0.5 + 0.4 * Math.sin(S.t * 5 + e.p)); ctx.fillStyle = P.lava1; ctx.beginPath(); ctx.arc(x, lava - k * lava * 0.95, e.r, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1;

    // The distance, big and in the middle of the sky. In front of the rocks on a wide screen, where they pass right there.
    const hud = () => {
      const top = tall ? Math.round(H * 0.135) : 44, a = clamp(1 - S.title * 4, 0, 1); if (a <= 0) return; ctx.globalAlpha = a;
      text(g.score + ' m', W / 2, top, tall ? 92 : 48, '#fff'); if (g.best) text('Best ' + g.best + ' m', W / 2, top + (tall ? 68 : 38), tall ? 25 : 19, '#ffe9b8');
      if (S.zoneT < 2.4 && g.state !== 'dead') { ctx.globalAlpha = a * clamp(Math.min(S.zoneT * 5, (2.4 - S.zoneT) * 3), 0, 1); text(PLACES[S.zone % PLACES.length].name, W / 2, top + (tall ? 118 : 86), tall ? 34 : 28, P.lava1); } ctx.globalAlpha = 1;
    };
    if (tall) hud();

    ctx.save(); ctx.translate(W / 2 + S.shakeX, lava + S.shakeY); ctx.scale(z, z); ctx.translate(-S.cx, S.cy);
    ledge(); flag(g);
    const aim = g.state === 'air' || g.state === 'ledge' ? g.pick() : null, half = W / 2 / z + 120;
    if (aim && g.state === 'air') { ctx.strokeStyle = 'rgba(255,226,122,.6)'; ctx.lineWidth = 3; ctx.setLineDash([3, 11]); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(aim.x, aim.y); ctx.stroke(); ctx.setLineDash([]); }
    goldLine(g);
    for (const r of g.rocks) if (r.state < 3 && Math.abs(r.x - S.cx) < half) drawRock(g, r, r === aim);
    if (!tall) { ctx.save(); ctx.translate(S.cx, -S.cy); ctx.scale(1 / z, 1 / z); ctx.translate(-W / 2 - S.shakeX, -lava - S.shakeY); hud(); ctx.restore(); }
    for (const o of S.pops) { const k = Math.min(1, o.t / 0.12), a = clamp((o.hold + 0.25 - o.t) / 0.25, 0, 1); ctx.globalAlpha = a; ctx.save(); ctx.font = '400 ' + o.size + 'px ' + FONT; const hw = ctx.measureText(o.text).width / 2 + 14, edge = W / 2 / z; ctx.translate(clamp(o.x, S.cx - edge + hw, S.cx + edge - hw), o.y); ctx.rotate(-0.06); const s = calm() ? 1 : k < 1 ? 0.5 + 0.7 * k : 1 + 0.2 * Math.exp(-(o.t - 0.12) * 14); ctx.scale(s, s); text(o.text, 0, 0, o.size, o.color); ctx.restore(); } ctx.globalAlpha = 1;
    trail(g); rope(g); if (!(S.sunk && p.y > 40)) monkey(g); bits();
    // Help for the first swings.
    if (g.teach && g.state === 'rope' && g.rope.t > 0.1) { const q = g.rope, r = q.r, on = g.slow < 1, x = r.x + 0.72 * q.L + 26, y = r.y + 0.7 * q.L; if (on) text('LET GO!', x, y + 4, 42 + Math.sin(S.t * 14) * 3, '#fff3b0', 'left'); else if (p.x < r.x && p.vx > 0) text('KEEP HOLDING', Math.max(p.x, S.cx - W / 2 / z + 110), Math.min(p.y + 70, -40), 26, '#fff'); }
    if (g.teach && g.state === 'air' && !g.held && p.vy > -60) text('HOLD!', Math.max(p.x, S.cx - W / 2 / z + 90), Math.min(p.y + 78, -44), 42, '#ffd84a');
    ctx.restore();
    lakeFront(g, T);
    if (S.fire > 0.5 && !calm()) { ctx.globalAlpha = (S.fire - 0.5) * 0.26; ctx.strokeStyle = '#fff3d0'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath(); for (let i = 0; i < 12; i++) { const y = hash(i, 51) * lava * 0.9, x = W - (((S.t * (900 + 500 * hash(i, 52)) + hash(i, 53) * W * 2) % (W * 2)) - W * 0.4); ctx.moveTo(x, y); ctx.lineTo(x + 70, y); } ctx.stroke(); ctx.globalAlpha = 1; }
    ctx.restore();

    if (S.title > 0.01) {
      // On a wide screen the title stands to the right, in front of the sun and under the rocks.
      const k = S.title, x = tall ? W / 2 : W * 0.68, two = tall && H >= 1040, y = (two ? H * 0.17 : tall ? Math.max(76, H * 0.15) : 226) - (1 - k) * 50, s = two ? 84 : tall ? 78 : 86, b = 0.5 + 0.5 * Math.sin(S.t * 5); ctx.globalAlpha = k;
      if (two) { text('LAVA', x, y, s, '#ffb52e', 'center', DARK, 20); text('SWING', x, y + 82, s, '#fff6d8', 'center', DARK, 20); }
      else { ctx.font = '400 ' + s + 'px ' + FONT; const a = ctx.measureText('LAVA ').width, w = a + ctx.measureText('SWING').width; text('LAVA', x - w / 2, y, s, '#ffb52e', 'left', DARK, 20); text('SWING', x - w / 2 + a, y, s, '#fff6d8', 'left', DARK, 20); }
      const yy = y + (two ? 156 : tall ? 64 : 74); text('Hold to hook on, let go to fly', x, yy, tall ? 27 : 26, '#fff'); if (g.best && (!tall || H >= 860)) text('Best ' + g.best + ' m', x, yy + 36, 21, '#ffe9b8');
      ctx.globalAlpha = k * (0.7 + 0.3 * b); text(Arcade.touch ? 'Hold anywhere to start' : document.hasFocus() ? 'Hold Space or the mouse button' : 'Hold the mouse button to start', W / 2, tall ? H * 0.89 : H - 34, tall ? 31 : 27, '#fff'); ctx.globalAlpha = 1;
    }
  };

  Arcade.register('lavaswing', game);
})();
