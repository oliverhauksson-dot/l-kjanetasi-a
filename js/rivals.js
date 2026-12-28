/* Jurtu Rivals, the page jurtu.com/rivals/ (rivals/index.html): a match between two friends that lasts a week.
   Five games, three tries in each, the best try counts, and who wins the most games wins the week. The leaderboard server keeps
   the links, the tries and the results (leaderboard/worker.js, "Jurtu Rivals" at the end of that file: it also says what every
   answer looks like). This file shows them, and opens the games as tries (js/arcade.js, "A try in Jurtu Rivals").
   What can be on the screen (screenNow() picks one):
     invited   somebody opened a friend's link, jurtu.com/rivals/?with=<code>
     start     the first time: what Rivals is, and a pic, a name and a PIN to pick
     alone     no match this week: send the link, ask an old rival for a rematch, or play your own tries already
     match     this week's match
     result    how a match ended, and what it brought. Shown once
     pics      pick another profile pic, and see which ones there are to win. The profile page links to it: jurtu.com/rivals/#pics
     loading, offline */
(() => {
  const A = window.Arcade, root = document.getElementById('rv'), chip = document.getElementById('rvchip');
  if (!A || !A.openTry || !root) return;
  const DAY = 864e5, MINUTE = 60 * 1000;
  // The profile pics, the free ones and the ones to win. The drawings are in icons/pics/, and leaderboard/worker.js has the same lists
  // (RIVAL_PICS, and RIVAL_WINS with RIVAL_GOLD): the server knows who has won what.
  const PICS = { snake: 'Snake', jurtu: 'Jurtu', alien: 'Alien', shark: 'Shark', skier: 'Skier', ninja: 'Ninja', fish: 'Fish', melon: 'Melon', helmet: 'Racing driver', cube: 'Cube', eight: 'Eight ball', golf: 'Golf ball' };
  const PRIZES = { hotdog: 'Hot Dog', basket: 'Basketball', wing: 'Wingsuit', muncher: 'Muncher', queen: 'Slime Queen', police: 'Police car', golem: 'Iron Golem', count: 'Count Bat', goldsnake: 'Golden snake' };
  const some = (list) => list[Math.floor(Math.random() * list.length)];
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  let me = null; // { name, pin } of the player on this device, or null.
  let see = null; // The server's last answer about this player.
  let week = null; // The week and its games for somebody without a name: the answer to "week".
  let code = new URLSearchParams(location.search).get('with') || ''; // From a friend's link.
  let from = null; // Whose link that is: { name, pic }.
  let rival = ''; // Whose match is on the screen.
  let pick = ''; // The game that the big button starts.
  let skew = 0; // The server's clock minus the clock of this device.
  let offline = false; // The server didn't answer the last time.
  let note = ''; // A line at the top about something that just happened.
  let picking = false, other = false; // The pics are open, or somebody else wants to sign in.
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
       seen   { rival: result }: the newest result this device has shown, see mark()
       pics   the pics somebody has won and has seen in the list of pics */
  let kept = {};
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  function read() {
    let v = {};
    try { v = obj(JSON.parse(localStorage.getItem('arcade:rivals@' + me.name))); } catch (e) {}
    kept = { ...v, live: obj(v.live), send: Array.isArray(v.send) ? v.send : [], seen: obj(v.seen), pics: Array.isArray(v.pics) ? v.pics : [] };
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
    keep((k) => { k.see = data; k.skew = skew; });
    const p = A.player.get();
    if (p && p.name === data.name) A.earn(data.badges || [], due().flatMap(gets)); // js/progress.js. Those of a result that is about to be shown are told there.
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
    const { data } = await ask('week', { code });
    if (!data) return;
    if (!me) { week = data; skew = data.now - Date.now(); }
    if (data.from && !(me && data.from.name === me.name)) { from = data.from; return; }
    note = data.gone ? 'This link does not work anymore. Ask your friend for a new one.' : 'This is your own link. Send it to a friend!';
    linkDone();
  }
  // The link has done its work: the address becomes the plain one, so that opening it again shows the match.
  function linkDone() {
    code = ''; from = null;
    try { history.replaceState(history.state, '', location.pathname); } catch (e) {}
  }

  /* ---------- How it stands ---------- */
  const now = () => Date.now() + skew;
  const plan = () => see || week; // Both have this week's games.
  const ended = () => !!plan() && now() >= plan().end;
  const lower = (g) => plan().lower.includes(g);
  const cardOf = (g) => A.card(g) || A.cards().find((c) => (c.dataset.boards || '').split(',').some((b) => b.split(':')[0] === g)); // 60-Second Rush is a board of Smoothie Slice.
  const title = (g) => { const c = cardOf(g); return c ? c.querySelector('h2').textContent : g; };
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
  // a result for an hour. Then it is shown again.
  const mark = (p) => p.week + ' ' + p.me + '-' + p.them;
  const due = () => {
    const last = new Map();
    for (const p of see ? see.past : []) if (p.me !== null && !last.has(p.name)) last.set(p.name, p);
    return [...last.values()].filter((p) => ago(p.week) <= 2 && kept.seen[p.name] !== mark(p));
  };
  const unseen = () => due()[0] || null;
  const seen = (p) => { keep((k) => { k.seen[p.name] = mark(p); }); };
  // The badges and pics that a result on the screen tells about: its own, and those of a week before it that was never shown.
  const gets = (p) => { const last = (kept.seen[p.name] || '').slice(0, 10); return see.past.filter((o) => o === p || (o.name === p.name && o.week < p.week && o.week > last && ago(o.week) <= 2)).flatMap((o) => o.got || []); };
  // Who lost the last week has a fish on the head until the next one is over: 1 for me, -1 for this rival (without a name: any rival).
  const fish = (name) => { const p = see.past.find((o) => o.me !== null && (!name || o.name === name)); return p ? Math.sign(p.them - p.me) : 0; };
  const won = () => (see.won || []).filter((id) => PRIZES[id]);
  const newPics = () => won().filter((id) => !kept.pics.includes(id));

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
  const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9h-13Z"/></svg>';
  function side(name, pic, cls, words, edit) {
    const ring = el('span', { class: 'rvring ' + cls }, cls === 'none' ? '?' : A.pic(name || '?', pic));
    if (!edit) return el('div', { class: 'rvside' }, ring, el('b', null, words));
    const news = newPics().length > 0, pen = el('em', news ? { class: 'new' } : null); pen.innerHTML = PEN; // In gold when there is a pic they have won and not looked at yet.
    ring.append(pen);
    return button('rvside', [ring, el('b', null, words)], () => { picking = true; note = ''; paint(true); }, { 'aria-label': 'You. Change your profile pic' + (news ? ', you have won a new one' : ''), 'data-k': 'me' });
  }
  const vs = (a, middle, b) => el('div', { class: 'rvvs' }, a, middle, b);
  const word = (t) => el('div', { class: 'rvbig word' }, t);
  function big(x, y) {
    const n = (v, o) => el('span', v > o ? { class: 'w' } : null, String(v));
    return el('div', { class: 'rvbig', role: 'img', 'aria-label': x + ' to ' + y }, n(x, y), el('i', null, '–'), n(y, x));
  }
  const dots = (used, all) => el('span', { class: 'rvdots' }, ...Array.from({ length: all }, (_, i) => el('i', i < used ? { class: 'used' } : null)));
  // One game: my score, the game, their score. o: { g, x, y, who }. used: [mine, theirs], the tries that are used (without: no dots).
  function row(o, used, tap) {
    const score = (v) => { const t = v === null ? '–' : num(o.g, v); return el('b', t.length > 5 ? { class: 'long' } : null, t); };
    const cell = (cls, v, n) => el('span', { class: cls }, score(v), n === undefined || n === null ? '' : dots(n, see.tries));
    const kids = [cell('me' + (o.who > 0 ? ' win' : ''), o.x, used && used[0]), el('span', { class: 'rvgame' }, icon(o.g), el('b', null, title(o.g))), cell('them' + (o.who < 0 ? ' win' : ''), o.y, used && used[1])];
    const n = used ? see.tries - used[0] : 0;
    if (!tap || !n) return el('div', { class: 'rvrow' }, ...kids);
    return button('rvrow', kids, tap, { 'aria-pressed': String(pick === o.g), 'data-k': o.g,
      'aria-label': title(o.g) + '. You: ' + (o.x === null ? 'no score' : num(o.g, o.x)) + (rival ? '. ' + rival + ': ' + (o.y === null ? 'no score' : num(o.g, o.y)) : '') + '. ' + n + (n === 1 ? ' try left' : ' tries left') });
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
      try { await navigator.share({ title: 'Jurtu Rivals', text: words, url: link() }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    let ok = true;
    try { await navigator.clipboard.writeText(words + ' ' + link()); } catch (e) { ok = false; }
    if (!ok) { note = 'Copy this link: ' + link(); paint(); return; }
    b.firstChild.textContent = 'COPIED! NOW SEND IT'; setTimeout(() => { if (b.isConnected) b.firstChild.textContent = was; }, 4000);
  }
  function invite(words, alt) {
    const b = button('rvgo' + (alt ? ' alt' : ''), [words], () => share('Play me in Jurtu Rivals! Five games, three tries each, one week.', b, words), { 'data-k': 'invite' });
    return b;
  }

  /* ---------- Name, PIN and pic ---------- */
  const picName = (id) => PICS[id] || PRIZES[id];
  function picker(ids, picked, tapped, news) { // news: the ones that get the word NEW, for the big list of all pics.
    const list = ids.map((id) => button(news && news.includes(id) ? 'new' : '', [A.pic(picName(id), id)], () => {
      list.forEach((b, i) => b.setAttribute('aria-pressed', String(ids[i] === id)));
      tapped(id);
    }, { 'aria-label': picName(id) + (news && news.includes(id) ? ', new' : ''), 'aria-pressed': String(id === picked), 'data-k': 'pic-' + id }));
    return el('div', { class: 'rvpics' + (news ? ' big' : ''), role: 'group', 'aria-label': 'Profile pics' }, ...list);
  }
  // What came with a result: a pic, which they can put on right away, or a badge (js/progress.js).
  function prize(id) {
    if (PRIZES[id]) {
      const on = see.pics[me.name] === id;
      return el('div', { class: 'rvprize face' }, A.pic(PRIZES[id], id), el('p', null, el('small', null, 'NEW PIC'), el('b', null, PRIZES[id])),
        button('rvwear', on ? 'YOU WEAR IT' : 'WEAR IT', () => { setPic(id); paint(); }, { disabled: on, 'data-k': 'wear-' + id }));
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
      el('h2', null, 'Pick your pic'), picker(Object.keys(PICS), face, (id) => { face = id; faceTapped = true; const mine = root.querySelector('.rvring.me .pic'); if (mine) mine.replaceWith(A.pic('?', id)); }),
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
      const { data, error, info } = await ask('join', { code });
      if (data) { take(data); rival = data.with; pick = ''; linkDone(); return; }
      wrong = error;
      if (info && (info.gone || info.own || info.full)) linkDone();
    }).then(() => wrong);
  }
  async function again(name, b) {
    b.disabled = true;
    let wrong = '';
    await inLine(async () => { const { data, error } = await ask('rematch', { rival: name }); if (data) { take(data); rival = name; pick = ''; } else wrong = error; });
    b.disabled = false; note = wrong; paint(!wrong);
  }

  /* ---------- The screens ---------- */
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
  const more = (...extra) => el('div', { class: 'rvmore' }, button('rvalso', 'You play as ' + me.name + '. Not you?', () => { other = true; note = ''; paint(true); }),
    sure('New link', 'The old link stops working. Sure?', () => change('link', {}, 'Done. Your old link no longer works.')), ...extra);
  function change(act, what, done) {
    inLine(async () => { const { data, error } = await ask(act, what); if (data) take(data); note = data ? done : error; paint(true); });
  }

  const SCREENS = {
    loading: () => [lead('', 'One moment...')],
    offline: () => [lead('Rivals is not here right now', 'Check your internet, or try again in a few minutes.'),
      button('rvgo', 'TRY AGAIN', () => { offline = false; paint(); refresh(); }), el('a', { class: 'rvgo alt', href: A.root }, 'PLAY OTHER GAMES')],

    start: () => [vs(side('?', face, 'me', 'YOU'), word('VS'), side('', '', 'none', 'YOUR FRIEND')),
      lead('Challenge a friend!', 'Five games, three tries in each. Who wins the most games wins the week.'), five(), form('MAKE MY LINK')],

    invited() {
      const ready = known() && see.pics[me.name];
      const out = [vs(side('?', ready || face, 'me', 'YOU'), word('VS'), side(from.name, from.pic, 'them', from.name)),
        lead(from.name + ' challenges you!', 'Five games, three tries in each. Who wins the most games wins the week.'), five()];
      if (!ready) return [...out, form('ACCEPT')];
      const b = button('rvgo', 'ACCEPT', async () => { b.disabled = true; b.textContent = 'ONE MOMENT...'; note = await accept(); paint(true); }, { 'data-k': 'accept' });
      return [...out, b, el('div', { class: 'rvmore' }, button('rvalso', 'You play as ' + me.name + '. Not you?', () => { other = true; note = ''; paint(true); }),
        button('rvalso', 'No thanks', () => { linkDone(); note = ''; paint(true); }))];
    },

    alone() {
      const tries = mine(), s = stand(tries, null), old = [...new Set(see.past.map((p) => p.name))];
      choose(tries, s);
      const back = old.slice(0, 3).map((n) => { const b = button('rvgo alt', 'REMATCH ' + n, () => again(n, b)); return b; });
      return [vsNow(''), lead('', shared ? 'Waiting for your friend. Your tries already count!' : 'Send your link to a friend. Your tries already count!'),
        invite('INVITE A FRIEND'), ...back, gameRows(tries, s, null), pick ? playButton(tries, true) : '',
        ...old.map(oldMatches), more()];
    },

    match() {
      const r = match(rival), tries = mine(), s = stand(tries, r), theirs = left(r.tries);
      choose(tries, s);
      const all = see.rivals.length > 1 ? el('div', { class: 'rvwho', role: 'group', 'aria-label': 'Your rivals' }, ...see.rivals.map((x) => button(fish(x.name) < 0 ? 'fish' : '', [A.pic(x.name, see.pics[x.name])],
        () => { rival = x.name; pick = open = ''; paint(true); }, { 'aria-label': x.name, 'aria-pressed': String(x.name === rival), 'data-k': 'r-' + x.name }))) : '';
      const nudge = () => { const t = 'REMIND ' + rival, b = button('rvgo', [t], () => share((s.me > s.them ? 'I lead ' + s.me + '-' + s.them : s.me < s.them ? 'You lead ' + s.them + '-' + s.me : 'It\'s ' + s.me + '-' + s.them) + ' in Jurtu Rivals and you still have ' + theirs + (theirs === 1 ? ' try' : ' tries') + '!', b, t)); return b; };
      return [all, vsNow(rival), gameRows(tries, s, r), el('p', { class: 'rvlead' }, words(tries, s, r)),
        el('div', { class: 'rvstick' + (pick ? '' : ' done') }, pick ? playButton(tries) : theirs ? nudge() : invite('INVITE ANOTHER FRIEND')),
        oldMatches(rival), pick || theirs ? invite('INVITE ANOTHER FRIEND', true) : '',
        more(sure('Stop playing ' + rival, 'No more matches with ' + rival + '. Sure?', () => { const n = rival; change('off', { rival: n }, n + ' is no longer your rival.'); }))];
    },

    result() {
      const p = unseen(), won = p.me > p.them, lost = p.me < p.them, on = !!match(p.name);
      const line = won && p.me === p.games.length ? 'Every single game. Wow!' : won || lost ? (Math.abs(p.me - p.them) === 1 ? 'That was close!' : won ? 'Well played!' : 'Get them back this week!') : 'Nobody wins this one. Play again?';
      const hat = won ? ' Now ' + p.name + ' wears the fish.' : lost ? ' You wear the fish until you win.' : '';
      const cheer = won && partied !== mark(p); partied = mark(p);
      const b = button('rvgo', [on ? 'PLAY THIS WEEK' : 'REMATCH', on ? el('small', null, p.name + ' is in already') : ''], () => { seen(p); if (on) { rival = p.name; pick = ''; note = ''; paint(true); } else again(p.name, b); }, { 'data-k': 'rematch' });
      return [el('h2', { class: 'rvhead' + (won ? '' : lost ? ' lost' : ' draw') }, won ? 'YOU WIN THE WEEK' : lost ? p.name + ' WINS THE WEEK' : 'IT\'S A DRAW'),
        vs(side(me.name, see.pics[me.name], won ? 'gold' : lost ? 'me fish' : 'me', 'YOU'), big(p.me, p.them), side(p.name, see.pics[p.name], lost ? 'gold' : won ? 'them fish' : 'them', p.name)),
        lead('', (ago(p.week) > 1 ? 'Two weeks ago. ' : '') + line + hat), prizes(gets(p)), oldRows(p), el('div', { class: 'rvstick' }, b),
        el('div', { class: 'rvmore' }, button('rvalso', 'Not now', () => { seen(p); note = ''; paint(true); })), cheer ? party() : ''];
    },

    pics() {
      const mine = won(), left = Object.keys(PRIZES).filter((id) => !mine.includes(id)), next = left[0] === 'goldsnake' ? '' : left[0];
      const back = () => { keep((k) => { k.pics = mine; }); picking = false; paint(true); };
      const locked = (id) => {
        const face = A.pic(PRIZES[id], id), label = id === 'goldsnake' ? '5–0' : id === next ? 'NEXT' : '', mark = el(label ? 'small' : 'em', null, label);
        face.alt = PRIZES[id]; if (!label) mark.innerHTML = LOCK;
        return el('li', label ? { class: 'lit' } : null, face, mark);
      };
      return [lead('Pick your pic', 'Your rivals see it, and it is next to your name on the leaderboards.'),
        picker([...mine].reverse().concat(Object.keys(PICS)), see.pics[me.name], (id) => { setPic(id); setTimeout(back, 260); }, newPics()),
        left.length ? el('section', { class: 'rvlocked' }, el('h2', null, 'Still to win'),
          el('p', null, (next ? 'Win a week and you get the next one. ' : '') + (left.includes('goldsnake') ? 'Win a week 5–0 and you get the golden snake.' : '')), el('ul', { class: 'rvpics big' }, ...left.map(locked))) : '',
        button('rvgo alt', 'BACK', back)];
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
    if (from) return 'invited';
    if (known() && picking) return 'pics';
    if (!known() || !see.pics[me.name]) return 'start';
    if (unseen()) return 'result';
    if (!match(rival)) rival = see.rivals.length ? see.rivals[see.rivals.length - 1].name : '';
    return rival ? 'match' : 'alone';
  }

  /* ---------- Painting ---------- */
  let shown = '', was = '', told = ''; // The screen that is there, all its words, and the note on it.
  // fresh: something else comes on the screen, so it may move in.
  function paint(fresh) {
    if (A.trying()) return; // The page is behind a game. It is painted when that closes.
    if (from && known() && match(from.name)) { rival = from.name; linkDone(); } // The link of somebody they already play.
    const name = screenNow();
    if (name === shown && !fresh && root.querySelector('form')) { paintChip(); return; } // Somebody is filling in their name. Nothing there can get old.
    const kids = SCREENS[name]().filter((k) => k !== '');
    if (note && name !== 'offline' && !kids.some((k) => k.tagName === 'FORM')) kids.unshift(el('p', { class: 'rvnote', role: 'status' }, note)); // A form shows it itself.
    const box = document.createElement('div'); box.append(...kids);
    const same = name + JSON.stringify([rival, pick, open, see && see.pics]) + box.textContent;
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
    chip.textContent = offline && see ? 'Offline' : shown === 'result' ? 'Week over' : ms >= DAY ? n(Math.floor(ms / DAY), 'day') : ms >= 60 * MINUTE ? n(Math.floor(ms / 60 / MINUTE), 'hour') : n(Math.max(1, Math.ceil(ms / MINUTE)), 'minute');
    chip.classList.toggle('hot', !offline && shown !== 'result' && ms < DAY);
  }

  /* ---------- Playing a try ---------- */
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
  const randomId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((n) => LETTERS[n % 64]).join('');
  let playing = '', halt = () => {}; // The game that was opened last, and what stops keeping an eye on it.
  function play(g) {
    let l = null, wrote = 0, beat = 0; // l: the try, as it is written down in live (see "What this device keeps").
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
          const r = match(rival), y = r && best(g, r.tries);
          this.name = 'Try ' + data.n + '/' + see.tries; this.goal = y === null ? null : { name: rival, score: y };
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
      so(score, sum) { if (score !== null) { l.score = score; l.sum = sum; } if (Date.now() - wrote > 1000) save({}); },
      over(how, show) {
        const before = stand(mine(), match(rival)).rows.find((o) => o.g === g);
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

  /* ---------- Keeping up ---------- */
  // Who plays on this device? Looked at again whenever it may have changed, also in another tab.
  function signedIn() {
    const p = A.player.get();
    if (p ? me && p.name === me.name && p.pin === me.pin : !me) return false;
    me = p; see = null; rival = pick = open = ''; picking = other = false;
    if (me) { read(); const k = kept.see; if (k && k.name === me.name && Array.isArray(k.games) && Date.now() + (kept.skew || 0) < k.end) { see = k; skew = kept.skew || 0; } }
    return true;
  }
  const look = () => { if (!document.hidden && !A.trying()) { if (signedIn()) paint(true); refresh(); } };
  A.on('home', () => { // A game was closed.
    halt(); pick = was = '';
    keep((k) => { if (k.live[playing]) k.live[playing].at = 0; }); // It broke down in the middle, without an end: rescue() takes it.
    paint(); look();
  });
  document.addEventListener('visibilitychange', look);
  addEventListener('pageshow', (e) => { if (e.persisted) look(); });
  addEventListener('online', look);
  ['pointerdown', 'keydown', 'scroll'].forEach((e) => addEventListener(e, () => { touched = Date.now(); }, { passive: true }));
  // Once a minute, and every 15 seconds in the first minutes after a link was sent. Not for a page that nobody is looking at.
  setInterval(() => {
    if (document.hidden || A.trying() || Date.now() - touched > 10 * MINUTE) return;
    paint();
    const wait = ended() || (me && see && !see.rivals.length && Date.now() - shared < 5 * MINUTE) ? 15000 : MINUTE;
    if ((me || ended()) && Date.now() - asked >= wait) look();
  }, 5000);

  signedIn();
  if (location.hash === '#pics') { picking = true; try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) {} } // "Change pic" on the profile page (js/progress.js).
  paint(true); refresh();
})();
