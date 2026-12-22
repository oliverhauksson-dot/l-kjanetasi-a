/* Zombie Detention: one school with a roof, two missions, a wave mode, two weapons, three kinds of zombie and a boss. The
   rules and the controls are here; mission.js runs the missions, waves.js the waves, world.js draws and sound.js makes the
   noise. Metres and seconds. */
(async () => {
  const $ = (id) => document.getElementById(id), canvas = $('game'), BASE = window.ZOMBIE_BASE || '';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2;
  const turn = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  let W;
  try { W = createWorld(canvas, BASE); } catch (e) { $('load').textContent = 'This browser could not start 3D graphics (WebGL 2).'; return; }
  const S = createSound();

  // ---------- the sliders
  const TUNE = [
    ['crowd', 'How many', 1, .3, 3, 'Zombies'], ['zspeed', 'How fast', 1, .5, 2], ['life', 'How much life', 1, .3, 3], ['hurt', 'How hard they hit', 1, 0, 3],
    ['speed', 'Your speed', 1, .6, 1.6, 'You'], ['damage', 'Your damage', 1, .4, 3], ['zoom', 'Camera distance', 1, .7, 1.4, 'Camera and sound'], ['angle', 'Camera angle', 56, 45, 72], ['volume', 'Sound volume', 1, 0, 1.2],
  ];
  const tune = {}; let saved = {};
  try { saved = JSON.parse(localStorage.getItem('zombie-detention:tune') || '{}'); } catch { /* Private mode: the sliders just start in the middle. */ }
  for (const [k, , d, a, b] of TUNE) tune[k] = Number.isFinite(saved[k]) ? clamp(saved[k], a, b) : d;

  // ---------- the school as the game sees it
  const MAP = W.map, ROOMS = MAP.rooms, OB = [], TALL = [], DARK = [], CLIMB = [], DOOR = .85; // DOOR = half the width of a doorway.
  const wall = (x0, z0, x1, z1, tall) => { const o = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: (x1 - x0) / 2, d: (z1 - z0) / 2, s: 0, c: 1 }; if (o.w < .02 || o.d < .02) return; OB.push(o); if (tall) TALL.push(o); };
  // A wall with gaps: along x (north and south) or along z (west and east).
  const row = (a, b, gaps, put) => { let c = a; for (const g of [...gaps].sort((x, y) => x - y)) { put(c, g - DOOR); c = g + DOOR; } put(c, b); };
  const HALL = ROOMS.find((o) => o.name === 'hall'), LIFT = { x: HALL.x + 12.75, z: HALL.z - HALL.Y + .19 }; wall(LIFT.x - 1.02, LIFT.z - .19, LIFT.x + 1.52, LIFT.z + .19, false); // The lift stands against the north wall of the hallway.
  for (const o of ROOMS) {
    const { x, z, X, Y, doors: d } = o; if (o.open) { // The roof has only a low wall. You can shoot over it, and zombies climb over it.
      for (const s of [-1, 1]) { wall(x - X - .3, z + s * (Y + .15) - .15, x + X + .3, z + s * (Y + .15) + .15); wall(x + s * (X + .15) - .15, z - Y, x + s * (X + .15) + .15, z + Y); } for (const [a, b, ex, ez] of o.climb) CLIMB.push({ x: x + a, z: z + b, ex, ez, climb: 1 }); }
    else row(-X - .3, X + .3, d.north, (a, b) => wall(x + a, z - Y - .3, x + b, z - Y, true)); row(-X - .3, X + .3, d.south, (a, b) => wall(x + a, z + Y, x + b, z + Y + .3, false));
    if (!o.open) { row(-Y, Y + .3, d.west, (a, b) => wall(x - X - .3, z + a, x - X, z + b, true)); row(-Y, Y + .3, d.east, (a, b) => wall(x + X, z + a, x + X + .3, z + b, true)); }
    for (const [ox, oz, w, h, turned, high] of o.obst) { const q = { x: x + ox, z: z + oz, w, d: h, s: Math.sin(-turned), c: Math.cos(-turned) }; OB.push(q); if (high > 1.42) TALL.push(q); } // Blender turns the other way round, so the angle is flipped here.
    for (const [dx, dz, ex, ez] of o.dark) DARK.push({ x: x + dx, z: z + dz, ex, ez });
    for (const g of d.south) W.plate(x + g, z + Y + .3, 1.9, .62); for (const g of d.east) W.plate(x + X + .3, z + g, .62, 1.7);
  }
  // Only the things close by are looked at: the school is cut in squares of two metres.
  const SQ = 2, SW = Math.ceil((MAP.x1 - MAP.x0) / SQ), SH = Math.ceil((MAP.z1 - MAP.z0) / SQ), squares = Array.from({ length: SW * SH }, () => []);
  for (const o of OB) { const ex = Math.abs(o.w * o.c) + Math.abs(o.d * o.s) + .6, ez = Math.abs(o.w * o.s) + Math.abs(o.d * o.c) + .6; for (let j = Math.max(0, Math.floor((o.z - ez - MAP.z0) / SQ)); j <= Math.min(SH - 1, Math.floor((o.z + ez - MAP.z0) / SQ)); j++) for (let i = Math.max(0, Math.floor((o.x - ex - MAP.x0) / SQ)); i <= Math.min(SW - 1, Math.floor((o.x + ex - MAP.x0) / SQ)); i++) squares[j * SW + i].push(o); }
  // Push a circle out of tables and walls.
  function collide(p, r) {
    const list = squares[clamp(Math.floor((p.z - MAP.z0) / SQ), 0, SH - 1) * SW + clamp(Math.floor((p.x - MAP.x0) / SQ), 0, SW - 1)];
    for (const o of list) {
      const dx = p.x - o.x, dz = p.z - o.z, lx = dx * o.c + dz * o.s, lz = -dx * o.s + dz * o.c, qx = clamp(lx, -o.w, o.w), qz = clamp(lz, -o.d, o.d); let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
      if (d >= r) continue;
      if (d < 1e-5) { const a = o.w - Math.abs(lx), b = o.d - Math.abs(lz); if (a < b) { ex = Math.sign(lx) || 1; ez = 0; d = -a; } else { ex = 0; ez = Math.sign(lz) || 1; d = -b; } } else { ex /= d; ez /= d; }
      const k = r - d; p.x += (ex * o.c - ez * o.s) * k; p.z += (ex * o.s + ez * o.c) * k;
    }
  }
  const roomAt = (x, z, m = 0) => ROOMS.find((o) => Math.abs(x - o.x) <= o.X + m && Math.abs(z - o.z) <= o.Y + m);
  // How far a shot flies from here before a wall or something high stops it.
  function reach(x, z, fx, fz, far) {
    for (const o of TALL) {
      const dx = x - o.x, dz = z - o.z, lx = dx * o.c + dz * o.s, lz = -dx * o.s + dz * o.c, vx = fx * o.c + fz * o.s, vz = -fx * o.s + fz * o.c; let a = 0, b = far;
      for (const [p, v, h] of [[lx, vx, o.w], [lz, vz, o.d]]) { if (Math.abs(v) < 1e-9) { if (Math.abs(p) > h) { b = -1; break; } continue; } const t0 = (-h - p) / v, t1 = (h - p) / v; a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1)); }
      if (a < b && a > 0) far = a;
    }
    return far;
  }
  const CELL = .4, GW = Math.ceil((MAP.x1 - MAP.x0) / CELL), GH = Math.ceil((MAP.z1 - MAP.z0) / CELL), solid = new Uint8Array(GW * GH), dist = new Float32Array(GW * GH), queue = new Int32Array(GW * GH * 4);
  const mid = (i, j) => ({ x: MAP.x0 + (i + .5) * CELL, z: MAP.z0 + (j + .5) * CELL });
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const p = mid(i, j), q = { ...p }; collide(q, .30); if (!roomAt(p.x, p.z, .32) || Math.hypot(q.x - p.x, q.z - p.z) > .06) solid[j * GW + i] = 1; }
  const cell = (x, z) => clamp(Math.floor((z - MAP.z0) / CELL), 0, GH - 1) * GW + clamp(Math.floor((x - MAP.x0) / CELL), 0, GW - 1);
  function flow(x, z) { // How far every spot is from you, walking around the tables.
    dist.fill(1e9); let a = 0, b = 0; const s = cell(x, z); dist[s] = 0; queue[b++] = s;
    if (solid[s]) { // Squeezed into a corner: the zombies walk to the nearest free spots on this side of the wall, and take the last step from there.
      const i = s % GW, j = (s - i) / GW, l = []; for (let v = -9; v <= 9; v++) for (let u = -9; u <= 9; u++) { const ni = i + u, nj = j + v; if (ni < 0 || nj < 0 || ni >= GW || nj >= GH || solid[nj * GW + ni]) continue; const p = mid(ni, nj), d = Math.hypot(p.x - x, p.z - z); l.push([d + (reach(x, z, (p.x - x) / d, (p.z - z) / d, d) < d - .02 ? 9 : 0), nj * GW + ni]); }
      l.sort((p, q) => p[0] - q[0]); for (const [d, c] of l.slice(0, 3)) if (d < l[0][0] + .5) { dist[c] = d / CELL; queue[b++] = c; }
    }
    while (a < b) { const c = queue[a++], i = c % GW, j = (c - i) / GW, d = dist[c];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= GW || nj >= GH) continue; const n = nj * GW + ni; if (solid[n]) continue; if (di && dj && (solid[j * GW + ni] || solid[nj * GW + i])) continue; const nd = d + (di && dj ? 1.414 : 1); if (nd < dist[n] - .01 && b < queue.length) { dist[n] = nd; queue[b++] = n; } } }
  }
  const ROOF = ROOMS.find((o) => o.open), open = new Uint8Array(GW * GH); for (const [x, z] of [[0, 1.2], [ROOF.x + ROOF.lift[0], ROOF.z + ROOF.lift[1] + 1.1]]) { flow(x, z); for (let c = 0; c < open.length; c++) if (dist[c] < 1e8) open[c] = 1; }
  for (let c = 0; c < solid.length; c++) if (!open[c]) solid[c] = 1; // Small pockets in corners, cut off from the rest, count as wall.
  function clear(ax, az, bx, bz) { const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / .3); for (let i = 1; i < n; i++) if (solid[cell(ax + (bx - ax) * i / n, az + (bz - az) * i / n)]) return false; return true; }
  function downhill(z) { const c = cell(z.x, z.z), i = c % GW, j = (c - i) / GW; let best = dist[c] + (solid[c] ? 99 : 0), bx = 0, bz = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= GW || nj >= GH) continue; const n = nj * GW + ni; if (di && dj && (solid[j * GW + ni] || solid[nj * GW + i])) continue; if (dist[n] < best) { best = dist[n]; bx = MAP.x0 + (ni + .5) * CELL - z.x; bz = MAP.z0 + (nj + .5) * CELL - z.z; } } const l = Math.hypot(bx, bz) || 1; return [bx / l, bz / l]; }

  // ---------- who is who
  const KIND = {
    walkA: { hp: 42, v: [1.35, 2.05], r: .33, size: [.98, 1.08], stride: 1.42, bite: 9, score: 10 },
    walkB: { hp: 42, v: [1.25, 1.9], r: .33, size: [.96, 1.04], stride: 1.30, bite: 9, score: 10 },
    cook: { hp: 190, v: [1.05, 1.25], r: .46, size: [1.2, 1.26], stride: 1.35, bite: 18, score: 40, big: 1 },
    boss: { body: 'cook', hp: 1500, v: [1.45, 1.45], r: .62, size: [1.72, 1.72], stride: 1.35, bite: 20, score: 500, big: 2 },
    coach: { hp: 95, v: [2.7, 3.1], r: .35, size: [1.08, 1.12], stride: 2.6, bite: 12, score: 30 },
  };
  const GUN = { staple: { name: 'Staple gun', gap: .34, dmg: 50, push: 2.6 }, chalk: { name: 'Chalk blaster', gap: .72, dmg: 15, push: 6.5, n: 8 } };
  let me, zs, late = [], shots, lobs, pools, bits, puffs, rings, items, stuck, st, mode = 'title', slow = 1, freeze = 0, flowT = 0, M = null, V = null, kindOfRun = 'mission', fair = true;
  function reset() {
    me = { x: 0, z: 1.2, vx: 0, vz: 0, dir: 0, hp: 100, max: 100, stam: 100, dash: 0, dashX: 0, dashZ: 0, phase: 0, legs: 0, move: 0, gun: 'staple', cool: 0, kick: 0, hurt: 0, safe: 0, sticky: 0 };
    zs = []; late = []; shots = []; lobs = []; pools = []; bits = []; puffs = []; rings = []; items = []; stuck = { wall: [], floor: [], w: 0, f: 0 }; st = { t: 0, kills: 0, spawn: .5, combo: 0, comboT: 0, best: 0, score: 0, swapped: false, perk: { multi: 0, rate: 1, dmg: 1, pierce: 0, chalk: 0, speed: 1, dash: 1, leech: 0, burst: 0 } }; slow = 1; freeze = 0; W.zone(false); W.U.dim.value = W.U.white.value = 0;
    for (const o of ROOMS) if (o.name !== 'canteen') for (let j = o.open ? 0 : 1; j < 2; j++) for (let i = 0; i < 60; i++) { const x = o.x + rnd(-.8, .8) * o.X, z = o.z + rnd(-.7, .7) * o.Y; if (!solid[cell(x, z)]) { items.push({ x, z, t: -1e5, stays: true }); break; } } // One milk in every room, to find when you need it, and two on the roof.
  }
  reset();
  const far = (x, z) => { const c = cell(x, z); if (!solid[c]) return dist[c] * CELL; let d = 1e9; for (const k of [-GW - 1, -GW, -GW + 1, -1, 1, GW - 1, GW, GW + 1]) d = Math.min(d, dist[c + k] ?? 1e9); return (d + 1) * CELL; }; // Walking distance to you, also for someone squeezed against a table.
  // Zombies come from where you can't see them: through a dark door, or already roaming a bit further away.
  function source() {
    if (W.onRoof) { const l = CLIMB.filter((c) => { const d = Math.hypot(c.x - me.x, c.z - me.z); return d > 3.6 && !zs.some((z) => z.climb > 0 && Math.hypot(z.x - c.x, z.z - c.z) < 1.2); }); return l[Math.floor(Math.random() * l.length)] || null; }
    const shut = M?.exit, doors = DARK.filter((d) => { if (shut && Math.hypot(d.x - shut.x, d.z - shut.z) < 4) return false; const l = far(d.x + d.ex * 1.3, d.z + d.ez * 1.3); return l > 7 && l < 24; }); if (doors.length && Math.random() < .4) return doors[Math.floor(Math.random() * doors.length)];
    for (let i = 0; i < 90; i++) { const a = rnd(0, TAU), l = rnd(7, 17), x = me.x + Math.cos(a) * l, z = me.z + Math.sin(a) * l; if (x < MAP.x0 || x > MAP.x1 || z < MAP.z0 || z > MAP.z1) continue; const c = cell(x, z); if (!solid[c] && dist[c] * CELL > 9 && dist[c] * CELL < 24 && !W.sees(x, z)) return { x, z }; }
    return doors[0] || null;
  }
  const most = () => Math.round(quality.cap * clamp(tune.crowd, 1, 1.6)); // More than this at once would be too slow for this device.
  const heat = () => (M?.on ? M.heat : V?.on ? V.heat : 0); // How wild it gets: follows the mission or the wave.
  function spawn(kind, at, s = {}) { // s: how much stronger than normal (waves).
    const k = KIND[kind], d = at ? { x: at[0], z: at[1] } : source(); if (!d) return null; const door = d.ex !== undefined;
    const z = { kind, k, x: d.x + (door && !d.ex ? rnd(-.4, .4) : 0), z: d.z + (door && !d.ez ? rnd(-.4, .4) : 0), dir: 0, hp: k.hp * (s.hp || 1 + (k.big === 2 ? 0 : heat()) / 240), v: rnd(...k.v) * (s.v || 1), bite: k.bite * (s.bite || 1), climb: d.climb ? 1.5 : 0, y: 0, edge: d.climb ? d : null, size: rnd(...k.size), phase: rnd(0, 1), hurt: 0, kx: 0, kz: 0, act: 0, actLen: 0, did: false, cool: rnd(1, 3), mad: 0, pins: [], see: false, seeT: rnd(0, .3), wob: rnd(0, TAU), talk: at ? rnd(.5, 4) : rnd(0, 1.2), foot: 0, lost: 0, enter: door && !d.climb ? 1.3 : 0, ex: door ? d.ex : 0, ez: door ? d.ez : 0 };
    z.dir = door ? Math.atan2(-d.ex, -d.ez) : Math.atan2(-(me.x - z.x), -(me.z - z.z)); if (z.climb) climb(z, 0); zs.push(z); return z;
  }

  function climb(z, dt) { // Up along the outside of the building, over the low wall and down on the roof.
    z.climb -= dt; const t = 1 - Math.max(0, z.climb) / 1.5, e = z.edge, up = t < .5 ? -1.9 + 2.5 * (t / .5) : t < .72 ? .6 : .6 * (1 - (t - .72) / .28), o = .62 - 1.25 * clamp((t - .42) / .5, 0, 1); z.y = up; z.x = e.x - e.ex * o; z.z = e.z - e.ez * o; if (z.climb <= 0) { z.climb = 0; z.y = 0; }
  }

  // ---------- controls
  const key = {}, mouse = { x: innerWidth / 2, y: innerHeight / 3, down: false }, L = { id: null }, R = { id: null }; let touch = matchMedia('(pointer: coarse)').matches, wantDash = false;
  document.body.classList.toggle('touch', touch);
  addEventListener('keydown', (e) => {
    if (e.target.matches?.('input')) return; const k = e.code; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(k) && mode === 'play') e.preventDefault(); if (e.repeat) return; key[k] = true;
    if (k === 'Escape' || k === 'KeyP') pause(mode === 'play'); if (mode === 'cards') { if (/^Digit[123]$/.test(k)) V.pick(+k[5] - 1); return; } if (mode === 'title' || mode === 'over' || mode === 'passed') { if (k === 'Enter' && !e.target.matches?.('button')) mode === 'over' ? retry() : mode === 'passed' ? $('pAgain').click() : begin(); return; }
    if (k === 'Space' || k === 'ShiftLeft' || k === 'ShiftRight') wantDash = true; if (k === 'Digit1') swap('staple'); if (k === 'Digit2') swap('chalk'); if (k === 'KeyQ' || k === 'KeyE') swap();
  });
  addEventListener('keyup', (e) => { key[e.code] = false; });
  addEventListener('blur', () => { for (const k in key) key[k] = false; mouse.down = false; L.id = R.id = null; if (mode === 'play') pause(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') pause(true); });
  addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { if (mode === 'play' && performance.now() - (st.wheel || 0) > 180) { st.wheel = performance.now(); swap(); } e.preventDefault(); }, { passive: false });
  const isTouch = (v) => { if (v !== touch) { touch = v; document.body.classList.toggle('touch', v); } };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') { isTouch(false); mouse.x = e.clientX; mouse.y = e.clientY; if (e.button === 0) mouse.down = true; return; }
    isTouch(true); e.preventDefault(); const s = e.clientX < innerWidth / 2 ? L : R; if (s.id !== null) return; s.id = e.pointerId; s.x0 = s.x = e.clientX; s.y0 = s.y = e.clientY; canvas.setPointerCapture?.(e.pointerId);
  });
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; return; } for (const s of [L, R]) if (s.id === e.pointerId) { s.x = e.clientX; s.y = e.clientY; const d = Math.hypot(s.x - s.x0, s.y - s.y0); if (d > 62) { const k = 1 - 62 / d; s.x0 += (s.x - s.x0) * k; s.y0 += (s.y - s.y0) * k; } } });
  const lift = (e) => { if (e.pointerType === 'mouse') { if (e.button === 0) mouse.down = false; return; } for (const s of [L, R]) if (s.id === e.pointerId) s.id = null; };
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
  for (const [id, f] of [['dash', () => { wantDash = true; }], ['swap', () => swap()], ['pause', () => pause(mode === 'play')]]) $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); f(); });
  $('g1').addEventListener('click', () => swap('staple')); $('g2').addEventListener('click', () => swap('chalk'));
  function thumbs() { for (const [s, id] of [[L, 'sl'], [R, 'sr']]) { const e = $(id), on = s.id !== null && mode === 'play'; e.hidden = !on; if (on) { e.style.transform = `translate(${s.x0}px, ${s.y0}px)`; e.firstElementChild.style.transform = `translate(${s.x - s.x0}px, ${s.y - s.y0}px)`; } } }
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const stick = (s) => { if (s.id === null) return [0, 0, 0]; const x = (s.x - s.x0) / 62, y = (s.y - s.y0) / 62, m = Math.hypot(x, y); return m < .16 ? [0, 0, 0] : [x / m, y / m, Math.min(1, (m - .16) / .7)]; };
  function swap(to) { const n = to || (me.gun === 'staple' ? 'chalk' : 'staple'); if (mode !== 'play' || n === me.gun) return; me.gun = n; me.cool = Math.max(me.cool, .16); me.kick = -.6; st.swapped = true; S.play('swap', { vol: .8 }); hud(true); }

  // ---------- hits, slime and mess
  const drop = (x, y, z, vx, vy, vz, s, c) => { if (bits.length < 400) bits.push({ x, y, z, vx, vy, vz, s, c, t: 0 }); };
  const puff = (x, y, z, vx, vy, vz, s, life, a, c, grow = 1) => { if (puffs.length < 240) puffs.push({ x, y, z, vx, vy, vz, s, life, a, c, grow, t: 0 }); };
  function goo(x, y, z, dx, dz, n, force) { for (let i = 0; i < n; i++) { const a = rnd(0, TAU), f = rnd(.2, 1) * force; drop(x, y, z, dx * f + Math.cos(a) * f * .6, rnd(.5, 3.4), dz * f + Math.sin(a) * f * .6, rnd(.018, .062), 0); } }
  function hit(z, dmg, dx, dz, push, y = 1.2) {
    if (z.dead || (z.climb > 0 && z.y < -.6)) return; z.hp -= dmg * tune.damage * st.perk.dmg / tune.life; z.hurt = 1; const big = z.k.big || 0, m = [1, .35, .05][big]; z.kx += dx * push * m; z.kz += dz * push * m; goo(z.x - dx * .1, y * z.size, z.z - dz * .1, dx, dz, 5, 2.6); S.play('hit', { x: z.x, z: z.z, vol: .4, gap: .035, most: 5 });
    if (z.hp <= 0) {
      z.dead = .001; z.fall = 0; st.kills++; st.combo++; st.comboT = 2.2; st.best = Math.max(st.best, st.combo); me.hp = Math.min(me.max, me.hp + st.perk.leech * (me.hp > 0)); if (st.perk.burst && Math.random() < st.perk.burst) burst(z); st.score += z.k.score * Math.min(5, 1 + Math.floor(st.combo / 8)); S.play('splat', { x: z.x, z: z.z, vol: .8, most: 5 }); S.play(big ? 'cookdie' : 'die', { x: z.x, z: z.z, vol: big > 1 ? 1.4 : .75, rate: big > 1 ? .72 : z.kind === 'walkB' ? 1.22 : z.kind === 'coach' ? 1.08 : 1, most: 4 }); goo(z.x, 1.1 * z.size, z.z, dx, dz, [20, 34, 110][big], big > 1 ? 7 : 4); W.splat(z.x + dx * .25, z.z + dz * .25, rnd(.55, .8) * [1, 1.6, 3][big]);
      if (big > 1) { st.slow = 1.3; for (let i = 0; i < 12; i++) { const a = rnd(0, TAU), l = rnd(.8, 3.4); W.splat(z.x + Math.cos(a) * l, z.z + Math.sin(a) * l, rnd(.25, .7)); } }
      for (let i = 0; i < 3; i++) W.splat(z.x + dx * rnd(.3, 1.8) + rnd(-.5, .5), z.z + dz * rnd(.3, 1.8) + rnd(-.5, .5), rnd(.14, .3));
      freeze = Math.max(freeze, [.028, .07, .16][big]); W.cam.shake = Math.max(W.cam.shake, [.05, .16, .4][big]);
      if (Math.random() < (big ? .8 : .05) && items.filter((i) => !i.stays).length < 4) items.push({ x: z.x, z: z.z, t: 0 });
    }
  }
  function burst(z) { rings.push({ x: z.x, z: z.z, t: 0, len: .45, r: 2.6, c: [.45, 1, .15] }); goo(z.x, .9, z.z, 0, 0, 26, 6); for (const o of [...zs]) { const dx = o.x - z.x, dz = o.z - z.z, d = Math.hypot(dx, dz); if (o !== z && !o.dead && d < 2.5) late.push({ z: o, t: .07, dx: dx / (d || 1), dz: dz / (d || 1) }); } }
  function hurtMe(d, x, z) { if (me.safe > 0 || mode !== 'play' || me.gone) return; me.hp -= d * tune.hurt; me.hurt = 1; me.safe = .35; W.cam.shake = Math.max(W.cam.shake, .14); S.play('hurt', { vol: .9, gap: .2 }); const a = Math.hypot(me.x - x, me.z - z) || 1; me.vx += (me.x - x) / a * 3; me.vz += (me.z - z) / a * 3; if (navigator.vibrate && touch) navigator.vibrate(30); if (me.hp <= 0) finish(); }
  const HANDS = W.chars.player.meta.hands, SIZE = 1.08, hand = HANDS[0][0].map((v) => v * SIZE); // Right hand: to the side, forward, up.
  function muzzle() { // The gun sits in the right hand, a little to the side, and points where you look.
    const hx = hand[0], hy = hand[2] + (HANDS[2] + (HANDS[1] - HANDS[2]) * me.move) * SIZE, lz = -hand[1] + me.kick * .07, s = Math.sin(me.dir), c = Math.cos(me.dir);
    return { x: me.x + hx * c + lz * s, y: hy, z: me.z - hx * s + lz * c, fx: -s, fz: -c };
  }
  function aimed(s, len, range) { // From the hand to the tip of the gun, and then as far as the walls allow.
    const l = reach(s.x, s.z, s.fx, s.fz, range + len); s.wall = l < range + len; const o = Math.min(len, Math.max(0, l - .02)); s.x += s.fx * o; s.z += s.fz * o; s.left = Math.max(.02, l - o); return s;
  }
  function lever() { // The handle of the staple gun: down when it shoots, up again, and already on its way down for the next one while you hold the button.
    const k = 1 - clamp(me.cool / (GUN.staple.gap / st.perk.rate), 0, 1); return k < .5 ? Math.pow(1 - k / .5, 1.6) : k > .72 && k < 1 && st.held ? Math.pow((k - .72) / .28, 2) * .75 : 0;
  }
  function shoot() {
    const g = GUN[me.gun], P = st.perk, m = muzzle(), len = me.gun === 'staple' ? .66 : .55; me.cool = g.gap / (me.gun === 'staple' ? P.rate : 1); const tx = m.x + m.fx * len, tz = m.z + m.fz * len;
    if (me.gun === 'staple') { me.kick = 1.5; for (let i = 0; i <= P.multi; i++) { const a = rnd(-.018, .018) + (i - P.multi / 2) * .085, fx = m.fx * Math.cos(a) - m.fz * Math.sin(a), fz = m.fz * Math.cos(a) + m.fx * Math.sin(a); shots.push(aimed({ x: m.x, z: m.z, y: m.y, fx, fz, v: 28, g, chalk: 0, spin: rnd(-.5, .5), more: P.pierce, seen: P.pierce ? new Set() : null }, len, 17)); } S.play('staple', { vol: .55, vary: .06, most: 4 }); W.cam.shake = Math.max(W.cam.shake, .035); W.U.flash.value.set(tx, m.y, tz, .35); W.U.flashCol.value.set(.9, .95, 1); }
    else { me.kick = 2.4; const n = g.n + P.chalk; for (let i = 0; i < n; i++) { const a = (i / (n - 1) - .5) * (.62 + P.chalk * .022) + rnd(-.04, .04), fx = m.fx * Math.cos(a) - m.fz * Math.sin(a), fz = m.fz * Math.cos(a) + m.fx * Math.sin(a); shots.push(aimed({ x: m.x, z: m.z, y: m.y, fx, fz, v: rnd(22, 27), g, chalk: 1 }, len, rnd(5, 6.4))); } for (let i = 0; i < 16; i++) { const a = rnd(-.38, .38), fx = m.fx * Math.cos(a) - m.fz * Math.sin(a), fz = m.fz * Math.cos(a) + m.fx * Math.sin(a), v = rnd(1.5, 7.5); puff(tx, m.y, tz, fx * v, rnd(-.2, .5), fz * v, rnd(.10, .22), rnd(.45, .95), rnd(.25, .5), [.95, .95, .98], 3.2); } S.play('chalk', { vol: .85 }); W.cam.shake = Math.max(W.cam.shake, .10); W.U.flash.value.set(tx, m.y, tz, 3.4); W.U.flashCol.value.set(.9, .95, 1); me.vx -= m.fx * 1.8; me.vz -= m.fz * 1.8; }
  }

  // ---------- one step of the game
  function step(dt) {
    st.t += dt; me.cool -= dt; me.safe -= dt; me.hurt = Math.max(0, me.hurt - dt * 4); me.kick += (0 - me.kick) * Math.min(1, dt * 18); if ((st.comboT -= dt) < 0) st.combo = 0;
    // you
    let [mx, mz, mm] = stick(L); const kx = (key.KeyD || key.ArrowRight ? 1 : 0) - (key.KeyA || key.ArrowLeft ? 1 : 0), kz = (key.KeyS || key.ArrowDown ? 1 : 0) - (key.KeyW || key.ArrowUp ? 1 : 0);
    if (kx || kz) { const l = Math.hypot(kx, kz); mx = kx / l; mz = kz / l; mm = 1; }
    let fire = false, aim = me.dir; const [ax, az, am] = stick(R);
    if (touch) { if (am > 0) { aim = Math.atan2(-ax, -az); fire = am > .25; const t = assist(aim); if (t !== null) aim = t; } else if (mm > .1) aim = Math.atan2(-mx, -mz); }
    else { const p = W.pointAt(mouse.x, mouse.y, 1.15), d = Math.hypot(p.x - me.x, p.z - me.z); if (d > .3) aim = Math.atan2(-(p.x - me.x), -(p.z - me.z)) + (d > 1 ? Math.asin(clamp(hand[0] / d, -.3, .3)) : 0); fire = mouse.down; }
    me.dir += turn(me.dir, aim) * Math.min(1, dt * (touch ? 16 : 30));
    me.sticky = 0; for (const p of pools) if (p.t > 0 && Math.hypot(me.x - p.x, me.z - p.z) < p.r) me.sticky = 1;
    me.stam = Math.min(100, me.stam + dt * 24 * st.perk.dash);
    if (me.gone) { mx = mz = mm = 0; fire = false; wantDash = false; } // Already in the helicopter.
    if (wantDash) { wantDash = false; if (me.stam >= 34 && me.dash <= 0) { me.stam -= 34; me.dash = .19; me.safe = Math.max(me.safe, .24); const l = mm > .1; me.dashX = l ? mx : -Math.sin(me.dir); me.dashZ = l ? mz : -Math.cos(me.dir); S.play('dash', { vol: .8 }); for (let i = 0; i < 9; i++) puff(me.x, .15, me.z, rnd(-1, 1) - me.dashX, rnd(.1, .6), rnd(-1, 1) - me.dashZ, rnd(.12, .22), rnd(.3, .6), .22, [.6, .58, .55], 2.4); } }
    const v = 4.7 * tune.speed * st.perk.speed * (me.sticky ? .48 : 1) * (fire ? .86 : 1), acc = Math.min(1, dt * 13); me.vx += (mx * mm * v - me.vx) * acc; me.vz += (mz * mm * v - me.vz) * acc;
    if (me.dash > 0) { me.dash -= dt; me.vx = me.dashX * 13 * Math.sqrt(tune.speed); me.vz = me.dashZ * 13 * Math.sqrt(tune.speed); if (me.dash <= 0) { me.vx *= .4; me.vz *= .4; } }
    me.x += me.vx * dt; me.z += me.vz * dt; collide(me, .32);
    const sp = Math.hypot(me.vx, me.vz); me.move += (clamp(sp / 3.2, 0, 1) - me.move) * Math.min(1, dt * 14);
    if (sp > .3) { let a = turn(me.dir, Math.atan2(-me.vx, -me.vz)), back = 1; if (Math.abs(a) > 1.75) { a = turn(0, a + Math.PI); back = -1; } me.legs += turn(me.legs, clamp(a, -1.45, 1.45)) * Math.min(1, dt * 14); me.phase += back * sp / 2.75 * dt; if (Math.floor(me.phase * 2) !== me.foot) { me.foot = Math.floor(me.phase * 2); if (me.dash <= 0) S.play('step', { vol: .55, gap: .09 }); } } else me.legs += (0 - me.legs) * Math.min(1, dt * 8);
    st.held = fire; if (fire && me.cool <= 0 && me.dash <= 0) shoot();
    // more and more zombies
    const hot = heat(), cap = Math.round(clamp((11 + hot * .5) * tune.crowd, 3, most()));
    if (!V.on && !me.gone && (st.spawn -= dt) <= 0 && zs.length < cap) { const q = Math.random(), t = hot; let k = q < .5 ? 'walkA' : 'walkB'; const n = (w) => zs.reduce((s, z) => s + (z.kind === w), 0); if (t > 14 && q < .10 && n('cook') < 1 + t / 60) k = 'cook'; else if (t > 28 && q > .88 && n('coach') < 1 + t / 70) k = 'coach'; if (!st.cook && t > 14) { st.cook = 1; k = 'cook'; } if (!st.coach && t > 28) { st.coach = 1; k = 'coach'; } spawn(k); st.spawn = Math.max(.15, 1 - hot / 125) / tune.crowd * rnd(.6, 1.4); }
    if ((flowT -= dt) <= 0) { flowT = .22; flow(me.x, me.z); }
    S.ear.x = me.x; S.ear.z = me.z; zombies(dt); things(dt); M.tick(dt); V.tick(dt);
  }
  function assist(dir) { // Phones: help the aim a little when a zombie is almost in line.
    let best = .26, out = null; for (const z of zs) { if (z.dead || z.enter > .4 || z.climb > .7) continue; const d = Math.hypot(z.x - me.x, z.z - me.z); if (d > 10 || d < .4) continue; if (reach(me.x, me.z, (z.x - me.x) / d, (z.z - me.z) / d, d) < d - .1) continue; const a = Math.atan2(-(z.x - me.x), -(z.z - me.z)), k = Math.abs(turn(dir, a)) * (1 + d * .03); if (k < best) { best = k; out = a + Math.asin(clamp(hand[0] / d, -.3, .3)); } } return out;
  }
  const VOICE = { walkA: 'moanA', walkB: 'moanB', cook: 'cook', coach: 'coach', boss: 'cook' };
  let hush = 0; // Shortest wait before the next zombie may open its mouth, so a crowd is a choir and not one big noise.
  function speak(z, d, dt) {
    if ((z.talk -= dt) > 0) return; if (d > 17 || hush > 0) { z.talk = rnd(.2, .8); return; }
    if (S.play(VOICE[z.kind], { x: z.x, z: z.z, vol: z.mad > 0 ? 1.35 : 1.15, rate: 1.06 / Math.sqrt(z.size) * (z.mad > 0 ? 1.12 : 1), group: 'voice', most: 7 })) hush = clamp(.55 - zs.length * .008, .16, .5); z.talk = rnd(2.2, 6.5) + zs.length * .06;
  }
  const near = new Map();
  function zombies(dt) {
    hush -= dt; near.clear(); for (const z of zs) if (!z.dead) { const k = Math.floor(z.x) * 1000 + Math.floor(z.z); (near.get(k) || near.set(k, []).get(k)).push(z); }
    for (const z of zs) {
      z.hurt = Math.max(0, z.hurt - dt * 8);
      if (z.dead) { z.dead += dt; z.fall = Math.min(1, z.dead / .24); continue; }
      const dx = me.x - z.x, dz = me.z - z.z, d = Math.hypot(dx, dz) || 1; z.mad = Math.max(0, z.mad - dt); z.cool -= dt; speak(z, d, dt); if (d < 6 && Math.floor(z.phase * 2) !== z.foot) { z.foot = Math.floor(z.phase * 2); S.play('drag', { x: z.x, z: z.z, vol: z.k.big ? .9 : .5, rate: z.k.big ? .75 : 1, gap: .07, most: 4 }); } z.x += z.kx * dt; z.z += z.kz * dt; const f = Math.exp(-dt * 9); z.kx *= f; z.kz *= f;
      if (z.sleep) { if (d < 8.5 && clear(z.x, z.z, me.x, me.z)) { z.sleep = false; z.mad = 2; } else { z.phase += dt * .3; z.dir += Math.sin(st.t * .7 + z.wob) * dt * .8; z.x -= Math.sin(z.dir) * .35 * dt; z.z -= Math.cos(z.dir) * .35 * dt; collide(z, z.k.r); continue; } } // Has not seen you yet.
      if (z.climb > 0) { climb(z, dt); z.phase += dt * .6; continue; }
      if ((z.lost = far(z.x, z.z) > 32 && !z.enter && z.kind !== 'boss' && !z.keep ? z.lost + dt : 0) > 3) { z.gone = true; V.back(); continue; } // Too far behind: it comes back somewhere closer.
      if (d < 7 || z.keep || (z.kind === 'boss' && !V.on)) z.away = 0; else if ((z.away = (z.away || 0) + dt) > (V.on ? 14 : 22)) { const q = source(); if (q) { z.away = 0; const door = q.ex !== undefined && !q.climb; Object.assign(z, { x: q.x, z: q.z, act: 0, see: false, enter: door ? 1.3 : 0, ex: q.ex || 0, ez: q.ez || 0, climb: q.climb ? 1.5 : 0, edge: q.climb ? q : null }); if (z.climb) climb(z, 0); continue; } } // Too long on its way, or stuck behind something: it takes a short cut.
      if (z.enter > 0) { const s = Math.min(z.enter, z.v * tune.zspeed * dt); z.enter -= s; z.x += z.ex * s; z.z += z.ez * s; z.phase += s / (z.k.stride * z.size); if (z.enter <= 0) z.enter = 0; continue; }
      if ((z.seeT -= dt) <= 0) { z.seeT = .3; z.see = clear(z.x, z.z, me.x, me.z); }
      let gx, gz; if (z.see || (d < 2.6 && far(z.x, z.z) < d + .9)) { gx = dx / d; gz = dz / d; } else [gx, gz] = downhill(z);
      let v = z.v * tune.zspeed * (z.mad > 0 ? 1.85 : 1); const w = Math.sin(st.t * 1.3 + z.wob) * (z.kind === 'coach' ? .1 : .32) * Math.min(1, d / 3), c = Math.cos(w), s = Math.sin(w); [gx, gz] = [gx * c - gz * s, gx * s + gz * c];
      if (z.act > 0) {
        z.act -= dt; const p = 1 - z.act / z.actLen; v *= z.move; z.dir += turn(z.dir, Math.atan2(-dx, -dz)) * Math.min(1, dt * 5);
        if (!z.did && p > z.when) { z.did = true;
          if (z.what === 'bite') { S.play('bite', { x: z.x, z: z.z, vol: .95, rate: z.k.big ? .72 : z.kind === 'walkB' ? 1.15 : 1, gap: .08, most: 4 }); if (d < 1.35 + (z.k.r - .33)) hurtMe(z.bite, z.x, z.z); }
          else if (z.what === 'throw') { const lead = .55; let tx = me.x + me.vx * lead, tz = me.z + me.vz * lead; if (!clear(me.x, me.z, tx, tz) || !roomAt(tx, tz)) { tx = me.x; tz = me.z; } for (const [ox, oz] of z.k.big > 1 ? [[0, 0], [rnd(1.4, 2.4), rnd(-1.6, 1.6)], [rnd(-2.4, -1.4), rnd(-1.6, 1.6)]] : [[0, 0]]) if (!ox || roomAt(tx + ox, tz + oz)) lobs.push({ x0: z.x, z0: z.z, x: tx + ox, z: tz + oz, t: 0, len: .85 + Math.abs(ox) * .08 }); S.play('clang', { x: z.x, z: z.z, vol: .9 }); S.play('cook', { x: z.x, z: z.z, vol: .6, group: 'voice', most: 7 }); }
          else { S.play('whistle', { x: z.x, z: z.z, vol: 1.1 }); rings.push({ x: z.x, z: z.z, t: 0, len: .7, r: 6.5, c: [1, .75, .1] }); for (const o of zs) if (!o.dead && o !== z && Math.hypot(o.x - z.x, o.z - z.z) < 6.5) o.mad = 4.5; } }
      } else {
        z.dir += turn(z.dir, Math.atan2(-gx, -gz)) * Math.min(1, dt * 7);
        const act = (what, len, when, move, cool) => { z.what = what; z.act = z.actLen = len; z.when = when; z.move = move; z.did = false; z.cool = cool; };
        if (d < 1.02 + (z.k.r - .33)) act('bite', z.k.big ? .85 : .62, .52, .35, z.cool); else if (z.k.big && z.cool <= 0 && z.see && d > 2.4 && d < 9) act('throw', 1.15, .56, 0, z.k.big > 1 ? rnd(1.6, 2.4) : rnd(2.8, 4)); else if (z.kind === 'coach' && z.cool <= 0 && z.see && zs.length > 3 && d < 9) act('whistle', 1.25, .28, .0, rnd(7, 10));
      }
      if (d < .62 + z.k.r * .3) v = 0; z.x += gx * v * dt; z.z += gz * v * dt; z.phase += v * dt / (z.k.stride * z.size);
      const cx = Math.floor(z.x), cz = Math.floor(z.z); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = near.get((cx + i) * 1000 + cz + j); if (l) for (const o of l) { if (o === z) continue; const ex = z.x - o.x, ez = z.z - o.z, r = z.k.r + o.k.r, q = ex * ex + ez * ez; if (q < r * r && q > 1e-6) { const e = Math.sqrt(q), m = (r - e) * .28 / e; z.x += ex * m; z.z += ez * m; } } }
      collide(z, Math.min(.44, z.k.r * .9)); // Also the biggest ones fit through every gap that the others take.
    }
    zs = zs.filter((z) => !z.gone && (!z.dead || z.dead < .5)); 
  }
  // Staples stay where they hit: in a wall, in a zombie (the last seven) or on the floor.
  const nail = (s) => { const room = ROOMS.findIndex((o) => Math.abs(s.x - o.x) <= o.X + .2 && Math.abs(s.z - o.z) <= o.Y + .2); stuck.wall[stuck.w++ % 110] = { x: s.x - s.fx * .05, y: s.y + rnd(-.05, .05), z: s.z - s.fz * .05, dir: Math.atan2(-s.fx, -s.fz) + rnd(-.25, .25), roll: rnd(-.5, .5), room }; };
  function pin(z, s) { const f = Math.atan2(-s.fx, -s.fz) - z.dir, c = Math.cos(z.dir), n = Math.sin(z.dir), w = z.k.r * .62 * (z.k.big > 1 ? 1.1 : 1), side = rnd(-.10, .10) * z.size, x = -s.fx * w - s.fz * side, d = -s.fz * w + s.fx * side; if (z.pins.length > (z.k.big > 1 ? 24 : 6)) z.pins.shift(); z.pins.push({ x: x * c - d * n, z: x * n + d * c, y: s.y * (z.k.big > 1 ? rnd(.8, 1.7) : rnd(.92, 1.14)), f, roll: rnd(-.6, .6) }); }
  function things(dt) {
    if (late.length) { const now = late.filter((l) => (l.t -= dt) <= 0); late = late.filter((l) => l.t > 0); for (const l of now) hit(l.z, 34, l.dx, l.dz, 4); } // Slime bombs hit a moment after the bang.
    for (const s of shots) { const d = Math.min(s.left, s.v * dt); let best = d, who = null;
      for (const z of zs) { if (z.dead || (z.climb > 0 && z.y < -.6) || s.seen?.has(z)) continue; const ex = z.x - s.x, ez = z.z - s.z, a = ex * s.fx + ez * s.fz; if (a < -.3 || a > d + .5) continue; const o = Math.abs(ex * s.fz - ez * s.fx); if (o < z.k.r + .09 && a - .2 < best) { best = Math.max(0, a - .2); who = z; } }
      s.x += s.fx * best; s.z += s.fz * best; s.left -= best; if (who) { const fall = s.chalk ? clamp(.35 + s.left / 5, .35, 1) : 1; if (!s.chalk) pin(who, s); hit(who, s.g.dmg * fall, s.fx, s.fz, s.g.push * fall, s.y); if (s.more > 0) { s.more--; s.seen.add(who); } else s.left = 0; } else if (s.left <= .01 && s.wall) { for (let i = 0; i < 3; i++) puff(s.x - s.fx * .06, s.y, s.z - s.fz * .06, rnd(-1, 1), rnd(0, 1), rnd(0, 1), .06, .3, .4, [.7, .7, .66], 3); if (!s.chalk) nail(s); } else if (s.left <= .01 && !s.chalk) drop(s.x, s.y, s.z, s.fx * 4, .6, s.fz * 4, 1, 1); if (s.chalk && Math.random() < .3) puff(s.x, s.y, s.z, 0, .1, 0, .05, .35, .3, [.95, .95, 1], 3); }
    shots = shots.filter((s) => s.left > .01);
    for (const l of lobs) { l.t += dt; if (l.t >= l.len) { S.play('splat', { x: l.x, z: l.z, vol: 1.1, rate: .72 }); pools.push({ x: l.x, z: l.z, r: 1.15, t: 6 }); W.splat(l.x, l.z, 1.12, .2); goo(l.x, .15, l.z, 0, 0, 16, 2.2); if (Math.hypot(me.x - l.x, me.z - l.z) < 1.1) hurtMe(12, l.x, l.z); } }
    lobs = lobs.filter((l) => l.t < l.len); for (const p of pools) p.t -= dt; pools = pools.filter((p) => p.t > 0);
    for (const b of bits) { b.t += dt; b.vy -= 11 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < .02 && !b.down) { b.down = 1; if (!b.c && b.s > .042 && Math.random() < .5) W.splat(b.x, b.z, b.s * rnd(2, 4), .05); if (b.c) { stuck.floor[stuck.f++ % 90] = { x: b.x, z: b.z, dir: b.t * 20, roll: rnd(-.25, .25) }; b.t = 9; } } } bits = bits.filter((b) => b.y > -.02 && b.t < 2);
    for (const p of puffs) { p.t += dt; const f = Math.exp(-dt * 3.2); p.vx *= f; p.vy *= f; p.vz *= f; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; } puffs = puffs.filter((p) => p.t < p.life);
    for (const r of rings) r.t += dt; rings = rings.filter((r) => r.t < r.len);
    for (const i of items) { i.t += dt; if (Math.hypot(me.x - i.x, me.z - i.z) < .75 && me.hp < me.max) { i.t = 99; me.hp = Math.min(me.max, me.hp + 25); S.play('pick'); rings.push({ x: i.x, z: i.z, t: 0, len: .4, r: 1.2, c: [.2, 1, .5] }); } } items = items.filter((i) => i.t < 18);
    const f = W.U.flash.value; f.w *= Math.exp(-dt * 26); W.cam.shake *= Math.exp(-dt * 9);
  }

  // ---------- hand everything to the screen
  const ROWS = 16, ACTS = 12, pose = {};
  function rows(p) { const q = ((p % 1) + 1) % 1 * ROWS, a = Math.floor(q); pose.r0 = a % ROWS; pose.r1 = (a + 1) % ROWS; pose.f = q - a; }
  function show(dt) {
    W.begin(); rows(me.phase); Object.assign(pose, { act: 16, actW: 1 - me.move, legs: me.legs * me.move, squash: 0, hurt: me.hurt * .5, lean: 0, mad: false, y: 0 }); if (!me.gone) W.add('player', me.x, me.z, me.dir, SIZE, pose);
    for (const z of zs) { rows(z.phase); const t = z.act > 0 ? 1 - z.act / z.actLen : 0; Object.assign(pose, { act: ROWS + t * (ACTS - 1), actW: z.act > 0 ? clamp(Math.min(t, 1 - t) * 7, 0, 1) : 0, legs: 0, squash: z.dead ? z.fall : 0, hurt: z.dead ? 1 : z.hurt, lean: clamp(Math.hypot(z.kx, z.kz) * .05, 0, .45), mad: z.mad > 0, y: z.climb > 0 ? z.y : 0 }); if (z.climb > 0) { pose.act = ROWS + 5; pose.actW = .85; } W.add(z.k.body || z.kind, z.x, z.z, z.dir, z.size, pose);
      if (!z.dead && z.pins.length) { const c = Math.cos(z.dir), s = Math.sin(z.dir); for (const p of z.pins) W.staple(z.x + p.x * c + p.z * s, p.y, z.z - p.x * s + p.z * c, z.dir + p.f, 0, p.roll, 1.35); } }
    for (const s of stuck.wall) if (s.room < 0 || W.rooms[s.room].cutAt.value > 2.3) W.staple(s.x, s.y, s.z, s.dir, 0, s.roll, 1.35); for (const s of stuck.floor) W.staple(s.x, .025, s.z, s.dir, 0, s.roll, 1.35);
    const D = W.drops, B = W.bits; D.n = B.n = 0; W.puffs.n = W.rings.n = 0;
    for (const b of bits) { if (b.c) W.staple(b.x, b.y, b.z, b.t * 20, b.t * 11, 0, 1); else { const v = Math.hypot(b.vx, b.vy, b.vz) + .01; W.put(D, b.x, b.y, b.z, b.s, b.s * (1 + v * .28), b.s, b.vx / v, b.vy / v, b.vz / v); } }
    for (const s of shots) if (s.chalk) W.put(B, s.x, s.y, s.z, .035, .11, .035, s.fx, 0, s.fz, 1.4, 1.4, 1.45); else { W.staple(s.x, s.y, s.z, Math.atan2(-s.fx, -s.fz), 0, s.spin, 1.7, 1); W.put(B, s.x - s.fx * .42, s.y, s.z - s.fz * .42, .010, .5, .010, s.fx, 0, s.fz, 1.7, 1.5, 1.1); W.quad(W.glow, s.x, s.y, s.z, .20, .35, .9, .8, .6); }
    for (const l of lobs) { const t = l.t / l.len, x = l.x0 + (l.x - l.x0) * t, z = l.z0 + (l.z - l.z0) * t, y = 1.9 * (1 - t) + 3.6 * t * (1 - t) + .05; W.put(D, x, y, z, .17, .19, .17, Math.sin(l.t * 9), 1, Math.cos(l.t * 9)); W.put(D, x - .12, y + .08, z, .08, .08, .08); W.quad(W.rings, l.x, .02, l.z, 1.15, .35 + .5 * t, .35, 1, .15); }
    for (const p of pools) W.quad(W.rings, p.x, .07, p.z, p.r, Math.min(1, p.t) * .22, .4, 1, .2);
    for (const r of rings) { const t = r.t / r.len; W.quad(W.rings, r.x, .03, r.z, r.r * Math.sqrt(t), (1 - t) * .9, ...r.c); }
    for (const i of items) { const y = .42 + Math.sin(i.t * 3) * .06; if (i.t < 14 || Math.sin(i.t * 14) > 0) { W.put(B, i.x, y, i.z, .15, .27, .15, .15, 1, .1, .95, .97, 1); W.put(B, i.x, y + .02, i.z, .155, .09, .155, .15, 1, .1, .06, .32, .85); W.quad(W.glow, i.x, y, i.z, .55, .35, .3, .7, 1); W.quad(W.rings, i.x, .02, i.z, .42, .8, .3, .75, 1); } }
    for (const p of puffs) { const t = p.t / p.life; W.quad(W.puffs, p.x, p.y, p.z, p.s * (1 + p.grow * t), p.a * (1 - t), ...p.c); }
    const m = muzzle(), f = W.U.flash.value; for (const k in W.guns) W.guns[k].visible = k === me.gun && !me.gone; const g = W.guns[me.gun]; g.position.set(m.x, m.y, m.z); g.rotation.set(Math.max(0, me.kick) * .05, me.dir, 0, 'YXZ'); g.scale.setScalar(me.gun === 'staple' ? 1.3 : 1.1); if (me.gun === 'staple') W.squeeze(lever());
    if (f.w > .25) { W.quad(W.glow, f.x, f.y, f.z, .22 + f.w * .10, Math.min(1, f.w * .5), ...W.U.flashCol.value.toArray()); W.quad(W.glow, f.x, f.y, f.z, .10, 1, 1, .95, .8); }
    let far = reach(m.x, m.z, m.fx, m.fz, 13); for (const z of zs) { if (z.dead) continue; const ex = z.x - m.x, ez = z.z - m.z, a = ex * m.fx + ez * m.fz; if (a > 0 && a < far && Math.abs(ex * m.fz - ez * m.fx) < z.k.r) far = a - .15; }
    W.laser.visible = mode === 'play' && !me.gone; const tip = me.gun === 'staple' ? .68 : .5; W.laser.position.set(m.x + m.fx * tip, m.y + .03, m.z + m.fz * tip); W.laser.rotation.set(0, me.dir, 0); W.laser.scale.set(.028, 1, Math.max(.1, far - tip));
    if (mode === 'play' && !me.gone) W.quad(W.glow, m.x + m.fx * far, m.y, m.z + m.fz * far, .10, .8, 1, .1, .1);
    M.draw(dt, zs, items, W.U.time.value); W.end(); W.send(D); W.send(B); W.send(W.staples); W.flush(W.puffs); W.flush(W.rings);
    // the camera looks a little ahead of you, and not further out than the edge of the school
    const c = W.cam, a = Math.min(1, dt * 5), wide = canvas.clientWidth / canvas.clientHeight, half = Math.min(8.5, c.dist * .286 * wide), k = c.dist / 15.4; let tx = me.x - Math.sin(me.dir) * 1.1, tz = me.z - Math.cos(me.dir) * .9;
    if (mode === 'title') { tx = Math.sin(st.t * .12) * 2.6; tz = -1.4; } else if (W.onRoof) { // The roof: you may look over the edge, down to the street.
      const b = me.gone && M.bird; if (b) { tx = b.x; tz = b.z - b.y * .6; } const m = Math.max(0, ROOF.X + 2.2 - half); tx = clamp(tx, ROOF.x - m, ROOF.x + m); tz = clamp(tz, ROOF.z - (b ? 15 : 5.4), ROOF.z + ROOF.Y - 3.6 * Math.min(1.25, k)); } else { tx = clamp(tx, MAP.x0 + half - .4, MAP.x1 - half + .4); const o = roomAt(me.x, me.z, .7); if (o && o.z > -9) edge = o.z + o.Y - 3.8 * Math.min(1.25, k); else edge = 9; tz = Math.min(Math.max(tz, MAP.z0 + 4.6 * Math.min(1.25, k)), Math.max(edge, me.z - 3.4 * k)); }
    c.x += (tx - c.x) * a; c.z += (tz - c.z) * a; W.view(tune.zoom, tune.angle); W.lookFrom(mode === 'title' ? 0 : me.x, mode === 'title' ? 0 : me.z, dt || .001);
  }
  let edge = 9;

  // ---------- numbers on the screen
  const NAMES = { roof: 'Roof', canteen: 'Canteen', hall: 'Hallway', gym: 'Gym', library: 'Library', classroom: 'Maths room', lab: 'Science lab', art: 'Art room', lounge: "Teachers' room" }; let shown = '', place = '';
  function hud(force) {
    const s = [Math.ceil(me.hp), me.max, Math.round(me.stam / 2), st.kills, st.score, Math.floor(st.t), me.gun, st.combo, roomAt(me.x, me.z)?.name, V.on && V.text()].join(); if (s === shown && !force) return; shown = s;
    $('hp').style.transform = `scaleX(${clamp(me.hp / me.max, 0, 1)})`; $('hpn').textContent = Math.max(0, Math.ceil(me.hp)); $('st').style.transform = `scaleX(${me.stam / 100})`; $('stam').classList.toggle('low', me.stam < 34); $('kills').textContent = V.on ? st.score.toLocaleString('en-US') : st.kills; $('what').textContent = V.on ? 'points' : 'slimed'; const c = M.on ? M.clock : null; $('time').textContent = V.on ? 'Wave ' + V.n : c !== null ? 'Nuke ' + clock(Math.ceil(c)) : M.on && M.which === 2 && M.step === 6 ? 'Go!' : clock(st.t); $('clock').className = c !== null ? 'neon' : 'neon blue'; $('clock').classList.toggle('late', c !== null && c < 60);
    if (V.on) { const h = V.text(), b = V.boss; if ($('goal').innerHTML !== h) $('goal').innerHTML = h; $('goal').hidden = !h; $('task').hidden = !b || b.dead; if (b && !b.dead) { $('taskName').textContent = 'Head cook'; $('taskBar').style.transform = `scaleX(${clamp(b.hp / b.full, 0, 1).toFixed(3)})`; $('taskBar').style.background = '#ff5546'; } }
    const o = roomAt(me.x, me.z); if (o && o.name !== place) { place = o.name; $('place').textContent = NAMES[place]; }
    $('g1').classList.toggle('on', me.gun === 'staple'); $('g2').classList.toggle('on', me.gun === 'chalk'); $('swap').firstElementChild.textContent = me.gun === 'staple' ? 'Chalk' : 'Staples'; $('combo').textContent = st.combo >= 5 ? st.combo + ' in a row' : ''; $('hud').classList.toggle('danger', me.hp < me.max * .3);
  }
  const clock = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  const screen = (m) => { mode = m; document.body.dataset.mode = m; };
  function begin(kind = kindOfRun) { // 'mission', 'roof' or 'waves'
    kindOfRun = kind; document.body.classList.remove('gone'); S.start(); M.stop(); V.stop(); reset(); fair = normal(); W.zone(false);
    const at = kind === 'mission' ? null : kind === 'roof' ? M.deal() : M.anywhere(ROOMS.filter((o) => !o.open)[Math.floor(Math.random() * 8)], 2); if (at) { me.x = at.x; me.z = at.z; } flow(me.x, me.z); W.cam.x = me.x; W.cam.z = me.z - 1; S.play('bell', { vol: .55 });
    if (!at) for (const [k, ...p] of [['walkA', -8, 1], ['walkB', 8.6, -1.2], ['walkA', -1, -5.6], ['walkB', 1.4, -4.4], ['walkA', -8.6, 5.2]]) spawn(k, p);
    if (kind === 'waves') V.start(); else { M.start(kind === 'roof' ? 2 : 1); } board?.started(); mouse.down = false; wantDash = false; screen('play'); hud(true); canvas.focus();
  }
  function travel(p, up) { // To the roof, with the lift: dark for a moment, and nobody comes along.
    Object.assign(me, { x: p.x, z: p.z, vx: 0, vz: 0, dash: 0, safe: 1.5 }); zs = []; shots = []; lobs = []; pools = []; bits = []; puffs = []; rings = []; stuck = { wall: [], floor: [], w: 0, f: 0 }; W.zone(up); flow(me.x, me.z); W.cam.x = me.x; W.cam.z = me.z - 1; st.spawn = 1.5; const f = $('fade'); f.hidden = false; f.style.animation = 'none'; void f.offsetWidth; f.style.animation = ''; setTimeout(() => { f.hidden = true; }, 1300);
  }
  function retry() { // The mission goes on from the start of the job you were doing.
    if (!M.on) return begin(); const p = M.again(), keep = st; W.U.dim.value = W.U.white.value = 0; slow = 1; freeze = 0; if (W.onRoof !== M.up) W.zone(M.up); zs = []; shots = []; lobs = []; pools = []; Object.assign(me, { x: p.x, z: p.z, vx: 0, vz: 0, hp: me.max, stam: 100, dash: 0, hurt: 0, safe: 1.5, sticky: 0 }); st = keep; st.combo = 0; st.spawn = 1.2; st.slow = 0; flow(me.x, me.z); if (W.onRoof) milk(2); M.back(); W.cam.x = me.x; W.cam.z = me.z - 1; mouse.down = false; wantDash = false; S.start(); screen('play'); hud(true); canvas.focus();
  }
  function milk(n) { // Milk in random places, not too far away.
    for (let i = 0; i < 300 && n > 0; i++) { const a = rnd(0, TAU), l = rnd(4, 15), x = me.x + Math.cos(a) * l, z = me.z + Math.sin(a) * l; if (x < MAP.x0 || x > MAP.x1 || z < MAP.z0 || z > MAP.z1) continue; const c = cell(x, z); if (solid[c] || dist[c] * CELL > 20) continue; n--; items.push({ x, z, t: -1e5, stays: true }); }
  }
  function pause(p) { if (p && mode === 'play') { screen('pause'); mouse.down = false; S.loop('heli', 0); } else if (!p && mode === 'pause') { S.start(); screen('play'); last = performance.now(); } }
  function finish(why = 'The zombies got you.') {
    const waves = V.on; S.play(M.on ? 'fail' : 'over'); S.loop('heli', 0); W.U.dim.value = .55; if (me.hp <= 0) { me.hp = 0; W.splat(me.x, me.z, 1.3); } slow = .25; $('say').hidden = true; screen('over'); hud(true); $('oTitle').textContent = M.on ? 'Mission failed' : 'They got you'; $('oWhy').textContent = M.on ? why : ''; $('oWhy').hidden = $('fresh').hidden = !M.on; $('again').textContent = M.on ? 'Try again from here' : 'Play again';
    const big = (id, v, what) => { $(id).innerHTML = `<b>${v}</b>${what}`; }; big('o1', waves ? st.score.toLocaleString('en-US') : clock(st.t), waves ? 'points' : 'alive'); big('o2', waves ? V.n : st.kills, waves ? 'wave' : 'slimed'); big('o3', waves ? st.kills : st.best, waves ? 'slimed' : 'best in a row'); $('board').hidden = $('mine').hidden = true; if (waves) result();
  }
  // The points of a wave run: the best five on this device, and on jurtu.com also the leaderboard for everyone.
  const board = window.createBoard && /(^|\.)jurtu\.com$/.test(location.hostname) ? createBoard('zombies', '/') : null;
  function result() {
    if (!fair) { $('mine').hidden = false; $('mine').innerHTML = 'The sliders are not on normal, so this one does not count.'; return; }
    let l = []; try { l = JSON.parse(localStorage.getItem('zombie-detention:waves') || '[]'); } catch { /* No saved list: start a new one. */ } const now = { score: st.score, wave: V.n }; l = [...(Array.isArray(l) ? l : []), now].sort((a, b) => b.score - a.score).slice(0, 5); try { localStorage.setItem('zombie-detention:waves', JSON.stringify(l)); } catch { /* Not saved, still shown. */ }
    if (board) return board.ended(st.score); $('mine').hidden = false; $('mine').innerHTML = `<h3>Best on this device</h3><ol>${l.map((o) => `<li${o === now ? ' class="me"' : ''}><b>${Number(o.score).toLocaleString('en-US')}</b><span>wave ${Number(o.wave)}</span></li>`).join('')}</ol>`;
  }
  function passed(tries) {
    slow = .3; const two = M.which === 2; screen('passed'); hud(true); const goals = two ? [[st.t <= 300, 'Out in 5 minutes or less'], [tries === 0, 'No second tries'], [st.kills >= 200, '200 zombies slimed']] : [[st.t <= 300, 'Out in 5 minutes or less'], [tries === 0, 'No second tries'], [st.kills >= 100, '100 zombies slimed']], n = goals.filter((o) => o[0]).length; $('medal').textContent = ['Bronze', 'Bronze', 'Silver', 'Gold'][n]; $('medal').dataset.n = n; $('goals').innerHTML = goals.map(([ok, s]) => `<li class="${ok ? 'ok' : ''}">${s}</li>`).join('');
    $('pTime').textContent = clock(st.t); $('pKills').textContent = st.kills; $('pBest').textContent = st.best; $('pAgain').textContent = two ? 'Play again' : 'Next mission'; $('pAgain').onclick = () => begin('roof'); $('pOther').textContent = two ? 'Waves' : 'Play again'; $('pOther').onclick = () => begin(two ? 'waves' : 'mission');
  }
  M = createMission({ W, S, MAP, ROOMS, LIFT, GW, GH, CELL, solid, cell, roomAt, get me() { return me; }, spawn, fail: (why) => { if (mode === 'play') finish(why); }, passed, travel, aims: () => V?.aims(), heal: (n) => { me.hp = Math.min(me.max, me.hp + n); },
    board: () => { me.gone = true; document.body.classList.add('gone'); me.vx = me.vz = 0; S.play('gear', { vol: .8 }); }, // You are in the helicopter.
    wind: (p, dt, k) => { for (const z of zs) { const dx = z.x - p.x, dz = z.z - p.z, d = Math.hypot(dx, dz) || 1; if (d < 4.2) { z.kx += dx / d * 26 * k * dt; z.kz += dz / d * 26 * k * dt; } } for (let i = 0; i < 2; i++) { const a = rnd(0, TAU), v = rnd(4, 8) * k; puff(p.x + Math.cos(a) * 1.4, .12, p.z + Math.sin(a) * 1.4, Math.cos(a) * v, .2, Math.sin(a) * v, rnd(.2, .4), rnd(.5, 1), .16 * k, [.62, .58, .55], 3); } },
    ring: (p, c, r = 1.6) => rings.push({ x: p.x, z: p.z, t: 0, len: .6, r, c }) });
  V = createWaves({ S, M, spawn, get me() { return me; }, get zs() { return zs; }, get perk() { return st.perk; }, get cap() { return most(); }, get crowd() { return tune.crowd; }, wave: (n) => { st.score += n; st.slow = .7; }, cards: (v) => { mouse.down = false; wantDash = false; if (v) screen('cards'); else { S.start(); screen('play'); last = performance.now(); hud(true); canvas.focus(); } }, supply: () => milk(items.filter((i) => i.stays).length < 12 ? 2 : 0) });
  $('play').onclick = () => begin('mission'); $('play2').onclick = () => begin('roof'); $('waves').onclick = () => begin('waves'); $('again').onclick = retry; $('fresh').onclick = () => begin(); for (const id of ['menu1', 'menu2', 'menu3']) $(id).onclick = title; $('resume').onclick = () => pause(false); $('restart').onclick = () => begin();
  const snd = () => { $('sound').textContent = S.on ? 'Sound is on' : 'Sound is off'; $('sound').setAttribute('aria-pressed', S.on); }; $('sound').onclick = () => { S.set(!S.on); snd(); }; snd();
  $('sliders').innerHTML = TUNE.map(([k, n, , a, b, head]) => `${head ? `<h4>${head}</h4>` : ''}<label for="t-${k}">${n}<output id="o-${k}"></output><input id="t-${k}" type="range" min="${a}" max="${b}" step="${k === 'angle' ? 1 : .05}"></label>`).join('');
  const normal = () => ['speed', 'zspeed', 'crowd', 'life', 'damage', 'hurt'].every((k) => Math.abs(tune[k] - 1) < .01); // A run with other settings, even for a moment, does not count for the leaderboard.
  const label = (k) => { $('t-' + k).value = tune[k]; $('o-' + k).textContent = k === 'angle' ? Math.round(tune[k]) + '°' : Math.round(tune[k] * 100) + '%'; if (k === 'volume') S.volume(tune[k]); };
  const keep = () => { try { localStorage.setItem('zombie-detention:tune', JSON.stringify(tune)); } catch { /* Not saved, still works. */ } };
  for (const [k] of TUNE) { label(k); $('t-' + k).oninput = (e) => { tune[k] = +e.target.value; label(k); keep(); fair = fair && normal(); }; }
  $('normal').onclick = () => { for (const [k, , d] of TUNE) { tune[k] = d; label(k); } keep(); };
  for (const id of ['tune1', 'tune2', 'tune3', 'tune4']) $(id).onclick = () => { $('tune').hidden = false; $('sliders').querySelector('input').focus(); }; $('tuneClose').onclick = () => { $('tune').hidden = true; crowd(); };
  let crowdWas = tune.crowd;
  function crowd() { // Another number of zombies counts at once, also in the middle of a game: the ones furthest away leave first.
    const k = tune.crowd / crowdWas; crowdWas = tune.crowd; if (k === 1 || mode === 'title') return; V.crowd(k); if (k > 1) { st.spawn = 0; return; }
    const l = zs.filter((z) => !z.dead && !z.keep && z.kind !== 'boss').sort((a, b) => Math.hypot(b.x - me.x, b.z - me.z) - Math.hypot(a.x - me.x, a.z - me.z)); for (const z of l.slice(0, Math.floor(l.length * (1 - k)))) z.gone = true; zs = zs.filter((z) => !z.gone); show(0);
  }

  // ---------- as sharp as the screen, unless that is too slow
  const LEVELS = [{ r: 3, fine: 1, cap: 70 }, { r: 2, fine: 1, cap: 60 }, { r: 1.5, fine: 1, cap: 50 }, { r: 1, fine: 1, cap: 45 }, { r: 1, fine: 0, cap: 38 }, { r: .75, fine: 0, cap: 30 }], quality = { level: 0, cap: 60, auto: true };
  function level(n) { quality.level = clamp(n, 0, LEVELS.length - 1); const q = LEVELS[quality.level]; quality.cap = q.cap; W.U.fine.value = q.fine; W.size(Math.min(q.r, window.devicePixelRatio || 1)); $('gfx').textContent = !q.fine ? (q.r < 1 ? 'Fastest' : 'Fast') : q.r >= (window.devicePixelRatio || 1) ? 'Best' : 'Good'; }
  while (LEVELS[quality.level].r > (window.devicePixelRatio || 1) && LEVELS[quality.level + 1]?.fine) quality.level++;
  if (quality.level) quality.level = LEVELS.findIndex((q) => q.r <= (window.devicePixelRatio || 1)); quality.start = Math.max(0, quality.level);
  addEventListener('resize', () => level(quality.level)); $('gfx').onclick = () => { quality.auto = false; level(quality.level + 1 < LEVELS.length ? quality.level + 1 : quality.start); };
  let frames = 0, spent = 0, worst = 0;
  function watch(ms) { frames++; spent += ms; worst = Math.max(worst, ms); if (spent < 1000) return; const avg = spent / frames; $('fps').textContent = Math.round(1000 / avg) + ' pictures a second, ' + W.renderer.domElement.width + ' x ' + W.renderer.domElement.height; if (quality.auto && avg > 21.5 && mode !== 'pause' && mode !== 'cards' && quality.level < LEVELS.length - 1 && !document.hidden) { if (++quality.bad >= 2) { quality.bad = 0; level(quality.level + 1); } } else quality.bad = 0; frames = spent = worst = 0; }
  quality.bad = 0;

  let last = performance.now();
  function tick(dt) { // Also called by the tests, with a fixed step.
    if (mode === 'title') { st.t += dt; for (const z of zs) { z.phase += .55 * dt; z.x -= Math.sin(z.dir) * .75 * dt; z.z -= Math.cos(z.dir) * .75 * dt; collide(z, .35); if (Math.random() < dt * .4) z.turnTo = rnd(0, TAU); if (z.turnTo) z.dir += turn(z.dir, z.turnTo) * dt; } things(dt); }
    else if (mode === 'play' || mode === 'over' || mode === 'passed') { if (freeze > 0) { freeze -= dt; } else { let left = dt * slow * (st.slow > 0 ? .35 : 1); st.slow = Math.max(0, (st.slow || 0) - dt); while (left > 0) { const s = Math.min(left, 1 / 60); if (mode === 'play') step(s); else { zombies(s); things(s); } left -= s; } } }
    const still = mode === 'pause' || mode === 'cards'; if (!still) W.U.white.value *= Math.exp(-dt * 1.1); if (calm.matches) W.cam.shake = 0; thumbs(); show(still ? 0 : dt); hud(); W.draw(still ? 0 : dt);
  }
  function loop(now) { const ms = now - last; last = now; if (ms > 0 && ms < 400) watch(ms); tick(Math.min(.05, ms / 1000)); if (!window.ZOMBIE_STOP) requestAnimationFrame(loop); }
  W.progress((p) => { $('bar').style.transform = `scaleX(${p})`; });
  try { await W.ready(); await S.ready; } catch (e) { $('load').textContent = e.message + '. Check your internet and open the page again.'; return; }
  function title() { M.stop(); V.stop(); reset(); flow(me.x, me.z); W.cam.x = 0; W.cam.z = -1.4; for (const [k, x, z] of [['cook', 3.2, -4.6], ['walkA', -2, -2], ['walkB', -4.6, .4], ['coach', 1.6, -.6], ['walkA', 7, .4], ['walkB', -8, -4.6]]) spawn(k, [x, z]).dir = rnd(2.4, 3.9); screen('title'); }
  level(quality.start); title(); document.body.classList.add('ready');
  window.zombie = { tick, W, level, get s() { return { me, zs, st, shots, lobs, pools, items, stuck, mode, quality, fair }; }, M, V, spawn, travel, hurt: () => hurtMe(999, me.x, me.z + 1), begin, retry, hit, tune, key, mouse, S, flow, solid, cell, far, roomAt, reach, GW, GH, CELL, MAP, DARK, CLIMB, ROOF, LIFT };
  requestAnimationFrame((t) => { last = t; loop(t); });
})();
