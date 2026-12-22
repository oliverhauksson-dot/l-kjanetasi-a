/* The Leaderboard on a phone: instead of a row of game buttons that slides sideways, one button shows the game whose
   board is up ("Snake", with its picture). Tapping it opens a side panel with every game, the way the sidebar menu
   opens, and tapping a game there shows its board and closes the panel. Esc, ✕ or a tap beside the panel closes it.
   - The panel IS the row of game buttons (#btabs, made by js/arcade.js), only laid out as a list on a phone, so a
     game button works the same everywhere. This file adds each game's picture to its button, the big button, and the
     opening and closing. Nothing else goes inside #btabs: js/arcade.js starts on its first button.
   - On a tablet or computer (760 px and wider) the buttons show as before, all of them in rows, and the big button
     stays hidden (css/arcade.css). */
(() => {
  const boards = document.getElementById('boards'), tabs = document.getElementById('btabs'), menu = document.getElementById('menu');
  if (!boards || !tabs || !menu) return;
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
  pick.type = 'button'; pick.className = 'bpick'; pick.setAttribute('aria-controls', 'btabs'); pick.setAttribute('aria-expanded', 'false');
  const pic = document.createElement('span'); pic.className = 'bppic';
  const name = document.createElement('span'); name.className = 'bpname';
  const more = document.createElement('span'); more.className = 'bpmore';
  more.innerHTML = 'ALL GAMES<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  pick.append(pic, name, more);
  const shut = document.createElement('button');
  shut.type = 'button'; shut.className = 'bpclose'; shut.setAttribute('aria-label', 'Close the list of games'); shut.textContent = '✕';
  const dim = document.createElement('div'); dim.className = 'bpdim'; dim.hidden = true;
  tabs.before(pick);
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
    if (on) {
      const cur = tabs.querySelector('[aria-pressed="true"]') || tabs.firstElementChild;
      if (cur) { cur.scrollIntoView({ block: 'center' }); cur.focus({ preventScroll: true }); }
      if (window.track) window.track('board_picker', {});
    } else if (!boards.hidden) pick.focus({ preventScroll: true });
  }
  pick.addEventListener('click', () => setOpen(!open));
  shut.addEventListener('click', () => setOpen(false));
  dim.addEventListener('click', () => setOpen(false));
  // A game was picked: js/arcade.js shows its board (its own click comes first), and the panel closes.
  tabs.addEventListener('click', (e) => { if (open && e.target.closest('button')) setOpen(false); });
  document.addEventListener('keydown', (e) => { if (open && e.key === 'Escape') setOpen(false); });
  if (phone.addEventListener) phone.addEventListener('change', () => setOpen(false));
  else phone.addListener(() => setOpen(false)); // Safari before 14.
  // Leaving the Leaderboard (◀ FRONTPAGE, the sidebar, the browser's Back) closes the panel too.
  new MutationObserver(() => { if (boards.hidden) setOpen(false); }).observe(boards, { attributes: true, attributeFilter: ['hidden'] });

  // Each game button gets its picture, and the big button shows the game that is picked.
  function paint() {
    tabs.querySelectorAll('button:not([data-label])').forEach((b) => {
      b.dataset.label = b.textContent;
      const c = cardFor(b.dataset.tab);
      if (c && c.querySelector('svg')) b.prepend(art(c));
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
