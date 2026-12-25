/* The past week on Word Ladder's page (games/ladder.html): the ladder of each of the last 7 days with one shortest answer.
   The ladders come from the game itself (js/games/ladder.js), so nothing here has to be changed from day to day.
   Today's answer is never here: the list starts at yesterday, by the player's own date, like the Daily Challenge. */
(() => {
  const box = document.getElementById('ldays'), A = window.Arcade;
  if (!box || !A || !A.load) return;
  const DAYS = 7;
  const make = (tag, text, cls) => { const el = document.createElement(tag); if (text) el.textContent = text; if (cls) el.className = cls; return el; };
  const before = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
  const nice = (day) => new Date(day + 'T12:00:00Z').toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  let shown = '';

  function row(g, day, first) {
    const p = g.daily(day), way = g.answer(day), el = make('details', '', 'lday');
    el.open = first; // Yesterday's answer is open, the older ones open with a tap.
    const head = make('summary');
    head.append(make('b', p.start.toUpperCase() + ' to ' + p.target.toUpperCase()), ' ', make('span', (first ? 'Yesterday, ' : '') + nice(day) + ' · ' + p.par + ' steps'));
    const list = make('ol');
    way.forEach((w, i) => {
      const li = make('li');
      [...w.toUpperCase()].forEach((ch, k) => li.append(i && way[i - 1][k] !== w[k] ? make('b', ch) : ch)); // The new letter stands out.
      list.append(li);
    });
    el.append(head, list);
    return el;
  }

  function paint() {
    const day = A.today();
    if (day === shown) return;
    shown = day;
    A.load('ladder').then((g) => {
      if (shown !== day) return;
      box.textContent = ''; box.style.minHeight = '';
      for (let n = 1; n <= DAYS; n++) box.append(row(g, before(day, n), n === 1));
    }).catch(() => { shown = ''; box.textContent = ''; box.style.minHeight = '0'; box.append(make('p', 'Could not load the old ladders. Check your connection.', 'muted')); });
  }

  paint();
  // The page can stay open past midnight.
  setInterval(() => { if (!document.hidden) paint(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) paint(); });
})();
