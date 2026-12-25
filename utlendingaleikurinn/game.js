/* Útlendingaleikurinn ("the foreigners' game"): jurtu.com's quiz with friends, at jurtu.com/utlendingaleikurinn.
   Everyone gets the same open question ("Name a dog breed") and types one right answer before the time runs out.
   Answers everyone thinks of score 10, the rarest 100, and an answer nobody else in the room gave gets +25.
   Up to 8 friends play live in a room with a 4-letter code. There is no leaderboard: points only count inside the
   room, and nothing is saved on a server.
   Alone there are three ways to play (all on this phone, see soloRoom):
     - Daily Dive: 7 questions, the same for everyone that day, one try. Every point is 10 m of depth (7,000 m at
       most). It keeps a day streak and makes a result to share, without giving the answers away.
     - Endless dive: question after question with 3 air tanks. A miss costs a tank, a 100-point answer gives one back.
     - Practice: a normal game of 5, 7 or 10 questions.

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
  // norm() drops "+" and "#", so "C++" and "C#" both become "c". Where that matters, spell() writes them as words.
  const spell = (s) => String(s || '').replace(/\+/g, 'plus').replace(/#/g, 'sharp');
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
    const P = { q, answers: [], byKey: {}, index: new Map(), full: new Map(), exact: new Map(), no: new Map(), clean };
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
        for (const n of names) {
          const c = clean(n), x = clean(spell(n));
          if (c && !P.index.has(c)) P.index.set(c, a);
          if (strips.length && norm(n) !== c && !P.full.has(norm(n))) P.full.set(norm(n), a); // The whole name, for typos in the part that is left out ("Blue cheeze").
          if (x && !P.exact.has(x)) P.exact.set(x, a); // With "+" and "#" spelled out, see check.
        }
      }
    }
    parsed.set(q.id, P);
    return P;
  }

  // Checks what a player typed. Returns { a } for a right answer, or { why } when it is not accepted.
  function check(P, typed) {
    const t = P.clean(typed);
    if (!t) return { why: /[^\s!-\/:-@[-`{-~]/.test(String(typed || '')) ? 'Write it with the letters A to Z.' : 'Type an answer first.' };
    const raw = norm(typed), no = P.no.get(raw) || (!P.index.has(raw) && P.no.get(raw.replace(/s$/, '')));
    if (no) return { why: no }; // "Tulip" is no tree, although "Tulip tree" is.
    // First the answer just as it was typed, with "+" and "#" spelled out: "C" is C, not C++. Everything else goes
    // on as before, where "Romeo Juliet" finds "Romeo + Juliet".
    const exact = P.exact.get(P.clean(spell(typed)));
    if (exact) return { a: exact };
    const tries = [t];
    if (t.endsWith('ies')) tries.push(t.slice(0, -3) + 'y'); // "Strawberries"
    if (t.endsWith('es')) tries.push(t.slice(0, -2));
    if (t.endsWith('s')) tries.push(t.slice(0, -1));
    tries.push(t + 's');
    for (const x of tries) if (P.index.has(x)) return { a: P.index.get(x) };
    for (const x of tries) if (P.no.has(x)) return { why: P.no.get(x) };
    // Small typos: 1 letter off from 5 letters on, 2 letters off from 9 letters on. Two different answers just as
    // close means we can't tell which one was meant.
    for (const [word, list] of [[t, P.index], [raw, P.full]]) {
      const max = word.length >= 9 && (list === P.index || word === t) ? 2 : word.length >= 5 ? 1 : 0; // With the word that is left out still there, 2 is too many: "Golf cheese" is no "Goat cheese".
      if (!max) continue;
      let best = max + 1, hit = null, tie = false;
      for (const [k, a] of list) {
        if (k.length < 4) continue;
        const d = dist(word, k, max);
        if (d < best) { best = d; hit = a; tie = false; } else if (d === best && hit && a !== hit) tie = true;
      }
      if (hit && !tie) return { a: hit };
      if (hit && tie) return { why: 'Check the spelling, that could be more than one answer.' };
    }
    return { why: 'Not on my list. Try another one!' };
  }
  window.UtlEngine = { norm, parse, check, TIER_PTS, ONLY, getQ, loadQs, loadBank, dailyIds: (qs, key) => dailyIds(qs, key), dayKey: (d) => dayKey(d), pickQuestions: (b, n) => pickQuestions(b, n) }; // For checks and tests.

  /* ---------- Small helpers ---------- */
  const unsaved = {}; // What the phone refused to save (private mode): kept until the page is closed.
  const store = {
    get(k, d) {
      let v = null;
      try { v = JSON.parse(localStorage.getItem('utl:' + k)); } catch (e) { /* No storage: see below. */ }
      if (v == null && k in unsaved) v = JSON.parse(unsaved[k]);
      return v == null ? d : v;
    },
    set(k, v) { try { localStorage.setItem('utl:' + k, JSON.stringify(v)); delete unsaved[k]; } catch (e) { unsaved[k] = JSON.stringify(v); } },
  };
  // The same name rule as jurtu.com's leaderboards and the room server: capitals, digits, space, _ and -, at most 12.
  // Iceland's letters are made plain first, so ÞÓRA BJÖRK becomes THORA BJORK and not RA BJRK.
  const cleanName = (v) => String(v || '').toUpperCase().replace(/Þ/g, 'TH').replace(/Ð/g, 'D').replace(/Æ/g, 'AE').replace(/[ÖØ]/g, 'O').replace(/Ł/g, 'L').replace(/Đ/g, 'D').replace(/Œ/g, 'OE')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12).trim();
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const fmtM = (m) => Math.round(m).toLocaleString('en-US') + ' m';

  /* ---------- How easy the games are ----------
     Most questions are everyday ones: wide questions anyone can answer, like "Name a farm animal" or "Name a country in
     Africa". Every right answer scores, and the rarer the answer the more it scores (10, 25, 50 or 100 points), so a
     rare answer is the bonus. These are the "e-" questions in questions.js and the hand-written ones that file lists as
     easy (EASY, at the end of it). The few others are for fans. EASY_SHARE is the one number that says how many. */
  const EASY_SHARE = 0.85; // 6 of 7 in every game and every Daily Dive. 1 is only everyday questions, 0 is the old games.
  const isEasy = (q) => !!q.easy || q.id.startsWith('e-');

  /* ---------- The Daily Dive's days ----------
     A day is the player's own calendar day ("2026-12-17"), so a new dive opens at their midnight. */
  const DAILY_N = 7, DAILY_SECS = 25, AIR = 3;
  const dayKey = (d) => { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const dayDate = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
  const dayBefore = (key, n) => { const d = dayDate(key); d.setDate(d.getDate() - (n || 1)); return dayKey(d); };
  const dayName = (key) => { const d = dayDate(key); return d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]; };
  const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  // The day's questions, the same on every phone: mostly everyday questions anyone can answer (6 of the 7) and
  // 1 for fans, mixed.
  // Each kind is dealt like a pack of cards: shuffled (the shuffle only depends on the round's number), then each
  // day takes the next few, so nothing comes twice before the whole pack has been used. Then a new round starts with
  // a new shuffle. A card from the last 3 days of the old round is never in the first 3 days of the new one.
  // Adding or removing a question in questions.js changes every pack, so the dives change from that moment on.
  const DAILY_EASY = Math.min(DAILY_N, Math.round(DAILY_N * EASY_SHARE)), DAY0 = Date.UTC(2026, 11, 1);
  const dayNum = (key) => { const [y, m, d] = key.split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - DAY0) / 864e5); };
  function deal(ids, per, n) {
    const days = Math.floor(ids.length / per); // Days in a round.
    if (days < 1) return ids.slice();
    const round = Math.floor(n / days), day = n - round * days;
    const pack = (r) => ids.map((id) => [hash(r + '|' + id), id]).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1)).map((x) => x[1]);
    let now = pack(round);
    if (days >= 8) {
      const edge = per * 3, old = new Set(pack(round - 1).slice((days - 3) * per, days * per));
      const head = [], rest = [];
      now.forEach((id) => (head.length < edge && !old.has(id) ? head : rest).push(id)); // The first 3 days have none of them:
      now = head.concat(rest); // they are moved to the 4th day or later.
    }
    return now.slice(day * per, (day + 1) * per);
  }
  function dailyIds(qs, key) {
    const n = dayNum(key);
    const ids = (list) => list.map((q) => q.id).sort();
    const out = deal(ids(qs.filter(isEasy)), DAILY_EASY, n);
    if (out.length < DAILY_N) out.push(...deal(ids(qs.filter((q) => !isEasy(q))), DAILY_N - out.length, n));
    return out.map((id) => [hash(key + '#' + id), id]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  }
  // The depth zones of the real sea, for the result of a dive.
  const ZONES = [[0, 'the sunlight zone'], [200, 'the twilight zone'], [1000, 'the midnight zone'], [4000, 'the abyss'], [6000, 'the deep trenches']];
  const zoneOf = (m) => ZONES.filter((z) => m >= z[0]).pop()[1];
  const SQUARES = ['⬛', '🟦', '🟩', '🟪', '🟨']; // One per tier, for the result to share.

  const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
  const newCode = () => Array.from({ length: 4 }, () => CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)]).join('');
  const SERVER = (() => {
    const u = new URLSearchParams(location.search).get('utlserver'); // For testing on a computer only.
    if (u && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return u;
    return 'wss://pocketarcade.net';
  })() + '/api/race/quiz/';
  // Where the other files are: next to game.js, with the same ?v= (so a new version is never mixed with an old one).
  const here = (file) => {
    const me = document.querySelector('script[src*="game.js"]');
    return me ? me.src.replace(/game\.js(\?.*)?$/, (x, v) => file + (v || '')) : file;
  };
  // Two kinds of questions:
  // - questions.js: about 285 hand-written ones (window.UtlBank), loaded when the game opens.
  // - bank/: about 10,000 niche ones built from Wikidata (bank/README.md), in small files of 100. bank/index.json says
  //   how many there are of each kind; a phone only downloads the files of the questions in its game.
  //   Their ids say where they are: "wband3-41" is question 41 of bank/band-3.json.
  let bankPromise = null;
  function loadBank() {
    // The list of the bank's files comes when it comes: nothing waits for it (a request that hangs would keep the menu away).
    if (!bankPromise) bankPromise = (
      window.UtlBank ? Promise.resolve(window.UtlBank) : new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = here('questions.js');
        s.onload = () => resolve(window.UtlBank);
        s.onerror = () => reject(new Error('load'));
        document.head.appendChild(s);
      })
    ).then((bank) => {
      fetch(here('bank/index.json')).then((r) => (r.ok ? r.json() : null)).then((index) => { bank.index = index; }).catch(() => {}); // Without it: hand-written only.
      return bank;
    }, (e) => { bankPromise = null; throw e; });
    return bankPromise;
  }
  const WID = /^w([a-z]+)(\d+)-(\d+)$/;
  const wild = new Map(), files = new Map(); // Loaded bank questions by id; bank files by name (a promise each).
  function getQ(id) {
    if (WID.test(id)) return wild.get(id);
    return window.UtlBank && window.UtlBank.QS.find((q) => q.id === id);
  }
  function loadQs(ids) {
    const need = [...new Set(ids.filter((id) => WID.test(id) && !wild.has(id)).map((id) => { const m = id.match(WID); return m[1] + '-' + m[2]; }))];
    return Promise.all(need.map((name) => {
      if (!files.has(name)) {
        files.set(name, fetch(here('bank/' + name + '.json')).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((list) => {
          const [cat, chunk] = name.split('-');
          list.forEach(([q, topic, text], k) => { const id = 'w' + cat + chunk + '-' + k; wild.set(id, { id, topic, q, text }); });
        }).catch((e) => { files.delete(name); throw e; }));
      }
      return files.get(name);
    }));
  }

  // The host's phone picks the questions (also for practice and the endless dive). EASY_SHARE of a game are everyday
  // questions anyone can answer (see "How easy the games are" above): 6 of 7. They come from different topics, so a
  // game isn't three food questions in a row, as long as there are topics enough. The rest are for fans, and of those
  // about a third (at least 1) are hand-written, the others come from the big niche bank. So a game of 5, 7 or 10
  // has one fan question from the hand-written ones and none from the bank: only a longer game, or a lower
  // EASY_SHARE, brings the bank in. Each one from the bank is a kind picked at random first (a member of a band, a
  // film by a director ...), so one big kind doesn't fill a game, and no kind comes twice in a game while there are
  // others to pick.
  // Each kind's questions are stored best-known subject first, and picks lean to the front (40% come from the first
  // quarter), so a game mixes known subjects with a few deep cuts. Questions this phone played lately go last.
  function pickQuestions(bank, n) {
    const recent = store.get('recent', []), seen = new Set(recent);
    const index = bank.index && bank.index.cats ? bank.index.cats : null;
    const nEasy = Math.min(n, Math.round(n * EASY_SHARE)), nOther = n - nEasy;
    const nHand = index ? Math.min(nOther, Math.max(1, Math.round(nOther * 0.35))) : nOther;
    const age = new Map(recent.map((id, i) => [id, i]).reverse()); // 0 is the last one played.
    const old = (q) => (age.has(q.id) ? age.get(q.id) : 1e9);
    const fresh = (list) => shuffle(list.slice()).sort((a, b) => old(b) - old(a)); // New ones first (shuffled), then the ones played longest ago.
    const easy = fresh(bank.QS.filter(isEasy)), pool = fresh(bank.QS.filter((q) => !isEasy(q)));
    const topics = new Set();
    const take = (list, k) => { // The first k of the list: a new topic each, while there are new topics to take.
      const got = [];
      for (const q of list) if (got.length < k && !topics.has(q.topic)) { got.push(q); topics.add(q.topic); }
      for (const q of list) if (got.length < k && !got.includes(q)) got.push(q);
      return got;
    };
    const out = take(easy, nEasy).concat(take(pool, nHand)).map((q) => q.id);
    if (index) {
      const kinds = Object.keys(index).filter((k) => index[k].reduce((x, y) => x + y, 0));
      const weight = (k) => Math.sqrt(index[k].reduce((x, y) => x + y, 0));
      const used = new Set();
      for (let tries = 0; out.length < n && tries < 400; tries++) {
        const left = kinds.filter((k) => !used.has(k));
        const from = left.length ? left : kinds;
        let r = Math.random() * from.reduce((x, k) => x + weight(k), 0), kind = from[0];
        for (const k of from) { r -= weight(k); if (r <= 0) { kind = k; break; } }
        const sizes = index[kind], total = sizes.reduce((x, y) => x + y, 0);
        let i = Math.min(total - 1, Math.floor(Math.pow(Math.random(), 1.5) * total)), chunk = 0;
        while (i >= sizes[chunk]) { i -= sizes[chunk]; chunk++; }
        const id = 'w' + kind + chunk + '-' + i;
        if (out.includes(id) || (seen.has(id) && tries < 300)) continue;
        out.push(id); used.add(kind);
      }
    }
    const rest = pool.concat(easy);
    while (out.length < n) out.push((rest.find((q) => !out.includes(q.id)) || rest[0]).id); // Never fewer than the room asked for.
    const ids = shuffle(out.slice(0, n));
    store.set('recent', ids.concat(recent.filter((id) => !ids.includes(id))).slice(0, 400));
    return ids;
  }

  /* ---------- 2. Rooms ----------
     Both kinds of room take messages with send({...}) and answer through onmsg, in the same words as
     race-server/quiz.js, so the screens don't care which one they talk to. */
  // A random key this tab keeps, also when the page is loaded again, so the room knows it again: a player whose line dropped gets their own place and
  // points back, also while the room still thinks the old line is open. The other players never see it.
  // One for each tab: two tabs with the same name are two players. But the tab writes its key down with the room, so when it was closed (gone) or
  // the phone stopped it (nothing written for 8 seconds), a new tab that goes back to that room is the same player again.
  let pageKey = '';
  function myKey(code) {
    try { pageKey = pageKey || sessionStorage.getItem('utl:key') || ''; } catch (e) { /* No storage: for this page only. */ }
    const last = pageKey || !code ? null : store.get('room', null);
    if (last && last.key && last.code === code && (last.gone || Math.abs(Date.now() - last.at) > 8000)) pageKey = last.key;
    if (!pageKey) pageKey = Array.from({ length: 24 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
    try { sessionStorage.setItem('utl:key', pageKey); } catch (e) { /* The same. */ }
    return pageKey;
  }
  function liveRoom(code, make, name, onmsg, onclose) {
    let ws, ping, closed = false;
    try { ws = new WebSocket(SERVER + code + '?name=' + encodeURIComponent(name) + '&key=' + myKey(code) + (make ? '&make=1' : '')); } catch (e) { setTimeout(() => onclose('Can\'t reach the room server.'), 0); return { send() {}, close() {} }; }
    let opened = false, out = 0; // out: pings nobody answered. Three: the line is dead, also when nothing said so.
    ws.onopen = () => { opened = true; ping = setInterval(() => { if (++out > 2) { const gone = ws.onclose; ws.onclose = null; try { ws.close(); } catch (e) {} gone(); return; } try { ws.send('ping'); } catch (e) {} }, 20000); };
    ws.onmessage = (e) => { out = 0; if (e.data === 'pong') return; let m; try { m = JSON.parse(e.data); } catch (x) { return; } onmsg(m); };
    ws.onclose = () => { clearInterval(ping); if (!closed) onclose(opened ? 'The connection was lost.' : 'Can\'t reach the room server. Check the internet and try again.'); closed = true; };
    return {
      send(m) { if (ws.readyState === 1) ws.send(JSON.stringify(m)); },
      close() { closed = true; clearInterval(ping); try { ws.close(); } catch (e) {} },
    };
  }

  // Playing alone: a pretend room on this phone that works like the server (no "only you" bonus with one player).
  // opt.mode says which game it is:
  //   'practice' (nothing else needed): a lobby, then 5, 7 or 10 questions.
  //   'daily': no lobby. opt.qs are the day's questions, opt.from the one to start at and opt.score the points so far
  //            (a dive that was left half-way goes on where it stopped). opt.onAsk and opt.onReveal save it.
  //   'endless': no lobby. opt.more() hands out more questions. It ends when the air (3 tanks) runs out: a question
  //            without points costs a tank, and a 100-point answer gives one back.
  function soloRoom(name, onmsg, opt) {
    opt = opt || {};
    const mode = opt.mode || 'practice';
    const r = { code: '', host: 1, phase: 'lobby', n: 7, secs: mode === 'practice' ? 30 : DAILY_SECS, qs: [], i: -1, scores: {}, best: null, air: AIR };
    let timer = null, ans = null, ends = 0;
    const room = () => ({ t: 'room', code: '', host: 1, phase: r.phase, n: r.n, secs: r.secs, i: r.i, qs: r.qs, players: [{ id: 1, name, slot: 0 }], scores: r.scores, got: ans ? [name] : [], left: r.phase === 'q' ? Math.max(0, ends - Date.now()) : 0, mode, air: r.air });
    const later = (fn, ms) => { clearTimeout(timer); timer = setTimeout(fn, ms); };
    const emit = (m) => setTimeout(() => onmsg(m), 0);
    const isLast = () => (mode === 'endless' ? r.air <= 0 : r.i >= r.qs.length - 1);
    const ask = (i) => {
      if (mode === 'endless' && i >= r.qs.length - 2) { // A very long dive uses up every question: then they come again.
        const more = opt.more(), fresh = more.filter((id) => !r.qs.includes(id));
        r.qs = r.qs.concat(fresh.length ? fresh : more);
      }
      r.phase = 'q'; r.i = i; ans = null; ends = Date.now() + r.secs * 1000; later(reveal, r.secs * 1000 + 300);
      if (opt.onAsk) opt.onAsk(i);
      emit(room()); emit({ t: 'q', i, id: r.qs[i], secs: r.secs, left: r.secs * 1000 });
    };
    const reveal = () => {
      const x = ans || { a: '', tier: 0 };
      const pts = x.a ? TIER_PTS[x.tier] : 0;
      r.scores[name] += pts;
      if (pts && (!r.best || pts > r.best.pts)) r.best = { name, a: x.a, id: r.qs[r.i], pts };
      let air = 0;
      if (mode === 'endless') { air = !pts ? -1 : x.tier === 4 && r.air < AIR ? 1 : 0; r.air += air; }
      r.phase = 'reveal';
      if (opt.onReveal) opt.onReveal(r.i, x, isLast(), r.scores[name]);
      later(after, REVEAL_MS);
      emit({ t: 'reveal', i: r.i, id: r.qs[r.i], res: ans ? { [name]: { a: x.a, tier: x.tier, pts, only: false } } : {}, scores: r.scores, last: isLast(), air: r.air, airBy: air });
      emit(room());
    };
    const after = () => {
      // In another app or tab: the next question waits until the player is back, or a whole dive would run out unseen.
      if (document.hidden) { document.addEventListener('visibilitychange', after, { once: true }); return; }
      if (!isLast()) return ask(r.i + 1);
      clearTimeout(timer); r.phase = 'end';
      emit({ t: 'end', scores: r.scores, best: r.best, asked: r.i + 1 }); emit(room());
    };
    emit({ t: 'hi', you: 1, name });
    if (mode === 'practice') emit(room());
    else { r.qs = opt.qs.slice(); r.n = r.qs.length; r.scores = { [name]: opt.score || 0 }; ask(opt.from || 0); }
    return {
      send(m) {
        if (m.t === 'set' && r.phase === 'lobby') { if ([5, 7, 10].includes(m.n)) r.n = m.n; if ([20, 30, 45].includes(m.secs)) r.secs = m.secs; emit(room()); }
        else if (m.t === 'start' && r.phase === 'lobby') { r.qs = m.qs; r.scores = { [name]: 0 }; r.best = null; ask(0); }
        else if (m.t === 'ans' && r.phase === 'q' && m.i === r.i && !ans) { ans = { a: m.a, tier: m.tier }; emit({ t: 'got', who: [name] }); later(reveal, 400); }
        else if (m.t === 'next' && r.phase === 'reveal') after();
        else if (m.t === 'again' && r.phase === 'end' && mode === 'practice') { r.phase = 'lobby'; r.i = -1; r.qs = []; emit(room()); }
      },
      close() { clearTimeout(timer); document.removeEventListener('visibilitychange', after); },
    };
  }

  /* ---------- 3. Screens ---------- */

  function play(kit) {
    const { stage, el, hud } = kit;
    const L = kit.life();
    let typed = cleanName(store.get('name', '') || kit.me()); // The name the player typed. In a room the server may add a number to it.
    const me = typed;
    const S = { room: null, you: 0, name: me, solo: false, mode: 'room', bank: null, q: null, P: null, mine: null, ends: 0, reveal: null, end: null, shown: '' };
    let conn = null, tick = 0;
    const keepRoom = (gone) => { if (conn && !S.solo && S.room) store.set('room', { code: S.room.code, at: Date.now(), key: myKey(), gone }); }; // To get back in fast, see myKey().
    const stillHere = setInterval(keepRoom, 3000);
    L.onEnd(() => { tick++; clearInterval(stillHere); keepRoom(true); if (conn) conn.close(); conn = null; });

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
    const qById = getQ;
    const isHost = () => S.room && S.room.host === S.you;
    const playing = () => S.room && S.room.scores && S.room.scores[S.name] !== undefined;

    hud('');
    screen('load').append(el('p', 'utl-note', 'Loading the questions...'));
    loadBank().then((b) => { S.bank = b; menu(); }, () => {
      screen('load').append(el('p', 'msg', 'Couldn\'t load the questions. Check the internet.'), btn('Try again', '', () => play(kit)));
    });

    /* Menu */
    function menu(msg) {
      if (conn) conn.close(); conn = null; S.room = null; S.waitQ = null; hud('');
      const r = screen('menu');
      window.UtlDive.surface(r, { cls: 'top menu' });
      const top = el('div', 'utl-title');
      top.append(el('h2', null, 'Útlendinga\u00adleikurinn'), el('p', null, 'Name it. The rarer, the deeper it sinks.'));
      const join = el('form', 'utl-join');
      const code = el('input'); code.maxLength = 4; code.placeholder = 'CODE'; code.autocomplete = 'off';
      const last = store.get('room', null); // The last room joined, for 2 hours, so a dropped player can get back in fast.
      if (last && Date.now() - last.at < 2 * 3600 * 1000) code.value = last.code; code.setAttribute('autocapitalize', 'characters'); code.setAttribute('aria-label', 'Room code');
      const jb = el('button', 'btn blue', 'Join'); jb.type = 'submit';
      code.addEventListener('focus', () => code.select());
      join.append(code, jb);
      const who = el('input', 'utl-name'); who.maxLength = 12; who.placeholder = 'YOUR NAME'; who.autocomplete = 'nickname'; who.value = typed;
      who.setAttribute('autocapitalize', 'characters'); who.setAttribute('aria-label', 'Your name'); who.spellcheck = false;
      // A room needs a name the others can see. It is remembered on this device for next time.
      const named = () => {
        const raw = who.value.trim(); S.name = typed = cleanName(raw); who.value = S.name;
        if (!S.name) { note.textContent = raw ? 'Write your name with the letters A to Z.' : 'Type your name first.'; who.focus(); return false; }
        store.set('name', S.name); return true;
      };
      join.addEventListener('submit', (e) => { e.preventDefault(); const c = code.value.toUpperCase().replace(/[^A-Z]/g, ''); if (!named()) return; if (c.length !== 4) { note.textContent = 'A room code is 4 letters.'; return; } if (/[AEIOUY]/.test(c)) { note.textContent = 'Room codes have no vowels (A E I O U Y). Check the letters.'; return; } open(c, false); });
      const note = el('p', 'msg', msg || '');
      const how = el('ol', 'utl-how');
      ['Everyone gets the same question, like "Name a dog breed".', 'Type one right answer before the time runs out.',
        'Then the answers sink: the ones everyone thinks of stop near the top for 10 points. The rarest sink all the way down to Útlendingastofnun for 100.', 'Nobody else in the room said it? +25 more.']
        .forEach((t) => how.appendChild(el('li', null, t)));
      const card = el('div', 'utl-card');
      card.append(el('h3', null, 'Play with friends (up to 8)'), who, btn('Make a room', '', () => { if (named()) open(newCode(), true, 0); }),
        el('p', 'utl-or', 'or join with a code'), join);
      const alone = (mode) => () => { typed = cleanName(who.value); S.name = typed || 'YOU'; openSolo(mode); };
      // Today's dive: not started, half-way, or done (then the card shows the result).
      const dailyCard = () => {
        const day = dayKey(), rec = dailyRec(day), streak = streakNow(day);
        const daily = el('div', 'utl-card utl-daily');
        const dh = el('h3', null, '🤿 Daily Dive · ' + dayName(day));
        if (streak) dh.appendChild(el('span', 'utl-streak', '🔥 ' + streak));
        daily.appendChild(dh);
        if (rec && rec.done) {
          const pts = rec.res.reduce((x, a) => x + TIER_PTS[a.tier], 0);
          daily.append(el('p', 'utl-dres', fmtM(pts * 10) + '  ' + rec.res.map((a) => SQUARES[a.tier]).join('')),
            btn('See your dive', '', () => { S.name = cleanName(who.value) || 'YOU'; dailyEnd(rec); }), nextDive(day));
        } else {
          const at = rec ? Math.max(rec.at + 1, rec.res.length) : 0;
          daily.append(el('p', null, at ? 'You are ' + Math.min(at, DAILY_N) + ' of ' + DAILY_N + ' questions down. A question you left counts as no answer.'
            : DAILY_N + ' questions, the same for everyone today. One try, ' + DAILY_SECS + ' seconds each. How deep can you get?'),
            btn(at ? 'Keep diving' : 'Dive', 'big', alone('daily')));
        }
        // Midnight with the menu still open: a new dive is ready, so this card is drawn again. Only this one, or a name or a
        // room code that is being typed would be gone.
        L.frame(() => {
          if (!daily.isConnected) return false;
          if (dayKey() === day) return true;
          daily.replaceWith(dailyCard()); return false;
        });
        return daily;
      };
      const deep = store.get('deep', 0);
      const solo = el('div', 'utl-card');
      solo.append(el('h3', null, 'More ways to play alone'),
        el('p', null, 'Endless dive: question after question, with ' + AIR + ' air tanks. A miss costs a tank, and a 100-point answer gives one back.' + (deep ? ' Your deepest: ' + fmtM(deep) + '.' : '')));
      const row = el('div', 'row');
      row.append(btn('Endless dive', 'green', alone('endless')), btn('Practice', 'blue', alone('practice')));
      solo.appendChild(row);
      r.append(top, note, dailyCard(), card, solo, el('h3', null, 'How it works'), how);
    }

    /* The Daily Dive's memory (on this phone only): today's answers, and the day streak. */
    function dailyRec(day) { const d = store.get('daily', null); return d && d.day === day && Array.isArray(d.res) ? d : null; }
    // The day after counts too: a player who flew west, where it is still the day before.
    function streakNow(day) { const s = store.get('streak', null); return s && [day, dayBefore(day), dayBefore(day, -1)].includes(s.last) ? s.n : 0; }
    // day: the day of the dive that is on the screen.
    function nextDive(day) {
      const p = el('p', 'utl-next', '');
      const born = performance.now();
      let seen = false;
      L.frame(() => { // Counts down while it is on the screen.
        if (p.isConnected) seen = true; else if (seen || performance.now() - born > 2000) return false;
        if (dayKey() !== day) { p.textContent = 'A new dive is ready!'; return false; } // On the result page. Back shows it.
        const now = new Date(), end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        const s = Math.max(0, Math.floor((end - now) / 1000));
        const text = 'Next dive in ' + Math.floor(s / 3600) + 'h ' + String(Math.floor(s / 60) % 60).padStart(2, '0') + 'm ' + String(s % 60).padStart(2, '0') + 's';
        if (p.textContent !== text) p.textContent = text;
        return true;
      });
      return p;
    }

    /* Joining a room */
    function open(code, make, tries) {
      screen('load').append(el('p', 'utl-note', make ? 'Making a room...' : 'Joining room ' + code + '...'));
      S.solo = false; S.mode = 'room'; S.reveal = null; S.end = null; S.q = null;
      conn = liveRoom(code, make, S.name, (m) => {
        if (m.t === 'error') {
          conn.close(); conn = null;
          if (m.msg === 'taken' && make && (tries || 0) < 5) return open(newCode(), true, (tries || 0) + 1);
          return menu(m.msg === 'taken' ? 'Couldn\'t make a room. Try again.' : m.msg);
        }
        onMsg(m);
      }, (why) => { conn = null; menu(why); });
    }
    function openSolo(mode) {
      if (conn) conn.close();
      S.solo = true; S.mode = mode; S.reveal = null; S.end = null; S.q = null; S.room = null; S.waitQ = null;
      if (mode === 'daily') {
        const day = dayKey();
        let rec = dailyRec(day);
        if (rec && rec.done) return dailyEnd(rec);
        // A dive that was begun keeps its own questions, also when questions.js changed since (the site was updated).
        const kept = rec && Array.isArray(rec.ids) && rec.ids.length === DAILY_N && rec.ids.every((id) => getQ(id));
        const ids = kept ? rec.ids : dailyIds(S.bank.QS, day);
        if (!rec) rec = { day, res: [], at: -1 };
        rec.ids = ids;
        // A question that was asked but never answered (the page was closed) counts as no answer: one try each.
        while (rec.res.length <= rec.at && rec.res.length < ids.length) rec.res.push({ id: ids[rec.res.length], a: '', tier: 0 });
        const save = () => store.set('daily', rec);
        if (rec.res.length >= ids.length) { finishDaily(rec); return dailyEnd(rec); }
        save();
        conn = soloRoom(S.name, onMsg, {
          mode, qs: ids, from: rec.res.length, score: rec.res.reduce((x, a) => x + TIER_PTS[a.tier], 0),
          onAsk: (i) => { rec.at = i; save(); },
          onReveal: (i, x, last) => { rec.res[i] = { id: ids[i], a: x.a || '', tier: x.a ? x.tier : 0 }; save(); if (last) finishDaily(rec); },
        });
        return;
      }
      if (mode === 'endless') {
        const more = () => pickQuestions(S.bank, 10);
        S.oldDeep = store.get('deep', 0); // The record before this dive. It is saved after every question: a dive that is left counts too.
        conn = soloRoom(S.name, onMsg, { mode, qs: more(), more, onReveal: (i, x, last, pts) => { if (pts * 10 > store.get('deep', 0)) store.set('deep', pts * 10); } });
        return;
      }
      conn = soloRoom(S.name, onMsg);
    }
    // The dive is over: it is marked done, and the day streak grows by one (or starts again after a missed day).
    function finishDaily(rec) {
      if (rec.done) return;
      rec.done = true; store.set('daily', rec);
      const s = store.get('streak', null) || { n: 0, last: '', best: 0 };
      if (s.last !== rec.day && s.last !== dayBefore(rec.day, -1)) { s.n = s.last === dayBefore(rec.day) ? s.n + 1 : 1; s.last = rec.day; s.best = Math.max(s.best || 0, s.n); store.set('streak', s); }
    }
    const send = (m) => { if (conn) conn.send(m); };

    function onMsg(m) {
      if (m.t === 'hi') { S.you = m.you; S.name = m.name; return; }
      if (m.t === 'room') {
        const was = S.room && S.room.phase;
        const other = !S.room || S.room.code !== m.code;
        S.room = m; if (other) keepRoom();
        if (m.qs && m.qs.length) loadQs(m.qs).catch(() => {}); // Get this game's questions ready.
        if (m.phase === 'lobby') return lobby();
        if (m.phase === 'q') { if (!S.q || S.q.i !== m.i) question({ i: m.i, id: m.qs[m.i], secs: m.secs, left: m.left }); else whoAnswered(m.got); }
        if (m.phase === 'reveal' && S.shown !== 'reveal') waitScreen('Showing the answers...');
        if (m.phase === 'end') {
          if (S.shown !== 'end') waitScreen('The game is over.', againOrWait());
          // The host left and it is this player's turn to be the host: the podium stays, the button comes.
          const w = root.querySelector('p.utl-again');
          if (w && isHost()) w.replaceWith(againOrWait());
        }
        if (was !== m.phase || S.shown === 'lobby') hudLine();
        return;
      }
      if (m.t === 'q') return (S.shown === 'q' && S.q && S.q.i === m.i && S.q.q.id === m.id) || S.waitQ === m.i ? null : question(m);
      if (m.t === 'got') return whoAnswered(m.who);
      if (m.t === 'reveal') { S.reveal = m; return reveal(); }
      if (m.t === 'end') { S.end = m; return podium(); }
    }
    function hudLine() {
      const r = S.room;
      if (!r || r.phase === 'lobby') return hud(S.solo ? 'Practice' : r ? 'Room ' + r.code : '');
      const mine = r.scores[S.name];
      if (S.mode === 'daily') return hud((r.i + 1) + '/' + r.qs.length + ' · ' + fmtM(mine * 10));
      if (S.mode === 'endless') return hud('🫧'.repeat(Math.max(0, r.air)) + ' ' + fmtM(mine * 10));
      hud('Q ' + (r.i + 1) + '/' + r.qs.length + (mine !== undefined ? ' · ' + mine + ' pts' : ' · watching'));
    }
    function waitScreen(text, more) { screen('wait').append(el('p', 'utl-note', text), more || '', btn('Leave the room', 'blue', () => menu())); }
    // After a game: the host starts the next one, the others wait for that.
    function againOrWait() { return isHost() ? btn('Play again', 'utl-again', () => send({ t: 'again' })) : el('p', 'utl-note utl-again', 'The host can start a new game.'); }

    /* Lobby: who is here, settings, start */
    function lobby() {
      const r = S.room;
      S.q = null; S.waitQ = null;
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
      // No topic to pick: every game is a random mix of everyday questions (see "How easy the games are").
      box.appendChild(el('p', 'utl-mix', '🎲 Mostly everyday questions, like "Name a farm animal", and one for fans. Any right answer scores: the rarer, the more points.'));
      const host = isHost();
      const seg = (label, opts, cur, fn) => {
        const row = el('div', 'utl-seg'); row.appendChild(el('span', null, label));
        opts.forEach((o) => { const b = el('button', o === cur ? 'on' : '', String(o)); b.type = 'button'; b.disabled = !host; b.addEventListener('click', () => fn(o)); row.appendChild(b); });
        return row;
      };
      box.append(seg('Questions', [5, 7, 10], r.n, (n) => { S.room.n = n; send({ t: 'set', n, secs: r.secs }); }),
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
      if (!q) { // Its file isn't here yet: get it, then start with the time that is left.
        if (S.waitQ === m.i) return;
        S.waitQ = m.i;
        const at = performance.now(), full = m.left == null ? m.secs * 1000 : m.left;
        screen('load').append(el('p', 'utl-note', 'Getting the question...'));
        const go = () => { if (S.waitQ === m.i && S.room && S.room.phase === 'q' && S.room.i === m.i) { S.waitQ = null; question(Object.assign({}, m, { left: Math.max(0, full - (performance.now() - at)) })); } };
        const lost = () => { S.waitQ = null; waitScreen('Couldn\'t get this question. Check the internet: you\'ll be back in on the next one.'); };
        // Nothing to load can also mean that this phone has never heard of the question (the host's page is newer).
        loadQs([m.id]).then(() => (qById(m.id) ? go() : lost()), lost);
        return;
      }
      S.waitQ = null;
      S.q = { i: m.i, q }; S.P = parse(q); S.mine = null; S.reveal = null;
      S.ends = performance.now() + (m.left == null ? m.secs * 1000 : m.left);
      const total = m.secs * 1000;
      hudLine();
      const box = screen('q');
      const t = topicOf(q.topic);
      const head = el('div', 'utl-qhead');
      head.append(el('span', 'utl-chip', t.ico + ' ' + t.name), el('span', null, S.mode === 'endless' ? 'Question ' + (m.i + 1) : 'Question ' + (m.i + 1) + ' of ' + (S.room ? S.room.qs.length : '?')));
      const time = el('div', 'utl-time'); const bar = el('i'); time.appendChild(bar);
      const secs = el('b', 'utl-secs', '');
      head.appendChild(secs);
      const ask = el('h2', 'utl-ask');
      // The question comes in word by word.
      q.q.split(' ').forEach((word, k) => { const w = el('span', 'utl-word', word); w.style.animationDelay = (k * 45) + 'ms'; ask.append(w, ' '); });
      const form = el('form', 'utl-answer');
      const input = el('input');
      Object.assign(input, { type: 'text', maxLength: 60, autocomplete: 'off', placeholder: 'Your answer', spellcheck: false });
      input.setAttribute('autocapitalize', 'off'); input.setAttribute('autocorrect', 'off'); input.setAttribute('enterkeyhint', 'send'); input.setAttribute('aria-label', 'Your answer');
      const go = el('button', 'btn', 'Go'); go.type = 'submit';
      form.append(input, go);
      const fb = el('p', 'utl-fb', ''); fb.setAttribute('role', 'status'); // Read out by screen readers.
      const give = el('button', 'link', 'I give up on this one'); give.type = 'button';
      // The sea on top: everyone hangs over the water as a name tag and drops in when they have answered.
      S.surf = window.UtlDive.surface(box, { cls: 'top' });
      box.append(head, time, ask, form, fb, give);
      const watching = !playing();
      if (watching) { input.disabled = go.disabled = true; give.hidden = true; fb.textContent = 'You joined in the middle of a game. You\'ll play in the next one!'; }
      const lock = (a) => {
        S.mine = a; input.disabled = go.disabled = true; give.hidden = true;
        fb.className = 'utl-fb ok';
        fb.textContent = a ? '✓ ' + a.name + '. Locked in!' + (S.solo ? '' : ' Waiting for the others...') : 'You gave up on this one.';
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
      if (!watching && S.room && (S.room.got || []).includes(S.name)) { S.mine = false; input.disabled = go.disabled = true; give.hidden = true; fb.textContent = 'You already answered this one.'; } // Back after a dropped line.
      // Not in the first moment: the second click of a double click on "Dive" lands here.
      const asked = performance.now();
      give.addEventListener('click', () => { if (S.mine === null && !watching && performance.now() - asked > 700) lock(null); });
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
          // Alone: an answer still in the box when the time runs out is sent for you.
          const late = S.solo && input.value.trim() ? check(S.P, input.value) : null;
          if (late && late.a) { lock(late.a); return true; }
          S.mine = false; input.disabled = go.disabled = true; give.hidden = true;
          fb.className = 'utl-fb bad'; fb.textContent = 'Time\'s up!';
        }
        return true;
      };
      L.frame(run);
      // That second click also takes the typing away from the box: give it back.
      if (!watching && matchMedia('(pointer: fine)').matches) setTimeout(() => { if (n === tick && !input.disabled) input.focus(); }, 700);
      // A hidden page draws no frames: this sends the answer in the box there too, just before the room's own clock ends.
      if (S.solo && !watching) setTimeout(run, Math.max(0, S.ends - performance.now()) + 20);
    }
    function whoAnswered(names) {
      if (S.shown !== 'q' || !S.surf || !S.room) return;
      S.surf.set(Object.keys(S.room.scores), names || [], S.name);
    }

    /* The answers: they drop into the sea and sink (dive.js). The rarer, the deeper. */
    function reveal() {
      const m = S.reveal, q = qById(m.id);
      if (!q) { waitScreen('Showing the answers...'); loadQs([m.id]).then(() => { if (qById(m.id) && S.reveal === m && S.shown !== 'reveal') reveal(); }, () => {}); return; }
      const P = parse(q);
      hudLine();
      const box = screen('reveal');
      const head = el('div', 'utl-rhead');
      head.appendChild(el('p', 'utl-small', 'Question ' + (m.i + 1) + ': ' + q.q));
      const foot = el('div', 'utl-row2');
      const count = el('span', 'utl-note', '');
      foot.appendChild(count);
      if (isHost()) foot.appendChild(btn(!m.last ? 'Next ▶' : S.solo ? 'See your dive ▶' : 'See who won ▶', '', () => send({ t: 'next' })));
      head.appendChild(foot);
      box.appendChild(head);
      const names = Object.keys(m.scores);
      const tierOf = (n) => { const x = m.res[n]; return x && x.a ? x.tier : 0; };
      const said = (n) => { const x = m.res[n], a = x && x.a ? P.byKey[x.a] : null; return a ? a.name : x && x.a ? 'an answer this page doesn\'t know' : (x ? 'gave up' : 'no answer'); }; // Never the bare text: a script could put rude words in it.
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
      if (m.airBy) after.appendChild(el('p', 'utl-air ' + (m.airBy > 0 ? 'up' : 'down'), m.airBy > 0 ? '🫧 +1 air tank for a 100-point answer! ' + m.air + ' of ' + AIR + '.'
        : m.air > 0 ? '🫧 No points: that cost an air tank. ' + m.air + ' left.' : '🫧 No points, and that was your last air tank.'));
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
        count.textContent = (!m.last ? 'Next question in ' : S.solo ? 'Your result in ' : 'The winner in ') + Math.ceil(Math.max(0, until - performance.now()) / 1000) + '...';
        return true;
      });
    }

    /* The end of a Daily Dive (also opened from the menu, later that day): how deep, each answer, the streak, and a
       result to share that shows the depth and a square per question, but no answers. */
    function dailyEnd(rec) {
      if (conn) conn.close(); conn = null; S.room = null; S.solo = true; S.mode = 'daily';
      const pts = rec.res.reduce((x, a) => x + TIER_PTS[a.tier], 0), m = pts * 10, max = DAILY_N * 1000;
      const squares = rec.res.map((a) => SQUARES[a.tier]).join('');
      hud(fmtM(m));
      const box = screen('end');
      const streak = streakNow(rec.day);
      box.append(el('h2', null, 'Daily Dive · ' + dayName(rec.day)), el('div', 'utl-big', fmtM(m)),
        el('p', 'utl-note', (m >= max ? 'A perfect dive: the very bottom!' : m ? 'You reached ' + zoneOf(m) + '.' : 'You stayed at the surface today.') + ' The deepest a dive can go is ' + fmtM(max) + '.'));
      // A side view of the sea: the zones, and how far down you got.
      const g = el('div', 'utl-gauge');
      const at = (v) => 100 * Math.sqrt(v / max); // Shallow zones get more room than their metres.
      ZONES.forEach(([from, name], k) => {
        const z = el('span', 'z z' + k, name.replace(/^the /, ''));
        z.style.top = at(from) + '%'; z.style.height = (at(k + 1 < ZONES.length ? ZONES[k + 1][0] : max) - at(from)) + '%';
        g.appendChild(z);
      });
      const you = el('b', 'you', '◀ ' + fmtM(m)); you.style.top = Math.min(93, Math.max(7, at(m))) + '%'; // Never half outside.
      g.appendChild(you);
      box.appendChild(g);
      const list = el('ol', 'utl-res utl-dlist');
      rec.res.forEach((x) => {
        const q = getQ(x.id), a = q && x.a ? parse(q).byKey[x.a] : null;
        const li = el('li', 't' + x.tier);
        li.append(el('span', 'who', q ? q.q : 'Question'), el('span', 'ans', SQUARES[x.tier] + ' ' + (a ? a.name : 'no answer')), el('span', 'tier', TIERS[x.tier]), el('b', null, x.tier ? '+' + fmtM(TIER_PTS[x.tier] * 10) : '0 m'));
        list.appendChild(li);
      });
      if (streak) box.appendChild(el('p', 'utl-missed', '🔥 ' + streak + (streak === 1 ? ' day in a row. Come back tomorrow to keep it going!' : ' days in a row!')));
      const text = 'Útlendingaleikurinn · Daily Dive ' + dayName(rec.day) + '\n🤿 ' + fmtM(m) + (streak > 1 ? '  🔥 ' + streak : '') + '\n' + squares + '\nhttps://jurtu.com/utlendingaleikurinn/';
      const said = el('p', 'utl-note', '');
      const share = btn('Share your dive', 'big', () => {
        const copy = () => (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(text) : Promise.reject())
          .then(() => { said.textContent = 'Copied! Paste it to your friends.'; }, () => { said.textContent = text; said.classList.add('utl-pre'); });
        // Phones open their own share sheet; a computer copies the text.
        if (navigator.share && matchMedia('(pointer: coarse)').matches) navigator.share({ text }).catch((e) => { if (!e || e.name !== 'AbortError') copy(); });
        else copy();
      });
      const row = el('div', 'row');
      row.append(btn('Endless dive', 'green', () => openSolo('endless')), btn('Back', 'blue', () => menu()));
      box.append(share, said, el('p', 'utl-squares', squares), list, nextDive(rec.day), row);
    }

    /* The end of an endless dive: out of air. */
    function endlessEnd(m) {
      const pts = m.scores[S.name] || 0, depth = pts * 10, old = S.oldDeep || 0;
      hud(fmtM(depth));
      const box = screen('end');
      box.append(el('h2', null, depth > old && old ? 'A new deepest dive!' : 'Out of air!'), el('div', 'utl-big', fmtM(depth)),
        el('p', 'utl-note', (depth ? 'You got down to ' + zoneOf(depth) + ' in ' : 'You stayed at the surface for ') + m.asked + (m.asked === 1 ? ' question' : ' questions') + '. Your deepest: ' + fmtM(Math.max(depth, old)) + ' (saved on this phone only).'));
      if (m.best) {
        const q = qById(m.best.id), a = q && parse(q).byKey[m.best.a];
        if (a) box.appendChild(el('p', 'utl-missed', '💎 Rarest answer: ' + a.name + ' (' + q.q.replace(/^Name /, '') + ')'));
      }
      const row = el('div', 'row');
      row.append(btn('Dive again', '', () => openSolo('endless')), btn('Back', 'blue', () => menu()));
      box.appendChild(row);
    }

    /* The podium */
    function podium() {
      const m = S.end;
      if (S.mode === 'daily' && S.solo) { const rec = store.get('daily', null); if (rec && rec.done) return dailyEnd(rec); }
      if (S.mode === 'endless' && S.solo) return endlessEnd(m);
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
          const r = Math.min(2, place(n)); // The same score gets the same medal and the same step.
          const col = el('div', 'p' + (r + 1) + (n === S.name ? ' me' : ''));
          col.append(el('span', 'medal', ['🥇', '🥈', '🥉'][r]), el('strong', null, n), el('span', null, m.scores[n] + ' pts'), el('i'));
          pod.appendChild(col);
        });
        const top = order.filter((n) => place(n) === 0);
        after.append(el('h2', null, top.length > 1 ? 'A tie: ' + top.slice(0, -1).join(', ') + ' and ' + top[top.length - 1] + '!' : top[0] === S.name ? 'You won! 🏆' : top[0] + ' wins!'), pod);
        if (order.length > 3) {
          const rest = el('ol', 'utl-total');
          order.slice(3).forEach((n) => { const li = el('li', n === S.name ? 'me' : ''); li.value = place(n) + 1; li.append(el('span', null, n), el('b', null, m.scores[n] + ' pts')); rest.appendChild(li); });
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
      row.appendChild(againOrWait());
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
    // The Back button can bring this page back just as it was left, with its clock and its room stopped: start afresh.
    window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
  }
  if (typeof document !== 'object' || !document) return; // The question checker (tests) runs this file without a page.
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
