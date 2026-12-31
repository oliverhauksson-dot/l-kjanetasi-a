/* The crown: the number 1 of a game's all-time top 10 is that game's world champion, and the game
   says so by itself. Only Snake has a crown for now (GAMES below; leaderboard/worker.js has the same list in CROWNS).
   - In the game: Snake shows "OLIVER is world champion in Snake" with a small crown while the snake waits for the first
     move (drawChamp in js/games/snake.js asks Arcade.champ('snake')). The name is whoever is number 1 right now.
   - Taking it: a score that goes to number 1 past another player gets "You took the Snake crown from OLIVER!" in the
     Game Over box.
   - Losing it: the old champion gets a "You lost your crown" box the next time they open the front page, with a
     button straight into the game to win it back. Once answered, it is not shown again on that device.
   - The golden snake goes with it: a profile pic that only Snake's champion wears (picOf() in js/arcade.js).
   Where the facts come from: every answer of a leaderboard that passes through js/arcade.js (Arcade.on('board')): at
   game over, on the Leaderboard page, and one question of its own when the game is opened, or when the front page is
   opened by a player with a leaderboard name. The last champion heard of is kept on this device ("arcade:crowns"),
   so the line is there at once, and offline too.
   A lost crown is noticed in two ways:
   - This device remembers that it saw its own player wearing the crown. When a board then shows someone else on top,
     the crown is lost. This works with every version of the leaderboard server.
   - A newer leaderboard server remembers every time a crown changes hands, and adds lost: { at } to the board's
     answer for the old champion. Then the notice also comes on a phone that never saw them as champion.
   To give another game a crown: add its id here and in CROWNS in leaderboard/worker.js, and draw the line in the game. */
