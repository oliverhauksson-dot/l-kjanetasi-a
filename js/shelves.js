/* The front page's rows of games, like the big game sites have, instead of one long list of every game:
   - Top 5 most played: the five games played most in the last 30 days (the counts js/popular.js gets from the
     leaderboard server and saves as "arcade:plays"), with their place 1 to 5.
   - A row for each kind of game in the sidebar (_includes/nav.html): Recently played and New games near the top,
     then Sports, Racing, Action... further down. Each row slides sideways and has an "All" link that shows that
     kind's whole list (js/sidebar.js). The order in each row is the most played first, as in the big list.
   - A row only shows when it has games in it (Recently played after a game has been played on this device).
   The big list of every card (#menu) is still on the page: it is where the games really are, so search, Random game,
   the Leaderboard, badges and the moving previews keep working with it. It shows for a search or a picked category.
   The tiles here open a game by clicking its card, so a game opens the same way from everywhere. */
(() => {
  const A = window.Arcade;
  const $ = (id) => document.getElementById(id);
  const home = $('home'), menu = $('menu'), side = $('side'), top = $('top5'), shelfA = $('shelvesA'), shelfB = $('shelvesB');
  if (!A || !home || !menu || !top || !shelfA || !shelfB) return;
  const TOP = 5;
  const today = new Date().toISOString().slice(0, 10); // The same day js/popular.js uses for data-new.
  const cards = () => [...menu.querySelectorAll('.card[data-game]')];
  const load = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const isNew = (c) => !!(c.dataset.new && c.dataset.new >= today);
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  let back = null; // The tile a game was opened from, to come back to it when the game closes.

  // A copy of a card's picture. Its gradients get new names, so the copy never borrows them from a card that is hidden.
  let copies = 0;
  function art(card) {
    const svg = card.querySelector('svg').cloneNode(true), tag = '-t' + (++copies);
    const ids = [...svg.querySelectorAll('[id]')].map((el) => { const old = el.id; el.id = old + tag; return old; });
    if (ids.length) {
      svg.querySelectorAll('*').forEach((el) => [...el.attributes].forEach((at) => {
        let v = at.value;
        ids.forEach((old) => { v = v.split('url(#' + old + ')').join('url(#' + old + tag + ')'); if (v === '#' + old) v = '#' + old + tag; });
        if (v !== at.value) el.setAttribute(at.name, v);
      }));
    }
    return svg;
  }

  // One tile: the picture and the name. A click on it is a click on the game's card.
  function tile(card, rank) {
    const gid = card.dataset.game, b = document.createElement('button');
    b.type = 'button'; b.className = 'tile'; b.dataset.for = gid;
    const pic = document.createElement('span'); pic.className = 'tpic'; pic.append(art(card));
    if (rank) { const r = document.createElement('i'); r.className = 'trank r' + rank; r.textContent = rank; pic.append(r); }
    else if (isNew(card)) { const n = document.createElement('i'); n.className = 'tnew'; n.textContent = 'NEW'; pic.append(n); }
    const name = document.createElement('span'); name.className = 'tname'; name.textContent = card.querySelector('h2').textContent;
    b.append(pic, name);
    b.addEventListener('click', () => {
      const row = b.closest('[data-row]')?.dataset.row || '';
      if (window.track) window.track('row_open', { game_name: gid, row });
      back = { row, gid };
      card.click();
    });
    // Start downloading the game as soon as the player shows interest in it (js/arcade.js listens on the card).
    const warm = () => card.dispatchEvent(new Event('pointerenter'));
    b.addEventListener('pointerenter', warm, { once: true });
    b.addEventListener('focus', warm, { once: true });
    return b;
  }

  // A row that goes on past the edge fades out there, so it is clear that it slides. also() hears every change.
  function edges(strip, also) {
    const paint = () => {
      const l = strip.scrollLeft > 4, r = strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 4;
      strip.classList.toggle('more-l', l); strip.classList.toggle('more-r', r);
      if (also) also(l, r);
    };
    strip.addEventListener('scroll', paint, { passive: true });
    addEventListener('resize', paint);
    requestAnimationFrame(paint);
  }

  // Arrows for a computer with a mouse: slide a row by most of its width.
  function arrows(strip) {
    const make = (dir, label) => {
      const a = document.createElement('button'); a.type = 'button'; a.className = 'sarr'; a.setAttribute('aria-label', label);
      a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + (dir < 0 ? 'm14.5 6-6 6 6 6' : 'm9.5 6 6 6-6 6') + '"/></svg>';
      a.addEventListener('click', () => strip.scrollBy({ left: dir * strip.clientWidth * 0.8, behavior: calm() ? 'auto' : 'smooth' }));
      return a;
    };
    const left = make(-1, 'Slide left'), right = make(1, 'Slide right');
    edges(strip, (l, r) => { left.disabled = !l; right.disabled = !r; left.hidden = right.hidden = !l && !r; });
    return [left, right];
  }

  // The games in one of the sidebar's lists.
  function members(key) {
    const all = cards();
    if (key === 'recent') {
      const list = load('arcade:recent');
      return Array.isArray(list) ? list.map((g) => all.find((c) => c.dataset.game === g)).filter(Boolean) : [];
    }
    if (key === 'new') return all.filter(isNew);
    return all.filter((c) => (c.dataset.cats || '').split(' ').includes(key));
  }

  function row(def) {
    const key = def.dataset.cat, games = members(key);
    if (!games.length) return null;
    const sec = document.createElement('section'); sec.className = 'shelf'; sec.dataset.row = key;
    const head = document.createElement('div'); head.className = 'shelf-h';
    const h = document.createElement('h2');
    const icon = def.querySelector('svg'); if (icon) h.append(icon.cloneNode(true));
    h.append(def.dataset.title || def.textContent.trim());
    const all = document.createElement('a'); all.className = 'shelf-all'; all.href = def.getAttribute('href'); all.dataset.go = '';
    all.textContent = 'All ' + games.length + ' ›';
    const strip = document.createElement('div'); strip.className = 'strip';
    games.forEach((c) => strip.append(tile(c)));
    head.append(h, ...arrows(strip), all);
    sec.append(head, strip);
    return sec;
  }

  function paintRows() {
    const defs = side ? [...side.querySelectorAll('a[data-cat]')] : [];
    const a = [], b = [];
    defs.forEach((def) => {
      const key = def.dataset.cat;
      if (key === 'all') return; // That is the big list itself.
      const r = row(def);
      if (r) (key === 'recent' || key === 'new' ? a : b).push(r);
    });
    shelfA.replaceChildren(...a);
    // At the end of the rows, the way to every game at once.
    const every = side && side.querySelector('a[data-cat="all"]');
    if (every) {
      const more = document.createElement('a'); more.className = 'shelf-more'; more.href = every.getAttribute('href'); more.dataset.go = '';
      more.textContent = 'See all ' + cards().length + ' games';
      b.push(more);
    }
    shelfB.replaceChildren(...b);
  }

  // Top 5: by the play counts. Before any have arrived, the games in the big list's order, without the new ones it puts first.
  let fromCounts = false;
  function paintTop() {
    const saved = load('arcade:plays'), plays = saved && saved.plays;
    const all = cards();
    let list;
    if (plays && typeof plays === 'object') {
      const n = (c) => Number(plays[c.dataset.game]) || 0;
      list = [...all].sort((x, y) => n(y) - n(x) || all.indexOf(x) - all.indexOf(y));
      fromCounts = true;
    } else list = all.filter((c) => !isNew(c)).concat(all.filter(isNew));
    strip.replaceChildren(...list.slice(0, TOP).map((c, i) => tile(c, i + 1)));
    top.hidden = false;
  }

  top.dataset.row = 'top5';
  const strip = top.querySelector('.strip');
  edges(strip); // On a phone the top 5 slides too.
  paintTop();
  paintRows();
  home.classList.add('has-shelves');
  // The first play counts on this device just came in: the top 5 and the rows are put right once. Later counts wait
  // for the next visit, so nothing moves under a finger (js/popular.js does the same with the big list).
  document.addEventListener('arcade-plays', () => {
    if (fromCounts) return;
    paintTop();
    setTimeout(paintRows, 0); // Once js/popular.js has put the big list in the new order.
  });
  // Back on the front page after a game: Recently played gets the game just played. (Only when it changed, so a row
  // the player has slid sideways isn't set back for nothing.)
  let lastRecent = localStorage.getItem('arcade:recent');
  if (A.on) A.on('home', () => {
    const now = localStorage.getItem('arcade:recent');
    if (now !== lastRecent) { lastRecent = now; paintRows(); }
    // Back from a game: the page goes to the tile it was opened from (in the same row), as it does to a card.
    const was = back; back = null;
    if (was) setTimeout(() => {
      if (home.hidden) return;
      const t = home.querySelector('[data-row="' + was.row + '"] .tile[data-for="' + was.gid + '"]');
      if (t && t.offsetParent) t.focus();
    }, 0);
  });
})();
