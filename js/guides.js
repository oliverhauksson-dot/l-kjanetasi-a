/* The find box on the Game guides page (games/index.html). It looks at the games' names only, like the search on the
   front page (js/search.js): "s" leaves every guide with an s in its game's name. A group with no match is hidden. */
(() => {
  const box = document.getElementById('gfind'), none = document.getElementById('gnone');
  const groups = [...document.querySelectorAll('.guides')];
  if (!box || !groups.length) return;
  const plain = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, ''); // "ping pong", "PingPong" and "ping-pong" are the same.
  function find() {
    const want = plain(box.value);
    let any = false;
    groups.forEach((group) => {
      let here = false;
      group.querySelectorAll('li').forEach((li) => {
        const hit = plain(li.querySelector('b').textContent).includes(want);
        li.hidden = !hit;
        here = here || hit;
      });
      group.hidden = !here;
      any = any || here;
    });
    none.hidden = any;
  }
  box.hidden = false; // Without this script there is no box, and the page is the full list.
  box.addEventListener('input', find);
  // Enter opens the guide when only one is left, and otherwise puts a phone's keyboard away.
  box.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const left = document.querySelectorAll('.guides:not([hidden]) li:not([hidden]) a');
    if (left.length === 1) left[0].click(); else box.blur();
  });
  if (box.value) find(); // The browser's Back button brings the page back with the word still in the box.
})();
