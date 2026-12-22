/* Zombie Detention: the missions. Each one is a list of jobs, with a loudspeaker that tells you what to do, markers in the
   school and a small map in the corner. In mission 2 the gears, the place you start and the place where the helicopter lands
   are new every time. game.js calls tick() on every step and draw() on every picture; g holds what it shares with us. */
function createMission(g) {
  const $ = (id) => document.getElementById(id), { W, S, MAP, ROOMS, LIFT, GW, GH, CELL, solid, dist, cell, far, roomAt } = g;
  const YELLOW = [1, .72, .08], GREEN = [.25, 1, .35], RED = [1, .16, .10], CSS = new Map([[YELLOW, '#ffc21a'], [GREEN, '#5cf06b'], [RED, '#ff5546']]), TAU = Math.PI * 2;
  const SAY = { // The same words as in the recordings (lines.json next to the sound scripts).
    start: 'Attention please. One person is still in detention. That is you.', keys: 'The school is full of zombies. Get the keys from the teachers\' room.',
    fuses: 'You have the keys. But the front door has no power. Find three fuses.', box: 'Very good. Now take the fuses to the power box, in the library.',
    hold: 'Power is coming back. Please stay close to the box. And stay alive.', cook: 'Power is back. Warning. The head cook is awake. And very angry.',
    run: 'The head cook is gone. The front door is open. Run to the exit!', end: 'Detention is over. Have a nice day.', ten: 'Ten seconds.',
    nuke: 'Attention please. The army will nuke this school in four minutes. Please leave by the roof.', gears: 'The lift is broken. Find six gears. They are hidden in the school. And two zombies took one.',
    lift: 'That was the last gear. Now take them to the lift, in the hallway.', wait: 'The lift is coming. Please wait here. And do not get eaten.', doors: 'The lift is here. Get in.',
    roof: 'A helicopter is on the way. Stay alive for sixty seconds.', heli: 'The helicopter is here. Get in now!', bye: 'Goodbye. And no running in the hallway.', two: 'Two minutes left.', one: 'One minute left.',
    waves: 'Welcome to after school club. The zombies come in waves. Good luck.', boss: 'Warning. The head cook is coming.', well: 'Well done. Here comes the next class.',
  };
  // A free spot on the floor, as close as possible to this place in a room.
  function spot(name, lx, lz) {
    const o = ROOMS.find((r) => r.name === name), x0 = o.x + lx, z0 = o.z + lz; let best = 1e9, p = { x: x0, z: z0 };
    for (let j = 1; j < GH - 1; j++) for (let i = 1; i < GW - 1; i++) { const x = MAP.x0 + (i + .5) * CELL, z = MAP.z0 + (j + .5) * CELL, d = (x - x0) ** 2 + (z - z0) ** 2; if (d >= best || Math.abs(x - o.x) > o.X || Math.abs(z - o.z) > o.Y) continue; let free = true; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (solid[(j + b) * GW + i + a]) free = false; if (free) { best = d; p = { x, z }; } }
    return p;
  }
  function anywhere(o, edge = 1.2) { // A random free spot in this room, with some space around it and not in a doorway.
    for (let k = 0; k < 400; k++) { const x = o.x + (Math.random() * 2 - 1) * (o.X - edge), z = o.z + (Math.random() * 2 - 1) * (o.Y - edge), c = cell(x, z); let free = true; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (solid[c + b * GW + a]) free = false; if (free) return { x: MAP.x0 + (c % GW + .5) * CELL, z: MAP.z0 + (Math.floor(c / GW) + .5) * CELL }; }
    return spot(o.name, 0, 0);
  }
  const library = ROOMS.find((r) => r.name === 'library'), kitchen = ROOMS.find((r) => r.name === 'canteen'), hall = ROOMS.find((r) => r.name === 'hall'), roof = ROOMS.find((r) => r.open);
  const AT = { keys: spot('lounge', 3.4, 2.2), fuses: [spot('art', -.6, .4), spot('lab', 4.4, 1.6), spot('classroom', 4.2, 2.2)], box: spot('library', -6.7, .2), boss: { x: kitchen.x, z: kitchen.z - 3 }, exit: { x: hall.x + hall.X - 1, z: hall.z + hall.dark.find((d) => d[0] > 0)[1] }, lift: { x: LIFT.x, z: LIFT.z + 1.0 }, up: { x: roof.x + roof.lift[0], z: roof.z + roof.lift[1] + 1.1 }, gears: [], pad: null };
  W.props.power.position.set(library.x - library.X + .16, 0, AT.box.z); W.props.power.rotation.y = Math.PI / 2; W.props.power.visible = true;
  W.props.lift.position.set(LIFT.x, 0, LIFT.z); W.props.lift.visible = W.props.door0.visible = W.props.door1.visible = true;

  let on = false, n = -1, heat = 0, got = [], held = 0, pull = 0, fails = 0, left = 0, boss = null, calls = 0, warned = false, goalText = '', check = null, tries = 0, voice = [], voiceT = 0, card = 0, done = false, route = [], bend = 0, seen = 0, STEPS = [], which = 0, clock = null, open = 0, scene = 0, bird = null, said = {};
  const tint = (c, s) => `<b style="color:${c}">${s}</b>`, y = (s) => tint('#ffc21a', s), gr = (s) => tint('#5cf06b', s), re = (s) => tint('#ff6a5c', s);
  const away = (p) => Math.hypot(g.me.x - p.x, g.me.z - p.z);
  const DETENTION = [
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
  // Mission 2. The clock runs until you are on the roof.
  const thief = () => AT.gears.some((p, i) => !got[i] && p.z0 && !p.z0.sleep && away(p) < 9);
  function thieves() { AT.gears.forEach((p, i) => { if (i < 4 || got[i] || p.loose) return; const z = g.spawn(i === 4 ? 'coach' : 'cook', [p.home.x, p.home.z], { hp: i === 4 ? 2.4 : 1.7 }); z.sleep = true; z.keep = true; p.z0 = z; }); }
  const found = () => got.filter(Boolean).length, UP = 5; // From job number 5 on you are on the roof.
  const ROOF = [
    { heat: () => 7 + found() * 6, say: ['nuke', 'gears'], goal: () => (thief() ? `Slime the ${re('zombie')} that has a ${gr('gear')}` : `Find the ${gr('gears')}: ${found()} of 6`),
      marks: () => AT.gears.map((p, i) => ({ p, i })).filter((o) => !got[o.i]).map(({ p, i }) => { // Until you are in the room, you only know which room it is.
        if (p.z0) return { x: p.x, z: p.z, c: YELLOW, r: 0, y: 3.2, thief: 1 }; const here = p.loose || (Math.abs(g.me.x - p.o.x) < p.o.X + .6 && Math.abs(g.me.z - p.o.z) < p.o.Y + .6); return here ? { x: p.x, z: p.z, c: GREEN, r: .8, y: 1.9 } : { ...p.mid, c: GREEN, r: 0, y: 2.2, room: p.o }; }),
      tick: () => { // Every gear makes the crowd bigger, and wakes up a few zombies close by. Two gears are carried by a zombie, which drops them.
        for (const p of AT.gears) if (p.z0) { p.x = p.z0.x; p.z = p.z0.z; if (p.z0.dead) { p.z0 = null; p.loose = true; } }
        const i = AT.gears.findIndex((p, k) => !got[k] && !p.z0 && away(p) < 1); if (i < 0) return false; got[i] = true; const c = found(); S.play('gear', { vol: 1 }); g.ring(AT.gears[i], [1, .75, .15], 2.6); g.heal(12); for (let k = 0; k < 1 + c / 2; k++) g.spawn(k % 2 ? 'walkB' : 'walkA'); check = { x: g.me.x, z: g.me.z }; return c === 6;
      } },
    { heat: 32, say: ['lift'], goal: () => `Take the gears to the ${y('lift')} in the ${y('hallway')}`, marks: () => [{ ...AT.lift, c: YELLOW, r: 1.1, y: 2.9 }], tick: () => away(AT.lift) < 1.3 },
    { heat: 36, say: [], goal: () => (away(AT.lift) < 1.6 ? `Stay here while you put the ${gr('gears')} in` : `Go back to the ${y('lift')}`), marks: () => [{ ...AT.lift, c: YELLOW, r: 1.5, y: 2.9 }], bar: () => ['Gears', pull / 4, '#5cf06b'],
      tick: (dt) => { if (away(AT.lift) > 1.6) return false; const was = Math.floor(pull / .66); if ((pull += dt) < 4) { if (Math.floor(pull / .66) !== was) S.play('gear', { vol: .5 }); return false; } S.play('power', { vol: 1 }); g.ring(AT.lift, [1, .8, .2], 7); return true; } },
    { heat: 37, say: ['wait'], goal: () => 'Stay alive until the lift comes', marks: () => [{ ...AT.lift, c: YELLOW, r: 0, y: 2.9 }], bar: () => ['Lift', held / 20, '#ffc21a'], tick: (dt) => { if ((held += dt) < 20) return false; S.play('ding', { vol: 1 }); S.play('slide', { x: LIFT.x, z: LIFT.z }); return true; } },
    { heat: 37, say: ['doors'], goal: () => `Get in the ${gr('lift')}`, marks: () => [{ ...AT.lift, c: GREEN, r: 1, y: 2.9 }], tick: () => { if (away(AT.lift) > 1.05) return false; g.travel(AT.up, true); S.play('ding', { vol: 1 }); return true; } },
    { heat: () => 33 + (60 - left) * .42, say: ['roof'], goal: () => (bird ? `The helicopter is coming. Get close to the ${gr('H')}` : 'Stay alive until the helicopter comes'), marks: () => (bird ? [{ ...AT.pad, c: GREEN, r: 2.2, y: 3.2 }] : []),
      tick: (dt) => { const was = left; left -= dt; if (left < 15 && !bird) bird = { t: 0 }; if (left < 10 && Math.ceil(left) !== Math.ceil(was) && left > 0) S.play('tick', { vol: .7 }); return left <= 0; } },
    { heat: 52, say: ['heli'], goal: () => `Get in the ${gr('helicopter')}`, marks: () => [{ ...AT.pad, c: GREEN, r: 2.2, y: 4.2 }], tick: () => { if (away(AT.pad) > 1.9) return false; scene = .001; g.board(); say('bye'); return true; } },
  ];
  const MISSIONS = [null, { steps: DETENTION, name: 'Get out of detention' }, { steps: ROOF, name: 'Get to the roof' }];
  const hot = (s) => (typeof s.heat === 'function' ? s.heat() : s.heat);

  // ---------- the loudspeaker
  function say(id) { voice.push(id); }
  function speak(dt) {
    if ((voiceT -= dt) > 0) return; if (!voice.length) { if (seen) { seen = 0; $('say').hidden = true; } return; }
    const id = voice.shift(); voiceT = Math.max(1.6, S.length('say_' + id)) + .25; seen = 1; S.play('say_' + id, { vol: .85, vary: 0, group: 'speaker' }); $('sayText').textContent = SAY[id]; $('say').hidden = false;
  }

  // ---------- going from job to job
  function enter(k) {
    n = k; const s = STEPS[k]; pull = 0; if (k === 3) held = 0; if (which === 1) { if (k === 4) boss = null; if (k === 5) { left = 40; warned = false; } } else { if (k === UP) { left = 60; bird = null; AT.pad = pad(); } if (k === 6) bird = { t: 99 }; }
    voice = [...s.say]; voiceT = Math.min(voiceT, k ? .7 : 1.4); check = { x: g.me.x, z: g.me.z };
  }
  const pad = () => { const [x, z] = roof.pads[Math.floor(Math.random() * roof.pads.length)]; return { x: roof.x + x, z: roof.z + z }; };
  function deal() { // Six of the eight rooms get a gear, and you start in any room but the hallway.
    const l = ROOMS.filter((o) => !o.open).map((o) => [Math.random(), o]).sort((a, b) => a[0] - b[0]).map((o) => o[1]); AT.gears = l.slice(0, 6).map((o) => { const p = anywhere(o); return { ...p, home: p, o, mid: spot(o.name, 0, 0) }; }); return anywhere(l.filter((o) => o !== hall)[Math.floor(Math.random() * 7)], 2);
  }
  function start(k) { which = k; STEPS = MISSIONS[k].steps; on = true; done = false; tries = 0; fails = 0; heat = 0; got = []; held = 0; boss = null; route = []; voiceT = 0; bird = null; scene = 0; open = 0; said = {}; clock = k === 2 ? 240 : null; if (k === 2) thieves(); enter(0); card = 4.2; $('cardNo').textContent = 'Mission ' + k; $('cardName').textContent = MISSIONS[k].name; $('card').hidden = false; }
  function stop() { on = false; boss = null; bird = null; scene = 0; open = 0; clock = null; S.loop('heli', 0); W.fly(null); voice = []; voiceT = 0; seen = 0; route = []; for (const id of ['say', 'goal', 'task', 'left', 'card']) $(id).hidden = true; for (let i = 0; i < 6; i++) W.mark(i, null); W.point(0, 0, 0, null); goalText = ''; }
  function again() { tries++; fails++; const s = STEPS[n]; heat = hot(s) * .4; if (clock !== null && n < UP) { clock = Math.max(clock, 75 + 40 * (n ? 0 : 6 - found())); for (const k in said) if (clock > +k) delete said[k]; } // There is always enough time left to make it.
    $('card').hidden = true; card = 0; seen = 0; $('say').hidden = true; voiceT = 0; const c = check; enter(n); check = c; return c; }
  function back() { if (which === 2 && n === 0) thieves(); } // After a second try has cleared the school. // Back to where this job started.
  function tick(dt) {
    if (!on || done) return; if (scene) return leave(dt); const s = STEPS[n], want = hot(s) * Math.max(.4, 1 - .15 * fails); heat += Math.sign(want - heat) * Math.min(Math.abs(want - heat), dt * 1.4); // Every failed try makes the next one a little calmer.
    speak(dt); if (card > 0 && (card -= dt) <= 0) $('card').hidden = true;
    open += ((which === 2 && n === 4 ? 1 : 0) - open) * Math.min(1, dt * 3); if (bird) { bird.t += dt; hover(dt); }
    if (clock !== null && n < UP) { const was = clock; clock -= dt; for (const [at, id] of [[120, 'two'], [60, 'one']]) if (clock < at && !said[at]) { said[at] = 1; S.play('siren', { vol: .8 }); if (was > at - 5) say(id); } if (clock < 10 && Math.ceil(clock) !== Math.ceil(was)) S.play('tick', { vol: .8 }); if (clock <= 0) { clock = 0; W.U.white.value = 1; S.play('boom', { vol: 1.2 }); g.fail('The nuke went off before you got to the roof.'); return; } }
    if (!s.tick(dt)) return; if (scene) return; if (n === STEPS.length - 1) { done = true; S.play('passed', { vol: 1 }); say('end'); g.passed(tries); return; }
    S.play('goal', { vol: .9 }); g.heal(35); fails = 0; enter(n + 1);
  }

  // ---------- the helicopter: it comes in from the evening sun, lands on one of the three circles and takes you away
  const ease = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
  function hover(dt) {
    const p = AT.pad, k = ease(bird.t / 14.4), a = 1 - k, x = p.x + a * 25, z = p.z - a * 15, y = 8.5 * Math.pow(a, .7) * (1 - .35 * a) + .02 * Math.sin(bird.t * 2.3), go = Math.atan2(25, -15), end = -.5, d = go + Math.PI + (end - go - Math.PI) * ease((bird.t - 8) / 6);
    bird.at = { x, y, z, dir: d, pitch: -.24 * Math.min(1, a * 4), roll: .05 * Math.sin(bird.t * 1.1) * Math.min(1, a * 5 + .15) }; S.loop('heli', .20 + .75 * k); if (y < 4) g.wind(p, dt, 1 - y / 4);
  }
  function leave(dt) { // Up and away. Then the nuke goes off behind you.
    scene += dt; speak(dt); const p = AT.pad, k = scene < .7 ? 0 : (scene - .7) / 3.2; bird.at = { x: p.x - 9 * k * k, y: 7.5 * k * k * (3 - 2 * Math.min(1, k)) + .02, z: p.z - 10 * k * k * k, dir: -.5 + .9 * ease(k), pitch: -.30 * Math.min(1, k * 2), roll: .12 * ease(k) }; S.loop('heli', .95 - .6 * Math.min(1, k)); if (k < .5) g.wind(p, dt, 1 - k * 2);
    if (scene > 4.0) { done = true; W.U.white.value = 1; S.play('boom', { vol: 1.3 }); S.loop('heli', 0); S.play('passed', { vol: 1 }); W.fly(null); $('say').hidden = true; g.passed(tries); }
  }

  // ---------- the way there
  function find() { // From the marker back to you, always one step closer. The flow field already knows every distance.
    const m = STEPS[n].marks(); let t = null, d = 1e9; for (const p of m) { const f = far(p.x, p.z); if (f < d) { d = f; t = p; } } route = []; if (!t || d > 900) return;
    let c = cell(t.x, t.z); route.push([t.x, t.z]);
    for (let k = 0; k < 500 && dist[c] > 1; k++) { const i = c % GW, j = (c - i) / GW; let best = dist[c], to = -1; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, z = j + b; if (x < 0 || z < 0 || x >= GW || z >= GH) continue; const e = z * GW + x; if (solid[e] || (a && b && (solid[j * GW + x] || solid[z * GW + i]))) continue; if (dist[e] < best) { best = dist[e]; to = e; } } if (to < 0) break; c = to; route.push([MAP.x0 + (c % GW + .5) * CELL, MAP.z0 + (Math.floor(c / GW) + .5) * CELL]); }
  }

  // ---------- the small map
  let K = 5.2; const map = $('map'), pen = map.getContext('2d'), PLAN = document.createElement('canvas'), SIDES = [false, true].map((up) => { const l = ROOMS.filter((o) => !!o.open === up); return { x0: Math.min(...l.map((o) => o.x - o.X)) - .6, x1: Math.max(...l.map((o) => o.x + o.X)) + .6, z0: Math.min(...l.map((o) => o.z - o.Y)) - .6, z1: Math.max(...l.map((o) => o.z + o.Y)) + .6, l }; }); let mapT = 0, dots = 0, side = SIDES[0];
  function plan(d) { // The rooms are drawn once.
    dots = d; const k = K * d, L = side.l; PLAN.width = Math.ceil((side.x1 - side.x0) * k); PLAN.height = Math.ceil((side.z1 - side.z0) * k); const p = PLAN.getContext('2d'); p.scale(k, k); p.translate(-side.x0, -side.z0);
    for (const o of L) { p.fillStyle = '#c9d6db'; p.fillRect(o.x - o.X - .3, o.z - o.Y - .3, o.X * 2 + .6, o.Y * 2 + .6); } for (const o of L) { p.fillStyle = '#26363f'; p.fillRect(o.x - o.X, o.z - o.Y, o.X * 2, o.Y * 2); }
    p.fillStyle = '#26363f'; for (const o of L) { const { x, z, X, Y, doors: q } = o; for (const v of q.north) p.fillRect(x + v - .85, z - Y - .7, 1.7, .8); for (const v of q.west) p.fillRect(x - X - .7, z + v - .85, .8, 1.7); for (const v of q.east) p.fillRect(x + X - .1, z + v - .85, .8, 1.7); }
    p.fillStyle = '#3b505b'; for (const o of L) for (const [a, b, w, h, r] of o.obst) { p.save(); p.translate(o.x + a, o.z + b); p.rotate(-r); p.fillRect(-w, -h, w * 2, h * 2); p.restore(); }
  }
  function drawMap(zs, milk) {
    const d = Math.min(2, window.devicePixelRatio || 1), w = map.clientWidth, h = map.clientHeight; if (!w) return; const now = SIDES[W.onRoof ? 1 : 0]; if (d !== dots || now !== side) { side = now; K = W.onRoof ? 8 : 5.2; plan(d); } if (map.width !== Math.round(w * d)) { map.width = Math.round(w * d); map.height = Math.round(h * d); }
    const mid = (a, b, half, v) => (b - a < half * 2 - 6 ? (a + b) / 2 : Math.max(a + half - 3, Math.min(b - half + 3, v))), cx = mid(side.x0, side.x1, w / 2 / K, g.me.x), cz = mid(side.z0, side.z1, h / 2 / K, g.me.z), X = (x) => w / 2 + (x - cx) * K, Z = (z) => h / 2 + (z - cz) * K;
    pen.setTransform(d, 0, 0, d, 0, 0); pen.clearRect(0, 0, w, h); pen.drawImage(PLAN, X(side.x0), Z(side.z0), PLAN.width / d, PLAN.height / d);
    const dot = (x, z, r, c) => { pen.fillStyle = c; pen.beginPath(); pen.arc(X(x), Z(z), r, 0, TAU); pen.fill(); };
    const m = on && !done && !scene ? STEPS[n].marks() : [...(g.aims?.() || [])];
    if (on && route.length > 2 && m.length) { pen.strokeStyle = CSS.get(m[0].c); pen.lineWidth = 3; pen.lineJoin = pen.lineCap = 'round'; pen.beginPath(); route.forEach(([x, z], i) => pen[i ? 'lineTo' : 'moveTo'](X(x), Z(z))); pen.lineTo(X(g.me.x), Z(g.me.z)); pen.stroke(); }
    for (const i of milk) dot(i.x, i.z, 2.4, '#7fd4ff'); for (const z of zs) if (!z.dead && Math.hypot(z.x - g.me.x, z.z - g.me.z) < 15) dot(z.x, z.z, z.kind === 'boss' ? 6 : 2.3, '#ff5546');
    for (const p of m) { if (p.c === RED) continue; if (p.room) { const o = p.room; pen.fillStyle = '#5cf06b59'; pen.strokeStyle = '#5cf06b'; pen.lineWidth = 1.5; pen.fillRect(X(o.x - o.X), Z(o.z - o.Y), o.X * 2 * K, o.Y * 2 * K); pen.strokeRect(X(o.x - o.X), Z(o.z - o.Y), o.X * 2 * K, o.Y * 2 * K); continue; } const x = Math.max(9, Math.min(w - 9, X(p.x))), z = Math.max(9, Math.min(h - 9, Z(p.z))); pen.fillStyle = '#0a1118'; pen.beginPath(); pen.arc(x, z, 7.5, 0, TAU); pen.fill(); pen.fillStyle = CSS.get(p.c); pen.beginPath(); pen.arc(x, z, 5.6, 0, TAU); pen.fill(); }
    pen.save(); pen.translate(X(g.me.x), Z(g.me.z)); pen.rotate(-g.me.dir); pen.fillStyle = '#fff'; pen.strokeStyle = '#0a1118'; pen.lineWidth = 2; pen.beginPath(); pen.moveTo(0, -8.5); pen.lineTo(6, 6.5); pen.lineTo(0, 3); pen.lineTo(-6, 6.5); pen.closePath(); pen.stroke(); pen.fill(); pen.restore();
  }

  // ---------- one picture
  function draw(dt, zs, items, time) {
    const live = on && !done, P = W.props, spin = time * 1.4; P.keys.visible = live && which === 1 && n === 0; if (P.keys.visible) { P.keys.position.set(AT.keys.x, .85 + Math.sin(time * 2.4) * .07, AT.keys.z); P.keys.rotation.set(.9, spin, 0, 'YXZ'); P.keys.scale.setScalar(1.25); W.quad(W.glow, AT.keys.x, .85, AT.keys.z, .8, .3, ...GREEN); }
    AT.fuses.forEach((p, i) => { const f = P['fuse' + i]; f.visible = live && which === 1 && n === 1 && !got[i]; if (f.visible) { f.position.set(p.x, .8 + Math.sin(time * 2.4 + i) * .07, p.z); f.rotation.set(.5, spin + i, 0, 'YXZ'); f.scale.setScalar(1.35); W.quad(W.glow, p.x, .8, p.z, .75, .3, ...GREEN); } });
    for (let i = 0; i < 6; i++) { const f = P['gear' + i], p = AT.gears[i]; f.visible = live && which === 2 && !W.onRoof && ((n === 0 && !got[i]) || (n === 2 && pull < .66 * (i + 1))); if (!f.visible) continue; if (n === 0) { const up = p.z0 ? 2.35 * p.z0.size : .95; f.position.set(p.x, up + Math.sin(time * 2.4 + i) * .08, p.z); f.rotation.set(1.2, spin + i, 0, 'YXZ'); f.scale.setScalar(1.7); W.quad(W.glow, p.x, up, p.z, .95, .4, 1, .72, .15); } else { const a = time * 1.6 + i * 1.047; f.position.set(g.me.x + Math.cos(a) * .9, 1.3, g.me.z + Math.sin(a) * .9); f.rotation.set(1.2, a, 0, 'YXZ'); f.scale.setScalar(1.1); } }
    for (const k of ['lift', 'door0', 'door1', 'power']) P[k].visible = !W.onRoof; for (const [k, s] of [['door0', -1], ['door1', 1]]) { P[k].position.set(LIFT.x + s * (.425 + .40 * open), 0, LIFT.z + .02); P[k].scale.x = 1 - open * .93; } if (open > .05) { W.quad(W.glow, LIFT.x, 1.3, LIFT.z + .1, 1.5, .5 * open, 1, .8, .5); W.quad(W.rings, LIFT.x, .03, LIFT.z + 1.1, 1.3, .5 * open, 1, .8, .5); }
    W.fly(live && bird ? bird.at : null); if (live && bird?.at) { const b = bird.at, on1 = Math.sin(time * 9) > .5; W.quad(W.blob, b.x + b.y * .8, .02, b.z - b.y * .15, 2.6 + b.y * .15, Math.max(0, .5 - b.y * .06)); if (on1) W.quad(W.glow, b.x, b.y + 2.2, b.z, .5, .9, 1, .15, .1); if (!scene) W.quad(W.rings, AT.pad.x, .03, AT.pad.z, 2.4 + .3 * Math.sin(time * 5), .5, .7, 1, .8); }
    const m = live && !scene ? (g.aims?.() || STEPS[n].marks()) : g.aims?.() || []; if (m.length > 3) m.sort((a, b) => away(a) - away(b)); for (let i = 0; i < 6; i++) W.mark(i, m[i] || null);
    if (live && !scene) { // The floor arrow turns towards a point a few steps ahead on the way there.
      const l = route.length, p = l > 7 ? route[Math.max(0, l - 7)] : null; if (p && m[0] && far(m[0].x, m[0].z) > 0) { const want = Math.atan2(-(p[0] - g.me.x), -(p[1] - g.me.z)); let q = (want - bend) % TAU; if (q > Math.PI) q -= TAU; if (q < -Math.PI) q += TAU; bend += q * Math.min(1, dt * 9); W.point(g.me.x - Math.sin(bend) * 1.15, g.me.z - Math.cos(bend) * 1.15, bend, m[0].c); } else W.point(0, 0, 0, null);
      const s = STEPS[n], html = s.goal(); if (html !== goalText) { goalText = html; const e = $('goal'); e.innerHTML = html; e.hidden = false; e.classList.remove('new'); void e.offsetWidth; e.classList.add('new'); }
      const b = s.bar?.(); $('task').hidden = !b; if (b) { $('taskName').textContent = b[0]; $('taskBar').style.transform = `scaleX(${b[1].toFixed(3)})`; $('taskBar').style.background = b[2]; } $('left').hidden = n !== 5; if (n === 5) $('left').textContent = Math.max(0, Math.ceil(left));
    } else { W.point(0, 0, 0, null); if (scene) $('goal').hidden = $('left').hidden = $('task').hidden = true; }
    if ((mapT -= dt) <= 0) { mapT = .08; drawMap(zs, items); }
  }
  return { start, stop, tick, draw, find, again, say, get on() { return on; }, get heat() { return heat; }, get step() { return n; }, get exit() { return on && which === 1 && n === 5 ? AT.exit : null; }, get which() { return which; }, get clock() { return n < UP ? clock : null; }, get scene() { return scene; }, get up() { return on && which === 2 && n >= UP; }, get left() { return left; }, get bird() { return bird?.at; }, deal, anywhere, speak, hush() { voice = []; voiceT = 0; seen = 0; $('say').hidden = true; }, AT, get STEPS() { return STEPS; }, enter, back, get state() { return { n, got, held, left, boss, done, tries }; } };
}
