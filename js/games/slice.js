/* Smoothie Slice. Loaded on demand by js/arcade.js the first time the game is opened.
   A juice bar on the beach: fruit is tossed up from behind the counter and you swipe through it to slice it.
   On a touch screen you swipe with a finger (two fingers work too); on a computer you hold the mouse button and swipe.
   Points: 1 a fruit. Three or more fruit in one swipe is a combo, worth as many extra points as fruit in it.
   A rare golden apple is worth 10. Hot chillies are the thing NOT to slice.
   The smoothie cup: every sliced fruit pours a layer of its colour into the cup on the counter. A full cup starts a
   BLENDER BLAST: 6 seconds of fruit rain with every point doubled, no chillies, and nothing that falls costs a life.
   Three modes, picked on the game's own menu:
     Classic         3 lives. A fruit that falls back behind the counter costs one, a sliced chilli ends the game.
                     It gets faster and fuller the longer you last. Leaderboard: slice.
     60-Second Rush  No lives. A sliced chilli costs 10 points. Leaderboard: slicerush.
     Relax           90 seconds, no chillies, no lives, no leaderboard (its best is kept on this device only).
   Everything is drawn here with canvas shapes: there are no picture or sound files. */
(() => {
  const { ctx, clamp, sfx, store, setScore, over, calm } = Arcade;

  const TAU = Math.PI * 2;
  // The size of the picture and where things are in it: set by place(), below the drawings.
  let W, H;
  let FLOOR; // The top of the counter. Fruit comes up from behind it and is lost when it falls back behind it.
  let LOW; // How high everything flies, next to the upright picture (1). Things also fall that much slower, so they are in the air just as long.
  let SEA, ROOF; // Where the sea starts, and the top of the awning.
  const GRAV = 620; // Pixels per second, per second.
  const CHAIN = 0.32; // Fruit sliced less than this many seconds apart, by the same finger, are one swipe.
  const TRAIL = 0.17; // How long the ribbon behind the finger lasts, in seconds.
  const BLAST = 6, RAIN_GAP = 0.15; // A Blender Blast lasts this long, with a fruit falling from the top this often.
  const CUP0 = 18, CUP_STEP = 6, CUP_MAX = 60; // Fruit to fill the first cup, how much bigger each next one is, and the biggest.
  const INTRO = 1.1;
  const MODES = {
    classic: { n: 1, name: 'Classic', text: '3 lives · watch out for chillies', tab: '#ff6f91', board: 'slice', lives: 3, time: 0 },
    rush: { n: 2, name: '60-Second Rush', text: 'Slice all you can in 60 seconds', tab: '#ffb238', board: 'slicerush', lives: 0, time: 60 },
    relax: { n: 3, name: 'Relax', text: '90 seconds, no chillies, no lives', tab: '#56d3c6', board: 'slicerelax', lives: 0, time: 90 },
  };
  const ORDER = ['classic', 'rush', 'relax'];
  const INK = '#1d1b26', GRAPE = '#6658D3', SUN = '#ffd23f', ROSE = '#ff4f9a';
  const TOUCH = Arcade.touch; // Only for the texts. A laptop with a touch screen counts as a computer: there you must hold the button.

  // A chunky font for the big words (Lilita One, served from this site). Until it has loaded the fallback is used.
  const BIG = '"Lilita One", "Arial Black", Impact, sans-serif';
  const SMALL = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  try { const ff = new FontFace('Lilita One', 'url(' + Arcade.root + 'fonts/lilita-one.woff2)'); document.fonts.add(ff); ff.load().catch(() => {}); } catch (e) {}

  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const mix = (list) => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
  const backOut = (t) => { const c = 1.70158; t = clamp(t, 0, 1) - 1; return 1 + (c + 1) * t * t * t + c * t * t; };
  // Numbers that look random but are the same every time, for speckles and seeds in the drawings.
  const fixed = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const inside = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  // How far point c is from the line from a to b.
  function reach(a, b, c) {
    const dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy;
    const t = len ? clamp(((c.x - a.x) * dx + (c.y - a.y) * dy) / len, 0, 1) : 0;
    return Math.hypot(a.x + dx * t - c.x, a.y + dy * t - c.y);
  }

  /* ---------- Pictures painted once ---------- */
  // Fruit, the beach and the counter never change, so each is painted once into its own small canvas and then stamped.
  // They are painted as sharp as the game screen is right now, and thrown away when the game is closed.
  const layers = new Map();
  let sharp = 1;
  function layer(key, w, h, paint, most = 3) {
    const d = Math.min(sharp, most);
    let l = layers.get(key);
    if (!l || l.d !== d) {
      if (l) { l.width = 0; l.height = 0; } // iPhones only give a canvas's memory back late, so hand it back now.
      l = document.createElement('canvas'); l.width = Math.ceil(w * d); l.height = Math.ceil(h * d); l.d = d;
      const g = l.getContext('2d'); g.scale(d, d); paint(g);
      layers.set(key, l);
    }
    return l;
  }
  function freeLayers() { layers.forEach((l) => { l.width = 0; l.height = 0; }); layers.clear(); }

  function gloss(g, r, c0, c1, c2) {
    const gr = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.15);
    gr.addColorStop(0, c0); gr.addColorStop(0.55, c1); gr.addColorStop(1, c2);
    return gr;
  }
  function shine(g, r, y = 0) {
    g.save(); g.translate(-r * 0.35, y - r * 0.42); g.rotate(-0.6);
    g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(0, 0, r * 0.32, r * 0.14, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(r * 0.42, r * 0.08, r * 0.05, 0, TAU); g.fill();
    g.restore();
  }
  const edge = (g, col, w = 2.5) => { g.lineWidth = w; g.strokeStyle = col; g.lineJoin = 'round'; g.stroke(); };
  const oval = (rx, ry) => (g, r) => { g.beginPath(); g.ellipse(0, 0, r * rx, r * ry, 0, 0, TAU); };
  function star(g, x, y, s) {
    g.beginPath(); g.moveTo(x, y - s * 2); g.quadraticCurveTo(x, y, x + s * 2, y); g.quadraticCurveTo(x, y, x, y + s * 2);
    g.quadraticCurveTo(x, y, x - s * 2, y); g.quadraticCurveTo(x, y, x, y - s * 2); g.fill();
  }
  // Leaves, drawn on the whole fruit and on its cut halves alike.
  function strawLeaves(g, r) {
    g.fillStyle = '#3aa043'; g.strokeStyle = '#1d5e23'; g.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) { g.save(); g.translate(0, -r * 0.78); g.rotate(-1.2 + i * 0.6); g.beginPath(); g.ellipse(0, -r * 0.22, r * 0.13, r * 0.3, 0, 0, TAU); g.fill(); g.stroke(); g.restore(); }
  }
  function pineLeaves(g, r) {
    g.fillStyle = '#3f9b3f'; g.strokeStyle = '#1e5a22'; g.lineWidth = 1.8;
    for (let i = 0; i < 7; i++) { g.save(); g.translate(0, -r * 1.02); g.rotate(-0.9 + i * 0.3); g.beginPath(); g.moveTo(-r * 0.13, 0); g.quadraticCurveTo(0, -r * 0.85, r * 0.13, 0); g.closePath(); g.fill(); g.stroke(); g.restore(); }
  }
  function dragonScales(g, r) {
    g.fillStyle = '#7fcf5a'; g.strokeStyle = '#2f7d2c'; g.lineWidth = 1.4;
    for (const [a, d] of [[-2.5, 1], [-1.95, 1.06], [-1.2, 1.06], [-0.65, 1], [0.2, 0.96], [2.95, 0.96], [1.57, 1.08]]) {
      g.save(); g.translate(Math.cos(a) * r * 0.86 * d, Math.sin(a) * r * 1.06 * d); g.rotate(a + Math.PI / 2 + (a > 0 && a < 3 ? 0 : 0.25 * Math.sign(Math.cos(a))));
      g.beginPath(); g.moveTo(-r * 0.16, r * 0.05); g.quadraticCurveTo(0, -r * 0.55, r * 0.16, r * 0.05); g.closePath(); g.fill(); g.stroke(); g.restore();
    }
  }
  const SHAPE = {
    melon: oval(1.12, 0.9), orange: oval(1, 1), kiwi: oval(1.15, 0.92), pine: oval(0.85, 1.15), berry: oval(1, 1), dragon: oval(0.9, 1.12), coco: oval(1, 1),
    lemon(g, r) { g.beginPath(); g.moveTo(-r * 1.25, 0); g.bezierCurveTo(-r, -r * 0.95, r, -r * 0.95, r * 1.25, 0); g.bezierCurveTo(r, r * 0.95, -r, r * 0.95, -r * 1.25, 0); g.closePath(); },
    straw(g, r) { g.beginPath(); g.moveTo(0, r * 1.15); g.bezierCurveTo(-r * 1.25, r * 0.2, -r * 1.05, -r * 0.95, 0, -r * 0.8); g.bezierCurveTo(r * 1.05, -r * 0.95, r * 1.25, r * 0.2, 0, r * 1.15); g.closePath(); },
    gold(g, r) {
      g.beginPath(); g.moveTo(0, -r * 0.7);
      g.bezierCurveTo(r * 0.6, -r * 1.15, r * 1.25, -r * 0.4, r * 0.95, r * 0.45); g.bezierCurveTo(r * 0.75, r * 1.1, r * 0.2, r * 1.05, 0, r * 0.9);
      g.bezierCurveTo(-r * 0.2, r * 1.05, -r * 0.75, r * 1.1, -r * 0.95, r * 0.45); g.bezierCurveTo(-r * 1.25, -r * 0.4, -r * 0.6, -r * 1.15, 0, -r * 0.7); g.closePath();
    },
  };
  // The whole fruit, as it flies.
  const WHOLE = {
    melon(g, r) {
      SHAPE.melon(g, r); g.fillStyle = gloss(g, r, '#8ee07a', '#3aa547', '#1d6b2c'); g.fill();
      g.save(); g.clip(); g.strokeStyle = 'rgba(16,70,28,.75)'; g.lineWidth = r * 0.13; g.lineCap = 'round';
      for (let i = -4; i <= 4; i++) {
        g.beginPath(); const sx = i * r * 0.28;
        for (let t = -1.1; t <= 1.1; t += 0.12) { const px = sx * Math.cos(t * 0.5) + Math.sin(t * 9 + i) * r * 0.04, py = t * r; if (t === -1.1) g.moveTo(px, py); else g.lineTo(px, py); }
        g.stroke();
      }
      g.restore(); SHAPE.melon(g, r); edge(g, '#174f22'); shine(g, r);
    },
    orange(g, r) {
      const f = fixed(7);
      SHAPE.orange(g, r); g.fillStyle = gloss(g, r, '#ffd27a', '#ff9d1c', '#d96a00'); g.fill();
      g.fillStyle = 'rgba(160,70,0,.18)'; for (let i = 0; i < 40; i++) { const a = f() * TAU, d = f() * r * 0.9; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, 1, 0, TAU); g.fill(); }
      SHAPE.orange(g, r); edge(g, '#b35400');
      g.fillStyle = '#3d9a3a'; g.beginPath(); g.ellipse(r * 0.25, -r * 0.98, r * 0.32, r * 0.13, -0.5, 0, TAU); g.fill(); edge(g, '#1f5c1d', 1.5);
      shine(g, r);
    },
    lemon(g, r) { SHAPE.lemon(g, r); g.fillStyle = gloss(g, r, '#fff6a6', '#ffe03a', '#d9a800'); g.fill(); edge(g, '#b08600'); shine(g, r); },
    kiwi(g, r) {
      const f = fixed(13);
      SHAPE.kiwi(g, r); g.fillStyle = gloss(g, r, '#c9a26b', '#8d6a3c', '#5e4322'); g.fill();
      g.strokeStyle = 'rgba(60,40,15,.35)'; g.lineWidth = 1;
      for (let i = 0; i < 60; i++) { const a = f() * TAU, d = f() * r * 0.85, px = Math.cos(a) * d * 1.1, py = Math.sin(a) * d * 0.9; g.beginPath(); g.moveTo(px, py); g.lineTo(px + 2, py + 1); g.stroke(); }
      SHAPE.kiwi(g, r); edge(g, '#4a3418'); shine(g, r * 0.9);
    },
    straw(g, r) {
      const f = fixed(21);
      SHAPE.straw(g, r); g.fillStyle = gloss(g, r, '#ff8a9a', '#f02d4c', '#a80f2a'); g.fill(); edge(g, '#8a0c22');
      g.fillStyle = '#ffe680';
      for (let i = 0; i < 16; i++) { const px = (f() - 0.5) * r * 1.3, py = (f() - 0.3) * r * 1.4; g.save(); g.translate(px, py); g.rotate(0.3); g.beginPath(); g.ellipse(0, 0, 1.6, 2.6, 0, 0, TAU); g.fill(); g.restore(); }
      strawLeaves(g, r); shine(g, r * 0.85, -r * 0.1);
    },
    pine(g, r) {
      pineLeaves(g, r);
      SHAPE.pine(g, r); g.fillStyle = gloss(g, r, '#ffe58a', '#f6b52a', '#c27a0a'); g.fill();
      g.save(); g.clip(); g.strokeStyle = 'rgba(150,80,10,.6)'; g.lineWidth = 2;
      for (let i = -8; i <= 8; i++) { g.beginPath(); g.moveTo(i * r * 0.3 - r * 2, -r * 2); g.lineTo(i * r * 0.3 + r * 2, r * 2); g.stroke(); g.beginPath(); g.moveTo(i * r * 0.3 + r * 2, -r * 2); g.lineTo(i * r * 0.3 - r * 2, r * 2); g.stroke(); }
      g.restore(); SHAPE.pine(g, r); edge(g, '#9a5f05'); shine(g, r * 0.85);
    },
    berry(g, r) {
      SHAPE.berry(g, r); g.fillStyle = gloss(g, r, '#a9bcff', '#4f62d6', '#262f86'); g.fill(); edge(g, '#1b2166');
      g.fillStyle = '#1b2166'; g.save(); g.translate(r * 0.1, -r * 0.62);
      for (let i = 0; i < 5; i++) { g.rotate(TAU / 5); g.beginPath(); g.moveTo(0, 0); g.lineTo(-r * 0.12, -r * 0.3); g.lineTo(r * 0.12, -r * 0.3); g.closePath(); g.fill(); }
      g.restore(); shine(g, r, r * 0.12);
    },
    dragon(g, r) {
      dragonScales(g, r);
      SHAPE.dragon(g, r); g.fillStyle = gloss(g, r, '#ffa6d8', '#f0308f', '#a3115b'); g.fill(); edge(g, '#7d0c45');
      g.strokeStyle = 'rgba(125,12,69,.45)'; g.lineWidth = 1.6; g.lineCap = 'round';
      for (const [x, y] of [[-0.35, -0.3], [0.3, -0.45], [0.05, 0.15], [-0.4, 0.5], [0.42, 0.35]]) { g.beginPath(); g.arc(x * r, y * r + r * 0.18, r * 0.24, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }
      shine(g, r * 0.85);
    },
    coco(g, r) {
      const f = fixed(31);
      SHAPE.coco(g, r); g.fillStyle = gloss(g, r, '#b98a5e', '#7b5232', '#4a2f1a'); g.fill();
      g.save(); g.clip(); g.strokeStyle = 'rgba(40,22,10,.4)'; g.lineWidth = 1.2;
      for (let i = 0; i < 46; i++) { const a = f() * TAU, d = f() * r * 0.95, px = Math.cos(a) * d, py = Math.sin(a) * d; g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + 2, py + r * 0.12, px - 1, py + r * 0.26); g.stroke(); }
      g.restore(); SHAPE.coco(g, r); edge(g, '#3a2414');
      g.fillStyle = '#2e1b0e'; for (const [x, y] of [[-0.2, -0.5], [0.22, -0.52], [0.02, -0.22]]) { g.beginPath(); g.ellipse(x * r, y * r, r * 0.09, r * 0.11, 0, 0, TAU); g.fill(); }
      shine(g, r * 0.9, r * 0.2);
    },
    gold(g, r) {
      SHAPE.gold(g, r); g.fillStyle = gloss(g, r, '#fff3b0', '#ffc928', '#c98a00'); g.fill(); edge(g, '#a06a00');
      g.strokeStyle = '#6b4a1a'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -r * 0.65); g.lineTo(r * 0.1, -r * 1.05); g.stroke();
      g.fillStyle = '#58b34a'; g.beginPath(); g.ellipse(r * 0.36, -r * 0.98, r * 0.28, r * 0.12, -0.5, 0, TAU); g.fill(); edge(g, '#2f7d2c', 1.3);
      shine(g, r);
    },
  };
  // The inside of a fruit: the same outline, cut open. A half is this picture with the other half hidden.
  const FLESH = {
    melon(g, r) {
      const f = fixed(3);
      g.save(); g.scale(1.12, 0.9);
      g.fillStyle = '#2f8f3c'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
      g.fillStyle = '#e9f7c9'; g.beginPath(); g.arc(0, 0, r * 0.88, 0, TAU); g.fill();
      const gr = g.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 0.82); gr.addColorStop(0, '#ff7a8d'); gr.addColorStop(1, '#ff2d55');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 0.8, 0, TAU); g.fill();
      g.fillStyle = '#1a1a1a'; for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + f() * 0.3, d = r * (0.3 + f() * 0.36); g.save(); g.translate(Math.cos(a) * d, Math.sin(a) * d); g.rotate(a); g.beginPath(); g.ellipse(0, 0, 3, 1.7, 0, 0, TAU); g.fill(); g.restore(); }
      g.restore(); SHAPE.melon(g, r); edge(g, '#174f22');
    },
    orange(g, r, rim = '#ff9d1c', pith = '#fff3d6', seg = '#ffb648', line = '#b35400', n = 9) {
      g.fillStyle = rim; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
      g.fillStyle = pith; g.beginPath(); g.arc(0, 0, r * 0.86, 0, TAU); g.fill();
      for (let i = 0; i < n; i++) { const a = i / n * TAU; g.fillStyle = seg; g.beginPath(); g.moveTo(Math.cos(a + 0.35) * r * 0.12, Math.sin(a + 0.35) * r * 0.12); g.arc(0, 0, r * 0.78, a + 0.06, a + TAU / n - 0.06); g.closePath(); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,.45)'; for (let i = 0; i < n; i++) { const a = i / n * TAU + 0.35; g.beginPath(); g.ellipse(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, 2.2, 1.2, a, 0, TAU); g.fill(); }
      g.beginPath(); g.arc(0, 0, r, 0, TAU); edge(g, line);
    },
    lemon(g, r) {
      g.save(); SHAPE.lemon(g, r); g.fillStyle = '#ffe03a'; g.fill(); g.clip();
      g.scale(1.08, 0.7); FLESH.orange(g, r, '#ffe03a', '#fffbe0', '#fff07a', 'rgba(0,0,0,0)', 8);
      g.restore(); SHAPE.lemon(g, r); edge(g, '#b08600');
    },
    kiwi(g, r) {
      g.save(); g.scale(1.15, 0.92);
      g.fillStyle = '#7a5a2e'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
      const gr = g.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 0.9); gr.addColorStop(0, '#d8f07a'); gr.addColorStop(1, '#6fbf2a');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 0.9, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; g.beginPath(); g.moveTo(Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3); g.lineTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8); g.stroke(); }
      g.fillStyle = '#fbf7dd'; g.beginPath(); g.ellipse(0, 0, r * 0.3, r * 0.22, 0, 0, TAU); g.fill();
      g.fillStyle = '#1b1a12'; for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; g.beginPath(); g.ellipse(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.34, 1.8, 1, a, 0, TAU); g.fill(); }
      g.restore(); SHAPE.kiwi(g, r); edge(g, '#4a3418');
    },
    straw(g, r) {
      SHAPE.straw(g, r); g.fillStyle = '#e81c40'; g.fill();
      g.save(); g.translate(0, r * 0.06); g.scale(0.8, 0.8); SHAPE.straw(g, r);
      const gr = g.createRadialGradient(0, r * 0.05, r * 0.1, 0, r * 0.05, r); gr.addColorStop(0, '#fff0f2'); gr.addColorStop(0.55, '#ff9db0'); gr.addColorStop(1, '#f2385a');
      g.fillStyle = gr; g.fill(); g.clip();
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.5; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; g.beginPath(); g.moveTo(0, r * 0.05); g.lineTo(Math.cos(a) * r * 1.2, r * 0.05 + Math.sin(a) * r * 1.2); g.stroke(); }
      g.restore(); SHAPE.straw(g, r); edge(g, '#8a0c22'); strawLeaves(g, r);
    },
    pine(g, r) {
      pineLeaves(g, r);
      g.save(); g.scale(0.85, 1.15);
      g.fillStyle = '#c98512'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
      const gr = g.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 0.9); gr.addColorStop(0, '#fff3a8'); gr.addColorStop(1, '#ffd23f');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 0.88, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(214,150,20,.55)'; g.lineWidth = 1.3; for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; g.beginPath(); g.moveTo(Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3); g.lineTo(Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84); g.stroke(); }
      g.fillStyle = '#f3c23a'; g.beginPath(); g.arc(0, 0, r * 0.24, 0, TAU); g.fill(); edge(g, 'rgba(180,120,10,.6)', 1.2);
      g.restore(); SHAPE.pine(g, r); edge(g, '#9a5f05');
    },
    berry(g, r) {
      g.fillStyle = '#2b3590'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
      const gr = g.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 0.82); gr.addColorStop(0, '#f1ecff'); gr.addColorStop(0.6, '#c3b2f5'); gr.addColorStop(1, '#8f78e0');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 0.8, 0, TAU); g.fill();
      g.fillStyle = 'rgba(70,50,140,.55)'; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; g.beginPath(); g.ellipse(Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36, 1.5, 0.9, a, 0, TAU); g.fill(); }
      SHAPE.berry(g, r); edge(g, '#1b2166');
    },
    dragon(g, r) {
      const f = fixed(9);
      dragonScales(g, r);
      g.save(); g.scale(0.9, 1.12);
      g.fillStyle = '#f0308f'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
      g.fillStyle = '#fffafc'; g.beginPath(); g.arc(0, 0, r * 0.84, 0, TAU); g.fill();
      g.fillStyle = '#1a1a1a'; for (let i = 0; i < 46; i++) { const a = f() * TAU, d = Math.sqrt(f()) * r * 0.74; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, 0.95, 0, TAU); g.fill(); }
      g.restore(); SHAPE.dragon(g, r); edge(g, '#7d0c45');
    },
    coco(g, r) {
      g.fillStyle = '#5e3d22'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
      g.fillStyle = '#fffdf5'; g.beginPath(); g.arc(0, 0, r * 0.86, 0, TAU); g.fill();
      const gr = g.createRadialGradient(-r * 0.1, -r * 0.12, r * 0.05, 0, 0, r * 0.5); gr.addColorStop(0, '#f4fbfa'); gr.addColorStop(1, '#cfe7e4');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 0.5, 0, TAU); g.fill(); edge(g, 'rgba(120,160,155,.5)', 1.2);
      SHAPE.coco(g, r); edge(g, '#3a2414');
    },
    gold(g, r) {
      SHAPE.gold(g, r); g.fillStyle = '#ffc928'; g.fill();
      g.save(); g.translate(0, r * 0.04); g.scale(0.82, 0.82); SHAPE.gold(g, r); g.fillStyle = '#fff8d6'; g.fill(); g.restore();
      g.fillStyle = '#7a4a12'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * r * 0.14, r * 0.1, r * 0.07, r * 0.14, s * 0.3, 0, TAU); g.fill(); }
      SHAPE.gold(g, r); edge(g, '#a06a00');
    },
  };
  // r: size. juice: the colour of its splash and of its layer in the cup. room: how far its picture reaches past r (leaves).
  const FRUIT = [
    { id: 'melon', r: 32, juice: '#ff3b5c' }, { id: 'orange', r: 24, juice: '#ff9d1c' }, { id: 'lemon', r: 20, juice: '#ffe03a' },
    { id: 'kiwi', r: 20, juice: '#8bc34a' }, { id: 'straw', r: 19, juice: '#f02d4c' }, { id: 'pine', r: 24, juice: '#f6b52a', room: 2 },
    { id: 'berry', r: 15, juice: '#7a5fe0' }, { id: 'dragon', r: 21, juice: '#ff5fb0', room: 1.75 }, { id: 'coco', r: 22, juice: '#fff3df' },
  ];
  const GOLD = { id: 'gold', r: 21, juice: '#ffd23f' };
  const CHILLI = { id: 'chilli', r: 24, room: 1.7 };
  const size = (def) => Math.ceil(def.r * 2 * (def.room || 1.5));
  const picture = (def, cut) => layer((cut ? 'cut-' : 'fruit-') + def.id, size(def), size(def), (g) => {
    g.translate(size(def) / 2, size(def) / 2);
    if (def === CHILLI) paintChilli(g, def.r); else (cut ? FLESH : WHOLE)[def.id](g, def.r);
  });
  // A hot chilli: red-hot, with flames around it (below), so it can't be mixed up with fruit.
  function paintChilli(g, r) {
    g.beginPath(); g.moveTo(-r * 0.9, -r * 0.25);
    g.bezierCurveTo(-r * 0.4, -r * 0.65, r * 0.6, -r * 0.4, r * 1.15, r * 0.55);
    g.bezierCurveTo(r * 0.5, r * 0.25, -r * 0.3, r * 0.35, -r * 0.9, r * 0.25); g.closePath();
    const gr = g.createRadialGradient(-r * 0.5, -r * 0.4, r * 0.1, -r * 0.2, -r * 0.1, r * 1.2); gr.addColorStop(0, '#ff7a6a'); gr.addColorStop(0.5, '#e3121b'); gr.addColorStop(1, '#8c0008');
    g.fillStyle = gr; g.fill(); edge(g, '#6d0006');
    g.fillStyle = '#2f8f34'; g.beginPath(); g.ellipse(-r * 0.95, 0, r * 0.18, r * 0.32, 0, 0, TAU); g.fill(); edge(g, '#17501b', 1.8);
    g.lineWidth = 4; g.strokeStyle = '#2f8f34'; g.lineCap = 'round'; g.beginPath(); g.moveTo(-r * 1.05, 0); g.quadraticCurveTo(-r * 1.4, -r * 0.1, -r * 1.45, -r * 0.45); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(-r * 0.1, -r * 0.3, r * 0.35, r * 0.08, 0.15, 0, TAU); g.fill();
  }
  const FLAME = 96;
  const flames = () => layer('flames', FLAME, FLAME, (g) => {
    const r = 24; g.translate(FLAME / 2, FLAME / 2);
    const glow = g.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.9); glow.addColorStop(0, 'rgba(255,120,0,.55)'); glow.addColorStop(1, 'rgba(255,60,0,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(0, 0, r * 1.9, 0, TAU); g.fill();
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * TAU, fl = r * (1.45 + (i % 3) * 0.25);
      g.fillStyle = i % 2 ? 'rgba(255,110,0,.8)' : 'rgba(255,214,40,.85)';
      g.beginPath(); g.moveTo(Math.cos(a - 0.25) * r * 0.7, Math.sin(a - 0.25) * r * 0.6);
      g.quadraticCurveTo(Math.cos(a) * fl * 1.1, Math.sin(a) * fl * 0.95, Math.cos(a + 0.25) * r * 0.7, Math.sin(a + 0.25) * r * 0.6); g.fill();
    }
  });
  const HALO = 110;
  const halo = () => layer('halo', HALO, HALO, (g) => {
    const gr = g.createRadialGradient(HALO / 2, HALO / 2, 6, HALO / 2, HALO / 2, HALO / 2);
    gr.addColorStop(0, 'rgba(255,236,140,.95)'); gr.addColorStop(0.45, 'rgba(255,210,60,.45)'); gr.addColorStop(1, 'rgba(255,210,60,0)');
    g.fillStyle = gr; g.fillRect(0, 0, HALO, HALO);
  });

  // The beach behind the game: sky, sun, sea, sand and palm leaves. hot: the colours of a Blender Blast.
  const scene = (hot) => layer(hot ? 'scene-hot' : 'scene', W, H, (g) => {
    const up = 376 - SEA, sunX = W > H ? W * 0.62 : 262; // Painted for the upright picture, and moved up in the wide one.
    g.translate(0, -up);
    const sky = g.createLinearGradient(0, up, 0, 380);
    if (hot) { sky.addColorStop(0, '#7b5cff'); sky.addColorStop(0.6, '#ff5fa2'); sky.addColorStop(1, '#ffb15c'); }
    else { sky.addColorStop(0, '#86d4ff'); sky.addColorStop(0.65, '#ffd9b3'); sky.addColorStop(1, '#ffe8c7'); }
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    if (!hot) {
      const sun = g.createRadialGradient(sunX, 356, 10, sunX, 356, 92); sun.addColorStop(0, 'rgba(255,247,210,1)'); sun.addColorStop(0.35, 'rgba(255,214,120,.9)'); sun.addColorStop(1, 'rgba(255,200,120,0)');
      g.fillStyle = sun; g.beginPath(); g.arc(sunX, 356, 92, 0, TAU); g.fill();
    }
    const sea = g.createLinearGradient(0, 376, 0, 436); sea.addColorStop(0, hot ? '#5b3bd6' : '#3cc4d4'); sea.addColorStop(1, hot ? '#3a1f9e' : '#1d93b5');
    g.fillStyle = sea; g.fillRect(0, 376, W, 60);
    // A small sailing boat far out.
    g.fillStyle = hot ? '#ffd9f0' : '#ffffff'; g.beginPath(); g.moveTo(84, 362); g.lineTo(84, 380); g.lineTo(71, 380); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(87, 367); g.lineTo(87, 380); g.lineTo(96, 380); g.closePath(); g.fill();
    g.fillStyle = hot ? '#2a1570' : '#c2553f'; g.beginPath(); g.moveTo(68, 381); g.lineTo(100, 381); g.lineTo(95, 386); g.lineTo(73, 386); g.closePath(); g.fill();
    const sand = g.createLinearGradient(0, 436, 0, FLOOR + up); sand.addColorStop(0, hot ? '#ffcf8a' : '#ffe2a8'); sand.addColorStop(1, hot ? '#ffb86b' : '#ffd590');
    g.fillStyle = sand; g.fillRect(0, 436, W, H + up - 436);
    g.fillStyle = hot ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.6)'; g.beginPath(); g.moveTo(0, 436);
    for (let x = 0; x <= W; x += 30) g.quadraticCurveTo(x + 15, 444 + (x / 30 % 2) * 3, x + 30, 437);
    g.lineTo(W, 434); g.lineTo(0, 434); g.fill();
    const f = fixed(17); g.fillStyle = hot ? 'rgba(160,70,60,.22)' : 'rgba(190,140,70,.25)';
    for (let i = 0; i < 70; i++) { g.beginPath(); g.arc(f() * W, 450 + f() * (FLOOR + up - 454), 0.8 + f(), 0, TAU); g.fill(); }
    g.fillStyle = hot ? 'rgba(40,10,90,.35)' : 'rgba(30,110,70,.55)';
    for (const [px, py, s, a0] of [[-10, 112 + up * 0.6, 1, 0.2], [W + 10, 186 + up * 0.6, -1, 0.1]]) {
      for (let i = 0; i < 5; i++) {
        g.save(); g.translate(px, py); g.scale(s, 1); g.rotate(a0 - 0.5 + i * 0.32);
        g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(60, -30, 118, 6); g.quadraticCurveTo(60, -4, 0, 0); g.fill();
        g.restore();
      }
    }
  }, 2.5);
  // The striped awning of the juice bar, along the top.
  const AWN = 52;
  const awning = (hot) => layer(hot ? 'awning-hot' : 'awning', W, AWN + 30, (g) => {
    const n = Math.ceil(W / 40);
    g.fillStyle = 'rgba(40,20,70,.12)'; for (let i = 0; i < n; i++) { g.beginPath(); g.arc(i * 40 + 20, AWN + 5, 20, 0, Math.PI); g.fill(); }
    for (let i = 0; i < n; i++) {
      g.fillStyle = i % 2 ? '#ffffff' : (hot ? '#ffcf3f' : '#ff6f91'); g.fillRect(i * 40, 0, 40, AWN);
      g.beginPath(); g.arc(i * 40 + 20, AWN, 20, 0, Math.PI); g.fill();
    }
    const sh = g.createLinearGradient(0, 0, 0, 16); sh.addColorStop(0, 'rgba(40,20,70,.22)'); sh.addColorStop(1, 'rgba(40,20,70,0)');
    g.fillStyle = sh; g.fillRect(0, 0, W, 16);
    g.fillStyle = 'rgba(0,0,0,.07)'; g.fillRect(0, AWN - 6, W, 6);
  });
  // The counter along the bottom: turquoise tiles with a pink top. Fruit is thrown from behind it.
  const counter = (hot) => layer(hot ? 'counter-hot' : 'counter', W, H - FLOOR + 8, (g) => {
    g.translate(0, 8);
    g.fillStyle = 'rgba(40,20,70,.14)'; g.fillRect(0, -5, W, 6);
    g.fillStyle = hot ? '#7d6bff' : '#56d3c6'; g.fillRect(0, 12, W, H - FLOOR);
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2;
    for (let x = 0; x <= W; x += 30) { g.beginPath(); g.moveTo(x, 12); g.lineTo(x, H - FLOOR); g.stroke(); }
    for (let y = 42; y < H - FLOOR; y += 30) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,.1)'; g.fillRect(0, 14, W, 5);
    g.fillStyle = '#ff8fab'; rr(g, -10, 0, W + 20, 15, 6); g.fill();
    g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(0, 2, W, 3);
  });
  const cloud = () => layer('cloud', 92, 40, (g) => {
    g.fillStyle = 'rgba(255,255,255,.85)';
    for (const [x, y, r] of [[22, 26, 13], [40, 18, 16], [60, 22, 14], [74, 28, 10]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
    g.fillRect(20, 26, 56, 12); rr(g, 10, 28, 74, 10, 5); g.fill();
  });

  /* ---------- Sound ---------- */
  // Made here from tones and filtered noise, through the site's one sound switch.
  const snd = {
    buf: null,
    noise(ac) {
      if (!this.buf) { const n = ac.sampleRate, b = ac.createBuffer(1, n, n), d = b.getChannelData(0), f = fixed(5); for (let i = 0; i < n; i++) d[i] = f() * 2 - 1; this.buf = b; }
      return this.buf;
    },
    burst(dur, vol, freq, to, type = 'lowpass') {
      const ac = sfx.ac;
      if (!sfx.on || !ac) return;
      try {
        const t = ac.currentTime, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
        src.buffer = this.noise(ac); src.loop = true;
        f.type = type; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(f); f.connect(g); g.connect(ac.destination); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
      } catch (e) {}
    },
    notes(list, gap, len = 0.14, vol = 0.05, type = 'triangle') { list.forEach((f, i) => setTimeout(() => sfx.tone(f, len, type, vol), i * gap)); },
    swish() { this.burst(0.12, 0.03, 700 + Math.random() * 500, 3400, 'bandpass'); },
    // A wet chop, and a note that climbs with every fruit in the same swipe.
    slice(r, n) { this.burst(0.14, 0.1, 2800, 380); sfx.tone(150 + (34 - r) * 5, 0.09, 'sine', 0.07, 80); sfx.tone(523 * Math.pow(1.122, Math.min(n, 10) - 1), 0.09, 'triangle', 0.045); },
    gold() { this.notes([1568, 2093, 2637, 3136], 55, 0.16, 0.04); },
    combo(n) { this.notes([659, 784, 988, 1175, 1319, 1568].slice(0, Math.min(6, n)), 60, 0.13, 0.05, 'square'); },
    toss() { sfx.tone(170, 0.1, 'sine', 0.03, 400); },
    miss() { sfx.tone(190, 0.3, 'triangle', 0.1, 65); this.burst(0.22, 0.06, 600, 120); },
    sizzle() { this.burst(0.8, 0.13, 4500, 1500, 'highpass'); sfx.tone(120, 0.5, 'sawtooth', 0.07, 45); },
    blast() { this.notes([392, 523, 659, 784, 1047, 1319], 70, 0.18, 0.06); this.burst(0.8, 0.07, 300, 4200, 'bandpass'); },
    beat(i) { sfx.tone([262, 330, 392, 523, 392, 330][i % 6] * 2, 0.11, 'triangle', 0.028); },
    blastEnd() { this.notes([784, 523], 130, 0.2, 0.05); },
    tick() { sfx.tone(1100, 0.05, 'square', 0.03); },
    whistle() { sfx.tone(2100, 0.14, 'sine', 0.06); setTimeout(() => sfx.tone(2100, 0.4, 'sine', 0.06, 1700), 170); },
    click() { sfx.tone(620, 0.05, 'triangle', 0.05, 900); },
    go() { this.notes([523, 784], 120, 0.12, 0.05); },
  };
  const buzz = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };

  /* ---------- Words on the picture ---------- */
  function words(str, x, y, px, fill, line, lw, align = 'center') {
    ctx.font = px + 'px ' + BIG; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    if (line) {
      ctx.fillStyle = 'rgba(40,20,70,.22)'; ctx.fillText(str, x + 1.5, y + 3.5);
      ctx.strokeStyle = line; ctx.lineWidth = lw; ctx.strokeText(str, x, y);
    }
    ctx.fillStyle = fill; ctx.fillText(str, x, y);
  }
  function note(str, x, y, px, fill, align = 'center', weight = 600) {
    ctx.font = weight + ' ' + px + 'px ' + SMALL; ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.fillStyle = fill; ctx.fillText(str, x, y);
  }
  // A small label with a white edge, readable on any part of the beach.
  function tag(str, x, y) {
    ctx.font = '700 11px ' + SMALL; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 3.5; ctx.strokeText(str, x, y);
    ctx.fillStyle = INK; ctx.fillText(str, x, y);
  }

  const CARDS = ORDER.map((m) => ({ m, x: 34, y: 0, w: 292, h: 68 }));
  const PILL = { x: 10, y: 603, w: 86, h: 28 }; // "MODES", on the counter: back to the three modes.
  const CUP = { x: 312, w: 58, h: 104 }; // The smoothie cup stands on the counter. x is its middle.
  const MOUTH = { x: 0, y: 0 };
  let LANE0, LANE; // The seven spots behind the counter where fruit comes up: the first one, and how far apart they are.
  let TOPY, SAYY, BANY, NAME, ABOUT, FOOT; // Heights: score and lives, the big words, the blast's banner. The menu: the game's name, what the cup is for, the last line.
  function place(r) {
    W = 360; H = 640; FLOOR = 580; LOW = 1; SEA = 376; ROOF = 0; LANE0 = 38; LANE = 47.3;
    TOPY = 102; SAYY = 290; BANY = 176; NAME = { x: 180, y: 148 }; ABOUT = { x: 34, y: 516 }; FOOT = TOUCH ? 616 : 608;
    CUP.x = 312; PILL.y = 603;
    if (r) { // A phone held sideways, r times as wide as it is high: a lower and wider beach. The menu has its three modes on the right.
      H = 380; W = Math.round(H * r); FLOOR = 344; LOW = 0.59; SEA = 196; ROOF = -26;
      const wide = Math.min(W - 76, 560); LANE0 = (W - wide) / 2; LANE = wide / 6;
      TOPY = 72; SAYY = 184; BANY = 104; CUP.x = W - 44; PILL.y = FLOOR + 5;
      const x = W - 90 - 292; NAME = { x: x / 2, y: 128 }; ABOUT = { x: x / 2 - 90, y: 256 }; FOOT = 364;
      CARDS.forEach((c, i) => { c.x = x; c.y = 72 + i * 82; });
    } else CARDS.forEach((c, i) => { c.x = 34; c.y = 262 + i * 80; });
    MOUTH.x = CUP.x; MOUTH.y = FLOOR - CUP.h + 4;
  }
  place(0);

  const game = {
    W, H, color: 'var(--lime)', title: 'Smoothie Slice', label: 'Score', quietScore: true,
    hint: 'Swipe to slice the fruit, not the chillies', // Kept short: on a phone a long line here makes the game smaller.
    mode: null, // 'classic', 'rush' or 'relax'. Kept for "Play again"; back to the menu when the game is closed.
    blades: new Map(), // One for every finger on the screen (or the mouse while its button is held).
    // Classic and Rush each have their own top 10. Relax has none.
    get boardId() { return this.mode ? MODES[this.mode].board : 'slice'; },
    get noBoard() { return this.mode === 'relax'; },
    // The phone was turned: what is in the air goes on from the same place in the new picture, the splashes are left out.
    wide(r) {
      const w = W, floor = FLOOR, low = LOW;
      place(r); this.W = W; this.H = H;
      freeLayers(); this.blades.clear();
      if (!this.fruit) return;
      const kx = W / w, ky = LOW / low;
      for (const f of [...this.fruit, ...this.halves]) { f.x *= kx; f.vx *= kx; f.y = FLOOR + (f.y - floor) * ky; f.vy *= ky; if (f.g) f.g *= ky; }
      this.bits = []; this.splats = []; this.pours = []; this.pops = []; this.marks = [];
    },
    shareText(s) { return this.mode === 'rush' ? 'I scored ' + s.score + ' in 60-Second Rush in Smoothie Slice on jurtu.com. Can you beat it?' : null; },

    reset() {
      this.tick = performance.now(); this.T = 0;
      this.fruit = []; this.halves = []; this.bits = []; this.splats = []; this.pours = []; this.pops = []; this.marks = [];
      this.blades.clear(); this.queue = [];
      this.say = null; this.flash = 0; this.hot = 0; this.wobble = 0; this.heart = 0; this.down = null;
      this.cup = []; this.cupN = 0; this.cupCap = CUP0; this.level = 0; this.blast = 0; this.full = 0;
      // A friend's challenge link starts the mode the score was made in (&board=slicerush is 60-Second Rush).
      if (!this.mode && !this.linked) {
        this.linked = true;
        const q = new URLSearchParams(location.search);
        if (q.get('play') === 'slice' && q.has('beat')) this.mode = q.get('board') === 'slicerush' ? 'rush' : 'classic';
      }
      if (this.mode) this.begin(this.mode); else this.menu();
    },
    stop() { this.mode = null; this.blades.clear(); freeLayers(); },
    forTry() { this.mode = 'rush'; }, // A match in Jurtu Rivals is always a 60-Second Rush.
    menu() {
      this.mode = null; this.state = 'menu'; this.t = 0; this.score = 0; this.blast = 0; this.full = 0;
      this.fruit = []; this.halves = []; this.queue = []; this.pours = []; this.say = null;
      // The menu shows a cup that is partly full, so the cup on the counter is no surprise later.
      this.cup = ['#ff3b5c', '#ff9d1c', '#8bc34a', '#ffe03a', '#7a5fe0', '#ff5fb0'].map((c) => ({ c, n: 2 })); this.cupN = 12; this.cupCap = CUP0;
      this.last = ORDER[(store.get('slice-mode') || 1) - 1] || 'classic';
      setScore(0); Arcade.best('slice');
    },
    begin(mode) {
      const M = MODES[mode];
      this.mode = mode; this.last = mode; store.set('slice-mode', M.n);
      this.state = 'intro'; this.t = 0; this.why = '';
      this.score = 0; this.lives = M.lives; this.left = M.time; this.sliced = 0; this.combo = 0; this.blasts = 0;
      this.fruit = []; this.halves = []; this.queue = []; this.pours = []; this.marks = []; this.pops = [];
      this.wave = 0; this.next = 0.35; this.tips = 2; this.goldTip = 1; this.swishAt = 0; this.beatAt = 0; this.beats = 0;
      this.cup = []; this.cupN = 0; this.cupCap = CUP0; this.level = 0; this.blast = 0; this.full = 0; this.rain = 0; this.goldAt = -1;
      this.say = { a: 'READY?', t: 0, life: 0.75, fill: '#fff', line: GRAPE, px: 44 };
      setScore(0); Arcade.best(M.board);
    },

    /* ---------- Fingers, mouse and keys ---------- */
    // what: 'down', 'move' or 'up'. id: which finger. p: where, in the game's own units.
    finger(what, id, p) {
      if (what === 'down') {
        this.blades.set(id, { pts: [{ x: p.x, y: p.y, t: this.T }], n: 0, last: -9, sx: 0, sy: 0, from: p, far: 0 });
        return;
      }
      const b = this.blades.get(id);
      if (!b) return;
      if (what === 'up') {
        this.bank(b); this.blades.delete(id);
        if (p && b.far < 12) this.tapped(b.from, p); // A finger that went down and up in one spot is a tap on a button.
        return;
      }
      const a = b.pts[b.pts.length - 1], dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy);
      if (d < 1.5) return;
      b.pts.push({ x: p.x, y: p.y, t: this.T }); if (b.pts.length > 26) b.pts.shift();
      b.far += d;
      if (d > 12 && this.T - this.swishAt > 0.2) { this.swishAt = this.T; snd.swish(); }
      if (d > 6 && Math.random() < 0.5) this.bits.push({ kind: 'star', x: p.x + rnd(-8, 8), y: p.y + rnd(-8, 8), vx: rnd(-20, 20), vy: rnd(-20, 20), g: 0, r: rnd(1.2, 2.8), c: '#fff', t: 0, life: 0.35 });
      if (this.state === 'play') this.cut(b, a, p, Math.atan2(dy, dx));
    },
    // MODES in the middle of a run: a new best is saved first, with the Game over box.
    leave() {
      if (this.state === 'play' && this.mode !== 'relax' && this.score > (store.get(MODES[this.mode].board) || 0)) { this.why = 'left'; this.finish(); } else this.menu();
    },
    tapped(from, p) {
      if (this.state === 'menu') {
        const card = CARDS.find((c) => inside(from, c) && inside(p, c));
        if (card) { snd.click(); this.begin(card.m); }
      } else if ((this.state === 'play' || this.state === 'intro') && inside(from, PILL) && inside(p, PILL) && !Arcade.trying()) { snd.click(); this.leave(); }
    },
    key(e, down) {
      if (!down || e.repeat) return;
      const c = e.code;
      if (this.state === 'menu') {
        const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(c), j = ['Numpad1', 'Numpad2', 'Numpad3'].indexOf(c);
        if (i >= 0 || j >= 0) { snd.click(); this.begin(ORDER[Math.max(i, j)]); } else if (c === 'Space' || c === 'Enter') { snd.click(); this.begin(this.last); }
      } else if (c === 'KeyM' && (this.state === 'play' || this.state === 'intro') && !Arcade.trying()) this.leave();
    },

    /* ---------- Slicing ---------- */
    // The finger moved from a to p: everything that line touches is sliced.
    cut(b, a, p, angle) {
      for (let i = this.fruit.length - 1; i >= 0; i--) {
        const f = this.fruit[i];
        if (f.y > FLOOR + 2) continue; // Still (or again) behind the counter.
        if (reach(a, p, f) > (f.kind === 'chilli' ? f.r * 0.7 : f.r + 7)) continue; // Fruit is easy to hit, a chilli only when you really cross it.
        this.fruit.splice(i, 1);
        if (f.kind === 'chilli') { this.burn(f, b); if (this.state !== 'play') return; } else this.slice(f, angle, b);
      }
    },
    slice(f, angle, b) {
      const twice = this.blast > 0 ? 2 : 1, gold = f.kind === 'gold', pts = (gold ? 10 : 1) * twice, juice = f.def.juice;
      this.score += pts; this.sliced++; setScore(this.score);
      // Two halves fly apart, away from the cut.
      const nx = Math.cos(angle + Math.PI / 2), ny = Math.sin(angle + Math.PI / 2), push = rnd(70, 120);
      for (const side of [-1, 1]) {
        this.halves.push({ def: f.def, x: f.x + nx * 3 * side, y: f.y + ny * 3 * side, vx: f.vx * 0.6 + nx * push * side, vy: Math.min(f.vy, 80) * 0.6 - 50 + ny * push * side,
          rot: f.rot, cut: angle - f.rot, side, vr: f.vr * 0.4 + side * rnd(1.2, 3.2), t: 0 });
      }
      // Juice: drops along the cut, a splash that runs down the screen, and a few drops that fly into the cup.
      const few = calm() ? 5 : 11 + Math.round(f.r / 5);
      for (let i = 0; i < few; i++) {
        const a = angle + (i % 2 ? Math.PI : 0) + rnd(-0.75, 0.75), v = rnd(60, 260);
        this.bits.push({ kind: 'drop', x: f.x, y: f.y, vx: Math.cos(a) * v + f.vx * 0.3, vy: Math.sin(a) * v - 40, g: 520, r: rnd(1.6, 4.6), c: juice, t: 0, life: rnd(0.35, 0.75) });
      }
      const blobs = []; for (let i = 0; i < 9; i++) { const a = rnd(0, TAU), d = f.r * rnd(0.5, 1.35); blobs.push([Math.cos(a) * d, Math.sin(a) * d, f.r * rnd(0.08, 0.26)]); }
      this.splats.push({ x: f.x, y: f.y, r: f.r * 0.58, c: juice, blobs, run: rnd(-0.3, 0.3) * f.r, t: 0 }); if (this.splats.length > 12) this.splats.shift();
      if (this.blast <= 0 && this.full <= 0) {
        for (let i = 0; i < 3; i++) this.pours.push({ x: f.x + rnd(-8, 8), y: f.y + rnd(-8, 8), c: juice, t: -i * 0.06, life: rnd(0.4, 0.55), lift: rnd(30, 70) });
        this.fill(juice);
      }
      this.pop(f.x, f.y - f.r - 6, '+' + pts, gold ? { px: 30, fill: SUN, line: GRAPE } : { px: twice > 1 ? 20 : 16, fill: '#fff', line: twice > 1 ? ROSE : GRAPE });
      if (gold) { snd.gold(); for (let i = 0; i < 10; i++) this.bits.push({ kind: 'star', x: f.x, y: f.y, vx: rnd(-150, 150), vy: rnd(-170, 90), g: 200, r: rnd(2, 4.5), c: '#fff6c2', t: 0, life: rnd(0.5, 0.9) }); }
      // The swipe goes on: count this fruit in it.
      if (this.T - b.last > CHAIN) this.bank(b);
      b.n++; b.last = this.T; b.sx += f.x; b.sy += f.y;
      snd.slice(f.r, b.n);
    },
    // A swipe is over: three or more fruit in it is a combo.
    // (In a Blender Blast its words stay below the blast's own banner.)
    bank(b) {
      const n = b.n, x = n ? b.sx / n : 0, y = n ? b.sy / n : 0;
      b.n = 0; b.sx = 0; b.sy = 0;
      if (n < 3 || (this.state !== 'play' && this.state !== 'ending')) return;
      const bonus = n * (this.blast > 0 ? 2 : 1);
      this.score += bonus; setScore(this.score);
      if (n > this.combo) this.combo = n;
      if (n >= 10) Arcade.stat('slicecombo');
      this.pop(clamp(x, 96, W - 96), clamp(y - 30, this.blast > 0 ? BANY + 116 : TOPY + 18, FLOOR - 120), n + ' FRUIT COMBO!', { px: 23, fill: SUN, line: GRAPE, sub: '+' + bonus, life: 1.25, tilt: rnd(-0.1, 0.06) });
      snd.combo(n);
    },
    // A sliced chilli.
    burn(f, b) {
      b.n = 0; b.sx = 0; b.sy = 0; // The swipe is broken: no combo.
      snd.sizzle(); buzz(120); Arcade.shake(9, 420);
      if (!calm()) this.hot = 1;
      for (let i = 0; i < 22; i++) { const a = rnd(0, TAU), v = rnd(60, 300); this.bits.push({ kind: 'drop', x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, g: 300, r: rnd(2, 5), c: pick(['#ff6a00', '#ffd628', '#e3121b']), t: 0, life: rnd(0.4, 0.9) }); }
      if (MODES[this.mode].lives) { this.end('chilli'); return; }
      const lost = Math.min(10, this.score);
      this.score -= lost; setScore(this.score);
      this.pop(f.x, f.y - 30, 'OUCH! HOT!', { px: 24, fill: '#fff', line: '#e3121b', sub: lost ? '-' + lost : '', life: 1.1 });
    },
    // A fruit fell back behind the counter (Classic).
    miss(f) {
      this.lives--; this.heart = 1;
      this.marks.push({ x: clamp(f.x, 22, W - 22), t: 0 });
      snd.miss(); buzz(60); Arcade.shake(4, 220);
      if (this.lives <= 0) this.end('dropped');
    },
    // One more fruit's worth of juice in the cup.
    fill(c) {
      const top = this.cup[this.cup.length - 1];
      if (top && top.c === c) top.n++; else this.cup.push({ c, n: 1 });
      this.cupN++; this.wobble = 1;
      if (this.cupN >= this.cupCap) this.full = 0.5; // The blast starts when the last drops have landed.
    },
    startBlast() {
      this.blast = BLAST; this.blasts++; this.rain = 0.3; this.goldAt = rnd(1.2, 4.2); this.beatAt = 0; this.beats = 0;
      // Nothing can go wrong during a blast: chillies fizzle out, and fruit already in the air costs no life.
      this.queue = this.queue.filter((q) => q.kind !== 'chilli');
      this.fruit = this.fruit.filter((f) => {
        f.free = true;
        if (f.kind !== 'chilli') return true;
        for (let i = 0; i < 8; i++) this.bits.push({ kind: 'drop', x: f.x, y: f.y, vx: rnd(-50, 50), vy: rnd(-110, -20), g: -40, r: rnd(3, 7), c: 'rgba(255,255,255,.7)', t: 0, life: rnd(0.4, 0.8) });
        return false;
      });
      if (!calm()) this.flash = 1;
      snd.blast(); Arcade.stat('sliceblast');
    },
    endBlast() {
      this.blast = 0; this.cup = []; this.cupN = 0; this.level = 0;
      this.cupCap = Math.min(CUP_MAX, this.cupCap + CUP_STEP);
      this.next = 1.1; snd.blastEnd();
    },
    pop(x, y, text, o = {}) { this.pops.push(Object.assign({ x, y, text, t: 0, life: 0.8, px: 16, fill: '#fff', line: GRAPE, sub: '', tilt: 0 }, o)); },

    /* ---------- Throwing fruit ---------- */
    throwWave() {
      const L = this.wave++, m = this.mode;
      let n, gap, chilli, pace;
      if (m === 'classic') {
        // It starts with one or two fruit every two seconds and builds up to six at a time, faster, with more chillies.
        n = 1 + Math.floor(Math.pow(Math.random(), 1.25) * Math.min(6, 2 + Math.floor(L / 4)));
        gap = Math.max(0.95, 1.7 - L * 0.02); chilli = L < 3 ? 0 : Math.min(0.55, 0.14 + L * 0.011); pace = Math.min(1.3, 1 + L * 0.006);
      } else if (m === 'rush') { n = 2 + Math.floor(Math.random() * 4); gap = 1.15; chilli = L < 2 ? 0 : 0.3; pace = 1.12; }
      else { n = 1 + Math.floor(Math.random() * 4); gap = 1.4; chilli = 0; pace = 0.95; }
      if (L === 0) n = Math.min(n, 2);
      const kind = Math.random(), style = kind < 0.45 || n < 2 ? 'burst' : kind < 0.8 ? 'stream' : 'fan';
      const list = [];
      for (let i = 0; i < n; i++) list.push(this.T > 8 && Math.random() < 0.02 && !list.includes('gold') ? 'gold' : 'fruit');
      if (Math.random() < chilli) list.push('chilli');
      if (m === 'classic' && L >= 26 && Math.random() < 0.3) list.push('chilli');
      mix(list);
      // Seven lanes along the counter, so two things in one throw never start in the same spot.
      const lanes = mix([0, 1, 2, 3, 4, 5, 6]), from = rnd(LANE0 + 52, W - LANE0 - 52);
      list.forEach((what, i) => this.queue.push({ t: style === 'burst' ? rnd(0, 0.12) : style === 'stream' ? i * 0.2 : i * 0.05, kind: what, lane: lanes[i % 7], pace, fan: style === 'fan' ? from : null }));
      this.next = gap + list.length * 0.1 + (style === 'stream' ? list.length * 0.2 : 0);
      snd.toss();
    },
    launch(q) {
      const def = q.kind === 'chilli' ? CHILLI : q.kind === 'gold' ? GOLD : pick(FRUIT), r = def.r;
      const x0 = q.fan !== null ? q.fan + rnd(-14, 14) : LANE0 + q.lane * LANE + rnd(-13, 13), y0 = FLOOR + r + 6;
      const top = FLOOR - LOW * (580 - (q.kind === 'gold' ? rnd(100, 190) : rnd(108, 292))); // How high it goes.
      const g = GRAV * LOW * q.pace * q.pace, vy = -Math.sqrt(2 * g * (y0 - top)), air = -2 * vy / g;
      // It comes down somewhere on the screen too: usually across the middle from where it started.
      const x1 = clamp(q.fan !== null ? x0 + rnd(-170, 170) : W - x0 + rnd(-80, 80), 36, W - 36);
      this.fruit.push({ kind: q.kind, def, r, x: x0, y: y0, vx: (x1 - x0) / air, vy, g, rot: rnd(0, TAU), vr: rnd(1.2, 3.4) * (Math.random() < 0.5 ? -1 : 1), free: this.blast > 0, t: 0 });
    },
    // One fruit of the rain in a Blender Blast, from under the awning.
    drip(gold) {
      const def = gold ? GOLD : pick(FRUIT);
      this.fruit.push({ kind: gold ? 'gold' : 'fruit', def, r: def.r, x: rnd(LANE0 - 8, W - LANE0 + 8), y: ROOF + AWN - def.r, vx: rnd(-26, 26), vy: LOW * rnd(230, 330), g: LOW * 130, rot: rnd(0, TAU), vr: rnd(-3, 3), free: true, t: 0 });
    },

    /* ---------- The clock ---------- */
    update(dt) {
      const now = performance.now();
      if (now - this.tick > 300) this.blades.clear(); // Back from a pause: no finger is still swiping.
      this.tick = now;
      this.T += dt; this.t += dt;
      this.flash = Math.max(0, this.flash - dt * 2.4); this.hot = Math.max(0, this.hot - dt * 1.6);
      this.wobble = Math.max(0, this.wobble - dt * 3); this.heart = Math.max(0, this.heart - dt * 2.5);
      const want = this.blast > 0 ? this.blast / BLAST : Math.min(1, this.cupN / this.cupCap);
      this.level += (want - this.level) * Math.min(1, dt * (this.blast > 0 ? 30 : 7));
      if (this.say) { this.say.t += dt; if (this.say.t > this.say.life) this.say = null; }
      this.blades.forEach((b) => { while (b.pts.length > 1 && this.T - b.pts[0].t > TRAIL) b.pts.shift(); if (b.n && this.T - b.last > CHAIN) this.bank(b); });
      if (this.state === 'intro' && this.t > INTRO) { this.state = 'play'; this.t = 0; this.say = { a: 'SLICE!', t: 0, life: 0.7, fill: SUN, line: GRAPE, px: 52 }; snd.go(); }
      if (this.state === 'play') this.direct(dt);
      this.move(dt);
      if (this.state === 'ending' && this.t > 1.2) this.finish();
    },
    // Decides what is thrown, and when.
    direct(dt) {
      const M = MODES[this.mode];
      if (M.time) {
        const was = Math.ceil(this.left);
        this.left -= dt;
        if (this.left <= 0) { this.left = 0; this.end('time'); return; }
        if (Math.ceil(this.left) !== was && this.left <= 5) snd.tick();
      }
      for (let i = this.queue.length - 1; i >= 0; i--) { const q = this.queue[i]; q.t -= dt; if (q.t <= 0) { this.queue.splice(i, 1); this.launch(q); } }
      if (this.full > 0) { this.full -= dt; if (this.full <= 0) this.startBlast(); }
      if (this.blast > 0) {
        this.blast -= dt; this.rain -= dt; this.beatAt -= dt;
        while (this.rain <= 0) { this.rain += RAIN_GAP; this.drip(false); }
        if (this.goldAt >= 0 && BLAST - this.blast >= this.goldAt) { this.goldAt = -1; this.drip(true); }
        if (this.beatAt <= 0) { this.beatAt += 0.2; snd.beat(this.beats++); }
        if (this.blast <= 0) this.endBlast();
        return;
      }
      this.next -= dt;
      if (this.next <= 0) this.throwWave();
    },
    move(dt) {
      const playing = this.state === 'play';
      for (let i = this.fruit.length - 1; i >= 0; i--) {
        const f = this.fruit[i];
        f.t += dt; f.vy += f.g * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt;
        if (f.vy > 0 && f.y - f.r > FLOOR + 6) {
          this.fruit.splice(i, 1);
          if (playing && f.kind === 'fruit' && !f.free && MODES[this.mode].lives) this.miss(f);
        }
      }
      for (let i = this.halves.length - 1; i >= 0; i--) {
        const h = this.halves[i];
        h.t += dt; h.vy += GRAV * LOW * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.rot += h.vr * dt;
        if (h.y - h.def.r * 2 > FLOOR) this.halves.splice(i, 1);
      }
      for (let i = this.bits.length - 1; i >= 0; i--) {
        const p = this.bits[i];
        p.t += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.t > p.life) this.bits.splice(i, 1);
      }
      for (let i = this.pours.length - 1; i >= 0; i--) { const p = this.pours[i]; p.t += dt; if (p.t > p.life) this.pours.splice(i, 1); }
      for (let i = this.splats.length - 1; i >= 0; i--) { const s = this.splats[i]; s.t += dt; s.y += dt * 9; if (s.t > 2.4) this.splats.splice(i, 1); }
      for (let i = this.pops.length - 1; i >= 0; i--) { const p = this.pops[i]; p.t += dt; if (p.t > p.life) this.pops.splice(i, 1); }
      for (let i = this.marks.length - 1; i >= 0; i--) { const k = this.marks[i]; k.t += dt; if (k.t > 1.3) this.marks.splice(i, 1); }
    },
    // The round is over: the fruit in the air falls, then the game over box comes.
    end(why) {
      this.blades.forEach((b) => this.bank(b)); this.blades.clear();
      this.state = 'ending'; this.t = 0; this.why = why; this.queue = []; this.full = 0;
      if (why === 'time') { this.say = { a: 'TIME\'S UP!', t: 0, life: 1.4, fill: '#fff', line: ROSE, px: 44 }; snd.whistle(); }
      else if (why === 'chilli') this.say = { a: 'TOO HOT!', t: 0, life: 1.4, fill: SUN, line: '#e3121b', px: 50 };
      else this.say = { a: 'SPLAT!', t: 0, life: 1.4, fill: '#fff', line: '#e3121b', px: 50 };
    },
    // Leaving while the last fruit still falls: the round counts.
    finishNow() { if (this.state === 'ending') this.finish(); },
    finish() {
      const s = this.score, n = this.sliced, combo = this.combo >= 3 ? ' Best combo: ' + this.combo + ' fruit.' : '';
      this.state = 'done';
      if (this.mode === 'classic' && s >= 100) Arcade.stat('slice100');
      if (this.mode === 'relax') {
        // Relax has no leaderboard: its best is only kept on this device.
        const best = store.get('slicerelax'), better = s > 0 && (best === null || s > best);
        if (better) store.set('slicerelax', s);
        Arcade.best('slicerelax');
        over(null, 'You sliced ' + n + ' fruit for ' + s + ' points.' + (better && best !== null ? ' A new Relax best!' : !better && best !== null ? ' Your Relax best is ' + best + '.' : '') + combo, 'Smoothie time!');
      } else if (this.mode === 'rush') over(s, 'You scored ' + s + (this.why === 'left' ? '' : ' in 60 seconds') + ', with ' + n + ' fruit sliced.' + combo, this.why === 'left' ? undefined : 'Time\'s up!');
      else over(s, (this.why === 'chilli' ? 'You sliced a hot chilli! ' : this.why === 'left' ? '' : 'Three fruit got away. ') + 'Score: ' + s + ', with ' + n + ' fruit sliced.' + combo);
    },

    /* ---------- Drawing ---------- */
    draw() {
      // How sharp the game screen is right now (it changes with the window), so the painted pictures match it.
      try { sharp = ctx.getTransform().a || 1; } catch (e) { sharp = Math.min(window.devicePixelRatio || 1, 2); }
      const T = this.T, hot = this.hotness = clamp((this.hotness || 0) + ((this.blast > 0 ? 1 : 0) - (this.hotness || 0)) * 0.12, 0, 1);
      const both = (pic, x, y, w, h) => {
        ctx.drawImage(pic(false), x, y, w, h);
        if (hot > 0.02) { ctx.globalAlpha = hot; ctx.drawImage(pic(true), x, y, w, h); ctx.globalAlpha = 1; }
      };
      both(scene, 0, 0, W, H);
      if (hot > 0.02) this.rays(hot);
      // Glints on the sea and two slow clouds.
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath();
      for (let i = 0; i < 9; i++) { const x = ((i * 47 * W / 360 + T * (6 + i % 3 * 3)) % (W + 30)) - 15, y = SEA + 12 + (i * 13) % 40; ctx.moveTo(x, y); ctx.lineTo(x + 16, y); }
      ctx.stroke();
      const c = cloud(); ctx.globalAlpha = 0.9 - hot * 0.5;
      ctx.drawImage(c, ((T * 5 + 40) % (W + 100)) - 96, SEA - 148, 92, 40); ctx.drawImage(c, ((T * 3.2 + 250) % (W + 100)) - 96, SEA - 80, 69, 30);
      ctx.globalAlpha = 1;
      if (this.state === 'menu') { this.drawMenu(both); return; }
      this.drawSplats();
      this.drawFruit();
      both(counter, 0, FLOOR - 8, W, H - FLOOR + 8);
      this.drawCup();
      both(awning, 0, ROOF, W, AWN + 30);
      this.drawBits();
      this.drawMarks();
      this.drawBlades();
      this.drawPops(); // Under the score and the blast's banner, so those stay readable in a shower of +2s.
      this.drawHud(hot);
      this.drawPill();
      if (this.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (this.flash * 0.55).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
      if (this.hot > 0) { ctx.fillStyle = 'rgba(255,90,0,' + (this.hot * 0.4).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
    },
    // Turning beams of light behind a Blender Blast.
    rays(hot) {
      ctx.save(); ctx.translate(W / 2, SEA - 46); ctx.rotate(calm() ? 0 : this.T * 0.35);
      ctx.globalAlpha = 0.16 * hot; ctx.fillStyle = '#fff'; ctx.beginPath();
      for (let i = 0; i < 8; i++) { const a = i * TAU / 8; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a - 0.11) * 700, Math.sin(a - 0.11) * 700); ctx.lineTo(Math.cos(a + 0.11) * 700, Math.sin(a + 0.11) * 700); }
      ctx.fill(); ctx.restore();
    },
    stamp(def, cut, x, y, rot, scale = 1) {
      const s = size(def) * scale;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(picture(def, cut), -s / 2, -s / 2, s, s); ctx.restore();
    },
    drawSplats() {
      for (const s of this.splats) {
        ctx.globalAlpha = 0.42 * (1 - s.t / 2.4); ctx.fillStyle = s.c; ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        for (const [dx, dy, r] of s.blobs) { ctx.moveTo(s.x + dx + r, s.y + dy); ctx.arc(s.x + dx, s.y + dy, r, 0, TAU); }
        ctx.fill();
        // A thin run of juice going down from it.
        ctx.strokeStyle = s.c; ctx.lineCap = 'round'; ctx.lineWidth = s.r * 0.22;
        ctx.beginPath(); ctx.moveTo(s.x + s.run, s.y); ctx.lineTo(s.x + s.run, s.y + s.r * 0.9 + s.t * 16); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
    drawFruit() {
      const T = this.T;
      for (const h of this.halves) {
        const s = size(h.def);
        ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.rot);
        // Hide the other half: everything on the far side of the cut.
        ctx.rotate(h.cut); ctx.beginPath(); ctx.rect(-s, h.side > 0 ? 0 : -s, s * 2, s); ctx.rotate(-h.cut); ctx.clip();
        ctx.drawImage(picture(h.def, true), -s / 2, -s / 2, s, s);
        ctx.restore();
      }
      for (const f of this.fruit) {
        if (f.kind === 'chilli') {
          const k = (1 + Math.sin(T * 13 + f.x) * 0.07) * FLAME;
          ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(T * 1.6); ctx.drawImage(flames(), -k / 2, -k / 2, k, k); ctx.restore();
        } else if (f.kind === 'gold') {
          const k = (1 + Math.sin(T * 7) * 0.1) * HALO; ctx.drawImage(halo(), f.x - k / 2, f.y - k / 2, k, k);
        }
        this.stamp(f.def, false, f.x, f.y, f.rot);
        if (f.kind === 'gold') {
          ctx.fillStyle = '#fff';
          for (let i = 0; i < 3; i++) { const a = T * 2.2 + i * 2.1, tw = 2 + Math.sin(T * 9 + i * 2) * 1.6; star(ctx, f.x + Math.cos(a) * f.r * 1.35, f.y + Math.sin(a) * f.r * 1.35, Math.max(0.6, tw)); }
        }
      }
      // The first chillies and golden apple of a game say what they are.
      for (const f of this.fruit) {
        if (f.y > FLOOR - 30 || f.y < ROOF + AWN + 34) continue;
        if (f.kind === 'chilli' && (f.tip || (this.tips > 0 && !f.seen))) { if (!f.seen) { f.seen = true; f.tip = true; this.tips--; } tag('Hot chilli: don’t slice!', clamp(f.x, 74, W - 74), f.y + f.r + 16); }
        if (f.kind === 'gold' && (f.tip || (this.goldTip > 0 && !f.seen))) { if (!f.seen) { f.seen = true; f.tip = true; this.goldTip--; } tag('Golden apple +10', clamp(f.x, 60, W - 60), f.y + f.r + 18); }
      }
    },
    // The smoothie cup: one layer for every fruit sliced, in that fruit's colour. In a Blender Blast it runs dry as the timer.
    drawCup() {
      const { x, w, h } = CUP, lvl = this.level, blast = this.blast > 0, full = this.full > 0 || this.cupN >= this.cupCap;
      ctx.save(); ctx.translate(x, FLOOR);
      if (blast || full) { const k = 1 + Math.sin(this.T * 30) * 0.012; ctx.rotate(Math.sin(this.T * 34) * 0.02); ctx.scale(k, k); }
      ctx.fillStyle = 'rgba(40,20,70,.16)'; ctx.beginPath(); ctx.ellipse(2, 1, w * 0.44, 5, 0, 0, TAU); ctx.fill();
      // The straw.
      ctx.lineCap = 'round'; ctx.strokeStyle = ROSE; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(w * 0.1, -h * 0.5); ctx.lineTo(w * 0.52, -h - 34); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.setLineDash([5, 7]); ctx.beginPath(); ctx.moveTo(w * 0.1, -h * 0.5); ctx.lineTo(w * 0.52, -h - 34); ctx.stroke(); ctx.setLineDash([]);
      const glass = () => { ctx.beginPath(); ctx.moveTo(-w / 2, -h); ctx.lineTo(w / 2, -h); ctx.lineTo(w * 0.38, 0); ctx.lineTo(-w * 0.38, 0); ctx.closePath(); };
      glass(); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fill();
      ctx.save(); glass(); ctx.clip();
      const total = Math.max(1, this.cupN), high = h * lvl;
      let y = 0;
      for (const l of this.cup) { const lh = high * l.n / total; ctx.fillStyle = l.c; ctx.fillRect(-w, y - lh - 0.5, w * 2, lh + 1); y -= lh; }
      if (high > 2) {
        // The top of the drink moves a little, more so just after juice lands in it.
        const amp = 1.2 + this.wobble * 2.5 + (blast ? 2 : 0), top = this.cup.length ? this.cup[this.cup.length - 1].c : '#fff';
        ctx.fillStyle = top; ctx.beginPath(); ctx.moveTo(-w, -high + 3);
        for (let i = -w / 2; i <= w / 2; i += 4) ctx.lineTo(i, -high - Math.sin(i * 0.3 + this.T * 7) * amp - amp);
        ctx.lineTo(w, -high + 3); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-w * 0.28 + i * 8, -high + 3 + (i % 2) * 3, 2.4, 0, TAU); ctx.fill(); }
      }
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(-w * 0.34, -h, 6, h);
      ctx.restore();
      glass(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.strokeStyle = 'rgba(80,40,120,.35)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.restore();
      const label = blast ? 'x2' : full ? 'FULL!' : Math.round(lvl * 100) + '%';
      words(label, x - 6, FLOOR - h - 15, blast || full ? 17 : 13, blast || full ? SUN : '#fff', GRAPE, 4);
    },
    drawBits() {
      for (const p of this.bits) {
        const k = 1 - p.t / p.life;
        ctx.globalAlpha = Math.min(1, k * 2); ctx.fillStyle = p.c;
        if (p.kind === 'star') star(ctx, p.x, p.y, p.r * k); else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.5 + k * 0.5), 0, TAU); ctx.fill(); }
      }
      // Juice on its way into the cup, in an arc.
      for (const p of this.pours) {
        if (p.t < 0) continue;
        const k = p.t / p.life, e = k * k * (3 - 2 * k), x = p.x + (MOUTH.x - p.x) * e, y = p.y + (MOUTH.y - p.y) * e - Math.sin(k * Math.PI) * p.lift;
        ctx.globalAlpha = 0.95; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(x, y, 4.2 - k * 1.6, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(x - 1, y - 1.2, 1.2, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
    // A red cross where a fruit got away.
    drawMarks() {
      ctx.lineCap = 'round';
      for (const k of this.marks) {
        const s = 11 * backOut(k.t / 0.25);
        ctx.globalAlpha = clamp((1.3 - k.t) * 2.5, 0, 1); ctx.save(); ctx.translate(k.x, FLOOR - 22);
        for (const [col, lw] of [['#fff', 9], ['#e3121b', 5]]) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(-s, -s); ctx.lineTo(s, s); ctx.moveTo(s, -s); ctx.lineTo(-s, s); ctx.stroke(); }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
    // The ribbon behind each finger: thin and fading at its tail, fat and bright at the finger.
    drawBlades() {
      const cols = ['#ff4f9a', '#ff7b54', '#ffb238', '#ffe066'];
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      this.blades.forEach((b) => {
        const pts = b.pts, n = pts.length;
        if (n < 2) return;
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 1; i < n; i++) {
            const k = i / (n - 1), old = clamp(1 - (this.T - pts[i].t) / TRAIL, 0, 1);
            ctx.strokeStyle = pass ? '#fff' : cols[Math.min(3, Math.floor(k * 4))];
            ctx.globalAlpha = (pass ? 0.35 + k * 0.65 : 0.3 + k * 0.7) * Math.min(1, old * 3);
            ctx.lineWidth = (pass ? 1 + k * 5 : 2.5 + k * 13) * (0.35 + old * 0.65);
            ctx.beginPath(); ctx.moveTo(pts[i - 1].x, pts[i - 1].y); ctx.lineTo(pts[i].x, pts[i].y); ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
      });
    },
    drawHud(hot) {
      const M = MODES[this.mode], best = store.get(M.board);
      words(String(this.score), 14, TOPY, 40, '#fff', GRAPE, 8, 'left');
      if (best !== null) note('BEST ' + best, 16, TOPY + 29, 12, hot > 0.5 ? '#fff' : INK, 'left', 700);
      if (M.lives) {
        for (let i = 0; i < M.lives; i++) {
          const gone = i >= this.lives, last = i === this.lives, k = last && this.heart > 0 ? 1 + this.heart * 0.7 : 1;
          ctx.save(); ctx.translate(W - 26 - (M.lives - 1 - i) * 28, TOPY - 4); ctx.scale(k * 1.15, k * 1.15);
          ctx.beginPath(); ctx.moveTo(0, 8); ctx.bezierCurveTo(-15, -3, -8, -14, 0, -6); ctx.bezierCurveTo(8, -14, 15, -3, 0, 8); ctx.closePath();
          ctx.fillStyle = gone ? 'rgba(255,255,255,.55)' : '#ff4f6d'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.stroke();
          ctx.restore();
        }
      } else {
        const s = Math.ceil(this.left), low = s <= 10 && this.state === 'play', k = low ? 1 + (1 - (this.left % 1)) * 0.12 : 1;
        ctx.save(); ctx.translate(W - 14, TOPY); ctx.scale(k, k);
        words(Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'), 0, 0, 32, low ? SUN : '#fff', low ? '#e3121b' : GRAPE, 7, 'right');
        ctx.restore();
      }
      if (this.blast > 0) {
        // The blast's own banner, with the time left as a bar.
        const k = backOut((BLAST - this.blast) / 0.3), bob = calm() ? 0 : Math.sin(this.T * 9) * 0.02;
        ctx.save(); ctx.translate(W / 2, BANY); ctx.rotate(-0.05 + bob); ctx.scale(k, k);
        words('BLENDER BLAST!', 0, 0, 35, '#fff', ROSE, 9); words('x2', 0, 40, 34, SUN, GRAPE, 8);
        ctx.restore();
        ctx.fillStyle = 'rgba(255,255,255,.35)'; rr(ctx, W / 2 - 120, BANY + 64, 240, 12, 6); ctx.fill();
        ctx.fillStyle = SUN; rr(ctx, W / 2 - 120, BANY + 64, Math.max(12, 240 * this.blast / BLAST), 12, 6); ctx.fill();
      }
      const s = this.say;
      if (s) {
        const k = backOut(s.t / 0.22), out = clamp((s.life - s.t) / 0.25, 0, 1);
        ctx.save(); ctx.globalAlpha = out; ctx.translate(W / 2, SAYY); ctx.rotate(-0.04); ctx.scale(k, k);
        words(s.a, 0, 0, s.px, s.fill, s.line, 10);
        ctx.restore(); ctx.globalAlpha = 1;
      }
      // How to play, for the first seconds.
      if (this.state === 'intro' || (this.state === 'play' && this.wave < 3 && this.sliced < 3)) tag(TOUCH ? 'Swipe across the fruit to slice it' : 'Hold the mouse button and swipe across the fruit', W / 2, FLOOR - 32);
    },
    drawPops() {
      for (const p of this.pops) {
        const k = backOut(p.t / 0.2), up = Math.min(1, p.t / p.life) * 26;
        ctx.save(); ctx.globalAlpha = clamp((p.life - p.t) / 0.25, 0, 1); ctx.translate(p.x, p.y - up); ctx.rotate(p.tilt); ctx.scale(k, k);
        words(p.text, 0, 0, p.px, p.fill, p.line, Math.max(4, p.px * 0.28));
        if (p.sub) words(p.sub, 0, p.px * 1.25, p.px * 1.2, '#fff', p.sub[0] === '-' ? '#e3121b' : ROSE, 7);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
    drawPill() {
      if ((this.state !== 'play' && this.state !== 'intro') || Arcade.trying()) return;
      rr(ctx, PILL.x, PILL.y, PILL.w, PILL.h, 14); ctx.fillStyle = 'rgba(255,255,255,.88)'; ctx.fill();
      note('‹ MODES', PILL.x + PILL.w / 2, PILL.y + PILL.h / 2 + 0.5, 11.5, GRAPE, 'center', 800);
    },
    drawMenu(both) {
      const T = this.T;
      ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(0, 0, W, H);
      both(counter, 0, FLOOR - 8, W, H - FLOOR + 8);
      this.drawCup();
      both(awning, 0, ROOF, W, AWN + 30);
      // Fruit bobbing around the name.
      [[0, -120, -26, 0.95, -0.3], [1, 124, -36, 1, 0.4], [4, 132, 66, 0.95, 0.3], [3, -136, 66, 0.9, 0.5], [7, 2, -64, 0.72, 0.1]].forEach(([k, x, y, s, rot], i) => {
        this.stamp(FRUIT[k], false, NAME.x + x, NAME.y + y + (calm() ? 0 : Math.sin(T * 1.6 + i * 1.7) * 5), rot + (calm() ? 0 : Math.sin(T * 1.1 + i) * 0.12), s);
      });
      ctx.save(); ctx.translate(NAME.x, NAME.y); ctx.rotate(-0.06);
      words('SMOOTHIE', 0, 0, 52, '#fff', GRAPE, 10); words('SLICE', 0, 52, 60, SUN, GRAPE, 10);
      ctx.restore();
      for (const c of CARDS) {
        const M = MODES[c.m], best = store.get(M.board), on = c.m === this.last;
        ctx.fillStyle = 'rgba(60,30,90,.18)'; rr(ctx, c.x, c.y + 5, c.w, c.h, 18); ctx.fill();
        ctx.fillStyle = '#fff'; rr(ctx, c.x, c.y, c.w, c.h, 18); ctx.fill();
        ctx.save(); rr(ctx, c.x, c.y, c.w, c.h, 18); ctx.clip(); ctx.fillStyle = M.tab; ctx.fillRect(c.x, c.y, 12, c.h); ctx.restore();
        if (on) { rr(ctx, c.x, c.y, c.w, c.h, 18); ctx.strokeStyle = GRAPE; ctx.lineWidth = 2.5; ctx.stroke(); }
        ctx.font = '23px ' + BIG; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = INK; ctx.fillText(M.name, c.x + 26, c.y + 25);
        note(M.text, c.x + 26, c.y + 48, 12.5, '#6b6878', 'left', 500);
        note(best !== null ? 'Best ' + best : c.m === 'relax' ? 'Just for fun' : 'Top 10', c.x + c.w - 14, c.y + 25, 12, GRAPE, 'right', 700);
      }
      note('Fill the smoothie cup for a', ABOUT.x, ABOUT.y, 12.5, INK, 'left', 600);
      words('BLENDER BLAST', ABOUT.x, ABOUT.y + 22, 20, '#fff', ROSE, 5, 'left');
      note('Fruit rain and double points!', ABOUT.x, ABOUT.y + 43, 12.5, INK, 'left', 600);
      note(TOUCH ? 'Swipe to slice. Don’t slice the hot chillies!' : 'Hold the mouse button and swipe to slice.', W / 2, FOOT, 12.5, INK, 'center', 700);
      if (!TOUCH) note('Keys 1, 2, 3 pick a mode. Don’t slice the hot chillies!', W / 2, 626, 11.5, INK, 'center', 600);
      this.drawBits(); this.drawBlades();
    },
  };

  /* ---------- Fingers and the mouse ---------- */
  // The game listens to the game screen itself, so that every finger gets its own ribbon and two can slice at once.
  const cv = document.getElementById('cv');
  if (cv) {
    const mine = () => { const c = Arcade.current(); return !!c && c.id === 'slice' && Arcade.playing(); };
    const at = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; };
    // A swipe may start beside the picture (on a computer or a phone held sideways it is narrow): the picture then follows that finger.
    (document.getElementById('game') || cv).addEventListener('pointerdown', (e) => {
      if (!mine() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (e.target !== cv) {
        if (e.target.closest && e.target.closest('button, a, input, .ov, .lb, .next, .hud')) return;
        e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      }
      game.finger('down', e.pointerId, at(e));
    });
    cv.addEventListener('pointermove', (e) => {
      if (!mine() || !game.blades.has(e.pointerId)) return;
      // A fast swipe is reported in a few big steps; the browser can hand over the smaller steps in between.
      const steps = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      if (steps.length > 1) steps.forEach((s) => game.finger('move', e.pointerId, at(s))); else game.finger('move', e.pointerId, at(e));
    });
    cv.addEventListener('pointerup', (e) => game.finger('up', e.pointerId, mine() ? at(e) : null));
    cv.addEventListener('pointercancel', (e) => game.finger('up', e.pointerId, null));
    window.addEventListener('blur', () => game.blades.clear());
  }

  // For tests: ?slicetest puts the game on window.SLICE.
  game._t = { FRUIT, GOLD, CHILLI, MODES, FLOOR, CARDS, PILL, BLAST, CUP0 };
  if (/[?&]slicetest/.test(location.search)) window.SLICE = game;
  Arcade.register('slice', game);
})();
