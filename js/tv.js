/* Jurtu TV: the screen on the front page that plays the best runs of the day, over and over, and changes every day.
   A run is not a video. js/arcade.js records what the player did (see "Jurtu TV: recording a run" there): the number
   the game's dice started from, how long every frame took, and every key, tap and drag. This file plays that back
   through the game's own code, so the TV shows the real run, move for move, from a few kilobytes.

   The parts, in this order:
   1. Packing: a recorded run becomes a small piece of text that can be sent and saved, and back.
   2. A second copy of a game: the TV loads the game's file again, with its own drawing surface, score and dice, so a
      run on TV never touches the game the visitor plays, their scores or their sound.
   3. Playing a run back, and checking one: a run only counts if playing it back ends with the score it claims.
      So a made-up score can never be shown, and neither can a run that plays differently on this device.
   4. Sending a run in when a game ends (only with a leaderboard name, and only if it is one of the day's best).
   5. The screen itself: channels, the fast-forward, the snow between channels.

   Which runs: for each game the best run of today. If nobody has played it today, the channel still changes at
   midnight (UTC): it shows another one of the runs the server keeps, a different one each day and the same one for
   every visitor, until somebody plays ("A different run every day" below). The TV also starts on another channel each
   day. A demo run by JURTU BOT (tv/demo.json) is only for a game no player has a run of yet, so the TV always has
   something on: once a player's run is there, the bot is gone from that channel for good. A player's own run is kept
   on their device too, so their TV shows it even when the server can't be reached.
   The list of runs comes with the play counts that js/popular.js already asks for (GET /api/plays),
   so the front page makes no extra request; a run itself is fetched when its channel comes on (GET /api/tv).
   A game with a crown (Snake, see js/crown.js) has one more run: the one that won the crown ("The crown's run"). On
   the day it was won it takes turns with the best run of the day on that game's channel. After that it is one of the
   runs that come by on days nobody plays, for as long as the one who won it is number 1.
   A new game on TV: see "Jurtu TV" in README.md. */
