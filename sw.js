---
---
/* jurtu.com offline copy: lets the site open from the home screen and play without internet.
   It always asks the network first, so updates show up right away. The saved copy is only used when offline.
   It also tells the browser not to trust its own 10-minute copy of a file, but to ask GitHub whether the file changed
   (a quick "no" when it hasn't). So a new version of the site shows up on the very next visit.
   three.js (for the 3D games) is big, so it is only saved once one of those games has been played.
   Change CACHE (v1 -> v2) only if you want every phone to throw away its saved copy.
   The two --- lines at the very top tell GitHub Pages to fill in the list of games from _data/games.json. */
const CACHE = 'arcade-v1';
const GAMES = [{% for g in site.data.games %}'{{ g.id }}', {% endfor %}'ladder']; // From _data/games.json. Word Ladder is only the Daily Challenge, so it is not in that list.
const CORE = ['./', 'css/arcade.css', 'css/xmas.css', 'js/arcade.js', 'js/vendor/tween.umd.min.js', 'js/consent.js', 'js/stats.js', 'js/season.js', 'js/countdowns.js', 'js/search.js', 'js/progress.js', 'js/popular.js', 'fonts/fonts.css',
  'fonts/press-start-2p.woff2', 'fonts/ibm-plex-mono-400.woff2', 'fonts/ibm-plex-mono-600.woff2',
  'manifest.webmanifest', 'icons/icon-192.png',
  'higher-or-lower-questions.txt', // The Higher or Lower cards (js/games/higherlower.js reads them).
  ...GAMES.map((g) => 'js/games/' + g + '.js')];
// The spiral behind the front page and the glowing jurtu.com (js/glow.js).
CORE.push('js/line-spiral.js', 'js/neon-logo.js', 'js/glow.js', 'fonts/archivo-latin.woff2');
// The site's letters (fonts/fonts.css).
CORE.push('fonts/archivo-wide-700.woff2');
// The random game button, the thumbs up and the moving previews on the front page (the preview clips themselves are not saved).
CORE.push('js/random.js', 'js/likes.js', 'js/previews.js');
// Jurtu TV on the front page, and its demo runs. (Players' own runs come from the leaderboard server, so they need internet.)
CORE.push('js/tv.js', 'tv/demo.json');
// The strip with the newest records along the bottom of the front page (the records themselves always come from the internet).
CORE.push('js/ticker.js');
// The world champion's crown in Snake (who wears it always comes from the internet; offline the last name heard of is shown).
CORE.push('js/crown.js');
const HOME = new URL('./', self.location).href;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  // One missing file must not stop the rest from being saved.
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(CORE.map((u) => c.add(u).catch(() => {})))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  // Only the site's own files. Ads, stats and the leaderboard (/api/) always go straight to the internet.
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  // The moving previews of the game cards (previews/*.mp4) are left to the browser too: video is asked for in pieces,
  // and megabytes of clips have no place in the offline copy. Offline, a card simply has no preview.
  if (url.pathname.includes('/previews/')) return;
  const key = url.origin + url.pathname; // Saved without ?v=..., so one copy per file.
  // A page (navigate) is asked again by its address, because a page request can't be copied with new settings.
  // redirect: 'manual' lets the browser follow redirects (like /games to /games/) the normal way.
  const fresh = req.mode === 'navigate'
    ? new Request(req.url, { cache: 'no-cache', credentials: 'include', redirect: 'manual' })
    : new Request(req, { cache: 'no-cache' });
  e.respondWith(fetch(fresh).then((res) => {
    if (res.status === 200 && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); }
    return res;
  }).catch(() => caches.match(key).then((hit) => hit || (req.mode === 'navigate' ? offlinePage(url) : Response.error()))));
});

// Offline, and this page was never opened before, so there is no saved copy of it. A game's own page (games/<id>.html)
// sends the player to that game on the saved front page instead; any other page shows the saved front page.
function offlinePage(url) {
  const game = url.pathname.match(/\/games\/([a-z]+)(\.html)?$/);
  if (game && GAMES.includes(game[1])) return Response.redirect(HOME + '?play=' + game[1], 302);
  return caches.match(HOME);
}
