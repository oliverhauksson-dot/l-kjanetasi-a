/* Dunk Duel. Loaded on demand by js/arcade.js the first time the game is opened.
   1 on 1 basketball seen from the side: two stars, two hoops, 60 seconds, and a different court every match.
   A quick match against the computer, or a knockout cup with all 16 teams.
   Drawn on the canvas with plain JavaScript (no engine), so it runs on phones and school Chromebooks.

   Screens (game.phase): menu -> pick (your star, then the rival) -> vs -> play -> result.
   In the cup: menu -> pick (your star) -> cup (the bracket) -> vs -> play -> result -> cup ... -> champ (the trophy).

   How it plays:
   - SHOOT with the ball: hold to jump, let go in the green for a perfect shot. A quick tap shoots for you, but not as well.
     Close to the hoop it is a dunk (or a layup for the small ones).
   - SHOOT without the ball: reach in for a steal. One good try at a time: whoever mashes it falls over (see greed).
   - JUMP without the ball: block. With the ball: a pump fake, to get the other one off the ground.
   - DASH: a quick burst. It beats a steal: a rival who reaches in or is in the air when you dash past falls over.
   - SUPER, when your bar is full: every star has a power of their own (see SUPERS).
   A shot from behind the 3-point line is worth 3, everything else 2. A draw goes on until the next basket.

   Keys: A D or arrows move, W S or up down jump / fake, Space B X or L shoot / steal, E steal, Shift C or two quick taps dash,
   Z V or K super.
   Phone: buttons on the screen, held sideways (the whole court) or upright (the picture follows the ball).

   On jurtu.com a finished match counts for the streak and the badges (Arcade.ended), and the best score is the number of
   cups won. There is no leaderboard (noBoard).

   Sizes are in court units: the court is 960 wide, the floor line the feet stand on is y = FLOOR. Up is minus. */
