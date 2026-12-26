/* Rhythm Jumper (game id "rhythm"): a one-button neon platformer where every jump is on the music.
   Loaded on demand by js/arcade.js the first time the game is opened.

   How it fits together
   - The runner moves right on its own at 4 tiles a beat, so the player's x (in tiles) is also the song position in 16th notes.
     That is what keeps the music, the obstacles and the jumps in sync: a note on 16th number n plays when the runner is at x = n.
   - A jump lasts exactly one beat on flat ground, at every tempo. Faster songs make everything faster, never different.
   - Levels are written as charts (LEVELS below): one 16-character string per bar, one character per 16th note. A letter on a
     step is a jump "cue" there, and the obstacle it needs is built from it (compile()). Then a reference run jumps on every cue
     (runRef()) and checks that it reaches the end, so every level is beatable by construction. The music plays an accent note
     on every cue, so you can hear where to jump.
   - Endless builds the same kind of bars at random as you go, and only keeps a bar if the reference run survives it.
   - Practice: checkpoints are where the reference run stands on the ground with no jump coming up for a while.

   Chart characters (a cue means "jump on this step"):
     .  nothing            s  one spike (cue)       d  two spikes (cue)       t  three spikes (cue)
     b  a block to hop over (cue)                   u  step up 1 (cue)        U  step up 2 (cue)
     n  step down 1         N  step down 2          p  gap, 3 wide (cue)      P  gap, 3.5 wide (cue)
     ~  a pulse floor that vanishes off the beat (cue)                        ^  jump pad (bounces you, no cue)
     o  a ring: tap in mid-air to jump again (cue)  f  gravity flip pad       X  a saw up high: DON'T jump here
     x  a spike on this step (no cue)               c  a coin                 y  spike + coin
     [  open a ceiling      ]  close the ceiling
   In upside-down parts (after f) everything is built on the ceiling instead, mirrored.

   Keys: Space / W / Up jump (hold to keep jumping), R restart, M or H back to the menu, P pause.
   Mouse click or tap anywhere to jump; the small buttons at the top are pause, restart and home. */
