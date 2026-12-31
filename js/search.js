/* Game search on the front page: typing in the box shows every game whose NAME has what you typed in it ("y" shows
   Memory, Rhythm Jumper and Territory.io: every name with a y in it). Games with a word that starts with it come first
   ("po": Pong, Ping Pong, Police Chase, Pool). The words about each game don't count, so a search finds what it says.
   While searching, the top 5 and the rows of games step aside and the results show right under the box.
   The first letter brings the box up to the top of the screen, so the games found are in view without scrolling.
   When no name has it, the closest names show instead, under "Did you mean:" ("snaek" shows Snake, "pinpong" Ping
   Pong): a letter or two wrong, missing, extra or swapped round still finds the game. Enter opens the first one.
   It reads the cards straight from the page, so a new game card is searchable without changing this file.
   On the Spanish front page a game is found by its English name too (data-en on the card's name): "pool" shows Billar. */
(() => {
  const box = document.getElementById('gsearch');
  const menu = document.getElementById('menu');
  const none = document.getElementById('gnone');
  if (!box || !menu) return;

  // Lower case, no accents, and only letters and digits, so "snap-grid", "Snap Grid" and "snapgrid" all match.
  const norm = (s) => s.toLowerCase().replace(/þ/g, 'th').replace(/ð/g, 'd').replace(/æ/g, 'ae').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

  const nameOf = (card) => { const h = card.querySelector('h2'); return norm(h ? h.textContent + ' ' + (h.dataset.en || '') : card.dataset.game); };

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
  // Nothing matched: the games whose name is closest to what was typed (at most 3, all equally close). Compared with each word of the name,
  // the whole name, and its start (so a half-typed name with a slip in it counts too). Short searches get fewer slips.
  const MEAN = 3;
  function closest(cards, words) {
    const q = words.join('');
    if (q.length < 3) return [];
    const slips = q.length <= 4 ? 1 : q.length <= 7 ? 2 : 3;
    return cards.map((card, i) => {
      const name = nameOf(card);
      const whole = name.replace(/ /g, '');
      const tries = [...name.split(' '), whole];
      for (let n = q.length - 1; n <= q.length + 1; n++) if (n > 0 && n < whole.length) tries.push(whole.slice(0, n));
      return { card, i, d: Math.min(...tries.map((t) => dist(q, t))) };
    }).filter((m) => m.d <= slips).sort((x, y) => x.d - y.d || x.i - y.i)
      .filter((m, _, all) => m.d === all[0].d) // Only the closest: "snaek" is Snake, not also Stack Tower.
      .slice(0, MEAN).map((m) => m.card);
  }

  const filter = () => {
    const typed = box.value.trim(), words = norm(typed).split(' ').filter(Boolean);
    let shown = 0;
    menu.querySelectorAll('[data-game]').forEach((card) => {
      const name = nameOf(card);
      const text = name + ' ' + name.replace(/ /g, ''); // "snap grid" and "snapgrid" both find Snap Grid.
      const hit = words.length ? words.every((w) => text.includes(w)) : !typed; // Only a "?" or a smiley: no game has that.
      card.hidden = !hit;
      // A name that starts with the search (or has a word that does) comes first.
      const first = words.length && (' ' + name).includes(' ' + words[0]);
      if (words.length) card.style.order = hit ? (first ? '-1' : '0') : '';
      else if (card.dataset.searchOrder) card.style.order = ''; // The search was emptied: back to the usual order.
      if (words.length) card.dataset.searchOrder = '1'; else delete card.dataset.searchOrder;
      if (hit) shown++;
    });
    // No name has it: show the closest games instead, the closest first.
    const near = shown === 0 && words.length ? closest([...menu.querySelectorAll('[data-game]')], words) : [];
    near.forEach((card, i) => { card.hidden = false; card.style.order = String(i - near.length); });
    document.getElementById('home').classList.toggle('searching', !!typed);
    none.hidden = shown > 0;
    if (shown === 0) none.querySelector('b').textContent = typed;
    const mean = document.getElementById('gmean'); if (mean) mean.hidden = !near.length;
  };

  // Searching brings the search box up to the top of the screen, so the games it finds are the first thing in view,
  // with no scrolling down to them. Once for each search: not again on every letter, or while the box is cleared.
  let lifted = false;
  const lift = () => {
    const bar = box.closest('.gsearch') || box, top = bar.getBoundingClientRect().top;
    if (top >= 0 && top <= 90) return; // Already at the top.
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    bar.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }); // .gsearch keeps 14 px above it (css/sidebar.css).
  };
  box.addEventListener('input', () => {
    filter();
    if (!box.value.trim()) { lifted = false; return; }
    if (!lifted) { lifted = true; lift(); }
  });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && box.value) { box.value = ''; filter(); lifted = false; }
    // Enter opens the first game that is shown (the first one on the screen, so the lowest order).
    if (e.key === 'Enter') {
      const shown = [...menu.querySelectorAll('[data-game]:not([hidden])')];
      const first = shown.sort((a, b) => (Number(a.style.order) || 0) - (Number(b.style.order) || 0))[0];
      if (first && box.value.trim()) { e.preventDefault(); first.click(); }
    }
  });
  // Press "/" anywhere on the front page to jump to the search box.
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = document.activeElement;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (box.offsetParent === null || document.querySelector('.signin-pop')) return; // The front page isn't showing, or a box is open over it.
    e.preventDefault(); box.focus();
  });
  // The browser can refill the box when you come back to the page, so filter once at the start.
  filter();
})();
