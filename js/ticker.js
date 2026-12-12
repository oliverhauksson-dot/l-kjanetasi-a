/* The live record strip: a band of moving text along the bottom of the front page, like the ribbon board in a stadium.
   "OLIVER just set a new Snake record: 60".
   - What it shows is real: the newest scores that stand in a top 10, and who holds each record. It comes from the
     leaderboard server (leaderboard/worker.js, GET /api/news), which reads it straight from the boards.
   - When the Snake crown changes hands (js/crown.js) the line says so: "TEDDA just took the Snake crown from OLIVER".
   - Only names that are on a top 10 anyway. Games without a leaderboard (Territory.io, the Daily Word Ladder) never
     show: a line is only made for a board that has a tab on the Leaderboard page.
   - Tap a line to open that game's leaderboard. LIVE opens the Leaderboard page, the ✕ hides the strip for this visit.
   - It asks for news again every minute and a half while the front page is in view (every 10 minutes once nobody has
     touched the page for a while, never in a background tab), and right after you save a score yourself. A record
     that comes in while you watch goes to the front and the strip flashes.
   - It lies on top of the page (fixed to the bottom of the window), so nothing on the page moves. It is inside #home,
     so it is gone while a game, the Leaderboard page or My badges is open. The <aside id="ticker"> is in index.html,
     the look is the last block of css/arcade.css.
   - With "reduce motion" the text stands still and can be pushed sideways by hand. Without news (offline, or a copy
     of the site on your own computer) the strip simply stays away. */
