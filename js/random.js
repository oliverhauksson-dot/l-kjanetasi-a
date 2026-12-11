/* Random game: the 🎲 button in the search box opens a surprise game with one tap.
   The games are shuffled into a pile and each press takes the next one, so the same game never comes twice before
   every game has had its turn. The pile is remembered on this device ("arcade:random-pile"), also for the next visit.
   It reads the game cards on the page, so a new game is in the pile without changing this file. */
(() => {
  const btn = document.getElementById('random'), A = window.Arcade;
  if (!btn || !A) return;
  const KEY = 'arcade:random-pile';
  // The games' own Math.random is swapped for a fixed one during a Daily Challenge, so this asks the browser directly.
  const dice = (n) => { try { return crypto.getRandomValues(new Uint32Array(1))[0] % n; } catch (e) { return Math.floor(Math.random() * n); } };
  btn.addEventListener('click', () => {
    const ids = A.cards().map((c) => c.dataset.game);
    if (!ids.length) return;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    const last = saved && saved.last;
    let pile = saved && Array.isArray(saved.pile) ? saved.pile.filter((g) => ids.includes(g)) : [];
    if (!pile.length) {
      pile = ids.slice();
      for (let i = pile.length - 1; i > 0; i--) { const j = dice(i + 1); [pile[i], pile[j]] = [pile[j], pile[i]]; }
      // A new pile must not start with the game the old pile ended with.
      if (pile.length > 1 && pile[pile.length - 1] === last) pile.unshift(pile.pop());
    }
    const gid = pile.pop();
    try { localStorage.setItem(KEY, JSON.stringify({ pile, last: gid })); } catch (e) {}
    if (window.track) window.track('random_game', { game_name: gid });
    A.card(gid).click(); // The card opens the game (straight from this tap, so full screen is allowed).
  });
})();
