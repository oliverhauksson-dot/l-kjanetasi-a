/* The boxes in "Why the computer lets you win" (stories/computer-players.html).
   Pong: the field, the ball and the paddle are the ones of js/games/pong.js. Pool: the shaky hands are the noise of LEVELS in
   js/games/pool.js, and FORGIVES was measured with the physics of that file. If those numbers change, change them here too. */
Story.story('computer-players', (el) => {
  const { C, clamp, num, stage, slider, picks, text, dot, line } = Story;

  /* ---------- Pong with two kinds of brain ---------- */
  const W = 560, H = 360, PH = 64, FROM = 37, TO = W - 37; // The ball starts where your paddle would hit it, and is caught at TO.
  let brain = 'follow', shot = null, run = null, wait = 0, caught = 0, missed = 0;
  const ball = slider(el('ball'), (v) => num(v), () => { clear(); }), paddle = slider(el('paddle'), (v) => num(v), () => { clear(); });
  const HELLO = el('score').textContent;
  // Where a ball that flies straight ends up when the walls fold its way back: the sum the second brain does.
  function lands(y, vy, t) {
    const lo = 5, span = H - 10;
    let v = (y + vy * t - lo) % (2 * span); if (v < 0) v += 2 * span;
    return lo + (v > span ? 2 * span - v : v);
  }
  function fire() {
    const a = Math.random() * 2 - 1, y = FROM + Math.random() * (H - 2 * FROM), v = ball.value;
    const s = { x: FROM, y, vx: v * Math.cos(a), vy: v * Math.sin(a), cy: (H - PH) / 2, way: [[FROM, y]], done: 0 };
    s.goal = lands(y, s.vy, (TO - FROM) / s.vx);
    return s;
  }
  function move(s, dt) {
    if (s.done) return;
    const most = paddle.value * dt, aim = (brain === 'follow' ? s.y : s.goal) - PH / 2;
    s.cy = clamp(s.cy + clamp(aim - s.cy, -most, most), 0, H - PH);
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (s.y < 5) { s.y = 5; s.vy = Math.abs(s.vy); s.way.push([s.x, s.y]); }
    if (s.y > H - 5) { s.y = H - 5; s.vy = -Math.abs(s.vy); s.way.push([s.x, s.y]); }
    if (s.x + 5 >= W - 32) { s.way.push([s.x, s.y]); s.done = s.y > s.cy - 5 && s.y < s.cy + PH + 5 ? 1 : -1; }
  }
  const pong = stage(el('pong'), H / W, (g, w) => {
    g.scale(w / W, w / W);
    const px = W / w; // One screen pixel, in the units of the field.
    g.fillStyle = 'rgba(126, 170, 255, .14)'; for (let y = 6; y < H; y += 22) g.fillRect(W / 2 - 2, y, 4, 12);
    if (run) for (const lost of [false, true]) for (const s of run) if (s.done < 0 === lost) line(g, s.way.concat(s.done ? [] : [[s.x, s.y]]), lost ? 'rgba(255, 123, 139, .6)' : 'rgba(127, 178, 255, .28)', 1.2 * Math.max(1, px * 0.8));
    if (run) for (const s of run) if (s.done) dot(g, TO + 6, s.y, 3 * Math.max(1, px * 0.8), s.done > 0 ? C.cyan : C.red);
    g.fillStyle = '#26345f'; g.fillRect(14, FROM - 20, 14, H - 2 * FROM + 40); // The machine that fires.
    if (shot && !run) {
      if (brain === 'works') { line(g, [[shot.x, shot.y], ...ahead(shot)], 'rgba(243, 207, 124, .6)', 1.6 * px, [6, 7]); g.strokeStyle = C.gold; g.lineWidth = 2 * px; g.beginPath(); g.arc(TO, shot.goal, 9, 0, 7); g.stroke(); }
      else if (!shot.done) line(g, [[shot.x + 10, shot.y], [W - 36, shot.y]], 'rgba(243, 207, 124, .5)', 1.6 * px, [3, 8]);
      g.fillStyle = shot.done < 0 ? C.red : C.gold; g.fillRect(W - 32, shot.cy, 12, PH);
      g.fillStyle = C.ink; g.fillRect(shot.x - 5, shot.y - 5, 10, 10);
    }
    const big = Math.max(14, 12 * px);
    g.fillStyle = 'rgba(7, 11, 27, .86)'; g.beginPath(); g.roundRect(W / 2 - big * 7.4, 22, big * 14.8, big * 1.9, big * 0.6); g.fill();
    text(g, 'caught ' + num(caught), W / 2 - 14, 22 + big, { size: big, weight: 600, align: 'right', color: C.cyan });
    text(g, 'missed ' + num(missed), W / 2 + 14, 22 + big, { size: big, weight: 600, color: C.red });
  });
  // The rest of the ball's way, for the picture of what the second brain sees.
  function ahead(s) {
    const pts = []; let { x, y, vx, vy } = s;
    for (let i = 0; i < 9 && x < TO; i++) {
      const t = Math.min((TO - x) / vx, vy > 0 ? (H - 5 - y) / vy : vy < 0 ? (5 - y) / vy : 9);
      x += vx * t; y += vy * t; vy = -vy; pts.push([x, y]);
      if (t <= 0) break;
    }
    return pts;
  }
  const paddleName = () => (brain === 'follow' ? 'The paddle that follows' : 'The paddle that works it out');
  function clear() { run = null; caught = missed = 0; shot = null; wait = 0; el('score').innerHTML = HELLO; pong.play(one); pong.draw(); }
  function one(dt) {
    if (!shot) shot = fire();
    if (shot.done) {
      if (!wait) { shot.done > 0 ? caught++ : missed++; }
      wait += dt; if (shot.done < 0) shot.x += shot.vx * dt;
      if (wait > 0.7) { shot = null; wait = 0; }
      return;
    }
    for (let i = 0; i < 4; i++) move(shot, dt / 4);
  }
  el('hundred').addEventListener('click', () => {
    caught = missed = 0; shot = null; wait = 0;
    run = Array.from({ length: 100 }, fire);
    pong.play((dt) => {
      let going = false;
      for (const s of run) if (!s.done) { for (let i = 0; i < 8 && !s.done; i++) move(s, dt / 4); if (!s.done) going = true; else s.done > 0 ? caught++ : missed++; }
      if (going) return;
      el('score').innerHTML = `${paddleName()} caught <b>${caught} of 100</b>. The red lines are the balls it missed.`;
      return false;
    });
  });
  picks(el('brain'), (v) => { brain = v; clear(); });
  pong.play(one);

  /* ---------- Pool: the same shot a hundred times ---------- */
  const R = 0.028575, D1 = 0.7, D2 = 0.6, FORGIVES = 0.36, LEVELS = [['Easy', 0.045], ['Medium', 0.011], ['Hard', 0.0035]]; // The noise is in radians.
  let shots = [], shown = 0;
  function aim(level) {
    shots = Array.from({ length: 100 }, () => {
      const e = (Math.random() + Math.random() - 1) * LEVELS[level][1], side = D1 * Math.sin(e); // How far beside the middle the white arrives.
      return { e, side, out: Math.asin(clamp(side / (2 * R), -1, 1)) - e, inn: Math.abs(e) * 180 / Math.PI <= FORGIVES };
    });
    shown = 0; el('pots').textContent = '';
    pool.play((dt) => {
      shown = Math.min(100, shown + dt * 70);
      if (shown < 100) return;
      const n = shots.filter((s) => s.inn).length;
      el('pots').innerHTML = `${LEVELS[level][0]} pots <b>${n} of 100</b>. The gold lines are the red ball on its way into the pocket.`;
      return false;
    });
  }
  // The shot lies flat: the white on the left, the pocket on the right. Lengths in metres.
  const pool = stage(el('pool'), (w) => (w < 520 ? 0.6 : 0.42), (g, w, h) => {
    const s = w / 1.62, x0 = 0.13 * s, y0 = h / 2, X = (m) => x0 + m * s, Y = (m) => y0 + m * s;
    const now = shots.slice(0, Math.floor(shown));
    g.fillStyle = '#0c3f4a'; g.fillRect(0, 0, w, h);
    for (const p of now) line(g, [[X(0), Y(0)], [X(D1 - 2 * R * Math.cos(p.out)), Y(-2 * R * Math.sin(p.out))]], 'rgba(255, 255, 255, .16)', 1);
    for (const p of now) if (!p.inn) line(g, [[X(D1), Y(0)], [X(D1 + 1.4 * Math.cos(p.out)), Y(1.4 * Math.sin(p.out))]], 'rgba(255, 123, 139, .55)', 1.1);
    // The corner of the table lies on top of the lines, turned so that the shot runs along the picture.
    g.save(); g.translate(X(D1 + D2), Y(0)); g.rotate(Math.PI / 4);
    const m = 0.062 * s;
    g.fillStyle = '#0a2f38'; g.fillRect(m * 0.7, -m, m * 0.3, 4 * h); g.fillRect(-3 * w, -m, 3 * w + m, m * 0.3);
    g.fillStyle = '#5b3a22'; g.fillRect(m, -4 * h, 3 * w, 8 * h); g.fillRect(-3 * w, -4 * h - m, 6 * w, 4 * h);
    g.restore();
    dot(g, X(D1 + D2 + 0.055), Y(0), 0.066 * s, '#04060d');
    for (const p of now) if (p.inn) line(g, [[X(D1), Y(0)], [X(D1 + (D2 + 0.04) * Math.cos(p.out)), Y((D2 + 0.04) * Math.sin(p.out))]], 'rgba(243, 207, 124, .85)', 1.5);
    dot(g, X(0), Y(0), Math.max(6, R * s), '#f7f5ee'); dot(g, X(D1), Y(0), Math.max(6, R * s), '#e2404f');
    const size = w < 520 ? 12 : 13;
    text(g, '70 cm', X(D1 / 2), h - 16, { size, align: 'center', color: 'rgba(255, 255, 255, .72)' }); text(g, '60 cm', X(D1 + D2 / 2), h - 16, { size, align: 'center', color: 'rgba(255, 255, 255, .72)' });
  });
  picks(el('level'), (v) => aim(Number(v)));
  aim(0);
});
