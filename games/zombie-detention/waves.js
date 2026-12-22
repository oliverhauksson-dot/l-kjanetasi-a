/* Zombie Detention: the wave mode. Every wave has more and stronger zombies than the last one, every fifth wave brings the
   head cook, and after each wave you pick one of three cards. You start in a new room every time. The points can go on
   Jurtu's leaderboard. game.js calls tick() on every step; g holds what it shares with us. */
function createWaves(g) {
  const $ = (id) => document.getElementById(id), { S, M } = g, BREAK = 6, RED = [1, .16, .10];
  let on = false, n = 0, left = 0, wait = 0, gap = 0, calm = 0, picks = [], boss = null, hand = [];
  // What a card does to st.perk (see game.js). most = how many times you can take it.
  const CARDS = [
    { id: 'multi', name: 'Double staples', text: 'One more staple in every shot', most: 2, take: (p) => { p.multi++; } },
    { id: 'rate', name: 'Fast trigger', text: 'The staple gun shoots 18% faster', most: 4, take: (p) => { p.rate *= 1.18; } },
    { id: 'dmg', name: 'Sharp staples', text: 'Staples and chalk hit 22% harder', most: 6, take: (p) => { p.dmg *= 1.22; } },
    { id: 'pierce', name: 'Straight through', text: 'Staples go through one more zombie', most: 3, take: (p) => { p.pierce++; } },
    { id: 'chalk', name: 'Box of chalk', text: 'The chalk blaster shoots 4 more pieces', most: 3, take: (p) => { p.chalk += 4; } },
    { id: 'speed', name: 'Gym shoes', text: 'You run 9% faster', most: 3, take: (p) => { p.speed *= 1.09; } },
    { id: 'dash', name: 'Energy drink', text: 'The dash comes back 40% sooner', most: 3, take: (p) => { p.dash *= 1.4; } },
    { id: 'life', name: 'Big lunch', text: '25 more life, and you are full again', most: 5, take: (p, me) => { me.max += 25; me.hp = me.max; } },
    { id: 'leech', name: 'Slime snack', text: 'Every zombie you slime gives a little life', most: 3, take: (p) => { p.leech += .7; } },
    { id: 'burst', name: 'Slime bomb', text: 'Slimed zombies sometimes burst and hit the ones close by', most: 3, take: (p) => { p.burst += .17; } },
    { id: 'heal', name: 'School nurse', text: 'Full life now', most: 99, weak: 1, take: (p, me) => { me.hp = me.max; } },
  ];
  const size = (k) => Math.max(3, Math.round((9 + 4.8 * k + k * k * .2) * g.crowd)), count = (id) => picks.filter((p) => p === id).length;
  const strong = () => ({ hp: 1 + .10 * (n - 1), v: Math.min(1.35, 1 + .02 * (n - 1)), bite: Math.min(2.5, 1 + .06 * (n - 1)) });

  function start() { on = true; n = 0; left = 0; picks = []; boss = null; calm = 0; M.say('waves'); wait = 5; }
  function stop() { on = false; boss = null; }
  function next() { n++; left = size(n); gap = .4; boss = null; calm = 0; S.play('wave', { vol: .9 }); if (n % 5 === 0) M.say('boss'); }
  const back = () => { if (on) left++; }; // One that got lost far behind you comes again from somewhere else.
  const crowd = (k) => { if (on) left = Math.round(left * k); }; // The slider was moved in the middle of a wave.
  // Which zombie comes next.
  function kind() {
    const q = Math.random(), have = (k) => g.zs.reduce((s, z) => s + (z.kind === k && !z.dead), 0);
    if (n >= 2 && q < Math.min(.13, .05 + n * .006) && have('cook') < 1 + n / 4) return 'cook'; if (n >= 3 && q > 1 - Math.min(.15, .05 + n * .008) && have('coach') < 1 + n / 4) return 'coach'; return q < .5 ? 'walkA' : 'walkB';
  }
  function tick(dt) {
    if (!on) return; M.speak(dt); if (wait > 0) { const was = wait; wait -= dt; if (wait <= 3 && Math.ceil(wait) !== Math.ceil(was) && wait > 0) S.play('tick', { vol: .6 }); if (wait <= 0) next(); return; }
    if (calm > 0) { if ((calm -= dt) <= 0) deal(); return; }
    const alive = g.zs.filter((z) => !z.dead).length, s = strong();
    if (n % 5 === 0 && !boss && left < size(n) * .8) { const b = g.spawn('boss', null, s); if (b) { boss = b; b.hp *= .42 + .06 * n / 5; b.full = b.hp; S.play('cook', { vol: 1.1, rate: .7 }); } }
    if (left > 0 && (gap -= dt) <= 0 && alive < Math.min(g.cap, Math.max(3, (10 + n * 3.5) * g.crowd))) { if (g.spawn(kind(), null, s)) left--; gap = Math.max(.10, .75 - n * .055) / g.crowd * (.6 + Math.random() * .8); }
    if (left <= 0 && alive <= 4) for (const z of g.zs) z.mad = Math.max(z.mad, .3); // The last ones run, so you don't wait for them.
    if (left <= 0 && !alive && !(n % 5 === 0 && !boss)) { calm = 1.3; g.wave(n * 150); S.play('goal', { vol: .9 }); }
  }
  // Three different cards, none that you already have as often as you can.
  function deal() {
    const open = CARDS.filter((c) => count(c.id) < c.most && !(c.weak && g.me.hp > g.me.max * .6)).map((c) => [Math.random() * (c.weak ? .8 : 1), c]).sort((a, b) => b[0] - a[0]); hand = open.slice(0, 3).map((o) => o[1]);
    $('cTitle').textContent = `Wave ${n} done`; $('cSum').textContent = `${(n * 150).toLocaleString('en-US')} extra points. Pick one card.`;
    $('hand').innerHTML = hand.map((c, i) => `<button class="kort" data-i="${i}"><b>${c.name}</b><span>${c.text}</span>${c.most > 1 && c.most < 9 ? `<i>${'●'.repeat(count(c.id))}${'○'.repeat(c.most - count(c.id))}</i>` : '<i></i>'}<em class="mouse">${i + 1}</em></button>`).join('');
    for (const b of $('hand').children) b.onclick = () => pick(+b.dataset.i); g.cards(true);
  }
  function pick(i) { const c = hand[i]; if (!c) return; hand = []; picks.push(c.id); c.take(g.perk, g.me); S.play('card', { vol: 1 }); g.supply(); wait = BREAK; if (n % 3 === 0) M.say('well'); g.cards(false); }
  // The last few get an arrow, so nobody has to look for them.
  const aims = () => { if (!on) return null; const l = g.zs.filter((z) => !z.dead); return (left <= 0 && l.length <= 3 ? l : l.filter((z) => z.kind === 'boss')).map((z) => ({ x: z.x, z: z.z, c: RED, r: 0, y: z.k.big > 1 ? 3.6 : 2.6 * z.size })); };
  const text = () => { if (wait > 0) return n || wait < 3 ? `Wave ${n + 1} in <b style="color:#ffc21a">${Math.ceil(wait)}</b>` : 'Get ready'; const l = left + g.zs.filter((z) => !z.dead).length; return calm > 0 || !l ? '' : `${l} ${l === 1 ? 'zombie' : 'zombies'} left`; };
  return { start, stop, tick, back, crowd, pick, aims, text, size, CARDS, get on() { return on; }, get n() { return Math.max(1, n); }, get boss() { return boss; }, get heat() { return n * 7; }, get calm() { return wait > 0 || calm > 0; }, get picks() { return picks; }, get state() { return { n, left, wait, calm }; }, set wave(v) { n = v - 1; wait = .1; } };
}
