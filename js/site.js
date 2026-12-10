/* jurtu.com top bar, phone bottom bar and footer (the light look; styles in css/site.css).
   - Links and buttons with data-go="home | games | challenges | boards | profile" go there from anywhere on the front page.
   - The page in view (front page, leaderboard, profile or a game) is kept in <body data-view="...">, so the bars can
     mark where you are, and hide while a game is open.
   - The Sign in button turns into your name (and a round picture with your initials) once you have a leaderboard name.
   It loads after js/arcade.js and js/progress.js, and only uses what they offer (Arcade.openBoards, Arcade.openProfile, Arcade.player). */
(() => {
  const $ = (s) => document.querySelector(s), $$ = (s) => document.querySelectorAll(s);
  const A = window.Arcade || null;
  const body = document.body, bar = $('#topbar');
  if (!bar) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- Round picture from a player's name ---------- */
  const hue = (name) => { let h = 7; for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const initials = (name) => {
    const parts = String(name).trim().split(/[\s_-]+/).filter(Boolean);
    return ((parts[0] || '?')[0] + (parts[1] ? parts[1][0] : (parts[0] || '')[1] || '')).toUpperCase();
  };
  function avatar(name) {
    const a = document.createElement('span');
    a.className = 'avatar'; a.setAttribute('aria-hidden', 'true');
    a.textContent = initials(name); a.style.setProperty('--h', hue(name));
    return a;
  }
  window.Jurtu = Object.assign(window.Jurtu || {}, { avatar });

  /* ---------- Which page is showing ---------- */
  const views = { home: $('#home'), boards: $('#boards'), profile: $('#profile'), game: $('#game') };
  const view = () => ['game', 'boards', 'profile'].find((k) => views[k] && !views[k].hidden) || 'home';
  let section = 'home'; // On the front page: the part on screen (home, games or challenges).
  function paintNav() {
    const v = view(); body.dataset.view = v;
    const here = v === 'home' ? section : v;
    $$('[data-nav]').forEach((el) => { if (el.dataset.nav === here) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current'); });
  }
  new MutationObserver(() => { closeMenu(); paintNav(); paintWho(); })
    .observe(document.getElementById('main') || body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });

  // Which part of the front page is in the middle of the screen, for the Games and Daily marks in the bars.
  if ('IntersectionObserver' in window) {
    const seen = new Map();
    const io = new IntersectionObserver((list) => {
      list.forEach((e) => seen.set(e.target.id, e.isIntersecting));
      section = ['challenges', 'games'].find((id) => seen.get(id)) || 'home';
      paintNav();
    }, { rootMargin: '-45% 0px -50% 0px' });
    ['games', 'challenges'].forEach((id) => { const el = document.getElementById(id); if (el) io.observe(el); });
  }
  window.addEventListener('scroll', () => bar.classList.toggle('scrolled', window.scrollY > 4), { passive: true });

  /* ---------- Going places ---------- */
  // Back to the front page by the leaderboard's or profile's own Back button, so they tidy up the way they always do.
  function toHome() {
    const v = view();
    if (v === 'boards') $('#bback').click();
    else if (v === 'profile') $('#pback').click();
  }
  const behavior = () => (still.matches ? 'auto' : 'smooth');
  function go(where) {
    closeMenu();
    if (where === 'boards') { if (A && A.openBoards) A.openBoards(); return; }
    if (where === 'profile') { if (A && A.openProfile) A.openProfile(); return; }
    const away = view() !== 'home';
    toHome();
    const target = where === 'home' ? null : document.getElementById(where);
    // Coming back from another page, jump straight there; on the front page itself, glide.
    if (target) target.scrollIntoView({ behavior: away ? 'auto' : behavior(), block: 'start' });
    else window.scrollTo({ top: 0, behavior: away ? 'auto' : behavior() });
  }
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-go]');
    if (!t || e.defaultPrevented) return;
    if (t.tagName === 'A' && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return; // Opening in a new tab: let the browser do it.
    e.preventDefault();
    go(t.dataset.go);
  });

  /* ---------- Phone menu ---------- */
  const menuBtn = $('#menubtn'), mnav = $('#mnav');
  function closeMenu() {
    if (!mnav || mnav.hidden) return;
    mnav.hidden = true; menuBtn.setAttribute('aria-expanded', 'false');
  }
  if (menuBtn && mnav) {
    menuBtn.addEventListener('click', () => {
      const open = mnav.hidden;
      mnav.hidden = !open; menuBtn.setAttribute('aria-expanded', String(open));
      if (open) { const first = mnav.querySelector('a, button'); if (first) first.focus(); }
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !mnav.hidden) { closeMenu(); menuBtn.focus(); } });
    document.addEventListener('click', (e) => { if (!mnav.hidden && !e.target.closest('#mnav, #menubtn')) closeMenu(); });
    matchMedia('(min-width: 761px)').addEventListener('change', closeMenu);
  }

  /* ---------- Sign in / your name ---------- */
  const whoBtn = $('#profopen');
  function paintWho() {
    if (!whoBtn || !A || !A.player) return;
    const me = A.player.get();
    whoBtn.classList.toggle('in', !!me);
    const label = whoBtn.querySelector('[data-who]'), pic = whoBtn.querySelector('[data-avatar]');
    if (label) label.textContent = me ? me.name : 'Sign in';
    if (pic) { pic.textContent = me ? initials(me.name) : ''; pic.style.setProperty('--h', me ? hue(me.name) : 250); }
    whoBtn.setAttribute('aria-label', me ? 'My profile (playing as ' + me.name + ')' : 'Sign in and see my profile');
  }
  if (A && A.on) ['who', 'home', 'synced', 'saved'].forEach((t) => A.on(t, () => paintWho()));

  // The phone's browser bar takes the page's own colour.
  const theme = $('meta[name="theme-color"]');
  if (theme) theme.setAttribute('content', '#F7F7F5');

  paintWho();
  paintNav();
})();