(() => {
  const A = window.Arcade;
  if (!A || !A.on || !A.scores || !A.player) return;
  const GAMES = ['snake'];
  const KEY = 'arcade:crowns';
  const FRESH = 60 * 1000; // The champion is asked for again once what this device knows is older than this.
  const OLD = 30 * 864e5; // A crown that was lost longer ago than this is not news any more.
  const home = document.getElementById('home'); // Only the front page has it: the notice is shown there.

  /* ---------- What this device knows ----------
     champ: { snake: { name, score, at } }   the last champion heard of, and when (this device's clock)
     mine:  { 'snake|OLIVER': 60 }            this device saw OLIVER wearing the crown, with this score
     owe:   { 'snake|OLIVER': { best, at } }  OLIVER lost it and has not been told yet (at: the server's time, or 0)
     seen:  { 'snake|OLIVER': at }            the newest loss OLIVER was told about on this device */
  const S = { champ: {}, mine: {}, owe: {}, seen: {} };
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (v && typeof v === 'object') Object.keys(S).forEach((k) => { if (v[k] && typeof v[k] === 'object' && !Array.isArray(v[k])) S[k] = v[k]; });
  } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  const myName = () => (A.player.get() || {}).name || '';
  const titleOf = (gid) => { const c = A.card(gid); return c ? c.querySelector('h2').textContent : gid; };
  const good = (c) => !!c && typeof c.name === 'string' && !!c.name && Number.isFinite(c.score);

  /* ---------- For the games ---------- */
  // Arcade.champ('snake') -> { name, score, you, since } or null when nobody is known yet.
  // you: it is the player on this device. since: when the name came or changed (performance.now(); 0: known from the
  // start), so the game can fade the line in. It is called for every picture the game draws, so it only hands out what
  // is already known, and asks the leaderboard in the background when that is older than age (a minute if not given).
  const live = {};
  function publish(gid, fade) {
    const c = S.champ[gid], old = live[gid];
    if (!good(c)) { delete live[gid]; return; }
    live[gid] = { name: c.name, score: c.score, you: c.name === myName(), since: old && old.name === c.name ? old.since : fade ? performance.now() : 0 };
  }
  const asked = {}, asking = {};
  function refresh(gid, age = FRESH) {
    const now = Date.now(), c = S.champ[gid];
    if (asking[gid] || now - (asked[gid] || 0) < age || (good(c) && Math.abs(now - c.at) < age)) return;
    asking[gid] = true; asked[gid] = now;
    A.scores(gid).catch(() => null).then(() => { asking[gid] = false; }); // The answer comes in through 'board' below.
  }
  A.champ = (gid, age) => {
    if (!GAMES.includes(gid)) return null;
    refresh(gid, age);
    return live[gid] || null;
  };
  GAMES.forEach((gid) => publish(gid, false));
  A.paintPics(); // Those that were on the page before anybody knew who wears the golden snake.
  // Opening the game: the name on this device may have changed since the line was made, and the champion too.
  A.on('open', (d) => { if (GAMES.includes(d.id)) { publish(d.id, false); refresh(d.id); } });

  /* ---------- Every answer of a crown game's leaderboard ---------- */
  A.on('board', (d) => {
    if (!d || !GAMES.includes(d.id) || !Array.isArray(d.scores)) return;
    const gid = d.id, me = myName(), k = gid + '|' + me, top = d.scores[0];
    const before = good(S.champ[gid]) ? S.champ[gid] : null;
    if (good(top)) S.champ[gid] = { name: top.name.slice(0, 12), score: top.score, at: Date.now() }; else delete S.champ[gid];
    const now = S.champ[gid] || null;
    if (me && now) {
      if (now.name === me) { S.mine[k] = now.score; delete S.owe[k]; } // This player wears the crown.
      else {
        // Someone else wears it. Did this player have it? Either this device saw them with it, or the server says so.
        const told = d.lost && Number(d.lost.at) > 0 ? Number(d.lost.at) : 0;
        const best = d.me && Number.isFinite(d.me.score) ? d.me.score : Number.isFinite(S.mine[k]) ? S.mine[k] : null;
        if (S.mine[k] !== undefined) { delete S.mine[k]; S.owe[k] = { best, at: told }; }
        else if (told > (S.seen[k] || 0)) { if (Date.now() - told < OLD) S.owe[k] = { best, at: told }; else S.seen[k] = told; }
      }
    }
    save();
    publish(gid, true);
    if ((before && before.name) !== (now && now.name)) A.paintPics(); // The golden snake moves.
    // The score that was just saved went to number 1 past someone else (or onto an empty board).
    if (d.saved && me && now && now.name === me && (!before || before.name !== me)) took(gid, before);
    notice();
  });

  /* ---------- "You took the crown" ---------- */
  // A gold line in the Game Over box and the winning tune. If the player has already started the next game there is
  // no box to write in: then the champion's line on the board, now with their own name, tells them.
  function took(gid, before) {
    if (window.track) window.track('crown_taken', { game_name: gid });
    // A note for Jurtu TV (js/tv.js, "The crown's run"): the run that just ended is the one that won the crown.
    const top = S.champ[gid];
    if (before && top) {
      try {
        const notes = JSON.parse(localStorage.getItem('arcade:tv-crown') || 'null') || {};
        notes[gid] = { name: top.name, score: top.score, was: before.name, at: Date.now() };
        localStorage.setItem('arcade:tv-crown', JSON.stringify(notes));
      } catch (e) {}
    }
    const cur = A.current ? A.current() : null, ov = document.getElementById('ov'), line = document.getElementById('ovp');
    if (!cur || cur.id !== gid || !ov || ov.hidden || !line || A.playing()) return;
    line.querySelectorAll('.crown-won').forEach((el) => el.remove());
    const el = document.createElement('span'); el.className = 'crown-won';
    el.textContent = (before ? '👑 You took the ' + titleOf(gid) + ' crown from ' + before.name + '!' : '👑 You are the first ' + titleOf(gid) + ' world champion!') + (gid === 'snake' ? ' Now you wear the golden snake.' : '');
    line.append(' ', el);
    try { A.sfx.win(); } catch (e) {}
  }

  /* ---------- "You lost your crown" ----------
     A box on the front page, in the look of the sign-in box (css/arcade.css, .signin-pop and .crown-pop). It waits for
     Google's cookie message (visitors in Europe), and for the player to be back on the front page when the loss was noticed inside the game. */
  // The same little crown the game draws above the champion's line.
  const CROWN = '<svg viewBox="0 0 28 16" aria-hidden="true"><path d="M0 0h4v4h4v4h4V0h4v8h4V4h4V0h4v16H0z"/></svg>';
  // Not while another box is up. Visitors in Europe may get Google's cookie message for the ads (when Google's consent
  // tool, __tcfapi, is on the page). It takes a moment to come and leaves no mark when it is done: so with that tool
  // on the page, wait until the page is 5 seconds old, then go ahead if the message is not on the screen.
  function busy() {
    if (document.querySelector('.fc-consent-root, #signin-pop, #pic-pop')) return true;
    if (/\b(lock|talk-open)\b/.test(document.documentElement.className)) return true; // A game is open or loading, or the chat is open.
    return typeof window.__tcfapi === 'function' && performance.now() < 5000;
  }
  let waitT = 0;
  function notice() {
    if (!home || home.hidden || document.getElementById('crown-pop')) return;
    const me = myName();
    const gid = me && GAMES.find((g) => S.owe[g + '|' + me]);
    if (!gid) return;
    if (busy()) { if (!waitT) waitT = setInterval(() => { if (!busy()) { clearInterval(waitT); waitT = 0; notice(); } }, 800); return; }
    const k = gid + '|' + me, owe = S.owe[k], c = S.champ[gid];
    // Once the player has answered the box they have been told: it is not shown again on this device. (Not before:
    // a page that reloads under the box, for a new version of the site, shows it again.)
    const done = () => { delete S.owe[k]; S.seen[k] = Math.max(S.seen[k] || 0, Number(owe.at) || 0); save(); };
    if (!good(c) || c.name === me) { done(); return; } // They have it back already.
    const game = titleOf(gid), fmt = (v) => (A.fmt ? A.fmt(gid, v) : String(v));
    const pop = document.createElement('div'); pop.id = 'crown-pop'; pop.className = 'signin-pop crown-pop';
    pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-modal', 'true'); pop.setAttribute('aria-labelledby', 'crown-title');
    pop.innerHTML =
      '<div class="sbox">' +
      '<div class="sicon" aria-hidden="true">' + CROWN + '</div>' +
      '<h2 id="crown-title">You lost your crown</h2>' +
      '<p class="slead"><b class="cname"></b> is the new <span class="cgame"></span> world champion with <b class="cscore"></b><span class="cgold"></span>.<span class="cmine"></span></p>' +
      '<button class="sgo" type="button">Win it back</button>' +
      '<button class="sguest" type="button">Not now</button>' +
      '</div>';
    pop.querySelector('.cname').textContent = c.name;
    pop.querySelector('.cgame').textContent = game;
    pop.querySelector('.cscore').textContent = fmt(c.score);
    if (gid === 'snake') pop.querySelector('.cgold').textContent = ' and wears the golden snake now';
    if (owe.best !== null && owe.best !== undefined && Number.isFinite(Number(owe.best))) pop.querySelector('.cmine').textContent = ' Your best is ' + fmt(owe.best) + '.';
    const close = () => { done(); pop.classList.add('out'); document.removeEventListener('keydown', esc); setTimeout(() => pop.remove(), 180); };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc);
    pop.querySelector('.sguest').addEventListener('click', () => { if (window.track) window.track('crown_lost_later', { game_name: gid }); close(); });
    pop.addEventListener('click', (e) => { if (e.target === pop) close(); }); // A tap beside the box is "not now" too.
    pop.querySelector('.sgo').addEventListener('click', () => {
      if (window.track) window.track('crown_win_back', { game_name: gid });
      done(); pop.remove(); document.removeEventListener('keydown', esc);
      const card = A.card(gid); if (card) card.click(); // The card opens the game (straight from this tap, so full screen is allowed).
    });
    document.body.appendChild(pop);
    pop.querySelector('.sgo').focus({ preventScroll: true });
    if (window.track) window.track('crown_lost_shown', { game_name: gid });
  }

  // The front page was opened by a player with a leaderboard name: ask who wears the crown now. The answer tells
  // whether they lost it. (A guest has no crown to lose; for them the game asks when it is opened.)
  if (home) {
    const LATER = 10 * 60 * 1000;
    const check = (age) => { if (myName()) GAMES.forEach((gid) => refresh(gid, age)); notice(); };
    if ('requestIdleCallback' in window) requestIdleCallback(() => check(), { timeout: 2000 }); else setTimeout(() => check(), 600);
    // Back on the front page after a game or the Leaderboard page: show what was noticed in the meantime. And for a site
    // left open in a tab or as a home screen app, coming back counts as opening it: ask again, at most every 10 minutes.
    A.on('home', () => check(LATER));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(LATER); });
  }
})();
