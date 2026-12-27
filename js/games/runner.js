/* Ski Runner. Loaded on demand by js/arcade.js the first time the game is opened.
   An endless zig-zag slope seen from the side. Each slope ends in a kicker that throws the
   skier forward over the edge and down onto the next slope, which sticks out a little further.
   They turn round in the air on the way down and land already heading the other way.
   After 400 m, snowballs start dropping out of the sky.
   Positions on a slope are kept as u (how far along it) and h (height above the snow). */
(() => {
  const { ctx, C, rand, clamp, cached, sfx, setScore, over, tween, shake, banner, seeded, withRandom } = Arcade;

  // The run is always W wide and H high: where a snowball falls depends on it, and a run on Jurtu TV has to play back the same.
  // On a phone held sideways (see wide()) the picture shows a bit less of the height, bigger, with rocks at both sides of the run.
  // VW, VH: the size of the picture. VX, VY: where the corner of the run is in it.
  const W = 400, H = 520;
  let VW = W, VH = H, VX = 0, VY = 0;
  const LEFT = 46, RIGHT = 354;     // Slopes end between these two x values.
  // Each new slope starts a little way out past the edge above it (so you land on it) and a little
  // way below it. Both distances are random, see fill().
  const LAND = 12;                  // Where on the new slope a turn jump lands.
  const CARVE = 0.12;               // Seconds of extra snow spray after landing a turn.
  const FALLS = 4000;               // Distance (400 m) after which snowballs fall from the sky.
  const KICK = 20;                  // Length of the kicker ramp at the end of each slope.
  const SNOW = '#e8eef7', LIGHT = '#ffffff', SHADE = '#b9c6dd', DEEP = '#8f9cc0', ROCK = '#5d5180', ROCK2 = '#463b66', ROCK3 = '#2e2645';

  /* ---------- Sound and music ----------
     Everything is made on the fly with Web Audio, so there are no sound files to load.
     Sounds are scheduled a moment ahead from update(), so they all stop by themselves when
     the game is paused, lost or closed. The SOUND button (sfx.on) mutes all of it. */
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  // A happy four-bar loop in C (C, Am, F, G), one entry per eighth note. 0 is a rest.
  const LEAD = [72, 0, 76, 79, 76, 0, 72, 74, 76, 0, 72, 69, 72, 0, 0, 69, 77, 0, 76, 72, 69, 0, 72, 74, 76, 74, 72, 71, 74, 0, 79, 0];
  const BASS = [36, 48, 36, 48, 36, 48, 43, 48, 33, 45, 33, 45, 33, 45, 40, 45, 29, 41, 29, 41, 29, 41, 36, 41, 31, 43, 31, 43, 31, 43, 38, 43];
  // Sound has dice of its own. It must never take a number from Math.random, which decides the snowballs and the
  // snow spray: a run recorded for Jurtu TV with the sound on has to play back the same with the sound off.
  const fizz = seeded(20261212);
  const snd = {
    noise: null,
    ready() { return sfx.on && sfx.ac && sfx.ac.state === 'running'; },
    out(vol, when, dur) {
      const g = sfx.ac.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(vol, when + Math.min(0.02, dur / 3));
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
    // A burst of filtered noise: skis on snow, whooshes, thumps and crunches.
    hiss(dur, vol, kind, f, when, to) {
      if (!this.ready()) return;
      try {
        const ac = sfx.ac, t = when || ac.currentTime;
        if (!this.noise) {
          this.noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
          const d = this.noise.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = fizz() * 2 - 1;
        }
        const src = ac.createBufferSource(), flt = ac.createBiquadFilter();
        src.buffer = this.noise; src.loop = true;
        flt.type = kind; flt.frequency.setValueAtTime(f, t);
        if (to) flt.frequency.exponentialRampToValueAtTime(to, t + dur);
        src.connect(flt); flt.connect(this.out(vol, t, dur));
        src.start(t, fizz() * 0.5); src.stop(t + dur + 0.02);
      } catch (e) {}
    },
    swish(speed, hard) { this.hiss(0.16, (hard ? 0.05 : 0.012) + speed * 0.00004, 'bandpass', hard ? 1500 : 2200 + speed * 3); },
    jump() { this.hiss(0.22, 0.05, 'bandpass', 700, 0, 2600); this.note(420, 0.14, 'triangle', 0.04, 0, 700); },
    land() { this.note(150, 0.13, 'sine', 0.12, 0, 55); this.hiss(0.1, 0.05, 'lowpass', 500); },
    ramp() { this.hiss(0.4, 0.07, 'bandpass', 500, 0, 3000); this.note(520, 0.2, 'square', 0.03, 0, 1040); },
    chime() { const t = sfx.ac ? sfx.ac.currentTime : 0; this.note(1047, 0.09, 'square', 0.03, t); this.note(1568, 0.14, 'square', 0.03, t + 0.08); },
    whistle(dur) { this.note(1500, dur, 'sine', 0.035, 0, 420); },
    plop() { this.hiss(0.18, 0.08, 'lowpass', 900, 0, 200); this.note(220, 0.1, 'sine', 0.06, 0, 90); },
    crash() { this.hiss(0.45, 0.14, 'lowpass', 1800, 0, 150); this.note(110, 0.3, 'square', 0.05, 0, 45); },
    // Music: keeps a little ahead of the clock. It speeds up as the game does.
    music(level) {
      if (!this.ready()) return;
      const now = sfx.ac.currentTime, beat = 60 / (132 + 36 * level) / 2;
      if (!this.next || this.next < now - 0.05) this.next = now + 0.05;
      while (this.next < now + 0.15) {
        const i = this.step % 32, t = this.next;
        if (LEAD[i]) this.note(midi(LEAD[i]), beat * 0.9, 'square', 0.022, t);
        this.note(midi(BASS[i]), beat * 0.8, 'triangle', 0.06, t);
        if (i % 2) this.hiss(0.04, 0.012, 'highpass', 7000, t);
        this.step++; this.next += beat;
      }
    },
    restart() { this.step = 0; this.next = 0; this.swishAt = 0; },
  };

  const ski = {
    W, H, color: 'var(--cyan)', title: 'Ski Runner', label: 'Distance',
    quietScore: true, // The distance goes up every metre, so it gets its own chime every 100 m instead of a beep.
    tape: 2, // Runs can be recorded for Jurtu TV (see js/arcade.js). Raise the number when the rules or speeds change.
    intro: 'Ski down the endless mountain. Jump the icebergs and trees. At the end of each slope you fly off the ramp and land on the next one. After 400 m, watch out for snowballs falling from the sky. It keeps getting faster, steeper and tighter.',
    hint: '<kbd>Space</kbd> <kbd>↑</kbd> or tap to jump (hold for a higher jump), <kbd>P</kbd> to pause',

    wide(r) {
      VH = r ? 430 : H; VW = r ? Math.round(VH * r) : W; VX = (VW - W) / 2; VY = r ? -58 : 0;
      this.W = VW; this.H = VH;
    },
    reset() {
      this.t = 0; this.dist = 0; this.score = 0; this.speed = 160;
      this.held = false; this.h = 0; this.vy = 0; this.ground = true;
      this.turn = null; this.turns = 0; this.spray = []; this.carve = 0; this.falls = []; this.nextFall = 2;
      this.squash = { k: 0 }; // Looks only: how squashed the skier is after landing.
      // The mountain is built from its own random numbers, so snow spray and sounds can't change it
      // (in a Daily Challenge everyone gets the same mountain).
      this.world = seeded(Math.random() * 4294967296);
      this.slopes = [];
      this.addSlope({ x: LEFT, y: 120, d: 1, L: RIGHT - LEFT, slope: 0.3, obs: [] });
      this.seg = 0; this.u = 30;
      this.fill();
      this.camY = this.pos().y - H * 0.36;
      snd.restart();
    },

    /* ---------- The mountain ---------- */
    level() { return clamp(this.dist / 12000, 0, 1); }, // 0 at the top, 1 after 1200 m.
    endOf(s) { return { x: s.x + s.d * s.L, y: s.y + s.L * s.slope }; },
    addSlope(s) {
      // A ragged rock face under each slope, fixed when the slope is made so it doesn't flicker.
      s.jag = Array.from({ length: Math.ceil(s.L / 14) + 1 }, () => rand(18, 34));
      this.slopes.push(s); return s;
    },
    fill() { withRandom(this.world, () => this.build()); },
    build() {
      // Build well ahead (6 slopes below you), so new slopes are ready long before they come on screen.
      while (this.slopes.length - this.seg < 7) {
        const prev = this.slopes[this.slopes.length - 1], e = this.endOf(prev), k = this.level();
        const d = -prev.d;
        // Every slope is different: short, medium or long, gentle or steep, small or big drop.
        // Tighter turns as you go: slopes get shorter on average.
        const kind = Math.random();
        const want = kind < 0.25 ? rand(150, 210) : kind < 0.8 ? rand(230 - 60 * k, 320 - 90 * k) : rand(330 - 60 * k, 360);
        const x = e.x - d * rand(26, 44), end = clamp(x + d * want, LEFT, RIGHT);
        const s = this.addSlope({ x, y: e.y + rand(34, 84), d, L: Math.abs(end - x), slope: rand(0.22, 0.4) + 0.14 * k, obs: [] });
        this.addObstacles(s, k);
      }
    },
    addObstacles(s, k) {
      // Leave enough room after each obstacle to land and jump again at the speed you'll have by then
      // (slopes are built well ahead, so allow for some speeding up on the way).
      const v = this.speed + 50;
      // Each slope gets its own mix: a forest, an ice field, a busy run, or now and then a clear one.
      const mix = Math.random(), forest = mix < 0.22 && k > 0.05, ice = !forest && mix < 0.44, clear = mix > 0.93;
      if (clear) return;
      // Keep the landing and the carve after it clear.
      let u = LAND + v * CARVE + rand(55 - 25 * k, 110 - 40 * k);
      while (u < s.L - KICK - 26) {
        const r = Math.random();
        let o;
        if (k > 0.4 && r < 0.16) o = { kind: 'ball', w: 18, h: 18, roll: rand(25, 50) };
        else if ((ice && r < 0.7) || (k > 0.2 && r < 0.36)) o = Math.random() < 0.5 && k > 0.15 ? { kind: 'bergs', w: 44, h: 17 } : { kind: 'berg', w: Math.round(rand(16, 26)), h: Math.round(rand(13, 20)) };
        else if ((forest && r < 0.85) || (k > 0.08 && r < 0.6)) o = { kind: 'tree', w: 20, h: Math.round(rand(36, 44)) };
        else o = { kind: 'berg', w: Math.round(rand(16, 24)), h: Math.round(rand(13, 19)) };
        o.u = u; s.obs.push(o);
        u += v * rand(0.56 - 0.12 * k, 1.2 - 0.3 * k) + o.w + 30;
        // Sometimes a second obstacle right behind the first, so one long jump clears both.
        if (k > 0.35 && Math.random() < 0.25 && u < s.L - KICK - 60) { s.obs.push({ kind: 'berg', w: 18, h: 14, u: o.u + o.w / 2 + 34 }); u += 40; }
      }
    },
    at(s, u) { return { x: s.x + s.d * u, y: s.y + u * s.slope }; },
    pos() {
      if (this.turn) return { x: this.turn.x, y: this.turn.y };
      const s = this.slopes[this.seg], p = this.at(s, this.u);
      return { x: p.x, y: p.y - this.h - this.kickLift() };
    },
    kickLift() { const s = this.slopes[this.seg]; return this.ground ? clamp((this.u - (s.L - KICK)) / KICK, 0, 1) * 9 : 0; },

    /* ---------- Input ---------- */
    jump() { if (this.ground && !this.turn) { this.vy = 470; this.ground = false; snd.jump(); } },
    key(e, down) {
      if (!['Space', 'ArrowUp', 'KeyW'].includes(e.code)) return;
      if (down && !e.repeat) this.jump();
      this.held = down;
    },
    press(down) { if (down) this.jump(); this.held = down; },

    /* ---------- Game loop ---------- */
    update(dt) {
      this.t += dt;
      this.speed = Math.min(360, 160 + this.dist * 0.017);
      this.dist += this.speed * dt;

      // Snowballs on your slope roll slowly down it, ahead of you, and drop off the ramp at the end.
      // Only the slope you are on moves, so nothing rolls into the spot where you land after a jump.
      const here = this.slopes[this.turn ? this.seg + 1 : this.seg];
      for (const o of here.obs) if (o.roll) o.u += o.roll * dt;
      here.obs = here.obs.filter((o) => o.u < here.L + 10);

      if (this.turn) this.updateTurn(dt);
      else {
        const s = this.slopes[this.seg];
        this.u += this.speed * dt;
        if (!this.ground) {
          this.vy -= (this.held && this.vy > 0 ? 1150 : 2100) * dt;
          this.h += this.vy * dt;
          if (this.h <= 0) { this.h = 0; this.vy = 0; this.ground = true; this.kick(6, 0.4); snd.land(); this.land(0.6); }
        }
        if (this.carve > 0) { this.carve = Math.max(0, this.carve - dt); this.kick(1, 0.9); }
        else if (this.ground && Math.random() < dt * 40) this.kick(1, 0.5);
        if (this.u >= s.L) this.startTurn();
        else {
          for (const o of s.obs) {
            if (Math.abs(o.u - this.u) < o.w / 2 + 6 && this.h < o.h - 3) {
              const what = o.kind === 'tree' ? 'a tree' : o.kind === 'ball' ? 'a snowball' : 'an iceberg';
              snd.crash();
              return over(this.score, 'You hit ' + what + ' after ' + this.score + ' m.');
            }
          }
        }
      }

      if (this.updateFalls(dt)) return;

      for (const f of this.spray) { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 320 * dt; f.life -= dt; }
      this.spray = this.spray.filter((f) => f.life > 0);

      const target = this.pos().y - H * 0.36;
      this.camY += (target - this.camY) * Math.min(1, dt * 5);
      const sc = Math.floor(this.dist / 10);
      if (sc !== this.score) {
        if (Math.floor(sc / 100) > Math.floor(this.score / 100)) { snd.chime(); banner(Math.floor(sc / 100) * 100 + ' m!', { color: C.cyan, size: 14, hold: 600, y: 54 }); }
        this.score = sc; setScore(sc);
      }
      snd.music(this.level());
      // Skis on snow: short overlapping bursts while you are on the ground.
      if (!this.turn && this.ground && this.t >= snd.swishAt) { snd.swish(this.speed, this.carve > 0); snd.swishAt = this.t + 0.1; }
    },
    // Squashes the skier down on landing, then springs back. k: how hard (0 to 1).
    land(k) { this.squash.k = k; tween(this.squash, { k: 0 }, 450, { ease: 'elastic' }); },
    /* ---------- Snowballs from the sky ---------- */
    // Returns true if one lands on the skier.
    updateFalls(dt) {
      if (this.dist > FALLS) {
        this.nextFall -= dt;
        if (this.nextFall <= 0) {
          const k = this.level();
          this.nextFall = rand(2.6 - 1.3 * k, 4.2 - 1.8 * k);
          this.dropSnowball();
        }
      }
      const me = this.pos(), cur = this.slopes[this.seg];
      for (const f of this.falls) {
        f.vy += 520 * dt; f.y += f.vy * dt;
        const ground = this.at(f.s, f.u).y;
        if (!this.turn && f.s === cur && Math.abs(f.u - this.u) < 13 && f.y + 8 > me.y - 40 && f.y - 8 < me.y) {
          snd.crash();
          over(this.score, 'A falling snowball knocked you over after ' + this.score + ' m.');
          return true;
        }
        if (f.y + 9 >= ground) {
          // It lands and keeps rolling toward you.
          f.done = true; snd.plop(); shake(2.5, 200);
          f.s.obs.push({ kind: 'ball', w: 18, h: 18, roll: rand(25, 50), u: f.u });
          const p = this.at(f.s, f.u);
          for (let i = 0; i < 10; i++) this.spray.push({ x: p.x, y: p.y - 2, vx: rand(-70, 70), vy: -rand(40, 120), life: rand(0.25, 0.5) });
        }
      }
      this.falls = this.falls.filter((f) => !f.done && this.slopes.includes(f.s));
      return false;
    },
    // Where you will be after t more seconds, following the slopes and the jumps between them.
    ahead(t) {
      let i = this.seg, u = this.u;
      if (this.turn) { i++; u = LAND; t -= this.turn.T - this.turn.t; }
      u += this.speed * Math.max(0, t);
      while (this.slopes[i + 1] && u > this.slopes[i].L) {
        const left = (u - this.slopes[i].L) / this.speed - 0.45;
        i++; u = LAND + this.speed * Math.max(0, left);
      }
      return { s: this.slopes[i], u };
    },
    dropSnowball() {
      // Aim so it lands a moment before you get there: watch its shadow, then jump it.
      const top = this.camY - 24, lead = rand(0.35, 0.8);
      let t = 1, spot = null;
      for (let i = 0; i < 3; i++) {
        spot = this.ahead(t + lead);
        const drop = Math.max(0, this.at(spot.s, spot.u).y - top);
        t = (-90 + Math.sqrt(90 * 90 + 2 * 520 * drop)) / 520;
      }
      // Skip it if it would land on a ramp or right where you land after a jump: the faster you go, the more room you
      // need there to see it and jump. Try again a moment later instead.
      if (!spot.s || spot.u > spot.s.L - KICK - 12 || spot.u < LAND + 30 + this.speed * 0.15) { this.nextFall = 0.15; return; }
      this.falls.push({ s: spot.s, u: spot.u, y: top, y0: top, vy: 90 });
      snd.whistle(t);
    },

    // Little bits of snow thrown up behind the skis.
    kick(n, power) {
      const p = this.pos(), d = this.turn ? this.turn.d : this.slopes[this.seg].d;
      for (let i = 0; i < n; i++) this.spray.push({ x: p.x - d * rand(6, 14), y: p.y - 1, vx: -d * rand(20, 90) * power + rand(-30, 30) * (1 - power), vy: -rand(30, 110) * power - 20, life: rand(0.25, 0.5) });
    },
    startTurn() {
      const from = this.pos(), cur = this.slopes[this.seg], next = this.slopes[this.seg + 1], to = this.at(next, LAND);
      // Off the ramp, a little hop up, then forward and down onto the next slope.
      // Faster skiing makes it a little shorter, so the next slope comes at you quicker.
      this.turn = {
        t: 0, T: clamp(0.5 - (this.speed - 150) * 0.0008, 0.38, 0.5), d: cur.d,
        fx: from.x, fy: from.y, cx: from.x + cur.d * 14, cy: from.y - 28, tx: to.x, ty: to.y,
        a0: Math.atan(cur.slope), a1: Math.atan(next.slope), x: from.x, y: from.y,
      };
      this.h = 0; this.vy = 0; this.ground = true;
      snd.ramp();
    },
    updateTurn(dt) {
      const tr = this.turn;
      tr.t += dt;
      const p = Math.min(1, tr.t / tr.T);
      // Always moving forward, so the jump never looks like it hits something.
      const q = 1 - p;
      tr.x = q * q * tr.fx + 2 * q * p * tr.cx + p * p * tr.tx;
      tr.y = q * q * tr.fy + 2 * q * p * tr.cy + p * p * tr.ty;
      if (p >= 1) {
        this.turn = null; this.seg++; this.u = LAND; this.turns++; this.carve = CARVE;
        snd.land(); this.kick(14, 0.7); this.land(1);
        // Forget slopes far above the screen and build more below.
        if (this.seg > 2) { this.slopes.shift(); this.seg--; }
        this.fill();
      }
    },

    /* ---------- Drawing ---------- */
    draw() {
      this.drawSky();
      ctx.save();
      ctx.translate(VX, VY - Math.round(this.camY));
      if (VX) this.drawRocks();
      for (const s of this.slopes) this.drawSlope(s);
      for (const s of this.slopes) for (const o of s.obs) this.drawObstacle(s, o);
      this.drawFalls();
      this.drawShadow();
      this.drawSkier();
      ctx.fillStyle = LIGHT;
      for (const f of this.spray) { ctx.globalAlpha = Math.min(1, f.life * 3); ctx.fillRect(Math.round(f.x), Math.round(f.y), 2, 2); }
      ctx.globalAlpha = 1;
      ctx.restore();
      this.drawSnowfall();
    },
    drawSky() {
      const { W, H } = this;
      // The far background never changes, so it is painted once and reused.
      ctx.drawImage(cached('ski-sky', W, H, (g) => {
        const sky = g.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#0d0a15'); sky.addColorStop(0.6, '#1b1533'); sky.addColorStop(1, '#2a2148');
        g.fillStyle = sky; g.fillRect(0, 0, W, H);
        g.fillStyle = '#f4ecdc';
        for (let i = 0; i < 34; i++) g.fillRect((i * 157) % W, (i * 89) % (H * 0.6), i % 4 ? 1 : 2, i % 4 ? 1 : 2);
        g.fillStyle = '#ffe6b3'; g.beginPath(); g.arc(W - 64, 64, 18, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#f0d49a'; g.fillRect(W - 72, 56, 6, 6); g.fillRect(W - 60, 70, 4, 4);
        // Two rows of mountains with snowy tops.
        const range = (base, peaks, col, cap) => {
          for (const [x, w, h] of peaks) {
            g.fillStyle = col; g.beginPath(); g.moveTo(x - w, base); g.lineTo(x, base - h); g.lineTo(x + w, base); g.closePath(); g.fill();
            g.fillStyle = cap; g.beginPath(); g.moveTo(x - w * 0.3, base - h * 0.7); g.lineTo(x, base - h); g.lineTo(x + w * 0.3, base - h * 0.7);
            g.lineTo(x + w * 0.12, base - h * 0.76); g.lineTo(x, base - h * 0.68); g.lineTo(x - w * 0.14, base - h * 0.77); g.closePath(); g.fill();
          }
          g.fillStyle = col; g.fillRect(0, base, W, H - base);
        };
        const on = (peaks) => { const all = []; for (let x0 = 0; x0 < W; x0 += 400) for (const [x, w, h] of peaks) all.push([x + x0, w, h]); return all; }; // On and on, as far as the picture is wide.
        range(H * 0.62, on([[40, 110, 150], [170, 120, 210], [310, 130, 170], [420, 90, 120]]), '#2b2346', '#6f6a94');
        range(H * 0.8, on([[-10, 90, 90], [110, 100, 130], [250, 110, 100], [380, 90, 140]]), '#211a38', '#57527a');
        // A line of pine trees at the foot of the near mountains.
        g.fillStyle = '#17122a';
        for (let x = -4; x < W + 8; x += 9) {
          const h = 14 + ((x * 37) % 13);
          g.beginPath(); g.moveTo(x - 5, H * 0.8 + 4); g.lineTo(x, H * 0.8 + 4 - h); g.lineTo(x + 5, H * 0.8 + 4); g.closePath(); g.fill();
        }
        g.fillRect(0, H * 0.8 + 4, W, H);
      }), 0, 0, W, H);
    },
    drawSnowfall() {
      const { W, H } = this;
      ctx.fillStyle = 'rgba(244,236,220,.7)';
      for (let i = 0; i < Math.round(W * H / 5200); i++) {
        const sp = 30 + (i % 5) * 12;
        const y = ((i * 71 + this.t * sp - this.camY * 0.5) % H + H) % H;
        const x = ((i * 113 + Math.sin(this.t + i) * 12) % W + W) % W;
        ctx.fillRect(x, y, i % 3 ? 2 : 3, i % 3 ? 2 : 3);
      }
    },
    // Sideways only: a wall of rock at each side of the run, with snow and a pine on its ledges. The same rocks every time.
    drawRocks() {
      const step = 92, top = this.camY - VY, n0 = Math.floor(top / step) - 1, n1 = Math.ceil((top + VH) / step) + 1;
      const dice = (n) => (((n * 7919 + 31) % 101) + 101) % 101 / 101;
      for (const d of [-1, 1]) {
        const far = W / 2 + d * (VW / 2 + 4), ledge = (n) => W / 2 + d * (W / 2 + 14 + 62 * dice(n * 2 + d));
        ctx.fillStyle = '#251d3d'; ctx.beginPath(); ctx.moveTo(far, n0 * step);
        for (let n = n0; n <= n1; n++) { ctx.lineTo(ledge(n), n * step); ctx.lineTo(ledge(n) + d * 6, n * step + 14); ctx.lineTo(ledge(n) + d * (26 + 30 * dice(n * 5)), (n + 0.86) * step); }
        ctx.lineTo(far, (n1 + 1) * step); ctx.closePath(); ctx.fill();
        for (let n = n0; n <= n1; n++) {
          const x = ledge(n), y = n * step, w = 46 + 50 * dice(n * 3 + d), px = x + d * (18 + 22 * dice(n * 11 + d)), h = 26 + 20 * dice(n * 13);
          ctx.fillStyle = '#322850'; // Cracks in the rock.
          for (let i = 0; i < 3; i++) ctx.fillRect(Math.round(x + d * (44 + 50 * i + 20 * dice(n + i))) - 8, Math.round(y + 28 + 40 * dice(n * 17 + i)), 16, 3);
          ctx.fillStyle = '#1f4a3a'; ctx.fillRect(px - 2, y - 7, 4, 8);
          for (let i = 0; i < 3; i++) { const ty = y - 6 - i * h * 0.26, hw = h * (0.3 - i * 0.07); ctx.beginPath(); ctx.moveTo(px - hw, ty); ctx.lineTo(px + hw, ty); ctx.lineTo(px, ty - h * 0.42); ctx.closePath(); ctx.fill(); }
          ctx.fillStyle = '#8580a8'; ctx.beginPath(); ctx.moveTo(x - d * 3, y); ctx.lineTo(x + d * w, y - 5); ctx.lineTo(x + d * w, y + 4); ctx.lineTo(x + d * w * 0.5, y + 8); ctx.lineTo(x + d * 2, y + 6); ctx.closePath(); ctx.fill();
        }
      }
    },
    drawSlope(s) {
      const a = { x: s.x, y: s.y }, b = this.endOf(s), top = this.camY - 40, bottom = this.camY + H + 40;
      if (b.y < top - 60 || a.y > bottom) return;
      const n = s.jag.length - 1;
      // Rock face under the snow with a ragged bottom edge.
      ctx.fillStyle = ROCK2;
      ctx.beginPath(); ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      for (let i = n; i >= 0; i--) { const p = this.at(s, s.L * i / n); ctx.lineTo(p.x, p.y + s.jag[i] + (i === n ? 10 : 0)); }
      ctx.closePath(); ctx.fill();
      // Darker cracks and lighter ledges in the rock.
      for (let i = 0; i < n; i++) {
        const p = this.at(s, s.L * (i + 0.5) / n);
        ctx.fillStyle = i % 2 ? ROCK3 : ROCK;
        ctx.fillRect(Math.round(p.x) - 3, Math.round(p.y + 15 + (i * 7) % 9), 7, 2);
      }
      ctx.fillStyle = ROCK;
      ctx.beginPath(); ctx.moveTo(b.x, b.y + 10); ctx.lineTo(b.x, b.y + s.jag[n] + 10); ctx.lineTo(b.x - s.d * 22, b.y + 18); ctx.closePath(); ctx.fill();
      // Snow: a bright top, the snow pack, and a shaded underside with drips over the rock.
      const band = (y0, y1, col) => {
        ctx.fillStyle = col; ctx.beginPath();
        ctx.moveTo(a.x, a.y + y0); ctx.lineTo(b.x, b.y + y0); ctx.lineTo(b.x, b.y + y1); ctx.lineTo(a.x, a.y + y1); ctx.closePath(); ctx.fill();
      };
      band(0, 13, SNOW); band(8, 11, SHADE); band(11, 13, DEEP); band(0, 2, LIGHT);
      // Lumpy snow hanging over the edge of the rock.
      for (let i = 0; i < n; i++) {
        const p = this.at(s, s.L * (i + 0.5) / n), w = 4 + Math.round(s.jag[i]) % 7, h = 1 + Math.round(s.jag[i + 1]) % 4;
        ctx.fillStyle = DEEP; ctx.fillRect(Math.round(p.x - w / 2), Math.round(p.y + 12), w, h + 1);
        ctx.fillStyle = SHADE; ctx.fillRect(Math.round(p.x - w / 2), Math.round(p.y + 11), w, h);
      }
      // Sparkles in the snow.
      ctx.fillStyle = LIGHT;
      for (let i = 0; i < n; i += 3) { const p = this.at(s, s.L * (i + 0.3) / n); ctx.fillRect(Math.round(p.x), Math.round(p.y + 5), 1, 1); }
      // Kicker ramp and a flag at the end of the slope.
      const k = this.at(s, s.L - KICK);
      ctx.fillStyle = SNOW;
      ctx.beginPath(); ctx.moveTo(k.x, k.y); ctx.quadraticCurveTo(b.x - s.d * 6, b.y, b.x, b.y - 9); ctx.lineTo(b.x, b.y + 4); ctx.lineTo(k.x, k.y + 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = SHADE; ctx.fillRect(Math.min(b.x, b.x - s.d * 2), b.y - 8, 2, 12);
      ctx.fillStyle = C.muted; ctx.fillRect(b.x - s.d * 4 - 1, b.y - 40, 2, 40);
      ctx.fillStyle = (this.slopes.indexOf(s) + this.turns) % 2 ? C.pink : C.amber;
      ctx.beginPath(); ctx.moveTo(b.x - s.d * 4, b.y - 40); ctx.lineTo(b.x - s.d * 4 + s.d * 14, b.y - 35); ctx.lineTo(b.x - s.d * 4, b.y - 30); ctx.closePath(); ctx.fill();
    },
    drawObstacle(s, o) {
      if (o.u < -12 || o.u > s.L) return;
      const p = this.at(s, o.u), x = p.x, y = p.y + 2;
      if (o.kind === 'tree') {
        ctx.fillStyle = '#6b4a2b'; ctx.fillRect(x - 3, y - 8, 6, 8);
        ctx.fillStyle = '#3f8f5a';
        for (let i = 0; i < 3; i++) {
          const ty = y - 8 - i * 10, hw = 10 - i * 2.5;
          ctx.beginPath(); ctx.moveTo(x - hw, ty); ctx.lineTo(x + hw, ty); ctx.lineTo(x, ty - 16); ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = SNOW; ctx.fillRect(x - 2, y - o.h - 2, 4, 4);
      } else if (o.kind === 'ball') {
        const r = o.h / 2;
        ctx.fillStyle = SNOW; ctx.beginPath(); ctx.arc(x, y - r, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = SHADE; const a = o.u / r * s.d;
        ctx.fillRect(x + Math.cos(a) * r * 0.5 - 2, y - r + Math.sin(a) * r * 0.5 - 2, 4, 4);
        ctx.fillRect(x - Math.cos(a) * r * 0.5 - 2, y - r - Math.sin(a) * r * 0.5 - 2, 4, 4);
      } else {
        // Icebergs: jagged blue-white ice with a shaded side and a shine.
        const bergs = o.kind === 'bergs' ? [[-o.w / 2 + 11, 11, o.h], [o.w / 2 - 11, 11, o.h - 4]] : [[0, o.w / 2, o.h]];
        // Each iceberg stands on the snow right under it, with its base following the slope
        // and sunk a little into the snow, so neither of a pair floats.
        const ground = (px) => s.y + (px - s.x) * s.d * s.slope + 4;
        for (const [dx, hw, hh] of bergs) {
          const cx = x + dx, y = ground(cx), yl = ground(cx - hw - 1), yr = ground(cx + hw + 1);
          ctx.fillStyle = '#4f8fb8';
          ctx.beginPath(); ctx.moveTo(cx - hw - 1, yl); ctx.lineTo(cx - hw * 0.7, y - hh * 0.6); ctx.lineTo(cx - hw * 0.3, y - hh - 1); ctx.lineTo(cx + hw * 0.1, y - hh * 0.75);
          ctx.lineTo(cx + hw * 0.45, y - hh * 0.95); ctx.lineTo(cx + hw + 1, yr); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#bfeeff';
          ctx.beginPath(); ctx.moveTo(cx - hw, yl); ctx.lineTo(cx - hw * 0.7, y - hh * 0.6 + 1); ctx.lineTo(cx - hw * 0.3, y - hh); ctx.lineTo(cx + hw * 0.1, y - hh * 0.75 + 1);
          ctx.lineTo(cx + hw * 0.45, y - hh * 0.95 + 1); ctx.lineTo(cx + hw, yr); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#7fc8ea';
          ctx.beginPath(); ctx.moveTo(cx + hw * 0.1, y - hh * 0.75 + 1); ctx.lineTo(cx + hw * 0.45, y - hh * 0.95 + 1); ctx.lineTo(cx + hw, yr); ctx.lineTo(cx, y); ctx.closePath(); ctx.fill();
          ctx.fillStyle = LIGHT; ctx.fillRect(Math.round(cx - hw * 0.45), Math.round(y - hh * 0.7), 2, Math.max(3, Math.round(hh * 0.4)));
          ctx.fillRect(Math.round(cx - hw * 0.3), Math.round(y - hh), 2, 2);
        }
      }
    },
    // Falling snowballs, with a shadow on the snow that grows as they get close.
    drawFalls() {
      for (const f of this.falls) {
        const g = this.at(f.s, f.u), near = clamp((f.y - f.y0) / Math.max(1, g.y - f.y0), 0, 1), w = 3 + near * 9;
        ctx.fillStyle = 'rgba(60,70,110,' + (0.2 + near * 0.35) + ')';
        ctx.save(); ctx.translate(g.x, g.y + 1); ctx.rotate(Math.atan(f.s.slope) * f.s.d); ctx.fillRect(-w, -1, w * 2, 3); ctx.restore();
        ctx.fillStyle = 'rgba(232,238,247,.35)'; ctx.fillRect(Math.round(g.x) - 2, Math.round(f.y) - 22, 4, 12);
        ctx.fillStyle = SNOW; ctx.beginPath(); ctx.arc(g.x, f.y, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = SHADE; ctx.fillRect(Math.round(g.x) + 1, Math.round(f.y) + 1, 5, 5);
        ctx.fillStyle = LIGHT; ctx.fillRect(Math.round(g.x) - 5, Math.round(f.y) - 5, 3, 3);
      }
    },
    // A soft shadow on the snow while you are in the air over an obstacle.
    drawShadow() {
      if (this.turn || this.ground) return;
      const s = this.slopes[this.seg], p = this.at(s, this.u), w = clamp(16 - this.h * 0.12, 6, 16);
      ctx.fillStyle = 'rgba(60,70,110,.35)';
      ctx.save(); ctx.translate(p.x, p.y + 1); ctx.rotate(Math.atan(s.slope) * s.d);
      ctx.fillRect(-w, -1, w * 2, 3); ctx.restore();
    },
    drawSkier() {
      const p = this.pos();
      let face, ski, tuck;
      if (this.turn) {
        const q = Math.min(1, this.turn.t / this.turn.T);
        // Turn round in the air straight after leaving the ramp, so you land already facing the new way.
        const f = clamp((q - 0.1) / 0.5, 0, 1);
        face = this.turn.d * Math.cos(Math.PI * f);
        if (Math.abs(face) < 0.25) face = face < 0 ? -0.25 : 0.25;
        ski = f < 0.5 ? this.turn.a0 - 0.4 * Math.sin(Math.PI * q) : this.turn.a1 - 0.3 * (1 - q);
        tuck = 6;
      } else {
        const s = this.slopes[this.seg];
        face = s.d;
        ski = Math.atan(s.slope) - (this.ground ? clamp((this.u - (s.L - KICK)) / KICK, 0, 1) * 0.5 : 0.2);
        tuck = this.ground ? 2 + Math.round(Math.sin(this.t * 7) * 0.8) : 4;
      }
      ctx.save();
      ctx.translate(Math.round(p.x), Math.round(p.y));
      ctx.scale(face, 1); ctx.rotate(ski);
      const sq = this.squash.k; if (sq) ctx.scale(1 + 0.22 * sq, 1 - 0.3 * sq); // Squashed from the skis up after a landing.
      ctx.fillStyle = C.amber; ctx.fillRect(-15, -3, 30, 3); ctx.fillRect(14, -5, 3, 3);   // skis, tips up
      // The body stays fairly upright over the skis, leaning forward into the slope.
      ctx.rotate(-ski * 0.65 + 0.12);
      ctx.fillStyle = '#1d1630'; ctx.fillRect(-3, -7, 7, 4);                                  // boots
      ctx.fillStyle = '#3a3052'; ctx.fillRect(-1, -13 + tuck * 0.4, 5, 7);                    // shins
      ctx.fillRect(-4, -19 + tuck, 7, 7);                                                     // thighs
      ctx.fillStyle = C.cyan; ctx.fillRect(-4, -31 + tuck, 11, 13);                           // jacket
      ctx.fillStyle = '#2fb3b8'; ctx.fillRect(-4, -21 + tuck, 11, 2);                         // belt
      ctx.fillStyle = C.cyan; ctx.fillRect(4, -27 + tuck, 7, 4);                              // arm reaching forward
      ctx.fillStyle = '#f4d3b5'; ctx.fillRect(-1, -38 + tuck, 8, 7);                          // face
      ctx.fillStyle = C.amber; ctx.fillRect(1, -36 + tuck, 7, 2);                             // goggles
      ctx.fillStyle = C.pink; ctx.fillRect(-2, -42 + tuck, 9, 5); ctx.fillRect(-5, -41 + tuck, 3, 3); // hat and bobble
      // Pole from the hand back to the snow behind.
      ctx.strokeStyle = C.muted; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(10, -25 + tuck); ctx.lineTo(-10, -2); ctx.stroke();
      ctx.restore();
    },
  };

  Arcade.register('runner', ski);
})();
