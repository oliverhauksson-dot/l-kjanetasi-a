/* Zombie Gridlock: one day. Find six gears before the clock runs out, take the lift up the tower, hold the roof for six minutes
   and get into the helicopter. Kills give points, points give levels, and every level gives a card. */
function createRules(G) {
  const { $, W, S, PLAN, ROOF, CITY, TOP, START, clamp, rnd, any, clock, screen } = G, D = {}, C = createCards(new Proxy({}, { get: (_, k) => (k === 'D' ? D : G[k]) }));
  const TIME = 18 * 60, HOLD = 6 * 60, NEED = 6, LIFT = { x: PLAN.lift.x, z: PLAN.lift.z + .9 }, PAD = { x: ROOF.x, z: ROOF.z };
  const save = { day: 1, keep: {}, out: 0, done: {}, best: 0, ...(() => { try { return JSON.parse(localStorage.getItem('gridlock:save') || '{}'); } catch { return {}; } })() }, store = () => { try { localStorage.setItem('gridlock:save', JSON.stringify(save)); } catch { /* Not saved, still works. */ } };
  let R = { on: false, level: 1, xp: 0 };
  for (const k of ['heli', 'rotor', 'tailr']) if (window.GRIDLOCK_PARTS[k]) W.stock(k, 1);

  // ---------- the radio and big words on the screen
  let sayT = 0, bigT = 0;
  D.say = (text, voice, len) => { $('say').hidden = false; $('say').classList.toggle('radio', !!voice); $('sayText').textContent = text; sayT = len || (voice ? Math.max(3.2, S.length('r_' + voice) + .8) : 2.6); if (voice) S.play('r_' + voice, { vol: 1.1, group: 'speaker' }); };
  const big = (title, text = '', len = 3.4) => { $('big').hidden = false; $('bigT').textContent = title; $('bigS').textContent = text; bigT = len; $('big').style.animation = 'none'; void $('big').offsetWidth; $('big').style.animation = ''; };

  // ---------- a new day
  // Two gears lie in the city at a time, in random places. Pick one up and another turns up somewhere else, far from you. The giant brings the last one.
  let spots = []; const GROUND = NEED - 1;
  function hide() {
    if (!spots.length) { CITY.flow(START.x, START.z); spots = PLAN.gears.map(([x, z, where], i) => ({ ...CITY.freeNear(x, z), where, i })).filter((g) => CITY.far(g.x, g.z) < 1e4); G.flow(); }
    const me = G.me, used = new Set(R.gears.map((g) => g.i)), ok = (far, apart) => spots.filter((p) => !used.has(p.i) && Math.hypot(p.x - me.x, p.z - me.z) > far && R.gears.every((g) => g.got || Math.hypot(p.x - g.x, p.z - g.z) > apart) && !W.sees(p.x, p.z, 1.3)); const l = [[34, 40], [26, 25], [20, 10], [12, 0]].map((a) => ok(...a)).find((q) => q.length) || spots; R.gears.push({ ...any(l), a: rnd(0, 6) }); R.made++;
  }
  D.start = (o = {}) => {
    S.start(); G.reset(); for (const b of G.barrels()) b.zone = CITY; R = { on: true, phase: 'city', left: TIME, hold: HOLD, have: 0, gears: [], made: 0, hint: 0, level: 1, xp: 0, wait: 0, waitT: 0, redraws: 3, touched: false, guns: false, spawn: 2.4, rush: !!o.rush, giant: null, giants: 0, stand: 0, said: {}, day: save.day, bird: null }; D.R = R;
    hide(); hide(); C.reset(save.keep); if (save.keep.lunch) G.me.kits = 1; G.me.hp = G.me.max; G.flow(); W.cam.x = G.me.x; W.cam.z = G.me.z; const spots = [[-26.5, 9.6], [26, -13.6], [40.4, 19.8], [-41.8, -18.4], [-6.8, 31], [14.6, -30.6]].map(([x, z]) => CITY.freeNear(x, z)); for (const p of spots.sort(() => Math.random() - .5).slice(0, 4)) G.items().push({ kind: 'kit', ...p, t: 0, stays: true });
    for (let i = 0; i < 5; i++) G.spawn(i % 2 ? 'z1' : 'z2'); document.body.classList.toggle('rush', R.rush); fadeIn(); S.play('siren', { vol: .5 }); big('Day ' + R.day, R.rush ? 'Rush hour' : 'Kill zombies, level up, find 6 gears'); setTimeout(() => { if (R.on && R.phase === 'city' && R.have === 0) D.say('The last lift out needs six gears. You have eighteen minutes.', 'start'); }, 2600); G.resume();
  };
  const fadeIn = () => { const f = $('fade'); f.hidden = false; f.style.animation = 'none'; void f.offsetWidth; f.style.animation = ''; clearTimeout(fadeIn.t); fadeIn.t = setTimeout(() => { f.hidden = true; }, 1300); };

  // ---------- points, levels and cards
  const need = (n) => 42 + 26 * n + 1.5 * n * n; D.redraws = 3; Object.defineProperties(D, { level: { get: () => R.level }, redraws: { get: () => R.redraws, set: (v) => { R.redraws = v; } }, short: { get: () => (R.phase === 'city' ? NEED - R.have : 0) } });
  D.xp = (n) => { if (!R.on || G.me.dead) return; R.xp += n * G.st.perk.xp; while (R.xp >= need(R.level)) { R.xp -= need(R.level); R.level++; if (!R.wait) R.waitT = .3; R.wait++; } };
  function cards() { G.letGo(); C.deal(); drawCards(); S.play('level', { vol: .9 }); screen('cards'); $('hand').querySelector('button')?.focus({ preventScroll: true }); }
  function drawCards() { $('cLevel').textContent = 'Level ' + (R.level - R.wait + 1); $('hand').innerHTML = C.html(); for (const b of $('hand').children) b.onclick = () => choose(+b.dataset.i); $('redraw').disabled = R.redraws < 1; $('redrawN').textContent = R.redraws; $('hand').classList.remove('in'); void $('hand').offsetWidth; $('hand').classList.add('in'); }
  function choose(i) { const c = C.three[i]; if (!c || G.mode !== 'cards') return; if (c.gun || c.brief) R.guns = true; C.take(c); if (c.keep) { save.keep[c.id] = (save.keep[c.id] || 0) + 1; store(); } S.play('card', { vol: 1 }); next(); }
  function next() { R.wait--; if (R.wait > 0) { C.deal(); drawCards(); S.play('level', { vol: .7 }); } else G.resume(); }
  function redraw() { if (R.redraws < 1 || G.mode !== 'cards') return; R.redraws--; R.touched = true; C.deal(C.three.map((c) => c.id)); drawCards(); S.play('swap'); }
  function skip() { if (G.mode !== 'cards') return; R.touched = true; S.play('swap'); next(); }
  $('redraw').onclick = redraw; $('skip').onclick = skip;
  D.cardKey = (k) => { if (/^(Digit|Numpad)[123]$/.test(k)) choose(+k.slice(-1) - 1); else if (k === 'KeyR') redraw(); else if (k === 'KeyX') skip(); };
  D.wild = (n) => { const l = []; for (let i = 0; i < n; i++) { const c = C.random(); C.take(c); if (c.keep) { save.keep[c.id] = (save.keep[c.id] || 0) + 1; store(); } l.push(c.name); } D.say('Wild card: ' + l.join(' and ') + '.', null, 4); };
  D.give = (id, secs = 0) => { const me = G.me; if (secs) { if (!(me.gunT > 0)) me.back = me.gun; me.gunT = secs; } else { me.gunT = 0; me.back = id; } me.gun = id; me.cool = .2; S.play('swap', { vol: .9 }); };
  D.refill = () => { for (const [x, z] of PLAN.barrels) { const b = G.barrels().find((o) => o.x === x && o.z === z); if (b && b.gone && Math.hypot(x - G.me.x, z - G.me.z) > 3) { b.gone = false; b.hp = 30; } } if (R.phase !== 'city') roofBarrels(); };
  D.free = () => got();

  // ---------- gears
  const WORDS = [, ['One gear. Five to go.', 'g1'], ['Two gears. Four to go.', 'g2'], ['Three gears. Halfway there.', 'g3'], ['Four gears. Something big just picked one up. Take it back.', 'g4'], ['Five gears. Only one left.', 'g5'], ['Six gears. Get to the lift at the tower.', 'g6']];
  function got() { R.have++; R.hint = 0; G.st.score += 250; S.play('gear', { vol: 1 }); G.ring(G.me.x, G.me.z, 2.4, [1, .7, .15], .6); setTimeout(() => D.say(...WORDS[Math.min(6, R.have)]), 350); $('count').classList.remove('new'); void $('count').offsetWidth; $('count').classList.add('new'); if (R.have >= 4 && !R.giant && R.phase === 'city' && R.have < NEED) R.giantIn = 5; if (R.have >= NEED) big('The lift works', 'Get to Harrow Heights'); else if (R.made < GROUND && R.gears.filter((g) => !g.got).length < 2) hide(); G.hud(true); }
  function giant(o = {}) { const z = G.spawn('giant', o.at || null, { hp: (1 + R.giants * .25) * (R.rush ? 1.3 : 1) }); if (!z) return false; R.giants++; R.giant = z; z.gear = !!o.gear; S.play('cook', { vol: 1.5, rate: .6 }); big(o.gear ? 'It has a gear' : 'Another big one', o.gear ? 'Take it back' : '', 2.8); return true; }
  D.killed = (z) => { if (z === R.giant || z.kind === 'giant') { if (z.gear) R.gears.push({ ...CITY.freeNear(z.x, z.z), a: 0, where: 'where the giant fell' }); if (z === R.giant) R.giantDead = true; } };

  // ---------- how many zombies, and which
  function crowd(dt) {
    const Q = G.quality, min = (TIME - R.left) / 60, up = R.phase !== 'city', heat = up ? 10 + (HOLD - R.hold) / 60 * 1.9 : min * 1.15 + R.have * .7, wild = R.rush ? 1.7 : 1, cap = Math.min(Q.cap, (up ? 13 + heat * 1.25 : 11 + heat * 1.75) * wild); D.heat = heat; if ((R.spawn -= dt) > 0 || G.zs.length >= cap || R.quiet) return;
    R.spawn = Math.max(up ? .34 : .20, (up ? 1.35 : 1.15) - heat * .046) * rnd(.6, 1.4) / wild; const q = Math.random(), fast = clamp((heat - 2) * .028, 0, .26), fat = clamp((heat - 4.5) * .018, 0, .14), kind = q < fast ? 'z3' : q < fast + fat ? 'z4' : q < (1 + fast + fat) / 2 ? 'z1' : 'z2'; G.spawn(kind, null, { hp: 1 + heat * .032, v: 1 + heat * .008, bite: 1 + heat * .012 });
  }

  // ---------- the roof
  const roofBarrels = () => { const l = G.barrels(); for (const [x, z] of ROOF.barrels) { const p = { x: x + ROOF.x, z: z + ROOF.z }, b = l.find((o) => o.x === p.x && o.z === p.z); if (b) { b.gone = false; b.hp = 30; } else l.push({ ...p, hp: 30, r: rnd(0, 6), zone: TOP }); } };
  function up() { R.phase = 'roof'; R.hold = HOLD; R.spawn = 3; R.giant = null; G.travel(true, ROOF.x - 7.6, ROOF.z - 3.6); roofBarrels(); fadeIn(); S.play('ding', { vol: .9 }); big('The roof', 'Stay alive for 6 minutes'); setTimeout(() => { if (R.on) D.say('Hold the roof. The helicopter needs six minutes.', 'roof'); }, 1700); for (const t of ['kit']) drop(t); }
  const drop = (kind) => { for (let i = 0; i < 40; i++) { const x = ROOF.x + rnd(-9, 9), z = ROOF.z + rnd(-6, 6); if (TOP.open(x, z)) { G.items().push({ kind, x, z, t: 0, stays: true }); return; } } };
  function roof(dt) {
    const b = R.hold; R.hold = Math.max(0, R.hold - dt); const at = (t) => b > t && R.hold <= t; for (const t of [290, 215, 140, 60]) if (at(t)) { drop('kit'); D.say('Medkit on the roof.'); } for (const t of [235, 95]) if (at(t)) R.giantIn = .1; if (at(180)) { D.say('Three minutes. Keep going.', 'half'); roofBarrels(); } if (at(60)) D.say('One minute. I can see the tower.', 'one');
    if (R.hold <= 0) { R.phase = 'heli'; R.quiet = true; R.bird = { x: PAD.x + 26, y: 24, z: PAD.z - 20, dir: 0, t: 0, down: 0 }; D.say('Coming in. Clear the pad and jump in.', 'heli'); big('The helicopter is here', 'Get in'); }
  }
  function bird(dt) { // It comes in from the side, sinks down on the pad and waits for you.
    const b = R.bird, t = (b.t += dt), k = clamp(t / 7.5, 0, 1), e = 1 - (1 - k) ** 3; if (R.phase === 'heli') { b.x = PAD.x + 26 * (1 - e); b.z = PAD.z - 20 * (1 - e); b.y = 24 * (1 - e) * .75 + clamp(1 - (t - 6) / 3.5, 0, 1) * 5.2 * k; b.dir = 2.2 - .9 * e; b.roll = .22 * (1 - e); b.pitch = -.12 * (1 - e); b.down = t > 9.5 ? 1 : 0; const w = clamp(1 - b.y / 12, 0, 1); S.loop('heli', .5 + .4 * w);
      for (const z of G.zs) { const dx = z.x - PAD.x, dz = z.z - PAD.z, d = Math.hypot(dx, dz) || 1; if (d < 5) { z.kx += dx / d * 24 * w * dt; z.kz += dz / d * 24 * w * dt; } } if (Math.random() < w * dt * 60) { const a = rnd(0, 6.28), v = rnd(4, 9) * w; G.puff(b.x + Math.cos(a) * 1.6, .12, b.z + Math.sin(a) * 1.6, Math.cos(a) * v, .3, Math.sin(a) * v, rnd(.3, .6), rnd(.5, 1), .16 * w, [.5, .5, .55], 3); }
      if (b.down && !G.me.dead && Math.hypot(G.me.x - b.x, G.me.z - b.z) < 2.5) { R.phase = 'fly'; b.t = 0; G.me.gone = true; document.body.classList.add('gone'); G.me.vx = G.me.vz = 0; S.play('ding'); D.say('Got you. Hold on.', 'bye'); }
    } else { b.y = 7 * Math.max(0, t - .5) ** 1.35 * .34; b.x = PAD.x - Math.max(0, t - 1.6) ** 2 * 1.0; b.z = PAD.z - Math.max(0, t - 1.6) ** 2 * .3; b.pitch = -clamp(t - 1.6, 0, 1) * .16; b.dir = 1.3 + clamp(t - 1, 0, 1) * .4; b.roll = 0; S.loop('heli', .9 * clamp(1.4 - t / 5, .1, 1)); if (t > 4.6 && G.mode === 'play') won(); }
  }

  // ---------- every step
  D.tick = (dt) => {
    if ((sayT -= dt) < 0 && !$('say').hidden) $('say').hidden = true; if ((bigT -= dt) < 0 && !$('big').hidden) $('big').hidden = true; if (!R.on) return; const me = G.me;
    if (me.dead) { if (me.dead > 2.2 && G.mode === 'play') over(); return; } if (R.phase === 'fly') return bird(dt);
    crowd(dt); if (R.giantIn > 0 && (R.giantIn -= dt) <= 0 && !giant({ gear: R.phase === 'city' })) R.giantIn = .6;
    if (R.phase === 'city') { const b = R.left; R.left = Math.max(0, R.left - dt); if (b > 300 && R.left <= 300) D.say('Five minutes left.', 'five'); if (b > 60 && R.left <= 60) { D.say('One minute left. Run!', 'last'); S.play('siren', { vol: .8 }); } if (R.left <= 0) return burn();
      if (R.have < NEED) for (const g of R.gears) if (!g.got && Math.hypot(me.x - g.x, me.z - g.z) < 1.15 + (G.st.perk.reach - 1) * .7) { g.got = true; got(); }
      if (R.have < NEED && (R.hint += dt) > 50) { R.hint = -15; const g = R.gears.filter((q) => !q.got).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]; if (g) { R.tip = g; D.say(`Someone saw a gear ${g.where}.`, g.i === undefined ? '' : 'w' + g.i); } } // No arrows: the radio names a place when you have looked for a while.
      const near = Math.hypot(me.x - LIFT.x, me.z - LIFT.z) < 1.7; if (near && R.have >= NEED) { if ((R.stand += dt) > .9) up(); } else { R.stand = 0; if (near && !(R.nag > 0)) { R.nag = 6; const n = NEED - R.have; D.say(`The lift needs ${n} more ${n === 1 ? 'gear' : 'gears'}.`); } } R.nag = Math.max(0, (R.nag || 0) - dt);
    } else if (R.phase === 'roof') roof(dt); else if (R.phase === 'heli') bird(dt);
    if (G.st.streak >= 150) mark('streak'); if (R.wait && (R.waitT -= dt) <= 0 && !me.dead && G.mode === 'play') cards();
  };
  function burn() { W.F.white.value = 0; R.burn = .001; G.me.dead = 1.2; G.me.hp = 0; S.play('boom', { vol: 1.8, rate: .6 }); D.why = 'The time ran out.'; for (let i = 0; i < 9; i++) setTimeout(() => { if (G.mode !== 'title') G.blast(G.me.x + rnd(-10, 10), G.me.z + rnd(-7, 7), 4, 0, { chain: 1 }); }, i * 130); }
  D.died = (why) => { D.why = why; S.play('fail', { vol: .8 }); G.slow = .45; };

  // ---------- the end of a day
  const SHEET = [['cGo', 'out', 'Get out', 'Reach the helicopter.'], ['cTake', 'take', 'Take what you get', 'Get out without swapping or skipping a card.'], ['cStreak', 'streak', 'Unstoppable', 'Kill 150 zombies without getting hit.'], ['cPistol', 'pistol', 'Old friend', 'Get out with only the pistol.'], ['cRush', 'rush', 'Rush hour', 'Get out in Rush hour.'], ['cBoth', 'both', 'The hard way', 'Rush hour with only the pistol.']];
  function mark(id) { if (save.done[id]) return; save.done[id] = 1; store(); R.new = [...(R.new || []), SHEET.find((s) => s[1] === id)[2]]; D.say('Challenge done: ' + SHEET.find((s) => s[1] === id)[2] + '.', null, 4); S.play('ding'); }
  function report(out) {
    const st = G.st, time = TIME - R.left + (R.phase === 'city' ? 0 : HOLD - R.hold), bonus = out ? 5000 : 0, tb = out ? Math.round(R.left) * 5 : 0, total = st.score + bonus + tb, top = Object.entries(st.guns).sort((a, b) => b[1] - a[1])[0]?.[0] || 'pistol', first = total > save.best; if (first) save.best = total; const row = (a, b, c = '') => `<tr class="${c}"><td>${a}</td><td>${b}</td></tr>`, n = (v) => v.toLocaleString('en-US');
    $('sheet').innerHTML = row('Level', R.level) + row('Time', clock(time)) + row('Gears', R.have + ' of 6') + row('Zombies', n(st.kills)) + row('Most without a hit', n(st.best)) + row('Best gun', G.GUN[top].name) + row('Score', n(st.score), 'line') + (out ? row('Got out', '+' + n(bonus)) + row('Time left', '+' + n(tb)) : '') + row('Total', n(total), 'sum') + row(first ? 'Your best so far' : 'Your best', n(save.best), first ? 'first' : '');
    const keep = Object.entries(save.keep).map(([id, k]) => `<li><b>${C.by[id]?.name}</b>${k > 1 ? ' x' + k : ''}</li>`).join(''); $('kept').innerHTML = keep ? '<h3>Yours for every day</h3><ul>' + keep + '</ul>' : '<h3>Tip</h3><p>Cards with a yellow edge stay with you on all the days after.</p>'; $('fresh').innerHTML = (R.new || []).map((c) => `<li>Challenge done: <b>${c}</b></li>`).join('') + (out && save.out === 1 ? '<li>New: <b>Rush hour</b></li>' : ''); $('fresh').hidden = !$('fresh').innerHTML; return total;
  }
  function finish(out) { G.letGo(); R.on = false; S.loop('heli', 0); $('say').hidden = $('big').hidden = true; if (out) { save.out++; mark('out'); if (!R.touched) mark('take'); if (!R.guns) mark('pistol'); if (R.rush) { mark('rush'); if (!R.guns) mark('both'); } $('say').hidden = true; } $('oTitle').textContent = out ? 'You got out' : 'You died'; $('oWhy').textContent = out ? 'The city is behind you.' : D.why; $('oDay').textContent = 'Day ' + R.day; report(out); save.day = R.day + 1; store(); $('nextN').textContent = save.day; $('over').classList.toggle('out', out); screen(out ? 'won' : 'over'); S.play(out ? 'passed' : 'over', { vol: .8 }); W.F.dim.value = out ? 0 : .5; tags.length = 0; drawTags(); $('next').focus({ preventScroll: true }); }
  const over = () => finish(false), won = () => finish(true);

  // ---------- what the rules draw: gears, the lift, the helicopter, and small signs above them when they are on the screen
  let tags = []; const pool = []; const ICON = { gear: '<svg viewBox="0 0 24 24"><path d="M10.4 2h3.2l.5 2.9 2 .8 2.4-1.7 2.3 2.3-1.7 2.4.8 2 2.9.5v3.2l-2.9.5-.8 2 1.7 2.4-2.3 2.3-2.4-1.7-2 .8-.5 2.9h-3.2l-.5-2.9-2-.8-2.4 1.7-2.3-2.3 1.7-2.4-.8-2L1.2 14v-3.2l2.9-.5.8-2-1.7-2.4 2.3-2.3 2.4 1.7 2-.8z"/><circle cx="12" cy="12.3" r="3.4" fill="#1a1206"/></svg>', lift: '<svg viewBox="0 0 24 24"><path d="M5 2h14v20H5zM12 2v20M8.5 11L7 13h3zM15.5 13l1.5-2h-3z" fill="none" stroke="currentColor" stroke-width="2"/></svg>' };
  function drawTags() { while (pool.length < tags.length) { const e = document.createElement('div'); e.className = 'tag'; $('tags').append(e); pool.push({ e, kind: '' }); } pool.forEach((p, i) => { const t = tags[i]; p.e.hidden = !t; if (!t) return; if (p.kind !== t.kind) { p.kind = t.kind; p.e.innerHTML = ICON[t.kind.split(' ')[0]]; p.e.className = 'tag ' + t.kind; } p.e.style.transform = `translate(${t.x.toFixed(1)}px, ${t.y.toFixed(1)}px)`; }); }
  D.draw = (dt, t) => {
    tags = []; const tag = (kind, x, y, z) => { if (!W.sees(x, z, .97, y)) return; const p = W.screen(x, y, z); tags.push({ kind, x: p.x, y: p.y }); };
    if (R.on && R.phase === 'city') { if (R.have < NEED) for (const g of R.gears) if (!g.got) { const y = .85 + Math.sin(t * 2.4 + g.a) * .10; W.thing('gearm', g.x, y, g.z, t * 1.4 + g.a, { s: 1.45, pitch: .35 }); W.put(W.glow, g.x, y, g.z, 1.1, .75, 1, .62, .12); W.put(W.rings, g.x, .02, g.z, .85 + .08 * Math.sin(t * 4), 1.1, 1, .62, .12, .12); if (W.sees(g.x, g.z, 1.2)) W.lamp(g.x, 1.3, g.z, .9, .5, .1, 5); tag('gear', g.x, 2.2, g.z); }
      const ok = R.have >= NEED, c = ok ? [.12, 1, .32] : [1, .07, .04]; if (W.sees(LIFT.x, LIFT.z, 1.3)) { W.put(W.rings, LIFT.x, .03, LIFT.z, 1.7 + (ok ? .12 * Math.sin(t * 5) : 0), 1.4, ...c, .12); W.lamp(LIFT.x, 2.6, LIFT.z - .4, c[0] * 1.6, c[1] * 1.6, c[2] * 1.6, 7); W.put(W.glow, LIFT.x, 3.1, LIFT.z - .5, .8, 1.6, ...c); tag('lift ' + (ok ? 'ok' : 'no'), LIFT.x, 3.4, LIFT.z); } if (R.stand > 0) W.put(W.rings, LIFT.x, .05, LIFT.z, 1.7 * R.stand / .9, 2, ...c, .4); }
    if (R.on && R.giant && R.giant.gear && !R.giantDead) tag('gear', R.giant.x, 3.5, R.giant.z);
    if (R.bird && (R.on || G.mode === 'won')) { const b = R.bird, c = Math.cos(b.dir), s = Math.sin(b.dir), at = (x, y, z) => [b.x + x * c + z * s, b.y + y, b.z - x * s + z * c]; W.thing('heli', b.x, b.y, b.z, b.dir, { pitch: b.pitch, roll: b.roll }); const [rx, ry, rz] = at(0, 2.62, .1), [tx, ty, tz] = at(.14, 1.98, 4.6); W.thing('rotor', rx, ry, rz, t * 29, { pitch: 0 }); W.thing('tailr', tx, ty, tz, b.dir, { pitch: t * 40 }); W.lamp(b.x, b.y + .6, b.z - 1.5, 1.2, 1.3, 1.5, 9); W.put(W.glow, ...at(0, .8, -2.6), .9, 2.2, .8, .9, 1); if (Math.floor(t * 2.4) % 2) W.put(W.glow, ...at(0, 2.3, 1.8), .5, 2.6, 1, .06, .04); W.put(W.under, b.x, .015, b.z, 3.2, .5 * clamp(1 - b.y / 14, 0, 1)); if (R.phase === 'heli' && b.down) { W.put(W.rings, b.x, .03, b.z, 2.5, 1.2, .15, 1, .35, .1); } if (R.phase !== 'fly' && G.mode === 'won') b.t += dt; }
    if (R.burn && G.mode !== 'title') { R.burn += dt; W.F.white.value = clamp(1.1 - Math.abs(R.burn - .5) * 1.6, 0, 1); } if (G.mode === 'won' && R.bird) bird(dt);
    drawTags();
  };
  D.camera = (x, z) => (R.phase === 'fly' && R.bird ? [R.bird.x, R.bird.z - R.bird.y * .62] : null);
  D.hud = () => { const up = R.phase === 'roof' || R.phase === 'heli' || R.phase === 'fly', left = up ? R.hold : R.left ?? TIME, g = R.giant && !R.giantDead && G.zs.includes(R.giant) ? R.giant.hp / R.giant.full : 0; return { level: R.level, xp: R.xp / need(R.level), time: up && R.hold <= 0 ? 'Go!' : clock(Math.ceil(left)), late: left < 60 && !(up && R.hold <= 0), what: up ? 'on the roof' : 'gears', gears: up ? '' : (R.have ?? 0) + '/6', boss: g, key: [R.level, Math.round(R.xp), Math.ceil(left), R.have, R.phase, Math.round(g * 200)] }; };

  // ---------- the menus
  D.title = () => { R = { on: false, level: 1, xp: 0 }; document.body.classList.remove('gone', 'rush'); G.reset(); for (const b of G.barrels()) b.zone = CITY; for (let i = 0; i < 26; i++) { const p = CITY.freeNear(rnd(-52, -8), rnd(7, 17)); G.spawn(any(['z1', 'z2', 'z1', 'z2', 'z3', 'z4']), p); } for (const z of G.zs) z.dir = rnd(0, 6.28); W.cam.x = -31; W.cam.z = 11.5; $('contN').textContent = save.day; $('cont').hidden = save.day < 2; $('rushB').disabled = !save.out; $('rushB').title = save.out ? '' : 'Get out once to open this'; $('rushNote').hidden = !!save.out; $('chalN').textContent = Object.keys(save.done).length + ' of 6'; tags = []; drawTags(); screen('title'); };
  D.paused = () => { $('pDay').textContent = 'Day ' + (R.day || 1); const l = Object.entries(C.have).filter(([id]) => !C.by[id].brief).map(([id, n]) => `<li style="--c:${C.TYPE[C.by[id].type][1]}">${C.by[id].name}${n > 1 ? ' x' + n : ''}</li>`).join(''); $('mine').innerHTML = l || '<li>No cards yet</li>'; };
  D.enter = (m) => { if (m === 'over' || m === 'won') $('next').click(); else if (m === 'pause') $('resume').click(); else if (m === 'title' && $('panel').hidden) ($('cont').hidden ? $('new') : $('cont')).click(); };
  const fresh = () => { save.day = 1; save.keep = {}; store(); D.start(); };
  $('cont').onclick = () => D.start(); $('new').onclick = () => { if (save.day > 2 && Object.keys(save.keep).length && !$('new').dataset.sure) { $('new').dataset.sure = 1; $('new').firstElementChild.textContent = 'Lose your yellow cards?'; setTimeout(() => { delete $('new').dataset.sure; $('new').firstElementChild.textContent = 'New game'; }, 3500); return; } delete $('new').dataset.sure; $('new').firstElementChild.textContent = 'New game'; fresh(); }; $('rushB').onclick = () => D.start({ rush: true });
  $('next').onclick = () => D.start({ rush: R.rush }); $('menu1').onclick = $('menu2').onclick = () => { S.loop('heli', 0); D.title(); }; $('restart').onclick = () => D.start({ rush: R.rush });
  const panel = (id) => { for (const p of ['pHow', 'pSet', 'pChal']) $(p).hidden = p !== id; $('panel').hidden = !id; if (id) $('close').focus({ preventScroll: true }); }; $('close').onclick = () => panel(null); $('how').onclick = () => panel('pHow'); $('set1').onclick = $('set2').onclick = () => panel('pSet'); $('chal').onclick = () => { $('chalL').innerHTML = SHEET.map(([, id, name, text]) => `<li class="${save.done[id] ? 'ok' : ''}"><b>${name}</b>${text}</li>`).join(''); panel('pChal'); }; addEventListener('keydown', (e) => { if (e.code === 'Escape' && !$('panel').hidden) panel(null); });
  Object.defineProperty(D, 'state', { get: () => R }); return Object.assign(D, { C, save, cards, choose, up, got, giant, LIFT, PAD, NEED });
}
