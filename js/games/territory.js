/* Territory.io. Loaded on demand by js/arcade.js the first time the game is opened.
   A land-grab game on a big square grid, against computer players (bots).

   How it plays:
   - Everyone is a little square that never stops moving. You steer it up, down, left or right (no U-turns).
   - You start with a small patch of land. Leave it and you draw a trail behind you.
   - Get back onto your own land and the trail, and everything it closed in, becomes your land.
     Land that belonged to someone else is taken from them.
   - If anyone touches your trail before you are home, you are out. Your own trail counts too.
     A trail can be cut wherever it lies: in the open, on someone else's land, or on the land of the player who cuts it.
     Your land is safe ground: on it you have no trail, so nobody can hurt you there.
   - Someone who loses all their land is out as well.

   The bots have a difficulty (shown as 1 to 3 stars over their name) and a way of playing:
   Builders make small, safe loops; Explorers make big, greedy ones; Hunters go after trails, most of all yours;
   Raiders loop into other players' land to steal it. Every bot heads home when someone gets close enough to
   cut its trail before it can close it, and the better ones see it coming sooner. Every 40 seconds the level goes up:
   one more bot joins and every bot gets a little smarter.

   Points (the score; there is no top 10 for Territory.io, noBoard): 1 for every square of land you capture and 100 for every player you knock out,
   x2 on Normal and x3 on Hard. Coins: 1 for every 20 squares, 5 for a knock-out, coins you drive over on the map,
   and bonuses for 5, 10, 15 and 20% of the map. Coins unlock skins on the start screen.
   Hold 20% of the map (WIN_PCT) and you win.
   Coins, skins and the chosen level are saved in this browser (localStorage "territory:save").

   Map units: the map is N x N squares ("cells"); a cell is CS of the game's pixels. A player's x, y is the cell
   it last stood in the middle of, d the way it is going (0 up, 1 right, 2 down, 3 left) and prog how far it is
   (0 to 1) on the way to the next cell. Everything that matters happens when a player reaches the middle of a cell. */
