/* Race a ghost: a top player's run plays on a small board next to yours, from the same moment you start.
   The ghost is a real run of a real player, one of the runs Jurtu TV has (js/tv.js plays it back, move for move).
   It has its own board and its own fruit, so it is never in the way and gives nothing away: your own game is the same as
   without a ghost, and its score counts for the top 10, the crown and Jurtu TV like any other.
   Only Snake has it (ghost: true in js/games/snake.js).

   What you see:
   - Before the first move: whose run it is and how much they got. ◀ ▶ picks another ghost, OFF puts it away (this
     device remembers that), RACE A GHOST brings it back.
   - During the run: the ghost's score, and how far ahead or behind you are at this moment.
   - At game over: one line about how the race went.
   Which ghost: the next one up from your own best score, so there is always one that is just a bit better than you.
   Once you have beaten it, the next one comes. A ghost you picked yourself stays until you beat it.

   How it fits in: js/arcade.js tells about a run with 'start', 'frame' and 'over', and asks with 'fit' how much room
   the ghost needs. The board stands beside the game when there is room there (computers, tablets and phones held
   sideways) and under it otherwise. If there is no run to race (offline, or nobody has one yet) nothing shows.
   Anything that goes wrong in here only makes the ghost go away: the game itself never notices. */
(() => {
  const A = window.Arcade;
  if (!A || !A.on || !A.player || !A.plays || !A.fit) return;
  const VERSION = document.currentScript ? new URL(document.currentScript.src).search : '';
  const KEY = 'arcade:ghost'; // { off: 1, pick: { snake: 'OLIVER' } }
  // Sizes in pixels, for 'fit' below. SIDE: the least room beside the game. LOWEST, HIGHEST: the ghost's board under the
  // game. WORDS: the height of the words under the ghost's board when it stands beside. GAP: between the two boards.
  const SIDE = 124, WIDEST = 340, LOWEST = 84, HIGHEST = 150, WORDS = 150, GAP = 20;
  const ICON = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M5 0h4v1h2v1h1v2h1v10h-2v-1h-1v-1H9v1H8v1H6v-1H5v-1H4v1H3v1H1V4h1V2h1V1h2z"/><path class="eye" d="M4 4h2v3H4zM9 4h2v3H9z"/></svg>';

  let saved = {};
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); if (v && typeof v === 'object') saved = v; } catch (e) {}
  if (!saved.pick || typeof saved.pick !== 'object') saved.pick = {};
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) {} };

  const screen = document.getElementById('game');
  let box = null, ctx = null, ui = {}; // The ghost's board and its words, made the first time a game with a ghost is opened.
  let gid = null, game = null; // The game being played, or null when it has no ghost.
  let run = null, G = null; // Whose run it is, and the run itself once it is ready to play: { S, P, T } from js/tv.js.
  let phase = 'off'; // 'off', 'find' (looking for a ghost), 'ready' (waiting for the first move), 'race' or 'over'.
  let raced = 0, base = 0, mine = 0, won = false, frames = 0, said = ''; // raced: seconds since the player's first move. base: the ghost's own clock at its first move.
  let token = 0;
  const dead = new Set(); // Runs that could not be fetched or played. They are tried again the next time the game is opened, or when a fresh list comes.
  const idOf = (r) => [r.day, r.name, r.score].join('|');
  const me = () => (A.player.get() || {}).name || '';
  const whose = (r) => (r.name === me() ? 'your own ghost' : r.name + '\'s ghost');

  /* ---------- Which ghost ---------- */
  const list = () => (window.JurtuTV ? window.JurtuTV.ghosts(gid).filter((r) => !dead.has(idOf(r))) : []); // The best first.
  function choose() {
    const all = list(), picked = all.find((r) => r.name === saved.pick[gid]);
    if (picked) return picked;
    const others = all.filter((r) => r.name !== me()), from = others.length ? others : all;
    return from.filter((r) => r.score > (Number(A.store.get(gid)) || 0)).pop() || from[0] || null;
  }

  // js/tv.js plays the runs. The front page has it already; a game's own page gets it the first time it is needed.
  let tvAsk = null;
  const tv = () => (window.JurtuTV ? Promise.resolve() : tvAsk || (tvAsk = new Promise((resolve, reject) => {
    const s = document.createElement('script'); s.src = A.root + 'js/tv.js' + VERSION;
    s.onload = resolve; s.onerror = () => { tvAsk = null; s.remove(); reject(new Error('no tv.js')); };
    document.head.appendChild(s);
  })));

  // Finds the ghost for this run and puts it on its starting line. The game doesn't wait for it: a ghost that is ready
  // after the player has set off is moved on to where it would have been by now.
  async function find() {
    const my = ++token;
    try {
      await tv();
      const fresh = A.plays();
      if (my !== token) return;
      if (!list().length) await fresh; // Nothing known on this device yet: wait for the server's answer.
      for (;;) {
        if (my !== token) return;
        const r = choose();
        if (!r) break;
        if (!G || idOf(G.run) !== idOf(r)) {
          run = r; G = null; words();
          const g = await window.JurtuTV.ghost(r, ctx);
          if (my !== token) return;
          if (!g) { dead.add(idOf(r)); continue; }
          G = Object.assign(g, { run: r });
        }
        run = r;
        G.P.start();
        while (G.S.game.waiting && G.P.step()); // Skip the time this player looked at the board before the first move.
        base = G.P.time;
        if (phase === 'find') phase = 'ready';
        if (box.hidden) {
          show(true);
          if (raced && !box.classList.contains('beside')) break; // It would go under the game and push it up in the middle of a run: next time.
        }
        if (phase === 'race') follow();
        size(); draw(); words();
        return;
      }
    } catch (e) { /* No ghost this time. */ }
    if (my === token) none();
  }
  function none() { token++; run = null; G = null; phase = 'off'; show(false); }

  /* ---------- The race ---------- */
  A.on('start', (d) => {
    const has = !!d.game.ghost && !d.daily;
    if (!has) { gid = game = null; none(); return; }
    if (d.id !== gid) { gid = d.id; run = null; G = null; }
    game = d.game; raced = 0; mine = 0; won = false; frames = 0; said = '';
    make();
    if (saved.off) { token++; run = null; G = null; phase = 'off'; } else phase = 'find';
    // With no run known yet (a first visit, or offline) the board only shows once there is one, so nothing comes and goes.
    show(phase === 'off' || list().length > 0); words();
    if (phase === 'find') find();
  });
  A.on('frame', (d) => {
    if (d.id !== gid || phase === 'over' || (phase === 'off' && box.hidden)) return;
    if (!raced && d.game.waiting) return; // The snake has not moved yet.
    raced += d.dt; mine = d.score;
    if (phase === 'off') { box.classList.add('gone'); return; } // Only the button to bring the ghost back: not during a run.
    try {
      if (phase !== 'race') { phase = 'race'; words(); }
      if (!G) return; // Still being fetched.
      follow();
      if (frames++ % 2 === 0) draw();
      if (!won && mine > G.T.score) { won = true; A.sfx.win(); }
      const now = mine + '|' + G.S.score + '|' + G.P.ended;
      if (now !== said) { said = now; words(); } // Only when a number changed.
    } catch (e) { none(); }
  });
  function follow() { while (!G.P.ended && G.P.time < base + raced && G.P.step()); }
  A.on('over', (d) => {
    if (d.id !== gid || phase === 'off' || phase === 'over') return;
    const raceOn = phase === 'race' && G;
    phase = 'over'; token++;
    if (Number.isInteger(d.score)) mine = d.score;
    if (raceOn) {
      const theirs = G.S.score, final = G.T.score, gap = Math.abs(mine - theirs);
      won = mine > final;
      const line = document.createElement('span'); line.className = 'ghost-line';
      line.textContent = won ? 'You beat ' + whose(run) + ' (' + final + ')!'
        : G.P.ended ? cap(whose(run)) + ' got ' + final + '.'
        : mine > theirs ? 'You were ' + gap + ' ahead of ' + whose(run) + '.'
        : mine < theirs ? cap(whose(run)) + ' was ' + gap + ' ahead.' : 'You were level with ' + whose(run) + '.';
      const ovp = document.getElementById('ovp');
      if (ovp) { ovp.querySelectorAll('.ghost-line').forEach((el) => el.remove()); ovp.append(' ', line); }
      if (won) {
        if (saved.pick[gid]) { delete saved.pick[gid]; save(); } // The next one up comes by itself.
        if (window.track) window.track('ghost_beaten', { game_name: gid });
      }
      draw();
    }
    words();
    if (!box.classList.contains('beside')) box.hidden = true; // Play next and the top 10 go there now.
  });
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  document.addEventListener('arcade-plays', () => dead.clear());
  A.on('open', () => dead.clear());

  /* ---------- The board and its words ---------- */
  function make() {
    if (box) return;
    box = document.createElement('section'); box.className = 'ghost'; box.id = 'ghost'; box.hidden = true;
    box.setAttribute('aria-label', 'Race a ghost');
    box.innerHTML =
      '<div class="gview"><canvas width="2" height="2" aria-hidden="true"></canvas><b class="gend" hidden>CRASHED</b></div>' +
      '<div class="gwords">' +
      '<p class="gtag">' + ICON + '<span>GHOST</span></p>' +
      '<p class="gwho"><span></span><b></b></p>' +
      '<p class="glead"></p>' +
      '<div class="gbtns"><button type="button" class="gdown" aria-label="An easier ghost">◀</button><button type="button" class="gup" aria-label="A better ghost">▶</button><button type="button" class="goff" aria-label="Turn the ghost off">OFF</button></div>' +
      '</div>' +
      '<button type="button" class="gon">' + ICON + 'RACE A GHOST</button>';
    const q = (s) => box.querySelector(s);
    ui = { cv: q('canvas'), end: q('.gend'), name: q('.gwho span'), num: q('.gwho b'), lead: q('.glead'), down: q('.gdown'), up: q('.gup'), off: q('.goff'), on: q('.gon') };
    ctx = ui.cv.getContext('2d', { alpha: false });
    document.getElementById('stage').after(box);
    const press = (b, fn) => b.addEventListener('click', () => { b.blur(); if (phase !== 'race' && phase !== 'over') fn(); });
    const step = (by) => {
      const all = list(), i = all.findIndex((r) => run && r.name === run.name);
      if (all.length < 2) return;
      saved.pick[gid] = all[(i + by + all.length) % all.length].name; save();
      if (window.track) window.track('ghost_pick', { game_name: gid });
      phase = 'find'; find();
    };
    press(ui.up, () => step(-1)); // The list has the best run first.
    press(ui.down, () => step(1));
    press(ui.off, () => {
      saved.off = 1; save(); token++; run = null; G = null; phase = 'off'; show(true); words();
      if (window.track) window.track('ghost_off', { game_name: gid });
    });
    press(ui.on, () => { delete saved.off; save(); phase = 'find'; show(true); words(); find(); });
  }
  function show(on) {
    if (!box) return;
    box.hidden = !on; box.classList.remove('gone'); box.classList.toggle('asleep', phase === 'off');
    if (!on) screen.classList.remove('raced');
    if (gid) A.fit();
  }
  const put = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  function words() {
    if (!box || phase === 'off') return;
    const racing = phase === 'race' || phase === 'over', ended = racing && !!G && G.P.ended;
    box.classList.toggle('racing', racing);
    put(ui.name, run ? (run.crown ? '👑 ' : '') + (run.name === me() ? 'YOU' : run.name) : '');
    put(ui.num, !run ? '' : racing ? (G ? String(G.S.score) : '–') : String(run.score));
    ui.end.hidden = !ended;
    let lead = '', mood = '';
    if (!run || !G) lead = 'Finding a ghost…';
    else if (!racing) lead = 'Starts when you do';
    else if (won) { lead = 'GHOST BEATEN!'; mood = 'won'; }
    else if (ended) lead = (G.T.score - mine + 1) + ' MORE TO WIN';
    else {
      const gap = mine - G.S.score;
      lead = gap > 0 ? 'YOU: ' + gap + ' AHEAD' : gap < 0 ? 'YOU: ' + -gap + ' BEHIND' : 'LEVEL';
      mood = gap > 0 ? 'up' : gap < 0 ? 'down' : '';
    }
    put(ui.lead, lead);
    if (ui.lead.dataset.mood !== mood) ui.lead.dataset.mood = mood;
    const several = !racing && list().length > 1;
    ui.up.hidden = ui.down.hidden = !several;
  }

  // How big and where. The game gets as much room as before: the ghost only takes what is left beside it, or under it.
  // Only when both are too small (a window that is nearly square) does the game give up a little height.
  A.on('fit', (d) => {
    if (!box || box.hidden || d.game !== game) return;
    const shape = game.W / game.H, board = Math.min(d.w, d.h * shape), side = Math.floor((d.w - board) / 2) - GAP - 4;
    const beside = side >= SIDE;
    if (!beside && phase === 'over') { box.hidden = true; screen.classList.remove('raced'); return; } // Turned or resized at game over: Play next and the top 10 are under the game.
    box.classList.toggle('beside', beside); screen.classList.toggle('raced', beside);
    let w;
    if (beside) {
      w = Math.max(96, Math.min(side, WIDEST, board / shape - WORDS));
      box.style.setProperty('--gx', Math.round(board / 2 + GAP) + 'px');
      box.style.setProperty('--gmax', Math.min(side, WIDEST) + 'px');
    } else {
      w = Math.max(LOWEST, Math.min(HIGHEST, d.h - board / shape - d.gap - 8));
      d.under = (phase === 'off' ? 40 : w) + d.gap + 8;
    }
    box.classList.toggle('low', !beside && w < 104); box.classList.toggle('big', beside && w >= 200);
    box.style.setProperty('--gw', Math.floor(w) + 'px');
    size(Math.floor(w)); draw();
  });
  let wide = 0;
  function size(w = wide) {
    wide = w;
    if (!G || !w) return;
    const g = G.S.game, H = g.tvH || g.H, d = Math.max(0.25, Math.round(w / g.W * Math.min(window.devicePixelRatio || 1, 2) * 40) / 40);
    const pw = Math.round(g.W * d), ph = Math.round(H * d);
    if (ui.cv.width !== pw || ui.cv.height !== ph) { ui.cv.width = pw; ui.cv.height = ph; }
    G.S.dpr = d; ctx.setTransform(d, 0, 0, d, 0, 0);
  }
  function draw() { if (G) G.S.game.draw(); }
})();
