/* Hot Dog Rush (game id "hotdog"). Loaded on demand by js/arcade.js the first time the game is opened.
   You stand inside a small hot dog stand and look out over the counter. Customers show what they want in a bubble.
   One hot dog: a bun, onions, a hot sausage from the pot, sauces, and then you give it to the one who asked for it.
   - Everything is dragged: things from the counter to the board, the finished hot dog to the customer or into the bin.
     Near is enough: boardAt(), guestAt() and overBin() decide where a thing lands. A sauce pours by itself.
   - PERFECT: the right hot dog while the customer's bar is still green.
   - Keys work too: they put things straight on the board.
   - A wrong hot dog stays in play, so it can be fixed. One that only lacks something costs nothing. Something nobody asked
     for costs the customer some patience, and the row.
   - A customer who gives up costs a heart. Three hearts a day, more from the shop: with none left the stand closes early and the same day
     comes again. The money is always kept.
   Days and a shop: every day has a number of customers and some early days bring something new (NEWS, dayPlan()). New toppings are unlocked in the shop.
   Between two days the money buys upgrades (WARES), and every place has its own shop (SHOPS). Day, money and upgrades are saved on this device (SAVE).
   Places (PLACES): the stand can move to five of them. Each has its own days, people, thief and view, and people there pay
   more. What you buy stays at the place, the money comes along. Ten days at a place (DAYS) bring a prize, and the days go on after that.
   On jurtu.com every day that ends counts for the streak and the badges (Arcade.ended), and the best score is the most
   money made in one day. There is no leaderboard (noBoard).

   How the file is laid out: 1. numbers to turn, 2. sound, 3. where things are on the screen (layout()), 4. the game,
   5. drawing things, 6. drawing the screens, 7. the shop and the cards between days.
   Everything is drawn here with canvas shapes: there are no picture or sound files. */
