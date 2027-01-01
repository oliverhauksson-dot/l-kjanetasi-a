---
---
/* jurtu.com offline copy: lets the site open from the home screen and play without internet.
   It always asks the network first, so updates show up right away. The saved copy is only used when offline.
   It also tells the browser not to trust its own 10-minute copy of a file, but to ask GitHub whether the file changed
   (a quick "no" when it hasn't). So a new version of the site shows up on the very next visit.
   A first visit should be light, so the big files are not saved for everyone, only for those who use them:
   - three.js (for the 3D games) is saved once one of those games has been played, and the 3D games' own code with it.
   - The Higher or Lower cards (higher-or-lower-questions.txt, it can be over 1 MB) are saved once that game has been opened.
   - Wingsuit, Manhattan Landscape and Jurtu GT3 (up to 12 MB on the device) are saved once that game has been opened.
   Everything else (the front page and the other games) is saved at the first visit, as before.
   The biggest files are the exception from "always the network first", so that nobody downloads them again after every update: see FIXED.
   Change CACHE (v1 -> v2) only if you want every phone to throw away its saved copy.
   The two --- lines at the very top tell GitHub Pages to fill in the list of games from _data/games.json. */
const CACHE = 'arcade-v1';
const HEAVY = /\/previews\/|\/images\/prices\//; // Clips and photos: the browser gets these by itself, and they are not saved for offline.
// The files that NEVER change: the 3D engines, the packed models, maps and sounds of the 3D games, and the letters. A new version of
// one of these needs a NEW NAME (city.js -> city2.js, here and in the page that asks for it). Under the old name, players who have
// the old file could keep it for up to a month (MONTH, below).
const FIXED = new RegExp('/(' + [
  'js/vendor/.+',
  'fonts/.+\\.woff2',
  'games/wingsuit/(three\\.min|models|hands|sounds)\\.js',
  'games/manhattan/((city|net|(crowd|street|corner|photo|walls|rails)data|lanefix|parkwalks|corners)\\.js|sky\\.webp)',
  'games/gt3/(land\\.bin|(full|lite)/.+)',
].join('|') + ')$');
// The time the site was published. It makes this file new at every update, so the offline copy of all the games is refreshed too.
const BUILT = "{{ site.time | date: '%s' }}";
const GAMES = [{% for g in site.data.games %}{% unless g.standalone %}'{{ g.id }}', {% endunless %}{% endfor %}'ladder']; // From _data/games.json. Word Ladder is only the Daily Challenge, so it is not in that list.
// The 3D games: the ones with "three": true in _data/games.json. Offline they are no use without three.js, so their code is saved with it.
const GAMES3D = [{% for g in site.data.games %}{% if g.three %}'{{ g.id }}', {% endif %}{% endfor %}];
const THREE = new URL('js/vendor/three.module.min.js', self.location).href;
const CORE = ['./', 'css/arcade.css', 'js/arcade.js', 'js/vendor/tween.umd.min.js', 'js/stats.js', 'js/countdowns.js', 'js/search.js', 'js/progress.js', 'js/popular.js', 'fonts/fonts.css',
  'fonts/press-start-2p.woff2', 'fonts/ibm-plex-mono-400.woff2', 'fonts/ibm-plex-mono-600.woff2',
  'manifest.webmanifest', 'icons/icon-192.png',
  ...GAMES.filter((g) => !GAMES3D.includes(g)).map((g) => 'js/games/' + g + '.js')];
