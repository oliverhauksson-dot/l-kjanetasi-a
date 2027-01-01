/* jurtu.com shell: menu, game screen, overlay, input, sound and saved scores.
   Each game lives in js/games/<id>.js and is only downloaded the first time it is opened.
   A game file calls Arcade.register(id, game) with an object that has reset() and either
   update(dt) + draw() for canvas games, or dom: true for games built from HTML (Memory).
   Optional input hooks: key(e, down), press(down, e), point({x, y}), swipe(dx, dy), tap(), stop().
   cancel(): the game pauses, the window loses focus, or the phone takes the finger away, while the player is holding
   something (a pulled-back putter, a puzzle piece). Drop it without acting on it. The usual press(false) comes right after.
   finishNow(): the player leaves. A game that shows its own end (a podium, the last crash) before it calls over() does so
   here, if the run is over already, so the score is saved. In the middle of a run it does nothing.
   forTry(): the game is opened for a try in Jurtu Rivals (see "A try in Jurtu Rivals" below). A game with a menu of modes picks
   the one that counts there, so that reset() starts it straight away. Arcade.trying() is true then: no way back to that menu.
   Optional flags: lowerWins (fewer is better), quietScore (no sound when the score goes up), typing (P doesn't pause),
   noBoard (no leaderboard: Word Ladder, Territory.io; a card with data-noboard gets no tab on the Leaderboard page),
   shareText(s) (the "Challenge a friend" message, or null for the usual one),
   picture() (a picture of how the game ended, as an image File or a promise of one: the end box gets a "Share picture" button for it. Jurtu Bowling),
   square (a dom game whose board is square, so it shrinks to fit a short full screen),
   fills (a dom game that takes all the room under the bar: the shell gives #mem its height, and the game's own look does the rest. Higher or Lower),
   Two fingers: the newest finger plays and older ones are ignored. twoThumbs: 'steer' (hold to steer: when a thumb lifts and
   the other is still down, that one takes over) or 'fire' (the finger that drags moves, the others only press) changes that.
   second({x, y}): another finger lands while one plays. Answer true and the first one goes on playing (Hot Dog Rush: it holds
   something), false and the new one takes over as usual.
   letGoAt (the place where the finger lifts counts as its last move, for things that are dragged and dropped with a flick),
   boardId (a game with several leaderboards, like Apex GP with one per track: the board the next score goes on),
   bestLabel (the word in front of the best score, instead of Best / Fewest),
   W and H can be getters: a game that takes the shape of the screen reads Arcade.room() in them (Dunk Duel, Stick Swing),
   wide(r): for an upright game, which would only be a thin strip on a phone held sideways. The shell calls it when the phone is
   turned, also in the middle of a run: r is how wide the room for the game is (width / height, about 2). The game sets a wide W
   and H and moves its buttons and boards to the sides. r is 0 when the phone is upright again, and wide() is never called on
   tablets and computers. Only the layout may change: the rules, the speeds and the random numbers stay the same.
   tape (a number: runs of this game can be recorded for Jurtu TV, see "Jurtu TV: recording a run" below; raise the
   number whenever the game's rules or speeds change, so older recordings are no longer played), tvH (how much of the
   game's height Jurtu TV shows, for a game with buttons under the board).
   A score of null at game over is not saved anywhere (Apex GP: a race with no clean lap).
   noScore ([title, text] shown instead of the top 10 when a game ends with no score to save).
   A card's data-fmt="time" (lap times in hundredths: 1:12.34), "place" (P1) or "ms" (203 ms) changes how its scores are shown;
   data-boards="gpharbour:Harbour City,..." lists a game's extra boards for the leaderboard page, and data-boardfmt their format. */
