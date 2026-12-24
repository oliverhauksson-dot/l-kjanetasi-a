/* Most played games first: the front page puts the game cards in order of how often each game was played
   in the last 30 days, counted by the leaderboard server (leaderboard/worker.js, /api/plays).
   - Every time a game is opened it counts one play (only once per game per day for each visitor).
   - The counts are saved in this browser, so the order is already right the moment the page opens next time.
   - If the counts can't be loaded (offline, or the server is down), the cards stay in the order they have in index.html.
   - A new game can stay at the top for a while: give its card data-new="2026-12-21" (the last day it stays first).
     The newest one goes first (the latest date), because a game that came out today has no plays yet.
   Search, the leaderboard tabs and "Play next" all read the cards in page order, so they follow this order too. */
(() => {
  const API = /(^|\.)jurtu\.com$/.test(location.hostname) ? 'https://pocketarcade.net' : '';
  const KEY = 'arcade:plays';
  const FRESH = 10 * 60 * 1000; // Ask the server again after 10 minutes.
  const today = () => new Date().toISOString().slice(0, 10);
  const load = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  // Count a play when a game is opened: on the front page and on a game's own page (games/<id>.html).
  // Once per game per day from this browser, so the server isn't asked again and again.
  const A = window.Arcade;
  if (A && A.on) A.on('open', (d) => {
    if (d.id === 'ladder') return; // The Daily Challenge is not one of the games the server counts.
    const day = today(), sent = load('arcade:counted');
    const games = sent && sent.day === day ? sent.games : [];
    if (games.includes(d.id)) return;
    games.push(d.id);
    keep('arcade:counted', { day, games });
    fetch(API + '/api/plays', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ game: d.id }) }).catch(() => {});
  });

  // The rest sorts the cards, so it is only for the front page.
  const menu = document.getElementById('menu');
  if (!menu) return;

  // js/shelves.js makes the rows of games. If it couldn't be loaded, the big list has to show instead.
  addEventListener('load', () => { if (!document.querySelector('#top5 .tile[data-for]')) noRows(); });
  function noRows() {
    const home = document.getElementById('home'); if (home) home.classList.remove('has-shelves');
    document.querySelectorAll('#top5, #shelvesA').forEach((el) => { el.hidden = true; });
  }

  // The order in index.html, used when two games have the same number of plays.
  const cards = [...menu.querySelectorAll('.card[data-game]')];
  const first = new Map(cards.map((c, i) => [c, i]));

  function sort(plays) {
    const day = today();
    const pinned = (c) => (c.dataset.new && c.dataset.new >= day ? Date.parse(c.dataset.new) || 1 : 0);
    const n = (c) => Number(plays[c.dataset.game]) || 0;
    const order = [...cards].sort((a, b) => pinned(b) - pinned(a) || n(b) - n(a) || first.get(a) - first.get(b));
    if (order.every((c, i) => menu.children[i] === c)) return;
    menu.append(...order); // Moving a card keeps its click handlers.
  }

  const saved = load(KEY);
  if (saved && saved.plays) sort(saved.plays);
  else sort({}); // New games marked data-new still go first.

  // Fresh counts. The first time (nothing saved yet) the cards are sorted as soon as they arrive, unless the player is
  // already searching or has left the front page. After that they are only saved, so nothing jumps around under a finger.
  if (!saved || !(Math.abs(Date.now() - saved.at) < FRESH)) { // abs: saved in the future means the clock was wrong then.
    fetch(API + '/api/plays').then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!d || !d.plays) return;
      // The same answer says which games are liked most (see js/likes.js, which listens for 'arcade-plays').
      // And which runs Jurtu TV can show (js/tv.js: d.tv, and d.tvcrown for the run that won a crown).
      // And the plays of this week and last week, for the "Trending this week" row (js/shelves.js).
      keep(KEY, { at: Date.now(), plays: d.plays, week: d.week, lastweek: d.lastweek, liked: d.liked, likes: d.likes, tv: d.tv, tvcrown: d.tvcrown });
      document.dispatchEvent(new CustomEvent('arcade-plays', { detail: d }));
      const home = document.getElementById('home'), box = document.getElementById('gsearch');
      if (!saved && home && !home.hidden && !(box && box.value.trim())) sort(d.plays);
    }).catch(() => {});
  }
})();
