/* Útlendingaleikurinn ("the foreigners' game"): jurtu.com's quiz with friends, at jurtu.com/utlendingaleikurinn.
   Everyone gets the same open question ("Name a dog breed") and types one right answer before the time runs out.
   Answers everyone thinks of score 10, the rarest 100, and an answer nobody else in the room gave gets +25.
   Up to 8 friends play live in a room with a 4-letter code, or you play alone for practice. There is no leaderboard:
   points only count inside the room, and nothing is saved on a server.

   The questions and their answer lists are in questions.js (loaded when the game opens). The room server is
   race-server/quiz.js (Cloudflare, the same Worker as the Apex GP races). This file has 4 parts:
     1. Engine: reading the answer lists and checking a typed answer (also used by the tests).
     2. Rooms: the live room on the server, or a pretend room on this phone for playing alone.
     3. Screens: menu, lobby, question, answers, podium.
     4. The page: what the game needs from index.html. */
(() => {
  /* ---------- 1. Engine ---------- */
  const TIER_PTS = [0, 10, 25, 50, 100];
  const ONLY = 25; // An answer nobody else in the room gave.
  // How deep an answer sinks when the answers show. The rarest land on the bottom, at Útlendingastofnun.
  const TIERS = ['Still at the top', 'Common', 'Good one', 'Rare', 'Útlendingastofnun'];
  const REVEAL_MS = 11000; // How long the answers stay up (the same as REVEAL in race-server/quiz.js).

  // Two answers are the same if they match after this: small letters, Icelandic letters and accents made plain,
  // "the" / "a" in front dropped, and no spaces, dashes or dots.
  function norm(s) {
    return String(s || '').toLowerCase().trim()
      .replace(/þ/g, 'th').replace(/ð/g, 'd').replace(/æ/g, 'ae').replace(/[öø]/g, 'o').replace(/ß/g, 'ss').replace(/&/g, 'and')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/^(the|a|an)\s+/, '').replace(/[^a-z0-9]/g, '');
  }
  const slug = (s) => norm(s.replace(/[\s\-/.]+/g, '-')).slice(0, 24) || 'x';
  function dist(a, b, max) { // How many letters differ (Levenshtein), giving up above max.
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      let best = i;
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (cur[j] < best) best = cur[j];
      }
      if (best > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }

  // Turns a question's text into lookup tables (once per question).
  const parsed = new Map();
  function parse(q) {
    if (parsed.has(q.id)) return parsed.get(q.id);
    const lines = q.text.split('\n').map((l) => l.match(/^\s*([1-4]|no|strip):\s*(.*)$/)).filter(Boolean);
    const strips = [];
    lines.filter((m) => m[1] === 'strip').forEach((m) => m[2].split(';').forEach((r) => r.trim() && strips.push(new RegExp(r.trim()))));
    const clean = (s) => { let n = norm(s); for (const r of strips) { const t = n.replace(r, ''); if (t) n = t; } return n; };
    const P = { q, answers: [], byKey: {}, index: new Map(), no: new Map(), clean };
    for (const m of lines) {
      if (m[1] === 'strip') continue;
      for (const item of m[2].split(';')) {
        if (!item.trim()) continue;
        if (m[1] === 'no') {
          const [names, why] = item.split('>');
          for (const n of names.split('=')) if (clean(n)) P.no.set(clean(n), (why || 'Not on the list!').trim());
          continue;
        }
        const names = item.split('=').map((n) => n.trim()).filter(Boolean);
        let key = slug(names[0]);
        while (P.byKey[key]) key = key.slice(0, 22) + '-' + (P.answers.length % 10);
        const a = { key, name: names[0], tier: Number(m[1]) };
        P.answers.push(a); P.byKey[key] = a;
        for (const n of names) { const c = clean(n); if (c && !P.index.has(c)) P.index.set(c, a); }
      }
    }
    parsed.set(q.id, P);
    return P;
  }

  // Checks what a player typed. Returns { a } for a right answer, or { why } when it is not accepted.
  function check(P, typed) {
    const t = P.clean(typed);
    if (!t) return { why: 'Type an answer first.' };
    const tries = [t];
    if (t.endsWith('es')) tries.push(t.slice(0, -2));
    if (t.endsWith('s')) tries.push(t.slice(0, -1));
    tries.push(t + 's');
    for (const x of tries) if (P.index.has(x)) return { a: P.index.get(x) };
    for (const x of tries) if (P.no.has(x)) return { why: P.no.get(x) };
    // Small typos: 1 letter off from 5 letters on, 2 letters off from 9 letters on. Two different answers just as
    // close means we can't tell which one was meant.
    const max = t.length >= 9 ? 2 : t.length >= 5 ? 1 : 0;
    if (max) {
      let best = max + 1, hit = null, tie = false;
      for (const [k, a] of P.index) {
        if (k.length < 4) continue;
        const d = dist(t, k, max);
        if (d < best) { best = d; hit = a; tie = false; } else if (d === best && hit && a !== hit) tie = true;
      }
      if (hit && !tie) return { a: hit };
      if (hit && tie) return { why: 'Check the spelling, that could be more than one answer.' };
    }
    return { why: 'Not on my list. Try another one!' };
  }
  window.UtlEngine = { norm, parse, check, TIER_PTS, ONLY };

  /* ---------- Small helpers ---------- */
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem('utl:' + k)); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('utl:' + k, JSON.stringify(v)); } catch (e) { /* Private mode: fine. */ } },
  };
  // The same name rule as jurtu.com's leaderboards and the room server: capitals, digits, space, _ and -, at most 12.
  // Iceland's letters are made plain first, so ÞÓRA BJÖRK becomes THORA BJORK and not RA BJRK.
  const cleanName = (v) => String(v || '').toUpperCase().replace(/Þ/g, 'TH').replace(/Ð/g, 'D').replace(/Æ/g, 'AE').replace(/[ÖØ]/g, 'O')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12);
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
  const newCode = () => Array.from({ length: 4 }, () => CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)]).join('');
  const SERVER = (() => {
    const u = new URLSearchParams(location.search).get('utlserver'); // For testing on a computer only.
    if (u && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return u;
    return 'wss://pocketarcade.net';
  })() + '/api/race/quiz/';
  let bankPromise = null;
  function loadBank() {
    if (window.UtlBank) return Promise.resolve(window.UtlBank);
    if (!bankPromise) bankPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      const me = document.querySelector('script[src*="game.js"]');
      s.src = me ? me.src.replace('game.js', 'questions.js') : 'questions.js';
      s.onload = () => resolve(window.UtlBank);
      s.onerror = () => { bankPromise = null; reject(new Error('load')); };
      document.head.appendChild(s);
    });
    return bankPromise;
  }

  // The host's phone picks the questions: a random draw from all of them, any topic, with the ones this phone
  // played lately at the back of the line so they don't come up again soon.
  function pickQuestions(bank, n) {
    const recent = store.get('recent', []);
    const pool = shuffle(bank.QS.slice());
    pool.sort((a, b) => recent.includes(a.id) - recent.includes(b.id)); // A stable sort: each half stays shuffled.
    const out = shuffle(pool.slice(0, n));
    store.set('recent', out.map((q) => q.id).concat(recent).slice(0, 45));
    return out.map((q) => q.id);
  }

  /* ---------- 2. Rooms ----------
     Both kinds of room take messages with send({...}) and answer through onmsg, in the same words as
     race-server/quiz.js, so the screens don't care which one they talk to. */
  function liveRoom(code, make, name, onmsg, onclose) {
    let ws, ping, closed = false;
    try { ws = new WebSocket(SERVER + code + '?name=' + encodeURIComponent(name) + (make ? '&make=1' : '')); } catch (e) { setTimeout(() => onclose('Can\'t reach the room server.'), 0); return { send() {}, close() {} }; }
    let opened = false;
    ws.onopen = () => { opened = true; ping = setInterval(() => { try { ws.send('ping'); } catch (e) {} }, 20000); };
    ws.onmessage = (e) => { if (e.data === 'pong') return; let m; try { m = JSON.parse(e.data); } catch (x) { return; } onmsg(m); };
    ws.onclose = () => { clearInterval(ping); if (!closed) onclose(opened ? 'The connection was lost.' : 'Can\'t reach the room server. Check the internet and try again.'); closed = true; };
    return {
      send(m) { if (ws.readyState === 1) ws.send(JSON.stringify(m)); },
      close() { closed = true; clearInterval(ping); try { ws.close(); } catch (e) {} },
    };
  }

  // Playing alone: a pretend room on this phone that works like the server (no "only you" bonus with one player).
  function soloRoom(name, onmsg) {
    const r = { code: '', host: 1, phase: 'lobby', n: 7, secs: 30, qs: [], i: -1, scores: {}, best: null };
    let timer = null, ans = null, ends = 0;
    const room = () => ({ t: 'room', code: '', host: 1, phase: r.phase, n: r.n, secs: r.secs, i: r.i, qs: r.qs, players: [{ id: 1, name, slot: 0 }], scores: r.scores, got: ans ? [name] : [], left: r.phase === 'q' ? Math.max(0, ends - Date.now()) : 0 });
    const later = (fn, ms) => { clearTimeout(timer); timer = setTimeout(fn, ms); };
    const emit = (m) => setTimeout(() => onmsg(m), 0);
    const ask = (i) => { r.phase = 'q'; r.i = i; ans = null; ends = Date.now() + r.secs * 1000; later(reveal, r.secs * 1000 + 300); emit(room()); emit({ t: 'q', i, id: r.qs[i], secs: r.secs, left: r.secs * 1000 }); };
    const reveal = () => {
      const x = ans || { a: '', tier: 0 };
      const pts = x.a ? TIER_PTS[x.tier] : 0;
      r.scores[name] += pts;
      if (pts && (!r.best || pts > r.best.pts)) r.best = { name, a: x.a, id: r.qs[r.i], pts };
      r.phase = 'reveal';
      later(after, REVEAL_MS);
      emit({ t: 'reveal', i: r.i, id: r.qs[r.i], res: ans ? { [name]: { a: x.a, tier: x.tier, pts, only: false } } : {}, scores: r.scores, last: r.i >= r.qs.length - 1 });
      emit(room());
    };
    const after = () => {
      if (r.i < r.qs.length - 1) return ask(r.i + 1);
      clearTimeout(timer); r.phase = 'end';
      emit({ t: 'end', scores: r.scores, best: r.best }); emit(room());
    };
    emit({ t: 'hi', you: 1, name }); emit(room());
    return {
      send(m) {
        if (m.t === 'set' && r.phase === 'lobby') { if ([5, 7, 10].includes(m.n)) r.n = m.n; if ([20, 30, 45].includes(m.secs)) r.secs = m.secs; emit(room()); }
        else if (m.t === 'start' && r.phase === 'lobby') { r.qs = m.qs; r.scores = { [name]: 0 }; r.best = null; ask(0); }
        else if (m.t === 'ans' && r.phase === 'q' && m.i === r.i && !ans) { ans = { a: m.a, tier: m.tier }; emit({ t: 'got', who: [name] }); later(reveal, 400); }
        else if (m.t === 'next' && r.phase === 'reveal') after();
        else if (m.t === 'again' && r.phase === 'end') { r.phase = 'lobby'; r.i = -1; r.qs = []; emit(room()); }
      },
      close() { clearTimeout(timer); },
    };
  }

  /* ---------- 3. Screens ---------- */

  function play(kit) {
    const { stage, el, hud } = kit;
    const L = kit.life();
    let typed = cleanName(store.get('name', '') || kit.me()); // The name the player typed. In a room the server may add a number to it.
    const me = typed;
    const S = { room: null, you: 0, name: me, solo: false, bank: null, q: null, P: null, mine: null, ends: 0, reveal: null, end: null, shown: '' };
    let conn = null, tick = 0;
    L.onEnd(() => { tick++; if (conn) conn.close(); conn = null; });

    const root = el('div', 'utl');
    stage.textContent = ''; stage.appendChild(root);
    const btn = (text, cls, fn) => { const b = el('button', 'btn ' + (cls || ''), text); b.type = 'button'; b.addEventListener('click', fn); return b; };
    // Clears the screen for a new view, which starts at the top of the page. The same view drawn again (the lobby
    // after a new player joins) stays where the player had scrolled to.
    const screen = (name) => {
      if (S.shown !== name) window.scrollTo(0, 0);
      if (S.stopDive) { S.stopDive(); S.stopDive = null; }
      S.shown = name; S.surf = null; root.textContent = ''; root.className = 'utl utl-' + name;
      return root;
    };
    const topicOf = (id) => (S.bank ? S.bank.TOPICS.find((t) => t.id === id) : null) || { name: id, ico: '❓' };
    const qById = (id) => S.bank.QS.find((q) => q.id === id);
    const isHost = () => S.room && S.room.host === S.you;
    const playing = () => S.room && S.room.scores && S.room.scores[S.name] !== undefined;

    hud('');
    screen('load').append(el('p', 'utl-note', 'Loading the questions...'));
    loadBank().then((b) => { S.bank = b; menu(); }, () => {
      screen('load').append(el('p', 'msg', 'Couldn\'t load the questions. Check the internet.'), btn('Try again', '', () => play(kit)));
    });

    /* Menu */
    function menu(msg) {
      if (conn) conn.close(); conn = null; S.room = null; hud('');
      const r = screen('menu');
      window.UtlDive.surface(r, { cls: 'top menu' });
      const top = el('div', 'utl-title');
      top.append(el('h2', null, 'Útlendinga\u00adleikurinn'), el('p', null, 'Name it. The rarer, the deeper it sinks.'));
      const join = el('form', 'utl-join');
      const code = el('input'); code.maxLength = 4; code.placeholder = 'CODE'; code.autocomplete = 'off';
      const last = store.get('room', null); // The last room joined, for 2 hours, so a dropped player can get back in fast.
      if (last && Date.now() - last.at < 2 * 3600 * 1000) code.value = last.code; code.setAttribute('autocapitalize', 'characters'); code.setAttribute('aria-label', 'Room code');
      const jb = el('button', 'btn blue', 'Join'); jb.type = 'submit';
      join.append(code, jb);
      const who = el('input', 'utl-name'); who.maxLength = 12; who.placeholder = 'YOUR NAME'; who.autocomplete = 'nickname'; who.value = typed;
      who.setAttribute('autocapitalize', 'characters'); who.setAttribute('aria-label', 'Your name'); who.spellcheck = false;
      // A room needs a name the others can see. It is remembered on this device for next time.
      const named = () => {
        S.name = typed = cleanName(who.value); who.value = S.name;
        if (!S.name) { note.textContent = 'Type your name first.'; who.focus(); return false; }
        store.set('name', S.name); return true;
      };
      join.addEventListener('submit', (e) => { e.preventDefault(); const c = code.value.toUpperCase().replace(/[^A-Z]/g, ''); if (!named()) return; if (c.length !== 4) { note.textContent = 'A room code is 4 letters.'; return; } open(c, false); });
      const note = el('p', 'msg', msg || '');
      const how = el('ol', 'utl-how');
      ['Everyone gets the same question, like "Name a dog breed".', 'Type one right answer before the time runs out.',
        'Then the answers sink: the ones everyone thinks of stop near the top for 10 points. The rarest sink all the way down to Útlendingastofnun for 100.', 'Nobody else in the room said it? +25 more.']
        .forEach((t) => how.appendChild(el('li', null, t)));
      const card = el('div', 'utl-card');
      card.append(el('h3', null, 'Play with friends (up to 8)'), who, btn('Make a room', '', () => { if (named()) open(newCode(), true, 0); }),
        el('p', 'utl-or', 'or join with a code'), join);
      r.append(top, note, card, btn('Play alone (practice)', 'green', () => { typed = cleanName(who.value); S.name = typed || 'YOU'; openSolo(); }), el('h3', null, 'How it works'), how);
    }

    /* Joining a room */
    function open(code, make, tries) {
      screen('load').append(el('p', 'utl-note', make ? 'Making a room...' : 'Joining room ' + code + '...'));
      S.solo = false; S.reveal = null; S.end = null; S.q = null;
      conn = liveRoom(code, make, S.name, (m) => {
        if (m.t === 'error') {
          conn.close(); conn = null;
          if (m.msg === 'taken' && make && (tries || 0) < 5) return open(newCode(), true, (tries || 0) + 1);
          return menu(m.msg === 'taken' ? 'Couldn\'t make a room. Try again.' : m.msg);
        }
        onMsg(m);
      }, (why) => { conn = null; menu(why); });
    }
    function openSolo() {
      S.solo = true; S.reveal = null; S.end = null; S.q = null;
      conn = soloRoom(S.name, onMsg);
    }
    const send = (m) => { if (conn) conn.send(m); };

    function onMsg(m) {
      if (m.t === 'hi') { S.you = m.you; S.name = m.name; return; }
      if (m.t === 'room') {
        const was = S.room && S.room.phase;
        if (!S.solo && (!S.room || S.room.code !== m.code)) store.set('room', { code: m.code, at: Date.now() });
        S.room = m;
        if (m.phase === 'lobby') return lobby();
        if (m.phase === 'q') { if (!S.q || S.q.i !== m.i) question({ i: m.i, id: m.qs[m.i], secs: m.secs, left: m.left }); else whoAnswered(m.got); }
        if (m.phase === 'reveal' && S.shown !== 'reveal') waitScreen('Showing the answers...');
        if (m.phase === 'end' && S.shown !== 'end') waitScreen('The game is over. The host can start a new one.');
        if (was !== m.phase || S.shown === 'lobby') hudLine();
        return;
      }
      if (m.t === 'q') return S.shown === 'q' && S.q && S.q.i === m.i && S.q.q.id === m.id ? null : question(m);
      if (m.t === 'got') return whoAnswered(m.who);
      if (m.t === 'reveal') { S.reveal = m; return reveal(); }
      if (m.t === 'end') { S.end = m; return podium(); }
    }
    function hudLine() {
      const r = S.room;
      if (!r || r.phase === 'lobby') return hud(S.solo ? 'Practice' : r ? 'Room ' + r.code : '');
      const mine = r.scores[S.name];
      hud('Q ' + (r.i + 1) + '/' + r.qs.length + (mine !== undefined ? ' · ' + mine + ' pts' : ' · watching'));
    }
    function waitScreen(text) { screen('wait').append(el('p', 'utl-note', text), btn('Leave the room', 'blue', () => menu())); }

    /* Lobby: who is here, settings, start */
    function lobby() {
      const r = S.room;
      S.q = null;
      hudLine();
      const box = screen('lobby');
      // Everyone in the room hangs over the water, ready to drop in.
      S.surf = window.UtlDive.surface(box, { cls: 'top', seen: S.seen || (S.seen = new Set()) });
      S.surf.set(r.players.map((p) => p.name), [], S.name);
      if (!S.solo) {
        const code = el('div', 'utl-code');
        code.append(el('small', null, 'Room code'), el('strong', null, r.code), el('span', null, 'Friends press Join and type this code.'));
        box.appendChild(code);
        const ps = el('ul', 'utl-players');
        r.players.forEach((p) => {
          const li = el('li', p.name === S.name ? 'me' : null, p.name);
          if (p.id === r.host) li.appendChild(el('b', null, ' ★ host'));
          ps.appendChild(li);
        });
        box.append(el('h3', null, 'Players (' + r.players.length + '/8)'), ps);
      }
      // No topic to pick: every game is a random mix of all the questions.
      box.appendChild(el('p', 'utl-mix', '🎲 Every question is a surprise: geography, animals, sport, food, movies and games, music and Iceland, all mixed.'));
      const host = isHost();
      const seg = (label, opts, cur, fn) => {
        const row = el('div', 'utl-seg'); row.appendChild(el('span', null, label));
        opts.forEach((o) => { const b = el('button', o === cur ? 'on' : '', String(o)); b.type = 'button'; b.disabled = !host; b.addEventListener('click', () => fn(o)); row.appendChild(b); });
        return row;
      };
      box.append(seg('Questions', [5, 7, 10], r.n, (n) => send({ t: 'set', n, secs: r.secs })),
        seg('Seconds each', [20, 30, 45], r.secs, (secs) => send({ t: 'set', n: r.n, secs })));
      if (host) {
        box.appendChild(btn(S.solo ? 'Start' : 'Start the game', 'big', () => {
          send({ t: 'start', qs: pickQuestions(S.bank, S.room.n) });
        }));
        if (!S.solo && r.players.length < 2) box.appendChild(el('p', 'utl-note', 'Waiting for friends... You can also start alone.'));
      } else {
        const h = r.players.find((p) => p.id === r.host);
        box.appendChild(el('p', 'utl-note', 'Waiting for ' + (h ? h.name : 'the host') + ' to start...'));
      }
      box.appendChild(btn(S.solo ? 'Back' : 'Leave the room', 'blue small', () => menu()));
    }

    /* A question */
    function question(m) {
      const q = qById(m.id);
      if (!q) return waitScreen('This question is missing on your phone. Reload the page.');
      S.q = { i: m.i, q }; S.P = parse(q); S.mine = null; S.reveal = null;
      S.ends = performance.now() + (m.left == null ? m.secs * 1000 : m.left);
      const total = m.secs * 1000;
      hudLine();
      const box = screen('q');
      const t = topicOf(q.topic);
      const head = el('div', 'utl-qhead');
      head.append(el('span', 'utl-chip', t.ico + ' ' + t.name), el('span', null, 'Question ' + (m.i + 1) + ' of ' + (S.room ? S.room.qs.length : '?')));
      const time = el('div', 'utl-time'); const bar = el('i'); time.appendChild(bar);
      const secs = el('b', 'utl-secs', '');
      head.appendChild(secs);
      const ask = el('h2', 'utl-ask');
      // The question comes in word by word.
      q.q.split(' ').forEach((word, k) => { const w = el('span', 'utl-word', word); w.style.animationDelay = (k * 45) + 'ms'; ask.append(w, ' '); });
      const form = el('form', 'utl-answer');
      const input = el('input');
      Object.assign(input, { type: 'text', maxLength: 40, autocomplete: 'off', placeholder: 'Your answer', spellcheck: false });
      input.setAttribute('autocapitalize', 'off'); input.setAttribute('autocorrect', 'off'); input.setAttribute('enterkeyhint', 'send'); input.setAttribute('aria-label', 'Your answer');
      const go = el('button', 'btn', 'Go'); go.type = 'submit';
      form.append(input, go);
      const fb = el('p', 'utl-fb', '');
      const give = el('button', 'link', 'I give up on this one'); give.type = 'button';
      // The sea on top: everyone hangs over the water as a name tag and drops in when they have answered.
      S.surf = window.UtlDive.surface(box, { cls: 'top' });
      box.append(head, time, ask, form, fb, give);
      const watching = !playing();
      if (watching) { input.disabled = go.disabled = true; give.hidden = true; fb.textContent = 'You joined in the middle of a game. You\'ll play in the next one!'; }
      const lock = (a) => {
        S.mine = a; input.disabled = go.disabled = true; give.hidden = true;
        fb.className = 'utl-fb ok';
        fb.textContent = a ? '✓ ' + a.name + '. Locked in! Waiting for the others...' : 'You gave up on this one.';
        if (a && form.animate) form.animate([{ boxShadow: '0 0 0 0 rgba(95, 224, 138, .9)' }, { boxShadow: '0 0 0 14px rgba(95, 224, 138, 0)' }], { duration: 600 });
        send({ t: 'ans', i: m.i, a: a ? a.key : '', tier: a ? a.tier : 0 });
      };
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (S.mine !== null || watching || performance.now() > S.ends) return;
        const res = check(S.P, input.value);
        if (res.a) return lock(res.a);
        fb.className = 'utl-fb bad'; fb.textContent = res.why;
        form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
        input.select();
      });
      give.addEventListener('click', () => { if (S.mine === null && !watching) lock(null); });
      if (!watching && matchMedia('(pointer: fine)').matches) input.focus();
      whoAnswered(S.room ? S.room.got : []);
      const n = ++tick;
      const run = () => {
        if (n !== tick || S.shown !== 'q') return false;
        const left = Math.max(0, S.ends - performance.now());
        bar.style.width = (100 * left / total) + '%';
        bar.classList.toggle('hurry', left < 6000);
        secs.textContent = Math.ceil(left / 1000) + 's';
        if (left <= 0 && S.mine === null && !watching) {
          S.mine = false; input.disabled = go.disabled = true; give.hidden = true;
          fb.className = 'utl-fb bad'; fb.textContent = 'Time\'s up!';
        }
        return true;
      };
      L.frame(run);
    }
    function whoAnswered(names) {
      if (S.shown !== 'q' || !S.surf || !S.room) return;
      S.surf.set(Object.keys(S.room.scores), names || [], S.name);
    }

    /* The answers: they drop into the sea and sink (dive.js). The rarer, the deeper. */
    function reveal() {
      const m = S.reveal, q = qById(m.id), P = parse(q);
      hudLine();
      const box = screen('reveal');
      const head = el('div', 'utl-rhead');
      head.appendChild(el('p', 'utl-small', 'Question ' + (m.i + 1) + ': ' + q.q));
      const foot = el('div', 'utl-row2');
      const count = el('span', 'utl-note', '');
      foot.appendChild(count);
      if (isHost()) foot.appendChild(btn(m.last ? 'See who won ▶' : 'Next ▶', '', () => send({ t: 'next' })));
      head.appendChild(foot);
      box.appendChild(head);
      const names = Object.keys(m.scores);
      const tierOf = (n) => { const x = m.res[n]; return x && x.a ? x.tier : 0; };
      const said = (n) => { const x = m.res[n], a = x && x.a ? P.byKey[x.a] : null; return a ? a.name : x && x.a ? x.a : (x ? 'gave up' : 'no answer'); };
      const cards = names.map((n) => {
        const x = m.res[n], t = tierOf(n);
        return { who: n, ans: said(n), tier: t, m: TIER_PTS[t] * 10, only: !!(x && x.only), me: n === S.name, label: t ? '+' + TIER_PTS[t] : '0', mine: t ? '+' + x.pts : '0' };
      });
      const me = cards.find((c) => c.me);
      const lines = [1, 2, 3, 4].map((t) => ({ m: TIER_PTS[t] * 10, name: TIERS[t], right: '+' + TIER_PTS[t], cls: t === 4 ? 'gold' : '' }));
      const sea = el('div', 'utl-dive');
      box.appendChild(sea);
      const dive = window.UtlDive.run(sea, cards, lines, { bonus: '+' + ONLY + ' only you!', bonusOther: '+' + ONLY + ' only one!', mineLabel: 'You got', mineText: me ? me.mine : '' });
      S.stopDive = dive.stop;
      const landed = dive.ms;
      // Under the sea: everyone's answer in a list, rare answers nobody said (to learn something), and the score.
      const after = el('div', 'utl-after');
      const res = el('ol', 'utl-res');
      names.slice().sort((a, b) => ((m.res[b] || {}).pts || 0) - ((m.res[a] || {}).pts || 0)).forEach((n) => {
        const x = m.res[n], t = tierOf(n);
        const li = el('li', 't' + t + (n === S.name ? ' me' : ''));
        li.append(el('span', 'who', n), el('span', 'ans', said(n)), el('span', 'tier', TIERS[t]), el('b', null, t ? '+' + x.pts : '0'));
        res.appendChild(li);
      });
      after.appendChild(res);
      const seen = new Set(Object.values(m.res).map((x) => x.a));
      const rare = shuffle(P.answers.filter((a) => a.tier === 4 && !seen.has(a.key))).slice(0, 3);
      const rare3 = rare.length ? rare : shuffle(P.answers.filter((a) => a.tier === 3 && !seen.has(a.key))).slice(0, 3);
      if (rare3.length) after.appendChild(el('p', 'utl-missed', '💎 Rare ones nobody said: ' + rare3.map((a) => a.name).join(', ')));
      if (!S.solo) {
        const total = el('ol', 'utl-total');
        Object.keys(m.scores).sort((a, b) => m.scores[b] - m.scores[a]).forEach((n) => {
          const li = el('li', n === S.name ? 'me' : ''); li.append(el('span', null, n), el('b', null, m.scores[n] + ' pts')); total.appendChild(li);
        });
        const score = el('div', 'utl-score'); score.append(el('h3', null, 'Score'), total); after.appendChild(score);
      }
      box.appendChild(after);
      // The list and the new score show when the last answer has landed, so they don't give the ending away.
      if (landed && after.animate) after.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 350, delay: landed, fill: 'backwards' });
      const until = performance.now() + REVEAL_MS, n = ++tick;
      L.frame(() => {
        if (n !== tick || S.shown !== 'reveal') return false;
        count.textContent = (m.last ? 'The winner in ' : 'Next question in ') + Math.ceil(Math.max(0, until - performance.now()) / 1000) + '...';
        return true;
      });
    }

    /* The podium */
    function podium() {
      const m = S.end;
      hud(S.solo ? 'Practice' : 'Room ' + (S.room ? S.room.code : ''));
      const box = screen('end');
      const order = Object.keys(m.scores).sort((a, b) => m.scores[b] - m.scores[a]);
      if (S.solo) {
        const score = m.scores[S.name] || 0, n = S.room ? S.room.qs.length : 7;
        const bests = store.get('best', {}), old = bests[n] || 0;
        if (score > old) { bests[n] = score; store.set('best', bests); }
        box.append(el('h2', null, score > old && old ? 'New best!' : 'Well played!'), el('div', 'utl-big', score + ' points'),
          el('p', 'utl-note', 'Your best with ' + n + ' questions: ' + Math.max(score, old) + ' points (saved on this phone only).'));
      } else {
        // The final dive: everyone sinks together, the last place stops first, and the winner goes all the way
        // down to Útlendingastofnun. The podium shows when the winner lands.
        const scores = [...new Set(order.map((n) => m.scores[n]))]; // Highest first. Same score, same place.
        const N = scores.length;
        const place = (n) => scores.indexOf(m.scores[n]);
        const nth = (r) => (r === 0 ? 'Winner' : (r + 1) + (['st', 'nd', 'rd'][r] || 'th'));
        const depth = (r) => (scores[r] > 0 ? Math.round(1000 * (N - r) / N) : 0);
        const cards = order.map((n) => {
          const r = place(n);
          return { who: (r === 0 ? '🏆 ' : '') + nth(r) + ' · ' + m.scores[n] + ' pts', ans: n, tier: r === 0 ? 4 : r === 1 ? 3 : r === 2 ? 2 : 1, m: depth(r), me: n === S.name, label: r === 0 ? '🏆' : '#' + (r + 1) };
        });
        const lines = scores.map((sc, r) => ({ m: depth(r), name: nth(r), right: sc + ' pts', cls: r === 0 ? 'gold' : '' })).filter((L) => L.m > 0);
        box.appendChild(el('p', 'utl-small utl-final', 'The final dive: who goes deepest?'));
        const sea = el('div', 'utl-dive');
        box.appendChild(sea);
        const mine = order.includes(S.name) ? nth(place(S.name)) : '';
        const dive = window.UtlDive.run(sea, cards, lines, { oneColumn: true, mineLabel: 'You', mineText: mine, burstAll: true });
        S.stopDive = dive.stop;
        const after = el('div', 'utl-after');
        const pod = el('div', 'utl-podium');
        [1, 0, 2].forEach((k) => {
          const n = order[k];
          if (!n) return;
          const col = el('div', 'p' + (k + 1) + (n === S.name ? ' me' : ''));
          col.append(el('span', 'medal', ['🥇', '🥈', '🥉'][k]), el('strong', null, n), el('span', null, m.scores[n] + ' pts'), el('i'));
          pod.appendChild(col);
        });
        after.append(el('h2', null, order[0] === S.name ? 'You won! 🏆' : order[0] + ' wins!'), pod);
        if (order.length > 3) {
          const rest = el('ol', 'utl-total'); rest.start = 4;
          order.slice(3).forEach((n) => { const li = el('li', n === S.name ? 'me' : ''); li.append(el('span', null, n), el('b', null, m.scores[n] + ' pts')); rest.appendChild(li); });
          after.appendChild(rest);
        }
        box.appendChild(after);
        if (dive.ms && after.animate) after.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 400, delay: dive.ms, fill: 'backwards' });
      }
      if (m.best) {
        const q = qById(m.best.id), a = q && parse(q).byKey[m.best.a];
        if (a) box.appendChild(el('p', 'utl-missed', '💎 Rarest answer: ' + (S.solo ? '' : m.best.name + ' said ') + a.name + ' (' + q.q.replace(/^Name /, '') + ')'));
      }
      const row = el('div', 'row');
      if (isHost()) row.appendChild(btn('Play again', '', () => send({ t: 'again' })));
      else row.appendChild(el('p', 'utl-note', 'The host can start a new game.'));
      row.appendChild(btn(S.solo ? 'Back' : 'Leave the room', 'blue', () => menu()));
      box.appendChild(row);
    }
  }

  /* ---------- 4. The page ---------- */
  // index.html has the bar (back link, name, a line of status text) and an empty stage. The game starts right away.
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function start() {
    const stage = document.getElementById('stage'), status = document.getElementById('hud');
    if (!stage) return;
    const ends = [];
    let jurtuName = ''; try { jurtuName = localStorage.getItem('arcade:name') || ''; } catch (e) { /* Private mode: fine. */ }
    play({
      stage, el, hud: (t) => { status.textContent = t; }, me: () => jurtuName, // Your leaderboard name on jurtu.com is filled in for you.
      life: () => ({
        frame(fn) { const loop = (t) => { if (fn(t) !== false) requestAnimationFrame(loop); }; requestAnimationFrame(loop); }, // Runs until fn says false.
        onEnd(fn) { ends.push(fn); },
      }),
    });
    window.addEventListener('pagehide', () => ends.forEach((fn) => fn())); // Leaving the page leaves the room.
  }
  if (typeof document !== 'object' || !document) return; // The question checker (tests) runs this file without a page.
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
