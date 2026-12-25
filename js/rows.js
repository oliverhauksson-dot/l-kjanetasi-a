/* Which rows of games the front page keeps room for while it loads (the empty rows in index.html), so nothing jumps when
   js/shelves.js fills them in. This file runs before the page shows, so it only looks at what is saved on the device:
   - Recently played has a row once a game has been played here ("arcade:recent").
   - Trending this week and New games: were they there last time ("arcade:rows", written by js/shelves.js)? */
(() => {
  const mark = (name) => document.documentElement.classList.add(name);
  try {
    if ((JSON.parse(localStorage.getItem('arcade:recent')) || []).length) mark('row-recent');
    const last = localStorage.getItem('arcade:rows');
    if (last !== null) ['trending', 'new'].forEach((row) => { if (!last.split(' ').includes(row)) mark('no-' + row); });
  } catch (e) {} // Storage is off: the page a new visitor gets.
})();
