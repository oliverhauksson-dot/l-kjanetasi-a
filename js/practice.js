/* Jurtu teaches a game, and you learn it by playing it.

   The first time a game is opened on a device, and from Jurtu's TEACH ME button on the game's own page, the game starts with a
   practice round. It is the real game, but nothing in it counts (see "Practice" in js/arcade.js). In a strip above the game Jurtu
   asks for one move at a time, a hand on the game shows it, and when the player has done it comes the next one. Between two moves
   the game stands still until the player goes on, so there is always time to read. A round that is lost starts again at the same
   move. After the last one a box says that the real game comes now. SKIP goes there right away.

   What is asked in each game stands in PLANS. The games don't know about any of this: a plan only looks at them.

   A new game: write a plan for it in PLANS, under its id. Without one the game just starts, and there is no TEACH ME button.
     steps     the moves, see below. Two to four are enough
     begin     for a game that opens on a menu: is asked again and again. Gives a key to press, true when the round is going, or
               nothing to wait a moment
     seed      the dice of the practice round. Another number gives another round
     speed     how fast it goes. 1 is normal
     saves     the localStorage keys the game writes to. The practice puts the old values back
     oops      what Jurtu says when the round is lost
   A step:
     say       what Jurtu asks for. One text, or two: for fingers, and for a mouse and keys. Short: about 45 letters at most.
               Or a function that gives one, when it depends on what happens
     caps      the keys to show with it on a computer, like '← → Space'
     hand      what the hand on the game shows on a phone: tap(), hold(), swipe(), drag() or slide(). mouse: the same on a computer
     mark      a place in the game for the arrow to point at: [x, y, how big that thing is]
     when      gives true when the player has done it
     flow      true: the game doesn't stand still before this step
     stop      gives true at the moment the game has to stand still, like right in front of the first spike
     go        what makes it move again. Without it: any tap or key, or a drag
     most      after this many seconds of play it goes on anyway, so that nobody gets stuck (25)
   Every function gets c, which knows the game and what the player did in this step:
     c.see('food.x')     looks at something in the game: a number, a text, true or false
     c.score, c.gain     the points, and how many of them are from this step
     c.taps, c.turns     how often something was pressed, and how often a direction (a swipe or an arrow key)
     c.moved, c.dragged  how far the finger or the mouse has gone, in the game's own units. dragged: only while it is down
     c.held, c.down      the longest press in seconds, and if something is pressed right now
     c.ups               how often the points went up
     c.more('perfects')  how much a number of the game has grown in this step
     c.times('a', yes)   how many times yes has become true
     c.step              which step it is, from 0 (for begin)
     c.stats, c.t        the badge news of the game (Arcade.stat), and the seconds of play
   Places are [x, y] in the game's own units. Numbers up to 1 are a share of its width or height: [.5, .5] is the middle. */