(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => document.querySelectorAll(s);
  // The game cards. On the front page they are its menu. A game's own page (games/<id>.html) keeps a copy that is never
  // shown, in <template id="catalog"> (_includes/game-screen.html), so Play next, badges and saved scores know every game.
  const catalog = (document.getElementById('catalog') || {}).content || document;
  const $c = (s) => catalog.querySelectorAll(s);
  const cardOf = (gid) => catalog.querySelector('.menu [data-game="' + CSS.escape(gid) + '"]');
  const cv = $('#cv'), ctx = cv.getContext('2d', { alpha: false }); // Every game paints its whole background, so the canvas needs no transparency.
  const C = { bg: '#0d0a15', ink: '#f4ecdc', muted: '#a39abb', line: '#2a2240', amber: '#ffb347', cyan: '#5ce1e6', pink: '#ff6b9a', lime: '#b8e65c', violet: '#a78bfa' };
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const font = (px) => px + 'px "Press Start 2P", monospace';
  // The pages themselves no longer use the pixel letters, so nothing else loads them: fetch them here for the games.
  if (document.fonts && document.fonts.load) document.fonts.load(font(10)).catch(() => {});
  const shuffle = (list) => {
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    return list;
  };

  const store = {
    get(k) { try { const v = Number(localStorage.getItem('arcade:' + k) ?? NaN); return Number.isFinite(v) ? v : null; } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem('arcade:' + k, String(v)); } catch (e) {} },
  };
  let pretend = null; // The storage of a practice round, see pretendStart().
  const truly = (fn) => (...a) => { const p = pretend; pretend = null; try { return fn(...a); } finally { pretend = p; } }; // fn always works with the real one.

  /* ---------- Sound ---------- */
  const sfx = {
    on: store.get('sound') !== 0, ac: null,
    // Browsers keep sound off until the player taps or presses a key. iPhones and iPads only count the end of a tap
    // (not the moment the finger lands), want one silent sound played inside that tap, and also stop the sound after
    // a phone call or a trip to another app ("interrupted"). So this runs at every tap until the sound is running.
    unlock() {
      try {
        if (!this.ac) this.ac = new (window.AudioContext || window.webkitAudioContext)();
        if (this.ac.state === 'running') return;
        const p = this.ac.resume(); if (p && p.catch) p.catch(() => {});
        const s = this.ac.createBufferSource(); s.buffer = this.ac.createBuffer(1, 1, 22050); s.connect(this.ac.destination); s.start(0);
      } catch (e) {}
    },
    tone(f, d, type = 'square', vol = 0.05, to = 0) {
      if (!this.on || !this.ac) return;
      try {
        const t = this.ac.currentTime, o = this.ac.createOscillator(), g = this.ac.createGain();
        o.type = type; o.frequency.setValueAtTime(f, t);
        if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g); g.connect(this.ac.destination); o.start(t); o.stop(t + d + 0.02);
      } catch (e) {}
    },
    point() { this.tone(880, 0.07); },
    hop() { this.tone(330, 0.12, 'square', 0.04, 660); },
    hit() { this.tone(220, 0.05, 'triangle', 0.08); },
    shoot() { this.tone(1200, 0.1, 'sawtooth', 0.03, 300); },
    lose() { this.tone(300, 0.5, 'sawtooth', 0.05, 60); },
    win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.12), i * 110)); },
  };

  /* ---------- Cached drawings ---------- */
  // Parts of a scene that never change (a maze, a board) are painted once into an off-screen canvas.
  let dpr = 1;
  const layers = new Map();
  function cached(key, w, h, paint) {
    let layer = layers.get(key);
    if (!layer || layer.dpr !== dpr) {
      // iPhones and iPads only free an old canvas's memory late, and stop drawing when too much is held, so give it back now.
      if (layer) { layer.width = 0; layer.height = 0; }
      layer = document.createElement('canvas');
      layer.width = w * dpr; layer.height = h * dpr; layer.dpr = dpr;
      const g = layer.getContext('2d'); g.scale(dpr, dpr); paint(g);
      layers.set(key, layer);
    }
    return layer;
  }
  // When a game is closed its cached drawings are given back (Flip Rider alone holds about 100 MB of them).
  // A game never keeps a cached drawing in a variable of its own: it asks cached() every time it draws.
  function freeLayers() { dropLayers(() => true); }
  // Gives back only the cached drawings whose name passes the test (the worlds Flip Rider no longer shows).
  function dropLayers(test) { layers.forEach((layer, key) => { if (test(key)) { layer.width = 0; layer.height = 0; layers.delete(key); } }); }

  /* ---------- Slow computers ----------
     What a game found out about this computer's speed is kept here for a week, so the next visit starts at the picture
     quality the last one ended at instead of finding it out again (a week, so one bad day doesn't stick for good).
     - A 3D game keeps its own quality steps: it asks gfx.start() where to begin, and gfx.step() every 3 seconds if it should change.
       On a computer whose browser has no usable graphics chip (it draws 3D with the processor), it begins at its lowest.
     - A flat game is watched by the game loop below (see "softer"): if it runs slowly it is drawn with fewer pixels. */
  const gfx = {
    saved: null, weak: null,
    read() {
      if (!this.saved) { try { this.saved = JSON.parse(localStorage.getItem('arcade:gfx')) || {}; } catch (e) { this.saved = {}; } }
      return this.saved;
    },
    // True when the browser can only draw 3D with the processor ("software rendering"), or not at all. Two signs:
    // the browser refuses a 3D picture that must not be slow, or it names a software renderer (SwiftShader in Chrome
    // and Edge, llvmpipe in Firefox on Linux, Microsoft Basic Render Driver on Windows).
    soft() {
      if (this.weak === null) {
        this.weak = false;
        try {
          const c = document.createElement('canvas'), gl = c.getContext('webgl', { failIfMajorPerformanceCaveat: true });
          if (!gl) this.weak = true;
          else {
            const info = gl.getExtension('WEBGL_debug_renderer_info');
            const name = String(gl.getParameter(gl.RENDERER)) + ' ' + (info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '');
            this.weak = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
            const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
          }
          c.width = c.height = 0;
        } catch (e) { this.weak = true; }
      }
      return this.weak;
    },
    // Where a game starts: what it ended at within the last week, else the top, or the bottom without a graphics chip.
    start(gid, top, low) {
      const v = this.get(gid);
      return v !== null ? clamp(v, low, top) : this.soft() ? low : top;
    },
    // What was kept for a game within the last week, or null.
    get(gid) {
      const v = this.read()[gid], day = Math.floor(Date.now() / 864e5);
      return Array.isArray(v) && day - v[1] <= 7 && day >= v[1] ? Math.round(Number(v[0]) || 0) : null;
    },
    keep(gid, q) {
      const all = this.read(); all[gid] = [q, Math.floor(Date.now() / 864e5)];
      try { localStorage.setItem('arcade:gfx', JSON.stringify(all)); } catch (e) {}
    },
    // A 3D game asks this after every 3 seconds of play and gets the quality to draw at (the same one: stay).
    // s: the game's own state, with its quality in s.q. lag: its average frame in seconds. slow: what it calls too slow.
    // Battery saving draws 30 frames a second whatever happens: when two lighter steps are no quicker, the first picture
    // comes back. A lighter step is remembered once it has helped, or at once on a really slow computer.
    step(gid, s, lag, slow) {
      const w = s.gfx || (s.gfx = { top: s.q, first: lag }), lower = s.q < w.top;
      if (w.steady && lag <= 1 / 28) return s.q; // Slower than battery saving: there is more to draw now, so a lighter picture helps after all.
      if (lag <= slow) { if (lower && w.kept !== s.q) this.keep(gid, w.kept = s.q); return s.q; }
      if (!lower) w.first = lag;
      else if (s.q < 1 && lag < 1 / 28 && lag > w.first * 0.85) { w.steady = true; if (w.kept !== undefined) this.keep(gid, w.top); return w.top; }
      if (s.q <= -1) return s.q;
      if (lag > 1 / 28) this.keep(gid, w.kept = s.q - 1);
      return s.q - 1;
    },
  };

  /* ---------- Loading games ---------- */
  const GAMES = {};
  // Game files get the same ?v= as this file, so after an update every browser loads the new games right away.
  const VERSION = document.currentScript ? new URL(document.currentScript.src).search : '';
  // The site's top folder (where index.html is). Files are asked for from there, so they also load on the game pages in games/.
  const ROOT = document.currentScript ? new URL('../', document.currentScript.src).href : new URL('./', location.href).href;
  const loading = {};
  let newer = false, lastCheck = Date.now(); // newer: a new version of the site is out (see checkVersion below).
  // A link straight into a game must not be faster than the page's other files: js/practice.js has to know about it first. On a bad line it doesn't wait for long.
  const pageReady = new Promise((ok) => { document.addEventListener('DOMContentLoaded', ok, { once: true }); setTimeout(ok, 3000); });
  function load(gid) {
    // Full-page games manage their own rendering loop and load only on navigation.
    if (cardOf(gid)?.hasAttribute('data-standalone')) return Promise.resolve(null);
    if (GAMES[gid]) return Promise.resolve(GAMES[gid]);
    if (!/^[a-z]+$/.test(gid)) return Promise.reject(new Error('Unknown game: ' + gid));
    if (!loading[gid]) {
      // The server only has the newest games. In a page that was opened before the last update, a new game could need
      // something this file doesn't have yet, so first it is asked if there was an update. openGame then loads the page again.
      loading[gid] = checkVersion(true).then(() => new Promise((resolve, reject) => {
        if (newer) { delete loading[gid]; reject(new Error('A newer version of the site is out')); return; }
        const s = document.createElement('script');
        s.src = ROOT + 'js/games/' + gid + '.js' + VERSION;
        // Not the game? Some school filters answer with a page of their own. Then it is asked for again at the next tap.
        s.onload = () => { if (GAMES[gid]) { resolve(GAMES[gid]); return; } delete loading[gid]; s.remove(); reject(new Error('Game did not register: ' + gid)); };
        s.onerror = () => { delete loading[gid]; s.remove(); reject(new Error('Could not load ' + gid)); };
        document.head.appendChild(s);
      })).then((g) => pageReady.then(() => g));
    }
    return loading[gid];
  }

  /* ---------- Daily challenge ---------- */
  // The Daily Challenge is one Word Ladder puzzle a day (js/games/ladder.js), the same for everyone on the same date.
  // The day is the player's own date, so a new ladder comes at their own midnight. It has no leaderboard.
  // (Until December 2026 it was a different game every day, from a list in leaderboard/worker.js, with a top 10 for the day.
  // The server still has that daily board, but the site no longer uses it.)
  // While it is played, Math.random comes from the date, so a game that uses it starts the same way for everyone.
  const localDay = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const today = () => localDay(new Date());
  const dailyGame = () => 'ladder';
  const realRandom = Math.random;
  let daily = null; // The day of the challenge being played, or null in a normal game.
  function seedRandom(day) {
    let s = 2166136261;
    for (const ch of day) s = Math.imul(s ^ ch.charCodeAt(0), 16777619) >>> 0;
    Math.random = () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), s | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- Smooth animation ---------- */
  // Uses tween.js (js/vendor/tween.umd.min.js). Two groups of tweens:
  // "ui" moves parts of the page (the score, the Game Over box, the screen shake) on real time;
  // "play" moves things inside a game on the game's own clock, so they freeze while the game is paused.
  // Effects only change how things look, never the game itself. They use their own random numbers,
  // because a Daily Challenge swaps Math.random for one that gives everyone the same game.
  // If tween.js fails to load, every effect simply jumps to its end.
  const TW = window.TWEEN || null;
  const noise = Math.random;
  const calmMq = matchMedia('(prefers-reduced-motion: reduce)');
  const calm = () => calmMq.matches; // The player asked their device for less motion: no shakes or bounces.
  const EASE = TW ? {
    out: TW.Easing.Quadratic.Out, in: TW.Easing.Quadratic.In, inout: TW.Easing.Sinusoidal.InOut,
    back: TW.Easing.Back.Out, elastic: TW.Easing.Elastic.Out, bounce: TW.Easing.Bounce.Out, linear: TW.Easing.Linear.None,
  } : {};
  const uiGroup = TW && new TW.Group(), playGroup = TW && new TW.Group();
  let clock = 0; // Milliseconds of play. Only moves while a game is running.
  // Moves the numbers in obj to the values in to, over ms milliseconds.
  // opt: { ease: 'out' | 'back' | 'elastic' | ..., delay, yoyo (go there and back), update(obj), done(obj) }
  function animate(group, time, obj, to, ms, opt = {}) {
    if (!TW) { if (!opt.yoyo) Object.assign(obj, to); if (opt.update) opt.update(obj); if (opt.done) opt.done(obj); return null; }
    const t = new TW.Tween(obj, group).to(to, ms).easing(EASE[opt.ease] || EASE.out).delay(opt.delay || 0)
      .onUpdate((o) => { if (opt.update) opt.update(o); })
      .onComplete((o) => { group.remove(t); if (opt.done) opt.done(o); });
    if (opt.yoyo) t.yoyo(true).repeat(1);
    return t.start(time);
  }
  let uiRaf = 0;
  function uiTick(t) { uiGroup.update(t); uiRaf = uiGroup.getAll().length ? requestAnimationFrame(uiTick) : 0; }
  function uiTween(obj, to, ms, opt) {
    const t = animate(uiGroup, performance.now(), obj, to, ms, opt);
    if (t && !uiRaf) uiRaf = requestAnimationFrame(uiTick);
    return t;
  }
  const stopTween = (t) => { if (t) { t.stop(); uiGroup.remove(t); } };
  // For game files: a tween on the game's clock.
  const tween = (obj, to, ms, opt) => animate(playGroup, clock, obj, to, ms, opt);

  // Floating text, like "+10" where points were scored. x and y are in the game's own units.
  let pops = [];
  function pop(x, y, text, color = C.ink, size = 12) {
    const p = { x, y, text, color, size, a: 1, s: calm() ? 1 : 0.5 };
    pops.push(p);
    tween(p, { y: y - 34 }, 800, { ease: 'out' });
    if (p.s < 1) tween(p, { s: 1 }, 260, { ease: 'back' });
    tween(p, { a: 0 }, 350, { delay: 450, ease: 'in', done: () => { pops = pops.filter((q) => q !== p); } });
  }
  function drawPops() {
    if (!pops.length) return;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const p of pops) {
      ctx.globalAlpha = Math.max(0, p.a);
      ctx.font = font(Math.round(p.size * p.s));
      ctx.lineWidth = 4; ctx.strokeStyle = C.bg; ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
    }
    ctx.restore();
  }
  // A big message across the game, like "WAVE 5" or "LEVEL CLEAR!". One at a time: a new one replaces the old.
  // opt: { color, y (in the game's units, default a third of the way down), size, sub (smaller second line),
  //        style: 'slide' (in from the right, out to the left) or 'slam' (drops in big and bounces), hold (ms on screen) }
  let banner = null;
  function showBanner(text, opt = {}) {
    if (!game) return;
    const b = { text, color: opt.color || C.amber, sub: opt.sub || '', size: opt.size || 18,
      y: opt.y ?? game.H * 0.32, x: game.W / 2, s: 1, a: 1 };
    const hold = opt.hold ?? 900;
    banner = b;
    const gone = () => { if (banner === b) banner = null; };
    if (calm()) { b.a = 0; tween(b, { a: 1 }, 200, { done: () => tween(b, { a: 0 }, 300, { delay: hold, done: gone }) }); return; }
    if (opt.style === 'slam') {
      b.s = 2.6; b.a = 0;
      tween(b, { a: 1 }, 120);
      tween(b, { s: 1 }, 520, { ease: 'bounce', done: () => tween(b, { a: 0 }, 300, { delay: hold, done: gone }) });
    } else {
      b.x = game.W * 1.6;
      tween(b, { x: game.W / 2 }, 450, { ease: 'back', done: () => tween(b, { x: -game.W * 0.6 }, 320, { delay: hold, ease: 'in', done: gone }) });
    }
  }
  function drawBanner() {
    const b = banner;
    if (!b || b.a <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, b.a);
    ctx.translate(b.x, b.y); ctx.scale(b.s, b.s);
    const band = b.size * (b.sub ? 3.6 : 2.6);
    ctx.fillStyle = 'rgba(13, 10, 21, 0.72)'; ctx.fillRect(-game.W, -band / 2, game.W * 2, band);
    ctx.fillStyle = b.color; ctx.fillRect(-game.W, -band / 2, game.W * 2, 2); ctx.fillRect(-game.W, band / 2 - 2, game.W * 2, 2);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    const ty = b.sub ? -b.size * 0.45 : 0;
    ctx.font = font(b.size); ctx.lineWidth = 5; ctx.strokeStyle = C.bg; ctx.strokeText(b.text, 0, ty);
    ctx.fillStyle = b.color; ctx.fillText(b.text, 0, ty);
    if (b.sub) { ctx.font = font(Math.min(Math.round(b.size * 0.45), Math.floor((game.W - 12) / b.sub.length))); ctx.fillStyle = C.ink; ctx.fillText(b.sub, 0, b.size * 0.75); }
    ctx.restore();
  }
  function clearPlayFx() { if (playGroup) playGroup.removeAll(); pops = []; banner = null; clock = 0; }

  // Shakes the game picture. power is in screen pixels.
  let shakeTw = null;
  function shake(power = 6, ms = 320) {
    if (calm()) return;
    const el = game && game.dom ? $('#mem') : cv;
    stopTween(shakeTw);
    shakeTw = uiTween({ p: power }, { p: 0 }, ms, {
      update: (o) => { el.style.transform = 'translate(' + (noise() * 2 - 1) * o.p + 'px,' + (noise() * 2 - 1) * o.p + 'px)'; },
      done: () => { el.style.transform = ''; },
    });
  }

  /* ---------- Hooks ---------- */
  // js/progress.js (streaks, badges, challenges) listens here: 'open', 'over', 'saved', 'shared', 'stat', 'home'.
  // js/crown.js (the world champion's crown) listens to 'board': a fresh answer from a game's leaderboard.
  // js/practice.js (Jurtu teaches a game) listens to 'opening': a game that is about to start.
  // Game files listen to 'own' (another player is on this device now) and 'saves' (this player's save came from another device): read the save again.
  const hooks = {};
  const on = (type, fn) => { (hooks[type] = hooks[type] || []).push(fn); };
  const emit = (type, detail) => { (hooks[type] || []).forEach((fn) => { try { fn(detail); } catch (e) { console.error(e); } }); };

  /* ---------- Shell ---------- */
  let id = null, game = null, running = false, phase = 'idle', raf = 0, last = 0, ovAction = null, lastScore = 0;
  const ov = $('#ov'), stage = $('#stage'), screen = $('#game'), scoreEl = $('#score'), bestEl = $('#best');
  // On a game's own page (games/<id>.html) PAGE is that game. The page itself plays the part of the front page:
  // its Play button opens the game full screen on top of it, and ◀ BACK closes the game and shows the page again.
  const PAGE = screen.dataset.page || '';
  const home = $('#home') || $('main');

  // How a score is shown: most are plain numbers, lap times are 1:12.34 and places are P1 (set on the game's card).
  const FMT = {
    time: (v) => { const cs = Math.max(0, Math.round(v)), m = Math.floor(cs / 6000); return m + ':' + String(Math.floor(cs / 100) % 60).padStart(2, '0') + '.' + String(cs % 100).padStart(2, '0'); },
    place: (v) => 'P' + v,
    ms: (v) => v + ' ms',
  };
  function fmtKind(gid) {
    const card = catalog.querySelector('.menu [data-game="' + gid + '"]');
    if (card) return card.dataset.fmt || '';
    const owner = [...$c('.menu [data-boards]')].find((c) => c.dataset.boards.split(',').some((b) => b.split(':')[0] === gid));
    return owner ? owner.dataset.boardfmt || '' : '';
  }
  const fmt = (gid, v) => { const k = fmtKind(gid); return k && FMT[k] && v !== null && v !== undefined ? FMT[k](v) : String(v); };
  const fmtBest = (gid) => { const v = store.get(gid); return v === null ? '—' : fmt(gid, v); };
  function refreshMenu() { $$('[data-best]').forEach((el) => { el.textContent = fmtBest(el.dataset.best); }); paintDaily(); paintWho(); emit('home'); }
  // Long numbers get smaller letters next to the game on a phone held sideways (css/arcade.css).
  function showNum(el, v) { el.textContent = v; el.classList.toggle('long', el.textContent.length > 5); }
  // The number at the top right: this player's best on that board, or in a try in Jurtu Rivals the friend's score to beat.
  const paintBest = (bid) => showNum(bestEl, trying && trying.goal ? fmt(bid, trying.goal.score) : fmtBest(bid));
  // The words at the top of the game screen. In a try: which one it is, and whose score is the one to beat.
  function paintNames() {
    $('#gtitle').textContent = trying ? trying.name + ' · ' + game.title : game.title + (daily ? ' · Daily' : ''); $('#slabel').textContent = game.label; // On a phone the end can be cut off.
    $('#blabel').textContent = trying && trying.goal ? trying.goal.name : game.bestLabel || (game.lowerWins ? 'Fewest' : 'Best');
    paintBest(game.boardId || id);
  }
  function setScore(v) {
    if (phase === 'play' && v > lastScore && !game.quietScore) { sfx.point(); popScore(); }
    lastScore = v; showNum(scoreEl, v);
    if (trying && phase === 'play') { const goal = trying.goal; trying.so(...soFar()); if (trying.goal !== goal) paintNames(); }
  }
  // The score number jumps up a little and settles back each time it goes up.
  let scoreTw = null;
  function popScore() {
    if (calm()) return;
    stopTween(scoreTw);
    scoreTw = uiTween({ s: 1.45 }, { s: 1 }, 380, { ease: 'back', update: (o) => { scoreEl.style.transform = 'scale(' + o.s + ')'; } });
  }
  function paintSound() { $$('.sound').forEach((b) => { b.textContent = sfx.on ? 'SOUND ON' : 'SOUND OFF'; b.setAttribute('aria-pressed', String(sfx.on)); }); }
  // The browser can keep this page while the player is in Wingsuit, which has the same setting: read it again when it comes back.
  window.addEventListener('pageshow', (e) => { if (e.persisted) { sfx.on = store.get('sound') !== 0; paintSound(); } });
  $$('.sound').forEach((b) => b.addEventListener('click', () => { sfx.on = !sfx.on; store.set('sound', sfx.on ? 1 : 0); sfx.unlock(); paintSound(); b.blur(); }));
  paintSound();

  // Only for a try in Jurtu Rivals: how the match stands (under the words), and a second button.
  const tryBox = document.createElement('div'), tryBtn = document.createElement('button');
  tryBox.className = 'ovtry'; tryBtn.className = 'alt'; tryBtn.type = 'button'; tryBox.hidden = tryBtn.hidden = true;
  $('#ovp').after(tryBox); $('#ovb').after(tryBtn);
  tryBtn.addEventListener('click', () => { if (!justOver()) closeGame(); });
  function showOverlay(title, text, btn, action, share) {
    $('#ovt').textContent = title; $('#ovp').textContent = text; $('#ovb').textContent = btn; $('#ovb').hidden = !btn;
    tryBox.hidden = tryBtn.hidden = true;
    shareInfo = share || null; shareBtn.hidden = !share; shareBtn.textContent = SHARE; picture = null; picBtn.hidden = true;
    ovAction = action; ov.hidden = false; board.hide(); next.hidden = true;
    hideTip();
    // The box fades in and its words slide up into place.
    stopTween(ovTw);
    const move = calm() ? 0 : 22;
    ovTw = uiTween({ o: 0, y: move }, { o: 1, y: 0 }, 420, { ease: move ? 'back' : 'out', update: (o) => {
      ov.style.opacity = Math.min(1, o.o * 1.6); ov.style.setProperty('--ovy', o.y + 'px');
    } });
  }
  let ovTw = null;

  /* ---------- Challenge a friend ---------- */
  // At game over, players can send their score to a friend with a link straight into the same game.
  // The link carries the score and the player's leaderboard name (beat=, from=), so the friend sees what to beat.
  const shareBtn = $('#ovs'), SHARE = 'Challenge a friend';
  let shareInfo = null;
  shareBtn.addEventListener('click', async () => {
    const s = shareInfo; if (!s || justOver()) return;
    const what = s.label.toLowerCase();
    const own = game && game.shareText ? game.shareText(s) : null;
    const text = own || (s.day
      ? 'My ' + what + ' in today\'s jurtu.com Daily Challenge (' + s.title + '): ' + fmt(s.board, s.score) + '. Can you beat it?'
      : 'My ' + what + ' in ' + s.title + ' on jurtu.com: ' + fmt(s.board, s.score) + '. Can you beat it?');
    const me = player.get() || {};
    // The link goes to the game's own page, wherever the game was played, so the preview in a chat app shows that
    // game's picture and name (the front page would show the site's picture). A Daily Challenge goes to the front page.
    const page = ROOT + (s.day ? '' : 'games/' + s.id + '.html');
    const url = page + (s.day ? '?daily&on=' + s.day : '?play=' + s.id) + (s.board !== s.id ? '&board=' + s.board : '') + '&beat=' + s.score + (me.name ? '&from=' + encodeURIComponent(me.name) : '');
    if (window.track) window.track('share', { game_name: s.id });
    emit('shared', { id: s.id });
    if (navigator.share) {
      try { await navigator.share({ title: 'jurtu.com', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    // No share sheet (most computers): copy the message so it can be pasted anywhere.
    try { await navigator.clipboard.writeText(text + ' ' + url); shareBtn.textContent = 'Copied!'; } catch (e) { shareBtn.textContent = 'Could not copy'; }
    setTimeout(() => { if (shareInfo === s) shareBtn.textContent = SHARE; }, 2000);
  });

  /* ---------- Share picture ---------- */
  // A game that makes a picture of how it ended (picture(), see the top) gets one more button in the end box. A phone opens its
  // own share menu with the picture, a computer without one saves it. The picture is made in the browser and is not sent to us.
  const picBtn = document.createElement('button'); picBtn.className = 'alt'; picBtn.hidden = true; shareBtn.after(picBtn);
  let picture = null;
  const canSend = (file) => { try { return !!navigator.canShare && navigator.canShare({ files: [file] }); } catch (e) { return false; } };
  const picWord = () => { picBtn.textContent = canSend(picture) ? 'Share picture' : 'Save picture'; };
  async function offerPicture() {
    const at = overAt; let file = null;
    try { file = await game.picture(); } catch (e) { console.error(e); }
    if (file && phase === 'over' && overAt === at) { picture = file; picWord(); picBtn.hidden = false; } // Not if the next game has started.
  }
  picBtn.addEventListener('click', async () => {
    const file = picture; if (!file || justOver()) return;
    if (window.track) window.track('share', { game_name: id });
    if (canSend(file)) { try { await navigator.share({ files: [file] }); } catch (e) { /* Changed their mind. */ } return; }
    const a = document.createElement('a'), url = URL.createObjectURL(file); a.href = url; a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    picBtn.textContent = 'Saved!'; setTimeout(() => { if (picture === file) picWord(); }, 2000);
  });

  /* ---------- Play next ---------- */
  // At game over, three other games to try, so a player who is done with one finds the next.
  const next = $('#next');
  // only: a list of game ids to pick from (the "too slow here" box offers light games). Without it, any other game.
  function showNext(only) {
    const row = next.querySelector('div'); row.textContent = '';
    const others = [...$c('.menu [data-game]')].filter((c) => c.dataset.game !== id && (!only || only.includes(c.dataset.game)));
    for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(realRandom() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
    others.slice(0, 3).forEach((card) => {
      const gid = card.dataset.game, b = document.createElement('button');
      b.className = 'mini'; b.style.setProperty('--c', card.style.getPropertyValue('--c'));
      const name = document.createElement('span'); name.textContent = card.querySelector('h2').textContent;
      b.append(card.querySelector('svg').cloneNode(true), name);
      b.addEventListener('click', () => {
        if (justOver()) return; // A last tap in the game, not a choice.
        if (window.track) window.track('play_next', { game_name: gid, from: id });
        // On a game's own page, the next game opens on its own page (#play starts it there right away).
        if (PAGE) location.href = ROOT + 'games/' + gid + '.html#play'; else switchGame(gid);
      });
      b.addEventListener('pointerenter', () => load(gid).catch(() => {}), { once: true });
      row.appendChild(b);
    });
    next.querySelector('h4').textContent = only ? 'Quick games' : 'Play next';
    next.hidden = false;
  }

  /* ---------- Leaderboard ---------- */
  // The all-time top 10 for every game. The scores are kept by the Cloudflare Worker in
  // leaderboard/worker.js. If it can't be reached (or you run the site on your own computer), the boxes say it is offline.
  // Every name belongs to one player: the first player to use it claims it with a 4-digit PIN. The name and PIN are kept
  // on this device, so scores save by themselves; on another device the player types the same name and PIN.
  const OFFLINE = 'The leaderboard is offline right now. Try again later.';
  const AGAIN = /offline right now|Slow down|Server error|Too many wrong PINs/; // Answers that mean "try this score again later". Any other error is final.
  // Icelandic and accented letters become plain ones: ÞÓRA is THORA and ÓLIVER is OLIVER (they used to be dropped: RA, LIVER).
  // leaderboard/worker.js does the same.
  const plainName = (v) => String(v || '').toUpperCase().replace(/Þ/g, 'TH').replace(/Æ/g, 'AE').replace(/Ð/g, 'D').replace(/Ø/g, 'O').replace(/Ł/g, 'L').replace(/Đ/g, 'D').replace(/Œ/g, 'OE').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const tidyName = (s) => s.replace(/[^A-Z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12).trim();
  const cleanName = (v) => tidyName(plainName(v));
  // The name as it was saved before December 2026: SIGRÚN was SIGRN. It goes along when a name is typed, so the leaderboard
  // finds the player's old name (with the same PIN) instead of making a new, empty one. mid: how it was saved in the last days of
  // December 2026, when only these three letters were still left out (BŁAŻEJ was BAZEJ). Not there: there is no other spelling.
  const oldName = (v) => {
    const up = String(v || '').toUpperCase(), name = cleanName(v), was = tidyName(up), mid = cleanName(up.replace(/[ŁĐŒ]/g, ''));
    return { ...(was && was !== name && { was }), ...(mid && mid !== name && mid !== was && { mid }) };
  };
  const player = {
    get() {
      try {
        const name = localStorage.getItem('arcade:name') || '', pin = localStorage.getItem('arcade:pin') || '';
        return name && /^[0-9]{4}$/.test(pin) ? { name, pin } : null;
      } catch (e) { return null; }
    },
    lastName() { try { return localStorage.getItem('arcade:name') || ''; } catch (e) { return ''; } },
    set(name, pin) { try { localStorage.setItem('arcade:name', name); localStorage.setItem('arcade:pin', pin); localStorage.removeItem('arcade:pin-wrong'); } catch (e) {} keepCookie(); },
    forget() { try { localStorage.removeItem('arcade:pin'); } catch (e) {} keepCookie(); }, // The name stays filled in for next time.
  };
  // The leaderboard server lives on pocketarcade.net (its DNS is on Cloudflare, jurtu.com's is on Wix),
  // so jurtu.com asks it there. Anywhere else (pocketarcade.net itself, or a local test copy) uses /api/ directly.
  const API = /(^|\.)jurtu\.com$/.test(location.hostname) ? 'https://pocketarcade.net' : '';
  // Sends something to the leaderboard. Resolves to { data } or { error, taken, info }. info: the whole answer, if there was one.
  async function api(path, body) {
    try {
      const r = await fetch(API + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
      const data = await r.json().catch(() => null);
      if (!data) return { error: OFFLINE };
      if (!r.ok) return { error: data.error || 'Could not save. Try again.', taken: !!data.taken, info: data };
      return { data };
    } catch (e) { return { error: OFFLINE }; }
  }
  /* ---------- Real games only ----------
     A game asks the leaderboard server for a ticket when it starts, and its score goes there together with that ticket
     (leaderboard/worker.js, "Real games only"). So a score that was typed in by hand doesn't get on a board. "arcade:runs"
     keeps the tickets of scores that may still have to be sent: [{ g: board, s: score, r: ticket, k: sum }, ...], the newest
     last. Without internet there is no ticket, and the server decides what happens with the score. */
  let run = null, runKept = Promise.resolve(); // The game being played: { game, id }, and when the last one's ticket is written down.
  // leaderboard/worker.js and games/wingsuit/board.js do exactly the same.
  function runSum(text) {
    let a = 0x811c9dc5, b = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 0x9e3779b1); b = Math.imul(b ^ c, 0x5f356495); a ^= a >>> 15; b ^= b >>> 13; }
    return (a >>> 0).toString(36) + (b >>> 0).toString(36);
  }
  const runList = () => { try { const l = JSON.parse(localStorage.getItem('arcade:runs')); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  function runStart() {
    run = null;
    if (daily || cardOf(id)?.hasAttribute('data-noboard')) return;
    if (trying) { run = { game: id, id: trying.run, ready: Promise.resolve() }; return; } // It came with the try.
    const mine = run = { game: id, id: '', ready: null };
    // The internet can be slow or gone for a moment: it is asked for again while the game goes on.
    mine.ready = (async () => {
      for (const again of [4000, 15000, 40000, 0]) {
        const { data, error } = await api('/api/run', { game: mine.game });
        if (data && data.run) { mine.id = data.run; return; }
        if (error !== OFFLINE || !again || run !== mine) return;
        await new Promise((r) => setTimeout(r, again));
        if (run !== mine || phase === 'over') return;
      }
    })();
  }
  // The game is over: its ticket now belongs to this score.
  function runEnd(gid, score) {
    const mine = run;
    if (!mine) return;
    const note = () => {
      if (!mine.id) return;
      const list = runList().filter((o) => !(o.g === gid && o.s === score)).concat([{ g: gid, s: score, r: mine.id, k: runSum([mine.id, gid, score].join('|')) }]);
      // Of each board the newest two, and the one of this device's best.
      const best = store.get(gid), here = list.filter((o) => o.g === gid), left = here.slice(-2).concat(here.slice(0, -2).filter((o) => o.s === best));
      try { localStorage.setItem('arcade:runs', JSON.stringify(list.filter((o) => o.g !== gid || left.includes(o)).slice(-90))); } catch (e) {}
    };
    if (mine.id) note(); else runKept = Promise.race([mine.ready, new Promise((r) => setTimeout(r, 4000))]).then(note);
  }
  // What goes along with a score. A game that was over within a moment may still be waiting for its ticket.
  async function runOf(gid, score) {
    await runKept;
    const o = runList().find((x) => x.g === gid && x.s === score);
    return o ? { run: o.r, sum: o.k } : {};
  }
  const HELD = 'Top 10! Jurtu checks this score first. After that it goes on the board.';
  // The name + PIN boxes. submit(name, pin, was) resolves to an error message, or nothing when it worked.
  function nameForm(button, submit) {
    const wrap = document.createElement('div'); wrap.className = 'lbform';
    const row = document.createElement('div'); row.className = 'lbname';
    const name = document.createElement('input');
    name.maxLength = 12; name.placeholder = 'NAME'; name.autocomplete = 'nickname'; name.setAttribute('aria-label', 'Your name for the leaderboard');
    name.value = player.lastName();
    // The PIN box is a plain box drawn as dots (input.pin in css/arcade.css), not a password box. A browser saves what is
    // typed in a password box and can warn later, with jurtu.com's name, that this "password" is weak or was found in a data breach.
    const pin = document.createElement('input');
    pin.className = 'pin'; pin.inputMode = 'numeric'; pin.pattern = '[0-9]*'; pin.maxLength = 4; pin.placeholder = 'PIN'; pin.autocomplete = 'off';
    pin.spellcheck = false; pin.setAttribute('autocapitalize', 'off'); pin.setAttribute('autocorrect', 'off');
    pin.setAttribute('aria-label', 'Your 4-digit PIN');
    const send = document.createElement('button'); send.textContent = button;
    const msg = document.createElement('p'); msg.className = 'lbmsg'; msg.setAttribute('aria-live', 'polite');
    row.append(name, pin, send); wrap.append(row, msg);
    const go = async () => {
      if (send.disabled) return; // Enter twice: the first one is still on its way.
      const n = cleanName(name.value), p = pin.value.trim();
      if (!n) { msg.textContent = 'Type a name first (A-Z, 0-9).'; name.focus(); return; }
      if (!/^[0-9]{4}$/.test(p)) { msg.textContent = 'The PIN is 4 digits.'; pin.focus(); return; }
      send.disabled = true; msg.textContent = 'Saving...';
      const err = await submit(n, p, oldName(name.value));
      if (err && wrap.isConnected) { msg.textContent = err; send.disabled = false; }
    };
    send.addEventListener('click', go);
    [name, pin].forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } }));
    return wrap;
  }
  /* ---------- Profile pics ----------
     Everybody on a leaderboard has one: a round drawing of somebody or something from the games (icons/pics/).
     - A player picks it in the box of js/pics.js, and the server keeps it with the name.
     - Who hasn't picked one gets one of FACES, always the same one for the same name.
     - The golden snake can't be picked. Whoever is number 1 in Snake wears it, on every page, and loses it as soon as
       somebody beats them. Then their own pic is back. js/crown.js knows who that is. */
  const FACES = ['alien', 'shark', 'skier', 'ninja', 'fish', 'melon', 'helmet', 'cube', 'eight', 'golf'];
  const GOLD = 'goldsnake';
  const isGold = (name) => { const A = window.Arcade, c = A && A.champ && A.champ('snake', 10 * 60 * 1000); return !!c && c.name === name; };
  function drawing(pic) {
    const i = new Image(); i.className = 'pic'; i.alt = ''; i.decoding = 'async'; i.src = ROOT + 'icons/pics/' + pic + '.svg';
    return i;
  }
  // The pic of a player. pic: the one they picked, if any.
  function picOf(name, pic) {
    const own = /^[a-z]+$/.test(pic || '') && pic !== GOLD ? pic : FACES[[...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0) % FACES.length];
    const gold = isGold(name), i = drawing(gold ? GOLD : own);
    if (gold) i.classList.add('gold');
    i.dataset.who = name; i.dataset.own = own; // For paintPics().
    return i;
  }
  // Draws the pics on the page again: all of them when the golden snake has moved, or one player's when they picked another one.
  const paintPics = (name, pic) => $$('.pic[data-who]').forEach((i) => { if (!name || i.dataset.who === name) i.replaceWith(picOf(i.dataset.who, name ? pic : i.dataset.own)); });
  // The pic that the player on this device picked, as the server last said. arcade:pic holds it with the name: "OLIVER/snake".
  const myPic = () => { const me = player.get(), [name, pic] = (readText('arcade:pic') || '').split('/'); return me && me.name === name ? pic : ''; };
  function keepPic(name, pic) {
    if ((pic || '') === myPic()) return;
    try { if (pic) localStorage.setItem('arcade:pic', name + '/' + pic); else localStorage.removeItem('arcade:pic'); } catch (e) {}
    paintPics(name, pic); emit('pic', { name, pic });
  }
  // Opens the box to pick one (js/pics.js, which is only fetched when somebody wants it). Without a name the sign-in box comes first.
  let picBox = null;
  function pickPic(more) {
    if (!player.get()) {
      const words = whoNote === WRONG_PIN ? ['Type your PIN again', 'The PIN saved on this device is wrong.'] : ['Pick a name first', 'Your pic goes next to it on every leaderboard.'];
      askSignIn(() => { if (!player.get()) return; if (boards && !boards.hidden) loadTab(); pickPic(more); }, words);
      return;
    }
    if (window.Arcade.pics) { window.Arcade.pics.open(more); return; }
    if (picBox) return; // It is on its way.
    picBox = document.createElement('script'); picBox.src = ROOT + 'js/pics.js' + VERSION;
    picBox.onload = picBox.onerror = () => { picBox.remove(); picBox = null; if (window.Arcade.pics) window.Arcade.pics.open(more); };
    document.head.appendChild(picBox);
  }
  // A button for that. data-rivals: hidden until the server has pics (js/sidebar.js).
  function picButton(cls, words) {
    const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.dataset.rivals = ''; b.textContent = words;
    b.addEventListener('click', () => pickPic());
    return b;
  }
  // Paints a top 10 list into a .lb box.
  function paintBoard(el, title, { scores, total, me }, gid) {
    el.textContent = ''; el.hidden = false;
    const h = document.createElement('h4'); h.textContent = title; el.appendChild(h);
    if (me) {
      const p = document.createElement('p'); p.className = 'lbme';
      p.textContent = 'Your place: #' + me.rank.toLocaleString() + ' of ' + (total || me.rank).toLocaleString() + ' (best ' + fmt(gid, me.score) + ')';
      el.appendChild(p);
    }
    if (!scores.length) { const p = document.createElement('p'); p.textContent = 'No scores yet. Be the first!'; el.appendChild(p); }
    const ol = document.createElement('ol');
    let mine = null;
    scores.forEach((s, i) => {
      const li = document.createElement('li');
      if (me && i + 1 === me.rank) { li.className = 'me'; mine = li; }
      [String(i + 1), s.name, fmt(gid, s.score)].forEach((t) => { const b = document.createElement('span'); b.textContent = t; li.appendChild(b); });
      li.children[1].className = 'lbpic'; li.children[1].prepend(picOf(s.name, s.pic));
      ol.appendChild(li);
    });
    el.appendChild(ol);
    if (mine) ol.scrollTop = mine.offsetTop - ol.clientHeight / 2; // Scroll the list (not the page) to you.
    // Under the list: your own pic, and the way to another one. A guest only sees it on the Leaderboard page: at game over they are asked for a name already.
    const who = player.get();
    if (!who && el !== blist) return;
    const b = picButton('lbface', who ? 'Change pic' : 'Get your own pic');
    if (who) b.prepend(picOf(who.name, myPic()));
    el.appendChild(b);
  }
  function paintOffline(el, title) {
    el.textContent = ''; el.hidden = false;
    const h = document.createElement('h4'); h.textContent = title;
    const p = document.createElement('p'); p.textContent = OFFLINE;
    el.append(h, p);
  }
  // A game's board is its all-time top 10 (each name's best score ever).
  // name: whose place to show (the name saved on this device if not given).
  const boardUrl = (gid, name) => '/api/scores?game=' + gid + '&all=1&name=' + encodeURIComponent(name || (player.get() || {}).name || '');
  // Every fresh answer from a board is passed on to whoever listens with Arcade.on('board'): js/crown.js keeps track of
  // a game's champion with it. saved: it is the answer to a score that was just saved.
  const told = (gid, data, saved) => emit('board', { id: gid, scores: data.scores, me: data.me || null, lost: data.lost || null, saved: !!saved });

  // The box under the game screen at game over.
  const board = {
    el: $('#lb'), ask: 0,
    MIN: { memory: 8, minigolf: 9 }, // Scores below this can't go on the board.
    hide() { this.ask++; this.el.hidden = true; this.el.textContent = ''; },
    title: 'All-time top 10',
    async show(gid, g, score) {
      const ask = ++this.ask, by = player.get(); // by: who played. Another tab can switch player before the board answers.
      this.g = g;
      // A new best goes in the outbox first: if the player starts the next game before the leaderboard has answered,
      // the sync a few seconds later still sends it.
      if (store.get(gid) === score) this.later(gid, g, score);
      const { data, error = OFFLINE } = await api(boardUrl(gid)), ok = !!data && Array.isArray(data.scores);
      // Every real score can be saved, so everyone gets a place. Only save when it beats the name's best ever.
      const beats = (best) => (g.lowerWins ? score < best : score > best);
      const fits = ok && score >= (this.MIN[gid] ?? 1) && (!data.me || beats(data.me.score));
      // The best on this device can be a guest's who played in between, so a score that is not a new best here can still be this player's best.
      const waits = by && (ok ? fits : AGAIN.test(error)) && this.later(gid, g, score, by.name);
      if (ask !== this.ask) return;
      if (!ok) {
        paintOffline(this.el, this.title);
        if (waits) this.el.querySelector('p').textContent = error === OFFLINE ? LATER : BUSY;
        return;
      }
      paintBoard(this.el, this.title, data, gid); told(gid, data);
      if (!fits) { outbox.drop(gid, score); return; }
      const me = by || player.get();
      if (me) this.autoSave(gid, score, me, ask); else this.askName(gid, score, ask);
    },
    // auto: it saves by itself, nobody typed the name just now. A name that was set free is then not taken again with an old PIN.
    async save(gid, score, name, pin, auto, was) {
      const r = await api('/api/scores', { game: gid, name, pin, score, ...await runOf(gid, score), ...was, ...(auto && { auto: 1 }) });
      if (r.error || r.data.all) return r; // all: the answer is already the all-time board.
      // An older copy of the server answers with a weekly board, which the site no longer shows, so ask for the all-time one.
      const all = await api(boardUrl(gid, name));
      return !all.error && Array.isArray(all.data.scores) ? all : r;
    },
    // No internet at game over: with a name on this device, the score waits in the outbox and is sent at the next sync.
    later(gid, g, score, by = (player.get() || {}).name) {
      if (!by || score < (this.MIN[gid] ?? 1)) return false;
      outbox.add({ game: gid, score, lower: !!g.lowerWins, by });
      return true;
    },
    // Signed in on this device: the score saves by itself.
    async autoSave(gid, score, me, ask) {
      const msg = document.createElement('p'); msg.className = 'lbmsg'; msg.textContent = 'Saving as ' + me.name + '...';
      this.el.insertBefore(msg, this.el.querySelector('ol'));
      const g = this.g, { data, error, taken } = await this.save(gid, score, me.name, me.pin, true);
      if (!error || !(taken || AGAIN.test(error))) outbox.drop(gid, score, me.name); else this.later(gid, g, score, me.name);
      if (!error && data.held) { if (ask === this.ask) { paintBoard(this.el, this.title, data, gid); this.held(); } return; }
      if (ask !== this.ask) { if (!error) scoreSaved(gid, me.name, data); return; } // The player is already in the next game.
      if (!error) { paintBoard(this.el, this.title, data, gid); scoreSaved(gid, me.name, data); return; }
      msg.remove();
      if (taken) { wrongPin(me); this.askName(gid, score, ask, WRONG_PIN); return; }
      const p = document.createElement('p'); p.className = 'lbmsg'; p.textContent = error === OFFLINE ? LATER : /wrong PINs/.test(error) ? error + ' Your score is kept.' : AGAIN.test(error) ? BUSY : error;
      this.el.insertBefore(p, this.el.querySelector('ol'));
    },
    // The server could not see that this score comes from a real game, so it waits for the owner.
    held() { const p = document.createElement('p'); p.className = 'lbmsg'; p.textContent = HELD; this.el.insertBefore(p, this.el.querySelector('ol')); },
    askName(gid, score, ask, note) {
      const help = document.createElement('p');
      help.textContent = note || 'Save your score: pick a name and a 4-digit PIN. Already have a name? Type it with your PIN.';
      const form = nameForm('Save', async (name, pin, was) => {
        const { data, error } = await this.save(gid, score, name, pin, false, was);
        if (error) return error;
        name = data.name || name;
        const here = ask === this.ask; // false: the player is already in the next game.
        if (here || !player.get()) { signedIn(name, pin); whoNote = ''; paintWho(); sync(); }
        if (here) paintBoard(this.el, this.title, data, gid);
        if (data.held) { if (here) this.held(); return null; }
        told(gid, data, true);
        emit('saved', { id: gid, me: data.me });
        return null;
      });
      const ol = this.el.querySelector('ol');
      this.el.insertBefore(help, ol); this.el.insertBefore(form, ol);
    },
  };

  /* ---------- Your name, under the Daily Challenge ---------- */
  const who = $('#who');
  let whoLeft = ''; // The name that was just let go of with "Switch player".
  // The PIN on this device is not the name's PIN any more (it was reset and picked again on another device). It is no
  // good any more, so it is forgotten and the player is asked for the new one. Scores that wait stay waiting.
  // arcade:pin-wrong: another page (Wingsuit is one) found that out, and this one says so.
  const WRONG_PIN = 'The PIN saved on this device is wrong. Type it again.';
  let whoNote = ''; try { if (localStorage.getItem('arcade:pin-wrong') && !player.get()) whoNote = WRONG_PIN; } catch (e) {}
  function wrongPin(me) {
    const now = player.get();
    if (now && now.name === me.name && now.pin === me.pin) { player.forget(); try { localStorage.setItem('arcade:pin-wrong', '1'); } catch (e) {} whoNote = WRONG_PIN; paintWho(); }
  }
  let whoShown = '';
  function paintWho() {
    const me = player.get(); whoShown = me ? me.name : '';
    if (!who) return;
    who.textContent = '';
    if (me) {
      const p = document.createElement('p');
      p.append(picOf(me.name, myPic()), 'Playing as ');
      const b = document.createElement('b'); b.textContent = me.name; p.append(b, '. Your scores, badges and levels save by themselves, on every device where you use this name.');
      const change = document.createElement('button'); change.className = 'link'; change.textContent = 'Switch player';
      change.addEventListener('click', () => {
        const now = player.get(); // Another tab can have switched player since this was painted.
        if (now && now.name === me.name) { leave(me); whoNote = ''; whoLeft = me.name; }
        paintWho(); paintDaily();
      });
      who.append(p, picButton('link', 'Change pic'), change);
      if (whoNote) { const n = document.createElement('p'); n.className = 'lbmsg'; n.textContent = whoNote; who.appendChild(n); }
      return;
    }
    const tag = document.createElement('p'); tag.className = 'dtag'; tag.textContent = 'YOUR LEADERBOARD NAME';
    const help = document.createElement('p'); help.className = 'whohelp';
    help.textContent = 'New name? Make up any 4-digit PIN and remember it. On another phone or computer, type the same name and PIN to get your scores, badges and levels there too.';
    const form = nameForm('Save name', async (name, pin, was) => {
      const { error } = await signIn(name, pin, was);
      return error || null;
    });
    who.append(tag);
    if (whoLeft) {
      const n = document.createElement('p'); n.className = 'lbmsg';
      n.textContent = whoLeft + '\'s scores, badges and levels are kept with that name and its PIN. A new name starts from zero.';
      who.append(n);
    }
    if (whoNote) { const n = document.createElement('p'); n.className = 'lbmsg'; n.textContent = whoNote; who.append(n); }
    who.append(form, help);
  }
  const welcomeBack = (name) => 'Welcome back, ' + name + '! Your scores, badges and levels from your other devices are on their way.';
  // Signs in with a leaderboard name and PIN: a new name is claimed, a taken one needs its PIN (POST /api/name).
  // Used by the box under the Daily Challenge and by the "Don't forget to sign in" popup.
  async function signIn(name, pin, was) {
    const { data, error } = await api('/api/name', { name, pin, ...was });
    if (error) return { error };
    signedIn(data.name, pin); whoLeft = '';
    if (!player.get()) return { error: 'Your name could not be kept in this browser: its storage is full or blocked.' };
    whoNote = data.created ? 'Name saved! Remember your PIN for your other devices.' : welcomeBack(data.name);
    paintWho(); sync();
    return { data };
  }

  /* ---------- Staying signed in ----------
     The name and PIN are kept in this browser (player, above). Safari on iPhones, iPads and Macs throws that away when somebody
     has not been here for a week, and the jurtu icon on an iPhone's home screen starts without it. A cookie from our own server
     is not thrown away. So the name and PIN are in one of those too, locked ("Staying signed in" in leaderboard/worker.js), and a
     browser that has nobody's name any more gets them back from there. games/wingsuit/board.js does the same on its own page.
     "arcade:cookie-of" says whose that cookie is: NAME@when. @when is nobody's, ?@when is when the server couldn't say.
     If anything goes wrong here, it is as if there was no cookie. It never signs anybody out. */
  const COOKIE_OF = 'arcade:cookie-of';
  let cookieWork = Promise.resolve(); // One at a time, so the last change wins.
  // Makes the cookie say the same as this browser: after every change, and at the start of every page (start: true).
  function keepCookie(start) { cookieWork = cookieWork.then(() => checkCookie(start)).catch(() => {}); }
  async function checkCookie(start) {
    const me = player.get(), [whose, when] = (readText(COOKIE_OF) || '?@0').split('@'), ago = Math.abs(Date.now() - when);
    if (whose === (me ? me.name : '') && (!me || ago < 864e5)) return; // It does. A player's cookie is renewed once a day, so it lasts.
    if (whose === '?' && start && ago < 36e5) return; // The server isn't there: not again at every page.
    const lost = !me && !player.lastName(); // Nobody has signed in here yet, or the browser forgot who did: the cookie knows.
    // From this site itself, not from API: a browser doesn't keep another site's cookie.
    const r = await fetch('/api/me', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(me || (lost ? {} : { out: true })), keepalive: true });
    const data = await r.json().catch(() => null), ok = !!data && data.ok === true;
    try { localStorage.setItem(COOKIE_OF, (ok ? data.name || '' : '?') + '@' + Date.now()); } catch (e) {}
    if (!ok || !lost || !data.name || player.lastName()) return; // The last one: they typed a name while this was on its way.
    signedIn(data.name, data.pin); whoNote = welcomeBack(data.name); paintWho(); emit('back'); sync();
  }

  /* ---------- "Don't forget to sign in" popup ---------- */
  // Opening the front page without a leaderboard name asks once per visit: sign in with a name and PIN, or play as a guest.
  // It waits for Google's cookie message (visitors in Europe), and stays away from links straight into a game, a challenge, the Daily or a board.
  const ASKED = 'arcade:signin-asked';
  const BOXES = '#signin-pop, #pic-pop'; // The boxes that can be open over a game: this one, and the one to pick a pic (js/pics.js).
  let asked = false; // For a browser that keeps nothing (cookies off): otherwise it would ask before every Play again.
  // then: what to do once the box is gone (the next game, when "Play again" brought the box up). Answers true if the box opened.
  // words: the player tapped something that needs a name. These are its two lines then, and it comes however often it was here.
  function askSignIn(then, words) {
    if ((asked && !words) || player.get() || $('#signin-pop')) return false;
    asked = true;
    try { if (!words && sessionStorage.getItem(ASKED)) return false; sessionStorage.setItem(ASKED, '1'); } catch (e) {}
    const pop = document.createElement('div'); pop.id = 'signin-pop'; pop.className = 'signin-pop';
    pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-modal', 'true'); pop.setAttribute('aria-labelledby', 'signin-title');
    pop.innerHTML =
      '<form class="sbox" novalidate>' +
      '<div class="sicon" aria-hidden="true">👋</div>' +
      '<h2 id="signin-title">Don’t forget to sign in</h2>' +
      '<p class="slead">Save your scores, badges and levels on every device, and get your name on the leaderboard.</p>' +
      '<div class="snew"><p><b>New here?</b> Pick any name and make up a 4-digit PIN. That creates your account, no email needed.</p>' +
      '<p><b>Played before?</b> Type the same name and PIN.</p></div>' +
      '<label class="sfield"><span>Name</span><input name="name" maxlength="12" autocomplete="nickname" autocapitalize="characters" spellcheck="false" placeholder="e.g. OLIVER"></label>' +
      '<label class="sfield"><span>4-digit PIN</span><input class="pin" name="pin" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="••••"></label>' +
      '<p class="smsg" aria-live="polite"></p>' +
      '<button class="sgo" type="submit">Sign in or create account</button>' +
      '<div class="sor"><span>or</span></div>' +
      '<button class="sguest" type="button">Just play as a guest</button>' +
      '<p class="snote">As a guest, your scores are saved on this device only.</p>' +
      '</form>';
    if (words) [pop.querySelector('h2').textContent, pop.querySelector('.slead').textContent] = words;
    const form = pop.querySelector('form'), name = form.elements.name, pin = form.elements.pin;
    const msg = pop.querySelector('.smsg'), go = pop.querySelector('.sgo');
    name.value = player.lastName();
    let closed = false;
    const close = () => {
      if (closed) return; closed = true;
      pop.classList.add('out'); document.removeEventListener('keydown', esc); setTimeout(() => { pop.remove(); if (then) then(); }, 180);
    };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc);
    pop.querySelector('.sguest').addEventListener('click', close);
    pop.addEventListener('click', (e) => { if (e.target === pop) close(); }); // A tap beside the box is "play as a guest" too.
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const n = cleanName(name.value), p = pin.value.trim();
      if (!n) { msg.textContent = 'Type a name first (A-Z, 0-9).'; name.focus(); return; }
      if (!/^[0-9]{4}$/.test(p)) { msg.textContent = 'The PIN is 4 digits.'; pin.focus(); return; }
      go.disabled = true; go.textContent = 'Signing in…'; msg.textContent = '';
      const { data, error } = await signIn(n, p, oldName(name.value));
      if (error) { msg.textContent = error; go.disabled = false; go.textContent = 'Sign in or create account'; return; }
      form.classList.add('done');
      form.innerHTML = '<div class="sicon" aria-hidden="true">🎉</div><h2></h2><p class="slead"></p>';
      form.querySelector('h2').textContent = (data.created ? 'Welcome, ' : 'Welcome back, ') + data.name + '!';
      form.querySelector('.slead').textContent = data.created ? 'You’re signed in. Remember your PIN for your other devices.' : 'You’re signed in. Your scores, badges and levels are on their way.';
      setTimeout(close, 1800);
    });
    document.body.appendChild(pop);
    // Over a game on a phone the keyboard stays down until a box is tapped, so "Just play as a guest" is not hidden behind it.
    if (!then || !matchMedia('(pointer: coarse)').matches) (name.value ? pin : name).focus({ preventScroll: true });
    return true;
  }
  // The sign-in box waits until the visitor has played one game on the front page. A first visit in Europe then gets one box
  // (Google's cookie message for the ads), not two in a row, and the visitor has seen the site before being asked for a name.
  // It comes up at the first "Play again" (the next game starts when the box is gone), or back on the front page if the
  // visitor closes the game instead. Once per visit either way.
  let signInWaits = false;
  function maybeAskSignIn() {
    if (PAGE || !$('#home') || player.get()) return;
    const q = new URLSearchParams(location.search);
    if (['play', 'daily', 'board', 'beat', 'profile'].some((k) => q.has(k))) return;
    signInWaits = true;
  }
  // Not on top of Google's cookie message (visitors in Europe) while it is still open: then the next game asks.
  const cookieBoxOpen = () => !!$('.fc-consent-root');
  function askSignInAfterGame() {
    if (!signInWaits) return;
    const ask = openAsk; // Not over a game that was picked in the meantime and is still loading, or over the private chat (js/talk.js).
    setTimeout(() => { if (ask === openAsk && !home.hidden && !cookieBoxOpen() && !document.documentElement.classList.contains('talk-open')) askSignIn(); }, 700);
  }
  // "Play again" on the Game Over box.
  function playAgain() {
    const which = game;
    // Only start the next game if the player is still on this game's Game Over box when the sign-in box goes away.
    if (signInWaits && !cookieBoxOpen() && askSignIn(() => { if (phase === 'over' && game === which && !screen.hidden) againWithAd(); })) return;
    againWithAd();
  }

  /* ---------- Your scores on every device ---------- */
  // Best scores (localStorage "arcade:<board>"), the streak and badges ("arcade:progress", js/progress.js) and the Fishing
  // book ("arcade:fishbook") are kept on each device. With a leaderboard name they are also kept with the name on the server
  // (POST /api/profile in leaderboard/worker.js), so they follow the player to every phone and computer.
  // How far the player got inside Flip Rider, Stick Swing, Hot Dog Rush, Tower Defense, Fishing and Bottle Flip goes along too (see SAVES).
  // sync() gets the server's copy, merges it with this device's (the better best score, the longer streak, every badge),
  // and saves the result on both sides. It runs on page load, after typing a name and PIN, and a few seconds after a game.
  // "arcade:synced-as" remembers whose scores this device holds. "Switch player" puts them away under that name and empties
  // the device at once (leave()). Someone who signs in while the device still holds another player's scores (that player's
  // PIN was wrong) gets a clean device too, instead of mixing the two.
  // Scores that couldn't go on the leaderboard because the internet was down wait in "arcade:outbox" and are sent at the next sync.
  // Endless Ski outfits unlock from the best Ski score, so they come along by themselves.
  const LATER = 'No internet right now. Your score will go on the leaderboard when you\'re back online.';
  const BUSY = 'The leaderboard is busy. Your score is kept and goes up the next time you play.';
  const LOWER = ['memory', 'minigolf', 'lights', 'gp']; // Fewer is better. The Apex GP tracks are read from its card, and the server sends its own list too.
  const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const readJSON = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } };
  const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  // Every best score a device can have: each game card, each Apex GP track and the Rhythm Jumper levels.
  function scoreKeys() {
    const keys = new Set();
    for (let i = 1; i <= 15; i++) keys.add('rhythm-' + i);
    $c('.menu [data-best]').forEach((el) => keys.add(el.dataset.best));
    $c('.menu [data-boards]').forEach((el) => el.dataset.boards.split(',').forEach((b) => keys.add(b.split(':')[0])));
    return [...keys];
  }
  function lowerSet(extra) {
    const low = new Set(LOWER.concat(Array.isArray(extra) ? extra : []));
    $c('.menu [data-boards][data-boardfmt="time"]').forEach((el) => el.dataset.boards.split(',').forEach((b) => low.add(b.split(':')[0])));
    return low;
  }
  // This device's copy.
  const collect = truly(() => {
    const best = {};
    scoreKeys().forEach((k) => { const v = store.get(k); if (v !== null) best[k] = v; });
    const fish = readJSON('arcade:fishbook', []);
    return { best, progress: readJSON('arcade:progress', {}), fish: Array.isArray(fish) ? fish : [] };
  });
  function mergeBest(a, b, low) {
    const out = Object.assign({}, isObj(a) ? a : {});
    for (const [k, v] of Object.entries(isObj(b) ? b : {})) {
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      if (out[k] === undefined || (low.has(k) ? v < out[k] : v > out[k])) out[k] = v;
    }
    return out;
  }
  // Two copies of js/progress.js's saved progress. Counters take the bigger number, so nothing is ever counted twice.
  function mergeProgress(a, b, now = Date.now()) {
    a = isObj(a) ? a : {}; b = isObj(b) ? b : {};
    const out = Object.assign({}, b, a);
    const sa = isObj(a.streak) ? a.streak : {}, sb = isObj(b.streak) ? b.streak : {};
    // A day after tomorrow comes from a device whose clock was wrong: it would win over every real day until then.
    const max = localDay(new Date(now + 864e5)), real = (d) => (String(d || '') <= max ? String(d || '') : '');
    const la = real(sa.last), lb = real(sb.last);
    const s = la > lb ? sa : lb > la ? sb : num(sa.n) >= num(sb.n) ? sa : sb; // The streak that was played most recently.
    // A streak that runs right into the newer one is the same streak: 30 days on the phone up to yesterday and 1 day here today make 31.
    const o = s === sa ? sb : sa, dayNo = (d) => Math.round(Date.parse(String(d) + 'T12:00:00Z') / 864e5), gap = dayNo(real(s.last)) - dayNo(real(o.last));
    const n = gap >= 0 && gap <= num(s.n) ? Math.max(num(s.n), num(o.n) + gap) : num(s.n);
    out.streak = { n, best: Math.max(num(sa.best), num(sb.best), n), last: real(s.last) };
    ['total', 'bests', 'words', 'saved', 'sent', 'beat'].forEach((k) => { out[k] = Math.max(num(a[k]), num(b[k])); });
    const most = (x, y) => { const o = {}; [x, y].forEach((m) => { if (isObj(m)) for (const [k, v] of Object.entries(m)) o[k] = Math.max(o[k] || 0, num(v)); }); return o; };
    out.played = most(a.played, b.played);
    out.flags = Object.assign({}, isObj(b.flags) ? b.flags : {}, isObj(a.flags) ? a.flags : {});
    out.badges = {}; // Each badge keeps the day it was first earned.
    [a.badges, b.badges].forEach((m) => { if (isObj(m)) for (const [k, v] of Object.entries(m)) { const t = num(v); if (t && (!out.badges[k] || t < out.badges[k])) out.badges[k] = t; } });
    const days = new Set([].concat(Array.isArray(a.dailyDays) ? a.dailyDays : [], Array.isArray(b.dailyDays) ? b.dailyDays : []).map(String));
    out.dailyDays = [...days].sort().slice(-400);
    const ladder = new Set([].concat(Array.isArray(a.ladderDays) ? a.ladderDays : [], Array.isArray(b.ladderDays) ? b.ladderDays : []).map(String));
    out.ladderDays = [...ladder].sort().slice(-400);
    return out;
  }
  // A copy as text, the same text for the same copy: the order in which things were saved doesn't count.
  const sorted = (d) => JSON.stringify(d, (k, v) => (isObj(v) ? Object.fromEntries(Object.entries(v).sort((a, b) => (a[0] < b[0] ? -1 : 1))) : v));
  const plain = (d) => sorted({ ...d, fish: [...(Array.isArray(d.fish) ? d.fish : [])].sort() });
  const merge = (a, b, low, now) => ({
    best: mergeBest(a.best, b.best, low),
    progress: mergeProgress(a.progress, b.progress, now),
    fish: [...new Set([].concat(a.fish || [], b.fish || []).filter((f) => typeof f === 'string'))],
  });
  // Puts a copy on this device. swap: it's another player's, so scores this device has that the copy doesn't are removed.
  const writeLocal = truly((d, swap) => {
    scoreKeys().forEach((k) => {
      if (d.best[k] !== undefined) store.set(k, d.best[k]);
      else if (swap) { try { localStorage.removeItem('arcade:' + k); } catch (e) {} }
    });
    writeJSON('arcade:progress', d.progress);
    writeJSON('arcade:fishbook', d.fish);
    if (swap) { try { localStorage.removeItem('wingsuit.highScore.v1'); } catch (e) {} } // Wingsuit's own copy of its best score.
  });
  /* ----- How far you got inside a game -----
     In these games the player gets further and further (levels, coins, a shop), so the game's own save goes along with the name
     as well: `saves` in the copy on the server, one save per game.
     both(first, second) makes one save out of two. It must not matter which one arrived last: answers can come late, two tabs
     can sync at once and a phone can fall asleep half way. So the save that is further always wins, by numbers that only go up
     while somebody plays: far() lists them, the first one that differs decides. It is never the time on a clock, which can be
     wrong. Money is never added up or mixed: it comes from one of the two, together with what was bought with it. And buying
     something counts as further, so coins that were spent on the phone are spent on the computer too.
     "arcade:saves-seen" keeps the save that this device and the server had in common last. It is only used when two saves are
     equally far (say, another bike was picked: the side that changed goes first), and to know if something has to go up.
     A new game: add it here, list its key in OWN_SAVES, and let the game read its save again when 'saves' comes. Its save must
     say how far it is, also after "start over" (see starts), and stay small (these six are about 7,300 letters together):
     the server takes at most 20,000 for everything of a name. ok(): is it a save at all? */
  const COPY_MOST = 19000;
  const least = (x, y) => (num(x) > 0 && !(num(y) > 0 && num(y) < num(x)) ? num(x) : num(y)); // The shorter time. 0 is no time.
  const total = (v) => (typeof v === 'number' ? num(v) : v && typeof v === 'object' ? Object.values(v).reduce((a, x) => a + total(x), 0) : 0); // Every number in it.
  const further = (a, b, far) => { const x = far(a), y = far(b), i = x.findIndex((v, n) => v !== y[n]); return i >= 0 && y[i] > x[i] ? b : a; };
  // All the coins somebody ever got in Flip Rider: what is left, the bikes and the steps of the upgrades (the prices in js/games/fliprider.js).
  // A save from before the garage has no list of bikes: then the game gives the ones that were open for that many stars.
  const riderWorth = (s) => {
    const stars = Object.values(s.lv).reduce((a, v) => a + num(v && v.st), 0), own = Array.isArray(s.own) ? s.own : [stars >= 15 ? 1 : 0, stars >= 35 ? 3 : 0];
    return num(s.coins) + own.reduce((a, b) => a + num([0, 250, 600, 1100, 1800][b]), 0) + Object.values(isObj(s.up) ? s.up : {}).flat().reduce((a, n) => a + num([0, 40, 130, 290, 540][n]), 0);
  };
  const SAVES = {
    // The best of every level from both, and the garage (coins, bikes, upgrades) of the one that has earned the most, then spent the most.
    fliprider: { key: 'arcade:fliprider-levels', ok: (s) => isObj(s.lv), both(first, second) {
      const lv = {};
      for (const [i, v] of [first, second].flatMap((s) => Object.entries(s.lv))) {
        if (!isObj(v)) continue;
        const o = lv[i] || {};
        lv[i] = { t: least(o.t, v.t), pts: Math.max(num(o.pts), num(v.pts)), st: Math.max(num(o.st), num(v.st)), ch: num(o.ch) | num(v.ch) };
      }
      return { ...further(first, second, (s) => [riderWorth(s), -num(s.coins)]), lv };
    } },
    // There is nothing to spend: every open level and the best time of each.
    stickswing: { key: 'arcade:stickswing-levels', ok: (s) => isObj(s.best) || num(s.open) > 0, both(first, second) {
      const best = {};
      for (const [i, t] of [first, second].flatMap((s) => Object.entries(isObj(s.best) ? s.best : {}))) if (num(t) > 0) best[i] = least(best[i], t);
      return { ...further(first, second, (s) => [num(s.open)]), best };
    } },
    // Nothing to spend here either: every open level, and the bottle caps found on both devices.
    bottleflip: { key: 'arcade:bottleflip-save', ok: (s) => isObj(s.caps) || num(s.open) > 0, both(first, second) {
      const caps = {}, most = (k) => Math.max(num(first[k]), num(second[k]));
      for (const [i, m] of [first, second].flatMap((s) => Object.entries(isObj(s.caps) ? s.caps : {}))) caps[i] = num(caps[i]) | num(m);
      return { ...further(first, second, (s) => [num(s.open), total(s.caps)]), open: most('open'), seen: most('seen'), caps };
    } },
    // One stand, whole. starts: how many times the player started over from day 1. A new start wins from the old stand, except on
    // a device that this name is new on (met: false): there it can be the count of somebody else who played as a guest.
    hotdog: { key: 'arcade:hotdog:save', ok: (s) => num(s.day) > 0, both(first, second, met) {
      const s = further(first, second, (s) => [met ? num(s.starts) : 0, num(s.served), total([s.own, s.up, s.ups]), total(s.days) || num(s.day), num(s.money)]);
      const starts = Math.max(num(first.starts), num(second.starts));
      return num(s.starts) < starts ? { ...s, starts } : s;
    } },
    // Fishing's adventure. Nothing in it is ever spent, so of every fish, mission and list it is the most of both. How it looks (the
    // place, the bait and the aquarium) comes from the one that changed it most often (u). What the letters mean: js/games/fishing.js.
    fishing: { key: 'arcade:fishing-save', ok: (s) => isObj(s.f) && isObj(s.m), both(first, second) {
      const all = [first, second], f = {}, m = {}, both = (k) => [...new Set(all.flatMap((s) => (Array.isArray(s[k]) ? s[k] : [])))];
      for (const [id, v] of all.flatMap((s) => Object.entries(s.f))) if (Array.isArray(v)) { const o = f[id] || [0, 0, 0]; f[id] = [Math.max(o[0], num(v[0])), Math.max(o[1], num(v[1])), least(o[2], v[2])]; }
      for (const [k, v] of all.flatMap((s) => Object.entries(s.m))) m[k] = Math.max(num(m[k]), num(v));
      return { ...further(first, second, (s) => [num(s.u)]), f, m, d: both('d'), n: both('n'), seen: both('seen'), r: Math.max(num(first.r), num(second.r)), rd: all.map((s) => String(s.rd || '')).sort()[1] };
    } },
    // The most stars of every challenge from both.
    tower: { key: 'arcade:tower-save', ok: (s) => isObj(s.stars), both(first, second) {
      const stars = {};
      for (const [c, n] of [first, second].flatMap((s) => Object.entries(s.stars))) if (num(n) > 0) stars[c] = Math.max(num(stars[c]), num(n));
      return { stars };
    } },
  };
  const SEEN = 'arcade:saves-seen'; // { by: name, at: { game: save as text } }
  // who: '' for the saves in use now, '@<name>' for the ones that wait for that player (see putAway()).
  const seenSaves = (who, name) => { const s = readJSON(SEEN + who, null); return isObj(s) && s.by === name && isObj(s.at) ? s.at : {}; };
  const saveOf = truly((g, who = '') => { const s = readJSON(SAVES[g].key + who, null); return isObj(s) && SAVES[g].ok(s) ? s : null; });
  // Puts this device's saves and the server's together, here, and answers what the server should have.
  const mergeSaves = truly((server, who, name) => {
    const out = isObj(server) ? { ...server } : {}, seen = { ...seenSaves(who, name) }, fresh = [];
    for (const [g, k] of Object.entries(SAVES)) {
      const here = saveOf(g, who), there = isObj(out[g]) && k.ok(out[g]) ? out[g] : null;
      delete out[g];
      if (!here && !there) continue;
      const h = here && sorted(here), t = there && sorted(there), met = !!seen[g];
      const s = out[g] = !there || h === t ? here : !here || seen[g] === h ? k.both(there, here || there, met) : k.both(here, there, met);
      if (sorted(s) !== h) try { localStorage.setItem(k.key + who, JSON.stringify(s)); fresh.push(g); } catch (e) {} // Full: this device keeps its own.
      if (there) seen[g] = t;
    }
    writeJSON(SEEN + who, { by: name, at: seen });
    if (fresh.length && !who && !coach) emit('saves', fresh); // A game that is open reads it again. In a practice round it does that at the end.
    return out;
  });
  // The server has these saves now.
  function savesUp(saves, name) {
    const who = (player.get() || {}).name === name ? '' : '@' + name, at = { ...seenSaves(who, name) };
    for (const g of Object.keys(SAVES)) if (saves && saves[g]) at[g] = sorted(saves[g]);
    writeJSON(SEEN + who, { by: name, at });
  }
  // Is there something in a save that the server doesn't have yet?
  function savesWait() {
    const me = player.get(), seen = me && seenSaves('', me.name);
    return !!me && Object.keys(SAVES).some((g) => { const s = saveOf(g); return s && sorted(s) !== seen[g]; });
  }
  const outbox = {
    load() { const l = readJSON('arcade:outbox', []); return Array.isArray(l) ? l : []; },
    // Keeps only the best waiting score for each board and name, and at most 150 (one name can have a best on every board). by: whose score it is (older entries don't say).
    add(s) {
      const list = this.load(), same = list.find((o) => o.game === s.game && (o.by || s.by) === s.by);
      if (same && (s.lower ? same.score <= s.score : same.score >= s.score)) return;
      writeJSON('arcade:outbox', list.filter((o) => o !== same).concat([s]).slice(-150));
    },
    // The leaderboard has this score (or doesn't want it): it no longer has to wait.
    drop(gid, score, me = (player.get() || {}).name) {
      const list = this.load(), left = list.filter((o) => !(o.game === gid && o.score === score && (!o.by || o.by === me)));
      if (left.length < list.length) writeJSON('arcade:outbox', left);
    },
  };
  // This player's score went on the board. js/progress.js gives the badges for it, but only to the player who is here. For one
  // who left ("Switch player") it is written down with the things that were put away: they get the badges when they are back.
  function scoreSaved(gid, name, data) {
    const here = (player.get() || {}).name === name, place = data.me;
    told(gid, here ? data : { scores: data.scores }, here);
    if (here) { emit('saved', { id: gid, me: place }); return; }
    const kept = readJSON('arcade:kept@' + name, null);
    if (!isObj(kept)) return;
    const p = isObj(kept.progress) ? kept.progress : {}, flags = isObj(p.flags) ? p.flags : {};
    if (place && place.rank <= 10) flags.top10 = true;
    if (place && place.rank === 1) flags.number1 = true;
    writeJSON('arcade:kept@' + name, { ...kept, progress: { ...p, flags, saved: num(p.saved) + 1 } });
  }
  // Answers false when the PIN is wrong. It stops right there: with that PIN the rest would be refused too.
  async function sendOutbox(me) {
    const list = outbox.load();
    if (!list.length) return true;
    const left = [];
    let bad = false;
    for (const s of list) {
      if (bad || (s.by && s.by !== me.name)) { left.push(s); continue; } // Another player's, on a shared device: it waits until they are back.
      // A score from an old Daily Challenge (from before the daily became Word Ladder) goes on the game's own board.
      const { data, error, taken } = await api('/api/scores', { game: s.game, name: me.name, pin: me.pin, score: s.score, ...await runOf(s.game, s.score), auto: 1 });
      if (taken) bad = true;
      if (error && (taken || AGAIN.test(error))) left.push(s); // Try again next time. Anything else (a refused score) is dropped.
      else if (!error && !data.held && Array.isArray(data.scores)) { scoreSaved(s.game, me.name, data); }
    }
    const added = outbox.load().filter((o) => !list.some((s) => s.game === o.game && s.score === o.score && s.by === o.by));
    writeJSON('arcade:outbox', left.concat(added).slice(-150));
    return !bad;
  }
  // Each name on a shared device has its own of these: how far they are in a game (SAVES sends five of them to the player's
  // other devices, the rest stays here), today's ladder, Wingsuit's records and the bests that have no leaderboard. While a
  // player is away theirs wait under <key>@<name> (empty: that player had none).
  const OWN_SAVES = ['arcade:fliprider-levels', 'arcade:ladder-days', 'arcade:ladder', 'wingsuit.flightRecords.v1', 'arcade:rhythm-save', 'territory:save',
    'arcade:towergrind', 'arcade:towergrindwave', 'arcade:slicerelax', 'arcade:lights-fast', 'arcade:ski-outfit', 'dunkduel-save', 'jgt3.driver.v1', 'arcade:stickswing-levels', 'arcade:hotdog:save', 'arcade:tower-save', 'arcade:fishing-save', 'arcade:bottleflip-save', SEEN,
    'arcade:talk']; // The last one is the key to this player's private chats with the owner (js/talk.js): the next player on a shared computer must not see them.
  // Flip Rider's ghosts (your best run of a level, one key per level) go along with its levels, and so do Jurtu GT3's best laps
  // and ghosts (one key per car and circuit). who: '' for the ones in use now, '@<name>' for the ones that wait for that player.
  const ghosts = (who) => { try { return Object.keys(localStorage).filter((k) => /^(arcade:fliprider-ghost-\d+|jgt3Records\.[^@]+|jurtuGT3SoloPose[^@]*)(@|$)/.test(k) && k.replace(/^[^@]*/, '') === who); } catch (e) { return []; } };
  // Gives a save another key. The old one goes first, so it also works when the browser's storage is nearly full.
  function move(from, to) {
    const v = localStorage.getItem(from); localStorage.removeItem(from);
    try { localStorage.setItem(to, v || ''); } catch (e) { if (v !== null) localStorage.setItem(from, v); throw e; }
  }
  const readText = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  // arcade:kept@<name>: the scores, streak and badges of a player who left, until they are saved with that name (they may have left without internet).
  // Everything on this device goes away under that name, and the device is empty. leaving: this player was playing until now.
  // Answers null, or the copy when the browser's storage is so full that it could not be kept (then the device isn't emptied).
  function putAway(name, leaving) {
    const key = 'arcade:kept@' + name, old = readJSON(key, null), now = collect();
    const copy = !isObj(old) ? now : leaving ? merge(now, old, lowerSet(), Date.now()) : old;
    const put = () => { try { localStorage.setItem(key, JSON.stringify(copy)); return true; } catch (e) { return false; } };
    let ok = copy === old || put();
    if (!ok) { writeLocal(NOTHING, true); ok = put(); if (!ok) writeLocal(now); } // Full: make room first.
    let first = false; try { first = localStorage.getItem(OWN_SAVES[0] + '@' + name) === null; } catch (e) {}
    if (first) ghosts('').forEach((k) => { try { move(k, k + '@' + name); } catch (e) {} });
    OWN_SAVES.forEach((k) => { try {
      if (localStorage.getItem(k + '@' + name) !== null) return; // Put away already: what is here now is somebody else's.
      move(k, k + '@' + name);
    } catch (e) {} });
    if (ok) clearDevice();
    try { if (localStorage.getItem('arcade:talk') === null && localStorage.getItem('arcade:talk@')) move('arcade:talk@', 'arcade:talk'); } catch (e) {} // A guest's chats (see takeOut()).
    emit('own');
    return ok ? null : copy;
  }
  function takeOut(name) {
    let moved = false, away = false; try { away = localStorage.getItem(OWN_SAVES[0] + '@' + name) !== null; } catch (e) {}
    if (away) {
      ghosts('').forEach((k) => { try { localStorage.removeItem(k); } catch (e) {} }); // A guest's.
      ghosts('@' + name).forEach((k) => { try { move(k, k.split('@')[0]); } catch (e) {} });
    }
    OWN_SAVES.forEach((k) => { try {
      const was = localStorage.getItem(k + '@' + name);
      if (was === null) return;
      if (k === 'arcade:talk') { // The key to a guest's chats is not a game save: without it nobody could ever read the answers.
        if (!was) { localStorage.removeItem(k + '@' + name); return; } // This name had no chats: the guest's go along, as with a new name.
        if (localStorage.getItem(k)) move(k, k + '@'); // It has its own: the guest's wait until "Switch player" (putAway()).
      }
      localStorage.removeItem(k); // What is here now is a guest's.
      if (was) move(k + '@' + name, k); else localStorage.removeItem(k + '@' + name);
      moved = true;
    } catch (e) {} });
    if (moved) emit('own'); // Rhythm Jumper and Territory.io keep theirs in memory: they read it again.
  }
  // At once when a name signs in, not when the sync has answered: a game that is opened in between would start empty, and
  // then save that over the player's own levels and coins.
  function swapSaves(name) {
    const owner = readText('arcade:synced-as');
    if (owner && owner !== name) putAway(owner);
    takeOut(name);
  }
  // "Switch player": this player's things are put away and the device is empty at once, so the next player starts clean.
  // The last sync saves what was put away. Without internet, or when the page is closed, it stays put away until they are back.
  // arcade:left: who left last, and when.
  function leave(me) {
    const owner = readText('arcade:synced-as');
    if (owner && owner !== me.name) putAway(owner); // The device still holds somebody else's.
    player.forget(); try { localStorage.setItem('arcade:left', me.name + '@' + Date.now()); } catch (e) {}
    const copy = putAway(me.name, true), last = sync(me, copy);
    // copy: only when the storage was full, so nothing could be put away. Then the device is emptied when the server has it all,
    // except for what a guest has played better since.
    if (copy) last.then((saved) => {
      if (!saved || player.get()) return;
      const { best } = collect();
      for (const k in best) if (best[k] === copy.best[k]) delete best[k];
      clearDevice(); writeLocal({ ...NOTHING, best }); paintBests();
    });
  }
  // This player plays here from now on.
  function signedIn(name, pin) {
    const now = player.get(); // Somebody else, who signed in in another tab.
    if (now && now.name !== name) leave(now);
    player.set(name, pin); swapSaves(name);
  }
  const NOTHING = { best: {}, progress: {}, fish: [] };
  function clearDevice() {
    writeLocal(NOTHING, true);
    try { localStorage.removeItem('arcade:synced-as'); } catch (e) {}
    paintBests(); emit('synced');
  }
  function paintBests() {
    $$('[data-best]').forEach((el) => { el.textContent = fmtBest(el.dataset.best); });
    if (game && !screen.hidden) paintBest(game.boardId || id);
  }
  // The boards that take scores: every game card's, or its tracks'.
  const boardIds = () => new Set([...$c('.menu [data-game]:not([data-noboard])')].flatMap((c) => (c.dataset.boards ? c.dataset.boards.split(',').map((b) => b.split(':')[0]) : [c.dataset.game])));
  // Answers true when everything on this device is saved with the name.
  // copy: the things of a player who is leaving, if they could not be kept on the device (putAway()).
  async function syncOnce(me, copy) {
    if (!me) return false;
    if (!await sendOutbox(me)) { wrongPin(me); return false; }
    const { data, error, taken } = await api('/api/profile', { name: me.name, pin: me.pin });
    if (taken) wrongPin(me);
    if (error || !data || !data.ok) return false; // Offline, or the wrong PIN.
    if (data.pic !== undefined && (player.get() || {}).name === me.name) keepPic(me.name, data.pic);
    const low = lowerSet(data.lower), saved = isObj(data.data) ? data.data : {};
    const server = { best: mergeBest(saved.best, data.best, low), progress: saved.progress, fish: Array.isArray(saved.fish) ? saved.fish : [] };
    const owner = readText('arcade:synced-as'), swap = !!owner && owner !== me.name;
    // A streak from after tomorrow: either that day is wrong, or the clock of this device is behind. The web server knows the time.
    let time = Date.now();
    const lastDay = (c) => String((isObj(c.progress) && isObj(c.progress.streak) && c.progress.streak.last) || '');
    if ([saved, collect()].some((c) => lastDay(c) > localDay(new Date(time + 864e5)))) {
      try { time = Date.parse((await fetch(ROOT + 'version.json', { method: 'HEAD', cache: 'no-store' })).headers.get('date')) || time; } catch (e) {}
    }
    // From here to writeLocal nothing waits, so a game can't save something in between that gets lost.
    const before = JSON.stringify(collect());
    // here: false when this player left. Then only what was put away is theirs: the device is the next player's.
    const here = (player.get() || {}).name === me.name, keptKey = 'arcade:kept@' + me.name, keptText = readText(keptKey), kept = readJSON(keptKey, null) || copy;
    if (!here && !isObj(kept)) return false;
    let mine = swap || !here ? NOTHING : collect();
    if (isObj(kept)) mine = merge(mine, kept, low, time);
    if (here) { if (swap) putAway(owner); takeOut(me.name); }
    const both = merge(mine, server, low, time);
    // Bests that no board has: made here before the player had a name, or while signed out. They go up as well.
    // (A score the owner has removed is still in the player's own copy, so it doesn't come back. Wingsuit's page doesn't
    // save that copy, so its best only goes up for the first name on a device.)
    // When this player left with "Switch player" and is back, only what was put away: what was played in between can be anybody's.
    const ids = boardIds(), left = readText('arcade:left'), back = here && !!left && left.split('@')[0] === me.name;
    for (const [g, v] of Object.entries(back ? (isObj(kept) && kept.best) || {} : mine.best)) {
      if (!ids.has(g) || v < (board.MIN[g] ?? 1) || ((owner || ((back || !here) && data.data)) && g === 'wingsuit')) continue;
      if (server.best[g] === undefined || (low.has(g) ? v < server.best[g] : v > server.best[g])) outbox.add({ game: g, score: v, lower: low.has(g), by: me.name });
    }
    if (here) {
      writeLocal(both, swap);
      try { localStorage.setItem('arcade:synced-as', me.name); } catch (e) {}
      if (JSON.stringify(collect()) !== before) { paintBests(); emit('synced'); }
      if (owner !== me.name) paintDaily();
    }
    // The saves of the games last: a game that reads its save again looks at the best score too.
    const saves = mergeSaves(saved.saves, here ? '' : '@' + me.name, me.name);
    if (Object.keys(saves).length || saved.saves) both.saves = saves;
    if (JSON.stringify(both).length > COPY_MOST) both.saves = {}; // Too much for the server: the scores and badges go first, the games stay on the device.
    const put = plain(both) === plain(saved) ? {} : await api('/api/profile', { name: me.name, pin: me.pin, data: both });
    // Saved, so it doesn't have to be kept anymore. Unless it is another copy by now: the player can have left again in the meantime.
    const drop = (k, was) => { try { if (was !== null && localStorage.getItem(k) === was) localStorage.removeItem(k); } catch (e) {} };
    if (!put.error) { drop(keptKey, keptText); if (back) drop('arcade:left', left); savesUp(both.saves, me.name); }
    await sendOutbox(me);
    return !put.error;
  }
  // One sync at a time, in order. me: the player to sync (the one on this device by default).
  let syncChain = Promise.resolve(), lastSync = 0, syncTimer = 0;
  function sync(me, copy) {
    lastSync = Date.now();
    const who = me || player.get();
    syncChain = syncChain.then(() => syncOnce(who, copy)).catch(() => {});
    return syncChain;
  }
  // After a game (and after its score is saved), wait a moment so everything that game changed goes in one sync.
  const syncSoon = () => { clearTimeout(syncTimer); syncTimer = setTimeout(() => { if (player.get()) sync(); }, 3000); };
  ['over', 'saved', 'shared'].forEach((t) => on(t, syncSoon));
  // Something was bought or picked and then the game was closed, or the tab: that goes up as well, without a finished game.
  on('home', () => { if (savesWait()) syncSoon(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && savesWait()) sync(); });
  // A page that was open all day: what was played elsewhere in the meantime comes in when the game is opened.
  on('open', (d) => { if (SAVES[d.id] && player.get() && Date.now() - lastSync > 30000) sync(); });
  // Coming back to the tab or the home screen app: get what was played on another device in the meantime.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && player.get() && Date.now() - lastSync > 30000) sync(); });
  window.addEventListener('online', () => { if (player.get()) sync(); }); // The internet is back: send what was waiting.
  // Another tab signed in, switched player or finished a game: this one shows the same from now on.
  const newPlayer = () => { whoNote = !player.get() && readText('arcade:pin-wrong') ? WRONG_PIN : ''; paintWho(); paintBests(); emit('own'); emit('synced'); };
  const look = () => { if (((player.get() || {}).name || '') !== whoShown) newPlayer(); else { paintBests(); emit('synced'); } };
  let otherTab = 0;
  window.addEventListener('storage', (e) => { if (/^arcade:(name|pin|progress)$/.test(e.key)) { clearTimeout(otherTab); otherTab = setTimeout(look, 200); } });
  window.addEventListener('pageshow', (e) => { if (e.persisted) look(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ((player.get() || {}).name || '') !== whoShown) newPlayer(); }); // A tab that slept misses the storage event.

  /* ---------- Leaderboard page ---------- */
  const boards = $('#boards'), blist = $('#blist'), btabs = $('#btabs');
  let tab = '', boardAsk = 0; // tab: a game (or an Apex GP track), whose board is all time. The first tab to start with.
  async function loadTab() {
    const ask = ++boardAsk;
    const gid = tab;
    const sub = subBoards().find((b) => b.id === gid);
    const card = sub ? sub.card : catalog.querySelector('.menu [data-game="' + gid + '"]');
    const name = card ? card.querySelector('h2').textContent + (sub ? ': ' + sub.name : '') : '';
    boards.style.setProperty('--c', card ? card.style.getPropertyValue('--c') : 'var(--amber)');
    $$('#btabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
    // On a phone the tabs are one row that slides sideways: bring the picked one to the middle of it.
    const on = btabs.querySelector('[aria-pressed="true"]');
    if (on && btabs.scrollWidth > btabs.clientWidth + 1) { const a = on.getBoundingClientRect(), r = btabs.getBoundingClientRect(); btabs.scrollLeft += (a.left + a.width / 2) - (r.left + r.width / 2); }
    const title = 'All-time top 10 · ' + name;
    blist.textContent = ''; const h = document.createElement('h4'); h.textContent = title; const p = document.createElement('p'); p.textContent = 'Loading...'; blist.append(h, p);
    const { data, error } = await api(boardUrl(gid));
    if (ask !== boardAsk) return;
    if (error || !Array.isArray(data.scores)) paintOffline(blist, title); else { paintBoard(blist, title, data, gid); told(gid, data); }
  }
  function openBoards(start) {
    if (!btabs.childElementCount) {
      // A game with a board per track (Apex GP) gets a tab for each track instead of one. A game with no board (Word Ladder) gets none.
      const tabs = [...$c('.menu [data-game]:not([data-noboard])')].flatMap((c) => (c.dataset.boards
        ? subBoards().filter((b) => b.card === c).map((b) => [b.id, c.querySelector('h2').textContent.toUpperCase() + ': ' + b.name.toUpperCase()])
        : [[c.dataset.game, c.querySelector('h2').textContent.toUpperCase()]]));
      tabs.forEach(([t, label]) => {
        const b = document.createElement('button'); b.dataset.tab = t; b.textContent = label;
        b.style.setProperty('--n', label.length); // How many letters: css/arcade.css gives the tab the width that many pixel letters took.
        b.addEventListener('click', () => { tab = t; loadTab(); });
        btabs.appendChild(b);
      });
    }
    const startCard = start && catalog.querySelector('.menu [data-game="' + CSS.escape(start) + '"]:not([data-noboard])');
    if (start && (subBoards().some((b) => b.id === start) || (startCard && !startCard.dataset.boards))) tab = start;
    if (!tab && btabs.firstElementChild) tab = btabs.firstElementChild.dataset.tab;
    home.hidden = true; screen.hidden = true; $('#profile').hidden = true; boards.hidden = false;
    pageStep();
    window.scrollTo(0, 0);
    loadTab();
  }
  function subBoards() {
    return [...$c('.menu [data-boards]')].flatMap((card) => card.dataset.boards.split(',').map((b) => { const [bid, name] = b.split(':'); return { id: bid, name, card }; }));
  }
  // A history step for the Leaderboard and My badges screens, so the phone's back button goes back to the games
  // (js/sidebar.js closes the screen when that happens) instead of leaving the site.
  // Closed with its own button, the step stays behind empty (arcadeFree) and the next screen uses it again, so they don't pile up.
  const pageStep = () => {
    const s = history.state || {};
    if (!s.arcadePage) { try { history[s.arcadeFree ? 'replaceState' : 'pushState']({ arcadePage: 1 }, ''); } catch (e) {} }
  };
  const pageStepDone = () => { if (history.state && history.state.arcadePage) { try { history.replaceState({ arcadeFree: 1 }, ''); } catch (e) {} } };
  function closeBoards() { pageStepDone(); boardAsk++; boards.hidden = true; home.hidden = false; refreshMenu(); $('#lbopen').focus(); }
  if (boards) { // The leaderboard page is only on the front page.
    $('#lbopen').addEventListener('click', () => openBoards());
    $('#bback').addEventListener('click', closeBoards);
  }

  $('#ovb').addEventListener('click', () => { if (!justOver()) ovAction && ovAction(); });

  // Physics runs in small steps so a fast ball can't skip through a paddle or brick when a phone drops frames.
  const STEP = 1 / 120;
  function loop(t) {
    watchSpeed(t - last);
    if (!running) return; // The "too slow here" box just stopped the game.
    if (waitTap && keyStarts()) firstTap();
    if (waitTap) {
      // Waiting for the first tap (see "Phones and tablets"): the game is drawn but doesn't move, and no frame is recorded.
      last = t;
      try { paint(); } catch (e) { crashed(e); return; }
      raf = requestAnimationFrame(loop); return;
    }
    let dt = Math.max(0, Math.min((t - last) / 1000, 1 / 30)); last = t; // The first frame's time can be a hair before last.
    const wait = coach ? dt : 0; if (coach) dt *= coach.speed; // A practice round that stands still: only its banners and other effects go on.
    // A recorded run notes how long every frame took, as a whole number of TICKs, and plays with exactly that.
    if (tape) { const q = Math.round(dt * TICK); tape.f.push(q); dt = q / TICK; }
    clock += (wait || dt) * 1000;
    try {
      inGame++;
      try {
        while (running && dt > 1e-6) { const s = Math.min(dt, STEP); game.update(s); dt -= s; }
        if (playGroup) playGroup.update(clock);
      } finally { inGame--; }
      frameAt = performance.now();
      paint();
    } catch (e) { crashed(e); return; }
    if (running) raf = requestAnimationFrame(loop);
  }
  function paint() { game.draw(); drawPops(); drawBanner(); }

  /* ---------- Softer: a slow game gets a lighter picture ----------
     The loop notes how long the frames take (speed.gap, an average over the last second or so).
     - A flat game under about 45 frames a second for 3 seconds is drawn with fewer pixels: 70% of the width and height,
       then 50% (see fit()). The picture gets a little softer and painting it gets quicker. If a step doesn't make the
       game at least 15% quicker, pixels were not the problem (a phone in battery saving draws 30 frames a second
       whatever happens), so the step is taken back and not tried again for a week.
     - A 3D game has its own quality steps (it says so with ownQuality) and tells where it is with lowest.
     - A game that is still under about 10 frames a second for 5 seconds at its lightest gets the "too slow here" box
       once: this computer can't run it, here are three games it can. */
  const SOFT = [1, 0.7, 0.5];
  const QUICK = ['snake', 'flappy', 'stack', 'slice', 'breakout', 'pong', 'snapgrid', 'muncher', 'words', 'runner', 'fishing'];
  const speed = { gap: 16, watch: 0, slowFor: 0, level: 0, trial: null, gaveUp: {}, hinted: {} };
  function watchStart() {
    speed.gap = 16; speed.watch = 0; speed.slowFor = 0; speed.trial = null;
    // A flat game's step is kept as 0, -1 or -2, and 1 for "fewer pixels didn't help here".
    const was = game && !game.dom && !game.ownQuality ? gfx.get(id) : null;
    speed.level = was === null ? 0 : clamp(-was, 0, SOFT.length - 1);
    if (was === 1) speed.gaveUp[id] = 1;
  }
  function watchSpeed(ms) {
    if (!(ms > 0) || ms > 1500 || game.dom || phase !== 'play') return; // The first frame, or the page was in the background.
    const S = speed;
    S.gap += (ms - S.gap) * (1 - Math.exp(-ms / 700)); S.watch += ms;
    S.slowFor = S.gap > 105 ? S.slowFor + ms : 0;
    const lightest = game.ownQuality ? !!game.lowest : S.level === SOFT.length - 1 || !!S.gaveUp[id];
    if (S.slowFor > 5000 && lightest && !S.trial && !S.hinted[id] && !trying) { tooSlow(); return; }
    if (game.ownQuality) return;
    if (S.trial) {
      if (S.watch < 2500) return;
      if (S.gap > S.trial.gap * 0.85) { S.level = S.trial.level; S.gaveUp[id] = 1; gfx.keep(id, S.level ? -S.level : 1); fit(); } else gfx.keep(id, -S.level);
      S.trial = null; S.watch = 0;
    } else if (S.watch > 3000 && S.gap > 22.5 && S.level < SOFT.length - 1 && !S.gaveUp[id]) {
      S.trial = { gap: S.gap, level: S.level }; S.level++; S.watch = 0; fit();
    }
  }
  function tooSlow() {
    speed.hinted[id] = 1; speed.slowFor = 0;
    if (window.track) window.track('too_slow', { game_name: id });
    letGo();
    running = false; cancelAnimationFrame(raf); phase = 'paused'; paintBar();
    showOverlay('Too slow here', 'This game needs a faster ' + (touch ? 'phone' : 'computer') + ' than this one. Try one of these quick games, or keep playing.', 'Keep playing', play);
    showNext(QUICK);
    if (next.scrollIntoView) next.scrollIntoView({ block: 'nearest' }); // The three games sit under the game: bring them into view.
    const h = ov.querySelector('h3'), up = h ? h.getBoundingClientRect().top - 8 : 0;
    if (up < 0) screen.scrollTop += up; // But not so far that the words are gone (a phone held sideways).
  }

  let touch = false; try { touch = matchMedia('(pointer: coarse)').matches; } catch (e) {} // A phone or tablet: fingers, not a mouse.

  /* ---------- Phones and tablets ----------
     html.touchui switches on the touch look of the game screen (css/arcade.css): one slim bar of round buttons (◀, pause,
     sound) with the game's name and scores, and on a phone turned sideways that bar runs down the left side. The keyboard
     line under the game is hidden; a short tip shows over the game for a few seconds instead. Computers keep it all as it was. */
  document.documentElement.classList.toggle('touchui', touch);
  // A pause button (computers have the P key). Made here rather than in the page, so a page saved for offline before
  // this button existed still gets it.
  const pauseBtn = document.createElement('button');
  pauseBtn.type = 'button'; pauseBtn.id = 'pausebtn'; pauseBtn.className = 'pausebtn'; pauseBtn.hidden = true;
  pauseBtn.textContent = 'PAUSE'; pauseBtn.setAttribute('aria-label', 'Pause');
  $('#sound2').after(pauseBtn);
  // A second finger never makes a click while the first one is down (a thumb that steers), so pausing reacts to the touch itself.
  let byTouch = false;
  pauseBtn.addEventListener('pointerdown', (e) => { byTouch = phase === 'play' && e.pointerType !== 'mouse'; if (byTouch) pause(); });
  pauseBtn.addEventListener('click', () => {
    if (byTouch) byTouch = false; // This tap has paused the game already.
    else if (phase === 'play') pause(); else if (phase === 'paused' && ovAction) ovAction();
    pauseBtn.blur();
  });
  function paintBar() {
    const paused = phase === 'paused';
    // Around the game too: when a second finger lands, the browser would otherwise take the first one for scrolling.
    screen.style.touchAction = phase === 'play' ? 'none' : '';
    pauseBtn.hidden = !(touch && game && !game.dom && (phase === 'play' || paused));
    pauseBtn.classList.toggle('on', paused); pauseBtn.setAttribute('aria-label', paused ? 'Resume' : 'Pause');
  }
  // The tip over the game: how to play with fingers, and on a phone held the wrong way for this game, to turn it.
  const TIPS = {
    runner: 'Tap anywhere to jump, hold to jump higher', breakout: 'Drag anywhere to move',
    memory: 'Tap two cards to find a pair', pong: 'Drag up and down to move your bat', snapgrid: 'Drag a piece onto the grid',
    invaders: 'Drag anywhere to move, tap to fire', flappy: 'Tap anywhere to fly up', muncher: 'Swipe to move', rhythm: 'Tap anywhere, hold to keep jumping',
    chase: 'Drag anywhere to drive', tower: 'Tap the grass to build, tap a tower to upgrade',
    stack: 'Tap anywhere to drop the block', minigolf: 'Pull back and let go to putt', words: 'Tap the letters to make a word',
    pool: 'Drag on the table to aim, pull the power bar to shoot', gp: 'Steer with ◀ ▶, brake with BRAKE',
    pingpong: 'Slide left and right, your bat swings by itself', lights: 'Tap the moment the lights change', slice: 'Swipe to slice the fruit, not the chillies',
    ladder: 'Tap the letters to make the next word', ski: 'Hold a side to steer, swipe up and let go to jump',
    fliprider: 'Left buttons lean, right buttons brake and gas', territory: 'Drag to steer, loop back to your land to capture it',
  };
  const tipEl = document.createElement('div'); tipEl.className = 'tip'; tipEl.hidden = true; tipEl.setAttribute('aria-hidden', 'true');
  stage.insertBefore(tipEl, ov);
  let tipTimer = 0, tipWide = null;
  function hideTip() { clearTimeout(tipTimer); tipEl.hidden = true; tipEl.classList.remove('out'); }
  function showTip() {
    hideTip();
    if (!touch || !game || coach || phase !== 'play') return; // In a practice round Jurtu says it.
    const phone = Math.min(innerWidth, innerHeight) < 600, wide = innerWidth > innerHeight;
    let turn = '';
    if (phone && !game.dom && game.W && game.H) {
      if (wide && game.H > game.W * 1.15) turn = '↻ Turn your phone upright for a bigger game';
      else if (!wide && game.W > game.H * 1.3 && id !== 'rhythm' && id !== 'fliprider') turn = '↻ Turn your phone sideways for a bigger game'; // Those two say so themselves.
    }
    const text = TIPS[id] || '';
    if (!text && !turn) return;
    tipEl.textContent = text;
    if (turn) { const b = document.createElement('b'); b.textContent = turn; tipEl.appendChild(b); }
    tipEl.classList.toggle('aside', wide && !!turn); // An upright game on a phone held sideways: beside the game, not over its menu.
    tipEl.hidden = false; tipWide = wide;
    tipTimer = setTimeout(() => { tipEl.classList.add('out'); tipTimer = setTimeout(hideTip, 450); }, 4500);
  }
  window.addEventListener('resize', () => { if (!tipEl.hidden && tipWide !== null && (innerWidth > innerHeight) !== tipWide) hideTip(); }); // Turned: the advice is old.
  // Jurtu Run and Ski Runner wait for the first tap before they move (on a phone the run used to be over before the
  // player had found the game). Nothing is recorded while waiting, so a run on Jurtu TV plays back the same.
  // Jurtu Run waits on computers too: he is down in under a second. (Ski Runner gives three.)
  const READY = touch ? { flappy: 'TAP TO FLY', runner: 'TAP TO START' } : { flappy: 'PRESS SPACE TO FLY' };
  const READY_KEYS = ['Space', 'ArrowUp', 'KeyW']; // The keys both games fly and jump with. Any other key keeps waiting.
  // These games start by themselves too, and on a phone the tip still lay over them: all three balls of Breakout were gone
  // 10 seconds after opening it. So they wait as well. On a computer only Breakout does: there is no tip, but its ball flies off.
  // Moving the mouse over the game doesn't start it. A click does, and so does every key it is played with.
  const READY_MORE = touch ? { breakout: 'TAP TO START', pong: 'TAP TO START', invaders: 'TAP TO START', chase: 'TAP TO START', muncher: 'SWIPE TO START' }
    : { breakout: 'CLICK OR PRESS SPACE TO START' };
  Object.assign(READY, READY_MORE);
  const MORE_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'KeyA', 'KeyD', 'KeyS'], keyStarts = () => !!READY_MORE[id] && MORE_KEYS.some((code) => held.has(code));
  // The first tap has been: the tip fades out, so it doesn't cover the game that starts now.
  function tipAway() {
    if (tipEl.hidden || tipEl.classList.contains('out')) return;
    clearTimeout(tipTimer); tipEl.classList.add('out'); tipTimer = setTimeout(hideTip, 450);
  }
  const readyEl = document.createElement('div'); readyEl.className = 'ready'; readyEl.hidden = true; readyEl.setAttribute('aria-hidden', 'true');
  stage.insertBefore(readyEl, ov);
  let waitTap = false;
  function waitFor() { waitTap = !coach && !!READY[id] && !!game && !game.dom; readyEl.hidden = !waitTap; if (waitTap) readyEl.textContent = READY[id]; }
  function endWait() { waitTap = false; readyEl.hidden = true; }
  function firstTap() { endWait(); if (trying) trying.began(); } // A try in Jurtu Rivals isn't used until then.
  // In games played with one tap (fly, jump, drop, cast), a tap anywhere on the game screen counts, not only on the
  // game itself: beside a small game, or on the side of a phone held sideways, where the thumbs are.
  // Snake and Maze Muncher take a swipe anywhere on the screen the same way: a swipe can then start high up, away
  // from the bottom edge of an iPhone, where a swipe up goes to the home screen and leaves Safari.
  // The games you drag in take a drag anywhere: under the game is where the thumb rests, and there it doesn't cover the game.
  // (Pong only beside the game: its bat follows how high the finger is, so under the game it would stick at the bottom.)
  // (Start Lights is here and not in ANYWHERE because it also wants to know where the finger is: its menu and the two players.)
  // A mouse that slips off the edge of the first four keeps moving the bat or the ship too.
  const ANYWHERE = new Set(['flappy', 'runner', 'stack', 'fishing', 'rhythm', 'stickswing', 'bottleflip']), SWIPE_ANYWHERE = new Set(['snake', 'muncher']);
  const DRAG_ANYWHERE = new Set(['breakout', 'invaders', 'pong', 'pingpong', 'chase', 'territory', 'ski', 'lights', 'bowling']), MOUSE_ANYWHERE = new Set(['breakout', 'invaders', 'pong', 'pingpong']);
  const beside = (e) => { const r = cv.getBoundingClientRect(); return e.clientY > r.top && e.clientY < r.bottom; };
  let anyFinger = null;
  // Snake and Maze Muncher: where the swipe of every finger on the screen starts. Each finger swipes on its own, so a
  // thumb that stays on the glass while the other one swipes can swipe again without being lifted first.
  const swipes = new Map();
  screen.addEventListener('pointerdown', (e) => {
    if (phase !== 'play' || !game || e.target === cv) return;
    const mouse = e.pointerType === 'mouse' && MOUSE_ANYWHERE.has(id);
    if (!touch && !mouse) return;
    if (e.target.closest && e.target.closest('button, a, input, .ov, .lb, .next, .hud')) return;
    if (mouse) { cvDown(e); return; }
    if (DRAG_ANYWHERE.has(id) && (id !== 'pong' || beside(e))) {
      if (finger === null || game.twoThumbs === 'fire') { cvDown(e); return; }
      // Another finger plays: this one may just hold the phone. It waits, and plays once it drags while the other lies still or
      // has lifted. (A 'steer' game: as soon as the other lifts, see release().)
      e.preventDefault(); resting.set(e.pointerId, { at: e, other: fingers.get(finger) });
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      return;
    }
    if (SWIPE_ANYWHERE.has(id)) { e.preventDefault(); swipes.set(e.pointerId, { x: e.clientX, y: e.clientY, moved: false }); return; }
    if (!game.press || !ANYWHERE.has(id)) return;
    if (id === 'fishing' && fingerDown) return; // The reel is held: a palm that lands beside the game must not keep it going when that finger lets go.
    e.preventDefault();
    finger = null; anyFinger = e.pointerId; fingerDown = true;
    feed('press', true, e);
  });
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && e.target !== cv && finger === null && phase === 'play' && !waitTap && MOUSE_ANYWHERE.has(id) && game.point) feed('point', toGame(e));
    const from = swipes.get(e.pointerId);
    if (!from || phase !== 'play' || !game) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 24) { swipes.set(e.pointerId, { x: e.clientX, y: e.clientY, moved: true }); if (game.swipe) feed('swipe', dx, dy); }
  });
  const anyUp = (e) => {
    resting.delete(e.pointerId);
    const from = swipes.get(e.pointerId);
    if (from) {
      swipes.delete(e.pointerId);
      if (phase === 'play' && game && game.tap && !from.moved && e.type !== 'pointercancel') feed('tap');
      return;
    }
    if (e.pointerId !== anyFinger) return;
    anyFinger = null;
    const was = fingerDown; fingerDown = false;
    if (was && phase === 'play' && game && game.press) feed('press', false);
  };
  document.addEventListener('pointerup', anyUp);
  document.addEventListener('pointercancel', anyUp);
  // Quick taps, clicks and keys (Space) that were meant for the game: at game over they would land on Play again (starting
  // a new run before the player saw the score), Challenge a friend (opening the share sheet) or a game under Play next.
  // For a moment after the game ends those don't react.
  let overAt = -1e9;
  const justOver = () => phase === 'over' && performance.now() - overAt < (trying ? 1200 : 700); // In Jurtu Rivals such a tap would use up the next try.
  // The same after ◀: a second quick tap would land on the front page and open whatever game card is under the finger.
  let closedAt = -1e9;
  document.addEventListener('click', (e) => { if (touch && screen.hidden && performance.now() - closedAt < 450) { e.preventDefault(); e.stopPropagation(); } }, true);

  /* ---------- Jurtu TV: recording a run ----------
     The TV on the front page (js/tv.js) plays the day's best runs back. A run is not saved as video but as what the
     player did: the number the game's dice started from, how long every frame took, and every key, tap and drag with
     the frame it came before. Playing those back through the game's own code gives the same run again, move for move,
     in a few kilobytes. For that to work, a recorded game may only depend on three things, and the shell hands it all
     three: Math.random (while the game's own code runs it comes from the run's own dice, so nothing else on the page
     can use up a number), the frame times (rounded to a TICK), and its input (everything goes through feed()).
     Only games that say so are recorded (tape: 1 in the game's file), never the Daily Challenge or a try in Jurtu Rivals.
     When a run ends, js/tv.js checks it by playing it back, and sends it in if it is one of the day's best. */
  const TICK = 5000; // Frame times are kept in 5000ths of a second (0.2 ms).
  let tape = null; // The run being recorded, or null.
  let inGame = 0; // Above 0 while the game's own code is running (its reset, update, or a key or tap going in).
  let frameAt = 0; // When the last frame was worked out, for Arcade.lag().
  let handling = null; // The key, tap or drag the game is handling right now.
  function tapeStart() {
    tape = null;
    if (!game.tape || game.dom || daily || trying || !TW) return;
    const seed = Math.floor(realRandom() * 4294967296) >>> 0, dice = seeded(seed);
    tape = { g: id, gv: game.tape, seed, coarse: touch, calm: calm(), f: [], e: [] };
    Math.random = () => (inGame ? dice() : realRandom());
  }
  function tapeEnd(score) {
    const t = tape; tape = null;
    if (!t || score === null || !Number.isInteger(score)) return;
    t.score = score; t.lower = !!game.lowerWins;
    // js/tv.js does the rest. The front page already has it; a game's own page gets it now.
    const go = () => { if (window.JurtuTV) window.JurtuTV.ended(t); };
    if (window.JurtuTV) { go(); return; }
    const s = document.createElement('script'); s.src = ROOT + 'js/tv.js' + VERSION; s.onload = go;
    document.head.appendChild(s);
  }
  // Every key, tap and drag goes to the game through here, so a recorded run can note it.
  // kind: 'key' (event, down), 'press' (down, event), 'point' ({ x, y }), 'swipe' (dx, dy) or 'tap'.
  function feed(kind, a, b) {
    if (coach) coach.did(kind, a, b);
    if (waitTap && (kind === 'key' ? b && !a.repeat && READY_KEYS.includes(a.code) : kind !== 'press' || a)) firstTap();
    if (READY[id] && !waitTap) tipAway();
    const h = { lag: -1 };
    if (tape) {
      // Positions are rounded to a 16th of a game pixel and swipes to a quarter, and the game gets the rounded ones.
      if (kind === 'point') a = { x: Math.round(a.x * 16) / 16, y: Math.round(a.y * 16) / 16 };
      else if (kind === 'swipe') { a = Math.round(a * 4) / 4; b = Math.round(b * 4) / 4; }
      h.at = tape.f.length; h.kind = kind;
      if (kind === 'key') { h.code = String(a.code); h.down = !!b; h.repeat = !!a.repeat; }
      else if (kind === 'press') h.down = !!a;
      else if (kind === 'point') { h.x = a.x * 16; h.y = a.y * 16; }
      else if (kind === 'swipe') { h.x = a * 4; h.y = b * 4; }
      tape.e.push(h);
    }
    const was = handling; handling = h; inGame++;
    try { game[kind](a, b); } finally { inGame--; handling = was; }
  }
  // For a game that wants to know how long after the last frame a tap or key came (Stack Tower drops the block where it
  // is at the moment of the tap): the seconds since that frame, in steps of a 10000th. 0 when no tap or key is being handled.
  function lag() {
    const h = handling; if (!h) return 0;
    if (h.lag < 0) h.lag = Math.max(0, Math.min(Math.round((performance.now() - frameAt) * 10), 600000));
    return h.lag / 10000;
  }

  /* ---------- When a game breaks ---------- */
  // A bug in a game used to freeze the picture with no way on. Now the game stops and a box offers Restart
  // (the back button still works too). The error is also counted in the visitor stats (js/stats.js, event "game_error"),
  // so a game that breaks on players' phones gets noticed. At most 5 are sent per visit, each one once.
  const reported = new Set();
  function report(err, fatal) {
    const text = String((err && err.message) || err || 'Unknown error').slice(0, 100);
    if (reported.has(text) || reported.size >= 5) return;
    reported.add(text);
    // The first line of the stack that names a file: "ski.js:1234".
    const at = (String((err && err.stack) || '').match(/([\w-]+\.js)[^:\n]*:(\d+)/) || []).slice(1, 3).join(':');
    if (window.track) window.track('game_error', { game_name: id || 'none', message: text, at, fatal: fatal ? 1 : 0 });
    // A game that really stopped (the "Oops!" box) is also told to our own server, so the admin page can list it
    // (leaderboard/worker.js, "Crashes"): the game and the error text, nothing about the player. It counts once per game per day.
    if (fatal) fetch(API + '/api/oops', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ game: id || '', text: text + (at ? ' (' + at + ')' : '') }) }).catch(() => {});
  }
  function crashed(err) {
    console.error(err);
    report(err, true);
    running = false; cancelAnimationFrame(raf);
    tape = null;
    try { letGo(); practiceEnd(); } catch (e) {}
    phase = 'crashed'; paintBar(); endWait();
    showOverlay('Oops!', 'Something went wrong in this game. Your best scores are safe. Tap Restart, or go back and pick another game.', 'Restart', startGame);
  }
  // Errors outside the game loop (a key or tap handler, something a game waits for) don't stop the game, but are counted too.
  // Only the site's own files: ads and browser add-ons are none of our business.
  const ours = (v) => String(v || '').includes(location.host);
  window.addEventListener('error', (e) => { if (ours(e.filename)) report(e.error || e.message, false); });
  window.addEventListener('unhandledrejection', (e) => { if (e.reason && ours(e.reason.stack)) report(e.reason, false); });
  function play() {
    sfx.unlock();
    if (phase !== 'paused' && !coach && window.track) window.track('game_start', { game_name: id });
    if (phase === 'paused' && isFull()) askFull(); // Another tab ended full screen.
    ov.hidden = true; phase = 'play'; board.hide(); next.hidden = true;
    screen.scrollTop = 0; // Back up to the game, if the game over screen was scrolled down to the top 10.
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    paintBar();
    if (game.dom) return;
    running = true; last = frameAt = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  }
  function fresh() { // A daily game starts the same way every time.
    clearPlayFx(); if (daily) seedRandom(daily); if (trying) tryDice(); setScore(0);
    waitFor(); if (trying && !waitTap) trying.began();
    if (coach) practiceStart(); else { runStart(); tapeStart(); }
    inGame++; try { game.reset(); } finally { inGame--; }
  }
  function startGame() {
    try { fresh(); fit(); if (!game.dom) game.draw(); } catch (e) { crashed(e); return; }
    play();
  }
  function pause() {
    if (phase !== 'play' || game.dom) return;
    letGo();
    running = false; cancelAnimationFrame(raf); phase = 'paused';
    showOverlay('Paused', 'Take a breather.', 'Resume', play);
    paintBar();
  }
  function over(score, msg, title) {
    if (coach) { practiceLost(score, !!title); return; }
    running = false; cancelAnimationFrame(raf); phase = 'over';
    overAt = performance.now(); paintBar(); endWait();
    const bid = game.boardId || id, none = score === null || score === undefined; // none: nothing to save (Apex GP with no clean lap)
    const prev = store.get(bid);
    const better = !none && (prev === null || (game.lowerWins ? score < prev : score > prev));
    if (better && (score > 0 || game.lowerWins)) store.set(bid, score);
    if (window.track) window.track('game_over', { game_name: id, score });
    paintBest(bid);
    if (!none && !game.noBoard) runEnd(bid, score);
    const line = msg || (game.label + ': ' + fmt(bid, score) + '.');
    if (title) sfx.win(); else sfx.lose();
    // The Daily Word Ladder is one try a day: its game over goes back to the front page instead of playing again.
    // A try in Jurtu Rivals has its own buttons (tryOver()), and no top 10 under the game.
    if (trying) { showOverlay(title || 'Game over', line, '', null); tryOver(none ? null : score, bid, better); }
    else showOverlay(title || 'Game over', line, daily ? 'Done for today' : 'Play again', daily ? closeGame : playAgain,
      none ? null : { id, board: bid, title: game.title, label: game.label, score, day: daily });
    if (game.picture && !trying) offerPicture();
    if (better && prev !== null && !trying) newBest();
    else if (!title) shake(7, 380);
    if (game.noBoard || trying) board.hide();
    else if (none) { const why = game.noScore || ['No lap time to save', 'Drive a lap inside the track limits to get on the board.']; board.hide(); paintOffline(board.el, why[0]); board.el.querySelector('p').textContent = why[1]; }
    else board.show(bid, game, score);
    if (!trying) showNext();
    emit('over', { id, board: bid, score, prev, better: better && (score > 0 || !!game.lowerWins), lowerWins: !!game.lowerWins, daily, title: game.title, none });
    tapeEnd(none ? null : score);
  }

  /* ---------- Practice ----------
     The first time a game is opened, and from Jurtu's button on the game's own page, Jurtu teaches it by letting the player
     play it: js/practice.js asks for one move after the other, in the real game. In a practice round nothing counts. No score
     is saved or sent, there is no badge, streak, ticket or recording, and a round that is lost starts again by itself.
     The game also gets a storage of its own (pretendStart()), empty as for a new player: so it begins at its first level, and
     the player's own levels, coins and records stay as they are, also when the page is closed in the middle.
     coach is what js/practice.js gave to Arcade.practice(), and null in a normal game:
       saves            the localStorage keys of the game that don't start with arcade:<its id>
       seed             the dice of the practice round, so that it goes the same way every time
       speed            how fast the game runs: 1 is normal, and at 0 it stands still (but is drawn)
       did(kind, a, b)  told about everything that happens: an input (see feed()), 'stat' (a badge) or 'ended' (a match)
       lost(score)      the round is over. A second later it starts again
       gone()           the practice is over: the player finished it, skipped it or left the game */
  let coach = null;
  const REAL = window.Storage ? { getItem: Storage.prototype.getItem, setItem: Storage.prototype.setItem, removeItem: Storage.prototype.removeItem } : null;
  // more: the keys that don't start with arcade:<id>. The best score can still be read: the bar at the top shows it.
  function pretendStart(more) {
    if (!REAL) return;
    const P = Storage.prototype, best = 'arcade:' + id, kept = pretend = new Map();
    const its = (k) => pretend === kept && (String(k).startsWith(best) || more.includes(String(k)));
    P.getItem = function (k) { return !its(k) || (k === best && !kept.has(k)) ? REAL.getItem.call(this, k) : kept.has(k) ? kept.get(k) : null; };
    P.setItem = function (k, v) { if (its(k)) kept.set(String(k), String(v)); else REAL.setItem.call(this, k, v); };
    P.removeItem = function (k) { if (its(k)) kept.set(String(k), null); else REAL.removeItem.call(this, k); };
    emit('own', { practice: true }); // Games that keep their save in memory read it again.
  }
  function pretendEnd() {
    if (!pretend) return;
    pretend = null; Object.assign(Storage.prototype, REAL);
    emit('own', { practice: true });
  }
  function practice(c) {
    if (!game || screen.hidden) return null;
    practiceEnd(); hideTip();
    coach = c; c.day = daily; daily = null; // The practice for the Daily Word Ladder has a ladder of its own.
    pretendStart(c.saves || []);
    if (phase !== 'idle') startGame(); // A game that was going already starts again, as a practice round.
    const mine = () => coach === c;
    return {
      // A look at the game: see('food.x'). It gives a number, a text or true or false, and never anything of the game itself.
      see(path) {
        if (!mine()) return undefined;
        try { const v = path.split('.').reduce((o, k) => (o === null || o === undefined ? undefined : o[k]), game); return /^(number|string|boolean)$/.test(typeof v) ? v : undefined; } catch (e) { return undefined; }
      },
      // Asks the game something that it answers with yes, no or a number: ask('canBuild', column, row).
      ask(what, ...a) { if (!mine() || typeof game[what] !== 'function') return undefined; inGame++; try { const v = game[what](...a); return /^(number|string|boolean)$/.test(typeof v) ? v : undefined; } catch (e) { return undefined; } finally { inGame--; } },
      size: () => ({ w: game.W, h: game.H }),
      score: () => lastScore,
      // Presses a key for the player, to get through a game's menu. down: only down (true) or only up (false).
      key(code, down) {
        const e = { code, key: code.replace(/^(Key|Digit)/, '').toLowerCase(), repeat: false, timeStamp: performance.now(), preventDefault() {} };
        if (!mine() || phase !== 'play' || !game.key) return;
        inGame++; try { if (down !== false) game.key(e, true); if (down !== true) game.key(e, false); } finally { inGame--; }
      },
      // Everything was learned: the game stops, and a box has the button that starts the real one.
      done(title, text, button) {
        if (!mine()) return;
        letGo(); running = false; cancelAnimationFrame(raf); phase = 'over'; overAt = performance.now(); paintBar(); endWait();
        showOverlay(title, text, button, () => { practiceEnd(); startGame(); });
      },
      // The real game, right away.
      stop() { if (mine()) { letGo(); practiceEnd(); startGame(); } },
    };
  }
  function practiceStart() {
    const dice = seeded(coach.seed || 1);
    run = null; tape = null; Math.random = () => (inGame ? dice() : realRandom());
  }
  function practiceLost(score, won) {
    const c = coach;
    running = false; cancelAnimationFrame(raf); phase = 'over'; overAt = performance.now(); endWait();
    if (won) sfx.win(); else { sfx.lose(); shake(5, 300); }
    c.lost(score, won);
    setTimeout(() => { if (coach === c && phase === 'over' && ov.hidden) startGame(); }, 1300);
  }
  function practiceEnd() {
    const c = coach; if (!c) return;
    coach = null; daily = c.day; Math.random = realRandom;
    pretendEnd();
    c.gone();
  }

  // For a game that shows the end of a match itself and goes on from there (Dunk Duel: the next round of the cup, Stick Swing: the next level). The
  // match counts like any finished game (best score, streak, badges), but the game stays on the screen and keeps running.
  function ended(score) {
    if (coach) { coach.did('ended', score); return; }
    const prev = store.get(id), better = score > 0 && (prev === null || score > prev);
    if (better) { store.set(id, score); showNum(bestEl, fmtBest(id)); }
    if (window.track) window.track('game_over', { game_name: id, score });
    emit('over', { id, board: id, score, prev, better, lowerWins: false, daily, title: game.title, none: false });
  }

  /* ---------- A try in Jurtu Rivals ----------
     On the Rivals page (js/rivals.js) a game is played as one of the three tries in a match with friends. That page opens it with
     Arcade.openTry(gid, t), and t says what happens:
       name                 stands in front of the game's title, like "Try 2/3" (short: a phone has little room there)
       goal                 { name, score }: the friend's score, shown at the top as the one to beat. Or null
       start()              asks the server for a try. Only once the game is here, so a download that fails never costs one.
                            Resolves to { run, seed }: the game's ticket ("Real games only" above) and its dice. Or { error }
       began()              the game starts (after the first tap, if it waits for one): the try is used now
       so(score, sum)       the score so far, every time it changes. It may put another goal there
       over(end, show)      the game is over: { score, sum, title, text }. show({ title, text, box, next, back }) fills the Game over
                            box, now and again when the server has answered. next: the button for another try ('' for none)
       left(score, sum)     the player stopped in the middle, with this many points (null: nothing that counts). Not called before began()
       failed(error)        it could not start
     sum ties a score to the ticket, for the server. Both friends get the same dice in the same try, so the same course where the
     game allows it. A try is not recorded for Jurtu TV, has no Play next and no ad, and leaving halfway is asked first. */
  let trying = null; // The t of the try that is being played, or null in a normal game.
  const sumOf = (score, bid = (game && game.boardId) || id) => runSum([trying.run, bid, score].join('|'));
  // What leaving right now would be worth. Where fewer is better (Minigolf), a game that isn't finished has no score.
  function soFar() { const v = !game.lowerWins && Number.isInteger(lastScore) && lastScore > 0 ? lastScore : null; return [v, v === null ? '' : sumOf(v)]; }
  function tryDice() {
    const dice = seeded(trying.seed);
    // As for a recorded run, only the game's own code gets these numbers. A game made of buttons (Memory) uses them at its taps too.
    Math.random = game.dom ? dice : () => (inGame ? dice() : realRandom());
  }
  // Asks for a try and gets everything ready for it. Answers false if the player has gone back in the meantime.
  async function getTry(t, ask) {
    const got = await t.start();
    if (ask !== openAsk || (trying && trying !== t)) return false;
    if (got.error) return got;
    t.run = got.run; t.seed = got.seed;
    return got;
  }
  function tryOver(score, bid, better) {
    const t = trying, say = (o) => {
      if (trying !== t || phase !== 'over') return;
      $('#ovt').textContent = o.title; $('#ovp').textContent = o.text; tryBox.replaceChildren(o.box); tryBox.hidden = false;
      $('#ovb').textContent = o.next || o.back; $('#ovb').hidden = false; ovAction = o.next ? nextTry : closeGame;
      tryBtn.textContent = o.back; tryBtn.hidden = !o.next;
    };
    if (better) board.later(bid, game, score); // A new best goes on the leaderboard by itself, a moment later (sendOutbox()).
    t.over({ score, sum: score === null ? '' : sumOf(score, bid), title: $('#ovt').textContent, text: $('#ovp').textContent }, say);
  }
  async function nextTry() {
    const t = trying, b = $('#ovb');
    if (!t || b.disabled) return;
    b.disabled = true; b.textContent = 'Getting ready...';
    const got = await getTry(t, openAsk); b.disabled = false;
    if (!got || phase !== 'over') return;
    if (got.error) { $('#ovp').textContent = got.error; b.hidden = true; return; }
    paintNames();
    startGame();
  }
  // ◀ BACK or Esc in the middle of a try. True: the player is asked first. Once more and the game closes. Before the first tap
  // there is nothing to ask: the try is still there.
  function askLeave() {
    if (!trying || waitTap || !game || (phase !== 'play' && phase !== 'paused') || (!ov.hidden && !tryBtn.hidden)) return false;
    letGo();
    running = false; cancelAnimationFrame(raf); phase = 'paused';
    showOverlay('Stop here?', 'This try is used up. ' + (soFar()[0] === null ? 'You get no score for it.' : 'Your score so far counts.'), 'Keep playing', play);
    tryBtn.textContent = 'Stop'; tryBtn.hidden = false;
    paintBar();
    return true;
  }

  // Google's game ads (AdSense H5 Games Ads): "Play again" may show one full-screen ad before the next game starts,
  // never during play. At most one every 3 games and 2 minutes here, and Google can show fewer.
  // Until Google approves jurtu.com for game ads (or with an ad blocker) no ad shows and the next game starts straight away.
  const AD_EVERY = 3, AD_GAP = 2 * 60 * 1000;
  let gamesSinceAd = 0, lastAd = Date.now();
  window.adsbygoogle = window.adsbygoogle || [];
  try { window.adsbygoogle.push({ preloadAdBreaks: 'on', sound: 'on' }); } catch (e) {} // adConfig: have the next ad ready, so it shows without a wait.
  function againWithAd() {
    gamesSinceAd++;
    // loaded: Google's script sets it when it is there. With an ad blocker, a school filter or no internet there is nothing to wait for.
    if (gamesSinceAd < AD_EVERY || Date.now() - lastAd < AD_GAP || !window.adsbygoogle.loaded) { startGame(); return; }
    let done = false, showing = false;
    const which = game;
    // Only start the next game if the player is still on this game's Game Over screen (not back on the front page).
    const go = () => { if (done) return; done = true; $('#ovb').disabled = false; if (phase === 'over' && game === which && !screen.hidden) startGame(); };
    $('#ovb').disabled = true;
    try {
      window.adsbygoogle.push({
        type: 'next', name: 'play_again',
        beforeAd: () => {
          showing = true; gamesSinceAd = 0; lastAd = Date.now();
          if (phase === 'play') pause(); // The ad came late and the game already started: pause it, so nothing is lost.
          try { if (sfx.ac) sfx.ac.suspend(); } catch (e) {}
        },
        afterAd: () => { sfx.unlock(); },
        adBreakDone: go,
      });
    } catch (e) { go(); return; }
    // If Google's script isn't there (blocked, offline, not approved yet), nothing answers: start the game anyway.
    // It is asked again only after another AD_EVERY games, so a script that never answers doesn't slow down every Play again.
    setTimeout(() => { if (!showing && !done) { gamesSinceAd = 0; go(); } }, 1200);
  }

  // "New best!" pops in with a bounce after the Game Over box arrives.
  function newBest() {
    const b = document.createElement('span'); b.className = 'newbest'; b.textContent = 'New best!';
    $('#ovp').append(' ', b);
    if (calm()) return;
    b.style.transform = 'scale(0)';
    uiTween({ s: 0 }, { s: 1 }, 900, { ease: 'elastic', delay: 250, update: (o) => { b.style.transform = 'scale(' + o.s + ')'; } });
  }

  function showScreen(gameOpen) {
    home.hidden = gameOpen; screen.hidden = !gameOpen;
    document.querySelectorAll('#side, .topnav').forEach((el) => { el.inert = gameOpen; }); // The Tab key must not walk to links that are behind the game.
    if (boards) { boards.hidden = true; $('#profile').hidden = true; } // Only the front page has these two.
  }

  let openAsk = 0; // Counts the games that were asked for. On a slow line one can arrive after another was picked, or after BACK.
  // t: for a try in Jurtu Rivals ("A try in Jurtu Rivals" above).
  async function openGame(gid, day, t) {
    if (cardOf(gid)?.hasAttribute('data-standalone')) {
      if (screen.hidden) setFull(false); // iPhones keep this page for the Back button, and it must scroll then.
      location.assign(ROOT + 'games/' + gid + '.html');
      return;
    }
    const ask = ++openAsk;
    id = gid;
    daily = day || null; trying = t || null;
    if (!daily) Math.random = realRandom;
    let g;
    // On a slow line nothing would show for seconds, on a page that is locked for full screen already. So the game screen comes first.
    const late = GAMES[gid] && !t ? 0 : setTimeout(() => {
      if (ask !== openAsk || !screen.hidden) return;
      $('#gtitle').textContent = $('#hint').textContent = ''; showOverlay('Loading...', '', '', null); showScreen(true); fit();
      if (!(history.state && history.state.arcadeGame)) { try { history.pushState({ arcadeGame: 1 }, ''); } catch (e) {} } // As below: Back closes it.
    }, 600);
    try { g = await load(gid); if (!t) clearTimeout(late); } catch (e) {
      clearTimeout(late);
      if (ask !== openAsk) return; // Another game was picked in the meantime.
      if (newer) { // This page is from before the last update: load it again, with the game that was picked.
        if (t) location.reload(); else if (PAGE === gid) { location.hash = 'play'; location.reload(); } else location.replace(ROOT + (day ? '?daily' : '?play=' + gid));
        return;
      }
      game = trying = null;
      if (screen.hidden) setFull(false); else closeGame(); // From Play next: the old Game Over box can't stay up without a game.
      const sorry = 'Sorry, that game could not load. Check your connection and try again.';
      if (t) t.failed(sorry); else alert(sorry);
      return;
    }
    if (ask !== openAsk) return; // Another game was picked while this one was loading, or the player went back.
    if (t) {
      const got = await getTry(t, ask); clearTimeout(late);
      if (!got) return;
      if (got.error) { game = trying = null; if (screen.hidden) setFull(false); else closeGame(); t.failed(got.error); return; }
    }
    game = g;
    if (!isFull()) { screen.classList.add('full'); paintFull(); } // Esc was pressed while the game was loading. The first click asks for real full screen again.
    showScreen(true);
    // A history step for the open game, so the phone's back swipe (or Android's back button) closes the game
    // and goes back to the games, instead of leaving the site.
    if (!(history.state && history.state.arcadeGame)) { try { history.pushState({ arcadeGame: 1 }, ''); } catch (e) {} }
    screen.style.setProperty('--c', game.color);
    if (t && game.forTry) game.forTry();
    paintNames(); $('#hint').innerHTML = game.hint + (!PAGE && !daily && !t && cardOf(gid) ? ' <a href="' + ROOT + 'games/' + gid + '.html">Tips and full guide</a>' : ''); // On the front page: the way to the game's own page.
    $('#mem').hidden = !game.dom; cv.hidden = !!game.dom;
    watchStart();
    shape();
    if (!game.dom) {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = game.W * dpr; cv.height = game.H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stage.style.maxWidth = game.W + 'px';
    }
    emit('opening', { id: gid, daily });
    try { fresh(); fit(); if (!game.dom) game.draw(); } catch (e) { crashed(e); return; }
    window.scrollTo(0, 0);
    emit('open', { id: gid, daily, title: game.title, label: game.label, lowerWins: !!game.lowerWins });
    fit(); // Again: a friend's challenge box may have come or gone above the game.
    // Picking a game starts it right away, with no extra Start button.
    play();
    showTip();
  }
  function stopGame() {
    running = false; cancelAnimationFrame(raf); phase = 'idle';
    paintBar(); endWait(); hideTip();
    if (game && game.stop) game.stop();
    practiceEnd();
    freeLayers();
    tape = null;
    daily = trying = null; Math.random = realRandom;
    board.hide(); next.hidden = true;
    stopTween(shakeTw); cv.style.transform = ''; $('#mem').style.transform = ''; clearPlayFx();
  }
  let ownBacks = 0; // Steps back in the browser's history that closeGame asked for and that have not happened yet.
  // From the "Play next" row: the game screen stays open (and in full screen) and the new game starts.
  function switchGame(gid) {
    if (cardOf(gid)?.hasAttribute('data-standalone')) { openGame(gid); return; } // Its own page: the Game over box stays as it was for the Back button.
    stopGame();
    // On a slow line the next game takes a moment. The old box must not stay up: its Play again would start the old game.
    if (!GAMES[gid]) showOverlay('Loading...', '', '', null);
    openGame(gid);
  }
  function closeGame() {
    if (coach) phase = 'idle'; // A practice round has no score to save.
    openAsk++;
    // The run is over and only the game's own last screen is still up (a podium, a crash): its score counts all the same.
    if ((phase === 'play' || phase === 'paused') && game && game.finishNow) { try { game.finishNow(); } catch (e) { console.error(e); } }
    if ((phase === 'play' || phase === 'paused') && game && trying && !waitTap) trying.left(...soFar());
    // Takes the game's history step away again. The browser does that a moment later, so it is counted until it has happened.
    if (history.state && history.state.arcadeGame && !closingFromBack && !ownBacks) { try { history.back(); ownBacks++; } catch (e) {} }
    stopGame();
    closedAt = performance.now();
    setFull(false);
    showScreen(false);
    refreshMenu();
    const card = document.querySelector('[data-game="' + id + '"]'); if (card) card.focus();
    askSignInAfterGame();
  }

  $$('[data-game]').forEach((b) => {
    const gid = b.dataset.game;
    // Games open in full screen. The browser only allows that straight from a click, so it is asked for here.
    b.addEventListener('click', () => { if (!b.hasAttribute('data-standalone')) setFull(true); openGame(gid); });
    // Start downloading a game as soon as the player shows interest in it.
    const warm = () => load(gid).catch(() => {});
    b.addEventListener('pointerenter', warm, { once: true });
    b.addEventListener('focus', warm, { once: true });
    b.addEventListener('touchstart', warm, { once: true, passive: true });
  });
  $('#back').addEventListener('click', () => { if (!askLeave()) closeGame(); });
  let closingFromBack = false;
  window.addEventListener('popstate', (e) => {
    const talk = window.JurtuTalk; if (talk && talk.box && talk.box.back(e)) return; // Only the chat window (js/talk-box.js) was closed.
    if (ownBacks) {
      // The step back that closeGame asked for has arrived: it is not the player's back button. If the player already
      // opened another game in the meantime, that game stays open and gets a history step of its own.
      ownBacks--;
      if (!screen.hidden && !(history.state && history.state.arcadeGame)) { try { history.pushState({ arcadeGame: 1 }, ''); } catch (e) {} }
      return;
    }
    if (screen.hidden) {
      // The browser's Forward button, back onto the step of a game that is already closed: step off it again.
      if (history.state && history.state.arcadeGame) { try { history.back(); ownBacks++; } catch (e) {} }
      return;
    }
    if (askLeave()) { try { history.pushState({ arcadeGame: 1 }, ''); } catch (e) {} return; } // A try in Jurtu Rivals: the game stays open.
    if (touch && phase === 'play' && game && !game.dom) {
      // Phones and tablets: a back swipe in the middle of a run (easy to do by mistake from the left edge of an
      // iPhone, steering with a thumb) pauses the game and keeps it open. Going back again leaves.
      try { history.pushState({ arcadeGame: 1 }, ''); } catch (e) {}
      pause(); $('#ovp').textContent = 'Go back again to leave the game.';
      return;
    }
    closingFromBack = true; try { closeGame(); } finally { closingFromBack = false; }
  });
  // While a game is open, a finger moving anywhere on the game screen never scrolls or drags the page
  // (on iPhones a swipe that missed the game used to scroll the page or slide the whole screen away).
  // At game over the screen can still scroll, to reach Play next and the top 10.
  document.addEventListener('touchmove', (e) => { if (phase === 'play' && isFull() && !screen.hidden && e.cancelable) e.preventDefault(); }, { passive: false });

  /* ---------- Daily challenge box on the front page and on games/ladder.html ---------- */
  const dailyBox = $('#daily');
  let dailyShown = '';
  function paintDaily() {
    const day = today(), gid = dailyGame(day);
    if (!dailyBox) return; // The box (_includes/daily-box.html) is only on the front page and on Word Ladder's own page.
    // Word Ladder is only the daily, not a game in the list, so it has no card: its name and picture are in the box itself.
    dailyBox.style.setProperty('--c', 'var(--lime)');
    $('#dday').textContent = new Date(day + 'T12:00:00Z').toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' }).toUpperCase();
    dailyBox.hidden = false;
    // Today's two words and par come from the game file, and so does this device's result for today.
    const words = $('#dwords'), lead = $('#dlead');
    if (dailyShown !== day) { words.textContent = lead.textContent = '\u00a0'; } // Not empty: the lines keep their room.
    dailyShown = day;
    load(gid).then((g) => {
      if (dailyShown !== day) return;
      const p = g.daily(day), r = g.result(day);
      words.textContent = p.start.toUpperCase() + ' TO ' + p.target.toUpperCase() + ' ';
      const par = document.createElement('span'); par.className = 'dpar'; par.textContent = 'PAR ' + p.par; words.appendChild(par);
      lead.textContent = !r ? 'Not climbed yet today.'
        : r.ok ? 'You did it in ' + r.n + ' step' + (r.n === 1 ? '' : 's') + ' for ' + r.s.toLocaleString('en') + ' points. A new ladder comes at midnight.'
          : 'You gave up today. A new ladder comes at midnight.';
      $('#dplay').textContent = r ? '✓ DONE TODAY' : '▶ PLAY';
      $('#dplay').disabled = !!r;
    }).catch(() => { if (dailyShown === day) lead.textContent = 'Could not load today\'s ladder. Check your connection.'; });
  }
  // Today's ladder already played on this device (js/games/ladder.js saves each day's first result there).
  const doneToday = (day) => { try { return !!(JSON.parse(localStorage.getItem('arcade:ladder-days') || '{}') || {})[day]; } catch (e) { return false; } };
  function openDaily() {
    const day = today();
    if (doneToday(day)) { refreshMenu(); if (dailyBox) dailyBox.scrollIntoView({ block: 'center' }); return; } // One try a day.
    setFull(true); openGame(dailyGame(day), day);
  }
  if (dailyBox) $('#dplay').addEventListener('click', openDaily);
  // The page can stay open past midnight (a tab, the home screen app): then the box shows the new day's ladder.
  const newDay = () => { if (dailyBox && !document.hidden && !home.hidden && dailyShown && dailyShown !== today()) paintDaily(); };
  document.addEventListener('visibilitychange', newDay);
  setInterval(newDay, 60000);
  // The box is on two pages. Back to one of them with the browser's Back button: the ladder may have been played on the other.
  window.addEventListener('pageshow', (e) => { if (e.persisted && screen.hidden && isFull()) setFull(false); if (e.persisted && !home.hidden) paintDaily(); });

  /* ---------- Full screen ---------- */
  // Uses the browser's Fullscreen API. Where that is missing (iPhone Safari), the game screen is
  // instead stretched over the whole page, which still hides the rest of the site.
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  const isFull = () => screen.classList.contains('full');
  // The height left for the game in full screen, after the buttons and score at the top.
  function room() {
    const cs = getComputedStyle(screen), gap = parseFloat(cs.rowGap) || 0;
    let h = screen.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 12; // 12 = the frame around the stage
    [...screen.children].forEach((el) => {
      if (el === stage || el.hidden) return;
      if (phase === 'over' && (el === next || el === board.el)) return; // At game over the screen scrolls, so these two take no room from the game.
      if (touch && !el.offsetParent) return; // Phones and tablets: the bar down the side (fixed) and the hidden keyboard line take no height.
      h -= el.offsetHeight + gap;
    });
    return h;
  }
  // For a game that takes the shape of the screen (Dunk Duel): the room it has, or null when it is not in full screen.
  function roomFor() {
    if (!isFull() || screen.hidden) return null;
    const cs = getComputedStyle(screen);
    return { w: screen.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 6, h: room() }; // 6 = the frame at the sides
  }
  // Tells an upright game that the phone was turned (see wide() at the top). The size is the one css/arcade.css uses for a phone held sideways.
  function shape() {
    if (!game || !game.wide) return;
    const on = touch && innerWidth > innerHeight && innerHeight <= 520 ? roomFor() : null;
    const r = on && on.h > 0 ? clamp(Math.round(on.w / on.h * 50) / 50, 1.5, 2.4) : 0;
    if (r === (game.side || 0)) return;
    game.side = r;
    game.wide(r); freeLayers(); // Its cached drawings have the old size.
  }
  function fit() {
    // In full screen a canvas game grows as big as it can while keeping its shape.
    if (!game) return;
    shape();
    screen.classList.toggle('fills', !!game.fills);
    if (game.dom) {
      // A game that fills the screen (Higher or Lower) gets all the room under the bar.
      const mem = $('#mem'); mem.style.height = '';
      if (game.fills) {
        const h = isFull() ? Math.max(200, Math.floor(room())) : 560;
        mem.style.height = h + 'px'; stage.style.maxWidth = Math.round(h * 2.9) + 'px';
        return;
      }
      // A square board (Memory) shrinks to fit a short screen, so no row is cut off. On a phone held sideways it is 1.9 times as wide
      // as high (the same number as for .mem in css/arcade.css).
      // On a tablet (fingers, and at least 600 px each way) the board gets bigger.
      const cap = touch && Math.min(innerWidth, innerHeight) >= 600 ? 720 : 520, wide = game.side ? 1.9 : 1;
      stage.style.maxWidth = (game.square && isFull() ? Math.max(220, Math.min(cap, Math.floor(room())) * wide) : cap) + 'px';
      return;
    }
    // A game that takes the shape of the screen, on a phone that was turned: the canvas gets the new shape first, then its place is measured.
    const turned = Math.abs(cv.width / cv.height - game.W / game.H) > 0.02;
    if (turned) { cv.width = Math.round(game.W * dpr); cv.height = Math.round(game.H * dpr); }
    let scale = 1;
    if (isFull()) {
      const w = Math.max(coach ? 130 : 160, Math.floor(room() * game.W / game.H)); // coach: Jurtu's strip takes some of the height.
      stage.style.maxWidth = w + 'px';
      scale = Math.max(1, cv.clientWidth / game.W);
    } else stage.style.maxWidth = game.W + 'px';
    // Draw with more pixels when the game is shown bigger, so it stays sharp.
    // ... and with fewer when the game runs slowly on this computer (see "Softer" above), but never under half a pixel each.
    // Full screen, never more pixels than the screen has there: an upright game on a phone held sideways is shown small.
    const ratio = window.devicePixelRatio || 1, most = isFull() && cv.clientWidth ? ratio * cv.clientWidth / game.W : 4;
    const d = Math.max(0.5, Math.min(Math.min(ratio, 2) * scale, most, 4) * (game.ownQuality ? 1 : SOFT[speed.level]));
    if (Math.abs(d - dpr) > 0.05 || turned) {
      dpr = d; cv.width = Math.round(game.W * dpr); cv.height = Math.round(game.H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (phase !== 'idle' && phase !== 'crashed') paint(); // Not a game that was just closed: a 3D game would build its whole scene again.
    }
  }
  function paintFull() {
    const on = isFull();
    document.documentElement.classList.toggle('lock', on);
    fit();
  }
  // iPhones and iPads never use the browser's full screen; there the game screen just fills the window, like on iPhone Safari.
  // iPhones don't have it for web pages. iPads do, but there Safari puts its own ✕ over ◀ BACK, a swipe down leaves full
  // screen (which closed the game in the middle of play), and quick taps in a game bring up Safari's "Typing in Full Screen"
  // warning over the game. (An iPad says it is a Mac, so it is told apart by its touch screen.)
  const APPLE_TOUCH = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function askFull() {
    const root = document.documentElement, req = root.requestFullscreen || root.webkitRequestFullscreen;
    if (APPLE_TOUCH) return;
    if (navigator.userActivation && !navigator.userActivation.isActive) return; // No tap yet, so the browser would say no.
    if (req && !fsEl()) { try { const p = req.call(root); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
  }
  function setFull(on) {
    if (on === isFull()) return;
    screen.classList.toggle('full', on);
    paintFull();
    try {
      if (on) askFull();
      else if (fsEl()) {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        ownExit = true; // The site itself is leaving full screen (a game was closed), not the player with Esc.
        const p = exit.call(document); if (p && p.catch) p.catch(() => { ownExit = false; }); // Refused: no full screen event will come.
      }
    } catch (e) {}
  }
  // Games always play in full screen. In real full screen the browser keeps the Esc key for itself, so the page
  // never sees it. Leaving full screen that way (Esc, or the phone's own gesture) closes the game and goes back to the front page.
  // When the site itself left full screen (closeGame), nothing is closed: if the player already opened another game in the
  // meantime, that game stays open and full screen is asked for again.
  // Going to another tab or app also ends full screen (the browser tells us just before, or not until the player is back).
  // That is not the player leaving the game: it stays open, paused, and Resume goes back to full screen.
  let ownExit = false, away = false;
  document.addEventListener('visibilitychange', () => { away = !fsEl(); });
  const onFsChange = () => {
    if (fsEl() === document.documentElement && !isFull()) { // The game was closed before the browser had finished going full screen.
      ownExit = true;
      const x = (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      if (x && x.catch) x.catch(() => { ownExit = false; });
      return;
    }
    if (!fsEl() && ownExit) { ownExit = false; if (!screen.hidden && isFull()) askFull(); fit(); return; }
    if (fsEl()) away = false;
    else if (isFull() && !screen.hidden && (away || !document.hasFocus())) { away = false; pause(); fit(); return; }
    // Esc with one of the boxes open over the game: that was meant for the box, not for the game.
    if (!fsEl() && isFull() && !screen.hidden && $(BOXES)) { const g = $(BOXES).querySelector('.sguest'); if (g) g.click(); fit(); return; }
    if (!fsEl() && isFull()) { if (!screen.hidden) { if (askLeave()) fit(); else closeGame(); } else { screen.classList.remove('full'); paintFull(); } } else fit();
  };
  document.addEventListener('fullscreenchange', onFsChange);
  document.addEventListener('webkitfullscreenchange', onFsChange);
  window.addEventListener('resize', fit);
  // A phone turned sideways can tell the page its new size a moment after the resize, so the game is fitted again then.
  window.addEventListener('orientationchange', () => setTimeout(fit, 400));

  /* ---------- iPhones and iPads ---------- */
  if (APPLE_TOUCH) {
    // Safari zooms the whole page in when a box with small letters (the leaderboard name and PIN) is tapped, and stays
    // zoomed in afterwards, so the game no longer fits. maximum-scale=1 stops only that zoom: iPhones and iPads still
    // let people pinch to zoom on purpose (on the front page and the info pages).
    const vp = document.querySelector('meta[name="viewport"]');
    if (vp && !/maximum-scale/.test(vp.content)) vp.content += ', maximum-scale=1';
    // While a game is open, a pinch (two fingers, like steering with both thumbs) must not zoom the page. A page that was
    // zoomed in before the game was opened can still be pinched back.
    ['gesturestart', 'gesturechange'].forEach((t) => document.addEventListener(t, (e) => { if (isFull() && !screen.hidden && !(window.visualViewport && visualViewport.scale > 1.02)) e.preventDefault(); }, { passive: false }));
  }

  /* ---------- Input ---------- */
  const GAME_KEYS = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  document.addEventListener('keydown', (e) => {
    if (screen.hidden || $(BOXES)) return; // With one of the boxes open, keys belong to the box (Esc closes it, not the game).
    const onButton = document.activeElement && document.activeElement.tagName === 'BUTTON' && !$('#mem').contains(document.activeElement); // A card or answer button of the finished game keeps the focus after a click.
    if (document.activeElement && document.activeElement.tagName === 'INPUT') return; // Typing a leaderboard name.
    if (e.code === 'Escape') { if (phase === 'play' && game.esc && game.esc()) return; if (!askLeave()) closeGame(); return; } // esc(): a game can use Esc to close a box of its own first.
    if (phase === 'play') {
      if (e.code === 'KeyP' && !game.typing) { if (!e.repeat) pause(); return; } // In a typing game (Word Guesser) P is a letter.
      if (GAME_KEYS.includes(e.code) && !game.dom) e.preventDefault();
      if (game.key) { held.set(e.code, e.key); feed('key', e, true); }
    } else if (!ov.hidden && !onButton && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      if (trying && phase === 'over' && e.code === 'Space') return; // Many games are played with Space: one tap too many must not use up the next try.
      if (!e.repeat && ovAction && !justOver()) ovAction();
    } else if (e.code === 'KeyP' && phase === 'paused' && !e.repeat) play();
  });
  document.addEventListener('keyup', (e) => {
    // On a Mac no "up" comes for a key that is let go while Cmd is down, so everything is let go when Cmd comes up.
    if (e.key === 'Meta') { if (phase === 'play') letGo(); return; }
    held.delete(e.code); if (phase === 'play' && game && game.key) feed('key', e, false);
  });
  // Keys and fingers that are down when the game pauses (or the window loses focus) never send their "up" to the game,
  // so the game would keep steering, holding or dragging after it resumes. Let go of them all here.
  const held = new Map();
  let fingerDown = false;
  function letGo() {
    if (!game) return;
    if (game.cancel) game.cancel(); // What the player was holding is dropped, not let go of (see cancel() at the top).
    if (game.key) held.forEach((key, code) => feed('key', { code, key, repeat: false, preventDefault() {} }, false));
    held.clear();
    if (fingerDown && game.press) feed('press', false);
    noFingers();
  }
  function noFingers() { fingerDown = false; swipeStart = null; finger = null; fingers.clear(); resting.clear(); swipes.clear(); anyFinger = null; }
  window.addEventListener('blur', () => { if (phase === 'play') letGo(); });

  const toGame = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * game.W, y: (e.clientY - r.top) / r.height * game.H }; };
  let swipeStart = null;
  // finger: the one that plays (the newest that landed on the game). The others are ignored, except in games with twoThumbs.
  // fingers: where every finger on the game is, for the thumb that takes over in a 'steer' or 'fire' game.
  // resting: fingers beside the game that landed while another one was playing.
  let finger = null;
  const fingers = new Map(), resting = new Map();
  const DRAG = 14; // Pixels a finger has to move before it takes the game over. A thumb that lies still trembles a little.
  // A right click (two fingers on a trackpad) would open the browser's menu over the running game.
  screen.addEventListener('contextmenu', (e) => { if (phase === 'play' && !(e.target.closest && e.target.closest('a, input'))) e.preventDefault(); });
  const cvDown = (e) => {
    if (phase !== 'play' || (e.pointerType === 'mouse' && e.button > 0)) return;
    e.preventDefault();
    if (finger !== null && finger !== e.pointerId && game.second && game.second(toGame(e))) return; // The first finger goes on.
    // Keep getting this finger's events even if it slides off the game screen, so a held jump or drag always ends.
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    if (SWIPE_ANYWHERE.has(id)) { swipes.set(e.pointerId, { x: e.clientX, y: e.clientY, moved: false }); return; }
    if (game.twoThumbs === 'fire' && fingers.size) { fingers.set(e.pointerId, e); feed('press', true, e); return; } // Another thumb is down: this one shoots, until it drags.
    finger = e.pointerId; anyFinger = null; fingers.set(e.pointerId, e);
    fingerDown = true;
    if (game.press) feed('press', true, e); // e: for a game that times the tap itself (Start Lights).
    if (game.point) feed('point', toGame(e));
    if (game.swipe || game.tap) swipeStart = { x: e.clientX, y: e.clientY, moved: false };
  };
  cv.addEventListener('pointerdown', cvDown);
  cv.addEventListener('pointermove', (e) => {
    if (phase !== 'play') return;
    const rest = resting.get(e.pointerId), from = fingers.get(e.pointerId);
    if (rest) {
      const far = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) > DRAG, other = fingers.get(finger);
      if (other && rest.other && far(other, rest.other)) resting.set(e.pointerId, { at: e, other }); // The other one drags: it plays.
      else if (far(e, rest.at)) { resting.delete(e.pointerId); cvDown(e); }
      return;
    }
    if (from) {
      // Two thumbs, one moves and one shoots: whichever drags is the one that moves the ship.
      if (game.twoThumbs === 'fire' && e.pointerId !== finger) { if (Math.abs(e.clientX - from.clientX) < DRAG) return; finger = e.pointerId; fingerDown = true; }
      fingers.set(e.pointerId, e);
    }
    // Only the finger that plays. (With none down it is a mouse that moves; a finger beside the game has its own handler above.)
    if (finger !== null ? e.pointerId !== finger : anyFinger !== null) return;
    if (waitTap && finger === null) return; // A mouse that only moves over the game doesn't start it (see READY_MORE).
    if (game.point) feed('point', toGame(e));
    if (swipeStart) {
      const dx = e.clientX - swipeStart.x, dy = e.clientY - swipeStart.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) > 24) { if (game.swipe) feed('swipe', dx, dy); swipeStart = { x: e.clientX, y: e.clientY, moved: true }; }
    }
  });
  const release = (e) => {
    fingers.delete(e.pointerId); resting.delete(e.pointerId);
    if (e.pointerId !== finger) return;
    finger = null;
    const was = fingerDown, gone = e.type === 'pointercancel'; fingerDown = false; // gone: the phone took the finger away, the player didn't lift it.
    if (gone && was && phase === 'play' && game && game.cancel) game.cancel();
    if (phase === 'play' && game && game.tap && swipeStart && !swipeStart.moved && !gone) feed('tap');
    swipeStart = null;
    if (was && !gone && phase === 'play' && game && game.letGoAt && game.point) feed('point', toGame(e));
    if (was && phase === 'play' && game && game.press) feed('press', false);
    if (phase === 'play' && game && game.twoThumbs === 'steer' && fingers.size + resting.size) { // The other thumb is still down: it steers now.
      const other = [...fingers.values(), ...[...resting.values()].map((r) => r.at)].pop();
      resting.delete(other.pointerId); fingers.set(other.pointerId, other);
      finger = other.pointerId; fingerDown = true;
      if (game.press) feed('press', true, other);
      if (game.point) feed('point', toGame(other));
      if (game.swipe || game.tap) swipeStart = { x: other.clientX, y: other.clientY, moved: true };
    }
  };
  cv.addEventListener('pointerup', release);
  cv.addEventListener('pointercancel', release);
  // A game opened from a link starts without a click, so sound is switched on at the first touch or key.
  // The end of a tap (touchend, pointerup, click) is what counts on iPhones and iPads.
  ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach((t) => document.addEventListener(t, () => sfx.unlock(), { capture: true, passive: true }));
  // A game opened from a link (like the Play button on a game's own page) can only fill the window at first,
  // because browsers allow real full screen only right after a tap. So the first tap or key in the game asks for it.
  ['pointerup', 'keydown'].forEach((t) => document.addEventListener(t, (e) => { if (e.key !== 'Escape' && isFull() && !(e.target.closest && e.target.closest('button'))) askFull(); }, { capture: true }));
  document.addEventListener('visibilitychange', () => { if (document.hidden && game) pause(); });

  // A random number maker of its own, started from seed (a whole number). Same seed, same numbers.
  function seeded(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), s | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Runs make() with Math.random swapped for the world's own random numbers (from seeded()), so how many snow puffs
  // and sounds came first can't change the course. In a Daily Challenge everyone then gets the same course.
  function withRandom(r, make) { const was = Math.random; Math.random = r; try { return make(); } finally { Math.random = was; } }

  /* ---------- 3D games get ready ----------
     A 3D scene needs a small program of its own for every kind of surface. Making them takes the graphics chip a moment, on many
     Macs and phones seconds in all, and if the first picture asks for all of them at once, the page stands still that long. So
     a 3D game asks ready3d() at the start of every draw(), and shows its loading text until it says 1:
       const on = failed ? 0 : ready3d(G && G.r, G && G.scene, G && G.cam, () => this.picture());
       if (on < 1) { ...the loading text...; bar3d(on, W / 2, H / 2 + 22); return; }
       this.picture(); // Puts everything in its place and calls G.r.render(G.scene, G.cam).
     Every time it does a few milliseconds of work, the rest goes on in the background:
     1. A rehearsal: picture() is called once while nothing is really drawn, to find out what the first picture needs.
     2. It starts the programs: all at once in browsers that make them in the background, one after the other in the rest.
     3. As soon as one is ready, a single triangle is drawn with it (the chip has to prepare something for that too, and it gets
        the textures). Nobody sees that: it lands in one corner dot of a picture that the game paints over.
     When everything for the first picture is ready it says 1. What is hidden now (the cars of a race, fireworks) follows while the
     game or its menu is already on. What a game adds to its scene later is not in it.
     Without a renderer (three.js is still on its way) the bar creeps on. */
  const EYE = 29, warm3d = new WeakMap(); // EYE: a layer of the scene that only the eye below sees. warm3d: how far every scene is.
  let from3d = 0, asked3d = 0, bar3dAt = 0;
  function ready3d(r, scene, cam, picture) {
    let s = r && warm3d.get(scene); if (s === 1) return 1;
    const t = performance.now(), gl = r && r.getContext();
    if (!s || !s.shown) {
      if (t - asked3d > 1000) { from3d = t; bar3dAt = 0; }
      asked3d = t; speed.gap = 16; speed.watch = speed.slowFor = 0; // Pictures come slowly now, but that says nothing about the game (see "Softer").
      if (!r) return 0.4 * (1 - Math.exp((from3d - t) / 1500));
    }
    try {
      if (!s) { warm3d.set(scene, s = { from: t, on: picture ? 0.4 : 1, shown: !picture }); return s.on; } // The loading text comes on the screen before the work begins.
      if (!s.left) {
        const kinds = new Map(), seen = new Set(), real = r.renderBufferDirect;
        if (picture) { r.renderBufferDirect = (c, sc, g, m, o) => { seen.add(o); }; try { picture(); } finally { r.renderBufferDirect = real; } }
        scene.traverse((o) => {
          if (o.isLight && o.layers.test(cam.layers)) o.layers.enable(EYE);
          if (!o.geometry || ![].concat(o.material).every((m) => m && m.isMaterial)) return;
          const kind = [[].concat(o.material).map((m) => m.uuid), o.type, !!o.isInstancedMesh, !!o.instanceColor, o.castShadow, Object.keys(o.geometry.attributes)].join();
          if (!kinds.has(kind)) {
            const one = o.clone(false); kinds.set(kind, { one, now: false }); // A copy that uses the same corners and the same material.
            one.visible = true; one.frustumCulled = false; one.layers.set(EYE); if (one.isInstancedMesh) one.count = Math.min(1, one.instanceMatrix.count);
          }
          if (seen.has(o)) kinds.get(kind).now = true;
        });
        const all = [...kinds.values()], first = all.filter((k) => k.now), eye = cam.clone(false); eye.layers.set(EYE);
        Object.assign(s, { eye, left: [...first, ...all.filter((k) => !k.now)].map((k) => k.one), first: first.length, need: first.length, few: 2, asked: new Set(), drawn: new Set() });
        return s.on;
      }
      if (s.fence) { // Is the chip through with the last ones? The page can look without waiting for it.
        if (gl.getSyncParameter(s.fence, gl.SYNC_STATUS) !== gl.SIGNALED && t - s.at < 3000 && !gl.isContextLost()) return s.on;
        gl.deleteSync(s.fence); s.fence = null;
        s.few = s.shown ? 1 : t - s.at < 45 ? s.few * 2 : t - s.at > 150 ? 1 : s.few;
      }
      if (gl.isContextLost() || !s.left.length || t - s.from > 20000) { warm3d.set(scene, 1); return 1; }
      if (!s.need) { s.shown = true; s.on = 1; }
      if (s.shown && !s.behind && t - s.at < 250) return 1; // One at a time, and not too fast: every one is a short stop.
      const t1 = performance.now(), late = () => performance.now() - t1 > (s.shown ? 8 : 30), ask = (o) => { s.asked.add(o); r.compile(o, cam, scene); };
      const programs = (o) => [].concat(o.material).flatMap((m) => [...(r.properties.get(m).programs || new Map()).values()]);
      if (s.behind === undefined) { ask(s.left[0]); s.behind = !programs(s.left[0]).every((p) => p.isReady()); } // Not ready at once: this browser makes them in the background.
      if (s.behind) for (const o of s.left) { if (late()) break; if (!s.asked.has(o)) ask(o); }
      const now = []; let fresh = 0;
      for (let i = 0; i < s.left.length && !late();) {
        const o = s.left[i];
        if (!s.asked.has(o)) { if (s.behind) break; ask(o); }
        const mine = programs(o), news = mine.filter((p) => !s.drawn.has(p)).length;
        if (news && fresh >= s.few || !mine.every((p) => p.isReady())) { i++; continue; }
        for (const p of mine) { p.getUniforms(); s.drawn.add(p); }
        fresh += news; now.push(o); s.left.splice(i, 1); if (i < s.need) s.need--;
      }
      if (now.length) {
        const ranges = new Map(), c = r.domElement;
        for (const o of now) { const g = o.geometry; if (!ranges.has(g)) ranges.set(g, g.drawRange); if (!Array.isArray(o.material)) g.drawRange = { start: 0, count: 3 }; scene.add(o); }
        r.setScissor(0, 0, 1, 1); r.setScissorTest(true);
        try { r.render(scene, s.eye); } finally {
          r.setScissorTest(false); r.setScissor(0, 0, c.width, c.height); r.shadowMap.needsUpdate = true;
          for (const [g, d] of ranges) g.drawRange = d;
          for (const o of now) { scene.remove(o); if (o.isInstancedMesh) o.dispose(); }
        }
        s.at = t; if (s.behind && gl.fenceSync) { s.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); } // The other browsers wait with their next question anyway.
      }
      return s.on = s.shown ? 1 : 0.4 + 0.59 * (1 - s.need / (s.first || 1));
    } catch (e) { console.warn(e); warm3d.set(scene, 1); return 1; } // Whatever it was: the game itself can still work, it just starts less smoothly.
  }
  // The bar under a loading text: x is its middle.
  function bar3d(on, x, y) {
    const w = 132, h = 8; bar3dAt = Math.max(bar3dAt, bar3dAt + (on - bar3dAt) * 0.25);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x - w / 2 - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = 'rgba(244,236,220,.22)'; ctx.fillRect(x - w / 2, y, w, h);
    ctx.fillStyle = C.amber; ctx.fillRect(x - w / 2, y, Math.round(w * bar3dAt), h);
  }

  /* ---------- What game files can use ---------- */
  const inFile = () => { const s = document.currentScript; return !!s && s.src.startsWith(new URL(ROOT + 'js/games/', location.href).href); };
  window.Arcade = {
    ctx, C, $, rand, clamp, font, shuffle, cached, dropLayers, store, sfx, setScore,
    // Only for the game files, while they load (each one takes them at its first line). Not for somebody who types in the browser's console.
    get over() { return inFile() ? over : undefined; }, ended,
    tween, pop, shake, calm, banner: showBanner, // Smooth animation: see "Smooth animation" above.
    seeded, withRandom, lag, touch, gfx, room: roomFor,
    playing: () => phase === 'play',
    trying: () => !!trying, // A try in Jurtu Rivals is being played.
    register(gid, g) { if (inFile()) GAMES[gid] = g; },
    // For 3D games: gives the graphics memory back when the game is closed. A game calls it from stop() with its three.js
    // renderer and forgets its scene, so the next time it is opened it builds a new one. Without this every 3D game
    // that was played stays in the phone's graphics memory until the page is closed.
    free3d(r) { try { r.dispose(); r.forceContextLoss(); r.domElement.width = r.domElement.height = 0; } catch (e) {} },
    ready3d, bar3d, // For 3D games too: see "3D games get ready" above.
    // For badges: a game reports something that happened, like Arcade.stat('ace') for a hole in one.
    stat: (kind, n = 1) => { if (coach) coach.did('stat', kind, n); else emit('stat', { id, kind, n }); },
    practice, // For js/practice.js: see "Practice" above.
    // For js/progress.js (streaks, badges, challenges).
    on, today, dailyGame, player,
    load, // Fetches a game's code without opening it (js/ladder-days.js reads the old ladders from it).
    daily: () => daily, // The day of the Daily Challenge being played, or null.
    current: () => (id && !screen.hidden ? { id, daily } : null),
    // Every game's card (the front page menu, or the hidden copy on a game page), and one game's card.
    cards: () => [...$c('.menu [data-game]')],
    card: cardOf,
    // For js/crown.js: asks the leaderboard for a game's top 10 (with the place of the name on this device). The answer
    // also goes to everyone listening to 'board'. Resolves to the answer, or null when the leaderboard can't be reached.
    scores: async (gid) => { const { data, error } = await api(boardUrl(gid)); if (error || !data || !Array.isArray(data.scores)) return null; told(gid, data); return data; },
    root: ROOT, // The site's top folder, for files a game reads (like the Higher or Lower questions).
    // For games with a board per track: show the best score for that board at the top of the game screen.
    best: paintBest,
    fmt,
    // For js/rivals.js. openTry() has to be called right in the click, or the browser doesn't allow full screen.
    openTry(gid, t) { setFull(true); openGame(gid, null, t); },
    // again(error): is this an answer that means "try this again later"?
    api, signIn, wrongPin, cleanName, oldName, again: (error) => AGAIN.test(error),
    // The profile pics, see "Profile pics". pic(): a player's. drawing(): any of them, by its own name.
    pic: picOf, drawing, myPic, keepPic, paintPics, isGold, pickPic,
    // For js/ticker.js: opens the Leaderboard page on one board (a game, or an Apex GP track). Front page only.
    boards: (bid) => { if (boards) openBoards(bid); },
    // For js/progress.js: the My badges screen gets a step in the browser's history too.
    pageStep, pageStepDone,
  };

  /* ---------- Add to home screen ---------- */
  // sw.js keeps a copy of the site, so it opens like an app from the home screen and works offline after the first visit.
  // It is started once the page has finished loading, so saving that copy never slows down the page itself.
  if ('serviceWorker' in navigator) {
    const sw = navigator.serviceWorker, start = () => sw.register(ROOT + 'sw.js').catch(() => {});
    if (document.readyState === 'complete') start(); else window.addEventListener('load', start, { once: true });
    // On a very first visit sw.js takes over a few seconds in. It is then told which files the page had downloaded before
    // that (a game someone opened right away, say), so it saves those too and that game also works offline.
    if (!sw.controller) sw.addEventListener('controllerchange', () => {
      try { sw.controller.postMessage({ loaded: performance.getEntriesByType('resource').map((r) => r.name) }); } catch (e) {}
    }, { once: true });
  }

  /* ---------- A newer version of the site ---------- */
  // Someone who keeps the site open in a tab, or as a home screen app, would keep the old version until they close it.
  // So when they come back to it, it asks version.json (it changes every time the site is published) if there is a newer one.
  // If there is, the page reloads, but only on the front page, so nobody loses a game. In a game it waits until they're back on the front page.
  // Without ?play=... in the address: with it the game that was just closed would open again.
  const reloadIfNewer = () => {
    if (!newer || home.hidden) return;
    if ($(BOXES) || /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName)) return; // Not while somebody is typing or picking.
    if (/[?&](play|board|daily|profile)\b/.test(location.search)) location.replace(location.pathname.replace(/^\/{2,}/, '/') + location.hash); else location.reload();
  };
  // quiet: only find out, without loading the page again.
  async function checkVersion(quiet) {
    if (!/^\?v=\d+$/.test(VERSION) || Date.now() - lastCheck < 60000) return; // At most once a minute. A copy on your own computer has no version.
    lastCheck = Date.now();
    try {
      const { v } = await (await fetch(ROOT + 'version.json', { cache: 'no-store', signal: window.AbortSignal && AbortSignal.timeout ? AbortSignal.timeout(2000) : undefined })).json();
      if (/^\d+$/.test(v) && +v > +VERSION.slice(3)) { newer = true; if (!quiet) reloadIfNewer(); }
    } catch (e) { /* Offline: try again next time. */ }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { reloadIfNewer(); checkVersion(); } });
  on('home', reloadIfNewer);
  const installBtn = $('#install'), installTip = $('#itip');
  if (installBtn) { // The button is only on the front page.
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    let installAsk = null;
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installAsk = e; installBtn.hidden = false; });
    window.addEventListener('appinstalled', () => { installBtn.hidden = true; installTip.hidden = true; if (window.track) window.track('app_installed'); });
    // iPhones and iPads never offer the install prompt, so there the button shows how to do it by hand.
    const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (apple && !standalone) installBtn.hidden = false;
    installBtn.addEventListener('click', async () => {
      if (!installAsk) { installTip.hidden = !installTip.hidden; return; }
      installAsk.prompt();
      try { await installAsk.userChoice; } catch (e) {}
      installAsk = null; installBtn.hidden = true;
    });
  }

  refreshMenu();
  if (player.get()) { swapSaves(player.get().name); sync(); }
  keepCookie(true);
  // Old links and bookmarks open a game on the front page as ?play=<game>. ?daily opens today's Daily Challenge.
  const RETIRED = { cube: 'rhythm' }; // Old ?play= links of a game that was replaced open the game that took its place.
  const params = new URLSearchParams(location.search), startId = RETIRED[params.get('play')] || params.get('play');
  if (PAGE) {
    // A game page starts its game right away when it was opened from Play next (#play) or a friend's challenge (?play=<game>).
    // Otherwise it waits for the Play button, so the page stays quick to load and easy to read.
    const now = location.hash === '#play' || startId === PAGE;
    if (location.hash === '#play') history.replaceState(null, '', location.pathname.replace(/^\/{2,}/, '/') + location.search); // So a copied address doesn't start the game.
    if (now && cardOf(PAGE)) { setFull(true); openGame(PAGE); }
  } else if (params.has('daily')) openDaily();
  else if (params.has('board') && !params.has('beat')) openBoards(params.get('board')); // With beat= it is a friend's challenge on that board (Apex GP track, Smoothie Slice mode): the game opens.
  else if (startId && document.querySelector('[data-game="' + CSS.escape(startId) + '"]')) { setFull(true); openGame(startId); }
  else maybeAskSignIn();
  // A game that a link opened starts by itself. If Google's cookie message comes over it (visitors in Europe), it waits.
  if (isFull()) { let n = 0; const t = setInterval(() => { if (cookieBoxOpen() && phase === 'play') { pause(); clearInterval(t); } else if (++n > 60) clearInterval(t); }, 250); }
})();
