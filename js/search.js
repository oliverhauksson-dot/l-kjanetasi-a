/* The search bar (_includes/search.html, css/search.css): on the front page, and at the top of every other page with the menu.
   Type an "a" and every game with an a in its name drops down in a list: first the names that start with it (Apex GP), then the
   ones that have it later (Snake, Breakout, Police Chase): the further back it is, the lower the game. Where it is in the
   same place, the most played game comes first. The letters that were typed are lit up in every name.
   - No name has it? Then the games whose card says it ("bike" finds Flip Rider, "racing" the racing games), and otherwise the
     closest names, under "Did you mean:" ("snaek" finds Snake, "pinpong" Ping Pong).
   - Enter opens the first game, or the one picked with the arrow keys. Esc empties the bar, and "/" jumps to it.
   The games are read from the cards on the front page (_includes/cards.html), and from the boxes there with data-find: Word
   Ladder and the quiz with friends. So a new game is found without changing this file. Any other page fetches the front page to
   read them, the first time somebody goes to its search bar. */
(() => {
  const $ = (id) => document.getElementById(id);
  const box = $('gsearch');
  if (!box) return;
  const bar = box.closest('.gsearch'), drop = $('gsdrop'), list = $('gsfound'), none = $('gsnone');
  const front = !!$('menu'), ROOT = new URL('../', document.currentScript.src).href; // ROOT: the top folder of the site.
  const homeLink = document.querySelector('#side [data-side="home"]'), HOME = homeLink ? homeLink.href : ROOT;

  /* ---------- The games ---------- */
  // Only letters and digits count, in lower case and without accents: "snapgrid" and "Snap-grid" both find Snap Grid.
  const plain = (s) => s.toLowerCase().replace(/þ/g, 'th').replace(/ð/g, 'd').replace(/æ/g, 'ae').normalize('NFD').replace(/[^a-z0-9]+/g, '');
  const WORD = /[\p{L}\p{N}]+/gu;
  const wordsOf = (s) => (s.match(WORD) || []).map(plain).filter(Boolean);

  const read = (doc) => [...doc.querySelectorAll('.menu [data-game], [data-find]')].map((card, i) => {
    const name = card.querySelector('h2').textContent.replace(/\u00ad/g, ''), about = card.querySelector('p:not([class])'), id = card.dataset.game;
    let letters = ''; const at = []; // The letters of the name, and where in the name each of them is.
    for (let k = 0; k < name.length; k++) for (const c of plain(name[k])) { letters += c; at.push(k); }
    // On a game's own page, #play starts the game right away. Wingsuit and Manhattan (data-standalone) are the page.
    const href = ROOT + (card.dataset.find || 'games/' + id + '.html' + (card.hasAttribute('data-standalone') ? '' : '#play'));
    return { card, i, id, name, letters, at, href, about: about ? about.textContent.trim() : '', cats: (card.dataset.cats || '').split(' ') };
  });

  let games = [], asked = false;
  function ask() {
    if (games.length || asked) return;
    if (front) { games = read(document); return; }
    asked = true;
    fetch(HOME).then((r) => r.text()).then((page) => read(new DOMParser().parseFromString(page, 'text/html'))).catch(() => [])
      // It didn't come (no internet): a game's page has a copy of the cards itself (_includes/game-screen.html). Otherwise the next letter asks again.
      .then((all) => { games = all.length || !$('catalog') ? all : read($('catalog').content); asked = false; if (games.length) show(); });
  }
  const plays = () => { try { return JSON.parse(localStorage.getItem('arcade:plays')).plays || {}; } catch (e) { return {}; } }; // From js/popular.js.

  /* ---------- Finding ---------- */
  // Where the typed letters are in the name of a game, as [from, to], or null. Typed words may be in any order: "dog hot".
  function inName(g, typed) {
    const find = (s) => { const i = g.letters.indexOf(s); return i < 0 ? null : [i, i + s.length]; };
    const whole = find(plain(typed));
    if (whole) return [whole];
    const parts = wordsOf(typed).map(find);
    return parts.every(Boolean) ? parts : null;
  }

  // Is a typed word this word? "bikes" is also "bike", and from four letters on the start of a word is enough: "bask" is "basketball".
  const same = (typed, word) => word === typed || word === typed + 's' || typed === word + 's' || (typed.length > 3 && word.startsWith(typed));
  const DULL = /^(a|an|and|for|free|game|games|how|in|of|on|online|play|the|to|with|you|your)$/; // Words that say nothing about a game.
  const catName = (key) => { const a = key && document.querySelector('#side [data-cat="' + key + '"]'); return a ? a.textContent.trim() : ''; }; // "racing" is "Racing" in the sidebar.
  // Which of the typed words are on the card of a game: its name, the words about it, or its categories.
  const onCard = (g, words) => words.filter((w) => [g.name, g.about, g.id || '', ...g.cats.map(catName)].some((s) => wordsOf(s).some((x) => same(w, x))));

  // How many letters must change, go, come or swap places to turn a into b (Damerau-Levenshtein distance).
  function dist(a, b) {
    const d = [];
    for (let i = 0; i <= a.length; i++) d.push([i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  }
  // The games whose name is closest to what was typed (at most 3, all equally close). Compared with each word of the name,
  // the whole name, and its start (so a half-typed name with a slip in it counts too). Short searches get fewer slips.
  function closest(q) {
    if (q.length < 3) return [];
    const slips = q.length <= 4 ? 1 : q.length <= 7 ? 2 : 3;
    const near = games.map((g) => {
      const tries = [...wordsOf(g.name), g.letters];
      for (let n = q.length - 1; n <= q.length + 1; n++) if (n < g.letters.length) tries.push(g.letters.slice(0, n));
      return { g, d: Math.min(...tries.map((t) => dist(q, t))) };
    }).filter((m) => m.d <= slips).sort((x, y) => x.d - y.d);
    return near.filter((m) => m.d === near[0].d).slice(0, 3); // Only the closest: "snaek" is Snake, not also Stack Tower.
  }

  // found: the games, the best one first. sure: false when they are only a guess.
  function find(typed) {
    const letters = plain(typed), n = plays(), most = (x, y) => (n[y.g.id] || 0) - (n[x.g.id] || 0) || x.g.i - y.g.i;
    if (!letters) return { found: [] }; // Only a "?" or a smiley.
    const named = games.map((g) => ({ g, spots: inName(g, typed) })).filter((m) => m.spots);
    const back = (m) => Math.min(...m.spots.map((s) => s[0])); // How far back in the name it is.
    if (named.length) return { found: named.sort((x, y) => back(x) - back(y) || most(x, y)), sure: true };
    const words = wordsOf(typed).filter((w) => !DULL.test(w)), cards = games.map((g) => ({ g, words: onCard(g, words) }));
    const best = Math.max(0, ...cards.map((m) => m.words.length)), about = cards.filter((m) => best && m.words.length === best).sort(most);
    if (best && best === words.length) return { found: about, sure: true };
    const near = closest(letters);
    return { found: near.length ? near : about }; // "space invaders": no name is close to it, but Invaders has one of the words.
  }

  /* ---------- The list ---------- */
  // The card's picture. Shapes that point at each other by name get names of their own, as js/shelves.js does.
  function art(g) {
    const pic = g.card.querySelector('svg, .pico').cloneNode(true);
    [...pic.querySelectorAll('[id]')].map((el) => { const old = el.id; el.id = old + '-s' + g.i; return old; }).forEach((old) => {
      pic.querySelectorAll('*').forEach((el) => [...el.attributes].forEach((a) => {
        const v = a.value === '#' + old ? '#' + old + '-s' + g.i : a.value.split('url(#' + old + ')').join('url(#' + old + '-s' + g.i + ')');
        if (v !== a.value) el.setAttribute(a.name, v);
      }));
    });
    return pic;
  }

  // Writes a text with parts of it lit up: spots are the [from, to] of those parts.
  function write(el, text, spots) {
    let at = 0;
    el.textContent = '';
    spots.sort((x, y) => x[0] - y[0]).forEach(([from, to]) => {
      if (from < at) return;
      const lit = document.createElement('mark');
      lit.textContent = text.slice(from, to);
      el.append(text.slice(at, from), lit); at = to;
    });
    el.append(text.slice(at));
  }

  // One game in the list. It is made once and used again for the next letter; only the lit letters change.
  function row({ g, spots, words }) {
    if (!g.row) {
      const a = g.row = document.createElement('a'), text = document.createElement('span');
      g.b = document.createElement('b'); g.small = document.createElement('small');
      a.href = g.href; a.id = 'gs-' + g.i; a.tabIndex = -1; a.setAttribute('role', 'option'); a.setAttribute('aria-label', g.name);
      text.append(g.b, g.small); a.append(art(g), text);
      a.addEventListener('click', (e) => go(g, e));
    }
    const lit = (s) => [...s.matchAll(WORD)].filter((m) => (words || []).some((w) => same(w, plain(m[0])))).map((m) => [m.index, m.index + m[0].length]);
    write(g.b, g.name, spots ? spots.map(([from, to]) => [g.at[from], g.at[to - 1] + 1]) : lit(g.name));
    // Found by the words on its card: those words, or the category that was typed.
    const cat = words && !lit(g.about).length && !lit(g.name).length ? g.cats.map(catName).find((c) => lit(c).length) : '';
    write(g.small, cat || g.about, lit(cat || g.about));
    g.small.classList.toggle('why', !!words && !lit(g.name).length);
    return g.row;
  }

  // Opens a game. The front page and a game's own page have a button for it, which can also fill the screen. Any other game is a page away.
  function go(g, e) {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return; // A new tab: the browser does that itself.
    const button = g.id && (front ? g.card : document.querySelector('button[data-game="' + g.id + '"]'));
    box.value = ''; close();
    if (button) { e.preventDefault(); button.click(); }
  }

  let rows = [], now = 0; // now: the game that Enter opens.
  function pick(i) {
    now = i;
    rows.forEach((r, k) => { r.classList.toggle('on', k === i); r.setAttribute('aria-selected', String(k === i)); });
    if (rows[i]) box.setAttribute('aria-activedescendant', rows[i].id); else box.removeAttribute('aria-activedescendant');
  }
  function close() {
    drop.hidden = true; lifted = false;
    bar.classList.remove('open'); document.documentElement.classList.remove('gs-open');
    box.setAttribute('aria-expanded', 'false'); box.removeAttribute('aria-activedescendant');
  }
  function show() {
    const typed = box.value.trim();
    if (!typed) { close(); return; }
    ask();
    if (!games.length) return; // The games are on their way. ask() comes back here with them.
    const { found, sure } = find(typed);
    rows = found.map(row);
    list.replaceChildren(...rows); list.hidden = !rows.length;
    none.hidden = !!sure;
    none.querySelector('b').textContent = typed; none.querySelector('span').hidden = !rows.length;
    drop.hidden = false; drop.scrollTop = 0;
    bar.classList.add('open'); document.documentElement.classList.add('gs-open');
    box.setAttribute('aria-expanded', 'true');
    pick(0); fit(); lift();
  }

  /* ---------- Room for the list ---------- */
  // How much of the screen is free under the bar: down to the phone's keyboard, or to the live record strip.
  function room() {
    const v = window.visualViewport, strip = $('ticker'), s = strip && strip.getBoundingClientRect();
    let end = v ? v.offsetTop + v.height : innerHeight;
    if (s && s.height) end = Math.min(end, s.top);
    return end - bar.getBoundingClientRect().bottom - 18; // 8 above the list and 10 under it.
  }
  const fit = () => { drop.style.maxHeight = Math.max(170, Math.floor(room())) + 'px'; };
  // Too little room for the list (on a phone the keyboard takes half the screen): the bar goes up to the top of the screen,
  // once for each search. So the games found are always in view, with no scrolling down to them.
  let lifted = false;
  function lift() {
    const top = bar.getBoundingClientRect().top;
    if (lifted || (top >= 0 && (top <= 90 || room() >= Math.min(400, drop.scrollHeight)))) return;
    lifted = true;
    requestAnimationFrame(() => bar.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })); // In the next frame: a browser may scroll to the typed letter itself first, and that would stop this.
  }
  let due = 0;
  const refit = () => { if (!drop.hidden && !due) due = requestAnimationFrame(() => { due = 0; fit(); }); };
  addEventListener('scroll', refit, { passive: true });
  addEventListener('resize', refit);
  if (window.visualViewport) ['resize', 'scroll'].forEach((what) => visualViewport.addEventListener(what, refit));

  /* ---------- Typing, clicking and keys ---------- */
  box.addEventListener('input', show);
  box.addEventListener('focus', () => { ask(); if (drop.hidden) show(); });
  box.addEventListener('click', () => { if (drop.hidden) show(); });
  box.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Escape' && box.value) { box.value = ''; close(); }
    if (!box.value.trim() || !/^(Enter|ArrowDown|ArrowUp)$/.test(e.key)) return;
    e.preventDefault();
    if (drop.hidden) { show(); return; }
    if (!rows.length) return;
    if (e.key === 'Enter') { rows[now].click(); return; }
    pick((now + (e.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length);
    const r = rows[now], low = r.offsetTop + r.offsetHeight + 6 - drop.clientHeight; // The list scrolls along.
    if (now === 0) drop.scrollTop = 0; else if (drop.scrollTop > r.offsetTop - 6) drop.scrollTop = r.offsetTop - 6; else if (drop.scrollTop < low) drop.scrollTop = low;
  });
  // The game under a mouse that moves is the one that Enter opens. (Not one that is under it by chance when the list changes.)
  list.addEventListener('mousemove', (e) => {
    const i = e.movementX || e.movementY ? rows.indexOf(e.target.closest('a')) : -1;
    if (i >= 0 && i !== now) pick(i);
  });
  list.addEventListener('mousedown', (e) => e.preventDefault()); // The bar keeps the focus, so the keyboard of a phone stays.
  // A click or the Tab key somewhere else closes the list. The keyboard of a phone may go away: then there is more room to look around.
  ['pointerdown', 'focusin'].forEach((what) => document.addEventListener(what, (e) => { if (!drop.hidden && e.target !== box && !drop.contains(e.target)) close(); }));

  // Press "/" anywhere on the page to jump to the search bar.
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = document.activeElement, game = $('game');
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    if (box.offsetParent === null || (game && !game.hidden) || document.querySelector('.signin-pop')) return; // A game, the Leaderboard or another box is open over the page.
    e.preventDefault(); box.focus();
  });
})();