(() => {
  const { ctx, clamp, setScore, over, sfx, shake, calm } = Arcade;

  const TOUCH = Arcade.touch; // Only for the texts. A laptop with a touch screen counts as a computer: it has the arrow keys.
  let W, H, WIDE; // The size of the picture.
  let MK, MW, MH; // The start screen is laid out 500 high (wide), 380 high (a phone held sideways) or 640 high (tall) and scaled to fit.
  let MS; // The small map.
  // r: how wide the picture is on a phone held sideways (see wide() in js/arcade.js), or 0.
  function size(r) {
    // A wide screen (a computer, a phone held sideways) gets a wide game; a phone held upright a tall one.
    WIDE = r > 0 || (typeof innerWidth === 'number' && innerWidth > innerHeight * 1.1);
    // A phone held sideways is short, so it gets a smaller wide game (everything in it looks bigger).
    const small = r > 0 || (WIDE && innerHeight < 560);
    H = !WIDE ? 640 : small ? 400 : 500; W = !WIDE ? 400 : small ? Math.round(400 * (r || 1.6)) : 800;
    MK = r > 0 ? H / 380 : WIDE ? H / 500 : 1; MW = W / MK; MH = H / MK; MS = WIDE ? 132 : 104;
  }
  size(0);
  const N = 120, NN = N * N, CS = 16;
  const SPEED = 7.2; // Cells a second.
  const MAXP = 16; // Player ids are 1 to MAXP (0 is nobody).
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  // Hold this much of the map and you win. It was 80 until 2026-12-27, and that was out of reach: in 180 runs of a careful test
  // player the best was 40%, after 29 minutes on Easy. 20 takes it 4 to 15 minutes, and it still goes wrong most of the time.
  const WIN_PCT = 20;
  const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  const F = (px, w = 800) => w + ' ' + px + 'px ' + FONT;
  const BG = '#080b17', FIELD = '#0f1428';

  /* ---------- Colours ---------- */
  const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const hex = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * k)); };
  const rgba = (h, a) => { const c = rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; };
  const hsl = (hue, s, l) => 'hsl(' + ((hue % 360) + 360) % 360 + ',' + s + '%,' + l + '%)';

  // Skins for you. The first three are free; the rest are bought with coins on the start screen.
  const SKINS = [
    { id: 'mint', name: 'Mint', price: 0, c: '#2ee6c8' },
    { id: 'coral', name: 'Coral', price: 0, c: '#ff5d73' },
    { id: 'sunny', name: 'Sunny', price: 0, c: '#ffcf3a' },
    { id: 'sky', name: 'Sky Stripes', price: 60, c: '#3db8ff', c2: '#d6f1ff', pat: 'stripes' },
    { id: 'grape', name: 'Grape Dots', price: 90, c: '#a66bff', c2: '#eadcff', pat: 'dots' },
    { id: 'lime', name: 'Lime Check', price: 130, c: '#8fe33a', c2: '#effcd9', pat: 'checker' },
    { id: 'lava', name: 'Lava', price: 180, c: '#ff6a1f', c2: '#ffd23f', pat: 'waves' },
    { id: 'ocean', name: 'Ocean', price: 240, c: '#1f9bff', c2: '#5cf2d6', pat: 'waves' },
    { id: 'candy', name: 'Candy', price: 300, c: '#ff6bd5', c2: '#ffffff', pat: 'stripes' },
    { id: 'galaxy', name: 'Galaxy', price: 420, c: '#6b5bff', c2: '#ffffff', pat: 'stars' },
    { id: 'neon', name: 'Neon', price: 560, c: '#39ff88', c2: '#d9ffe9', pat: 'zigzag' },
    { id: 'gold', name: 'Gold', price: 800, c: '#ffc83d', c2: '#fff6cf', pat: 'shine', crown: true },
    { id: 'rainbow', name: 'Rainbow', price: 1200, c: '#ff5d73', c2: '#ffffff', pat: 'rainbow' },
  ];
  // Bot colours. A bot never gets a colour close to yours.
  const BOT_COLORS = ['#ff4d6d', '#ffb020', '#5be37d', '#3db8ff', '#b36bff', '#ff6bd5', '#ff7b39', '#a6e22e', '#00d1ff', '#ffe14d', '#7a86ff', '#2ee6c8', '#ff9e9e', '#c9b2ff', '#f0f0f0'];
  const BOT_PATS = ['stripes', 'dots', 'checker', 'waves', 'zigzag'];
  const NAMES = ['Zed', 'Nova', 'Pixel', 'Blip', 'Mochi', 'Rex', 'Kiwi', 'Juno', 'Echo', 'Bolt', 'Taco', 'Luna', 'Ziggy', 'Orbit', 'Fizz', 'Pip', 'Dash',
    'Yuki', 'Bean', 'Comet', 'Tofu', 'Vex', 'Glitch', 'Sprout', 'Nacho', 'Quill', 'Rook', 'Saffy', 'Tiko', 'Wren', 'Momo', 'Jinx', 'Puck', 'Ludo', 'Kobi', 'Sumo'];

  // The tile that fills a skin's land (and body): a small picture repeated over the map, one cell across (or more).
  function makePattern(look) {
    if (!look.pat || typeof document === 'undefined') return null;
    const s = look.pat === 'rainbow' ? 96 : 32, c = document.createElement('canvas'); c.width = c.height = s;
    const g = c.getContext('2d'), col = look.c2 || '#ffffff';
    g.strokeStyle = col; g.fillStyle = col; g.lineCap = 'round';
    switch (look.pat) {
      case 'stripes': g.globalAlpha = 0.22; g.lineWidth = 7; for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(k * s, s); g.lineTo(k * s + s, 0); g.stroke(); } break;
      case 'dots': g.globalAlpha = 0.3; g.beginPath(); g.arc(s / 2, s / 2, 5, 0, 7); g.fill(); break;
      case 'checker': g.globalAlpha = 0.16; g.fillRect(0, 0, s / 2, s / 2); g.fillRect(s / 2, s / 2, s / 2, s / 2); break;
      case 'waves': g.globalAlpha = 0.3; g.lineWidth = 4; for (const y of [8, 24]) { g.beginPath(); for (let x = 0; x <= s; x += 2) g.lineTo(x, y + Math.sin(x / s * Math.PI * 2) * 4); g.stroke(); } break;
      case 'stars': g.globalAlpha = 0.55; [[8, 9, 3], [24, 22, 2], [20, 6, 1.4], [6, 26, 1.2]].forEach(([x, y, r]) => { g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, rr = k % 2 ? r * 0.4 : r * 1.6; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fill(); }); break;
      case 'zigzag': g.globalAlpha = 0.35; g.lineWidth = 3.5; g.beginPath(); g.moveTo(0, 20); for (let x = 0; x <= s; x += 8) g.lineTo(x, x % 16 ? 10 : 22); g.stroke(); break;
      case 'shine': g.globalAlpha = 0.28; g.lineWidth = 5; g.beginPath(); g.moveTo(0, s * 0.8); g.lineTo(s * 0.8, 0); g.stroke(); g.lineWidth = 2; g.beginPath(); g.moveTo(s * 0.35, s); g.lineTo(s, s * 0.35); g.stroke(); break;
      case 'rainbow': g.globalAlpha = 0.55; for (let k = 0; k < 6; k++) { g.fillStyle = hsl(k * 60, 95, 62); g.beginPath(); g.moveTo(k * 16 - s, s); g.lineTo(k * 16 - s + 16, s); g.lineTo(k * 16 + 16, 0); g.lineTo(k * 16, 0); g.fill(); g.beginPath(); g.moveTo(k * 16, s); g.lineTo(k * 16 + 16, s); g.lineTo(k * 16 + 16 + s, 0); g.lineTo(k * 16 + s, 0); g.fill(); } break;
    }
    const p = ctx.createPattern(c, 'repeat');
    // The tile is drawn twice as sharp and shown at half size, so it stays crisp on phones.
    if (p && p.setTransform && typeof DOMMatrix === 'function') { try { p.setTransform(new DOMMatrix().scale(0.5)); } catch (e) {} }
    return p;
  }
  // Every colour a player needs, worked out once.
  function makeLook(c, c2, pat, extra = {}) {
    const look = Object.assign({ c, c2, pat, body: c, land: mix(c, FIELD, 0.34), edge: mix(c, '#ffffff', 0.4), dark: mix(c, '#000000', 0.45), rgbLand: rgb(mix(c, FIELD, 0.34)), rgbTrail: rgb(mix(c, '#ffffff', 0.2)) }, extra);
    look.pattern = makePattern(look);
    return look;
  }
  const skinLooks = {};
  const lookOf = (skin) => skinLooks[skin.id] || (skinLooks[skin.id] = makeLook(skin.c, skin.c2, skin.pat, { crown: !!skin.crown, rainbow: skin.pat === 'rainbow' }));

  /* ---------- Saved coins, skins and settings ---------- */
  const SAVE_KEY = 'territory:save';
  const readSave = () => {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') || {}; } catch (e) { s = {}; }
    const num = (v) => (Number.isFinite(+v) && +v > 0 ? Math.floor(+v) : 0);
    const owned = new Set(SKINS.filter((k) => !k.price).map((k) => k.id));
    if (Array.isArray(s.owned)) s.owned.forEach((id) => { if (SKINS.some((k) => k.id === id)) owned.add(id); });
    return {
      coins: num(s.coins), owned: [...owned], skin: SKINS.some((k) => k.id === s.skin && owned.has(k.id)) ? s.skin : 'mint',
      mode: ['easy', 'normal', 'hard'].includes(s.mode) ? s.mode : 'normal', games: num(s.games), bestPct: Math.max(0, +s.bestPct || 0), kos: num(s.kos),
    };
  };
  const save = readSave();
  Arcade.on('own', () => Object.assign(save, readSave())); // Another player on this device (OWN_SAVES in js/arcade.js).
  // The game can be open in two tabs, or on a page that comes back with the back button. Take over what the other one saved,
  // or this one's old copy would wipe its coins and skins. (Nothing stored, or storage blocked: keep what is in memory.)
  const freshSave = () => { try { if (localStorage.getItem(SAVE_KEY)) Object.assign(save, readSave()); } catch (e) {} };
  window.addEventListener('storage', (e) => { if (e.key === SAVE_KEY) freshSave(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) freshSave(); });
  const writeSave = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* Private mode: nothing is kept. */ } };

  /* ---------- Levels and bot styles ---------- */
  // bots: how many at the start; max: how many there can be at the top level; skill: the range new bots get.
  const MODES = {
    easy: { name: 'EASY', bots: 6, max: 9, skill: [0.05, 0.4], aggr: 0.45, mult: 1, color: '#5be37d' },
    normal: { name: 'NORMAL', bots: 8, max: 11, skill: [0.3, 0.7], aggr: 0.8, mult: 2, color: '#3db8ff' },
    hard: { name: 'HARD', bots: 10, max: 13, skill: [0.6, 0.95], aggr: 1.15, mult: 3, color: '#ff5d73' },
  };
  const MODE_IDS = ['easy', 'normal', 'hard'];
  // a, b: the two sides of the loop a bot draws (in cells). margin: how many cells of safety it wants between
  // the nearest enemy and its trail. reach: how far away it spots a trail to cut. aggr: how keen it is to attack.
  // youBias: how much more it likes cutting YOUR trail. maxTrail: it heads home when its trail gets this long.
  const TYPES = {
    builder: { a: [3, 6], b: [3, 7], margin: 5, reach: 4, aggr: 0.25, youBias: 1, maxTrail: 22 },
    explorer: { a: [6, 13], b: [6, 16], margin: 1, reach: 5, aggr: 0.3, youBias: 1, maxTrail: 52 },
    hunter: { a: [4, 9], b: [4, 9], margin: 2, reach: 13, aggr: 0.9, youBias: 2.4, maxTrail: 32 },
    raider: { a: [5, 10], b: [4, 11], margin: 3, reach: 7, aggr: 0.45, youBias: 1.3, maxTrail: 38 },
  };
  const TYPE_IDS = Object.keys(TYPES);
  const LEVEL_TIME = 40; // Seconds between level ups.
  const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  /* ---------- The map ---------- */
  const owner = new Uint8Array(NN); // Whose land each cell is (0: nobody).
  const trail = new Uint8Array(NN); // Whose trail is on each cell.
  const capT = new Float32Array(NN); // When a cell was captured (for the flash). Looks only.
  const lostT = new Float32Array(NN), lostO = new Uint8Array(NN); // When a knocked-out player's land faded, and whose it was.
  const P = []; // Players by id.
  let alive = []; // The players still in, rebuilt whenever someone joins or goes out.
  let now = 0; // The world's clock, in seconds.
  let human = null; // You (null on the start screen, where only bots play).
  const idx = (x, y) => y * N + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
  const manh = (i, x, y) => Math.abs((i % N) - x) + Math.abs(((i / N) | 0) - y);

  // Scratch space for searches (shared, never two at once).
  const seen = new Int32Array(NN), Q = new Int32Array(NN), FD = new Int8Array(NN), DIST = new Int16Array(NN);
  let gen = 1, lastDist = -1;

  function setOwner(i, id) {
    const o = owner[i];
    if (o === id) return;
    if (o && P[o]) P[o].cells--;
    owner[i] = id;
    if (id) {
      const p = P[id]; p.cells++;
      const x = i % N, y = (i / N) | 0;
      if (x < p.bx0) p.bx0 = x; if (x > p.bx1) p.bx1 = x; if (y < p.by0) p.by0 = y; if (y > p.by1) p.by1 = y;
    }
  }

  // A free place for a new player: nobody's land or trail nearby, and no one close.
  function findSpawn(edge = 8) {
    for (const clear of [5, 3, 2]) {
      for (let k = 0; k < 70; k++) {
        const x = ri(edge, N - 1 - edge), y = ri(edge, N - 1 - edge);
        let ok = true;
        for (let yy = y - clear; yy <= y + clear && ok; yy++) for (let xx = x - clear; xx <= x + clear; xx++) { const i = idx(xx, yy); if (owner[i] || trail[i]) { ok = false; break; } }
        if (ok && alive.every((p) => Math.abs(p.x - x) + Math.abs(p.y - y) > 9)) return { x, y };
      }
    }
    return null;
  }

  function addPlayer(id, at, o) {
    const p = Object.assign({
      id, x: at.x, y: at.y, d: ri(0, 3), prog: 0, alive: true, trail: [], exit: idx(at.x, at.y), cells: 0, kills: 0, born: now,
      bx0: at.x, bx1: at.x, by0: at.y, by1: at.y, q: [], blink: 2 + Math.random() * 3, mode: 'idle', legs: [], target: 0, nextLook: 0, spd: 1,
    }, o);
    P[id] = p;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= 6 && inb(at.x + dx, at.y + dy)) setOwner(idx(at.x + dx, at.y + dy), id);
    // Start facing open space.
    p.d = [0, 1, 2, 3].sort((a, b) => room(p.x, p.y, b) - room(p.x, p.y, a))[ri(0, 1)];
    alive = P.filter((q) => q && q.alive);
    puff(p, 18, 0.5);
    return p;
  }
  // How many cells there are in a straight line from x, y going d before the edge of the map.
  function room(x, y, d) { return d === 0 ? y : d === 1 ? N - 1 - x : d === 2 ? N - 1 - y : x; }

  function freeId() {
    for (let id = 2; id <= MAXP; id++) { const p = P[id]; if (!p || (!p.alive && now - p.deadAt > 1)) return id; }
    return 0;
  }
  function spawnBot() {
    const id = freeId(), at = id && findSpawn();
    if (!at) return null;
    const M = world.M;
    const mine = human ? rgb(human.look.c) : [0, 0, 0];
    const used = new Set(alive.map((p) => p.look.c));
    const colors = BOT_COLORS.filter((c) => { const v = rgb(c); return Math.hypot(v[0] - mine[0], v[1] - mine[1], v[2] - mine[2]) > 110 && !used.has(c); });
    const c = pick(colors.length ? colors : BOT_COLORS);
    const pat = Math.random() < 0.35 ? pick(BOT_PATS) : null;
    const taken = new Set(alive.map((p) => p.name));
    const names = NAMES.filter((n) => !taken.has(n));
    const skill = clamp(M.skill[0] + Math.random() * (M.skill[1] - M.skill[0]) + (world.lvl - 1) * 0.05, 0.02, 1);
    return addPlayer(id, at, {
      bot: true, name: pick(names.length ? names : NAMES), look: makeLook(c, mix(c, '#ffffff', 0.7), pat), skill, type: pick(TYPE_IDS),
      spd: 0.9 + 0.1 * skill,
    });
  }

  /* ---------- Rules ---------- */
  // A player reached the middle of cell x, y.
  function enter(p) {
    const i = idx(p.x, p.y), home = owner[i] === p.id, t = trail[i];
    if (!home && t === p.id) { knockOut(p, p, 'self'); return; }
    // Touching someone's trail knocks them out wherever the trail lies: in the open, on their land or on p's own land.
    if (t && t !== p.id && P[t] && P[t].alive) knockOut(P[t], p, 'cut');
    if (home) {
      p.exit = i;
      if (p.trail.length) capture(p);
    } else {
      trail[i] = p.id; p.trail.push(i);
    }
    if (p === human) pickupCoin(i);
  }

  // Back home: the trail and everything it closed in become p's land.
  function capture(p) {
    const id = p.id;
    let got = 0;
    const hit = new Set();
    for (const i of p.trail) { if (trail[i] === id) trail[i] = 0; if (owner[i]) hit.add(owner[i]); setOwner(i, id); capT[i] = now; got++; }
    p.trail.length = 0;
    // p's land never reaches past its box (cells it lost may have made the box too big, which only costs a little time).
    const x0 = Math.max(0, p.bx0 - 1), x1 = Math.min(N - 1, p.bx1 + 1), y0 = Math.max(0, p.by0 - 1), y1 = Math.min(N - 1, p.by1 + 1);
    // Flood from the edge of the box over everything that isn't p's land. Whatever the flood can't reach is closed in.
    gen++; let h = 0, t = 0;
    const seed = (i) => { if (owner[i] !== id && seen[i] !== gen) { seen[i] = gen; Q[t++] = i; } };
    for (let x = x0; x <= x1; x++) { seed(idx(x, y0)); seed(idx(x, y1)); }
    for (let y = y0; y <= y1; y++) { seed(idx(x0, y)); seed(idx(x1, y)); }
    while (h < t) {
      const c = Q[h++], cx = c % N, cy = (c / N) | 0;
      if (cx > x0) seed(c - 1); if (cx < x1) seed(c + 1); if (cy > y0) seed(c - N); if (cy < y1) seed(c + N);
    }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = idx(x, y);
      if (owner[i] === id || seen[i] === gen) continue;
      if (owner[i]) hit.add(owner[i]);
      setOwner(i, id); got++;
      capT[i] = now + Math.min(0.35, (Math.abs(x - p.x) + Math.abs(y - p.y)) * 0.009);
    }
    // The box is worked out again, so it stays tight.
    let bx0 = N, bx1 = -1, by0 = N, by1 = -1;
    for (let y = p.by0; y <= p.by1; y++) for (let x = p.bx0; x <= p.bx1; x++) if (owner[idx(x, y)] === id) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
    if (bx1 >= 0) { p.bx0 = bx0; p.bx1 = bx1; p.by0 = by0; p.by1 = by1; }
    hit.forEach((o) => { const v = P[o]; if (v && v.alive && v.cells <= 0) knockOut(v, p, 'land'); });
    if (got > 0) captureFx(p, got);
    if (p === human) world.gainLand(got);
    return got;
  }

  function knockOut(v, k, how) {
    if (!v.alive) return;
    v.alive = false; v.deadAt = now;
    puff(v, 34, 1);
    v.trail.forEach((i, n) => { if (trail[i] === v.id) trail[i] = 0; if (n % 2 === 0 && n < 80) spark(i, v.look.c); });
    v.trail.length = 0;
    for (let y = v.by0; y <= v.by1; y++) for (let x = v.bx0; x <= v.bx1; x++) {
      const i = idx(x, y);
      if (owner[i] === v.id) { owner[i] = 0; lostO[i] = v.id; lostT[i] = now; }
    }
    v.cells = 0;
    alive = P.filter((q) => q && q.alive);
    if (k && k !== v) k.kills++;
    world.stats[how] = (world.stats[how] || 0) + 1;
    const who = (p) => (p === human ? 'You' : p.name), whom = (p) => (p === human ? 'you' : p.name);
    const text = how === 'self' ? (v === human ? 'You ran into your own trail' : v.name + ' ran into their own trail')
      : how === 'land' ? (k && k !== v ? who(k) + ' took the last of ' + (v === human ? 'your' : v.name + '\'s') + ' land' : who(v) + ' lost all ' + (v === human ? 'your' : 'their') + ' land')
        : who(k) + ' cut ' + whom(v);
    feed.push({ text, color: (k && k !== v ? k : v).look.c, t: now });
    if (feed.length > 4) feed.shift();
    if (v.bot) world.respawns.push(now + 2.5 + Math.random() * 3);
    if (v === human) world.humanOut(k, how);
    else if (k === human) world.humanKO(v);
  }

  /* ---------- Effects (looks only) ---------- */
  let parts = [], rings = [], floats = [], feed = [], pickups = [];
  const fx = Math.random; // Effects use their own random numbers and never change the game.
  function puff(p, n, power) {
    const x = (p.x + 0.5) * CS, y = (p.y + 0.5) * CS;
    for (let k = 0; k < n; k++) {
      const a = fx() * Math.PI * 2, v = (40 + fx() * 160) * power;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + fx() * 0.6, t: 0, s: 3 + fx() * 5, c: fx() < 0.3 ? '#ffffff' : p.look.c, r: fx() * 6 });
    }
  }
  function spark(i, c) {
    const x = (i % N + 0.5) * CS, y = (((i / N) | 0) + 0.5) * CS, a = fx() * Math.PI * 2, v = 20 + fx() * 60;
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: 0.4 + fx() * 0.5, t: 0, s: 3 + fx() * 4, c, r: fx() * 6 });
  }
  function captureFx(p, got) {
    if (!onScreen(p.x, p.y, 6)) return;
    rings.push({ x: (p.x + 0.5) * CS, y: (p.y + 0.5) * CS, t: 0, c: p.look.edge, big: Math.min(1, 0.35 + got / 200) });
    for (let k = 0; k < Math.min(28, 6 + got / 6); k++) spark(idx(p.x, p.y), fx() < 0.4 ? '#ffffff' : p.look.c);
  }
  function floatText(x, y, text, c, size = 14) { floats.push({ x, y, text, c, size, t: 0 }); }

  /* ---------- Coins on the map ---------- */
  function placeCoin() {
    for (let k = 0; k < 30; k++) {
      const x = ri(2, N - 3), y = ri(2, N - 3), i = idx(x, y);
      if (human && owner[i] === human.id) continue;
      if (pickups.some((c) => c.i === i)) continue;
      pickups.push({ i, x, y, t: now, ph: fx() * 6 });
      return;
    }
  }
  function pickupCoin(i) {
    const k = pickups.findIndex((c) => c.i === i);
    if (k < 0) return;
    const c = pickups[k]; pickups.splice(k, 1);
    world.addCoins(1);
    floatText((c.x + 0.5) * CS, c.y * CS, '+1', '#ffd54a', 13);
    for (let n = 0; n < 8; n++) spark(i, '#ffd54a');
    sfx.tone(1320, 0.06, 'square', 0.03); setTimeout(() => sfx.tone(1760, 0.08, 'square', 0.03), 60);
  }

  /* ---------- Moving ---------- */
  function okDir(p, d) {
    if (d < 0 || d === ((p.d + 2) & 3)) return false;
    const nx = p.x + DX[d], ny = p.y + DY[d];
    return inb(nx, ny) && trail[idx(nx, ny)] !== p.id;
  }
  function stepPlayer(p, dt) {
    if (p === human && world.waiting) return;
    p.prog += SPEED * p.spd * dt;
    while (p.alive && p.prog >= 1) {
      p.prog -= 1; p.x += DX[p.d]; p.y += DY[p.d];
      enter(p);
      if (!p.alive) break;
      if (p.bot) { let d = think(p); if (!okDir(p, d)) d = safeDir(p); if (d >= 0) p.d = d; } else nextHumanDir(p);
    }
  }
  // Your turns wait in a short queue and happen in the middle of the next cell. At the edge of the map you turn by yourself.
  function nextHumanDir(p) {
    while (p.q.length) {
      const d = p.q.shift();
      if (d !== p.d && d !== ((p.d + 2) & 3) && inb(p.x + DX[d], p.y + DY[d])) { p.d = d; break; }
    }
    if (!inb(p.x + DX[p.d], p.y + DY[p.d])) {
      const a = (p.d + 1) & 3, b = (p.d + 3) & 3;
      const score = (d) => (inb(p.x + DX[d], p.y + DY[d]) ? 1000 : 0) - (inb(p.x + DX[d], p.y + DY[d]) && trail[idx(p.x + DX[d], p.y + DY[d])] === p.id ? 500 : 0) + room(p.x, p.y, d);
      p.d = score(a) >= score(b) ? a : b;
    }
  }

  /* ---------- Bots ---------- */
  // Breadth-first search from a bot's cell (never straight back, never over its own trail).
  // goal(i): the cell we want. pass(i): cells it may go over. Returns the first step's direction, or -1. lastDist: how far.
  const ALL = () => true;
  function pathTo(b, goal, pass, max) {
    gen++; let h = 0, t = 0;
    const rev = (b.d + 2) & 3;
    seen[idx(b.x, b.y)] = gen;
    for (let d = 0; d < 4; d++) {
      if (d === rev) continue;
      const nx = b.x + DX[d], ny = b.y + DY[d];
      if (!inb(nx, ny)) continue;
      const n = idx(nx, ny);
      if (trail[n] === b.id || !pass(n)) continue;
      seen[n] = gen; FD[n] = d; DIST[n] = 1;
      if (goal(n)) { lastDist = 1; return d; }
      Q[t++] = n;
    }
    while (h < t && t < max) {
      const c = Q[h++], cx = c % N, cy = (c / N) | 0;
      for (let d = 0; d < 4; d++) {
        const nx = cx + DX[d], ny = cy + DY[d];
        if (!inb(nx, ny)) continue;
        const n = idx(nx, ny);
        if (seen[n] === gen || trail[n] === b.id || !pass(n)) continue;
        seen[n] = gen; FD[n] = FD[c]; DIST[n] = DIST[c] + 1;
        if (goal(n)) { lastDist = DIST[n]; return FD[n]; }
        Q[t++] = n;
      }
    }
    lastDist = -1;
    return -1;
  }
  // Any step that doesn't end the bot: home first if it's outside, else the way with the most room.
  function safeDir(b) {
    const home = owner[idx(b.x, b.y)] === b.id;
    let best = -1, bestS = -1e9;
    for (let d = 0; d < 4; d++) {
      if (!okDir(b, d)) continue;
      const n = idx(b.x + DX[d], b.y + DY[d]);
      const s = (owner[n] === b.id ? (home ? 0 : 50) : 0) + room(b.x, b.y, d) * 0.1 + fx();
      if (s > bestS) { bestS = s; best = d; }
    }
    return best >= 0 ? best : b.d;
  }
  // How close the nearest enemy is to this bot's trail (or the bot itself), in steps.
  function threat(b) {
    let m = 1e9;
    for (const e of alive) {
      if (e === b) continue;
      let d = Math.abs(e.x - b.x) + Math.abs(e.y - b.y);
      for (let k = b.trail.length - 1; k >= 0 && d > 0; k--) { const t = manh(b.trail[k], e.x, e.y); if (t < d) d = t; }
      if (d < m) m = d;
    }
    return m;
  }
  // A trail worth cutting nearby: one the bot can reach before its owner gets home.
  function findTarget(b, T) {
    const reach = Math.round(T.reach * (0.6 + 0.6 * b.skill)) + Math.min(4, world.lvl - 1);
    let best = null, bestS = 1e9;
    for (const e of alive) {
      if (e === b || !e.trail.length) continue;
      let dm = 1e9;
      for (const i of e.trail) { const t = manh(i, b.x, b.y); if (t < dm) dm = t; }
      if (dm > reach) continue;
      const theirWay = manh(e.exit, e.x, e.y); // About how far the owner is from home.
      if (T !== TYPES.hunter && dm > theirWay + 2) continue;
      const s = dm / (e === human ? T.youBias : 1);
      if (s < bestS) { bestS = s; best = e; }
    }
    if (!best) return null;
    const keen = T.aggr * (0.45 + 0.55 * b.skill) * world.M.aggr * (1 + 0.08 * (world.lvl - 1)) * (best === human ? 1.15 : 1);
    return Math.random() < keen ? best : null;
  }
  // The loop a bot is about to draw: out for a cells, then b cells to the side. Then it heads home.
  function makeLegs(b, out) {
    const T = TYPES[b.type], grow = 1 + Math.min(0.6, b.cells / 1500);
    const a = Math.max(1, Math.min(Math.round(ri(T.a[0], T.a[1]) * grow), room(b.x, b.y, out) - 2));
    const ex = b.x + DX[out] * a, ey = b.y + DY[out] * a;
    const s1 = (out + 1) & 3, s2 = (out + 3) & 3;
    const side = room(ex, ey, s1) + fx() * 20 > room(ex, ey, s2) + fx() * 20 ? s1 : s2;
    const c = Math.max(1, Math.min(Math.round(ri(T.b[0], T.b[1]) * grow), room(ex, ey, side) - 2));
    b.legs = [{ d: out, n: a }, { d: side, n: c }];
  }
  // At home: pick a place on the edge of its land to go out from, and which way.
  function planExit(b) {
    const T = TYPES[b.type], id = b.id;
    gen++; let h = 0, t = 0;
    const s = idx(b.x, b.y); seen[s] = gen; Q[t++] = s; DIST[s] = 0;
    let best = -1, bestDir = -1, bestS = -1e9;
    while (h < t && t < 700) {
      const c = Q[h++], cx = c % N, cy = (c / N) | 0;
      for (let d = 0; d < 4; d++) {
        const nx = cx + DX[d], ny = cy + DY[d];
        if (!inb(nx, ny)) continue;
        const n = idx(nx, ny);
        if (owner[n] !== id) {
          // c is on the edge of the land, and d goes out.
          const r = room(cx, cy, d);
          if (r < 4) continue;
          let sc = fx() * 3 - DIST[c] * 0.05 + Math.min(r, 14) * 0.08;
          if (owner[n]) sc += b.type === 'raider' ? 2.5 : 0.6; // Someone's land: worth stealing.
          for (const e of alive) if (e !== b && Math.abs(e.x - nx) + Math.abs(e.y - ny) < 7) sc -= b.type === 'hunter' ? 0.5 : 2.5;
          if (sc > bestS) { bestS = sc; best = c; bestDir = d; }
          continue;
        }
        if (seen[n] === gen) continue;
        seen[n] = gen; DIST[n] = DIST[c] + 1; Q[t++] = n;
      }
    }
    b.exitCell = best; b.exitDir = bestDir;
    b.mode = best >= 0 ? 'exit' : 'idle';
  }
  function think(b) {
    const T = TYPES[b.type], here = idx(b.x, b.y), home = owner[here] === b.id, mine = (i) => owner[i] === b.id;
    // A trail to cut?
    if (b.mode !== 'attack' && now >= b.nextLook) {
      b.nextLook = now + 0.2 + (1 - b.skill) * 0.6;
      const e = findTarget(b, T);
      if (e) { b.mode = 'attack'; b.target = e.id; }
    }
    if (b.mode === 'attack') {
      const e = P[b.target];
      if (e && e.alive && e.trail.length) {
        // Even a hunter gives up when it is in danger itself, unless the cut is right there.
        const d = pathTo(b, (i) => trail[i] === e.id, ALL, 900);
        if (d >= 0 && lastDist <= T.reach + 8 && (home || lastDist <= 2 || !inDanger(b, T))) return d;
      }
      b.mode = home ? 'idle' : 'return';
    }
    if (home) {
      if (b.mode !== 'exit' || b.exitCell < 0 || owner[b.exitCell] !== b.id) planExit(b);
      if (b.mode === 'exit') {
        if (here === b.exitCell) {
          if (b.exitDir !== ((b.d + 2) & 3) && okDir(b, b.exitDir)) { b.mode = 'out'; makeLegs(b, b.exitDir); b.legs[0].n++; return b.exitDir; }
          planExit(b);
        }
        const d = pathTo(b, (i) => i === b.exitCell, mine, 900);
        if (d >= 0) return d;
        b.mode = 'idle';
      }
      return safeDir(b);
    }
    // Outside.
    if (b.mode === 'exit' || b.mode === 'idle') { b.mode = 'out'; if (!b.legs.length) makeLegs(b, b.d); }
    if (b.mode === 'out') {
      if (b.trail.length >= T.maxTrail || inDanger(b, T)) b.mode = 'return';
      else {
        // Clumsy bots sometimes wander off their plan.
        if (fx() < (1 - b.skill) * 0.035) { const d = (b.d + (fx() < 0.5 ? 1 : 3)) & 3; if (okDir(b, d)) return d; }
        while (b.legs.length && b.legs[0].n <= 0) b.legs.shift();
        if (!b.legs.length) b.mode = 'return';
        else {
          const leg = b.legs[0];
          if (okDir(b, leg.d) && room(b.x, b.y, leg.d) > 1) { leg.n--; return leg.d; }
          b.mode = 'return';
        }
      }
    }
    b.legs.length = 0;
    const d = pathTo(b, mine, ALL, 3000);
    return d >= 0 ? d : safeDir(b);
  }
  // Could an enemy reach this bot's trail before it gets home? Careless bots don't always look.
  function inDanger(b, T) {
    if (fx() > 0.45 + 0.55 * b.skill) return false;
    const was = lastDist;
    pathTo(b, (i) => owner[i] === b.id, ALL, 3000);
    const homeIn = lastDist < 0 ? 99 : lastDist;
    lastDist = was;
    const margin = T.margin * (0.35 + 0.65 * b.skill) + b.skill * 1.5;
    return threat(b) <= homeIn + margin;
  }

  /* ---------- The world: a run, or the bots playing behind the start screen ---------- */
  const world = {
    M: MODES.normal, lvl: 1, t: 0, respawns: [], waiting: false, stats: {},
    clear() {
      owner.fill(0); trail.fill(0); capT.fill(-9); lostT.fill(-9); lostO.fill(0);
      P.length = 0; alive = []; human = null; now = 0;
      parts = []; rings = []; floats = []; feed = []; pickups = [];
      this.respawns = []; this.lvl = 1; this.t = 0;
    },
    target() { return Math.min(this.M.max, this.M.bots + this.lvl - 1); },
    update(dt) {
      now += dt; this.t += dt;
      const list = alive.slice(), n = list.length, start = n ? Math.floor(now * 61) % n : 0;
      // Before your first move everyone waits, or the bots could take all your land before you have started.
      if (!(this.waiting && human)) for (let k = 0; k < n; k++) { const p = list[(start + k) % n]; if (p.alive) stepPlayer(p, dt); }
      // Bots that went out come back, a few seconds later.
      this.respawns.sort((a, b) => a - b);
      const bots = alive.filter((p) => p.bot).length;
      if (this.respawns.length && this.respawns[0] <= now) { this.respawns.shift(); if (bots < this.target()) spawnBot(); }
      else if (!this.respawns.length && bots < this.target()) this.respawns.push(now + 1.5);
      if (human) for (let k = 0; k < 3 && pickups.length < 24; k++) placeCoin();
    },
    gainLand() {}, humanOut() {}, humanKO() {}, addCoins() {},
  };

  /* ---------- The camera and the screen ---------- */
  const cam = { x: N * CS / 2, y: N * CS / 2, z: 1, follow: 0, switchAt: 0 };
  function onScreen(x, y, pad = 0) {
    const hw = W / 2 / cam.z / CS + pad, hh = H / 2 / cam.z / CS + pad;
    return Math.abs((x + 0.5) - cam.x / CS) < hw && Math.abs((y + 0.5) - cam.y / CS) < hh;
  }
  const headX = (p) => (p.x + DX[p.d] * p.prog + 0.5) * CS;
  const headY = (p) => (p.y + DY[p.d] * p.prog + 0.5) * CS;

  // Minimap: one pixel a cell, painted a few times a second.
  let mm = null, mmCtx = null, mmImg = null, mmAt = -1;
  function paintMinimap() {
    if (!mm) return;
    const d = mmImg.data, f = rgb(FIELD);
    const land = [], tr = [];
    P.forEach((p, id) => { if (p) { land[id] = p.look.rgbLand; tr[id] = p.look.rgbTrail; } });
    for (let i = 0, k = 0; i < NN; i++, k += 4) {
      const t = trail[i], o = owner[i], c = t ? tr[t] : o ? land[o] : f;
      d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
    }
    mmCtx.putImageData(mmImg, 0, 0);
    mmAt = now;
  }

  // Rounded rectangle path.
  function rr(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function label(text, x, y, size, color, align = 'center', weight = 800, outline = 'rgba(5,7,16,0.85)') {
    ctx.font = F(size, weight); ctx.textAlign = align; ctx.textBaseline = 'middle';
    if (outline) { ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, size / 4); ctx.strokeStyle = outline; ctx.strokeText(text, x, y); }
    ctx.fillStyle = color; ctx.fillText(text, x, y);
  }
  function coinIcon(x, y, r) {
    ctx.fillStyle = '#b8860b'; ctx.beginPath(); ctx.arc(x, y + r * 0.15, r, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd54a'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff1a8'; ctx.lineWidth = Math.max(1, r * 0.22); ctx.beginPath(); ctx.arc(x, y, r * 0.58, 0, 7); ctx.stroke();
  }
  // A player's little square, with eyes that look where it's going.
  function drawBody(p, x, y, size, t, dir = p.d) {
    const L = p.look, s = size;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(x - s / 2 + 2, y - s / 2 + 3, s, s, s * 0.28); ctx.fill();
    const body = L.rainbow ? hsl(t * 90, 90, 62) : L.body;
    ctx.fillStyle = body; rr(x - s / 2, y - s / 2, s, s, s * 0.28); ctx.fill();
    if (L.pattern) { ctx.fillStyle = L.pattern; ctx.fill(); }
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; rr(x - s / 2 + s * 0.12, y - s / 2 + s * 0.08, s * 0.76, s * 0.3, s * 0.15); ctx.fill();
    ctx.strokeStyle = L.dark; ctx.lineWidth = Math.max(1.5, s * 0.08); rr(x - s / 2, y - s / 2, s, s, s * 0.28); ctx.stroke();
    // Eyes.
    const fx_ = DX[dir], fy_ = DY[dir], px = -fy_, py = fx_;
    const blink = ((t + p.blink) % 4) < 0.12 ? 0.15 : 1;
    for (const side of [-1, 1]) {
      const ex = x + px * side * s * 0.21 + fx_ * s * 0.12, ey = y + py * side * s * 0.21 + fy_ * s * 0.12;
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(ex, ey, s * 0.16, s * 0.16 * blink, 0, 0, 7); ctx.fill();
      if (blink > 0.5) { ctx.fillStyle = '#10131f'; ctx.beginPath(); ctx.arc(ex + fx_ * s * 0.06, ey + fy_ * s * 0.06, s * 0.08, 0, 7); ctx.fill(); }
    }
  }
  function drawCrown(x, y, s) {
    ctx.fillStyle = '#ffd54a'; ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x - s, y - s * 0.9); ctx.lineTo(x - s * 0.5, y - s * 0.4); ctx.lineTo(x, y - s * 1.1);
    ctx.lineTo(x + s * 0.5, y - s * 0.4); ctx.lineTo(x + s, y - s * 0.9); ctx.lineTo(x + s, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  // The map, the land, the trails, the players: everything that lives in the world, seen through the camera.
  function drawWorld(t, ranking) {
    const z = cam.z;
    ctx.save();
    ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-cam.x, -cam.y);
    const vx0 = cam.x - W / 2 / z, vx1 = cam.x + W / 2 / z, vy0 = cam.y - H / 2 / z, vy1 = cam.y + H / 2 / z;
    const cx0 = Math.max(0, Math.floor(vx0 / CS)), cx1 = Math.min(N - 1, Math.floor(vx1 / CS));
    const cy0 = Math.max(0, Math.floor(vy0 / CS)), cy1 = Math.min(N - 1, Math.floor(vy1 / CS));
    // The field, and the dark outside where the screen goes past the edge of the map.
    if (vx0 < 0 || vy0 < 0 || vx1 > N * CS || vy1 > N * CS) { ctx.fillStyle = BG; ctx.fillRect(vx0, vy0, vx1 - vx0, vy1 - vy0); }
    ctx.fillStyle = FIELD; ctx.fillRect(Math.max(0, vx0), Math.max(0, vy0), Math.min(N * CS, vx1) - Math.max(0, vx0), Math.min(N * CS, vy1) - Math.max(0, vy0));
    // Land: one shape per player, made of runs of cells.
    const fills = [], edges = [];
    for (let y = cy0; y <= cy1; y++) {
      const row = y * N;
      let x = cx0;
      while (x <= cx1) {
        const o = owner[row + x];
        let x2 = x + 1;
        while (x2 <= cx1 && owner[row + x2] === o) x2++;
        if (o) (fills[o] || (fills[o] = new Path2D())).rect(x * CS, y * CS, (x2 - x) * CS, CS);
        x = x2;
      }
    }
    for (let y = cy0; y <= cy1; y++) for (let x = cx0; x <= cx1; x++) {
      const i = y * N + x, o = owner[i];
      if (!o) continue;
      const e = edges[o] || (edges[o] = new Path2D()), X = x * CS, Y = y * CS;
      if (y === 0 || owner[i - N] !== o) { e.moveTo(X, Y + 1); e.lineTo(X + CS, Y + 1); }
      if (y === N - 1 || owner[i + N] !== o) { e.moveTo(X, Y + CS - 1); e.lineTo(X + CS, Y + CS - 1); }
      if (x === 0 || owner[i - 1] !== o) { e.moveTo(X + 1, Y); e.lineTo(X + 1, Y + CS); }
      if (x === N - 1 || owner[i + 1] !== o) { e.moveTo(X + CS - 1, Y); e.lineTo(X + CS - 1, Y + CS); }
    }
    fills.forEach((path, o) => {
      const L = P[o] ? P[o].look : null; if (!L || !path) return;
      ctx.fillStyle = L.land; ctx.fill(path);
      if (L.pattern) { ctx.fillStyle = L.pattern; ctx.fill(path); }
    });
    // Land that just faded (its player was knocked out), and land that was just captured.
    for (let y = cy0; y <= cy1; y++) for (let x = cx0; x <= cx1; x++) {
      const i = y * N + x;
      const kl = (now - lostT[i]) / 0.6;
      if (kl >= 0 && kl < 1 && !owner[i] && P[lostO[i]]) {
        const s = CS * (1 - kl * 0.8);
        ctx.globalAlpha = 1 - kl; ctx.fillStyle = P[lostO[i]].look.land;
        ctx.fillRect(x * CS + (CS - s) / 2, y * CS + (CS - s) / 2, s, s);
      }
      const kc = (now - capT[i]) / 0.45;
      if (kc >= 0 && kc < 1) {
        const s = CS * (0.55 + kc * 0.45);
        ctx.globalAlpha = (1 - kc) * 0.75; ctx.fillStyle = '#ffffff';
        ctx.fillRect(x * CS + (CS - s) / 2, y * CS + (CS - s) / 2, s, s);
      }
    }
    ctx.globalAlpha = 1;
    // The grid: thin filled strips (much cheaper to draw than stroked lines), a little brighter every 10 cells.
    const gy0 = cy0 * CS, gh = (cy1 + 1 - cy0) * CS, gx0 = cx0 * CS, gw = (cx1 + 1 - cx0) * CS, lw = 1 / z;
    ctx.fillStyle = 'rgba(150,170,255,0.06)';
    for (let x = cx0; x <= cx1 + 1; x++) ctx.fillRect(x * CS - lw / 2, gy0, lw, gh);
    for (let y = cy0; y <= cy1 + 1; y++) ctx.fillRect(gx0, y * CS - lw / 2, gw, lw);
    ctx.fillStyle = 'rgba(150,170,255,0.07)';
    for (let x = Math.ceil(cx0 / 10) * 10; x <= cx1 + 1; x += 10) ctx.fillRect(x * CS - lw / 2, gy0, lw, gh);
    for (let y = Math.ceil(cy0 / 10) * 10; y <= cy1 + 1; y += 10) ctx.fillRect(gx0, y * CS - lw / 2, gw, lw);
    // Glowing edges of the land.
    edges.forEach((path, o) => {
      const L = P[o] ? P[o].look : null; if (!L || !path) return;
      ctx.strokeStyle = rgba(L.edge, 0.3); ctx.lineWidth = 5; ctx.stroke(path);
      ctx.strokeStyle = L.edge; ctx.lineWidth = 1.6; ctx.stroke(path);
    });
    // The edge of the map.
    ctx.strokeStyle = 'rgba(120,110,255,0.25)'; ctx.lineWidth = 10; ctx.strokeRect(-5, -5, N * CS + 10, N * CS + 10);
    ctx.strokeStyle = '#7c6bff'; ctx.lineWidth = 2.5; ctx.strokeRect(-1, -1, N * CS + 2, N * CS + 2);
    // Coins.
    pickups.forEach((c) => {
      if (c.x < cx0 - 1 || c.x > cx1 + 1 || c.y < cy0 - 1 || c.y > cy1 + 1) return;
      const bob = Math.sin(t * 3 + c.ph) * 2, grow = Math.min(1, (now - c.t) * 3);
      coinIcon((c.x + 0.5) * CS, (c.y + 0.5) * CS + bob, CS * 0.3 * grow);
    });
    // Trails.
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const p of alive) {
      if (!p.trail.length) continue;
      const L = p.look, cells = new Path2D(), line = new Path2D();
      const ex = p.exit % N, ey = (p.exit / N) | 0;
      line.moveTo((ex + 0.5) * CS, (ey + 0.5) * CS);
      for (const i of p.trail) {
        const x = i % N, y = (i / N) | 0;
        cells.rect(x * CS, y * CS, CS, CS);
        line.lineTo((x + 0.5) * CS, (y + 0.5) * CS);
      }
      line.lineTo(headX(p), headY(p));
      ctx.fillStyle = rgba(L.c, 0.22); ctx.fill(cells);
      ctx.strokeStyle = rgba(L.c, 0.3); ctx.lineWidth = CS * 0.78; ctx.stroke(line);
      ctx.strokeStyle = L.rainbow ? hsl(t * 90, 90, 62) : L.c; ctx.lineWidth = CS * 0.36; ctx.stroke(line);
      ctx.setLineDash([CS * 0.3, CS * 0.5]); ctx.lineDashOffset = -t * 30;
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = CS * 0.12; ctx.stroke(line);
      ctx.setLineDash([]);
    }
    // Capture rings.
    rings.forEach((r) => {
      const k = r.t / 0.6;
      ctx.globalAlpha = 1 - k; ctx.strokeStyle = r.c; ctx.lineWidth = 4 * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(r.x, r.y, CS * (1 + k * 9 * r.big), 0, 7); ctx.stroke();
    });
    ctx.globalAlpha = 1;
    // Players.
    const leader = ranking && ranking[0];
    for (const p of alive) {
      const x = headX(p), y = headY(p);
      if (x < vx0 - CS * 3 || x > vx1 + CS * 3 || y < vy0 - CS * 3 || y > vy1 + CS * 3) continue;
      const grow = Math.min(1, (now - p.born) * 4);
      drawBody(p, x, y, CS * 1.08 * grow, t);
      if (p === leader || p.look.crown) drawCrown(x, y - CS * 0.72, CS * 0.32);
      if (p.bot) {
        const stars = p.skill < 0.4 ? 1 : p.skill < 0.72 ? 2 : 3;
        label(p.name + ' ' + '★'.repeat(stars), x, y - CS * (p === leader ? 1.35 : 1.05), 10, '#ffffff', 'center', 800);
      } else if (p === human) {
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); const yy = y - CS * (p === leader ? 1.45 : 1.05) + Math.sin(t * 5) * 1.5;
        ctx.moveTo(x - 5, yy - 6); ctx.lineTo(x + 5, yy - 6); ctx.lineTo(x, yy); ctx.closePath(); ctx.fill();
      }
    }
    // Particles and floating numbers.
    parts.forEach((q) => {
      const k = q.t / q.life;
      ctx.globalAlpha = 1 - k; ctx.fillStyle = q.c;
      ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.r + q.t * 6); ctx.fillRect(-q.s / 2, -q.s / 2, q.s, q.s); ctx.restore();
    });
    ctx.globalAlpha = 1;
    floats.forEach((f) => {
      const k = f.t / 1.1;
      ctx.globalAlpha = Math.min(1, (1 - k) * 2);
      label(f.text, f.x, f.y - k * 34, f.size, f.c);
    });
    ctx.globalAlpha = 1;
    ctx.restore();
  }
  function updateFx(dt) {
    parts.forEach((q) => { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 1 - 2.5 * dt; q.vy *= 1 - 2.5 * dt; });
    parts = parts.filter((q) => q.t < q.life);
    if (parts.length > 500) parts.splice(0, parts.length - 500);
    rings.forEach((r) => { r.t += dt; }); rings = rings.filter((r) => r.t < 0.6);
    floats.forEach((f) => { f.t += dt; }); floats = floats.filter((f) => f.t < 1.1);
    feed = feed.filter((f) => now - f.t < 4.5);
  }
  const ranked = () => alive.slice().sort((a, b) => b.cells - a.cells);
  const pct = (cells) => cells / NN * 100;
  const fmtPct = (v) => (v < 10 ? v.toFixed(2) : v.toFixed(1)) + '%';

  /* ---------- Buttons ---------- */
  const inside = (p, b) => b && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
  const BTN = 34;
  const hudButtons = () => {
    const y = 10, x = W - 10 - BTN * 3 - 12;
    return { pause: { x, y, w: BTN, h: BTN }, restart: { x: x + BTN + 6, y, w: BTN, h: BTN }, menu: { x: x + (BTN + 6) * 2, y, w: BTN, h: BTN } };
  };
  function iconButton(b, kind, hot) {
    ctx.fillStyle = hot ? 'rgba(255,255,255,0.22)' : 'rgba(12,16,34,0.72)'; rr(b.x, b.y, b.w, b.h, 9); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 1.5; ctx.stroke();
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (kind === 'pause') { ctx.fillRect(cx - 6, cy - 7, 4, 14); ctx.fillRect(cx + 2, cy - 7, 4, 14); }
    else if (kind === 'restart') {
      ctx.beginPath(); ctx.arc(cx, cy, 7, -Math.PI * 0.35, Math.PI * 1.35); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + 7, cy - 9); ctx.lineTo(cx + 6.5, cy - 3); ctx.lineTo(cx + 1, cy - 5); ctx.closePath(); ctx.fill();
    } else {
      ctx.beginPath(); ctx.moveTo(cx - 8, cy); ctx.lineTo(cx, cy - 8); ctx.lineTo(cx + 8, cy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 5.5, cy - 1); ctx.lineTo(cx - 5.5, cy + 7); ctx.lineTo(cx + 5.5, cy + 7); ctx.lineTo(cx + 5.5, cy - 1); ctx.stroke();
    }
  }
  function bigButton(b, text, c1, c2, enabled = true, size = 18) {
    ctx.save();
    if (!enabled) ctx.globalAlpha = 0.45;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(b.x, b.y + 4, b.w, b.h, 14); ctx.fill();
    const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h); g.addColorStop(0, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g; rr(b.x, b.y, b.w, b.h, 14); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; rr(b.x + 4, b.y + 3, b.w - 8, b.h * 0.42, 10); ctx.fill();
    label(text, b.x + b.w / 2, b.y + b.h / 2 + 1, size, '#ffffff', 'center', 900, 'rgba(0,0,0,0.25)');
    ctx.restore();
  }

  /* ---------- The game ---------- */
  const game = {
    W, H, color: 'var(--cyan)', title: 'Territory.io', label: 'Points', quietScore: true, noBoard: true, twoThumbs: 'steer',
    hint: TOUCH
      ? 'Drag to steer. Loop back to your land to capture. Keep your trail safe!'
      : '<kbd>←</kbd><kbd>↑</kbd><kbd>→</kbd><kbd>↓</kbd> or <kbd>WASD</kbd> to steer (or drag). Leave your land, loop back to capture it. <kbd>P</kbd> pause, <kbd>R</kbd> restart, <kbd>M</kbd> menu',
    loaded: false, again: false,
    wide(r) { size(r); this.W = W; this.H = H; this.down = null; this.stick = null; }, // The phone was turned: a new shape, and the finger that steers starts again.

    reset() {
      this.t = 0; this.confirm = null; this.down = null; this.stick = null; this.last = { x: -1, y: -1 };
      if (!this.loaded) { this.phase = 'loading'; this.loadT = 0; this.loadStep = 0; return; }
      if (this.again) { this.again = false; this.startRun(); return; }
      this.toMenu();
    },
    // Leaving the game (BACK, or another game): the next open starts on the start screen.
    stop() { this.again = false; },

    /* ----- The start screen, with the bots playing behind it ----- */
    toMenu() {
      this.phase = 'menu'; this.confirm = null;
      world.clear(); world.M = MODES.normal;
      world.gainLand = () => {}; world.humanOut = () => {}; world.humanKO = () => {}; world.addCoins = () => {};
      for (let k = 0; k < 9; k++) spawnBot();
      for (let k = 0; k < 60 * 4; k++) world.update(1 / 60); // A few seconds in, so there's land to see.
      parts = []; rings = [];
      cam.z = 1; cam.follow = 0; cam.switchAt = 0;
      this.skinIx = Math.max(0, SKINS.findIndex((k) => k.id === save.skin));
      this.msg = null;
      setScore(0);
    },
    // cx: the middle of the title and the skins, px: of the levels and PLAY.
    menuLayout() {
      if (MH < 400) { // A phone held sideways: the title and the skins on the left, the levels and PLAY on the right.
        const cx = Math.max(176, MW * 0.28), px = MW - cx;
        return {
          cx, px, title: 50, sub: 82, skin: 168,
          left: { x: cx - 120, y: 144, w: 48, h: 48 }, right: { x: cx + 72, y: 144, w: 48, h: 48 },
          name: 250, status: 273, buy: { x: cx - 90, y: 293, w: 180, h: 40 },
          modes: MODE_IDS.map((m, i) => ({ id: m, x: px - 165 + i * 112, y: 112, w: 106, h: 50 })),
          play: { x: px - 130, y: 190, w: 260, h: 68 }, tip: 284,
        };
      }
      const cx = MW / 2;
      const y = (v) => Math.round(v * (WIDE ? MH / 560 : MH / 640));
      return {
        cx, px: cx, title: y(WIDE ? 70 : 92), sub: y(WIDE ? 104 : 128), skin: y(WIDE ? 205 : 262),
        left: { x: cx - 128, y: y(WIDE ? 205 : 262) - 24, w: 48, h: 48 }, right: { x: cx + 80, y: y(WIDE ? 205 : 262) - 24, w: 48, h: 48 },
        name: y(WIDE ? 268 : 338), status: y(WIDE ? 292 : 362),
        buy: { x: cx - 90, y: y(WIDE ? 310 : 384), w: 180, h: 40 },
        modes: MODE_IDS.map((m, i) => ({ id: m, x: cx - 165 + i * 112, y: y(WIDE ? 372 : 450), w: 106, h: 46 })),
        play: { x: cx - 120, y: y(WIDE ? 440 : 520), w: 240, h: 60 },
        tip: y(WIDE ? 525 : 606),
      };
    },
    menuSkin() { return SKINS[this.skinIx]; },
    owned(s) { return save.owned.includes(s.id); },
    browse(step) {
      this.skinIx = (this.skinIx + step + SKINS.length) % SKINS.length;
      const s = this.menuSkin();
      if (this.owned(s)) { save.skin = s.id; writeSave(); }
      sfx.tone(660 + this.skinIx * 20, 0.05, 'triangle', 0.04);
    },
    buy() {
      const s = this.menuSkin();
      if (this.owned(s)) return;
      if (save.coins < s.price) { this.msg = { text: 'You need ' + (s.price - save.coins) + ' more coins', t: 0 }; sfx.tone(180, 0.15, 'sawtooth', 0.04); return; }
      save.coins -= s.price; save.owned.push(s.id); save.skin = s.id; writeSave();
      this.msg = { text: s.name + ' unlocked!', t: 0 }; sfx.win();
      this.unlockFx = 0;
    },
    setMode(m) { save.mode = m; writeSave(); sfx.tone(520 + MODE_IDS.indexOf(m) * 120, 0.06, 'triangle', 0.04); },

    /* ----- A run ----- */
    startRun() {
      world.clear();
      world.M = MODES[save.mode];
      const skin = SKINS.find((k) => k.id === save.skin) || SKINS[0];
      const me = Arcade.player.get();
      const at = findSpawn(14) || { x: N / 2, y: N / 2 };
      human = addPlayer(1, at, { bot: false, name: me ? me.name : 'You', look: lookOf(skin) });
      for (let k = 0; k < world.M.bots; k++) spawnBot();
      this.run = { points: 0, captured: 0, kos: 0, coins: 0, peak: 0, bestRank: 99, rank: 1, alive: alive.length, milestones: 0, rankFlag: false };
      world.gainLand = (got) => this.gainLand(got);
      world.humanOut = (k, how) => this.humanOut(k, how);
      world.humanKO = (v) => this.humanKO(v);
      world.addCoins = (n) => this.addCoins(n);
      world.waiting = true;
      this.phase = 'play'; this.confirm = null; this.deadT = 0;
      cam.x = headX(human); cam.y = headY(human); cam.z = 1;
      mmAt = -1;
      setScore(0);
      save.games++; writeSave();
    },
    addCoins(n) { this.run.coins += n; save.coins += n; writeSave(); },
    gainLand(got) {
      const r = this.run, mult = world.M.mult, before = Math.floor(r.captured / 20);
      r.captured += got; r.points += got * mult; setScore(r.points);
      const c = Math.floor(r.captured / 20) - before;
      if (c > 0) this.addCoins(c);
      floatText(headX(human), headY(human) - CS, '+' + got * mult, human.look.edge, got > 60 ? 20 : 15);
      const big = Math.min(4, Math.floor(got / 25));
      [523, 659, 784, 1047, 1319].slice(0, 2 + big).forEach((f, i) => setTimeout(() => sfx.tone(f, 0.09, 'triangle', 0.05), i * 55));
      if (got >= 120) shake(4, 220);
      // Milestones: a banner and bonus coins. The last one wins the run.
      const p = pct(human.cells), marks = [[5, 5], [10, 10], [15, 25], [WIN_PCT, 50]];
      while (r.milestones < marks.length && p >= marks[r.milestones][0]) {
        const [m, bonus] = marks[r.milestones++];
        Arcade.banner(m + '% OF THE MAP!', { color: '#ffd54a', sub: '+' + bonus + ' coins', style: 'slam', size: 20 });
        this.addCoins(bonus);
        if (m === 10) Arcade.stat('terr10');
      }
      r.peak = Math.max(r.peak, p); // Before finish(): the box shows the land that won the map.
      if (p >= WIN_PCT && this.phase === 'play') this.finish(true);
    },
    humanKO(v) {
      const r = this.run, mult = world.M.mult;
      r.kos++; r.points += 100 * mult; setScore(r.points); save.kos++; this.addCoins(5);
      floatText(headX(human), headY(human) - CS * 1.4, 'KO +' + 100 * mult, '#ff6b9a', 18);
      Arcade.banner('YOU CUT ' + v.name.toUpperCase() + '!', { color: '#ff6b9a', sub: '+' + 100 * mult + ' points · +5 coins', size: 16 });
      sfx.tone(980, 0.2, 'sawtooth', 0.05, 220);
      if (r.kos === 5) Arcade.stat('terrko');
    },
    humanOut(k, how) {
      if (this.phase !== 'play') return;
      const r = this.run;
      this.phase = 'dead'; this.deadT = 0;
      this.deathWhy = how === 'self' ? 'You ran into your own trail' : how === 'land' ? (k ? k.name + ' took the last of your land' : 'You lost all your land') : (k ? k.name + ' cut your trail' : 'Your trail was cut');
      sfx.lose(); shake(9, 420);
      world.waiting = false;
      r.final = r.rank;
    },
    // Leaving in the moment after your square is out: the run is over, so it counts.
    finishNow() { if (this.phase === 'dead') this.finish(false); },
    // The run is over: save coins and stats, then the game-over screen (with Play again; no top 10).
    finish(won) {
      if (this.phase === 'over') return;
      const r = this.run, all = r.alive;
      this.phase = 'over';
      save.bestPct = Math.max(save.bestPct, r.peak); writeSave();
      const rank = won ? ranked().indexOf(human) + 1 : r.final; // A bot can hold more land than the player who wins.
      const line = (won ? 'You held ' + fmtPct(r.peak) + ' of the map!' : this.deathWhy + '.') + ' Final rank: #' + rank + ' of ' + all
        + '. Most land: ' + fmtPct(r.peak) + ' of the map. Captured ' + r.captured + ' squares, ' + r.kos + ' KO' + (r.kos === 1 ? '' : 's')
        + ', +' + r.coins + ' coins.';
      this.again = true;
      over(r.points, line, won ? 'You win!' : undefined);
    },

    /* ----- Input ----- */
    turn(d) {
      if (this.phase !== 'play' || this.confirm || !human || !human.alive) return;
      const p = human;
      // The first press starts the run and can go any way: the square hasn't moved yet, so there is no U-turn.
      if (world.waiting) { world.waiting = false; p.d = d; p.q.length = 0; return; }
      const last = p.q.length ? p.q[p.q.length - 1] : p.d;
      if (d === last || d === ((last + 2) & 3)) return;
      // Just left the middle of a cell: turn right away, so it feels instant. Not when your own trail is there: in a quick
      // turn back beside the trail the second turn comes in the same cell, so it waits for the next one.
      if (!p.q.length && p.prog < 0.22 && okDir(p, d)) { p.d = d; p.prog = 0; return; }
      if (p.q.length < 2) p.q.push(d);
    },
    key(e, down) {
      if (!down) return;
      const dir = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 }[e.code];
      if (this.confirm) {
        if (e.code === 'KeyY' || e.code === 'Enter' || e.code === 'Space') this.confirmYes();
        else if (e.code === 'KeyN' || e.code === 'Backspace') this.confirm = null;
        return;
      }
      if (this.phase === 'menu') {
        if (dir === 3) this.browse(-1); else if (dir === 1) this.browse(1);
        else if (dir === 0 || dir === 2) this.setMode(MODE_IDS[clamp(MODE_IDS.indexOf(save.mode) + (dir === 0 ? -1 : 1), 0, 2)]);
        else if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') this.setMode(MODE_IDS[+e.code.slice(5) - 1]);
        else if (e.code === 'KeyB' || e.code === 'KeyU') this.buy();
        else if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) this.play();
        return;
      }
      if (this.phase !== 'play') return;
      if (dir !== undefined) this.turn(dir);
      else if (e.code === 'KeyR' && !e.repeat) this.ask('restart');
      else if (e.code === 'KeyM' && !e.repeat) this.ask('menu');
      else if (e.code === 'Space' || e.code === 'Enter') world.waiting = false;
    },
    play() {
      if (!this.owned(this.menuSkin())) { const s = SKINS.findIndex((k) => k.id === save.skin); this.skinIx = Math.max(0, s); }
      sfx.tone(784, 0.08, 'triangle', 0.05); setTimeout(() => sfx.tone(1175, 0.12, 'triangle', 0.05), 70);
      this.startRun();
    },
    ask(kind) { if (this.phase === 'play') this.confirm = { kind }; },
    confirmYes() {
      const k = this.confirm && this.confirm.kind; this.confirm = null;
      if (k === 'restart') this.startRun(); else if (k === 'menu') this.toMenu();
    },
    confirmBoxes() {
      const w = 260, h = 150, x = (W - w) / 2, y = (H - h) / 2;
      return { box: { x, y, w, h }, yes: { x: x + 18, y: y + h - 62, w: 104, h: 44 }, no: { x: x + w - 122, y: y + h - 62, w: 104, h: 44 } };
    },
    press(down) {
      if (down) { this.pendingDown = true; return; }
      this.pendingDown = false; this.down = null; this.stick = null;
    },
    point(p) {
      this.last = p;
      if (this.pendingDown) { this.pendingDown = false; this.pointerDown(p); return; }
      const s = this.stick;
      if (!s) return;
      let dx = p.x - s.ox, dy = p.y - s.oy;
      const len = Math.hypot(dx, dy), R = 46;
      if (len > R) { s.ox = p.x - dx / len * R; s.oy = p.y - dy / len * R; dx = p.x - s.ox; dy = p.y - s.oy; } // The stick follows a finger that goes far.
      s.kx = dx; s.ky = dy;
      if (len > 12) {
        const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
        if (d !== s.d) { s.d = d; this.turn(d); }
      }
    },
    // Where a finger or click went down: a button, or (in a run) the start of the joystick.
    pointerDown(p) {
      this.down = p;
      if (this.phase === 'play' && !this.confirm) {
        const b = hudButtons();
        if (inside(p, b.pause) || inside(p, b.restart) || inside(p, b.menu)) return;
        this.stick = { ox: p.x, oy: p.y, kx: 0, ky: 0, d: -1 }; // The run starts with the first turn(), once we know which way.
      }
    },
    tap() {
      let p = this.down || this.last;
      if (!p) return;
      if (this.confirm) {
        const c = this.confirmBoxes();
        if (inside(p, c.yes)) this.confirmYes(); else if (inside(p, c.no) || !inside(p, c.box)) this.confirm = null;
        return;
      }
      if (this.phase === 'menu') {
        const L = this.menuLayout();
        p = { x: p.x / MK, y: p.y / MK }; // Into the start screen's own units.
        if (inside(p, L.left)) this.browse(-1);
        else if (inside(p, L.right)) this.browse(1);
        else if (inside(p, L.play)) this.play();
        else if (!this.owned(this.menuSkin()) && inside(p, L.buy)) this.buy();
        else { const m = L.modes.find((b) => inside(p, b)); if (m) this.setMode(m.id); }
        return;
      }
      if (this.phase === 'play') {
        const b = hudButtons();
        // The shell's own pause (the same as the P key), so Resume works as in every other game.
        if (inside(p, b.pause)) document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', key: 'p' }));
        else if (inside(p, b.restart)) this.ask('restart');
        else if (inside(p, b.menu)) this.ask('menu');
      }
    },

    /* ----- Every frame ----- */
    update(dt) {
      this.t += dt;
      if (this.phase === 'loading') return this.loadStepRun(dt);
      if (this.msg) { this.msg.t += dt; if (this.msg.t > 2.2) this.msg = null; }
      if (this.unlockFx !== undefined) { this.unlockFx += dt; if (this.unlockFx > 1) this.unlockFx = undefined; }
      if (this.confirm) return; // The world waits while you answer.
      if (this.phase === 'over') return;
      world.update(dt);
      updateFx(dt);
      // The camera.
      let tx = cam.x, ty = cam.y, tz = 1;
      if (this.phase === 'menu') {
        let f = P[cam.follow];
        if (!f || !f.alive || this.t > cam.switchAt) { const r = ranked(); f = r[Math.floor(Math.random() * Math.min(4, r.length))]; if (f) { cam.follow = f.id; cam.switchAt = this.t + 9; } }
        if (f) { tx = headX(f); ty = headY(f); }
        tz = WIDE ? 0.85 : 0.8;
      } else if (human) {
        if (human.alive) { tx = headX(human) + DX[human.d] * CS * 1.6; ty = headY(human) + DY[human.d] * CS * 1.6; }
        if (this.phase === 'dead') tz = 0.62;
      }
      const k = 1 - Math.exp(-dt * (this.phase === 'menu' ? 1.5 : 7));
      cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k; cam.z += (tz - cam.z) * (1 - Math.exp(-dt * 2.5));
      if (this.phase === 'play' || this.phase === 'dead') this.runUpdate(dt);
    },
    runUpdate(dt) {
      const r = this.run, list = ranked();
      if (human && human.alive) {
        r.rank = list.indexOf(human) + 1; r.alive = list.length;
        r.peak = Math.max(r.peak, pct(human.cells));
        r.bestRank = Math.min(r.bestRank, r.rank);
        if (r.rank === 1 && !r.rankFlag && list.length > 2 && world.t > 5) { r.rankFlag = true; Arcade.stat('terrtop'); Arcade.banner('YOU ARE #1!', { color: '#ffd54a', size: 18 }); }
      }
      // The level goes up: one more bot, and they all get a little smarter.
      const lvl = Math.min(12, 1 + Math.floor(world.t / LEVEL_TIME));
      if (lvl > world.lvl && this.phase === 'play' && !world.waiting) {
        world.lvl = lvl;
        alive.forEach((b) => { if (b.bot) b.skill = Math.min(1, b.skill + 0.04); });
        Arcade.banner('LEVEL ' + lvl, { color: '#a78bfa', sub: 'More bots, and they get smarter', size: 18 });
        sfx.tone(440, 0.1, 'triangle', 0.05); setTimeout(() => sfx.tone(660, 0.14, 'triangle', 0.05), 90);
      }
      if (world.waiting) world.t = Math.min(world.t, 0.001); // The clock starts when you do.
      if (this.phase === 'dead') { this.deadT += dt; if (this.deadT > 1.9) this.finish(false); }
    },
    loadStepRun(dt) {
      this.loadT += dt;
      const tasks = [
        () => { SKINS.forEach((s) => lookOf(s)); },
        () => { if (typeof document !== 'undefined') { mm = document.createElement('canvas'); mm.width = mm.height = N; mmCtx = mm.getContext('2d'); mmImg = mmCtx.createImageData(N, N); } },
        () => { this.toMenu(); this.phase = 'loading'; },
        () => { paintMinimap(); },
      ];
      if (this.loadStep < tasks.length) { tasks[this.loadStep](); this.loadStep++; }
      if (this.loadStep >= tasks.length && this.loadT > 0.9) { this.loaded = true; this.phase = 'menu'; }
    },

    /* ----- Drawing ----- */
    draw() {
      const t = this.t || 0;
      if (this.phase === 'loading') return this.drawLoading(t);
      const list = ranked();
      if ((now - mmAt > 0.2 || mmAt < 0) && mm) paintMinimap();
      drawWorld(t, list);
      if (this.phase === 'menu') this.drawMenu(t);
      else this.drawHud(t, list);
      if (this.confirm) this.drawConfirm();
    },
    drawLoading(t) {
      ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
      // A few squares drawing a loop, as a logo.
      const cx = W / 2, cy = H / 2 - 40;
      const k = clamp(Math.min(this.loadT / 0.9, (this.loadStep || 0) / 4), 0, 1);
      ctx.save(); ctx.translate(cx, cy);
      ctx.fillStyle = rgba('#2ee6c8', 0.25); rr(-46, -46, 92, 92, 16); ctx.fill();
      ctx.strokeStyle = '#2ee6c8'; ctx.lineWidth = 4; ctx.setLineDash([12, 8]); ctx.lineDashOffset = -t * 40; rr(-46, -46, 92, 92, 16); ctx.stroke(); ctx.setLineDash([]);
      drawBody({ look: lookOf(SKINS[0]), blink: 0, d: 1 }, Math.cos(t * 3) * 30, Math.sin(t * 3) * 30, 30, t, 1);
      ctx.restore();
      label('TERRITORY.io', cx, cy + 92, 30, '#ffffff', 'center', 900);
      const bw = 220, bx = cx - bw / 2, by = cy + 128;
      ctx.fillStyle = 'rgba(255,255,255,0.1)'; rr(bx, by, bw, 10, 5); ctx.fill();
      const g = ctx.createLinearGradient(bx, 0, bx + bw, 0); g.addColorStop(0, '#2ee6c8'); g.addColorStop(1, '#7c6bff');
      ctx.fillStyle = g; rr(bx, by, Math.max(10, bw * k), 10, 5); ctx.fill();
      label('Loading the map... ' + Math.round(k * 100) + '%', cx, by + 30, 13, '#a3abd6', 'center', 600, null);
    },
    drawMenu(t) {
      const L = this.menuLayout(), cx = L.cx, px = L.px;
      ctx.fillStyle = 'rgba(6,8,18,0.62)'; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.scale(MK, MK);
      // Title.
      ctx.save();
      const g = ctx.createLinearGradient(cx - 150, 0, cx + 150, 0); g.addColorStop(0, '#2ee6c8'); g.addColorStop(0.5, '#7c6bff'); g.addColorStop(1, '#ff5d73');
      ctx.font = F(WIDE ? 46 : 40, 900); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(5,7,16,0.8)'; ctx.lineJoin = 'round'; ctx.strokeText('TERRITORY', cx - 22, L.title);
      ctx.fillStyle = g; ctx.fillText('TERRITORY', cx - 22, L.title);
      ctx.restore();
      const tw = (() => { ctx.font = F(WIDE ? 46 : 40, 900); return ctx.measureText('TERRITORY').width; })();
      label('.io', cx - 22 + tw / 2 + 24, L.title + 6, WIDE ? 26 : 22, '#ffd54a', 'center', 900);
      label('Capture the map. Cut their trails. Protect yours.', cx, L.sub, 13, '#c5cbef', 'center', 600);
      // Coins.
      const coinTxt = String(save.coins);
      ctx.fillStyle = 'rgba(12,16,34,0.8)'; ctx.font = F(15, 800); const cw = ctx.measureText(coinTxt).width + 46;
      rr(MW - 12 - cw, 12, cw, 32, 16); ctx.fill(); coinIcon(MW - 12 - cw + 18, 28, 9); label(coinTxt, MW - 12 - cw + 34, 29, 15, '#ffe9a0', 'left', 800, null);
      // Skin picker.
      const s = this.menuSkin(), have = this.owned(s), look = lookOf(s);
      const bob = Math.sin(t * 2.4) * 5;
      ctx.fillStyle = rgba(s.c, 0.16); ctx.beginPath(); ctx.arc(cx, L.skin, 58, 0, 7); ctx.fill();
      ctx.strokeStyle = rgba(s.c, 0.5); ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.lineDashOffset = t * 12; ctx.beginPath(); ctx.arc(cx, L.skin, 58, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      const showDir = Math.floor(t / 1.2) % 4;
      drawBody({ look, blink: 0, d: showDir }, cx, L.skin + bob, 66, t, showDir);
      if (s.crown) drawCrown(cx, L.skin + bob - 42, 13);
      if (!have) {
        ctx.fillStyle = 'rgba(6,8,18,0.55)'; rr(cx - 34, L.skin + bob - 34, 68, 68, 18); ctx.fill();
        // A padlock.
        ctx.fillStyle = '#ffffff'; rr(cx - 11, L.skin + bob - 2, 22, 17, 4); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(cx, L.skin + bob - 3, 7, Math.PI, 0); ctx.stroke();
      }
      if (this.unlockFx !== undefined) {
        const k = this.unlockFx;
        ctx.strokeStyle = rgba('#ffd54a', 1 - k); ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, L.skin, 58 + k * 60, 0, 7); ctx.stroke();
      }
      for (const [b, dir] of [[L.left, -1], [L.right, 1]]) {
        ctx.fillStyle = 'rgba(255,255,255,0.1)'; rr(b.x, b.y, b.w, b.h, 24); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); const mx = b.x + b.w / 2, my = b.y + b.h / 2;
        ctx.moveTo(mx - dir * 6, my - 10); ctx.lineTo(mx + dir * 8, my); ctx.lineTo(mx - dir * 6, my + 10); ctx.closePath(); ctx.fill();
      }
      label(s.name + '  ' + (this.skinIx + 1) + '/' + SKINS.length, cx, L.name, 17, '#ffffff', 'center', 800);
      if (this.msg) { ctx.globalAlpha = Math.min(1, (2.2 - this.msg.t) * 3); label(this.msg.text, cx, L.status, 13, '#ffd54a'); ctx.globalAlpha = 1; }
      else if (have) label(save.skin === s.id ? 'Your skin' : 'Owned', cx, L.status, 12, '#8ef0c8', 'center', 700);
      else label('Locked', cx, L.status, 12, '#ffb3c0', 'center', 700);
      if (!have) {
        const can = save.coins >= s.price;
        ctx.save(); if (!can) ctx.globalAlpha = 0.55;
        ctx.fillStyle = can ? 'rgba(255,213,74,0.2)' : 'rgba(255,255,255,0.08)'; rr(L.buy.x, L.buy.y, L.buy.w, L.buy.h, 20); ctx.fill();
        ctx.strokeStyle = can ? '#ffd54a' : 'rgba(255,255,255,0.3)'; ctx.lineWidth = 2; ctx.stroke();
        coinIcon(L.buy.x + 30, L.buy.y + L.buy.h / 2, 9);
        label('UNLOCK ' + s.price, L.buy.x + L.buy.w / 2 + 12, L.buy.y + L.buy.h / 2 + 1, 15, can ? '#ffe9a0' : '#c9c9d9', 'center', 900, null);
        ctx.restore();
      }
      // Levels.
      L.modes.forEach((b) => {
        const M = MODES[b.id], on = save.mode === b.id;
        ctx.fillStyle = on ? rgba(M.color, 0.28) : 'rgba(255,255,255,0.07)'; rr(b.x, b.y, b.w, b.h, 12); ctx.fill();
        ctx.strokeStyle = on ? M.color : 'rgba(255,255,255,0.18)'; ctx.lineWidth = on ? 2.5 : 1.5; ctx.stroke();
        label(M.name, b.x + b.w / 2, b.y + 17, 14, on ? '#ffffff' : '#c5cbef', 'center', 900, null);
        label('points x' + M.mult, b.x + b.w / 2, b.y + 34, 11, on ? M.color : '#8d93b8', 'center', 700, null);
      });
      const pulse = 1 + Math.sin(t * 4) * 0.025;
      ctx.save(); ctx.translate(px, L.play.y + L.play.h / 2); ctx.scale(pulse, pulse); ctx.translate(-px, -(L.play.y + L.play.h / 2));
      bigButton(L.play, 'PLAY', '#3bf0c2', '#1f9e8f', true, 24);
      ctx.restore();
      label(TOUCH ? 'Drag to steer. Loop back to your land to capture.' : 'Arrows or WASD to steer. Enter to play.', px, L.tip, 12, '#a3abd6', 'center', 600);
      if (save.bestPct > 0) {
        const bt = 'BEST ' + fmtPct(save.bestPct);
        ctx.font = F(12, 800); const bw = ctx.measureText(bt).width + 24;
        ctx.fillStyle = 'rgba(12,16,34,0.8)'; rr(12, 12, bw, 32, 16); ctx.fill();
        label(bt, 24, 29, 12, '#c9b2ff', 'left', 800, null);
      }
      ctx.restore();
    },

    drawHud(t, list) {
      const r = this.run;
      if (!r) return;
      // Danger: someone close to your trail.
      if (human && human.alive && human.trail.length) {
        const m = (() => { let m = 1e9; for (const e of alive) { if (e === human) continue; for (const i of human.trail) { const d = manh(i, e.x, e.y); if (d < m) m = d; } const d = Math.abs(e.x - human.x) + Math.abs(e.y - human.y); if (d < m) m = d; } return m; })();
        if (m < 7) {
          // A red glow around the edge of the screen (two wide outlines: cheap to draw).
          const a = (1 - m / 7) * (0.5 + 0.25 * Math.sin(t * 14));
          ctx.strokeStyle = 'rgba(255,40,70,' + (a * 0.35).toFixed(3) + ')'; ctx.lineWidth = 40; ctx.strokeRect(0, 0, W, H);
          ctx.strokeStyle = 'rgba(255,40,70,' + (a * 0.6).toFixed(3) + ')'; ctx.lineWidth = 14; ctx.strokeRect(0, 0, W, H);
        }
      }
      // Arrows at the edge of the screen to bots close by but out of sight.
      if (human && human.alive) {
        for (const e of alive) {
          if (e === human) continue;
          const dx = (headX(e) - cam.x) * cam.z, dy = (headY(e) - cam.y) * cam.z;
          if (Math.abs(dx) < W / 2 - 6 && Math.abs(dy) < H / 2 - 6) continue;
          const dist = Math.abs(e.x - human.x) + Math.abs(e.y - human.y);
          if (dist > 26) continue;
          const k = Math.min((W / 2 - 18) / Math.abs(dx || 1e-6), (H / 2 - 18) / Math.abs(dy || 1e-6));
          const ax = W / 2 + dx * k, ay = H / 2 + dy * k, a = Math.atan2(dy, dx);
          ctx.save(); ctx.translate(ax, ay); ctx.rotate(a); ctx.globalAlpha = 0.5 + 0.5 * (1 - dist / 26);
          ctx.fillStyle = e.look.c; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -8); ctx.lineTo(-3, 0); ctx.lineTo(-6, 8); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
      }
      // Ranking.
      const rows = list.slice(0, 5), you = human && human.alive && !rows.includes(human) ? human : null;
      const pw = WIDE ? 190 : 156, ph = 24 + (rows.length + (you ? 1 : 0)) * 17;
      ctx.fillStyle = 'rgba(10,13,28,0.72)'; rr(10, 10, pw, ph, 12); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.1)'; ctx.lineWidth = 1; ctx.stroke();
      label('LEADERBOARD', 20, 22, 10, '#8d93b8', 'left', 900, null);
      const row = (p, i, y) => {
        const me = p === human;
        if (me) { ctx.fillStyle = 'rgba(255,255,255,0.1)'; rr(14, y - 8, pw - 8, 16, 5); ctx.fill(); }
        label('#' + (i + 1), 20, y, 11, me ? '#ffffff' : '#a3abd6', 'left', 800, null);
        ctx.fillStyle = p.look.c; rr(44, y - 5, 10, 10, 3); ctx.fill();
        const name = (me ? 'You' : p.name).slice(0, 9);
        label(name, 59, y, 11, me ? '#ffffff' : '#dfe3ff', 'left', me ? 900 : 700, null);
        label(fmtPct(pct(p.cells)), 10 + pw - 9, y, 11, me ? '#ffffff' : '#c5cbef', 'right', 800, null);
      };
      rows.forEach((p, i) => row(p, i, 40 + i * 17));
      if (you) row(you, list.indexOf(you), 40 + rows.length * 17);
      // Feed of knock-outs under it.
      feed.forEach((f, i) => {
        const a = Math.min(1, (4.5 - (now - f.t)) * 2);
        ctx.globalAlpha = a; label(f.text, 14, 10 + ph + 14 + i * 16, 11, f.color, 'left', 700); ctx.globalAlpha = 1;
      });
      // Buttons and minimap.
      const b = hudButtons(), hot = this.down && this.phase === 'play' ? this.down : null;
      iconButton(b.pause, 'pause', hot && inside(hot, b.pause));
      iconButton(b.restart, 'restart', hot && inside(hot, b.restart));
      iconButton(b.menu, 'menu', hot && inside(hot, b.menu));
      const mx = W - 10 - MS, my = 52;
      ctx.fillStyle = 'rgba(10,13,28,0.78)'; rr(mx, my, MS, MS, 12); ctx.fill();
      ctx.strokeStyle = 'rgba(124,107,255,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
      if (mm) {
        ctx.save(); ctx.imageSmoothingEnabled = false;
        ctx.drawImage(mm, mx + 5, my + 5, MS - 10, MS - 10);
        ctx.restore();
        const sc = (MS - 10) / N;
        for (const p of alive) {
          const x = mx + 5 + (p.x + 0.5) * sc, y = my + 5 + (p.y + 0.5) * sc;
          if (p === human) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, 3.5 + Math.sin(t * 6), 0, 7); ctx.stroke(); }
          ctx.fillStyle = p === human ? '#ffffff' : p.look.c; ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
        }
        const vw = W / cam.z / CS * sc, vh = H / cam.z / CS * sc;
        ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1;
        ctx.strokeRect(mx + 5 + cam.x / CS * sc - vw / 2, my + 5 + cam.y / CS * sc - vh / 2, vw, vh);
      }
      // Level chip.
      label('LV ' + world.lvl, (10 + pw + b.pause.x) / 2, 27, 12, '#c9b2ff', 'center', 900);
      // Your land, rank, knock-outs and coins.
      const mine = human ? pct(human.cells) : 0;
      const bw = WIDE ? 280 : 236, bx = W / 2 - bw / 2, by = H - 64;
      ctx.fillStyle = 'rgba(10,13,28,0.76)'; rr(bx, by, bw, 52, 14); ctx.fill();
      ctx.strokeStyle = human ? rgba(human.look.c, 0.6) : 'rgba(255,255,255,0.2)'; ctx.lineWidth = 1.5; ctx.stroke();
      label(fmtPct(mine), bx + 14, by + 19, 20, '#ffffff', 'left', 900, null);
      label('GOAL ' + WIN_PCT + '% OF THE MAP', bx + 14, by + 38, 9, '#8d93b8', 'left', 800, null);
      const rx = bx + bw - 12;
      label('#' + (r.rank || '-') + ' of ' + (r.alive || list.length), rx, by + 17, 13, '#ffd54a', 'right', 900, null);
      ctx.font = F(12, 800); const ct = String(r.coins), ctw = ctx.measureText(ct).width;
      label(ct, rx, by + 37, 12, '#ffe9a0', 'right', 800, null); coinIcon(rx - ctw - 9, by + 37, 6);
      label('KO ' + r.kos, rx - ctw - 26, by + 37, 12, '#ff9ab8', 'right', 800, null);
      // The bar: how far you are to the goal.
      ctx.fillStyle = 'rgba(255,255,255,0.1)'; rr(bx + 14, by + 46, bw - 28, 3, 1.5); ctx.fill();
      ctx.fillStyle = human ? human.look.c : '#fff'; rr(bx + 14, by + 46, Math.max(3, (bw - 28) * clamp(mine / WIN_PCT, 0, 1)), 3, 1.5); ctx.fill();
      // The joystick.
      const s = this.stick;
      if (s && this.phase === 'play') {
        ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.beginPath(); ctx.arc(s.ox, s.oy, 46, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = human ? rgba(human.look.c, 0.8) : '#fff'; ctx.beginPath(); ctx.arc(s.ox + s.kx, s.oy + s.ky, 20, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.stroke();
      }
      if (world.waiting && this.phase === 'play' && Math.sin(t * 4) > -0.5) {
        label(TOUCH ? 'DRAG ANYWHERE TO START' : 'PRESS AN ARROW TO START', W / 2, H * 0.66, 15, '#ffffff', 'center', 900);
        label('Leave your land, then come back to capture it', W / 2, H * 0.66 + 22, 12, '#c5cbef', 'center', 700);
        label('Hold ' + WIN_PCT + '% of the map and you win', W / 2, H * 0.66 + 40, 12, '#ffd54a', 'center', 800);
      }
      if (this.phase === 'dead') {
        const k = Math.min(1, this.deadT * 2);
        ctx.fillStyle = 'rgba(6,8,18,' + (0.45 * k).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
        ctx.save(); ctx.globalAlpha = k; ctx.translate(W / 2, H * 0.42); const s2 = 1 + (1 - k) * 0.6; ctx.scale(s2, s2);
        label('ELIMINATED', 0, 0, 34, '#ff5d73', 'center', 900);
        label(this.deathWhy, 0, 34, 14, '#ffffff', 'center', 700);
        ctx.restore();
      }
    },
    drawConfirm() {
      const c = this.confirmBoxes(), b = c.box;
      ctx.fillStyle = 'rgba(4,6,14,0.6)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#141a34'; rr(b.x, b.y, b.w, b.h, 16); ctx.fill();
      ctx.strokeStyle = '#7c6bff'; ctx.lineWidth = 2; ctx.stroke();
      label(this.confirm.kind === 'restart' ? 'Restart this run?' : 'Back to the start screen?', b.x + b.w / 2, b.y + 30, 16, '#ffffff', 'center', 800, null);
      label('This run\'s points won\'t be saved.', b.x + b.w / 2, b.y + 54, 12, '#a3abd6', 'center', 600, null);
      bigButton(c.yes, 'YES', '#ff7b8f', '#c53a57', true, 16);
      bigButton(c.no, 'NO', '#5b6496', '#363d66', true, 16);
    },
  };

  if (typeof location !== 'undefined' && /[?&]terrtest\b/.test(location.search)) {
    window.TERR = { game, world, think, okDir, safeDir, P: () => P, owner, trail, N, human: () => human, alive: () => alive, now: () => now, capture, knockOut, save, SKINS, MODES };
  }
  Arcade.register('territory', game);
})();
