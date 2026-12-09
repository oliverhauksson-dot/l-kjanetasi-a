/* Football Duel. Loaded on demand by js/arcade.js the first time the game is opened.
   1 against 1 arcade football, seen from the side: big heads, small bodies, one ball and two goals.
   Drawn on the canvas with plain JavaScript (no engine), so it loads fast on phones.

   Screens (game.phase): loading -> menu -> select (character) / board (leaderboard) / settings,
   and for a match: vs (who you play) -> intro (kick off) -> play -> goal -> result -> champion (cup won).

   Play: run, jump and kick. A ball that hits your head is a header. Running the same way for a moment turns into a sprint.
   Every touch of the ball fills your power bar a bit. When it is full, your next kick is a FIRE SHOT: a very fast shot in
   flames that knocks over anyone it hits. Then the bar is empty again.

   Modes:
   - CUP: beat 5 computer players in a row: Rookie, Beginner, Pro, Expert and Legend. A match is 60 seconds; a draw goes to
     NEXT GOAL WINS. Lose once and the cup is over. Points for the leaderboard: 10 a goal, 10 more for a fire shot goal,
     25 x the round for a win, 25 for a win without letting in a goal, and 100 for winning the cup.
   - 2 PLAYERS: two people on one device. No points.

   Keys: player 1 (and you against the computer) A D move, W jump, Space (or S) kick. Player 2: arrows and Down (or Enter) to kick.
   Against the computer the arrows work for you too. Menus: arrows + Space or Enter, Backspace to go back.
   Phone: on-screen buttons, best with the phone sideways. In 2 players each player has their own buttons in their corner.

   Saved on this device (localStorage "fb-save"): your character, settings, stats and your own top 10.
   Sizes are in the game's own pixels (800 x 450). The ground is at y = GROUND; a player's x, y is where their feet are. */
