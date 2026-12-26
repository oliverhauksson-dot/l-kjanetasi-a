/* The admin page (admin/index.html, jurtu.com/admin/): numbers about the site, the players' private messages (Talk to Jurtu),
   and a way to tidy the leaderboards.
   This file holds no password and no data. It asks the leaderboard server (leaderboard/worker.js) for everything:
     POST /api/admin { key, act, ... }      key is the password that was typed, act says what is wanted.
   The server checks the password every time. Without it this page shows only the password box.
   The password is only held in this page's memory while it is open. It is never saved in the browser, so no other
   page or script on the site can read it, and closing or reloading the page locks it again.
   What each act does is listed above "Admin" in leaderboard/worker.js. */
(() => {
  const API = /(^|\.)jurtu\.com$/.test(location.hostname) ? 'https://pocketarcade.net' : '';
  const V = 4; // The server tells its own number (v). A smaller one means the server is running older code than this page.
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
  };
  const svg = (tag, attrs) => {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  };

  /* ---------- Words and numbers ---------- */
  const NAMES = Object.fromEntries(window.ADMIN_GAMES || []);
  // Boards that are not a game of their own in the site's list.
  Object.assign(NAMES, { gpharbour: 'Apex GP · Harbour City', gpvalley: 'Apex GP · Pine Valley', gpdunes: 'Apex GP · Dune Lights', slicerush: 'Smoothie Slice · 60-Second Rush', ladder: 'Word Ladder', utlendingaleikurinn: 'Útlendingaleikurinn', other: 'Not in a game' });
  const gname = (id) => NAMES[id] || id;
  const num = (n) => Number(n || 0).toLocaleString('en-US');
  const DAY = 864e5;
  // A score the way the game shows it: Apex GP laps are hundredths of a second, Start Lights is milliseconds.
  function points(game, score) {
    if (/^gp./.test(game)) {
      const m = Math.floor(score / 6000), s = (score % 6000) / 100;
      return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2);
    }
    if (game === 'lights') return num(score) + ' ms';
    if (game === 'memory') return num(score) + ' moves';
    if (game === 'minigolf') return num(score) + ' shots';
    return num(score);
  }
  const dayText = (day) => new Date(day + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  function ago(at, now) {
    const s = Math.max(0, (now - at) / 1000);
    if (s < 90) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    if (s < 86400 * 2) return 'yesterday';
    if (s < 86400 * 14) return Math.round(s / 86400) + ' days ago';
    return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  /* ---------- Talking to the server ---------- */
  let key = ''; // The password that was typed. Only here, in memory: never in localStorage, sessionStorage or a cookie.
  const remember = (k) => { key = k; };
  // Answers with the server's data, or throws { kind, text }: wrong (password), wait (too many tries), setup (no password
  // has been set in Cloudflare), old (the server has no admin part yet), offline, error.
  async function call(act, more) {
    let res;
    try {
      res = await fetch(API + '/api/admin', {
        method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store', referrerPolicy: 'no-referrer',
        body: JSON.stringify(Object.assign({ key, act }, more)),
        signal: window.AbortSignal && AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined, // A stuck connection must not block the buttons for minutes.
      });
    } catch (e) { throw { kind: 'offline' }; }
    let data = null;
    try { data = await res.json(); } catch (e) {}
    if (res.ok && data && data.ok) return data;
    const crowd = res.status === 429 && !/password/i.test((data && data.error) || ''); // Only too many requests from this address (a school) in 10 seconds: no reason to lock the page.
    const kind = crowd ? 'crowd' : { 403: 'wrong', 429: 'wait', 503: 'setup', 404: 'old', 405: 'old', 501: 'old' }[res.status] || 'error';
    throw { kind, text: data && data.error, gone: !!(data && data.gone) };
  }
  const SAY = {
    wrong: 'Wrong password.',
    wait: 'Too many wrong tries. Try again in 15 minutes.',
    crowd: 'The server is busy. Try again in a few seconds.',
    offline: 'Could not reach the server. Check the internet and try again.',
    error: 'The server could not answer. Try again in a moment.',
    setup: 'No admin password has been set yet.',
    old: 'The leaderboard server is still running older code, so there is nothing to open yet.',
  };

  /* ---------- The door ---------- */
  let S = null; // The server's last answer to "see": everything the page shows.
  function doorHelp(kind) {
    const box = $('doorhelp');
    box.textContent = '';
    box.hidden = kind !== 'setup' && kind !== 'old';
    if (kind === 'setup') {
      box.append(el('p', '', 'Do this once in Cloudflare:'));
      const ol = el('ol');
      ['Open Workers & Pages and pick spring-morning-a0d9.',
        'Go to Settings > Variables and Secrets > Add.',
        'Type: Secret. Name: ADMIN_KEY. Value: your password (12 letters or more).',
        'Press Deploy. Then type the same password here.'].forEach((t) => ol.append(el('li', '', t)));
      const make = el('button', 'btn small', 'Make me a strong password');
      make.type = 'button';
      const out = el('input', 'made');
      out.readOnly = true; out.hidden = true; out.setAttribute('aria-label', 'A new password to copy');
      make.addEventListener('click', () => {
        // 20 letters and digits, made on this device. It is not sent anywhere: copy it into Cloudflare yourself.
        const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', pick = new Uint32Array(20);
        crypto.getRandomValues(pick);
        out.value = [...pick].map((n) => abc[n % abc.length]).join('');
        out.hidden = false; out.focus(); out.select();
      });
      box.append(ol, make, out);
    }
    if (kind === 'old') {
      box.append(el('p', '', 'The admin page needs the newest leaderboard/worker.js running in Cloudflare. Do the one-time "Connect" step, or paste worker.js into the Worker and press Deploy. The steps are in leaderboard/README.md.'));
    }
  }
  async function open(typed) {
    const say = $('doorsay'), btn = $('open');
    if (typed !== undefined) remember(typed.trim());
    if (!key) return;
    btn.disabled = true; say.textContent = 'Opening…'; doorHelp('');
    try {
      S = await call('see');
      $('door').hidden = true; $('app').hidden = false;
      $('key').value = ''; say.textContent = '';
      paint(); visits(); askLive();
    } catch (e) {
      remember('');
      say.textContent = SAY[e.kind] || SAY.error;
      doorHelp(e.kind);
      if (typed !== undefined) $('key').select();
    }
    btn.disabled = false;
  }
  // keep: the server locked the page by itself. Then answers that are not sent yet are kept for when it is opened again.
  function lock(why, keep) {
    if (!keep) { M.drafts = {}; M.mids = {}; }
    remember(''); S = null;
    Object.assign(M, { list: [], chat: null, counts: [], loaded: false }); M.ask++; M.open++; paintTalks(); paintChat(); waiting(0); // Nothing private stays on the page.
    $('app').hidden = true; $('door').hidden = false;
    $('doorsay').textContent = why || '';
    doorHelp('');
    $('key').focus();
  }
  $('lock').addEventListener('submit', (e) => { e.preventDefault(); open($('key').value); });
  $('lockup').addEventListener('click', () => lock('Locked.'));

  /* ---------- Small pieces every page uses ---------- */
  let toastTimer = 0;
  function toast(text, undoText, undo) {
    const t = $('toast');
    t.textContent = '';
    t.append(el('span', '', text));
    if (undo) {
      const b = el('button', 'btn small', undoText);
      b.type = 'button';
      b.addEventListener('click', () => { t.hidden = true; undo(); });
      t.append(b);
    }
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, undo ? 9000 : 4000);
  }
  // A button for something that can't be undone: the first tap asks, the second one does it. A double click is one tap.
  function sure(btn, fn, ask = 'Tap again to confirm') {
    const text = btn.textContent;
    let timer = 0, at = 0;
    btn.addEventListener('click', () => {
      if (!btn.classList.contains('sure')) {
        at = Date.now();
        btn.classList.add('sure'); btn.textContent = ask;
        timer = setTimeout(() => { btn.classList.remove('sure'); btn.textContent = text; }, 4000);
        return;
      }
      if (Date.now() - at < 400) return;
      clearTimeout(timer); btn.classList.remove('sure'); btn.textContent = text;
      fn();
    });
    return btn;
  }
  const LIFT = 'Their badges are deleted. Sure?'; // For "Lift the ban": the name is free for anyone after that.
  // Runs one change on the server, then loads everything again so every list is right.
  let busy = false;
  async function act(name, more, done) {
    if (busy) return;
    busy = true; document.body.classList.add('busy');
    try {
      const r = await call(name, more);
      S = await call('see');
      paint();
      if (done) done(r);
    } catch (e) {
      if (e.kind === 'wrong' || e.kind === 'wait') lock(SAY[e.kind], true);
      else toast(e.text || SAY[e.kind] || SAY.error);
    }
    busy = false; document.body.classList.remove('busy');
  }
  const nameBtn = (name) => {
    const b = el('button', 'name', name);
    b.type = 'button'; b.title = 'Everything about ' + name;
    b.addEventListener('click', () => { tab('names'); showWho(name); });
    return b;
  };
  const empty = (text) => el('li', 'none', text);

  /* ---------- Tabs ---------- */
  const TABS = ['overview', 'messages', 'scores', 'names', 'crashes'];
  function tab(id) {
    for (const t of TABS) {
      $(t).hidden = t !== id;
      $('tab-' + t).setAttribute('aria-selected', t === id ? 'true' : 'false');
    }
    if (id === 'overview') { drawChart(); drawVisits(); } // They measure their box, which has no size while the page is hidden.
    if (id === 'scores' && !boardRows) loadBoard();
    if (id === 'messages') { paintTalks(); loadTalks(); }
  }
  TABS.forEach((t) => $('tab-' + t).addEventListener('click', () => tab(t)));

  /* ---------- Overview ---------- */
  function tiles() {
    const t = S.today, box = $('tiles');
    box.textContent = '';
    const tile = (label, n, note) => {
      const d = el('div', 'tile');
      d.append(el('span', 'tlabel', label), el('b', 'tnum', num(n)), el('span', 'tnote', note));
      box.append(d);
    };
    const diff = t.players - t.was;
    tile('Players today', t.players, t.was ? (diff === 0 ? 'the same as yesterday' : (diff > 0 ? '▲ ' : '▼ ') + num(Math.abs(diff)) + (diff > 0 ? ' more' : ' fewer') + ' than yesterday (' + num(t.was) + ')') : 'no count for yesterday');
    tile('Games started today', t.plays, 'one per player per game');
    tile('New names today', t.names, num(S.names) + ' names in total');
    tile('New best scores today', t.scores, num(S.scores) + ' scores on the boards');
  }

  /* ---------- Visitors (Plausible) ----------
     Asked separately from "see", so a slow answer from Plausible never holds up the rest. Q is what is being looked at:
     which days, and the filters (rows that were tapped). */
  const Q = { range: '30d', from: '', to: '', filters: [] };
  const KIND = { country: 'Country', city: 'City', source: 'Came from', page: 'Page', entry: 'Entry page', exit: 'Exit page', device: 'Device', browser: 'Browser', os: 'System' };
  const LISTS = [['country', 'Countries'], ['city', 'Cities'], ['source', 'Came from'], ['page', 'Top pages'], ['entry', 'Entry pages (first page)'], ['exit', 'Exit pages (last page)'], ['device', 'Devices'], ['browser', 'Browsers'], ['os', 'Systems']];
  let vData = null, vAsk = 0;
  function filterBar() {
    const bar = $('vfilters');
    bar.textContent = '';
    bar.hidden = !Q.filters.length;
    if (!Q.filters.length) return;
    bar.append(el('span', 'muted', 'Only:'));
    Q.filters.forEach(([k, v], i) => {
      const chip = el('span', 'chip');
      const x = el('button', '', '✕');
      x.type = 'button'; x.setAttribute('aria-label', 'Remove filter ' + KIND[k] + ' ' + v);
      x.addEventListener('click', () => { Q.filters.splice(i, 1); visits(); });
      chip.append(el('span', '', KIND[k] + ': ' + v), x);
      bar.append(chip);
    });
    const all = el('button', 'btn small', 'Show everyone');
    all.type = 'button';
    all.addEventListener('click', () => { Q.filters = []; visits(); });
    bar.append(all);
  }
  async function visits() {
    const say = $('vsay'), ask = ++vAsk;
    filterBar();
    say.textContent = 'Loading…';
    let v = null, why = 'error', text = '';
    try {
      const r = await call('visits', { range: Q.range, from: Q.from, to: Q.to, filters: Q.filters });
      v = r.visits; why = r.why; text = r.text || '';
    } catch (e) {
      if (e.kind === 'wrong' || e.kind === 'wait') return;
      why = e.text === 'Bad request' ? 'old' : 'error'; text = e.text || '';
    }
    if (ask !== vAsk) return; // A newer question was asked meanwhile.
    vData = v;
    ['vtiles', 'vchart', 'vlists', 'vhint'].forEach((id) => { $(id).hidden = !v; });
    $('vtiles').textContent = ''; $('vlists').textContent = ''; say.textContent = '';
    if (!v) {
      if (why === 'nokey') say.textContent = 'Add your Plausible API key in Cloudflare once: Workers & Pages > spring-morning-a0d9 > Settings > Variables and Secrets > Add. Type: Secret. Name: PLAUSIBLE_KEY. Value: the key. Then press Deploy and Refresh here.';
      else say.textContent = {
        old: 'The leaderboard server needs the newest worker.js before it can show visitors.',
        badkey: 'Plausible did not accept the key. Make a new API key in Plausible and put it in PLAUSIBLE_KEY in Cloudflare.',
        plan: 'Plausible says your plan does not include the Stats API.',
      }[why] || 'Plausible could not answer right now. ' + text;
      return;
    }
    const span = v.from === v.to ? dayText(v.from) : dayText(v.from) + ' to ' + dayText(v.to);
    say.textContent = span + (Q.filters.length ? ', only the visitors in the filter.' : '.');
    // Tiles, each with an arrow against the same number of days just before.
    const [vis, pv, dur, bounce] = v.totals, [pVis, pPv, pDur, pBounce] = v.prev;
    const tile = (label, shown, note, now, was, lowerIsBetter) => {
      const d = el('div', 'tile'), n = el('span', 'tnote');
      d.append(el('span', 'tlabel', label), el('b', 'tnum', shown));
      if (was > 0 && now !== was) {
        const pct = Math.round(Math.abs(now - was) / was * 100), up = now > was;
        n.append(el('span', up === !lowerIsBetter ? 'up' : 'down', (up ? '▲ ' : '▼ ') + pct + '%'), ' ' + note);
      } else n.append(note);
      d.append(n);
      $('vtiles').append(d);
    };
    const days = v.series.length && v.interval === 'day' ? v.series.length : Math.round((Date.parse(v.to) - Date.parse(v.from)) / DAY) + 1;
    const before = days === 1 ? 'vs. the day before' : 'vs. the ' + num(days) + ' days before';
    tile('Visitors', num(vis), before, vis, pVis);
    tile('Pages viewed', num(pv), before, pv, pPv);
    tile('Time per visit', Math.floor(dur / 60) + ' min ' + String(Math.round(dur % 60)).padStart(2, '0') + ' s', before, dur, pDur);
    tile('Left after one page', Math.round(bounce) + '%', before, bounce, pBounce, true);
    drawVisits();
    // The lists. A tap on a row shows only those visitors.
    for (const [k, title] of LISTS) {
      const d = el('div'), ol = el('ol'), rows = v.lists[k] || [];
      d.append(el('h3', '', title));
      if (!rows.length) ol.append(el('li', 'muted', 'Nothing yet'));
      for (const [what, n] of rows) {
        const li = el('li'), b = el('button');
        b.type = 'button'; b.title = 'Only visitors with ' + KIND[k].toLowerCase() + ' ' + what;
        b.append(el('span', '', what), el('b', '', num(n)));
        b.addEventListener('click', () => {
          if (!Q.filters.some(([fk, fv]) => fk === k && fv === what) && Q.filters.length < 5) { Q.filters.push([k, what]); visits(); }
        });
        li.append(b); ol.append(li);
      }
      d.append(ol); $('vlists').append(d);
    }
  }
  // Visitors over time: one bar per hour (one day), per day, or per month (long spans).
  function drawVisits() {
    const box = $('vchart'), v = vData;
    if (!v || box.hidden || !box.clientWidth) return;
    box.textContent = '';
    const rows = v.series, W = box.clientWidth, H = 230, L = 38, R = 6, T = 22, B = 26;
    const most = Math.max(1, ...rows.map((r) => r[1]));
    const step = roundStep(most / 3), top = Math.ceil(most / step) * step;
    const y = (n) => T + (H - T - B) * (1 - n / top);
    const label = (k) => v.interval === 'hour' ? k + ':00' : v.interval === 'month' ? new Date(k + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' }) : dayText(k);
    const s = svg('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Bar chart: visitors per ' + v.interval });
    for (let n = 0; n <= top; n += step) {
      s.append(svg('line', { x1: L, x2: W - R, y1: y(n), y2: y(n), class: n ? 'gridline' : 'baseline' }));
      const t = svg('text', { x: L - 8, y: y(n) + 4, class: 'tick', 'text-anchor': 'end' });
      t.textContent = num(n); s.append(t);
    }
    const band = (W - L - R) / rows.length, bw = Math.max(2, Math.min(26, band - 2));
    const every = Math.max(1, Math.ceil(rows.length / Math.max(2, Math.floor((W - L - R) / 70))));
    const tip = el('div', 'tip'); tip.hidden = true;
    rows.forEach(([k, n, pages], i) => {
      const x = L + i * band + (band - bw) / 2, h = (H - T - B) * n / top, r = Math.min(4, bw / 2, h);
      const bar = svg('path', { class: 'bar', d: h > 0 ? `M${x},${y(0)}V${y(0) - h + r}Q${x},${y(0) - h} ${x + r},${y(0) - h}H${x + bw - r}Q${x + bw},${y(0) - h} ${x + bw},${y(0) - h + r}V${y(0)}Z` : '' });
      s.append(bar);
      if (i % every === 0) {
        const t = svg('text', { x: x + bw / 2, y: H - 7, class: 'tick', 'text-anchor': 'middle' });
        t.textContent = label(k); s.append(t);
      }
      const hit = svg('rect', { x: L + i * band, y: T - 8, width: band, height: H - T - B + 8, class: 'hit' });
      const show = () => {
        bar.classList.add('on');
        tip.textContent = '';
        tip.append(el('b', '', num(n)), el('span', '', n === 1 ? ' visitor' : ' visitors'), el('em', '', label(k) + ' · ' + num(pages) + ' pages'));
        tip.hidden = false;
        const mid = L + i * band + band / 2, half = tip.offsetWidth / 2;
        tip.style.left = Math.max(half, Math.min(W - half, mid)) + 'px';
        tip.style.top = Math.max(0, y(n) - tip.offsetHeight - 8) + 'px';
      };
      const hide = () => { bar.classList.remove('on'); tip.hidden = true; };
      hit.addEventListener('pointerenter', show); hit.addEventListener('pointerdown', show); hit.addEventListener('pointerleave', hide);
      s.append(hit);
    });
    box.append(s, tip);
  }
  $('vrange').addEventListener('change', () => {
    const r = $('vrange').value;
    $('vdays').hidden = r !== 'custom';
    if (r === 'custom') {
      const today = new Date().toISOString().slice(0, 10);
      $('vto').max = $('vfrom').max = today;
      if (!$('vto').value) $('vto').value = today;
      if (!$('vfrom').value) $('vfrom').value = new Date(Date.now() - 13 * DAY).toISOString().slice(0, 10);
      $('vfrom').focus();
      return;
    }
    Q.range = r; visits();
  });
  $('vdays').addEventListener('submit', (e) => {
    e.preventDefault();
    Q.range = 'custom'; Q.from = $('vfrom').value; Q.to = $('vto').value; visits();
  });

  /* ---------- On the site right now ----------
     Counted by the leaderboard server itself, not by Plausible: every open page tells it that it is there (js/here.js).
     Asked again every 20 seconds while this page is open and showing. r.playing: [[game, how many], ...]. An older
     server doesn't send it: its r.live is Plausible's number, which misses people, so that one is not shown. */
  function live(r) {
    const list = $('nowgames'), games = r && r.playing, n = games ? r.live : 0;
    $('now').hidden = !r;
    list.textContent = '';
    if (!games) { $('nowpeople').textContent = 'To see who is on the site now, paste the newest worker.js into Cloudflare.'; return; }
    $('nowpeople').textContent = num(n) + (r.more ? ' or more' : '') + (n === 1 ? ' person on the site now' : ' people on the site now');
    if (!n) return;
    if (!games.length) list.append('Nobody is in a game.');
    const rest = n - games.reduce((sum, g) => sum + g[1], 0);
    for (const [g, k] of games) { const s = el('span', 'chip', gname(g)); s.append(el('b', '', num(k))); list.append(s); }
    if (games.length && rest) list.append(el('span', 'muted', num(rest) + ' not in a game'));
  }
  async function askLive() {
    if (!key || document.hidden || $('app').hidden) return;
    const k = key;
    try { const r = await call('live'); live(r); if (r.wait !== undefined) waiting(r.wait); } catch (e) {
      // The password was changed: asking on with the old one would use up the tries for the new one.
      if (e.kind === 'wrong') { if (k === key) lock(SAY.wrong, true); } else live(null); // No answer: rather no number than an old one.
    }
  }
  setInterval(askLive, 20000);
  // And new private messages, every minute.
  setInterval(() => { if (key && !document.hidden && !$('app').hidden) freshTalks(); }, 60000);
  document.addEventListener('visibilitychange', askLive);

  // The 30 days up to today, oldest first: [{ day, n }] for one game, or for all of them ('').
  function series(game) {
    const sum = {};
    for (const [g, day, n] of S.plays) if (!game || g === game) sum[day] = (sum[day] || 0) + n;
    const out = [], end = Date.parse(S.today.day + 'T00:00:00Z');
    for (let i = 29; i >= 0; i--) {
      const day = new Date(end - i * DAY).toISOString().slice(0, 10);
      out.push({ day, n: sum[day] || 0 });
    }
    return out;
  }
  // A round step for the lines across the chart: 1, 2, 5, 10, 20, 50...
  function roundStep(raw) {
    const p = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1))));
    return [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw) || 10 * p;
  }
  function drawChart() {
    const box = $('chart');
    if (!S || box.hidden || !box.clientWidth) return;
    box.textContent = '';
    const days = series($('chartgame').value);
    const W = box.clientWidth, H = 230, L = 38, R = 6, T = 22, B = 26;
    const most = Math.max(1, ...days.map((d) => d.n));
    const step = roundStep(most / 3), top = Math.ceil(most / step) * step;
    const y = (n) => T + (H - T - B) * (1 - n / top);
    const s = svg('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Bar chart: games started on each of the last 30 days. The Table button shows the same numbers.' });
    for (let v = 0; v <= top; v += step) {
      s.append(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: v ? 'gridline' : 'baseline' }));
      const t = svg('text', { x: L - 8, y: y(v) + 4, class: 'tick', 'text-anchor': 'end' });
      t.textContent = num(v);
      s.append(t);
    }
    const band = (W - L - R) / days.length, bw = Math.max(2, Math.min(26, band - 2));
    const tip = el('div', 'tip'); tip.hidden = true;
    days.forEach((d, i) => {
      const x = L + i * band + (band - bw) / 2, h = (H - T - B) * d.n / top, r = Math.min(4, bw / 2, h);
      // A bar with round corners at the top only: it stands on the line at the bottom.
      const bar = svg('path', { class: 'bar', d: h > 0 ? `M${x},${y(0)}V${y(0) - h + r}Q${x},${y(0) - h} ${x + r},${y(0) - h}H${x + bw - r}Q${x + bw},${y(0) - h} ${x + bw},${y(0) - h + r}V${y(0)}Z` : '' });
      s.append(bar);
      const last = i === days.length - 1;
      if (last || (days.length - 1 - i) % 7 === 0) {
        const t = svg('text', { x: last ? W - R : x + bw / 2, y: H - 7, class: 'tick', 'text-anchor': last ? 'end' : 'middle' });
        t.textContent = last ? 'Today' : dayText(d.day);
        s.append(t);
      }
      if (last && d.n) { // Only today's bar carries its number; the rest show theirs when pointed at.
        const t = svg('text', { x: x + bw, y: y(d.n) - 6, class: 'barnum', 'text-anchor': 'end' });
        t.textContent = num(d.n);
        s.append(t);
      }
      // The whole column answers the mouse or a finger, not only the thin bar.
      const hit = svg('rect', { x: L + i * band, y: T - 8, width: band, height: H - T - B + 8, class: 'hit' });
      const show = () => {
        bar.classList.add('on');
        tip.textContent = '';
        tip.append(el('b', '', num(d.n)), el('span', '', d.n === 1 ? ' game started' : ' games started'), el('em', '', last ? 'Today, ' + dayText(d.day) : dayText(d.day)));
        tip.hidden = false;
        const mid = L + i * band + band / 2, half = tip.offsetWidth / 2;
        tip.style.left = Math.max(half, Math.min(W - half, mid)) + 'px';
        tip.style.top = Math.max(0, y(d.n) - tip.offsetHeight - 8) + 'px';
      };
      const hide = () => { bar.classList.remove('on'); tip.hidden = true; };
      hit.addEventListener('pointerenter', show);
      hit.addEventListener('pointerdown', show);
      hit.addEventListener('pointerleave', hide);
      s.append(hit);
    });
    box.append(s, tip);

    // The same numbers as a table, for the Table button.
    const tab = $('charttab');
    tab.textContent = '';
    const table = el('table', 'grid');
    const head = el('tr');
    head.append(el('th', '', 'Day'), el('th', 'r', 'Games started'));
    table.append(head);
    for (const d of days.slice().reverse()) {
      const tr = el('tr');
      tr.append(el('td', '', dayText(d.day)), el('td', 'r', num(d.n)));
      table.append(tr);
    }
    tab.append(table);
  }
  $('chartgame').addEventListener('change', drawChart);
  $('charttable').addEventListener('click', () => {
    const on = $('charttable').getAttribute('aria-pressed') !== 'true';
    $('charttable').setAttribute('aria-pressed', on ? 'true' : 'false');
    $('charttable').textContent = on ? 'Chart' : 'Table';
    $('chart').hidden = on; $('charttab').hidden = !on;
    drawChart();
  });
  let resizeTimer = 0;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { drawChart(); drawVisits(); }, 120); });

  // The table of every game. sortBy is a column's key; tapping a heading sorts by it (again: the other way round).
  let sortBy = 'month', sortDown = true;
  function gameRows() {
    const today = S.today.day, week = new Date(Date.parse(today + 'T00:00:00Z') - 6 * DAY).toISOString().slice(0, 10);
    const rows = {};
    const row = (id) => rows[id] || (rows[id] = { id, name: gname(id), today: 0, week: 0, month: 0, likes: 0, names: null, top: null, crashes: 0 });
    for (const [id] of window.ADMIN_GAMES || []) row(id);
    for (const [g, day, n] of S.plays) {
      const r = row(g);
      r.month += n;
      if (day >= week) r.week += n;
      if (day === today) r.today += n;
    }
    for (const g in S.likes) row(g).likes = S.likes[g];
    for (const g in S.boards) {
      if (/^gp./.test(g) || S.boards[g].off) continue; // The Apex GP track boards are under Scores; a game without a board has none to show.
      const r = row(g);
      r.names = S.boards[g].n; r.top = S.boards[g].top;
    }
    for (const c of S.crashes) row(c.game).crashes += c.week;
    return Object.values(rows);
  }
  function gamesTable() {
    const table = $('games'), rows = gameRows();
    table.textContent = '';
    const cols = [['name', 'Game'], ['today', 'Today'], ['week', '7 days'], ['month', '30 days'], ['likes', 'Likes'], ['names', 'Names'], ['top', 'Record'], ['crashes', 'Crashes, 7 days']];
    const head = el('tr');
    for (const [k, label] of cols) {
      const th = el('th', k === 'name' || k === 'top' ? '' : 'r');
      if (k === 'top') th.textContent = label;
      else {
        const b = el('button', 'sort', label + (sortBy === k ? (sortDown ? ' ▼' : ' ▲') : ''));
        b.type = 'button';
        b.addEventListener('click', () => { sortDown = sortBy === k ? !sortDown : k !== 'name'; sortBy = k; gamesTable(); });
        th.append(b);
        if (sortBy === k) th.setAttribute('aria-sort', sortDown ? 'descending' : 'ascending');
      }
      if (k === 'week' || k === 'names') th.classList.add('wide');
      head.append(th);
    }
    table.append(head);
    rows.sort((a, b) => {
      const x = a[sortBy], y = b[sortBy];
      const d = sortBy === 'name' ? (x < y ? -1 : x > y ? 1 : 0) : (x || 0) - (y || 0);
      return (sortDown ? -d : d) || (a.name < b.name ? -1 : 1);
    });
    const most = Math.max(1, ...rows.map((r) => r.month));
    for (const r of rows) {
      const tr = el('tr');
      const first = el('td');
      const open = el('button', 'name', r.name);
      open.type = 'button'; open.title = 'Open the ' + r.name + ' leaderboard';
      open.addEventListener('click', () => { tab('scores'); pickBoard(r.id === 'gp' ? 'gpharbour' : r.id); });
      first.append(open);
      // 30 days: the number, and a thin bar so the games can be compared at a glance.
      const month = el('td', 'r meter');
      const fill = el('i');
      fill.style.width = Math.round(100 * r.month / most) + '%';
      month.append(el('span', '', num(r.month)), fill);
      const top = el('td', 'rec');
      if (r.top) top.append(nameBtn(r.top[0]), el('span', 'muted', ' ' + points(r.id, r.top[1])));
      else top.append(el('span', 'muted', r.id === 'gp' ? 'one board per track' : r.names === null ? 'no leaderboard' : 'no scores yet'));
      const crash = el('td', 'r' + (r.crashes ? ' bad' : ''), r.crashes ? '⚠ ' + num(r.crashes) : '0');
      const week = el('td', 'r wide', num(r.week)), names = el('td', 'r wide', r.names === null ? '–' : num(r.names));
      tr.append(first, el('td', 'r', num(r.today)), week, month, el('td', 'r', num(r.likes)), names, top, crash);
      table.append(tr);
    }
  }

  /* ---------- Scores ---------- */
  const removeBtn = (game, name, score) => {
    const b = el('button', 'btn small', 'Remove');
    b.type = 'button'; b.setAttribute('aria-label', 'Remove ' + name + "'s " + gname(game) + ' score');
    b.addEventListener('click', () => act('remove', { game, name }, () => {
      toast('Removed ' + name + "'s " + gname(game) + ' score (' + points(game, score) + ').', 'Undo', () => act('restore', { game, name }, () => toast('Put back.')));
    }));
    return b;
  };
  let allNewest = false; // The list starts short; "Show more" opens the rest.
  function newest() {
    const ul = $('newest'), SHORT = 12;
    ul.textContent = '';
    if (!S.newest.length) ul.append(empty('No scores yet.'));
    for (const r of allNewest ? S.newest : S.newest.slice(0, SHORT)) {
      const li = el('li');
      const main = el('span', 'what');
      if (r.near) { const f = el('span', 'flag', '!'); f.title = 'Close to the most the server allows for this game'; main.append(f); }
      main.append(nameBtn(r.name), el('span', 'sc', points(r.game, r.score)), el('span', 'muted', gname(r.game)));
      li.append(main, el('span', 'when muted', ago(r.at, S.now)), removeBtn(r.game, r.name, r.score));
      ul.append(li);
    }
    if (!allNewest && S.newest.length > SHORT) {
      const li = el('li', 'more'), more = el('button', 'btn small', 'Show ' + (S.newest.length - SHORT) + ' more');
      more.type = 'button';
      more.addEventListener('click', () => { allNewest = true; newest(); });
      li.append(more); ul.append(li);
    }
  }
  let boardRows = null;
  function boardList() {
    const sel = $('boardgame'), was = sel.value;
    sel.textContent = '';
    const ids = Object.keys(S.boards).filter((g) => !S.boards[g].off).sort((a, b) => (gname(a) < gname(b) ? -1 : 1));
    for (const g of ids) {
      const o = el('option', '', gname(g) + ' (' + S.boards[g].n + ')');
      o.value = g;
      sel.append(o);
    }
    if (ids.includes(was)) sel.value = was;
    else if (ids.length) sel.value = ids.reduce((a, g) => (S.boards[g].n > S.boards[a].n ? g : a)); // Starts on the board with the most names.
  }
  async function loadBoard() {
    const game = $('boardgame').value, ul = $('board');
    if (!game) return;
    try {
      const r = await call('board', { game });
      if ($('boardgame').value !== game) return; // Another board was picked meanwhile.
      boardRows = r.rows;
      ul.textContent = '';
      $('boardsay').textContent = r.total > r.rows.length ? 'The first ' + r.rows.length + ' of ' + r.total + ' names.' : r.total === 1 ? 'The only name on the board.' : 'All ' + r.total + ' names on the board, not only the top 10.';
      if (!r.rows.length) { $('boardsay').textContent = ''; ul.append(empty('Nobody is on this board yet.')); }
      r.rows.forEach(([name, score, at], i) => {
        const li = el('li');
        const main = el('span', 'what');
        main.append(el('span', 'rank', i + 1), nameBtn(name), el('span', 'sc', points(game, score)));
        li.append(main, el('span', 'when muted', ago(at, S.now)), removeBtn(game, name, score));
        ul.append(li);
      });
    } catch (e) { if (e.kind === 'wrong' || e.kind === 'wait') lock(SAY[e.kind], true); else toast(SAY[e.kind] || SAY.error); }
  }
  function pickBoard(game) {
    if ([...$('boardgame').options].some((o) => o.value === game)) $('boardgame').value = game;
    loadBoard();
  }
  $('boardgame').addEventListener('change', loadBoard);
  // Scores the server could not see coming from a real game, and that would be in a top 10.
  function held() {
    const ul = $('held'), list = S.held || [];
    ul.textContent = '';
    $('heldbox').hidden = !list.length;
    $('heldcount').hidden = !list.length; $('heldcount').textContent = num(list.length);
    for (const r of list) {
      const li = el('li'), main = el('span', 'what');
      main.append(nameBtn(r.name), el('span', 'sc', points(r.game, r.score)), el('span', 'muted', gname(r.game) + ' · ' + (r.why === 'fast' ? 'too many points for the time' : 'no proof of a real game')));
      const yes = el('button', 'btn small', 'Put on the board'), no = el('button', 'btn small danger', 'Delete');
      yes.type = no.type = 'button';
      yes.addEventListener('click', () => act('heldok', { game: r.game, name: r.name }, (a) => toast(a.kept ? r.name + ' has a better score there already, so that one stays.' : r.name + "'s score is on the board.")));
      no.addEventListener('click', () => act('heldno', { game: r.game, name: r.name }, () => toast('Deleted.')));
      li.append(main, el('span', 'when muted', ago(r.at, S.now)), yes, no);
      ul.append(li);
    }
  }
  function bin() {
    const ul = $('bin');
    ul.textContent = '';
    if (!S.bin.length) ul.append(empty('Nothing has been removed.'));
    for (const r of S.bin) {
      const li = el('li');
      const main = el('span', 'what');
      main.append(nameBtn(r.name), el('span', 'sc', points(r.game, r.score)), el('span', 'muted', gname(r.game)));
      const back = el('button', 'btn small', 'Put back');
      back.type = 'button';
      back.addEventListener('click', () => act('restore', { game: r.game, name: r.name }, (a) => toast(a.kept ? r.name + ' has set a better score since, so that one stays.' : 'Put back.')));
      li.append(main, el('span', 'when muted', 'removed ' + ago(r.gone, S.now)), back);
      ul.append(li);
    }
  }

  /* ---------- Names ---------- */
  let whoName = '';
  async function showWho(name) {
    const box = $('who');
    whoName = name;
    let r;
    try { r = await call('name', { name }); } catch (e) {
      if (e.kind === 'wrong' || e.kind === 'wait') lock(SAY[e.kind], true); else toast(e.text || SAY[e.kind] || SAY.error);
      return;
    }
    if (whoName !== name) return;
    box.textContent = ''; box.hidden = false;
    const head = el('div', 'whohead');
    head.append(el('h3', '', r.name));
    if (r.banned) head.append(el('span', 'tag bad', '⛔ Banned'));
    else if (r.made) head.append(el('span', 'tag', 'Name taken ' + ago(r.made, S.now)));
    else head.append(el('span', 'tag', 'Nobody has this name'));
    if (r.saved) head.append(el('span', 'tag', 'Scores saved for other devices'));
    box.append(head);
    const ul = el('ul', 'rows');
    if (!r.scores.length) ul.append(empty(r.banned ? 'Off every board.' : 'On no board.'));
    for (const sc of r.scores) {
      const li = el('li');
      const main = el('span', 'what');
      main.append(el('span', 'rank', '#' + sc.rank), el('span', '', gname(sc.game)), el('span', 'sc', points(sc.game, sc.score)));
      li.append(main, el('span', 'when muted', ago(sc.at, S.now)), removeBtn(sc.game, r.name, sc.score));
      ul.append(li);
    }
    box.append(ul);
    const btns = el('div', 'whobtns');
    const mk = (text, cls) => { const b = el('button', 'btn small' + (cls ? ' ' + cls : ''), text); b.type = 'button'; return b; };
    if (r.scores.length) btns.append(sure(mk('Take off every board'), () => act('wipe', { name: r.name }, (a) => toast(r.name + ' is off ' + a.n + (a.n === 1 ? ' board.' : ' boards.') + ' The scores are under Removed scores.'))));
    if (r.made && !r.banned) btns.append(sure(mk('Reset the PIN'), () => act('pin', { name: r.name }, () => toast('The PIN is gone. The next player to type ' + r.name + ' picks a new one, so tell them to do it now.'))));
    if (r.banned) btns.append(sure(mk('Lift the ban'), () => act('unban', { name: r.name }, () => toast(r.name + ' can be used again.')), LIFT));
    else btns.append(sure(mk('Ban this name', 'danger'), () => act('ban', { name: r.name }, () => toast(r.name + ' is banned and off every board.'))));
    // Everything saved about a player, for good (contact.html says a player can ask for this).
    if (S.v >= 2 && (r.made || r.saved || r.scores.length)) {
      btns.append(sure(mk('Delete this player', 'danger'), () => act('delete', { name: r.name }, (a) => {
        toast('Everything saved about ' + r.name + ' is deleted.' + (a.banned ? ' The name stays banned.' : ''));
      }), 'Delete it all for good?'));
    }
    box.append(btns);
  }
  $('find').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = $('q').value.trim(), box = $('found'), say = $('findsay');
    box.textContent = '';
    if (!q) return;
    try {
      const r = await call('find', { q });
      say.textContent = r.names.length ? (r.names.length === 1 ? '' : r.names.length + (r.more ? ' or more' : '') + ' names. Pick one:') : 'No name has "' + q.toUpperCase() + '" in it.';
      for (const n of r.names) box.append(nameBtn(n));
      if (r.names.length === 1) showWho(r.names[0]); else { $('who').hidden = true; whoName = ''; }
    } catch (err) { if (err.kind === 'wrong' || err.kind === 'wait') lock(SAY[err.kind], true); else toast(err.text || SAY[err.kind] || SAY.error); }
  });
  $('banform').addEventListener('submit', (e) => { e.preventDefault(); if ($('banname').value.trim()) $('banbtn').click(); }); // Enter counts as the first tap.
  $('banname').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.repeat) e.preventDefault(); }); // Enter held down is one tap too.
  sure($('banbtn'), () => {
    const name = $('banname').value.trim();
    if (name) act('ban', { name }, (r) => { $('banname').value = ''; toast(r.name + ' is banned and off every board.'); });
  });
  function banned() {
    const ul = $('banned');
    ul.textContent = '';
    if (!S.banned.length) ul.append(empty('No name is banned.'));
    for (const b of S.banned) {
      const li = el('li');
      const main = el('span', 'what');
      main.append(nameBtn(b.name));
      const un = el('button', 'btn small', 'Lift the ban');
      un.type = 'button';
      sure(un, () => act('unban', { name: b.name }, () => toast(b.name + ' can be used again.')), LIFT);
      li.append(main, el('span', 'when muted', 'banned ' + ago(b.at, S.now)), un);
      ul.append(li);
    }
  }

  /* ---------- Crashes ---------- */
  function crashes() {
    const table = $('crashlist');
    table.textContent = '';
    const total = S.crashes.reduce((n, c) => n + c.week, 0);
    $('crashcount').hidden = !total; $('crashcount').textContent = num(total);
    $('clearcrashes').hidden = !S.crashes.length;
    if (!S.crashes.length) {
      const tr = el('tr'), td = el('td', 'none', 'No game has crashed in the last 30 days.');
      tr.append(td); table.append(tr);
      return;
    }
    const head = el('tr');
    head.append(el('th', '', 'Game'), el('th', '', 'What the error said'), el('th', 'r', '7 days'), el('th', 'r wide', '30 days'), el('th', 'r', 'Last time'));
    table.append(head);
    for (const c of S.crashes) {
      const tr = el('tr');
      tr.append(el('td', '', gname(c.game)), el('td', 'err', c.text), el('td', 'r' + (c.week ? ' bad' : ''), num(c.week)), el('td', 'r wide', num(c.n)), el('td', 'r muted', ago(c.last, S.now)));
      table.append(tr);
    }
  }
  sure($('clearcrashes'), () => act('clear', {}, () => toast('The crash list is empty.')));

  /* ---------- Messages: Talk to Jurtu ----------
     The players' private chats (leaderboard/worker.js, "Talk to Jurtu: the owner's side"). The server sends a made-up name for
     each player and never says who it is. What a player wrote is only ever shown as plain text, and links in it are not made
     clickable, so a nasty message can't do anything here.
     M: what is being looked at. box: wait (the player wrote last), answered, done or spam. ask and open count how often a list
     and a chat were asked for, so an answer that comes too late is left alone. on: null until the server has said it. */
  const M = { box: 'wait', kind: '', list: [], more: false, chat: null, ask: 0, open: 0, on: null, loaded: false, counts: [], drafts: {}, mids: {} };
  const BOXES = [['wait', 'Waiting for you'], ['answered', 'Answered'], ['done', 'Solved'], ['spam', 'Spam']];
  const KINDS = [['bug', 'Bug'], ['game', 'Game idea'], ['feature', 'Feature'], ['feedback', 'Feedback'], ['other', 'Something else']];
  const kindName = (k) => (KINDS.find((x) => x[0] === k) || [0, k])[1];
  const NOTHING = { wait: 'Nobody is waiting for an answer.', answered: 'No chats here. A chat you answered waits here until the player writes again.', done: 'No solved chats.', spam: 'No spam. Messages with many links, or the same text from many players, land here.' };
  const button = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; };
  function waiting(n) {
    const c = $('waitcount');
    c.hidden = !n; c.textContent = num(n);
    document.title = (n ? '(' + num(n) + ') ' : '') + 'Admin · jurtu.com';
  }
  const talkOops = (e) => {
    if (e.kind === 'wrong' || e.kind === 'wait') { lock(SAY[e.kind], true); return; }
    toast(S && S.v < 3 ? 'The leaderboard server needs the newest worker.js before it has messages.' : e.text || SAY[e.kind] || SAY.error);
  };
  // Loads the list. quiet: the check every minute, which says nothing when it can't reach the server.
  async function loadTalks(quiet, more) {
    if (!key) return; // Locked in the meantime.
    const ask = ++M.ask;
    if (S && S.v < 3) { M.list = []; paintTalks(); return; }
    try {
      const r = await call('talks', { box: M.box, kind: M.kind || undefined, from: more ? M.list.length : 0 });
      if (ask !== M.ask) return;
      const had = more ? M.list.filter((t) => !r.talks.some((x) => x.id === t.id)) : [];
      Object.assign(M, { list: had.concat(r.talks), more: r.more, on: r.on, counts: r.counts, now: r.now, loaded: true });
      waiting(r.counts.reduce((n, c) => n + (c[0] === 'wait' ? c[2] : 0), 0));
      paintTalks();
    } catch (e) { if (ask === M.ask && !quiet) { talkOops(e); if (key && !M.loaded) { $('talks').textContent = ''; $('talks').append(empty('Could not load. Tap the list again.')); } } }
  }
  function paintTalks() {
    const boxes = $('talkboxes'), ul = $('talks'), pick = $('talkkind');
    const count = (box, kind) => M.counts.reduce((n, c) => n + (c[0] === box && (!kind || c[1] === kind) ? c[2] : 0), 0);
    boxes.textContent = '';
    for (const [box, label] of BOXES) {
      const b = button('btn small', label + (count(box) ? ' ' + num(count(box)) : ''), () => { M.box = box; M.list = []; M.more = M.loaded = false; loadTalks(); paintTalks(); });
      b.setAttribute('aria-pressed', String(M.box === box)); boxes.append(b);
    }
    pick.textContent = '';
    const all = el('option', '', 'Every kind'); all.value = ''; pick.append(all);
    for (const [k, label] of KINDS) { const n = count(M.box, k), o = el('option', '', label + (n ? ' (' + num(n) + ')' : '')); o.value = k; pick.append(o); }
    pick.value = M.kind;
    ul.textContent = '';
    if (S && S.v < 3) ul.append(empty('The leaderboard server needs the newest worker.js before it has messages.'));
    else if (!M.list.length) ul.append(empty(!M.loaded ? 'Loading…' : M.kind ? 'No chats of this kind here.' : NOTHING[M.box]));
    for (const t of M.list) {
      const li = el('li'), b = button('talkrow' + (t.fresh ? ' fresh' : ''), undefined, () => openTalk(t.id)), top = el('span', 'talktop');
      top.append(el('span', 'tag k-' + t.kind, kindName(t.kind)), el('b', '', t.as), el('span', 'when muted', ago(t.last, M.now)));
      b.append(top, el('span', 'talkline', (t.mine ? 'You: ' : '') + t.newest));
      if (M.chat && M.chat.id === t.id) b.setAttribute('aria-current', 'true');
      li.append(b); ul.append(li);
    }
    if (M.more) { const li = el('li', 'more'); li.append(button('btn small', 'Show more', () => loadTalks(false, true))); ul.append(li); }
    $('talkpause').parentNode.hidden = M.on === null;
    $('talkstate').textContent = M.on ? 'Players can send messages.' : 'Paused: nobody can send messages, and new visitors don’t see the button.';
    $('talkpause').textContent = M.on ? 'Pause' : 'Turn on again';
  }
  async function openTalk(id) {
    const ask = ++M.open; let r;
    try { r = await call('talk', { talk: id }); } catch (e) { if (ask === M.open) goneTalk(e, id); return; }
    if (ask !== M.open) return;
    M.chat = r.talk;
    const row = M.list.find((t) => t.id === id); if (row) row.fresh = 0;
    paintTalks(); paintChat(true);
    if (matchMedia('(max-width: 860px)').matches) $('chat').scrollIntoView({ block: 'start' });
  }
  function goneTalk(e, id) {
    if (e.gone) { if (M.chat && M.chat.id === id) { M.chat = null; paintChat(); } loadTalks(true); toast(e.text); } else talkOops(e);
  }
  // One change to the open chat. The server answers with the chat as it is now.
  let talkBusy = false;
  const BUSY = 'Not done yet: the last one is still on its way to the server. Try again in a moment.';
  async function talkAct(name, more, done) {
    if (talkBusy) { toast(BUSY); return; }
    if (!M.chat) return;
    talkBusy = true; document.body.classList.add('busy');
    const id = M.chat.id;
    try {
      const r = await call(name, Object.assign({ talk: id }, more));
      if (M.chat && M.chat.id === id) M.chat = r.talk || null;
      if (done) done();
      paintChat(true); loadTalks(true);
    } catch (e) { goneTalk(e, id); }
    talkBusy = false; document.body.classList.remove('busy');
  }
  let chatShown = '';
  function paintChat(jump) {
    const box = $('chat'), c = M.chat;
    $('messages').classList.toggle('reading', !!c);
    if (!c) { chatShown = ''; box.textContent = ''; box.append(el('p', 'muted small', 'Tap a chat to read it.')); return; }
    const now = JSON.stringify(c);
    if (now === chatShown && !jump) return;
    const typing = box.contains(document.activeElement) && document.activeElement.id === 'answer', at = typing ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
    // Somebody who is reading older messages stays where they are.
    const was = box.querySelector('.talklog'), stay = !jump && was && was.scrollHeight - was.scrollTop - was.clientHeight > 90 ? was.scrollTop : -1;
    chatShown = now; box.textContent = '';
    const head = el('div', 'phead'), who = el('div', 'whohead');
    who.append(el('h2', '', c.as), el('span', 'tag' + (c.state === 'spam' ? ' bad' : ''), c.blocked ? 'Blocked' : c.state === 'done' ? 'Solved' : c.state === 'spam' ? 'Spam' : c.msgs.length && !c.msgs[c.msgs.length - 1].me ? 'Waiting for you' : 'Answered'));
    if (c.chats > 1) who.append(el('span', 'tag', num(c.chats) + ' chats'));
    const pick = el('select'); pick.setAttribute('aria-label', 'What it is about');
    for (const [k, label] of KINDS) { const o = el('option', '', label); o.value = k; pick.append(o); }
    pick.value = c.kind; pick.addEventListener('change', () => talkAct('talkset', { kind: pick.value }));
    head.append(button('btn small talkback', '◀ All messages', () => { M.open++; M.chat = null; paintChat(); paintTalks(); }), who, pick);
    const log = el('div', 'talklog'); log.tabIndex = 0; log.setAttribute('role', 'log'); log.setAttribute('aria-label', 'Messages');
    let lastRead = -1; c.msgs.forEach((m, i) => { if (m.read) lastRead = i; });
    c.msgs.forEach((m, i) => {
      const d = el('div', 'talkmsg' + (m.me ? ' me' : ''));
      d.append(el('span', 'vh', m.me ? 'You: ' : c.as + ': '), el('p', '', m.text), el('span', 'muted', new Date(m.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + (i === lastRead ? ' · read' : '')));
      log.append(d);
    });
    // The answer.
    const form = el('form', 'answer'), label = el('label', 'vh', 'Your answer'), text = el('textarea'), row = el('div', 'whobtns');
    text.id = 'answer'; label.htmlFor = 'answer'; text.rows = 3; text.maxLength = 4000; text.placeholder = 'Write an answer'; text.value = M.drafts[c.id] || '';
    text.addEventListener('input', () => { M.drafts[c.id] = text.value; });
    const reply = async (done) => {
      if (talkBusy) { if (!text.readOnly) toast(BUSY); return; } // readOnly: a double click, this answer is the one on its way.
      const said = text.value.trim(); if (!said) { text.focus(); return; }
      // The same answer keeps its id until it has arrived, so a bad connection can't send it twice.
      const mid = M.mids[c.id] && M.mids[c.id].said === said ? M.mids[c.id] : (M.mids[c.id] = { said, mid: crypto.randomUUID() });
      text.readOnly = true;
      await talkAct('talkreply', { text: said, mid: mid.mid, done }, () => {
        delete M.drafts[c.id]; delete M.mids[c.id];
        const now = M.chat && M.chat.id === c.id ? M.chat.msgs.slice(c.msgs.length) : null; // null: another chat is open by now.
        toast(now && now.some((m) => !m.me) ? 'Sent. But the player had just written something new: read it above your answer.' : 'Sent' + (now ? '' : ' to ' + c.as) + (done ? ' and solved.' : '.'));
      });
      text.readOnly = false;
    };
    form.addEventListener('submit', (e) => { e.preventDefault(); reply(false); });
    text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); reply(false); } });
    const send = el('button', 'btn main', 'Reply'); send.type = 'submit';
    row.append(send, button('btn', 'Reply and mark solved', () => reply(true)));
    form.append(label, text, el('p', 'muted small', c.blocked ? 'This player is blocked: they can read your answer but not write back.' : (c.told ? 'The player gets a notification.' : 'The player sees a red dot on the site.') + ' They only see the name Jurtu. Many players are young, so don’t ask for a real name, age, photo, address or contact details.'), row);
    // Everything else.
    const btns = el('div', 'whobtns talkbtns');
    if (c.state === 'spam') { if (!c.blocked) btns.append(button('btn small', 'Not spam', () => talkAct('talkset', { state: 'open' }, () => toast('Back with the other messages.')))); } else {
      btns.append(button('btn small', c.state === 'done' ? 'Open again' : 'Mark solved', () => talkAct('talkset', { state: c.state === 'done' ? 'open' : 'done' })));
      btns.append(button('btn small', 'Spam', () => talkAct('talkset', { state: 'spam' }, () => toast('Moved to Spam. It is deleted after 30 days.'))));
    }
    btns.append(c.blocked ? button('btn small', 'Unblock player', () => talkAct('talkblock', { on: false }, () => toast(c.as + ' can write again.')))
      : sure(button('btn small danger', 'Block player'), () => talkAct('talkblock', { on: true }, () => toast(c.as + ' is blocked in that browser.')), 'All their chats go to Spam, and that browser can’t write any more (another one still can). Sure?'));
    btns.append(sure(button('btn small danger', 'Delete chat'), () => talkAct('talkdelete', {}, () => { delete M.drafts[c.id]; toast('The chat is deleted.'); }), 'Gone for the player too. Sure?'));
    box.append(head, log, form, btns);
    log.scrollTop = stay < 0 ? log.scrollHeight : stay;
    if (typing) { text.focus(); text.setSelectionRange(...at); }
  }
  $('talkkind').addEventListener('change', () => { M.kind = $('talkkind').value; M.list = []; M.more = M.loaded = false; loadTalks(); paintTalks(); });
  $('talkpause').addEventListener('click', async () => {
    try { M.on = (await call('talkpause', { on: M.on })).on; paintTalks(); toast(M.on ? 'Players can send messages again.' : 'Paused. Reading and answering still work.'); } catch (e) { talkOops(e); }
  });
  // Every minute while this page is open: is there something new?
  async function freshTalks() {
    if ($('messages').hidden || talkBusy) return;
    if (M.list.length <= 50) await loadTalks(true); // Not after "Show more": the list would jump back to its start.
    const was = M.chat, id = was && was.id; if (!id) return;
    try { const r = await call('talk', { talk: id }); if (M.chat === was && !talkBusy) { M.chat = r.talk; paintChat(); } } catch (e) { if (e.gone) goneTalk(e, id); }
  }

  /* ---------- Everything ---------- */
  function paint() {
    const when = new Date(S.now).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    $('state').textContent = 'Server is answering · updated ' + when;
    const banner = $('banner');
    banner.hidden = !(S.v < V);
    if (S.v < V) banner.textContent = 'The leaderboard server is running older code than this page, so some parts may be empty. It updates when leaderboard/worker.js is deployed in Cloudflare.';
    // The game picker of the chart keeps its choice when the numbers are loaded again.
    const pick = $('chartgame'), was = pick.value;
    pick.textContent = '';
    const all = el('option', '', 'All games'); all.value = '';
    pick.append(all);
    for (const [id, name] of window.ADMIN_GAMES || []) { const o = el('option', '', name); o.value = id; pick.append(o); }
    pick.value = was;
    tiles(); drawChart(); gamesTable();
    held(); newest(); boardList(); bin();
    banned(); crashes();
    waiting(S.wait || 0);
    if (!$('messages').hidden) loadTalks();
    if (!$('scores').hidden || boardRows) loadBoard();
    if (whoName && !$('who').hidden) showWho(whoName);
  }
  $('refresh').addEventListener('click', async () => {
    $('state').textContent = 'Loading…';
    try { S = await call('see'); paint(); visits(); askLive(); freshTalks(); } catch (e) {
      if (e.kind === 'wrong' || e.kind === 'wait') lock(SAY[e.kind], true); else $('state').textContent = SAY[e.kind] || SAY.error;
    }
  });

  // Going to another page in this tab locks the admin page: browsers keep a page for the Back button just as it was left.
  window.addEventListener('pagehide', () => { if (key) lock(''); });
  $('key').focus();
})();
