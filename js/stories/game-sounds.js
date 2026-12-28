/* The buttons on the page "How a game makes its own sounds" (stories/game-sounds.html).
   Every number below is copied from the game it belongs to, so a button here sounds like the game does. The file with the
   real thing stands above each part. If a sound changes there, change it here and in the text of the page too. */
(() => {
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), rand = (a, b) => a + Math.random() * (b - a);
  let ac = null, out = null, hissBuf = null;

  /* ---------- The browser's sound machine ----------
     Browsers stay quiet until the reader taps or presses a key, so this runs inside every press. */
  function ready() {
    try {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        out = ac.createGain(); out.gain.value = 2.5; // In a game many sounds play at once. Alone on a page each has to be louder.
        const soft = ac.createDynamicsCompressor(); out.connect(soft); soft.connect(ac.destination);
        hissBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); // One second of random numbers: the noise that Pool and Hot Dog Rush use.
        const d = hissBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ac.state !== 'running') { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); }
      return true;
    } catch (e) { return false; }
  }
  function osc(type, f, t, end, to, slide) {
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + slide);
    o.start(t); o.stop(end); return o;
  }
  function hissFrom(kind, f, q, t, end, to, slide, from = 0) {
    const s = ac.createBufferSource(), flt = ac.createBiquadFilter();
    s.buffer = hissBuf; s.loop = true; flt.type = kind; flt.Q.value = q; flt.frequency.setValueAtTime(f, t);
    if (to) flt.frequency.exponentialRampToValueAtTime(to, t + slide);
    s.connect(flt); s.start(t, from); s.stop(end); return flt;
  }

  /* ---------- The sounds many games share: sfx in js/arcade.js ---------- */
  function tone(f, d, type = 'square', vol = 0.05, to = 0, at = 0) {
    const t = ac.currentTime + at, g = ac.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    osc(type, f, t, t + d + 0.02, to, d).connect(g); g.connect(out);
  }
  /* ---------- Pool: snd in js/games/pool.js ---------- */
  function burst(freq, q, dur, vol, kind = 'bandpass', at = 0) {
    const t = ac.currentTime + at, g = ac.createGain();
    g.gain.setValueAtTime(Math.min(vol, 0.5), t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    hissFrom(kind, freq, q, t, t + dur + 0.02, 0, 0, Math.random() * 0.2).connect(g); g.connect(out);
  }
  const ball = (v) => { burst(rand(3200, 4100), 9, 0.05, 0.08 + v * 0.08); tone(rand(2600, 3000), 0.025, 'sine', Math.min(0.06, 0.01 + v * 0.012)); };
  /* ---------- Hot Dog Rush: snd in js/games/hotdog.js ---------- */
  const LOUD = 1.7;
  function env(vol, dur, t, rise = 0.006) {
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * LOUD, t + rise);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur); g.connect(out); return g;
  }
  function note(f, dur, type, vol, at = 0, to = 0) { const t = ac.currentTime + at; osc(type, f, t, t + dur + 0.02, to, dur).connect(env(vol, dur, t)); }
  function hiss(dur, vol, kind, f, at = 0) { const t = ac.currentTime + at; hissFrom(kind, f, kind === 'bandpass' ? 1.3 : 0.7, t, t + dur + 0.02).connect(env(vol, dur, t, 0.01)); }

  /* Each sound: what a press plays, and the lines (or, for noise, the clouds) of its picture:
     [from, to] in seconds and [low, high] or [start, end] in shakes a second. A cloud also says how many dots and how big. */
  const WIN = [523, 659, 784, 1047];
  const SOUNDS = {
    point: { play() { tone(880, 0.07); }, lines: [[0, 0.07, 880, 880]] },
    hit: { play() { tone(220, 0.05, 'triangle', 0.08); }, lines: [[0, 0.05, 220, 220]] },
    shoot: { play() { tone(1200, 0.1, 'sawtooth', 0.03, 300); }, lines: [[0, 0.1, 1200, 300]] },
    lose: { play() { tone(300, 0.5, 'sawtooth', 0.05, 60); }, lines: [[0, 0.5, 300, 60]] },
    win: { play() { WIN.forEach((f, i) => tone(f, 0.12, 'square', 0.05, 0, i * 0.11)); }, lines: WIN.map((f, i) => [i * 0.11, i * 0.11 + 0.1, f, f]) },
    soft: { play() { ball(0.5); }, clouds: [[0, 0.05, 3200, 4100, 0.4, 1.1]], lines: [[0, 0.025, 2800, 2800]] },
    hard: { play() { ball(5); }, clouds: [[0, 0.05, 2900, 4500, 1.1, 2.3]], lines: [[0, 0.025, 2800, 2800]] },
    rail: { play() { burst(260, 1.2, 0.09, 0.3, 'lowpass'); }, clouds: [[0, 0.09, 50, 260, 0.9]] },
    pot: {
      play() { burst(140, 1.5, 0.22, 0.4, 'lowpass'); burst(900, 3, 0.06, 0.07, 'bandpass', 0.11); burst(700, 3, 0.05, 0.05, 'bandpass', 0.11); },
      clouds: [[0, 0.22, 50, 140, 1], [0.11, 0.17, 600, 1050, 0.6]],
    },
    gull: {
      play() { for (let i = 0; i < 3; i++) { note(1250, 0.09, 'sawtooth', 0.045, i * 0.17, 1750); note(1750, 0.1, 'sawtooth', 0.045, i * 0.17 + 0.08, 950); } },
      lines: [0, 1, 2].flatMap((i) => [[i * 0.17, i * 0.17 + 0.08, 1250, 1750], [i * 0.17 + 0.08, i * 0.17 + 0.16, 1750, 950]]),
    },
    ufo: {
      play() { for (let i = 0; i < 4; i++) note(380, 0.16, 'sine', 0.08, i * 0.15, i % 2 ? 420 : 900); },
      lines: [0, 1, 2, 3].map((i) => [i * 0.15, i * 0.15 + 0.14, 380, i % 2 ? 420 : 900]),
    },
    crab: {
      play() { for (let i = 0; i < 6; i++) hiss(0.03, 0.13, 'bandpass', i % 2 ? 2600 : 3400, i * 0.09); },
      clouds: [0, 1, 2, 3, 4, 5].map((i) => [i * 0.09, i * 0.09 + 0.03, (i % 2 ? 2600 : 3400) * 0.72, (i % 2 ? 2600 : 3400) * 1.35, 0.9]),
    },
    squirt: { hold: true, clouds: [[0, 0.58, 0, 0, 0.8]] },
  };

  /* ---------- The little pictures: time goes to the right, high notes are up ---------- */
  // The pictures of one part of the page share one length, so a short sound also looks short next to a long one.
  const PW = 200, PH = 84;
  const py = (f) => PH - 10 - (Math.log2(clamp(f, 50, 6400) / 50) / 7) * (PH - 20);
  function picture(s, long) {
    const px = (t) => 10 + (t / long) * (PW - 20); let seed = 11; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, el = [];
    for (const f of [100, 400, 1600]) el.push(`<path class="grid" d="M10 ${py(f).toFixed(1)}H${PW - 10}"/>`);
    for (const [a, b, lo, hi, much, big = 1.6] of s.clouds || []) {
      const n = Math.round(clamp(((b - a) / long) * 320, 34, 190) * much);
      for (let i = 0; i < n; i++) {
        const k = r(), t = a + k * (b - a), mid = 700 + k * 1500, f = lo ? lo * Math.pow(hi / lo, r()) : mid * Math.pow(2, (r() + r() - 1) * 0.7);
        el.push(`<circle class="dot" cx="${px(t).toFixed(1)}" cy="${py(f).toFixed(1)}" r="${big}" opacity="${(lo ? 1 - k * 0.75 : 0.85).toFixed(2)}"/>`);
      }
    }
    for (const [a, b, f0, f1] of s.lines || []) el.push(`<path class="line" d="M${px(a).toFixed(1)} ${py(f0).toFixed(1)}L${px(b).toFixed(1)} ${py(f1).toFixed(1)}"/>`);
    el.push(`<text class="len" x="${PW - 8}" y="14" text-anchor="end">${long} s</text>`);
    return `<svg viewBox="0 0 ${PW} ${PH}" aria-hidden="true">${el.join('')}</svg>`;
  }
  for (const b of $$('.snd')) {
    const s = SOUNDS[b.dataset.snd]; if (!s) continue;
    b.insertAdjacentHTML('afterbegin', picture(s, Number(b.parentElement.dataset.long)));
    if (s.hold) { holdToSquirt(b); continue; }
    let off = 0;
    b.addEventListener('click', () => {
      if (!ready()) return;
      s.play(); clearTimeout(off); b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
      off = setTimeout(() => b.classList.remove('on'), 640);
    });
  }

  /* ---------- The mustard: it goes on for as long as it is held, and gets higher along the way ---------- */
  function holdToSquirt(b) {
    let sq = null, timer = 0, k = 0;
    const stop = () => { clearInterval(timer); timer = 0; b.classList.remove('on'); if (sq) sq.g.gain.setTargetAtTime(0, ac.currentTime, 0.03); };
    const start = () => {
      if (timer || !ready()) return;
      if (!sq) {
        const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain();
        s.buffer = hissBuf; s.loop = true; q.type = 'bandpass'; q.Q.value = 2.4; g.gain.value = 0; s.connect(q); q.connect(g); g.connect(out); s.start(); sq = { q, g };
      }
      k = 0; b.classList.add('on');
      timer = setInterval(() => {
        k += 1 / 60 / 1.1; if (k > 1) { stop(); return; }
        const t = ac.currentTime; sq.q.frequency.setTargetAtTime(700 + k * 1500, t, 0.02); sq.g.gain.setTargetAtTime((0.13 + 0.05 * Math.sin(t * 60)) * LOUD, t, 0.015);
      }, 1000 / 60);
    };
    b.addEventListener('pointerdown', start); ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach((e) => b.addEventListener(e, stop));
    b.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start(); } });
    b.addEventListener('keyup', stop);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    b.addEventListener('click', (e) => { if (e.detail === 0 && !timer) { start(); setTimeout(stop, 700); } }); // A screen reader presses without a finger.
    addEventListener('pagehide', stop);
  }

  /* ---------- The engine: engineSound() in js/games/gp.js ---------- */
  const VTOP = 66.5, GEARS = 6, GEAR_V = VTOP / 5.8;
  const engine = $('#engine'), speed = $('#speed'), key = $('#key');
  let eng = null, running = false;
  function engineAt(kmh) {
    const v = kmh / 3.6, gear = clamp(1 + Math.floor(v / GEAR_V), 1, GEARS);
    const g = v < 1 ? 0 : gear === GEARS ? Math.min(1, (v - GEAR_V * (GEARS - 1)) / (VTOP - GEAR_V * (GEARS - 1))) : (v / GEAR_V) % 1;
    const rev = 0.25 + g * 0.75;
    return { gear, rev, hz: 70 + rev * 260 + gear * 8 };
  }
  function drive() {
    const e = engineAt(Number(speed.value));
    $('#kmh').textContent = speed.value; $('#gear').textContent = e.gear;
    const half = Math.round(e.hz / 2); $('#hz').textContent = `${half * 2} + ${half}`; engine.style.setProperty('--rev', ((e.rev - 0.25) / 0.75).toFixed(3));
    if (!eng) return;
    const t = ac.currentTime;
    eng.a.frequency.setTargetAtTime(e.hz, t, 0.03); eng.b.frequency.setTargetAtTime(e.hz / 2, t, 0.03);
    eng.f.frequency.setTargetAtTime(700 + e.rev * 1600, t, 0.05); eng.g.gain.setTargetAtTime(running ? 0.018 : 0, t, 0.05);
  }
  function engineOn(yes) {
    if (yes && !ready()) return;
    if (yes && !eng) {
      const g = ac.createGain(), f = ac.createBiquadFilter(), a = ac.createOscillator(), b = ac.createOscillator();
      a.type = 'sawtooth'; b.type = 'square'; f.type = 'lowpass'; f.frequency.value = 1400; g.gain.value = 0;
      a.connect(f); b.connect(f); f.connect(g); g.connect(out); a.start(); b.start(); eng = { g, f, a, b };
    }
    running = yes; if (yes) songOff();
    key.textContent = yes ? 'Stop the engine' : 'Start the engine'; engine.classList.toggle('on', yes); drive();
  }
  key.addEventListener('click', () => engineOn(!running));
  speed.addEventListener('input', () => { if (!running) engineOn(true); else drive(); });
  drive();

  /* ---------- The song: SONGS, DRUMS and music in js/games/rhythm.js ----------
     First Beat, the first level: 28 bars at 118 beats a minute. JUMPS are the level's jumps, counted in 16th notes. */
  const SONG = { root: 45, scale: [0, 2, 3, 5, 7, 8, 10], prog: [0, 5, 3, 4], bass: '1...1...1...1.8.', lead: 'square' };
  const DRUMS = { k: 'x...x...x...x...', s: '....c.......c...', h: '..x...x...x...x.', o: '..............o.' };
  const JUMPS = [32, 48, 64, 72, 88, 96, 112, 120, 128, 136, 144, 160, 176, 200, 208, 224, 240, 248, 256, 264, 288, 292, 304, 312, 320, 328, 344, 352, 360, 372, 376, 384, 400, 408];
  const BARS = 28, FIRST = 2, STEP = 60 / 118 / 4; // The song starts at bar 2 here: the first two bars are only a quiet run-up.
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const chord = (deg, base) => [0, 2, 4].map((k) => base + SONG.scale[(deg + k) % 7] + 12 * Math.floor((deg + k) / 7));
  const songBox = $('#song'), playBtn = $('#play'), rows = {}, loud = {};
  let bus = null, songOut = null, clock = 0, next = 0, when = 0, queue = [], frame = 0, shownBar = -1;

  const swell = (g, t, peak, a, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  const part = (name) => { const g = ac.createGain(); g.connect(loud[name]); return g; };
  function drum(name, t, kind, f, q, peak, d) { const g = part(name); swell(g, t, peak, 0.001, d); hissFrom(kind, f, q, t, t + d + 0.05, 0, 0, Math.random() * 0.5).connect(g); }
  const PLAY = {
    kick(t) { const g = part('kick'); swell(g, t, 0.9, 0.002, 0.3); osc('sine', 150, t, t + 0.35, 42, 0.13).connect(g); },
    clap(t) { for (let i = 0; i < 3; i++) drum('clap', t + i * 0.011, 'bandpass', 1400, 1.2, i === 2 ? 0.5 : 0.3, i === 2 ? 0.15 : 0.02); },
    hat(t, v, open) { drum('hat', t, 'highpass', 7600, 0.7, (open ? 0.12 : 0.09) * v, open ? 0.16 : 0.035); },
    bass(t, m, d) {
      const g = part('bass'), f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 6; f.frequency.setValueAtTime(1300, t); f.frequency.exponentialRampToValueAtTime(180, t + d);
      swell(g, t, 0.24, 0.004, d); osc('sawtooth', mtof(m), t, t + d + 0.05).connect(f); f.connect(g);
    },
    chords(t, notes, d, v) {
      const g = part('chords'), f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 0.5;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05 * v, t + d * 0.25); g.gain.linearRampToValueAtTime(0.04 * v, t + d * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + d);
      f.connect(g); for (const m of notes) for (const det of [-7, 7]) { const o = osc('sawtooth', mtof(m), t, t + d + 0.05); o.detune.value = det; o.connect(f); }
    },
    tune(t, m) {
      const g = part('tune'), f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(1400, t + 0.25);
      swell(g, t, 0.075, 0.003, 0.28); for (const det of [0, 9]) { const o = osc(SONG.lead, mtof(m), t, t + 0.32); o.detune.value = det; o.connect(f); } f.connect(g);
    },
  };
  // How full the song is in a bar, like in the game: 1 = only kick, hat and bass, 2 = the verse, 3 = the chorus.
  const fullness = (bar) => (bar < 2 || bar >= BARS - 2 ? 1 : bar >= BARS - 10 ? 3 : ((bar - 2) >> 3) % 2 ? 3 : 2);
  function notesAt(n) {
    const bar = Math.floor(n / 16), s = n % 16, full = fullness(bar), deg = SONG.prog[bar % 4], j = JUMPS.indexOf(n), ch = chord(deg, SONG.root + 24);
    return {
      full, kick: DRUMS.k[s] === 'x', clap: full >= 2 && DRUMS.s[s] === 'c', hat: DRUMS.h[s] === 'x', open: full >= 3 && DRUMS.o[s] === 'o',
      bass: SONG.bass[s] !== '.' ? SONG.root - 12 + SONG.scale[deg % 7] + (SONG.bass[s] === '8' ? 12 : 0) : 0,
      chords: s === 0 && full >= 2 ? chord(deg, SONG.root + 12) : null, v: full >= 3 ? 1 : 0.55,
      tune: j >= 0 ? ch[j % 3] + (j % 6 >= 3 ? 12 : 0) : 0,
    };
  }
  function sound(n, t) {
    const a = notesAt(n);
    if (a.kick) PLAY.kick(t); if (a.clap) PLAY.clap(t); if (a.hat) PLAY.hat(t, a.full >= 2 ? 1 : 0.6); if (a.open) PLAY.hat(t, 0.8, true);
    if (a.bass) PLAY.bass(t, a.bass, STEP * 4 * 0.45); if (a.chords) PLAY.chords(t, a.chords, STEP * 16, a.v); if (a.tune) PLAY.tune(t, a.tune);
  }
  for (const r of $$('.row', songBox)) {
    const name = r.dataset.part, b = $('button', r); rows[name] = { b, cells: [] };
    const box = document.createElement('div'); box.className = 'cells'; box.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 16; i++) { const c = document.createElement('i'); box.append(c); rows[name].cells.push(c); }
    r.append(box);
    b.addEventListener('click', () => {
      const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on);
      if (loud[name]) loud[name].gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, 0.01);
    });
  }
  // The squares of one bar: lit where the part plays a note.
  function showBar(bar) {
    if (bar === shownBar) return; shownBar = bar;
    const all = Array.from({ length: 16 }, (_, s) => notesAt(bar * 16 + s));
    for (const name in rows) rows[name].cells.forEach((c, s) => c.classList.toggle('x', name === 'chords' ? !!all[0].chords : name === 'hat' ? all[s].hat || all[s].open : !!all[s][name]));
  }
  function paint() {
    frame = requestAnimationFrame(paint);
    while (queue.length && queue[0].t <= ac.currentTime) {
      const n = queue.shift().n; showBar(Math.floor(n / 16));
      for (const name in rows) rows[name].cells.forEach((c, s) => c.classList.toggle('now', s === n % 16));
      if (n === BARS * 16 - 1) setTimeout(songOff, STEP * 1000 + 300);
    }
  }
  function songOn() {
    if (!ready()) return;
    engineOn(false);
    if (!songOut) {
      const soft = ac.createDynamicsCompressor(); soft.threshold.value = -14; soft.ratio.value = 4; soft.attack.value = 0.003; soft.release.value = 0.2;
      songOut = ac.createGain(); songOut.gain.value = 0.9; songOut.connect(soft); soft.connect(ac.destination);
    }
    bus = ac.createGain(); bus.gain.value = 0.5; bus.connect(songOut); // Softer than in the game, or it would drown the buttons above it.
    for (const name in rows) { loud[name] = ac.createGain(); loud[name].gain.value = rows[name].b.getAttribute('aria-pressed') === 'true' ? 1 : 0; loud[name].connect(bus); }
    next = FIRST * 16; when = ac.currentTime + 0.12; queue = [];
    const plan = () => { while (next < BARS * 16 && when < ac.currentTime + 0.2) { sound(next, when); queue.push({ n: next, t: when }); next++; when += STEP; } };
    plan(); clock = setInterval(plan, 40); paint();
    playBtn.textContent = 'Stop the song'; songBox.classList.add('on');
  }
  function songOff() {
    if (!bus) return;
    clearInterval(clock); cancelAnimationFrame(frame); const old = bus; bus = null; queue = [];
    old.gain.setTargetAtTime(0, ac.currentTime, 0.03); setTimeout(() => old.disconnect(), 400);
    for (const name in rows) { delete loud[name]; rows[name].cells.forEach((c) => c.classList.remove('now')); }
    playBtn.textContent = 'Play the song'; songBox.classList.remove('on');
  }
  playBtn.addEventListener('click', () => (bus ? songOff() : songOn()));
  showBar(FIRST + 8);
  // Nothing goes on playing on a page nobody looks at.
  document.addEventListener('visibilitychange', () => { if (document.hidden) { songOff(); if (running) engineOn(false); } });

  window.SOUNDTEST = { SOUNDS, engineAt, notesAt, JUMPS, songOn, songOff, engineOn, state: () => ({ song: !!bus, running, ctx: ac && ac.state }) }; // For the test script.
})();
