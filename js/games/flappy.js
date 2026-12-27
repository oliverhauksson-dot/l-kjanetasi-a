/* Low Orbit (game id "flappy", so old scores, links and boards still work: it was Flappy first, then Sleigh Ride).
   Loaded on demand by js/arcade.js the first time the game is opened.
   The rules are still those of the old Flappy: tap to fly up, pass the gaps, a hit ends the flight.
   Only the look changed: a space shuttle flies through a space station. Every tenth gap is a gate that jumps to the next world.
   The pictures (images/flappy/) were made in 3D beforehand, so a phone only has to move them around. The first ones are
   fetched together with this file, the other worlds a little before they are needed. Until a picture is here, or without
   internet, a simple drawing of the same thing takes its place (see "Without the pictures").
   Runs that were recorded as Sleigh Ride still play back on Jurtu TV. So everything that decides the game (what update() does
   with by, vy, pipes and score, and one number from rand() for each gap, in their order) has to stay exactly as it is, or
   tape has to go up (README.md, "Jurtu TV"). */
(() => {
  const { ctx, rand, clamp, sfx, setScore, over, tween, cached, dropLayers, calm, seeded } = Arcade;

  // The flight is always W wide and H high: when a gap comes in depends on it, and a run on Jurtu TV has to play back the same.
  // On a phone held sideways (see wide()) the picture is wider than that. It shows the gaps long before and after the shuttle is there.
  // VW, VH: the size of the picture. VX: where the left side of the flight is in it.
  const W = 360, H = 480, FLOOR = H - 40, BX = 90, GAP = 140;
  let VW = W, VH = H, VX = 0;
  const COL = 52;    // How wide the station is, everywhere.
  const NEXT = 211;  // How far it is from one gap to the next, give or take a pixel.
  const LONG = 252;  // How long a piece of the station is in its picture: enough for the lowest and the highest gap.
  const EDGE = 14;   // Room around it in the picture, for the lights and the shadow.
  const SKY = 1100;  // How wide the picture of a world is. An upright phone shows a third of it, and flies along it slowly.
  const BEAM = 360;  // The beam along the bottom repeats after this many pixels.
  const ZONE = 10;   // Every tenth gap is a gate to the next world.
  const JUMP = 1.5;  // How long the jump to the next world takes, in seconds.
  const FONT = '"Archivo Wide", Archivo, Arial, sans-serif', TAU = Math.PI * 2;

  // at: the x in the picture that is worth seeing. hangs: what hangs in the sky there (x, y, size): no stars fly in front of it.
  // sun: where the sun is, if it can be seen. tint: what colour the light of this world gives the station. ground: only for the simple drawing.
  const WORLDS = [
    { id: 'earth', name: 'EARTH', text: 'the Earth', at: 822, hangs: [822, 262, 40], sun: [822, 262], tint: '', ground: ['#3f8fd6', '#0b2c63'] },
    { id: 'moon', name: 'THE MOON', text: 'the Moon', at: 806, hangs: [806, 176, 46], tint: 'rgba(40,46,66,.10)', ground: ['#8c8a86', '#3c3b3a'] },
    { id: 'mars', name: 'MARS', text: 'Mars', at: 806, hangs: [812, 170, 24], tint: 'rgba(128,52,16,.26)', ground: ['#c8622c', '#5a220f'] },
    { id: 'jupiter', name: 'JUPITER', text: 'Jupiter', at: 800, hangs: [806, 158, 28], tint: 'rgba(120,70,34,.17)', ground: ['#c98f5e', '#6d3c20'] },
    { id: 'saturn', name: 'SATURN', text: 'Saturn', at: 806, hangs: [806, 168, 112], tint: 'rgba(48,82,128,.16)', ground: ['#9fc0d8', '#33566f'] },
    { id: 'hole', name: 'BLACK HOLE', text: 'the black hole', at: 800, hangs: [806, 166, 128], tint: 'rgba(140,58,12,.30)', ground: ['#8a4a1e', '#2a1209'] },
  ];
  const worldOf = (n) => Math.floor(n / ZONE) % WORLDS.length; // Which world a gap is in. After the last one it starts over.
  const isGate = (n) => n % ZONE === ZONE - 1;

  /* ---------- Pictures ---------- */
  // Every picture is fetched once. It counts as here when the browser has unpacked it too, so the first drawing doesn't make the game stutter.
  const pics = {}, FIRST = ['earth.jpg', 'shuttle.webp', 'station.webp', 'beam.webp', 'boom.webp'];
  function fetchPic(name) {
    if (pics[name]) return;
    const i = pics[name] = new Image(); i.src = Arcade.root + 'images/flappy/' + name;
    i.decode().then(() => { i.here = true; }, () => { delete pics[name]; }); // It didn't come: it is asked for again at the next flight.
  }
  const pic = (name) => (pics[name] && pics[name].here ? pics[name] : null);
  FIRST.forEach(fetchPic);

  /* ---------- Sound ---------- */
  // The engines are made of noise. It has dice of its own: it must never take a number from Math.random, which decides
  // the gaps (a run recorded with the sound on has to play back the same with the sound off).
  let hiss = null;
  function noise(from, to, long, loud, type, sharp) {
    const ac = sfx.ac;
    if (!sfx.on || !ac || ac.state !== 'running') return;
    try {
      if (!hiss) {
        hiss = ac.createBuffer(1, Math.round(ac.sampleRate * 1.2), ac.sampleRate);
        const d = hiss.getChannelData(0), dice = seeded(1227);
        for (let i = 0; i < d.length; i++) d[i] = dice() * 2 - 1;
      }
      const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain();
      s.buffer = hiss; f.type = type; f.Q.value = sharp;
      f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + long);
      v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(loud, t + 0.03); v.gain.exponentialRampToValueAtTime(0.0001, t + long);
      s.connect(f); f.connect(v); v.connect(ac.destination); s.start(t); s.stop(t + long + 0.02);
    } catch (e) {}
  }
  const burnSound = () => { noise(900, 260, 0.34, 0.14, 'bandpass', 0.8); noise(160, 90, 0.34, 0.28, 'lowpass', 1); };
  const jumpSound = () => { noise(160, 2600, 1.1, 0.18, 'bandpass', 0.8); sfx.tone(98, 1.1, 'sine', 0.05, 392); };
  const crashSound = () => { noise(700, 60, 1, 0.38, 'lowpass', 1); };

  /* ---------- Drawing helpers ---------- */
  // Numbers that look random and are the same every time: for stars and dust. The dice belong to the gaps.
  const odd = (n) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };
  const soft = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // Puts a painted layer on whole pixels of the screen, and more of them beside it up to `to`. That keeps the letters on the
  // station sharp, and a computer without a graphics chip only has to copy, which is about five times faster.
  function put(layer, x, y, to = -1e9) {
    const k = layer.dpr; let X = Math.round(x * k);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    do { ctx.drawImage(layer, X, Math.round(y * k)); X += layer.width; } while (X < to * k);
    ctx.restore();
  }
  // A soft round light. It is added to what is there already, so call it with 'lighter' on.
  const light = (c, a) => cached('orbit-light' + c + a, 64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(' + c + ',' + a + ')'); r.addColorStop(0.3, 'rgba(' + c + ',' + a * 0.45 + ')'); r.addColorStop(1, 'rgba(' + c + ',0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  });
  const shine = (x, y, w, h, c, a = 1) => ctx.drawImage(light(c, a), x - w / 2, y - h / 2, w, h);
  // The glow of the sun. It is big, so it is painted at its full size: then drawing it is only adding, without scaling.
  const GLOW = 230, glow = () => cached('orbit-glow', GLOW, GLOW, (g) => {
    const m = GLOW / 2, r = g.createRadialGradient(m, m, 0, m, m, m); r.addColorStop(0, 'rgba(255,210,150,.6)'); r.addColorStop(0.32, 'rgba(255,210,150,.27)'); r.addColorStop(0.66, 'rgba(255,205,145,.08)'); r.addColorStop(1, 'rgba(255,200,140,0)');
    g.fillStyle = r; g.fillRect(0, 0, GLOW, GLOW);
  });
  // The spots a lens makes when the sun shines into it.
  const ghost = (c) => cached('orbit-ghost' + c, 64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(' + c + ',.35)'); r.addColorStop(0.75, 'rgba(' + c + ',.5)'); r.addColorStop(0.92, 'rgba(' + c + ',.9)'); r.addColorStop(1, 'rgba(' + c + ',0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  });
  const GHOSTS = [[0.55, 20, '120,200,255'], [0.95, 46, '255,190,120'], [1.4, 28, '150,255,210'], [1.75, 84, '110,150,255']]; // How far along the line, size, colour.
  function words(text, x, y, size, a, gap = 0) {
    ctx.save(); ctx.globalAlpha = a; ctx.font = '700 ' + size + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    if ('letterSpacing' in ctx) ctx.letterSpacing = gap + 'px';
    ctx.lineWidth = size * 0.2; ctx.strokeStyle = 'rgba(3,6,18,.34)'; ctx.strokeText(text, x + gap / 2, y);
    ctx.fillStyle = '#fff'; ctx.fillText(text, x + gap / 2, y); ctx.restore();
  }

  /* ---------- Without the pictures ----------
     The same scene drawn simply, for a slow line or no internet. */
  function plainSky(g, w, h, world) {
    const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#05070f'); s.addColorStop(1, '#101a34'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    const x = world.at - 260, r = 1180; g.beginPath(); g.arc(x, 312 + r, r, 0, TAU);
    const b = g.createLinearGradient(0, 300, 0, h); b.addColorStop(0, world.ground[0]); b.addColorStop(1, world.ground[1]); g.fillStyle = b; g.fill();
    if (world.sun) { g.fillStyle = '#fff4e0'; g.beginPath(); g.arc(...world.sun, 15, 0, TAU); g.fill(); }
  }
  function plainPiece(g, up, gate) {
    const m = g.createLinearGradient(EDGE, 0, EDGE + COL, 0); [['#6d7686', 0], ['#e4e8ee', 0.62], ['#9aa3b2', 1]].forEach(([c, k]) => m.addColorStop(k, c));
    g.fillStyle = m; g.fillRect(EDGE + 2, up ? 0 : EDGE + 8, COL - 4, LONG - 8);
    g.fillStyle = 'rgba(12,18,34,.55)'; for (let y = up ? LONG - 62 : EDGE + 54; y > 0 && y < LONG; y += up ? -46 : 46) g.fillRect(EDGE + 2, y, COL - 4, 5);
    g.fillStyle = '#1b2130'; g.fillRect(EDGE, up ? LONG - 14 : EDGE, COL, 14); g.fillStyle = gate ? '#6cc8ff' : up ? '#ff6a5e' : '#5dff9a'; g.fillRect(EDGE + 4, up ? LONG - 7 : EDGE + 3, COL - 8, 4);
  }
  function plainBeam(g) { g.fillStyle = '#232c3d'; g.fillRect(0, 6, BEAM, 42); g.fillStyle = '#8b95a7'; g.fillRect(0, 6, BEAM, 3); g.fillRect(0, 26, BEAM, 2); for (let x = 0; x < BEAM; x += 30) g.fillRect(x, 6, 2, 22); g.fillStyle = '#1d4ea6'; for (let x = 6; x < BEAM; x += 90) g.fillRect(x, 32, 76, 16); }
  function plainShuttle(turn) {
    ctx.save(); ctx.rotate(turn); ctx.fillStyle = '#eef2f7'; ctx.beginPath(); ctx.moveTo(38, 2); ctx.quadraticCurveTo(22, -8, 0, -8); ctx.lineTo(-30, -7); ctx.lineTo(-37, -14); ctx.lineTo(-31, 7); ctx.lineTo(18, 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1a2233'; ctx.fillRect(-30, 4, 52, 3); ctx.fillStyle = '#0c1a33'; ctx.fillRect(18, -6, 9, 4); ctx.restore();
  }

  /* ---------- The scene ---------- */
  const skyLayer = (i) => {
    const w = WORLDS[i], p = pic(w.id + '.jpg'), wide = Math.max(SKY, VW);
    return cached('orbit-sky-' + w.id + (p ? '' : '-plain'), wide, H, (g) => {
      if (p) { g.imageSmoothingQuality = 'high'; g.drawImage(p, 0, 0, wide, H); } else plainSky(g, wide, H, w);
      const top = g.createLinearGradient(0, 0, 0, 170); top.addColorStop(0, 'rgba(0,0,8,.42)'); top.addColorStop(1, 'rgba(0,0,8,0)'); g.fillStyle = top; g.fillRect(0, 0, wide, 170);
    });
  };
  // One long piece of the station, standing up from below or hanging from above (up). kind 0, 1 or 2, or 3 for the gate.
  const piece = (kind, up, i) => {
    const p = kind === 3 ? pic('gate.webp') : pic('station.webp'), w = WORLDS[i], wide = COL + 2 * EDGE, high = LONG + EDGE;
    return cached('orbit-piece' + kind + (up ? 'u' : 'd') + w.id + (p ? '' : '-plain'), wide, high, (g) => {
      if (!p) { plainPiece(g, up, kind === 3); return; }
      g.imageSmoothingQuality = 'high'; g.drawImage(p, ((kind % 3) * 2 + (up ? 1 : 0)) * 240, 0, 240, 798, 0, 0, wide, high);
      if (w.tint) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = w.tint; g.fillRect(0, 0, wide, high); }
    });
  };
  // What is needed soon is painted before, one thing per picture, so the flight never stutters. The browser puts painting off
  // until it is really used, so one pixel of it is used, where the sky covers it right after.
  let soon = [];
  const paintSoon = () => { if (soon.length) ctx.drawImage(soon.shift()(), 0, 0, 1, 1, 0, 0, 1, 1); };
  const station = (i) => [0, 1, 2, 3, 4, 5].map((n) => () => piece(n >> 1, n % 2 === 1, i));
  const tidy = (i) => dropLayers((key) => /^orbit-(sky|piece)/.test(key) && !key.includes(WORLDS[i].id)); // Only the world i stays in memory.
  const beamLayer = () => { const p = pic('beam.webp'); return cached('orbit-beam' + (p ? '' : '-plain'), BEAM, 48, (g) => { if (p) { g.imageSmoothingQuality = 'high'; g.drawImage(p, 0, 0, BEAM, 48); } else plainBeam(g); }); };
  // The field of light in a gate. It breaks when the shuttle has flown through.
  const field = () => cached('orbit-field', COL + 16, GAP, (g) => {
    const s = g.createLinearGradient(0, 0, COL + 16, 0); [[0, 0], [0.14, 0.75], [0.24, 0.20], [0.5, 0.10], [0.76, 0.20], [0.86, 0.75], [1, 0]].forEach(([k, a]) => s.addColorStop(k, 'rgba(90,180,255,' + a + ')'));
    g.fillStyle = s; g.fillRect(0, 0, COL + 16, GAP); g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.3)'; for (let y = 0; y < GAP; y += 4) g.fillRect(0, y, COL + 16, 1.6);
  });
  // The shuttle in nine poses, from nose up to nose down, 6 degrees apart. SPOTS: where its two engines are in each.
  const STEEP = -20, TURN = 6, SIZE = 0.9;
  const SPOTS = [[[-29.9, 12.3], [-32.9, 11.5]], [[-31.3, 8.5], [-34.0, 8.2]], [[-32.3, 4.7], [-34.8, 4.8]], [[-32.9, 0.7], [-35.2, 1.4]], [[-33.1, -3.3], [-35.3, -2.0]], [[-32.9, -7.2], [-35.2, -5.4]], [[-32.2, -11.1], [-34.6, -8.7]], [[-31.2, -14.8], [-33.8, -11.9]], [[-29.7, -18.3], [-32.7, -15.1]]];
  // Fire out of the two engines, longer right after a tap (k), and two short puffs under the belly that push the nose up.
  function flames(spots, angle, k, t) {
    const long = 13 + k * 30 + Math.sin(t * 61) * 2 + Math.sin(t * 97) * 1.5;
    for (const [x, y] of spots) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
      shine(-long * 0.42, 0, long * 1.9, 13 + k * 6, '40,120,255', 0.85); shine(-long * 0.24, 0, long * 1.05, 7 + k * 2, '170,225,255'); shine(-1, 0, 9, 7, '255,255,255');
      ctx.restore();
    }
    if (k > 0.25) { ctx.save(); ctx.rotate(angle); ctx.globalAlpha = k * 0.8; for (const x of [18, -14]) shine(x, 9 + (1 - k) * 14, 5 + (1 - k) * 12, 16 + (1 - k) * 12, '190,225,255', 0.7); ctx.restore(); }
  }
  // The light it leaves behind, along the way it came. Farther back the way gets rounder.
  function trail(game, x, y, long, colour, wide, a) {
    const P = game.path, last = P.length - 1, g = ctx.createLinearGradient(x, 0, x - long, 0);
    g.addColorStop(0, 'rgba(' + colour + ',' + a + ')'); g.addColorStop(0.45, 'rgba(' + colour + ',' + a * 0.42 + ')'); g.addColorStop(1, 'rgba(' + colour + ',0)');
    ctx.strokeStyle = g; ctx.lineWidth = wide; ctx.lineJoin = 'round'; ctx.lineCap = 'butt'; ctx.beginPath();
    for (let i = last; i >= 0; i -= 3) {
      const back = game.dist - P[i][0]; if (back > long) break;
      const r = Math.min(12, (last - i) >> 1, i), q = r >> 1, h = (P[i - r][1] + 2 * P[i - q][1] + 3 * P[i][1] + 2 * P[i + q][1] + P[i + r][1]) / 9;
      if (i === last) ctx.moveTo(x, h + y); else ctx.lineTo(x - back, h + y);
    }
    ctx.stroke();
  }

  const high = () => rand(70, H - 90 - GAP); // Where the next gap begins.

  Arcade.register('flappy', {
    W, H, color: 'var(--cyan)', title: 'Low Orbit', label: 'Score',
    tape: 1, // Runs can be recorded for Jurtu TV (see js/arcade.js). Raise the number when the rules or speeds change.
    intro: 'Tap to fire the engines and fly the shuttle through the space station. Every tenth gap is a gate to the next world.',
    hint: '<kbd>Space</kbd> <kbd>↑</kbd>, click or tap to fly up. <kbd>P</kbd> to pause',
    wide(r) { VH = r ? 460 : H; VW = r ? Math.round(VH * r) : W; VX = r ? Math.round(VW * 0.28) - BX : 0; this.W = VW; this.H = VH; },
    reset() {
      this.by = H / 2 - 40; this.vy = -300; this.pipes = []; this.score = 0; this.t = 0; this.dist = 0;
      // ahead: the next three gaps, which only a wide picture shows. gone: what flew out of the flight on the left.
      this.n = 0; this.ahead = [high(), high(), high()]; this.gone = [];
      // jumped: when the last jump began, and since: how far it had flown by then (at the start: long ago, and nothing).
      this.jet = { k: 0 }; this.path = []; this.jumped = -JUMP; this.since = 0; this.plus = null; this.hit = false;
      FIRST.forEach(fetchPic); tidy(0); soon = station(0);
    },
    flap() { this.vy = -400; burnSound(); this.jet = { k: 1 }; tween(this.jet, { k: 0 }, 520); },
    key(e, down) { if (down && !e.repeat && ['Space', 'ArrowUp', 'KeyW'].includes(e.code)) this.flap(); },
    press(down) { if (down) this.flap(); },
    update(dt) {
      this.t += dt; const sp = 150 + Math.min(this.score, 40) * 2; this.dist += sp * dt;
      this.vy = Math.min(this.vy + 1400 * dt, 600); this.by += this.vy * dt;
      const last = this.pipes[this.pipes.length - 1];
      if (!last || last.x < W - 190) {
        // slip: a wide picture showed this gap already, a pixel or two beside the place where it really comes in. That goes away on the way.
        this.pipes.push({ x: W + 20, gy: this.ahead.shift(), passed: false, n: this.n++, light: 0, slip: last ? last.x + last.slip + NEXT - W - 20 : 0 });
        this.ahead.push(high());
      }
      for (const p of this.gone) p.x -= sp * dt;
      for (const p of this.pipes) {
        p.x -= sp * dt; p.slip *= 1 - 4 * dt;
        if (!p.passed && p.x + COL < BX) { p.passed = true; this.score++; setScore(this.score); this.through(p); }
      }
      while (this.pipes.length && this.pipes[0].x <= -60) this.gone.push(this.pipes.shift());
      while (this.gone.length && this.gone[0].x < -VX - 80) this.gone.shift();
      this.path.push([this.dist, this.by]); while (this.path[0][0] < this.dist - 230) this.path.shift();
      const r = 11;
      if (this.by + r > FLOOR || this.by - r < 0) { this.crash(); return; }
      for (const p of this.pipes) if (BX + r > p.x && BX - r < p.x + COL && (this.by - r < p.gy || this.by + r > p.gy + GAP)) { this.crash(); return; }
    },
    // One gap further. Looks and sounds only: the lights of the station flash, and after a gate the next world begins.
    through(p) {
      p.light = 1; tween(p, { light: 0 }, 900); this.plus = { y: this.by, way: this.vy < -60 ? 1 : -1, k: 0 }; tween(this.plus, { k: 1 }, 800);
      // The next world is fetched and painted long before the jump.
      const n = this.score % ZONE, next = worldOf(this.score + ZONE - n);
      if (n === 2) { tidy(worldOf(this.score)); fetchPic('gate.webp'); fetchPic(WORLDS[next].id + '.jpg'); }
      if (n === 6) soon = [() => skyLayer(next), () => piece(3, true, worldOf(this.score)), () => piece(3, false, worldOf(this.score)), ...station(next)];
      if (n) { sfx.tone(1319, 0.1, 'sine', 0.03, 1568); return; }
      this.jumped = this.t; this.since = this.dist; jumpSound();
    },
    crash() {
      this.hit = true; crashSound(); const w = worldOf(this.score), far = this.score < ZONE ? '' : (this.score < ZONE * WORLDS.length ? ' and got to ' : ' and got back to ') + WORLDS[w].text;
      over(this.score, 'You flew through ' + this.score + ' gap' + (this.score === 1 ? '' : 's') + far + '.');
    },
    draw() {
      paintSoon();
      const { dist } = this, still = calm(), t = still ? 0 : this.t, now = worldOf(this.score), jump = clamp((this.t - this.jumped) / JUMP, 0, 1);
      // The world, and during a jump the old one that fades away and the new one that comes. It passes by slowly.
      const seen = (i, k) => clamp(WORLDS[i].at - VW * 0.655 + (k - 0.5) * 96, 0, Math.max(SKY, VW) - VW), k = clamp((dist - this.since) / (ZONE * NEXT), 0, 1);
      let sx = seen(now, k), there = 1;
      if (jump < 1) {
        const was = worldOf(this.score - 1), a = 1 - soft(0.05, 0.45, jump); there = soft(0.4, 0.95, jump);
        ctx.fillStyle = '#04060f'; ctx.fillRect(0, 0, VW, VH);
        if (a > 0) { ctx.globalAlpha = a; put(skyLayer(was), -seen(was, 1), 0); }
        if (there > 0) { ctx.globalAlpha = there; put(skyLayer(now), -sx, 0); }
        ctx.globalAlpha = 1;
      } else put(skyLayer(now), -sx, 0);
      this.stars(sx, WORLDS[now], still ? 0 : Math.sin(Math.PI * clamp(jump * 1.25, 0, 1)));

      // The station. sun: how much of the sun is not behind it.
      const s = WORLDS[now].sun, lx = s ? s[0] - sx : 0, ly = s ? s[1] : 0; let sun = 1;
      const tower = (p, x) => {
        const X = VX + x, w = worldOf(p.n), gate = isGate(p.n), kind = gate ? 3 : p.n % 3;
        if (X - EDGE > VW || X + COL + EDGE < 0) return;
        if (s && (ly < p.gy || ly > p.gy + GAP)) sun = Math.min(sun, clamp((Math.abs(X + COL / 2 - lx) - 20) / 16, 0, 1));
        put(piece(kind, true, w), X - EDGE, p.gy - LONG); put(piece(kind, false, w), X - EDGE, p.gy + GAP - EDGE);
        const flash = p.light || 0; if (!gate && !flash) return;
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        if (gate) {
          const a = p.passed ? flash : 0.62 + Math.sin(t * 5) * 0.12;
          if (a > 0) { ctx.globalAlpha = Math.min(1, a); ctx.drawImage(field(), X - 8, p.gy, COL + 16, GAP); for (let i = 0; i < 3; i++) shine(X + COL / 2, p.gy + (t * 70 + i * 47) % GAP, COL + 22, 12, '120,205,255', 0.55); if (p.passed) shine(X + COL / 2, p.gy + GAP / 2, 60 + (1 - a) * 260, GAP * 1.6, '110,190,255', 0.8); }
        } else { ctx.globalAlpha = flash; for (const y of [p.gy - 5, p.gy + GAP + 5]) shine(X + COL / 2, y, 90, 34, '80,255,150'); }
        ctx.restore();
      };
      for (const p of this.gone) tower(p, p.x);
      for (const p of this.pipes) tower(p, p.x + p.slip);
      if (VW > W) { const p = this.pipes[this.pipes.length - 1]; let x = p ? p.x + p.slip : W + 20 - NEXT; this.ahead.forEach((gy, i) => tower({ gy, n: this.n + i }, x += NEXT)); }
      put(beamLayer(), -(dist % BEAM), 434, VW);
      if (s) this.glare(lx, ly, sun, there);

      // Dust that rushes by, more of it the faster it goes.
      ctx.fillStyle = 'rgba(190,220,255,.26)';
      for (let i = 0; i < (6 + Math.min(this.score, 40) / 3) * VW / W; i++) ctx.fillRect(VW + 60 - (dist * (1.4 + odd(i) * 0.8) + i * 97) % (VW + 160), 10 + odd(i + 3) * (FLOOR - 30), 10 + odd(i + 6) * 34, 1);
      this.shuttle(t, still);
      this.signs(now, dist ? this.t - Math.max(0, this.jumped) - (this.jumped > 0 ? 0.5 : 0) : 1);
    },
    // Stars, the near ones faster than the far ones. In a jump (warp) they turn into long lines.
    stars(sx, world, warp) {
      const [hx, hy, hr] = world.hangs, dot = cached('orbit-star', 8, 8, (g) => { const r = g.createRadialGradient(4, 4, 0, 4, 4, 4); r.addColorStop(0, '#fff'); r.addColorStop(0.3, 'rgba(255,255,255,.85)'); r.addColorStop(1, 'rgba(200,220,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 8, 8); });
      ctx.save(); ctx.fillStyle = '#cfe2ff';
      for (let i = 0; i < 40 * VW / W; i++) {
        const x = VW + 4 - (this.dist * (0.05 + odd(i) * 0.09) + odd(i * 3) * 4000) % (VW + 8), y = odd(i * 7) * 246, s = 1.6 + odd(i + 4) ** 3 * 3;
        if (Math.hypot(x + sx - hx, y - hy) < hr + 6) continue;
        ctx.globalAlpha = 0.3 + odd(i + 9) * 0.6; ctx.drawImage(dot, x - s / 2, y - s / 2, s, s);
      }
      if (warp > 0.02) for (let i = 0; i < 70 * VW / W; i++) {
        const v = 2.2 + odd(i + 50) * 5, x = VW + 200 - (this.dist * v + odd(i * 5) * 4000) % (VW + 400), y = odd(i * 11) * FLOOR;
        ctx.globalAlpha = warp * (0.15 + odd(i + 70) * 0.55); ctx.fillRect(x, y, (30 + odd(i + 90) * 150) * warp, 1 + odd(i + 30));
      }
      ctx.restore();
    },
    // The sun shines over everything in front of it, and into the lens. Less so when the station stands in the way.
    glare(x, y, sun, there) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (0.25 + 0.75 * sun) * there; put(glow(), x - GLOW / 2, y - GLOW / 2);
      if (sun > 0) {
        ctx.globalAlpha = sun * there; shine(x, y, 420, 5, '255,226,190', 0.8);
        const dx = VW * 0.46 - x, dy = VH * 0.42 - y; ctx.globalAlpha = 0.075 * sun * there;
        for (const [k, r, c] of GHOSTS) ctx.drawImage(ghost(c), x + dx * k * 2 - r / 2, y + dy * k * 2 - r / 2, r, r);
      }
      ctx.restore();
    },
    shuttle(t, still) {
      // Before the first tap it hangs there, moving gently.
      const waits = !this.dist, clock = waits && !still ? performance.now() / 1000 : t, X = VX + BX, Y = this.by + (waits && !still ? Math.sin(clock * 2.4) * 5 : 0);
      const angle = waits ? -2 : clamp(this.vy / 1500, -0.27, 0.44) * 360 / TAU, i = clamp(Math.round((angle - STEEP) / TURN), 0, 8), pose = STEEP + i * TURN, rest = (angle - pose) * TAU / 360, p = pic('shuttle.webp');
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      if (this.path.length > 2) { trail(this, X - 32, Y - this.by + 1, 190, '70,150,255', 5, 0.34); trail(this, X - 32, Y - this.by + 1, 120, '190,230,255', 1.8, 0.55); }
      ctx.restore(); ctx.save(); ctx.translate(X - 3, Y); ctx.rotate(rest); ctx.scale(SIZE, SIZE);
      if (!this.hit) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; flames(SPOTS[i], pose * TAU / 360, this.jet.k, clock); ctx.restore(); }
      if (p) ctx.drawImage(p, i * 330, 0, 330, 252, -55, -42, 110, 84); else plainShuttle(pose * TAU / 360);
      if (this.hit) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; shine(4, 0, 320, 320, '255,150,60', 0.8); ctx.restore();
        const b = pic('boom.webp'); if (b) ctx.drawImage(b, -76, -80, 160, 160);
      }
      ctx.restore();
    },
    // The name of the world, before the first tap and after every jump, and the +1. age: how long the name has been there, in seconds.
    signs(now, age) {
      const a = soft(0, 0.5, age) * (1 - soft(2.4, 3, age));
      if (a > 0) {
        const x = VW > W ? VX + 205 : VW / 2, y = VH * 0.215; words('WORLD ' + (now + 1), x, y - 24, 9, a * 0.85, 4); words(WORLDS[now].name, x, y, 25, a, 2);
        ctx.save(); ctx.globalAlpha = a * 0.7; ctx.fillStyle = '#fff'; const l = 96 * soft(0.1, 0.9, age); ctx.fillRect(x - l / 2, y + 20, l, 1); ctx.restore();
      }
      if (this.plus && this.plus.k < 1) words('+1', VX + BX, this.plus.y + this.plus.way * (34 + this.plus.k * 26), 15, 1 - soft(0.55, 1, this.plus.k)); // It goes the other way than the shuttle.
    },
  });
})();
