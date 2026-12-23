/* Zombie Gridlock: you, the zombies, the guns and the controls. Metres and seconds.
   rules.js runs a day (gears, clock, levels, giant, roof, helicopter), cards.js holds the upgrade cards, world.js draws and
   sound.js makes the noise. */
(async () => {
  const $ = (id) => document.getElementById(id), canvas = $('game'), BASE = window.GRIDLOCK_BASE || '';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2, any = (l) => l[Math.floor(Math.random() * l.length)];
  const turn = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  let W; try { W = createWorld(canvas, BASE); } catch (e) { $('load').textContent = 'This browser could not start 3D graphics (WebGL 2).'; return; }
  const S = createSound(), PLAN = W.PLAN, ROOF = W.ROOF;

  // ---------- the settings
  let rise = 0; // How far the camera has gone up between walls, in degrees.
  const TUNE = [['zoom', 'Camera distance', 1, .75, 1.35], ['angle', 'Camera angle', 57, 45, 76], ['volume', 'Sound volume', 1, 0, 1.2], ['music', 'Music', .6, 0, 1]], tune = {}; let saved = {};
  try { saved = JSON.parse(localStorage.getItem('gridlock:tune3') || '{}'); } catch { /* Private mode: the sliders just start in the middle. */ }
  for (const [k, , d, a, b] of TUNE) tune[k] = Number.isFinite(saved[k]) ? clamp(saved[k], a, b) : d;

  // ---------- where you can walk: the streets, and the roof of the tower
  const box = (x, z, w, d, r = 0, h = 9) => ({ x, z, w, d, s: Math.sin(-r), c: Math.cos(-r), h });
  function solids(rows, ox = 0, oz = 0) { const l = []; for (const r of rows) { const [k, x, z, a, y, s] = r, name = PLAN.kinds[k]; if (y > 1.2 || r[13] >= 0) continue; const c = Math.cos(a), n = Math.sin(a); for (const [bx, bz, w, d, h] of W.part(name).box) l.push(box(ox + x + (bx * c + bz * n) * s, oz + z + (bz * c - bx * n) * s, w * s, d * s, a, h * s)); } return l; }
  function makeZone(OB, x0, z0, x1, z1, CELL, from) {
    const TALL = OB.filter((o) => o.h > 1.42), SQ = 2, SW = Math.ceil((x1 - x0) / SQ), SH = Math.ceil((z1 - z0) / SQ), squares = Array.from({ length: SW * SH }, () => []);
    for (const o of OB) { const ex = Math.abs(o.w * o.c) + Math.abs(o.d * o.s) + .7, ez = Math.abs(o.w * o.s) + Math.abs(o.d * o.c) + .7; for (let j = Math.max(0, Math.floor((o.z - ez - z0) / SQ)); j <= Math.min(SH - 1, Math.floor((o.z + ez - z0) / SQ)); j++) for (let i = Math.max(0, Math.floor((o.x - ex - x0) / SQ)); i <= Math.min(SW - 1, Math.floor((o.x + ex - x0) / SQ)); i++) squares[j * SW + i].push(o); }
    function collide(p, r) { // Push a circle out of everything solid.
      p.x = clamp(p.x, x0 + r, x1 - r); p.z = clamp(p.z, z0 + r, z1 - r);
      for (const o of squares[clamp(Math.floor((p.z - z0) / SQ), 0, SH - 1) * SW + clamp(Math.floor((p.x - x0) / SQ), 0, SW - 1)]) {
        const dx = p.x - o.x, dz = p.z - o.z, lx = dx * o.c + dz * o.s, lz = -dx * o.s + dz * o.c, qx = clamp(lx, -o.w, o.w), qz = clamp(lz, -o.d, o.d); let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez); if (d >= r) continue;
        if (d < 1e-5) { const a = o.w - Math.abs(lx), b = o.d - Math.abs(lz); if (a < b) { ex = Math.sign(lx) || 1; ez = 0; d = -a; } else { ex = 0; ez = Math.sign(lz) || 1; d = -b; } } else { ex /= d; ez /= d; }
        const k = r - d; p.x += (ex * o.c - ez * o.s) * k; p.z += (ex * o.s + ez * o.c) * k; } }
    function reach(x, z, fx, fz, far) { // How far a shot flies from here before something high stops it.
      for (const o of TALL) { const dx = x - o.x, dz = z - o.z; if (dx * dx + dz * dz > (far + o.w + o.d) ** 2) continue; const lx = dx * o.c + dz * o.s, lz = -dx * o.s + dz * o.c, vx = fx * o.c + fz * o.s, vz = -fx * o.s + fz * o.c; let a = 0, b = far;
        for (const [p, v, h] of [[lx, vx, o.w], [lz, vz, o.d]]) { if (Math.abs(v) < 1e-9) { if (Math.abs(p) > h) { b = -1; break; } continue; } const t0 = (-h - p) / v, t1 = (h - p) / v; a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1)); } if (a < b && a > 0) far = a; } return far; }
    const GW = Math.ceil((x1 - x0) / CELL), GH = Math.ceil((z1 - z0) / CELL), solid = new Uint8Array(GW * GH), dist = new Float32Array(GW * GH), queue = new Int32Array(GW * GH * 4), mid = (i, j) => ({ x: x0 + (i + .5) * CELL, z: z0 + (j + .5) * CELL });
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const p = mid(i, j), q = { ...p }; collide(q, .32); if (Math.hypot(q.x - p.x, q.z - p.z) > .07) solid[j * GW + i] = 1; }
    const cell = (x, z) => clamp(Math.floor((z - z0) / CELL), 0, GH - 1) * GW + clamp(Math.floor((x - x0) / CELL), 0, GW - 1);
    function flow(x, z, far = 1e8) { // How far every spot is from you, walking around everything.
      dist.fill(1e9); let a = 0, b = 0; const s = cell(x, z); dist[s] = 0; queue[b++] = s;
      if (solid[s]) { const i = s % GW, j = (s - i) / GW, l = []; for (let v = -7; v <= 7; v++) for (let u = -7; u <= 7; u++) { const ni = i + u, nj = j + v; if (ni < 0 || nj < 0 || ni >= GW || nj >= GH || solid[nj * GW + ni]) continue; const p = mid(ni, nj), d = Math.hypot(p.x - x, p.z - z) || .01; l.push([d + (reach(x, z, (p.x - x) / d, (p.z - z) / d, d) < d - .02 ? 9 : 0), nj * GW + ni]); } l.sort((p, q) => p[0] - q[0]); for (const [d, c] of l.slice(0, 3)) if (d < l[0][0] + .5) { dist[c] = d / CELL; queue[b++] = c; } }
      while (a < b) { const c = queue[a++], i = c % GW, j = (c - i) / GW, d = dist[c]; if (d * CELL > far) continue;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= GW || nj >= GH) continue; const n = nj * GW + ni; if (solid[n]) continue; if (di && dj && (solid[j * GW + ni] || solid[nj * GW + i])) continue; const nd = d + (di && dj ? 1.414 : 1); if (nd < dist[n] - .01 && b < queue.length) { dist[n] = nd; queue[b++] = n; } } } }
    flow(...from); let free = 0; for (let c = 0; c < solid.length; c++) { if (dist[c] > 1e8) solid[c] ||= 2; else free++; } // Pockets cut off from the rest count as wall (2), also for you: no zombie could follow.
    for (let c = 0; c < solid.length; c++) if (solid[c] === 1 && ![-GW - 1, -GW, -GW + 1, -1, 1, GW - 1, GW, GW + 1].some((k) => solid[c + k] === 0)) solid[c] = 2; // So do cracks you could get stuck in.
    const far = (x, z) => { const c = cell(x, z); if (!solid[c]) return dist[c] * CELL; let d = 1e9; for (const k of [-GW - 1, -GW, -GW + 1, -1, 1, GW - 1, GW, GW + 1]) d = Math.min(d, dist[c + k] ?? 1e9); return (d + 1) * CELL; };
    const clear = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / .35); for (let i = 1; i < n; i++) if (solid[cell(ax + (bx - ax) * i / n, az + (bz - az) * i / n)]) return false; return true; };
    const downhill = (z) => { const c = cell(z.x, z.z), i = c % GW, j = (c - i) / GW; let best = dist[c] + (solid[c] ? 99 : 0), bx = 0, bz = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= GW || nj >= GH) continue; const n = nj * GW + ni; if (di && dj && (solid[j * GW + ni] || solid[nj * GW + i])) continue; if (dist[n] < best) { best = dist[n]; const p = mid(ni, nj); bx = p.x - z.x; bz = p.z - z.z; } } const l = Math.hypot(bx, bz) || 1; return [bx / l, bz / l]; };
    const open = (x, z) => !solid[cell(x, z)], freeNear = (x, z) => { if (open(x, z)) return { x, z }; for (let r = .5; r < 6; r += .5) for (let a = 0; a < TAU; a += .5) { const p = { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r }; if (open(p.x, p.z)) return p; } return { x, z }; };
    const pocket = (x, z) => solid[cell(x, z)] === 2; return { OB, pocket, collide, reach, flow, far, clear, downhill, open, freeNear, cell, dist, solid, GW, GH, CELL, x0, z0, x1, z1, free };
  }
  const START = { x: 50, z: -25.2 }, // Outside the garage at the fire station, see film.js.
     street = [...PLAN.buildings.map(([a, b, c, d]) => box((a + c) / 2, (b + d) / 2, (c - a) / 2, (d - b) / 2)), ...PLAN.walls.map(([x, z, w, d, r, h]) => box(x, z, w, d, r, h)), ...solids(PLAN.things), box(PLAN.lift.x, PLAN.lift.z - .45, 1.35, .75)];
  const edge = [[0, -ROOF.Y + .15, ROOF.X, .2], [0, ROOF.Y - .15, ROOF.X, .2], [-ROOF.X + .15, 0, .2, ROOF.Y], [ROOF.X - .15, 0, .2, ROOF.Y]].map(([x, z, w, d]) => box(ROOF.x + x, ROOF.z + z, w, d, 0, .85));
  const CITY = makeZone(street, ...PLAN.walk, .5, [START.x, START.z]), TOP = makeZone([...edge, ...solids(ROOF.things, ROOF.x, ROOF.z)], ROOF.x - ROOF.X, ROOF.z - ROOF.Y, ROOF.x + ROOF.X, ROOF.z + ROOF.Y, .5, [ROOF.x, ROOF.z]); let Z = CITY;

  // ---------- who is who
  const KIND = {
    z1: { hp: 50, v: [1.35, 2.1], r: .33, size: [.98, 1.08], stride: 1.42, bite: 9, xp: 10, score: 10, voice: 'moanA' },
    z2: { hp: 45, v: [1.35, 2.2], r: .32, size: [.96, 1.03], stride: 1.35, bite: 9, xp: 10, score: 10, voice: 'moanB' },
    z3: { hp: 38, v: [3.3, 4.0], r: .32, size: [.96, 1.02], stride: 2.5, bite: 8, xp: 14, score: 20, run: 1, voice: 'coach' },
    z4: { hp: 210, v: [1.15, 1.45], r: .45, size: [1.16, 1.24], stride: 1.5, bite: 19, xp: 30, score: 40, big: 1, voice: 'cook' },
    giant: { hp: 2600, v: [1.75, 1.75], r: .78, size: [1.62, 1.62], stride: 1.75, bite: 28, xp: 250, score: 1000, big: 2, voice: 'cook' },
  };
  const LOOK = { z1: ['z1', 'z1', 'z5', 'z6'], z2: ['z2', 'z2', 'z7'], z3: ['z3', 'z3', 'z8'], z4: ['z4'], giant: ['giant'] }; // One kind of zombie, several people.
  const TOPS = [[.48, .56, .78], [.98, .94, .84], [.86, .26, .22], [.34, .52, .42], [.86, .68, .34], [.50, .52, .58], [.58, .34, .50], [.92, .52, .30], [.36, .40, .52], [.84, .84, .82], [.62, .56, .44], [.30, .46, .66]].map((c) => { const m = (c[0] + c[1] + c[2]) / 3; return c.map((v, i) => { v = v * .5 + m * .42 * [1.12, .98, .84][i]; return v * v * .95 + v * .10; }); }), LEGS = [[.36, .42, .60], [.46, .44, .42], [.66, .58, .46], [.34, .35, .40], [.44, .56, .80], [.52, .46, .40]].map((c) => c.map((v) => v * .85));
  const GUNPIC = ['g_pistol', 'g_smg', 'g_rifle', 'g_shotgun', 'g_auto', 'g_hmg', 'g_rocket']; // The order in guns.webp.
  const GUN = { // gap = seconds between shots, wide = how much they spread, long = where the barrel ends
    pistol: { name: 'Pistol', gap: .27, dmg: 26, far: 17, wide: .022, long: .30, push: 1.8, snd: 'pistol', one: 1, model: 'g_pistol' },
    revolver: { name: 'Revolver', gap: .52, dmg: 82, far: 18, wide: .012, long: .32, push: 5, snd: 'revolver', one: 1, model: 'g_pistol', through: 1, big: 1.25 },
    smg: { name: 'Machine pistol', gap: .088, dmg: 16, far: 15, wide: .075, long: .42, push: .9, snd: 'smg', one: 1, model: 'g_smg' },
    rifle: { name: 'Assault rifle', gap: .115, dmg: 26, far: 21, wide: .034, long: .84, push: 1.4, snd: 'rifle', model: 'g_rifle' },
    shotgun: { name: 'Shotgun', gap: .78, dmg: 19, n: 9, far: 9, wide: .26, long: .82, push: 6, snd: 'shotgun', model: 'g_shotgun' },
    hunting: { name: 'Hunting rifle', gap: .86, dmg: 170, far: 26, wide: .004, long: .84, push: 7, snd: 'hunting', model: 'g_rifle', through: 5 },
    rocket: { name: 'Rocket launcher', gap: 1.45, dmg: 230, far: 22, wide: .01, long: .75, push: 9, snd: 'rocket', model: 'g_rocket', blast: 3.5 },
    auto: { name: 'Auto shotgun', gap: .24, dmg: 17, n: 8, far: 9, wide: .28, long: .74, push: 4, snd: 'shotgun', model: 'g_auto' },
    hmg: { name: 'Heavy machine gun', gap: .068, dmg: 34, far: 22, wide: .05, long: .95, push: 2, snd: 'rifle', model: 'g_hmg', through: 1, slow: .72 },
  };
  let me, zs = [], bodies = [], shots = [], rockets = [], bits = [], puffs = [], rings = [], booms = [], items = [], orbs = [], barrels = [], late = [], st, mode = 'title', slow = 1, freeze = 0, flowT = 0, D = null;
  const fresh = () => ({ t: 0, kills: 0, streak: 0, streakT: 0, best: 0, score: 0, slow: 0, shots: 0, guns: {}, perk: { rate: 1, dmg: 1, crit: 0, still: 0, through: 0, push: 1, regen: 0, pad: 0, rush: 0, auto: 0, again: 0, speed: 1, lungs: 1, xp: 1, boom: 0, fuse: 1, vampire: 0, armor: 1, reach: 1, pant: 0, kits: 1 } });
  function reset() {
    me = { x: START.x, z: START.z, vx: 0, vz: 0, dir: 2.6, hp: 100, max: 100, stam: 100, stamMax: 100, tired: 0, sprint: false, phase: 0, legs: 0, move: 0, gun: 'pistol', back: 'pistol', gunT: 0, hot: 0, cool: 0, kick: 0, hurt: 0, safe: 0, kits: 0, healing: 0, dead: 0, y: 0 };
    zs = []; bodies = []; shots = []; rockets = []; bits = []; puffs = []; rings = []; booms = []; items = []; orbs = []; late = []; st = fresh(); slow = 1; freeze = 0; Z = CITY; W.zone(false); W.F.dim.value = W.F.white.value = W.F.red.value = W.F.fade.value = 0; barrels = PLAN.barrels.map(([x, z]) => ({ x, z, hp: 30, r: rnd(0, TAU) })); flow();
  }
  const flow = () => Z.flow(me.x, me.z, 60);

  // ---------- where zombies come from: always where you can't see them, or over the edge of the roof
  function source() {
    if (Z === TOP) { const s = any([0, 1, 2, 3]), u = rnd(-.86, .86), [ex, ez] = [[0, -1], [0, 1], [-1, 0], [1, 0]][s], x = ROOF.x + (ex ? ex * ROOF.X : u * ROOF.X), z = ROOF.z + (ez ? ez * ROOF.Y : u * ROOF.Y); if (!Z.open(x - ex * 1.1, z - ez * 1.1) || Math.hypot(x - me.x, z - me.z) < 3.2) return null; return { x, z, ex, ez, climb: 1 }; }
    for (let i = 0; i < 70; i++) { const a = rnd(0, TAU), l = rnd(13, 34), x = me.x + Math.cos(a) * l, z = me.z + Math.sin(a) * l; if (x < Z.x0 + .5 || x > Z.x1 - .5 || z < Z.z0 + .5 || z > Z.z1 - .5 || !Z.open(x, z) || W.sees(x, z, 1.08)) continue; const f = Z.far(x, z); if (f > 11 && f < 48) return { x, z }; }
    return null;
  }
  function spawn(kind, at, o = {}) {
    const k = KIND[kind], d = at || source(); if (!d) return null; const z = { kind, look: any(LOOK[kind]), k, x: d.x, z: d.z, dir: Math.atan2(-(me.x - d.x), -(me.z - d.z)), hp: k.hp * (o.hp || 1), v: rnd(...k.v) * (o.v || 1), bite: k.bite * (o.bite || 1), climb: d.climb ? 1.4 : 0, edge: d.climb ? d : null, y: 0, size: rnd(...k.size), phase: rnd(0, 1), hurt: 0, kx: 0, kz: 0, act: 0, actLen: 1, did: false, cool: rnd(2, 4), mad: 0, see: false, seeT: rnd(0, .3), wob: rnd(0, TAU), talk: rnd(0, 1.5), foot: 0, away: 0, t1: any(TOPS), t2: any(LEGS), ...o.more }; z.full = z.hp; if (z.climb) climb(z, 0); zs.push(z); return z;
  }
  function climb(z, dt) { z.climb -= dt; const t = 1 - Math.max(0, z.climb) / 1.4, e = z.edge; z.y = t < .5 ? -1.9 + 2.75 * (t / .5) : t < .7 ? .85 : .85 * (1 - (t - .7) / .3); const o = .75 - 1.65 * clamp((t - .42) / .5, 0, 1); z.x = e.x + e.ex * o; z.z = e.z + e.ez * o; if (z.climb <= 0) { z.climb = 0; z.y = 0; } }

  // ---------- controls
  const key = {}, mouse = { x: innerWidth / 2, y: innerHeight / 3, down: false }, L = { id: null }, R = { id: null }; let touch = matchMedia('(pointer: coarse)').matches; document.body.classList.toggle('touch', touch);
  addEventListener('keydown', (e) => {
    if (e.target.matches?.('input')) return; const k = e.code; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(k) && mode === 'play') e.preventDefault(); if (e.repeat) return; if (mode === 'film') { e.preventDefault(); D.skip(); return; } key[k] = true;
    if (mode === 'cards') { D.cardKey(k, e); return; } if (k === 'Escape' || k === 'KeyP') { pause(mode === 'play'); return; } if (mode !== 'play') { if (k === 'Enter' && !e.target.matches?.('button')) D.enter(mode); return; }
    if (k === 'ShiftLeft' || k === 'ShiftRight' || k === 'Space') sprint(); if (k === 'KeyE' || k === 'KeyQ' || k === 'KeyH') medkit();
  });
  addEventListener('keyup', (e) => { key[e.code] = false; });
  const letGo = () => { for (const k in key) key[k] = false; mouse.down = false; L.id = R.id = null; };
  addEventListener('blur', () => { letGo(); if (mode === 'play') pause(true); }); document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') pause(true); }); addEventListener('contextmenu', (e) => e.preventDefault());
  const isTouch = (v) => { if (v !== touch) { touch = v; document.body.classList.toggle('touch', v); } };
  canvas.addEventListener('pointerdown', (e) => { if (mode === 'film') { D.skip(); return; } if (e.pointerType === 'mouse') { isTouch(false); mouse.x = e.clientX; mouse.y = e.clientY; if (e.button === 0) mouse.down = true; if (e.button === 2) sprint(); return; } isTouch(true); e.preventDefault(); const s = e.clientX < innerWidth / 2 ? L : R; if (s.id !== null) return; s.id = e.pointerId; s.x0 = s.x = e.clientX; s.y0 = s.y = e.clientY; canvas.setPointerCapture?.(e.pointerId); });
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; return; } for (const s of [L, R]) if (s.id === e.pointerId) { s.x = e.clientX; s.y = e.clientY; const d = Math.hypot(s.x - s.x0, s.y - s.y0); if (d > 62) { const k = 1 - 62 / d; s.x0 += (s.x - s.x0) * k; s.y0 += (s.y - s.y0) * k; } } });
  const lift = (e) => { if (e.pointerType === 'mouse') { if (e.button === 0) mouse.down = false; return; } for (const s of [L, R]) if (s.id === e.pointerId) s.id = null; }; addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
  for (const [id, f] of [['bRun', sprint], ['bKit', medkit], ['pause', () => pause(mode === 'play')]]) $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); f(); });
  $('kit').addEventListener('click', medkit);
  function thumbs() { for (const [s, id] of [[L, 'sl'], [R, 'sr']]) { const e = $(id), on = s.id !== null && mode === 'play'; e.hidden = !on; if (on) { e.style.transform = `translate(${s.x0}px, ${s.y0}px)`; e.firstElementChild.style.transform = `translate(${s.x - s.x0}px, ${s.y - s.y0}px)`; } } }
  const stick = (s) => { if (s.id === null) return [0, 0, 0]; const x = (s.x - s.x0) / 62, y = (s.y - s.y0) / 62, m = Math.hypot(x, y); return m < .16 ? [0, 0, 0] : [x / m, y / m, Math.min(1, (m - .16) / .7)]; };
  function sprint() { if (mode !== 'play' || me.dead) return; if (me.sprint) me.sprint = false; else if (me.stam > 12) { me.sprint = true; S.play('dash', { vol: .5 }); } }
  function medkit() { if (mode !== 'play' || me.dead || me.kits < 1 || me.healing > 0) return; if (st.perk.vampire) return D.say('Medkits do nothing for a vampire.'); if (me.hp >= me.max) return; me.kits--; me.healing = 60; S.play('kit', { vol: .9 }); ring(me.x, me.z, 1.5, [.2, 1, .45], .5); hud(true); }

  // ---------- hits, mess, bangs
  const drop = (x, y, z, vx, vy, vz, s, c = 0) => { if (bits.length < 380) bits.push({ x, y, z, vx, vy, vz, s, c, t: 0 }); };
  const puff = (x, y, z, vx, vy, vz, s, life, a, c, grow = 1) => { if (puffs.length < 220) puffs.push({ x, y, z, vx, vy, vz, s, life, a, c, grow, t: 0, i: Math.random() }); };
  const ring = (x, z, r, c, len = .5) => rings.push({ x, z, t: 0, len, r, c });
  function goo(x, y, z, dx, dz, n, force) { for (let i = 0; i < n; i++) { const a = rnd(0, TAU), f = rnd(.2, 1) * force; drop(x, y, z, dx * f + Math.cos(a) * f * .5, rnd(.4, 3.2), dz * f + Math.sin(a) * f * .5, rnd(.018, .055)); } }
  function hit(z, dmg, dx, dz, push, o = {}) {
    if (z.gone || z.hp <= 0 || (z.climb > 0 && z.y < -.6)) return; const P = st.perk, big = z.k.big || 0, m = [1, .32, .03][big] * P.push; if (!o.blast) { const c = P.crit + (me.move < .15 ? P.still : 0); if (Math.random() < c) { dmg *= 2.5; W.put && puffs.length < 200 && rings.length < 14; o.crit = 1; } }
    z.hp -= dmg * P.dmg; z.hurt = 1; z.away = 0; z.kx += dx * push * m; z.kz += dz * push * m; goo(z.x - dx * .1, (o.y || 1.25) * z.size, z.z - dz * .1, dx, dz, o.crit ? 9 : 4, o.crit ? 4 : 2.4); if (Math.random() < .55) W.splat(z.x + dx * .3, z.z + dz * .3, rnd(1.2, 2.2), 0, dx, dz); if (o.crit) drop(z.x, 1.5 * z.size, z.z, 0, 0, 0, .001); S.play('hit', { x: z.x, z: z.z, vol: o.crit ? .75 : .42, gap: .035, most: 5 }); if (o.crit) booms.push({ x: z.x, y: 1.4 * z.size, z: z.z, t: 0, len: .12, r: 0, spark: 1 });
    if (z.hp <= 0) kill(z, dx, dz, o);
  }
  function kill(z, dx, dz, o = {}) {
    const big = z.k.big || 0, P = st.perk; z.gone = true; st.kills++; st.streak++; st.streakT = 10; st.best = Math.max(st.best, st.streak); st.score += Math.round(z.k.score * Math.min(3, 1 + st.streak / 60)); if (P.vampire) me.hp = Math.min(me.max, me.hp + 1.5 * P.vampire);
    const back = Math.cos(z.dir) * -dz + Math.sin(z.dir) * -dx < 0; bodies.push({ look: z.look, x: z.x, z: z.z, dir: z.dir, size: z.size, t: 0, back, t1: z.t1, t2: z.t2, kx: z.kx * .5 + dx * 1.2, kz: z.kz * .5 + dz * 1.2, burn: o.blast ? .8 : 0, y: z.y }); while (bodies.length > quality.bodies) bodies.shift();
    S.play('splat', { x: z.x, z: z.z, vol: .6, most: 5 }); S.play(big ? 'cookdie' : 'die', { x: z.x, z: z.z, vol: big > 1 ? 1.4 : .7, rate: big > 1 ? .68 : z.kind === 'z2' ? 1.22 : 1, most: 4 }); goo(z.x, 1.1 * z.size, z.z, dx, dz, [12, 26, 90][big], big > 1 ? 6 : 3.4); W.splat(z.x + dx * .4, z.z + dz * .4, rnd(2.4, 3.4) * [1, 1.4, 2.4][big]); W.splat(z.x + dx * .5, z.z + dz * .5, rnd(3, 4.4) * [1, 1.3, 1.8][big], 0, dx, dz);
    for (let i = 0; i < [1, 3, 14][big]; i++) orbs.push({ x: z.x + rnd(-.3, .3) * (1 + big), z: z.z + rnd(-.3, .3) * (1 + big), y: 1, vx: rnd(-1.5, 1.5), vz: rnd(-1.5, 1.5), t: 0, xp: z.k.xp / [1, 3, 14][big] });
    freeze = Math.max(freeze, [0, .04, .16][big]); W.cam.shake = Math.max(W.cam.shake, [.03, .12, .4][big]); if (big > 1) st.slow = 1.2;
    if (Math.random() < P.boom && !o.chain) late.push({ x: z.x, z: z.z, t: .1, chain: 1 }); D.killed(z);
    if (!P.vampire && items.length < 9 && Math.random() < (big ? .55 : .035)) items.push({ kind: 'health', x: z.x, z: z.z, t: 0 });
  }
  function blast(x, z, r, dmg, o = {}) { // Barrels, rockets and zombies that go off.
    booms.push({ x, y: .6, z, t: 0, len: .75, r }); ring(x, z, r * 1.15, [1, .55, .18], .4); W.splat(x, z, r * 1.25, 1); S.play('boom', { x, z, vol: 1.5, rate: o.chain ? 1.3 : 1, most: 4 }); W.cam.shake = Math.max(W.cam.shake, .42 * clamp(1.4 - Math.hypot(me.x - x, me.z - z) / 16, .1, 1)); freeze = Math.max(freeze, .03);
    for (let i = 0; i < 16; i++) { const a = rnd(0, TAU), v = rnd(2, 8); drop(x, rnd(.3, 1), z, Math.cos(a) * v, rnd(2, 7), Math.sin(a) * v, rnd(.02, .05), 1); } for (let i = 0; i < 12; i++) { const a = rnd(0, TAU), v = rnd(.6, 3.4); puff(x, rnd(.4, 1.4), z, Math.cos(a) * v, rnd(.8, 2.6), Math.sin(a) * v, rnd(.5, 1) * r / 3.4, rnd(.9, 2), .55, [.13, .12, .12], 1.6); }
    for (const q of [...zs]) { const dx = q.x - x, dz = q.z - z, d = Math.hypot(dx, dz); if (d < r + q.k.r) hit(q, dmg * (q.k.big > 1 ? 1.4 : 1) * clamp(1.35 - d / r, .35, 1), dx / (d || 1), dz / (d || 1), 11, { blast: 1, chain: o.chain }); }
    for (const b of barrels) if (!b.gone && Math.hypot(b.x - x, b.z - z) < r * .9) { b.gone = true; late.push({ x: b.x, z: b.z, t: rnd(.10, .24), barrel: 1 }); }
    const d = Math.hypot(me.x - x, me.z - z); if (!o.chain && d < r * .82) hurtMe((o.mine ? 26 : 38) * clamp(1.3 - d / r, .3, 1), x, z, 6);
  }
  function hurtMe(d, x, z, push = 3) {
    if (me.safe > 0 || mode !== 'play' || me.gone || me.dead) return; const P = st.perk; d *= P.armor; me.hurt = 1; me.safe = .34; st.streak = 0; W.cam.shake = Math.max(W.cam.shake, .14); S.play('hurt', { vol: .9, gap: .2 }); const a = Math.hypot(me.x - x, me.z - z) || 1; me.vx += (me.x - x) / a * push; me.vz += (me.z - z) / a * push; if (navigator.vibrate && touch) navigator.vibrate(30);
    if (P.pad && me.stam > 0) { const s = Math.min(me.stam, d * .8); me.stam -= s; d -= s / .8; } if (P.rush) me.stam = Math.min(me.stamMax, me.stam + 30 * P.rush); me.hp -= d; for (let i = 0; i < 5; i++) drop(me.x, 1.2, me.z, rnd(-2, 2), rnd(.5, 2.4), rnd(-2, 2), .03, 2);
    if (me.hp <= 0) { if (P.auto && me.kits > 0 && !P.vampire) { me.kits--; me.hp = 60; me.safe = 1.2; S.play('kit'); ring(me.x, me.z, 2.4, [.2, 1, .45]); D.say('The medkit saved you.'); } else if (P.again > 0) { P.again--; me.hp = me.max * .5; me.safe = 2; ring(me.x, me.z, 5, [1, .8, .2], .8); S.play('level'); for (const q of zs) { const e = Math.hypot(q.x - me.x, q.z - me.z); if (e < 6) { q.kx += (q.x - me.x) / e * 14; q.kz += (q.z - me.z) / e * 14; } } D.say('One more chance. Get up!'); } else { me.hp = 0; me.dead = .001; me.sprint = false; D.died('The zombies got you.'); } }
  }
  const HERO = W.people.hero, SIZE = 1.06, HAND = HERO.hand;
  function muzzle() { // The gun sits in the right hand and points where you look.
    const g = GUN[me.gun], a = HAND[g.one ? 'run' : 'runB'], b = HAND[g.one ? 'stand' : 'standB'], k = me.move, hx = (b[0] + (a[0] - b[0]) * k) * SIZE, lz = -(b[1] + (a[1] - b[1]) * k) * SIZE + me.kick * .05, hy = (b[2] + (a[2] - b[2]) * k) * SIZE, s = Math.sin(me.dir), c = Math.cos(me.dir); return { x: me.x + hx * c + lz * s, y: hy + .02, z: me.z - hx * s + lz * c, fx: -s, fz: -c, hx };
  }
  function shoot() {
    const g = GUN[me.gun], P = st.perk, m = muzzle(), len = g.long; me.cool = g.gap / (P.rate * (me.hot > 0 ? 2 : 1)); me.kick = g.n || g.blast || g.dmg > 60 ? 2.4 : 1.1; st.shots++; st.guns[me.gun] = (st.guns[me.gun] || 0) + 1; me.flash = .05; const wall = Z.reach(me.x, me.z, m.fx, m.fz, 1.2), tx = m.x + m.fx * len, tz = m.z + m.fz * len;
    for (let i = 0; i < (g.n || 1); i++) { const w = g.wide * (me.sprint ? 1.6 : 1), a = g.n ? (i / (g.n - 1) - .5) * w * 2 + rnd(-.04, .04) : (Math.random() + Math.random() - 1) * w, fx = m.fx * Math.cos(a) - m.fz * Math.sin(a), fz = m.fz * Math.cos(a) + m.fx * Math.sin(a), far = g.far * (g.n ? rnd(.8, 1.1) : 1);
      if (g.blast) rockets.push({ x: m.x, z: m.z, y: m.y, fx, fz, left: Z.reach(m.x, m.z, fx, fz, far), v: 15, g }); else { const l = Z.reach(m.x, m.z, fx, fz, far + len); shots.push({ x: m.x, z: m.z, y: m.y, fx, fz, v: 58, left: l, wall: l < far + len - .01, g, more: (g.through || 0) + P.through, seen: null, run: 0, skip: len }); } }
    if (wall < .6 && g.blast) rockets[rockets.length - 1].left = .3;
    const a = me.dir + 1.7; if (!g.blast) drop(m.x, m.y, m.z, -Math.sin(a) * rnd(1.5, 2.6), rnd(1.5, 2.6), -Math.cos(a) * rnd(1.5, 2.6), .018, 3); if (g.n || g.blast) { me.vx -= m.fx * 1.6; me.vz -= m.fz * 1.6; } S.play(g.snd, { vol: me.gun === 'hmg' ? .8 : .7, vary: .07, most: 6 }); W.cam.shake = Math.max(W.cam.shake, g.n || g.blast || g.dmg > 60 ? .10 : .035);
    if (Math.random() < .5) puff(tx, m.y, tz, m.fx * 2, .3, m.fz * 2, .08, .5, .22, [.6, .6, .62], 3);
  }

  // ---------- one step of the game
  function step(dt) {
    st.t += dt; const P = st.perk; me.cool -= dt; me.safe -= dt; me.hurt = Math.max(0, me.hurt - dt * 4); me.kick += (0 - me.kick) * Math.min(1, dt * 16); if ((st.streakT -= dt) < 0) st.streak = 0; me.flash = Math.max(0, (me.flash || 0) - dt); if (me.hot > 0) me.hot -= dt; if (me.gunT > 0 && (me.gunT -= dt) <= 0) { me.gun = me.back; D.say('Back to the ' + GUN[me.gun].name.toLowerCase() + '.'); S.play('swap'); }
    let [mx, mz, mm] = stick(L); const kx = (key.KeyD || key.ArrowRight ? 1 : 0) - (key.KeyA || key.ArrowLeft ? 1 : 0), kz = (key.KeyS || key.ArrowDown ? 1 : 0) - (key.KeyW || key.ArrowUp ? 1 : 0); if (kx || kz) { const l = Math.hypot(kx, kz); mx = kx / l; mz = kz / l; mm = 1; } [mx, mz] = W.turn(mx, mz); // Up is up on the screen, not north.
    let fire = false, aim = me.dir; let [ax, az, am] = stick(R); [ax, az] = W.turn(ax, az); const h = muzzle();
    if (touch) { if (am > 0) { aim = Math.atan2(-ax, -az); fire = am > .25; const t = assist(aim); if (t !== null) aim = t; } else if (mm > .1) aim = Math.atan2(-mx, -mz); } else { const p = W.pointAt(mouse.x, mouse.y, 1.2), d = Math.hypot(p.x - me.x, p.z - me.z); if (d > .3) aim = Math.atan2(-(p.x - me.x), -(p.z - me.z)) + (d > .8 ? Math.asin(clamp(h.hx / d, -.3, .3)) : 0); fire = mouse.down; }
    if (me.gone || me.dead) { mx = mz = mm = 0; fire = false; aim = me.dir; } me.dir += turn(me.dir, aim) * Math.min(1, dt * (touch ? 16 : 28));
    if (me.sprint && (mm < .1 || me.stam <= 0)) me.sprint = false; const fast = me.sprint && !fire; if (fast) { me.stam = Math.max(0, me.stam - dt * 17); me.tired = .7; } else if ((me.tired -= dt) < 0 && !(P.pant && fire)) me.stam = Math.min(me.stamMax, me.stam + dt * 13 * P.lungs);
    if (me.healing > 0) { const q = Math.min(me.healing, dt * 70); me.healing -= q; me.hp = Math.min(me.max, me.hp + q); } if (P.regen && !me.dead) me.hp = Math.min(me.max, me.hp + dt * .5 * P.regen);
    const v = (fast ? 6.7 : 4.25) * P.speed * (fire ? .86 : 1) * (GUN[me.gun].slow || 1), acc = Math.min(1, dt * 12); me.vx += (mx * mm * v - me.vx) * acc; me.vz += (mz * mm * v - me.vz) * acc; const ox = me.x, oz = me.z; me.x += me.vx * dt; me.z += me.vz * dt; if (!me.gone) { for (const b of barrels) if (!b.gone && Z === b.zone) { const dx = me.x - b.x, dz = me.z - b.z, d = Math.hypot(dx, dz); if (d < .62 && d > 0) { me.x = b.x + dx / d * .62; me.z = b.z + dz / d * .62; } } Z.collide(me, .32); if (Z.pocket(me.x, me.z)) { if (Z.pocket(ox, oz)) Object.assign(me, Z.freeNear(ox, oz)); else if (!Z.pocket(me.x, oz)) me.z = oz; else if (!Z.pocket(ox, me.z)) me.x = ox; else { me.x = ox; me.z = oz; } } }
    const sp = Math.hypot(me.vx, me.vz); me.move += (clamp(sp / 3, 0, 1) - me.move) * Math.min(1, dt * 14);
    if (sp > .3) { let a = turn(me.dir, Math.atan2(-me.vx, -me.vz)), back = 1; if (Math.abs(a) > 1.75) { a = turn(0, a + Math.PI); back = -1; } me.legs += turn(me.legs, clamp(a, -1.45, 1.45)) * Math.min(1, dt * 14); me.phase += back * sp / (2.5 + sp * .08) * dt; if (Math.floor(me.phase * 2) !== me.foot) { me.foot = Math.floor(me.phase * 2); S.play('step', { vol: fast ? .7 : .45, gap: .09 }); } } else me.legs += (0 - me.legs) * Math.min(1, dt * 8);
    if (fire && me.cool <= 0) shoot(); if (me.dead) me.dead += dt;
    if ((flowT -= dt) <= 0) { flowT = .24; flow(); } S.ear.x = me.x; S.ear.z = me.z; zombies(dt); things(dt); D.tick(dt);
  }
  function assist(dir) { // Phones: help the aim a little when a zombie is almost in line.
    let best = .28, out = null; for (const z of zs) { if (z.climb > .7) continue; const d = Math.hypot(z.x - me.x, z.z - me.z); if (d > 12 || d < .4) continue; if (Z.reach(me.x, me.z, (z.x - me.x) / d, (z.z - me.z) / d, d) < d - .1) continue; const a = Math.atan2(-(z.x - me.x), -(z.z - me.z)), k = Math.abs(turn(dir, a)) * (1 + d * .03); if (k < best) { best = k; out = a; } } return out;
  }
  let hush = 0; const near = new Map();
  function speak(z, d, dt) { if ((z.talk -= dt) > 0) return; if (d > 19 || hush > 0) { z.talk = rnd(.2, .8); return; } if (S.play(z.k.voice, { x: z.x, z: z.z, vol: z.k.big > 1 ? 1.6 : 1, rate: (1.06 / Math.sqrt(z.size)) * (z.k.big > 1 ? .72 : 1), group: 'voice', most: 7 })) hush = clamp(.6 - zs.length * .007, .16, .5); z.talk = rnd(2.4, 7) + zs.length * .06; }
  function zombies(dt) {
    hush -= dt; near.clear(); for (const z of zs) { const k = Math.floor(z.x) * 1000 + Math.floor(z.z); (near.get(k) || near.set(k, []).get(k)).push(z); }
    for (const z of zs) {
      z.hurt = Math.max(0, z.hurt - dt * 8); const dx = me.x - z.x, dz = me.z - z.z, d = Math.hypot(dx, dz) || 1; z.mad = Math.max(0, z.mad - dt); z.cool -= dt; speak(z, d, dt); if (d < 7 && Math.floor(z.phase * 2) !== z.foot) { z.foot = Math.floor(z.phase * 2); S.play('drag', { x: z.x, z: z.z, vol: z.k.big ? 1 : .4, rate: z.k.big > 1 ? .6 : z.k.big ? .8 : 1, gap: .07, most: 4 }); if (z.k.big > 1) W.cam.shake = Math.max(W.cam.shake, .05); }
      z.x += z.kx * dt; z.z += z.kz * dt; const f = Math.exp(-dt * 9); z.kx *= f; z.kz *= f; if (z.climb > 0) { climb(z, dt); z.phase += dt * .6; continue; }
      const walk = Z.far(z.x, z.z); if (d < 9) z.away = 0; else if ((z.away += dt * (walk > 40 ? 5 : 1)) > (z.k.big > 1 ? 9 : 15)) { const q = source(); if (q) { z.away = 0; Object.assign(z, { x: q.x, z: q.z, act: 0, see: false, climb: q.climb ? 1.4 : 0, edge: q.climb ? q : null }); if (z.climb) climb(z, 0); continue; } } // Too far behind: it comes back somewhere closer.
      if ((z.stT = (z.stT ?? 2.5) - dt) <= 0) { z.stT = 2.5; if (Math.hypot(z.x - (z.px ?? 1e9), z.z - z.pz) < .5 && d > 2.6 && z.act <= 0) { z.slim = 3; if (d > 6) z.away += 7; } z.px = z.x; z.pz = z.z; } z.slim = Math.max(0, (z.slim || 0) - dt); // Caught on a corner: it makes itself thin for a moment.
      if ((z.seeT -= dt) <= 0) { z.seeT = .3; z.see = Z.clear(z.x, z.z, me.x, me.z); }
      let gx, gz; if (me.dead) { gx = dx / d; gz = dz / d; } else if (z.see || (d < 2.6 && walk < d + .9)) { gx = dx / d; gz = dz / d; } else [gx, gz] = Z.downhill(z);
      let v = z.v * (z.mad > 0 ? 1.7 : 1); const w = Math.sin(st.t * 1.3 + z.wob) * (z.k.run ? .12 : z.k.big > 1 ? .05 : .32) * Math.min(1, d / 3), c = Math.cos(w), s = Math.sin(w); [gx, gz] = [gx * c - gz * s, gx * s + gz * c];
      if (z.wind > 0) { v = 0; z.dir += turn(z.dir, Math.atan2(-dx, -dz)) * Math.min(1, dt * 6); if ((z.wind -= dt) <= 0) { z.rush = 1.35; z.rx = -Math.sin(z.dir); z.rz = -Math.cos(z.dir); } }
      else if (z.rush > 0) { z.rush -= dt; v = 7.6; gx = z.rx; gz = z.rz; z.dir += turn(z.dir, Math.atan2(-gx, -gz)) * Math.min(1, dt * 9); if (d < 1.55) { hurtMe(26, z.x, z.z, 12); z.rush = 0; } if (z.rush <= 0) z.rest = 1.6; }
      else if (z.act > 0) {
        z.act -= dt; const p = 1 - z.act / z.actLen; v *= z.move; z.dir += turn(z.dir, Math.atan2(-dx, -dz)) * Math.min(1, dt * (p < z.when ? 5 : 1));
        if (!z.did && p > z.when) { z.did = true; if (z.what === 'smash') { const hx = z.x - Math.sin(z.dir) * 1.7, hz = z.z - Math.cos(z.dir) * 1.7; ring(hx, hz, 2.5, [1, .5, .2], .45); S.play('boom', { x: hx, z: hz, vol: .8, rate: .7 }); W.cam.shake = Math.max(W.cam.shake, .3); for (let i = 0; i < 10; i++) { const a = rnd(0, TAU); puff(hx, .2, hz, Math.cos(a) * 3, .5, Math.sin(a) * 3, .3, .8, .3, [.4, .38, .36], 2); } if (Math.hypot(me.x - hx, me.z - hz) < 2.1) hurtMe(z.bite, hx, hz, 9); }
          else { S.play('bite', { x: z.x, z: z.z, vol: .9, rate: z.k.big ? .72 : z.kind === 'z2' ? 1.15 : 1, gap: .08, most: 4 }); if (d < 1.4 + (z.k.r - .33) && !me.dead) hurtMe(z.bite, z.x, z.z); } }
      } else {
        z.dir += turn(z.dir, Math.atan2(-gx, -gz)) * Math.min(1, dt * 7); const act = (what, len, when, move) => { z.what = what; z.act = z.actLen = len; z.when = when; z.move = move; z.did = false; };
        if (z.k.big > 1) { if (z.rest > 0) { z.rest -= dt; v *= .12; } else if (d < 2.4) act('smash', 1.35, .56, .12); else if (z.cool <= 0 && z.see && d > 4 && d < 15) { z.cool = rnd(7, 10); z.wind = .75; S.play('cook', { x: z.x, z: z.z, vol: 1.7, rate: .62, group: 'roar' }); } } else if (d < 1.05 + (z.k.r - .33)) act('bite', z.k.big ? .85 : .62, .52, .35);
      }
      if ((d < .66 + z.k.r * .35 && !(z.rush > 0)) || z.wind > 0) v = 0; z.x += gx * v * dt; z.z += gz * v * dt; z.phase += v * dt / (z.k.stride * z.size * (z.rush > 0 ? 1.8 : 1));
      const cx = Math.floor(z.x), cz = Math.floor(z.z); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = near.get((cx + i) * 1000 + cz + j); if (l) for (const o of l) { if (o === z) continue; const ex = z.x - o.x, ez = z.z - o.z, r = z.k.r + o.k.r, q = ex * ex + ez * ez; if (q < r * r && q > 1e-6) { const e = Math.sqrt(q), m = (r - e) * (z.k.big > 1 ? .05 : .28) / e; z.x += ex * m; z.z += ez * m; } } }
      Z.collide(z, z.slim > 0 ? .28 : Math.min(.44, z.k.r * .9));
    }
    zs = zs.filter((z) => !z.gone);
  }
  function things(dt) {
    if (late.length) { const now = late.filter((l) => (l.t -= dt) <= 0); late = late.filter((l) => l.t > 0); for (const l of now) blast(l.x, l.z, (l.chain ? 2.3 : 4.1) * st.perk.fuse, l.chain ? 75 : 260, l); }
    for (const s of shots) { const d = Math.min(s.left, s.v * dt); let best = d, who = null, tin = null;
      for (const z of zs) { if (z.gone || (z.climb > 0 && z.y < -.6) || s.seen?.has(z)) continue; const ex = z.x - s.x, ez = z.z - s.z, a = ex * s.fx + ez * s.fz; if (a < -.3 || a > d + .6) continue; if (Math.abs(ex * s.fz - ez * s.fx) < z.k.r + .10 && a - .2 < best) { best = Math.max(0, a - .2); who = z; tin = null; } }
      for (const b of barrels) { if (b.gone || b.zone !== Z) continue; const ex = b.x - s.x, ez = b.z - s.z, a = ex * s.fx + ez * s.fz; if (a > 0 && a < best + .3 && Math.abs(ex * s.fz - ez * s.fx) < .36) { best = Math.max(0, a - .3); who = null; tin = b; } }
      s.x += s.fx * best; s.z += s.fz * best; s.left -= best; s.run += best;
      if (tin) { tin.hp -= s.g.dmg * st.perk.dmg; s.left = 0; for (let i = 0; i < 4; i++) drop(s.x, 1, s.z, rnd(-3, 3) - s.fx * 2, rnd(1, 3), rnd(-3, 3) - s.fz * 2, .015, 1); S.play('tin', { x: tin.x, z: tin.z, vol: .7, gap: .05 }); if (tin.hp <= 0) { tin.gone = true; late.push({ x: tin.x, z: tin.z, t: .01, barrel: 1 }); } }
      else if (who) { hit(who, s.g.dmg * (s.g.n ? clamp(1.25 - s.run / 10, .35, 1) : 1), s.fx, s.fz, s.g.push, { y: s.y }); if (s.more > 0) { s.more--; (s.seen ||= new Set()).add(who); } else s.left = 0; }
      else if (s.left <= .01 && s.wall) { for (let i = 0; i < 3; i++) drop(s.x - s.fx * .06, s.y, s.z - s.fz * .06, -s.fx * rnd(1, 4) + rnd(-2, 2), rnd(.5, 3), -s.fz * rnd(1, 4) + rnd(-2, 2), .012, 1); puff(s.x - s.fx * .1, s.y, s.z - s.fz * .1, -s.fx, .4, -s.fz, .09, .45, .35, [.55, .53, .5], 3); S.play('wall', { x: s.x, z: s.z, vol: .4, gap: .05 }); } }
    shots = shots.filter((s) => s.left > .01);
    for (const r of rockets) { const d = Math.min(r.left, r.v * dt); r.v += dt * 30; let stop = r.left - d <= .01; for (const z of zs) if (!z.gone && Math.hypot(z.x - r.x, z.z - r.z) < z.k.r + .3 + d) stop = true; r.x += r.fx * d; r.z += r.fz * d; r.left -= d; puff(r.x, r.y, r.z, rnd(-.3, .3), .3, rnd(-.3, .3), .12, .8, .4, [.5, .5, .52], 2.5); if (stop) { r.left = 0; blast(r.x - r.fx * .3, r.z - r.fz * .3, r.g.blast * st.perk.fuse, r.g.dmg * st.perk.dmg, { mine: 1 }); } } rockets = rockets.filter((r) => r.left > .01);
    for (const b of bits) { b.t += dt; b.vy -= 11 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < .02 && !b.down) { b.down = 1; if (!b.c && b.s > .044 && Math.random() < .35) W.splat(b.x, b.z, b.s * rnd(7, 13)); if (b.c === 3) { b.y = .03; b.vy *= -.35; b.vx *= .5; b.vz *= .5; b.down = b.vy > .5 ? 0 : 1; if (b.t < .6) S.play('shell', { x: b.x, z: b.z, vol: .25, gap: .06, most: 2 }); } } } bits = bits.filter((b) => b.y > -.02 && b.t < 2);
    for (const p of puffs) { p.t += dt; const f = Math.exp(-dt * 2.6); p.vx *= f; p.vy *= Math.exp(-dt * 1.2); p.vz *= f; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; } puffs = puffs.filter((p) => p.t < p.life); for (const r of rings) r.t += dt; rings = rings.filter((r) => r.t < r.len); for (const b of booms) b.t += dt; booms = booms.filter((b) => b.t < b.len);
    for (const b of bodies) { b.t += dt; const f = Math.exp(-dt * 5); b.x += b.kx * dt; b.z += b.kz * dt; b.kx *= f; b.kz *= f; b.y = b.t > 9 ? -(b.t - 9) * .35 : Math.max(0, (b.y || 0) - dt * 3); b.burn = Math.max(0, b.burn - dt * .4); } bodies = bodies.filter((b) => b.t < 10.4);
    const pull = 2.6 * st.perk.reach; for (const o of orbs) { o.t += dt; const dx = me.x - o.x, dz = me.z - o.z, d = Math.hypot(dx, dz) || 1; if (o.t > .35 && (d < pull || o.t < 1.2 && d < 9 || o.fly) && !me.dead) { o.fly = 1; const v = Math.min(16, 5 + (o.t - .35) * 14); o.vx = dx / d * v; o.vz = dz / d * v; } else { const f = Math.exp(-dt * 5); o.vx *= f; o.vz *= f; } o.x += o.vx * dt; o.z += o.vz * dt; o.y += ((o.fly ? 1 : .35) - o.y) * Math.min(1, dt * 6); if (d < .55 && o.t > .3) { o.t = 99; D.xp(o.xp); S.play('xp', { vol: .28, gap: .04, most: 4 }); } } orbs = orbs.filter((o) => o.t < 45); if (orbs.length > 150) orbs.splice(0, orbs.length - 150);
    for (const i of items) { i.t += dt; if (Math.hypot(me.x - i.x, me.z - i.z) < .85 * Math.min(2, st.perk.reach) && !me.dead) { if (i.kind === 'health' && me.hp < me.max && !st.perk.vampire) { me.hp = Math.min(me.max, me.hp + 20); i.t = 1e9; S.play('pick'); ring(i.x, i.z, 1.2, [.2, 1, .5], .4); } if (i.kind === 'kit' && me.kits < st.perk.kits) { me.kits++; i.t = 1e9; S.play('pick'); ring(i.x, i.z, 1.4, [.2, 1, .5], .4); D.say(touch ? 'Medkit. Press the cross to use it.' : 'Medkit. Press E to use it.'); hud(true); } } } items = items.filter((i) => i.t < (i.stays ? 1e8 : 25)); W.cam.shake *= Math.exp(-dt * 9);
  }

  // ---------- hand everything to the screen
  const pose = {}, NF = 16, NA = 12, ND = 12; const cycle = (p, at) => { const q = ((p % 1) + 1) % 1 * NF, a = Math.floor(q); pose.r0 = at + a % NF; pose.r1 = at + (a + 1) % NF; pose.f = q - a; }; let look = { x: 0, z: 0 };
  function show(dt) {
    W.begin(); const t = W.U.time.value, H = HERO.clips, g = GUN[me.gun], m = muzzle(), alive = mode !== 'title';
    if (alive && !me.gone) { W.lampFor(me, me.x, me.z, dt); if (me.dead) { const q = clamp(me.dead / .75, 0, 1) * (ND - 1); Object.assign(pose, { r0: H.die + Math.floor(q), r1: H.die + Math.min(ND - 1, Math.floor(q) + 1), f: q % 1, act: 0, actW: 0, legs: 0, hurt: 0, burn: 0, y: 0, tilt: 0, t1: null, t2: null, lamp: me.lamp, dark: me.dark }); } else { cycle(me.phase, g.one ? H.run : H.runB); Object.assign(pose, { act: g.one ? H.stand : H.standB, actW: 1 - me.move, legs: me.legs * me.move, hurt: me.hurt * .5, burn: 0, y: 0, tilt: 0, t1: null, t2: null, lamp: me.lamp, dark: me.dark }); W.thing(g.model, m.x, m.y, m.z, me.dir, { s: 1.12 * (g.big || 1), pitch: Math.max(0, me.kick) * .05 }); } W.add('hero', me.x, me.z, me.dir, SIZE, pose); W.put(W.under, me.x, .012, me.z, .6, .5); }
    for (const z of zs) { const c = W.people[z.look].clips, run = z.k.run || z.rush > 0; cycle(z.phase, run ? c.run : c.walk); const a = z.act > 0 ? 1 - z.act / z.actLen : 0; W.lampFor(z, z.x, z.z, dt); Object.assign(pose, { act: z.climb > 0 ? c.act + 4 : c.act + a * (NA - 1), actW: z.climb > 0 ? .85 : z.act > 0 ? clamp(Math.min(a, 1 - a) * 7, 0, 1) : 0, legs: 0, hurt: z.hurt, burn: 0, y: z.climb > 0 ? z.y : 0, tilt: clamp(Math.hypot(z.kx, z.kz) * .045, 0, .4), t1: z.t1, t2: z.t2, lamp: z.climb > 0 ? null : z.lamp, dark: z.dark }); W.add(z.look, z.x, z.z, z.dir, z.size, pose); if (!(z.climb > 0)) W.put(W.under, z.x, .012, z.z, .58 * z.size * (z.k.big > 1 ? 1.7 : z.k.big ? 1.3 : 1), .5); if (z.wind > 0) for (let i = 1; i < 6; i++) W.put(W.rings, z.x - Math.sin(z.dir) * i * 1.7, .03, z.z - Math.cos(z.dir) * i * 1.7, .8, 1.6 * (1 - z.wind), 1, .14, .06, .3); }
    for (const b of bodies) { const c = W.people[b.look].clips, q = clamp(b.t / .62, 0, 1) * (ND - 1), at = b.back ? c.dieB : c.dieF; W.lampFor(b, b.x, b.z, dt); Object.assign(pose, { r0: at + Math.floor(q), r1: at + Math.min(ND - 1, Math.floor(q) + 1), f: q % 1, act: 0, actW: 0, legs: 0, hurt: Math.max(0, .5 - b.t * 3), burn: b.burn, y: b.y, tilt: 0, t1: b.t1, t2: b.t2, lamp: b.y < 0 ? null : b.lamp, dark: b.dark }); W.add(b.look, b.x, b.z, b.dir, b.size, pose); }
    for (const b of barrels) if (!b.gone && b.zone === Z && Math.abs(b.x - W.cam.x) < 27 && Math.abs(b.z - W.cam.z) < 27) { W.thing('barrel', b.x, 0, b.z, b.r); W.put(W.under, b.x, .012, b.z, .5, .55); }
    const DR = W.drops, B = [[.24, .010, .008], [3, 1.3, .3], [.35, .02, .015], [.75, .52, .2]]; for (const b of bits) { const c = B[b.c]; if (b.c === 1) W.put(W.glow, b.x, b.y, b.z, b.s * 3.2, 2.6 * (1 - b.t / 2), 1, .45, .12); else W.put(DR, b.x, Math.max(.02, b.y), b.z, b.s * (b.c === 3 ? 1.4 : 1), 1, ...c, b.c === 3 ? 2 : 1, 0); }
    for (const s of shots) { const l = Math.min(2.2, s.run - (s.skip || 0)); if (l > .1) W.line(s.x - s.fx * l, s.y, s.z - s.fz * l, s.fx * l, 0, s.fz * l, .022, 3.2, 1, .72, .34, 0); }
    for (const r of rockets) { W.thing('rocket', r.x, r.y, r.z, Math.atan2(-r.fx, -r.fz), { s: 1.3 }); W.put(W.glow, r.x - r.fx * .4, r.y, r.z - r.fz * .4, .7, 4, 1, .5, .14); W.lamp(r.x, r.y, r.z, 2.4, 1.1, .3, 6); }
    for (const r of rings) { const k = r.t / r.len; W.put(W.rings, r.x, .03, r.z, r.r * Math.sqrt(k), (1 - k) * 1.6, ...r.c, .10); }
    for (const p of puffs) { const k = p.t / p.life; W.put(W.smoke, p.x, p.y, p.z, p.s * (1 + p.grow * k), p.a * (1 - k), ...p.c, p.i, 1 - p.i); }
    for (const b of booms) { const k = b.t / b.len; if (b.spark) { W.put(W.glow, b.x, b.y, b.z, .32 * (1 - k), 2, 1, .6, .25); continue; } const q = (1 - k) ** 2; W.lamp(b.x, 1.6, b.z, 17 * q, 7.5 * q, 1.8 * q, 14); W.put(W.glow, b.x, .8, b.z, b.r * (.5 + k * .8), 5 * q, 1, .46, .12); if (k < .8) for (let i = 0; i < 6; i++) { const a = i * 1.05 + b.x, l = b.r * .34 * Math.sqrt(k + .1); W.put(W.flames, b.x + Math.cos(a) * l, .1 + k * .8, b.z + Math.sin(a) * l, .9 * b.r / 3.4 * (1 + k), 1.4 * (1 - k), 1.3 * b.r / 3.4 * (1 + k), 0, 0, i * .17 + b.x); } }
    for (const o of orbs) W.put(W.glow, o.x, o.y + Math.sin(t * 4 + o.x) * .05, o.z, .20, 2.2, .12, .45, 1);
    for (const i of items) { const y = .3 + Math.sin(t * 3 + i.x) * .06; if (i.t < 20 || i.stays || Math.sin(i.t * 14) > 0) { if (i.kind === 'kit') W.thing('medkit', i.x, y, i.z, t * 1.2, { s: 1.1 }); else { W.thing('medkit', i.x, y, i.z, t * 1.6, { s: .62 }); } W.put(W.glow, i.x, y + .2, i.z, .8, .5, .2, 1, .45); W.put(W.rings, i.x, .02, i.z, i.kind === 'kit' ? .6 : .42, .7, .2, 1, .45); } }
    if (alive && !me.gone && !me.dead) { const tx = m.x + m.fx * g.long, tz = m.z + m.fz * g.long; if (me.flash > 0) { const k = me.flash / .05 * (g.n || g.blast || g.dmg > 60 ? 1.8 : 1); W.lamp(tx, m.y, tz, 6.4 * k, 3.1 * k, .85 * k, 9); W.put(W.glow, tx + m.fx * .15, m.y, tz + m.fz * .15, .42 * k, 6, 1, .62, .20); W.put(W.glow, tx, m.y, tz, 1.5 * k, .34, 1, .42, .10); for (const [w, l] of [[0, 1.05], [.40, .55], [-.40, .55]]) { const ex = (m.fx * Math.cos(w) - m.fz * Math.sin(w)) * l * k, ez = (m.fz * Math.cos(w) + m.fx * Math.sin(w)) * l * k; W.line(tx + ex, m.y, tz + ez, -ex, 0, -ez, w ? .09 : .15, 5, 1, .60, .20, 0); } }
      W.torch({ x: m.x, y: m.y, z: m.z, dx: m.fx, dz: m.fz, k: 1.15, reach: 14 }); let far = Z.reach(m.x, m.z, m.fx, m.fz, 14); for (const z of zs) { const ex = z.x - m.x, ez = z.z - m.z, a = ex * m.fx + ez * m.fz; if (a > 0 && a < far && Math.abs(ex * m.fz - ez * m.fx) < z.k.r) far = a - .15; } if (mode === 'play') { W.line(tx, m.y + .02, tz, m.fx * Math.max(.1, far - g.long), 0, m.fz * Math.max(.1, far - g.long), .012, .55, 1, .06, .05, .7); W.put(W.glow, m.x + m.fx * far, m.y, m.z + m.fz * far, .09, 3, 1, .08, .06); } } else W.torch(null);
    D.draw(dt, t); // Gears, the lift, the helicopter.
    const c = W.cam, a = Math.min(1, dt * 4.5); let tx, tz; if (mode === 'title') { tx = -31 + Math.sin(t * .05) * 16; tz = 11.5; } else { let ax = -Math.sin(me.dir) * 1.5, az = -Math.cos(me.dir) * 1.2; if (!touch && mode === 'play') { [ax, az] = W.turn(clamp((mouse.x / W.W - .5) * 7, -3, 3), clamp((mouse.y / W.H - .5) * 5.5, -2.2, 2.2)); } tx = me.x + ax; tz = me.z + az; }
    const eye = D.camera?.(tx, tz) || null; if (eye) [tx, tz] = eye; else if (Z === TOP) { tx = clamp(tx, ROOF.x - 7.5, ROOF.x + 7.5); tz = clamp(tz, ROOF.z - 5, ROOF.z + 5); } else { tx = clamp(tx, -56, 56); tz = clamp(tz, -39, 35); }
    c.x += (tx - c.x) * a; c.z += (tz - c.z) * a; Object.assign(W.you, { x: alive ? me.x : c.x, z: alive ? me.z : c.z, on: alive && !me.gone }); { let near = 0; if (Z === CITY && mode !== 'title') for (const b of PLAN.buildings) near += Math.max(0, 1 - Math.hypot(Math.max(b[0] - c.x, 0, c.x - b[2]), Math.max(b[1] - c.z, 0, c.z - b[3])) / 5); rise += (clamp((near - .5) * 26, 0, 17) - rise) * Math.min(1, dt * 1.6); } W.view(tune.zoom, Math.min(78, tune.angle + rise)); // Between walls the camera goes up, so you see down into the alley.
    W.lookFrom(W.you.x, W.you.z, dt || .001); W.F.red.value += ((me.dead || mode === 'title' ? 0 : clamp(me.hurt * .7 + (me.hp < me.max * .55 ? .30 + .42 * (1 - me.hp / (me.max * .55)) + .06 * Math.sin(t * 4) : 0), 0, .9)) - W.F.red.value) * Math.min(1, dt * 10);
  }

  // ---------- numbers on the screen
  let shown = ''; const clock = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  function hud(force) {
    const q = D.hud(), s = [Math.ceil(me.hp), me.max, Math.round(me.stam), me.stamMax, me.sprint, me.kits, me.gun, Math.ceil(me.gunT), Math.ceil(me.hot), st.streak, Math.ceil(st.streakT * 4), ...q.key].join(); if (s === shown && !force) return; shown = s;
    $('hp').style.transform = `scaleX(${clamp(me.hp / me.max, 0, 1)})`; $('hpn').textContent = Math.max(0, Math.ceil(me.hp)); $('st').style.transform = `scaleX(${me.stam / me.stamMax})`; $('xp').style.transform = `scaleX(${clamp(q.xp, 0, 1)})`; $('lv').textContent = q.level; $('lvN').textContent = q.level + 1; $('hp').parentElement.style.width = Math.min(200, 130 + (me.max - 100) * .9) + 'px'; $('st').parentElement.style.width = Math.min(230, 130 + (me.stamMax - 100) * .9) + 'px'; $('gunP').style.backgroundPositionY = GUNPIC.indexOf(GUN[me.gun].model) / 6 * 100 + '%'; $('time').textContent = q.time; $('clock').classList.toggle('late', q.late); $('what').textContent = q.what; $('gears').textContent = q.gears; $('gun').textContent = GUN[me.gun].name + (me.gunT > 0 ? ' ' + Math.ceil(me.gunT) + ' s' : me.hot > 0 ? ', hot trigger ' + Math.ceil(me.hot) + ' s' : ''); $('streak').hidden = st.streak < 3; $('streakN').textContent = st.streak; $('streakT').style.transform = `scaleX(${clamp(st.streakT / 10, 0, 1)})`; $('kit').dataset.n = me.kits; $('kitN').textContent = me.kits; $('bKit').dataset.n = me.kits; $('hud').classList.toggle('danger', me.hp < me.max * .3); $('hud').classList.toggle('running', me.sprint); $('boss').hidden = !q.boss; if (q.boss) $('bossBar').style.transform = `scaleX(${clamp(q.boss, 0, 1)})`;
  }
  const screen = (m) => { mode = m; document.body.dataset.mode = m; };
  function pause(p) { if (p && mode === 'play') { screen('pause'); letGo(); D.paused(); S.loop('heli', 0); } else if (!p && mode === 'pause') { S.start(); screen('play'); last = performance.now(); canvas.focus(); } }

  // ---------- as sharp as the screen, unless that is too slow
  // Every level says how many pixels to draw, so a phone and a 4K screen both get as many as they can show and carry.
  const LEVELS = [{ p: 8.4e6, ao: true, cast: true, fine: 1, cap: 60, msaa: 4, mirror: true, glow: true, bodies: 26 }, { p: 5.2e6, ao: true, cast: true, fine: 1, cap: 56, msaa: 4, mirror: true, glow: true, bodies: 22 }, { p: 3.7e6, ao: true, cast: true, fine: 1, cap: 52, msaa: 4, mirror: true, glow: true, bodies: 18 }, { p: 2.3e6, ao: true, cast: true, fine: 1, cap: 48, msaa: 4, mirror: true, glow: true, bodies: 16 }, { p: 1.5e6, ao: false, cast: true, fine: 1, cap: 44, msaa: 4, mirror: true, glow: true, bodies: 14 }, { p: 1.0e6, ao: false, cast: false, fine: 0, cap: 36, msaa: 2, mirror: true, glow: true, bodies: 10 }, { p: .55e6, ao: false, cast: false, fine: 0, cap: 28, msaa: 0, mirror: false, glow: false, bodies: 6 }], NAMES = ['Best', 'Very good', 'Good', 'Good', 'Fast', 'Faster', 'Fastest'], quality = { level: 0, cap: 60, bodies: 26, auto: true, bad: 0, enough: 21.5, trial: null };
  const area = () => Math.max(1, canvas.clientWidth * canvas.clientHeight), sharp = () => window.devicePixelRatio || 1;
  function level(n) { quality.level = clamp(n, 0, LEVELS.length - 1); const q = LEVELS[quality.level]; quality.cap = q.cap; quality.bodies = q.bodies; W.U.fine.value = q.fine; W.size({ ...q, r: Math.min(sharp(), Math.sqrt(q.p / area())) }); $('gfx').textContent = NAMES[quality.level]; }
  { const all = area() * sharp() ** 2; quality.start = 0; while (quality.start < 4 && LEVELS[quality.start + 1].p >= all) quality.start++; if (W.small) quality.start = Math.max(quality.start, 2); if (window.GRIDLOCK_LEVEL !== undefined) { quality.start = window.GRIDLOCK_LEVEL; quality.auto = false; } }
  addEventListener('resize', () => level(quality.level)); $('gfx').onclick = () => { quality.auto = false; level(quality.level + 1 < LEVELS.length ? quality.level + 1 : quality.start); };
  // Too slow for two seconds: try with fewer pixels. If that is not faster, the browser itself holds the speed back (Safari often shows
  // 30 pictures a second inside another page, or on low battery), so the sharp picture comes back and stays.
  let frames = 0, spent = 0; function watch(ms) {
    frames++; spent += ms; if (spent < 1000) return; const avg = spent / frames; frames = spent = 0; $('fps').textContent = Math.round(1000 / avg) + ' pictures a second, ' + W.renderer.domElement.width + ' x ' + W.renderer.domElement.height; if (!quality.auto || mode !== 'play' || document.hidden) { quality.bad = 0; return; }
    const t = quality.trial; if (t) { if (++t.n < 3) { t.avg = avg; return; } if (Math.min(avg, t.avg) > t.was * .86) { quality.enough = t.was * 1.3; level(t.from); } else if (avg < 17.6 && t.from + 1 < quality.level) level(quality.level - 1); quality.trial = null; quality.bad = 0; return; }
    if (avg > quality.enough && quality.level < LEVELS.length - 1) { if (++quality.bad >= 2) { quality.trial = { from: quality.level, was: avg, n: 0, avg }; level(quality.level + 2); } } else quality.bad = 0;
  }

  // ---------- what the rules may use
  D = createRules({ $, W, S, PLAN, ROOF, KIND, GUN, CITY, TOP, START, clamp, rnd, any, clock, screen, spawn, source, blast, ring, puff, letGo, flow, reset, hud, quality, get me() { return me; }, get st() { return st; }, get zs() { return zs; }, set zs(v) { zs = v; }, get mode() { return mode; }, get touch() { return touch; }, get Z() { return Z; }, set slow(v) { slow = v; }, items: (l) => { if (l) items = l; return items; }, barrels: (l) => { if (l) barrels = l; return barrels; },
    travel(up, x, z) { Z = up ? TOP : CITY; W.zone(up); Object.assign(me, { x, z, vx: 0, vz: 0, safe: 1.5, lamp: null }); zs = []; bodies = []; shots = []; rockets = []; bits = []; puffs = []; rings = []; booms = []; items = []; orbs = []; late = []; flow(); W.cam.x = x; W.cam.z = z; }, resume() { S.start(); letGo(); screen('play'); last = performance.now(); hud(true); canvas.focus(); } });
  $('sliders').innerHTML = TUNE.map(([k, n, , a, b]) => `<label for="t-${k}">${n}<output id="o-${k}"></output><input id="t-${k}" type="range" min="${a}" max="${b}" step="${k === 'angle' ? 1 : .05}"></label>`).join('');
  const label = (k) => { $('t-' + k).value = tune[k]; $('o-' + k).textContent = k === 'angle' ? Math.round(tune[k]) + '°' : Math.round(tune[k] * 100) + '%'; if (k === 'volume') S.volume(tune[k]); if (k === 'music') S.musicVolume(tune[k]); }; for (const [k] of TUNE) { label(k); $('t-' + k).oninput = (e) => { tune[k] = +e.target.value; label(k); try { localStorage.setItem('gridlock:tune3', JSON.stringify(tune)); } catch { /* Not saved, still works. */ } }; }
  const snd = () => { $('sound').textContent = S.on ? 'On' : 'Off'; $('sound').setAttribute('aria-pressed', S.on); }; $('sound').onclick = () => { S.set(!S.on); snd(); }; snd(); $('resume').onclick = () => pause(false);
  reset(); for (const b of barrels) b.zone = CITY;

  addEventListener('pointerdown', () => S.start(), { once: true }); addEventListener('keydown', () => S.start(), { once: true });
  let musicT = 0; function music(dt) { if ((musicT -= dt) > 0) return; musicT = .3; const busy = mode === 'play' && !me.dead ? clamp(((D.heat || 0) - 3) / 7, 0, .85) + (D.state.giant && !D.state.giantDead ? .3 : 0) : 0; S.music({ title: .8, film: .45, play: .75, cards: .5, pause: .2 }[mode] ?? .35, busy); }
  let last = performance.now();
  function drift(dt) { st.t += dt; for (const z of zs) { z.phase += .5 * dt; z.x -= Math.sin(z.dir) * .7 * dt; z.z -= Math.cos(z.dir) * .7 * dt; CITY.collide(z, .35); if (Math.random() < dt * .35) z.to = rnd(0, TAU); if (z.to) z.dir += turn(z.dir, z.to) * dt; } } // They walk about and see nobody.
  function tick(dt) { // Also called by the tests, with a fixed step.
    if (mode === 'play' || mode === 'over' || mode === 'won') { if (freeze > 0) freeze -= dt; else { let left = dt * slow * (st.slow > 0 ? .35 : 1); st.slow = Math.max(0, st.slow - dt); while (left > 1e-5) { const h = Math.min(left, 1 / 50); step(h); left -= h; if (mode === 'cards') break; } } }
    else if (mode === 'title') drift(dt);
    else if (mode === 'film') { drift(dt); D.film.tick(dt); }
    if (mode === 'play') hud();
  }
  function frame(now) { requestAnimationFrame(frame); if (window.GRIDLOCK_HOLD) return; const ms = now - last; last = now; const dt = Math.min(mode === 'film' ? .25 : .05, ms / 1000); music(ms / 1000); if (mode !== 'pause' && mode !== 'cards') { tick(dt); show(dt); W.draw(dt); watch(ms); } else if (D.blur) { show(0); W.draw(0); blur(); } thumbs(); }
  // Behind the cards: the last picture of the game, small and soft. It is made once, so nothing has to be drawn while you choose.
  const tiny = [[384, 216], [96, 54], [24, 14]].map(([w, h]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; });
  function blur() { D.blur = false; let from = canvas; for (const c of tiny) { const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, c.width, c.height); from = c; } const g = $('soft').getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, 96, 54); }
  W.progress((f) => { $('loadBar').style.transform = `scaleX(${f})`; });
  try { await Promise.all([W.ready(), S.ready]); level(quality.start); W.warm(); } catch (e) { console.error(e); $('load').textContent = 'Something did not load. Please reload the page.'; return; }
  window.GRIDLOCK = { W, S, D, CITY, TOP, tick, show, step, shoot, hurtMe, blast, spawn, key, mouse, tune, quality, level, get me() { return me; }, get st() { return st; }, get zs() { return zs; }, get mode() { return mode; }, get items() { return items; }, get orbs() { return orbs; }, get barrels() { return barrels; }, draw: (dt = 0) => { show(dt); W.draw(dt); } };
  D.title(); document.body.classList.add('ready'); D.pics = ['pack', 'back', 'cardart', 'paper', 'strip', 'chalk', 'ink'].map((n) => { const i = new Image(); i.src = BASE + n + '.webp'; return i; }); // The first pack must not come up empty.
  requestAnimationFrame((t) => { last = t; frame(t); });
})();
