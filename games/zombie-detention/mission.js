/* Zombie Detention: the mission. Five jobs in a row, a loudspeaker that tells you what to do, markers in the school and a
   small map in the corner. game.js calls tick() on every step and draw() on every picture; g holds what it shares with us. */
function createMission(g) {
  const $ = (id) => document.getElementById(id), { W, S, MAP, ROOMS, GW, GH, CELL, solid, dist, cell, far, roomAt } = g;
  const YELLOW = [1, .72, .08], GREEN = [.25, 1, .35], RED = [1, .16, .10], CSS = new Map([[YELLOW, '#ffc21a'], [GREEN, '#5cf06b'], [RED, '#ff5546']]), TAU = Math.PI * 2;
  const SAY = { // The same words as in the recordings (lines.json next to the sound scripts).
    start: 'Attention please. One person is still in detention. That is you.', keys: 'The school is full of zombies. Get the keys from the teachers\' room.',
    fuses: 'You have the keys. But the front door has no power. Find three fuses.', box: 'Very good. Now take the fuses to the power box, in the library.',
    hold: 'Power is coming back. Please stay close to the box. And stay alive.', cook: 'Power is back. Warning. The head cook is awake. And very angry.',
    run: 'The head cook is gone. The front door is open. Run to the exit!', end: 'Detention is over. Have a nice day.', ten: 'Ten seconds.',
  };
  // A free spot on the floor, as close as possible to this place in a room.
  function spot(name, lx, lz) {
    const o = ROOMS.find((r) => r.name === name), x0 = o.x + lx, z0 = o.z + lz; let best = 1e9, p = { x: x0, z: z0 };
    for (let j = 1; j < GH - 1; j++) for (let i = 1; i < GW - 1; i++) { const x = MAP.x0 + (i + .5) * CELL, z = MAP.z0 + (j + .5) * CELL, d = (x - x0) ** 2 + (z - z0) ** 2; if (d >= best || Math.abs(x - o.x) > o.X || Math.abs(z - o.z) > o.Y) continue; let free = true; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (solid[(j + b) * GW + i + a]) free = false; if (free) { best = d; p = { x, z }; } }
    return p;
  }
  const library = ROOMS.find((r) => r.name === 'library'), kitchen = ROOMS.find((r) => r.name === 'canteen'), hall = ROOMS.find((r) => r.name === 'hall');
  const AT = { keys: spot('lounge', 3.4, 2.2), fuses: [spot('art', -.6, .4), spot('lab', 4.4, 1.6), spot('classroom', 4.2, 2.2)], box: spot('library', -6.7, .2), boss: { x: kitchen.x, z: kitchen.z - 3 }, exit: { x: hall.x + hall.X - 1, z: hall.z + hall.dark.find((d) => d[0] > 0)[1] } };
  W.props.power.position.set(library.x - library.X + .16, 0, AT.box.z); W.props.power.rotation.y = Math.PI / 2; W.props.power.visible = true;

  let on = false, n = -1, heat = 0, got = [], held = 0, pull = 0, fails = 0, left = 0, boss = null, calls = 0, warned = false, goalText = '', check = null, tries = 0, voice = [], voiceT = 0, card = 0, done = false, route = [], bend = 0, seen = 0;
  const tint = (c, s) => `<b style="color:${c}">${s}</b>`, y = (s) => tint('#ffc21a', s), gr = (s) => tint('#5cf06b', s), re = (s) => tint('#ff6a5c', s);
  const away = (p) => Math.hypot(g.me.x - p.x, g.me.z - p.z);
  const STEPS = [
    { heat: 5, say: ['start', 'keys'], goal: () => `Get the ${gr('keys')} from the ${y('teachers\' room')}`, marks: () => [{ ...AT.keys, c: GREEN, r: .75, y: 1.9 }], tick: () => { if (away(AT.keys) > .95) return false; S.play('pick'); return true; } },
    { heat: 18, say: ['fuses'], goal: () => (pull > 0 ? `Stay here while you pull out the ${gr('fuse')}` : `Find the ${gr('fuses')}: ${got.filter(Boolean).length} of 3`), marks: () => AT.fuses.filter((p, i) => !got[i]).map((p) => ({ ...p, c: GREEN, r: 1.25, y: 1.9 })), bar: () => pull > 0 && ['Fuse', pull / 3, '#5cf06b'],
      tick: (dt) => { // Each fuse takes three seconds to pull out, and the noise wakes a few zombies up.
        const i = AT.fuses.findIndex((p, k) => !got[k] && away(p) < 1.3); if (i < 0) { pull = 0; return false; } if (!pull) for (let k = 0; k < 3; k++) g.spawn(k % 2 ? 'walkB' : 'walkA'); if ((pull += dt) < 3) return false;
        pull = 0; got[i] = true; S.play('pick'); g.ring(AT.fuses[i], [.3, 1, .4], 2.4); const c = got.filter(Boolean).length; if (c < 3) { S.play('goal', { vol: .5 }); g.heal(15); check = { ...AT.fuses[i] }; } return c === 3; // A new try starts at the last fuse.
      } },
    { heat: 26, say: ['box'], goal: () => `Take the fuses to the ${y('power box')} in the ${y('library')}`, marks: () => [{ ...AT.box, c: YELLOW, r: 1.1, y: 2.5 }], tick: () => away(AT.box) < 1.25 },
    { heat: 40, say: ['hold'], goal: () => (away(AT.box) < 3.3 ? `Stay by the ${y('power box')} until the power is back` : `Go back to the ${y('power box')}`), marks: () => [{ ...AT.box, c: YELLOW, r: 3.3, y: 2.5 }], bar: () => ['Power', held / 24, '#ffc21a'], tick: (dt) => { if (away(AT.box) < 3.3) held += dt; if (held < 24) return false; S.play('power', { vol: 1 }); g.ring(AT.box, [1, .8, .2], 9); return true; } },
    { heat: 20, say: ['cook'], goal: () => (boss ? `Slime the ${re('head cook')}` : `Go to the ${y('canteen')}`), marks: () => [boss ? { x: boss.x, z: boss.z, c: RED, r: 0, y: 3.5 } : { x: AT.boss.x, z: AT.boss.z + 2, c: YELLOW, r: 1.3, y: 2.2 }], bar: () => boss && ['Head cook', Math.max(0, boss.hp / boss.full), '#ff5546'],
      tick: () => {
        if (!boss) { if (Math.abs(g.me.x - kitchen.x) < kitchen.X && Math.abs(g.me.z - kitchen.z) < kitchen.Y) { boss = g.spawn('boss', [AT.boss.x, AT.boss.z]); boss.hp *= Math.max(.5, 1 - .15 * fails); boss.full = boss.hp; calls = 0; S.play('cook', { vol: 1.2, rate: .7 }); W.cam.shake = .25; } return false; }
        const h = boss.hp / boss.full; if (calls < 2 && h < [.66, .33][calls]) { calls++; boss.v *= 1.15; boss.mad = 1.5; S.play('cook', { x: boss.x, z: boss.z, vol: 1.3, rate: .75 }); W.cam.shake = .2; g.ring(boss, [1, .3, .1], 7); for (let i = 0; i < 5; i++) g.spawn(i % 2 ? 'walkA' : 'walkB'); }
        return !!boss.dead;
      } },
    { heat: 60, say: ['run'], goal: () => `Run to the ${gr('exit')} before the door locks`, marks: () => [{ ...AT.exit, c: GREEN, r: 1.1, y: 2.3 }], tick: (dt) => { const was = left; left -= dt; if (left < 10.6 && !warned) { warned = true; say('ten'); } if (left < 10 && Math.ceil(left) !== Math.ceil(was)) S.play('tick', { vol: .8 }); if (left <= 0) { left = 0; g.fail('The door locked before you got out.'); return false; } return away(AT.exit) < 1.35; } },
  ];

  // ---------- the loudspeaker
  function say(id) { voice.push(id); }
  function speak(dt) {
    if ((voiceT -= dt) > 0) return; if (!voice.length) { if (seen) { seen = 0; $('say').hidden = true; } return; }
    const id = voice.shift(); voiceT = Math.max(1.6, S.length('say_' + id)) + .25; seen = 1; S.play('say_' + id, { vol: .85, vary: 0, group: 'speaker' }); $('sayText').textContent = SAY[id]; $('say').hidden = false;
  }

  // ---------- going from job to job
  function enter(k) {
    n = k; const s = STEPS[k]; pull = 0; if (k === 3) held = 0; if (k === 4) boss = null; if (k === 5) { left = 40; warned = false; }
    voice = [...s.say]; voiceT = Math.min(voiceT, k ? .7 : 1.4); check = { x: g.me.x, z: g.me.z };
  }
  function start() { on = true; done = false; tries = 0; fails = 0; heat = 0; got = []; held = 0; boss = null; route = []; voiceT = 0; enter(0); card = 4.2; $('card').hidden = false; }
  function stop() { on = false; boss = null; voice = []; voiceT = 0; seen = 0; route = []; for (const id of ['say', 'goal', 'task', 'left', 'card']) $(id).hidden = true; for (let i = 0; i < 3; i++) W.mark(i, null); W.point(0, 0, 0, null); goalText = ''; }
  function again() { tries++; fails++; const s = STEPS[n]; heat = s.heat * .4; $('card').hidden = true; card = 0; seen = 0; $('say').hidden = true; voiceT = 0; const c = check; enter(n); check = c; return c; } // Back to where this job started.
  function tick(dt) {
    if (!on || done) return; const s = STEPS[n], want = s.heat * Math.max(.4, 1 - .15 * fails); heat += Math.sign(want - heat) * Math.min(Math.abs(want - heat), dt * 1.4); // Every failed try makes the next one a little calmer.
    speak(dt); if (card > 0 && (card -= dt) <= 0) $('card').hidden = true;
    if (!s.tick(dt)) return; if (n === STEPS.length - 1) { done = true; S.play('passed', { vol: 1 }); say('end'); g.passed(tries); return; }
    S.play('goal', { vol: .9 }); g.heal(35); fails = 0; enter(n + 1);
  }

  // ---------- the way there
  function find() { // From the marker back to you, always one step closer. The flow field already knows every distance.
    const m = STEPS[n].marks(); let t = null, d = 1e9; for (const p of m) { const f = far(p.x, p.z); if (f < d) { d = f; t = p; } } route = []; if (!t || d > 900) return;
    let c = cell(t.x, t.z); route.push([t.x, t.z]);
    for (let k = 0; k < 500 && dist[c] > 1; k++) { const i = c % GW, j = (c - i) / GW; let best = dist[c], to = -1; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, z = j + b; if (x < 0 || z < 0 || x >= GW || z >= GH) continue; const e = z * GW + x; if (solid[e] || (a && b && (solid[j * GW + x] || solid[z * GW + i]))) continue; if (dist[e] < best) { best = dist[e]; to = e; } } if (to < 0) break; c = to; route.push([MAP.x0 + (c % GW + .5) * CELL, MAP.z0 + (Math.floor(c / GW) + .5) * CELL]); }
  }

  // ---------- the small map
  const map = $('map'), pen = map.getContext('2d'), K = 5.2, PLAN = document.createElement('canvas'); let mapT = 0, dots = 0;
  function plan(d) { // The rooms are drawn once.
    dots = d; const k = K * d; PLAN.width = Math.ceil((MAP.x1 - MAP.x0) * k); PLAN.height = Math.ceil((MAP.z1 - MAP.z0) * k); const p = PLAN.getContext('2d'); p.scale(k, k); p.translate(-MAP.x0, -MAP.z0);
    for (const o of ROOMS) { p.fillStyle = '#c9d6db'; p.fillRect(o.x - o.X - .3, o.z - o.Y - .3, o.X * 2 + .6, o.Y * 2 + .6); } for (const o of ROOMS) { p.fillStyle = '#26363f'; p.fillRect(o.x - o.X, o.z - o.Y, o.X * 2, o.Y * 2); }
    p.fillStyle = '#26363f'; for (const o of ROOMS) { const { x, z, X, Y, doors: q } = o; for (const v of q.north) p.fillRect(x + v - .85, z - Y - .7, 1.7, .8); for (const v of q.west) p.fillRect(x - X - .7, z + v - .85, .8, 1.7); for (const v of q.east) p.fillRect(x + X - .1, z + v - .85, .8, 1.7); }
    p.fillStyle = '#3b505b'; for (const o of ROOMS) for (const [a, b, w, h, r] of o.obst) { p.save(); p.translate(o.x + a, o.z + b); p.rotate(-r); p.fillRect(-w, -h, w * 2, h * 2); p.restore(); }
  }
  function drawMap(zs, milk) {
    const d = Math.min(2, window.devicePixelRatio || 1), w = map.clientWidth, h = map.clientHeight; if (!w) return; if (d !== dots) plan(d); if (map.width !== Math.round(w * d)) { map.width = Math.round(w * d); map.height = Math.round(h * d); }
    const cx = Math.max(MAP.x0 + w / 2 / K - 3, Math.min(MAP.x1 - w / 2 / K + 3, g.me.x)), cz = Math.max(MAP.z0 + h / 2 / K - 3, Math.min(MAP.z1 - h / 2 / K + 3, g.me.z)), X = (x) => w / 2 + (x - cx) * K, Z = (z) => h / 2 + (z - cz) * K;
    pen.setTransform(d, 0, 0, d, 0, 0); pen.clearRect(0, 0, w, h); pen.drawImage(PLAN, X(MAP.x0), Z(MAP.z0), PLAN.width / d, PLAN.height / d);
    const dot = (x, z, r, c) => { pen.fillStyle = c; pen.beginPath(); pen.arc(X(x), Z(z), r, 0, TAU); pen.fill(); };
    const m = on && !done ? STEPS[n].marks() : [];
    if (route.length > 2 && m.length) { pen.strokeStyle = CSS.get(m[0].c); pen.lineWidth = 3; pen.lineJoin = pen.lineCap = 'round'; pen.beginPath(); route.forEach(([x, z], i) => pen[i ? 'lineTo' : 'moveTo'](X(x), Z(z))); pen.lineTo(X(g.me.x), Z(g.me.z)); pen.stroke(); }
    for (const i of milk) dot(i.x, i.z, 2.4, '#7fd4ff'); for (const z of zs) if (!z.dead && Math.hypot(z.x - g.me.x, z.z - g.me.z) < 15) dot(z.x, z.z, z.kind === 'boss' ? 6 : 2.3, '#ff5546');
    for (const p of m) { if (p.c === RED) continue; const x = Math.max(9, Math.min(w - 9, X(p.x))), z = Math.max(9, Math.min(h - 9, Z(p.z))); pen.fillStyle = '#0a1118'; pen.beginPath(); pen.arc(x, z, 7.5, 0, TAU); pen.fill(); pen.fillStyle = CSS.get(p.c); pen.beginPath(); pen.arc(x, z, 5.6, 0, TAU); pen.fill(); }
    pen.save(); pen.translate(X(g.me.x), Z(g.me.z)); pen.rotate(-g.me.dir); pen.fillStyle = '#fff'; pen.strokeStyle = '#0a1118'; pen.lineWidth = 2; pen.beginPath(); pen.moveTo(0, -8.5); pen.lineTo(6, 6.5); pen.lineTo(0, 3); pen.lineTo(-6, 6.5); pen.closePath(); pen.stroke(); pen.fill(); pen.restore();
  }

  // ---------- one picture
  function draw(dt, zs, items, time) {
    const live = on && !done, P = W.props, spin = time * 1.4; P.keys.visible = live && n === 0; if (P.keys.visible) { P.keys.position.set(AT.keys.x, .85 + Math.sin(time * 2.4) * .07, AT.keys.z); P.keys.rotation.set(.9, spin, 0, 'YXZ'); P.keys.scale.setScalar(1.25); W.quad(W.glow, AT.keys.x, .85, AT.keys.z, .8, .3, ...GREEN); }
    AT.fuses.forEach((p, i) => { const f = P['fuse' + i]; f.visible = live && n === 1 && !got[i]; if (f.visible) { f.position.set(p.x, .8 + Math.sin(time * 2.4 + i) * .07, p.z); f.rotation.set(.5, spin + i, 0, 'YXZ'); f.scale.setScalar(1.35); W.quad(W.glow, p.x, .8, p.z, .75, .3, ...GREEN); } });
    const m = live ? STEPS[n].marks() : []; for (let i = 0; i < 3; i++) W.mark(i, m[i] || null);
    if (live) { // The floor arrow turns towards a point a few steps ahead on the way there.
      const l = route.length, p = l > 7 ? route[Math.max(0, l - 7)] : null; if (p && m[0] && far(m[0].x, m[0].z) > 0) { const want = Math.atan2(-(p[0] - g.me.x), -(p[1] - g.me.z)); let q = (want - bend) % TAU; if (q > Math.PI) q -= TAU; if (q < -Math.PI) q += TAU; bend += q * Math.min(1, dt * 9); W.point(g.me.x - Math.sin(bend) * 1.15, g.me.z - Math.cos(bend) * 1.15, bend, m[0].c); } else W.point(0, 0, 0, null);
      const s = STEPS[n], html = s.goal(); if (html !== goalText) { goalText = html; const e = $('goal'); e.innerHTML = html; e.hidden = false; e.classList.remove('new'); void e.offsetWidth; e.classList.add('new'); }
      const b = s.bar?.(); $('task').hidden = !b; if (b) { $('taskName').textContent = b[0]; $('taskBar').style.transform = `scaleX(${b[1].toFixed(3)})`; $('taskBar').style.background = b[2]; } $('left').hidden = n !== 5; if (n === 5) $('left').textContent = Math.ceil(left);
    } else W.point(0, 0, 0, null);
    if ((mapT -= dt) <= 0) { mapT = .08; drawMap(zs, items); }
  }
  return { start, stop, tick, draw, find, again, say, get on() { return on; }, get heat() { return heat; }, get step() { return n; }, get exit() { return on && n === 5 ? AT.exit : null; }, AT, STEPS, enter, get state() { return { n, got, held, left, boss, done, tries }; } };
}