// The glowing jurtu.com (js/glow.js). The spiral behind the page (js/line-spiral.js) is switched off.
CORE.push('js/neon-logo.js', 'js/glow.js', 'fonts/archivo-logo.woff2');
// The site's letters (fonts/fonts.css).
CORE.push('fonts/archivo-wide-700.woff2', 'fonts/lilita-one.woff2'); // The last one is for the big words in some games.
// The random game button, the thumbs up and the moving previews on the front page (the preview clips themselves are not saved).
CORE.push('js/random.js', 'js/likes.js', 'js/previews.js');
// Jurtu TV on the front page, and its demo runs. (Players' own runs come from the leaderboard server, so they need internet.)
CORE.push('js/tv.js', 'tv/demo.json');
// The strip with the newest records along the bottom of the front page (the records themselves always come from the internet).
CORE.push('js/ticker.js');
// The world champion's crown in Snake (who wears it always comes from the internet; offline the last name heard of is shown).
CORE.push('js/crown.js');
// The box to pick a profile pic.
CORE.push('js/pics.js');
// Counts who is on the site right now, for the admin page (offline it does nothing).
CORE.push('js/here.js');
// The sidebar on the left of every page, with Home, search and the game categories.
CORE.push('css/sidebar.css', 'js/sidebar.js');
// The top 5 and the rows of games on the front page, and the search bar and game picker of the Leaderboard.
CORE.push('js/shelves.js', 'js/rows.js', 'js/boardpick.js');
// Jurtu, the mascot: on the front page, at game over, and in the practice round that teaches a game.
CORE.push('css/mascot.css', 'js/mascot-art.js', 'js/mascot.js', 'js/practice.js');
// Talk to Jurtu, the private chat with the owner (the chats themselves always come from the internet).
CORE.push('css/talk.css', 'js/talk.js', 'js/talk-box.js');
const HOME = new URL('./', self.location).href;
const LEFT = new URL('files-left', self.location).href; // Not a real file: the names of the files that could not be saved yet. Usually it isn't there.

// Puts an answer in the saved copy, but only if it is the file that was asked for: a school filter or a wifi login can answer
// 200 (all is well) with a web page of its own. The front page is known by its code, js/arcade.js, and the other
// pages by the manifest they all name. false: not saved.
async function keep(c, key, res) {
  if (res.status !== 200 || res.type !== 'basic') return false;
  if (/\.(?!html$)\w+$/.test(key)) { if (/text\/html/.test(res.headers.get('content-type') || '')) return false; }
  else if (!(await res.clone().text()).includes(key === HOME ? 'js/arcade.js' : 'manifest.webmanifest')) return false;
  await c.put(key, res);
  return true;
}

self.addEventListener('install', (e) => {
  self.skipWaiting();
  // This file only ever looks at GET (see 'fetch' below). Chrome can be told so: then a message to the server doesn't wait
  // for this script to be started first, and the goodbye of a page that is being closed (js/here.js) is not lost.
  if (e.addRoutes) e.waitUntil(e.addRoutes({ condition: { requestMethod: 'POST' }, source: 'network' }).catch(() => {}));
  e.waitUntil(saveCore());
});

// The pages ask for their styles and code with ?v=<number> at the end. The number is new every time the site is published,
// and version.json holds it. Files are asked for by that very same name here, so the browser hands over the copy it has
// just downloaded for the page, instead of downloading every file a second time.
async function version() {
  try { const { v } = await (await fetch('version.json', { cache: 'no-store' })).json(); return /^\d+$/.test(v) ? '?v=' + v : ''; } catch (e) { return ''; }
}

