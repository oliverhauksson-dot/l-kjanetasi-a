/* Jurtu Rivals, the page jurtu.com/rivals/ (rivals/index.html): a match that lasts a week, between two friends or in a group.
   Five games, three tries in each, the best try counts, and who wins the most games wins the week. In a group of up to 12 players
   you get a point for every player you beat in a game, and most points win the week. The leaderboard server keeps
   the links, the tries and the results (leaderboard/worker.js, "Jurtu Rivals" at the end of that file: it also says what every
   answer looks like). This file shows them, and opens the games as tries (js/arcade.js, "A try in Jurtu Rivals").
   What can be on the screen (screenNow() picks one):
     invited   somebody opened a friend's link, jurtu.com/rivals/?with=<code>
     start     the first time: what Rivals is, and a pic, a name and a PIN to pick
     alone     no match this week: send the link, ask an old rival for a rematch, or play your own tries already
     match     this week's match
     result    how a match ended, and what it brought. Shown once
     joining   somebody opened the link of a group, jurtu.com/rivals/?group=<code>
     group     this week in a group: its table, and the five games
     placed    how the week ended in a group. Shown once
     loading, offline
   The pics, the free ones and those to win here, are in js/pics.js. So is the box that opens with a tap on your own pic. */
(function rivals(loaded) {
  const A = window.Arcade, root = document.getElementById('rv'), chip = document.getElementById('rvchip');
  if (!A || !A.openTry || !root) return;
  const DAY = 864e5, MINUTE = 60 * 1000;
  // The free profile pics. The drawings are in icons/pics/, and leaderboard/worker.js has the same list (RIVAL_PICS).
  // They are in js/pics.js now, with those to win here. A page without a tag for that file (such as an older copy that the
  // browser kept) gets it first.
  if (!A.pics) {
    if (!loaded) { const s = document.createElement('script'); s.src = A.root + 'js/pics.js'; s.onload = () => rivals(true); document.head.append(s); }
    return;
  }
  const { free: PICS, prizes: PRIZES, picker } = A.pics;
  const some = (list) => list[Math.floor(Math.random() * list.length)];
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  let me = null; // { name, pin } of the player on this device, or null.
  let see = null; // The server's last answer about this player.
  let week = null; // The week and its games for somebody without a name: the answer to "week".
  const query = new URLSearchParams(location.search);
  let code = query.get('with') || query.get('group') || ''; // From a friend's link.
  let toGroup = !!code && !query.get('with'); // It is the link of a group.
  let from = null; // Whose link that is: { name, pic }, or for a group { owner, players: [{ name, pic }] }.
  let rival = ''; // Whose match is on the screen, or else...
  let crew = ''; // ...which group (its id).
  let peek = ''; // The player of the group that was tapped, to see their scores.
  let whole = false; // Everybody in the group is on the screen, not only the first ones and those around me.
  let pick = ''; // The game that the big button starts.
  let skew = 0; // The server's clock minus the clock of this device.
  let offline = false; // The server didn't answer the last time.
  let note = ''; // A line at the top about something that just happened.
  let other = false; // Somebody else wants to sign in.
  let open = ''; // The old match that is open: its rival and week.
  let face = some(Object.keys(PICS)), faceTapped = false; // The pic that is picked in the form.
  let partied = ''; // The result that paper has already come down for.
  let asked = 0, shared = 0, touched = Date.now(); // When the server was last asked, a link was sent, and somebody last did something here.

  /* ---------- What this device keeps ----------
     Under arcade:rivals@<name>, so that two players on one device don't get mixed up:
       see    the server's last answer, so the match is there at once the next time, and skew with it
       live   { game: { week, id, on, n, run, score, sum, at } }: the tries that have no end yet. on: its game has started, so the try
              is used. Without on it was asked for but never began, and the next start of that game takes the same one
       send   [{ week, game, n, score, run, sum }]: scores that the server doesn't have yet
       seen   { rival or #group: result }: the newest result this device has shown, see mark()
       tab    what was on the screen last: a rival, or # and the id of a group
       in     the ids of the groups this device knows about. A new one was somebody else's idea, so the page says so
       pics   the pics somebody has won and has seen in the box of js/pics.js, which writes this */
  let kept = {};
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  function read() {
    let v = {};
    try { v = obj(JSON.parse(localStorage.getItem('arcade:rivals@' + me.name))); } catch (e) {}
    kept = { ...v, live: obj(v.live), send: Array.isArray(v.send) ? v.send : [], seen: obj(v.seen), pics: Array.isArray(v.pics) ? v.pics : [], in: Array.isArray(v.in) ? v.in : [] };
  }
  // Changes something. Another tab may have done so too, so it is read again first.
  function keep(change) {
    if (!me) return;
    read(); change(kept);
    try { localStorage.setItem('arcade:rivals@' + me.name, JSON.stringify(kept)); } catch (e) {} // Full: it is only kept until this page is closed.
  }

  /* ---------- The server ---------- */
  async function ask(act, more) {
    const who = me, r = await A.api('/api/rivals', { act, ...(who && { name: who.name, pin: who.pin }), ...more });
    if (r.taken && who) { A.wrongPin(who); if (who === me) { me = see = null; note = 'The PIN on this device is wrong. Type it again.'; } }
    return r;
  }
  function take(data) {
    see = data; skew = data.now - Date.now(); offline = false;
    if (crew && !group()) { turnTo(''); note = 'You are not in that group anymore.'; }
    keep((k) => { if (!k.see) k.in = groups().map((c) => c.id); k.see = data; k.skew = skew; }); // The first time on this device none of their groups is news.
    const p = A.player.get();
    if (p && p.name === data.name) A.earn(data.badges || [], due().flatMap((r) => r.got || [])); // js/progress.js. A result that is about to be shown tells about its own.
  }
  // One thing after the other: a score must be in before the next question about how things stand.
  let line = Promise.resolve();
  const inLine = (f) => (line = line.then(f).catch((e) => { console.error(e); }));

  // Sends the scores that still have to go, and gets the newest state of everything. One that still has to begin is enough.
  let next = null;
  const refresh = () => next || (next = inLine(() => { next = null; return update(); }));
  async function update() {
    asked = Date.now();
    const who = me;
    if (code && !from) await whose();
    if (!me) {
      if (!week || ended()) { const { data } = await ask('week'); offline = !data; if (data) { week = data; skew = data.now - Date.now(); } }
      paint(); return;
    }
    rescue();
    let news = false;
    for (const s of kept.send) {
      const { data, error } = await ask('score', s);
      if (me !== who) return update(); // The PIN is wrong: from here on it is a page without a name.
      if (error && A.again(error)) { offline = true; paint(); return; } // It stays in the list.
      keep((k) => { k.send = k.send.filter((o) => o.run !== s.run); }); // The server has it, or will never take it.
      if (data) { take(data); news = true; }
    }
    if (!news) {
      const { data } = await ask('see');
      if (me !== who) return update();
      if (data) take(data); else offline = true;
    }
    const put = groups().filter((c) => !kept.in.includes(c.id)); // A friend has put them in a group.
    if (put.length && !A.trying()) { put.forEach((c) => turnTo('', c.id)); note = 'You are in ' + names(put.map(nameOf)) + ' now.'; }
    paint();
  }
  // The page was closed in the middle of a try: the score so far counts. at tells if it is still being played in another tab.
  function rescue() {
    if (A.trying()) return;
    read();
    for (const [game, l] of Object.entries(kept.live)) {
      if (l.on ? Math.abs(Date.now() - l.at) < 15000 : l.week === (see || l).week) continue;
      ends(game, l, l.on ? l.score : null, l.sum);
    }
  }
  // A try has ended. score is null if there is nothing to count.
  function ends(game, l, score, sum) {
    keep((k) => {
      if (k.live[game] && k.live[game].id === l.id) delete k.live[game];
      if (score !== null && score !== undefined && !k.send.some((o) => o.run === l.run)) k.send.push({ week: l.week, game, n: l.n, score, run: l.run, sum });
    });
  }
  // Whose link was opened?
  async function whose() {
    const { data } = await ask('week', { code, ...(toGroup && { group: true }) });
    if (!data) return;
    if (!me) { week = data; skew = data.now - Date.now(); }
    if (data.from && !(me && data.from.name === me.name)) { from = data.from; return; }
    note = data.gone ? 'This link does not work anymore. Ask your friend for a new one.' : 'This is your own link. Send it to a friend!';
    linkDone();
  }
  // The link has done its work: the address becomes the plain one, so that opening it again shows the match.
  function linkDone() {
    code = ''; from = null; toGroup = false;
    try { history.replaceState(history.state, '', location.pathname); } catch (e) {}
  }

  /* ---------- How it stands ---------- */
  const now = () => Date.now() + skew;
  const plan = () => see || week; // Both have this week's games.
  const ended = () => !!plan() && now() >= plan().end;
  const lower = (g) => plan().lower.includes(g);
  const cardOf = (g) => A.card(g) || A.cards().find((c) => (c.dataset.boards || '').split(',').some((b) => b.split(':')[0] === g)); // 60-Second Rush is a board of Smoothie Slice.
  // Without what comes after a colon: "Higher or Lower: Price Edition" is four lines in a row of a match on a phone.
  const title = (g) => { const c = cardOf(g); return c ? c.querySelector('h2').textContent.split(':')[0] : g; };
  const num = (g, v) => A.fmt(g, v);
  // A player's tries are { game: [score or null, ...] }. Mine: also those that are not on the server yet.
  function mine() {
    const all = {};
    for (const g of see.games) all[g] = [...(see.mine[g] || [])];
    const put = (g, l, score) => { if (l.week === see.week && all[g] && l.n) { while (all[g].length < l.n) all[g].push(null); if (score !== null) all[g][l.n - 1] = score; } };
    for (const s of kept.send) put(s.game, s, s.score);
    for (const [g, l] of Object.entries(kept.live)) if (l.on) put(g, l, null); else if (l.week === see.week && all[g] && all[g].length === l.n) all[g].pop(); // Never began: it is still there to play.
    return all;
  }
  const best = (g, tries) => (tries[g] || []).reduce((b, s) => (s === null || (b !== null && (lower(g) ? b <= s : b >= s)) ? b : s), null);
  const left = (tries, g) => (g ? see.tries - (tries[g] || []).length : see.games.reduce((n, x) => n + left(tries, x), 0));
  // Who wins a game with the scores x and y: 1 for x, -1 for y, 0 for nobody.
  const wins = (g, x, y) => (x === y ? 0 : y === null || (x !== null && (lower(g) ? x < y : x > y)) ? 1 : -1);
  const match = (name) => (see && see.rivals.find((r) => r.name === name)) || null;
  function stand(tries, r) {
    const rows = see.games.map((g) => { const x = best(g, tries), y = r ? best(g, r.tries) : null; return { g, x, y, who: r ? wins(g, x, y) : 0 }; });
    return { rows, me: rows.filter((o) => o.who > 0).length, them: rows.filter((o) => o.who < 0).length };
  }
  // The game to play next: one I haven't tried, then one I'm losing, then one nobody wins, and last one to make safer.
  function nextGame(tries, s) {
    const can = s.rows.filter((o) => left(tries, o.g) > 0);
    const o = can.find((r) => left(tries, r.g) === see.tries) || can.find((r) => r.who < 0) || can.find((r) => r.who === 0) || can[0];
    return o ? o.g : '';
  }
  const ago = (w) => Math.round((Date.parse(see.week) - Date.parse(w)) / (7 * DAY)); // How many weeks ago that was.
  const weekName = (w) => { const n = ago(w); return n < 1 ? 'this week' : n === 1 ? 'last week' : n < 5 ? n + ' weeks ago' : new Date(w).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }); };
  // The newest result of every rival, if this device hasn't shown it yet. A game that began just before midnight can still change
  // a result for an hour. Then it is shown again. In a group the players with the same points don't always come in the same order.
  const mark = (p) => p.week + ' ' + (p.table ? [...p.table].sort((x, y) => y.points - x.points || (x.name < y.name ? -1 : 1)).map((o) => o.name + ' ' + o.points).join() : p.me + '-' + p.them);
  const keyOf = (p) => (p.table ? '#' + p.group : p.name); // A group's week has a table. No name has a # in it.
  const due = () => {
    const last = new Map();
    for (const p of see ? [...(see.weeks || []), ...see.past] : []) if (p.me !== null && !last.has(keyOf(p))) last.set(keyOf(p), p);
    return [...last.values()].filter((p) => ago(p.week) <= 2 && kept.seen[keyOf(p)] !== mark(p));
  };
  const unseen = () => due()[0] || null;
  const seen = (p) => { keep((k) => { k.seen[keyOf(p)] = mark(p); }); };
  // Who lost a week has a fish on the head until they win one: 1 for me, -1 for this rival (without a name: any rival). A draw changes nothing.
  const fish = (name) => { const p = see.past.find((o) => o.me !== o.them && (!name || o.name === name)); return p ? Math.sign(p.them - p.me) : 0; };

  /* ---------- Groups ---------- */
  const groups = () => (see && see.groups) || []; // As long as the server has no groups, nothing on the page is about them.
  const group = () => groups().find((c) => c.id === crew) || null;
  const nameOf = (c) => (me && c.owner === me.name ? 'your group' : c.owner + '\'s group');
  const nth = (n) => n + (['', 'st', 'nd', 'rd'][n] || 'th'); // There are never more than 12.
  const points = (n) => n + (n === 1 ? ' point' : ' points');
  const names = (l) => (l.length > 3 ? l.slice(0, 2).join(', ') + ' and ' + (l.length - 2) + ' more' : l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0]);
  // How a group stands: in every game a point for each player somebody beats there (groupTable() in leaderboard/worker.js counts the same way).
  //   rows: everybody with a score this week, the best first: { name, tries, best, points, place }
  //   idle: the others
  //   games: each game for me, as in stand(): { g, x, y, who } where y is the best of all the others and by who has it. And got: my points
  //          in it, place: mine, others: { name, score } of everybody else with a score in it, the best first, and next: ahead() of me
  function table(c, tries) {
    const all = c.players.map((p) => { const t = p.name === me.name ? tries : p.tries; return { name: p.name, tries: t, best: see.games.map((g) => best(g, t)), points: 0 }; });
    const rows = all.filter((p) => p.best.some((v) => v !== null)), mine = all.find((p) => p.name === me.name);
    const beaten = (p, i) => rows.filter((o) => wins(see.games[i], p.best[i], o.best[i]) > 0).length;
    for (const p of rows) p.points = see.games.reduce((n, g, i) => n + beaten(p, i), 0);
    rows.sort((a, b) => b.points - a.points);
    for (const p of rows) p.place = 1 + rows.filter((o) => o.points > p.points).length;
    const games = see.games.map((g, i) => {
      const x = mine.best[i], others = rows.filter((o) => o !== mine && o.best[i] !== null).map((o) => ({ name: o.name, score: o.best[i] })).sort((a, b) => -wins(g, a.score, b.score));
      const y = others.length ? others[0].score : null, o = { g, x, y, who: wins(g, x, y), by: others.filter((p) => p.score === y).map((p) => p.name), others };
      return { ...o, got: x === null ? 0 : beaten(mine, i), place: x === null ? 0 : 1 + others.filter((p) => wins(g, p.score, x) > 0).length, next: ahead(o, x) };
    });
    return { rows, idle: all.filter((p) => !rows.includes(p)), games, mine: rows.find((p) => p === mine) || null };
  }
  // The player just ahead of score v in one of those games: { name, score, place }, or null. place: where somebody who beats that is.
  function ahead(o, v) {
    const better = (x) => o.others.filter((p) => wins(o.g, p.score, x) > 0), near = better(v).pop();
    return near ? { ...near, place: 1 + better(near.score).length } : null;
  }
  // Who came last in a week wears the fish in that group until the next one is over. Nobody does after a draw.
  const lasts = (rows) => (rows.some((o) => o.win) ? rows.filter((o) => o.points === Math.min(...rows.map((x) => x.points))).map((o) => o.name) : []);
  const hats = (c) => { const p = (see.weeks || []).find((w) => w.group === c.id && ago(w.week) === 1); return p ? lasts(p.table) : []; };
  // Another match or group comes on the screen.
  function turnTo(name, id) {
    rival = name; crew = id || ''; pick = open = peek = ''; whole = false;
    keep((k) => { k.tab = crew ? '#' + crew : rival; if (crew && !k.in.includes(crew)) k.in.push(crew); });
  }
  const newPics = () => (see.won || []).filter((id) => PRIZES[id] && !kept.pics.includes(id));

  /* ---------- Pieces of the page ---------- */
  // el('b', { class: 'x', onclick: f }, 'words', another): a tag with what is in it. Words always go in as words, never as HTML.
  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (typeof v === 'function') n.addEventListener(k.slice(2), v);
      else if (v !== null && v !== undefined && v !== false) n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.filter((k) => k !== null && k !== undefined && k !== '' && k !== false));
    return n;
  }
  const button = (cls, words, onclick, more) => el('button', { type: 'button', class: cls, onclick, ...more }, ...[].concat(words));
  const icons = {};
  function icon(g) { // As a picture of its own, because one game's icon can be on the page more than once.
    if (!icons[g]) { const c = cardOf(g); icons[g] = c ? 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(c.querySelector('svg'))) : ''; }
    return el('img', { src: icons[g], alt: '', width: 40, height: 40 });
  }
  const PEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 20 1-4L16.5 4.5l3 3L8 19Z"/></svg>';
  const pickPic = () => A.pickPic({ closed: () => { read(); was = ''; paint(); } }); // was: a pic that was new isn't any more, so everything is painted again.
  function side(name, pic, cls, words, edit) {
    const ring = el('span', { class: 'rvring ' + cls }, cls === 'none' ? '?' : A.pic(name || '?', pic));
    if (!edit) return el('div', { class: 'rvside' }, ring, el('b', null, words));
    const pen = el('em', null); pen.innerHTML = PEN;
    ring.append(pen);
    const news = newPics().length > 0; if (news) pen.className = 'new'; // In gold when there is a pic they have won and not looked at yet.
    return button('rvside', [ring, el('b', null, words)], pickPic, { 'aria-label': 'You. Change your profile pic' + (news ? ', you have won a new one' : ''), 'data-k': 'me' });
  }
  const vs = (a, middle, b) => el('div', { class: 'rvvs' }, a, middle, b);
  const word = (t) => el('div', { class: 'rvbig word' }, t);
  function big(x, y) {
    const n = (v, o) => el('span', v > o ? { class: 'w' } : null, String(v));
    return el('div', { class: 'rvbig', role: 'img', 'aria-label': x + ' to ' + y }, n(x, y), el('i', null, '–'), n(y, x));
  }
  const dots = (used, all) => el('span', { class: 'rvdots' }, ...Array.from({ length: all }, (_, i) => el('i', i < used ? { class: 'used' } : null)));
  // One game: my score, the game, their score. o: { g, x, y, who }. used: [mine, theirs], the tries that are used (without: no dots).
  // In a group o comes from table(): then theirs is the best of all the others, with who has it, and my place and points are there too.
  function row(o, used, tap) {
    const score = (v) => { const t = v === null ? '–' : num(o.g, v); return el('b', t.length > 5 ? { class: 'long' } : null, t); };
    const cell = (cls, v, under) => el('span', { class: cls }, score(v), under);
    const pips = (n) => (n === undefined || n === null ? '' : dots(n, see.tries)), by = o.by && (o.by.length > 1 ? o.by.length + ' players' : o.by[0]);
    const place = o.place ? el('small', null, nth(o.place), el('em', null, '+' + o.got)) : '';
    const kids = [cell('me' + (o.who > 0 ? ' win' : ''), o.x, pips(used && used[0])), el('span', { class: 'rvgame' }, icon(o.g), el('span', null, el('b', null, title(o.g)), place)),
      cell('them' + (o.who < 0 ? ' win' : ''), o.y, by ? el('small', null, by) : pips(used && used[1]))];
    const n = used ? see.tries - used[0] : 0, them = o.by ? by : rival;
    if (!tap || !n) return el('div', { class: 'rvrow' }, ...kids);
    return button('rvrow', kids, tap, { 'aria-pressed': String(pick === o.g), 'data-k': o.g,
      'aria-label': title(o.g) + '. You: ' + (o.x === null ? 'no score' : num(o.g, o.x)) + (them ? '. ' + them + ': ' + (o.y === null ? 'no score' : num(o.g, o.y)) : '') + '. ' + n + (n === 1 ? ' try left' : ' tries left') });
  }
  // The first three of a group, the best one in the middle, or both of two players. rows: { name, place, points }. all: how many players there are.
  // fish: who wears it. tap(name): what a tap on one does.
  function podium(rows, all, fish, tap) {
    return el('div', { class: 'rvpod' + (all < 3 ? ' two' : '') }, ...[0, 1, 2].slice(0, all).map((i) => {
      const o = rows[i], cls = 'rvspot' + (o && o.name === me.name ? ' me' : '');
      if (!o) return el('div', { class: cls }, el('span', { class: 'rvring none' }, '?'));
      const kids = [el('span', { class: 'rvring p' + o.place + (fish.includes(o.name) ? ' fish' : '') }, A.pic(o.name, see.pics[o.name]), el('i', null, String(o.place))),
        el('b', null, o.name === me.name ? 'YOU' : o.name), el('small', null, points(o.points))];
      return tap ? button(cls, kids, tap(o.name), { 'data-k': 'p-' + o.name, 'aria-expanded': o.name === me.name ? null : String(peek === o.name) }) : el('div', { class: cls }, ...kids);
    }));
  }
  // And everyone after them, one under the other. Who has no score this week has no place either.
  function ladder(rows, fish, tap, under) {
    return !rows.length ? '' : el('div', { class: 'rvladder' }, ...rows.flatMap((o) => {
      const mine = o.name === me.name, cls = 'rvline' + (mine ? ' me' : '') + (o.place ? '' : ' idle');
      const kids = [el('i', null, o.place ? String(o.place) : '–'), el('span', fish.includes(o.name) ? { class: 'fish' } : null, A.pic(o.name, see.pics[o.name])),
        el('b', null, mine ? 'YOU' : o.name), el('small', null, o.place ? points(o.points) : 'no score yet')];
      return [tap ? button(cls, kids, tap(o.name), { 'data-k': 'p-' + o.name, 'aria-expanded': mine ? null : String(peek === o.name) }) : el('div', { class: cls }, ...kids), ...(under && peek === o.name ? [under] : [])];
    }));
  }
  // In a big group only the three around me, or the first three, and a button for the rest.
  function shortLadder(rows, all, fish, tap, under) { // all: how many players the group has.
    const i = rows.findIndex((o) => o.name === me.name), from = Math.max(0, Math.min(i - 1, rows.length - 3));
    if (rows.length < 5) return [ladder(rows, fish, tap, under)];
    return [ladder(whole ? rows : rows.slice(from, from + 3), fish, tap, under),
      button('rvalso', whole ? 'Show less' : 'Show all ' + all + ' players', () => { whole = !whole; paint(); }, { 'data-k': 'whole', 'aria-expanded': String(whole) })];
  }
  function rows(list, small) {
    list.forEach((r, i) => r.style.setProperty('--i', i));
    return el('div', { class: 'rvrows' + (small ? ' small' : '') }, ...list);
  }
  const oldRows = (p) => rows(p.games.map(([g, x, y]) => row({ g, x, y, who: wins(g, x, y) })), true);
  const five = () => el('ul', { class: 'rvfive' }, ...plan().games.map((g) => el('li', null, icon(g), title(g))));
  const lead = (head, text) => el('p', { class: 'rvlead' }, head ? el('b', null, head) : '', text);
  // A button that asks once more before it does something that can't be taken back.
  function sure(words, again, act) {
    const b = button('rvalso', words, () => {
      if (b.textContent === again) { act(b); return; }
      b.textContent = again; setTimeout(() => { if (b.textContent === again) b.textContent = words; }, 5000);
    });
    return b;
  }

  /* ---------- The link ---------- */
  const link = () => A.root + 'rivals/?with=' + see.code;
  // Opens the phone's share sheet, or copies the words on a computer.
  async function share(words, b, was) {
    shared = Date.now();
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: 'Jurtu Rivals', text: words, url: linkOn(b) }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    let ok = true;
    try { await navigator.clipboard.writeText(words + ' ' + linkOn(b)); } catch (e) { ok = false; }
    if (!ok) { note = 'Copy this link: ' + linkOn(b); paint(); return; }
    b.firstChild.textContent = 'COPIED! NOW SEND IT'; setTimeout(() => { if (b.isConnected) b.firstChild.textContent = was; }, 4000);
  }
  function invite(words, alt) {
    const b = button('rvgo' + (alt ? ' alt' : ''), [words, see.crowd ? el('small', null, '1 against 1') : ''], () => share('Play me in Jurtu Rivals! Five games, three tries each, one week.', b, words), { 'data-k': 'invite' });
    return b;
  }
  // A group has a link of its own, and its buttons carry it.
  const groupLink = (c) => new URL('./?group=' + c.code, location.href).href;
  const linkOn = (b) => b.dataset.link || link();
  function inviteGroup(c, alt) {
    const words = 'INVITE PLAYERS', free = see.crowd - c.players.length;
    const b = button('rvgo' + (alt ? ' alt' : ''), [words, el('small', null, free + ' more can join')],
      () => share('Join my group in Jurtu Rivals! Five games, three tries each, one week.', b, words), { 'data-k': 'invite-group', 'data-link': groupLink(c) });
    return b;
  }
  // The button to make a group. Everybody can have one of their own.
  function groupButton() {
    if (!see.crowd || groups().some((c) => c.owner === me.name)) return '';
    const b = button('rvgo alt', ['MAKE A GROUP', el('small', null, '2 to ' + see.crowd + ' players')], () => makeGroup(b), { 'data-k': 'make' });
    return b;
  }

  /* ---------- Name, PIN and pic ---------- */
  // What came with a result: a pic, which they can put on right away (not over the golden snake), or a badge (js/progress.js).
  function prize(id) {
    if (PRIZES[id]) {
      const on = see.pics[me.name] === id;
      return el('div', { class: 'rvprize face' }, A.drawing(id), el('p', null, el('small', null, 'NEW PIC'), el('b', null, PRIZES[id])),
        A.isGold(me.name) ? '' : button('rvwear', on ? 'YOU WEAR IT' : 'WEAR IT', () => { setPic(id); paint(); }, { disabled: on, 'data-k': 'wear-' + id }));
    }
    const [, icon, name, how] = A.badge(id);
    return el('div', { class: 'rvprize' }, el('small', null, 'NEW BADGE'), el('i', { 'aria-hidden': 'true' }, icon), el('b', null, name), el('span', null, how.replace(' in Jurtu Rivals', '')));
  }
  function prizes(ids) {
    if (!ids.length) return '';
    const faces = ids.filter((id) => PRIZES[id]), badges = ids.filter((id) => !PRIZES[id] && A.badge(id));
    return el('div', { class: 'rvprizes' }, ...faces.map(prize), badges.length ? el('div', null, ...badges.map(prize)) : '');
  }
  // The first time: a pic, and a name and a PIN if this device has none yet. Then the match with the friend whose link it was, if any.
  const known = () => !!me && !other;
  function form(words) {
    const name = el('input', { name: 'name', maxlength: 12, autocomplete: 'nickname', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'e.g. OLIVER' });
    // As everywhere on the site the PIN box is a plain box drawn as dots, not a password box (see nameForm() in js/arcade.js).
    const pin = el('input', { class: 'pin', name: 'pin', inputmode: 'numeric', pattern: '[0-9]*', maxlength: 4, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: '••••' });
    const msg = el('p', { class: 'rvmsg', 'aria-live': 'polite' }, note), go = el('button', { type: 'submit', class: 'rvgo' }, words);
    if (!other) name.value = A.player.lastName();
    const send = async (e) => {
      e.preventDefault();
      if (go.disabled) return;
      const say = (t) => { msg.textContent = t; go.disabled = false; go.textContent = words; };
      if (!known()) {
        const n = A.cleanName(name.value), p = pin.value.trim();
        if (!n) { say('Type a name first (A-Z, 0-9).'); name.focus(); return; }
        if (!/^[0-9]{4}$/.test(p)) { say('The PIN is 4 digits.'); pin.focus(); return; }
        go.disabled = true; go.textContent = 'ONE MOMENT...'; msg.textContent = '';
        const { error } = await A.signIn(n, p, A.oldName(name.value));
        if (error) { say(error); return; }
        other = false; signedIn();
      }
      go.disabled = true; go.textContent = 'ONE MOMENT...'; note = '';
      if (from) note = await accept(); else if (!see) await inLine(async () => { const { data } = await ask('see'); if (data) take(data); else offline = true; });
      // Somebody who comes from another device already has a pic: that one stays, unless another one was tapped here.
      if (me && see && (faceTapped || !see.pics[me.name])) setPic(face);
      if (!see) refresh();
      paint(true); scrollTo({ top: 0 });
    };
    return el('form', { class: 'rvform', novalidate: true, onsubmit: send },
      el('h2', null, 'Pick your pic'), picker(Object.keys(PICS), face, (id) => { face = id; faceTapped = true; const mine = root.querySelector('.rvring.me .pic'); if (mine) mine.replaceWith(A.drawing(id)); }),
      known() ? '' : el('div', { class: 'rvfields' }, el('label', null, 'Name', name), el('label', null, '4-digit PIN', pin)), msg, go,
      known() ? '' : el('p', null, 'New here? Pick any name and make up a PIN. No email needed. Played before? Use the same name and PIN.'),
      other ? button('rvalso', 'Go on as ' + me.name, () => { other = false; paint(true); }) : '');
  }
  // Shown at once, saved behind it.
  function setPic(id) {
    if (!see) return;
    see.pics[me.name] = id;
    inLine(async () => {
      const { data } = await ask('pic', { pic: id });
      if (data && see) { see.pics[me.name] = id; A.keepPic(me.name, id); keep((k) => { k.see = see; }); } else if (me) { note = 'Your new pic could not be saved. Try again in a moment.'; paint(); }
    });
  }

  /* ---------- Matches begin and end ---------- */
  // Answers what went wrong, or nothing.
  function accept() {
    let wrong = '';
    return inLine(async () => {
      const { data, error, info } = await ask(toGroup ? 'enter' : 'join', { code });
      if (data) { take(data); turnTo(data.with || '', data.group); linkDone(); return; }
      wrong = error;
      if (info && (info.gone || info.own || info.full || info.many)) linkDone();
    }).then(() => wrong);
  }
  async function again(name, b) {
    b.disabled = true;
    let wrong = '';
    await inLine(async () => { const { data, error } = await ask('rematch', { rival: name }); if (data) { take(data); turnTo(name); } else wrong = error; });
    b.disabled = false; note = wrong; paint(!wrong);
  }
  async function makeGroup(b) {
    b.disabled = true;
    let wrong = '';
    await inLine(async () => { const { data, error } = await ask('group'); if (data) { take(data); turnTo('', data.group); } else wrong = error; });
    b.disabled = false; note = wrong; paint(!wrong);
  }

  /* ---------- The screens ---------- */
  // At the top: the way from one match or group to the next, if there is more than one.
  function tabs() {
    if (see.rivals.length + groups().length < 2) return '';
    const tab = (cls, kids, name, on, key, go) => button(cls, kids, () => { go(); note = ''; paint(true); }, { 'aria-label': name, 'aria-pressed': String(on), 'data-k': key });
    return el('div', { class: 'rvwho', role: 'group', 'aria-label': 'Your rivals' },
      ...groups().map((c) => tab('many', c.players.slice(0, 3).map((p) => A.pic(p.name, see.pics[p.name])), nameOf(c), c.id === crew, 'g-' + c.id, () => turnTo('', c.id))),
      ...see.rivals.map((x) => tab(fish(x.name) < 0 ? 'fish' : '', [A.pic(x.name, see.pics[x.name])], x.name, x.name === rival, 'r-' + x.name, () => turnTo(x.name))));
  }
  function vsNow(name, gold) { // The two pics with their score. gold: 1 when I won, -1 when they did.
    const mid = name ? stand(mine(), match(name)) : null, hat = fish(name);
    return vs(side(me.name, see.pics[me.name], 'me' + (hat > 0 ? ' fish' : ''), 'YOU', true),
      name ? big(mid.me, mid.them) : word('VS'),
      name ? side(name, see.pics[name], 'them' + (hat < 0 ? ' fish' : ''), name) : side('', '', 'none', 'YOUR FRIEND'));
  }
  // The button that starts a try, with how many tries the game still has.
  function playButton(tries, alt) {
    const n = left(tries, pick), last = left(tries) === 1;
    return button('rvgo' + (alt ? ' alt' : ''), [last ? 'PLAY YOUR LAST TRY' : 'PLAY ' + title(pick).toUpperCase(), el('small', null, last ? title(pick) : 'Try ' + (see.tries - n + 1) + ' of ' + see.tries)], () => play(pick), { 'data-k': 'play' });
  }
  function gameRows(tries, s, r) {
    return rows(s.rows.map((o) => row(o, [(tries[o.g] || []).length, r ? (r.tries[o.g] || []).length : null], () => { pick = o.g; A.load(cardOf(o.g).dataset.game).catch(() => {}); paint(); })));
  }
  function choose(tries, s) {
    if (!see.games.includes(pick) || !left(tries, pick)) pick = nextGame(tries, s);
  }
  // The one line above the button. The game itself is lit up in gold and its name is on the button.
  function words(tries, s, r) {
    const theirs = left(r.tries), o = s.rows.find((x) => x.g === pick);
    if (!o && !theirs) return 'All tries are played. ' + (s.me > s.them ? 'You win the week!' : s.me < s.them ? r.name + ' wins the week.' : 'It\'s a draw!');
    if (!o) return 'You have played all your tries. ' + r.name + ' has ' + theirs + ' left.';
    if (o.who > 0) return o.y === null ? r.name + ' has no score here yet.' : 'You lead here. Make it harder to beat!';
    if (o.y === null) return 'Nobody has ' + title(pick) + ' yet.';
    const x = s.me + 1, y = s.them - (o.who < 0 ? 1 : 0);
    return 'Beat ' + num(pick, o.y) + (x > y && s.me <= s.them ? ' and you take the lead.' : x === y ? ' and it\'s ' + x + '–' + y + '.' : ' to win this one.');
  }
  // The same line in a group. t: from table().
  function groupWords(c, t) {
    const o = t.games.find((x) => x.g === pick), open = c.players.filter((p) => p.name !== me.name && left(p.tries) > 0);
    if (!o) return !open.length ? 'All tries are played.' : 'You have played all your tries. ' + (open.length === 1 ? open[0].name + ' still has some left.' : open.length + ' players still have some left.');
    if (o.next) return 'Beat ' + o.next.name + '\'s ' + num(pick, o.next.score) + ' and you are ' + nth(o.next.place) + ' here.';
    if (o.x === null) return 'Nobody has ' + title(pick) + ' yet.';
    return o.who > 0 ? 'You lead here. Make it harder to beat!' : 'You and ' + names(o.by) + (o.by.length > 1 ? ' all have ' : ' both have ') + num(pick, o.x) + '.';
  }
  // Under a player of the group who was tapped: their scores beside mine. boss: this player may take them out.
  function versus(p, tries, c, boss) {
    const s = stand(tries, p);
    return el('section', { class: 'rvold' }, el('p', null, el('span', null, 'YOU AND ' + p.name), el('em', null, s.me + '–' + s.them)),
      rows(s.rows.map((o) => row(o, [(tries[o.g] || []).length, (p.tries[o.g] || []).length])), true),
      boss ? sure('Take ' + p.name + ' out', p.name + ' leaves the group. Sure?', () => { peek = ''; change('drop', { group: c.id, rival: p.name }, p.name + ' is not in the group anymore.'); }) : '');
  }
  // Friends they have played before can be put in the group with a tap. The others come with the link.
  function addFriends(c) {
    const can = [...new Set([...see.rivals, ...see.past].map((o) => o.name))].filter((n) => !c.players.some((p) => p.name === n)).slice(0, 8);
    if (!can.length || c.players.length >= see.crowd) return '';
    return el('div', { class: 'rvadd' }, el('p', null, 'Tap a friend to add them'), el('div', null, ...can.map((n) =>
      button('', [A.pic(n, see.pics[n]), el('b', null, n)], () => change('add', { group: c.id, rival: n }, n + ' is in the group now.'), { 'data-k': 'a-' + n, 'aria-label': 'Add ' + n }))));
  }
  function oldWeeks(c) {
    const list = (see.weeks || []).filter((w) => w.group === c.id), own = (w) => w.table.find((o) => o.name === me.name);
    if (!list.length) return '';
    const shown = list.find((w) => w.group + w.week === open), won = list.filter((w) => own(w).win).length;
    return el('section', { class: 'rvold' }, el('p', null, el('span', null, 'THE LAST WEEKS'), el('em', null, won ? 'You won ' + won : '')),
      el('div', { class: 'rvtiles' }, ...list.map((w) => button('rvtile' + (own(w).win ? ' won' : lasts(w.table).includes(me.name) ? ' lost' : ''), [nth(own(w).place), el('small', null, weekName(w.week))],
        () => { open = open === c.id + w.week ? '' : c.id + w.week; paint(); }, { 'aria-expanded': String(w === shown), 'data-k': 'old' + w.week }))),
      shown ? ladder(shown.table, lasts(shown.table)) : '');
  }
  function oldMatches(name) {
    const list = see.past.filter((p) => p.name === name && p.me !== null);
    if (!list.length) return '';
    const won = list.filter((p) => p.me > p.them).length, lost = list.filter((p) => p.me < p.them).length, shown = list.find((p) => p.name + p.week === open);
    return el('section', { class: 'rvold' },
      el('p', null, el('span', null, 'YOU AND ' + name), el('em', null, won === lost ? won + '–' + lost : Math.max(won, lost) + '–' + Math.min(won, lost) + ' to ' + (won > lost ? 'you' : name))),
      el('div', { class: 'rvtiles' }, ...list.map((p) => button('rvtile' + (p.me > p.them ? ' won' : p.me < p.them ? ' lost' : ''), [p.me + '–' + p.them, el('small', null, weekName(p.week))],
        () => { open = open === name + p.week ? '' : name + p.week; paint(); }, { 'aria-expanded': String(p === shown), 'data-k': 'old' + p.week }))),
      shown ? oldRows(shown) : '');
  }
  // Old rivals without a match this week.
  const rematches = () => [...new Set(see.past.map((p) => p.name))].filter((n) => !match(n)).slice(0, 3)
    .map((n) => { const b = button('rvgo alt', ['REMATCH ' + n, see.crowd ? el('small', null, '1 against 1') : ''], () => again(n, b), { 'data-k': 'again-' + n }); return b; });
  const more = (...extra) => el('div', { class: 'rvmore' }, button('rvalso', 'You play as ' + me.name + '. Not you?', () => { other = true; note = ''; paint(true); }), ...extra);
  const newLink = (act = 'link', what = {}) => sure('New link', 'The old link stops working. Sure?', () => change(act, what, 'Done. Your old link no longer works.'));
  function change(act, what, done) {
    inLine(async () => { const { data, error } = await ask(act, what); if (data) take(data); note = data ? done : error; paint(true); });
  }

  const SCREENS = {
    loading: () => [lead('', 'One moment...')],
    offline: () => [lead('Rivals is not here right now', 'Check your internet, or try again in a few minutes.'),
      button('rvgo', 'TRY AGAIN', () => { offline = false; paint(); refresh(); }), el('a', { class: 'rvgo alt', href: A.root }, 'PLAY OTHER GAMES')],

    start: () => [vs(side('?', face, 'me', 'YOU'), word('VS'), side('', '', 'none', 'YOUR FRIEND')),
      ...(plan().crowd ? [lead('Challenge your friends!', 'Five games, three tries in each, one week. Play one friend, or a group of 2 to ' + plan().crowd + ' players.'), five(), form('LET\'S GO')]
        : [lead('Challenge a friend!', 'Five games, three tries in each. Who wins the most games wins the week.'), five(), form('MAKE MY LINK')])],

    invited() {
      const ready = known() && see.pics[me.name];
      const out = [vs(side(ready ? me.name : '?', ready || face, 'me', 'YOU'), word('VS'), side(from.name, from.pic, 'them', from.name)),
        lead(from.name + ' challenges you!', 'Five games, three tries in each. Who wins the most games wins the week.'), five()];
      if (!ready) return [...out, form('ACCEPT')];
      const b = button('rvgo', 'ACCEPT', async () => { b.disabled = true; b.textContent = 'ONE MOMENT...'; note = await accept(); paint(true); }, { 'data-k': 'accept' });
      return [...out, b, el('div', { class: 'rvmore' }, button('rvalso', 'You play as ' + me.name + '. Not you?', () => { other = true; note = ''; paint(true); }),
        button('rvalso', 'No thanks', () => { linkDone(); note = ''; paint(true); }))];
    },

    joining() {
      const ready = known() && see.pics[me.name], all = from.players, no = button('rvalso', 'No thanks', () => { linkDone(); note = ''; paint(true); });
      const out = [el('div', { class: 'rvfaces' }, ...all.map((p) => el('span', null, A.pic(p.name, p.pic))))];
      if (all.length >= plan().crowd) return [...out, lead(from.owner + '\'s group is full', all.length + ' players are in it. Make your own group and invite your friends!'),
        button('rvgo', 'GO ON', () => { linkDone(); note = ''; paint(true); }, { 'data-k': 'accept' })];
      out.push(lead(from.owner + '\'s group', names(all.map((p) => p.name)) + (all.length === 1 ? ' is in.' : ' are in.') + ' Five games, three tries in each. You get a point for every player you beat in a game.'), five());
      if (!ready) return [...out, form('JOIN')];
      const b = button('rvgo', 'JOIN', async () => { b.disabled = true; b.textContent = 'ONE MOMENT...'; note = await accept(); paint(true); }, { 'data-k': 'accept' });
      return [...out, b, el('div', { class: 'rvmore' }, button('rvalso', 'You play as ' + me.name + '. Not you?', () => { other = true; note = ''; paint(true); }), no)];
    },

    alone() {
      const tries = mine(), s = stand(tries, null), old = [...new Set(see.past.map((p) => p.name))];
      choose(tries, s);
      return [vsNow(''), lead('', shared ? 'Waiting for your friend. Your tries already count!' : see.crowd ? 'Play one friend, or a whole group. Your tries already count!' : 'Send your link to a friend. Your tries already count!'),
        invite('INVITE A FRIEND'), groupButton(), ...rematches(), gameRows(tries, s, null), pick ? playButton(tries, true) : '',
        ...old.map(oldMatches), more(newLink())];
    },

    match() {
      const r = match(rival), tries = mine(), s = stand(tries, r), theirs = left(r.tries);
      choose(tries, s);
      const nudge = () => { const t = 'REMIND ' + rival, b = button('rvgo', [t], () => share((s.me > s.them ? 'I lead ' + s.me + '-' + s.them : s.me < s.them ? 'You lead ' + s.them + '-' + s.me : 'It\'s ' + s.me + '-' + s.them) + ' in Jurtu Rivals and you still have ' + theirs + (theirs === 1 ? ' try' : ' tries') + '!', b, t)); return b; };
      return [tabs(), vsNow(rival), gameRows(tries, s, r), el('p', { class: 'rvlead' }, words(tries, s, r)),
        el('div', { class: 'rvstick' + (pick ? '' : ' done') }, pick ? playButton(tries) : theirs ? nudge() : invite('INVITE ANOTHER FRIEND')),
        oldMatches(rival), pick || theirs ? invite('INVITE ANOTHER FRIEND', true) : '', groupButton(),
        more(newLink(), sure('Stop playing ' + rival, 'No more matches with ' + rival + '. Sure?', () => { const n = rival; change('off', { rival: n }, n + ' is no longer your rival.'); }))];
    },

    group() {
      const c = group(), tries = mine(), t = table(c, tries), fish = hats(c), boss = c.owner === me.name, lone = c.players.length === 1, free = see.crowd - c.players.length;
      choose(tries, { rows: t.games });
      const tap = (name) => (name === me.name ? pickPic : () => { peek = peek === name ? '' : name; paint(); });
      const who = c.players.find((p) => p.name === peek && p.name !== me.name), under = who ? versus(who, tries, c, boss) : null, high = t.rows.slice(0, 3);
      const mid = el('p', { class: 'rvname' }, el('b', null, boss ? 'Your group' : nameOf(c)), el('span', null, c.players.length + ' players' + (t.mine ? '. You are ' + nth(t.mine.place) + '.' : '')));
      const top = lone ? [lead('Your group is ready!', 'Send the link to your friends. Every number of players from 2 to ' + see.crowd + ' is good.'), inviteGroup(c), addFriends(c)]
        : [mid, podium(high, c.players.length, fish, tap), under && high.some((o) => o.name === peek) ? under : '', ...shortLadder([...t.rows.slice(3), ...t.idle.sort((x, y) => (y.name === me.name) - (x.name === me.name))], c.players.length, fish, tap, under), free ? inviteGroup(c, true) : '', addFriends(c)];
      const nudge = () => { const b = button('rvgo', ['REMIND YOUR GROUP'], () => share((t.mine ? 'I am ' + nth(t.mine.place) + ' in our Jurtu Rivals group. ' : '') + 'Play your tries before Sunday is over!', b, 'REMIND YOUR GROUP'), { 'data-k': 'nudge', 'data-link': groupLink(c) }); return b; };
      const waiting = c.players.some((p) => p.name !== me.name && left(p.tries) > 0);
      return [tabs(), ...top, rows(t.games.map((o) => row(o, [(tries[o.g] || []).length], () => { pick = o.g; A.load(cardOf(o.g).dataset.game).catch(() => {}); paint(); }))),
        lone && !t.mine ? '' : lead('', groupWords(c, t)), lone ? (pick ? playButton(tries, true) : '') : pick || waiting ? el('div', { class: 'rvstick' + (pick ? '' : ' done') }, pick ? playButton(tries) : nudge()) : '',
        oldWeeks(c), invite(see.rivals.length ? 'INVITE ANOTHER FRIEND' : 'INVITE A FRIEND', true), ...rematches(), groupButton(),
        more(boss ? newLink('relink', { group: c.id }) : '', sure('Leave the group', 'You leave ' + nameOf(c) + '. Sure?', () => { turnTo(''); change('leave', { group: c.id }, 'You have left the group.'); }))];
    },

    placed() {
      const p = unseen(), all = p.table, own = all.find((o) => o.name === me.name), c = groups().find((x) => x.id === p.group), best3 = all.slice(0, 3), low = lasts(all);
      const first = all.filter((o) => o.win).map((o) => (o === own ? 'YOU' : o.name)).sort((x, y) => (y === 'YOU') - (x === 'YOU')), won = !!own.win;
      const head = !first.length ? 'IT\'S A DRAW' : first.length > 2 ? first.length + ' PLAYERS WIN THE WEEK' : names(first).replace(' and ', ' AND ') + (first.length > 1 || won ? ' WIN THE WEEK' : ' WINS THE WEEK');
      const hat = !low.length || ago(p.week) > 1 ? '' : low.includes(me.name) ? ' You wear the fish this week.' : ' ' + names(low) + (low.length > 1 ? ' wear' : ' wears') + ' the fish this week.';
      const cheer = won && partied !== mark(p); partied = mark(p);
      const b = button('rvgo', 'PLAY THIS WEEK', () => { seen(p); turnTo('', p.group); note = ''; paint(true); }, { 'data-k': 'rematch' });
      return [el('h2', { class: 'rvhead' + (won ? '' : low.includes(me.name) ? ' lost' : ' draw') }, head), podium(best3, all.length, low),
        lead('', (ago(p.week) > 1 ? 'Two weeks ago. ' : '') + 'You came ' + nth(own.place) + ' of ' + all.length + (c ? ' in ' + nameOf(c) : '') + '.' + hat),
        prizes(p.got || []), ladder(all.slice(3), low), el('div', { class: 'rvstick' }, b),
        el('div', { class: 'rvmore' }, button('rvalso', 'Not now', () => { seen(p); note = ''; paint(true); })), cheer ? party() : ''];
    },

    result() {
      const p = unseen(), won = p.me > p.them, lost = p.me < p.them, on = !!match(p.name), hat = fish(p.name);
      const line = won || lost ? (won && p.me === p.games.length ? 'Every single game. Wow!' : Math.abs(p.me - p.them) === 1 ? 'That was close!' : won ? 'Well played!' : 'Get them back this week!') + (won ? ' Now ' + p.name + ' wears the fish.' : ' You wear the fish until you win.')
        : hat ? 'Nobody wins this one, so ' + (hat > 0 ? 'you keep' : p.name + ' keeps') + ' the fish.' : 'Nobody wins this one. Play again?';
      const cheer = won && partied !== mark(p); partied = mark(p);
      const b = button('rvgo', [on ? 'PLAY THIS WEEK' : 'REMATCH', on ? el('small', null, p.name + ' is in already') : ''], () => { seen(p); if (on) { turnTo(p.name); note = ''; paint(true); } else again(p.name, b); }, { 'data-k': 'rematch' });
      return [el('h2', { class: 'rvhead' + (won ? '' : lost ? ' lost' : ' draw') }, won ? 'YOU WIN THE WEEK' : lost ? p.name + ' WINS THE WEEK' : 'IT\'S A DRAW'),
        vs(side(me.name, see.pics[me.name], won ? 'gold' : 'me' + (hat > 0 ? ' fish' : ''), 'YOU'), big(p.me, p.them), side(p.name, see.pics[p.name], lost ? 'gold' : 'them' + (hat < 0 ? ' fish' : ''), p.name)),
        lead('', (ago(p.week) > 1 ? 'Two weeks ago. ' : '') + line), prizes(p.got || []), oldRows(p), el('div', { class: 'rvstick' }, b),
        el('div', { class: 'rvmore' }, button('rvalso', 'Not now', () => { seen(p); note = ''; paint(true); })), cheer ? party() : ''];
    },
  };
  function party() { // Paper that falls over the page when you have won.
    return el('div', { class: 'rvparty', 'aria-hidden': 'true' }, ...Array.from({ length: 46 }, () => {
      const r = (a, b) => a + Math.random() * (b - a);
      return el('i', { style: `left:${r(0, 100)}%;--c:${some(['#f3cf7c', '#6f9dff', '#ff6b9a', '#b8e65c', '#f2f5ff'])};--x:${r(-70, 70)}px;--r:${r(-900, 900)}deg;--t:${r(2.2, 4)}s;--d:${r(0, 0.9)}s` });
    }));
  }
  function screenNow() {
    if (!plan() || (me && !see) || ended() || (code && !from && !offline)) return offline ? 'offline' : 'loading'; // ended(): a new week has begun, and its games are on their way.
    if (from) return toGroup ? 'joining' : 'invited';
    if (!known() || !see.pics[me.name]) return 'start';
    if (unseen()) return unseen().table ? 'placed' : 'result';
    if (!group()) crew = '';
    if (crew || !match(rival)) rival = '';
    if (!crew && !rival) { if (groups().length) crew = groups()[0].id; else if (see.rivals.length) rival = see.rivals[see.rivals.length - 1].name; }
    return crew ? 'group' : rival ? 'match' : 'alone';
  }

  /* ---------- Painting ---------- */
  let shown = '', was = '', told = ''; // The screen that is there, all its words, and the note on it.
  // fresh: something else comes on the screen, so it may move in.
  function paint(fresh) {
    if (A.trying()) return; // The page is behind a game. It is painted when that closes.
    if (from && known()) { // The link of somebody they already play, or of a group they are in.
      const c = toGroup && groups().find((x) => x.code === code);
      if (c || (!toGroup && match(from.name))) { turnTo(c ? '' : from.name, c ? c.id : ''); linkDone(); }
    }
    const name = screenNow();
    if (name === shown && !fresh && root.querySelector('form')) { paintChip(); return; } // Somebody is filling in their name. Nothing there can get old.
    const kids = SCREENS[name]().filter((k) => k !== '');
    if (note && name !== 'offline' && !kids.some((k) => k.tagName === 'FORM')) kids.unshift(el('p', { class: 'rvnote', role: 'status' }, note)); // A form shows it itself.
    const box = document.createElement('div'); box.append(...kids);
    const same = name + JSON.stringify([rival, crew, peek, pick, open, see && see.pics]) + box.querySelectorAll('.used').length + box.textContent;
    if (same === was && !fresh) { paintChip(); return; } // Nothing new: whatever is moving or has the keyboard stays as it is.
    const focus = document.activeElement && root.contains(document.activeElement) ? document.activeElement.dataset.k : '';
    root.classList.toggle('in', !!fresh || name !== shown);
    root.replaceChildren(...box.childNodes);
    if (focus) { const f = [...root.querySelectorAll('[data-k]')].find((n) => n.dataset.k === focus); if (f) f.focus({ preventScroll: true }); }
    if (shown && ((fresh && name !== shown) || (note && note !== told))) scrollTo({ top: 0 }); // Many buttons are far down, and what they do is seen at the top.
    shown = name; was = same; told = note;
    paintChip();
  }
  function paintChip() {
    const p = plan(), ms = p ? p.end - now() : 0, n = (v, w) => v + ' ' + w + (v === 1 ? '' : 's') + ' left';
    chip.hidden = !p || (ms <= 0 && !offline);
    chip.textContent = offline && see ? 'Offline' : shown === 'result' || shown === 'placed' ? 'Week over' : ms >= DAY ? n(Math.floor(ms / DAY), 'day') : ms >= 60 * MINUTE ? n(Math.floor(ms / 60 / MINUTE), 'hour') : n(Math.max(1, Math.ceil(ms / MINUTE)), 'minute');
    chip.classList.toggle('hot', !offline && shown !== 'result' && shown !== 'placed' && ms < DAY);
  }

  /* ---------- Playing a try ---------- */
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
  const randomId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((n) => LETTERS[n % 64]).join('');
  let playing = '', halt = () => {}; // The game that was opened last, and what stops keeping an eye on it.
  function play(g) {
    let l = null, wrote = 0, beat = 0, race = null; // l: the try, as it is written down in live (see "What this device keeps"). race: this game in the group's table.
    const save = (more) => { Object.assign(l, more, { at: Date.now() }); wrote = Date.now(); keep((k) => { k.live[g] = l; }); };
    const hide = () => { if (l && l.on) save({}); };
    halt = () => { clearInterval(beat); removeEventListener('pagehide', hide); };
    // It has ended. A try without a score is used all the same: the server knows, but not yet this page's copy of its answer.
    const end = (score, sum) => {
      halt(); ends(g, l, score, sum);
      if (score === null && see.week === l.week) { const t = see.mine[g] || (see.mine[g] = []); while (t.length < l.n) t.push(null); }
    };
    playing = g; note = '';
    A.openTry(cardOf(g).dataset.game, {
      name: '', goal: null,
      async start() {
        if (!see || !see.games.includes(g)) return { error: NEW_WEEK };
        read(); l = kept.live[g];
        if (!l || l.on || l.week !== see.week) { l = { week: see.week, id: randomId(), on: false }; save({}); } // Written down before it is asked for: if the answer gets lost, the next start asks for the same try.
        const { data, error, info } = await ask('try', { week: l.week, game: g, id: l.id });
        if (data) {
          save({ n: data.n, run: data.run });
          const c = group(), r = match(rival), y = r && best(g, r.tries);
          race = c && table(c, mine()).games.find((x) => x.g === g);
          this.name = 'Try ' + data.n + '/' + see.tries; this.goal = race ? race.next : y === null ? null : { name: rival, score: y };
          return data;
        }
        if (info && (info.stale || info.used)) { keep((k) => { delete k.live[g]; }); refresh(); }
        return { error: info && info.stale ? NEW_WEEK : A.again(error) ? 'No connection right now. This try is not used: start again in a moment.' : error };
      },
      began() {
        if (l.on) return; // The game stumbled and began again (js/arcade.js, crashed()): still the same try.
        save({ on: true, score: null, sum: '' });
        beat = setInterval(() => save({}), 5000); // So that another tab can see that it is still being played.
        addEventListener('pagehide', hide);
      },
      so(score, sum) {
        if (score !== null) { l.score = score; l.sum = sum; }
        if (race && this.goal && wins(g, score, this.goal.score) > 0) this.goal = ahead(race, score) || this.goal; // Past one player of the group: the next one is the one to beat.
        if (Date.now() - wrote > 1000) save({});
      },
      over(how, show) {
        const before = (group() ? table(group(), mine()).games : stand(mine(), match(rival)).rows).find((o) => o.g === g);
        end(how.score, how.sum);
        const say = () => { if (see && see.games.includes(g)) show(verdict(g, how, before)); };
        say(); refresh().then(say); // The friend may have played in the meantime.
      },
      left(score, sum) { end(score, sum); },
      failed(error) { note = error; paint(); },
    });
  }
  const NEW_WEEK = 'A new week has started, with five new games!';
  // What the Game over box says. how: how the game ended. before: how this game stood until now (a row of stand()).
  function verdict(g, how, before) {
    if (group()) return groupVerdict(group(), g, how, before);
    const tries = mine(), r = match(rival), s = stand(tries, r), o = s.rows.find((x) => x.g === g), t = title(g), n = left(tries, g);
    const v = how.score === null ? '' : num(g, how.score), top = o.x !== null && how.score === o.x && o.x !== before.x, name = rival; // top: better than my tries before.
    let head = how.title, text = v ? v + '. ' : '';
    if (!v) text = how.text + ' No score for this try.';
    else if (!r) text += top ? 'That is your best so far.' : 'Your best is still ' + num(g, o.x) + '.';
    else if (o.who > 0 && !top) text += 'Your ' + num(g, o.x) + ' still wins.';
    else if (o.who > 0) { head = before.who > 0 ? 'Even better!' : 'You take ' + t + '!'; text = o.y === null ? v + '. Now ' + name + ' has to beat that.' : v + ' beats ' + name + '\'s ' + num(g, o.y) + '.'; }
    else if (o.who < 0) text += name + ' leads with ' + num(g, o.y) + '.';
    else if (top) { head = 'Same score!'; text = v + ', just like ' + name + '. Nobody gets ' + t + ' yet.'; }
    else text += 'You and ' + name + ' both have ' + num(g, o.x) + '.';
    const box = document.createDocumentFragment();
    box.append(row(o, [(tries[g] || []).length, r ? (r.tries[g] || []).length : null]));
    if (r) box.append(el('p', null, 'YOU ', el('b', null, s.me + '–' + s.them), ' ' + name));
    return { title: head, text, box, next: n ? 'Try ' + (see.tries - n + 1) + ' of ' + see.tries : '', back: r ? 'Back to the match' : 'Back' };
  }

  function groupVerdict(c, g, how, before) {
    const tries = mine(), t = table(c, tries), o = t.games.find((x) => x.g === g), n = left(tries, g), v = how.score === null ? '' : num(g, how.score);
    const top = o.x !== null && how.score === o.x && o.x !== before.x, up = !before.place || o.place < before.place;
    let head = how.title, text = how.text + ' No score for this try.';
    if (v && !top) text = v + '. Your ' + num(g, o.x) + ' still counts.';
    else if (v && o.who > 0) { head = before.who > 0 && before.x !== null ? 'Even better!' : 'You take ' + title(g) + '!'; text = v + '. Nobody in the group is better.'; }
    else if (v) { if (up) head = nth(o.place) + ' in ' + title(g) + '!'; text = v + '. ' + (o.next ? o.next.name + ' is just ahead with ' + num(g, o.next.score) + '.' : 'Just like ' + names(o.by) + '.'); }
    const box = document.createDocumentFragment();
    box.append(row(o, [(tries[g] || []).length]));
    if (t.mine) box.append(el('p', null, el('b', null, nth(t.mine.place) + ' of ' + c.players.length), ' with ' + points(t.mine.points)));
    return { title: head, text, box, next: n ? 'Try ' + (see.tries - n + 1) + ' of ' + see.tries : '', back: 'Back to the group' };
  }

  /* ---------- Keeping up ---------- */
  // Who plays on this device? Looked at again whenever it may have changed, also in another tab.
  function signedIn() {
    const p = A.player.get();
    if (p ? me && p.name === me.name && p.pin === me.pin : !me) return false;
    me = p; see = null; rival = crew = peek = pick = open = ''; whole = other = false;
    if (me && !faceTapped) face = A.pic(me.name).dataset.own; // The one they have already on the leaderboards.
    if (me) { read(); const k = kept.see; if (k && k.name === me.name && Array.isArray(k.games) && Date.now() + (kept.skew || 0) < k.end) { see = k; skew = kept.skew || 0; } }
    if (me && typeof kept.tab === 'string') { if (kept.tab[0] === '#') crew = kept.tab.slice(1); else rival = kept.tab; }
    return true;
  }
  const look = () => { if (!document.hidden && !A.trying()) { if (signedIn()) paint(true); refresh(); } };
  A.on('home', () => { // A game was closed.
    halt(); pick = was = '';
    keep((k) => { if (k.live[playing]) k.live[playing].at = 0; }); // It broke down in the middle, without an end: rescue() takes it.
    paint(); look();
  });
  A.on('back', look); // The browser had forgotten who plays here, and got it back ("Staying signed in" in js/arcade.js).
  A.on('pic', (d) => { if (see && me && d.name === me.name) { see.pics[me.name] = d.pic || null; keep((k) => { k.see = see; }); paint(); } }); // Another pic was picked.
  document.addEventListener('visibilitychange', look);
  addEventListener('pageshow', (e) => { if (e.persisted) look(); });
  addEventListener('online', look);
  ['pointerdown', 'keydown', 'scroll'].forEach((e) => addEventListener(e, () => { touched = Date.now(); }, { passive: true }));
  // Once a minute, and every 15 seconds in the first minutes after a link was sent. Not for a page that nobody is looking at.
  setInterval(() => {
    if (document.hidden || A.trying() || Date.now() - touched > 10 * MINUTE) return;
    paint();
    const wait = ended() || (me && see && (crew || !see.rivals.length) && Date.now() - shared < 5 * MINUTE) ? 15000 : MINUTE;
    if ((me || ended()) && Date.now() - asked >= wait) look();
  }, 5000);

  signedIn();
  paint(true); refresh();
  if (location.hash === '#pics') { try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) {} if (me) pickPic(); } // jurtu.com/rivals/#pics is where the pics were at first.
})();