(() => {
  const A = window.Arcade, TW = window.TWEEN || null;
  if (!A || window.JurtuTV) return;
  const API = /(^|\.)jurtu\.com$/.test(location.hostname) ? 'https://pocketarcade.net' : '';
  const VERSION = document.currentScript ? new URL(document.currentScript.src).search : '';
  const TICK = 5000, STEP = 1 / 120; // The same two numbers as in js/arcade.js: frame times in 5000ths of a second, physics steps.
  const CHANNELS = ['snake', 'flappy', 'runner']; // The games on TV, in channel order: Snake, Sleigh Ride, Ski Runner.
  const KEEP = 3; // The server keeps this many runs per game per day (TV_KEEP in leaderboard/worker.js).
  const MAX_FRAMES = 300000; // About 80 minutes at 60 frames a second. A longer run is not sent.
  const MAX_CHARS = 120000; // The same limit as TAPE_MAX in leaderboard/worker.js.
  const load = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const utcDay = (ms) => new Date(ms === undefined ? Date.now() : ms).toISOString().slice(0, 10); // The server's day.
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /* ---------- 1. Packing ----------
     A packed run ("tape"): { v: 1, g: game, gv: the game's tape number, seed, env (1: touch screen, 2: less motion),
     score, n: frames, f: frame times, e: input, k: the keys used, z: 1 when f and e are squeezed (deflate) }.
     f is one byte a frame. e is, for each key, tap or drag: frames since the one before, a byte saying what it was,
     and its numbers. Both are written as base64 text. */
  const KINDS = ['key', 'press', 'point', 'swipe', 'tap'];
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  let canZip = false;
  try { canZip = !!(new CompressionStream('deflate-raw') && new DecompressionStream('deflate-raw')); } catch (e) {}
  const through = async (u8, stream) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer());
  const zig = (n) => (n >= 0 ? n * 2 : -n * 2 - 1), zag = (n) => (n % 2 ? -(n + 1) / 2 : n / 2);

  function eventBytes(list) {
    const out = [], keys = [];
    const put = (n) => { n = Math.max(0, Math.round(n)); while (n >= 128) { out.push((n % 128) + 128); n = Math.floor(n / 128); } out.push(n); };
    let at = 0, px = 0, py = 0;
    for (const h of list) {
      put(h.at - at); at = h.at;
      const lag = h.lag >= 0;
      out.push(KINDS.indexOf(h.kind) + (h.down ? 8 : 0) + (h.repeat ? 16 : 0) + (lag ? 32 : 0));
      if (h.kind === 'key') { let i = keys.indexOf(h.code); if (i < 0) i = keys.push(h.code) - 1; put(i); }
      else if (h.kind === 'point') { put(zig(h.x - px)); put(zig(h.y - py)); px = h.x; py = h.y; }
      else if (h.kind === 'swipe') { put(zig(h.x)); put(zig(h.y)); }
      if (lag) put(h.lag);
    }
    return { bytes: new Uint8Array(out), keys };
  }
  function eventList(u8, keys) {
    const list = [];
    let i = 0, at = 0, px = 0, py = 0;
    const get = () => { let n = 0, m = 1, b; do { if (i >= u8.length) throw new Error('cut short'); b = u8[i++]; n += (b % 128) * m; m *= 128; } while (b >= 128); return n; };
    while (i < u8.length) {
      at += get();
      const b = get(), h = { at, kind: KINDS[b % 8], down: !!(b & 8), repeat: !!(b & 16), lag: -1 };
      if (!h.kind) throw new Error('unknown input');
      if (h.kind === 'key') { h.code = keys[get()]; if (typeof h.code !== 'string') throw new Error('unknown key'); }
      else if (h.kind === 'point') { px += zag(get()); py += zag(get()); h.x = px; h.y = py; }
      else if (h.kind === 'swipe') { h.x = zag(get()); h.y = zag(get()); }
      if (b & 32) h.lag = get();
      list.push(h);
    }
    return list;
  }
  // raw: what js/arcade.js recorded. Gives the packed run. plain: not squeezed, so every browser can open it (the demo runs).
  async function pack(raw, plain) {
    let f = Uint8Array.from(raw.f, (q) => Math.min(255, q));
    const ev = eventBytes(raw.e);
    let e = ev.bytes, z = 0;
    if (canZip && !plain) { try { [f, e] = await Promise.all([through(f, new CompressionStream('deflate-raw')), through(e, new CompressionStream('deflate-raw'))]); z = 1; } catch (err) { f = Uint8Array.from(raw.f); e = ev.bytes; } }
    return { v: 1, g: raw.g, gv: raw.gv, seed: raw.seed, env: (raw.coarse ? 1 : 0) + (raw.calm ? 2 : 0), score: raw.score, n: raw.f.length, f: b64(f), e: b64(e), k: ev.keys, z };
  }
  // The other way: a packed run made ready to play. Throws when it is damaged, or squeezed and this browser can't open it.
  async function unpack(t) {
    if (!t || t.v !== 1 || typeof t.g !== 'string' || typeof t.f !== 'string' || typeof t.e !== 'string' || !Number.isInteger(t.score)) throw new Error('not a tape');
    let F = unb64(t.f), E = unb64(t.e);
    if (t.z) {
      if (!canZip) throw new Error('cannot unzip');
      [F, E] = await Promise.all([through(F, new DecompressionStream('deflate-raw')), through(E, new DecompressionStream('deflate-raw'))]);
    }
    if (F.length !== t.n || F.length > MAX_FRAMES) throw new Error('wrong length');
    let total = 0; for (let i = 0; i < F.length; i++) total += F[i];
    return { g: t.g, gv: t.gv, seed: t.seed >>> 0, coarse: !!(t.env & 1), calm: !!(t.env & 2), score: t.score, F, E: eventList(E, Array.isArray(t.k) ? t.k : []), total: total / TICK };
  }

  /* ---------- 2. A second copy of a game ----------
     A game file starts with "const { ctx, setScore, over, ... } = Arcade" and ends with Arcade.register(...). So the
     file is loaded once more as a script, and while that one script runs, "Arcade" is a stand-in made here: its own
     canvas, a score that goes to the TV, sound that does nothing, saved scores that are never read or written.
     Everything else on the page keeps getting the real Arcade. */
  const real = A, standIn = new WeakMap(); // script element -> the stand-in Arcade for the game file it loads
  Object.defineProperty(window, 'Arcade', { configurable: true, get: () => standIn.get(document.currentScript) || real, set() {} });
  const EASE = TW ? {
    out: TW.Easing.Quadratic.Out, in: TW.Easing.Quadratic.In, inout: TW.Easing.Sinusoidal.InOut,
    back: TW.Easing.Back.Out, elastic: TW.Easing.Elastic.Out, bounce: TW.Easing.Bounce.Out, linear: TW.Easing.Linear.None,
  } : {};
  const C = A.C, font = A.font;
  // The four functions below are copies of the ones in js/arcade.js ("Smooth animation"), working on a copy's own
  // clock and canvas. A game's tweens can change the game itself (a block landing), so they must run the same way here.
  function animate(S, obj, to, ms, opt = {}) {
    const t = new TW.Tween(obj, S.group).to(to, ms).easing(EASE[opt.ease] || EASE.out).delay(opt.delay || 0)
      .onUpdate((o) => { if (opt.update) opt.update(o); })
      .onComplete((o) => { S.group.remove(t); if (opt.done) opt.done(o); });
    if (opt.yoyo) t.yoyo(true).repeat(1);
    return t.start(S.clock);
  }
  function pop(S, x, y, text, color = C.ink, size = 12) {
    const p = { x, y, text, color, size, a: 1, s: S.calm ? 1 : 0.5 };
    S.pops.push(p);
    animate(S, p, { y: y - 34 }, 800, { ease: 'out' });
    if (p.s < 1) animate(S, p, { s: 1 }, 260, { ease: 'back' });
    animate(S, p, { a: 0 }, 350, { delay: 450, ease: 'in', done: () => { S.pops = S.pops.filter((q) => q !== p); } });
  }
  function banner(S, text, opt = {}) {
    const g = S.game, b = { text, color: opt.color || C.amber, sub: opt.sub || '', size: opt.size || 18, y: opt.y ?? g.H * 0.32, x: g.W / 2, s: 1, a: 1 };
    const hold = opt.hold ?? 900;
    S.banner = b;
    const gone = () => { if (S.banner === b) S.banner = null; };
    if (S.calm) { b.a = 0; animate(S, b, { a: 1 }, 200, { done: () => animate(S, b, { a: 0 }, 300, { delay: hold, done: gone }) }); return; }
    if (opt.style === 'slam') {
      b.s = 2.6; b.a = 0;
      animate(S, b, { a: 1 }, 120);
      animate(S, b, { s: 1 }, 520, { ease: 'bounce', done: () => animate(S, b, { a: 0 }, 300, { delay: hold, done: gone }) });
    } else {
      b.x = g.W * 1.6;
      animate(S, b, { x: g.W / 2 }, 450, { ease: 'back', done: () => animate(S, b, { x: -g.W * 0.6 }, 320, { delay: hold, ease: 'in', done: gone }) });
    }
  }
  function paint(S) {
    const ctx = S.ctx, g = S.game;
    g.draw();
    if (S.pops.length) {
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      for (const p of S.pops) {
        ctx.globalAlpha = Math.max(0, p.a);
        ctx.font = font(Math.round(p.size * p.s));
        ctx.lineWidth = 4; ctx.strokeStyle = C.bg; ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
      }
      ctx.restore();
    }
    const b = S.banner;
    if (b && b.a > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, b.a);
      ctx.translate(b.x, b.y); ctx.scale(b.s, b.s);
      const band = b.size * (b.sub ? 3.6 : 2.6);
      ctx.fillStyle = 'rgba(13, 10, 21, 0.72)'; ctx.fillRect(-g.W, -band / 2, g.W * 2, band);
      ctx.fillStyle = b.color; ctx.fillRect(-g.W, -band / 2, g.W * 2, 2); ctx.fillRect(-g.W, band / 2 - 2, g.W * 2, 2);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      const ty = b.sub ? -b.size * 0.45 : 0;
      ctx.font = font(b.size); ctx.lineWidth = 5; ctx.strokeStyle = C.bg; ctx.strokeText(b.text, 0, ty);
      ctx.fillStyle = b.color; ctx.fillText(b.text, 0, ty);
      if (b.sub) { ctx.font = font(Math.round(b.size * 0.45)); ctx.fillStyle = C.ink; ctx.fillText(b.sub, 0, b.size * 0.75); }
      ctx.restore();
    }
  }

  const copies = {};
  // gid: the game. coarse: whether the run was played on a touch screen (Snake has arrow buttons there).
  // ctx: where this copy draws. A copy for checking runs never draws, so it gets a canvas nobody sees.
  // use: 'screen' (the TV), 'ghost' (the ghost a player races) or 'check'. Each has a copy of its own.
  function copyOf(gid, coarse, ctx, use) {
    const key = gid + (coarse ? ':touch:' : ':mouse:') + use;
    if (copies[key]) return copies[key];
    const S = { gid, ctx, game: null, group: TW && new TW.Group(), clock: 0, pops: [], banner: null, layers: new Map(), dpr: 1,
      dice: Math.random, calm: false, running: false, score: 0, over: null, h: null, busy: Promise.resolve() };
    const quiet = () => {};
    const api = {
      ctx, C, $: A.$, rand: A.rand, clamp: A.clamp, font, shuffle: A.shuffle, seeded: A.seeded, withRandom: A.withRandom,
      // Parts of a picture that never change are painted once, like in the real game, but for this copy's own size.
      cached(k, w, h, draw) {
        let layer = S.layers.get(k);
        if (!layer || layer.dpr !== S.dpr) {
          if (layer) { layer.width = 0; layer.height = 0; }
          layer = document.createElement('canvas');
          layer.width = Math.max(1, w * S.dpr); layer.height = Math.max(1, h * S.dpr); layer.dpr = S.dpr;
          const g = layer.getContext('2d'); g.scale(S.dpr, S.dpr); draw(g);
          S.layers.set(k, layer);
        }
        return layer;
      },
      store: { get: () => null, set: quiet },
      sfx: { on: false, ac: null, unlock: quiet, tone: quiet, point: quiet, hop: quiet, hit: quiet, shoot: quiet, lose: quiet, win: quiet },
      setScore: (v) => { S.score = v; },
      over: (score) => { S.running = false; if (!S.over) S.over = { score }; },
      tween: (obj, to, ms, opt) => animate(S, obj, to, ms, opt),
      pop: (x, y, text, color, size) => pop(S, x, y, text, color, size),
      banner: (text, opt) => banner(S, text, opt),
      shake: quiet, calm: () => S.calm, lag: () => (S.h && S.h.lag >= 0 ? S.h.lag / 10000 : 0), touch: !!coarse,
      replay: true, // This copy plays a recorded run back (Snake then keeps the arrow buttons that old phone runs used).
      ghost: use === 'ghost', // ... as the ghost a player races (js/ghost.js): the game draws it in ghost colours.
      playing: () => S.running, register: (id, g) => { if (id === gid) S.game = g; }, free3d: quiet, stat: quiet, on: quiet,
      today: A.today, dailyGame: A.dailyGame, daily: () => null, current: () => null,
      player: { get: () => null, lastName: () => '', set: quiet, forget: quiet },
      cards: A.cards, card: A.card, root: A.root, best: quiet, fmt: A.fmt,
    };
    // Anything a game asks for that is not in the list above comes from the real Arcade, so a helper added there
    // later does not break the TV. (A helper that changes the game the visitor plays must get its own entry above.)
    const lent = new Proxy(api, { get: (t, k) => (k in t ? t[k] : real[k]) });
    return (copies[key] = new Promise((resolve, reject) => {
      if (!TW || !/^[a-z]+$/.test(gid)) { reject(new Error('cannot play ' + gid)); return; }
      const s = document.createElement('script');
      s.src = A.root + 'js/games/' + gid + '.js' + VERSION;
      standIn.set(s, lent);
      s.onload = () => (S.game && S.game.tape && !S.game.dom ? resolve(S) : reject(new Error('not a TV game: ' + gid)));
      s.onerror = () => { delete copies[key]; s.remove(); reject(new Error('could not load ' + gid)); };
      document.head.appendChild(s);
    }));
  }

  /* ---------- 3. Playing a run back ----------
     The same steps as the game loop in js/arcade.js, in the same order: the input that came before a frame, then the
     frame in physics steps, then the tweens. Math.random is the run's own dice only while the game's code runs. */
  function player(S, T) {
    const g = S.game, F = T.F, E = T.E;
    let i = 0, k = 0;
    const inside = (fn) => { const was = Math.random; Math.random = S.dice; try { fn(); } finally { Math.random = was; } };
    const give = (h) => {
      S.h = h;
      try {
        if (!g[h.kind]) return;
        if (h.kind === 'key') g.key({ code: h.code, key: '', repeat: h.repeat, preventDefault() {} }, h.down);
        else if (h.kind === 'press') g.press(h.down);
        else if (h.kind === 'point') g.point({ x: h.x / 16, y: h.y / 16 });
        else if (h.kind === 'swipe') g.swipe(h.x / 4, h.y / 4);
        else g.tap();
      } finally { S.h = null; }
    };
    const P = {
      time: 0, ended: false, ok: false,
      start() {
        S.dice = A.seeded(T.seed); S.calm = T.calm;
        S.group.removeAll(); S.pops = []; S.banner = null; S.clock = 0; S.score = 0; S.over = null; S.running = true;
        i = 0; k = 0; P.time = 0; P.ended = false; P.ok = false;
        inside(() => g.reset());
      },
      // Plays one recorded frame. false once the run is over.
      step() {
        if (P.ended) return false;
        inside(() => {
          while (S.running && k < E.length && E[k].at <= i) give(E[k++]);
          if (S.running && i < F.length) {
            let dt = F[i++] / TICK;
            S.clock += dt * 1000; P.time += dt;
            while (S.running && dt > 1e-6) { const s = Math.min(dt, STEP); g.update(s); dt -= s; }
            S.group.update(S.clock);
          }
          if (i >= F.length) while (S.running && k < E.length) give(E[k++]); // A game that ends on a key or tap.
        });
        if (!S.running || i >= F.length) {
          P.ended = true;
          // The real thing: it ended exactly where the recording ends, with the score the recording says.
          P.ok = !!S.over && S.over.score === T.score && i === F.length && k === E.length;
        }
        return !P.ended;
      },
    };
    return P;
  }
  // Plays the whole run without drawing, a few milliseconds at a time so the page never stutters. true: it is real.
  async function check(T) {
    let S;
    try { S = await copyOf(T.g, T.coarse, blank(), 'check'); } catch (e) { return false; }
    if (S.game.tape !== T.gv) return false;
    const turn = S.busy.then(async () => {
      try {
        const P = player(S, T); P.start();
        let t0 = performance.now(), n = 0;
        while (P.step()) if (++n % 16 === 0 && performance.now() - t0 > 6) { await sleep(0); t0 = performance.now(); }
        return P.ok;
      } catch (e) { return false; }
    });
    S.busy = turn.catch(() => {});
    return turn;
  }
  let blankCtx = null;
  const blank = () => blankCtx || (blankCtx = document.createElement('canvas').getContext('2d'));

  /* ---------- The day's runs ----------
     rows: the runs the server has: [{ game, day, name, score, at }]. A server that is not updated yet
     (leaderboard/worker.js) only lists each game's newest day, up to 3 runs.
     "arcade:tv-mine" keeps this device's own runs, with the run itself, so they are on TV here at once (the list from
     the server is up to 10 minutes old). One the server took is like any other run. One the server could not be asked
     about (local: 1; offline, or a server that does not know the TV yet) is shown on this device only, as "Your best
     run today", and sent again when the front page is next opened that day. So a player who has played never gets
     the bot on that channel again. "arcade:tv-ok" remembers which runs were checked. */
  let rows = [];
  const saved = load('arcade:plays');
  if (saved && Array.isArray(saved.tv)) rows = saved.tv;
  const mine = () => { const m = load('arcade:tv-mine'); return m && typeof m === 'object' && !Array.isArray(m) ? m : {}; };
  const idOf = (c) => [c.game, c.day, c.name, c.score].join('|');

  /* ---------- The crown's run ----------
     crowns: what the server has, [{ game, name, score, at, was }]: the run that won a game's crown, listed while the
     one who won it is still number 1 (was: whom they took it from, '' when that name is off the top 10).
     "arcade:tv-crown" is this device's own note: js/crown.js writes it the moment its player takes a crown, and the run
     itself is in "arcade:tv-mine". So the player sees their crown run on TV at once, although the server's list is
     up to 10 minutes old and may still name the champion before them. The note goes when the board says someone else
     is number 1, or when the server lists a newer crown run of that game. */
  let crowns = saved && Array.isArray(saved.tvcrown) ? saved.tvcrown : [];
  const short = (v) => (typeof v === 'string' ? v.slice(0, 12) : '');
  function crownRun(gid) {
    const r = crowns.find((x) => x && x.game === gid && typeof x.name === 'string' && x.name && Number.isInteger(x.score));
    const notes = load('arcade:tv-crown'), note = notes && typeof notes === 'object' ? notes[gid] : null, own = mine()[gid], me = A.player.get();
    if (note && own && own.tape && me && own.name === me.name && own.name === note.name && own.score === note.score) {
      const top = typeof A.champ === 'function' ? A.champ(gid) : null;
      const newer = r && Number(r.at) > note.at && !(r.name === note.name && r.score === note.score);
      if (!newer && !(top && top.name !== note.name)) return Object.assign({}, own, { from: 'mine', crown: true, was: short(note.was) });
      delete notes[gid]; keep('arcade:tv-crown', notes);
    }
    return r ? { from: 'crown', crown: true, game: gid, day: 'crown', name: short(r.name), score: r.score, at: Number(r.at) || 0, was: short(r.was) } : null;
  }
  const crownTurn = {}; // game -> the crown's run was the last one shown, so the best run of the day is next.
  const beats = (a, b) => a > b; // Every game on TV counts up. A game where fewer is better needs this and the server's ORDER BY turned round.
  function known(c, ok) {
    const m = load('arcade:tv-ok') || {};
    if (ok === undefined) return m[idOf(c)];
    const ids = Object.keys(m); if (ids.length > 200) ids.slice(0, ids.length - 200).forEach((id) => delete m[id]);
    m[idOf(c)] = ok ? 1 : 0; keep('arcade:tv-ok', m);
    return ok;
  }

  // The run itself, unpacked. null: it can't be had right now, or it is damaged.
  async function tapeOf(c) {
    try {
      if (c.tape) return await unpack(c.tape);
      const r = await fetch(API + '/api/tv?game=' + c.game + (c.from === 'crown' ? '&crown=1' : '&day=' + c.day + '&name=' + encodeURIComponent(c.name)) + '&s=' + c.score);
      const d = r.ok ? await r.json() : null;
      if (c.from === 'crown' && d && (d.name !== c.name || d.score !== c.score)) return null; // The crown has changed hands since the list was made.
      return d && d.tape && d.tape.g === c.game ? await unpack(d.tape) : null;
    } catch (e) { return null; }
  }
  // Gets a run ready to be played on ctx, by the copy of its game for that use. tape is null when the run could not be
  // had, copy is null when it can't be played on this device or is not real. wanted: says no once nobody waits for it any
  // more (the TV is on another channel), so the rest is not loaded.
  async function ready(c, ctx, use, wanted = () => true) {
    const tape = await tapeOf(c);
    if (!tape || !wanted()) return { tape: null, copy: null };
    let copy = null;
    try { copy = await copyOf(c.game, tape.coarse, ctx, use); } catch (e) { copy = null; }
    if (!wanted()) return { tape, copy: null };
    if (copy && tape.gv < copy.game.tape) known(c, false); // From before the game's rules changed: it is not asked for again.
    if (!copy || copy.game.tape !== tape.gv) return { tape, copy: null };
    if (known(c) !== 1 && !known(c, await check(tape))) return { tape, copy: null };
    return { tape, copy };
  }

  /* ---------- A ghost to race ----------
     For js/ghost.js. ghosts: the runs a player can race in a game, the best first: of every name its best run, from the
     ones the TV has (the best of the day, the crown's run and, once there are more, older days).
     skip: says which runs to leave out (the ones that could not be had), so that a name's next run counts instead.
     ghost: gets one of them ready on ctx: { S: the copy of the game, P: its player, T: the run }, or null. */
  function ghosts(gid, skip = () => false) {
    const list = rows.filter((r) => r.game === gid && typeof r.name === 'string' && r.name && Number.isInteger(r.score)).map((r) => Object.assign({}, r, { from: 'server', name: short(r.name) }));
    const own = mine()[gid], k = crownRun(gid), best = new Map();
    if (own && own.tape) list.unshift(Object.assign({}, own, { from: 'mine' }));
    if (k) list.unshift(k); // First, so that of two equal runs the one with the crown stays.
    for (const r of list) if (known(r) !== 0 && !skip(r) && (!best.has(r.name) || beats(r.score, best.get(r.name).score))) best.set(r.name, r);
    return [...best.values()].sort((a, b) => (beats(a.score, b.score) ? -1 : beats(b.score, a.score) ? 1 : 0));
  }
  async function ghost(c, ctx) {
    const { tape, copy } = await ready(c, ctx, 'ghost');
    if (tape && tape.score !== c.score) { // The server has that name's best run of the day, and they did better since the list was made.
      const r = rows.find((x) => x && x.game === c.game && x.day === c.day && short(x.name) === c.name);
      if (r) r.score = tape.score;
      return null;
    }
    return tape && copy ? { S: copy, P: player(copy, tape), T: tape } : null;
  }

  // A fresh list of runs from the server (js/popular.js).
  document.addEventListener('arcade-plays', (e) => {
    if (!e.detail || !Array.isArray(e.detail.tv)) return;
    rows = e.detail.tv; crowns = Array.isArray(e.detail.tvcrown) ? e.detail.tvcrown : [];
  });

  /* ---------- 4. Sending a run in ----------
     js/arcade.js calls ended(raw) when a recorded game is over. */
  // Gives the server's answer ({ ok, on, day, top }), 'no' when it refused the run (wrong PIN, too many, not a TV
  // game), or null when it could not be asked: offline, a server error, or a server that has no /api/tv yet.
  async function send(game, me, score, tape) {
    try {
      const r = await fetch(API + '/api/tv', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ game, name: me.name, pin: me.pin, score, tape }) });
      if (r.status === 404 || r.status >= 500) return null;
      const d = r.ok ? await r.json().catch(() => null) : null;
      return d && d.ok ? d : 'no';
    } catch (e) { return null; }
  }
  // Runs of today that the server has not heard of yet go out again, once per visit to the front page.
  async function resend() {
    const me = A.player.get(), day = utcDay();
    if (!me) return;
    for (const gid of CHANNELS) {
      const own = mine()[gid];
      if (!own || !own.local || !own.tape || own.day !== day || own.name !== me.name) continue;
      const d = await send(gid, me, own.score, own.tape);
      if (!d) return; // Still no answer: no point in asking for the next game.
      const m = mine(), cur = m[gid];
      if (!cur || cur.score !== own.score || cur.day !== own.day) continue; // A newer run took its place meanwhile.
      if (d === 'no') continue;
      took(gid, d);
      if (d.on) { delete cur.local; cur.day = d.day; } else delete m[gid]; // Not on: the server has better runs of today.
      keep('arcade:tv-mine', m);
      if (d.on) document.dispatchEvent(new CustomEvent('jurtu-tv', { detail: cur }));
    }
  }
  // The server's answer names the day's best runs of that game: they replace what the list had for that day.
  function took(gid, d) {
    if (Array.isArray(d.top)) rows = rows.filter((x) => !(x.game === gid && x.day === d.day)).concat(d.top.map((x) => ({ game: gid, day: d.day, name: x.name, score: x.score, at: x.at })));
  }
  async function ended(raw) {
    try {
      const me = A.player.get();
      if (!me || !CHANNELS.includes(raw.g) || raw.score < 1 || raw.f.length < 30 || raw.f.length > MAX_FRAMES) return;
      const day = utcDay(), today = rows.filter((r) => r.game === raw.g && r.day === day), own = mine()[raw.g];
      // Not worth sending: this name already has a better run today, or three other players do.
      if (own && own.day === day && own.name === me.name && !beats(raw.score, own.score)) return;
      if (today.some((r) => r.name === me.name && !beats(raw.score, r.score))) return;
      if (today.filter((r) => r.name !== me.name && !beats(raw.score, r.score)).length >= KEEP) return;
      const tape = await pack(raw);
      if (JSON.stringify(tape).length > MAX_CHARS) return;
      if (!(await check(await unpack(tape)))) { if (window.track) window.track('tv_tape_bad', { game_name: raw.g }); return; }
      const d = await send(raw.g, me, raw.score, tape);
      if (d === 'no') return; // The server answered, and it was not a yes.
      const c = { game: raw.g, day: d ? d.day : day, name: me.name, score: raw.score, at: Date.now() };
      if (d) {
        took(raw.g, d);
        if (!d.on) return;
      } else c.local = 1; // The server could not be asked: the run is on this device's TV only, for now.
      const m = mine(); m[raw.g] = Object.assign({ tape }, c); keep('arcade:tv-mine', m);
      known(c, true);
      document.dispatchEvent(new CustomEvent('jurtu-tv', { detail: c }));
      if (!d) return;
      if (window.track) window.track('tv_tape', { game_name: raw.g });
      const first = !today.some((x) => x.name !== me.name && beats(x.score, raw.score));
      const title = A.card(raw.g) ? A.card(raw.g).querySelector('h2').textContent : raw.g;
      if (A.toast) A.toast('📺', 'You are on Jurtu TV!', first ? 'Your ' + title + ' run is the best of the day. It plays on the front page.' : 'Your ' + title + ' run is one of the best of the day. It plays on the front page.');
    } catch (e) { /* No TV for this run. The score itself is saved as always. */ }
  }

  window.JurtuTV = { ended, pack, unpack, check, channels: CHANNELS, ghosts, ghost };

  /* ---------- 5. The screen ---------- */
  const el = (id) => document.getElementById(id);
  const sect = el('tv');
  if (!sect) return;
  const cv = el('tvcv'), screenBox = el('tvscreen'), snow = el('tvsnow'), amb = el('tvamb');
  const ctx = cv && cv.getContext ? cv.getContext('2d', { alpha: false }) : null;
  if (!TW || !ctx) { sect.hidden = true; return; }
  const home = el('home');
  const calmMq = matchMedia('(prefers-reduced-motion: reduce)');
  const titleOf = (gid) => { const c = A.card(gid); return c ? c.querySelector('h2').textContent : gid; };
  let chans = CHANNELS.filter((g) => A.card(g)); // Channels with nothing to show drop out of this list.
  let demos = null; // tv/demo.json, once it is asked for: { snake: tape, ... }
  let demoAsk = null;
  const getDemos = () => demoAsk || (demoAsk = fetch(A.root + 'tv/demo.json' + VERSION).then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((d) => { demos = d && typeof d === 'object' ? d : {}; return demos; }));

  /* ---------- A different run every day ----------
     Days are the server's (UTC). On a day somebody has played, the best run of that day is on. On every day after
     that without a new run, the next one of the other runs is on: they are put in an order that is drawn from the date
     of the last played day, so every visitor gets the same run on the same day, and no run comes back before all of
     them were on. With only one run to choose from there is nothing to change to. */
  const DAY = 864e5;
  const dayNumber = (day) => Math.round(Date.parse(day + 'T00:00:00Z') / DAY);
  function drawn(list, seed) {
    const dice = A.seeded(seed), out = [...list].sort((a, b) => (a.at || 0) - (b.at || 0) || (a.name < b.name ? -1 : a.name > b.name ? 1 : a.score - b.score));
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(dice() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }
  // The channel the TV starts on: the next one each day.
  const firstChannel = () => Math.max(0, chans.indexOf(CHANNELS[dayNumber(utcDay()) % CHANNELS.length]));

  // The runs a channel can show, best choice first.
  function choices(gid) {
    const list = rows.filter((r) => r.game === gid && typeof r.name === 'string' && Number.isInteger(r.score)).map((r) => Object.assign({ from: 'server' }, r));
    const own = mine()[gid];
    if (own && own.tape && !list.some((r) => r.day > own.day || (r.day === own.day && r.name === own.name && !beats(own.score, r.score)))) {
      list.push(Object.assign({ from: 'mine' }, own));
    }
    // The crown's run. When it is one of the runs in the list anyway, that one gets the crown.
    let k = crownRun(gid);
    if (k) {
      const same = list.findIndex((r) => r.name === k.name && r.score === k.score);
      if (same >= 0) { list[same] = Object.assign({}, list[same], { crown: true, was: k.was }); k = null; }
    }
    const today = utcDay(), newest = list.reduce((d, r) => (r.day > d ? r.day : d), '');
    const best = list.filter((r) => r.day === newest).sort((a, b) => (beats(a.score, b.score) ? -1 : beats(b.score, a.score) ? 1 : (a.at || 0) - (b.at || 0)));
    const older = list.filter((r) => r.day !== newest);
    let out;
    if (newest >= today) {
      // Somebody played today: the best run of today, in turns with the crown's run if the crown was won today too.
      const won = k && k.at && utcDay(k.at) === today;
      out = won ? (crownTurn[gid] ? [...best, k] : [k, ...best]) : best;
      out = out.concat(drawn(k && !won ? [...older, k] : older, dayNumber(today))); // Only if none of today's can be played on this device.
    } else {
      // Nobody has yet: the next run of the ones this device can play.
      const rest = drawn([...best.slice(1), ...older, ...(k ? [k] : [])], newest ? dayNumber(newest) : 0);
      const all = [...best.slice(0, 1), ...rest].filter((r) => known(r) !== 0).map((r) => Object.assign({ pick: true }, r));
      const at = all.length ? (dayNumber(today) - (newest ? dayNumber(newest) : 0)) % all.length : 0;
      out = [...all.slice(at), ...all.slice(0, at)];
    }
    // The bot comes last: it is only on when no player has a run of this game that this device can play.
    if (demos && demos[gid]) out.push({ from: 'demo', game: gid, day: 'demo', name: 'JURTU BOT', score: demos[gid].score, tape: demos[gid] });
    return out;
  }

  /* The picture. */
  let S = null, P = null, T = null, now = null; // The copy on screen, its player, the run, and what is on: { game, name, ... }
  let state = 'off', token = 0, ch = -1;
  let lapseTo = 0, speed = 1, want = 0, endAt = 0, tuneAt = 0;
  function fit() {
    if (!S) return;
    const g = S.game, W = g.W, H = g.tvH || g.H, bw = screenBox.clientWidth, bh = screenBox.clientHeight;
    if (!bw || !bh) return;
    const w = Math.min(bw, bh * W / H), d = Math.max(0.5, Math.min(2, Math.round(w / W * (window.devicePixelRatio || 1) * 20) / 20));
    cv.style.width = Math.round(w) + 'px'; cv.style.height = Math.round(w * H / W) + 'px';
    const pw = Math.round(W * d), ph = Math.round(H * d);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    S.dpr = d; ctx.setTransform(d, 0, 0, d, 0, 0);
  }
  // Snow between channels, like an old TV looking for a station.
  const snowCtx = snow.getContext('2d');
  let snowPic = null, snowN = 0;
  function drawSnow() {
    if (calmMq.matches || snowN++ % 2) return;
    if (!snowPic) snowPic = snowCtx.createImageData(snow.width, snow.height);
    const d = snowPic.data, band = Math.floor(Math.random() * snow.height);
    for (let i = 0, y = 0; y < snow.height; y++) {
      const lift = Math.abs(y - band) < 5 ? 60 : 0;
      for (let x = 0; x < snow.width; x++, i += 4) { const v = 18 + lift + Math.random() * 150; d[i] = v * 0.86; d[i + 1] = v * 0.93; d[i + 2] = v; d[i + 3] = 255; }
    }
    snowCtx.putImageData(snowPic, 0, 0);
  }

  /* The words beside the picture. */
  const chRow = el('tvchs'), playBtn = el('tvplay');
  const when = (c) => {
    if (c.crown) return c.was ? 'The run that took the crown from ' + c.was : 'The run that won the crown';
    if (c.from === 'demo') return 'Demo run. Play with a name to get on TV.';
    return c.local ? 'Your best run' : c.pick ? 'Today\'s pick' : 'The best run'; // Never "yesterday" or "3 days ago": no dates on purpose (2026-12-13).
  };
  function paintChips() {
    if (chRow.childElementCount !== chans.length) {
      chRow.textContent = '';
      chans.forEach((gid, i) => {
        const b = document.createElement('button'); b.type = 'button'; b.dataset.ch = gid;
        const n = document.createElement('i'); n.textContent = i + 1;
        const t = document.createElement('span'); t.textContent = titleOf(gid); // On a phone only the number shows.
        b.append(n, t);
        b.addEventListener('click', () => { if (window.track) window.track('tv_channel', { game_name: gid }); watching = true; tune(chans.indexOf(gid)); kick(); });
        chRow.appendChild(b);
      });
    }
    [...chRow.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === ch)));
  }
  function paintInfo() {
    const c = now;
    el('tvgame').textContent = c ? titleOf(c.game) : watching ? 'Tuning in…' : 'Jurtu TV';
    el('tvname').textContent = c ? (c.crown ? '👑 ' : '') + c.name : '';
    el('tvwhen').textContent = c ? when(c) : watching ? '' : 'Press a channel to watch the best run of the day.';
    el('tvlabel').textContent = c && S ? S.game.label : 'Score';
    el('tvchan').textContent = ch >= 0 ? 'CH ' + (ch + 1) : '';
    playBtn.disabled = !c; playBtn.textContent = '▶ PLAY';
    if (c) { const t = document.createElement('span'); t.textContent = ' ' + titleOf(c.game).toUpperCase(); playBtn.appendChild(t); } // The name is left out on a phone.
    sect.classList.toggle('demo', !!c && c.from === 'demo');
    sect.classList.toggle('crown', !!c && !!c.crown);
    paintChips();
  }
  let shownScore = -1, shownFill = -1, shownBadge = '';
  function paintLive() {
    const score = S && now ? S.score : null; // No number while the TV is between channels.
    if (score !== shownScore) { shownScore = score; el('tvnum').textContent = score === null ? '–' : A.fmt(now.game, score); }
    const fill = P && T && T.total ? Math.min(1, P.time / T.total) : 0;
    if (Math.abs(fill - shownFill) > 0.002) { shownFill = fill; el('tvfill').style.transform = 'scaleX(' + fill.toFixed(4) + ')'; }
    const badge = state === 'play' && P.time < lapseTo ? 'FAST ×' + Math.round(speed) : 'REPLAY';
    if (badge !== shownBadge) { shownBadge = badge; el('tvbadge').lastElementChild.textContent = badge; el('tvbadge').classList.toggle('fast', badge !== 'REPLAY'); }
  }
  playBtn.addEventListener('click', () => {
    if (!now || !A.card(now.game)) return;
    if (window.track) window.track('tv_play', { game_name: now.game });
    A.card(now.game).click(); // The card opens the game (straight from this tap, so full screen is allowed).
  });

  /* Changing channel: snow, then the best run of that game that can be played and checks out. */
  async function tune(i) {
    const my = ++token;
    if (!chans.length) { sect.hidden = true; state = 'off'; return; }
    ch = ((i % chans.length) + chans.length) % chans.length;
    const gid = chans[ch];
    state = 'tuning'; tuneAt = performance.now(); P = null; now = null;
    sect.classList.add('tuning'); el('tvend').hidden = true;
    paintInfo(); el('tvgame').textContent = titleOf(gid); paintLive();
    let list = choices(gid);
    if (!list.some((c) => c.from !== 'demo')) { await getDemos(); if (my !== token) return; list = choices(gid); }
    for (let n = 0; n < list.length; n++) {
      const c = list[n];
      if (known(c) === 0) continue;
      const { tape, copy } = await ready(c, ctx, 'screen', () => my === token); if (my !== token) return;
      if (!tape) { if (c.from !== 'demo' && !demos) { await getDemos(); if (my !== token) return; list = list.concat(choices(gid).filter((x) => x.from === 'demo')); } continue; }
      if (!copy) continue;
      const wait = 520 - (performance.now() - tuneAt);
      if (wait > 0 && !calmMq.matches) { await sleep(wait); if (my !== token) return; }
      show(c, tape, copy);
      return;
    }
    // Nothing to show for this game: the channel goes, and the next one comes on.
    chans = chans.filter((g) => g !== gid);
    tune(ch);
  }
  function show(c, tape, copy) {
    S = copy; T = tape; now = c;
    crownTurn[c.game] = !!c.crown;
    P = player(S, T);
    fit();
    try { P.start(); paint(S); } catch (e) { known(c, false); tune(ch + 1); return; }
    // A long run is shown fast up to its last 18 seconds, in 2.5 to 6 seconds. Snake never goes faster than 10 times:
    // any faster and the snake's turns can't be followed, so a very long Snake run just takes a little longer.
    const lead = T.total - 18;
    if (T.total > 30) { lapseTo = lead; speed = lead / Math.max(2.5, Math.min(6, lead / 12)); if (c.game === 'snake') speed = Math.min(speed, 10); } else { lapseTo = 0; speed = 1; }
    want = 0; state = 'play';
    sect.classList.remove('tuning');
    shownScore = -1; shownFill = -1; shownBadge = '';
    paintInfo(); paintLive();
  }
  function finish() {
    state = 'end'; endAt = performance.now() + 2800;
    const e = el('tvend');
    e.textContent = ''; const a = document.createElement('span'); a.textContent = now.crown ? '👑 NEW CHAMPION' : 'GAME OVER'; const b = document.createElement('b'); b.textContent = A.fmt(now.game, T.score);
    e.append(a, b); e.hidden = false;
  }

  /* The loop: runs only while the TV can be seen. */
  let watching = !calmMq.matches; // With "reduce motion" the TV waits for a press on a channel.
  let inView = !('IntersectionObserver' in window), looping = false, last = 0, ambN = 0;
  // While searching the TV steps aside on smaller screens (css/arcade.css), but stays on in the column on a big one:
  // it plays whenever it has a box on the page.
  const visible = () => inView && !document.hidden && !sect.hidden && home && !home.hidden && !el('signin-pop') && sect.getClientRects().length > 0;
  function frame(t) {
    looping = false;
    if (!visible() || !watching) return;
    const dt = Math.min(Math.max(0, (t - last) / 1000), 0.1); last = t;
    try {
      if (state === 'off') tune(firstChannel());
      else if (state === 'tuning') drawSnow();
      else if (state === 'play') {
        if (P.time < lapseTo) {
          // With "reduce motion" the fast part is skipped, not shown: the picture stands still until it is over.
          const to = calmMq.matches ? lapseTo : Math.min(lapseTo, P.time + dt * speed), t0 = performance.now();
          let n = 0;
          while (P.time < to && P.step()) if (++n % 8 === 0 && performance.now() - t0 > 7) break;
          want = P.time;
        } else { want = Math.min(want + dt, P.time + 0.25); while (P.time < want && P.step()); }
        if (!(calmMq.matches && P.time < lapseTo)) paint(S);
        paintLive();
        if (P.ended) { if (P.ok) finish(); else { known(now, false); tune(ch + 1); } }
        if (ambN++ % 4 === 0) amb.getContext('2d').drawImage(cv, 0, 0, amb.width, amb.height);
      } else if (state === 'end' && performance.now() > endAt) {
        if (calmMq.matches) { watching = false; return; } // "Reduce motion": one run per press, the score stays up.
        tune(ch + 1);
      }
    } catch (e) { if (now) known(now, false); state = 'off'; }
    kick();
  }
  function kick() { if (!looping && visible() && watching) { looping = true; last = performance.now(); requestAnimationFrame(frame); } }

  if ('IntersectionObserver' in window) new IntersectionObserver((list) => { inView = list[list.length - 1].isIntersecting; kick(); }, { rootMargin: '80px' }).observe(sect);
  document.addEventListener('visibilitychange', kick);
  if (home) new MutationObserver(kick).observe(home, { attributes: true, attributeFilter: ['hidden', 'class'] }); // A game opening or closing, and searching.
  new MutationObserver(kick).observe(document.body, { childList: true }); // The sign-in box opening or closing.
  if ('ResizeObserver' in window) new ResizeObserver(() => { fit(); if (S && P && state !== 'tuning') { try { paint(S); } catch (e) {} } }).observe(screenBox);
  // A fresh list of runs from the server ("rows" and "crowns" above are up to date by now), or a run of this device's own that just went on TV.
  document.addEventListener('arcade-plays', (e) => { if (e.detail && Array.isArray(e.detail.tv)) { chans = CHANNELS.filter((g) => A.card(g)); paintChips(); } });
  document.addEventListener('jurtu-tv', () => { chans = CHANNELS.filter((g) => A.card(g)); paintChips(); });
  /* On a big screen the TV is in the column on the right, level with the top 5 (css/arcade.css). There it is as long
     as from the top of the top 5 to the bottom of the Daily Challenge (oliver, 2026-12-22), and the screen takes the
     extra room: the games on TV are as tall as wide or taller, so they show bigger. CSS keeps it within the window. */
  const big = matchMedia('(min-width: 1180px)'), top5 = el('top5'), daily = el('daily');
  let lenAsk = 0;
  function length() {
    lenAsk = 0;
    const on = big.matches && top5 && daily && top5.getClientRects().length > 0 && daily.getClientRects().length > 0;
    const len = on ? Math.round(daily.getBoundingClientRect().bottom - top5.getBoundingClientRect().top) : 0;
    if (len > 0) sect.style.setProperty('--tvlen', len + 'px'); else sect.style.removeProperty('--tvlen');
  }
  const relength = () => { if (!lenAsk) lenAsk = requestAnimationFrame(length); };
  if ('ResizeObserver' in window) { const ro = new ResizeObserver(relength); [home, top5, daily].forEach((e) => { if (e) ro.observe(e); }); }
  if (big.addEventListener) big.addEventListener('change', relength);
  if (home) new MutationObserver(relength).observe(home, { attributes: true, attributeFilter: ['hidden', 'class'] });
  relength();

  paintInfo();
  setTimeout(resend, 4000); // Well after the page's own first requests.
  if (!watching) {
    // "Reduce motion": nothing moves until a channel is pressed. The screen says so.
    state = 'off'; sect.classList.add('tuning', 'still');
    const e = el('tvend'), a = document.createElement('span'), b = document.createElement('span');
    a.textContent = 'JURTU TV'; b.textContent = 'PRESS A CHANNEL';
    e.append(a, b); e.hidden = false;
  }
  kick();
})();