// GitHub gives every file a new mark (ETag) each time the site is published, also the files that did not change. The mark
// ends with the file's size, so a file with the same size is most likely the same file. That saves a returning visitor
// about 0.3 MB of games after every update. A copy older than a week is always asked for again, in case it did change.
const WEEK = 7 * 24 * 60 * 60 * 1000, MONTH = 30 * 24 * 60 * 60 * 1000;
const sizeOf = (res) => ((res.headers.get('etag') || '').match(/-([0-9a-f]+)"$/) || [])[1];

// The saved copy of a file that never changes (FIXED), if there is one that can be used. GitHub would send the whole file again after
// every update of the site, although it is the same: 3 MB for Wingsuit, 9 for Manhattan. So only its size is asked for (HEAD).
// The saved copy is good unless the server says that the file has another size now. No answer within 3 seconds counts as "good" too.
async function stillGood(key) {
  const hit = await (await caches.open(CACHE)).match(key);
  if (!hit || !(Date.now() - Date.parse(hit.headers.get('date')) < MONTH)) return null;
  const now = await Promise.race([fetch(key, { method: 'HEAD', cache: 'no-cache' }).catch(() => null), new Promise((done) => setTimeout(done, 3000))]);
  const size = now && now.ok && sizeOf(now);
  return !size || size === sizeOf(hit) ? hit : null;
}

// Saves one file, under its plain name (without ?v=...), so there is one copy per file. false: it must be tried again.
// Everything in css/ and js/ is asked for with ?v=, as the pages do; only js/vendor/ and the fonts are not.
// again: it went wrong before, so the browser's own copy can be the wrong one too: no-cache asks the server.
async function save(c, u, v, again) {
  try {
    const key = new URL(u, self.location).href, old = await c.match(key), tag = old && old.headers.get('etag');
    const from = key + (/^(css|js)\//.test(u) && !u.startsWith('js/vendor/') ? v : '');
    // Saved before: only ask if it has changed.
    if (old && sizeOf(old) && Date.now() - Date.parse(old.headers.get('date')) < WEEK) {
      // A name without ?v= can be in the browser's own cache from before the update: no-cache asks the server.
      const now = await fetch(from, { method: 'HEAD', cache: again || from === key ? 'no-cache' : 'default' }).catch(() => null);
      if (now && now.ok && sizeOf(now) === sizeOf(old)) return true;
    }
    // (When it hasn't changed at all, the answer is a short "no", 304, and the saved copy stays.)
    const res = await fetch(from, { cache: again ? 'no-cache' : 'default', headers: tag ? { 'If-None-Match': tag } : {} });
    return res.status === 304 || await keep(c, key, res);
  } catch (e) { return e.name === 'QuotaExceededError'; /* One missing file must not stop the rest. With a full disk, trying again is no use. */ }
}

const code3d = () => GAMES3D.map((g) => 'js/games/' + g + '.js').concat('fonts/geist-500.woff2'); // The font is Ping Pong's.

async function saveCore() {
  const c = await caches.open(CACHE);
  // Someone who has played a 3D game (three.js is saved) gets the 3D games' code kept up to date as well.
  await saveAll(c, (await c.match(THREE)) ? CORE.concat(code3d()) : CORE);
}

async function saveAll(c, list, again) {
  const v = await version(), ok = await Promise.all(list.map((u) => save(c, u, v, again))), left = list.filter((u, i) => !ok[i]);
  if (left.length) await c.put(LEFT, new Response(JSON.stringify(left))).catch(() => {}); else await c.delete(LEFT);
}

// The internet went away while the files were being saved: a later visit saves the rest. Looked at once each time this script starts.
let looked = false;
async function finishCore() {
  if (looked) return;
  looked = true;
  const c = await caches.open(CACHE), left = await c.match(LEFT);
  if (left) await saveAll(c, await left.json(), true);
}

// three.js has just been saved: a 3D game is being played. The other 3D games' code is saved too (the ones not saved yet),
// so from then on every 3D game works offline, not only the one that was opened.
async function saveGames3d() {
  const c = await caches.open(CACHE), missing = [];
  for (const u of code3d()) if (!(await c.match(new URL(u, self.location).href))) missing.push(u);
  if (!missing.length) return;
  const v = await version();
  await Promise.all(missing.map((u) => save(c, u, v)));
}

// Keeps this script running until a background job is done (the browser may stop it sooner otherwise).
function finish(e, job) {
  job = job.catch(() => {});
  try { e.waitUntil(job); } catch (err) { /* An old browser that only takes this at the very start: the job still runs. */ }
}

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
  // The same for the photos of Higher or Lower (images/prices/, 50 MB of them). Offline, its cards show an emoji.
  if (HEAVY.test(url.pathname)) return;
  if (url.pathname.endsWith('/version.json')) return; // A saved one would say that an old version is the newest.
  const key = url.origin + url.pathname; // Saved without ?v=..., so one copy per file.
  // A page (navigate) is asked again by its address, because a page request can't be copied with new settings.
  // redirect: 'manual' lets the browser follow redirects (like /games to /games/) the normal way.
  const fresh = req.mode === 'navigate'
    ? new Request(req.url, { cache: 'no-cache', credentials: 'include', redirect: 'manual' })
    : new Request(req, { cache: 'no-cache' });
  const ask = () => fetch(fresh).then((res) => {
    if (res.status >= 500) return caches.match(key).then((hit) => hit || res); // The web host has a problem: the saved copy still works.
    if (req.mode === 'navigate' && res.ok) finish(e, finishCore());
    if (res.status === 200) {
      const copy = res.clone(), saved = caches.open(CACHE).then((c) => keep(c, key, copy));
      finish(e, key === THREE ? saved.then(saveGames3d) : saved);
    }
    return res;
  }).catch(() => caches.match(key).then((hit) => hit || (req.mode === 'navigate' ? offlinePage(url) : Response.error())));
  if (!FIXED.test(url.pathname)) return e.respondWith(ask());
  e.respondWith(stillGood(key).catch(() => null).then((hit) => {
    if (hit && key === THREE) finish(e, saveGames3d());
    return hit || ask();
  }));
});

// On someone's very first visit this script is switched on a few seconds in. The page then sends the list of files it
// had downloaded before that (js/arcade.js does it): a game opened right away, the Higher or Lower cards, three.js.
// They are saved from the copy the browser already has (force-cache), so nothing is downloaded again.
self.addEventListener('message', (e) => {
  const list = e.data && Array.isArray(e.data.loaded) ? e.data.loaded.slice(0, 300) : [];
  finish(e, caches.open(CACHE).then((c) => Promise.all(list.map(async (name) => {
    try {
      const url = new URL(name), key = url.origin + url.pathname;
      if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') || HEAVY.test(url.pathname)) return;
      if (await c.match(key)) return;
      const res = await fetch(url.href, { cache: 'force-cache' });
      await keep(c, key, res);
      if (key === THREE) await saveGames3d();
    } catch (err) { /* A file that can't be saved now is saved the next time it is used. */ }
  }))));
});

/* ---------- Talk to Jurtu: "Jurtu answered you" ----------
   A player can turn notifications on in the chat (js/talk-box.js). When the owner answers, the server sends an empty message
   here through the browser's maker (leaderboard/worker.js, pushTell). The words are here, so the answer itself is only ever
   read on the site. Browsers want something shown for every message, also when the site is open. */
const chatPages = async () => (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((c) => !/\/((wingsuit|manhattan|gt3)(\.html)?|(utlendingaleikurinn|admin)\/.*)$/.test(new URL(c.url).pathname)); // The pages with a chat.
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    for (const c of await chatPages()) c.postMessage({ talk: 'news' });
    await self.registration.showNotification('Jurtu answered you', { body: 'Tap to read the answer on jurtu.com.', icon: 'icons/icon-192.png', tag: 'talk', renotify: true });
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const open = await chatPages(), page = open.find((c) => c.focused) || open.find((c) => c.visibilityState === 'visible') || open[0];
    if (page) { try { await page.focus(); page.postMessage({ talk: 'open' }); return; } catch (err) { /* This browser doesn't let it: open a new one. */ } }
    await self.clients.openWindow(HOME + '#talk');
  })());
});

// Offline, and this page was never opened before, so there is no saved copy of it. A game's own page (games/<id>.html)
// sends the player to that game on the saved front page instead; any other page shows the saved front page.
function offlinePage(url) {
  const game = url.pathname.match(/\/games\/([a-z]+)(\.html)?$/);
  if (game && GAMES.includes(game[1])) return Response.redirect(HOME + (game[1] === 'ladder' ? '?daily' : '?play=' + game[1]), 302); // Word Ladder is the Daily Challenge.
  // Sent there, not just shown there: the front page's own files are found from its own address, not from /games/ or /quiz/.
  return caches.match(HOME).then((hit) => (!hit ? Response.error() : url.pathname === new URL(HOME).pathname ? hit : Response.redirect(HOME, 302)));
}