(() => {
  const A = window.Arcade, Me = window.Jurtu; // js/arcade.js and js/mascot.js.
  const $ = (s, from) => (from || document).querySelector(s);
  const game = $('#game'), stage = $('#stage');
  if (!A || !A.practice || !Me || !game || !stage) return;
  const { el, calm, touch } = Me, Art = window.JurtuArt;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const SAY = {
    name: 'PRACTICE', skip: 'SKIP', skipName: 'Skip the practice and play',
    well: ['Nice!', 'Yes, like that!', 'Great!', 'You are good at this!'], enough: 'Good enough!', oops: 'Oops! Once more.',
    done: ['You\'ve got it!', 'Now for real. This one counts.', 'Play'], cheer: 'Off you go!',
    teach: 'TEACH ME', teachName: 'Jurtu: teach me this game in a practice round', howTo: 'How to play',
  };

  /* ---------- What the hand can show ---------- */
  const LOW = [.5, .64];
  const tap = (at = LOW) => ({ move: 'tap', at }), hold = (at = LOW) => ({ move: 'hold', at });
  const drag = (at, to) => ({ move: 'drag', at, to }), slide = (at, to) => ({ move: 'slide', at, to }); // Once from a to b. Back and forth.
  const swipe = (x, y, at = LOW) => ({ move: 'swipe', at, by: [x, y] });
  const ARROWS = '← ↑ ↓ →';

  /* ---------- The plans ---------- */
  const STEER = { go: (c) => c.moved > 10 || c.taps > 0 }; // Games where the mouse moves the bat without being pressed.
  const PLANS = {
    snake: {
      speed: .85, oops: 'Turn before you reach a wall. Once more.',
      steps: [
        { say: ['Swipe to turn.', 'Turn with the arrow keys.'], caps: ARROWS, hand: swipe(0, -1, [.84, .62]), when: (c) => c.turns > 1 },
        { say: 'Now eat the fruit!', mark: (c) => fruit(c), when: (c) => c.gain > 0 },
        { say: 'Two more! Don\'t hit your own tail.', mark: (c) => fruit(c), when: (c) => c.gain > 1, most: 40 },
      ],
    },
    pong: {
      speed: .9,
      steps: [
        { ...STEER, say: ['Drag up and down to move your bat.', 'Move your bat with the mouse or the arrows.'], caps: '↑ ↓', hand: slide([.3, .3], [.3, .8]), when: (c) => c.moved > 260 },
        { ...STEER, say: 'Now hit the ball back!', mark: (c) => comes(c), when: (c) => c.times('hit', c.see('squash.you') > .5) > 0, most: 40 },
        { ...STEER, say: 'Two more! Past the other bat is a point.', mark: (c) => comes(c), when: (c) => c.times('hit', c.see('squash.you') > .5) > 1 || c.gain > 0, most: 40 },
      ],
    },
    breakout: {
      speed: .85,
      steps: [
        { ...STEER, say: ['Drag left and right to move your bat.', 'Move your bat with the mouse or the arrows.'], caps: '← →', hand: slide([.28, .9], [.72, .9]), when: (c) => c.moved > 260 },
        { ...STEER, say: 'Catch the ball! Don\'t let it fall down.', mark: (c) => lands(c), when: (c) => c.times('hit', c.see('bump.k') > .5) > 0, most: 40 },
        { ...STEER, say: 'Good. Now smash three bricks!', mark: (c) => lands(c), when: (c) => c.gain >= 30, most: 40 },
      ],
    },
    invaders: {
      speed: .9,
      steps: [
        { ...STEER, say: ['Drag to move your ship.', 'Move your ship with the mouse or the arrows.'], caps: '← →', hand: slide([.28, .88], [.72, .88]), when: (c) => c.moved > 260 },
        { ...STEER, say: ['Tap to shoot. Hit an alien!', 'Hit an alien! Space or a click shoots.'], caps: 'Space', hand: tap([.5, .88]), when: (c) => c.gain > 0, most: 40 },
        { ...STEER, say: 'Three more! Stay away from their bombs.', when: (c) => c.ups > 2, most: 40 },
      ],
    },
    flappy: {
      speed: .85,
      steps: [
        { say: ['Tap to fly up. Keep tapping!', 'Press Space to fly up. Again and again!'], caps: 'Space', hand: tap([.6, .64]), when: (c) => c.taps > 3 },
        { say: 'Now fly through the gap!', when: (c) => c.gain > 0 },
        { say: 'Two more!', when: (c) => c.gain > 1 },
      ],
    },
    muncher: {
      speed: .85,
      steps: [
        { say: ['Swipe to steer.', 'Steer with the arrow keys.'], caps: ARROWS, hand: swipe(-1, 0, [.66, .64]), when: (c) => c.turns > 1 && c.gain > 0 },
        { say: 'Eat ten dots. The ghosts want to catch you!', when: (c) => c.gain > 90 },
        { say: 'Get a big dot. It turns the ghosts blue.', mark: (c) => bigDot(c), when: (c) => c.see('fright') > 0, most: 40 },
        { say: 'Blue ghosts are food. Eat one!', flow: true, mark: (c) => blueGhost(c), when: (c) => c.times('eaten', [0, 1, 2, 3].some((i) => c.see('ghosts.' + i + '.state') === 'eyes')) > 0, most: 8 },
      ],
    },
    stack: {
      steps: [
        { say: ['Tap to drop the block.', 'Press Space to drop the block.'], caps: 'Space', hand: tap(), flow: true, stop: (c) => over2(c) < 5, when: (c) => c.gain > 0 },
        { say: 'What hangs over the edge is cut off. Three more!', flow: true, when: (c) => c.gain > 2 },
        { say: 'Now a perfect one, exactly on top!', flow: true, stop: (c) => over2(c) < 3 && c.t > 4, when: (c) => c.more('perfects') > 0 },
      ],
    },
    runner: {
      steps: [
        { say: ['Tap to jump!', 'Press Space to jump!'], caps: 'Space', hand: tap(), when: (c) => c.times('up', c.see('ground') === false) > 0 && c.see('ground') },
        { say: ['Hold it down to jump higher.', 'Hold Space down to jump higher.'], caps: 'Space', hand: hold(), when: (c) => c.times('high', c.see('h') > 64) > 0 && c.see('ground') },
        { say: 'Jump over three of these!', caps: 'Space', hand: tap(), flow: true, mark: (c) => (ice(c) ? [ice(c).x, ice(c).y, 8] : null), stop: (c) => ice(c) && ice(c).far < 46 && c.see('ground') && past(c) < 1, when: (c) => past(c) > 2, most: 40 },
      ],
    },
    memory: {
      steps: [
        { say: ['Tap this card.', 'Click this card.'], hand: () => tap(card(first())), mouse: true, when: () => up().length > 0 },
        { say: 'Its twin is here. Turn it over!', hand: () => tap(card(twin())), mouse: true, when: (c) => c.more('found') > 0 },
        { say: 'Find a pair yourself. Remember what you see!', when: (c) => c.more('found') > 0, most: 60 },
      ],
    },
    snapgrid: {
      seed: 2405, // Two pieces of four, that fill a row together.
      steps: [
        { say: 'Drag this piece onto the grid.', hand: (c) => carry(c), mouse: true, when: (c) => c.gain > 0 },
        { say: 'Fill the whole row, and it is cleared!', hand: (c) => carry(c), mouse: true, when: (c) => c.times('line', c.see('combo') > 0) > 0, most: 60 },
      ],
    },
    lights: {
      saves: ['arcade:lights-fast'], begin: (c) => (c.see('state') === 'menu' ? 'Digit2' : c.see('state') === 'ready' && c.step ? 'Space' : true), oops: 'Too early, twice! Wait for the green lights.',
      steps: [
        { say: ['Tap to start.', 'Press Space to start.'], caps: 'Space', hand: tap([.5, .72]), when: (c) => c.see('state') !== 'ready' },
        { say: 'Wait for the GREEN lights. Then tap, fast!', flow: true, when: (c) => c.more('times.length') > 0 },
        { say: 'Once more. Can you be faster?', flow: true, when: (c) => c.more('times.length') > 0 },
      ],
    },
  };

  /* Where things are in the games, for the plans above */
  const fruit = (c) => [(c.see('food.x') + .5) * 22, (c.see('food.y') + .5) * 22, 11];
  // A ball that bounces between two walls: where it is after it has gone from v0 at speed v for t seconds.
  const bounce = (v0, v, t, lo, hi) => { const w = hi - lo, x = (((v0 - lo + v * t) % (2 * w)) + 2 * w) % (2 * w); return lo + (x > w ? 2 * w - x : x); };
  const comes = (c) => { const v = c.see('vx'), x = c.see('bx'); return v < 0 && x > 37 ? [26, bounce(c.see('by'), c.see('vy'), (x - 37) / -v, 5, 355), 8] : null; }; // Pong: where the ball comes to your bat.
  const lands = (c) => { const v = c.see('vy'), y = c.see('by'); return v > 0 && y < 398 ? [bounce(c.see('bx'), c.see('vx'), (398 - y) / v, 6, 474), 404, 2] : null; }; // Breakout: where it comes down.
  const nearest = (from, list) => list.filter(Boolean).sort((a, b) => Math.hypot(a[0] - from[0], a[1] - from[1]) - Math.hypot(b[0] - from[0], b[1] - from[1]))[0] || null;
  const tile = (x, y) => [(x + .5) * 22, (y + .5) * 22, 11];
  const bigDot = (c) => nearest(tile(c.see('pl.x'), c.see('pl.y')), [[1, 2], [17, 2], [1, 15], [17, 15]].map(([x, y]) => c.see('dots.' + y + '.' + x) === 2 && tile(x, y)));
  const blueGhost = (c) => (c.see('fright') > 0 ? nearest(tile(c.see('pl.x'), c.see('pl.y')), [0, 1, 2, 3].map((i) => c.see('ghosts.' + i + '.state') === 'chase' && tile(c.see('ghosts.' + i + '.x'), c.see('ghosts.' + i + '.y')))) : null);
  const over2 = (c) => { const n = c.see('blocks.length'); return Math.abs((c.see('cur.x') ?? 999) - c.see('blocks.' + (n - 1) + '.x')); }; // Stack Tower: how far the block is from the right spot.
  // Ski Runner: the next thing on this slope. And how many are behind you.
  const ice = (c) => {
    const s = 'slopes.' + c.see('seg'), u = c.see('u'); if (c.see('turn.t') !== undefined) return null;
    for (let i = 0; i < 20; i++) { const o = c.see(s + '.obs.' + i + '.u'); if (o === undefined) return null; if (o > u - 14) return { far: o - u, x: c.see(s + '.x') + c.see(s + '.d') * o, y: c.see(s + '.y') + o * c.see(s + '.slope') - c.see(s + '.obs.' + i + '.h') - c.see('camY') }; }
    return null;
  };
  const past = (c) => { const o = ice(c); return c.times('past', !(o && o.far < 30)) - 1; };
  // Snap Grid: which piece to take, and where to, so that a row or a column gets full with as few pieces as possible.
  let carried = { of: '', way: null };
  function carry(c) {
    const N = 8, has = [], tray = [0, 1, 2].map((i) => { const m = []; for (let y = 0; c.see('tray.' + i + '.m.' + y + '.0') !== undefined; y++) { m.push([]); for (let x = 0; c.see('tray.' + i + '.m.' + y + '.' + x) !== undefined; x++) m[y].push(c.see('tray.' + i + '.m.' + y + '.' + x)); } return m; });
    for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) has.push(!!c.see('board.' + r + '.' + q));
    const of = JSON.stringify([has, tray]); if (of === carried.of) return carried.way;
    // Fills the empty cells of one line, the first one first, with at most `most` pieces. Gives the first of them.
    const fill = (line, left, most) => {
      const cell = line.find((k) => !has[k]); if (cell === undefined) return [];
      if (!most) return null;
      for (const i of left) for (let y = 0; y < tray[i].length; y++) for (let x = 0; x < tray[i][y].length; x++) {
        const r = Math.floor(cell / N) - y, q = cell % N - x; if (!tray[i][y][x] || r < 0 || q < 0) continue;
        const cells = []; let fits = true;
        tray[i].forEach((row, a) => row.forEach((v, b) => { if (!v) return; if (r + a >= N || q + b >= N || has[(r + a) * N + q + b]) fits = false; else cells.push((r + a) * N + q + b); }));
        if (!fits) continue;
        cells.forEach((k) => { has[k] = true; }); const rest = fill(line, left.filter((j) => j !== i), most - 1); cells.forEach((k) => { has[k] = false; });
        if (rest) return [{ i, r, q }];
      }
      return null;
    };
    const row = (r) => [...Array(N).keys()].map((q) => r * N + q), col = (q) => [...Array(N).keys()].map((r) => r * N + q), order = [5, 4, 6, 3, 7, 2, 1, 0];
    let way = null;
    for (let most = 1; most < 4 && !way; most++) for (const line of [...order.map(row), ...order.map(col)]) { const f = fill(line, [0, 1, 2].filter((i) => tray[i].length), most); if (f && f.length) { const { i, r, q } = f[0], m = tray[i]; way = drag([60 + 120 * i, 430], [20 + 40 * q + 20 * m[0].length, 20 + 40 * (r + m.length) + 28]); break; } }
    carried = { of, way }; return way;
  }
  // Memory: its cards are buttons on the page.
  const cards = () => [...document.querySelectorAll('#mem .mc')], up = () => cards().filter((b) => b.classList.contains('up'));
  const first = () => cards()[5], twin = () => { const a = up().find((b) => !b.classList.contains('done')) || first(); return cards().find((b) => b !== a && b.dataset.sym === a.dataset.sym); };
  const card = (b) => { const r = b.getBoundingClientRect(), s = stage.getBoundingClientRect(); return [r.left - s.left + r.width / 2, r.top - s.top + r.height * .6]; };

  /* ---------- The drawings ---------- */
  const svg = (w, h, rows, cls) => '<svg class="' + cls + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true" shape-rendering="crispEdges">' + Art.pix(0, 0, rows) + '</svg>';
  const HAND = svg(14, 17, [
    '....kk........', '...kwwk.......', '...kwwk.......', '...kwwk.......', '...kwwkkk.....', '...kwwkwwkkk..', '...kwwkwwkwwkk', '.kkkwwkwwkwwkw', 'kwwkwwwwwwwwkw',
    'kwwwwwwwwwwwww', '.kwwwwwwwwwwws', '.kwwwwwwwwwwws', '..kwwwwwwwwwsk', '..kwwwwwwwwwsk', '...kwwwwwwwsk.', '...kssssssssk.', '....kkkkkkkk..',
  ], 'coach-hand-pic');
  const ARROW = svg(11, 11, ['..kkkkkkk..', '..khhhhhk..', '..kgggggk..', '..kgggggk..', 'kkkgggggkkk', 'kgggggggggk', '.kgggggggk.', '..kgggggk..', '...kgggk...', '....kgk....', '.....k.....'], 'coach-arrow-pic');

  /* ---------- A practice round ---------- */
  let now = null, wanted = ''; // The one that is going on. The game that is opened with TEACH ME.

  function start(gid) {
    const plan = PLANS[gid]; if (now || !plan) return;
    const J = Me.jurtu(Me.wears()), strip = el('div', 'coach'), box = el('div', 'coach-say'), top = el('b', 'coach-top', SAY.name), dots = el('i', 'coach-dots');
    const words = el('span', 'coach-words'), caps = el('span', 'coach-caps'), skip = el('button', 'coach-skip', SAY.skip);
    const show = el('div', 'coach-show'), hand = el('span', 'coach-hand'), arrow = el('span', 'coach-arrow'), way = el('span', 'coach-way');
    skip.type = 'button'; skip.setAttribute('aria-label', SAY.skipName); words.setAttribute('role', 'status'); show.setAttribute('aria-hidden', 'true');
    plan.steps.forEach(() => dots.append(el('i'))); top.append(dots);
    box.append(top, words, caps, skip); box.insertAdjacentHTML('beforeend', Me.TAIL); strip.append(J.el, box);
    hand.innerHTML = '<i class="coach-ring"></i>' + HAND; arrow.innerHTML = ARROW; show.append(way, hand, arrow);
    game.insertBefore(strip, stage); stage.insertBefore(show, $('#ov'));

    let at = -1, step = null, fails = 0, praise = 0, praised = 0; // at: which step. praise: until when the words of praise are up.
    let fresh = true, ready = false, asked = 0; // fresh: a round has just begun. ready: it is past the game's menu.
    let since = 0, free = false, idle = 0, was = 0, raf = 0, over = false, base = 0;
    const marks = {}, from = {}, downs = new Map(), keys = new Map(), WAYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
    const coach = { saves: plan.saves, seed: plan.seed, speed: 0, did, lost, gone };
    const c = {
      times(name, yes) { const m = marks[name] = marks[name] || { n: 0, on: false }; if (yes && !m.on) m.n++; m.on = !!yes; return m.n; },
      more(path) { const v = G.see(path) || 0; if (!(path in from)) from[path] = v; return v - from[path]; },
    };
    const G = A.practice(coach); // What the plan may do with the game.
    c.see = G.see;
    function clear() {
      Object.assign(c, { t: 0, taps: 0, turns: 0, moved: 0, dragged: 0, held: 0, down: downs.size + keys.size > 0, gain: 0, ups: 0, score: G.score(), stats: {}, way: '', step: at });
      for (const k in marks) delete marks[k]; for (const k in from) delete from[k];
      base = c.score; since = performance.now(); free = false; idle = 0;
    }

    /* What the player does */
    const place = (e) => { const cv = $('#cv'), r = (cv.hidden ? stage : cv).getBoundingClientRect(), s = size(); return { x: (e.clientX - r.left) / r.width * s.w, y: (e.clientY - r.top) / r.height * s.h }; };
    const size = () => { const s = G.size(); return s.w && s.h ? s : { w: stage.clientWidth, h: stage.clientHeight }; }; // A game made of page elements (Memory) has no size of its own.
    const pressed = () => { c.taps++; c.down = true; idle = 0; hush(); };
    function pointer(e) {
      if (!A.playing() || (e.type === 'pointerdown' && e.target.closest && e.target.closest('.coach, .hud'))) return;
      const p = e.type === 'pointerdown' || downs.has(e.pointerId) || e.pointerType === 'mouse' ? place(e) : null, old = downs.get(e.pointerId) || (e.pointerType === 'mouse' ? mouse : null);
      if (e.type === 'pointerdown') { downs.set(e.pointerId, { ...p, at: performance.now() }); pressed(); return; }
      if (!p) return;
      if (e.type === 'pointermove') {
        const far = old ? Math.hypot(p.x - old.x, p.y - old.y) : 0;
        c.moved += far; if (downs.has(e.pointerId)) { c.dragged += far; Object.assign(downs.get(e.pointerId), p); if (far > 1) idle = 0; } else mouse = p;
        return;
      }
      if (!downs.has(e.pointerId)) return;
      c.held = Math.max(c.held, (performance.now() - old.at) / 1000); downs.delete(e.pointerId); c.down = downs.size + keys.size > 0; mouse = e.pointerType === 'mouse' ? p : null;
    }
    let mouse = null;
    const EVENTS = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'];
    EVENTS.forEach((t) => (t === 'pointerdown' ? game : document).addEventListener(t, pointer, true));
    // What js/arcade.js tells: keys, swipes, and what else happens in the game.
    function did(kind, a, b) {
      if (kind === 'stat') c.stats[a] = (c.stats[a] || 0) + 1;
      if (kind === 'ended') c.stats.ended = (c.stats.ended || 0) + 1;
      if (kind === 'swipe') { c.turns++; c.way = Math.abs(a) > Math.abs(b) ? (a > 0 ? 'right' : 'left') : b > 0 ? 'down' : 'up'; idle = 0; }
      if (kind !== 'key') return;
      if (b && !a.repeat) { keys.set(a.code, performance.now()); pressed(); if (WAYS[a.code]) { c.turns++; c.way = WAYS[a.code]; } } else if (!b && keys.has(a.code)) {
        c.held = Math.max(c.held, (performance.now() - keys.get(a.code)) / 1000); keys.delete(a.code); c.down = downs.size + keys.size > 0;
      }
      [...caps.children].forEach((k) => { if (k.dataset.code === a.code || (k.dataset.also || '').split(' ').includes(a.code)) k.classList.toggle('on', b); });
    }

    /* What Jurtu says */
    const text = (s) => { const t = typeof s.say === 'function' ? s.say(c) : s.say; return Array.isArray(t) ? t[touch ? 0 : 1] : t; };
    function tell(line, look, ms) { if (words.textContent !== line) words.textContent = line; J.act(look, ms, 'open'); }
    const CAPS = { '←': ['ArrowLeft', 'KeyA'], '→': ['ArrowRight', 'KeyD'], '↑': ['ArrowUp', 'KeyW'], '↓': ['ArrowDown', 'KeyS'], Shift: ['ShiftLeft', 'ShiftRight'] };
    function keycaps(list) {
      caps.replaceChildren(...(touch || !list ? [] : list.split(' ').map((k, i) => {
        const kbd = el('kbd', k.length > 1 ? 'wide' : '', k), codes = CAPS[k] || [k.length > 1 ? k : /\d/.test(k) ? 'Digit' + k : 'Key' + k];
        kbd.dataset.code = codes[0]; kbd.dataset.also = codes.slice(1).join(' '); kbd.style.animationDelay = i * .3 + 's'; return kbd;
      })));
      box.classList.toggle('keys', !!caps.childElementCount);
    }
    function enter(n) {
      at = n; step = plan.steps[n]; fails = 0; begin();
      [...dots.children].forEach((d, i) => { d.className = i < n ? 'done' : i === n ? 'on' : ''; });
    }
    function begin() { clear(); strip.classList.remove('well', 'oops'); keycaps(step.caps); tell(text(step), 'talk', 1100); hush(); }
    function well(enough) {
      const last = at === plan.steps.length - 1;
      praise = performance.now() + (last ? 1000 : 1100); strip.classList.add('well'); dots.children[at].className = 'done'; hush(); keycaps('');
      tell(enough ? SAY.enough : SAY.well[praised++ % SAY.well.length], 'cheer', 1000); Me.sound([659, 988]);
    }
    function next() {
      praise = 0;
      if (at < plan.steps.length - 1) { enter(at + 1); return; }
      finish();
    }
    function finish() {
      if (over) return;
      over = true; learned(); strip.classList.add('away'); show.hidden = true;
      G.done(...SAY.done); Me.cheer(SAY.cheer);
    }
    const learned = () => Me.keep((v) => { v.taught = [...new Set(Me.listed(v.taught).concat(gid))]; });
    // The round was lost. js/arcade.js starts the next one in a moment.
    function lost(score, won) {
      fresh = true; coach.speed = 0; hush();
      if (praise) return;
      if (won && at === plan.steps.length - 1) { well(); return; }
      strip.classList.add('oops'); keycaps(''); tell(plan.oops || SAY.oops, 'wow', 1300);
      if (++fails > 2) praise = performance.now() + 1500; // Three times is enough: on to the next step.
    }
    // The practice is over: finished, skipped, or the player left the game.
    function gone() {
      cancelAnimationFrame(raf); clearInterval(watch); now = null; strip.remove(); show.remove();
      EVENTS.forEach((t) => (t === 'pointerdown' ? game : document).removeEventListener(t, pointer, true));
      if (at > 0) learned();
    }
    skip.addEventListener('click', () => { learned(); over = true; G.stop(); });

    /* The hand and the arrow */
    function hush() { hand.classList.remove('in'); way.classList.remove('in'); }
    const spot = (p) => { // A place in the game, in pixels on the stage.
      const v = typeof p === 'function' ? p(c) : p; if (!v || v.some((n) => typeof n !== 'number' || !Number.isFinite(n))) return null;
      const s = size(), W = stage.clientWidth, H = stage.clientHeight, [x, y, r = 0] = v;
      return { x: (Math.abs(x) <= 1 ? x * W : x / s.w * W), y: (Math.abs(y) <= 1 ? y * H : y / s.h * H), r: r / s.w * W };
    };
    const ease = (k) => (k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2);
    function draw(t) {
      const m = !praise && ready && step.mark ? spot(step.mark) : null;
      arrow.classList.toggle('in', !!m);
      if (m) {
        const hop = calm() ? 0 : Math.round(Math.abs(Math.sin(t / 260)) * 3) * 3, up = m.y - m.r > 52; // Near the top edge it points up from below.
        arrow.style.transform = 'translate(' + Math.round(clamp(m.x, 12, stage.clientWidth - 12)) + 'px,' + Math.round(up ? m.y - m.r - 6 - hop : m.y + m.r + 6 + hop) + 'px)' + (up ? '' : ' rotate(180deg)');
      }
      const h = !praise && ready && (touch ? step.hand : step.mouse === true ? step.hand : step.mouse), g = typeof h === 'function' ? h(c) : h, a = g && spot(g.at);
      const on = !!a && !c.down && (c.taps + c.turns === 0 || idle > 2.2) && t - since > 250;
      if (!on) { hush(); return; }
      const reach = Math.min(stage.clientWidth, stage.clientHeight) * .32, b = g.by ? { x: a.x + g.by[0] * reach, y: a.y + g.by[1] * reach } : g.to ? spot(g.to) : null;
      if (!hand.classList.contains('in')) { hand.classList.add('in'); hand.dataset.t = t; }
      // One round of the move. k: how far along the way the hand is. low: it presses.
      const age = (t - hand.dataset.t) / 1000; let k = 0, low = false, dim = 1;
      if (g.move === 'tap') { const u = age % 1; low = u > .35 && u < .62; } else if (g.move === 'hold') { const u = age % 2.1; low = u > .35 && u < 1.75; } else if (g.move === 'slide') { low = true; k = .5 - Math.cos(age * 2.4) / 2; } else {
        const run = g.move === 'swipe' ? .42 : .95, u = age % (run + 1.15); low = u > .3 && u < run + .5; k = ease(clamp((u - .42) / run, 0, 1)); dim = u > run + .8 ? 0 : 1;
      }
      if (calm()) { low = true; dim = 1; k = b ? .5 : 0; }
      const x = b ? a.x + (b.x - a.x) * k : a.x, y = b ? a.y + (b.y - a.y) * k : a.y;
      hand.classList.toggle('low', low); hand.style.opacity = dim; hand.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
      way.classList.toggle('in', !!b);
      if (b) way.style.cssText = 'width:' + Math.round(Math.hypot(b.x - a.x, b.y - a.y)) + 'px;transform:translate(' + Math.round(a.x) + 'px,' + Math.round(a.y) + 'px) rotate(' + Math.atan2(b.y - a.y, b.x - a.x) + 'rad)';
    }

    /* Every frame */
    function frame(t) {
      raf = requestAnimationFrame(frame);
      if (over) return;
      const dt = clamp((t - was) / 1000, 0, .1); was = t;
      const on = A.playing(); show.hidden = !on;
      if (praise && t > praise && (on || !fresh || at === plan.steps.length - 1)) next();
      if (!on || over) return;
      if (fresh) { fresh = false; ready = !plan.begin; keys.clear(); if (!praise) begin(); }
      if (!ready) {
        coach.speed = 1;
        if (t - asked > 180) { asked = t; const key = plan.begin(c); if (key === true) { ready = true; clear(); } else if (key) G.key(key); }
        if (!ready) { hush(); arrow.classList.remove('in'); return; }
      }
      idle += dt; if (G.score() > c.score) c.ups++; c.score = G.score(); c.gain = c.score - base;
      if (typeof step.say === 'function' && !praise) { const line = text(step); if (line && line !== words.textContent) tell(line, 'talk', 900); }
      for (const code of keys.keys()) if (WAYS[code]) { c.moved += 260 * dt; c.dragged += 260 * dt; } // A key held down is as good as a drag.
      const moves = step.go ? step.go(c) : c.taps > 0 || c.dragged > 12 || c.turns > 0;
      if (moves) free = true;
      let still = !!praise || !(free || step.flow);
      if (step.stop && !praise) { const halt = step.stop(c); if (halt && !c.halted) { c.halted = true; c.was = { taps: c.taps, turns: c.turns, dragged: c.dragged }; } if (!halt) c.halted = false; still = still || (halt && c.halted && c.taps === c.was.taps && c.turns === c.was.turns); }
      coach.speed = still ? 0 : (plan.speed || 1) * (step.speed || 1);
      if (!still) c.t += dt;
      if (!praise) { if ((c.t > .12 || still) && step.when(c)) well(); else if (c.t > (step.most || 25)) well(true); }
      draw(t);
    }
    // A slow phone, or a page in the background: the frames stop, but a finished practice must still end.
    const watch = setInterval(() => { if (document.hidden) hush(); }, 1000);
    now = { gid, G, c };
    enter(0); raf = requestAnimationFrame(frame);
  }

  /* ---------- When it starts ---------- */
  const known = (gid) => !!Me.played()[gid] || Me.listed(Me.read(Me.KEY).taught).includes(gid);
  const due = (gid) => !!PLANS[gid] && !(A.trying && A.trying()) && (wanted === gid || !known(gid)); // trying: a match in Jurtu Rivals is not the place to learn.
  A.on('opening', (d) => { const yes = due(d.id); wanted = ''; if (yes) start(d.id); });
  if (A.current() && A.playing() && due(A.current().id)) start(A.current().id); // A link straight into a game: it can be open before this file has arrived.

  window.JurtuPractice = { has: (gid) => !!PLANS[gid], want: (gid) => { wanted = gid; } };
})();
