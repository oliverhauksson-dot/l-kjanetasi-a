/* Who is on the site right now, for the owner's admin page ("3 people on the site now", jurtu.com/admin/).
   While a page is open and showing, it tells the leaderboard server so about once a minute (leaderboard/worker.js,
   POST /api/here), and once more when the page is closed or another tab or app comes in front of it. So the number is
   right within seconds, also for someone who plays one game for an hour, and for a class where everybody has the same
   kind of computer on the same internet connection. (Plausible can't tell those apart, and forgets a visitor 5 minutes
   after the last page was opened. That is why the admin page showed 1 when 3 were playing.)
   What is sent is a random number and which game is open. The number is made up again every time the page comes into view
   and is never saved on the device, so it can't be used to recognise anyone. No name is sent. See privacy.html.
   Not counted: a page that nobody has touched for IDLE minutes, search engines' robots and automatic tests. */
(() => {
  if (navigator.webdriver || /bot|crawl|spider|headless|lighthouse/i.test(navigator.userAgent)) return;
  const API = /(^|\.)jurtu\.com$/.test(location.hostname) ? 'https://pocketarcade.net' : '';
  const TICK = 5000; // How often the page looks if there is something to tell. This part costs nothing.
  const WAIT = 3000; // A page that is gone again within 3 seconds is not worth telling about.
  const IDLE = 10 * 60 * 1000;
  const LATER = 10 * 60 * 1000; // When the server has older code without this part.
  let id = ''; // The random number of this stay, or '' when the server doesn't count this page now.
  let every = 60000; // The server says how long to wait until the next time (longer when the site is very busy).
  let told = 0, game = '', came = Date.now(), touched = came, quiet = 0, timer = 0;

  // The game that is open: from js/arcade.js, or a page that is a game of its own.
  function playing() {
    const A = window.Arcade, now = A && A.current && A.current();
    if (now) return now.id;
    const own = location.pathname.match(/\/games\/(wingsuit|manhattan|gt3|city)(\.html)?$|\/(utlendingaleikurinn)\//);
    return own ? own[1] || own[3] : '';
  }
  // keepalive: the message still arrives when the page is being closed. The body is plain text, so the browser doesn't
  // have to ask the server for permission first (that would be a second request each time).
  const send = (what) => fetch(API + '/api/here', { method: 'POST', body: JSON.stringify(what), keepalive: true, cache: 'no-store' });

  async function tell() {
    told = Date.now(); game = playing();
    let res;
    try { res = await send({ id, game }); } catch (e) { told = Date.now() - every + 20000; return; } // Offline, or the phone has just woken up: try again soon.
    if (res.status === 403 || res.status === 501) { stop(); return; } // This copy of the site isn't one the server answers (serve.py, say).
    if (res.status === 404 || res.status === 405) { id = ''; quiet = Date.now() + LATER; return; }
    try { const { every: s } = await res.json(); if (s >= 30 && s <= 3600) every = s * 1000; } catch (e) { /* The server is in trouble: next time. */ }
  }
  function leave() {
    if (!id) return;
    // sendBeacon, not fetch: on a page that is closing, Chrome loses a fetch when sw.js has to be started for it first.
    const bye = { id, off: 1 };
    id = '';
    try { if (navigator.sendBeacon(API + '/api/here', JSON.stringify(bye))) return; } catch (e) {}
    send(bye).catch(() => {});
  }
  function look() {
    if (!timer) return;
    const now = Date.now();
    if (document.hidden || now - touched > IDLE) { leave(); return; }
    if (now - came < WAIT || now < quiet) return;
    if (!id) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
      tell();
    } else if (now - told >= every || (now - told >= 2 * TICK && playing() !== game)) tell(); // Another game: tell it sooner.
  }
  function stop() { clearInterval(timer); timer = 0; id = ''; }

  function back() { came = touched = Date.now(); quiet = 0; setTimeout(look, WAIT + 100); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else back(); });
  addEventListener('pagehide', leave);
  addEventListener('pageshow', (e) => { if (e.persisted) back(); }); // The browser's Back button brought the page back as it was.
  for (const t of ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'wheel', 'scroll']) addEventListener(t, () => { touched = Date.now(); }, { capture: true, passive: true });
  timer = setInterval(look, TICK);
  setTimeout(look, WAIT + 100);
})();
