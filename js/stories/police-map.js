/* The boxes in "How the police always find you" (stories/police-map.html).
   The second one is the city of Police Chase: spread(), drive(), bump() and think() do what map(), drive(), bump() and think()
   do in js/games/chase.js, with the same numbers. If the police change there, change them here too. */
Story.story('police-map', (el) => {
  const { C, clamp, num, calm, stage, picks, text, line } = Story;
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  // How many steps every piece of road is away from the piece (cx, cy). open(x, y) says what is road.
  function spread(n, m, open, cx, cy) {
    const f = new Int16Array(n * m).fill(32767), q = [cy * n + cx];
    f[q[0]] = 0;
    for (let i = 0; i < q.length; i++) {
      const c = q[i], x = c % n, y = (c - x) / n, d = f[c] + 1;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (open(nx, ny) && f[ny * n + nx] > d) { f[ny * n + nx] = d; q.push(ny * n + nx); }
    }
    return f;
  }
  // A car from above, looking to the right when a is 0. len is its length in pixels.
  function car(g, x, y, a, len, body, cop, flash) {
    g.save(); g.translate(x, y); g.rotate(a);
    const l = len / 2, b = len * 0.27;
    g.fillStyle = 'rgba(0, 0, 0, .45)'; g.beginPath(); g.roundRect(-l - 1, -b - 1, len + 2, b * 2 + 2, b * 0.6); g.fill();
    g.fillStyle = body; g.beginPath(); g.roundRect(-l, -b, len, b * 2, b * 0.55); g.fill();
    g.fillStyle = 'rgba(8, 12, 30, .8)'; g.fillRect(len * 0.08, -b * 0.75, len * 0.13, b * 1.5); g.fillRect(-len * 0.3, -b * 0.7, len * 0.09, b * 1.4);
    if (cop) { g.fillStyle = flash ? '#ff3b55' : '#7a1f30'; g.fillRect(-len * 0.1, -b * 0.95, len * 0.12, b * 0.95); g.fillStyle = flash ? '#1f3a8a' : '#4d8bff'; g.fillRect(-len * 0.1, 0, len * 0.12, b * 0.95); }
    g.restore();
  }
  // Near is bright, far is dark.
  const shade = (d, most) => { const t = 1 - Math.min(1, d / most); return `rgb(${Math.round(20 + 80 * t * t)}, ${Math.round(32 + 116 * t * t)}, ${Math.round(74 + 176 * t)})`; };

  /* ---------- The small city ---------- */
  const N = 10, M = 7, CLOSED = ['3,1', '3,2', '6,4', '6,5']; // Two pairs of blocks have no road between them.
  const road = (x, y) => x >= 0 && y >= 0 && x < N && y < M && (x % 3 === 0 || y % 3 === 0) && !CLOSED.includes(x + ',' + y);
  let you = [9, 4], cop = [0, 0], field = spread(N, M, road, 9, 4), wave = 99, way = [], at = 0;
  const small = stage(el('small'), M / N, (g, w) => {
    const s = w / N;
    g.fillStyle = '#111a3c'; g.fillRect(0, 0, w, s * M);
    for (let y = 0; y < M; y++) for (let x = 0; x < N; x++) {
      const d = field[y * N + x];
      if (!road(x, y)) { g.fillStyle = (x + y) % 2 ? '#1b2752' : '#18234a'; g.beginPath(); g.roundRect((x + 0.1) * s, (y + 0.1) * s, s * 0.8, s * 0.8, s * 0.12); g.fill(); continue; }
      g.fillStyle = d <= wave ? shade(d, 17) : '#222b45'; g.fillRect(x * s + 1, y * s + 1, s - 2, s - 2);
    }
    if (way.length && at > 0) {
      const k = Math.min(way.length - 1, at), i = Math.floor(k), pts = way.slice(0, i + 1).map(([x, y]) => [(x + 0.5) * s, (y + 0.5) * s]);
      if (way[i + 1]) pts.push([(way[i][0] + (way[i + 1][0] - way[i][0]) * (k - i) + 0.5) * s, (way[i][1] + (way[i + 1][1] - way[i][1]) * (k - i) + 0.5) * s]);
      line(g, pts, C.gold, Math.max(4, s * 0.16));
    }
    const size = Math.min(20, s * 0.42), on = way.slice(0, Math.floor(at) + 1).map(([x, y]) => y * N + x);
    field.forEach((d, i) => { if (d <= wave && d > 0) text(g, String(d), (i % N + 0.5) * s, (Math.floor(i / N) + 0.53) * s, { size, weight: 600, align: 'center', color: d < 7 && !on.includes(i) ? '#050a1e' : '#f2f5ff', halo: on.includes(i) ? '#17224d' : '' }); });
    car(g, (you[0] + 0.5) * s, (you[1] + 0.5) * s, you[1] % 3 ? -Math.PI / 2 : 0, s * 0.8, '#ff9a3d');
    const k = Math.min(way.length - 1, at), i = Math.max(0, Math.floor(k)), a = way[i] || cop, b = way[i + 1] || a, e = Math.max(0, k - i), before = way[Math.max(0, i - 1)] || a;
    const dir = b !== a ? Math.atan2(b[1] - a[1], b[0] - a[0]) : Math.atan2(a[1] - before[1], a[0] - before[0]);
    if (!(way.length && at >= way.length - 1)) car(g, (a[0] + (b[0] - a[0]) * e + 0.5) * s, (a[1] + (b[1] - a[1]) * e + 0.5) * s, dir, s * 0.8, '#eef2ff', true, Math.floor(at * 3) % 2);
    else car(g, (before[0] + 0.62) * s + (a[0] - before[0]) * s * 0.12 - s * 0.12, (before[1] + 0.5) * s + (a[1] - before[1]) * s * 0.12, Math.atan2(a[1] - before[1], a[0] - before[0]), s * 0.8, '#eef2ff', true, true);
  });
  function park(x, y) {
    you = [x, y]; field = spread(N, M, road, x, y); way = []; at = 0; wave = 0;
    // The police start at the far end: on one of the roads with the highest numbers.
    const far = []; let most = 0;
    for (let i = 0; i < field.length; i++) if (field[i] < 32767) { if (field[i] > most) most = field[i]; }
    for (let i = 0; i < field.length; i++) if (field[i] < 32767 && field[i] >= most - 1) far.push([i % N, Math.floor(i / N)]);
    cop = pick(far);
    el('told').textContent = 'The numbers spread out from your car...';
    let t = 0;
    const roll = () => { // Down the hill: always to the neighbour with the lowest number.
      way = [cop];
      while (field[way[way.length - 1][1] * N + way[way.length - 1][0]] > 0) {
        const [px, py] = way[way.length - 1], next = [[px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]].filter(([a, b]) => road(a, b) && field[b * N + a] < field[py * N + px]);
        way.push(pick(next));
      }
    };
    if (calm.matches) { wave = 99; roll(); at = way.length; done(); small.draw(); return; }
    small.play((dt) => {
      t += dt;
      if (wave < most) { wave = Math.floor(t / 0.11); return; }
      if (!way.length) { wave = 99; roll(); el('told').textContent = 'Now the police car goes to the lowest number beside it, again and again.'; }
      at += dt * 4.5;
      if (at < way.length - 1) return;
      done(); return false;
    });
  }
  function done() { el('told').innerHTML = `It found you in <b>${way.length - 1} steps</b>, and no other way through these streets is shorter.`; }
  small.tap(({ x, y }) => {
    // The nearest piece of road to the finger.
    const s = small.w / N; let best = null, bd = 1e9;
    for (let b = 0; b < M; b++) for (let a = 0; a < N; a++) if (road(a, b)) { const d = Math.hypot((a + 0.5) * s - x, (b + 0.5) * s - y); if (d < bd) { bd = d; best = [a, b]; } }
    park(best[0], best[1]);
  });
  const spots = [];
  for (let b = 0; b < M; b++) for (let a = 0; a < N; a++) if (road(a, b)) spots.push([a, b]);
  el('again').addEventListener('click', () => { let p; do p = pick(spots); while (field[p[1] * N + p[0]] < 5); park(p[0], p[1]); });
  let first = true;
  new IntersectionObserver((l) => { if (first && l[l.length - 1].isIntersecting) { first = false; park(9, 4); } }, { threshold: 0.6 }).observe(el('small'));

  /* ---------- The city of the game ---------- */
  const ROAD = 80, BLOCK = 200, PITCH = ROAD + BLOCK, NB = 7, WORLD = ROAD + NB * PITCH, CELL = 40, GN = WORLD / CELL, R = 13;
  const PLAYER = { acc: 420, max: 240, turn: 4.2, grip: 5.5 };
  const open = (x, y) => x >= 0 && y >= 0 && x < GN && y < GN && (x % 7 < 2 || y % 7 < 2);
  const cell = (v) => clamp(Math.floor(v / CELL), 0, GN - 1);
  let me, cops, goal, map, mine, t, since, mapAt, extra, live = false, brain = 'numbers', crash = 0, best = 0, puffs = [];
  function drive(c, aim, throttle, brake, dt, s) {
    if (aim !== null) { const d = wrap(aim - c.a); c.a += clamp(d, -s.turn * dt, s.turn * dt); }
    const co = Math.cos(c.a), si = Math.sin(c.a);
    let f = c.vx * co + c.vy * si, l = -c.vx * si + c.vy * co;
    if (throttle > 0) { if (f < s.max) f = Math.min(s.max, f + s.acc * throttle * dt); }
    else if (throttle < 0) f = Math.max(-90, f + s.acc * throttle * 0.6 * dt);
    else f -= f * 1.6 * dt;
    if (brake) f -= f * 3.5 * dt;
    if (f > s.max) f -= (f - s.max) * 4 * dt;
    l -= l * Math.min(1, s.grip * dt); // Low grip lets the car slide sideways a little.
    c.vx = f * co - l * si; c.vy = f * si + l * co;
    c.speed = Math.hypot(c.vx, c.vy);
    c.x += c.vx * dt; c.y += c.vy * dt;
  }
  // Pushes a car out of the houses. Returns how hard it hit.
  function bump(c) {
    let hit = 0;
    const lo = (v) => Math.floor((v - R - ROAD) / PITCH), hi = (v) => Math.floor((v + R - ROAD) / PITCH);
    for (let j = Math.max(0, lo(c.y)); j <= Math.min(NB - 1, hi(c.y)); j++) for (let i = Math.max(0, lo(c.x)); i <= Math.min(NB - 1, hi(c.x)); i++) {
      const bx = ROAD + i * PITCH, by = ROAD + j * PITCH, dx = c.x - clamp(c.x, bx, bx + BLOCK), dy = c.y - clamp(c.y, by, by + BLOCK), d = Math.hypot(dx, dy);
      if (d === 0) {
        const l = c.x - bx, r = bx + BLOCK - c.x, u = c.y - by, b = by + BLOCK - c.y, m = Math.min(l, r, u, b);
        if (m === l) c.x = bx - R; else if (m === r) c.x = bx + BLOCK + R; else if (m === u) c.y = by - R; else c.y = by + BLOCK + R;
        continue;
      }
      if (d >= R) continue;
      const nx = dx / d, ny = dy / d;
      c.x += nx * (R - d); c.y += ny * (R - d);
      const vn = c.vx * nx + c.vy * ny;
      if (vn < 0) { c.vx -= 1.4 * vn * nx; c.vy -= 1.4 * vn * ny; c.vx *= 0.9; c.vy *= 0.9; hit = Math.max(hit, -vn); }
    }
    if (c.x < R) { hit = Math.max(hit, -c.vx); c.x = R; c.vx = Math.abs(c.vx) * 0.4; }
    if (c.x > WORLD - R) { hit = Math.max(hit, c.vx); c.x = WORLD - R; c.vx = -Math.abs(c.vx) * 0.4; }
    if (c.y < R) { hit = Math.max(hit, -c.vy); c.y = R; c.vy = Math.abs(c.vy) * 0.4; }
    if (c.y > WORLD - R) { hit = Math.max(hit, c.vy); c.y = WORLD - R; c.vy = -Math.abs(c.vy) * 0.4; }
    return hit;
  }
  // The middle of the square two steps down the hill from where the car is.
  function downhill(c, f) {
    let cx = Math.floor(c.x / CELL), cy = Math.floor(c.y / CELL);
    for (let s = 0; s < 2; s++) {
      let low = open(cx, cy) ? f[cy * GN + cx] : 32767, bx = cx, by = cy;
      for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) if (open(nx, ny) && f[ny * GN + nx] < low) { low = f[ny * GN + nx]; bx = nx; by = ny; }
      cx = bx; cy = by;
    }
    return Math.atan2(cy * CELL + CELL / 2 - c.y, cx * CELL + CELL / 2 - c.x);
  }
  const wreck = (c, secs) => { c.wreck = secs; c.spin = (5 + Math.random() * 4) * (Math.random() < 0.5 ? -1 : 1); puffs.push({ x: c.x, y: c.y, t: 0 }); };
  function think(c, s, dt) {
    if (c.wreck > 0) { c.wreck = Math.max(0, c.wreck - dt); c.a += c.spin * dt; c.spin *= 1 - Math.min(1, 2 * dt); drive(c, null, 0, true, dt, s); bump(c); return; }
    const far = open(cell(c.x), cell(c.y)) ? map[cell(c.y) * GN + cell(c.x)] : 999;
    const aim = brain === 'straight' || (Math.hypot(me.x - c.x, me.y - c.y) < 150 && far <= 4) ? Math.atan2(me.y + me.vy * 0.25 - c.y, me.x + me.vx * 0.25 - c.x) : downhill(c, map);
    if (c.back > 0) { c.back -= dt; drive(c, null, -1, false, dt, s); }
    else {
      const turn = Math.abs(wrap(aim - c.a));
      drive(c, aim, turn > 1.1 ? 0.25 : 1, turn > 1.1 && c.speed > 110, dt, s);
      c.stuck = c.speed < 25 ? c.stuck + dt : 0;
      if (c.stuck > 1) { c.back = 0.6; c.stuck = 0; }
    }
    if (bump(c) > 175) wreck(c, 2.5);
  }
  const fresh = (x, y, a = 0) => ({ x, y, a, vx: 0, vy: 0, speed: 0, wreck: 0, spin: 0, stuck: 0, back: 0 });
  function addCop() {
    for (let i = 0; i < 300; i++) {
      const cx = Math.floor(Math.random() * GN), cy = Math.floor(Math.random() * GN);
      if (!open(cx, cy) || map[cy * GN + cx] < 24) continue;
      const x = cx * CELL + 20, y = cy * CELL + 20;
      cops.push(fresh(x, y, Math.atan2(me.y - y, me.x - x))); return;
    }
  }
  function ready() {
    me = fresh(PITCH * 3 + 40, PITCH * 4 + 40); cops = []; puffs = []; goal = null; mine = null; t = 0; since = 0; mapAt = 0; extra = 0; crash = 0;
    map = spread(GN, GN, open, cell(me.x), cell(me.y));
  }
  function step(dt) {
    t += dt;
    for (const p of puffs) p.t += dt;
    puffs = puffs.filter((p) => p.t < 0.5);
    // You: down your own hill, to the place you tapped. The game lets you steer. Here the car finds the way by itself.
    if (goal) {
      const left = Math.hypot(goal[0] - me.x, goal[1] - me.y), aim = left < 60 ? Math.atan2(goal[1] - me.y, goal[0] - me.x) : downhill(me, mine), turn = Math.abs(wrap(aim - me.a));
      if (left < 16 || (left < 40 && me.speed < 20)) { goal = null; drive(me, null, 0, true, dt, PLAYER); } else drive(me, aim, left < 90 && me.speed > 90 ? 0 : turn > 1.1 ? 0.3 : 1, turn > 1.1 && me.speed > 120, dt, PLAYER);
    } else drive(me, null, 0, true, dt, PLAYER);
    bump(me);
    if ((mapAt -= dt) <= 0) { map = spread(GN, GN, open, cell(me.x), cell(me.y)); mapAt = 0.2; }
    if (!live) return;
    since += dt;
    const want = Math.min(8, 1 + Math.floor(since / 15) + extra), s = { acc: 310, max: Math.min(255, 180 + since * 0.6), turn: 3, grip: 4 };
    if (cops.length < want) addCop();
    for (const c of cops) think(c, s, dt);
    for (let i = 0; i < cops.length; i++) for (let j = i + 1; j < cops.length; j++) { // Two that run into each other both spin out.
      const a = cops[i], b = cops[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= R * 2 || d === 0) continue;
      const nx = dx / d, ny = dy / d, push = (R * 2 - d) / 2, rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      if (rel > 0) { a.vx -= rel * nx; a.vy -= rel * ny; b.vx += rel * nx; b.vy += rel * ny; }
      if (rel > 120 && !a.wreck && !b.wreck) { wreck(a, 3); wreck(b, 3); crash++; }
    }
    if (since > 3 && cops.some((c) => !c.wreck && Math.hypot(c.x - me.x, c.y - me.y) < R * 2 - 2)) {
      live = false; best = Math.max(best, since); goal = null; me.vx = me.vy = 0;
      el('news').innerHTML = `Caught after <b>${num(since, 1)} seconds</b>, with ${cops.length} police car${cops.length > 1 ? 's' : ''} after you${crash ? ` and ${crash} crash${crash > 1 ? 'es' : ''}` : ''}.${best > since ? ` Your best here is ${num(best, 1)}.` : ''}`;
      el('start').textContent = 'Try again';
    } else el('news').innerHTML = `<b>${num(since, 0)} second${Math.round(since) === 1 ? '' : 's'}</b>, ${cops.length} police car${cops.length > 1 ? 's' : ''}. Tap a street that is far away from them.`;
  }
  // What stands on the blocks, only for the looks: a few shapes, the same every time.
  const HOUSES = [[[30, 30, 140, 140]], [[18, 22, 74, 156], [108, 22, 74, 156]], [[18, 18, 164, 76], [18, 106, 164, 76]], [[18, 18, 76, 76], [106, 18, 76, 76], [18, 106, 76, 76], [106, 106, 76, 76]], [[18, 18, 90, 90], [120, 18, 62, 164], [18, 120, 90, 62]], null];
  const kinds = Array.from({ length: NB * NB }, (_, i) => (i * 7 + Math.floor(i / 5) * 3) % 13 % 6);
  const city = stage(el('city'), 1, (g, w) => {
    const s = w / WORLD, small2 = w < 520;
    g.fillStyle = '#0a1026'; g.fillRect(0, 0, w, w);
    for (let y = 0; y < GN; y++) for (let x = 0; x < GN; x++) if (open(x, y)) { g.fillStyle = shade(map[y * GN + x], 62); g.fillRect(x * CELL * s, y * CELL * s, CELL * s + 0.6, CELL * s + 0.6); }
    for (let j = 0; j < NB; j++) for (let i = 0; i < NB; i++) {
      const bx = (ROAD + i * PITCH) * s, by = (ROAD + j * PITCH) * s, h = HOUSES[kinds[j * NB + i]];
      g.fillStyle = h ? '#131c40' : '#12382f'; g.beginPath(); g.roundRect(bx, by, BLOCK * s, BLOCK * s, 3); g.fill();
      if (h) for (const [x, y, a, b] of h) { g.fillStyle = 'rgba(0, 0, 0, .3)'; g.fillRect(bx + (x + 7) * s, by + (y + 7) * s, a * s, b * s); g.fillStyle = '#26345f'; g.fillRect(bx + x * s, by + y * s, a * s, b * s); }
      else for (const [x, y] of [[50, 50], [100, 38], [150, 60], [60, 110], [110, 100], [152, 140], [80, 158]]) { g.fillStyle = '#1f6b4c'; g.beginPath(); g.arc(bx + x * s, by + y * s, 17 * s, 0, 7); g.fill(); }
    }
    for (let j = 0; j <= NB; j++) for (let i = 0; i <= NB; i++) { const d = map[j * 7 * GN + i * 7]; text(g, String(d), (i * PITCH + 40) * s, (j * PITCH + 41) * s, { size: small2 ? 10 : 13, weight: 600, align: 'center', color: d < 24 ? '#050a1e' : 'rgba(232, 238, 255, .8)' }); }
    if (goal) { g.strokeStyle = C.gold; g.lineWidth = 2; g.beginPath(); g.arc(goal[0] * s, goal[1] * s, 8, 0, 7); g.stroke(); }
    const len = Math.max(small2 ? 15 : 19, 34 * s), flash = Math.floor(t * 6) % 2 === 0;
    for (const p of puffs) { g.fillStyle = `rgba(255, 190, 90, ${0.8 - p.t * 1.6})`; g.beginPath(); g.arc(p.x * s, p.y * s, 5 + p.t * 40, 0, 7); g.fill(); }
    for (const c of cops) car(g, c.x * s, c.y * s, c.a, len, c.wreck ? '#8b93ad' : '#f4f6ff', !c.wreck, flash);
    car(g, me.x * s, me.y * s, me.a, len, '#ff9a3d');
  });
  city.tap(({ x, y }) => {
    const k = WORLD / city.w, wx = clamp(x * k, 20, WORLD - 20), wy = clamp(y * k, 20, WORLD - 20);
    let near = null, bd = 1e9; // A tap on a house means the nearest street.
    for (let b = 0; b < GN; b++) for (let a = 0; a < GN; a++) if (open(a, b)) { const d = Math.hypot(a * CELL + 20 - wx, b * CELL + 20 - wy); if (d < bd) { bd = d; near = [a, b]; } }
    const mid = (v) => (v % 7 < 2 ? Math.floor(v / 7) * PITCH + ROAD / 2 : v * CELL + 20); // Along the middle of the road.
    goal = [mid(near[0]), mid(near[1])]; mine = spread(GN, GN, open, cell(goal[0]), cell(goal[1]));
    if (!city.step) city.play(step);
  });
  el('start').addEventListener('click', () => { ready(); live = true; el('start').textContent = 'Start again'; city.play(step); });
  el('more').addEventListener('click', () => { if (!live) { ready(); live = true; el('start').textContent = 'Start again'; } else extra++; city.play(step); });
  picks(el('brain'), (v) => { brain = v; });
  ready();
});
