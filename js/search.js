/* Game search, used by the game grid on the front page (js/home.js).
   A game matches when every word typed is somewhere in its name (also written without spaces), its short description,
   its id or its categories. Accents, capitals and dashes don't matter, so "snap-grid", "Snap Grid" and "snapgrid" all match.
   Press "/" anywhere on the front page to jump to the search box. */
(() => {
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const words = (q) => norm(q).split(' ').filter(Boolean);
  const text = (g) => { const name = norm(g.name); return [name, name.replace(/ /g, ''), norm(g.desc), g.id, norm((g.cats || []).join(' '))].join(' '); };
  const match = (g, ws) => { const t = text(g); return ws.every((w) => t.includes(w)); };
  window.Jurtu = Object.assign(window.Jurtu || {}, { search: { norm, words, match } });

  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const box = document.getElementById('gsearch'), t = document.activeElement;
    if (!box || (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable))) return;
    if (box.offsetParent === null) return; // The front page isn't showing (a game or the leaderboard is open).
    e.preventDefault(); box.focus();
  });
})();