(() => {
  const { ctx, clamp, rand, font, setScore, over, sfx, cached } = Arcade;

  const W = 800, H = 450, GROUND = 392;
  const GOAL_W = 60, BAR_Y = 248, BAR_T = 10; // The goals: 60 px deep, the crossbar 144 px above the grass.
  const BALL_R = 15, HEAD_R = 30, BODY_R = 18, HEAD_UP = 80, BODY_UP = 32, HIP_UP = 26, LEG = 30;
  const G_PLAYER = 1800, G_BALL = 1150, JUMP_V = 700, RUN = 255, SPRINT = 320, SPRINT_AFTER = 0.45;
  const MATCH = 60; // Seconds in a match.
  const KICK_TIME = 0.2, KICK_HIT = 0.14, KICK_WAIT = 0.3;
  const MAX_BALL = 1400, FIRE_SPEED = 1150, STUN = 1.3, RISE = 0.4;
  const TAU = Math.PI * 2;
  const TOUCH = typeof matchMedia === 'function' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);
  const lerp = (a, b, k) => a + (b - a) * k;
  const fx01 = () => Math.random(); // Looks only (particles, crowd): never changes the game.

  /* ---------- The 12 characters (all made up) ----------
     style: hair. eyes: round, wide, sleepy, fierce, glasses or shades. mouth: grin, teeth, smirk or o.
     extra: freckles, beard, mustache, blush, headband, earring, bandaid or none.
     celeb: how they celebrate a goal (see celebrate()), shout: what they shout when they score. */
  const CHARS = [
    { name: 'Pip Puddle', short: 'PIP', shirt: '#4fb3ff', shorts: '#1d4f7a', trim: '#ffffff', skin: '#f2c9a0', hair: '#e8b04a', style: 'bowl', eyes: 'wide', mouth: 'o', extra: 'freckles', celeb: 'jump', shout: 'I DID IT?!', about: 'Still learning which end is the goal.' },
    { name: 'Bruno Brick', short: 'BRUNO', shirt: '#e8503a', shorts: '#5a1a12', trim: '#ffd56b', skin: '#c98d62', hair: '#2a1a12', style: 'flat', eyes: 'fierce', mouth: 'teeth', extra: 'mustache', celeb: 'flex', shout: 'BRICK WALL!', about: 'Strong as a wall, about as fast as one.' },
    { name: 'Kiko Quick', short: 'KIKO', shirt: '#7ad36b', shorts: '#2a5a22', trim: '#ffffff', skin: '#8a5a3a', hair: '#141014', style: 'spikes', eyes: 'round', mouth: 'grin', extra: 'none', celeb: 'slide', shout: 'TOO QUICK!', about: 'Fast feet, faster knee slides.' },
    { name: 'Vera Volley', short: 'VERA', shirt: '#b07cff', shorts: '#3d2470', trim: '#ffd56b', skin: '#f5d3b8', hair: '#c2412b', style: 'bun', eyes: 'round', mouth: 'smirk', extra: 'blush', celeb: 'spin', shout: 'VOLLEY QUEEN!', about: 'Never lets the ball touch the grass.' },
    { name: 'Max Volt', short: 'MAX', shirt: '#ffd23a', shorts: '#222222', trim: '#ff5a3a', skin: '#6b4226', hair: '#f4f4f4', style: 'mohawk', eyes: 'fierce', mouth: 'smirk', extra: 'headband', celeb: 'flip', shout: 'FULL POWER!', about: 'The champion. Fast, sharp and fiery.' },
    { name: 'Rosa Rocket', short: 'ROSA', shirt: '#ff6bb0', shorts: '#7a1f4f', trim: '#ffffff', skin: '#e0a77e', hair: '#5a2a7a', style: 'pigtails', eyes: 'wide', mouth: 'grin', extra: 'blush', celeb: 'dance', shout: 'BLAST OFF!', about: 'Shoots first, asks questions never.' },
    { name: 'Ollie Orbit', short: 'OLLIE', shirt: '#2b3f8f', shorts: '#f4f4f4', trim: '#5ce1e6', skin: '#4a2e1e', hair: '#1a1210', style: 'afro', eyes: 'round', mouth: 'grin', extra: 'earring', celeb: 'wave', shout: 'OUT OF THIS WORLD!', about: 'His hair has its own fan club.' },
    { name: 'Taro Tackle', short: 'TARO', shirt: '#ff8a3a', shorts: '#3a2a1a', trim: '#ffffff', skin: '#e8c19a', hair: '#e8c19a', style: 'bald', eyes: 'fierce', mouth: 'teeth', extra: 'bandaid', celeb: 'flex', shout: 'NO MERCY!', about: 'Has never once said sorry for a tackle.' },
    { name: 'Nia Net', short: 'NIA', shirt: '#20b2aa', shorts: '#0e4a46', trim: '#ffffff', skin: '#7a4a2e', hair: '#2a1410', style: 'ponytail', eyes: 'sleepy', mouth: 'smirk', extra: 'earring', celeb: 'spin', shout: 'NOTHING BUT NET!', about: 'So calm it is almost scary.' },
    { name: 'Gus Granite', short: 'GUS', shirt: '#5a5f6a', shorts: '#1e2026', trim: '#ffb347', skin: '#d8b08c', hair: '#7a7a7a', style: 'buzz', eyes: 'sleepy', mouth: 'smirk', extra: 'beard', celeb: 'moonwalk', shout: 'ROCK SOLID!', about: 'Old, slow and somehow always there.' },
    { name: 'Luna Loop', short: 'LUNA', shirt: '#e6e0ff', shorts: '#6a5acd', trim: '#6a5acd', skin: '#f7dcc6', hair: '#b9a6ff', style: 'bob', eyes: 'glasses', mouth: 'grin', extra: 'freckles', celeb: 'dance', shout: 'LOOPY GOAL!', about: 'Worked out the perfect angle in her head.' },
    { name: 'Zed Zoom', short: 'ZED', shirt: '#1a1a1a', shorts: '#b8e65c', trim: '#b8e65c', skin: '#b07850', hair: '#1a1a1a', style: 'quiff', eyes: 'shades', mouth: 'smirk', extra: 'none', celeb: 'moonwalk', shout: 'TOO COOL!', about: 'Wears sunglasses at night games too.' },
  ];
  const CELEB_NAME = { jump: 'Happy jumps', flex: 'Muscle flex', slide: 'Knee slide', spin: 'Twirl', flip: 'Backflip', dance: 'Victory dance', wave: 'Wave to the fans', moonwalk: 'Moonwalk' };

  /* ---------- The cup: 5 rounds, each computer player better than the last ----------
     speed: running speed (x the normal speed). react: seconds between decisions. predict: how well it works out where the
     ball will land (0 to 1). jump: how well it times jumps and headers. aim: how often it kicks when it can.
     err: how far off (px) it stands. keep: how much it hangs back to defend. power: how hard it shoots.
     fireIQ: 0 fires the fire shot at once, 1 saves it for a real chance at goal. */
  const TIERS = [
    { name: 'ROOKIE', char: 0, speed: 0.6, react: 0.36, predict: 0, jump: 0.18, aim: 0.45, err: 60, keep: 0.15, power: 0.78, fireIQ: 0 },
    { name: 'BEGINNER', char: 1, speed: 0.74, react: 0.27, predict: 0.35, jump: 0.38, aim: 0.62, err: 40, keep: 0.3, power: 0.9, fireIQ: 0.3 },
    { name: 'PRO', char: 5, speed: 0.86, react: 0.19, predict: 0.6, jump: 0.56, aim: 0.78, err: 26, keep: 0.38, power: 1, fireIQ: 0.6 },
    { name: 'EXPERT', char: 3, speed: 0.96, react: 0.13, predict: 0.85, jump: 0.74, aim: 0.9, err: 16, keep: 0.45, power: 1.06, fireIQ: 0.85 },
    { name: 'LEGEND', char: 4, speed: 1.06, react: 0.08, predict: 1, jump: 0.9, aim: 0.97, err: 8, keep: 0.55, power: 1.12, fireIQ: 1 },
  ];
  const SPARE = [9, 10, 7, 8, 6, 11, 2]; // Who plays a round instead, if you picked that round's player yourself.
  // The cup's 5 opponents when you play as character mine.
  function cupRivals(mine) {
    const used = new Set([mine]);
    return TIERS.map((t) => {
      let c = t.char;
      if (c === mine) c = SPARE.find((s) => !used.has(s) && !TIERS.some((u) => u.char === s));
      used.add(c);
      return c;
    });
  }

  /* ---------- Stadiums ---------- */
  const THEMES = [
    { id: 'night', name: 'NIGHT LIGHTS', need: '', ok: () => true,
      sky: ['#16123a', '#35306b'], stand: '#231e48', rows: ['#2b2552', '#2f2959'], grass: ['#47a844', '#3f9b3c'], line: 'rgba(255,255,255,0.75)', board: '#0d0a15', lights: true },
    { id: 'day', name: 'SUNNY DAY', need: 'Win 3 cup matches', ok: (s) => s.wins >= 3,
      sky: ['#5ec8ff', '#bfe9ff'], stand: '#6b7a99', rows: ['#7a89a8', '#8493b2'], grass: ['#5cc04a', '#52b041'], line: 'rgba(255,255,255,0.9)', board: '#1d2a4a', sun: true },
    { id: 'snow', name: 'SNOW CUP', need: 'Win 10 cup matches', ok: (s) => s.wins >= 10,
      sky: ['#2a3a5a', '#7d93b8'], stand: '#3a4a68', rows: ['#44557a', '#4b5d84'], grass: ['#5aa65a', '#519a51'], line: 'rgba(255,255,255,0.9)', board: '#0f1a30', lights: true, snow: true },
    { id: 'neon', name: 'NEON ARENA', need: 'Win the cup', ok: (s) => s.cups >= 1,
      sky: ['#07020f', '#1a0630'], stand: '#120424', rows: ['#1a0832', '#200a3c'], grass: ['#14301f', '#102a1a'], line: '#5ce1e6', board: '#000000', neon: true },
  ];

  /* ---------- Saved on this device ---------- */
  const SAVE_KEY = 'fb-save';
  const blankStats = () => ({ best: 0, cups: 0, wins: 0, goals: 0, fireGoals: 0, streak: 0, bestStreak: 0, matches: 0, clean: 0 });
  const save = (() => {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { d = null; }
    d = d && typeof d === 'object' ? d : {};
    return {
      char: Number.isInteger(d.char) && CHARS[d.char] ? d.char : 2,
      set: Object.assign({ music: true, sfx: true, shake: true, big: false, theme: 'night' }, d.set || {}),
      stats: Object.assign(blankStats(), d.stats || {}),
      top: Array.isArray(d.top) ? d.top.filter((t) => t && Number.isFinite(t.s)).slice(0, 10) : [],
    };
  })();
  function store() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* Private mode: nothing is kept. */ } }
  const theme = () => { const t = THEMES.find((x) => x.id === save.set.theme); return t && t.ok(save.stats) ? t : THEMES[0]; };

  /* ---------- Sound and music (Web Audio, made in code, nothing to download) ---------- */
  const A = {
    noise: null,
    mus: false, // True while music notes are being played: those follow the music setting instead of the sound one.
    ok() { return sfx.on && (this.mus ? save.set.music : save.set.sfx) && sfx.ac && sfx.ac.state === 'running'; },
    out(vol, t, d) {
      const ac = sfx.ac, g = ac.createGain();
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      g.connect(ac.destination);
      return g;
    },
    tone(f, d, type = 'square', vol = 0.05, to = 0, at = 0) {
      if (!this.ok()) return;
      try {
        const ac = sfx.ac, t = ac.currentTime + at, o = ac.createOscillator();
        o.type = type; o.frequency.setValueAtTime(f, t);
        if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
        o.connect(this.out(vol, t, d)); o.start(t); o.stop(t + d + 0.02);
      } catch (e) { /* Sound is only a bonus. */ }
    },
    // A burst of noise through a filter: thumps, crowd, explosions.
    hiss(d, vol, freq, q = 1, type = 'bandpass', to = 0, at = 0) {
      if (!this.ok()) return;
      try {
        const ac = sfx.ac, t = ac.currentTime + at;
        if (!this.noise) {
          this.noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
          const ch = this.noise.getChannelData(0);
          for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
        }
        const s = ac.createBufferSource(), f = ac.createBiquadFilter();
        s.buffer = this.noise; s.loop = true;
        f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
        if (to) f.frequency.exponentialRampToValueAtTime(to, t + d);
        s.connect(f); f.connect(this.out(vol, t, d)); s.start(t, Math.random()); s.stop(t + d + 0.02);
      } catch (e) { /* Sound is only a bonus. */ }
    },
    kick() { this.tone(160, 0.12, 'sine', 0.22, 50); this.hiss(0.05, 0.08, 2500, 1); },
    bounce(v) { this.tone(110, 0.08, 'sine', Math.min(0.12, v / 6000), 60); },
    header() { this.tone(330, 0.1, 'triangle', 0.12, 180); this.hiss(0.04, 0.05, 1800); },
    bar() { this.tone(980, 0.25, 'square', 0.04, 940); this.tone(1470, 0.2, 'triangle', 0.03); },
    jump() { this.tone(300, 0.1, 'square', 0.025, 560); },
    fire() { this.hiss(0.5, 0.2, 1200, 0.7, 'lowpass', 200); this.tone(220, 0.45, 'sawtooth', 0.08, 55); this.tone(880, 0.25, 'square', 0.03, 1760); },
    boom() { this.hiss(0.7, 0.3, 900, 0.5, 'lowpass', 80); this.tone(90, 0.5, 'sine', 0.25, 30); },
    fall() { this.tone(700, 0.45, 'triangle', 0.06, 160); },
    whistle(n = 1, len = 0.25) { for (let i = 0; i < n; i++) { this.tone(2900, len, 'square', 0.025, 2700, i * (len + 0.12)); this.tone(3050, len, 'sine', 0.02, 2950, i * (len + 0.12)); } },
    cheer(big = 1) { this.hiss(2.2 * big, 0.12 * big, 900, 0.6); this.hiss(1.8 * big, 0.06 * big, 2200, 0.8); },
    horn() { [262, 330, 392].forEach((f) => this.tone(f, 0.6, 'sawtooth', 0.025)); },
    click() { this.tone(660, 0.05, 'square', 0.03); },
    jingle(win) {
      const notes = win ? [72, 76, 79, 84, 79, 84] : [67, 64, 60, 55];
      notes.forEach((m, i) => this.tone(440 * 2 ** ((m - 69) / 12), win ? 0.16 : 0.3, 'square', 0.04, 0, i * (win ? 0.12 : 0.24)));
    },
  };

  // A short, original chiptune loop for the menus. Eighth notes; 0 = rest.
  const SONG = {
    bpm: 140,
    lead: [72, 0, 76, 79, 0, 76, 79, 81, 79, 0, 76, 0, 74, 0, 72, 0, 74, 0, 77, 81, 0, 77, 81, 83, 81, 0, 79, 0, 77, 0, 76, 0,
      72, 0, 76, 79, 0, 84, 0, 83, 81, 0, 79, 0, 76, 0, 79, 0, 77, 0, 76, 0, 74, 0, 71, 0, 72, 0, 0, 0, 79, 0, 72, 0],
    bass: [48, 0, 55, 0, 48, 0, 55, 0, 45, 0, 52, 0, 45, 0, 52, 0, 50, 0, 57, 0, 50, 0, 57, 0, 43, 0, 50, 0, 43, 0, 47, 0,
      48, 0, 55, 0, 48, 0, 55, 0, 45, 0, 52, 0, 45, 0, 52, 0, 41, 0, 48, 0, 43, 0, 50, 0, 48, 0, 43, 0, 48, 0, 0, 0],
  };
  const music = {
    on: false, next: 0, step: 0, timer: 0,
    want(on) {
      this.on = on;
      if (on && !this.timer) this.timer = setInterval(() => this.tick(), 50);
    },
    tick() {
      const ac = sfx.ac, c = Arcade.current();
      const live = this.on && save.set.music && sfx.on && ac && ac.state === 'running' && c && c.id === 'football' && Arcade.playing();
      if (!live) { this.next = 0; if (!this.on) { clearInterval(this.timer); this.timer = 0; } return; }
      const len = 60 / SONG.bpm / 2;
      if (this.next < ac.currentTime) this.next = ac.currentTime + 0.05;
      A.mus = true;
      while (this.next < ac.currentTime + 0.25) {
        const i = this.step % SONG.lead.length, t = this.next - ac.currentTime;
        const hz = (m) => 440 * 2 ** ((m - 69) / 12);
        if (SONG.lead[i]) A.tone(hz(SONG.lead[i]), len * 0.9, 'square', 0.018, 0, t);
        if (SONG.bass[i]) A.tone(hz(SONG.bass[i]), len * 1.6, 'triangle', 0.05, 0, t);
        if (i % 4 === 0) A.tone(120, 0.1, 'sine', 0.08, 45, t); // Drum.
        if (i % 4 === 2) A.hiss(0.08, 0.03, 3000, 0.8, 'bandpass', 0, t); // Snare.
        if (i % 2 === 1) A.hiss(0.03, 0.012, 8000, 1, 'highpass', 0, t); // Hi-hat.
        this.step++; this.next += len;
      }
      A.mus = false;
    },
  };

  /* ---------- Small helpers ---------- */
  // Pushes a circle (x, y, r) out of a box. Returns { nx, ny, d } (the way out and how far) or null if they don't touch.
  function circleBox(x, y, r, bx, by, bw, bh) {
    const cx = clamp(x, bx, bx + bw), cy = clamp(y, by, by + bh);
    const dx = x - cx, dy = y - cy, d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return null;
    if (d2 < 1e-6) { const up = y - by, down = by + bh - y; return up < down ? { nx: 0, ny: -1, d: up + r } : { nx: 0, ny: 1, d: down + r }; }
    const d = Math.sqrt(d2);
    return { nx: dx / d, ny: dy / d, d: r - d };
  }
  const BARS = [[0, BAR_Y, GOAL_W, BAR_T], [W - GOAL_W, BAR_Y, GOAL_W, BAR_T]];
  const NONE = () => ({ l: false, r: false, jump: false, kick: false });

  function makePlayer(side, ci, tier) {
    // side -1: the left player (attacks to the right), +1: the right player (attacks to the left).
    return { side, face: -side, ci, look: CHARS[ci], tier: tier || null, ai: tier ? { next: 0, tx: W / 2 } : null,
      x: W / 2 + side * 170, y: GROUND, vx: 0, vy: 0, ground: true,
      kickT: -1, kickWait: 0, kicked: false, power: 0, touchWait: 0, ready: false,
      stun: 0, rise: 0, fallDir: 1, fallA: 0, noHit: 0, blink: 0, held: 0, heldDir: 0, sprint: false, dustT: 0,
      squash: 0, tilt: 0, run: 0, headPulse: 0, emote: 'normal', emoteT: 0, celeb: null, spin: 0,
      inp: NONE(), was: { jump: false, kick: false } };
  }
  // The foot of the kicking leg: swings back, then fast up to the front during a kick.
  function foot(p) {
    let a = 1.35;
    if (p.kickT >= 0) {
      const t = p.kickT / KICK_TIME;
      a = t < 0.25 ? 1.35 + t / 0.25 * 0.6 : 1.95 - (t - 0.25) / 0.75 * 2.4;
      if (t > 0.75) a = -0.45 + (t - 0.75) / 0.25 * 1.8;
    }
    return { x: p.x + p.face * Math.cos(a) * LEG, y: p.y - HIP_UP + Math.sin(a) * LEG, a };
  }
  const down = (p) => p.stun > 0 || p.rise > 0;
  let booted = false; // The loading screen shows once a visit.

  /* ---------- The game ---------- */
  const game = {
    W, H, color: 'var(--lime)', title: 'Football Duel', label: 'Points', quietScore: true,
    intro: 'Beat 5 rivals in a row in the cup, or play a friend on one device.',
    hint: TOUCH
      ? 'Turn your phone sideways. ◀ ▶ run, ▲ jump, ⚽ kick. Touch the ball to fill your power bar for a fire shot.'
      : 'You: <kbd>A</kbd><kbd>D</kbd> or <kbd>←</kbd><kbd>→</kbd> run, <kbd>W</kbd> / <kbd>↑</kbd> jump, <kbd>Space</kbd> kick. Player 2: <kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd> and <kbd>↓</kbd> to kick. Menus: arrows, <kbd>Space</kbd>, <kbd>Backspace</kbd> back. <kbd>P</kbd> pause',
    keys: new Set(),
    fingers: new Map(), // pointerId -> { x, y } for every finger (or mouse button) on the game.
    touchy: TOUCH,
    ui: [], sel: 0,

    reset() {
      this.keys.clear(); this.fingers.clear();
      this.t = 0; this.fx = []; this.flash = 0; this.fade = 1; this.crowd = 0; this.murmur = 0;
      this.net = [{ y: 300, a: 0, t: 0 }, { y: 300, a: 0, t: 0 }];
      this.pts = 0; setScore(0);
      this.ball = { x: W / 2, y: 150, vx: 0, vy: 0, spin: 0, rot: 0, fire: 0, fireBy: null, last: null };
      if (!booted) { this.phase = 'loading'; this.wait = 1.1; this.mode = 'demo'; this.demo(); return; }
      this.toMenu();
    },
    stop() { this.keys.clear(); this.fingers.clear(); music.want(false); },
    go(phase) { this.phase = phase; this.sel = 0; this.fade = 1; this.ui = []; },

    /* ---------- Menus ---------- */
    toMenu() {
      this.go('menu'); this.mode = 'demo'; this.demo(); this.pts = 0; setScore(0);
      music.want(true);
    },
    // The match behind the menu: two computer players.
    demo() {
      let a = Math.floor(fx01() * 12), b = (a + 1 + Math.floor(fx01() * 11)) % 12;
      this.p1 = makePlayer(-1, a, TIERS[3]); this.p2 = makePlayer(1, b, TIERS[3]);
      this.goals = [0, 0]; this.clock = MATCH; this.golden = false;
      this.kickoff(0);
    },
    openSelect(who) { this.go('select'); this.who = who; this.pick = who === 1 ? save.char : (save.char + 1) % 12; },
    choose(i) {
      if (this.who === 1) { save.char = i; store(); A.horn(); this.toMenu(); return; }
      if (i === save.char) { A.tone(150, 0.2, 'square', 0.04); return; } // Player 1 already has that one.
      this.p2ci = i; A.horn(); this.startTwo();
    },
    openBoard() {
      this.go('board'); this.world = null;
      const api = /(^|\.)jurtu\.com$/.test(location.hostname) ? 'https://pocketarcade.net' : '';
      const ask = this.boardAsk = {};
      fetch(api + '/api/scores?game=football&all=1').then((r) => (r.ok ? r.json() : null)).then((d) => {
        if (this.boardAsk === ask) this.world = d && Array.isArray(d.scores) ? d.scores.slice(0, 10) : 'off';
      }).catch(() => { if (this.boardAsk === ask) this.world = 'off'; });
    },

    /* ---------- A match ---------- */
    startCup() {
      this.mode = 'cup'; this.round = 0; this.pts = 0; setScore(0);
      this.rivals = cupRivals(save.char);
      this.cup = { gf: 0, ga: 0, fire: 0, clean: 0 };
      this.toVs();
    },
    // The RESTART button during a match: the cup starts again from round 1, or a new 2 player match.
    restart() { if (this.mode === 'cup') this.startCup(); else this.startTwo(); },
    startTwo() { this.mode = 'two'; this.newMatch(); this.go('intro'); this.wait = 1.8; this.kickBanner(); },
    toVs() { this.newMatch(); this.go('vs'); this.wait = 0; music.want(false); A.horn(); },
    newMatch() {
      const cup = this.mode === 'cup';
      this.p1 = makePlayer(-1, save.char);
      this.p2 = cup ? makePlayer(1, this.rivals[this.round], TIERS[this.round]) : makePlayer(1, this.p2ci);
      this.goals = [0, 0]; this.clock = MATCH; this.golden = false; this.fireGoals = [0, 0]; this.mpts = [];
      this.scoreKick = [0, 0];
      this.kickoff(0);
      music.want(false);
    },
    kickBanner() {
      Arcade.banner('KICK OFF!', { sub: this.mode === 'cup' ? 'Round ' + (this.round + 1) + ' of 5 · ' + TIERS[this.round].name : this.p1.look.name + ' vs ' + this.p2.look.name, color: '#b8e65c' });
    },
    // Both players back to their places and the ball dropped in the middle. toward: the side it drifts to (0: straight down).
    kickoff(toward) {
      for (const p of [this.p1, this.p2]) {
        Object.assign(p, { x: W / 2 + p.side * 170, y: GROUND, vx: 0, vy: 0, ground: true, kickT: -1, stun: 0, rise: 0, fallA: 0, celeb: null, emote: 'normal', spin: 0, sprint: false, held: 0 });
      }
      Object.assign(this.ball, { x: W / 2, y: 150, vx: toward * 40, vy: 0, fire: 0, fireBy: null, last: null });
    },

    /* ---------- Input ---------- */
    key(e, down) {
      if (down && e.repeat) return;
      if (down) this.keys.add(e.code); else this.keys.delete(e.code);
      if (!down) return;
      if (this.menuish()) this.menuKey(e.code);
    },
    menuish() { return ['menu', 'select', 'board', 'settings', 'vs', 'result', 'champion'].includes(this.phase); },
    menuKey(code) {
      const items = this.ui.filter((u) => u.key !== false);
      if (this.phase === 'select') {
        const c = this.pick, step = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1, ArrowUp: -4, KeyW: -4, ArrowDown: 4, KeyS: 4 }[code];
        if (step) { this.pick = (c + step + 12) % 12; A.click(); return; }
        if (code === 'Space' || code === 'Enter') { this.choose(this.pick); return; }
        if (code === 'Backspace' || code === 'KeyX') { A.click(); this.toMenu(); }
        return;
      }
      if (['ArrowUp', 'ArrowLeft', 'KeyW', 'KeyA'].includes(code) && items.length) { this.sel = (this.sel - 1 + items.length) % items.length; A.click(); }
      else if (['ArrowDown', 'ArrowRight', 'KeyS', 'KeyD'].includes(code) && items.length) { this.sel = (this.sel + 1) % items.length; A.click(); }
      else if ((code === 'Space' || code === 'Enter') && items[this.sel]) { A.click(); items[this.sel].act(); }
      else if ((code === 'Backspace' || code === 'KeyX') && this.back) { A.click(); this.back(); }
    },
    touch(kind, id, p) {
      if (kind === 'up') { this.fingers.delete(id); return; }
      if (kind === 'down') {
        const u = this.ui.find((b) => p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h);
        if (u) { A.click(); u.act(); return; }
        if (this.menuish()) return;
      }
      this.fingers.set(id, p);
    },
    // The touch buttons for the current mode: { who: 1 or 2, act, x, y, r, icon }.
    buttons() {
      const big = save.set.big;
      if (this.mode === 'two') {
        const r = big ? 34 : 29, g = big ? 78 : 68;
        const set = (who, x0, dir) => [
          { who, act: 'l', x: x0, y: H - r - 6, r, icon: '◀' }, { who, act: 'r', x: x0 + dir * g, y: H - r - 6, r, icon: '▶' },
          { who, act: 'jump', x: x0, y: H - r - 6 - g, r, icon: '▲' }, { who, act: 'kick', x: x0 + dir * g, y: H - r - 6 - g, r, icon: 'K' },
        ];
        const a = set(1, r + 8, 1), b = set(2, W - r - 8, -1);
        b[0].act = 'r'; b[0].icon = '▶'; b[1].act = 'l'; b[1].icon = '◀'; // Player 2's arrows still point the right way.
        return a.concat(b);
      }
      const r = big ? 46 : 38, g = big ? 108 : 94;
      return [
        { who: 1, act: 'l', x: r + 14, y: H - r - 8, r, icon: '◀' }, { who: 1, act: 'r', x: r + 14 + g, y: H - r - 8, r, icon: '▶' },
        { who: 1, act: 'jump', x: W - r - 14 - g, y: H - r - 8, r, icon: '▲' }, { who: 1, act: 'kick', x: W - r - 14, y: H - r - 8, r, icon: 'K' },
      ];
    },
    readInput() {
      const k = this.keys, two = this.mode === 'two';
      const i1 = { l: k.has('KeyA'), r: k.has('KeyD'), jump: k.has('KeyW'), kick: k.has('Space') || k.has('KeyS') };
      const arrows = { l: k.has('ArrowLeft'), r: k.has('ArrowRight'), jump: k.has('ArrowUp'), kick: k.has('ArrowDown') || k.has('Enter') || k.has('ShiftRight') };
      let i2 = NONE();
      if (two) i2 = arrows; else for (const a in arrows) i1[a] = i1[a] || arrows[a];
      if (this.fingers.size) {
        const btns = this.buttons();
        for (const f of this.fingers.values()) {
          let best = null, bd = 1e9;
          for (const b of btns) { const d = Math.hypot(f.x - b.x, f.y - b.y); if (d < b.r * 1.45 && d < bd) { bd = d; best = b; } }
          if (best) (best.who === 1 ? i1 : i2)[best.act] = true;
        }
      }
      this.p1.inp = i1;
      if (two) this.p2.inp = i2;
    },

    /* ---------- The computer players ---------- */
    // Where the ball will be after t seconds, if nobody touches it.
    predict(t) {
      const b = this.ball;
      let x = b.x, y = b.y, vx = b.vx, vy = b.vy;
      for (let s = 0; s < t; s += 1 / 60) {
        vy += G_BALL / 60; vx *= 1 - 0.12 / 60; x += vx / 60; y += vy / 60;
        if (y > GROUND - BALL_R) { y = GROUND - BALL_R; vy = vy > 90 ? -vy * 0.6 : 0; vx *= 0.98; }
        if (x < BALL_R) { x = BALL_R; vx = Math.abs(vx) * 0.5; }
        if (x > W - BALL_R) { x = W - BALL_R; vx = -Math.abs(vx) * 0.5; }
      }
      return { x, y };
    },
    think(dt, p) {
      const b = this.ball, L = p.tier, ai = p.ai, f = p.face, inp = NONE();
      p.inp = inp;
      if (down(p)) return;
      ai.next -= dt;
      if (ai.next <= 0) {
        ai.next = L.react * rand(0.7, 1.3);
        // Where to stand: just behind where the ball is going, so a kick sends it towards the other goal.
        const reach = clamp(Math.abs(b.x - p.x) / (RUN * L.speed), 0.1, 0.8);
        const q = this.predict(reach * (0.3 + 0.7 * L.predict));
        const px = clamp(lerp(b.x + b.vx * 0.12, q.x, L.predict), 20, W - 20);
        // The ball behind the player (nearer its own goal): get back round it first.
        let tx = (px - p.x) * f < 6 ? px - f * 60 : px - f * 26;
        // Hang back a little when the ball is far away on the other half.
        const home = W / 2 - f * W * 0.22;
        if ((px - W / 2) * f > W * 0.1) tx += (home - tx) * L.keep * 0.6;
        ai.tx = clamp(tx + rand(-L.err, L.err), f < 0 ? GOAL_W + 10 : 30, f < 0 ? W - 30 : W - GOAL_W - 10);
        ai.kickOk = Math.random() < L.aim;
        ai.jumpOk = Math.random() < L.jump;
        ai.smart = Math.random() < L.fireIQ;
      }
      const dx = ai.tx - p.x;
      if (dx < -8) inp.l = true; else if (dx > 8) inp.r = true;
      // Ball in front of the feet: kick it. A smart player keeps a fire shot for a real chance at goal.
      const fx = (b.x - p.x) * f, fy = b.y - (p.y - HIP_UP);
      if (ai.kickOk && fx > -6 && fx < 64 && fy > -70 && fy < 40) {
        inp.kick = true;
        if (p.power >= 1 && ai.smart) inp.fireOk = Math.abs((f > 0 ? W : 0) - b.x) < 470 && fy > -50;
      }
      // A high ball coming near: jump for a header.
      const hx = Math.abs(b.x - p.x), headY = p.y - HEAD_UP;
      if (ai.jumpOk && p.ground && b.y < headY + 10 && b.y > headY - 170 && hx < 70 + Math.abs(b.vx) * 0.12 && (b.vy > -200 || hx < 40)) inp.jump = true;
      // A shot coming at its goal: jump to block it.
      if (ai.jumpOk && L.jump > 0.5 && p.ground && -b.vx * f > 300 && fx > 0 && fx < 200 && b.y < headY - 10) inp.jump = true;
      // Running back to a ball that is behind, near the feet: hop over it instead of pushing it into its own goal.
      if (p.ground && fx < 10 && fx > -75 && b.y > p.y - 70 && dx * f < 0) { inp.jump = true; inp.kick = false; }
    },

    /* ---------- One step ---------- */
    update(dt) {
      this.t += dt;
      this.fx = this.fx.filter((q) => (q.life -= dt) > 0);
      for (const q of this.fx) { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += (q.g ?? 600) * dt; if (q.drag) { q.vx *= 1 - q.drag * dt; q.vy *= 1 - q.drag * dt; } }
      this.flash = Math.max(0, this.flash - dt); this.fade = Math.max(0, this.fade - dt * 3.5);
      this.crowd = Math.max(0, this.crowd - dt * 0.35);
      for (const n of this.net) { n.t += dt; n.a *= Math.exp(-dt * 3); }
      if (theme().snow && fx01() < dt * 30) this.fx.push({ x: fx01() * W, y: -5, vx: rand(-15, 15), vy: rand(30, 60), g: 0, life: 9, kind: 'snow', size: rand(1.5, 3) });
      if (this.phase === 'loading') {
        this.wait -= dt; this.physics(dt, true);
        if (this.wait <= 0) { booted = true; this.toMenu(); }
        return;
      }
      if (this.phase === 'menu' || this.phase === 'select' || this.phase === 'board' || this.phase === 'settings') {
        // The match behind the menus plays itself.
        if (this.mode === 'demo') { this.think(dt, this.p1); this.think(dt, this.p2); this.physics(dt, true); }
        return;
      }
      if (this.phase === 'champion') {
        this.physics(dt);
        if (fx01() < dt * 2.5) this.firework(rand(120, W - 120), rand(60, 200));
        this.crowd = 1;
        return;
      }
      if (this.sideways()) return; // Waiting for the phone to be turned sideways.
      if (this.phase === 'vs') { this.wait += dt; return; }
      // The crowd murmurs during a match.
      this.murmur -= dt;
      if (this.murmur <= 0) { this.murmur = 2; A.hiss(2.4, 0.012 + this.crowd * 0.03, 700, 0.5); }
      if (this.phase !== 'play') {
        // Kick off, goal, full time and the result: the ball and players still move, but nobody controls them.
        this.p1.inp = NONE(); this.p2.inp = NONE();
        if (this.phase !== 'intro') this.physics(dt);
        if (this.phase === 'result') return;
        this.wait -= dt;
        if (this.wait <= 0) this.next();
        return;
      }
      this.readInput();
      if (this.mode === 'cup') this.think(dt, this.p2);
      this.physics(dt);
      if (this.phase !== 'play') return;
      this.clock -= dt;
      if (this.clock <= 0 && !this.golden) {
        this.clock = 0;
        if (this.goals[0] === this.goals[1]) {
          this.golden = true;
          Arcade.banner('NEXT GOAL WINS', { sub: 'It is a draw!', color: '#ffd56b', style: 'slam' });
          A.whistle(2, 0.15); this.crowd = 0.8;
        } else this.fullTime();
      }
    },
    next() {
      if (this.phase === 'intro') { this.phase = 'play'; A.whistle(1, 0.35); this.crowd = Math.max(this.crowd, 0.3); return; }
      if (this.phase === 'goal') {
        if (this.golden) { this.fullTime(); return; }
        this.kickoff(this.lastGoal === 0 ? 1 : -1);
        this.phase = 'intro'; this.wait = 1.0; return;
      }
      if (this.phase === 'end') { this.go('result'); this.ui = []; }
    },

    /* ---------- Goals and results ---------- */
    scored(who) { // who: 0 = the left player scored, 1 = the right player.
      const b = this.ball, scorer = who === 0 ? this.p1 : this.p2, loser = who === 0 ? this.p2 : this.p1;
      const fire = b.fire > 0 && b.fireBy === scorer;
      this.goals[who]++; this.lastGoal = who; this.scoreKick[who] = 1;
      if (fire) this.fireGoals[who]++;
      this.phase = 'goal'; this.wait = 2.4; this.flash = 0.3; this.crowd = 1;
      const cup = this.mode === 'cup', mine = who === 0;
      if (cup && mine) {
        this.add(10); if (fire) this.add(10);
        save.stats.goals++; if (fire) { save.stats.fireGoals++; Arcade.stat('fbfire'); }
      }
      Arcade.banner(fire ? 'FIRE GOAL!' : 'GOAL!', { sub: scorer.look.name + (cup && mine ? (fire ? ' · +20' : ' · +10') : ''), color: fire ? '#ff8a3a' : '#b8e65c', style: 'slam', hold: 1100 });
      if (cup && !mine) A.jingle(false); else { A.horn(); }
      A.cheer(1.2); A.whistle(1, 0.2);
      this.shake(8, 350);
      this.celebrate(scorer); loser.emote = 'sad'; loser.emoteT = 3;
      // Confetti and a burst from the goal.
      const gx = who === 0 ? W - GOAL_W / 2 : GOAL_W / 2;
      this.burst(gx, BAR_Y + 70, fire ? ['#ff5a3a', '#ffb347', '#ffd56b'] : ['#ffffff', '#ffd56b'], 26, 420);
      for (let i = 0; i < 60; i++) this.fx.push({ x: rand(W * 0.2, W * 0.8), y: -10, vx: rand(-60, 60), vy: rand(40, 160), g: 40, drag: 0.6, life: rand(2, 3.5), kind: 'confetti', c: ['#ffd56b', '#ff6b9a', '#5ce1e6', '#b8e65c', '#fff', '#a78bfa'][i % 6], spin: rand(0, 6) });
    },
    add(n) { this.pts += n; setScore(this.pts); },
    fullTime() {
      this.phase = 'end'; this.wait = 1.6;
      const [a, b] = this.goals, cup = this.mode === 'cup', won = a > b;
      A.whistle(3, 0.3);
      const winner = won ? this.p1 : this.p2, loser = won ? this.p2 : this.p1;
      this.celebrate(winner); loser.emote = 'sad'; loser.emoteT = 9;
      this.res = { won, a, b, lines: [], unlocked: [] };
      if (!cup) { A.jingle(true); return; }
      const before = THEMES.filter((t) => t.ok(save.stats)).map((t) => t.id);
      const s = save.stats;
      s.matches++;
      this.cup.gf += a; this.cup.ga += b; this.cup.fire += this.fireGoals[0];
      const L = this.res.lines;
      L.push(['Goals', a + ' x 10', a * 10]);
      if (this.fireGoals[0]) L.push(['Fire shot goals', this.fireGoals[0] + ' x 10', this.fireGoals[0] * 10]);
      if (won) {
        const winPts = 25 * (this.round + 1);
        this.add(winPts); L.push(['Win in round ' + (this.round + 1), '25 x ' + (this.round + 1), winPts]);
        s.wins++; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak);
        Arcade.stat('fbwin');
        if (b === 0) { this.add(25); L.push(['Clean sheet', 'no goals let in', 25]); s.clean++; this.cup.clean++; Arcade.stat('fbclean'); }
        if (this.round === 4) { this.add(100); L.push(['Cup winner', 'all 5 beaten', 100]); s.cups++; Arcade.stat('fbcup'); }
        A.jingle(true);
      } else { s.streak = 0; A.jingle(false); }
      this.res.unlocked = THEMES.filter((t) => t.ok(s) && !before.includes(t.id)).map((t) => t.name);
      store();
    },
    // CONTINUE on the result screen.
    afterMatch() {
      const { won, a, b } = this.res;
      if (this.mode === 'two') {
        const w = won ? this.p1.look.name : this.p2.look.name;
        over(0, w + ' won ' + Math.max(a, b) + ' - ' + Math.min(a, b) + '. Points only count in the cup.', (won ? 'PLAYER 1' : 'PLAYER 2') + ' WINS!');
        return;
      }
      if (won && this.round < 4) { this.round++; this.toVs(); return; }
      if (won) { this.go('champion'); this.celebrate(this.p1); A.jingle(true); A.cheer(1.5); music.want(true); return; }
      this.finish(false);
    },
    finish(champ) {
      const s = save.stats;
      s.best = Math.max(s.best, this.pts);
      if (this.pts > 0) {
        save.top.push({ s: this.pts, r: champ ? 6 : this.round + 1, c: save.char, d: new Date().toISOString().slice(0, 10) });
        save.top.sort((x, y) => y.s - x.s); save.top = save.top.slice(0, 10);
      }
      store();
      const c = this.cup;
      if (champ) over(this.pts, 'You beat all 5 and won the cup! Goals ' + c.gf + '-' + c.ga + ', ' + c.fire + ' fire shot goals. ' + this.pts + ' points.', 'CHAMPION!');
      else over(this.pts, 'Knocked out in round ' + (this.round + 1) + ' (' + TIERS[this.round].name.toLowerCase() + ') by ' + this.p2.look.name + ', ' + this.res.a + '-' + this.res.b + '. ' + this.pts + ' points.');
    },
    celebrate(p) { p.celeb = { type: p.look.celeb, t: 0 }; p.emote = 'happy'; p.emoteT = 99; p.say = p.look.shout; p.sayT = 1.8; },

    /* ---------- Effects ---------- */
    shake(power, ms) { if (save.set.shake) Arcade.shake(power, ms); },
    burst(x, y, cols, n, speed) {
      for (let i = 0; i < n; i++) { const a = fx01() * TAU, v = speed * (0.3 + fx01() * 0.7); this.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 300, drag: 2, life: rand(0.3, 0.7), kind: 'spark', c: cols[i % cols.length], size: rand(2, 4) }); }
    },
    ring(x, y, c, r = 40) { this.fx.push({ x, y, vx: 0, vy: 0, g: 0, life: 0.35, max: 0.35, kind: 'ring', c, r }); },
    dust(x, y, n = 4, dir = 0) { for (let i = 0; i < n; i++) this.fx.push({ x: x + rand(-6, 6), y: y - 2, vx: dir * rand(20, 80) + rand(-40, 40), vy: rand(-70, -20), g: 80, drag: 3, life: rand(0.3, 0.55), max: 0.55, kind: 'dust', size: rand(4, 8) }); },
    firework(x, y) {
      const c = ['#ffd56b', '#ff6b9a', '#5ce1e6', '#b8e65c', '#a78bfa', '#ff8a3a'][Math.floor(fx01() * 6)];
      for (let i = 0; i < 36; i++) { const a = i / 36 * TAU, v = rand(120, 200); this.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 120, drag: 1.2, life: rand(0.9, 1.4), kind: 'spark', c, size: 3 }); }
      A.hiss(0.4, 0.06, 500, 0.6, 'lowpass', 120);
    },
    knock(p, dir, hard) {
      if (down(p)) return;
      p.stun = STUN * (hard ? 1 : 0.5); p.fallDir = dir * p.face < 0 ? 1 : -1; // Falls backwards when hit from the front.
      p.vx = dir * (hard ? 420 : 220); p.vy = hard ? -420 : -200; p.ground = false; p.kickT = -1;
      p.emote = 'dizzy'; p.emoteT = STUN + RISE;
      A.fall();
    },
    touched(p, amt) {
      if (p.touchWait > 0) return;
      p.touchWait = 0.45;
      const was = p.power;
      p.power = Math.min(1, p.power + amt);
      if (was < 1 && p.power >= 1) { A.tone(660, 0.12, 'square', 0.04, 1320); this.fx.push({ x: p.x, y: p.y - HEAD_UP - 50, vx: 0, vy: -30, g: 0, life: 1, kind: 'text', text: 'FIRE READY!', c: '#ff8a3a' }); }
    },

    /* ---------- Physics ---------- */
    physics(dt, quiet) {
      const b = this.ball, players = [this.p1, this.p2];
      for (const p of players) this.movePlayer(p, dt, quiet);
      // The two players can't walk through each other; landing on a head bounces you off.
      const [a, c] = players, gap = a.x - c.x;
      if (Math.abs(gap) < 50 && Math.abs(a.y - c.y) < 90 && !down(a) && !down(c)) {
        const push = (50 - Math.abs(gap)) / 2 * (gap < 0 ? -1 : 1);
        a.x = clamp(a.x + push, HEAD_R + 4, W - HEAD_R - 4); c.x = clamp(c.x - push, HEAD_R + 4, W - HEAD_R - 4);
        for (const [top, low] of [[a, c], [c, a]]) if (top.vy > 0 && top.y < low.y - HEAD_UP && top.y > low.y - HEAD_UP - HEAD_R - 10) { top.vy = -JUMP_V * 0.55; top.vx += (top.x < low.x ? -1 : 1) * 120; low.headPulse = 1; }
      }
      // Kicks.
      for (const p of players) {
        if (p.kickT < 0 || p.kicked || p.kickT > KICK_HIT + 0.04) continue;
        const f = foot(p), fx = (b.x - p.x) * p.face, fy = b.y - (p.y - HIP_UP);
        const near = Math.hypot(b.x - f.x, b.y - f.y) < BALL_R + 20 || (fx > -8 && fx < 64 && fy > -64 && fy < 44);
        if (near) this.kick(p, fx, fy, quiet);
      }
      // The ball, in two half steps so a fast shot can't pass through a head.
      for (let s = 0; s < 2; s++) this.ballStep(dt / 2, quiet);
    },
    movePlayer(p, dt, quiet) {
      const out = down(p) || p.celeb;
      const i = out ? NONE() : p.inp;
      p.noHit = Math.max(0, p.noHit - dt); p.kickWait = Math.max(0, p.kickWait - dt); p.touchWait = Math.max(0, p.touchWait - dt);
      p.headPulse = Math.max(0, p.headPulse - dt * 4); p.squash *= Math.exp(-dt * 9);
      if (p.sayT > 0) p.sayT -= dt;
      if (p.emoteT > 0) { p.emoteT -= dt; if (p.emoteT <= 0) p.emote = 'normal'; }
      if (p.stun > 0) { p.stun -= dt; if (p.stun <= 0) { p.stun = 0; p.rise = RISE; } } else if (p.rise > 0) p.rise = Math.max(0, p.rise - dt);
      // Running, and sprinting after holding the same way for a moment.
      const dir = (i.r ? 1 : 0) - (i.l ? 1 : 0);
      if (dir && dir === p.heldDir) p.held += dt; else { p.held = 0; p.heldDir = dir; }
      p.sprint = dir !== 0 && p.held > SPRINT_AFTER;
      let want = dir * (p.sprint ? SPRINT : RUN) * (p.tier ? p.tier.speed : 1);
      if (p.celeb) want = this.celebMove(p, dt);
      if (down(p)) want = p.ground ? 0 : p.vx;
      const acc = p.ground ? (down(p) ? 900 : 3200) : 1600;
      p.vx += clamp(want - p.vx, -acc * dt, acc * dt);
      if (i.jump && !p.was.jump && p.ground) { p.vy = -JUMP_V; p.ground = false; p.squash = -0.8; if (!quiet) A.jump(); this.dust(p.x, GROUND, 3); }
      if (i.kick && !p.was.kick && p.kickWait <= 0) { p.kickT = 0; p.kicked = false; p.kickWait = KICK_WAIT; p.emote = 'effort'; p.emoteT = 0.35; }
      p.was.jump = i.jump; p.was.kick = i.kick;
      const vyBefore = p.vy, wasGround = p.ground;
      p.vy += G_PLAYER * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.y >= GROUND) {
        p.y = GROUND; p.vy = 0; p.ground = true;
        if (!wasGround && vyBefore > 300) { p.squash = Math.min(1, vyBefore / 900); this.dust(p.x, GROUND, 5); if (down(p)) { this.shake(3, 150); A.bounce(500); } }
      } else p.ground = false;
      if (p.x < HEAD_R + 4 || p.x > W - HEAD_R - 4) { p.x = clamp(p.x, HEAD_R + 4, W - HEAD_R - 4); if (down(p)) p.vx *= -0.3; }
      // Heads bump the crossbars.
      if (!down(p)) for (const [bx, by, bw, bh] of BARS) {
        const h = circleBox(p.x, p.y - HEAD_UP, HEAD_R, bx, by, bw, bh);
        if (h) { p.x += h.nx * h.d; p.y += h.ny * h.d; if (h.ny > 0.5 && p.vy < 0) { p.vy = 0; p.headPulse = 1; } if (Math.abs(h.nx) > 0.5) p.vx = 0; }
      }
      if (p.kickT >= 0) { p.kickT += dt; if (p.kickT > KICK_TIME) p.kickT = -1; }
      if (p.blink > 0) p.blink -= dt; else if (fx01() < dt * 0.4) p.blink = 0.12;
      // Looks: lean into the run, the run cycle, falling over and getting up, sprint dust.
      const lean = down(p) ? 0 : p.ground ? p.vx / RUN * 0.13 : clamp(p.vx / RUN * 0.08 + p.vy * 0.0002 * p.face, -0.3, 0.3);
      p.tilt += (lean - p.tilt) * Math.min(1, dt * 12);
      p.run += Math.abs(p.vx) * dt * 0.045;
      const fallTo = p.stun > 0 ? p.fallDir * 1.5 : 0;
      p.fallA += (fallTo - p.fallA) * Math.min(1, dt * (p.stun > 0 ? 10 : 6));
      if (p.sprint && p.ground) { p.dustT -= dt; if (p.dustT <= 0) { p.dustT = 0.07; this.dust(p.x - Math.sign(p.vx) * 10, GROUND, 1, -Math.sign(p.vx)); } }
    },
    // Moves during a goal celebration: returns the running speed the player wants.
    celebMove(p, dt) {
      const c = p.celeb; c.t += dt;
      const t = c.t;
      switch (c.type) {
        case 'jump': if (p.ground && t > 0.2) { p.vy = -480; p.ground = false; } return 0;
        case 'flip': if (p.ground && (t < 0.1 || (t > 1.2 && t < 1.25))) { p.vy = -760; p.ground = false; c.flipAt = t; } return 0;
        case 'slide': if (t < 0.15) return p.face * 200; if (t < 1) { if (p.ground && fx01() < 0.5) this.dust(p.x, GROUND, 1, -p.face); return p.vx * 0.985; } return 0;
        case 'moonwalk': return -p.face * 70;
        case 'dance': if (p.ground && (t % 0.5) < dt) { p.vy = -260; p.ground = false; } return Math.sin(t * 6) * 60;
        case 'wave': if (p.ground && (t % 0.9) < dt) { p.vy = -320; p.ground = false; } return 0;
        default: return 0;
      }
    },
    kick(p, fx, fy, quiet) {
      const b = this.ball;
      p.kicked = true; p.noHit = 0.12;
      const fire = p.power >= 1 && p.inp.fireOk !== false;
      const mult = p.tier ? p.tier.power : 1;
      let vx, vy;
      if (fire) { vx = FIRE_SPEED; vy = fy < -30 ? 40 : -150; }
      else if (fy < -34) { vx = 650 * mult; vy = -170; } // A volley at waist height: hard and flat.
      else if (fy > 10) { vx = 520 * mult; vy = -520; } // Under the ball: a chip, high over the other player.
      else { vx = 610 * mult; vy = -380; }
      b.vx = vx * p.face + p.vx * 0.35; b.vy = vy + Math.min(0, p.vy) * 0.3;
      b.last = p; b.spin = -p.face * 14;
      if (fire) {
        p.power = 0; b.fire = 1.6; b.fireBy = p;
        p.emote = 'effort'; p.emoteT = 0.8; p.squash = -0.6;
        this.shake(7, 300); this.flash = 0.15; this.crowd = Math.max(this.crowd, 0.7);
        this.burst(b.x, b.y, ['#ff5a3a', '#ffb347', '#ffd56b', '#fff2a8'], 30, 380); this.ring(b.x, b.y, '#ffb347', 60);
        if (!quiet) A.fire();
        if (!quiet) this.fx.push({ x: p.x, y: p.y - HEAD_UP - 50, vx: 0, vy: -40, g: 0, life: 0.9, kind: 'text', text: 'FIRE SHOT!', c: '#ffb347' });
      } else {
        if (b.fireBy && b.fireBy !== p) { b.fire = 0; b.fireBy = null; }
        this.touched(p, 0.055);
        this.ring(b.x, b.y, '#ffffff', 26);
        if (!quiet) A.kick();
      }
    },
    ballStep(dt, quiet) {
      const b = this.ball, players = [this.p1, this.p2];
      b.vy += G_BALL * dt; b.vx *= 1 - 0.12 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      const rolling = b.y > GROUND - BALL_R - 1;
      b.spin += (b.vx / BALL_R - b.spin) * Math.min(1, dt * (rolling ? 12 : 0.5));
      b.rot += b.spin * dt;
      if (b.fire > 0) {
        b.fire -= dt;
        if (fx01() < 0.9) this.fx.push({ x: b.x + rand(-5, 5), y: b.y + rand(-5, 5), vx: -b.vx * 0.08 + rand(-30, 30), vy: -b.vy * 0.08 + rand(-60, -10), g: -80, life: rand(0.25, 0.45), max: 0.45, kind: 'flame', size: rand(7, 13) });
      }
      // Grass, roof and the walls behind the goals.
      if (b.y > GROUND - BALL_R) {
        b.y = GROUND - BALL_R;
        if (b.vy > 0) {
          if (b.vy > 160 && !quiet) A.bounce(b.vy);
          if (b.vy > 350) this.dust(b.x, GROUND, 2);
          b.vy = b.vy > 90 ? -b.vy * 0.6 : 0;
        }
        b.vx *= 1 - 1.1 * dt;
      }
      if (b.y < BALL_R) { b.y = BALL_R; b.vy = Math.abs(b.vy) * 0.6; }
      const inNet = b.y > BAR_Y;
      for (const [side, wall] of [[0, BALL_R], [1, W - BALL_R]]) {
        const hit = side === 0 ? b.x < wall : b.x > wall;
        if (!hit) continue;
        if (inNet && Math.abs(b.vx) > 60) { const n = this.net[side]; n.y = b.y; n.a = Math.min(1, Math.abs(b.vx) / 500); n.t = 0; }
        b.x = wall; b.vx = (side === 0 ? 1 : -1) * Math.abs(b.vx) * (inNet ? 0.15 : 0.6);
      }
      // Crossbars.
      for (const [bx, by, bw, bh] of BARS) {
        const h = circleBox(b.x, b.y, BALL_R, bx, by, bw, bh);
        if (!h) continue;
        b.x += h.nx * h.d; b.y += h.ny * h.d;
        const vn = b.vx * h.nx + b.vy * h.ny;
        if (vn < 0) {
          b.vx -= 1.7 * vn * h.nx; b.vy -= 1.7 * vn * h.ny;
          if (vn < -200) {
            this.burst(b.x - h.nx * BALL_R, b.y - h.ny * BALL_R, ['#ffffff', '#ffd56b'], 10, 220);
            if (!quiet) { A.bar(); if (this.phase === 'play') { this.crowd = Math.max(this.crowd, 0.5); A.hiss(1, 0.05, 900, 0.6); } }
            if (b.fire > 0) { this.ring(b.x, b.y, '#ff8a3a', 50); if (!quiet) A.boom(); this.shake(5, 200); }
          }
        }
        if (h.ny < -0.5 && Math.abs(b.vx) < 40) b.vx += (bx === 0 ? 1 : -1) * 300 * dt; // Rolls off the top of the bar.
      }
      // Heads and bodies.
      for (const p of players) {
        if (p.noHit > 0 && b.last === p) continue;
        const circles = down(p) ? [[p.x, p.y - 18, 26, false]] : [[p.x, p.y - HEAD_UP, HEAD_R, true], [p.x, p.y - BODY_UP, BODY_R, false]];
        for (const [cx, cy, r, isHead] of circles) {
          const dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy);
          if (d >= r + BALL_R || d < 1e-6) continue;
          // A fire shot knocks the other player over and keeps going.
          if (b.fire > 0 && b.fireBy && b.fireBy !== p) {
            if (!down(p)) {
              this.knock(p, Math.sign(b.vx) || -p.face, true);
              this.burst(b.x, b.y, ['#ff5a3a', '#ffb347', '#ffd56b', '#ffffff'], 40, 480); this.ring(b.x, b.y, '#ffd56b', 70);
              this.shake(10, 400); this.flash = 0.2; this.crowd = 1;
              if (!quiet) { A.boom(); this.fx.push({ x: p.x, y: p.y - 140, vx: 0, vy: -40, g: 0, life: 0.9, kind: 'text', text: 'BOOM!', c: '#ff8a3a' }); }
            }
            // The player is bowled over, and the ball loops on over them, slower.
            b.vx *= 0.45; b.vy = -420; b.last = b.fireBy; p.noHit = 0.4;
            continue;
          }
          if (b.fire > 0 && b.fireBy === p) continue;
          const nx = dx / d, ny = dy / d;
          b.x = cx + nx * (r + BALL_R); b.y = cy + ny * (r + BALL_R);
          const rvx = b.vx - p.vx, rvy = b.vy - p.vy, vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            const e = isHead ? 0.55 : 0.3;
            b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny;
            // A header in the air gets a push towards the other goal.
            if (isHead && !p.ground && ny < 0.3) { b.vx += p.face * 260; b.vy -= 120; }
            if (vn < -80) {
              this.touched(p, isHead ? 0.06 : 0.03);
              if (isHead) { p.headPulse = 1; if (!quiet) A.header(); this.ring(b.x - nx * BALL_R, b.y - ny * BALL_R, '#ffffff', 22); }
              else if (!quiet) A.bounce(-vn);
            }
            // A very hard ball in the face makes you stagger.
            if (vn < -950 && isHead) this.knock(p, Math.sign(b.vx) || -p.face, false);
            b.last = p; b.fire = 0; if (b.fireBy !== p) b.fireBy = null;
          }
        }
      }
      const sp = Math.hypot(b.vx, b.vy), cap = b.fire > 0 ? FIRE_SPEED * 1.1 : MAX_BALL;
      if (sp > cap) { b.vx *= cap / sp; b.vy *= cap / sp; }
      // Goal? The whole ball is past the line, under the bar.
      if (b.y > BAR_Y + BAR_T) {
        const side = b.x < GOAL_W - BALL_R ? 1 : b.x > W - GOAL_W + BALL_R ? 0 : -1;
        if (side >= 0) {
          if (this.phase === 'play') this.scored(side);
          else if (this.mode === 'demo' && !this.demoGoal) { // The menu's match: a goal starts it again.
            this.demoGoal = true; this.burst(side === 0 ? W - 30 : 30, 330, ['#ffffff', '#ffd56b'], 16, 300);
            setTimeout(() => { this.demoGoal = false; if (this.mode === 'demo') this.kickoff(side ? 1 : -1); }, 900);
          }
        }
      }
    },

    /* ---------- Drawing ---------- */
    sideways() { return TOUCH && typeof innerWidth === 'number' && innerHeight > innerWidth * 1.05; },
    draw() {
      const th = theme();
      ctx.drawImage(cached('fb-st-' + th.id, W, H, (g) => paintStadium(g, th)), 0, 0, W, H);
      drawCrowd(th, this.t, this.crowd);
      for (const side of [0, 1]) drawNet(side, this.net[side]);
      const b = this.ball, match = !['menu', 'select', 'board', 'settings', 'loading'].includes(this.phase);
      const showPlay = this.phase !== 'vs' && this.phase !== 'champion';
      if (showPlay) {
        // Shadows.
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        for (const p of [this.p1, this.p2]) { const k = clamp(1 - (GROUND - p.y) / 300, 0.4, 1); ellipse(p.x, GROUND + 3, (down(p) ? 50 : 30) * k, 6 * k); }
        const bk = clamp(1 - (GROUND - b.y) / 400, 0.3, 1); ellipse(b.x, GROUND + 3, 15 * bk, 4 * bk);
        this.drawFx(false);
        drawPlayer(this.p1, b, this.t); drawPlayer(this.p2, b, this.t);
        drawBall(b, this.t);
        this.drawFx(true);
      }
      ctx.drawImage(cached('fb-posts', W, H, paintPosts), 0, 0, W, H);
      if (match && showPlay) {
        for (const p of [this.p1, this.p2]) { this.playerBar(p); this.bubble(p); }
      }
      if (this.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.6, this.flash) + ')'; ctx.fillRect(0, 0, W, H); }
      this.ui = [];
      this.back = null;
      if (match && ['intro', 'play', 'goal', 'end'].includes(this.phase)) {
        this.drawHud();
        if (this.touchy && this.phase !== 'end') this.drawButtons();
      }
      const screen = { loading: this.drawLoading, menu: this.drawMenu, select: this.drawSelect, board: this.drawBoard, settings: this.drawSettings, vs: this.drawVs, result: this.drawResult, champion: this.drawChampion }[this.phase];
      if (screen) screen.call(this);
      if (this.fade > 0) { ctx.fillStyle = 'rgba(13,10,21,' + this.fade * 0.8 + ')'; ctx.fillRect(0, 0, W, H); }
      if (this.sideways() && this.phase !== 'loading') {
        ctx.fillStyle = 'rgba(13,10,21,0.88)'; ctx.fillRect(0, 0, W, H);
        text('TURN YOUR PHONE', W / 2, H / 2 - 24, 24, '#ffd56b'); text('SIDEWAYS ↻', W / 2, H / 2 + 22, 24, '#ffd56b');
      }
    },
    drawFx(front) {
      for (const q of this.fx) {
        const isFront = q.kind === 'text' || q.kind === 'confetti' || q.kind === 'snow' || q.kind === 'ring' || q.kind === 'spark';
        if (isFront !== front) continue;
        const k = q.max ? q.life / q.max : 1;
        switch (q.kind) {
          case 'flame': {
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = k > 0.66 ? '#fff2a8' : k > 0.33 ? '#ffb347' : '#ff4a2a';
            ctx.globalAlpha = Math.min(1, k * 1.4); circle(q.x, q.y, q.size * (0.4 + k * 0.6));
            ctx.globalCompositeOperation = 'source-over';
            break;
          }
          case 'dust': ctx.globalAlpha = k * 0.6; ctx.fillStyle = '#e8e0cc'; circle(q.x, q.y, q.size * (1.6 - k)); break;
          case 'spark': ctx.globalAlpha = Math.min(1, q.life * 3); ctx.fillStyle = q.c; ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size); break;
          case 'ring': ctx.globalAlpha = k; ctx.strokeStyle = q.c; ctx.lineWidth = 3 * k + 1; ctx.beginPath(); ctx.arc(q.x, q.y, q.r * (1.2 - k), 0, TAU); ctx.stroke(); break;
          case 'confetti': {
            ctx.globalAlpha = Math.min(1, q.life); ctx.fillStyle = q.c;
            ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.spin + q.life * 8); ctx.fillRect(-4, -2, 8, Math.abs(Math.sin(q.life * 9)) * 4 + 1); ctx.restore();
            break;
          }
          case 'snow': ctx.globalAlpha = 0.85; ctx.fillStyle = '#ffffff'; circle(q.x, q.y, q.size); break;
          case 'text': ctx.globalAlpha = Math.min(1, q.life * 2.5); text(q.text, q.x, q.y, 11, q.c); break;
        }
      }
      ctx.globalAlpha = 1;
    },
    // The small power bar above each player.
    playerBar(p) {
      if (down(p) || p.celeb) return;
      const x = p.x - 22, y = p.y - HEAD_UP - HEAD_R - 26 - (p.look.style === 'afro' ? 10 : 0) - (p.look.style === 'mohawk' ? 12 : 0);
      ctx.fillStyle = 'rgba(13,10,21,0.7)'; roundRect(x - 2, y - 2, 48, 9, 4); ctx.fill();
      const full = p.power >= 1;
      ctx.fillStyle = full ? (Math.floor(this.t * 10) % 2 ? '#ff5a3a' : '#ffd56b') : '#ff8a3a';
      roundRect(x, y, 44 * p.power, 5, 2.5); ctx.fill();
      if (full) { ctx.shadowColor = '#ff8a3a'; ctx.shadowBlur = 10; ctx.fillRect(x, y, 44, 5); ctx.shadowBlur = 0; text('🔥', x + 52, y + 3, 10, '#fff'); }
    },
    bubble(p) {
      if (!(p.sayT > 0) || !p.say) return;
      ctx.font = font(9); const w = ctx.measureText(p.say).width + 16;
      const x = clamp(p.x - w / 2, 6, W - w - 6), y = p.y - HEAD_UP - HEAD_R - 54;
      ctx.globalAlpha = Math.min(1, p.sayT * 3);
      ctx.fillStyle = '#ffffff'; roundRect(x, y, w, 24, 8); ctx.fill();
      ctx.beginPath(); ctx.moveTo(clamp(p.x, x + 10, x + w - 10) - 6, y + 23); ctx.lineTo(clamp(p.x, x + 10, x + w - 10) + 6, y + 23); ctx.lineTo(clamp(p.x, x + 10, x + w - 10), y + 32); ctx.fill();
      ctx.fillStyle = '#16161c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.say, x + w / 2, y + 13);
      ctx.globalAlpha = 1;
    },
    drawHud() {
      const two = this.mode === 'two';
      const panel = (x, y, w, h, r = 8) => { ctx.fillStyle = 'rgba(13,10,21,0.85)'; roundRect(x, y, w, h, r); ctx.fill(); };
      panel(W / 2 - 190, 6, 380, 56, 10);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 2; roundRect(W / 2 - 190, 6, 380, 56, 10); ctx.stroke();
      // Score, with a bounce when it changes.
      for (const i of [0, 1]) {
        this.scoreKick[i] *= 0.92;
        const s = 1 + this.scoreKick[i] * 0.8;
        ctx.save(); ctx.translate(W / 2 + (i ? 26 : -26), 34); ctx.scale(s, s);
        text(String(this.goals[i]), 0, 0, 22, this.scoreKick[i] > 0.1 ? '#ffd56b' : '#f4ecdc');
        ctx.restore();
      }
      text('-', W / 2, 34, 16, '#a39abb');
      for (const [p, x, al] of [[this.p1, W / 2 - 60, 'right'], [this.p2, W / 2 + 60, 'left']]) {
        const d = al === 'right' ? -1 : 1;
        drawHeadAt(p.look, W / 2 + d * 166, 33, 0.42, d < 0 ? 1 : -1);
        ctx.font = font(9); ctx.textAlign = al; ctx.textBaseline = 'middle'; ctx.fillStyle = p.look.shirt === '#1a1a1a' ? '#b8e65c' : p.look.shirt;
        ctx.fillText(two ? (p.side < 0 ? 'P1 ' : 'P2 ') + p.look.short : p.side < 0 ? p.look.short : p.look.short, x, 22);
        // Power bar.
        const bx = al === 'right' ? x - 84 : x, full = p.power >= 1;
        ctx.fillStyle = '#2a2240'; roundRect(bx, 38, 84, 9, 4); ctx.fill();
        if (full) { ctx.shadowColor = '#ff5a3a'; ctx.shadowBlur = 12; }
        ctx.fillStyle = full ? (Math.floor(this.t * 8) % 2 ? '#ff5a3a' : '#ffd56b') : '#ff8a3a';
        roundRect(bx, 38, Math.max(4, 84 * p.power), 9, 4); ctx.fill(); ctx.shadowBlur = 0;
        if (full) text('FIRE!', bx + 42, 43, 7, '#16161c');
      }
      // Clock and status.
      panel(W / 2 - 46, 64, 92, 24, 6);
      const s = Math.ceil(this.clock);
      text(this.golden ? 'GOLDEN' : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'), W / 2, 77, 11, this.golden ? '#ffd56b' : s <= 10 ? '#ff6b9a' : '#f4ecdc');
      const status = this.golden ? (Math.floor(this.t * 3) % 2 ? 'NEXT GOAL WINS' : '') : two ? '2 PLAYERS' : 'ROUND ' + (this.round + 1) + ' OF 5 · ' + TIERS[this.round].name;
      if (status) { ctx.globalAlpha = 0.9; text(status, W / 2, 100, 8, this.golden ? '#ffd56b' : '#c9c1e0'); ctx.globalAlpha = 1; }
      // Home and restart.
      this.btn(8, 8, 88, 28, '◀ MENU', '#c9c1e0', () => this.toMenu(), { key: false, size: 8 });
      this.btn(W - 110, 8, 102, 28, 'RESTART', '#c9c1e0', () => this.restart(), { key: false, size: 8 });
    },
    drawButtons() {
      for (const b of this.buttons()) {
        const on = (b.who === 1 ? this.p1 : this.p2).inp[b.act];
        const col = b.who === 1 ? '#ff8a3a' : '#2fc6bd';
        ctx.globalAlpha = on ? 0.75 : 0.42; ctx.fillStyle = col; circle(b.x, b.y, b.r);
        ctx.globalAlpha = on ? 1 : 0.85; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        const s = b.r * 0.42;
        if (b.act === 'kick') drawBall({ x: b.x, y: b.y, rot: 0, fire: 0 }, 0, b.r * 0.46);
        else {
          ctx.beginPath();
          if (b.act === 'jump') { ctx.moveTo(b.x, b.y - s); ctx.lineTo(b.x + s, b.y + s * 0.7); ctx.lineTo(b.x - s, b.y + s * 0.7); }
          else { const d = b.icon === '▶' ? 1 : -1; ctx.moveTo(b.x + d * s, b.y); ctx.lineTo(b.x - d * s * 0.7, b.y - s); ctx.lineTo(b.x - d * s * 0.7, b.y + s); }
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    },

    /* ---------- Screens ---------- */
    // A button on a screen. It is clickable and, unless key is false, can be picked with the arrow keys.
    btn(x, y, w, h, label, col, act, opt = {}) {
      const focus = opt.key !== false ? this.ui.filter((u) => u.key !== false).length : -1;
      this.ui.push({ x, y, w, h, act, key: opt.key });
      const sel = !this.touchy && focus === this.sel;
      const pulse = sel ? 1 + Math.sin(this.t * 8) * 0.02 : 1;
      ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; roundRect(-w / 2 + 3, -h / 2 + 4, w, h, 10); ctx.fill();
      ctx.fillStyle = sel ? col : opt.fill || 'rgba(20,16,34,0.92)'; roundRect(-w / 2, -h / 2, w, h, 10); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke();
      text(label, 0, opt.sub ? -6 : 1, opt.size || 12, sel ? '#16161c' : col);
      if (opt.sub) text(opt.sub, 0, 12, 7, sel ? '#16161c' : '#a39abb');
      ctx.restore();
    },
    dim(a = 0.55) { ctx.fillStyle = 'rgba(13,10,21,' + a + ')'; ctx.fillRect(0, 0, W, H); },
    heading(t, y = 40, size = 22, col = '#ffd56b') { text(t, W / 2, y, size, col, 7); },
    drawLoading() {
      this.dim(0.85);
      this.heading('FOOTBALL DUEL', H / 2 - 60, 30);
      const k = clamp(1 - this.wait / 1.1, 0, 1);
      ctx.fillStyle = '#2a2240'; roundRect(W / 2 - 150, H / 2 + 10, 300, 14, 7); ctx.fill();
      ctx.fillStyle = '#b8e65c'; roundRect(W / 2 - 150, H / 2 + 10, 300 * k, 14, 7); ctx.fill();
      drawBall({ x: W / 2 - 150 + 300 * k, y: H / 2 - 4 - Math.abs(Math.sin(this.t * 9)) * 24, rot: this.t * 10, fire: 0 }, 0, 12);
      text('WARMING UP...', W / 2, H / 2 + 50, 9, '#a39abb');
      // Paint every stadium once now, so nothing waits later.
      THEMES.forEach((th) => cached('fb-st-' + th.id, W, H, (g) => paintStadium(g, th)));
    },
    drawMenu() {
      this.dim(0.35);
      const t = this.t;
      // Title.
      ctx.save(); ctx.translate(W / 2, 46 + Math.sin(t * 2) * 3); ctx.rotate(Math.sin(t * 1.3) * 0.015);
      text('FOOTBALL DUEL', 0, 0, 34, '#ffd56b', 9);
      ctx.restore();
      drawBall({ x: W / 2 + 268, y: 40 + Math.sin(t * 2) * 3, rot: t * 3, fire: 0.5 }, t, 14);
      text('1 VS 1 · BIG HEADS · FIRE SHOTS', W / 2, 82, 9, '#f4ecdc', 4);
      const items = [
        ['PLAY CUP', '#b8e65c', () => this.startCup()],
        ['2 PLAYERS', '#5ce1e6', () => this.openSelect(2)],
        ['CHARACTER SELECT', '#ffb347', () => this.openSelect(1)],
        ['LEADERBOARD', '#ff6b9a', () => this.openBoard()],
        ['SETTINGS', '#a78bfa', () => this.go('settings')],
      ];
      const since = 1 - this.fade;
      items.forEach(([label, col, act], i) => {
        const k = clamp(since * 3 - i * 0.25, 0, 1), slide = (1 - (1 - (1 - k) ** 3)) * 300;
        this.btn(W / 2 - 140 + slide, 104 + i * 42, 280, 34, label, col, act);
      });
      // Your player and best score.
      const me = CHARS[save.char];
      ctx.fillStyle = 'rgba(13,10,21,0.75)'; roundRect(10, H - 58, 196, 48, 10); ctx.fill();
      drawHeadAt(me, 38, H - 34, 0.62, 1, 'happy');
      ctx.textAlign = 'left'; text('YOU PLAY AS', 66, H - 44, 7, '#a39abb', 0, 'left'); text(me.short, 66, H - 26, 12, me.shirt === '#1a1a1a' ? '#b8e65c' : me.shirt, 0, 'left');
      ctx.fillStyle = 'rgba(13,10,21,0.75)'; roundRect(W - 176, H - 58, 166, 48, 10); ctx.fill();
      text('BEST SCORE', W - 93, H - 44, 7, '#a39abb'); text(String(save.stats.best), W - 93, H - 26, 14, '#ffd56b');
      if (!this.touchy) text('ARROWS + SPACE', W / 2, H - 14, 7, '#a39abb', 3);
    },
    drawSelect() {
      this.dim(0.72);
      this.back = () => this.toMenu();
      this.heading(this.who === 1 ? 'CHOOSE YOUR PLAYER' : 'PLAYER 2: CHOOSE YOUR PLAYER', 30, 18);
      const c = CHARS[this.pick];
      // The big preview.
      ctx.fillStyle = 'rgba(255,255,255,0.06)'; roundRect(16, 52, 262, 338, 14); ctx.fill();
      const cheer = (this.t % 3) > 2;
      const prev = makePlayer(-1, this.pick); prev.x = 147; prev.y = 268; prev.emote = cheer ? 'happy' : 'normal';
      if (cheer) prev.celeb = { type: c.celeb === 'flex' ? 'flex' : 'wave', t: this.t % 1 };
      prev.blink = (this.t % 2.7) < 0.12 ? 1 : 0;
      ctx.save(); ctx.translate(147, 268); ctx.scale(1.45, 1.45); ctx.translate(-147, -268 - Math.abs(Math.sin(this.t * 2.2)) * 3);
      drawPlayer(prev, { x: 260, y: 200 + Math.sin(this.t) * 40 }, this.t);
      ctx.restore();
      text(c.name.toUpperCase(), 147, 296, 13, c.shirt === '#1a1a1a' ? '#b8e65c' : c.shirt, 5);
      wrap(c.about, 147, 318, 240, 8, '#f4ecdc');
      text('GOAL CELEBRATION:', 147, 352, 7, '#a39abb');
      text(CELEB_NAME[c.celeb].toUpperCase(), 147, 366, 8, '#ffd56b');
      text('"' + c.shout + '"', 147, 381, 7, '#ff8a3a');
      // The grid of 12.
      for (let i = 0; i < 12; i++) {
        const col = i % 4, row = Math.floor(i / 4), x = 296 + col * 122, y = 56 + row * 104;
        const taken = this.who === 2 && i === save.char, on = i === this.pick, ch = CHARS[i];
        ctx.fillStyle = on ? 'rgba(255,213,107,0.22)' : 'rgba(255,255,255,0.06)'; roundRect(x, y, 112, 96, 10); ctx.fill();
        ctx.strokeStyle = on ? '#ffd56b' : ch.shirt; ctx.lineWidth = on ? 4 : 2; ctx.stroke();
        ctx.save(); ctx.beginPath(); roundRect(x + 2, y + 2, 108, 92, 9); ctx.clip();
        ctx.fillStyle = ch.shirt; roundRect(x + 30, y + 70, 52, 40, 12); ctx.fill();
        drawHeadAt(ch, x + 56, y + 44, 0.9, 1, on ? 'happy' : 'normal');
        ctx.restore();
        text(ch.short, x + 56, y + 86, 8, '#f4ecdc', 4);
        if (taken) { ctx.fillStyle = 'rgba(13,10,21,0.65)'; roundRect(x, y, 112, 96, 10); ctx.fill(); text('PLAYER 1', x + 56, y + 48, 8, '#ff8a3a'); }
        this.ui.push({ x, y, w: 112, h: 96, key: false, act: () => { if (this.pick === i || this.touchy) this.choose(i); else this.pick = i; } });
      }
      this.btn(296, 372, 160, 34, '◀ BACK', '#a39abb', () => this.toMenu(), { key: false, size: 10 });
      this.btn(620, 372, 160, 34, this.who === 1 ? 'PICK ▶' : 'PLAY ▶', '#b8e65c', () => this.choose(this.pick), { key: false, size: 10 });
      if (!this.touchy) text('ARROWS TO CHOOSE · SPACE TO PICK', 538, 424, 7, '#a39abb');
      else text('TAP A PLAYER TO PICK', 538, 424, 7, '#a39abb');
    },
    drawBoard() {
      this.dim(0.78);
      this.back = () => this.toMenu();
      this.heading('LEADERBOARD', 30, 20);
      const box = (x, w, head) => { ctx.fillStyle = 'rgba(255,255,255,0.06)'; roundRect(x, 52, w, 262, 12); ctx.fill(); text(head, x + w / 2, 70, 9, '#ffd56b'); };
      box(20, 370, 'YOUR TOP 10 (THIS DEVICE)'); box(410, 370, 'WORLD TOP 10');
      const row = (x, i, a, b, c, mine) => {
        const y = 92 + i * 22;
        if (mine) { ctx.fillStyle = 'rgba(255,213,107,0.15)'; ctx.fillRect(x + 8, y - 10, 354, 20); }
        text(String(i + 1), x + 26, y, 9, '#a39abb'); text(a, x + 52, y, 9, '#f4ecdc', 0, 'left'); text(b, x + 248, y, 8, '#a39abb'); text(c, x + 350, y, 9, '#ffd56b', 0, 'right');
      };
      if (!save.top.length) text('NO CUP SCORES YET', 205, 180, 9, '#a39abb');
      save.top.forEach((s, i) => row(20, i, CHARS[s.c] ? CHARS[s.c].short : '?', s.r > 5 ? 'CUP WON' : 'ROUND ' + s.r, String(s.s)));
      if (this.world === null) text('LOADING...', 595, 180, 9, '#a39abb');
      else if (this.world === 'off') { text('OFFLINE RIGHT NOW', 595, 170, 9, '#a39abb'); text('TRY AGAIN LATER', 595, 190, 8, '#a39abb'); }
      else if (!this.world.length) text('NO SCORES YET. BE FIRST!', 595, 180, 9, '#a39abb');
      else { const me = (Arcade.player.get() || {}).name; this.world.forEach((s, i) => row(410, i, String(s.name).slice(0, 12), '', String(s.score), s.name === me)); }
      // Stats.
      const st = save.stats, stats = [['BEST', st.best], ['CUPS', st.cups], ['WINS', st.wins], ['GOALS', st.goals], ['FIRE GOALS', st.fireGoals], ['BEST STREAK', st.bestStreak]];
      stats.forEach(([k, v], i) => {
        const x = 20 + i * 128;
        ctx.fillStyle = 'rgba(255,255,255,0.06)'; roundRect(x, 322, 120, 48, 10); ctx.fill();
        text(k, x + 60, 336, 7, '#a39abb'); text(String(v), x + 60, 356, 13, '#f4ecdc');
      });
      this.btn(W / 2 - 80, 380, 160, 34, '◀ BACK', '#a39abb', () => this.toMenu(), { size: 10 });
    },
    drawSettings() {
      this.dim(0.78);
      this.back = () => this.toMenu();
      this.heading('SETTINGS', 30, 20);
      const S = save.set, flip = (k) => () => { S[k] = !S[k]; store(); if (k === 'music' && S.music) music.want(true); };
      const on = (v) => (v ? 'ON' : 'OFF');
      this.btn(60, 58, 330, 34, 'MUSIC: ' + on(S.music), '#5ce1e6', flip('music'), { size: 10 });
      this.btn(410, 58, 330, 34, 'SOUND EFFECTS: ' + on(S.sfx), '#5ce1e6', flip('sfx'), { size: 10 });
      this.btn(60, 100, 330, 34, 'SCREEN SHAKE: ' + on(S.shake), '#ffb347', flip('shake'), { size: 10 });
      this.btn(410, 100, 330, 34, 'TOUCH BUTTONS: ' + (S.big ? 'BIG' : 'NORMAL'), '#ffb347', flip('big'), { size: 10 });
      if (!sfx.on) text('THE SITE SOUND IS OFF: TURN IT ON AT THE TOP TO HEAR ANYTHING', W / 2, 146, 7, '#ff6b9a');
      text('STADIUM', W / 2, 166, 11, '#ffd56b');
      THEMES.forEach((th, i) => {
        const x = 32 + i * 186, y = 180, ok = th.ok(save.stats), cur = theme().id === th.id;
        const pick = () => { if (ok) { S.theme = th.id; store(); A.horn(); } else A.tone(150, 0.2, 'square', 0.04); };
        this.ui.push({ x, y, w: 174, h: 140, act: pick });
        const focus = this.ui.filter((u) => u.key !== false).length - 1;
        ctx.save(); ctx.beginPath(); roundRect(x, y, 174, 140, 12); ctx.clip();
        ctx.drawImage(cached('fb-st-' + th.id, W, H, (g) => paintStadium(g, th)), 0, 0, W, H, x, y, 174, 98);
        ctx.fillStyle = 'rgba(13,10,21,0.85)'; ctx.fillRect(x, y + 98, 174, 42);
        if (!ok) { ctx.fillStyle = 'rgba(13,10,21,0.7)'; ctx.fillRect(x, y, 174, 98); text('🔒', x + 87, y + 48, 22, '#fff'); }
        ctx.restore();
        ctx.strokeStyle = cur ? '#b8e65c' : !this.touchy && focus === this.sel ? '#ffd56b' : 'rgba(255,255,255,0.2)'; ctx.lineWidth = cur || focus === this.sel ? 4 : 2;
        roundRect(x, y, 174, 140, 12); ctx.stroke();
        text(th.name, x + 87, y + 112, 8, ok ? '#f4ecdc' : '#a39abb');
        text(ok ? (cur ? 'PLAYING HERE' : 'TAP TO PICK') : th.need.toUpperCase(), x + 87, y + 128, 7, cur ? '#b8e65c' : ok ? '#a39abb' : '#ff8a3a');
      });
      this.btn(W / 2 - 80, 336, 160, 34, '◀ BACK', '#a39abb', () => this.toMenu(), { size: 10 });
      text('KEYS: PLAYER 1 A D W + SPACE · PLAYER 2 ARROWS + DOWN', W / 2, 396, 7, '#a39abb');
      text('WIN CUP MATCHES TO OPEN NEW STADIUMS', W / 2, 412, 7, '#a39abb');
    },
    drawVs() {
      const a = this.p1, b = this.p2, k = clamp(this.wait * 2.5, 0, 1), e = 1 - (1 - k) ** 3;
      // Two halves in the players' colours, sliding in.
      ctx.save();
      ctx.fillStyle = a.look.shirt; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W / 2 + 60 - (1 - e) * 500, 0); ctx.lineTo(W / 2 - 60 - (1 - e) * 500, H); ctx.lineTo(0, H); ctx.fill();
      ctx.fillStyle = b.look.shirt; ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W / 2 + 60 + (1 - e) * 500, 0); ctx.lineTo(W / 2 - 60 + (1 - e) * 500, H); ctx.lineTo(W, H); ctx.fill();
      ctx.fillStyle = 'rgba(13,10,21,0.45)'; ctx.fillRect(0, 0, W, H);
      ctx.restore();
      const L = TIERS[this.round];
      text('ROUND ' + (this.round + 1) + ' OF 5', W / 2, 30, 14, '#f4ecdc', 6);
      text(L.name, W / 2, 56, 20, ['#b8e65c', '#5ce1e6', '#ffb347', '#ff6b9a', '#ffd56b'][this.round], 7);
      // The two players, big.
      for (const [p, x, d] of [[a, 190 - (1 - e) * 300, 1], [b, 610 + (1 - e) * 300, -1]]) {
        const q = makePlayer(d === 1 ? -1 : 1, p.ci); q.x = x; q.y = 300; q.emote = d === 1 ? 'normal' : 'effort';
        ctx.save(); ctx.translate(x, 300); ctx.scale(1.7, 1.7); ctx.translate(-x, -300 + Math.sin(this.t * 3 + d) * 2);
        drawPlayer(q, { x: W / 2, y: 200 }, this.t);
        ctx.restore();
        text(p.look.name.toUpperCase(), x, 330, 12, '#f4ecdc', 5);
      }
      ctx.save(); ctx.translate(W / 2, 190); const s = 1 + (1 - e) * 2 + Math.sin(this.t * 6) * 0.04; ctx.scale(s, s);
      text('VS', 0, 0, 40, '#ffd56b', 9); ctx.restore();
      wrap(b.look.about, 610, 352, 220, 8, '#f4ecdc');
      // The cup so far.
      for (let i = 0; i < 5; i++) {
        const x = W / 2 - 100 + i * 50, y = 262;
        ctx.globalAlpha = i < this.round ? 0.5 : 1; drawHeadAt(CHARS[this.rivals[i]], x, y, 0.45, -1, i < this.round ? 'sad' : 'normal'); ctx.globalAlpha = 1;
        if (i < this.round) text('✓', x + 10, y + 10, 12, '#b8e65c');
        if (i === this.round) { ctx.strokeStyle = '#ffd56b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 18, 0, TAU); ctx.stroke(); }
      }
      this.btn(W / 2 - 100, 384, 200, 40, 'KICK OFF ▶', '#b8e65c', () => { this.go('intro'); this.wait = 1.6; this.kickBanner(); A.cheer(0.6); });
    },
    drawResult() {
      const r = this.res, cup = this.mode === 'cup';
      this.dim(0.45);
      const x = W / 2 - 230, y = 40, w = 460, h = 360;
      ctx.fillStyle = 'rgba(13,10,21,0.92)'; roundRect(x, y, w, h, 16); ctx.fill();
      ctx.strokeStyle = r.won || !cup ? '#b8e65c' : '#ff6b9a'; ctx.lineWidth = 3; ctx.stroke();
      const head = !cup ? (r.won ? 'PLAYER 1 WINS!' : 'PLAYER 2 WINS!') : r.won ? (this.round === 4 ? 'CUP FINAL WON!' : 'YOU WIN!') : 'KNOCKED OUT';
      text(head, W / 2, y + 30, 20, r.won || !cup ? '#b8e65c' : '#ff6b9a', 6);
      drawHeadAt(this.p1.look, W / 2 - 110, y + 78, 0.8, 1, r.won ? 'happy' : 'sad');
      drawHeadAt(this.p2.look, W / 2 + 110, y + 78, 0.8, -1, r.won ? 'sad' : 'happy');
      text(r.a + ' - ' + r.b, W / 2, y + 80, 28, '#f4ecdc', 6);
      let yy = y + 128;
      if (cup) {
        for (const [label, how, n] of r.lines) {
          text(label.toUpperCase(), x + 30, yy, 8, '#f4ecdc', 0, 'left'); text(how.toUpperCase(), x + 300, yy, 7, '#a39abb', 0, 'right'); text('+' + n, x + w - 30, yy, 9, '#ffd56b', 0, 'right');
          yy += 20;
        }
        ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(x + 24, yy - 6, w - 48, 2);
        text('CUP POINTS', x + 30, yy + 10, 9, '#f4ecdc', 0, 'left'); text(String(this.pts), x + w - 30, yy + 10, 12, '#ffd56b', 0, 'right');
        yy += 32;
        if (r.unlocked.length) { text('NEW STADIUM: ' + r.unlocked.join(', ') + '!', W / 2, yy, 8, '#b8e65c'); yy += 18; }
        if (r.won && this.round < 4) {
          const n = CHARS[this.rivals[this.round + 1]];
          text('NEXT: ' + n.name.toUpperCase() + ' (' + TIERS[this.round + 1].name + ')', W / 2, yy + 4, 9, '#5ce1e6');
        } else if (!r.won) text('LOST IN ROUND ' + (this.round + 1) + '. TRY AGAIN!', W / 2, yy + 4, 8, '#a39abb');
      } else text('GREAT GAME! POINTS ONLY COUNT IN THE CUP.', W / 2, yy + 20, 8, '#a39abb');
      this.btn(W / 2 - 100, y + h - 54, 200, 38, 'CONTINUE ▶', '#b8e65c', () => this.afterMatch());
    },
    drawChampion() {
      this.dim(0.5);
      this.drawFx(true); // The fireworks, bright over the dark.
      const t = this.t;
      text('CHAMPION!', W / 2, 44 + Math.sin(t * 3) * 4, 34, '#ffd56b', 9);
      drawTrophy(W / 2, 200, 1 + Math.sin(t * 2) * 0.03, t);
      // The winner jumps for joy next to the trophy.
      for (const [x, d] of [[W / 2 - 200, -1], [W / 2 + 200, 1]]) {
        const q = makePlayer(d, save.char); q.x = x; q.y = 268 - Math.abs(Math.sin(t * 5 + d)) * 22; q.ground = q.y > 266; q.emote = 'happy';
        q.celeb = { type: 'jump', t: t };
        ctx.save(); ctx.translate(x, q.y); ctx.scale(1.25, 1.25); ctx.translate(-x, -q.y);
        drawPlayer(q, { x: W / 2, y: 120 }, t); ctx.restore();
      }
      text(this.p1.look.name.toUpperCase(), W / 2, 268, 12, '#f4ecdc', 5);
      const c = this.cup;
      const stats = [['GOALS', c.gf + '-' + c.ga], ['FIRE GOALS', c.fire], ['CLEAN SHEETS', c.clean], ['POINTS', this.pts]];
      stats.forEach(([k, v], i) => {
        const x = W / 2 - 250 + i * 126;
        ctx.fillStyle = 'rgba(13,10,21,0.85)'; roundRect(x, 292, 118, 50, 10); ctx.fill();
        text(k, x + 59, 306, 7, '#a39abb'); text(String(v), x + 59, 327, 13, '#ffd56b');
      });
      this.btn(W / 2 - 100, 364, 200, 40, 'CONTINUE ▶', '#b8e65c', () => this.finish(true));
    },
  };

  /* ---------- Painting helpers ---------- */
  function roundRect(x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function ellipse(x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(1, rx), Math.max(1, ry), 0, 0, TAU); ctx.fill(); }
  function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.5, r), 0, TAU); ctx.fill(); }
  // Text in the game's pixel font. outline: a dark edge that keeps it readable on the busy pitch.
  function text(s, x, y, size, col, outline = 0, align = 'center') {
    ctx.font = font(size); ctx.textAlign = align; ctx.textBaseline = 'middle';
    if (outline) { ctx.lineJoin = 'round'; ctx.lineWidth = outline; ctx.strokeStyle = '#0d0a15'; ctx.strokeText(s, x, y); }
    ctx.fillStyle = col; ctx.fillText(s, x, y);
  }
  function wrap(s, x, y, w, size, col) {
    ctx.font = font(size);
    const words = s.toUpperCase().split(' '), lines = [];
    let line = '';
    for (const word of words) { const tryLine = line ? line + ' ' + word : word; if (ctx.measureText(tryLine).width > w && line) { lines.push(line); line = word; } else line = tryLine; }
    lines.push(line);
    lines.forEach((l, i) => text(l, x, y + i * (size + 6), size, col));
  }

  // The stadium, painted once per theme: sky, lights, the back of the stands, advert boards and the grass.
  function paintStadium(g, th) {
    const sky = g.createLinearGradient(0, 0, 0, 200);
    sky.addColorStop(0, th.sky[0]); sky.addColorStop(1, th.sky[1]);
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    if (th.sun) {
      const sun = g.createRadialGradient(660, 50, 10, 660, 50, 120); sun.addColorStop(0, 'rgba(255,250,200,1)'); sun.addColorStop(0.25, 'rgba(255,240,160,0.8)'); sun.addColorStop(1, 'rgba(255,240,160,0)');
      g.fillStyle = sun; g.fillRect(540, 0, 240, 170);
      g.fillStyle = 'rgba(255,255,255,0.85)';
      for (const [cx, cy] of [[140, 60], [330, 40], [470, 80]]) { for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(cx + i * 18, cy + (i % 2) * -8, 16, 0, TAU); g.fill(); } }
    }
    if (th.neon) {
      g.strokeStyle = 'rgba(255,60,200,0.25)'; g.lineWidth = 1;
      for (let x = 0; x <= W; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 150); g.stroke(); }
      for (let y = 0; y <= 150; y += 30) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    }
    if (th.lights || th.neon) {
      for (const x of [90, W - 90]) {
        g.fillStyle = th.neon ? '#3a1060' : '#2a2650'; g.fillRect(x - 3, 30, 6, 120);
        g.fillStyle = th.neon ? '#ff6bd6' : '#fff6c8'; for (let i = 0; i < 4; i++) g.fillRect(x - 22 + i * 12, 18, 9, 9);
        const glow = g.createRadialGradient(x, 24, 4, x, 24, 110); glow.addColorStop(0, th.neon ? 'rgba(255,107,214,0.45)' : 'rgba(255,246,200,0.45)'); glow.addColorStop(1, 'rgba(255,246,200,0)');
        g.fillStyle = glow; g.fillRect(x - 110, 0, 220, 140);
      }
    }
    // The stands.
    g.fillStyle = th.stand; g.fillRect(0, 148, W, 150);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 148, W, 4);
    for (let row = 0; row < 7; row++) { g.fillStyle = th.rows[row % 2]; g.fillRect(0, 168 + row * 19, W, 13); }
    if (th.snow) { g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(0, 146, W, 4); for (let row = 0; row < 7; row++) g.fillRect(0, 167 + row * 19, W, 2); }
    // Advert boards.
    g.fillStyle = th.board; g.fillRect(0, 296, W, 26);
    g.font = font(10); g.textBaseline = 'middle'; g.textAlign = 'center';
    ['JURTU.COM', 'PLAY FREE', 'JURTU.COM', 'NO DOWNLOAD', 'JURTU.COM'].forEach((t, i) => {
      const x = 80 + i * 160;
      g.fillStyle = th.neon ? (i % 2 ? '#ff6bd6' : '#5ce1e6') : i % 2 ? '#5ce1e6' : '#ffd56b';
      if (th.neon) { g.shadowColor = g.fillStyle; g.shadowBlur = 8; }
      g.fillText(t, x, 310); g.shadowBlur = 0;
    });
    // Grass in stripes, with a little texture.
    for (let i = 0; i < 10; i++) { g.fillStyle = th.grass[i % 2]; g.fillRect(i * W / 10, 322, W / 10 + 1, H - 322); }
    let s = 11;
    const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 900; i++) {
      const x = r() * W, y = 324 + r() * (H - 324);
      g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      g.fillRect(x, y, 1.5, 3 + r() * 3);
    }
    if (th.snow) { g.fillStyle = 'rgba(255,255,255,0.5)'; for (let i = 0; i < 160; i++) { g.beginPath(); g.ellipse(r() * W, 326 + r() * 120, 6 + r() * 10, 2 + r() * 2, 0, 0, TAU); g.fill(); } }
    g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(0, 322, W, 6);
    // Lines.
    g.strokeStyle = th.line; g.lineWidth = 3;
    if (th.neon) { g.shadowColor = th.line; g.shadowBlur = 8; }
    g.beginPath(); g.moveTo(W / 2, 330); g.lineTo(W / 2, GROUND + 40); g.stroke();
    g.beginPath(); g.ellipse(W / 2, GROUND - 6, 90, 20, 0, 0, TAU); g.stroke();
    g.beginPath(); g.moveTo(GOAL_W, 334); g.lineTo(GOAL_W, GROUND + 40); g.moveTo(W - GOAL_W, 334); g.lineTo(W - GOAL_W, GROUND + 40); g.stroke();
    g.beginPath(); g.moveTo(0, GROUND + 18); g.lineTo(W, GROUND + 18); g.stroke();
    g.beginPath(); g.moveTo(GOAL_W + 110, 334); g.lineTo(GOAL_W + 140, GROUND + 18); g.moveTo(W - GOAL_W - 110, 334); g.lineTo(W - GOAL_W - 140, GROUND + 18); g.stroke();
    g.shadowBlur = 0;
  }
  // The crowd: people in the stands that bounce, and stand up and cheer when something happens.
  const crowds = {};
  function drawCrowd(th, t, excite) {
    let list = crowds[th.id];
    if (!list) {
      list = crowds[th.id] = [];
      let s = 7;
      const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      const cols = th.neon ? ['#ff6bd6', '#5ce1e6', '#b8e65c', '#a78bfa', '#ffd56b'] : ['#ff8a3a', '#5ce1e6', '#ffd56b', '#ff6b9a', '#b8e65c', '#f4ecdc', '#a78bfa', '#4fb3ff'];
      for (let row = 0; row < 7; row++) for (let x = 6 + (row % 2) * 7; x < W; x += 14) {
        if (r() < 0.1) continue;
        list.push({ x, y: 166 + row * 19, c: cols[Math.floor(r() * cols.length)], skin: ['#f2c9a0', '#c98d62', '#8a5a3a', '#6b4226', '#e8c19a'][Math.floor(r() * 5)], ph: r() * TAU, fan: r() < 0.06, hat: th.snow && r() < 0.5 });
      }
    }
    const amp = 0.8 + excite * 6, speed = 2 + excite * 9, arms = excite > 0.3;
    for (const p of list) {
      const dy = -Math.abs(Math.sin(t * speed + p.ph)) * amp;
      ctx.fillStyle = p.c; ctx.fillRect(p.x - 4, p.y + 4 + dy, 8, 8);
      if (arms && Math.sin(p.ph * 3) > -0.2) { ctx.fillRect(p.x - 6, p.y - 6 + dy, 2, 8); ctx.fillRect(p.x + 4, p.y - 6 + dy, 2, 8); }
      ctx.fillStyle = p.skin; ctx.fillRect(p.x - 3.5, p.y - 3 + dy, 7, 7);
      if (p.hat) { ctx.fillStyle = '#e8503a'; ctx.fillRect(p.x - 4, p.y - 5 + dy, 8, 3); }
      if (p.fan && excite > 0.2) { // A flag.
        const wave = Math.sin(t * 8 + p.ph) * 3;
        ctx.fillStyle = '#d8d8d8'; ctx.fillRect(p.x + 4, p.y - 22 + dy, 1.5, 20);
        ctx.fillStyle = p.c; ctx.beginPath(); ctx.moveTo(p.x + 5, p.y - 22 + dy); ctx.lineTo(p.x + 20, p.y - 19 + dy + wave); ctx.lineTo(p.x + 5, p.y - 14 + dy); ctx.fill();
      }
    }
  }
  // A goal's net. When the ball hits it, the mesh ripples around where it hit.
  function drawNet(side, n) {
    const x0 = side === 0 ? 0 : W - GOAL_W, out = side === 0 ? -1 : 1;
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(x0, BAR_Y, GOAL_W, GROUND - BAR_Y);
    const off = (x, y) => {
      if (n.a < 0.02) return 0;
      const depth = side === 0 ? 1 - x / GOAL_W : (x - x0) / GOAL_W; // The back of the net moves most.
      return n.a * 14 * Math.exp(-(((y - n.y) / 45) ** 2)) * Math.cos(n.t * 16) * (0.3 + depth * 0.7);
    };
    ctx.strokeStyle = 'rgba(255,255,255,0.38)'; ctx.lineWidth = 1;
    for (let x = x0; x <= x0 + GOAL_W + 0.1; x += 7.5) {
      ctx.beginPath();
      for (let y = BAR_Y; y <= GROUND; y += 8) { const px = x + out * off(x, y); if (y === BAR_Y) ctx.moveTo(px, y); else ctx.lineTo(px, y); }
      ctx.stroke();
    }
    for (let y = BAR_Y; y <= GROUND; y += 8) {
      ctx.beginPath();
      for (let x = x0; x <= x0 + GOAL_W + 0.1; x += 7.5) { const py = y + off(x, y) * 0.4; if (x === x0) ctx.moveTo(x + out * off(x, y), py); else ctx.lineTo(x + out * off(x, y), py); }
      ctx.stroke();
    }
  }
  // The posts and crossbars, drawn over the ball.
  function paintPosts(g) {
    for (const left of [true, false]) {
      const post = left ? GOAL_W - 4 : W - GOAL_W - 4;
      g.fillStyle = '#f4f4f4'; g.fillRect(left ? 0 : W - GOAL_W, BAR_Y, GOAL_W, BAR_T); g.fillRect(post, BAR_Y, 8, GROUND - BAR_Y + 4);
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(left ? 0 : W - GOAL_W, BAR_Y + BAR_T - 3, GOAL_W, 3); g.fillRect(post + 5, BAR_Y, 3, GROUND - BAR_Y + 4);
    }
  }
  function drawTrophy(x, y, s, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    const glow = ctx.createRadialGradient(0, -40, 10, 0, -40, 120); glow.addColorStop(0, 'rgba(255,213,107,0.5)'); glow.addColorStop(1, 'rgba(255,213,107,0)');
    ctx.fillStyle = glow; ctx.fillRect(-120, -160, 240, 240);
    ctx.fillStyle = '#c98a1a'; ctx.fillRect(-34, 10, 68, 16); ctx.fillStyle = '#7a4a10'; ctx.fillRect(-28, 26, 56, 14);
    ctx.fillStyle = '#f2b72e'; ctx.fillRect(-8, -20, 16, 32);
    ctx.beginPath(); ctx.moveTo(-44, -110); ctx.lineTo(44, -110); ctx.quadraticCurveTo(44, -20, 0, -18); ctx.quadraticCurveTo(-44, -20, -44, -110); ctx.fill();
    ctx.strokeStyle = '#f2b72e'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(-46, -80, 18, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke(); ctx.beginPath(); ctx.arc(46, -80, 18, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(-30, -104, 8, 60);
    ctx.fillStyle = '#fff6c8'; const sp = (Math.sin(t * 4) + 1) / 2; ctx.globalAlpha = sp; ctx.beginPath(); ctx.moveTo(22, -96); ctx.lineTo(25, -88); ctx.lineTo(33, -86); ctx.lineTo(25, -83); ctx.lineTo(22, -75); ctx.lineTo(19, -83); ctx.lineTo(11, -86); ctx.lineTo(19, -88); ctx.fill(); ctx.globalAlpha = 1;
    drawBall({ x: 0, y: -70, rot: t, fire: 0 }, t, 18);
    ctx.restore();
  }

  function drawBall(b, t, r = BALL_R) {
    if (b.fire > 0) {
      // Flames streaming behind the ball and a hot glow.
      const sp = Math.hypot(b.vx || 0, b.vy || 0) || 1, ux = (b.vx || 0) / sp, uy = (b.vy || 0) / sp;
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(b.x, b.y, r * 0.5, b.x, b.y, r * 3);
      glow.addColorStop(0, 'rgba(255,200,80,0.8)'); glow.addColorStop(1, 'rgba(255,80,20,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(b.x, b.y, r * 3, 0, TAU); ctx.fill();
      for (let i = 0; i < 6; i++) {
        const k = i / 6, fl = 0.8 + Math.sin(t * 40 + i * 2) * 0.2;
        ctx.fillStyle = ['#fff2a8', '#ffd56b', '#ffb347', '#ff8a3a', '#ff5a3a', '#d42a2a'][i];
        ctx.globalAlpha = 0.85 - k * 0.5;
        ellipseRot(b.x - ux * (r * 0.6 + k * r * 2.2), b.y - uy * (r * 0.6 + k * r * 2.2), r * (1.1 - k * 0.55) * fl * 1.3, r * (1 - k * 0.55) * fl, Math.atan2(uy, ux));
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    ctx.save(); ctx.translate(b.x, b.y);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.clip();
    ctx.rotate(b.rot || 0);
    ctx.fillStyle = '#1b1b22';
    const patch = (x, y, s) => { ctx.beginPath(); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - Math.PI / 2; ctx.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); } ctx.closePath(); ctx.fill(); };
    patch(0, 0, r * 0.38);
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - Math.PI / 2; patch(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95, r * 0.3); }
    ctx.rotate(-(b.rot || 0));
    ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.beginPath(); ctx.arc(r * 0.25, r * 0.3, r, 0, TAU); ctx.arc(-r * 0.1, -r * 0.1, r * 0.95, 0, TAU, true); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = b.fire > 0 ? '#ff8a3a' : '#1b1b22'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, TAU); ctx.stroke();
  }
  function ellipseRot(x, y, rx, ry, a) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(1, rx), Math.max(1, ry), a, 0, TAU); ctx.fill(); }

  /* ---------- The players ---------- */
  function drawPlayer(p, ball, t) {
    const L = p.look, f = p.face, c = p.celeb;
    ctx.save();
    ctx.translate(p.x, p.y);
    let rot = p.tilt - p.fallA * f, flipA = 0, turn = 1, kneel = false, pose = null;
    if (c) {
      const ct = c.t;
      pose = c.type;
      if (c.type === 'flip' && c.flipAt !== undefined) flipA = -f * TAU * clamp((ct - c.flipAt) / 0.62, 0, 1);
      if (c.type === 'spin') turn = Math.cos(ct * 12);
      if (c.type === 'dance') rot += Math.sin(ct * 10) * 0.18;
      if (c.type === 'slide') { kneel = ct < 2; rot -= f * 0.3 * clamp(ct * 4, 0, 1); }
    }
    if (flipA) { ctx.translate(0, -50); ctx.rotate(flipA); ctx.translate(0, 50); }
    ctx.rotate(rot);
    const F = turn < 0 ? -f : f, sq = p.squash;
    ctx.scale((1 + sq * 0.22) * Math.max(0.15, Math.abs(turn)), 1 - sq * 0.2);
    const hipY = -HIP_UP + (kneel ? 16 : 0), dn = down(p);
    let run = p.ground && Math.abs(p.vx) > 20 && !dn ? Math.sin(p.run) : 0;
    if (pose === 'moonwalk') run = Math.sin(c.t * 9);
    // Legs: the back one, then (after the body) the front one.
    let bk = { x: -F * 6 + run * 11 * F, y: p.ground ? 0 : -8 }, fr = { x: F * 8 - run * 11 * F, y: p.ground ? 0 : -16 };
    if (kneel) { bk = { x: -F * 16, y: 0 }; fr = { x: F * 10, y: 0 }; }
    if (p.kickT >= 0) { const ft = foot(p); fr = { x: ft.x - p.x, y: ft.y - p.y }; }
    const leg = (hx, e, front) => {
      ctx.strokeStyle = L.skin; ctx.lineWidth = 8; ctx.lineCap = 'round';
      const kx = (hx + e.x) / 2 + (kneel ? F * 6 : 0), ky = (hipY + e.y) / 2 + (kneel ? 4 : 0);
      ctx.beginPath(); ctx.moveTo(hx, hipY); ctx.quadraticCurveTo(kx, ky, e.x, e.y - 4); ctx.stroke();
      ctx.strokeStyle = L.shirt === '#1a1a1a' ? '#2a2a2a' : L.shirt; ctx.lineWidth = 8.5; // Socks.
      ctx.beginPath(); ctx.moveTo(lerp(hx, e.x, 0.55), lerp(hipY, e.y - 4, 0.55)); ctx.lineTo(e.x, e.y - 4); ctx.stroke();
      ctx.fillStyle = '#16161c'; ellipseRot(e.x + F * 4, e.y - 2, 10, 5.5, front && p.kickT >= 0 ? -F * 0.5 : 0);
      ctx.fillStyle = L.trim; ctx.fillRect(e.x + F * 1 - 2, e.y - 5, 5, 2);
    };
    leg(-F * 5, bk, false);
    // Arms.
    const sh = -BODY_UP - 10, s = Math.sin(t * 14);
    let ab = { x: -F * (14 + run * 8), y: sh + 18 }, af = { x: F * (12 - run * 8), y: sh + 18 };
    if (!p.ground) { ab = { x: -F * 18, y: sh - 12 }; af = { x: F * 18, y: sh - 14 }; }
    if (p.kickT >= 0) { ab = { x: -F * 22, y: sh - 4 }; af = { x: F * 14, y: sh + 12 }; }
    if (dn) { ab = { x: -F * 14 + s * 6, y: sh - 20 }; af = { x: F * 14 - s * 6, y: sh - 22 }; }
    let elbow = null;
    switch (pose) {
      case 'jump': case 'wave': ab = { x: -F * (36 + s * 4), y: -100 }; af = { x: F * (36 - s * 4), y: -102 }; break;
      case 'flex': elbow = true; break;
      case 'dance': ab = { x: -F * (s > 0 ? 36 : 18), y: s > 0 ? -88 : sh + 16 }; af = { x: F * (s > 0 ? 18 : 36), y: s > 0 ? sh + 16 : -88 }; break;
      case 'slide': ab = { x: -F * 38, y: -92 }; af = { x: F * 38, y: -94 }; break;
      case 'spin': ab = { x: -F * 28, y: sh - 4 }; af = { x: F * 28, y: sh - 4 }; break;
      case 'moonwalk': ab = { x: -F * 14, y: sh + 16 }; af = { x: F * 34, y: -112 }; break;
      case 'flip': ab = { x: -F * 10, y: sh + 4 }; af = { x: F * 10, y: sh + 4 }; break;
    }
    const arm = (x0, e) => {
      ctx.strokeStyle = L.skin; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x0, sh);
      if (elbow) { const d = Math.sign(x0 || 1), ex = x0 + d * 22, ey = sh - 6, hy = -70 - Math.abs(s) * 4; ctx.lineTo(ex, ey); ctx.lineTo(x0 + d * 30, hy); ctx.stroke(); ctx.fillStyle = L.skin; circle(x0 + d * 30, hy, 5.5); return; }
      ctx.lineTo(e.x, e.y); ctx.stroke();
      ctx.fillStyle = L.skin; circle(e.x, e.y, 4.2);
    };
    arm(-F * 10, ab);
    // Shorts and shirt.
    ctx.fillStyle = L.shorts; roundRect(-14, hipY - 9, 28, 14, 4); ctx.fill();
    ctx.fillStyle = L.shirt; roundRect(-16, -BODY_UP - 18 + (kneel ? 14 : 0), 32, 28, 9); ctx.fill();
    ctx.fillStyle = L.trim; ctx.fillRect(-16, -BODY_UP - 18 + (kneel ? 14 : 0) + 6, 32, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(F * 4 - 2, -BODY_UP - 14 + (kneel ? 14 : 0), 4, 22);
    leg(F * 4, fr, true);
    arm(F * 8, af);
    // The big head.
    ctx.save();
    const bob = p.ground && !dn && Math.abs(p.vx) < 20 ? Math.sin(t * 3 + p.side) * 1.2 : 0;
    ctx.translate(0, -HEAD_UP + bob + (kneel ? 14 : 0));
    const hs = 1 + p.headPulse * 0.14;
    ctx.scale(hs, 1 + p.headPulse * 0.06);
    if (p.emote === 'sad') ctx.rotate(F * 0.16);
    const look = Math.atan2(ball.y - (p.y - HEAD_UP), ball.x - p.x) - rot;
    drawHead(L, p.emote, F, look, p.blink > 0, !p.ground && p.emote === 'normal');
    ctx.restore();
    if (p.stun > 0) { // Stars going round a dizzy head.
      ctx.fillStyle = '#ffd56b';
      for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.1; star(Math.cos(a) * 28, -HEAD_UP - 34 + Math.sin(a) * 7, 5); }
    }
    ctx.restore();
  }
  function star(x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
  }
  // A head on its own (scoreboard, menus, character cards). F: which way it faces (1 right, -1 left).
  function drawHeadAt(L, x, y, scale, F, emote = 'normal') {
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
    drawHead(L, emote, F, F > 0 ? 0.2 : Math.PI - 0.2, false, false);
    ctx.restore();
  }
  // Draws a head around (0, 0). look: the angle the eyes look at.
  function drawHead(L, emote, F, look, blink, air) {
    hairBack(L, F);
    ctx.fillStyle = L.skin; circle(0, 0, HEAD_R);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, HEAD_R, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.07)'; ctx.beginPath(); ctx.arc(-F * 4, 4, HEAD_R - 3, Math.PI * 0.1, Math.PI * 0.9); ctx.fill();
    // Ear.
    ctx.fillStyle = L.skin; circle(-F * 21, 3, 6); ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(-F * 21, 3, 6, 0, TAU); ctx.stroke();
    if (L.extra === 'earring') { ctx.fillStyle = '#ffd56b'; circle(-F * 21, 11, 2.5); }
    hairFront(L, F);
    face(L, emote, F, look, blink, air);
  }
  const browCol = (L) => (L.style === 'bald' ? '#7a5030' : L.hair === '#f4f4f4' ? '#9a9a9a' : L.hair);
  function face(L, emote, F, look, blink, air) {
    const eyes = [{ x: F * 13, y: -3, s: 1, near: true }, { x: -F * 4, y: -3, s: 0.84, near: false }];
    const dark = '#16161c';
    // Eyes.
    if (emote === 'dizzy') {
      ctx.strokeStyle = dark; ctx.lineWidth = 2.5;
      for (const e of eyes) { const r = 4.5 * e.s; ctx.beginPath(); ctx.moveTo(e.x - r, e.y - r); ctx.lineTo(e.x + r, e.y + r); ctx.moveTo(e.x + r, e.y - r); ctx.lineTo(e.x - r, e.y + r); ctx.stroke(); }
    } else if (emote === 'happy' && L.eyes !== 'shades') {
      ctx.strokeStyle = dark; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (const e of eyes) { ctx.beginPath(); ctx.arc(e.x, e.y + 3, 5.5 * e.s, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
    } else if (L.eyes === 'shades') {
      const x0 = Math.min(eyes[0].x, eyes[1].x) - 9, x1 = Math.max(eyes[0].x, eyes[1].x) + 9;
      ctx.fillStyle = '#0d0d12'; roundRect(x0, -11, x1 - x0, 14, 5); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x0 + 4, -8, 6, 2); ctx.fillRect(x1 - 12, -8, 6, 2);
      ctx.strokeStyle = '#0d0d12'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-F * 13, -6); ctx.lineTo(-F * 21, -4); ctx.stroke();
    } else {
      for (const e of eyes) {
        const w = 7.5 * e.s, h = (L.eyes === 'wide' ? 10 : 8.5) * e.s;
        if (blink) { ctx.strokeStyle = dark; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(e.x - w, e.y); ctx.lineTo(e.x + w, e.y); ctx.stroke(); continue; }
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(e.x, e.y, w, h, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1; ctx.stroke();
        const px = e.x + Math.cos(look) * 3 * e.s, py = e.y + Math.sin(look) * 3.5 * e.s;
        ctx.fillStyle = dark; circle(px, py, (L.eyes === 'fierce' || emote === 'effort' ? 3.2 : 3.9) * e.s);
        ctx.fillStyle = '#ffffff'; circle(px + 1.2, py - 1.4, 1.1 * e.s);
        if (L.eyes === 'sleepy' || emote === 'effort') { ctx.fillStyle = L.skin; ctx.fillRect(e.x - w - 1, e.y - h - 1, w * 2 + 2, h * (emote === 'effort' ? 0.8 : 0.95)); ctx.strokeStyle = dark; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(e.x - w, e.y - h * 0.05); ctx.lineTo(e.x + w, e.y - h * 0.05); ctx.stroke(); }
      }
      if (L.eyes === 'glasses') {
        ctx.strokeStyle = '#3a2a6a'; ctx.lineWidth = 2.5;
        for (const e of eyes) { ctx.beginPath(); ctx.arc(e.x, e.y, 10 * e.s, 0, TAU); ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(eyes[1].x + F * 8.4, -3); ctx.lineTo(eyes[0].x - F * 10, -3); ctx.moveTo(eyes[1].x - F * 8.4, -3); ctx.lineTo(-F * 21, -1); ctx.stroke();
      }
    }
    // Eyebrows: down in the middle when cross or trying hard, up in the middle when sad.
    if (L.eyes !== 'shades' && emote !== 'dizzy') {
      const mood = emote === 'sad' ? -1 : emote === 'effort' || L.eyes === 'fierce' ? 1 : emote === 'happy' ? -0.3 : 0;
      ctx.strokeStyle = browCol(L); ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (const e of eyes) {
        const inner = e.near ? -F : F, y = e.y - 12 * e.s;
        ctx.beginPath(); ctx.moveTo(e.x + inner * 7 * e.s, y + mood * 3); ctx.lineTo(e.x - inner * 7 * e.s, y - mood * 1.5 - 1); ctx.stroke();
      }
    }
    // Nose.
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; circle(F * 21, 5, 3.8);
    ctx.fillStyle = L.skin; circle(F * 20.5, 4, 3.6);
    // Cheeks, freckles and other details.
    if (L.extra === 'blush' || emote === 'happy') { ctx.fillStyle = 'rgba(255,110,130,0.35)'; ellipse(F * 20, 11, 5, 3); ellipse(-F * 8, 11, 4.5, 2.6); }
    if (L.extra === 'freckles') { ctx.fillStyle = 'rgba(120,60,30,0.6)'; for (const [a, b] of [[4, 7], [8, 10], [17, 8], [24, 10]]) circle(F * a, b, 1.2); }
    if (L.extra === 'bandaid') { ctx.save(); ctx.translate(-F * 8, -18); ctx.rotate(F * 0.5); ctx.fillStyle = '#f3d6a8'; ctx.fillRect(-7, -3, 14, 6); ctx.fillStyle = '#e8bd85'; ctx.fillRect(-2, -3, 4, 6); ctx.restore(); }
    if (L.extra === 'beard') { ctx.strokeStyle = L.hair; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(F * 3, 2, HEAD_R - 4, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke(); }
    // Mouth.
    const mx = F * 11, my = 16, lip = '#7a2a2a';
    ctx.lineCap = 'round';
    if (emote === 'happy') {
      ctx.fillStyle = '#5a1a1a'; ctx.beginPath(); ctx.arc(mx, my - 3, 8, 0, Math.PI); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff7a8a'; ellipse(mx, my + 2, 4, 2);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(mx - 6, my - 3, 12, 2.5);
    } else if (emote === 'sad') {
      ctx.strokeStyle = lip; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(mx, my + 7, 6, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
    } else if (emote === 'effort') {
      ctx.fillStyle = '#ffffff'; roundRect(mx - 7, my - 4, 14, 8, 2); ctx.fill();
      ctx.strokeStyle = lip; ctx.lineWidth = 1.5; ctx.stroke(); ctx.beginPath(); ctx.moveTo(mx - 7, my); ctx.lineTo(mx + 7, my); ctx.stroke();
    } else if (emote === 'dizzy') {
      ctx.strokeStyle = lip; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i <= 8; i++) ctx.lineTo(mx - 8 + i * 2, my + (i % 2 ? 2 : -2)); ctx.stroke();
    } else {
      const m = air ? 'o' : L.mouth;
      ctx.strokeStyle = lip; ctx.lineWidth = 2.5;
      if (m === 'o') { ctx.fillStyle = '#5a1a1a'; ellipse(mx, my, 3.5, 4.5); }
      else if (m === 'teeth') { ctx.fillStyle = '#5a1a1a'; ctx.beginPath(); ctx.moveTo(mx - 8, my - 2); ctx.quadraticCurveTo(mx, my + 8, mx + 8, my - 2); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(mx - 6, my - 2, 12, 2.5); }
      else if (m === 'smirk') { ctx.beginPath(); ctx.moveTo(mx - 6, my + 1); ctx.quadraticCurveTo(mx + 1, my + 4, mx + F * 8, my - 3); ctx.stroke(); }
      else { ctx.beginPath(); ctx.moveTo(mx - 8, my - 2); ctx.quadraticCurveTo(mx, my + 7, mx + 8, my - 2); ctx.stroke(); }
    }
    if (L.extra === 'mustache') { ctx.fillStyle = L.hair; ctx.beginPath(); ctx.ellipse(mx - 4, my - 6, 6, 3, 0.25, 0, TAU); ctx.ellipse(mx + 4, my - 6, 6, 3, -0.25, 0, TAU); ctx.fill(); }
  }
  // Hair behind the head.
  function hairBack(L, F) {
    ctx.fillStyle = L.hair;
    switch (L.style) {
      case 'afro': circle(-F * 4, -8, 40); for (let i = 0; i < 9; i++) { const a = Math.PI * (0.9 + i * 0.15); circle(-F * 4 + Math.cos(a) * 38, -8 + Math.sin(a) * 38, 9); } break;
      case 'pigtails': circle(-F * 31, 2, 12); circle(-F * 10, -34, 11); ctx.fillStyle = '#ff6bb0'; circle(-F * 24, -3, 3.5); circle(-F * 8, -26, 3.5); break;
      case 'ponytail': ctx.strokeStyle = L.hair; ctx.lineWidth = 13; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-F * 22, -18); ctx.quadraticCurveTo(-F * 44, -10, -F * 38, 22); ctx.stroke(); ctx.fillStyle = '#ffd56b'; circle(-F * 30, -15, 4); break;
      case 'bun': circle(-F * 18, -31, 12); break;
      case 'bob': ctx.beginPath(); ctx.ellipse(-F * 2, -2, 34, 32, 0, Math.PI * 0.95, Math.PI * 2.05); ctx.lineTo(F * 30, 14); ctx.lineTo(-F * 30, 14); ctx.fill(); break;
    }
  }
  // Hair on top of the head.
  function hairFront(L, F) {
    const cap = (a0, a1, r = HEAD_R + 1, dx = -F * 2) => { ctx.beginPath(); ctx.arc(dx, 0, r, Math.PI * a0, Math.PI * a1); ctx.closePath(); ctx.fill(); };
    ctx.fillStyle = L.hair;
    switch (L.style) {
      case 'bowl': ctx.beginPath(); ctx.arc(0, -2, HEAD_R + 3, Math.PI, TAU); ctx.lineTo(F * (HEAD_R + 3), -6); ctx.lineTo(-F * (HEAD_R + 3), 6); ctx.fill(); break;
      case 'flat': cap(1.08, 1.92); ctx.fillRect(-HEAD_R + 4, -HEAD_R - 4, HEAD_R * 2 - 8, 10); break;
      case 'spikes':
        cap(1.05, 1.95);
        for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 11 - 7, -HEAD_R + 8); ctx.lineTo(i * 11 - F * 6, -HEAD_R - 12 + Math.abs(i) * 3); ctx.lineTo(i * 11 + 7, -HEAD_R + 8); ctx.fill(); }
        break;
      case 'bun': case 'pigtails': cap(1.02, 1.98); ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(F * 4, -HEAD_R + 1); ctx.lineTo(-F * 8, -14); ctx.stroke(); break;
      case 'mohawk':
        ctx.fillStyle = 'rgba(0,0,0,0.15)'; cap(1.1, 1.9, HEAD_R);
        ctx.fillStyle = L.hair;
        for (let i = -3; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 8, -HEAD_R + 2); ctx.lineTo(i * 8 - F * 6, -HEAD_R - 18); ctx.lineTo(i * 8 + 8, -HEAD_R + 2); ctx.fill(); }
        break;
      case 'afro': cap(1.02, 1.98, HEAD_R + 3); break;
      case 'bald': ctx.fillStyle = 'rgba(255,255,255,0.45)'; ellipseRot(F * 6, -19, 8, 4, F * 0.3); break;
      case 'ponytail': cap(1.03, 1.97); ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(-F * 2, 0, HEAD_R - 4, Math.PI * 1.25, Math.PI * 1.6); ctx.stroke(); break;
      case 'buzz': ctx.globalAlpha = 0.6; cap(1.06, 1.94); ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(0,0,0,0.18)'; for (let i = 0; i < 14; i++) circle(-16 + (i % 7) * 5.5, -24 + Math.floor(i / 7) * 5, 0.9); break;
      case 'bob': cap(1.0, 2.0, HEAD_R + 2); ctx.beginPath(); ctx.moveTo(-F * 12, -HEAD_R + 2); ctx.lineTo(F * 30, -16); ctx.lineTo(F * 30, -11); ctx.lineTo(-F * 6, -12); ctx.fill(); break;
      case 'quiff':
        cap(1.05, 1.95);
        ctx.beginPath(); ctx.moveTo(-F * 22, -20); ctx.bezierCurveTo(-F * 10, -54, F * 28, -50, F * 32, -26); ctx.quadraticCurveTo(F * 20, -36, F * 8, -26); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-F * 8, -38); ctx.quadraticCurveTo(F * 10, -46, F * 24, -34); ctx.stroke();
        break;
    }
    if (L.extra === 'headband') { ctx.fillStyle = '#ff5a3a'; ctx.fillRect(-HEAD_R + 1, -18, HEAD_R * 2 - 2, 6); ctx.fillStyle = '#ffffff'; ctx.fillRect(-F * 20 - 2, -18, 4, 6); }
  }

  /* ---------- Fingers and the mouse ---------- */
  const cv = typeof document !== 'undefined' && typeof document.getElementById === 'function' && document.getElementById('cv');
  if (cv && !window.FB_NO_DOM) {
    const mine = () => { const c = Arcade.current(); return c && c.id === 'football' && Arcade.playing(); };
    const toGame = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; };
    cv.addEventListener('pointerdown', (e) => { if (!mine()) return; game.touchy = e.pointerType === 'touch' || (TOUCH && e.pointerType !== 'mouse'); game.touch('down', e.pointerId, toGame(e)); });
    cv.addEventListener('pointermove', (e) => { if (mine() && game.fingers.has(e.pointerId)) game.touch('move', e.pointerId, toGame(e)); });
    const up = (e) => game.touch('up', e.pointerId);
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  }

  // For tests: ?fbtest puts the game on window.FB.
  game._t = { CHARS, TIERS, THEMES, save, cupRivals, foot, music };
  if (typeof location !== 'undefined' && /[?&]fbtest/.test(location.search)) window.FB = game;
  Arcade.register('football', game);
})();
