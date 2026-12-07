/* Flip Rider (game id "fliprider"): a side-view motorbike stunt game with hand-made levels.
   Loaded on demand by js/arcade.js the first time the game is opened.

   The bike is three masses: the rear wheel, the front wheel and the rider. A stiff bar keeps the wheels apart and two
   springs hold the rider up, so the bike bounces on its suspension. The rear wheel is driven by the engine and grips the
   ground through friction, so it can spin, skid and pull wheelies. Leaning turns the whole bike (strongly in the air).
   Hitting anything with the rider's head or body is a crash: the rider flies off and starts again at the last checkpoint.

   Each level has a time for 2 and 3 stars. Every flip landed takes time off: 1 s for a single, 2.5 s for a double,
   4.5 s for a triple. A level's points are 1000 x (3-star time / your time), so beating the 3-star time is worth more than 1000.
   The leaderboard score is the total of your best points on every level. Finishing a level ends the "game" in the
   shell (over()), so the score is saved and the top 10 shows; Play again goes back to the level map.

   Keys: up / W gas, down / S brake and reverse, left / A lean back, right / D lean forward, R restart the level.
   Phone or tablet: lean buttons on the left, brake and gas on the right (sideways). */
(() => {
  const { ctx, clamp, font, sfx, setScore, over, pop, shake } = Arcade;

  const W = 800, H = 450;
  const G = 1150;          // Gravity, px/s².
  const WR = 15;           // Wheel radius.
  const BASE = 58;         // Wheelbase: rear axle to front axle.
  const MAXS = 660;        // Top speed of the rear wheel (px/s at the tyre).
  const REV = 170;         // Top speed backwards.
  const BOOST = 1050;      // Speed after a boost pad.
  const MU = 1.15, MI = 0.35; // Tyre grip, and how heavy a wheel's spin is next to the wheel itself.
  const ENGINE = 5600;     // How hard the engine spins the rear wheel up (px/s² at the tyre).
  const K_SUS = 6000, C_SUS = 55; // The rider's springs.
  const SUB = 2;           // Physics steps per shell step (the shell steps at 1/120 s).
  const TAU = Math.PI * 2;
  const KEY = 'arcade:fliprider-levels';
  const TOUCH = typeof matchMedia === 'function' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);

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

  /* ---------- Looks of each place ---------- */
  // sky: top and bottom of the sky. far / mid: the two far-away layers. dirt, speck: the ground and its little stones.
  // top: the grass or sand on top. deco: what stands along the track. sun: sun or moon colour (null: none).
  const THEMES = {
    meadow: { sky: ['#4fb4f5', '#c6efff'], far: '#93bfe0', mid: '#5ea866', farKind: 'mountains', midKind: 'hills', dirt: '#7b4a2b', speck: '#5d3720', top: '#6fd34a', top2: '#3f9a30', deco: 'meadow', sun: '#fff6c8' },
    desert: { sky: ['#ffbe6b', '#ffeec6'], far: '#e3a874', mid: '#cf8a50', farKind: 'mesas', midKind: 'dunes', dirt: '#c77a3c', speck: '#a3602c', top: '#f4c76f', top2: '#d79a48', deco: 'desert', sun: '#fff2b0' },
    docks: { sky: ['#6aa9e6', '#e0f0ff'], far: '#8aa0bd', mid: '#4d6888', farKind: 'cranes', midKind: 'containers', dirt: '#5b6068', speck: '#454a52', top: '#9aa1ab', top2: '#6c727c', deco: 'docks', sun: '#ffffff' },
    city: { sky: ['#2c2a6e', '#ff8f78'], far: '#4a3f86', mid: '#2a2352', farKind: 'towers', midKind: 'buildings', dirt: '#37324c', speck: '#2a2640', top: '#ffcc4d', top2: '#b88a2a', deco: 'city', sun: '#ffd9a0' },
    forest: { sky: ['#8fd0ff', '#e8f8ff'], far: '#5f9a7c', mid: '#2f6b4a', farKind: 'mountains', midKind: 'pines', dirt: '#5a3b25', speck: '#422a19', top: '#52c24f', top2: '#2e8a30', deco: 'forest', sun: '#fff6c8' },
    quarry: { sky: ['#f7c98d', '#fff1da'], far: '#bd9f84', mid: '#94785f', farKind: 'mesas', midKind: 'rocks', dirt: '#8a6d55', speck: '#6c533f', top: '#c9a37f', top2: '#a07f5f', deco: 'quarry', sun: '#fff6d0' },
    snow: { sky: ['#9fcbff', '#f0f8ff'], far: '#cfe2f4', mid: '#a4c0dc', farKind: 'mountains', midKind: 'pines', dirt: '#7c96b0', speck: '#61798f', top: '#ffffff', top2: '#cfe0f0', deco: 'snow', sun: '#ffffff' },
    lava: { sky: ['#2a0c18', '#b2361f'], far: '#521c25', mid: '#2e1016', farKind: 'volcano', midKind: 'rocks', dirt: '#3b2327', speck: '#2a1719', top: '#ff7a2a', top2: '#b8421a', deco: 'lava', sun: null },
    neon: { sky: ['#0b0a2a', '#43206f'], far: '#2b2462', mid: '#191539', farKind: 'towers', midKind: 'buildings', dirt: '#1d1a33', speck: '#2b2748', top: '#5ce1e6', top2: '#2a8f9a', deco: 'neon', sun: '#f4ecdc' },
    canyon: { sky: ['#ff9460', '#ffd98a'], far: '#c46a4a', mid: '#933f32', farKind: 'mesas', midKind: 'rocks', dirt: '#8f4a35', speck: '#6f3527', top: '#e0965a', top2: '#b06a3a', deco: 'desert', sun: '#fff0b0' },
  };

  /* ---------- Building a level ---------- */
  // Levels are written as a ride from left to right with a cursor (x, y). y grows downwards, like the screen.
  // Ground pieces are polylines; solid is below them. A gap ends a piece and starts a new one further on.
  function builder() {
    const L = {
      pieces: [], blocks: [], loops: [], planks: [], spikes: [], saws: [], tnts: [], crushers: [], maces: [],
      boosts: [], springs: [], cps: [], pits: [], finish: null, maxY: 0, minY: 0,
    };
    let x = -260, y = 0;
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
      slope(len, dy) { x += len; y += dy; add(); return b; },
      // Smooth S-curve up (dy < 0) or down.
      ease(len, dy) { return smooth(len, (t) => dy * (1 - Math.cos(Math.PI * t)) / 2); },
      // A bump (h > 0) or a dip (h < 0) that ends at the same height.
      hill(len, h) { return smooth(len, (t) => -h * (1 - Math.cos(TAU * t)) / 2); },
      // A kicker: flat at the start, steep at the lip.
      kick(len, h) { return smooth(len, (t) => -h * (1 - Math.cos(t * Math.PI / 2))); },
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
        cur = [[x, y + 900], [x, y]]; L.pieces.push(cur); add();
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
        cur = [[x, y + 900], [x, y]]; L.pieces.push(cur); add();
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
        return b.block([[x0, y], [x0 + w, y - h], [x0 + w, y]], kind);
      },
      // Traps. dx is measured from the cursor; they sit on the ground at the cursor's height.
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
  // par: [3-star time, 2-star time] in seconds (after flip bonuses).
  const LEVELS = [
    { name: 'First Gear', theme: 'meadow', par: [12, 17], build(b) {
      b.flat(420).hill(420, 50).flat(160).ease(300, -50).flat(140).ease(260, 50).flat(180)
        .kick(150, 40).gap(150, 10).land(200, 30).flat(200).cp()
        .hill(500, 80).flat(140).ease(300, 60).flat(120)
        .kick(170, 55).gap(210, 20).land(260, 50).flat(160)
        .hill(360, 40).flat(120).hill(360, 40).flat(160);
    } },
    { name: 'Dune Hopper', theme: 'desert', par: [17, 24], build(b) {
      b.flat(420).ease(320, -70).ease(320, 70).flat(160)
        .kick(170, 60).gap(220, 30).land(280, 90).flat(260)
        .hill(420, 70).flat(200).cp()
        .flat(460).kick(180, 70).gap(240, 40).land(300, 110).flat(200)
        .jump(150, 50).spikes(40, 130).flat(380)
        .ease(400, -120).flat(60).land(300, 120).flat(300).cp()
        .flat(450).kick(200, 90).gap(300, 60).land(320, 150).flat(200)
        .hill(380, 60).flat(160);
    } },
    { name: 'Crate Yard', theme: 'docks', par: [15, 21], build(b) {
      b.flat(460).wedge(0, 110, 40).crate(110, 40).flat(450)
        .wedge(0, 120, 50).crate(120, 50).crate(170, 50).flat(560)
        .jump(150, 45).spikes(40, 130).flat(360).cp()
        .flat(450).wedge(0, 140, 60).platform(140, 60, 280, 24).spikes(170, 220).flat(640)
        .jump(150, 45).tnt(100).flat(360)
        .kick(160, 50).gap(220, 30).land(200, 20).flat(300).cp()
        .flat(400).wedge(0, 130, 55).flat(130).step(-55).flat(200).step(55).flat(200)
        .jump(150, 45).tnt(80).tnt(116).flat(360)
        .hill(400, 50).flat(160);
    } },
    { name: 'Loop Town', theme: 'city', par: [18, 25], build(b) {
      b.flat(320).boost(80).flat(260).loop(105).flat(400).cp()
        .flat(400).hill(420, 60).flat(200)
        .kick(160, 55).gap(230, 30).land(240, 25).flat(200)
        .boost(20).flat(220).loop(115).flat(300)
        .jump(150, 50).spikes(50, 110).flat(360).cp()
        .flat(450).kick(170, 60).gap(250, 30).land(200, 30).flat(300)
        .jump(150, 45).tnt(100).flat(300)
        .ease(300, -60).flat(100).boost(0).flat(240).loop(100).flat(160)
        .land(300, 60).flat(160);
    } },
    { name: 'Saw Mill', theme: 'forest', par: [16, 23], build(b) {
      b.flat(420).jump(150, 45).saw(90, 20, 20).flat(400)
        .hill(400, 70).flat(200).bridge(360, 6).flat(300).cp()
        .flat(300).saw(150, 150, 30, 0, 70, 2.2).flat(400)
        .kick(160, 55).gap(220, 30).land(220, 25).flat(300)
        .jump(150, 45).saw(90, 20, 20, 30, 0, 1.6).flat(400).cp()
        .flat(400).bridge(420, 7).flat(160).ease(300, -60).flat(100)
        .saw(120, 150, 34).saw(320, 150, 34).flat(460)
        .land(320, 60).flat(120).hill(340, 40).flat(160);
    } },
    { name: 'Spring Fever', theme: 'quarry', par: [23, 32], build(b) {
      b.flat(500).spring(100, 1000).flat(260).step(-180).flat(400).land(300, 180).flat(200)
        .mace(200, 240, 150, 1.0, 2.6).flat(500).cp()
        .flat(450).spring(0, 1000).flat(150).gap(400, 0).flat(500)
        .hill(360, 60).flat(200).mace(160, 240, 140, 1.15, 2.2, 0.5).flat(400)
        .kick(160, 55).gap(240, 40).land(260, 15).flat(300).cp()
        .flat(450).spring(40, 1150).flat(300).step(-200).flat(200).jump(120, 30).spikes(40, 100).flat(260)
        .land(300, 200).flat(200).mace(180, 240, 140, 1.1, 2.4).flat(400)
        .hill(400, 60).flat(160);
    } },
    { name: 'TNT Quarry', theme: 'canyon', par: [21, 29], build(b) {
      b.flat(420).jump(150, 45).tnt(100).flat(360)
        .crusher(200, 80, 180, 2.4).flat(460).cp()
        .flat(450).kick(170, 60).gap(200, 30).land(240, 30).flat(200)
        .jump(150, 45).tnt(80).tnt(116).flat(320).crusher(120, 80, 180, 2.2, 0.5).flat(400).cp()
        .flat(400).bridge(360, 6).flat(160).crusher(160, 80, 190, 2.6).crusher(360, 80, 190, 2.6, 0.9).flat(560)
        .jump(160, 50).tnt(100).flat(300).kick(140, 40).gap(170, 30).land(260, 10).flat(160);
    } },
    { name: 'Frost Peak', theme: 'snow', par: [21, 29], build(b) {
      b.flat(400).ease(400, -100).flat(300).kick(150, 40).gap(240, 80).land(320, 160).flat(200)
        .boost(20).flat(250).loop(110).flat(300).cp()
        .flat(400).ease(500, -150).flat(100).roofSpikes(140, 160, 118).flat(400)
        .land(400, 150).flat(100).kick(200, 80).gap(300, 40).land(340, 140).flat(300).cp()
        .flat(400).bridge(400, 6).flat(120).ease(300, -60).flat(60).saw(120, 150, 28, 0, 60, 2.0).flat(300)
        .boost(0).flat(200).loop(100).flat(100).land(300, 100).flat(160);
    } },
    { name: 'Lava Run', theme: 'lava', par: [24, 33], build(b) {
      b.flat(450).kick(160, 50).gap(220, 40).land(240, 40).flat(300)
        .saw(100, 150, 30, 0, 70, 1.8).flat(300)
        .crusher(140, 80, 190, 2.0).flat(400).cp()
        .flat(450).kick(180, 65).gap(220, 40).land(280, 90).flat(300)
        .bridge(380, 7).flat(200).jump(150, 45).tnt(100).flat(360).cp()
        .flat(400).mace(160, 240, 150, 1.1, 2.0).saw(400, 150, 30, 0, 70, 1.6, 0.4).flat(600)
        .spring(60, 950).flat(80).gap(360, -40).flat(800).crusher(120, 80, 190, 2.2, 0.6).flat(400)
        .boost(0).flat(200).loop(105).flat(160).land(320, 120).flat(160);
    } },
    { name: 'Neon Finale', theme: 'neon', par: [29, 40], build(b) {
      b.flat(320).boost(60).flat(220).loop(110).flat(300)
        .kick(170, 60).gap(250, 30).land(260, 80).flat(260).cp()
        .flat(400).jump(150, 45).saw(90, 20, 20).flat(400)
        .spring(60, 1050).flat(240).step(-180).flat(300).land(260, 180).flat(200)
        .crusher(140, 80, 200, 2.2).flat(400).cp()
        .flat(400).bridge(400, 7).flat(160).mace(140, 240, 150, 1.15, 2.2).flat(400)
        .ease(400, -140).roofSpikes(200, 160, 118).flat(500).land(400, 140).flat(300).cp()
        .flat(450).kick(200, 80).gap(240, 40).land(320, 120).flat(100).boost(30).flat(200).loop(115).flat(260)
        .jump(150, 45).spikes(50, 110).flat(360).hill(360, 50).flat(160);
    } },
  ];

  // Turns a level's ride into collision segments, a few per 128 px column so each wheel only checks what is near it.
  const COL = 128;
  function compile(def, i) {
    const b = builder();
    def.build(b);
    b.finish();
    const L = b.L;
    L.def = def; L.index = i; L.theme = THEMES[def.theme];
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
    for (const p of L.pieces) for (let k = 1; k < p.length; k++) seg(p[k - 1][0], p[k - 1][1], p[k][0], p[k][1]);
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
    L.deathY = L.maxY + 520;
    L.length = L.finish.x;
    L.start = { x: 60, y: 0 };
    // Things to look at along the track: only on gentle ground, away from walls, traps and loops.
    L.deco = [];
    const r = rng(1000 + i * 77);
    for (const p of L.pieces) {
      for (let k = 1; k < p.length; k++) {
        const [ax, ay] = p[k - 1], [bx, by] = p[k];
        if (bx - ax < 10 || Math.abs(by - ay) / (bx - ax) > 0.25) continue;
        for (let xx = ax + r() * 200; xx < bx; xx += 160 + r() * 260) {
          if (xx < -150 || xx > L.finish.x + 500) continue;
          const busy = L.loops.some((lp) => Math.abs(xx - lp.cx) < lp.r + 40) || L.tnts.some((t) => Math.abs(xx - t.x) < 50)
            || L.cps.some((c) => Math.abs(xx - c.x) < 40) || Math.abs(xx - L.finish.x) < 90 || L.springs.some((s) => Math.abs(xx - s.x) < 60);
          if (busy) continue;
          L.deco.push({ x: xx, y: ay + (by - ay) * (xx - ax) / (bx - ax), k: r(), s: 0.75 + r() * 0.5, back: r() < 0.65 });
        }
      }
    }
    return L;
  }

  /* ---------- Saved progress ---------- */
  // { lv: { "0": { t: 21.37, pts: 1023, st: 3 }, ... } }
  function loadSave() {
    try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); if (v && typeof v.lv === 'object') return v; } catch (e) {}
    return { lv: {} };
  }
  function writeSave(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  const totalOf = (s) => Object.values(s.lv).reduce((a, v) => a + (v.pts || 0), 0);
  const starsOf = (s) => Object.values(s.lv).reduce((a, v) => a + (v.st || 0), 0);
  const fmtT = (t) => { const cs = Math.max(0, Math.round(t * 100)), m = Math.floor(cs / 6000); return m + ':' + String(Math.floor(cs / 100) % 60).padStart(2, '0') + '.' + String(cs % 100).padStart(2, '0'); };
  const flipBonus = (n) => n + (n - 1) * n / 4; // 1, 2.5, 4.5, 7 seconds.

  /* ---------- Engine sound ---------- */
  // A low buzzing note that follows the rear wheel. It goes quiet by itself when the game stops being stepped (paused, closed).
  const engine = {
    osc: null, gain: null, filt: null, last: 0,
    set(rpm, load) {
      const ac = sfx.ac;
      if (!sfx.on || !ac) { this.quiet(); return; }
      try {
        if (!this.osc) {
          this.osc = ac.createOscillator(); this.osc.type = 'sawtooth';
          this.filt = ac.createBiquadFilter(); this.filt.type = 'lowpass'; this.filt.frequency.value = 600;
          this.gain = ac.createGain(); this.gain.gain.value = 0;
          this.osc.connect(this.filt); this.filt.connect(this.gain); this.gain.connect(ac.destination); this.osc.start();
        }
        const t = ac.currentTime;
        this.osc.frequency.setTargetAtTime(48 + rpm * 120, t, 0.04);
        this.filt.frequency.setTargetAtTime(380 + rpm * 900 + load * 300, t, 0.05);
        this.gain.gain.setTargetAtTime(0.018 + load * 0.016, t, 0.05);
        this.last = Date.now();
      } catch (e) {}
    },
    quiet() { try { if (this.gain && sfx.ac) this.gain.gain.setTargetAtTime(0, sfx.ac.currentTime, 0.03); } catch (e) {} },
    stop() { try { if (this.osc) this.osc.stop(); } catch (e) {} this.osc = null; this.gain = null; this.filt = null; },
  };
  if (typeof setInterval === 'function') setInterval(() => { if (engine.osc && Date.now() - engine.last > 150) engine.quiet(); }, 120);

  /* ---------- Small helpers ---------- */
  const near = (L, x0, x1) => {
    const out = [], c0 = Math.floor(x0 / COL), c1 = Math.floor(x1 / COL);
    for (let c = c0; c <= c1; c++) { const g = L.grid.get(c); if (g) for (const s of g) if (!out.includes(s)) out.push(s); }
    return out;
  };
  const active = (s) => {
    if (s.plank) return s.plank.state < 2;
    if (s.loop) return s.zone === 'both' || (s.zone === 'in' ? s.loop.state === 0 : s.loop.state === 1);
    return true;
  };
  const wrap = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
  const circleRect = (cx, cy, r, x, y, w, h) => { const qx = clamp(cx, x, x + w), qy = clamp(cy, y, y + h); return (cx - qx) ** 2 + (cy - qy) ** 2 < r * r; };
  function spring(a, b, rest, dt) {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001, ux = dx / d, uy = dy / d;
    const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
    const f = (K_SUS * (d - rest) + C_SUS * rel) * dt;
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

  /* ---------- The game ---------- */
  const game = {
    W, H, color: 'var(--gold)', title: 'Flip Rider', label: 'Points',
    intro: 'Ride the bike to the finish. Lean to land on both wheels and flip for time bonuses.',
    hint: TOUCH
      ? 'Left: lean back / forward. Right: brake / gas.'
      : '<kbd>↑</kbd> gas <kbd>↓</kbd> brake <kbd>←</kbd> <kbd>→</kbd> lean, <kbd>R</kbd> restart, <kbd>P</kbd> pause',
    keys: new Set(), fingers: new Map(), touchy: TOUCH,
    sel: 0, phase: 'menu',

    reset() {
      this.save = loadSave();
      this.keys.clear(); this.fingers.clear();
      this.phase = 'menu';
      if (this.next != null) { this.sel = this.next; this.next = null; }
      this.sel = clamp(this.sel, 0, this.unlocked() - 1);
      this.menuT = 0;
      this.L = null;
      setScore(totalOf(this.save));
    },
    stop() { engine.stop(); },
    unlocked() {
      let n = 1;
      for (let i = 0; i < LEVELS.length; i++) if (this.save.lv[i]) n = i + 2;
      return Math.min(n, LEVELS.length);
    },

    /* ----- Starting, crashing and finishing ----- */
    startLevel(i) {
      this.levelIdx = i;
      this.L = compile(LEVELS[i], i);
      this.phase = 'ride';
      this.time = 0; this.going = false; this.bonus = 0; this.flips = 0; this.t = 0;
      this.cp = -1; this.parts = []; this.pending = null; this.doneT = 0;
      this.spawn(this.L.start.x, this.L.start.y);
      this.cam = { x: this.bike.B.x - W * 0.32, y: this.bike.B.y - H * 0.6 };
      Arcade.banner(LEVELS[i].name.toUpperCase(), { sub: 'LEVEL ' + (i + 1), color: '#ffd56b', hold: 700 });
    },
    // Puts a fresh bike on the ground at x (the ground there is flat, at height y).
    spawn(x, y) {
      const L = this.L;
      for (const lp of L.loops) lp.state = 0;
      for (const t of L.tnts) t.gone = false;
      for (const p of L.planks) { p.state = 0; p.t = 0; p.dy = 0; p.vy = 0; }
      const cy = y - WR - 0.5;
      const wheel = (wx) => ({ x: wx, y: cy, vx: 0, vy: 0, m: 1, s: 0, spin: 0, contact: false, nx: 0, ny: -1 });
      const R = wheel(x - BASE / 2), F = wheel(x + BASE / 2);
      const B = { x: R.x + 24, y: cy - 30, vx: 0, vy: 0, m: 1.6 };
      this.bike = { R, F, B, lRB: Math.hypot(24, 30), lFB: Math.hypot(BASE - 24, 30), air: 0, acc: 0, ang: 0, w: 0, lean: 0, ragdoll: null };
      this.crashed = 0;
      this.pending = null;
    },
    crash(why) {
      if (this.crashed || this.phase !== 'ride') return;
      const k = this.bike, { B } = k;
      const f = this.frame();
      this.crashed = 1.35;
      this.pending = null;
      k.ragdoll = { x: B.x + f.ux * 4 + f.upx * 20, y: B.y + f.uy * 4 + f.upy * 20, vx: B.vx * 0.8 + (fx() - 0.5) * 120, vy: B.vy * 0.8 - 220, a: k.ang, w: (fx() - 0.5) * 14 };
      for (let i = 0; i < 14; i++) this.part(B.x, B.y, (fx() - 0.5) * 400, -fx() * 300, 0.6, i % 2 ? '#ffd56b' : '#ffffff', 3);
      sfx.tone(160, 0.35, 'sawtooth', 0.06, 50); sfx.hit();
      shake(why === 'boom' ? 10 : 6, 320);
    },
    respawn() {
      const L = this.L, c = this.cp >= 0 ? L.cps[this.cp] : L.start;
      this.spawn(c.x, c.y);
      this.cam.x = this.bike.B.x - W * 0.32;
    },
    finishLevel() {
      const i = this.levelIdx, def = LEVELS[i];
      const T = Math.max(this.time - this.bonus, def.par[0] * 0.5);
      const st = T <= def.par[0] ? 3 : T <= def.par[1] ? 2 : 1;
      const pts = Math.round(1000 * def.par[0] / T);
      const prev = this.save.lv[i];
      const firstAll = !LEVELS.every((_, j) => this.save.lv[j]);
      const better = !prev || pts > prev.pts;
      this.save.lv[i] = { t: better ? T : Math.min(prev.t, T), pts: better ? pts : prev.pts, st: Math.max(st, prev ? prev.st : 0) };
      writeSave(this.save);
      const total = totalOf(this.save);
      setScore(total);
      if (LEVELS.every((_, j) => this.save.lv[j]) && firstAll) Arcade.stat('riderdone');
      if (LEVELS.every((_, j) => this.save.lv[j] && this.save.lv[j].st === 3)) Arcade.stat('ridergold');
      this.next = Math.min(i + 1, LEVELS.length - 1);
      const stars = '★'.repeat(st) + '☆'.repeat(3 - st);
      const flipTxt = this.flips ? ' ' + this.flips + ' flip' + (this.flips > 1 ? 's' : '') + ' took ' + this.bonus.toFixed(1) + ' s off.' : '';
      const msg = stars + ' Time ' + fmtT(T) + '.' + flipTxt + ' ' + pts.toLocaleString('en') + ' points' + (better && prev ? ' (new best)' : '') + '. Total: ' + total.toLocaleString('en') + '.';
      engine.quiet();
      over(total, msg, 'Level ' + (i + 1) + ' clear!');
    },

    /* ----- Input ----- */
    key(e, down) {
      if (down) this.keys.add(e.code); else this.keys.delete(e.code);
      if (!down || e.repeat) return;
      if (this.phase === 'menu') {
        const n = this.unlocked();
        if (e.code === 'ArrowRight' || e.code === 'KeyD') this.sel = (this.sel + 1) % n;
        else if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.sel = (this.sel + n - 1) % n;
        else if (e.code === 'ArrowDown' || e.code === 'KeyS') this.sel = Math.min(n - 1, this.sel + 5);
        else if (e.code === 'ArrowUp' || e.code === 'KeyW') this.sel = Math.max(0, this.sel - 5);
        else if (e.code === 'Enter' || e.code === 'Space') { this.keys.clear(); this.startLevel(this.sel); }
        else if (/^Digit[0-9]$/.test(e.code)) { const d = (+e.code.slice(5) + 9) % 10; if (d < n) { this.keys.clear(); this.startLevel(d); } }
        return;
      }
      if (this.phase === 'ride') {
        if (e.code === 'KeyR') this.startLevel(this.levelIdx);
        else if (e.code === 'KeyM') { this.sel = this.levelIdx; this.phase = 'menu'; engine.quiet(); }
      }
    },
    touch(kind, id, p) {
      if (kind === 'up') { this.fingers.delete(id); return; }
      if (kind === 'down') {
        if (this.phase === 'menu') {
          const n = this.unlocked();
          for (let i = 0; i < LEVELS.length; i++) {
            const r = tileRect(i);
            if (p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h) { if (i < n) { this.sel = i; this.startLevel(i); } else sfx.hit(); return; }
          }
          return;
        }
        if (this.phase === 'ride') {
          if (Math.hypot(p.x - (W - 34), p.y - 30) < 26) { this.startLevel(this.levelIdx); return; }
          if (Math.hypot(p.x - (W - 88), p.y - 30) < 26) { this.sel = this.levelIdx; this.phase = 'menu'; engine.quiet(); return; }
        }
      }
      this.fingers.set(id, p);
    },
    buttons() {
      const y = H - 56;
      return [
        { act: 'back', x: 62, y, r: 44 }, { act: 'fwd', x: 168, y, r: 44 },
        { act: 'brake', x: W - 168, y, r: 44 }, { act: 'gas', x: W - 62, y, r: 44 },
      ];
    },
    readInput() {
      if (this.bot) return this.bot(this);
      const k = this.keys;
      const i = {
        gas: k.has('ArrowUp') || k.has('KeyW'), brake: k.has('ArrowDown') || k.has('KeyS'),
        back: k.has('ArrowLeft') || k.has('KeyA'), fwd: k.has('ArrowRight') || k.has('KeyD'),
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
      return { gas: i.gas, brake: i.brake, lean: (i.fwd ? 1 : 0) - (i.back ? 1 : 0) };
    },

    /* ----- Physics ----- */
    frame() {
      const { R, F } = this.bike;
      const dx = F.x - R.x, dy = F.y - R.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
      return { ux, uy, upx: uy, upy: -ux };
    },
    update(dt) {
      if (this.phase === 'menu') { this.menuT += dt; return; }
      const inp = this.readInput();
      if (this.phase === 'ride' && !this.going && (inp.gas || inp.brake || inp.lean)) this.going = true;
      const h = dt / SUB;
      for (let s = 0; s < SUB; s++) this.step(h, this.crashed || this.phase === 'done' ? { gas: false, brake: this.phase === 'done', lean: 0 } : inp);
      this.t += dt;
      if (this.phase === 'ride' && this.going && !this.crashed) this.time += dt;
      const k = this.bike, { B, R } = k;
      // Flip bonus waits a moment after landing, in case the landing turns into a crash.
      if (this.pending && !this.crashed) {
        this.pending.t -= dt;
        if (this.pending.t <= 0) {
          const p = this.pending, b = flipBonus(p.n);
          this.bonus += b; this.flips += p.n; this.pending = null;
          const name = (p.n === 2 ? 'DOUBLE ' : p.n === 3 ? 'TRIPLE ' : p.n > 3 ? p.n + 'X ' : '') + p.kind;
          pop(W / 2, 130, name + ' -' + b.toFixed(1) + 's', '#ffd56b', p.n > 1 ? 14 : 12);
          if (p.n >= 2) Arcade.stat('riderflip2');
          sfx.tone(784, 0.08, 'square', 0.04); setTimeout(() => sfx.tone(1175, 0.12, 'square', 0.04), 80);
        }
      }
      // Crashed: count down, then back to the last checkpoint.
      if (this.crashed) {
        this.crashed -= dt;
        const rd = k.ragdoll;
        if (rd) {
          rd.vy += G * dt; rd.x += rd.vx * dt; rd.y += rd.vy * dt; rd.a += rd.w * dt;
          const hit = this.circleHit(rd, 10, 0.35, 0.7);
          if (hit) rd.w *= 0.9;
        }
        if (this.crashed <= 0) { this.respawn(); return; }
      }
      // Checkpoints and the finish.
      const L = this.L;
      if (this.phase === 'ride' && !this.crashed) {
        for (let i = this.cp + 1; i < L.cps.length; i++) {
          if (B.x >= L.cps[i].x) {
            this.cp = i;
            Arcade.banner('CHECKPOINT', { color: '#b8e65c', size: 14, hold: 500, y: 110 });
            sfx.tone(988, 0.1, 'square', 0.04); setTimeout(() => sfx.tone(1319, 0.14, 'square', 0.04), 90);
          }
        }
        if (B.x >= L.finish.x) {
          this.phase = 'done'; this.doneT = 1.1;
          for (let i = 0; i < 40; i++) this.part(L.finish.x, L.finish.y - 120 - fx() * 40, (fx() - 0.5) * 500, -fx() * 400, 1.2, ['#ffd56b', '#5ce1e6', '#ff6b9a', '#b8e65c'][i % 4], 4, 0.5);
          sfx.win();
        }
        // Stuck on an edge with the gas held: after 3 seconds, back to the checkpoint.
        this.stuck = inp.gas && Math.hypot(B.vx, B.vy) < 12 ? (this.stuck || 0) + dt : 0;
        if (this.stuck > 3) { this.stuck = 0; this.crash('stuck'); }
        if (B.y > L.deathY || L.pits.some((p) => B.x > p.x1 && B.x < p.x2 && B.y > p.y)) this.crash('fall');
      }
      if (this.phase === 'done') {
        this.doneT -= dt;
        if (this.doneT <= 0) { this.finishLevel(); return; }
      }
      // Sound.
      const load = this.crashed || this.phase !== 'ride' ? 0 : inp.gas ? 1 : 0;
      engine.set(Math.min(1.3, Math.abs(R.s) / MAXS), load);
      // Particles.
      for (const p of this.parts) { p.vy += (p.g ?? 1) * 600 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
      this.parts = this.parts.filter((p) => p.life > 0);
      if (this.parts.length > 260) this.parts.splice(0, this.parts.length - 260);
      // Exhaust and dust.
      if (!this.crashed && this.phase === 'ride') {
        const f = this.frame();
        if (inp.gas && fx() < dt * 30) this.part(R.x - f.ux * 4 + f.upx * 16, R.y - f.uy * 4 + f.upy * 16, -f.ux * 60, -f.uy * 60 - 30, 0.45, 'rgba(220,220,230,0.6)', 5, -0.1);
        if (R.contact && inp.gas && Math.abs(R.s - (R.vx * -R.ny + R.vy * R.nx)) > 90 && fx() < dt * 60) this.part(R.x + R.nx * -WR, R.y + 12, -R.s * 0.2 + (fx() - 0.5) * 60, -fx() * 120, 0.5, this.L.theme.top2, 4);
      }
      // Camera: the bike sits a third of the way in, looking a little ahead when it is fast.
      const tx = B.x - W * 0.32 + clamp(B.vx * 0.3, -100, 180), ty = B.y - H * 0.6 + clamp(B.vy * 0.12, -60, 80);
      this.cam.x += (tx - this.cam.x) * Math.min(1, dt * 4.5);
      this.cam.y += (ty - this.cam.y) * Math.min(1, dt * 3.5);
      this.cam.y = Math.min(this.cam.y, L.maxY + 140 - H);
    },
    part(x, y, vx, vy, life, c, size, g) { this.parts.push({ x, y, vx, vy, life, max: life, c, size, g }); },

    step(dt, inp) {
      const L = this.L, k = this.bike, { R, F, B } = k, ms = [R, F, B];
      for (const m of ms) m.vy += G * dt;
      spring(R, B, k.lRB, dt); spring(F, B, k.lFB, dt);
      // Whole-bike spin: worked out around the centre of mass.
      let M = 0, cx = 0, cy = 0;
      for (const m of ms) { M += m.m; cx += m.m * m.x; cy += m.m * m.y; }
      cx /= M; cy /= M;
      let I = 0, Lm = 0;
      for (const m of ms) { const rx = m.x - cx, ry = m.y - cy; I += m.m * (rx * rx + ry * ry); Lm += m.m * (rx * m.vy - ry * m.vx); }
      const w = Lm / I; k.w = w;
      const air = k.air > 0.05;
      const turn = (dw) => { for (const m of ms) { const rx = m.x - cx, ry = m.y - cy; m.vx -= dw * ry; m.vy += dw * rx; } };
      if (!this.crashed) {
        if (inp.lean) {
          const maxW = air ? 7.2 : 4.6, acc = air ? 16 : 13;
          if (inp.lean > 0 ? w < maxW : w > -maxW) turn(inp.lean * acc * dt);
        } else if (air) turn(-w * Math.min(1, 0.9 * dt));
        // Engine and brakes.
        if (inp.gas) R.s = Math.min(MAXS, R.s + (R.s < 0 ? 9000 : R.contact ? ENGINE * (1 - 0.55 * Math.max(0, R.s) / MAXS) : 3000) * dt);
        else if (inp.brake) {
          for (const wh of [R, F]) {
            if (wh.s > 25) wh.s = Math.max(0, wh.s - 7000 * dt);
            else if (wh === R) wh.s = Math.max(-REV, wh.s - 2500 * dt);
          }
        } else R.s *= 1 - 0.25 * dt;
      }
      k.lean += ((this.crashed ? 0 : inp.lean) - k.lean) * Math.min(1, dt * 10);
      for (const m of ms) { m.x += m.vx * dt; m.y += m.vy * dt; }
      keep(R, F, BASE, BASE);
      keep(R, B, k.lRB * 0.72, k.lRB * 1.18); keep(F, B, k.lFB * 0.72, k.lFB * 1.18);
      // Moving planks.
      for (const p of L.planks) {
        if (p.state === 1) { p.t -= dt; if (p.t <= 0) p.state = 2; }
        if (p.state === 2) { p.vy += G * dt; p.dy += p.vy * dt; }
      }
      // Ground contact.
      R.contact = this.wheelHit(R, dt); F.contact = this.wheelHit(F, dt);
      this.circleHit(B, 11, 0, 0.1);
      keep(R, F, BASE, BASE);
      R.spin += R.s / WR * dt; F.spin += F.s / WR * dt;
      // Air time and flips. The bike's angle is counted up while no wheel touches.
      const ang = Math.atan2(F.y - R.y, F.x - R.x);
      if (R.contact || F.contact) {
        if (k.air > 0.25 && !this.crashed) {
          const a = Math.abs(k.acc), n = Math.floor((a + 0.9) / TAU);
          if (n > 0) this.pending = { n, kind: k.acc < 0 ? 'BACKFLIP' : 'FRONTFLIP', t: 0.3 };
        }
        k.air = 0; k.acc = 0;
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
        for (const [q, r] of parts) if (Math.hypot(q.x - p.x, q.y - p.y) < sw.r + r - 3) { this.crash('saw'); return; }
      }
      for (const m of L.maces) {
        const p = macePos(m, t);
        for (const [q, r] of parts) if (Math.hypot(q.x - p.x, q.y - p.y) < 20 + r - 2) { this.crash('mace'); return; }
      }
      for (const c of L.crushers) {
        const y = crusherY(c, t);
        for (const [q, r] of parts) if (circleRect(q.x, q.y, r - 1, c.x, y - 80, c.w, 80)) { this.crash('crush'); return; }
      }
      for (const tn of L.tnts) {
        if (tn.gone) continue;
        for (const [q, r] of parts) {
          if (circleRect(q.x, q.y, r, tn.x - 14, tn.y - 34, 28, 34)) {
            tn.gone = true;
            for (let i = 0; i < 36; i++) this.part(tn.x, tn.y - 18, (fx() - 0.5) * 700, -fx() * 600, 0.4 + fx() * 0.6, ['#ffd56b', '#ff8a3a', '#e8503a', '#444'][i % 4], 3 + fx() * 5, 0.6);
            sfx.tone(90, 0.5, 'sawtooth', 0.08, 30);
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
            if (!bp.fired || t - bp.fired > 0.5) { sfx.tone(440, 0.25, 'square', 0.04, 1320); bp.fired = t; }
          }
        }
      }
      for (const w of [R, F]) {
        for (const sp of L.springs) {
          if (w.x > sp.x - 6 && w.x < sp.x + sp.w + 6 && w.y + WR > sp.y - 20 && w.y < sp.y && B.vy > -sp.power * 0.5) {
            for (const m of ms) m.vy = -sp.power;
            sp.squash = 1;
            sfx.tone(220, 0.25, 'triangle', 0.06, 880);
          }
        }
      }
    },
    // A wheel against the ground: pushes it out, and its tyre grips (or skids) along the surface.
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
        if (nx * s.nx + ny * s.ny < 0.2) { nx = s.nx; ny = s.ny; }
        const pen = WR - (d > 0.01 ? d : 0);
        w.x += nx * pen; w.y += ny * pen;
        const vn = w.vx * nx + w.vy * ny;
        let jn = 0;
        if (vn < 0) { jn = -vn; const e = jn > 320 ? 0.12 : 0; w.vx -= nx * vn * (1 + e); w.vy -= ny * vn * (1 + e); }
        const tx = -ny, ty = nx, vt = w.vx * tx + w.vy * ty;
        const avg = (vt + w.s * MI) / (1 + MI), lim = MU * jn + 1.2;
        const dv = clamp(avg - vt, -lim, lim);
        w.vx += tx * dv; w.vy += ty * dv; w.s -= dv / MI;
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
        const vn = m.vx * nx + m.vy * ny;
        if (vn < 0) { m.vx -= nx * vn * (1 + bounce); m.vy -= ny * vn * (1 + bounce); }
        const tx = -ny, ty = nx, vt = m.vx * tx + m.vy * ty;
        m.vx -= tx * vt * fric; m.vy -= ty * vt * fric;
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
    sideways() { return TOUCH && typeof innerWidth === 'number' && innerHeight > innerWidth * 1.05; },
    draw() {
      if (this.phase === 'menu' || !this.L) { this.drawMenu(); return; }
      const L = this.L, th = L.theme, cam = this.cam;
      drawSky(th, cam);
      ctx.save();
      ctx.translate(-Math.round(cam.x), -Math.round(cam.y));
      const x0 = cam.x - 80, x1 = cam.x + W + 80;
      for (const d of L.deco) if (d.back && d.x > x0 - 60 && d.x < x1 + 60) drawDeco(th.deco, d, this.t);
      for (const lp of L.loops) if (lp.cx + lp.r + 30 > x0 && lp.cx - lp.r - 30 < x1) drawLoop(lp, th);
      drawGround(L, cam, th);
      for (const bl of L.blocks) drawBlock(bl, th);
      for (const p of L.planks) if (p.x2 > x0 && p.x1 < x1) drawPlank(p);
      for (const bp of L.boosts) if (bp.x + bp.w > x0 && bp.x < x1) drawBoost(bp, this.t);
      for (const sp of L.springs) { if (sp.x > x0 - 60 && sp.x < x1) drawSpring(sp); sp.squash = Math.max(0, sp.squash - 0.05); }
      L.cps.forEach((c, i) => { if (c.x > x0 - 40 && c.x < x1 + 40) drawFlag(c, i <= this.cp, this.t); });
      if (L.finish.x > x0 - 100 && L.finish.x < x1 + 100) drawFinish(L.finish, this.t);
      for (const s of L.spikes) if (s.x + s.w > x0 && s.x < x1) drawSpikes(s);
      for (const tn of L.tnts) if (!tn.gone && tn.x > x0 - 30 && tn.x < x1 + 30) drawTnt(tn, this.t);
      for (const sw of L.saws) drawSaw(sw, this.t, x0, x1);
      for (const m of L.maces) drawMace(m, this.t, x0, x1);
      for (const c of L.crushers) if (c.x + c.w > x0 && c.x < x1) drawCrusher(c, this.t);
      this.drawBike();
      for (const d of L.deco) if (!d.back && d.x > x0 - 60 && d.x < x1 + 60) drawDeco(th.deco, d, this.t);
      for (const p of this.parts) {
        ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
        ctx.fillStyle = p.c;
        const s = p.size * (p.g < 0 ? 1 + (1 - p.life / p.max) * 1.5 : 1);
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      this.drawHud();
      if (this.touchy) this.drawButtons();
      if (this.sideways()) turnPhone();
    },
    drawBike() {
      const k = this.bike, { R, F, B } = k;
      const f = this.frame(), ang = Math.atan2(f.uy, f.ux);
      drawWheel(R); drawWheel(F);
      // Everything else in the bike's own frame: x from the rear axle to the front axle, y up is negative.
      ctx.save();
      ctx.translate(R.x, R.y); ctx.rotate(ang);
      const bl = { x: (B.x - R.x) * f.ux + (B.y - R.y) * f.uy, y: (B.x - R.x) * -f.upx + (B.y - R.y) * -f.upy };
      const fl = { x: (F.x - R.x) * f.ux + (F.y - R.y) * f.uy, y: 0 };
      const sag = bl.y + 30; // How far the suspension is squashed.
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      // Swingarm and exhaust.
      ctx.strokeStyle = '#3a3f4a'; ctx.lineWidth = 5; line(0, 0, 22, -14 + sag * 0.3);
      ctx.strokeStyle = '#c9ced8'; ctx.lineWidth = 5; line(2, -16 + sag * 0.4, 24, -18 + sag * 0.4);
      ctx.fillStyle = '#3a3f4a'; ctx.fillRect(-2, -19 + sag * 0.4, 6, 6);
      // Fork.
      ctx.strokeStyle = '#d8dde6'; ctx.lineWidth = 4; line(fl.x, 0, 44, -32 + sag * 0.5);
      // Body: frame, tank, seat, fenders.
      const y0 = sag * 0.5;
      ctx.fillStyle = '#ff6a2a';
      ctx.beginPath(); ctx.moveTo(14, -18 + y0); ctx.lineTo(44, -30 + y0); ctx.lineTo(40, -18 + y0); ctx.lineTo(24, -10 + y0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff8a3a';
      ctx.beginPath(); ctx.moveTo(24, -24 + y0); ctx.lineTo(42, -33 + y0); ctx.lineTo(45, -27 + y0); ctx.lineTo(30, -20 + y0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1c1d26';
      ctx.beginPath(); ctx.moveTo(4, -26 + y0); ctx.lineTo(28, -27 + y0); ctx.lineTo(26, -22 + y0); ctx.lineTo(6, -21 + y0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff6a2a';
      ctx.beginPath(); ctx.moveTo(-10, -22 + y0); ctx.lineTo(8, -27 + y0); ctx.lineTo(10, -22 + y0); ctx.lineTo(-6, -19 + y0); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(fl.x - 14, -20 + y0 * 0.5); ctx.lineTo(fl.x + 6, -22 + y0 * 0.5); ctx.lineTo(fl.x + 2, -18 + y0 * 0.5); ctx.lineTo(fl.x - 12, -16 + y0 * 0.5); ctx.closePath(); ctx.fill();
      // Number plate.
      ctx.fillStyle = '#f4ecdc'; ctx.fillRect(42, -40 + y0, 9, 10);
      ctx.fillStyle = '#1c1d26'; ctx.font = font(6); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('7', 46.5, -34.5 + y0);
      // Handlebar.
      ctx.strokeStyle = '#1c1d26'; ctx.lineWidth = 3; line(42, -38 + y0, 38, -42 + y0);
      // The rider (not when thrown off).
      if (!this.crashed) drawRider(bl, k.lean, y0, this.inp && this.inp.gas);
      ctx.restore();
      if (this.crashed && k.ragdoll) {
        const rd = k.ragdoll;
        ctx.save(); ctx.translate(rd.x, rd.y); ctx.rotate(rd.a);
        drawRider({ x: 0, y: 8 }, 0, 0, false, true);
        ctx.restore();
      }
    },
    drawHud() {
      const L = this.L, def = LEVELS[this.levelIdx];
      // Progress along the level.
      const prog = clamp(this.bike.B.x / L.finish.x, 0, 1);
      ctx.fillStyle = 'rgba(13,10,21,0.45)'; ctx.fillRect(0, 0, W, 5);
      ctx.fillStyle = '#ffd56b'; ctx.fillRect(0, 0, W * prog, 5);
      ctx.fillStyle = '#b8e65c';
      for (const c of L.cps) ctx.fillRect(W * c.x / L.finish.x - 1, 0, 3, 5);
      // Level name.
      ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      panel(10, 12, 230, 36);
      ctx.font = font(8); ctx.fillStyle = '#a39abb'; ctx.fillText('LEVEL ' + (this.levelIdx + 1), 20, 23);
      ctx.font = font(10); ctx.fillStyle = '#f4ecdc'; ctx.fillText(def.name.toUpperCase(), 20, 38);
      // Timer and the next star time.
      const T = this.time - this.bonus;
      panel(W / 2 - 92, 10, 184, 52);
      ctx.textAlign = 'center';
      ctx.font = font(18); ctx.fillStyle = '#f4ecdc'; ctx.fillText(fmtT(Math.max(0, T)), W / 2, 30);
      const goal = T <= def.par[0] ? [3, def.par[0]] : T <= def.par[1] ? [2, def.par[1]] : [1, null];
      ctx.font = font(8);
      for (let s = 0; s < 3; s++) drawStar(W / 2 - 74 + s * 13, 49, 5, s < goal[0]);
      ctx.textAlign = 'left';
      if (goal[1]) { ctx.fillStyle = '#ffd56b'; ctx.fillText('UNDER ' + fmtT(goal[1]).slice(0, -3), W / 2 - 30, 50); }
      else { ctx.fillStyle = '#a39abb'; ctx.fillText('JUST FINISH', W / 2 - 30, 50); }
      if (this.bonus > 0) { ctx.fillStyle = '#b8e65c'; ctx.textAlign = 'left'; ctx.fillText('FLIPS -' + this.bonus.toFixed(1) + 's', W / 2 + 100, 30); }
      // Restart and menu buttons.
      for (const [x, icon] of [[W - 34, 'R'], [W - 88, 'M']]) {
        ctx.fillStyle = 'rgba(13,10,21,0.6)'; ctx.beginPath(); ctx.arc(x, 30, 20, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(244,236,220,0.7)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.strokeStyle = '#f4ecdc'; ctx.fillStyle = '#f4ecdc'; ctx.lineWidth = 3;
        if (icon === 'R') { ctx.beginPath(); ctx.arc(x, 30, 9, -0.4, Math.PI * 1.45); ctx.stroke(); arrowHead(x + 8, 26, -0.4 - Math.PI / 2 + Math.PI, 6); }
        else { for (let i = -1; i <= 1; i++) ctx.fillRect(x - 9, 30 + i * 6 - 1.5, 18, 3); }
      }
      if (!this.going && this.phase === 'ride' && !this.crashed) {
        ctx.textAlign = 'center'; ctx.font = font(11); ctx.fillStyle = '#ffffff';
        const msg = this.touchy ? 'HOLD GAS TO GO' : 'HOLD ↑ TO GO';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(13,10,21,0.8)'; ctx.strokeText(msg, W / 2, H * 0.42); ctx.fillText(msg, W / 2, H * 0.42);
      }
    },
    drawButtons() {
      const i = this.inp || {};
      for (const b of this.buttons()) {
        const on = !!i[b.act];
        ctx.globalAlpha = on ? 0.55 : 0.3; ctx.fillStyle = '#13101c'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
        ctx.globalAlpha = on ? 0.95 : 0.65; ctx.strokeStyle = '#f4ecdc'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#f4ecdc'; ctx.strokeStyle = '#f4ecdc'; ctx.lineWidth = 4; ctx.lineCap = 'round';
        const { x, y } = b;
        if (b.act === 'gas') { ctx.beginPath(); ctx.moveTo(x - 9, y - 15); ctx.lineTo(x + 15, y); ctx.lineTo(x - 9, y + 15); ctx.closePath(); ctx.fill(); }
        else if (b.act === 'brake') { ctx.beginPath(); ctx.moveTo(x + 9, y - 15); ctx.lineTo(x - 15, y); ctx.lineTo(x + 9, y + 15); ctx.closePath(); ctx.fill(); }
        else {
          const dir = b.act === 'fwd' ? 1 : -1;
          ctx.beginPath();
          if (dir > 0) ctx.arc(x, y + 4, 15, Math.PI * 1.1, Math.PI * 1.85); else ctx.arc(x, y + 4, 15, Math.PI * 1.15, Math.PI * 1.9);
          ctx.stroke();
          if (dir > 0) arrowHead(x + 15 * Math.cos(Math.PI * 1.85), y + 4 + 15 * Math.sin(Math.PI * 1.85), Math.PI * 1.85 + Math.PI / 2, 8);
          else arrowHead(x + 15 * Math.cos(Math.PI * 1.15), y + 4 + 15 * Math.sin(Math.PI * 1.15), Math.PI * 1.15 - Math.PI / 2, 8);
        }
      }
      ctx.globalAlpha = 1; ctx.lineCap = 'butt';
    },
    drawMenu() {
      const sel = this.sel, th = THEMES[LEVELS[sel].theme];
      drawSky(th, { x: (this.menuT || 0) * 40, y: -H * 0.6 });
      ctx.fillStyle = 'rgba(13,10,21,0.55)'; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = font(30); ctx.lineJoin = 'round'; ctx.lineWidth = 8; ctx.strokeStyle = '#13101c';
      ctx.strokeText('FLIP RIDER', W / 2, 50);
      const g = ctx.createLinearGradient(0, 34, 0, 66); g.addColorStop(0, '#ffe58a'); g.addColorStop(1, '#ff8a3a');
      ctx.fillStyle = g; ctx.fillText('FLIP RIDER', W / 2, 50);
      const n = this.unlocked();
      for (let i = 0; i < LEVELS.length; i++) {
        const r = tileRect(i), lv = this.save.lv[i], open = i < n, on = i === sel;
        ctx.fillStyle = open ? (on ? 'rgba(255,213,107,0.22)' : 'rgba(33,27,49,0.9)') : 'rgba(20,16,30,0.85)';
        roundRect(r.x, r.y, r.w, r.h, 10); ctx.fill();
        ctx.strokeStyle = on ? '#ffd56b' : open ? '#3a3052' : '#241d36'; ctx.lineWidth = on ? 3 : 2; ctx.stroke();
        const lt = THEMES[LEVELS[i].theme];
        ctx.fillStyle = open ? lt.top : '#3a3052'; ctx.fillRect(r.x + 10, r.y + r.h - 8, r.w - 20, 3);
        if (!open) { drawLock(r.x + r.w / 2, r.y + r.h / 2 - 4); continue; }
        ctx.font = font(20); ctx.fillStyle = '#f4ecdc'; ctx.fillText(String(i + 1), r.x + r.w / 2, r.y + 24);
        ctx.font = font(7); ctx.fillStyle = '#a39abb'; ctx.fillText(LEVELS[i].name.toUpperCase(), r.x + r.w / 2, r.y + 46);
        for (let s = 0; s < 3; s++) drawStar(r.x + r.w / 2 + (s - 1) * 20, r.y + 63, 7, lv && lv.st > s);
        ctx.font = font(7); ctx.fillStyle = lv ? '#f4ecdc' : '#5f557a'; ctx.fillText(lv ? fmtT(lv.t) : '--:--', r.x + r.w / 2, r.y + 80);
      }
      ctx.font = font(10); ctx.fillStyle = '#ffd56b';
      const line1 = starsOf(this.save) + '/' + LEVELS.length * 3 + '    TOTAL ' + totalOf(this.save).toLocaleString('en') + ' POINTS';
      drawStar(W / 2 - ctx.measureText(line1).width / 2 - 14, 329, 8, true);
      ctx.fillText(line1, W / 2, 330);
      ctx.font = font(8); ctx.fillStyle = '#a39abb';
      ctx.fillText(this.touchy ? 'TAP A LEVEL TO RIDE' : 'CLICK A LEVEL, OR ARROWS + ENTER', W / 2, 356);
      ctx.fillText('FLIPS TAKE TIME OFF · FASTER = MORE STARS', W / 2, 376);
      // A little bike riding along the bottom.
      const bx = ((this.menuT || 0) * 120) % (W + 200) - 100;
      ctx.save(); ctx.translate(bx, 420);
      const fake = { x: 0, y: 0, spin: (this.menuT || 0) * 10 };
      drawWheel(fake); drawWheel({ x: BASE, y: 0, spin: fake.spin });
      ctx.fillStyle = '#ff6a2a'; ctx.beginPath(); ctx.moveTo(14, -18); ctx.lineTo(44, -30); ctx.lineTo(40, -18); ctx.lineTo(24, -10); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#d8dde6'; ctx.lineWidth = 4; line(BASE, 0, 44, -32);
      ctx.fillStyle = '#1c1d26'; ctx.fillRect(4, -27, 24, 5);
      drawRider({ x: 24, y: -30 }, 0.3, 0, true);
      ctx.restore();
      if (this.sideways()) turnPhone();
    },
  };

  /* ---------- Moving traps ---------- */
  function sawPos(s, t) { const k = Math.sin(TAU * (t / s.period + s.phase)); return { x: s.x + s.mx * k, y: s.y + s.my * k }; }
  function macePos(m, t) { const a = m.amp * Math.sin(TAU * (t / m.period + m.phase)); return { x: m.x + Math.sin(a) * m.len, y: m.y + Math.cos(a) * m.len, a }; }
  // A crusher waits up, slams down, waits, and slowly rises again. Returns the y of its bottom edge.
  function crusherY(c, t) {
    const p = ((t / c.period + c.phase) % 1 + 1) % 1;
    let up;
    if (p < 0.4) up = 1; else if (p < 0.48) up = 1 - (p - 0.4) / 0.08; else if (p < 0.68) up = 0; else up = (p - 0.68) / 0.32;
    return c.ground - 4 - up * c.rise;
  }

  /* ---------- Drawing helpers ---------- */
  function line(x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function panel(x, y, w, h) { ctx.fillStyle = 'rgba(13,10,21,0.62)'; roundRect(x, y, w, h, 8); ctx.fill(); }
  function arrowHead(x, y, a, s) { ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * s, y + Math.sin(a) * s); ctx.lineTo(x + Math.cos(a + 2.4) * s, y + Math.sin(a + 2.4) * s); ctx.lineTo(x + Math.cos(a - 2.4) * s, y + Math.sin(a - 2.4) * s); ctx.closePath(); ctx.fill(); }
  function tileRect(i) { const c = i % 5, r = Math.floor(i / 5), w = 128, h = 94, gx = 16; return { x: W / 2 - (5 * w + 4 * gx) / 2 + c * (w + gx), y: 90 + r * (h + 14), w, h }; }
  function drawStar(x, y, r, on) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fillStyle = on ? '#ffd56b' : '#3a3052'; ctx.fill();
  }
  function drawLock(x, y) {
    ctx.strokeStyle = '#5f557a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y - 6, 9, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#5f557a'; roundRect(x - 13, y - 6, 26, 22, 4); ctx.fill();
    ctx.fillStyle = '#211b31'; ctx.fillRect(x - 2, y + 1, 4, 8);
  }
  function turnPhone() {
    ctx.fillStyle = 'rgba(13,10,21,0.88)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffd56b'; ctx.font = font(22); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('TURN YOUR PHONE', W / 2, H / 2 - 20); ctx.fillText('SIDEWAYS ↻', W / 2, H / 2 + 22);
  }

  // The sky and the two far layers, which move slower than the track.
  function drawSky(th, cam) {
    ctx.drawImage(Arcade.cached('fr-sky-' + th.sky.join(), W, H, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, th.sky[0]); gr.addColorStop(1, th.sky[1]);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      const r = rng(5);
      if (th.deco === 'neon' || th.deco === 'lava' || th.deco === 'city') {
        g.fillStyle = '#ffffff';
        for (let i = 0; i < 70; i++) { g.globalAlpha = 0.2 + r() * 0.6; g.fillRect(r() * W, r() * H * 0.55, r() < 0.2 ? 2 : 1, r() < 0.2 ? 2 : 1); }
        g.globalAlpha = 1;
      }
      if (th.sun) {
        g.fillStyle = th.sun; g.globalAlpha = 0.18; g.beginPath(); g.arc(620, 90, 60, 0, TAU); g.fill();
        g.globalAlpha = 1; g.beginPath(); g.arc(620, 90, 34, 0, TAU); g.fill();
      }
      if (th.deco === 'meadow' || th.deco === 'forest' || th.deco === 'docks' || th.deco === 'snow') {
        g.fillStyle = 'rgba(255,255,255,0.85)';
        for (const [cx, cy, s] of [[120, 70, 1], [360, 110, 0.7], [520, 50, 0.85]]) {
          g.beginPath(); g.arc(cx, cy, 20 * s, 0, TAU); g.arc(cx + 24 * s, cy - 8 * s, 24 * s, 0, TAU); g.arc(cx + 50 * s, cy, 18 * s, 0, TAU); g.fill();
          g.fillRect(cx, cy, 50 * s, 18 * s);
        }
      }
    }), 0, 0, W, H);
    layer(th, 'far', th.farKind, th.far, 0.12, cam, 150);
    layer(th, 'mid', th.midKind, th.mid, 0.3, cam, 230);
  }
  const SPAN = 1200;
  function layer(th, which, kind, color, k, cam, base) {
    const img = Arcade.cached('fr-' + which + '-' + kind + color, SPAN, 300, (g) => paintLayer(g, kind, color, which === 'far' ? 11 : 23));
    const off = -(((cam.x * k) % SPAN) + SPAN) % SPAN;
    const y = Math.round(base - cam.y * k * 0.5 + 40 - 300 + 160);
    for (let x = off; x < W; x += SPAN) ctx.drawImage(img, Math.round(x), y, SPAN, 300);
    ctx.fillStyle = color; if (y + 300 < H) ctx.fillRect(0, y + 299, W, H - y - 299);
  }
  // Paints a repeating strip of far-away shapes, 1200 x 300, standing on its bottom edge.
  function paintLayer(g, kind, color, seed) {
    const r = rng(seed), Hh = 300;
    g.fillStyle = color;
    const wave = (amps) => {
      g.beginPath(); g.moveTo(0, Hh);
      for (let x = 0; x <= SPAN; x += 10) {
        let y = 0;
        for (const [a, f, p] of amps) y += a * Math.sin((x / SPAN) * TAU * f + p);
        g.lineTo(x, Hh - 120 - y);
      }
      g.lineTo(SPAN, Hh); g.closePath(); g.fill();
    };
    if (kind === 'mountains' || kind === 'volcano') {
      g.beginPath(); g.moveTo(0, Hh);
      let x = 0; const peaks = [];
      while (x < SPAN) { const w = 140 + r() * 160, h = 90 + r() * 140; peaks.push([x + w / 2, h]); x += w; }
      g.moveTo(0, Hh - 60);
      for (const [px, ph] of peaks) { g.lineTo(px - 80, Hh - 60 - ph * 0.3); g.lineTo(px, Hh - 60 - ph); g.lineTo(px + 80, Hh - 60 - ph * 0.3); }
      g.lineTo(SPAN, Hh - 60); g.lineTo(SPAN, Hh); g.closePath(); g.fill();
      if (kind === 'volcano') {
        g.fillStyle = '#ff7a2a'; g.globalAlpha = 0.6;
        for (const [px, ph] of peaks) { g.beginPath(); g.moveTo(px - 10, Hh - 60 - ph + 6); g.lineTo(px + 10, Hh - 60 - ph + 6); g.lineTo(px + 4, Hh - 60 - ph + 40); g.closePath(); g.fill(); }
        g.globalAlpha = 1;
      } else {
        g.fillStyle = 'rgba(255,255,255,0.55)';
        for (const [px, ph] of peaks) if (ph > 150) { g.beginPath(); g.moveTo(px, Hh - 60 - ph); g.lineTo(px - 24, Hh - 60 - ph + 30); g.lineTo(px + 24, Hh - 60 - ph + 30); g.closePath(); g.fill(); }
      }
    } else if (kind === 'mesas') {
      g.fillRect(0, Hh - 70, SPAN, 70);
      let x = 0;
      while (x < SPAN) { const w = 80 + r() * 200, h = 40 + r() * 110; g.beginPath(); g.moveTo(x, Hh - 70); g.lineTo(x + 14, Hh - 70 - h); g.lineTo(x + w - 14, Hh - 70 - h); g.lineTo(x + w, Hh - 70); g.fill(); x += w + 30 + r() * 120; }
    } else if (kind === 'hills' || kind === 'dunes') {
      wave([[34, 2, 0], [22, 5, 1.3], [10, 9, 0.4]]);
    } else if (kind === 'pines') {
      g.fillRect(0, Hh - 70, SPAN, 70);
      for (let x = 0; x < SPAN; x += 18 + r() * 20) {
        const h = 60 + r() * 70, w = 22 + r() * 14;
        g.beginPath(); g.moveTo(x - w / 2, Hh - 66); g.lineTo(x, Hh - 66 - h); g.lineTo(x + w / 2, Hh - 66); g.closePath(); g.fill();
      }
    } else if (kind === 'rocks') {
      wave([[18, 3, 0.5], [12, 7, 2]]);
      for (let x = 0; x < SPAN; x += 60 + r() * 100) { g.beginPath(); g.moveTo(x, Hh - 110); g.lineTo(x + 20, Hh - 150 - r() * 50); g.lineTo(x + 50, Hh - 140); g.lineTo(x + 70, Hh - 110); g.fill(); }
    } else if (kind === 'towers' || kind === 'buildings') {
      const tall = kind === 'towers';
      g.fillRect(0, Hh - 40, SPAN, 40);
      for (let x = 0; x < SPAN;) {
        const w = 40 + r() * 60, h = (tall ? 120 : 60) + r() * (tall ? 130 : 90);
        g.fillStyle = color; g.fillRect(x, Hh - h, w, h);
        if (tall && r() < 0.4) g.fillRect(x + w / 2 - 2, Hh - h - 24, 4, 24);
        g.fillStyle = tall ? 'rgba(255,220,150,0.35)' : 'rgba(255,214,120,0.55)';
        for (let wy = Hh - h + 10; wy < Hh - 20; wy += 14) for (let wx = x + 6; wx < x + w - 8; wx += 12) if (r() < 0.45) g.fillRect(wx, wy, 5, 7);
        x += w + 4 + r() * 16;
      }
    } else if (kind === 'cranes' || kind === 'containers') {
      if (kind === 'cranes') {
        wave([[6, 3, 0]]);
        for (let x = 60; x < SPAN; x += 260 + r() * 120) {
          g.fillRect(x, Hh - 260, 10, 160); g.fillRect(x - 60, Hh - 262, 170, 8);
          g.fillRect(x + 90, Hh - 254, 3, 60); g.fillRect(x + 82, Hh - 196, 20, 14);
        }
      } else {
        g.fillRect(0, Hh - 40, SPAN, 40);
        const cols = ['#c2513b', '#3b7fc2', '#d9a13b', '#3ba174', '#7a5bc2'];
        for (let x = 0; x < SPAN; x += 70 + r() * 10) {
          const rows = 1 + Math.floor(r() * 3);
          for (let k = 0; k < rows; k++) { g.fillStyle = cols[Math.floor(r() * cols.length)]; g.globalAlpha = 0.55; g.fillRect(x, Hh - 40 - (k + 1) * 30, 66, 28); }
        }
        g.globalAlpha = 1;
      }
    }
  }

  // The ground: each piece is filled down to the bottom of the screen, with grass or sand along its top.
  function drawGround(L, cam, th) {
    const bottom = cam.y + H + 40, x0 = cam.x - 40, x1 = cam.x + W + 40;
    const pat = ctx.createPattern(Arcade.cached('fr-dirt-' + th.dirt, 64, 64, (g) => {
      g.fillStyle = th.dirt; g.fillRect(0, 0, 64, 64);
      const r = rng(3); g.fillStyle = th.speck;
      for (let i = 0; i < 26; i++) { const s = 2 + r() * 4; g.fillRect(r() * 64, r() * 64, s, s * 0.7); }
    }), 'repeat');
    for (const p of L.pieces) {
      if (p[p.length - 1][0] < x0 || p[0][0] > x1) continue;
      ctx.beginPath();
      let started = false, first = null, last = null;
      for (let i = 0; i < p.length; i++) {
        const [x, y] = p[i];
        const nx = p[Math.min(i + 1, p.length - 1)][0], px = p[Math.max(i - 1, 0)][0];
        if (nx < x0 || px > x1) continue;
        if (!started) { ctx.moveTo(x, y); first = x; started = true; } else ctx.lineTo(x, y);
        last = x;
      }
      if (!started) continue;
      ctx.lineTo(last, bottom); ctx.lineTo(first, bottom); ctx.closePath();
      ctx.fillStyle = pat || th.dirt; ctx.fill();
      // The top edge.
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (const [col, wdt, off] of [[th.top2, 10, 4], [th.top, 8, 0]]) {
        ctx.strokeStyle = col; ctx.lineWidth = wdt; ctx.beginPath();
        let pen = false;
        for (let i = 0; i < p.length; i++) {
          const [x, y] = p[i];
          if (i > 0 && Math.abs(p[i - 1][0] - x) < 0.5) { pen = false; continue; } // No grass on walls.
          if (x < x0 - 30 || x > x1 + 30) { if (pen && x > x1) { ctx.lineTo(x, y + off); break; } continue; }
          if (!pen) { const pr = i > 0 && Math.abs(p[i - 1][0] - x) >= 0.5 ? p[i - 1] : null; if (pr) ctx.moveTo(pr[0], pr[1] + off); else ctx.moveTo(x, y + off); pen = true; if (pr) { ctx.lineTo(x, y + off); continue; } }
          ctx.lineTo(x, y + off);
        }
        ctx.stroke();
      }
      if (th.deco === 'neon') { ctx.strokeStyle = 'rgba(92,225,230,0.25)'; ctx.lineWidth = 18; ctx.stroke(); }
      if (th.deco === 'lava') { ctx.strokeStyle = 'rgba(255,122,42,0.18)'; ctx.lineWidth = 20; ctx.stroke(); }
    }
    ctx.lineCap = 'butt';
    // Lava glows at the bottom of the pits.
    if (th.deco === 'lava') {
      const ly = L.maxY + 260;
      if (ly < bottom) { ctx.fillStyle = '#ff5a1f'; ctx.fillRect(x0, ly, x1 - x0, bottom - ly); ctx.fillStyle = '#ffb347'; for (let x = Math.floor(x0 / 40) * 40; x < x1; x += 40) ctx.fillRect(x + 10 * Math.sin(x + Date.now() / 400), ly - 2, 18, 4); }
    }
  }
  function drawBlock(bl, th) {
    const p = bl.pts;
    ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); ctx.closePath();
    const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
    const bx = Math.min(...xs), by = Math.min(...ys), bw = Math.max(...xs) - bx, bh = Math.max(...ys) - by;
    if (bl.kind === 'crate') {
      ctx.fillStyle = '#c98a45'; ctx.fill(); ctx.strokeStyle = '#7a4a1f'; ctx.lineWidth = 4; ctx.stroke();
      ctx.save(); ctx.clip();
      ctx.lineWidth = 5; line(bx + 4, by + 4, bx + bw - 4, by + bh - 4); line(bx + bw - 4, by + 4, bx + 4, by + bh - 4);
      ctx.strokeStyle = '#a86e32'; ctx.lineWidth = 2; for (let y = by + 11; y < by + bh; y += 11) line(bx, y, bx + bw, y);
      ctx.restore();
    } else if (bl.kind === 'wood') {
      ctx.fillStyle = '#b8783a'; ctx.fill(); ctx.strokeStyle = '#6e4220'; ctx.lineWidth = 3; ctx.stroke();
      ctx.save(); ctx.clip(); ctx.strokeStyle = '#8f5a2a'; ctx.lineWidth = 2;
      for (let x = bx + 14; x < bx + bw; x += 14) line(x, by, x, by + bh);
      ctx.restore();
    } else {
      const neon = bl.kind === 'neon';
      ctx.fillStyle = neon ? '#221d44' : '#6c7380'; ctx.fill();
      ctx.strokeStyle = neon ? '#ff6b9a' : '#3d424c'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = neon ? '#ff6b9a' : '#a9b0bc'; ctx.fillRect(bx + 2, by + 2, bw - 4, 3);
      ctx.fillStyle = neon ? '#5ce1e6' : '#3d424c';
      for (let x = bx + 10; x < bx + bw - 4; x += 30) { ctx.fillRect(x, by + bh / 2, 3, 3); }
    }
  }
  function drawLoop(lp, th) {
    ctx.lineWidth = 18; ctx.strokeStyle = th.top2; ctx.beginPath(); ctx.arc(lp.cx, lp.cy, lp.r + 9, 0, TAU); ctx.stroke();
    ctx.lineWidth = 6; ctx.strokeStyle = th.top; ctx.beginPath(); ctx.arc(lp.cx, lp.cy, lp.r + 3, 0, TAU); ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.setLineDash([10, 12]); ctx.beginPath(); ctx.arc(lp.cx, lp.cy, lp.r + 12, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    // Two legs down to the ground.
    ctx.strokeStyle = th.top2; ctx.lineWidth = 6;
    line(lp.cx - lp.r * 0.7, lp.cy + lp.r * 0.72, lp.cx - lp.r * 0.95, lp.cy + lp.r);
    line(lp.cx + lp.r * 0.7, lp.cy + lp.r * 0.72, lp.cx + lp.r * 0.95, lp.cy + lp.r);
  }
  function drawPlank(p) {
    if (p.dy > 600) return;
    ctx.fillStyle = p.state === 1 ? '#d99b5a' : '#b8783a'; ctx.fillRect(p.x1, p.y + p.dy, p.x2 - p.x1, 10);
    ctx.fillStyle = '#6e4220'; ctx.fillRect(p.x1, p.y + p.dy + 8, p.x2 - p.x1, 3);
    ctx.fillStyle = '#4a2c14'; ctx.fillRect(p.x1 + 3, p.y + p.dy + 3, 3, 3); ctx.fillRect(p.x2 - 6, p.y + p.dy + 3, 3, 3);
    if (p.state === 0) { ctx.strokeStyle = 'rgba(60,40,20,0.6)'; ctx.lineWidth = 2; line(p.x1, p.y + 2, p.x1 - 4, p.y + 26); }
  }
  function drawBoost(bp, t) {
    ctx.fillStyle = '#1c1d26'; ctx.fillRect(bp.x, bp.y - 4, bp.w, 6);
    for (let i = 0; i < 4; i++) {
      const on = Math.floor(t * 8 - i) % 4 === 0;
      ctx.fillStyle = on ? '#ffe58a' : '#ff8a3a';
      const x = bp.x + 8 + i * (bp.w - 16) / 4;
      ctx.beginPath(); ctx.moveTo(x, bp.y - 4); ctx.lineTo(x + 10, bp.y - 1); ctx.lineTo(x, bp.y + 2); ctx.closePath(); ctx.fill();
    }
  }
  function drawSpring(sp) {
    const sq = sp.squash, top = sp.y - 18 + sq * 8;
    ctx.strokeStyle = '#c9ced8'; ctx.lineWidth = 3; ctx.beginPath();
    for (let i = 0; i <= 6; i++) ctx.lineTo(sp.x + (i % 2 ? 8 : sp.w - 8), sp.y - (i / 6) * (sp.y - top));
    ctx.stroke();
    ctx.fillStyle = '#e8503a'; ctx.fillRect(sp.x - 2, top - 6, sp.w + 4, 7);
    ctx.fillStyle = '#ffd56b'; ctx.fillRect(sp.x + 6, top - 5, sp.w - 12, 2);
    ctx.fillStyle = '#3d424c'; ctx.fillRect(sp.x - 2, sp.y - 3, sp.w + 4, 4);
  }
  function drawFlag(c, reached, t) {
    ctx.fillStyle = '#e8e8ee'; ctx.fillRect(c.x - 2, c.y - 70, 4, 70);
    ctx.fillStyle = reached ? '#b8e65c' : '#e8503a';
    const wv = Math.sin(t * 6) * 3;
    ctx.beginPath(); ctx.moveTo(c.x + 2, c.y - 70); ctx.lineTo(c.x + 32, c.y - 62 + wv); ctx.lineTo(c.x + 2, c.y - 52); ctx.closePath(); ctx.fill();
  }
  function drawFinish(f, t) {
    const x = f.x, y = f.y, h = 150;
    ctx.fillStyle = '#2a2240'; ctx.fillRect(x - 4, y - h, 8, h);
    for (let row = 0; row < 3; row++) for (let col = 0; col < 8; col++) {
      ctx.fillStyle = (row + col) % 2 ? '#13101c' : '#f4ecdc';
      ctx.fillRect(x + 4 + col * 9, y - h + row * 9 + Math.sin(t * 5 + col * 0.6) * 2, 9, 9);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x - 2, y - h, 4, h);
  }
  function drawSpikes(s) {
    ctx.fillStyle = '#d8dde6';
    const n = Math.max(1, Math.round(s.w / 14)), w = s.w / n;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = s.x + i * w;
      if (s.down) { ctx.moveTo(x, s.y); ctx.lineTo(x + w / 2, s.y + 18); ctx.lineTo(x + w, s.y); }
      else { ctx.moveTo(x, s.y); ctx.lineTo(x + w / 2, s.y - 18); ctx.lineTo(x + w, s.y); }
    }
    ctx.fill();
    ctx.fillStyle = '#8a909c'; ctx.fillRect(s.x, s.down ? s.y - 4 : s.y, s.w, 4);
    if (s.down) { ctx.fillStyle = '#5a606a'; ctx.fillRect(s.x - 6, s.y - 14, s.w + 12, 10); }
  }
  function drawTnt(tn, t) {
    const x = tn.x - 14, y = tn.y - 34;
    ctx.fillStyle = '#d7362a'; roundRect(x, y, 28, 34, 4); ctx.fill();
    ctx.fillStyle = '#9e1f1a'; ctx.fillRect(x, y + 6, 28, 3); ctx.fillRect(x, y + 25, 28, 3);
    ctx.fillStyle = '#ffd56b'; ctx.font = font(7); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('TNT', tn.x, y + 17);
    ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 2; line(tn.x, y, tn.x + 4, y - 7);
    if (Math.floor(t * 10) % 2) { ctx.fillStyle = '#ffe58a'; ctx.fillRect(tn.x + 3, y - 10, 3, 3); }
  }
  function drawSaw(s, t, x0, x1) {
    const p = sawPos(s, t);
    if (p.x + s.r < x0 || p.x - s.r > x1) return;
    if (s.mx || s.my) { ctx.strokeStyle = 'rgba(40,40,50,0.5)'; ctx.lineWidth = 4; line(s.x - s.mx, s.y - s.my, s.x + s.mx, s.y + s.my); }
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(t * 12);
    ctx.fillStyle = '#c9ced8'; ctx.beginPath();
    const n = 14;
    for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, r = i % 2 ? s.r * 0.8 : s.r; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a909c'; ctx.beginPath(); ctx.arc(0, 0, s.r * 0.55, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3d424c'; ctx.beginPath(); ctx.arc(0, 0, s.r * 0.18, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e8503a'; ctx.fillRect(-2, -s.r * 0.5, 4, s.r * 0.25);
    ctx.restore();
  }
  function drawMace(m, t, x0, x1) {
    if (m.x + m.len + 30 < x0 || m.x - m.len - 30 > x1) return;
    const p = macePos(m, t);
    ctx.fillStyle = '#3d424c'; ctx.fillRect(m.x - 14, m.y - 8, 28, 8);
    ctx.strokeStyle = '#8a909c'; ctx.lineWidth = 3; ctx.setLineDash([6, 4]); line(m.x, m.y, p.x, p.y); ctx.setLineDash([]);
    ctx.fillStyle = '#3d424c';
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + p.a; ctx.beginPath(); ctx.moveTo(p.x + Math.cos(a - 0.25) * 18, p.y + Math.sin(a - 0.25) * 18); ctx.lineTo(p.x + Math.cos(a) * 28, p.y + Math.sin(a) * 28); ctx.lineTo(p.x + Math.cos(a + 0.25) * 18, p.y + Math.sin(a + 0.25) * 18); ctx.fill(); }
    ctx.fillStyle = '#5a606a'; ctx.beginPath(); ctx.arc(p.x, p.y, 19, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8a909c'; ctx.beginPath(); ctx.arc(p.x - 6, p.y - 6, 6, 0, TAU); ctx.fill();
  }
  function drawCrusher(c, t) {
    const y = crusherY(c, t);
    ctx.fillStyle = '#3d424c'; ctx.fillRect(c.x + c.w / 2 - 6, y - 80 - 400, 12, 400);
    ctx.fillStyle = '#5a606a'; ctx.fillRect(c.x, y - 80, c.w, 70);
    ctx.fillStyle = '#ffd23a'; for (let i = 0; i < c.w; i += 16) { ctx.beginPath(); ctx.moveTo(c.x + i, y - 80); ctx.lineTo(c.x + i + 8, y - 80); ctx.lineTo(c.x + i + 16, y - 72); ctx.lineTo(c.x + i + 8, y - 72); ctx.fill(); }
    ctx.fillStyle = '#d8dde6';
    const n = Math.round(c.w / 14), w = c.w / n;
    ctx.beginPath(); for (let i = 0; i < n; i++) { ctx.moveTo(c.x + i * w, y - 10); ctx.lineTo(c.x + i * w + w / 2, y); ctx.lineTo(c.x + (i + 1) * w, y - 10); } ctx.fill();
  }
  function drawWheel(w) {
    ctx.save(); ctx.translate(w.x, w.y); ctx.rotate(w.spin);
    ctx.fillStyle = '#16161c'; ctx.beginPath(); ctx.arc(0, 0, WR, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2a2a33'; for (let i = 0; i < 10; i++) { const a = i * TAU / 10; ctx.fillRect(Math.cos(a) * (WR - 1) - 2, Math.sin(a) * (WR - 1) - 2, 4, 4); }
    ctx.strokeStyle = '#c9ced8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, WR - 5, 0, TAU); ctx.stroke();
    ctx.lineWidth = 1.2; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; line(0, 0, Math.cos(a) * (WR - 5), Math.sin(a) * (WR - 5)); }
    ctx.fillStyle = '#ff6a2a'; ctx.beginPath(); ctx.arc(0, 0, 3, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // The rider, in the bike's frame. hip: where the rider sits. lean: -1 back to 1 forward.
  function drawRider(hip, lean, y0, gas, tumble) {
    const hx = hip.x, hy = hip.y + 2;
    const sx = hx + 6 + lean * 9, sy = hy - 20 + Math.abs(lean) * 3; // shoulders
    const headX = sx + 3 + lean * 3, headY = sy - 11;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // Leg: hip to knee to the foot peg.
    ctx.strokeStyle = '#2b2f5c'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tumble ? hx + 10 : hx + 14, tumble ? hy + 10 : hy + 4 + y0 * 0.3); ctx.lineTo(tumble ? hx + 4 : 22, tumble ? hy + 22 : -8 + y0 * 0.5); ctx.stroke();
    ctx.strokeStyle = '#16161c'; ctx.lineWidth = 6; line(tumble ? hx + 4 : 20, tumble ? hy + 22 : -7 + y0 * 0.5, tumble ? hx + 10 : 27, tumble ? hy + 23 : -7 + y0 * 0.5);
    // Body.
    ctx.strokeStyle = '#2b2f5c'; ctx.lineWidth = 11; line(hx, hy, sx, sy);
    ctx.strokeStyle = '#5ce1e6'; ctx.lineWidth = 3; line(hx + 2, hy - 3, sx + 1, sy + 2);
    // Arm to the handlebar.
    ctx.strokeStyle = '#2b2f5c'; ctx.lineWidth = 6;
    const gx = tumble ? sx + 16 : 39, gy = tumble ? sy + 6 : -41 + y0;
    const ex = (sx + gx) / 2 + 2, ey = (sy + gy) / 2 + 5;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.lineTo(gx, gy); ctx.stroke();
    ctx.fillStyle = '#16161c'; ctx.beginPath(); ctx.arc(gx, gy, 3, 0, TAU); ctx.fill();
    // Helmet with visor and a stripe.
    ctx.fillStyle = '#f4f4f4'; ctx.beginPath(); ctx.arc(headX, headY, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff6a2a'; ctx.beginPath(); ctx.arc(headX, headY, 9, Math.PI * 1.05, Math.PI * 1.45); ctx.lineTo(headX, headY); ctx.fill();
    ctx.fillStyle = '#1b1b2a'; ctx.beginPath(); ctx.moveTo(headX + 2, headY - 3); ctx.lineTo(headX + 10, headY - 2); ctx.lineTo(headX + 9, headY + 4); ctx.lineTo(headX + 2, headY + 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5ce1e6'; ctx.fillRect(headX + 4, headY - 2, 4, 2);
    ctx.fillStyle = '#f4f4f4'; ctx.fillRect(headX + 6, headY - 10, 8, 3); // peak
    ctx.lineCap = 'butt';
  }
  // Things along the track, by theme.
  function drawDeco(kind, d, t) {
    const { x, y } = d, s = d.s, k = d.k;
    ctx.save(); ctx.translate(x, y + 2); ctx.scale(s, s);
    if (kind === 'meadow') {
      if (k < 0.5) { ctx.fillStyle = '#7a4a2b'; ctx.fillRect(-4, -40, 8, 40); ctx.fillStyle = '#3f9a30'; ctx.beginPath(); ctx.arc(0, -52, 24, 0, TAU); ctx.arc(-16, -40, 16, 0, TAU); ctx.arc(16, -40, 16, 0, TAU); ctx.fill(); ctx.fillStyle = '#6fd34a'; ctx.beginPath(); ctx.arc(-6, -58, 10, 0, TAU); ctx.fill(); }
      else { ctx.fillStyle = '#3f9a30'; ctx.beginPath(); ctx.arc(-8, -8, 10, 0, TAU); ctx.arc(6, -10, 12, 0, TAU); ctx.fill(); ctx.fillStyle = k < 0.75 ? '#ff6b9a' : '#ffd56b'; for (const [a, b] of [[-10, -12], [4, -16], [10, -6]]) { ctx.beginPath(); ctx.arc(a, b, 3, 0, TAU); ctx.fill(); } }
    } else if (kind === 'desert') {
      if (k < 0.55) { ctx.fillStyle = '#3f9a5a'; roundRect(-6, -56, 12, 56, 6); ctx.fill(); roundRect(-22, -38, 10, 22, 5); ctx.fill(); ctx.fillRect(-22, -22, 18, 7); roundRect(10, -46, 10, 22, 5); ctx.fill(); ctx.fillRect(4, -30, 16, 7); }
      else { ctx.fillStyle = '#a3602c'; ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(-10, -16); ctx.lineTo(8, -20); ctx.lineTo(18, 0); ctx.fill(); }
    } else if (kind === 'docks') {
      if (k < 0.5) { ctx.fillStyle = '#3d424c'; roundRect(-8, -22, 16, 22, 4); ctx.fill(); ctx.fillStyle = '#ffd23a'; ctx.fillRect(-8, -16, 16, 3); }
      else { ctx.fillStyle = '#3b7fc2'; ctx.fillRect(-14, -24, 28, 24); ctx.fillStyle = '#2b5f92'; for (let i = -10; i < 14; i += 6) ctx.fillRect(i, -22, 2, 20); }
    } else if (kind === 'city') {
      ctx.fillStyle = '#1c1830'; ctx.fillRect(-2, -80, 4, 80); ctx.fillRect(-2, -80, 18, 4);
      ctx.fillStyle = '#ffd56b'; ctx.globalAlpha = 0.25 + 0.1 * Math.sin(t * 3 + x); ctx.beginPath(); ctx.moveTo(10, -76); ctx.lineTo(-6, 0); ctx.lineTo(34, 0); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1; ctx.fillRect(10, -77, 8, 4);
    } else if (kind === 'forest' || kind === 'snow') {
      const snow = kind === 'snow';
      ctx.fillStyle = '#5a3b25'; ctx.fillRect(-4, -14, 8, 14);
      ctx.fillStyle = snow ? '#3e6b5a' : '#2e7a3a';
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-24 + i * 4, -12 - i * 20); ctx.lineTo(0, -46 - i * 20); ctx.lineTo(24 - i * 4, -12 - i * 20); ctx.fill(); }
      if (snow) { ctx.fillStyle = '#ffffff'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-8 + i * 2, -36 - i * 20); ctx.lineTo(0, -46 - i * 20); ctx.lineTo(8 - i * 2, -36 - i * 20); ctx.fill(); } }
    } else if (kind === 'quarry') {
      ctx.fillStyle = '#6c533f'; ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(-16, -22); ctx.lineTo(6, -28); ctx.lineTo(22, -10); ctx.lineTo(26, 0); ctx.fill();
      ctx.fillStyle = '#a07f5f'; ctx.beginPath(); ctx.moveTo(-16, -22); ctx.lineTo(6, -28); ctx.lineTo(0, -16); ctx.fill();
    } else if (kind === 'lava') {
      ctx.fillStyle = '#2a1719'; ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(-10, -30); ctx.lineTo(8, -26); ctx.lineTo(18, 0); ctx.fill();
      ctx.strokeStyle = '#ff7a2a'; ctx.lineWidth = 2; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4 + x); line(-8, -24, -2, -10); line(-2, -10, 6, -4); ctx.globalAlpha = 1;
    } else if (kind === 'neon') {
      ctx.fillStyle = '#2b2748'; ctx.fillRect(-3, -90, 6, 90);
      ctx.fillStyle = k < 0.5 ? '#ff6b9a' : '#5ce1e6'; ctx.globalAlpha = 0.8 + 0.2 * Math.sin(t * 5 + x);
      ctx.fillRect(-14, -96, 28, 8); ctx.globalAlpha = 0.25; ctx.fillRect(-20, -102, 40, 20); ctx.globalAlpha = 1;
    }
    ctx.restore();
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
  game._t = { LEVELS, compile, THEMES, crusherY, sawPos, macePos };
  if (typeof location !== 'undefined' && /[?&]frtest/.test(location.search)) window.FR = game;
  Arcade.register('fliprider', game);
})();