(() => {
  const { ctx, clamp, sfx, setScore } = Arcade;
  const calm = () => !!(Arcade.calm && Arcade.calm());
  const TOUCH = Arcade.touch, TAP = TOUCH ? 'Tap' : 'Click';
  const TAU = Math.PI * 2, INK = '#2a1a2e';
  const FONT = '"Lilita One", "Arial Black", Impact, sans-serif';
  if (typeof FontFace === 'function' && typeof document !== 'undefined' && document.fonts) {
    try { const f = new FontFace('Lilita One', 'url(' + (Arcade.root || '') + 'fonts/lilita-one.woff2)'); document.fonts.add(f); f.load().then(() => game.repaint(), () => {}); } catch (e) {}
  }

  /* ---------- 1. Numbers to turn ---------- */
  const HOT = 5;            // Seconds a new sausage needs in the pot.
  const RUN = 0.45;         // Seconds the sauce runs. It does that by itself when the bottle is let go at the hot dog.
  const PRICE = 5, TOPPING = 2, NICE = 1, TIP = 3; // Dollars. NICE: a PERFECT, the right hot dog while the customer's bar is still green (GREEN).
  const GREEN = 0.55, TIMES2 = 5, TIMES3 = 12;          // TIMES: right in a row for double and triple money.
  const HEARTS = 3, DIVE = 3.6; // DIVE: seconds from the first scream of the seagull until it has the hot dog.
  const DRY = ['raw', 'crispy', 'jal', 'pine', 'kraut', 'pickle', 'bacon', 'nacho', 'stars', 'rock', 'worm'], WET = ['ket', 'mus', 'rem', 'bbq', 'chz', 'slime', 'gal'], TOPS = [...DRY, ...WET]; // Out of a tub, out of a bottle.
  const SAUCE = Object.fromEntries(WET.map((k) => [k, 1]));
  const GULL_DAY = 4, TWO_DAY = 5, THREE_DAY = 7, FAR = 1.25; // The seagull, orders of two, three customers at once: counted in level(), so at the later places they come sooner. FAR: on a wide screen everything is further apart, so all have that much more time.
  const DAYS = 10;          // Days at one place until its prize.
  // Where the stand can be. cost: moving there the first time (after that it is free). pay: everything is worth that much more.
  // hard: how many days ahead of the harbour its first day is (dayPlan()). foe: who steals the hot dogs there (FOES). to: 'at the ...'.
  // dry, wet: what is on the counter there, start: what is open from the beginning. The rest is in the shop.
  // shop: what it sells (WARES), only: the own name and picture that a thing has there. price: how dear its shop is.
  const PLACES = [
    { id: 'harbour', name: 'Harbour', to: 'at the harbour', cost: 0, pay: 1, price: 1, hard: 0, foe: 'gull', prize: 400, cloth: ['#d8323c', '#fff6ea'], dry: ['raw', 'crispy'], wet: ['ket', 'mus', 'rem'], start: ['crispy', 'ket'],
      shop: ['mus', 'raw', 'rem', 'best', 'pot', 'heat', 'buns', 'plate', 'coffee', 'tips', 'scare', 'heart'], only: {} },
    { id: 'beach', name: 'Beach', to: 'at the beach', cost: 1000, pay: 1.5, price: 1.6, hard: 0, foe: 'crab', prize: 1000, cloth: ['#149fb4', '#fff6ea'], dry: ['raw', 'pine', 'jal'], wet: ['ket', 'mus', 'bbq'], start: ['raw', 'ket'],
      shop: ['mus', 'pine', 'jal', 'bbq', 'best', 'pot', 'heat', 'plate', 'ice', 'coffee', 'tips', 'sign', 'scare', 'heart'], only: { best: ['Grilled sausage', 'grill'], coffee: ['Parasols', 'shade'], tips: ['Shell jar', 'tips'], sign: ['Beach flags', 'flag'], scare: ['Crab bucket', 'bucket'] } },
    { id: 'city', name: 'Big city', to: 'in the big city', cost: 2000, pay: 2, price: 2.3, hard: 1, foe: 'coon', prize: 2000, cloth: ['#ffc21a', '#3a2c57'], dry: ['crispy', 'kraut', 'pickle'], wet: ['ket', 'mus', 'chz'], start: ['crispy', 'ket'],
      shop: ['mus', 'kraut', 'pickle', 'chz', 'best', 'pot', 'heat', 'buns', 'plate', 'scoot', 'coffee', 'tips', 'sign', 'scare', 'heart'], only: { best: ['Giant sausage', 'best'], coffee: ['Street music', 'music'], sign: ['Neon sign', 'neon'], scare: ['Night guard', 'guard'] } },
    { id: 'stadium', name: 'Stadium', to: 'at the stadium', cost: 4000, pay: 3, price: 3.6, hard: 1, foe: 'ball', prize: 4000, cloth: ['#2c9b4b', '#fff6ea'], dry: ['bacon', 'nacho', 'jal'], wet: ['ket', 'mus', 'chz', 'bbq'], start: ['bacon', 'ket'],
      shop: ['mus', 'nacho', 'chz', 'jal', 'bbq', 'best', 'pot', 'heat', 'plate', 'hand', 'coffee', 'tips', 'goal', 'scare', 'charm', 'heart'], only: { best: ['Champion sausage', 'best'], coffee: ['Big screen', 'screen'], tips: ['Fan club', 'tips'], scare: ['Goalkeeper', 'keeper'], charm: ['Lucky scarf', 'scarf'] } },
    { id: 'moon', name: 'The Moon', to: 'on the Moon', cost: 8000, pay: 5, price: 6.5, hard: 2, foe: 'ufo', prize: 10000, cloth: ['#6a4ad0', '#dfe6ff'], dry: ['stars', 'rock', 'worm'], wet: ['ket', 'mus', 'slime', 'gal'], start: ['stars', 'ket'],
      shop: ['mus', 'rock', 'slime', 'worm', 'gal', 'best', 'pot', 'heat', 'plate', 'hand', 'tele', 'gold', 'coffee', 'tips', 'sign', 'scare', 'charm', 'heart'], only: { best: ['Space sausage', 'best'], coffee: ['Oxygen bar', 'air'], tips: ['Moon rock jar', 'tips'], sign: ['Satellite dish', 'dish'], scare: ['Laser fence', 'laser'], charm: ['Lucky star', 'luck'] } },
  ];
  // name: what it is called. walks: it comes along the counter, the others fly in.
  const FOES = { gull: { name: 'seagull' }, crab: { name: 'crab', walks: 1 }, coon: { name: 'raccoon', walks: 1 }, ball: { name: 'football' }, ufo: { name: 'UFO' } };
  // A day: how many customers, how many at once, how long they wait and how close they come after each other (seconds).
  // d is the level: the day at the harbour, and `hard` days more at the other places.
  function dayPlan(d) {
    return { n: [0, 5, 7, 9, 10, 11][d] || Math.min(20, 6 + d), slots: d < THREE_DAY ? 2 : 3, wait: d < 13 ? 42 - 1.5 * (d - 1) : Math.max(14, 25.5 - 0.7 * (d - 12)), gap: Math.max(2, 9 - 0.6 * d) };
  }
  // What the shops sell. cost: the price of each step at the harbour, the other places are dearer (price). The words say what
  // the next step does. tab: 0 food, 1 kitchen, 2 guests. What you buy stays at that place: every place starts with nothing.
  const TOP_COST = [30, 60, 110, 190, 300]; // The first topping in a shop, the second, and so on.
  const WARES = {
    best: { tab: 0, name: 'Better sausage', cost: [120, 300, 650], text: ['Every hot dog pays more', 'Pays even more', 'Pays the most'] },
    pot: { tab: 1, name: 'Bigger pot', cost: [70, 260], text: ['6 sausages, not 4', '8 sausages, not 6'] },
    heat: { tab: 1, name: 'Hotter stove', cost: [60, 200, 480], text: ['Sausages heat faster', 'Even faster', 'Much faster'] },
    buns: { tab: 1, name: 'Bun machine', cost: [180], text: ['Buns come by themselves'] },
    plate: { tab: 1, name: 'Second board', cost: [400], text: ['Make two at once'] },
    ice: { tab: 1, name: 'Ice cream', cost: [120, 300, 600], text: ['Calms 1 angry guest a day', 'Calms 2 of them a day', 'Calms 3 of them a day'] },
    scoot: { tab: 1, name: 'Delivery scooter', cost: [350, 800], text: ['Every 5th hot dog pays twice', 'Every 3rd one pays twice'] },
    hand: { tab: 1, name: 'Sausage robot', cost: [600], text: ['Puts the sausage in'] },
    tele: { tab: 1, name: 'Teleporter', cost: [900], text: ['Beams hot dogs to guests'] },
    gold: { tab: 1, name: 'Golden stand', cost: [2500], text: ['Pays 1.5 times as much'] },
    coffee: { tab: 2, name: 'Hot coffee', cost: [90, 260, 600], text: ['They wait longer', 'Even longer', 'So much longer'] },
    tips: { tab: 2, name: 'Tip jar', cost: [110, 300, 700], text: ['Tips are 1.5 times', 'Tips are double', 'Tips are triple'] },
    sign: { tab: 2, name: 'Big sign', cost: [200, 550], text: ['2 more customers', '4 more customers'] },
    goal: { tab: 2, name: 'Goal horn', cost: [250, 650], text: ['Goal! Double pay for 8 s', 'Double pay for 14 s'] },
    charm: { tab: 2, name: 'Lucky charm', cost: [200, 500], text: ['Saves your row once a day', 'Saves it twice a day'] },
    scare: { tab: 2, name: 'Scarecrow', cost: [160, 420], text: ['Fewer thieves', 'Even fewer thieves'] },
    heart: { tab: 2, name: 'Extra heart', cost: [500], text: ['4 hearts, not 3'] },
  };
  const NAME = { bun: 'Bun', saus: 'Sausage', raw: 'Raw onion', crispy: 'Crispy onion', jal: 'Jalapeño', pine: 'Pineapple', kraut: 'Sauerkraut', pickle: 'Pickles', bacon: 'Bacon', nacho: 'Nachos', stars: 'Star sprinkles', rock: 'Moon cheese', worm: 'Space worms',
    ket: 'Ketchup', mus: 'Mustard', rem: 'Remoulade', bbq: 'BBQ sauce', chz: 'Cheese sauce', slime: 'Alien slime', gal: 'Galaxy sauce' };
  const nice = (v) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); const k = v / p < 20 ? 1 : 5; return Math.round(v / p / k) * k * p; }; // A price that is easy to read: 176 is 180, 368 is 350.
  const SHOPS = PLACES.map((p) => p.shop.map((id, i) => { const top = TOPS.includes(id), w = top ? { tab: 0, name: NAME[id], cost: [TOP_COST[i]], text: ['People pay $' + TOPPING * p.pay + ' for it'], top: 1 } : WARES[id], [name, pic] = p.only[id] || [w.name, id]; return { ...w, id, name, pic, cost: w.cost.map((c) => nice(c * p.price)) }; }));
  const TABS = ['Food', 'Kitchen', 'Guests'], NONE = () => Object.fromEntries([...TOPS, ...Object.keys(WARES)].map((id) => [id, 0]));
  const STEPS = [...DRY, 'saus', ...WET]; // The order things are put on in: the dry things under the sausage, sauces on top.
  const SAVE = 'arcade:hotdog:save';

  const lerp = (a, b, k) => a + (b - a) * k;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (l) => l[Math.floor(Math.random() * l.length)];
  const out = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3;
  const back = (t) => { t = clamp(t, 0, 1) - 1; return 1 + 2.7 * t * t * t + 1.7 * t * t; };
  const usd = (v) => '$' + String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, ',');

  /* ---------- 2. Sound, made on the fly ---------- */
  const LOUD = 1.7;
  const snd = {
    ok() { return sfx.on && sfx.ac && sfx.ac.state === 'running'; },
    buf() { if (!this.n || this.of !== sfx.ac) { this.of = sfx.ac; this.n = sfx.ac.createBuffer(1, sfx.ac.sampleRate, sfx.ac.sampleRate); const d = this.n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return this.n; },
    env(vol, dur, t, rise = 0.006) { const g = sfx.ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * LOUD, t + rise); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); g.connect(sfx.ac.destination); return g; },
    note(f, dur, type, vol, delay = 0, to = 0) { if (!this.ok()) return; try { const t = sfx.ac.currentTime + delay, o = sfx.ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur); o.connect(this.env(vol, dur, t)); o.start(t); o.stop(t + dur + 0.02); } catch (e) {} },
    hiss(dur, vol, kind, f, to = 0, delay = 0, rise = 0.01) { if (!this.ok()) return; try { const t = sfx.ac.currentTime + delay, s = sfx.ac.createBufferSource(), q = sfx.ac.createBiquadFilter(); s.buffer = this.buf(); s.loop = true; q.type = kind; q.Q.value = kind === 'bandpass' ? 1.3 : 0.7; q.frequency.setValueAtTime(f, t); if (to) q.frequency.exponentialRampToValueAtTime(to, t + dur); s.connect(q); q.connect(this.env(vol, dur, t, rise)); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02); } catch (e) {} },
    // The squirt of a bottle goes on for as long as it is held and gets higher along the way. It fades by itself when it isn't kept going.
    squirt(k) {
      if (!this.ok()) return;
      try {
        const ac = sfx.ac, t = ac.currentTime;
        if (!this.sq || this.sq.ac !== ac) { const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = this.buf(); s.loop = true; q.type = 'bandpass'; q.Q.value = 2.4; g.gain.value = 0; s.connect(q); q.connect(g); g.connect(ac.destination); s.start(); this.sq = { ac, q, g }; }
        const { q, g } = this.sq; q.frequency.setTargetAtTime(700 + k * 1500, t, 0.02); g.gain.cancelScheduledValues(0); g.gain.setTargetAtTime((0.13 + 0.05 * Math.sin(t * 60)) * LOUD, t, 0.015); g.gain.setTargetAtTime(0, t + 0.06, 0.03);
      } catch (e) {}
    },
    bell() { this.note(1568, 0.5, 'sine', 0.06); this.note(2093, 0.6, 'sine', 0.05, 0.09); this.note(4186, 0.2, 'sine', 0.012); },
    bun() { this.hiss(0.09, 0.12, 'lowpass', 700, 260); this.note(210, 0.09, 'sine', 0.12, 0, 140); },
    crunch() { for (let i = 0; i < 5; i++) this.hiss(0.035, 0.09, 'bandpass', rand(2200, 4600), 0, i * 0.028 + rand(0, 0.01)); },
    chop() { for (let i = 0; i < 4; i++) this.hiss(0.03, 0.08, 'highpass', rand(3000, 5000), 0, i * 0.03); },
    sausage() { this.hiss(0.16, 0.1, 'bandpass', 900, 2600); this.note(260, 0.12, 'sine', 0.11, 0.03, 150); },
    perfect(n) { const s = [784, 880, 988, 1175, 1319, 1568]; const f = s[Math.min(n, s.length - 1)]; this.note(f, 0.22, 'triangle', 0.09); this.note(f * 1.5, 0.3, 'triangle', 0.06, 0.06); this.hiss(0.2, 0.025, 'highpass', 6000, 9000); },
    nope() { this.note(196, 0.1, 'square', 0.035); this.note(165, 0.16, 'square', 0.035, 0.09); },
    wrong() { this.note(330, 0.14, 'sawtooth', 0.045, 0, 240); this.note(220, 0.26, 'sawtooth', 0.045, 0.13, 130); },
    money(m) { this.note(1319, 0.08, 'square', 0.03); this.note(1760, 0.22, 'square', 0.03, 0.07); this.hiss(0.12, 0.05, 'highpass', 5000, 8000, 0.05); if (m > 1) this.note(2349, 0.25, 'square', 0.025, 0.14); },
    streak() { [659, 784, 988, 1319].forEach((f, i) => this.note(f, 0.18, 'triangle', 0.07, i * 0.07)); },
    mad() { this.note(150, 0.16, 'sawtooth', 0.07, 0, 110); this.note(130, 0.3, 'sawtooth', 0.07, 0.17, 75); },
    gull() { for (let i = 0; i < 3; i++) { this.note(1250, 0.09, 'sawtooth', 0.045, i * 0.17, 1750); this.note(1750, 0.1, 'sawtooth', 0.045, i * 0.17 + 0.08, 950); } },
    foe(k) { // Each thief is heard before it is there.
      if (k === 'crab') for (let i = 0; i < 6; i++) this.hiss(0.03, 0.13, 'bandpass', i % 2 ? 2600 : 3400, 0, i * 0.09);
      else if (k === 'coon') for (let i = 0; i < 4; i++) this.note(520, 0.08, 'sawtooth', 0.04, i * 0.11, 760);
      else if (k === 'ball') { this.note(2300, 0.16, 'square', 0.03); this.note(2300, 0.34, 'square', 0.03, 0.2); }
      else if (k === 'ufo') for (let i = 0; i < 4; i++) this.note(380, 0.16, 'sine', 0.08, i * 0.15, i % 2 ? 420 : 900);
      else this.gull();
    },
    flap() { this.hiss(0.12, 0.1, 'bandpass', 500, 1200); this.hiss(0.12, 0.08, 'bandpass', 500, 1200, 0.13); },
    pick() { this.note(420, 0.05, 'sine', 0.05, 0, 620); },
    bin() { this.note(110, 0.14, 'square', 0.05, 0, 70); this.hiss(0.18, 0.08, 'bandpass', 900, 400, 0.03); },
    buy() { [523, 659, 784, 1047].forEach((f, i) => this.note(f, 0.16, 'triangle', 0.08, i * 0.06)); },
    done(good) { (good ? [523, 659, 784, 1047, 1319] : [392, 370, 349, 262]).forEach((f, i) => this.note(f, good ? 0.24 : 0.32, 'triangle', 0.08, i * (good ? 0.1 : 0.2))); },
    ice() { [988, 1319, 1568].forEach((f, i) => this.note(f, 0.22, 'triangle', 0.06, i * 0.09)); },
    scoot() { for (let i = 0; i < 2; i++) this.note(740, 0.09, 'square', 0.03, i * 0.13); this.note(110, 0.8, 'sawtooth', 0.04, 0.25, 210); },
    goal() { [392, 392, 523, 659].forEach((f, i) => this.note(f, i > 2 ? 0.6 : 0.14, 'sawtooth', 0.05, i * 0.16)); this.hiss(1.8, 0.11, 'bandpass', 700, 1300, 0.1, 0.3); },
    beam() { this.note(500, 0.28, 'sine', 0.07, 0, 2200); },
    tick() { this.note(900, 0.04, 'square', 0.02); },
    blub() { this.note(rand(140, 220), 0.09, 'sine', 0.03, 0, rand(260, 420)); },
  };

  /* ---------- 3. Where things are ----------
     Two layouts: tall (phones, and anything that is not clearly wider than high) with the toppings in two rows under the
     board, and wide (computers, and phones on their side) with everything on one counter. L holds the places. */
  let L = {};
  function layout() {
    const box = Arcade.room && Arcade.room(), two = game.up.plate > 0, { dry, wet } = game.place(), more = dry.length > 2; // room: what the site has left for the game under its own bar. more: a fourth tub.
    const iw = Math.max(1, Math.round(box ? box.w : window.innerWidth)), ih = Math.max(1, Math.round(box ? box.h : window.innerHeight));
    if (L.iw === iw && L.ih === ih && L.two === two && L.where === game.where) return;
    const r = iw / ih, l = { iw, ih, two, where: game.where, tall: r < 1.2 };
    if (l.tall) {
      l.H = r < 390 / 700 ? clamp(390 / r, 700, 844) : 700; l.W = Math.round(Math.max(390, l.H * r)); if (r > 0.62 && ih < 640) { l.H = 580; l.W = Math.max(390, Math.round(580 * r)); }
      l.H = Math.round(l.H);
      const { W, H } = l, k = clamp((H - 560) / 284, 0, 1), cx = W / 2, sp = Math.min((W - 6) / 3, 200), cw = Math.min((W - 8) / (more ? 5 : 4), 128);
      Object.assign(l, { u: 0.86, aw: lerp(42, 56, k), n: Math.max(9, 2 * Math.round(W / 72) + 1), cy: lerp(266, 404, k), ps: lerp(0.52, 0.78, k), hud: { y: lerp(23, 27, k), s: 0.84 }, base: lerp(226, 330, k), hs: lerp(0.56, 0.72, k) });
      l.py = l.cy - 184 * l.ps; l.px = [-1, 0, 1].map((i) => cx + i * sp);
      l.bub = { w: Math.min(sp - 8, 132), h: lerp(76, 90, k), s: lerp(0.8, 0.9, k) }; l.bub.y = l.py - 80 * l.ps - 10 - l.bub.h / 2;
      const by = l.cy + lerp(66, 102, k), bh = lerp(108, 168, k), hw = lerp(200, 250, k);
      l.boards = two ? [-1, 1].map((i) => ({ x: cx + i * 92, y: by, w: 176, h: bh, hw: 146 })) : [{ x: cx, y: by, w: Math.min(350, W - 32), h: bh, hw }];
      const r1 = by + bh / 2 + lerp(50, 60, k), r2 = H - lerp(46, 70, k), th = lerp(74, 86, k), X = (more ? [-2, -1, 0, 1, 2] : [-1.5, -0.5, 0.5, 1.5]).map((i) => cx + i * cw), tw = Math.min(cw - (more ? 6 : 8), 104), bs = lerp(0.76, 0.96, k);
      l.tubs = {}; ['bun', ...dry].forEach((k, i) => { l.tubs[k] = { x: X[i], y: r1, w: tw, h: th }; });
      l.pot = { x: X[X.length - 1], y: r1, w: tw, h: th };
      l.bottles = {}; wet.forEach((k, i) => { l.bottles[k] = { x: lerp(X[0], X[X.length - 2], i / (wet.length - 1)), y: r2, s: bs }; });
      l.bin = { x: X[X.length - 1], y: r2 + 4, s: bs };
    } else {
      if (ih < 520) { l.H = 620; l.W = clamp(620 * r, 1000, 1500); } else { l.W = Math.max(1120, Math.min(760 * r, 1760)); l.H = l.W / Math.min(r, 2.32); }
      l.W = Math.round(l.W); l.H = Math.round(l.H);
      const { W, H } = l, u = Math.min(H / 800, W / 1270), cx = W / 2, sp = Math.min(W * 0.29, 400);
      Object.assign(l, { u, aw: 60 * H / 800, n: 2 * Math.round(W / 130) + 1, cy: H * 0.63, ps: 1.12 * H / 800, hud: { y: 38 * H / 800, s: Math.max(1, 1.1 * H / 800) }, base: H * 0.5, hs: 1.12 * H / 800 });
      l.py = l.cy - 164 * l.ps; l.px = [-1, 0, 1].map((i) => cx + i * sp);
      l.bub = { w: 184 * H / 800, h: 116 * H / 800, s: 1.3 * H / 800 }; l.bub.y = l.py - 80 * l.ps - 14 - l.bub.h / 2;
      const by = l.cy + (H - l.cy) * 0.5, small = ih < 520, sx = small ? clamp(W / (1290 * u), 1, 1.36) : 1, big = small ? 1.18 : 1, at = (x, y) => ({ x: cx + x * u * sx, y: by + y * u }); // A phone on its side: everything wider apart and bigger, for fingers.
      l.boards = two ? [-1, 1].map((i) => ({ x: cx + i * 117 * u, y: by, w: 222 * u, h: 212 * u, hw: 186 * u })) : [{ x: cx, y: by, w: 430 * u, h: 220 * u, hw: 326 * u }];
      l.tubs = {}; ['bun', ...dry].forEach((k, i) => { l.tubs[k] = { ...(more ? at(-586 + 98 * i, small ? 0 : -22) : at(-560 + 130 * i, small ? 0 : -22)), w: (more ? 90 * Math.min(big, sx) : 116 * big) * u, h: 106 * u * big }; });
      const four = wet.length > 3; l.pot = { ...at(four ? 306 : 326, 0), w: (four ? 124 : 140) * u, h: 130 * u };
      l.bottles = {}; wet.forEach((k, i) => { l.bottles[k] = { ...at((four ? 404 : 442) + (four ? 61 : 70) * i, small ? -46 : -34), s: (four ? 1.04 * Math.min(big, sx) : 1.1 * big) * u }; });
      l.bin = { ...at(small ? 512 : 452, small ? 92 : 104), s: (small ? 1 : 0.74) * u };
    }
    L = l; flakes = null; wash();
  }

  /* ---------- 4. The game ---------- */
  const emptyPlate = () => ({ bun: 0, saus: 0, ...Object.fromEntries(TOPS.map((t) => [t, 0])), wob: 0, goal: null, wait: 0 }); // Each thing: when it was put on. goal: the customer it is for.
  const game = {
    color: 'var(--pink)', title: 'Hot Dog Rush', label: 'Dollars', bestLabel: 'Best day', quietScore: true, noBoard: true, letGoAt: true,
    intro: 'Make every hot dog the way they asked, before they get angry.',
    hint: 'Drag with the mouse, or <kbd>1</kbd> to <kbd>9</kbd> and <kbd>Q</kbd> <kbd>W</kbd> <kbd>E</kbd> to serve. <kbd>Backspace</kbd> bin, <kbd>P</kbd> pause.',
    get W() { layout(); return L.W; }, get H() { layout(); return L.H; },
    ups: PLACES.map(NONE), up: null, where: 0, days: PLACES.map(() => 1), own: PLACES.map((p, i) => (i ? 0 : 1)), tab: 0, fresh: {}, knows: {}, day: 1, money: 0, served: 0, best: 0, tries: 0, sure: -9, inset: 0, t: 0, phase: 'menu', fx: [], pours: [], bits: [], people: [], plates: [emptyPlate()], pot: [], btns: [],

    /* ---- Saving ---- Each player on a shared device has their own (OWN_SAVES in js/arcade.js), so everything is read again at reset().
       ups: what is bought at each place, up: the one of the place where the stand is now.
       served: every customer ever, only 0 again after a new start (the site tells by it which of two devices has played on). */
    load() {
      if (this.unsaved) return; // Nothing can be kept on this device: carry on with what is in memory.
      let s = null; try { this.seen = localStorage.getItem(SAVE); s = JSON.parse(this.seen); } catch (e) {} s = s && typeof s === 'object' && s.day > 0 ? s : { day: 1 };
      const n = (v) => Math.max(0, Math.round(Number(v) || 0)); this.where = 0; this.days = PLACES.map((p, i) => Math.max(1, n(s.days ? s.days[i] : i ? 1 : s.day))); this.own = PLACES.map((p, i) => (i && !(s.own && s.own[i]) ? 0 : 1)); // A save from before the places has no days: that was the harbour.
      if (this.own[n(s.where)]) this.where = n(s.where); this.day = Math.max(1, n(s.day)); this.days[this.where] = this.day; this.money = n(s.money); this.served = n(s.served); this.best = Math.max(n(s.best), this.record()); this.tries = clamp(n(s.tries), 0, 5);
      const ups = Array.isArray(s.ups) ? s.ups : [s.up]; SHOPS.forEach((l, i) => { this.ups[i] = NONE(); for (const u of l) this.ups[i][u.id] = clamp(n(ups[i] && ups[i][u.id]), 0, u.cost.length); }); this.up = this.ups[this.where]; this.fresh = { ...s.fresh }; this.knows = { ...s.knows };
    },
    record() { return (Arcade.store && Arcade.store.get('hotdog')) || 0; }, // The best day the site knows of, also from another device.
    // The game can be open in two tabs. seen: the save as this tab last read or wrote it. When the other tab has played on since and
    // is further (more customers served, or the same but more days), its save stays and this tab goes on from there: see update().
    behind() {
      let now = null, s = null; try { now = localStorage.getItem(SAVE); s = JSON.parse(now); } catch (e) {} if (now === null || now === this.seen || !s) return false;
      const sum = (l) => l.reduce((a, b) => a + (Number(b) || 0), 0), days = this.days.slice(), d = PLACES.map((p, i) => (s.days ? s.days[i] : i ? 1 : s.day)); days[this.where] = this.day; return s.served > this.served || (s.served === this.served && sum(d) > sum(days));
    },
    save(o) { if (this.behind()) { this.late = true; return; } this.write(o); },
    write(o) { this.days[this.where] = (o && o.day) || this.day; try { const text = JSON.stringify({ day: this.day, where: this.where, days: this.days, own: this.own, money: this.money, served: this.served, best: this.best, tries: this.tries, ups: this.ups.map((q) => Object.fromEntries(Object.entries(q).filter(([, v]) => v > 0))), fresh: this.fresh, knows: this.knows, ...o }); localStorage.setItem(SAVE, text); this.seen = text; this.unsaved = false; } catch (e) { this.unsaved = true; } },
    wipe(known) { this.day = 1; this.where = 0; this.days = PLACES.map(() => 1); this.own = PLACES.map((p, i) => (i ? 0 : 1)); this.tab = 0; wash(); this.money = 0; this.served = 0; this.best = this.record(); this.tries = 0; this.ups = PLACES.map(NONE); this.up = this.ups[0]; this.fresh = {}; if (!known) this.knows = {}; this.write(); this.toMenu(); }, // known: the same player starts over, and doesn't need the help again.

    reset() { this.here = true; this.late = false; this.load(); this.toMenu(); },
    // Another player on this device, or the save of this player came from their other device: read it again, also in the middle of a day.
    again() { this.unsaved = false; if (this.here) this.reset(); else this.load(); wash(); },
    clear() { this.people = []; this.fx = []; this.bits = []; this.pours = []; this.drag = this.back = null; this.gull = null; this.plates = this.up.plate ? [emptyPlate(), emptyPlate()] : [emptyPlate()]; this.on = 0; this.pot = []; for (let i = 0; i < 4 + 2 * this.up.pot; i++) this.pot.push({ heat: 1, t: -9 }); this.hearts = this.most(); this.luck = this.up.charm; this.ices = this.up.ice; this.cheer = this.ride = -9; this.goalIn = rand(12, 20); this.streak = 0; this.earned = 0; this.shown = 0; layout(); },
    toMenu() { this.clear(); this.phase = 'menu'; this.pt = 0; this.host = { look: LOOKS[0], x: 0 }; setScore(0); },
    place() { return PLACES[this.where]; },
    pay() { return this.place().pay * (this.up.gold ? 1.5 : 1) * (this.cheer > this.t ? 2 : 1); }, // cheer: until when a goal doubles the money.
    level() { return this.place().hard + this.day; }, // How hard the day is.
    stamp() { return this.where * 1000 + this.day; }, // One number for this day at this place.
    most() { return HEARTS + this.up.heart; },
    startDay() {
      this.clear(); this.plan = dayPlan(this.level()); this.plan.n = Math.max(this.plan.n, this.where ? 8 : 0) + 2 * this.up.sign; this.prize = 0; this.phase = 'day'; this.pt = 0; this.left = this.plan.n; this.came = 0; this.next = 1.6; this.gullIn = rand(12, 18);
      this.st = { sold: 0, tips: 0, perfect: 0, lost: 0, wrong: 0, joy: 0 }; setScore(0);
    },
    foeDay() { return this.where ? 2 : GULL_DAY; }, // The first day with a thief.
    news() {
      const l = TOPS.filter((q) => this.fresh[q] === this.stamp()).map((q) => NAME[q].toLowerCase()), v = this.level(), first = this.day === 1;
      if (this.day === this.foeDay()) return 'Watch out for the ' + FOES[this.place().foe].name + '!'; if (first && this.where) return 'New place, new toppings!';
      if (v === TWO_DAY) return 'New: some want two hot dogs'; if (v === THREE_DAY) return 'Now three at a time'; if (this.day === DAYS) return 'Last day before the prize!';
      return l.length ? 'New: ' + l.join(', ') : this.plan.n + ' customers today';
    },
    busy() { return this.phase === 'day'; },
    // A pause, or the phone takes the finger away: what is in the hand goes back to where it was.
    cancel() { this.drop(true); },
    stop() { this.here = false; this.drop(true); wash(); if (!TOUCH) ctx.canvas.style.cursor = ''; },
    finishNow() { if (this.phase === 'closing') this.toResult(); }, // Left at the "Closing time!" sign: the day counts.
    // Another finger lands while one plays. True: the first one holds something and keeps it, and this one can only shoo the
    // seagull. A thumb that just rests on the screen, on a tub or not, gives way.
    second(p) { const d = this.drag; if (!d || (d.far <= 10 && this.t - d.t0 > 0.3) || this.t - d.at > 4) return false; this.poke(p); return true; },
    repaint() { wash(); }, // The font came late: draw the kept pictures again.

    /* ---- Orders and customers ---- */
    order() {
      const have = TOPS.filter((t) => this.can(t)), first = this.day === 1 && !this.where, d = this.level(), o = { n: 1 }, some = Math.min(0.52, 2.6 / have.length); // some: with more toppings on the counter an order doesn't get longer and longer.
      let want;
      if (first && this.came < 2) want = this.came ? ['crispy', 'ket'] : ['ket'];
      else if (have.length > 3 && Math.random() < (have.length > 5 ? 0.12 : 0.22)) want = have; // Eina með öllu.
      else {
        want = have.filter(() => Math.random() < some);
        const fresh = have.filter((t) => this.fresh[t] === this.stamp());
        if (fresh.length && !fresh.some((t) => want.includes(t)) && Math.random() < 0.6) want.push(pick(fresh));
        if (!want.length && (d < 3 || Math.random() < 0.6)) want = [pick(have)];
      }
      for (const t of TOPS) o[t] = want.includes(t);
      o.k = TOPS.filter((t) => o[t]).length;
      if (d >= TWO_DAY && Math.random() < 0.26) o.n = 2;
      return o;
    },
    arrive() {
      const free = [1, 0, 2].filter((i) => !this.people.some((p) => p.slot === i && p.state !== 'gone' && p.state !== 'bye')).slice(0);
      const first = this.day === 1 && !this.where, open = first && this.st.sold + this.st.lost < 1 ? 1 : this.plan.slots;
      if (!free.length || this.people.filter((p) => p.state === 'in' || p.state === 'wait').length >= open) return false;
      const slot = pick(free), o = this.order(), used = this.people.map((p) => p.look);
      const look = pick(LOOKS.filter((l) => (l.at || 0) === this.where && !used.includes(l)));
      const wait = (this.plan.wait + o.k * (this.where ? 1.8 : 0.8)) * (o.n > 1 ? 1.45 : 1) * (1 + 0.12 * this.up.coffee) * (1 + 0.12 * this.tries) * (L.tall ? 1 : FAR) * (first && this.came < 2 ? 1.5 : 1);
      this.people.push({ slot, look, o, wait, left: wait, state: 'in', t: 0, from: slot === 0 ? -1 : slot === 2 ? 1 : pick([-1, 1]), miss: null, blink: rand(1, 4), pop: 0 });
      this.came++; return true;
    },
    // Is what's on the plate what the customer asked for? Gives back what is different.
    diff(p, o) { return STEPS.filter((t) => (t === 'saus' || o[t] ? !p[t] : p[t])); },
    extra(p, o) { return TOPS.filter((t) => p[t] && !o[t]); }, // On the hot dog, but not in the order.
    // Hand board i to the customer at slot. Without i (the keys) the board that fits is found by itself. Gives back whether it was taken.
    serve(slot, i, from) {
      const c = this.people.find((p) => p.slot === slot && p.state === 'wait'); if (!c) return false;
      const fits = (p) => p.bun && !this.diff(p, c.o).length;
      if (i === undefined) { i = this.on; if (!fits(this.plates[i])) { const j = this.plates.findIndex(fits); if (j >= 0) i = j; } }
      const p = this.plates[i], no = (w) => { this.say(L.px[slot], L.py + 84 * L.ps, w, '#fff', 1.1); c.shake = this.t; if (!from) p.wob = this.t; };
      if (!p.bun) { this.say(L.px[slot], L.py + 20, 'Nothing to give yet', '#fff', 0.8); snd.nope(); return false; }
      const d = this.diff(p, c.o), more = this.extra(p, c.o);
      if (d.length) { c.miss = d; c.missT = this.t; } // The order shows what is different.
      if (more.length) { c.left -= c.wait * 0.12; this.st.wrong++; this.breakRow(); no('No ' + NAME[more[0]].toLowerCase() + ', please!'); snd.wrong(); return false; }
      if (d.length) { no('And ' + NAME[d[0]].toLowerCase() + ', please!'); snd.nope(); return false; } // Only something missing: that costs nothing.
      const perfect = c.left / c.wait > GREEN ? 1 : 0; if (perfect) { this.st.perfect++; this.nice = (this.nice || 0) + 1; } else this.nice = 0;
      this.learn('give'); const joy = clamp(c.left / c.wait, 0, 1), before = this.mult();
      this.streak++; const m = this.mult(), pay = this.pay(), tip = Math.round(TIP * joy * [1, 1.5, 2, 3][this.up.tips]);
      const sum = Math.round((PRICE + this.up.best + TOPPING * c.o.k + NICE * perfect + tip) * pay) * m, b = L.boards[i];
      this.money += sum; this.earned += sum; this.st.sold++; this.st.tips += Math.round(tip * pay) * m; this.st.joy += joy; this.served++;
      if (this.up.scoot && this.st.sold % [0, 5, 3][this.up.scoot] === 0) { this.money += sum; this.earned += sum; this.ride = this.t; this.say(L.W / 2, L.cy - 60 * L.ps, 'Scooter! +' + usd(sum), '#8ff0ff', 1.5); snd.scoot(); } setScore(this.earned); // It takes one more of the same along.
      this.fx.push({ kind: 'dog', p: { ...p }, x: from ? from.x : b.x, y: from ? from.y : b.y + 4, w: b.hw, tx: L.px[slot], ty: L.py + 38 * L.ps, t: 0, d: from ? 0.18 : 0.28 });
      this.say(L.px[slot], L.py - 66 * L.ps, '+' + usd(sum), '#ffd84a', 1.25); this.coins(L.px[slot], L.py + 40, Math.min(9, 3 + Math.floor(sum / 6 / pay)));
      snd.money(m); if (m > before) { snd.streak(); this.say(L.W / 2, L.cy - 24, m + ' times the money!', '#ff9a3c', 1.6); }
      if (perfect) { snd.perfect(this.nice - 1); this.say(L.px[slot], L.py - 100 * L.ps, 'PERFECT!', '#5ff09a', 1.1); if (!calm()) for (let n = 0; n < 12; n++) this.bits.push({ k: 'star', x: L.px[slot], y: L.py + 10 * L.ps, vx: rand(-190, 190), vy: rand(-230, 10), a: 0, life: rand(0.4, 0.7), s: L.ps * 1.3 }); }
      this.gone(i); this.save(); if (this.plates.length > 1) { const j = this.plates.findIndex((q) => q.saus); if (j >= 0) this.on = j; }
      c.o = { ...c.o, n: c.o.n - 1 };
      if (c.o.n > 0) { c.left = Math.min(c.wait, c.left + c.wait * 0.3); c.pop = this.t; } else { c.state = 'yum'; c.t = 0; this.left--; }
      return true;
    },
    mult() { return this.streak >= TIMES3 ? 3 : this.streak >= TIMES2 ? 2 : 1; },
    breakRow() { if (this.streak > 0 && this.luck > 0) { this.luck--; this.say(L.W / 2, L.cy - 24, 'Lucky! The row goes on', '#5ff09a', 1.6); } else this.streak = 0; },
    lose(c) {
      c.state = 'mad'; c.t = 0; this.left--; this.st.lost++; this.hearts--; this.breakRow(); this.broke = this.t; snd.mad(); this.say(L.px[c.slot], L.py - 74 * L.ps, 'I give up!', '#ff6a5c', 1.1);
      if (this.hearts <= 0) for (const p of this.people) if (p !== c && (p.state === 'wait' || p.state === 'in')) { p.state = 'mad'; p.t = -rand(0.1, 0.4); }
    },

    // What only some places have. Ice cream: who is about to give up gets one and waits on.
    iceCream(c) { this.ices--; c.left = c.wait * 0.55; c.ice = this.t; this.say(L.px[c.slot], L.py - 74 * L.ps, 'Ice cream!', '#ffb8e0', 1.3); snd.ice(); },
    // Goal: everybody is happy, and for a while everything pays double.
    goal(dt) { this.goalIn -= dt; if (this.goalIn > 0 || this.cheer > this.t) return; this.goalIn = rand(26, 36); this.cheer = this.t + [0, 8, 14][this.up.goal]; for (const c of this.people) if (c.state === 'wait') { c.left = Math.min(c.wait, c.left + c.wait * 0.2); c.pop = this.t; } this.say(L.W / 2, L.cy - 60 * L.ps, 'GOAL! Double pay!', '#ffd84a', 2); snd.goal(); if (!calm()) for (let n = 0; n < 26; n++) this.bits.push({ k: 'star', x: rand(0, L.W), y: rand(L.aw, L.cy * 0.6), vx: rand(-120, 120), vy: rand(-160, 60), a: 0, life: rand(0.5, 1.1), s: L.ps * 1.3 }); },
    // The teleporter: a hot dog that is right for somebody goes there by itself.
    beam(dt) { this.plates.forEach((p, i) => { const c = p.bun && p.saus && !(this.drag && this.drag.k === 'dog' && this.drag.i === i) && !this.pours.some((q) => q.p === p) && this.people.filter((q) => q.state === 'wait' && !this.diff(p, q.o).length).sort((a, b) => a.left - b.left)[0]; if (!c) p.zap = 0; else if ((p.zap = (p.zap || 0) + dt) > 0.45) { const b = L.boards[i]; snd.beam(); this.serve(c.slot, i, { x: b.x, y: b.y }); } }); },

    /* ---- The counter ---- */
    can(t) { if (!TOPS.includes(t)) return true; const p = this.place(); return p.start.includes(t) || (this.up[t] > 0 && p.shop.includes(t)); }, // A topping: is it open here?
    learn(k) { if (!this.knows[k]) { this.knows[k] = 1; this.save(); } }, // Done once: no help with it any more.
    plate() { return this.plates[this.on]; },
    home(k, i) { return k === 'dog' ? { x: L.boards[i].x, y: L.boards[i].y + 4 } : k === 'pot' ? L.pot : L.tubs[k] || L.bottles[k]; },
    hot() { return this.pot.find((s) => s.heat >= 1 && !s.held); },
    slot(k) { return k === 'pot' ? 'saus' : k; }, // What a thing from the counter is on the hot dog.
    takes(k, i) { const p = this.plates[i]; return !!p && (k === 'bun' ? !p.bun : !!p.bun && !p[this.slot(k)]); }, // Is there room for it on board i?

    /* ---- Help ----
       step(i) is the next thing to do for board i, for the customer it is for (its goal). Each kind of thing is shown only the
       first time in a player's life (knows): then it lights up with its name, and a hand shows where to drag it (guide()). */
    aim(i) {
      const p = this.plates[i], begun = STEPS.some((t) => p[t]), free = this.people.filter((c) => c.state === 'wait' && !this.extra(p, c.o).length && this.plates.filter((q, j) => j !== i && q.goal === c && STEPS.some((t) => q[t])).length < c.o.n);
      if (p.goal && free.includes(p.goal) && (begun || this.drag)) return p.goal; // Once begun it stays with the same customer.
      return p.goal = free.sort((a, b) => (begun ? this.diff(p, a.o).length - this.diff(p, b.o).length : 0) || a.left - b.left)[0] || null;
    },
    step(i) { // k: what to put on board i. Or 'give' to customer c, 'bin', 'wait' for a sausage, or null: nothing to do.
      const p = this.plates[i], c = this.aim(i), some = this.people.filter((q) => q.state === 'wait'); if (!p.bun) return c || this.left > 0 ? { k: 'bun', i, c } : null;
      if (!c) return some.length && some.every((q) => this.extra(p, q.o).length) ? { k: 'bin', i } : null; const miss = this.diff(p, c.o); if (!miss.length) return { k: 'give', i, c };
      const can = miss.filter((q) => q !== 'saus' || this.hot() || (this.drag && this.drag.k === 'pot')), t = can.find((q) => !this.knows[q === 'saus' ? 'pot' : q]) || can[0]; return { k: t === 'saus' ? 'pot' : t || 'wait', i, c };
    },
    teach() { const s = this.step(this.on); return s && s.k !== 'wait' && !this.knows[s.k] ? s : null; }, // Only about the marked board: that is where the keys put things.
    // Something lands on board i. Gives back whether it could.
    put(k, i, s, from) {
      const p = this.plates[i], b = L.boards[i], no = (w) => { this.no(k, w, b); return false; }; if (!p) return false; this.on = i;
      if (k === 'bun') { if (p.bun) return no('One is there already'); p.bun = this.t; snd.bun(); this.learn(k); return true; }
      if (!p.bun) { this.bunT = this.t; return no('Bun first'); }
      if (k === 'pot') { if (p.saus) return no('It has a sausage'); if (!s) return no('Not hot yet'); s.heat = 0; s.t = this.t; s.held = false; p.saus = this.t; snd.sausage(); this.learn(k); return true; }
      if (p[k]) return no('It has that'); p[k] = this.t; this.learn(k);
      if (SAUCE[k]) { const h = this.home(k), q = from || h; this.pours = this.pours.filter((v) => v.k !== k); this.pours.push({ k, i, p, t: 0, x: q.x, y: q.y }); return true; }
      if (BIT[k].soft) snd.chop(); else snd.crunch();
      for (let n = 0; n < BIT[k].fall; n++) this.bits.push({ k, x: b.x + rand(-0.42, 0.42) * b.hw, y: b.y - b.hw * 0.3 - rand(0, 30), vx: rand(-20, 20), vy: rand(40, 140), a: rand(0, 6), end: b.y + rand(-0.1, 0.16) * b.hw, s: b.hw / 200 });
      return true;
    },
    take(k) { // A key: the thing goes straight to the board. With two it is the marked one, or the other if there is no room for it.
      if (!this.busy()) return; if (!this.can(k)) return this.no(k, 'Unlock it in the shop');
      const held = this.drag && this.drag.k === 'dog' ? this.drag.i : -1, l = this.plates.map((p, i) => i).filter((i) => i !== held).sort((a, b) => (b === this.on) - (a === this.on)); if (!l.length) return; // That one is in the air.
      if (k === 'pot' && !this.hot() && l.some((i) => this.takes(k, i))) return this.no('pot', 'Not hot yet');
      const room = l.find((i) => this.takes(k, i)); this.put(k, room !== undefined ? room : l[0], k === 'pot' ? this.hot() : null);
    },
    no(k, words, at) { this.shakeK = k; this.shakeT = this.t; const q = at || this.home(k, this.on); if (q) this.say(q.x, q.y - (at ? at.h * 0.3 : 44 * L.u), words, '#fff', 0.75); snd.nope(); },
    gone(i) { this.plates[i] = emptyPlate(); if (this.drag && this.drag.k === 'dog' && this.drag.i === i) this.drag = null; }, // Also when a key took the hot dog that is in the hand.
    bin(i = this.on, from) { if (!this.busy()) return; const p = this.plates[i]; if (!p.bun) return; const b = L.boards[i]; this.fx.push({ kind: 'dog', p: { ...p }, x: from ? from.x : b.x, y: from ? from.y : b.y + 4, w: b.hw, tx: L.bin.x, ty: L.bin.y - 30 * L.bin.s, t: 0, d: 0.22 }); this.gone(i); snd.bin(); this.binT = this.t; this.learn('bin'); },
    shoo() { const q = this.gull; if (!q || q.off || q.got) return false; q.off = true; q.t = 0; q.x0 = q.x; q.y0 = q.y; snd.flap(); const v = Math.round(this.pay()); this.knows[this.place().foe] = 1; this.money += v; this.earned += v; setScore(this.earned); this.save(); this.say(q.x, q.y - 40, 'Shoo! +$' + v, '#fff', 0.9); return true; },

    /* ---- Picking things up ----
       drag: k is what is in the hand ('dog' = the hot dog of board i), x and y the finger or mouse, ix and iy where the thing
       itself counts (above a finger, so it can be seen), px and py where it is drawn (it swings after the hand). */
    grab(p) { // The nearest thing: a finger just beside it takes it too.
      let k = null, i = 0, far = 30 * Math.max(1, L.u); const near = (q, what, no) => { const v = off(p.x, p.y, q); if (v < far) { far = v; k = what; i = no; } };
      for (const t in L.tubs) near(L.tubs[t], t); near(L.pot, 'pot'); for (const t in L.bottles) { const q = L.bottles[t]; near({ x: q.x, y: q.y - 6 * q.s, w: 50 * q.s, h: 100 * q.s }, t); }
      this.plates.forEach((q, n) => near(L.boards[n], 'dog', n)); near({ x: L.bin.x, y: L.bin.y, w: 66 * L.bin.s, h: 80 * L.bin.s }, 'bin');
      const bun = this.plates.some((q) => q.bun); if (k === 'bin') { if (bun) this.say(L.bin.x, L.bin.y - 50 * L.bin.s, 'Drag it here', '#fff', 0.8); return; }
      if (!k) { const c = this.people.find((q) => q.state === 'wait' && p.y > L.aw && p.y < L.cy && Math.abs(p.x - L.px[q.slot]) < (L.px[1] - L.px[0]) / 2); if (c && bun) this.say(L.px[c.slot], L.py + 84 * L.ps, 'Drag it to me', '#fff', 0.8); return; }
      if (k === 'dog') { this.on = i; if (!this.plates[i].bun) return; } else if (!this.can(k)) return this.no(k, 'Unlock it in the shop');
      const s = k === 'pot' ? this.hot() : undefined; if (k === 'pot') { if (!s) return this.no('pot', 'Not hot yet'); s.held = true; }
      const h = this.home(k, i); this.back = null; this.pours = this.pours.filter((q) => q.k !== k); this.drag = { k, i, s, px: h.x, py: h.y, x0: p.x, y0: p.y, t0: this.t, at: this.t, far: 0 }; snd.pick(); this.move(p);
    },
    move(p) { const d = this.drag; if (!d) return; d.at = this.t; d.x = d.ix = p.x; d.y = p.y; d.iy = p.y - (TOUCH ? (d.k === 'dog' ? 30 : 44) : 0); d.far = Math.max(d.far, Math.hypot(p.x - d.x0, p.y - d.y0)); const q = this.gull; if (q && !q.off && !q.got && d.far > 10 && Math.hypot(p.x - q.x, p.y - q.y) < 56 * Math.max(L.u, 0.8)) this.shoo(); }, // Waving at the seagull with full hands works too.
    /* Where a thing lands if it is let go now. It doesn't have to be on the board: near it is enough, and so is more than half of
       the way there. Only what stays at its own place, or goes away from the board, flies back. */
    boardAt(d) {
      if (d.far <= 10) return -1; const over = [...Object.values(L.tubs), L.pot, ...Object.values(L.bottles), L.bin].some((q) => off(d.x, d.y, { x: q.x, y: q.y, w: q.w || 64 * q.s, h: q.h || 96 * q.s }) === 0), room = L.tall ? 110 : 160 * L.u;
      let best = -1, far = 1e9; L.boards.forEach((b, i) => {
        if (i >= this.plates.length) return; const v = off(d.x, d.y, b), near = Math.min(v, off(d.ix, d.iy, b)); const away = (d.x - d.x0) * (b.x - d.x0) + (d.y - d.y0) * (b.y - d.y0) <= 0;
        if (v && v > off(d.x0, d.y0, b) * 0.55 && (over || away || near > room)) return;
        const w = v + (v && !this.takes(d.k, i) ? 1e4 : 0); if (w < far) { far = w; best = i; } // Beside two boards: the one that has room for it.
      }); return best;
    },
    // Who gets the hot dog in the hand: it only has to be on its way up to the customers. The nearest one takes it, but one that
    // is wrong for them only if it is let go at them. Over a board it stays on the boards.
    guestAt(d) {
      const b = L.boards[d.i]; if (d.far <= 10 || (d.y > L.cy && d.y0 - d.y < (b.y - L.cy) * 0.42) || this.plates.some((p, i) => off(d.x, d.y, L.boards[i]) === 0)) return null; const sp = L.px[1] - L.px[0], away = (c) => Math.abs(d.x - L.px[c.slot]);
      const l = this.people.filter((c) => c.state === 'wait').sort((x, y) => away(x) - away(y)), c = l[0], fit = l.find((q) => !this.diff(this.plates[d.i], q.o).length);
      if (!c || away(c) >= sp * 0.75) return fit || null; return fit && away(c) > sp * 0.3 && away(fit) < sp * 0.95 ? fit : c; // Between two customers, or at nobody: the one who asked for it.
    },
    overBin(d) { return d.far > 10 && Math.min(Math.hypot(d.x - L.bin.x, d.y - L.bin.y), Math.hypot(d.ix - L.bin.x, d.iy - L.bin.y)) < 84 * L.bin.s; },
    otherBoard(d) { return d.far > 10 ? this.plates.findIndex((p, i) => i !== d.i && off(d.x, d.y, L.boards[i]) === 0) : -1; },
    drop(lost) { // lost: not let go by the player (a pause, a call), so nothing is given, thrown away or put on.
      const d = this.drag; if (!d) return; this.drag = null; if (d.s) d.s.held = false; const at = { x: d.px, y: d.py }, home = () => { this.back = { k: d.k, i: d.i, ...at, turn: d.turn || 0, t: 0 }; }; if (lost) return home(); // It flies back to where it was.
      if (d.far <= 10) { const h = this.home(d.k, d.i); if (this.t - d.t0 < 0.4) this.say(h.x, h.y - (d.k === 'dog' ? 50 : 46) * L.u, d.k === 'dog' ? 'Drag it to them' : 'Hold and drag', '#fff', 0.8); return home(); }
      if (d.k !== 'dog') { const i = this.boardAt(d); if (i < 0 || !this.put(d.k, i, d.s, at)) home(); return; }
      const p = this.plates[d.i]; if (!p || !p.bun) return; if (this.overBin(d)) return this.bin(d.i, at); const c = this.guestAt(d), j = this.otherBoard(d);
      if (c) { if (!this.serve(c.slot, d.i, at)) home(); } else if (j >= 0) { [this.plates[d.i], this.plates[j]] = [this.plates[j], p]; for (const q of this.pours) q.i = this.plates.indexOf(q.p); this.on = j; snd.bun(); } else home();
    },
    /* ---- Fingers, mouse and keys ----  The shell calls press(true) and then point() when a finger lands (js/arcade.js). */
    press(down, lost) { if (down) this.armed = true; else { this.armed = false; this.drop(lost === true); this.show(); } },
    point(p) { this.mouse = p; if (this.armed) this.pressAt(p); else this.move(p); this.show(); },
    show() { if (!TOUCH) ctx.canvas.style.cursor = this.cursor(); }, // The hand that grabs.
    pressAt(p) {
      this.armed = false;
      if (!this.busy()) { const b = this.btns.find((q) => inBox(p, q)); if (b) this.button(b.id); return; }
      if (this.pt < 0.3 || this.poke(p)) return; this.drop(true); this.grab(p); // Another finger took over: what the first one held goes home.
    },
    // A tap on the seagull. A second finger may do this while the first one drags.
    poke(p) { const q = this.gull; return !!(this.busy() && q && !q.off && !q.got && Math.hypot(p.x - q.x, p.y - q.y) < 84 * Math.max(L.u, 0.8) && this.shoo()); },
    key(e, down) {
      const c = e.code; if (!down || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((c === 'Tab' || c === 'Backspace') && this.busy() && e.preventDefault) e.preventDefault(); // They would jump to a button of the page, or go back.
      if (e.repeat) return;
      if (!this.busy()) {
        const no = /^(Digit|Numpad)\d$/.test(c) ? (Number(c.slice(-1)) + 9) % 10 : -1, step = { ArrowRight: 1, ArrowLeft: -1 }[c];
        if (this.phase === 'shop' && no >= 0) { const u = this.wares()[no]; if (u) this.button('buy-' + u.id); return; } if (this.phase === 'map' && PLACES[no]) return this.button('go-' + no);
        if (this.phase === 'shop' && step) return this.button('tab-' + (this.tab + step + TABS.length) % TABS.length); if (c === 'KeyM' && this.phase !== 'result') return this.button(this.phase === 'map' ? 'shop' : 'map');
        if (c === 'Enter' || c === 'Space' || c === 'NumpadEnter') { const b = this.btns.find((q) => q.main); if (b) this.button(b.id); } return;
      }
      if (this.pt < 0.3) return;
      const m = this.keys()[/^(Digit|Numpad)[1-9]$/.test(c) ? c.slice(-1) : 0];
      if (m) { this.take(m); return; }
      if (c === 'KeyQ') this.serve(0); else if (c === 'KeyW') this.serve(1); else if (c === 'KeyE') this.serve(2);
      else if (c === 'Backspace' || c === 'KeyX' || c === 'Delete') this.bin();
      else if (c === 'Space') this.shoo(); else if ((c === 'KeyR' || c === 'Tab') && this.plates.length > 1) { this.on = 1 - this.on; snd.tick(); }
    },
    keys() { const { dry: d, wet: w } = this.place(); return { 1: 'bun', 2: d[0], 3: d[1], 4: 'pot', 5: w[0], 6: w[1], 7: w[2], 8: d[2], 9: w[3] }; }, // The number keys. What they put on is not the same everywhere.
    button(id) {
      if (this.pt < (this.phase === 'shop' && !this.quick ? 0.7 : 0.35)) return; // A double click on the last card must not buy or skip anything.
      if (id === 'open') { snd.bell(); this.startDay(); }
      else if (id === 'shop') { snd.tick(); const quick = this.phase === 'map'; this.openShop(); this.quick = quick; }
      else if (id === 'map') { snd.tick(); this.clear(); this.phase = 'map'; this.pt = 0; }
      else if (id.startsWith('tab-')) { snd.tick(); this.tab = Number(id.slice(4)); }
      else if (id.startsWith('go-')) this.go(Number(id.slice(3)));
      else if (id === 'again') { snd.tick(); if (this.t - this.sure < 3) { this.sure = -9; this.wipe(true); } else this.sure = this.t; } // Asks once more first.
      else if (id.startsWith('buy-')) {
        const u = SHOPS[this.where].find((q) => q.id === id.slice(4)); if (!u) return; const n = this.up[u.id]; if (n >= u.cost.length || (this.boughtId === u.id && this.t - this.bought < 0.4)) return; if (this.money < u.cost[n]) { this.poor = this.t; this.poorId = u.id; snd.nope(); return; }
        this.money -= u.cost[n]; this.up[u.id]++; if (u.top) this.fresh[u.id] = this.stamp(); this.bought = this.t; this.boughtId = u.id; this.save(); snd.buy();
      }
    },
    wares(tab = this.tab) { return SHOPS[this.where].filter((u) => u.tab === tab && (u.id !== 'scare' || this.where || this.day >= GULL_DAY)); }, // No scarecrow before the seagull.
    affords(u) { return this.up[u.id] < u.cost.length && this.money >= u.cost[this.up[u.id]]; },
    openShop() { this.clear(); this.phase = 'shop'; this.pt = 0; this.quick = false; },
    // Move the stand. The first time it costs money, after that you can go back and forth. The money comes along, what you bought stays there.
    go(i) {
      const p = PLACES[i]; if (!p || i === this.where) return; if (!this.own[i]) { if (this.money < p.cost) { this.poor = this.t; this.poorId = p.id; snd.nope(); return; } this.money -= p.cost; this.own[i] = 1; snd.streak(); }
      this.days[this.where] = this.day; this.where = i; this.up = this.ups[i]; this.day = this.days[i]; this.tries = 0; this.tab = 0;
      this.bought = this.t; this.boughtId = p.id; wash(); this.save(); snd.buy();
    },

    /* ---- Every step ---- */
    update(dt) {
      if (this.late) { this.reset(); snd.nope(); return; } // The other tab is further.
      this.t += dt; this.pt += dt; this.shown += (this.earned - this.shown) * Math.min(1, dt * 9);
      for (const f of this.fx) f.t += dt; this.fx = this.fx.filter((f) => f.t < f.d);
      for (const b of this.bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 620 * dt; b.a += dt * 5; if (b.life !== undefined) b.life -= dt; }
      this.bits = this.bits.filter((b) => (b.life !== undefined ? b.life > 0 : b.y < b.end));
      if (this.phase !== 'day' && this.phase !== 'closing') return;
      for (const s of this.pot) if (s.heat < 1) { s.heat = Math.min(1, s.heat + dt / HOT * (1 + 0.5 * this.up.heat)); if (s.heat >= 1) { s.ready = this.t; snd.blub(); } }
      for (const q of this.pours) { if (q.t < RUN && (this.plates[q.i] !== q.p || (this.drag && this.drag.k === 'dog' && this.drag.i === q.i))) q.t = RUN; q.t += dt; if (q.t < RUN) snd.squirt(q.t / RUN); } this.pours = this.pours.filter((q) => q.t < RUN + 0.18); // The bottle runs along the hot dog and flies home.
      if (this.up.buns && this.phase === 'day') this.plates.forEach((p, i) => { if (!p.bun && (p.wait += dt) > 0.35 && !(this.gull && this.gull.got && this.gull.t < 0.6)) { p.bun = this.t; snd.bun(); } });
      if (this.up.hand && this.phase === 'day') this.plates.forEach((p, i) => { const h = p.bun && !p.saus && !(this.drag && (this.drag.k === 'pot' || (this.drag.k === 'dog' && this.drag.i === i))) && this.hot(); if (!h) p.robot = 0; else if ((p.robot = (p.robot || 0) + dt) > 0.5) { h.heat = 0; h.t = this.t; p.saus = this.t; this.knows.pot = 1; snd.sausage(); } }); // The sausage robot.
      if (this.phase === 'day') { if (this.up.goal) this.goal(dt); if (this.up.tele) this.beam(dt); }
      const d = this.drag; if (d) { const k = 1 - Math.exp(-dt * 30), to = d.k === 'dog' ? -1 : this.boardAt(d); d.px += (d.ix - d.px) * k; d.py += (d.iy - d.py) * k; d.turn = (d.turn || 0) + ((SAUCE[d.k] && to >= 0 && this.takes(d.k, to) ? 1 : 0) - (d.turn || 0)) * (1 - Math.exp(-dt * 18));
        const want = !['bun', 'pot', 'dog'].includes(d.k) ? 1 : to >= 0 ? 0.94 : 0.58; d.z = d.z === undefined ? (d.k === 'dog' ? 1 : want) : d.z + (want - d.z) * (1 - Math.exp(-dt * 14)); } // Big things are smaller on the way, so they don't hide the customer, the bin or the tubs.
      if (this.back && (this.back.t += dt) > 0.16) this.back = null;
      for (const c of this.people) {
        c.t += dt; c.blink -= dt; if (c.blink < -0.12) c.blink = rand(1.5, 5);
        if (c.state === 'in' && c.t > 0.9) { c.state = 'wait'; c.t = 0; c.pop = this.t; snd.bell(); }
        else if (c.state === 'wait') { const was = c.left / c.wait; c.left -= dt; if (was > 0.3 && c.left / c.wait <= 0.3) { snd.note(180, 0.2, 'sawtooth', 0.04, 0, 130); } if (this.ices > 0 && c.left < c.wait * 0.1) this.iceCream(c); if (c.left <= 0) this.lose(c); }
        else if (c.state === 'yum' && c.t > 0.95) { c.state = 'bye'; c.t = 0; } else if (c.state === 'mad' && c.t > 0.55) { c.state = 'bye'; c.t = 0; c.angry = true; }
        else if (c.state === 'bye' && c.t > 1.1) c.state = 'gone';
      }
      this.people = this.people.filter((c) => c.state !== 'gone');
      if (this.phase === 'closing') { if (this.gull) this.birds(dt); if (this.pt > 1.5 && !this.people.length) this.toResult(); return; }
      if (this.came < this.plan.n && this.hearts > 0) { this.next -= dt; const quiet = !this.people.some((c) => c.state === 'in' || c.state === 'wait'); if (quiet && this.next > 0.8 && this.came > 0) this.next = 0.8; if (this.next <= 0) this.next = this.arrive() ? this.plan.gap * (L.tall ? 1 : FAR) * rand(0.8, 1.25) : 0.25; }
      this.birds(dt);
      if (this.left <= 0 || this.hearts <= 0) { this.phase = 'closing'; this.pt = 0; if (this.hearts > 0 && this.day === DAYS) { this.prize = this.place().prize; this.money += this.prize; } this.save({ best: Math.max(this.best, this.earned), ...(this.hearts > 0 ? { day: this.day + 1, tries: 0 } : { tries: Math.min(5, this.tries + 1) }) }); /* The day counts from here, also if the page is closed at the sign. */ this.back = null; if (this.drag && this.drag.s) this.drag.s.held = false; this.drag = null; const w = this.gull; if (w && !w.off && !w.got) { w.off = true; w.t = 0; w.x0 = w.x; w.y0 = w.y; } }
    },
    birds(dt) {
      if (this.day < this.foeDay()) { this.gull = null; return; } const walks = FOES[this.place().foe].walks;
      let q = this.gull; const free = (p, i) => p && p.saus && !(this.drag && this.drag.k === 'dog' && this.drag.i === i), target = () => (free(this.plates[this.on], this.on) ? this.on : this.plates.findIndex(free)); // A hot dog in the hand is safe.
      if (!q) {
        this.gullIn -= dt * [1, 0.45, 0.25][this.up.scare];
        if (this.gullIn <= 0 && target() >= 0) { const side = pick([-1, 1]); q = this.gull = { i: target(), t: 0, side, x: side < 0 ? -80 : L.W + 80, y: walks ? L.boards[0].y : L.aw + 70 }; q.x0 = q.x; q.y0 = q.y; this.gullIn = rand(18, 28); snd.foe(this.place().foe); }
        return;
      }
      q.t += dt;
      if (q.off) { q.x = q.x0 + q.side * q.t * 520 * Math.max(1, L.u); q.y = walks ? q.y0 : q.y0 - q.t * 380 + Math.sin(q.t * 20) * 6; if (q.t > 1.3) this.gull = null; return; }
      if (q.got) { q.x += q.side * dt * 460; if (!walks) q.y -= dt * 330; if (q.t > 1.6) this.gull = null; return; }
      const i = free(this.plates[q.i], q.i) ? q.i : -1; if (i < 0) { q.off = true; q.t = 0; q.x0 = q.x; q.y0 = q.y; return; }
      const b = L.boards[i], k = clamp(q.t / DIVE, 0, 1), e = k * k * (3 - 2 * k); // It circles in and lands on the hot dog.
      q.x = lerp(q.x0, b.x + q.side * b.hw * 0.2 * (1 - k), e) + (walks ? 0 : Math.sin(q.t * 3) * 26 * (1 - k)); q.y = walks ? lerp(q.y0, b.y - 20 * L.u, e) : lerp(q.y0, b.y - 34 * L.u, e) + Math.sin(q.t * 5) * 14 * (1 - k); q.k = k;
      if (k >= 1) { q.got = { ...this.plates[i] }; this.plates[i] = emptyPlate(); q.t = 0; snd.foe(this.place().foe); this.say(b.x, b.y - 20, 'Stolen!', '#ff6a5c', 1.1); }
    },
    toResult() {
      const s = this.st, won = this.hearts > 0; this.phase = 'result'; this.pt = 0; this.won = won;
      const joy = s.sold ? s.joy / s.sold : 0; this.stars = !won ? 0 : s.lost === 0 && joy >= 0.42 ? 3 : s.lost <= 1 ? 2 : 1;
      this.rec = won && this.earned > this.best && this.best > 0; if (this.earned > this.best) this.best = this.earned;
      if (won) this.day++; this.tries = won ? 0 : Math.min(5, this.tries + 1); this.save(); snd.done(won); if (Arcade.ended) Arcade.ended(this.earned); // tries: a day that comes again is a little kinder every time.
    },
    say(x, y, text, col, d) { this.fx.push({ kind: 'say', x, y, text, col, t: 0, d }); },
    coins(x, y, n) { for (let i = 0; i < n; i++) this.fx.push({ kind: 'coin', x: x + rand(-24, 24), y: y + rand(-16, 16), t: -i * 0.05, d: 0.6 }); },

    draw() { layout(); drawAll(); },
    at(k) { layout(); if (typeof k === 'number') return { x: L.px[k], y: L.py }; return k === 'pot' ? L.pot : k === 'bin' ? L.bin : L.tubs[k] || L.bottles[k]; }, // For the test scripts: where a thing is.
    board(i) { layout(); return L.boards[i]; },
    top() { layout(); return L.hud; }, // Where the hearts and the money are, for a shell that puts its own button beside them (inset).
    // What the mouse should look like where it is now. The shell asks this.
    cursor() {
      if (this.drag) return 'grabbing'; const p = this.mouse; if (!p) return 'default'; if (!this.busy()) return this.btns.some((b) => inBox(p, b)) ? 'pointer' : 'default';
      const near = (q, w, h) => Math.abs(p.x - q.x) < w / 2 && Math.abs(p.y - q.y) < h / 2; if (this.gull && !this.gull.off && Math.hypot(p.x - this.gull.x, p.y - this.gull.y) < 70) return 'pointer';
      return Object.entries(L.tubs).some(([k, q]) => this.can(k) && near(q, q.w, q.h)) || near(L.pot, L.pot.w, L.pot.h) || Object.entries(L.bottles).some(([k, q]) => this.can(k) && near(q, 60 * q.s, 100 * q.s)) || this.plates.some((q, i) => q.bun && near(L.boards[i], L.boards[i].w, L.boards[i].h)) ? 'grab' : 'default';
    },
  };
  game.up = game.ups[0];
  const off = (x, y, q) => Math.hypot(Math.max(0, Math.abs(x - q.x) - q.w / 2), Math.max(0, Math.abs(y - q.y) - q.h / 2)); // How far a point is from a box, 0 inside it.
  const inBox = (p, b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

  /* ---------- 5. Drawing things ----------
     g is where the drawing goes: the screen, or a layer. Things that don't move are painted once into a layer (layer())
     and then only copied. The layers are thrown away when the screen changes size, a layer with another `ver` is painted again. */
  let g = ctx, D = 1, flakes = null;
  const store = new Map();
  function wash() { store.forEach((l) => { l.width = l.height = 0; }); store.clear(); }
  function layer(key, ver, w, h, paint, soft = 1) {
    const d = D * soft; let l = store.get(key); if (l && l.ver === ver && l.d === d) return l;
    if (!l) { l = document.createElement('canvas'); store.set(key, l); }
    l.width = Math.max(1, Math.ceil(w * d)); l.height = Math.max(1, Math.ceil(h * d)); l.ver = ver; l.d = d; l.w = l.width / d; l.h = l.height / d;
    const was = g; g = l.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); paint(); g = was; return l;
  }
  const put = (l, x, y) => g.drawImage(l, x, y, l.w, l.h);
  const rr = (x, y, w, h, r) => { r = Math.max(0, Math.min(r, w / 2, h / 2)); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const el = (x, y, a, b, r = 0) => { g.beginPath(); g.ellipse(x, y, Math.max(0, a), Math.max(0, b), r, 0, TAU); };
  const fill = (f) => { g.fillStyle = f; g.fill(); }, stroke = (c, w) => { g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
  const line = (...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); };
  const lin = (x0, y0, x1, y1, ...st) => { const q = g.createLinearGradient(x0, y0, x1, y1); st.forEach((s, i) => q.addColorStop(i / (st.length - 1), s)); return q; };
  function text(t, x, y, s, col, o = {}) {
    g.font = '400 ' + s + 'px ' + FONT; g.textAlign = o.al || 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    if (o.max) { const w = g.measureText(t).width; if (w > o.max) { s *= o.max / w; g.font = '400 ' + s + 'px ' + FONT; } }
    if (o.out) { g.strokeStyle = o.out; g.lineWidth = o.ow || s * 0.26; g.strokeText(t, x, y); } g.fillStyle = col; g.fillText(t, x, y);
  }
  // Its own dice, always the same row, so onions and houses don't jump about.
  let sd = 7; const rnd = (a = 0, b = 1) => a + (sd = (sd * 16807) % 2147483647) / 2147483647 * (b - a);

  const LOOKS = [
    { coat: '#f2ece0', wool: ['#f2ece0', '#6b4a34', '#2f2a2c'], skin: '#f6c9a4', hat: '#2f7f8c', hat2: '#f3efe4' },
    { coat: '#ff8a1f', skin: '#e9b48c', hair: '#5a3420', camera: 1 },
    { coat: '#6a4a9c', skin: '#f3c0a0', hair: '#d9dbe4', knot: 1, glasses: '#5a3b7a', scarf: '#d8323c', brow: '#8f93a3' },
    { coat: '#2f8f5b', skin: '#8d5a3b', hair: '#1f1714', scarf: '#ffd23f' },
    { coat: '#d8323c', skin: '#f1bf9a', hat: '#ffd23f', hat2: '#ffffff', hair: '#c9752a', long: 1 },
    { coat: '#3d6db5', skin: '#c98d62', hair: '#2a1a14', beard: '#2a1a14' },
    { coat: '#3a3f55', wool: ['#3a3f55', '#e9eef8', '#8fb4e8'], skin: '#ffd9bd', hair: '#e8c15a', long: 1 },
    { coat: '#e86aa0', skin: '#6e4530', hat: '#7f4f9b', hat2: '#ffd0e4' },
    { coat: '#ffd23f', skin: '#f3c7a6', hair: '#8c4a22', glasses: '#26303f', beard: '#8c4a22' },
    { coat: '#8fc7e8', skin: '#a86d47', hair: '#3a2219', knot: 1, scarf: '#ff8a1f' },
    // at: the place they live at, when it isn't the harbour.
    { at: 1, coat: '#ff6b81', skin: '#f1bf9a', hair: '#6a3d20', long: 1, shades: '#2a2233' },
    { at: 1, coat: '#fff3d6', skin: '#c98d62', straw: '#e02b5b' },
    { at: 1, coat: '#1fb8a6', skin: '#e9b48c', hair: '#e8c15a', shades: '#c22f5a' },
    { at: 1, coat: '#8a5bd6', skin: '#f3c0a0', hair: '#d9dbe4', straw: '#2f8fd0', glasses: '#5a3b7a', brow: '#8f93a3' },
    { at: 1, coat: '#ff8a1f', skin: '#8d5a3b', hair: '#1f1714', knot: 1 },
    { at: 1, coat: '#4d8df0', skin: '#f3c7a6', hair: '#8c4a22', beard: '#8c4a22', shades: '#26303f' },
    { at: 2, coat: '#2d3350', skin: '#f1bf9a', hair: '#3a2219', tie: '#e02b2b' },
    { at: 2, coat: '#6b7086', skin: '#8d5a3b', hair: '#1f1714', beard: '#1f1714', tie: '#ffc21a', glasses: '#d9dbe4' },
    { at: 2, coat: '#d8a24a', skin: '#ffd9bd', hair: '#b5432c', long: 1, scarf: '#2f7f8c' },
    { at: 2, coat: '#ffc21a', skin: '#c98d62', cap: '#2b2140', bill: '#ffc21a' },
    { at: 2, coat: '#c23b5e', skin: '#e9b48c', hair: '#2a1a14', knot: 1, glasses: '#2a2233' },
    { at: 2, coat: '#3f8f7a', skin: '#6e4530', hair: '#1f1714', phones: '#ff5c8a' },
    { at: 3, coat: '#d8323c', bars: '#ffffff', skin: '#f1bf9a', cap: '#d8323c', bill: '#ffffff', paint: ['#d8323c', '#ffffff'] },
    { at: 3, coat: '#2f5fd0', bars: '#ffd23f', skin: '#8d5a3b', hair: '#1f1714', paint: ['#2f5fd0', '#ffd23f'] },
    { at: 3, coat: '#d8323c', bars: '#ffffff', skin: '#ffd9bd', hair: '#e8c15a', long: 1, scarf: '#d8323c' },
    { at: 3, coat: '#2f5fd0', bars: '#ffd23f', skin: '#e9b48c', hat: '#2f5fd0', hat2: '#ffd23f', hair: '#5a3420', beard: '#5a3420' },
    { at: 3, coat: '#f4f4f4', bars: '#1d1d27', skin: '#c98d62', hair: '#2a1a14', whistle: 1 },
    { at: 3, coat: '#2f5fd0', bars: '#ffd23f', skin: '#f3c0a0', hair: '#c9752a', knot: 1, scarf: '#ffd23f' },
    { at: 4, coat: '#7f4fd0', skin: '#86e08f', horns: '#86e08f', brow: '#2f7f45' },
    { at: 4, coat: '#eef2fb', skin: '#f1bf9a', hair: '#5a3420', helmet: 1, badge: '#e02b2b' },
    { at: 4, coat: '#ff8a1f', skin: '#8fc7f0', horns: '#8fc7f0', brow: '#2d5f94' },
    { at: 4, coat: '#eef2fb', skin: '#8d5a3b', hair: '#1f1714', knot: 1, helmet: 1, badge: '#2f8fd0' },
    { at: 4, coat: '#2f8f5b', skin: '#f2a6d8', horns: '#f2a6d8', brow: '#94406f', glasses: '#5a2a6a' },
    { at: 4, coat: '#3a3f55', skin: '#ffd86b', horns: '#ffd86b', brow: '#8a5a08', scarf: '#2fd0c0' },
  ];
  // Everything of a person that stays the same. Head at (0, 0).
  function bodyArt(o) {
    if (o.hair && o.long) { g.beginPath(); g.moveTo(-46, -6); g.quadraticCurveTo(-56, 44, -42, 66); g.lineTo(42, 66); g.quadraticCurveTo(56, 44, 46, -6); g.closePath(); fill(o.hair); stroke(INK, 4); }
    g.beginPath(); g.moveTo(-66, 200); g.lineTo(-62, 92); g.quadraticCurveTo(-58, 54, -22, 48); g.lineTo(22, 48); g.quadraticCurveTo(58, 54, 62, 92); g.lineTo(66, 200); g.closePath(); fill(o.coat); stroke(INK, 4);
    g.save(); g.clip();
    if (o.wool) {
      el(0, 46, 62, 48); fill(o.wool[0]);
      for (let r = 0; r < 3; r++) { const R = [30, 42, 54][r]; for (let a = 0; a < 18; a++) { const t = 0.15 + a / 17 * (Math.PI - 0.3); g.save(); g.translate(Math.cos(t) * R * 1.18, 46 + Math.sin(t) * R * 0.82); g.rotate(t - Math.PI / 2); g.fillStyle = o.wool[1 + r % 2]; g.beginPath(); g.moveTo(0, -5); g.lineTo(4, 0); g.lineTo(0, 5); g.lineTo(-4, 0); g.fill(); g.restore(); } }
    } else { line([0, 48], [0, 200]); stroke('rgba(0,0,0,.28)', 4); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(-64, 108, 128, 9); }
    if (o.bars) { g.fillStyle = o.bars; for (const x of [-54, -28, 14, 40]) g.fillRect(x, 40, 14, 170); }
    if (o.tie) { g.beginPath(); g.moveTo(-24, 44); g.lineTo(0, 96); g.lineTo(24, 44); g.closePath(); fill('#fff'); stroke(INK, 3); g.beginPath(); g.moveTo(-7, 56); g.lineTo(7, 56); g.lineTo(11, 116); g.lineTo(0, 130); g.lineTo(-11, 116); g.closePath(); fill(o.tie); stroke(INK, 3); }
    if (o.badge) { rr(-26, 86, 52, 34, 7); fill('#cdd6e8'); stroke(INK, 3); el(-12, 103, 6, 6); fill(o.badge); rr(0, 96, 18, 5, 2); fill('#2fbf66'); rr(0, 106, 18, 5, 2); fill('#ffb52e'); }
    g.fillStyle = lin(-66, 0, 66, 0, 'rgba(255,255,255,.12)', 'rgba(0,0,0,0)', 'rgba(10,8,40,.24)'); g.fillRect(-70, 40, 140, 170); g.restore();
    if (o.camera) { g.beginPath(); g.moveTo(-26, 54); g.lineTo(-4, 112); g.moveTo(26, 54); g.lineTo(4, 112); stroke('#333', 4); rr(-26, 106, 52, 34, 7); fill('#30323c'); stroke(INK, 3.5); el(0, 123, 12, 12); fill('#8fd3ff'); stroke('#111', 4); el(-4, 119, 3, 3); fill('#fff'); }
    if (o.scarf) { rr(-34, 38, 68, 20, 10); fill(o.scarf); stroke(INK, 4); rr(8, 50, 20, 48, 7); fill(o.scarf); stroke(INK, 4); }
    for (const k of [-1, 1]) { el(k * 43, 4, 8, 10); fill(o.skin); stroke(INK, 4); }
    if (o.whistle) { g.beginPath(); g.moveTo(-22, 52); g.lineTo(0, 88); g.lineTo(22, 52); stroke('#ffd23f', 4); rr(-9, 86, 20, 13, 6); fill('#ffd23f'); stroke(INK, 3); }
    if (o.horns) for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * 16, -38); g.quadraticCurveTo(k * 18, -60, k * 28, -68); g.lineCap = 'round'; stroke(INK, 10); stroke(o.horns, 4.5); el(k * 29, -70, 8, 8); fill('#ffd23f'); stroke(INK, 3.5); }
    el(0, 0, 43, 46); fill(o.skin); stroke(INK, 4);
    if (o.paint) for (const k of [-1, 1]) { rr(k * 27 - 9, 8, 18, 5.5, 2); fill(o.paint[0]); rr(k * 27 - 9, 14, 18, 5.5, 2); fill(o.paint[1]); }
  }
  function hatArt(o) {
    if (o.beard) { g.beginPath(); g.moveTo(-41, 6); g.quadraticCurveTo(-40, 50, 0, 53); g.quadraticCurveTo(40, 50, 41, 6); g.quadraticCurveTo(30, 16, 19, 13); g.quadraticCurveTo(0, 8, -19, 13); g.quadraticCurveTo(-30, 16, -41, 6); g.closePath(); fill(o.beard); stroke(INK, 4); }
    if (o.hat) { g.beginPath(); g.moveTo(-47, -16); g.quadraticCurveTo(-46, -62, 0, -63); g.quadraticCurveTo(46, -62, 47, -16); g.closePath(); fill(o.hat); stroke(INK, 4); rr(-51, -30, 102, 20, 9); fill(o.hat2); stroke(INK, 4); el(0, -66, 12, 12); fill(o.hat2); stroke(INK, 4); } else if (o.hair) {
      if (o.knot) { el(0, -62, 16, 13); fill(o.hair); stroke(INK, 4); }
      g.beginPath(); g.moveTo(-46, -4); g.quadraticCurveTo(-50, -56, 0, -56); g.quadraticCurveTo(50, -56, 46, -4); g.quadraticCurveTo(36, -30, 8, -30); g.quadraticCurveTo(-26, -30, -46, -4); g.closePath(); fill(o.hair); stroke(INK, 4);
    }
    if (o.straw) { el(0, -26, 70, 15); fill('#e9c474'); stroke(INK, 4); g.beginPath(); g.moveTo(-38, -30); g.quadraticCurveTo(-34, -66, 0, -66); g.quadraticCurveTo(34, -66, 38, -30); g.quadraticCurveTo(0, -20, -38, -30); g.closePath(); fill('#f6d88c'); stroke(INK, 4); g.beginPath(); g.moveTo(-37, -38); g.quadraticCurveTo(0, -28, 37, -38); stroke(o.straw, 8); }
    if (o.cap) { g.beginPath(); g.moveTo(-46, -14); g.quadraticCurveTo(-46, -58, 0, -58); g.quadraticCurveTo(46, -58, 46, -14); g.quadraticCurveTo(0, -30, -46, -14); g.closePath(); fill(o.cap); stroke(INK, 4); g.beginPath(); g.moveTo(-34, -18); g.quadraticCurveTo(0, -34, 34, -18); g.quadraticCurveTo(30, -6, 0, -10); g.quadraticCurveTo(-30, -6, -34, -18); g.closePath(); fill(o.bill); stroke(INK, 4); el(0, -58, 5, 4); fill(o.bill); stroke(INK, 3); }
    if (o.phones) { g.beginPath(); g.arc(0, -4, 50, Math.PI * 1.03, -Math.PI * 0.03); stroke(INK, 12); stroke(o.phones, 6); for (const k of [-1, 1]) { rr(k * 48 - 9, -10, 18, 30, 8); fill(o.phones); stroke(INK, 4); } }
    if (o.helmet) { el(0, -6, 62, 62); fill('rgba(170,215,255,.2)'); stroke(INK, 9); stroke('#e6ecf8', 5); g.beginPath(); g.arc(0, -6, 50, Math.PI * 1.1, Math.PI * 1.42); g.lineCap = 'round'; stroke('rgba(255,255,255,.85)', 6); }
  }
  // A person with the face of the moment. m: 0 happy to 1 furious. eat: 0 to 1 while eating.
  function person(x, y, s, o, m = 0, f = {}) {
    const i = LOOKS.indexOf(o), size = Math.round(s * 100), art = (k, draw) => layer(k + i + ':' + size, 0, 150 * s, 290 * s, () => { g.scale(s, s); g.translate(75, 85); draw(o); });
    put(art('body', bodyArt), x - 75 * s, y - 85 * s);
    g.save(); g.translate(x, y); g.scale(s, s);
    if (m > 0.02) { g.globalAlpha = m * 0.62; el(0, 0, 41, 44); fill('#ff3a2c'); g.globalAlpha = 1; }
    if (m < 0.6) { g.globalAlpha = 0.45 * (1 - m); for (const k of [-1, 1]) { el(k * 27, 14, 9, 6); fill('#ff8076'); } g.globalAlpha = 1; }
    if (o.beard) { g.restore(); put(art('hat', hatArt), x - 75 * s, y - 85 * s); g.save(); g.translate(x, y); g.scale(s, s); }
    g.lineCap = 'round'; const happy = f.eat > 0;
    for (const k of [-1, 1]) {
      if (happy || f.blink) { g.beginPath(); if (happy) { g.moveTo(k * 15 - 8, 0); g.quadraticCurveTo(k * 15, -10, k * 15 + 8, 0); } else { g.moveTo(k * 15 - 7, -2); g.lineTo(k * 15 + 7, -2); } stroke(INK, 4); } else {
        const lx = (f.look || 0) * 2.6; el(k * 15, -3, 7.5, 9); fill('#fff'); stroke(INK, 2.5); el(k * 15 + lx, -1 + (f.down || 0) * 2, 3.8, 5); fill(INK); el(k * 15 + lx - 1.4, -3.4 + (f.down || 0) * 2, 1.4, 1.4); fill('#fff');
      }
      g.beginPath(); g.moveTo(k * 24, lerp(-17, -21, m)); g.quadraticCurveTo(k * 15, lerp(-23, -17, m), k * lerp(8, 6, m), lerp(-18, -11, m)); stroke(o.brow || INK, 5);
    }
    if (o.shades) { for (const k of [-1, 1]) { rr(k * 16 - 14, -14, 28, 21, 9); fill(o.shades); stroke(INK, 3); rr(k * 16 - 9, -10, 9, 4, 2); fill('rgba(255,255,255,.55)'); } line([-3, -7], [3, -7]); stroke(INK, 4); }
    if (o.glasses) { for (const k of [-1, 1]) { el(k * 15, -2, 13, 13); stroke(o.glasses, 3.5); } line([-3, -2], [3, -2]); stroke(o.glasses, 3.5); }
    el(0, 8, 5, 4); fill('rgba(170,70,50,.42)');
    if (happy) { const c = Math.sin(f.t * 26) * 2.5; el(0, 24, 9, 4 + c); fill('#7c1f2c'); stroke(INK, 3.5); } else if (m < 0.12 && !o.beard) { g.beginPath(); g.moveTo(-13, 17); g.quadraticCurveTo(0, 20, 13, 17); g.quadraticCurveTo(10, 34, 0, 34); g.quadraticCurveTo(-10, 34, -13, 17); g.closePath(); fill('#7c1f2c'); stroke(INK, 4); } else { g.beginPath(); g.moveTo(-13, lerp(20, 31, m)); g.quadraticCurveTo(0, lerp(31, 15, m), 13, lerp(20, 31, m)); stroke(o.beard ? '#fff' : INK, 4); }
    g.restore();
    if (!o.beard) put(art('hat', hatArt), x - 75 * s, y - 85 * s);
    if (m > 0.93) { g.save(); g.translate(x, y); g.scale(s, s); const j = Math.sin(f.t * 22) * 3; for (const k of [-1, 1]) for (let n = 0; n < 2; n++) { const bx = k * (58 + n * 10), by = -30 - n * 16 + j; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + k * 10, by - 8, bx + k * 4, by - 18); stroke('#fff', 5); } g.restore(); }
  }

  /* One hot dog from above, w wide. p: bun, saus, raw, crispy and the sauces. A sauce is { len, q } or just true. */
  // name, colour, edge, where the waves start, how far down, the shade side of its bottle.
  const SAUCES = [['ket', '#e02b2b', '#8f1414', 0, -3, '#a81818'], ['mus', '#dc9a1e', '#7c5208', 2.1, 2, '#a06c0c'], ['rem', '#fff2b8', '#b99a4c', 4.2, 0, '#d9c377'], ['bbq', '#6e2f14', '#2c0f05', 1.1, 4, '#3d1707'], ['chz', '#ffe14d', '#b07c00', 4.2, -1, '#e0ab14'], ['slime', '#7be82a', '#2c7407', 4.2, 0, '#4aa812'], ['gal', '#8d5bff', '#33148a', 1.1, 4, '#5a2fc4']];
  // A slice of jalapeño.
  function ring(x, y, q, i = 0) { el(x, y, q, q * 0.92, i); fill('#4fb52c'); stroke('#1f5c12', q * 0.26); el(x, y, q * 0.55, q * 0.5, i); fill('#c9ec9c'); for (let n = 0; n < 3; n++) { const a = i + n * TAU / 3; el(x + Math.cos(a) * q * 0.28, y + Math.sin(a) * q * 0.26, q * 0.12, q * 0.12); fill('#fffbe0'); } }
  /* The dry toppings. draw(i) is one piece in the middle, about 16 wide (i: which one, so they aren't all the same). n pieces lie on
     the hot dog, y from its middle and z big. tub: how close they lie in the tub. fall: how many drop when it is put on. */
  const poly = (...p) => { line(...p); g.closePath(); g.lineJoin = 'round'; }, curl = (h, n) => { g.beginPath(); g.moveTo(-n, 0); g.bezierCurveTo(-n / 3, -h, n / 3, h, n, 0); g.lineCap = 'round'; };
  const BIT = {
    raw: { n: 38, y: [11, 21], z: 1, tub: 38, fall: 16, soft: 1, draw(i) { rr(-5, -4, 10, 8, 2); fill(i % 3 ? '#ffffff' : '#e8f3dc'); stroke('#a5b98e', 1.3); } },
    crispy: { n: 46, y: [13, 25], z: 1, tub: 38, fall: 16, draw(i) { rr(-6.5, -3.2, 13, 6.4, 3); fill(i % 3 ? '#cd8630' : '#a85f1b'); stroke('#6f3b0e', 1.2); } },
    jal: { n: 12, y: [21, 21], z: 1, tub: 120, fall: 8, soft: 1, draw(i) { ring(0, 0, 8.5, i); } },
    pine: { n: 16, y: [17, 24], z: 1, tub: 75, fall: 10, soft: 1, draw(i) { poly([-7, 6], [7, 6], [4, -6], [-4, -6]); fill(i % 3 ? '#ffd42e' : '#ffe36b'); stroke('#b07a00', 1.6); line([-3, 4], [-2, -4]); stroke('#e0a414', 1.4); line([3, 4], [2, -4]); stroke('#e0a414', 1.4); } },
    kraut: { n: 40, y: [12, 24], z: 1, tub: 44, fall: 14, soft: 1, draw(i) { curl(7 + (i % 3) * 2, 9); stroke('#94a04e', 4.6); curl(7 + (i % 3) * 2, 9); stroke(i % 2 ? '#f0f2bd' : '#dfe89a', 2.8); } },
    pickle: { n: 12, y: [21, 21], z: 1, tub: 110, fall: 8, soft: 1, draw() { g.beginPath(); for (let a = 0; a < 20; a++) { const q = a % 2 ? 8 : 9.4; g.lineTo(Math.cos(a * TAU / 20) * q * 1.15, Math.sin(a * TAU / 20) * q * 0.86); } g.closePath(); g.lineJoin = 'round'; fill('#4c7a1c'); stroke('#27460a', 1.6); el(0, 0, 6.6, 4.8); fill('#b4cf56'); for (const k of [-3, 0, 3]) { el(k, 0, 0.9, 1.7); fill('#eef5c0'); } } },
    bacon: { n: 14, y: [16, 23], z: 1.15, tub: 100, fall: 9, draw(i) { curl(9, 10); stroke('#6e1c12', 9.6); curl(9, 10); stroke(i % 2 ? '#c8402c' : '#b3341f', 7); curl(9, 10); stroke('#f7c4a4', 2.2); } },
    nacho: { n: 14, y: [17, 24], z: 1.1, tub: 85, fall: 9, draw(i) { poly([0, -8], [9, 6], [-9, 6]); fill(i % 3 ? '#ffb52e' : '#f39a1c'); stroke('#8f4f05', 1.8); for (const [a, b] of [[-3, 3], [3, 2], [0, -2]]) { el(a, b, 1, 1); fill('#b5640a'); } } },
    stars: { n: 30, y: [12, 24], z: 1, tub: 52, fall: 16, draw(i) { g.beginPath(); for (let a = 0; a < 10; a++) { const q = a % 2 ? 3 : 6.6; g.lineTo(Math.sin(a * TAU / 10) * q, -Math.cos(a * TAU / 10) * q); } g.closePath(); g.lineJoin = 'round'; fill(['#ffe14d', '#ff7ac8', '#6fe3ff', '#ffffff'][i % 4]); stroke('#4a2f7a', 1.5); } },
    rock: { n: 16, y: [15, 23], z: 1, tub: 85, fall: 10, soft: 1, draw(i) { rr(-7, -6, 14, 12, 3); fill(i % 2 ? '#fff0a0' : '#f3dc78'); stroke('#a08420', 1.7); el(-2.5, -1.5, 2.2, 2); fill('#cdae3e'); el(3, 2.4, 1.6, 1.5); fill('#cdae3e'); } },
    worm: { n: 14, y: [16, 23], z: 1.1, tub: 90, fall: 9, soft: 1, draw(i) { const [a, b] = [['#ff5cae', '#8a1452'], ['#3fd0ff', '#0d5a86'], ['#ff9a3c', '#8a4200']][i % 3]; curl(11, 9); stroke(b, 7.6); curl(11, 9); stroke(a, 5); el(8, -0.6, 0.9, 0.9); fill('#fff'); } },
  };
  const bit = (k, i, x, y, turn, z = 1) => { g.save(); g.translate(x, y); g.rotate(turn); g.scale(z, z); BIT[k].draw(i); g.restore(); };
  // On the hot dog: small ones lie anywhere along it, big ones in a row on both sides.
  function strew(k) { const { n, y: [a, b], z } = BIT[k], big = n < 20; sd = 11 + k.length * 6; for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1, m = Math.floor(n / 2) - 1; bit(k, i, big ? (-82 + 164 * Math.floor(i / 2) / m + (i % 2) * 9) * 0.98 : rnd(-90, 90), (big ? (a + b) / 2 : rnd(a, b)) * side, k === 'jal' || k === 'pickle' ? 0 : big ? rnd(-0.5, 0.5) : rnd(0, 3), z); } }
  const PART = {
    bun() { g.globalAlpha = 0.26; el(0, 34, 108, 16); fill('#000'); g.globalAlpha = 1; rr(-104, -34, 208, 68, 34); fill(lin(0, -34, 0, 34, '#ffd691', '#e39a48')); stroke(INK, 5); rr(-84, -29, 120, 6, 3); fill('rgba(255,255,255,.42)'); rr(-96, -17, 192, 36, 18); fill('#fff0cf'); },
    saus() { rr(-108, -15, 216, 30, 15); fill(lin(0, -15, 0, 15, '#e67a54', '#b9472f')); stroke(INK, 4); rr(-92, -9, 150, 6, 3); fill('rgba(255,255,255,.42)'); },
  };
  const part = (k, w) => layer(k + '@' + Math.round(w), 0, w * 1.2, w * 0.56, () => { const s = w / 200; g.translate(w * 0.6, w * 0.27); g.scale(s, s); if (BIT[k]) strew(k); else PART[k](); });
  function sauce(col, dark, from, to, ph, off) {
    const x0 = -88 + 176 * from, x1 = Math.max(x0 + 0.5, -88 + 176 * to); g.beginPath(); for (let k = x0; ; k += 4) { const x = Math.min(k, x1), y = off + Math.sin(x / 9 + ph) * 7; if (k === x0) g.moveTo(x, y); else g.lineTo(x, y); if (k >= x1) break; }
    g.lineCap = g.lineJoin = 'round'; stroke(dark, 10.5); stroke(col, 6.8);
  }
  function hotdog(x, y, w, p, still) {
    const s = w / 200, pop = (at, k) => { const a = still || typeof at !== 'number' ? 1 : (game.t - at) / 0.16; if (a <= 0) return; const z = a >= 1 ? 1 : lerp(1.35, 1, back(a)); g.save(); g.translate(x, y); g.scale(z, z); g.globalAlpha = clamp(a * 3, 0, 1); put(part(k, w), -w * 0.6, -w * 0.27); g.restore(); };
    pop(p.bun === undefined ? 1 : p.bun, 'bun');
    for (const k of DRY) if (p[k]) pop(p[k] === true ? true : p[k] + 0.1, k);
    if (p.saus) pop(p.saus, 'saus');
    g.save(); g.translate(x, y); g.scale(s, s);
    for (const [k, c, d, ph, off] of SAUCES) {
      const q = p[k]; if (!q) continue; const a = still || typeof q !== 'number' ? 1 : clamp((game.t - q) / RUN, 0, 1); if (L.tall) sauce(c, d, 0, a, ph, off); else sauce(c, d, 1 - a, 1, ph, off); // On a wide screen the bottles come from the right.
    }
    g.restore();
  }
  const mini = (o, w) => layer('mini' + TOPS.map((t) => (o[t] ? 1 : 0)).join('') + '@' + Math.round(w), 0, w * 1.2, w * 0.56, () => hotdog(w * 0.6, w * 0.27, w, { ...o, saus: 1, bun: undefined }, true));

  function icon(k, x, y, r) { // The little pictures in the orders, on the bottles and in the shop.
    g.save(); g.translate(x, y); g.scale(r / 20, r / 20);
    if (k === 'raw') for (const [a, b, z] of [[-5.5, -7, -0.12], [6.5, -6, 0.16], [-12, 6, 0.1], [0.5, 7, -0.06], [12.5, 6.5, 0.2]]) { g.save(); g.translate(a, b); g.rotate(z); rr(-6.2, -6, 12.4, 12, 2.4); fill('#fff'); stroke('#5f7a48', 2.6); g.fillStyle = '#d5e6c2'; g.fillRect(-4, 1.5, 8, 2.4); g.restore(); }
    if (k === 'crispy') { g.beginPath(); g.moveTo(-19, 13); g.quadraticCurveTo(-17, 1, -9, -4); g.quadraticCurveTo(-5, -15, 2, -13); g.quadraticCurveTo(11, -12, 12, -2); g.quadraticCurveTo(19, 3, 19, 13); g.quadraticCurveTo(0, 18, -19, 13); g.closePath(); g.lineJoin = 'round'; fill('#b86f24'); stroke('#5f3009', 3); for (const [a, b, z] of [[-10, 8, -0.2], [2, 10, 0.12], [11, 6, -0.25], [-4, 0, 0.25], [7, -2, 0.15], [0, -8, -0.15]]) { g.save(); g.translate(a, b); g.rotate(z); rr(-5.5, -2.6, 11, 5.2, 2.6); fill('#f0b65c'); stroke('#7d430f', 1.3); g.restore(); } }
    if (k === 'saus') { g.rotate(-0.5); rr(-19, -7, 38, 14, 7); fill('#d9603f'); stroke(INK, 3); rr(-13, -4, 22, 3, 1.5); fill('rgba(255,255,255,.5)'); }
    const drop = (a, b) => { g.beginPath(); g.moveTo(0, -18); g.bezierCurveTo(4, -8, 14, 0, 14, 7); g.arc(0, 7, 14, 0, Math.PI); g.bezierCurveTo(-14, 0, -4, -8, 0, -18); g.closePath(); fill(a); stroke(b, 2.8); el(-5, 8, 3, 5, 0.4); fill('rgba(255,255,255,.6)'); };
    const wet = SAUCES.find((q) => q[0] === k); if (wet) drop(wet[1], wet[2]); if (k === 'jal') { ring(-7, -5, 11, 0.4); ring(7, 6, 11.5, 1.3); }
    const lay = { pine: [[-8, -4, -0.3, 1.5], [8, 5, 0.25, 1.5]], kraut: [[0, -10, 0.1, 1.7], [-3, -3, -0.2, 1.8], [3, 4, 0.2, 1.8], [-1, 11, -0.1, 1.7]], pickle: [[-6, -5, 0, 1.3], [7, 6, 0, 1.3]], bacon: [[0, -7, -0.15, 1.75], [0, 8, -0.15, 1.75]], nacho: [[-7, -4, -0.2, 1.45], [7, 5, 0.25, 1.45]], stars: [[-9, -6, -0.2, 1.7], [9, -7, 0.2, 1.4], [1, 8, 0, 1.8]], rock: [[-7, -5, -0.2, 1.5], [8, 6, 0.2, 1.4]], worm: [[0, -8, 0.1, 1.8], [0, 7, -0.1, 1.8]] }[k]; // Bigger and fewer, so it can still be read when it is small.
    if (lay) lay.forEach(([a, b, t, z], i) => bit(k, i, a, b, t, z));
    g.restore();
  }
  function bottle(x, y, s, k, tilt = 0) {
    const [, col, , , , dk] = SAUCES.find((q) => q[0] === k);
    g.save(); g.translate(x, y); g.rotate(tilt); g.scale(s, s);
    g.beginPath(); g.moveTo(-6, -56); g.lineTo(6, -56); g.lineTo(11, -34); g.lineTo(-11, -34); g.closePath(); fill(col); stroke(INK, 4);
    rr(-23, -36, 46, 78, 12); fill(lin(-23, 0, 23, 0, col, col, dk)); stroke(INK, 4); rr(-17, -28, 7, 58, 3.5); fill('rgba(255,255,255,.45)');
    rr(-18, -6, 36, 32, 6); fill('rgba(255,255,255,.92)'); icon(k, 0, 10, 11.5); g.restore();
  }
  function tub(x, y, w, h, k) {
    rr(x - w / 2, y - h / 2, w, h, 12); fill(lin(0, y - h / 2, 0, y + h / 2, '#dbe3ef', '#8d9ab3')); stroke(INK, 4); rr(x - w / 2 + 8, y - h / 2 + 8, w - 16, h - 16, 8); fill(k === 'pot' ? '#7b4a35' : '#5d6884'); stroke('rgba(30,20,50,.55)', 2);
    g.save(); rr(x - w / 2 + 9, y - h / 2 + 9, w - 18, h - 18, 7); g.clip(); sd = k === 'raw' ? 5 : 9;
    if (k === 'bun') for (const [a, b] of [[-0.24, 0.24], [0.26, 0.22], [0, 0], [-0.26, -0.24], [0.25, -0.25]]) { rr(x + a * w - w * 0.27, y + b * h - h * 0.15, w * 0.54, h * 0.3, h * 0.15); fill(lin(0, y + b * h - h * 0.15, 0, y + b * h + h * 0.15, '#ffd691', '#dd9240')); stroke(INK, 3); rr(x + a * w - w * 0.19, y + b * h - h * 0.09, w * 0.26, h * 0.05, 3); fill('rgba(255,255,255,.5)'); }
    else if (k !== 'pot') for (let i = 0; i < (w * h) / BIT[k].tub; i++) bit(k, i, x + rnd(-w / 2, w / 2), y + rnd(-h / 2, h / 2), rnd(0, 3), BIT[k].n < 20 ? 1.25 : 1.2);
    g.restore();
  }
  function lock(x, y, s) { rr(x - 8 * s, y - 17 * s, 16 * s, 20 * s, 8 * s); stroke(INK, 9 * s); rr(x - 8 * s, y - 17 * s, 16 * s, 20 * s, 8 * s); stroke('#e9eef8', 4.5 * s); rr(x - 14 * s, y - 5 * s, 28 * s, 21 * s, 5 * s); fill('#ffc83a'); stroke(INK, 3 * s); el(x, y + 3.5 * s, 3 * s, 3 * s); fill(INK); g.fillStyle = INK; g.fillRect(x - 1.5 * s, y + 4 * s, 3 * s, 7 * s); }
  function lid(x, y, w, h) { rr(x - w / 2 + 5, y - h / 2 + 5, w - 10, h - 10, 9); fill(lin(0, y - h / 2, 0, y + h / 2, '#aab6cb', '#78869f')); stroke(INK, 3); lock(x, y, Math.min(1.25, h / 74)); }
  function key(k, x, y, s) { const w = (k.length > 1 ? 88 : 30) * s; rr(x - w / 2, y - 13 * s, w, 30 * s, 8 * s); fill('rgba(30,16,40,.5)'); rr(x - w / 2, y - 15 * s, w, 30 * s, 8 * s); fill('#fff'); stroke(INK, 2 * s); text(k, x, y + s, (k.length > 1 ? 14 : 18) * s, INK); }
  function heart(x, y, s, on) { g.save(); g.translate(x, y); g.scale(s, s); g.beginPath(); g.moveTo(0, 12); g.bezierCurveTo(-20, -2, -14, -16, -6, -14); g.quadraticCurveTo(-1, -13, 0, -8); g.quadraticCurveTo(1, -13, 6, -14); g.bezierCurveTo(14, -16, 20, -2, 0, 12); g.closePath(); fill(on ? '#ff3f55' : 'rgba(255,255,255,.12)'); stroke(on ? '#fff' : 'rgba(255,255,255,.5)', 2.4); g.restore(); }
  function star(x, y, r, on) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.46 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); fill(on ? '#ffd23f' : '#d8c6a6'); g.lineJoin = 'round'; stroke(on ? INK : 'rgba(42,26,46,.35)', r * 0.13); }
  function gullArt(x, y, s, flap, side) {
    g.save(); g.translate(x, y); g.scale(s, s); g.rotate(0.14 * -side);
    for (const k of [-1, 1]) { g.save(); g.translate(k * 10, -4); g.rotate(k * flap * -0.5); g.translate(-k * 10, 4); g.beginPath(); g.moveTo(k * 10, -6); g.quadraticCurveTo(k * 52, -62, k * 104, -40); g.quadraticCurveTo(k * 80, -26, k * 72, -14); g.quadraticCurveTo(k * 46, -12, k * 14, 14); g.closePath(); fill(lin(0, -50, 0, 10, '#aeb9cc', '#f4f7fd')); stroke(INK, 4); g.beginPath(); g.moveTo(k * 104, -40); g.quadraticCurveTo(k * 88, -33, k * 80, -22); g.lineTo(k * 76, -40); g.closePath(); fill('#2b2f3d'); g.restore(); }
    el(0, 8, 24, 32); fill('#fff'); stroke(INK, 4); el(0, -20, 18, 17); fill('#fff'); stroke(INK, 4);
    for (const k of [-1, 1]) { el(k * 8, -23, 5, 5.5); fill('#fff'); stroke(INK, 2); el(k * 8, -21.5, 2.4, 3); fill(INK); line([k * 14, -31], [k * 4, -27]); stroke(INK, 3); }
    g.beginPath(); g.moveTo(-8, -14); g.lineTo(8, -14); g.lineTo(0, 6); g.closePath(); fill('#ffb52e'); stroke(INK, 3); el(1.5, -4, 2, 2.4); fill('#d8301f'); g.lineCap = 'round';
    for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * 9, 38); g.lineTo(k * 11, 52); g.moveTo(k * 4, 56); g.lineTo(k * 11, 52); g.lineTo(k * 18, 56); stroke('#ffb52e', 5); } g.restore();
  }
  function crabArt(x, y, s, step) {
    g.save(); g.translate(x, y + step * 3 * s); g.scale(s, s); g.lineCap = 'round';
    for (const k of [-1, 1]) for (let i = 0; i < 3; i++) { const u = step * (i % 2 ? 7 : -7); line([k * 26, 12 + i * 5], [k * (52 + i * 2), 6 + i * 12 + u], [k * (58 - i * 6), 32 + i * 5 + u]); stroke(INK, 11); stroke('#f0603a', 5.5); }
    for (const k of [-1, 1]) { g.save(); g.translate(k * 50, -18); g.rotate(k * (0.25 + step * 0.16)); line([-k * 18, 24], [0, 6]); stroke(INK, 14); stroke('#f0603a', 8); g.beginPath(); g.moveTo(-15, 4); g.quadraticCurveTo(-24, -28, -5, -36); g.lineTo(-2, -14); g.lineTo(9, -36); g.quadraticCurveTo(25, -24, 15, 4); g.closePath(); fill('#ff7a4a'); stroke(INK, 4); g.restore(); }
    for (const k of [-1, 1]) { line([k * 11, -8], [k * 13, -30]); stroke(INK, 8); stroke('#f0603a', 3.5); }
    el(0, 14, 42, 27); fill(lin(0, -12, 0, 40, '#ff8a57', '#d9421f')); stroke(INK, 4.5); el(-14, 4, 12, 5, -0.3); fill('rgba(255,255,255,.4)');
    for (const k of [-1, 1]) { el(k * 13, -34, 9, 10); fill('#fff'); stroke(INK, 3); el(k * 13, -32, 4, 5); fill(INK); } g.beginPath(); g.moveTo(-10, 20); g.quadraticCurveTo(0, 29, 10, 20); stroke(INK, 4); g.restore();
  }
  function coonArt(x, y, s, step, side) { // A raccoon that sneaks along the counter.
    g.save(); g.translate(x, y - Math.abs(step) * 4 * s); g.scale(side * s, s); g.lineCap = 'round';
    g.save(); g.translate(44, 8); g.rotate(-0.5 + step * 0.14); for (let i = 0; i < 5; i++) { el(12 + i * 13, 0, 13 - i, 13 - i * 1.2); fill(i % 2 ? '#3b3f4f' : '#9aa1b5'); stroke(INK, 3.5); } g.restore();
    for (const [a, u] of [[-20, step], [-4, -step], [20, -step], [36, step]]) { line([a, 24], [a + u * 9, 44]); stroke(INK, 14); stroke('#3b3f4f', 8); }
    el(8, 14, 46, 25); fill(lin(0, -10, 0, 40, '#a9b0c4', '#747b92')); stroke(INK, 4);
    for (const k of [-1, 1]) { g.beginPath(); g.moveTo(-42 + k * 22 - 9, -26); g.lineTo(-42 + k * 25, -50); g.lineTo(-42 + k * 22 + 10, -24); g.closePath(); fill('#747b92'); stroke(INK, 4); }
    el(-42, -10, 32, 27); fill('#b9c0d2'); stroke(INK, 4); el(-42, 3, 15, 10); fill('#fff');
    for (const k of [-1, 1]) { el(-42 + k * 13, -12, 13, 9, k * 0.35); fill('#2b2f3d'); el(-42 + k * 12, -12, 5.5, 6); fill('#fff'); el(-43 + k * 12, -11, 2.8, 3.6); fill(INK); } el(-42, -1, 5, 4); fill(INK); g.restore();
  }
  function ballArt(x, y, s, turn) {
    g.save(); g.translate(x, y); g.scale(s, s); g.rotate(turn); el(0, 0, 36, 36); fill('#fff'); g.save(); g.clip(); for (let i = 0; i < 6; i++) { const a = i * TAU / 5, m = i < 5 ? 34 : 0, q = i < 5 ? 14 : 13; g.beginPath(); for (let n = 0; n < 5; n++) { const b = n * TAU / 5 + (i < 5 ? a + Math.PI : -Math.PI / 2) + (i < 5 ? 0 : 0); g.lineTo(Math.cos(a - Math.PI / 2) * m + Math.cos(i < 5 ? b - Math.PI / 2 : b) * q, Math.sin(a - Math.PI / 2) * m + Math.sin(i < 5 ? b - Math.PI / 2 : b) * q); } g.closePath(); fill('#26263a'); if (i < 5) { line([Math.cos(a - Math.PI / 2) * 12, Math.sin(a - Math.PI / 2) * 12], [Math.cos(a - Math.PI / 2) * 22, Math.sin(a - Math.PI / 2) * 22]); stroke('#26263a', 3); } } g.restore(); el(0, 0, 36, 36); stroke(INK, 4.5); g.restore();
  }
  function ufoArt(x, y, s, wob, beam) {
    g.save(); g.translate(x, y); g.scale(s, s); g.rotate(wob * 0.08);
    if (beam) { g.beginPath(); g.moveTo(-22, 14); g.lineTo(22, 14); g.lineTo(56, 92); g.lineTo(-56, 92); g.closePath(); fill(lin(0, 10, 0, 92, 'rgba(130,255,190,.75)', 'rgba(130,255,190,.08)')); }
    el(0, -14, 30, 28); fill('#bfe8ff'); stroke(INK, 4); el(0, -14, 13, 15); fill('#86e08f'); stroke(INK, 3); for (const k of [-1, 1]) { el(k * 5, -17, 3.6, 5); fill(INK); }
    el(0, 6, 66, 19); fill(lin(0, -12, 0, 24, '#e6ecf8', '#8d97b8')); stroke(INK, 4.5); for (let i = 0; i < 5; i++) { el(-44 + i * 22, 8 + 3 * Math.sin(i / 4 * Math.PI), 5, 5); fill(Math.floor(game.t * 6 + i) % 2 ? '#ffd23f' : '#ff5c8a'); stroke(INK, 2.5); } g.restore();
  }
  function foeArt(q, s, flap) { // The thief of this place, with the hot dog when it got one.
    const k = game.place().foe, dog = (x, y) => { if (q.got) hotdog(x, y, 120 * s, q.got, true); };
    if (k === 'crab') { dog(q.x, q.y - 62 * s); crabArt(q.x, q.y, s * 1.1, flap); } else if (k === 'coon') { coonArt(q.x, q.y, s * 1.1, flap, q.off || q.got ? -q.side : q.side); dog(q.x + q.side * 48 * s, q.y - 4 * s); }
    else if (k === 'ball') { dog(q.x + q.side * 60 * s, q.y); ballArt(q.x, q.y, s * 1.15, game.t * 5 * -q.side); } else if (k === 'ufo') { ufoArt(q.x, q.y, s * 1.15, flap, q.got || q.k > 0.55); dog(q.x, q.y + 72 * s); } else { dog(q.x, q.y + 62 * s); gullArt(q.x, q.y, s, flap, q.side); }
  }
  function binArt(x, y, s, open) { g.save(); g.translate(x, y); g.scale(s, s); g.beginPath(); g.moveTo(-27, -22); g.lineTo(27, -22); g.lineTo(21, 36); g.lineTo(-21, 36); g.closePath(); fill('#4b556e'); stroke(INK, 4); for (const k of [-9, 0, 9]) { line([k, -12], [k * 0.85, 28]); stroke('rgba(255,255,255,.35)', 3); } g.translate(28, -26); g.rotate(open * 0.7); g.translate(-28, 26); rr(-32, -33, 64, 12, 5); fill('#6b7794'); stroke(INK, 4); rr(-9, -41, 18, 9, 4); fill('#6b7794'); stroke(INK, 3.5); g.restore(); }
  function coin(x, y, r) { el(x, y, r, r); fill('#ffd23f'); stroke('#8a5a08', r * 0.24); el(x, y, r * 0.55, r * 0.55); stroke('rgba(138,90,8,.55)', r * 0.16); }

  /* ---------- 6. Drawing the screens ---------- */
  /* What is behind the customers, one painting for each place (SCENE). q: W wide, the people stand on the ground between base
     and cy, hs is the size of things. The map paints the same ones small. */
  const SCENE = { harbour: harbourArt, beach: beachArt, city: cityArt, stadium: stadiumArt, moon: moonArt };
  function beachArt(q) {
    const { W, base: h, hs: s, cy } = q, sea = h * 0.56; g.fillStyle = lin(0, 0, 0, sea, '#2b9fe6', '#7fd0f5', '#ffe9c2'); g.fillRect(0, 0, W, sea + 2); sd = 5;
    const sx = W * 0.79, sy = h * 0.27; for (const [v, a] of [[78, 0.16], [56, 0.28], [38, 1]]) { g.globalAlpha = a; el(sx, sy, v * s, v * s); fill('#fff1a8'); } g.globalAlpha = 1;
    for (const [x, w, t] of [[0.02, 150, 34], [0.3, 210, 48], [0.62, 130, 26]]) { g.beginPath(); g.moveTo(W * x, sea + 1); g.quadraticCurveTo(W * x + w * 0.35 * s, sea - t * 1.5 * s, W * x + w * 0.6 * s, sea - t * 0.6 * s); g.quadraticCurveTo(W * x + w * 0.8 * s, sea - t * s, W * x + w * s, sea + 1); g.closePath(); fill('#5fa58f'); g.save(); g.clip(); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(0, sea - 60 * s, W, 34 * s); g.restore(); }
    g.fillStyle = lin(0, sea, 0, h, '#0f8ac0', '#2fbfcf', '#8fe6da'); g.fillRect(0, sea, W, h - sea + 4);
    for (const [x, z, c] of [[0.17, 0.8, '#ff5c5c'], [0.56, 0.62, '#ffd23f'], [0.9, 0.95, '#ffffff']]) { const bx = W * x, by = sea + 20 * s * z, v = s * z; g.beginPath(); g.moveTo(bx - 26 * v, by); g.lineTo(bx + 26 * v, by); g.lineTo(bx + 17 * v, by + 11 * v); g.lineTo(bx - 17 * v, by + 11 * v); g.closePath(); fill('#fff'); stroke(INK, 2.5 * v); g.beginPath(); g.moveTo(bx, by - 4 * v); g.lineTo(bx, by - 56 * v); g.lineTo(bx + 27 * v, by - 4 * v); g.closePath(); fill(c); stroke(INK, 2.5 * v); g.beginPath(); g.moveTo(bx - 4 * v, by - 4 * v); g.lineTo(bx - 4 * v, by - 44 * v); g.lineTo(bx - 21 * v, by - 4 * v); g.closePath(); fill('#fff'); stroke(INK, 2.5 * v); }
    g.fillStyle = lin(0, h, 0, cy, '#ffe7a6', '#f0c374'); g.beginPath(); g.moveTo(0, cy + 6); g.lineTo(0, h); for (let x = 0; x <= W + 20; x += 20) g.lineTo(x, h + Math.sin(x / (46 * s)) * 4 * s); g.lineTo(W + 20, cy + 6); g.closePath(); g.fill(); g.beginPath(); for (let x = 0; x <= W + 20; x += 20) g.lineTo(x, h + Math.sin(x / (46 * s)) * 4 * s); stroke('rgba(255,255,255,.9)', 5 * s);
    for (let i = 0; i < 60; i++) { el(rnd(0, W), rnd(h + 10 * s, cy), rnd(0.8, 2) * s, rnd(0.8, 1.6) * s); fill(i % 2 ? 'rgba(160,105,40,.35)' : 'rgba(255,255,255,.6)'); }
    const shade = (x, y, v, c) => { line([x, y], [x - 12 * v, y - 104 * v]); stroke(INK, 8 * v); stroke('#fff', 4 * v); g.save(); g.translate(x - 12 * v, y - 100 * v); g.rotate(-0.12); for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(0, -30 * v); g.quadraticCurveTo((-62 + i * 21) * v, -28 * v, (-63 + i * 21) * v, 10 * v); g.lineTo((-42 + i * 21) * v, 10 * v); g.quadraticCurveTo((-41 + i * 21) * v, -28 * v, 0, -30 * v); g.closePath(); fill(i % 2 ? '#fff' : c); } g.beginPath(); g.moveTo(-63 * v, 10 * v); g.quadraticCurveTo(-60 * v, -32 * v, 0, -32 * v); g.quadraticCurveTo(60 * v, -32 * v, 63 * v, 10 * v); g.closePath(); stroke(INK, 4 * v); g.restore(); };
    const palm = (x, y, v, k) => { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + k * 8 * v, y - 90 * v, x + k * 40 * v, y - 165 * v); g.lineCap = 'round'; stroke(INK, 19 * v); stroke('#a9713a', 13 * v); const px = x + k * 40 * v, py = y - 165 * v; for (const a of [-2.9, -2.3, -1.55, -0.75, -0.2, 0.35, 2.8]) { const ex = px + Math.cos(a) * 82 * v, ey = py + Math.sin(a) * 52 * v + 26 * v; g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + Math.cos(a) * 44 * v, py + Math.sin(a) * 62 * v - 16 * v, ex, ey); g.quadraticCurveTo(px + Math.cos(a) * 38 * v, py + Math.sin(a) * 34 * v + 6 * v, px, py); g.closePath(); fill('#2f9b54'); stroke('#14532c', 3 * v); } for (const c of [-1, 1]) { el(px + c * 7 * v, py + 7 * v, 7 * v, 7 * v); fill('#7a4a22'); stroke(INK, 2.5 * v); } };
    if (!q.tall) { shade(W * 0.355, cy - 14 * s, s * 0.95, '#ff5c5c'); shade(W * 0.66, cy - 22 * s, s * 0.85, '#ffb52e'); } else shade(W * 0.76, cy - 16 * s, s * 0.85, '#ff5c5c'); palm(W * 0.055, cy, s * 1.15, 1); palm(W * 0.965, cy, s * 1.05, -1);
  }
  function cityArt(q) {
    const { W, base: h, hs: s, cy } = q; g.fillStyle = lin(0, 0, 0, h, '#1c1240', '#50266f', '#d0567c'); g.fillRect(0, 0, W, cy + 4); sd = 17; el(W * 0.17, h * 0.3, 26 * s, 26 * s); fill('#fff4d0'); el(W * 0.17 + 10 * s, h * 0.3 - 6 * s, 22 * s, 22 * s); fill('#2a1850');
    for (const [col, lit, a, b, wa, wb] of [['#3b2360', '#8a5aa0', 0.62, 0.36, 40, 74], ['#251a45', '#ffd36b', 0.7, 0.3, 58, 108]]) for (let x = -20 * s; x < W + 20; ) {
      const w = rnd(wa, wb) * s, top = h * rnd(1 - a, 1 - b), kind = rnd(); g.fillStyle = col; g.fillRect(x, top, w + 1, h - top + 4); if (kind < 0.3) g.fillRect(x + w * 0.2, top - 16 * s, w * 0.6, 18 * s); else if (kind < 0.55) { g.beginPath(); g.moveTo(x, top + 1); g.lineTo(x + w / 2, top - 34 * s); g.lineTo(x + w, top + 1); g.fill(); line([x + w / 2, top - 30 * s], [x + w / 2, top - 58 * s]); stroke(col, 4 * s); el(x + w / 2, top - 58 * s, 3 * s, 3 * s); fill('#ff4a5c'); }
      const nx = Math.max(2, Math.floor(w / (15 * s))), cw = w / nx; for (let y = top + 10 * s; y < h - 26 * s; y += 17 * s) for (let i = 0; i < nx; i++) if (rnd() > 0.42) { g.globalAlpha = rnd(0.5, 1); g.fillStyle = rnd() > 0.85 ? '#8fe0ff' : lit; g.fillRect(x + i * cw + cw * 0.27, y, cw * 0.46, 9 * s); } g.globalAlpha = 1; x += w + rnd(0, 7) * s;
    }
    const neon = (x, y, c, kind) => { g.save(); g.translate(x, y); g.scale(s, s); rr(-25, -31, 50, 62, 8); fill('#160f2c'); g.shadowColor = c; g.shadowBlur = 12 * s * D; stroke(c, 4); g.lineCap = 'round'; if (kind === 0) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, v = i % 2 ? 7 : 16; g.lineTo(Math.cos(a) * v, Math.sin(a) * v); } g.closePath(); stroke(c, 3.5); } else if (kind === 1) { g.beginPath(); g.moveTo(8, -19); g.lineTo(-9, 3); g.lineTo(8, 3); g.lineTo(-7, 20); stroke(c, 4.5); } else { el(-6, 11, 6, 5); stroke(c, 4); line([0, 11], [0, -17], [12, -9]); stroke(c, 4); } g.restore(); }; neon(W * 0.345, h * 0.72, '#ff5cc0', 0); neon(W * 0.665, h * 0.68, '#5ce1ff', 2); if (!q.tall) neon(W * 0.9, h * 0.75, '#ffd23f', 1);
    g.fillStyle = '#6d6486'; g.fillRect(0, h, W, 11 * s); g.fillStyle = lin(0, h, 0, cy, '#3a3552', '#4c4668'); g.fillRect(0, h + 9 * s, W, cy - h); g.fillStyle = 'rgba(255,220,120,.85)'; for (let x = 0; x < W; x += 74 * s) g.fillRect(x, h + (cy - h) * 0.42, 40 * s, 5 * s); g.fillStyle = '#9c94b4'; g.fillRect(0, h + (cy - h) * 0.76, W, cy - h); g.fillStyle = '#c9c2da'; g.fillRect(0, h + (cy - h) * 0.76, W, 5 * s); for (let x = 20 * s; x < W; x += 78 * s) { line([x, h + (cy - h) * 0.79], [x - 12 * s, cy]); stroke('rgba(42,26,46,.22)', 2 * s); }
  }
  function stadiumArt(q) {
    const { W, base: h, hs: s, cy } = q, top = h * 0.36, wall = h * 0.84; g.fillStyle = lin(0, 0, 0, h * 0.6, '#0c1638', '#27407c'); g.fillRect(0, 0, W, cy + 4); sd = 29;
    g.beginPath(); g.moveTo(0, h); g.lineTo(0, top - 14 * s); g.quadraticCurveTo(W / 2, top + 26 * s, W, top - 14 * s); g.lineTo(W, h); g.closePath(); fill(lin(0, top, 0, h, '#39466f', '#1f2849')); g.save(); g.clip();
    const cols = ['#d8323c', '#fff6ea', '#2f5fd0', '#ffd23f', '#d8323c', '#2f5fd0', '#f0a07a']; for (let y = top - 6 * s, row = 0; y < wall; y += 12.5 * s, row++) for (let x = (row % 2) * 6 * s; x < W + 8; x += 12 * s) { if (rnd() < 0.08) continue; const c = cols[Math.floor(rnd(0, cols.length))], u = y + ((x / W - 0.5) ** 2) * -64 * s + 14 * s, v = rnd(-1, 1) * s; el(x, u + 5 * s + v, 5.4 * s, 5 * s); fill(c); el(x, u - 2 * s + v, 3.1 * s, 3.3 * s); fill(rnd() > 0.5 ? '#f1c39c' : '#9a6644'); } g.fillStyle = lin(0, top, 0, wall, 'rgba(10,14,44,.5)', 'rgba(10,14,44,.12)'); g.fillRect(0, 0, W, wall); g.restore();
    g.fillStyle = '#16204a'; g.fillRect(0, wall, W, h - wall + 2); let i = 0; for (let x = 0; x < W; x += 118 * s) { g.fillStyle = ['#ffd23f', '#d8323c', '#2fbf66', '#fff6ea'][i++ % 4]; g.fillRect(x + 4 * s, wall + 5 * s, 110 * s, h - wall - 9 * s); }
    for (const x of [0.09, 0.91]) { const px = W * x, py = h * 0.19; line([px, py], [px, h * 0.62]); stroke('#0b1230', 11 * s); stroke('#8a96bd', 6 * s); const glow = g.createRadialGradient(px, py, 0, px, py, 130 * s); glow.addColorStop(0, 'rgba(235,245,255,.6)'); glow.addColorStop(1, 'rgba(235,245,255,0)'); g.fillStyle = glow; g.fillRect(px - 130 * s, py - 130 * s, 260 * s, 260 * s); rr(px - 42 * s, py - 23 * s, 84 * s, 46 * s, 6 * s); fill('#28325c'); stroke(INK, 3 * s); for (let a = 0; a < 4; a++) for (let b = 0; b < 2; b++) { el(px + (-30 + a * 20) * s, py + (-10 + b * 20) * s, 7.5 * s, 7.5 * s); fill('#ffffe8'); } }
    const n = Math.ceil(W / (92 * s)); for (let k = 0; k < n; k++) { g.fillStyle = k % 2 ? '#3fae52' : '#36994a'; g.fillRect(k * 92 * s, h, 93 * s, cy - h + 4); } g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(0, h + 9 * s, W, 4 * s); g.beginPath(); g.ellipse(W / 2, h + (cy - h) * 0.95, 150 * s, 46 * s, 0, Math.PI, 0); stroke('rgba(255,255,255,.8)', 4 * s);
    const gx = W * (q.tall ? 0.5 : 0.5), gw = 92 * s, gt = h - 74 * s; g.globalAlpha = 0.55; for (let a = -gw; a <= gw; a += 15 * s) { line([gx + a, gt], [gx + a, h + 9 * s]); stroke('#fff', 1.4 * s); } for (let y = gt; y < h + 9 * s; y += 14 * s) { line([gx - gw, y], [gx + gw, y]); stroke('#fff', 1.4 * s); } g.globalAlpha = 1; line([gx - gw, h + 11 * s], [gx - gw, gt], [gx + gw, gt], [gx + gw, h + 11 * s]); g.lineJoin = 'round'; stroke(INK, 10 * s); stroke('#fff', 6 * s);
  }
  function moonArt(q) {
    const { W, base: h, hs: s, cy } = q; g.fillStyle = lin(0, 0, 0, h, '#04030f', '#0d0b2a', '#2a2358'); g.fillRect(0, 0, W, cy + 4); sd = 41;
    for (let i = 0; i < 170; i++) { g.globalAlpha = rnd(0.3, 1); const v = rnd(0.5, 1.7) * Math.max(0.8, s); el(rnd(0, W), rnd(0, h * 0.86), v, v); fill(i % 9 ? '#fff' : '#ffd9a0'); } g.globalAlpha = 1;
    const ex = W * 0.72, ey = h * 0.36, R = 62 * s, glow = g.createRadialGradient(ex, ey, R * 0.8, ex, ey, R * 1.7); glow.addColorStop(0, 'rgba(110,190,255,.55)'); glow.addColorStop(1, 'rgba(110,190,255,0)'); g.fillStyle = glow; g.fillRect(ex - R * 2, ey - R * 2, R * 4, R * 4); el(ex, ey, R, R); fill('#2b86d8'); g.save(); g.clip(); for (const [a, b, c, d, z] of [[-0.45, -0.35, 0.5, 0.36, 0.4], [-0.25, 0.42, 0.3, 0.42, -0.3], [0.55, 0.05, 0.34, 0.5, 0.2], [0.2, -0.78, 0.4, 0.16, 0]]) { el(ex + a * R, ey + b * R, c * R, d * R, z); fill('#46b35f'); } for (const [a, b, c] of [[-0.1, -0.12, 0.7], [0.3, 0.55, 0.6], [-0.6, 0.15, 0.4]]) { el(ex + a * R, ey + b * R, c * R, 0.075 * R, -0.15); fill('rgba(255,255,255,.8)'); } el(ex + R * 0.75, ey + R * 0.6, R * 1.25, R * 1.25); g.globalAlpha = 0.28; fill('#04030f'); g.globalAlpha = 1; g.restore(); el(ex, ey, R, R); stroke(INK, 3 * s);
    g.beginPath(); g.moveTo(0, cy + 6); let x = 0; for (; x < W + 80 * s; x += rnd(50, 110) * s) g.lineTo(x, h - rnd(8, 66) * s); g.lineTo(x, cy + 6); g.closePath(); fill(lin(0, h * 0.8, 0, h, '#7d7aa0', '#5b5880'));
    g.fillStyle = lin(0, h, 0, cy, '#cfcde0', '#9b98b8'); g.beginPath(); g.moveTo(0, cy + 6); for (x = 0; x <= W + 20; x += 20) g.lineTo(x, h + Math.sin(x / (70 * s)) * 5 * s); g.lineTo(W + 20, cy + 6); g.closePath(); g.fill();
    for (let i = 0; i < 11; i++) { const a = rnd(0, W), b = rnd(h + 14 * s, cy - 4 * s), v = rnd(9, 30) * s; el(a, b, v, v * 0.32); fill('#827fa3'); el(a, b + v * 0.07, v * 0.86, v * 0.22); fill('#a8a5c4'); }
    const lx = W * (q.tall ? 0.16 : 0.2), ly = h + 8 * s, v = s * 1.05; for (const k of [-1, 1]) { line([lx + k * 24 * v, ly - 36 * v], [lx + k * 46 * v, ly]); stroke(INK, 9 * v); stroke('#d9b24c', 4.5 * v); rr(lx + k * 46 * v - 11 * v, ly - 3 * v, 22 * v, 7 * v, 3 * v); fill('#d9b24c'); stroke(INK, 2.5 * v); } rr(lx - 33 * v, ly - 58 * v, 66 * v, 30 * v, 6 * v); fill('#e8bf55'); stroke(INK, 4 * v); rr(lx - 24 * v, ly - 100 * v, 48 * v, 44 * v, 14 * v); fill('#dfe4f2'); stroke(INK, 4 * v); el(lx, ly - 80 * v, 11 * v, 11 * v); fill('#5fc3ff'); stroke(INK, 3.5 * v);
    const dx = W * (q.tall ? 0.87 : 0.88), dr = 54 * s; g.beginPath(); g.arc(dx, h + 6 * s, dr, Math.PI, 0); g.closePath(); fill('rgba(170,225,255,.5)'); stroke(INK, 4 * s); for (const k of [-0.45, 0, 0.45]) { line([dx + k * dr, h + 6 * s], [dx + k * dr * 0.5, h + 6 * s - dr * (k ? 0.93 : 1)]); stroke('rgba(255,255,255,.75)', 2.5 * s); } for (const [a, c] of [[-26, '#2fa85a'], [2, '#3fc06c'], [25, '#2fa85a']]) { el(dx + a * s, h + 2 * s, 12 * s, 17 * s); fill(c); } g.fillStyle = '#7f7ca0'; g.fillRect(dx - dr - 4 * s, h + 4 * s, dr * 2 + 8 * s, 9 * s);
  }
  function harbourArt(L) { // The harbour at night: sky, mountains and houses.
    const { W, base: h, hs, tall } = L; g.fillStyle = lin(0, 0, 0, h, '#0b1033', '#1b2a63', '#40589c'); g.fillRect(0, 0, W, L.cy + 4); sd = 7;
    for (let i = 0; i < 130; i++) { g.globalAlpha = rnd(0.3, 0.95); const r = rnd(0.5, 1.5) * (tall ? 1 : hs); el(rnd(0, W), rnd(0, h * 0.62), r, r); fill('#fff'); } g.globalAlpha = 1;
    const pts = []; let up = 1; for (let x = -40; x < W + 160; x += rnd(70, 130) * hs) { pts.push([x, h * (up ? rnd(0.4, 0.52) : rnd(0.55, 0.62))]); up = 1 - up; }
    g.beginPath(); g.moveTo(-40, L.cy); for (const [x, y] of pts) g.lineTo(x, y); g.lineTo(W + 200, L.cy); g.closePath(); fill(lin(0, h * 0.38, 0, h * 0.9, '#e6eeff', '#7f95c9'));
    pts.forEach(([x, y], i) => { if (y > h * 0.53 || i + 1 >= pts.length) return; const [x2, y2] = pts[i + 1]; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.lineTo(lerp(x, x2, 0.1), y2 + h * 0.08); g.lineTo(x + 6 * hs, y + h * 0.07); g.closePath(); fill('rgba(60,80,150,.34)'); });
    const cols = ['#c8463f', '#e8b23c', '#3f8f7a', '#d9d4c6', '#3d6db5', '#d0703a', '#7f4f9b', '#4f9d5b'], s = hs; let x = -14 * s, i = 0;
    while (x < W + 20) {
      const w = rnd(74, 104) * s, hh = rnd(78, 118) * s, y = h - hh, r = 34 * s; g.fillStyle = cols[i++ % cols.length]; g.fillRect(x, y, w, hh + 4); g.fillStyle = 'rgba(0,0,0,.10)'; for (let k = 0; k < w; k += 5 * s) g.fillRect(x + k, y, 1.6 * s, hh); g.fillStyle = 'rgba(12,16,50,.26)'; g.fillRect(x, y, w, hh + 4);
      line([x - 5 * s, y], [x + w / 2, y - r], [x + w + 5 * s, y]); g.closePath(); fill('#5b3a46');
      g.beginPath(); g.moveTo(x - 7 * s, y + 4 * s); g.lineTo(x + w / 2, y - r - 5 * s); g.lineTo(x + w + 7 * s, y + 4 * s); g.quadraticCurveTo(x + w * 0.8, y - 4 * s, x + w / 2, y - r + 9 * s); g.quadraticCurveTo(x + w * 0.2, y - 4 * s, x - 7 * s, y + 4 * s); fill('#f2f7ff');
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const wx = x + w * (0.2 + a * 0.38), wy = y + hh * (0.16 + b * 0.38), ww = w * 0.22, wh = hh * 0.2; g.save(); if (rnd() > 0.25) { g.shadowColor = '#ffcf6b'; g.shadowBlur = 14 * s * D; g.fillStyle = '#ffd87a'; } else g.fillStyle = '#27335f'; g.fillRect(wx, wy, ww, wh); g.restore(); g.strokeStyle = '#fff'; g.lineWidth = 2 * s; g.strokeRect(wx, wy, ww, wh); line([wx + ww / 2, wy], [wx + ww / 2, wy + wh]); g.stroke(); }
      x += w + rnd(2, 10) * s;
    }
    g.fillStyle = lin(0, h, 0, L.cy, '#eef4ff', '#b9cbee'); g.fillRect(0, h, W, L.cy - h + 4);
  }
  function lightsArt(n) { // Northern lights: thin upright strips, so there is nothing to blur.
    const h = L.base * 0.66, z = L.tall ? 1 : L.hs * 1.5;
    for (const [col, y, a, k] of n ? [['80,220,255', 0.72, 0.34, 1], ['160,110,255', 0.52, 0.3, 2]] : [['60,245,170', 0.68, 0.5, 0]]) for (let x = 0; x < L.W; x += 1.5) {
      const u = x / z, yy = h * y + Math.sin(u / 52 + k * 2) * h * 0.13 + Math.sin(u / 21 + k) * h * 0.04, len = h * (0.46 + 0.12 * Math.sin(u / 33 + k)), q = lin(0, yy - len, 0, yy + 12, 'rgba(' + col + ',0)', 'rgba(' + col + ',.28)', 'rgba(' + col + ',1)', 'rgba(' + col + ',0)');
      g.globalAlpha = a * (0.6 + 0.4 * Math.abs(Math.sin(u / 17 + k))) * (0.8 + 0.2 * Math.sin(u / 5.3)); g.fillStyle = q; g.fillRect(x, yy - len, 1.5, len + 12);
    }
    g.globalAlpha = 1;
  }
  function counterArt() { // The counter and all that stands still on it.
    const { W, H, cy, tall, u } = L, h = H - cy; g.translate(0, 6 - cy); g.fillStyle = lin(0, cy, 0, H, '#c07f43', '#84491f'); g.fillRect(0, cy, W, h); g.fillStyle = '#e0a563'; g.fillRect(0, cy, W, tall ? 9 : 13 * u); g.fillStyle = INK; g.fillRect(0, cy - 3, W, 4);
    g.globalAlpha = 0.16; for (let i = 0; i < 9; i++) { const y = cy + 30 + i * (h - 30) / 9; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= W; x += 40) g.lineTo(x, y + Math.sin(x / 90 + i * 2) * 4); stroke('#3b1f0d', 2); } g.globalAlpha = 1;
    for (const b of L.boards) { rr(b.x - b.w / 2, b.y - b.h / 2 + 7, b.w, b.h, 20); fill('rgba(40,18,8,.34)'); rr(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 20); fill(lin(0, b.y - b.h / 2, 0, b.y + b.h / 2, '#f8e2b6', '#ebca92')); stroke(INK, 4); rr(b.x - b.w / 2 + 9, b.y - b.h / 2 + 9, b.w - 18, b.h - 18, 13); stroke('rgba(140,90,40,.35)', 3); }
    const under = (q) => { rr(q.x - q.w / 2, q.y - q.h / 2 + 6, q.w, q.h, 12); fill('rgba(40,18,8,.34)'); };
    for (const k in L.tubs) { const q = L.tubs[k]; under(q); tub(q.x, q.y, q.w, q.h, k); if (!game.can(k)) lid(q.x, q.y, q.w, q.h); }
    const P = L.pot; under(P); tub(P.x, P.y, P.w, P.h, 'pot');
    for (const k in L.bottles) { const q = L.bottles[k]; el(q.x, q.y + 42 * q.s, 27 * q.s, 9 * q.s); fill('rgba(40,18,8,.34)'); g.setLineDash([6, 5]); rr(q.x - 25 * q.s, q.y - 38 * q.s, 50 * q.s, 82 * q.s, 13 * q.s); stroke('rgba(255,255,255,.4)', 2.5); g.setLineDash([]); if (!game.can(k)) lock(q.x, q.y + 4 * q.s, 1.05 * q.s); }
    el(L.bin.x, L.bin.y + 36 * L.bin.s, 28 * L.bin.s, 8 * L.bin.s); fill('rgba(40,18,8,.34)');
    if (!tall && !TOUCH) { const T = L.tubs, B = L.bottles; key('1', T.bun.x, T.bun.y + 77 * u, u); key('4', P.x, P.y + 88 * u, u); for (const [no, k] of Object.entries(game.keys())) { if (T[k] && k !== 'bun') key(no, T[k].x, T[k].y + 77 * u, u); if (B[k]) key(no, B[k].x, B[k].y + 72 * u, u); } key('Backspace', L.bin.x + 80 * u, L.bin.y + 2 * u, u); }
  }
  function awningArt() {
    const { W, aw: h, n } = L, w = W / n, r = w / 2, edge = (i, dy) => { g.beginPath(); g.moveTo(i * w, 0); g.lineTo(i * w + w, 0); g.lineTo(i * w + w, h + dy); g.arc(i * w + r, h + dy, r, 0, Math.PI); g.closePath(); };
    for (let i = 0; i < n; i++) { edge(i, 7); fill('rgba(10,8,30,.4)'); } for (let i = 0; i < n; i++) { edge(i, 0); fill((game.up.gold ? ['#ffb700', '#fff0b3'] : game.place().cloth)[i % 2]); g.beginPath(); g.moveTo(i * w + w, h); g.arc(i * w + r, h, r, 0, Math.PI); stroke(INK, 3); }
    g.fillStyle = lin(0, 0, 0, h, 'rgba(0,0,0,.3)', 'rgba(0,0,0,0)'); g.fillRect(0, 0, W, h);
    for (let i = 0; i <= n; i++) { const b = L.tall ? 4 : 5.5 * L.u; el(i * w, h + 7, b * 3, b * 3); const q = g.createRadialGradient(i * w, h + 7, 0, i * w, h + 7, b * 3); q.addColorStop(0, 'rgba(255,215,106,.75)'); q.addColorStop(1, 'rgba(255,215,106,0)'); fill(q); el(i * w, h + 7, b, b); fill('#fff3c4'); }
  }
  function snowfall() {
    const { W, cy } = L, big = L.tall ? 1 : Math.max(1, L.hs); if (!flakes) { const n = Math.round(clamp(W * cy / 5200, 30, 90)); flakes = []; for (let i = 0; i < n; i++) flakes.push([Math.random() * W, Math.random() * cy, rand(0.9, 2.4) * big, rand(18, 46) * big, rand(0, 6)]); }
    const t = calm() ? 0 : game.t, dot = layer('flake', 0, 6 * big, 6 * big, () => { el(3 * big, 3 * big, 2.6 * big, 2.6 * big); fill('rgba(255,255,255,.85)'); }); for (const [x, y, r, v, p] of flakes) g.drawImage(dot, (x + Math.sin(t * 0.7 + p) * 14 + W) % W - r, (y + t * v) % (cy + 10) - 5 - r, r * 2.3, r * 2.3);
  }
  // What moves behind the customers. All of it is small pieces that are painted once and copied.
  function air() {
    const { W, base: h, cy, hs: s } = L, t = calm() ? 0 : game.t, id = game.place().id;
    if (id === 'harbour') { for (const n of [0, 1]) { g.globalAlpha = calm() ? 0.85 : 0.72 + 0.28 * Math.sin(t * (n ? 0.5 : 0.37) + n * 2); put(layer('lights' + n, 0, W, h * 0.72, () => lightsArt(n), 0.6), 0, 0); } g.globalAlpha = 1; snowfall(); }
    if (id === 'beach') {
      const c = layer('cloud', 0, 150 * s, 60 * s, () => { g.scale(s, s); g.globalAlpha = 0.92; for (const [x, y, q] of [[40, 36, 20], [70, 26, 25], [102, 36, 21], [70, 40, 22]]) { el(x, y, q * 1.25, q * 0.75); fill('#fff'); } }); for (const [x, y, v] of [[0.1, 0.17, 5], [0.45, 0.3, 8], [0.8, 0.42, 6]]) { const w = W + 170 * s; put(c, (x * w + t * v * s) % w - 160 * s, h * y); }
      g.lineCap = 'round'; for (let i = 0; i < 16; i++) { const y = h * (0.6 + 0.34 * ((i * 0.618) % 1)), z = (y / h - 0.5) * 2, x = (i * 0.377 % 1) * W + Math.sin(t * 0.8 + i) * 12 * s; g.globalAlpha = 0.35 + 0.35 * Math.sin(t * 1.4 + i * 2); line([x, y], [x + 34 * s * z, y]); stroke('#fff', 3 * s * z); } g.globalAlpha = 1;
    }
    if (id === 'city') {
      const car = layer('car', 0, 170 * s, 70 * s, () => { g.scale(s, s); g.beginPath(); g.moveTo(46, 30); g.quadraticCurveTo(54, 8, 74, 8); g.lineTo(104, 8); g.quadraticCurveTo(118, 8, 128, 30); g.closePath(); fill('#bfe6ff'); stroke(INK, 4); line([88, 9], [88, 30]); stroke(INK, 4); rr(10, 28, 148, 26, 10); fill('#ffc21a'); stroke(INK, 4); g.fillStyle = INK; for (let i = 0; i < 9; i++) g.fillRect(22 + i * 14, 38, 7, 6); rr(76, 1, 24, 9, 3); fill('#fff'); stroke(INK, 3); for (const x of [42, 126]) { el(x, 54, 13, 13); fill('#26263a'); stroke(INK, 3); el(x, 54, 5, 5); fill('#c9c2da'); } el(154, 38, 5, 6); fill('#fff6c4'); });
      const k = (t * 0.085 + 0.35) % 1; if (k < 0.55 && !calm()) put(car, lerp(-180 * s, W + 20 * s, k / 0.55), h - 24 * s);
      const e = (game.t - game.ride) / 1.7; if (e >= 0 && e < 1) put(layer('scoot', 0, 120 * s, 110 * s, () => { g.scale(2.1 * s, 2.1 * s); g.translate(28, 27); PIC.scoot(); }), lerp(-120 * s, W + 10 * s, e), h + 4 * s); // The delivery.
      g.globalAlpha = 0.34; g.beginPath(); const n = Math.round(clamp(W * cy / 9000, 24, 60)); for (let i = 0; i < n; i++) { const x = (i * 0.754 % 1) * (W + 60), y = ((i * 0.569 % 1) * cy + t * (420 + 20 * (i % 7)) * s) % (cy + 20) - 10; g.moveTo(x, y); g.lineTo(x - 5 * s, y + 20 * s); } if (!calm()) stroke('#cfe4ff', 1.8 * s); g.globalAlpha = 1;
    }
    if (id === 'stadium' && !calm()) { const f = layer('flash', 0, 44 * s, 44 * s, () => { const q = g.createRadialGradient(22 * s, 22 * s, 0, 22 * s, 22 * s, 22 * s); q.addColorStop(0, '#fff'); q.addColorStop(0.25, 'rgba(255,255,255,.8)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 44 * s, 44 * s); }); for (let i = 0; i < (game.cheer > game.t ? 24 : 7); i++) { const v = t * 0.9 + i * 0.37, n = Math.floor(v), k = v - n; if (k > 0.16) continue; const a = Math.abs(Math.sin(n * 12.9 + i * 78.2) * 43758.5) % 1, b = Math.abs(Math.sin(n * 39.3 + i * 11.1) * 24634.6) % 1; g.globalAlpha = 1 - k / 0.16; put(f, a * W - 22 * s, h * (0.44 + 0.34 * b) - 22 * s); } g.globalAlpha = 1; }
    if (id === 'moon') { for (let i = 0; i < 12; i++) { g.globalAlpha = 0.5 + 0.5 * Math.sin(t * (1 + i % 3 * 0.6) + i * 2); el((i * 0.618 % 1) * W, h * (0.1 + 0.6 * (i * 0.381 % 1)), 2.6 * Math.max(0.8, s), 2.6 * Math.max(0.8, s)); fill('#fff'); } g.globalAlpha = 1; }
  }
  function potNow() { // The sausages in the pot: pale ones fill up with colour while they get hot.
    const { x, y, w, h } = L.pot, n = game.pot.length, rows = n > 4 ? 2 : 1, cols = Math.ceil(n / rows), iw = w - Math.min(22, w * 0.2), ih = h - 20, cw = iw / cols, ch = ih / rows, sw = Math.min(cw * 0.78, 24 * Math.max(1, L.u)), sh = ch * 0.9;
    game.pot.forEach((s, i) => {
      const cx = x - iw / 2 + cw * (i % cols + 0.5), bob = calm() ? 0 : Math.sin(game.t * 3 + i * 1.9) * 1.2, cy = y - ih / 2 + ch * (Math.floor(i / cols) + 0.5) + bob, age = game.t - s.t; if (age < 0.12 || s.held) return;
      const z = s.heat >= 1 && s.ready ? 1 + 0.22 * (1 - out((game.t - s.ready) / 0.3)) : Math.min(1, age / 0.25); g.save(); g.translate(cx, cy); g.scale(z, z); rr(-sw / 2, -sh / 2, sw, sh, sw / 2);
      if (s.heat >= 1) { fill(lin(-sw / 2, 0, sw / 2, 0, '#ec8058', '#b9472f')); stroke(INK, 2.8); rr(-sw * 0.26, -sh * 0.36, sw * 0.17, sh * 0.6, sw * 0.08); fill('rgba(255,255,255,.45)'); } else { fill('#e9b9aa'); g.save(); g.clip(); g.fillStyle = '#cf6a4b'; g.fillRect(-sw / 2, sh / 2 - sh * s.heat, sw, sh); g.restore(); rr(-sw / 2, -sh / 2, sw, sh, sw / 2); stroke('rgba(42,26,46,.7)', 2.4); }
      g.restore();
    });
    if (calm()) return; const puff = layer('puff', 0, 44, 44, () => { const q = g.createRadialGradient(22, 22, 0, 22, 22, 22); q.addColorStop(0, 'rgba(255,255,255,.5)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 44, 44); });
    for (let i = 0; i < 5; i++) { const k = (game.t * 0.34 + i / 5) % 1, r = (14 + 22 * k) * Math.max(0.8, L.u * 1.2), px = x + Math.sin(i * 2.4 + k * 4) * w * 0.26; g.globalAlpha = 0.75 * Math.sin(k * Math.PI); g.drawImage(puff, px - r, y - h * 0.2 - k * h * 0.95 - r, r * 2, r * 2); } g.globalAlpha = 1;
  }
  function boardNow(i) {
    const b = L.boards[i], p = game.plates[i], d = game.drag; if (!p) return;
    const lifted = (d && d.k === 'dog' && d.i === i) || (game.back && game.back.k === 'dog' && game.back.i === i), y = b.y + 4, ring = () => rr(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 20);
    const over = d && d.k !== 'dog' && game.boardAt(d) === i, fine = d && d.k !== 'dog' && game.takes(d.k, i); // Green: let go and it lands here.
    if (fine) { ring(); if (over) fill('rgba(53,224,122,.3)'); stroke('#22b562', over ? 9 : 4 + Math.sin(game.t * 7) * 1.2); } else if (!TOUCH && L.boards.length > 1 && i === game.on) { ring(); stroke('#ffd23f', 6); }
    if (!p.bun || lifted) { g.globalAlpha = game.bunT && game.t - game.bunT < 0.5 ? 0.9 : 0.4; g.setLineDash([9, 8]); rr(b.x - b.hw * 0.52, y - b.hw * 0.17, b.hw * 1.04, b.hw * 0.34, b.hw * 0.17); stroke('#9a6a35', 3.5); g.setLineDash([]); g.globalAlpha = 1; return; }
    const sh = game.t - p.wob < 0.35 ? Math.sin(game.t * 60) * 7 * (1 - (game.t - p.wob) / 0.35) : 0; hotdog(b.x + sh, y, b.hw, p);
  }
  // Where the sauce of a bottle comes down right now.
  function tipAt(q) { const b = L.boards[q.i], s = b.hw / 200, [, , , ph, off] = SAUCES.find((v) => v[0] === q.k), a = clamp(q.t / RUN, 0, 1), u = -88 + 176 * (L.tall ? a : 1 - a); return { x: b.x + u * s, y: b.y + 4 + (off + Math.sin(u / 9 + ph) * 7) * s, z: Math.max(0.72, b.hw / 326 * 0.96) * (L.tall ? 0.9 : L.u) }; }
  function pours() { // The bottles that pour by themselves, and fly home after it.
    for (const q of game.pours) {
      const t = tipAt(q), h = game.home(q.k), hand = { x: t.x + 27 * t.z, y: t.y - 89 * t.z }; if (q.t >= RUN) { const e = out((q.t - RUN) / 0.18); handArt(q.k, lerp(hand.x, h.x, e), lerp(hand.y, h.y, e), null, 1 - e); continue; }
      const e = clamp(q.t / 0.07, 0, 1); if (e < 1) handArt(q.k, lerp(q.x, hand.x, e), lerp(q.y, hand.y, e), null, 1); else pourArt(q.k, t.x, t.y, t.z);
    }
  }
  function pourArt(k, x, y, z) { const [, c, d] = SAUCES.find((v) => v[0] === k), lift = 40 * z; line([x, y - lift], [x, y]); g.lineCap = 'round'; stroke(d, 9 * z); stroke(c, 5.6 * z); bottle(x + 27 * z, y - lift - 49 * z, z, k, Math.PI + 0.5); }
  // What is in the hand, or on its way back.
  function handArt(k, x, y, p, turn) {
    const b = L.boards[0]; if (SAUCE[k]) { bottle(x, y, L.bottles[k].s * 1.08, k, turn * (Math.PI + 0.5)); return; }
    if (BIT[k]) { // A handful.
      const w = 74 * Math.max(0.9, L.u * 1.15), big = BIT[k].n < 20, l = layer('pinch-' + k, 0, w, w * 0.8, () => { sd = 31; const q = w / 74; g.scale(q, q); if (big) [[-17, -6], [2, -13], [19, -3], [-9, 9], [10, 11]].forEach(([a, b], i) => bit(k, i, 37 + a, 30 + b, rnd(-0.5, 0.5), 1.25)); else for (let i = 0; i < 24; i++) { const a = rnd(0, TAU), v = Math.sqrt(rnd()) * 24; bit(k, i, 37 + Math.cos(a) * v * 1.15, 30 + Math.sin(a) * v * 0.8, rnd(0, 3), 1.2); } }); put(l, x - w / 2, y - w * 0.4); return;
    }
    if (k === 'pot') { put(part('saus', b.hw), x - b.hw * 0.6, y - b.hw * 0.27); return; } hotdog(x, y, b.hw, k === 'dog' ? p : {}, true);
  }
  function inHand() {
    const d = game.drag, f = game.back; if (f && (f.k !== 'dog' || game.plates[f.i].bun)) { const h = game.home(f.k, f.i), e = out(f.t / 0.16); handArt(f.k, lerp(f.x, h.x, e), lerp(f.y, h.y, e), game.plates[f.i], f.turn * (1 - e)); }
    if (!d) return; const z = d.z || 1; g.save(); g.translate(d.px, d.py); g.rotate(clamp((d.ix - d.px) * 0.004, -0.16, 0.16)); g.scale(z, z); handArt(d.k, 0, 0, d.k === 'dog' ? game.plates[d.i] : null, d.turn || 0); g.restore();
  }
  function guest(c) {
    const sp = L.px[1] - L.px[0], s = L.ps, x1 = L.px[c.slot]; let x = x1, y = L.py, m = 0, walk = 0; const left = c.left / c.wait;
    if (c.state === 'in') { const k = out(c.t / 0.9); x = lerp(c.from < 0 ? -sp * 0.5 : L.W + sp * 0.5, x1, k); walk = 1 - k; } else if (c.state === 'bye') { const k = clamp(c.t / 1.1, 0, 1) ** 1.6; x = lerp(x1, x1 < L.W / 2 || (x1 === L.W / 2 && c.from < 0) ? -sp * 0.6 : L.W + sp * 0.6, k); walk = 1; }
    if (c.state === 'wait') m = clamp((0.55 - left) / 0.42, 0, 1); if (c.state === 'mad' || c.angry) m = 1;
    if (walk > 0.05 && !calm()) y += -Math.abs(Math.sin(c.t * 11)) * 9 * s * Math.min(1, walk * 2); if (c.state === 'mad' || (c.shake && game.t - c.shake < 0.35)) x += Math.sin(game.t * 70) * 4 * s; if (c.state === 'wait' && !calm()) y += Math.sin(game.t * 2.2 + c.slot * 2) * 1.6 * s;
    person(x, y, s, c.look, m, { eat: c.state === 'yum' ? 1 : 0, t: game.t, blink: c.blink < 0, look: c.state === 'wait' ? Math.sin(game.t * 0.8 + c.slot * 3) * 0.7 : 0, down: c.state === 'wait' ? 0.6 : 0 });
    if (c.state === 'yum' && c.t > 0.27 && c.t < 0.78) { g.save(); g.translate(x, y + 38 * s); g.scale(1, 1); put(mini(c.o, 96 * s), -58 * s, -26 * s); g.restore(); }
  }
  function bubble(c) {
    if (c.state !== 'wait') return; const { w, h, s } = L.bub, x = L.px[c.slot], y = L.bub.y, left = clamp(c.left / c.wait, 0, 1), o = c.o, z = c.pop ? back((game.t - c.pop) / 0.25) : 1, dog = game.drag && game.drag.k === 'dog' ? game.drag : null, fits = (dog ? !game.diff(game.plates[dog.i], o).length : game.plates.some((p) => p.bun && !game.diff(p, o).length)), aim = dog && !game.overBin(dog) && game.guestAt(dog) === c, turn = game.teach(), lit = turn && turn.c === c ? game.slot(turn.k) : '';
    g.save(); g.translate(x, y + h / 2); g.scale(z * (aim ? 1.08 : 1), z * (aim ? 1.08 : 1)); g.translate(0, -h / 2); if (left < 0.25 && !calm()) g.rotate(Math.sin(game.t * 34) * 0.018);
    rr(-w / 2, -h / 2 + 4, w, h, 16 * s); fill('rgba(12,8,40,.36)'); rr(-w / 2, -h / 2, w, h, 16 * s); fill('#fff'); stroke(fits ? '#1fae5b' : aim ? '#ff7a1f' : lit ? '#ffc21a' : INK, fits || aim || lit ? 5 : 2.5); line([-10, h / 2 - 2], [0, h / 2 + 13], [11, h / 2 - 2]); fill('#fff');
    const mw = Math.min(w * 0.62, 88 * s), two = o.n > 1, tw = Math.min(w * 0.44, 74 * s); if (two) for (const k of [-1, 1]) put(mini(o, tw), k * tw * 0.53 - tw * 0.6, -h / 2 + 23 * s - tw * 0.27); else put(mini(o, mw), -mw * 0.6, -h / 2 + 23 * s - mw * 0.27); // Two hot dogs: two pictures.
    const list = TOPS.filter((t) => o[t]), miss = c.miss && game.t - c.missT < 2.6 ? c.miss : []; if (miss.includes('saus')) list.unshift('saus');
    const gap = Math.min(28 * s, (w - 12) / Math.max(1, list.length)), iy = h / 2 - 33 * s, r = Math.min(12.5 * s, gap * 0.47);
    if (!list.length) text('Just the sausage', 0, iy, 14 * s, '#6b5a72', { max: w - 16 });
    const at = (i) => (i - (list.length - 1) / 2) * gap, lamp = (t) => (miss.includes(t) ? 1 + 0.22 * Math.abs(Math.sin(game.t * 9)) : t === lit ? 1.12 + 0.14 * Math.sin(game.t * 7) : 1);
    g.save(); rr(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, 14 * s); g.clip(); list.forEach((t, i) => { if (miss.includes(t) || t === lit) { el(at(i), iy, r * 1.35 * lamp(t), r * 1.35 * lamp(t)); fill('#ffe08a'); } }); g.restore(); // All the lights first, so none of them hides a picture.
    list.forEach((t, i) => icon(t, at(i), iy, r * lamp(t)));
    const bw = w - 20, bh = 9 * s, by = h / 2 - 15 * s; rr(-bw / 2, by, bw, bh, bh); fill('#e4e1ee'); if (left > 0.02) { rr(-bw / 2, by, Math.max(bh, bw * left), bh, bh); fill(left > 0.55 ? '#2fbf66' : left > 0.3 ? '#ffb52e' : '#ff4438'); }
    g.restore(); if (!L.tall && !TOUCH) key('QWE'[c.slot], x + 86 * L.ps, L.cy - 24 * L.u, L.u);
  }
  function hud() {
    const { y, s } = L.hud, W = L.W, left = 8 + game.inset, m = game.mult(), hw = [104, 114][game.up.heart] * s, bw = 158 * s, tw = 92 * s, right = W - 8 - tw, mx = clamp(W / 2, left + hw + 6 + bw / 2, right - 6 - bw / 2);
    rr(left, y - 20 * s, hw, 40 * s, 20 * s); fill('rgba(26,16,40,.86)'); const most = game.most(), hg = (most > 4 ? 22 : most > 3 ? 26 : 31) * s; for (let i = 0; i < most; i++) { const hit = i === game.hearts && game.broke && game.t - game.broke < 0.5; heart(left + hw / 2 + (i - (most - 1) / 2) * hg, y + 1, s * (most > 4 ? 0.8 : 1) * (hit ? 1.7 - (game.t - game.broke) * 1.4 : 0.98), i < game.hearts || (hit && Math.sin(game.t * 40) > 0)); }
    rr(mx - bw / 2, y - 24 * s, bw, 48 * s, 24 * s); fill('rgba(26,16,40,.88)'); text(usd(game.shown), mx, y - 6 * s, 25 * s, '#ffd23f', { max: bw - 20 * s }); text('Day ' + game.day + ' · ' + (game.left > 0 ? game.left + ' to go' : 'closing'), mx, y + 14 * s, 13.5 * s, '#e9dcf2', { max: bw - 24 * s });
    const at = m === 1 ? game.streak / TIMES2 : m === 2 ? (game.streak - TIMES2) / (TIMES3 - TIMES2) : 1; rr(right, y - 20 * s, tw, 40 * s, 20 * s); fill(m > 1 ? (m > 2 ? '#e0202c' : '#ff7a1c') : 'rgba(26,16,40,.86)'); if (m > 1) stroke('#fff', 2);
    text(m > 1 ? 'TIMES ' + m : 'In a row', right + tw / 2, y - 5 * s, (m > 1 ? 18 : 14) * s, '#fff'); if (game.cheer > game.t) { const k = 1 + 0.05 * Math.sin(game.t * 9), cx = L.tall ? mx : mx + 158 * s, cy = L.tall ? y + 39 * s : y; rr(cx - 62 * s * k, cy - 13 * s, 124 * s * k, 26 * s, 13 * s); fill('#ffd23f'); stroke(INK, 3 * s); text('Double pay ' + Math.ceil(game.cheer - game.t), cx, cy, 15 * s, INK); } const n = 5, on = Math.round(at * n); for (let i = 0; i < n; i++) { el(right + tw / 2 + (i - (n - 1) / 2) * 13 * s, y + 11 * s, 4 * s, 4 * s); fill(i < on ? '#ffd23f' : 'rgba(255,255,255,.28)'); }
  }
  function tell(t, x, y, s) { g.font = '400 ' + s + 'px ' + FONT; const w = g.measureText(t).width + s * 1.3; x = clamp(x, w / 2 + 6, L.W - w / 2 - 6); rr(x - w / 2, y - s * 0.85, w, s * 1.7, s * 0.7); fill('#ffd23f'); stroke(INK, 3); text(t, x, y + 1, s, INK); }
  function glove(x, y, s, shut) { // A hand that shows what to drag.
    g.save(); g.translate(x, y); g.scale(s, s); g.rotate(-0.25); g.lineJoin = 'round'; const up = shut ? -8 : -20; g.beginPath(); g.moveTo(-5, 12); g.lineTo(-5, up); g.quadraticCurveTo(0, up - 8, 5, up); g.lineTo(5, 2); g.quadraticCurveTo(12, -3, 14, 4); g.quadraticCurveTo(21, 0, 22, 8); g.quadraticCurveTo(29, 6, 28, 15); g.quadraticCurveTo(28, 34, 16, 40); g.lineTo(0, 40); g.quadraticCurveTo(-10, 32, -18, 20); g.quadraticCurveTo(-18, 12, -11, 14); g.closePath(); stroke(INK, 7); fill('#fff'); g.restore();
  }
  function tag(words, x, y, s, dy = 0) { // A yellow label with a point at the thing below it (x, y).
    g.font = '400 ' + s + 'px ' + FONT; const w = g.measureText(words).width + s * 1.3, h = s * 1.7, cx = clamp(x, w / 2 + 6, L.W - w / 2 - 6), top = y - s * 0.6 - h + dy, a = s * 0.55; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x - a, top + h - 2); g.lineTo(x, y + dy); g.lineTo(x + a, top + h - 2); g.closePath(); fill('#ffd23f'); stroke(INK, 3); rr(cx - w / 2, top, w, h, s * 0.7); fill('#ffd23f'); stroke(INK, 3); g.beginPath(); g.moveTo(x - a + 2, top + h - 3); g.lineTo(x, y + dy - 5); g.lineTo(x + a - 2, top + h - 3); g.closePath(); fill('#ffd23f'); text(words, cx, top + h / 2 + 1, s, INK);
  }
  function glow(q, w, h) { // The light around the thing whose turn it is.
    const a = calm() ? 0.5 : 0.5 + 0.5 * Math.sin(game.t * 6); for (const [m, o] of [[15, 0.16], [9, 0.28], [4, 0.95]]) { const e = m + a * 3; rr(q.x - w / 2 - e, q.y - h / 2 - e, w + 2 * e, h + 2 * e, 14 + e); g.globalAlpha = o; stroke('#ffe14a', m > 4 ? 9 : 6); } g.globalAlpha = 1;
  }
  // Help, only the first time (teach()): the thing lights up with its name, and a hand shows where to drag it.
  function guide() {
    const k = L.tall ? 1 : L.u * 1.15, fs = 17 * k, d = game.drag, hop = calm() ? 0 : Math.abs(Math.sin(game.t * 5)) * -6 * k;
    if (game.gull && !game.gull.off && !game.gull.got && !game.knows[game.place().foe] && game.gull.x > -40 && game.gull.x < L.W + 40) { tell(TAP + ' the ' + FOES[game.place().foe].name + '!', game.gull.x, Math.max(L.tall ? L.bub.y + L.bub.h / 2 + 32 : L.aw + 40, game.gull.y - 62 * k), fs); return; } // Below the orders.
    if (game.phase !== 'day' || game.pt < 1) return; const n = game.teach(); if (!n) return; const b = L.boards[n.i], mid = { x: b.x, y: b.y + 4 };
    const face = n.c && { x: L.px[n.c.slot], y: L.py + 60 * L.ps }, path = (from, to) => { // Dots from the thing to where it goes, and a hand.
      g.globalAlpha = 0.85; g.setLineDash([3, 11]); g.lineCap = 'round'; line([from.x, from.y], [to.x, to.y]); stroke(INK, 8); stroke('#ffd23f', 5); g.setLineDash([]); g.globalAlpha = 1;
      const t = calm() ? 0.5 : (game.t * 0.62) % 1, m = clamp((t - 0.14) / 0.6, 0, 1), z = m * m * (3 - 2 * m); g.globalAlpha = clamp(Math.min(t * 9, (1 - t) * 7), 0, 1); glove(lerp(from.x, to.x, z), lerp(from.y, to.y, z) + 14 * k, 1.05 * k, t > 0.1 && t < 0.84); g.globalAlpha = 1;
    };
    if (d && d.k === 'dog') { if (d.i !== n.i || d.far <= 10) return; if (n.k === 'give') glow({ x: face.x, y: L.py }, 120 * L.ps, 130 * L.ps); else if (n.k === 'bin') tag('Let go here', L.bin.x, L.bin.y - 44 * L.bin.s, fs, hop); return; }
    if (d && d.k === n.k) { if (d.far > 10) tell('Let go here', b.x, b.y + b.h * 0.36, fs); return; }
    if (n.k === 'give') { if (d || game.pours.some((q) => q.i === n.i && q.t < RUN)) return; glow(b, b.w - 6, b.h - 6); path({ x: b.x, y: b.y - b.h * 0.12 }, face); tag('Drag it to them', b.x, b.y - b.h * 0.24, fs, hop); return; }
    if (n.k === 'bin') { if (d) return; path(mid, L.bin); tag('Nobody wants this. Bin it', b.x, b.y - b.h * 0.24, fs, hop); return; }
    const q = game.home(n.k), w = q.w || 58 * q.s, h = q.h || 108 * q.s, at = { x: q.x, y: q.y - (q.h ? 0 : 6 * q.s) }; if (d) return; path(at, mid); glow(at, w, h); tag(NAME[game.slot(n.k)], q.x, at.y - h / 2 - 6, fs, hop);
  }
  function effects() {
    const { W } = L; for (const b of game.bits) { if (b.k === 'star') { star(b.x, b.y, 6 * b.s * clamp(b.life * 4, 0, 1), true); continue; } g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.scale(b.s, b.s); BIT[b.k].draw(Math.floor(Math.abs(b.x))); g.restore(); }
    for (const f of game.fx) {
      if (f.t < 0) continue; const k = f.t / f.d;
      if (f.kind === 'dog') { const e = out(k), z = lerp(1, 0.32, e); g.save(); g.translate(lerp(f.x, f.tx, e), lerp(f.y, f.ty, e) - Math.sin(k * Math.PI) * 30); g.scale(z, z); hotdog(0, 0, f.w, f.p, true); g.restore(); } else if (f.kind === 'coin') { const e = k * k, cx = lerp(f.x, W / 2, e), cy = lerp(f.y, L.hud.y, e) - Math.sin(k * Math.PI) * 34; coin(cx, cy, 9 * Math.max(0.9, L.tall ? 1 : L.u * 1.2)); }
    }
    for (const f of game.fx) if (f.kind === 'say') { const k = f.t / f.d, z = back(k * 5), s = 21 * (L.tall ? 1 : Math.max(1, L.u * 1.3)); g.font = '400 ' + s + 'px ' + FONT; const w = g.measureText(f.text).width / 2 + 8; g.save(); g.globalAlpha = clamp((1 - k) * 4, 0, 1); g.translate(clamp(f.x, w, W - w), f.y - out(k) * 26); g.scale(z, z); text(f.text, 0, 0, s, f.col, { out: INK, ow: 6 }); g.restore(); }
  }

  /* ---------- 7. The cards: start, end of a day, shop ---------- */
  function button(id, x, y, w, h, label, o = {}) {
    const b = { id, x: x - w / 2, y: y - h / 2, w, h, main: o.main }; game.btns.push(b); const over = !TOUCH && game.mouse && inBox(game.mouse, b), r = Math.min(18, h * 0.36);
    rr(b.x, b.y + 5, w, h, r); fill(INK); rr(b.x, b.y + (over ? 2 : 0), w, h, r); fill(o.main ? (over ? '#ff9640' : '#ff7a1f') : '#fff'); stroke(INK, 3.5); if (label) text(label, x, y + 1 + (over ? 2 : 0), o.fs || h * 0.46, o.main ? '#fff' : INK, { max: w - 24, out: o.main ? INK : null, ow: 5 }); return over;
  }
  function card(w, h, y = L.H / 2) { const x = L.W / 2, k = back(game.pt / 0.3), z = lerp(0.9, 1, k); g.fillStyle = 'rgba(14,8,32,' + 0.5 * clamp(game.pt * 5, 0, 1) + ')'; g.fillRect(0, 0, L.W, L.H); g.translate(x, y); g.scale(z, z); g.translate(-x, -y); rr(x - w / 2, y - h / 2 + 8, w, h, 24); fill(INK); rr(x - w / 2, y - h / 2, w, h, 24); fill('#fff3dc'); stroke(INK, 4); return { x, t: y - h / 2, b: y + h / 2 }; }
  const zoom = () => (L.tall ? clamp(L.H / 760, 0.8, 1) : clamp(L.H / 800, 0.8, 1.3));
  function menuCard() {
    const z = zoom(), { W, H } = L, x = W / 2, w = Math.min(W - 24, 470 * z); g.fillStyle = 'rgba(14,8,32,.34)'; g.fillRect(0, 0, W, H);
    const ty = L.tall ? H * 0.2 : H * 0.25, j = calm() ? 0 : Math.sin(game.t * 2) * 0.012; g.save(); g.translate(x, ty); g.rotate(-0.03 + j); text('HOT DOG', 0, -34 * z, 74 * z, '#fff', { out: INK, ow: 15 * z, max: W - 40 }); text('RUSH', 0, 34 * z, 82 * z, '#ffd23f', { out: INK, ow: 15 * z }); g.restore();
    const dw = Math.min(W * 0.72, 360 * z); hotdog(x, ty + 132 * z, dw, { saus: 1, ...Object.fromEntries([...game.place().dry, ...game.place().wet.slice(0, 3)].map((k) => [k, true])) }, true); const y = L.tall ? H * 0.56 : ty + 285 * z, first = game.day === 1 && game.served === 0 && !game.money;
    rr(x - w / 2, y - 48 * z, w, 96 * z, 20); fill('rgba(26,16,40,.86)'); text(first ? 'Make it the way they asked,' : 'Day ' + game.day + ' ' + game.place().to, x, y - 18 * z, (first ? 24 : 30) * z, '#fff', { max: w - 28 }); text(first ? 'before they get angry.' : 'You have ' + usd(game.money), x, y + 18 * z, 24 * z, first ? '#fff' : '#ffd23f', { max: w - 28 });
    button('open', x, y + 102 * z, Math.min(w, 330 * z), 70 * z, first ? 'Open the stand' : 'Open day ' + game.day, { main: true, fs: 32 * z }); if (!first) for (const [id, k, name] of [['shop', -1, 'Shop'], ['map', 1, 'Map']]) { const bw = Math.min(w / 2 - 6 * z, 159 * z); button(id, x + k * (bw / 2 + 6 * z), y + 176 * z, bw, 50 * z, name, { fs: 23 * z }); }
    if (!first) { const sure = game.t - game.sure < 3; button('again', x, y + 232 * z, Math.min(w, 210 * z), 36 * z, sure ? 'Sure? ' + TAP + ' again' : 'Start from day 1', { fs: 17 * z }); }
  }
  function resultCard() {
    const z = zoom(), s = game.st, w = Math.min(L.W - 20, 460 * z), h = 500 * z, c = card(w, h), won = game.won, d = won ? game.day - 1 : game.day; text(won ? 'Day ' + d + ' done!' : 'Closed early', c.x, c.t + 48 * z, 42 * z, won ? '#d8323c' : '#6a4a9c', { max: w - 40 });
    if (won) for (let i = 0; i < 3; i++) { const k = back((game.pt - 0.3 - i * 0.18) / 0.3), on = i < game.stars; star(c.x + (i - 1) * 84 * z, c.t + 122 * z - (i === 1 ? 8 * z : 0), 36 * z * (on ? k : 1), on); } else { text(game.most() + ' customers gave up.', c.x, c.t + 104 * z, 22 * z, INK); text('You keep the money. Same day again!', c.x, c.t + 134 * z, 22 * z, INK, { max: w - 30 }); }
    const rows = [['Hot dogs sold', s.sold], ['PERFECT ones', s.perfect], ['Tips', usd(s.tips)], ['Gave up waiting', s.lost]]; rows.forEach(([a, b], i) => { const y = c.t + (196 + i * 34) * z; if (i) { g.fillStyle = 'rgba(42,26,46,.12)'; g.fillRect(c.x - w / 2 + 34 * z, y - 17 * z, w - 68 * z, 2); } text(a, c.x - w / 2 + 34 * z, y, 21 * z, '#6b4a34', { al: 'left' }); text(String(b), c.x + w / 2 - 34 * z, y, 22 * z, INK, { al: 'right' }); });
    const n = lerp(0, game.earned, out((game.pt - 0.4) / 0.8)); text('+' + usd(n), c.x, c.t + 356 * z, 46 * z, '#ffb01f', { out: INK, ow: 8 * z, max: w - 40 }); if (game.prize) text((game.days.every((d) => d > DAYS) ? 'You did every place!' : DAYS + ' days ' + game.place().to + '!') + ' Prize: ' + usd(game.prize), c.x, c.t + 394 * z, 20 * z, '#d8323c', { max: w - 40 }); else if (game.rec) text('Your best day yet!', c.x, c.t + 394 * z, 19 * z, '#1a8f4a'); button('shop', c.x, c.b - 52 * z, Math.min(w - 60 * z, 300 * z), 64 * z, 'To the shop', { main: true, fs: 29 * z });
  }
  const PIC = {
    ...Object.fromEntries(WET.map((k) => [k, () => bottle(0, 2, 0.46, k)])),
    best() { g.save(); g.rotate(-0.35); rr(-25, -10, 50, 20, 10); fill('#d9603f'); stroke(INK, 3); rr(-17, -6, 26, 4, 2); fill('rgba(255,255,255,.55)'); g.restore(); star(13, -12, 10, true); }, hand() { rr(-15, -21, 30, 24, 7); fill('#cdd6e8'); stroke(INK, 3); for (const k of [-6, 6]) { el(k, -10, 4, 4); fill('#2fbfe0'); stroke(INK, 2); } line([0, -21], [0, -27]); stroke(INK, 3); el(0, -28, 3, 3); fill('#ff4a5c'); rr(-11, 5, 22, 17, 4); fill('#aab6cb'); stroke(INK, 3); line([11, 11], [22, 5]); stroke(INK, 5); line([-11, 11], [-22, 5]); stroke(INK, 5); rr(16, -6, 9, 13, 4); fill('#d9603f'); stroke(INK, 2.5); },
    sign() { line([-12, 4], [-12, 24]); stroke(INK, 5); line([12, 4], [12, 24]); stroke(INK, 5); rr(-24, -20, 48, 27, 6); fill('#ffd23f'); stroke(INK, 3); g.save(); g.translate(0, -6); g.scale(0.17, 0.17); hotdog(0, 0, 200, { saus: 1, ket: true }, true); g.restore(); }, heart() { heart(0, 2, 1.35, true); },
    charm() { for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; el(Math.cos(a) * 10, Math.sin(a) * 10 - 4, 9, 9); fill('#3fbf5a'); stroke(INK, 3); } el(0, -4, 6, 6); fill('#3fbf5a'); g.beginPath(); g.moveTo(1, 4); g.quadraticCurveTo(4, 14, 12, 22); g.lineCap = 'round'; stroke(INK, 7); stroke('#2f8f45', 3); },
    pot() { icon('saus', -7, -8, 15); icon('saus', 7, 4, 15); icon('saus', -5, 14, 15); }, heat() { g.beginPath(); g.moveTo(0, -24); g.bezierCurveTo(20, -6, 20, 22, 0, 23); g.bezierCurveTo(-20, 22, -18, 2, -8, -5); g.quadraticCurveTo(-4, 2, -2, 3); g.quadraticCurveTo(-5, -12, 0, -24); g.closePath(); fill('#ff7a1f'); stroke(INK, 3); g.beginPath(); g.moveTo(1, 2); g.bezierCurveTo(10, 10, 8, 20, 0, 20); g.bezierCurveTo(-9, 20, -8, 11, 1, 2); fill('#ffd23f'); },
    ice() { poly([-11, 0], [11, 0], [0, 25]); fill('#e8a552'); stroke(INK, 3); line([-6, 2], [3, 17]); stroke('#a8671c', 2); line([6, 2], [-3, 17]); stroke('#a8671c', 2); el(-6, -6, 9, 9); fill('#ff9ccf'); stroke(INK, 3); el(7, -6, 9, 9); fill('#fff3d6'); stroke(INK, 3); el(0, -15, 9, 9); fill('#8fe0c0'); stroke(INK, 3); },
    grill() { for (const k of [-9, 3]) { g.save(); g.translate(0, k); g.rotate(-0.12); rr(-22, -6, 44, 12, 6); fill('#c9502f'); stroke(INK, 3); for (const a of [-12, -3, 6, 14]) { line([a - 2, -5], [a + 2, 5]); stroke('#5b2110', 3); } g.restore(); } for (const k of [-14, 0, 14]) { line([k, 14], [k, 23]); stroke(INK, 4); } line([-24, 15], [24, 15]); stroke(INK, 4); },
    shade() { line([0, -18], [0, 24]); stroke(INK, 5); g.beginPath(); g.arc(0, 0, 24, Math.PI, 0); g.closePath(); fill('#ff5c5c'); g.beginPath(); g.moveTo(0, -24); g.quadraticCurveTo(-13, -18, -12, 0); g.lineTo(12, 0); g.quadraticCurveTo(13, -18, 0, -24); g.closePath(); fill('#fff'); g.beginPath(); g.arc(0, 0, 24, Math.PI, 0); g.closePath(); stroke(INK, 3); },
    flag() { for (const [a, c] of [[-16, '#ff5c5c'], [4, '#ffd23f']]) { line([a, -22], [a, 24]); stroke(INK, 4); poly([a, -21], [a + 20, -12], [a, -3]); fill(c); stroke(INK, 3); } },
    bucket() { g.beginPath(); g.arc(0, -8, 15, Math.PI, 0); stroke(INK, 3); poly([-18, -8], [18, -8], [13, 22], [-13, 22]); fill('#2f9be0'); stroke(INK, 3); rr(-21, -12, 42, 8, 4); fill('#7cc8f5'); stroke(INK, 3); for (const k of [-1, 1]) { el(k * 6, -16, 4, 4); fill('#fff'); stroke(INK, 2); el(k * 6, -16, 1.4, 1.4); fill(INK); } },
    scoot() { for (const k of [-15, 15]) { el(k, 15, 8, 8); fill('#26263a'); stroke(INK, 2); el(k, 15, 3, 3); fill('#c9c2da'); } g.beginPath(); g.moveTo(-20, 8); g.quadraticCurveTo(-18, -4, -4, -3); g.lineTo(-2, 5); g.lineTo(8, 5); g.lineTo(12, -16); g.lineTo(17, -16); g.lineTo(18, 10); g.lineTo(-14, 11); g.closePath(); g.lineJoin = 'round'; fill('#ff5c5c'); stroke(INK, 3); line([8, -19], [18, -18]); stroke(INK, 4); rr(-24, -21, 19, 17, 3); fill('#ffd23f'); stroke(INK, 3); },
    music() { el(-10, 14, 7, 6); fill('#8d5bff'); stroke(INK, 3); el(13, 9, 7, 6); fill('#8d5bff'); stroke(INK, 3); line([-4, 13], [-4, -17], [19, -21], [19, 8]); stroke(INK, 4); line([-4, -13], [19, -17]); stroke(INK, 6); },
    neon() { rr(-23, -19, 46, 36, 7); fill('#1c1240'); stroke(INK, 3); rr(-18, -14, 36, 26, 5); stroke('#ff5cc0', 3); g.lineCap = 'round'; line([-10, -1], [8, -1]); stroke('#ffd23f', 5); line([2, -8], [10, -1], [2, 6]); g.lineJoin = 'round'; stroke('#ffd23f', 4); line([0, 17], [0, 25]); stroke(INK, 5); },
    guard() { g.save(); g.rotate(-0.6); poly([8, -9], [32, -19], [32, 19], [8, 9]); fill('rgba(255,226,110,.75)'); rr(-24, -5, 25, 10, 3); fill('#4d5a78'); stroke(INK, 3); poly([0, -6], [9, -10], [9, 10], [0, 6]); fill('#aab6cb'); stroke(INK, 3); g.restore(); },
    screen() { rr(-25, -20, 50, 32, 5); fill('#16204a'); stroke(INK, 3); rr(-20, -15, 40, 22, 2); fill('#3fae52'); line([0, -15], [0, 7]); stroke('#fff', 2); el(0, -4, 6, 6); stroke('#fff', 2); for (const k of [-14, 14]) { line([k, 12], [k, 24]); stroke(INK, 5); } },
    goal() { g.save(); g.rotate(-0.35); poly([-20, -4], [4, -6], [20, -18], [20, 18], [4, 6], [-20, 4]); fill('#ff3f4e'); stroke(INK, 3); el(20, 0, 4, 18); fill('#ffd23f'); stroke(INK, 3); rr(-27, -6, 9, 12, 3); fill('#fff'); stroke(INK, 3); g.restore(); },
    keeper() { rr(-14, 6, 26, 18, 5); fill('#fff'); stroke(INK, 3); for (const [a, h] of [[-13, 17], [-5, 23], [3, 22], [11, 16]]) { rr(a - 4, 8 - h - 4, 9, h, 4.5); fill('#2fbf66'); stroke(INK, 2.6); } rr(13, -2, 12, 10, 5); fill('#2fbf66'); stroke(INK, 2.6); rr(-17, -1, 34, 17, 6); fill('#2fbf66'); stroke(INK, 3); el(0, 7, 5, 5); fill('#fff'); },
    scarf() { rr(-20, -18, 40, 13, 6); fill('#d8323c'); stroke(INK, 3); for (const [a, h] of [[-12, 30], [3, 24]]) { rr(a, -8, 13, h, 2); fill('#d8323c'); stroke(INK, 3); for (let b = 0; b < 3; b++) { g.fillStyle = '#fff'; g.fillRect(a + 1.5, -3 + b * 8, 10, 3.6); } } },
    tele() { for (const [y, a] of [[18, 1], [-20, 1]]) { el(0, y, 21, 6); fill('#6a4ad0'); stroke(INK, 3); } g.globalAlpha = 0.6; poly([-15, -16], [15, -16], [15, 15], [-15, 15]); fill('#8ff0ff'); g.globalAlpha = 1; icon('saus', 0, -1, 14); },
    air() { rr(-9, -14, 18, 37, 8); fill('#5fc3ff'); stroke(INK, 3); rr(-5, -23, 10, 9, 2); fill('#cdd6e8'); stroke(INK, 3); line([5, -19], [18, -19], [18, -4]); g.lineJoin = 'round'; stroke(INK, 4); rr(-6, -6, 4, 20, 2); fill('rgba(255,255,255,.65)'); el(18, 1, 6, 5); fill('#ffd23f'); stroke(INK, 2.5); },
    dish() { g.save(); g.rotate(-0.7); g.beginPath(); g.arc(0, -8, 20, 0, Math.PI); g.closePath(); fill('#dfe6ff'); stroke(INK, 3); line([0, -8], [0, -22]); stroke(INK, 4); el(0, -24, 4, 4); fill('#ff4a5c'); stroke(INK, 2); g.restore(); line([4, 8], [-6, 24], [14, 24], [4, 8]); g.lineJoin = 'round'; stroke(INK, 4); },
    laser() { for (const k of [-19, 19]) { rr(k - 5, -20, 10, 44, 4); fill('#4d5a78'); stroke(INK, 3); } for (const y of [-10, 2, 14]) { line([-13, y], [13, y]); stroke('#ff2f4e', 5); stroke('#ffc2cc', 1.8); } },
    luck() { star(0, 0, 24, true); for (const k of [-6, 6]) { el(k, -1, 2.4, 3.2); fill(INK); } g.beginPath(); g.arc(0, 3, 6, 0.3, Math.PI - 0.3); g.lineCap = 'round'; stroke(INK, 2.6); },
    gold() { for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-24 + i * 12, -20); g.lineTo(-12 + i * 12, -20); g.lineTo(-12 + i * 12, -4); g.arc(-18 + i * 12, -4, 6, 0, Math.PI); g.closePath(); fill(i % 2 ? '#fff0b3' : '#ffb700'); stroke(INK, 2.5); } line([-19, 2], [-19, 22]); stroke(INK, 4); line([19, 2], [19, 22]); stroke(INK, 4); rr(-24, 9, 48, 14, 4); fill('#ffb700'); stroke(INK, 3); },
    plate() { for (const k of [-1, 1]) { rr(k * 13 - 11, -19, 22, 38, 6); fill('#f3d9a8'); stroke(INK, 3); rr(k * 13 - 5, -12, 10, 24, 5); fill('#d9603f'); stroke(INK, 2); } }, buns() { for (const [a, b] of [[-5, -12], [5, 0], [-3, 12]]) { rr(a - 17, b - 7, 34, 14, 7); fill('#ffc56b'); stroke(INK, 3); rr(a - 12, b - 4, 16, 3, 1.5); fill('rgba(255,255,255,.6)'); } }, coffee() { rr(-15, -10, 26, 30, 5); fill('#fff'); stroke(INK, 3); el(12, 4, 7, 8); stroke(INK, 3); g.fillStyle = '#7b4a35'; g.fillRect(-12, -7, 20, 6); for (const k of [-6, 3]) { g.beginPath(); g.moveTo(k, -14); g.quadraticCurveTo(k + 5, -18, k, -24); stroke('#9fb0cc', 3); } },
    tips() { rr(-15, -12, 30, 33, 7); fill('#cfeaf5'); stroke(INK, 3); coin(-5, 12, 6); coin(6, 13, 6); coin(1, 4, 6); coin(0, -20, 6); }, scare() { line([0, -8], [0, 24]); stroke('#7b4a35', 5); line([-20, 2], [20, 2]); stroke('#7b4a35', 5); rr(-11, -2, 22, 18, 3); fill('#d8323c'); stroke(INK, 2.5); el(0, -12, 9, 9); fill('#ffd691'); stroke(INK, 2.5); line([-14, -18], [14, -18]); stroke(INK, 4); rr(-8, -28, 16, 10, 3); fill('#5b3a46'); stroke(INK, 2.5); },
  };
  function ware(u, x, y, w, h, z, row, no) {
    const n = game.up[u.id], full = n >= u.cost.length, cost = u.cost[n], can = game.affords(u), jig = game.poorId === u.id && game.t - game.poor < 0.35 ? Math.sin(game.t * 60) * 6 : 0, new_ = game.boughtId === u.id && game.t - game.bought < 0.4 ? 1 + 0.06 * Math.sin((game.t - game.bought) / 0.4 * Math.PI) : 1;
    const b = { id: 'buy-' + u.id, x, y, w, h }; if (!full) game.btns.push(b); const over = !TOUCH && !full && game.mouse && inBox(game.mouse, b); g.save(); g.translate(x + w / 2 + jig, y + h / 2); g.scale(new_, new_); g.translate(-w / 2, -h / 2); rr(0, 4, w, h, 15); fill('rgba(42,26,46,.85)'); rr(0, 0, w, h, 15); fill(full ? '#d9f0d4' : over ? '#fff' : can ? '#fffaf0' : '#eee0c8'); stroke(INK, 3);
    const pr = (px, py, pw, ph) => { if (full) { text('Got it', px, py, 19 * z, '#1a8f4a'); return; } rr(px - pw / 2, py - ph / 2, pw, ph, ph / 2); fill(can ? '#2fae5e' : '#a99a94'); stroke(INK, 2.5); text(usd(cost), px, py + 1, ph * 0.56, '#fff', { max: pw - 12 }); }, dg = u.cost.length > 3 ? 11 * z : 14 * z, dr = u.cost.length > 3 ? 4 * z : 5 * z;
    const dots = (dx, dy) => { if (u.cost.length < 2) return; for (let i = 0; i < u.cost.length; i++) { el(dx + i * dg, dy, dr, dr); fill(i < n ? '#2fae5e' : '#fff'); stroke(INK, 2); } }, words = full ? (u.top ? 'Unlocked' : 'All done') : u.text[n], dotW = u.cost.length > 1 ? (u.cost.length - 1) * dg + 14 * z : 0; if (u.top && !full) lock(row ? 57 * z : w - 17 * z, row ? h - 14 * z : 19 * z, 0.62 * z);
    if (row) { g.save(); g.translate(36 * z, h / 2); const q = Math.min(1, h / 62) * 0.98; g.scale(q, q); (PIC[u.pic] || (() => icon(u.id, 0, 0, 22)))(); g.restore(); const tx = 70 * z, pw = 92 * z; const nw = w - tx - pw - 24 * z - dotW; text(u.name, tx, h * 0.33, 20 * z, INK, { al: 'left', max: nw }); text(words, tx, h * 0.7, 15.5 * z, '#7a5a48', { al: 'left', max: w - tx - pw - 22 * z }); g.font = '400 ' + 20 * z + 'px ' + FONT; dots(tx + Math.min(g.measureText(u.name).width, nw) + 13 * z, h * 0.33); pr(w - pw / 2 - 12 * z, h / 2, pw, 34 * z); } else { g.save(); g.translate(w / 2, h * 0.25); g.scale(h / 165, h / 165); (PIC[u.pic] || (() => icon(u.id, 0, 0, 22)))(); g.restore(); text(u.name, w / 2, h * 0.51, 21 * z, INK, { max: w - 18 }); text(words, w / 2, h * 0.65, 15.5 * z, '#7a5a48', { max: w - 14 }); pr(w / 2, h * 0.84, Math.min(w - 40, 126 * z), 33 * z); dots(w - 14 * z - (u.cost.length - 1) * dg, 16 * z); if (!TOUCH && !full) { rr(9 * z, 9 * z, 23 * z, 23 * z, 6); fill(INK); text(String(no % 10), 20.5 * z, 21 * z, 15 * z, '#fff'); } }
    g.restore();
  }
  // The top of the shop and of the map: a name and the money. Gives back the card.
  function headCard(title, w, h, z) {
    const { W, H } = L, row = L.tall, top = clamp(L.hud.y + 22 * L.hud.s + 8, (H - h) / 2, Math.max((H - h) / 2, H - h - 12)), c = card(w, h, top + h / 2), money = usd(game.money); g.font = '400 ' + 26 * z + 'px ' + FONT;
    const mw = g.measureText(money).width + 58 * z, tx = c.x - w / 2 + 26 * z + (row && top < L.hud.y + 20 * L.hud.s ? Math.max(0, game.inset - (W - w) / 2 - 8) : 0); text(title, tx, c.t + 46 * z, 38 * z, '#d8323c', { al: 'left', max: c.x + w / 2 - 28 * z - mw - tx }); rr(c.x + w / 2 - 20 * z - mw, c.t + 22 * z, mw, 46 * z, 23 * z); fill('rgba(26,16,40,.92)'); coin(c.x + w / 2 - mw + 5 * z, c.t + 45 * z, 12 * z); text(money, c.x + w / 2 - 34 * z, c.t + 46 * z, 26 * z, '#ffd23f', { al: 'right' }); return c;
  }
  // The two buttons under both: to the other one, and to work. The dot says that there is something you have the money for.
  const dot = (x, y, z) => { el(x, y, 8 * z, 8 * z); fill('#2fae5e'); stroke(INK, 2.5); };
  function footCard(c, w, z, id, name, tell) {
    const bh = 62 * z, y = c.b - bh / 2 - 16 * z, in_ = Math.min(w - 30 * z, 520 * z), a = in_ * 0.3, b = in_ - a - 10 * z, x = c.x - in_ / 2; button(id, x + a / 2, y, a, bh, name, { fs: 25 * z }); if (tell) dot(x + a - 6 * z, y - bh / 2 + 5 * z, z); button('open', x + in_ - b / 2, y, b, bh, 'Open day ' + game.day, { main: true, fs: 28 * z });
  }
  const cardZoom = () => (!L.tall && L.ih < 520 ? clamp((L.W - 2 * game.inset - 16) / 1010, 0.8, 1.1) : zoom());
  function shopCard() {
    const { W, H } = L, z = cardZoom(), list = game.wares(), row = L.tall, cols = row ? (W >= 560 ? 2 : 1) : 3, rows = Math.ceil(6 / cols), w = Math.min(W - 16, row ? (cols > 1 ? 760 : 440) : 860 * z), gap = 9 * z, head = 134 * z, foot = 96 * z, rh = row ? Math.min(82 * z, (H - 16 - head - foot) / rows - gap) : Math.min(172 * z, (H - 30 - head - foot) / rows - gap), h = head + rows * (rh + gap) + foot, c = headCard(game.place().name + ' shop', w, h, z);
    const tw = (w - 28 * z - 2 * gap) / 3; TABS.forEach((name, i) => { const x = c.x - w / 2 + 14 * z + i * (tw + gap), y = c.t + 80 * z, th = 44 * z, on = i === game.tab, b = { id: 'tab-' + i, x, y, w: tw, h: th }; game.btns.push(b); const over = !TOUCH && !on && game.mouse && inBox(game.mouse, b); rr(x, y, tw, th, 13 * z); fill(on ? '#d8323c' : over ? '#fff' : '#ecd9b6'); stroke(INK, 3); text(name, x + tw / 2, y + th / 2 + 1, 21 * z, on ? '#fff' : INK, { max: tw - 26 * z }); if (game.wares(i).some((u) => game.affords(u))) dot(x + tw - 8 * z, y + 5 * z, z * 0.85); });
    const cw = (w - 28 * z - (cols - 1) * gap) / cols; list.forEach((u, i) => { const r = Math.floor(i / cols), inRow = Math.min(cols, list.length - r * cols), x0 = c.x - (inRow * cw + (inRow - 1) * gap) / 2; ware(u, x0 + (i % cols) * (cw + gap), c.t + head + r * (rh + gap), cw, rh, z, row, i + 1); });
    footCard(c, w, z, 'map', 'Map', PLACES.some((p, i) => !game.own[i] && game.money >= p.cost));
  }
  // The map: all the places, what they pay, and how far you got there.
  function mapCard() {
    const { W, H } = L, z = cardZoom(), row = L.tall, n = PLACES.length, w = Math.min(W - 16, row ? 460 : 1050 * z), gap = 10 * z, head = 82 * z, foot = 96 * z, rh = row ? Math.min(116 * z, (H - 16 - head - foot) / n - gap) : Math.min(330 * z, H - 30 - head - foot - gap), h = head + (row ? n : 1) * (rh + gap) + foot, c = headCard('Where to?', w, h, z), cw = row ? w - 28 * z : (w - 28 * z - (n - 1) * gap) / n;
    PLACES.forEach((p, i) => {
      const x = c.x - w / 2 + 14 * z + (row ? 0 : i * (cw + gap)), y = c.t + head + (row ? i * (rh + gap) : 0), here = i === game.where, own = game.own[i], can = own || game.money >= p.cost, day = here ? game.day : game.days[i], won = day > DAYS, jig = game.poorId === p.id && game.t - game.poor < 0.35 ? Math.sin(game.t * 60) * 6 : 0;
      const b = { id: 'go-' + i, x, y, w: cw, h: rh }; if (!here) game.btns.push(b); const over = !TOUCH && !here && game.mouse && inBox(game.mouse, b); g.save(); g.translate(x + jig, y); rr(0, 4, cw, rh, 15); fill('rgba(42,26,46,.85)'); rr(0, 0, cw, rh, 15); fill(here ? '#d9f0d4' : over ? '#fff' : can ? '#fffaf0' : '#eee0c8'); stroke(here ? '#1a8f4a' : INK, here ? 5 : 3);
      const m = 8 * z, pw = row ? Math.min(cw * 0.36, 140 * z) : cw - 2 * m, ph = row ? rh - 2 * m : rh * 0.42; g.save(); rr(m, m, pw, ph, 9); g.clip(); put(layer('view' + i, 0, pw, ph, () => SCENE[p.id]({ W: pw, base: ph * 0.78, cy: ph, hs: ph / 330, tall: pw < ph * 1.9 })), m, m); if (!own) { g.fillStyle = 'rgba(20,12,40,.42)'; g.fillRect(m, m, pw, ph); lock(m + pw / 2, m + ph / 2, 1.05 * z); } g.restore(); rr(m, m, pw, ph, 9); stroke(INK, 3);
      const pay = p.pay === 1 ? 'Normal pay' : 'Pays ' + p.pay + ' times as much', at = won ? 'All ' + DAYS + ' days done' : own ? 'Day ' + day + ' of ' + DAYS : 'Its own shop, ' + DAYS + ' days', tag = (px, py, w1, h1) => { if (here) { text('You are here', px, py, h1 * 0.6, '#1a8f4a', { max: w1 }); return; } rr(px - w1 / 2, py - h1 / 2, w1, h1, h1 / 2); fill(own ? '#ff7a1f' : can ? '#2fae5e' : '#a99a94'); stroke(INK, 2.5); text(own ? 'Go there' : usd(p.cost), px, py + 1, h1 * 0.56, '#fff', { max: w1 - 12 }); };
      if (row) { const tx = pw + 2 * m + 6 * z, tw = cw - tx - 12 * z; text(p.name, tx, rh * 0.18, 22 * z, INK, { al: 'left', max: tw - (won ? 30 * z : 0) }); if (won) star(cw - 22 * z, rh * 0.18, 13 * z, true); text(pay, tx, rh * 0.39, 15 * z, '#7a5a48', { al: 'left', max: tw }); text(at, tx, rh * 0.55, 15 * z, '#7a5a48', { al: 'left', max: tw }); tag(tx + tw / 2, rh * 0.82, tw, Math.min(30 * z, rh * 0.26)); }
      else { text(p.name, cw / 2, rh * 0.53, 24 * z, INK, { max: cw - 14 }); if (won) star(cw - 22 * z, 22 * z, 15 * z, true); text(pay, cw / 2, rh * 0.64, 16 * z, '#7a5a48', { max: cw - 14 }); text(at, cw / 2, rh * 0.73, 16 * z, '#7a5a48', { max: cw - 14 }); tag(cw / 2, rh * 0.88, Math.min(cw - 26 * z, 150 * z), 36 * z); if (!TOUCH) { rr(m + 6 * z, m + 6 * z, 23 * z, 23 * z, 6); fill(INK); text(String(i + 1), m + 17.5 * z, m + 18 * z, 15 * z, '#fff'); } } g.restore();
    });
    footCard(c, w, z, 'shop', 'Shop', TABS.some((t, i) => game.wares(i).some((u) => game.affords(u))));
  }
  function sign(a, b, k) { const z = zoom(), w = Math.min(L.W - 40, 430 * z), h = 118 * z, y = (L.tall ? L.cy * 0.62 : L.cy * 0.56), e = k < 0.2 ? out(k / 0.2) : k > 0.86 ? 1 - (k - 0.86) / 0.14 : 1; g.save(); g.globalAlpha = clamp(e * 1.5, 0, 1); g.translate(L.W / 2, lerp(y - 60, y, e)); g.rotate(-0.02); rr(-w / 2, -h / 2 + 7, w, h, 20); fill(INK); rr(-w / 2, -h / 2, w, h, 20); fill('#d8323c'); stroke('#fff', 5); text(a, 0, b ? -20 * z : 0, 48 * z, '#fff', { out: INK, ow: 9 * z, max: w - 30 }); if (b) text(b, 0, 31 * z, 22 * z, '#ffe9b0', { max: w - 26 }); g.restore(); }

  function drawAll() {
    g = ctx; D = Math.max(0.25, ctx.getTransform().a || 1); game.btns = []; const { W, H, cy } = L, t = game.t, jolt = game.broke && t - game.broke < 0.3 && !calm() ? (1 - (t - game.broke) / 0.3) * 7 : 0;
    g.save(); if (jolt) g.translate(Math.sin(t * 90) * jolt, Math.cos(t * 77) * jolt * 0.6);
    put(layer('scene', game.where, W, cy + 4, () => SCENE[game.place().id](L)), 0, 0); air();
    for (const c of game.people) if (c.state === 'bye') guest(c); for (const c of game.people) if (c.state !== 'bye') guest(c);
    put(layer('counter', TOPS.filter((q) => game.can(q)).join(), W, H - cy + 6, counterArt), 0, cy - 6); put(layer('awning', game.up.gold ? 'gold' : game.where, W, L.aw + W / L.n / 2 + 12, awningArt), 0, 0);
    const wob = (k) => (game.shakeK === k && t - game.shakeT < 0.3 ? Math.sin(t * 65) * 5 * (1 - (t - game.shakeT) / 0.3) : 0);
    potNow(); for (const k in L.bottles) if (game.can(k) && !game.pours.some((v) => v.k === k) && !(game.drag && game.drag.k === k) && !(game.back && game.back.k === k)) { const q = L.bottles[k]; bottle(q.x + wob(k), q.y, q.s, k); } binArt(L.bin.x, L.bin.y, L.bin.s, game.drag && game.drag.k === 'dog' && game.overBin(game.drag) ? 1 : game.binT && t - game.binT < 0.4 ? Math.sin((t - game.binT) / 0.4 * Math.PI) : 0);
    if (game.phase === 'day') for (const k of TOPS) if (game.fresh[k] === game.stamp()) { const q = L.tubs[k] || L.bottles[k], z = L.tall ? 1 : L.u * 1.1; rr(q.x + 6 * z, q.y - (q.h ? q.h / 2 + 10 * z : 60 * q.s), 44 * z, 22 * z, 11 * z); fill('#2fae5e'); stroke(INK, 2.5); text('NEW', q.x + 28 * z, q.y - (q.h ? q.h / 2 - z : 60 * q.s - 12 * z), 14 * z, '#fff'); }
    if (game.phase !== 'menu') for (let i = 0; i < L.boards.length; i++) boardNow(i);
    if (game.phase === 'day' || game.phase === 'closing') {
      for (const c of game.people) bubble(c); const q = game.gull;
      if (q) { const s = 0.62 * Math.max(1, L.u * 1.35); foeArt(q, s, Math.sin(t * (q.off || q.got ? 22 : 13))); }
      const late = game.drag && game.drag.k !== 'dog'; if (!late) guide(); pours(); inHand(); if (late) guide(); hud(); effects(); if (game.phase === 'day' && game.pt < 2.3) sign('Day ' + game.day, game.news(),  game.pt / 2.3); if (game.phase === 'closing') sign(game.hearts > 0 ? 'Closing time!' : 'Closed early', '', clamp(game.pt / 2, 0, 0.8));
    }
    g.restore(); g.save(); if (game.phase === 'menu') menuCard(); else if (game.phase === 'result') resultCard(); else if (game.phase === 'shop') { shopCard(); effects(); } else if (game.phase === 'map') { mapCard(); effects(); } g.restore();
  }

  if (Arcade.on) for (const e of ['own', 'saves']) Arcade.on(e, () => game.again());
  Arcade.register('hotdog', game);
})();