(() => {
  const { ctx, clamp, sfx, cached } = Arcade;

  const COURT = 960, FLOOR = 446, TAU = Math.PI * 2, RIM_R = 25, BALL_R = 13; // RIM_R: half the width of the rim.
  // These change with the court (see setCourt): rim height, how far out the 3-point line is, where the hoops stand (d: the
  // side the backboard is on), gravity for the players and for the ball, the grip of the floor and how well the ball bounces.
  // The ball falls slower than the players, so shots hang in the air a little.
  let RIM_Y = 220, THREE = 300, G = 1800, BALL_G = 1150, GRIP = 1, BOUNCE = 0.7;
  const HOOPS = [{ x: 108, d: -1 }, { x: COURT - 108, d: 1 }];
  const HAND = 138; // How high above the feet a ball held up is.
  const MATCH = 60, SHOT_CLOCK = 12;
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = (k) => k * k * (3 - 2 * k);
  const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const bell = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15; // Roughly a normal spread around 0.
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  // The knobs for how the game feels. 1 is normal. The try-out page has a slider for each.
  const TUNE = { run: 1, jump: 1, dash: 1, green: 1, float: 1, steal: 1, cpu: 1, shake: 1 };

  /* ---------- The 16 teams, one star each ----------
     Joke versions of real teams and their stars: only the names are a nod. No real logos, uniforms, shirt numbers or faces,
     and it should stay that way, because the site is public. Every name a player can see is in this list (and nowhere else),
     so renaming a team or a star is one line here.
     code: three letters for the bracket. st: shooting, dunking, speed, defense, 1 to 10. s: how tall.
     kit: a the shirt, b the trim, c the dark colour, ui: the colour on cards and scoreboards when the shirt is too pale or too
     dark for it. look: hair, extras and face. sig: the signature move (see SIGS). sup: the super (see SUPERS). */
  const CHARS = [
    { name: 'Lebrund Jaime', short: 'LEBRUND', code: 'PHI', team: 'Philadelphia 67ers', role: 'The veteran', num: 67, s: 1.08, st: [6, 7, 5, 6], sig: 'chase', sup: 'fly',
      kit: { a: '#2e6be6', b: '#ffffff', c: '#122a66' }, skin: '#7a4a2c', hair: '#1d1512', look: { hair: 'fade', brow: 3, band: '#ff4d5e', beard: 2, mouth: 'smile' } },
    { name: 'Luca Donutsic', short: 'LUCA', code: 'LA', team: 'Los Angeles Bakers', role: 'Step-back scorer', num: 99, s: 1.05, st: [8, 5, 5, 5], sig: 'step', sup: 'glaze',
      kit: { a: '#7a3fd6', b: '#ffcf3a', c: '#2c1160' }, skin: '#f1c6a2', hair: '#5d3c22', look: { hair: 'short', brow: 2, beard: 1, blush: true, mouth: 'smirk' } },
    { name: 'Viktor Wembanyolo', short: 'VIKTOR', code: 'SA', team: 'San Antonio Spoons', role: 'Giant who does it all', num: 84, s: 1.26, st: [5, 6, 3, 8], sig: 'long', sup: 'giant',
      kit: { a: '#e6ebf2', b: '#39404f', c: '#262b38', ui: '#8593a8' }, skin: '#8a5a3a', hair: '#1a1310', look: { hair: 'flat', brow: 1, mouth: 'smile', sleeve: '#39404f' } },
    { name: 'Yannis Antetojumpo', short: 'YANNIS', code: 'MIA', team: 'Miami Heaters', role: 'Power dunker', num: 43, s: 1.16, st: [3, 10, 5, 7], sig: 'train', sup: 'quake',
      kit: { a: '#2a2230', b: '#ff5a3c', c: '#120c18', ui: '#c9304a' }, skin: '#6d4229', hair: '#17110f', look: { hair: 'fade', brow: 3, beard: 1, mouth: 'grin' } },
    { name: 'Nikolai Jokesic', short: 'NIKOLAI', code: 'DEN', team: 'Denver Nougats', role: 'Big man, soft touch', num: 51, s: 1.18, st: [7, 5, 3, 7], sig: 'touch', sup: 'lid',
      kit: { a: '#f6e6bd', b: '#24508c', c: '#1b3560', ui: '#c1922f' }, skin: '#f5cdae', hair: '#a8733f', look: { hair: 'short', brow: 2, blush: true, mouth: 'flat' } },
    { name: 'Shy Gorgeous', short: 'SHY', code: 'OKC', team: 'Oklahoma City Thumpers', role: 'Smooth and slippery', num: 20, s: 1.04, st: [7, 5, 6, 6], sig: 'slip', sup: 'ghost',
      kit: { a: '#31b2ee', b: '#ffffff', c: '#0e4263' }, skin: '#9a6440', hair: '#1a1310', look: { hair: 'rows', brow: 1, glasses: '#ff8a2e', mouth: 'smirk' } },
    { name: 'Antony Edwood', short: 'ANTONY', code: 'MIN', team: 'Minnesota Timberpups', role: 'High flyer', num: 55, s: 1.03, st: [7, 10, 7, 6], sig: 'bounce', sup: 'boots',
      kit: { a: '#17877f', b: '#c8f06a', c: '#0b3a3a' }, skin: '#6d4229', hair: '#2a1a12', look: { hair: 'hawk', brow: 2, mouth: 'grin', goatee: true, sleeve: '#1b1b22' } },
    { name: 'Jaylon Brunchson', short: 'JAYLON', code: 'NY', team: 'New York Picks', role: 'Clutch guard', num: 19, s: 0.93, st: [10, 5, 9, 7], sig: 'clutch', sup: 'ice',
      kit: { a: '#ff7f1a', b: '#1d49b0', c: '#14307a' }, skin: '#8f5c3b', hair: '#17110f', look: { hair: 'fade', brow: 3, beard: 1, stache: true, sleeve: '#1d49b0', mouth: 'smirk' } },
    { name: 'Cabe Cunninghoop', short: 'CABE', code: 'DET', team: 'Detroit Pretzels', role: 'Tough shot maker', num: 22, s: 1.07, st: [7, 6, 5, 6], sig: 'tough', sup: 'double',
      kit: { a: '#96512a', b: '#ffe6b0', c: '#40200f' }, skin: '#b97a50', hair: '#1d1512', look: { hair: 'twists', brow: 2, mouth: 'smile' } },
    { name: 'Kelvin Duranto', short: 'KELVIN', code: 'HOU', team: 'Houston Pockets', role: 'Shoots over anyone', num: 53, s: 1.17, st: [8, 5, 4, 4], sig: 'over', sup: 'heist',
      kit: { a: '#e8392f', b: '#ffffff', c: '#4f0f12' }, skin: '#6f4429', hair: '#1a1310', look: { hair: 'fro', brow: 1, goatee: true, mouth: 'flat' } },
    { name: 'Donnie Mitchello', short: 'DONNIE', code: 'CLE', team: 'Cleveland Cavemen', role: 'Speedster', num: 54, s: 0.96, st: [8, 5, 10, 5], sig: 'turbo', sup: 'turbo',
      kit: { a: '#a32650', b: '#ffc65a', c: '#3d0d20' }, skin: '#7d4c2f', hair: '#17110f', look: { hair: 'fade', brow: 1, beard: 1, goggles: '#ffc65a', mouth: 'grin' } },
    { name: 'Stefan Curly', short: 'STEFAN', code: 'SF', team: 'San Francisco Worriers', role: 'Deep shooter', num: 40, s: 0.95, st: [10, 4, 8, 5], sig: 'deep', sup: 'rain',
      kit: { a: '#ffd21f', b: '#2456c9', c: '#1a3a8a', ui: '#e0ac00' }, skin: '#c08a60', hair: '#2f1c12', look: { hair: 'curls', brow: 1, goatee: true, mouth: 'smile' } },
    { name: 'Jaysen Tatertot', short: 'JAYSEN', code: 'BOS', team: 'Boston Celery', role: 'All-round scorer', num: 60, s: 1.09, st: [6, 6, 5, 6], sig: 'board', sup: 'tiny',
      kit: { a: '#36a64c', b: '#f3ffd6', c: '#12471f' }, skin: '#a86f48', hair: '#1a1310', look: { hair: 'fade', brow: 2, goatee: true, sleeve: '#f3ffd6', mouth: 'smirk' } },
    { name: 'Devon Cooker', short: 'DEVON', code: 'PHX', team: 'Phoenix Buns', role: 'Mid-range master', num: 31, s: 1.02, st: [9, 5, 6, 5], sig: 'mid', sup: 'hot',
      kit: { a: '#ff8fbd', b: '#7a3b1d', c: '#5a2340', ui: '#e8609a' }, skin: '#d9a273', hair: '#241712', look: { hair: 'short', brow: 2, stache: true, mouth: 'flat' } },
    { name: 'Hooper Flag', short: 'HOOPER', code: 'DAL', team: 'Dallas Mavericats', role: 'Young all-rounder', num: 52, s: 1.08, st: [6, 7, 6, 6], sig: 'hot', sup: 'flag',
      kit: { a: '#24407e', b: '#9fe0ff', c: '#101f42', ui: '#4b5f96' }, skin: '#f4cdae', hair: '#c48a45', look: { hair: 'mess', brow: 1, mouth: 'smile' } },
    { name: 'Kawaii Lenard', short: 'KAWAII', code: 'TOR', team: 'Toronto Tractors', role: 'Lockdown defender', num: 29, s: 1.04, st: [6, 5, 6, 9], sig: 'claws', sup: 'beam',
      kit: { a: '#b5269c', b: '#ffe14d', c: '#430b3a' }, skin: '#8f5c3b', hair: '#15100e', look: { hair: 'dreads', tip: '#ffe14d', brow: 2, blush: true, goatee: true, mouth: 'flat' } },
  ];
  const N = CHARS.length;
  const kitOf = (c) => c.kit.ui || c.kit.a; // The team's colour on cards, scoreboards and in the crowd.
  // The signature move of each star. Most make the green bigger at the right moment.
  const SIGS = {
    deep: { name: 'LOGO RANGE', text: 'Big green, even from half court.' },
    bounce: { name: 'BOUNCE', text: 'Dunks from further away.' },
    train: { name: 'FREIGHT TRAIN', text: 'Shoves you aside with the ball.' },
    step: { name: 'STEP BACK', text: 'Dash back, then shoot: big green.' },
    long: { name: 'LONG ARMS', text: 'Blocks what others can\'t reach.' },
    mid: { name: 'MIDDY', text: 'Big green from the middle range.' },
    touch: { name: 'SOFT TOUCH', text: 'Shots a bit off still roll in.' },
    turbo: { name: 'TURBO', text: 'Can dash again right away.' },
    hot: { name: 'HOT HAND', text: 'Score: big green until you miss.' },
    clutch: { name: 'CLUTCH', text: 'Huge green in the last 15 seconds.' },
    claws: { name: 'STICKY HANDS', text: 'The best at stealing the ball.' },
    chase: { name: 'CHASE DOWN', text: 'Runs faster without the ball.' },
    slip: { name: 'SLIPPERY', text: 'Very hard to steal from.' },
    tough: { name: 'TOUGH SHOT', text: 'A hand in the face changes nothing.' },
    over: { name: 'OVER THE TOP', text: 'Jump shots are very hard to block.' },
    board: { name: 'BOARD KING', text: 'Grabs loose balls from further away.' },
  };
  const STAT = ['SHOOT', 'DUNK', 'SPEED', 'DEFENSE'];
  // The super power of each star, on Z when the yellow bar is full. No two stars have the same one.
  // need: 'ball' works only with the ball, 'steal' only without it, and with none of these it works any time.
  // time: how many seconds it lasts. Without a time it happens at once. col: the colour of its light.
  const SUPERS = {
    fly: { name: 'SKY DUNK', need: 'ball', text: 'Fly in from anywhere: a 3 point dunk.' },
    glaze: { name: 'SUGAR GLAZE', time: 6, col: '#ff9ad0', text: 'Your rival is stuck in icing: half speed.' },
    giant: { name: 'GIANT', time: 6, col: '#ffd23f', text: 'Huge for 6 seconds, blocks it all.' },
    quake: { name: 'EARTHQUAKE', text: 'Your rival falls and drops the ball.' },
    lid: { name: 'LID ON', time: 7, col: '#c9d3e6', text: 'Puts a lid on your hoop for 7 seconds.' },
    ghost: { name: 'GHOST', time: 7, col: '#bfeaff', text: 'Run through your rival, safe from steals.' },
    boots: { name: 'ROCKET SHOES', time: 8, col: '#ff8a2e', text: 'Dunk from the 3 point line, 8 seconds.' },
    ice: { name: 'ICE COLD', time: 9, col: '#6fd0ff', text: 'Every shot is perfect for 9 seconds.' },
    double: { name: 'DOUBLE UP', time: 11, col: '#5dff8f', text: 'Baskets count double for 11 seconds.' },
    heist: { name: 'PICKPOCKET', need: 'steal', text: 'Flash over and take the ball.' },
    turbo: { name: 'LIGHTNING', time: 5, col: '#ffe14d', text: 'Super fast. Your dash floors a rival.' },
    rain: { name: 'FIRE RAIN', need: 'ball', text: 'A burning 3 that never misses.' },
    tiny: { name: 'TINY TOT', time: 6, col: '#c79bff', text: 'Shrinks your rival for 6 seconds.' },
    hot: { name: 'HOT POTATO', time: 6, col: '#ff5a3c', text: 'The ball burns your rival: they drop it.' },
    flag: { name: 'RED FLAG', time: 2.2, col: '#ff3d4f', text: 'Your rival has to stand still.' },
    beam: { name: 'TRACTOR BEAM', need: 'steal', text: 'Pulls the ball to you from anywhere.' },
  };

  /* ---------- The courts ----------
     Every match gets a random court: a place with its own look and feel, and a random length and rim height. Both sides are
     always the same, so it is fair. grip: how fast you get going and stop. bounce: the ball on the floor. air: gravity. */
  const PLACES = [
    { id: 'arena', name: 'BIG ARENA', pole: '#5a4d92', dark: '#0b0820', dust: '#ffe9cf' },
    { id: 'street', name: 'STREET COURT', bounce: 0.74, pole: '#64748a', dark: '#5db4e6', dust: '#e6e2da' },
    { id: 'beach', name: 'SUNSET BEACH', grip: 0.8, bounce: 0.5, note: 'SAND: LOW BOUNCE', pole: '#c9854a', dark: '#5a2f7a', dust: '#ffe3a8' },
    { id: 'roof', name: 'ROOFTOP', pole: '#3f5a94', dark: '#0d0b2a', dust: '#cfd6ff' },
    { id: 'ice', name: 'FROZEN LAKE', grip: 0.3, note: 'SLIPPERY ICE', pole: '#7c9cc0', dark: '#10204a', dust: '#ffffff' },
    { id: 'gym', name: 'OLD GYM', pole: '#93603a', dark: '#3a2a22', dust: '#ffe9cf' },
    { id: 'moon', name: 'MOON BASE', air: 0.58, bounce: 0.8, note: 'LOW GRAVITY', pole: '#a9b4c9', dark: '#07060f', dust: '#d9dbe8' },
  ];
  const LENGTHS = [{ name: 'SHORT COURT', x: 172, three: 236 }, { name: '', x: 108, three: 300 }, { name: 'LONG COURT', x: 100, three: 318 }];
  const HEIGHTS = [{ name: 'LOW HOOPS', y: 248 }, { name: '', y: 220 }, { name: 'HIGH HOOPS', y: 194 }];
  let court = null;
  function setCourt(place, length, height) {
    court = { place: PLACES[place], length: LENGTHS[length], height: HEIGHTS[height] }; const p = court.place, air = p.air || 1;
    RIM_Y = court.height.y; THREE = court.length.three; HOOPS[0].x = court.length.x; HOOPS[1].x = COURT - court.length.x;
    G = 1800 * air; BALL_G = 1150 * (air + 1) / 2; GRIP = p.grip || 1; BOUNCE = p.bounce || 0.7;
    court.key = p.id + length + height; court.notes = [court.length.name, court.height.name, p.note].filter(Boolean);
  }
  // A new place every time, never the same one twice in a row.
  function randomCourt() { let p; do p = Math.floor(rnd(PLACES.length)); while (court && PLACES[p] === court.place); setCourt(p, Math.floor(rnd(3)), Math.floor(rnd(3))); }

  /* ---------- The computer players ----------
     speed: running speed. react: seconds before it reacts. err: how far off its shot timing is (seconds). jump: how often it
     goes for a block. bite: how often it falls for a pump fake. steal: seconds between tries. smart: how often it fakes and dashes. */
  const LEVELS = [
    { name: 'ROOKIE', leap: 0.35, hold: 0.55, tell: 0.16, loose: 1.7, speed: 0.72, react: 0.36, err: 0.17, jump: 0.25, bite: 0.9, steal: 2.6, smart: 0.2 },
    { name: 'PRO', leap: 0.9, hold: 0.32, tell: 0.08, loose: 1.4, speed: 0.93, react: 0.21, err: 0.115, jump: 0.62, bite: 0.55, steal: 1.15, smart: 0.5 },
    { name: 'LEGEND', leap: 1.8, hold: 0.14, tell: 0.03, loose: 1.15, speed: 1, react: 0.13, err: 0.07, jump: 0.85, bite: 0.28, steal: 0.8, smart: 0.8 },
  ];

  /* ---------- Saved on this device ---------- */
  const SAVE = 'dunkduel-save';
  const readSave = () => {
    let d = null; try { d = JSON.parse(localStorage.getItem(SAVE) || 'null'); } catch (e) { d = null; }
    d = d && typeof d === 'object' ? d : {};
    const ok = (v, n, or) => (Number.isInteger(v) && v >= 0 && v < n ? v : or);
    return { me: ok(d.me, CHARS.length, 0), foe: ok(d.foe, CHARS.length, 1), level: ok(d.level, 3, 0), wins: Number(d.wins) || 0, leaps: Number(d.leaps) || 0, cups: Number(d.cups) || 0, cup: d.cup || null };
  };
  const save = readSave();
  const keep = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch (e) { /* Private mode: nothing is kept. */ } };

  /* ---------- Sound (made in code, nothing to download) ---------- */
  const A = {
    noise: null,
    ok() { return sfx.on && sfx.ac && sfx.ac.state === 'running'; },
    out(vol, t, d) { const g = sfx.ac.createGain(); g.gain.setValueAtTime(Math.max(vol, 0.0002), t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); g.connect(sfx.ac.destination); return g; },
    tone(f, d, type, vol, to = 0, at = 0) {
      if (!this.ok()) return;
      try {
        const t = sfx.ac.currentTime + at, o = sfx.ac.createOscillator();
        o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
        o.connect(this.out(vol, t, d)); o.start(t); o.stop(t + d + 0.02);
      } catch (e) { /* Sound is only a bonus. */ }
    },
    hiss(d, vol, freq, q = 1, type = 'bandpass', to = 0, at = 0) {
      if (!this.ok()) return;
      try {
        const ac = sfx.ac, t = ac.currentTime + at;
        if (!this.noise) { this.noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const c = this.noise.getChannelData(0); for (let i = 0; i < c.length; i++) c[i] = Math.random() * 2 - 1; }
        const s = ac.createBufferSource(), f = ac.createBiquadFilter();
        s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + d);
        s.connect(f); f.connect(this.out(vol, t, d)); s.start(t, Math.random()); s.stop(t + d + 0.02);
      } catch (e) { /* Sound is only a bonus. */ }
    },
    bounce(v = 1) { this.tone(150, 0.09, 'sine', 0.16 * v, 62); this.hiss(0.03, 0.05 * v, 900, 1); },
    swish() { this.hiss(0.3, 0.22, 3200, 0.9, 'bandpass', 1500); this.hiss(0.16, 0.1, 6500, 1.2, 'bandpass', 3000, 0.04); },
    rim(v = 1) { [523, 1187, 1873].forEach((f, i) => this.tone(f, 0.32 - i * 0.07, 'triangle', 0.07 * v / (i + 1), f * 0.985)); this.hiss(0.04, 0.09 * v, 2200, 2); },
    board(v = 1) { this.tone(210, 0.12, 'triangle', 0.16 * v, 130); this.hiss(0.05, 0.1 * v, 700, 1); },
    squeak() { const f = rnd(1500, 2300); this.tone(f, 0.07, 'sine', 0.018, f * 1.35); },
    jump() { this.hiss(0.12, 0.05, 700, 0.8, 'bandpass', 1600); },
    whoosh(v = 1) { this.hiss(0.24, 0.13 * v, 600, 0.8, 'bandpass', 2600); },
    swipe() { this.hiss(0.12, 0.09, 1800, 1, 'bandpass', 3600); },
    slap() { this.hiss(0.06, 0.3, 1600, 0.8); this.tone(240, 0.08, 'triangle', 0.12, 110); },
    slam() { this.tone(96, 0.5, 'sine', 0.36, 34); this.hiss(0.25, 0.3, 420, 0.6, 'lowpass', 90); this.rim(1.5); },
    fire() { this.hiss(0.6, 0.18, 500, 0.7, 'lowpass', 2400); this.tone(180, 0.5, 'sawtooth', 0.05, 720); },
    grow() { this.tone(90, 0.6, 'sawtooth', 0.08, 300); this.tone(135, 0.6, 'square', 0.03, 450); },
    fill(i) { this.tone(300 + i * 110, 0.09, 'triangle', 0.035); this.tone(450 + i * 165, 0.1, 'triangle', 0.025, 0, 0.05); }, // A quarter more in your super.
    ready() { [660, 880, 1320].forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.06, 0, i * 0.07)); },
    fall() { this.tone(520, 0.4, 'triangle', 0.07, 130); },
    cheer(v = 1) { this.hiss(1.9, 0.13 * v, 950, 0.6); this.hiss(1.4, 0.05 * v, 2300, 0.8, 'bandpass', 0, 0.05); },
    ooh() { this.hiss(0.9, 0.09, 520, 1.1, 'bandpass', 340); },
    buzzer() { this.tone(155, 0.9, 'sawtooth', 0.09); this.tone(196, 0.9, 'square', 0.04); },
    whistle() { this.tone(2700, 0.22, 'square', 0.02, 2600); this.tone(2850, 0.22, 'sine', 0.025, 2750); },
    tick() { this.tone(1000, 0.05, 'square', 0.03); },
    click() { this.tone(620, 0.05, 'triangle', 0.07, 880); },
    win(ok) { (ok ? [523, 659, 784, 1047, 784, 1047] : [392, 349, 311, 262]).forEach((f, i) => this.tone(f, ok ? 0.18 : 0.3, 'triangle', 0.09, 0, i * (ok ? 0.12 : 0.2))); },
  };

  /* ---------- A player ---------- */
  const NOKEYS = () => ({ l: false, r: false, jump: false, act: false, steal: false, dash: 0, sup: false });
  function makePlayer(i, ci, level) {
    const c = CHARS[ci], [sho, dnk, spd, def] = c.st;
    return { i, ci, c, hoop: HOOPS[1 - i], own: HOOPS[i], ai: level === null || level === undefined ? null : { lv: typeof level === 'object' ? level : LEVELS[level], t: 0, plan: null, seen: null, wait: 0, steal: 1 },
      x: COURT / 2 + (i ? 130 : -130), y: FLOOR, vx: 0, vy: 0, face: i ? -1 : 1, ground: true,
      state: 'free', t: 0, size: c.s * 1.12, grow: 1, giant: 0, boostT: 0, readyT: 0, shown: 0, gain: 0, gainT: 9, fullT: 9, used: 0, scald: 0,
      top: 232 + spd * 9, jv: (610 + def * 2 + dnk * 5) * (1 + Math.sqrt(G / 1800)) / 2, window: 0.015 + sho * 0.0045, dunkR: dunkRange(c, dnk), thief: 0.15 + def * 0.022 + (c.sig === 'claws' ? 0.06 : 0), hot: false, steppedT: 9,
      power: 0, cStep: 0, cSteal: 0, cJump: 0, dashDir: 0, air: 0, press: 0, grab: 0, gotAt: -9, slowed: 0, greed: 0, rush: 0,
      inp: NOKEYS(), was: NOKEYS(),
      run: 0, drib: 0.5, pose: null, squash: 0, blink: rnd(2, 5), mood: 'normal', moodT: 0, ghosts: [],
      stat: { pts: 0, threes: 0, dunks: 0, steals: 0, blocks: 0, green: 0 } };
  }
  // How far out a dunk can start. Low hoops let nearly everyone dunk, high hoops only the good ones.
  function dunkRange(c, dnk) { const low = (RIM_Y - 220) / 28, need = 5 - low * 1.6; return dnk >= need ? (92 + dnk * 8 + (c.sig === 'bounce' ? 26 : 0)) * (1 + low * 0.14) * (G < 1800 ? 1.25 : 1) : 0; }
  const S = (p) => p.size * p.grow; // How big a player is right now.
  // Super powers that last: has = this player's own is on, under = the rival's is on and works against this player.
  const has = (p, kind) => p.boostT > 0 && p.c.sup === kind, under = (p, kind) => has(game.p[1 - p.i], kind);
  const frozen = (p) => p.state === 'stun' && under(p, 'flag');
  const dunkOf = (p) => (under(p, 'tiny') ? 0 : has(p, 'boots') ? Math.max(p.dunkR, THREE - 4) : p.dunkR); // How far out a dunk can start right now.
  const worth = (p, n) => (has(p, 'double') ? n * 2 : n);
  const toHoop = (p) => Math.abs(p.hoop.x - p.x);
  const jumpV = (p) => p.jv * Math.sqrt(TUNE.jump) * (under(p, 'glaze') ? 0.75 : 1);
  const apex = (p) => 0.07 + jumpV(p) / G; // The best moment to let go: the top of the jump.
  const busy = (p) => p.state !== 'free';
  const mood = (p, m, t = 1) => { p.mood = m; p.moodT = t; };

  /* ---------- The game ---------- */
  const game = {
    get W() { layout(); return view.W; }, get H() { return view.H; },
    color: 'var(--amber)', title: 'Dunk Duel', label: 'Points', bestLabel: 'Cups', quietScore: true, noBoard: true, TUNE, CHARS, LEVELS, PLACES, setCourt, court: () => court, canLeap,
    intro: 'Pick a star and play 1 on 1, against the computer, or win the knockout cup.',
    hint: 'Hold <kbd>Space</kbd> to jump and let go in the green. <kbd>A</kbd><kbd>D</kbd> move, <kbd>E</kbd> steal, <kbd>W</kbd> block or fake, <kbd>Shift</kbd> dash, <kbd>Z</kbd> super.',

    reset() {
      this.keys = new Set(); this.downs = new Set(); this.tap = null; this.tapDash = 0; this.actAt = -9; this.actWas = this.mute = false; this.t = 0; this.fx = []; this.texts = []; this.shakeP = 0; this.freeze = 0; this.slow = 1; this.slowT = 0; this.flash = 0; this.hype = 0.15;
      this.cam = { x: COURT / 2, k: 1, tk: 1 }; this.sel = 0; this.ui = [];
      this.toMenu();
    },
    stop() { if (this.keys) this.keys.clear(); noFingers(); },
    cancel() { noFingers(); }, // Paused, or the phone took the fingers away: a thumb that is not there any more must not keep running.
    go(phase) { this.phase = phase; this.wait = 0; this.sel = 0; this.ui = []; if (phase !== 'play') noFingers(); this.downs.clear(); }, // Into a match a thumb that is already down counts.
    toMenu() {
      this.demo = true; this.cup = false; randomCourt(); const a = Math.floor(rnd(N)), b = (a + 1 + Math.floor(rnd(N - 1))) % N;
      this.start(a, b, [1, 1]); this.go('menu'); this.play = 'play'; this.tipOff();
    },
    // cup: you are picking a star for a new knockout cup.
    openPick(cup = false) { this.cup = cup; this.go('pick'); this.who = 0; this.sel = save.me; },
    choose(ci) {
      A.click();
      if (this.cup) { save.me = ci; save.cup = newCup(ci); keep(); this.go('cup'); A.whoosh(); A.cheer(0.5); return; }
      if (this.who === 0) { save.me = ci; this.who = 1; this.sel = save.foe === ci ? (ci + 1) % N : save.foe; keep(); return; }
      save.foe = ci; keep(); this.match();
    },
    // The knockout cup: on with the one you were in, or a new one.
    openCup() { if (save.cup && !save.cup.done) { this.cup = true; this.go('cup'); } else this.openPick(true); },
    match() {
      this.demo = false; randomCourt(); if (Arcade.setScore) Arcade.setScore(0); // Not the points of the match before.
      const c = save.cup;
      if (this.cup) this.start(c.me, cupFoe(c), [null, mixLevel(CLIMB[c.level][round(c)])]);
      else this.start(save.me, save.foe, [null, save.level]);
      this.go('vs'); A.whoosh(); A.cheer(0.6);
    },
    start(a, b, levels) {
      this.p = [makePlayer(0, a, levels[0]), makePlayer(1, b, levels[1])];
      this.ball = { x: COURT / 2, y: 120, vx: 0, vy: 0, rot: 0, vr: 0, owner: null, shot: null, no: null, noT: 0, trail: [], stuck: 0, fire: false, live: true };
      this.score = [0, 0]; this.clock = MATCH; this.golden = false; this.shotClock = SHOT_CLOCK; this.nets = [net(), net()]; this.play = 'tip'; this.wait = 0; this.fx = []; this.texts = [];
      this.last = 0; this.buzzer = false; this.lastTick = 99;
    },
    tipOff() {
      const b = this.ball; Object.assign(b, { x: COURT / 2, y: 250, vx: 0, vy: -560, owner: null, shot: null, no: null, noT: 0.55, live: true, fire: false });
      this.p.forEach((p, i) => Object.assign(p, { x: COURT / 2 + (i ? 100 : -100), y: FLOOR, vx: 0, vy: 0, state: 'free', ground: true, face: i ? -1 : 1 }));
      this.play = 'play';
    },

    /* ---------- One step ---------- */
    update(dt) {
      this.t += dt; readTouch(this);
      for (const p of this.p) if (p.moodT > 0 && (p.moodT -= dt) <= 0) p.mood = 'normal';
      this.shakeP *= Math.exp(-dt * 9); this.flash = Math.max(0, this.flash - dt * 3.2); this.hype = lerp(this.hype, 0.15, 1 - Math.exp(-dt * 0.9));
      if (this.phase === 'vs') { this.wait += dt; if (this.wait > 2.4) { this.go('play'); this.tipOff(); A.whistle(); } return; }
      if (this.phase === 'pick') { for (const p of this.p) { p.t += dt; } return; }
      if (this.phase === 'cup' || this.phase === 'champ') { this.wait += dt; return; }
      if (this.freeze > 0) { this.freeze -= dt; stepFx(this, dt * 0.2); return; }
      if (this.slowT > 0) { this.slowT -= dt; dt *= this.slow; }
      this.camera(dt);
      if (this.phase === 'result') { this.wait += dt; this.p.forEach((p) => { p.inp = NOKEYS(); }); }
      else this.inputs(dt);
      this.rules(dt);
      for (const p of this.p) stepPlayer(this, p, this.p[1 - p.i], dt);
      apart(this, this.p[0], this.p[1]);
      for (const p of this.p) stepPose(this, p, dt);
      stepBall(this, dt);
      this.nets.forEach((n) => { n.vx += (-n.x * 190 - n.vx * 7) * dt; n.x += n.vx * dt; n.vy += (-n.y * 240 - n.vy * 9) * dt; n.y += n.vy * dt; n.rim += (-n.rim) * (1 - Math.exp(-dt * 7)); });
      stepFx(this, dt);
    },
    inputs(dt) {
      for (const p of this.p) { if (p.ai) think(this, p, this.p[1 - p.i], dt); else p.inp = this.human(); }
      if (this.play !== 'play') { // Between baskets nobody can act, the players walk back by themselves.
        for (const p of this.p) { p.inp.act = p.inp.jump = p.inp.sup = false; p.inp.dash = 0; if (this.play === 'reset') this.walkBack(p); }
      }
    },
    // What this player's keys and buttons say.
    human() {
      // downs: pressed since the last step. Even a tap during a freeze, when the game stands still for a moment, counts.
      const k = this.keys, d = this.downs, on = (...c) => c.some((x) => k.has(x) || d.has(x)), inp = NOKEYS();
      inp.l = on('KeyA', 'ArrowLeft'); inp.r = on('KeyD', 'ArrowRight'); inp.jump = on('KeyW', 'KeyS', 'ArrowUp', 'ArrowDown');
      inp.act = on('Space', 'KeyB', 'KeyX', 'KeyL', 'KeyJ', 'Enter'); inp.steal = on('KeyE'); inp.sup = on('KeyZ', 'KeyV', 'KeyK');
      if (on('ShiftLeft', 'ShiftRight', 'KeyC')) inp.dash = 2;
      d.clear(); const me = this.p[0], act = touch.act || tapped.has('act');
      // SHOOT and STEAL are one button. Someone who is tapping STEAL and wins the ball did not ask for a shot: that tap is dropped.
      if (act && !this.actWas) { this.mute = this.ball.owner === me && this.t - me.gotAt < 0.35 && this.t - this.actAt < 0.9; this.actAt = this.t; } this.actWas = act; if (!act) this.mute = false;
      for (const n of ['l', 'r', 'jump', 'act', 'sup']) if (touch[n] || tapped.has(n)) inp[n] = inp[n] || n !== 'act' || !this.mute;
      if (touch.dash || tapped.has('dash')) inp.dash = 2; tapped.clear();
      if (this.tapDash) { inp.dash = this.tapDash; this.tapDash = 0; }
      return inp;
    },
    walkBack(p) {
      const spot = p.i === this.next ? p.own.x - p.own.d * 70 : COURT / 2 - p.own.d * 60, d = spot - p.x;
      p.inp.l = d < -14; p.inp.r = d > 14; p.inp.act = p.inp.jump = false;
      if (Math.abs(d) <= 14) p.face = p.i ? -1 : 1;
    },
    rules(dt) {
      const b = this.ball;
      if (this.play === 'scored') { this.wait += dt; if (this.wait > 1.15) { if (this.over()) return; this.play = 'reset'; this.wait = 0; } return; }
      if (this.play === 'reset') {
        this.wait += dt; const p = this.p[this.next];
        if (!b.owner && (this.wait > 0.35 || Math.abs(b.x - p.x) < 60)) { b.live = true; take(this, p, true); }
        const there = this.p.every((q) => q.state === 'free' && Math.abs(q.x - (q.i === this.next ? q.own.x - q.own.d * 70 : COURT / 2 - q.own.d * 60)) < 18);
        if (b.owner && (there || this.wait > 1.7)) { this.play = 'play'; this.shotClock = SHOT_CLOCK; for (const q of this.p) { q.press = 0; q.was = Object.assign(NOKEYS(), q.inp); } }
        return;
      }
      if (this.phase !== 'play' || this.play !== 'play') { if (this.phase === 'menu') this.clock = MATCH; return; }
      for (const p of this.p) this.charge(p, dt * 1.8);
      if (!this.golden) {
        this.clock = Math.max(0, this.clock - dt);
        const s = Math.ceil(this.clock); if (s <= 5 && s > 0 && s !== this.lastTick) { this.lastTick = s; A.tick(); }
      }
      if (b.owner) {
        this.shotClock -= dt;
        if (this.shotClock <= 0 && b.owner.state === 'free') { A.buzzer(); this.say('SHOT CLOCK!', '#ff6b6b'); this.next = 1 - b.owner.i; drop(this, b.owner, 0, -60); b.live = false; this.play = 'reset'; this.wait = -0.4; return; }
      }
      // Time is up: a shot that is in the air still counts.
      if (this.clock <= 0 && !this.golden) {
        const flying = (b.shot && !b.shot.down) || (b.owner && (b.owner.state === 'dunk' || b.owner.state === 'layup' || (b.owner.state === 'shot' && !b.owner.ground)));
        if (!this.buzzer) { this.buzzer = true; A.buzzer(); if (flying) this.slowdown(0.45, 1.2); }
        if (!flying) this.over();
      }
    },
    // The end of the match, or "next basket wins" when it is a draw. Answers true when the match is over.
    over() {
      if (this.phase !== 'play') return false;
      const [a, b] = this.score, done = (this.clock <= 0 || this.golden) && a !== b;
      if (done) {
        const w = a > b ? 0 : 1; this.winner = w; this.go('result'); this.play = 'done'; this.hype = 1; this.ball.live = true;
        mood(this.p[w], 'happy', 99); mood(this.p[1 - w], 'sad', 99); this.p[w].state = 'party'; this.p[w].t = 0;
        A.win(w === 0); A.cheer(1.2); if (w === 0) { save.wins++; keep(); }
        if (this.cup) cupResult(save.cup, this.score);
        confetti(this, 90, [kitOf(this.p[w].c), this.p[w].c.kit.b, '#ffffff']);
        if (this.onEnd) this.onEnd(this);
        if (Arcade.ended) Arcade.ended(save.cups);
        return true;
      }
      if (this.clock <= 0 && !this.golden) { this.golden = true; this.say('NEXT BASKET WINS', '#ffd23f', 1.6); this.shotClock = SHOT_CLOCK; }
      return false;
    },
    basket(side, b) {
      // side: the hoop the ball went in. Player 1 - side is the one who scores there.
      const w = this.p[1 - side], l = this.p[side], shot = b.shot || {}, pts = shot.by === w.i ? shot.pts || 2 : 2;
      b.live = false; b.shot = null;
      if (this.phase !== 'play' && this.phase !== 'menu') return;
      this.score[w.i] += pts; w.hot = true; this.next = l.i; this.play = 'scored'; this.wait = 0; this.last = w.i; this.hype = 1;
      this.charge(w, 9); this.charge(l, 9); w.stat.pts += pts; if (pts % 3 === 0) w.stat.threes++;
      mood(w, 'happy', 1.6); mood(l, 'sad', 1.2);
      this.text('+' + pts, HOOPS[side].x - HOOPS[side].d * 60, RIM_Y - 40, light(kitOf(w.c), 0.3), 46, 1.1);
      if (shot.fire) { this.shake(9); burst(this, HOOPS[side].x, RIM_Y, 26, ['#ffd23f', '#ff7b1c', '#fff2c2'], 330); }
      A.cheer(pts > 2 ? 1 : 0.75);
      if (Arcade.setScore && !this.demo) Arcade.setScore(this.score[0]);
    },
    // Fills the super: a little all the time, a lot for a steal, a block or a basket. The picture shows each of those jumps.
    charge(p, n) {
      if (this.demo || p.boostT > 0) return; const was = p.power; p.power = clamp(was + n, 0, 100); const got = p.power - was;
      if (n >= 4 && got > 0) { p.gain = (p.gainT < 0.6 ? p.gain : 0) + got; p.gainT = 0; }
      if (was < 100 && p.power >= 100) { if (!p.ai) A.ready(); p.fullT = 0; burst(this, p.x, p.y - 70 * S(p), 18, [SUPERS[p.c.sup].col || '#ff9a2e', '#ffd23f', '#fff'], 330); this.text('SUPER READY', p.x, p.y - 160, '#ffd23f', 20, 1); } else if (!p.ai && Math.floor(p.power / 25) > Math.floor(was / 25)) A.fill(Math.floor(p.power / 25));
    },
    say(text, color = '#fff', hold = 0.9) { this.banner = { text, color, t: 0, hold }; },
    text(text, x, y, color, size = 22, life = 0.8) { if (this.texts.length > 6) this.texts.shift(); this.texts.push({ text, x, y, color, size, life, t: 0 }); },
    shake(p) { this.shakeP = Math.max(this.shakeP, p * TUNE.shake); },
    slowdown(k, t) { this.slow = k; this.slowT = t; },
    camera(dt) {
      // Upright on a phone the picture follows the ball, with some room in front of whoever has it.
      const c = this.cam, b = this.ball, me = this.p[0], half = view.w / view.z / 2;
      let x = COURT / 2;
      if (view.tall) {
        const o = b.owner, room = half - 90; x = o ? o.x + clamp((o.hoop.x - o.x) * 0.5, -room, room) : b.x;
        if (!this.demo && o !== me) x = clamp(lerp(x, me.x, 0.3), me.x - room, me.x + room);
      }
      x = clamp(x, half - 40, COURT + 40 - half); if (half * 2 > COURT + 80) x = COURT / 2;
      c.x = lerp(c.x, x, 1 - Math.exp(-dt * 4.5)); c.k = lerp(c.k, c.tk, 1 - Math.exp(-dt * 9)); c.tk = lerp(c.tk, 1, 1 - Math.exp(-dt * 3));
    },
  };

  /* ---------- Getting and losing the ball ---------- */
  function take(g, p, quiet) {
    const b = g.ball; if (b.shot && !b.shot.down) g.p[b.shot.by].hot = false; b.owner = p; b.shot = null; b.fire = false; b.trail.length = 0; b.stuck = 0; b.vr = 0; b.beam = null;
    if (!quiet && g.last !== p.i + 10) g.shotClock = SHOT_CLOCK;
    p.gotAt = g.t; p.press = 0; const rebound = g.last === 0 && !quiet; g.last = p.i + 10; // press = 0: a try to steal a moment ago is not a shot now. p.drib = 0.5; if (!quiet) A.slap && A.bounce(0.4);
    if (p.ai) { p.ai.plan = null; p.ai.wait = rebound && !g.demo ? p.ai.lv.hold : 0; p.ai.late = false; }
  }
  function drop(g, p, vx, vy) {
    const b = g.ball; if (b.owner !== p) return;
    b.owner = null; b.vx = vx; b.vy = vy; b.no = p; b.noT = 0.45; b.shot = null; b.vr = vx * 0.03;
  }
  function stun(g, p, t, vx) {
    if (g.ball.owner === p) drop(g, p, -vx * 0.4, -220);
    p.state = 'stun'; p.t = 0; p.stunT = t; p.vx = vx; mood(p, 'dizzy', t); A.fall();
  }

  /* ---------- Moving and acting ---------- */
  function stepPlayer(g, p, q, dt) {
    const b = g.ball, inp = p.inp, was = p.was, mine = b.owner === p, live = g.play === 'play';
    const dir = (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
    p.t += dt; p.cStep -= dt; p.cSteal -= dt; p.cJump -= dt; p.slowed -= dt; p.blink -= dt; if (p.blink < -0.12) p.blink = rnd(1.6, 5);
    p.squash += (-p.squash) * (1 - Math.exp(-dt * 12));
    p.greed = Math.max(0, p.greed - dt / 1.5); p.gainT += dt; p.fullT += dt; p.shown = p.boostT > 0 ? p.power : Math.min(p.power, p.shown + (p.power - p.shown) * (1 - Math.exp(-dt * 3)) + dt * 2);
    if (p.boostT > 0) { p.boostT -= dt; p.power = clamp(p.boostT / SUPERS[p.c.sup].time * 100, 0, 100); if (p.boostT <= 0) p.power = 0; }
    p.giant = has(p, 'giant') ? p.boostT : 0; p.grow = lerp(p.grow, p.giant > 0 ? 1.5 : under(p, 'tiny') ? 0.56 : 1, 1 - Math.exp(-dt * (p.giant > 0 ? 9 : 6)));
    p.readyT = live && canSuper(g, p) ? p.readyT + dt : 0;
    if (live) powers(g, p, dt, mine);
    const actDown = inp.act && !was.act, actUp = !inp.act && was.act, jumpDown = inp.jump && !was.jump, supDown = inp.sup && !was.sup;
    // A press a moment too early (still landing, still reaching) is remembered for a tenth of a second.
    if (actDown) p.press = 0.12; else p.press -= dt;
    if (inp.steal && !was.steal) p.grab = 0.12; else p.grab -= dt; // E only ever steals, so it can't turn into a shot by accident.
    if (live && supDown) {
      if (canSuper(g, p)) { superMove(g, p, q); p.was = Object.assign(NOKEYS(), inp); return; }
      if (!p.ai && p.boostT <= 0) g.text(p.power < 100 ? 'SUPER ' + Math.floor(p.power) + '%' : SUPERS[p.c.sup].need === 'ball' ? 'GET THE BALL FIRST' : 'ONLY WITHOUT THE BALL', p.x, p.y - 165 * S(p), '#ffd23f', 18, 0.7);
    }

    const top = p.top * TUNE.run * (p.ai ? lerp(p.ai.lv.speed, 1, clamp(TUNE.cpu - 1, 0, 1)) : 1) * (mine ? 0.93 : 1) * (p.slowed > 0 ? 0.45 : 1) * (g.play === 'reset' ? 1.75 : 1) * (p.c.sig === 'chase' && !mine ? 1.1 : 1)
      * (has(p, 'turbo') ? 1.45 : has(p, 'boots') || has(p, 'ghost') ? 1.15 : 1) * (under(p, 'glaze') ? 0.45 : 1) * (under(p, 'tiny') ? 0.72 : 1);
    p.steppedT += dt;
    if (p.state === 'free') {
      // Running: quick to start, quicker to turn, so the player always does what the thumb says.
      const want = dir * top, turn = Math.sign(want) !== Math.sign(p.vx) && want !== 0 && Math.abs(p.vx) > 60;
      const a = p.ground ? (dir ? (turn ? 3900 : 2300) : 2600) * (g.play === 'reset' ? 1 : GRIP) : 1100;
      if (turn && p.ground && Math.abs(p.vx) > 190 && !p.squeaked) { p.squeaked = true; A.squeak(); dust(g, p.x, FLOOR, 3, -Math.sign(p.vx)); }
      if (!turn) p.squeaked = false;
      p.vx += clamp(want - p.vx, -a * dt, a * dt);
      // With the ball you face where you go. Without it you keep your eyes on the rival.
      if (mine) { if (dir) p.face = dir; } else if (p.ground) { const look = b.owner ? b.owner.x : b.x; if (Math.abs(look - p.x) > 12) p.face = Math.sign(look - p.x); }
      if (live && inp.dash && !was.dash && p.cStep <= 0) dash(g, p, q, Math.abs(inp.dash) === 1 ? inp.dash : dir || p.face);
      else if ((p.press > 0 || (p.grab > 0 && !mine)) && live) {
        if (mine) { if (p.ground) { p.press = 0; shoot(g, p, q); } }
        else if (p.cSteal <= 0) { p.press = p.grab = 0; p.state = 'swipe'; p.t = 0; p.hit = p.got = false; p.cSteal = 0.7; p.rush = p.greed; p.reach = b.owner === q; if (p.reach) p.greed += 1; p.vx += p.face * 150; A.swipe(); }
      } else if (jumpDown && live && p.ground) {
        if (mine) { p.state = 'fake'; p.t = 0; A.squeak(); mood(p, 'focus', 0.4); }
        else if (p.cJump <= 0 && canLeap(g, p, q)) startLeap(g, p);
        else if (p.cJump <= 0) { p.vy = -jumpV(p) * 1.03; p.ground = false; p.state = 'block'; p.t = 0; p.cJump = 0.2; p.squash = -0.5; A.jump(); dust(g, p.x, FLOOR, 3, 0); }
      }
    } else if (p.state === 'dash') {
      if (p.t < 0.15) { p.vx = p.dashDir * 640 * TUNE.dash * (under(p, 'glaze') ? 0.55 : 1); } else { p.vx *= Math.exp(-dt * 9); if (p.t > 0.24) p.state = 'free'; if (mine && p.press > 0 && p.t > 0.17) { p.press = 0; p.vx *= 0.4; shoot(g, p, q); } }
      if (p.ghosts.length === 0 || p.t - p.ghosts[p.ghosts.length - 1].at > 0.035) p.ghosts.push({ x: p.x, y: p.y, at: p.t, a: 0.5, pose: p.pose && { ...p.pose }, face: p.face });
      // Past a rival who reached in or jumped: their ankles are gone.
      if (mine && p.dashDir === -Math.sign(p.hoop.x - p.x)) p.steppedT = 0;
      if (mine && !p.crossed && Math.abs(q.x - p.x) < 60 && (q.state === 'swipe' || q.state === 'block') && !q.giant) {
        p.crossed = true; stun(g, q, 0.95, -p.dashDir * 40); g.text('ANKLES!', q.x, q.y - 150, '#ffd23f', 28); g.shake(4); g.charge(p, 8); A.ooh(); g.hype = 0.7;
      }
    } else if (p.state === 'fake') {
      p.vx *= Math.exp(-dt * 9); if (p.t > 0.3) p.state = 'free';
      if (p.press > 0 && p.t > 0.12) { p.press = 0; shoot(g, p, q); }
    } else if (p.state === 'swipe') {
      p.vx *= Math.exp(-dt * 6);
      if (!p.hit && p.t > 0.05 && p.t < 0.17) reachIn(g, p, q);
      if (p.t > 0.27) {
        p.state = 'free'; if (!p.hit) p.slowed = 0.18;
        // Mashing the button: another try right after a miss, and you end up on the floor.
        if (p.reach && !p.got && p.rush > 0.4) { stun(g, p, 0.8, p.face * 90); g.text('TOO GREEDY!', p.x, p.y - 150, '#ff8f7a', 24); }
      }
    } else if (p.state === 'block') {
      p.vx += clamp(dir * top * 0.75 - p.vx, -900 * dt, 900 * dt);
    } else if (p.state === 'shot') {
      if (b.owner === p && (p.hoop.x - p.x) * p.hoop.d < 66) { p.x = p.hoop.x - p.hoop.d * 66; p.vx = 0; } // A jump shot stops in front of the hoop, not inside it.
      stepShot(g, p, q, dt, actUp, inp.act);
    } else if (p.state === 'dunk' || p.state === 'layup') {
      stepDunk(g, p, q, dt);
    } else if (p.state === 'hang') {
      p.vx = p.vy = 0; if (p.t > 0.38) { p.state = 'free'; p.vy = 40; p.vx = -p.hoop.d * 60; p.ground = false; }
    } else if (p.state === 'stun') {
      p.vx *= Math.exp(-dt * 5); if (p.t > p.stunT) { p.state = 'free'; p.squash = 0.3; }
    } else if (p.state === 'heist') { stepHeist(g, p, q);
    } else if (p.state === 'leap') { stepLeap(g, p, q);
    } else if (p.state === 'party') { p.vx *= Math.exp(-dt * 8); if (p.ground && Math.sin(p.t * 6) > 0.96) { p.vy = -430; p.ground = false; } }

    if (!['dunk', 'layup', 'hang', 'heist', 'leap'].includes(p.state)) {
      if (!p.ground) p.vy += G * dt * (p.vy > 0 ? 1.12 : 1);
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.y >= FLOOR) {
        if (!p.ground) { p.squash = clamp(p.vy / 900, 0.15, 0.8); dust(g, p.x, FLOOR, 3, 0); if (p.state === 'block') p.state = 'free'; if (p.state === 'shot') { if (b.owner === p) release(g, p, q, p.t); p.state = 'free'; } }
        p.y = FLOOR; p.vy = 0; p.ground = true;
      }
    }
    const lo = HOOPS[0].x - 22, hi = HOOPS[1].x + 22;
    if (p.x < lo) { p.x = lo; p.vx = Math.max(0, p.vx); } else if (p.x > hi) { p.x = hi; p.vx = Math.min(0, p.vx); }
    for (const s of p.ghosts) s.a -= dt * 2.4; p.ghosts = p.ghosts.filter((s) => s.a > 0);
    p.was = { l: inp.l, r: inp.r, jump: inp.jump, act: inp.act, steal: inp.steal, dash: inp.dash, sup: inp.sup };
  }
  // The rival got past: they stand between you and your own hoop, with the ball or closer to it. Then BLOCK leaps over them.
  const isPast = (p, q) => (q.x - p.x) * p.own.d > 0;
  function canLeap(g, p, q) {
    const b = g.ball; if (g.play !== 'play' || !p.ground || p.state !== 'free' || b.owner === p || !isPast(p, q) || !q.ground) return false;
    return (b.owner === q ? ['free', 'dash', 'fake', 'swipe'].includes(q.state) : (b.x - q.x) * p.own.d > 0) && Math.abs(q.x - p.x) < 29 * (S(p) + S(q)) + 80;
  }
  function startLeap(g, p) {
    p.state = 'leap'; p.t = 0; p.from = { x: p.x, y: p.y }; p.time = G < 1800 ? 0.6 : 0.5; p.ground = false; p.vy = 0; p.face = p.own.d; p.ghosts.length = 0; p.squash = -0.6;
    A.jump(); A.whoosh(1); dust(g, p.x, FLOOR, 8, -p.face); g.text('UP AND OVER!', p.x + p.own.d * 40, p.y - 236, '#ffd23f', 22); if (!p.ai && !g.demo && save.leaps < 6) { save.leaps++; keep(); }
  }
  // A somersault that lands in front of the rival, however fast they run.
  function stepLeap(g, p, q) {
    const k = clamp(p.t / p.time, 0, 1), side = p.own.d, high = clamp(118 * S(q) + 24, 120, 235), to = clamp(q.x + side * (29 * (S(p) + S(q)) + 40), HOOPS[0].x - 22, HOOPS[1].x + 22);
    p.x = lerp(p.from.x, to, k); p.y = FLOOR - high * 4 * k * (1 - k);
    if (!p.ghosts.length || p.t - p.ghosts[p.ghosts.length - 1].at > 0.05) p.ghosts.push({ x: p.x, y: p.y, at: p.t, a: 0.4, pose: { ...p.pose }, face: p.face, flip: k * TAU });
    // They shoot while you are up there: put your hands up.
    if (k > 0.35 && g.ball.owner === q && q.state === 'shot') { p.state = 'block'; p.vy = -high * 4 * (1 - 2 * k) / p.time; p.vx = side * 90; p.face = -side; return; }
    if (k < 1) return;
    p.state = 'free'; p.ground = true; p.y = FLOOR; p.vx = q.vx * 0.6; p.vy = 0; p.face = Math.sign(q.x - p.x) || -side; p.squash = 0.6; p.cJump = 0.45; dust(g, p.x, FLOOR, 8, side); A.squeak();
  }
  function dash(g, p, q, dir) {
    p.state = 'dash'; p.t = 0; p.dashDir = dir; p.cStep = has(p, 'turbo') ? 0.26 : p.c.sig === 'turbo' ? 0.45 : 0.8; p.crossed = false; p.ghosts.length = 0; if (g.ball.owner === p) p.face = dir;
    A.whoosh(0.8); A.squeak(); dust(g, p.x, FLOOR, 6, -dir);
  }
  // The two players can't stand in the same place. A dash shoves a rival who is standing in the way.
  function apart(g, a, b) {
    if (['dunk', 'layup', 'hang', 'heist', 'leap', 'stun'].includes(a.state) || ['dunk', 'layup', 'hang', 'heist', 'leap', 'stun'].includes(b.state)) return;
    if (Math.abs(a.y - b.y) > 70 || has(a, 'ghost') || has(b, 'ghost')) return;
    if ([[a, b], [b, a]].some(([p, q]) => p.state === 'dash' && g.ball.owner === p && ['swipe', 'block'].includes(q.state))) return; // A dash slips past a rival who is reaching or in the air.
    const gap = 29 * (S(a) + S(b)), d = b.x - a.x, over = gap - Math.abs(d); if (over <= 0) return;
    const push = (p) => p.size * p.grow * (p.c.sig === 'train' && g.ball.owner === p ? 2 : 1);
    const dir = d === 0 ? (a.i ? -1 : 1) : Math.sign(d), wa = push(b), wb = push(a), sum = wa + wb;
    a.x -= dir * over * wa / sum; b.x += dir * over * wb / sum;
    const rel = (a.vx - b.vx) * dir;
    if (rel > 0) {
      // From behind a dash holds the rival up. A shove would only help them on their way to your hoop.
      for (const [p, q] of [[a, b], [b, a]]) if (p.state === 'dash' && !has(p, 'turbo') && g.ball.owner === q && isPast(p, q) && Math.sign(q.x - p.x) === p.dashDir) { q.vx *= 0.55; p.vx = q.vx; p.t = Math.max(p.t, 0.15); A.slap(); return; }
      for (const [p, q] of [[a, b], [b, a]]) if (p.state === 'dash' && Math.sign(q.x - p.x) === p.dashDir) {
        if (has(p, 'turbo')) { stun(g, q, 0.6, p.dashDir * 260); g.text('ZAP!', q.x, q.y - 150, '#ffe14d', 28); spark(g, q.x, q.y - 60, 12, '#ffe14d'); g.shake(6); A.slap(); return; }
        q.vx = p.dashDir * (p.c.sig === 'train' ? 470 : 330) / S(q); p.t = Math.max(p.t, 0.15); p.vx = p.dashDir * 190; A.slap(); return; }
      const m = (a.vx * wb + b.vx * wa) / sum; a.vx = lerp(a.vx, m, 0.8); b.vx = lerp(b.vx, m, 0.8);
    }
  }
  function reachIn(g, p, q) {
    const b = g.ball, d = (q.x - p.x) * p.face;
    if (b.owner !== q || d < -12 || d > 84 * S(p) || Math.abs(q.y - p.y) > 46) return;
    if (['dash', 'dunk', 'hang', 'heist'].includes(q.state) || (q.state === 'shot' && q.t > 0.12)) return;
    p.hit = true; if (has(q, 'ghost')) return;
    const safe = 1.25 - (q.c.st[0] + q.c.st[2]) * 0.03; // Quick hands: shooters and fast players are harder to steal from.
    // The first try after a pause is the best one. Right after another try there is next to no chance.
    const calm = p.rush < 0.05 && !p.ai ? 1.15 : clamp(1 - p.rush * 1.4, 0, 1);
    if (frozen(q) || Math.random() < p.thief * calm * safe * (q.c.sig === 'slip' ? 0.62 : 1) * TUNE.steal * (q.state === 'fake' ? 1.3 : 1) * (p.giant > 0 ? 1.4 : 1) * (q.ai && !p.ai ? q.ai.lv.loose : 1)) {
      p.got = true; p.greed = 0; drop(g, q, -p.face * rnd(150, 260), -rnd(200, 300)); g.freeze = 0.05; A.slap(); mood(q, 'shock', 0.8); mood(p, 'happy', 0.8);
      p.stat.steals++; g.charge(p, 12); g.text('STEAL!', p.x, p.y - 150, '#7dffb0', 26); spark(g, b.x, b.y, 8, '#fff'); q.slowed = 0.35;
      if (q.state === 'fake' || q.state === 'shot') q.state = 'free';
    } else { p.slowed = 0.42; A.slap(); }
  }

  /* ---------- Shooting ---------- */
  function shoot(g, p, q) {
    const far = toHoop(p), side = (p.hoop.x - p.x) * p.hoop.d, toward = p.vx * p.hoop.d; // side > 0: in front of the hoop.
    // Standing in front of the computer stops its dunk: it has to shoot over you or get round you first.
    const wall = p.ai && !g.demo && q.ground && !['stun', 'hang', 'leap'].includes(q.state) && (q.x - p.x) * p.hoop.d > 0 && Math.abs(q.x - p.x) < 135;
    if (!wall && far < dunkOf(p) && (toward > 40 || far < 74 || has(p, 'boots'))) { startDunk(g, p, 'dunk'); return; }
    if (far < 88 && (side > 0 || far < 30)) { startDunk(g, p, 'layup'); return; }
    p.state = 'shot'; p.t = 0; p.face = Math.sign(p.hoop.x - p.x) || p.face; p.held = true; p.tap = null; p.vx *= 0.55; p.jumped = false; p.let = false; mood(p, 'focus', 0.8);
    if (signature(p) && !g.demo) g.text(SIGS[p.c.sig].name, p.x, p.y - 190 * S(p), '#ffd23f', 18, 0.7);
  }
  // How big the green is right now (seconds either side of the top of the jump). Far away and with a hand in the face it shrinks.
  function green(p, q) {
    if (has(p, 'ice')) return 9; // Every moment is the right one.
    const far = toHoop(p); let w = p.window * TUNE.green * (p.c.sig === 'deep' ? 1.05 : clamp(1.36 - far / 900, 0.42, 1.15));
    if (p.c.sig !== 'tough' && guarded(p, q)) w *= 0.62;
    return w * (signature(p) ? 1.55 : 1);
  }
  // Is this star's signature move on right now? (Only the ones that make the green bigger.)
  function signature(p) {
    const k = p.c.sig, far = toHoop(p);
    return k === 'step' ? p.steppedT < 0.75 : k === 'mid' ? far > 95 && far <= THREE : k === 'hot' ? p.hot : k === 'clutch' ? !game.demo && (game.golden || game.clock < 15) : false;
  }
  const guarded = (p, q) => q.state !== 'stun' && !has(p, 'ghost') && Math.abs(q.x - p.x) < 96 * S(q) && (q.x - p.x) * (p.hoop.x - p.x) > 0 && (q.state === 'block' || q.giant > 0 || Math.abs(q.x - p.x) < 62 * S(q));
  function stepShot(g, p, q, dt, up, held) {
    const b = g.ball, best = apex(p);
    if (!p.jumped && p.t >= 0.07) { p.jumped = true; p.ground = false; p.vy = -jumpV(p); p.squash = -0.5; A.jump(); dust(g, p.x, FLOOR, 4, 0); }
    if (b.owner !== p) return;
    if (up && p.held) {
      p.held = false;
      // A quick tap: the shot goes off by itself near the top, a bit too early or too late.
      if (p.t < 0.17) p.tap = best + bell() * 0.12; else { release(g, p, q, p.t); return; }
    }
    if (p.tap !== null && p.t >= p.tap) { release(g, p, q, p.t); return; }
    if (p.t > best + 0.2) release(g, p, q, p.t);
  }
  function release(g, p, q, t) {
    const b = g.ball, w = green(p, q), off = t - apex(p), e = Math.abs(off) / w, h = p.hoop, far = toHoop(p), perfect = e <= 1;
    let miss = 0;
    if (!perfect) miss = Math.sign(off) * Math.min(78, 10 + (e - 1) * 13 + (p.c.sig !== 'tough' && guarded(p, q) ? 5 : 0)) * (p.c.sig === 'touch' ? 0.62 : 1) + rnd(-3, 3);
    if (!perfect) p.steppedT = 9;
    b.owner = null; b.x = p.x + p.face * 12 * S(p); b.y = p.y - HAND * S(p); b.no = p; b.noT = 0.5; b.trail.length = 0;
    launch(b, h.x + miss * h.d, RIM_Y);
    b.shot = { by: p.i, pts: worth(p, far > THREE ? 3 : 2), t: 0, clean: true, down: false, perfect }; b.fire = false; b.vr = -p.face * 9;
    p.let = true; g.last = 0; A.hiss(0.1, 0.05, 1400, 1, 'bandpass', 2600); // last = 0: whoever gets the rebound has a full shot clock.
    if (!g.demo) g.text(perfect ? 'PERFECT' : off < 0 ? (e < 2 ? 'BIT EARLY' : 'EARLY') : (e < 2 ? 'BIT LATE' : 'LATE'), p.x, p.y - 172 * S(p), perfect ? '#5dff8f' : e < 2 ? '#ffd23f' : '#ff7a6b', perfect ? 26 : 19);
    if (perfect) { p.stat.green++; g.charge(p, 4); spark(g, b.x, b.y, 10, '#5dff8f'); }
  }
  // Sends the ball off so that it comes down exactly at (x, y).
  function launch(b, x, y, high = 0) {
    const g0 = BALL_G * TUNE.float, dx = x - b.x, T = (0.6 + Math.abs(dx) * 0.00078 + high) / Math.sqrt(TUNE.float * BALL_G / 1150);
    b.vx = dx / T; b.vy = (y - b.y) / T - g0 * T / 2;
  }

  /* ---------- Dunks and layups ---------- */
  function startDunk(g, p, kind) {
    p.state = kind; p.t = 0; p.from = { x: p.x, y: p.y }; p.face = Math.sign(p.hoop.x - p.x) || p.hoop.d; p.ground = false; p.squash = -0.6;
    const far = toHoop(p), top = RIM_Y + HAND * S(p); // Feet when the ball is right above the rim.
    p.to = kind === 'dunk' ? { x: p.hoop.x - p.hoop.d * 42 * S(p), y: Math.min(FLOOR - 40, top - 16) } : { x: p.hoop.x - p.hoop.d * 60, y: Math.min(FLOOR - 70, top + 4) };
    p.time = (kind === 'dunk' ? 0.3 : 0.26) + far * (has(p, 'boots') ? 0.0008 : 0.0011) + (p.ai && !g.demo ? p.ai.lv.tell : 0); p.fly = false; p.challenged = false; mood(p, 'focus', 1); A.jump(); A.whoosh(0.6); dust(g, p.x, FLOOR, 6, -p.face);
  }
  function stepDunk(g, p, q, dt) {
    const b = g.ball, k = clamp(p.t / p.time, 0, 1), dunk = p.state === 'dunk';
    if (b.owner !== p) { p.state = 'free'; p.fly = false; p.ground = false; p.vy = 0; p.vx = p.face * 60; return; } // Someone took the ball on the way up: no basket.
    const e = 1 - (1 - k) * (1 - k) * 0.9 - (1 - k) * 0.1;
    p.x = lerp(p.from.x, p.to.x, k); p.y = lerp(p.from.y, p.to.y, e) - Math.sin(k * Math.PI) * (dunk ? 16 : 6);
    if (p.fly) { p.ghosts.push({ x: p.x, y: p.y, at: p.t, a: 0.45, pose: { ...p.pose }, face: p.face }); if (p.ghosts.length > 9) p.ghosts.shift(); flame(g, p.x, p.y - 50, 2); }
    // A rival in the air with a hand on the ball: a block, or a poster.
    if (b.owner === p && !p.challenged && !has(p, 'ghost') && k > 0.25 && q.state === 'block' && (handNear(q, b, 26) || (!q.ai && q.y < FLOOR - 26 && Math.abs(q.x - p.x) < 66 * S(q)))) {
      p.challenged = true;
      // A person who jumps in time nearly always gets it. Between two computers the better star does.
      const chance = p.fly ? 0 : q.ai ? clamp(0.6 + (q.c.st[3] - p.c.st[1]) * 0.05 + (dunk ? 0 : 0.2) + (q.giant > 0 ? 0.4 : 0), 0.15, 0.95) : clamp(0.93 + (q.c.st[3] - p.c.st[1]) * 0.015, 0.84, 0.98);
      if (Math.random() < chance * (has(p, 'boots') ? 0.15 : 1)) { blocked(g, q, p); p.state = 'free'; p.vy = 0; p.vx = -p.face * 90; return; }
      stun(g, q, q.ai ? 1.1 : 0.6, p.face * 160); q.ground = false; q.vy = -120; g.text('POSTER!', q.x, q.y - 130, '#ff7a3c', 30); g.charge(p, 8);
    }
    if (p.fly && k > 0.2 && Math.abs(q.x - p.x) < 58 && Math.abs(q.y - p.y) < 90 && q.state !== 'stun') { stun(g, q, 1.1, p.face * 260); g.shake(5); A.slap(); }
    if (k < 1) return;
    if (dunk && shut(g, p.hoop)) {
      if (p.fly) lidOff(g, p.hoop);
      else { b.owner = null; b.x = p.hoop.x; b.y = RIM_Y - 28; b.vx = -p.hoop.d * rnd(150, 300); b.vy = -rnd(300, 420); b.no = p; b.noT = 0.5; b.shot = null; g.last = 0; p.state = 'free'; p.vx = -p.hoop.d * 80; p.vy = 0; mood(p, 'shock', 1); clang(g, p.hoop); return; }
    }
    if (dunk) {
      const n = p.hoop.d > 0 ? 1 : 0;
      b.owner = null; b.x = p.hoop.x; b.y = RIM_Y - 9; b.vx = 0; b.vy = 640; b.no = p; b.noT = 0.6; b.shot = { by: p.i, pts: p.fly ? 3 : worth(p, 2), t: 0, clean: true, down: false, dunk: true, fire: p.fly };
      p.state = 'hang'; p.t = 0; p.stat.dunks++; g.freeze = p.fly ? 0.12 : 0.075; g.shake(p.fly ? 17 : 11); g.flash = p.fly ? 0.8 : 0.45; g.cam.tk = p.fly ? 1.16 : 1.09; g.nets[n].rim = 1; g.nets[n].vy = 260;
      A.slam(); burst(g, p.hoop.x, RIM_Y, p.fly ? 30 : 16, [p.c.kit.a, p.c.kit.b, '#fff'], 300);
      g.say(p.fly ? 'SKY DUNK!' : pick(['SLAM!', 'BOOM!', 'THROW IT DOWN!', 'RIM ROCKER!']), light(kitOf(p.c), 0.3), 0.6);
    } else {
      b.owner = null; b.x = p.x + p.face * 14; b.y = p.y - HAND * S(p); b.no = p; b.noT = 0.5; b.trail.length = 0;
      launch(b, p.hoop.x + rnd(-13, 13) * (guarded(p, q) ? 1.9 : 1), RIM_Y, -0.02); b.shot = { by: p.i, pts: worth(p, 2), t: 0, clean: true, down: false }; g.last = 0; p.state = 'free'; p.vx = p.face * 60; p.vy = -60;
    }
  }
  // Is a jumping player's hand on the ball? The hands of a blocker are up and a little in front.
  function handNear(q, b, extra = 16) {
    const s = S(q), long = q.c.sig === 'long' ? 14 : 0, hx = q.x + q.face * 20 * s, hy = q.y - 134 * s; extra += long;
    return Math.hypot(b.x - hx, (b.y - hy) * 0.85) < 15 * s + BALL_R + extra;
  }
  function blocked(g, q, p) {
    const b = g.ball, dir = Math.sign(p.hoop.x - p.x) * -1 || q.face;
    b.owner = null; b.shot = null; b.fire = false; b.vx = dir * rnd(230, 420); b.vy = -rnd(60, 200); b.no = p; b.noT = 0.35; b.vr = 12;
    q.stat.blocks++; g.charge(q, 16); g.freeze = 0.075; g.shake(7); g.hype = 0.9; A.slap(); A.ooh(); mood(p, 'shock', 0.9); mood(q, 'happy', 1);
    g.texts.length = 0; g.text('BLOCKED!', q.x, q.y - 170, '#6fd0ff', 30); burst(g, b.x, b.y, 12, ['#6fd0ff', '#fff'], 260);
  }

  /* ---------- Supers ---------- */
  function canSuper(g, p) {
    const need = SUPERS[p.c.sup].need, b = g.ball;
    return p.power >= 100 && p.boostT <= 0 && b.live && !b.beam && !['stun', 'dunk', 'layup', 'hang', 'heist', 'leap'].includes(p.state) && (need === 'ball' ? b.owner === p : need === 'steal' ? b.owner !== p && !(b.shot && b.shot.fire) : true);
  }
  function superMove(g, p, q) {
    const b = g.ball, kind = p.c.sup, side = Math.sign(q.x - p.x) || p.face; p.power = 0; p.readyT = 0; p.used++;
    if (SUPERS[kind].time) { p.boostT = SUPERS[kind].time; p.power = 100; }
    if (kind === 'giant') { if (p.state !== 'shot') p.state = 'free'; g.shake(8); A.grow(); }
    else if (kind === 'heist') {
      if (b.owner !== q) { b.owner = null; b.shot = null; b.beam = p; b.beamT = 0; } else if (['dunk', 'layup', 'hang'].includes(q.state)) q.state = 'free'; // Nobody holds it: it comes flying into your pocket.
      if (b.owner === q) { p.state = 'heist'; p.t = 0; p.from = { x: p.x, y: p.y }; p.face = side; } A.whoosh(1.4);
    } else if (kind === 'fly') { startDunk(g, p, 'dunk'); p.fly = true; p.time = 0.5 + toHoop(p) * 0.0006; A.fire(); }
    else if (kind === 'rain') {
      p.state = 'shot'; p.t = 0.07; p.jumped = true; p.held = false; p.tap = 9; p.let = true; p.ground = false; p.vy = -jumpV(p) * 0.9; p.face = Math.sign(p.hoop.x - p.x); p.vx = 0;
      b.owner = null; b.x = p.x + p.face * 12; b.y = p.y - HAND * S(p); launch(b, p.hoop.x, RIM_Y, 0.26); b.no = p; b.noT = 1; b.vr = -14 * p.face; b.fire = true;
      b.shot = { by: p.i, pts: 3, t: 0, clean: true, down: false, perfect: true, fire: true }; A.fire();
      if (Math.abs(q.x - p.x) < 80 && q.state !== 'stun') stun(g, q, 0.9, side * 280);
    } else if (kind === 'quake') {
      const had = b.owner === q; stun(g, q, 1.15, side * 50); if (had) { b.vx = -side * 150; b.vy = -440; } if (!q.ground) q.vy = Math.max(q.vy, 200);
      p.squash = 0.9; g.shake(18); A.slam(); for (const n of g.nets) n.rim = 1; for (let x = 60; x < COURT; x += 60) dust(g, x, FLOOR, 3, 0);
    } else if (kind === 'flag') { q.state = 'stun'; q.t = 0; q.stunT = SUPERS.flag.time; q.vx = 0; q.vy = Math.max(0, q.vy); mood(q, 'shock', SUPERS.flag.time); A.whistle(); }
    else if (kind === 'beam') { if (b.owner === q && ['dunk', 'layup', 'shot'].includes(q.state)) q.state = 'free'; b.owner = null; b.shot = null; b.fire = false; b.beam = p; b.beamT = 0; mood(q, 'shock', 1); q.slowed = 1; A.grow(); }
    else if (kind === 'lid') { clang(g, p.own, true); A.whoosh(1); }
    else { A.fire(); if (kind === 'glaze' || kind === 'tiny' || kind === 'hot') { mood(q, 'shock', 1); burst(g, q.x, q.y - 60, 16, [SUPERS[kind].col, '#fff'], 220); } }
    g.say(SUPERS[kind].name + '!', '#ffd23f', 0.6); g.flash = 0.6; g.slowdown(0.35, 0.35); g.hype = 0.9; g.cam.tk = 1.07; if (kind !== 'fly') mood(p, 'happy', 1);
    burst(g, p.x, p.y - 60, 22, [kitOf(p.c), '#ffd23f', '#fff'], 300);
  }
  // What the powers that last do while they are on.
  function powers(g, p, dt, mine) {
    if ((has(p, 'boots') || has(p, 'turbo')) && Math.random() < dt * 40) flame(g, p.x - p.face * 8, p.y - 4, 1);
    if (has(p, 'turbo') && Math.abs(p.vx) > 120 && (!p.ghosts.length || g.t - p.ghosts[p.ghosts.length - 1].g > 0.045)) p.ghosts.push({ x: p.x, y: p.y, at: p.t, g: g.t, a: 0.4, pose: { ...p.pose }, face: p.face });
    if (mine && under(p, 'hot') && Math.random() < dt * 45) flame(g, g.ball.x, g.ball.y, 1);
    // HOT POTATO: half a second is all the rival can hold it.
    p.scald = mine && under(p, 'hot') && !['dunk', 'layup', 'hang'].includes(p.state) ? p.scald + dt : 0;
    if (p.scald > 0.5) { p.scald = 0; if (p.state === 'shot') p.state = 'free'; drop(g, p, (Math.sign(g.p[1 - p.i].x - p.x) || 1) * rnd(90, 190), -rnd(330, 430)); p.slowed = 0.4; mood(p, 'shock', 0.8); g.text('HOT! HOT!', p.x, p.y - 160 * S(p), '#ff7a3c', 26); burst(g, g.ball.x, g.ball.y, 10, ['#ffd23f', '#ff5a3c'], 200); A.slap(); }
  }
  // LID ON: is this hoop closed?
  const shut = (g, h) => has(g.p[HOOPS.indexOf(h)], 'lid');
  function clang(g, h, quiet) { const n = g.nets[HOOPS.indexOf(h)]; n.rim = 1; A.rim(1.4); A.board(1); if (!quiet) { g.shake(4); g.text('CLANG!', h.x - h.d * 50, RIM_Y - 60, '#c9d3e6', 28); } }
  function lidOff(g, h) { g.p[HOOPS.indexOf(h)].boostT = 0; g.p[HOOPS.indexOf(h)].power = 0; g.text('LID BLOWN OFF!', h.x - h.d * 70, RIM_Y - 80, '#ff8a2e', 26); burst(g, h.x, RIM_Y - 10, 18, ['#c9d3e6', '#ff8a2e', '#fff'], 320); A.rim(1.5); }
  function stepHeist(g, p, q) {
    const k = clamp(p.t / 0.22, 0, 1), side = Math.sign(p.from.x - q.x) || 1;
    p.x = lerp(p.from.x, q.x - side * 34, ease(k)); p.y = lerp(p.from.y, FLOOR, k); p.vx = p.vy = 0;
    p.ghosts.push({ x: p.x, y: p.y, at: p.t, a: 0.5, pose: { ...p.pose }, face: p.face }); if (p.ghosts.length > 10) p.ghosts.shift();
    if (k < 1) return;
    p.state = 'free'; p.ground = true; if (g.ball.owner === q) { g.ball.owner = null; stun(g, q, 0.5, side * 60); take(g, p); p.stat.steals++; } p.face = -side; g.shake(6); A.slap(); g.freeze = 0.06;
  }

  /* ---------- The ball ---------- */
  function stepBall(g, dt) {
    const b = g.ball; b.noT -= dt; if (b.noT <= 0) b.no = null;
    if (b.owner) { const h = b.owner.ballAt || { x: b.owner.x, y: b.owner.y - 40 }; b.px = b.x; b.vx = (h.x - b.x) / Math.max(dt, 1e-4); b.x = h.x; b.y = h.y; b.rot += b.owner.vx * dt * 0.03; b.trail.length = 0; return; }
    if (b.beam) { // On its way through the air to whoever switched the beam on.
      const p = b.beam, x = p.x + p.face * 14, y = p.y - 70 * S(p), d = Math.hypot(x - b.x, y - b.y), step = 1050 * dt; b.beamT += dt; b.rot += dt * 14; b.trail.length = 0;
      if (p.state === 'stun' || b.beamT > 1.4) { b.beam = null; b.vx = b.vy = 0; } else if (d <= step + 16) { if (['swipe', 'block'].includes(p.state)) p.state = 'free'; take(g, p); A.slap(); } else { b.x += (x - b.x) / d * step; b.y += (y - b.y) / d * step; b.vx = b.vy = 0; } return;
    }
    const n = Math.max(1, Math.ceil(dt / 0.0042)), h = dt / n;
    for (let i = 0; i < n && !b.owner; i++) moveBall(g, b, h);
    b.rot += b.vr * dt;
    if (b.shot) b.shot.t += dt;
    if (b.shot || b.fire) { b.trail.push({ x: b.x, y: b.y }); if (b.trail.length > 16) b.trail.shift(); } else if (b.trail.length) b.trail.shift();
    if (b.fire) flame(g, b.x, b.y, 2);
    if (!b.live) return;
    // Blocks: a hand on a shot that is still on its way up.
    if (b.shot && b.shot.clean && !b.shot.fire && !b.shot.dunk && b.shot.t < 0.32 && !has(g.p[b.shot.by], 'ghost') && !has(g.p[b.shot.by], 'ice')) for (const q of g.p) if (q.i !== b.shot.by && (q.state === 'block' || (q.giant > 0 && q.state === 'free')) && handNear(q, b, g.p[b.shot.by].c.sig === 'over' ? 6 : 16)) { blocked(g, q, g.p[b.shot.by]); return; }
    // Picking it up, from the floor or out of the air: a shot can't be caught until it has touched something.
    if (b.shot && b.shot.clean) return;
    let who = null, near = 1e9;
    for (const p of g.p) {
      if (b.no === p || ['stun', 'dunk', 'layup', 'hang', 'heist', 'leap'].includes(p.state) || g.play !== 'play') continue;
      const s = S(p) * (p.c.sig === 'board' ? 1.2 : 1), d = Math.min(Math.hypot(b.x - p.x, Math.max(0, p.y - 82 * s - b.y, b.y - p.y)) / (42 * s), Math.hypot(b.x - p.x - p.face * 8, b.y - (p.y - 122 * s)) / ((p.ground ? 24 : 36) * s));
      if (d < 1 && d < near) { near = d; who = p; }
    }
    if (who) { take(g, who); if (who.state === 'swipe' || who.state === 'block' || who.state === 'shot') who.state = 'free'; }
  }
  function moveBall(g, b, dt) {
    const y0 = b.y; b.vy += BALL_G * TUNE.float * dt; b.x += b.vx * dt; b.y += b.vy * dt;
    for (let i = 0; i < 2; i++) {
      const h = HOOPS[i], n = g.nets[i];
      if (Math.abs(b.x - h.x) < 90 && b.y > RIM_Y - 130 && b.y < RIM_Y + 110) {
        // A lid on the hoop: everything bounces off, only fire goes through it.
        if (shut(g, h) && b.vy > 0 && y0 < RIM_Y - 24 && b.y >= RIM_Y - 24 && Math.abs(b.x - h.x) < RIM_R + 9) {
          if (b.fire) lidOff(g, h); else { b.y = RIM_Y - 24.5; b.vy = -clamp(b.vy * 0.6, 170, 420); b.vx = b.vx * 0.4 - h.d * rnd(70, 230); if (b.shot) b.shot.clean = false; clang(g, h); continue; }
        }
        // Through the hoop?
        if (b.live && y0 < RIM_Y && b.y >= RIM_Y && b.vy > 0 && Math.abs(b.x - h.x) < RIM_R - 3) {
          const s = b.shot; if (s) s.down = true;
          A.swish(); n.vy = 200 + Math.min(200, b.vy * 0.3); n.vx = b.vx * 0.35; const hot = b.fire; g.basket(i, b); b.fire = false; if (hot) g.flash = 0.6; b.vx *= 0.22; b.vy = Math.max(150, b.vy * 0.42); b.inNet = 0.16; b.vr *= 0.3;
          if (s && s.clean && !s.dunk) { spark(g, h.x, RIM_Y + 20, 8, '#fff'); }
        }
        if (b.inNet > 0) { b.inNet -= dt; b.x = lerp(b.x, h.x, 0.02); continue; }
        if (b.fire && b.shot && b.shot.clean) continue; // FIRE RAIN never misses: nothing gets in its way.
        // From below it bounces back down off the rim and the net.
        if (y0 > RIM_Y && b.y <= RIM_Y && b.vy < 0 && Math.abs(b.x - h.x) < RIM_R - 3) { b.y = RIM_Y + 1; b.vy *= -0.4; b.vx -= h.d * 60; touchRim(g, b, 0.4, n); continue; }
        // The two ends of the rim, then the backboard.
        for (const e of [-1, 1]) {
          const rx = h.x + e * RIM_R, dx = b.x - rx, dy = b.y - RIM_Y, d = Math.hypot(dx, dy), r = BALL_R + 2.5;
          if (d < r && d > 0.01) {
            const nx = dx / d, ny = dy / d, v = b.vx * nx + b.vy * ny; b.x = rx + nx * r; b.y = RIM_Y + ny * r;
            if (v < 0) { b.vx -= 1.56 * v * nx; b.vy -= 1.56 * v * ny; b.vr = -b.vr * 0.4 + b.vx * 0.04; touchRim(g, b, Math.min(1, -v / 420), n); }
          }
        }
        const x0 = h.x + h.d * 29, x1 = x0 + h.d * 9, lo = Math.min(x0, x1), hi = Math.max(x0, x1), cx = clamp(b.x, lo, hi), cy = clamp(b.y, RIM_Y - 108, RIM_Y + 18), dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy);
        if (d < BALL_R && d > 0.001) {
          const nx = dx / d, ny = dy / d, v = b.vx * nx + b.vy * ny; b.x = cx + nx * BALL_R; b.y = cy + ny * BALL_R;
          if (v < 0) { b.vx -= 1.62 * v * nx; b.vy -= 1.62 * v * ny; if (b.shot) b.shot.clean = false; if (v < -40) A.board(Math.min(1, -v / 420)); n.vx -= h.d * 20; }
        }
      }
    }
    if (b.y > FLOOR - BALL_R) {
      b.y = FLOOR - BALL_R; if (b.vy > 70) { A.bounce(Math.min(1, b.vy / 520)); if (b.vy > 330) dust(g, b.x, FLOOR, 2, 0); }
      b.vy = b.vy > 45 ? -b.vy * BOUNCE : 0; b.vx *= b.vy ? 0.88 : Math.exp(-dt * 2.2); b.vr = b.vx * 0.07; if (b.shot && !b.shot.down) g.p[b.shot.by].hot = false; b.shot = null; b.fire = false;
    }
    const wall = HOOPS[0].x - 58; if (b.x < wall) { b.x = wall; b.vx = Math.abs(b.vx) * 0.6; } else if (b.x > COURT - wall) { b.x = COURT - wall; b.vx = -Math.abs(b.vx) * 0.6; }
    // Resting on the rim or the board: give it a push.
    if (b.y < FLOOR - 100 && Math.abs(b.vx) + Math.abs(b.vy) < 60) { b.stuck += dt; if (b.stuck > 0.4) { b.stuck = 0; b.vx = b.x < COURT / 2 ? 90 : -90; b.vy = -160; } } else b.stuck = 0;
  }
  function touchRim(g, b, v, n) {
    if (b.shot) b.shot.clean = false;
    if (v > 0.06) { A.rim(v); n.rim = Math.max(n.rim, v * 0.35); n.vx += b.vx * 0.05; }
    if (v > 0.5) g.hype = Math.max(g.hype, 0.4);
  }

  /* ---------- The computer player ---------- */
  // How much the computer wants to use its super right now, in times a second.
  function urge(g, p, q, gap) {
    const kind = p.c.sup, b = g.ball, mine = b.owner === p, theirs = b.owner === q, close = theirs && toHoop(q) < THREE + 40;
    if (p.state === 'shot') return 0;
    if (['rain', 'fly', 'heist'].includes(kind)) return kind === 'heist' && !theirs ? 0.4 : 1.6;
    if (['boots', 'ice', 'double', 'ghost'].includes(kind)) return mine && g.shotClock > 3 ? 2.4 : 0;
    if (kind === 'turbo') return mine ? 1.8 : 0.5;
    if (kind === 'giant') return mine || theirs ? 0.9 : 0;
    if (kind === 'lid') return q.state === 'shot' || (b.shot && b.shot.by === q.i && b.shot.clean) ? 5 : close ? 0.9 : 0;
    if (kind === 'beam') return b.shot && b.shot.clean ? (b.shot.by === q.i ? 3 : 0) : 1;
    if (kind === 'hot') return theirs ? 1.2 : 0.3;
    return mine ? (gap < 150 ? 1.6 : 0.4) : close ? 1.4 : 0.3; // glaze, quake, tiny, flag
  }
  function think(g, p, q, dt) {
    const a = p.ai, lv = a.lv, b = g.ball, inp = NOKEYS(), hard = clamp(TUNE.cpu, 0.4, 2);
    a.t += dt; a.steal -= dt; a.wait -= dt;
    const move = (x, slack = 10) => { const d = x - p.x; if (d > slack) inp.r = true; else if (d < -slack) inp.l = true; return Math.abs(d); };
    const gap = Math.abs(q.x - p.x), h = p.hoop;
    if (g.play !== 'play') { p.inp = inp; return; }
    if (canSuper(g, p) && Math.random() < dt * urge(g, p, q, gap) * lv.smart * 1.4) inp.sup = true;
    if (b.owner === p) {
      const [sho, dnk] = p.c.st, inWay = (q.x - p.x) * h.d > 0, close = gap < 112 && inWay && q.state !== 'stun';
      if (!a.plan) {
        const drive = Math.random() < clamp(0.32 + (dnk - sho) * 0.06, 0.12, 0.85);
        a.plan = { drive, spot: drive ? 0 : pick(sho >= 9 ? [200, THREE + 25, THREE + 30, THREE + 40] : sho >= 7 ? [150, 210, THREE + 25, THREE + 35] : [100, 130, 180, 210]), until: rnd(1.6, 3.6), moves: Math.random() < lv.smart ? 2 : 1 }; a.t = 0;
      }
      const pl = a.plan, far = toHoop(p);
      if (p.state === 'shot') { inp.act = p.t < a.rel; }
      else if (p.state === 'free' && a.wait <= 0) {
        const goShoot = () => { inp.act = true; a.rel = apex(p) + bell() * lv.err * (2 - hard) + 0.004; a.wait = 0.05; };
        // A lid on the hoop: the clever ones wait for it to come off.
        if (has(q, 'lid') && g.shotClock > 2.4) { a.lid = a.lid ?? Math.random() < lv.smart + 0.2; if (a.lid) { move(h.x - h.d * 240, 20); p.inp = inp; return; } } else a.lid = undefined;
        if (has(p, 'boots') || has(p, 'ghost')) pl.drive = true; else if (has(p, 'ice') && !pl.ice) { pl.ice = true; pl.drive = false; pl.spot = THREE + 24; a.t = 0; pl.until = 1.6; }
        if (g.shotClock < 2.2 && !p.ai.late) { p.ai.late = true; goShoot(); } // Better a bad shot than no shot.
        else if (pl.drive) {
          move(h.x);
          const dr = dunkOf(p); if (dr && far < dr * 0.86) goShoot(); else if (!dr && far < 82) goShoot();
          else if (has(p, 'turbo') && close && p.cStep <= 0 && Math.random() < dt * 6) inp.dash = h.d;
          else if (close && pl.moves > 0 && p.cStep <= 0 && Math.random() < dt * 6 * lv.smart) { inp.dash = p.c.sig === 'step' ? -h.d : 2; pl.moves--; if (p.c.sig === 'step') { pl.drive = false; pl.spot = far + 60; a.t = pl.until; a.wait = 0.2; } }
          else if (a.t > pl.until + 1 && far < 380) goShoot();
        } else {
          const there = Math.abs(far - pl.spot) < 26, x = h.x - h.d * pl.spot;
          if (!there) move(x, 16);
          if (there || a.t > pl.until) {
            if (close && gap < 92 && pl.moves > 0 && a.t < pl.until + 1.2) { pl.moves--; if (Math.random() < lv.smart) { inp.jump = true; a.wait = 0.34; } else { pl.drive = true; } }
            else if (!close || a.t > pl.until || Math.random() < dt * 4) goShoot();
          }
        }
      }
    } else if (b.owner === q) {
      // Guard: stay between the rival and the hoop, closer the nearer they get to it.
      const own = p.own, room = clamp(Math.abs(q.x - own.x) * 0.24, 60, 104), x = q.x + own.d * room;
      move(clamp(x, own.x < 480 ? own.x + 6 : 0, own.x > 480 ? own.x - 6 : COURT), 12);
      const show = q.state === 'shot' ? 'shot' : q.state === 'dunk' || q.state === 'layup' ? 'dunk' : q.state === 'fake' ? 'fake' : null;
      if (show && a.seen !== show) { a.seen = show; a.go = Math.random() < clamp((show === 'fake' ? lv.bite : lv.jump) * (show === 'fake' ? 1 : hard), 0, 1) ? rnd(0.8, 1.3) * lv.react : -1; }
      if (!show) a.seen = null;
      if (canLeap(g, p, q) && Math.random() < dt * lv.leap * hard) inp.jump = true;
      if (a.seen && a.go > 0) { a.go -= dt; if (a.go <= 0 && gap < 140) inp.jump = true; }
      if (has(p, 'turbo') && gap < 150 && gap > 50 && p.cStep <= 0 && q.ground && q.state !== 'stun' && Math.random() < dt * 5 * (0.4 + lv.smart)) inp.dash = Math.sign(q.x - p.x);
      if (frozen(q)) { inp.l = inp.r = false; move(q.x, 46); if (gap < 70 * S(p) && a.steal <= 0) { inp.act = true; a.steal = 0.75; } }
      else if (!show && a.steal <= 0 && p.greed < 0.1 && gap < 80 * S(p) && p.state === 'free') { a.steal = lv.steal * rnd(0.7, 1.5) / hard; if (Math.random() < 0.75) inp.act = true; }
      if (gap > 190 && p.cStep <= 0 && Math.random() < dt * lv.smart * 1.4) inp.dash = 2;
    } else {
      // Loose ball: run to where it comes down, and jump for a rebound.
      const mine = b.shot && b.shot.clean && b.shot.by === p.i, fall = Math.max(0, (FLOOR - 90 - b.y)), tt = (Math.sqrt(b.vy * b.vy + 2 * BALL_G * fall) - b.vy) / BALL_G;
      let x = b.x + b.vx * clamp(tt, 0, 0.8);
      if (b.shot && b.shot.clean) x = HOOPS[b.shot.by ? 0 : 1].x - HOOPS[b.shot.by ? 0 : 1].d * (mine ? 90 : 64);
      move(x, 9);
      if (!(b.shot && b.shot.clean) && Math.abs(b.x - p.x) < 44 && b.y < p.y - 135 && b.y > p.y - 250 && b.vy > -50 && Math.random() < dt * 14 * lv.jump) inp.jump = true;
      if (Math.abs(x - p.x) > 170 && p.cStep <= 0 && Math.random() < dt * 2.5 * lv.smart) inp.dash = 2;
    }
    p.inp = inp;
  }

  /* ---------- The picture: how the court fits the screen ----------
     Sideways the whole court shows, and wide phones see more of the stands. Upright the picture is zoomed in and follows
     the ball, with the buttons under it. */
  const view = { W: 960, H: 540, w: 960, h: 540, z: 1, top: 0, up: 0, tall: false }; // top, h: where the picture of the court is. up: how far down in it the court starts.
  let FINGERS = Arcade.touch || matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch'); // Buttons on the screen. Also after the first touch on a computer.
  function layout() {
    const box = Arcade.room && Arcade.room(), r = box ? box.w / Math.max(1, box.h) : innerWidth / Math.max(1, innerHeight); // room: what the site has left for the game under its own bar.
    if (r < 0.9) { // On a short phone the picture gives up sky and floor, so the buttons stay big enough for a thumb.
      const H = Math.round(clamp(540 / r, 720, 1180)), more = Math.max(0, H - 770), top = Math.round(62 + Math.min(56, more * 0.45)); Object.assign(view, { tall: true, W: 540, H, w: 540, z: 0.92, top, up: top - 24, h: Math.round(415 + Math.min(52, more * 0.5)) });
    } else {
      // With buttons on the screen the court is a little smaller, so they fit under the players' feet and beside the hoops, never over them.
      const W = Math.round(clamp(540 * r, 900, FINGERS ? 1090 : 1200)), z = FINGERS ? clamp((W / 2 - 101) / 424, 0.8, 0.9) : Math.min(1, W / 960); Object.assign(view, { tall: false, W, H: 540, w: W, z, top: 0, up: FINGERS ? 0 : 540 * (1 - z), h: FINGERS ? Math.round(540 * z) : 540 });
    }
  }
  layout();
  // Which part of the court is in the picture. Words and signs over the players stay inside it.
  const seen = () => { const half = view.w / view.z / 2, x = game.cam.x; return view.tall ? [x - half, x + half] : [0, COURT]; };
  const inside = (x, half) => { const [a, b] = seen(); return b - a < half * 2 + 12 ? (a + b) / 2 : clamp(x, a + half + 6, b - half - 6); };

  /* ---------- Colours and small drawing helpers ---------- */
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const mixes = new Map();
  function mix(a, b, k) { const key = a + b + k; let v = mixes.get(key); if (!v) { const A1 = hex(a), B1 = hex(b); v = '#' + A1.map((n, i) => Math.round(lerp(n, B1[i], k)).toString(16).padStart(2, '0')).join(''); mixes.set(key, v); } return v; }
  const dark = (c, k = 0.25) => mix(c, '#120a1e', k), light = (c, k = 0.25) => mix(c, '#ffffff', k);
  const LINE = '#1a1222';
  const F = (px) => px + 'px "Lilita One", "Archivo Wide", system-ui, sans-serif';
  function rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  const disc = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const oval = (g, x, y, rx, ry, a = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, TAU); };
  function word(g, t, x, y, px, col, o = {}) {
    g.font = F(px); g.textAlign = o.align || 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    if (o.line !== 0) { g.lineWidth = o.line || Math.max(3, px * 0.2); g.strokeStyle = o.edge || LINE; g.strokeText(t, x, y + (o.drop ?? px * 0.05)); }
    g.fillStyle = col; g.fillText(t, x, y);
  }
  // Two bones from (x0, y0) to (x1, y1): where the elbow or knee goes. bend: which side it sticks out to. Arms may stretch a little.
  function joint(x0, y0, x1, y1, a, b, bend) {
    const dx = x1 - x0, dy = y1 - y0, d = Math.max(0.01, Math.hypot(dx, dy)), k = Math.max(1, d / (a + b)); a *= k; b *= k;
    const c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), s = Math.sqrt(1 - c * c) * bend, ux = dx / d, uy = dy / d;
    return [x0 + (ux * c - uy * s) * a, y0 + (uy * c + ux * s) * a];
  }

  /* ---------- Poses ----------
     Where the hands, feet, hips and head are, seen facing right, feet at (0, 0), for a star of normal height. Every step the
     pose moves quickly towards what the player is doing, so one move always flows into the next. */
  const REST = { hip: -37, lean: 0, head: 0, nx: -14, ny: -36, fx: 20, fy: -40, ax: -9, ay: 0, bx: 10, by: 0, aa: 0, ba: 0 };
  function stepPose(g, p, dt) {
    const b = g.ball, mine = b.owner === p, q = g.p[1 - p.i], t = { ...REST }, sp = Math.abs(p.vx), fwd = Math.sign(p.vx) * p.face; let rate = 20;
    p.run += p.vx * p.face * dt / 17 / S(p);
    if (p.ground && ['free', 'swipe', 'party', 'dash', 'fake'].includes(p.state)) {
      if (sp > 28) {
        const k = clamp(sp / 260, 0.35, 1), c = Math.cos(p.run), s = Math.sin(p.run);
        t.ax = c * 21 * k; t.ay = -Math.max(0, -s) * 17 * k; t.bx = -c * 21 * k; t.by = -Math.max(0, s) * 17 * k; t.aa = c * 0.5 * k; t.ba = -c * 0.5 * k;
        t.hip = -36 - Math.abs(Math.cos(p.run)) * 3 * k; t.lean = 0.24 * k * fwd; t.head = -0.08 * k * fwd;
        t.nx = -c * 24 * k - 2; t.ny = -46 - Math.max(0, -c) * 12; t.fx = c * 24 * k + 6; t.fy = -46 - Math.max(0, c) * 12; rate = 34;
      } else { const s = Math.sin(g.t * 3 + p.i * 2); t.hip += s * 0.9 + 1; t.ny += s; t.fy += s; t.ax = -12; t.bx = 13; }
      if (!mine && b.owner === q && p.state === 'free' && g.play === 'play' && Math.abs(q.x - p.x) < 230) { // Guarding: low, arms out.
        t.hip += 5; t.lean += 0.1; t.nx = 35; t.ny = -62 + Math.sin(g.t * 9) * 5; t.fx = 38; t.fy = -48 - Math.sin(g.t * 9) * 4; if (sp <= 28) { t.ax = -17; t.bx = 18; }
      }
    }
    if (mine && p.state !== 'shot') {
      p.drib = (p.drib + dt * (sp > 120 ? 2.9 : 2.25)) % 1;
      const u = p.drib, up = 1 - (2 * u - 1) * (2 * u - 1), hx = 25 + clamp(sp / 260, 0, 1) * 9 * Math.max(0, fwd); // 0 on the floor, 1 in the hand.
      if (p.ground && ['free', 'dash', 'swipe', 'stun'].includes(p.state)) {
        t.nx = hx; t.ny = Math.min(-47, -15 - up * 40) - 3; t.fx = 22; t.fy = -66; p.dribX = lerp(p.dribX || hx, hx, 0.3);
        const was = p.wasU ?? u; if (u < was) { A.bounce(0.55); } p.wasU = u;
        p.ballAt = { x: p.x + p.face * hx * S(p), y: p.y - (13 / S(p) + up * 32) * S(p) };
      }
    }
    if (p.state === 'dash') { t.lean = 0.5 * p.dashDir * p.face; t.hip = -31; t.ax = -24; t.bx = 24; t.ay = -3; rate = 40; if (!mine) { t.nx = -26; t.ny = -50; t.fx = 26; t.fy = -54; } }
    if (p.state === 'fake') { const k = Math.sin(clamp(p.t / 0.3, 0, 1) * Math.PI); t.hip = -37 - k * 4; t.nx = 14; t.ny = -70 - k * 62; t.fx = 20; t.fy = -66 - k * 60; t.head = -0.18 * k; rate = 36; }
    if (p.state === 'swipe') { const k = Math.sin(clamp(p.t / 0.27, 0, 1) * Math.PI); t.lean = 0.32; t.nx = 16 + k * 40; t.ny = -52 + k * 6; t.fx = -14; t.fy = -56; t.bx = 24; t.ax = -18; t.hip = -33; rate = 44; }
    if (p.state === 'block') { t.nx = 14; t.ny = -136; t.fx = 26; t.fy = -132; t.ax = -8; t.ay = -5; t.bx = 8; t.by = -13; t.aa = 0.5; t.ba = 0.4; t.head = -0.25; rate = 30; }
    if (p.state === 'shot') {
      if (!p.jumped) { t.hip = -28; t.nx = 14; t.ny = -58; t.fx = 20; t.fy = -60; t.lean = 0.12; rate = 40; }
      else { const k = clamp((p.t - 0.07) / 0.16, 0, 1); t.nx = lerp(12, 8, k); t.ny = lerp(-70, -132, k); t.fx = 18; t.fy = lerp(-70, -122, k); t.head = -0.2; t.ax = -5; t.ay = -2; t.bx = 6; t.by = -8; t.aa = 0.7; t.ba = 0.6; rate = 34; if (b.owner !== p) { t.nx = 24; t.ny = -128; t.fx = 10; t.fy = -96; } }
    }
    if (!p.ground && p.state === 'free') { t.ax = -10; t.ay = -4; t.bx = 10; t.by = -9; t.aa = 0.4; t.nx = -20; t.ny = -72; t.fx = 26; t.fy = -74; }
    if (p.state === 'dunk') { const k = clamp(p.t / p.time, 0, 1); t.lean = lerp(0.35, 0.1, k); t.nx = lerp(8, 16, k); t.ny = lerp(-84, -148, Math.min(1, k * 1.5)); if (k > 0.7) { t.nx = 40; t.ny = -134; } t.fx = -26; t.fy = -60; t.ax = -16; t.ay = -20; t.bx = 14; t.by = -30; t.aa = 0.9; t.ba = 0.5; t.hip = -42; rate = 26; }
    if (p.state === 'layup') { t.nx = 16; t.ny = -134; t.fx = 16; t.fy = -70; t.ax = -14; t.ay = -4; t.bx = 14; t.by = -26; t.aa = 0.8; t.head = -0.2; rate = 28; }
    if (p.state === 'hang') { t.nx = 23; t.ny = -127; t.fx = 34; t.fy = -128; const s = Math.sin(p.t * 13) * 7; t.ax = -4 + s; t.ay = -8; t.bx = 12 + s; t.by = -16; t.hip = -36; t.lean = -0.12; t.aa = 0.6; t.ba = 0.4; rate = 36; }
    if (p.state === 'stun' && !frozen(p)) { const k = clamp(p.t / 0.22, 0, 1), up = clamp((p.stunT - p.t) / 0.25, 0, 1), d = Math.min(k, up); t.hip = lerp(-37, -11, d); t.lean = -0.55 * d; t.ax = lerp(-9, 26, d); t.bx = lerp(10, 36, d); t.ay = -2; t.aa = -0.8 * d; t.ba = -0.7 * d; t.nx = -24; t.ny = lerp(-60, -8, d); t.fx = 12; t.fy = lerp(-90, -44, d); t.head = Math.sin(g.t * 8) * 0.18; rate = 26; }
    if (p.state === 'leap') { const k = clamp(p.t / p.time, 0, 1), c = Math.sin(clamp(k * 1.25 - 0.12, 0, 1) * Math.PI); t.hip = -40; t.ax = lerp(-12, 6, c); t.ay = -30 * c; t.bx = lerp(12, 16, c); t.by = -34 * c; t.nx = lerp(24, 20, c); t.ny = lerp(-112, -40, c); t.fx = 18; t.fy = lerp(-108, -36, c); t.head = 0.3 * c; t.lean = 0.3 * c; rate = 34; }
    if (p.state === 'heist') { t.lean = 0.7; t.nx = 40; t.ny = -54; t.fx = -20; t.fy = -60; t.ax = -26; t.ay = -10; t.bx = 20; rate = 60; }
    if (p.state === 'party') { const s = Math.sin(p.t * 12); t.nx = -26; t.ny = -120 + s * 9; t.fx = 28; t.fy = -120 - s * 9; t.head = s * 0.1; }
    if (g.play === 'scored' && p.state === 'free' && p.ground && p.i === g.last && !g.demo) { const s = Math.sin(g.t * 14); t.fx = 24; t.fy = -112 + s * 10; }
    if (p.mood === 'sad' && p.ground && p.state === 'free' && sp < 60) { t.head = 0.32; t.lean = 0.1; t.nx = -6; t.ny = -26; t.fx = 14; t.fy = -26; }
    if (!p.pose) p.pose = { ...t }; const k = 1 - Math.exp(-dt * rate); for (const n in t) p.pose[n] = lerp(p.pose[n], t[n], k);
    if (mine && (!p.ground || !['free', 'dash', 'swipe', 'stun'].includes(p.state))) { // Held in the hands.
      const o = p.pose, s = S(p); p.ballAt = { x: p.x + p.face * (o.nx + 5) * s, y: p.y + (o.ny - 8) * s }; p.wasU = undefined;
    }
  }

  /* ---------- Drawing a star ---------- */
  function limb(g, x0, y0, xm, ym, x1, y1, w, col) {
    g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(xm, ym); g.lineTo(x1, y1);
    g.strokeStyle = LINE; g.lineWidth = w + 4.4; g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.stroke();
  }
  function shoe(g, x, y, a, c, far) {
    g.save(); g.translate(x, y); g.rotate(a);
    g.beginPath(); g.moveTo(-8, -10); g.lineTo(3, -10); g.quadraticCurveTo(6, -6, 13, -5); g.quadraticCurveTo(18, -3, 17, 1); g.lineTo(-9, 1); g.quadraticCurveTo(-11, -5, -8, -10); g.closePath();
    g.fillStyle = far ? dark(c.kit.b, 0.3) : c.kit.b; g.strokeStyle = LINE; g.lineWidth = 2.4; g.stroke(); g.fill();
    g.fillStyle = far ? dark(c.kit.a, 0.35) : c.kit.a; g.beginPath(); g.moveTo(-8, -10); g.lineTo(0, -10); g.lineTo(5, -1); g.lineTo(-9.5, -1); g.closePath(); g.fill();
    g.fillStyle = far ? '#b9b7c4' : '#ffffff'; rr(g, -10, -1.4, 27.5, 3.8, 1.9); g.fill(); g.lineWidth = 1.6; g.stroke(); g.restore();
  }
  // o: the pose. Everything is drawn facing right, the caller flips it.
  function drawBody(g, c, o, m, extra = {}) {
    const kit = c.kit, sk = c.skin, skFar = dark(sk, 0.28), hx = 0, hy = o.hip, sn = Math.sin(o.lean), cs = Math.cos(o.lean);
    const at = (x, y) => [hx + x * cs - y * sn, hy + x * sn + y * cs]; // From the hips, leaning with the body.
    const leg = (x, ex, ey, ang, far) => {
      const fx = ex, fy = Math.min(0, ey) - 6, [kx, ky] = joint(x, hy, fx, fy, 18, 18, -1);
      limb(g, x, hy, kx, ky, fx, fy, 8.6, far ? skFar : sk);
      // Socks, then the shorts over the top of the leg.
      g.lineCap = 'butt'; g.strokeStyle = far ? '#c9c7d6' : '#ffffff'; g.lineWidth = 8.8; g.beginPath(); g.moveTo(lerp(kx, fx, 0.52), lerp(ky, fy, 0.52)); g.lineTo(fx, fy); g.stroke();
      shoe(g, fx, fy + 6, ang, c, far);
      const tx = lerp(x, kx, 0.86), ty = lerp(hy, ky, 0.86); g.lineCap = 'round'; g.beginPath(); g.moveTo(x, hy); g.lineTo(tx, ty);
      g.strokeStyle = LINE; g.lineWidth = 20; g.stroke(); g.strokeStyle = far ? dark(kit.a, 0.36) : kit.a; g.lineWidth = 15.6; g.stroke();
      const dx = tx - x, dy = ty - hy, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d; g.lineCap = 'butt'; g.strokeStyle = far ? dark(kit.b, 0.36) : kit.b; g.lineWidth = 3; g.beginPath(); g.moveTo(tx + ux * 4 + uy * 7, ty + uy * 4 - ux * 7); g.lineTo(tx + ux * 4 - uy * 7, ty + uy * 4 + ux * 7); g.stroke();
    };
    const arm = (sx, ax, ay, far) => {
      const [x0, y0] = at(sx, -27), [ex, ey] = joint(x0, y0, ax, ay, 24, 24, ay < y0 - 20 ? 0.8 : 1), col = far ? skFar : sk;
      limb(g, x0, y0, ex, ey, ax, ay, 8.4, col);
      if (c.look.sleeve && !far) { g.strokeStyle = c.look.sleeve; g.lineWidth = 8.8; g.lineCap = 'round'; g.beginPath(); g.moveTo(lerp(x0, ex, 0.55), lerp(y0, ey, 0.55)); g.lineTo(ex, ey); g.lineTo(lerp(ex, ax, 0.62), lerp(ey, ay, 0.62)); g.stroke(); }
      if (!far) { g.strokeStyle = kit.b; g.lineWidth = 9.4; g.lineCap = 'butt'; g.beginPath(); g.moveTo(lerp(ex, ax, 0.66), lerp(ey, ay, 0.66)); g.lineTo(lerp(ex, ax, 0.82), lerp(ey, ay, 0.82)); g.stroke(); }
      g.fillStyle = col; g.strokeStyle = LINE; g.lineWidth = 2.2; g.beginPath(); g.arc(ax, ay, 6.2, 0, TAU); g.stroke(); g.fill();
    };
    const face = extra.face || 1;
    arm(9, o.fx, o.fy, true); leg(4.5, o.bx, o.by, o.ba, true); leg(-4.5, o.ax, o.ay, o.aa, false);
    // The shirt.
    g.save(); g.translate(hx, hy); g.rotate(o.lean);
    g.beginPath(); g.moveTo(-13, 3); g.quadraticCurveTo(-12, -14, -15.5, -28); g.quadraticCurveTo(-9, -35, -6, -34.5); g.lineTo(8, -34.5); g.quadraticCurveTo(12, -35, 16, -28); g.quadraticCurveTo(12.5, -14, 13, 3); g.closePath();
    g.strokeStyle = LINE; g.lineWidth = 4.4; g.lineJoin = 'round'; g.stroke(); g.fillStyle = kit.a; g.fill(); g.save(); g.clip();
    g.fillStyle = kit.c; g.globalAlpha = 0.22; g.beginPath(); g.moveTo(-20, 4); g.lineTo(-20, -36); g.lineTo(-9, -36); g.quadraticCurveTo(-7, -14, -5, 4); g.fill(); g.globalAlpha = 1; // Shade on the back.
    g.strokeStyle = kit.b; g.lineWidth = 3.2; g.beginPath(); g.moveTo(-14, 4); g.quadraticCurveTo(-12.5, -14, -16, -28); g.moveTo(14, 4); g.quadraticCurveTo(13, -14, 16.5, -28); g.stroke();
    g.fillStyle = kit.b; g.fillRect(-14, -1.4, 28, 4.6);
    g.fillStyle = sk; g.beginPath(); g.moveTo(-4, -36); g.quadraticCurveTo(3, -25, 11, -36); g.fill(); g.strokeStyle = kit.b; g.lineWidth = 2; g.stroke(); g.restore();
    g.scale(face, 1); g.font = F(16); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = kit.c; g.strokeText(c.num, 1.5 * face, -13); g.fillStyle = kit.b; g.fillText(c.num, 1.5 * face, -13); g.restore();
    // Neck and head.
    const [nx, ny] = at(3, -33); g.save(); g.translate(nx, ny); g.rotate(o.lean * 0.4 + o.head); drawHead(g, c, m, extra); g.restore();
    if (extra.between) extra.between();
    arm(-10, o.nx, o.ny, false);
  }

  /* The head, facing right and turned a little to us. (0, 0) is the neck. m: the mood. */
  function headShape(g) { g.beginPath(); g.moveTo(-22, -28); g.bezierCurveTo(-23, -51, 24, -54, 25, -29); g.bezierCurveTo(26, -16, 21, -3, 9, 1); g.bezierCurveTo(-2, 4, -19, -3, -22, -28); g.closePath(); }
  function drawHead(g, c, m, extra) {
    const L = c.look, sk = c.skin, hair = c.hair, sh = dark(sk, 0.24), blink = extra.blink, hatch = dark(hair, 0.35), hi = light(hair, 0.16);
    g.lineJoin = g.lineCap = 'round';
    const blob = (path, fill, w = 2.6) => { g.beginPath(); path(); g.strokeStyle = LINE; g.lineWidth = w * 2; g.stroke(); g.fillStyle = fill; g.fill(); };
    const sway = extra.sway || 0;
    g.fillStyle = sh; g.strokeStyle = LINE; g.lineWidth = 2.4; rr(g, -7, -8, 14, 13, 4); g.stroke(); g.fill();
    // Hair behind the head.
    if (L.hair === 'dreads') for (let i = 0; i < 6; i++) { const x = -26 + i * 4.6, y0 = -34 + i, x1 = x - 6 - sway * (8 + i), y1 = -4 + (i % 2) * 5 - i * 1.5; g.beginPath(); g.moveTo(x + 6, y0); g.quadraticCurveTo(x - 2, y0 + 14, x1, y1); g.strokeStyle = LINE; g.lineWidth = 9.6; g.stroke(); g.strokeStyle = i % 2 ? hair : hi; g.lineWidth = 5.8; g.stroke(); g.strokeStyle = L.tip; g.beginPath(); g.moveTo(lerp(x, x1, 0.8), y1 - 6); g.lineTo(x1, y1); g.stroke(); }
    if (L.hair === 'puff') blob(() => { g.arc(-21 - sway * 6, -44, 17, 0, TAU); }, hair);
    if (L.hair === 'manbun') blob(() => { g.arc(-20 - sway * 3, -50, 9, 0, TAU); }, hair);
    if (L.hair === 'buns') { blob(() => { g.arc(-17, -54, 10.5, 0, TAU); }, hair); blob(() => { g.arc(15, -56, 9, 0, TAU); }, hatch); g.fillStyle = L.tip; g.beginPath(); g.arc(-17, -54, 10.5, 3.5, 5.5); g.fill(); g.beginPath(); g.arc(15, -56, 9, 3.6, 5.6); g.fill(); blob(() => { g.moveTo(-24, -34); g.quadraticCurveTo(-31, -12, -20, -4); g.lineTo(-10, -14); g.closePath(); }, hair); }
    if (L.hair === 'rows') for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-19, -26 + i * 6); g.quadraticCurveTo(-31 - sway * 6, -20 + i * 7, -28 - sway * 10, -6 + i * 5); g.strokeStyle = LINE; g.lineWidth = 7.6; g.stroke(); g.strokeStyle = hi; g.lineWidth = 4; g.stroke(); }
    // The face.
    headShape(g); g.strokeStyle = LINE; g.lineWidth = 4.8; g.stroke(); g.fillStyle = sk; g.fill();
    g.save(); headShape(g); g.clip();
    g.fillStyle = sh; g.globalAlpha = 0.5; g.beginPath(); g.moveTo(-30, -60); g.lineTo(-13, -60); g.quadraticCurveTo(-19, -22, 2, 4); g.lineTo(-30, 8); g.fill(); g.globalAlpha = 1;
    g.fillStyle = light(sk, 0.3); g.globalAlpha = 0.35; oval(g, 12, -41, 11, 6, 0.2); g.fill(); g.globalAlpha = 1;
    if (L.beard === 2) { g.fillStyle = hair; g.beginPath(); g.moveTo(-24, -26); g.quadraticCurveTo(-10, -20, -6, -15); g.quadraticCurveTo(4, -19, 11, -16.5); g.quadraticCurveTo(20, -18, 27, -15); g.lineTo(24, 10); g.lineTo(-24, 10); g.fill(); }
    if (L.beard === 1) { g.fillStyle = hair; g.globalAlpha = 0.55; g.beginPath(); g.moveTo(-24, -24); g.quadraticCurveTo(-9, -14, -3, -13); g.quadraticCurveTo(10, -17, 26, -12); g.lineTo(24, 10); g.lineTo(-24, 10); g.fill(); g.globalAlpha = 1; }
    if (L.goatee) { g.fillStyle = dark('#3a2418', 0.2); oval(g, 13, -2.5, 6, 4); g.fill(); }
    if (L.paint) { g.strokeStyle = L.paint; g.lineWidth = 2.8; g.beginPath(); g.moveTo(1, -15.5); g.lineTo(-6, -13); g.moveTo(1, -11); g.lineTo(-5, -8.5); g.stroke(); }
    if (L.blush) { g.fillStyle = '#ff6b7a'; g.globalAlpha = 0.35; oval(g, 0, -14, 5, 3); g.fill(); oval(g, 22, -14, 3.4, 3); g.fill(); g.globalAlpha = 1; }
    g.restore();
    if (L.beard === 2) blob(() => { g.moveTo(-8, -3); g.quadraticCurveTo(-4, 13, 10, 13); g.quadraticCurveTo(20, 11, 20, -4); g.quadraticCurveTo(8, 3, -8, -3); }, hair, 2.2);
    // Ear.
    g.fillStyle = sk; g.strokeStyle = LINE; g.lineWidth = 2.4; oval(g, -14, -22, 5.2, 7, -0.15); g.stroke(); g.fill(); g.strokeStyle = sh; g.lineWidth = 1.8; g.beginPath(); g.arc(-13.5, -22, 2.8, 2, 5); g.stroke();
    // Eyes. They look where the ball is.
    const lx = clamp(extra.lx || 0, -1, 1) * 1.9, ly = clamp(extra.ly || 0, -1, 1) * 1.7, wide = m === 'shock' ? 1.22 : m === 'focus' ? 0.86 : 1;
    const eye = (x, y, rx, ry) => {
      if (blink || m === 'happy') { g.strokeStyle = LINE; g.lineWidth = 2.6; g.beginPath(); if (m === 'happy') g.arc(x, y + 2, rx * 0.95, Math.PI * 1.1, Math.PI * 1.9); else { g.moveTo(x - rx, y + 1); g.lineTo(x + rx, y + 1); } g.stroke(); return; }
      if (m === 'dizzy') { g.strokeStyle = LINE; g.lineWidth = 2.6; g.beginPath(); g.moveTo(x - 4, y - 4); g.lineTo(x + 4, y + 4); g.moveTo(x + 4, y - 4); g.lineTo(x - 4, y + 4); g.stroke(); return; }
      oval(g, x, y, rx, ry * wide); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = LINE; g.lineWidth = 1.7; g.stroke();
      g.fillStyle = '#20131a'; oval(g, x + lx + 0.6, y + ly, 2.8, 3.3); g.fill(); g.fillStyle = '#fff'; disc(g, x + lx + 1.6, y + ly - 1.3, 1);
      if (L.lashes) { g.strokeStyle = LINE; g.lineWidth = 2.4; g.beginPath(); g.ellipse(x, y, rx, ry * wide, 0, Math.PI * 1.08, Math.PI * 1.92); const e = x < 10 ? -1 : 1; g.moveTo(x + e * (rx - 0.6), y - 2.4); g.lineTo(x + e * (rx + 2.4), y - 5.4); g.stroke(); }
    };
    eye(4.5, -23, 5.4, 6.4); eye(18.5, -23.4, 4.2, 6);
    const by = L.brow === 3 ? 4.4 : L.brow === 2 ? 3.7 : 2.8, tilt = m === 'focus' || m === 'normal' && L.brow >= 2 ? 2 : m === 'sad' || m === 'shock' ? -2.6 : 0, lift = m === 'shock' ? -4 : m === 'happy' ? -2 : 0;
    g.strokeStyle = L.hair === 'hawk' ? '#2a1a12' : dark(hair, 0.1); g.lineWidth = by; g.beginPath(); g.moveTo(-1.5, -32.5 - tilt * 0.5 + lift); g.lineTo(9, -32.5 + tilt + lift); g.moveTo(15.5, -32.5 + tilt + lift); g.lineTo(22.5, -32.5 - tilt * 0.4 + lift); g.stroke();
    // Nose and mouth.
    g.strokeStyle = dark(sk, 0.42); g.lineWidth = 2; g.beginPath(); g.moveTo(13.5, -21); g.quadraticCurveTo(18, -15.5, 12, -14.8); g.stroke();
    const mouth = m === 'happy' ? 'open' : m === 'sad' ? 'sad' : m === 'shock' || m === 'dizzy' ? 'o' : m === 'focus' ? 'flat' : L.mouth; g.strokeStyle = LINE; g.lineWidth = 2.2; g.beginPath();
    if (mouth === 'open' || mouth === 'grin') { const h = mouth === 'open' ? 8 : 4.6; g.moveTo(4, -10.4); g.quadraticCurveTo(12, -8.6, 19.5, -11); g.quadraticCurveTo(18, -10 + h, 11.5, -9.6 + h); g.quadraticCurveTo(5.5, -10 + h, 4, -10.4); g.closePath(); g.fillStyle = mouth === 'open' ? '#7a1626' : '#fff'; g.fill(); if (mouth === 'open') { g.save(); g.clip(); g.fillStyle = '#fff'; g.fillRect(2, -12, 20, 4.4); g.fillStyle = '#ff7a86'; oval(g, 11, -1.4, 5, 3); g.fill(); g.restore(); g.beginPath(); g.moveTo(4, -10.4); g.quadraticCurveTo(12, -8.6, 19.5, -11); g.quadraticCurveTo(18, -2, 11.5, -1.6); g.quadraticCurveTo(5.5, -2, 4, -10.4); } g.stroke(); }
    else if (mouth === 'o') { oval(g, 12, -7.6, 3.6, 4.4); g.fillStyle = '#7a1626'; g.fill(); g.stroke(); }
    else { if (mouth === 'smile') { g.moveTo(5, -10); g.quadraticCurveTo(12, -4.4, 18.5, -10.6); } else if (mouth === 'smirk') { g.moveTo(6, -8); g.quadraticCurveTo(13, -6.4, 18.5, -11); } else if (mouth === 'sad') { g.moveTo(6, -6); g.quadraticCurveTo(12, -11, 18, -6.4); } else { g.moveTo(6.5, -8.4); g.lineTo(17.5, -8.8); } g.stroke(); }
    if (L.stache) { g.fillStyle = hair; g.strokeStyle = LINE; g.lineWidth = 2; g.beginPath(); g.moveTo(3, -9.5); g.quadraticCurveTo(6, -15, 12.5, -13.6); g.quadraticCurveTo(18, -15, 21, -10); g.quadraticCurveTo(16, -10.6, 12.5, -10.4); g.quadraticCurveTo(8, -10.4, 3, -9.5); g.closePath(); g.stroke(); g.fill(); }
    if (L.glasses) { g.strokeStyle = L.glasses; g.lineWidth = 2.8; oval(g, 4.5, -23, 8.6, 8.6); g.stroke(); oval(g, 19.4, -23.4, 6.4, 8.2); g.stroke(); g.beginPath(); g.moveTo(-4, -24); g.lineTo(-13, -26); g.stroke(); g.fillStyle = 'rgba(200,235,255,0.18)'; oval(g, 4.5, -23, 7.6, 7.6); g.fill(); }
    if (L.goggles) { g.strokeStyle = LINE; g.lineWidth = 6; g.beginPath(); g.moveTo(-20, -25); g.lineTo(-3, -24); g.stroke(); g.strokeStyle = L.goggles; g.lineWidth = 3; g.stroke(); rr(g, -4, -31.5, 28, 16, 7); g.strokeStyle = LINE; g.lineWidth = 5; g.stroke(); g.strokeStyle = L.goggles; g.lineWidth = 2.6; g.stroke(); g.fillStyle = 'rgba(160,235,255,0.22)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 2; g.beginPath(); g.moveTo(1, -27); g.lineTo(5, -29); g.stroke(); }
    // Hair on top.
    const cap = (low = -30, front = -36) => { g.moveTo(-23.5, low + 6); g.bezierCurveTo(-26, -53, 25, -58, 25.5, -33); g.quadraticCurveTo(24, front - 1, 19, front); g.quadraticCurveTo(4, front - 4, -5, front + 1); g.quadraticCurveTo(-9, low + 1, -12, low + 3); g.quadraticCurveTo(-17, low + 1, -18, low + 7); g.closePath(); };
    if (L.hair === 'twists') { blob(() => cap(), hair); for (let i = 0; i < 9; i++) { const a = Math.PI * (1.06 + i * 0.108), x = 1 + Math.cos(a) * 22, y = -33 + Math.sin(a) * 17.5; blob(() => { g.arc(x, y, 5.4, 0, TAU); }, i % 2 ? hair : hi, 1.8); } g.fillStyle = hair; oval(g, 1, -40, 19, 8); g.fill(); for (let i = 0; i < 6; i++) { g.fillStyle = hi; disc(g, -14 + i * 6.2, -42 + (i % 2) * 5, 2.7); } }
    if (L.hair === 'hawk') { g.fillStyle = 'rgba(30,18,14,0.5)'; g.beginPath(); cap(-28, -38); g.fill(); blob(() => { g.moveTo(-20, -40); g.quadraticCurveTo(-26, -52, -17, -58); g.lineTo(-12, -54); g.lineTo(-7, -64); g.lineTo(-1, -57); g.lineTo(6, -66); g.lineTo(10, -57); g.lineTo(18, -61); g.quadraticCurveTo(24, -50, 21, -41); g.quadraticCurveTo(2, -49, -20, -40); }, hair); g.strokeStyle = dark(hair, 0.25); g.lineWidth = 2; g.beginPath(); g.moveTo(-10, -47); g.lineTo(-8, -55); g.moveTo(2, -49); g.lineTo(5, -58); g.moveTo(13, -47); g.lineTo(15, -54); g.stroke(); }
    if (L.hair === 'bald') { g.fillStyle = 'rgba(255,255,255,0.5)'; oval(g, 7, -45, 7, 2.6, 0.12); g.fill(); g.strokeStyle = hair; g.lineWidth = 4; g.beginPath(); g.moveTo(-15.5, -28); g.lineTo(-16, -14); g.stroke(); }
    if (L.hair === 'dreads') { blob(() => cap(-28, -37), hair); for (let i = 0; i < 6; i++) { g.strokeStyle = i % 2 ? hi : hatch; g.lineWidth = 3; g.beginPath(); g.moveTo(-18 + i * 7, -39); g.quadraticCurveTo(-14 + i * 6, -48, -8 + i * 5, -51); g.stroke(); } }
    // Cut close, with a sharp line at the front and the sides shaved.
    if (L.hair === 'fade') { g.fillStyle = hair; g.globalAlpha = 0.45; g.beginPath(); g.moveTo(-22.5, -20); g.quadraticCurveTo(-24, -34, -18, -42); g.lineTo(-10, -38); g.lineTo(-12.5, -28); g.lineTo(-17, -27); g.closePath(); g.fill(); g.globalAlpha = 1; blob(() => { g.moveTo(-22.8, -31); g.bezierCurveTo(-23, -54, 24, -57, 25, -35); g.lineTo(21.5, -38.5); g.quadraticCurveTo(9, -43, -5, -40); g.lineTo(-9.5, -38.5); g.lineTo(-11.5, -31.5); g.closePath(); }, hair, 2.2); g.strokeStyle = hi; g.lineWidth = 1.7; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-13 + i * 8.6, -42.5 - (i % 2)); g.quadraticCurveTo(-10 + i * 8.4, -46.5, -6 + i * 7.6, -46.5); g.stroke(); } }
    // Straight hair, combed to the side.
    if (L.hair === 'short') { blob(() => { g.moveTo(-22.8, -19); g.quadraticCurveTo(-28, -40, -20, -48); g.quadraticCurveTo(-8, -59, 10, -57); g.quadraticCurveTo(25, -57, 27.5, -45); g.quadraticCurveTo(27, -39, 24, -35); g.quadraticCurveTo(21, -41, 14, -41.5); g.quadraticCurveTo(2, -42, -6, -37); g.quadraticCurveTo(-9.5, -33, -11, -27); g.quadraticCurveTo(-16, -29, -18, -19); g.closePath(); }, hair); g.strokeStyle = hi; g.lineWidth = 2.1; g.beginPath(); g.moveTo(-14, -42); g.quadraticCurveTo(-2, -52, 21, -48.5); g.moveTo(-5, -42); g.quadraticCurveTo(6, -48, 20, -44.5); g.moveTo(-19.5, -38); g.quadraticCurveTo(-18, -45, -11, -49); g.stroke(); }
    if (L.hair === 'puff') { blob(() => cap(-26, -39), hair); g.strokeStyle = hi; g.lineWidth = 2; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(20 - i * 7, -41); g.quadraticCurveTo(8 - i * 5, -50, -14, -44); g.stroke(); } }
    if (L.hair === 'manbun') { blob(() => cap(-24, -39), hair); g.strokeStyle = dark(hair, 0.2); g.lineWidth = 1.8; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(18 - i * 8, -40.5); g.quadraticCurveTo(2 - i * 5, -51, -18, -46); g.stroke(); } }
    if (L.hair === 'rows') { blob(() => cap(-27, -38), hair, 2.2); g.strokeStyle = hi; g.lineWidth = 2.4; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(21 - i * 7, -38.5 - (i % 2)); g.quadraticCurveTo(8 - i * 6, -53 + i, -20, -34 + i * 0.5); g.stroke(); } }
    if (L.hair === 'mess') { blob(() => { g.moveTo(-23.5, -20); g.quadraticCurveTo(-31, -40, -22, -50); g.quadraticCurveTo(-14, -62, 2, -58); g.quadraticCurveTo(20, -62, 29, -44); g.quadraticCurveTo(26, -42, 23, -38); g.quadraticCurveTo(17, -44, 9, -40); g.quadraticCurveTo(4, -36, -4, -38); g.quadraticCurveTo(-9, -30, -13, -26); g.quadraticCurveTo(-17, -30, -18, -20); g.closePath(); }, hair); g.strokeStyle = hi; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-16, -40); g.quadraticCurveTo(-6, -54, 8, -52); g.moveTo(-8, -40); g.quadraticCurveTo(4, -50, 20, -48); g.stroke(); }
    if (L.hair === 'curls') { blob(() => cap(-24, -36), hair); for (let i = 0; i < 11; i++) { const a = Math.PI * (0.96 + i * 0.108), x = 1 + Math.cos(a) * 23, y = -34 + Math.sin(a) * 19; blob(() => { g.arc(x, y, 6.6, 0, TAU); }, i % 2 ? hair : hi, 1.8); } g.fillStyle = hair; oval(g, 1, -42, 20, 9); g.fill(); g.strokeStyle = hi; g.lineWidth = 2; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(-13 + i * 7, -43 + (i % 2) * 5, 3.2, 0.5, 4.6); g.stroke(); } }
    if (L.hair === 'flat') { blob(() => { g.moveTo(-22.5, -22); g.lineTo(-24.5, -45); g.quadraticCurveTo(-24, -58, -15, -58); g.lineTo(19, -56); g.quadraticCurveTo(26, -55, 25.5, -46); g.lineTo(24.5, -38); g.quadraticCurveTo(4, -43, -8, -37); g.lineTo(-13, -26); g.lineTo(-18, -20); g.closePath(); }, hair); g.strokeStyle = hi; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-15, -52); g.lineTo(17, -50.5); g.moveTo(-19.5, -44); g.lineTo(-15, -29); g.stroke(); }
    if (L.hair === 'fro') { blob(() => { g.moveTo(-20, -16); g.bezierCurveTo(-42, -30, -34, -70, 2, -70); g.bezierCurveTo(34, -70, 38, -46, 25, -35); g.quadraticCurveTo(14, -42, -2, -38); g.quadraticCurveTo(-9, -34, -12, -26); g.closePath(); }, hair); g.fillStyle = hi; for (const [x, y, q] of [[-18, -52, 4], [-4, -60, 4.6], [12, -58, 4], [-20, -36, 3.4], [22, -48, 3.4], [4, -49, 3.6]]) disc(g, x, y, q); }
    if (L.hair === 'buns') { blob(() => { g.moveTo(-23.5, -18); g.bezierCurveTo(-27, -53, 25, -59, 26, -31); g.quadraticCurveTo(22, -33, 20, -33.5); g.quadraticCurveTo(10, -31, 0, -33.5); g.quadraticCurveTo(-7, -35, -9, -28); g.quadraticCurveTo(-13, -18, -17, -12); g.closePath(); }, hair); g.strokeStyle = hi; g.lineWidth = 2; g.beginPath(); g.moveTo(3, -47); g.lineTo(2, -36); g.moveTo(12, -46); g.lineTo(12, -35); g.moveTo(-8, -46); g.lineTo(-12, -33); g.stroke(); }
    if (L.band) { g.beginPath(); g.moveTo(-22.5, -32); g.quadraticCurveTo(2, -42, 25, -35); g.strokeStyle = LINE; g.lineWidth = 9.4; g.lineCap = 'butt'; g.stroke(); g.strokeStyle = L.band; g.lineWidth = 6; g.stroke(); g.lineCap = 'round'; }
    if (m === 'shock' || extra.sweat) { g.fillStyle = '#8fe0ff'; g.beginPath(); g.moveTo(-24, -44); g.quadraticCurveTo(-31, -35, -26, -33); g.quadraticCurveTo(-20, -34, -24, -44); g.fill(); }
  }
  function drawPlayer(g, p, G0, o = {}) {
    const s = S(p), pose = o.pose || p.pose; if (!pose) return; const b = G0.ball, face = o.face || p.face;
    g.save(); g.translate(o.x ?? p.x, o.y ?? p.y); if (o.scale) g.scale(o.scale, o.scale);
    const sq = o.pose ? 0 : p.squash; g.scale(face * s * (1 + sq * 0.16), s * (1 - sq * 0.16));
    const flip = o.pose ? o.flip || 0 : p.state === 'leap' ? clamp(p.t / p.time, 0, 1) * TAU : 0; if (flip) { g.translate(0, -62); g.rotate(flip); g.translate(0, 62); }
    if (has(p, 'ghost') && !o.pose) g.globalAlpha = 0.45 + Math.sin(G0.t * 7) * 0.1;
    drawBody(g, p.c, pose, o.mood || p.mood, { face, blink: p.blink < 0, lx: (b.x - p.x) * face / 160, ly: (b.y - (p.y - 95 * s)) / 130, sway: clamp(p.vx * face / 300, -0.6, 1), between: o.between });
    g.restore();
  }
  function drawBall(g, x, y, rot, r = BALL_R, fire) {
    g.save(); g.translate(x, y); g.fillStyle = LINE; disc(g, 0, 0, r + 2);
    const c = g.createRadialGradient(-4, -5, 1, 0, 0, r * 1.15); c.addColorStop(0, fire ? '#fff3b0' : '#ffab57'); c.addColorStop(0.55, fire ? '#ffb01f' : '#ee7a22'); c.addColorStop(1, fire ? '#f2541b' : '#b9490f'); g.fillStyle = c; disc(g, 0, 0, r); g.rotate(rot);
    g.strokeStyle = '#4a1d0c'; g.lineWidth = 1.7; g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.moveTo(0, -r); g.lineTo(0, r); g.stroke(); g.beginPath(); g.arc(-r * 1.25, 0, r * 0.95, -0.85, 0.85); g.stroke(); g.beginPath(); g.arc(r * 1.25, 0, r * 0.95, Math.PI - 0.85, Math.PI + 0.85); g.stroke(); g.restore();
  }

  /* ---------- What the courts look like ----------
     Each place is painted once and kept (cached), with the floor and lines for this court's length. The people at the side
     are strips of their own, so they can jump. SIDE is how much there is to see beyond each end of the court. */
  const SIDE = 130, WIDE = COURT + SIDE * 2, BACK = 352; // BACK: where the floor meets what is behind it.
  // A fixed set of dice, so a place looks the same every time it is painted.
  function dice(seed) { let s = seed; return (a = 0, b = 1) => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return a + (s / 0x7fffffff) * (b - a); }; }
  const SKINS = ['#f1c6a2', '#d99e73', '#a86c44', '#7a4a2e', '#523020'], SHIRTS = ['#e9e4f5', '#5a6cc9', '#c94f6d', '#e3a93c', '#3f9c8c', '#7d5bc0', '#39405f'];
  function fade(g, y0, y1, stops) { const c = g.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => c.addColorStop(i / (stops.length - 1), s)); g.fillStyle = c; g.fillRect(0, Math.min(y0, y1), WIDE, Math.abs(y1 - y0)); }
  function glow(g, x, y, r, col, k = 1) { const c = g.createRadialGradient(x, y, 0, x, y, r); c.addColorStop(0, col); c.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = k; g.fillStyle = c; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); }
  const shape = (g, pts, col) => { g.fillStyle = col; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
  function ridge(g, r, y, h, step, col, base = BACK) { g.fillStyle = col; g.beginPath(); g.moveTo(0, base); let x = 0, up = false; while (x < WIDE + step) { g.lineTo(x, y - (up ? r(h * 0.5, h) : r(0, h * 0.35))); x += r(step * 0.6, step * 1.3); up = !up; } g.lineTo(WIDE, base); g.fill(); }

  function fan(g, r, x, y, s, a, b, wear) {
    const shirt = r() < 0.55 ? (x < WIDE / 2 ? a : b) : SHIRTS[Math.floor(r(0, SHIRTS.length))], sk = SKINS[Math.floor(r(0, 5))], up = r() < 0.3, suit = wear === 'helmet';
    g.fillStyle = suit ? '#dfe4ee' : shirt; g.beginPath(); g.moveTo(x - 13 * s, y + 60 * s); g.lineTo(x - 13 * s, y + 30 * s); g.quadraticCurveTo(x - 14 * s, y + 9 * s, x, y + 8 * s); g.quadraticCurveTo(x + 14 * s, y + 9 * s, x + 13 * s, y + 30 * s); g.lineTo(x + 13 * s, y + 60 * s); g.fill();
    if (up) { g.strokeStyle = suit ? '#c6cddb' : wear === 'hat' ? shirt : sk; g.lineWidth = 4.6 * s; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 10 * s, y + 13 * s); g.lineTo(x - 15 * s, y - 9 * s); if (r() < 0.6) { g.moveTo(x + 10 * s, y + 13 * s); g.lineTo(x + 14 * s, y - 10 * s); } g.stroke(); }
    if (suit) { g.fillStyle = shirt; g.fillRect(x - 8 * s, y + 18 * s, 16 * s, 5 * s); g.fillStyle = '#eef2f8'; disc(g, x, y - 1 * s, 11 * s); g.fillStyle = '#27325c'; oval(g, x, y, 8 * s, 7 * s); g.fill(); g.fillStyle = 'rgba(255,255,255,0.6)'; oval(g, x - 3 * s, y - 3 * s, 2.4 * s, 1.6 * s); g.fill(); return; }
    g.fillStyle = sk; disc(g, x, y, 8 * s); g.fillStyle = ['#1c1416', '#3a2416', '#7a5230', '#d8b25e', '#2b2b38'][Math.floor(r(0, 5))]; g.beginPath(); g.arc(x, y - 1.5 * s, 8.4 * s, Math.PI * 0.98, TAU * 1.01); g.fill();
    if (wear === 'hat') { g.fillStyle = shirt; g.beginPath(); g.arc(x, y - 2.5 * s, 8.8 * s, Math.PI, TAU); g.fill(); g.fillStyle = '#ffffff'; g.fillRect(x - 9 * s, y - 4 * s, 18 * s, 3.4 * s); disc(g, x, y - 12 * s, 2.8 * s); g.fillStyle = light(shirt, 0.3); g.fillRect(x - 8 * s, y + 7 * s, 16 * s, 4.6 * s); }
    else if (r() < 0.13) { g.fillStyle = shirt; g.fillRect(x - 8.6 * s, y - 4.6 * s, 17.2 * s, 3.2 * s); }
  }

  /* The backgrounds. Each paints from the top down to BACK. a and b: the colours of the two teams. */
  const SCENES = {
    arena(g, r, a, b, A0, B0) {
      fade(g, 0, BACK, ['#0b0820', '#1c1546', '#2c1f5c']);
      // Upper stands: rows of tiny heads in the dark, with a few phones shining.
      for (let row = 0; row < 7; row++) { const y = 92 + row * 13; g.fillStyle = mix('#19123c', '#2a1f58', row / 7); g.fillRect(0, y, WIDE, 13); for (let x = 5; x < WIDE; x += 11) { const t = x + r(-2, 2); g.fillStyle = mix('#3a2f70', r() < 0.5 ? (x < WIDE / 2 ? a : b) : '#8a7ac0', r(0.05, 0.4)); disc(g, t, y + 6, 3.9); if (r() < 0.018) { g.fillStyle = '#e8f3ff'; g.fillRect(t - 1.2, y + 1, 3, 4.6); } } }
      // The ribbon of lights between the two stands.
      g.fillStyle = '#0a0718'; g.fillRect(0, 185, WIDE, 22); for (let i = 0; i < 2; i++) { const c = g.createLinearGradient(i * WIDE / 2, 0, (i + 1) * WIDE / 2, 0), t = i ? b : a; c.addColorStop(i ? 0 : 1, dark(t, 0.75)); c.addColorStop(i ? 1 : 0, dark(t, 0.15)); g.fillStyle = c; g.fillRect(i * WIDE / 2, 187, WIDE / 2, 18); }
      g.globalAlpha = 0.85; for (let i = 0; i < 6; i++) { const left = i < 3, t = left ? A0 : B0; word(g, t.team.toUpperCase(), 110 + i * 200 + (left ? -10 : 10), 196.5, 12, '#fff', { line: 0 }); } g.globalAlpha = 1;
      // Lower stands, behind the two rows that move.
      fade(g, 207, BACK, ['#1a1340', '#33246a']);
      for (let row = 0; row < 3; row++) for (let x = 6 + (row % 2) * 11; x < WIDE; x += 22) fan(g, r, x + r(-3, 3), 219 + row * 20, 0.86, dark(a, 0.3), dark(b, 0.3));
      g.fillStyle = 'rgba(16,9,44,0.5)'; g.fillRect(0, 207, WIDE, BACK - 207);
      // Roof beams and lamps, with their light falling down on the court.
      g.strokeStyle = '#2d2558'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 30); g.lineTo(WIDE, 30); g.moveTo(0, 52); g.lineTo(WIDE, 52); for (let x = 0; x < WIDE; x += 44) { g.moveTo(x, 30); g.lineTo(x + 22, 52); g.lineTo(x + 44, 30); } g.stroke();
      for (let i = 0; i < 6; i++) { const x = 110 + i * (WIDE - 220) / 5; lamp(g, x, 58, 'rgba(190,190,255,0.2)', 'rgba(200,205,255,0.35)'); g.fillStyle = '#fff'; rr(g, x - 13, 52, 26, 8, 3); g.fill(); }
    },

    street(g, r, a, b) {
      fade(g, 0, 270, ['#3f9fe0', '#7cc6f0', '#d9f0fb']); glow(g, 960, 60, 210, 'rgba(255,240,190,0.95)'); g.fillStyle = '#fffbe6'; disc(g, 960, 60, 30);
      for (const [x, y, s] of [[180, 62, 1], [520, 40, 0.8], [760, 92, 1.1], [1120, 116, 0.8]]) { g.fillStyle = 'rgba(255,255,255,0.85)'; for (const [dx, dy, q] of [[-34, 4, 17], [-12, -8, 23], [16, -4, 20], [38, 5, 14]]) disc(g, x + dx * s, y + dy * s, q * s); rr(g, x - 50 * s, y + 4 * s, 102 * s, 16 * s, 8 * s); g.fill(); }
      // Far blocks, then a street of brick houses with windows, ladders and a water tower.
      for (let x = -10; x < WIDE; x += 58) { const h = r(60, 130); g.fillStyle = mix('#9ccbe6', '#7fb2d4', r()); g.fillRect(x, 262 - h, 60, h + 40); }
      const walls = ['#b5533c', '#d8a05a', '#8d4a4a', '#c97b52', '#5e7d8c', '#a8503f', '#d9b98a']; let x = -14, n = 0;
      while (x < WIDE) {
        const w = r(130, 186), h = r(112, 186), y = 300 - h, col = walls[n++ % walls.length]; g.fillStyle = col; g.fillRect(x, y, w, h + 60); g.fillStyle = dark(col, 0.28); g.fillRect(x - 3, y - 7, w + 6, 11); g.fillRect(x + w - 9, y, 9, h + 60);
        g.fillStyle = 'rgba(60,20,20,0.12)'; for (let q = y + 8; q < 330; q += 8) for (let u = x + ((q - y) % 16 ? 0 : 9); u < x + w - 12; u += 18) if (r() < 0.45) g.fillRect(u, q, 15, 5);
        const cols = Math.floor((w - 16) / 34); for (let c = 0; c < cols; c++) for (let q = y + 20; q < 262; q += 42) { const u = x + 13 + c * ((w - 26) / cols); g.fillStyle = light(col, 0.45); g.fillRect(u - 2, q - 2, 24, 31); g.fillStyle = r() < 0.2 ? '#ffe9a8' : '#33506b'; g.fillRect(u, q, 20, 25); g.fillStyle = 'rgba(190,230,255,0.45)'; g.beginPath(); g.moveTo(u, q + 14); g.lineTo(u + 12, q); g.lineTo(u + 19, q); g.lineTo(u, q + 22); g.fill(); g.fillStyle = light(col, 0.45); g.fillRect(u - 3, q + 26, 26, 4); }
        if (n % 3 === 1) { const u = x + w * 0.5; g.fillStyle = '#6b4a35'; g.fillRect(u - 16, y - 44, 32, 28); shape(g, [[u - 20, y - 43], [u, y - 58], [u + 20, y - 43]], '#54382a'); g.strokeStyle = '#54382a'; g.lineWidth = 3; g.beginPath(); g.moveTo(u - 13, y - 17); g.lineTo(u - 16, y - 6); g.moveTo(u + 13, y - 17); g.lineTo(u + 16, y - 6); g.stroke(); }
        x += w;
      }
      // Trees, and the wall painting behind the fence.
      for (const q of [70, 398, 838, 1160]) { g.fillStyle = '#5b3b28'; g.fillRect(q - 5, 236, 10, 90); for (const [dx, dy, s] of [[-24, 6, 23], [0, -16, 30], [25, 4, 24], [2, 14, 26]]) { g.fillStyle = dx > 10 ? '#58a845' : '#3f8c3c'; disc(g, q + dx, 226 + dy, s); } }
      g.fillStyle = '#e9e2d4'; g.fillRect(0, 284, WIDE, 70); g.fillStyle = 'rgba(0,0,0,0.1)'; g.fillRect(0, 284, WIDE, 5);
      const paints = [a, '#ffc93c', b, '#2fb5a8', '#ff7a45', '#6b5be0']; for (let i = 0; i < 26; i++) { g.fillStyle = paints[i % 6]; g.globalAlpha = 0.75; const u = r(0, WIDE); shape(g, [[u, 354], [u + r(10, 50), 288], [u + r(60, 110), 288], [u + r(40, 90), 354]], paints[i % 6]); } g.globalAlpha = 1;
      for (const u of [250, 610, 970]) { g.save(); g.translate(u, 316); g.rotate(-0.05); word(g, u === 610 ? 'JURTU' : 'DUEL', 0, 0, 44, '#fff', { line: 9 }); g.restore(); }
      fence(g, 176, 'rgba(235,242,248,0.34)', '#7d8a99');
    },

    beach(g, r) {
      fade(g, 0, 268, ['#4a2a86', '#b0428f', '#ff7a5c', '#ffc862']); glow(g, WIDE / 2, 262, 330, 'rgba(255,190,90,0.75)'); g.fillStyle = '#fff1b8'; g.save(); g.beginPath(); g.rect(0, 0, WIDE, 268); g.clip(); disc(g, WIDE / 2, 262, 62); g.restore();
      for (const [x, y, w] of [[160, 96, 210], [420, 58, 150], [840, 78, 240], [1090, 134, 170], [300, 160, 180], [720, 150, 120]]) { g.fillStyle = 'rgba(255,214,196,0.4)'; rr(g, x - w / 2, y, w, 9, 5); g.fill(); rr(g, x - w / 3, y - 9, w * 0.55, 9, 5); g.fill(); }
      // The sea with the sun on it, an island and two boats.
      shape(g, [[0, 268], [60, 246], [150, 240], [210, 256], [262, 268]], '#7a3a78'); fade(g, 268, 326, ['#e8785e', '#a14a86', '#4c3f94']);
      for (let i = 0; i < 90; i++) { const y = 270 + r(0, 1) ** 1.4 * 52, near = (y - 268) / 58, x = WIDE / 2 + r(-1, 1) * (70 + near * 90); g.fillStyle = 'rgba(255,226,150,' + r(0.3, 0.85).toFixed(2) + ')'; g.fillRect(x - 10 - near * 12, y, 20 + near * 26, 1.6 + near * 1.6); }
      for (let i = 0; i < 70; i++) { const y = 272 + r(0, 50), x = r(0, WIDE); g.fillStyle = 'rgba(255,205,190,0.22)'; g.fillRect(x, y, r(14, 46), 1.8); }
      for (const [x, s, col] of [[880, 1, '#fff3da'], [1010, 0.7, '#ffd2a8']]) { g.save(); g.translate(x, 276); g.scale(s, s); shape(g, [[-22, 0], [22, 0], [14, 9], [-14, 9]], '#4a2350'); shape(g, [[-2, -4], [-2, -46], [22, -4]], col); shape(g, [[-6, -4], [-6, -36], [-20, -4]], light(col, 0.4)); g.restore(); }
      fade(g, 324, BACK, ['#f0c084', '#e8b173']); g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 3; g.beginPath(); for (let x = 0; x <= WIDE; x += 20) g.lineTo(x, 325 + Math.sin(x * 0.03) * 2.6); g.stroke();
      // Palms, and lights hung between them.
      const tops = [[64, 128], [330, 170], [890, 170], [1156, 122]];
      g.strokeStyle = 'rgba(60,24,60,0.8)'; g.lineWidth = 1.6; for (let i = 0; i < 3; i++) { const [x0, y0] = tops[i], [x1, y1] = tops[i + 1]; g.beginPath(); g.moveTo(x0, y0 + 40); g.quadraticCurveTo((x0 + x1) / 2, Math.max(y0, y1) + 96, x1, y1 + 40); g.stroke(); const n = Math.round((x1 - x0) / 38); for (let k = 1; k < n; k++) { const t = k / n, x = lerp(x0, x1, t), y = (1 - t) ** 2 * (y0 + 40) + 2 * t * (1 - t) * (Math.max(y0, y1) + 96) + t * t * (y1 + 40); glow(g, x, y + 5, 15, 'rgba(255,220,130,0.8)'); g.fillStyle = '#fff3c4'; disc(g, x, y + 5, 3.4); } }
      tops.forEach(([x, y], i) => palm(g, x, y, i % 2 ? 1 : -1, i === 0 || i === 3 ? 1.15 : 0.85));
      for (const [x, col] of [[212, '#ff5f7a'], [236, '#3fd0c4'], [986, '#ffd23f'], [1012, '#5a7dff']]) { g.save(); g.translate(x, 330); g.rotate(x % 3 ? 0.07 : -0.06); g.fillStyle = LINE; oval(g, 0, -34, 11.5, 45); g.fill(); g.fillStyle = col; oval(g, 0, -34, 9, 42); g.fill(); g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(-1.6, -74, 3.2, 80); g.restore(); }
    },

    roof(g, r, a, b) {
      fade(g, 0, 300, ['#0b0a2a', '#2a1660', '#8a2c86', '#ff6f7d']); for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(255,255,255,' + r(0.25, 0.9).toFixed(2) + ')'; disc(g, r(0, WIDE), r(0, 130), r(0.5, 1.4)); }
      glow(g, 236, 74, 120, 'rgba(255,236,200,0.5)'); g.fillStyle = '#fff2d8'; disc(g, 236, 74, 32); g.fillStyle = 'rgba(224,196,170,0.55)'; disc(g, 226, 66, 7); disc(g, 246, 84, 5); disc(g, 244, 62, 3.6);
      // Two rows of towers with lit windows.
      for (const [base, lo, hi, w0, w1, col, win] of [[330, 110, 214, 40, 78, '#4a2470', 0.32], [352, 60, 172, 58, 112, '#1b1440', 0.42]]) { let x = -10; while (x < WIDE) { const w = r(w0, w1), h = r(lo, hi), y = base - h; g.fillStyle = col; g.fillRect(x, y, w, h + 30); if (r() < 0.4) { g.fillRect(x + w / 2 - 2, y - 26, 4, 26); g.fillStyle = '#ff5a6e'; disc(g, x + w / 2, y - 27, 3); } else if (r() < 0.4) { g.fillStyle = col; g.fillRect(x + w * 0.2, y - 12, w * 0.6, 12); } for (let q = y + 9; q < base - 8; q += 13) for (let u = x + 7; u < x + w - 9; u += 12) if (r() < win) { g.fillStyle = pickOf(r, ['#ffd98a', '#ffb765', '#8fe3ff', '#ffe9c0']); g.globalAlpha = r(0.45, 0.95); g.fillRect(u, q, 6, 7); g.globalAlpha = 1; } x += w + r(-2, 5); } }
      neon(g, 'JURTU', WIDE / 2, 150, 66, '#ff4fc3'); neon(g, '24/7 HOOPS', 432, 212, 27, '#46f0ff'); neon(g, 'DUNK!', 776, 206, 34, '#ffe14d');
      g.save(); g.shadowColor = '#ff9a3c'; g.shadowBlur = 16; g.strokeStyle = '#ffc07a'; g.lineWidth = 3.4; for (let i = 0; i < 2; i++) { g.beginPath(); g.arc(860, 200, 22, 0, TAU); g.moveTo(838, 200); g.lineTo(882, 200); g.moveTo(860, 178); g.lineTo(860, 222); g.moveTo(844, 185); g.quadraticCurveTo(856, 200, 844, 215); g.moveTo(876, 185); g.quadraticCurveTo(864, 200, 876, 215); g.stroke(); } g.restore();
      fade(g, 296, BACK, ['#29245a', '#1a1640']); g.fillStyle = '#3b3478'; g.fillRect(0, 292, WIDE, 7); for (let x = 0; x < WIDE; x += 61) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x, 299, 3, 60); }
      fence(g, 236, 'rgba(150,170,255,0.2)', '#4b4a92'); glow(g, 0, 320, 260, mixGlow(a), 0.5); glow(g, WIDE, 320, 260, mixGlow(b), 0.5);
    },

    ice(g, r) {
      fade(g, 0, 270, ['#0c1a44', '#1f4a86', '#6fb0da', '#e4f4fb']); for (let i = 0; i < 80; i++) { g.fillStyle = 'rgba(255,255,255,' + r(0.2, 0.9).toFixed(2) + ')'; disc(g, r(0, WIDE), r(0, 110), r(0.5, 1.3)); }
      // Northern lights: curtains of short bright lines.
      g.save(); g.globalCompositeOperation = 'lighter'; for (const [y0, amp, h, col, ph] of [[96, 26, 86, '70,255,170', 0], [70, 20, 70, '90,200,255', 2], [122, 18, 60, '190,110,255', 4]]) for (let x = 0; x < WIDE; x += 5) { const y = y0 + Math.sin(x * 0.0085 + ph) * amp + Math.sin(x * 0.021 + ph * 2) * amp * 0.4, k = 0.13 + 0.11 * Math.sin(x * 0.05 + ph) * Math.sin(x * 0.013), c = g.createLinearGradient(0, y - h, 0, y + 14); c.addColorStop(0, `rgba(${col},0)`); c.addColorStop(0.8, `rgba(${col},${Math.max(0.02, k * 1.5).toFixed(3)})`); c.addColorStop(1, `rgba(${col},0)`); g.fillStyle = c; g.fillRect(x, y - h, 6, h + 14); } g.restore();
      // Mountains with snow on top, pines, a small cabin.
      for (const [x, y, w, col, snow] of [[150, 128, 230, '#5d86b4', '#eef8ff'], [430, 160, 200, '#6b94c0', '#f4fbff'], [720, 112, 270, '#5580ae', '#eef8ff'], [1010, 150, 220, '#6790bd', '#f4fbff'], [1210, 124, 200, '#5d86b4', '#eef8ff']]) { shape(g, [[x - w, 300], [x, y], [x + w, 300]], col); shape(g, [[x, y], [x + w, 300], [x + w * 0.35, 300]], dark(col, 0.14)); const k = 0.36; shape(g, [[x, y], [x + w * k, y + (300 - y) * k], [x + w * 0.2, y + (300 - y) * 0.27], [x + w * 0.06, y + (300 - y) * 0.4], [x - w * 0.1, y + (300 - y) * 0.27], [x - w * 0.24, y + (300 - y) * 0.42], [x - w * k, y + (300 - y) * k]], snow); }
      fade(g, 286, BACK, ['#dcedf8', '#f6fbff']); for (let i = 0; i < 46; i++) { const x = i * 27 + r(-9, 9), s = r(0.7, 1.35), y = 306 + r(-6, 8); pine(g, x, y, s, i % 3 ? '#2d5a66' : '#23495a'); }
      g.save(); g.translate(616, 306); shape(g, [[-46, 0], [-46, -38], [46, -38], [46, 0]], '#7a4a30'); g.fillStyle = 'rgba(40,18,10,0.3)'; for (let q = -32; q < 0; q += 8) g.fillRect(-46, q, 92, 2); shape(g, [[-58, -36], [0, -76], [58, -36]], '#f7fcff'); shape(g, [[-42, -38], [0, -66], [42, -38]], '#643a26'); g.fillStyle = '#ffd77a'; g.fillRect(-32, -29, 17, 15); g.fillRect(15, -29, 17, 15); g.fillStyle = '#4a2a1c'; g.fillRect(-8, -26, 16, 26); g.restore(); glow(g, 592, 284, 40, 'rgba(255,200,90,0.5)'); glow(g, 640, 284, 40, 'rgba(255,200,90,0.5)');
      g.fillStyle = '#ffffff'; for (let x = 0; x < WIDE; x += 54) { oval(g, x + r(-8, 8), 344, r(34, 52), r(14, 22)); g.fill(); } g.fillStyle = 'rgba(140,185,220,0.35)'; for (let x = 20; x < WIDE; x += 54) { oval(g, x, 354, 40, 9); g.fill(); }
    },

    gym(g, r, a, b, A0, B0) {
      fade(g, 0, BACK, ['#d9c49a', '#e8d6ac', '#c9b183']); g.fillStyle = '#4e7a5a'; g.fillRect(0, 214, WIDE, BACK - 214); g.fillStyle = '#f3e7c6'; g.fillRect(0, 210, WIDE, 5); g.fillStyle = 'rgba(80,50,20,0.1)'; for (let y = 0; y < 210; y += 14) for (let x = (y % 28 ? 0 : 20); x < WIDE; x += 40) { g.fillRect(x, y, 38, 1.6); g.fillRect(x, y, 1.6, 14); }
      // The roof, tall windows with the sun coming in, a scoreboard and the banners of the teams.
      g.fillStyle = '#6b4630'; g.fillRect(0, 0, WIDE, 20); for (let x = 30; x < WIDE; x += 145) { g.fillStyle = '#7d5338'; g.fillRect(x - 8, 0, 16, 214); g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(x + 4, 0, 4, 214); }
      const wins = [102, 247, 827, 972, 1117]; for (const x of wins) { g.fillStyle = '#6b4630'; rr(g, x - 46, 44, 92, 98, 8); g.fill(); const c = g.createLinearGradient(0, 48, 0, 138); c.addColorStop(0, '#bfe7ff'); c.addColorStop(1, '#fff6d8'); g.fillStyle = c; g.fillRect(x - 40, 50, 80, 86); g.fillStyle = '#6b4630'; for (const q of [-14, 12]) g.fillRect(x + q, 50, 3, 86); g.fillRect(x - 40, 78, 80, 3); g.fillRect(x - 40, 106, 80, 3); }
      g.save(); g.globalCompositeOperation = 'lighter'; for (const x of wins) { const c = g.createLinearGradient(x, 60, x - 110, BACK); c.addColorStop(0, 'rgba(255,240,190,0.34)'); c.addColorStop(1, 'rgba(255,240,190,0)'); g.fillStyle = c; g.beginPath(); g.moveTo(x - 40, 50); g.lineTo(x + 40, 50); g.lineTo(x - 60, BACK); g.lineTo(x - 200, BACK); g.fill(); } g.restore();
      [[393, a, A0], [500, '#ffc93c', null], [720, b, B0]].forEach(([x, col, t]) => { shape(g, [[x - 34, 52], [x + 34, 52], [x + 34, 146], [x, 164], [x - 34, 146]], LINE); shape(g, [[x - 31, 54], [x + 31, 54], [x + 31, 144], [x, 160], [x - 31, 144]], col); word(g, t ? t.short : 'CUP', x, 84, t ? 17 : 24, '#fff'); if (t) word(g, t.num, x, 116, 34, '#fff'); else star(g, x, 118, 17, '#fff'); });
      g.fillStyle = LINE; rr(g, 548, 42, 126, 78, 9); g.fill(); g.fillStyle = '#27223c'; rr(g, 552, 46, 118, 70, 7); g.fill(); word(g, 'HOME', 582, 60, 12, '#ffd98a', { line: 0 }); word(g, 'AWAY', 640, 60, 12, '#ffd98a', { line: 0 }); word(g, '21', 582, 86, 36, '#ff5a4a', { line: 0 }); word(g, '21', 640, 86, 36, '#ff5a4a', { line: 0 });
      // Wooden benches in steps.
      for (let i = 0; i < 5; i++) { const y = 236 + i * 23; g.fillStyle = mix('#8a5a35', '#b87a45', i / 5); g.fillRect(0, y, WIDE, 9); g.fillStyle = mix('#3e2818', '#54361f', i / 5); g.fillRect(0, y + 9, WIDE, 14); }
      for (let row = 0; row < 2; row++) for (let x = 14 + row * 12; x < WIDE; x += 40) if (r() < 0.7) fan(g, r, x + r(-8, 8), 224 + row * 23, 0.84, dark(a, 0.2), dark(b, 0.2));
    },

    moon(g, r, a, b) {
      fade(g, 0, BACK, ['#05040d', '#0f0c26', '#251d4a']); for (let i = 0; i < 230; i++) { g.fillStyle = 'rgba(255,255,255,' + r(0.25, 1).toFixed(2) + ')'; disc(g, r(0, WIDE), r(0, 290), r(0.4, 1.7)); } glow(g, 380, 90, 260, 'rgba(110,60,200,0.35)'); glow(g, 1080, 160, 240, 'rgba(40,120,200,0.25)');
      // The Earth.
      glow(g, 860, 112, 150, 'rgba(90,170,255,0.55)'); g.save(); g.beginPath(); g.arc(860, 112, 70, 0, TAU); g.clip(); let c = g.createRadialGradient(836, 88, 8, 860, 112, 74); c.addColorStop(0, '#8fdcff'); c.addColorStop(0.6, '#2f8fe0'); c.addColorStop(1, '#124a94'); g.fillStyle = c; g.fillRect(780, 30, 160, 160); g.fillStyle = '#4fb56a'; for (const [x, y, w, h, t] of [[828, 88, 28, 17, 0.4], [846, 122, 15, 24, -0.2], [894, 96, 20, 28, 0.3], [886, 150, 24, 10, 0], [806, 128, 12, 15, 0]]) { oval(g, x, y, w, h, t); g.fill(); } g.fillStyle = 'rgba(255,255,255,0.75)'; for (const [x, y, w] of [[850, 66, 30], [878, 126, 34], [818, 108, 22], [852, 158, 32]]) { oval(g, x, y, w, 4.6, -0.16); g.fill(); } c = g.createRadialGradient(832, 86, 50, 832, 86, 112); c.addColorStop(0, 'rgba(4,8,40,0)'); c.addColorStop(1, 'rgba(4,8,40,0.75)'); g.fillStyle = c; g.fillRect(780, 30, 160, 160); g.restore();
      // Hills of dust with craters, glass domes and a rocket.
      ridge(g, r, 268, 60, 90, '#4b4668'); ridge(g, r, 296, 40, 120, '#6b6688'); for (let i = 0; i < 24; i++) { const x = r(0, WIDE), y = r(302, 344), w = r(12, 36); g.fillStyle = 'rgba(40,34,66,0.5)'; oval(g, x, y, w, w * 0.24); g.fill(); g.fillStyle = 'rgba(200,198,226,0.35)'; oval(g, x, y + w * 0.16, w * 0.9, w * 0.12); g.fill(); }
      for (const [x, s] of [[250, 1], [1010, 0.86], [384, 0.56]]) { g.save(); g.translate(x, 316); g.scale(s, s); g.fillStyle = '#c4cadb'; rr(g, -92, -22, 184, 28, 6); g.fill(); c = g.createLinearGradient(-80, -100, 80, -20); c.addColorStop(0, 'rgba(190,240,255,0.75)'); c.addColorStop(1, 'rgba(70,120,200,0.4)'); g.fillStyle = c; g.beginPath(); g.arc(0, -22, 80, Math.PI, TAU); g.fill(); g.strokeStyle = '#eef3ff'; g.lineWidth = 3; g.beginPath(); g.arc(0, -22, 80, Math.PI, TAU); g.moveTo(0, -102); g.lineTo(0, -22); for (const q of [38, 66]) { g.moveTo(-q, -22 - Math.sqrt(6400 - q * q)); g.lineTo(-q, -22); g.moveTo(q, -22 - Math.sqrt(6400 - q * q)); g.lineTo(q, -22); } g.stroke(); g.fillStyle = '#ffe08a'; for (let q = -72; q <= 72; q += 24) g.fillRect(q - 6, -14, 12, 9); for (let q = 0; q < 5; q++) { g.fillStyle = '#4fae62'; disc(g, -44 + q * 22, -28, 11); } g.restore(); }
      g.save(); g.translate(1140, 322); shape(g, [[-34, 0], [-14, -40], [-14, 0]], '#e0455a'); shape(g, [[34, 0], [14, -40], [14, 0]], '#e0455a'); g.fillStyle = '#f2f5fb'; g.beginPath(); g.moveTo(-19, -4); g.quadraticCurveTo(-26, -84, 0, -132); g.quadraticCurveTo(26, -84, 19, -4); g.fill(); g.fillStyle = '#e0455a'; g.beginPath(); g.moveTo(-13, -102); g.quadraticCurveTo(-7, -120, 0, -132); g.quadraticCurveTo(7, -120, 13, -102); g.fill(); g.fillStyle = '#5a6a94'; disc(g, 0, -72, 10); g.fillStyle = '#9be6ff'; disc(g, 0, -72, 7); g.restore();
      g.save(); g.translate(610, 312); g.strokeStyle = '#dfe4ee'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 6); g.lineTo(0, -66); g.stroke(); shape(g, [[0, -66], [46, -66], [46, -38], [0, -38]], '#ff6a2b'); word(g, 'JURTU', 23, -51, 14, '#fff', { line: 0 }); g.restore();
    },
  };
  const pickOf = (r, list) => list[Math.floor(r(0, list.length))];
  const mixGlow = (c) => mix(c, '#000000', 0.35);
  function lamp(g, x, y, beam, halo) { g.save(); g.globalCompositeOperation = 'lighter'; let c = g.createLinearGradient(0, y - 2, 0, 400); c.addColorStop(0, beam); c.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = c; g.beginPath(); g.moveTo(x - 14, y); g.lineTo(x + 14, y); g.lineTo(x + 120, 400); g.lineTo(x - 120, 400); g.fill(); c = g.createRadialGradient(x, y, 2, x, y, 46); c.addColorStop(0, 'rgba(255,255,255,0.9)'); c.addColorStop(0.25, halo); c.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = c; g.fillRect(x - 50, y - 50, 100, 100); g.restore(); }
  function fence(g, y, wire, post) {
    g.save(); g.beginPath(); g.rect(0, y, WIDE, BACK - y); g.clip(); g.strokeStyle = wire; g.lineWidth = 1.3; g.beginPath(); const h = BACK - y; for (let x = -h; x < WIDE; x += 13) { g.moveTo(x, y); g.lineTo(x + h, BACK); g.moveTo(x + h, y); g.lineTo(x, BACK); } g.stroke(); g.restore();
    g.fillStyle = post; g.fillRect(0, y - 3, WIDE, 5); for (let x = 35; x < WIDE; x += 115) { g.fillStyle = post; g.fillRect(x - 3, y - 9, 6, BACK - y + 9); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x - 3, y - 9, 2, BACK - y + 9); }
  }
  function palm(g, x, y, side, s) {
    g.save(); g.translate(x, y); g.lineCap = 'round'; for (const [w, col] of [[13 * s, '#2e1436'], [8 * s, '#6b3850']]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(side * 16, 226); g.quadraticCurveTo(side * -14, 110, 0, 0); g.stroke(); }
    for (let i = 0; i < 8; i++) { const a = -Math.PI * 0.5 + (i - 3.5) * 0.52, l = (74 + (i % 2) * 14) * s, ex = Math.cos(a) * l, ey = Math.sin(a) * l * 0.55 + 34 * s; g.fillStyle = i % 2 ? '#2a5a4a' : '#1f4640'; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(ex * 0.5, ey - 46 * s, ex, ey); g.quadraticCurveTo(ex * 0.5, ey - 22 * s, 0, 5); g.fill(); }
    g.fillStyle = '#5a2c2c'; disc(g, -5 * s, 6 * s, 5.4 * s); disc(g, 6 * s, 8 * s, 5.4 * s); g.restore();
  }
  function pine(g, x, y, s, col) { g.fillStyle = '#5b3b2c'; g.fillRect(x - 3 * s, y - 4, 6 * s, 14); for (let i = 0; i < 3; i++) { const w = (24 - i * 5) * s, t = y - i * 15 * s; shape(g, [[x - w, t], [x, t - 28 * s], [x + w, t]], col); shape(g, [[x - w * 0.55, t - 13 * s], [x, t - 28 * s], [x + w * 0.55, t - 13 * s], [x + w * 0.2, t - 10 * s], [x - w * 0.2, t - 11 * s]], '#f2faff'); } }
  function star(g, x, y, r, col) { g.fillStyle = col; g.beginPath(); for (let q = 0; q < 10; q++) { const t = q / 10 * TAU - Math.PI / 2, k = q % 2 ? r * 0.44 : r; g.lineTo(x + Math.cos(t) * k, y + Math.sin(t) * k); } g.closePath(); g.fill(); }
  function neon(g, t, x, y, px, col) { g.save(); g.font = px + 'px "Lilita One", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = px * 0.5; g.lineWidth = px * 0.075; g.strokeText(t, x, y); g.strokeText(t, x, y); g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = px * 0.028; g.strokeText(t, x, y); g.restore(); }

  /* The floors. ground: colours from far to near. paint: how the area under the hoop is coloured. line: the lines.
     crowd: how full the side is, and what they wear. wall: the low wall along the court. night: how dark the people are. */
  const FLOORS = {
    arena: { ground: ['#b9713a', '#d98f4e', '#eeb06c'], tex: 'wood', paint: 0.88, line: '#fff8ee', mid: '#231750', shine: 0.2, edge: 'rgba(20,8,40,0.6)', wall: ['#0c0820', '#231750'], rows: 2, full: 1, night: 'rgba(15,8,42,0.42)' },
    street: { ground: ['#4d8f8a', '#58a39c', '#6cbab0'], tex: 'asphalt', paint: 0.85, line: '#ffffff', mid: '#f2a03d', shine: 0, edge: 'rgba(20,40,60,0.28)', wall: null, rows: 1, full: 0.42, night: 'rgba(214,236,248,0.2)' },
    beach: { ground: ['#dfa468', '#eebb7c', '#f8d397'], tex: 'sand', paint: 0.5, line: '#ffffff', mid: '#e58a5e', shine: 0.1, edge: 'rgba(90,30,90,0.3)', wall: null, rows: 1, full: 0.4, night: 'rgba(80,24,84,0.24)' },
    roof: { ground: ['#2b2a55', '#34336a', '#45427f'], tex: 'slabs', paint: 0.5, line: '#7df3ff', mid: '#ff4fc3', shine: 0.12, edge: 'rgba(10,6,34,0.55)', wall: ['#14102e', '#2c2566'], rows: 1, full: 0.4, night: 'rgba(12,8,44,0.36)', glow: true },
    ice: { ground: ['#9fcde6', '#b9e0f2', '#d8f1fb'], tex: 'ice', paint: 0.42, line: '#e2495d', mid: '#3f7fd0', shine: 0.32, edge: 'rgba(30,70,130,0.3)', wall: ['#f4f8fc', '#dbe9f5'], rows: 1, full: 0.45, wear: 'hat', night: 'rgba(16,40,90,0.16)' },
    gym: { ground: ['#c08a4a', '#d9a55f', '#ecc07a'], tex: 'wood', paint: 0.85, line: '#fff8ee', mid: '#4e7a5a', shine: 0.14, edge: 'rgba(60,34,14,0.4)', wall: ['#5c3a24', '#7a4f31'], rows: 1, full: 0.75, night: 'rgba(52,30,16,0.3)' },
    moon: { ground: ['#6a7090', '#7d84a6', '#9aa2c2'], tex: 'plates', paint: 0.75, line: '#fff2b0', mid: '#2b2f52', shine: 0.12, edge: 'rgba(8,6,26,0.5)', wall: ['#23264a', '#ffc21c'], rows: 1, full: 0.42, wear: 'helmet', night: 'rgba(10,8,34,0.24)' },
  };
  const persp = (x, y) => WIDE / 2 + (x - COURT / 2) * lerp(0.84, 1.1, (y - BACK) / (540 - BACK)); // Court x to picture x, at height y on the floor.
  function paintFloor(g, r, L, a, b) {
    fade(g, BACK, 540, L.ground); g.save(); g.beginPath(); g.rect(0, BACK, WIDE, 540 - BACK); g.clip();
    const quad = (x0, x1, y0, y1) => { g.beginPath(); g.moveTo(persp(x0, y0), y0); g.lineTo(persp(x1, y0), y0); g.lineTo(persp(x1, y1), y1); g.lineTo(persp(x0, y1), y1); g.closePath(); };
    const T0 = BACK + 14, T1 = 524, end = HOOPS[0].x - 88, deep = 540 - BACK; // T0 and T1: the far and the near side line. end: the line behind the hoop.
    // What the floor is made of.
    if (L.tex === 'wood') for (let i = 0; i < 74; i++) { const x = -260 + i * 20; g.fillStyle = r() < 0.5 ? 'rgba(90,40,10,' + r(0.02, 0.13).toFixed(3) + ')' : 'rgba(255,225,170,' + r(0.02, 0.14).toFixed(3) + ')'; quad(x, x + 20, BACK, 540); g.fill(); g.strokeStyle = 'rgba(80,35,10,0.2)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(persp(x, BACK), BACK); g.lineTo(persp(x, 540), 540); g.stroke(); }
    if (L.tex === 'asphalt') { g.fillStyle = '#6e7480'; g.fillRect(0, BACK, WIDE, deep); quad(end - 22, COURT - end + 22, BACK + 5, 534); g.fillStyle = '#3f827c'; g.fill(); quad(end, COURT - end, T0, T1); fadeIn(g, L.ground); g.fill(); for (let i = 0; i < 900; i++) { const y = BACK + r(0, 1) * deep; g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.13)'; g.fillRect(r(0, WIDE), y, 2.4, 1.3); } g.strokeStyle = 'rgba(20,50,50,0.28)'; g.lineWidth = 1.6; for (const [x, y] of [[300, 400], [760, 470], [1080, 392], [90, 480]]) { g.beginPath(); g.moveTo(x, y); for (let i = 1; i < 7; i++) g.lineTo(x + i * 15, y + r(-9, 9)); g.stroke(); } }
    if (L.tex === 'sand') { g.lineCap = 'round'; for (let i = 0; i < 230; i++) { const k = r(0, 1) ** 0.8, y = BACK + k * deep, w = 9 + k * 22, x = r(0, WIDE); g.lineWidth = 2 + k * 2.4; g.strokeStyle = 'rgba(176,102,54,0.2)'; g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x, y - 5 - k * 5, x + w, y); g.stroke(); g.strokeStyle = 'rgba(255,244,212,0.4)'; g.beginPath(); g.moveTo(x - w * 0.9, y + 3 + k); g.quadraticCurveTo(x, y - 2 - k * 4, x + w * 0.9, y + 3 + k); g.stroke(); } for (let i = 0; i < 700; i++) { const y = BACK + r(0, 1) * deep; g.fillStyle = r() < 0.5 ? 'rgba(150,80,40,0.2)' : 'rgba(255,248,220,0.5)'; g.fillRect(r(0, WIDE), y, 2, 1.3); } for (let i = 0; i < 34; i++) { const x = r(0, WIDE), y = r(BACK + 10, 530); g.fillStyle = 'rgba(150,84,44,0.22)'; oval(g, x, y, 8, 3); g.fill(); oval(g, x + 15, y + 5, 8, 3); g.fill(); } }
    if (L.tex === 'slabs' || L.tex === 'plates') { const plate = L.tex === 'plates', w = plate ? 96 : 120; for (let y0 = BACK, i = 0; y0 < 540; i++) { const y1 = y0 + 24 + i * 9; for (let x = -360; x < 1320; x += w) { quad(x, x + w, y0, Math.min(540, y1)); g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,' + r(0.02, 0.1).toFixed(3) + ')' : 'rgba(255,255,255,' + r(0.01, 0.07).toFixed(3) + ')'; g.fill(); g.strokeStyle = plate ? 'rgba(20,22,50,0.42)' : 'rgba(8,6,30,0.5)'; g.lineWidth = 1.6; g.stroke(); if (plate) { g.fillStyle = 'rgba(20,22,50,0.4)'; for (const [u, v] of [[x + 8, y0 + 4], [x + w - 8, y0 + 4]]) disc(g, persp(u, v), v, 1.7); } } y0 = y1; } }
    if (L.tex === 'ice') { g.lineWidth = 1.2; for (let i = 0; i < 70; i++) { g.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,0.65)' : 'rgba(80,140,190,0.24)'; const x = r(0, WIDE), y = r(BACK, 540), w = r(30, 130); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y + r(-12, 12), x + w, y + r(-6, 6)); g.stroke(); } g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1.8; for (const [x, y] of [[250, 430], [900, 402], [660, 500]]) for (let k = 0; k < 4; k++) { let u = x, v = y; const d = k * 1.6 + 0.4; g.beginPath(); g.moveTo(u, v); for (let i = 0; i < 5; i++) { u += Math.cos(d) * r(10, 22); v += Math.sin(d) * r(3, 8) + r(-3, 3); g.lineTo(u, v); } g.stroke(); } }
    // The paint under the hoops and the 3-point lines: straight at the sides, a curve in between.
    g.lineJoin = 'round'; if (L.glow) { g.shadowColor = L.line; g.shadowBlur = 12; }
    for (const s of [0, 1]) {
      const t = s ? b : a, X = (x) => (s ? COURT - x : x), P = (x, y) => [persp(X(x), y), y], h = HOOPS[0].x, far = h + THREE, key = h + 104;
      quad(Math.min(X(end), X(key)), Math.max(X(end), X(key)), BACK + 42, 494); g.fillStyle = t; g.globalAlpha = L.paint; g.fill(); g.globalAlpha = 1; g.strokeStyle = L.line; g.lineWidth = 3.4; g.stroke();
      g.beginPath(); g.ellipse(persp(X(key), 438), 438, 46, 34, 0, s ? Math.PI / 2 : -Math.PI / 2, s ? Math.PI * 1.5 : Math.PI / 2); g.stroke();
      g.lineWidth = 4; g.beginPath(); g.moveTo(...P(end, BACK + 24)); g.lineTo(...P(h + 72, BACK + 24)); g.bezierCurveTo(...P(far - 68, BACK + 30), ...P(far + 40, FLOOR - 24), ...P(far, FLOOR + 6)); g.bezierCurveTo(...P(far - 28, 484), ...P(far - 138, 510), ...P(h + 72, 512)); g.lineTo(...P(end, 512)); g.stroke();
    }
    g.strokeStyle = L.line; g.lineWidth = 4; quad(end, COURT - end, T0, T1); g.stroke(); g.beginPath(); g.moveTo(persp(480, T0), T0); g.lineTo(persp(480, T1), T1); g.stroke();
    oval(g, WIDE / 2, 441, 74, 37); g.shadowBlur = 0; g.fillStyle = L.mid; g.globalAlpha = L.tex === 'ice' || L.tex === 'sand' ? 0.8 : 1; g.fill(); g.globalAlpha = 1; g.stroke(); g.save(); g.translate(WIDE / 2, 441); g.scale(1, 0.55); word(g, 'JURTU', 0, 2, 38, '#fff', { line: 0 }); g.restore();
    // Shine, and darker towards the ends.
    let c; if (L.shine) for (let i = 0; i < 6; i++) { const x = 110 + i * (WIDE - 220) / 5; c = g.createRadialGradient(x, 400, 4, x, 400, 110); c.addColorStop(0, `rgba(255,255,255,${L.shine})`); c.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = c; g.save(); g.translate(0, 232); g.scale(1, 0.42); g.fillRect(x - 110, 290, 220, 220); g.restore(); }
    const none = L.edge.replace(/[\d.]+\)$/, '0)'); c = g.createLinearGradient(0, 0, WIDE, 0); c.addColorStop(0, L.edge); c.addColorStop(0.16, none); c.addColorStop(0.84, none); c.addColorStop(1, L.edge); g.fillStyle = c; g.fillRect(0, BACK, WIDE, deep); g.restore();
  }
  function fadeIn(g, stops) { const c = g.createLinearGradient(0, BACK, 0, 540); stops.forEach((s, i) => c.addColorStop(i / (stops.length - 1), s)); g.fillStyle = c; }
  function paintWall(g, L, a, b) { // The low wall along the court, with lights or stripes.
    const [base, odd] = L.wall, moon = L.tex === 'plates', white = L.tex === 'ice'; g.fillStyle = base; g.fillRect(0, 0, WIDE, 30);
    if (moon) { g.save(); g.beginPath(); g.rect(0, 5, WIDE, 9); g.clip(); g.fillStyle = '#16183a'; g.fillRect(0, 5, WIDE, 9); g.fillStyle = odd; for (let x = -20; x < WIDE; x += 26) shape(g, [[x, 14], [x + 9, 5], [x + 21, 5], [x + 12, 14]], odd); g.restore(); }
    else { const n = 7, w = WIDE / n; for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? odd : white ? base : dark(i < n / 2 ? a : b, 0.12); g.fillRect(i * w + 2, 3, w - 4, 23); word(g, i % 2 ? 'JURTU.COM' : 'DUNK DUEL', i * w + w / 2, 15, 14, white ? (i % 2 ? '#2f6fc0' : '#d63a50') : '#fff', { line: 0 }); } }
    g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(0, 3, WIDE, 4); g.fillStyle = white ? '#f0c23c' : 'rgba(0,0,0,0.35)'; g.fillRect(0, white ? 25 : 27, WIDE, white ? 5 : 3);
  }
  let inked = ''; // Changes when the font has loaded, so the letters on the court are painted again with it.
  function drawCourt(g, G0, z) {
    const [A0, B0] = G0.p.map((p) => p.c), a = kitOf(A0), b = kitOf(B0), id = court.place.id, L = FLOORS[id], key = court.key + '-' + A0.num + '-' + B0.num + inked;
    // Every match has a new court, so a kept picture is painted over instead of keeping one more.
    const put = (name, y, h, paint) => {
      const w = Math.ceil(WIDE * z), tall = Math.ceil(h * z); let fresh = false;
      const layer = cached('dd-' + name + '@' + z.toFixed(2), w, tall, (c) => { c.scale(z, z); paint(c); fresh = true; });
      if (!fresh && layer.shows !== key) { const c = layer.getContext('2d'), k = layer.width / w * z; c.setTransform(k, 0, 0, k, 0, 0); c.globalAlpha = 1; c.shadowBlur = 0; c.clearRect(0, 0, WIDE + 2, h + 2); paint(c); }
      layer.shows = key; g.drawImage(layer, -SIDE, y, w / z, tall / z);
    };
    put('place', 0, 540, (c) => { SCENES[id](c, dice(77), a, b, A0, B0); paintFloor(c, dice(41), L, a, b); });
    const j = (k) => -Math.abs(Math.sin(G0.t * (6.5 + k) + k)) * 13 * clamp(G0.hype - 0.1, 0, 1) - Math.sin(G0.t * 1.6 + k * 2) * 1.2, first = 2 - L.rows;
    g.save(); g.beginPath(); g.rect(-SIDE, 0, WIDE, BACK); g.clip();
    for (let row = first; row < 2; row++) put('crowd' + row, 262 + row * 24 - (L.rows < 2 && L.wall ? 14 : 0) + j(row), 74, (c) => { const r = dice(31 + row * 9); for (let x = 12 + row * 14; x < WIDE; x += 28) { const on = r() < L.full; if (on) fan(c, r, x + r(-4, 4), 22 + r(-3, 3), 1.12 + row * 0.1, a, b, L.wear); } });
    g.restore(); if (L.rows > 1) g.fillStyle = L.night; else { const c = g.createLinearGradient(0, 220, 0, 300); c.addColorStop(0, L.night.replace(/[\d.]+\)$/, '0)')); c.addColorStop(1, L.night); g.fillStyle = c; } g.fillRect(-SIDE, 207, WIDE, BACK - 207); // The people stay a little in the dark, so the players stand out.
    if (L.wall) put('wall', BACK - 26, 30, (c) => paintWall(c, L, a, b));
  }
  // Snow on the lake, sand in the wind at the beach.
  function weather(g, G0) {
    const id = court.place.id; if (id === 'ice') { g.fillStyle = '#ffffff'; for (let i = 0; i < 46; i++) { const v = 34 + (i * 37 % 40), x = ((i * 197 + Math.sin(G0.t * 0.8 + i) * 26 - G0.t * 14) % WIDE + WIDE) % WIDE - SIDE, y = (i * 131 + G0.t * v) % 540; g.globalAlpha = 0.45 + (i % 5) * 0.1; disc(g, x, y, 1.5 + (i % 4) * 0.8); } g.globalAlpha = 1; }
    if (id === 'beach') { g.strokeStyle = '#fff0cc'; g.lineWidth = 1.6; g.globalAlpha = 0.35; g.beginPath(); for (let i = 0; i < 16; i++) { const x = (i * 211 + G0.t * (120 + i * 9)) % WIDE - SIDE, y = 366 + (i * 59 % 160); g.moveTo(x, y); g.lineTo(x + 26, y - 1); } g.stroke(); g.globalAlpha = 1; }
  }

  /* ---------- Sparks, dust, flames, confetti ---------- */
  const net = () => ({ x: 0, vx: 0, y: 0, vy: 0, rim: 0 });
  const part = (g, o) => { if (g.fx.length < 220) g.fx.push(Object.assign({ t: 0, life: 0.5, vx: 0, vy: 0, g: 0, r: 3, spin: 0, kind: 'dot' }, o)); };
  function dust(g, x, y, n, dir) { for (let i = 0; i < n; i++) part(g, { x: x + rnd(-10, 10), y: y - 2, vx: dir * rnd(40, 130) + rnd(-40, 40), vy: -rnd(10, 60), r: rnd(3, 7), life: rnd(0.25, 0.45), col: court.place.dust, kind: 'puff' }); }
  function spark(g, x, y, n, col) { for (let i = 0; i < n; i++) { const a = rnd(TAU), v = rnd(60, 220); part(g, { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rnd(1.5, 3.2), life: rnd(0.25, 0.5), col }); } }
  function burst(g, x, y, n, cols, v0) { for (let i = 0; i < n; i++) { const a = rnd(TAU), v = rnd(v0 * 0.3, v0); part(g, { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, g: 500, r: rnd(2.5, 5), life: rnd(0.4, 0.8), col: pick(cols), kind: 'bit', spin: rnd(-9, 9) }); } }
  function flame(g, x, y, n) { for (let i = 0; i < n; i++) part(g, { x: x + rnd(-6, 6), y: y + rnd(-6, 6), vx: rnd(-20, 20), vy: rnd(-50, 10), r: rnd(5, 10), life: rnd(0.2, 0.4), col: pick(['#ffd23f', '#ff8a1f', '#ff4d1a']), kind: 'fire' }); }
  function confetti(g, n, cols) { for (let i = 0; i < n; i++) part(g, { x: rnd(0, COURT), y: rnd(-260, -10), vx: rnd(-20, 20), vy: rnd(90, 190), r: rnd(4, 7), life: rnd(2.6, 4.4), col: pick(cols), kind: 'bit', spin: rnd(-8, 8) }); }
  function stepFx(g, dt) {
    for (const p of g.fx) { p.t += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.kind === 'puff') { p.vx *= Math.exp(-dt * 6); p.vy *= Math.exp(-dt * 6); } }
    g.fx = g.fx.filter((p) => p.t < p.life);
    for (const t of g.texts) t.t += dt; g.texts = g.texts.filter((t) => t.t < t.life);
    if (g.banner) { g.banner.t += dt; if (g.banner.t > g.banner.hold + 0.25) g.banner = null; }
  }
  function drawFx(g, G0, front) {
    for (const p of G0.fx) {
      if ((p.kind === 'puff') === front) continue; const k = 1 - p.t / p.life; g.fillStyle = p.col;
      if (p.kind === 'bit') { g.globalAlpha = Math.min(1, k * 3); g.save(); g.translate(p.x, p.y); g.rotate(p.spin * p.t); g.fillRect(-p.r, -p.r * 0.5 * Math.abs(Math.cos(p.t * 7)) - 0.6, p.r * 2, p.r * Math.abs(Math.cos(p.t * 7)) + 1.2); g.restore(); }
      else if (p.kind === 'fire') { g.globalAlpha = k * 0.8; disc(g, p.x, p.y, p.r * (0.4 + k * 0.6)); }
      else if (p.kind === 'puff') { g.globalAlpha = k * 0.4; disc(g, p.x, p.y, p.r * (1.6 - k * 0.7)); }
      else { g.globalAlpha = k; disc(g, p.x, p.y, p.r * k + 0.5); }
    }
    g.globalAlpha = 1;
  }

  /* ---------- Hoops ---------- */
  function hoopBack(g, i, n) {
    const h = HOOPS[i], d = h.d, x = h.x, up = RIM_Y - 220, pole = court.place.pole; g.save(); g.translate(x, 0); g.scale(d, 1); g.lineJoin = 'round';
    // The stand, the arm and the glass board, a little turned to us.
    g.fillStyle = dark(pole, 0.45); g.strokeStyle = LINE; g.lineWidth = 3; rr(g, 58, FLOOR - 30, 58, 34, 6); g.stroke(); g.fill(); g.fillStyle = '#ffffff'; g.globalAlpha = 0.14; g.fillRect(60, FLOOR - 28, 54, 6); g.globalAlpha = 1;
    g.beginPath(); g.moveTo(92, FLOOR - 26); g.lineTo(88, 214 + up); g.lineTo(40, 176 + up); g.lineWidth = 15; g.strokeStyle = LINE; g.stroke(); g.lineWidth = 10; g.strokeStyle = pole; g.stroke(); g.beginPath(); g.moveTo(88, 290 + up); g.lineTo(40, 214 + up); g.lineWidth = 9; g.strokeStyle = LINE; g.stroke(); g.lineWidth = 5; g.strokeStyle = dark(pole, 0.2); g.stroke();
    const shake = Math.sin(performance.now() / 22) * n.rim * 2.4; g.translate(shake, up);
    g.beginPath(); g.moveTo(28, 116); g.lineTo(44, 98); g.lineTo(44, 226); g.lineTo(28, 242); g.closePath(); g.lineWidth = 9; g.strokeStyle = LINE; g.stroke(); g.fillStyle = 'rgba(190,225,255,0.4)'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#ffffff'; g.stroke();
    g.beginPath(); g.moveTo(32, 172); g.lineTo(40, 163); g.lineTo(40, 206); g.lineTo(32, 214); g.closePath(); g.lineWidth = 2.6; g.strokeStyle = '#ff5a36'; g.stroke();
    g.beginPath(); g.moveTo(24, 222); g.lineTo(34, 222); g.lineWidth = 10; g.strokeStyle = LINE; g.stroke(); g.lineWidth = 6; g.strokeStyle = '#d63a1e'; g.stroke();
    g.beginPath(); g.ellipse(0, 220 + n.rim * 7, RIM_R, 7, n.rim * 0.12, Math.PI, TAU); g.lineWidth = 7; g.strokeStyle = LINE; g.stroke(); g.lineWidth = 4; g.strokeStyle = '#c4321a'; g.stroke();
    g.restore();
  }
  function hoopFront(g, i, n) {
    const h = HOOPS[i], y = RIM_Y + n.rim * 7; g.save(); g.translate(h.x, y); g.lineCap = 'round';
    // The net: strings that cross, swinging and stretching when a ball goes through.
    const N = 7, H = 38 + clamp(n.y, -12, 26) * 0.7, sway = clamp(n.x, -22, 22), at = (k, v) => { const w = RIM_R * lerp(1, 0.52, Math.sqrt(v)) * (1 + Math.sin(v * Math.PI) * clamp(n.y, 0, 20) * 0.012), a = k / N; return [(a * 2 - 1) * w + sway * v * v, Math.sqrt(Math.max(0, 1 - (a * 2 - 1) ** 2)) * 6 * (1 - v * 0.4) + v * H]; };
    for (const [w, col] of [[4, 'rgba(26,18,34,0.55)'], [1.9, '#ffffff']]) { g.lineWidth = w; g.strokeStyle = col; g.beginPath(); for (let k = 0; k <= N; k++) for (const s of [1, -1]) { let q = k; for (let v = 0; v <= 4; v++) { const [px, py] = at(clamp(q, 0, N), v / 4); if (v) g.lineTo(px, py); else g.moveTo(px, py); q += s * (v % 2 ? -1 : 1) * 0.5 + s * 0.25; } } g.stroke(); }
    g.beginPath(); g.ellipse(0, 0, RIM_R, 7, h.d * n.rim * 0.12, 0, Math.PI); g.lineWidth = 8.4; g.strokeStyle = LINE; g.stroke(); g.lineWidth = 5; g.strokeStyle = '#ff5a36'; g.stroke(); g.lineWidth = 1.6; g.strokeStyle = '#ffb08a'; g.beginPath(); g.ellipse(0, -1.4, RIM_R, 7, 0, 0.5, Math.PI - 0.5); g.stroke(); g.restore();
  }

  /* ---------- One picture ---------- */
  function drawWorld(g, G0) {
    const b = G0.ball, v = view, z = v.z, k = G0.cam.k, sx = rnd(-1, 1) * G0.shakeP, sy = rnd(-1, 1) * G0.shakeP * 0.7, fx = clamp(b.x, 100, COURT - 100);
    g.save(); g.beginPath(); g.rect(0, 0, v.W, v.top + v.h); g.clip(); g.fillStyle = court.place.dark; g.fillRect(0, 0, v.W, v.top + v.h);
    g.translate(v.w / 2 + sx, v.up + sy); g.scale(z, z); g.translate(v.tall ? -G0.cam.x : -COURT / 2, 0);
    if (k > 1.001) { g.translate(fx, 300); g.scale(k, k); g.translate(-fx, -300); }
    drawCourt(g, G0, z);
    const order = b.owner && b.owner.i === 0 ? [1, 0] : [0, 1], held = b.owner;
    // Each player and the ball has a shadow.
    const shade = (x, y, w) => { const f = clamp(1 - (FLOOR - y) / 420, 0.25, 1); g.fillStyle = 'rgba(40,14,20,' + (0.42 * f).toFixed(3) + ')'; oval(g, x, FLOOR + 4, w * (0.6 + f * 0.4), 6.5 * f); g.fill(); };
    for (const p of G0.p) shade(p.x, p.y, 30 * S(p)); shade(b.x, b.y, 14);
    // Whose is whose: a ring under each player's feet, in their own colour.
    if (!G0.demo) for (const p of G0.p) { g.strokeStyle = p.i ? '#ff5f7a' : '#4fe08a'; g.lineWidth = 3; g.globalAlpha = 0.9; oval(g, p.x, FLOOR + 5, 34 * S(p), 8.5); g.stroke(); g.globalAlpha = 1; }
    hoopBack(g, 0, G0.nets[0]); hoopBack(g, 1, G0.nets[1]); for (const p of G0.p) { chargeBack(g, G0, p); powerBack(g, G0, p); } drawFx(g, G0, false);
    const inHoop = !held && b.inNet > 0 ? 1 : 0, free = () => { trail(g, b); drawBall(g, b.x, b.y, b.rot, BALL_R, b.fire); };
    const high = !held && b.y < RIM_Y + 60 && HOOPS.some((h) => Math.abs(b.x - h.x) < 34); if (!held && (inHoop || high)) free();
    for (const i of order) {
      const p = G0.p[i]; for (const s of p.ghosts) { g.globalAlpha = s.a * 0.55; drawPlayer(g, p, G0, { x: s.x, y: s.y, pose: s.pose, face: s.face, flip: s.flip }); } g.globalAlpha = 1;
      // The ball is behind the near hand but in front of the body.
      const between = held === p ? () => { const m = S(p) * 1, bx = (b.x - p.x) * p.face / m, by = (b.y - p.y) / m; g.save(); g.scale(1 / S(p), 1 / S(p)); drawBall(g, bx * S(p), by * S(p), b.rot * p.face, BALL_R, under(p, 'hot')); g.restore(); } : null;
      drawPlayer(g, p, G0, { between });
      if (p.state === 'stun' && !frozen(p)) for (let n = 0; n < 3; n++) { const a = G0.t * 6 + n * 2.1, hx = p.x - p.face * 20 + Math.cos(a) * 26, hy = p.y - 88 * S(p) + Math.sin(a) * 8; g.fillStyle = '#ffd23f'; g.strokeStyle = LINE; g.lineWidth = 2; g.beginPath(); for (let q = 0; q < 10; q++) { const t = q / 10 * TAU, r = q % 2 ? 3 : 7; g.lineTo(hx + Math.cos(t) * r, hy + Math.sin(t) * r); } g.closePath(); g.stroke(); g.fill(); }
    }
    if (!(high || inHoop) && !held) free();
    hoopFront(g, 0, G0.nets[0]); hoopFront(g, 1, G0.nets[1]); for (const p of G0.p) if (has(p, 'lid')) potLid(g, p.own, p, G0);
    for (const p of G0.p) powerFront(g, G0, p);
    drawFx(g, G0, true); weather(g, G0);
    if (!G0.demo) for (const p of G0.p) { meter(g, G0, p); leapHint(g, G0, p); chargeRing(g, G0, p); superHint(g, G0, p); }
    if (!G0.demo && v.tall) awayBall(g, G0);
    for (const t of G0.texts) { const q = t.t / t.life, s = q < 0.18 ? lerp(0.4, 1.15, q / 0.18) : lerp(1.15, 1, clamp((q - 0.18) / 0.1, 0, 1)); g.globalAlpha = clamp((1 - q) * 3, 0, 1); g.save(); g.translate(inside(t.x, t.text.length * t.size * 0.29), t.y - q * 26); g.scale(s, s); word(g, t.text, 0, 0, t.size, t.color); g.restore(); g.globalAlpha = 1; }
    g.restore();
    if (G0.flash > 0) { g.fillStyle = 'rgba(255,250,235,' + (G0.flash * 0.45).toFixed(3) + ')'; g.fillRect(0, 0, v.W, v.top + v.h); }
  }
  // Upright the ball can be outside the picture: an arrow at the edge shows which way it is.
  function awayBall(g, G0) {
    const b = G0.ball, [l, r] = seen(), d = b.x < l - 4 ? -1 : b.x > r + 4 ? 1 : 0; if (!d || G0.phase !== 'play') return;
    g.save(); g.translate(d < 0 ? l + 34 : r - 34, clamp(b.y, 190, FLOOR - 40)); g.scale(1 + Math.sin(G0.t * 9) * 0.05, 1 + Math.sin(G0.t * 9) * 0.05); g.fillStyle = LINE; g.beginPath(); g.moveTo(d * 32, 0); g.lineTo(d * 10, -21); g.lineTo(d * 10, 21); g.fill(); disc(g, 0, 0, 23); g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(d * 27, 0); g.lineTo(d * 13, -14); g.lineTo(d * 13, 14); g.fill(); disc(g, 0, 0, 19); drawBall(g, 0, 0, b.rot); g.restore();
  }
  function trail(g, b) {
    const n = b.trail.length; if (n < 2) return; g.lineCap = 'round';
    for (let i = 1; i < n; i++) { const k = i / n; g.globalAlpha = k * (b.fire ? 0.75 : 0.4); g.strokeStyle = b.fire ? (k > 0.6 ? '#ffd23f' : '#ff6a1c') : b.shot && b.shot.perfect ? '#6dff9d' : '#ffffff'; g.lineWidth = BALL_R * 1.5 * k; g.beginPath(); g.moveTo(b.trail[i - 1].x, b.trail[i - 1].y); g.lineTo(b.trail[i].x, b.trail[i].y); g.stroke(); } g.globalAlpha = 1;
  }
  // The first few times, tell a player who is stuck behind the other one that they can leap over.
  function leapHint(g, G0, p) {
    if (p.ai || save.leaps >= 6 || G0.phase !== 'play' || !canLeap(G0, p, G0.p[1 - p.i])) return;
    const x = inside(p.x, 84), y = p.y - 178 * S(p) + Math.sin(G0.t * 9) * 3, w = 158; g.fillStyle = LINE; rr(g, x - w / 2 - 3, y - 19, w + 6, 40, 13); g.fill(); g.fillStyle = '#8a5cff'; rr(g, x - w / 2, y - 16, w, 32, 10); g.fill();
    if (FINGERS) { word(g, 'TAP OVER!', x, y + 1, 19, '#fff', { line: 4 }); return; }
    g.fillStyle = '#fff'; rr(g, x - w / 2 + 6, y - 11, 24, 22, 6); g.fill(); if (p.i) { g.save(); g.translate(x - w / 2 + 18, y); g.strokeStyle = '#3a2470'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 7); g.lineTo(0, -7); g.moveTo(-6, -1); g.lineTo(0, -7); g.lineTo(6, -1); g.stroke(); g.restore(); } else word(g, 'W', x - w / 2 + 18, y + 1, 17, '#3a2470', { line: 0 }); word(g, 'JUMP OVER', x + 14, y + 1, 18, '#fff', { line: 4 });
  }
  // Your super is ready: say so, and keep the key in sight above your head until you use it.
  function superHint(g, G0, p) {
    if (p.ai || !p.readyT || G0.phase !== 'play' || (save.leaps < 6 && canLeap(G0, p, G0.p[1 - p.i])) || (p.state === 'shot' && !p.let)) return;
    const y = p.y - 172 * S(p) + Math.sin(G0.t * 6) * 4, name = SUPERS[p.c.sup].name, big = p.readyT < 2.6, w = big ? 62 + name.length * 11.5 : 34, x = inside(p.x, w / 2 + 4), pop = Math.min(1, p.readyT / 0.15);
    if (FINGERS && !big) return; g.save(); g.translate(x, y); g.scale(pop, pop); g.fillStyle = LINE; rr(g, -w / 2 - 3, -19, w + 6, 40, 13); g.fill(); g.fillStyle = '#ffb81f'; rr(g, -w / 2, -16, w, 32, 10); g.fill();
    g.fillStyle = '#fff'; rr(g, -w / 2 + 5, -11, 24, 22, 6); g.fill(); if (FINGERS) { g.save(); g.translate(-w / 2 + 17, 0); g.scale(0.82, 0.82); icon(g, 'bolt', 22); g.fillStyle = '#e08a00'; g.beginPath(); g.moveTo(3, -12); g.lineTo(-7, 2); g.lineTo(0, 2); g.lineTo(-3, 12); g.lineTo(7, -3); g.lineTo(0, -3); g.closePath(); g.fill(); g.restore(); } else word(g, 'Z', -w / 2 + 17, 1, 18, '#3a2470', { line: 0 });
    if (big) word(g, name, 14, 1, 18, '#fff', { line: 4 }); g.restore();
  }
  // The super charging up. On the floor a ring that fills, and round the player a glow with sparks that rise faster the fuller it is.
  function chargeBack(g, G0, p) {
    if (G0.demo || p.boostT > 0) return; const k = p.power / 100, full = k >= 1, s = S(p), t = G0.t, col = SUPERS[p.c.sup].col || '#ff9a2e', puls = full ? 0.5 + 0.5 * Math.sin(t * 9) : 0; g.save(); g.lineCap = 'round';
    g.lineWidth = 5; g.strokeStyle = 'rgba(20,10,30,0.35)'; oval(g, p.x, FLOOR + 5, 46 * s, 12.5 * s); g.stroke();
    if (k > 0.01) { g.strokeStyle = full && puls > 0.5 ? '#fff3b0' : '#ffd23f'; g.lineWidth = 5 + puls * 2; g.beginPath(); g.ellipse(p.x, FLOOR + 5, 46 * s, 12.5 * s, 0, Math.PI / 2, Math.PI / 2 + TAU * k); g.stroke(); }
    if (p.fullT < 0.5) { const f = p.fullT / 0.5; g.globalAlpha = 1 - f; g.strokeStyle = '#fff'; g.lineWidth = 9 * (1 - f) + 1; oval(g, p.x, p.y - 70 * s, (30 + f * 150) * s, (30 + f * 120) * s); g.stroke(); }
    if (k > 0.2) { // Flames behind the player: low at first, over the head when full. The big one has the colour of the power, the small one is bright.
      const a = (k - 0.2) / 0.8, y0 = p.y + 6;
      for (const [size, tint] of [[1, col], [0.66, '#fff0a0']]) {
        const w = (44 + a * 18) * s * size, h = (70 + a * 118) * s * size, c = g.createLinearGradient(0, y0, 0, y0 - h * 1.05); c.addColorStop(0, tint); c.addColorStop(0.55, tint); c.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = c; g.globalAlpha = 0.34 + a * 0.3 + puls * 0.16;
        g.beginPath(); g.moveTo(p.x - w * 0.62, y0); let vx = p.x - w * 0.95;
        for (let i = 0; i < 5; i++) { // Five tongues, the middle one highest.
          const u = (i - 2) / 2, tip = h * (1 - 0.42 * u * u) * (0.9 + 0.14 * Math.sin(t * (11 + i * 1.7) + i * 2.1)), tx = p.x + u * w * 0.86 + Math.sin(t * 7 + i * 1.9) * 5 * s, nx = p.x + (u + 0.25) * w * (i === 4 ? 0.76 : 0.8), low = i === 4 ? 0.3 : 0.62;
          if (i === 0) g.quadraticCurveTo(vx - 6 * s, y0 - tip * 0.42, tx, y0 - tip); else g.quadraticCurveTo(vx + 2 * s, y0 - tip * 0.8, tx, y0 - tip);
          vx = nx; if (i === 4) g.quadraticCurveTo(p.x + w * 1.12, y0 - tip * 0.42, p.x + w * 0.62, y0); else g.quadraticCurveTo(tx + 7 * s, y0 - tip * 0.84, nx, y0 - tip * low - h * 0.12);
        }
        g.quadraticCurveTo(p.x, y0 + 26 * s * size, p.x - w * 0.62, y0); g.closePath(); g.fill();
      }
    }
    const n = Math.floor(k * 11); g.lineWidth = 3.4; g.strokeStyle = '#ffe98a';
    for (let i = 0; i < n; i++) { const v = (t * (0.7 + k * 1.1) + i * 0.381) % 1, x = p.x + (((i * 0.618) % 1) - 0.5) * 118 * s, y = p.y - v * (90 + k * 100) * s, l = (7 + k * 13) * s; g.globalAlpha = Math.sin(v * Math.PI) * (0.45 + 0.55 * k); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - l); g.stroke(); }
    g.restore();
  }
  // Your own charge as a ring over your head with the key in it. When it is full it turns into the yellow Z sign.
  function chargeRing(g, G0, p) {
    if (p.ai || p.readyT || p.boostT > 0 || G0.phase !== 'play' || (save.leaps < 6 && canLeap(G0, p, G0.p[1 - p.i])) || (p.state === 'shot' && !p.let)) return;
    const k = p.power / 100, full = k >= 1, need = SUPERS[p.c.sup].need, mine = G0.ball.owner === p, big = clamp(0.92 / view.z, 1, 1.45), hit = p.gainT < 0.35 ? 1 - p.gainT / 0.35 : 0;
    g.save(); g.translate(inside(p.x, 34), Math.max(96, p.y - 172 * S(p))); g.save(); g.scale(big * (1 + hit * 0.35), big * (1 + hit * 0.35)); g.lineCap = 'butt';
    g.fillStyle = LINE; disc(g, 0, 0, 22); g.fillStyle = '#5b4d86'; disc(g, 0, 0, 19); g.lineWidth = 7; const arc = (from, to, c) => { if (to - from < 0.004) return; g.strokeStyle = c; g.beginPath(); g.arc(0, 0, 15.5, -Math.PI / 2 + TAU * from, -Math.PI / 2 + TAU * to); g.stroke(); };
    arc(0, p.shown / 100, full && Math.sin(G0.t * 9) > 0 ? '#fff3b0' : '#ffc21c'); arc(p.shown / 100, k, '#fff'); g.fillStyle = LINE; disc(g, 0, 0, 12.5);
    if (FINGERS) icon(g, 'bolt', 15); else word(g, 'Z', 0, 1, 17, full ? '#ffd23f' : '#fff', { line: 0 }); g.restore();
    if (p.gainT < 1.1) { g.globalAlpha = clamp((1.1 - p.gainT) * 3, 0, 1); word(g, '+' + Math.round(p.gain) + '%', 54 * big, -p.gainT * 12, 21 * big, '#ffd23f'); }
    else if (full && need && G0.play === 'play' && (need === 'ball') !== mine) word(g, need === 'ball' ? 'GET THE BALL' : 'ON DEFENSE', 0, -32 * big, 15 * big, '#ffd23f', { line: 4 });
    g.restore();
  }
  // How the powers that last look: behind the players, then in front of them.
  function powerBack(g, G0, p) {
    const u = SUPERS[p.c.sup], q = G0.p[1 - p.i]; if (p.boostT <= 0) return; const fade = p.boostT < 1.2 ? 0.55 + 0.45 * Math.sin(G0.t * 22) : 1, s = S(p);
    // A pillar of light and a ring round the one whose power it is.
    const c = g.createLinearGradient(0, FLOOR, 0, FLOOR - 190 * s); c.addColorStop(0, u.col); c.addColorStop(1, 'rgba(255,255,255,0)'); g.save(); g.globalAlpha = 0.34 * fade; g.fillStyle = c; g.beginPath(); g.moveTo(p.x - 40 * s, FLOOR + 4); g.lineTo(p.x - 30 * s, FLOOR - 190 * s); g.lineTo(p.x + 30 * s, FLOOR - 190 * s); g.lineTo(p.x + 40 * s, FLOOR + 4); g.fill();
    g.globalAlpha = fade; g.strokeStyle = u.col; g.lineWidth = 4; oval(g, p.x, FLOOR + 5, (42 + Math.sin(G0.t * 8) * 3) * s, 11 * s); g.stroke();
    if (p.c.sup === 'glaze') { g.fillStyle = LINE; oval(g, q.x, FLOOR + 5, 55, 13); g.fill(); g.fillStyle = u.col; oval(g, q.x, FLOOR + 4, 52, 11); g.fill(); g.fillStyle = 'rgba(255,255,255,0.55)'; oval(g, q.x - 20, FLOOR + 1, 13, 2.6); g.fill(); ['#ffe14d', '#6fd0ff', '#5dff8f', '#ffffff', '#7a3fd6'].forEach((col, i) => { g.fillStyle = col; g.fillRect(q.x - 36 + i * 16, FLOOR + 2 + (i % 2) * 5, 7, 2.6); }); }
    g.restore();
  }
  function powerFront(g, G0, p) {
    const b = G0.ball, q = G0.p[1 - p.i], t = G0.t;
    if (b.beam === p) { // The beam, from the hands to the ball.
      const x = p.x + p.face * 14, y = p.y - 70 * S(p), d = Math.hypot(b.x - x, b.y - y) || 1, nx = -(b.y - y) / d * 24, ny = (b.x - x) / d * 24; g.save(); for (const [k, a] of [[1, 0.3], [0.55, 0.45]]) { g.globalAlpha = a + Math.sin(t * 40) * 0.08; g.fillStyle = '#7dff6a'; g.beginPath(); g.moveTo(x, y); g.lineTo(b.x + nx * k, b.y + ny * k); g.lineTo(b.x - nx * k, b.y - ny * k); g.fill(); } g.globalAlpha = 0.9; g.strokeStyle = '#d9ffc9'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { const k = 1 - (t * 2.4 + i / 3) % 1; g.beginPath(); g.moveTo(lerp(x, b.x + nx, k), lerp(y, b.y + ny, k)); g.lineTo(lerp(x, b.x - nx, k), lerp(y, b.y - ny, k)); g.stroke(); } g.restore();
    }
    if (p.boostT <= 0) return; const kind = p.c.sup, top = p.y - 158 * S(p);
    if (kind === 'double') { g.save(); g.translate(p.x + 40 * S(p), top + 24 + Math.sin(t * 5) * 4); g.rotate(0.12); g.fillStyle = LINE; disc(g, 0, 0, 21); g.fillStyle = '#23b85a'; disc(g, 0, 0, 18); word(g, 'x2', 0, 1, 21, '#fff', { line: 4 }); g.restore(); }
    if (kind === 'ice') { g.strokeStyle = '#dff6ff'; g.lineWidth = 2.4; g.lineCap = 'round'; for (let i = 0; i < 5; i++) { const a = t * 1.8 + i * TAU / 5, x = p.x + Math.cos(a) * 46 * S(p), y = p.y - 74 * S(p) + Math.sin(a * 1.3 + i) * 46; g.beginPath(); for (let k = 0; k < 3; k++) { const c = Math.cos(k * Math.PI / 3 + a) * 6, d = Math.sin(k * Math.PI / 3 + a) * 6; g.moveTo(x - c, y - d); g.lineTo(x + c, y + d); } g.stroke(); } }
    if (kind === 'turbo') { g.strokeStyle = '#fff6b0'; g.lineWidth = 3; g.lineJoin = 'round'; for (let i = 0; i < 2; i++) { if (Math.sin(t * 31 + i * 2) < 0) continue; const x = p.x + (i ? 34 : -34) * S(p), y = p.y - (40 + Math.floor(t * 14 + i * 3) % 4 * 24) * S(p); g.beginPath(); g.moveTo(x, y - 14); g.lineTo(x - 7, y); g.lineTo(x + 4, y); g.lineTo(x - 4, y + 15); g.stroke(); } }
    if (kind === 'flag' && frozen(q)) { // A flag stuck in the floor, waving, and a rival who may not move.
      const x = q.x - q.face * 34, w = Math.sin(t * 9) * 4; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(x, FLOOR + 4); g.lineTo(x, FLOOR - 172); g.strokeStyle = LINE; g.lineWidth = 9; g.stroke(); g.strokeStyle = '#e9e4f5'; g.lineWidth = 4.6; g.stroke(); g.beginPath(); g.moveTo(x, FLOOR - 170); g.quadraticCurveTo(x + 24, FLOOR - 182 + w, x + 60, FLOOR - 164 - w); g.lineTo(x + 58, FLOOR - 124 - w); g.quadraticCurveTo(x + 24, FLOOR - 140 + w, x, FLOOR - 128); g.closePath(); g.strokeStyle = LINE; g.lineWidth = 6; g.stroke(); g.fillStyle = '#ff3d4f'; g.fill(); word(g, 'STOP', x + 29, FLOOR - 151, 17, '#fff', { line: 4 });
    }
    if (kind === 'glaze') { const s = S(q), y = q.y - 118 * s; g.fillStyle = '#ff9ad0'; g.strokeStyle = LINE; g.lineWidth = 2.4; g.beginPath(); g.moveTo(q.x - 24 * s, y + 6 * s); g.quadraticCurveTo(q.x - 20 * s, y - 16 * s, q.x + 2 * s, y - 16 * s); g.quadraticCurveTo(q.x + 24 * s, y - 15 * s, q.x + 25 * s, y + 6 * s); for (let i = 0; i < 4; i++) { const x = q.x + (19 - i * 12) * s, l = (11 + (i % 2) * 8 + Math.sin(t * 3 + i) * 2) * s; g.quadraticCurveTo(x + 4 * s, y + l, x, y + l); g.quadraticCurveTo(x - 4 * s, y + l, x - 6 * s, y + 4 * s); } g.closePath(); g.stroke(); g.fill(); g.fillStyle = 'rgba(255,255,255,0.6)'; oval(g, q.x + 6 * s, y - 9 * s, 7 * s, 2.4 * s); g.fill(); }
  }
  function potLid(g, h, p, G0) {
    const n = G0.nets[p.i], late = p.boostT < 1.2 ? Math.sin(G0.t * 24) * 3 : 0; g.save(); g.translate(h.x + late, RIM_Y - 5 + n.rim * 7 - Math.max(0, p.boostT - 6.75) * 260); g.rotate(n.rim * 0.12 * Math.sin(G0.t * 40)); g.lineJoin = 'round';
    g.beginPath(); g.moveTo(-34, 0); g.quadraticCurveTo(-30, -24, 0, -25); g.quadraticCurveTo(30, -24, 34, 0); g.closePath(); g.strokeStyle = LINE; g.lineWidth = 7; g.stroke(); const c = g.createLinearGradient(-30, 0, 30, 0); c.addColorStop(0, '#8c98b3'); c.addColorStop(0.35, '#f2f6ff'); c.addColorStop(1, '#8391ad'); g.fillStyle = c; g.fill();
    g.fillStyle = LINE; rr(g, -39, -5, 78, 12, 6); g.fill(); g.fillStyle = '#dfe6f4'; rr(g, -36, -2.4, 72, 6.6, 3.3); g.fill(); g.fillStyle = LINE; disc(g, 0, -31, 9.5); g.fillStyle = '#ff5a3c'; disc(g, 0, -31, 6.8); g.restore();
  }
  // The shot meter: fills up while you hold. Let go inside the green.
  function meter(g, G0, p) {
    if (p.ai || p.state !== 'shot' || p.let || p.tap !== null) return;
    const q = G0.p[1 - p.i], best = apex(p), full = best + 0.2, w = green(p, q), m = FINGERS ? 1.3 : 1, H = 92 * m, R = 10 * m, x = inside(p.x - p.face * (58 * S(p) + (m - 1) * 20), 20), y = p.y - 122 * S(p) - (m - 1) * 46, Y = (t) => y + H - clamp(t / full, 0, 1) * H;
    g.fillStyle = LINE; rr(g, x - R - 4, y - 5, R * 2 + 8, H + 10, 13); g.fill(); g.save(); rr(g, x - R, y - 1, R * 2, H + 2, 9); g.clip(); g.fillStyle = '#4a3f6e'; g.fillRect(x - R, y - 1, R * 2, H + 2);
    g.fillStyle = '#ffb62e'; g.fillRect(x - R, Y(best + w * 2.2), R * 2, Math.max(3, Y(best - w * 2.2) - Y(best + w * 2.2))); g.fillStyle = '#2fe676'; g.fillRect(x - R, Y(best + w), R * 2, Math.max(4, Y(best - w) - Y(best + w))); g.restore();
    const t = Y(p.t), hot = Math.abs(p.t - best) <= w; g.fillStyle = hot ? '#d9ffe6' : '#fff'; g.strokeStyle = LINE; g.lineWidth = 2.6; rr(g, x - R - 6, t - 4, R * 2 + 12, 8, 4); g.stroke(); g.fill();
  }
  /* ---------- The knockout cup ----------
     16 teams, four rounds, lose once and you are out. It is kept on this device (save.cup), so it can be finished another day.
     me: your star. level: the level the cup was started on. draw: the 16 stars, two and two play each other.
     res: the results round by round, [points, points] for each match. done: 0 still going, 1 knocked out, 2 won. */
  const ROUNDS = ['ROUND OF 16', 'QUARTER-FINAL', 'SEMI-FINAL', 'FINAL'];
  // How good the computer is in each round, for each level the cup can be started on. 0 is Rookie, 1 Pro and 2 Legend, and a
  // number between two of them is a mix.
  const CLIMB = [[0, 0.25, 0.5, 0.8], [0.6, 0.85, 1.1, 1.4], [1.3, 1.6, 1.8, 2]];
  function mixLevel(v) { const i = Math.min(1, Math.floor(v)), out = {}; for (const k in LEVELS[i]) if (k !== 'name') out[k] = lerp(LEVELS[i][k], LEVELS[i + 1][k], v - i); return out; }

  function newCup(me) {
    const draw = CHARS.map((c, i) => i); for (let i = N - 1; i > 0; i--) { const j = Math.floor(rnd(i + 1)); [draw[i], draw[j]] = [draw[j], draw[i]]; }
    return { me, level: save.level, draw, res: [], done: 0 };
  }
  // Who is still in when round r starts, top to bottom.
  function field(c, r) { let f = c.draw; for (let k = 0; k < r; k++) f = c.res[k].map(([a, b], i) => f[i * 2 + (a > b ? 0 : 1)]); return f; }
  const round = (c) => Math.min(3, c.res.length);
  function cupFoe(c) { const f = field(c, round(c)); return f[f.indexOf(c.me) ^ 1]; }
  // A match between two computer teams: the better one wins a little more often.
  function guess(a, b) {
    const sum = (i) => CHARS[i].st.reduce((n, v) => n + v, 0), first = Math.random() < clamp(0.5 + (sum(a) - sum(b)) * 0.03, 0.3, 0.7), low = 6 + Math.floor(rnd(9)), high = low + 1 + Math.floor(rnd(7));
    return first ? [high, low] : [low, high];
  }
  // Your match is over: write it down, and the other matches of the round with it. If you are out, the rest of the cup is played too.
  function cupResult(c, score) {
    const r = c.res.length, f = field(c, r), all = (q) => q.filter((v, i) => i % 2 === 0).map((a, i) => guess(a, q[i * 2 + 1])), res = all(f), at = f.indexOf(c.me), won = score[0] > score[1];
    res[at >> 1] = at % 2 ? [score[1], score[0]] : [score[0], score[1]]; c.res.push(res);
    if (!won) { c.done = 1; while (c.res.length < 4) c.res.push(all(field(c, c.res.length))); } else if (r === 3) { c.done = 2; save.cups = Math.max(save.cups, (Arcade.store && Arcade.store.get('dunkduel')) || 0) + 1; } // The site can know of cups won on another device.
    c.out = won ? -1 : r; keep();
  }
  // What came out of the device's memory might be broken or from an older version.
  function goodCup(c) {
    try {
      const ok = c && c.draw.length === N && new Set(c.draw).size === N && c.draw.every((i) => CHARS[i]) && c.draw.includes(c.me) && LEVELS[c.level] && c.done === 0 && c.res.length < 4 && c.res.every((r, k) => r.length === 8 >> k && r.every((m) => m.length === 2 && m[0] >= 0 && m[1] >= 0 && m[0] !== m[1]));
      return ok && field(c, c.res.length).includes(c.me) ? c : null;
    } catch (e) { return null; }
  }
  save.cup = goodCup(save.cup);
  if (Arcade.on) Arcade.on('own', () => { Object.assign(save, readSave()); save.cup = goodCup(save.cup); }); // Another player on this device (OWN_SAVES in js/arcade.js).

  // The trophy: (0, 0) is the middle of its foot, about 100 high.
  function trophy(g, x, y, s) {
    g.save(); g.translate(x, y); g.scale(s, s); g.lineJoin = g.lineCap = 'round';
    const part2 = (path, col) => { g.beginPath(); path(); g.strokeStyle = LINE; g.lineWidth = 6; g.stroke(); g.fillStyle = col; g.fill(); };
    for (const d of [-1, 1]) { g.beginPath(); g.moveTo(d * 23, -76); g.bezierCurveTo(d * 50, -82, d * 46, -46, d * 15, -42); g.strokeStyle = LINE; g.lineWidth = 12; g.stroke(); g.strokeStyle = '#e8a51c'; g.lineWidth = 6.4; g.stroke(); }
    part2(() => { g.rect(-24, -13, 48, 13); }, '#4b2a7c'); part2(() => { g.moveTo(-15, -13); g.lineTo(-6, -24); g.lineTo(-6, -36); g.lineTo(6, -36); g.lineTo(6, -24); g.lineTo(15, -13); g.closePath(); }, '#e8a51c');
    drawBall(g, 0, -88, 0.5);
    part2(() => { g.moveTo(-28, -84); g.lineTo(28, -84); g.bezierCurveTo(27, -52, 16, -34, 0, -34); g.bezierCurveTo(-16, -34, -27, -52, -28, -84); g.closePath(); }, '#ffcf3a');
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.moveTo(-20, -79); g.lineTo(-12, -79); g.quadraticCurveTo(-11, -56, -5, -43); g.quadraticCurveTo(-18, -54, -20, -79); g.fill();
    g.fillStyle = '#e8a51c'; g.beginPath(); g.moveTo(28, -84); g.bezierCurveTo(27, -52, 16, -34, 0, -34); g.bezierCurveTo(12, -46, 17, -60, 17, -84); g.fill(); g.fillStyle = '#ffe9a0'; rr(g, -30, -87, 60, 7, 3.5); g.strokeStyle = LINE; g.lineWidth = 3; g.stroke(); g.fill();
    g.restore();
  }
  // The dark stage with beams of light behind the bracket and the trophy.
  function stage(g, t, col) {
    const W = view.W, H = view.H, bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1b1242'); bg.addColorStop(1, mix('#3a1f66', col, 0.25)); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.save(); g.translate(W / 2, view.tall ? H * 0.3 : -30); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + t * 0.06; g.fillStyle = i % 2 ? 'rgba(255,255,255,0.022)' : 'rgba(255,220,120,0.05)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 1500, Math.sin(a) * 1500); g.lineTo(Math.cos(a + 0.26) * 1500, Math.sin(a + 0.26) * 1500); g.fill(); } g.restore();
  }
  // One team in the bracket.
  function slot(g, G0, x, y, w, h, who, pts, o) {
    g.save(); g.translate(x + w / 2, y + h / 2);
    if (who < 0 || o.pop <= 0) { g.fillStyle = 'rgba(14,8,34,0.55)'; g.strokeStyle = 'rgba(255,255,255,0.2)'; g.lineWidth = 2; rr(g, -w / 2, -h / 2, w, h, 9); g.fill(); g.stroke(); g.restore(); return; }
    const c = CHARS[who], kit = kitOf(c), tall = view.tall, k = o.pop < 1 ? lerp(1.35, 1, ease(o.pop)) : o.next ? 1.03 + Math.sin(G0.t * 5) * 0.02 : 1; g.scale(k, k); g.translate(-w / 2, -h / 2); g.globalAlpha = Math.min(1, o.pop * 2);
    g.fillStyle = LINE; rr(g, -2.5, -2.5, w + 5, h + 7, 11); g.fill(); g.fillStyle = kit; rr(g, 0, 0, w, h, 9); g.fill(); g.fillStyle = 'rgba(255,255,255,0.16)'; rr(g, 0, 0, w, h * 0.46, 9); g.fill();
    const band = tall ? 20 : 0, hs = Math.min((h - band - 2) / 58, tall ? (pts === '' ? 0.8 : 0.7) : 0.72), hx = tall ? (pts === '' ? w / 2 : w * 0.33) : w * 0.19; if (tall) { g.fillStyle = dark(kit, 0.45); g.save(); rr(g, 0, 0, w, h, 9); g.clip(); g.fillRect(0, h - band, w, band); g.restore(); }
    g.save(); g.beginPath(); g.rect(0, -30, w, h - band + 30); g.clip(); headAt(g, c, hx, h - band - 2, hs, o.flip ? -1 : 1, o.lost ? 'sad' : o.me ? 'happy' : 'normal'); g.restore();
    word(g, c.code, tall ? w / 2 : w * 0.38, tall ? h - band / 2 + 0.5 : h / 2 + 1, tall ? 16 : Math.min(20, w * 0.15), '#fff', { align: tall ? 'center' : 'left', line: 4 });
    if (pts !== '') word(g, pts, w - (tall ? 15 : w * 0.14), tall ? (h - band) / 2 + 2 : h / 2 + 1, tall ? 21 : Math.min(24, w * 0.18), o.lost ? '#cfc6ff' : '#ffd23f', { line: 5 });
    if (o.lost) { g.fillStyle = 'rgba(16,10,38,0.6)'; rr(g, 0, 0, w, h, 9); g.fill(); }
    if (o.me || o.next || o.gold) { g.strokeStyle = o.gold ? '#ffd23f' : o.me ? '#ffffff' : '#ff8a5c'; g.lineWidth = 3.4; rr(g, 0, 0, w, h, 9); g.stroke(); }
    g.restore();
  }
  function drawCup(g, G0) {
    const W = view.W, H = view.H, tall = view.tall, c = save.cup, now = round(c), live = !c.done, t = G0.wait; stage(g, G0.t, kitOf(CHARS[c.me]));
    const champ = live ? -1 : field(c, 4)[0], ty = tall ? 46 : 34; word(g, live ? ROUNDS[now] : 'KNOCKED OUT', W / 2, ty, tall ? 46 : 40, '#fff', { line: 10 });
    word(g, live ? LEVELS[c.level].name + ' CUP' : 'THE CUP GOES TO ' + CHARS[champ].name.toUpperCase(), W / 2, ty + (tall ? 38 : 33), tall ? 19 : 18, '#ffd23f', { line: 4 });
    // Where every team goes. Seven columns: the left half of the draw, the final in the middle, the right half.
    const m = tall ? 8 : 14, top = tall ? 118 : 88, end = H - (tall ? 182 : 76), cw = (W - m * 2) / 7, rh = (end - top) / 8, w = cw - (tall ? 7 : 16), h = Math.min(tall ? 84 : 41, rh - (tall ? 8 : 5)), mid = (top + end) / 2;
    const place = (r, i) => { // The middle of slot i of round r.
      if (r === 3) return [W / 2, mid + (i ? 1 : -1) * (h / 2 + (tall ? 20 : 16))]; const half = 8 >> r, right = i >= half, n = 1 << r, j = i % half, y = top + (j * n + n / 2) * rh + (r ? 0 : (j % 2 ? -1 : 1) * (tall ? 2 : 1.5));
      return [m + cw * ((right ? 6 - r : r) + 0.5), y];
    };
    g.lineCap = g.lineJoin = 'round'; const fields = [0, 1, 2, 3].map((r) => (r <= c.res.length ? field(c, r) : null));
    for (let r = 0; r < 3; r++) for (let i = 0; i < 16 >> r; i++) { const [x, y] = place(r, i), [x2, y2] = place(r + 1, i >> 1), d = i >= 8 >> r ? -1 : 1, xm = x + d * (w / 2 + (cw - w) / 2), mine = fields[r + 1] && fields[r][i] === c.me && fields[r + 1][i >> 1] === c.me; g.strokeStyle = mine ? '#ffd23f' : 'rgba(255,255,255,0.22)'; g.lineWidth = mine ? 4 : 2.5; g.beginPath(); g.moveTo(x + d * w / 2, y); g.lineTo(xm, y); g.lineTo(xm, y2); g.lineTo(x2 - d * w / 2, y2); g.stroke(); }
    const newest = live ? now : 3, fy = mid - h - (tall ? 38 : 27), ts = tall ? clamp((rh * 2 - h / 2 - 8) / 112, 0.6, 1.3) : clamp((fy - 13 - top) / 106, 0.5, 1.05); trophy(g, W / 2, tall ? top + ts * 108 : fy - 14, ts); word(g, 'FINAL', W / 2, fy, tall ? 22 : 17, '#ffd23f', { line: 4 });
    for (let r = 0; r < 4; r++) for (let i = 0; i < 16 >> r; i++) {
      const [x, y] = place(r, i), who = fields[r] ? fields[r][i] : -1, res = c.res[r], pts = res ? res[i >> 1][i % 2] : '', lost = !!res && res[i >> 1][i % 2] < res[i >> 1][1 - i % 2], me = who === c.me, cur = live && r === now;
      const pop = r === newest || (!live && r > c.out) ? clamp((t - 0.25 - (r - (live ? now : c.out + 1)) * 0.5 - i * (r ? 0.1 : 0.045)) / 0.22, 0, 1) : 1;
      slot(g, G0, x - w / 2, y - h / 2, w, h, who, pts, { lost, me: me && !lost, next: cur && who >= 0 && fields[r][i ^ 1] === c.me, gold: r === 3 && who === champ && !lost && !live, pop, flip: r < 3 ? i >= 8 >> r : i === 1 });
    }
    // The buttons.
    const bh = tall ? 66 : 50, by = tall ? H - 158 : H - 62, menu = () => { A.click(); G0.toMenu(); };
    const fresh = () => { if (live && c.res.length && !(G0.sure > G0.t)) { A.click(); G0.sure = G0.t + 3; return; } A.click(); G0.sure = 0; G0.openPick(true); }, freshText = live && G0.sure > G0.t ? 'SURE?' : 'NEW CUP';
    if (live) { const foe = CHARS[cupFoe(c)], go = () => { A.click(); G0.match(); }, x = tall ? 20 : W / 2 - 170; button(g, G0, 'play', x, by, tall ? W - 40 : 340, bh, 'PLAY ' + foe.name.toUpperCase(), go, { px: tall ? 28 : 21 }); if (tall) { button(g, G0, 'new', 20, by + bh + 16, (W - 56) / 2, 54, freshText, fresh, { col: '#6b46d8', px: 22 }); button(g, G0, 'menu', 36 + (W - 56) / 2, by + bh + 16, (W - 56) / 2, 54, 'MENU', menu, { col: '#5a5080', px: 22 }); } else { button(g, G0, 'new', W - 164, by, 144, bh, freshText, fresh, { col: '#6b46d8', px: 21 }); button(g, G0, 'menu', 20, by, 144, bh, 'MENU', menu, { col: '#5a5080', px: 21 }); } }
    else { const bw = tall ? W - 40 : 300; button(g, G0, 'new', tall ? 20 : W / 2 - bw - 8, by, bw, bh, 'NEW CUP', fresh, { px: 26 }); button(g, G0, 'menu', tall ? 20 : W / 2 + 8, tall ? by + bh + 16 : by, bw, tall ? 54 : bh, 'MENU', menu, { col: '#5a5080', px: 24 }); }
  }
  // You won it.
  function drawChamp(g, G0) {
    const W = view.W, H = view.H, tall = view.tall, c = save.cup, me = CHARS[c.me], kit = kitOf(me), t = G0.wait; stage(g, G0.t, kit);
    const px = tall ? W / 2 : W * 0.27, fy = tall ? H * 0.585 : H - 56, room = tall ? H * 0.585 - 128 : H - 74, sc = Math.min(tall ? 2.1 : 2, room / (230 * me.s)), rise = ease(clamp(t / 0.5, 0, 1)), s = sc * me.s, hop = Math.abs(Math.sin(t * 4.2)) * 7;
    const c2 = g.createRadialGradient(px, fy - 190 * sc, 10, px, fy - 190 * sc, 260); c2.addColorStop(0, 'rgba(255,220,120,0.5)'); c2.addColorStop(1, 'rgba(255,220,120,0)'); g.fillStyle = c2; g.fillRect(px - 270, fy - 190 * sc - 270, 540, 540);
    g.fillStyle = LINE; rr(g, px - 113, fy - 3, 226, 80, 12); g.fill(); g.fillStyle = dark(kit, 0.15); rr(g, px - 110, fy, 220, 80, 10); g.fill(); g.fillStyle = light(kit, 0.25); rr(g, px - 110, fy, 220, 12, 6); g.fill(); if (tall) { g.fillStyle = dark(mix('#3a1f66', kit, 0.25), 0.35); g.fillRect(0, fy + 48, W, H); } word(g, '1', px, fy + 32, 32, '#ffd23f');
    g.save(); g.translate(px, fy - hop + (1 - rise) * 60); g.scale(s, s); g.globalAlpha = rise; drawBody(g, me, { ...REST, nx: 0, ny: -133, fx: 25, fy: -133, ax: -11, bx: 12, hip: -37 + Math.sin(t * 8.4), head: -0.12 }, 'happy', { between: () => trophy(g, 12, -127, 0.78) }); g.restore();
    // Paper falling all the time.
    const cols = [kit, me.kit.b, '#ffd23f', '#ffffff']; for (let i = 0; i < 70; i++) { const v = 70 + (i * 37) % 80, y = ((i * 97) % (H + 40) + t * v) % (H + 40) - 20, x = (i * 173) % W + Math.sin(t * 1.6 + i) * 16; g.save(); g.translate(x, y); g.rotate(t * (i % 5 - 2) + i); g.fillStyle = cols[i % 4]; const q = Math.abs(Math.cos(t * 5 + i)); g.fillRect(-5, -3 * q - 0.6, 10, 6 * q + 1.2); g.restore(); }
    const x = tall ? W / 2 : W * 0.71, y = tall ? 52 : 74, k = clamp(t / 0.3, 0, 1); g.save(); g.translate(x, y); g.scale(lerp(2, 1, ease(k)), lerp(2, 1, ease(k))); g.globalAlpha = k; g.rotate(-0.03); word(g, 'CHAMPION!', 0, 0, tall ? 72 : 68, '#ffd23f', { line: 14, drop: 5 }); g.restore();
    word(g, me.name.toUpperCase(), x, y + 54, 28, '#fff'); if (!tall) word(g, me.team + ' win the ' + LEVELS[c.level].name.toLowerCase() + ' cup', x, y + 82, 17, light(kit, 0.6), { line: 4 });
    // The way there.
    const lw = tall ? W - 60 : Math.min(420, W * 0.46), lh = tall ? Math.min(52, (H - fy - 172) / 4) : 52, y0 = tall ? fy + 62 : y + 112;
    for (let r = 0; r < 4; r++) { const f = field(c, r), i = f.indexOf(c.me), foe = CHARS[f[i ^ 1]], m = c.res[r][i >> 1], a = clamp((t - 0.5 - r * 0.15) / 0.2, 0, 1), yy = y0 + r * lh; g.globalAlpha = a; g.fillStyle = 'rgba(14,8,34,0.72)'; rr(g, x - lw / 2, yy, lw, lh - 7, 11); g.fill(); g.save(); rr(g, x + lw / 2 - 152, yy, 52, lh - 7, 4); g.clip(); headAt(g, foe, x + lw / 2 - 128, yy + lh - 8, Math.min(0.74, (lh - 7) / 56), -1, 'sad'); g.restore(); word(g, ROUNDS[r], x - lw / 2 + 16, yy + (lh - 7) / 2 + 1, tall ? 19 : 18, '#fff', { align: 'left', line: 3 }); word(g, foe.code, x + lw / 2 - 192, yy + (lh - 7) / 2 + 1, 18, light(kitOf(foe), 0.4), { line: 3 }); word(g, m[i % 2] + ' : ' + m[1 - i % 2], x + lw / 2 - 48, yy + (lh - 7) / 2 + 1, 23, '#ffd23f', { line: 4 }); g.globalAlpha = 1; }
    const by = tall ? H - 88 : H - 66, bw = tall ? (W - 76) / 2 : (lw - 16) / 2, bx = x - (bw * 2 + 16) / 2; button(g, G0, 'new', bx, by, bw, tall ? 62 : 50, 'NEW CUP', () => { A.click(); G0.openPick(true); }, { px: 24 }); button(g, G0, 'menu', bx + bw + 16, by, bw, tall ? 62 : 50, 'MENU', () => { A.click(); G0.toMenu(); }, { col: '#5a5080', px: 24 });
  }


  /* ---------- Buttons, on the screen and for fingers ---------- */
  const fingers = new Map(); // pointerId -> where that finger is, and the button it is on.
  const tapped = new Set(); // Buttons pressed since the last step, so a tap that is over before the game looks still counts.
  let touch = NOKEYS(), lastPad = 0, padAt = -1, padUp = -1, wasTall = view.tall;
  const noFingers = () => { fingers.clear(); tapped.clear(); touch = NOKEYS(); };
  // The buttons for a thumb. Sideways they lie over the bottom corners, upright under the picture.
  function pads() {
    const W = view.W, H = view.H;
    if (view.tall) { const y = view.top + view.h, h = H - y, k = clamp(h / 290, 0.6, 1.06), m = y + h * 0.5 + 14 * k; return [
      { act: 'l', x: 74 * k, y: m + 24 * k, r: 58 * k, icon: 'left' }, { act: 'r', x: 202 * k, y: m + 24 * k, r: 58 * k, icon: 'right' },
      { act: 'act', x: W - 82 * k, y: m + 40 * k, r: 68 * k }, { act: 'jump', x: W - 210 * k, y: m + 74 * k, r: 48 * k }, { act: 'dash', x: W - 190 * k, y: m - 42 * k, r: 44 * k }, { act: 'sup', x: W - 74 * k, y: m - 88 * k, r: 48 * k }]; }
    return [{ act: 'l', x: 72, y: H - 62, r: 52, icon: 'left' }, { act: 'r', x: 188, y: H - 62, r: 52, icon: 'right' },
      { act: 'act', x: W - 70, y: H - 72, r: 60 }, { act: 'jump', x: W - 182, y: H - 54, r: 46 }, { act: 'dash', x: W - 280, y: H - 50, r: 41 }, { act: 'sup', x: W - 54, y: H - 188, r: 44 }];
  }
  // Which button a finger is on. It stays on the button it pressed until it is clearly on another one, so a thumb that rolls a
  // little while it holds SHOOT doesn't let go too early. The arrows share the left side: a thumb slides from one to the other.
  function padOf(f, list) {
    const off = (b) => Math.hypot(f.x - b.x, f.y - b.y) / b.r; let best = null, near = 1.5; for (const b of list) { const d = off(b); if (d < near) { near = d; best = b; } }
    if (f.pad || (!f.on && best && best.icon)) { f.pad = true; return f.x < (list[0].x + list[1].x) / 2 ? list[0] : list[1]; }
    const own = list.find((b) => b.act === f.on); if (own && best !== own && off(own) < 2 && !(near < 0.9)) best = own; if (best && best.icon && f.on) best = own && off(own) < 2 ? own : null;
    f.on = best ? best.act : f.on; return best;
  }
  function readTouch(g) {
    if (view.tall !== wasTall) { wasTall = view.tall; noFingers(); } // The phone was turned: the buttons are somewhere else now.
    const t = NOKEYS(); if (g.phase === 'play' && fingers.size) { const list = pads(); for (const f of fingers.values()) { const b = padOf(f, list); if (b) { if (b.act === 'dash') t.dash = 2; else t[b.act] = true; } } }
    touch = t;
  }
  function padDown(g, f) {
    const b = padOf(f, pads()); if (!b) return; tapped.add(b.act); if (!b.icon) return;
    const dir = b.act === 'r' ? 1 : -1; if (dir === lastPad && g.t - padAt < 0.28 && g.t - padUp < 0.2) { g.tapDash = dir; lastPad = 0; } else lastPad = dir; padAt = g.t; // Two quick taps on an arrow: a dash.
  }
  function icon(g, kind, s) {
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = s * 0.16;
    if (kind === 'left' || kind === 'right') { const d = kind === 'left' ? -1 : 1; g.beginPath(); g.moveTo(d * s * 0.42, 0); g.lineTo(-d * s * 0.26, -s * 0.42); g.lineTo(-d * s * 0.26, s * 0.42); g.closePath(); g.fill(); g.stroke(); }
    if (kind === 'dash') { for (const o of [-0.36, 0.1]) { g.beginPath(); g.moveTo(s * o, -s * 0.36); g.lineTo(s * (o + 0.36), 0); g.lineTo(s * o, s * 0.36); g.stroke(); } }
    if (kind === 'up') { g.beginPath(); g.moveTo(-s * 0.38, s * 0.12); g.lineTo(0, -s * 0.3); g.lineTo(s * 0.38, s * 0.12); g.stroke(); }
    if (kind === 'bolt') { g.beginPath(); g.moveTo(s * 0.12, -s * 0.55); g.lineTo(-s * 0.34, s * 0.1); g.lineTo(-s * 0.02, s * 0.1); g.lineTo(-s * 0.12, s * 0.55); g.lineTo(s * 0.34, -s * 0.12); g.lineTo(s * 0.02, -s * 0.12); g.closePath(); g.fill(); }
  }
  // The super button fills up like a glass.
  function fillUp(g, G0, me, r) {
    const y = r - 2 * r * me.power / 100, w = Math.sin(G0.t * 5) * 2.5; g.save(); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip(); g.fillStyle = me.gainT < 0.25 ? '#fff3b0' : '#ffb81f'; g.beginPath(); g.moveTo(-r, y + w); g.quadraticCurveTo(-r / 2, y - w * 2, 0, y); g.quadraticCurveTo(r / 2, y + w * 2, r, y - w); g.lineTo(r, r); g.lineTo(-r, r); g.closePath(); g.fill(); g.restore();
  }
  function drawPads(g, G0) {
    const me = G0.p[0], mine = G0.ball.owner === me, dr = dunkOf(me), near = mine && toHoop(me) < Math.max(dr, 88), calm = mine ? 1 : 1 - clamp(me.greed, 0, 1);
    for (const b of pads()) {
      const on = b.act === 'dash' ? !!touch.dash : touch[b.act], full = b.act !== 'sup' || canSuper(G0, me), col = b.act === 'act' ? (mine ? '#ff7a1c' : '#2f9cff') : b.act === 'sup' ? '#ffc21c' : b.act === 'jump' ? '#8a5cff' : '#5a5080';
      g.save(); g.translate(b.x, b.y); if (on) g.scale(0.93, 0.93); g.globalAlpha = on ? 0.95 : full ? 0.9 : 0.4;
      const low = b.act === 'sup' && me.power < 100; if (low) g.globalAlpha = 0.9; else if (b.act === 'sup' && !full) g.globalAlpha = 0.6; // Full, but not now: still yellow.
      g.fillStyle = LINE; disc(g, 0, 3, b.r + 3); g.fillStyle = low ? '#5a5080' : col; disc(g, 0, 0, b.r); if (low) fillUp(g, G0, me, b.r); g.fillStyle = 'rgba(255,255,255,0.2)'; g.beginPath(); g.arc(0, 0, b.r, Math.PI, TAU); g.fill(); g.globalAlpha = full ? 1 : 0.5;
      if (b.act === 'act' && calm < 0.95) { g.fillStyle = 'rgba(14,8,34,0.45)'; disc(g, 0, 0, b.r); g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, b.r - 4, -Math.PI / 2, -Math.PI / 2 + TAU * calm); g.stroke(); } // Filling up: wait for it.
      if (b.icon) icon(g, b.icon, b.r);
      else if (b.act === 'act') word(g, mine ? (near ? (dr ? 'DUNK' : 'LAY UP') : 'SHOOT') : 'STEAL', 0, 1, b.r * (near && !dr ? 0.36 : 0.42), calm < 0.95 ? '#a9bfe0' : '#fff');
      else if (b.act === 'jump') { const over = canLeap(G0, me, G0.p[1]); if (over) { g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, b.r - 2, 0, TAU); g.stroke(); } word(g, mine ? 'FAKE' : over ? 'OVER' : 'BLOCK', 0, 1, b.r * 0.46, '#fff'); }
      else if (b.act === 'dash') icon(g, 'dash', b.r);
      else { if (low) g.globalAlpha = 0.9; icon(g, 'bolt', b.r * (full ? 1 + Math.sin(G0.t * 9) * 0.08 : 0.9)); }
      g.restore();
    }
  }

  /* ---------- The scoreboard ---------- */
  function headAt(g, c, x, y, s, face, m = 'normal') { g.save(); g.translate(x, y); g.scale(s * face, s); drawHead(g, c, m, {}); g.restore(); }
  function drawScore(g, G0) {
    const W = view.W, mid = W / 2, tall = view.tall, w = tall ? 190 : 214, y = tall ? 16 : 10, h = 46;
    G0.p.forEach((p, i) => {
      const s = i ? 1 : -1, x = i ? mid + 46 : mid - 46 - w, c = p.c, kit = kitOf(c);
      g.fillStyle = LINE; rr(g, x - 3, y - 3, w + 6, h + 6, 13); g.fill(); g.fillStyle = kit; rr(g, x, y, w, h, 10); g.fill(); g.fillStyle = 'rgba(255,255,255,0.17)'; rr(g, x, y, w, h * 0.45, 10); g.fill();
      g.save(); rr(g, x, y - 26, w, h + 26, 10); g.clip(); headAt(g, c, i ? x + w - 28 : x + 28, y + 52, 0.8, -s, p.mood); g.restore();
      word(g, c.short, i ? x + w - 60 : x + 60, y + 17, 20, '#fff', { align: i ? 'right' : 'left' });
      word(g, G0.score[i], i ? x + 26 : x + w - 26, y + h / 2 + 1, 34, '#fff');
      // The super bar: what you have in yellow, what you just won in white, and a shine that runs along it while it fills.
      const bx = i ? x + 54 : x + 60, bw = w - 114, by = y + 28, bh = 13, full = p.power >= 100 || p.boostT > 0, at = (k) => bw * clamp(k, 0, 100) / 100; g.save(); g.fillStyle = LINE; rr(g, bx - 2, by - 2, bw + 4, bh + 4, 7); g.fill(); rr(g, bx, by, bw, bh, 5.5); g.fillStyle = '#4a3f6e'; g.fill(); g.clip();
      if (i) { g.translate(bx * 2 + bw, 0); g.scale(-1, 1); }
      g.fillStyle = '#fff'; g.fillRect(bx, by, at(p.power), bh); g.fillStyle = full && Math.sin(G0.t * 12) > 0 ? '#ffe98a' : '#ffc21c'; g.fillRect(bx, by, at(p.boostT > 0 ? p.power : p.shown), bh); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(bx, by, at(p.power), bh * 0.4);
      if (p.boostT <= 0) { g.beginPath(); g.rect(bx, by, at(p.power), bh); g.clip(); g.fillStyle = 'rgba(255,255,255,0.6)'; const q = bx - 20 + (G0.t * (full ? 1.3 : 0.6) % 1) * (bw + 30); g.beginPath(); g.moveTo(q, by + bh); g.lineTo(q + 8, by); g.lineTo(q + 17, by); g.lineTo(q + 9, by + bh); g.fill(); }
      g.restore();
    });
    const low = G0.clock <= 10 && !G0.golden; g.fillStyle = LINE; rr(g, mid - 43, y - 6, 86, h + 14, 13); g.fill(); g.fillStyle = low ? '#6e1226' : '#241a45'; rr(g, mid - 40, y - 3, 80, h + 8, 10); g.fill();
    if (G0.golden) { word(g, 'NEXT', mid, y + 14, 17, '#ffd23f'); word(g, 'WINS', mid, y + 34, 17, '#ffd23f'); }
    else word(g, low ? G0.clock.toFixed(1) : Math.ceil(G0.clock), mid, y + h / 2 + 2, low ? 28 : 34, low ? '#ff8f8f' : '#fff');
    if (G0.shotClock < 5 && G0.ball.owner && G0.play === 'play') { g.fillStyle = LINE; rr(g, mid - 25, y + h + 12, 50, 28, 8); g.fill(); word(g, Math.ceil(G0.shotClock), mid, y + h + 27, 20, '#ff6b6b'); }
  }
  function drawBanner(g, G0) {
    const b = G0.banner; if (!b) return; const k = b.t < 0.16 ? lerp(2.2, 1, ease(b.t / 0.16)) : 1, a = b.t > b.hold ? 1 - (b.t - b.hold) / 0.25 : Math.min(1, b.t / 0.08);
    g.save(); g.globalAlpha = clamp(a, 0, 1); g.translate(view.W / 2, view.tall ? view.top + 70 : 128); g.rotate(-0.035); g.scale(k, k); word(g, b.text, 0, 0, Math.min(56, view.W / (b.text.length * 0.56)), b.color, { line: 12, drop: 4 }); g.restore();
  }

  /* ---------- Menus ---------- */
  function button(g, G0, id, x, y, w, h, text, fn, o = {}) {
    const i = G0.ui.length, on = G0.sel === i && !o.skip; if (!o.skip || o.always) G0.ui.push({ id, x, y, w, h, fn, skip: o.skip });
    g.save(); g.translate(x + w / 2, y + h / 2); if (on) { const s = 1.03 + Math.sin(G0.t * 6) * 0.008; g.scale(s, s); }
    g.fillStyle = LINE; rr(g, -w / 2 - 3, -h / 2 - 3, w + 6, h + 11, 17); g.fill(); g.fillStyle = dark(o.col || '#ff7a1c', 0.4); rr(g, -w / 2, -h / 2 + 4, w, h, 14); g.fill(); g.fillStyle = o.col || '#ff7a1c'; rr(g, -w / 2, -h / 2, w, h, 14); g.fill(); g.fillStyle = 'rgba(255,255,255,0.18)'; rr(g, -w / 2, -h / 2, w, h * 0.46, 14); g.fill();
    if (on) { g.strokeStyle = '#fff'; g.lineWidth = 3.4; rr(g, -w / 2, -h / 2, w, h, 14); g.stroke(); }
    word(g, text, 0, o.sub ? -h * 0.13 : 1, o.px || Math.min(30, h * 0.52), '#fff'); if (o.sub) word(g, o.sub, 0, h * 0.27, FINGERS ? 18 : 13.5, '#ffe9cf', { line: 3 }); g.restore();
  }
  function dim(g, a) { g.fillStyle = 'rgba(14,8,34,' + a + ')'; g.fillRect(0, 0, view.W, view.H); }
  function drawMenu(g, G0) {
    const W = view.W, H = view.H, mid = W / 2, tall = view.tall; dim(g, 0.45);
    const y = tall ? H * 0.2 : 96; g.save(); g.translate(mid, y); g.rotate(-0.04); word(g, 'DUNK', -((tall ? 0 : 4) + (tall ? 0 : 112)), tall ? -44 : 0, tall ? 104 : 96, '#ffd23f', { line: 18, drop: 6 }); word(g, 'DUEL', tall ? 0 : 120, tall ? 52 : 0, tall ? 104 : 96, '#ff6a2b', { line: 18, drop: 6 }); g.restore();
    const w = tall ? Math.min(400, W - 60) : 330, h = tall ? 78 : 66, y0 = tall ? H * 0.37 : 186; let row = y0;
    const cup = save.cup && !save.cup.done ? 'Carry on: ' + ROUNDS[round(save.cup)].toLowerCase() : save.cups ? 'Cups won: ' + save.cups : '16 teams, 4 rounds, 1 trophy';
    button(g, G0, 'cup', mid - w / 2, row, w, h, 'KNOCKOUT CUP', () => { A.click(); G0.openCup(); }, { sub: cup }); row += h + 20;
    button(g, G0, 'one', mid - w / 2, row, w, h, 'QUICK MATCH', () => { A.click(); G0.openPick(); }, { col: '#2f8fff', sub: 'Pick your rival' }); row += h + 20;
    button(g, G0, 'level', mid - w / 2, row, w, 52, 'LEVEL: ' + LEVELS[save.level].name, () => { A.click(); save.level = (save.level + 1) % 3; keep(); }, { col: '#6b46d8', px: 23 }); row += 52 + 24;
    if (tall) { // Upright there is room for how to play.
      const x = 34, w2 = W - 68, y1 = Math.max(row + 10, H * 0.6), rows = [['SHOOT', 'Hold it to jump, let go in the green', '#ff7a1c'], ['STEAL', 'One good try. Mash it and you fall', '#2f9cff'], ['BLOCK', 'Jump up. With the ball it is a fake', '#8a5cff'], ['OVER', 'BLOCK, when your rival got past you', '#8a5cff'], ['DASH', 'Or two quick taps on an arrow', '#5a5080'], ['SUPER', 'When the ring over you is full', '#ffc21c']], rh = Math.min(62, (H - y1 - 36) / 6);
      if (rh > 36) rows.forEach(([a, b, col], i) => { const yy = y1 + i * rh; g.fillStyle = 'rgba(30,19,66,0.9)'; rr(g, x, yy, w2, rh - 8, 12); g.fill(); g.fillStyle = col; rr(g, x + 4, yy + 4, 108, rh - 16, 9); g.fill(); word(g, a, x + 58, yy + (rh - 8) / 2 + 1, 19, '#fff', { line: 4 }); word(g, b, x + 126, yy + (rh - 8) / 2 + 1, 19, '#efe9ff', { align: 'left', line: 0 }); });
      else ['Hold SHOOT to jump, let go in the green.', 'Tap STEAL once. Mash it and you fall.', 'Two quick taps on an arrow is a dash.'].forEach((s, i) => word(g, s, mid, row + 16 + i * 32, 22, i % 2 ? '#cfc6ff' : '#fff', { line: 5 }));
    } else if (FINGERS) { word(g, 'Hold SHOOT to jump and let go in the green.', mid, row + 14, 23, '#fff', { line: 5 }); word(g, 'Two quick taps on an arrow is a dash.', mid, row + 44, 23, '#cfc6ff', { line: 5 }); }
    else { const L = [['MOVE', 'A D'], ['SHOOT', 'SPACE'], ['STEAL', 'E'], ['BLOCK / FAKE', 'W'], ['DASH', 'SHIFT'], ['SUPER', 'Z']]; const cw = Math.min(150, (W - 40) / 6); L.forEach(([a, b], i) => { const x = mid + (i - 2.5) * cw; g.fillStyle = 'rgba(14,8,34,0.72)'; rr(g, x - cw / 2 + 5, row, cw - 10, 62, 12); g.fill(); word(g, b, x, row + 23, 22, '#ffd23f'); word(g, a, x, row + 46, 14, '#fff', { line: 3 }); }); word(g, 'One steal at a time: mash E and you fall over.   Z works when the ring over your head is full.', mid, row + 84, 15, '#cfc6ff', { line: 3 }); }
  }
  const demoPose = (t) => { const s = Math.sin(t * 3); return { ...REST, hip: -37 + s, ax: -12, bx: 13, nx: 27, ny: -52 - Math.abs(Math.sin(t * 7)) * 8, fx: -2 + 20, fy: -58 + s }; };
  function drawPick(g, G0) {
    const W = view.W, H = view.H, tall = view.tall, c = CHARS[G0.sel < N ? G0.sel : G0.shown || 0]; if (G0.sel < N) G0.shown = G0.sel;
    let bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#1b1242'); bg.addColorStop(1, '#3a1f66'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.save(); g.globalAlpha = 0.5; const kit = kitOf(c); g.fillStyle = kit; g.beginPath(); if (tall) { g.moveTo(0, 74); g.lineTo(W, 40); g.lineTo(W, H * 0.36); g.lineTo(0, H * 0.42); } else { g.moveTo(0, 0); g.lineTo(W * 0.4, 0); g.lineTo(W * 0.31, H); g.lineTo(0, H); } g.fill(); g.restore();
    const title = G0.cup ? 'PICK YOUR TEAM' : G0.who === 0 ? 'PICK YOUR STAR' : 'PICK YOUR RIVAL';
    const big = FINGERS, low = tall && H < 800, px = tall ? 128 : W * 0.175, fy = tall ? H * (low ? 0.37 : 0.355) : big ? 224 : 288, sc = Math.min(1.75, (fy - (low ? 56 : tall ? 66 : 18)) / (140 * c.s)); // big: larger letters, a phone shows them small.
    g.fillStyle = 'rgba(14,8,34,0.4)'; oval(g, px, fy + 3, 76, 14); g.fill(); g.save(); g.translate(px, fy); g.scale(sc * c.s, sc * c.s); const t = G0.t, u = Math.abs(Math.sin(t * 7));
    drawBody(g, c, demoPose(t), 'normal', { blink: Math.sin(t * 1.3) > 0.985, lx: 0.3, between: () => drawBall(g, 27, -13 - u * 30, t * 2) }); g.restore();
    // Name, team and what they are good at.
    const ix = tall ? 262 : 22, iw = tall ? W - 278 : W * 0.3, iy = low ? 62 : tall ? 88 : big ? 246 : 312, row = tall ? (low ? 21 : 23) : big ? 20 : 18, al = { align: 'left' };
    word(g, c.name.toUpperCase(), ix, iy + 6, Math.min(tall ? 29 : 26, iw / (c.name.length * 0.56)), '#fff', al); word(g, c.team, ix, iy + 31, Math.min(big ? 19 : 17, iw / (c.team.length * 0.52)), light(kit, 0.68), { ...al, line: 3 });
    c.st.forEach((v, i) => { const y = iy + 54 + i * row, b0 = big ? 84 : 74; word(g, STAT[i], ix, y, big ? 16.5 : 13.5, '#fff', { ...al, line: 3 }); for (let k = 0; k < 10; k++) { g.fillStyle = k < v ? '#ffd23f' : 'rgba(255,255,255,0.16)'; rr(g, ix + b0 + k * (iw - b0 - 4) / 10, y - 6, (iw - b0 - 4) / 10 - 2.5, 11, 3); g.fill(); } });
    // The signature move, then the super.
    const sy = iy + 54 + row * 4 + (big && low ? 4 : big ? 9 : 11), small = big ? 16.5 : 13, S0 = SUPERS[c.sup], S1 = SIGS[c.sig], gap2 = big ? 62 : tall ? 58 : 50;
    word(g, S1.name, ix, sy, big ? 20 : 17, '#5dff8f', { ...al, line: 4 }); wrap(g, S1.text, ix, sy + (big ? 19 : 17), iw, small);
    if (!FINGERS) { g.fillStyle = '#ffd23f'; rr(g, ix, sy + gap2 - 10, 20, 19, 5); g.fill(); word(g, 'Z', ix + 10, sy + gap2 + 0.5, 15, '#3a2470', { line: 0 }); } word(g, S0.name, ix + (FINGERS ? 0 : 27), sy + gap2, big ? 20 : 17, '#ffd23f', { ...al, line: 4 }); wrap(g, S0.text, ix, sy + gap2 + (big ? 19 : 17), iw, small);
    // The cards.
    const gx = tall ? 20 : W * 0.4 + 12, gw = W - gx - 20, gy = low ? 336 : tall ? Math.max(392, H * 0.46) : 72, cols = 4, rows = Math.ceil(N / cols), gap = tall ? 12 : 9, cw = (gw - gap * 3) / 4, ch = Math.min(136, (H - gy - (tall ? 100 : 72)) / rows - gap - 4);
    word(g, title, tall ? W / 2 : gx + gw / 2, low ? 28 : tall ? 38 : 42, tall ? 30 : 32, '#fff');
    CHARS.forEach((q, i) => {
      const x = gx + (i % cols) * (cw + gap), y = gy + Math.floor(i / cols) * (ch + gap + 4), on = G0.sel === i, k = kitOf(q), taken = G0.who === 1 && i === save.me;
      G0.ui.push({ id: 'c' + i, x, y, w: cw, h: ch, fn: () => { if (taken) { A.tone(150, 0.2, 'square', 0.04); return; } G0.choose(i); }, card: true });
      g.save(); g.globalAlpha = taken ? 0.35 : 1; g.fillStyle = LINE; rr(g, x - 3, y - 3, cw + 6, ch + 10, 15); g.fill(); g.fillStyle = dark(k, 0.35); rr(g, x, y, cw, ch, 12); g.fill(); g.save(); rr(g, x, y, cw, ch - 26, 12); g.clip(); bg = g.createLinearGradient(0, y, 0, y + ch); bg.addColorStop(0, light(k, 0.12)); bg.addColorStop(1, dark(k, 0.2)); g.fillStyle = bg; g.fillRect(x, y, cw, ch);
      const hs = Math.min(cw / 62, (ch - 32) / 74); g.fillStyle = q.kit.a; g.strokeStyle = LINE; g.lineWidth = 3; g.beginPath(); g.moveTo(x + cw / 2 - 34 * hs, y + ch); g.quadraticCurveTo(x + cw / 2 - 30 * hs, y + ch - 26 - 12 * hs, x + cw / 2, y + ch - 26 - 11 * hs); g.quadraticCurveTo(x + cw / 2 + 30 * hs, y + ch - 26 - 12 * hs, x + cw / 2 + 34 * hs, y + ch); g.closePath(); g.stroke(); g.fill(); headAt(g, q, x + cw / 2 - 1, y + ch - 26 - 7 * hs, hs * (on ? 1.05 : 1), 1, on ? 'happy' : 'normal'); g.restore();
      word(g, q.short, x + cw / 2, y + ch - 12, 17, '#fff'); word(g, q.code, x + 7, y + 13, 13, light(k, 0.55), { align: 'left', line: 3 }); if (on) { g.strokeStyle = '#fff'; g.lineWidth = 4; rr(g, x, y, cw, ch, 12); g.stroke(); } if (taken) { g.globalAlpha = 1; word(g, 'YOU', x + cw / 2, y + ch / 2 - 14, 24, '#ffd23f'); } g.restore();
    });
    const by = gy + rows * (ch + gap + 4) + (tall ? 14 : 8), bh = tall ? 62 : 50; const back = () => { A.click(); if (G0.who === 1) { G0.who = 0; G0.sel = save.me; } else G0.toMenu(); };
    button(g, G0, 'back', gx, by, 130, bh, 'BACK', back, { col: '#5a5080', px: 22 }); const can = G0.shown ?? 0;
    button(g, G0, 'go', gx + gw - (gw - 144), by, gw - 144, bh, G0.cup ? 'ENTER AS ' + CHARS[can].short : G0.who === 0 ? 'PICK ' + CHARS[can].short : 'PLAY AGAINST ' + CHARS[can].short, () => { if (G0.who === 1 && can === save.me) { A.tone(150, 0.2, 'square', 0.04); return; } G0.choose(can); }, { px: 22 });
  }
  function wrap(g, text, x, y, w, px) { g.font = '600 ' + px + 'px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#efe9ff'; let line = ''; for (const t of text.split(' ')) { if (g.measureText(line + t).width > w && line) { g.fillText(line.trim(), x, y); y += px * 1.25; line = ''; } line += t + ' '; } g.fillText(line.trim(), x, y); }
  function drawVs(g, G0) {
    const W = view.W, H = view.H, k = ease(clamp(G0.wait / 0.4, 0, 1)), out = clamp((G0.wait - 2.15) / 0.25, 0, 1), tall = view.tall;
    G0.p.forEach((p, i) => {
      const s = i ? 1 : -1, off = (1 - k + out) * (tall ? W : W * 0.6) * s, kit = kitOf(p.c); g.save(); g.translate(off, 0); g.beginPath();
      if (tall) { if (i) { g.moveTo(0, H * 0.54); g.lineTo(W, H * 0.46); g.lineTo(W, H); g.lineTo(0, H); } else { g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, H * 0.46); g.lineTo(0, H * 0.54); } } else if (i) { g.moveTo(W * 0.54, 0); g.lineTo(W, 0); g.lineTo(W, H); g.lineTo(W * 0.46, H); } else { g.moveTo(0, 0); g.lineTo(W * 0.54, 0); g.lineTo(W * 0.46, H); g.lineTo(0, H); }
      g.closePath(); g.save(); g.clip(); const c = g.createLinearGradient(0, 0, 0, H); c.addColorStop(0, dark(kit, 0.1)); c.addColorStop(1, dark(kit, 0.6)); g.fillStyle = c; g.fillRect(0, 0, W, H); g.globalAlpha = 0.12; word(g, p.c.num, tall ? W * (i ? 0.75 : 0.25) : W * (i ? 0.78 : 0.22), tall ? H * (i ? 0.75 : 0.22) : H * 0.42, 330, '#fff', { line: 0 }); g.globalAlpha = 1;
      const x = tall ? W * (i ? 0.7 : 0.3) : W * (i ? 0.77 : 0.23), y = tall ? H * (i ? 0.93 : 0.43) : H * 0.86; g.save(); g.translate(x, y); const q = Math.min(2.5, (tall ? H * 0.43 - 150 : 330) / ((p.c.look.hair === 'fro' ? 158 : 142) * p.c.s)); g.scale(-s * q * p.c.s, q * p.c.s); drawBody(g, p.c, { ...REST, nx: 14, ny: -52, fx: 20, fy: -46, ax: -15, bx: 15, hip: -36 + Math.sin(G0.wait * 5) }, 'focus', { face: -s, lx: 0.5 }); g.restore();
      const tx = tall ? W * (i ? 0.27 : 0.73) : x, ty = tall ? H * (i ? 0.8 : 0.24) : H * 0.13; const [first, last] = p.c.name.toUpperCase().split(' '), room = tall ? W * 0.46 : W * (G0.cup ? 0.3 : 0.38); word(g, first, tx, ty - 40, 26, light(kit, 0.6)); word(g, last, tx, ty, Math.min(52, room / (last.length * 0.6)), '#fff', { line: 11 }); word(g, p.c.team.toUpperCase(), tx, ty + 38, Math.min(20, room / (p.c.team.length * 0.6)), light(kit, 0.6)); word(g, p.c.role, tx, ty + 62, 16, '#ffd23f', { line: 4 }); g.restore(); g.restore();
    });
    const v = clamp((G0.wait - 0.35) / 0.2, 0, 1) * (1 - out); if (v > 0) { g.save(); g.translate(W / 2, H / 2); const s = lerp(3, 1, v); g.scale(s, s); g.globalAlpha = v; g.rotate(-0.1); word(g, 'VS', 0, 0, 110, '#ffd23f', { line: 20, drop: 6 }); g.restore(); g.globalAlpha = 1; }
    if (G0.cup && v > 0) { const name = ROUNDS[round(save.cup)], y = 34; g.globalAlpha = v; g.fillStyle = LINE; rr(g, W / 2 - 113, y - 22, 226, 48, 15); g.fill(); g.fillStyle = '#ffd23f'; rr(g, W / 2 - 110, y - 19, 220, 38, 12); g.fill(); word(g, name, W / 2, y + 1, 24, '#fff'); g.globalAlpha = 1; }
    // Which court it is this time, and what is special about it.
    const c = clamp((G0.wait - 0.6) / 0.25, 0, 1) * (1 - out); if (c > 0) {
      const notes = court.notes.join(' · '), h = notes ? 62 : 42, w = Math.min(W - 24, notes.length > 26 ? 440 : 340), y = tall ? H / 2 + 74 : H - h - 16 + (1 - ease(c)) * 90;
      g.globalAlpha = c; g.fillStyle = LINE; rr(g, W / 2 - w / 2 - 3, y - 3, w + 6, h + 8, 16); g.fill(); g.fillStyle = '#241a4a'; rr(g, W / 2 - w / 2, y, w, h, 13); g.fill(); word(g, court.place.name, W / 2, y + 23, 28, '#fff'); if (notes) word(g, notes, W / 2, y + 47, 15.5, '#5dff8f', { line: 3 }); g.globalAlpha = 1;
    }
  }
  function drawResult(g, G0) {
    const W = view.W, H = view.H, tall = view.tall, k = ease(clamp((G0.wait - 0.7) / 0.35, 0, 1)); if (k <= 0) { G0.ui = []; return; }
    const w = Math.min(470, W - 40), h = tall ? 430 : 372, x = W / 2 - w / 2, y = lerp(-h, tall ? H * 0.24 : 92, k), P = G0.p, won = P[G0.winner]; dim(g, 0.4 * k);
    g.fillStyle = LINE; rr(g, x - 4, y - 4, w + 8, h + 12, 24); g.fill(); g.fillStyle = '#241a4a'; rr(g, x, y, w, h, 20); g.fill(); const kit = kitOf(won.c); g.save(); rr(g, x, y, w, h, 20); g.clip(); g.fillStyle = kit; g.fillRect(x, y, w, 88); g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(x, y, w, 40); g.restore();
    const c = G0.cup && save.cup, sub = !c ? '' : c.done === 2 ? 'YOU WON THE CUP!' : c.done ? 'OUT IN THE ' + ROUNDS[c.out] : 'THROUGH TO THE ' + ROUNDS[round(c)];
    word(g, G0.winner === 0 ? 'YOU WIN!' : 'YOU LOSE', W / 2, y + (sub ? 34 : 45), sub ? 44 : 50, '#fff', { line: 10 }); if (sub) word(g, sub, W / 2, y + 69, 19, '#ffe9a0', { line: 5 });
    headAt(g, P[0].c, x + 74, y + 178, 1.12, 1, P[0].mood); headAt(g, P[1].c, x + w - 74, y + 178, 1.12, -1, P[1].mood); word(g, G0.score[0] + ' : ' + G0.score[1], W / 2, y + 138, 60, '#fff', { line: 11 });
    [['3-POINTERS', 'threes'], ['DUNKS', 'dunks'], ['STEALS', 'steals'], ['BLOCKS', 'blocks']].forEach(([n, s], i) => { const yy = y + 204 + i * 25; g.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.1)'; rr(g, x + 60, yy - 12, w - 120, 24, 7); g.fill(); word(g, n, W / 2, yy, FINGERS ? 17 : 15, '#cfc6ff', { line: 3 }); word(g, P[0].stat[s], x + 92, yy, 18, '#fff', { line: 3 }); word(g, P[1].stat[s], x + w - 92, yy, 18, '#fff', { line: 3 }); });
    const bw = (w - 62) / 2, by = y + h - 68;
    if (c) button(g, G0, 'on', x + 24, by, w - 48, 50, c.done === 2 ? 'LIFT THE TROPHY' : 'SEE THE BRACKET', () => { A.click(); if (c.done === 2) { G0.go('champ'); A.win(true); A.cheer(1.4); } else { G0.go('cup'); A.whoosh(); } }, { px: 25 });
    else { button(g, G0, 'again', x + 24, by, bw, 50, 'REMATCH', () => { A.click(); G0.match(); }, { px: 24 }); button(g, G0, 'pick', x + 38 + bw, by, bw, 50, 'NEW STARS', () => { A.click(); G0.openPick(); }, { col: '#6b46d8', px: 24 }); }
    if (tall) word(g, 'Green shots: ' + P[0].stat.green, W / 2, by - 24, 17, '#5dff8f', { line: 3 });
  }

  Object.assign(game, {
    view, pads, take: (p) => take(game, p), // For the test scripts.
    draw() {
      layout(); const g = ctx; g.save(); g.fillStyle = '#160f33'; g.fillRect(0, 0, view.W, view.H); const old = this.ui; this.ui = [];
      if (this.phase === 'pick') drawPick(g, this); else if (this.phase === 'cup') drawCup(g, this); else if (this.phase === 'champ') drawChamp(g, this);
      else {
        drawWorld(g, this);
        if (view.top + view.h < view.H) { const y = view.top + view.h; const c = g.createLinearGradient(0, y, 0, view.H); c.addColorStop(0, '#2a1d58'); c.addColorStop(1, '#140c30'); g.fillStyle = c; g.fillRect(0, y, view.W, view.H - y); g.fillStyle = LINE; g.fillRect(0, y - 2, view.W, 5); }
        if (this.phase === 'menu') drawMenu(g, this); else if (this.phase === 'vs') drawVs(g, this);
        else { drawScore(g, this); if (this.phase === 'play') { if (FINGERS) drawPads(g, this); drawBanner(g, this); } else drawResult(g, this); }
      }
      if (old.length && this.sel >= this.ui.length) this.sel = 0; g.restore();
    },
    key(e, down) {
      const c = e.code; if (down && !e.repeat) {
        // Two quick presses the same way: a dash.
        const dir = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1 }[c];
        if (dir && this.phase === 'play') { if (this.tap && this.tap.c === c && this.t - this.tap.t < 0.27) this.tapDash = dir; this.tap = { c, t: this.t }; }
      }
      if (/^(Meta|OS|Control|Alt)/.test(c)) { this.keys.clear(); this.downs.clear(); return; } // While Cmd is down a Mac doesn't say which keys were let go.
      if (down) { this.keys.add(c); if (!e.repeat && this.phase === 'play') this.downs.add(c); } else this.keys.delete(c); if (!down || e.repeat && !/Arrow|Key[WASD]/.test(c)) return;
      if (!['menu', 'pick', 'result', 'cup', 'champ'].includes(this.phase) || !this.ui.length || this.tooSoon()) return;
      const n = this.ui.length, pickIt = ['Enter', 'Space', 'KeyB', 'KeyX', 'KeyL'].includes(c), dx = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[c] || 0, dy = { ArrowUp: -1, KeyW: -1, ArrowDown: 1, KeyS: 1 }[c] || 0;
      if (this.phase === 'pick') {
        if (c === 'Backspace') { this.ui.find((u) => u.id === 'back').fn(); return; }
        if (pickIt) { this.ui[this.sel].fn(); return; } const s = this.sel; if (!dx && !dy) return;
        // The cards are rows of four, with BACK and PICK under them.
        if (s < N) this.sel = dy > 0 ? (s < N - 4 ? s + 4 : s % 4 < 1 ? N : N + 1) : dy < 0 ? (s > 3 ? s - 4 : s) : Math.floor(s / 4) * 4 + (s % 4 + dx + 4) % 4; else this.sel = dy < 0 ? (s === N ? N - 4 : this.shown >= N - 4 ? this.shown : N - 1) : dx ? (s === N ? N + 1 : N) : s; A.tone(440, 0.04, 'triangle', 0.04); return;
      }
      if (pickIt) { this.ui[this.sel].fn(); return; } const d = dx || dy; if (d) { this.sel = (this.sel + d + n) % n; A.tone(440, 0.04, 'triangle', 0.04); }
    },
    // Someone who is still hammering the steal button must not skip the result.
    tooSoon() { return this.wait < ({ result: this.calm ? 1.1 : 1.7, cup: 0.6, champ: 1.2 }[this.phase] || 0); },
    // Fingers and the mouse. The page tells the game about each one by itself, so both thumbs work at once.
    finger(kind, id, x, y) {
      if (kind === 'up') { const f = fingers.get(id); if (f && f.pad) padUp = this.t; fingers.delete(id); return; } if (kind === 'move') { const f = fingers.get(id); if (f) { f.x = x; f.y = y; } return; }
      if (this.phase === 'play' || this.phase === 'vs') { const f = { x, y, pad: false, on: '' }; fingers.set(id, f); this.downAt = this.t; if (FINGERS && this.phase === 'play') padDown(this, f); return; }
      this.calm = this.t - (this.downAt || 0) > 0.6; this.downAt = this.t; // Not in the middle of hammering a button.
      if (this.tooSoon()) return; const i = this.ui.findIndex((u) => x >= u.x && x <= u.x + u.w && y >= u.y && y <= u.y + u.h); if (i < 0) return;
      const u = this.ui[i]; if (u.card && this.sel !== i) { this.sel = i; A.tone(520, 0.05, 'triangle', 0.05); return; } const sel = this.sel; if (this.phase !== 'pick') this.sel = i; else if (!u.card) this.sel = sel; u.fn();
    },
  });

  try { const ff = new FontFace('Lilita One', 'url(' + (Arcade.root || '') + 'fonts/lilita-one.woff2)'); document.fonts.add(ff); ff.load().then(() => { inked = 'f'; }).catch(() => {}); } catch (e) { /* The fallback font is used. */ }

  // The page's own handler follows one finger only. This game needs both thumbs, so it listens on the canvas itself.
  const cv = ctx.canvas, here = () => { const c = Arcade.current(); return c && c.id === 'dunkduel' && Arcade.playing(); };
  const spot = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * view.W, (e.clientY - r.top) / r.height * view.H]; };
  cv.addEventListener('pointerdown', (e) => { if (!here()) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (err) { /* Not every browser. */ } if (e.pointerType === 'touch') FINGERS = true; game.finger('down', e.pointerId, ...spot(e)); });
  cv.addEventListener('pointermove', (e) => { if (here()) game.finger('move', e.pointerId, ...spot(e)); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(t, (e) => game.finger('up', e.pointerId));

  Arcade.register('dunkduel', game);
})();
