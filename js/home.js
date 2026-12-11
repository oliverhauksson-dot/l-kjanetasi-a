/* jurtu.com front page: the spiral behind the page, the neon jurtu.com, featured game, game grid (categories, search, favourites), recently played
   and the top players box. Styles in css/home.css.
   Every game comes from its card in _includes/cards.html (name, description, leaderboard settings) plus its line in
   js/game-data.js (categories, picture, release day), so a new game shows up here by itself.
   Games open the same way as before: full screen on top of the front page (Arcade.play). Every game link is also a real
   link to the game's own page (games/<id>.html), for search engines and for opening a game in a new tab. */
(() => {
  /* ---------- The spiral of light behind the whole page (js/line-spiral.js) and the glowing jurtu.com on the first screen (js/neon-logo.js) ---------- */
  // Both start once the page is idle, so they never hold up the games. Without WebGL 2 the plain word and a soft blue
  // glow show instead. Phones draw both at 30 frames a second and the spiral at a lower resolution; with Data Saver on
  // there is no spiral and the word doesn't wander. The spiral stops while a game is open (css/site.css hides it), the
  // word while it is scrolled away.
  const neon = document.getElementById('neon');
  const wave = document.getElementById('wave');
  const hero = document.getElementById('top');
  const homeEl = document.getElementById('home');
  const phone = matchMedia('(pointer: coarse)').matches;
  let spiral = null;
  if (neon && window.NeonLogo) {
    const start = () => {
      const saver = !!(navigator.connection && navigator.connection.saveData);
      let logo = null;
      try {
        logo = window.NeonLogo(neon, {
          text: 'jurtu.com',
          fontFamily: '"Archivo", ui-sans-serif, system-ui, sans-serif',
          fontWeight: 600,
          scale: innerWidth < 640 ? 0.92 : 0.8, // on a phone the word is as wide as it can be
          baseColor: '#A598FF', // jurtu violet, lit, where it isn't hot
          colors: ['#ffd1f3', '#f080dc', '#c45cf0', '#a6f3fa', '#72d8f7', '#5aaef0', '#3d3fbf', '#120e26'], // rim to core
          heat: 0.5, radius: 1.5, softness: 0.18, swell: 0.1, speed: 2,
          idle: saver ? 'none' : 'drift',
          dpr: phone ? 1.5 : 2,
          fps: phone ? 30 : 0,
          onReady: () => neon.classList.add('on'),
        });
      } catch (e) { logo = null; }
      if (!logo) neon.classList.add('off');
      // The spiral: a tunnel of light lines with the settings of the React Bits example, its centre behind the word.
      if (!logo || !wave || !hero || !wave.hasAttribute('data-spiral') || saver || !window.LineSpiral) return;
      try {
        spiral = window.LineSpiral(wave, {
          colors: ['#f2f5ff', '#7fb2ff', '#2f6bff'],
          lines: 5, layers: 3, twist: 1, speed: 1, spin: 0.2, streaks: 0.6, glow: 0.6,
          mouseInteraction: true, clickBurst: true,
          centerY: waveCentre() || 0.42,
          dpr: phone ? 1 : Math.min(window.devicePixelRatio || 1, 1.5),
          fps: phone ? 30 : 0,
          maxPixels: phone ? 700000 : 2400000,
        });
      } catch (e) { spiral = null; }
      if (spiral) requestAnimationFrame(() => { wave.classList.add('on'); paintWave(); });
    };
    if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 1200 });
    else setTimeout(start, 300);
  }

  // Where the middle of the spiral goes: behind the glowing word, as a share of the window's height. While a game or
  // another view covers the first screen there is nothing to measure (0), and the spiral keeps the place it has.
  function waveCentre() {
    if (!neon || !hero || !wave || !neon.offsetHeight) return 0;
    const top = hero.getBoundingClientRect().top, word = neon.getBoundingClientRect();
    const middle = (word.top - top + word.height / 2) / (wave.clientHeight || window.innerHeight);
    return Math.min(0.6, Math.max(0.25, middle || 0.42));
  }

  // The shade over the spiral: none on the first screen, then it comes in as the games scroll up, so the words on top
  // stay easy to read (css/site.css .wave, --wave-dim). On the leaderboard and profile it is always on. Behind the shade
  // the spiral is only a backdrop, so it is drawn a little less often and less sharp there, which saves battery.
  let waveTick = false, waveLow = null, waveStill = null, waveSized = false;
  function paintWave() {
    waveTick = false;
    if (!wave || !hero) return;
    const onHome = homeEl && !homeEl.hidden;
    const h = hero.offsetHeight || window.innerHeight;
    const t = onHome ? Math.min(1, Math.max(0, (window.scrollY - h * 0.12) / (h * 0.62))) : 1;
    wave.style.setProperty('--wave-dim', (t * (onHome ? 0.66 : 0.7)).toFixed(3));
    if (!spiral) return;
    // After the window changed size (a phone turned on its side), the middle goes behind the word again.
    if (!waveSized) { const centre = waveCentre(); if (centre) { waveSized = true; spiral.set({ centerY: centre }); } }
    // Two marks instead of one, so a page that rests near the mark doesn't switch back and forth.
    const low = waveLow ? t > 0.45 : t > 0.7;
    if (low !== waveLow) {
      waveLow = low;
      spiral.set(low ? { fps: phone ? 24 : 30, scale: phone ? 0.75 : 0.8 } : { fps: phone ? 30 : 0, scale: 1 });
    }
    // The sign-in box blurs the page behind it: a spiral that stands still is blurred once, not on every frame.
    const still = !!document.getElementById('signin-pop');
    if (still !== waveStill) { waveStill = still; spiral.set({ paused: still }); }
  }
  if (wave && hero) {
    const later = () => { if (!waveTick) { waveTick = true; requestAnimationFrame(paintWave); } };
    addEventListener('scroll', later, { passive: true });
    addEventListener('resize', () => { waveSized = false; later(); }, { passive: true });
    new MutationObserver(later).observe(document.getElementById('main') || document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
    new MutationObserver(later).observe(document.body, { childList: true }); // the sign-in box comes and goes
    paintWave();
  }

  const A = window.Arcade, J = window.Jurtu || {};
  const grid = document.getElementById('grid');
  if (!A || !grid || !J.info || !J.lib || !J.search) return;
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const svg = (html, cls) => { const t = document.createElement('template'); t.innerHTML = html.trim(); const s = t.content.firstChild; if (cls) s.setAttribute('class', cls); return s; };
  const ICON = {
    play: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M6 4.2v11.6a.8.8 0 0 0 1.2.7l9.3-5.8a.8.8 0 0 0 0-1.4L7.2 3.5A.8.8 0 0 0 6 4.2z"/></svg>',
    heart: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M10 16.5s-6.5-3.9-6.5-8.6A3.6 3.6 0 0 1 10 5.7a3.6 3.6 0 0 1 6.5 2.2c0 4.7-6.5 8.6-6.5 8.6z"/></svg>',
    search: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="m13.2 13.2 3.3 3.3"/></svg>',
  };

  /* ---------- The games ---------- */
  const today = A.today();
  const games = A.cards().map((c, i) => {
    const id = c.dataset.game, info = J.info(id), best = c.querySelector('[data-best]');
    return {
      id, i, card: c, info,
      name: c.querySelector('h2').textContent.trim(),
      desc: (c.querySelector('p') || {}).textContent || '',
      color: c.style.getPropertyValue('--c'),
      isNew: !!(c.dataset.new && c.dataset.new >= today),
      board: !('noboard' in c.dataset) && !c.dataset.boards, // One plain all-time top 10 (not one per track).
      bestKey: best ? best.dataset.best : id,
      cats: info.cats, added: info.added, thumb: info.thumb,
      href: 'games/' + id + '.html',
    };
  });
  const byId = new Map(games.map((g) => [g.id, g]));
  const plays = () => { try { return (JSON.parse(localStorage.getItem('arcade:plays') || 'null') || {}).plays || {}; } catch (e) { return {}; } };
  // Most played first, the same order the old front page used (js/popular.js): brand-new games pinned at the top.
  function popular() {
    const p = plays(), n = (g) => Number(p[g.id]) || 0;
    return games.slice().sort((a, b) => (b.isNew - a.isNew) || (n(b) - n(a)) || (a.i - b.i));
  }
  // A score the way the game shows it (lap times, places), with thousands written as 12,340.
  const show = (gid, v) => { const s = A.fmt(gid, v); return /^\d{4,}$/.test(s) ? Number(s).toLocaleString('en') : s; };
  const bestText = (g) => { const v = A.store.get(g.bestKey); return v === null || v === undefined ? '' : show(g.bestKey, v); };

  // A game's picture: its screenshot, or (a new game without one yet) the little pixel picture from its card.
  function picture(g, cls, big) {
    const box = el('span', cls);
    if (g.thumb) {
      const img = new Image();
      img.src = big || g.thumb; img.alt = ''; img.decoding = 'async'; img.loading = 'lazy';
      img.width = big ? 1280 : 640; img.height = big ? 960 : 480;
      img.addEventListener('error', () => { box.classList.add('art'); img.replaceWith(g.card.querySelector('svg').cloneNode(true)); }, { once: true });
      box.appendChild(img);
    } else {
      box.classList.add('art'); box.style.setProperty('--c', g.color);
      box.appendChild(g.card.querySelector('svg').cloneNode(true));
    }
    return box;
  }
  function playLink(g, cls, label) {
    const a = el('a', cls); a.href = g.href; a.dataset.play = g.id;
    if (label) a.setAttribute('aria-label', label);
    return a;
  }

  /* ---------- Opening a game ---------- */
  let back = null; // Where to scroll back to, and what to focus, when the game is closed.
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-play]');
    if (!a || e.defaultPrevented) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; // A new tab opens the game's own page.
    e.preventDefault();
    const g = byId.get(a.dataset.play); if (!g) return;
    back = { y: window.scrollY, focus: a.tabIndex === -1 ? null : a };
    if (window.track) window.track('open_from', { game_name: g.id, place: a.dataset.place || 'grid' });
    A.play(g.id);
  });
  // Start downloading a game as soon as the player shows interest in it.
  const warmed = new Set();
  const warm = (e) => { const a = e.target.closest && e.target.closest('a[data-play]'); if (a && !warmed.has(a.dataset.play)) { warmed.add(a.dataset.play); A.warm(a.dataset.play); } };
  ['pointerover', 'focusin'].forEach((t) => document.addEventListener(t, warm));
  document.addEventListener('touchstart', warm, { passive: true });

  /* ---------- Favourite buttons ---------- */
  function favButton(g) {
    const b = el('button', 'fav'); b.type = 'button'; b.dataset.fav = g.id;
    b.appendChild(svg(ICON.heart)); paintFav(b);
    return b;
  }
  function paintFav(b) {
    const g = byId.get(b.dataset.fav), on = J.lib.isFav(g.id);
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', (on ? 'Remove ' : 'Add ') + g.name + (on ? ' from' : ' to') + ' favourites');
    b.title = on ? 'In your favourites' : 'Add to favourites';
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-fav]');
    if (!b) return;
    e.preventDefault();
    J.lib.toggleFav(b.dataset.fav);
  });

  /* ---------- Featured game ---------- */
  function paintFeatured() {
    const box = $('#featured'), F = J.FEATURED || {};
    const g = byId.get(F.id) || popular()[0];
    if (!box || !g) return;
    const card = el('article', 'fcard');
    const pic = playLink(g, 'fimg'); pic.tabIndex = -1; pic.setAttribute('aria-hidden', 'true'); pic.dataset.place = 'featured';
    const img = picture(g, '', g.id === F.id ? F.image : '').firstChild; img.loading = 'eager';
    pic.appendChild(img.tagName === 'IMG' ? img : picture(g, 'gthumb art'));
    const bodyEl = el('div', 'fbody');
    const badge = el('span', 'pill', 'Featured');
    const h = el('h2', '', g.name);
    const text = el('p', '', g.id === F.id && F.text ? F.text : g.desc);
    bodyEl.append(badge, el('p', 'fcat', g.cats.join(', ')), h, text);
    if (g.id === F.id && Array.isArray(F.tags) && F.tags.length) {
      const tags = el('ul', 'ftags'); tags.setAttribute('aria-label', 'Highlights');
      F.tags.forEach((t) => tags.appendChild(el('li', '', t)));
      bodyEl.appendChild(tags);
    }
    const cta = el('div', 'fcta');
    const play = playLink(g, 'btn btn-primary'); play.dataset.place = 'featured'; play.append(svg(ICON.play), 'Play now');
    const how = el('a', 'btn btn-secondary', 'How to play'); how.href = g.href;
    cta.append(play, how, favButton(g));
    bodyEl.appendChild(cta);
    card.append(pic, bodyEl);
    box.replaceChildren(card); box.hidden = false;
  }

  /* ---------- Recently played ---------- */
  function paintRecent() {
    const box = $('#recent'), row = $('#rrow'); if (!box) return;
    const list = J.lib.recent().map((id) => byId.get(id)).filter(Boolean).slice(0, 6);
    box.hidden = !list.length;
    row.textContent = '';
    list.forEach((g) => {
      const a = playLink(g, 'rcard', 'Play ' + g.name + ' again'); a.dataset.place = 'recent';
      const words = el('span'); const best = bestText(g);
      words.append(el('b', '', g.name), el('small', '', best ? 'Best ' + best : g.cats[0]));
      const goEl = el('span', 'rgo'); goEl.appendChild(svg(ICON.play));
      a.append(picture(g, 'rthumb'), words, goEl);
      row.appendChild(a);
    });
  }

  /* ---------- Game grid ---------- */
  const state = { cat: 'all', q: '', more: false };
  const cats = $('#cats'), empty = $('#gempty'), more = $('#gmore'), box = $('#gsearch'), head = $('#games-h'), sub = $('#gsub');
  const cardEls = new Map();
  function cardEl(g) {
    let c = cardEls.get(g.id);
    if (!c) {
      c = el('article', 'gcard'); c.dataset.id = g.id;
      const thumb = picture(g, 'gthumb'); const p = el('span', 'gplay'); p.appendChild(svg(ICON.play)); thumb.appendChild(p);
      const meta = el('div', 'gmeta'); meta.append(el('span', 'gcat', g.cats[0]), el('span', 'gbest'));
      const h = el('h3'); h.appendChild(playLink(g, '')).textContent = g.name;
      const bodyEl = el('div', 'gbody'); bodyEl.append(meta, h, el('p', '', g.desc));
      c.append(thumb, el('span', 'gbadge'), favButton(g), bodyEl);
      cardEls.set(g.id, c);
    }
    const badge = c.querySelector('.gbadge');
    badge.className = 'gbadge' + (g.isNew ? ' new' : ''); badge.textContent = '';
    if (g.isNew) badge.textContent = 'New';
    badge.hidden = !badge.textContent;
    const best = bestText(g), bestEl = c.querySelector('.gbest');
    bestEl.textContent = ''; if (best) { bestEl.append('Best '); bestEl.appendChild(el('b', '', best)); }
    return c;
  }
  const columns = () => (window.innerWidth > 1080 ? 4 : window.innerWidth > 640 ? 3 : 2);
  const limit = () => (columns() === 3 ? 9 : 8); // Two or three full rows.
  function matching(cat) {
    const ws = J.search.words(state.q), favs = J.lib.favs();
    return popular().filter((g) => (cat === 'all' || (cat === 'fav' ? favs.includes(g.id) : g.cats.includes(cat))) && (!ws.length || J.search.match(g, ws)));
  }
  function paintChips() {
    const counts = { all: games.length, fav: J.lib.favs().filter((id) => byId.has(id)).length };
    J.CATEGORIES.forEach((c) => { counts[c] = games.filter((g) => g.cats.includes(c)).length; });
    const want = ['all', 'fav'].concat(J.CATEGORIES.filter((c) => counts[c] > 0));
    if (cats.childElementCount !== want.length) {
      cats.textContent = '';
      want.forEach((c) => {
        const b = el('button', 'chip' + (c === 'fav' ? ' favchip' : '')); b.type = 'button'; b.dataset.cat = c;
        if (c === 'fav') b.appendChild(svg(ICON.heart));
        b.append(c === 'all' ? 'All games' : c === 'fav' ? 'Favourites' : c, ' ', el('small'));
        cats.appendChild(b);
      });
    }
    cats.querySelectorAll('.chip').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.cat === state.cat));
      b.querySelector('small').textContent = counts[b.dataset.cat];
    });
  }
  function emptyState(kind) {
    empty.textContent = '';
    const icon = el('span', 'eicon'); icon.appendChild(svg(kind === 'fav' ? ICON.heart : ICON.search));
    const btn = el('button', 'btn btn-secondary'); btn.type = 'button';
    if (kind === 'fav') {
      empty.append(icon, el('h3', '', 'No favourites yet'), el('p', '', 'Tap the heart on any game to keep it here, so your best games are always one tap away.'));
      btn.textContent = 'Browse all games'; btn.addEventListener('click', () => setCat('all'));
    } else {
      empty.append(icon, el('h3', '', 'No games match "' + state.q.trim() + '"'), el('p', '', state.cat === 'all' ? 'Try another word, or look through every game.' : 'Try another word, or search every category.'));
      btn.textContent = 'Clear search'; btn.addEventListener('click', () => { box.value = ''; state.q = ''; paintGrid(); box.focus(); });
    }
    empty.appendChild(btn);
  }
  function paintGrid() {
    const list = matching(state.cat);
    const short = state.cat === 'all' && !state.q.trim() && !state.more;
    const shown = short ? list.slice(0, limit()) : list;
    grid.replaceChildren(...shown.map((g) => cardEl(g)));
    more.hidden = !short || list.length <= shown.length;
    more.textContent = 'Show all ' + list.length + ' games';
    const name = state.cat === 'all' ? '' : state.cat === 'fav' ? 'Your favourites' : state.cat;
    head.textContent = state.q.trim() ? 'Search results' : name || (short ? 'Popular games' : 'All games');
    sub.textContent = state.q.trim() ? list.length + (list.length === 1 ? ' game' : ' games') + (name ? ' in ' + name : '')
      : short ? 'The most played games this month' : list.length + (list.length === 1 ? ' game' : ' games');
    empty.hidden = list.length > 0;
    if (!list.length) emptyState(state.cat === 'fav' && !state.q.trim() ? 'fav' : 'search');
    paintChips();
  }
  function setCat(c) { state.cat = c; state.more = false; paintGrid(); }
  cats.addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (b) setCat(b.dataset.cat); });
  more.addEventListener('click', () => {
    const at = limit(); state.more = true; paintGrid();
    const next = grid.children[at] && grid.children[at].querySelector('a[data-play]'); if (next) next.focus({ preventScroll: true });
  });
  box.addEventListener('input', () => { state.q = box.value; paintGrid(); });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && box.value) { box.value = ''; state.q = ''; paintGrid(); }
    if (e.key === 'Enter' && box.value.trim()) { // Enter opens the first game found.
      const first = grid.querySelector('a[data-play]');
      if (first) { e.preventDefault(); back = { y: window.scrollY, focus: box }; A.play(first.dataset.play); }
    }
  });
  let cols = columns();
  window.addEventListener('resize', () => { if (columns() !== cols) { cols = columns(); paintGrid(); } });

  /* ---------- Top players ---------- */
  const lbTabs = $('#lbptabs'), lbList = $('#lbplist'), lbMe = $('#lbpme');
  let lbGame = '', lbAsk = 0, lbStarted = false;
  function paintLbTabs() {
    // The most played games with one all-time top 10 (brand-new games are not pinned here: their boards are still short).
    const p = plays(), n = (g) => Number(p[g.id]) || 0;
    const pick = games.filter((g) => g.board).sort((a, b) => (n(b) - n(a)) || (a.i - b.i)).slice(0, 4);
    if (!lbGame || !pick.some((g) => g.id === lbGame)) lbGame = pick.length ? pick[0].id : '';
    lbTabs.textContent = '';
    pick.forEach((g) => {
      const b = el('button', 'chip', g.name); b.type = 'button'; b.dataset.id = g.id;
      b.setAttribute('aria-pressed', String(g.id === lbGame));
      b.addEventListener('click', () => { lbGame = g.id; lbTabs.querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); loadLb(); });
      lbTabs.appendChild(b);
    });
  }
  function row(rank, name, score, me) {
    const li = el('li', me ? 'me' : '');
    const ld = el('span', 'ld'); ld.setAttribute('aria-hidden', 'true');
    li.append(el('span', 'rk', String(rank)), el('span', 'nm', name), ld, el('span', 'sc', score));
    return li;
  }
  async function loadLb() {
    const ask = ++lbAsk, gid = lbGame;
    lbList.textContent = ''; lbMe.hidden = true;
    if (!gid) { lbList.appendChild(el('li')).appendChild(el('span', 'msg', 'No leaderboards yet.')); return; }
    for (let i = 0; i < 5; i++) { const li = el('li', 'skel'); li.setAttribute('aria-hidden', 'true'); li.append(el('span', 'rk', String(i + 1)), el('span', 'sk'), el('span'), el('span', 'sk')); li.lastChild.style.width = '56px'; lbList.appendChild(li); }
    const { data, error } = await A.scores(gid);
    if (ask !== lbAsk) return;
    lbList.textContent = '';
    if (error || !data || !Array.isArray(data.scores)) {
      lbList.appendChild(el('li')).appendChild(el('span', 'msg', 'The leaderboard is offline right now. Try again in a little while.'));
      return;
    }
    const me = A.player.get();
    if (!data.scores.length) lbList.appendChild(el('li')).appendChild(el('span', 'msg', 'No scores yet. Be the first on the board!'));
    data.scores.slice(0, 5).forEach((s, i) => lbList.appendChild(row(i + 1, s.name, show(gid, s.score), !!(data.me && data.me.rank === i + 1))));
    lbMe.textContent = ''; lbMe.hidden = false;
    if (data.me) {
      const left = el('span'); left.append('Your place: '); left.appendChild(el('b', '', '#' + data.me.rank.toLocaleString('en')));
      left.append(' of ' + (data.total || data.me.rank).toLocaleString('en'));
      const right = el('span'); right.append('Best '); right.appendChild(el('b', '', show(gid, data.me.score)));
      lbMe.append(left, right);
    } else if (me) {
      lbMe.append('No score on this board yet. ');
      const p = playLink(byId.get(gid), 'textlink', null); p.textContent = 'Play ' + byId.get(gid).name; p.dataset.place = 'top5';
      lbMe.appendChild(p);
    } else {
      lbMe.append('Sign in to see your own place. ');
      const b = el('button', 'textlink', 'Sign in'); b.type = 'button'; b.addEventListener('click', () => A.openProfile && A.openProfile());
      lbMe.appendChild(b);
    }
  }
  $('#lbpall').addEventListener('click', () => A.openBoards(lbGame || undefined));
  // The top 10 is only asked for once the box is near the screen, so the page itself loads as fast as it can.
  function startLb() { if (lbStarted) return; lbStarted = true; loadLb(); }
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((list) => { if (list.some((e) => e.isIntersecting)) { io.disconnect(); startLb(); } }, { rootMargin: '400px 0px' });
    io.observe($('#lbprev'));
  } else startLb();

  /* ---------- Keeping it all up to date ---------- */
  document.querySelectorAll('[data-count]').forEach((n) => { n.textContent = games.length; });
  J.lib.onChange((what) => {
    document.querySelectorAll('button[data-fav]').forEach(paintFav);
    if (what === 'favs') paintGrid(); else paintRecent();
  });
  // Back from a game (or the leaderboard): fresh best scores and recently played, and back to where the player was.
  A.on('home', () => {
    paintRecent(); paintGrid();
    if (back && !document.getElementById('home').hidden) {
      const b = back; back = null;
      window.scrollTo(0, b.y);
      if (b.focus && b.focus.isConnected) b.focus.focus({ preventScroll: true });
    }
  });
  A.on('who', () => { if (lbStarted) loadLb(); });
  // The first visit has no play counts yet: when they arrive, sort once more, unless the player is already busy here.
  document.addEventListener('arcade:plays', (e) => {
    if (!e.detail || !e.detail.first || state.q || state.cat !== 'all' || window.scrollY > 200) return;
    paintGrid(); paintLbTabs(); if (lbStarted) loadLb();
  });

  paintFeatured();
  paintRecent();
  paintLbTabs();
  paintGrid();
})();
