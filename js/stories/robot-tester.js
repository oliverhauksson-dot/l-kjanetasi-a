/* The box in the story about the robot in Rhythm Jumper (stories/robot-tester.html). build(), step() and run() do the same
   as buildBar(), step() and runRef() in the game (js/games/rhythm.js), for the pieces that this box has. */
Story.story('robot-tester', (el) => {
  const { C, clamp, calm, stage, slider, text, dot, line } = Story;
  const BPM = 118, BEAT = 60 / BPM, V = 4 / BEAT, HJ = 2.4, PULL = 8 * HJ / (BEAT * BEAT), JUMP = 4 * HJ / BEAT, VMAX = 2.6 * JUMP, STEP = 1 / 240, PAD = 1.5, SNAP = 0.3, BUFFER = 0.1, COYOTE = 0.07;
  const PIECES = { s: 'one spike', d: 'two spikes', b: 'a block', p: 'a gap', u: 'a step up', n: 'a step down', '^': 'a jump pad', X: 'a saw', '.': 'nothing' }, PRESS = 'sdbpu', FROM = -5, TO = 24, HOME = 2;

  /* ---------- From text to a level ---------- */
  function build(bar) {
    const w = { solid: [], spikes: [], saws: [], pads: [], cues: [], wrong: null }; let floor;
    const lay = (x, h) => { floor = { x0: x, x1: Infinity, y0: h - 8, y1: h, h }; w.solid.push(floor); }, cut = (x, h, next = x) => { floor.x1 = Math.max(floor.x0, x); lay(next, h); };
    lay(-60, HOME);
    [...bar].forEach((c, x) => {
      const h = floor.h;
      if (c === 's') w.spikes.push({ x: x + 2, y: h });
      if (c === 'd') w.spikes.push({ x: x + 1.5, y: h }, { x: x + 2.5, y: h });
      if (c === 'b') w.solid.push({ x0: x + 3, x1: x + 4, y0: h, y1: h + 1, block: true });
      if (c === 'p') cut(x + 1, h, x + 4);
      if (c === 'u') cut(x + 3, h + 1);
      if (c === 'n') cut(x + 1, h - 1);
      if (c === '^') w.pads.push({ x, y: h });
      if (c === 'X') w.saws.push({ x: x + 2.5, y: h + 2.9, r: 0.55 });
      if (PRESS.includes(c)) w.cues.push(x);
      if (floor.h < 0 || floor.h > 5) w.wrong = w.wrong || { x, why: floor.h < 0 ? 'The floor goes too deep here.' : 'The floor goes too high here.' };
    });
    // Old pieces of floor first and the open one last, as in the game.
    w.solid = w.solid.filter((s) => s.x1 > s.x0 && s.x1 < Infinity).concat(w.solid.filter((s) => s.x1 === Infinity));
    return w;
  }
  const round = (cx, cy, r, x0, y0, x1, y1) => { const dx = clamp(cx, x0, x1) - cx, dy = clamp(cy, y0, y1) - cy; return dx * dx + dy * dy < r * r; };
  const TOOTH = [[0.2, 0.8, 0, 0.25], [0.32, 0.68, 0.25, 0.5], [0.43, 0.57, 0.5, 0.75]]; // A spike counts as three boxes on top of each other.
  // One step of the runner, 240 times a second.
  function step(p, w) {
    p.t += STEP; p.x += V * STEP; p.jumped = false;
    if (p.wait > 0) p.wait -= STEP;
    if ((p.ground || p.coyote > 0) && p.wait > 0) { p.vy = JUMP; p.ground = false; p.coyote = 0; p.wait = 0; p.jumped = true; }
    p.vy = clamp(p.vy - PULL * STEP, -VMAX, VMAX); p.y += p.vy * STEP; p.ground = false;
    const x0 = p.x + 0.06, x1 = p.x + 0.94;
    for (const s of w.solid) {
      if (x1 <= s.x0 || x0 >= s.x1 || p.y + 1 <= s.y0 || p.y >= s.y1) continue;
      if (p.y >= s.y1 - SNAP) { p.y = s.y1; if (p.vy <= 0) { p.vy = 0; p.ground = true; } } else { p.dead = 'ran into a wall'; return; }
    }
    if (p.ground) p.coyote = COYOTE; else p.coyote -= STEP;
    const hx0 = p.x + 0.18, hx1 = p.x + 0.82, hy0 = p.y + 0.15, hy1 = p.y + 0.85;
    for (const s of w.spikes) for (const [a, b, c, d] of TOOTH) if (hx1 > s.x + a && hx0 < s.x + b && hy1 > s.y + c && hy0 < s.y + d) { p.dead = 'hit a spike'; return; }
    for (const s of w.saws) if (round(s.x, s.y, s.r, hx0, hy0, hx1, hy1)) { p.dead = 'jumped into a saw'; return; }
    for (const s of w.pads) if (s !== p.pad && x1 > s.x + 0.1 && x0 < s.x + 0.9 && p.y + 1 > s.y && p.y < s.y + 0.35) { p.pad = s; p.ground = false; p.coyote = 0; p.vy = PAD * JUMP; }
    if (p.y < -5) p.dead = 'fell into the gap';
  }
  // The robot: presses at every place that asks for a jump, `late` seconds too late (or too early, below 0).
  function run(w, late = 0) {
    const p = { x: -16, y: HOME, vy: 0, ground: true, coyote: COYOTE, wait: 0, t: 0, dead: null, pad: null }, path = [], press = []; let k = 0, due = null, stuck = null;
    while (!p.dead && p.x < 32) {
      const next = (p.t + STEP - late) * V - 16;
      while (k < w.cues.length && w.cues[k] <= next) { p.wait = BUFFER; press.push({ x: p.x, y: p.y }); if (!p.ground && p.coyote <= 0) due = w.cues[k]; k++; }
      step(p, w);
      if (due !== null && p.jumped) due = null; else if (due !== null && p.wait <= 0) { if (stuck === null) stuck = due; due = null; }
      path.push([p.x, p.y]);
    }
    return { path, press, dead: p.dead, x: p.x, stuck, ok: !p.dead && stuck === null && !w.wrong };
  }

  /* ---------- The workshop ---------- */
  const bar = [...'d...b...X...^...'], told = el('told'); let tool = 's', world = null, robot = null, clock = 0, tries = 0, good = 0;
  const slots = bar.map((_, i) => { const b = document.createElement('button'); b.type = 'button'; b.addEventListener('click', () => { bar[i] = bar[i] === tool ? '.' : tool; change(i); }); el('slots').append(b); return b; });
  const tools = [...el('tools').querySelectorAll('button')];
  tools.forEach((b) => b.addEventListener('click', () => { tool = b.dataset.v; tools.forEach((o) => o.setAttribute('aria-pressed', String(o === b))); }));
  const place = (x) => clamp(Math.floor(x) + 1, 1, 16);
  function tell(extra = '') {
    const n = world.cues.length, ms = Math.round(late.value), jumps = `${n} jump${n === 1 ? '' : 's'}`; let s;
    if (world.wrong) s = `<b>That can't be built.</b> ${world.wrong.why}`;
    else if (robot.dead) s = `<b>Crash${robot.x < 16 ? ` at place ${place(robot.x)}` : ' right behind the bar'}.</b> The robot ${robot.dead}. The game would never use this bar.`;
    else if (robot.stuck !== null) s = `<b>The robot gets stuck.</b> At place ${robot.stuck + 1} it should jump, but it is still in the air.`;
    else s = `<b>The robot gets through${n ? ` with ${jumps}` : ''}.</b> This bar could go into the game.`;
    if (ms && robot.dead) s = `<b>${Math.abs(ms)} milliseconds ${ms > 0 ? 'late' : 'early'} is too much here.</b> The robot ${robot.dead}.`;
    else if (ms && robot.ok) s = `<b>Still fine.</b> The robot presses ${Math.abs(ms)} milliseconds too ${ms > 0 ? 'late' : 'early'} and gets through all the same.`;
    told.innerHTML = s + extra;
  }
  function change(i, extra) {
    slots.forEach((b, k) => { b.textContent = bar[k] === '.' ? '' : bar[k]; b.classList.toggle('full', bar[k] !== '.'); b.setAttribute('aria-label', `Place ${k + 1}: ${PIECES[bar[k]]}`); });
    world = build(bar); robot = run(world, late.value / 1000); tell(extra);
    clock = i === undefined ? 0 : Math.max(0, (i - 5 - FROM) / V); hurt = 0; view.draw();
    if (calm.matches) view.draw(); else view.play(move);
  }
  let hurt = 0;
  const view = stage(el('level'), (w) => (w < 520 ? 0.5 : 0.42), (g, w, h) => {
    const u = w / (TO - FROM), X = (x) => (x - FROM) * u, base = h - 1.5 * u - (w < 520 ? 24 : 16), Y = (y) => base - (y - HOME + 1) * u + u; // One tile is u wide.
    for (let x = 0; x <= 16; x++) line(g, [[X(x), 0], [X(x), h - 18]], x % 4 ? 'rgba(126, 170, 255, .07)' : 'rgba(126, 170, 255, .24)', 1);
    for (let k = 0; k < 4; k++) text(g, (k ? '' : 'beat ') + (k + 1), X(k * 4 + 2), h - 9, { size: w < 520 ? 11 : 12, align: 'center' });
    for (const s of world.solid) {
      const a = X(Math.max(FROM, s.x0)), b = X(Math.min(TO, s.x1)); if (b <= a) continue;
      if (s.block) { g.fillStyle = '#2a4590'; g.fillRect(a, Y(s.y1), b - a, u); g.strokeStyle = C.cyan; g.lineWidth = 2; g.strokeRect(a + 1, Y(s.y1) + 1, b - a - 2, u - 2); continue; }
      g.fillStyle = '#13214b'; g.fillRect(a, Y(s.h), b - a, h - 18 - Y(s.h)); g.fillStyle = C.cyan; g.fillRect(a, Y(s.h), b - a, 2.5);
    }
    bar.forEach((c, x) => { if (c !== '.') text(g, c, X(x + 0.5), h - 28, { size: w < 520 ? 12 : 15, weight: 600, align: 'center', color: C.ink, halo: '#13214b' }); }); // The letter itself, at its place.
    for (const s of world.spikes) { g.fillStyle = C.red; g.beginPath(); g.moveTo(X(s.x + 0.08), Y(s.y)); g.lineTo(X(s.x + 0.5), Y(s.y + 0.9)); g.lineTo(X(s.x + 0.92), Y(s.y)); g.closePath(); g.fill(); }
    for (const s of world.pads) { g.fillStyle = C.gold; g.fillRect(X(s.x + 0.1), Y(s.y + 0.28), u * 0.8, u * 0.28); }
    for (const s of world.saws) { const r = s.r * u * 1.12, a = clock * 5; g.fillStyle = '#b9c4e6'; g.beginPath(); for (let k = 0; k < 20; k++) { const q = k % 2 ? r : r * 0.74; g.lineTo(X(s.x) + Math.cos(a + k * Math.PI / 10) * q, Y(s.y) + Math.sin(a + k * Math.PI / 10) * q); } g.closePath(); g.fill(); dot(g, X(s.x), Y(s.y), r * 0.3, '#0b1026'); }
    const mid = (p) => [X(p[0] + 0.5), Y(p[1] + 0.5)], seen = robot.path.filter((p, i) => i % 6 === 0 && p[0] > FROM && p[0] < TO).map(mid);
    line(g, seen, robot.dead ? 'rgba(255, 123, 139, .85)' : 'rgba(243, 207, 124, .8)', 2, [1, 6]);
    for (const p of robot.press) if (p.x > FROM) { const [x] = mid([p.x, p.y]); dot(g, x, Y(p.y) , 3.5, C.gold); g.strokeStyle = C.gold; g.lineWidth = 1.5; g.beginPath(); g.arc(x, Y(p.y), 7, 0, 7); g.stroke(); }
    if (robot.dead && robot.x < TO) { const [x, y] = mid([robot.x, robot.y || robot.path[robot.path.length - 1][1]]), r = u * 0.75; for (const q of [[[-1, -1], [1, 1]], [[-1, 1], [1, -1]]]) line(g, q.map(([a, b]) => [x + a * r, y + b * r]), '#fff', 3.5); }
    // The robot itself.
    const i = Math.min(robot.path.length - 1, Math.max(0, Math.round((clock + (FROM + 16) / V) / STEP))), [x, y] = mid(robot.path[i]), s = u * 0.94, air = i > 0 && i < robot.path.length - 1 && Math.abs(robot.path[i][1] - robot.path[i - 1][1]) > 1e-6;
    g.save(); g.translate(x, y); if (hurt) { g.globalAlpha = Math.max(0, 1 - hurt); g.scale(1 + hurt, 1 + hurt); }
    g.fillStyle = C.ink; g.beginPath(); if (g.roundRect) g.roundRect(-s / 2, -s / 2, s, s, s * 0.22); else g.rect(-s / 2, -s / 2, s, s); g.fill();
    g.fillStyle = hurt ? C.red : C.blue; g.fillRect(-s * 0.18, -s * 0.2, s * 0.16, s * (air ? 0.3 : 0.24)); g.fillRect(s * 0.16, -s * 0.2, s * 0.16, s * (air ? 0.3 : 0.24)); g.fillRect(-s * 0.16, s * 0.18, s * 0.46, s * 0.08);
    line(g, [[0, -s / 2], [0, -s * 0.78]], C.ink, 2); dot(g, 0, -s * 0.8, Math.max(2, s * 0.1), C.gold); g.restore();
  });
  function move(dt) {
    const end = robot.dead ? (robot.path.length * STEP - (FROM + 16) / V) : (TO - FROM) / V;
    if (clock < end) clock = Math.min(end, clock + dt); else { hurt += dt * (robot.dead ? 1.6 : 0); clock += robot.dead ? 0 : dt; if (hurt > 1.5 || clock > end + 0.3) { clock = 0; hurt = 0; } }
  }
  const late = slider(el('late'), (v) => (v ? `${Math.abs(v)} ms too ${v > 0 ? 'late' : 'early'}` : 'on time'), () => change());
  el('dice').addEventListener('click', () => {
    late.value = 0;
    do for (let i = 0; i < 16; i++) bar[i] = i % 2 === 0 && Math.random() < 0.5 ? 'sdbpun^X'[Math.floor(Math.random() * 8)] : '.'; while (bar.every((c) => c === '.'));
    const w = build(bar), r = run(w); tries++; if (r.ok) good++;
    change(undefined, ` Random bars so far: ${good} of ${tries} could be played.`);
  });
  el('clear').addEventListener('click', () => { bar.fill('.'); late.value = 0; change(); });
  change();
  window.Story.robot = { build, run }; // For the check that compares this robot with the one in the game.
});
