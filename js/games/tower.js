/* Tower Defense. Loaded on demand by js/arcade.js the first time the game is opened.
   Monsters walk along a winding path to the castle. Build towers on the grass to stop them.
   10 monsters getting through ends the game. The waves never stop and get harder each time.
   Two modes, picked before the game: Normal (the leaderboard game) and Grind (harder, with no end in sight). */
(() => {
  const { ctx, C, cached, clamp, sfx, store, setScore, over, font, tween, shake, calm, seeded, today } = Arcade;

  const CELL = 40, COLS = 12, ROWS = 14, MAP_H = ROWS * CELL; // The map is 480 x 560, taller than wide. The buttons sit under it.
  const LIVES = 10;
  // Grind mode: fewer coins to start and tougher monsters from wave 1, but no sudden jump after wave 25, so a strong
  // defense can keep going past wave 1000. Tier 3 towers have no top level there, and each level costs more than the last.
  // Waves stop growing at 45 monsters (and 5 bosses), and there are 4x and 8x speeds. No leaderboard: its best stays on this device.
  // In simulated games (16 Dec 2026, after tiers and the 7000-coin enhancement) a test player that kept 12 towers and
  // spent its coins every 40 seconds passed wave 1200 without losing a life on five maps of six, and on a seventh it went on
  // to fall near wave 2800. The dangerous part is the first 30 waves: on the sixth map it fell on wave 30, and a player with
  // 8 towers that rarely spent fell on wave 20 on one map of three.
  // lvBase sets how far a run goes: at 40 the same players fell near wave 1100, at 18 they were still alive at 3000.
  const GRIND = { coins: 100, maxFoes: 45, maxBoss: 5, lvDmg: 1.25, lvCost: 1.25, lvBase: 30, hp: 1.3, hpQ: 0.00307, hpE: 2.35 };
  let grind = false; // True while a Grind game is on.

  // The map. A new one every day, the same for everyone that day: the path, the trees and the look (grass, snow, sand
  // or autumn) all come from the date. The path is a list of grid cells it turns at. It starts just off the left edge
  // (the cave) and ends at the castle on the right.
  const CLASSIC = [[3, -1], [3, 1], [9, 1], [9, 5], [2, 5], [2, 9], [8, 9], [8, 12], [11, 12]]; // If no day's path works out.
  // 11 worlds. Each day has the next one, so every world comes round once in 11 days, each time with a new path.
  const THEMES = [
    { id: 'meadow', name: 'MEADOW', grass: ['#2f6b3a', '#2a6234'], tuft: '#3f8a4a', dots: ['#ffd27a', '#ff9ec0'], edge: '#6e5030', road: '#b88a52', pebble: '#a07644' },
    { id: 'snow', name: 'SNOWY', grass: ['#c9d7e6', '#bfcfe0'], tuft: '#e9f1fa', dots: ['#ffffff', '#a9bdd3'], edge: '#5c4e44', road: '#94806c', pebble: '#7d6a58' },
    { id: 'desert', name: 'DESERT', grass: ['#d6ac62', '#cca25a'], tuft: '#b88f48', dots: ['#e8c47c', '#9c7a3c'], edge: '#5e5a6e', road: '#8f8ba0', pebble: '#7a768c' },
    { id: 'autumn', name: 'AUTUMN', grass: ['#5c7431', '#556b2d'], tuft: '#748f3c', dots: ['#ff8a3d', '#ffd27a'], edge: '#6e5030', road: '#b08452', pebble: '#946c40' },
    { id: 'swamp', name: 'SWAMP', grass: ['#2f4d3c', '#2a4636'], tuft: '#557a45', dots: ['#8fd14f', '#c9a0dc'], edge: '#2e261a', road: '#6b5a3a', pebble: '#54462c' },
    { id: 'volcano', name: 'VOLCANO', grass: ['#3b2f2f', '#352a2a'], tuft: '#4d3d3a', dots: ['#ff6b3d', '#ffd27a'], edge: '#1a1212', road: '#6e5c58', pebble: '#4f413e' },
    { id: 'beach', name: 'BEACH', grass: ['#ecd8a0', '#e4cf94'], tuft: '#d2b878', dots: ['#ff9ec0', '#ffffff'], edge: '#6e4e2c', road: '#b0844f', pebble: '#8f6a3c' },
    { id: 'night', name: 'MOONLIT', grass: ['#1f3b3c', '#1b3536'], tuft: '#2d5254', dots: ['#5ce1e6', '#d8ff7a'], edge: '#1d1828', road: '#4f4970', pebble: '#3e395a' },
    { id: 'candy', name: 'CANDY', grass: ['#f0a6c6', '#e99cbe'], tuft: '#ffd1e6', dots: ['#5ce1e6', '#ffd27a'], edge: '#3f2412', road: '#7a4a2a', pebble: '#5e3820' },
    { id: 'crystal', name: 'CRYSTAL', grass: ['#3d2f5c', '#382b55'], tuft: '#4f3f74', dots: ['#a78bfa', '#5ce1e6'], edge: '#1e1633', road: '#6b5f88', pebble: '#564b72' },
    { id: 'grave', name: 'SPOOKY', grass: ['#3a4838', '#354233'], tuft: '#4d5e48', dots: ['#c7cbe0', '#8a7aa8'], edge: '#2c2620', road: '#6b6458', pebble: '#57514a' },
  ];
  const PLACES = ['PASS', 'VALLEY', 'HILLS', 'WOODS', 'RIDGE', 'FIELDS', 'CANYON', 'TRAIL'];
  let TURNS, PTS, SEG, LEN, ROAD, TREES, CASTLE, THEME, MAPNAME, MAPDAY, PATHK;
  let WSEED = 1, WTYPE = []; // The special waves are the same for everyone on the same day, like the map.
  const cellLen = (turns) => turns.slice(1).reduce((n, [c, r], i) => n + Math.abs(c - turns[i][0]) + Math.abs(r - turns[i][1]), 0);
  // A path laid out like a board game: it comes in at the top, then runs back and forth across the map on its way
  // down to the castle at the bottom. Between two runs there is always at least one row of grass for towers.
  // Some days it also makes a small loop around one square, and the monsters walk all the way round it.
  function makePath(rnd) {
    const R = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    for (let tries = 0; tries < 800; tries++) {
      const rows = [R(1, 2)];
      while (rows[rows.length - 1] + 2 <= 10) rows.push(rows[rows.length - 1] + R(2, 4));
      if (rows[rows.length - 1] > 10) rows.pop();
      const end = R(11, 12);
      if (end - rows[rows.length - 1] < 2) rows.pop();
      rows.push(end);
      if (rows.length < 4) continue;
      let x = R(1, 10), looped = false, ok = true;
      const turns = [[x, -1], [x, rows[0]]];
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i], last = i === rows.length - 1;
        let t = 11;
        if (last) { if (x > 9) { ok = false; break; } }
        else {
          const opts = [];
          for (let c = 0; c <= 11; c++) if (Math.abs(c - x) >= 3 && !(i === rows.length - 2 && c > 9)) opts.push(c, Math.abs(c - x) >= 6 ? c : null); // Long runs come up more often.
          const pick = opts.filter((c) => c !== null);
          t = pick[Math.floor(rnd() * pick.length)];
        }
        const dir = Math.sign(t - x), before = i ? rows[i - 1] : -9;
        if (!last && !looped && rnd() < 0.45 && r - 2 >= 0 && r - before >= 4 && t + 2 * dir >= 0 && t + 2 * dir <= 11) {
          turns.push([t + 2 * dir, r], [t + 2 * dir, r - 2], [t, r - 2]); looped = true; // Past the corner, up, back, then down through the run.
        } else turns.push([t, r]);
        if (!last) turns.push([t, rows[i + 1]]);
        x = t;
      }
      if (!ok) continue;
      const len = cellLen(turns);
      if (len >= 40 && len <= 62) return turns;
    }
    return CLASSIC;
  }
  function useMap(day) {
    if (day === MAPDAY) return;
    MAPDAY = day;
    let seed = 2166136261;
    for (const ch of 'tower' + day) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619) >>> 0;
    WSEED = seed; WTYPE = [];
    const rnd = seeded(seed);
    TURNS = makePath(rnd);
    const [yy, mm, dd] = day.split('-').map(Number), dayNo = Math.floor(Date.UTC(yy, mm - 1, dd) / 86400000);
    THEME = THEMES[((dayNo % THEMES.length) + THEMES.length) % THEMES.length];
    MAPNAME = THEME.name + ' ' + PLACES[Math.floor(rnd() * PLACES.length)];
    PTS = TURNS.map(([c, r]) => ({ x: c * CELL + CELL / 2, y: r * CELL + CELL / 2 }));
    SEG = []; LEN = 0; // Each straight piece of path with its length and the distance along the path where it starts.
    for (let i = 1; i < PTS.length; i++) {
      const a = PTS[i - 1], b = PTS[i], len = Math.hypot(b.x - a.x, b.y - a.y);
      SEG.push({ a, b, len, at: LEN }); LEN += len;
    }
    ROAD = new Set(); // Cells on the path (nothing can be built there).
    for (let i = 1; i < TURNS.length; i++) {
      const [c0, r0] = TURNS[i - 1], [c1, r1] = TURNS[i];
      for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++) for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) ROAD.add(c + ',' + r);
    }
    CASTLE = { c: 11, r: TURNS[TURNS.length - 1][1] };
    // Trees (or cacti, rocks...) that nothing can be built on: only a few, a pair side by side and three alone.
    TREES = new Set();
    const free = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS && !ROAD.has(c + ',' + r) && !TREES.has(c + ',' + r)
      && !(c >= CASTLE.c - 1 && Math.abs(r - CASTLE.r) <= 1) && !(Math.abs(c - TURNS[0][0]) <= 1 && r <= 1);
    for (let k = 0, done = 0; k < 60 && !done; k++) { // A pair.
      const c = Math.floor(rnd() * (COLS - 1)), r = Math.floor(rnd() * ROWS);
      if (free(c, r) && free(c + 1, r)) { TREES.add(c + ',' + r); TREES.add(c + 1 + ',' + r); done = 1; }
    }
    for (let k = 0, n = 0; k < 100 && n < 3; k++) { const c = Math.floor(rnd() * COLS), r = Math.floor(rnd() * ROWS); if (free(c, r)) { TREES.add(c + ',' + r); n++; } }
    // A longer path gives the towers more time to shoot, so the monsters get a little more health to make up for it.
    PATHK = clamp(cellLen(TURNS) / 36, 1, 1.6);
  }
  function along(d) { // The point that is d pixels along the path.
    d = clamp(d, 0, LEN);
    let s = SEG[0];
    for (const g of SEG) { if (d >= g.at) s = g; else break; }
    const t = s.len ? (d - s.at) / s.len : 0;
    return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t, dx: Math.sign(s.b.x - s.a.x), dy: Math.sign(s.b.y - s.a.y) };
  }
  useMap(today());

  /* ---------- Towers ---------- */
  const TOWERS = [
    { id: 'arrow', name: 'ARROW', cost: 50, range: 100, rate: 0.5, dmg: 10, color: '#b8e65c', key: 'Digit1' },
    { id: 'cannon', name: 'CANNON', cost: 80, range: 92, rate: 1.4, dmg: 26, splash: 38, color: '#ffb347', key: 'Digit2' },
    { id: 'ice', name: 'ICE', cost: 60, range: 86, rate: 0.9, dmg: 4, color: '#5ce1e6', key: 'Digit3' },
    { id: 'zap', name: 'ZAP', cost: 150, range: 110, rate: 1.2, dmg: 22, color: '#a78bfa', key: 'Digit4' },
  ];
  // A tower grows through 3 tiers with 10 levels each. Tier 1 is the tower as built. Enhancing turns it into one of two
  // tier 2 towers, which fight in a new way, and enhancing again into that tower's tier 3 form. A tower can be enhanced
  // at any level: it keeps the levels it had in the tier it leaves (t.past), and starts the new tier at level 1.
  // Enhancing is the big buy: the first one of a game costs 7000 coins, and each one after that costs 15% more than the last.
  // In Grind a tier 3 tower has no top level.
  const LEVELS = 10, TIERS = 3, ENHANCE = 7000, INFLATION = 1.15;
  let bought = 0; // Enhancements bought this game.
  const enhCost = () => Math.round(ENHANCE * INFLATION ** bought / 10) * 10;
  const POWER = [1.5, 1.5]; // What an enhancement adds to the damage at tier 2 and again at tier 3, on top of what each tower's new form does.
  const BRANCHES = [
    [{ id: 'sniper', name: 'SNIPER', about: 'HUGE RANGE, BIG HITS, IGNORES ARMOR', top: 'DEADEYE' }, { id: 'volley', name: 'VOLLEY', about: 'SHOOTS 3 MONSTERS AT ONCE', top: 'ARROW STORM' }],
    [{ id: 'mortar', name: 'MORTAR', about: 'SHOOTS FAR, BIGGER BLAST', top: 'SIEGE GUN' }, { id: 'fire', name: 'FIRE BOMB', about: 'SETS MONSTERS ON FIRE', top: 'INFERNO' }],
    [{ id: 'blizzard', name: 'BLIZZARD', about: 'SLOWS EVERY MONSTER IN RANGE', top: 'ICE AGE' }, { id: 'freeze', name: 'DEEP FREEZE', about: 'ALMOST STOPS ONE MONSTER', top: 'ABSOLUTE ZERO' }],
    [{ id: 'storm', name: 'STORM', about: 'LIGHTNING JUMPS TO 9 MONSTERS', top: 'TEMPEST' }, { id: 'overload', name: 'OVERLOAD', about: 'ONE HUGE BOLT, GREAT ON BOSSES', top: 'MEGA BOLT' }],
  ];
  const branchOf = (t) => (t.br ? BRANCHES[t.type].find((b) => b.id === t.br) : null);
  const tierOf = (t) => t.tier || 1;
  const nameOf = (t) => { const b = branchOf(t); return !b ? TOWERS[t.type].name : tierOf(t) > 2 ? b.top : b.name; };
  // How far a tower got through a tier's 10 levels, from 0 (level 1) to 2 (level 10).
  const grown = (t, tier) => (tierOf(t) < tier ? 0 : 2 * (Math.min(tierOf(t) > tier ? t.past[tier - 1] : t.lv, LEVELS) - 1) / (LEVELS - 1));
  const stat = (t) => { // A tower's numbers at its tier and level.
    const k = TOWERS[t.type], a = grown(t, 1), b = grown(t, 2), c = grown(t, 3), top = tierOf(t) > 2;
    const s = {
      range: k.range * (1 + 0.12 * a), rate: k.rate * (1 - 0.12 * a), dmg: k.dmg * (1 + 1.2 * a),
      splash: (k.splash || 0) + 6 * a, slow: 0.35 + 0.1 * a, chain: 3 + Math.round(a), jump: 75, shots: 1, pierce: false, burn: 0, area: false,
    };
    switch (t.br) { // Tier 2: each tower fights in its own way.
      case 'sniper': s.range *= 1.9; s.rate *= 1.5; s.dmg *= 3.6; s.pierce = true; break;
      case 'volley': s.shots = 3; s.rate *= 0.65; s.dmg *= 1.6; break;
      case 'mortar': s.range *= 1.8; s.splash *= 1.7; s.dmg *= 2; break;
      case 'fire': s.dmg *= 1.6; break;
      case 'blizzard': s.area = true; s.slow = 0.6; s.dmg *= 2; s.rate *= 0.9; break;
      case 'freeze': s.slow = 0.85; s.dmg *= 3.2; s.rate *= 0.7; break;
      case 'storm': s.chain = 9; s.jump = 110; s.dmg *= 1.7; break;
      case 'overload': s.chain = 1; s.dmg *= 6; s.rate *= 0.6; s.pierce = true; break;
    }
    if (t.br) s.dmg *= POWER[0];
    if (b > 0) { // Tier 2 levels.
      s.dmg *= 1 + 0.45 * b; s.range *= 1 + 0.06 * b; s.rate *= 1 - 0.08 * b; s.splash += 8 * b; s.slow = Math.min(0.9, s.slow + 0.04 * b);
      if (t.br === 'volley') s.shots += Math.round(b);
      if (t.br === 'storm') s.chain += Math.round(2 * b);
    }
    let burn = 0.8; // Fire: burn damage each second (for 3 seconds), as a share of the hit.
    if (top) { // Tier 3: the same tower, a lot stronger, and its levels add more again.
      s.dmg *= POWER[1];
      switch (t.br) {
        case 'sniper': s.dmg *= 1.7; break;
        case 'volley': s.shots += 2; s.dmg *= 1.3; break;
        case 'mortar': s.splash *= 1.3; s.dmg *= 1.5; break;
        case 'fire': s.dmg *= 1.4; burn = 1.2; break;
        case 'blizzard': s.slow = Math.min(0.9, s.slow + 0.08); s.dmg *= 1.7; break;
        case 'freeze': s.slow = 0.9; s.dmg *= 1.7; break;
        case 'storm': s.chain += 4; s.dmg *= 1.4; break;
        case 'overload': s.dmg *= 1.8; break;
      }
      s.dmg *= 1 + 0.4 * c; s.range *= 1 + 0.03 * c; s.rate *= 1 - 0.05 * c;
      if (t.lv > LEVELS) s.dmg *= GRIND.lvDmg ** (t.lv - LEVELS); // Grind: every level after 10.
    }
    if (t.br === 'fire') s.burn = s.dmg * burn;
    return s;
  };
  // What the next level costs, or null at the top level. A whole tier 1 costs 2.25x the tower's price in levels,
  // tier 2 3.75x and tier 3 12x. In Grind each level after tier 3's 10th costs 1.25x the last.
  const nextCost = (t) => {
    const k = TOWERS[t.type].cost, tier = tierOf(t), L = t.lv;
    if (L >= LEVELS && !(grind && tier >= TIERS)) return null;
    if (tier === 1) return Math.max(1, Math.round(k * 0.05 * L));
    if (tier === 2) return Math.round(k * (0.25 + L / 30));
    if (L < LEVELS) return Math.round(k * (0.8 + 0.107 * L));
    return Math.round(k * GRIND.lvBase * GRIND.lvCost ** (L - LEVELS + 1));
  };
  const sellValue = (t) => Math.floor(t.spent * 0.7);
  // Big amounts (Grind gets into millions of coins) are written short: 250K, 1.5M, 12M.
  const num = (v) => (v >= 1e7 ? Math.floor(v / 1e6) + 'M' : v >= 1e6 ? (Math.floor(v / 1e5) / 10) + 'M' : v >= 1e5 ? Math.floor(v / 1e3) + 'K' : String(Math.floor(v)));

  /* ---------- Monsters ---------- */
  const isBoss = (w) => w > 0 && w % 10 === 0; // Every 10th wave is a boss level.
  const KINDS = {
    slime: { hp: 28, speed: 42, reward: 4, r: 11, armor: 0, leak: 1 },
    bat: { hp: 16, speed: 85, reward: 4, r: 10, armor: 0, leak: 1 },
    knight: { hp: 80, speed: 30, reward: 9, r: 12, armor: 3, leak: 1 },
    boss: { hp: 700, speed: 24, reward: 80, r: 20, armor: 5, leak: 5 },
    ghost: { hp: 30, speed: 48, reward: 6, r: 11, armor: 0, leak: 1 }, // Only in ghost waves.
    shaman: { hp: 55, speed: 34, reward: 12, r: 12, armor: 0, leak: 1 }, // Heals the monsters around it. Only in shaman waves.
  };
  // Weak spots: how hard each kind of tower hits each monster (1 where not listed). Knights also have armour, which
  // takes a little off every hit, so many small hits do badly against them. The wave tips tell the player all this,
  // so building the right towers for what is coming is a skill.
  const VS = {
    slime: { zap: 1.5 },
    bat: { arrow: 1.5, cannon: 0.5 },
    knight: { cannon: 1.5 },
    ghost: { arrow: 0.3, cannon: 0.3, ice: 1.5, zap: 1.5 },
    shaman: { arrow: 1.5 },
  };
  const HEAL = { every: 1, part: 0.08, r: 75 }; // A shaman gives monsters near it 8% of their health back each second.
  const DEAD = { slime: '#b8e65c', bat: '#ff6b9a', knight: '#c7cbe0', boss: '#a78bfa', ghost: '#e8f4ff', shaman: '#7dff9a' };
  // Special waves: two waves in every five are all one thing. The next one is shown while you build.
  const SPECIAL = {
    bats: { from: 4, name: 'BAT RUSH', tip: 'ARROWS BEAT BATS. CANNONS MISS' },
    swarm: { from: 4, name: 'SLIME SWARM', tip: 'ZAP AND BLASTS BEAT A SWARM' },
    knights: { from: 7, name: 'KNIGHT MARCH', tip: 'CANNONS CRACK THEIR ARMOUR' },
    healers: { from: 9, name: 'SHAMANS', tip: 'THEY HEAL THE REST. HIT THEM FIRST' },
    ghosts: { from: 12, name: 'GHOSTS', tip: 'USE ICE AND ZAP ON GHOSTS' },
  };
  function waveType(w) {
    if (w < 1) return null;
    if (WTYPE[w] !== undefined) return WTYPE[w];
    let type = null;
    if (isBoss(w)) type = 'boss';
    else if (w >= 4 && (w % 5 === 2 || w % 5 === 4)) {
      let last = null; // Not the same special twice in a row.
      for (let v = w - 1; v > 0 && !last; v--) { const k = waveType(v); if (k && k !== 'boss') last = k; }
      const can = Object.keys(SPECIAL).filter((k) => SPECIAL[k].from <= w && k !== last);
      type = can[Math.floor(seeded(WSEED + w * 7919)() * can.length) % can.length];
    }
    return (WTYPE[w] = type);
  }
  // Powers: the player fires these by hand, so aim and timing matter. They cost nothing but need time to recharge.
  // The meteor's damage grows with the monsters, so it clears small monsters on any wave but only dents a boss.
  const POWERS = [
    { id: 'meteor', name: 'METEOR', key: 'KeyM', cd: 25, r: 70, dmg: 60, color: '#ff8a3d' },
    { id: 'freeze', name: 'FREEZE', key: 'KeyF', cd: 35, r: 95, secs: 3.5, color: '#5ce1e6' },
  ];
  // Monsters get tougher every wave. After wave 25 they get tougher much faster, so even a map full of enhanced
  // towers falls in the end (around wave 40 to 50) and a game doesn't go on for hours.
  const hpMul = (w) => 1 + (w - 1) * 0.22 + (w - 1) * (w - 1) * 0.01 + Math.max(0, w - 25) ** 3 * 0.0015;
  const coinMul = (w) => 1 + (w - 1) * 0.08;
  // Grind: tougher than Normal from the start (about a third more health), with no sudden jump later, but they keep
  // growing a little faster than a player's coins, so in the end even the best defense falls (thousands of waves in).
  const hpGrind = (w) => GRIND.hp * (1 + (w - 1) * 0.22 + GRIND.hpQ * (w - 1) ** GRIND.hpE);

  // The list of monsters for a wave, with the wait before each one.
  function waveList(w) {
    const kind = waveType(w);
    if (kind && kind !== 'boss') return specialList(w, kind);
    const list = [], gap = Math.max(0.35, 0.9 - w * 0.015);
    const n = Math.min(5 + Math.floor(w * 1.6), grind ? GRIND.maxFoes : 1e9);
    if (w % 10 === 0) {
      for (let i = 0; i < Math.min(w / 10, grind ? GRIND.maxBoss : 1e9); i++) list.push({ kind: 'boss', wait: 2 });
      for (let i = 0; i < Math.floor(n / 2); i++) list.push({ kind: Math.random() < 0.5 ? 'slime' : 'bat', wait: gap });
      return list;
    }
    for (let i = 0; i < n; i++) {
      let kind = 'slime';
      if (w === 3) kind = 'bat';
      else if (w === 5) kind = i % 2 ? 'knight' : 'slime';
      else {
        const r = Math.random();
        if (w >= 5 && r < 0.18 + Math.min(w, 40) * 0.006) kind = 'knight';
        else if (w >= 3 && r < 0.5) kind = 'bat';
      }
      list.push({ kind, wait: kind === 'bat' ? gap * 0.6 : gap });
    }
    return list;
  }
  function specialList(w, type) {
    const list = [], gap = Math.max(0.35, 0.9 - w * 0.015);
    const n = Math.min(5 + Math.floor(w * 1.6), grind ? GRIND.maxFoes : 1e9);
    const add = (kind, wait, hpK) => list.push({ kind, wait, hpK });
    if (type === 'bats') for (let i = 0; i < Math.ceil(n * 1.2); i++) add('bat', gap * 0.5);
    else if (type === 'swarm') for (let i = 0; i < n * 2; i++) add('slime', gap * 0.35, 0.6); // Twice as many, each a bit weaker.
    else if (type === 'knights') for (let i = 0; i < Math.ceil(n * 0.55); i++) add('knight', gap * 1.3);
    else if (type === 'ghosts') for (let i = 0; i < Math.ceil(n * 0.8); i++) add('ghost', gap);
    else for (let i = 0; i < n; i++) { // Shamans: one in every five, walking in the middle of the others.
      if (i % 5 === 2) add('shaman', gap);
      else add(w >= 5 && i % 5 === 4 ? 'knight' : i % 2 ? 'bat' : 'slime', gap);
    }
    return list;
  }
  const BANNERS = { 1: 'HERE THEY COME!', 3: 'BATS! THEY ARE FAST', 5: 'KNIGHTS! THEY ARE TOUGH' };

  /* ---------- Buttons under the map ---------- */
  const HUD_Y = MAP_H + 4, BTN_Y = MAP_H + 34, BTN_H = 60, ROW_Y = MAP_H + 102;
  const towerBtn = (i) => ({ x: 6 + i * 63, y: BTN_Y, w: 59, h: BTN_H });
  const powBtn = (i) => ({ x: 258 + i * 54, y: BTN_Y, w: 50, h: BTN_H }); // METEOR and FREEZE, between the towers and GO.
  const GO_BTN = { x: 366, y: BTN_Y, w: 108, h: BTN_H };
  // With a tower picked: UPGRADE (a level), ENHANCE (the next tier) and SELL, to the right of its name.
  const UP_BTN = { x: 142, y: ROW_Y, w: 108, h: 32 }, ENH_BTN = { x: 254, y: ROW_Y, w: 122, h: 32 }, SELL_BTN = { x: 380, y: ROW_Y, w: 94, h: 32 };
  const QUIT_BTN = { x: 338, y: ROW_Y, w: 136, h: 32 }; // Where SELL goes, so it shows only when no tower is picked.
  const AUTO_BTN = { x: 196, y: ROW_Y, w: 136, h: 32 }; // Where UPGRADE goes.
  let autoOn = false; // Auto mode: every wave starts by itself. Kept for the next game too (Play again).
  const BR_BTN = [{ x: 6, y: ROW_Y, w: 160, h: 32 }, { x: 172, y: ROW_Y, w: 160, h: 32 }], BACK_BTN = { x: 338, y: ROW_Y, w: 136, h: 32 };
  // The two mode cards on the menu before a game.
  const MODE_BTN = [{ x: 30, y: 150, w: 420, h: 145, m: 'normal' }, { x: 30, y: 312, w: 420, h: 190, m: 'grind' }];
  const inside = (p, b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

  const tower = {
    W: COLS * CELL, H: MAP_H + 140, color: 'var(--amber)', title: 'Tower Defense', label: 'Score',
    quietScore: true, // Every monster gives points, so they get their own pop instead of a beep each.
    mode: null, // 'normal' or 'grind', picked on the menu. Kept for Play again; the menu comes back when the game is closed.
    // Normal has the leaderboard. Grind has none: its best score and wave are kept on this device.
    get boardId() { return this.mode === 'grind' ? 'towergrind' : 'tower'; },
    get noBoard() { return this.mode === 'grind'; },
    hint: '<kbd>1</kbd>-<kbd>4</kbd> pick a tower, click the grass to build, click a tower to upgrade or sell. <kbd>Space</kbd> next wave, <kbd>A</kbd> auto mode, <kbd>M</kbd> meteor, <kbd>F</kbd> freeze (then click the road). On a phone: tap. <kbd>P</kbd> to pause',
    reset() {
      useMap(today()); // A new day while the page stayed open: the next game gets the new map.
      // A friend's challenge link goes straight into Normal, the mode with the leaderboard.
      if (!this.mode && !this.linked) {
        this.linked = true;
        const q = new URLSearchParams(location.search);
        if (q.get('play') === 'tower' && q.has('beat')) this.mode = 'normal';
      }
      grind = this.mode === 'grind';
      bought = 0;
      this.t = 0; this.score = 0; this.coins = grind ? GRIND.coins : 120; this.lives = LIVES; this.wave = 0; this.ended = false;
      this.towers = []; this.foes = []; this.shots = []; this.bolts = []; this.bits = []; this.pops = [];
      this.pick = 0; this.sel = null; this.choosing = false; this.hover = null; this.spd = 1; this.hurt = 0;
      this.state = this.mode ? 'build' : 'menu'; this.timer = 20; this.queue = []; this.spawnIn = 0; this.quitT = 0; this.buildT = 0;
      this.pow = POWERS.map(() => ({ cd: 0 })); this.aim = null; this.aimAt = null; this.waveT = 0;
      this.bossT = 0; this.bossT0 = 1; this.bossAll = 0; this.bossN = 0; this.bossHp = 0;
      this.banner = (grind ? 'GRIND MODE: ' : "TODAY'S MAP: ") + MAPNAME; this.bannerT = this.mode ? 4 : 0; this.bannerX = { x: 0 };
      this.last = store.get('tower-mode') === 2 ? 'grind' : 'normal'; // The mode picked last time is lit up on the menu.
      setScore(0); Arcade.best(this.boardId);
    },
    stop() { this.mode = null; grind = false; },
    begin(mode) {
      this.mode = mode; store.set('tower-mode', mode === 'grind' ? 2 : 1);
      sfx.tone(mode === 'grind' ? 330 : 660, 0.08, 'square', 0.04, mode === 'grind' ? 165 : 990);
      this.reset();
    },

    /* ---------- Input ---------- */
    key(e, down) {
      if (!down) return;
      if (this.state === 'menu') {
        if (e.code === 'Digit1' || e.code === 'Numpad1') this.begin('normal');
        else if (e.code === 'Digit2' || e.code === 'Numpad2') this.begin('grind');
        else if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) this.begin(this.last);
        return;
      }
      const i = TOWERS.findIndex((k) => k.key === e.code || 'Numpad' + k.key.slice(5) === e.code);
      if (this.choosing && (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Numpad1' || e.code === 'Numpad2')) return this.enhance(e.code.endsWith('1') ? 0 : 1);
      if (i >= 0) { this.pick = i; this.sel = null; this.choosing = false; return; }
      if (e.code === 'Space' && !e.repeat) this.goButton();
      if (e.code === 'KeyA' && !e.repeat) this.toggleAuto();
      const pw = POWERS.findIndex((k) => k.key === e.code);
      if (pw >= 0 && !e.repeat) return this.powerButton(pw);
      if (e.code === 'KeyU' && this.sel) this.upgrade();
      if (e.code === 'KeyE' && this.sel && !e.repeat) this.enhanceButton();
      if ((e.code === 'KeyX' || e.code === 'Delete' || e.code === 'Backspace') && this.sel) this.sell();
    },
    point(p) { this.hover = p; if (this.aim !== null) this.aimAt = p; },
    // On a phone the circle of a power shows only once the finger is down, so sliding it to the right spot and letting go drops
    // the power there too, not only a tap. (cancel: the game was paused, or the phone took the finger away.)
    press(down) {
      if (down) { this.aiming = this.aim !== null; return; }
      if (this.aiming && this.aim !== null && this.aimAt && this.aimAt.y >= 0 && this.aimAt.y < MAP_H) this.usePower(this.aim, this.aimAt);
      this.aiming = false;
    },
    cancel() { this.aiming = false; },
    esc() { if (!this.choosing) return false; this.choosing = false; return true; }, // Esc in the ENHANCE choice only goes back.
    // Some buttons put other buttons in the same place (ENHANCE: the choice, BACK: SELL, a mode card: the map). The second tap of
    // a quick double tap was meant for the first button, so for a moment after such a change a tap in that same place doesn't count.
    swap() { this.swapAt = performance.now(); this.swapP = this.hover && { x: this.hover.x, y: this.hover.y }; },
    tap() {
      const p = this.hover, s = this.swapP;
      if (!p || (s && performance.now() - this.swapAt < 400 && Math.hypot(p.x - s.x, p.y - s.y) < 40)) return;
      if (this.state === 'menu') { const b = MODE_BTN.find((m) => inside(p, m)); if (b) { this.begin(b.m); this.swap(); } return; }
      if (p.y < MAP_H) return this.aim !== null ? this.usePower(this.aim, p) : this.tapMap(p);
      for (let i = 0; i < POWERS.length; i++) if (inside(p, powBtn(i))) return this.powerButton(i);
      this.aim = null; // Any other button puts the power away.
      for (let i = 0; i < TOWERS.length; i++) if (inside(p, towerBtn(i))) { this.pick = i; this.sel = null; this.choosing = false; sfx.tone(660, 0.05, 'square', 0.03); return; }
      if (inside(p, GO_BTN)) return this.goButton();
      if (this.sel && this.choosing) {
        for (let i = 0; i < 2; i++) if (inside(p, BR_BTN[i])) return this.enhance(i);
        if (inside(p, BACK_BTN)) { this.choosing = false; this.swap(); return; }
        return;
      }
      if (this.sel && inside(p, UP_BTN)) return this.upgrade();
      if (this.sel && inside(p, ENH_BTN)) return this.enhanceButton();
      if (this.sel && inside(p, SELL_BTN)) { this.swap(); return this.sell(); }
      if (!this.sel && inside(p, QUIT_BTN)) return this.quit();
      if (!this.sel && inside(p, AUTO_BTN)) return this.toggleAuto();
    },
    // Ends the game now and keeps the score (it goes on the leaderboard), instead of leaving and losing it.
    // The first tap only asks, so a finger that misses GO or a tower button doesn't end a long game.
    toggleAuto() {
      autoOn = !autoOn;
      this.say(autoOn ? 'AUTO ON: WAVES START BY THEMSELVES' : 'AUTO OFF');
      sfx.tone(autoOn ? 880 : 440, 0.06, 'square', 0.03, autoOn ? 1320 : 330);
    },
    quit() {
      if (this.quitT <= 0) { this.quitT = 2.5; this.say('TAP QUIT AGAIN TO END'); sfx.tone(300, 0.06, 'square', 0.03); return; }
      this.quitT = 0;
      this.finish('You stopped on wave ' + Math.max(1, this.wave) + '.');
    },
    // The end of a game. Normal: the score is saved and goes on the leaderboard.
    // Grind: no leaderboard, so its best score and best wave are only kept on this device.
    finish(why) {
      this.ended = true;
      if (!grind) return over(this.score, why + ' Score ' + this.score + '.');
      const w = Math.max(1, this.wave), best = store.get('towergrind'), bestW = store.get('towergrindwave') || 0;
      if (this.score > 0 && (best === null || this.score > best)) store.set('towergrind', this.score);
      if (w > bestW) store.set('towergrindwave', w);
      Arcade.best('towergrind');
      over(null, why + ' Score ' + this.score + '. ' + (w > bestW && bestW ? 'A new Grind best!' : 'Your best in Grind: wave ' + Math.max(w, bestW) + '.'));
    },
    // Leaving in the middle of a game (BACK or Esc): it counts, like QUIT NOW.
    finishNow() { if (!this.ended && this.state !== 'menu' && this.score > 0) this.finish('You left on wave ' + Math.max(1, this.wave) + '.'); },
    /* ---------- Powers ---------- */
    // The button only gets the power ready. The next tap on the map drops it there.
    powerButton(i) {
      const k = POWERS[i];
      if (this.aim === i) { this.aim = null; return; }
      if (this.pow[i].cd > 0) { this.say(k.name + ' IS READY IN ' + Math.ceil(this.pow[i].cd)); sfx.tone(140, 0.08, 'square', 0.03); return; }
      if (this.state !== 'wave') { this.say('SAVE IT FOR THE MONSTERS'); return; }
      this.aim = i; this.aimAt = null; this.sel = null; this.choosing = false;
      this.say('TAP THE ROAD TO ' + (i ? 'FREEZE' : 'DROP IT'));
      sfx.tone(i ? 1500 : 500, 0.07, 'square', 0.03, i ? 900 : 800);
    },
    usePower(i, p) {
      const k = POWERS[i];
      this.aim = null; this.aimAt = null;
      if (this.pow[i].cd > 0) return;
      this.pow[i].cd = k.cd; this.bannerT = 0;
      if (k.id === 'meteor') {
        this.shots.push({ kind: 'meteor', x: p.x + 90, y: p.y - 260, sx: p.x + 90, sy: p.y - 260, tx: p.x, ty: p.y, t: 0, dur: 0.4 });
        sfx.tone(900, 0.4, 'sawtooth', 0.04, 120);
        return;
      }
      let n = 0;
      for (const e of this.foes) if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= k.r + e.r) { e.frz = k.secs; n++; }
      this.bits.push({ x: p.x, y: p.y, ring: k.r, life: 0.5, max: 0.5, color: '#bff6ff' });
      this.puff(p.x, p.y, '#bff6ff', 24);
      this.float(p.x, p.y - 20, n ? 'FROZEN x' + n : 'MISSED', '#bff6ff');
      sfx.tone(1800, 0.3, 'sine', 0.05, 500);
    },
    meteorHit(s) {
      const k = POWERS[0], dmg = k.dmg * (grind ? hpGrind : hpMul)(Math.max(1, this.wave)) * PATHK;
      let n = 0;
      for (const e of this.foes) if (e.hp > 0 && Math.hypot(e.x - s.tx, e.y - s.ty) <= k.r + e.r) { this.damage(e, dmg, true); if (e.hp <= 0) n++; }
      this.puff(s.tx, s.ty, '#ffb347', 30); this.puff(s.tx, s.ty, '#ff5470', 14);
      this.bits.push({ x: s.tx, y: s.ty, ring: k.r, life: 0.4, max: 0.4, color: '#ffb347' });
      if (n > 1) this.float(s.tx, s.ty - 24, n + ' IN ONE HIT!', '#ffd27a');
      sfx.tone(70, 0.4, 'triangle', 0.08, 30); if (!calm()) shake(6, 320);
    },
    tapMap(p) {
      const c = Math.floor(p.x / CELL), r = Math.floor(p.y / CELL);
      const there = this.towers.find((t) => t.c === c && t.r === r);
      this.choosing = false;
      if (there) { this.sel = this.sel === there ? null : there; return; }
      if (this.sel) { this.sel = null; return; } // A tap next to a picked tower just lets go of it.
      if (!this.canBuild(c, r)) { sfx.tone(140, 0.08, 'square', 0.03); return; }
      const k = TOWERS[this.pick];
      if (this.coins < k.cost) { this.say('NOT ENOUGH COINS'); sfx.tone(140, 0.08, 'square', 0.03); return; }
      this.coins -= k.cost;
      const t = { type: this.pick, c, r, x: c * CELL + CELL / 2, y: r * CELL + CELL / 2, tier: 1, lv: 1, spent: k.cost, cool: 0, aim: 0, kick: 0, pop: { s: 0 } };
      this.towers.push(t);
      tween(t.pop, { s: 1 }, 380, { ease: 'back' }); // It pops up out of the ground.
      this.puff(c * CELL + CELL / 2, r * CELL + CELL / 2, '#d8c79a', 10);
      sfx.tone(392, 0.08, 'square', 0.04, 784);
    },
    canBuild(c, r) {
      return c >= 0 && c < COLS && r >= 0 && r < ROWS && !ROAD.has(c + ',' + r)
        && !TREES.has(c + ',' + r) && !(c === CASTLE.c && Math.abs(r - CASTLE.r) <= 1) && !this.towers.some((t) => t.c === c && t.r === r);
    },
    goButton() {
      if (this.state === 'build') {
        const bonus = Math.floor(this.timer) * 2;
        if (bonus > 0) { this.coins += bonus; this.float(GO_BTN.x + GO_BTN.w / 2, GO_BTN.y - 4, '+' + bonus, C.amber); }
        this.startWave();
      } else { // The speed button: 1x, 2x, 3x in Normal, and 1x, 2x, 4x, 8x in Grind.
        const list = grind ? [1, 2, 4, 8] : [1, 2, 3];
        this.spd = list[(list.indexOf(this.spd) + 1) % list.length];
        sfx.tone(this.spd > 1 ? 440 * this.spd : 520, 0.06, 'square', 0.03);
      }
    },
    upgrade() { // One more level.
      const t = this.sel; if (!t) return;
      const cost = nextCost(t);
      if (cost === null) { this.say(tierOf(t) < TIERS ? 'TOP LEVEL. ENHANCE IT FOR MORE' : 'THAT TOWER IS MAXED'); return; }
      if (this.coins < cost) { this.say('NOT ENOUGH COINS'); sfx.tone(140, 0.08, 'square', 0.03); return; }
      this.coins -= cost; t.spent += cost; t.lv++;
      t.pop = { s: 1.25 }; tween(t.pop, { s: 1 }, 400, { ease: 'elastic' });
      this.puff(t.x, t.y, TOWERS[t.type].color, 8);
      sfx.tone(523 + Math.min(t.lv, 12) * 40, 0.07, 'square', 0.03, 784 + Math.min(t.lv, 12) * 40);
    },
    // ENHANCE: tier 1 first asks which of its two tier 2 towers, tier 2 goes straight on to its tier 3 form.
    enhanceButton() {
      const t = this.sel; if (!t) return;
      if (tierOf(t) >= TIERS) { this.say('THAT IS THE TOP TIER'); return; }
      if (this.coins < enhCost()) { this.say('ENHANCING COSTS ' + num(enhCost()) + ' COINS'); sfx.tone(140, 0.08, 'square', 0.03); return; }
      if (tierOf(t) === 1) { this.choosing = true; this.swap(); sfx.tone(660, 0.05, 'square', 0.03); return; }
      this.grow(t, branchOf(t).top);
    },
    enhance(i) { // Tier 1 into one of its two tier 2 towers.
      const t = this.sel; if (!t || t.br) return;
      if (this.coins < enhCost()) { this.say('NOT ENOUGH COINS'); sfx.tone(140, 0.08, 'square', 0.03); return; }
      t.br = BRANCHES[t.type][i].id; this.choosing = false;
      this.grow(t, BRANCHES[t.type][i].name);
    },
    grow(t, name) { // Pays for the enhancement and goes up a tier: level 1 of the new tower. The next one costs more.
      const cost = enhCost(); this.swap();
      this.coins -= cost; t.spent += cost; bought++;
      t.past = (t.past || []).concat(t.lv); t.tier = tierOf(t) + 1; t.lv = 1;
      t.pop = { s: 1.6 }; tween(t.pop, { s: 1 }, 600, { ease: 'elastic' });
      this.puff(t.x, t.y, t.tier > 2 ? '#bff6ff' : '#ffd27a', 24); this.puff(t.x, t.y, TOWERS[t.type].color, 14);
      this.say(name + '!');
      [523, 659, 784, 1047].forEach((f, n) => setTimeout(() => sfx.tone(f, 0.08, 'square', 0.035), n * 70));
    },
    sell() {
      const t = this.sel; if (!t) return;
      const v = sellValue(t);
      this.coins += v; this.float(t.x, t.y - 10, '+' + v, C.amber);
      this.towers = this.towers.filter((o) => o !== t); this.sel = null; this.choosing = false;
      this.puff(t.x, t.y, '#8a7a5a', 12);
      sfx.tone(600, 0.1, 'triangle', 0.05, 300);
    },

    /* ---------- Waves ---------- */
    startWave() {
      this.wave++; this.state = 'wave'; this.queue = waveList(this.wave); this.spawnIn = 0.4; this.waveT = 0;
      if (isBoss(this.wave)) {
        // A boss level gets a big red card instead of the small banner, and a health bar for all its bosses together.
        const n = this.queue.filter((q) => q.kind === 'boss').length;
        this.bossHp = Math.round(KINDS.boss.hp * (grind ? hpGrind : hpMul)(this.wave) * PATHK);
        this.bossAll = n * this.bossHp; this.bossN = n; this.bossT = this.bossT0 = this.spd > 2 ? 1.3 : 2.6; this.bannerT = 0; // Shorter when the game runs fast.
        sfx.tone(160, 0.3, 'sawtooth', 0.05, 70); setTimeout(() => sfx.tone(110, 0.45, 'sawtooth', 0.05, 55), 260);
        if (!calm()) shake(5, 500);
        return;
      }
      const sp = SPECIAL[waveType(this.wave)];
      this.say(sp ? sp.name + '!' : BANNERS[this.wave] || 'WAVE ' + this.wave);
      sfx.tone(sp ? 260 : 330, 0.25, 'sawtooth', 0.04, sp ? 520 : 440);
    },
    // Health left in this boss level's bosses: the ones on the road and the ones still to come.
    bossLeft() {
      let hp = 0;
      for (const e of this.foes) if (e.kind === 'boss') hp += Math.max(0, e.hp);
      for (const q of this.queue) if (q.kind === 'boss') hp += this.bossHp;
      return hp;
    },
    endWave() {
      const bonus = 15 + this.wave * 3;
      this.coins += bonus; this.score += this.wave * 10; setScore(this.score);
      this.state = 'build'; this.timer = 12; this.buildT = 0;
      // Grind is long, so every boss wave beaten gives one life back (up to 10).
      if (grind && this.wave % 10 === 0 && this.lives < LIVES) { this.lives++; this.say('BOSS BEATEN  +1 ♥'); sfx.win(); return; }
      this.say(isBoss(this.wave) ? 'BOSS LEVEL BEATEN  +' + num(bonus) : 'WAVE ' + this.wave + ' DONE  +' + num(bonus) + ' COINS');
      sfx.win();
    },
    spawn(kind, hpK) {
      const k = KINDS[kind], hp = Math.max(1, Math.round(k.hp * (grind ? hpGrind : hpMul)(this.wave) * PATHK * (hpK || 1)));
      this.foes.push({ kind, hp, max: hp, speed: k.speed * (1 + Math.min(this.wave, 40) * 0.005), d: 0, r: k.r, armor: k.armor, leak: k.leak,
        reward: Math.round(k.reward * coinMul(this.wave)), slow: 0, slowF: 0, hit: 0, x: PTS[0].x, y: PTS[0].y, dx: 0, dy: 1, wob: Math.random() * 6 });
    },
    chill(e, slow) { e.slowF = e.slow > 0 ? Math.max(e.slowF, slow) : slow; e.slow = 1.6; this.puff(e.x, e.y, '#bff6ff', 4); },
    // Boss level extras: a warning strip while you build, a big card when it starts, and the bosses' health bar.
    drawBoss(ctx) {
      const red = '#ff5470';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (this.state === 'build' && isBoss(this.wave + 1) && !this.choosing) {
        const a = calm() ? 1 : 0.75 + 0.25 * Math.sin(this.t * 5);
        ctx.fillStyle = 'rgba(60,8,20,.86)'; ctx.fillRect(110, 6, 260, 24);
        ctx.strokeStyle = red; ctx.lineWidth = 2; ctx.strokeRect(111, 7, 258, 22);
        ctx.globalAlpha = a; ctx.font = font(10); ctx.fillStyle = red; ctx.fillText('⚠ BOSS LEVEL NEXT ⚠', this.W / 2, 19); ctx.globalAlpha = 1;
      }
      // A special wave: what is coming and what beats it, while you build and while it runs.
      const spNext = this.state === 'build' ? SPECIAL[waveType(this.wave + 1)] : null, spNow = this.state === 'wave' && this.waveT < 6 ? SPECIAL[waveType(this.wave)] : null; // Gone after 6 seconds, so it doesn't hide the top of the map.
      if ((spNext || spNow) && !this.choosing && !(this.bossT > 0)) {
        const sp = spNext || spNow;
        ctx.font = font(8); const w = Math.max(220, ctx.measureText(sp.tip).width + 24);
        ctx.fillStyle = 'rgba(13,10,21,.86)'; ctx.fillRect(this.W / 2 - w / 2, 6, w, 38);
        ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 2; ctx.strokeRect(this.W / 2 - w / 2 + 1, 7, w - 2, 36);
        ctx.fillStyle = C.ink; ctx.fillText(sp.tip, this.W / 2, 33);
        ctx.font = font(10); ctx.fillStyle = '#ffd27a'; ctx.fillText((spNext ? 'NEXT: ' : '') + sp.name, this.W / 2, 18);
      }
      if (this.state === 'wave' && isBoss(this.wave) && this.bossAll > 0) {
        const left = this.bossLeft(), f = Math.max(0, Math.min(1, left / this.bossAll));
        if (left > 0) {
          ctx.fillStyle = 'rgba(13,10,21,.86)'; ctx.fillRect(70, 6, 340, 24);
          ctx.strokeStyle = red; ctx.lineWidth = 2; ctx.strokeRect(71, 7, 338, 22);
          ctx.font = font(8); ctx.textAlign = 'left'; ctx.fillStyle = '#ffd27a'; ctx.fillText(this.bossN > 1 ? 'BOSSES' : 'BOSS', 80, 19);
          const bx = 144, bw = 256;
          ctx.fillStyle = '#3a1020'; ctx.fillRect(bx, 13, bw, 12);
          ctx.fillStyle = red; ctx.fillRect(bx, 13, Math.round(bw * f), 12);
          ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(bx, 13, Math.round(bw * f), 4);
          ctx.textAlign = 'center';
        }
      }
      if (this.bossT > 0) {
        const k = Math.min(1, this.bossT * 2.5, (this.bossT0 - this.bossT) * 6), cy = MAP_H / 2 - 20;
        ctx.globalAlpha = Math.max(0, k);
        ctx.fillStyle = 'rgba(60,8,20,.9)'; ctx.fillRect(0, cy - 48, this.W, 96);
        ctx.fillStyle = red; ctx.fillRect(0, cy - 48, this.W, 3); ctx.fillRect(0, cy + 45, this.W, 3);
        ctx.font = font(26); ctx.fillStyle = '#1a0810'; ctx.fillText('BOSS LEVEL', this.W / 2 + 3, cy - 9);
        ctx.fillStyle = red; ctx.fillText('BOSS LEVEL', this.W / 2, cy - 12);
        ctx.font = font(10); ctx.fillStyle = '#ffd27a';
        ctx.fillText('WAVE ' + this.wave + '   ' + (this.bossN > 1 ? this.bossN + ' BOSSES' : '1 BOSS') + (this.bossN > 1 ? ' ARE COMING' : ' IS COMING'), this.W / 2, cy + 22);
        ctx.globalAlpha = 1;
      }
    },
    say(text) {
      this.banner = text; this.bannerT = 2.2;
      if (!calm()) { this.bannerX = { x: this.W }; tween(this.bannerX, { x: 0 }, 420, { ease: 'back' }); } // Slides in from the right.
    },
    float(x, y, text, color) { this.pops.push({ x, y, text, color, t: 0 }); },
    puff(x, y, color, n) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = 30 + Math.random() * 90;
        this.bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.3 + Math.random() * 0.3, color });
      }
    },

    /* ---------- Fighting ---------- */
    damage(e, amount, pierce, raw, src) { // raw: burn damage over time (no flash, no smallest hit). src: the kind of tower.
      if (e.hp <= 0) return;
      if (raw) e.hp -= amount;
      else {
        const m = (src && VS[e.kind] && VS[e.kind][src]) || 1;
        e.hp -= Math.max(1, amount * m - (pierce ? 0 : e.armor)); e.hit = 0.08;
        // A hit that does badly says so now and then, so the player learns to build something else.
        if (m < 1 && e.hp > 0 && !(e.said > this.t) && this.pops.length < 6) { e.said = this.t + 1.5; this.float(e.x, e.y - e.r - 8, 'RESIST', '#9aa0bc'); }
      }
      if (e.hp > 0) return;
      this.coins += e.reward; this.score += e.reward; setScore(this.score);
      this.float(e.x, e.y - e.r, '+' + e.reward, C.amber);
      this.puff(e.x, e.y, DEAD[e.kind], e.kind === 'boss' ? 30 : 10);
      sfx.tone(e.kind === 'boss' ? 200 : 520, e.kind === 'boss' ? 0.4 : 0.06, 'square', 0.04, e.kind === 'boss' ? 60 : 900);
      if (e.kind === 'boss') shake(7, 450);
    },
    target(t, s) { // The monster furthest along the path that the tower can reach.
      let best = null;
      for (const e of this.foes) if (e.hp > 0 && Math.hypot(e.x - t.x, e.y - t.y) <= s.range + e.r * 0.5 && (!best || e.d > best.d)) best = e;
      return best;
    },
    fire(t, e, s) {
      const k = TOWERS[t.type];
      t.aim = Math.atan2(e.y - t.y, e.x - t.x); t.kick = 0.12;
      if (k.id === 'arrow') {
        // A volley tower shoots the monsters furthest along, one arrow each.
        const foes = s.shots > 1 ? this.foes.filter((o) => o.hp > 0 && Math.hypot(o.x - t.x, o.y - t.y) <= s.range + o.r * 0.5).sort((a, b) => b.d - a.d).slice(0, s.shots) : [e];
        for (const o of foes) this.shots.push({ kind: 'arrow', src: 'arrow', x: t.x, y: t.y, foe: o, speed: t.br === 'sniper' ? 900 : 440, dmg: s.dmg, pierce: s.pierce, big: t.br === 'sniper' });
        sfx.tone(t.br === 'sniper' ? 700 : 1400, 0.04, 'triangle', 0.02, 900);
      } else if (k.id === 'ice' && s.area) { // Blizzard: every monster in range at once.
        for (const o of this.foes) if (o.hp > 0 && Math.hypot(o.x - t.x, o.y - t.y) <= s.range + o.r * 0.5) { this.damage(o, s.dmg, false, false, 'ice'); this.chill(o, s.slow); }
        this.bits.push({ x: t.x, y: t.y, ring: s.range / 1.2, life: 0.3, max: 0.3, color: '#bff6ff' });
        sfx.tone(1600, 0.12, 'sine', 0.02, 600);
      }
      else if (k.id === 'ice') { this.shots.push({ kind: 'ice', src: 'ice', x: t.x, y: t.y, foe: e, speed: 320, dmg: s.dmg, slow: s.slow }); sfx.tone(1800, 0.05, 'sine', 0.02, 1200); }
      else if (k.id === 'cannon') {
        const tx = e.x, ty = e.y, dist = Math.hypot(tx - t.x, ty - t.y);
        this.shots.push({ kind: 'ball', x: t.x, y: t.y, sx: t.x, sy: t.y, tx, ty, t: 0, dur: Math.max(0.25, dist / 260), dmg: s.dmg, splash: s.splash, burn: s.burn });
        sfx.tone(120, 0.12, 'square', 0.04, 60);
      } else { // Zap: lightning jumps from monster to monster.
        const hit = [e]; let at = e;
        while (hit.length < s.chain) {
          let next = null, nd = s.jump;
          for (const o of this.foes) { const d = Math.hypot(o.x - at.x, o.y - at.y); if (o.hp > 0 && !hit.includes(o) && d < nd) { next = o; nd = d; } }
          if (!next) break;
          hit.push(next); at = next;
        }
        const pts = [{ x: t.x, y: t.y - 12 }].concat(hit.map((o) => ({ x: o.x, y: o.y })));
        this.bolts.push({ pts, life: 0.15 });
        if (t.br === 'overload') this.bolts[this.bolts.length - 1].big = true;
        hit.forEach((o, i) => this.damage(o, s.dmg * Math.pow(t.br === 'storm' ? 0.9 : 0.8, i), s.pierce, false, 'zap'));
        sfx.tone(900, 0.1, 'sawtooth', 0.03, 200);
      }
    },

    update(dt) {
      if (this.state === 'menu') { this.t += dt; return; }
      // Above 2x the game takes 2 steps each frame (4 at 8x), so fast monsters and shots don't jump past things.
      const n = Math.ceil(this.spd / 2);
      for (let i = 0; i < n && !this.ended; i++) this.step(dt * this.spd / n, dt / n);
    },
    step(dt, real) { // dt: game time (faster at 2x and up). real: real seconds.
      this.t += dt;
      if (this.bannerT > 0) this.bannerT -= dt;
      if (this.hurt > 0) this.hurt -= dt;
      if (this.quitT > 0) this.quitT -= real;
      if (this.bossT > 0) this.bossT -= real;
      for (const pw of this.pow) if (pw.cd > 0) pw.cd -= dt;
      this.waveT += dt;
      if (this.aim !== null && this.state !== 'wave') this.aim = null;

      if (this.state === 'build') {
        this.timer -= dt; this.buildT += real;
        if (this.timer <= 0) { this.timer = 0; this.startWave(); }
        // Auto mode: the next wave starts after a short breath, just like pressing GO (with its bonus coins).
        else if (autoOn && this.buildT >= 1.5) this.goButton();
      } else if (this.queue.length) {
        this.spawnIn -= dt;
        if (this.spawnIn <= 0) { const next = this.queue.shift(); this.spawn(next.kind, next.hpK); this.spawnIn = this.queue.length ? this.queue[0].wait : 0; }
      }

      for (const e of this.foes) {
        if (e.hp <= 0) continue;
        if (e.slow > 0) e.slow -= dt;
        if (e.hit > 0) e.hit -= dt;
        if (e.burn > 0) { e.burn -= dt; this.damage(e, e.burnDps * dt, true, true); if (e.hp <= 0) continue; }
        if (e.frz > 0) e.frz -= dt;
        if (e.kind === 'shaman') {
          e.heal = (e.heal || HEAL.every) - dt;
          if (e.heal <= 0) {
            e.heal = HEAL.every; let any = false;
            for (const o of this.foes) if (o !== e && o.hp > 0 && o.hp < o.max && o.kind !== 'shaman' && Math.hypot(o.x - e.x, o.y - e.y) <= HEAL.r) { o.hp = Math.min(o.max, o.hp + o.max * HEAL.part); any = true; }
            if (any) this.bits.push({ x: e.x, y: e.y, ring: HEAL.r, life: 0.4, max: 0.4, color: '#7dff9a' });
          }
        }
        // FREEZE stops a monster dead (a boss only slows to half), whatever the ice towers are doing to it.
        const slow = (e.frz > 0 ? 1 : e.slow > 0 ? e.slowF : 0) * (e.kind === 'boss' ? 0.5 : 1);
        e.d += e.speed * (1 - slow) * dt;
        const p = along(e.d); e.x = p.x; e.y = p.y; e.dx = p.dx; e.dy = p.dy;
        if (e.d >= LEN) {
          e.hp = 0; e.leaked = true;
          this.lives = Math.max(0, this.lives - e.leak); this.hurt = 0.4;
          sfx.hit(); sfx.tone(200, 0.2, 'sawtooth', 0.05, 90); if (this.lives > 0) shake(4, 260);
          if (this.lives <= 0) {
            this.foes = this.foes.filter((o) => o.hp > 0);
            return this.finish('The monsters broke into your castle on wave ' + this.wave + '.');
          }
        }
      }

      for (const t of this.towers) {
        if (t.kick > 0) t.kick -= dt;
        t.cool -= dt;
        if (t.cool > 0) continue;
        const s = stat(t), e = this.target(t, s);
        if (e) { this.fire(t, e, s); t.cool = s.rate; }
      }

      for (const s of this.shots) {
        if (s.kind === 'meteor') {
          s.t += dt; const k = Math.min(1, s.t / s.dur);
          s.x = s.sx + (s.tx - s.sx) * k; s.y = s.sy + (s.ty - s.sy) * k;
          if (k >= 1) { s.done = true; this.meteorHit(s); }
          continue;
        }
        if (s.kind === 'ball') {
          s.t += dt; const k = Math.min(1, s.t / s.dur);
          s.x = s.sx + (s.tx - s.sx) * k; s.y = s.sy + (s.ty - s.sy) * k - Math.sin(k * Math.PI) * 30;
          if (k >= 1) {
            s.done = true;
            for (const e of this.foes) if (e.hp > 0 && Math.hypot(e.x - s.tx, e.y - s.ty) <= s.splash + e.r) {
              this.damage(e, s.dmg, false, false, 'cannon');
              if (s.burn && e.hp > 0) { e.burn = 3; e.burnDps = Math.max(e.burnDps && e.burn > 0 ? e.burnDps : 0, s.burn); }
            }
            this.puff(s.tx, s.ty, '#ffb347', 12); this.bits.push({ x: s.tx, y: s.ty, ring: s.splash, life: 0.25, max: 0.25, color: '#ffd27a' });
            sfx.tone(90, 0.15, 'triangle', 0.06, 40);
          }
          continue;
        }
        const e = s.foe;
        if (e.hp <= 0) { s.done = true; continue; } // Its monster is gone, so the shot just vanishes.
        const dx = e.x - s.x, dy = e.y - s.y, d = Math.hypot(dx, dy), step = s.speed * dt;
        s.a = Math.atan2(dy, dx);
        if (d <= step + e.r * 0.5) {
          s.done = true; this.damage(e, s.dmg, s.pierce, false, s.src);
          if (s.kind === 'ice') this.chill(e, s.slow);
        } else { s.x += dx / d * step; s.y += dy / d * step; }
      }
      this.shots = this.shots.filter((s) => !s.done);

      for (const b of this.bolts) b.life -= dt;
      this.bolts = this.bolts.filter((b) => b.life > 0);
      for (const b of this.bits) { b.life -= dt; if (!b.ring) { b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 0.92; b.vy *= 0.92; } }
      this.bits = this.bits.filter((b) => b.life > 0);
      for (const p of this.pops) p.t += dt;
      this.pops = this.pops.filter((p) => p.t < 0.9);

      this.foes = this.foes.filter((e) => e.hp > 0);
      if (this.state === 'wave' && !this.queue.length && !this.foes.length) this.endWave();
    },

    /* ---------- Drawing ---------- */
    drawMap(g) {
      const T = THEME;
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { g.fillStyle = T.grass[(r + c) % 2]; g.fillRect(c * CELL, r * CELL, CELL, CELL); }
      // Grass tufts, stones and flowers, in the same places all day.
      const rnd = seeded(TURNS.length * 7919 + CASTLE.r * 31 + THEME.id.length);
      const free = (x, y) => { const id = Math.floor(x / CELL) + ',' + Math.floor(y / CELL); return !ROAD.has(id) && !TREES.has(id); };
      for (let i = 0; i < 120; i++) {
        const x = rnd() * this.W, y = rnd() * MAP_H, kind = rnd();
        if (!free(x, y)) continue;
        if (kind < 0.7) {
          g.fillStyle = T.tuft;
          if (T.id === 'snow') { g.fillRect(x, y, 5, 2); g.fillRect(x + 1, y - 1, 3, 1); }
          else if (T.id === 'desert' || T.id === 'beach' || T.id === 'volcano') { g.fillRect(x, y, 3, 2); g.fillStyle = 'rgba(0,0,0,.15)'; g.fillRect(x, y + 2, 3, 1); }
          else if (T.id === 'swamp') { g.fillRect(x, y - 4, 1, 8); g.fillRect(x + 2, y - 2, 1, 6); g.fillStyle = '#6b4a2a'; g.fillRect(x, y - 6, 1, 3); }
          else if (T.id === 'candy') { g.fillStyle = T.dots[(x | 0) % 2]; g.fillRect(x, y, 1, 3); g.fillStyle = '#ffffff'; g.fillRect(x + 3, y + 1, 3, 1); }
          else if (T.id === 'crystal') { g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x + 2, y + 2); g.lineTo(x - 2, y + 2); g.fill(); }
          else { g.fillRect(x, y, 2, 4); g.fillRect(x + 3, y + 1, 2, 3); g.fillRect(x - 2, y + 2, 2, 2); }
        } else { g.fillStyle = T.dots[kind < 0.85 ? 0 : 1]; g.fillRect(x, y, 3, 3); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x, y, 1, 1); }
      }
      // The path: a soft shadow, a stone edge, then the dirt (or the paved road in the desert) with pebbles.
      g.lineCap = 'square'; g.lineJoin = 'miter';
      const road = (w, color, dy) => {
        g.strokeStyle = color; g.lineWidth = w; g.beginPath();
        PTS.forEach((p, i) => (i ? g.lineTo(p.x, p.y + dy) : g.moveTo(p.x, p.y + dy))); g.stroke();
      };
      road(CELL, 'rgba(0,0,0,.22)', 4); road(CELL, T.edge, 0); road(CELL - 8, T.road, 0); road(CELL - 22, 'rgba(255,255,255,.07)', 0);
      for (let i = 0; i < 90; i++) {
        const p = along(rnd() * LEN), x = p.x + (rnd() - 0.5) * 26, y = p.y + (rnd() - 0.5) * 26;
        g.fillStyle = T.pebble; g.fillRect(x, y, 3, 2);
        if (i % 3 === 0) { g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x, y - 1, 2, 1); }
      }
      if (T.id === 'swamp' || T.id === 'volcano') { // Puddles of swamp water, or pools of lava.
        for (let i = 0; i < 7; i++) {
          const x = rnd() * this.W, y = rnd() * MAP_H;
          if (!free(x, y) || !free(x + 14, y) || !free(x - 14, y)) continue;
          g.fillStyle = T.id === 'swamp' ? '#1f3a3a' : '#7a1e0e'; g.beginPath(); g.ellipse(x, y, 13, 6, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = T.id === 'swamp' ? '#2e5552' : '#ff6b3d'; g.beginPath(); g.ellipse(x, y, 10, 4, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = T.id === 'swamp' ? '#6fae55' : '#ffd27a'; g.fillRect(x - 4, y - 1, 4, 2);
        }
      }
      for (const id of TREES) { const [c, r] = id.split(',').map(Number); this.drawTree(g, c * CELL + CELL / 2, r * CELL + CELL / 2); }
      // The cave the monsters come out of: a pile of rocks with a dark hole.
      const cx0 = PTS[0].x;
      g.fillStyle = '#433b55'; g.beginPath(); g.arc(cx0, 2, 30, 0, Math.PI); g.fill();
      g.fillStyle = '#5d5470'; g.beginPath(); g.arc(cx0 - 2, 0, 27, 0, Math.PI); g.fill();
      g.fillStyle = '#766d8c'; g.fillRect(cx0 - 26, 12, 6, 5); g.fillRect(cx0 + 18, 16, 7, 4); g.fillRect(cx0 - 14, 22, 5, 4);
      if (T.id === 'snow') { g.fillStyle = '#f4f8fc'; g.fillRect(cx0 - 29, 0, 58, 4); }
      g.fillStyle = '#120d1c'; g.beginPath(); g.arc(cx0, 0, 18, 0, Math.PI); g.fill();
      g.fillStyle = '#ff3b5c'; g.fillRect(cx0 - 6, 5, 2, 2); g.fillRect(cx0 + 3, 5, 2, 2); // Eyes in the dark.
      // The castle: a stone keep with battlements, lit windows, a gate and a flag.
      const cx = CASTLE.c * CELL, cy = CASTLE.r * CELL;
      g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(cx + 22, cy + 37, 22, 6, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2b2738'; g.fillRect(cx + 1, cy - 25, 38, 62);
      g.fillStyle = '#8f8aa8'; g.fillRect(cx + 2, cy - 24, 36, 60);
      g.fillStyle = '#7a7594'; for (let r = 0; r < 7; r++) for (let c = 0; c < 3; c++) g.fillRect(cx + 4 + c * 12 + (r % 2) * 6, cy - 20 + r * 8, 9, 1);
      g.fillStyle = '#a7a2c0'; g.fillRect(cx + 2, cy - 24, 36, 3);
      g.fillStyle = '#2b2738'; for (let i = 0; i < 4; i++) g.fillRect(cx + 1 + i * 10, cy - 33, 8, 10);
      g.fillStyle = '#b4afcc'; for (let i = 0; i < 4; i++) g.fillRect(cx + 2 + i * 10, cy - 32, 6, 8);
      g.fillStyle = '#ffd27a'; g.fillRect(cx + 8, cy - 14, 5, 8); g.fillRect(cx + 27, cy - 14, 5, 8);
      g.fillStyle = '#fff1c4'; g.fillRect(cx + 9, cy - 13, 2, 3); g.fillRect(cx + 28, cy - 13, 2, 3);
      g.fillStyle = '#ffd27a'; g.fillRect(cx + 10, cy + 8, 20, 22); g.beginPath(); g.arc(cx + 20, cy + 8, 10, Math.PI, 0); g.fill();
      g.fillStyle = '#3a2a1a'; g.fillRect(cx + 12, cy + 9, 16, 21); g.beginPath(); g.arc(cx + 20, cy + 9, 8, Math.PI, 0); g.fill();
      g.fillStyle = '#5a4128'; for (let i = 0; i < 3; i++) g.fillRect(cx + 14 + i * 5, cy + 6, 2, 24);
      g.fillStyle = '#f4ecdc'; g.fillRect(cx + 19, cy - 52, 2, 20);
      g.fillStyle = '#ff6b9a'; g.beginPath(); g.moveTo(cx + 21, cy - 52); g.lineTo(cx + 35, cy - 48); g.lineTo(cx + 21, cy - 43); g.fill();
      g.fillStyle = '#ffd27a'; g.fillRect(cx + 18, cy - 54, 4, 3);
      if (T.id === 'snow') { g.fillStyle = '#f4f8fc'; for (let i = 0; i < 4; i++) g.fillRect(cx + 2 + i * 10, cy - 33, 6, 2); g.fillRect(cx + 2, cy - 25, 36, 2); }
    },
    drawTree(g, x, y) {
      const T = THEME.id;
      g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(x, y + 14, 14, 5, 0, 0, Math.PI * 2); g.fill();
      const blob = (bx, by, r) => { g.beginPath(); g.arc(bx, by, r, 0, Math.PI * 2); g.fill(); };
      if (T === 'swamp') { // A dead tree with moss hanging from it.
        g.fillStyle = '#2a2018'; g.fillRect(x - 4, y - 16, 8, 30); g.fillRect(x - 13, y - 14, 10, 4); g.fillRect(x - 13, y - 20, 4, 8); g.fillRect(x + 3, y - 8, 11, 4); g.fillRect(x + 10, y - 16, 4, 10);
        g.fillStyle = '#4a3a2a'; g.fillRect(x - 3, y - 15, 3, 28);
        g.fillStyle = '#6b8a4a'; g.fillRect(x - 12, y - 10, 2, 8); g.fillRect(x + 6, y - 4, 2, 9); g.fillRect(x + 12, y - 6, 2, 6); g.fillRect(x - 1, y - 12, 2, 6);
        return;
      }
      if (T === 'volcano') { // A black rock with glowing cracks.
        g.fillStyle = '#1a1212'; blob(x, y + 2, 14); blob(x - 7, y + 6, 9);
        g.fillStyle = '#2e2424'; blob(x - 2, y, 12); g.fillStyle = '#4a3a38'; blob(x - 5, y - 4, 5);
        g.strokeStyle = '#ff6b3d'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 4, y - 9); g.lineTo(x + 1, y - 2); g.lineTo(x + 6, y + 3); g.lineTo(x + 2, y + 10); g.moveTo(x + 1, y - 2); g.lineTo(x - 6, y + 2); g.stroke();
        g.fillStyle = '#ffd27a'; g.fillRect(x + 1, y - 3, 2, 2);
        return;
      }
      if (T === 'beach') { // A palm tree with coconuts.
        g.fillStyle = '#6e4e2c'; for (let i = 0; i < 6; i++) g.fillRect(x - 3 + i * 1.2, y + 12 - i * 5, 6, 5);
        g.fillStyle = '#a8794a'; for (let i = 0; i < 6; i++) g.fillRect(x - 2 + i * 1.2, y + 12 - i * 5, 4, 4);
        const tx = x + 6, ty = y - 18;
        g.fillStyle = '#1f6a2e'; [[-16, 2], [16, 4], [-10, 10], [12, 12], [0, -10]].forEach(([dx, dy]) => { g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + dx, ty + dy - 3); g.lineTo(tx + dx * 0.9, ty + dy + 3); g.fill(); });
        g.fillStyle = '#3f9a4a'; [[-14, 0], [14, 2], [0, -8]].forEach(([dx, dy]) => { g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + dx, ty + dy - 2); g.lineTo(tx + dx * 0.8, ty + dy + 2); g.fill(); });
        g.fillStyle = '#5a3d22'; blob(tx - 2, ty + 3, 3); blob(tx + 3, ty + 4, 3);
        return;
      }
      if (T === 'night') { // Glowing mushrooms.
        g.fillStyle = 'rgba(92,225,230,.18)'; blob(x, y, 20);
        const shroom = (mx, my, r) => {
          g.fillStyle = '#e8e0d0'; g.fillRect(mx - r * 0.3, my, r * 0.6, r * 1.1);
          g.fillStyle = '#2a8f9a'; g.beginPath(); g.arc(mx, my + 1, r + 1, Math.PI, 0); g.fill();
          g.fillStyle = '#5ce1e6'; g.beginPath(); g.arc(mx, my, r, Math.PI, 0); g.fill();
          g.fillStyle = '#ffffff'; g.fillRect(mx - r * 0.5, my - r * 0.6, 2, 2); g.fillRect(mx + r * 0.2, my - r * 0.4, 2, 2);
        };
        shroom(x - 7, y + 2, 7); shroom(x + 6, y - 4, 10); shroom(x + 9, y + 9, 5);
        return;
      }
      if (T === 'candy') { // A big lollipop and a gumdrop.
        g.fillStyle = '#f4ecdc'; g.fillRect(x - 1, y - 6, 3, 20);
        g.fillStyle = '#b0264c'; blob(x, y - 12, 12); g.fillStyle = '#ff6b9a'; blob(x, y - 12, 11);
        g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.beginPath(); for (let a = 0; a < 12; a += 0.3) g.lineTo(x + Math.cos(a) * a * 0.8, y - 12 + Math.sin(a) * a * 0.8); g.stroke();
        g.fillStyle = '#5ce1e6'; g.beginPath(); g.arc(x + 11, y + 12, 6, Math.PI, 0); g.lineTo(x + 17, y + 14); g.lineTo(x + 5, y + 14); g.fill();
        g.fillStyle = '#ffffff'; g.fillRect(x + 8, y + 8, 2, 2);
        return;
      }
      if (T === 'crystal') { // A cluster of shining crystals.
        const shard = (sx, sy, w, h, c1, c2) => { g.fillStyle = c1; g.beginPath(); g.moveTo(sx, sy - h); g.lineTo(sx + w, sy); g.lineTo(sx, sy + 4); g.lineTo(sx - w, sy); g.fill(); g.fillStyle = c2; g.beginPath(); g.moveTo(sx, sy - h); g.lineTo(sx + w, sy); g.lineTo(sx, sy); g.fill(); };
        g.fillStyle = 'rgba(255,158,192,.15)'; blob(x, y, 18);
        shard(x - 8, y + 8, 5, 16, '#ff9ec0', '#ffd1e6'); shard(x + 8, y + 9, 5, 14, '#5ce1e6', '#bff6ff'); shard(x, y + 6, 7, 26, '#a78bfa', '#d4c4ff');
        g.fillStyle = '#ffffff'; g.fillRect(x - 2, y - 12, 2, 6);
        return;
      }
      if (T === 'grave') { // A gravestone.
        g.fillStyle = '#2b2738'; g.fillRect(x - 11, y - 12, 22, 26); blob(x, y - 12, 11);
        g.fillStyle = '#8f8aa8'; g.fillRect(x - 10, y - 11, 20, 24); blob(x, y - 11, 10);
        g.fillStyle = '#a7a2c0'; g.fillRect(x - 10, y - 11, 4, 24);
        g.fillStyle = '#5d5878'; g.fillRect(x - 1, y - 14, 3, 14); g.fillRect(x - 5, y - 10, 11, 3);
        g.fillStyle = '#4d5e48'; g.fillRect(x - 12, y + 11, 24, 3); g.fillStyle = '#6b8a4a'; g.fillRect(x - 9, y + 9, 2, 3); g.fillRect(x + 6, y + 9, 2, 3);
        return;
      }
      if (T === 'desert') { // A cactus.
        g.fillStyle = '#2f5a26'; g.fillRect(x - 5, y - 17, 10, 32); g.fillRect(x - 14, y - 7, 10, 6); g.fillRect(x - 14, y - 15, 5, 10); g.fillRect(x + 4, y - 2, 10, 6); g.fillRect(x + 9, y - 11, 5, 11);
        g.fillStyle = '#4f8a3c'; g.fillRect(x - 4, y - 16, 8, 30); g.fillRect(x - 13, y - 6, 9, 4); g.fillRect(x - 13, y - 14, 3, 9); g.fillRect(x + 4, y - 1, 9, 4); g.fillRect(x + 10, y - 10, 3, 10);
        g.fillStyle = '#7cc15e'; g.fillRect(x - 2, y - 15, 2, 26);
        g.fillStyle = '#ff9ec0'; g.fillRect(x - 2, y - 20, 4, 3);
        return;
      }
      if (T === 'snow') { // A snowy pine.
        g.fillStyle = '#5a3d22'; g.fillRect(x - 3, y + 6, 6, 9);
        const tier = (w, top, h) => { g.beginPath(); g.moveTo(x, top); g.lineTo(x + w, top + h); g.lineTo(x - w, top + h); g.fill(); };
        g.fillStyle = '#1f4a36'; tier(16, y - 6, 14); tier(13, y - 16, 13); tier(9, y - 24, 11);
        g.fillStyle = '#2c6a4b'; tier(13, y - 5, 11); tier(10, y - 15, 10); tier(7, y - 23, 9);
        g.fillStyle = '#f4f8fc'; tier(6, y - 24, 5); g.fillRect(x - 10, y - 4, 7, 2); g.fillRect(x + 4, y + 4, 8, 2); g.fillRect(x - 7, y - 14, 5, 2);
        return;
      }
      const leaf = T === 'autumn' ? ['#8a3418', '#c8551f', '#ff8a3d'] : ['#1f5a2a', '#2e7d3a', '#4fae4f'];
      g.fillStyle = '#5a3d22'; g.fillRect(x - 3, y, 6, 14); g.fillStyle = '#704c2a'; g.fillRect(x - 3, y, 2, 14);
      g.fillStyle = leaf[0]; blob(x - 7, y - 4, 10); blob(x + 7, y - 4, 10); blob(x, y - 13, 12);
      g.fillStyle = leaf[1]; blob(x - 6, y - 6, 8); blob(x + 6, y - 6, 8); blob(x, y - 14, 10);
      g.fillStyle = leaf[2]; blob(x - 3, y - 17, 4); blob(x - 9, y - 8, 3);
      if (T === 'autumn') { g.fillStyle = '#ffd27a'; g.fillRect(x + 4, y - 12, 2, 2); g.fillRect(x - 6, y - 2, 2, 2); }
    },
    drawTower(t, ghost, icon) {
      const k = TOWERS[t.type], x = t.x, y = t.y, kick = t.kick > 0 ? t.kick * 20 : 0, alpha = icon ? ctx.globalAlpha : 1;
      ctx.globalAlpha = ghost ? 0.55 : alpha;
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x, y + 14, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
      if (t.br) { this.drawElite(t, x, y, kick, icon); ctx.globalAlpha = 1; return; }
      ctx.fillStyle = '#2b2738'; ctx.fillRect(x - 15, y - 5, 30, 20);
      ctx.fillStyle = '#6d688a'; ctx.fillRect(x - 14, y - 4, 28, 18);
      ctx.fillStyle = '#8f8aa8'; ctx.fillRect(x - 14, y - 4, 28, 4);
      ctx.fillStyle = '#5d5878'; ctx.fillRect(x - 14, y + 4, 28, 1); ctx.fillRect(x - 4, y, 1, 4); ctx.fillRect(x + 6, y + 5, 1, 4);
      if (k.id === 'arrow') {
        ctx.fillStyle = '#4a3420'; ctx.fillRect(x - 11, y - 17, 22, 15);
        ctx.fillStyle = '#7a5a34'; ctx.fillRect(x - 10, y - 16, 20, 14);
        ctx.fillStyle = '#9c7444'; ctx.fillRect(x - 12, y - 20, 4, 4); ctx.fillRect(x - 2, y - 20, 4, 4); ctx.fillRect(x + 8, y - 20, 4, 4);
        ctx.fillStyle = '#2b2738'; ctx.fillRect(x - 1, y - 12, 2, 6);
        ctx.save(); ctx.translate(x, y - 9); ctx.rotate(t.aim);
        ctx.strokeStyle = k.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(4 - kick, 0, 8, -1.2, 1.2); ctx.stroke();
        ctx.fillStyle = C.ink; ctx.fillRect(-4 - kick, -1, 14, 2); ctx.restore();
      } else if (k.id === 'cannon') {
        ctx.fillStyle = '#2b2738'; ctx.beginPath(); ctx.arc(x, y - 6, 12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#4a4560'; ctx.beginPath(); ctx.arc(x, y - 6, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#5d5878'; ctx.beginPath(); ctx.arc(x - 3, y - 9, 5, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.translate(x, y - 6); ctx.rotate(t.aim);
        ctx.fillStyle = '#2b2738'; ctx.fillRect(-2 - kick, -5, 18, 10); ctx.fillStyle = '#3a3550'; ctx.fillRect(-2 - kick, -5, 18, 3);
        ctx.fillStyle = k.color; ctx.fillRect(13 - kick, -6, 4, 12); ctx.restore();
      } else if (k.id === 'ice') {
        ctx.fillStyle = '#3a8fb0'; ctx.beginPath(); ctx.moveTo(x, y - 28); ctx.lineTo(x + 11, y - 8); ctx.lineTo(x, y); ctx.lineTo(x - 11, y - 8); ctx.fill();
        ctx.fillStyle = '#bff6ff'; ctx.beginPath(); ctx.moveTo(x, y - 26); ctx.lineTo(x + 9, y - 8); ctx.lineTo(x, y - 2); ctx.lineTo(x - 9, y - 8); ctx.fill();
        ctx.fillStyle = k.color; ctx.beginPath(); ctx.moveTo(x, y - 26); ctx.lineTo(x + 9, y - 8); ctx.lineTo(x, y - 10); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 3, y - 18, 2, 5);
        const tw = 0.5 + 0.5 * Math.sin(this.t * 5 + t.c);
        ctx.fillStyle = 'rgba(255,255,255,' + tw.toFixed(2) + ')'; ctx.fillRect(x + 4, y - 22, 2, 2);
      } else {
        ctx.fillStyle = '#2b2738'; ctx.fillRect(x - 5, y - 21, 10, 20);
        ctx.fillStyle = '#4a3d5e'; ctx.fillRect(x - 4, y - 20, 8, 18);
        ctx.fillStyle = '#ffd27a'; ctx.fillRect(x - 5, y - 14, 10, 2); ctx.fillRect(x - 5, y - 8, 10, 2);
        const glow = 0.6 + 0.4 * Math.sin(this.t * 8 + t.c);
        ctx.fillStyle = k.color; ctx.beginPath(); ctx.arc(x, y - 22, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(244,236,220,' + glow.toFixed(2) + ')'; ctx.beginPath(); ctx.arc(x, y - 22, 3, 0, Math.PI * 2); ctx.fill();
      }
      if (!icon && !ghost) this.tag(t, x, y);
      ctx.globalAlpha = 1;
    },
    // The little sign under a tower: its level, after one gold star for tier 2 or two for tier 3.
    tag(t, x, y) {
      const n = tierOf(t) - 1, text = String(t.lv);
      ctx.font = font(8); const w = ctx.measureText(text).width + 6 + n * 10;
      ctx.fillStyle = 'rgba(29,24,40,.9)'; ctx.fillRect(x - w / 2, y + 4, w, 12);
      for (let i = 0; i < n; i++) this.star(x - w / 2 + 6 + i * 10, y + 10, 4, n > 1 ? '#bff6ff' : '#ffd27a');
      ctx.fillStyle = n > 1 ? '#bff6ff' : n ? '#ffd27a' : TOWERS[t.type].color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(text, x - w / 2 + 3 + n * 10, y + 11);
    },
    // A tier 2 tower: a new tower of its own on a gold-trimmed base. Tier 3 is the same tower grown bigger, on a
    // diamond-trimmed base, with a glow under it and sparks circling it.
    drawElite(t, x, y, kick, icon) {
      const T = this.t, ph = T * 4 + t.c, top = tierOf(t) > 2;
      if (top) {
        const glow = 0.3 + 0.12 * Math.sin(T * 3 + t.c);
        ctx.fillStyle = TOWERS[t.type].color; ctx.globalAlpha *= glow;
        ctx.beginPath(); ctx.ellipse(x, y + 10, 24, 12, 0, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha /= glow;
        ctx.save(); ctx.translate(x, y + 14); ctx.scale(1.14, 1.14); ctx.translate(-x, -y - 14);
      }
      ctx.fillStyle = '#1d1828'; ctx.fillRect(x - 16, y - 6, 32, 22);
      ctx.fillStyle = '#4f4868'; ctx.fillRect(x - 15, y - 5, 30, 20);
      ctx.fillStyle = top ? '#bff6ff' : '#ffd27a'; ctx.fillRect(x - 15, y - 5, 30, 3); ctx.fillRect(x - 15, y - 5, 3, 20); ctx.fillRect(x + 12, y - 5, 3, 20);
      ctx.fillStyle = top ? '#5ce1e6' : '#c9933a'; ctx.fillRect(x - 15, y + 13, 30, 2);
      switch (t.br) {
        case 'sniper': { // A tall lookout tower with a long crossbow on top.
          ctx.fillStyle = '#3a2614'; ctx.fillRect(x - 9, y - 33, 18, 30);
          ctx.fillStyle = '#6b4a2a'; ctx.fillRect(x - 8, y - 32, 16, 28);
          ctx.fillStyle = '#8a6238'; ctx.fillRect(x - 8, y - 32, 4, 28);
          ctx.fillStyle = '#1d1828'; ctx.fillRect(x - 2, y - 24, 4, 8);
          ctx.fillStyle = '#9c7444'; ctx.fillRect(x - 12, y - 36, 24, 5);
          ctx.save(); ctx.translate(x, y - 38); ctx.rotate(t.aim);
          ctx.fillStyle = '#4a3420'; ctx.fillRect(-10 - kick, -2, 26, 4);
          ctx.strokeStyle = '#b8e65c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(6 - kick, 0, 11, -1.25, 1.25); ctx.stroke();
          ctx.fillStyle = '#ffd27a'; ctx.fillRect(14 - kick, -1, 6, 2); ctx.fillStyle = '#ff3b5c'; ctx.fillRect(-2, -4, 3, 2);
          ctx.restore();
          break;
        }
        case 'volley': { // A wide platform with three bows that turn together.
          ctx.fillStyle = '#3a2614'; ctx.fillRect(x - 14, y - 19, 28, 16);
          ctx.fillStyle = '#7a5a34'; ctx.fillRect(x - 13, y - 18, 26, 14);
          ctx.fillStyle = '#9c7444'; for (let i = 0; i < 4; i++) ctx.fillRect(x - 14 + i * 8, y - 22, 5, 4);
          ctx.save(); ctx.translate(x, y - 13); ctx.rotate(t.aim);
          for (const o of [-7, 0, 7]) {
            ctx.strokeStyle = '#b8e65c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(5 - kick, o, 6, -1.2, 1.2); ctx.stroke();
            ctx.fillStyle = C.ink; ctx.fillRect(-3 - kick, o - 1, 12, 2);
          }
          ctx.restore();
          break;
        }
        case 'mortar': { // A short, fat barrel that lobs bombs a long way. Spare bombs at its feet.
          ctx.fillStyle = '#1d1828'; ctx.beginPath(); ctx.ellipse(x, y - 8, 14, 11, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#3b3650'; ctx.beginPath(); ctx.ellipse(x, y - 8, 13, 10, 0, 0, Math.PI * 2); ctx.fill();
          ctx.save(); ctx.translate(x, y - 12); ctx.rotate(-Math.PI / 2 + Math.cos(t.aim) * 0.6); // Points up, leaning toward its target.
          ctx.fillStyle = '#1d1828'; ctx.fillRect(-1 - kick, -9, 20, 18); ctx.fillStyle = '#4a4560'; ctx.fillRect(0 - kick, -8, 18, 16);
          ctx.fillStyle = '#ffd27a'; ctx.fillRect(15 - kick, -10, 4, 20); ctx.fillRect(4 - kick, -8, 2, 16);
          ctx.restore();
          ctx.fillStyle = '#2b2738'; ctx.beginPath(); ctx.arc(x - 10, y + 9, 3, 0, Math.PI * 2); ctx.arc(x - 5, y + 10, 3, 0, Math.PI * 2); ctx.fill();
          break;
        }
        case 'fire': { // A red cannon with flames dancing at its mouth.
          ctx.fillStyle = '#1d1828'; ctx.beginPath(); ctx.arc(x, y - 7, 13, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#8a2b2b'; ctx.beginPath(); ctx.arc(x, y - 7, 12, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#b5413a'; ctx.beginPath(); ctx.arc(x - 3, y - 10, 6, 0, Math.PI * 2); ctx.fill();
          ctx.save(); ctx.translate(x, y - 7); ctx.rotate(t.aim);
          ctx.fillStyle = '#3a1414'; ctx.fillRect(-2 - kick, -6, 20, 12); ctx.fillStyle = '#ffd27a'; ctx.fillRect(15 - kick, -7, 4, 14);
          const f = Math.floor(T * 12 + t.c) % 3;
          ctx.fillStyle = '#ff6b3d'; ctx.beginPath(); ctx.moveTo(19 - kick, -5); ctx.lineTo(27 + f * 2 - kick, 0); ctx.lineTo(19 - kick, 5); ctx.fill();
          ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.moveTo(19 - kick, -2); ctx.lineTo(23 + f - kick, 0); ctx.lineTo(19 - kick, 2); ctx.fill();
          ctx.restore();
          break;
        }
        case 'blizzard': { // A cluster of ice crystals with snowflakes flying around it.
          const shard = (sx, top, w, c1, c2) => {
            ctx.fillStyle = c1; ctx.beginPath(); ctx.moveTo(sx, top); ctx.lineTo(sx + w, y - 6); ctx.lineTo(sx, y - 1); ctx.lineTo(sx - w, y - 6); ctx.fill();
            ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(sx, top); ctx.lineTo(sx + w, y - 6); ctx.lineTo(sx, y - 8); ctx.fill();
          };
          shard(x - 8, y - 22, 6, '#bff6ff', '#5ce1e6'); shard(x + 8, y - 20, 6, '#bff6ff', '#5ce1e6'); shard(x, y - 34, 8, '#e6fbff', '#5ce1e6');
          ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 2, y - 26, 2, 6);
          for (let i = 0; i < 4; i++) { const a = T * 2.5 + i * Math.PI / 2; ctx.fillRect(x + Math.cos(a) * 17 - 1, y - 16 + Math.sin(a) * 7 - 1, 3, 3); }
          break;
        }
        case 'freeze': { // A deep blue crystal locked in a block of ice.
          ctx.fillStyle = 'rgba(191,246,255,.35)'; ctx.fillRect(x - 12, y - 30, 24, 27);
          ctx.strokeStyle = '#bff6ff'; ctx.lineWidth = 1; ctx.strokeRect(x - 11.5, y - 29.5, 23, 26);
          ctx.fillStyle = '#1f5fa8'; ctx.beginPath(); ctx.moveTo(x, y - 28); ctx.lineTo(x + 8, y - 15); ctx.lineTo(x, y - 5); ctx.lineTo(x - 8, y - 15); ctx.fill();
          ctx.fillStyle = '#3a8fd1'; ctx.beginPath(); ctx.moveTo(x, y - 28); ctx.lineTo(x + 8, y - 15); ctx.lineTo(x, y - 15); ctx.fill();
          ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 9, y - 27, 2, 8); ctx.fillRect(x - 9, y - 27, 6, 2);
          const g2 = 0.25 + 0.2 * Math.sin(ph); ctx.fillStyle = 'rgba(191,246,255,' + g2.toFixed(2) + ')'; ctx.beginPath(); ctx.arc(x, y - 16, 16, 0, Math.PI * 2); ctx.fill();
          break;
        }
        case 'storm': { // A metal rod with gold coils and a crackling ball on top.
          ctx.fillStyle = '#2b2738'; ctx.fillRect(x - 3, y - 34, 6, 32);
          ctx.fillStyle = '#a7a2c0'; ctx.fillRect(x - 2, y - 33, 4, 30);
          ctx.fillStyle = '#ffd27a'; for (let i = 0; i < 3; i++) ctx.fillRect(x - 7 + i, y - 10 - i * 8, 14 - 2 * i, 3);
          ctx.fillStyle = '#a78bfa'; ctx.beginPath(); ctx.arc(x, y - 37, 6, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#f4ecdc'; ctx.beginPath(); ctx.arc(x, y - 37, 2.5, 0, Math.PI * 2); ctx.fill();
          if (Math.floor(T * 10 + t.c) % 3 === 0) {
            ctx.strokeStyle = '#f4ecdc'; ctx.lineWidth = 1.5; ctx.beginPath();
            const a = (T * 7 + t.c) % (Math.PI * 2); ctx.moveTo(x, y - 37); ctx.lineTo(x + Math.cos(a) * 8, y - 37 + Math.sin(a) * 6); ctx.lineTo(x + Math.cos(a) * 13, y - 37 + Math.sin(a + 1) * 9); ctx.stroke();
          }
          break;
        }
        case 'overload': { // A thick pylon holding a big pulsing ball of power.
          ctx.fillStyle = '#1d1828'; ctx.fillRect(x - 8, y - 24, 16, 22);
          ctx.fillStyle = '#4a3d5e'; ctx.fillRect(x - 7, y - 23, 14, 20);
          ctx.fillStyle = '#ffd27a'; ctx.fillRect(x - 8, y - 16, 16, 2); ctx.fillRect(x - 8, y - 9, 16, 2);
          const p = 1 + 0.12 * Math.sin(T * 6 + t.c);
          ctx.fillStyle = 'rgba(255,210,122,.3)'; ctx.beginPath(); ctx.arc(x, y - 32, 14 * p, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#7a4fc9'; ctx.beginPath(); ctx.arc(x, y - 32, 10, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(x, y - 32, 6 * p, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x - 2, y - 34, 2, 0, Math.PI * 2); ctx.fill();
          break;
        }
      }
      if (top) {
        ctx.restore();
        for (let i = 0; i < 3; i++) { // Sparks circling a tier 3 tower.
          const a = T * 2.2 + t.c + i * 2.094, sx = x + Math.cos(a) * 21, sy = y - 12 + Math.sin(a) * 9;
          ctx.fillStyle = '#ffffff'; ctx.fillRect(sx - 1.5, sy - 1.5, 3, 3);
          ctx.fillStyle = '#bff6ff'; ctx.fillRect(sx - 3, sy - 0.5, 6, 1); ctx.fillRect(sx - 0.5, sy - 3, 1, 6);
        }
      }
      if (!icon) this.tag(t, x, y);
    },
    star(x, y, r, color) {
      ctx.fillStyle = '#1d1828'; ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = (i % 2 ? r * 0.45 : r) + 1.2; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      ctx.fill(); ctx.fillStyle = color; ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      ctx.fill();
    },
    drawFoe(e) {
      const x = e.x, y = e.y, flash = e.hit > 0, f = Math.floor(this.t * 8 + e.wob) % 2, col = (c) => (flash ? '#ffffff' : c);
      const dir = e.dx || 1;
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x, y + e.r * 0.8, e.r, e.r * 0.35, 0, 0, Math.PI * 2); ctx.fill();
      if (e.kind === 'slime') { // A bouncy green slime with big eyes.
        const sq = Math.sin(this.t * 10 + e.wob) * 2;
        const body = (grow, color) => {
          ctx.fillStyle = color; ctx.beginPath();
          ctx.ellipse(x, y + 2 - sq / 2, 11 + sq + grow, 10 - sq + grow, 0, Math.PI, 0); ctx.lineTo(x + 11 + sq + grow, y + 7 + grow * 0.5); ctx.lineTo(x - 11 - sq - grow, y + 7 + grow * 0.5); ctx.fill();
        };
        body(1.5, flash ? '#ffffff' : '#2d5a17'); body(0, col('#8fd14f'));
        ctx.fillStyle = col('#6fae35'); ctx.fillRect(x - 10 - sq, y + 3, 20 + 2 * sq, 4);
        ctx.fillStyle = '#e3ff9e'; ctx.fillRect(x - 7, y - 5 - sq / 2, 3, 3); ctx.fillRect(x - 4, y - 7 - sq / 2, 2, 2);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 5 + dir * 2, y - 3, 4, 5); ctx.fillRect(x + 2 + dir * 2, y - 3, 4, 5);
        ctx.fillStyle = '#15111f'; ctx.fillRect(x - 4 + dir * 3, y - 1, 2, 3); ctx.fillRect(x + 3 + dir * 3, y - 1, 2, 3);
        ctx.fillStyle = '#2d5a17'; ctx.fillRect(x - 1 + dir * 2, y + 3, 3, 1);
      } else if (e.kind === 'bat') { // A purple bat with flapping wings, ears and red eyes.
        const by = y - 7 + Math.sin(this.t * 12 + e.wob) * 3;
        const wing = (s) => {
          ctx.beginPath(); ctx.moveTo(x + s * 4, by - 1);
          if (f) { ctx.lineTo(x + s * 16, by - 10); ctx.lineTo(x + s * 14, by + 1); ctx.lineTo(x + s * 10, by - 1); ctx.lineTo(x + s * 7, by + 3); }
          else { ctx.lineTo(x + s * 17, by + 5); ctx.lineTo(x + s * 12, by + 4); ctx.lineTo(x + s * 9, by + 7); ctx.lineTo(x + s * 5, by + 4); }
          ctx.fill();
        };
        ctx.fillStyle = col('#2a1b3d'); wing(-1); wing(1);
        ctx.fillStyle = col('#5b3d78'); ctx.save(); ctx.translate(0, -1); wing(-1); wing(1); ctx.restore();
        ctx.fillStyle = col('#2a1b3d'); ctx.beginPath(); ctx.arc(x, by, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = col('#7a52a3'); ctx.beginPath(); ctx.arc(x, by, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = col('#ff9ec0'); ctx.beginPath(); ctx.arc(x, by + 2, 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = col('#5b3d78'); ctx.beginPath(); ctx.moveTo(x - 5, by - 4); ctx.lineTo(x - 4, by - 10); ctx.lineTo(x - 1, by - 5); ctx.moveTo(x + 5, by - 4); ctx.lineTo(x + 4, by - 10); ctx.lineTo(x + 1, by - 5); ctx.fill();
        ctx.fillStyle = '#ff3b5c'; ctx.fillRect(x - 3, by - 2, 2, 2); ctx.fillRect(x + 1, by - 2, 2, 2);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 2, by + 3, 1, 2); ctx.fillRect(x + 1, by + 3, 1, 2);
      } else if (e.kind === 'knight') { // An armoured knight with a plumed helmet, a sword and a shield.
        ctx.fillStyle = '#2b2738'; ctx.fillRect(x - 6, y + 7, 5, 4 + f); ctx.fillRect(x + 1, y + 7, 5, 5 - f);
        ctx.fillStyle = '#1d1828'; ctx.fillRect(x - 9, y - 7, 18, 16);
        ctx.fillStyle = col('#c7cbe0'); ctx.fillRect(x - 8, y - 6, 16, 14);
        ctx.fillStyle = col('#9aa0bc'); ctx.fillRect(x + 2, y - 6, 6, 14);
        ctx.fillStyle = '#7a5a34'; ctx.fillRect(x - 8, y + 3, 16, 2); ctx.fillStyle = '#ffd27a'; ctx.fillRect(x - 1, y + 3, 2, 2);
        ctx.fillStyle = '#1d1828'; ctx.fillRect(x - 8, y - 18, 16, 13);
        ctx.fillStyle = col('#b4b9d2'); ctx.fillRect(x - 7, y - 17, 14, 11);
        ctx.fillStyle = col('#ffffff'); ctx.fillRect(x - 6, y - 16, 3, 4);
        ctx.fillStyle = '#15111f'; ctx.fillRect(x - 5 + dir, y - 12, 10, 2);
        const pl = Math.sin(this.t * 6 + e.wob) * 1.5;
        ctx.fillStyle = '#ff3b5c'; ctx.fillRect(x - 1, y - 23, 3, 6); ctx.fillRect(x - 1 - dir * 3, y - 24 + pl, 4, 3);
        ctx.fillStyle = '#d8dcef'; ctx.fillRect(x - dir * 10 - 1, y - 14, 2, 14); ctx.fillStyle = '#7a5a34'; ctx.fillRect(x - dir * 10 - 3, y - 1, 6, 2);
        ctx.fillStyle = '#1d1828'; ctx.fillRect(x + dir * 7 - 5, y - 6, 10, 13);
        ctx.fillStyle = col('#3a6fd1'); ctx.fillRect(x + dir * 7 - 4, y - 5, 8, 11);
        ctx.fillStyle = '#ffd27a'; ctx.fillRect(x + dir * 7 - 1, y - 4, 2, 9); ctx.fillRect(x + dir * 7 - 3, y - 1, 6, 2);
      } else if (e.kind === 'ghost') { // A pale ghost that floats: see-through, with a wavy hem and hollow eyes.
        const gy = y - 6 + Math.sin(this.t * 5 + e.wob) * 3, wv = Math.floor(this.t * 6 + e.wob) % 2;
        ctx.globalAlpha = flash ? 1 : 0.82;
        const sheet = (grow, color) => {
          ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, gy - 2, 10 + grow, Math.PI, 0);
          ctx.lineTo(x + 10 + grow, gy + 11 + grow);
          for (let i = 0; i < 4; i++) { const px = x + 10 + grow - (i + 0.5) * (20 + 2 * grow) / 4; ctx.lineTo(px + 2.5, gy + 7 + ((i + wv) % 2) * 3); ctx.lineTo(px - (20 + 2 * grow) / 8, gy + 11 + grow); }
          ctx.fill();
        };
        sheet(1.5, flash ? '#ffffff' : '#5a6a9a'); sheet(0, col('#e8f4ff'));
        ctx.fillStyle = col('#bcd0f0'); ctx.fillRect(x + 4, gy - 8, 4, 14);
        ctx.fillStyle = '#15111f'; ctx.fillRect(x - 5 + dir * 2, gy - 5, 4, 5); ctx.fillRect(x + 1 + dir * 2, gy - 5, 4, 5);
        ctx.fillStyle = '#5ce1e6'; ctx.fillRect(x - 4 + dir * 2, gy - 3, 2, 2); ctx.fillRect(x + 2 + dir * 2, gy - 3, 2, 2);
        ctx.fillStyle = '#15111f'; ctx.fillRect(x - 2 + dir * 2, gy + 2, 4, 3);
        ctx.globalAlpha = 1;
      } else if (e.kind === 'shaman') { // A goblin shaman: green robe, bone mask with feathers, and a staff with a glowing orb.
        const glow = 0.5 + 0.5 * Math.sin(this.t * 6 + e.wob);
        ctx.fillStyle = '#2b2738'; ctx.fillRect(x - 5, y + 8, 4, 3 + f); ctx.fillRect(x + 1, y + 8, 4, 4 - f);
        ctx.fillStyle = '#12301c'; ctx.beginPath(); ctx.moveTo(x - 7, y - 6); ctx.lineTo(x + 7, y - 6); ctx.lineTo(x + 10, y + 10); ctx.lineTo(x - 10, y + 10); ctx.fill();
        ctx.fillStyle = col('#2f8f4e'); ctx.beginPath(); ctx.moveTo(x - 6, y - 5); ctx.lineTo(x + 6, y - 5); ctx.lineTo(x + 9, y + 9); ctx.lineTo(x - 9, y + 9); ctx.fill();
        ctx.fillStyle = col('#ffd27a'); ctx.fillRect(x - 7, y + 2, 14, 2); ctx.fillRect(x - 1, y - 4, 2, 12);
        ctx.fillStyle = '#12301c'; ctx.fillRect(x - 8, y - 18, 16, 13);
        ctx.fillStyle = col('#f4ecdc'); ctx.fillRect(x - 7, y - 17, 14, 11);
        ctx.fillStyle = '#15111f'; ctx.fillRect(x - 5 + dir, y - 14, 4, 4); ctx.fillRect(x + 1 + dir, y - 14, 4, 4); ctx.fillRect(x - 3 + dir, y - 9, 6, 1);
        ctx.fillStyle = '#7dff9a'; ctx.fillRect(x - 4 + dir, y - 13, 2, 2); ctx.fillRect(x + 2 + dir, y - 13, 2, 2);
        ctx.fillStyle = '#ff5470'; ctx.fillRect(x - 6, y - 24, 3, 7); ctx.fillStyle = '#ffd27a'; ctx.fillRect(x - 1, y - 26, 3, 9); ctx.fillStyle = '#5ce1e6'; ctx.fillRect(x + 4, y - 24, 3, 7);
        ctx.fillStyle = '#7a5a34'; ctx.fillRect(x + dir * 11 - 1, y - 16, 2, 26);
        ctx.fillStyle = 'rgba(125,255,154,' + (0.25 + 0.35 * glow).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(x + dir * 11, y - 19, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = col('#7dff9a'); ctx.beginPath(); ctx.arc(x + dir * 11, y - 19, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.fillRect(x + dir * 11 - 2, y - 21, 2, 2);
      } else { // The boss: a big ogre king with a crown, a red cape and tusks.
        const bob = Math.sin(this.t * 4) * 2;
        ctx.fillStyle = col('#7a1a2c'); ctx.beginPath(); ctx.moveTo(x - 16, y - 14 + bob); ctx.lineTo(x + 16, y - 14 + bob); ctx.lineTo(x + 21 - dir * 4, y + 16); ctx.lineTo(x - 21 - dir * 4, y + 16); ctx.fill();
        ctx.fillStyle = '#3a2a5a'; ctx.fillRect(x - 14, y + 13, 10, 5 + f * 2); ctx.fillRect(x + 4, y + 13, 10, 7 - f * 2);
        ctx.fillStyle = '#1d1828'; ctx.fillRect(x - 19, y - 17 + bob, 38, 32);
        ctx.fillStyle = col('#7a4fc9'); ctx.fillRect(x - 18, y - 16 + bob, 36, 30);
        ctx.fillStyle = col('#a78bfa'); ctx.fillRect(x - 10, y - 6 + bob, 20, 16);
        ctx.fillStyle = col('#5e3a9e'); ctx.fillRect(x - 24, y - 12 + bob, 7, 16); ctx.fillRect(x + 17, y - 12 + bob, 7, 16);
        ctx.fillStyle = '#1d1828'; ctx.fillRect(x - 15, y - 29 + bob, 30, 15);
        ctx.fillStyle = col('#a78bfa'); ctx.fillRect(x - 14, y - 28 + bob, 28, 13);
        ctx.fillStyle = '#ffd27a'; ctx.fillRect(x - 15, y - 31 + bob, 30, 4); ctx.fillRect(x - 15, y - 37 + bob, 5, 6); ctx.fillRect(x - 2, y - 39 + bob, 4, 8); ctx.fillRect(x + 10, y - 37 + bob, 5, 6);
        ctx.fillStyle = '#ff3b5c'; ctx.fillRect(x - 1, y - 30 + bob, 2, 2); ctx.fillStyle = '#5ce1e6'; ctx.fillRect(x - 10, y - 30 + bob, 2, 2); ctx.fillRect(x + 8, y - 30 + bob, 2, 2);
        ctx.fillStyle = '#ffd27a'; ctx.fillRect(x - 10 + dir * 2, y - 24 + bob, 6, 4); ctx.fillRect(x + 4 + dir * 2, y - 24 + bob, 6, 4);
        ctx.fillStyle = '#ff3b5c'; ctx.fillRect(x - 8 + dir * 3, y - 23 + bob, 3, 3); ctx.fillRect(x + 6 + dir * 3, y - 23 + bob, 3, 3);
        ctx.fillStyle = '#f4ecdc'; ctx.fillRect(x - 9, y - 17 + bob, 4, 5); ctx.fillRect(x + 5, y - 17 + bob, 4, 5);
      }
      if (e.burn > 0) { ctx.fillStyle = Math.floor(this.t * 12 + e.wob) % 2 ? 'rgba(255,107,61,.85)' : 'rgba(255,210,122,.85)'; ctx.fillRect(x - 5, y - e.r - 6, 3, 5); ctx.fillRect(x + 2, y - e.r - 4, 3, 4); ctx.fillRect(x - 1, y - e.r - 8, 2, 3); }
      if (e.slow > 0 && !(e.frz > 0)) { ctx.fillStyle = 'rgba(92,225,230,.35)'; ctx.beginPath(); ctx.arc(x, y - 2, e.r + 3, 0, Math.PI * 2); ctx.fill(); }
      if (e.frz > 0) { // Frozen solid: a block of ice around it.
        const h = e.r * 2 + 12, w = e.r * 2 + 8, top = y + e.r - h + 2;
        ctx.fillStyle = 'rgba(191,246,255,.55)'; ctx.fillRect(x - w / 2, top, w, h);
        ctx.strokeStyle = '#bff6ff'; ctx.lineWidth = 2; ctx.strokeRect(x - w / 2 + 1, top + 1, w - 2, h - 2);
        ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillRect(x - w / 2 + 4, top + 4, 3, 8); ctx.fillRect(x - w / 2 + 8, top + 4, 4, 2);
      }
      if (e.hp < e.max) {
        const w = e.kind === 'boss' ? 40 : 22, top = y - e.r - (e.kind === 'boss' ? 26 : 14);
        ctx.fillStyle = '#120d1c'; ctx.fillRect(x - w / 2 - 1, top - 1, w + 2, 5);
        ctx.fillStyle = e.hp / e.max > 0.4 ? '#b8e65c' : '#ff6b9a'; ctx.fillRect(x - w / 2, top, w * e.hp / e.max, 3);
      }
    },
    // Before a game: Normal or Grind, over today's map.
    drawMenu() {
      ctx.fillStyle = 'rgba(13,10,21,.75)'; ctx.fillRect(0, 0, this.W, MAP_H);
      ctx.fillStyle = C.bg; ctx.fillRect(0, MAP_H, this.W, this.H - MAP_H);
      ctx.fillStyle = C.line; ctx.fillRect(0, MAP_H, this.W, 2);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = font(16); ctx.fillStyle = C.amber; ctx.fillText('PICK A MODE', this.W / 2, 126); // Under the tip that shows at the start.
      const best = store.get('tower'), bestW = store.get('towergrindwave');
      const info = {
        normal: { name: 'NORMAL', color: C.lime, lines: ['THE USUAL GAME', 'SCORES GO ON THE LEADERBOARD'], best: best === null ? 'NOT PLAYED YET' : 'YOUR BEST: ' + best },
        grind: { name: 'GRIND', color: C.pink, lines: ['MUCH HARDER FROM WAVE 1', 'BUT IT NEVER ENDS: GO PAST 1000', 'NO TOP LEVEL, UP TO 8x SPEED', 'NO LEADERBOARD'], best: bestW ? 'YOUR BEST: WAVE ' + bestW : 'NOT PLAYED YET' },
      };
      MODE_BTN.forEach((b, i) => {
        const m = info[b.m], on = this.last === b.m;
        ctx.fillStyle = on ? '#2c2440' : '#1d1828'; ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.strokeStyle = on ? m.color : '#4a4262'; ctx.lineWidth = on ? 3 : 2; ctx.strokeRect(b.x + 1.5, b.y + 1.5, b.w - 3, b.h - 3);
        ctx.textAlign = 'center';
        ctx.font = font(18); ctx.fillStyle = m.color; ctx.fillText(m.name, b.x + b.w / 2, b.y + 32);
        ctx.font = font(10); ctx.fillStyle = C.ink;
        m.lines.forEach((l, j) => ctx.fillText(l, b.x + b.w / 2, b.y + 66 + j * 22));
        ctx.font = font(9); ctx.fillStyle = C.amber; ctx.fillText(m.best, b.x + b.w / 2, b.y + b.h - 20);
        ctx.textAlign = 'left'; ctx.fillStyle = '#5d5578'; ctx.fillText(String(i + 1), b.x + 10, b.y + 14);
      });
      ctx.textAlign = 'center'; ctx.font = font(9); ctx.fillStyle = C.muted;
      ctx.fillText('TAP A MODE TO START', this.W / 2, MAP_H + 44);
      ctx.fillStyle = C.ink; ctx.fillText("TODAY'S MAP: " + MAPNAME, this.W / 2, MAP_H + 84);
    },
    button(b, label, sub, color, on, off) {
      ctx.fillStyle = on ? '#3a3052' : '#211b31'; ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = off ? '#3a3052' : color; ctx.lineWidth = 2; ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = off ? '#5d5578' : color; ctx.font = font(10);
      ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 - (sub ? 6 : 0));
      if (sub) { ctx.fillStyle = off ? '#5d5578' : C.ink; ctx.font = font(8); ctx.fillText(sub, b.x + b.w / 2, b.y + b.h / 2 + 9); }
    },
    draw() {
      ctx.drawImage(cached('tower-map-' + MAPDAY, this.W, MAP_H, (g) => this.drawMap(g)), 0, 0, this.W, MAP_H);
      if (this.state === 'menu') return this.drawMenu();

      // Where a tower would go (and how far it reaches) under the mouse or finger.
      const h = this.hover;
      if (h && h.y < MAP_H && !this.sel && this.aim === null) {
        const c = Math.floor(h.x / CELL), r = Math.floor(h.y / CELL);
        if (this.canBuild(c, r)) {
          const k = TOWERS[this.pick], ghost = { type: this.pick, c, r, x: c * CELL + CELL / 2, y: r * CELL + CELL / 2, lv: 1, aim: 0, kick: 0 };
          ctx.fillStyle = 'rgba(244,236,220,.08)'; ctx.strokeStyle = 'rgba(244,236,220,.4)'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(ghost.x, ghost.y, k.range, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          this.drawTower(ghost, true);
          if (this.coins < k.cost) { ctx.strokeStyle = C.pink; ctx.lineWidth = 2; ctx.strokeRect(c * CELL + 2, r * CELL + 2, CELL - 4, CELL - 4); }
        }
      }
      if (this.sel) {
        const s = stat(this.sel);
        ctx.fillStyle = 'rgba(255,179,71,.1)'; ctx.strokeStyle = 'rgba(255,179,71,.7)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(this.sel.x, this.sel.y, s.range, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }

      // Things further down the screen are drawn last, so they stand in front.
      const things = this.towers.map((t) => ({ y: t.y, t })).concat(this.foes.map((e) => ({ y: e.y, e })));
      things.sort((a, b) => a.y - b.y);
      for (const o of things) {
        if (!o.t) { this.drawFoe(o.e); continue; }
        const s = o.t.pop ? o.t.pop.s : 1;
        if (s === 1) { this.drawTower(o.t); continue; }
        // Growing out of its base while it pops up, or bouncing after an upgrade.
        ctx.save(); ctx.translate(o.t.x, o.t.y + 14); ctx.scale(s, s); ctx.translate(-o.t.x, -o.t.y - 14);
        this.drawTower(o.t); ctx.restore();
      }

      for (const s of this.shots) {
        if (s.kind === 'meteor') { // A burning rock with a tail, and a mark where it will land.
          ctx.strokeStyle = 'rgba(255,84,112,.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.tx, s.ty, POWERS[0].r * (0.4 + 0.6 * s.t / s.dur), 0, Math.PI * 2); ctx.stroke();
          for (let i = 5; i > 0; i--) { ctx.fillStyle = i > 3 ? 'rgba(255,84,112,.35)' : 'rgba(255,179,71,.6)'; ctx.beginPath(); ctx.arc(s.x + i * 5, s.y - i * 14, 13 - i * 2, 0, Math.PI * 2); ctx.fill(); }
          ctx.fillStyle = '#5a2a1a'; ctx.beginPath(); ctx.arc(s.x, s.y, 12, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ff8a3d'; ctx.beginPath(); ctx.arc(s.x - 1, s.y + 1, 9, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffd27a'; ctx.fillRect(s.x - 5, s.y, 4, 4);
          continue;
        }
        if (s.kind === 'ball') { ctx.fillStyle = s.burn ? '#ff6b3d' : '#2b2738'; ctx.beginPath(); ctx.arc(s.x, s.y, 5, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#5d5578'; ctx.fillRect(s.x - 2, s.y - 3, 2, 2); }
        else if (s.kind === 'arrow') { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a || 0); ctx.fillStyle = s.big ? '#ffd27a' : C.ink; ctx.fillRect(s.big ? -12 : -7, -1, s.big ? 18 : 12, 2); ctx.fillStyle = '#b8e65c'; ctx.fillRect(3, -2, 4, 4); ctx.restore(); }
        else { ctx.fillStyle = '#bff6ff'; ctx.fillRect(s.x - 3, s.y - 3, 6, 6); ctx.fillStyle = C.cyan; ctx.fillRect(s.x - 1, s.y - 1, 2, 2); }
      }
      for (const b of this.bolts) {
        ctx.strokeStyle = b.life > 0.08 ? '#f4ecdc' : b.big ? '#ffd27a' : '#a78bfa'; ctx.lineWidth = b.big ? 6 : 3; ctx.beginPath();
        b.pts.forEach((p, i) => {
          if (!i) { ctx.moveTo(p.x, p.y); return; }
          const q = b.pts[i - 1], mx = (p.x + q.x) / 2 + Math.sin(this.t * 90 + i) * 7, my = (p.y + q.y) / 2 + Math.cos(this.t * 70 + i) * 7;
          ctx.lineTo(mx, my); ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
      }
      for (const b of this.bits) {
        if (b.ring) { ctx.strokeStyle = b.color; ctx.globalAlpha = b.life / b.max; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(b.x, b.y, b.ring * (1.2 - b.life / b.max * 0.5), 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
        else { ctx.fillStyle = b.color; ctx.fillRect(b.x - 2, b.y - 2, 4, 4); }
      }
      ctx.font = font(8); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const p of this.pops) { ctx.globalAlpha = 1 - p.t / 0.9; ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y - p.t * 30); }
      ctx.globalAlpha = 1;

      if (this.hurt > 0) { ctx.fillStyle = 'rgba(255,59,92,' + (this.hurt * 0.5).toFixed(2) + ')'; ctx.fillRect(0, 0, this.W, MAP_H); }
      if (this.bannerT > 0) {
        ctx.globalAlpha = Math.min(1, this.bannerT * 2);
        ctx.font = font(12); const w = ctx.measureText(this.banner).width + 28;
        const bx = this.W / 2 + this.bannerX.x;
        ctx.fillStyle = 'rgba(13,10,21,.8)'; ctx.fillRect(bx - w / 2, MAP_H / 2 - 28, w, 34);
        ctx.fillStyle = C.amber; ctx.fillText(this.banner, bx, MAP_H / 2 - 10);
        ctx.globalAlpha = 1;
      }
      if (this.aim !== null && this.aimAt && this.aimAt.y < MAP_H) { // Where the power will land.
        const k = POWERS[this.aim];
        ctx.fillStyle = this.aim ? 'rgba(92,225,230,.18)' : 'rgba(255,138,61,.18)'; ctx.strokeStyle = k.color; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(this.aimAt.x, this.aimAt.y, k.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = k.color; ctx.fillRect(this.aimAt.x - 6, this.aimAt.y - 1, 12, 2); ctx.fillRect(this.aimAt.x - 1, this.aimAt.y - 6, 2, 12);
      }
      this.drawBoss(ctx);

      // The bar under the map.
      ctx.fillStyle = C.bg; ctx.fillRect(0, MAP_H, this.W, this.H - MAP_H);
      ctx.fillStyle = C.line; ctx.fillRect(0, MAP_H, this.W, 2);
      ctx.font = font(11); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.fillStyle = this.hurt > 0 ? C.pink : '#ff6b9a'; ctx.fillText('♥ ' + this.lives, 8, HUD_Y + 13);
      ctx.fillStyle = C.amber; ctx.fillText('● ' + num(this.coins), 92, HUD_Y + 13);
      const shown = Math.max(1, this.wave + (this.state === 'build' ? 1 : 0)), bossy = isBoss(shown);
      ctx.fillStyle = bossy ? (Math.sin(this.t * 6) > 0 || calm() ? '#ff5470' : '#ffb3c0') : C.ink; ctx.fillText((bossy ? 'BOSS ' : 'WAVE ') + shown, 186, HUD_Y + 13);
      ctx.textAlign = 'right'; ctx.fillStyle = C.muted;
      ctx.fillText(this.state === 'build' ? 'NEXT IN ' + Math.ceil(this.timer) : this.queue.length + this.foes.length + ' LEFT', this.W - 8, HUD_Y + 13);

      TOWERS.forEach((k, i) => {
        const b = towerBtn(i), on = this.pick === i && !this.sel, off = this.coins < k.cost;
        ctx.fillStyle = on ? '#3a3052' : '#211b31'; ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.strokeStyle = on ? k.color : off ? '#3a3052' : '#5d5578'; ctx.lineWidth = 2; ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
        ctx.save(); ctx.translate(b.x + b.w / 2, b.y + 22); ctx.scale(0.8, 0.8);
        ctx.globalAlpha = off ? 0.4 : 1;
        this.drawTower({ type: i, c: i, x: 0, y: 0, lv: 1, aim: -Math.PI / 4, kick: 0 }, false, true);
        ctx.restore(); ctx.globalAlpha = 1;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = font(8);
        ctx.fillStyle = off ? '#5d5578' : k.color; ctx.fillText(k.name, b.x + b.w / 2, b.y + 41);
        ctx.fillStyle = off ? '#5d5578' : C.amber; ctx.fillText('●' + k.cost, b.x + b.w / 2, b.y + 52);
        ctx.fillStyle = '#5d5578'; ctx.textAlign = 'left'; ctx.fillText(String(i + 1), b.x + 5, b.y + 9);
      });
      POWERS.forEach((k, i) => {
        const b = powBtn(i), cd = this.pow[i].cd, ready = cd <= 0, on = this.aim === i, live = ready && this.state === 'wave';
        const glow = live && !on && !calm() ? 0.6 + 0.4 * Math.sin(this.t * 5 + i) : 1;
        ctx.fillStyle = on ? '#3a3052' : '#211b31'; ctx.fillRect(b.x, b.y, b.w, b.h);
        const cx = b.x + b.w / 2, cy = b.y + 22;
        ctx.globalAlpha = ready ? 1 : 0.35;
        if (i === 0) { // A burning rock.
          ctx.fillStyle = 'rgba(255,84,112,.5)'; ctx.beginPath(); ctx.arc(cx + 7, cy - 9, 6, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(cx + 4, cy - 5, 8, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#5a2a1a'; ctx.beginPath(); ctx.arc(cx - 2, cy + 2, 9, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ff8a3d'; ctx.beginPath(); ctx.arc(cx - 3, cy + 3, 6, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffd27a'; ctx.fillRect(cx - 6, cy + 2, 3, 3);
        } else { // A snowflake.
          ctx.strokeStyle = '#bff6ff'; ctx.lineWidth = 3;
          for (let a = 0; a < 3; a++) { const ang = a * Math.PI / 3 + Math.PI / 6; ctx.beginPath(); ctx.moveTo(cx - Math.cos(ang) * 12, cy - Math.sin(ang) * 12); ctx.lineTo(cx + Math.cos(ang) * 12, cy + Math.sin(ang) * 12); ctx.stroke(); }
          ctx.fillStyle = '#5ce1e6'; ctx.fillRect(cx - 3, cy - 3, 6, 6); ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - 1, cy - 1, 2, 2);
        }
        ctx.globalAlpha = 1;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (!ready) { // Recharging: the button fills back up, with the seconds left.
          ctx.fillStyle = 'rgba(13,10,21,.6)'; ctx.fillRect(b.x + 2, b.y + 2, b.w - 4, (b.h - 4) * Math.min(1, cd / k.cd));
          ctx.font = font(12); ctx.fillStyle = C.ink; ctx.fillText(String(Math.ceil(cd)), cx, cy);
        }
        ctx.globalAlpha = glow; ctx.strokeStyle = on ? '#ffffff' : ready ? k.color : '#3a3052'; ctx.lineWidth = on ? 3 : 2; ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2); ctx.globalAlpha = 1;
        ctx.font = font(7); ctx.fillStyle = ready ? k.color : '#5d5578'; ctx.fillText(k.name, cx, b.y + 44);
        ctx.fillStyle = on ? '#ffffff' : ready ? C.ink : '#5d5578'; ctx.fillText(on ? 'AIM!' : ready ? 'READY' : 'WAIT', cx, b.y + 53);
        ctx.fillStyle = '#5d5578'; ctx.textAlign = 'left'; ctx.fillText(k.key.slice(3), b.x + 4, b.y + 8);
      });
      if (this.state === 'build') this.button(GO_BTN, isBoss(this.wave + 1) ? 'BOSS ▶' : 'GO ▶', 'BONUS +' + Math.floor(this.timer) * 2, isBoss(this.wave + 1) ? '#ff5470' : C.lime, true);
      else this.button(GO_BTN, 'SPEED ' + this.spd + 'x', 'TAP TO CHANGE', C.cyan, this.spd > 1);

      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      if (this.sel && this.choosing) {
        const t = this.sel, cost = enhCost(), off = this.coins < cost;
        BRANCHES[t.type].forEach((b, i) => this.button(BR_BTN[i], b.name, '●' + num(cost), '#ffd27a', false, off));
        this.button(BACK_BTN, 'BACK', '', C.muted, false);
        // What each choice does, on a panel over the bottom of the map.
        ctx.fillStyle = 'rgba(13,10,21,.88)'; ctx.fillRect(0, MAP_H - 58, this.W, 58);
        ctx.fillStyle = '#ffd27a'; ctx.fillRect(0, MAP_H - 58, this.W, 2);
        ctx.font = font(8); ctx.textAlign = 'left';
        BRANCHES[t.type].forEach((b, i) => {
          ctx.fillStyle = '#ffd27a'; ctx.fillText((i + 1) + ' ' + b.name + ':', 10, MAP_H - 40 + i * 20);
          ctx.fillStyle = C.ink; ctx.fillText(b.about, 10 + ctx.measureText((i + 1) + ' ' + b.name + ': ').width, MAP_H - 40 + i * 20);
        });
      } else if (this.sel) {
        const t = this.sel, k = TOWERS[t.type], tier = tierOf(t), cost = nextCost(t), gold = tier > 2 ? '#bff6ff' : '#ffd27a';
        ctx.font = font(9); ctx.fillStyle = tier > 1 ? gold : k.color; ctx.fillText(nameOf(t), 8, ROW_Y + 8);
        ctx.font = font(8); ctx.fillStyle = C.muted;
        ctx.fillText('TIER ' + tier + ' LV ' + t.lv + (t.lv > LEVELS ? '' : '/' + LEVELS), 8, ROW_Y + 25);
        if (cost === null) this.button(UP_BTN, 'TOP LEVEL', '', C.muted, false, true);
        else this.button(UP_BTN, 'UPGRADE', '●' + num(cost), C.lime, false, this.coins < cost);
        if (tier >= TIERS) this.button(ENH_BTN, 'TOP TIER', '', C.muted, false, true);
        else this.button(ENH_BTN, tier > 1 ? 'ENHANCE ★★' : 'ENHANCE ★', '●' + num(enhCost()), tier > 1 ? '#bff6ff' : '#ffd27a', false, this.coins < enhCost());
        this.button(SELL_BTN, 'SELL', '+●' + num(sellValue(t)), C.pink, false);
      } else {
        ctx.font = font(8); ctx.fillStyle = C.muted;
        const tips = ['ARROW: BEATS BATS', 'CANNON: BEATS KNIGHTS', 'ICE: SLOW, HURTS GHOSTS', 'ZAP: SLIMES AND GHOSTS'];
        ctx.fillText(this.aim !== null ? POWERS[this.aim].name + ': TAP THE ROAD' : tips[this.pick], 8, ROW_Y + 8);
        ctx.fillText(this.towers.length ? (grind ? 'GRIND: ' : 'MAP: ') + MAPNAME : 'TAP THE GRASS TO BUILD', 8, ROW_Y + 25);
        this.button(AUTO_BTN, autoOn ? 'AUTO: ON' : 'AUTO: OFF', '', autoOn ? C.lime : C.violet, autoOn); // Purple when off, so it doesn't look like QUIT NOW.
        if (this.quitT > 0) this.button(QUIT_BTN, 'YES, QUIT', '', C.pink, true);
        else this.button(QUIT_BTN, 'QUIT NOW', '', C.muted, false);
      }
    },
  };

  tower._t = { stat, nextCost, enhCost, waveType, waveList, SPECIAL }; // For tests.
  Arcade.register('tower', tower);
})();
