/* Paper Plane (game id "flappy", so old scores, links and boards still work: it was Flappy first, then Sleigh Ride).
   Loaded on demand by js/arcade.js the first time the game is opened.
   The rules are still those of the old Flappy: tap to fly up, pass the gaps, a hit ends the flight.
   Only the look changed: a paper plane in a classroom, between rulers, pencils and books, and at every fifth gap a teacher.
   Runs that were recorded as Sleigh Ride still play back on Jurtu TV. So everything that decides the game (what update() does
   with by, vy, pipes and score, and the one number it takes from rand() for each gap) has to stay exactly as it is, or tape
   has to go up (README.md, "Jurtu TV"). */
(() => {
  const { ctx, rand, clamp, sfx, setScore, over, tween, pop, cached, calm, seeded } = Arcade;

  const COL = 52;    // How wide everything in the way is.
  const LONG = 252;  // How long it is painted: enough for the lowest and the highest gap.
  const WALL = 960;  // The wall repeats after this many pixels, the desks after DESK.
  const DESK = 360;
  const INK = '#2b2148', GOLD = '#ffcf4a', TAU = Math.PI * 2;

  /* ---------- Sound ---------- */
  // A flick of paper instead of a flap. The noise has dice of its own: it must never take a number from Math.random,
  // which decides the gaps (a run recorded with the sound on has to play back the same with the sound off).
  let hiss = null;
  function flick() {
    const ac = sfx.ac;
    if (!sfx.on || !ac || ac.state !== 'running') return;
    try {
      if (!hiss) {
        hiss = ac.createBuffer(1, Math.round(ac.sampleRate * 0.12), ac.sampleRate);
        const d = hiss.getChannelData(0), dice = seeded(1227);
        for (let i = 0; i < d.length; i++) d[i] = dice() * 2 - 1;
      }
      const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain();
      s.buffer = hiss; f.type = 'bandpass'; f.Q.value = 0.9;
      f.frequency.setValueAtTime(1300, t); f.frequency.exponentialRampToValueAtTime(3600, t + 0.1);
      v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(0.16, t + 0.012); v.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      s.connect(f); f.connect(v); v.connect(ac.destination); s.start(t);
    } catch (e) {}
  }

  /* ---------- Drawing helpers ---------- */
  const box = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const poly = (g, p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); };
  const dot = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const egg = (g, x, y, rx, ry, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); };
  const bar = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const pen = (g, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; };
  const star = (x, y, r, c, points = 5) => {
    const p = []; for (let i = 0; i < points * 2; i++) { const a = i * Math.PI / points - Math.PI / 2, q = i % 2 ? r * 0.5 : r; p.push(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    poly(ctx, p); ctx.closePath(); pen(ctx, INK, 3.6); ctx.stroke(); ctx.fillStyle = c; ctx.fill();
  };

  // Puts a painted layer on whole pixels of the screen, and more of them beside it up to `to`. Then the writing on the rulers
  // stays sharp, and a computer without a graphics chip only has to copy, which is about five times faster.
  function put(layer, x, y, to = -1e9) {
    const k = layer.dpr; let X = Math.round(x * k);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    do { ctx.drawImage(layer, X, Math.round(y * k)); X += layer.width; } while (X < to * k);
    ctx.restore();
  }

  /* ---------- What is in the way ----------
     Each thing is painted once as one long piece with its end at y = 0, 52 wide like the box that counts as a hit, and slid
     up or down to the gap. Things from above are the same pieces upside down; say() keeps their letters the right way up. */
  let flip = false;
  function piece(name, up, paint) {
    return cached('plane-' + name + (up ? '-up' : ''), COL + 8, LONG, (g) => {
      g.translate(4, 0); if (up) { g.translate(0, LONG); g.scale(1, -1); }
      flip = up; paint(g);
    });
  }
  const say = (g, text, x, y, size, c, turn = 0) => {
    g.save(); g.translate(x, y); if (flip) g.scale(1, -1); g.rotate(turn);
    g.fillStyle = c; g.font = '700 ' + size + 'px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 0); g.restore();
  };
  const RULERS = { wood: ['#ffd76e', '#f3b743', '#7a4b12'], pink: ['#ff9bb0', '#f27590', '#7d1d3c'], violet: ['#b7a6ff', '#937cf2', '#35248a'] };
  function ruler(g, c) {
    const [light, dark, ink] = RULERS[c];
    box(g, 1, 1, 50, LONG + 20, 5); g.fillStyle = light; g.fill();
    g.save(); g.clip();
    bar(g, 38, 0, 14, LONG, dark); bar(g, 35, 0, 1.5, LONG, 'rgba(255,255,255,.5)');
    for (let i = 0; i * 5 + 10 < LONG; i++) bar(g, 1, 9.4 + i * 5, i % 5 ? 7 : 14, 1.4, ink);
    for (let i = 0; i * 25 + 10 < LONG; i++) say(g, String(i), 24, 10.5 + i * 25, 12, ink);
    say(g, 'jurtu.com', 44.5, 92, 9, ink, -Math.PI / 2);
    g.restore();
    pen(g, INK, 2); g.stroke();
    // The hole to hang it on a nail.
    g.save(); g.globalCompositeOperation = 'destination-out'; dot(g, 44, 13, 3.6, '#000'); g.restore();
    pen(g, INK, 1.6); g.beginPath(); g.arc(44, 13, 3.6, 0, TAU); g.stroke();
  }
  const PENCILS = { red: ['#ff8a78', '#f4574a', '#c93a34'], blue: ['#7db2ff', '#4583f2', '#2f61c9'] };
  function pencil(g, c) {
    const [light, mid, dark] = PENCILS[c];
    // The rubber end, the metal ring and the wood with its three sides.
    box(g, 1, 1, 50, 40, 9); g.fillStyle = '#ffa3b5'; g.fill(); bar(g, 9, 5, 6, 12, 'rgba(255,255,255,.55)'); bar(g, 40, 3, 9, 14, 'rgba(200,60,100,.25)');
    pen(g, INK, 2); g.stroke();
    bar(g, 1, 19, 50, 16, '#d9dfec'); bar(g, 9, 19, 7, 16, '#ffffff'); bar(g, 38, 19, 12, 16, '#aab3c9'); bar(g, 1, 23, 50, 2, '#8a94ad'); bar(g, 1, 29, 50, 2, '#8a94ad');
    bar(g, 1, 35, 50, LONG, mid); bar(g, 1, 35, 15, LONG, light); bar(g, 37, 35, 14, LONG, dark);
    say(g, 'HB', 26.5, 58, 13, GOLD); bar(g, 16, 70, 21, 2, GOLD); bar(g, 16, 74, 21, 1.5, GOLD);
    g.beginPath(); g.rect(1, 19, 50, 16); g.rect(1, 35, 50, LONG); g.stroke();
  }
  // [height, how far in on the left and the right, cover, 1: the pages face us]
  const BOOKS = [[24, 0, 0, '#f0563f', 0], [19, 2, 0, '#3f7ff0', 1], [28, 0, 3, '#ffb52e', 0], [21, 3, 1, '#9b6cf0', 0], [25, 0, 2, '#e8487a', 1], [22, 1, 0, '#3f7ff0', 0], [27, 0, 1, '#ff8a3c', 1], [22, 2, 2, '#f0563f', 0], [26, 0, 0, '#9b6cf0', 1], [24, 1, 2, '#ffb52e', 0], [24, 0, 0, '#e8487a', 0]];
  function books(g) {
    let y = 0;
    for (const [h, l, r, c, open] of BOOKS) {
      const w = COL - l - r;
      box(g, l + 1, y + 1, w - 2, h - 2, open ? 2 : 4); g.fillStyle = c; g.fill();
      if (open) { bar(g, l + 1, y + 4, w - 5, h - 8, '#fff4d9'); for (let k = y + 7; k < y + h - 5; k += 3) bar(g, l + 1, k, w - 5, 1, '#d8c49a'); }
      else { bar(g, l + 7, y + 1, 3, h - 2, 'rgba(255,255,255,.55)'); bar(g, l + w - 10, y + 1, 3, h - 2, 'rgba(255,255,255,.55)'); box(g, l + w / 2 - 9, y + h / 2 - 4, 18, 8, 2); g.fillStyle = '#fff4d9'; g.fill(); bar(g, l + 2, y + h - 6, w - 4, 4, 'rgba(0,0,0,.14)'); }
      box(g, l + 1, y + 1, w - 2, h - 2, open ? 2 : 4); pen(g, INK, 2); g.stroke();
      y += h;
    }
  }
  // The alphabet on a string, the way it hangs in a classroom.
  function letters(g) {
    'FEDCBA'.split('').forEach((l, i) => {
      const y = i * 42;
      if (i) { bar(g, 12, y - 3, 2, 6, INK); bar(g, 38, y - 3, 2, 6, INK); }
      box(g, 1, y + 1, 50, 38, 5); g.fillStyle = ['#ff6f61', '#ffc53d', '#7f8cf7', '#ff8f3f', '#e8609a', '#f4d35e'][i]; g.fill(); pen(g, INK, 2); g.stroke();
      box(g, 6, y + 6, 40, 28, 3); g.fillStyle = '#fffaf0'; g.fill();
      say(g, l, 26, y + (flip ? 19 : 21), 25, INK);
    });
  }

  // The teacher (two of them take turns), hands up to catch the plane. The eyes and the mouth move, so face() draws them.
  const TEACHERS = [
    { skin: '#f8cfae', red: '#ef9a86', hair: '#8c5fc4', top: '#ef4f7d', dark: '#c93463', low: '#3d3478' },
    { skin: '#d79a6c', red: '#c47550', hair: '#4a3430', top: '#4583f2', dark: '#2f61c9', low: '#4b3b34' },
  ];
  function teacher(g, who) {
    const T = TEACHERS[who];
    const limb = (p, w, c) => { poly(g, p); pen(g, INK, w + 3.6); g.stroke(); pen(g, c, w); g.stroke(); };
    // Arms, straight up beside the head.
    limb([10, 92, 8, 27], 9, T.top); limb([42, 92, 44, 27], 9, T.dark);
    // The body.
    g.beginPath(); g.moveTo(4, LONG + 20); g.lineTo(4, 92); g.quadraticCurveTo(5, 72, 20, 68); g.lineTo(32, 68); g.quadraticCurveTo(47, 72, 48, 92); g.lineTo(48, LONG + 20); g.closePath();
    g.fillStyle = T.top; g.fill(); g.save(); g.clip(); bar(g, 38, 60, 14, LONG, T.dark);
    if (who) { poly(g, [17, 66, 26, 82, 35, 66]); g.fillStyle = '#fff'; g.fill(); g.save(); poly(g, [23, 74, 29, 74, 31, 118, 26, 126, 21, 118]); g.clip(); bar(g, 20, 70, 12, 60, GOLD); for (let y = 82; y < 130; y += 11) { poly(g, [18, y + 6, 34, y]); pen(g, '#f0563f', 3); g.stroke(); } g.restore(); bar(g, 0, 160, COL, 8, INK); bar(g, 21, 160, 10, 8, GOLD); }
    else { poly(g, [16, 64, 20, LONG, 32, LONG, 36, 64]); g.fillStyle = '#fff4ea'; g.fill(); for (let y = 88; y < 160; y += 14) dot(g, 26, y, 1.8, T.dark); }
    bar(g, 0, 168, COL, LONG, T.low); g.restore();
    g.beginPath(); g.moveTo(4, LONG + 20); g.lineTo(4, 92); g.quadraticCurveTo(5, 72, 20, 68); g.lineTo(32, 68); g.quadraticCurveTo(47, 72, 48, 92); g.lineTo(48, LONG + 20); pen(g, INK, 2); g.stroke();
    // Neck, ears, head.
    bar(g, 21, 58, 10, 12, T.red);
    [12, 40].forEach((x) => { dot(g, x, 46, 4.4, INK); dot(g, x, 46, 2.8, T.skin); });
    if (who) [13, 39].forEach((x) => { dot(g, x, 39, 5, INK); dot(g, x, 39, 3.2, T.hair); });
    else { egg(g, 26, 43, 17, 17.5, INK); egg(g, 26, 43, 15.2, 15.7, T.hair); dot(g, 26, 20, 8.4, INK); dot(g, 26, 20, 6.6, T.hair); limb([18, 14, 34, 25], 2, GOLD); } // Her bun, with a pencil in it.
    egg(g, 26, 45, 15, 17.4, INK); egg(g, 26, 45, 13.2, 15.6, T.skin);
    g.save(); g.beginPath(); g.ellipse(26, 45, 13.2, 15.6, 0, 0, TAU); g.clip();
    if (who) egg(g, 21, 33.5, 3.4, 2, 'rgba(255,255,255,.6)'); // He is bald, and it shines.
    else { g.fillStyle = T.hair; g.beginPath(); g.moveTo(10, 46); g.quadraticCurveTo(14, 35, 27, 34); g.quadraticCurveTo(38, 35, 42, 46); g.lineTo(42, 26); g.lineTo(10, 26); g.fill(); }
    g.restore();
    // Hands with the fingers spread.
    [[7.5, 1], [44.5, -1]].forEach(([x, d]) => {
      const f = [[x - 5 * d, 7], [x - 1.8 * d, 3.4], [x + 2.2 * d, 3.6], [x + 5.4 * d, 8]];
      f.forEach(([a, b]) => { poly(g, [x, 14, a, b]); pen(g, INK, 6); g.stroke(); });
      dot(g, x, 15, 6.6, INK); f.forEach(([a, b]) => { poly(g, [x, 14, a, b]); pen(g, T.skin, 3.2); g.stroke(); }); dot(g, x, 15, 5, T.skin);
      bar(g, x - 6, 21, 12, 5, '#fff'); g.strokeStyle = INK; g.lineWidth = 1.6; g.strokeRect(x - 6, 21, 12, 5);
    });
  }
  // x, y: the top left of the teacher. ex, ey: where the plane is, seen from there. mood 0: shouting, 1: the plane got past, 2: got it!
  function face(x, y, who, ex, ey, t, mood) {
    const T = TEACHERS[who], a = Math.atan2(ey - 45, ex - 26), px = Math.cos(a) * 2, py = Math.sin(a) * 2, up = mood === 2 ? -3 : 0;
    ctx.save(); ctx.translate(x, y);
    [20, 32].forEach((cx) => { dot(ctx, cx, 45, 6, INK); dot(ctx, cx, 45, 4.6, '#fff'); dot(ctx, cx + px, 45 + py, 2.1, INK); });
    pen(ctx, INK, 1.4); poly(ctx, [25.4, 45, 26.6, 45]); ctx.stroke();
    pen(ctx, who ? T.hair : INK, 2.4); [-1, 1].forEach((d) => { poly(ctx, [26 + d * 11.5, 36.5, 26 + d * 3, 39.5 + up * 1.6]); ctx.stroke(); });
    if (mood === 2) { ctx.beginPath(); ctx.arc(26, 52.5, 5.4, 0, Math.PI); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill(); pen(ctx, INK, 1.4); ctx.stroke(); }
    else { const o = mood ? 1.1 : 2.6 + Math.abs(Math.sin(t * 7)) * 1.5; egg(ctx, 26, 55, 4.4, o, '#7a1f33'); if (o > 2) bar(ctx, 23, 55.6 - o, 6, 1.4, '#fff'); }
    if (who) { ctx.fillStyle = T.hair; ctx.beginPath(); ctx.moveTo(17.5, 54.5); ctx.quadraticCurveTo(20, 49, 26, 50.5); ctx.quadraticCurveTo(32, 49, 34.5, 54.5); ctx.quadraticCurveTo(30, 54, 26, 53); ctx.quadraticCurveTo(22, 54, 17.5, 54.5); ctx.fill(); } // His moustache.
    ctx.restore();
  }

  /* ---------- The classroom ---------- */
  const KIDS = [
    { skin: '#f6cfae', hair: '#7a4a2c', top: '#e2604f', cut: 'short', up: 1 },
    { skin: '#8f5d3e', hair: '#33241f', top: '#f0b63e', cut: 'round' },
    { skin: '#f9dcc0', hair: '#eec35c', top: '#8d77d8', cut: 'tails' },
    { skin: '#dba876', hair: '#2f2630', top: '#4f8fdc', cut: 'long', glasses: 1 },
    { skin: '#f6cfae', hair: '#d8713a', top: '#5aa36c', cut: 'curls', up: 1 },
    { skin: '#c78f63', hair: '#c85f8e', top: '#e58a4c', cut: 'scarf' },
  ];
  const KID = 92; // How far apart they sit.
  function kid(g, k) {
    const x = 40, y = 42;
    if (k.up) { poly(g, [x + 19, 78, x + 27, 40]); pen(g, k.top, 9); g.stroke(); poly(g, [x + 27, 40, x + 28, 33]); pen(g, k.skin, 7); g.stroke(); dot(g, x + 28.5, 28, 5.6, k.skin); }
    if (k.cut === 'long') { box(g, x - 19, y - 16, 38, 46, 15); g.fillStyle = k.hair; g.fill(); }
    if (k.cut === 'tails') [-1, 1].forEach((d) => { egg(g, x + d * 23, y + 6, 6.5, 11, k.hair); dot(g, x + d * 18.5, y - 3, 3.4, '#ff8fa8'); });
    if (k.cut === 'round') dot(g, x, y - 5, 24, k.hair);
    if (k.cut === 'curls') for (let i = 0; i < 9; i++) { const a = Math.PI * (1 + (i - 0.5) / 7); dot(g, x + Math.cos(a) * 17, y - 3 + Math.sin(a) * 16, 7, k.hair); }
    if (k.cut === 'scarf') { egg(g, x, y, 21, 23, k.hair); box(g, x - 15, y + 12, 30, 20, 9); g.fillStyle = k.hair; g.fill(); }
    box(g, x - 25, y + 22, 50, 60, 17); g.fillStyle = k.top; g.fill();
    if (k.cut !== 'scarf') { bar(g, x - 5, y + 12, 10, 14, k.skin); egg(g, x, y + 24, 8, 4, k.skin); dot(g, x - 17, y + 2, 4, k.skin); dot(g, x + 17, y + 2, 4, k.skin); }
    egg(g, x, y, k.cut === 'scarf' ? 14.5 : 17, k.cut === 'scarf' ? 16 : 18, k.skin);
    g.save(); g.beginPath(); g.ellipse(x, y, 17.4, 18.4, 0, 0, TAU); g.clip(); g.fillStyle = k.hair;
    if (k.cut === 'short') { g.beginPath(); g.moveTo(x - 20, y - 2); g.lineTo(x - 13, y - 9); g.lineTo(x - 4, y - 6); g.lineTo(x + 3, y - 10); g.lineTo(x + 12, y - 7); g.lineTo(x + 20, y - 1); g.lineTo(x + 20, y - 22); g.lineTo(x - 20, y - 22); g.fill(); }
    if (k.cut === 'tails' || k.cut === 'long') { g.beginPath(); g.moveTo(x - 20, y + 2); g.quadraticCurveTo(x - 12, y - 11, x, y - 11); g.quadraticCurveTo(x + 12, y - 11, x + 20, y + 2); g.lineTo(x + 20, y - 22); g.lineTo(x - 20, y - 22); g.fill(); }
    if (k.cut === 'round') { g.beginPath(); g.ellipse(x, y - 16, 20, 8, 0, 0, TAU); g.fill(); }
    if (k.cut === 'curls') for (let i = -2; i < 3; i++) dot(g, x + i * 7, y - 14, 5.5, k.hair);
    g.restore();
    // Everybody looks up at the plane.
    [-6.5, 6.5].forEach((d) => { egg(g, x + d, y, 4, 4.8, '#fff'); dot(g, x + d - 0.4, y - 2, 2.3, '#2b2148'); });
    if (k.glasses) { pen(g, '#2b2148', 1.4); [-6.5, 6.5].forEach((d) => { g.beginPath(); g.arc(x + d, y, 6, 0, TAU); g.stroke(); }); poly(g, [x - 0.6, y, x + 0.6, y]); g.stroke(); }
    g.fillStyle = '#8a3040'; g.beginPath(); g.arc(x, y + 7.5, 5, 0, Math.PI); g.fill();
    dot(g, x - 11.5, y + 6.5, 2.6, 'rgba(240,110,110,.35)'); dot(g, x + 11.5, y + 6.5, 2.6, 'rgba(240,110,110,.35)');
    // A little of the wall's colour over them, so they stay in the background.
    g.save(); g.globalCompositeOperation = 'source-atop'; bar(g, 0, 0, 80, 90, 'rgba(150,200,196,.12)'); g.restore();
  }

  // The wall behind it all, painted once: the blackboard, a window, posters, a shelf and the coats. It repeats after WALL pixels.
  const CHALK = { white: 'rgba(255,255,255,.82)', pink: 'rgba(255,164,176,.9)', yellow: 'rgba(255,226,130,.88)' };
  function wall(g, H) {
    const paint = g.createLinearGradient(0, 0, 0, H); paint.addColorStop(0, '#93d3cb'); paint.addColorStop(1, '#6fb7b1');
    g.fillStyle = paint; g.fillRect(0, 0, WALL, H);
    // Wood along the bottom of the wall.
    bar(g, 0, 326, WALL, 90, '#5fa5a1'); bar(g, 0, 322, WALL, 6, '#83c8c1');
    for (let x = 0; x < WALL; x += 40) { bar(g, x, 328, 2, 88, '#54989a'); bar(g, x + 2, 328, 1, 88, '#6db3ae'); }
    bar(g, 0, 410, WALL, H, '#b98a5e'); bar(g, 0, 408, WALL, 5, '#4d8d8e');
    // Paper flags under the ceiling.
    const FLAG = ['#f08a7c', '#f5cf73', '#a99ae6', '#f3a9b8', '#8fb8ec'];
    pen(g, '#5c9d9b', 1.4);
    for (let x = 0; x < WALL; x += 160) { g.beginPath(); g.moveTo(x, 12); g.quadraticCurveTo(x + 80, 44, x + 160, 12); g.stroke(); }
    for (let i = 0; i < WALL / 32; i++) { const x = i * 32 + 16, k = (x % 160) / 160, y = 12 + 64 * k * (1 - k), tilt = (1 - 2 * k) * 4; poly(g, [x - 9, y - tilt / 2, x + 9, y + tilt / 2, x - tilt * 0.6, y + 19]); g.fillStyle = FLAG[i % 5]; g.fill(); }
    // The blackboard, with the drawings of whoever was there first.
    box(g, 24, 84, 300, 176, 6); g.fillStyle = '#a87443'; g.fill(); box(g, 28, 88, 292, 168, 4); g.fillStyle = '#c08c56'; g.fill();
    box(g, 32, 92, 284, 158, 3); g.fillStyle = '#2f6b59'; g.fill();
    g.save(); g.clip(); egg(g, 110, 150, 90, 40, 'rgba(255,255,255,.045)'); egg(g, 250, 210, 80, 36, 'rgba(255,255,255,.04)'); g.restore();
    const chalk = (c, w, d) => { pen(g, CHALK[c], w); g.stroke(new Path2D(d)); };
    chalk('white', 2.4, 'M240 164 296 132 266 172 260 160ZM260 160 296 132'); // No paper planes!
    chalk('pink', 4, 'M266 112a40 40 0 1 0 .1 0M238 124 295 180');
    chalk('white', 2.6, 'M52 118q1-7 7-7t7 6q0 5-14 16h15M77 122h11M82.5 116.5v11M99 118q1-7 7-7t7 6q0 5-14 16h15M125 119h11M125 126h11M161 111h-12l-1 9q11-3 13 5 0 9-14 7');
    chalk('yellow', 2.2, 'M46 146q30-6 60-1t60-1');
    chalk('white', 2, 'M160 172v52M178 172v52M143 189h52M143 207h52');
    chalk('pink', 2.2, 'M147 175l9 9M156 175l-9 9M182 211l9 9M191 211l-9 9M165 193l8 9M173 193l-8 9'); chalk('yellow', 2.2, 'M187 174a5 5 0 1 0 .1 0M151 210a5 5 0 1 0 .1 0');
    chalk('yellow', 2.4, 'M233 204a13 13 0 1 0 .1 0M233 195v-5M233 239v5M211 217h-5M255 217h5M217 201l-4-4M249 201l4-4M217 233l-4 4M249 233l4 4M228 215v2M238 215v2M227 222q6 5 12 0');
    chalk('pink', 2.4, 'M292 229q-14-9-14-18 0-7 7-7 5 0 7 5 2-5 7-5 7 0 7 7 0 9-14 18Z');
    bar(g, 24, 256, 300, 7, '#8f6237'); [[70, '#fff'], [92, '#ffb3bf'], [240, '#ffe28a']].forEach(([x, c]) => bar(g, x, 252, 14, 4, c)); box(g, 262, 247, 26, 9, 2); g.fillStyle = '#e9c46a'; g.fill();
    // The window. The sun comes in and falls on the wall.
    box(g, 370, 62, 176, 196, 4); g.fillStyle = '#f7f0df'; g.fill();
    g.save(); g.beginPath(); g.rect(380, 72, 74, 82); g.rect(462, 72, 74, 82); g.rect(380, 162, 74, 86); g.rect(462, 162, 74, 86); g.clip();
    const air = g.createLinearGradient(0, 72, 0, 248); air.addColorStop(0, '#9fd6f7'); air.addColorStop(1, '#e3f5fb'); g.fillStyle = air; g.fillRect(370, 62, 176, 196);
    dot(g, 510, 100, 15, '#fff3b8'); [[402, 104, 13], [417, 98, 16], [434, 105, 12], [476, 138, 10], [489, 133, 13], [502, 139, 9]].forEach(([x, y, r]) => dot(g, x, y, r, 'rgba(255,255,255,.92)'));
    egg(g, 420, 262, 100, 48, '#97cf8d'); egg(g, 530, 262, 80, 40, '#83c17e'); bar(g, 487, 196, 7, 40, '#8b6a4a'); dot(g, 490, 186, 22, '#6db26d'); dot(g, 476, 196, 14, '#6db26d'); dot(g, 505, 197, 13, '#6db26d');
    g.restore();
    bar(g, 362, 256, 192, 9, '#e5dcc6'); bar(g, 362, 265, 192, 3, '#5fa5a1');
    poly(g, [500, 228, 520, 228, 517, 256, 503, 256]); g.fillStyle = '#d97b5b'; g.fill(); box(g, 504, 203, 12, 27, 6); g.fillStyle = '#5da066'; g.fill(); box(g, 497, 210, 7, 12, 3.5); g.fill(); box(g, 515, 206, 7, 12, 3.5); g.fill();
    g.save(); g.globalAlpha = 0.13; [[380, 454], [462, 536]].forEach(([l, r]) => { poly(g, [l, 268, r, 268, r - 90, H, l - 90, H]); g.fillStyle = '#fffbe0'; g.fill(); }); g.restore();
    // The clock. Almost three o'clock, almost home.
    dot(g, 606, 104, 27, '#4d8d8e'); dot(g, 606, 104, 23, '#fdf8ea'); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; dot(g, 606 + Math.cos(a) * 18.5, 104 + Math.sin(a) * 18.5, i % 3 ? 1.1 : 1.9, '#4a5f73'); }
    pen(g, '#4a5f73', 3); poly(g, [606, 104, 616, 103]); g.stroke(); pen(g, '#4a5f73', 2); poly(g, [606, 104, 604.5, 89]); g.stroke(); dot(g, 606, 104, 2.4, '#f0705f');
    // Two posters: the planets, and a map.
    box(g, 654, 70, 86, 116, 3); g.fillStyle = '#fdf8ea'; g.fill(); bar(g, 660, 76, 74, 104, '#35467c');
    g.save(); g.beginPath(); g.rect(660, 76, 74, 104); g.clip(); dot(g, 660, 76, 24, '#f8c95a'); dot(g, 698, 98, 5, '#f0896b'); dot(g, 716, 120, 7.5, '#6db6e8'); dot(g, 682, 128, 11, '#efb07a'); bar(g, 671, 126, 22, 3, '#d99560'); dot(g, 706, 158, 9, '#e6d08a'); pen(g, '#f6e6b4', 2.2); g.beginPath(); g.ellipse(706, 158, 16, 4.5, -0.35, 0, TAU); g.stroke(); [[688, 84], [724, 88], [668, 112], [676, 160], [726, 142], [690, 172]].forEach(([x, y]) => dot(g, x, y, 1.1, '#fff')); g.restore();
    box(g, 756, 78, 84, 62, 3); g.fillStyle = '#fdf8ea'; g.fill(); bar(g, 761, 83, 74, 52, '#a6d8ec');
    g.fillStyle = '#8cc58b'; g.fill(new Path2D('M765 92q8-6 18-3l2 7-6 4 1 7-5-4-7-3ZM777 109l8 2 1 8-5 9-3-7ZM797 90l12-3 18 3 5 8-7 3 1 6-6-2-4 5-4-7-9-2-6 2ZM801 104l10 3 1 7-5 10-5-9-3-6ZM822 116l7 1 1 6-7 1Z'));
    // A shelf with a globe, some books, an apple for the teacher.
    bar(g, 640, 250, 200, 8, '#a87443'); bar(g, 640, 258, 200, 3, '#5fa5a1');
    bar(g, 672, 240, 3, 6, '#8b6a4a'); box(g, 662, 245, 23, 5, 2); g.fillStyle = '#8b6a4a'; g.fill(); dot(g, 673.5, 226, 16, '#7ec0e6'); g.save(); g.beginPath(); g.arc(673.5, 226, 16, 0, TAU); g.clip(); egg(g, 667, 219, 8, 6, '#8cc58b'); egg(g, 680, 234, 9, 5, '#8cc58b'); g.restore(); pen(g, '#c08c56', 2.2); g.beginPath(); g.arc(673.5, 226, 19, -0.6, 2.4); g.stroke();
    [[704, 30, 9, '#e98572'], [714, 36, 8, '#7fa3e2'], [723, 28, 10, '#f1c566'], [734, 34, 8, '#a99ae6'], [743, 31, 9, '#ef9db0']].forEach(([x, h, w, c]) => { bar(g, x, 250 - h, w, h, c); bar(g, x, 250 - h + 5, w, 2, 'rgba(255,255,255,.5)'); });
    dot(g, 779, 243, 7, '#e8695b'); dot(g, 785, 243, 7, '#e8695b'); pen(g, '#6b4a30', 1.6); poly(g, [782, 237, 783, 232]); g.stroke(); egg(g, 787, 233, 4, 2, '#76b46f');
    // Bags and a coat on their hooks.
    bar(g, 856, 176, 92, 7, '#a87443');
    [[874, '#e98572', '#d06a5a'], [930, '#8a9de0', '#7085cc']].forEach(([x, c, d]) => { pen(g, d, 3); g.beginPath(); g.arc(x, 192, 6, Math.PI, 0); g.stroke(); box(g, x - 16, 192, 32, 44, 10); g.fillStyle = c; g.fill(); box(g, x - 11, 212, 22, 18, 4); g.fillStyle = d; g.fill(); bar(g, x - 11, 218, 22, 2, '#fdf8ea'); });
    dot(g, 902, 184, 3, '#8f6237'); g.fillStyle = '#f1c566'; g.fill(new Path2D('M896 188q6-6 12 0l8 8 2 44-7 1-2-28v44h-14v-44l-2 28-7-1 2-44Z'));
  }
  // The long desk everything stands on. Somebody has been scratching in it.
  function desk(g) {
    bar(g, 0, 0, DESK, 44, '#d08a4b'); bar(g, 0, 0, DESK, 11, '#f0b273'); bar(g, 0, 2, DESK, 2, '#ffd2a0'); bar(g, 0, 11, DESK, 3, '#9c5f2e');
    pen(g, 'rgba(146,86,38,.45)', 1.4); g.stroke(new Path2D('M12 22q30-3 70 0t70-1M190 34q40 3 80-1t60 1M210 20q20 2 50 0M30 36q30-2 60 0'));
    pen(g, '#8d5226', 1.8); g.stroke(new Path2D('M112 34q-8-5-8-10 0-4 4-4 3 0 4 3 1-3 4-3 4 0 4 4 0 5-8 10ZM238 32l22-8-15 13-2-6ZM300 21l2 5h5l-4 3 2 6-5-4-5 4 2-6-4-3h5ZM46 24a5 5 0 1 0 .1 0M44 28v.5M48 28v.5M43.500 31q2.500 2 5 0'));
    [0, 180].forEach((x) => { bar(g, x, 0, 2, 44, INK); bar(g, x + 2, 0, 1.5, 44, 'rgba(255,255,255,.3)'); });
    bar(g, 0, 0, DESK, 2, INK);
  }

  /* ---------- The paper plane ---------- */
  // Drawn around the middle of its hit box, nose to the right. bend: how far the last tap pushed the wings down (0: flat).
  // hurt: it flew into something, and the nose is crumpled.
  function plane(g, bend, hurt) {
    const b = bend * 6, nose = hurt ? [14, 6] : [25, 2];
    const far = [...nose, ...(hurt ? [15, -3] : []), -12, -15 + b * 1.3, -19, -4], near = [...nose, -19, -4, -22, 9 + b], keel = [nose[0] - 6, nose[1] + 1, -16, 3, -9, 14 - b * 0.4];
    const parts = [[far, '#dde6f9'], [keel, '#aebde2'], [near, '#ffffff']];
    pen(g, INK, 4); parts.forEach(([p]) => { poly(g, p); g.closePath(); g.stroke(); });
    parts.forEach(([p, c]) => { poly(g, p); g.closePath(); g.fillStyle = c; g.fill(); });
    // It is a page from somebody's notebook: blue lines and a red one.
    g.save(); poly(g, near); g.closePath(); g.clip();
    pen(g, '#c3dbf9', 0.8); [0.36, 0.68].forEach((k) => { poly(g, [...nose, -19 - 3 * k, -4 + (13 + b) * k]); g.stroke(); });
    pen(g, '#ffaab6', 1); poly(g, [-12, -9, -15, 15]); g.stroke(); g.restore();
    pen(g, '#7f8fbd', 1); poly(g, [...nose, -19, -4]); g.stroke(); poly(g, [nose[0] - 6, nose[1] + 1, -21, 8.6 + b]); g.stroke();
  }

  /* ---------- The game ---------- */
  // What hangs down and what stands up at each gap, ten in a row and then again. Every fifth is a teacher, and the two take turns.
  const GAPS = [['wood', 'wood'], ['pink', 'pink'], ['letters', 'books'], ['red', 'red'], ['wood', 'teacher'], ['violet', 'violet'], ['wood', 'wood'], ['letters', 'books'], ['blue', 'blue'], ['wood', 'teacher']];
  const thing = (name, up, who) => piece(name + (name === 'teacher' ? who : ''), up, (g) => {
    if (RULERS[name]) ruler(g, name); else if (PENCILS[name]) pencil(g, name); else if (name === 'books') books(g); else if (name === 'letters') letters(g); else teacher(g, who);
  });

  const flappy = {
    W: 360, H: 480, BX: 90, GAP: 140, color: 'var(--gold)', title: 'Paper Plane', label: 'Score',
    tape: 1, // Runs can be recorded for Jurtu TV (see js/arcade.js). Raise the number when the rules or speeds change.
    intro: 'Tap to fly the paper plane up and steer it through the gaps. A bump or the desk ends the flight.',
    hint: '<kbd>Space</kbd> <kbd>↑</kbd>, click or tap to fly up. <kbd>P</kbd> to pause',
    reset() {
      this.by = this.H / 2 - 40; this.vy = -300; this.pipes = []; this.score = 0; this.t = 0; this.dist = 0;
      this.n = 0; this.wings = { bend: 0 }; this.yay = { k: 0 }; this.trail = []; this.steps = 0; this.hit = null;
    },
    flap() {
      this.vy = -400; flick();
      this.wings = { bend: 1 }; tween(this.wings, { bend: 0 }, 450, { ease: 'elastic' }); // The wings go down, then wobble back.
    },
    key(e, down) { if (down && !e.repeat && ['Space', 'ArrowUp', 'KeyW'].includes(e.code)) this.flap(); },
    press(down) { if (down) this.flap(); },
    update(dt) {
      this.t += dt; const sp = 150 + Math.min(this.score, 40) * 2; this.dist += sp * dt;
      this.vy = Math.min(this.vy + 1400 * dt, 600); this.by += this.vy * dt;
      const last = this.pipes[this.pipes.length - 1];
      if (!last || last.x < this.W - 190) this.pipes.push({ x: this.W + 20, gy: rand(70, this.H - 90 - this.GAP), passed: false, n: this.n++, star: 0 });
      for (const p of this.pipes) {
        p.x -= sp * dt;
        if (!p.passed && p.x + COL < this.BX) {
          p.passed = true; this.score++; setScore(this.score); pop(this.BX, this.by - 26, '+1', GOLD);
          // A gold star on what was just passed, and the class cheers. The teacher is not amused. (Looks only.)
          tween(p, { star: 1 }, 500, { ease: 'elastic' }); this.yay = { k: 1 }; tween(this.yay, { k: 0 }, 900);
          if (this.what(p)[1] === 'teacher') { pop(p.x + 26, p.gy + this.GAP - 12, 'HEY!', '#ff9b8a', 13); sfx.tone(240, 0.18, 'sawtooth', 0.035, 130); }
        }
      }
      this.pipes = this.pipes.filter((p) => p.x > -60);
      // The dashed line behind the plane.
      for (const d of this.trail) d.x -= sp * dt;
      const step = Math.floor(this.dist / 7);
      if (step !== this.steps) { const a = this.tilt(); this.steps = step; this.trail.push({ x: this.BX - 24 * Math.cos(a), y: this.by + 3 - 24 * Math.sin(a), on: step % 2 }); if (this.trail.length > 13) this.trail.shift(); }
      const r = 11;
      const end = (by) => {
        this.hit = by;
        over(this.score, (by === 'teacher' ? 'The teacher got your plane! ' : '') + 'You flew through ' + this.score + ' gap' + (this.score === 1 ? '' : 's') + '.');
      };
      if (this.by + r > this.H - 40 || this.by - r < 0) return end('room');
      for (const p of this.pipes) {
        if (this.BX + r > p.x && this.BX - r < p.x + COL && (this.by - r < p.gy || this.by + r > p.gy + this.GAP)) return end(this.what(p)[this.by - r < p.gy ? 0 : 1]);
      }
    },
    what: (p) => GAPS[p.n % GAPS.length],
    tilt() { return clamp(this.vy / 900, -0.5, 0.9); },
    draw() {
      const { W, H } = this, floor = H - 40, t = calm() ? 0 : this.t;
      // The wall far away moves slowly, the children a little faster, the desk as fast as everything on it.
      const back = cached('plane-wall', WALL, H, (g) => wall(g, H)), whole = (v) => Math.round(v * back.dpr) / back.dpr;
      put(back, -(this.dist * 0.25 % WALL), 0, W);
      for (let i = Math.floor(this.dist * 0.5 / KID) - 1, x; (x = i * KID - this.dist * 0.5 + 20) < W; i++) {
        const k = ((i % KIDS.length) + KIDS.length) % KIDS.length, hop = Math.abs(Math.sin(t * 9 + i * 1.9)) * 9 * this.yay.k + Math.sin(t * 2.4 + i * 2.1) * 1.2;
        put(cached('plane-kid' + k, 80, 100, (g) => kid(g, KIDS[k])), x, floor - 78 - hop);
      }
      for (const p of this.pipes) {
        const [top, low] = this.what(p), who = Math.floor(p.n / 5) % TEACHERS.length, x = whole(p.x - 4) + 4, y = whole(p.gy + this.GAP);
        put(thing(top, true), x - 4, p.gy - LONG);
        put(thing(low, false, who), x - 4, y);
        if (low === 'teacher') face(x, y, who, this.BX - x, this.by - y, t, this.hit === 'teacher' ? 2 : p.passed ? 1 : 0);
        else if (p.star > 0) star(x + 26, y + 32, 13 * p.star, GOLD);
      }
      put(cached('plane-desk', DESK, 44, desk), -(this.dist % DESK), floor, W);
      pen(ctx, '#ffffff', 2.4);
      this.trail.forEach((d, i) => { const e = this.trail[i + 1]; if (!d.on || !e) return; ctx.globalAlpha = 0.25 + 0.65 * i / this.trail.length; poly(ctx, [d.x, d.y, e.x, e.y]); ctx.stroke(); });
      ctx.globalAlpha = 1;
      // Before the first tap it hangs in the air and waits.
      const waits = !this.dist;
      ctx.save(); ctx.translate(this.BX, this.by + (waits && !calm() ? Math.sin(performance.now() / 320) * 4 : 0)); ctx.rotate(waits ? -0.12 : this.tilt());
      if (this.hit) star(12, 3, 24, GOLD, 9);
      plane(ctx, this.wings.bend, this.hit);
      ctx.restore();
    },
  };

  Arcade.register('flappy', flappy);
})();
