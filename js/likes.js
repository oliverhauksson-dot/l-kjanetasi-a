/* Thumbs up: every game can be liked, and the front page shows the most liked games in a row of their own.
   - The thumb sits in the top right corner of each game card, and at game over there is a "Like this game" button
     under the game. Tap it again to take the like back.
   - One like per device for each game. The like is saved on this device right away ("arcade:likes") and sent to the
     leaderboard server (leaderboard/worker.js, POST /api/likes) with a random id this device made up once
     ("arcade:device"), so the server can count each device once. If the server can't be reached, the like waits
     ("arcade:like-todo") and is sent on a later visit.
   - The number of likes is a secret until a game has 100. The server doesn't even send a smaller number: it only says
     which games are liked most, in order (it comes with the play counts that js/popular.js already asks for, so the
     front page makes no extra request).
   - The "Most liked" row only shows once ROW games have a like, so it is never half empty. */
(() => {
  const A = window.Arcade;
  if (!A) return;
  const API = /(^|\.)jurtu\.com$/.test(location.hostname) ? 'https://pocketarcade.net' : '';
  const ROW = 4; // Games in the "Most liked" row.
  const SHOW = 100; // A number under this is never shown.
  const load = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const nameOf = (gid) => { const c = A.card(gid); return c ? c.querySelector('h2').textContent : gid; };
  // 128, 1.2K, 15K
  const short = (n) => (n < 1000 ? String(n) : (n < 10000 ? (Math.floor(n / 100) / 10) : Math.floor(n / 1000)) + 'K');
  const THUMB = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.2 10.4v9.4H4.4a1.3 1.3 0 0 1-1.3-1.3v-6.8a1.3 1.3 0 0 1 1.3-1.3h2.8Zm0 0 3.5-6.6c.2-.4.6-.6 1-.6 1.3 0 2.4 1.1 2.4 2.4v3.3h4.6c1.4 0 2.4 1.3 2.1 2.6l-1.4 6.4a2.3 2.3 0 0 1-2.2 1.9h-10"/></svg>';

  let mine = obj(load('arcade:likes')); // { snake: 1 }: the games liked on this device.
  let todo = obj(load('arcade:like-todo')); // { snake: true }: likes (true) and take-backs (false) the server doesn't know yet.
  let counts = {}; // { snake: 128 }: only games with 100 likes or more.

  function device() {
    let d = '';
    try { d = localStorage.getItem('arcade:device') || ''; } catch (e) {}
    if (!/^[A-Za-z0-9-]{16,64}$/.test(d)) {
      d = window.crypto && crypto.randomUUID ? crypto.randomUUID()
        : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
      try { localStorage.setItem('arcade:device', d); } catch (e) {}
    }
    return d;
  }

  /* ---------- Sending ---------- */
  // One at a time. A like the server can't take now (offline, an old server, too many from this address today) stays
  // in the list for the next visit; one it refuses for good (a game it doesn't know) is dropped.
  let sending = false;
  async function send() {
    if (sending) return;
    sending = true;
    try {
      for (const gid of Object.keys(todo)) {
        const on = todo[gid];
        let status = 0;
        try {
          const r = await fetch(API + '/api/likes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ game: gid, dev: device(), on }) });
          status = r.status;
        } catch (e) {}
        if (status !== 200 && status !== 400) break;
        if (todo[gid] === on) { delete todo[gid]; keep('arcade:like-todo', todo); } // Unless it was tapped again meanwhile.
      }
    } finally { sending = false; }
  }
  let sendTimer = 0;
  // A moment after the last tap, so tapping the thumb on and off quickly sends only how it ended.
  const sendSoon = () => { clearTimeout(sendTimer); sendTimer = setTimeout(send, 1200); };

  /* ---------- The thumbs ---------- */
  // Every thumb on the page for one game: the one on its card, and the button under the game when that game is open.
  function paint(gid) {
    const on = !!mine[gid];
    // The server's number, with this device's own tap added (or taken off) while it is still on its way there.
    let n = counts[gid] >= SHOW ? counts[gid] + (todo[gid] === true ? 1 : todo[gid] === false ? -1 : 0) : 0;
    if (n < SHOW) n = 0;
    document.querySelectorAll('[data-like="' + gid + '"]').forEach((el) => {
      el.classList.toggle('on', on);
      el.setAttribute('aria-pressed', String(on));
      const num = el.querySelector('b'), word = el.querySelector('span');
      if (num) { num.textContent = n ? short(n) : ''; num.hidden = !n; fit(el); }
      if (word) word.textContent = on ? 'LIKED' : 'LIKE THIS GAME';
      else el.setAttribute('aria-label', (on ? 'Liked: ' : 'Like ') + nameOf(gid) + (n ? ', ' + n + ' likes' : ''));
    });
  }
  // On a card, the number sits left of the thumb, on the line of the game's name. If a long name on a narrow phone
  // reaches that far, the number is left out there (class tight) instead of covering the name.
  function fit(el) {
    const card = el.closest('.card'), num = el.querySelector('b');
    if (!card || !num) return;
    el.classList.remove('tight');
    if (num.hidden) return;
    const range = document.createRange();
    range.selectNodeContents(card.querySelector('h2'));
    const name = range.getBoundingClientRect(), box = el.getBoundingClientRect();
    if (name.width && name.right > box.left - 4 && name.bottom > box.top) el.classList.add('tight');
  }
  let fitTimer = 0;
  window.addEventListener('resize', () => { clearTimeout(fitTimer); fitTimer = setTimeout(() => document.querySelectorAll('.card .like').forEach(fit), 200); });
  function toggle(gid, el) {
    if (!A.card(gid)) return;
    const saved = load('arcade:likes'), wait = load('arcade:like-todo'); // jurtu.com in another tab may have changed them.
    if (saved) mine = obj(saved); if (wait) todo = obj(wait);
    const on = !mine[gid];
    if (on) mine[gid] = 1; else delete mine[gid];
    keep('arcade:likes', mine);
    // Back to how the server has it: nothing to send. Otherwise it waits in the list until the server has taken it.
    if (todo[gid] === !on) delete todo[gid]; else todo[gid] = on;
    keep('arcade:like-todo', todo);
    paint(gid);
    if (on && el && !matchMedia('(prefers-reduced-motion: reduce)').matches) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
    if (window.track) window.track(on ? 'like' : 'unlike', { game_name: gid });
    sendSoon();
  }

  // The thumb on each card of the front page. A card is one big button, and a button inside a button isn't allowed in
  // a page's HTML, so the thumb is added here. The tap is caught on its way down to the card (and stopped there),
  // so liking a game doesn't open it. Some browsers say the tap was on the card itself, so its place is checked too.
  const menu = document.getElementById('menu');
  if (menu) {
    menu.querySelectorAll('.card[data-game]').forEach((card) => {
      const t = document.createElement('span');
      t.className = 'like'; t.dataset.like = card.dataset.game; t.tabIndex = 0;
      t.setAttribute('role', 'button');
      t.innerHTML = THUMB + '<b hidden></b>';
      card.appendChild(t);
      paint(card.dataset.game);
    });
    const thumbAt = (e) => {
      const card = e.target.closest ? e.target.closest('.card[data-game]') : null;
      const t = card && card.querySelector('.like');
      if (!t) return null;
      if (t.contains(e.target)) return t;
      if (!e.clientX && !e.clientY) return null; // A click made by the keyboard or by a script has no place.
      const r = t.getBoundingClientRect();
      return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom ? t : null;
    };
    menu.addEventListener('click', (e) => {
      const t = thumbAt(e);
      if (!t) return;
      e.preventDefault(); e.stopPropagation();
      toggle(t.dataset.like, t);
    }, true);
    menu.addEventListener('keydown', (e) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || !e.target.classList || !e.target.classList.contains('like')) return;
      e.preventDefault(); e.stopPropagation();
      toggle(e.target.dataset.like, e.target);
    }, true);
  }

  // "Like this game" under the game at game over, above Play next. Also on a game's own page.
  const next = document.getElementById('next');
  if (next) {
    const b = document.createElement('button');
    b.className = 'likebtn'; b.type = 'button'; b.hidden = true;
    b.innerHTML = THUMB + '<span></span><b hidden></b>';
    next.appendChild(b);
    b.addEventListener('click', () => { toggle(b.dataset.like, b); b.blur(); });
    // The Daily Challenge (Word Ladder) is not one of the games, so it has no thumb.
    const show = (d) => { b.hidden = !!d.daily || !A.card(d.id); b.dataset.like = d.id; paint(d.id); };
    A.on('open', show);
    A.on('over', show);
  }

  /* ---------- Most liked ---------- */
  const row = document.getElementById('liked');
  function paintRow(list) {
    if (!row) return;
    const ids = (Array.isArray(list) ? list : []).filter((gid) => typeof gid === 'string' && A.card(gid)).slice(0, ROW);
    row.hidden = ids.length < ROW;
    if (row.hidden) return;
    const box = row.querySelector('div');
    if (box.dataset.ids === ids.join(',') + '|' + ids.map((g) => counts[g] || 0).join(',')) return; // Nothing changed.
    box.dataset.ids = ids.join(',') + '|' + ids.map((g) => counts[g] || 0).join(',');
    box.textContent = '';
    ids.forEach((gid) => {
      const card = A.card(gid), b = document.createElement('button');
      b.className = 'mini'; b.type = 'button';
      const text = document.createElement('span'), name = document.createElement('i');
      name.textContent = nameOf(gid);
      text.appendChild(name);
      if (counts[gid] >= SHOW) { const n = document.createElement('em'); n.innerHTML = THUMB; n.append(short(counts[gid])); text.appendChild(n); }
      b.append(card.querySelector('svg').cloneNode(true), text);
      b.addEventListener('click', () => {
        if (window.track) window.track('most_liked_open', { game_name: gid });
        card.click(); // The card opens the game (straight from this tap, so full screen is allowed).
      });
      box.appendChild(b);
    });
  }
  // What the server said last (js/popular.js saves it with the play counts and says when a new answer is in).
  function fromServer(d) {
    if (!d) return;
    const was = counts;
    counts = {};
    for (const [gid, n] of Object.entries(obj(d.likes))) if (Number(n) >= SHOW) counts[gid] = Math.floor(Number(n));
    new Set(Object.keys(was).concat(Object.keys(counts))).forEach(paint);
    paintRow(d.liked);
  }
  fromServer(load('arcade:plays'));
  document.addEventListener('arcade-plays', (e) => fromServer(e.detail));

  // Likes that are still waiting from an earlier visit.
  if (Object.keys(todo).length) setTimeout(send, 3000);
})();
