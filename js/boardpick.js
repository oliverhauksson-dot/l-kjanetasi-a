/* The games on the Leaderboard: the search bar over the game buttons, and on a phone the side panel they are in.
   Search: type an "a" and only the games with an a in their name stay. First the names that start with it (APEX GP), then
   the ones that have it later (MAZE MUNCHER, SNAKE, BREAKOUT, POLICE CHASE): the further back it is, the later the game. The
   letters that were typed are lit up. Enter shows the board of the first game, and Esc empties the bar. When no name has the
   letters, the names that are one slip away show under "Did you mean:" ("snaek" finds SNAKE).
   On a phone, instead of a row of game buttons that slides sideways, one button shows the game whose board is up
   ("Snake", with its picture). Tapping it opens a side panel with the search bar and every game, the way the sidebar menu
   opens, and tapping a game there shows its board and closes the panel. Esc, ✕ or a tap beside the panel closes it.
   - The panel IS the search bar and the row of game buttons (#btabs, made by js/arcade.js), only laid out as a list on a
     phone, so a game button works the same everywhere. This file adds each game's picture to its button, the big button,
     and the opening and closing. Nothing else goes inside #btabs: js/arcade.js starts on its first button.
   - On a tablet or computer (760 px and wider) the buttons show all of them in rows, and the big button stays hidden
     (css/arcade.css). */