(() => {
  const A = window.Arcade;
  const bar = document.getElementById('ticker'), home = document.getElementById('home');
  if (!A || !A.cards || !bar || !home) return;
  const track = bar.querySelector('.tk-track'), view = bar.querySelector('.tk-view'), read = document.getElementById('tkread');
  const badge = bar.querySelector('.tk-live');
  const API = /(^|\.)jurtu\.com$/.test(location.hostname) ? 'https://pocketarcade.net' : '';
  const OFF = 'arcade:ticker-off'; // Closed with the ✕ (kept for this visit only).
  const SAVED = 'arcade:ticker'; // The record holders read from an older server (see "An older server" below).
  const POLL = 90 * 1000; // Ask for news again this often while the front page is in view...
  const IDLE = 5 * 60 * 1000, IDLE_POLL = 10 * 60 * 1000; // ...but only every 10 minutes once nobody has touched the page for 5 (a tab left open in a classroom).
  const HOT = 60 * 60 * 1000; // Set less than an hour ago: "just set", with a NEW tag.
  const RECENT = 7 * 864e5; // Set less than a week ago: the line says how long ago.
  const MOST = 24; // Lines in the strip at most.
  const UNIT = { memory: ' moves', minigolf: ' shots' }; // Boards where a bare number doesn't say what it counts.
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const saver = !!(navigator.connection && navigator.connection.saveData);

  // Every board the Leaderboard page has a tab for: a game's own, or one per track for Apex GP.
  const boards = new Map();
  A.cards().forEach((c) => {
    if (c.hasAttribute('data-noboard')) return;
    const title = c.querySelector('h2').textContent;
    if (c.dataset.boards) c.dataset.boards.split(',').forEach((b) => { const [bid, name] = b.split(':'); boards.set(bid, title + ' ' + name); });
    else boards.set(c.dataset.game, title);
  });

  let items = []; // { game, name, score, rank, at }, newest first. at is 0 when the server didn't say when.
  let live = false; // The news comes with times (GET /api/news), so the strip can say "just" and "5 min ago".
  let skew = 0; // The server's clock minus this device's, so a phone with a wrong clock still counts right.
  let shown = ''; // What the strip shows now, to tell when it has to be made again.
  let seen = 0; // When the newest score seen so far was set.
  let closed = false; try { closed = sessionStorage.getItem(OFF) === '1'; } catch (e) {}
  let waiting = false; // The news changed while the front page was not in view.
  let dirty = false; // The player saved a score: ask again as soon as the front page is back.
  let lastAsk = 0, asking = false;

  const age = (it) => (it.at ? Math.max(0, Date.now() + skew - it.at) : Infinity);
  function ago(ms) {
    const m = Math.floor(ms / 60000);
    if (m < 2) return 'just now';
    if (m < 60) return m + ' min ago';
    const h = Math.floor(m / 60);
    if (h < 24) return h + ' h ago';
    const d = Math.floor(h / 24);
    return d === 1 ? 'yesterday' : d + ' days ago';
  }
  // 1250000 -> 1,250,000. Lap times (1:21.44) and reaction times (215 ms) come ready from Arcade.fmt.
  function scoreText(gid, v) {
    const t = A.fmt(gid, v);
    return (/^\d+$/.test(t) ? Number(t).toLocaleString('en-US') : t) + (UNIT[gid] || '');
  }
  const stage = (it) => { const a = age(it); return a < HOT ? 0 : a < RECENT ? 1 : 2; };

  /* ---------- One line ---------- */
  // 👑 OLIVER just set a new Snake record: 60 · 5 min ago     (number 1, set in the last hour)
  // 👑 OLIVER set a new Snake record: 60 · 3 h ago            (number 1, set in the last week)
  // 👑 OLIVER holds the Snake record: 60                      (number 1, older)
  // RAGGA is now #2 in Snake with 51 · yesterday               (a top 10 place, set in the last week)
  // RAGGA is #2 in Snake with 51                               (a top 10 place, older)
  // 👑 TEDDA just took the Snake crown from OLIVER with 61 · 5 min ago   (number 1 of a game with a crown, when the
  //    record was taken from another champion in the last week: it stands in place of the "set a new record" line)
  // Every word of it is true whenever it is read: the place is the place the score has now.
  function line(it) {
    const st = stage(it), first = it.rank === 1, me = (A.player.get() || {}).name === it.name;
    const from = st < 2 ? it.from : ''; // The crown changed hands with this score. After a week it is simply the record.
    const el = document.createElement('button');
    el.type = 'button'; el.tabIndex = -1; el.dataset.board = it.game;
    el.className = 'tk-item' + (first ? ' first' : '') + (st === 0 ? ' hot' : '') + (me ? ' me' : '') + (from ? ' took' : '');
    const put = (to, tag, text, cls) => { const n = document.createElement(tag); n.textContent = text; if (cls) n.className = cls; to.appendChild(n); return n; };
    if (st === 0) put(el, 'i', 'NEW', 'tk-new');
    if (first) put(el, 'i', '👑', 'tk-crown');
    const text = put(el, 'span', '');
    put(text, 'b', it.name);
    text.append(from ? (st === 0 ? ' just took the ' : ' took the ') : first ? (st === 0 ? ' just set a new ' : st === 1 ? ' set a new ' : ' holds the ') : (st < 2 ? ' is now #' : ' is #') + it.rank + ' in ');
    put(text, 'em', boards.get(it.game));
    if (from) { text.append(' crown from '); put(text, 'b', from, 'tk-from' + ((A.player.get() || {}).name === from ? ' you' : '')); }
    text.append(from ? ' with ' : first ? ' record: ' : ' with ');
    put(text, 'strong', scoreText(it.game, it.score));
    if (st < 2) put(el, 'small', ago(age(it))).dataset.at = it.at;
    return el;
  }
  const signature = () => items.map((it) => [it.game, it.name, it.score, it.rank, stage(it), it.from || ''].join(':')).join('|');

  /* ---------- The moving strip ---------- */
  // The lines are laid out once, then copied until one run of them is at least as wide as the window, and that run is
  // put in twice. The strip slides left by exactly one run and starts over, so it never shows a gap or a jump.
  const speed = () => Math.min(110, 46 + view.clientWidth * 0.035); // Pixels a second: calmer on a phone.
  function build() {
    waiting = false;
    const lines = items.map(line);
    track.style.animation = 'none';
    track.textContent = '';
    track.append(...lines);
    // For screen readers the moving text is hidden; they get the first lines as plain sentences instead.
    read.textContent = lines.slice(0, 8).map((l) => { const t = l.querySelector('small'); return l.querySelector('span').textContent + (t ? ', ' + t.textContent : ''); }).join('. ') + '.';
    if (calm) return; // Standing still: the lines can be pushed sideways by hand (css/arcade.css).
    const run = track.getBoundingClientRect().width;
    if (!run) { waiting = true; return; }
    const times = Math.max(1, Math.ceil(view.clientWidth / run));
    for (let i = 1; i < times * 2; i++) lines.forEach((l) => { const c = l.cloneNode(true); c.setAttribute('aria-hidden', 'true'); track.appendChild(c); });
    track.style.setProperty('--tk-run', (run * times) + 'px');
    track.style.animation = '';
    track.style.animationDuration = (run * times / speed()) + 's';
  }
  // The "5 min ago" of every line, without touching the rest. A line that grew out of "just set" makes the strip anew.
  function retime() {
    if (bar.hidden) return;
    if (signature() !== shown) { paint(false); return; }
    track.querySelectorAll('small[data-at]').forEach((el) => { const t = ago(age({ at: Number(el.dataset.at) })); if (el.textContent !== t) el.textContent = t; });
  }

  function paint(fresh) {
    if (!items.length || closed) { bar.hidden = true; document.documentElement.classList.remove('ticking'); return; }
    const sig = signature();
    if (sig === shown && !bar.hidden && !fresh) { retime(); return; }
    if (home.hidden) { waiting = true; return; } // Made when the front page is back: nothing can be measured now.
    shown = sig;
    bar.classList.toggle('still', !live);
    badge.querySelector('span').textContent = live ? 'LIVE' : 'RECORDS';
    if (bar.hidden) {
      bar.hidden = false;
      document.documentElement.classList.add('ticking'); // Room under the footer, so the strip never covers the last links.
      requestAnimationFrame(() => requestAnimationFrame(() => bar.classList.add('in'))); // It slides up into view.
    }
    build();
    if (fresh) { bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash'); setTimeout(() => bar.classList.remove('flash'), 4200); }
  }

  // New lines from the server. Anything that isn't a board of this site, or doesn't look right, is dropped.
  // crowns (only a server that knows the crown sends them): whom a game's champion took the crown from. One is only
  // used on the number 1 line it belongs to, the same name with the same score, so the strip never says a record twice.
  function take(list, isLive, crowns) {
    const clean = list.filter((it) => it && boards.has(it.game) && typeof it.name === 'string' && it.name && Number.isFinite(it.score) && it.rank >= 1 && it.rank <= 10)
      .map((it) => ({ game: it.game, name: it.name.slice(0, 12), score: it.score, rank: Math.floor(it.rank), at: Number(it.at) > 0 ? Number(it.at) : 0 }));
    (Array.isArray(crowns) ? crowns : []).forEach((c) => {
      if (!c || typeof c.name !== 'string' || typeof c.from !== 'string' || !c.from) return;
      const it = clean.find((x) => x.rank === 1 && x.game === c.game && x.name === c.name.slice(0, 12) && x.score === c.score);
      if (it && it.at && c.from.slice(0, 12) !== it.name) it.from = c.from.slice(0, 12);
    });
    clean.sort((a, b) => b.at - a.at);
    const newest = clean.length ? clean[0].at : 0;
    const fresh = live && isLive && seen > 0 && newest > seen; // A score that came in since the last time we asked.
    seen = Math.max(seen, newest);
    items = clean.slice(0, MOST); live = isLive;
    paint(fresh);
  }

  /* ---------- Asking the server ---------- */
  async function ask(now) {
    if (asking || closed) return;
    asking = true; lastAsk = Date.now(); dirty = false;
    try {
      const r = await fetch(API + '/api/news', now ? { cache: 'no-store' } : undefined); // now: not the browser's 20-second copy.
      if (r.status === 404) { if (!live) await older(); return; }
      if (!r.ok) return;
      const d = await r.json();
      if (!d || !Array.isArray(d.news)) return;
      if (Number(d.now) > 0) skew = d.now - Date.now();
      take(d.news, true, d.crowns);
    } catch (e) { /* Offline: the strip keeps what it has, or stays away. */ } finally { asking = false; }
  }

  /* ---------- An older server ----------
     A leaderboard server from before the strip has no /api/news (it answers 404). Then the strip shows who holds the
     records instead, read from the boards themselves: the top 3 of the first six games on the page that have scores.
     No times, so no "just" and no "ago", and the label says RECORDS instead of LIVE. The answer is kept on this
     device for half an hour, so it costs a handful of requests per visit at most (a game the older server doesn't
     know is a quick "no"). Once the server is updated this part is never used. */
  const OLD_ASK = 16, OLD_ENOUGH = 6, OLD_KEEP = 30 * 60 * 1000;
  async function older() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(SAVED) || 'null'); } catch (e) {}
    if (saved && Date.now() - saved.at < OLD_KEEP && Array.isArray(saved.items)) { take(saved.items, false); return; }
    const out = [];
    let got = 0;
    for (const gid of [...boards.keys()].slice(0, OLD_ASK)) {
      if (got >= OLD_ENOUGH) break;
      try {
        const r = await fetch(API + '/api/scores?game=' + gid + '&all=1');
        if (r.status === 404) return; // No leaderboard server at all (a copy of the site on your own computer).
        if (!r.ok) continue; // A game the older server doesn't know yet.
        const d = await r.json();
        if (!d || !Array.isArray(d.scores) || !d.scores.length) continue;
        got++;
        d.scores.slice(0, 3).forEach((s, i) => out.push({ game: gid, name: String(s.name), score: Number(s.score), rank: i + 1, at: 0 }));
      } catch (e) { break; }
    }
    if (!out.length) return;
    out.sort((a, b) => a.rank - b.rank); // The record holders first, then the seconds, then the thirds.
    try { localStorage.setItem(SAVED, JSON.stringify({ at: Date.now(), items: out })); } catch (e) {}
    take(out, false);
  }

  /* ---------- When ---------- */
  const inView = () => !document.hidden && !home.hidden && !closed;
  let touched = Date.now();
  ['pointerdown', 'pointermove', 'keydown', 'scroll'].forEach((t) => addEventListener(t, () => { touched = Date.now(); }, { passive: true }));
  function tick() {
    if (!inView()) return;
    if (waiting) paint(false);
    const every = Date.now() - touched < IDLE ? POLL : IDLE_POLL;
    if (dirty || (live && !saver && Date.now() - lastAsk >= every)) ask(dirty); else retime();
  }
  setInterval(tick, 15000);
  document.addEventListener('visibilitychange', tick);
  // Back on the front page (a game or the Leaderboard page was closed).
  new MutationObserver(() => { if (!home.hidden) tick(); }).observe(home, { attributes: true, attributeFilter: ['hidden'] });
  // The player's own score was saved: it may be news.
  if (A.on) A.on('saved', () => { dirty = true; });
  // A wider or narrower window needs more or fewer copies of the lines.
  let lastW = innerWidth, sizeT = 0;
  addEventListener('resize', () => {
    if (innerWidth === lastW) return; // A phone's address bar sliding away changes the height only.
    lastW = innerWidth; clearTimeout(sizeT);
    sizeT = setTimeout(() => { if (!bar.hidden && !home.hidden) build(); }, 250);
  });

  /* ---------- Taps ---------- */
  track.addEventListener('click', (e) => {
    const b = e.target.closest('[data-board]');
    if (!b || !A.boards) return;
    if (window.track) window.track('ticker_tap', { game_name: b.dataset.board });
    A.boards(b.dataset.board);
  });
  badge.addEventListener('click', () => { if (A.boards) A.boards(); });
  document.getElementById('tkclose').addEventListener('click', () => {
    closed = true; try { sessionStorage.setItem(OFF, '1'); } catch (e) {}
    paint(false);
  });

  // The first news: once the page is idle and its letters are loaded (their width decides how far the strip slides).
  const start = () => { const go = () => ask(); if (document.fonts && document.fonts.ready) Promise.race([document.fonts.ready, new Promise((f) => setTimeout(f, 1500))]).then(go, go); else go(); };
  if (!closed) { if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 1500 }); else setTimeout(start, 400); }
})();
