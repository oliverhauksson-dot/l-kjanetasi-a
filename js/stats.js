/* Visitor stats with Plausible (plausible.io): visits, pages, where visitors come from, country and device.
   Plausible sets no cookies and saves nothing on the visitor's device, so it needs no cookie question.
   Plausible's script itself is in _includes/head-end.html, right after this file. These are the setup lines from
   Plausible's snippet. They live in this file, not inside the page, because the security rules (CSP in
   _includes/head-top.html) block any script written straight into a page.
   window.track(name, params) is called around the site (game_start, like, share...). It sends nothing:
   every event would count towards the Plausible plan like a page visit, and plays per game are already on the admin page.
   To count one in Plausible, add its name to SEND, then add it as a goal in Plausible (Site settings > Goals). */
window.plausible = window.plausible || function () { (plausible.q = plausible.q || []).push(arguments); };
plausible.init = plausible.init || function (i) { plausible.o = i || {}; };
plausible.init();

(() => {
  const SEND = [];
  window.track = (name, params) => { if (SEND.includes(name)) window.plausible(name, { props: params || {} }); };
})();
