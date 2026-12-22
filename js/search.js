/* Game search on the front page: typing in the box shows every game whose NAME has what you typed in it ("y" shows
   Memory, Rhythm Jumper and Territory.io: every name with a y in it). Games with a word that starts with it come first
   ("po": Pong, Ping Pong, Police Chase, Pool). The words about each game don't count, so a search finds what it says.
   While searching, the top 5 and the rows of games step aside and the results show right under the box.
   It reads the cards straight from the page, so a new game card is searchable without changing this file. */
(() => {
  const box = document.getElementById('gsearch');
  const menu = document.getElementById('menu');
  const none = document.getElementById('gnone');
  if (!box || !menu) return;

  // Lower case, no accents, and only letters and digits, so "snap-grid", "Snap Grid" and "snapgrid" all match.
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

  const filter = () => {
    const words = norm(box.value).split(' ').filter(Boolean);
    let shown = 0;
    menu.querySelectorAll('[data-game]').forEach((card) => {
      const h = card.querySelector('h2');
      const name = norm(h ? h.textContent : card.dataset.game);
      const text = name + ' ' + name.replace(/ /g, ''); // "snap grid" and "snapgrid" both find Snap Grid.
      const hit = words.every((w) => text.includes(w));
      card.hidden = !hit;
      // A name that starts with the search (or has a word that does) comes first.
      const first = words.length && (' ' + name).includes(' ' + words[0]);
      if (words.length) card.style.order = hit ? (first ? '-1' : '0') : '';
      else if (card.dataset.searchOrder) card.style.order = ''; // The search was emptied: back to the usual order.
      if (words.length) card.dataset.searchOrder = '1'; else delete card.dataset.searchOrder;
      if (hit) shown++;
    });
    document.getElementById('home').classList.toggle('searching', words.length > 0);
    none.hidden = shown > 0;
    if (shown === 0) none.querySelector('b').textContent = box.value.trim();
  };

  box.addEventListener('input', filter);
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && box.value) { box.value = ''; filter(); }
    // Enter opens the first game that is still shown (the first one on the screen).
    if (e.key === 'Enter') {
      const shown = [...menu.querySelectorAll('[data-game]:not([hidden])')];
      const first = shown.find((c) => c.style.order === '-1') || shown[0];
      if (first && box.value.trim()) { e.preventDefault(); first.click(); }
    }
  });
  // Press "/" anywhere on the front page to jump to the search box.
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = document.activeElement;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (box.offsetParent === null) return; // The front page isn't showing.
    e.preventDefault(); box.focus();
  });
  // The browser can refill the box when you come back to the page, so filter once at the start.
  filter();
})();
