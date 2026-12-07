/* The Álftanes Arcade (jurtu.com/alftanes): a small arcade only for players from Álftanes, with its own games.
   A player joins once with the school's code (checked by the leaderboard server, never in this file), using the same
   name and PIN as the jurtu.com leaderboards. Every game has a school top 10, and the #1 in each game wears the crown.
   The server part is "Schools" in leaderboard/worker.js. To add a game: add it to GAMES below, give it a play function
   like the three at the bottom, and add it to SCHOOL_GAMES in leaderboard/worker.js. */
(() => {
  const SCHOOL = 'alftanes';
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const API = /(^|\.)jurtu\.com$/.test(location.hostname) ? 'https://pocketarcade.net' : '';
  const OFFLINE = 'The arcade server can\'t be reached right now. Try again soon.';

  // [id, name, icon, what it is, card colour, tilt, unit, lower is better]
  const GAMES = [
    { id: 'reaction', name: 'Reaction Duel', ico: '⚡', text: 'Tap the moment it turns green. Play alone for the top 10, or 2 players on one phone.', c: '#ffd23f', r: '-2deg', unit: 'ms', lower: true },
    { id: 'typing', name: 'Typing Race', ico: '⌨️', text: 'Type as many words as you can in 30 seconds.', c: '#9fd8ff', r: '1.5deg', unit: 'WPM' },
    { id: 'darts', name: 'Darts', ico: '🎯', text: '9 darts. Tap to throw when the wobbly aim is on the treble 20.', c: '#ffb0a8', r: '-1deg', unit: 'pts' },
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
  let tab = 'reaction';
  async function showHome() {
    const me = player.get();
    if (!me) return showJoin();
    status('Loading...');
    const { data, error, join } = await api({ action: 'kings' });
    if (join) return showJoin();
    if (error) return status(error);
    status('');
    $('join').hidden = true; $('home').hidden = false;
    $('who').textContent = 'Hi ' + me.name + '! Pick a game.';
    const cards = $('cards'); cards.textContent = '';
    GAMES.forEach((g) => {
      const b = el('button', 'card'); b.type = 'button';
      b.style.setProperty('--c', g.c); b.style.setProperty('--r', g.r);
      const k = data.kings[g.id];
      b.append(el('span', 'ico', g.ico), el('h3', null, g.name), el('p', null, g.text),
        el('span', 'king', k ? '👑 ' + k.name + ' · ' + fmt(g.id, k.score) : '👑 No king yet. Be the first!'));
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
    ({ reaction: reactionMenu, typing, darts })[id]();
  }

  /* ---------- Reaction Duel ---------- */
  function reactionMenu() {
    stage.textContent = ''; hud('');
    const p = el('div', 'panel');
    const solo = el('button', 'btn', 'Solo: 5 tries'); solo.type = 'button';
    const duel = el('button', 'btn blue', '2 players, one phone'); duel.type = 'button';
    solo.addEventListener('click', reactionSolo); duel.addEventListener('click', reactionDuel);
    const row = el('div', 'row'); row.append(solo, duel);
    p.append(el('h2', null, 'Reaction Duel'), el('p', null, 'Wait for green, then tap as fast as you can. Tap too early and it doesn\'t count.'), row);
    stage.appendChild(p);
  }
  function reactionSolo() {
    const L = life(); stop = L.end;
    stage.textContent = '';
    const zone = el('div', 'tapzone idle'); stage.appendChild(zone);
    const times = []; let state = 'idle', went = 0, timer = 0;
    const show = (cls, text) => { zone.className = 'tapzone ' + cls; zone.textContent = text; };
    const next = () => {
      hud('Try ' + (times.length + 1) + ' of 5');
      state = 'wait'; show('wait', 'Wait for green...');
      timer = setTimeout(() => { state = 'go'; went = performance.now(); show('go', 'TAP!'); }, 1000 + Math.random() * 2500);
    };
    L.on(zone, 'pointerdown', (e) => {
      e.preventDefault();
      if (state === 'idle') return next();
      if (state === 'wait') { clearTimeout(timer); state = 'idle'; show('idle', 'Too soon! Tap to try again.'); return; }
      if (state !== 'go') return;
      const ms = Math.round(performance.now() - went); times.push(ms);
      if (times.length < 5) { state = 'idle'; show('idle', ms + ' ms · tap for the next one'); return; }
      const avg = Math.round(times.reduce((x, y) => x + y, 0) / 5);
      state = 'done'; L.end(); stop = null;
      finish('reaction', Math.max(80, Math.min(1500, avg)), avg < 250 ? 'Lightning fast!' : 'Your average', reactionSolo);
    });
    const old = L.end; stop = () => { clearTimeout(timer); old(); };
    show('idle', 'Tap to start');
  }
  function reactionDuel() {
    const L = life();
    stage.textContent = '';
    const wrap = el('div', 'duel');
    const halves = [el('button', 'half p1'), el('button', 'half p2')];
    halves.forEach((h) => { h.type = 'button'; wrap.appendChild(h); });
    stage.appendChild(wrap);
    const score = [0, 0], TO = 5; let state = 'ready', timer = 0;
    stop = () => { clearTimeout(timer); L.end(); };
    const paint = (txt, col) => halves.forEach((h, i) => {
      h.style.background = col; h.textContent = '';
      h.append(document.createTextNode(typeof txt === 'function' ? txt(i) : txt), el('small', null, 'Player ' + (i + 1) + ': ' + score[i] + ' · first to ' + TO));
    });
    const start = () => {
      state = 'wait';
      hud(score[0] + ' – ' + score[1]);
      paint('Wait for green...', 'var(--red)');
      timer = setTimeout(() => { state = 'go'; paint('TAP!', 'var(--green)'); }, 1200 + Math.random() * 3000);
    };
    const point = (i, why) => {
      score[i]++; state = 'shown';
      hud(score[0] + ' – ' + score[1]);
      if (score[i] >= TO) { state = 'over'; paint((j) => (j === i ? '🏆 You win!' : 'You lose! Tap to play again'), 'var(--blue)'); return; }
      paint((j) => (j === i ? 'Point!' : why), 'var(--blue)');
      timer = setTimeout(start, 1500);
    };
    halves.forEach((h, i) => L.on(h, 'pointerdown', (e) => {
      e.preventDefault();
      if (state === 'ready') return start();
      if (state === 'over') { score[0] = score[1] = 0; return start(); }
      if (state === 'wait') { clearTimeout(timer); return point(1 - i, 'Too soon!'); } // Tapping before green gives the point away.
      if (state === 'go') point(i, 'Too slow!');
    }));
    paint('Tap to start', 'var(--blue)');
  }

  /* ---------- Typing Race ---------- */
  const WORDS = ('apple house green river cloud jump happy music water friend school pencil table window light ' +
    'summer winter tiger horse rocket planet ocean island garden yellow purple orange banana coffee pizza ' +
    'soccer guitar camera dragon castle forest mountain bridge rabbit monkey turtle penguin dolphin pirate ' +
    'robot magic secret puzzle hammer ladder candle mirror pillow blanket jacket rainbow thunder sunset ' +
    'teacher lesson chalk paper eraser ruler class break lunch bus snow wave fish boat star moon sun fire ' +
    'game score level fast slow quick brave smart funny lucky crazy quiet loud bright dark cold warm').split(' ');
  function typing() {
    const L = life(); stop = L.end;
    stage.textContent = '';
    const box = el('div', 'typing');
    const words = el('div', 'words');
    const input = el('input'); input.autocomplete = 'off'; input.setAttribute('autocapitalize', 'off'); input.setAttribute('autocorrect', 'off'); input.spellcheck = false;
    input.placeholder = 'Start typing to begin';
    box.append(el('p', null, 'Type the yellow word and press space. You have 30 seconds.'), words, input);
    stage.appendChild(box);
    const list = Array.from({ length: 200 }, () => WORDS[Math.floor(Math.random() * WORDS.length)]);
    let at = 0, chars = 0, started = 0, done = false;
    const show = () => {
      words.textContent = '';
      const from = Math.max(0, at - 2);
      list.slice(from, from + 12).forEach((w, k) => {
        const s = el('span', null, w);
        const i = from + k;
        if (i === at) s.className = 'now'; else if (i < at) s.className = list[i].ok ? 'ok' : 'bad';
        words.append(s, ' ');
      });
    };
    list.forEach((w, i) => { list[i] = new String(w); });
    show(); hud('30 s');
    input.focus();
    const end = () => {
      done = true; L.end(); stop = null;
      const wpm = Math.round(chars / 5 / 0.5);
      if (wpm < 1) { stage.textContent = ''; const p = el('div', 'panel'); const b = el('button', 'btn', 'Try again'); b.type = 'button'; b.addEventListener('click', typing); p.append(el('h2', null, 'No words typed'), b); stage.appendChild(p); return; }
      finish('typing', Math.min(250, wpm), wpm >= 60 ? 'Super speedy!' : 'Words per minute', typing);
    };
    L.on(input, 'input', () => {
      if (done) return;
      if (!started) {
        started = performance.now();
        L.frame(() => { const left = 30 - (performance.now() - started) / 1000; hud(Math.max(0, Math.ceil(left)) + ' s'); if (left <= 0) { end(); return false; } });
      }
      const v = input.value;
      if (/\s/.test(v)) {
        const typed = v.trim();
        if (typed) {
          const target = String(list[at]);
          list[at].ok = typed.toLowerCase() === target;
          if (list[at].ok) chars += target.length + 1;
          at++;
        }
        input.value = '';
        show();
      }
    });
  }

  /* ---------- Darts ---------- */
  // The numbers around a dartboard, clockwise from the top.
  const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  // What a dart scores at (x, y), in board units where the outside of the double ring is 1.
  function dartScore(x, y) {
    const r = Math.hypot(x, y);
    if (r > 1) return { pts: 0, label: 'Miss' };
    if (r < 0.037) return { pts: 50, label: 'Bullseye!' };
    if (r < 0.094) return { pts: 25, label: 'Bull 25' };
    const deg = (Math.atan2(x, -y) * 180 / Math.PI + 360 + 9) % 360;
    const n = ORDER[Math.floor(deg / 18)];
    if (r > 0.582 && r < 0.629) return { pts: n * 3, label: 'Treble ' + n };
    if (r > 0.953) return { pts: n * 2, label: 'Double ' + n };
    return { pts: n, label: String(n) };
  }
  function darts() {
    const L = life(); stop = L.end;
    stage.textContent = '';
    const cv = el('canvas'); stage.appendChild(cv);
    const ctx = cv.getContext('2d');
    let W = 0, H = 0, R = 0, cx = 0, cy = 0;
    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = stage.clientWidth; H = stage.clientHeight;
      cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      R = Math.min(W, H - 90) * 0.42; cx = W / 2; cy = (H - 60) / 2 + 10;
    };
    size(); L.on(window, 'resize', size);
    const thrown = []; let total = 0, last = '', t0 = performance.now(), flash = 0;
    const DARTS = 9;
    // The aim wobbles around the board in a loopy path, a little faster with every throw.
    const aim = (t) => {
      const s = (t - t0) / 1000, k = 1 + thrown.length * 0.06;
      return { x: 0.62 * Math.sin(s * 1.7 * k) * Math.cos(s * 0.45), y: -0.35 + 0.55 * Math.sin(s * 2.3 * k + 1) };
    };
    const ring = (r, col) => { ctx.beginPath(); ctx.arc(cx, cy, r * R, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); };
    const board = () => {
      ring(1.12, '#1f2a44');
      // Segments, from the outside in: double, outer single, treble, inner single.
      const bands = [[0.953, 1, ['#e5484d', '#2fa36b']], [0.629, 0.953, ['#1f2a44', '#f3e7c9']], [0.582, 0.629, ['#e5484d', '#2fa36b']], [0.094, 0.582, ['#1f2a44', '#f3e7c9']]];
      bands.forEach(([r0, r1, cols]) => {
        for (let i = 0; i < 20; i++) {
          const a0 = (i * 18 - 9 - 90) * Math.PI / 180, a1 = a0 + Math.PI / 10;
          ctx.beginPath(); ctx.arc(cx, cy, r1 * R, a0, a1); ctx.arc(cx, cy, r0 * R, a1, a0, true); ctx.closePath();
          ctx.fillStyle = cols[i % 2]; ctx.fill();
        }
      });
      ring(0.094, '#2fa36b'); ring(0.037, '#e5484d');
      ctx.fillStyle = '#fff'; ctx.font = '700 ' + Math.round(R * 0.085) + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ORDER.forEach((n, i) => { const a = (i * 18 - 90) * Math.PI / 180; ctx.fillText(n, cx + Math.cos(a) * R * 1.06, cy + Math.sin(a) * R * 1.06); });
    };
    L.frame((t) => {
      ctx.clearRect(0, 0, W, H);
      board();
      thrown.forEach((d) => {
        const x = cx + d.x * R, y = cy + d.y * R;
        ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#1f2a44'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      });
      if (thrown.length < DARTS) {
        const a = aim(t), x = cx + a.x * R, y = cy + a.y * R;
        ctx.strokeStyle = '#2f6fde'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x, y, 14, 0, Math.PI * 2); ctx.moveTo(x - 22, y); ctx.lineTo(x + 22, y); ctx.moveTo(x, y - 22); ctx.lineTo(x, y + 22); ctx.stroke();
      }
      ctx.fillStyle = '#1f2a44'; ctx.textAlign = 'center'; ctx.font = '700 22px "Marker Felt", "Comic Sans MS", cursive';
      ctx.fillText(thrown.length < DARTS ? 'Tap to throw' : '', W / 2, H - 52);
      if (last && t - flash < 1200) { ctx.fillStyle = '#e5484d'; ctx.font = '700 30px "Marker Felt", "Comic Sans MS", cursive'; ctx.fillText(last, W / 2, H - 20); }
      hud('Dart ' + Math.min(DARTS, thrown.length + 1) + '/' + DARTS + ' · ' + total + ' pts');
    });
    L.on(cv, 'pointerdown', (e) => {
      e.preventDefault();
      if (thrown.length >= DARTS) return;
      const now = performance.now(), a = aim(now);
      const s = dartScore(a.x, a.y);
      thrown.push(a); total += s.pts; last = s.label + (s.pts ? ' +' + s.pts : ''); flash = now;
      if (thrown.length === DARTS) L.later(() => { L.end(); stop = null; total > 0 ? finish('darts', total, total >= 180 ? 'Great throwing!' : 'Your score', darts) : finishZero(); }, 1100);
    });
    const finishZero = () => { stage.textContent = ''; const p = el('div', 'panel'); const b = el('button', 'btn', 'Try again'); b.type = 'button'; b.addEventListener('click', darts); p.append(el('h2', null, 'All misses!'), b); stage.appendChild(p); };
  }

  showHome();
})();