(() => {
  const boards = document.getElementById('boards'), games = document.getElementById('bgames'), tabs = document.getElementById('btabs'), menu = document.getElementById('menu');
  if (!boards || !games || !menu) return;
  const box = document.getElementById('bsearch'), none = document.getElementById('bnone');
  const phone = matchMedia('(max-width: 759px)');

  // A copy of a card's picture, with its gradients renamed so the copy doesn't borrow them from a hidden card
  // (the same as in js/shelves.js).
  let copies = 0;
  function art(card) {
    const svg = card.querySelector('svg').cloneNode(true), tag = '-b' + (++copies);
    const ids = [...svg.querySelectorAll('[id]')].map((el) => { const old = el.id; el.id = old + tag; return old; });
    if (ids.length) {
      svg.querySelectorAll('*').forEach((el) => [...el.attributes].forEach((at) => {
        let v = at.value;
        ids.forEach((old) => { v = v.split('url(#' + old + ')').join('url(#' + old + tag + ')'); if (v === '#' + old) v = '#' + old + tag; });
        if (v !== at.value) el.setAttribute(at.name, v);
      }));
    }
    svg.setAttribute('aria-hidden', 'true');
    return svg;
  }
  // The card of a board: the game's own, or for a track of Apex GP ("gp-harbour"), the card that lists it in data-boards.
  const cardFor = (tab) => menu.querySelector('[data-game="' + CSS.escape(tab) + '"]')
    || [...menu.querySelectorAll('[data-boards]')].find((c) => c.dataset.boards.split(',').some((b) => b.split(':')[0] === tab));

  // The big button, the ✕ and the dark cover beside the panel.
  const pick = document.createElement('button');
  pick.type = 'button'; pick.className = 'bpick'; pick.setAttribute('aria-controls', 'bgames'); pick.setAttribute('aria-expanded', 'false');
  const pic = document.createElement('span'); pic.className = 'bppic';
  const name = document.createElement('span'); name.className = 'bpname';
  const more = document.createElement('span'); more.className = 'bpmore';
  more.innerHTML = 'ALL GAMES<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  pick.append(pic, name, more);
  const shut = document.createElement('button');
  shut.type = 'button'; shut.className = 'bpclose'; shut.setAttribute('aria-label', 'Close the list of games'); shut.textContent = '✕';
  const dim = document.createElement('div'); dim.className = 'bpdim'; dim.hidden = true;
  games.before(pick);
  boards.append(dim, shut);

  let open = false;
  function setOpen(on) {
    on = !!on && phone.matches;
    if (on === open) return;
    open = on;
    boards.classList.toggle('picking', on);
    document.documentElement.classList.toggle('bp-open', on);
    pick.setAttribute('aria-expanded', String(on));
    dim.hidden = !on;
    fit();
    if (on) {
      clear();
      const cur = tabs.querySelector('[aria-pressed="true"]') || tabs.firstElementChild;
      if (cur) { cur.scrollIntoView({ block: 'center' }); cur.focus({ preventScroll: true }); }
      if (window.track) window.track('board_picker', {});
    } else if (!boards.hidden) pick.focus({ preventScroll: true });
  }
  pick.addEventListener('click', () => setOpen(!open));
  shut.addEventListener('click', () => setOpen(false));
  dim.addEventListener('click', () => setOpen(false));
  // A game was picked: js/arcade.js shows its board (its own click comes first), and the panel closes. On a computer all games come back.
  tabs.addEventListener('click', (e) => { if (!e.target.closest('button')) return; if (open) setOpen(false); else clear(); });
  document.addEventListener('keydown', (e) => { if (open && e.key === 'Escape') setOpen(false); });
  const reset = () => { setOpen(false); clear(); };
  if (phone.addEventListener) phone.addEventListener('change', reset);
  else phone.addListener(reset); // Safari before 14.
  // Leaving the Leaderboard (◀ FRONTPAGE, the sidebar, the browser's Back) closes the panel too, and ends the search.
  new MutationObserver(reset).observe(boards, { attributes: true, attributeFilter: ['hidden'] });
  // The keyboard of a phone lies over the panel: the list ends above it, so the last game can be reached.
  const view = window.visualViewport;
  function fit() { tabs.style.maxHeight = open && view ? Math.max(120, Math.floor(view.offsetTop + view.height - tabs.getBoundingClientRect().top)) + 'px' : ''; }
  if (view) ['resize', 'scroll'].forEach((what) => view.addEventListener(what, fit));

  /* ---------- The search bar ---------- */
  // Only letters and digits count, in lower case and without accents: "snapgrid" and "Snap-grid" both find SNAP GRID.
  const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '');
  const wordsOf = (s) => s.split(/[^\p{L}\p{N}]+/u).map(plain).filter(Boolean);
  let usual = []; // The game buttons in their usual order.

  // Where the typed letters are in a name, as [from, to], or null. Typed words may be in any order: "valley apex".
  function spots(name, typed) {
    let letters = ''; const at = []; // The letters of the name, and where in the name each of them is.
    for (let i = 0; i < name.length; i++) for (const c of plain(name[i])) { letters += c; at.push(i); }
    const find = (s) => { const i = letters.indexOf(s); return i < 0 ? null : [at[i], at[i + s.length - 1] + 1]; };
    const whole = find(plain(typed)), words = whole ? [whole] : wordsOf(typed).map(find);
    return words.every(Boolean) ? words : null;
  }
  // The names that are one slip away: a letter wrong, missing or too many, or two swapped round. Compared with each word of
  // a name, and with its start, so a half-typed name with a slip in it counts too.
  function closest(q) {
    if (q.length < 3) return [];
    const slips = '^(?:' + [...q].map((c, i) => { const a = q.slice(0, i), b = q.slice(i + 1); return a + '.?' + b + '|' + a + c + '.' + b + '|' + a + b.slice(0, 1) + c + b.slice(1); }).join('|') + ')';
    const word = new RegExp(slips + '$'), start = new RegExp(slips);
    return usual.filter((b) => start.test(plain(b.dataset.label)) || wordsOf(b.dataset.label).some((w) => word.test(w)));
  }

  // Writes the name on a button, with the typed letters lit up.
  function write(b, lit) {
    const el = b.querySelector('span'), name = b.dataset.label;
    let at = 0;
    el.textContent = '';
    lit.sort((x, y) => x[0] - y[0]).forEach(([from, to]) => {
      if (from < at) return;
      const mark = document.createElement('mark');
      mark.textContent = name.slice(from, to);
      el.append(name.slice(at, from), mark); at = to;
    });
    el.append(name.slice(at));
  }

  function find() {
    const typed = box.value.trim(), q = plain(typed), focus = document.activeElement;
    // On a computer the room of all the buttons is kept while you search, so the board under them doesn't jump up and down.
    games.style.minHeight = typed && !phone.matches ? games.style.minHeight || games.offsetHeight + 'px' : '';
    let found = usual.map((b) => ({ b, lit: !typed ? [] : q && spots(b.dataset.label, typed) })).filter((m) => m.lit);
    const sure = !!found.length || !usual.length, back = (m) => Math.min(...m.lit.map((s) => s[0])); // back: how far back in the name it is.
    if (!sure) found = closest(q).map((b) => ({ b, lit: [] }));
    else if (typed) found.sort((x, y) => back(x) - back(y)); // In the same place: the usual order.
    usual.forEach((b) => { b.hidden = true; });
    found.forEach(({ b, lit }) => { b.hidden = false; write(b, lit); });
    tabs.append(...found.map((m) => m.b)); // Really moved, so the Tab key goes through them in the same order.
    if (tabs.contains(focus)) focus.focus({ preventScroll: true });
    none.hidden = sure;
    none.querySelector('b').textContent = typed; none.querySelector('span').hidden = !found.length;
    if (typed) tabs.scrollTop = 0;
  }
  function clear() { if (box.value) { box.value = ''; find(); } }
  box.addEventListener('input', find);
  box.addEventListener('keydown', (e) => {
    if (e.isComposing || !box.value.trim()) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); clear(); } // The panel stays open.
    const first = e.key === 'Enter' && tabs.querySelector('button:not([hidden])');
    if (first) { e.preventDefault(); first.click(); }
  });

  // Each game button gets its picture, and the big button shows the game that is picked.
  function paint() {
    tabs.querySelectorAll('button:not([data-label])').forEach((b) => {
      const c = cardFor(b.dataset.tab), name = document.createElement('span');
      name.textContent = b.dataset.label = b.textContent;
      b.replaceChildren(...(c && c.querySelector('svg') ? [art(c)] : []), name);
      usual.push(b);
    });
    const on = tabs.querySelector('[aria-pressed="true"]');
    if (!on || on.dataset.tab === pick.dataset.tab) return;
    pick.dataset.tab = on.dataset.tab;
    const c = cardFor(on.dataset.tab);
    pic.replaceChildren(...(c && c.querySelector('svg') ? [art(c)] : []));
    name.textContent = on.dataset.label;
    pick.setAttribute('aria-label', 'Showing the board of ' + on.dataset.label + '. Pick another game');
  }
  new MutationObserver(paint).observe(tabs, { childList: true, attributes: true, subtree: true, attributeFilter: ['aria-pressed'] });
  paint();
})();
