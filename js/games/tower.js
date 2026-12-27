/* Tower Defense. Loaded on demand by js/arcade.js the first time the game is opened.
   Monsters walk along a winding path to the castle. Build towers on the grass to stop them.
   10 monsters getting through ends the game. The waves never stop and get harder each time.
   Five modes, picked before the game: Normal (the leaderboard game), Weekly (one map with one rule, the same for everyone
   all week), Challenges (12 short games with limits, for stars), Grind (harder, with no end in sight) and Sandbox (everything
   is free, to try things out). What a mode changes is in PLAIN, WEEKS and CHALS. */
(() => {
  const { ctx, C, cached, clamp, sfx, store, setScore, over, font, tween, shake, calm, seeded, today } = Arcade;

  const CELL = 40, COLS = 12, ROWS = 14; // The map is 480 x 560, taller than wide. On a phone held sideways it lies on its side: see place().
  const LIVES = 10;
  // Grind mode: fewer coins to start and tougher monsters from wave 1, but no sudden jump after wave 25, so a strong
  // defense can keep going past wave 1000. Tier 3 towers have no top level there, and each level costs more than the last.
  // Waves stop growing at 45 monsters (and 5 bosses), and there are 4x and 8x speeds. No leaderboard: its best stays on this device.
  // In simulated games (27 Dec 2026, with paths, combos and the five bosses) a test player that kept 12 towers and spent its
  // coins every 40 seconds passed wave 1300 on six maps of eight. The dangerous part is the first 50 waves: on the other two it
  // fell on wave 50, and a player with 8 towers in worse places fell on wave 20 on one map and on wave 30 on another.
  // lvBase sets how far a run goes: at 40 the players of 16 Dec 2026 fell near wave 1100, at 18 they were still alive at 3000.
  const GRIND = { coins: 100, maxFoes: 45, maxBoss: 5, lvDmg: 1.25, lvCost: 1.25, lvBase: 30, hp: 1.55, hpQ: 0.00307, hpE: 2.35 };
  let grind = false; // True while a Grind game is on.

  // What a weekly rule, a challenge or a twist (a wave with something odd about it) can change. PLAIN is a Normal game.
  // coins and lives: at the start. towers: the ones you may build. most: how many (0: no limit). pay: coins for a monster.
  // bonus: coins for a wave and for calling the next one early. bossEvery: a boss every so many waves. twists: 'all' is one
  // in every wave. combo: how much a combo counts. cd: how long the powers take to recharge. from: waves that are skipped.
  // noUp: no upgrades. team: a tower without a combo doesn't shoot.
  // The monsters: speed, hp, armor (more of it, growing with the waves), many (how many), size, bub (hits that only pop a
  // bubble), heal (part of its health a second). The towers: sight (how far they see), rate (seconds between shots).
  const PLAIN = {
    coins: 120, lives: LIVES, towers: [0, 1, 2, 3], most: 0, pay: 1, bonus: 1, bossEvery: 10, twists: '', combo: 1, cd: 1, from: 0, noUp: false, team: false,
    speed: 1, hp: 1, armor: 0, many: 1, size: 1, bub: 0, heal: 0, sight: 1, rate: 1,
  };
  let RULE = PLAIN; // This game's.
  // The weekly map's rule: the next one every Monday, so each comes round every 9 weeks (and with another world every time).
  const WEEKS = [
    { name: 'BOSS WEEK', tip: 'A BOSS EVERY 5 WAVES', bossEvery: 5, coins: 160 },
    { name: 'RICH WEEK', tip: '800 COINS, BUT TOUGH MONSTERS', coins: 800, hp: 1.5 },
    { name: 'TWIST WEEK', tip: 'A TWIST IN EVERY WAVE', twists: 'all' },
    { name: 'GLASS CASTLE', tip: 'YOU HAVE ONLY 3 LIVES', lives: 3, coins: 200 },
    { name: 'COMBO WEEK', tip: 'COMBOS COUNT DOUBLE', combo: 2, hp: 1.15 },
    { name: 'FOG WEEK', tip: 'TOWERS SEE 15% LESS FAR', sight: 0.85, coins: 200 },
    { name: 'POWER WEEK', tip: 'METEOR AND FREEZE 3x AS OFTEN', cd: 1 / 3, hp: 1.15 },
    { name: 'NO ICE WEEK', tip: 'THE ICE TOWER IS ON HOLIDAY', towers: [0, 1, 3], coins: 160 },
    { name: 'RUSH WEEK', tip: 'MONSTERS WALK 25% FASTER', speed: 1.25, pay: 1.2 },
  ];
  // The challenges: survive that many waves. 3 stars when no life is lost, 2 for up to three, 1 for more.
  // id is what the stars are saved under, so it never changes. world: see THEMES.
  const CHALS = [
    { id: 'arrows', name: 'ARROWS ONLY', tip: 'ONLY ARROW TOWERS', waves: 10, towers: [0], hp: 2, world: 0 },
    { id: 'five', name: 'FIVE TOWERS', tip: 'BUILD 5 TOWERS AT MOST', waves: 15, most: 5, hp: 1.8, world: 6 },
    { id: 'nopay', name: 'NO PAY DAY', tip: '600 COINS AND NO MORE', waves: 10, coins: 600, pay: 0, bonus: 0, hp: 1.2, world: 2 },
    { id: 'basic', name: 'BASIC TOWERS', tip: 'NO UPGRADES', waves: 12, noUp: true, hp: 0.8, world: 3 },
    { id: 'bombs', name: 'ICE AND BOMBS', tip: 'ONLY CANNON AND ICE', waves: 12, towers: [1, 2], coins: 140, hp: 2.3, world: 1 },
    { id: 'one', name: 'ONE LIFE', tip: 'NOBODY MAY GET THROUGH', waves: 10, lives: 1, hp: 1.7, world: 9 },
    { id: 'bosses', name: 'BOSS RUSH', tip: 'ALL 5 BOSSES IN A ROW', waves: 5, from: 9, coins: 900, bossEvery: 1, hp: 1.8, world: 5 },
    { id: 'fog', name: 'THICK FOG', tip: 'TOWERS SEE 30% LESS FAR', waves: 12, sight: 0.7, hp: 2, world: 4 },
    { id: 'rush', name: 'RUSH HOUR', tip: 'MONSTERS WALK 50% FASTER', waves: 12, speed: 1.5, coins: 180, hp: 2.2, world: 8 },
    { id: 'team', name: 'TEAMWORK', tip: 'ONLY COMBO TOWERS SHOOT', waves: 12, team: true, coins: 150, hp: 2, world: 7 },
    { id: 'half', name: 'HALF PAY', tip: 'MONSTERS PAY HALF', waves: 15, pay: 0.5, hp: 2, world: 10 },
    { id: 'big', name: 'THE BIG ONE', tip: '25000 COINS, FROM WAVE 25', waves: 10, from: 24, coins: 25000, hp: 4, world: 5 },
  ];
  const starsFor = (lost) => (lost <= 0 ? 3 : lost <= 3 ? 2 : 1);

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
  // PLAN: the map as it was made, upright. TURNS to KEEP: the same map the way it lies now, see layMap().
  let PLAN, TURNS, PTS, SEG, LEN, ROAD, TREES, CASTLE, KEEP, THEME, MAPNAME, MAPKEY, PATHK;
  // The special waves, the twists and the bosses are the same for everyone on the same map. WTYPE and WTWIST: the ones worked out so far.
  let WSEED = 1, WTYPE = [], WTWIST = [], BOSSROW = [];
  const dayNo = (day) => { const [y, m, d] = day.split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, d) / 86400000); };
  const weekOf = (day) => Math.floor((dayNo(day) + 3) / 7); // Weeks start on Monday, on the player's own clock.
  const daysLeft = (day) => 7 - ((dayNo(day) + 3) % 7); // 7 on Monday, 1 on Sunday.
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
  function cellsOf(turns) { // The squares a path goes over.
    const on = new Set();
    for (let i = 1; i < turns.length; i++) {
      const [c0, r0] = turns[i - 1], [c1, r1] = turns[i];
      for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++) for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) on.add(c + ',' + r);
    }
    return on;
  }
  // key: what the map is made from, so the same key is always the same map with the same waves. The date for the map of the
  // day, 'week2973' for a weekly map, 'chal-one' for a challenge. world: a number that picks one of the 11 worlds.
  function useMap(key, world) {
    WTYPE = []; WTWIST = []; // These follow the rule of the game too, so they are worked out again for every game.
    if (key === MAPKEY) return;
    MAPKEY = key;
    let seed = 2166136261;
    for (const ch of 'tower' + key) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619) >>> 0;
    WSEED = seed;
    const rnd = seeded(seed), turns = makePath(rnd);
    THEME = THEMES[((world % THEMES.length) + THEMES.length) % THEMES.length];
    MAPNAME = THEME.name + ' ' + PLACES[Math.floor(rnd() * PLACES.length)];
    // Trees (or cacti, rocks...) that nothing can be built on: only a few, a pair side by side and three alone.
    const trees = [], road = cellsOf(turns), end = turns[turns.length - 1][1]; // end: the row of the castle, which is at the right edge.
    const free = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS && !road.has(c + ',' + r) && !trees.some((t) => t[0] === c && t[1] === r)
      && !(c >= COLS - 2 && Math.abs(r - end) <= 1) && !(Math.abs(c - turns[0][0]) <= 1 && r <= 1);
    for (let k = 0, done = 0; k < 60 && !done; k++) { // A pair.
      const c = Math.floor(rnd() * (COLS - 1)), r = Math.floor(rnd() * ROWS);
      if (free(c, r) && free(c + 1, r)) { trees.push([c, r], [c + 1, r]); done = 1; }
    }
    for (let k = 0, n = 0; k < 100 && n < 3; k++) { const c = Math.floor(rnd() * COLS), r = Math.floor(rnd() * ROWS); if (free(c, r)) { trees.push([c, r]); n++; } }
    PLAN = { turns, trees, end };
    layMap();
    // A longer path gives the towers more time to shoot, so the monsters get a little more health to make up for it.
    PATHK = clamp(cellLen(turns) / 36, 1, 1.6);
    // The order the five bosses come in on this map.
    BOSSROW = Object.keys(BOSSES);
    const mix = seeded(seed ^ 0x5bd1e995);
    for (let i = 4; i > 0; i--) { const j = Math.floor(mix() * (i + 1)); [BOSSROW[i], BOSSROW[j]] = [BOSSROW[j], BOSSROW[i]]; }
  }
  // Lays the map down the way the phone is held: as it was made, or a quarter turned, with the cave on the left and the castle
  // at the top. That changes no distance, so the game is the same both ways.
  function layMap() {
    Arcade.dropLayers((k) => k.startsWith('tower-map-')); // The picture of the last map.
    const at = ([c, r]) => (side ? [r, COLS - 1 - c] : [c, r]);
    TURNS = PLAN.turns.map(at);
    PTS = TURNS.map(([c, r]) => ({ x: c * CELL + CELL / 2, y: r * CELL + CELL / 2 }));
    SEG = []; LEN = 0; // Each straight piece of path with its length and the distance along the path where it starts.
    for (let i = 1; i < PTS.length; i++) {
      const a = PTS[i - 1], b = PTS[i], len = Math.hypot(b.x - a.x, b.y - a.y);
      SEG.push({ a, b, len, at: LEN }); LEN += len;
    }
    ROAD = cellsOf(TURNS); // Nothing can be built there, nor on the trees and the three squares of the castle (KEEP).
    TREES = new Set(PLAN.trees.map(at).sort((a, b) => a[1] - b[1]).map(String)); // The lower ones last, so they stand in front.
    const [c, r] = at([COLS - 1, PLAN.end]); CASTLE = { c, r };
    KEEP = new Set([-1, 0, 1].map((d) => String(at([COLS - 1, PLAN.end + d]))));
  }
  function along(d) { // The point that is d pixels along the path.
    d = clamp(d, 0, LEN);
    let s = SEG[0];
    for (const g of SEG) { if (d >= g.at) s = g; else break; }
    const t = s.len ? (d - s.at) / s.len : 0;
    return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t, dx: Math.sign(s.b.x - s.a.x), dy: Math.sign(s.b.y - s.a.y) };
  }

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
  const BRANCHES = [ // about: lines of at most 24 letters.
    [{ id: 'sniper', name: 'SNIPER', about: ['HUGE RANGE, BIG HITS,', 'IGNORES ARMOUR'], top: 'DEADEYE' }, { id: 'volley', name: 'VOLLEY', about: ['SHOOTS 3 MONSTERS', 'AT ONCE'], top: 'ARROW STORM' }],
    [{ id: 'mortar', name: 'MORTAR', about: ['SHOOTS FAR,', 'BIGGER BLAST'], top: 'SIEGE GUN' }, { id: 'fire', name: 'FIRE BOMB', about: ['SETS MONSTERS', 'ON FIRE'], top: 'INFERNO' }],
    [{ id: 'blizzard', name: 'BLIZZARD', about: ['SLOWS EVERY MONSTER', 'IN RANGE'], top: 'ICE AGE' }, { id: 'freeze', name: 'DEEP FREEZE', about: ['ALMOST STOPS', 'ONE MONSTER'], top: 'ABSOLUTE ZERO' }],
    [{ id: 'storm', name: 'STORM', about: ['LIGHTNING JUMPS', 'TO 9 MONSTERS'], top: 'TEMPEST' }, { id: 'overload', name: 'OVERLOAD', about: ['ONE HUGE BOLT,', 'GREAT ON BOSSES'], top: 'MEGA BOLT' }],
  ];
  const branchOf = (t) => (t.br ? BRANCHES[t.type].find((b) => b.id === t.br) : null);
  const tierOf = (t) => t.tier || 1;
  // Paths: at level 5 a tower asks which of two ways it should go before it goes on. It is free, it changes how the tower
  // fights, and the tower keeps it for good, also when it is enhanced. So with the two tier 2 towers there are four ways to
  // grow every tower. (A tower that was enhanced before level 5 picks its path right after.)
  const PATH_LV = 5;
  const PATHS = [
    [{ id: 'poison', name: 'POISON TIPS', color: '#7dff5c', about: ['EVERY HIT GOES ON', 'HURTING FOR 4 SECONDS,', 'RIGHT THROUGH ARMOUR'] }, { id: 'twin', name: 'TWIN SHOT', color: '#ffe08a', about: ['ONE MORE ARROW', 'WITH EVERY SHOT'] }],
    [{ id: 'stun', name: 'STUN SHELLS', color: '#ffe08a', about: ['EVERY BLAST STOPS THE', 'MONSTERS FOR A MOMENT'] }, { id: 'cluster', name: 'CLUSTER BOMBS', color: '#ff8a3d', about: ['EVERY BLAST THROWS OUT', '3 SMALLER BOMBS'] }],
    [{ id: 'brittle', name: 'BRITTLE ICE', color: '#ffb3e6', about: ['SLOWED MONSTERS TAKE', '40% MORE DAMAGE', 'FROM EVERY TOWER'] }, { id: 'burst', name: 'ICE BURST', color: '#bff6ff', about: ['ALSO SLOWS THE', 'MONSTERS AROUND', 'THE ONE IT HITS'] }],
    [{ id: 'charge', name: 'POWER CHARGE', color: '#ffd27a', about: ['EVERY 4TH BOLT HITS', '3 TIMES AS HARD'] }, { id: 'fork', name: 'LONG CHAIN', color: '#ff8af0', about: ['JUMPS TO 3 MORE', 'MONSTERS, AND FURTHER'] }],
  ];
  const pathOf = (t) => (t.path ? PATHS[t.type].find((p) => p.id === t.path) : null);
  const canPath = (t) => !t.path && (t.lv >= PATH_LV || tierOf(t) > 1);
  // Combos: two different towers that touch, also corner to corner, help each other. A tower has each combo once, however
  // many neighbours of that kind there are. What a combo does is in stat(). The key: the two kinds of tower.
  const COMBOS = {
    '01': { name: 'WAR DRUMS', text: 'BOTH SHOOT 15% FASTER', color: '#ffb347' },
    '02': { name: 'FROSTBITE', text: 'ARROWS +40% ON SLOWED MONSTERS', color: '#8df0c8' },
    '03': { name: 'LIVE WIRE', text: 'ARROWS IGNORE ARMOUR, ZAP +15%', color: '#d8ff7a' },
    '12': { name: 'SHATTER', text: 'BLASTS +40% ON SLOWED MONSTERS', color: '#5ce1e6' },
    '13': { name: 'THUNDER', text: 'BLASTS 30% BIGGER, ZAP +15%', color: '#ff8af0' },
    '23': { name: 'SUPERCOLD', text: 'LIGHTNING JUMPS TO 2 MORE', color: '#a78bfa' },
  };
  const comboOf = (a, b) => COMBOS[Math.min(a, b) + '' + Math.max(a, b)];
  const touching = (a, b) => a !== b && Math.abs(a.c - b.c) <= 1 && Math.abs(a.r - b.r) <= 1;
  const nameOf = (t) => { const b = branchOf(t); return !b ? TOWERS[t.type].name : tierOf(t) > 2 ? b.top : b.name; };
  // How far a tower got through a tier's 10 levels, from 0 (level 1) to 2 (level 10).
  const grown = (t, tier) => (tierOf(t) < tier ? 0 : 2 * (Math.min(tierOf(t) > tier ? t.past[tier - 1] : t.lv, LEVELS) - 1) / (LEVELS - 1));
  const stat = (t) => { // A tower's numbers at its tier and level.
    const k = TOWERS[t.type], a = grown(t, 1), b = grown(t, 2), c = grown(t, 3), top = tierOf(t) > 2;
    const s = {
      range: k.range * (1 + 0.12 * a), rate: k.rate * (1 - 0.12 * a), dmg: k.dmg * (1 + 1.2 * a),
      splash: (k.splash || 0) + 6 * a, slow: 0.35 + 0.1 * a, chain: 3 + Math.round(a), jump: 75, shots: 1, pierce: false, burn: 0, area: false,
      keep: t.br === 'storm' ? 0.9 : 0.8, // What is left of a bolt after each jump.
      poison: 0, stun: 0, brittle: 0, burst: 0, charge: 0, // From the paths.
      cold: 0, // Extra damage to slowed monsters, from combos.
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
    switch (t.path) {
      case 'poison': s.poison = s.dmg * 0.5; break; // All of it together, over 4 seconds.
      case 'twin': s.dmg *= 1.45 * s.shots / (s.shots + 1); s.shots++; break; // One more arrow, 45% more damage for all of them together.
      case 'stun': s.stun = 0.4 + 0.2 * tierOf(t); break;
      case 'brittle': s.brittle = s.area ? 0.25 : 0.3 + 0.1 * tierOf(t); break; // Less from a blizzard, which slows everything in range.
      case 'burst': if (s.area) s.range *= 1.25; else s.burst = 45; break; // A blizzard slows everything already: it reaches further.
      case 'charge': s.charge = 3; break;
      case 'fork': s.chain += t.br === 'overload' ? 2 : 3; s.jump *= 1.35; s.keep += 0.05; break;
    }
    const by = (type) => !!t.near && t.near.includes(type), x = RULE.combo; // x: they count double in a Combo Week.
    if (t.type < 2) { // Arrow and cannon.
      if (by(1 - t.type)) s.rate /= 1 + 0.15 * x;
      if (by(2)) s.cold = 0.4 * x;
      if (by(3)) { if (t.type) s.splash *= 1 + 0.3 * x; else s.pierce = true; }
    } else if (t.type === 3) {
      s.dmg *= 1 + 0.15 * x * (by(0) + by(1));
      if (by(2)) s.chain += (t.br === 'overload' ? 1 : 2) * x;
    }
    return s;
  };
  // The same, but only worked out again after something changed (t.s = null).
  const statOf = (t) => t.s || (t.s = stat(t));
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
  const share = (v, all) => (all > 0 ? Math.round(v / all * 100) : 0) + '%';
  // Big amounts (Grind gets into millions of coins) are written short: 250K, 1.5M, 12M.
  const num = (v) => (v >= 1e7 ? Math.floor(v / 1e6) + 'M' : v >= 1e6 ? (Math.floor(v / 1e5) / 10) + 'M' : v >= 1e5 ? Math.floor(v / 1e3) + 'K' : String(Math.floor(v)));

  /* ---------- Monsters ---------- */
  const isBoss = (w) => w > 0 && w % RULE.bossEvery === 0; // Every 10th wave is a boss level.
  const isMini = (w) => w >= 15 && w % 10 === 5 && !isBoss(w); // And halfway between two of them a mini boss walks along.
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
  // The bosses. Each has a trick of its own (see bossStep). hp, speed: times KINDS.boss. vs: whose weak spots it has.
  // A mini boss has the same trick, a third of the health and costs 2 lives instead of 5.
  const BOSSES = {
    ogre: { name: 'OGRE KING', tip: 'HALF DEAD HE STARTS TO RUN', hp: 0.95, speed: 1, armor: 5, vs: '', color: '#a78bfa' },
    queen: { name: 'SLIME QUEEN', tip: 'SHE SPILLS SLIMES. ZAP HER', hp: 0.95, speed: 1, armor: 2, vs: 'slime', color: '#ff6b9a' },
    golem: { name: 'IRON GOLEM', tip: 'HIS SHIELD STOPS ALL HITS', hp: 0.75, speed: 0.95, armor: 8, vs: 'knight', color: '#9fb0d8' },
    witch: { name: 'NIGHT WITCH', tip: 'SHE PUTS TOWERS TO SLEEP', hp: 0.8, speed: 1, armor: 2, vs: 'shaman', color: '#d48bff' },
    count: { name: 'COUNT BAT', tip: 'HE DASHES. ARROWS HURT HIM', hp: 0.75, speed: 1, armor: 0, vs: 'bat', color: '#ff5470' },
  };
  const MINI = { hp: 0.32, pay: 0.4, leak: 2, size: 0.72 };
  // Which one comes in a boss wave, or as the mini boss.
  const bossOf = (w) => BOSSROW[RULE.bossEvery === 1 ? w % 5 : (Math.floor(w / 10) + (w % 10 ? 2 : 4)) % 5];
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
  // Twists: a wave with something odd about it. Most are bad for you and pay more, some are good. One in every five waves
  // from wave 8, two in five from wave 21 (in a Twist Week every wave has one). Shown while you build, like the special waves.
  // Which one comes is dice, but the same dice for everyone on the same map. Grind rolls its own for every game (this.dice).
  // The words are what it changes: see PLAIN.
  const TWISTS = {
    fast: { name: 'FAST FEET', tip: '35% FASTER, +50% COINS', speed: 1.35, pay: 1.5 },
    iron: { name: 'IRON SKIN', tip: 'BIG HITS WORK BEST, +50% COINS', armor: 1, pay: 1.5 },
    giants: { name: 'GIANTS', tip: 'HALF AS MANY, TWICE AS BIG', many: 0.5, hp: 2.4, speed: 0.85, size: 1.45, pay: 2.5 },
    bubbles: { name: 'BUBBLES', tip: 'FIRST 2 HITS ONLY POP, +50% COINS', bub: 2, pay: 1.5 },
    heal: { name: 'TROLL BLOOD', tip: 'THEY KEEP HEALING, +50% COINS', heal: 0.03, pay: 1.5 },
    fog: { name: 'FOG', tip: 'TOWERS SEE LESS FAR, +50% COINS', sight: 0.75, pay: 1.5 },
    tiny: { name: 'TINY ONES', tip: 'TWICE AS MANY, SMALL AND QUICK', many: 1.9, hp: 0.5, speed: 1.2, size: 0.72, pay: 0.75 },
    gold: { name: 'GOLD RUSH', tip: 'EVERY MONSTER PAYS DOUBLE', pay: 2, good: true },
    party: { name: 'TOWER PARTY', tip: 'TOWERS SHOOT 40% FASTER', rate: 1 / 1.4, good: true },
  };
  function twistOf(w, dice = WSEED) {
    if (isBoss(w) || (RULE.twists === 'all' ? w < 3 : !(w >= 8 && w % 5 === 3) && !(w >= 21 && w % 5 === 1))) return null;
    if (WTWIST[w] !== undefined) return WTWIST[w];
    let last = null; // Not the same one twice in a row.
    for (let v = w - 1; v > 0 && v > w - 6 && !last; v--) last = twistOf(v, dice);
    const can = Object.keys(TWISTS).filter((k) => k !== last);
    return (WTWIST[w] = can[Math.floor(seeded(dice + w * 6151)() * can.length) % can.length]);
  }
  // The rule of the game and the twist of a wave put together.
  function modOf(id) {
    const t = TWISTS[id];
    if (!t) return RULE;
    const m = { ...RULE };
    for (const k of ['speed', 'hp', 'many', 'size', 'sight', 'rate', 'pay']) if (t[k]) m[k] *= t[k];
    for (const k of ['armor', 'bub', 'heal']) if (t[k]) m[k] += t[k];
    return m;
  }
  // Powers: the player fires these by hand, so aim and timing matter. They cost nothing but need time to recharge.
  // The meteor's damage grows with the monsters, so it clears small monsters on any wave but only dents a boss.
  const POWERS = [
    { id: 'meteor', name: 'METEOR', key: 'KeyM', cd: 25, r: 70, dmg: 60, color: '#ff8a3d' },
    { id: 'freeze', name: 'FREEZE', key: 'KeyF', cd: 35, r: 95, secs: 3.5, color: '#5ce1e6' },
  ];
  // Monsters get tougher every wave. After wave 25 they get tougher much faster, and after wave 60 faster still, so even a map
  // full of enhanced towers falls in the end and a game doesn't go on for hours. Test players (27 Dec 2026) fell between wave 60
  // and 100, the same as before there were paths and combos. The leaderboard takes at most 500000 points: they got up to 370000.
  const hpMul = (w) => 1 + (w - 1) * 0.22 + (w - 1) * (w - 1) * 0.01 + Math.max(0, w - 25) ** 3 * 0.003 + Math.max(0, w - 60) ** 4 * 0.0012;
  const coinMul = (w) => 1 + (w - 1) * 0.08;
  // Grind: tougher than Normal from the start (about half more health), with no sudden jump later, but they keep
  // growing a little faster than a player's coins, so in the end even the best defense falls (thousands of waves in).
  const hpGrind = (w) => GRIND.hp * (1 + (w - 1) * 0.22 + GRIND.hpQ * (w - 1) ** GRIND.hpE);

  // The list of monsters for a wave, with the wait before each one. many: from the rule or the twist, how many times as many.
  // rnd: the dice. On a weekly map and in a challenge they are the same for everyone, so everybody gets the same monsters.
  function waveList(w, many = 1, rnd = Math.random) {
    const kind = waveType(w);
    if (kind && kind !== 'boss') return specialList(w, kind, many);
    const list = [], gap = Math.max(0.35, 0.9 - w * 0.015) / Math.max(1, many * 0.7);
    const n = Math.max(1, Math.round(Math.min(5 + Math.floor(w * 1.6), grind ? GRIND.maxFoes : 1e9) * many));
    if (kind) {
      const bosses = RULE.bossEvery === 1 ? 1 : Math.max(1, Math.min(Math.floor(w / 10), grind ? GRIND.maxBoss : 1e9));
      for (let i = 0; i < bosses; i++) list.push({ kind: 'boss', boss: bossOf(w), wait: 2 });
      for (let i = 0; i < Math.floor(n / 2); i++) list.push({ kind: rnd() < 0.5 ? 'slime' : 'bat', wait: gap });
      return list;
    }
    for (let i = 0; i < n; i++) {
      let kind = 'slime';
      if (w === 3) kind = 'bat';
      else if (w === 5) kind = i % 2 ? 'knight' : 'slime';
      else {
        const r = rnd();
        if (w >= 5 && r < 0.18 + Math.min(w, 40) * 0.006) kind = 'knight';
        else if (w >= 3 && r < 0.5) kind = 'bat';
      }
      list.push({ kind, wait: kind === 'bat' ? gap * 0.6 : gap });
    }
    if (isMini(w)) list.splice(Math.floor(n / 3), 0, { kind: 'boss', boss: bossOf(w), mini: true, wait: 1 });
    return list;
  }
  function specialList(w, type, many) {
    const list = [], gap = Math.max(0.35, 0.9 - w * 0.015) / Math.max(1, many * 0.7);
    const n = Math.max(1, Math.round(Math.min(5 + Math.floor(w * 1.6), grind ? GRIND.maxFoes : 1e9) * many));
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

  /* ---------- What is saved ----------
     Normal's best is the leaderboard's, and Grind has two numbers of its own ('towergrind' and 'towergrindwave'). The rest is
     one small save: { stars: { <challenge>: 1 to 3 }, week, score, wave }, the last three for the newest weekly map that was
     played. With a leaderboard name it follows the player to every device (SAVES in js/arcade.js).
     The shell knows a best by the name of its board, so this week's best is also kept as 'towerweek2974' (the number of the week). */
  const SAVE = 'arcade:tower-save', FIRST_WEEK = 2974; // The week of 28 December 2026.
  const ruleOf = (week) => WEEKS[(((week - FIRST_WEEK) % WEEKS.length) + WEEKS.length) % WEEKS.length];
  let save = { stars: {}, week: 0, score: 0, wave: 0 };
  function readSave() {
    const whole = (v, most) => Math.min(most, Math.max(0, Math.floor(Number(v)) || 0));
    let s = null; try { s = JSON.parse(localStorage.getItem(SAVE)); } catch (e) {}
    if (!s || typeof s !== 'object') s = {};
    const stars = {}, had = s.stars && typeof s.stars === 'object' ? s.stars : {};
    for (const c of CHALS) { const n = whole(had[c.id], 3); if (n) stars[c.id] = n; }
    save = { stars, week: whole(s.week, 99999), score: whole(s.score, 1e9), wave: whole(s.wave, 1e6) };
    // The copy for the shell: only this week's, and only this player's.
    const now = weekOf(today());
    try { Object.keys(localStorage).forEach((k) => { if (/^arcade:towerweek\d+$/.test(k)) localStorage.removeItem(k); }); } catch (e) {}
    if (save.week === now && save.score) store.set('towerweek' + now, save.score);
  }
  function writeSave(change) { readSave(); change(save); try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch (e) {} } // Read first: another tab can have won something.
  const starCount = () => Object.values(save.stars).reduce((a, n) => a + n, 0);

  /* ---------- Where everything is ----------
     Upright, and on tablets and computers: the map with the buttons under it. On a phone held sideways: the map on its side in
     the middle, the towers to the left of it and the other buttons to the right, under the two thumbs. side: which of the two.
     MAP: where the map is, and how big (k). MID: the middle of it. MW, MH: how big it is in its own pixels, 40 for a square.
     B: where each button and list is. The rules of the game know nothing about how the phone is held, only layMap(), turn() and
     some of the drawings do. */
  const MODES = [{ id: 'normal', n: 1 }, { id: 'week', n: 3 }, { id: 'chal', n: 4 }, { id: 'grind', n: 2 }, { id: 'box', n: 5 }]; // n: how the last mode is saved. (1 and 2 are from before there were five.)
  // The sandbox's tools, over the bottom of the map: ten monsters to send, the wave, the twist, and three ways to start over.
  const SENDS = ['slime', 'bat', 'knight', 'ghost', 'shaman', 'ogre', 'queen', 'golem', 'witch', 'count'];
  const TOOLS = [{ id: '-10', wave: -10 }, { id: '-1', wave: -1 }, { id: '+1', wave: 1 }, { id: '+10', wave: 10 }, { id: '◀', twist: -1 }, { id: '▶', twist: 1 }, { id: 'NEW MAP' }, { id: 'NO MONSTERS' }, { id: 'NO TOWERS' }];
  let side = false, W, H, MAP, MID, MW, MH, B;
  const box = (x, y, w, h) => ({ x, y, w, h });
  // Boxes in rows: n of them, cols next to each other, dx and dy from one to the next.
  const grid = (n, cols, x, y, dx, dy, w, h) => Array.from({ length: n }, (_, i) => box(x + (i % cols) * dx, y + Math.floor(i / cols) * dy, w, h));
  function place(r) { // r: how many times as wide as high the room on a phone held sideways is. 0: upright.
    side = !!r;
    if (side) {
      H = Math.max(384, Math.round(650 / r)); W = Math.round(H * r); // The map is 448 x 384 of it.
      const spare = W - 448, lw = Math.round(clamp(spare * 0.36, 78, 150)), rw = Math.min(spare - lw, 270), y = Math.round((H - 384) / 2); // lw, rw: the columns beside the map.
      MAP = { ...box(Math.round(lw + (spare - lw - rw) / 2), y, 448, 384), k: 0.8 };
      const x = W - rw + 6, w = rw - 12, half = Math.floor((w - 6) / 2), right = (at, h) => box(x, y + at, w, h);
      const nw = Math.round((W - 48) * 0.34), mw = Math.floor((W - nw - 48) / 2), cw = Math.floor((W - 48) / 4), list = clamp(Math.round(W * 0.6), 380, 436);
      B = {
        lives: [8, y + 15], coins: [8, y + 34], money: lw > 90 ? 11 : 9, wave: [x, y + 15], left: [x, y + 34, 'left'], name: [x, y + 186], line: Math.floor(w / 8),
        towers: grid(4, 1, 6, y + 48, 0, 84, lw - 12, 78), go: right(46, 56), powers: grid(2, 2, x, y + 108, half + 6, 0, half, 60),
        up: right(212, 50), enh: right(268, 50), sell: right(324, 54), back: right(324, 54),
        tools: right(184, 48), stats: right(244, 42), auto: right(290, 42), quit: right(336, 42),
        modes: [box(12, y + 40, nw, 320), ...grid(4, 2, nw + 24, y + 40, mw + 12, 166, mw, 154)],
        chals: grid(12, 4, 12, y + 40, cw + 8, 102, cw, 94), chalsBack: box(W - 132, y + 344, 120, 36), goOn: box(12, y + 314, W - list - 36, 58),
        sends: grid(10, 10, MAP.x + 4, y + 216, 44, 0, 42, 46),
        kit: [56, 122, 264, 330].map((q) => box(MAP.x + q, y + 270, 62, 34)).concat([56, 330].map((q) => box(MAP.x + q, y + 307, 62, 34)), [[4, 122], [132, 154], [292, 152]].map(([q, n]) => box(MAP.x + q, y + 344, n, 34))),
        list: { x: W - list - 12, y: y + 22, w: list, n: 6 },
      };
    } else {
      W = COLS * CELL; H = 700; MAP = { ...box(0, 0, W, ROWS * CELL), k: 1 };
      const low = (x, w) => box(x, 662, w, 32); // The lowest row.
      B = {
        lives: [8, 577], coins: [92, 577], money: 11, wave: [186, 577], left: [W - 8, 577, 'right'], name: [8, 670], line: 99,
        towers: grid(4, 4, 6, 594, 63, 0, 59, 60), powers: grid(2, 2, 258, 594, 54, 0, 50, 60), go: box(366, 594, 108, 60), // METEOR and FREEZE are between the towers and GO.
        // With a tower picked: UPGRADE (a level, or its path), ENHANCE (the next tier) and SELL, to the right of its name.
        // While it picks a path or a tier 2 tower: BACK.
        up: low(142, 108), enh: low(254, 122), sell: low(380, 94), back: low(338, 136),
        // Without one: STATS, AUTO and QUIT. (QUIT is where SELL goes, see swap().) In the sandbox TOOLS takes the place of the tips.
        tools: low(6, 178), stats: low(190, 72), auto: low(266, 104), quit: low(374, 100),
        // The menu before a game, and the list of challenges with the big button under it. The results of a game have a button in the same place.
        modes: [box(20, 140, 440, 112), ...grid(4, 2, 20, 262, 225, 148, 215, 138)],
        chals: grid(12, 2, 14, 52, 230, 84, 222, 78), chalsBack: box(90, 604, 300, 54), goOn: box(90, 604, 300, 54),
        // The sandbox's tools, see SENDS and TOOLS.
        sends: grid(10, 10, 6, 392, 47, 0, 45, 46),
        kit: [62, 134, 278, 350].map((q) => box(q, 446, 68, 34)).concat([62, 350].map((q) => box(q, 483, 68, 34)), [[6, 130], [142, 164], [312, 162]].map(([q, n]) => box(q, 520, n, 34))),
        list: { x: 22, y: 58, w: 436, n: 8 }, // The damage list, and how many towers it has room for.
      };
    }
    MID = MAP.x + MAP.w / 2; MW = MAP.w / MAP.k; MH = MAP.h / MAP.k;
  }
  place(0);
  const TOOLS_H = 192; // How much of the map the sandbox's tools hide.
  let autoOn = false; // Auto mode: every wave starts by itself. Kept for the next game too (Play again).
  // Picking a path or a tier 2 tower: two big cards on the map, away from the tower they are for. They are nowhere near the
  // buttons beside the map, so somebody who taps UPGRADE quickly can't pick one by mistake.
  const lowDown = (t, part) => t.y > MH * part; // Is this tower in the lower part of the map?
  const choiceY = (t) => (side ? MAP.y + (lowDown(t, 0.5) ? 4 : 192) : lowDown(t, 0.5) ? 64 : 356);
  const choiceCard = (t, i) => box(MID - 218 + i * 222, choiceY(t) + 36, 214, 140);
  const listRow = (i, y = B.list.y) => box(B.list.x, y + 48 + i * 50, B.list.w, 46); // A line of the damage list.
  const onMap = (p) => inside(p, MAP), spot = (p) => ({ x: (p.x - MAP.x) / MAP.k, y: (p.y - MAP.y) / MAP.k }); // A place on the screen, as a place on the map.
  const inside = (p, b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

  const tower = {
    W, H, color: 'var(--amber)', title: 'Tower Defense', label: 'Score',
    quietScore: true, // Every monster gives points, so they get their own pop instead of a beep each.
    mode: null, // 'normal', 'week', 'chal', 'grind' or 'box' (the sandbox), picked on the menu. Kept for Play again; the menu comes back when the game is closed.
    page: 'modes', // Which page of the menu: 'modes' or 'chals' (the list of challenges).
    week: 0, sent: 0, chal: 0, // The week whose map is played, the week of a friend's link (0: none), and which challenge.
    // Only Normal has the leaderboard. The others keep their bests on this device (see "What is saved").
    get boardId() { return { week: 'towerweek' + this.week, chal: 'towerchal', grind: 'towergrind', box: 'towerbox' }[this.mode] || 'tower'; },
    get noBoard() { return !!this.mode && this.mode !== 'normal'; },
    // Challenge a friend on a weekly map: the link has the week in it (board=towerweek2974), so the friend gets the same map, also later.
    shareText: (s) => (s.board === 'tower' ? null : 'I got ' + s.score + ' points on this weekly Tower Defense map on jurtu.com. You get the same map and the same monsters. Can you beat me?'),
    hint: '<kbd>1</kbd>-<kbd>4</kbd> pick a tower, click the grass to build, click a tower to upgrade or sell. <kbd>Space</kbd> next wave, <kbd>A</kbd> auto mode, <kbd>S</kbd> damage stats, <kbd>M</kbd> meteor, <kbd>F</kbd> freeze (then click the road). On a phone: tap. <kbd>P</kbd> to pause',
    // A phone was turned on its side (r: how wide the room for the game is, see js/arcade.js) or upright again (0).
    wide(r) {
      const was = side; place(r); this.W = W; this.H = H;
      this.hover = this.aimAt = this.swapP = null;
      if (side !== was && PLAN) { layMap(); this.turn(); }
    },
    // In the middle of a game: everything on the map goes along with it, a quarter to the left or back.
    turn() {
      const go = (o, x, y, far) => { if (o[x] !== undefined) [o[x], o[y]] = side ? [o[y], far - o[x]] : [far - o[y], o[x]]; };
      const all = COLS * CELL, a = side ? -Math.PI / 2 : Math.PI / 2;
      for (const t of this.towers) { go(t, 'c', 'r', COLS - 1); go(t, 'x', 'y', all); t.aim += a; }
      for (const e of this.foes) { go(e, 'x', 'y', all); go(e, 'dx', 'dy', 0); }
      for (const q of this.shots) { go(q, 'x', 'y', all); go(q, 'sx', 'sy', all); go(q, 'tx', 'ty', all); if (q.a !== undefined) q.a += a; }
      for (const b of this.bolts) for (const q of b.pts) go(q, 'x', 'y', all);
      for (const b of this.bits) { go(b, 'x', 'y', all); go(b, 'vx', 'vy', 0); }
      for (const q of this.pops) go(q, 'x', 'y', all);
    },
    reset() {
      readSave();
      // A friend's challenge link goes straight into its mode: Normal, the one with the leaderboard, or that week's map.
      if (!this.mode && !this.linked) {
        this.linked = true;
        const q = new URLSearchParams(location.search);
        if (q.get('play') === 'tower' && q.has('beat')) {
          const w = Number((/^towerweek(\d{4})$/.exec(q.get('board') || '') || [])[1] || 0);
          this.mode = w ? 'week' : 'normal';
          if (w >= FIRST_WEEK - 1 && w <= weekOf(today()) + 1) this.sent = w;
        }
      }
      if (this.won && this.mode === 'chal') { this.mode = null; this.page = 'chals'; } // Play again after a challenge is won: the list, to pick the next one.
      this.won = false;
      const m = this.mode, day = today(); // A new day while the page stayed open: the next game gets the new map.
      this.week = this.sent || weekOf(day);
      grind = m === 'grind'; this.free = m === 'box';
      RULE = m === 'week' ? { ...PLAIN, ...ruleOf(this.week) } : m === 'chal' ? { ...PLAIN, ...CHALS[this.chal] } : grind ? { ...PLAIN, coins: GRIND.coins } : PLAIN;
      if (m === 'week') useMap('week' + this.week, this.week - FIRST_WEEK + 5);
      else if (m === 'chal') useMap('chal-' + RULE.id, RULE.world);
      else if (this.free && this.boxMap) useMap(this.boxMap.key, this.boxMap.world);
      else useMap(day, dayNo(day));
      bought = 0;
      this.t = 0; this.score = 0; this.coins = RULE.coins; this.lives = RULE.lives; this.lost = 0; this.wave = RULE.from; this.ended = false; this.result = null;
      this.goal = m === 'chal' ? RULE.from + RULE.waves : 0; // The last wave of a challenge.
      this.towers = []; this.sold = []; this.links = []; this.powerDealt = 0; // powerDealt: the damage meteors did.
      this.foes = []; this.shots = []; this.bolts = []; this.bits = []; this.pops = [];
      this.pick = RULE.towers[0]; this.sel = null; this.choosing = null; this.panel = null; this.hover = null; this.spd = 1; this.hurt = 0;
      this.state = m ? 'build' : 'menu'; this.timer = m === 'week' || m === 'chal' ? 40 : 20; this.queue = []; this.spawnIn = 0; this.quitT = 0; this.buildT = 0;
      this.dice = grind ? Math.floor(Math.random() * 1e9) : WSEED; // For the twists.
      this.twist = this.boxTwist = null; this.mod = RULE; // This wave's twist, and everything it and the rule change (modOf).
      this.pow = POWERS.map(() => ({ cd: 0 })); this.aim = null; this.aimAt = null; this.waveT = 0;
      this.bossT = 0; this.bossT0 = 1; this.bossAll = 0; this.bossN = 0; this.bossHp = 0; this.bossIs = '';
      this.known = {}; this.news = null; // The combos made in this game, and the sign for a new one.
      this.banner = m === 'chal' ? RULE.name : m === 'week' ? 'WEEKLY MAP: ' + MAPNAME : m === 'box' ? 'SANDBOX: EVERYTHING IS FREE' : (grind ? 'GRIND MODE: ' : "TODAY'S MAP: ") + MAPNAME;
      this.bannerT = m ? 4 : 0; this.bannerX = { x: 0 };
      this.last = (MODES.find((x) => x.n === store.get('tower-mode')) || MODES[0]).id; // The mode picked last time is lit up on the menu.
      setScore(0); Arcade.best(this.boardId);
    },
    stop() { this.mode = null; this.page = 'modes'; this.sent = 0; this.won = false; grind = false; RULE = PLAIN; },
    pickMode(id) {
      if (id !== 'chal') { this.begin(id); return; }
      this.page = 'chals'; this.last = 'chal'; store.set('tower-mode', 4); sfx.tone(660, 0.06, 'square', 0.03, 880);
    },
    begin(mode, chal = 0) {
      this.mode = mode; this.chal = chal; this.page = 'modes'; store.set('tower-mode', MODES.find((x) => x.id === mode).n);
      sfx.tone(mode === 'grind' ? 330 : 660, 0.08, 'square', 0.04, mode === 'grind' ? 165 : 990);
      this.reset();
    },

    /* ---------- Input ---------- */
    key(e, down) {
      if (!down) return;
      const digit = Number((/^(?:Digit|Numpad)(\d)$/.exec(e.code) || [])[1] || 0), enter = (e.code === 'Space' || e.code === 'Enter') && !e.repeat;
      if (this.state === 'menu') {
        if (this.page === 'chals') { if (digit) this.begin('chal', digit - 1); else if (e.code === 'Backspace') this.page = 'modes'; }
        else if (MODES[digit - 1]) this.pickMode(MODES[digit - 1].id);
        else if (enter) this.pickMode(this.last);
        return;
      }
      if (this.state === 'end') { if (enter) this.goOn(); return; }
      if (this.panel === 'stats') { if (enter || e.code === 'KeyS') this.panel = null; return; }
      if (this.choosing && (digit === 1 || digit === 2)) return this.choose(digit - 1);
      if (digit && TOWERS[digit - 1]) return this.pickTower(digit - 1);
      if (e.code === 'Space' && !e.repeat) this.goButton();
      if (e.code === 'KeyA' && !e.repeat) this.toggleAuto();
      if (e.code === 'KeyS' && !e.repeat) this.openStats();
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
      if (this.aiming && this.aim !== null && this.aimAt && onMap(this.aimAt)) this.usePower(this.aim, spot(this.aimAt));
      this.aiming = false;
    },
    cancel() { this.aiming = false; },
    // Esc closes what is open on top of the map, or goes back from the list of challenges, before it closes the game.
    esc() {
      if (this.state === 'menu') { if (this.page === 'modes') return false; this.page = 'modes'; return true; }
      if (!this.choosing && !this.panel) return false;
      this.choosing = null; this.panel = null; return true;
    },
    // Some buttons put other buttons in the same place (BACK: SELL, a mode card: the map). The second tap of a quick double
    // tap was meant for the first button, so for a moment after such a change a tap in that same place doesn't count.
    swap() {
      this.swapAt = performance.now(); this.swapP = this.hover && { x: this.hover.x, y: this.hover.y };
      if (Arcade.touch) this.hover = null; // The finger is gone: nothing should light up where it was.
    },
    tap() {
      const p = this.hover, s = this.swapP;
      if (!p || (s && performance.now() - this.swapAt < 400 && Math.hypot(p.x - s.x, p.y - s.y) < 40)) return;
      if (this.state === 'menu') return this.tapMenu(p);
      if (this.state === 'end') return this.goOn();
      if (this.panel === 'stats') return this.tapStats(p);
      if (this.choosing) {
        const i = [0, 1].findIndex((n) => inside(p, choiceCard(this.sel, n)));
        if (i >= 0) return this.choose(i);
        if (onMap(p) || inside(p, B.back)) { this.choosing = null; this.swap(); return; }
      }
      if (onMap(p)) {
        if (this.onTools(p)) return this.tapTools(p);
        return this.aim !== null ? this.usePower(this.aim, spot(p)) : this.tapMap(spot(p));
      }
      for (let i = 0; i < POWERS.length; i++) if (inside(p, B.powers[i])) return this.powerButton(i);
      this.aim = null; // Any other button puts the power away.
      for (let i = 0; i < TOWERS.length; i++) if (inside(p, B.towers[i])) return this.pickTower(i);
      if (inside(p, B.go)) return this.goButton();
      if (this.choosing) return;
      if (this.sel) {
        if (inside(p, B.up)) return this.upgrade();
        if (inside(p, B.enh)) return this.enhanceButton();
        if (inside(p, B.sell)) { this.swap(); return this.sell(); }
        return;
      }
      if (inside(p, B.stats)) return this.openStats();
      if (inside(p, B.auto)) return this.toggleAuto();
      if (inside(p, B.quit)) return this.quit();
      if (this.free && inside(p, B.tools)) { this.panel = this.panel ? null : 'tools'; sfx.tone(520, 0.05, 'square', 0.03); }
    },
    tapMenu(p) {
      if (this.page === 'modes') { const b = MODES.find((m, n) => inside(p, B.modes[n])); if (b) { this.pickMode(b.id); this.swap(); } return; }
      const i = CHALS.findIndex((c, n) => inside(p, B.chals[n]));
      if (i >= 0) { this.begin('chal', i); this.swap(); return; }
      if (inside(p, B.chalsBack)) { this.page = 'modes'; this.swap(); sfx.tone(520, 0.05, 'square', 0.03); }
    },
    pickTower(i) {
      if (!RULE.towers.includes(i)) { this.no('NO ' + TOWERS[i].name + ' TOWERS IN THIS GAME'); return; }
      this.pick = i; this.sel = null; this.choosing = null; sfx.tone(660, 0.05, 'square', 0.03);
    },
    no(text) { this.say(text); sfx.tone(140, 0.08, 'square', 0.03); }, // Something that can't be done right now.
    // Everything in the sandbox is free. pay: takes the coins, or says that there are not enough.
    canPay(cost) { return this.free || this.coins >= cost; },
    pay(cost) {
      if (!this.canPay(cost)) { this.no('NOT ENOUGH COINS'); return false; }
      if (!this.free) this.coins -= cost;
      return true;
    },
    toggleAuto() {
      autoOn = !autoOn;
      this.say(autoOn ? 'AUTO ON: WAVES START BY THEMSELVES' : 'AUTO OFF');
      sfx.tone(autoOn ? 880 : 440, 0.06, 'square', 0.03, autoOn ? 1320 : 330);
    },

    /* ---------- The end of a game ---------- */
    // QUIT NOW ends the game and keeps the score (it goes on the leaderboard), instead of leaving and losing it.
    // The first tap only asks, so a finger that misses GO or a tower button doesn't end a long game.
    quit() {
      if (this.quitT <= 0) { this.quitT = 2.5; this.say(this.free ? 'TAP AGAIN TO LEAVE THE SANDBOX' : 'TAP QUIT AGAIN TO END'); sfx.tone(300, 0.06, 'square', 0.03); return; }
      this.quitT = 0;
      if (this.free) { this.mode = null; this.boxMap = null; this.reset(); this.swap(); return; } // There is nothing to save: back to the menu.
      this.finish('You stopped on wave ' + Math.max(1, this.wave - RULE.from) + '.');
    },
    // What a game was worth is saved right away. Then come its results (which tower did the most damage), until the player goes
    // on to the usual game over box (goOn). won: a challenge was won. now: without the results, because the player leaves.
    // Normal: the score goes on the leaderboard. The other modes have none, so their bests are only kept with the player.
    finish(why, won, now) {
      this.ended = true; this.won = !!won;
      this.sel = null; this.choosing = null; this.panel = null; this.aim = null; this.bannerT = 0;
      const w = Math.max(1, this.wave), r = this.result = { score: null, title: '', text: why, big: 'WAVE ' + w, line: 'SCORE ' + this.score };
      if (grind) {
        const best = store.get('towergrind'), bestW = store.get('towergrindwave') || 0;
        if (this.score > 0 && (best === null || this.score > best)) store.set('towergrind', this.score);
        if (w > bestW) store.set('towergrindwave', w);
        Arcade.best('towergrind');
        r.text += ' Score ' + this.score + '. ' + (w > bestW && bestW ? 'A new Grind best!' : 'Your best in Grind: wave ' + Math.max(w, bestW) + '.');
      } else if (this.mode === 'chal') {
        const n = won ? starsFor(this.lost) : 0, c = CHALS[this.chal];
        if (won) writeSave((s) => { s.stars[c.id] = Math.max(s.stars[c.id] || 0, n); });
        r.stars = n; r.big = won ? 'CHALLENGE WON!' : 'NOT THIS TIME'; r.line = c.name + (won ? '' : ': WAVE ' + Math.max(1, this.wave - RULE.from) + ' OF ' + RULE.waves);
        r.title = won ? 'Challenge won!' : '';
        if (won) r.text = n + (n === 1 ? ' star. ' : ' stars. ') + (n === 3 ? 'You lost no lives at all!' : 'For 3 stars, lose no lives.') + ' You have ' + starCount() + ' of ' + CHALS.length * 3 + ' stars.';
      } else {
        r.score = this.score; r.text += ' Score ' + this.score + '.';
        // Only this week's best is kept, not that of an older week from a friend's link.
        if (this.mode === 'week' && this.score > 0 && this.week === weekOf(today())) writeSave((s) => { if (s.week !== this.week || this.score > s.score) Object.assign(s, { week: this.week, score: this.score, wave: w }); });
      }
      const { all, sum } = this.ranking();
      if (all.length) r.text += ' Most damage: ' + nameOf(all[0]).toLowerCase() + ' (' + share(all[0].dealt, sum) + ').';
      if (now || !all.length) { this.goOn(true); return; }
      this.state = 'end'; this.endT = 0; this.pops = [];
      if (won) for (let i = 0; i < r.stars; i++) setTimeout(() => sfx.tone(660 + i * 220, 0.18, 'square', 0.05, 990 + i * 330), 120 + i * 350); // With the stars (drawResults).
      else sfx.tone(110, 0.5, 'sawtooth', 0.05, 50);
    },
    // now: also when the results have only just come up (a tap that was meant for the game doesn't close them).
    goOn(now) {
      const r = this.result;
      if (!r || r.done || (!now && this.endT < 0.8)) return;
      r.done = true; over(r.score, r.text, r.title || undefined);
    },
    // Leaving in the middle of a game (BACK or Esc): it counts, like QUIT NOW.
    finishNow() {
      if (this.state === 'end') this.goOn(true);
      else if (!this.ended && this.state !== 'menu' && this.score > 0 && !this.free) this.finish('You left on wave ' + Math.max(1, this.wave - RULE.from) + '.', false, true);
    },

    /* ---------- Statistics ---------- */
    // Every tower of this game that did any damage, also the sold ones, the best first. sum: all damage together, with the
    // meteors. kinds: how much each kind of tower did.
    ranking() {
      const all = this.towers.concat(this.sold).filter((t) => t.dealt > 0).sort((a, b) => b.dealt - a.dealt), kinds = TOWERS.map(() => 0);
      for (const t of all) kinds[t.type] += t.dealt;
      return { all, kinds, sum: kinds.reduce((a, v) => a + v, 0) + this.powerDealt };
    },
    openStats() { this.panel = 'stats'; this.aim = null; this.choosing = null; sfx.tone(660, 0.05, 'square', 0.03, 880); }, // The game waits while they are open.
    tapStats(p) {
      const t = this.ranking().all.slice(0, B.list.n).find((o, i) => inside(p, listRow(i)));
      this.panel = null; this.swap();
      if (t && this.towers.includes(t)) this.sel = t; // A tap on a line shows where that tower is.
    },

    /* ---------- Sandbox ---------- */
    onTools(p) { return this.panel === 'tools' && p.y >= MAP.y + MAP.h - TOOLS_H; },
    tapTools(p) {
      const i = SENDS.findIndex((k, n) => inside(p, B.sends[n])), b = TOOLS.find((o, n) => inside(p, B.kit[n])), ids = [null].concat(Object.keys(TWISTS));
      if (i >= 0) {
        if (this.foes.length > 120) { this.no('THAT IS ENOUGH MONSTERS'); return; }
        this.spawn(BOSSES[SENDS[i]] ? { kind: 'boss', boss: SENDS[i] } : { kind: SENDS[i] });
        sfx.tone(300, 0.08, 'sawtooth', 0.03, 500);
        return;
      }
      if (!b) return;
      sfx.tone(520, 0.05, 'square', 0.03);
      if (b.wave) {
        if (this.state !== 'build') { this.no('WAIT FOR THE WAVE TO END'); return; }
        this.wave = clamp(this.wave + b.wave, 0, 998);
      } else if (b.twist) {
        this.boxTwist = this.twist = ids[(ids.indexOf(this.boxTwist) + b.twist + ids.length) % ids.length]; this.mod = modOf(this.twist);
      } else if (b.id === 'NEW MAP') {
        const n = Math.floor(Math.random() * 1e9);
        this.boxMap = { key: 'box' + n, world: THEMES.indexOf(THEME) + 1 + (n % (THEMES.length - 1)) }; // Never the same world twice in a row.
        this.reset(); this.panel = 'tools';
      } else if (b.id === 'NO MONSTERS') {
        this.foes = []; this.queue = []; this.shots = [];
        if (this.state === 'wave') this.endWave();
      } else { this.towers = []; this.sold = []; this.shots = []; this.powerDealt = 0; this.sel = null; this.link(); }
    },

    /* ---------- Powers ---------- */
    // The button only gets the power ready. The next tap on the map drops it there.
    powerButton(i) {
      const k = POWERS[i];
      if (this.aim === i) { this.aim = null; return; }
      if (this.pow[i].cd > 0) { this.no(k.name + ' IS READY IN ' + Math.ceil(this.pow[i].cd)); return; }
      if (this.state !== 'wave' && !this.foes.length) { this.say('SAVE IT FOR THE MONSTERS'); return; }
      this.aim = i; this.aimAt = null; this.sel = null; this.choosing = null; this.panel = null;
      this.say('TAP THE ROAD TO ' + (i ? 'FREEZE' : 'DROP IT'));
      sfx.tone(i ? 1500 : 500, 0.07, 'square', 0.03, i ? 900 : 800);
    },
    usePower(i, p) {
      const k = POWERS[i];
      this.aim = null; this.aimAt = null;
      if (this.pow[i].cd > 0) return;
      this.pow[i].cd = this.free ? 1 : k.cd * RULE.cd; this.bannerT = 0;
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

    /* ---------- Building ---------- */
    tapMap(p) {
      const c = Math.floor(p.x / CELL), r = Math.floor(p.y / CELL);
      const there = this.towers.find((t) => t.c === c && t.r === r);
      this.choosing = null;
      if (there) { this.sel = this.sel === there ? null : there; this.panel = null; return; } // Its cards and the sandbox's tools need the same room.
      if (this.sel) { this.sel = null; return; } // A tap next to a picked tower just lets go of it.
      if (!this.canBuild(c, r)) { sfx.tone(140, 0.08, 'square', 0.03); return; }
      if (RULE.most && this.towers.length >= RULE.most) { this.no(RULE.most + ' TOWERS AT MOST. SELL ONE FIRST'); return; }
      const k = TOWERS[this.pick];
      if (!this.pay(k.cost)) return;
      const t = { type: this.pick, c, r, x: c * CELL + CELL / 2, y: r * CELL + CELL / 2, tier: 1, lv: 1, spent: k.cost, cool: 0, aim: 0, kick: 0, sleep: 0, dealt: 0, kills: 0, pop: { s: 0 } };
      this.towers.push(t); this.link();
      tween(t.pop, { s: 1 }, 380, { ease: 'back' }); // It pops up out of the ground.
      this.puff(t.x, t.y, '#d8c79a', 10);
      sfx.tone(392, 0.08, 'square', 0.04, 784);
      // New combos: their names over the tower, and the first time in a game a sign with what it does.
      t.near.forEach((type, i) => {
        const key = Math.min(type, t.type) + '' + Math.max(type, t.type), k2 = COMBOS[key];
        this.float(t.x, t.y - 26 - i * 13, k2.name, k2.color);
        if (!this.known[key]) { this.known[key] = 1; this.news = { title: 'COMBO: ' + k2.name, tip: k2.text, color: k2.color, t: 4 }; }
      });
      if (t.near.length) [659, 880, 1175].forEach((f, n) => setTimeout(() => sfx.tone(f, 0.07, 'square', 0.03), 90 + n * 60));
    },
    canBuild(c, r) {
      return c >= 0 && c < MW / CELL && r >= 0 && r < MH / CELL && !ROAD.has(c + ',' + r)
        && !TREES.has(c + ',' + r) && !KEEP.has(c + ',' + r) && !this.towers.some((t) => t.c === c && t.r === r);
    },
    // Who touches whom, worked out again when a tower is built or sold. near: the kinds of tower next to it, each a combo.
    // links: the pairs that get a cable between them, for every combo of a tower one, to the nearest neighbour of that kind.
    link() {
      const done = new Set();
      this.links = [];
      this.towers.forEach((t, i) => {
        t.near = []; t.s = null;
        for (let type = 0; type < TOWERS.length; type++) {
          let best = -1, far = 9;
          if (type !== t.type) this.towers.forEach((o, n) => { const d = Math.abs(o.c - t.c) + Math.abs(o.r - t.r); if (o.type === type && d < far && touching(o, t)) { far = d; best = n; } });
          if (best < 0) continue;
          t.near.push(type);
          const key = Math.min(i, best) + ',' + Math.max(i, best);
          if (!done.has(key)) { done.add(key); this.links.push({ a: t, b: this.towers[best], color: comboOf(t.type, type).color }); }
        }
      });
    },
    goButton() {
      if (this.state === 'build') {
        const bonus = this.goBonus();
        if (bonus > 0) { this.coins += bonus; const g = spot({ x: B.go.x + B.go.w / 2, y: B.go.y + 20 }); this.float(g.x, Math.min(g.y, MH - 8), '+' + bonus, C.amber); } // On the map, next to the button.
        this.startWave();
      } else { // The speed button: 1x, 2x, 3x, and in Grind and the sandbox 1x, 2x, 4x, 8x.
        const list = grind || this.free ? [1, 2, 4, 8] : [1, 2, 3];
        this.spd = list[(list.indexOf(this.spd) + 1) % list.length];
        sfx.tone(this.spd > 1 ? 440 * this.spd : 520, 0.06, 'square', 0.03);
      }
    },
    goBonus() { return this.free ? 0 : Math.round(Math.floor(Math.min(20, this.timer)) * 2 * RULE.bonus); }, // 2 coins for every second left.
    upgrade() { // One more level. At level 5 it asks for a path first.
      const t = this.sel; if (!t) return;
      if (RULE.noUp) { this.no('NO UPGRADES IN THIS CHALLENGE'); return; }
      if (canPath(t)) { this.choosing = 'path'; this.swap(); sfx.tone(660, 0.05, 'square', 0.03, 880); return; }
      const cost = nextCost(t);
      if (cost === null) { this.say(tierOf(t) < TIERS ? 'TOP LEVEL. ENHANCE IT FOR MORE' : 'THAT TOWER IS MAXED'); return; }
      if (!this.pay(cost)) return;
      t.spent += cost; t.s = null;
      t.lv = !this.free ? t.lv + 1 : t.path ? LEVELS : PATH_LV; // In the sandbox one tap goes all the way.
      t.pop = { s: 1.25 }; tween(t.pop, { s: 1 }, 400, { ease: 'elastic' });
      this.puff(t.x, t.y, TOWERS[t.type].color, 8);
      sfx.tone(523 + Math.min(t.lv, 12) * 40, 0.07, 'square', 0.03, 784 + Math.min(t.lv, 12) * 40);
      if (canPath(t)) this.say('LEVEL ' + PATH_LV + ': PICK A PATH');
    },
    // ENHANCE: tier 1 first asks which of its two tier 2 towers, tier 2 goes straight on to its tier 3 form.
    enhanceButton() {
      const t = this.sel; if (!t) return;
      if (RULE.noUp) { this.no('NO UPGRADES IN THIS CHALLENGE'); return; }
      if (tierOf(t) >= TIERS) { this.say('THAT IS THE TOP TIER'); return; }
      if (!this.canPay(enhCost())) { this.no('ENHANCING COSTS ' + num(enhCost()) + ' COINS'); return; }
      if (tierOf(t) === 1) { this.choosing = 'enhance'; this.swap(); sfx.tone(660, 0.05, 'square', 0.03); return; }
      this.grow(t, branchOf(t).top);
    },
    choose(i) { if (this.choosing === 'path') this.takePath(i); else this.enhance(i); }, // One of the two cards.
    takePath(i) {
      const t = this.sel; if (!t || !canPath(t)) return;
      const p = PATHS[t.type][i];
      t.path = p.id; t.s = null; this.choosing = null; this.swap();
      t.pop = { s: 1.4 }; tween(t.pop, { s: 1 }, 500, { ease: 'elastic' });
      this.puff(t.x, t.y, p.color, 22);
      this.bits.push({ x: t.x, y: t.y, ring: 34, life: 0.4, max: 0.4, color: p.color });
      this.say(p.name + '!');
      [523, 784, 1047].forEach((f, n) => setTimeout(() => sfx.tone(f, 0.07, 'square', 0.035), n * 70));
    },
    enhance(i) { // Tier 1 into one of its two tier 2 towers.
      const t = this.sel; if (!t || t.br) return;
      if (!this.canPay(enhCost())) { this.no('NOT ENOUGH COINS'); return; }
      t.br = BRANCHES[t.type][i].id; this.choosing = null;
      this.grow(t, BRANCHES[t.type][i].name);
    },
    grow(t, name) { // Pays for the enhancement and goes up a tier: level 1 of the new tower. The next one costs more.
      const cost = enhCost(); this.swap();
      if (!this.pay(cost)) return;
      t.spent += cost; t.s = null; bought++;
      t.past = (t.past || []).concat(t.lv); t.tier = tierOf(t) + 1; t.lv = 1;
      t.pop = { s: 1.6 }; tween(t.pop, { s: 1 }, 600, { ease: 'elastic' });
      this.puff(t.x, t.y, t.tier > 2 ? '#bff6ff' : '#ffd27a', 24); this.puff(t.x, t.y, TOWERS[t.type].color, 14);
      this.say(name + '!');
      [523, 659, 784, 1047].forEach((f, n) => setTimeout(() => sfx.tone(f, 0.08, 'square', 0.035), n * 70));
    },
    sell() {
      const t = this.sel; if (!t) return;
      const v = sellValue(t);
      if (!this.free) { this.coins += v; this.float(t.x, t.y - 10, '+' + v, C.amber); }
      this.towers = this.towers.filter((o) => o !== t); this.sold.push(t); this.sel = null; this.choosing = null;
      this.link();
      this.puff(t.x, t.y, '#8a7a5a', 12);
      sfx.tone(600, 0.1, 'triangle', 0.05, 300);
    },

    /* ---------- Waves ---------- */
    // The twist of the wave that comes next, or null.
    nextTwist() { return this.free ? this.boxTwist : twistOf(this.wave + 1, this.dice); },
    startWave() {
      this.twist = this.nextTwist(); this.mod = modOf(this.twist);
      this.wave++; this.state = 'wave'; this.spawnIn = 0.4; this.waveT = 0;
      this.queue = waveList(this.wave, this.mod.many, this.mode === 'week' || this.mode === 'chal' ? seeded(WSEED + this.wave * 7907) : Math.random);
      const bosses = this.queue.filter((q) => q.boss);
      this.bossN = bosses.length; this.bossAll = 0;
      if (this.bossN) { this.bossIs = bosses[0].boss; this.bossHp = this.foeHp(bosses[0]); this.bossAll = this.bossN * this.bossHp; }
      if (isBoss(this.wave)) {
        // A boss level gets a big red card instead of the small banner, and a health bar for all its bosses together.
        this.bossT = this.bossT0 = this.spd > 2 ? 1.3 : 2.6; this.bannerT = 0; // Shorter when the game runs fast.
        sfx.tone(160, 0.3, 'sawtooth', 0.05, 70); setTimeout(() => sfx.tone(110, 0.45, 'sawtooth', 0.05, 55), 260);
        if (!calm()) shake(5, 500);
        return;
      }
      const sp = SPECIAL[waveType(this.wave)] || TWISTS[this.twist];
      this.say(sp ? sp.name + '!' : this.bossN ? 'MINI BOSS: ' + BOSSES[this.bossIs].name : BANNERS[this.wave] || 'WAVE ' + (this.wave - RULE.from));
      sfx.tone(sp ? 260 : 330, 0.25, 'sawtooth', 0.04, sp ? 520 : 440);
    },
    // Health left in this wave's bosses: the ones on the road and the ones still to come.
    bossLeft() {
      let hp = 0;
      for (const e of this.foes) if (e.kind === 'boss') hp += Math.max(0, e.hp);
      for (const q of this.queue) if (q.boss) hp += this.bossHp;
      return hp;
    },
    endWave() {
      const bonus = Math.round((15 + this.wave * 3) * RULE.bonus), boss = isBoss(this.wave);
      this.coins += bonus; this.score += this.wave * 10; setScore(this.score);
      this.state = 'build'; this.timer = 12; this.buildT = 0;
      this.twist = this.boxTwist; this.mod = modOf(this.twist);
      if (this.goal && this.wave >= this.goal) { this.finish('You survived all ' + RULE.waves + ' waves.', true); return; }
      // Grind is long, so every boss wave beaten gives one life back (up to 10).
      if (grind && boss && this.lives < LIVES) { this.lives++; this.say('BOSS BEATEN  +1 ♥'); sfx.win(); return; }
      this.say((boss ? 'BOSS LEVEL BEATEN' : 'WAVE ' + (this.wave - RULE.from) + ' DONE') + (bonus && !this.free ? '  +' + num(bonus) + (boss ? '' : ' COINS') : ''));
      sfx.win();
    },
    // How much health a monster from waveList gets on this wave.
    foeHp(q) {
      const b = BOSSES[q.boss], w = Math.max(1, this.wave);
      return Math.max(1, Math.round(KINDS[q.kind].hp * (b ? b.hp * (q.mini ? MINI.hp : 1) : 1) * (grind ? hpGrind : hpMul)(w) * PATHK * (q.hpK || 1) * this.mod.hp));
    },
    // q: an entry of waveList. at: how far along the path it starts (for the slimes that a Slime Queen spills).
    spawn(q, at = 0) {
      const k = KINDS[q.kind], b = BOSSES[q.boss], m = this.mod, w = Math.max(1, this.wave), hp = this.foeHp(q), size = m.size * (q.mini ? MINI.size : q.spilt ? 0.75 : 1);
      const worth = Math.max(1, Math.round(k.reward * coinMul(w) * (q.mini ? MINI.pay : q.spilt ? 0.25 : 1))), p = along(at);
      this.foes.push({ kind: q.kind, boss: q.boss, mini: !!q.mini, vs: VS[b ? b.vs : q.kind], hp, max: hp, speed: k.speed * (b ? b.speed : 1) * (1 + Math.min(w, 40) * 0.005) * m.speed, d: at,
        r: k.r * size, size, armor: (b ? b.armor : k.armor) + m.armor * (2 + w * 0.5), leak: q.mini ? MINI.leak : k.leak,
        reward: Math.max(1, Math.round(worth / m.many)), pay: Math.round(worth * m.pay), // reward: points, pay: coins. A twist never makes a wave worth more points.
        bub: m.bub, slow: 0, slowF: 0, hit: 0, stun: 0, spilt: 0, cyc: 0, x: p.x, y: p.y, dx: p.dx, dy: p.dy, wob: Math.random() * 6 });
    },
    // Ice. brittle: slowed like this, it takes that much more damage from everybody.
    chill(e, slow, brittle) {
      e.slowF = e.slow > 0 ? Math.max(e.slowF, slow) : slow;
      e.brittle = Math.max(e.slow > 0 ? e.brittle || 0 : 0, brittle);
      e.slow = 1.6; this.puff(e.x, e.y, '#bff6ff', 4);
    },
    // Each boss has its own trick. v: how fast it would walk now. Answers how fast it does.
    bossStep(e, v, dt) {
      e.cyc += dt;
      if (e.boss === 'ogre') { // Below half of his health he starts to run.
        if (e.hp > e.max / 2) return v;
        if (!e.mad) { e.mad = true; this.float(e.x, e.y - 44, 'ANGRY!', '#ff5470'); sfx.tone(130, 0.3, 'sawtooth', 0.05, 260); }
        return v * 1.6;
      }
      if (e.boss === 'queen') { // For every tenth of her health that is gone she spills two slimes.
        const gone = Math.floor((1 - e.hp / e.max) * 10);
        while (e.spilt < gone) { e.spilt++; this.spill(e, e.mini ? 1 : 2); }
      } else if (e.boss === 'golem') { // 4.5 seconds open, then 2 behind a shield that nothing gets through.
        if (e.shut > 0) { e.shut -= dt; return v * 0.5; }
        if (e.cyc > 6.5) { e.cyc = 0; e.shut = 2; this.bits.push({ x: e.x, y: e.y - 8, ring: 34, life: 0.3, max: 0.3, color: '#bff6ff' }); sfx.tone(500, 0.12, 'triangle', 0.05, 900); }
      } else if (e.boss === 'witch') { // Every 6 seconds she sends the two nearest towers to sleep.
        if (e.cyc < 6 || e.frz > 0) return v;
        const near = this.towers.filter((t) => !(t.sleep > 0) && Math.hypot(t.x - e.x, t.y - e.y) < 140).sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y)).slice(0, e.mini ? 1 : 2);
        e.cyc = near.length ? 0 : 5;
        for (const t of near) {
          t.sleep = e.mini ? 2.5 : 3.5; this.puff(t.x, t.y - 10, '#d48bff', 10);
          this.bolts.push({ pts: [{ x: e.x, y: e.y - 20 }, { x: t.x, y: t.y - 8 }], life: 0.25, color: '#d48bff' });
        }
        if (near.length) sfx.tone(700, 0.35, 'sine', 0.05, 180);
      } else if (e.boss === 'count') { // Every 5 seconds a dash that no ice can slow.
        if (e.dash > 0) { e.dash -= dt; return e.frz > 0 || e.stun > 0 ? v : e.speed * 3.5; }
        if (e.cyc > 5) { e.cyc = 0; e.dash = 0.6; sfx.tone(900, 0.2, 'sawtooth', 0.04, 1800); }
      }
      return v;
    },
    spill(e, n) {
      for (let i = 0; i < n; i++) this.spawn({ kind: 'slime', hpK: 0.35, spilt: true }, clamp(e.d - 14 + i * 13, 0, LEN - 1));
      this.puff(e.x, e.y, '#ff6b9a', 10); sfx.tone(260, 0.1, 'sine', 0.04, 520);
    },
    say(text) {
      this.banner = text; this.bannerT = 2.2;
      if (!calm()) { this.bannerX = { x: MAP.w }; tween(this.bannerX, { x: 0 }, 420, { ease: 'back' }); } // Slides in from the right.
    },
    float(x, y, text, color) { this.pops.push({ x, y, text, color, t: 0 }); },
    puff(x, y, color, n) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = 30 + Math.random() * 90;
        this.bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.3 + Math.random() * 0.3, color });
      }
    },

    /* ---------- Fighting ---------- */
    // raw: fire and poison, which hurt all the time (no flash, no smallest hit). by: the tower it comes from (none: a meteor).
    // It is written down with that tower (dealt), for the statistics.
    damage(e, amount, pierce, raw, by) {
      if (e.hp <= 0) return;
      if (e.shut > 0) { // Behind his shield.
        if (!raw && !(e.said > this.t)) { e.said = this.t + 0.7; this.float(e.x, e.y - e.r - 24, 'BLOCKED', '#bff6ff'); sfx.tone(1100, 0.04, 'triangle', 0.02, 700); }
        return;
      }
      if (!raw && e.bub > 0) { e.bub--; this.puff(e.x, e.y, '#bfe8ff', 5); sfx.tone(1500, 0.04, 'sine', 0.02, 2200); return; } // Only the bubble pops.
      const more = 1 + (e.slow > 0 ? e.brittle || 0 : 0) + (by && (e.slow > 0 || e.frz > 0) ? statOf(by).cold : 0); // Brittle ice, and combos with an ice tower.
      let loss = amount * more;
      if (!raw) {
        const m = (by && e.vs && e.vs[TOWERS[by.type].id]) || 1;
        loss = Math.max(1, loss * m - (pierce ? 0 : e.armor)); e.hit = 0.08;
        // A hit that does badly says so now and then, so the player learns to build something else.
        if (m < 1 && e.hp > loss && !(e.said > this.t) && this.pops.length < 6) { e.said = this.t + 1.5; this.float(e.x, e.y - e.r - 8, 'RESIST', '#9aa0bc'); }
      }
      const did = Math.min(e.hp, loss);
      e.hp -= loss;
      if (by) by.dealt += did; else this.powerDealt += did;
      if (e.hp > 0) return;
      if (by) by.kills++;
      const boss = e.kind === 'boss';
      if (!this.free) this.coins += e.pay;
      this.score += e.reward; setScore(this.score);
      if (e.pay && !this.free) this.float(e.x, e.y - e.r, '+' + e.pay, C.amber);
      this.puff(e.x, e.y, boss ? BOSSES[e.boss].color : DEAD[e.kind], boss ? 30 : 10);
      sfx.tone(boss ? 200 : 520, boss ? 0.4 : 0.06, 'square', 0.04, boss ? 60 : 900);
      if (boss) shake(7, 450);
      if (e.boss === 'queen') this.spill(e, e.mini ? 2 : 4);
    },
    // Poison: every hit adds to what is still in the monster, and it all comes out within 4 seconds. For each tower apart.
    poison(e, by, amount) {
      const list = e.psn || (e.psn = []);
      let v = list.find((o) => o.by === by);
      if (!v) list.push(v = { by, left: 0, rate: 0 });
      v.left += amount; v.rate = v.left / 4;
    },
    sees(t, s) { const far = s.range * this.mod.sight; return (e) => e.hp > 0 && Math.hypot(e.x - t.x, e.y - t.y) <= far + e.r * 0.5; },
    target(t, s) { // The monster furthest along the path that the tower can reach.
      let best = null;
      const far = s.range * this.mod.sight;
      for (const e of this.foes) if (e.hp > 0 && (!best || e.d > best.d) && Math.hypot(e.x - t.x, e.y - t.y) <= far + e.r * 0.5) best = e;
      return best;
    },
    fire(t, e, s) {
      const k = TOWERS[t.type];
      t.aim = Math.atan2(e.y - t.y, e.x - t.x); t.kick = 0.12;
      if (k.id === 'arrow') {
        // A volley tower shoots the monsters furthest along, one arrow each. The extra arrow of a twin shot goes to the first one if there is nobody else.
        const foes = s.shots > 1 ? this.foes.filter(this.sees(t, s)).sort((a, b) => b.d - a.d).slice(0, s.shots) : [e];
        if (t.path === 'twin' && foes.length < s.shots) foes.push(e);
        foes.forEach((o, i) => {
          const off = t.path === 'twin' ? (i % 2 ? 5 : -5) : 0;
          this.shots.push({ kind: 'arrow', by: t, x: t.x - Math.sin(t.aim) * off, y: t.y + Math.cos(t.aim) * off, foe: o, speed: t.br === 'sniper' ? 900 : 440, dmg: s.dmg, pierce: s.pierce, poison: s.poison, big: t.br === 'sniper' });
        });
        sfx.tone(t.br === 'sniper' ? 700 : 1400, 0.04, 'triangle', 0.02, 900);
      } else if (k.id === 'ice' && s.area) { // Blizzard: every monster in range at once.
        const far = s.range * this.mod.sight;
        for (const o of this.foes.filter(this.sees(t, s))) { this.damage(o, s.dmg, false, false, t); this.chill(o, s.slow, s.brittle); }
        this.bits.push({ x: t.x, y: t.y, ring: far / 1.2, life: 0.3, max: 0.3, color: '#bff6ff' });
        sfx.tone(1600, 0.12, 'sine', 0.02, 600);
      }
      else if (k.id === 'ice') { this.shots.push({ kind: 'ice', by: t, x: t.x, y: t.y, foe: e, speed: 320, dmg: s.dmg, slow: s.slow, brittle: s.brittle, burst: s.burst }); sfx.tone(1800, 0.05, 'sine', 0.02, 1200); }
      else if (k.id === 'cannon') {
        const tx = e.x, ty = e.y, dist = Math.hypot(tx - t.x, ty - t.y);
        this.shots.push({ kind: 'ball', by: t, x: t.x, y: t.y, sx: t.x, sy: t.y, tx, ty, t: 0, dur: Math.max(0.25, dist / 260), dmg: s.dmg, splash: s.splash, burn: s.burn, stun: s.stun });
        sfx.tone(120, 0.12, 'square', 0.04, 60);
      } else { // Zap: lightning jumps from monster to monster.
        t.n = (t.n || 0) + 1;
        const hit = [e], super4 = s.charge && t.n % 4 === 0; let at = e; // super4: the strong bolt of POWER CHARGE.
        while (hit.length < s.chain) {
          let next = null, nd = s.jump;
          for (const o of this.foes) { const d = Math.hypot(o.x - at.x, o.y - at.y); if (o.hp > 0 && d < nd && !hit.includes(o)) { next = o; nd = d; } }
          if (!next) break;
          hit.push(next); at = next;
        }
        const pts = [{ x: t.x, y: t.y - 12 }].concat(hit.map((o) => ({ x: o.x, y: o.y })));
        this.bolts.push({ pts, life: super4 ? 0.25 : 0.15, big: t.br === 'overload' || super4 });
        hit.forEach((o, i) => this.damage(o, s.dmg * s.keep ** i * (super4 ? s.charge : 1), s.pierce, false, t));
        sfx.tone(super4 ? 500 : 900, super4 ? 0.2 : 0.1, 'sawtooth', 0.03, super4 ? 90 : 200);
      }
    },
    // A cannon ball lands. With CLUSTER BOMBS it throws out three small ones (s.small), which don't do that again.
    boom(s) {
      for (const e of this.foes) if (e.hp > 0 && Math.hypot(e.x - s.tx, e.y - s.ty) <= s.splash + e.r) {
        const shut = e.shut > 0;
        this.damage(e, s.dmg, false, false, s.by);
        if (e.hp <= 0 || shut) continue;
        if (s.burn) { if (!(e.burn > 0) || s.burn >= e.burnDps) { e.burnDps = s.burn; e.burnBy = s.by; } e.burn = 3; }
        if (s.stun && !(e.awake > this.t)) { e.stun = e.kind === 'boss' ? s.stun * 0.4 : s.stun; e.awake = this.t + 2.5; } // After a stun it can't be stopped again for a moment.
      }
      this.puff(s.tx, s.ty, '#ffb347', s.small ? 5 : 12); this.bits.push({ x: s.tx, y: s.ty, ring: s.splash, life: 0.25, max: 0.25, color: '#ffd27a' });
      sfx.tone(s.small ? 130 : 90, s.small ? 0.08 : 0.15, 'triangle', s.small ? 0.03 : 0.06, 40);
      if (s.by.path !== 'cluster' || s.small) return;
      for (let i = 0; i < 3; i++) {
        const a = s.tx + i * 2.094, d = s.splash * 0.8;
        this.shots.push({ kind: 'ball', by: s.by, small: true, x: s.tx, y: s.ty, sx: s.tx, sy: s.ty, tx: s.tx + Math.cos(a) * d, ty: s.ty + Math.sin(a) * d, t: 0, dur: 0.22, dmg: s.dmg * 0.35, splash: s.splash * 0.6, burn: s.burn * 0.35 });
      }
    },

    update(dt) {
      if (this.state === 'end') this.endT += dt;
      if (this.state === 'menu' || this.state === 'end' || this.panel === 'stats') { this.t += dt; return; }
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
      if (this.news && (this.news.t -= real) <= 0) this.news = null;
      for (const pw of this.pow) if (pw.cd > 0) pw.cd -= dt;
      this.waveT += dt;
      if (this.aim !== null && this.state !== 'wave' && !this.foes.length) this.aim = null;

      if (this.state === 'build') {
        if (!this.free) this.timer -= dt; // In the sandbox nothing starts by itself.
        this.buildT += real;
        if (this.timer <= 0) { this.timer = 0; this.startWave(); }
        // Auto mode: the next wave starts after a short breath, just like pressing GO (with its bonus coins). Not the first one: there are no towers yet.
        else if (autoOn && this.buildT >= 1.5 && this.wave > RULE.from) this.goButton();
      } else if (this.queue.length) {
        this.spawnIn -= dt;
        if (this.spawnIn <= 0) { this.spawn(this.queue.shift()); this.spawnIn = this.queue.length ? this.queue[0].wait : 0; }
      }

      for (const e of this.foes) {
        if (e.hp <= 0) continue;
        if (e.slow > 0) e.slow -= dt;
        if (e.hit > 0) e.hit -= dt;
        if (e.burn > 0) { e.burn -= dt; this.damage(e, e.burnDps * dt, true, true, e.burnBy); if (e.hp <= 0) continue; }
        if (e.psn) {
          for (const v of e.psn) { const a = Math.min(v.left, v.rate * dt); v.left -= a; if (a > 0) this.damage(e, a, true, true, v.by); }
          if (e.hp <= 0) continue;
          if (e.psn.every((v) => v.left < 0.01)) e.psn = null;
        }
        if (e.frz > 0) e.frz -= dt;
        if (this.mod.heal && e.hp < e.max) e.hp = Math.min(e.max, e.hp + e.max * this.mod.heal * dt); // Troll blood.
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
        let v = e.speed * (1 - slow);
        if (e.stun > 0) { e.stun -= dt; v = 0; }
        if (e.boss) v = this.bossStep(e, v, dt);
        e.d += v * dt;
        const p = along(e.d); e.x = p.x; e.y = p.y; e.dx = p.dx; e.dy = p.dy;
        if (e.d >= LEN) {
          e.hp = 0; e.leaked = true;
          sfx.hit(); sfx.tone(200, 0.2, 'sawtooth', 0.05, 90); this.hurt = 0.4;
          if (this.free) continue; // Nobody loses in the sandbox.
          this.lives = Math.max(0, this.lives - e.leak); this.lost += e.leak; if (this.lives > 0) shake(4, 260);
          if (this.lives <= 0) {
            this.foes = this.foes.filter((o) => o.hp > 0);
            return this.finish('The monsters broke into your castle on wave ' + (this.wave - RULE.from) + '.');
          }
        }
      }

      for (const t of this.towers) {
        if (t.kick > 0) t.kick -= dt;
        if (t.sleep > 0) { t.sleep -= dt; continue; }
        t.cool -= dt;
        if (t.cool > 0 || !this.foes.length || (RULE.team && !t.near.length)) continue;
        const s = statOf(t), e = this.target(t, s);
        if (e) { this.fire(t, e, s); t.cool = s.rate * this.mod.rate; }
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
          s.x = s.sx + (s.tx - s.sx) * k; s.y = s.sy + (s.ty - s.sy) * k - Math.sin(k * Math.PI) * (s.small ? 14 : 30);
          if (k >= 1) { s.done = true; this.boom(s); }
          continue;
        }
        const e = s.foe;
        if (e.hp <= 0) { s.done = true; continue; } // Its monster is gone, so the shot just vanishes.
        const dx = e.x - s.x, dy = e.y - s.y, d = Math.hypot(dx, dy), step = s.speed * dt;
        s.a = Math.atan2(dy, dx);
        if (d <= step + e.r * 0.5) {
          s.done = true;
          const safe = e.shut > 0 || e.bub > 0; // It only hit a shield or a bubble.
          this.damage(e, s.dmg, s.pierce, false, s.by);
          if (s.poison && !safe && e.hp > 0) this.poison(e, s.by, s.poison);
          if (s.kind === 'ice') {
            this.chill(e, s.slow, s.brittle);
            if (s.burst) { // ICE BURST: the ones around it get a bit less of it.
              for (const o of this.foes) if (o !== e && o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) <= s.burst + o.r) { this.damage(o, s.dmg * 0.5, false, false, s.by); this.chill(o, s.slow * 0.65, 0); }
              this.bits.push({ x: e.x, y: e.y, ring: s.burst, life: 0.25, max: 0.25, color: '#bff6ff' });
            }
          }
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
      for (let r = 0; r < MH / CELL; r++) for (let c = 0; c < MW / CELL; c++) { g.fillStyle = T.grass[(r + c) % 2]; g.fillRect(c * CELL, r * CELL, CELL, CELL); }
      // Grass tufts, stones and flowers, in the same places all day.
      const rnd = seeded(TURNS.length * 7919 + PLAN.end * 31 + THEME.id.length);
      const any = () => { const x = rnd() * COLS * CELL, y = rnd() * ROWS * CELL; return side ? [y, COLS * CELL - x] : [x, y]; }; // The same spot of the map both ways.
      const free = (x, y) => { const id = Math.floor(x / CELL) + ',' + Math.floor(y / CELL); return !ROAD.has(id) && !TREES.has(id); };
      for (let i = 0; i < 120; i++) {
        const [x, y] = any(), kind = rnd();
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
          const [x, y] = any();
          if (!free(x, y) || !free(x + 14, y) || !free(x - 14, y)) continue;
          g.fillStyle = T.id === 'swamp' ? '#1f3a3a' : '#7a1e0e'; g.beginPath(); g.ellipse(x, y, 13, 6, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = T.id === 'swamp' ? '#2e5552' : '#ff6b3d'; g.beginPath(); g.ellipse(x, y, 10, 4, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = T.id === 'swamp' ? '#6fae55' : '#ffd27a'; g.fillRect(x - 4, y - 1, 4, 2);
        }
      }
      for (const id of TREES) { const [c, r] = id.split(',').map(Number); this.drawTree(g, c * CELL + CELL / 2, r * CELL + CELL / 2); }
      // The cave the monsters come out of: a pile of rocks with a dark hole.
      const snow = T.id === 'snow';
      g.save(); if (side) { g.translate(0, PTS[0].y); g.rotate(-Math.PI / 2); } else g.translate(PTS[0].x, 0);
      g.fillStyle = '#433b55'; g.beginPath(); g.arc(0, 2, 30, 0, Math.PI); g.fill();
      g.fillStyle = '#5d5470'; g.beginPath(); g.arc(-2, 0, 27, 0, Math.PI); g.fill();
      g.fillStyle = '#766d8c'; g.fillRect(-26, 12, 6, 5); g.fillRect(18, 16, 7, 4); g.fillRect(-14, 22, 5, 4);
      if (snow) { g.fillStyle = '#f4f8fc'; if (side) { g.beginPath(); g.arc(0, 0, 31, 0, 0.9); g.arc(0, 0, 25, 0.8, 0, true); g.fill(); } else g.fillRect(-29, 0, 58, 4); }
      g.fillStyle = '#120d1c'; g.beginPath(); g.arc(0, 0, 18, 0, Math.PI); g.fill();
      g.restore();
      const [ex, ey] = side ? [4, PTS[0].y - 2] : [PTS[0].x - 6, 5];
      g.fillStyle = '#ff3b5c'; g.fillRect(ex, ey, 2, 2); g.fillRect(ex + (side ? 6 : 9), ey, 2, 2); // Eyes in the dark.
      if (side) return this.drawGate(g, CASTLE.c * CELL + CELL / 2, snow);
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
      if (snow) { g.fillStyle = '#f4f8fc'; for (let i = 0; i < 4; i++) g.fillRect(cx + 2 + i * 10, cy - 33, 6, 2); g.fillRect(cx + 2, cy - 25, 36, 2); }
    },
    // The castle on a map that lies on its side: a wall over its three squares at the top, with the gate where the road ends. x: the middle.
    drawGate(g, x, snow) {
      const block = (bx, by, w, h) => {
        g.fillStyle = '#2b2738'; g.fillRect(bx, by, w, h);
        g.fillStyle = '#8f8aa8'; g.fillRect(bx + 1, by + 1, w - 2, h - 2);
        g.fillStyle = '#7a7594'; for (let r = 0; r * 8 + 9 < h; r++) for (let c = r % 2 ? 5 : 0; c + 11 < w; c += 11) g.fillRect(bx + 3 + c, by + 7 + r * 8, 8, 1);
        g.fillStyle = '#a7a2c0'; g.fillRect(bx + 1, by + 1, w - 2, 3);
        for (let c = 0; c + 8 <= w; c += 10) { g.fillStyle = '#2b2738'; g.fillRect(bx + c, by - 7, 8, 8); g.fillStyle = snow ? '#f4f8fc' : '#b4afcc'; g.fillRect(bx + c + 1, by - 6, 6, 3); g.fillStyle = '#b4afcc'; g.fillRect(bx + c + 1, by - (snow ? 4 : 6), 6, snow ? 5 : 7); }
      };
      g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x - 57, 41, 116, 6);
      block(x - 40, 15, 78, 27); block(x - 59, 8, 28, 36); block(x + 31, 8, 28, 36); block(x - 19, 8, 38, 39);
      g.fillStyle = '#ffd27a'; g.fillRect(x - 48, 19, 5, 9); g.fillRect(x + 43, 19, 5, 9); g.fillStyle = '#fff1c4'; g.fillRect(x - 47, 20, 2, 3); g.fillRect(x + 44, 20, 2, 3);
      for (const f of [x - 29, x + 21]) { // Two flags hanging from the wall.
        g.fillStyle = '#7a1a3c'; g.fillRect(f - 1, 18, 10, 18); g.fillStyle = '#ff6b9a'; g.beginPath(); g.moveTo(f, 18); g.lineTo(f + 8, 18); g.lineTo(f + 8, 35); g.lineTo(f + 4, 31); g.lineTo(f, 35); g.fill();
        g.fillStyle = '#ffd27a'; g.fillRect(f + 3, 22, 2, 5); g.fillRect(f + 2, 23, 4, 2);
      }
      g.fillStyle = '#ffd27a'; g.fillRect(x - 11, 25, 22, 22); g.beginPath(); g.arc(x, 25, 11, Math.PI, 0); g.fill();
      g.fillStyle = '#3a2a1a'; g.fillRect(x - 9, 25, 18, 22); g.beginPath(); g.arc(x, 25, 9, Math.PI, 0); g.fill();
      g.fillStyle = '#5a4128'; for (let i = 0; i < 3; i++) g.fillRect(x - 7 + i * 6, 20, 2, 27);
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
      if (t.br) { this.drawElite(t, x, y, kick, icon); this.extras(t, x, y); ctx.globalAlpha = 1; return; }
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
      this.extras(t, x, y);
      ctx.globalAlpha = 1;
    },
    // What comes on top of any tower: a flag in the colour of its path, an arrow when it can pick one, and Zs while the witch keeps it asleep.
    extras(t, x, y) {
      const p = pathOf(t);
      if (p) {
        const wave = Math.sin(this.t * 5 + t.c * 2) * 1.5;
        ctx.fillStyle = '#1d1828'; ctx.fillRect(x + 11, y - 21, 3, 20); ctx.fillStyle = '#f4ecdc'; ctx.fillRect(x + 12, y - 20, 1, 18);
        ctx.fillStyle = '#1d1828'; ctx.beginPath(); ctx.moveTo(x + 13, y - 22); ctx.lineTo(x + 24, y - 17 + wave); ctx.lineTo(x + 13, y - 11); ctx.fill();
        ctx.fillStyle = p.color; ctx.beginPath(); ctx.moveTo(x + 13, y - 20); ctx.lineTo(x + 21, y - 17 + wave); ctx.lineTo(x + 13, y - 13); ctx.fill();
      }
      if (t.sleep > 0) {
        ctx.fillStyle = 'rgba(29,24,40,.55)'; ctx.fillRect(x - 15, y - 26, 30, 41);
        ctx.font = font(8); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#d48bff';
        for (let i = 0; i < 3; i++) { const k = (this.t * 0.8 + i / 3) % 1; ctx.globalAlpha = 1 - k; ctx.fillText('Z', x + 2 + i * 4 + k * 8, y - 22 - k * 20); }
        ctx.globalAlpha = 1;
      }
    },
    // The little sign under a tower: its level, after one gold star for tier 2 or two for tier 3.
    tag(t, x, y) {
      const n = tierOf(t) - 1, text = String(t.lv), size = 8 / MAP.k; // Always 8 on the screen, also on a smaller map.
      ctx.font = font(size); const w = ctx.measureText(text).width + 6 + n * 10;
      ctx.fillStyle = 'rgba(29,24,40,.9)'; ctx.fillRect(x - w / 2, y + 4, w, size + 4);
      for (let i = 0; i < n; i++) this.star(x - w / 2 + 6 + i * 10, y + 6 + size / 2, 4, n > 1 ? '#bff6ff' : '#ffd27a');
      ctx.fillStyle = n > 1 ? '#bff6ff' : n ? '#ffd27a' : TOWERS[t.type].color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(text, x - w / 2 + 3 + n * 10, y + 3 + size);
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
      const x = e.x, y = e.y, boss = e.kind === 'boss';
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x, y + e.r * 0.8, e.r, e.r * 0.35, 0, 0, Math.PI * 2); ctx.fill();
      if (this.mod.speed > RULE.speed || e.dash > 0) { // Speed lines behind it (FAST FEET, and Count Bat's dash).
        ctx.fillStyle = 'rgba(255,255,255,.45)';
        for (let i = 0; i < 3; i++) { const far = e.r + 4 + ((this.t * 60 + i * 9 + e.wob * 5) % 14), side = (i - 1) * e.r * 0.6; ctx.fillRect(x - e.dx * far - (e.dy ? side : 0) - (e.dx ? 3 : 0.5), y - 4 - e.dy * far + (e.dx ? side : 0) - (e.dy ? 3 : 0.5), e.dx ? 7 : 1.5, e.dy ? 7 : 1.5); }
      }
      ctx.save(); ctx.translate(x, y); ctx.scale(e.size, e.size); this.foeBody(e); ctx.restore();
      // What is being done to it.
      if (e.burn > 0) { ctx.fillStyle = Math.floor(this.t * 12 + e.wob) % 2 ? 'rgba(255,107,61,.85)' : 'rgba(255,210,122,.85)'; ctx.fillRect(x - 5, y - e.r - 6, 3, 5); ctx.fillRect(x + 2, y - e.r - 4, 3, 4); ctx.fillRect(x - 1, y - e.r - 8, 2, 3); }
      if (e.psn) { ctx.fillStyle = '#7dff5c'; for (let i = 0; i < 3; i++) { const k = (this.t * 1.4 + i / 3 + e.wob) % 1; ctx.globalAlpha = 1 - k; ctx.fillRect(x - 7 + i * 6, y - e.r * 0.6 - k * 14, 3, 3); } ctx.globalAlpha = 1; }
      if (e.slow > 0 && !(e.frz > 0)) { ctx.fillStyle = e.brittle ? 'rgba(255,179,230,.4)' : 'rgba(92,225,230,.35)'; ctx.beginPath(); ctx.arc(x, y - 2, e.r + 3, 0, Math.PI * 2); ctx.fill(); }
      if (e.frz > 0) { // Frozen solid: a block of ice around it.
        const h = e.r * 2 + 12, w = e.r * 2 + 8, top = y + e.r - h + 2;
        ctx.fillStyle = 'rgba(191,246,255,.55)'; ctx.fillRect(x - w / 2, top, w, h);
        ctx.strokeStyle = '#bff6ff'; ctx.lineWidth = 2; ctx.strokeRect(x - w / 2 + 1, top + 1, w - 2, h - 2);
        ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillRect(x - w / 2 + 4, top + 4, 3, 8); ctx.fillRect(x - w / 2 + 8, top + 4, 4, 2);
      }
      if (e.bub > 0) { // A bubble around it. The second hit pops it for good.
        ctx.strokeStyle = 'rgba(191,232,255,' + (e.bub > 1 ? '.95' : '.5') + ')'; ctx.lineWidth = e.bub > 1 ? 2.5 : 1.5; ctx.fillStyle = 'rgba(191,232,255,.16)';
        ctx.beginPath(); ctx.arc(x, y - 4, e.r + 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.fillRect(x - e.r * 0.6 - 2, y - 6 - e.r * 0.6, 3, 3);
      }
      if (e.shut > 0) { // The golem's shield.
        const r = e.r * 1.75, blink = e.shut < 0.5 && !calm() && Math.floor(this.t * 14) % 2;
        ctx.fillStyle = 'rgba(191,246,255,' + (blink ? '.12' : '.3') + ')'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.beginPath();
        for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; ctx.lineTo(x + Math.cos(a) * r, y - 8 + Math.sin(a) * r); }
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      const top = y - e.r - (e.boss === 'witch' ? 42 : boss ? 26 : 14) * (e.size > 1 ? 1 : e.size); // Above her hat.
      if (e.stun > 0) for (let i = 0; i < 3; i++) { const a = this.t * 6 + i * 2.094; this.star(x + Math.cos(a) * (e.r * 0.8 + 3), top + 8 + Math.sin(a) * 3, 3.5, '#ffe08a'); }
      if (this.mod.heal && e.hp < e.max) { ctx.fillStyle = '#7dff9a'; ctx.fillRect(x + e.r - 1, y - e.r - 5, 2, 6); ctx.fillRect(x + e.r - 3, y - e.r - 3, 6, 2); }
      if (this.mod.armor && !boss) { ctx.fillStyle = '#1d1828'; ctx.fillRect(x - e.r - 5, y - 5, 8, 10); ctx.fillStyle = '#c7cbe0'; ctx.fillRect(x - e.r - 4, y - 4, 6, 6); ctx.fillRect(x - e.r - 3, y + 2, 4, 2); } // IRON SKIN: a small shield.
      if (this.mod.pay > 1.9 && this.twist === 'gold' && Math.floor(this.t * 5 + e.wob * 3) % 3 === 0) { ctx.fillStyle = '#ffd27a'; ctx.fillRect(x - 6 + e.wob * 2, y - e.r - 2, 2, 6); ctx.fillRect(x - 8 + e.wob * 2, y - e.r, 6, 2); }
      if (e.hp < e.max || boss) {
        const w = boss ? 40 * e.size : 22, at = Math.max(4, top);
        ctx.fillStyle = '#120d1c'; ctx.fillRect(x - w / 2 - 1, at - 1, w + 2, 5);
        ctx.fillStyle = e.hp / e.max > 0.4 ? '#b8e65c' : '#ff6b9a'; ctx.fillRect(x - w / 2, at, w * Math.max(0, e.hp) / e.max, 3);
      }
    },
    // The monster itself, standing on (0, 0). Also used for the pictures of them on signs and buttons.
    foeBody(e) {
      const x = 0, y = 0, flash = e.hit > 0, f = Math.floor(this.t * 8 + e.wob) % 2, col = (c) => (flash ? '#ffffff' : c), dir = e.dx || 1;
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
      } else this.bossBody(e, col, f, dir);
    },
    bossBody(e, col, f, dir) {
      const x = 0, y = 0;
      if (e.boss === 'queen') { // A huge pink slime with a crown. Little slimes swim inside her.
        const sq = Math.sin(this.t * 5 + e.wob) * 2;
        const body = (grow, color) => {
          ctx.fillStyle = color; ctx.beginPath();
          ctx.ellipse(x, y + 8 - sq / 2, 25 + sq + grow, 27 - sq + grow, 0, Math.PI, 0); ctx.lineTo(x + 25 + sq + grow, y + 15 + grow * 0.5); ctx.lineTo(x - 25 - sq - grow, y + 15 + grow * 0.5); ctx.fill();
        };
        body(2, '#6a1238'); body(0, col('#ff6b9a'));
        ctx.fillStyle = col('#d94a7c'); ctx.fillRect(x - 24 - sq, y + 9, 48 + 2 * sq, 6);
        ctx.fillStyle = col('#ff9ec0'); ctx.beginPath(); ctx.arc(x - 14, y + 5, 5, 0, Math.PI * 2); ctx.arc(x + 15, y + 2, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#6a1238'; ctx.fillRect(x - 16, y + 4, 2, 2); ctx.fillRect(x - 12, y + 4, 2, 2); ctx.fillRect(x + 13, y + 1, 2, 2); ctx.fillRect(x + 17, y + 1, 2, 2);
        ctx.fillStyle = '#ffd1e6'; ctx.fillRect(x - 17, y - 9 - sq / 2, 5, 5); ctx.fillRect(x - 11, y - 13 - sq / 2, 3, 3);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 9 + dir * 3, y - 8, 7, 9); ctx.fillRect(x + 3 + dir * 3, y - 8, 7, 9);
        ctx.fillStyle = '#15111f'; ctx.fillRect(x - 7 + dir * 4, y - 5, 4, 5); ctx.fillRect(x + 5 + dir * 4, y - 5, 4, 5);
        ctx.fillRect(x - 11 + dir * 3, y - 10, 9, 2); ctx.fillRect(x + 3 + dir * 3, y - 10, 9, 2); // Lashes.
        ctx.fillStyle = '#6a1238'; ctx.fillRect(x - 3 + dir * 3, y + 5, 7, 3);
        const c = y - 19 + sq / 2;
        ctx.fillStyle = '#8a5a1a'; ctx.fillRect(x - 13, c - 11, 26, 12);
        ctx.fillStyle = '#ffd27a'; ctx.fillRect(x - 12, c - 4, 24, 4); ctx.fillRect(x - 12, c - 10, 5, 7); ctx.fillRect(x - 3, c - 13, 6, 10); ctx.fillRect(x + 7, c - 10, 5, 7);
        ctx.fillStyle = '#ff3b5c'; ctx.fillRect(x - 1, c - 3, 3, 2); ctx.fillStyle = '#5ce1e6'; ctx.fillRect(x - 9, c - 3, 2, 2); ctx.fillRect(x + 7, c - 3, 2, 2);
      } else if (e.boss === 'golem') { // A walking pile of iron with a burning heart.
        const bob = Math.abs(Math.sin(this.t * 3 + e.wob)) * 2, glow = e.shut > 0 ? '#5ce1e6' : '#ff8a3d';
        ctx.fillStyle = '#232a3d'; ctx.fillRect(x - 13, y + 8, 11, 9 + f); ctx.fillRect(x + 2, y + 8, 11, 10 - f);
        ctx.fillStyle = col('#6b7896'); ctx.fillRect(x - 12, y + 9, 9, 7 + f); ctx.fillRect(x + 3, y + 9, 9, 8 - f);
        ctx.fillStyle = '#232a3d'; ctx.fillRect(x - 29, y - 17 - bob, 13, 30); ctx.fillRect(x + 16, y - 17 - bob, 13, 30); // Arms.
        ctx.fillStyle = col('#8a97b8'); ctx.fillRect(x - 28, y - 16 - bob, 11, 16); ctx.fillRect(x + 17, y - 16 - bob, 11, 16);
        ctx.fillStyle = col('#aab6d4'); ctx.fillRect(x - 28, y - 16 - bob, 11, 4); ctx.fillRect(x + 17, y - 16 - bob, 11, 4);
        ctx.fillStyle = col('#5a6684'); ctx.fillRect(x - 28, y + 2 - bob, 11, 10); ctx.fillRect(x + 17, y + 2 - bob, 11, 10);
        ctx.fillStyle = '#232a3d'; ctx.fillRect(x - 19, y - 20 - bob, 38, 30);
        ctx.fillStyle = col('#8a97b8'); ctx.fillRect(x - 18, y - 19 - bob, 36, 28);
        ctx.fillStyle = col('#aab6d4'); ctx.fillRect(x - 18, y - 19 - bob, 36, 4);
        ctx.fillStyle = col('#6b7896'); ctx.fillRect(x - 18, y + 3 - bob, 36, 6);
        ctx.fillStyle = '#4a546e'; for (const [rx, ry] of [[-16, -13], [14, -13], [-16, 0], [14, 0]]) ctx.fillRect(x + rx, y + ry - bob, 2, 2); // Rivets.
        ctx.fillStyle = '#232a3d'; ctx.fillRect(x - 8, y - 12 - bob, 16, 13);
        ctx.fillStyle = glow; ctx.fillRect(x - 6, y - 10 - bob, 12, 9); ctx.fillStyle = '#fff1c4'; ctx.fillRect(x - 3, y - 8 - bob, 6, 5);
        ctx.fillStyle = '#232a3d'; ctx.fillRect(x - 11, y - 36 - bob, 22, 17);
        ctx.fillStyle = col('#9aa7c8'); ctx.fillRect(x - 10, y - 35 - bob, 20, 15);
        ctx.fillStyle = col('#c3cde6'); ctx.fillRect(x - 10, y - 35 - bob, 20, 3);
        ctx.fillStyle = '#15111f'; ctx.fillRect(x - 8 + dir, y - 30 - bob, 16, 5); ctx.fillStyle = glow; ctx.fillRect(x - 6 + dir * 2, y - 29 - bob, 4, 3); ctx.fillRect(x + 2 + dir * 2, y - 29 - bob, 4, 3);
      } else if (e.boss === 'witch') { // She floats: a purple robe, a pointed hat, a green face and a wand with a star.
        const bob = Math.sin(this.t * 3 + e.wob) * 3 - 3, ready = clamp(((e.cyc || 0) - 4.5) / 1.5, 0, 1); // The star grows before she casts.
        ctx.fillStyle = '#241038'; ctx.beginPath(); ctx.moveTo(x - 10, y - 14 + bob); ctx.lineTo(x + 10, y - 14 + bob); ctx.lineTo(x + 20, y + 13 + bob); ctx.lineTo(x + 8, y + 9 + bob); ctx.lineTo(x, y + 15 + bob); ctx.lineTo(x - 8, y + 9 + bob); ctx.lineTo(x - 20, y + 13 + bob); ctx.fill();
        ctx.fillStyle = col('#6a3a9e'); ctx.beginPath(); ctx.moveTo(x - 9, y - 13 + bob); ctx.lineTo(x + 9, y - 13 + bob); ctx.lineTo(x + 17, y + 10 + bob); ctx.lineTo(x + 8, y + 7 + bob); ctx.lineTo(x, y + 12 + bob); ctx.lineTo(x - 8, y + 7 + bob); ctx.lineTo(x - 17, y + 10 + bob); ctx.fill();
        ctx.fillStyle = col('#8a55c4'); ctx.beginPath(); ctx.moveTo(x - 9, y - 13 + bob); ctx.lineTo(x - 2, y - 13 + bob); ctx.lineTo(x - 9, y + 7 + bob); ctx.lineTo(x - 17, y + 10 + bob); ctx.fill();
        ctx.fillStyle = '#ffd27a'; ctx.fillRect(x - 11, y - 3 + bob, 22, 3); ctx.fillRect(x - 3, y - 5 + bob, 6, 7); ctx.fillStyle = '#6a3a9e'; ctx.fillRect(x - 1, y - 3 + bob, 2, 3);
        ctx.fillStyle = '#ff8a3d'; ctx.fillRect(x - 12, y - 27 + bob, 5, 15); ctx.fillRect(x + 7, y - 27 + bob, 5, 15); // Hair.
        ctx.fillStyle = '#1f4a26'; ctx.fillRect(x - 9, y - 28 + bob, 18, 15);
        ctx.fillStyle = col('#7cc15e'); ctx.fillRect(x - 8, y - 27 + bob, 16, 13);
        ctx.fillStyle = '#fff1c4'; ctx.fillRect(x - 6 + dir, y - 24 + bob, 4, 4); ctx.fillRect(x + 2 + dir, y - 24 + bob, 4, 4);
        ctx.fillStyle = '#6a1238'; ctx.fillRect(x - 5 + dir * 2, y - 23 + bob, 2, 3); ctx.fillRect(x + 3 + dir * 2, y - 23 + bob, 2, 3);
        ctx.fillStyle = col('#5a9a42'); ctx.fillRect(x + dir * 5 - 2, y - 20 + bob, 5, 3); ctx.fillStyle = '#1f4a26'; ctx.fillRect(x - 3 + dir * 2, y - 16 + bob, 7, 1);
        ctx.fillStyle = '#17092a'; ctx.fillRect(x - 19, y - 32 + bob, 38, 5); ctx.beginPath(); ctx.moveTo(x - 12, y - 31 + bob); ctx.lineTo(x - dir * 7, y - 56 + bob); ctx.lineTo(x + 12, y - 31 + bob); ctx.fill();
        ctx.fillStyle = col('#4a2570'); ctx.fillRect(x - 18, y - 31 + bob, 36, 3); ctx.beginPath(); ctx.moveTo(x - 10, y - 31 + bob); ctx.lineTo(x - dir * 6, y - 52 + bob); ctx.lineTo(x + 10, y - 31 + bob); ctx.fill();
        ctx.fillStyle = '#d48bff'; ctx.fillRect(x - 10, y - 36 + bob, 20, 3); ctx.fillStyle = '#ffd27a'; ctx.fillRect(x - 3, y - 37 + bob, 6, 5);
        ctx.fillStyle = '#7a5a34'; ctx.save(); ctx.translate(x + dir * 17, y - 6 + bob); ctx.rotate(dir * 0.3); ctx.fillRect(-1, -14, 3, 20); ctx.restore();
        ctx.fillStyle = 'rgba(212,139,255,.35)'; ctx.beginPath(); ctx.arc(x + dir * 21, y - 21 + bob, 7 + ready * 7, 0, Math.PI * 2); ctx.fill();
        this.star(x + dir * 21, y - 21 + bob, 5 + ready * 3, '#ffe08a');
      } else if (e.boss === 'count') { // A vampire: a cape like wings, a pale face, and fangs.
        const bob = Math.sin(this.t * 5 + e.wob) * 2, open = e.dash > 0 ? 12 : f * 3;
        const cape = (grow, color) => {
          ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x - 11 - grow, y - 22 + bob - grow);
          ctx.lineTo(x - 27 - open - grow, y - 8 + bob - open); ctx.lineTo(x - 25 - open - grow, y + 15 + grow - open); ctx.lineTo(x - 17, y + 9); ctx.lineTo(x - 9, y + 16 + grow); ctx.lineTo(x, y + 10); ctx.lineTo(x + 9, y + 16 + grow); ctx.lineTo(x + 17, y + 9);
          ctx.lineTo(x + 25 + open + grow, y + 15 + grow - open); ctx.lineTo(x + 27 + open + grow, y - 8 + bob - open); ctx.lineTo(x + 11 + grow, y - 22 + bob - grow); ctx.fill();
        };
        cape(2, '#0d0a15'); cape(0, col('#3a1f4e'));
        ctx.fillStyle = col('#b0264c'); ctx.beginPath(); ctx.moveTo(x - 9, y - 18 + bob); ctx.lineTo(x - 20 - open, y - 4 + bob - open); ctx.lineTo(x - 18 - open, y + 9 - open); ctx.lineTo(x - 9, y + 9); ctx.lineTo(x + 9, y + 9); ctx.lineTo(x + 18 + open, y + 9 - open); ctx.lineTo(x + 20 + open, y - 4 + bob - open); ctx.lineTo(x + 9, y - 18 + bob); ctx.fill();
        ctx.fillStyle = '#0d0a15'; ctx.fillRect(x - 9, y - 16 + bob, 18, 26); ctx.fillStyle = col('#2b2738'); ctx.fillRect(x - 8, y - 15 + bob, 16, 24);
        ctx.fillStyle = col('#f4ecdc'); ctx.fillRect(x - 4, y - 15 + bob, 8, 12); ctx.fillStyle = '#ff3b5c'; ctx.fillRect(x - 5, y - 14 + bob, 10, 3); ctx.fillStyle = '#ffd27a'; ctx.fillRect(x - 1, y - 14 + bob, 3, 3);
        ctx.fillStyle = '#0d0a15'; ctx.beginPath(); ctx.moveTo(x - 9, y - 14 + bob); ctx.lineTo(x - 17, y - 32 + bob); ctx.lineTo(x - 5, y - 20 + bob); ctx.moveTo(x + 9, y - 14 + bob); ctx.lineTo(x + 17, y - 32 + bob); ctx.lineTo(x + 5, y - 20 + bob); ctx.fill(); // The collar.
        ctx.fillStyle = '#0d0a15'; ctx.fillRect(x - 11, y - 40 + bob, 22, 22);
        ctx.fillStyle = col('#d8dcef'); ctx.fillRect(x - 10, y - 34 + bob, 20, 15);
        ctx.fillStyle = col('#17121f'); ctx.fillRect(x - 10, y - 39 + bob, 20, 6); ctx.beginPath(); ctx.moveTo(x - 5, y - 33 + bob); ctx.lineTo(x, y - 28 + bob); ctx.lineTo(x + 5, y - 33 + bob); ctx.fill();
        ctx.fillStyle = '#ff3b5c'; ctx.fillRect(x - 7 + dir, y - 29 + bob, 5, 4); ctx.fillRect(x + 2 + dir, y - 29 + bob, 5, 4); ctx.fillStyle = '#fff1c4'; ctx.fillRect(x - 5 + dir * 2, y - 28 + bob, 2, 2); ctx.fillRect(x + 4 + dir * 2, y - 28 + bob, 2, 2);
        ctx.fillStyle = '#6a1238'; ctx.fillRect(x - 5 + dir, y - 23 + bob, 10, 2); ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 4 + dir, y - 21 + bob, 2, 3); ctx.fillRect(x + 2 + dir, y - 21 + bob, 2, 3);
      } else { // The ogre king: big, with a crown, a red cape and tusks. Red in the face once he runs.
        const bob = Math.sin(this.t * 4) * 2;
        ctx.fillStyle = col('#7a1a2c'); ctx.beginPath(); ctx.moveTo(x - 16, y - 14 + bob); ctx.lineTo(x + 16, y - 14 + bob); ctx.lineTo(x + 21 - dir * 4, y + 16); ctx.lineTo(x - 21 - dir * 4, y + 16); ctx.fill();
        ctx.fillStyle = '#3a2a5a'; ctx.fillRect(x - 14, y + 13, 10, 5 + f * 2); ctx.fillRect(x + 4, y + 13, 10, 7 - f * 2);
        ctx.fillStyle = '#1d1828'; ctx.fillRect(x - 19, y - 17 + bob, 38, 32);
        ctx.fillStyle = col('#7a4fc9'); ctx.fillRect(x - 18, y - 16 + bob, 36, 30);
        ctx.fillStyle = col('#a78bfa'); ctx.fillRect(x - 10, y - 6 + bob, 20, 16);
        ctx.fillStyle = col('#5e3a9e'); ctx.fillRect(x - 24, y - 12 + bob, 7, 16); ctx.fillRect(x + 17, y - 12 + bob, 7, 16);
        ctx.fillStyle = '#1d1828'; ctx.fillRect(x - 15, y - 29 + bob, 30, 15);
        ctx.fillStyle = col(e.mad ? '#ff7a8f' : '#a78bfa'); ctx.fillRect(x - 14, y - 28 + bob, 28, 13);
        ctx.fillStyle = '#ffd27a'; ctx.fillRect(x - 15, y - 31 + bob, 30, 4); ctx.fillRect(x - 15, y - 37 + bob, 5, 6); ctx.fillRect(x - 2, y - 39 + bob, 4, 8); ctx.fillRect(x + 10, y - 37 + bob, 5, 6);
        ctx.fillStyle = '#ff3b5c'; ctx.fillRect(x - 1, y - 30 + bob, 2, 2); ctx.fillStyle = '#5ce1e6'; ctx.fillRect(x - 10, y - 30 + bob, 2, 2); ctx.fillRect(x + 8, y - 30 + bob, 2, 2);
        ctx.fillStyle = '#ffd27a'; ctx.fillRect(x - 10 + dir * 2, y - 24 + bob, 6, 4); ctx.fillRect(x + 4 + dir * 2, y - 24 + bob, 6, 4);
        ctx.fillStyle = '#ff3b5c'; ctx.fillRect(x - 8 + dir * 3, y - 23 + bob, 3, 3); ctx.fillRect(x + 6 + dir * 3, y - 23 + bob, 3, 3);
        ctx.fillStyle = '#f4ecdc'; ctx.fillRect(x - 9, y - 17 + bob, 4, 5); ctx.fillRect(x + 5, y - 17 + bob, 4, 5);
      }
    },
    /* ---------- Menus and signs ---------- */
    text(s, x, y, size, color, align = 'center', most) { ctx.font = font(size); ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = color; ctx.fillText(s, x, y, most); }, // most: how wide it may be.
    // Breaks a text into lines of at most max letters.
    lines(s, max) {
      const out = [''];
      for (const w of s.split(' ')) { const l = out[out.length - 1]; if (l && l.length + w.length + 1 > max) out.push(w); else out[out.length - 1] = l ? l + ' ' + w : w; }
      return out;
    },
    // A box that lights up under the mouse. on: the one that was picked last.
    card(b, color, on) {
      const over1 = this.hover && inside(this.hover, b);
      ctx.fillStyle = on || over1 ? '#2c2440' : '#1d1828'; ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = on || over1 ? color : '#4a4262'; ctx.lineWidth = on ? 3 : 2; ctx.strokeRect(b.x + 1.5, b.y + 1.5, b.w - 3, b.h - 3);
    },
    // A monster or a tower as a small picture. (x, y): where its feet are.
    foeIcon(kind, boss, x, y, size) { ctx.save(); ctx.translate(x, y); ctx.scale(size, size); this.foeBody({ kind, boss, hit: 0, wob: 0, dx: 1, cyc: 0 }); ctx.restore(); },
    towerIcon(t, x, y, size, alpha = 1) {
      ctx.save(); ctx.translate(x, y); ctx.scale(size, size); ctx.globalAlpha = alpha;
      this.drawTower({ c: t.type, lv: 1, ...t, x: 0, y: 0, aim: -Math.PI / 4, kick: 0, sleep: 0 }, false, true);
      ctx.restore(); ctx.globalAlpha = 1;
    },
    // Everything around the map: empty, with a line at its edge.
    around() {
      const x = MAP.x + MAP.w, y = MAP.y + MAP.h;
      ctx.fillStyle = C.bg;
      if (side) { ctx.fillRect(0, 0, MAP.x, H); ctx.fillRect(x, 0, W - x, H); ctx.fillRect(MAP.x, 0, MAP.w, MAP.y); }
      ctx.fillRect(MAP.x, y, MAP.w, H - y);
      ctx.fillStyle = C.line;
      if (side) { ctx.fillRect(MAP.x - 2, MAP.y, 2, MAP.h); ctx.fillRect(x, MAP.y, 2, MAP.h); } else ctx.fillRect(0, y, W, 2);
    },
    // Before a game: which of the five modes, over today's map.
    drawMenu() {
      ctx.fillStyle = 'rgba(13,10,21,.78)'; ctx.fillRect(MAP.x, MAP.y, MAP.w, MAP.h);
      this.around();
      if (this.page === 'chals') return this.drawChals();
      // Under the tip that shows at the start. On a phone held sideways there is no room for both, so it comes after the tip.
      ctx.globalAlpha = side ? clamp(this.t - 4.8, 0, 1) : 1; this.text('PICK A MODE', W / 2, side ? MAP.y + 22 : 122, 14, C.amber); ctx.globalAlpha = 1;
      const week = weekOf(today()), rule = ruleOf(week), n = daysLeft(today()), best = store.get('tower'), bestW = store.get('towergrindwave'), stars = starCount();
      const info = {
        normal: ['NORMAL', C.lime, ['THE LEADERBOARD GAME', 'TODAY: ' + MAPNAME], best === null ? 'NOT PLAYED YET' : 'YOUR BEST: ' + num(best)],
        week: ['WEEKLY MAP', C.cyan, [rule.name].concat(this.lines(rule.tip, 24), 'NEW IN ' + n + (n === 1 ? ' DAY' : ' DAYS')), save.week === week && save.score ? 'BEST: ' + num(save.score) : 'NOT PLAYED YET'],
        chal: ['CHALLENGES', '#ffd27a', [CHALS.length + ' SHORT GAMES', 'FEWER COINS OR TOWERS,', 'BOSS RUSH AND MORE'], stars + ' OF ' + CHALS.length * 3 + ' STARS'],
        grind: ['GRIND', C.pink, ['MUCH HARDER, BUT IT', 'NEVER ENDS. SPEED 8x'], bestW ? 'BEST: WAVE ' + num(bestW) : 'NOT PLAYED YET'],
        box: ['SANDBOX', '#d48bff', ['EVERYTHING IS FREE.', 'TRY ANY TOWER, SEND', 'ANY MONSTER'], 'JUST FOR FUN'],
      };
      MODES.forEach(({ id }, i) => {
        const b = B.modes[i], [name, color, lines, last] = info[id], big = id === 'normal', cx = b.x + b.w / 2;
        this.card(b, color, this.last === id);
        this.text(name, cx, b.y + (big ? 28 : 24), big ? 18 : 13, color);
        lines.forEach((l, j) => this.text(l, cx, b.y + (big ? 58 : 48) + j * (big ? 17 : 15), 8, id === 'week' && !j ? '#ffd27a' : C.ink, 'center', b.w - 16));
        this.text(last, cx, b.y + b.h - 15, 8, C.amber, 'center', big ? undefined : b.w - 88); // Between the two pictures.
        this.text(String(i + 1), b.x + 8, b.y + 13, 8, '#5d5578', 'left');
        if (big && side) { this.towerIcon({ type: 0 }, cx - 44, b.y + 190, 2.6); this.foeIcon('slime', '', cx + 48, b.y + 202, 2.6); } // A tall card.
        else if (big) { this.towerIcon({ type: 0 }, b.x + 44, b.y + 62, 1.5); this.foeIcon('slime', '', b.x + b.w - 50, b.y + 66, 1.5); }
        else [b.x + 26, b.x + b.w - 26].forEach((x, j) => { // Two small pictures in the corners.
          const y = b.y + b.h - 18, who = { week: ['ogre', 'queen'], grind: ['knight', 'knight'], box: ['witch', 'golem'] }[id];
          if (!who) this.star(x, y - 6, 10, '#ffd27a'); else this.foeIcon(BOSSES[who[j]] ? 'boss' : who[j], who[j], x, y, BOSSES[who[j]] ? 0.62 : 1);
        });
      });
      this.text('TAP A MODE TO START', W / 2, side ? MAP.y + 374 : 610, 9, C.muted);
      if (!Arcade.touch) this.text('SPACE: ' + info[this.last][0], W / 2, 640, 8, '#5d5578');
    },
    // The list of challenges, with the stars won.
    drawChals() {
      const y = MAP.y + (side ? 22 : 28), back = B.chalsBack;
      this.text('CHALLENGES', 16, y, 13, '#ffd27a', 'left');
      this.text(starCount() + ' OF ' + CHALS.length * 3, W - 34, y, 9, C.ink, 'right'); this.star(W - 22, y - 1, 8, '#ffd27a');
      CHALS.forEach((c, i) => {
        const b = B.chals[i], n = save.stars[c.id] || 0;
        this.card(b, '#ffd27a', false);
        this.text(c.name, b.x + 10, b.y + 17, 10, n ? '#ffd27a' : C.ink, 'left');
        this.lines(c.tip, Math.floor((b.w - 16) / 8)).forEach((l, j) => this.text(l, b.x + 10, b.y + 36 + j * 12, 8, C.muted, 'left'));
        this.text(c.waves + ' WAVES', b.x + 10, b.y + b.h - 13, 8, C.cyan, 'left');
        for (let k = 0; k < 3; k++) this.star(b.x + b.w - 54 + k * 20, b.y + b.h - 15, 7, k < n ? '#ffd27a' : '#3a3052');
      });
      this.text('3 STARS: LOSE NO LIVES   2 STARS: LOSE UP TO 3', side ? back.x / 2 : W / 2, side ? back.y + 18 : 582, 8, C.muted);
      this.button(back, 'BACK', '', C.muted, false);
    },
    button(b, label, sub, color, on, off) {
      ctx.fillStyle = on ? '#3a3052' : '#211b31'; ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = off ? '#3a3052' : color; ctx.lineWidth = 2; ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
      this.text(label, b.x + b.w / 2, b.y + b.h / 2 - (sub ? 6 : 0), 10, off ? '#5d5578' : color);
      if (sub) this.text(sub, b.x + b.w / 2, b.y + b.h / 2 + 9, 8, off ? '#5d5578' : C.ink);
    },
    // The signs at the top of the map: a new combo, the rule of this game, and what is coming and what beats it (while you
    // build, and in the first 6 seconds of the wave, so they don't hide the top of the map for long).
    signs() {
      const list = [], next = this.state === 'build', w = this.wave + (next ? 1 : 0), boss = BOSSES[bossOf(w)];
      if (this.news) list.push([this.news.title, this.news.tip, this.news.color]);
      if (next && this.wave === RULE.from && RULE.name) list.push([RULE.name, RULE.tip, C.cyan]);
      if (!next && (this.waveT > 6 || this.bossT > 0)) return list;
      const sp = SPECIAL[waveType(w)], t = TWISTS[next ? this.nextTwist() : this.twist];
      if (isBoss(w) && next) list.push(['⚠ BOSS: ' + boss.name + ' ⚠', boss.tip, '#ff5470']);
      if (isMini(w)) list.push(['MINI BOSS: ' + boss.name, boss.tip, '#ff5470']);
      if (sp) list.push([(next ? 'NEXT: ' : '') + sp.name, sp.tip, '#ffd27a']);
      if (t) list.push(['TWIST: ' + t.name, t.tip, t.good ? C.lime : '#d48bff']);
      return list;
    },
    drawSigns() {
      const red = '#ff5470', wide = side ? (CASTLE.c + 0.5) * CELL * MAP.k - 64 : 400, mid = side ? MAP.x + 8 + wide / 2 : MID, x0 = mid - wide / 2; // Sideways the castle is at the top too, so they stay left of it.
      let y = MAP.y + 6;
      if (this.state === 'wave' && isBoss(this.wave) && this.bossAll > 0 && !this.choosing) { // One bar for the health of all bosses together.
        const left = this.bossLeft(), f = clamp(left / this.bossAll, 0, 1), name = this.bossN > 1 ? this.bossN + 'x ' + BOSSES[this.bossIs].name : BOSSES[this.bossIs].name;
        if (left > 0) {
          ctx.fillStyle = 'rgba(13,10,21,.86)'; ctx.fillRect(x0, y, wide, 24);
          ctx.strokeStyle = red; ctx.lineWidth = 2; ctx.strokeRect(x0 + 1, y + 1, wide - 2, 22);
          this.text(name, x0 + 10, y + 13, 8, '#ffd27a', 'left');
          const bx = x0 + 20 + name.length * 8, bw = x0 + wide - 10 - bx;
          ctx.fillStyle = '#3a1020'; ctx.fillRect(bx, y + 7, bw, 12);
          ctx.fillStyle = red; ctx.fillRect(bx, y + 7, Math.round(bw * f), 12);
          ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(bx, y + 7, Math.round(bw * f), 4);
          y += 28;
        }
      }
      if (!this.choosing && this.state !== 'end') for (const [title, tip, color] of this.signs().slice(0, 3)) {
        const w = Math.max(220, Math.max(tip.length * 8, title.length * 10) + 24), x = mid - w / 2;
        ctx.fillStyle = color === red ? 'rgba(48,8,18,.9)' : 'rgba(13,10,21,.88)'; ctx.fillRect(x, y, w, 38);
        ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, 36);
        this.text(title, mid, y + 12, 10, color); this.text(tip, mid, y + 27, 8, C.ink);
        y += 41;
      }
      if (this.bossT > 0) { // The big card at the start of a boss level.
        const k = clamp(Math.min(this.bossT * 2.5, (this.bossT0 - this.bossT) * 6), 0, 1), cy = MAP.y + MAP.h / 2 - 20, b = BOSSES[this.bossIs], tx = MID + 38;
        ctx.globalAlpha = k;
        ctx.fillStyle = 'rgba(60,8,20,.92)'; ctx.fillRect(MAP.x, cy - 52, MAP.w, 104);
        ctx.fillStyle = red; ctx.fillRect(MAP.x, cy - 52, MAP.w, 3); ctx.fillRect(MAP.x, cy + 49, MAP.w, 3);
        this.foeIcon('boss', this.bossIs, MAP.x + 54, cy + 18, 1.5);
        this.text('BOSS LEVEL', tx, cy - 32, 10, '#ffd27a');
        this.text(b.name, tx + 3, cy - 5, 24, '#1a0810'); this.text(b.name, tx, cy - 8, 24, red);
        this.text(b.tip, tx, cy + 17, 8, C.ink);
        this.text('WAVE ' + (this.wave - RULE.from) + (this.bossN > 1 ? '   ' + this.bossN + ' OF THEM' : ''), tx, cy + 35, 8, '#ffd27a');
        ctx.globalAlpha = 1;
      }
    },
    // Two cards to choose from: a path (level 5) or a tier 2 tower (ENHANCE).
    drawChoice() {
      const t = this.sel, path = this.choosing === 'path', y = choiceY(t), color = path ? C.lime : '#ffd27a', off = !path && !this.canPay(enhCost());
      ctx.fillStyle = 'rgba(13,10,21,.92)'; ctx.fillRect(MAP.x, y, MAP.w, 188);
      ctx.fillStyle = color; ctx.fillRect(MAP.x, y, MAP.w, 2); ctx.fillRect(MAP.x, y + 186, MAP.w, 2);
      this.text(path ? 'WHICH WAY? IT STAYS FOREVER' : 'WHICH TOWER SHOULD IT BECOME?', MID, y + 19, 10, color);
      (path ? PATHS : BRANCHES)[t.type].forEach((o, i) => {
        const b = choiceCard(t, i), cx = b.x + b.w / 2, c = o.color || '#ffd27a';
        this.card(b, c, false);
        this.towerIcon({ type: t.type, tier: path ? tierOf(t) : 2, br: path ? t.br : o.id, path: path ? o.id : t.path }, cx, b.y + 44, 1.2);
        this.text(String(i + 1), b.x + 8, b.y + 13, 8, '#5d5578', 'left');
        this.text(o.name, cx, b.y + 74, 10, c);
        o.about.forEach((l, j) => this.text(l, cx, b.y + 90 + j * 12, 8, C.ink));
        this.text(path || this.free ? 'FREE' : '●' + num(enhCost()), cx, b.y + 128, 8, off ? '#5d5578' : C.amber);
      });
    },
    // What the picked tower has: its path, its combos and its part of all damage. At the bottom of the map, or at the top if the tower is down there.
    drawStrip() {
      const t = this.sel, p = pathOf(t), top = t.y > MH - 130, y = MAP.y + (top ? 0 : MAP.h - 40), x0 = MAP.x + 10, x1 = MAP.x + MAP.w - 10, { sum } = this.ranking();
      ctx.fillStyle = 'rgba(13,10,21,.88)'; ctx.fillRect(MAP.x, y, MAP.w, 40);
      ctx.fillStyle = TOWERS[t.type].color; ctx.fillRect(MAP.x, top ? y + 38 : y, MAP.w, 2);
      this.text(p ? 'PATH: ' + p.name : RULE.noUp ? 'NO UPGRADES' : canPath(t) ? 'READY TO PICK A PATH' : 'PICKS A PATH AT LEVEL ' + PATH_LV, x0, y + 13, 8, p ? p.color : C.muted, 'left');
      this.text('DAMAGE ' + num(t.dealt) + ' (' + share(t.dealt, sum) + ')', x1, y + 13, 8, C.ink, 'right');
      if (!t.near.length) { this.text(RULE.team ? 'NO COMBO, SO IT DOES NOT SHOOT!' : 'NO COMBO YET. PUT ANOTHER KIND OF TOWER NEXT TO IT', x0, y + 29, 8, RULE.team ? C.pink : C.muted, 'left'); return; }
      let x = x0;
      this.text(t.near.length > 1 ? 'COMBOS:' : 'COMBO:', x, y + 29, 8, C.muted, 'left'); x += t.near.length > 1 ? 64 : 56;
      for (const type of t.near) { const c = comboOf(t.type, type); this.text(c.name, x, y + 29, 8, c.color, 'left'); x += c.name.length * 8 + 16; }
      if (t.near.length === 1) this.text(comboOf(t.type, t.near[0]).text, x1, y + 29, 8, C.muted, 'right');
    },

    /* ---------- Who did the most damage ---------- */
    // One bar for the kinds of tower (and the meteors), then the best towers one by one. top: where it starts. n: how many towers.
    drawRanking(top, n) {
      const { all, kinds, sum } = this.ranking(), { x: x0, w: wide } = B.list, mid = x0 + wide / 2, bar = wide - 120;
      if (!sum) { this.text('NO DAMAGE YET', mid, top + 80, 10, C.muted); this.text('BUILD TOWERS AND START A WAVE', mid, top + 104, 8, C.muted); return; }
      const parts = kinds.map((v, i) => [TOWERS[i].name, v, TOWERS[i].color]).concat([['METEOR', this.powerDealt, POWERS[0].color]]).filter((o) => o[1] > 0);
      let x = x0;
      parts.forEach(([name, v, color], i) => {
        const w = i === parts.length - 1 ? x0 + wide - x : Math.max(3, Math.round(wide * v / sum));
        ctx.fillStyle = color; ctx.fillRect(x, top, w - 2, 12); x += w;
      });
      x = x0;
      for (const [name, v, color] of parts) { // The names under it.
        ctx.fillStyle = color; ctx.fillRect(x, top + 20, 7, 7); this.text(share(v, sum), x + 11, top + 24, 8, C.ink, 'left'); this.text(name, x + 11, top + 35, 7, C.muted, 'left'); x += (wide + 4) / 5;
      }
      all.slice(0, n).forEach((t, i) => {
        const b = listRow(i, top), gone = !this.towers.includes(t), color = TOWERS[t.type].color, lit = this.panel === 'stats' && !gone && this.hover && inside(this.hover, b), far = Math.max(2, Math.round(bar * t.dealt / all[0].dealt));
        ctx.fillStyle = lit ? '#2c2440' : '#1d1828'; ctx.fillRect(b.x, b.y, b.w, b.h);
        this.towerIcon(t, b.x + 24, b.y + (t.br ? 32 : 30), t.br ? 0.6 : 0.72, gone ? 0.4 : 1);
        this.text(nameOf(t) + (gone ? ' (SOLD)' : ''), b.x + 50, b.y + 13, 9, gone ? C.muted : tierOf(t) > 2 ? '#bff6ff' : tierOf(t) > 1 ? '#ffd27a' : color, 'left');
        this.text(num(t.dealt) + '  ' + num(t.kills) + (t.kills === 1 ? ' KILL' : ' KILLS'), b.x + b.w - 8, b.y + 13, 8, C.muted, 'right');
        ctx.fillStyle = '#120d1c'; ctx.fillRect(b.x + 50, b.y + 24, bar, 14);
        ctx.fillStyle = color; ctx.fillRect(b.x + 50, b.y + 24, far, 14);
        ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(b.x + 50, b.y + 24, far, 4);
        this.text(share(t.dealt, sum), b.x + b.w - 8, b.y + 32, 11, C.ink, 'right');
      });
    },
    // On a phone held sideways the list is on the right, over the whole screen, and the words are to the left of it.
    drawStats() {
      const some = this.ranking().all.length, mid = side ? B.list.x / 2 : MID;
      ctx.fillStyle = 'rgba(13,10,21,.94)';
      if (side) {
        ctx.fillRect(0, 0, W, H);
        ['WHO DOES', 'THE DAMAGE?'].forEach((l, i) => this.text(l, mid, MAP.y + 112 + i * 24, 14, C.amber));
        if (some) this.lines('TAP A TOWER TO FIND IT ON THE MAP', 22).forEach((l, i) => this.text(l, mid, MAP.y + 178 + i * 14, 8, C.muted));
        this.lines('THE GAME WAITS. TAP TO GO ON', 22).forEach((l, i) => this.text(l, mid, MAP.y + 330 + i * 14, 8, '#5d5578'));
      } else {
        ctx.fillRect(0, 0, W, MAP.h);
        this.text('WHO DOES THE DAMAGE?', mid, 28, 12, C.amber);
        if (some) this.text('TAP A TOWER TO FIND IT ON THE MAP', mid, 526, 8, C.muted);
        this.text('THE GAME WAITS. TAP TO GO ON', mid, 544, 8, '#5d5578');
      }
      this.drawRanking(B.list.y, B.list.n);
    },
    drawResults() {
      const r = this.result, won = this.won, late = this.endT < 0.8, mid = side ? B.list.x / 2 : MID, most = side ? B.list.x - 20 : undefined;
      const said = this.lines(r.line, side ? 22 : 99), y = MAP.y + (side ? 157 - (won ? 55 : 8 + said.length * 9) : 34);
      ctx.fillStyle = 'rgba(13,10,21,.94)'; ctx.fillRect(MAP.x, MAP.y, MAP.w, MAP.h);
      this.around(); if (side) { ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); }
      this.text(r.big, mid, y, 18, won ? '#ffd27a' : r.stars === 0 ? C.pink : C.amber, 'center', most);
      said.forEach((l, i) => this.text(l, mid, y + (side ? 34 : 26) + i * 18, 10, C.ink));
      if (won) for (let i = 0; i < 3; i++) { // The stars pop in one by one.
        const k = clamp(this.endT * 4 - i * 1.4, 0, 1), on = i < r.stars, sy = y + (side ? 110 : 66);
        this.star(mid + (i - 1) * 54, sy, 20, '#3a3052'); if (on && k > 0) this.star(mid + (i - 1) * 54, sy, 20 * (calm() ? 1 : k < 1 ? k * 1.25 : 1), '#ffd27a');
      }
      const top = side ? MAP.y + 40 : won ? 160 : 116;
      this.text('MOST DAMAGE', B.list.x + B.list.w / 2, top - 20, 9, C.muted);
      this.drawRanking(top, side || won ? 6 : 7);
      this.button(B.goOn, 'CONTINUE ▶', '', C.lime, true, late);
    },

    /* ---------- Sandbox tools ---------- */
    drawTools() {
      const x = MAP.x + 8, y = MAP.y + MAP.h - TOOLS_H, on = this.state === 'build', t = TWISTS[this.boxTwist];
      ctx.fillStyle = 'rgba(13,10,21,.93)'; ctx.fillRect(MAP.x, y, MAP.w, TOOLS_H); ctx.fillStyle = '#d48bff'; ctx.fillRect(MAP.x, y, MAP.w, 2);
      this.text('TAP TO SEND A MONSTER', x, y + 13, 8, C.muted, 'left');
      SENDS.forEach((k, i) => {
        const b = B.sends[i], boss = BOSSES[k];
        this.card(b, boss ? '#ff5470' : C.lime, false);
        this.foeIcon(boss ? 'boss' : k, k, b.x + b.w / 2, b.y + (boss ? 32 : k === 'bat' || k === 'ghost' ? 29 : 27), boss ? 0.6 : 0.95);
      });
      this.text('WAVE', x, y + 95, 9, C.ink, 'left'); this.text(String(this.wave + (on ? 1 : 0)), MID, y + 95, 12, on ? C.ink : '#5d5578');
      this.text('TWIST', x, y + 132, 9, C.ink, 'left'); this.text(t ? t.name : 'NONE', MID, y + 132, 9, t ? (t.good ? C.lime : '#d48bff') : C.muted);
      TOOLS.forEach((o, i) => this.button(B.kit[i], o.id, '', o.wave ? C.cyan : o.twist ? '#d48bff' : C.amber, false, !!o.wave && !on));
    },

    draw() {
      ctx.drawImage(cached('tower-map-' + MAPKEY, MAP.w, MAP.h, (g) => { g.scale(MAP.k, MAP.k); this.drawMap(g); }), MAP.x, MAP.y, MAP.w, MAP.h);
      if (this.state !== 'menu' && this.state !== 'end') {
        ctx.save(); ctx.translate(MAP.x, MAP.y); ctx.scale(MAP.k, MAP.k); // The map has its own measure: 40 for a square, whichever way the phone is held.
        this.drawField(); ctx.restore();
      }
      if (this.state === 'menu') return this.drawMenu();
      if (this.state === 'end') return this.drawResults();
      if (this.bannerT > 0 && !this.choosing) {
        ctx.globalAlpha = Math.min(1, this.bannerT * 2);
        ctx.font = font(12); const w = ctx.measureText(this.banner).width + 28, x = MID + this.bannerX.x, y = MAP.y + MAP.h / 2;
        ctx.fillStyle = 'rgba(13,10,21,.8)'; ctx.fillRect(x - w / 2, y - 28, w, 34);
        this.text(this.banner, x, y - 10, 12, C.amber);
        ctx.globalAlpha = 1;
      }
      this.drawSigns();
      if (this.choosing) this.drawChoice(); else if (this.sel) this.drawStrip();
      if (this.panel === 'tools') this.drawTools();
      this.drawBar();
      if (this.panel === 'stats') this.drawStats();
    },
    // Everything that stands, walks and flies on the map, in the map's own pixels.
    drawField() {
      // Where a tower would go (and how far it reaches) under the mouse or finger.
      const h = this.hover && onMap(this.hover) ? spot(this.hover) : null, sight = this.mod.sight, small = 8 / MAP.k; // small: letters that are always 8 on the screen.
      if (h && !this.sel && this.aim === null && !this.panel) {
        const c = Math.floor(h.x / CELL), r = Math.floor(h.y / CELL);
        if (this.canBuild(c, r)) {
          const k = TOWERS[this.pick], ghost = { type: this.pick, c, r, x: c * CELL + CELL / 2, y: r * CELL + CELL / 2, lv: 1, aim: 0, kick: 0 };
          ctx.fillStyle = 'rgba(244,236,220,.08)'; ctx.strokeStyle = 'rgba(244,236,220,.4)'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(ghost.x, ghost.y, k.range * sight, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          for (const t of this.towers) if (t.type !== this.pick && touching(t, ghost)) { // The combos it would make here.
            const co = comboOf(t.type, this.pick); this.cable(t, ghost, co.color); this.text(co.name, ghost.x, clamp(ghost.y - 34, 10, MH), small, co.color); break;
          }
          this.drawTower(ghost, true);
          if (!this.canPay(k.cost) || (RULE.most && this.towers.length >= RULE.most)) { ctx.strokeStyle = C.pink; ctx.lineWidth = 2; ctx.strokeRect(c * CELL + 2, r * CELL + 2, CELL - 4, CELL - 4); }
        }
      }
      if (this.sel) {
        ctx.fillStyle = 'rgba(255,179,71,.1)'; ctx.strokeStyle = 'rgba(255,179,71,.7)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(this.sel.x, this.sel.y, statOf(this.sel).range * sight, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      for (const l of this.links) this.cable(l.a, l.b, l.color);

      // Things further down the screen are drawn last, so they stand in front.
      const things = this.towers.map((t) => ({ y: t.y, t })).concat(this.foes.map((e) => ({ y: e.y, e })));
      things.sort((a, b) => a.y - b.y);
      for (const o of things) {
        if (!o.t) { this.drawFoe(o.e); continue; }
        // Growing out of its base while it pops up, or bouncing after an upgrade. In a TOWER PARTY they all dance.
        const s = (o.t.pop ? o.t.pop.s : 1) * (this.twist === 'party' && !calm() ? 1 + 0.07 * Math.sin(this.t * 14 + o.t.c) : 1);
        if (s === 1) this.drawTower(o.t);
        else { ctx.save(); ctx.translate(o.t.x, o.t.y + 14); ctx.scale(s, s); ctx.translate(-o.t.x, -o.t.y - 14); this.drawTower(o.t); ctx.restore(); }
        if (this.state === 'build' && !RULE.noUp && canPath(o.t)) { // It can pick its path.
          const up = calm() ? 0 : Math.sin(this.t * 6) * 2, x = o.t.x, y = o.t.y - 34 - (o.t.br ? 14 : 0) + up;
          ctx.fillStyle = '#1d1828'; ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x + 9, y + 1); ctx.lineTo(x + 4, y + 1); ctx.lineTo(x + 4, y + 8); ctx.lineTo(x - 4, y + 8); ctx.lineTo(x - 4, y + 1); ctx.lineTo(x - 9, y + 1); ctx.fill();
          ctx.fillStyle = C.lime; ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x + 6, y - 1); ctx.lineTo(x + 2, y - 1); ctx.lineTo(x + 2, y + 6); ctx.lineTo(x - 2, y + 6); ctx.lineTo(x - 2, y - 1); ctx.lineTo(x - 6, y - 1); ctx.fill();
        }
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
        if (s.kind === 'ball') { ctx.fillStyle = s.burn ? '#ff6b3d' : s.stun ? '#8a6a1a' : '#2b2738'; ctx.beginPath(); ctx.arc(s.x, s.y, s.small ? 3 : 5, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = s.stun ? '#ffe08a' : '#5d5578'; ctx.fillRect(s.x - 2, s.y - 3, 2, 2); }
        else if (s.kind === 'arrow') { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a || 0); ctx.fillStyle = s.big ? '#ffd27a' : C.ink; ctx.fillRect(s.big ? -12 : -7, -1, s.big ? 18 : 12, 2); ctx.fillStyle = s.poison ? '#7dff5c' : '#b8e65c'; ctx.fillRect(3, s.poison ? -3 : -2, s.poison ? 5 : 4, s.poison ? 6 : 4); ctx.restore(); }
        else { ctx.fillStyle = s.brittle ? '#ffb3e6' : '#bff6ff'; ctx.fillRect(s.x - 3, s.y - 3, 6, 6); ctx.fillStyle = C.cyan; ctx.fillRect(s.x - 1, s.y - 1, 2, 2); }
      }
      for (const b of this.bolts) {
        ctx.strokeStyle = b.color || (b.life > 0.08 ? '#f4ecdc' : b.big ? '#ffd27a' : '#a78bfa'); ctx.lineWidth = b.big ? 6 : 3; ctx.beginPath();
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
      if (sight < 1) { // Fog: soft clouds that drift over the map.
        const fog = cached('tower-fog', 320, 200, (g) => { const a = g.createRadialGradient(160, 100, 10, 160, 100, 160); a.addColorStop(0, 'rgba(214,224,240,.5)'); a.addColorStop(1, 'rgba(214,224,240,0)'); g.fillStyle = a; g.setTransform(1, 0, 0, 0.62, 0, 38); g.fillRect(0, -100, 320, 400); });
        ctx.globalAlpha = 0.75;
        for (let i = 0; i < 5; i++) ctx.drawImage(fog, ((i * 173 + this.t * (calm() ? 0 : 9 + i * 3)) % (MW + 360)) - 340, i * 112 - 40, 340, 200);
        ctx.globalAlpha = 1;
      }
      ctx.font = font(small); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const p of this.pops) { const w = p.text.length * small / 2 + 2; ctx.globalAlpha = 1 - p.t / 0.9; ctx.fillStyle = p.color; ctx.fillText(p.text, clamp(p.x, w, MW - w), p.y - p.t * 30); }
      ctx.globalAlpha = 1;

      if (this.hurt > 0) { ctx.fillStyle = 'rgba(255,59,92,' + (this.hurt * 0.5).toFixed(2) + ')'; ctx.fillRect(0, 0, MW, MH); }
      if (this.aim !== null && this.aimAt && onMap(this.aimAt)) { // Where the power will land.
        const k = POWERS[this.aim], p = spot(this.aimAt);
        ctx.fillStyle = this.aim ? 'rgba(92,225,230,.18)' : 'rgba(255,138,61,.18)'; ctx.strokeStyle = k.color; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, k.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = k.color; ctx.fillRect(p.x - 6, p.y - 1, 12, 2); ctx.fillRect(p.x - 1, p.y - 6, 2, 12);
      }
    },
    // A glowing cable between two towers that make a combo, with a spark running along it.
    cable(a, b, color) {
      const ay = a.y + 8, by = b.y + 8, k = (this.t * 0.9 + a.c * 0.37 + b.r * 0.21) % 1;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#1d1828'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(a.x, ay); ctx.lineTo(b.x, by); ctx.stroke();
      ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a.x, ay); ctx.lineTo(b.x, by); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(a.x + (b.x - a.x) * k - 2, ay + (by - ay) * k - 2, 4, 4);
      ctx.lineCap = 'butt';
    },
    // Everything around the map: lives, coins and the wave, the towers and powers, and the buttons for what is picked.
    drawBar() {
      this.around();
      const shown = Math.max(1, this.wave + (this.state === 'build' ? 1 : 0)), bossy = isBoss(shown), build = this.state === 'build';
      if (this.free) this.text('SANDBOX', ...B.lives, B.money, '#d48bff', 'left');
      else { this.text('♥ ' + this.lives, ...B.lives, B.money, this.hurt > 0 ? C.pink : '#ff6b9a', 'left'); this.text('● ' + num(this.coins), ...B.coins, B.money, C.amber, 'left'); }
      this.text((bossy ? 'BOSS ' : 'WAVE ') + (this.goal ? shown - RULE.from + '/' + RULE.waves : shown), ...B.wave, 11, bossy ? (Math.sin(this.t * 6) > 0 || calm() ? '#ff5470' : '#ffb3c0') : C.ink, 'left');
      const [lx, ly, align] = B.left;
      this.text(!build ? this.queue.length + this.foes.length + ' LEFT' : this.free ? 'READY' : 'NEXT IN ' + Math.ceil(this.timer), lx, ly, 11, C.muted, align);

      TOWERS.forEach((k, i) => {
        const b = B.towers[i], tall = b.h > 60, can = RULE.towers.includes(i), on = this.pick === i && !this.sel, off = !can || !this.canPay(k.cost);
        ctx.fillStyle = on ? '#3a3052' : '#211b31'; ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.strokeStyle = on ? k.color : off ? '#3a3052' : '#5d5578'; ctx.lineWidth = 2; ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
        this.towerIcon({ type: i }, b.x + b.w / 2, b.y + (tall ? 32 : 22), tall ? 1.1 : 0.8, can ? off ? 0.4 : 1 : 0.15);
        this.text(k.name, b.x + b.w / 2, b.y + (tall ? 56 : 41), 8, off ? '#5d5578' : k.color);
        this.text(!can ? 'NOT NOW' : this.free ? 'FREE' : '●' + k.cost, b.x + b.w / 2, b.y + (tall ? 68 : 52), can ? 8 : 7, off ? '#5d5578' : C.amber);
        this.text(String(i + 1), b.x + 5, b.y + 9, 8, '#5d5578', 'left');
        if (!can) { ctx.strokeStyle = '#ff5470'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(b.x + 20, b.y + 10); ctx.lineTo(b.x + b.w - 20, b.y + 30); ctx.moveTo(b.x + b.w - 20, b.y + 10); ctx.lineTo(b.x + 20, b.y + 30); ctx.stroke(); }
      });
      POWERS.forEach((k, i) => {
        const b = B.powers[i], cd = this.pow[i].cd, ready = cd <= 0, on = this.aim === i, live = ready && this.state === 'wave';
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
        if (!ready) { // Recharging: the button fills back up, with the seconds left.
          ctx.fillStyle = 'rgba(13,10,21,.6)'; ctx.fillRect(b.x + 2, b.y + 2, b.w - 4, (b.h - 4) * Math.min(1, cd / (this.free ? 1 : k.cd * RULE.cd)));
          this.text(String(Math.ceil(cd)), cx, cy, 12, C.ink);
        }
        ctx.globalAlpha = glow; ctx.strokeStyle = on ? '#ffffff' : ready ? k.color : '#3a3052'; ctx.lineWidth = on ? 3 : 2; ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2); ctx.globalAlpha = 1;
        this.text(k.name, cx, b.y + 44, 7, ready ? k.color : '#5d5578');
        this.text(on ? 'AIM!' : ready ? 'READY' : 'WAIT', cx, b.y + 53, 7, on ? '#ffffff' : ready ? C.ink : '#5d5578');
        this.text(k.key.slice(3), b.x + 4, b.y + 8, 7, '#5d5578', 'left');
      });
      const bonus = this.goBonus();
      if (build) this.button(B.go, isBoss(this.wave + 1) ? 'BOSS ▶' : 'GO ▶', this.free ? 'START WAVE' : bonus ? 'BONUS +' + bonus : 'NEXT WAVE', isBoss(this.wave + 1) ? '#ff5470' : C.lime, true);
      else this.button(B.go, 'SPEED ' + this.spd + 'x', 'TAP TO CHANGE', C.cyan, this.spd > 1);

      const t = this.sel;
      if (t) {
        const tier = tierOf(t), cost = nextCost(t), gold = tier > 2 ? '#bff6ff' : '#ffd27a', path = canPath(t);
        const [nx, ny] = B.name, most = side ? B.up.w : undefined;
        this.text(nameOf(t), nx, ny, 9, tier > 1 ? gold : TOWERS[t.type].color, 'left', most);
        this.text('TIER ' + tier + ' LV ' + t.lv + (t.lv > LEVELS ? '' : '/' + LEVELS), nx, ny + (side ? 15 : 17), 8, C.muted, 'left', most);
        if (this.choosing) { this.button(B.back, 'BACK', '', C.muted, false); return; }
        if (RULE.noUp) { this.button(B.up, 'UPGRADE', 'NOT NOW', C.muted, false, true); this.button(B.enh, 'ENHANCE', 'NOT NOW', C.muted, false, true); }
        else {
          if (path) { const lit = calm() || Math.sin(this.t * 6) > 0; this.button(B.up, 'PICK PATH', 'FREE', lit ? '#ffffff' : C.lime, true); }
          else if (cost === null) this.button(B.up, 'TOP LEVEL', '', C.muted, false, true);
          else this.button(B.up, 'UPGRADE', this.free ? 'TO LEVEL ' + (t.path ? LEVELS : PATH_LV) : '●' + num(cost), C.lime, false, !this.canPay(cost));
          if (tier >= TIERS) this.button(B.enh, 'TOP TIER', '', C.muted, false, true);
          else this.button(B.enh, tier > 1 ? 'ENHANCE ★★' : 'ENHANCE ★', this.free ? 'FREE' : '●' + num(enhCost()), tier > 1 ? '#bff6ff' : '#ffd27a', false, !this.canPay(enhCost()));
        }
        this.button(B.sell, 'SELL', this.free ? '' : '+●' + num(sellValue(t)), C.pink, false);
        return;
      }
      if (this.free) this.button(B.tools, this.panel === 'tools' ? 'CLOSE TOOLS' : 'TOOLS ▲', '', '#d48bff', this.panel === 'tools');
      else {
        // What the picked tower is good at, and under it the map and the combos of that tower in turn.
        const tips = ['ARROW: BEATS BATS', 'CANNON: BEATS KNIGHTS', 'ICE: SLOWS, HITS GHOST', 'ZAP: SLIMES AND GHOSTS'], mates = [0, 1, 2, 3].filter((i) => i !== this.pick && RULE.towers.includes(i));
        const list = [(grind ? 'GRIND: ' : 'MAP: ') + MAPNAME].concat(mates.map((i) => 'BY ' + TOWERS[i].name + ': ' + comboOf(i, this.pick).name)), n = Math.floor(this.t / Math.max(1, this.spd) / 4) % list.length;
        const full = this.towers.length >= RULE.most, two = [
          [this.aim !== null ? POWERS[this.aim].name + ': TAP THE ROAD' : tips[this.pick], C.muted],
          RULE.most ? ['TOWERS: ' + this.towers.length + ' OF ' + RULE.most, full ? C.pink : C.cyan] : [this.towers.length ? list[n] : 'TAP THE GRASS TO BUILD', n && this.towers.length ? comboOf(mates[n - 1], this.pick).color : C.muted],
        ];
        let [tx, ty] = B.name;
        for (const [tip, color] of two) { for (const l of this.lines(tip, B.line)) { this.text(l, tx, ty, 8, color, 'left'); ty += 12; } ty += 5; }
      }
      this.button(B.stats, 'STATS', '', C.cyan, false);
      this.button(B.auto, autoOn ? 'AUTO: ON' : 'AUTO: OFF', '', autoOn ? C.lime : C.violet, autoOn); // Purple when off, so it doesn't look like QUIT NOW.
      if (this.quitT > 0) this.button(B.quit, 'YES, QUIT', '', C.pink, true);
      else this.button(B.quit, 'QUIT NOW', '', C.muted, false);
    },
  };

  // Another player on this device now, or this player's save came from another device.
  Arcade.on('own', readSave); Arcade.on('saves', readSave);

  tower._t = { stat, nextCost, enhCost, waveType, waveList, SPECIAL }; // For tests.
  Arcade.register('tower', tower);
})();
