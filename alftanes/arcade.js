/* The Álftanes Arcade (jurtu.com/alftanes): a small arcade only for players from Álftanes, with its own games.
   A player joins once with the school's code (checked by the leaderboard server, never in this file), using the same
   name and PIN as the jurtu.com leaderboards. Every game has a school top 10, and the #1 in each game wears the crown.
   The server part is "Schools" in leaderboard/worker.js. To add a game: add it to GAMES below, give it a play function
   like snake at the bottom, and add it to SCHOOL_GAMES in leaderboard/worker.js. */
(() => {
  const SCHOOL = 'alftanes';
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const API = /(^|\.)jurtu\.com$/.test(location.hostname) ? 'https://pocketarcade.net' : '';
  const OFFLINE = 'The arcade server can\'t be reached right now. Try again soon.';

  // The games. To add one: a line here, a play function at the bottom (see snake), and a line in SCHOOL_GAMES in leaderboard/worker.js.
  const GAMES = [
    { id: 'snake', name: 'Snake', ico: '🐍', text: 'Eat the apples, grow longer, don\'t hit the edge or yourself.', c: '#b9f0a8', r: '-1.5deg', unit: 'apples' },
  ];
  const game = (id) => GAMES.find((g) => g.id === id);
  const fmt = (id, v) => v + ' ' + game(id).unit;

  /* ---------- Player and server ---------- */
  const player = {
    get() {
      try {
        const name = localStorage.getItem('arcade:name') || '', pin = localStorage.getItem('arcade:pin') || '';
        return name && /^[0-9]{4}$/.test(pin) ? { name, pin } : null;
      } catch (e) { return null; }
    },
    set(name, pin) { try { localStorage.setItem('arcade:name', name); localStorage.setItem('arcade:pin', pin); } catch (e) {} },
  };
  const cleanName = (raw) => String(raw || '').toUpperCase().replace(/[^A-Z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12);
  async function api(body) {
    const me = player.get() || {};
    try {
      const r = await fetch(API + '/api/school', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ school: SCHOOL, name: me.name, pin: me.pin }, body)) });
      const data = await r.json().catch(() => null);
      if (!data) return { error: OFFLINE };
      if (!r.ok) return { error: data.error || 'Something went wrong. Try again.', join: !!data.join };
      return { data };
    } catch (e) { return { error: OFFLINE }; }
  }
  const status = (t) => { $('status').textContent = t || ''; $('status').hidden = !t; };

  /* ---------- Join ---------- */
  function showJoin(msg) {
    $('home').hidden = true; $('join').hidden = false; status('');
    try { $('sname').value = localStorage.getItem('arcade:name') || ''; } catch (e) {}
    $('joinmsg').textContent = msg || '';
  }
  $('joinform').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = cleanName($('sname').value), pin = $('spin').value.trim(), code = $('scode').value.trim();
    if (!name) { $('joinmsg').textContent = 'Type a name first (A-Z, 0-9).'; return; }
    if (!/^[0-9]{4}$/.test(pin)) { $('joinmsg').textContent = 'The PIN is 4 digits, like 2580.'; return; }
    if (!code) { $('joinmsg').textContent = 'Type the school code.'; return; }
    $('joinmsg').textContent = 'Checking...';
    const { error } = await api({ action: 'join', name, pin, code });
    if (error) { $('joinmsg').textContent = error; return; }
    player.set(name, pin);
    $('scode').value = ''; $('spin').value = '';
    showHome();
  });
  $('leave').addEventListener('click', async () => {
    await api({ action: 'leave' });
    showJoin('You left the Álftanes Arcade. Join again any time with the code.');
  });

  /* ---------- Home: game cards, crowns and the school top 10 ---------- */
  let tab = 'snake';
  async function showHome() {
    const me = player.get();
    if (!me) return showJoin();
    status('Loading...');
    const { data, error, join } = await api({ action: 'kings' });
    if (join) return showJoin();
    if (error) return status(error);
    status('');
    $('join').hidden = true; $('home').hidden = false;
    $('who').textContent = 'Hi ' + me.name + '!';
    const king = data.kings.snake;
    $('king').textContent = '';
    $('king').append(el('span', 'crown', '👑'), el('small', null, 'King of the school'),
      el('strong', null, king ? king.name : 'Nobody yet'),
      el('span', null, king ? fmt('snake', king.score) + (king.name === me.name ? ' · That\'s you! Defend it.' : ' · Beat it to take the crown.') : 'Be the first to take the crown!'));
    const cards = $('cards'); cards.textContent = '';
    GAMES.forEach((g) => {
      const b = el('button', 'card'); b.type = 'button';
      b.style.setProperty('--c', g.c); b.style.setProperty('--r', g.r);
      const k = data.kings[g.id];
      b.append(el('span', 'ico', g.ico), el('h3', null, g.name), el('p', null, g.text),
        el('span', 'cking', k ? '👑 ' + k.name + ' · ' + fmt(g.id, k.score) : '👑 No king yet. Be the first!'));
      b.addEventListener('click', () => play(g.id));
      cards.appendChild(b);
    });
    const tabs = $('tabs'); tabs.textContent = '';
    GAMES.forEach((g) => {
      const t = el('button', null, g.ico + ' ' + g.name); t.type = 'button'; t.setAttribute('role', 'tab');
      t.setAttribute('aria-selected', String(g.id === tab));
      t.addEventListener('click', () => { tab = g.id; [...tabs.children].forEach((c) => c.setAttribute('aria-selected', String(c === t))); showBoard(g.id); });
      tabs.appendChild(t);
    });
    showBoard(tab);
  }
  let ask = 0;
  function paintBoard(box, id, data) {
    const me = player.get() || {};
    box.textContent = '';
    if (data.me) box.appendChild(el('p', 'mine', 'Your place: #' + data.me.rank + ' of ' + data.total + ' (best ' + fmt(id, data.me.score) + ')'));
    if (!data.scores.length) { box.appendChild(el('p', null, 'No scores yet. Be the first!')); return; }
    const ol = el('ol');
    data.scores.forEach((s, i) => {
      const li = el('li', s.name === me.name ? 'me' : null);
      li.append(el('span', null, String(i + 1)), el('span', null, s.name), el('span', null, fmt(id, s.score)));
      ol.appendChild(li);
    });
    box.appendChild(ol);
  }
  async function showBoard(id) {
    const n = ++ask, box = $('board');
    box.textContent = 'Loading...';
    const { data, error, join } = await api({ action: 'board', game: id });
    if (n !== ask) return;
    if (join) return showJoin();
    if (error) { box.textContent = error; return; }
    paintBoard(box, id, data);
  }

  /* ---------- Game screen ---------- */
  let stop = null; // Cleans up the running game.
  const stage = $('stage');
  function open(id) {
    $('gtitle').textContent = game(id).ico + ' ' + game(id).name; $('ghud').textContent = '';
    $('screen').hidden = false; document.body.style.overflow = 'hidden';
    if (document.activeElement) document.activeElement.blur(); // So Space doesn't press the game card again behind the game.
  }
  function close() {
    if (stop) stop(); stop = null;
    stage.textContent = ''; $('screen').hidden = true; document.body.style.overflow = '';
    showHome();
  }
  $('quit').addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('screen').hidden) close(); });
  const hud = (t) => { $('ghud').textContent = t; };
  // Every timer and listener a game makes goes through here, so leaving a game always stops it.
  function life() {
    const timers = [], frames = [], offs = [];
    return {
      later(fn, ms) { timers.push(setTimeout(fn, ms)); },
      frame(fn) { const loop = (t) => { if (fn(t) !== false) frames[0] = requestAnimationFrame(loop); }; frames[0] = requestAnimationFrame(loop); },
      on(target, type, fn, opt) { target.addEventListener(type, fn, opt); offs.push(() => target.removeEventListener(type, fn, opt)); },
      end() { timers.forEach(clearTimeout); frames.forEach(cancelAnimationFrame); offs.forEach((f) => f()); timers.length = frames.length = offs.length = 0; },
    };
  }

  // The end of a solo game: show the score, save it, and show where it puts you in the school.
  async function finish(id, score, line, again) {
    stage.textContent = '';
    const p = el('div', 'panel');
    const board = el('div', 'board'); board.style.width = 'min(360px, 86vw)';
    const msg = el('p', 'msg', 'Saving...');
    const row = el('div', 'row');
    const b1 = el('button', 'btn', 'Play again'); b1.type = 'button'; b1.addEventListener('click', again);
    const b2 = el('button', 'btn blue', 'Back'); b2.type = 'button'; b2.addEventListener('click', close);
    row.append(b1, b2);
    p.append(el('h2', null, line), el('div', 'big', fmt(id, score)), msg, row, board);
    stage.appendChild(p);
    const { data, error } = await api({ action: 'save', game: id, score });
    if (!p.isConnected) return;
    if (error) { msg.textContent = error; return; }
    msg.textContent = data.me && data.me.rank === 1 ? '👑 You are the king of Álftanes!' : '';
    paintBoard(board, id, data);
  }

  function play(id) {
    if (stop) stop();
    open(id);
    ({ snake })[id]();
  }

  /* ---------- Snake ----------
     Drawn like a doodle on squared paper: a blue ink snake and red apples. Steer with the arrow keys or WASD,
     or swipe anywhere on a phone. It gets a little faster with every apple. */
  function snake() {
    const L = life(); stop = L.end;
    stage.textContent = '';
    const cv = el('canvas'); stage.appendChild(cv);
    const ctx = cv.getContext('2d');
    const N = 20;
    let S = 0, ox = 0, oy = 0;
    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = stage.clientWidth, H = stage.clientHeight;
      cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      S = Math.floor(Math.min(W - 16, H - 70) / N); ox = Math.round((W - S * N) / 2); oy = Math.round((H - 50 - S * N) / 2);
    };
    size(); L.on(window, 'resize', size);
    let body = [{ x: 9, y: 10 }, { x: 8, y: 10 }, { x: 7, y: 10 }], dir = { x: 1, y: 0 }, queue = [];
    let score = 0, step = 0.14, acc = 0, last = 0, waiting = true, dead = false, bump = 0;
    const place = () => { let p; do { p = { x: Math.floor(Math.random() * N), y: Math.floor(Math.random() * N) }; } while (body.some((b) => b.x === p.x && b.y === p.y)); return p; };
    let apple = place();
    const turn = (dx, dy) => {
      waiting = false;
      const lastDir = queue.length ? queue[queue.length - 1] : dir;
      if ((lastDir.x === -dx && lastDir.y === -dy) || (lastDir.x === dx && lastDir.y === dy)) return;
      if (queue.length < 3) queue.push({ x: dx, y: dy });
    };
    L.on(document, 'keydown', (e) => {
      const m = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }[e.code];
      if (m) { e.preventDefault(); turn(m[0], m[1]); } else if (e.code === 'Space') { e.preventDefault(); waiting = false; }
    });
    let start = null;
    L.on(stage, 'pointerdown', (e) => { start = { x: e.clientX, y: e.clientY }; });
    L.on(stage, 'pointermove', (e) => {
      if (!start) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
      if (Math.abs(dx) > Math.abs(dy)) turn(Math.sign(dx), 0); else turn(0, Math.sign(dy));
      start = { x: e.clientX, y: e.clientY };
    });
    L.on(stage, 'pointerup', () => { if (start) waiting = false; start = null; });
    L.on(stage, 'touchmove', (e) => e.preventDefault(), { passive: false });
    const tick = () => {
      if (queue.length) dir = queue.shift();
      const h = body[0], n = { x: h.x + dir.x, y: h.y + dir.y };
      const eat = n.x === apple.x && n.y === apple.y;
      const self = body.some((b, i) => (eat || i < body.length - 1) && b.x === n.x && b.y === n.y);
      if (n.x < 0 || n.y < 0 || n.x >= N || n.y >= N || self) {
        dead = true;
        L.later(() => { L.end(); stop = null; score > 0 ? finish('snake', score, score >= 30 ? 'What a snake!' : 'Apples eaten', snake) : again(); }, 700);
        return;
      }
      body.unshift(n);
      if (eat) { score++; bump = performance.now(); step = Math.max(0.065, step - 0.003); if (body.length >= N * N) { dead = true; L.later(() => { L.end(); stop = null; finish('snake', Math.min(397, score), 'You filled the page!', snake); }, 500); return; } apple = place(); }
      else body.pop();
    };
    const again = () => { stage.textContent = ''; const p = el('div', 'panel'); const b = el('button', 'btn', 'Try again'); b.type = 'button'; b.addEventListener('click', snake); p.append(el('h2', null, 'Oops! No apples.'), b); stage.appendChild(p); };
    const cell = (x, y) => [ox + x * S + S / 2, oy + y * S + S / 2];
    L.frame((t) => {
      const dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t;
      if (!waiting && !dead) { acc += dt; while (acc >= step && !dead) { acc -= step; tick(); } }
      const W = cv.width, H = cv.height;
      ctx.clearRect(0, 0, W, H);
      // Squared paper.
      ctx.fillStyle = '#fff'; ctx.fillRect(ox, oy, S * N, S * N);
      ctx.strokeStyle = '#d7e6f7'; ctx.lineWidth = 1; ctx.beginPath();
      for (let i = 0; i <= N; i++) { ctx.moveTo(ox + i * S + .5, oy); ctx.lineTo(ox + i * S + .5, oy + S * N); ctx.moveTo(ox, oy + i * S + .5); ctx.lineTo(ox + S * N, oy + i * S + .5); }
      ctx.stroke();
      ctx.strokeStyle = '#1f2a44'; ctx.lineWidth = 3; ctx.strokeRect(ox, oy, S * N, S * N);
      // The apple: a red doodle with a green leaf.
      const [ax, ay] = cell(apple.x, apple.y), pulse = 1 + 0.08 * Math.sin(t / 180);
      ctx.fillStyle = '#e5484d'; ctx.beginPath(); ctx.arc(ax, ay + 1, S * 0.36 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1f2a44'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#2fa36b'; ctx.beginPath(); ctx.ellipse(ax + S * 0.14, ay - S * 0.34, S * 0.14, S * 0.07, -0.6, 0, Math.PI * 2); ctx.fill();
      // The snake: one thick blue ink line through the middle of each square, with a darker outline.
      const pts = body.map((b) => cell(b.x, b.y));
      const line = (w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); if (pts.length === 1) ctx.lineTo(pts[0][0] + .1, pts[0][1]); ctx.stroke(); };
      const fat = 1 + 0.18 * Math.max(0, 1 - (t - bump) / 250);
      line(S * 0.78 * fat, '#1f2a44'); line(S * 0.6 * fat, '#2f6fde');
      // Eyes, looking where the snake is going.
      const [hx, hy] = pts[0];
      [[-1, 1], [1, 1]].forEach(([sx]) => {
        const ex = hx + dir.x * S * 0.12 + -dir.y * sx * S * 0.17, ey = hy + dir.y * S * 0.12 + dir.x * sx * S * 0.17;
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, S * 0.13, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1f2a44'; ctx.beginPath(); ctx.arc(ex + dir.x * S * 0.04, ey + dir.y * S * 0.04, S * 0.06, 0, Math.PI * 2); ctx.fill();
      });
      ctx.fillStyle = '#1f2a44'; ctx.textAlign = 'center'; ctx.font = '700 20px "Marker Felt", "Comic Sans MS", cursive';
      const H2 = stage.clientHeight;
      ctx.fillText(dead ? 'Ouch!' : waiting ? 'Swipe or press an arrow key to start' : '', ox + S * N / 2, Math.min(H2 - 16, oy + S * N + 32));
      hud('🍎 ' + score);
    });
  }

  showHome();
})();
