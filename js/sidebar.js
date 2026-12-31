/* The sidebar on the left of every page (_includes/nav.html, css/sidebar.css).
   - Phones: the MENU button slides it in; tapping outside it, a link in it or Esc closes it again.
   - Remembers the games played on this device, newest first ("arcade:recent"), for Recently played.
   - Front page: a category link (href="#sports", data-cat="sports") shows only the game cards whose data-cats has
     that name (_includes/cards.html), under a heading. The address becomes jurtu.com/#sports, so it can be shared, and
     the browser's Back button goes back to all games. Typing in the search box searches all games again.
     #recent and #new work the same way, from this device's played games and the cards' data-new date.
   - Other pages link to the front page with #sports, #leaderboard, #badges, #random, #search, #daily or #tv,
     and this file does the rest when the front page opens. */
(() => {
  const side = document.getElementById('side');
  if (!side) return;
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const btn = $('sidebtn'), dim = $('sidedim');
  const phone = matchMedia('(max-width: 759px)');
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Phones: open and close ---------- */
  function setOpen(on) {
    root.classList.toggle('side-open', on);
    if (btn) btn.setAttribute('aria-expanded', on ? 'true' : 'false');
    if (dim) dim.hidden = !on;
    if (on) { const first = side.querySelector('a.on') || side.querySelector('a[data-side]'); if (first) first.focus({ preventScroll: true }); }
  }
  const isOpen = () => root.classList.contains('side-open');
  if (btn) btn.addEventListener('click', () => setOpen(!isOpen()));
  if (dim) dim.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) { setOpen(false); if (btn) btn.focus(); } });
  // A link that keeps the focus would keep the slim bar of a wide screen open.
  const unphone = () => { if (!phone.matches && isOpen()) { setOpen(false); if (side.contains(document.activeElement)) document.activeElement.blur(); } };
  if (phone.addEventListener) phone.addEventListener('change', unphone); else if (phone.addListener) phone.addListener(unphone);

  /* ---------- Recently played ---------- */
  const RECENT = 'arcade:recent';
  const recent = () => { try { const v = JSON.parse(localStorage.getItem(RECENT)); return Array.isArray(v) ? v.filter((g) => typeof g === 'string') : null; } catch (e) { return null; } };
  function played(gid) {
    if (!gid) return;
    const list = [gid, ...(recent() || []).filter((g) => g !== gid)].slice(0, 12);
    try { localStorage.setItem(RECENT, JSON.stringify(list)); } catch (e) {}
  }
  // A game card, a Play next card or a Most liked card: noted the moment it is tapped (Wingsuit leaves the page at once).
  // Taps that don't open the game (the thumbs up, holding a card to see its preview) are stopped before they get here.
  document.addEventListener('click', (e) => { const c = e.target.closest && e.target.closest('[data-game]'); if (c) played(c.dataset.game); });
  // Every game that opens, also from a friend's challenge link or the Random button (not the Daily Challenge).
  // The page's scripts all run before DOMContentLoaded (they are "defer"), so js/arcade.js is ready by then.
  const ready = (fn) => { if (document.readyState === 'complete') fn(); else document.addEventListener('DOMContentLoaded', fn); };
  ready(() => { if (window.Arcade && window.Arcade.on) window.Arcade.on('open', (d) => { if (d && d.id && !d.daily) played(d.id); }); });

  /* ---------- Which link is lit ---------- */
  const links = () => [...side.querySelectorAll('a[data-side]'), ...document.querySelectorAll('#chips a')];
  const mark = (key) => links().forEach((a) => {
    const on = a.dataset.side === key;
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  // On the other pages, the link to the page you are on (Game guides, What's new, About, Contact).
  const clean = (p) => p.replace(/index\.html$/, '');
  side.querySelectorAll('a:not([data-side])').forEach((a) => {
    if (a.classList.contains('side-logo')) return;
    if (clean(a.pathname) === clean(location.pathname) && !a.hash) { a.classList.add('on'); a.setAttribute('aria-current', 'page'); }
  });

  /* ---------- Jurtu Rivals ---------- */
  // Rivals needs its part of the leaderboard server (leaderboard/worker.js), and that is put online by hand, after the site. So the
  // link in the menu, the box on the front page and everything else with data-rivals are hidden (css/sidebar.css) until the server
  // says yes. A device asks at every page until then, and never again after that.
  const there = () => root.classList.add('has-rivals');
  let known = false; try { known = !!localStorage.getItem('arcade:rivals-on'); } catch (e) {}
  if (known) there();
  else fetch((/(^|\.)jurtu\.com$/.test(location.hostname) ? 'https://pocketarcade.net' : '') + '/api/rivals', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : {})).then((d) => { if (!d.ok) return; there(); localStorage.setItem('arcade:rivals-on', '1'); }).catch(() => {});

  const menu = $('menu'), home = $('home');
  const front = !!(menu && home);
  // Every link closes the sidebar on a phone. On other pages the links simply go to the front page.
  side.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a) return;
    // On a tablet or small laptop the slim bar stays open while a link in it has the focus, so a click lets go of it.
    if (phone.matches) setOpen(false); else if (e.detail) a.blur(); // e.detail is 0 for the keyboard, which keeps its place.
    if (front) go(a, e);
  });
  if (!front) return;

  /* ---------- Front page ---------- */
  const head = $('cathead'), none = $('catnone'), box = $('gsearch'), chips = $('chips');
  const boards = $('boards'), profile = $('profile');
  const today = new Date().toISOString().slice(0, 10); // The same day js/popular.js uses for data-new.
  const cats = () => [...side.querySelectorAll('a[data-cat]')];
  const catLink = (key) => cats().find((a) => a.dataset.cat === key);
  const cards = () => [...menu.querySelectorAll('.card[data-game]')];
  let current = '';

  // The test for each kind of list: is this card (or box) in it? For Recently played also its place in the list.
  function picker(key) {
    if (key === 'all') return (el) => !!el.dataset.game; // Every card, and none of the other boxes.
    if (key === 'new') {
      // With nothing marked new right now, the 4 games that were new most recently.
      const dated = cards().map((c) => c.dataset.new).filter(Boolean).sort().reverse();
      const from = dated.length && dated[0] < today ? dated[Math.min(3, dated.length - 1)] : today;
      return (el) => !!(el.dataset.new && el.dataset.new >= from);
    }
    if (key === 'recent') {
      // Before this list existed, the games with a saved best score count as played.
      let list = recent();
      if (!list || !list.length) list = cards().map((c) => c.dataset.game).filter((g) => { try { return localStorage.getItem('arcade:' + g) !== null; } catch (e) { return false; } });
      const at = (el) => list.indexOf(el.dataset.game);
      return Object.assign((el) => !!el.dataset.game && at(el) >= 0, { order: at });
    }
    return (el) => (el.dataset.cats || '').split(' ').includes(key);
  }

  // Show one list (key) or, with key '', every game again.
  function show(key) {
    const def = key ? catLink(key) : null;
    if (!def) key = '';
    current = key;
    home.classList.toggle('browsing', !!key);
    const test = key ? picker(key) : null;
    let n = 0;
    cards().forEach((c) => {
      const hit = !test || test(c);
      c.classList.toggle('out', !hit);
      c.style.order = test && test.order && hit ? String(test.order(c)) : '';
      if (hit) n++;
    });
    home.querySelectorAll(':scope > [data-cats]').forEach((el) => el.classList.toggle('incat', !!test && test(el)));
    head.hidden = !key;
    none.hidden = !key || n > 0;
    if (key) {
      $('catname').textContent = def.dataset.title || def.textContent.trim();
      const line = $('catline');
      line.textContent = '';
      if (n) { const b = document.createElement('b'); b.textContent = n + (n === 1 ? ' game' : ' games'); line.append(b, ' · '); }
      line.append(def.dataset.blurb || '');
      none.textContent = def.dataset.empty || 'No games here yet.';
    }
    markNow();
  }
  function markNow() {
    mark(boards && !boards.hidden ? 'leaderboard' : profile && !profile.hidden ? 'badges' : current || 'home');
    // The lit category button slides into the middle of its row, so a phone shows which one is picked.
    const chip = chips && chips.querySelector('a.on');
    if (chip && chips.scrollWidth > chips.clientWidth) chips.scrollLeft = chip.offsetLeft - chips.offsetLeft - (chips.clientWidth - chip.offsetWidth) / 2;
  }
  [boards, profile].forEach((el) => { if (el) new MutationObserver(markNow).observe(el, { attributes: true, attributeFilter: ['hidden'] }); });

  const scrollTo = (el, how) => {
    if (!el) return;
    if (how !== 'load') { el.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' }); return; }
    // Opened from a link (jurtu.com/#sports): the rows of games above are still being put in,
    // so wait until the page has loaded, then jump there. Not if the player has scrolled by then.
    const y0 = window.scrollY;
    const jump = () => setTimeout(() => { if (Math.abs(window.scrollY - y0) < 4) el.scrollIntoView({ block: 'start' }); }, 60);
    if (document.readyState === 'complete') jump(); else window.addEventListener('load', jump, { once: true });
  };
  // Back from the Leaderboard or My badges screen to the games.
  function toGames() {
    if (boards && !boards.hidden) $('bback').click();
    if (profile && !profile.hidden) $('pback').click();
  }
  function clearSearch() {
    if (box && box.value) { box.value = ''; box.dispatchEvent(new Event('input')); }
  }
  const plain = () => location.pathname.replace(/^\/{2,}/, '/') + location.search; // '//games' would be read as the name of another site.
  const hashKey = (h) => { try { return decodeURIComponent(h.slice(1)); } catch (e) { return ''; } };
  const track = (item) => { if (window.track) window.track('sidebar', { item }); };

  // What a #name in the address does. Lists stay in the address; the rest happen once and the #name goes away.
  function act(key, how) {
    const once = () => { if (location.hash) history.replaceState(history.state, '', plain()); };
    if (key === 'leaderboard' || key === 'badges' || key === 'random') {
      once(); toGames(); show('');
      const b = $(key === 'leaderboard' ? 'lbopen' : key === 'badges' ? 'profopen' : 'random');
      if (b) b.click();
      return;
    }
    if (key === 'search') {
      once(); toGames(); show(''); clearSearch();
      if (box) { scrollTo(box.closest('.gsearch') || box, how); box.focus({ preventScroll: true }); }
      return;
    }
    toGames();
    if (how !== 'back') clearSearch(); // Home, Daily and TV are hidden while searching. Closing a game ('back') keeps the search.
    const search = box && box.closest('.gsearch');
    if (catLink(key)) {
      // The search box, the category buttons and the heading come to the top, with the games right under them.
      clearSearch(); show(key);
      if (how !== 'back') scrollTo(search || head, how);
      return;
    }
    show('');
    const el = key && document.getElementById(key); // #daily, #tv, #faq...
    if (el && how !== 'back') scrollTo(el, how);
    else if (!key && how === 'all') scrollTo(search);
    else if (!key && how === 'click') window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
  }

  // A click on a sidebar link, a category button or ◀ HOME on the front page.
  // how: 'all' for the category buttons and ◀ HOME, which stay by the games instead of going up to the top.
  function go(a, e, how) {
    const url = new URL(a.href, location.href);
    if (url.pathname !== location.pathname || (e && (e.ctrlKey || e.metaKey || e.shiftKey))) return; // Another page (Game guides, About...) or a new tab: the browser goes there.
    e.preventDefault();
    const key = hashKey(url.hash);
    track(key || 'home');
    if (catLink(key)) {
      if (location.hash !== url.hash) history.pushState(null, '', plain() + url.hash);
    } else if (location.hash && (!key || $(key))) history.pushState(null, '', plain()); // Also for a part of the front page, like Jurtu TV: the list is closed then.
    act(key, how || 'click');
  }

  // The category buttons above the cards, made from the sidebar's categories (with their icons).
  if (chips) {
    cats().forEach((c) => {
      const a = document.createElement('a');
      a.href = c.getAttribute('href'); a.dataset.side = c.dataset.side;
      const svg = c.querySelector('svg'); if (svg) a.append(svg.cloneNode(true));
      a.append(c.querySelector('span') ? c.querySelector('span').textContent : c.textContent);
      chips.append(a);
    });
    chips.addEventListener('click', (e) => { const a = e.target.closest('a'); if (a) go(a, e, 'all'); });
  }
  $('catall').addEventListener('click', (e) => go(e.currentTarget, e, 'all'));
  // The "All" links of the rows of games on the front page (js/shelves.js), and any other link marked data-go.
  home.addEventListener('click', (e) => { const a = e.target.closest('a[data-go]'); if (a) go(a, e); });
  // Searching looks through every game, so a picked category lets go.
  if (box) box.addEventListener('input', () => { if (current && box.value) { history.replaceState(history.state, '', plain()); show(''); } });
  // The browser's Back and Forward buttons move between the categories.
  const talkStep = (e) => { const t = window.JurtuTalk; return !!(t && t.box && t.box.back(e)); }; // Only the chat window (js/talk-box.js) was closed.
  window.addEventListener('popstate', (e) => { if (!talkStep(e)) act(hashKey(location.hash), 'back'); });
  window.addEventListener('hashchange', () => { const key = hashKey(location.hash); if (key !== current) act(key, 'back'); });

  // When the page opens: after js/arcade.js and js/popular.js have set up the cards.
  ready(() => {
    const key = hashKey(location.hash);
    if (key && key !== 'play') act(key, 'load'); else markNow();
  });
})();
