/* Flip Rider (game id "fliprider"): a side-view motorbike stunt game with hand-made levels.
   Loaded on demand by js/arcade.js the first time the game is opened.

   The bike is three masses: the rear wheel, the front wheel and the rider. A stiff bar keeps the wheels apart and two
   springs hold the rider up, so the bike bounces on its suspension. The rear wheel is driven by the engine and grips the
   ground through friction, so it can spin, skid and pull wheelies. Leaning turns the whole bike (strongly in the air).
   Hitting anything with the rider's head or body is a crash: the rider tumbles off as a rag doll, and you start again
   at the last checkpoint.

   Each level has a time for 2 and 3 stars. Every flip landed takes time off: 1 s for a single, 2.5 s for a double,
   4.5 s for a triple. A level's points are 1000 x (3-star time / your time), so beating the 3-star time is worth more than 1000.
   The leaderboard score is the total of your best points on every level. Finishing a level ends the "game" in the
   shell (over()), so the score is saved and the top 10 shows; Play again goes back to the level map.
   Stars unlock two faster bikes. Your best run on each level is kept as a see-through ghost to race against.

   Keys: up / W gas, down / S brake and reverse, left / A lean back, right / D lean forward, R restart the level,
   M the level map; on the map B (or the arrows under the bike) picks a bike.
   Phone or tablet: lean buttons on the left, brake and gas on the right (sideways). */
(() => {
  const { clamp, sfx, setScore, over, shake } = Arcade;
  // A chunky cartoon font (Lilita One, served from this site), a bit larger than the site's pixel font sizes it replaces.
  const FONT = '"Lilita One", "Arial Black", Impact, sans-serif';
  const font = (px) => Math.round(px * 1.75) + 'px ' + FONT;
  let fontReady = false;
  if (typeof window !== 'undefined' && !window.FR_NO_DOM && typeof FontFace === 'function' && typeof document !== 'undefined' && document.fonts) {
    try { const ff = new FontFace('Lilita One', 'url(/fonts/lilita-one.woff2)'); document.fonts.add(ff); ff.load().then(() => { fontReady = true; }, () => { fontReady = true; }); } catch (e) { fontReady = true; }
  } else fontReady = true;
  let ctx = Arcade.ctx; // Swapped for a moment while the ghost bike is drawn off screen.

  const W = 800, H = 450;
  const G = 1150;          // Gravity, px/s².
  const AIR_G = 0.84;      // Gravity is a little weaker on the bike while it flies: floatier jumps.
  const WR = 15;           // Wheel radius.
  const BASE = 58;         // Wheelbase: rear axle to front axle.
  const REV = 170;         // Top speed backwards.
  const BOOST = 1050;      // Speed after a boost pad.
  const MI = 0.35;         // How heavy a wheel's spin is next to the wheel itself.
  const K_SUS = 6000, C_SUS = 55; // The rider's springs.
  const SUB = 2;           // Physics steps per shell step (the shell steps at 1/120 s).
  const TAU = Math.PI * 2;
  const KEY = 'arcade:fliprider-levels';
  const GHOST = 'arcade:fliprider-ghost-';
  const GHOST_FPS = 20;
  // A phone or tablet. A laptop with a touchscreen has a mouse and keys too, so it is told the keys; the thumb buttons
  // come up there at the first real touch (see touchy).
  const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

  // The bikes. top: top speed at the tyre (px/s), engine: how hard it pulls, spin: how fast it turns (handling),
  // stab: how steady it is (holds its angle in the air, soaks up landings). price: coins to buy it.
  // ab: its special ability (Space, or the round button on a phone). The rest are its paint and the rider's kit.
  const BIKES = [
    { name: 'SCOUT', price: 0, top: 660, engine: 5600, spin: 1, stab: 1, ab: 'recover',
      body: '#ff6a2a', body2: '#ffb347', dark: '#b8401a', rim: '#ffd23a', fork: '#ffd23a', num: '7',
      suit: '#2b2f5c', suit2: '#5ce1e6', pants: '#23264a', helmet: '#f4f4f4', helmet2: '#ff6a2a', visor: '#1b1b2a', boot: '#f4f4f4' },
    { name: 'VIPER', price: 250, top: 700, engine: 6200, spin: 1.05, stab: 0.9, ab: 'nitro',
      body: '#57c24a', body2: '#c8ff7a', dark: '#2f7a2a', rim: '#1c1d26', fork: '#c9ced8', num: '23',
      suit: '#1c1d26', suit2: '#7ad36b', pants: '#2a2d36', helmet: '#20232b', helmet2: '#7ad36b', visor: '#ffd23a', boot: '#1c1d26' },
    { name: 'GRIZZLY', price: 600, top: 650, engine: 6700, spin: 0.9, stab: 1.6, ab: 'grip',
      body: '#d9a13b', body2: '#ffe08a', dark: '#7a5a1a', rim: '#30343b', fork: '#4a4f58', num: '44',
      suit: '#5a3b25', suit2: '#ffd23a', pants: '#3a2a1a', helmet: '#30343b', helmet2: '#ffd23a', visor: '#ff8a3a', boot: '#3a2a1a' },
    { name: 'PHANTOM', price: 1100, top: 730, engine: 6200, spin: 1.25, stab: 0.85, ab: 'focus',
      body: '#8f6cf0', body2: '#5ce1e6', dark: '#4a2f9a', rim: '#5ce1e6', fork: '#5ce1e6', num: '1',
      suit: '#13101c', suit2: '#ff6b9a', pants: '#1d1830', helmet: '#a78bfa', helmet2: '#5ce1e6', visor: '#ff6b9a', boot: '#13101c' },
    { name: 'COMET', price: 1800, top: 780, engine: 6900, spin: 1.12, stab: 1.1, ab: 'hop',
      body: '#f2f2f6', body2: '#ff3b4a', dark: '#9a1a2a', rim: '#ff3b4a', fork: '#c9ced8', num: '99',
      suit: '#ff3b4a', suit2: '#ffffff', pants: '#2a2d36', helmet: '#ffffff', helmet2: '#ff3b4a', visor: '#1b1b2a', boot: '#ffffff' },
  ];
  // What each ability does. cd: seconds before it can be used again. act: how long it lasts.
  const ABILITIES = {
    recover: { name: 'QUICK RECOVERY', short: 'RECOVER', cd: 4, act: 0.45, text: 'Snaps the bike level in the air or after a bad landing.' },
    nitro: { name: 'NITRO BOOST', short: 'NITRO', cd: 5, act: 0.7, text: 'A rocket push forward, even in mid-air.' },
    grip: { name: 'MAGNET TYRES', short: 'GRIP', cd: 7, act: 3, text: 'Three seconds of super grip that sticks to the track.' },
    focus: { name: 'FOCUS', short: 'FOCUS', cd: 8, act: 3, text: 'Slows everything down for three seconds.' },
    hop: { name: 'BUNNY HOP', short: 'HOP', cd: 2.5, act: 0.2, text: 'Pops the bike up off the ground.' },
  };
  // Upgrades: four steps each, bought per bike. cost[n] is the price of step n + 1.
  const UPGRADES = [
    { key: 'engine', name: 'ENGINE', text: 'More pull and a higher top speed.' },
    { key: 'susp', name: 'SUSPENSION', text: 'Softer landings, less bounce.' },
    { key: 'grip', name: 'GRIP', text: 'The tyres hold on better.' },
    { key: 'brakes', name: 'BRAKES', text: 'Stops faster, reverses faster.' },
    { key: 'bal', name: 'BALANCE', text: 'Turns faster and holds steady in the air.' },
  ];
  const UP_COST = [40, 90, 160, 250];
  // A bike with its upgrades: the numbers the physics uses.
  function tuned(bi, up) {
    const b = BIKES[bi], u = up || [0, 0, 0, 0, 0];
    return Object.assign({}, b, {
      top: b.top * (1 + 0.025 * u[0]), engine: b.engine * (1 + 0.07 * u[0]),
      sus: 1 + 0.22 * u[1] + (b.stab - 1) * 0.5, grip: 1 + 0.07 * u[2], brake: 1 + 0.2 * u[3],
      spin: b.spin * (1 + 0.05 * u[4]), stab: b.stab * (1 + 0.25 * u[4]),
    });
  }
  // 0..1 bars for the garage.
  const bikeStats = (t) => [
    ['SPEED', (t.top - 600) / 220], ['ACCELERATION', (t.engine - 5000) / 2900],
    ['HANDLING', (t.spin - 0.8) / 0.65], ['STABILITY', (t.stab - 0.6) / 1.6],
  ];

  // Random numbers for the looks only (trees, stars, dust), so they never change how a level plays.
  const rng = (seed) => {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), s | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const fx = rng(99);
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

  /* ---------- Looks of each place ---------- */
  // sky: top, middle and bottom of the sky. far / mid / near: the three far-away layers and their kinds.
  // dirt, speck: the ground. top / top2: the surface and its darker edge. style: how the surface is drawn.
  // deco: what stands along the track. sun: sun or moon (null: none). night: stars. weather: what floats in the air.
  // pit: what fills the bottom of the pits. dust: the colour of the dust the wheels throw up.
  const THEMES = {
    meadow: { sky: ['#3d9ff0', '#7cc6ff', '#d6f3ff'], far: '#9cc4e4', mid: '#79b07e', near: '#4f9a4a', farKind: 'mountains', midKind: 'hills', nearKind: 'trees',
      dirt: '#7b4a2b', speck: '#5d3720', top: '#6fd34a', top2: '#3f9a30', style: 'grass', deco: 'meadow', sun: '#fff6c8', weather: 'pollen', pit: 'chasm', dust: '#c9a27e' },
    desert: { sky: ['#f9a65a', '#ffc983', '#fff0cc'], far: '#e9b585', mid: '#d89a5e', near: '#bf7a42', farKind: 'mesas', midKind: 'dunes', nearKind: 'arches',
      dirt: '#c77a3c', speck: '#a3602c', top: '#f4c76f', top2: '#d79a48', style: 'sand', deco: 'desert', sun: '#fff2b0', weather: 'sand', pit: 'chasm', dust: '#f0c98a' },
    docks: { sky: ['#4d8fd6', '#8cc0ef', '#e4f2ff'], far: '#9db1ca', mid: '#6d86a4', near: '#3e5675', farKind: 'cranes', midKind: 'ships', nearKind: 'containers',
      dirt: '#5b6068', speck: '#454a52', top: '#a3aab4', top2: '#6c727c', style: 'concrete', deco: 'docks', sun: '#ffffff', weather: 'gulls', pit: 'water', dust: '#c4c8ce' },
    city: { sky: ['#1f1d5c', '#7a3f8a', '#ff9a78'], far: '#4c4190', mid: '#34296a', near: '#211a45', farKind: 'towers', midKind: 'buildings', nearKind: 'citynear',
      dirt: '#37324c', speck: '#2a2640', top: '#4a4560', top2: '#2a2640', style: 'asphalt', deco: 'city', sun: '#ffd9a0', night: true, weather: 'none', pit: 'chasm', dust: '#8a84a0' },
    forest: { sky: ['#5fb8f0', '#9fd8ff', '#e8f8ff'], far: '#7aa892', mid: '#3f7a58', near: '#24543a', farKind: 'mountains', midKind: 'pines', nearKind: 'bigpines',
      dirt: '#5a3b25', speck: '#422a19', top: '#52c24f', top2: '#2e8a30', style: 'grass', deco: 'forest', sun: '#fff6c8', weather: 'leaves', pit: 'chasm', dust: '#a88760' },
    quarry: { sky: ['#e8a868', '#f7cd96', '#fff1da'], far: '#c9ac90', mid: '#a1846a', near: '#7c624c', farKind: 'mesas', midKind: 'rocks', nearKind: 'machines',
      dirt: '#8a6d55', speck: '#6c533f', top: '#c9a37f', top2: '#a07f5f', style: 'rock', deco: 'quarry', sun: '#fff6d0', weather: 'dust', pit: 'chasm', dust: '#d8bb98' },
    snow: { sky: ['#6fa8ec', '#a9d0ff', '#f0f8ff'], far: '#d6e6f6', mid: '#adc7e0', near: '#7f9fbf', farKind: 'mountains', midKind: 'pines', nearKind: 'snowpines',
      dirt: '#7c96b0', speck: '#61798f', top: '#ffffff', top2: '#cfe0f0', style: 'snow', deco: 'snow', sun: '#ffffff', weather: 'snow', pit: 'ice', dust: '#ffffff' },
    lava: { sky: ['#14060e', '#4a1420', '#b8391f'], far: '#5a1f28', mid: '#3a141b', near: '#240b10', farKind: 'volcano', midKind: 'rocks', nearKind: 'spires',
      dirt: '#3b2327', speck: '#2a1719', top: '#5a3438', top2: '#2a1719', style: 'lava', deco: 'lava', sun: null, night: true, weather: 'embers', pit: 'lava', dust: '#8a5a50' },
    neon: { sky: ['#07061f', '#24124f', '#5a2378'], far: '#2b2462', mid: '#1c1745', near: '#120f2e', farKind: 'towers', midKind: 'neonmid', nearKind: 'neon',
      dirt: '#151229', speck: '#221d40', top: '#5ce1e6', top2: '#2a8f9a', style: 'neon', deco: 'neon', sun: '#ff9ad0', night: true, weather: 'motes', pit: 'grid', dust: '#5ce1e6' },
    factory: { sky: ['#5a4f82', '#c27a5e', '#ffb877'], far: '#8a6f84', mid: '#5f4f66', near: '#3d3248', farKind: 'chimneys', midKind: 'factory', nearKind: 'pipes',
      dirt: '#46455a', speck: '#34334a', top: '#aab2c2', top2: '#66708a', style: 'metal', deco: 'factory', sun: '#ffcf9a', weather: 'smoke', pit: 'acid', dust: '#b4aca6' },
    space: { sky: ['#01020a', '#0a0e2c', '#1c1546'], far: '#3a4a8c', mid: '#232a5a', near: '#151a3c', farKind: 'planet', midKind: 'station', nearKind: 'trusses',
      dirt: '#262a40', speck: '#343a58', top: '#dfe6f5', top2: '#8792b0', style: 'hull', deco: 'space', sun: null, night: true, weather: 'stardust', pit: 'void', dust: '#c8d4ff' },
    canyon: { sky: ['#f57a4a', '#ffa96a', '#ffe0a0'], far: '#d1805a', mid: '#a8503c', near: '#7d3528', farKind: 'mesas', midKind: 'rocks', nearKind: 'hoodoos',
      dirt: '#8f4a35', speck: '#6f3527', top: '#e0965a', top2: '#b06a3a', style: 'rock', deco: 'desert', sun: '#fff0b0', weather: 'sand', pit: 'chasm', dust: '#e8b080' },
  };
  // The bright cartoon look: every place's colours a little richer than they were drawn.
  (function vivid() {
    const hsl = (h) => {
      const n = parseInt(h.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
      if (!d) return [0, 0, l];
      const sat = d / (1 - Math.abs(2 * l - 1));
      const hue = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return [hue * 60, sat, l];
    };
    const hex = ([hh, ss, ll]) => {
      const c = (1 - Math.abs(2 * ll - 1)) * ss, x = c * (1 - Math.abs((hh / 60) % 2 - 1)), m = ll - c / 2;
      const [r, g, b] = hh < 60 ? [c, x, 0] : hh < 120 ? [x, c, 0] : hh < 180 ? [0, c, x] : hh < 240 ? [0, x, c] : hh < 300 ? [x, 0, c] : [c, 0, x];
      return '#' + [r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
    };
    const boost = (h, k, dl = 0) => { const [a, b, c] = hsl(h); return hex([a, Math.min(1, b * k + (b > 0.05 ? 0.06 : 0)), Math.max(0, Math.min(1, c + dl))]); };
    for (const th of Object.values(THEMES)) {
      th.sky = th.sky.map((c) => boost(c, 1.25));
      th.far = boost(th.far, 1.3); th.mid = boost(th.mid, 1.35); th.near = boost(th.near, 1.35);
      th.dirt = boost(th.dirt, 1.3); th.speck = boost(th.speck, 1.3); th.top = boost(th.top, 1.2, 0.02); th.top2 = boost(th.top2, 1.25);
    }
  })();
  /* ---------- Building a level ---------- */
  // Levels are written as a ride from left to right with a cursor (x, y). y grows downwards, like the screen.
  // Ground pieces are polylines; solid is below them. A gap ends a piece and starts a new one further on.
  function builder() {
    const L = {
      pieces: [], blocks: [], loops: [], planks: [], spikes: [], saws: [], tnts: [], crushers: [], maces: [],
      boosts: [], springs: [], cps: [], pits: [], finish: null, maxY: 0, minY: 0,
      bodies: [], spinners: [], smash: [], gates: [], belts: [], coins: [], gems: [], lips: [],
    };
    let x = -260, y = 0, deckMode = false;
    let cur = [[x, y - 700], [x, y], [0, 0]]; // A tall wall behind the start, so you can't ride off the back.
    x = 0;
    L.pieces.push(cur);
    const add = () => { cur.push([x, y]); L.maxY = Math.max(L.maxY, y); L.minY = Math.min(L.minY, y); };
    const smooth = (len, f) => { // f(t) is the height change at t (0..1).
      const x0 = x, y0 = y, n = Math.max(2, Math.ceil(len / 14));
      for (let i = 1; i <= n; i++) { x = x0 + len * i / n; y = y0 + f(i / n); add(); }
      return b;
    };
    const b = {
      L,
      get x() { return x; }, get y() { return y; },
      flat(len) { x += len; add(); return b; },
      // From here on (until the next gap) the track is a built deck on stilts, not ground: wood, or steel in town.
      // Where it changes in the middle of a piece, the piece is cut in two there (with no pit between).
      deck(on = true) {
        deckMode = on;
        if (cur[cur.length - 1][0] > cur[1][0] && !!cur.deck !== on) {
          cur.push([x, y + 900]); cur.joinEnd = true;
          cur = [[x, y + 900], [x, y]]; cur.joinStart = true; L.pieces.push(cur);
        }
        cur.deck = on;
        return b;
      },
      slope(len, dy) { x += len; y += dy; add(); return b; },
      // Smooth S-curve up (dy < 0) or down.
      ease(len, dy) { return smooth(len, (t) => dy * (1 - Math.cos(Math.PI * t)) / 2); },
      // A bump (h > 0) or a dip (h < 0) that ends at the same height.
      hill(len, h) { return smooth(len, (t) => -h * (1 - Math.cos(TAU * t)) / 2); },
      // A kicker: flat at the start, steep at the lip.
      // Its lip launches the bike high (see launch() in the game).
      kick(len, h) { smooth(len, (t) => -h * (1 - Math.cos(t * Math.PI / 2))); L.lips.push({ x, y, a: Math.atan(h * Math.PI / 2 / len), len, h }); return b; },
      // A landing: steep at the start, flat at the end (going down by dy).
      land(len, dy) { return smooth(len, (t) => dy * Math.sin(t * Math.PI / 2)); },
      // A kicker with the ground dropping back down after its lip, so whatever comes next can be jumped over.
      jump(len, h) { return b.kick(len, h).step(h); },
      // A straight drop or step. dy > 0 is a drop, dy < 0 a wall to climb (or jump).
      step(dy) { y += dy; add(); return b; },
      // A pit: the ground stops and starts again len further on, dy lower (or higher).
      gap(len, dy = 0) {
        cur.push([x, y + 900]);
        L.pits.push({ x1: x, x2: x + len, y: Math.max(y, y + dy) + 70 });
        x += len; y += dy;
        cur = [[x, y + 900], [x, y]]; cur.deck = deckMode; L.pieces.push(cur); add();
        return b;
      },
      // A loop the loop of radius r. The ground goes on flat under it.
      loop(r) {
        L.loops.push({ cx: x + r, cy: y - r, r, state: 0 });
        x += r * 2; add();
        return b;
      },
      // A bridge of planks over a pit. Each plank falls a moment after a wheel touches it.
      bridge(len, n) {
        const x0 = x;
        cur.push([x, y + 900]);
        L.pits.push({ x1: x, x2: x + len, y: y + 70 });
        const w = len / n;
        for (let i = 0; i < n; i++) L.planks.push({ x1: x0 + i * w + 1, x2: x0 + (i + 1) * w - 1, y, state: 0, t: 0, dy: 0, vy: 0 });
        x += len;
        cur = [[x, y + 900], [x, y]]; cur.deck = deckMode; L.pieces.push(cur); add();
        return b;
      },
      // A solid shape. pts go clockwise on the screen, so the outside of each edge is its left-hand normal.
      block(pts, kind = 'crate') { L.blocks.push({ pts, kind }); return b; },
      crate(dx, size = 44, kind = 'crate') {
        const x0 = x + dx;
        return b.block([[x0, y - size], [x0 + size, y - size], [x0 + size, y], [x0, y]], kind);
      },
      // A floating platform, dy above the cursor.
      platform(dx, dy, w, h = 22, kind = 'metal') {
        const x0 = x + dx, y0 = y - dy;
        return b.block([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], kind);
      },
      // A wedge ramp standing on the ground: rises h over w.
      wedge(dx, w, h, kind = 'wood') {
        const x0 = x + dx;
        L.lips.push({ x: x0 + w, y: y - h, a: Math.atan(h / w), len: w, h });
        return b.block([[x0, y], [x0 + w, y - h], [x0 + w, y]], kind);
      },
      // A floating lump of ground (an island, or a cave roof): dy is how high its top is above the cursor.
      island(dx, dy, w, h = 60) { return b.platform(dx, dy, w, h, 'rock'); },
      // A roof over the track, its underside 'above' over the cursor: ride under it, but don't jump.
      roof(dx, w, above, thick = 300) { return b.platform(dx, above + thick, w, thick, 'rock'); },
      // Moving things. Each is a solid shape on a 'body' that moves it: slides, falls or tips.
      // A platform dy above the cursor that slides back and forth by (mx, my), there and back in 'period' seconds.
      mover(dx, dy, w, mx, my, period = 3, phase = 0, h = 18) {
        const x0 = x + dx, y0 = y - dy;
        L.bodies.push({ kind: 'mover', px: x0 + w / 2, py: y0, mx, my, period, phase, pts: [[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]] });
        return b;
      },
      // A row of n stone blocks over a pit, at the cursor's height. Each drops a moment after a wheel touches it.
      drops(len, n, delay = 0.3) {
        cur.push([x, y + 900]);
        L.pits.push({ x1: x, x2: x + len, y: y + 70 });
        const w = len / n;
        for (let i = 0; i < n; i++) {
          const x0 = x + i * w + (i ? 0 : 2), x1 = x + (i + 1) * w - (i === n - 1 ? 2 : 0);
          L.bodies.push({ kind: 'drop', px: (x0 + x1) / 2, py: y, delay, pts: [[x0, y], [x1, y], [x1 - 4, y + 34], [x0 + 4, y + 34]] });
        }
        x += len;
        cur = [[x, y + 900], [x, y]]; cur.deck = deckMode; L.pieces.push(cur); add();
        return b;
      },
      // A see-saw over a pit: a plank on a post. It starts with its near end down at the ground and its far end up;
      // ride past the middle and it tips over, so you can ride down the far side.
      seesaw(len, tilt = 0.32) {
        cur.push([x, y + 900]);
        L.pits.push({ x1: x, x2: x + len, y: y + 70 });
        const half = len / 2 - 6, cx = x + len / 2, cy = y - Math.sin(tilt) * half;
        L.bodies.push({ kind: 'seesaw', px: cx, py: cy, tilt, pts: [[cx - half, cy], [cx + half, cy], [cx + half, cy + 14], [cx - half, cy + 14]] });
        x += len;
        cur = [[x, y + 900], [x, y]]; cur.deck = deckMode; L.pieces.push(cur); add();
        return b;
      },
      // A lift in a shallow slot in the track. A main-route lift (secret = false) has a wall after it: ride on, and it
      // carries you up 'rise' to the ground that goes on up there. A secret lift sits in the track you ride over: stop
      // on it for a moment and it takes you up to a hidden route above (built with platforms); ride over it and nothing happens.
      lift(w, rise, secret = false) {
        const x0 = x + 3, x1 = x + w - 3;
        b.step(18).flat(w).step(secret ? -18 : -18 - rise);
        L.bodies.push({ kind: 'lift', px: (x0 + x1) / 2, py: y + (secret ? 0 : rise), rise, secret, pts: [[x0, y + (secret ? 0 : rise)], [x1, y + (secret ? 0 : rise)], [x1, y + (secret ? 0 : rise) + 18], [x0, y + (secret ? 0 : rise) + 18]] });
        return b;
      },
      // A conveyor belt: flat track that moves at speed v (minus: backwards, against you).
      belt(len, v) { L.belts.push({ x1: x, x2: x + len, y, v }); return b.flat(len); },
      // Coins: n in a row, 'above' over the cursor, from dx on. And the level's secret gem.
      coinRow(dx, above, n, gap = 34) { for (let i = 0; i < n; i++) L.coins.push([x + dx + i * gap, y - above]); return b; },
      gem(dx, above) { L.gems.push({ x: x + dx, y: y - above }); return b; },
      // A secret route: a secret lift in the track, and above the track a ledge 'rise' up with coins and the gem on it.
      // Ride over the lift and you stay on the main track, under the ledge. The track runs on flat for len + 320.
      secret(len, rise = 160) {
        b.lift(160, rise, true);
        const x0 = x, y0 = y - rise;
        b.platform(0, rise, len, 40, 'rock');
        const n = Math.floor((len - 160) / 40);
        for (let i = 0; i < n; i++) L.coins.push([x0 + 50 + i * 40, y0 - 34, 1]);
        L.gems.push({ x: x0 + len - 60, y: y0 - 48 });
        return b.flat(len + 160);
      },
      // Traps. dx is measured from the cursor; they sit on the ground at the cursor's height.
      // A spinning bar with blades on both ends, its middle 'above' over the cursor. speed: turns a second (minus: the other way).
      spinner(dx, above, len = 70, speed = 0.5, phase = 0) { L.spinners.push({ x: x + dx, y: y - above, len, speed, phase }); return b; },
      // A stack of cardboard boxes that you smash straight through (they slow you down a little).
      smash(dx, w = 44, h = 44) { L.smash.push({ x: x + dx, y, w, h, broken: false }); return b; },
      // A beam (laser, fire jet or sparks) from the ground up to h, on for part of each 'period' seconds.
      gate(dx, h = 120, period = 2.4, phase = 0, on = 0.45) { L.gates.push({ x: x + dx, y, h, period, phase, on }); return b; },
      spikes(dx, w, up = 0) { L.spikes.push({ x: x + dx, y: y - up, w, down: false }); return b; },
      roofSpikes(dx, w, above) { L.spikes.push({ x: x + dx, y: y - above, w, down: true }); return b; },
      saw(dx, above, r = 26, mx = 0, my = 0, period = 2.4, phase = 0) { L.saws.push({ x: x + dx, y: y - above, r, mx, my, period, phase }); return b; },
      tnt(dx) { L.tnts.push({ x: x + dx, y, gone: false }); return b; },
      crusher(dx, w = 70, rise = 170, period = 2.6, phase = 0) { L.crushers.push({ x: x + dx, w, ground: y, rise, period, phase }); return b; },
      mace(dx, above, len = 120, amp = 1.1, period = 2.4, phase = 0) { L.maces.push({ x: x + dx, y: y - above, len, amp, period, phase }); return b; },
      boost(dx, w = 90) { L.boosts.push({ x: x + dx, y, w }); return b; },
      spring(dx, power = 1000) { L.springs.push({ x: x + dx, y, w: 46, power, squash: 0 }); return b; },
      cp() { L.cps.push({ x: x + 40, y }); return b; },
      finish() {
        b.flat(120);
        L.finish = { x, y };
        b.flat(800);
        cur.push([x, y - 700]); // The wall after the finish line.
        return b;
      },
    };
    return b;
  }


  /* ---------- The levels ---------- */
  // par: [3-star time, 2-star time] in seconds (after flip bonuses). grip: how well the tyres hold (1 is normal, ice is less).
  const LEVELS = [
    // 1: smash boxes, a see-saw, an island hop and a first big jump.
    { name: 'First Gear', theme: 'meadow', par: [17, 23], build(b) {
      b.flat(420).smash(120).flat(260).hill(380, 50).flat(160)
        .kick(150, 40).gap(150, 10).land(200, 30).flat(260)
        .seesaw(360).flat(300).cp()
        .flat(400).secret(520, 170).flat(200).kick(170, 60).flat(1).step(60).flat(110).island(0, 60, 300, 60).flat(520)
        .smash(80, 44, 88).flat(300).hill(420, 70).flat(200).cp()
        .flat(400).boost(0).flat(200).kick(200, 80).gap(320, 60).land(320, 120).flat(260)
        .smash(60, 88, 44).flat(300);
    } },
    // 2: dunes, stones that fall away under you, and a sliding platform in mid-air.
    { name: 'Dune Hopper', theme: 'desert', par: [21, 28], build(b) {
      b.flat(420).ease(320, -70).ease(320, 70).flat(160)
        .kick(170, 60).gap(220, 30).land(280, 90).flat(260)
        .kick(150, 50).drops(400, 5).flat(300).cp()
        .flat(400).kick(170, 60).gap(480, 140).mover(-300, 130, 200, 50, 0, 2.6, 0.94).land(300, 80).flat(300)
        .hill(420, 70).flat(160).smash(60).flat(260).cp()
        .flat(400).secret(520, 170).flat(200).boost(0).flat(200).kick(200, 90).gap(420, 120).land(360, 160).flat(200)
        .kick(150, 50).drops(480, 6).flat(200).hill(380, 60).flat(160);
    } },
    // 3: crates, boxes to smash, barrels, and a wooden pier.
    { name: 'Crate Yard', theme: 'docks', par: [19, 26], build(b) {
      b.flat(460).smash(40).smash(84, 44, 88).flat(400)
        .wedge(0, 110, 40).crate(110, 40).flat(420)
        .jump(150, 45).tnt(90).tnt(126).flat(380).cp()
        .flat(400).secret(520, 170).flat(200).boost(0).flat(200).kick(170, 60).gap(200, 20).deck().flat(400).smash(150, 44, 88).flat(1)
        .kick(150, 40).gap(220, 60).deck(false).land(280, 60).flat(300)
        .wedge(0, 140, 60).platform(140, 60, 280, 24).spikes(170, 220).flat(640).cp()
        .flat(400).seesaw(360).flat(260).jump(150, 45).tnt(80).tnt(116).flat(360)
        .boost(0).flat(200).kick(200, 80).gap(320, 60).land(320, 120).flat(200)
        .smash(40, 88, 88).flat(300);
    } },
    // 4: two loops in a row, a tunnel with lasers, and a steel deck.
    { name: 'Loop Town', theme: 'city', par: [20, 27], build(b) {
      b.flat(320).boost(80).flat(260).loop(105).flat(380)
        .gate(150, 120, 2.4, 0.23).flat(400).cp()
        .flat(400).roof(100, 560, 120).gate(260, 120, 2.2, 0.47).flat(760)
        .kick(170, 60).gap(200, 20).deck().flat(260).boost(0).flat(200).kick(150, 40).gap(220, 60).deck(false).land(260, 60).flat(260)
        .jump(150, 45).tnt(100).flat(340).cp()
        .flat(400).secret(520, 170).flat(200).boost(0).flat(200).loop(105).flat(140).boost(0).flat(160).loop(115).flat(300)
        .gate(150, 120, 2.0, 0.86).flat(360)
        .land(300, 60).flat(160);
    } },
    // 5: saws, spinning blades, see-saw logs and a sawmill deck.
    { name: 'Saw Mill', theme: 'forest', par: [23, 31], build(b) {
      b.flat(420).jump(150, 45).saw(90, 20, 20).flat(400)
        .seesaw(360).flat(300).spinner(200, 135, 60, 0.3, 0.28).flat(400).cp()
        .flat(400).secret(520, 170).flat(400).kick(170, 40).gap(200, 20).deck().flat(200).saw(150, 150, 30, 0, 70, 2.2, 0.01).flat(300)
        .kick(150, 40).gap(200, 60).deck(false).land(260, 60).flat(300)
        .bridge(360, 6).flat(200).spinner(200, 135, 60, 0.3, 0.15).flat(400).cp()
        .flat(400).seesaw(360).flat(200).seesaw(360).flat(300)
        .jump(150, 45).saw(90, 20, 20, 30, 0, 1.6).flat(400).boost(0).flat(200).kick(200, 80).gap(360, 60).land(560, 200).flat(400)
        .hill(340, 40).flat(160);
    } },
    // 6: springs up cliffs, swinging maces, falling stones and an island.
    { name: 'Spring Fever', theme: 'quarry', par: [18, 24], build(b) {
      b.flat(500).spring(100, 1000).flat(260).step(-180).flat(400).land(300, 180).flat(200)
        .mace(200, 240, 150, 1.0, 2.6, 0.26).flat(500).cp()
        .flat(450).kick(150, 50).drops(400, 5).flat(300)
        .spring(40, 1000).flat(150).gap(400, 0).flat(650)
        .kick(170, 60).flat(1).step(60).flat(110).island(0, 60, 300, 60).flat(500).cp()
        .flat(450).secret(520, 170).flat(200).spring(40, 1150).flat(300).step(-200).flat(200).jump(120, 30).spikes(40, 100).flat(260)
        .land(300, 200).flat(200).mace(180, 240, 140, 1.1, 2.4, 0.01).flat(400)
        .hill(400, 60).flat(160);
    } },
    // 7: barrels, crushers, stones that fall into the canyon, and a wooden tower to jump off.
    { name: 'TNT Quarry', theme: 'canyon', par: [18, 24], build(b) {
      b.flat(420).jump(150, 45).tnt(100).flat(360)
        .crusher(200, 80, 180, 2.4, 0.95).flat(460).cp()
        .flat(450).secret(520, 170).flat(200).kick(150, 50).drops(400, 5).flat(260).jump(150, 45).tnt(100).flat(320)
        .crusher(120, 80, 180, 2.2, 0.52).flat(400).cp()
        .flat(300).deck().ease(400, -140).boost(0).flat(220).kick(150, 40).gap(420, 120).deck(false).land(360, 160).flat(200)
        .smash(40, 88, 44).flat(260).crusher(160, 80, 190, 2.6, 0.56).crusher(360, 80, 190, 2.6, 0.46).flat(560)
        .jump(160, 50).tnt(100).flat(650).kick(140, 40).gap(170, 30).land(260, 10).flat(160);
    } },
    // 8: a big drop, an ice cave with icicles, and downhill jumps.
    { name: 'Frost Peak', theme: 'snow', par: [23, 31], build(b) {
      b.flat(400).ease(400, -100).flat(300).kick(150, 40).gap(240, 80).land(320, 160).flat(500)
        .boost(20).flat(250).loop(110).flat(300).cp()
        .flat(400).roof(100, 1000, 130).roofSpikes(350, 120, 130).roofSpikes(700, 120, 130).flat(1200)
        .flat(100).boost(0).flat(200).kick(200, 80).gap(380, 80).land(340, 140).flat(600).cp()
        .flat(400).secret(520, 170).flat(200).seesaw(360).flat(200).bridge(400, 6).flat(120).ease(300, -60).flat(60).saw(120, 150, 28, 0, 60, 2.0, 0.38).flat(300)
        .boost(0).flat(200).loop(100).flat(100).land(300, 100).flat(160);
    } },
    // 9: stones that crumble into lava, fire jets and spinning blades.
    { name: 'Lava Run', theme: 'lava', par: [21, 28], build(b) {
      b.flat(450).kick(150, 50).drops(400, 5).flat(300)
        .gate(150, 120, 2.4, 0.35).flat(300).spinner(200, 135, 60, 0.3, 0.35).flat(400).cp()
        .flat(450).secret(520, 170).flat(200).kick(180, 65).gap(220, 40).land(280, 90).flat(300)
        .bridge(380, 7).flat(200).gate(100, 120, 2.0, 0.10).gate(300, 120, 2.0, 0.95).flat(500).cp()
        .flat(400).kick(150, 50).drops(560, 7).flat(200).mace(160, 240, 150, 1.1, 2.0, 0.05).flat(500)
        .spring(60, 950).flat(80).gap(360, -40).flat(900)
        .boost(0).flat(200).loop(105).flat(160).land(320, 120).flat(160);
    } },
    // 10: lasers, sliding platforms in mid-air and two loops.
    { name: 'Neon Finale', theme: 'neon', par: [24, 32], build(b) {
      b.flat(320).boost(60).flat(220).loop(110).flat(300)
        .gate(150, 120, 2.4, 0.28).flat(400)
        .kick(170, 60).gap(480, 140).mover(-300, 130, 200, 50, 0, 2.6, 0.00).land(300, 80).flat(300).cp()
        .flat(400).roof(100, 600, 120).gate(250, 120, 2.2, 0.57).gate(450, 120, 2.2, 0.45).flat(800)
        .spring(60, 1050).flat(240).step(-180).flat(300).land(260, 180).flat(450)
        .spinner(200, 135, 60, 0.3, 0.08).flat(400).cp()
        .flat(450).secret(520, 170).flat(200).kick(170, 60).gap(480, 140).mover(-300, 130, 200, 50, 0, 2.6, 0.76).land(300, 80).flat(200)
        .boost(0).flat(200).loop(110).flat(140).boost(0).flat(160).loop(115).flat(260)
        .jump(150, 45).spikes(50, 110).flat(360).hill(360, 50).flat(160);
    } },
    // 11: piers, a see-saw over the water, barrels and a sliding platform.
    { name: 'Harbor Rush', theme: 'docks', par: [22, 30], build(b) {
      b.flat(420).wedge(0, 120, 45).crate(120, 45).crate(165, 45).flat(520)
        .seesaw(360).flat(260).jump(150, 45).tnt(90).tnt(126).flat(360).cp()
        .flat(400).secret(520, 170).flat(200).boost(0).flat(200).kick(170, 60).gap(200, 20).deck().flat(300).smash(100).smash(144, 44, 88).flat(1)
        .kick(150, 40).gap(220, 60).deck(false).land(280, 60).flat(300)
        .kick(170, 60).gap(480, 140).mover(-300, 130, 200, 50, 0, 2.6, 0.89).land(300, 80).flat(300).cp()
        .flat(450).wedge(0, 140, 60).platform(140, 60, 300, 24).tnt(260).flat(700)
        .boost(0).flat(240).loop(110).flat(300)
        .seesaw(360).flat(260).smash(40, 88, 88).flat(300)
        .hill(400, 50).flat(160);
    } },
    // 12: gaps between rooftops, steel decks, lasers and big air.
    { name: 'Rooftops', theme: 'city', par: [24, 32], build(b) {
      b.flat(460).kick(150, 40).gap(200, 60).land(160, 20).flat(320)
        .kick(150, 50).gap(220, 40).deck().flat(400).gate(150, 120, 2.4, 0.76).flat(1)
        .kick(150, 40).gap(220, 60).deck(false).land(240, 60).flat(260).cp()
        .flat(450).boost(0).flat(240).kick(200, 80).gap(380, 80).land(340, 140).flat(260)
        .spinner(200, 135, 60, 0.3, 0.29).flat(400)
        .roof(100, 500, 120).gate(280, 120, 2.0, 0.86).flat(700).cp()
        .flat(450).secret(520, 170).flat(200).spring(40, 1000).flat(220).step(-160).flat(300).jump(150, 45).tnt(100).flat(320)
        .land(300, 150).flat(200).boost(0).flat(200).kick(200, 90).gap(420, 120).land(560, 220).flat(400)
        .boost(0).flat(220).loop(110).flat(300);
    } },
    // 13: rope bridges, see-saw logs, blades and a treetop deck.
    { name: 'Timber Trail', theme: 'forest', par: [22, 30], build(b) {
      b.flat(420).bridge(320, 5).flat(320)
        .seesaw(360).flat(260).jump(150, 45).saw(90, 20, 20).flat(400).cp()
        .flat(300).secret(520, 170).flat(200).deck().ease(400, -140).boost(0).flat(220)
        .kick(150, 40).gap(420, 120).deck(false).land(360, 160).flat(260)
        .bridge(400, 7).flat(260).spinner(200, 135, 60, 0.3, 0.29).flat(400).saw(150, 150, 30, 0, 70, 2.2, 0.66).flat(400).cp()
        .flat(450).seesaw(360).flat(200).seesaw(360).flat(300)
        .mace(200, 240, 150, 1.0, 2.4, 0.07).flat(500)
        .jump(150, 45).saw(90, 20, 20, 30, 0, 1.6).flat(360)
        .bridge(360, 6).flat(200).hill(400, 60).flat(160);
    } },
    // 14: slippery ice, crumbling ice blocks, an ice cave and floating ice.
    { name: 'Glacier', theme: 'snow', grip: 0.7, par: [23, 31], build(b) {
      b.flat(500).ease(400, -100).flat(200).kick(150, 40).gap(220, 60).land(300, 120).flat(260)
        .kick(150, 50).drops(400, 5).flat(300).cp()
        .flat(450).boost(0).flat(240).loop(110).flat(300)
        .roof(100, 700, 130).roofSpikes(400, 120, 130).flat(900)
        .kick(170, 60).flat(1).step(60).flat(110).island(0, 60, 300, 60).flat(500).cp()
        .flat(450).secret(520, 170).flat(200).spring(40, 1050).flat(220).step(-180).flat(260).land(300, 180).flat(500)
        .saw(150, 150, 28, 0, 60, 1.8, 0.81).flat(400)
        .boost(0).flat(200).kick(200, 80).gap(320, 60).land(320, 120).flat(200)
        .hill(400, 60).flat(160);
    } },
    // 15: everything at once, over lava.
    { name: 'Volcano Core', theme: 'lava', par: [27, 36], build(b) {
      b.flat(420).jump(150, 45).tnt(100).flat(360).crusher(160, 80, 190, 2.0, 0.74).flat(420).cp()
        .flat(450).secret(520, 170).flat(200).kick(150, 50).drops(480, 6).flat(260)
        .spinner(200, 135, 60, 0.3, 0.27).flat(300).gate(100, 120, 2.0, 0.86).flat(400)
        .kick(170, 60).gap(480, 140).mover(-300, 130, 200, 50, 0, 2.6, 0.33).land(300, 80).flat(300).cp()
        .flat(450).mace(160, 240, 150, 1.15, 2.0, 0.15).flat(400).crusher(140, 80, 190, 2.2, 0.79).crusher(300, 80, 190, 2.2, 0.69).flat(500)
        .seesaw(360).flat(260)
        .spring(60, 1000).flat(80).gap(360, -40).flat(600).cp()
        .flat(300).deck().ease(400, -140).boost(0).flat(220).kick(150, 40).gap(420, 120).deck(false).land(360, 160).flat(200)
        .boost(0).flat(220).loop(110).flat(200).jump(150, 45).spikes(50, 110).flat(360)
        .kick(180, 70).gap(240, 40).land(300, 120).flat(160);
    } },
    // 16: conveyor belts, lifts up to the next floor, presses and saws in a steel works.
    { name: 'Steel Works', theme: 'factory', par: [29, 39], build(b) {
      b.flat(420).belt(480, 260).flat(200)
        .jump(150, 45).tnt(100).flat(360)
        .lift(200, 150).flat(260).crusher(140, 80, 180, 2.4, 0.30).flat(400)
        .kick(150, 40).gap(300, 150).land(300, 60).flat(260).cp()
        .flat(400).belt(400, -160).flat(60).seesaw(360).flat(260)
        .saw(150, 150, 30, 0, 70, 2.2, 0.36).flat(360)
        .boost(0).flat(200).kick(200, 80).gap(380, 80).land(340, 140).flat(260).cp()
        .flat(400).secret(520, 170).flat(200).lift(200, 160).flat(200).smash(80, 44, 88).flat(260).gate(100, 120, 2.2, 0.52).flat(300)
        .ease(400, 160).flat(100).belt(400, 300).flat(1).jump(150, 45).spikes(50, 110).flat(360)
        .hill(360, 50).flat(160);
    } },
    // 17: an assembly line: sliding platforms, presses, crumbling floor, lifts, a loop and fast belts.
    { name: 'Assembly Line', theme: 'factory', par: [33, 45], build(b) {
      b.flat(420).belt(400, 240).flat(60).kick(170, 60).gap(480, 140).mover(-300, 130, 200, 50, 0, 2.6, 0.66).land(300, 80).flat(300)
        .crusher(160, 80, 190, 2.2, 0.08).crusher(320, 80, 190, 2.2, 0.98).flat(500).cp()
        .flat(400).secret(520, 170).flat(200).kick(150, 50).drops(400, 5).flat(300).lift(200, 170).flat(300).spinner(200, 135, 60, 0.3, 0.23).flat(400)
        .ease(400, 170).boost(0).flat(240).loop(110).flat(300).cp()
        .flat(400).belt(400, -180).flat(60).lift(200, 140).flat(260).mace(200, 240, 150, 1.0, 2.4, 0.20).flat(500)
        .kick(170, 60).gap(200, 20).deck().flat(300).saw(150, 150, 30, 0, 70, 2.2, 0.51).flat(300)
        .kick(150, 40).gap(220, 60).deck(false).land(280, 60).flat(300)
        .belt(400, 300).flat(1).boost(0).flat(200).kick(200, 90).gap(420, 120).land(360, 160).flat(200);
    } },
    // 18: a space station in low gravity: long floaty jumps, laser doors and an airlock lift.
    { name: 'Orbit Station', theme: 'space', gravity: 0.6, par: [29, 39], build(b) {
      b.flat(620).kick(170, 60).gap(420, 40).land(400, 120).flat(300)
        .gate(150, 120, 2.4, 0.90).flat(800)
        .lift(200, 160).flat(100).boost(0).flat(220).kick(150, 50).gap(520, 140).land(400, 140).flat(300).cp()
        .flat(400).boost(0).flat(240).loop(120).flat(300)
        .spring(60, 800).flat(260).step(-200).flat(300).land(300, 200).flat(800)
        .spinner(200, 135, 60, 0.3, 0.28).flat(400).cp()
        .flat(400).secret(520, 170).flat(200).kick(170, 60).gap(480, 140).mover(-300, 130, 200, 50, 0, 2.6, 0.58).land(400, 80).flat(300)
        .roof(100, 600, 140).gate(250, 120, 2.2, 0.32).gate(450, 120, 2.2, 0.19).flat(800)
        .boost(0).flat(200).kick(200, 80).gap(560, 80).land(400, 140).flat(260);
    } },
    // 19: even less gravity: huge jumps between floating hull plates, crumbling plates and sliding ones.
    { name: 'Zero Gravity', theme: 'space', gravity: 0.45, par: [32, 43], build(b) {
      b.flat(420).kick(170, 70).gap(560, 60).land(400, 140).flat(300)
        .kick(150, 50).drops(520, 6).flat(300).cp()
        .flat(400).secret(520, 170).flat(200).kick(170, 35).flat(1).step(60).flat(110).island(0, 60, 400, 60).flat(600)
        .spring(60, 700).flat(260).step(-240).flat(300).saw(150, 150, 30, 0, 70, 2.2, 0.12).flat(300)
        .kick(170, 60).gap(560, 160).mover(-360, 140, 220, 70, 0, 2.8, 0.91).land(400, 100).flat(300).cp()
        .flat(400).lift(200, 180).flat(300).mace(200, 240, 150, 1.0, 2.6, 0.19).flat(400)
        .kick(200, 80).gap(640, 200).land(400, 180).flat(300)
        .boost(0).flat(240).loop(120).flat(300).hill(400, 60).flat(160);
    } },
    // 20: the last level: everything from the factory and the station, in orbit.
    { name: 'Final Orbit', theme: 'space', gravity: 0.6, par: [35, 47], build(b) {
      b.flat(420).belt(400, 260).flat(60).jump(150, 45).tnt(100).flat(360)
        .crusher(160, 80, 190, 2.2, 0.63).flat(400)
        .kick(170, 60).gap(480, 140).mover(-300, 130, 200, 50, 0, 2.6, 0.07).land(400, 80).flat(300).cp()
        .flat(400).lift(200, 160).flat(260).gate(150, 120, 2.2, 0.24).flat(300)
        .kick(150, 50).drops(520, 6).flat(300)
        .spinner(200, 135, 60, 0.3, 0.39).flat(400).cp()
        .flat(400).secret(520, 170).flat(200).boost(0).flat(240).loop(120).flat(140).boost(0).flat(160).loop(125).flat(300)
        .belt(400, -160).flat(60).seesaw(360).flat(260)
        .mace(200, 240, 150, 1.0, 2.4, 0.48).flat(500).cp()
        .flat(400).spring(60, 800).flat(260).step(-200).flat(300).saw(150, 150, 30, 0, 70, 2.2, 0.20).flat(300)
        .land(300, 200).flat(200).boost(0).flat(200).kick(200, 90).gap(480, 120).land(400, 160).flat(200)
        .jump(150, 45).spikes(50, 110).flat(360).hill(360, 50).flat(160);
    } },
  ];
  // Coin rows along the best line of each level (x, y pairs), placed by riding it with a test rider.
  const COIN_ROWS = [
    [560,-41,604,-41,645,-41,691,-44,739,-55,1635,-145,1678,-136,1720,-122,1758,-105,1795,-84,2695,-41,2738,-41,2782,-41,2826,-41,2869,-41,4044,-41,4093,-43,4137,-52,4179,-68,4218,-88,4865,-41,4904,-41,4946,-47,4991,-46,5032,-41,5874,-41,5921,-41,5964,-41,6008,-41,6052,-41,6875,-364,6916,-383,6956,-399,6996,-410,7041,-418],
    [557,-70,600,-84,640,-96,685,-105,728,-110,2057,22,2098,17,2138,13,2182,10,2232,-1,3217,-31,3261,-31,3305,-31,3349,-31,3393,-31,4432,123,4476,127,4520,129,4569,129,4611,129,6838,129,6882,129,6932,129,6975,129,7018,129,7240,92,7279,68,7318,42,7350,12,7378,-23,8388,309,8412,284,8445,253,8479,230,8520,214],
    [556,-41,602,-41,645,-41,690,-41,736,-41,1783,-121,1821,-97,1854,-72,1888,-42,1932,-42,3209,-41,3253,-41,3296,-41,3340,-41,3383,-41,4232,-185,4273,-155,4315,-128,4351,-135,4393,-137,5388,-80,5431,-81,5474,-76,5518,-64,5561,-61,6634,-40,6672,-19,6709,2,6748,-3,6797,-1,7791,-139,7820,-171,7854,-203,7885,-228,7919,-252],
    [560,-41,600,-41,646,-41,694,-45,738,-71,1523,-41,1567,-41,1611,-41,1655,-41,1699,-41,2833,-70,2873,-90,2912,-109,2947,-140,2982,-167,4025,-181,4068,-168,4106,-152,4145,-131,4184,-106,6291,-1,6335,-1,6377,-1,6429,-1,6473,-1,6524,-1,6574,-1,6613,-1,6657,-1,6702,-7,7135,-118,7130,-63,7155,-23,7204,-3,7248,-1],
    [557,-82,596,-98,631,-119,670,-135,714,-146,2028,-41,2072,-41,2116,-41,2160,-41,2204,-41,3583,-41,3627,-41,3671,-42,3718,-46,3763,-57,5081,-134,5120,-114,5158,-90,5192,-65,5226,-37,6579,19,6623,19,6667,19,6711,19,6755,19,8073,12,8118,-2,8158,-19,8199,-35,8234,-58,9444,-345,9488,-341,9531,-331,9570,-318,9614,-298],
    [556,-41,584,-77,607,-116,631,-153,654,-188,1599,-47,1641,-55,1683,-59,1731,-58,1773,-54,3017,-91,3059,-91,3103,-91,3147,-91,3193,-91,4641,-86,4685,-100,4728,-110,4773,-124,4812,-145,6845,-91,6887,-91,6935,-91,6960,-128,6984,-165,8399,-82,8438,-95,8483,-105,8528,-112,8566,-114],
    [557,-82,596,-98,631,-119,670,-135,714,-146,2788,-41,2832,-41,2875,-42,2921,-48,2968,-64,3026,-91,3067,-106,3108,-115,3149,-117,3194,-112,4245,-181,4282,-159,4318,-134,4351,-108,4387,-88,5447,-231,5493,-233,5535,-239,5581,-254,5625,-271,6673,13,6716,4,6760,-1,6804,-1,6847,2,7780,-137,7822,-145,7864,-146,7911,-142,7953,-132],
    [557,-77,598,-93,640,-108,681,-121,724,-132,2015,51,2063,48,2104,51,2146,57,2192,59,3244,59,3288,59,3332,59,3376,59,3420,59,4855,59,4898,59,4949,59,4989,57,5038,48,6302,206,6345,194,6388,186,6431,183,6474,183,7849,199,7893,199,7936,197,7984,189,8021,175,9305,139,9347,139,9390,139,9433,139,9477,139],
    [558,-74,598,-92,637,-104,678,-107,723,-100,1975,-91,2019,-91,2063,-91,2107,-91,2151,-91,3405,-91,3449,-91,3493,-92,3538,-99,3580,-114,4657,-26,4701,-26,4745,-26,4789,-26,4833,-26,6086,-72,6127,-88,6168,-99,6209,-103,6250,-100,7457,-175,7485,-208,7512,-239,7540,-268,7573,-301,8641,-132,8686,-128,8730,-120,8778,-115,8822,-116],
    [560,-41,606,-41,650,-43,693,-59,721,-101,1818,-223,1862,-235,1905,-239,1948,-237,1992,-228,3356,119,3403,119,3445,119,3492,119,3534,119,5215,121,5255,121,5294,111,5339,105,5378,102,6958,119,7002,119,7045,118,7091,112,7134,98,7965,282,8011,276,8057,274,8103,276,8142,279,9110,178,9081,134,9034,120,8985,140,8958,183],
    [554,-89,595,-92,639,-85,679,-77,719,-63,1960,-163,2003,-154,2046,-139,2085,-119,2120,-98,3456,-41,3503,-41,3546,-41,3589,-41,3633,-41,4986,1,5030,-4,5075,-6,5119,-3,5163,0,6305,159,6349,152,6392,148,6436,149,6480,154,7405,99,7449,99,7489,101,7535,106,7576,117,8484,158,8527,151,8569,136,8610,123,8655,108],
    [560,-64,599,-78,640,-94,680,-114,721,-126,2199,-48,2239,-64,2278,-85,2318,-101,2358,-112,3871,-68,3899,-99,3928,-127,3961,-158,3995,-185,5352,209,5396,209,5440,209,5484,209,5528,209,7316,209,7360,209,7404,197,7426,165,7453,126,8600,183,8648,195,8695,199,8734,199,8779,199,10362,454,10404,448,10445,437,10486,430,10532,426],
    [556,-41,603,-41,647,-41,692,-41,733,-41,1997,-160,2041,-165,2084,-162,2127,-153,2166,-139,3510,-41,3554,-41,3601,-45,3645,-55,3687,-72,4883,-296,4926,-280,4963,-264,5006,-242,5043,-220,6247,59,6288,59,6335,59,6376,59,6422,59,7722,24,7760,47,7798,61,7842,57,7890,50,9167,10,9204,-12,9241,-33,9283,-51,9320,-63],
    [558,-48,606,-59,648,-73,689,-89,730,-104,2079,-10,2121,-26,2162,-45,2204,-63,2241,-73,3703,-59,3744,-92,3751,-141,3725,-185,3677,-199,4960,-51,5008,-54,5051,-63,5093,-80,5132,-100,7200,-51,7244,-51,7277,-72,7305,-114,7327,-146,8505,-48,8544,-58,8589,-65,8634,-68,8679,-68,9349,-139,9378,-174,9407,-207,9437,-238,9466,-266],
    [557,-82,596,-98,631,-119,670,-135,714,-146,2802,-41,2845,-43,2894,-52,2936,-68,2976,-87,4363,-91,4407,-91,4450,-94,4493,-104,4539,-123,6093,69,6135,69,6183,69,6225,69,6272,69,7871,-192,7902,-222,7938,-253,7969,-277,8005,-301,9559,-111,9607,-112,9651,-116,9697,-129,9735,-143,11001,31,11003,80,11038,117,11085,129,11130,129],
    [558,-41,605,-41,647,-41,691,-41,737,-41,1975,-191,2020,-191,2065,-191,2109,-191,2150,-191,3419,-30,3461,-27,3508,-20,3554,-21,3593,-21,5020,-21,5060,-21,5107,-21,5149,-21,5192,-21,8464,-41,8508,-41,8552,-41,8597,-41,8642,-41,9407,83,9442,107,9483,117,9528,120,9573,119],
    [557,-41,603,-41,646,-41,689,-41,734,-41,2298,119,2342,119,2385,119,2428,119,2470,119,4233,62,4274,49,4315,43,4356,43,4401,52,6026,-45,6064,-22,6103,4,6136,30,6170,57,7550,69,7593,69,7639,69,7682,69,7727,69,9338,-256,9381,-239,9420,-219,9454,-196,9489,-169,11155,-31,11198,-31,11241,-31,11283,-31,11330,-33],
    [559,-41,601,-41,648,-45,693,-57,732,-75,3088,-101,3131,-101,3174,-101,3222,-101,3264,-107,4795,133,4840,124,4885,118,4930,115,4975,114,5855,68,5882,38,5910,8,5943,-25,5976,-57,7630,114,7675,119,7713,126,7757,130,7801,129,9657,-49,9699,-63,9741,-74,9782,-81,9824,-85,11595,289,11635,288,11684,279,11728,262,11768,241],
    [554,-94,591,-116,626,-141,662,-165,699,-187,2244,-33,2287,-36,2330,-36,2377,-32,2420,-25,4176,39,4220,39,4264,38,4312,34,4353,25,5693,-175,5736,-184,5779,-187,5822,-184,5865,-176,7173,23,7212,24,7256,18,7301,14,7345,13,8914,-231,8950,-255,8985,-284,9021,-311,9052,-333,10483,137,10524,131,10571,127,10612,125,10659,125],
    [560,-41,601,-41,649,-41,693,-41,733,-41,3052,119,3100,112,3141,108,3188,107,3230,108,4690,-141,4736,-136,4778,-126,4819,-113,4861,-96,7054,-91,7099,-91,7143,-91,7186,-91,7230,-91,8254,-91,8298,-91,8342,-91,8386,-91,8430,-91,10463,-114,10496,-152,10523,-182,10556,-217,10584,-245,12334,-319,12367,-340,12408,-362,12445,-379,12485,-394],
  ];
  LEVELS.forEach((lv, i) => { lv.coins = COIN_ROWS[i]; });
  // Turns a level's ride into collision segments, a few per 128 px column so each wheel only checks what is near it.
  const COL = 128;
  function compile(def, i) {
    const b = builder();
    def.build(b);
    b.finish();
    const L = b.L;
    L.def = def; L.index = i; L.theme = THEMES[def.theme]; L.grip = def.grip || 1;
    L.segs = []; L.grid = new Map();
    const seg = (ax, ay, bx, by, o = {}) => {
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      if (l2 < 0.01) return;
      const l = Math.sqrt(l2);
      const s = Object.assign({ ax, ay, bx, by, dx, dy, l2, nx: dy / l, ny: -dx / l }, o);
      L.segs.push(s);
      const c0 = Math.floor((Math.min(ax, bx) - 40) / COL), c1 = Math.floor((Math.max(ax, bx) + 40) / COL);
      for (let c = c0; c <= c1; c++) { if (!L.grid.has(c)) L.grid.set(c, []); L.grid.get(c).push(s); }
    };
    // Where a piece was only cut in two (ground to deck), the cut's walls are not solid.
    for (const p of L.pieces) for (let k = 1; k < p.length; k++) {
      if ((k === 1 && p.joinStart) || (k === p.length - 1 && p.joinEnd)) continue;
      seg(p[k - 1][0], p[k - 1][1], p[k][0], p[k][1]);
    }
    for (const bl of L.blocks) for (let k = 0; k < bl.pts.length; k++) { const a = bl.pts[k], c = bl.pts[(k + 1) % bl.pts.length]; seg(a[0], a[1], c[0], c[1]); }
    // Loops: 36 pieces, walked the way the bike rides it (up the right side, over the top, down the left).
    // The lower right part only counts on the way in, the lower left only on the way out, so the bike can ride in and out.
    for (const lp of L.loops) {
      const n = 40;
      for (let k = 0; k < n; k++) {
        const a0 = Math.PI / 2 - TAU * k / n, a1 = Math.PI / 2 - TAU * (k + 1) / n, am = (a0 + a1) / 2;
        const zone = am > -0.9 ? 'in' : am < -3.2 ? 'out' : 'both';
        seg(lp.cx + lp.r * Math.cos(a0), lp.cy + lp.r * Math.sin(a0), lp.cx + lp.r * Math.cos(a1), lp.cy + lp.r * Math.sin(a1), { loop: lp, zone });
      }
    }
    for (const pl of L.planks) seg(pl.x1, pl.y, pl.x2, pl.y, { plank: pl });
    // Moving bodies: their edges are kept in rest position (r...) and moved every physics step.
    // Each edge is filed in every column the body can reach.
    for (const bd of L.bodies) {
      bd.segs = [];
      const xs = bd.pts.map((q) => q[0]), reach = bd.kind === 'mover' ? Math.abs(bd.mx) + 10 : 20;
      const lo = Math.min(...xs) - reach, hi = Math.max(...xs) + reach;
      // Moving things are only ridden on top: their sides would catch the wheels.
      const edges = 1;
      for (let k = 0; k < edges; k++) {
        const a = bd.pts[k], c = bd.pts[(k + 1) % bd.pts.length], dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy);
        const s = { ax: a[0], ay: a[1], bx: c[0], by: c[1], dx, dy, l2: l * l, nx: dy / l, ny: -dx / l, m: bd, r: [a[0], a[1], c[0], c[1]] };
        L.segs.push(s); bd.segs.push(s);
        for (let cc = Math.floor((lo - 40) / COL); cc <= Math.floor((hi + 40) / COL); cc++) { if (!L.grid.has(cc)) L.grid.set(cc, []); L.grid.get(cc).push(s); }
      }
      bd.x0 = Math.min(...xs); bd.x1 = Math.max(...xs);
    }
    for (const bl of L.blocks) { bl.x0 = Math.min(...bl.pts.map((q) => q[0])); bl.x1 = Math.max(...bl.pts.map((q) => q[0])); }
    // Conveyor belts: the flat ground they lie on moves.
    for (const bt of L.belts) for (const s of L.segs) if (!s.m && Math.abs(s.ay - bt.y) < 1 && Math.abs(s.by - bt.y) < 1 && s.ax >= bt.x1 - 1 && s.bx <= bt.x2 + 1 && s.bx > s.ax) s.belt = bt.v;
    // Coins: the ones placed along the best line (def.coins, x and y pairs) and any placed by hand.
    const cs = def.coins || [];
    for (let k = 0; k + 1 < cs.length; k += 2) L.coins.push([cs[k], cs[k + 1]]);
    L.coins = L.coins.map(([x, y, sec]) => ({ x, y, got: false, sec: !!sec }));
    for (const gm of L.gems) gm.got = false;
    L.gravity = def.gravity || 1;
    L.deathY = L.maxY + 520;
    L.length = L.finish.x;
    L.start = { x: 60, y: 0 };
    // Things to look at along the track: only on gentle ground, away from walls, traps and loops.
    // Most stand behind the track; a few small ones (grass, stones) stand in front of it.
    L.deco = [];
    const r = rng(1000 + i * 77);
    const busyAt = (xx, pad) => L.loops.some((lp) => Math.abs(xx - lp.cx) < lp.r + 40 + pad) || L.tnts.some((t) => Math.abs(xx - t.x) < 50 + pad)
      || L.cps.some((c) => Math.abs(xx - c.x) < 40) || Math.abs(xx - L.finish.x) < 110 || L.springs.some((s) => Math.abs(xx - s.x - 23) < 60 + pad)
      || L.spikes.some((s) => xx > s.x - 30 - pad && xx < s.x + s.w + 30 + pad) || L.saws.some((s) => Math.abs(xx - s.x) < 60 + pad)
      || L.crushers.some((c) => xx > c.x - 30 - pad && xx < c.x + c.w + 30 + pad) || L.boosts.some((bp) => xx > bp.x - 20 && xx < bp.x + bp.w + 20)
      || L.spinners.some((s) => Math.abs(xx - s.x) < s.len + 30 + pad) || L.smash.some((s) => xx > s.x - 30 - pad && xx < s.x + s.w + 30 + pad)
      || L.gates.some((g) => Math.abs(xx - g.x) < 40 + pad) || L.blocks.some((bl) => xx > bl.x0 - 20 && xx < bl.x1 + 20);
    for (const p of L.pieces) {
      if (p.deck) continue;
      for (let k = 1; k < p.length; k++) {
        const [ax, ay] = p[k - 1], [bx, by] = p[k];
        if (bx - ax < 10 || Math.abs(by - ay) / (bx - ax) > 0.25) continue;
        for (let xx = ax + r() * 120; xx < bx; xx += 90 + r() * 200) {
          if (xx < -150 || xx > L.finish.x + 500) continue;
          const back = r() < 0.8;
          if (busyAt(xx, back ? 0 : 40)) continue;
          L.deco.push({ x: xx, y: ay + (by - ay) * (xx - ax) / (bx - ax), k: r(), s: 0.75 + r() * 0.5, back });
        }
      }
    }
    return L;
  }


  /* ---------- Saved progress ---------- */
  // { lv: { "0": { t: 21.37, pts: 1023, st: 3, ch: 5 }, ... }, bike: 0, coins: 120, own: [0, 2], up: { "0": [1, 0, 2, 0, 0] }, gems: 3 }
  // st is the medal (1 bronze, 2 silver, 3 gold). ch: the level's challenges done, as bits (1 no crash, 2 every coin, 4 the gem).
  let unsaved = null; // What the browser would not keep (storage full or blocked): the game goes on with it until the page closes.
  if (Arcade.on) Arcade.on('own', () => { unsaved = null; }); // Another player on this device.
  function loadSave() {
    let v = null;
    try { v = JSON.parse(unsaved || localStorage.getItem(KEY) || '{}'); } catch (e) {}
    if (!v || typeof v.lv !== 'object' || !v.lv || Object.values(v.lv).some((l) => !l)) v = { lv: {} };
    if (typeof v.coins !== 'number') v.coins = 0;
    if (!Array.isArray(v.own)) {
      // Older saves unlocked bikes with stars: keep what was open then.
      const st = starsOf(v);
      v.own = [0].concat(st >= 15 ? [1] : [], st >= 35 ? [3] : []);
    }
    if (typeof v.up !== 'object' || !v.up) v.up = {};
    return v;
  }
  const upOf = (s, bi) => (s.up[bi] && s.up[bi].length === 5 ? s.up[bi] : [0, 0, 0, 0, 0]);
  const medalsOf = (s) => [1, 2, 3].map((m) => Object.values(s.lv).filter((v) => (v.st || 0) >= m).length);
  const challengesOf = (s) => Object.values(s.lv).reduce((a, v) => a + ((v.ch || 0) & 1) + ((v.ch || 0) >> 1 & 1) + ((v.ch || 0) >> 2 & 1), 0);
  function writeSave(s) { const t = JSON.stringify(s); try { localStorage.setItem(KEY, t); unsaved = null; } catch (e) { unsaved = t; } }
  const totalOf = (s) => Object.values(s.lv).reduce((a, v) => a + (v.pts || 0), 0);
  const starsOf = (s) => Object.values(s.lv).reduce((a, v) => a + (v.st || 0), 0);
  const fmtT = (t) => { const cs = Math.max(0, Math.round(t * 100)), m = Math.floor(cs / 6000); return m + ':' + String(Math.floor(cs / 100) % 60).padStart(2, '0') + '.' + String(cs % 100).padStart(2, '0'); };
  const flipBonus = (n) => n + (n - 1) * n / 4; // 1, 2.5, 4.5, 7 seconds.
  // Ghosts: the bike's three masses, 20 times a second, as whole pixels. { t: run time, b: bike, d: [rx, ry, fx, fy, bx, by, ...] }
  function loadGhost(i) { try { const g = JSON.parse(localStorage.getItem(GHOST + i) || 'null'); if (g && Array.isArray(g.d) && g.d.length >= 6) return g; } catch (e) {} return null; }
  function saveGhost(i, g) { try { localStorage.setItem(GHOST + i, JSON.stringify(g)); } catch (e) {} }

  /* ---------- Sound ---------- */
  // Short noisy sounds (crashes, landings, explosions) come from a second of white noise, played through a filter.
  const audio = {
    buf: null,
    noise(ac) {
      if (!this.buf) {
        const n = ac.sampleRate, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
        const r = rng(4); for (let i = 0; i < n; i++) d[i] = r() * 2 - 1;
        this.buf = b;
      }
      return this.buf;
    },
    burst(dur, vol, freq, to, type = 'lowpass') {
      const ac = sfx.ac;
      if (!sfx.on || !ac) return;
      try {
        const t = ac.currentTime, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
        src.buffer = this.noise(ac); src.loop = true;
        f.type = type; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(f); f.connect(g); g.connect(ac.destination); src.start(t); src.stop(t + dur + 0.05);
      } catch (e) {}
    },
    thud(p) { sfx.tone(120, 0.2, 'sine', 0.04 + 0.06 * p, 40); this.burst(0.18, 0.02 + 0.05 * p, 700, 150); },
    boom() { this.burst(1.2, 0.25, 2200, 50); sfx.tone(70, 0.9, 'sine', 0.14, 22); },
    crash() { this.burst(0.55, 0.12, 3000, 250, 'bandpass'); sfx.tone(150, 0.3, 'square', 0.035, 55); },
    whoosh() { this.burst(0.6, 0.07, 500, 3500, 'bandpass'); },
    boing() { sfx.tone(180, 0.35, 'triangle', 0.07, 900); },
    chime(notes, vol = 0.035) { notes.forEach((f, i) => setTimeout(() => sfx.tone(f, 0.14, 'square', vol), i * 85)); },
    coin() { sfx.tone(1318, 0.06, 'square', 0.025); setTimeout(() => sfx.tone(1976, 0.12, 'square', 0.025), 55); },
    cash() { [988, 1318, 1568, 2093].forEach((f, i) => setTimeout(() => sfx.tone(f, 0.1, 'triangle', 0.05), i * 60)); },
    click() { sfx.tone(520, 0.05, 'square', 0.025); },
    nope() { sfx.tone(160, 0.18, 'square', 0.03, 110); },
    power(kind) {
      if (kind === 'nitro') { this.burst(0.8, 0.12, 300, 2400, 'bandpass'); sfx.tone(90, 0.5, 'sawtooth', 0.04, 260); }
      else if (kind === 'hop') sfx.tone(240, 0.22, 'triangle', 0.07, 700);
      else if (kind === 'grip') { sfx.tone(180, 0.4, 'sawtooth', 0.03, 120); this.burst(0.3, 0.04, 1200, 400); }
      else if (kind === 'focus') { sfx.tone(660, 0.6, 'sine', 0.05, 220); }
      else { sfx.tone(440, 0.15, 'square', 0.03, 880); this.burst(0.25, 0.04, 2000, 600, 'bandpass'); }
    },
  };
  // The engine: a buzzing two-note tone that follows the rear wheel, gravel noise on the ground and wind in the air.
  // It goes quiet by itself when the game stops being stepped (paused, closed).
  const engine = {
    on: false, last: 0,
    build(ac) {
      const n = (type, f) => { const o = ac.createOscillator(); o.type = type; o.frequency.value = f; return o; };
      this.o1 = n('sawtooth', 60); this.o2 = n('square', 30);
      this.lp = ac.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 600; this.lp.Q.value = 3;
      this.g = ac.createGain(); this.g.gain.value = 0;
      const g2 = ac.createGain(); g2.gain.value = 0.5;
      this.o1.connect(this.lp); this.o2.connect(g2); g2.connect(this.lp); this.lp.connect(this.g); this.g.connect(ac.destination);
      // Gravel and wind.
      this.ns = ac.createBufferSource(); this.ns.buffer = audio.noise(ac); this.ns.loop = true;
      this.bp = ac.createBiquadFilter(); this.bp.type = 'bandpass'; this.bp.frequency.value = 900; this.bp.Q.value = 0.8;
      this.gg = ac.createGain(); this.gg.gain.value = 0;
      this.hp = ac.createBiquadFilter(); this.hp.type = 'highpass'; this.hp.frequency.value = 1500;
      this.gw = ac.createGain(); this.gw.gain.value = 0;
      this.ns.connect(this.bp); this.bp.connect(this.gg); this.gg.connect(ac.destination);
      this.ns.connect(this.hp); this.hp.connect(this.gw); this.gw.connect(ac.destination);
      this.o1.start(); this.o2.start(); this.ns.start();
      this.on = true;
    },
    // rpm: 0..1.3, load: 1 with the gas held, ground: 0..1 how much the tyres roll on dirt, wind: 0..1.
    set(rpm, load, ground, wind) {
      const ac = sfx.ac;
      if (!sfx.on || !ac) { this.quiet(); return; }
      try {
        if (!this.on) this.build(ac);
        const t = ac.currentTime, f = 42 + rpm * 125 + load * 8;
        this.o1.frequency.setTargetAtTime(f, t, 0.05); this.o2.frequency.setTargetAtTime(f / 2, t, 0.05);
        this.lp.frequency.setTargetAtTime(300 + rpm * 1100 + load * 500, t, 0.06);
        this.g.gain.setTargetAtTime(0.016 + load * 0.02 + rpm * 0.008, t, 0.06);
        this.gg.gain.setTargetAtTime(ground * 0.025, t, 0.08);
        this.gw.gain.setTargetAtTime(wind * 0.03, t, 0.15);
        this.last = Date.now();
      } catch (e) {}
    },
    quiet() { try { if (this.on && sfx.ac) { const t = sfx.ac.currentTime; this.g.gain.setTargetAtTime(0, t, 0.03); this.gg.gain.setTargetAtTime(0, t, 0.03); this.gw.gain.setTargetAtTime(0, t, 0.03); } } catch (e) {} },
    stop() { try { if (this.on) { this.o1.stop(); this.o2.stop(); this.ns.stop(); } } catch (e) {} this.on = false; },
  };
  if (typeof setInterval === 'function') setInterval(() => { if (engine.on && Date.now() - engine.last > 150) engine.quiet(); }, 120);

  /* ---------- Small helpers ---------- */
  const near = (L, x0, x1) => {
    const out = [], c0 = Math.floor(x0 / COL), c1 = Math.floor(x1 / COL);
    for (let c = c0; c <= c1; c++) { const g = L.grid.get(c); if (g) for (const s of g) if (!out.includes(s)) out.push(s); }
    return out;
  };
  const active = (s) => {
    if (s.m) return !s.m.gone;
    if (s.plank) return s.plank.state < 2;
    if (s.loop) return s.zone === 'both' || (s.zone === 'in' ? s.loop.state === 0 : s.loop.state === 1);
    return true;
  };
  // Puts a moving body's edges where the body is now: turned by a around (px, py), then moved by (ox, oy).
  function placeBody(bd) {
    const c = Math.cos(bd.a || 0), sn = Math.sin(bd.a || 0), X = bd.px + (bd.ox || 0), Y = bd.py + (bd.oy || 0);
    for (const s of bd.segs) {
      const [rax, ray, rbx, rby] = s.r;
      s.ax = X + c * (rax - bd.px) - sn * (ray - bd.py); s.ay = Y + sn * (rax - bd.px) + c * (ray - bd.py);
      s.bx = X + c * (rbx - bd.px) - sn * (rby - bd.py); s.by = Y + sn * (rbx - bd.px) + c * (rby - bd.py);
      s.dx = s.bx - s.ax; s.dy = s.by - s.ay;
      const l = Math.sqrt(s.l2); s.nx = s.dy / l; s.ny = -s.dx / l;
    }
  }
  // How fast a moving body's surface moves at (x, y).
  const bodyVel = (bd, x, y) => ({ x: (bd.vx || 0) - (bd.w || 0) * (y - bd.py - (bd.oy || 0)), y: (bd.vy || 0) + (bd.w || 0) * (x - bd.px - (bd.ox || 0)) });
  // How far (x, y) is from the line from (ax, ay) to (bx, by).
  function segDist(x, y, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(x - ax - dx * t, y - ay - dy * t);
  }
  // 1 when a gate's beam is on, 0 when off, and in between (0.5) just before it comes on, as a warning.
  const gateOn = (g, t) => { const p = ((t / g.period + g.phase) % 1 + 1) % 1; return p < g.on ? 1 : p > 0.88 ? 0.5 : 0; };
  const wrap = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
  const circleRect = (cx, cy, r, x, y, w, h) => { const qx = clamp(cx, x, x + w), qy = clamp(cy, y, y + h); return (cx - qx) ** 2 + (cy - qy) ** 2 < r * r; };
  function spring(a, b, rest, dt, sus = 1) {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001, ux = dx / d, uy = dy / d;
    const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
    const f = (K_SUS * (d - rest) + C_SUS * sus * rel) * dt;
    a.vx += ux * f / a.m; a.vy += uy * f / a.m; b.vx -= ux * f / b.m; b.vy -= uy * f / b.m;
  }
  // Keeps two masses between lo and hi apart (moves them, and stops them moving further apart or together).
  function keep(a, b, lo, hi) {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001;
    const want = clamp(d, lo, hi);
    if (want === d && lo !== hi) return;
    const ux = dx / d, uy = dy / d, wa = 1 / a.m, wb = 1 / b.m, sum = wa + wb;
    const c = d - want;
    a.x += ux * c * wa / sum; a.y += uy * c * wa / sum; b.x -= ux * c * wb / sum; b.y -= uy * c * wb / sum;
    const rv = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
    if (lo === hi || (d > hi && rv > 0) || (d < lo && rv < 0)) {
      a.vx += ux * rv * wa / sum; a.vy += uy * rv * wa / sum; b.vx -= ux * rv * wb / sum; b.vy -= uy * rv * wb / sum;
    }
  }


  // Two-bone reach (a leg or an arm): from a to c with bones l1 and l2. side picks which way the joint bends.
  function ik(a, c, l1, l2, side) {
    let dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy) || 0.001;
    const dd = Math.min(d, l1 + l2 - 0.01);
    const along = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    dx /= d; dy /= d;
    return { x: a.x + dx * along - dy * h * side, y: a.y + dy * along + dx * h * side };
  }
  // The rider's body in the bike's frame (x from the rear axle to the front axle, y down).
  // bl: where the rider's mass sits, lean: -1 (back) to 1 (forward), sag: how far the springs are squashed, tuck: 0..1 in the air.
  function pose(bl, lean, sag, tuck) {
    const y0 = sag * 0.5;
    const ankle = { x: 22, y: -12 + y0 }, hand = { x: 41.5, y: -46 + y0 };
    const hip = { x: bl.x - 3 + lean * 6 - tuck * 2, y: bl.y - 3 + (lean < 0 ? -lean * 3 : -lean * 2) + tuck * 3 };
    const a = 0.3 + lean * 0.5 + tuck * 0.35;
    const sh = { x: hip.x + Math.sin(a) * 19, y: hip.y - Math.cos(a) * 19 };
    const head = { x: sh.x + Math.sin(a * 0.6 + 0.2) * 10, y: sh.y - Math.cos(a * 0.6 + 0.2) * 10 };
    const knee = ik(hip, ankle, 15, 15, -1);
    const elbow = ik(sh, hand, 11, 11, 1);
    const toe = { x: ankle.x + 8, y: ankle.y + 2 };
    return { hip, sh, head, knee, ankle, toe, elbow, hand, a };
  }
  // The rag doll's joints, and the bones between them (with their lengths taken from the pose when it starts).
  const DOLL = ['head', 'sh', 'hip', 'knee', 'ankle', 'elbow', 'hand'];
  const BONES = [['head', 'sh'], ['sh', 'hip'], ['hip', 'knee'], ['knee', 'ankle'], ['sh', 'elbow'], ['elbow', 'hand'], ['head', 'hip']];

  /* ---------- The game ---------- */
  const game = {
    W, H, color: 'var(--gold)', title: 'Flip Rider', label: 'Points',
    intro: 'Ride the bike to the finish. Lean to land on both wheels, flip for time bonuses, collect coins and upgrade your bike.',
    hint: TOUCH
      ? 'Left: lean back / forward. Right: brake / gas, round button: ability.'
      : '<kbd>↑</kbd> gas <kbd>↓</kbd> brake <kbd>←</kbd> <kbd>→</kbd> lean, <kbd>Space</kbd> ability, <kbd>R</kbd> restart',
    keys: new Set(), fingers: new Map(), touchy: TOUCH,
    sel: 0, phase: 'menu', menuT: 0,

    reset() {
      this.save = loadSave();
      this.keys.clear(); this.fingers.clear();
      // Back from a finished level: straight to the level map. Otherwise the main menu.
      this.phase = this.next != null ? 'menu' : LOADER.done ? 'title' : 'loading';
      this.loadI = 0; this.loadT = 0;
      if (this.next != null) { this.sel = this.next; this.next = null; }
      this.gSel = this.gSel || 0; this.upSel = this.upSel ?? -1; this.toast = null; this.ban = null;
      this.sel = clamp(this.sel, 0, this.unlocked() - 1);
      this.bikeSel = this.bikeIdx();
      this.L = null;
      setScore(totalOf(this.save));
    },
    stop() { engine.stop(); patterns.clear(); }, // The shell gives the cached drawings back; the patterns made from them go too.
    unlocked() {
      let n = 1;
      for (let i = 0; i < LEVELS.length; i++) if (this.save.lv[i]) n = i + 2;
      return Math.min(n, LEVELS.length);
    },
    bikeOpen(i) { return i === 0 || this.save.own.includes(i); },
    bikeIdx() { const b = this.save.bike | 0; return b >= 0 && b < BIKES.length && this.bikeOpen(b) ? b : 0; },
    pickBike(d) {
      this.bikeSel = (this.bikeSel + d + BIKES.length) % BIKES.length;
      this.save = loadSave(); // Read again: the game may be open in another tab too.
      if (this.bikeOpen(this.bikeSel)) { this.save.bike = this.bikeSel; writeSave(this.save); audio.chime([660, 880], 0.03); }
      else sfx.hit();
    },
    toMenu() { this.sel = this.levelIdx; this.phase = 'menu'; this.bikeSel = this.bikeIdx(); engine.quiet(); },
    say(text, color = '#ffd56b') { this.toast = { text, color, t: 0 }; },
    // A big ribbon across the screen that slides in and out, like the level name.
    banner(text, o = {}) { this.ban = { text, sub: o.sub || '', color: o.color || '#ffd56b', size: o.size || 18, y: o.y ?? H * 0.32, hold: (o.hold ?? 900) / 1000, t: 0 }; },
    /* ----- The garage: buy bikes and upgrades ----- */
    openGarage() { this.phase = 'garage'; this.gSel = this.bikeIdx(); this.upSel = -1; engine.quiet(); },
    garageAct() {
      const bi = this.gSel, sv = this.save = loadSave(); // Read again: the game may be open in another tab too.
      if (this.upSel < 0) {
        if (this.bikeOpen(bi)) { sv.bike = bi; writeSave(sv); audio.chime([660, 880], 0.03); this.say(BIKES[bi].name + ' SELECTED', '#b8e65c'); return; }
        const price = BIKES[bi].price;
        if (sv.coins < price) { audio.nope(); this.say('NEED ' + (price - sv.coins) + ' MORE COINS', '#ff6b6b'); return; }
        sv.coins -= price; sv.own.push(bi); sv.bike = bi; writeSave(sv);
        audio.cash(); this.say(BIKES[bi].name + ' IS YOURS!', '#b8e65c'); Arcade.stat('riderbike');
        return;
      }
      if (!this.bikeOpen(bi)) { audio.nope(); this.say('BUY THE BIKE FIRST', '#ff6b6b'); return; }
      const up = upOf(sv, bi).slice(), j = this.upSel, lvl = up[j];
      if (lvl >= UP_COST.length) { audio.nope(); this.say('FULLY UPGRADED', '#a39abb'); return; }
      const cost = UP_COST[lvl];
      if (sv.coins < cost) { audio.nope(); this.say('NEED ' + (cost - sv.coins) + ' MORE COINS', '#ff6b6b'); return; }
      sv.coins -= cost; up[j] = lvl + 1; sv.up[bi] = up; writeSave(sv);
      audio.cash(); this.say(UPGRADES[j].name + ' LEVEL ' + (lvl + 1), '#b8e65c');
    },

    /* ----- Starting, crashing and finishing ----- */
    startLevel(i) {
      this.levelIdx = i;
      this.L = compile(LEVELS[i], i);
      const bi = this.bikeIdx();
      this.bk = tuned(bi, upOf(this.save, bi)); this.bikeNo = bi;
      this.mu = 1.15 * this.L.grip * this.bk.grip;
      this.g = G * this.L.gravity;
      this.ab = { kind: this.bk.ab, cd: 0, act: 0, was: false, uses: 0 };
      this.runCoins = 0; this.gemNow = false; this.perfects = 0;
      this.phase = 'ride';
      this.time = 0; this.going = false; this.bonus = 0; this.flips = 0; this.t = 0;
      this.cp = -1; this.parts = []; this.pending = null; this.doneT = 0; this.stuck = 0;
      this.ts = 1; this.flash = null; this.boostT = 0; this.trick = null; this.crashes = 0;
      this.rec = []; this.ghost = loadGhost(i); this.ghostX = null;
      if (this.ghost) { let m = -1e9; this.ghostX = []; for (let k = 4; k < this.ghost.d.length; k += 6) { m = Math.max(m, this.ghost.d[k]); this.ghostX.push(m); } }
      this.spawn(this.L.start.x, this.L.start.y);
      this.cam = { x: this.bike.B.x + 140, y: this.bike.B.y - 40, z: 1 };
      this.weather = makeWeather(this.L.theme.weather);
      this.banner(LEVELS[i].name.toUpperCase(), { sub: 'LEVEL ' + (i + 1), color: '#ffd56b', hold: 700 });
    },
    // Puts a fresh bike on the ground at x (the ground there is flat, at height y).
    spawn(x, y) {
      this.progX = -1e9; this.noProg = 0;
      const L = this.L;
      for (const lp of L.loops) lp.state = 0;
      for (const t of L.tnts) t.gone = false;
      for (const p of L.planks) { p.state = 0; p.t = 0; p.dy = 0; p.vy = 0; }
      for (const bd of L.bodies) { Object.assign(bd, { ox: 0, oy: 0, vx: 0, vy: 0, w: 0, a: bd.kind === 'seesaw' ? -bd.tilt : 0, state: 0, t: 0, gone: false, tq: 0 }); placeBody(bd); }
      for (const sm of L.smash) sm.broken = false;
      if (this.ab) this.ab.act = 0;
      const cy = y - WR - 0.5;
      const wheel = (wx) => ({ x: wx, y: cy, vx: 0, vy: 0, m: 1, s: 0, spin: 0, contact: true, nx: 0, ny: -1 });
      const R = wheel(x - BASE / 2), F = wheel(x + BASE / 2);
      const B = { x: R.x + 24, y: cy - 30, vx: 0, vy: 0, m: 1.6 };
      this.bike = { R, F, B, lRB: Math.hypot(24, 30), lFB: Math.hypot(BASE - 24, 30), air: 0, acc: 0, ang: 0, w: 0, lean: 0, tuck: 0, doll: null, airVy: 0 };
      this.crashed = 0;
      this.pending = null;
    },
    crash(why) {
      if (this.crashed || this.phase !== 'ride') return;
      const k = this.bike, { B } = k;
      this.crashed = 1.6; this.crashes++;
      this.pending = null;
      // The rider becomes a rag doll, starting from where their body is now.
      const P = this.riderWorld();
      const spin = (fx() - 0.5) * 6;
      k.doll = {};
      for (const j of DOLL) {
        const p = P[j];
        k.doll[j] = { x: p.x, y: p.y, vx: B.vx * 0.85 - (p.y - B.y) * spin, vy: B.vy * 0.85 - 160 + (p.x - B.x) * spin, m: 1 };
      }
      k.dollLen = BONES.map(([a, b]) => Math.hypot(P[a].x - P[b].x, P[a].y - P[b].y));
      const hx = P.head.x, hy = P.head.y;
      for (let i = 0; i < 12; i++) this.spark(hx, hy, (fx() - 0.5) * 500, -fx() * 350, '#ffe58a');
      for (let i = 0; i < 8; i++) this.puff(hx + (fx() - 0.5) * 20, hy + (fx() - 0.5) * 20, (fx() - 0.5) * 80, -fx() * 60, this.L.theme.dust, 8 + fx() * 8, 0.7);
      if (why !== 'boom') audio.crash();
      this.ts = 0.35;
      this.flash = { a: 0.35, c: '255,60,60' };
      shake(why === 'boom' ? 12 : 6, 360);
    },
    // The rider's joints in the world, from the bike's pose right now.
    riderWorld() {
      const k = this.bike, { R, B } = k, f = this.frame();
      const bl = { x: (B.x - R.x) * f.ux + (B.y - R.y) * f.uy, y: (B.x - R.x) * -f.upx + (B.y - R.y) * -f.upy };
      const P = pose(bl, k.lean, bl.y + 30, k.tuck), out = {};
      for (const j in P) if (P[j].x !== undefined) out[j] = { x: R.x + f.ux * P[j].x - f.upx * P[j].y, y: R.y + f.uy * P[j].x - f.upy * P[j].y };
      return out;
    },
    respawn() {
      const L = this.L, c = this.cp >= 0 ? L.cps[this.cp] : L.start;
      this.spawn(c.x, c.y);
      this.cam.x = this.bike.B.x + 120; this.cam.y = this.bike.B.y - 40;
      for (let i = 0; i < 10; i++) this.puff(c.x + (fx() - 0.5) * 60, c.y - 6, (fx() - 0.5) * 60, -fx() * 40, '#ffffff', 10, 0.6);
    },
    // Leaving while the fireworks over the finish line still go: the level is finished, so it counts.
    finishNow() { if (this.phase === 'done') { this.firework = null; this.finishLevel(); } },
    finishLevel() {
      const i = this.levelIdx, def = LEVELS[i];
      this.save = loadSave(); // Read again: the game may be open in another tab too.
      const T = Math.max(this.time - this.bonus, def.par[0] * 0.5);
      const st = T <= def.par[0] ? 3 : T <= def.par[1] ? 2 : 1;
      const pts = Math.round(1000 * def.par[0] / T);
      const prev = this.save.lv[i];
      const better = !prev || pts > prev.pts;
      // Coins: the ones picked up, plus a reward for finishing, for flips, for each new medal and each new challenge.
      const L = this.L, oldSt = prev ? prev.st : 0, oldCh = prev ? prev.ch || 0 : 0;
      let ch = oldCh;
      if (this.crashes === 0) ch |= 1;
      if (L.coins.some((c) => !c.sec) && L.coins.every((c) => c.got || c.sec)) ch |= 2; // Every coin on the main track.
      if (this.gemNow) ch |= 4;
      const medalBonus = [0, 20, 30, 50].slice(oldSt + 1, st + 1).reduce((a, v) => a + v, 0);
      const chBonus = [1, 2, 4].filter((b) => ch & b && !(oldCh & b)).length * 25 + (ch & 4 && !(oldCh & 4) ? 75 : 0);
      const earned = this.runCoins + 10 + this.flips * 3 + medalBonus + chBonus;
      this.save.coins += earned;
      this.save.lv[i] = { t: better ? T : Math.min(prev.t, T), pts: better ? pts : prev.pts, st: Math.max(st, oldSt), ch };
      writeSave(this.save);
      if (ch & 4 && !(oldCh & 4)) Arcade.stat('ridersecret');
      if (better && this.rec.length >= 12) saveGhost(i, { t: Math.round(this.time * 100) / 100, b: this.bikeIdx(), d: this.rec });
      const total = totalOf(this.save);
      setScore(total);
      if (LEVELS.every((_, j) => this.save.lv[j])) Arcade.stat('riderdone'); // Every time: the other levels can come from the player's other device.
      if (LEVELS.every((_, j) => this.save.lv[j] && this.save.lv[j].st === 3)) Arcade.stat('ridergold');
      this.next = Math.min(i + 1, LEVELS.length - 1);
      const medal = ['', 'Bronze', 'Silver', 'Gold'][st] + ' medal' + (st > oldSt && prev ? ' (new)' : '') + '.';
      const flipTxt = this.flips ? ' ' + this.flips + ' flip' + (this.flips > 1 ? 's' : '') + ' took ' + this.bonus.toFixed(1) + ' s off.' : '';
      const chNames = [[1, 'no crash'], [2, 'every coin'], [4, 'secret gem']].filter(([b]) => ch & b && !(oldCh & b)).map(([, n]) => n);
      const msg = medal + ' Time ' + fmtT(T) + '.' + flipTxt + ' ' + pts.toLocaleString('en') + ' points' + (better && prev ? ' (new best)' : '') + '. Total: ' + total.toLocaleString('en') + '.'
        + ' +' + earned + ' coins (you have ' + this.save.coins.toLocaleString('en') + ').' + (chNames.length ? ' Challenge done: ' + chNames.join(', ') + '!' : '');
      engine.quiet();
      over(total, msg, 'Level ' + (i + 1) + ' clear!');
    },

    /* ----- Input ----- */
    key(e, down) {
      if (down) this.keys.add(e.code); else this.keys.delete(e.code);
      if (!down || e.repeat || this.phase === 'loading') return;
      if (this.phase === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') { audio.click(); this.phase = 'menu'; }
        else if (e.code === 'KeyG') { audio.click(); this.openGarage(); }
        return;
      }
      if (this.phase === 'garage') {
        const c = e.code;
        if (c === 'ArrowRight' || c === 'KeyD') { this.gSel = (this.gSel + 1) % BIKES.length; audio.click(); }
        else if (c === 'ArrowLeft' || c === 'KeyA') { this.gSel = (this.gSel + BIKES.length - 1) % BIKES.length; audio.click(); }
        else if (c === 'ArrowDown' || c === 'KeyS') { this.upSel = Math.min(UPGRADES.length - 1, this.upSel + 1); audio.click(); }
        else if (c === 'ArrowUp' || c === 'KeyW') { this.upSel = Math.max(-1, this.upSel - 1); audio.click(); }
        else if (c === 'Enter' || c === 'Space') this.garageAct();
        else if (c === 'Escape' || c === 'KeyG' || c === 'Backspace' || c === 'KeyM') { audio.click(); this.phase = 'menu'; }
        return;
      }
      if (this.phase === 'menu') {
        if (e.code === 'KeyG') { audio.click(); this.openGarage(); return; }
        if (e.code === 'Escape' || e.code === 'Backspace') { audio.click(); this.phase = 'title'; return; }
        const n = this.unlocked();
        if (e.code === 'ArrowRight' || e.code === 'KeyD') this.sel = (this.sel + 1) % n;
        else if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.sel = (this.sel + n - 1) % n;
        else if (e.code === 'ArrowDown' || e.code === 'KeyS') this.sel = Math.min(n - 1, this.sel + 5);
        else if (e.code === 'ArrowUp' || e.code === 'KeyW') this.sel = Math.max(0, this.sel - 5);
        else if (e.code === 'KeyB' || e.code === 'BracketRight') this.pickBike(1);
        else if (e.code === 'BracketLeft') this.pickBike(-1);
        else if (e.code === 'Enter' || e.code === 'Space') { this.keys.clear(); this.startLevel(this.sel); }
        return;
      }
      if (this.phase === 'ride') {
        if (e.code === 'KeyR') this.startLevel(this.levelIdx);
        else if (e.code === 'KeyM') this.toMenu();
      }
    },
    touch(kind, id, p) {
      if (kind === 'up') { this.fingers.delete(id); return; }
      if (this.phase === 'loading') return;
      if (kind === 'down') {
        const inR = (r) => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h;
        if (this.phase === 'title') {
          for (const b of titleButtons()) if (inR(b)) { audio.click(); if (b.act === 'play') this.phase = 'menu'; else this.openGarage(); return; }
          return;
        }
        if (this.phase === 'garage') {
          for (const b of garageButtons(this)) if (inR(b)) {
            if (b.act === 'back') { audio.click(); this.phase = 'menu'; }
            else if (b.act === 'prev') { this.gSel = (this.gSel + BIKES.length - 1) % BIKES.length; this.upSel = -1; audio.click(); }
            else if (b.act === 'next') { this.gSel = (this.gSel + 1) % BIKES.length; this.upSel = -1; audio.click(); }
            else if (b.act === 'bike') { this.upSel = -1; this.garageAct(); }
            else if (b.act === 'up') { this.upSel = b.j; this.garageAct(); }
            return;
          }
          return;
        }
        if (this.phase === 'menu') {
          const n = this.unlocked();
          for (let i = 0; i < LEVELS.length; i++) {
            const r = tileRect(i);
            if (inR(r)) {
              if (i >= n) { audio.nope(); return; }
              // First tap picks a level, a second tap on it rides.
              if (this.sel === i || !this.touchy) { this.startLevel(i); } else { this.sel = i; audio.click(); }
              return;
            }
          }
          for (const b of mapButtons()) if (inR(b)) {
            audio.click();
            if (b.act === 'back') this.phase = 'title'; else if (b.act === 'garage') this.openGarage(); else if (b.act === 'ride') this.startLevel(this.sel);
            return;
          }
          return;
        }
        if (this.phase === 'ride') {
          if (Math.hypot(p.x - (W - 34), p.y - 32) < 26) { this.startLevel(this.levelIdx); return; }
          if (Math.hypot(p.x - (W - 88), p.y - 32) < 26) { this.toMenu(); return; }
        }
      }
      this.fingers.set(id, p);
    },
    buttons() {
      const y = H - 56;
      return [
        { act: 'back', x: 62, y, r: 44 }, { act: 'fwd', x: 168, y, r: 44 },
        { act: 'brake', x: W - 168, y, r: 44 }, { act: 'gas', x: W - 62, y, r: 44 },
        { act: 'ability', x: W - 62, y: H - 160, r: 32 },
      ];
    },
    readInput() {
      if (this.bot) { const b = this.bot(this); this.inp = { gas: b.gas, brake: b.brake, back: b.lean < 0, fwd: b.lean > 0, ability: !!b.ability }; return b; }
      const k = this.keys;
      const i = {
        gas: k.has('ArrowUp') || k.has('KeyW'), brake: k.has('ArrowDown') || k.has('KeyS'),
        back: k.has('ArrowLeft') || k.has('KeyA'), fwd: k.has('ArrowRight') || k.has('KeyD'),
        ability: k.has('Space') || k.has('ShiftLeft') || k.has('ShiftRight'),
      };
      if (this.fingers.size) {
        const btns = this.buttons();
        for (const f of this.fingers.values()) {
          let best = null, bd = 1e9;
          for (const b of btns) { const d = Math.hypot(f.x - b.x, f.y - b.y); if (d < b.r * 1.5 && d < bd) { bd = d; best = b; } }
          if (best) i[best.act] = true;
        }
      }
      this.inp = i;
      return { gas: i.gas, brake: i.brake, lean: (i.fwd ? 1 : 0) - (i.back ? 1 : 0), ability: i.ability };
    },

    /* ----- Effects ----- */
    // k: puff (dust and smoke, grows and fades), bit (dirt, debris, confetti), spark (bright streak), fire, ring.
    fxp(o) { this.parts.push(o); if (this.parts.length > 420) this.parts.splice(0, this.parts.length - 420); },
    puff(x, y, vx, vy, c, size, life, grow = 2.2) { this.fxp({ k: 'puff', x, y, vx, vy, c, size, life, max: life, grow, g: -0.05 }); },
    bit(x, y, vx, vy, c, size, life, g = 1) { this.fxp({ k: 'bit', x, y, vx, vy, c, size, life, max: life, g, rot: fx() * TAU, vr: (fx() - 0.5) * 20 }); },
    spark(x, y, vx, vy, c) { this.fxp({ k: 'spark', x, y, vx, vy, c, size: 2, life: 0.35 + fx() * 0.3, max: 0.65, g: 0.8 }); },
    fire(x, y, vx, vy, size, life) { this.fxp({ k: 'fire', x, y, vx, vy, size, life, max: life, g: -0.25, grow: 1.8 }); },
    ring(x, y, size, c, life = 0.45) { this.fxp({ k: 'ring', x, y, vx: 0, vy: 0, size, c, life, max: life, g: 0 }); },
    showTrick(text, sub, color = '#ffd56b') { this.trick = { text, sub, color, t: 0 }; },

    /* ----- Physics ----- */
    frame() {
      const { R, F } = this.bike;
      const dx = F.x - R.x, dy = F.y - R.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
      return { ux, uy, upx: uy, upy: -ux };
    },
    // The height of the ground under x (the first surface below y), or null over a pit.
    groundY(x, y) {
      let best = null;
      for (const s of near(this.L, x, x)) {
        if (s.ny > -0.3 || !active(s)) continue;
        const x0 = Math.min(s.ax, s.bx), x1 = Math.max(s.ax, s.bx);
        if (x < x0 || x > x1) continue;
        const gy = s.ay + s.dy * (x - s.ax) / s.dx + (s.plank ? s.plank.dy : 0);
        if (gy < y - 5) continue;
        if (best === null || gy < best) best = gy;
      }
      return best;
    },
    // The slope of the ground under x (0 over a pit), for the Quick Recovery ability.
    groundSlope(x, y) {
      let best = null, a = 0;
      for (const s of near(this.L, x, x)) {
        if (s.ny > -0.3 || !active(s) || s.loop) continue;
        const x0 = Math.min(s.ax, s.bx), x1 = Math.max(s.ax, s.bx);
        if (x < x0 || x > x1) continue;
        const gy = s.ay + s.dy * (x - s.ax) / s.dx;
        if (gy < y - 5) continue;
        if (best === null || gy < best) { best = gy; a = Math.atan2(s.dy, s.dx); }
      }
      return clamp(a, -0.7, 0.7);
    },
    update(rdt) {
      if (this.toast) { this.toast.t += rdt; if (this.toast.t > 1.8) this.toast = null; }
      if (this.ban) { this.ban.t += rdt; if (this.ban.t > this.ban.hold + 0.8) this.ban = null; }
      if (this.phase === 'loading') {
        this.menuT += rdt; this.loadT += rdt;
        if (this.loadI < LOADER.steps.length) { try { LOADER.steps[this.loadI](); } catch (e) { /* a picture that fails is painted later */ } this.loadI++; }
        else if (this.loadT > 1.1 && (fontReady || this.loadT > 4)) { LOADER.done = true; this.phase = 'title'; this.menuT = 0; }
        return;
      }
      if (this.phase === 'menu' || this.phase === 'title' || this.phase === 'garage') { this.menuT += rdt; return; }
      // Slow motion after a crash, at the finish line and while the Focus ability is on.
      const ab = this.ab, focus = ab.kind === 'focus' && ab.act > 0 && !this.crashed;
      this.ts += ((focus ? 0.45 : 1) - this.ts) * Math.min(1, rdt * (this.phase === 'done' ? 1.2 : focus ? 8 : 3));
      const dt = rdt * this.ts;
      const inp = this.readInput();
      // The clock starts on the first press of anything, the ability too (a nitro boost used to ride with the clock
      // stopped at 0), and in any case as soon as the bike moves.
      if (this.phase === 'ride' && !this.going && (inp.gas || inp.brake || inp.lean || inp.ability || (this.bike && Math.hypot(this.bike.B.vx, this.bike.B.vy) > 60))) this.going = true;
      // The special ability: on the press, if it has charged up.
      if (inp.ability && !ab.was && this.phase === 'ride' && !this.crashed) this.useAbility();
      ab.was = !!inp.ability;
      if (ab.cd > 0) ab.cd = Math.max(0, ab.cd - (focus ? rdt : dt));
      if (ab.act > 0) ab.act = Math.max(0, ab.act - (focus ? rdt : dt));
      const h = dt / SUB;
      this.st = this.t;
      for (let s = 0; s < SUB; s++) this.step(h, this.crashed || this.phase === 'done' ? { gas: false, brake: this.phase === 'done' && this.bike.R.s > 30, lean: 0 } : inp);
      this.t += dt;
      if (this.phase === 'ride' && this.going && !this.crashed) {
        this.time += dt;
        // The ghost recording.
        const { R: r, F: f, B: b } = this.bike;
        while (this.rec.length / 6 <= this.time * GHOST_FPS) this.rec.push(Math.round(r.x), Math.round(r.y), Math.round(f.x), Math.round(f.y), Math.round(b.x), Math.round(b.y));
      }
      const k = this.bike, { B, R, F } = k, L = this.L, th = L.theme;
      // Coins and the secret gem.
      if (!this.crashed && this.phase === 'ride') {
        const cx = B.x, cy = B.y - 8;
        for (const c of L.coins) {
          if (c.got || Math.abs(c.x - cx) > 60) continue;
          if ((c.x - cx) ** 2 + (c.y - cy) ** 2 < 34 * 34 || (c.x - R.x) ** 2 + (c.y - R.y) ** 2 < 24 * 24 || (c.x - F.x) ** 2 + (c.y - F.y) ** 2 < 24 * 24) {
            c.got = true; this.runCoins++; audio.coin();
            for (let i = 0; i < 6; i++) this.spark(c.x, c.y, (fx() - 0.5) * 200, -fx() * 200, '#ffe58a');
            this.fxp({ k: 'txt', x: c.x, y: c.y - 6, vx: 0, vy: -60, text: '+1', c: '#ffd56b', size: 7, life: 0.6, max: 0.6, g: 0 });
          }
        }
        for (const gm of L.gems) {
          if (gm.got || Math.hypot(gm.x - cx, gm.y - cy) > 42) continue;
          gm.got = true; this.gemNow = true;
          this.showTrick('SECRET GEM!', 'YOU FOUND THE HIDDEN ROUTE', '#5ce1e6');
          this.ring(gm.x, gm.y, 90, '92,225,230', 0.6);
          for (let i = 0; i < 30; i++) this.bit(gm.x, gm.y, (fx() - 0.5) * 420, -fx() * 380, ['#5ce1e6', '#ffffff', '#a78bfa'][i % 3], 3, 0.9, 0.6);
          audio.chime([1047, 1319, 1568, 2093], 0.04);
        }
      }
      // Landing: dust, a thud, and the flip bonus a moment later (in case the landing turns into a crash).
      if (k.landed) {
        const p = clamp(k.landed / 900, 0.15, 1);
        k.landed = 0;
        for (const w of [R, F]) for (let i = 0; i < 3 + p * 8; i++) this.puff(w.x + (fx() - 0.5) * 20, w.y + WR - 4, (fx() - 0.5) * 220 * p, -fx() * 80 * p, th.dust, 6 + fx() * 8 * p, 0.5 + p * 0.4);
        for (let i = 0; i < p * 10; i++) this.bit(R.x, R.y + WR, (fx() - 0.5) * 260, -fx() * 220, th.speck, 2 + fx() * 3, 0.7);
        audio.thud(p);
        if (p > 0.55) shake(3 + p * 4, 200);
      }
      if (this.pending && !this.crashed) {
        this.pending.t -= dt;
        if (this.pending.t <= 0) {
          const p = this.pending, b = flipBonus(p.n);
          this.bonus += b; this.flips += p.n; this.pending = null;
          const name = (p.n === 2 ? 'DOUBLE ' : p.n === 3 ? 'TRIPLE ' : p.n > 3 ? p.n + 'X ' : '') + p.kind;
          this.showTrick(name, '-' + b.toFixed(1) + ' SECONDS' + (p.perfect ? ' · PERFECT' : ''), p.n > 1 ? '#ff9ad0' : '#ffd56b');
          this.ring(B.x, B.y - 10, 60 + p.n * 20, '255,213,107');
          for (let i = 0; i < 16 * p.n; i++) this.bit(B.x, B.y - 20, (fx() - 0.5) * 420, -fx() * 380, ['#ffd56b', '#5ce1e6', '#ff6b9a', '#b8e65c'][i % 4], 3, 0.9, 0.6);
          if (p.n >= 2) Arcade.stat('riderflip2');
          audio.chime(p.n > 1 ? [784, 988, 1175, 1568] : [784, 1175]);
        }
      }
      if (this.trick) { this.trick.t += rdt; if (this.trick.t > 1.4) this.trick = null; }
      // Crashed: the rag doll tumbles, then back to the last checkpoint.
      if (this.crashed) {
        this.crashed -= rdt;
        if (k.doll) this.stepDoll(dt);
        if (this.crashed <= 0) { this.respawn(); return; }
      }
      // Checkpoints and the finish.
      if (this.phase === 'ride' && !this.crashed) {
        for (let i = this.cp + 1; i < L.cps.length; i++) {
          if (B.x >= L.cps[i].x) {
            this.cp = i;
            const c = L.cps[i];
            this.banner('CHECKPOINT', { color: '#b8e65c', size: 14, hold: 500, y: 110 });
            this.ring(c.x, c.y - 50, 70, '184,230,92');
            for (let j = 0; j < 18; j++) this.bit(c.x + 10, c.y - 60, (fx() - 0.5) * 300, -fx() * 300, j % 2 ? '#b8e65c' : '#ffffff', 3, 0.8, 0.5);
            audio.chime([988, 1319]);
          }
        }
        if (B.x >= L.finish.x) {
          this.phase = 'done'; this.doneT = 1.6; this.ts = 0.3;
          const f = L.finish;
          for (let i = 0; i < 90; i++) this.fxp({ k: 'conf', x: f.x + (i % 2 ? -60 : 60), y: f.y - 150, vx: (i % 2 ? -1 : 1) * (80 + fx() * 260), vy: -200 - fx() * 380, c: ['#ffd56b', '#5ce1e6', '#ff6b9a', '#b8e65c', '#ffffff'][i % 5], size: 5, life: 2.4, max: 2.4, g: 0.35, rot: fx() * TAU, vr: (fx() - 0.5) * 14 });
          for (let n = 0; n < 3; n++) this.firework = (this.firework || []).concat([{ x: f.x + (n - 1) * 160, y: f.y - 260 - n * 30, t: -n * 0.35, c: ['255,107,154', '92,225,230', '255,213,107'][n] }]);
          this.starsBefore = starsOf(this.save);
          sfx.win();
        }
        this.stuck = inp.gas && Math.hypot(B.vx, B.vy) < 12 ? this.stuck + dt : 0;
        if (this.stuck > 3) { this.stuck = 0; this.crash('stuck'); }
        // Also stuck: holding gas for 4 seconds without getting anywhere (say, hooked on a moving platform). Riding back
        // for a coin is getting somewhere too, so far enough back counts. (The widest platform moves 140 px.)
        const from = this.progX ?? -1e9;
        if (!(B.x < from + 40 && B.x > from - 160)) { this.progX = B.x; this.noProg = 0; } else if (inp.gas) this.noProg += dt;
        if (this.noProg > 4) { this.noProg = 0; this.progX = -1e9; this.crash('stuck'); return; }
        if (B.y > L.deathY || L.pits.some((p) => B.x > p.x1 && B.x < p.x2 && B.y > p.y)) this.crash('fall');
      }
      if (this.phase === 'done') {
        this.doneT -= rdt;
        if (this.doneT <= 0) { this.firework = null; this.finishLevel(); return; }
      }
      if (this.firework) for (const fw of this.firework) {
        const was = fw.t; fw.t += rdt;
        if (was < 0 && fw.t >= 0) { for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, v = 220 + fx() * 60; this.spark(fw.x, fw.y, Math.cos(a) * v, Math.sin(a) * v, 'rgb(' + fw.c + ')'); } this.ring(fw.x, fw.y, 90, fw.c, 0.6); audio.burst(0.4, 0.06, 1500, 300); }
      }
      // Crushers slam with a puff of dust.
      for (const c of L.crushers) {
        const p = crusherPhase(c, this.t), was = c.lastP ?? p; c.lastP = p;
        if (was < 0.48 && p >= 0.48 && Math.abs(c.x - this.cam.x) < W) {
          for (let i = 0; i < 10; i++) this.puff(c.x + fx() * c.w, c.ground - 6, (fx() - 0.5) * 240, -fx() * 40, th.dust, 8 + fx() * 6, 0.6);
          if (Math.abs(c.x - B.x) < 400) { shake(3, 150); audio.thud(0.6); }
        }
      }
      // Sound.
      const sp = Math.hypot(B.vx, B.vy), onGround = R.contact || F.contact;
      const load = this.crashed || this.phase !== 'ride' ? 0 : inp.gas ? 1 : 0;
      engine.set(Math.min(1.3, Math.abs(R.s) / this.bk.top), load, onGround && !this.crashed ? Math.min(1, sp / 700) : 0, onGround ? 0 : Math.min(1, sp / 900));
      // Particles.
      for (const p of this.parts) {
        p.vy += (p.g ?? 1) * 600 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
        if (p.k === 'puff' || p.k === 'fire') { p.vx *= 1 - 2 * dt; p.vy *= 1 - 2 * dt; }
        if (p.k === 'conf') { p.vx *= 1 - 1.5 * dt; p.vy = Math.min(p.vy, 120); }
        if (p.rot !== undefined) p.rot += p.vr * dt;
      }
      this.parts = this.parts.filter((p) => p.life > 0);
      // Dust, dirt and exhaust while riding.
      if (!this.crashed && this.phase !== 'menu') {
        const f = this.frame();
        for (const w of [R, F]) {
          if (!w.contact) continue;
          const roll = w.vx * -w.ny + w.vy * w.nx, slip = w.s - roll;
          if (Math.abs(roll) > 160 && fx() < dt * (w === R ? 26 : 12)) this.puff(w.x - Math.sign(roll) * 10, w.y + WR - 3, -roll * 0.15, -20 - fx() * 30, th.dust, 4 + fx() * 4, 0.55);
          if (w === R && Math.abs(slip) > 90 && fx() < dt * 50) this.bit(w.x - w.nx * WR, w.y - w.ny * WR, -Math.sign(slip) * (60 + fx() * 120), -60 - fx() * 120, th.speck, 2 + fx() * 2, 0.6);
        }
        const ex = R.x - f.ux * 6 + f.upx * 22, ey = R.y - f.uy * 6 + f.upy * 22;
        if (inp.gas && fx() < dt * 22) this.puff(ex, ey, -f.ux * 70 + (fx() - 0.5) * 20, -f.uy * 70 - 20, 'rgba(200,200,212,0.5)', 3, 0.5, 3);
        if (this.boostT > 0) { this.boostT -= dt; if (fx() < dt * 60) this.fire(ex, ey, -f.ux * 160, -f.uy * 160, 6, 0.3); }
      }
      if (this.flash) { this.flash.a -= rdt * 1.6; if (this.flash.a <= 0) this.flash = null; }
      tickWeather(this.weather, rdt, this.cam);
      // Camera: ahead of the bike, zooming out when it is fast or high in the air.
      const cam = this.cam;
      const gy = this.groundY(B.x, B.y), hAir = gy === null ? 260 : gy - B.y;
      const zT = clamp(1.1 - Math.max(0, sp - 380) / 2600 - Math.max(0, hAir - 110) / 1300, 0.82, 1.1);
      cam.z += (zT - cam.z) * Math.min(1, rdt * 1.6);
      const tx = B.x + W * 0.16 / cam.z + clamp(B.vx * 0.22, -80, 150), ty = B.y - H * 0.06 / cam.z + clamp(B.vy * 0.1, -50, 70);
      cam.x += (tx - cam.x) * Math.min(1, rdt * 4.5);
      cam.y += (ty - cam.y) * Math.min(1, rdt * 3.5);
      cam.y = Math.min(cam.y, L.maxY + 170 - H / 2 / cam.z);
    },
    useAbility() {
      const ab = this.ab, k = this.bike, { R, F, B } = k, ms = [R, F, B];
      if (ab.cd > 0) { if (!ab.warned || this.t - ab.warned > 0.6) { audio.nope(); ab.warned = this.t; } return; }
      const onGround = R.contact || F.contact;
      if (ab.kind === 'hop' && !onGround) { audio.nope(); return; }
      const A = ABILITIES[ab.kind];
      ab.cd = A.cd; ab.act = A.act; ab.uses++;
      audio.power(ab.kind);
      const f = this.frame();
      if (ab.kind === 'hop') {
        for (const m of ms) m.vy -= 470 * Math.sqrt(this.g / G);
        for (let i = 0; i < 10; i++) this.puff(B.x + (fx() - 0.5) * 50, B.y + 30, (fx() - 0.5) * 160, -fx() * 40, this.L.theme.dust, 8, 0.5);
      } else if (ab.kind === 'nitro') {
        this.boostT = Math.max(this.boostT, A.act);
        this.ring(B.x - f.ux * 30, B.y - f.uy * 30, 50, '255,150,60', 0.35);
      } else if (ab.kind === 'recover') {
        this.ring(B.x, B.y - 10, 60, '92,225,230', 0.4);
      } else if (ab.kind === 'grip') {
        this.ring(B.x, B.y + 10, 70, '184,230,92', 0.4);
      } else if (ab.kind === 'focus') {
        this.flash = { a: 0.25, c: '167,139,250' };
      }
      this.showTrick(A.short + '!', '', '#5ce1e6');
    },
    stepDoll(dt) {
      const k = this.bike, d = k.doll, pts = DOLL.map((j) => d[j]);
      for (const p of pts) { p.vy += this.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
      for (let it = 0; it < 4; it++) BONES.forEach(([a, b], i) => keep(d[a], d[b], k.dollLen[i], k.dollLen[i]));
      for (const j of DOLL) this.circleHit(d[j], j === 'head' ? 9 : 5, 0.25, 0.25);
    },

    step(dt, inp) {
      const L = this.L, k = this.bike, { R, F, B } = k, ms = [R, F, B], bk = this.bk;
      this.st += dt;
      this.moveBodies(dt);
      const gA = k.floaty && !this.crashed ? AIR_G : 1; // Floatier only on a jump off a kicker.
      for (const m of ms) m.vy += this.g * gA * dt;
      spring(R, B, k.lRB, dt, bk.sus); spring(F, B, k.lFB, dt, bk.sus);
      // Whole-bike spin: worked out around the centre of mass.
      let M = 0, cx = 0, cy = 0;
      for (const m of ms) { M += m.m; cx += m.m * m.x; cy += m.m * m.y; }
      cx /= M; cy /= M;
      let I = 0, Lm = 0;
      for (const m of ms) { const rx = m.x - cx, ry = m.y - cy; I += m.m * (rx * rx + ry * ry); Lm += m.m * (rx * m.vy - ry * m.vx); }
      const w = Lm / I; k.w = w;
      const air = k.air > 0.05;
      const turn = (dw) => { for (const m of ms) { const rx = m.x - cx, ry = m.y - cy; m.vx -= dw * ry; m.vy += dw * rx; } };
      const ab = this.ab, on = (kind) => ab.kind === kind && ab.act > 0 && !this.crashed;
      if (!this.crashed) {
        if (inp.lean) {
          const maxW = (air ? 8.4 : 4.6) * bk.spin, acc = (air ? 21 : 13) * bk.spin;
          if (inp.lean > 0 ? w < maxW : w > -maxW) turn(inp.lean * acc * dt);
        } else if (air) turn(-w * Math.min(1, 0.12 * bk.stab * dt)); // The spin carries on: lean the other way to stop it.
        // Engine and brakes.
        if (inp.gas) R.s = Math.min(bk.top, R.s + (R.s < 0 ? 9000 : R.contact ? bk.engine * (1 - 0.55 * Math.max(0, R.s) / bk.top) : 3000) * dt);
        else if (inp.brake) {
          for (const wh of [R, F]) {
            if (wh.s > 25) wh.s = Math.max(0, wh.s - 7000 * bk.brake * dt);
            else if (wh === R) wh.s = Math.max(-REV * (0.8 + 0.2 * bk.brake), wh.s - 2500 * bk.brake * dt);
          }
        } else R.s *= 1 - 0.25 * dt;
        // Abilities that act over time.
        if (on('nitro')) {
          const f = this.frame(), sp = B.vx * f.ux + B.vy * f.uy;
          if (sp < 1150) for (const m of ms) { m.vx += f.ux * 1500 * dt; m.vy += f.uy * 1500 * dt; }
          R.s = Math.max(R.s, Math.min(1150, sp));
        }
        if (on('recover')) {
          // Turn the bike towards the slope under it (level in the air over a pit), and calm its spin.
          const gy = this.groundSlope(B.x + B.vx * 0.15, B.y), cur = Math.atan2(F.y - R.y, F.x - R.x);
          const want = wrap(gy - cur), target = clamp(want * 9, -9, 9);
          turn((target - w) * Math.min(1, 14 * dt));
        }
        if (on('grip')) for (const wh of [R, F]) if (wh.contact) { wh.vx -= wh.nx * 900 * dt; wh.vy -= wh.ny * 900 * dt; }
      }
      k.lean += ((this.crashed ? 0 : inp.lean) - k.lean) * Math.min(1, dt * 10);
      k.tuck += ((air && !this.crashed ? 1 : 0) - k.tuck) * Math.min(1, dt * 6);
      for (const m of ms) { m.x += m.vx * dt; m.y += m.vy * dt; }
      keep(R, F, BASE, BASE);
      keep(R, B, k.lRB * 0.72, k.lRB * 1.18); keep(F, B, k.lFB * 0.72, k.lFB * 1.18);
      // Moving planks.
      for (const p of L.planks) {
        if (p.state === 1) { p.t -= dt; if (p.t <= 0) p.state = 2; }
        if (p.state === 2) { p.vy += this.g * dt; p.dy += p.vy * dt; }
      }
      // Ground contact.
      if (air) k.airVy = Math.max(R.vy, F.vy);
      R.contact = this.wheelHit(R, dt); F.contact = this.wheelHit(F, dt);
      this.circleHit(B, 11, 0, 0.1);
      keep(R, F, BASE, BASE);
      R.spin += R.s / WR * dt; F.spin += F.s / WR * dt;
      // Air time and flips. The bike's angle is counted up while no wheel touches.
      const ang = Math.atan2(F.y - R.y, F.x - R.x);
      if (!R.contact && !F.contact && k.air === 0 && !this.crashed) this.launch();
      if (R.contact || F.contact) {
        if (k.air > 0.25 && !this.crashed) {
          const a = Math.abs(k.acc), n = Math.floor((a + 0.9) / TAU);
          if (n > 0) this.pending = { n, kind: k.acc < 0 ? 'BACKFLIP' : 'FRONTFLIP', t: 0.3 };
          k.landed = Math.max(k.landed || 0, k.airVy);
          // A perfect landing: the bike lines up with the ground it lands on. It keeps its speed and gets a push.
          const wl = R.contact ? R : F, gAng = Math.atan2(wl.nx, -wl.ny);
          if (k.air > 0.6 && Math.abs(wrap(ang - gAng)) < 0.22) {
            const tx = -wl.ny, ty = wl.nx, along = B.vx * tx + B.vy * ty;
            if (along > 120) {
              const add = Math.max(0, Math.min(170, 820 - along));
              for (const m of ms) { m.vx += tx * add; m.vy += ty * add; }
              R.s = Math.max(R.s, along + add); F.s = Math.max(F.s, along + add);
              this.boostT = Math.max(this.boostT, 0.35);
              if (this.pending) this.pending.perfect = true;
              else this.showTrick('PERFECT LANDING', k.air > 1.2 ? 'BIG AIR ' + k.air.toFixed(1) + ' S' : 'SPEED BOOST', '#b8e65c');
              this.perfects = (this.perfects || 0) + 1;
              audio.chime([659, 988]);
            }
          }
        }
        k.air = 0; k.acc = 0; k.floaty = false;
      } else { k.air += dt; k.acc += wrap(ang - k.ang); }
      k.ang = ang;
      if (this.crashed || this.phase !== 'ride') return;
      // Loops: switch which half is solid as the bike goes round.
      for (const lp of L.loops) {
        const dx = B.x - lp.cx, dy = B.y - lp.cy, d = Math.hypot(dx, dy);
        if (lp.state === 0 && d < lp.r && dx < -lp.r * 0.15 && dy < 0) lp.state = 1;
        else if (lp.state === 1 && (B.x > lp.cx + lp.r + 30 || B.x < lp.cx - lp.r - 80)) lp.state = 0;
      }
      // The rider's head and body must not touch anything.
      const f = this.frame(), ln = k.lean;
      const head = { x: B.x + f.ux * (5 + ln * 7) + f.upx * 28, y: B.y + f.uy * (5 + ln * 7) + f.upy * 28 };
      const body = { x: B.x + f.ux * (2 + ln * 4) + f.upx * 12, y: B.y + f.uy * (2 + ln * 4) + f.upy * 12 };
      if (this.touches(head, 9) || this.touches(body, 8)) { this.crash('head'); return; }
      // Traps.
      const parts = [[R, WR], [F, WR], [head, 9], [body, 9]];
      const t = this.t;
      for (const s of L.spikes) {
        const y0 = s.down ? s.y : s.y - 16;
        for (const [p, r] of parts) if (circleRect(p.x, p.y, r - 2, s.x, y0, s.w, 16)) { this.crash('spikes'); return; }
      }
      for (const sw of L.saws) {
        const p = sawPos(sw, t);
        for (const [q, r] of parts) if (Math.hypot(q.x - p.x, q.y - p.y) < sw.r + r - 3) { for (let i = 0; i < 20; i++) this.spark(q.x, q.y, (fx() - 0.5) * 600, -fx() * 400, '#ffe58a'); this.crash('saw'); return; }
      }
      for (const m of L.maces) {
        const p = macePos(m, t);
        for (const [q, r] of parts) if (Math.hypot(q.x - p.x, q.y - p.y) < 20 + r - 2) { this.crash('mace'); return; }
      }
      for (const c of L.crushers) {
        const y = crusherY(c, t);
        for (const [q, r] of parts) if (circleRect(q.x, q.y, r - 1, c.x, y - 80, c.w, 80)) { this.crash('crush'); return; }
      }
      for (const sp of L.spinners) {
        const a = TAU * (sp.phase + t * sp.speed), cx = Math.cos(a) * sp.len, cy = Math.sin(a) * sp.len;
        for (const [q, r] of parts) {
          if (segDist(q.x, q.y, sp.x - cx, sp.y - cy, sp.x + cx, sp.y + cy) < r + 6) { for (let i = 0; i < 20; i++) this.spark(q.x, q.y, (fx() - 0.5) * 600, -fx() * 400, '#ffe58a'); this.crash('blade'); return; }
        }
      }
      for (const g of L.gates) {
        if (gateOn(g, t) < 1) continue;
        for (const [q, r] of parts) if (circleRect(q.x, q.y, r - 1, g.x - 5, g.y - g.h, 10, g.h)) { for (let i = 0; i < 16; i++) this.spark(q.x, q.y, (fx() - 0.5) * 500, -fx() * 400, '#ff9ad0'); this.crash('zap'); return; }
      }
      for (const sm of L.smash) {
        if (sm.broken) continue;
        if (parts.some(([q, r]) => circleRect(q.x, q.y, r, sm.x, sm.y - sm.h, sm.w, sm.h))) {
          sm.broken = true;
          for (const m of ms) m.vx *= 0.9;
          const n = Math.max(1, Math.round(sm.w / 22)) * Math.max(1, Math.round(sm.h / 22));
          for (let i = 0; i < 6 + n * 3; i++) this.bit(sm.x + fx() * sm.w, sm.y - fx() * sm.h, B.vx * 0.6 + (fx() - 0.2) * 300, -100 - fx() * 300, ['#d9a86a', '#b8854a', '#efc98f'][i % 3], 4 + fx() * 6, 1.2);
          for (let i = 0; i < 6; i++) this.puff(sm.x + fx() * sm.w, sm.y - fx() * sm.h, (fx() - 0.5) * 80, -fx() * 40, '#d9c3a0', 8, 0.6);
          audio.thud(0.7); audio.burst(0.15, 0.06, 900, 300); shake(3, 120);
        }
      }
      for (const tn of L.tnts) {
        if (tn.gone) continue;
        for (const [q, r] of parts) {
          if (circleRect(q.x, q.y, r, tn.x - 14, tn.y - 34, 28, 34)) {
            tn.gone = true;
            this.explode(tn.x, tn.y - 18);
            for (const m of ms) { m.vx += (m.x - tn.x) * 4; m.vy -= 500; }
            this.crash('boom');
            return;
          }
        }
      }
      // Pads.
      for (const w of [R, F]) {
        if (!w.contact) continue;
        for (const bp of L.boosts) {
          if (w.x > bp.x && w.x < bp.x + bp.w && Math.abs(w.y + WR - bp.y) < 8) {
            R.s = Math.max(R.s, BOOST);
            const sp = B.vx;
            if (sp < BOOST) for (const m of ms) m.vx += (BOOST - sp) * 0.5;
            if (!bp.fired || t - bp.fired > 0.5) { audio.whoosh(); bp.fired = t; this.boostT = 0.7; }
          }
        }
      }
      for (const w of [R, F]) {
        for (const sp of L.springs) {
          if (w.x > sp.x - 6 && w.x < sp.x + sp.w + 6 && w.y + WR > sp.y - 20 && w.y < sp.y && B.vy > -sp.power * 0.5) {
            for (const m of ms) m.vy = -sp.power;
            sp.squash = 1;
            this.ring(sp.x + sp.w / 2, sp.y - 10, 50, '255,255,255', 0.35);
            audio.boing();
          }
        }
      }
    },
    // Moves the platforms: sliding ones by the clock, dropping ones by gravity, see-saws by the weight on them.
    moveBodies(dt) {
      for (const bd of this.L.bodies) {
        if (bd.gone) continue;
        if (bd.kind === 'mover') {
          const ph = TAU * (this.st / bd.period + bd.phase), k = Math.sin(ph), c = Math.cos(ph) * TAU / bd.period;
          bd.ox = bd.mx * k; bd.oy = bd.my * k; bd.vx = bd.mx * c; bd.vy = bd.my * c;
        } else if (bd.kind === 'drop') {
          if (bd.state === 1) { bd.t -= dt; if (bd.t <= 0) bd.state = 2; }
          else if (bd.state === 2) { bd.vy += this.g * dt; bd.oy += bd.vy * dt; if (bd.oy > 900) bd.gone = true; }
        } else if (bd.kind === 'lift') {
          // Waits at the bottom; rises once ridden on (a secret lift only if you stop on it), waits at the top while
          // ridden, then comes back down.
          const on = bd.on; bd.on = false;
          bd.onT = on ? (bd.onT || 0) + dt : 0;
          bd.offT = on ? 0 : (bd.offT || 0) + dt;
          const slow = Math.abs(this.bike.B.vx) < 140;
          if (bd.state === 0 && bd.onT > (bd.secret ? 0.45 : 0.12) && (!bd.secret || slow)) { bd.state = 1; bd.t = 0; audio.power('lift'); }
          else if (bd.state === 2 && bd.offT > 1.6) { bd.state = 3; bd.t = 0; }
          if (bd.state === 1 || bd.state === 3) {
            const dur = 0.5 + bd.rise / 180;
            bd.t += dt;
            const u = clamp(bd.t / dur, 0, 1), e = u * u * (3 - 2 * u), de = 6 * u * (1 - u) / dur;
            const up = bd.state === 1 ? e : 1 - e;
            bd.oy = -bd.rise * up; bd.vy = -bd.rise * de * (bd.state === 1 ? 1 : -1);
            if (u >= 1) { bd.state = bd.state === 1 ? 2 : 0; bd.vy = 0; }
          }
        } else if (bd.kind === 'seesaw') {
          bd.w += bd.tq * 0.5 * dt; bd.tq = 0;
          bd.w *= 1 - Math.min(1, 1.5 * dt);
          bd.a += bd.w * dt;
          if (bd.a < -bd.tilt) { bd.a = -bd.tilt; bd.w = Math.max(0, bd.w); }
          if (bd.a > bd.tilt) { bd.a = bd.tilt; bd.w = Math.min(0, bd.w); }
        }
        placeBody(bd);
      }
    },
    explode(x, y) {
      for (let i = 0; i < 10; i++) this.fire(x + (fx() - 0.5) * 30, y + (fx() - 0.5) * 30, (fx() - 0.5) * 260, -fx() * 260, 16 + fx() * 14, 0.5 + fx() * 0.3);
      for (let i = 0; i < 14; i++) this.puff(x + (fx() - 0.5) * 40, y + (fx() - 0.5) * 30, (fx() - 0.5) * 200, -fx() * 160, 'rgba(60,50,50,0.7)', 14 + fx() * 10, 1.2, 1.6);
      for (let i = 0; i < 24; i++) this.bit(x, y, (fx() - 0.5) * 800, -fx() * 650, i % 3 ? '#7a2a1a' : '#d7362a', 3 + fx() * 4, 1.1);
      for (let i = 0; i < 24; i++) this.spark(x, y, (fx() - 0.5) * 900, -fx() * 700, '#ffe58a');
      this.ring(x, y, 150, '255,200,120', 0.5);
      this.flash = { a: 0.7, c: '255,240,200' };
      audio.boom();
    },
    // A wheel against the ground: pushes it out, and its tyre grips (or skids) along the surface.
    // Leaving the lip of a kicker ramp: a big launch up, with the bike pitching back a little.
    launch() {
      const k = this.bike, { R, F, B } = k;
      if (B.vx < 220) return;
      for (const lp of this.L.lips) {
        if (R.x < lp.x - Math.max(45, lp.len * 0.4) || R.x > lp.x + 30 || Math.abs(R.y + WR - lp.y) > 70) continue;
        if (lp.real === undefined) { const gy = this.groundY(lp.x + 36, lp.y - 8); lp.real = gy === null || gy > lp.y + 14; }
        if (!lp.real || this.st - (lp.used ?? -9) < 1) continue;
        lp.used = this.st;
        const s = Math.sqrt(this.g / G), v = Math.hypot(B.vx, B.vy);
        const f = clamp((lp.h - 40) / 40, 0, 1); // Small hops get a smaller launch than big kickers.
        const want = -Math.min(780, v * Math.sin(lp.a) * (1.25 + 0.45 * f) + 60 + 70 * f) * s, dv = want - B.vy;
        if (dv >= 0) return;
        const dvx = Math.max(0, 520 - B.vx) * 0.7;
        for (const m of [R, F, B]) { m.vy += dv; m.vx += dvx; }
        k.floaty = true;
        // Pitch back: turn about the middle of the bike.
        const cx = (R.x + F.x + B.x) / 3, cy = (R.y + F.y + B.y) / 3, dw = -Math.min(3.4, 1.7 + -dv / 280);
        for (const m of [R, F, B]) { m.vx -= dw * (m.y - cy); m.vy += dw * (m.x - cx); }
        for (let i = 0; i < 8; i++) this.puff(R.x, R.y + WR, -fx() * 160, -fx() * 60, this.L.theme.dust, 7, 0.5);
        audio.whoosh();
        return;
      }
    },
    wheelHit(w) {
      const L = this.L;
      let hit = false;
      for (const s of near(L, w.x - WR, w.x + WR)) {
        if (!active(s)) continue;
        const px = w.x - s.ax, py = w.y - s.ay;
        if (px * s.nx + py * s.ny < -2) continue; // Behind it: one-way, like the loops need.
        const tt = clamp((px * s.dx + py * s.dy) / s.l2, 0, 1);
        const qx = s.ax + s.dx * tt, qy = s.ay + s.dy * tt + (s.plank ? s.plank.dy : 0);
        const ex = w.x - qx, ey = w.y - qy, d2 = ex * ex + ey * ey;
        if (d2 >= WR * WR) continue;
        const d = Math.sqrt(d2);
        let nx = s.nx, ny = s.ny;
        if (d > 0.01) { nx = ex / d; ny = ey / d; }
        if (nx * s.nx + ny * s.ny < 0.2 && !((tt <= 0 || tt >= 1) && nx * s.nx + ny * s.ny > -0.05)) { nx = s.nx; ny = s.ny; } // Right over a corner: push straight out of it.
        const pen = WR - (d > 0.01 ? d : 0);
        w.x += nx * pen; w.y += ny * pen;
        const bv = s.m ? bodyVel(s.m, qx, qy) : s.belt ? { x: s.belt, y: 0 } : null;
        if (bv) { w.vx -= bv.x; w.vy -= bv.y; }
        const vn = w.vx * nx + w.vy * ny;
        let jn = 0;
        if (vn < 0) { jn = -vn; const e = jn > 320 ? 0.12 : 0; w.vx -= nx * vn * (1 + e); w.vy -= ny * vn * (1 + e); }
        const tx = -ny, ty = nx, vt = w.vx * tx + w.vy * ty;
        const gripOn = this.ab && this.ab.kind === 'grip' && this.ab.act > 0;
        const avg = (vt + w.s * MI) / (1 + MI), lim = this.mu * (gripOn ? 1.9 : 1) * jn + 1.2;
        const dv = clamp(avg - vt, -lim, lim);
        w.vx += tx * dv; w.vy += ty * dv; w.s -= dv / MI;
        if (bv) { w.vx += bv.x; w.vy += bv.y; }
        if (s.m) {
          if (s.m.kind === 'drop' && s.m.state === 0) { s.m.state = 1; s.m.t = s.m.delay; }
          if (s.m.kind === 'seesaw') s.m.tq += qx - (s.m.px + s.m.ox);
          if (s.m.kind === 'lift') s.m.on = true;
        }
        w.nx = nx; w.ny = ny;
        if (s.plank && s.plank.state === 0) { s.plank.state = 1; s.plank.t = 0.4; }
        hit = true;
      }
      return hit;
    },
    // A plain circle (the rider's hips, or the thrown rider) against the ground: no grip, just a slide.
    circleHit(m, r, bounce = 0, fric = 0.1) {
      let hit = false;
      for (const s of near(this.L, m.x - r, m.x + r)) {
        if (!active(s)) continue;
        const px = m.x - s.ax, py = m.y - s.ay;
        if (px * s.nx + py * s.ny < -2) continue;
        const tt = clamp((px * s.dx + py * s.dy) / s.l2, 0, 1);
        const qx = s.ax + s.dx * tt, qy = s.ay + s.dy * tt + (s.plank ? s.plank.dy : 0);
        const ex = m.x - qx, ey = m.y - qy, d2 = ex * ex + ey * ey;
        if (d2 >= r * r) continue;
        const d = Math.sqrt(d2);
        let nx = s.nx, ny = s.ny;
        if (d > 0.01 && (ex * s.nx + ey * s.ny) / d > 0.2) { nx = ex / d; ny = ey / d; }
        m.x += nx * (r - d); m.y += ny * (r - d);
        const bv = s.m ? bodyVel(s.m, qx, qy) : s.belt ? { x: s.belt, y: 0 } : null;
        if (bv) { m.vx -= bv.x; m.vy -= bv.y; }
        const vn = m.vx * nx + m.vy * ny;
        if (vn < 0) { m.vx -= nx * vn * (1 + bounce); m.vy -= ny * vn * (1 + bounce); }
        const tx = -ny, ty = nx, vt = m.vx * tx + m.vy * ty;
        m.vx -= tx * vt * fric; m.vy -= ty * vt * fric;
        if (bv) { m.vx += bv.x; m.vy += bv.y; }
        hit = true;
      }
      return hit;
    },
    // Does a circle touch any solid edge (from its outside)?
    touches(p, r) {
      for (const s of near(this.L, p.x - r, p.x + r)) {
        if (!active(s)) continue;
        const px = p.x - s.ax, py = p.y - s.ay;
        if (px * s.nx + py * s.ny < -2) continue; // From behind (like riding into a loop) doesn't count.
        const tt = clamp((px * s.dx + py * s.dy) / s.l2, 0, 1);
        const qx = s.ax + s.dx * tt, qy = s.ay + s.dy * tt + (s.plank ? s.plank.dy : 0);
        if ((p.x - qx) ** 2 + (p.y - qy) ** 2 < r * r) return true;
      }
      return false;
    },

    /* ----- Drawing ----- */
    // A phone held upright is asked to turn. A tablet held upright is big enough as it is (at least 600 px each way).
    sideways() { return TOUCH && typeof innerWidth === 'number' && innerHeight > innerWidth * 1.05 && innerWidth < 600; },
    draw() {
      if (this.phase === 'loading') { this.drawLoading(); return; }
      if (this.phase === 'title') { this.drawTitle(); return; }
      if (this.phase === 'garage') { this.drawGarage(); return; }
      if (this.phase === 'menu' || !this.L) { this.drawMenu(); return; }
      const L = this.L, th = L.theme, cam = this.cam, t = this.t, z = cam.z;
      drawBackdrop(th, cam, t);
      const x0 = cam.x - W / 2 / z - 60, x1 = cam.x + W / 2 / z + 60, yb = cam.y + H / 2 / z + 60;
      const seen = (a, b) => b > x0 && a < x1;
      ctx.save();
      ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-cam.x, -cam.y);
      drawPits(L, th, x0, x1, yb, t);
      for (const d of L.deco) if (d.back && seen(d.x - 90, d.x + 90)) drawDeco(th.deco, d, t);
      for (const lp of L.loops) if (seen(lp.cx - lp.r - 40, lp.cx + lp.r + 40)) drawLoop(lp, th);
      if (seen(L.finish.x - 120, L.finish.x + 120)) drawFinish(L.finish, t);
      L.cps.forEach((c, i) => { if (seen(c.x - 40, c.x + 60)) drawFlag(c, i <= this.cp, t); });
      for (const sp of L.spinners) if (seen(sp.x - 20, sp.x + 20)) drawSpinnerPost(sp, th);
      for (const bd of L.bodies) if (!bd.gone && seen(bd.x0 - (bd.mx ? Math.abs(bd.mx) : 0) - 20, bd.x1 + (bd.mx ? Math.abs(bd.mx) : 0) + 20)) drawBodyBack(bd, th);
      drawGround(L, th, x0, x1, yb, cam);
      for (const bl of L.blocks) if (seen(bl.x0 - 10, bl.x1 + 10)) drawBlock(bl, th);
      for (const p of L.planks) if (seen(p.x1, p.x2)) drawPlank(p);
      for (const bd of L.bodies) if (!bd.gone && seen(bd.x0 - (bd.mx ? Math.abs(bd.mx) : 0) - 20, bd.x1 + (bd.mx ? Math.abs(bd.mx) : 0) + 20)) drawBody(bd, th, t);
      for (const sm of L.smash) if (!sm.broken && seen(sm.x - 10, sm.x + sm.w + 10)) drawSmash(sm);
      for (const g of L.gates) if (seen(g.x - 30, g.x + 30)) drawGate(g, th, t);
      for (const bt of L.belts) if (seen(bt.x1, bt.x2)) drawBelt(bt, t);
      for (const c of L.coins) if (!c.got && seen(c.x - 12, c.x + 12)) drawCoin(c, t);
      for (const gm of L.gems) if (!gm.got && seen(gm.x - 40, gm.x + 40)) drawGem(gm, t);
      for (const bp of L.boosts) if (seen(bp.x, bp.x + bp.w)) drawBoost(bp, t);
      for (const sp of L.springs) { if (seen(sp.x - 10, sp.x + sp.w + 10)) drawSpring(sp); sp.squash = Math.max(0, sp.squash - 0.05); }
      for (const s of L.spikes) if (seen(s.x, s.x + s.w)) drawSpikes(s, th);
      for (const tn of L.tnts) if (!tn.gone && seen(tn.x - 30, tn.x + 30)) drawTnt(tn, t);
      for (const c of L.crushers) if (seen(c.x - 10, c.x + c.w + 10)) drawCrusher(c, t);
      for (const m of L.maces) if (seen(m.x - m.len - 40, m.x + m.len + 40)) drawMace(m, t);
      this.drawGhost();
      this.drawShadow();
      this.drawBike();
      for (const sw of L.saws) if (seen(sw.x - Math.abs(sw.mx) - sw.r - 10, sw.x + Math.abs(sw.mx) + sw.r + 10)) drawSaw(sw, t);
      for (const sp of L.spinners) if (seen(sp.x - sp.len - 30, sp.x + sp.len + 30)) drawSpinner(sp, t);
      for (const d of L.deco) if (!d.back && seen(d.x - 40, d.x + 40)) drawDeco(th.deco, d, t, true);
      drawParts(this.parts);
      ctx.restore();
      drawWeather(this.weather, t);
      this.drawSpeed();
      ctx.drawImage(vignette(), 0, 0, W, H);
      if (this.flash) { ctx.fillStyle = 'rgba(' + this.flash.c + ',' + clamp(this.flash.a, 0, 1) + ')'; ctx.fillRect(0, 0, W, H); }
      this.drawHud();
      this.drawBanner();
      if (this.touchy) this.drawButtons();
      if (this.sideways()) turnPhone();
    },
    // The bike's pose for drawing: where the wheels and rider are, and how the rider sits.
    drawBike() {
      const k = this.bike, bk = this.bk;
      drawBikeAt(k.R, k.F, k.B, bk, this.crashed ? 0 : k.lean, k.tuck, !this.crashed, this.inp && this.inp.gas && !this.crashed);
      if (this.crashed && k.doll) drawRider(k.doll, bk, true);
    },
    drawShadow() {
      const { B, R, F } = this.bike;
      const gy = this.groundY(B.x, B.y);
      if (gy === null) return;
      const h = gy - B.y, a = clamp(0.32 - h / 900, 0, 0.32);
      if (a <= 0.01) return;
      const w = 44 + Math.abs(F.x - R.x) * 0.4 + h * 0.05;
      ctx.fillStyle = 'rgba(0,0,0,' + a + ')';
      ctx.beginPath(); ctx.ellipse(B.x + 4, gy + 1, w, 5 + h * 0.01, 0, 0, TAU); ctx.fill();
    },
    // The ghost: your best run on this level, see-through.
    drawGhost() {
      const g = this.ghost;
      if (!g || !this.going || this.phase === 'done') return;
      const n = g.d.length / 6, f = Math.min(this.time * GHOST_FPS, n - 1), i = Math.floor(f), a = f - i, j = Math.min(n - 1, i + 1);
      const v = (o) => g.d[i * 6 + o] + (g.d[j * 6 + o] - g.d[i * 6 + o]) * a;
      const R = { x: v(0), y: v(1) }, F = { x: v(2), y: v(3) }, B = { x: v(4), y: v(5) };
      R.spin = R.x / WR; F.spin = F.x / WR;
      if (Math.abs(B.x - this.cam.x) > W) return;
      const gc = ghostCanvas();
      if (!gc) return;
      const main = ctx;
      ctx = gc.getContext('2d');
      ctx.setTransform(2, 0, 0, 2, 0, 0); ctx.clearRect(0, 0, 160, 130);
      ctx.translate(80 - B.x, 80 - B.y);
      drawBikeAt(R, F, B, BIKES[g.b] || BIKES[0], 0, 0, true, false);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = 'rgba(190,235,255,0.55)'; ctx.fillRect(0, 0, 320, 260);
      ctx.globalCompositeOperation = 'source-over';
      ctx = main;
      ctx.globalAlpha = 0.42; ctx.drawImage(gc, B.x - 80, B.y - 80, 160, 130); ctx.globalAlpha = 1;
    },
    // Speed lines past the edges of the screen when the bike flies along.
    drawSpeed() {
      const { B } = this.bike, sp = Math.hypot(B.vx, B.vy);
      const a = clamp((sp - 760) / 500, 0, 0.5) + (this.boostT > 0 ? 0.25 : 0);
      if (a <= 0.02 || this.crashed) return;
      ctx.strokeStyle = 'rgba(255,255,255,' + a + ')'; ctx.lineCap = 'round';
      for (let i = 0; i < 18; i++) {
        const y = hash(i * 7.1) * H, edge = Math.abs(y - H / 2) / (H / 2);
        if (edge < 0.35) continue;
        const len = 60 + hash(i * 3.3) * 120, x = W - ((this.t * (900 + hash(i) * 600) + hash(i * 5.7) * W) % (W + len));
        ctx.lineWidth = 1 + hash(i * 9.2) * 2;
        line(x, y, x + len, y);
      }
      ctx.lineCap = 'butt';
    },
    drawHud() {
      const L = this.L, def = LEVELS[this.levelIdx], t = this.t;
      ctx.textBaseline = 'middle';
      // Level name and progress.
      panel(10, 10, 236, 50);
      ctx.textAlign = 'left';
      ctx.font = font(7); ctx.fillStyle = '#a39abb'; ctx.fillText('LEVEL ' + (this.levelIdx + 1) + ' / ' + LEVELS.length, 20, 22);
      ctx.font = font(10); ctx.fillStyle = '#f4ecdc'; ctx.fillText(def.name.toUpperCase(), 20, 36, 216);
      const px = 20, pw = 200, py = 49, prog = clamp(this.bike.B.x / L.finish.x, 0, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; roundRect(px, py - 2, pw, 4, 2); ctx.fill();
      ctx.fillStyle = '#ffd56b'; roundRect(px, py - 2, Math.max(4, pw * prog), 4, 2); ctx.fill();
      L.cps.forEach((c, i) => { ctx.fillStyle = i <= this.cp ? '#b8e65c' : '#5f557a'; ctx.beginPath(); ctx.arc(px + pw * c.x / L.finish.x, py, 3, 0, TAU); ctx.fill(); });
      if (this.ghost && this.ghostX) {
        const gi = Math.min(this.ghostX.length - 1, Math.floor(this.time * GHOST_FPS));
        ctx.fillStyle = 'rgba(190,235,255,0.8)'; ctx.beginPath(); ctx.arc(px + pw * clamp(this.ghostX[gi] / L.finish.x, 0, 1), py, 2.5, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(px + pw * prog, py, 4, 0, TAU); ctx.fill();
      ctx.fillStyle = '#13101c'; ctx.fillRect(px + pw + 4, py - 6, 2, 10);
      for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) { ctx.fillStyle = (r + c) % 2 ? '#13101c' : '#f4ecdc'; ctx.fillRect(px + pw + 6 + c * 3, py - 6 + r * 3, 3, 3); }
      // The clock and the time for the next star.
      const T = this.time - this.bonus;
      panel(W / 2 - 96, 8, 192, 56);
      ctx.textAlign = 'center';
      ctx.font = font(20); ctx.fillStyle = '#13101c'; ctx.fillText(fmtT(Math.max(0, T)), W / 2 + 2, 30);
      ctx.fillStyle = '#f4ecdc'; ctx.fillText(fmtT(Math.max(0, T)), W / 2, 28);
      const goal = T <= def.par[0] ? [3, def.par[0]] : T <= def.par[1] ? [2, def.par[1]] : [1, null];
      drawMedal(W / 2 - 66, 50, 7, goal[0]);
      ctx.font = font(7); ctx.textAlign = 'left';
      if (goal[1]) { ctx.fillStyle = goal[0] === 3 ? '#ffd56b' : '#dfe6f5'; ctx.fillText((goal[0] === 3 ? 'GOLD' : 'SILVER') + ' UNDER ' + fmtT(goal[1]).slice(0, -3), W / 2 - 54, 51); }
      else { ctx.fillStyle = '#e0a070'; ctx.fillText('BRONZE: JUST FINISH', W / 2 - 54, 51, 142); }
      // Against the ghost: ahead (green) or behind (red).
      let y = 76;
      if (this.ghostX && this.going && this.phase === 'ride') {
        const bx = this.bike.B.x, gx = this.ghostX;
        let lo = 0, hi = gx.length - 1;
        if (gx[hi] >= bx) {
          while (lo < hi) { const m = (lo + hi) >> 1; if (gx[m] >= bx) hi = m; else lo = m + 1; }
          const d = this.time - lo / GHOST_FPS;
          chip(W / 2, y, (d > 0 ? '+' : '-') + Math.abs(d).toFixed(2) + ' GHOST', d > 0 ? '#ff6b6b' : '#7bea7b');
          y += 20;
        }
      }
      if (this.bonus > 0) chip(W / 2, y, 'FLIPS -' + this.bonus.toFixed(1) + 's', '#ffd56b');
      // Coins picked up on this run, and the ability (on a keyboard: Space).
      coinChip(80, 74, this.runCoins || 0, false);
      if (this.L.gems.some((gm) => gm.got)) drawGemIcon(96, 74, 7);
      const ab = this.ab, A = ABILITIES[ab.kind], f = ab.act > 0 ? 1 : 1 - ab.cd / A.cd;
      if (!this.touchy) {
        drawAbilityIcon(W / 2 - 64, H - 30, 17, ab.kind, ab.cd > 0 ? f : 1);
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = font(7); ctx.fillStyle = ab.cd > 0 ? '#a39abb' : '#5ce1e6';
        ctx.fillText('SPACE: ' + A.short, W / 2 - 40, H - 30);
      }
      // Restart and map buttons.
      for (const [x, icon] of [[W - 34, 'R'], [W - 88, 'M']]) {
        glossCircle(x, 32, 21);
        ctx.strokeStyle = '#f4ecdc'; ctx.fillStyle = '#f4ecdc'; ctx.lineWidth = 3;
        if (icon === 'R') { ctx.beginPath(); ctx.arc(x, 32, 9, -0.4, Math.PI * 1.45); ctx.stroke(); arrowHead(x + 8, 28, Math.PI / 2 - 0.4, 6); }
        else { ctx.beginPath(); ctx.moveTo(x - 11, 24); ctx.lineTo(x - 4, 21); ctx.lineTo(x + 4, 24); ctx.lineTo(x + 11, 21); ctx.lineTo(x + 11, 40); ctx.lineTo(x + 4, 43); ctx.lineTo(x - 4, 40); ctx.lineTo(x - 11, 43); ctx.closePath(); ctx.lineWidth = 2; ctx.stroke(); line(x - 4, 21, x - 4, 40); line(x + 4, 24, x + 4, 43); }
      }
      // The trick name pops in the middle.
      if (this.trick) {
        const tr = this.trick, p = tr.t, s = p < 0.18 ? 0.4 + (p / 0.18) * 0.8 : p < 0.3 ? 1.2 - (p - 0.18) / 0.12 * 0.2 : 1;
        const a = p > 1.1 ? clamp((1.4 - p) / 0.3, 0, 1) : 1;
        ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, 132); ctx.scale(s, s); ctx.rotate(Math.sin(p * 9) * 0.03);
        ctx.textAlign = 'center'; ctx.font = font(22); ctx.lineJoin = 'round';
        ctx.lineWidth = 9; ctx.strokeStyle = '#13101c'; ctx.strokeText(tr.text, 0, 0);
        const g = ctx.createLinearGradient(0, -14, 0, 14); g.addColorStop(0, '#ffffff'); g.addColorStop(1, tr.color);
        ctx.fillStyle = g; ctx.fillText(tr.text, 0, 0);
        ctx.font = font(11); ctx.lineWidth = 6; ctx.strokeText(tr.sub, 0, 26); ctx.fillStyle = '#b8e65c'; ctx.fillText(tr.sub, 0, 26);
        ctx.restore();
      }
      if (this.crashed > 0.4) {
        const a = clamp((this.crashed - 0.4) * 2, 0, 1);
        ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.font = font(18); ctx.lineJoin = 'round';
        ctx.lineWidth = 8; ctx.strokeStyle = '#13101c'; ctx.strokeText('WIPEOUT!', W / 2, 150); ctx.fillStyle = '#ff6b6b'; ctx.fillText('WIPEOUT!', W / 2, 150);
        ctx.restore();
      }
      if (!this.going && this.phase === 'ride' && !this.crashed) {
        ctx.textAlign = 'center'; ctx.font = font(12);
        const msg = this.touchy ? 'HOLD GAS TO GO' : 'HOLD ↑ TO GO', a = 0.65 + 0.35 * Math.sin(t * 6);
        ctx.globalAlpha = a; ctx.lineJoin = 'round'; ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(13,10,21,0.85)'; ctx.strokeText(msg, W / 2, H * 0.4); ctx.fillStyle = '#ffffff'; ctx.fillText(msg, W / 2, H * 0.4);
        ctx.globalAlpha = 1;
      }
    },
    drawButtons() {
      const i = this.inp || {};
      for (const b of this.buttons()) {
        const on = !!i[b.act], { x, y } = b;
        if (b.act === 'ability') {
          const ab = this.ab, A = ABILITIES[ab.kind];
          drawAbilityIcon(x, y + (on ? 2 : 0), b.r, ab.kind, ab.cd > 0 ? 1 - ab.cd / A.cd : 1);
          ctx.font = font(5); ctx.textAlign = 'center'; ctx.fillStyle = '#f4ecdc'; ctx.fillText(A.short, x, y + b.r + 9);
          continue;
        }
        glossCircle(x, y + (on ? 2 : 0), b.r, on ? 'rgba(255,213,107,0.85)' : 'rgba(70,76,160,0.3)', on ? 'rgba(190,120,30,0.85)' : 'rgba(30,32,82,0.3)'); // See-through until pressed.
        ctx.fillStyle = '#f4ecdc'; ctx.strokeStyle = '#f4ecdc'; ctx.lineWidth = 4; ctx.lineCap = 'round';
        ctx.globalAlpha = on ? 1 : 0.7;
        const yy = y + (on ? 2 : 0);
        if (b.act === 'gas' || b.act === 'brake') {
          const d = b.act === 'gas' ? 1 : -1;
          ctx.beginPath(); ctx.moveTo(x - 9 * d, yy - 15); ctx.lineTo(x + 15 * d, yy); ctx.lineTo(x - 9 * d, yy + 15); ctx.closePath(); ctx.fill();
          ctx.font = font(6); ctx.textAlign = 'center'; ctx.fillText(b.act === 'gas' ? 'GAS' : 'BRAKE', x, yy + 30);
        } else {
          const dir = b.act === 'fwd' ? 1 : -1;
          ctx.beginPath();
          if (dir > 0) ctx.arc(x, yy + 4, 15, Math.PI * 1.1, Math.PI * 1.85); else ctx.arc(x, yy + 4, 15, Math.PI * 1.15, Math.PI * 1.9);
          ctx.stroke();
          if (dir > 0) arrowHead(x + 15 * Math.cos(Math.PI * 1.85), yy + 4 + 15 * Math.sin(Math.PI * 1.85), Math.PI * 1.85 + Math.PI / 2, 8);
          else arrowHead(x + 15 * Math.cos(Math.PI * 1.15), yy + 4 + 15 * Math.sin(Math.PI * 1.15), Math.PI * 1.15 - Math.PI / 2, 8);
          ctx.font = font(6); ctx.textAlign = 'center'; ctx.fillText(dir > 0 ? 'LEAN' : 'LEAN', x, yy + 30);
        }
        ctx.globalAlpha = 1;
      }
      ctx.lineCap = 'butt';
    },
    // The main menu.
    drawTitle() {
      const mt = this.menuT || 0, list = LOADER.worlds, th = THEMES[list[Math.floor(mt / 7) % list.length]];
      drawBackdrop(th, { x: mt * 90, y: -40, z: 1 }, mt);
      const sh = ctx.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(13,10,21,0.25)'); sh.addColorStop(0.6, 'rgba(13,10,21,0.45)'); sh.addColorStop(1, 'rgba(13,10,21,0.8)');
      ctx.fillStyle = sh; ctx.fillRect(0, 0, W, H);
      // A bike pulling a wheelie along the bottom.
      const gy = 404;
      ctx.fillStyle = th.dirt; ctx.fillRect(0, gy, W, H - gy); ctx.fillStyle = th.top; ctx.fillRect(0, gy - 4, W, 6);
      const bx = ((mt * 160) % (W + 300)) - 150, wh = 0.35 + 0.08 * Math.sin(mt * 3), spin = mt * 40;
      const R = { x: bx, y: gy - WR, spin }, F = { x: bx + Math.cos(-wh) * BASE, y: gy - WR + Math.sin(-wh) * BASE, spin };
      drawBikeAt(R, F, { x: bx + 24 * Math.cos(-wh) + 30 * Math.sin(-wh), y: gy - WR + 24 * Math.sin(-wh) - 30 * Math.cos(-wh) }, BIKES[this.bikeIdx()], -0.6, 0, true);
      if (Math.sin(mt * 9) > 0) { ctx.fillStyle = rgba(th.dust, 0.5); ctx.beginPath(); ctx.arc(bx - 20, gy - 6, 6 + (mt * 7 % 1) * 6, 0, TAU); ctx.fill(); }
      // The logo.
      ctx.save(); ctx.translate(W / 2, 92); ctx.rotate(Math.sin(mt * 1.6) * 0.02 - 0.03); const sc = 1 + Math.sin(mt * 2.2) * 0.015; ctx.scale(sc, sc);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = font(46); ctx.lineJoin = 'round';
      ctx.lineWidth = 16; ctx.strokeStyle = '#13101c'; ctx.strokeText('FLIP RIDER', 0, 5);
      ctx.lineWidth = 8; ctx.strokeStyle = '#6a2a12'; ctx.strokeText('FLIP RIDER', 0, 0);
      const g = ctx.createLinearGradient(0, -24, 0, 24); g.addColorStop(0, '#fff3b0'); g.addColorStop(0.5, '#ffd56b'); g.addColorStop(1, '#ff7a2a');
      ctx.fillStyle = g; ctx.fillText('FLIP RIDER', 0, 0);
      ctx.font = font(11); ctx.lineWidth = 6; ctx.strokeStyle = '#13101c'; ctx.strokeText('STUNT BIKE CHALLENGE', 0, 44); ctx.fillStyle = '#5ce1e6'; ctx.fillText('STUNT BIKE CHALLENGE', 0, 44);
      ctx.restore();
      for (const b of titleButtons()) bigButton(b, b.act === 'play' ? 'PLAY' : 'GARAGE', b.act === 'play' ? '#ffd56b' : '#5ce1e6', b.act === 'play' ? 20 : 13, b.act === 'garage' ? this.save.coins : null, mt);
      // Progress.
      const md = medalsOf(this.save), gems = Object.values(this.save.lv).filter((v) => (v.ch || 0) & 4).length;
      ctx.textBaseline = 'middle'; ctx.font = font(8); ctx.textAlign = 'left';
      let x = W / 2 - 196;
      for (const [m, n] of [[3, md[2]], [2, md[1] - md[2]], [1, md[0] - md[1]]]) { drawMedal(x, 360, 8, m); ctx.fillStyle = '#f4ecdc'; ctx.fillText(String(n), x + 13, 361); x += 52; }
      drawGemIcon(x + 4, 360, 7); ctx.fillStyle = '#f4ecdc'; ctx.fillText(gems + '/' + LEVELS.length, x + 16, 361); x += 70;
      ctx.strokeStyle = '#b8e65c'; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - 4, 360); ctx.lineTo(x, 364); ctx.lineTo(x + 7, 355); ctx.stroke(); ctx.lineCap = 'butt';
      ctx.fillStyle = '#b8e65c'; ctx.fillText(challengesOf(this.save) + '/' + LEVELS.length * 3, x + 12, 361); x += 82;
      ctx.fillStyle = '#ffd56b'; ctx.fillText(totalOf(this.save).toLocaleString('en') + ' PTS', x, 361);
      ctx.textAlign = 'center'; ctx.font = font(7); ctx.fillStyle = '#a39abb';
      ctx.fillText(this.touchy ? 'TAP PLAY TO PICK A LEVEL' : 'ENTER: PLAY · G: GARAGE', W / 2, H - 12);
      this.drawToast();
      if (this.sideways()) turnPhone();
    },
    // The loading screen: the logo, a bar with a wheel rolling along it, and a tip.
    drawLoading() {
      const mt = this.menuT || 0, p = clamp(Math.min(this.loadI / LOADER.steps.length, this.loadT / 1.1), 0, 1);
      const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1d1630'); bg.addColorStop(1, '#0d0a15');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.translate(W / 2, 150);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = font(46); ctx.lineJoin = 'round';
      ctx.lineWidth = 16; ctx.strokeStyle = '#13101c'; ctx.strokeText('FLIP RIDER', 0, 5);
      ctx.lineWidth = 8; ctx.strokeStyle = '#6a2a12'; ctx.strokeText('FLIP RIDER', 0, 0);
      const g = ctx.createLinearGradient(0, -24, 0, 24); g.addColorStop(0, '#fff3b0'); g.addColorStop(0.5, '#ffd56b'); g.addColorStop(1, '#ff7a2a');
      ctx.fillStyle = g; ctx.fillText('FLIP RIDER', 0, 0);
      ctx.restore();
      const bw = 340, bx = W / 2 - bw / 2, by = 268;
      ctx.fillStyle = '#2a2140'; roundRect(bx, by, bw, 14, 7); ctx.fill();
      if (p > 0.01) { const gg = ctx.createLinearGradient(bx, 0, bx + bw, 0); gg.addColorStop(0, '#ff7a2a'); gg.addColorStop(1, '#ffd56b'); ctx.fillStyle = gg; roundRect(bx, by, Math.max(14, bw * p), 14, 7); ctx.fill(); }
      // A wheel rolling along the top of the bar.
      const wx = bx + Math.max(14, bw * p) - 7, wy = by - 13, a = wx / 11;
      ctx.fillStyle = '#1a1622'; ctx.beginPath(); ctx.arc(wx, wy, 12, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#5b5470'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(wx, wy, 11, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#c9ced8'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) line(wx, wy, wx + Math.cos(a + i * TAU / 6) * 8, wy + Math.sin(a + i * TAU / 6) * 8);
      ctx.fillStyle = '#ffd56b'; ctx.beginPath(); ctx.arc(wx, wy, 3, 0, TAU); ctx.fill();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = font(10); ctx.fillStyle = '#f4ecdc';
      ctx.fillText('LOADING ' + Math.round(p * 100) + '%', W / 2, by + 36);
      const tips = ['Land at the same angle as the ground for a speed boost.', 'Ramps tip you back: lean forward to land, or back to flip.', 'A full flip takes time off your run.', 'Stop on the glowing arrows: a secret route waits above.', 'Spend coins in the garage on bikes and upgrades.'];
      ctx.font = font(8); ctx.fillStyle = '#a39abb'; ctx.fillText(tips[Math.floor(mt / 1.6) % tips.length], W / 2, by + 70);
    },
    // The level map.
    drawMenu() {
      const sel = this.sel, th = THEMES[LEVELS[sel].theme], mt = this.menuT || 0;
      drawBackdrop(th, { x: mt * 60, y: -40, z: 1 }, mt);
      const sh = ctx.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(13,10,21,0.45)'); sh.addColorStop(0.5, 'rgba(13,10,21,0.6)'); sh.addColorStop(1, 'rgba(13,10,21,0.88)');
      ctx.fillStyle = sh; ctx.fillRect(0, 0, W, H);
      ctx.textBaseline = 'middle';
      const mb = mapButtons();
      smallButton(mb[0], '◀ MENU');
      ctx.textAlign = 'center'; ctx.font = font(14); ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = '#13101c';
      ctx.strokeText('PICK A LEVEL', W / 2, 26); ctx.fillStyle = '#ffd56b'; ctx.fillText('PICK A LEVEL', W / 2, 26);
      coinChip(W - 20, 26, this.save.coins, true);
      // The tiles.
      const n = this.unlocked();
      for (let i = 0; i < LEVELS.length; i++) {
        const r = tileRect(i), lv = this.save.lv[i], open = i < n, on = i === sel;
        const lift = on ? 2 + Math.sin(mt * 5) * 1.5 : 0;
        ctx.save(); ctx.translate(0, -lift);
        ctx.fillStyle = 'rgba(0,0,0,0.4)'; roundRect(r.x + 2, r.y + 4 + lift, r.w, r.h, 9); ctx.fill();
        roundRect(r.x, r.y, r.w, r.h, 9); ctx.save(); ctx.clip();
        ctx.drawImage(tileArt(LEVELS[i].theme), r.x, r.y - 8, r.w, r.w * 76 / 136);
        const fade = ctx.createLinearGradient(0, r.y, 0, r.y + r.h); fade.addColorStop(0, 'rgba(13,10,21,0.05)'); fade.addColorStop(0.5, 'rgba(13,10,21,0.25)'); fade.addColorStop(1, 'rgba(13,10,21,0.9)');
        ctx.fillStyle = fade; ctx.fillRect(r.x, r.y, r.w, r.h);
        if (!open) { ctx.fillStyle = 'rgba(13,10,21,0.72)'; ctx.fillRect(r.x, r.y, r.w, r.h); }
        ctx.restore();
        roundRect(r.x, r.y, r.w, r.h, 9);
        ctx.strokeStyle = on ? '#ffd56b' : open ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.08)'; ctx.lineWidth = on ? 3 : 1.5; ctx.stroke();
        if (!open) { ctx.save(); ctx.translate(r.x + r.w / 2, r.y + r.h / 2 + 2); ctx.scale(0.8, 0.8); drawLock(0, 0); ctx.restore(); ctx.restore(); continue; }
        ctx.fillStyle = 'rgba(13,10,21,0.7)'; ctx.beginPath(); ctx.arc(r.x + 14, r.y + 14, 10, 0, TAU); ctx.fill();
        ctx.font = font(i + 1 >= 10 ? 7 : 9); ctx.textAlign = 'center'; ctx.fillStyle = '#f4ecdc'; ctx.fillText(String(i + 1), r.x + 14, r.y + 15);
        drawMedal(r.x + r.w - 14, r.y + 14, 8, lv ? lv.st : 0);
        const ch = lv ? lv.ch || 0 : 0;
        for (let k = 0; k < 3; k++) { ctx.fillStyle = ch & (1 << k) ? ['#b8e65c', '#ffd56b', '#5ce1e6'][k] : 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.arc(r.x + r.w - 46 + k * 9, r.y + 14, 3, 0, TAU); ctx.fill(); }
        ctx.font = font(7); ctx.fillStyle = '#ffffff'; ctx.fillText(LEVELS[i].name.toUpperCase(), r.x + r.w / 2, r.y + r.h - 20, r.w - 10);
        ctx.font = font(6); ctx.fillStyle = lv ? '#ffd56b' : 'rgba(255,255,255,0.45)'; ctx.fillText(lv ? fmtT(lv.t) : 'NOT RIDDEN', r.x + r.w / 2, r.y + r.h - 8);
        if (loadGhostFlag(i)) { ctx.fillStyle = 'rgba(190,235,255,0.85)'; ctx.font = font(5); ctx.textAlign = 'left'; ctx.fillText('GHOST', r.x + 28, r.y + 15); }
        ctx.restore();
      }
      // The picked level: its medal times and its three challenges.
      const def = LEVELS[sel], lv = this.save.lv[sel], ch = lv ? lv.ch || 0 : 0;
      panel(166, 352, 468, 66);
      ctx.textAlign = 'left'; ctx.font = font(9); ctx.fillStyle = '#f4ecdc'; ctx.fillText((sel + 1) + '. ' + def.name.toUpperCase(), 180, 368);
      ctx.font = font(6); ctx.fillStyle = '#a39abb'; ctx.fillText(WORLD[def.theme] + (def.gravity ? ' · LOW GRAVITY' : '') + (def.grip ? ' · ICY' : ''), 180, 382);
      drawMedal(186, 403, 6, 3); ctx.fillStyle = '#ffd56b'; ctx.font = font(6); ctx.fillText(fmtT(def.par[0]).slice(0, -3), 196, 404);
      drawMedal(246, 403, 6, 2); ctx.fillStyle = '#d8dde6'; ctx.fillText(fmtT(def.par[1]).slice(0, -3), 256, 404);
      drawMedal(306, 403, 6, 1); ctx.fillStyle = '#e0a070'; ctx.fillText('FINISH', 316, 404);
      const chs = [['NO CRASH', '#b8e65c'], ['EVERY COIN', '#ffd56b'], ['SECRET GEM', '#5ce1e6']];
      chs.forEach(([t2, c], k) => {
        const y = 366 + k * 17, done = ch & (1 << k);
        ctx.fillStyle = done ? c : 'rgba(255,255,255,0.12)'; roundRect(470, y - 6, 12, 12, 3); ctx.fill();
        if (done) { ctx.strokeStyle = '#13101c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(473, y); ctx.lineTo(476, y + 3); ctx.lineTo(480, y - 3); ctx.stroke(); }
        ctx.font = font(6); ctx.fillStyle = done ? c : '#a39abb'; ctx.fillText(t2, 488, y + 1);
      });
      bigButton(mb[1], 'GARAGE', '#5ce1e6', 9, null, mt);
      bigButton(mb[2], 'RIDE ▶', '#ffd56b', 12, null, mt);
      ctx.textAlign = 'center'; ctx.font = font(6); ctx.fillStyle = '#a39abb';
      ctx.fillText(this.touchy ? 'TAP A LEVEL, THEN RIDE' : 'ARROWS PICK · ENTER RIDES · G GARAGE · BACKSPACE MENU', W / 2, H - 10);
      this.drawToast();
      if (this.sideways()) turnPhone();
    },
    // The garage: pick a bike, buy bikes and upgrades.
    drawGarage() {
      const mt = this.menuT || 0, bi = this.gSel, bk = BIKES[bi], own = this.bikeOpen(bi), sv = this.save, up = upOf(sv, bi);
      const th = THEMES.factory;
      drawBackdrop(th, { x: mt * 20, y: -40, z: 1 }, mt);
      ctx.fillStyle = 'rgba(13,10,21,0.72)'; ctx.fillRect(0, 0, W, H);
      const gb = garageButtons(this);
      ctx.textBaseline = 'middle';
      smallButton(gb.find((b) => b.act === 'back'), '◀ BACK');
      ctx.textAlign = 'center'; ctx.font = font(14); ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = '#13101c';
      ctx.strokeText('GARAGE', W / 2, 26); ctx.fillStyle = '#5ce1e6'; ctx.fillText('GARAGE', W / 2, 26);
      coinChip(W - 20, 26, sv.coins, true);
      // Left: the bike on a turntable.
      panel(16, 50, 368, 362);
      const cx = 200, cy = 196;
      const pg = ctx.createRadialGradient(cx, cy + 46, 10, cx, cy + 46, 150); pg.addColorStop(0, rgba(bk.body, 0.35)); pg.addColorStop(1, rgba(bk.body, 0));
      ctx.fillStyle = pg; ctx.fillRect(30, 70, 340, 220);
      ctx.fillStyle = '#2a2d36'; ctx.beginPath(); ctx.ellipse(cx, cy + 50, 120, 16, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba(bk.body, 0.8); ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(cx, cy + 50, 120, 16, 0, 0, TAU); ctx.stroke();
      ctx.save(); ctx.translate(cx - 44 * 1.6, cy + 34); ctx.scale(1.6, 1.6);
      if (!own) ctx.globalAlpha = 0.55;
      const spin = mt * 6;
      drawBikeAt({ x: 0, y: 0, spin }, { x: BASE, y: 0, spin }, { x: 24, y: -30 }, bk, 0.15, 0, true);
      ctx.restore(); ctx.globalAlpha = 1;
      ctx.font = font(16); ctx.textAlign = 'center'; ctx.fillStyle = '#f4ecdc'; ctx.fillText(bk.name, cx, 82);
      for (let i = 0; i < BIKES.length; i++) { ctx.fillStyle = i === bi ? '#ffd56b' : this.bikeOpen(i) ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.arc(cx - 32 + i * 16, 102, i === bi ? 4 : 3, 0, TAU); ctx.fill(); }
      for (const b of gb.filter((q) => q.act === 'prev' || q.act === 'next')) {
        glossCircle(b.x + b.w / 2, b.y + b.h / 2, 20);
        const d = b.act === 'next' ? 1 : -1, ax = b.x + b.w / 2, ay = b.y + b.h / 2;
        ctx.fillStyle = '#f4ecdc'; ctx.beginPath(); ctx.moveTo(ax + d * 7, ay); ctx.lineTo(ax - d * 5, ay - 8); ctx.lineTo(ax - d * 5, ay + 8); ctx.closePath(); ctx.fill();
      }
      // The ability.
      const A = ABILITIES[bk.ab];
      ctx.fillStyle = 'rgba(92,225,230,0.1)'; roundRect(30, 270, 340, 50, 8); ctx.fill();
      drawAbilityIcon(54, 295, 16, bk.ab, 1);
      ctx.textAlign = 'left'; ctx.font = font(8); ctx.fillStyle = '#5ce1e6'; ctx.fillText(A.name, 78, 286);
      ctx.font = font(6); ctx.fillStyle = '#d8dde6'; wrapText(A.text, 78, 302, 285, 10);
      const sel = this.upSel < 0, bbtn = gb.find((q) => q.act === 'bike');
      const cur = this.bikeIdx() === bi;
      bigButton(bbtn, own ? (cur ? 'RIDING' : 'RIDE THIS BIKE') : 'BUY', own ? (cur ? '#b8e65c' : '#5ce1e6') : sv.coins >= bk.price ? '#ffd56b' : '#8a80a8', 10, own ? null : bk.price, mt, sel);
      // Right: stats and upgrades.
      panel(396, 50, 388, 362);
      const t = tuned(bi, up), base = tuned(bi, null);
      ctx.textAlign = 'left';
      bikeStats(t).forEach(([lab, v], j) => {
        const y = 74 + j * 20, b0 = bikeStats(base)[j][1];
        ctx.font = font(6); ctx.fillStyle = '#a39abb'; ctx.fillText(lab, 410, y, 104);
        ctx.fillStyle = 'rgba(255,255,255,0.1)'; roundRect(520, y - 4, 248, 8, 4); ctx.fill();
        ctx.fillStyle = '#b8e65c'; roundRect(520, y - 4, 248 * clamp(v, 0.05, 1), 8, 4); ctx.fill();
        ctx.fillStyle = bk.body; roundRect(520, y - 4, 248 * clamp(b0, 0.05, 1), 8, 4); ctx.fill();
      });
      ctx.font = font(7); ctx.fillStyle = '#f4ecdc'; ctx.fillText('UPGRADES' + (own ? '' : ' (BUY THE BIKE FIRST)'), 410, 168);
      for (const b of gb.filter((q) => q.act === 'up')) {
        const j = b.j, U = UPGRADES[j], lvl = up[j], on = this.upSel === j, max = lvl >= UP_COST.length;
        ctx.fillStyle = on ? 'rgba(255,213,107,0.14)' : 'rgba(255,255,255,0.04)'; roundRect(b.x, b.y, b.w, b.h, 8); ctx.fill();
        if (on) { ctx.strokeStyle = '#ffd56b'; ctx.lineWidth = 2; ctx.stroke(); }
        drawUpIcon(b.x + 18, b.y + b.h / 2, U.key);
        ctx.textAlign = 'left'; ctx.font = font(7); ctx.fillStyle = '#f4ecdc'; ctx.fillText(U.name, b.x + 36, b.y + 14);
        ctx.font = font(5); ctx.fillStyle = '#a39abb'; ctx.fillText(U.text, b.x + 36, b.y + 28, b.w - 126);
        for (let k = 0; k < UP_COST.length; k++) { ctx.fillStyle = k < lvl ? '#b8e65c' : 'rgba(255,255,255,0.15)'; roundRect(b.x + 214 + k * 16, b.y + 9, 12, 8, 2); ctx.fill(); }
        const cost = max ? null : UP_COST[lvl], afford = !max && own && sv.coins >= cost;
        ctx.fillStyle = max ? 'rgba(184,230,92,0.2)' : afford ? '#ffd56b' : 'rgba(255,255,255,0.12)'; roundRect(b.x + b.w - 84, b.y + 8, 76, 26, 6); ctx.fill();
        ctx.textAlign = 'center'; ctx.font = font(7);
        if (max) { ctx.fillStyle = '#b8e65c'; ctx.fillText('MAX', b.x + b.w - 46, b.y + 22); }
        else { ctx.fillStyle = afford ? '#13101c' : '#a39abb'; ctx.fillText(String(cost), b.x + b.w - 50, b.y + 22); drawCoinIcon(b.x + b.w - 22, b.y + 21, 6); }
      }
      ctx.textAlign = 'center'; ctx.font = font(6); ctx.fillStyle = '#a39abb';
      ctx.fillText(this.touchy ? 'TAP TO BUY · EARN COINS BY RIDING' : '← → BIKE · ↑ ↓ UPGRADE · ENTER BUY · M BACK', W / 2, H - 14);
      this.drawToast();
      if (this.sideways()) turnPhone();
    },
    drawBanner() {
      const b = this.ban;
      if (!b) return;
      ctx.font = font(b.size);
      const band = b.size * (b.sub ? 3.9 : 2.8), bw = ctx.measureText(b.text).width + 120, sk = band * 0.35;
      const t = b.t, out = t - 0.45 - b.hold, x0 = W + bw / 2 + sk, x2 = -bw / 2 - sk;
      let x = W / 2;
      if (t < 0.45) { const u = t / 0.45 - 1, k = 1.7; x = x0 + (W / 2 - x0) * (1 + u * u * ((k + 1) * u + k)); }
      else if (out > 0) { const u = Math.min(1, out / 0.32); x = W / 2 + (x2 - W / 2) * u * u * u; }
      ctx.save(); ctx.translate(x, b.y);
      const plate = (dy, grow) => { ctx.beginPath(); ctx.moveTo(-bw / 2 + sk - grow, -band / 2 - grow + dy); ctx.lineTo(bw / 2 + sk + grow, -band / 2 - grow + dy); ctx.lineTo(bw / 2 - sk + grow, band / 2 + grow + dy); ctx.lineTo(-bw / 2 - sk - grow, band / 2 + grow + dy); ctx.closePath(); };
      ctx.lineJoin = 'round';
      plate(5, 0); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
      plate(0, 3); ctx.fillStyle = '#0b0918'; ctx.fill();
      plate(0, 0); ctx.fillStyle = b.color; ctx.fill();
      plate(0, -3); const g = ctx.createLinearGradient(0, -band / 2, 0, band / 2); g.addColorStop(0, '#4a52a8'); g.addColorStop(1, '#1f2257'); ctx.fillStyle = g; ctx.fill();
      ctx.save(); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(-bw, -band / 2, bw * 2, band * 0.36); ctx.restore();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const ty = b.sub ? -b.size * 0.42 : 1;
      ctx.lineWidth = 7; ctx.strokeStyle = '#0b0918'; ctx.strokeText(b.text, 0, ty + 2); ctx.strokeText(b.text, 0, ty);
      ctx.fillStyle = b.color; ctx.fillText(b.text, 0, ty);
      if (b.sub) { ctx.font = font(Math.round(b.size * 0.45)); ctx.lineWidth = 4; ctx.strokeText(b.sub, 0, b.size * 0.95); ctx.fillStyle = '#f4ecdc'; ctx.fillText(b.sub, 0, b.size * 0.95); }
      ctx.restore();
    },
    drawToast() {
      const tt = this.toast;
      if (!tt) return;
      const a = tt.t < 1.4 ? 1 : clamp((1.8 - tt.t) / 0.4, 0, 1), y = H - 30 - Math.min(1, tt.t * 8) * 10;
      ctx.save(); ctx.globalAlpha = a; ctx.font = font(12); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(tt.text).width + 40;
      glossBox(W / 2 - w / 2, y - 20, w, 40, 14, undefined, undefined, rgba(tt.color, 0.7));
      ctx.fillStyle = tt.color; ctx.fillText(tt.text, W / 2, y + 1);
      ctx.restore();
    },
  };

  /* ---------- Moving traps ---------- */
  function sawPos(s, t) { const k = Math.sin(TAU * (t / s.period + s.phase)); return { x: s.x + s.mx * k, y: s.y + s.my * k }; }
  function macePos(m, t) { const a = m.amp * Math.sin(TAU * (t / m.period + m.phase)); return { x: m.x + Math.sin(a) * m.len, y: m.y + Math.cos(a) * m.len, a }; }
  const crusherPhase = (c, t) => ((t / c.period + c.phase) % 1 + 1) % 1;
  // A crusher waits up, slams down, waits, and slowly rises again. Returns the y of its bottom edge.
  function crusherY(c, t) {
    const p = crusherPhase(c, t);
    let up;
    if (p < 0.4) up = 1; else if (p < 0.48) up = 1 - (p - 0.4) / 0.08; else if (p < 0.68) up = 0; else up = (p - 0.68) / 0.32;
    return c.ground - 4 - up * c.rise;
  }

  /* ---------- Drawing helpers ---------- */
  const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  // Lighter (f > 0, towards white) or darker (f < 0, towards black).
  const shade = (h, f) => { const c = hexRgb(h), m = f < 0 ? 0 : 255, a = Math.abs(f); return 'rgb(' + c.map((v) => Math.round(v + (m - v) * a)).join(',') + ')'; };
  const rgba = (h, a) => 'rgba(' + hexRgb(h).join(',') + ',' + a + ')';
  function line(x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  // A glossy cartoon box: a drop shadow, a rich gradient face, a dark outline and a shine on top.
  function glossBox(x, y, w, h, r, c1, c2, rim) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; roundRect(x + 1, y + 3, w, h, r); ctx.fill();
    const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, c1 || 'rgba(70,76,160,0.94)'); g.addColorStop(1, c2 || 'rgba(30,32,82,0.94)');
    ctx.fillStyle = g; roundRect(x, y, w, h, r); ctx.fill();
    ctx.strokeStyle = '#0b0918'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.strokeStyle = rim || 'rgba(255,255,255,0.2)'; ctx.lineWidth = 1.5; roundRect(x + 2.5, y + 2.5, w - 5, h - 5, Math.max(1, r - 2.5)); ctx.stroke();
    const gh = Math.min(h * 0.42, 22);
    if (gh > 4) { const s = ctx.createLinearGradient(0, y + 3, 0, y + 3 + gh); s.addColorStop(0, 'rgba(255,255,255,0.22)'); s.addColorStop(1, 'rgba(255,255,255,0.02)'); ctx.fillStyle = s; roundRect(x + 4, y + 3, w - 8, gh, Math.max(1, Math.min(r - 3, gh / 2))); ctx.fill(); }
  }
  function glossCircle(x, y, r, c1, c2) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.arc(x + 1, y + 3, r, 0, TAU); ctx.fill();
    const g = ctx.createLinearGradient(0, y - r, 0, y + r); g.addColorStop(0, c1 || 'rgba(70,76,160,0.94)'); g.addColorStop(1, c2 || 'rgba(30,32,82,0.94)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#0b0918'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r - 2.5, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.beginPath(); ctx.ellipse(x, y - r * 0.45, r * 0.62, r * 0.36, 0, 0, TAU); ctx.fill();
  }
  function panel(x, y, w, h) { glossBox(x, y, w, h, 12); }
  function chip(x, y, text, color) {
    ctx.font = font(7); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 18;
    glossBox(x - w / 2, y - 9, w, 18, 9);
    ctx.fillStyle = color; ctx.fillText(text, x, y + 1);
  }
  function arrowHead(x, y, a, s) { ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * s, y + Math.sin(a) * s); ctx.lineTo(x + Math.cos(a + 2.4) * s, y + Math.sin(a + 2.4) * s); ctx.lineTo(x + Math.cos(a - 2.4) * s, y + Math.sin(a - 2.4) * s); ctx.closePath(); ctx.fill(); }
  function tileRect(i) { const c = i % 5, r = Math.floor(i / 5), w = 140, h = 64, gx = 10; return { x: W / 2 - (5 * w + 4 * gx) / 2 + c * (w + gx), y: 52 + r * (h + 8), w, h }; }
  function drawLock(x, y) {
    ctx.strokeStyle = '#8a80a8'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y - 6, 9, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#8a80a8'; roundRect(x - 13, y - 6, 26, 22, 4); ctx.fill();
    ctx.fillStyle = '#211b31'; ctx.fillRect(x - 2, y + 1, 4, 8);
  }
  function turnPhone() {
    ctx.fillStyle = 'rgba(13,10,21,0.92)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffd56b'; ctx.font = font(22); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('TURN YOUR PHONE', W / 2, H / 2 - 20); ctx.fillText('SIDEWAYS ↻', W / 2, H / 2 + 22);
  }
  // Has this level got a saved ghost? (Read once per level and kept.)
  const ghostFlags = {};
  function loadGhostFlag(i) { if (!(i in ghostFlags) || Date.now() - (ghostFlags[i].at || 0) > 3000) ghostFlags[i] = { v: !!loadGhost(i), at: Date.now() }; return ghostFlags[i].v; }
  let gcv = null;
  function ghostCanvas() {
    if (!gcv && typeof document !== 'undefined' && document.createElement) { gcv = document.createElement('canvas'); gcv.width = 320; gcv.height = 260; }
    return gcv && gcv.getContext ? gcv : null;
  }
  // A canvas pattern drawn at 1 px per world unit, whatever the screen's pixel ratio.
  const patterns = new Map();
  function pattern(key, w, h, paint) {
    const img = Arcade.cached(key, w, h, paint), k = key + img.dpr;
    if (patterns.has(k)) return patterns.get(k);
    const p = ctx.createPattern(img, 'repeat');
    if (p && p.setTransform && typeof DOMMatrix === 'function') p.setTransform(new DOMMatrix().scaleSelf(1 / (img.dpr || 1)));
    patterns.set(k, p);
    return p;
  }
  const vignette = () => Arcade.cached('fr-vig', W, H, (g) => {
    const v = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.62);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.38)');
    g.fillStyle = v; g.fillRect(0, 0, W, H);
  });

  /* ---------- The sky and the far-away land ---------- */
  const SPAN = 1200, LH = 320;
  function skyArt(th) {
    return Arcade.cached('fr-sky-' + th.sky.join() + th.deco, W, H, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, th.sky[0]); gr.addColorStop(0.55, th.sky[1]); gr.addColorStop(1, th.sky[2]);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      const r = rng(5);
      if (th.night) {
        for (let i = 0; i < 140; i++) {
          const x = r() * W, y = r() * H * 0.6, s = r() < 0.12 ? 2 : 1;
          g.fillStyle = 'rgba(255,255,255,' + (0.25 + r() * 0.6) * (1 - y / (H * 0.6)) + ')'; g.fillRect(x, y, s, s);
        }
      }
      if (th.sun) {
        const sx = 610, sy = th.night ? 80 : 92;
        const glow = g.createRadialGradient(sx, sy, 10, sx, sy, th.night ? 120 : 190);
        glow.addColorStop(0, rgba(th.sun, th.night ? 0.35 : 0.55)); glow.addColorStop(1, rgba(th.sun, 0));
        g.fillStyle = glow; g.fillRect(0, 0, W, H);
        g.fillStyle = th.sun; g.beginPath(); g.arc(sx, sy, th.night ? 26 : 34, 0, TAU); g.fill();
        if (th.night) { g.fillStyle = 'rgba(0,0,0,0.08)'; for (const [a, b, c] of [[-8, -6, 6], [7, 5, 4], [-4, 10, 3]]) { g.beginPath(); g.arc(sx + a, sy + b, c, 0, TAU); g.fill(); } }
        else { g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(sx, sy, 26, 0, TAU); g.fill(); }
      }
      if (th.deco === 'lava') {
        const h = g.createLinearGradient(0, H * 0.45, 0, H); h.addColorStop(0, 'rgba(255,90,31,0)'); h.addColorStop(1, 'rgba(255,90,31,0.45)');
        g.fillStyle = h; g.fillRect(0, 0, W, H);
      }
      if (th.deco === 'space') {
        // A nebula, the Milky Way and a big blue planet with a ring.
        for (let i = 0; i < 60; i++) { const a = r() * TAU, d = r() * 180; g.fillStyle = 'rgba(' + (r() < 0.5 ? '167,139,250' : '92,160,255') + ',0.035)'; g.beginPath(); g.arc(250 + Math.cos(a) * d * 1.6, 140 + Math.sin(a) * d * 0.5, 30 + r() * 50, 0, TAU); g.fill(); }
        for (let i = 0; i < 260; i++) { const u = r(); g.fillStyle = 'rgba(255,255,255,' + (0.15 + r() * 0.5) + ')'; g.fillRect(u * W, 60 + u * 140 + (r() - 0.5) * 70, 1, 1); }
        const px = 620, py = 120, pr = 62;
        const at = g.createRadialGradient(px, py, pr, px, py, pr + 26); at.addColorStop(0, 'rgba(120,180,255,0.45)'); at.addColorStop(1, 'rgba(120,180,255,0)');
        g.fillStyle = at; g.beginPath(); g.arc(px, py, pr + 26, 0, TAU); g.fill();
        const pg = g.createLinearGradient(px - pr, py - pr, px + pr, py + pr); pg.addColorStop(0, '#7ac8ff'); pg.addColorStop(0.5, '#2a6ad0'); pg.addColorStop(1, '#0a1a4a');
        g.fillStyle = pg; g.beginPath(); g.arc(px, py, pr, 0, TAU); g.fill();
        g.save(); g.beginPath(); g.arc(px, py, pr, 0, TAU); g.clip();
        g.fillStyle = 'rgba(120,200,120,0.55)'; for (const [a, b, c] of [[-20, -18, 22], [14, 10, 16], [-6, 30, 12], [30, -26, 10]]) { g.beginPath(); g.ellipse(px + a, py + b, c * 1.4, c, 0.4, 0, TAU); g.fill(); }
        g.fillStyle = 'rgba(255,255,255,0.35)'; for (let k = 0; k < 5; k++) g.fillRect(px - pr, py - 40 + k * 20 + r() * 6, pr * 2, 3);
        g.restore();
        g.strokeStyle = 'rgba(220,200,160,0.7)'; g.lineWidth = 4; g.beginPath(); g.ellipse(px, py, pr * 1.7, pr * 0.32, -0.25, 0.1, Math.PI - 0.1, true); g.stroke();
      }
      if (th.deco === 'factory') {
        const h = g.createLinearGradient(0, H * 0.3, 0, H); h.addColorStop(0, 'rgba(120,90,80,0)'); h.addColorStop(1, 'rgba(150,110,90,0.35)');
        g.fillStyle = h; g.fillRect(0, 0, W, H);
      }
      if (th.deco === 'neon') {
        g.strokeStyle = 'rgba(255,107,154,0.18)'; g.lineWidth = 1;
        for (let y = H * 0.5; y < H; y += 14) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      }
    });
  }
  function cloudArt(tint, v) {
    return Arcade.cached('fr-cloud-' + tint + v, 240, 100, (g) => {
      const r = rng(40 + v * 13), blobs = [];
      const n = 5 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++) blobs.push([30 + (i / (n - 1)) * 180 + (r() - 0.5) * 20, 62 - Math.sin((i / (n - 1)) * Math.PI) * (16 + r() * 18), 16 + r() * 18]);
      g.fillStyle = shade(tint, -0.14);
      for (const [x, y, s] of blobs) { g.beginPath(); g.arc(x, y + 6, s, 0, TAU); g.fill(); }
      g.fillRect(28, 62, 186, 14);
      g.fillStyle = tint;
      for (const [x, y, s] of blobs) { g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,0.35)';
      for (const [x, y, s] of blobs) { g.beginPath(); g.arc(x + s * 0.25, y - s * 0.3, s * 0.55, 0, TAU); g.fill(); }
    });
  }
  // One world's pictures are about 50 MB on an iPad, so only the last two worlds that were on screen are kept.
  // Any other world is painted again when it comes back (on the title screen, the map, in the garage or as a level starts).
  let shown = null;
  const artOf = (th) => ['fr-sky-' + th.sky.join() + th.deco, 'fr-far-' + th.farKind + th.far, 'fr-mid-' + th.midKind + th.mid, 'fr-near-' + th.nearKind + th.near];
  function keepArt(th) {
    if (!shown) shown = LOADER.worlds.map((name) => THEMES[name]);
    if (shown[0] === th) return;
    shown = [th, ...shown.filter((o) => o !== th)].slice(0, 2);
    const keep = shown.flatMap(artOf);
    Arcade.dropLayers((key) => /^fr-(sky|far|mid|near)-/.test(key) && !keep.includes(key));
  }
  function drawBackdrop(th, cam, t) {
    keepArt(th);
    ctx.drawImage(skyArt(th), 0, 0, W, H);
    if (th.night) {
      for (let i = 0; i < 12; i++) {
        const a = 0.5 + 0.5 * Math.sin(t * (1.5 + hash(i) * 2) + i * 3);
        ctx.fillStyle = 'rgba(255,255,255,' + a * 0.9 + ')'; const x = hash(i * 2.3) * W, y = hash(i * 4.1) * H * 0.4;
        ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3);
      }
    }
    const tint = th.deco === 'lava' ? '#4a2228' : th.deco === 'city' ? '#e9a0b8' : th.deco === 'neon' || th.deco === 'space' ? null : th.deco === 'factory' ? '#8a7a80' : th.deco === 'desert' || th.deco === 'quarry' ? '#fff4e4' : '#ffffff';
    if (tint) {
      ctx.globalAlpha = th.deco === 'lava' ? 0.8 : 0.92;
      for (let i = 0; i < 6; i++) {
        const span = W + 400, s = 0.55 + hash(i * 1.7) * 0.6;
        const x = ((hash(i * 9.1) * span - cam.x * (0.02 + s * 0.02) - t * (6 + s * 8)) % span + span) % span - 260;
        const y = 24 + hash(i * 5.3) * 120 - cam.y * 0.015;
        ctx.drawImage(cloudArt(tint, i % 3), x, y, 240 * s, 100 * s);
      }
      ctx.globalAlpha = 1;
    }
    layer(th, 'far', th.farKind, th.far, 0.06, cam, 300 - cam.y * 0.05, 0.4);
    layer(th, 'mid', th.midKind, th.mid, 0.16, cam, 338 - cam.y * 0.1, 0.25);
    layer(th, 'near', th.nearKind, th.near, 0.34, cam, 378 - cam.y * 0.18, 0.12);
  }
  // One far-away layer: a 1200 px strip that repeats, standing on its bottom edge, with mist at its foot.
  let outlineCv = null;
  function layerImg(th, which, kind, color, haze) {
    return Arcade.cached('fr-' + which + '-' + kind + color, SPAN, LH, (g) => {
      paintLayer(g, kind, color, which === 'far' ? 11 : which === 'mid' ? 23 : 37, th);
      // The cartoon outline: a dark copy of the shapes, nudged out a little, behind them.
      if (g.canvas && typeof document !== 'undefined') {
        if (!outlineCv) { outlineCv = document.createElement('canvas'); outlineCv.width = SPAN; outlineCv.height = LH; }
        const g2 = outlineCv.getContext('2d');
        g2.globalCompositeOperation = 'copy'; g2.drawImage(g.canvas, 0, 0); g2.globalCompositeOperation = 'source-in'; g2.fillStyle = shade(color, which === 'far' ? -0.3 : -0.5); g2.fillRect(0, 0, SPAN, LH);
        g.globalCompositeOperation = 'destination-over';
        const o = which === 'far' ? 1.5 : 2.5;
        for (const [dx, dy] of [[0, -o], [-o, 0], [o, 0]]) g.drawImage(outlineCv, dx, dy);
        g.globalCompositeOperation = 'source-over';
      }
      mist(g, th, haze);
    });
  }
  function layer(th, which, kind, color, k, cam, bottom, haze) {
    const img = layerImg(th, which, kind, color, haze);
    const off = -(((cam.x * k) % SPAN) + SPAN) % SPAN, y = Math.round(bottom - LH);
    for (let x = off; x < W; x += SPAN) ctx.drawImage(img, Math.round(x), y, SPAN, LH);
    if (y + LH < H) { ctx.fillStyle = mixed(color, th.sky[2], haze * 0.6); ctx.fillRect(0, y + LH - 1, W, H - y - LH + 1); }
  }
  // Mist at the foot of a layer, painted into its picture once.
  function mist(g, th, haze) {
    g.globalCompositeOperation = 'source-atop';
    const m = g.createLinearGradient(0, LH - 110, 0, LH);
    m.addColorStop(0, rgba(th.sky[2], 0)); m.addColorStop(1, rgba(th.sky[2], haze * 0.6));
    g.fillStyle = m; g.fillRect(0, LH - 110, SPAN, 110);
    g.globalCompositeOperation = 'source-over';
  }
  const mixed = (a, b, u) => { const x = hexRgb(a), y = hexRgb(b); return 'rgb(' + x.map((v, i) => Math.round(v + (y[i] - v) * u)).join(',') + ')'; };
  // Paints the shapes of one layer.
  function paintLayer(g, kind, color, seed, th) {
    const r = rng(seed), B = LH, dark = shade(color, -0.18), lite = shade(color, 0.14);
    // Draws a shape three times so the strip joins up when it repeats.
    const thrice = (fn) => { for (const o of [-SPAN, 0, SPAN]) { g.save(); g.translate(o, 0); fn(); g.restore(); } };
    const wave = (base, amps, col = color) => {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, B);
      for (let x = 0; x <= SPAN; x += 8) { let y = 0; for (const [a, f, p] of amps) y += a * Math.sin((x / SPAN) * TAU * f + p); g.lineTo(x, B - base - y); }
      g.lineTo(SPAN, B); g.closePath(); g.fill();
    };
    const tri = (pts, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fill(); };
    const pine = (x, base, h, w, snow) => {
      g.fillStyle = dark; g.fillRect(x - 2, base - h * 0.2, 4, h * 0.2);
      for (let i = 0; i < 3; i++) {
        const ty = base - h * 0.15 - i * h * 0.25, tw = w * (1 - i * 0.22);
        tri([x - tw / 2, ty, x, ty - h * 0.42, x + tw / 2, ty], color);
        tri([x, ty - h * 0.42, x + tw / 2, ty, x, ty], lite);
        if (snow) tri([x - tw * 0.22, ty - h * 0.25, x, ty - h * 0.42, x + tw * 0.22, ty - h * 0.25], '#ffffff');
      }
    };
    const windows = (x, y, w, h, on, col) => {
      for (let wy = y + 8; wy < y + h - 10; wy += 11) for (let wx = x + 5; wx < x + w - 6; wx += 9) if (r() < on) { g.fillStyle = col[Math.floor(r() * col.length)]; g.fillRect(wx, wy, 4, 6); }
    };
    if (kind === 'mountains' || kind === 'volcano') {
      const peaks = [];
      if (kind === 'volcano') peaks.push([SPAN * 0.35, 250, 330]);
      for (let x = 0; x < SPAN;) { const w = 160 + r() * 180, h = (kind === 'volcano' ? 60 : 110) + r() * 140; if (kind !== 'volcano' || Math.abs(x - SPAN * 0.35) > 260) peaks.push([x + w / 2, h, w]); x += w * 0.7; }
      thrice(() => {
        g.fillStyle = color; g.fillRect(0, B - 50, SPAN, 50);
        for (const [px, h, w] of peaks) {
          const top = B - 50 - h, crater = kind === 'volcano' && h > 200;
          const tl = crater ? px - 34 : px, tr = crater ? px + 34 : px;
          tri([px - w * 0.75, B - 40, tl, top, tr, top, px + w * 0.75, B - 40], color);
          tri([px - w * 0.75, B - 40, tl, top, px - w * 0.1, B - 40], dark);
          g.strokeStyle = shade(color, -0.1); g.lineWidth = 2;
          for (let i = 0; i < 3; i++) { const a = r(); g.beginPath(); g.moveTo(px + (a - 0.5) * 20, top + 20); g.lineTo(px + (a - 0.5) * w * 0.8, B - 50); g.stroke(); }
          if (crater) {
            g.fillStyle = '#ff7a2a'; g.beginPath(); g.ellipse(px, top + 2, 34, 6, 0, 0, TAU); g.fill();
            g.strokeStyle = 'rgba(255,122,42,0.7)'; g.lineWidth = 4;
            for (const d of [-18, 6, 22]) { g.beginPath(); g.moveTo(px + d, top + 4); g.quadraticCurveTo(px + d * 2, top + 60, px + d * 3.2, top + 140); g.stroke(); }
            g.fillStyle = 'rgba(40,20,24,0.55)';
            for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(px - 10 + i * 9 + r() * 10, top - 20 - i * 18, 16 + i * 4, 0, TAU); g.fill(); }
          } else if (kind === 'mountains' && h > 150) {
            const sl = h * 0.28;
            g.fillStyle = '#ffffff';
            g.beginPath(); g.moveTo(px, top); g.lineTo(px + w * 0.75 * sl / (h + 10), top + sl);
            for (let i = 4; i >= -4; i--) g.lineTo(px + (i / 4) * w * 0.75 * sl / (h + 10) * 0.9, top + sl - (i % 2 ? 6 : 0) - r() * 6);
            g.closePath(); g.fill();
            g.fillStyle = 'rgba(160,180,210,0.6)'; g.beginPath(); g.moveTo(px, top); g.lineTo(px - w * 0.75 * sl / (h + 10), top + sl); g.lineTo(px - 4, top + sl * 0.8); g.closePath(); g.fill();
          }
        }
      });
    } else if (kind === 'hills' || kind === 'dunes') {
      wave(70, [[34, 2, 0], [22, 5, 1.3], [10, 9, 0.4]]);
      wave(40, [[24, 3, 2.1], [14, 7, 0.2]], dark);
      g.strokeStyle = lite; g.lineWidth = 2;
      for (let i = 0; i < 40; i++) { const x = r() * SPAN, y = B - 20 - r() * 50; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 20, y - 6, x + 44, y); g.stroke(); }
      if (kind === 'hills') { for (let i = 0; i < 26; i++) { const x = r() * SPAN, y = B - 60 - r() * 30; g.fillStyle = dark; g.beginPath(); g.arc(x, y, 5 + r() * 6, 0, TAU); g.fill(); } }
    } else if (kind === 'trees') {
      wave(46, [[14, 3, 0.4], [8, 8, 1]]);
      thrice(() => {
        for (let x = 0; x < SPAN; x += 40 + r() * 70) {
          const h = 60 + r() * 70, s = 22 + r() * 16, y = B - 46 - 10;
          g.fillStyle = dark; g.fillRect(x - 3, y - h * 0.5, 6, h * 0.5 + 10);
          g.fillStyle = color; for (const [a, b, c] of [[0, -h, 1], [-s * 0.6, -h * 0.75, 0.8], [s * 0.6, -h * 0.72, 0.8]]) { g.beginPath(); g.arc(x + a, y + b, s * c, 0, TAU); g.fill(); }
          g.fillStyle = lite; g.beginPath(); g.arc(x + s * 0.3, y - h - s * 0.25, s * 0.55, 0, TAU); g.fill();
        }
      });
    } else if (kind === 'pines' || kind === 'bigpines' || kind === 'snowpines') {
      const big = kind !== 'pines', snow = kind === 'snowpines' || th.deco === 'snow';
      wave(big ? 40 : 60, [[10, 3, 0], [6, 7, 2]]);
      thrice(() => { for (let x = 0; x < SPAN; x += (big ? 34 : 16) + r() * (big ? 50 : 18)) pine(x, B - (big ? 36 : 56), (big ? 120 : 60) + r() * (big ? 110 : 60), (big ? 50 : 26) + r() * 14, snow); });
    } else if (kind === 'mesas' || kind === 'hoodoos') {
      g.fillStyle = color; g.fillRect(0, B - 60, SPAN, 60);
      thrice(() => {
        for (let x = 0; x < SPAN;) {
          const w = kind === 'mesas' ? 90 + r() * 200 : 26 + r() * 30, h = kind === 'mesas' ? 50 + r() * 120 : 80 + r() * 140;
          tri([x, B - 58, x + w * 0.08, B - 58 - h, x + w * 0.92, B - 58 - h, x + w, B - 58], color);
          tri([x, B - 58, x + w * 0.08, B - 58 - h, x + w * 0.3, B - 58 - h, x + w * 0.25, B - 58], dark);
          g.fillStyle = lite; g.fillRect(x + w * 0.08, B - 58 - h, w * 0.84, 4);
          g.fillStyle = 'rgba(0,0,0,0.08)'; for (let s = B - 58 - h + 16; s < B - 60; s += 14 + r() * 10) g.fillRect(x + 4, s, w - 8, 3);
          if (kind === 'hoodoos') { g.fillStyle = dark; g.beginPath(); g.ellipse(x + w / 2, B - 60 - h, w * 0.75, 12, 0, 0, TAU); g.fill(); }
          x += w + (kind === 'mesas' ? 40 + r() * 140 : 30 + r() * 90);
        }
      });
    } else if (kind === 'arches') {
      wave(30, [[10, 3, 0.4]]);
      thrice(() => {
        for (let x = 40; x < SPAN; x += 300 + r() * 200) {
          const w = 120 + r() * 60, h = 110 + r() * 50, y = B - 30;
          g.fillStyle = color; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 6, y - h); g.quadraticCurveTo(x + w / 2, y - h - 30, x + w - 6, y - h); g.lineTo(x + w, y);
          g.lineTo(x + w - 26, y); g.lineTo(x + w - 30, y - h + 50); g.quadraticCurveTo(x + w / 2, y - h + 10, x + 30, y - h + 50); g.lineTo(x + 26, y); g.closePath(); g.fill();
          g.fillStyle = dark; g.fillRect(x, y - h + 20, 10, h - 20);
          g.fillStyle = 'rgba(0,0,0,0.1)'; for (let s = y - h; s < y; s += 16) g.fillRect(x, s, w, 3);
        }
        for (let x = 0; x < SPAN; x += 120 + r() * 160) { const s = 14 + r() * 20; tri([x - s, B - 30, x - s * 0.3, B - 30 - s * 1.4, x + s * 0.5, B - 30 - s, x + s, B - 30], dark); }
      });
    } else if (kind === 'rocks' || kind === 'spires') {
      wave(kind === 'rocks' ? 60 : 30, [[18, 3, 0.5], [12, 7, 2]]);
      thrice(() => {
        for (let x = 0; x < SPAN; x += (kind === 'rocks' ? 60 : 90) + r() * 110) {
          const h = kind === 'rocks' ? 40 + r() * 60 : 90 + r() * 140, w = kind === 'rocks' ? 60 + r() * 50 : 30 + r() * 30, y = B - (kind === 'rocks' ? 60 : 28);
          tri([x, y + 10, x + w * 0.3, y - h, x + w * 0.55, y - h * 0.8, x + w, y + 10], color);
          tri([x, y + 10, x + w * 0.3, y - h, x + w * 0.35, y + 10], dark);
          if (th.deco === 'lava') { g.strokeStyle = 'rgba(255,122,42,0.75)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + w * 0.35, y - h * 0.6); g.lineTo(x + w * 0.45, y - h * 0.3); g.lineTo(x + w * 0.4, y); g.stroke(); }
        }
      });
    } else if (kind === 'cranes') {
      g.fillStyle = shade(th.sky[2], -0.2); g.fillRect(0, B - 40, SPAN, 40);
      g.fillStyle = 'rgba(255,255,255,0.35)'; for (let i = 0; i < 50; i++) g.fillRect(r() * SPAN, B - 36 + r() * 30, 14 + r() * 30, 1.5);
      thrice(() => {
        for (let x = 60; x < SPAN; x += 260 + r() * 120) {
          const h = 180 + r() * 60;
          g.fillStyle = color; g.fillRect(x, B - 40 - h, 8, h); g.fillRect(x + 50, B - 40 - h, 8, h);
          g.strokeStyle = color; g.lineWidth = 2;
          for (let y = B - 40 - h; y < B - 50; y += 24) { g.beginPath(); g.moveTo(x + 4, y); g.lineTo(x + 54, y + 24); g.moveTo(x + 54, y); g.lineTo(x + 4, y + 24); g.stroke(); }
          g.fillRect(x - 80, B - 40 - h - 10, 220, 10); g.fillRect(x - 6, B - 40 - h - 26, 70, 18);
          g.fillRect(x + 100, B - 40 - h, 2, 70); g.fillRect(x + 92, B - 40 - h + 70, 18, 12);
          g.fillStyle = '#ff5a4a'; g.fillRect(x + 136, B - 40 - h - 12, 4, 4);
        }
      });
    } else if (kind === 'ships') {
      g.fillStyle = shade(th.sky[2], -0.28); g.fillRect(0, B - 30, SPAN, 30);
      thrice(() => {
        for (let x = 30; x < SPAN; x += 420 + r() * 200) {
          const w = 260 + r() * 80, y = B - 30;
          tri([x, y - 34, x + w, y - 34, x + w - 24, y + 4, x + 18, y + 4], color);
          g.fillStyle = dark; g.fillRect(x + 10, y - 12, w - 30, 6);
          const cols = ['#c2513b', '#3b7fc2', '#d9a13b', '#3ba174', '#7a5bc2'];
          for (let cx = x + 50; cx < x + w - 30; cx += 26) for (let k = 0; k < 1 + Math.floor(r() * 3); k++) { g.fillStyle = shade(cols[Math.floor(r() * 5)], 0.25); g.fillRect(cx, y - 34 - (k + 1) * 14, 24, 13); }
          g.fillStyle = lite; g.fillRect(x + 14, y - 80, 30, 46); g.fillStyle = dark; g.fillRect(x + 18, y - 74, 22, 5);
        }
      });
    } else if (kind === 'containers') {
      g.fillStyle = color; g.fillRect(0, B - 40, SPAN, 40);
      const cols = ['#c2513b', '#3b7fc2', '#d9a13b', '#3ba174', '#7a5bc2', '#c27a3b'];
      for (let x = 0; x < SPAN; x += 120) {
        const rows = 1 + Math.floor(r() * 4);
        for (let k = 0; k < rows; k++) {
          const c = shade(cols[Math.floor(r() * cols.length)], -0.25), y = B - 40 - (k + 1) * 34;
          g.fillStyle = c; g.fillRect(x + 2, y, 116, 32);
          g.fillStyle = 'rgba(0,0,0,0.18)'; for (let s = x + 8; s < x + 114; s += 7) g.fillRect(s, y + 3, 2, 26);
          g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + 2, y, 116, 3);
        }
      }
    } else if (kind === 'towers' || kind === 'buildings' || kind === 'citynear' || kind === 'neonmid' || kind === 'neon') {
      const tall = kind === 'towers' ? 1 : kind === 'buildings' || kind === 'neonmid' ? 0.6 : 0.42;
      const neon = kind === 'neonmid' || kind === 'neon';
      g.fillStyle = color; g.fillRect(0, B - 30, SPAN, 30);
      for (let x = 0; x < SPAN;) {
        const w = 40 + r() * 70, h = (90 + r() * 170) * tall + 40;
        g.fillStyle = color; g.fillRect(x, B - h, w, h);
        g.fillStyle = dark; g.fillRect(x + w - 6, B - h, 6, h);
        if (r() < 0.4) { g.fillStyle = color; g.fillRect(x + w / 2 - 2, B - h - 26, 3, 26); g.fillStyle = '#ff5a4a'; g.fillRect(x + w / 2 - 3, B - h - 28, 5, 4); }
        if (!neon && kind !== 'towers' && r() < 0.35) { g.fillStyle = dark; g.fillRect(x + 8, B - h - 18, 16, 14); g.fillRect(x + 10, B - h - 4, 2, 4); g.fillRect(x + 20, B - h - 4, 2, 4); }
        if (neon) {
          const nc = r() < 0.5 ? '#ff6b9a' : '#5ce1e6';
          g.strokeStyle = rgba(nc, 0.25); g.lineWidth = 6; g.strokeRect(x + 2, B - h + 2, w - 4, h);
          g.strokeStyle = nc; g.lineWidth = 1.5; g.strokeRect(x + 2, B - h + 2, w - 4, h);
          windows(x, B - h, w, h, 0.25, [rgba(nc, 0.7), 'rgba(255,255,255,0.4)']);
          if (r() < 0.5) { g.fillStyle = nc; g.fillRect(x + 6, B - h + 14, w - 12, 5); }
        } else windows(x, B - h, w, h, kind === 'citynear' ? 0.5 : 0.4, ['rgba(255,214,120,0.75)', 'rgba(255,190,90,0.6)', 'rgba(170,200,255,0.45)']);
        x += w + 2 + r() * 14;
      }
    } else if (kind === 'chimneys') {
      g.fillStyle = color; g.fillRect(0, B - 50, SPAN, 50);
      thrice(() => {
        for (let x = 30; x < SPAN; x += 150 + r() * 170) {
          const h = 150 + r() * 120, w = 22 + r() * 14;
          tri([x, B - 50, x + 4, B - 50 - h, x + w - 4, B - 50 - h, x + w, B - 50], color);
          g.fillStyle = dark; g.fillRect(x + w * 0.62, B - 50 - h, w * 0.3, h);
          g.fillStyle = '#c2513b'; g.globalAlpha = 0.55; for (let k = 0; k < 2; k++) g.fillRect(x + 3, B - 50 - h + 12 + k * 16, w - 6, 6); g.globalAlpha = 1;
          g.fillStyle = 'rgba(80,70,78,0.45)';
          for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(x + w / 2 + k * 10 + r() * 6, B - 58 - h - k * 16, 10 + k * 4, 0, TAU); g.fill(); }
          const bw = 80 + r() * 120; g.fillStyle = color; g.fillRect(x + w + 10, B - 50 - 40 - r() * 50, bw, 100);
        }
      });
    } else if (kind === 'factory') {
      g.fillStyle = color; g.fillRect(0, B - 40, SPAN, 40);
      for (let x = 0; x < SPAN;) {
        const w = 120 + r() * 120, h = 70 + r() * 80;
        g.fillStyle = color; g.fillRect(x, B - 40 - h, w, h + 40);
        // Saw-tooth roof with lit windows.
        const n = Math.max(2, Math.round(w / 40));
        for (let k = 0; k < n; k++) {
          const sx = x + k * w / n, sw = w / n;
          tri([sx, B - 40 - h, sx + sw, B - 40 - h, sx + sw, B - 40 - h - 26], color);
          g.fillStyle = 'rgba(255,200,120,0.55)'; g.beginPath(); g.moveTo(sx + sw - 3, B - 40 - h - 22); g.lineTo(sx + sw - 3, B - 42 - h); g.lineTo(sx + sw * 0.35, B - 42 - h); g.closePath(); g.fill();
        }
        g.fillStyle = dark; g.fillRect(x + w - 8, B - 40 - h, 8, h + 40);
        for (let wy = B - 40 - h + 16; wy < B - 50; wy += 22) for (let wx = x + 10; wx < x + w - 20; wx += 20) if (r() < 0.6) { g.fillStyle = r() < 0.5 ? 'rgba(255,190,110,0.7)' : 'rgba(255,230,170,0.45)'; g.fillRect(wx, wy, 12, 10); }
        if (r() < 0.5) { g.fillStyle = dark; g.fillRect(x + w * 0.3, B - 40 - h - 70, 14, 70); }
        x += w + 10 + r() * 40;
      }
    } else if (kind === 'pipes') {
      g.fillStyle = color; g.fillRect(0, B - 30, SPAN, 30);
      thrice(() => {
        for (let x = 0; x < SPAN; x += 200 + r() * 160) {
          const h = 60 + r() * 50, w = 70 + r() * 40;
          g.fillStyle = color; roundRectG(g, x, B - 30 - h, w, h + 30, 10); g.fill();
          g.fillStyle = lite; g.fillRect(x + 8, B - 30 - h + 6, 6, h);
          g.fillStyle = dark; for (let k = 0; k < 3; k++) g.fillRect(x, B - 30 - h + 14 + k * 24, w, 4);
          g.fillStyle = '#ffd23a'; g.fillRect(x + w / 2 - 12, B - 30 - h / 2, 24, 8);
        }
        g.strokeStyle = color; g.lineWidth = 12;
        for (let k = 0; k < 3; k++) { const y = B - 50 - k * 34 - r() * 20; g.beginPath(); g.moveTo(0, y); g.lineTo(SPAN, y); g.stroke(); }
        g.strokeStyle = lite; g.lineWidth = 2;
        for (let x = 0; x < SPAN; x += 90) { g.beginPath(); g.moveTo(x, B - 30); g.lineTo(x, B - 150); g.stroke(); }
      });
    } else if (kind === 'planet') {
      // A grey moon's horizon with craters.
      wave(40, [[10, 2, 0.3], [6, 5, 1.2]]);
      g.fillStyle = dark;
      for (let i = 0; i < 26; i++) { const x = r() * SPAN, y = B - 14 - r() * 40, w = 10 + r() * 30; g.beginPath(); g.ellipse(x, y, w, w * 0.25, 0, 0, TAU); g.fill(); }
      g.fillStyle = lite; for (let i = 0; i < 26; i++) { const x = r() * SPAN, y = B - 12 - r() * 40, w = 8 + r() * 20; g.beginPath(); g.ellipse(x, y - 2, w, w * 0.12, 0, Math.PI, TAU); g.fill(); }
    } else if (kind === 'station' || kind === 'trusses') {
      const near = kind === 'trusses';
      if (!near) { g.fillStyle = color; g.fillRect(0, B - 30, SPAN, 30); }
      thrice(() => {
        for (let x = 20; x < SPAN; x += near ? 160 + r() * 140 : 240 + r() * 160) {
          if (near) {
            const h = 90 + r() * 130;
            g.strokeStyle = color; g.lineWidth = 4; g.strokeRect(x, B - h, 26, h);
            for (let y = B - h; y < B - 26; y += 26) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 26, y + 26); g.moveTo(x + 26, y); g.lineTo(x, y + 26); g.stroke(); }
            g.fillStyle = '#ff5a4a'; g.fillRect(x + 10, B - h - 6, 6, 6);
            if (r() < 0.6) { g.fillStyle = shade(color, 0.2); g.fillRect(x - 40, B - h + 20, 106, 30); g.fillStyle = 'rgba(92,140,255,0.6)'; for (let k = 0; k < 4; k++) g.fillRect(x - 36 + k * 26, B - h + 24, 22, 22); }
          } else {
            const w = 120 + r() * 90, h = 50 + r() * 40, y = B - 60 - r() * 60;
            g.fillStyle = color; roundRectG(g, x, y - h, w, h, h / 2); g.fill();
            g.fillStyle = dark; g.fillRect(x + 10, y - 8, w - 20, 6);
            g.fillStyle = 'rgba(160,220,255,0.7)'; for (let wx = x + 20; wx < x + w - 20; wx += 18) { g.beginPath(); g.arc(wx, y - h / 2, 4, 0, TAU); g.fill(); }
            g.fillStyle = color; g.fillRect(x + w / 2 - 4, y, 8, B - y);
            // Solar panels.
            g.fillStyle = '#2a4a9a'; g.fillRect(x + w + 6, y - h / 2 - 22, 70, 18); g.fillRect(x + w + 6, y - h / 2 + 4, 70, 18);
            g.strokeStyle = 'rgba(160,200,255,0.5)'; g.lineWidth = 1; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(x + w + 6 + k * 14, y - h / 2 - 22); g.lineTo(x + w + 6 + k * 14, y - h / 2 + 22); g.stroke(); }
            g.fillStyle = color; g.fillRect(x + w, y - h / 2 - 2, 8, 4);
          }
        }
      });
    } else if (kind === 'machines') {
      wave(40, [[8, 3, 0.4]]);
      thrice(() => {
        for (let x = 40; x < SPAN; x += 300 + r() * 160) {
          const y = B - 40;
          g.fillStyle = color; g.fillRect(x, y - 110, 70, 110); g.fillRect(x + 10, y - 140, 20, 30);
          g.fillStyle = dark; g.fillRect(x + 60, y - 110, 10, 110);
          g.strokeStyle = color; g.lineWidth = 8; g.beginPath(); g.moveTo(x + 70, y - 90); g.lineTo(x + 210, y - 20); g.stroke();
          g.lineWidth = 3; for (let k = 0; k < 4; k++) { const px = x + 90 + k * 34, py = y - 80 + k * 17; g.beginPath(); g.moveTo(px, py); g.lineTo(px, y); g.stroke(); }
          tri([x + 190, y, x + 240, y - 50, x + 300, y], dark);
          g.fillStyle = '#ffd23a'; g.fillRect(x + 10, y - 60, 50, 6);
        }
      });
    }
    // Lit from above: a little lighter at the top of the strip, a little darker at its foot.
    g.globalCompositeOperation = 'source-atop';
    const sh = g.createLinearGradient(0, 0, 0, B);
    sh.addColorStop(0, 'rgba(255,255,255,0.08)'); sh.addColorStop(1, 'rgba(0,0,0,0.12)');
    g.fillStyle = sh; g.fillRect(0, 0, SPAN, B);
    g.globalCompositeOperation = 'source-over';
  }
  function roundRectG(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  // The loading screen paints the pictures of the world you ride next and of the one before it, so nothing stutters later.
  // One world is about 50 MB on an iPad, so the others wait until you get there (they are painted when they are first drawn).
  // Every world's little tile for the level map is painted here too.
  // Small steps, so the loading bar moves smoothly while the pictures are painted.
  const DONE = Object.keys(loadSave().lv).length;
  const WORLDS = [...new Set(LEVELS.slice(Math.max(0, Math.min(DONE, LEVELS.length - 1) - 1), DONE + 1).map((lv) => lv.theme))];
  const LOADER = { done: false, worlds: WORLDS, steps: Object.keys(THEMES).map((name) => () => tileArt(name)).concat(WORLDS.flatMap((name) => {
    const th = THEMES[name];
    return [() => skyArt(th), () => layerImg(th, 'far', th.farKind, th.far, 0.4), () => layerImg(th, 'mid', th.midKind, th.mid, 0.25), () => layerImg(th, 'near', th.nearKind, th.near, 0.12)];
  })) };
  // The picture on a level's tile on the map.
  function tileArt(theme) {
    const th = THEMES[theme];
    return Arcade.cached('fr-tile-' + theme, 136, 76, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, 76); gr.addColorStop(0, th.sky[0]); gr.addColorStop(1, th.sky[2]);
      g.fillStyle = gr; g.fillRect(0, 0, 136, 76);
      if (th.sun) { g.fillStyle = th.sun; g.beginPath(); g.arc(104, 20, 8, 0, TAU); g.fill(); }
      const strip = (kind, color, seed, y, s) => {
        const c = document.createElement('canvas'); c.width = SPAN; c.height = LH;
        paintLayer(c.getContext('2d'), kind, color, seed, th);
        g.drawImage(c, 200, 0, 136 / s, LH, 0, y - LH * s, 136, LH * s);
      };
      strip(th.farKind, th.far, 11, 52, 0.22);
      strip(th.midKind, th.mid, 23, 62, 0.2);
      g.fillStyle = th.dirt; g.beginPath(); g.moveTo(0, 64); g.quadraticCurveTo(50, 52, 90, 60); g.quadraticCurveTo(115, 64, 136, 56); g.lineTo(136, 76); g.lineTo(0, 76); g.fill();
      g.strokeStyle = th.top; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 64); g.quadraticCurveTo(50, 52, 90, 60); g.quadraticCurveTo(115, 64, 136, 56); g.stroke();
    });
  }

  /* ---------- Weather: things floating in the air, in front of the far land ---------- */
  function makeWeather(kind) {
    const n = { pollen: 36, sand: 60, gulls: 6, leaves: 24, dust: 12, snow: 90, embers: 50, motes: 40, smoke: 26, stardust: 50 }[kind] || 0;
    const ps = [];
    for (let i = 0; i < n; i++) ps.push({ x: fx() * W, y: fx() * H, s: 0.3 + fx() * 0.7, p: fx() * TAU, r: fx() * TAU });
    if (kind === 'gulls') for (const p of ps) { p.y = 30 + fx() * 140; p.s = 0.15 + fx() * 0.3; }
    return { kind, ps, lx: null, ly: null, t: 0 };
  }
  function tickWeather(w, dt, cam) {
    if (!w || !w.ps.length) return;
    if (w.lx === null) { w.lx = cam.x; w.ly = cam.y; }
    const dx = cam.x - w.lx, dy = cam.y - w.ly;
    w.lx = cam.x; w.ly = cam.y; w.t += dt;
    for (const p of w.ps) {
      p.x -= dx * p.s * cam.z; p.y -= dy * p.s * cam.z * (w.kind === 'gulls' ? 0.2 : 1);
      const k = w.kind, s = p.s;
      if (k === 'snow') { p.x += (Math.sin(w.t * 1.3 + p.p) * 20 - 14) * dt; p.y += (30 + 60 * s) * dt; }
      else if (k === 'pollen') { p.x += (10 + Math.sin(w.t + p.p) * 12) * dt; p.y += Math.cos(w.t * 1.4 + p.p) * 10 * dt; }
      else if (k === 'sand') { p.x -= (260 + 360 * s) * dt; p.y += Math.sin(w.t * 3 + p.p) * 20 * dt; }
      else if (k === 'leaves') { p.x -= (40 + 40 * s) * dt; p.y += (36 + 30 * s + Math.sin(w.t * 2 + p.p) * 30) * dt; p.r += (2 + s * 3) * dt; }
      else if (k === 'dust') { p.x -= 22 * dt; p.y -= 4 * dt; }
      else if (k === 'embers') { p.x += Math.sin(w.t * 2 + p.p) * 24 * dt; p.y -= (40 + 70 * s) * dt; }
      else if (k === 'motes') { p.x += Math.sin(w.t * 0.7 + p.p) * 14 * dt; p.y += Math.cos(w.t * 0.5 + p.p) * 10 * dt; }
      else if (k === 'smoke') { p.x -= (16 + 20 * s) * dt; p.y -= (6 + 10 * s) * dt; }
      else if (k === 'stardust') { p.x -= (8 + 30 * s) * dt; }
      else if (k === 'gulls') { p.x -= (30 + 40 * s) * dt; p.y += Math.sin(w.t * 0.8 + p.p) * 6 * dt; }
      const m = 40;
      if (p.x < -m) p.x += W + 2 * m; else if (p.x > W + m) p.x -= W + 2 * m;
      if (k !== 'gulls') { if (p.y < -m) p.y += H + 2 * m; else if (p.y > H + m) p.y -= H + 2 * m; }
    }
  }
  function drawWeather(w, t) {
    if (!w || !w.ps.length) return;
    const k = w.kind;
    for (const p of w.ps) {
      const s = p.s;
      if (k === 'snow') { ctx.fillStyle = 'rgba(255,255,255,' + (0.5 + s * 0.5) + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, 1 + s * 2.6, 0, TAU); ctx.fill(); }
      else if (k === 'pollen') { ctx.fillStyle = 'rgba(255,246,190,' + (0.35 + 0.3 * Math.sin(t * 3 + p.p)) + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, 1 + s * 1.6, 0, TAU); ctx.fill(); }
      else if (k === 'sand') { ctx.strokeStyle = 'rgba(255,226,170,' + (0.15 + s * 0.3) + ')'; ctx.lineWidth = 1 + s; line(p.x, p.y, p.x + 14 + s * 26, p.y - 1); }
      else if (k === 'leaves') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.scale(1, Math.cos(p.r * 1.7));
        ctx.fillStyle = ['#e8963a', '#d9622b', '#c7b93a', '#7fae3f'][Math.floor(p.p * 0.63) % 4];
        ctx.beginPath(); ctx.ellipse(0, 0, 3 + s * 3, 1.5 + s * 1.5, 0, 0, TAU); ctx.fill(); ctx.restore();
      } else if (k === 'dust') { ctx.fillStyle = 'rgba(240,220,190,' + 0.06 * (0.5 + s) + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, 20 + s * 40, 0, TAU); ctx.fill(); }
      else if (k === 'embers') {
        const f = 0.5 + 0.5 * Math.sin(t * 9 + p.p * 5);
        ctx.fillStyle = 'rgba(255,' + Math.round(120 + f * 100) + ',60,' + (0.4 + f * 0.5) + ')'; ctx.fillRect(p.x, p.y, 1 + s * 2.4, 1 + s * 2.4);
      } else if (k === 'motes') {
        ctx.fillStyle = (p.p > Math.PI ? 'rgba(92,225,230,' : 'rgba(255,107,154,') + (0.25 + 0.25 * Math.sin(t * 2 + p.p)) + ')';
        ctx.beginPath(); ctx.arc(p.x, p.y, 1 + s * 2, 0, TAU); ctx.fill();
      } else if (k === 'smoke') {
        ctx.fillStyle = 'rgba(70,62,68,' + 0.07 * (0.5 + s) + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, 18 + s * 36, 0, TAU); ctx.fill();
        if (p.p > 5.5) { ctx.fillStyle = 'rgba(255,190,90,' + (0.5 + 0.5 * Math.sin(t * 12 + p.p * 9)) + ')'; ctx.fillRect(p.x, p.y + 20, 2, 2); }
      } else if (k === 'stardust') {
        ctx.strokeStyle = 'rgba(200,220,255,' + (0.2 + s * 0.4) + ')'; ctx.lineWidth = 1; line(p.x, p.y, p.x + 4 + s * 14, p.y);
      } else if (k === 'gulls') {
        const f = Math.sin(t * 7 + p.p * 3) * 4 * (0.6 + s), sz = 5 + s * 10;
        ctx.strokeStyle = 'rgba(40,50,70,0.7)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x - sz, p.y - f); ctx.quadraticCurveTo(p.x - sz / 2, p.y - sz * 0.4, p.x, p.y); ctx.quadraticCurveTo(p.x + sz / 2, p.y - sz * 0.4, p.x + sz, p.y - f); ctx.stroke();
        ctx.lineCap = 'butt';
      }
    }
  }

  /* ---------- The track ---------- */
  // The soil under the surface, one pattern per place.
  function soil(th) {
    return pattern('fr-soil-' + th.style + th.dirt, 128, 128, (g) => {
      const r = rng(3);
      g.fillStyle = th.dirt; g.fillRect(0, 0, 128, 128);
      const st = th.style;
      if (st === 'rock' || st === 'lava' || st === 'sand') {
        for (let y = 0; y < 128; y += 16) { g.fillStyle = 'rgba(0,0,0,' + (0.04 + r() * 0.06) + ')'; g.fillRect(0, y, 128, 6 + r() * 6); }
      }
      if (st === 'neon') {
        g.strokeStyle = 'rgba(92,225,230,0.12)'; g.lineWidth = 1;
        for (let i = 0; i <= 128; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.moveTo(0, i); g.lineTo(128, i); g.stroke(); }
        g.fillStyle = 'rgba(255,107,154,0.25)'; for (let i = 0; i < 6; i++) g.fillRect(Math.floor(r() * 4) * 32 - 1, Math.floor(r() * 4) * 32 - 1, 3, 3);
        return;
      }
      if (st === 'metal' || st === 'hull') {
        // Riveted plates (factory) or white hull panels with lights (space station).
        const hull = st === 'hull';
        g.strokeStyle = hull ? 'rgba(140,160,210,0.25)' : 'rgba(0,0,0,0.35)'; g.lineWidth = 2;
        for (let y = 0; y < 128; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); }
        for (let y = 0; y < 128; y += 32) for (let x = (y / 32) % 2 ? 0 : 32; x < 128; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); }
        g.fillStyle = hull ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.06)';
        for (let y = 0; y < 128; y += 32) g.fillRect(0, y + 2, 128, 3);
        if (hull) { for (let i = 0; i < 4; i++) { g.fillStyle = r() < 0.5 ? 'rgba(92,225,230,0.5)' : 'rgba(255,107,154,0.45)'; g.fillRect(Math.floor(r() * 4) * 32 + 12, Math.floor(r() * 4) * 32 + 14, 8, 3); } }
        else { g.fillStyle = 'rgba(0,0,0,0.35)'; for (let y = 6; y < 128; y += 32) for (let x = 6; x < 128; x += 26) { g.beginPath(); g.arc(x, y, 1.6, 0, TAU); g.fill(); } }
        return;
      }
      if (st === 'concrete' || st === 'asphalt') {
        for (let i = 0; i < 140; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)'; g.fillRect(r() * 128, r() * 128, 1 + r() * 2, 1 + r() * 2); }
        g.strokeStyle = 'rgba(0,0,0,0.2)'; g.lineWidth = 1;
        for (let i = 0; i < 3; i++) { let x = r() * 128, y = r() * 128; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 30; y += r() * 14; g.lineTo(x, y); } g.stroke(); }
        return;
      }
      // Stones: each a little rounded lump with a light top and a dark bottom.
      for (let i = 0; i < 16; i++) {
        const x = r() * 128, y = r() * 128, w = 4 + r() * 9, h = w * (0.55 + r() * 0.3);
        for (const [ox, oy] of [[0, 0], [128, 0], [-128, 0], [0, 128], [0, -128]]) {
          g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.ellipse(x + ox + 1, y + oy + 1.5, w, h, 0, 0, TAU); g.fill();
          g.fillStyle = th.speck; g.beginPath(); g.ellipse(x + ox, y + oy, w, h, 0, 0, TAU); g.fill();
          g.fillStyle = 'rgba(255,255,255,0.13)'; g.beginPath(); g.ellipse(x + ox - w * 0.2, y + oy - h * 0.35, w * 0.5, h * 0.35, 0, 0, TAU); g.fill();
        }
      }
      for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(r() * 128, r() * 128, 2, 2); }
      if (st === 'grass') {
        g.strokeStyle = 'rgba(40,24,12,0.35)'; g.lineWidth = 1.5;
        for (let i = 0; i < 4; i++) { let x = r() * 128, y = r() * 128; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 16; y += 4 + r() * 6; g.lineTo(x, y); } g.stroke(); }
      }
      if (st === 'lava') {
        g.strokeStyle = 'rgba(255,110,40,0.55)'; g.lineWidth = 1.5;
        for (let i = 0; i < 5; i++) { let x = r() * 128, y = r() * 128; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 24; y += r() * 14; g.lineTo(x, y); } g.stroke(); }
      }
      if (st === 'snow') { g.fillStyle = 'rgba(220,240,255,0.25)'; for (let i = 0; i < 20; i++) g.fillRect(r() * 128, r() * 128, 2, 4); }
    });
  }
  // The runs of a piece that are ground to ride on (walls left out), clipped to what is on screen.
  function runs(p, x0, x1) {
    const out = [];
    let cur = null;
    for (let i = 0; i < p.length; i++) {
      const [x, y] = p[i];
      const wall = i > 0 && Math.abs(p[i - 1][0] - x) < 0.5;
      if (wall) { if (cur && cur.length > 1) out.push(cur); cur = null; }
      if (!cur) cur = [];
      cur.push([x, y]);
    }
    if (cur && cur.length > 1) out.push(cur);
    return out.filter((r) => r[r.length - 1][0] > x0 && r[0][0] < x1).map((r) => {
      let a = 0, b = r.length - 1;
      while (a < b - 1 && r[a + 1][0] < x0) a++;
      while (b > a + 1 && r[b - 1][0] > x1) b--;
      return r.slice(a, b + 1);
    });
  }
  const strokeRun = (rn, off) => { ctx.beginPath(); rn.forEach(([x, y], i) => (i ? ctx.lineTo(x, y + off) : ctx.moveTo(x, y + off))); ctx.stroke(); };
  function drawGround(L, th, x0, x1, yb, cam) {
    const pat = soil(th), st = th.style;
    for (const p of L.pieces) {
      if (p[p.length - 1][0] < x0 || p[0][0] > x1) continue;
      if (p.deck) { drawDeck(p, th, x0, x1, yb); continue; }
      // The soil, filled down past the bottom of the screen.
      ctx.beginPath();
      let first = null, last = null;
      for (let i = 0; i < p.length; i++) {
        const [x, y] = p[i];
        const nx = p[Math.min(i + 1, p.length - 1)][0], px = p[Math.max(i - 1, 0)][0];
        if (nx < x0 || px > x1) continue;
        if (first === null) { ctx.moveTo(x, Math.min(y, yb)); first = x; } else ctx.lineTo(x, Math.min(y, yb));
        last = x;
      }
      if (first === null) continue;
      ctx.lineTo(last, yb); ctx.lineTo(first, yb); ctx.closePath();
      ctx.fillStyle = pat || th.dirt; ctx.fill();
      // The soil gets darker with depth.
      let ty = yb; for (const q of p) if (q[0] > x0 - 40 && q[0] < x1 + 40) ty = Math.min(ty, q[1]);
      if (ty < yb - 20) { const dg = ctx.createLinearGradient(0, ty + 30, 0, ty + 330); dg.addColorStop(0, 'rgba(0,0,0,0)'); dg.addColorStop(1, 'rgba(0,0,0,0.32)'); ctx.fillStyle = dg; ctx.fill(); }
      // A shadow just under the surface (its top half is covered by the surface strokes).
      const rs = runs(p, x0 - 40, x1 + 40);
      ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
      ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 24; for (const rn of rs) strokeRun(rn, 10);
      // The edges of walls.
      ctx.strokeStyle = shade(th.dirt, -0.25); ctx.lineWidth = 3;
      for (let i = 1; i < p.length; i++) if (Math.abs(p[i][0] - p[i - 1][0]) < 0.5 && p[i][0] > x0 && p[i][0] < x1) line(p[i][0], Math.min(p[i - 1][1], yb), p[i][0], Math.min(p[i][1], yb));
      // The surface.
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (const rn of rs) surface(rn, th, st);
    }
    ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  }
  // A built deck on stilts: wooden planks on posts, or a steel girder in town.
  function drawDeck(p, th, x0, x1, yb) {
    const steel = th.style === 'concrete' || th.style === 'asphalt' || th.style === 'neon' || th.style === 'lava' || th.style === 'metal' || th.style === 'hull';
    const post = steel ? (th.style === 'neon' ? '#2a2260' : th.style === 'lava' ? '#2a1719' : '#3d424c') : '#6e4220';
    const post2 = steel ? (th.style === 'neon' ? '#5ce1e6' : th.style === 'lava' ? '#5a3438' : '#5a606a') : '#8f5a2a';
    for (const rn of runs(p, x0 - 80, x1 + 80)) {
      const yAt = (x) => { for (let i = 1; i < rn.length; i++) if (x <= rn[i][0]) { const [ax, ay] = rn[i - 1], [bx, by] = rn[i]; return ay + (by - ay) * (x - ax) / (bx - ax || 1); } return rn[rn.length - 1][1]; };
      const a = rn[0][0], b = rn[rn.length - 1][0];
      // Posts every 64 px, braced crosswise.
      const xs = [];
      for (let x = Math.ceil((a + 10) / 64) * 64; x < b - 8; x += 64) if (x > x0 - 70 && x < x1 + 70) xs.push(x);
      if (a + 8 > x0 - 70) xs.unshift(a + 8);
      if (b - 8 < x1 + 70) xs.push(b - 8);
      ctx.lineCap = 'butt';
      for (let i = 0; i < xs.length; i++) {
        const x = xs[i], y = yAt(x);
        ctx.fillStyle = post; ctx.fillRect(x - 5, y + 8, 10, yb - y);
        ctx.fillStyle = post2; ctx.fillRect(x - 5, y + 8, 3, yb - y);
        if (i > 0) {
          const px = xs[i - 1], py = yAt(px), top = Math.max(y, py) + 24;
          ctx.strokeStyle = post; ctx.lineWidth = steel ? 3 : 4;
          for (let k = 0; k < 4; k++) { const yy = top + k * 64; if (yy > yb) break; line(px, yy, x, yy + 64); line(x, yy, px, yy + 64); }
        }
      }
      ctx.lineJoin = 'round';
      if (steel) {
        ctx.strokeStyle = OUT; ctx.lineWidth = 18; strokeRun(rn, 7);
        ctx.strokeStyle = th.style === 'neon' ? '#2a2260' : '#4a5160'; ctx.lineWidth = 14; strokeRun(rn, 7);
        ctx.strokeStyle = th.style === 'neon' ? '#5ce1e6' : th.style === 'lava' ? '#ff7a2a' : '#ffd23a'; ctx.lineWidth = 3; strokeRun(rn, 1);
        ctx.strokeStyle = OUT; ctx.lineWidth = 1.5;
        for (let i = 1; i < rn.length; i++) {
          const [ax, ay] = rn[i - 1], [bx, by] = rn[i], sl = (by - ay) / (bx - ax || 1);
          for (let x = Math.ceil(ax / 16) * 16; x < bx; x += 16) { const y = ay + sl * (x - ax); line(x, y + 4, x + 8, y + 13); line(x + 8, y + 13, x + 16, y + 4); }
        }
      } else {
        ctx.strokeStyle = OUT; ctx.lineWidth = 16; strokeRun(rn, 5);
        ctx.strokeStyle = '#9a6430'; ctx.lineWidth = 12; strokeRun(rn, 5);
        ctx.strokeStyle = '#d99b5a'; ctx.lineWidth = 6; strokeRun(rn, 1);
        ctx.strokeStyle = '#f0c08a'; ctx.lineWidth = 1.5; strokeRun(rn, -1.5);
        ctx.strokeStyle = 'rgba(70,40,15,0.6)'; ctx.lineWidth = 1.5;
        for (let i = 1; i < rn.length; i++) {
          const [ax, ay] = rn[i - 1], [bx, by] = rn[i], sl = (by - ay) / (bx - ax || 1);
          for (let x = Math.ceil(ax / 15) * 15; x < bx; x += 15) { const y = ay + sl * (x - ax); line(x, y - 1, x, y + 10); }
        }
        ctx.fillStyle = '#5a3418'; for (let i = 0; i < xs.length; i++) { const y = yAt(xs[i]); ctx.fillRect(xs[i] - 1.5, y + 2, 3, 3); }
      }
      // Snow lies on top of decks in the snow.
      if (th.style === 'snow') { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5; strokeRun(rn, -2); }
    }
    ctx.lineJoin = 'miter';
  }
  function surface(rn, th, st) {
    const top = th.top, top2 = th.top2;
    if (st === 'metal' || st === 'hull') {
      const hull = st === 'hull';
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 14; strokeRun(rn, 6);
      ctx.strokeStyle = shade(top2, -0.6); ctx.lineWidth = 17; strokeRun(rn, 2.5);
      ctx.strokeStyle = top2; ctx.lineWidth = 12; strokeRun(rn, 3);
      ctx.strokeStyle = top; ctx.lineWidth = 7; strokeRun(rn, 0);
      ctx.strokeStyle = shade(top, 0.35); ctx.lineWidth = 1.5; strokeRun(rn, -2.5);
      // Tread plate bumps (factory) or a glowing strip (space).
      if (hull) { ctx.strokeStyle = 'rgba(92,225,230,0.8)'; ctx.lineWidth = 1.5; strokeRun(rn, 6); }
      for (let i = 1; i < rn.length; i++) {
        const [ax, ay] = rn[i - 1], [bx, by] = rn[i], len = bx - ax;
        if (len < 2) continue;
        const sl = (by - ay) / len;
        if (hull) { ctx.fillStyle = 'rgba(60,70,100,0.6)'; for (let x = Math.ceil(ax / 48) * 48; x < bx; x += 48) { const y = ay + sl * (x - ax); ctx.fillRect(x - 0.5, y - 3, 1.5, 6); } }
        else {
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          for (let x = Math.ceil(ax / 12) * 12; x < bx; x += 12) { const y = ay + sl * (x - ax) - 1; ctx.fillRect(x - 3, y - 1, 5, 1.5); }
          ctx.fillStyle = '#ffd23a';
          for (let x = Math.ceil(ax / 220) * 220; x < bx - 30; x += 220) { const y = ay + sl * (x - ax); for (let k = 0; k < 3; k++) ctx.fillRect(x + k * 10, y + 4, 5, 3); }
        }
      }
      return;
    }
    if (st === 'neon') {
      ctx.strokeStyle = '#1a1638'; ctx.lineWidth = 10; strokeRun(rn, 3);
      ctx.strokeStyle = rgba(top, 0.16); ctx.lineWidth = 16; strokeRun(rn, 0);
      ctx.strokeStyle = rgba(top, 0.35); ctx.lineWidth = 7; strokeRun(rn, 0);
      ctx.strokeStyle = top; ctx.lineWidth = 3; strokeRun(rn, 0);
      ctx.strokeStyle = 'rgba(255,107,154,0.7)'; ctx.lineWidth = 1.5; strokeRun(rn, 8);
      return;
    }
    if (st === 'lava') {
      ctx.strokeStyle = 'rgba(255,110,40,0.22)'; ctx.lineWidth = 14; strokeRun(rn, 10);
      ctx.strokeStyle = '#ff7a2a'; ctx.lineWidth = 2; strokeRun(rn, 10);
      ctx.strokeStyle = '#2a0c08'; ctx.lineWidth = 17; strokeRun(rn, 1.5);
      ctx.strokeStyle = top2; ctx.lineWidth = 12; strokeRun(rn, 2);
      ctx.strokeStyle = top; ctx.lineWidth = 7; strokeRun(rn, 0);
      ctx.strokeStyle = shade(top, 0.25); ctx.lineWidth = 2; strokeRun(rn, -3);
      return;
    }
    const snow = st === 'snow';
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = snow ? 18 : 14; strokeRun(rn, snow ? 7 : 6);
    // A bold cartoon outline around the top band.
    ctx.strokeStyle = shade(snow ? '#6f8fb8' : top2, snow ? -0.25 : -0.6); ctx.lineWidth = snow ? 21 : 17; strokeRun(rn, snow ? 2.5 : 2);
    ctx.strokeStyle = top2; ctx.lineWidth = snow ? 16 : 12; strokeRun(rn, snow ? 4 : 3);
    ctx.strokeStyle = top; ctx.lineWidth = snow ? 12 : 8; strokeRun(rn, 0);
    ctx.strokeStyle = shade(top, st === 'asphalt' ? 0.3 : 0.28); ctx.lineWidth = 2; strokeRun(rn, -3);
    // Bits along the top: grass blades, snow lumps, pebbles, lines on the road.
    for (let i = 1; i < rn.length; i++) {
      const [ax, ay] = rn[i - 1], [bx, by] = rn[i], len = bx - ax;
      if (len < 2) continue;
      const sl = (by - ay) / len;
      if (st === 'grass') {
        ctx.fillStyle = top; ctx.beginPath();
        for (let x = Math.ceil(ax / 7) * 7; x < bx; x += 7) {
          const y = ay + sl * (x - ax) - 3, h = 4 + hash(x) * 7, lean = (hash(x * 1.3) - 0.5) * 5;
          ctx.moveTo(x - 2, y + 1); ctx.lineTo(x + lean, y - h); ctx.lineTo(x + 2, y + 1);
        }
        ctx.fill();
        ctx.fillStyle = shade(top, 0.3); ctx.beginPath();
        for (let x = Math.ceil(ax / 11) * 11 + 3; x < bx; x += 11) { const y = ay + sl * (x - ax) - 3, h = 3 + hash(x * 2.1) * 6; ctx.moveTo(x - 1.5, y); ctx.lineTo(x + 1, y - h); ctx.lineTo(x + 1.5, y); }
        ctx.fill();
        for (let x = Math.ceil(ax / 53) * 53; x < bx; x += 53) {
          if (hash(x * 0.7) > 0.3) continue;
          const y = ay + sl * (x - ax) - 9;
          ctx.fillStyle = ['#ffffff', '#ffd56b', '#ff8ab0'][Math.floor(hash(x) * 3)]; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, TAU); ctx.fill();
          ctx.fillStyle = '#ffb347'; ctx.fillRect(x - 0.7, y - 0.7, 1.4, 1.4);
        }
      } else if (snow) {
        ctx.fillStyle = top;
        for (let x = Math.ceil(ax / 23) * 23; x < bx; x += 23) { if (hash(x) < 0.5) continue; const y = ay + sl * (x - ax) - 4; ctx.beginPath(); ctx.ellipse(x, y, 6 + hash(x * 3) * 8, 3 + hash(x * 5) * 2, Math.atan(sl), 0, TAU); ctx.fill(); }
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        for (let x = Math.ceil(ax / 9) * 9; x < bx; x += 9) if (hash(x * 1.7) > 0.8) ctx.fillRect(x, ay + sl * (x - ax) - 2, 1.5, 1.5);
      } else if (st === 'sand' || st === 'rock') {
        for (let x = Math.ceil(ax / 17) * 17; x < bx; x += 17) {
          if (hash(x) < 0.55) continue;
          const y = ay + sl * (x - ax) - 4, s = 2 + hash(x * 3.1) * 3;
          ctx.fillStyle = top2; ctx.beginPath(); ctx.ellipse(x, y, s * 1.3, s, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = shade(top, 0.3); ctx.beginPath(); ctx.ellipse(x - s * 0.3, y - s * 0.4, s * 0.6, s * 0.4, 0, 0, TAU); ctx.fill();
        }
      } else if (st === 'asphalt' || st === 'concrete') {
        ctx.strokeStyle = st === 'asphalt' ? 'rgba(255,240,200,0.7)' : 'rgba(0,0,0,0.25)'; ctx.lineWidth = st === 'asphalt' ? 1.5 : 1;
        const step = st === 'asphalt' ? 36 : 60;
        for (let x = Math.ceil(ax / step) * step; x < bx; x += step) {
          const y = ay + sl * (x - ax);
          if (st === 'asphalt') line(x, y + 1, Math.min(bx, x + 18), y + 1 + sl * Math.min(18, bx - x));
          else line(x, y - 4, x, y + 4);
        }
      }
    }
  }
  // What lies at the bottom of the pits: water, ice, lava, a glowing grid, or just a dark drop.
  function drawPits(L, th, x0, x1, yb, t) {
    for (const p of L.pits) {
      if (p.x2 < x0 || p.x1 > x1) continue;
      const a = Math.max(p.x1, x0), b = Math.min(p.x2, x1), sy = p.y - 34;
      if (th.pit === 'chasm') {
        const g = ctx.createLinearGradient(0, sy - 160, 0, sy + 120);
        g.addColorStop(0, 'rgba(10,6,16,0)'); g.addColorStop(1, 'rgba(10,6,16,0.85)');
        ctx.fillStyle = g; ctx.fillRect(a, sy - 160, b - a, Math.max(0, yb - sy + 160));
        continue;
      }
      if (th.pit === 'void') {
        // Open space below the station: dark, with stars drifting past.
        const g = ctx.createLinearGradient(0, sy - 120, 0, sy + 200);
        g.addColorStop(0, 'rgba(2,3,12,0)'); g.addColorStop(0.5, 'rgba(2,3,12,0.85)'); g.addColorStop(1, 'rgba(2,3,12,1)');
        ctx.fillStyle = g; ctx.fillRect(a, sy - 120, b - a, Math.max(0, yb - sy + 120));
        for (let x = Math.ceil(a / 23) * 23; x < b; x += 23) {
          const yy = sy + 10 + ((hash(x) * 300 + t * (10 + hash(x * 2) * 30)) % 260);
          ctx.fillStyle = 'rgba(255,255,255,' + (0.3 + hash(x * 3) * 0.6) + ')'; ctx.fillRect(x, yy, 1.5, 1.5);
        }
        continue;
      }
      const cols = { water: ['#3fa2e0', '#0f4a80', '#cdeeff'], ice: ['#a8e4f7', '#3f86b4', '#ffffff'], lava: ['#ffb347', '#c0281a', '#fff0a0'], grid: ['#2a1f5a', '#0b0820', '#5ce1e6'], acid: ['#9cf04a', '#2a6a1a', '#e8ffb0'] }[th.pit];
      if (th.pit === 'acid') {
        const glow = ctx.createLinearGradient(0, sy - 100, 0, sy);
        glow.addColorStop(0, 'rgba(156,240,74,0)'); glow.addColorStop(1, 'rgba(156,240,74,0.3)');
        ctx.fillStyle = glow; ctx.fillRect(a, sy - 100, b - a, 100);
      }
      if (th.pit === 'lava') {
        const glow = ctx.createLinearGradient(0, sy - 120, 0, sy);
        glow.addColorStop(0, 'rgba(255,110,40,0)'); glow.addColorStop(1, 'rgba(255,110,40,0.45)');
        ctx.fillStyle = glow; ctx.fillRect(a, sy - 120, b - a, 120);
      }
      const g = ctx.createLinearGradient(0, sy, 0, sy + 140);
      g.addColorStop(0, cols[0]); g.addColorStop(1, cols[1]);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(a, yb);
      for (let x = a; x <= b + 6; x += 6) ctx.lineTo(Math.min(x, b), sy + Math.sin(x * 0.05 + t * 2.4) * 2.5 + Math.sin(x * 0.13 - t * 3.1) * 1.2);
      ctx.lineTo(b, yb); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = cols[2]; ctx.lineWidth = 2; ctx.globalAlpha = 0.8;
      ctx.beginPath(); for (let x = a; x <= b + 6; x += 6) { const y = sy + Math.sin(x * 0.05 + t * 2.4) * 2.5 + Math.sin(x * 0.13 - t * 3.1) * 1.2; if (x === a) ctx.moveTo(x, y); else ctx.lineTo(Math.min(x, b), y); } ctx.stroke();
      ctx.globalAlpha = 1;
      if (th.pit === 'water' || th.pit === 'ice') {
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        for (let x = Math.ceil(a / 40) * 40; x < b; x += 40) ctx.fillRect(x + Math.sin(t + x) * 8, sy + 14 + hash(x) * 40, 10 + hash(x * 2) * 14, 1.5);
        if (th.pit === 'ice') for (let x = Math.ceil(a / 90) * 90; x < b - 30; x += 90) { ctx.fillStyle = '#f4fbff'; ctx.beginPath(); ctx.moveTo(x, sy + 2); ctx.lineTo(x + 8, sy - 6); ctx.lineTo(x + 30, sy - 5); ctx.lineTo(x + 36, sy + 3); ctx.fill(); }
      } else if (th.pit === 'lava' || th.pit === 'acid') {
        for (let x = Math.ceil(a / 30) * 30; x < b; x += 30) {
          const ph = (t * 0.7 + hash(x) * 5) % 1, r = 3 + hash(x * 3) * 5;
          ctx.fillStyle = 'rgba(255,240,160,' + (1 - ph) * 0.8 + ')'; ctx.beginPath(); ctx.arc(x + hash(x * 7) * 20, sy + 8 - ph * 10, r * (0.5 + ph), 0, TAU); ctx.fill();
        }
      } else if (th.pit === 'grid') {
        ctx.strokeStyle = 'rgba(92,225,230,0.5)'; ctx.lineWidth = 1;
        for (let y = sy + 10, k = 1; y < Math.min(yb, sy + 260); y += 8 * k, k += 0.6) line(a, y, b, y);
        for (let x = Math.ceil(a / 30) * 30; x < b; x += 30) line(x, sy, x, Math.min(yb, sy + 260));
      }
    }
  }
  function drawLoop(lp, th) {
    const { cx, cy, r } = lp, neon = th.style === 'neon';
    // Two towers holding it up.
    ctx.fillStyle = shade(th.top2, -0.35);
    for (const d of [-1, 1]) {
      const x = cx + d * (r + 14);
      ctx.fillRect(x - 5, cy - 10, 10, r + 10);
      ctx.strokeStyle = shade(th.top2, -0.35); ctx.lineWidth = 2;
      for (let y = cy; y < cy + r - 10; y += 22) { line(x, y, x - d * 22, y + 22); }
    }
    ctx.lineWidth = 26; ctx.strokeStyle = shade(neon ? '#1c1745' : th.top2, -0.3); ctx.beginPath(); ctx.arc(cx, cy, r + 13, 0, TAU); ctx.stroke();
    ctx.lineWidth = 20; ctx.strokeStyle = neon ? '#1c1745' : shade(th.top2, -0.1); ctx.beginPath(); ctx.arc(cx, cy, r + 12, 0, TAU); ctx.stroke();
    ctx.lineWidth = 6; ctx.strokeStyle = neon ? '#5ce1e6' : th.top; ctx.beginPath(); ctx.arc(cx, cy, r + 3, 0, TAU); ctx.stroke();
    ctx.lineWidth = 4; ctx.setLineDash([12, 12]);
    ctx.strokeStyle = neon ? '#ff6b9a' : '#e8503a'; ctx.beginPath(); ctx.arc(cx, cy, r + 1, 0, TAU); ctx.stroke();
    ctx.lineDashOffset = 12; ctx.strokeStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx, cy, r + 1, 0, TAU); ctx.stroke();
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.arc(cx, cy, r + 24, Math.PI * 1.05, Math.PI * 1.7); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    for (let i = 0; i < 24; i++) { const a = i * TAU / 24; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * (r + 18), cy + Math.sin(a) * (r + 18), 1.8, 0, TAU); ctx.fill(); }
  }
  function drawBlock(bl, th) {
    const p = bl.pts;
    const path = () => { ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); ctx.closePath(); };
    const ys = p.map((q) => q[1]), bx = bl.x0, by = Math.min(...ys), bw = bl.x1 - bl.x0, bh = Math.max(...ys) - by;
    ctx.lineJoin = 'round';
    if (bl.kind === 'rock' && (th.style === 'asphalt' || th.style === 'neon' || th.style === 'metal' || th.style === 'hull') && bh > 100) {
      // In town a roof is a concrete overpass: panels, a steel beam, hazard stripes and lamps.
      const neon = th.style === 'neon';
      path(); ctx.fillStyle = neon ? '#1d1838' : '#4e4a62'; ctx.fill();
      ctx.strokeStyle = neon ? '#2c2552' : '#5d5974'; ctx.lineWidth = 2;
      for (let x = bx + 60; x < bx + bw - 10; x += 60) line(x, by, x, by + bh - 24);
      for (let y = by + 40; y < by + bh - 30; y += 50) line(bx, y, bx + bw, y);
      ctx.fillStyle = neon ? '#2a2260' : '#3d424c'; ctx.fillRect(bx, by + bh - 24, bw, 24);
      ctx.save(); ctx.beginPath(); ctx.rect(bx, by + bh - 12, bw, 12); ctx.clip();
      ctx.fillStyle = neon ? '#ff6b9a' : '#ffd23a'; ctx.fillRect(bx, by + bh - 12, bw, 12);
      ctx.fillStyle = neon ? '#2a2260' : '#22252c';
      for (let x = bx - 12; x < bx + bw; x += 24) { ctx.beginPath(); ctx.moveTo(x, by + bh); ctx.lineTo(x + 12, by + bh - 12); ctx.lineTo(x + 24, by + bh - 12); ctx.lineTo(x + 12, by + bh); ctx.fill(); }
      ctx.restore();
      for (let x = bx + 80; x < bx + bw - 40; x += 160) {
        ctx.fillStyle = '#22252c'; ctx.fillRect(x - 10, by + bh, 20, 5);
        const g = ctx.createRadialGradient(x, by + bh + 6, 2, x, by + bh + 6, 70);
        g.addColorStop(0, neon ? 'rgba(92,225,230,0.45)' : 'rgba(255,230,160,0.45)'); g.addColorStop(1, 'rgba(255,230,160,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 8, by + bh + 5); ctx.lineTo(x + 8, by + bh + 5); ctx.lineTo(x + 40, by + bh + 80); ctx.lineTo(x - 40, by + bh + 80); ctx.fill();
        ctx.fillStyle = neon ? '#5ce1e6' : '#fff2c0'; ctx.fillRect(x - 7, by + bh + 4, 14, 3);
      }
      ctx.strokeStyle = OUT; ctx.lineWidth = 3; path(); ctx.stroke();
    } else if (bl.kind === 'rock') {
      const st = th.style;
      path(); ctx.fillStyle = soil(th) || th.dirt; ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(bx, by + bh - 14, bw, 14);
      // Rough underside: rocks, roots, icicles or glowing drips.
      ctx.fillStyle = shade(th.dirt, -0.3);
      ctx.beginPath(); ctx.moveTo(bx, by + bh);
      for (let x = bx; x <= bx + bw; x += 14) ctx.lineTo(x, by + bh + (x === bx || x + 14 > bx + bw ? 0 : 4 + hash(x) * 10));
      ctx.lineTo(bx + bw, by + bh); ctx.closePath(); ctx.fill();
      if (st === 'snow') { ctx.fillStyle = '#dff1ff'; for (let x = bx + 10; x < bx + bw - 6; x += 18) { const l = 8 + hash(x * 3) * 16; ctx.beginPath(); ctx.moveTo(x - 4, by + bh + 2); ctx.lineTo(x, by + bh + l); ctx.lineTo(x + 4, by + bh + 2); ctx.fill(); } }
      else if (st === 'grass') { ctx.strokeStyle = '#5a3b25'; ctx.lineWidth = 1.5; for (let x = bx + 12; x < bx + bw - 6; x += 26) { ctx.beginPath(); ctx.moveTo(x, by + bh); ctx.quadraticCurveTo(x + 6, by + bh + 10, x + 2, by + bh + 16 + hash(x) * 10); ctx.stroke(); } }
      else if (st === 'lava') { ctx.fillStyle = 'rgba(255,122,42,0.8)'; for (let x = bx + 14; x < bx + bw - 6; x += 34) { ctx.beginPath(); ctx.arc(x, by + bh + 6 + ((Date.now() / 30 + x) % 20), 2, 0, TAU); ctx.fill(); } }
      else if (st === 'neon') { ctx.fillStyle = '#ff6b9a'; ctx.fillRect(bx, by + bh - 3, bw, 2); }
      ctx.strokeStyle = shade(th.dirt, -0.3); ctx.lineWidth = 3; line(bx, by, bx, by + bh); line(bx + bw, by, bx + bw, by + bh);
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      surface([[bx + 3, by], [bx + bw - 3, by]], th, st);
      ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
    } else if (bl.kind === 'crate') {
      path(); ctx.fillStyle = '#c98a45'; ctx.fill();
      ctx.save(); ctx.clip();
      ctx.fillStyle = '#b5773a'; for (let y = by; y < by + bh; y += 11) ctx.fillRect(bx, y + 9, bw, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.1)'; for (let y = by; y < by + bh; y += 11) ctx.fillRect(bx, y + 1, bw, 1.5);
      ctx.strokeStyle = '#8a5526'; ctx.lineWidth = 6; line(bx + 5, by + bh - 5, bx + bw - 5, by + 5);
      ctx.strokeStyle = '#d99b5a'; ctx.lineWidth = 2; line(bx + 4, by + bh - 7, bx + bw - 7, by + 4);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(bx + bw - 5, by, 5, bh); ctx.fillRect(bx, by + bh - 5, bw, 5);
      ctx.restore();
      path(); ctx.strokeStyle = '#6e4220'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#9aa1ab';
      for (const [x, y] of [[bx + 4, by + 4], [bx + bw - 4, by + 4], [bx + 4, by + bh - 4], [bx + bw - 4, by + bh - 4]]) { ctx.fillRect(x - 3, y - 3, 6, 6); }
      ctx.fillStyle = '#4a4f58'; for (const [x, y] of [[bx + 4, by + 4], [bx + bw - 4, by + 4], [bx + 4, by + bh - 4], [bx + bw - 4, by + bh - 4]]) ctx.fillRect(x - 1, y - 1, 2, 2);
    } else if (bl.kind === 'wood') {
      path(); ctx.fillStyle = '#9a6430'; ctx.fill();
      ctx.save(); ctx.clip();
      ctx.strokeStyle = '#6e4220'; ctx.lineWidth = 4;
      for (let x = bx + 16; x < bx + bw; x += 26) line(x, by + bh, x, by - 4);
      ctx.lineWidth = 3; for (let x = bx + 16; x < bx + bw - 26; x += 26) line(x, by + bh - 4, x + 26, by + bh * 0.35);
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(bx, by + bh - 6, bw, 6);
      ctx.restore();
      // The ramp's top board.
      const a = p[0], c = p[1];
      ctx.strokeStyle = '#5a3418'; ctx.lineWidth = 9; line(a[0], a[1] + 2, c[0], c[1] + 2);
      ctx.strokeStyle = '#d99b5a'; ctx.lineWidth = 6; line(a[0], a[1], c[0], c[1]);
      ctx.strokeStyle = '#f0c08a'; ctx.lineWidth = 1.5; line(a[0] + 2, a[1] - 2, c[0], c[1] - 2);
      ctx.fillStyle = '#5a3418';
      const n = Math.floor(Math.hypot(c[0] - a[0], c[1] - a[1]) / 14);
      for (let i = 1; i < n; i++) { const t = i / n; ctx.fillRect(a[0] + (c[0] - a[0]) * t - 1, a[1] + (c[1] - a[1]) * t - 1, 2, 2); }
      ctx.fillStyle = '#e8503a'; ctx.fillRect(c[0] - 3, c[1] - 1, 3, bh * 0.3);
    } else {
      const neon = th.style === 'neon';
      path(); ctx.fillStyle = neon ? '#221d44' : '#5a616d'; ctx.fill();
      ctx.save(); ctx.clip();
      ctx.strokeStyle = neon ? 'rgba(92,225,230,0.35)' : '#474d57'; ctx.lineWidth = 3;
      for (let x = bx; x < bx + bw; x += bh) { line(x, by + bh, x + bh, by); line(x, by, x + bh, by + bh); }
      ctx.fillStyle = neon ? 'rgba(92,225,230,0.15)' : 'rgba(255,255,255,0.14)'; ctx.fillRect(bx, by, bw, 5);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(bx, by + bh - 4, bw, 4);
      ctx.restore();
      path(); ctx.strokeStyle = neon ? '#ff6b9a' : '#30343b'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = neon ? '#5ce1e6' : '#b9c0cb'; ctx.fillRect(bx + 1, by, bw - 2, 2);
      ctx.fillStyle = neon ? '#ff6b9a' : '#2a2e35';
      for (let x = bx + 8; x < bx + bw - 4; x += 18) { ctx.beginPath(); ctx.arc(x, by + 6, 1.6, 0, TAU); ctx.arc(x, by + bh - 6, 1.6, 0, TAU); ctx.fill(); }
      if (!neon) { ctx.fillStyle = '#ffd23a'; for (let x = bx; x < bx + bw; x += 20) { ctx.beginPath(); ctx.moveTo(x, by + bh); ctx.lineTo(x + 10, by + bh); ctx.lineTo(x + 6, by + bh + 4); ctx.lineTo(x - 4, by + bh + 4); ctx.fill(); } }
    }
  }
  function drawPlank(p) {
    if (p.dy > 700) return;
    const y = p.y + p.dy, w = p.x2 - p.x1, rot = p.state === 2 ? Math.min(0.6, p.dy / 300) * (hash(p.x1) < 0.5 ? -1 : 1) : 0;
    ctx.save(); ctx.translate(p.x1 + w / 2, y + 5); ctx.rotate(rot);
    const sh = p.state === 1 ? Math.sin(Date.now() / 25) * 1.2 : 0;
    ctx.translate(sh, 0);
    ctx.fillStyle = p.state === 1 ? '#e0a868' : '#b8783a'; ctx.fillRect(-w / 2, -5, w, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(-w / 2, -5, w, 2);
    ctx.fillStyle = '#6e4220'; ctx.fillRect(-w / 2, 3, w, 2);
    ctx.strokeStyle = 'rgba(80,45,20,0.4)'; ctx.lineWidth = 1; line(-w / 2 + 4, -1, w / 2 - 6, 0);
    ctx.fillStyle = '#3a2a1a'; ctx.fillRect(-w / 2 + 3, -2, 2, 2); ctx.fillRect(w / 2 - 5, -2, 2, 2);
    ctx.restore();
    if (p.state < 2) {
      ctx.strokeStyle = '#a58a5c'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(p.x1, y - 24); ctx.quadraticCurveTo(p.x1 + w / 2, y - 18, p.x2 + 2, y - 24); ctx.stroke();
      line(p.x1, y - 24, p.x1, y);
    }
  }
  function drawBoost(bp, t) {
    const { x, y, w } = bp;
    const g = ctx.createLinearGradient(0, y - 40, 0, y);
    g.addColorStop(0, 'rgba(255,200,80,0)'); g.addColorStop(1, 'rgba(255,200,80,' + (0.25 + 0.1 * Math.sin(t * 10)) + ')');
    ctx.fillStyle = g; ctx.fillRect(x, y - 40, w, 40);
    ctx.fillStyle = '#23252e'; roundRect(x - 4, y - 5, w + 8, 8, 3); ctx.fill();
    ctx.fillStyle = '#454955'; ctx.fillRect(x - 2, y - 5, w + 4, 2);
    for (let i = 0; i < 5; i++) {
      const on = Math.floor(t * 10 - i) % 5 === 0, cx = x + 8 + i * (w - 16) / 5;
      ctx.fillStyle = on ? '#fff3b0' : '#ff8a3a';
      ctx.beginPath(); ctx.moveTo(cx, y - 4); ctx.lineTo(cx + 9, y - 1); ctx.lineTo(cx, y + 2); ctx.lineTo(cx + 4, y - 1); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#5ce1e6'; ctx.fillRect(x - 4, y - 4, 2, 6); ctx.fillRect(x + w + 2, y - 4, 2, 6);
  }
  function drawSpring(sp) {
    const sq = sp.squash, top = sp.y - 20 + sq * 9;
    ctx.fillStyle = '#30343b'; roundRect(sp.x - 4, sp.y - 6, sp.w + 8, 8, 3); ctx.fill();
    ctx.lineCap = 'round';
    for (const [col, wd, o] of [['#6a707c', 5, 1], ['#d8dde6', 3, 0]]) {
      ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.beginPath();
      for (let i = 0; i <= 7; i++) ctx.lineTo(sp.x + 8 + (i % 2 ? sp.w - 16 : 0) + o, sp.y - 6 - (i / 7) * (sp.y - 6 - top));
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    ctx.fillStyle = '#c0281a'; roundRect(sp.x - 3, top - 8, sp.w + 6, 9, 3); ctx.fill();
    ctx.fillStyle = '#ff5a4a'; ctx.fillRect(sp.x - 1, top - 8, sp.w + 2, 3);
    ctx.fillStyle = '#ffd56b'; for (let i = 0; i < 3; i++) { const cx = sp.x + sp.w / 2 + (i - 1) * 12; ctx.beginPath(); ctx.moveTo(cx - 4, top - 2); ctx.lineTo(cx, top - 6); ctx.lineTo(cx + 4, top - 2); ctx.fill(); }
  }
  function drawFlag(c, reached, t) {
    const x = c.x, y = c.y;
    ctx.fillStyle = '#30343b'; roundRect(x - 7, y - 5, 14, 6, 2); ctx.fill();
    ctx.fillStyle = '#d8dde6'; ctx.fillRect(x - 2, y - 76, 4, 72);
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(x - 1.5, y - 76, 1.5, 72);
    const col = reached ? '#7bd84a' : '#ff6a2a', col2 = reached ? '#4f9a30' : '#c0401a';
    if (reached) { const gl = ctx.createRadialGradient(x, y - 78, 1, x, y - 78, 22); gl.addColorStop(0, 'rgba(184,230,92,0.7)'); gl.addColorStop(1, 'rgba(184,230,92,0)'); ctx.fillStyle = gl; ctx.fillRect(x - 22, y - 100, 44, 44); }
    ctx.fillStyle = reached ? '#d8ff9a' : '#ffd56b'; ctx.beginPath(); ctx.arc(x, y - 78, 3.5, 0, TAU); ctx.fill();
    const wv = (u) => Math.sin(t * 7 - u * 4) * 4 * u;
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x + 2, y - 74);
    for (let u = 0; u <= 1.001; u += 0.2) ctx.lineTo(x + 2 + u * 36, y - 74 + wv(u) + u * 3);
    for (let u = 1; u >= -0.001; u -= 0.2) ctx.lineTo(x + 2 + u * 36, y - 52 + wv(u) - u * 3);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = col2; ctx.beginPath(); ctx.moveTo(x + 2, y - 66);
    for (let u = 0; u <= 1.001; u += 0.2) ctx.lineTo(x + 2 + u * 36, y - 66 + wv(u) + u * 1);
    for (let u = 1; u >= -0.001; u -= 0.2) ctx.lineTo(x + 2 + u * 36, y - 60 + wv(u) - u * 1);
    ctx.closePath(); ctx.fill();
  }
  function drawFinish(f, t) {
    const x = f.x, y = f.y, h = 170, half = 74;
    for (const d of [-1, 1]) {
      const px = x + d * half;
      ctx.fillStyle = '#2a2240'; ctx.fillRect(px - 7, y - h, 14, h);
      ctx.fillStyle = '#3f3560'; ctx.fillRect(px - 7, y - h, 5, h);
      for (let k = 0; k < 8; k++) { ctx.fillStyle = k % 2 ? '#ffd56b' : '#13101c'; ctx.fillRect(px - 7, y - 26 - k * 18, 14, 6); }
      ctx.fillStyle = '#30343b'; ctx.fillRect(px - 11, y - 6, 22, 6);
    }
    // The banner.
    ctx.fillStyle = '#13101c'; roundRect(x - half - 12, y - h - 30, half * 2 + 24, 40, 6); ctx.fill();
    for (let k = 0; k < 24; k++) for (let r = 0; r < 2; r++) { ctx.fillStyle = (k + r) % 2 ? '#13101c' : '#f4ecdc'; ctx.fillRect(x - half - 8 + k * ((half * 2 + 16) / 24), y - h - 26 + r * 4 + (r ? 26 : 0), (half * 2 + 16) / 24, 4); }
    ctx.font = font(14); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd56b'; ctx.fillText('FINISH', x, y - h - 9);
    for (let k = 0; k < 9; k++) { const on = Math.floor(t * 6 + k) % 3 === 0; ctx.fillStyle = on ? '#fff3b0' : '#7a5a20'; ctx.beginPath(); ctx.arc(x - half + k * (half * 2 / 8), y - h + 14, 2.5, 0, TAU); ctx.fill(); }
    // The chequered line across the track.
    for (let k = 0; k < 5; k++) for (let c = 0; c < 2; c++) { ctx.fillStyle = (k + c) % 2 ? '#13101c' : '#f4ecdc'; ctx.fillRect(x - 6 + c * 6, y - 2 + k * 3 - 6, 6, 3); }
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(x - 3, y - h + 10, 6, h - 10);
  }
  function drawSpikes(s, th) {
    const n = Math.max(1, Math.round(s.w / 12)), w = s.w / n, d = s.down ? 1 : -1, hgt = 18;
    ctx.fillStyle = '#3d424c'; ctx.fillRect(s.x - 2, s.down ? s.y - 12 : s.y - 3, s.w + 4, s.down ? 12 : 5);
    if (s.down) { ctx.fillStyle = '#5a606a'; ctx.fillRect(s.x - 2, s.y - 12, s.w + 4, 3); }
    for (let i = 0; i < n; i++) {
      const x = s.x + i * w;
      ctx.fillStyle = '#e8ecf2'; ctx.beginPath(); ctx.moveTo(x, s.y); ctx.lineTo(x + w / 2, s.y + d * hgt); ctx.lineTo(x + w / 2, s.y); ctx.fill();
      ctx.fillStyle = '#8a909c'; ctx.beginPath(); ctx.moveTo(x + w / 2, s.y); ctx.lineTo(x + w / 2, s.y + d * hgt); ctx.lineTo(x + w, s.y); ctx.fill();
      ctx.fillStyle = 'rgba(200,40,40,0.7)'; ctx.beginPath(); ctx.arc(x + w / 2, s.y + d * (hgt - 1), 1.2, 0, TAU); ctx.fill();
    }
  }
  function drawTnt(tn, t) {
    const x = tn.x - 14, y = tn.y - 34;
    const glow = 0.5 + 0.5 * Math.sin(t * 8);
    ctx.fillStyle = 'rgba(255,60,40,' + (0.12 + glow * 0.12) + ')'; ctx.beginPath(); ctx.arc(tn.x, tn.y - 18, 30, 0, TAU); ctx.fill();
    ctx.fillStyle = '#b8261c'; roundRect(x, y, 28, 34, 4); ctx.fill();
    ctx.fillStyle = '#e83a2a'; roundRect(x + 2, y, 16, 34, 3); ctx.fill();
    ctx.fillStyle = '#7a1a12'; ctx.fillRect(x, y + 5, 28, 3); ctx.fillRect(x, y + 26, 28, 3);
    ctx.fillStyle = '#f4ecdc'; ctx.fillRect(x + 3, y + 11, 22, 12);
    ctx.fillStyle = '#b8261c'; ctx.font = font(6); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('TNT', tn.x, y + 17.5);
    ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(tn.x, y); ctx.quadraticCurveTo(tn.x + 2, y - 8, tn.x + 7, y - 9); ctx.stroke();
    if (Math.floor(t * 14) % 2) { ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(tn.x + 8, y - 10, 2.5, 0, TAU); ctx.fill(); ctx.fillStyle = '#ff8a3a'; ctx.fillRect(tn.x + 10, y - 14, 2, 2); ctx.fillRect(tn.x + 5, y - 15, 2, 2); }
  }
  function drawSaw(s, t) {
    const p = sawPos(s, t);
    if (s.mx || s.my) {
      ctx.strokeStyle = 'rgba(30,30,40,0.55)'; ctx.lineWidth = 6; ctx.lineCap = 'round'; line(s.x - s.mx, s.y - s.my, s.x + s.mx, s.y + s.my);
      ctx.strokeStyle = 'rgba(120,120,130,0.6)'; ctx.lineWidth = 2; line(s.x - s.mx, s.y - s.my, s.x + s.mx, s.y + s.my); ctx.lineCap = 'butt';
    } else { ctx.fillStyle = '#30343b'; ctx.fillRect(p.x - 3, p.y, 6, s.r + 400); }
    ctx.save(); ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(220,225,235,0.18)'; ctx.beginPath(); ctx.arc(0, 0, s.r + 3, 0, TAU); ctx.fill();
    ctx.rotate(t * 14);
    ctx.fillStyle = '#c9ced8'; ctx.beginPath();
    const n = 16;
    for (let i = 0; i < n; i++) { const a = i * TAU / n; ctx.lineTo(Math.cos(a) * s.r * 0.82, Math.sin(a) * s.r * 0.82); ctx.lineTo(Math.cos(a + 0.12) * s.r, Math.sin(a + 0.12) * s.r); }
    ctx.closePath(); ctx.fill();
    const g = ctx.createLinearGradient(-s.r, -s.r, s.r, s.r); g.addColorStop(0, '#f0f3f8'); g.addColorStop(0.5, '#8a909c'); g.addColorStop(1, '#dfe3ea');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, s.r * 0.74, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; for (let i = 0; i < 3; i++) { const a = i * TAU / 3; ctx.beginPath(); ctx.arc(Math.cos(a) * s.r * 0.45, Math.sin(a) * s.r * 0.45, s.r * 0.1, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#3d424c'; ctx.beginPath(); ctx.arc(0, 0, s.r * 0.2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e8503a'; ctx.beginPath(); ctx.arc(0, 0, s.r * 0.09, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function drawMace(m, t) {
    const p = macePos(m, t);
    ctx.fillStyle = '#30343b'; roundRect(m.x - 16, m.y - 10, 32, 10, 3); ctx.fill();
    ctx.fillStyle = '#5a606a'; ctx.beginPath(); ctx.arc(m.x, m.y, 5, 0, TAU); ctx.fill();
    const n = Math.floor(m.len / 9);
    for (let i = 0; i < n; i++) {
      const u = i / n, x = m.x + (p.x - m.x) * u, y = m.y + (p.y - m.y) * u;
      ctx.strokeStyle = i % 2 ? '#8a909c' : '#5a606a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y, 4.5, 2.5, p.a + (i % 2 ? Math.PI / 2 : 0) + Math.PI / 2, 0, TAU); ctx.stroke();
    }
    ctx.fillStyle = '#3d424c';
    for (let i = 0; i < 10; i++) { const a = i * TAU / 10 + p.a * 2; ctx.beginPath(); ctx.moveTo(p.x + Math.cos(a - 0.22) * 18, p.y + Math.sin(a - 0.22) * 18); ctx.lineTo(p.x + Math.cos(a) * 29, p.y + Math.sin(a) * 29); ctx.lineTo(p.x + Math.cos(a + 0.22) * 18, p.y + Math.sin(a + 0.22) * 18); ctx.fill(); }
    const g = ctx.createRadialGradient(p.x - 7, p.y - 7, 2, p.x, p.y, 20); g.addColorStop(0, '#9aa1ab'); g.addColorStop(1, '#2a2e35');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, 19, 0, TAU); ctx.fill();
  }
  function drawCrusher(c, t) {
    const y = crusherY(c, t), ph = crusherPhase(c, t);
    ctx.fillStyle = '#30343b'; ctx.fillRect(c.x + c.w / 2 - 7, y - 80 - 500, 14, 500);
    ctx.fillStyle = '#8a909c'; ctx.fillRect(c.x + c.w / 2 - 3, y - 80 - 500, 3, 500);
    const g = ctx.createLinearGradient(c.x, 0, c.x + c.w, 0); g.addColorStop(0, '#6c7380'); g.addColorStop(1, '#3d424c');
    ctx.fillStyle = g; ctx.fillRect(c.x, y - 80, c.w, 70);
    ctx.save(); ctx.beginPath(); ctx.rect(c.x, y - 80, c.w, 14); ctx.clip();
    for (let i = -14; i < c.w; i += 14) { ctx.fillStyle = '#ffd23a'; ctx.beginPath(); ctx.moveTo(c.x + i, y - 66); ctx.lineTo(c.x + i + 7, y - 66); ctx.lineTo(c.x + i + 21, y - 80); ctx.lineTo(c.x + i + 14, y - 80); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = '#2a2e35'; for (const xx of [c.x + 6, c.x + c.w - 6]) for (const yy of [y - 58, y - 20]) { ctx.beginPath(); ctx.arc(xx, yy, 2.2, 0, TAU); ctx.fill(); }
    const warn = ph > 0.3 && ph < 0.42 && Math.floor(t * 12) % 2;
    ctx.fillStyle = warn ? '#ff3b2a' : '#6a1a14'; ctx.beginPath(); ctx.arc(c.x + c.w / 2, y - 42, 5, 0, TAU); ctx.fill();
    if (warn) { ctx.fillStyle = 'rgba(255,60,40,0.3)'; ctx.beginPath(); ctx.arc(c.x + c.w / 2, y - 42, 12, 0, TAU); ctx.fill(); }
    const n = Math.round(c.w / 12), w = c.w / n;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = '#e8ecf2'; ctx.beginPath(); ctx.moveTo(c.x + i * w, y - 10); ctx.lineTo(c.x + i * w + w / 2, y); ctx.lineTo(c.x + i * w + w / 2, y - 10); ctx.fill();
      ctx.fillStyle = '#8a909c'; ctx.beginPath(); ctx.moveTo(c.x + i * w + w / 2, y - 10); ctx.lineTo(c.x + i * w + w / 2, y); ctx.lineTo(c.x + (i + 1) * w, y - 10); ctx.fill();
    }
  }

  /* ---------- Things along the track ---------- */
  function drawDeco(kind, d, t, front) {
    const { x, y } = d, k = d.k;
    ctx.save(); ctx.translate(x, y + 3);
    if (front) {
      // Small things in front of the track: tufts, stones, little drifts.
      ctx.scale(d.s, d.s);
      if (kind === 'meadow' || kind === 'forest') { ctx.fillStyle = kind === 'forest' ? '#2e8a30' : '#3f9a30'; ctx.beginPath(); for (let i = -3; i <= 3; i++) { ctx.moveTo(i * 4 - 3, 6); ctx.lineTo(i * 5 + (hash(x + i) - 0.5) * 6, -10 - hash(x * i) * 8); ctx.lineTo(i * 4 + 3, 6); } ctx.fill(); }
      else if (kind === 'snow') { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(0, 4, 22, 9, 0, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#dbe9f6'; ctx.fillRect(-22, 3, 44, 3); }
      else if (kind === 'neon') { ctx.fillStyle = '#5ce1e6'; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4 + x); ctx.fillRect(-10, 2, 20, 3); }
      else { ctx.fillStyle = kind === 'lava' ? '#2a1719' : kind === 'city' || kind === 'docks' ? '#4a4f58' : '#8a6d55'; ctx.beginPath(); ctx.ellipse(0, 4, 10 + k * 8, 7, 0, Math.PI, 0); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.beginPath(); ctx.ellipse(-3, -1, 4, 2, 0, 0, TAU); ctx.fill(); }
      ctx.restore();
      return;
    }
    ctx.scale(d.s, d.s);
    const tree = (h, r, col, col2) => {
      ctx.fillStyle = '#6a4226'; ctx.fillRect(-4, -h, 8, h + 4); ctx.fillStyle = '#4e2f19'; ctx.fillRect(1, -h, 3, h + 4);
      ctx.fillStyle = col2; for (const [a, b, c] of [[0, -h - r * 0.6, 1], [-r * 0.8, -h, 0.75], [r * 0.8, -h + 2, 0.75]]) { ctx.beginPath(); ctx.arc(a + 3, b + 3, r * c, 0, TAU); ctx.fill(); }
      ctx.fillStyle = col; for (const [a, b, c] of [[0, -h - r * 0.6, 1], [-r * 0.8, -h, 0.75], [r * 0.8, -h + 2, 0.75]]) { ctx.beginPath(); ctx.arc(a, b, r * c, 0, TAU); ctx.fill(); }
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.arc(r * 0.3, -h - r, r * 0.45, 0, TAU); ctx.fill();
    };
    const pine = (h, w, snow) => {
      ctx.fillStyle = '#5a3b25'; ctx.fillRect(-4, -h * 0.22, 8, h * 0.22 + 4);
      for (let i = 0; i < 4; i++) {
        const ty = -h * 0.18 - i * h * 0.2, tw = w * (1 - i * 0.2);
        ctx.fillStyle = snow ? '#2f5a4a' : '#22703a'; ctx.beginPath(); ctx.moveTo(-tw / 2, ty); ctx.lineTo(0, ty - h * 0.34); ctx.lineTo(tw / 2, ty); ctx.fill();
        ctx.fillStyle = snow ? '#3e7a64' : '#2f8f48'; ctx.beginPath(); ctx.moveTo(0, ty - h * 0.34); ctx.lineTo(tw / 2, ty); ctx.lineTo(0, ty); ctx.fill();
        if (snow) { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-tw * 0.3, ty - h * 0.14); ctx.lineTo(0, ty - h * 0.34); ctx.lineTo(tw * 0.3, ty - h * 0.14); ctx.quadraticCurveTo(0, ty - h * 0.2, -tw * 0.3, ty - h * 0.14); ctx.fill(); }
      }
    };
    const rock = (w, h, col, col2) => {
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-w, 4); ctx.lineTo(-w * 0.7, -h * 0.7); ctx.lineTo(-w * 0.1, -h); ctx.lineTo(w * 0.7, -h * 0.6); ctx.lineTo(w, 4); ctx.fill();
      ctx.fillStyle = col2; ctx.beginPath(); ctx.moveTo(-w * 0.1, -h); ctx.lineTo(w * 0.7, -h * 0.6); ctx.lineTo(w, 4); ctx.lineTo(w * 0.1, 4); ctx.fill();
    };
    if (kind === 'meadow') {
      if (k < 0.45) tree(36 + k * 30, 22, '#4fb043', '#2f7a2a');
      else if (k < 0.7) { ctx.fillStyle = '#2f7a2a'; ctx.beginPath(); ctx.arc(-8, -8, 12, 0, TAU); ctx.arc(8, -10, 14, 0, TAU); ctx.fill(); ctx.fillStyle = '#4fb043'; ctx.beginPath(); ctx.arc(-6, -11, 9, 0, TAU); ctx.arc(9, -13, 10, 0, TAU); ctx.fill(); for (const [a, b, c] of [[-10, -14, '#ff6b9a'], [4, -20, '#ffffff'], [12, -8, '#ffd56b'], [-2, -6, '#ff6b9a']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(a, b, 2.5, 0, TAU); ctx.fill(); } }
      else if (k < 0.88) { ctx.fillStyle = '#c9a27e'; for (const px of [-30, 0, 30]) ctx.fillRect(px - 3, -26, 6, 30); ctx.fillStyle = '#e0c09a'; ctx.fillRect(-34, -22, 68, 5); ctx.fillRect(-34, -10, 68, 5); }
      else rock(16, 18, '#8f8f9a', '#6f6f7a');
    } else if (kind === 'desert') {
      if (k < 0.5) {
        ctx.fillStyle = '#3f9a5a'; roundRect(-7, -62, 14, 66, 7); ctx.fill(); roundRect(-24, -42, 11, 26, 5.5); ctx.fill(); ctx.fillRect(-24, -22, 20, 8); roundRect(11, -50, 11, 26, 5.5); ctx.fill(); ctx.fillRect(4, -30, 18, 8);
        ctx.fillStyle = '#5cba72'; ctx.fillRect(-4, -58, 3, 58); ctx.fillStyle = '#2c7a44'; ctx.fillRect(3, -58, 3, 60);
        if (k < 0.2) { ctx.fillStyle = '#ff6b9a'; ctx.beginPath(); ctx.arc(0, -63, 4, 0, TAU); ctx.fill(); }
      } else if (k < 0.75) rock(22, 22, '#b8743c', '#8f5426');
      else { ctx.fillStyle = '#f0e6d0'; ctx.beginPath(); ctx.ellipse(0, -4, 10, 7, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#3a2a1a'; ctx.fillRect(-5, -7, 3, 3); ctx.fillRect(2, -7, 3, 3); ctx.fillStyle = '#e0d4b8'; ctx.fillRect(-16, -2, 32, 3); }
    } else if (kind === 'docks') {
      if (k < 0.35) { ctx.fillStyle = '#30343b'; roundRect(-9, -24, 18, 28, 5); ctx.fill(); ctx.fillStyle = '#ffd23a'; ctx.fillRect(-9, -18, 18, 4); ctx.fillStyle = '#4a4f58'; ctx.fillRect(-12, -26, 24, 5); }
      else if (k < 0.65) { for (const [bx, by] of [[-16, 0], [8, 0], [-4, -24]]) { ctx.fillStyle = '#c2513b'; roundRect(bx - 1, by - 24, 22, 24, 3); ctx.fill(); ctx.fillStyle = '#8a3020'; ctx.fillRect(bx - 1, by - 18, 22, 3); ctx.fillRect(bx - 1, by - 8, 22, 3); } }
      else { ctx.fillStyle = '#3d424c'; ctx.fillRect(-2, -96, 4, 100); ctx.fillRect(-2, -96, 22, 4); ctx.fillStyle = '#fff3b0'; ctx.fillRect(14, -93, 10, 4); const g = ctx.createLinearGradient(0, -90, 0, 0); g.addColorStop(0, 'rgba(255,243,176,0.35)'); g.addColorStop(1, 'rgba(255,243,176,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(14, -90); ctx.lineTo(24, -90); ctx.lineTo(50, 4); ctx.lineTo(-10, 4); ctx.fill(); }
    } else if (kind === 'city') {
      if (k < 0.5) {
        ctx.fillStyle = '#1c1830'; ctx.fillRect(-2, -92, 5, 96); ctx.beginPath(); ctx.moveTo(-2, -92); ctx.quadraticCurveTo(4, -100, 18, -96); ctx.lineTo(18, -92); ctx.quadraticCurveTo(6, -95, 3, -88); ctx.fill();
        ctx.fillStyle = '#fff3b0'; ctx.fillRect(12, -93, 10, 4);
        const g = ctx.createLinearGradient(0, -90, 0, 4); g.addColorStop(0, 'rgba(255,214,140,' + (0.35 + 0.05 * Math.sin(t * 3 + x)) + ')'); g.addColorStop(1, 'rgba(255,214,140,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(12, -90); ctx.lineTo(22, -90); ctx.lineTo(48, 4); ctx.lineTo(-14, 4); ctx.fill();
      } else if (k < 0.75) { ctx.fillStyle = '#2a2640'; ctx.fillRect(-2, -70, 4, 74); ctx.fillStyle = '#4a3f80'; roundRect(-30, -96, 60, 30, 3); ctx.fill(); ctx.fillStyle = ['#ff6b9a', '#5ce1e6', '#ffd56b'][Math.floor(k * 30) % 3]; ctx.font = font(7); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(['RIDE', 'JUMP', 'FLIP'][Math.floor(k * 30) % 3], 0, -81); }
      else { ctx.fillStyle = '#3a3552'; roundRect(-9, -26, 18, 30, 3); ctx.fill(); ctx.fillStyle = '#4a4560'; ctx.fillRect(-11, -28, 22, 5); }
    } else if (kind === 'forest') {
      if (k < 0.5) pine(80 + k * 60, 44, false);
      else if (k < 0.7) { ctx.fillStyle = '#e8e4da'; ctx.fillRect(-4, -80, 8, 84); ctx.fillStyle = '#3a3a3a'; for (let i = 0; i < 6; i++) ctx.fillRect(-4 + (i % 2) * 4, -70 + i * 12, 4, 2); ctx.fillStyle = '#7fae3f'; ctx.beginPath(); ctx.arc(0, -84, 18, 0, TAU); ctx.arc(-10, -70, 12, 0, TAU); ctx.arc(10, -72, 12, 0, TAU); ctx.fill(); }
      else if (k < 0.85) { ctx.fillStyle = '#8a5a35'; ctx.fillRect(-12, -14, 24, 18); ctx.fillStyle = '#c99a6a'; ctx.beginPath(); ctx.ellipse(0, -14, 12, 4, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = '#8a5a35'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(0, -14, 6, 2, 0, 0, TAU); ctx.stroke(); }
      else { for (const [a, s] of [[-8, 1], [6, 0.7]]) { ctx.fillStyle = '#f0e6d0'; ctx.fillRect(a - 2 * s, -10 * s, 4 * s, 12 * s); ctx.fillStyle = '#d7362a'; ctx.beginPath(); ctx.arc(a, -10 * s, 8 * s, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(a - 3 * s, -13 * s, 1.5 * s, 0, TAU); ctx.arc(a + 3 * s, -12 * s, 1.2 * s, 0, TAU); ctx.fill(); } }
    } else if (kind === 'quarry') {
      if (k < 0.45) rock(26, 26, '#8a6d55', '#6c533f');
      else if (k < 0.75) { ctx.fillStyle = '#ff7a2a'; ctx.beginPath(); ctx.moveTo(-8, 4); ctx.lineTo(-3, -20); ctx.lineTo(3, -20); ctx.lineTo(8, 4); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.fillRect(-5, -12, 10, 3); ctx.fillStyle = '#30343b'; ctx.fillRect(-11, 1, 22, 3); }
      else { ctx.fillStyle = '#d9a13b'; ctx.fillRect(-28, -18, 56, 6); ctx.fillStyle = '#30343b'; ctx.fillRect(-24, -12, 4, 16); ctx.fillRect(20, -12, 4, 16); ctx.fillStyle = '#13101c'; for (let i = 0; i < 4; i++) ctx.fillRect(-26 + i * 14, -18, 6, 6); }
    } else if (kind === 'snow') {
      if (k < 0.55) pine(70 + k * 70, 42, true);
      else if (k < 0.75) {
        ctx.fillStyle = '#ffffff'; for (const [a, b] of [[0, -12, 14], [0, -34, 10], [0, -50, 7]].map(([p, q, s]) => [[p, q], s])) { ctx.beginPath(); ctx.arc(a[0], a[1], b, 0, TAU); ctx.fill(); }
        ctx.fillStyle = '#dbe9f6'; ctx.beginPath(); ctx.arc(4, -8, 10, 0, TAU); ctx.fill();
        ctx.fillStyle = '#13101c'; ctx.fillRect(-3, -53, 2, 2); ctx.fillRect(2, -53, 2, 2); ctx.fillRect(-1, -36, 2, 2); ctx.fillRect(-1, -30, 2, 2);
        ctx.fillStyle = '#ff8a3a'; ctx.beginPath(); ctx.moveTo(0, -50); ctx.lineTo(9, -49); ctx.lineTo(0, -47); ctx.fill();
        ctx.fillStyle = '#d7362a'; ctx.fillRect(-8, -44, 16, 3); ctx.fillRect(4, -44, 3, 10);
      } else rock(20, 20, '#8fa6bd', '#6f869d');
    } else if (kind === 'lava') {
      if (k < 0.6) {
        rock(20, 34, '#3b2327', '#2a1719');
        ctx.strokeStyle = 'rgba(255,122,42,' + (0.55 + 0.4 * Math.sin(t * 4 + x)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-8, -26); ctx.lineTo(-3, -14); ctx.lineTo(3, -8); ctx.lineTo(1, 2); ctx.stroke();
      } else {
        ctx.fillStyle = '#2a1719'; ctx.beginPath(); ctx.moveTo(-14, 4); ctx.lineTo(-5, -10); ctx.lineTo(5, -10); ctx.lineTo(14, 4); ctx.fill();
        ctx.fillStyle = '#ff7a2a'; ctx.fillRect(-4, -11, 8, 2);
        for (let i = 0; i < 4; i++) { const ph = (t * 0.5 + i / 4 + k) % 1; ctx.fillStyle = 'rgba(80,60,60,' + (0.45 * (1 - ph)) + ')'; ctx.beginPath(); ctx.arc(Math.sin(ph * 6 + i) * 6, -14 - ph * 60, 5 + ph * 12, 0, TAU); ctx.fill(); }
      }
    } else if (kind === 'factory') {
      if (k < 0.3) { for (const [bx, s2] of [[-14, 0], [10, 0], [-2, -30]]) { ctx.fillStyle = s2 ? '#3b7fc2' : '#c2513b'; roundRect(bx - 11, s2 - 30, 22, 30, 3); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(bx - 11, s2 - 22, 22, 3); ctx.fillRect(bx - 11, s2 - 10, 22, 3); ctx.fillStyle = '#ffd23a'; ctx.fillRect(bx - 4, s2 - 18, 8, 4); } }
      else if (k < 0.55) { ctx.fillStyle = '#4a4f58'; ctx.fillRect(-26, -12, 52, 16); ctx.fillStyle = '#ffd23a'; for (let i = 0; i < 5; i++) ctx.fillRect(-26 + i * 11, -12, 6, 16); ctx.fillStyle = '#30343b'; ctx.fillRect(-30, -16, 60, 5); }
      else if (k < 0.8) {
        ctx.fillStyle = '#5a606a'; ctx.fillRect(-3, -90, 6, 94); ctx.fillStyle = '#30343b'; ctx.fillRect(-12, -96, 24, 10);
        const on = Math.sin(t * 6 + x) > 0; ctx.fillStyle = on ? '#ff8a3a' : '#5a3020'; ctx.beginPath(); ctx.arc(0, -100, 6, Math.PI, 0); ctx.fill();
        if (on) { ctx.fillStyle = 'rgba(255,138,58,0.25)'; ctx.beginPath(); ctx.arc(0, -100, 16, 0, TAU); ctx.fill(); }
      } else { ctx.fillStyle = '#ffd23a'; ctx.beginPath(); ctx.moveTo(0, -46); ctx.lineTo(22, -8); ctx.lineTo(-22, -8); ctx.closePath(); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = OUT; ctx.fillRect(-2, -36, 4, 16); ctx.fillRect(-2, -16, 4, 4); ctx.fillStyle = '#5a606a'; ctx.fillRect(-2, -8, 4, 12); }
    } else if (kind === 'space') {
      if (k < 0.35) {
        ctx.fillStyle = '#8792b0'; ctx.fillRect(-2, -84, 4, 88); ctx.strokeStyle = '#dfe6f5'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, -84, 16, Math.PI * 0.15, Math.PI * 0.85, true); ctx.stroke();
        ctx.fillStyle = Math.sin(t * 4 + x) > 0 ? '#ff5a4a' : '#5a2020'; ctx.beginPath(); ctx.arc(0, -86, 3, 0, TAU); ctx.fill();
      } else if (k < 0.6) { ctx.fillStyle = '#c8d0e4'; roundRect(-22, -26, 44, 28, 5); ctx.fill(); ctx.fillStyle = '#5ce1e6'; ctx.fillRect(-16, -20, 12, 8); ctx.fillStyle = '#ff6b9a'; ctx.fillRect(4, -20, 12, 3); ctx.fillRect(4, -14, 8, 3); ctx.fillStyle = '#8792b0'; ctx.fillRect(-22, -4, 44, 4); }
      else if (k < 0.85) {
        ctx.fillStyle = '#6a7290'; ctx.fillRect(-2, -60, 4, 64);
        ctx.fillStyle = '#2a4a9a'; ctx.fillRect(-36, -70, 30, 20); ctx.fillRect(6, -70, 30, 20);
        ctx.strokeStyle = 'rgba(160,200,255,0.6)'; ctx.lineWidth = 1; for (let i = 0; i < 3; i++) { line(-36 + i * 10, -70, -36 + i * 10, -50); line(6 + i * 10, -70, 6 + i * 10, -50); }
      } else { const a = 0.6 + 0.4 * Math.sin(t * 3 + x); ctx.globalAlpha = a; ctx.fillStyle = '#5ce1e6'; ctx.beginPath(); ctx.arc(0, -10, 6, 0, TAU); ctx.fill(); ctx.globalAlpha = a * 0.3; ctx.beginPath(); ctx.arc(0, -10, 16, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = '#8792b0'; ctx.fillRect(-3, -6, 6, 10); }
    } else if (kind === 'neon') {
      const c = k < 0.5 ? '#ff6b9a' : '#5ce1e6', a = 0.75 + 0.25 * Math.sin(t * 5 + x);
      if (k < 0.7) {
        ctx.fillStyle = '#2b2748'; ctx.fillRect(-3, -96, 6, 100);
        ctx.globalAlpha = a * 0.3; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, -98, 18, 0, TAU); ctx.fill();
        ctx.globalAlpha = a; ctx.fillRect(-14, -102, 28, 8); ctx.globalAlpha = 1;
      } else {
        ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.globalAlpha = a; ctx.lineCap = 'round';
        for (let i = 0; i < 3; i++) { const ph = ((t * 2 + i / 3) % 1); ctx.globalAlpha = a * (1 - Math.abs(ph - 0.5) * 1.4); ctx.beginPath(); ctx.moveTo(-10 + i * 12, -40); ctx.lineTo(-2 + i * 12, -30); ctx.lineTo(-10 + i * 12, -20); ctx.stroke(); }
        ctx.globalAlpha = 1; ctx.lineCap = 'butt';
      }
    }
    ctx.restore();
  }

  /* ---------- Particles ---------- */
  function drawParts(parts) {
    for (const p of parts) {
      const f = clamp(p.life / p.max, 0, 1), age = 1 - f;
      if (p.k === 'puff') {
        ctx.globalAlpha = f * 0.5; ctx.fillStyle = p.c;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + p.grow * age), 0, TAU); ctx.fill();
      } else if (p.k === 'fire') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = f;
        ctx.fillStyle = age < 0.3 ? '#fff3b0' : age < 0.6 ? '#ffb347' : '#ff5a1f';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + p.grow * age), 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      } else if (p.k === 'spark') {
        ctx.globalAlpha = f; ctx.strokeStyle = p.c; ctx.lineWidth = 2; ctx.lineCap = 'round';
        line(p.x, p.y, p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.lineCap = 'butt';
      } else if (p.k === 'txt') {
        ctx.globalAlpha = f; ctx.font = font(p.size); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(13,10,21,0.8)'; ctx.strokeText(p.text, p.x, p.y); ctx.fillStyle = p.c; ctx.fillText(p.text, p.x, p.y);
      } else if (p.k === 'ring') {
        ctx.globalAlpha = f * 0.8; ctx.strokeStyle = 'rgba(' + p.c + ',1)'; ctx.lineWidth = 2 + 4 * f;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.2 + age * 0.8), 0, TAU); ctx.stroke();
      } else {
        ctx.globalAlpha = Math.min(1, f * 2); ctx.fillStyle = p.c;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot || 0);
        if (p.k === 'conf') ctx.fillRect(-p.size / 2, -p.size / 4 * Math.abs(Math.cos(p.rot * 1.3)) - 0.5, p.size, p.size / 2 * Math.abs(Math.cos(p.rot * 1.3)) + 1);
        else ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- Moving platforms, see-saws, blades, boxes and beams ---------- */
  // Behind the ground: a see-saw's post, a sliding platform's rail.
  function drawBodyBack(bd, th) {
    if (bd.kind === 'seesaw') {
      const x = bd.px, y = bd.py + 6;
      ctx.fillStyle = '#3d424c'; ctx.fillRect(x - 6, y, 12, 600);
      ctx.fillStyle = '#5a606a'; ctx.fillRect(x - 6, y, 4, 600);
      ctx.strokeStyle = '#30343b'; ctx.lineWidth = 3;
      for (let yy = y + 30; yy < y + 400; yy += 40) { line(x - 6, yy, x + 6, yy + 20); line(x + 6, yy, x - 6, yy + 20); }
    } else if (bd.kind === 'lift') {
      // A hydraulic ram under the platform.
      const x = bd.px, top = bd.py + (bd.oy || 0) + 18, bot = bd.py + 18;
      if (bot - top > 1) {
        const g = ctx.createLinearGradient(x - 10, 0, x + 10, 0); g.addColorStop(0, '#6a717c'); g.addColorStop(0.4, '#e8edf4'); g.addColorStop(1, '#5a606a');
        ctx.fillStyle = g; ctx.fillRect(x - 8, top, 16, bot - top);
        ctx.fillStyle = '#30343b'; ctx.fillRect(x - 14, top, 28, 6);
      }
      if (bd.secret && bd.state === 0) {
        // A faint hint: arrows glowing up the air above a secret lift.
        for (let i = 0; i < 3; i++) {
          const a = 0.18 + 0.12 * Math.sin(Date.now() / 300 - i);
          ctx.fillStyle = 'rgba(255,255,255,' + a + ')'; const yy = bd.py - 30 - i * 22;
          ctx.beginPath(); ctx.moveTo(x - 10, yy + 6); ctx.lineTo(x, yy - 4); ctx.lineTo(x + 10, yy + 6); ctx.lineTo(x + 6, yy + 6); ctx.lineTo(x, yy); ctx.lineTo(x - 6, yy + 6); ctx.fill();
        }
      }
    } else if (bd.kind === 'mover') {
      const x = bd.px, y = bd.py + 9;
      ctx.strokeStyle = rgba(th.style === 'neon' ? '#5ce1e6' : '#ffffff', 0.25); ctx.lineWidth = 2; ctx.setLineDash([6, 8]);
      line(x - bd.mx, y - bd.my, x + bd.mx, y + bd.my); ctx.setLineDash([]);
      ctx.fillStyle = rgba('#ffffff', 0.3);
      for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(x + d * bd.mx, y + d * bd.my, 4, 0, TAU); ctx.fill(); }
    }
  }
  function drawBody(bd, th, t) {
    const p = bd.pts;
    ctx.save();
    ctx.translate(bd.px + (bd.ox || 0) + (bd.state === 1 ? Math.sin(t * 70) * 1.3 : 0), bd.py + (bd.oy || 0)); ctx.rotate(bd.a || 0); ctx.translate(-bd.px, -bd.py);
    const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
    const path = () => { ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); ctx.closePath(); };
    ctx.lineJoin = 'round';
    if (bd.kind === 'seesaw') {
      path(); ctx.fillStyle = '#5a3418'; ctx.fill();
      ctx.fillStyle = '#b8783a'; ctx.fillRect(x0 + 1, y0 + 1, w - 2, h - 5);
      ctx.fillStyle = '#d99b5a'; ctx.fillRect(x0 + 1, y0 + 1, w - 2, 3);
      ctx.strokeStyle = 'rgba(80,45,20,0.45)'; ctx.lineWidth = 1;
      for (let i = 0; i < 3; i++) line(x0 + 10 + i * 30, y0 + 6 + (i % 2) * 2, x0 + w - 20 - i * 25, y0 + 6 + (i % 2) * 2);
      ctx.fillStyle = '#5a606a'; for (const fx2 of [0.12, 0.5, 0.88]) ctx.fillRect(x0 + w * fx2 - 4, y0, 8, h);
      ctx.fillStyle = '#ffd23a'; ctx.fillRect(x0 + w - 10, y0, 8, 4); ctx.fillRect(x0 + 2, y0, 8, 4);
      ctx.fillStyle = '#2a2e35'; ctx.beginPath(); ctx.arc(bd.px, bd.py + 3, 5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#9aa1ab'; ctx.beginPath(); ctx.arc(bd.px, bd.py + 3, 2, 0, TAU); ctx.fill();
    } else if (bd.kind === 'drop') {
      const look = th.style === 'lava' ? ['#3b2327', '#5a3438', '#ff7a2a'] : th.style === 'snow' ? ['#a8d4ef', '#e4f4ff', '#ffffff'] : th.style === 'neon' ? ['#221d44', '#3a3070', '#ff6b9a'] : ['#7c7f88', '#a3a7b0', '#4a4d55'];
      path(); ctx.fillStyle = look[0]; ctx.fill();
      ctx.fillStyle = look[1]; ctx.fillRect(x0 + 2, y0, w - 4, 6);
      ctx.strokeStyle = look[2]; ctx.lineWidth = th.style === 'lava' ? 2 : 1.5; ctx.globalAlpha = th.style === 'lava' ? 0.6 + 0.4 * Math.sin(t * 5 + x0) : 0.7;
      ctx.beginPath(); ctx.moveTo(x0 + w * 0.3, y0 + 6); ctx.lineTo(x0 + w * 0.42, y0 + 18); ctx.lineTo(x0 + w * 0.36, y0 + 30);
      ctx.moveTo(x0 + w * 0.7, y0 + 8); ctx.lineTo(x0 + w * 0.62, y0 + 20); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x0 + 4, y0 + h - 6, w - 8, 6);
      if (bd.state === 1) { ctx.fillStyle = 'rgba(255,80,60,0.25)'; path(); ctx.fill(); }
    } else {
      const neon = th.style === 'neon';
      path(); ctx.fillStyle = OUT; ctx.fill();
      ctx.fillStyle = neon ? '#2a2260' : '#4a5160'; ctx.fillRect(x0 + 1.5, y0 + 1.5, w - 3, h - 3);
      ctx.fillStyle = neon ? '#5ce1e6' : '#ffd23a'; ctx.fillRect(x0 + 1.5, y0 + 1.5, w - 3, 3);
      ctx.save(); ctx.beginPath(); ctx.rect(x0 + 2, y0 + 6, w - 4, h - 8); ctx.clip();
      ctx.fillStyle = neon ? 'rgba(255,107,154,0.6)' : 'rgba(255,210,58,0.85)';
      for (let i = -h; i < w; i += 16) { ctx.beginPath(); ctx.moveTo(x0 + i, y0 + h); ctx.lineTo(x0 + i + 8, y0 + h); ctx.lineTo(x0 + i + 8 + h, y0); ctx.lineTo(x0 + i + h, y0); ctx.fill(); }
      ctx.restore();
      ctx.fillStyle = neon ? '#5ce1e6' : '#c9ced8'; for (const xx of [x0 + 6, x0 + w - 6]) { ctx.beginPath(); ctx.arc(xx, y0 + h / 2 + 2, 2, 0, TAU); ctx.fill(); }
      if (bd.kind === 'lift') {
        const cx = x0 + w / 2;
        ctx.fillStyle = OUT; roundRect(cx - 14, y0 + 3, 28, 13, 3); ctx.fill();
        ctx.fillStyle = bd.state ? '#b8e65c' : '#ffffff';
        ctx.beginPath(); ctx.moveTo(cx - 7, y0 + 13); ctx.lineTo(cx, y0 + 5); ctx.lineTo(cx + 7, y0 + 13); ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
  }
  // A coin: spins, and bobs a little.
  function drawCoin(c, t) {
    const s = Math.cos(t * 4 + c.x * 0.01), y = c.y + Math.sin(t * 3 + c.x * 0.05) * 2;
    ctx.save(); ctx.translate(c.x, y); ctx.scale(Math.max(0.15, Math.abs(s)), 1);
    ctx.fillStyle = '#9a5a10'; ctx.beginPath(); ctx.arc(0, 1, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = s > 0 ? '#ffd23a' : '#f0b429'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#c98a1a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#fff3b0'; ctx.fillRect(-1.5, -4, 3, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(-3, -4, 2, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // The secret gem: a glowing crystal.
  function drawGem(gm, t) {
    const y = gm.y + Math.sin(t * 2.4) * 4;
    const g = ctx.createRadialGradient(gm.x, y, 2, gm.x, y, 40); g.addColorStop(0, 'rgba(92,225,230,0.55)'); g.addColorStop(1, 'rgba(92,225,230,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(gm.x, y, 40, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(gm.x, y); ctx.scale(0.75 + 0.25 * Math.cos(t * 2), 1);
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(15, -5); ctx.lineTo(0, 18); ctx.lineTo(-15, -5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5ce1e6'; ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(12, -5); ctx.lineTo(0, 14); ctx.lineTo(-12, -5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c8fbff'; ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(12, -5); ctx.lineTo(0, -2); ctx.lineTo(-12, -5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2a8f9a'; ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(12, -5); ctx.lineTo(0, 14); ctx.closePath(); ctx.fill();
    ctx.restore();
    if (Math.sin(t * 5) > 0.7) { ctx.fillStyle = '#ffffff'; ctx.fillRect(gm.x + 6, y - 16, 2, 8); ctx.fillRect(gm.x + 3, y - 13, 8, 2); }
  }
  // A conveyor belt lying on the ground, its stripes running the way it moves.
  function drawBelt(bt, t) {
    const { x1, x2, y, v } = bt;
    ctx.fillStyle = OUT; roundRect(x1 - 2, y - 3, x2 - x1 + 4, 16, 8); ctx.fill();
    ctx.fillStyle = '#2a2d36'; roundRect(x1, y - 1, x2 - x1, 12, 6); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.rect(x1 + 6, y - 1, x2 - x1 - 12, 5); ctx.clip();
    const off = ((t * v) % 24 + 24) % 24, col = v > 0 ? '#b8e65c' : '#ff6b6b';
    ctx.fillStyle = rgba(col, 0.75);
    for (let x = x1 - 24 + off; x < x2 + 24; x += 24) {
      ctx.beginPath();
      if (v > 0) { ctx.moveTo(x, y - 1); ctx.lineTo(x + 6, y - 1); ctx.lineTo(x + 10, y + 2); ctx.lineTo(x + 6, y + 5); ctx.lineTo(x, y + 5); ctx.lineTo(x + 4, y + 2); }
      else { ctx.moveTo(x + 10, y - 1); ctx.lineTo(x + 4, y - 1); ctx.lineTo(x, y + 2); ctx.lineTo(x + 4, y + 5); ctx.lineTo(x + 10, y + 5); ctx.lineTo(x + 6, y + 2); }
      ctx.fill();
    }
    ctx.restore();
    for (const rx of [x1 + 6, x2 - 6]) {
      ctx.save(); ctx.translate(rx, y + 5); ctx.rotate(t * v / 6);
      ctx.fillStyle = '#9aa1ab'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#30343b'; ctx.fillRect(-4, -1, 8, 2); ctx.restore();
    }
  }
  function drawSpinnerPost(sp, th) {
    ctx.fillStyle = '#30343b'; ctx.fillRect(sp.x - 5, sp.y, 10, 600);
    ctx.fillStyle = '#5a606a'; ctx.fillRect(sp.x - 5, sp.y, 3, 600);
  }
  function drawSpinner(sp, t) {
    const a = TAU * (sp.phase + t * sp.speed);
    ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(a);
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.beginPath(); ctx.arc(0, 0, sp.len + 16, 0, TAU); ctx.fill();
    ctx.fillStyle = OUT; roundRect(-sp.len - 2, -7, sp.len * 2 + 4, 14, 6); ctx.fill();
    ctx.fillStyle = '#6a707c'; roundRect(-sp.len, -5, sp.len * 2, 10, 5); ctx.fill();
    ctx.fillStyle = '#9aa1ab'; ctx.fillRect(-sp.len + 4, -4, sp.len * 2 - 8, 2.5);
    ctx.fillStyle = '#ffd23a'; for (let i = -sp.len + 12; i < sp.len - 10; i += 18) ctx.fillRect(i, -5, 6, 10);
    for (const d of [-1, 1]) {
      ctx.save(); ctx.translate(d * sp.len, 0); ctx.rotate(t * 20 * d);
      ctx.fillStyle = '#c9ced8'; ctx.beginPath();
      for (let i = 0; i < 20; i++) { const b = i * Math.PI / 10, r = i % 2 ? 10 : 15; ctx.lineTo(Math.cos(b) * r, Math.sin(b) * r); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5a606a'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#2a2e35'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e8503a'; ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function drawSmash(sm) {
    const n = Math.max(1, Math.round(sm.w / 22)), m = Math.max(1, Math.round(sm.h / 22)), bw = sm.w / n, bh = sm.h / m;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const x = sm.x + i * bw, y = sm.y - (j + 1) * bh;
      ctx.fillStyle = '#8a6236'; ctx.fillRect(x, y, bw, bh);
      ctx.fillStyle = (i + j) % 2 ? '#d9a86a' : '#cf9c5c'; ctx.fillRect(x + 1, y + 1, bw - 2, bh - 2);
      ctx.fillStyle = '#e9c48f'; ctx.fillRect(x + bw / 2 - 2, y + 1, 4, bh - 2);
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(x + 1, y + bh - 4, bw - 2, 3);
      ctx.strokeStyle = 'rgba(90,50,20,0.55)'; ctx.lineWidth = 1; line(x + 4, y + 5, x + 8, y + 5); line(x + 4, y + 8, x + 7, y + 8);
    }
  }
  function drawGate(g, th, t) {
    const on = gateOn(g, t), x = g.x, y = g.y;
    const kind = th.style === 'lava' ? 'fire' : th.style === 'neon' || th.style === 'asphalt' ? 'laser' : 'zap';
    // The parts that hold it: a box on the ground and a cap at the top.
    ctx.fillStyle = OUT; roundRect(x - 11, y - 10, 22, 12, 3); ctx.fill();
    ctx.fillStyle = kind === 'fire' ? '#3b2327' : '#4a5160'; roundRect(x - 9, y - 9, 18, 10, 2); ctx.fill();
    ctx.fillStyle = on === 1 ? '#ff3b2a' : on ? '#ffd23a' : '#7bd84a'; ctx.fillRect(x - 3, y - 7, 6, 3);
    if (kind !== 'fire') {
      ctx.fillStyle = '#30343b'; ctx.fillRect(x - 3, y - g.h - 14, 6, 14); ctx.fillStyle = OUT; roundRect(x - 9, y - g.h - 16, 18, 8, 3); ctx.fill();
      ctx.fillStyle = '#4a5160'; roundRect(x - 7, y - g.h - 15, 14, 6, 2); ctx.fill();
    }
    if (!on) return;
    const a = on === 1 ? 1 : 0.35 * (Math.floor(t * 16) % 2);
    if (!a) return;
    ctx.save(); ctx.globalAlpha = a;
    if (kind === 'fire') {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 9; i++) {
        const u = ((t * 3 + i / 9) % 1), yy = y - 10 - u * (on === 1 ? g.h : 30), r = (on === 1 ? 13 : 6) * (1 - u * 0.5);
        ctx.fillStyle = u < 0.3 ? 'rgba(255,240,170,0.8)' : u < 0.7 ? 'rgba(255,160,60,0.7)' : 'rgba(255,70,30,0.5)';
        ctx.beginPath(); ctx.arc(x + Math.sin(t * 20 + i) * 3, yy, r, 0, TAU); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    } else {
      const col = kind === 'laser' ? (th.style === 'neon' ? '#ff6b9a' : '#ff3b2a') : '#7ad7ff';
      const top = y - g.h - 8, bot = y - 10;
      ctx.fillStyle = rgba(col, 0.18); ctx.fillRect(x - 9, top, 18, bot - top);
      ctx.fillStyle = rgba(col, 0.45); ctx.fillRect(x - 4, top, 8, bot - top);
      if (kind === 'laser') { ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1.5, top, 3, bot - top); }
      else {
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, top);
        for (let yy = top; yy < bot; yy += 10) ctx.lineTo(x + (hash(yy + Math.floor(t * 20)) - 0.5) * 10, yy);
        ctx.lineTo(x, bot); ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* ---------- The bike and the rider ---------- */
  function drawWheelAt(w, bk, front) {
    ctx.save(); ctx.translate(w.x, w.y);
    ctx.fillStyle = '#17171d'; ctx.beginPath(); ctx.arc(0, 0, WR, 0, TAU); ctx.fill();
    ctx.rotate(w.spin || 0);
    ctx.strokeStyle = '#0e0e12'; ctx.lineWidth = 3.4; ctx.beginPath();
    for (let i = 0; i < 18; i++) { const a = i * TAU / 18, c = Math.cos(a), s = Math.sin(a); ctx.moveTo(c * (WR - 1.5), s * (WR - 1.5)); ctx.lineTo(c * (WR + 1.2), s * (WR + 1.2)); }
    ctx.stroke();
    ctx.strokeStyle = '#2e2e3a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, WR - 3, 0, TAU); ctx.stroke();
    ctx.strokeStyle = bk.rim; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(0, 0, WR - 5.2, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(225,230,240,0.8)'; ctx.lineWidth = 0.8; ctx.beginPath();
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12, b = a + (i % 2 ? 0.55 : -0.55); ctx.moveTo(Math.cos(b) * 2.6, Math.sin(b) * 2.6); ctx.lineTo(Math.cos(a) * (WR - 6.2), Math.sin(a) * (WR - 6.2)); }
    ctx.stroke();
    if (front) {
      ctx.strokeStyle = '#b9c0cb'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 5.6, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#3d424c'; for (let i = 0; i < 6; i++) { const a = i * TAU / 6; ctx.fillRect(Math.cos(a) * 5.6 - 0.6, Math.sin(a) * 5.6 - 0.6, 1.2, 1.2); }
    } else {
      ctx.fillStyle = '#3d424c'; ctx.beginPath();
      for (let i = 0; i < 24; i++) { const a = i * TAU / 24, r = i % 2 ? 6.8 : 5.8; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#6a707c'; ctx.beginPath(); ctx.arc(0, 0, 4.2, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = '#d8dde6'; ctx.beginPath(); ctx.arc(0, 0, 2.4, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(w.x, w.y, WR - 0.8, -2.6, -1.3); ctx.stroke();
  }
  const lerp = (a, b, u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
  const poly = (pts, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); ctx.fill(); };
  const OUT = '#13101c';
  // The whole bike at the wheels R, F and the rider's mass B, with the rider on it (withRider) or not.
  function drawBikeAt(R, F, B, bk, lean, tuck, withRider) {
    const dx = F.x - R.x, dy = F.y - R.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    const bl = { x: (B.x - R.x) * ux + (B.y - R.y) * uy, y: (B.y - R.y) * ux - (B.x - R.x) * uy };
    const sag = bl.y + 30, y0 = sag * 0.5;
    drawWheelAt(R, bk, false); drawWheelAt(F, bk, true);
    ctx.save(); ctx.translate(R.x, R.y); ctx.rotate(Math.atan2(uy, ux));
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const pv = { x: 22, y: -11 + y0 };
    // Rear shock.
    const s0 = { x: 10, y: -5 + y0 * 0.45 }, s1 = { x: 19, y: -26 + y0 };
    ctx.strokeStyle = '#2a2e35'; ctx.lineWidth = 4; line(s0.x, s0.y, s1.x, s1.y);
    ctx.strokeStyle = bk.fork; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let i = 0; i <= 8; i++) { const p = lerp(s0, s1, 0.15 + i * 0.08), o = i % 2 ? 3 : -3; ctx.lineTo(p.x + o * 0.92, p.y + o * 0.35); }
    ctx.stroke();
    // Chain and swingarm.
    ctx.strokeStyle = '#4a4f58'; ctx.lineWidth = 1.4; ctx.setLineDash([2, 1.5]);
    line(0, -6.5, pv.x, pv.y - 3.5); line(0, 6, pv.x, pv.y + 2.5); ctx.setLineDash([]);
    ctx.strokeStyle = OUT; ctx.lineWidth = 7; line(0, 0, pv.x, pv.y);
    ctx.strokeStyle = '#3d424c'; ctx.lineWidth = 5; line(0, 0, pv.x, pv.y);
    ctx.strokeStyle = '#8a909c'; ctx.lineWidth = 1.5; line(2, -1.6, pv.x - 1, pv.y - 1.6);
    // Engine.
    poly([17, -23 + y0, 33, -27 + y0, 37, -13 + y0, 30, -7 + y0, 20, -8 + y0], '#33373f');
    poly([24, -31 + y0, 34, -33 + y0, 35, -26 + y0, 25, -24 + y0], '#5a606a');
    ctx.strokeStyle = '#8a909c'; ctx.lineWidth = 1; for (let i = 0; i < 4; i++) line(24.5, -29.5 + i * 1.7 + y0, 34.3, -31.5 + i * 1.7 + y0);
    ctx.fillStyle = '#9aa1ab'; ctx.beginPath(); ctx.arc(24, -14 + y0, 5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#c9ced8'; ctx.beginPath(); ctx.arc(23, -15 + y0, 2, 0, TAU); ctx.fill();
    // Exhaust: out of the front of the engine, round, and back under the seat.
    ctx.beginPath(); ctx.moveTo(35, -27 + y0); ctx.quadraticCurveTo(44, -18 + y0, 36, -10 + y0); ctx.quadraticCurveTo(26, -6 + y0, 16, -18 + y0); ctx.lineTo(6, -21 + y0);
    ctx.strokeStyle = OUT; ctx.lineWidth = 5.5; ctx.stroke(); ctx.strokeStyle = '#c9ced8'; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.strokeStyle = OUT; ctx.lineWidth = 9; line(12, -21 + y0, -7, -25 + y0);
    ctx.strokeStyle = '#d8dde6'; ctx.lineWidth = 7; line(12, -21 + y0, -7, -25 + y0);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; line(10, -23 + y0, -5, -26.5 + y0);
    ctx.fillStyle = '#3d424c'; ctx.beginPath(); ctx.arc(-8, -25.2 + y0, 3, 0, TAU); ctx.fill();
    // Frame.
    ctx.strokeStyle = bk.dark; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(44, -38 + y0); ctx.lineTo(37, -12 + y0); ctx.lineTo(pv.x, pv.y); ctx.lineTo(19, -26 + y0); ctx.lineTo(44, -38 + y0); ctx.stroke();
    // Rear fender and side plate.
    poly([4, -27 + y0, -16, -32 + y0, -18, -29 + y0, -2, -22 + y0, 6, -22 + y0], OUT);
    poly([4, -27.5 + y0, -15, -31 + y0, -16.5, -29 + y0, -1, -23.5 + y0, 6, -23 + y0], bk.body);
    poly([-1, -28.5 + y0, -15, -31 + y0, -15.5, -30 + y0, -1, -27 + y0], 'rgba(255,255,255,0.5)');
    poly([5, -25 + y0, 19, -25 + y0, 17, -15 + y0, 8, -16.5 + y0], OUT);
    poly([6, -24.5 + y0, 18, -24.5 + y0, 16.4, -16 + y0, 8.6, -17.2 + y0], '#f4ecdc');
    ctx.fillStyle = bk.dark; ctx.font = font(5); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(bk.num, 12.2, -20 + y0);
    // Tank and shrouds.
    poly([22, -27 + y0, 40, -39 + y0, 48, -37 + y0, 45, -26 + y0, 35, -18 + y0, 24, -22 + y0], OUT);
    poly([23, -27 + y0, 40, -38 + y0, 47, -36.5 + y0, 44, -26.5 + y0, 35, -19 + y0, 24.5, -22.5 + y0], bk.body);
    poly([35, -19 + y0, 44, -26.5 + y0, 45.5, -23.5 + y0, 37, -16.5 + y0], bk.dark);
    poly([26, -27 + y0, 40, -36 + y0, 43, -35 + y0, 30, -26 + y0], bk.body2);
    poly([38, -30 + y0, 45, -34 + y0, 44, -29 + y0], 'rgba(255,255,255,0.45)');
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round'; line(27, -27.5 + y0, 39, -35.5 + y0); ctx.lineCap = 'butt';
    // Seat.
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.moveTo(-2, -28 + y0); ctx.quadraticCurveTo(14, -32 + y0, 31, -30 + y0); ctx.lineTo(30, -25 + y0); ctx.lineTo(0, -24 + y0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#25262f'; ctx.beginPath(); ctx.moveTo(-1, -27.5 + y0); ctx.quadraticCurveTo(14, -31 + y0, 30, -29.5 + y0); ctx.lineTo(29, -26 + y0); ctx.lineTo(1, -25 + y0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(2, -28 + y0); ctx.quadraticCurveTo(14, -30.6 + y0, 27, -29.4 + y0); ctx.stroke();
    // Front fork, fender and number plate.
    const head = { x: 44, y: -39 + y0 }, ax = { x: BASE, y: 0 };
    const up0 = lerp(head, ax, 0.02), up1 = lerp(head, ax, 0.58), lo0 = lerp(head, ax, 0.5);
    ctx.strokeStyle = OUT; ctx.lineWidth = 7; line(up0.x, up0.y, ax.x, ax.y);
    ctx.strokeStyle = bk.fork; ctx.lineWidth = 4.6; line(up0.x, up0.y, up1.x, up1.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.2; line(up0.x - 1.2, up0.y + 0.4, up1.x - 1.2, up1.y + 0.4);
    ctx.strokeStyle = '#2a2e35'; ctx.lineWidth = 5.6; line(lo0.x, lo0.y, ax.x, ax.y);
    const g0 = lerp(head, ax, 0.62), g1 = lerp(head, ax, 0.92);
    ctx.strokeStyle = bk.body; ctx.lineWidth = 3; line(g0.x - 2.5, g0.y, g1.x - 2.5, g1.y);
    ctx.fillStyle = '#5a606a'; ctx.fillRect(head.x - 3, head.y - 2, 7, 6);
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.moveTo(41, -29 + y0); ctx.quadraticCurveTo(58, -36 + y0, 74, -26 + y0); ctx.lineTo(72, -22 + y0); ctx.quadraticCurveTo(58, -30 + y0, 43, -25 + y0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = bk.body; ctx.beginPath(); ctx.moveTo(42, -28.5 + y0); ctx.quadraticCurveTo(58, -35 + y0, 73, -26 + y0); ctx.lineTo(71.6, -23.5 + y0); ctx.quadraticCurveTo(58, -30.5 + y0, 43.5, -26 + y0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(46, -29.5 + y0); ctx.quadraticCurveTo(58, -34 + y0, 68, -28.5 + y0); ctx.stroke();
    poly([44, -48 + y0, 51, -45 + y0, 52, -33 + y0, 46, -32 + y0], OUT);
    poly([45, -47 + y0, 50.4, -44.6 + y0, 51.2, -34 + y0, 46.6, -33 + y0], '#f4ecdc');
    ctx.fillStyle = bk.dark; ctx.font = font(4); ctx.fillText(bk.num, 48.3, -39.5 + y0);
    // Handlebar and footpeg.
    ctx.strokeStyle = OUT; ctx.lineWidth = 4.5; line(head.x, head.y - 1, 41, -47 + y0);
    ctx.strokeStyle = '#3d424c'; ctx.lineWidth = 2.6; line(head.x, head.y - 1, 41, -47 + y0);
    ctx.fillStyle = bk.body2; ctx.fillRect(42, -44.5 + y0, 3, 3);
    ctx.fillStyle = '#5a606a'; ctx.fillRect(19.5, -13 + y0, 6, 2.6);
    if (withRider) drawRider(pose(bl, lean, sag, tuck), bk, false);
    ctx.restore();
    ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  }
  // The rider's body from its joints (in the bike's frame, or in the world for the rag doll).
  function drawRider(P, bk, loose) {
    const bone = (a, b, w, col) => {
      ctx.strokeStyle = OUT; ctx.lineWidth = w + 3; line(a.x, a.y, b.x, b.y);
      ctx.strokeStyle = col; ctx.lineWidth = w; line(a.x, a.y, b.x, b.y);
    };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const { hip, sh, head, knee, ankle, elbow, hand } = P;
    let toe = P.toe;
    if (loose || !toe) { const sx = ankle.x - knee.x, sy = ankle.y - knee.y, l = Math.hypot(sx, sy) || 1; toe = { x: ankle.x + sy / l * 8, y: ankle.y - sx / l * 8 }; }
    // Body, with a stripe down the front.
    bone(hip, sh, 12, bk.suit);
    const tx = sh.x - hip.x, ty = sh.y - hip.y, tl = Math.hypot(tx, ty) || 1, nx = -ty / tl, ny = tx / tl;
    ctx.strokeStyle = bk.suit2; ctx.lineWidth = 3; line(hip.x + nx * 3.2 + tx * 0.1, hip.y + ny * 3.2 + ty * 0.1, sh.x + nx * 3.2 - tx * 0.05, sh.y + ny * 3.2 - ty * 0.05);
    ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 2.5; line(hip.x - nx * 3 + tx * 0.2, hip.y - ny * 3 + ty * 0.2, sh.x - nx * 3 - tx * 0.1, sh.y - ny * 3 - ty * 0.1);
    // Helmet.
    const hx = head.x - sh.x, hy = head.y - sh.y, hl = Math.hypot(hx, hy) || 1;
    ctx.save(); ctx.translate(head.x, head.y); ctx.rotate(Math.atan2(hx / hl, -hy / hl));
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(0, 0, 11, 0, TAU); ctx.fill();
    poly([2, 1, 13, 2, 11, 11, 0, 10], OUT);
    ctx.fillStyle = bk.helmet; ctx.beginPath(); ctx.arc(0, 0, 9.5, 0, TAU); ctx.fill();
    poly([2.5, 2, 11.5, 3, 9.8, 9.5, 0.5, 8.6], bk.helmet);
    poly([5, 6, 10.5, 6.5, 9.6, 9, 2, 8.4], bk.helmet2);
    ctx.strokeStyle = bk.helmet2; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.arc(0, 0, 6.2, Math.PI * 1.05, Math.PI * 1.62); ctx.stroke();
    poly([-3, -9, 15, -7.5, 14, -4, -1, -5.6], OUT); poly([-2, -8.2, 14, -6.8, 13.2, -4.8, -1, -6.2], bk.helmet2);
    ctx.strokeStyle = '#1c1d26'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(0, -1, 9.2, Math.PI * 0.85, Math.PI * 1.15); ctx.stroke();
    ctx.fillStyle = OUT; roundRect(3, -4.6, 9.5, 6.2, 2.4); ctx.fill();
    ctx.fillStyle = bk.visor; roundRect(4, -3.8, 7.8, 4.6, 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(5, -3, 3, 1.2);
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(-3, -4.5, 4, 2.6, -0.5, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(-4.2, -5.2, 1.2, 0, TAU); ctx.fill();
    ctx.restore();
    // Leg, with a tall boot and a knee pad.
    bone(hip, knee, 9, bk.pants);
    bone(knee, ankle, 7.5, bk.pants);
    const bt = lerp(knee, ankle, 0.42);
    bone(bt, ankle, 8.5, bk.boot);
    bone(ankle, toe, 6.5, bk.boot);
    ctx.strokeStyle = '#3d424c'; ctx.lineWidth = 2; line(ankle.x + (ankle.x - knee.x) * 0.12, ankle.y + (ankle.y - knee.y) * 0.12 + 1, toe.x, toe.y + 2.5);
    ctx.fillStyle = bk.suit2; ctx.beginPath(); ctx.arc(knee.x, knee.y, 3.6, 0, TAU); ctx.fill();
    // Arm and glove.
    bone(sh, elbow, 6.5, bk.suit);
    bone(elbow, hand, 6, bk.suit);
    ctx.strokeStyle = bk.suit2; ctx.lineWidth = 2; const e2 = lerp(elbow, hand, 0.7); line(e2.x, e2.y, hand.x, hand.y);
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(hand.x, hand.y, 4.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#25262f'; ctx.beginPath(); ctx.arc(hand.x, hand.y, 3.3, 0, TAU); ctx.fill();
    ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  }

  /* ---------- Menus: buttons and icons ---------- */
  const WORLD = { meadow: 'MEADOW', desert: 'DESERT DUNES', docks: 'THE DOCKS', city: 'CITY AT DUSK', forest: 'FOREST', quarry: 'QUARRY', snow: 'SNOWY MOUNTAINS',
    lava: 'LAVA FIELDS', neon: 'NEON CITY', canyon: 'DESERT CANYON', factory: 'INDUSTRIAL FACTORY', space: 'SPACE STATION' };
  const titleButtons = () => [{ act: 'play', x: W / 2 - 120, y: 204, w: 240, h: 60 }, { act: 'garage', x: W / 2 - 100, y: 276, w: 200, h: 46 }];
  const mapButtons = () => [{ act: 'back', x: 14, y: 12, w: 92, h: 28 }, { act: 'garage', x: 18, y: 358, w: 136, h: 52 }, { act: 'ride', x: W - 154, y: 358, w: 136, h: 52 }];
  function garageButtons(g) {
    const out = [{ act: 'back', x: 14, y: 12, w: 92, h: 28 }, { act: 'prev', x: 30, y: 176, w: 44, h: 44 }, { act: 'next', x: 326, y: 176, w: 44, h: 44 }, { act: 'bike', x: 90, y: 340, w: 220, h: 54 }];
    UPGRADES.forEach((u, j) => out.push({ act: 'up', j, x: 408, y: 180 + j * 45, w: 364, h: 40 }));
    return out;
  }
  // A big rounded button with a gold, cyan or grey face. price: a coin price to show under the label.
  function bigButton(b, label, color, size, price, t, pulse) {
    const { x, y, w, h } = b, bob = pulse || label === 'PLAY' ? Math.sin(t * 4) * 1.5 : 0;
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; roundRect(x + 2, y + 5, w, h, 12); ctx.fill();
    const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, shade(color, 0.12)); g.addColorStop(1, shade(color, -0.28));
    ctx.fillStyle = g; roundRect(x, y - bob, w, h, 12); ctx.fill();
    ctx.strokeStyle = '#13101c'; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2; roundRect(x + 3.5, y + 3.5 - bob, w - 7, h - 7, 9); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.32)'; roundRect(x + 6, y + 4 - bob, w - 12, h * 0.36, 8); ctx.fill();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = font(size); ctx.fillStyle = '#13101c';
    const ly = y + h / 2 - bob + (price != null ? -7 : 1);
    ctx.fillText(label, x + w / 2, ly, w - 16);
    if (price != null) { ctx.font = font(8); ctx.fillText(price.toLocaleString('en'), x + w / 2 - 6, ly + 17); drawCoinIcon(x + w / 2 + ctx.measureText(price.toLocaleString('en')).width / 2 + 4, ly + 16, 6); }
  }
  function smallButton(b, label) {
    glossBox(b.x, b.y, b.w, b.h, 9);
    ctx.font = font(7); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f4ecdc'; ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.w - 10);
  }
  function coinChip(xr, y, n, big) {
    const txt = n.toLocaleString('en');
    ctx.font = font(big ? 10 : 8); const w = ctx.measureText(txt).width + (big ? 40 : 32);
    glossBox(xr - w, y - (big ? 14 : 11), w, big ? 28 : 22, big ? 14 : 11);
    drawCoinIcon(xr - w + (big ? 15 : 12), y, big ? 8 : 6.5);
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffd56b'; ctx.fillText(txt, xr - (big ? 12 : 9), y + 1);
  }
  function drawCoinIcon(x, y, r) {
    ctx.fillStyle = '#9a5a10'; ctx.beginPath(); ctx.arc(x, y + 1, r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd23a'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#4a2a06'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y + 0.5, r + 0.3, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#c98a1a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r * 0.65, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#fff3b0'; ctx.fillRect(x - r * 0.15, y - r * 0.45, r * 0.3, r * 0.9);
  }
  function drawGemIcon(x, y, r) {
    ctx.fillStyle = '#5ce1e6'; ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.85, y - r * 0.3); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.85, y - r * 0.3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c8fbff'; ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.85, y - r * 0.3); ctx.lineTo(x - r * 0.85, y - r * 0.3); ctx.closePath(); ctx.fill();
  }
  // A medal: 0 none (an empty ring), 1 bronze, 2 silver, 3 gold.
  function drawMedal(x, y, r, m) {
    if (!m) { ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r - 1, 0, TAU); ctx.stroke(); return; }
    const c = [null, ['#e0a070', '#9a5a2a'], ['#e8edf4', '#8a94a6'], ['#ffd56b', '#b8741a']][m];
    ctx.fillStyle = m === 3 ? '#ff6b6b' : m === 2 ? '#5c8ae6' : '#7ad36b';
    ctx.beginPath(); ctx.moveTo(x - r * 0.7, y - r * 1.5); ctx.lineTo(x - r * 0.1, y - r * 0.4); ctx.lineTo(x + r * 0.1, y - r * 0.4); ctx.lineTo(x + r * 0.7, y - r * 1.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c[1]; ctx.beginPath(); ctx.arc(x, y + 1, r, 0, TAU); ctx.fill();
    ctx.fillStyle = c[0]; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.fillStyle = c[1]; ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, TAU); ctx.fill();
    ctx.fillStyle = c[0]; ctx.beginPath(); ctx.arc(x - r * 0.1, y - r * 0.1, r * 0.4, 0, TAU); ctx.fill();
  }
  // The icon for each ability. f: 0..1 how charged it is (draws a sweep while it charges).
  function drawAbilityIcon(x, y, r, kind, f) {
    ctx.fillStyle = f >= 1 ? 'rgba(92,225,230,0.25)' : 'rgba(13,10,21,0.6)'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    if (f < 1) { ctx.fillStyle = 'rgba(92,225,230,0.35)'; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.closePath(); ctx.fill(); }
    ctx.strokeStyle = f >= 1 ? '#5ce1e6' : 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
    const s = r / 16;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = ctx.strokeStyle = f >= 1 ? '#ffffff' : 'rgba(255,255,255,0.6)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (kind === 'nitro') { ctx.beginPath(); ctx.moveTo(-9, 6); ctx.lineTo(3, -10); ctx.lineTo(1, -1); ctx.lineTo(9, -3); ctx.lineTo(-3, 11); ctx.lineTo(-1, 2); ctx.closePath(); ctx.fill(); }
    else if (kind === 'hop') { ctx.beginPath(); ctx.moveTo(-8, 2); ctx.lineTo(0, -7); ctx.lineTo(8, 2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-8, 9); ctx.lineTo(0, 0); ctx.lineTo(8, 9); ctx.stroke(); }
    else if (kind === 'grip') { ctx.beginPath(); ctx.arc(0, -1, 7, Math.PI, 0); ctx.lineTo(7, 7); ctx.moveTo(-7, -1); ctx.lineTo(-7, 7); ctx.stroke(); ctx.fillRect(-10, 6, 6, 4); ctx.fillRect(4, 6, 6, 4); }
    else if (kind === 'focus') { ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(0, 0); ctx.lineTo(4, 3); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(0, 0, 8, -2.4, 1.2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(8 * Math.cos(1.2) + 4, 8 * Math.sin(1.2) - 2); ctx.lineTo(8 * Math.cos(1.2), 8 * Math.sin(1.2)); ctx.lineTo(8 * Math.cos(1.2) - 1, 8 * Math.sin(1.2) - 6); ctx.stroke(); ctx.fillRect(-6, -1, 12, 2.5); }
    ctx.restore(); ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  }
  function drawUpIcon(x, y, key) {
    ctx.fillStyle = 'rgba(13,10,21,0.6)'; ctx.beginPath(); ctx.arc(x, y, 13, 0, TAU); ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = '#ffd56b'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    if (key === 'engine') { ctx.strokeRect(x - 7, y - 4, 12, 9); ctx.fillRect(x - 4, y - 8, 6, 3); line(x + 5, y, x + 8, y); }
    else if (key === 'susp') { ctx.beginPath(); for (let i = 0; i <= 6; i++) ctx.lineTo(x + (i % 2 ? 5 : -5), y - 8 + i * 2.7); ctx.stroke(); }
    else if (key === 'grip') { ctx.beginPath(); ctx.arc(x, y, 7, 0, TAU); ctx.stroke(); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; line(x + Math.cos(a) * 7, y + Math.sin(a) * 7, x + Math.cos(a) * 9.5, y + Math.sin(a) * 9.5); } }
    else if (key === 'brakes') { ctx.beginPath(); ctx.arc(x, y, 7, 0, TAU); ctx.stroke(); ctx.fillRect(x - 2, y - 9, 4, 6); }
    else { ctx.beginPath(); ctx.moveTo(x - 8, y + 4); ctx.lineTo(x + 8, y + 4); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x - 4, y - 6); ctx.lineTo(x + 4, y - 6); ctx.closePath(); ctx.stroke(); }
    ctx.lineCap = 'butt';
  }
  function wrapText(text, x, y, maxW, lh) {
    const words = Arcade.say(text).split(' '); let lineTxt = '';
    for (const w of words) {
      const test = lineTxt ? lineTxt + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && lineTxt) { ctx.fillText(lineTxt, x, y); y += lh; lineTxt = w; } else lineTxt = test;
    }
    if (lineTxt) ctx.fillText(lineTxt, x, y);
  }

  /* ---------- Fingers and the mouse ---------- */
  const cv = typeof document !== 'undefined' && typeof document.getElementById === 'function' && document.getElementById('cv');
  if (cv && !window.FR_NO_DOM) {
    const mine = () => { const c = Arcade.current(); return c && c.id === 'fliprider' && Arcade.playing(); };
    const toGame = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; };
    cv.addEventListener('pointerdown', (e) => { if (!mine()) return; if (e.pointerType === 'touch') game.touchy = true; game.touch('down', e.pointerId, toGame(e)); });
    cv.addEventListener('pointermove', (e) => { if (mine() && game.fingers.has(e.pointerId)) game.touch('move', e.pointerId, toGame(e)); });
    const up = (e) => game.touch('up', e.pointerId);
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    if (typeof window.addEventListener === 'function') window.addEventListener('blur', () => game.fingers.clear());
  }

  // For tests: ?frtest puts the game on window.FR.
  game._t = { LEVELS, BIKES, compile, THEMES, crusherY, sawPos, macePos, pose };
  if (typeof location !== 'undefined' && /[?&]frtest/.test(location.search)) window.FR = game;
  Arcade.register('fliprider', game);
  Arcade.on('own', () => { if (game.save) game.save = loadSave(); }); // Another player on this device (OWN_SAVES in js/arcade.js), maybe in the middle of a level.
  Arcade.on('saves', () => { // This player's save from another device (SAVES in js/arcade.js). A level that is being ridden goes on.
    if (!game.save) return;
    game.save = loadSave(); game.bikeSel = game.bikeIdx();
    if ((Arcade.current() || {}).id === 'fliprider') setScore(totalOf(game.save));
  });
})();
