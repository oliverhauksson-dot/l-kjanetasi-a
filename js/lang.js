/* The languages of the site: English, and Spanish under jurtu.com/es/ (the folder es/).
   Every page loads this file before it shows (_includes/head-end.html), so a page in the other language can make way at once.
   - The language button at the top (_includes/nav.html) is a plain link to the same page in the other language. Which language
     was picked is kept on the device ("arcade:lang": en or es), and from then on every page that exists in both opens in that one.
   - Nobody is sent to another language because of what their browser says: a guess can be wrong, and Google advises against it.
     A visitor whose browser is set to the other language gets a line at the top of the page instead (_includes/nav.html, too),
     once: yes and ✕ are both kept.
   - Where the same page is in the other language stands in its own head (link rel="alternate" hreflang). A page that is only in
     English has no such line, and stays as it is.
   Lang is for the other scripts: in which language this page is, and where a page or a game is in that language. On a Spanish
   page js/translate.js adds the part that puts what the scripts write into Spanish. */
(() => {
  const KEY = 'arcade:lang', html = document.documentElement, here = html.lang === 'es' ? 'es' : 'en', other = here === 'es' ? 'en' : 'es';
  const load = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
  const save = (lang) => { try { localStorage.setItem(KEY, lang); } catch (e) {} };
  // The head names the page on jurtu.com. Only the path is used, so it also works on your own computer (serve.py).
  const link = document.querySelector('link[rel="alternate"][hreflang="' + other + '"]');
  const twin = () => new URL(link.href).pathname + location.search + location.hash; // ?play=... and #sports go along.

  const picked = load();
  const stay = /[?&]stay\b/.test(location.search); // Offline, and only this one is saved on the device (offlinePage in sw.js).
  if (link && picked === other && !stay) location.replace(twin());
  else if (link && !picked) {
    const theirs = (navigator.languages || [navigator.language || '']).map((l) => l.slice(0, 2)).find((l) => l === 'en' || l === 'es') || 'en';
    if (theirs === other) html.classList.add('ask-lang'); // Shows the line at the top (css/sidebar.css).
    else if (here === 'es') save('es'); // A Spanish browser that found a Spanish page: jurtu.com itself is Spanish the next time, too.
  }

  // The button, and both answers to the line at the top. ✕ has the language of this page: it stays, and the line goes.
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('[data-lang]');
    if (!a) return;
    save(a.dataset.lang);
    html.classList.remove('ask-lang');
    if (a.href && link) a.href = twin();
  });

  window.Lang = {
    here,
    home: '', // The front page in this language, seen from the top folder: '' or 'es/'.
    page: (path) => path, // Where a page is in this language, like games/snake.html.
    play: (gid) => 'games/' + gid + '.html#play', // Where a game starts by itself.
  };
})();