(() => {
  const A = window.Arcade;
  const { clamp, font, sfx, setScore, over, shake } = A;
  const ctx = A.ctx;

  const W = 800, H = 450;
  const TS = 32;            // Pixels per tile.
  const GY = 360;           // Screen y of world y = camera bottom.
  const PX = 200;           // Screen x of the runner's left edge.
  const STEP = 1 / 240;     // Physics step, seconds. Fixed, so a run plays out the same every time.
  const HJ = 2.4;           // Jump height, tiles.
  const PAD_K = 1.5;        // A jump pad launches 1.5x as fast as a jump: 2.25x as high, 1.5 beats in the air.
  const FLIP_K = 0.3;       // A gravity pad gives this push toward the other side.
  const SNAP = 0.3;         // Hitting a ledge this close to its top climbs onto it instead of crashing.
  const BUFFER = 0.1;       // A tap this long before landing still jumps on landing.
  const COYOTE = 0.07;      // A jump this soon after running off an edge still counts.
  const CEIL = 8;           // A ceiling opens this many tiles above the floor.
  const START = -16;        // The runner starts one bar before the chart.
  const TAU = Math.PI * 2;

  /* ---------- Physics ---------- */
  const physCache = new Map();
  function phys(bpm) {
    let P = physCache.get(bpm);
    if (!P) {
      const B = 60 / bpm;
      P = { bpm, B, v: 4 / B, g: 8 * HJ / (B * B), v0: 4 * HJ / B };
      P.vmax = 2.6 * P.v0;
      physCache.set(bpm, P);
    }
    return P;
  }
  function bpmAt(w, x) { const t = w.tempo; let i = t.length - 1; while (i > 0 && t[i].x > x) i--; return t[i].bpm; }
  // Seconds from position a to b (a <= b), following tempo changes.
  function timeBetween(w, a, b) {
    let t = 0, x = a;
    const tp = w.tempo;
    for (let i = 0; i < tp.length && x < b; i++) {
      const end = i + 1 < tp.length ? tp[i + 1].x : Infinity;
      if (end <= x) continue;
      const seg = Math.min(b, end) - x;
      t += seg / phys(tp[i].bpm).v; x += seg;
    }
    return t;
  }

  function makeWorld(bpm) {
    return {
      bpm, tempo: [{ x: -1e9, bpm }], idx: new Map(), open: [], n: 0, log: null,
      solids: [], spikes: [], saws: [], pads: [], rings: [], coins: [],
      cues: [], refs: new Map(), cps: [], err: [], finish: Infinity, minY: -5, maxY: 40, len: 0,
    };
  }
  function index(w, o, x0, x1) {
    for (let c = Math.floor(x0); c <= Math.floor(x1); c++) {
      let b = w.idx.get(c); if (!b) w.idx.set(c, b = []);
      b.push(o); if (w.log) w.log.push(c);
    }
  }
  function add(w, list, o, x0, x1) { o.id = w.n++; list.push(o); index(w, o, x0, x1); return o; }

  let qn = 0;
  const nearBuf = [];
  function near(w, x) {
    qn++; nearBuf.length = 0;
    const c0 = Math.floor(x) - 1, c1 = Math.floor(x) + 2;
    for (let c = c0; c <= c1; c++) {
      const b = w.idx.get(c);
      if (b) for (let i = 0; i < b.length; i++) { const o = b[i]; if (o.q !== qn) { o.q = qn; nearBuf.push(o); } }
    }
    for (const o of w.open) if (o.q !== qn) { o.q = qn; nearBuf.push(o); }
    return nearBuf;
  }

  // A pulse floor is there on the beat and gone in the middle of each beat (counted from its cue).
  function pulseOn(s, px) { let f = ((px - s.pulse) / 4) % 1; if (f < 0) f += 1; return f < 0.25 || f >= 0.75; }
  function circBox(cx, cy, r, x0, y0, x1, y1) { const dx = clamp(cx, x0, x1) - cx, dy = clamp(cy, y0, y1) - cy; return dx * dx + dy * dy < r * r; }
  // A spike is checked as three stacked boxes, roughly its triangle.
  const SPK = [[0.2, 0.8, 0, 0.25], [0.32, 0.68, 0.25, 0.5], [0.43, 0.57, 0.5, 0.75]];
  function spikeHit(o, x0, x1, y0, y1) {
    for (let i = 0; i < 3; i++) {
      const s = SPK[i], a = o.d > 0 ? o.y + s[2] : o.y - s[3], b = o.d > 0 ? o.y + s[3] : o.y - s[2];
      if (x1 > o.x + s[0] && x0 < o.x + s[1] && y1 > a && y0 < b) return true;
    }
    return false;
  }

  function newPlayer(x, y, gs) { return { x, y, vy: 0, gs, ground: true, coy: COYOTE, buf: 0, hold: false, dead: null, ring: -1, pad: -1, done: false, t: 0, pressX: null }; }
  const snap = (p) => ({ x: p.x, y: p.y, vy: p.vy, gs: p.gs, ground: p.ground, coy: p.coy, ring: p.ring, pad: p.pad, t: p.t });

  // One physics step for the runner. ev (optional) collects what happened: jump, ring, land, pad, flip, coin, dead.
  function step(p, w, h, ev, got) {
    const P = phys(bpmAt(w, p.x));
    p.t += h;
    p.x += P.v * h;
    if (p.buf > 0) p.buf -= h;
    const objs = near(w, p.x);
    if ((p.ground || p.coy > 0) && (p.buf > 0 || p.hold)) {
      p.vy = p.gs * P.v0; p.ground = false; p.coy = 0; p.buf = 0;
      if (ev) ev.jump = true;
    } else if (p.buf > 0) {
      for (const o of objs) {
        if (o.k === 'R' && o.id !== p.ring && circBox(o.x, o.y, 0.65, p.x + 0.06, p.y, p.x + 0.94, p.y + 1)) {
          p.vy = p.gs * P.v0; p.buf = 0; p.ring = o.id; p.coy = 0;
          if (ev) ev.ring = o;
          break;
        }
      }
    }
    p.vy -= p.gs * P.g * h;
    if (p.vy < -P.vmax) p.vy = -P.vmax; else if (p.vy > P.vmax) p.vy = P.vmax;
    p.y += p.vy * h;
    const was = p.ground;
    p.ground = false;
    const x0 = p.x + 0.06, x1 = p.x + 0.94;
    for (const o of objs) {
      if (o.k !== 'S' || x1 <= o.x0 || x0 >= o.x1 || p.y + 1 <= o.y0 || p.y >= o.y1) continue;
      if (o.pulse !== undefined && !pulseOn(o, p.x)) continue;
      if (p.gs > 0 && p.y >= o.y1 - SNAP) {
        p.y = o.y1;
        if (p.vy <= 0) { p.vy = 0; p.ground = true; }
      } else if (p.gs < 0 && p.y + 1 <= o.y0 + SNAP) {
        p.y = o.y0 - 1;
        if (p.vy >= 0) { p.vy = 0; p.ground = true; }
      } else { p.dead = o; if (ev) ev.dead = o; return; }
    }
    if (p.ground) { p.coy = COYOTE; if (!was && ev) ev.land = true; } else p.coy -= h;
    const hx0 = p.x + 0.18, hx1 = p.x + 0.82, hy0 = p.y + 0.15, hy1 = p.y + 0.85;
    for (const o of objs) {
      if (o.k === 'K') { if (spikeHit(o, hx0, hx1, hy0, hy1)) { p.dead = o; if (ev) ev.dead = o; return; } }
      else if (o.k === 'W') { if (circBox(o.x, o.y, o.r, hx0, hy0, hx1, hy1)) { p.dead = o; if (ev) ev.dead = o; return; } }
      else if (o.k === 'P') {
        if (o.id === p.pad || x1 <= o.x + 0.1 || x0 >= o.x + 0.9) continue;
        const a = o.d > 0 ? o.y : o.y - 0.35, b = o.d > 0 ? o.y + 0.35 : o.y;
        if (p.y + 1 <= a || p.y >= b) continue;
        p.pad = o.id; p.ground = false; p.coy = 0;
        if (o.flip) { p.gs = -p.gs; p.vy = -p.gs * FLIP_K * P.v0; if (ev) ev.flip = o; }
        else { p.vy = p.gs * PAD_K * P.v0; if (ev) ev.pad = o; }
      } else if (o.k === 'C' && got && !got[o.i] && circBox(o.x, o.y, 0.5, x0, p.y, x1, p.y + 1)) { got[o.i] = 1; if (ev) ev.coin = o; }
    }
    if (p.y < w.minY || p.y > w.maxY) { p.dead = 'fall'; if (ev) ev.dead = 'fall'; return; }
    if (p.x >= w.finish) p.done = true;
  }

  /* ---------- Building a level from its chart ---------- */
  const GROUND_CUES = 'sdtbuUpP~';
  // The builder keeps the floor (and a ceiling, when there is one) as open segments that grow until something cuts them.
  function makeGen(bpm) {
    const w = makeWorld(bpm);
    const g = { w, gs: 1, floor: null, ceil: null, x: 0, p: newPlayer(START, 0, 1), events: [], coinN: 0, cueN: 0 };
    g.floor = openSeg(w, START - 30, 0, false);
    return g;
  }
  function openSeg(w, x0, h, top) {
    const s = { k: 'S', x0, x1: Infinity, y0: top ? h : h - 8, y1: top ? h + 12 : h, kind: top ? 'ceil' : 'floor', h };
    s.id = w.n++; w.open.push(s); w.solids.push(s);
    return s;
  }
  function closeSeg(w, s, x1) {
    s.x1 = Math.max(s.x0, x1);
    const i = w.open.indexOf(s); if (i >= 0) w.open.splice(i, 1);
    if (s.x1 > s.x0) index(w, s, s.x0, s.x1 - 1e-6);
  }
  // Ends the current surface at x and starts a new one at height h from x2.
  function cut(g, x, h, x2 = x) {
    const top = g.gs < 0, cur = top ? g.ceil : g.floor;
    closeSeg(g.w, cur, x);
    const s = openSeg(g.w, x2, h, top);
    if (top) g.ceil = s; else g.floor = s;
    return s;
  }
  const surf = (g) => (g.gs > 0 ? g.floor : g.ceil);
  const wy = (g, local) => (g.gs > 0 ? g.floor.h + local : g.ceil.h - local);

  // Places what a bar's characters build (everything but rings and coins, which go where the reference run is).
  function buildBar(g, bar, x0) {
    const w = g.w;
    for (let i = 0; i < bar.length; i++) {
      const ch = bar[i], x = x0 + i;
      if (ch === '.') continue;
      const S = surf(g);
      if (!S) { w.err.push('No surface at ' + x + ' (' + ch + ')'); continue; }
      const spike = (cx) => add(w, w.spikes, { k: 'K', x: cx, y: S.h, d: g.gs }, cx, cx + 1);
      switch (ch) {
        case 's': spike(x + 2); break;
        case 'd': spike(x + 1.5); spike(x + 2.5); break;
        case 't': spike(x + 1); spike(x + 2); spike(x + 3); break;
        case 'x': case 'y': spike(x); break;
        case 'b': {
          const y0 = g.gs > 0 ? S.h : S.h - 1;
          add(w, w.solids, { k: 'S', x0: x + 3, x1: x + 4, y0, y1: y0 + 1, kind: 'block' }, x + 3, x + 4 - 1e-6);
          break;
        }
        case 'u': case 'U': cut(g, x + 3, S.h + (ch === 'u' ? 1 : 2) * g.gs); break;
        case 'n': cut(g, x + 1, S.h - g.gs); break;
        case 'N': cut(g, x + 1, S.h - 2 * g.gs); break;
        case 'p': cut(g, x + 1, S.h, x + 4); break;
        case 'P': cut(g, x + 0.75, S.h, x + 4.25); break;
        case '~': {
          closeSeg(w, S, x + 1);
          const top = g.gs < 0;
          add(w, w.solids, { k: 'S', x0: x + 1, x1: x + 3, y0: top ? S.h : S.h - 8, y1: top ? S.h + 12 : S.h, kind: top ? 'ceil' : 'floor', pulse: x, h: S.h }, x + 1, x + 3 - 1e-6);
          const s = openSeg(w, x + 3, S.h, top);
          if (top) g.ceil = s; else g.floor = s;
          break;
        }
        case '^': add(w, w.pads, { k: 'P', x, y: S.h, d: g.gs, flip: false }, x, x + 1); break;
        case 'f':
          add(w, w.pads, { k: 'P', x, y: S.h, d: g.gs, flip: true }, x, x + 1);
          if (g.gs > 0 && !g.ceil) g.ceil = openSeg(w, x - 12, g.floor.h + CEIL, true);
          if (g.gs < 0 && !g.floor) w.err.push('Flip down with no floor at ' + x);
          g.gs = -g.gs;
          break;
        case 'X': add(w, w.saws, { k: 'W', x: x + 2.5, y: wy(g, 2.9), r: 0.55 }, x + 1.9, x + 3.1); break;
        case '[': if (!g.ceil) g.ceil = openSeg(w, x, g.floor.h + CEIL, true); break;
        case ']':
          if (g.gs < 0) w.err.push('Closing the ceiling while upside down at ' + x);
          else if (g.ceil) { closeSeg(w, g.ceil, x); g.ceil = null; }
          break;
        case 'o': case 'c': break;
        default: w.err.push('Unknown chart character ' + ch + ' at ' + x);
      }
      if (GROUND_CUES.includes(ch)) g.events.push({ x, k: 'g', ch });
      else if (ch === 'o') g.events.push({ x, k: 'r', ch });
      if (ch === 'c' || ch === 'y') g.events.push({ x, k: 'c', ch });
      const F = g.floor;
      if (F && (F.h < 0 || F.h > 5)) w.err.push('Floor out of range at ' + x);
      if (g.ceil && F && g.ceil.h - F.h < 4) w.err.push('Ceiling too low at ' + x);
    }
  }

  // Runs the reference runner (it jumps on every cue) up to position xEnd, placing rings and coins on its way.
  function runRef(g, xEnd) {
    const w = g.w, p = g.p, ev = {};
    let k = 0, pend = null;
    while (k < g.events.length && g.events[k].x < p.x) k++;
    while (!p.dead && !p.done) {
      const P = phys(bpmAt(w, p.x)), xn = p.x + P.v * STEP;
      if (xn > xEnd) break; // The next bar's cues may sit right on xEnd: leave them for the next call.
      while (k < g.events.length && g.events[k].x <= xn) {
        const e = g.events[k++];
        const cy = p.y + 0.5 + p.vy * ((e.x - p.x) / P.v);
        if (e.k === 'c') {
          add(w, w.coins, { k: 'C', x: e.x + 0.5, y: cy, i: g.coinN++ }, e.x - 0.1, e.x + 1.1);
          continue;
        }
        if (e.k === 'r') {
          if (p.ground) w.err.push('Ring cue on the ground at ' + e.x);
          add(w, w.rings, { k: 'R', x: e.x + 0.5, y: cy }, e.x - 0.3, e.x + 1.3);
        }
        w.cues.push({ x: e.x, k: e.k, n: g.cueN++, t: p.t + (e.x - p.x) / P.v });
        if (e.k === 'g' && !p.ground && p.coy <= 0) pend = e; // Pressed just before landing: it must still jump (buffer).
        p.buf = BUFFER;
      }
      const before = Math.floor(p.x);
      ev.jump = false;
      step(p, w, STEP, ev, null);
      if (pend && ev.jump) pend = null;
      else if (pend && p.buf <= 0) { w.err.push('Jump cue in the air at ' + pend.x + ' (' + pend.ch + ')'); pend = null; }
      const now = Math.floor(p.x);
      if (now > before) w.refs.set(now, snap(p));
    }
    if (p.dead) w.err.push('Reference run crashed at x=' + p.x.toFixed(2) + ' (' + (p.dead.k || p.dead) + ')');
  }

  // Practice checkpoints: in each bar, the last step where the reference run is on the ground with no jump for 3 steps.
  function findCheckpoints(w, from, to) {
    const cueXs = w.cues.map((c) => c.x);
    let ci = 0;
    for (let bar = Math.ceil(from / 16); bar * 16 < to; bar++) {
      if (bar < 1) continue;
      let best = null;
      for (let x = bar * 16; x < bar * 16 + 16; x++) {
        const r = w.refs.get(x);
        if (!r || !r.ground) continue;
        while (ci < cueXs.length && cueXs[ci] < x) ci++;
        let free = true;
        for (let j = ci; j < cueXs.length && cueXs[j] < x + 4; j++) if (cueXs[j] >= x) { free = false; break; }
        if (free && w.pads.every((pd) => pd.x < x - 1 || pd.x > x + 3)) best = x;
      }
      if (best !== null) w.cps.push({ x: best, s: w.refs.get(best) });
    }
  }

  const clean = (s) => s.replace(/\s+/g, '');
  // Every third bar gets a coin at the top of its first jump, on top of the coins written in the chart.
  function addCoins(bars) {
    return bars.map((b, i) => {
      if (i % 3 !== 1 || b.includes('c') || b.includes('y')) return b;
      for (let j = 0; j <= 13; j++) if ('sdbp'.includes(b[j]) && b[j + 1] === '.' && b[j + 2] === '.') return b.slice(0, j + 2) + 'c' + b.slice(j + 3);
      return b;
    });
  }
  function compile(L) {
    const g = makeGen(L.bpm);
    const bars = addCoins(L.bars.map(clean));
    bars.forEach((b, i) => { if (b.length !== 16) g.w.err.push('Bar ' + (i + 1) + ' has ' + b.length + ' steps'); buildBar(g, b, i * 16); });
    const end = bars.length * 16;
    g.w.finish = end + 4;
    g.w.len = end;
    if (g.ceil) { closeSeg(g.w, g.ceil, end); g.ceil = null; }
    if (g.gs < 0) g.w.err.push('Level ends upside down');
    closeSeg(g.w, g.floor, end + 40);
    runRef(g, Infinity);
    if (!g.p.done && !g.p.dead) g.w.err.push('Reference run did not finish');
    findCheckpoints(g.w, 0, end);
    g.w.coinCount = g.coinN;
    g.w.cues.sort((a, b) => a.x - b.x);
    return g.w;
  }

  /* ---------- The 15 levels ----------
     tier: how hard (1-5, also used to pick Endless bars). song: the music (see SONGS). Each bar is 4 beats of 4 steps. */
  const LEVELS = [
    { name: 'First Beat', tag: 'EASY', tier: 1, bpm: 118, theme: 0, song: 0, bars: [
      '.... .... .... ....', '.... .... c... ....', 's.c. .... .... ....', 's... .... .... ....',
      's... .... s... ....', '.... .... s.c. ....', 'b... .... .... ....', 's... .... b... ....',
      'b.c. .... b... ....', 's... .... .... ....', 'u... .... .... ....', 's.c. .... .... n...',
      '.... .... u... ....', 's... .... .... n...', 'p... .... .... ....', 'p... .... p.c. ....',
      's... .... p... ....', '.... .... .... ....', 's... s... .... ....', 'b... .... s... ....',
      'u... .... s.c. ....', '.... n... p... ....', 's... .... s... ....', '.... s... s... ....',
      'd... .... .... ....', 's... .... d.c. ....', 'c... .... .... ....', '.... .... .... ....'] },
    { name: 'Neon Steps', tag: 'EASY', tier: 1, bpm: 122, theme: 1, song: 1, bars: [
      '.... .... .... ....', '.... .... c... ....', 's... .... s... ....', 'u... .... u.c. ....',
      '.... .... .... n...', '.... n... s... ....', 'd... .... .... ....', 's... .... d.c. ....',
      'u... u... .... ....', 's.c. .... n... ....', 's... .... n... ....', 'b... .... b... ....',
      'p... .... s... ....', 'u... .... s.c. ....', 'd... .... .... n...', '.... .... .... ....',
      's... s... s... ....', 'd... .... b... ....', 'u... u... u... ....', '.... n... .... n...',
      '.... n... d... ....', 'p.c. .... p... ....', 's... .... d... ....', 'b... b... .... ....',
      'u... .... d... ....', '.... n... s... ....', 'd... .... d.c. ....', 's... s... s... ....',
      'c... .... .... ....', '.... .... .... ....'] },
    { name: 'Bounce Avenue', tag: 'MEDIUM', tier: 2, bpm: 126, theme: 2, song: 2, bars: [
      '.... .... .... ....', '.... .... c... ....', 's... .... s... ....', '^xxx x... .... ....',
      's.c. .... ^xxx x...', '.... .... s... ....', '^xyx x... s... ....', '.... .... u... ....',
      '^xxx x... .... ....', 's... .... .... n...', 'b... .... ^xxx x...', '.... .... s... ....',
      'd... .... d... ....', '^xyx x... d... ....', '.... .... ^xxx x...', '.... .... s... ....',
      's... s... .... ....', '^xxx x... .... ....', '^xyx x... .... ....', 'p... .... s... ....',
      'u... .... ^xxx x...', '.... .... .... n...', 'd... .... b... ....', '^xxx x... ^xxx x...',
      '.... .... d.c. ....', 's... .... p... ....', '^xyx x... s... ....', 'd... .... ^xxx x...',
      '.... .... s... ....', 'u... .... .... n...', 'c... .... .... ....', '.... .... .... ....'] },
    { name: 'Ring Runner', tag: 'MEDIUM', tier: 2, bpm: 128, theme: 3, song: 3, bars: [
      '.... .... .... ....', '.... .... c... ....', 's... .... s... ....', 's.o. xx.. .... ....',
      's... .... s.o. xx..', '.... .... s... ....', 'd... .... .... ....', 's.o. xx.. s... ....',
      '^xox xxx. .... ....', 's... .... d... ....', 's.o. yx.. .... ....', '.... .... u... ....',
      's.o. xx.. .... n...', 'b... .... s.o. xx..', '.... .... d... ....', 's... s... s... ....',
      's.o. oxxx x... ....', '^xox xxx. .... ....', 'd... .... s.o. xx..', '.... .... b... ....',
      'u... .... s.o. xx..', '.... n... .... ....', 's.o. oxxx x... s...', '.... .... d... ....',
      '^xox xxx. .... ....', 's... .... s.o. xx..', '.... .... s... ....', 'd... .... d... ....',
      's.o. yx.. s... ....', '^xox xxx. .... ....', 'c... .... .... ....', '.... .... .... ....'] },
    { name: 'Pulse City', tag: 'MEDIUM', tier: 2, bpm: 132, theme: 4, song: 4, bars: [
      '.... .... .... ....', '.... .... c... ....', 's... .... s... ....', '~... .... .... ....',
      '~... .... ~... ....', '~... ~... .... ....', 's... .... ~.c. ....', '~... ~... ~... ....',
      'd... .... .... ....', '~... ~... ~... ~...', '.... .... s... ....', 'u... .... ~... ....',
      '~... .... .... n...', '~.c. ~... ~... ....', '^xxx x... ~... ....', '~... ~... ~... ~...',
      '.... .... d... ....', 's.o. xx.. ~... ....', '~... ~... d... ....', 'b... .... ~... ~...',
      '.... .... s... ....', '~... ~... ~... ~...', '.... .... ^xxx x...', '.... .... ~... ~...',
      '.... .... s... s...', '.... ~... ~... ....', 'u... u... ~... ....', '.... n... ~... ....',
      '.... n... ~... ....', '~... ~... ~... ~...', '.... .... d.c. ....', '~... ~... ~... ~...',
      'c... .... .... ....', '.... .... .... ....'] },
    { name: 'Saw Groove', tag: 'HARD', tier: 3, bpm: 134, theme: 5, song: 5, bars: [
      '.... .... .... ....', '.... .... c... ....', 's... .... s... ....', 'X... .... s... ....',
      's... X... s... X...', 'P... .... .... ....', 'P... .... s.c. ....', 's... X... P... ....',
      'd... .... X... ....', 's... X... s... X...', 'u... X... .... ....', 's... X... d... ....',
      '.... n... X... ....', 'P... X... P... X...', '^xxx x... X... ....', 's.o. xx.. X... ....',
      'd... X... d... X...', 'b... .... s... X...', '.... .... d... ....', 's... X... ~... X...',
      '~... X... ~... X...', 'P... .... d... ....', 'X... s... X... s...', 'X... d... X... ....',
      'u... .... d... ....', 'X... s... .... n...', 'P.c. X... s... X...', 's... X... s... X...',
      'd... X... P... ....', '^xyx x... X... s...', 'X... d... X... ....', 's... .... s.c. ....',
      'c... .... .... ....', '.... .... .... ....'] },
    { name: 'Upside Down', tag: 'HARD', tier: 3, bpm: 136, theme: 6, song: 6, bars: [
      '.... .... .... ....', '.... .... c... ....', 's... .... s... ....', '[... .... f... ....',
      's... .... s... ....', 'd... .... f... ....', ']... .... s... ....', 'd... .... .... ....',
      's... f... .... ....', 's.c. .... d... ....', '^xxx x... s... ....', 'b... .... f... ....',
      '.... .... s... ....', 'u... .... f... ....', 's... .... s.o. xx..', '.... .... f... ....',
      '.... n... d... ....', ']... .... d... ....', '[... f... .... ....', 'd... .... d... ....',
      '~... ~... ~... ....', 'f... .... s... ....', 's... f... .... ....', 's.c. .... s... ....',
      'f... .... d... ....', '.... f... .... ....', '^xyx x... s... ....', 'd... .... f... ....',
      ']... .... s... ....', 's... s... d... ....', 'X... s... X... s...', '[... .... f... ....',
      's... f... s... f...', 's... f... ]... ....', 'c... .... .... ....', '.... .... .... ....'] },
    { name: 'Night Drive', tag: 'HARD', tier: 3, bpm: 140, theme: 7, song: 7, bars: [
      '.... .... .... ....', '.... .... c... ....', 's... s... s... s...', '.... d... .... d...',
      '.... u... u... ....', 's... .... n... n...', '^xxx x... s.o. xx..', '.... .... ~... ~...',
      '.... d... X... d...', '.... P... .... P...', '.... s... s... s...', '.... ^xxx x... s...',
      '.... d... .... ....', 'u... .... s.o. xx..', '.... n... d... ....', '~... ~... ~... ~...',
      '.... .... s... X...', 's... X... s... X...', 's.o. oxxx x... ....', 'd... .... d... ....',
      'b... b... b... ....', 'u... u... .... ....', 's... .... n... ....', 'd... .... n... ....',
      '^xyx x... ^xxx x...', '.... .... s... s...', '.... d... X... d...', '.... P... .... ....',
      's.o. xx.. ~... ~...', '.... ~... ~... ....', '[... .... f... ....', 's... s... d... ....',
      'f... .... s... ....', ']... d... .... ....', 's... s... s... s...', '.... d.c. .... ....',
      'c... .... .... ....', '.... .... .... ....'] },
    { name: 'Step Machine', tag: 'EXPERT', tier: 4, bpm: 142, theme: 8, song: 8, bars: [
      '.... .... .... ....', '.... .... c... ....', 's... d... s... d...', '.... U... .... ....',
      's... .... N... ....', 'u... u... u... ....', 'd... .... N... ....', '.... n... s... s...',
      '.... U... d... ....', '.... U... .... ....', 'd.c. .... N... ....', '.... N... d... ....',
      'u... u... d... ....', 'n... .... n... ....', 's... d... s... d...', '^xxx x... U... ....',
      '.... ^xxx x... n...', '.... n... s.o. xx..', '.... u... d... ....', '.... U... d... ....',
      '.... N... ~... ~...', '.... n... X... d...', '.... d... .... d...', '.... u... u... ....',
      '^xxx x... .... N...', '.... s... s... s...', '.... U... U... ....', 'd.c. .... N... ....',
      '.... N... d... ....', 's... s... d... ....', '~... ~... ~... ~...', '.... b... b... ....',
      'u... u... u... u...', '.... .... n... ....', '.... n... n... n...', 'd... .... d... ....',
      's.o. oxxx x... ....', '.... d... d.c. ....', 'c... .... .... ....', '.... .... .... ....'] },
    { name: 'Laser Funk', tag: 'EXPERT', tier: 4, bpm: 146, theme: 9, song: 9, bars: [
      '.... .... .... ....', '.... .... c... ....', '..s. ..s. ..s. ....', '..d. .... ..d. ....',
      's... ..s. .... s...', '..~. ..~. ..~. ....', 's.o. xx.. ..s. ....', '..d. .... ..s. ....',
      '..^x xxx. .... d...', '..~. ..~. ..~. ..~.', '..s. .... ..d. ....', '..u. .... ..s. ....',
      '..P. .... ..n. ....', 's... ..s. .... s...', '..d. ..X. .... ..d.', '..s. ..X. ..s. ..X.',
      '..^x xxx. ..s. ....', 's.o. oxxx x... ..s.', '..d. .... ..~. ..~.', '..~. .... d... ....',
      '..s. ..s. ..s. ..s.', '..d. .... ..d. ....', '[... ..f. .... ....', '..s. ..s. ..d. ....',
      '..~. ..~. ..f. ....', ']... ..s. ..d. ....', '.... ..s. .... s...', '.... ^xxx x... s...',
      '.... ..d. .... ..d.', '..s. .... ..u. ....', '..s. ..s. .... ..n.', '..~. ..~. ..~. ..~.',
      '..s. .... s.o. xx..', '..d. .... ..d. ....', 's... ..s. ..X. ..s.', '..P. .... ..P. ....',
      '..s. ..s. ..d. ....', '.... ..d. .c.. ....', 'c... .... .... ....', '.... .... .... ....'] },
    { name: 'Hyper Hop', tag: 'EXPERT', tier: 4, bpm: 150, theme: 10, song: 10, bars: [
      '.... .... .... ....', '.... .... c... ....', 's... s... d... d...', '.... ^xox xxx. ....',
      's... ~... ~... ~...', '.... d... P... ....', 's.o. oxxx x... s...', '.... d... d... d...',
      '.... u... u... ....', '^xyx x... d... ....', 'N... .... d... ....', 's... s... s... s...',
      '.... ^xox xxx. ....', '~... ~... ~... ~...', '.... .... d... d...', '.... X... s... X...',
      's... X... s... X...', 'P... .... P... ....', '[... f... .... ....', 's... s... d... ....',
      's.o. xx.. d... ....', '~... ~... f... ....', ']... s... s... s...', '.... ^xxx x... ^xxx',
      'x... .... d... d...', '.... u... d... ....', '.... n... s.o. oxxx', 'x... .... d... ....',
      's... s... s... s...', '.... d... P... ....', 's... ^xxx x... s...', '.... ~... ~... ~...',
      '.... d... X... d...', 'u... u... u... ....', '^xxx x... N... ....', '.... n... d... ....',
      's.o. oxxx x... s...', '.... d... d... d...', '.... ^xox xxx. ....', '.... .... s.c. ....',
      'c... .... .... ....', '.... .... .... ....'] },
    { name: 'Gravity Jam', tag: 'MASTER', tier: 5, bpm: 154, theme: 11, song: 11, bars: [
      '.... .... .... ....', '.... .... c... ....', 's... s... d... ....', '[... f... s... f...',
      's... f... d... f...', 'd... .... f... ....', 'u... .... s... ....', '.... n... f... ....',
      's... ~... ~... ....', 'f... .... s.o. xx..', '.... f... d... ....', '.... f... d... f...',
      's... X... s... X...', 'f... .... ^xxx x...', '.... f... d... ....', 's... f... s... f...',
      'd... .... u... ....', 'f... .... s... ....', 'u... .... u... ....', 'd... .... n... ....',
      '.... n... f... ....', '.... n... ~... ~...', '~... ~... ~... ....', 'f... .... s... s...',
      's... f... .... ....', 'd... .... f... ....', 's.o. xx.. .... ....', '.... f... X... s...',
      '.... .... f... ....', 'X... s... X... s...', '.... f... d... f...', 'd... d... .... ....',
      'f... .... ^xxx x...', '.... f... s... ....', '^xyx x... f... ....', ']... .... d... d...',
      's... s... s... s...', '.... P... .... P...', '.... d... d... ....', '.... .... s.c. ....',
      'c... .... .... ....', '.... .... .... ....'] },
    { name: 'Overclock', tag: 'MASTER', tier: 5, bpm: 158, theme: 12, song: 12, bars: [
      '.... .... .... ....', '.... .... c... ....', 's... s... s... s...', '.... d... d... d...',
      '.... ^xox xxx. ....', '.... ~... ~... ~...', '.... u... u... u...', '.... d... N... ....',
      '.... n... s.o. oxxx', 'x... .... d... d...', '.... P... X... P...', '.... s... s... s...',
      '[... f... d... ....', 's.o. xx.. f... ....', ']... d... d... d...', '.... ^xxx x... ^xxx',
      'x... .... ~... ~...', '.... f... s... f...', ']... d... d... d...', '.... U... .... d...',
      '.... N... ~... ~...', '.... d... X... d...', 's.o. oxxx x... s...', '.... d... d... ....',
      'u... u... s... s...', '.... N... d... d...', '.... ^xox xxx. ....', '.... s... s... s...',
      '.... f... d... f...', 'd... f... s.o. xx..', '.... f... d... d...', '.... P... .... P...',
      '.... ~... ~... ~...', '.... d... d... d...', ']... ^xxx x... s...', '.... d... X... d...',
      '.... u... u... u...', '.... ^xxx x... N...', '.... n... d... d...', 's.o. oxxx x... s...',
      '.... d... d... ....', '.... .... s.c. ....', 'c... .... .... ....', '.... .... .... ....'] },
    { name: 'Stormbreaker', tag: 'MASTER', tier: 5, bpm: 164, theme: 13, song: 13, bars: [
      '.... .... .... ....', '.... .... c... ....', 's... d... s... d...', '.... d... d... d...',
      '.... ^xox xxx. ....', '.... ~... ~... ~...', '.... d... X... d...', '.... P... d... P...',
      '.... s... d... ....', '[... f... d... d...', 'f... .... s... f...', 'd... .... d... f...',
      ']... d... ~... ~...', '.... ^xxx x... ^xxx', 'x... .... d... d...', '.... u... u... u...',
      '.... d... N... ....', '.... n... s.o. oxxx', 'x... .... d... d...', '.... X... d... X...',
      's... X... d... X...', '.... P... .... P...', '.... f... s.o. xx..', '.... f... d... d...',
      '.... ~... ~... ~...', ']... d... d... d...', '.... ^xox xxx. ....', '.... s... s... s...',
      '.... U... U... ....', 'd... .... N... ....', '.... N... d... d...', '.... ^xxx x... ^xxx',
      'x... .... ~... ~...', '.... d... X... d...', '[... f... d... f...', 's... f... d... f...',
      'd... .... s.o. xx..', '.... ^xxx x... s...', '.... d... d... d...', ']... .... s.o. oxxx',
      'x... .... d... d...', '.... P... d... P...', '.... d... d... ....', '.... .... s.c. ....',
      'c... .... .... ....', '.... .... .... ....'] },
    { name: 'Final Frequency', tag: 'MASTER', tier: 5, bpm: 170, theme: 14, song: 14, bars: [
      '.... .... .... ....', '.... .... c... ....', 's... s... d... d...', '.... ^xox xxx. ....',
      '.... d... d... d...', '.... ~... ~... ~...', '.... U... U... ....', 'd... .... N... ....',
      '.... N... d... d...', '.... P... X... P...', 's.o. oxxx x... s...', '[... f... d... f...',
      'd... f... d... f...', 'd... f... s.o. xx..', '.... f... d... d...', ']... ^xxx x... ^xxx',
      'x... .... ~... ~...', '.... d... X... d...', '.... u... u... u...', '.... ^xox xxx. N...',
      '.... n... d... d...', '.... d... d... d...', 's.o. oxxx x... s...', '.... P... d... P...',
      '.... ~... ~... ~...', '[... f... s... f...', 'd... f... ~... f...', 's.o. xx.. d... f...',
      'd... .... ^xxx x...', '.... f... d... d...', ']... d... X... d...', '.... ^xxx x... ^xxx',
      'x... .... d... d...', '.... U... d... ....', '.... N... s.o. oxxx', 'x... .... ~... ~...',
      '.... d... d... d...', '.... P... .... P...', '[... f... d... d...', 'f... .... d... f...',
      'd... f... s... f...', 's.o. xx.. d... ....', 'f... .... d... d...', ']... ^xox xxx. ....',
      '.... d... d... d...', '.... .... s.c. ....', 'c... .... .... ....', '.... .... .... ....'] },
  ];

  /* ---------- Endless ----------
     Bars are picked at random from the levels (harder ones as you go), and a bar is only kept if the reference runner
     survives it, so Endless is always possible. The tempo goes up every 8 bars (a "stage"); from stage 4 some stages
     start with an upside-down part. */
  const POOL = [];
  LEVELS.forEach((L) => L.bars.forEach((b) => {
    const s = clean(b);
    if (!/[f\[\]c]/.test(s) && /[sdtbuUpP~o^X]/.test(s) && !POOL.some((q) => q.s === s)) POOL.push({ s, tier: L.tier });
  }));
  const STAGE_BARS = 8;
  const stageBpm = (st) => Math.min(120 + st * 6, 192);
  function tierFor(st, r) {
    const lo = [1, 1, 1, 2, 2, 2, 3, 3, 3][Math.min(st, 8)], hi = [1, 2, 2, 3, 3, 4, 4, 5, 5][Math.min(st, 8)];
    return lo + Math.floor(r * (hi - lo + 1));
  }
  function mark(g) {
    const w = g.w;
    w.log = [];
    return { p: Object.assign({}, g.p), gs: g.gs, floor: g.floor, ceil: g.ceil, open: w.open.slice(), ev: g.events.length, coinN: g.coinN, cueN: g.cueN,
      len: { solids: w.solids.length, spikes: w.spikes.length, saws: w.saws.length, pads: w.pads.length, rings: w.rings.length, coins: w.coins.length, cues: w.cues.length, err: w.err.length } };
  }
  function rollback(g, m, x0) {
    const w = g.w;
    for (let i = w.log.length - 1; i >= 0; i--) w.idx.get(w.log[i]).pop();
    w.log = null;
    for (const k in m.len) w[k].length = m.len[k];
    m.open.forEach((s) => { s.x1 = Infinity; });
    w.open = m.open;
    Object.assign(g, { p: m.p, gs: m.gs, floor: m.floor, ceil: m.ceil, coinN: m.coinN, cueN: m.cueN });
    g.events.length = m.ev;
    for (const k of [...w.refs.keys()]) if (k > x0) w.refs.delete(k);
  }
  function tryBar(g, s, x0) {
    const m = mark(g);
    buildBar(g, s, x0);
    runRef(g, x0 + 16);
    if (!g.p.dead && g.w.err.length === m.len.err) { g.w.log = null; return true; }
    rollback(g, m, x0);
    return false;
  }
  function makeEndless(seed) {
    const g = makeGen(stageBpm(0));
    const rng = A.seeded(seed);
    g.w.endless = true;
    g.bar = 0; g.plan = []; g.rng = rng;
    g.w.stages = [];
    for (let i = 0; i < 2; i++) endlessBar(g);
    return g;
  }
  function endlessBar(g) {
    const w = g.w, b = g.bar, x0 = b * 16, st = Math.floor(b / STAGE_BARS), rng = g.rng;
    if (b % STAGE_BARS === 0) {
      if (st > 0) w.tempo.push({ x: x0, bpm: stageBpm(st) });
      w.stages.push({ x: x0, st, bpm: stageBpm(st) });
      if (st >= 4 && st % 2 === 0 && g.gs > 0) g.plan = ['[... .... f... ....', '*', '*', '.... .... f... ....', ']... .... .... ....'];
    }
    let want = b < 2 ? '................' : g.plan.length ? clean(g.plan.shift()) : '*';
    let ok = false;
    if (want !== '*') ok = tryBar(g, want, x0);
    for (let tries = 0; !ok && tries < 30; tries++) {
      const tier = tierFor(st, rng());
      const list = POOL.filter((q) => q.tier === tier);
      let s = list[Math.floor(rng() * list.length)].s;
      if (b % 2 === 1) { const j = s.search(/[sdbp]\.\./); if (j >= 0 && j <= 13) s = s.slice(0, j + 2) + 'c' + s.slice(j + 3); }
      ok = tryBar(g, s, x0);
    }
    if (!ok && !tryBar(g, '.... .... .... ....', x0)) w.err.push('Endless got stuck at bar ' + b);
    g.bar++;
    w.len = g.bar * 16;
    w.coinCount = g.coinN;
  }

  /* ---------- Music ----------
     Every song is made right here with Web Audio: drums from noise and sine waves, a bass, a pad, an arpeggio and a lead.
     Nothing is downloaded. The lead plays one accent note on every jump cue, so the melody tells you when to jump.
     Song position = the runner's x in 16th notes, so the notes are scheduled from where the runner is (with a small
     look-ahead), and the game clock is nudged to stay with the sound card's clock. */
  const SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], major: [0, 2, 4, 5, 7, 9, 11],
    phrygian: [0, 1, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11], mixo: [0, 2, 4, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11] };
  const DRUMS = {
    house:   { k: 'x...x...x...x...', s: '....c.......c...', h: '..x...x...x...x.', o: '..............o.' },
    synth:   { k: 'x.....x.x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', o: '......o.......o.' },
    breaks:  { k: 'x.........x.....', s: '....x.......x..g', h: 'x.x.x.x.x.x.x.x.', o: '..............o.' },
    electro: { k: 'x..x..x...x.....', s: '....c.......c...', h: '..x...x...x...x.', o: '......o.......o.' },
    rush:    { k: 'x...x...x...x...', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', o: '..o...o...o...o.' },
    half:    { k: 'x.........x.....', s: '........x.......', h: 'x.x.x.x.x.x.x.x.', o: '..............o.' },
  };
  // bass: 1 root, 5 fifth, 8 octave, - rest. arp: 1 = arpeggio on.
  const SONGS = [
    { root: 45, scale: 'minor', prog: [0, 5, 3, 4], drums: 'house', bass: '1...1...1...1.8.', lead: 'square', arp: 0 },
    { root: 47, scale: 'dorian', prog: [0, 3, 0, 4], drums: 'synth', bass: '1.1.1.1.1.1.5.8.', lead: 'triangle', arp: 1 },
    { root: 43, scale: 'major', prog: [0, 4, 5, 3], drums: 'house', bass: '1..1..1.1..1..8.', lead: 'square', arp: 1 },
    { root: 48, scale: 'minor', prog: [0, 6, 5, 6], drums: 'electro', bass: '1.1.8.1.1.1.8.5.', lead: 'sawtooth', arp: 1 },
    { root: 46, scale: 'mixo', prog: [0, 6, 3, 0], drums: 'house', bass: '1.8.1.8.1.8.1.8.', lead: 'square', arp: 1 },
    { root: 44, scale: 'phrygian', prog: [0, 1, 0, 6], drums: 'breaks', bass: '1..1..1...1.5...', lead: 'sawtooth', arp: 0 },
    { root: 49, scale: 'harmonic', prog: [0, 5, 3, 4], drums: 'synth', bass: '1.1.1.1.5.5.5.5.', lead: 'triangle', arp: 1 },
    { root: 42, scale: 'minor', prog: [0, 3, 6, 5], drums: 'electro', bass: '1.1.1.8.1.1.1.8.', lead: 'square', arp: 1 },
    { root: 45, scale: 'dorian', prog: [0, 4, 3, 4], drums: 'rush', bass: '1.8.1.8.5.8.5.8.', lead: 'sawtooth', arp: 1 },
    { root: 47, scale: 'mixo', prog: [0, 3, 6, 4], drums: 'breaks', bass: '1..8..1.1..8..5.', lead: 'square', arp: 1 },
    { root: 43, scale: 'lydian', prog: [0, 1, 4, 5], drums: 'rush', bass: '1.1.1.1.1.1.1.1.', lead: 'triangle', arp: 1 },
    { root: 46, scale: 'minor', prog: [0, 5, 6, 4], drums: 'half', bass: '1...8...1.5.8...', lead: 'sawtooth', arp: 1 },
    { root: 44, scale: 'harmonic', prog: [0, 3, 4, 0], drums: 'rush', bass: '1.8.1.8.1.8.1.8.', lead: 'square', arp: 1 },
    { root: 42, scale: 'phrygian', prog: [0, 1, 6, 4], drums: 'electro', bass: '1.1.8.1.5.1.8.1.', lead: 'sawtooth', arp: 1 },
    { root: 48, scale: 'minor', prog: [0, 5, 3, 6], drums: 'rush', bass: '1.1.1.8.1.1.5.8.', lead: 'square', arp: 1 },
  ];
  const MENU_SONG = { root: 45, scale: 'dorian', prog: [0, 5, 3, 4], drums: 'half', bass: '1.......1...5...', lead: 'triangle', arp: 1 };
  const MENU_BPM = 104;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // The chord (scale degrees d, d+2, d+4) as MIDI notes above base.
  function chordNotes(song, deg, base) {
    const sc = SCALES[song.scale], out = [];
    for (const k of [0, 2, 4]) { const i = deg + k; out.push(base + sc[i % 7] + 12 * Math.floor(i / 7)); }
    return out;
  }

  const music = {
    ac: null, out: null, bus: null, noise: null, on: false, song: null, w: null, next: 0, anchor: 0, cueI: 0, menu: false,
    beatAt: -1, kickT: [], level: 0, // kickT: audio times of kicks, so the background can pulse with them.
    ready() {
      sfx.unlock();
      const ac = sfx.ac;
      if (!ac) return false;
      if (this.ac !== ac) {
        this.ac = ac;
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
        this.out = ac.createGain(); this.out.gain.value = 0.9;
        this.out.connect(comp); comp.connect(ac.destination);
        const n = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = n.getChannelData(0);
        let s = 7; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; }
        this.noise = n;
      }
      return true;
    },
    allowed() { return sfx.on && save.set.music; },
    // How much earlier than the runner the notes are sent out, so they are heard on time. + on Audio delay sends them even earlier.
    latency() { const ac = this.ac; return ac ? (ac.outputLatency || 0) + (ac.baseLatency || 0) + save.set.offset / 1000 : 0; },
    // Starts a song from position x (in 16ths) at game time t. w: the world (for its tempo changes and cues).
    start(song, w, x, t, menu) {
      this.stop();
      if (!this.ready() || !this.allowed()) { this.on = false; return; }
      this.on = true; this.song = song; this.w = w; this.menu = !!menu;
      this.next = Math.ceil(x - 1e-6);
      this.anchor = this.ac.currentTime + 0.06 - t;
      this.bus = this.ac.createGain(); this.bus.gain.value = 1; this.bus.connect(this.out);
      this.cueI = 0;
      while (w.cues && this.cueI < w.cues.length && w.cues[this.cueI].x < this.next) this.cueI++;
      this.kickT = [];
    },
    stop(fade = 0.06) {
      if (this.bus && this.ac) {
        const b = this.bus, t = this.ac.currentTime;
        try { b.gain.cancelScheduledValues(t); b.gain.setValueAtTime(b.gain.value, t); b.gain.linearRampToValueAtTime(0, t + fade); } catch (e) {}
        setTimeout(() => { try { b.disconnect(); } catch (e) {} }, (fade + 0.3) * 1000);
      }
      this.bus = null; this.on = false;
    },
    // Called every game step with the runner's position and the game time. Returns a small time correction (seconds)
    // that keeps the game in step with the sound card.
    update(x, t, w) {
      if (this.on && !this.allowed()) this.stop(); // SOUND OFF was pressed in the middle of a song.
      if (!this.on || !this.bus || this.ac.state !== 'running') return 0;
      const ac = this.ac, now = ac.currentTime;
      if (this.next < x - 1) this.next = Math.ceil(x); // after a pause, don't play the missed notes
      let drift = (now - this.anchor) - t; // > 0: the sound is ahead of the game.
      if (Math.abs(drift) > 0.15) { this.anchor = now - t; drift = 0; }
      const lat = this.latency();
      const horizon = now + 0.12 + Math.max(0, -lat); // With a minus delay the notes go out late, so they are planned further ahead.
      for (let guard = 0; guard < 64; guard++) {
        const n = this.next;
        const tn = this.anchor + t + timeBetween(w, x, Math.max(x, n)) - lat;
        if (tn > horizon) break;
        if (tn >= now - 0.02) this.playStep(n, Math.max(tn, now), w);
        this.next++;
      }
      return clamp(drift * 0.05, -0.002, 0.002);
    },
    // The part of the song at 16th n: section intensity (0 count-in, 1 light, 2 verse, 3 chorus), chord, song.
    section(n, w) {
      const bar = Math.floor(n / 16);
      if (this.menu) return { song: this.song, bar, int: bar % 8 < 4 ? 2 : 3 };
      if (w.endless) {
        const st = w.stages ? w.stages.filter((s) => s.x <= n).length - 1 : 0;
        const song = SONGS[(Math.max(0, st) * 5 + 3) % SONGS.length];
        return { song, bar, int: bar < 0 ? 0 : bar < 2 ? 1 : bar % 8 < 4 ? 2 : 3 };
      }
      const N = Math.ceil(w.len / 16);
      const int = bar < 0 ? 0 : bar < 2 || bar >= N - 2 ? 1 : bar >= N - 10 ? 3 : ((bar - 2) >> 3) % 2 ? 3 : 2;
      return { song: this.song, bar, int: bar >= N ? 1 : int };
    },
    playStep(n, t, w) {
      const { song, bar, int } = this.section(n, w);
      const s = ((n % 16) + 16) % 16;
      const deg = song.prog[((bar % 4) + 4) % 4];
      const dr = DRUMS[song.drums];
      const B = 60 / bpmAt(w, n);
      // Count-in: four sticks.
      if (int === 0) { if (s % 4 === 0) this.hat(t, 0.5, true); return; }
      if (dr.k[s] === 'x') { this.kick(t); this.kickT.push(t); if (this.kickT.length > 8) this.kickT.shift(); }
      if (int >= 2 && dr.s[s] !== '.') { if (dr.s[s] === 'c') this.clap(t); else this.snare(t, dr.s[s] === 'g' ? 0.35 : 1); }
      if (dr.h[s] === 'x') this.hat(t, int >= 2 ? 1 : 0.6);
      if (int >= 3 && dr.o[s] === 'o') this.hat(t, 0.8, false, true);
      const bc = song.bass[s];
      if (int >= 1 && bc !== '.' && bc !== '-') {
        const root = song.root - 12 + SCALES[song.scale][deg % 7];
        this.bass(t, root + (bc === '5' ? 7 : bc === '8' ? 12 : 0), B * 0.45);
      }
      if (s === 0 && int >= 2) this.pad(t, chordNotes(song, deg, song.root + 12), B * 4, int >= 3 ? 1 : 0.55);
      if (song.arp && int >= 3 && s % 2 === 1) {
        const ch = chordNotes(song, deg, song.root + 24);
        this.pluck(t, ch[(s >> 1) % 3] + (s >= 8 ? 12 : 0));
      }
      // Lead accents on cues (in the menu: a little tune every other beat).
      const cues = w.cues || [];
      while (this.cueI < cues.length && cues[this.cueI].x < n) this.cueI++;
      while (this.cueI < cues.length && cues[this.cueI].x < n + 1) {
        const c = cues[this.cueI++], k = c.n;
        const ch = chordNotes(song, deg, song.root + 24);
        const note = ch[k % 3] + (k % 6 >= 3 ? 12 : 0) + (c.k === 'r' ? 12 : 0);
        this.lead(t + (c.x - n) * B / 4, note, song.lead);
      }
      if (this.menu && s % 8 === 4 && bar % 2 === 1) {
        const ch = chordNotes(song, deg, song.root + 24);
        this.lead(t, ch[(s >> 3) + (bar % 4 === 1 ? 0 : 1)], 'triangle', 0.5);
      }
    },

    /* Instruments. t: audio time. */
    env(g, t, peak, a, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); },
    kick(t) {
      const ac = this.ac, o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
      this.env(g, t, 0.9, 0.002, 0.3);
      o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + 0.35);
    },
    noiseHit(t, type, f, q, peak, d, dest) {
      const ac = this.ac, n = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
      n.buffer = this.noise; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      this.env(g, t, peak, 0.001, d);
      n.connect(fl); fl.connect(g); g.connect(dest || this.bus);
      n.start(t, Math.random() * 0.5); n.stop(t + d + 0.05);
    },
    snare(t, v = 1) {
      this.noiseHit(t, 'bandpass', 1900, 0.7, 0.45 * v, 0.16);
      const ac = this.ac, o = ac.createOscillator(), g = ac.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
      this.env(g, t, 0.25 * v, 0.001, 0.09); o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + 0.12);
    },
    clap(t) { for (let i = 0; i < 3; i++) this.noiseHit(t + i * 0.011, 'bandpass', 1400, 1.2, i === 2 ? 0.5 : 0.3, i === 2 ? 0.15 : 0.02); },
    hat(t, v = 1, stick = false, open = false) {
      if (stick) { this.noiseHit(t, 'bandpass', 3200, 3, 0.35 * v, 0.03); return; }
      this.noiseHit(t, 'highpass', 7600, 0.7, (open ? 0.12 : 0.09) * v, open ? 0.16 : 0.035);
    },
    bass(t, m, d) {
      const ac = this.ac, o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
      o.type = 'sawtooth'; o.frequency.value = mtof(m);
      f.type = 'lowpass'; f.Q.value = 6; f.frequency.setValueAtTime(1300, t); f.frequency.exponentialRampToValueAtTime(180, t + d);
      this.env(g, t, 0.24, 0.004, d);
      o.connect(f); f.connect(g); g.connect(this.bus); o.start(t); o.stop(t + d + 0.05);
    },
    pad(t, notes, d, v) {
      const ac = this.ac, f = ac.createBiquadFilter(), g = ac.createGain();
      f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 0.5;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05 * v, t + d * 0.25); g.gain.linearRampToValueAtTime(0.04 * v, t + d * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + d);
      f.connect(g); g.connect(this.bus);
      for (const m of notes) for (const det of [-7, 7]) {
        const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det;
        o.connect(f); o.start(t); o.stop(t + d + 0.05);
      }
    },
    pluck(t, m) {
      const ac = this.ac, o = ac.createOscillator(), g = ac.createGain();
      o.type = 'triangle'; o.frequency.value = mtof(m);
      this.env(g, t, 0.07, 0.002, 0.14); o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + 0.2);
    },
    lead(t, m, wave, v = 1) {
      const ac = this.ac, o = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
      o.type = wave; o2.type = wave; o.frequency.value = mtof(m); o2.frequency.value = mtof(m); o2.detune.value = 9;
      f.type = 'lowpass'; f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(1400, t + 0.25);
      this.env(g, t, (wave === 'triangle' ? 0.16 : 0.075) * v, 0.003, 0.28);
      o.connect(f); o2.connect(f); f.connect(g); g.connect(this.bus);
      o.start(t); o2.start(t); o.stop(t + 0.32); o2.stop(t + 0.32);
    },
  };

  // Sound effects (not part of the song), through the same output.
  const fx = {
    ok() { return save.set.sfx && sfx.on && music.ready(); },
    tone(f, d, type, vol, to, delay = 0) {
      if (!this.ok()) return;
      const ac = music.ac, t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
      music.env(g, t, vol, 0.002, d); o.connect(g); g.connect(music.out); o.start(t); o.stop(t + d + 0.03);
    },
    noise(type, f, q, vol, d) { if (this.ok()) music.noiseHit(music.ac.currentTime, type, f, q, vol, d, music.out); },
    jump() { this.tone(420, 0.05, 'square', 0.025, 640); },
    coin() { this.tone(1320, 0.07, 'square', 0.04); this.tone(1760, 0.16, 'square', 0.04, 0, 0.06); },
    pad() { this.tone(260, 0.22, 'sine', 0.2, 900); },
    ring() { this.tone(990, 0.12, 'triangle', 0.12, 1480); },
    flip() { this.tone(700, 0.25, 'sine', 0.12, 180); this.noise('bandpass', 2000, 2, 0.15, 0.2); },
    crash() { this.noise('lowpass', 1600, 0.6, 0.7, 0.45); this.tone(220, 0.5, 'sawtooth', 0.12, 38); },
    click() { this.tone(1500, 0.03, 'square', 0.03); },
    buy() { [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.12, 'square', 0.04, 0, i * 0.07)); },
    nope() { this.tone(200, 0.15, 'square', 0.05, 150); },
    win() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.22, 'square', 0.05, 0, i * 0.09)); this.tone(1568, 0.6, 'triangle', 0.08, 0, 0.45); },
  };

  /* ---------- Look ---------- */
  // One neon colour scheme per level: sky top and bottom, main neon (floors, blocks), second neon (spikes, saws).
  const THEMES = [
    ['#0b1030', '#1a0b2e', '#38e8ff', '#ff4fd8'], ['#071a1f', '#0c0a26', '#7dff6b', '#38e8ff'], ['#1f0b1a', '#2a0f0a', '#ff9a3c', '#ffe14d'],
    ['#140a2e', '#0a0618', '#b388ff', '#ffd54a'], ['#1e0626', '#06141f', '#ff3cac', '#2be4ff'], ['#1c0508', '#0c0612', '#ff4d5e', '#ffc2cb'],
    ['#03181c', '#130827', '#2effc4', '#c77dff'], ['#050a24', '#1a0624', '#4d7cff', '#ff5fa2'], ['#1a1205', '#041618', '#ffb300', '#1de9b6'],
    ['#06190d', '#1d0620', '#39ff88', '#ff3df2'], ['#18160a', '#060c26', '#fff04d', '#4dc3ff'], ['#12062a', '#061a12', '#d36bff', '#b8ff4d'],
    ['#041a24', '#1f0c04', '#00e5ff', '#ff7a1a'], ['#0a0f1f', '#170a2a', '#9ee7ff', '#a96bff'], ['#1f041a', '#0a0420', '#ff2e88', '#ffd23f'],
  ].map(([s1, s2, a, b]) => ({ s1, s2, a, b }));
  const GOLD = '#ffd23f';
  function rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
  function mix(h1, h2, k) {
    const a = parseInt(h1.slice(1), 16), b = parseInt(h2.slice(1), 16);
    const c = (s) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
    return '#' + ((1 << 24) + (c(16) << 16) + (c(8) << 8) + c(0)).toString(16).slice(1);
  }
  const hue = (t) => 'hsl(' + Math.round(t % 360) + ',100%,62%)';

  /* Characters and trails you can unlock in the shop. cost: coins. need: what unlocks it instead. */
  const CHARS = [
    { name: 'CUBEY', shape: 'square', c: '#38e8ff', cost: 0 },
    { name: 'BLOOP', shape: 'circle', c: '#ff4fd8', cost: 50 },
    { name: 'TRIX', shape: 'triangle', c: '#ffe14d', cost: 80 },
    { name: 'HEXO', shape: 'hex', c: '#7dff6b', cost: 120 },
    { name: 'ZAP', shape: 'bolt', c: '#ff9a3c', cost: 160 },
    { name: 'GEMMA', shape: 'diamond', c: '#b388ff', cost: 200 },
    { name: 'NOVA', shape: 'star', c: '#ffd23f', cost: 260 },
    { name: 'BEEP', shape: 'robot', c: '#9ee7ff', cost: 320 },
    { name: 'WHISKER', shape: 'cat', c: '#ff7ab6', cost: 400 },
    { name: 'BOO', shape: 'ghost', c: '#e8e8ff', cost: 480 },
    { name: 'KING', shape: 'crown', c: '#ffcc33', need: 'level10', needText: 'Finish level 10' },
    { name: 'PRISM', shape: 'prism', c: '#ffffff', need: 'all', needText: 'Finish all 15 levels' },
  ];
  const TRAILS = [
    { name: 'GLOW', kind: 'line', cost: 0 },
    { name: 'BLOCKS', kind: 'squares', cost: 40 },
    { name: 'SPARKS', kind: 'sparks', cost: 70 },
    { name: 'BUBBLES', kind: 'bubbles', cost: 100 },
    { name: 'FLAME', kind: 'fire', cost: 150 },
    { name: 'VOLT', kind: 'zap', cost: 220 },
    { name: 'NOTES', kind: 'notes', cost: 300 },
    { name: 'RAINBOW', kind: 'rainbow', need: 'combo50', needText: 'Get a 50 combo' },
  ];

  function poly(g, pts) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }
  function rrect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  // Draws a character centred on 0,0, s pixels big. t: time (for blinking and the prism's colours).
  function drawChar(g, ch, s, t = 0) {
    const h = s / 2, c = ch.shape === 'prism' ? hue(t * 90) : ch.c, dark = '#0d0a1a';
    g.lineJoin = 'round';
    const body = () => {
      switch (ch.shape) {
        case 'circle': g.beginPath(); g.arc(0, 0, h, 0, TAU); break;
        case 'triangle': poly(g, [[0, -h], [h, h * 0.8], [-h, h * 0.8]]); break;
        case 'hex': poly(g, [0, 1, 2, 3, 4, 5].map((i) => [Math.cos(i * TAU / 6) * h, Math.sin(i * TAU / 6) * h])); break;
        case 'diamond': poly(g, [[0, -h], [h, 0], [0, h], [-h, 0]]); break;
        case 'star': poly(g, Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? h * 0.5 : h, a = -Math.PI / 2 + i * Math.PI / 5; return [Math.cos(a) * r, Math.sin(a) * r]; })); break;
        case 'ghost': g.beginPath(); g.arc(0, -h * 0.15, h * 0.85, Math.PI, 0); g.lineTo(h * 0.85, h);
          for (let i = 0; i < 4; i++) g.lineTo(h * 0.85 - (i + 0.5) * h * 0.425, i % 2 ? h : h * 0.7);
          g.lineTo(-h * 0.85, h); g.closePath(); break;
        case 'crown': poly(g, [[-h, h * 0.8], [-h, -h * 0.5], [-h * 0.5, 0], [0, -h], [h * 0.5, 0], [h, -h * 0.5], [h, h * 0.8]]); break;
        case 'cat': poly(g, [[-h, h], [-h, -h * 0.6], [-h * 0.75, -h], [-h * 0.35, -h * 0.6], [h * 0.35, -h * 0.6], [h * 0.75, -h], [h, -h * 0.6], [h, h]]); break;
        default: rrect(g, -h, -h, s, s, s * 0.12);
      }
    };
    body(); g.fillStyle = c; g.fill();
    g.lineWidth = Math.max(1.5, s * 0.07); g.strokeStyle = '#ffffff'; g.globalAlpha = 0.85; g.stroke(); g.globalAlpha = 1;
    // Inner panel and face.
    const k = ch.shape === 'triangle' ? 0.38 : ch.shape === 'star' ? 0.3 : 0.5;
    g.fillStyle = dark;
    if (ch.shape === 'bolt') { poly(g, [[h * 0.1, -h * 0.75], [-h * 0.45, h * 0.1], [-h * 0.02, h * 0.1], [-h * 0.15, h * 0.75], [h * 0.45, -h * 0.12], [h * 0.04, -h * 0.12]]); g.fill(); return; }
    if (ch.shape === 'robot') {
      g.fillRect(-h * 0.62, -h * 0.45, h * 1.24, h * 0.62);
      g.strokeStyle = c; g.lineWidth = s * 0.06; g.beginPath(); g.moveTo(0, -h); g.lineTo(0, -h * 1.3); g.stroke();
      g.fillStyle = c; g.beginPath(); g.arc(0, -h * 1.35, s * 0.07, 0, TAU); g.fill();
      g.fillStyle = '#ff3b6b'; g.fillRect(-h * 0.42, -h * 0.3, h * 0.26, h * 0.26); g.fillRect(h * 0.16, -h * 0.3, h * 0.26, h * 0.26);
      g.fillStyle = dark; g.fillRect(-h * 0.4, h * 0.38, h * 0.8, h * 0.14);
      return;
    }
    const blink = (t * 0.7) % 3 > 2.9;
    const ey = ch.shape === 'triangle' ? h * 0.25 : ch.shape === 'ghost' ? -h * 0.2 : -h * 0.12;
    const ex = h * k * 0.62, ew = s * 0.13, eh = blink ? s * 0.03 : s * 0.17;
    g.fillRect(-ex - ew / 2, ey - eh / 2, ew, eh); g.fillRect(ex - ew / 2, ey - eh / 2, ew, eh);
    if (ch.shape !== 'ghost') { g.fillRect(-ex * 0.9, ey + s * 0.17, ex * 1.8, s * 0.06); }
    else { g.beginPath(); g.arc(0, ey + s * 0.2, s * 0.07, 0, TAU); g.fill(); }
  }

  // Soft round glow, cached per colour.
  function glow(color) {
    return A.cached('rj-glow-' + color, 64, 64, (g) => {
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, rgba(color, 0.55)); r.addColorStop(0.4, rgba(color, 0.18)); r.addColorStop(1, rgba(color, 0));
      g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    });
  }
  function sky(th) {
    return A.cached('rj-sky-' + th.s1, W, H, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, th.s1); gr.addColorStop(1, th.s2);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      // Stars.
      let s = th.s1.charCodeAt(2) * 7;
      for (let i = 0; i < 70; i++) {
        s = (s * 9301 + 49297) % 233280; const x = s / 233280 * W;
        s = (s * 9301 + 49297) % 233280; const y = s / 233280 * H * 0.6;
        g.fillStyle = 'rgba(255,255,255,' + (0.15 + (i % 5) * 0.08) + ')'; g.fillRect(x, y, i % 7 ? 1 : 2, i % 7 ? 1 : 2);
      }
    });
  }

  /* ---------- Saved progress (this browser only) ---------- */
  const KEY = 'arcade:rhythm-save';
  const DEF_SET = { music: true, sfx: true, fx: true, shake: true, offset: 0 };
  const readSave = () => {
    const d = { ver: 2, coins: 0, lv: [], chars: [0], trails: [0], char: 0, trail: 0, combo: 0, ebest: 0, set: Object.assign({}, DEF_SET) };
    try {
      const v = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (v && typeof v === 'object') {
        Object.assign(d, v); d.set = Object.assign({}, DEF_SET, v.set || {});
        if (!v.ver) d.set.offset = Math.abs(d.set.offset); // Before version 2, minus on Audio delay did what + does now.
      }
    } catch (e) {}
    if (!Array.isArray(d.lv)) d.lv = [];
    for (let i = 0; i < LEVELS.length; i++) d.lv[i] = Object.assign({ best: 0, pbest: 0, done: false, pdone: false, coins: 0, att: 0, score: 0, combo: 0 }, d.lv[i] || {});
    if (!Array.isArray(d.chars)) d.chars = [0];
    if (!Array.isArray(d.trails)) d.trails = [0];
    return d;
  };
  const save = readSave();
  A.on('own', () => Object.assign(save, readSave())); // Another player on this device (OWN_SAVES in js/arcade.js).
  function writeSave() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} }
  const levelOpen = (i) => i === 0 || save.lv[i - 1].done || save.lv[i - 1].pdone;
  const needMet = (n) => (n === 'level10' ? save.lv[9].done : n === 'all' ? save.lv.every((l) => l.done) : n === 'combo50' ? save.combo >= 50 : false);
  const owns = (list, mine, i) => mine.includes(i) || (!!list[i].need && needMet(list[i].need));
  const bitCount = (n) => { let c = 0; while (n) { c += n & 1; n >>>= 1; } return c; };
  const TOUCH = typeof matchMedia === 'function' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);

  // Judging a jump against its cue, in seconds off.
  const JUDGE = [[0.045, 'PERFECT', GOLD, 30], [0.09, 'GREAT', '#5ce1e6', 20], [1, 'GOOD', '#f4ecdc', 10]];
  const multOf = (combo) => Math.min(8, 1 + Math.floor(combo / 8));
  const MENU_WORLD = { tempo: [{ x: -1e9, bpm: MENU_BPM }], cues: [], len: Infinity };

  const game = {
    W, H, color: 'var(--pink)', title: 'Rhythm Jumper', label: 'Score', quietScore: true,
    hint: '<kbd>Space</kbd> <kbd>↑</kbd> <kbd>W</kbd>, click or tap to jump (hold to keep jumping). <kbd>R</kbd> restart, <kbd>M</kbd> menu, <kbd>P</kbd> pause',
    LEVELS, compile, step, newPlayer, makeEndless, endlessBar, phys, // For the level checker in tests (?rjtest).
    t: 0, mode: 'load', sel: 0, ptr: null, practice: false, tab: 0, pick: 0, worlds: [], loadI: 0, ev: {},

    reset() {
      const again = this.again; this.again = null;
      this.t = 0; this.pendPress = false;
      if (this.mode === 'load' || !this.worlds.length) { this.mode = 'load'; this.loadI = 0; this.loadT = 0; return; }
      if (again) { this.start(again.kind, again.li); return; }
      this.goMenu('menu');
    },
    // Leaving an Endless run that is over, or that is already a new best: it ends here, so the site and the top 10 get the score too.
    endlessCounts() { const r = this.run; return !!r && r.kind === 'endless' && (r.state === 'dead' || (r.state !== 'over' && r.score > (A.store.get('rhythm') || 0))); },
    finishNow() { if (this.endlessCounts()) this.afterDeath(); },
    // Leaving with ◀ BACK in the middle of a run: the coins and the best Endless score are kept.
    stop() {
      if (this.run && this.run.kind === 'endless') save.ebest = Math.max(save.ebest, this.run.score);
      writeSave(); music.stop(); this.again = null;
      this.run = null; if (this.mode === 'play') this.mode = 'menu';
    },

    /* ----- Loading: builds the 15 levels and the pictures, with a real progress bar ----- */
    loadStep() {
      this.loadT += 1 / 120;
      const total = LEVELS.length + THEMES.length + CHARS.length + 1;
      const t0 = performance.now();
      while (this.loadI < total && performance.now() - t0 < 6) {
        const i = this.loadI;
        if (i < LEVELS.length) this.worlds[i] = compile(LEVELS[i]);
        else if (i < LEVELS.length + THEMES.length) { const th = THEMES[i - LEVELS.length]; sky(th); glow(th.a); glow(th.b); }
        else if (i < total - 1) glow(CHARS[i - LEVELS.length - THEMES.length].c);
        else { music.ready(); glow(GOLD); }
        this.loadI++;
      }
      this.loadP = this.loadI / total;
      if (this.loadI >= total && this.loadT > 0.7) this.goMenu('menu');
    },

    /* ----- Menus ----- */
    goMenu(mode) {
      this.mode = mode; this.sel = 0; this.run = null; this.confirm = null;
      setScore(0); A.best('rhythm');
      if (!music.on || !music.menu) { this.mpos = 0; this.mt = 0; music.start(MENU_SONG, MENU_WORLD, 0, 0, true); }
    },
    buttons() {
      const b = [];
      const add = (x, y, w, h, label, act, o = {}) => b.push(Object.assign({ x, y, w, h, label, act }, o));
      if (this.mode === 'menu') {
        [['PLAY LEVELS', () => { this.practice = false; this.goMenu('levels'); }], ['ENDLESS', () => this.start('endless')],
          ['PRACTICE', () => { this.practice = true; this.goMenu('levels'); }], ['SHOP', () => { this.goMenu('shop'); this.pick = save.char; }],
          ['SETTINGS', () => this.goMenu('settings')]]
          .forEach(([l, f], i) => add(440, 124 + i * 56, 300, 46, l, f, { big: true }));
      } else if (this.mode === 'levels') {
        add(12, 12, 92, 36, '◀ BACK', () => this.goMenu('menu'));
        add(W - 232, 12, 220, 36, this.practice ? 'PRACTICE: ON' : 'PRACTICE: OFF', () => { this.practice = !this.practice; fx.click(); }, { on: this.practice });
        LEVELS.forEach((L, i) => add(25 + (i % 5) * 152, 66 + Math.floor(i / 5) * 114, 142, 104, '', () => this.tryLevel(i), { level: i }));
      } else if (this.mode === 'shop') {
        add(12, 12, 92, 36, '◀ BACK', () => this.goMenu('menu'));
        ['CHARACTERS', 'TRAILS'].forEach((l, i) => add(250 + i * 156, 12, 148, 36, l, () => { this.tab = i; this.pick = i ? save.trail : save.char; fx.click(); }, { on: this.tab === i }));
        const list = this.tab ? TRAILS : CHARS, cols = this.tab ? 4 : 6, cw = this.tab ? 170 : 112;
        const x0 = (W - (cols * cw + (cols - 1) * 10)) / 2;
        list.forEach((it, i) => add(x0 + (i % cols) * (cw + 10), 60 + Math.floor(i / cols) * 126, cw, 116, '', () => { this.pick = i; fx.click(); }, { item: i }));
        add(W - 232, 372, 210, 52, '', () => this.shopAct(), { action: true });
      } else if (this.mode === 'settings') {
        add(12, 12, 92, 36, '◀ BACK', () => { writeSave(); this.goMenu('menu'); });
        const s = save.set, tog = (k) => () => { s[k] = !s[k]; writeSave(); fx.click(); if (k === 'music') { if (s.music) { music.stop(); this.goMenu('settings'); } else music.stop(); } };
        add(470, 78, 180, 44, s.music ? 'ON' : 'OFF', tog('music'), { on: s.music, row: 'MUSIC' });
        add(470, 134, 180, 44, s.sfx ? 'ON' : 'OFF', tog('sfx'), { on: s.sfx, row: 'SOUND EFFECTS' });
        add(470, 190, 180, 44, s.fx ? 'FULL' : 'LOW', tog('fx'), { on: s.fx, row: 'EFFECTS' });
        add(470, 246, 180, 44, s.shake ? 'ON' : 'OFF', tog('shake'), { on: s.shake, row: 'SCREEN SHAKE' });
        const off = (d) => () => { s.offset = clamp(s.offset + d, -300, 300); writeSave(); fx.click(); };
        add(470, 302, 52, 44, '−', off(-10), { row: 'AUDIO DELAY' });
        add(598, 302, 52, 44, '+', off(10));
      } else if (this.mode === 'play') {
        const r = this.run;
        add(10, 10, 40, 40, 'II', () => this.togglePause(), { hud: 'pause' });
        add(56, 10, 40, 40, '↻', () => this.restart(), { hud: 'restart' });
        add(102, 10, 40, 40, '⌂', () => this.home(), { hud: 'home' });
        if (r && r.state === 'pause') {
          [['RESUME', () => this.togglePause()], ['RESTART', () => this.restart()], [r.kind === 'endless' ? 'MENU' : 'LEVELS', () => this.home(true)]]
            .forEach(([l, f], i) => add(W / 2 - 120, 170 + i * 58, 240, 46, l, f, { big: true }));
        }
        if (r && r.state === 'done' && r.doneT > 0.6) {
          const last = r.li >= LEVELS.length - 1;
          [[last ? 'ENDLESS' : 'NEXT LEVEL', () => (last ? this.start('endless') : this.tryLevel(r.li + 1, r.kind === 'practice'))],
            ['REPLAY', () => this.start(r.kind, r.li)], ['LEVELS', () => this.home(true)]]
            .forEach(([l, f], i) => add(130 + i * 186, 352, 172, 46, l, f, { big: i === 0 }));
        }
      }
      return b;
    },
    tryLevel(i, practice = this.practice) {
      if (!levelOpen(i)) { fx.nope(); this.flashLock = { i, t: this.t }; return; }
      this.start(practice ? 'practice' : 'level', i);
    },
    shopAct() {
      const list = this.tab ? TRAILS : CHARS, mine = this.tab ? save.trails : save.chars, it = list[this.pick];
      if (owns(list, mine, this.pick)) {
        if (this.tab) save.trail = this.pick; else save.char = this.pick;
        fx.click();
      } else if (it.need) { fx.nope(); return; }
      else if (save.coins >= it.cost) {
        save.coins -= it.cost; mine.push(this.pick);
        if (this.tab) save.trail = this.pick; else save.char = this.pick;
        fx.buy(); this.bought = { t: this.t };
      } else { fx.nope(); this.poor = this.t; return; }
      writeSave();
    },

    /* ----- Runs ----- */
    start(kind, li = 0) {
      this.lastU = 0; // A fresh run never starts paused.
      const prev = this.run;
      const same = prev && prev.kind === kind && prev.li === li;
      const r = { kind, li, attempts: same ? prev.attempts : 0, parts: [], pops: [] };
      if (kind === 'endless') { r.g = makeEndless((Math.random() * 1e9) >>> 0); r.w = r.g.w; r.th = THEMES[0]; r.stage = 0; }
      else { r.w = this.worlds[li]; r.th = THEMES[LEVELS[li].theme]; }
      r.song = kind === 'endless' ? SONGS[3] : SONGS[LEVELS[li].song];
      this.run = r; this.mode = 'play'; this.sel = 0;
      music.stop();
      this.spawn(null);
    },
    spawn(cp) {
      const r = this.run, w = r.w;
      r.attempts++;
      r.p = newPlayer(START, 0, 1);
      if (cp) Object.assign(r.p, cp.s, { buf: 0, hold: false, dead: null, done: false });
      if (!cp || !r.got) r.got = [];
      r.state = 'go'; r.acc = 0; r.combo = 0; r.score = 0; r.bestCombo = 0; r.hits = 0; r.perfects = 0; r.coinsRun = 0; r.newCoins = 0;
      r.cp = cp ? w.cps.indexOf(cp) : -1;
      r.judged = new Set(); r.usedRings = new Set();
      r.cueI = 0; while (r.cueI < w.cues.length && w.cues[r.cueI].x < r.p.x - 1) r.cueI++;
      r.camY = cp ? Math.max(0, r.p.y - 4) : 0; r.rot = 0; r.sq = 0; r.trail = []; r.flash = 0; r.lastBeat = Math.floor(r.p.x / 4);
      if (!cp) r.parts = [];
      r.pct = 0; r.dieX = null;
      setScore(0);
      A.best(r.kind === 'endless' ? 'rhythm' : 'rhythm-' + (r.li + 1));
      music.start(r.song, w, r.p.x, r.p.t);
    },
    restart() {
      const r = this.run; if (!r) return;
      if (this.endlessCounts()) { this.afterDeath(); return; } // The score first (the run is over, or it is a new best): it is saved with the Game over box.
      fx.click();
      if (r.kind === 'endless') { this.start('endless'); return; }
      this.spawn(null);
    },
    home(toLevels) {
      const r = this.run;
      music.stop();
      if (this.endlessCounts()) { this.afterDeath(); return; }
      if (r && r.kind === 'endless' && r.score > 0) save.ebest = Math.max(save.ebest, r.score);
      writeSave();
      this.goMenu(toLevels && r && r.kind !== 'endless' ? 'levels' : 'menu');
    },
    togglePause() {
      const r = this.run; if (!r || (r.state !== 'go' && r.state !== 'pause')) return;
      if (r.state === 'go') { r.state = 'pause'; r.p.hold = false; music.stop(0.03); }
      else { r.state = 'go'; music.start(r.song, r.w, r.p.x, r.p.t); }
      fx.click();
    },
    jumpDown() {
      const r = this.run; if (!r || r.state !== 'go') return;
      const p = r.p; p.buf = BUFFER; p.hold = true; p.pressX = p.x;
    },
    release() { if (this.run && this.run.p) this.run.p.hold = false; },

    /* ----- Input ----- */
    key(e, down) {
      const jumpKey = e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW';
      if (this.mode === 'play' && this.run && this.run.state === 'go') {
        if (jumpKey) { if (!down) this.release(); else if (!e.repeat) this.jumpDown(); return; }
      }
      if (!down || e.repeat) return;
      sfx.unlock();
      if (this.mode === 'load') return;
      if (this.mode === 'play') {
        const r = this.run;
        if (e.code === 'KeyR') this.restart();
        else if (e.code === 'KeyM' || e.code === 'KeyH') this.home(true);
        else if (e.code === 'Enter' || e.code === 'Space' || (jumpKey && r && r.state === 'done')) this.activate(); // In the pause menu ↑ and W move the highlight.
        else this.moveSel(e.code);
        return;
      }
      if (e.code === 'KeyM' || e.code === 'KeyH' || e.code === 'Backspace') { if (this.mode !== 'menu') this.goMenu('menu'); return; }
      if (e.code === 'Enter' || e.code === 'Space') { this.activate(); return; }
      this.moveSel(e.code);
    },
    // Arrow keys move the highlight between buttons; Enter or Space presses it.
    navButtons() { return this.buttons().filter((b) => !b.hud); },
    moveSel(code) {
      const list = this.navButtons(); if (!list.length) return;
      const cur = list[clamp(this.sel, 0, list.length - 1)];
      const dir = { ArrowRight: [1, 0], KeyD: [1, 0], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowDown: [0, 1], KeyS: [0, 1], ArrowUp: [0, -1], KeyW: [0, -1] }[code];
      if (!dir) return;
      const cx = cur.x + cur.w / 2, cy = cur.y + cur.h / 2;
      let best = -1, bd = Infinity;
      list.forEach((b, i) => {
        const dx = b.x + b.w / 2 - cx, dy = b.y + b.h / 2 - cy;
        if (dx * dir[0] + dy * dir[1] <= 4) return;
        const d = Math.abs(dx * dir[0] + dy * dir[1]) + 2.5 * Math.abs(dir[0] ? dy : dx);
        if (d < bd) { bd = d; best = i; }
      });
      if (best >= 0) { this.sel = best; fx.click(); }
    },
    activate() {
      const list = this.navButtons(); if (!list.length) return;
      const b = list[clamp(this.sel, 0, list.length - 1)];
      if (b) b.act();
    },
    press(down, e) {
      sfx.unlock();
      if (down && e && e.target !== ctx.canvas) { this.jumpDown(); return; } // A tap beside the picture: no point() comes for it.
      if (down) this.pendPress = true; else { this.pendPress = false; this.release(); }
    },
    hit(q, b) { return q.x >= b.x && q.x <= b.x + b.w && q.y >= b.y && q.y <= b.y + b.h; },
    point(q) {
      this.ptr = q;
      if (!this.pendPress) return;
      this.pendPress = false;
      const r = this.run;
      if (this.mode === 'play' && r && r.state === 'go' && !this.buttons().some((b) => b.hud && this.hit(q, b))) this.jumpDown();
    },
    tap() {
      const q = this.ptr; if (!q) return;
      if (this.mode === 'load') return;
      const list = this.buttons();
      const r = this.run;
      for (const b of list) {
        if (!this.hit(q, b)) continue;
        if (this.mode === 'play' && !b.hud && r.state === 'go') continue;
        const nav = this.navButtons(); const i = nav.indexOf(b); if (i >= 0) this.sel = i;
        if (this.mode !== 'play' || b.hud || r.state !== 'go') { if (!b.hud && this.mode !== 'shop') fx.click(); b.act(); }
        return;
      }
    },

    /* ----- Update ----- */
    update(dt) {
      this.t += dt;
      // The site paused the game (P, another tab): come back to our own pause menu, not straight into a jump.
      const now = performance.now(), gap = now - (this.lastU || now); this.lastU = now;
      if (gap > 300 && this.mode === 'play' && this.run && this.run.state === 'go') { this.togglePause(); return; }
      if (this.mode === 'load') { this.loadStep(); return; }
      if (this.mode !== 'play') {
        // Menus: the menu song plays on its own clock.
        this.mt = (this.mt || 0) + dt;
        this.mpos = (this.mpos || 0) + dt * phys(MENU_BPM).v;
        if (music.on && music.menu) this.mt += music.update(this.mpos, this.mt, MENU_WORLD);
        else if (!music.on && save.set.music && sfx.on && sfx.ac && sfx.ac.state === 'running' && this.t > 0.3) music.start(MENU_SONG, MENU_WORLD, this.mpos, this.mt, true);
        return;
      }
      const r = this.run; if (!r) return;
      this.updateParts(r, dt);
      if (r.flash > 0) r.flash -= dt;
      if (r.state === 'pause') return;
      if (r.state === 'dead') { r.deadT -= dt; if (r.deadT <= 0) this.afterDeath(); return; }
      if (r.state === 'done') {
        r.doneT += dt; r.p.x += phys(bpmAt(r.w, r.p.x)).v * dt; r.p.t += dt;
        if (music.on) music.update(r.p.x, r.p.t, r.w);
        if (r.doneT > 1.4 && !r.faded) { r.faded = true; music.stop(1.2); }
        return;
      }
      let corr = 0;
      if (!music.on && music.allowed() && sfx.ac && sfx.ac.state === 'running') music.start(r.song, r.w, r.p.x, r.p.t); // SOUND ON again: the song goes on from here.
      if (music.on && sfx.ac && sfx.ac.state === 'running') corr = music.update(r.p.x, r.p.t, r.w);
      r.acc += dt + corr;
      while (r.acc >= STEP && r.state === 'go') { r.acc -= STEP; this.tick(r); }
    },
    tick(r) {
      const p = r.p, w = r.w, ev = this.ev;
      ev.jump = ev.ring = ev.land = ev.pad = ev.flip = ev.coin = ev.dead = null;
      if (w.endless) {
        while (r.g.bar * 16 < p.x + 56) endlessBar(r.g);
        const st = w.stages.filter((s) => s.x <= p.x).length - 1;
        if (st !== r.stage && st >= 0) {
          r.stage = st; r.th = THEMES[(st * 4) % THEMES.length]; r.flash = 0.35;
          if (st > 0) A.banner('SPEED UP!', { color: r.th.a, sub: w.stages[st].bpm + ' BPM', size: 18, y: 120 });
        }
      }
      step(p, w, STEP, ev, r.got);
      const P = phys(bpmAt(w, p.x));
      if (ev.dead) { this.die(r); return; }
      if (ev.jump || ev.ring) {
        this.judge(r, P);
        if (ev.ring) { r.usedRings.add(ev.ring.id); fx.ring(); this.burst(r, ev.ring.x, ev.ring.y, GOLD, 10, 3); }
        else { fx.jump(); this.dust(r, 5); }
      }
      if (ev.land) { r.sq = 1; if (save.set.fx) this.dust(r, 3); }
      if (ev.pad) { fx.pad(); this.burst(r, ev.pad.x + 0.5, ev.pad.y, '#ffe14d', 12, 4); }
      if (ev.flip) { fx.flip(); this.burst(r, ev.flip.x + 0.5, ev.flip.y, '#5ce1e6', 14, 4); r.flash = 0.15; }
      if (ev.coin) this.coin(r, ev.coin);
      // Cues that went by without a jump break the combo.
      while (r.cueI < w.cues.length && w.cues[r.cueI].x < p.x - 2.2) {
        const c = w.cues[r.cueI++];
        if (!r.judged.has(c.n)) { if (r.combo > 0) this.pop(r, 'MISS', '#ff6b6b'); r.combo = 0; }
      }
      // Spin in the air, settle flat on the ground. Round characters roll.
      const ch = CHARS[save.char];
      if (ch.shape === 'circle') r.rot = p.x * 2 * p.gs;
      else if (!p.ground) r.rot += p.gs * Math.PI * STEP / (P.B);
      else { const q = Math.PI / 2, to = Math.round(r.rot / q) * q; r.rot += (to - r.rot) * Math.min(1, STEP * 30); }
      if (r.sq > 0) r.sq = Math.max(0, r.sq - STEP * 5);
      r.camY += (Math.max(0, clamp(r.camY, p.y - 8, p.y)) - r.camY) * Math.min(1, STEP * 7);
      if ((r.tick = (r.tick || 0) + 1) % 2 === 0) { r.trail.push({ x: p.x + 0.5, y: p.y + 0.5, t: this.t }); if (r.trail.length > 26) r.trail.shift(); this.trailParts(r); }
      // Progress.
      if (w.endless) {
        const beat = Math.floor(p.x / 4);
        if (beat > r.lastBeat && p.x > 0) { r.score += (beat - r.lastBeat); r.lastBeat = beat; setScore(r.score); }
      } else {
        const pct = clamp(Math.floor(p.x / w.len * 100), 0, 100);
        if (pct !== r.pct) { r.pct = pct; setScore(pct); }
        if (r.kind === 'practice') {
          while (r.cp + 1 < w.cps.length && w.cps[r.cp + 1].x <= p.x) { r.cp++; this.burst(r, w.cps[r.cp].x + 0.5, w.cps[r.cp].s.y + 0.5, '#7dff6b', 8, 2); }
        }
      }
      if (p.done) this.finish(r);
    },
    judge(r, P) {
      const p = r.p, w = r.w;
      const jx = p.pressX !== null && p.pressX <= p.x && p.x - p.pressX < 2 ? p.pressX : p.x;
      p.pressX = null;
      let best = null, bd = 2.01;
      for (let i = Math.max(0, r.cueI - 3); i < w.cues.length && w.cues[i].x < jx + 2.1; i++) {
        const c = w.cues[i], d = Math.abs(c.x - jx);
        if (!r.judged.has(c.n) && d < bd) { bd = d; best = c; }
      }
      if (!best) { if (r.combo >= 3) this.pop(r, 'MISS', '#ff6b6b'); r.combo = 0; return; }
      r.judged.add(best.n);
      const off = (jx - best.x) / P.v, J = JUDGE.find((j) => Math.abs(off) <= j[0]);
      r.combo++; r.hits++;
      if (J[1] === 'PERFECT') r.perfects++;
      r.bestCombo = Math.max(r.bestCombo, r.combo);
      const pts = J[3] * multOf(r.combo);
      r.score += pts;
      if (r.kind === 'endless') setScore(r.score);
      this.pop(r, J[1], J[2]);
      if (r.combo % 8 === 0 && r.combo / 8 < 8) { this.pop(r, 'x' + multOf(r.combo) + ' COMBO!', r.th.a, 1); r.flash = Math.max(r.flash, 0.12); }
      if (r.combo >= 50 && r.kind !== 'practice' && save.combo < 50) A.stat('rjcombo');
      if (r.kind !== 'practice' && r.combo > save.combo) save.combo = r.combo;
    },
    coin(r, o) {
      fx.coin();
      this.burst(r, o.x, o.y, GOLD, 10, 3);
      r.coinsRun++;
      if (r.kind === 'practice') return;
      setTimeout(writeSave, 0); // Right away, so the coin is kept if the page is closed in the middle of the run.
      r.score += 50;
      if (r.kind === 'endless') { save.coins++; setScore(r.score); }
      else {
        const L = save.lv[r.li];
        if (o.i < 31 && !(L.coins & (1 << o.i))) { L.coins |= 1 << o.i; save.coins++; r.newCoins++; }
      }
    },
    die(r) {
      const p = r.p;
      r.state = 'dead'; r.deadT = r.kind === 'practice' ? 0.55 : r.kind === 'endless' ? 1 : 0.8;
      r.dieX = p.x; p.hold = false;
      music.stop(0.04); fx.crash();
      if (save.set.shake) shake(8, 380);
      r.flash = 0.25;
      const c = CHARS[save.char].c;
      for (let i = 0; i < (save.set.fx ? 26 : 12); i++) {
        const a = Math.random() * TAU, s = 3 + Math.random() * 9;
        r.parts.push({ x: p.x + 0.5, y: p.y + 0.5, vx: Math.cos(a) * s, vy: Math.sin(a) * s + 3, life: 0.9, max: 0.9, size: 0.12 + Math.random() * 0.2, c: i % 3 ? c : '#ffffff', k: 'shard', rot: 0, vr: (Math.random() - 0.5) * 20 });
      }
      r.parts.push({ x: p.x + 0.5, y: p.y + 0.5, vx: 0, vy: 0, life: 0.5, max: 0.5, size: 0.4, c, k: 'ring' });
      if (r.kind === 'level') {
        const L = save.lv[r.li];
        L.att++;
        if (r.pct > L.best) { L.best = r.pct; this.newBest = { t: this.t, pct: r.pct }; this.storeBest(r.li, r.pct); }
        writeSave();
      } else if (r.kind === 'practice') {
        const L = save.lv[r.li];
        if (r.pct > L.pbest) { L.pbest = r.pct; writeSave(); }
      } else writeSave();
    },
    storeBest(li, pct) { const k = 'rhythm-' + (li + 1); if ((A.store.get(k) || 0) < pct) A.store.set(k, pct); A.best(k); },
    afterDeath() {
      const r = this.run;
      if (r.kind === 'endless') {
        save.ebest = Math.max(save.ebest, r.score); writeSave();
        this.again = { kind: 'endless' };
        r.state = 'over';
        over(r.score, 'Score ' + r.score.toLocaleString() + ' · best combo ' + r.bestCombo + ' · ' + r.coinsRun + ' coins.');
        return;
      }
      if (r.kind === 'practice' && r.cp >= 0) { const parts = r.parts; this.spawn(r.w.cps[r.cp]); r.parts = parts; }
      else this.spawn(null);
    },
    finish(r) {
      r.state = 'done'; r.doneT = 0; r.faded = false;
      fx.win();
      r.pct = 100; setScore(100);
      for (let i = 0; i < (save.set.fx ? 60 : 24); i++) r.parts.push({ x: r.p.x + 2 + Math.random() * 14, y: r.camY + 2 + Math.random() * 9, vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 6, life: 1.6, max: 1.6, size: 0.15 + Math.random() * 0.15, c: [GOLD, r.th.a, r.th.b, '#ffffff'][i % 4], k: 'confetti', rot: 0, vr: (Math.random() - 0.5) * 12 });
      const L = save.lv[r.li];
      r.unlocked = [];
      const before = CHARS.map((c, i) => owns(CHARS, save.chars, i)).concat(TRAILS.map((t, i) => owns(TRAILS, save.trails, i)));
      if (r.kind === 'practice') { L.pdone = true; L.pbest = 100; }
      else {
        r.firstClear = !L.done;
        L.done = true; L.best = 100; L.att++;
        L.score = Math.max(L.score, r.score); L.combo = Math.max(L.combo, r.bestCombo);
        this.storeBest(r.li, 100);
        A.stat('rjfirst');
        if (save.lv.every((l) => l.done)) A.stat('rjall');
      }
      const after = CHARS.map((c, i) => owns(CHARS, save.chars, i)).concat(TRAILS.map((t, i) => owns(TRAILS, save.trails, i)));
      after.forEach((v, i) => { if (v && !before[i]) r.unlocked.push(i < CHARS.length ? CHARS[i].name : TRAILS[i - CHARS.length].name + ' trail'); });
      r.nextOpened = r.li + 1 < LEVELS.length && levelOpen(r.li + 1);
      writeSave();
    },

    /* ----- Particles ----- */
    pop(r, text, c, big = 0) {
      r.pops = r.pops.filter((q) => q.big !== big);
      r.pops.push({ text, c, life: 0.7, max: 0.7, big });
    },
    burst(r, x, y, c, n, sp) {
      if (!save.set.fx) n = Math.ceil(n / 3);
      for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = sp * (0.4 + Math.random()); r.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5, max: 0.5, size: 0.1 + Math.random() * 0.1, c, k: 'dot' }); }
    },
    dust(r, n) {
      const p = r.p, y = p.gs > 0 ? p.y : p.y + 1;
      for (let i = 0; i < n; i++) r.parts.push({ x: p.x + Math.random() * 0.6, y, vx: -2 - Math.random() * 3, vy: p.gs * (0.5 + Math.random() * 2), life: 0.35, max: 0.35, size: 0.1 + Math.random() * 0.08, c: r.th.a, k: 'sq' });
    },
    trailParts(r) {
      if (!save.set.fx && Math.random() < 0.5) return;
      const p = r.p, kind = TRAILS[save.trail].kind, cx = p.x + 0.5, cy = p.y + 0.5, c = CHARS[save.char].c;
      const add = (o) => r.parts.push(Object.assign({ x: cx - 0.3, y: cy + (Math.random() - 0.5) * 0.5, vx: -1, vy: 0, life: 0.5, max: 0.5, size: 0.12, c, k: 'dot' }, o));
      if (kind === 'sparks') add({ vx: -3 - Math.random() * 3, vy: (Math.random() - 0.5) * 4, c: Math.random() < 0.5 ? '#ffffff' : c, size: 0.07 });
      else if (kind === 'bubbles' && r.tick % 4 === 0) add({ vy: 1 + Math.random(), k: 'bubble', size: 0.1 + Math.random() * 0.12, life: 0.8, max: 0.8 });
      else if (kind === 'fire') add({ vx: -2 - Math.random() * 2, vy: p.gs * (1 + Math.random() * 2), c: Math.random() < 0.5 ? '#ff7a1a' : '#ffd23f', size: 0.14 + Math.random() * 0.1, life: 0.4, max: 0.4, k: 'fire' });
      else if (kind === 'notes' && r.tick % 10 === 0) add({ vy: p.gs * 1.2, k: 'note', size: 0.4, life: 0.9, max: 0.9, c: hue(this.t * 120) });
      else if (kind === 'squares' && r.tick % 6 === 0) add({ x: p.x + 0.5, y: p.y + 0.5, vx: 0, k: 'ghost', size: 0.95, life: 0.35, max: 0.35, rot: r.rot });
    },
    updateParts(r, dt) {
      for (const q of r.parts) {
        q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt;
        if (q.k === 'shard' || q.k === 'dot') q.vy -= 18 * dt;
        if (q.k === 'confetti') { q.vy -= 6 * dt; q.vx *= 0.99; }
        if (q.vr) q.rot += q.vr * dt;
      }
      r.parts = r.parts.filter((q) => q.life > 0);
      if (r.parts.length > 400) r.parts.splice(0, r.parts.length - 400);
      for (const q of r.pops) q.life -= dt;
      r.pops = r.pops.filter((q) => q.life > 0);
    },
  };

  /* ---------- Drawing ---------- */
  function txt(s, x, y, size, color, align = 'center', base = 'middle') {
    ctx.font = font(size); ctx.textAlign = align; ctx.textBaseline = base; ctx.fillStyle = color; ctx.fillText(s, x, y);
  }
  function glowTxt(s, x, y, size, color, align = 'center') {
    ctx.font = font(size); ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, size / 4); ctx.strokeStyle = 'rgba(8,4,20,.85)'; ctx.strokeText(s, x, y);
    if (save.set.fx) { ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = size * 0.8; ctx.fillStyle = color; ctx.fillText(s, x, y); ctx.restore(); }
    ctx.fillStyle = color; ctx.fillText(s, x, y);
  }
  const DARK = '#0a0716';

  Object.assign(game, {
    draw() {
      if (this.mode === 'load') { this.drawLoad(); return; }
      if (this.mode === 'play' && this.run) { this.drawPlay(); return; }
      const th = THEMES[Math.floor(this.t / 12) % THEMES.length];
      const pos = this.mpos || 0;
      this.drawBack(th, pos, 0, pos);
      if (this.mode === 'menu' || this.mode === 'levels') this.drawMenuFloor(th, pos);
      if (this.mode !== 'menu') { ctx.fillStyle = 'rgba(8,4,20,.45)'; ctx.fillRect(0, 0, W, H); }
      if (this.mode === 'menu') this.drawMain(th, pos);
      else if (this.mode === 'levels') this.drawLevels(th);
      else if (this.mode === 'shop') this.drawShop(th, pos);
      else if (this.mode === 'settings') this.drawSettings(th);
      if (TOUCH && innerHeight > innerWidth * 1.05 && innerWidth < 600) { // A phone held upright (a tablet is big enough).
        ctx.fillStyle = 'rgba(8,4,20,.85)'; ctx.fillRect(0, H - 30, W, 30);
        txt('↻ TURN YOUR PHONE SIDEWAYS FOR A BIGGER SCREEN', W / 2, H - 15, 9, GOLD);
      }
    },

    /* ----- Background: sky, a striped sun, an equaliser skyline and a grid, all pulsing with the beat ----- */
    drawBack(th, camX, camY, songX) {
      ctx.drawImage(sky(th), 0, 0, W, H);
      const bf = ((songX / 4) % 1 + 1) % 1, pulse = Math.pow(1 - bf, 3);
      const hz = 262 + camY * TS * 0.25;
      // Sun.
      const sx = 590, sy = hz - 58, R = 74;
      if (save.set.fx) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35 + pulse * 0.25; ctx.drawImage(glow(th.b), sx - R * 2.2, sy - R * 2.2, R * 4.4, R * 4.4); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
      ctx.save(); ctx.beginPath(); ctx.arc(sx, sy, R, 0, TAU); ctx.clip();
      const sg = ctx.createLinearGradient(0, sy - R, 0, sy + R); sg.addColorStop(0, th.b); sg.addColorStop(1, th.a);
      ctx.fillStyle = sg; ctx.fillRect(sx - R, sy - R, R * 2, R * 2);
      ctx.fillStyle = th.s2;
      for (let i = 0; i < 6; i++) { const y = sy + i * 13 + ((songX * 0.5) % 13); ctx.fillRect(sx - R, y, R * 2, 2 + i * 1.2); }
      ctx.restore();
      // Equaliser skyline.
      const bw = 26, off = (camX * TS * 0.12) % bw;
      for (let i = -1; i < W / bw + 1; i++) {
        const k = i + Math.floor(camX * TS * 0.12 / bw), n = Math.sin(k * 12.9898) * 43758.5453, rnd = n - Math.floor(n);
        const band = k % 3 === 0 ? pulse : k % 3 === 1 ? Math.pow(1 - ((bf * 2) % 1), 2) : Math.pow(1 - ((bf * 4) % 1), 2) * 0.6;
        const h = 18 + rnd * 70 + band * 34;
        ctx.fillStyle = rgba(th.a, 0.1 + rnd * 0.08); ctx.fillRect(i * bw - off, hz - h, bw - 4, h);
        ctx.fillStyle = rgba(th.a, 0.45); ctx.fillRect(i * bw - off, hz - h, bw - 4, 2);
      }
      // Floating outlines.
      ctx.lineWidth = 2;
      for (let i = 0; i < 7; i++) {
        const s = 22 + (i % 3) * 16 + pulse * 6, x = (((i * 137 - camX * TS * 0.2) % (W + 160)) + W + 160) % (W + 160) - 80, y = 40 + ((i * 71) % 150) + camY * TS * 0.15;
        ctx.strokeStyle = rgba(i % 2 ? th.a : th.b, 0.18 + pulse * 0.12);
        ctx.save(); ctx.translate(x, y); ctx.rotate(this.t * (i % 2 ? 0.4 : -0.3) + i);
        if (i % 3 === 0) ctx.strokeRect(-s / 2, -s / 2, s, s);
        else { ctx.beginPath(); const nn = i % 3 === 1 ? 3 : 6; for (let j = 0; j <= nn; j++) { const a = j * TAU / nn; ctx[j ? 'lineTo' : 'moveTo'](Math.cos(a) * s / 2, Math.sin(a) * s / 2); } ctx.stroke(); }
        ctx.restore();
      }
      // Perspective grid between the horizon and the ground.
      ctx.fillStyle = rgba(th.s2, 0.75); ctx.fillRect(0, hz, W, H - hz);
      ctx.strokeStyle = rgba(th.a, 0.16 + pulse * 0.1); ctx.lineWidth = 1;
      ctx.beginPath();
      const vx = W / 2, shift = ((camX * TS) % 64) / 64;
      for (let i = -12; i <= 12; i++) { const bx = vx + (i - shift) * 90; ctx.moveTo(vx + (i - shift) * 8, hz); ctx.lineTo(bx, H); }
      for (let j = 0; j < 9; j++) { const y = hz + Math.pow(j / 8, 2) * (H - hz); ctx.moveTo(0, y); ctx.lineTo(W, y); }
      ctx.stroke();
      ctx.fillStyle = rgba(th.a, 0.5); ctx.fillRect(0, hz - 1, W, 2);
    },

    /* ----- The level ----- */
    drawPlay() {
      const r = this.run, p = r.p, w = r.w, th = r.th;
      const camX = p.x - PX / TS, cy = r.camY;
      const sx = (x) => (x - camX) * TS, sy = (y) => GY - (y - cy) * TS;
      this.drawBack(th, p.x, cy, p.x);
      // What is in view.
      const c0 = Math.floor(camX) - 2, c1 = Math.ceil(camX + W / TS) + 2;
      qn++;
      const vis = [];
      for (let c = c0; c <= c1; c++) { const b = w.idx.get(c); if (b) for (const o of b) if (o.q !== qn) { o.q = qn; vis.push(o); } }
      for (const o of w.open) if (o.q !== qn) { o.q = qn; vis.push(o); }
      const songX = p.x;
      const fill = mix(th.s2, '#000000', 0.45);
      // Solids.
      for (const o of vis) {
        if (o.k !== 'S') continue;
        const x0 = sx(Math.max(o.x0, c0)), x1 = sx(Math.min(o.x1, c1 + 1)), yt = Math.max(-4, sy(o.y1)), yb = Math.min(H + 4, sy(o.y0));
        if (yb <= yt || x1 <= x0) continue;
        const on = o.pulse === undefined || pulseOn(o, songX);
        const col = o.pulse === undefined ? th.a : th.b;
        if (o.pulse !== undefined) {
          let f = ((songX - o.pulse) / 4) % 1; if (f < 0) f += 1;
          const warn = f > 0.12 && f < 0.25;
          // A thin slab that blinks with the beat (it is only solid while lit), with a fading glow under it.
          const top = o.kind === 'floor', ey = top ? sy(o.y1) : sy(o.y0), th2 = 14, sy0 = top ? ey : ey - th2;
          const gg = ctx.createLinearGradient(0, ey, 0, ey + (top ? 90 : -90));
          gg.addColorStop(0, rgba(col, on ? 0.22 : 0.06)); gg.addColorStop(1, rgba(col, 0));
          ctx.fillStyle = gg; ctx.fillRect(x0, top ? ey : ey - 90, x1 - x0, 90);
          ctx.fillStyle = on ? rgba(col, warn ? 0.75 : 0.5) : rgba(col, 0.08); ctx.fillRect(x0 + 2, sy0, x1 - x0 - 4, th2);
          ctx.setLineDash(on ? [] : [5, 5]); ctx.strokeStyle = rgba(col, on ? 1 : 0.4); ctx.lineWidth = 2;
          ctx.strokeRect(x0 + 2, sy0, x1 - x0 - 4, th2); ctx.setLineDash([]);
          continue;
        }
        ctx.fillStyle = fill; ctx.fillRect(x0, yt, x1 - x0, yb - yt);
        // Tile lines.
        ctx.strokeStyle = rgba(col, 0.09); ctx.lineWidth = 1; ctx.beginPath();
        for (let x = Math.ceil(Math.max(o.x0, c0)); x < Math.min(o.x1, c1 + 1); x++) { ctx.moveTo(sx(x) + 0.5, yt); ctx.lineTo(sx(x) + 0.5, yb); }
        for (let y = Math.ceil(o.y0); y < o.y1; y++) { const yy = sy(y); if (yy > yt && yy < yb) { ctx.moveTo(x0, yy + 0.5); ctx.lineTo(x1, yy + 0.5); } }
        ctx.stroke();
        ctx.fillStyle = col;
        if (o.kind === 'block') {
          ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.strokeRect(x0 + 1, yt + 1, x1 - x0 - 2, yb - yt - 2);
          ctx.strokeStyle = rgba(col, 0.4); ctx.strokeRect(x0 + 7, yt + 7, x1 - x0 - 14, yb - yt - 14);
        } else {
          const ey = o.kind === 'floor' ? sy(o.y1) : sy(o.y0);
          if (save.set.fx) { ctx.fillStyle = rgba(col, 0.22); ctx.fillRect(x0, ey - 4, x1 - x0, 8); }
          ctx.fillStyle = col; ctx.fillRect(x0, ey - 1, x1 - x0, 3);
          if (o.x0 > c0) ctx.fillRect(sx(o.x0) - 1, yt, 2, yb - yt);
          if (o.x1 < c1) ctx.fillRect(sx(o.x1) - 1, yt, 2, yb - yt);
        }
      }
      // Finish gate.
      if (!w.endless && w.finish < c1 + 2) {
        const fx0 = sx(w.finish + 1);
        const g = ctx.createLinearGradient(fx0 - 30, 0, fx0 + 30, 0); g.addColorStop(0, rgba(th.a, 0)); g.addColorStop(0.5, rgba(th.a, 0.5)); g.addColorStop(1, rgba(th.a, 0));
        ctx.fillStyle = g; ctx.fillRect(fx0 - 30, 0, 60, H);
        for (let y = 0; y < H; y += 16) for (let k = 0; k < 2; k++) { ctx.fillStyle = (Math.floor(y / 16) + k) % 2 ? '#ffffff' : DARK; ctx.fillRect(fx0 - 8 + k * 8, y, 8, 16); }
      }
      // Practice checkpoints.
      if (r.kind === 'practice') w.cps.forEach((c, i) => {
        if (c.x < c0 || c.x > c1) return;
        const x = sx(c.x + 0.5), y = sy(c.s.y + 0.5) - (c.s.gs > 0 ? 26 : -26);
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = i <= r.cp ? '#7dff6b' : 'rgba(125,255,107,.15)'; ctx.fillRect(-6, -6, 12, 12);
        ctx.strokeStyle = '#7dff6b'; ctx.lineWidth = 2; ctx.strokeRect(-6, -6, 12, 12); ctx.restore();
      });
      // Start sign: level name and attempt.
      if (!w.endless) {
        const x = sx(START + 9);
        if (x > -300) {
          glowTxt((r.kind === 'practice' ? 'PRACTICE · ' : '') + 'LEVEL ' + (r.li + 1), x, sy(6.2), 12, th.a);
          glowTxt(LEVELS[r.li].name.toUpperCase(), x, sy(5.3), 16, '#ffffff');
          txt('ATTEMPT ' + r.attempts, x, sy(4.3), 10, rgba('#ffffff', 0.8));
        }
      }
      // Pads, rings, coins, saws, spikes.
      const L = r.kind === 'level' ? save.lv[r.li] : null;
      for (const o of vis) {
        if (o.k === 'P') this.drawPad(o, sx, sy);
        else if (o.k === 'R') this.drawRing(o, sx, sy, r.usedRings.has(o.id));
        else if (o.k === 'C' && !r.got[o.i]) this.drawCoin(sx(o.x), sy(o.y), L && o.i < 31 && (L.coins & (1 << o.i)) ? 0.35 : 1);
        else if (o.k === 'W') this.drawSaw(o, sx, sy, th);
      }
      ctx.lineJoin = 'miter';
      for (const o of vis) if (o.k === 'K') this.drawSpike(o, sx, sy, th);
      // Runner, trail and bits.
      if (r.state !== 'dead' && r.state !== 'over') this.drawTrail(r, sx, sy);
      this.drawParts(r, sx, sy);
      if (r.state !== 'dead' && r.state !== 'over') this.drawRunner(r, sx(p.x + 0.5), sy(p.y + 0.5));
      if (r.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.5, r.flash) + ')'; ctx.fillRect(0, 0, W, H); }
      this.drawHud(r, sx, sy);
    },
    drawSpike(o, sx, sy, th) {
      const x0 = sx(o.x + 0.08), x1 = sx(o.x + 0.92), xm = sx(o.x + 0.5), yb = sy(o.y), yt = sy(o.y + 0.82 * o.d);
      if (save.set.fx) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.45; ctx.drawImage(glow(th.b), xm - 22, (yb + yt) / 2 - 22, 44, 44); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
      ctx.beginPath(); ctx.moveTo(x0, yb); ctx.lineTo(xm, yt); ctx.lineTo(x1, yb); ctx.closePath();
      ctx.fillStyle = DARK; ctx.fill(); ctx.strokeStyle = th.b; ctx.lineWidth = 2; ctx.stroke();
      const k = 0.45, ym = yb + (yt - yb) * 0.15;
      ctx.beginPath(); ctx.moveTo(xm - (xm - x0) * k, ym); ctx.lineTo(xm, yb + (yt - yb) * 0.7); ctx.lineTo(xm + (x1 - xm) * k, ym); ctx.closePath();
      ctx.fillStyle = rgba(th.b, 0.4); ctx.fill();
    },
    drawSaw(o, sx, sy, th) {
      const x = sx(o.x), y = sy(o.y), R = o.r * TS;
      if (save.set.fx) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.drawImage(glow(th.b), x - R * 2, y - R * 2, R * 4, R * 4); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
      ctx.save(); ctx.translate(x, y); ctx.rotate(-this.t * 9);
      ctx.beginPath();
      for (let i = 0; i < 20; i++) { const a = i * TAU / 20, rr = i % 2 ? R : R * 0.78; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fillStyle = DARK; ctx.fill(); ctx.strokeStyle = th.b; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, R * 0.45, 0, TAU); ctx.strokeStyle = rgba(th.b, 0.6); ctx.stroke();
      ctx.fillStyle = th.b; ctx.fillRect(-2, -R * 0.45, 4, R * 0.9); ctx.restore();
    },
    drawPad(o, sx, sy) {
      const c = o.flip ? '#5ce1e6' : '#ffe14d', x = sx(o.x + 0.5), y = sy(o.y), d = o.d;
      const pulse = 0.5 + 0.5 * Math.sin(this.t * 10);
      const g = ctx.createLinearGradient(0, y, 0, y - d * TS * 1.6); g.addColorStop(0, rgba(c, 0.32 + pulse * 0.1)); g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g; ctx.fillRect(x - 12, Math.min(y, y - d * TS * 1.6), 24, TS * 1.6);
      ctx.beginPath(); ctx.ellipse(x, y, 13, 7, 0, d > 0 ? Math.PI : 0, d > 0 ? TAU : Math.PI); ctx.closePath();
      ctx.fillStyle = c; ctx.fill();
      ctx.fillStyle = DARK; ctx.font = font(8); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(o.flip ? '⇅' : d > 0 ? '▲' : '▼', x, y - d * 3.5);
    },
    drawRing(o, sx, sy, used) {
      const x = sx(o.x), y = sy(o.y), s = 1 + Math.sin(this.t * 9) * 0.08;
      ctx.globalAlpha = used ? 0.3 : 1;
      if (save.set.fx && !used) { ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(glow(GOLD), x - 30, y - 30, 60, 60); ctx.globalCompositeOperation = 'source-over'; }
      ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 15 * s, 0, TAU); ctx.stroke();
      ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(GOLD, 0.6); ctx.beginPath(); ctx.arc(x, y, 9, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    },
    drawCoin(x, y, a, still) {
      ctx.globalAlpha = a;
      if (save.set.fx && a > 0.5 && !still) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6; ctx.drawImage(glow(GOLD), x - 22, y - 22, 44, 44); ctx.globalAlpha = a; ctx.globalCompositeOperation = 'source-over'; }
      const rx = still ? 10 : Math.max(2, 10 * Math.abs(Math.cos(this.t * 3))), ry = 10;
      ctx.fillStyle = GOLD; ctx.strokeStyle = '#fff3b0'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); if (a > 0.5) ctx.fill(); ctx.stroke();
      if (a > 0.5) { ctx.fillStyle = '#b8860b'; ctx.beginPath(); ctx.ellipse(x, y, rx * 0.5, ry * 0.5, 0, 0, TAU); ctx.fill(); }
      ctx.globalAlpha = 1;
    },
    drawRunner(r, x, y) {
      const p = r.p, ch = CHARS[save.char], c = ch.shape === 'prism' ? hue(this.t * 90) : ch.c;
      if (save.set.fx) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.7; ctx.drawImage(glow(ch.c), x - 34, y - 34, 68, 68); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
      ctx.save(); ctx.translate(x, y);
      if (r.sq > 0) { const k = r.sq; ctx.translate(0, 14 * p.gs); ctx.scale(1 + 0.22 * k, 1 - 0.22 * k); ctx.translate(0, -14 * p.gs); }
      if (p.gs < 0) ctx.scale(1, -1);
      ctx.rotate(r.rot * p.gs);
      drawChar(ctx, ch, 28, this.t);
      ctx.restore();
      void c;
    },
    drawTrail(r, sx, sy) {
      const tr = r.trail, kind = TRAILS[save.trail].kind, c = CHARS[save.char].c;
      if (tr.length < 2) return;
      const n = tr.length;
      const line = (color, width, dy = 0) => {
        for (let i = 1; i < n; i++) {
          const a = i / n;
          ctx.strokeStyle = typeof color === 'function' ? color(i) : color; ctx.globalAlpha = a * 0.8; ctx.lineWidth = width * a;
          ctx.beginPath(); ctx.moveTo(sx(tr[i - 1].x), sy(tr[i - 1].y) + dy); ctx.lineTo(sx(tr[i].x), sy(tr[i].y) + dy); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      };
      ctx.lineCap = 'round';
      if (kind === 'line') line(c, 10);
      else if (kind === 'rainbow') { line((i) => hue(this.t * 200 + i * 14), 6, -5); line((i) => hue(this.t * 200 + i * 14 + 120), 6, 0); line((i) => hue(this.t * 200 + i * 14 + 240), 6, 5); }
      else if (kind === 'zap') {
        ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 2; ctx.beginPath();
        for (let i = 0; i < n; i++) { const j = Math.sin(i * 7.1 + Math.floor(this.t * 20) * 3.3) * 7; ctx[i ? 'lineTo' : 'moveTo'](sx(tr[i].x), sy(tr[i].y) + j); }
        ctx.stroke(); line(rgba('#5ce1e6', 1), 7);
      } else line(rgba(c, 0.6), 4);
      ctx.lineCap = 'butt';
    },
    drawParts(r, sx, sy) {
      for (const q of r.parts) {
        const a = clamp(q.life / q.max, 0, 1), x = sx(q.x), y = sy(q.y), s = q.size * TS;
        ctx.globalAlpha = a;
        if (q.k === 'ring') { ctx.strokeStyle = q.c; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, s + (1 - a) * 70, 0, TAU); ctx.stroke(); }
        else if (q.k === 'bubble') { ctx.strokeStyle = q.c; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.stroke(); }
        else if (q.k === 'fire') { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = q.c; ctx.beginPath(); ctx.arc(x, y, s * (0.5 + a * 0.5), 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
        else if (q.k === 'note') txt('♪', x, y, 12, q.c);
        else if (q.k === 'ghost') { ctx.save(); ctx.translate(x, y); ctx.rotate(-(q.rot || 0)); ctx.strokeStyle = q.c; ctx.lineWidth = 2; ctx.globalAlpha = a * 0.6; ctx.strokeRect(-s / 2, -s / 2, s, s); ctx.restore(); }
        else if (q.k === 'shard' || q.k === 'confetti') { ctx.save(); ctx.translate(x, y); ctx.rotate(q.rot || 0); ctx.fillStyle = q.c; ctx.fillRect(-s / 2, -s / 3, s, s * (q.k === 'confetti' ? 0.5 : 0.66)); ctx.restore(); }
        else { ctx.fillStyle = q.c; ctx.fillRect(x - s / 2, y - s / 2, s, s); }
      }
      ctx.globalAlpha = 1;
    },
    hudButton(b, icon) {
      const hov = this.ptr && this.hit(this.ptr, b) && !TOUCH;
      rrect(ctx, b.x, b.y, b.w, b.h, 8); ctx.fillStyle = hov ? 'rgba(255,255,255,.18)' : 'rgba(8,4,20,.55)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2; ctx.stroke();
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
      if (icon === 'pause') { if (this.run.state === 'pause') poly(ctx, [[cx - 6, cy - 9], [cx + 9, cy], [cx - 6, cy + 9]]), ctx.fill(); else { ctx.fillRect(cx - 8, cy - 9, 5, 18); ctx.fillRect(cx + 3, cy - 9, 5, 18); } }
      else if (icon === 'restart') { ctx.beginPath(); ctx.arc(cx, cy, 9, -Math.PI * 0.3, Math.PI * 1.5); ctx.stroke(); poly(ctx, [[cx + 2, cy - 15], [cx + 9, cy - 9], [cx + 1, cy - 4]]); ctx.fill(); }
      else { poly(ctx, [[cx, cy - 11], [cx + 11, cy - 1], [cx + 7, cy - 1], [cx + 7, cy + 10], [cx - 7, cy + 10], [cx - 7, cy - 1], [cx - 11, cy - 1]]); ctx.fill(); }
    },
    drawHud(r, sx, sy) {
      const w = r.w, th = r.th, p = r.p;
      const bs = this.buttons();
      bs.filter((b) => b.hud).forEach((b) => this.hudButton(b, b.hud));
      if (r.kind === 'endless') {
        glowTxt(r.score.toLocaleString(), W / 2, 26, 18, '#ffffff');
        txt(bpmAt(w, p.x) + ' BPM', W / 2, 50, 8, rgba('#ffffff', 0.7));
      } else {
        const bx = 170, bw = 400, by = 18;
        rrect(ctx, bx, by, bw, 14, 7); ctx.fillStyle = 'rgba(8,4,20,.6)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5; ctx.stroke();
        const pct = r.state === 'done' ? 1 : clamp(p.x / w.len, 0, 1);
        if (pct > 0) { rrect(ctx, bx + 2, by + 2, Math.max(10, (bw - 4) * pct), 10, 5); ctx.fillStyle = r.kind === 'practice' ? '#7dff6b' : th.a; ctx.fill(); }
        const L = save.lv[r.li], best = r.kind === 'practice' ? L.pbest : L.best;
        if (best > 0 && best < 100) { ctx.fillStyle = '#ffffff'; ctx.fillRect(bx + 2 + (bw - 4) * best / 100 - 1, by - 3, 2, 20); }
        txt(Math.floor(pct * 100) + '%', bx + bw + 12, by + 8, 10, '#ffffff', 'left');
        if (r.kind === 'practice') txt('PRACTICE · CHECKPOINT ' + (r.cp + 1) + '/' + w.cps.length, bx + bw / 2, by + 30, 7, '#7dff6b');
      }
      // Combo and coins, top right.
      if (r.combo >= 2) {
        const m = multOf(r.combo);
        glowTxt(r.combo + ' COMBO', W - 14, 22, 11, m > 1 ? th.a : '#ffffff', 'right');
        if (m > 1) txt('x' + m, W - 14, 42, 10, GOLD, 'right');
      }
      this.drawCoin(W - 26, r.combo >= 2 ? 64 : 26, 1);
      txt(String(r.coinsRun), W - 42, r.combo >= 2 ? 65 : 27, 10, GOLD, 'right');
      // Timing words above the runner.
      for (const q of r.pops) {
        const a = q.life / q.max, k = 1 - a;
        ctx.globalAlpha = Math.min(1, a * 2.5);
        if (q.big) glowTxt(q.text, W / 2, 92 - k * 10, 16, q.c);
        else glowTxt(q.text, PX + 16, sy(p.y + (p.gs > 0 ? 1.8 : -0.8)) - k * 18 * p.gs, 10, q.c);
        ctx.globalAlpha = 1;
      }
      if (r.state === 'dead' && r.kind !== 'endless') {
        const s = 1 + Math.max(0, r.deadT - 0.5) * 2;
        ctx.save(); ctx.translate(W / 2, 170); ctx.scale(s, s); glowTxt(r.pct + '%', 0, 0, 28, '#ffffff'); ctx.restore();
        if (this.newBest && this.t - this.newBest.t < 1 && r.kind === 'level') glowTxt('NEW BEST!', W / 2, 214, 12, GOLD);
      }
      if (r.state === 'pause') {
        ctx.fillStyle = 'rgba(8,4,20,.72)'; ctx.fillRect(0, 0, W, H);
        glowTxt('PAUSED', W / 2, 120, 24, th.a);
        bs.filter((b) => !b.hud).forEach((b, i) => this.button(b, i === this.sel, th));
      }
      if (r.state === 'done') this.drawDone(r, bs, th);
    },
    drawDone(r, bs, th) {
      const a = clamp(r.doneT * 2, 0, 1), k = 1 - Math.pow(1 - a, 3);
      ctx.save(); ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(8,4,20,.6)'; ctx.fillRect(0, 0, W, H);
      ctx.translate(W / 2, H / 2); ctx.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k); ctx.translate(-W / 2, -H / 2);
      rrect(ctx, 110, 62, W - 220, 350, 16); ctx.fillStyle = 'rgba(12,8,28,.94)'; ctx.fill(); ctx.strokeStyle = th.a; ctx.lineWidth = 3; ctx.stroke();
      glowTxt(r.kind === 'practice' ? 'PRACTICE COMPLETE!' : 'LEVEL COMPLETE!', W / 2, 100, 20, GOLD);
      txt('LEVEL ' + (r.li + 1) + ' · ' + LEVELS[r.li].name.toUpperCase(), W / 2, 134, 10, th.a);
      const w = r.w, L = save.lv[r.li];
      const rows = r.kind === 'practice'
        ? [['ATTEMPTS', String(r.attempts)], ['CHECKPOINTS', w.cps.length + ''], ['', 'Now try it without checkpoints!']]
        : [['ATTEMPTS', String(r.attempts)], ['PERFECT JUMPS', r.perfects + ' / ' + w.cues.length], ['BEST COMBO', String(r.bestCombo)],
          ['COINS', bitCount(L.coins) + ' / ' + w.coinCount + (r.newCoins ? '  (+' + r.newCoins + ')' : '')], ['SCORE', r.score.toLocaleString() + (r.score >= L.score ? '  BEST!' : '')]];
      rows.forEach(([l, v], i) => { if (l) { txt(l, 200, 168 + i * 28, 9, rgba('#ffffff', 0.7), 'left'); txt(v, W - 200, 168 + i * 28, 10, '#ffffff', 'right'); } else txt(v, W / 2, 168 + i * 28, 9, '#7dff6b'); });
      if (r.unlocked && r.unlocked.length) txt('UNLOCKED: ' + r.unlocked.join(', '), W / 2, 324, 8, GOLD);
      else if (r.nextOpened && r.li + 1 < LEVELS.length) txt('LEVEL ' + (r.li + 2) + ' IS OPEN', W / 2, 324, 8, '#7dff6b');
      ctx.restore();
      bs.filter((b) => !b.hud).forEach((b, i) => this.button(b, i === this.sel, th));
    },

    /* ----- Menus ----- */
    button(b, focus, th) {
      const hov = this.ptr && this.hit(this.ptr, b) && !TOUCH;
      const hi = focus || hov;
      rrect(ctx, b.x, b.y, b.w, b.h, 10);
      ctx.fillStyle = 'rgba(8,4,20,.88)'; ctx.fill();
      if (b.on || hi) { ctx.fillStyle = rgba(th.a, b.on ? 0.3 : 0.22); ctx.fill(); }
      if (hi && save.set.fx) { ctx.save(); ctx.shadowColor = th.a; ctx.shadowBlur = 14; ctx.strokeStyle = th.a; ctx.lineWidth = 2.5; ctx.stroke(); ctx.restore(); }
      else { ctx.strokeStyle = hi || b.on ? th.a : rgba(th.a, 0.55); ctx.lineWidth = 2; ctx.stroke(); }
      if (b.label) txt(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.big ? 13 : 10, '#ffffff');
    },
    drawMenuFloor(th, pos) {
      // A floor with the runner hopping on every beat.
      const gy = 404;
      ctx.fillStyle = mix(th.s2, '#000000', 0.45); ctx.fillRect(0, gy, W, H - gy);
      ctx.fillStyle = th.a; ctx.fillRect(0, gy - 1, W, 3);
      ctx.strokeStyle = rgba(th.a, 0.1); ctx.lineWidth = 1; ctx.beginPath();
      for (let x = -((pos * TS) % TS); x < W; x += TS) { ctx.moveTo(x + 0.5, gy); ctx.lineTo(x + 0.5, H); }
      ctx.stroke();
    },
    drawMain(th, pos) {
      const bf = ((pos / 4) % 1 + 1) % 1, hop = Math.sin(bf * Math.PI), pulse = Math.pow(1 - bf, 3);
      // Title.
      const s = 1 + pulse * 0.04;
      ctx.save(); ctx.translate(222, 112); ctx.scale(s, s);
      glowTxt('RHYTHM', 0, -26, 34, th.a); glowTxt('JUMPER', 0, 22, 34, th.b);
      ctx.restore();
      txt('JUMP TO THE BEAT', 222, 172, 9, rgba('#ffffff', 0.75));
      // The runner hopping on the floor, with its trail.
      const ch = CHARS[save.char], x = 222, y = 404 - 15 - hop * 70;
      const tr = TRAILS[save.trail];
      for (let i = 1; i < 12; i++) {
        const bb = bf - i * 0.035, hh = Math.sin((((bb % 1) + 1) % 1) * Math.PI), yy = 404 - 15 - hh * 70;
        ctx.globalAlpha = (1 - i / 12) * 0.5; ctx.fillStyle = tr.kind === 'rainbow' ? hue(this.t * 200 + i * 20) : ch.c;
        ctx.fillRect(x - i * 9 - 4, yy - 4, 8, 8);
      }
      ctx.globalAlpha = 1;
      if (save.set.fx) { ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(glow(ch.c), x - 40, y - 40, 80, 80); ctx.globalCompositeOperation = 'source-over'; }
      ctx.save(); ctx.translate(x, y); ctx.rotate(-bf * Math.PI); drawChar(ctx, ch, 34, this.t); ctx.restore();
      // Coins and records.
      this.coinPill(th);
      const done = save.lv.filter((l) => l.done).length;
      txt('LEVELS ' + done + '/15', 222, 206, 9, '#ffffff');
      txt('ENDLESS BEST ' + Math.max(save.ebest, A.store.get('rhythm') || 0).toLocaleString(), 222, 226, 9, '#ffffff');
      if (save.combo) txt('BEST COMBO ' + save.combo, 222, 246, 9, '#ffffff');
      this.buttons().forEach((b, i) => this.button(b, i === this.sel, th));
    },
    coinPill(th) {
      rrect(ctx, W - 150, 14, 136, 34, 17); ctx.fillStyle = 'rgba(8,4,20,.7)'; ctx.fill(); ctx.strokeStyle = rgba(GOLD, 0.8); ctx.lineWidth = 2; ctx.stroke();
      this.drawCoin(W - 128, 31, 1, true); txt(save.coins.toLocaleString(), W - 26, 32, 12, GOLD, 'right');
    },
    drawLevels(th) {
      glowTxt(this.practice ? 'PRACTICE' : 'LEVELS', W / 2 - 20, 30, 16, this.practice ? '#7dff6b' : th.a);
      const bs = this.buttons();
      bs.forEach((b, i) => {
        if (b.level === undefined) { this.button(b, i === this.sel, th); return; }
        const li = b.level, L = save.lv[li], LV = LEVELS[li], lt = THEMES[LV.theme], open = levelOpen(li);
        const hov = this.ptr && this.hit(this.ptr, b) && !TOUCH, hi = i === this.sel || hov;
        ctx.save();
        if (this.flashLock && this.flashLock.i === li && this.t - this.flashLock.t < 0.4) ctx.translate(Math.sin((this.t - this.flashLock.t) * 60) * 4, 0);
        rrect(ctx, b.x, b.y, b.w, b.h, 10);
        const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h); g.addColorStop(0, rgba(lt.s1, 0.95)); g.addColorStop(1, rgba(lt.s2, 0.95));
        ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = open ? (hi ? '#ffffff' : lt.a) : 'rgba(255,255,255,.2)'; ctx.lineWidth = hi ? 3 : 2; ctx.stroke();
        ctx.globalAlpha = open ? 1 : 0.4;
        txt(String(li + 1), b.x + 12, b.y + 20, 14, lt.a, 'left');
        txt(LV.tag, b.x + b.w - 10, b.y + 20, 7, ['#7dff6b', '#5ce1e6', '#ffb347', '#ff6b9a', '#d36bff'][LV.tier - 1], 'right');
        txt(LV.name.toUpperCase(), b.x + b.w / 2, b.y + 46, LV.name.length > 13 ? 7 : 8, '#ffffff');
        const pct = this.practice ? L.pbest : L.best;
        rrect(ctx, b.x + 10, b.y + 62, b.w - 20, 8, 4); ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fill();
        if (pct > 0) { rrect(ctx, b.x + 10, b.y + 62, Math.max(8, (b.w - 20) * pct / 100), 8, 4); ctx.fillStyle = this.practice ? '#7dff6b' : lt.a; ctx.fill(); }
        txt(((this.practice ? L.pdone : L.done) ? '✓ ' : '') + pct + '%', b.x + 10, b.y + 86, 8, '#ffffff', 'left');
        const cc = this.worlds[li] ? this.worlds[li].coinCount : 0;
        this.drawCoin(b.x + b.w - 46, b.y + 86, 1, true); txt(bitCount(L.coins) + '/' + cc, b.x + b.w - 10, b.y + 87, 7, GOLD, 'right');
        ctx.globalAlpha = 1;
        if (!open) {
          const cx = b.x + b.w / 2, cy = b.y + 18;
          rrect(ctx, cx - 9, cy - 3, 18, 14, 3); ctx.fillStyle = '#d8d0ee'; ctx.fill();
          ctx.strokeStyle = '#d8d0ee'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy - 3, 5.5, Math.PI, 0); ctx.stroke();
        }
        ctx.restore();
      });
      txt(this.practice ? 'Checkpoints catch you when you crash. Finishing here opens the next level too.' : 'Finish a level (or practise it to the end) to open the next one.', W / 2, 436, 7, rgba('#ffffff', 0.7));
    },
    drawShop(th, pos) {
      this.coinPill(th);
      const bs = this.buttons(), list = this.tab ? TRAILS : CHARS, mine = this.tab ? save.trails : save.chars, eq = this.tab ? save.trail : save.char;
      bs.forEach((b, i) => {
        if (b.item === undefined && !b.action) { this.button(b, i === this.sel, th); return; }
        if (b.action) return;
        const it = list[b.item], have = owns(list, mine, b.item), picked = this.pick === b.item;
        const hov = this.ptr && this.hit(this.ptr, b) && !TOUCH;
        rrect(ctx, b.x, b.y, b.w, b.h, 10); ctx.fillStyle = picked ? rgba(th.a, 0.25) : 'rgba(8,4,20,.7)'; ctx.fill();
        ctx.strokeStyle = picked ? '#ffffff' : i === this.sel || hov ? th.a : rgba(th.a, 0.4); ctx.lineWidth = picked ? 3 : 2; ctx.stroke();
        const cx = b.x + b.w / 2;
        ctx.globalAlpha = have ? 1 : 0.55;
        if (this.tab) this.trailSwatch(it, b.x + 14, b.y + 22, b.w - 28);
        else { ctx.save(); ctx.translate(cx, b.y + 42); drawChar(ctx, it, 36, this.t); ctx.restore(); }
        ctx.globalAlpha = 1;
        txt(it.name, cx, b.y + 80, 8, '#ffffff');
        if (eq === b.item) txt('EQUIPPED', cx, b.y + 100, 7, '#7dff6b');
        else if (have) txt('OWNED', cx, b.y + 100, 7, rgba('#ffffff', 0.7));
        else if (it.need) txt('🔒 LOCKED', cx, b.y + 100, 7, '#ff9aa8');
        else { this.drawCoin(cx - 22, b.y + 100, 1); txt(String(it.cost), cx - 8, b.y + 101, 8, save.coins >= it.cost ? GOLD : '#ff9aa8', 'left'); }
      });
      // The picked item: a preview and what the button does.
      const it = list[this.pick], have = owns(list, mine, this.pick);
      rrect(ctx, 22, 318, W - 44, 118, 12); ctx.fillStyle = 'rgba(8,4,20,.92)'; ctx.fill(); ctx.strokeStyle = rgba(th.a, 0.5); ctx.lineWidth = 2; ctx.stroke();
      const ch = this.tab ? CHARS[save.char] : it, tr = this.tab ? it : TRAILS[save.trail];
      const bf = ((pos / 4) % 1 + 1) % 1, px = 120, py = 400 - Math.sin(bf * Math.PI) * 46;
      if (tr.kind === 'rainbow' || tr.kind === 'line' || tr.kind === 'zap') this.trailSwatch(tr, 40, 400 - 18, 66, true);
      else for (let i = 1; i < 8; i++) { ctx.globalAlpha = (1 - i / 8) * 0.6; ctx.fillStyle = ch.c; ctx.fillRect(px - 12 - i * 9, py - 3 + Math.sin(this.t * 6 + i) * 3, 6, 6); }
      ctx.globalAlpha = 1;
      ctx.save(); ctx.translate(px, py); ctx.rotate(-bf * Math.PI); drawChar(ctx, ch, 30, this.t); ctx.restore();
      txt(it.name + (this.tab ? ' TRAIL' : ''), 190, 348, 12, '#ffffff', 'left');
      const why = have ? (((this.tab ? save.trail : save.char) === this.pick) ? 'Equipped. Have fun!' : 'Yours. Tap EQUIP to use it.')
        : it.need ? 'Unlock: ' + it.needText + '.' : save.coins >= it.cost ? 'Costs ' + it.cost + ' coins.' : 'Costs ' + it.cost + ' coins.|Earn more in levels and Endless!';
      why.split('|').forEach((l, i) => txt(l, 190, 374 + i * 20, 8, this.poor && this.t - this.poor < 1 && !have ? '#ff9aa8' : rgba('#ffffff', 0.8), 'left'));
      if (this.bought && this.t - this.bought.t < 1.2) glowTxt('UNLOCKED!', 190, 412, 10, GOLD, 'left');
      const ab = bs.find((b) => b.action);
      ab.label = have ? ((this.tab ? save.trail : save.char) === this.pick ? 'EQUIPPED' : 'EQUIP') : it.need ? 'LOCKED' : 'BUY ' + it.cost;
      this.button(ab, bs.indexOf(ab) === this.sel, th);
    },
    trailSwatch(tr, x, y, w, small) {
      const n = 16, pts = [];
      for (let i = 0; i < n; i++) pts.push([x + i * w / (n - 1), y + 24 + Math.sin(i * 0.5 + this.t * 4) * (small ? 6 : 10)]);
      const c = CHARS[save.char].c;
      ctx.lineCap = 'round';
      for (let i = 1; i < n; i++) {
        const a = i / n;
        ctx.globalAlpha = a; ctx.lineWidth = (tr.kind === 'line' ? 9 : 5) * a;
        ctx.strokeStyle = tr.kind === 'rainbow' ? hue(this.t * 200 + i * 20) : tr.kind === 'fire' ? (i % 2 ? '#ff7a1a' : '#ffd23f') : tr.kind === 'zap' ? '#e8fbff' : c;
        ctx.beginPath(); ctx.moveTo(pts[i - 1][0], pts[i - 1][1] + (tr.kind === 'zap' ? (i % 2 ? 5 : -5) : 0)); ctx.lineTo(pts[i][0], pts[i][1] + (tr.kind === 'zap' ? (i % 2 ? -5 : 5) : 0)); ctx.stroke();
        if (tr.kind === 'squares' && i % 3 === 0) { ctx.lineWidth = 1.5; ctx.strokeRect(pts[i][0] - 5, pts[i][1] - 5, 10, 10); }
        if (tr.kind === 'bubbles' && i % 3 === 0) { ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(pts[i][0], pts[i][1] - 10, 4, 0, TAU); ctx.stroke(); }
        if (tr.kind === 'sparks' && i % 2 === 0) { ctx.fillStyle = '#ffffff'; ctx.fillRect(pts[i][0], pts[i][1] + Math.sin(i * 9 + this.t * 20) * 8, 2, 2); }
        if (tr.kind === 'notes' && i % 5 === 0) { ctx.globalAlpha = 1; txt('♪', pts[i][0], pts[i][1] - 12, 10, hue(i * 40)); }
      }
      ctx.globalAlpha = 1; ctx.lineCap = 'butt';
    },
    drawSettings(th) {
      glowTxt('SETTINGS', W / 2, 30, 16, th.a);
      const bs = this.buttons();
      bs.forEach((b, i) => {
        if (b.row) txt(b.row, 150, b.y + b.h / 2, 11, '#ffffff', 'left');
        this.button(b, i === this.sel, th);
      });
      txt((save.set.offset > 0 ? '+' : '') + save.set.offset + ' MS', 560, 302 + 23, 10, GOLD);
      txt('If the music sounds late (Bluetooth headphones), press + until the beat matches the jumps.', W / 2, 376, 7, rgba('#ffffff', 0.75));
      txt('Low effects draws fewer glows and sparks: smoother on older phones.', W / 2, 396, 7, rgba('#ffffff', 0.75));
      txt('The SOUND button above the game turns every sound on or off.', W / 2, 416, 7, rgba('#ffffff', 0.75));
    },
    drawLoad() {
      const th = THEMES[0];
      ctx.fillStyle = '#07041a'; ctx.fillRect(0, 0, W, H);
      glowTxt('RHYTHM JUMPER', W / 2, 150, 28, th.a);
      const p = this.loadP || 0;
      rrect(ctx, 200, 230, 400, 18, 9); ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fill(); ctx.strokeStyle = rgba(th.a, 0.6); ctx.lineWidth = 2; ctx.stroke();
      if (p > 0) { rrect(ctx, 203, 233, Math.max(12, 394 * p), 12, 6); ctx.fillStyle = th.a; ctx.fill(); }
      txt(p < 1 ? 'BUILDING LEVELS AND MUSIC... ' + Math.floor(p * 100) + '%' : 'READY!', W / 2, 276, 9, '#ffffff');
      ctx.save(); ctx.translate(W / 2, 330 - Math.abs(Math.sin(this.t * 6)) * 24); ctx.rotate(this.t * 6); drawChar(ctx, CHARS[save.char], 30, this.t); ctx.restore();
      txt('TIP: LISTEN! EVERY JUMP IS ON A NOTE.', W / 2, 400, 8, rgba('#ffffff', 0.6));
    },
  });

  A.register('rhythm', game);
  // For tests: ?rjtest puts the game on window.RJ.
  if (typeof location !== 'undefined' && /[?&]rjtest/.test(location.search)) window.RJ = game;
})();
