/* Talk to Jurtu: the round button in the corner of every page with the menu. It opens a private chat with the person who
   makes jurtu.com. This small file only shows the button and the red dot; the chat window itself is js/talk-box.js, which is
   loaded the first time somebody opens it. The look is css/talk.css and the server is leaderboard/worker.js ("Talk to Jurtu").
   - Everybody is anonymous, even a player who is signed in. The first message makes one long random key on this device
     ("arcade:talk"), and whoever has that key can read the chats. The leaderboard name, the PIN and the id for likes
     (arcade:device) are never sent along: DON'T add them to ask() below.
   - The key is one of the things that "Switch player" puts away (OWN_SAVES in js/arcade.js), so on a shared computer the
     next player doesn't see the chats of the one before. Unsent text and notifications go at that moment too.
   - The button only shows when the server has this feature and the owner hasn't paused it: GET /api/talk, asked twice a
     day. So the site can be published before the server is updated, and everything about it simply stays hidden. That goes
     for links with data-talk (they open the chat) and boxes with data-talk-show on the pages too.
   - A device with chats asks the server now and then if there is an answer ('peek'), only while the page is being looked
     at. All other devices ask nothing. */
(() => {
  const me = document.currentScript, html = document.documentElement;
  if (!me || !window.fetch || !window.crypto || !crypto.getRandomValues || !window.URL) return;
  const ROOT = new URL('../', me.src).href, V = new URL(me.src).search; // V: the ?v= of this publish of the site.
  const API = /(^|\.)jurtu\.com$/.test(location.hostname) ? 'https://pocketarcade.net' : '';
  const KEEP = 'arcade:talk', ON = 'arcade:talk-on', HI = 'arcade:talk-hi', KEY = /^[A-Za-z0-9_-]{40,64}$/;
  const ASK_ON = 12 * 3600 * 1000, PEEK = 2 * 60 * 1000;
  const FACE = '<svg class="talk-face" viewBox="0 0 16 11" aria-hidden="true" shape-rendering="crispEdges"><path fill="#b8e65c" d="M3 1h10v3h1v6h-2V7H4v3H2V4h1Z"/><g class="talk-eyes" fill="#0b1026"><path d="M5 5h2v1H5ZM9 5h2v1H9Z"/></g></svg>';

  /* ---------- What this device knows ---------- */
  // { key, any: how many chats there are, n: answers not read yet, at: when the server was last asked }
  let mine = ''; // The key that was here last, to see when "Switch player" has put it away.
  let mem = null; // For a browser that saves nothing: then the chat lasts as long as the page is open.
  function load() {
    try {
      const v = JSON.parse(localStorage.getItem(KEEP) || 'null');
      if (v && typeof v === 'object' && KEY.test(v.key)) return { key: v.key, any: v.any > 0 ? v.any | 0 : 0, n: v.n > 0 ? v.n | 0 : 0, at: +v.at || 0 };
      if (!mem) return null;
    } catch (e) { /* Storage is off in this browser. */ }
    return mem;
  }
  function save(s) {
    mem = null; mine = s ? s.key : '';
    try { if (s) localStorage.setItem(KEEP, JSON.stringify(s)); else localStorage.removeItem(KEEP); } catch (e) { mem = s; }
  }
  // Changes some of it, unless another player took over in the meantime (then it is about somebody else's chats).
  function note(key, more) {
    const s = load();
    if (!s || s.key !== key) return false;
    const was = s.n;
    save(Object.assign(s, more)); paint();
    if (s.n > was) tell();
    return true;
  }
  function makeKey() {
    const s = load();
    if (s) return s.key;
    const key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    save({ key, any: 0, n: 0, at: Date.now() });
    return key;
  }

  /* ---------- The server ---------- */
  // Always answers an object: { ok: true, ... }, or { error, ... } with a sentence that can be shown.
  async function ask(key, act, more) {
    const stop = window.AbortController ? new AbortController() : null, late = stop && setTimeout(() => stop.abort(), 15000);
    try {
      const r = await fetch(API + '/api/talk', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ key, act }, more)), cache: 'no-store', signal: stop ? stop.signal : undefined });
      const data = await r.json().catch(() => null);
      if (r.ok && data && data.ok) return data;
      return Object.assign({ error: 'Something went wrong. Please try again in a moment.' }, data && typeof data === 'object' ? data : null, { ok: false });
    } catch (e) {
      return { ok: false, offline: true, error: 'No answer from the server. Check your internet connection and try again.' };
    } finally { clearTimeout(late); }
  }
  let peeking = false;
  async function peek(now) {
    const s = load();
    if (!s || peeking || document.hidden || (!s.any && !now) || (!now && Date.now() >= s.at && Date.now() - s.at < PEEK - 5000)) return; // at is in the future when the clock was wrong once.
    peeking = true;
    const r = await ask(s.key, 'peek');
    peeking = false;
    if (r.ok) note(s.key, { n: r.n, any: r.any, at: Date.now() });
  }

  /* ---------- The button ---------- */
  let btn = null, dot = null, tip = null, tipTimer = 0, ready = null, open = false;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const game = document.getElementById('game');
  const playing = () => !!(game && !game.hidden);
  function paint() {
    if (!btn) return;
    const s = load(), n = s ? s.n : 0;
    dot.hidden = !n; dot.textContent = n > 9 ? '9+' : n || '';
    btn.setAttribute('aria-label', n ? 'Talk to Jurtu: ' + (n === 1 ? '1 new answer' : n + ' new answers') : 'Talk to Jurtu');
    if (!n) hideTip();
    if (T.box) T.box.news(n);
  }
  // "Jurtu answered you", beside the button. Not over a game: then it waits until the player is back on the front page.
  let untold = false;
  function tell() {
    if (open) return;
    if (!btn || playing()) { untold = true; return; }
    untold = false; tip.hidden = false; clearTimeout(tipTimer); tipTimer = setTimeout(hideTip, 12000);
  }
  function hideTip() { clearTimeout(tipTimer); if (tip) tip.hidden = true; }
  // Puts the button on the page, once its look has arrived.
  function show() {
    if (ready) return ready;
    ready = new Promise((done, fail) => {
      const css = el('link'); css.rel = 'stylesheet'; css.href = ROOT + 'css/talk.css' + V;
      css.onload = done; css.onerror = () => { css.remove(); ready = null; fail(new Error('talk.css')); };
      document.head.append(css);
    }).then(() => {
      btn = el('button', 'talk-btn'); btn.type = 'button'; btn.id = 'talkbtn'; btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-expanded', 'false');
      btn.innerHTML = FACE; btn.append(el('span', 'talk-word', 'Talk to Jurtu'));
      dot = el('b', 'talk-dot'); btn.append(dot);
      tip = el('button', 'talk-tip'); tip.type = 'button'; tip.hidden = true; tip.append(el('b', '', 'Jurtu answered you'), 'Tap to read it');
      const near = () => { fetchBox().catch(() => {}); };
      btn.addEventListener('pointerenter', near); btn.addEventListener('focus', near);
      btn.addEventListener('click', () => { if (open) T.box.close(); else start(); });
      tip.addEventListener('click', () => start());
      document.body.append(tip, btn);
      html.classList.add('has-talk');
      document.querySelectorAll('[data-talk], [data-talk-show]').forEach((a) => { a.hidden = false; });
      away(); paint();
      const s = load(); if (s && s.n) tell();
      // Says once a visit what the button is, until the chat has been used.
      if (!s && !playing()) try {
        if (!sessionStorage.getItem(HI)) { sessionStorage.setItem(HI, '1'); const b = btn; setTimeout(() => b.classList.add('hi'), 1200); setTimeout(() => b.classList.remove('hi'), 6200); }
      } catch (e) {}
    });
    ready.catch(() => {});
    return ready;
  }
  function hide() {
    if (!btn) return;
    if (T.box) T.box.close();
    btn.remove(); tip.remove(); btn = tip = dot = null; ready = null;
    html.classList.remove('has-talk');
    document.querySelectorAll('[data-talk], [data-talk-show]').forEach((a) => { a.hidden = true; });
  }
  // While a game is open there is no button: it would cover the game.
  let after = false;
  function away() {
    html.classList.toggle('in-game', playing());
    if (playing()) { hideTip(); if (T.box) T.box.close(); } else if (after) { after = false; setTimeout(start, 400); } else if (untold) tell(); // First the game's own step back in the browser's history: on a phone the chat takes a step of its own.
  }
  if (game && window.MutationObserver) new MutationObserver(away).observe(game, { attributes: true, attributeFilter: ['hidden'] });

  /* ---------- The chat window ---------- */
  let boxed = null;
  function fetchBox() {
    if (boxed) return boxed;
    boxed = new Promise((done, fail) => {
      const s = el('script'); s.src = ROOT + 'js/talk-box.js' + V; s.onload = () => (T.box ? done() : fail(new Error('talk-box.js'))); s.onerror = () => { s.remove(); boxed = null; fail(new Error('talk-box.js')); };
      document.head.append(s);
    });
    return boxed;
  }
  async function start() {
    hideTip(); untold = false;
    if (playing()) { after = true; return; } // From a notification, in the middle of a game: after the game.
    try { await show(); await fetchBox(); } catch (e) { return; }
    if (!open && !playing() && !document.getElementById('signin-pop')) T.box.open(); // The sign-in box can come while the chat is still loading.
  }
  const T = window.JurtuTalk = {
    ROOT, FACE, load, save, note, makeKey, ask, paint, playing, start, box: null,
    // The window tells when it opens and closes.
    opened(on) { open = on; html.classList.toggle('talk-open', on); if (btn) btn.setAttribute('aria-expanded', on ? 'true' : 'false'); if (on) hideTip(); },
    button: () => btn,
  };

  // Links to the chat: "Talk to Jurtu" in the menu and on the Contact page. With Ctrl or the middle button they open like any link.
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('[data-talk]');
    if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); start();
  });
  // jurtu.com/#talk opens it too. That is where a notification goes when the site is closed.
  function hash() {
    if (location.hash !== '#talk') return;
    try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) {}
    start();
  }
  window.addEventListener('hashchange', () => { if (btn) hash(); });
  // The service worker (sw.js) passes on that there is an answer, and that the notification about it was tapped.
  if (navigator.serviceWorker && navigator.serviceWorker.addEventListener) navigator.serviceWorker.addEventListener('message', (e) => {
    const what = e.data && e.data.talk;
    if (what === 'news') peek(true);
    if (what === 'open' && load()) { peek(true); start(); }
  });
  // Another tab read an answer or wrote something, or "Switch player" was pressed there.
  mine = (load() || {}).key || '';
  // There js/arcade.js puts a key away under arcade:talk@<name>, or takes one out: then somebody else is here now.
  window.addEventListener('storage', (e) => {
    const other = !!e.key && e.key.startsWith(KEEP + '@');
    if (!other && e.key !== KEEP && e.key !== null) return;
    if (other) try { sessionStorage.removeItem('arcade:talk-draft'); } catch (err) {}
    paint(); mine = (load() || {}).key || ''; if (T.box) T.box.own(other);
  });
  // "Switch player": js/arcade.js has put the key of the one before away. What they were writing goes, and so do their
  // notifications: the next player must not get "Jurtu answered you" about somebody else's chat.
  function swapped() {
    const was = mine; mine = (load() || {}).key || '';
    try { sessionStorage.removeItem('arcade:talk-draft'); } catch (e) {}
    if (was && was !== mine && window.Notification && Notification.permission === 'granted' && navigator.serviceWorker) {
      ask(was, 'push', { url: null });
      navigator.serviceWorker.getRegistration().then((r) => r && r.pushManager && r.pushManager.getSubscription()).then((s) => s && s.unsubscribe()).catch(() => {});
    }
    paint(); if (T.box) T.box.own(true);
    peek(true);
  }
  const own = () => { if (window.Arcade && window.Arcade.on) window.Arcade.on('own', (d) => { if (!d) swapped(); }); }; // With d it is only a practice round of a game (js/arcade.js).
  if (document.readyState === 'complete') own(); else document.addEventListener('DOMContentLoaded', own);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) peek(); });
  setInterval(() => peek(), PEEK);

  /* ---------- Is it there? ---------- */
  (async () => {
    let on = 0; try { on = +localStorage.getItem(ON) || 0; } catch (e) {}
    const known = load(); // Somebody with chats always gets the button: they can read them while it is paused.
    const first = on || (known && known.any) ? show().then(hash).catch(() => {}) : null;
    if (Date.now() - on > ASK_ON || Date.now() < on) {
      let yes = null;
      try {
        const r = await fetch(API + '/api/talk');
        const d = await r.json();
        yes = !!(r.ok && d && d.ok && d.on);
      } catch (e) { /* No internet: keep what was known. */ }
      if (yes !== null) { try { if (yes) localStorage.setItem(ON, String(Date.now())); else localStorage.removeItem(ON); } catch (e) {} }
      if (yes) (first || show().then(hash)).catch(() => {});
      else if (yes === false && !(load() && load().any)) hide();
    }
    peek();
  })().catch(() => {});
})();
