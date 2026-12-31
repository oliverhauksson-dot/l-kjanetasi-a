/* Reaction Chain (game id "reactionchain"). Loaded on demand by js/arcade.js the first time the game is opened.
   Jurtu says a chain of words and you say it back: tap the same words in the same order. Every round the chain gets one word
   longer, and from the fourth word on Jurtu tries to trick you:
   - RULES stay for a while and are shown above the buttons. "YES means NO": he says YES, you tap NO. "UP and DOWN swap": he
     says UP, you tap DOWN, and the other way round. "Skip MOO": he says MOO, you don't tap it. "TACO twice": he says TACO, you
     tap it two times. A word that has a rule is never what another rule points to, so there is always exactly one right answer
     (see newRule() and answer()).
   - SURPRISES are for a round or two: the buttons change places, the colours lie (the words don't), he says a word that
     doesn't count ("Just kidding!"), he only says the new word and you do the rest from memory, or the lights go out and you
     have to know where the buttons are.
   - NEW WORDS: MOO and BANANA, later WOOF and TACO.
   What comes when is in trickFor(). You have three hearts. A wrong word, or a fuse that burns out, costs one, and then Jurtu
   says the same chain again. The score is the longest chain you got right.
   No leaderboard: anybody could write the words down while he says them. */
(() => {
  'use strict';
  const { clamp, sfx, cached, shuffle, setScore, over, calm } = Arcade;

  /* ---------- The words ----------
     t: what is on the button, c: its colour, d: the dark side of it, key: its key on a keyboard (its first letter). */
  const WORDS = {
    yes: { t: 'YES', c: '#2fcf66', d: '#12803a', key: 'KeyY' },
    no: { t: 'NO', c: '#ff4658', d: '#ad1730', key: 'KeyN' },
    up: { t: 'UP', c: '#3c9dff', d: '#1659b8', key: 'KeyU' },
    down: { t: 'DOWN', c: '#9b5cff', d: '#5a26b8', key: 'KeyD' },
    moo: { t: 'MOO', c: '#ff86c8', d: '#c23a86', key: 'KeyM' },
    banana: { t: 'BANANA', c: '#ffd02e', d: '#b98200', key: 'KeyB' },
    woof: { t: 'WOOF', c: '#c07c50', d: '#74401f', key: 'KeyW' },
    taco: { t: 'TACO', c: '#ff8a34', d: '#b84f06', key: 'KeyT' },
  };
  const FIRST = ['yes', 'no', 'up', 'down'], LATER = [['moo', 'banana'], ['woof', 'taco']];
  const T = (w) => WORDS[w].t;

  /* ---------- How hard it is ---------- n: how long the chain is. */
  const HEARTS = 3, HEART_EVERY = 10; // A lost heart comes back at a chain of 10, 20, 30...
  const GAP = 0.09; // Seconds of silence between two words.
  const sayTime = (n) => clamp(0.6 - 0.022 * (n - 1), 0.34, 0.6); // Seconds for one word.
  const fuseTime = (n) => (n < 3 ? 0 : Math.max(2.4, 5 - 0.13 * (n - 3))); // Seconds you have for every tap. 0: no fuse yet.
  const mostRules = (n) => (n < 14 ? 2 : 3);
  // The first rule comes at 4 and new words at 6 and 12. From 7 on it goes round: a surprise, a rule, a round without a trick.
  const trickFor = (n) => (n === 4 ? 'rule' : n === 6 || n === 12 ? 'words' : n < 7 ? '' : ['', 'surprise', 'rule'][n % 3]);
  const SURPRISES = ['moved', 'kidding', 'colours', 'memory', 'dark'];

  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const count = (list, w) => list.filter((x) => x === w).length;
  const newRun = () => ({
    chain: [], rules: [], words: FIRST.slice(), slots: FIRST.slice(), // slots: which word is on which button.
    hearts: HEARTS, done: 0, bag: [], fresh: [], lies: 0, tint: null, memory: false, fake: '', dark: false, found: [],
    say: [], need: [], at: 0, yesAt: 1 + Math.floor(Math.random() * 3), // One of the first three words is YES, for the first rule.
  });

  const own = (r) => (r.kind === 'swap' ? [r.a, r.b] : [r.a]); // The words that don't mean themselves any more.
  // What you have to tap for a chain, one entry for each tap. part: how much of its link that tap fills.
  function answer(chain, rules) {
    const need = [];
    chain.forEach((said, link) => {
      const rule = rules.find((r) => own(r).includes(said)), taps = !rule ? 1 : { means: 1, swap: 1, twice: 2, skip: 0 }[rule.kind];
      const tap = !rule || !rule.b ? said : said === rule.a ? rule.b : rule.a;
      for (let i = 1; i <= taps; i++) need.push({ tap, said, link, part: i / taps, rule });
    });
    return need;
  }

  // A new rule for a word that is in the chain already, so you have to think again about what you know.
  // out: the oldest rule, when there were too many.
  function newRule(run, n) {
    if (n === 4) return { rule: { kind: 'means', a: 'yes', b: 'no' }, out: null };
    const out = run.rules.length >= mostRules(n) ? run.rules.shift() : null, last = run.rules[run.rules.length - 1] || out;
    const busy = run.rules.flatMap((r) => [r.a, r.b]), ruled = run.rules.flatMap(own), long = run.chain.length;
    const free = run.words.filter((w) => !busy.includes(w) && !(out && own(out).includes(w))), known = free.filter((w) => run.chain.includes(w));
    const a = pick(known.length ? known : free), others = known.filter((w) => w !== a), taps = (kind) => answer(run.chain, [...run.rules, { kind, a }]).length;
    const kinds = ['means', others.length && 'swap', taps('skip') >= long * 0.6 && 'skip', taps('twice') <= long * 1.3 + 1 && 'twice'].filter(Boolean); // Not a lot shorter or longer.
    const fresh = kinds.filter((k) => !last || k !== last.kind), kind = pick(fresh.length ? fresh : kinds);
    const b = kind === 'swap' ? pick(others) : kind === 'means' ? pick(run.words.filter((w) => w !== a && !ruled.includes(w))) : '';
    return { rule: { kind, a, b }, out };
  }

  // The next word of the chain. The first three are all different, and one of them is YES, for the first rule. Later there is
  // never the same word three times in a row, and words with a rule and new words come more often.
  function newWord(run, n, rule) {
    const c = run.chain, last = c[c.length - 1], full = last && last === c[c.length - 2] ? last : '';
    if (n <= 3) return n === run.yesAt ? 'yes' : pick(run.words.filter((w) => w !== 'yes' && !c.includes(w)));
    if (rule && rule.a !== full && Math.random() < 0.6) return rule.a;
    if (n === 6 || n === 12) return pick(run.fresh);
    const ruled = run.rules.flatMap(own);
    return pick(run.words.filter((w) => w !== full).flatMap((w) => Array(count(c, w) > 2 + n / 6 ? 1 : ruled.includes(w) || run.fresh.includes(w) ? 4 : 3).fill(w)));
  }

  // How a rule is said, and what it means for your fingers.
  const ruleSays = (r) => (r.kind === 'means' ? T(r.a) + ' means ' + T(r.b) : r.kind === 'swap' ? T(r.a) + ' and ' + T(r.b) + ' swap' : r.kind === 'skip' ? 'Skip ' + T(r.a) : T(r.a) + ' twice');
  // said: the word it is about just now, for a rule that is about two of them.
  const ruleHelp = (r, said = r.a) => (r.kind === 'swap' && said === r.a ? 'They swap! ' : '') + 'I say ' + T(said) + '? ' + (r.b ? 'Tap ' + T(said === r.a ? r.b : r.a) + '!' : r.kind === 'skip' ? 'Don\'t tap it!' : 'Tap it 2 times!');

  /* ---------- Sound, made on the fly ---------- Every word has a sound of its own, so a chain is a little tune too. */
  const snd = {
    ready() { return sfx.on && sfx.ac && sfx.ac.state === 'running'; },
    buffer() {
      if (!this.noise || this.of !== sfx.ac) {
        this.of = sfx.ac; this.noise = sfx.ac.createBuffer(1, sfx.ac.sampleRate, sfx.ac.sampleRate);
        const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      return this.noise;
    },
    env(vol, dur, when, rise = 0.008) {
      const g = sfx.ac.createGain(); g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(vol, when + rise);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur); g.connect(sfx.ac.destination); return g;
    },
    // A note from f to `to`. through: [from, middle, end] of a filter, for sounds like a voice.
    note(f, dur, type, vol, delay = 0, to = 0, through = null) {
      if (!this.ready()) return;
      try {
        const t = sfx.ac.currentTime + delay, o = sfx.ac.createOscillator(), out = this.env(vol, dur, t);
        o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
        if (through) {
          const q = sfx.ac.createBiquadFilter(); q.type = 'lowpass'; q.Q.value = 6; q.frequency.setValueAtTime(through[0], t);
          q.frequency.exponentialRampToValueAtTime(through[1], t + dur * 0.35); q.frequency.exponentialRampToValueAtTime(through[2], t + dur); o.connect(q); q.connect(out);
        } else o.connect(out);
        o.start(t); o.stop(t + dur + 0.02);
      } catch (e) {}
    },
    hiss(dur, vol, kind, f, to = 0, delay = 0) {
      if (!this.ready()) return;
      try {
        const t = sfx.ac.currentTime + delay, s = sfx.ac.createBufferSource(), q = sfx.ac.createBiquadFilter();
        s.buffer = this.buffer(); s.loop = true; q.type = kind; q.Q.value = kind === 'bandpass' ? 1.3 : 0.7;
        q.frequency.setValueAtTime(f, t); if (to) q.frequency.exponentialRampToValueAtTime(to, t + dur);
        s.connect(q); q.connect(this.env(vol, dur, t)); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
      } catch (e) {}
    },
    word(w) {
      if (w === 'yes') { this.note(587.33, 0.1, 'triangle', 0.13); this.note(880, 0.2, 'triangle', 0.13, 0.09); }
      if (w === 'no') { this.note(233, 0.12, 'sawtooth', 0.12, 0, 0, [900, 700, 500]); this.note(165, 0.24, 'sawtooth', 0.13, 0.11, 0, [800, 600, 300]); }
      if (w === 'up') this.note(330, 0.26, 'triangle', 0.14, 0, 1046);
      if (w === 'down') this.note(784, 0.28, 'triangle', 0.14, 0, 220);
      if (w === 'moo') this.note(150, 0.42, 'sawtooth', 0.16, 0, 118, [260, 900, 320]);
      if (w === 'banana') { this.note(523.25, 0.09, 'triangle', 0.13); this.note(783.99, 0.1, 'triangle', 0.13, 0.09); this.note(659.26, 0.17, 'triangle', 0.13, 0.18); }
      if (w === 'woof') { this.note(290, 0.17, 'sawtooth', 0.15, 0, 95, [600, 1300, 240]); this.hiss(0.09, 0.09, 'bandpass', 900, 300); }
      if (w === 'taco') { this.hiss(0.05, 0.11, 'highpass', 3200); this.note(698.46, 0.08, 'square', 0.035); this.hiss(0.06, 0.12, 'highpass', 2600, 0, 0.11); this.note(1046.5, 0.14, 'square', 0.035, 0.11); }
    },
    tink(k) { this.note(1174.66 * (1 + 0.8 * k), 0.07, 'sine', 0.045, 0.02); },
    deaf() { this.note(190, 0.06, 'sine', 0.08, 0, 150); },
    clink() { this.note(1760, 0.09, 'triangle', 0.05); this.note(2637, 0.12, 'sine', 0.03, 0.02); },
    pop(i, n) { const s = Math.round(i * Math.min(1, 14 / n)); this.note([261.63, 293.66, 329.63, 392, 440][s % 5] * 2 ** Math.floor(s / 5), 0.16, 'triangle', 0.11); this.hiss(0.05, 0.06, 'bandpass', 1400 + i * 120, 500); },
    laugh(at = 0) { [740, 690, 640, 590, 540].forEach((f, i) => this.note(f, 0.085, 'square', 0.055, at + i * 0.1, f * 0.84)); },
    wrong() { this.note(150, 0.4, 'sawtooth', 0.1, 0, 82, [900, 600, 200]); this.note(159, 0.4, 'sawtooth', 0.08, 0, 86, [900, 600, 200]); },
    boom() { this.hiss(0.45, 0.24, 'lowpass', 900, 90); this.note(120, 0.4, 'sine', 0.24, 0, 40); },
    trick() { this.note(196, 0.17, 'sawtooth', 0.09, 0, 0, [500, 1100, 500]); this.note(207.65, 0.36, 'sawtooth', 0.09, 0.17, 0, [500, 1400, 300]); },
    more() { [523.25, 659.26, 783.99].forEach((f, i) => this.note(f, 0.13, 'triangle', 0.1, i * 0.08)); },
    swoosh() { this.hiss(0.4, 0.13, 'bandpass', 500, 2600); this.hiss(0.4, 0.11, 'bandpass', 2600, 500, 0.28); },
    heart() { [659.26, 783.99, 1046.5, 1318.5].forEach((f, i) => this.note(f, 0.15, 'triangle', 0.1, i * 0.08)); },
    tick() { this.note(1250, 0.035, 'square', 0.03); },
    snap() { this.hiss(0.16, 0.2, 'bandpass', 2400, 700); this.note(1480, 0.12, 'triangle', 0.09); this.note(620, 0.7, 'triangle', 0.08, 0.1, 90); },
  };

  /* ---------- The size of the picture ----------
     The picture takes the shape of the room the site has for it (Arcade.room): a tall one on a phone held upright, a wide one on
     a computer or a phone held sideways. view: where everything goes, in the arcade's own points. */
  const view = { W: 960, H: 540, key: '' };
  function layout() {
    const room = (Arcade.room && Arcade.room()) || { w: innerWidth, h: innerHeight }, shape = room.w / Math.max(1, room.h), tall = shape < 0.95;
    const W = tall ? 540 : Math.round(clamp(540 * shape, 720, 1260)), H = tall ? Math.round(clamp(540 / shape, 640, 1180)) : 540;
    const n = game.run ? game.run.words.length : 4, rules = game.run ? game.run.rules : [], key = W + 'x' + H + '-' + n + rules.map(ruleSays);
    if (key === view.key) return;
    const resized = view.W !== W || view.H !== H, m = tall ? 14 : 20, gap = 12;
    // The buttons: two in a row on a tall picture, one long row on a wide one.
    const cols = tall ? (H > 760 || n === 4 ? 2 : n / 2) : (W - 2 * m) / n < 100 ? n / 2 : n, lines = n / cols;
    const bh = tall ? clamp((H * 0.43 - gap * (lines - 1)) / lines, 62, 165) : lines === 2 ? 88 : 128, bw = (W - 2 * m - gap * (cols - 1)) / cols;
    const top = H - m - 6 - lines * bh - (lines - 1) * gap, desk = top - 34;
    // The rules: in the row or rows that let them be the biggest. spots: the middle of each one, and its size.
    const wide = rules.map((r) => chipWide(Arcade.ctx, r)), most = tall ? 1.3 : 1.1, fit = (list) => Math.min(most, (W - 28) / (list.reduce((a, i) => a + wide[i] + 14, -14)));
    const all = rules.map((r, i) => i), ways = [[all]]; if (tall && H > 800) for (let i = 1; i < rules.length; i++) ways.push([all.slice(0, i), all.slice(i)]);
    const size = (way) => Math.min(...way.map(fit)), way = ways.reduce((a, b) => (size(b) > size(a) + 0.12 ? b : a)), k = rules.length ? size(way) : 1, high = 58 * k, spots = [];
    way.forEach((list, line) => { let x = W / 2 - (list.reduce((a, i) => a + wide[i] + 14, -14) * k) / 2; for (const i of list) { spots[i] = { x: x + wide[i] * k / 2, y: desk - 6 - high * (way.length - line - 0.5), k }; x += (wide[i] + 14) * k; } });
    // Between the chain at the top and the rules: Jurtu, with his bubble above him or (when there is not enough room) beside him.
    const from = tall ? 128 : 88, to = desk - 6 - Math.max(58, high * way.length), room2 = to - from, above = tall && room2 >= 250;
    const u = above ? clamp(room2 / 25, 9, 20) : clamp(room2 / 12, 8, 17), feet = to - u * 0.6;
    const side = Math.min(W - 12 * u - 90, 470), x0 = (W - 12 * u - 44 - side) / 2;
    Object.assign(view, {
      W, H, key, tall, m, gap, cols, bw, bh, top, spots, above, now: { desk, u, feet, jx: above ? W / 2 : x0 + 6 * u },
      bub: above ? { x: W / 2, y: (from + feet - 9 * u - 26) / 2, w: W - 36, h: feet - 9 * u - 30 - from } : { x: x0 + 12 * u + 44 + side / 2, y: (from + to) / 2 - 8, w: side, h: Math.min(room2 - 14, 214) },
      line: tall ? { x: W / 2, y: 78, w: W - 40 } : { x: W / 2, y: 40, w: W - 400 },
    });
    if (resized) Arcade.dropLayers((k) => /^rc-(bg|cur)/.test(k)); // The ones for the old size.
    if (S) { place(!resized); if (resized) { S.at = { ...view.now }; for (const c of S.chips) Object.assign(c, spots[rules.indexOf(c.rule)]); } }
  }
  const slot = (i) => ({ x: view.m + (i % view.cols) * (view.bw + view.gap), y: view.top + Math.floor(i / view.cols) * (view.bh + view.gap), w: view.bw, h: view.bh });
  // Tells every button where it belongs. glide: it moves there, instead of being there at once.
  function place(glide) {
    game.run.slots.forEach((w, i) => {
      const to = slot(i), b = S.btn[w];
      if (!b) { S.btn[w] = { ...to, from: to, to, k: 1, grow: S.t > 0 ? 0 : 1, wait: 0.25 + 0.12 * (i % 2), push: 0, lit: 0, bad: 0, good: 0, off: 0 }; return; }
      if (glide && ['x', 'y', 'w', 'h'].every((q) => b.to[q] === to[q])) return; // It stays where it is.
      if (glide) { b.from = { x: b.x, y: b.y, w: b.w, h: b.h }; b.to = to; b.k = -0.06 * i; } else { Object.assign(b, to); b.from = b.to = to; b.k = 1; }
    });
  }

  /* ---------- What is only for show ----------
     S.at: where the desk and Jurtu are now, on their way to view.now. */
  let S = null;
  const freshLooks = () => {
    S = { t: 0, at: { ...view.now }, btn: {}, bits: [], sparks: [], chips: [], links: [], bub: null, hurt: 0, hearts: [1, 1, 1], theme: 0, was: 0, fade: 0, ray: S ? S.ray : 0,
      jump: 0, hop: 0, talk: 0, sq: 0, sqV: 0, blink: 2, eyeX: 0, eyeY: 0, tick: 0, dark: 0, sign: 0, bump: 0, deaf: 0 };
    place(false);
  };
  const bit = (o) => { if (S.bits.length < 220) S.bits.push({ vx: 0, vy: 0, g: 700, life: 0.7, t: 0, r: 6, a: Math.random() * 6, va: 0, c: '#fff', ...o }); };
  const burst = (x, y, n, c, sp, o = {}) => { for (let i = 0; i < (calm() ? n / 3 : n); i++) { const a = Math.random() * 6.283, v = sp * (0.35 + 0.65 * Math.random()); bit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: Array.isArray(c) ? pick(c) : c, r: 3 + Math.random() * 5, life: 0.35 + Math.random() * 0.4, va: Math.random() * 16 - 8, ...o }); } };
  // Jurtu says something. o: { w } a word of the chain, { text } anything else, { card } a trick.
  const speak = (o) => { S.bub = { t: 0, k: 0, ...o }; S.sqV = calm() ? 0 : 5; S.talk = 1; };
  const hush = () => { if (S.bub) S.bub.out = true; };
  const tint = (w) => WORDS[(game.run.tint && game.run.tint[w]) || w]; // The colour a word has now (they can lie).

  // Where a link of the chain hangs, and how big it is.
  function hang(i, n) {
    const l = view.line, p = Math.min(view.tall ? 62 : 56, l.w / n), u = (i + 0.5) / n * 2 - 1, sag = Math.min(18, n * 2.5);
    return { x: l.x + (i - (n - 1) / 2) * p, y: l.y + sag * (1 - u * u) - sag / 2, a: Math.atan2(-2 * u * sag * 2, p * n), p };
  }
  // The chain as it is on the screen now: as many links as there are words.
  function links(n) {
    while (S.links.length < n) S.links.push({ fill: 0, c: '', skip: false, pulse: 0, drop: 1, gone: 0 });
    S.links.length = n;
  }

  function looks(dt) {
    const r = game.run; S.t += dt; S.ray += dt * (calm() ? 0 : 0.05);
    const to = (v, goal, sp) => v + (goal - v) * Math.min(1, dt * sp), down = (v, sp) => Math.max(0, v - dt * sp);
    S.hurt = down(S.hurt, 1.6); S.fade = down(S.fade, 1.6); S.talk = down(S.talk, 2.6); S.jump = down(S.jump, 1.5); S.bump = down(S.bump, 5); S.deaf = down(S.deaf, 2.5);
    for (const q in S.at) S.at[q] = to(S.at[q], view.now[q], 8);
    S.hop = calm() ? 0 : Math.abs(Math.sin(S.jump * 9.4)) * S.at.u * 1.4 * S.jump;
    const mine = game.state === 'turn', night = mine && r.dark; // night: the lights are out.
    S.dark = night ? Math.min(1, S.dark + dt * 3) : down(S.dark, 5); S.sign = mine && (!S.bub || S.bub.out) ? Math.min(1, S.sign + dt * 5) : down(S.sign, 9);
    S.sqV += (-S.sq * 380 - S.sqV * 15) * dt; S.sq += S.sqV * dt;
    S.blink -= dt; if (S.blink < -0.13) S.blink = 1.5 + Math.random() * 3;
    // He looks at the button he lights up, and down at your hands when it is your turn.
    const lit = S.bub && S.bub.w && S.btn[S.bub.w], look = mine ? [Math.sin(S.t * 1.7) * 0.5, 0.7] : lit ? [clamp((lit.x + lit.w / 2 - S.at.jx) / view.W * 2.4, -1, 1), 0.2] : [0, 0];
    S.eyeX = to(S.eyeX, look[0], 12); S.eyeY = to(S.eyeY, look[1], 12);
    if (S.bub) { S.bub.t += dt; S.bub.k = S.bub.out ? down(S.bub.k, 7) : Math.min(1, S.bub.k + dt * 6); if (S.bub.out && !S.bub.k) S.bub = null; }
    for (const w in S.btn) {
      const b = S.btn[w]; b.push = down(b.push, 6); b.bad = down(b.bad, 1.1); b.good = down(b.good, 0.6);
      b.lit = b.on ? to(b.lit, 1, 26) : down(b.lit, 4.5); b.off = night && !r.found.includes(w) ? Math.min(1, b.off + dt * 3) : down(b.off, 9);
      if (b.grow < 1 && (b.wait -= dt) < 0) b.grow = Math.min(1, b.grow + dt * 3);
      if (b.k < 1) {
        b.k = Math.min(1, b.k + dt * 1.7); const k = clamp(b.k, 0, 1), e = k * k * (3 - 2 * k), arc = Math.sin(k * Math.PI) * (view.tall ? 26 : 60) * (b.from.x < b.to.x ? -1 : 1);
        for (const q of ['x', 'y', 'w', 'h']) b[q] = b.from[q] + (b.to[q] - b.from[q]) * e; b.y += arc;
      }
    }
    for (const l of S.links) { l.pulse = down(l.pulse, 2.4); l.drop = down(l.drop, 4); if (l.gone) l.gone += dt; }
    for (const c of S.chips) { const spot = view.spots[r.rules.indexOf(c.rule)]; c.wob = down(c.wob, 1.2); if (c.out) c.out += dt; else if (spot) for (const q in spot) c[q] = to(c[q], spot[q], 9); }
    S.chips = S.chips.filter((c) => !(c.out > 0.8));
    for (let i = 0; i < HEARTS; i++) S.hearts[i] = to(S.hearts[i], i < r.hearts ? 1 : 0, 6);
    for (const p of S.sparks) { p.t += dt / 0.2; if (p.t >= 1) { p.done(); p.t = 9; } }
    S.sparks = S.sparks.filter((p) => p.t < 9);
    for (const o of S.bits) { o.t += dt; o.vy += o.g * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.a += o.va * dt; }
    if (S.bits.length) S.bits = S.bits.filter((o) => o.t < o.life);
  }

  /* ---------- Drawing: letters and boxes ---------- */
  const INK = '#17112e';
  try { const f = new FontFace('Lilita One', 'url(' + Arcade.root + 'fonts/lilita-one.woff2)'); document.fonts.add(f); f.load().catch(() => {}); } catch (e) { /* The next letters in the list do. */ }
  const F = (s) => '400 ' + Math.round(s) + 'px "Lilita One", "Arial Black", sans-serif';
  // Words around (x, y). max: the most room they get, flat: without the dark edge.
  function words(g, text, x, y, size, color = '#fff', { max = view.W - 36, flat = false } = {}) {
    g.save(); g.translate(x, y); g.font = F(size); g.textAlign = 'center'; g.textBaseline = 'middle';
    const wide = g.measureText(text).width; if (wide > max) g.scale(max / wide, max / wide);
    if (!flat) { g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = Math.max(4, size * 0.2); g.strokeText(text, 0, size * 0.05); g.strokeText(text, 0, 0); }
    g.fillStyle = color; g.fillText(text, 0, 0); g.restore();
  }
  const wideOf = (g, text, size) => { g.font = F(size); return g.measureText(text).width; };
  const box = (g, x, y, w, h, r) => { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  // A word as a small button, for the rules. x is its left side. Answers how wide it is.
  const tagWide = (g, w, h) => wideOf(g, T(w), h * 0.62) + h * 0.62;
  function tag(g, w, x, y, h) {
    const wide = tagWide(g, w, h), c = tint(w), e = h * 0.09;
    g.fillStyle = INK; box(g, x - e, y - h / 2 - e, wide + 2 * e, h + 2 * e + h * 0.08, h * 0.34); g.fill();
    g.fillStyle = c.d; box(g, x, y - h / 2, wide, h, h * 0.27); g.fill(); g.fillStyle = c.c; box(g, x, y - h / 2, wide, h * 0.88, h * 0.27); g.fill();
    words(g, T(w), x + wide / 2, y - h * 0.03, h * 0.62);
    return wide;
  }
  // A row of tags and plain words in the middle of (x, y): ['#yes', 'means', '#no']. '<>' is two arrows.
  const partWide = (g, p, h) => (p[0] === '#' ? tagWide(g, p.slice(1), h) : p === '<>' ? h * 0.95 : wideOf(g, p, h * 0.6));
  const rowWide = (g, parts, h) => parts.reduce((a, p) => a + partWide(g, p, h), h * 0.28 * (parts.length - 1));
  function row(g, parts, x, y, h, max) {
    const all = rowWide(g, parts, h), k = Math.min(1, max / all); let at = -all / 2;
    g.save(); g.translate(x, y); g.scale(k, k);
    for (const p of parts) {
      const wide = partWide(g, p, h);
      if (p[0] === '#') tag(g, p.slice(1), at, 0, h);
      else if (p === '<>') {
        const a = h * 0.17, e = at + wide; g.strokeStyle = INK; g.lineWidth = h * 0.12; g.lineCap = g.lineJoin = 'round'; g.beginPath();
        g.moveTo(at, -a); g.lineTo(e, -a); g.moveTo(e - a, -2.1 * a); g.lineTo(e, -a); g.lineTo(e - a, 0.1 * a); g.moveTo(e, a); g.lineTo(at, a); g.moveTo(at + a, -0.1 * a); g.lineTo(at, a); g.lineTo(at + a, 2.1 * a); g.stroke();
      } else words(g, p, at + wide / 2, 0, h * 0.6, INK, { flat: true, max: 999 });
      at += wide + h * 0.28;
    }
    g.restore();
  }
  const ruleRow = (r) => (r.kind === 'means' ? ['#' + r.a, 'means', '#' + r.b] : r.kind === 'swap' ? ['#' + r.a, '<>', '#' + r.b] : r.kind === 'skip' ? ['Skip', '#' + r.a] : ['#' + r.a, 'twice']);
  const chipWide = (g, r) => rowWide(g, ruleRow(r), 34) + 26;

  /* ---------- Drawing: the pictures on the buttons ---------- In a box of 48 x 48: [path, fill, line, how thick]. */
  const PICS = {
    yes: [['M9 26 20 37 40 13', '', INK, 17], ['M9 26 20 37 40 13', '', '#fff', 9]],
    no: [['M13 13 35 35M35 13 13 35', '', INK, 17], ['M13 13 35 35M35 13 13 35', '', '#fff', 9]],
    up: [['M24 6 42 25H32V41H16V25H6Z', '#fff', INK, 8]],
    down: [['M24 42 6 23H16V7H32V23H42Z', '#fff', INK, 8]],
    moo: [['M11 13Q5 11 6 4Q13 5 16 11M37 13Q43 11 42 4Q35 5 32 11', '#ffe9b8', INK, 5], ['M12 15Q3 13 2 20Q6 25 12 22ZM36 15Q45 13 46 20Q42 25 36 22Z', '#ffb3cf', INK, 5],
      ['M11 14Q24 6 37 14L38 30Q37 44 24 44Q11 44 10 30Z', '#fff', INK, 5], ['M28 10Q37 11 38 22Q34 29 29 24Q25 16 28 10Z', '#4a3d6e'],
      ['M12 35Q12 28 24 28Q36 28 36 35Q36 44 24 44Q12 44 12 35Z', '#ff9cc4', INK, 3], ['M19 36V37M29 36V37', '', INK, 4], ['M18 20V22', '', INK, 5], ['M31 20V22', '', '#fff', 5]],
    banana: [['M9 9Q8 34 33 40Q43 40 44 33Q26 32 17 8Z', '#ffe45c', INK, 5], ['M13 14Q15 30 34 36', '', '#d79a00', 2.5], ['M8 10 9 4 16 4 18 9Z', '#7a4a16', INK, 3], ['M41 32 46 33 43 38Z', '#7a4a16', INK, 3]],
    woof: [['M12 10Q24 4 36 10L39 28Q36 43 24 43Q12 43 9 28Z', '#f6cf9c', INK, 5], ['M13 9Q3 8 3 22Q4 32 10 30Q14 22 15 11ZM35 9Q45 8 45 22Q44 32 38 30Q34 22 33 11Z', '#7a4325', INK, 5],
      ['M20 35Q24 48 28 35Z', '#ff6b8a', INK, 3], ['M15 31Q15 24 24 24Q33 24 33 31Q33 37 24 36Q15 37 15 31Z', '#fff', INK, 2.5], ['M20 26Q24 23 28 26Q27 31 24 31Q21 31 20 26Z', INK], ['M18 18V20M30 18V20', '', INK, 5]],
    taco: [['M7 27Q5 19 12 18Q12 10 20 12Q24 6 30 11Q38 9 38 17Q45 20 41 28Z', '#5fd35a', INK, 5], ['M12 24Q14 17 20 20Q24 14 29 19Q36 17 37 25Z', '#ff5b4a', INK, 2.5],
      ['M3 40Q3 21 24 21Q45 21 45 40Q45 43 41 43H7Q3 43 3 40Z', '#ffc857', INK, 5], ['M12 35V36M20 29V30M30 28V29M37 35V36M25 37V38', '', '#c98313', 3.5]],
  };
  const pic = (w) => cached('rc-pic-' + w, 96, 96, (g) => {
    g.scale(2, 2); g.translate(3, 3); g.scale(42 / 48, 42 / 48); g.lineCap = g.lineJoin = 'round';
    for (const [d, fill, line, thick] of PICS[w]) { const p = new Path2D(d); if (line) { g.strokeStyle = line; g.lineWidth = thick; g.stroke(p); } if (fill) { g.fillStyle = fill; g.fill(p); } }
  });

  /* ---------- Drawing: the stage ---------- A new colour for every five links. */
  const THEMES = [
    { hi: '#7a45e0', lo: '#1c1050', cur: ['#d81f63', '#8f0f45'], tie: '#ff4658' },
    { hi: '#1795c2', lo: '#07264a', cur: ['#ff8a34', '#b4520a'], tie: '#ff8a34' },
    { hi: '#d23c86', lo: '#3f0c45', cur: ['#4d38d6', '#2a1c8c'], tie: '#3c9dff' },
    { hi: '#2ba765', lo: '#063527', cur: ['#f2b01e', '#a86f06'], tie: '#ffd02e' },
    { hi: '#e2712a', lo: '#451112', cur: ['#8b2bd0', '#4f1286'], tie: '#9b5cff' },
  ];
  function backdrop(g) {
    const { W, H } = view, { desk, u, feet, jx } = S.at, sky = (i) => cached('rc-bg' + i, W / 4, H / 4, (c) => {
      const f = c.createRadialGradient(jx / 4, (feet - 5 * u) / 4, 4, jx / 4, (feet - 5 * u) / 4, Math.max(W, H) * 0.17);
      f.addColorStop(0, THEMES[i].hi); f.addColorStop(1, THEMES[i].lo); c.fillStyle = f; c.fillRect(0, 0, W, H);
    });
    g.drawImage(sky(S.theme), 0, 0, W, H); if (S.fade > 0) { g.globalAlpha = S.fade; g.drawImage(sky(S.was), 0, 0, W, H); g.globalAlpha = 1; }
    // Rays of light that turn slowly behind him.
    g.fillStyle = 'rgba(255,255,255,.055)'; g.beginPath();
    for (let i = 0; i < 12; i++) { const a = S.ray + i * 0.5236, L = W + H; g.moveTo(jx, feet - 5 * u); g.lineTo(jx + Math.cos(a) * L, feet - 5 * u + Math.sin(a) * L); g.lineTo(jx + Math.cos(a + 0.26) * L, feet - 5 * u + Math.sin(a + 0.26) * L); }
    g.fill();
    // The curtains.
    const cw = view.tall ? 30 : clamp((W - 700) / 3.4, 26, 150), folds = view.tall ? 2 : 4;
    const curtain = (i) => cached('rc-cur' + i, cw + 8, H, (c) => {
      const [a, b] = THEMES[i].cur, fw = cw / folds;
      for (let k = 0; k < folds; k++) { const f = c.createLinearGradient(k * fw, 0, (k + 1) * fw, 0); f.addColorStop(0, b); f.addColorStop(0.45, a); f.addColorStop(1, b); c.fillStyle = f; c.fillRect(k * fw, 0, fw + 1, H); }
      c.fillStyle = INK; c.fillRect(cw, 0, 5, H);
    });
    for (const [i, a] of S.fade > 0 ? [[S.theme, 1], [S.was, S.fade]] : [[S.theme, 1]]) { g.globalAlpha = a; const c = curtain(i); g.drawImage(c, 0, 0, cw + 8, H); g.save(); g.translate(W, 0); g.scale(-1, 1); g.drawImage(c, 0, 0, cw + 8, H); g.restore(); }
    g.globalAlpha = 1;
    // What he stands on.
    const rx = 8.6 * u, ry = 1.5 * u, th = THEMES[S.theme];
    g.fillStyle = INK; g.beginPath(); g.ellipse(jx, feet + u * 1.1, rx + 5, ry + 5, 0, 0, 7); g.ellipse(jx, feet, rx + 5, ry + 5, 0, 0, 7); g.fill(); g.fillRect(jx - rx - 5, feet, 2 * rx + 10, u * 1.1);
    g.fillStyle = th.cur[1]; g.beginPath(); g.ellipse(jx, feet + u * 1.1, rx, ry, 0, 0, 7); g.fill(); g.fillRect(jx - rx, feet, 2 * rx, u * 1.1);
    g.fillStyle = th.cur[0]; g.beginPath(); g.ellipse(jx, feet, rx, ry, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.ellipse(jx, feet, rx * 0.82, ry * 0.74, 0, 0, 7); g.fill();
    // The desk with the buttons.
    g.fillStyle = INK; g.fillRect(0, desk, W, H - desk); const f = g.createLinearGradient(0, desk, 0, H); f.addColorStop(0, '#3a2b70'); f.addColorStop(1, '#1f1545'); g.fillStyle = f; g.fillRect(0, desk + 5, W, H - desk);
    g.fillStyle = 'rgba(255,255,255,.13)'; g.fillRect(0, desk + 5, W, 4);
  }

  /* ---------- Drawing: Jurtu ---------- The green face of the site's logo, on its own grid of 16 x 11 squares. u: how big a square is. */
  const BODY = [[3, 1], [13, 1], [13, 4], [14, 4], [14, 10], [12, 10], [12, 7], [4, 7], [4, 10], [2, 10], [2, 4], [3, 4]];
  // eyes: only draw his eyes, for when the lights are out.
  function jurtu(g, eyes) {
    const { u, jx, feet } = S.at, st = game.state;
    const laugh = (st === 'oops' || st === 'end') && game.fun, sad = (st === 'oops' || st === 'end') && !game.fun, evil = st === 'event' && S.bub && S.bub.card && S.bub.card.evil, wow = st === 'boom', worry = st === 'turn' && game.fuse && game.left < game.fuse * 0.4;
    const bob = calm() ? 0 : Math.sin(S.t * (st === 'turn' ? 5 : 2.6)) * 0.022 + (laugh ? Math.sin(S.t * 34) * 0.045 : 0), k = clamp(S.sq + bob, -0.35, 0.35);
    g.save(); g.translate(jx, feet - S.hop); g.scale(1 - k * 0.8, 1 + k); g.rotate(laugh ? Math.sin(S.t * 17) * 0.03 : evil ? -0.05 : 0); g.translate(-8 * u, -10 * u);
    const px = (x, y, w, h, c = INK) => { g.fillStyle = c; g.fillRect(x * u, y * u, w * u, h * u); }, ex = S.eyeX * 0.55, ey = S.eyeY * 0.45 + 2.9;
    if (eyes) { for (const x of [4.6, 9.2]) if (S.blink < 0) px(x + ex, ey + 0.6, 2.2, 0.35, '#dcf79a'); else { px(x + ex, ey - 0.2, 2.2, 1.9, '#f4ffd0'); px(x + ex + 0.75 + S.eyeX * 0.4, ey + 0.35, 0.8, 1, INK); } g.restore(); return; }
    const path = () => { g.beginPath(); BODY.forEach(([x, y], i) => (i ? g.lineTo(x * u, y * u) : g.moveTo(x * u, y * u))); g.closePath(); };
    g.lineJoin = 'miter'; g.strokeStyle = INK; g.lineWidth = Math.max(8, u * 0.8); path(); g.stroke(); g.fillStyle = '#b8e65c'; g.fill();
    px(3, 1, 10, 0.55, '#dcf79a'); px(2, 4, 1, 0.55, '#dcf79a'); px(13, 4, 1, 0.55, '#dcf79a'); px(12.4, 1.55, 0.6, 2.45, '#9ccf45'); px(13.4, 4.55, 0.6, 5.45, '#9ccf45'); px(2, 9.3, 2, 0.7, '#86b833'); px(12, 9.3, 2, 0.7, '#86b833');
    // The eyes.
    for (const x of [4.6, 9.2]) {
      const X = x + ex;
      if (laugh) { px(X, ey + 0.55, 0.65, 0.65); px(X + 0.55, ey, 1.1, 0.65); px(X + 1.55, ey + 0.55, 0.65, 0.65); } // ^ ^
      else if (wow) { px(X, ey - 0.45, 2.1, 2.1); px(X + 0.35, ey - 0.15, 0.7, 0.7, '#fff'); }
      else if (S.blink < 0) px(X, ey + 0.6, 2.2, 0.35);
      else { px(X, ey, 2.2, worry ? 1.9 : 1.45); px(X + 0.3, ey + 0.2, 0.55, 0.5, '#fff'); if (sad || evil) { g.fillStyle = '#b8e65c'; g.beginPath(); const inner = x < 8 === evil ? 1 : 0; g.moveTo((X - 0.15) * u, (ey - 0.2) * u); g.lineTo((X + 2.35) * u, (ey - 0.2) * u); g.lineTo((inner ? X + 2.35 : X - 0.15) * u, (ey + 0.85) * u); g.fill(); } }
    }
    // The mouth: open while he talks.
    const mx = 8 + ex * 0.8, my = 5.1 + S.eyeY * 0.15, open = S.talk * (0.35 + 0.65 * Math.abs(Math.sin(S.t * 19)));
    if (laugh) { px(mx - 1.6, my, 3.2, 1.35); px(mx - 0.8, my + 0.8, 1.6, 0.55, '#ff6b8a'); }
    else if (wow || worry) px(mx - 0.55, my + 0.1, 1.1, 1.05);
    else if (evil) { px(mx - 1.7, my, 0.6, 0.5); px(mx - 1.2, my + 0.4, 2.8, 0.5); px(mx + 1.4, my - 0.3, 0.6, 0.8); }
    else if (sad) { px(mx - 1.1, my + 0.35, 2.2, 0.5); px(mx - 1.6, my + 0.7, 0.6, 0.45); px(mx + 1, my + 0.7, 0.6, 0.45); }
    else if (open > 0.12) { px(mx - 1.15, my, 2.3, 0.45 + open * 1.1); if (open > 0.6) px(mx - 0.6, my + open * 1.1 - 0.05, 1.2, 0.45, '#ff6b8a'); }
    else { px(mx - 1.6, my, 0.6, 0.5); px(mx - 1.1, my + 0.4, 2.2, 0.5); px(mx + 1, my, 0.6, 0.5); }
    // His bow tie: he is the quiz master.
    const c = THEMES[S.theme].tie, y = 7.5; g.lineJoin = 'round'; g.lineWidth = u * 0.7; g.strokeStyle = INK; g.fillStyle = c;
    g.beginPath(); g.moveTo(8 * u, y * u); g.lineTo(5.9 * u, (y - 0.95) * u); g.lineTo(5.9 * u, (y + 0.95) * u); g.closePath(); g.moveTo(8 * u, y * u); g.lineTo(10.1 * u, (y - 0.95) * u); g.lineTo(10.1 * u, (y + 0.95) * u); g.closePath(); g.stroke(); g.fill();
    g.beginPath(); g.arc(8 * u, y * u, u * 0.5, 0, 7); g.stroke(); g.fillStyle = '#fff'; g.fill();
    g.restore();
  }

  // What he says, in a bubble that points at him.
  function bubble(g) {
    const b = S.bub; if (!b || (!b.w && !b.text && !b.card)) return;
    const v = view.bub, card = b.card, size = Math.min(card ? 60 : 120, v.h * 0.62), q = b.k - 1, k = b.out ? b.k : 1 + q * q * q * 2.7 + q * q * 1.7;
    const w = card ? Math.min(v.w, 490) : clamp(wideOf(g, b.w ? T(b.w) : b.text, b.w ? size : size * 0.5) + 70, 170, v.w), h = card ? Math.min(v.h, 214) : Math.min(v.h, b.w ? size * 1.45 : size * 0.95);
    // Beside him the bubble starts at its tail, so a short word stays close to him.
    const x = view.above ? v.x : v.x - v.w / 2 + w / 2, y = view.above ? v.y + (v.h - h) / 2 : v.y;
    g.save(); const px = view.above ? x : x - w / 2 - 20, py = view.above ? y + h / 2 + 18 : y + 14; g.translate(px, py - S.hop * 0.8); g.scale(k, k); g.translate(-px, -py); g.globalAlpha = clamp(b.k * 3, 0, 1);
    const shape = () => { box(g, x - w / 2, y - h / 2, w, h, 26); if (view.above) { g.moveTo(x + 20, y + h / 2 - 4); g.lineTo(x, y + h / 2 + 20); g.lineTo(x - 20, y + h / 2 - 4); } else { g.moveTo(x - w / 2 + 4, y + 30); g.lineTo(x - w / 2 - 24, y + 14); g.lineTo(x - w / 2 + 4, y - 6); } g.closePath(); };
    shape(); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 12; g.stroke(); g.fillStyle = '#fff'; shape(); g.fill();
    if (b.w) words(g, T(b.w), x, y + 3, size, tint(b.w).c, { max: w - 40 });
    else if (b.text) words(g, b.text, x, y + 2, size * 0.5, INK, { flat: true, max: w - 36 });
    else {
      const top = y - h / 2, big = h > 170;
      words(g, card.title, x, top + h * (card.row ? 0.17 : 0.34), card.row ? h * 0.15 : h * 0.2, card.row ? '#8a7fb5' : INK, { flat: true, max: w - 44 });
      if (card.row) row(g, card.row, x, top + h * (card.help ? 0.44 : 0.58), big ? 62 : h * 0.3, w - 48);
      if (card.help) words(g, card.help, x, top + h * (card.also ? 0.74 : card.row ? 0.78 : 0.66), h * (card.row ? 0.125 : 0.14), INK, { flat: true, max: w - 44 });
      if (card.also) words(g, card.also, x, top + h * 0.895, h * 0.085, '#8a7fb5', { flat: true, max: w - 44 });
    }
    g.restore();
  }

  /* ---------- Drawing: the chain ---------- */
  function chain(g) {
    const n = S.links.length; if (!n) return;
    const st = game.state, off = st === 'end' ? S.links[0].gone : 0;
    const at = S.links.map((l, i) => { const h = hang(i, n); h.y -= l.drop * l.drop * 130; if (off) { h.y += Math.max(0, l.gone - i * 0.02) ** 2 * 900; h.a += l.gone * (i % 2 ? 3 : -3); h.x += (i % 2 ? 1 : -1) * l.gone * 40; } return h; }), p = at[0].p, big = p * 0.86;
    // The wires it hangs from. They are pulled up when their link is gone.
    for (const [i, s] of [[0, -1], [n - 1, 1]]) {
      const h = hang(i, n), y = off ? h.y : at[i].y - S.links[i].gone * 420, t = (h.y - y) / (h.y + 6); if (y <= -6) continue; // t: how far it is pulled up.
      g.strokeStyle = INK; g.lineWidth = Math.max(4, p * 0.14); g.lineCap = 'round'; g.beginPath(); g.moveTo(h.x + s * (p * 0.42 + 26 * t), y); g.lineTo(h.x + s * (p * 0.42 + 26), -6); g.stroke();
    }
    S.links.forEach((l, i) => {
      const h = at[i], pop = l.gone && !off ? l.gone * 5 : 0; if (pop >= 1) return;
      const c = l.skip ? '#6d61a3' : l.fill ? l.c : '#a79fce', k = 1 + l.pulse * 0.22 + pop * 0.9, th = p * 0.17, bh = big * 0.66;
      g.save(); g.translate(h.x, h.y); g.rotate(h.a); g.scale(k, k); g.globalAlpha = 1 - pop;
      if (l.pulse > 0 || (l.fill && !l.skip)) { g.globalAlpha *= l.fill ? 0.35 : l.pulse * 0.8; g.fillStyle = l.fill ? c : '#fff'; box(g, -big / 2, -bh / 2, big, bh, bh / 2); g.fill(); g.globalAlpha = 1 - pop; }
      g.strokeStyle = INK; g.lineWidth = th + Math.max(4, p * 0.12); box(g, -big / 2 + th / 2, -bh / 2 + th / 2, big - th, bh - th, bh / 2); g.stroke();
      g.strokeStyle = l.pulse > 0.3 && !l.fill ? '#fff' : c; g.lineWidth = th; g.globalAlpha *= l.skip ? 0.6 : 1; g.stroke();
      if (l.fill === 0.5) { g.save(); g.beginPath(); g.rect(0, -big, big, big * 2); g.clip(); g.strokeStyle = '#a79fce'; box(g, -big / 2 + th / 2, -bh / 2 + th / 2, big - th, bh - th, bh / 2); g.stroke(); g.restore(); }
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = th * 0.28; g.beginPath(); g.moveTo(-big * 0.2, -bh / 2 + th * 0.4); g.lineTo(big * 0.16, -bh / 2 + th * 0.4); g.stroke();
      g.restore();
    });
    // The small links in between.
    for (let i = 0; i + 1 < n; i++) {
      if (S.links[i].gone || S.links[i + 1].gone || S.links[i + 1].drop > 0.3) continue;
      const a = at[i], b = at[i + 1], w = p * 0.42, h = p * 0.15; g.save(); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2); g.rotate((a.a + b.a) / 2);
      g.fillStyle = INK; box(g, -w / 2 - 2.5, -h / 2 - 2.5, w + 5, h + 5, h); g.fill(); g.fillStyle = '#d5cff0'; box(g, -w / 2, -h / 2, w, h, h / 2); g.fill(); g.restore();
    }
  }

  /* ---------- Drawing: the rules, the fuse and the buttons ---------- */
  function chips(g) {
    for (const c of S.chips) {
      const o = c.out || 0, look = game.state === 'turn' && c === game.nudge ? Math.max(0, Math.sin(S.t * 9)) * 0.1 : 0, w = chipWide(g, c.rule), k = c.k * (1 + look + c.wob * 0.14);
      g.save(); g.translate(c.x + (c.wob && !calm() ? Math.sin(S.t * 50) * 9 * c.wob : 0), c.y + o * o * 420); g.rotate(o * 0.7); g.scale(k, k); g.globalAlpha = 1 - clamp(o * 1.2 - 0.1, 0, 1);
      g.fillStyle = INK; box(g, -w / 2 - 4, -27, w + 8, 57, 18); g.fill(); g.fillStyle = c.wob > 0 || look ? '#fff3a8' : '#fff'; box(g, -w / 2, -23, w, 46, 14); g.fill();
      row(g, ruleRow(c.rule), 0, -1, 34, 999);
      if (o) { g.strokeStyle = '#ff4658'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(-w / 2 + 8, 12); g.lineTo(w / 2 - 8, -12); g.stroke(); }
      g.restore();
    }
  }

  // A sign with lamps for when it is your turn: how many words of the chain you have had.
  function sign(g) {
    const e = 1 - (1 - S.sign) ** 3, r = game.run, n = r.chain.length, q = r.need[r.at], at = q ? q.link : n, v = view.bub, w = 190, h = 104, f = clamp(v.h / 130, 0.8, 1.35); if (!S.sign) return;
    g.save(); g.translate(v.x, v.y + (view.above ? Math.min(0, (v.h - h * f) / 2 - 24) : 0)); g.scale(e * f * (1 + S.bump * 0.08), e * f * (1 + S.bump * 0.08));
    g.fillStyle = INK; box(g, -w / 2 - 6, -h / 2 - 6, w + 12, h + 16, 28); g.fill(); g.fillStyle = THEMES[S.theme].cur[0]; box(g, -w / 2, -h / 2, w, h, 23); g.fill(); g.fillStyle = '#21164d'; box(g, -w / 2 + 17, -h / 2 + 17, w - 34, h - 34, 11); g.fill();
    for (let i = 0; i < 20; i++) { // The lamps go around.
      const [x, y] = i < 7 ? [-1 + i / 3.5, -1] : i < 10 ? [1, -1 + (i - 7) / 1.5] : i < 17 ? [1 - (i - 10) / 3.5, 1] : [-1, 1 - (i - 17) / 1.5], on = S.bump > 0 || (i + (calm() ? 0 : Math.floor(S.t * 5))) % 3 === 0;
      g.fillStyle = on ? '#fff6c9' : 'rgba(255,214,120,.45)'; g.beginPath(); g.arc(x * (w / 2 - 8.5), y * (h / 2 - 8.5), on ? 5 : 4, 0, 7); g.fill();
    }
    const a = String(at), b = '/' + n, wa = wideOf(g, a, 52), wb = wideOf(g, b, 34), x = -(wa + wb + 3) / 2;
    words(g, a, x + wa / 2, 1, 52, S.bump > 0 ? '#ffd02e' : '#fff'); words(g, b, x + wa + 3 + wb / 2, 7, 34, '#a99be6', { flat: true }); g.restore();
  }

  // The fuse burns along the edge of the desk, to the bomb. It is as long again after every right tap.
  function fuse(g) {
    const st = game.state, on = st === 'turn' && game.fuse, lost = st === 'oops' || st === 'end' || st === 'over', y = S.at.desk + 16, x0 = 44, x1 = view.W - 22; if (fuseTime(game.run.chain.length) === 0) return;
    const k = on ? clamp(game.left / game.fuse, 0, 1) : lost ? (game.slow ? 0 : clamp(game.left / game.fuse, 0, 1)) : 1, x = x0 + (x1 - x0) * k, hot = on && k < 0.4;
    g.lineCap = 'round'; g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 4; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
    if (k > 0) { g.strokeStyle = INK; g.lineWidth = 11; g.beginPath(); g.moveTo(x0, y); g.lineTo(x, y); g.stroke(); g.strokeStyle = hot ? '#ff7a5c' : '#e8c48f'; g.lineWidth = 6; g.stroke(); }
    const r = 13 + (hot && !calm() ? Math.abs(Math.sin(S.t * 12)) * 3 : 0), boom = game.slow && lost;
    if (!boom) { g.fillStyle = INK; g.beginPath(); g.arc(26, y, r + 3, 0, 7); g.fill(); g.fillStyle = hot ? '#ff4658' : '#4b3b86'; g.beginPath(); g.arc(26, y, r, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(21, y - 5, 3.5, 0, 7); g.fill(); }
    if (on) { const s = 9 + Math.random() * 5; g.fillStyle = '#ff9d2e'; star(g, x, y, s + 4, S.t * 9); g.fillStyle = '#fff6c9'; star(g, x, y, s * 0.6, -S.t * 7); if (!calm() && Math.random() < 0.35) bit({ x, y, vx: 40 + Math.random() * 80, vy: -60 - Math.random() * 80, g: 420, r: 2.2, life: 0.35, c: '#ffd27a' }); }
  }
  function star(g, x, y, r, a) { g.beginPath(); for (let i = 0; i < 12; i++) { const q = a + i * 0.5236, d = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(q) * d, y + Math.sin(q) * d); } g.closePath(); g.fill(); }

  function button(g, w) {
    const b = S.btn[w], st = game.state, c = tint(w), mine = st === 'turn', dim = !(mine || b.lit > 0.05 || b.good > 0 || b.bad > 0) && st !== 'boom' && !(st === 'event' && S.bub && S.bub.card && S.bub.card.look), s = b.grow < 1 ? b.grow * (2 - b.grow) * (1 + Math.sin(b.grow * 3.14) * 0.18) : 1; if (s <= 0) return;
    const lip = Math.min(13, b.h * 0.1), down = b.push > 0.45 ? lip * 0.8 : 0, r = Math.min(24, b.h * 0.24), X = b.x + (b.bad > 0.5 && !calm() ? Math.sin(S.t * 60) * 7 * b.bad : 0), k = s * (1 + b.lit * 0.045 + (b.good > 0 ? Math.abs(Math.sin(S.t * 8)) * 0.05 : 0));
    g.save(); g.translate(X + b.w / 2, b.y + b.h / 2); g.scale(k, k); g.translate(-b.w / 2, -b.h / 2);
    if (b.lit > 0.05 || b.good > 0) { g.fillStyle = b.good > 0 ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,' + b.lit * 0.9 + ')'; box(g, -9, -9, b.w + 18, b.h + 22, r + 9); g.fill(); }
    g.fillStyle = INK; box(g, -4, -4, b.w + 8, b.h + 8 + 3, r + 4); g.fill();
    g.fillStyle = c.d; box(g, 0, lip, b.w, b.h - lip, r); g.fill();
    g.fillStyle = c.c; box(g, 0, down, b.w, b.h - lip, r); g.fill();
    g.fillStyle = 'rgba(255,255,255,.28)'; box(g, 7, down + 6, b.w - 14, Math.max(8, b.h * 0.13), 9); g.fill();
    const h = b.h - lip, cy = down + h / 2, up = b.h > b.w * 0.56 || b.w < 132, ic = up ? Math.min(h * 0.52, b.w * 0.5) : Math.min(h * 0.72, b.w * 0.34), size = up ? Math.min(h * 0.32, 52) : Math.min(h * 0.46, 50), room = up ? b.w - 18 : b.w - ic - 26, tw = Math.min(room, wideOf(g, T(w), size));
    if (up) { g.drawImage(pic(w), b.w / 2 - ic / 2, cy - h * 0.45 + 2, ic, ic); words(g, T(w), b.w / 2, cy + h * 0.29, size, '#fff', { max: room }); }
    else { const x0 = (b.w - ic - 8 - tw) / 2; g.drawImage(pic(w), x0, cy - ic / 2, ic, ic); words(g, T(w), x0 + ic + 8 + tw / 2, cy + 1, size, '#fff', { max: room }); }
    // On a computer: the key for it.
    if (!Arcade.touch) { g.fillStyle = 'rgba(23,17,46,.55)'; box(g, 9, down + 9, 25, 25, 7); g.fill(); words(g, T(w)[0], 21.5, down + 22.5, 16, '#fff', { flat: true }); }
    if (b.lit > 0) { g.fillStyle = 'rgba(255,255,255,' + b.lit * 0.38 + ')'; box(g, 0, down, b.w, b.h - lip, r); g.fill(); }
    if (b.bad > 0) { g.fillStyle = 'rgba(255,20,50,' + b.bad * 0.5 + ')'; box(g, 0, down, b.w, b.h - lip, r); g.fill(); }
    if (b.off) { g.globalAlpha = b.off; g.fillStyle = '#0d0822'; box(g, 0, lip, b.w, b.h - lip, r); g.fill(); g.fillStyle = '#1e1544'; box(g, 0, down, b.w, b.h - lip, r); g.fill(); words(g, '?', b.w / 2, cy + 2, h * 0.42, '#45358a', { flat: true }); g.globalAlpha = 1; }
    if (dim) { g.fillStyle = 'rgba(23,17,46,.42)'; box(g, -4, -4, b.w + 8, b.h + 11, r + 4); g.fill(); }
    else if (mine && game.over === w && !b.push) { g.fillStyle = 'rgba(255,255,255,.14)'; box(g, 0, down, b.w, b.h - lip, r); g.fill(); }
    g.restore();
  }

  function heart(g, x, y, s, c) { g.beginPath(); g.moveTo(x, y + s * 0.9); g.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.9, y - s * 1.1, x, y - s * 0.35); g.bezierCurveTo(x + s * 0.9, y - s * 1.1, x + s * 1.5, y - s * 0.1, x, y + s * 0.9); g.closePath(); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = s * 0.5; g.stroke(); g.fillStyle = c; g.fill(); }
  function top(g) {
    const y = view.tall ? 26 : 34, st = game.state;
    for (let i = 0; i < HEARTS; i++) { const k = S.hearts[i], x = 30 + i * 36; heart(g, x, y, 12.5, '#4b3b86'); if (k > 0.02) { heart(g, x, y, 12.5 * (0.4 + 0.6 * k), '#ff4658'); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(x - 5, y - 4, 2.6 * k, 0, 7); g.fill(); } }
    if (st !== 'say' && st !== 'turn') return;
    const mine = st === 'turn', text = mine ? 'YOUR TURN' : 'LISTEN', w = 122, x = view.W - 14 - w + (calm() ? 0 : Math.sin(S.t * 55) * 5 * S.deaf); // Whose turn it is.
    g.fillStyle = INK; box(g, x - 4, y - 19, w + 8, 38, 19); g.fill(); g.fillStyle = mine ? '#b8e65c' : S.deaf > 0.3 ? '#ff4658' : '#4b3b86'; box(g, x, y - 15, w, 30, 15); g.fill(); words(g, text, x + w / 2, y + 1, 19, mine ? INK : '#fff', { flat: true });
  }

  // The first two rounds: an arrow at the right button for somebody who waits.
  function arrow(g) {
    if (game.state !== 'turn' || game.idle < 1.6 || game.run.chain.length > 2) return;
    const q = game.run.need[game.run.at], b = q && S.btn[q.tap]; if (!b) return; const x = b.x + b.w / 2, y = b.y - 8 + Math.sin(S.t * 8) * 7;
    g.beginPath(); g.moveTo(x, y + 6); g.lineTo(x - 26, y - 22); g.lineTo(x - 11, y - 22); g.lineTo(x - 11, y - 52); g.lineTo(x + 11, y - 52); g.lineTo(x + 11, y - 22); g.lineTo(x + 26, y - 22); g.closePath(); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 10; g.stroke(); g.fillStyle = '#fff'; g.fill();
  }

  function bits(g) {
    for (const p of S.sparks) { const e = p.t, x = p.x0 + (p.x1 - p.x0) * e, y = p.y0 + (p.y1 - p.y0) * e - Math.sin(e * 3.14) * 30; g.fillStyle = INK; g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill(); g.fillStyle = p.c; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x - 2, y - 2, 3.5, 0, 7); g.fill(); }
    for (const o of S.bits) { const k = 1 - o.t / o.life; g.fillStyle = o.c; if (o.flat) { g.save(); g.globalAlpha = Math.min(1, k * 3); g.translate(o.x, o.y); g.rotate(o.a); g.scale(1, Math.sin(o.a * 1.7)); g.fillRect(-o.r, -o.r * 0.6, o.r * 2, o.r * 1.2); g.restore(); } else { g.beginPath(); g.arc(o.x, o.y, Math.max(0.1, o.r * k), 0, 7); g.fill(); } }
  }

  /* ---------- The game ---------- */
  const PRAISE = ['OK!', 'NICE!', 'GOOD!', 'HMM!', 'WOW!', 'SMART!', 'HOW?!', 'NO WAY!', 'STOP THAT!', 'BIG BRAIN!', 'ARE YOU A ROBOT?', 'GENIUS!'];
  const PARTY = ['#ff4658', '#ffd02e', '#2fcf66', '#3c9dff', '#ffffff', '#ff86c8'];
  const game = {
    color: 'var(--violet)', title: 'Reaction Chain', label: 'Chain', bestLabel: 'Best', quietScore: true, noBoard: true,
    intro: 'Say back what Jurtu says. The chain gets one word longer every round, and he tries to trick you.',
    hint: 'Click the words in the same order, or press their first letters: <kbd>Y</kbd> <kbd>N</kbd> <kbd>U</kbd> <kbd>D</kbd>. <kbd>P</kbd> to pause',
    get W() { layout(); return view.W; }, get H() { return view.H; },
    shareText: (s) => 'I said back ' + s.score + ' words in a row in Reaction Chain on jurtu.com, while Jurtu tried to trick me. Can you beat it?',

    // state: 'hello' (the first seconds), 'event' (he tells about a trick), 'say' (he says the chain), 'turn' (you do), 'boom' (it
    // was right: the chain goes off), 'oops' (it was wrong), 'end' (that was the last heart), 'over'. t: how long it has been that.
    state: 'hello', t: 0, over: null,

    reset() {
      this.run = newRun(); view.key = ''; S = null; layout(); freshLooks();
      this.state = 'hello'; this.t = 0; this.fuse = this.left = 0; this.fun = this.slow = false; this.nudge = null; this.over = null; this.idle = 0; this.why = '';
      const old = (Arcade.store.get('reactionchain') || 0) > 2; this.hold = old ? 1.1 : 2;
      speak({ text: old ? 'READY?' : 'SAY WHAT I SAY!' }); S.jump = 1;
    },

    // The next round: one more word, and maybe a trick.
    next() {
      const r = this.run, n = r.chain.length + 1; let trick = trickFor(n), rule = null, card = null;
      r.memory = r.dark = false; r.fake = ''; this.nudge = null;
      if (r.lies && !--r.lies) r.tint = null;
      if (trick === 'surprise') {
        if (!r.bag.length) r.bag = shuffle(SURPRISES.slice());
        while (n === 7 && (r.bag[0] === 'memory' || r.bag[0] === 'dark')) r.bag.push(r.bag.shift()); // Not the hardest ones first.
        trick = r.bag.shift();
      }
      if (trick === 'rule') {
        const made = newRule(r, n); rule = made.rule; r.rules.push(rule);
        card = { title: 'NEW RULE', row: ruleRow(rule), help: ruleHelp(rule), also: made.out ? 'And the old rule is gone: ' + ruleSays(made.out) + '.' : '', evil: true, rule, time: n === 4 ? 3.6 : made.out ? 3.6 : 3 };
        for (const c of S.chips) if (c.rule === made.out) c.out = 0.01;
      }
      if (trick === 'words') { r.fresh = LATER[n === 6 ? 0 : 1]; r.words.push(...r.fresh); r.slots.push(...r.fresh); card = { title: 'NEW WORDS', row: r.fresh.map((w) => '#' + w), look: true, time: 2.1 }; }
      if (trick === 'moved') { const was = r.slots.slice(); do shuffle(r.slots); while (r.slots.filter((w, i) => w !== was[i]).length < was.length - 1); place(true); card = { title: 'THE BUTTONS MOVED!', help: 'Look before you tap.', evil: true, look: true, time: 2.2 }; }
      if (trick === 'colours') { let c; do c = shuffle(r.words.slice()); while (c.some((w, i) => w === r.words[i])); r.tint = Object.fromEntries(r.words.map((w, i) => [w, c[i]])); r.lies = 2; card = { title: 'THE COLOURS LIE!', help: 'Read the words.', evil: true, look: true, time: 2.2 }; }
      if (trick === 'memory') { r.memory = true; card = { title: 'FROM MEMORY!', help: 'I only say the new word.', evil: true, time: 2.3 }; }
      if (trick === 'dark') { r.dark = true; r.found = []; card = { title: 'LIGHTS OUT SOON!', help: 'Learn where the buttons are.', evil: true, look: true, time: 2.8 }; }
      const w = newWord(r, n, rule); r.chain.push(w);
      if (trick === 'kidding') r.fake = pick(r.words.filter((x) => x !== w));
      this.trick = trick; layout(); // More words or rules need more room.
      if (!card) { this.sayIt(); return; }
      this.state = 'event'; this.t = 0; this.hold = card.time; speak({ card }); S.jump = 0.6;
      if (trick === 'words') snd.more(); else if (trick === 'moved') { snd.trick(); snd.swoosh(); } else snd.trick();
    },

    // He says the chain. again: after a mistake he says all of it, whatever the trick was.
    sayIt(again) {
      const r = this.run, n = r.chain.length, dur = sayTime(n), list = [{ text: again ? 'AGAIN!' : '', dur: again ? 0.7 : 0.25 }];
      const card = S.bub && S.bub.card; if (card && card.rule) S.chips.push({ rule: card.rule, wob: 0, x: view.bub.x, y: view.bub.y, k: 1.8 }); // From his bubble to its place above the buttons.
      hush(); links(n); for (const l of S.links) Object.assign(l, { fill: 0, c: '', skip: false, gone: 0, coming: false }, again ? null : { drop: 1 });
      r.chain.forEach((w, link) => {
        const last = link === n - 1; if (!last && r.memory && !again) return;
        if (last && r.fake && !again) list.push({ w: r.fake, link, dur: dur + 0.16 }, { text: 'JUST KIDDING!', dur: 0.95, joke: true });
        list.push({ w, link, dur: dur + (last ? 0.16 : 0) });
      });
      r.say = list; r.need = answer(r.chain, r.rules); r.at = 0; this.state = 'say'; this.t = 0; this.i = -1;
    },
    // One thing of that list.
    tell(q) {
      for (const w in S.btn) S.btn[w].on = false;
      if (!q.w) { if (q.text) { speak({ text: q.text }); if (q.joke) { snd.laugh(); S.jump = 0.8; } } else if (this.run.chain.length > 1) snd.clink(); return; }
      speak({ w: q.w }); snd.word(q.w); S.btn[q.w].on = true; S.links[q.link].pulse = 1;
    },

    turn() {
      const n = this.run.chain.length; this.state = 'turn'; this.t = this.idle = 0; this.slow = false;
      this.fuse = fuseTime(n) + (fuseTime(n) && this.run.memory ? 1 : 0); this.left = this.fuse + 1.2; // A little longer for the first tap.
      this.pass(); speak({ text: 'YOUR TURN!' });
    },
    // The words that are skipped, up to the next tap.
    pass() { const r = this.run, to = r.at < r.need.length ? r.need[r.at].link : r.chain.length; for (let i = 0; i < to; i++) if (!S.links[i].fill && !S.links[i].coming) S.links[i].skip = true; },

    // You tapped a word.
    tap(w) {
      const b = S.btn[w], r = this.run; if (!b) return; b.push = 1;
      if (this.state === 'hello' || this.state === 'event' || this.state === 'oops') { this.skip(); return; }
      if (this.state === 'say' && this.i === r.say.length - 1 && this.t > 0.2) { for (const x in S.btn) S.btn[x].on = false; this.turn(); } // He is saying the last word, and you know enough.
      if (this.state !== 'turn') { snd.deaf(); S.deaf = 1; return; }
      const q = r.need[r.at]; if (w !== q.tap) { this.wrong(w); return; }
      r.at++; this.left = this.fuse; this.idle = 0; this.nudge = null; snd.word(w); snd.tink(r.at / r.need.length); hush();
      S.bump = 1; if (!calm()) S.sqV += 1.8; if (r.dark && !r.found.includes(w)) r.found.push(w); // In the dark a button that was right has its light on again.
      const l = S.links[q.link], c = tint(w).c, h = hang(q.link, r.chain.length); l.coming = true;
      S.sparks.push({ x0: b.x + b.w / 2, y0: b.y + b.h / 3, x1: h.x, y1: h.y, c, t: 0, done: () => { l.coming = false; l.fill = q.part; l.c = c; l.pulse = 1; burst(h.x, h.y, 7, [c, '#fff'], 190); } });
      if (r.at < r.need.length) this.pass(); else { this.state = 'boom'; this.t = 0; this.i = 0; }
    },

    // A wrong word (w), or none in time (null). rule: the trick you fell for, if it was one: you tapped what he said, or a word
    // that he told you to skip, or a word once that you had to tap twice.
    wrong(w) {
      const r = this.run, q = r.need[r.at], word = 'It was ' + T(q.tap) + '!', skipped = r.chain.slice(r.at ? r.need[r.at - 1].link + 1 : 0, q.link); r.hearts--;
      const rule = !w || w === q.said || (q.rule && q.rule.kind === 'twice' && q.part === 1) ? q.rule : skipped.includes(w) ? r.rules.find((x) => x.a === w) : null;
      this.fun = !!rule || !!r.tint || r.dark || this.trick === 'moved'; this.slow = !w; r.dark = false; // fun: he got you with a trick, so he laughs.
      this.why = rule ? 'Jurtu got you with "' + ruleSays(rule) + '".' : (w ? '' : 'Too slow! ') + 'The next word was ' + T(q.tap) + '.';
      this.state = r.hearts > 0 ? 'oops' : 'end'; this.t = 0; this.hold = rule ? 2.6 : 2; S.hurt = 1;
      if (w) S.btn[w].bad = 1; S.btn[q.tap].good = 1.4; for (const c of S.chips) if (c.rule === rule) c.wob = 1;
      speak(rule ? { card: { title: w ? 'GOTCHA!' : 'TOO SLOW!', row: ruleRow(rule), help: ruleHelp(rule, rule === q.rule ? q.said : w) } } : { text: w ? word : 'Too slow! ' + word });
      if (w) snd.wrong(); else { snd.boom(); burst(26, S.at.desk + 16, 26, ['#ffd02e', '#ff8a34', '#fff'], 420); } if (this.fun) snd.laugh(0.35);
      try { if (navigator.vibrate) navigator.vibrate(90); } catch (e) {}
      Arcade.shake(7, 320); const k = r.hearts, x = 30 + k * 36; burst(x, view.tall ? 26 : 34, 12, ['#ff4658', '#fff'], 200);
      if (this.state === 'end') { snd.snap(); S.links.forEach((l) => { l.gone = 0.001; }); }
    },

    // The whole chain was right: it goes off, link by link.
    boom(dt) {
      const r = this.run, n = r.chain.length, step = clamp(0.8 / n, 0.045, 0.1);
      if (S.sparks.length) { this.t = Math.min(this.t, 0.12); return; } // The last spark is still on its way.
      while (this.i < n && this.t > 0.14 + this.i * step) {
        const l = S.links[this.i], h = hang(this.i, n); l.gone = 0.001; burst(h.x, h.y, 9, [l.c || '#6d61a3', '#fff', '#ffd02e'], 260); snd.pop(this.i, n); this.i++;
        if (this.i === n) this.cleared(n);
      }
      if (this.i >= n && this.t > 0.14 + n * step + 0.62) this.next();
    },
    cleared(n) {
      const r = this.run; r.done = n; setScore(n); S.jump = 1;
      speak({ text: n % 5 ? PRAISE[Math.min(PRAISE.length - 1, Math.floor((n - 1) / 1.6) + Math.floor(Math.random() * 2))] : n + ' IN A ROW!' });
      if (n % 5 === 0) {
        S.was = S.theme; S.theme = n / 5 % THEMES.length; S.fade = 1; this.t -= 0.4;
        for (let i = 0; i < (calm() ? 16 : 70); i++) bit({ flat: true, x: view.W * Math.random(), y: -20 - Math.random() * 90, vx: Math.random() * 120 - 60, vy: 60 + Math.random() * 160, g: 220, life: 1.8 + Math.random(), r: 5 + Math.random() * 5, va: Math.random() * 14 - 7, c: pick(PARTY) });
      }
      if (n % HEART_EVERY === 0 && r.hearts < HEARTS) { r.hearts++; snd.heart(); }
      if (n === 10 || n === 20) Arcade.stat('chain' + n);
    },

    finish() {
      const n = this.run.done; this.state = 'over';
      over(n, 'You said back ' + n + (n === 1 ? ' word. ' : ' words in a row. ') + this.why);
    },
    // The player leaves while the chain is still falling: the run is over, so it counts.
    finishNow() { if (this.state === 'end') this.finish(); },

    update(dt) {
      this.t += dt; const r = this.run;
      if (this.state === 'hello' && this.t > this.hold) this.next();
      else if (this.state === 'event' && this.t > this.hold) this.sayIt();
      else if (this.state === 'say') {
        const q = r.say[this.i], end = q ? q.dur : 0;
        if (q && this.t > end) { hush(); for (const w in S.btn) S.btn[w].on = false; }
        if (!q || this.t > end + (q.w ? GAP : 0)) { this.i++; this.t = 0; if (this.i < r.say.length) this.tell(r.say[this.i]); else this.turn(); }
      } else if (this.state === 'turn') {
        this.idle += dt; if (this.t > 0.8 && S.bub && S.bub.text === 'YOUR TURN!') hush();
        const q = r.need[r.at]; if (q.rule && r.chain.length < 8 && this.idle > 1.7) this.nudge = S.chips.find((c) => c.rule === q.rule); // Somebody who hesitates at the first rules: look here.
        if (this.fuse) {
          this.left -= dt; const k = this.left / this.fuse;
          if (k < 0.4 && (S.tick -= dt) < 0) { snd.tick(); S.tick = k < 0.2 ? 0.14 : 0.28; }
          if (this.left <= 0) this.wrong(null);
        }
      } else if (this.state === 'boom') this.boom(dt);
      else if (this.state === 'oops' && this.t > this.hold) this.sayIt(true);
      else if (this.state === 'end' && this.t > this.hold) this.finish();
      looks(dt);
    },

    /* ---------- Fingers, mouse and keys ---------- */
    press(down) { this.fresh = down; },
    // The site calls point() right after press() for a finger that lands, and again whenever it moves. Between two buttons the nearest one counts.
    point(p) {
      this.over = null; const m = view.gap / 2 + 1;
      for (const w in S.btn) { const b = S.btn[w].to; if (p.x >= b.x - m && p.x <= b.x + b.w + m && p.y >= b.y - m && p.y <= b.y + b.h + m) this.over = w; }
      if (!this.fresh) return; this.fresh = false;
      if (this.over) this.tap(this.over); else this.skip();
    },
    // A tap while he explains something: go on, but not before there was time to read it. The very first rule stays a bit longer.
    skip() { if (this.t > { hello: 0.6, event: this.run.chain.length === 4 ? 1.8 : 0.9, oops: 0.9 }[this.state]) this.t = 99; },
    key(e, down) {
      if (!down || e.repeat) return; const c = e.code, r = this.run;
      const w = c === 'ArrowUp' ? 'up' : c === 'ArrowDown' ? 'down' : /^(Digit|Numpad)[1-8]$/.test(c) ? r.slots[c.slice(-1) - 1] : r.words.find((x) => WORDS[x].key === c);
      if (w) this.tap(w); else if (c === 'Space' || c === 'Enter') this.skip();
    },
    stop() {},

    draw() {
      const g = Arcade.ctx; if (!S || !this.run) return;
      g.save(); backdrop(g); jurtu(g); if (S.dark) { g.fillStyle = 'rgba(9,5,26,' + 0.93 * S.dark + ')'; g.fillRect(0, 0, view.W, view.H); g.globalAlpha = S.dark; jurtu(g, true); g.globalAlpha = 1; }
      chain(g); fuse(g); sign(g); for (const w of this.run.slots) button(g, w); top(g); if (this.state !== 'over') bubble(g); chips(g); arrow(g); bits(g);
      if (S.hurt > 0) { g.globalAlpha = S.hurt * 0.35; g.fillStyle = '#ff1f3d'; g.fillRect(0, 0, view.W, view.H); g.globalAlpha = 1; }
      g.restore();
    },
  };

  Arcade.register('reactionchain', game);
})();
