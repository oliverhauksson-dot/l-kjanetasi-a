/* Snake. Loaded on demand by js/arcade.js the first time the game is opened. */
(() => {
  const { ctx, C, cached, setScore, over, tween, pop, font } = Arcade;

  const N = 20;
  const CHAMP = ' is world champion in Snake'; // The champion's name goes in front.
  // Phones and tablets steer with a swipe anywhere on the screen (js/arcade.js). Until 2026-12-13 they also had four
  // arrow buttons under the board (oliver: "remove the joystick in snake"). Runs played on a phone before that can
  // have taps on those buttons, so a copy that plays a phone's run back on Jurtu TV (Arcade.replay) still has them,
  // in the same spots, out of sight under the board: old runs play back move for move.
  // Arcade.touch says whether this is a touch screen (and, for a run played back on Jurtu TV, whether the run's was).
  const TOUCH = Arcade.touch;
  const PAD = TOUCH && Arcade.replay ? 172 : 0;
  const BW = 76, BH = 52, CX = 220, TOP = 446;
  const BUTTONS = [
    { x: CX - BW / 2, y: TOP, dx: 0, dy: -1 },
    { x: CX - BW / 2 - BW - 6, y: TOP + BH + 4, dx: -1, dy: 0 },
    { x: CX + BW / 2 + 6, y: TOP + BH + 4, dx: 1, dy: 0 },
    { x: CX - BW / 2, y: TOP + 2 * (BH + 4), dx: 0, dy: 1 },
  ];
  // The snake's colours: head, and the two of its body. A ghost (js/ghost.js) is the same snake in pale moonlight.
  const SKIN = Arcade.ghost ? ['#ffffff', '#c3d5ff', '#93afee'] : ['#e3ff9e', C.lime, '#a3d24c'];
  const snake = {
    W: 440, H: 440 + PAD, color: 'var(--lime)', title: 'Snake', label: 'Score',
    tape: 1, tvH: 440, // Runs can be recorded for Jurtu TV (see js/arcade.js), which shows the board without the arrow buttons.
    ghost: true, // Those runs can be raced: one plays on a small board next to this one (js/ghost.js).
    intro: 'Eat the fruit to grow. Hitting a wall or yourself ends the run.',
    hint: '<kbd>←</kbd><kbd>↑</kbd><kbd>→</kbd><kbd>↓</kbd> or <kbd>WASD</kbd> to steer, swipe on a phone, <kbd>P</kbd> to pause',
    reset() {
      this.body = [{ x: 9, y: 10 }, { x: 8, y: 10 }, { x: 7, y: 10 }];
      this.dir = { x: 1, y: 0 }; this.queue = []; this.score = 0; this.acc = 0; this.step = 0.13; this.t = 0;
      this.waiting = true; // The snake stays still until the first key, swipe or tap, so it can't hit the wall before you've looked.
      this.food = this.place();
      this.wave = { p: 9 }; this.grow = { s: 1 }; // Looks only: a bulge that runs down the body after eating, and the new fruit growing in.
    },
    place() {
      let p;
      do { p = { x: Math.floor(Math.random() * N), y: Math.floor(Math.random() * N) }; }
      while (this.body.some((s) => s.x === p.x && s.y === p.y));
      return p;
    },
    turn(dx, dy) {
      this.waiting = false;
      const last = this.queue.length ? this.queue[this.queue.length - 1] : this.dir;
      if ((last.x === -dx && last.y === -dy) || (last.x === dx && last.y === dy)) return;
      if (this.queue.length < 3) this.queue.push({ x: dx, y: dy });
    },
    key(e, down) {
      if (!down) return;
      const m = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }[e.code];
      if (m) this.turn(m[0], m[1]);
      else if (e.code === 'Space' || e.code === 'Enter') this.waiting = false;
    },
    tap() { this.waiting = false; },
    // A finger landing on an arrow button turns right away (not when it lifts), so quick turns aren't late.
    press(down) { this.armed = down; },
    point(p) {
      if (!this.armed || !PAD) return;
      this.armed = false;
      const b = BUTTONS.find((q) => p.x >= q.x - 4 && p.x <= q.x + BW + 4 && p.y >= q.y - 2 && p.y <= q.y + BH + 2);
      if (b) { this.turn(b.dx, b.dy); b.lit = 1; }
    },
    swipe(dx, dy) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) { this.waiting = false; return; }
      if (Math.abs(dx) > Math.abs(dy)) this.turn(Math.sign(dx), 0); else this.turn(0, Math.sign(dy));
    },
    update(dt) {
      this.t += dt;
      if (this.waiting) return;
      this.acc += dt;
      while (this.acc >= this.step) {
        this.acc -= this.step;
        if (this.queue.length) this.dir = this.queue.shift();
        const h = this.body[0], n = { x: h.x + this.dir.x, y: h.y + this.dir.y };
        const eat = n.x === this.food.x && n.y === this.food.y;
        const hitsSelf = this.body.some((s, i) => (eat || i < this.body.length - 1) && s.x === n.x && s.y === n.y);
        if (n.x < 0 || n.y < 0 || n.x >= N || n.y >= N || hitsSelf) return over(this.score);
        this.body.unshift(n);
        if (eat) {
          this.score++; setScore(this.score);
          pop(n.x * this.W / N + this.W / N / 2, n.y * this.W / N, '+1', C.amber);
          this.wave = { p: 0 }; tween(this.wave, { p: 1 }, 420, { ease: 'linear' });
          if (this.body.length >= N * N) return over(this.score, 'You filled the whole board!');
          this.food = this.place(); this.step = Math.max(0.06, this.step - 0.003);
          this.grow = { s: 0 }; tween(this.grow, { s: 1 }, 320, { ease: 'back' });
        } else this.body.pop();
      }
    },
    draw() {
      const s = this.W / N;
      ctx.drawImage(cached('snake-board', this.W, this.W, (g) => {
        g.fillStyle = C.bg; g.fillRect(0, 0, this.W, this.W);
        g.fillStyle = '#151024';
        for (let y = 0; y < N; y++) for (let x = (y % 2); x < N; x += 2) g.fillRect(x * s, y * s, s, s);
      }), 0, 0, this.W, this.W);
      if (PAD) this.drawPad();
      const pulse = 2 + Math.sin(this.t * 8) * 1.5, fs = (s - 10 + pulse) * this.grow.s;
      ctx.fillStyle = C.amber; ctx.fillRect(this.food.x * s + s / 2 - fs / 2, this.food.y * s + s / 2 - fs / 2, fs, fs);
      if (this.grow.s > 0.6) { ctx.fillStyle = '#7a3b8a'; ctx.fillRect(this.food.x * s + s / 2 - 1, this.food.y * s + 1, 3, 4); }
      const front = this.wave.p * this.body.length;
      this.body.forEach((p, i) => {
        const bulge = 3 * Math.max(0, 1 - Math.abs(i - front) / 1.5);
        ctx.fillStyle = i === 0 ? SKIN[0] : SKIN[1 + (i + 1) % 2];
        ctx.fillRect(p.x * s + 1 - bulge, p.y * s + 1 - bulge, s - 2 + bulge * 2, s - 2 + bulge * 2);
      });
      const h = this.body[0], d = this.dir;
      ctx.fillStyle = C.bg;
      const cx = h.x * s + s / 2 + d.x * 4, cy = h.y * s + s / 2 + d.y * 4;
      ctx.fillRect(cx - d.y * 5 - 2, cy - d.x * 5 - 2, 4, 4);
      ctx.fillRect(cx + d.y * 5 - 2, cy + d.x * 5 - 2, 4, 4);
      if (this.waiting && Math.sin(this.t * 4) > -0.6) {
        ctx.save(); ctx.font = font(12); ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = C.bg; ctx.fillStyle = C.ink;
        const msg = TOUCH ? 'SWIPE TO START' : 'PRESS AN ARROW TO START';
        ctx.strokeText(msg, this.W / 2, this.W * 0.7); ctx.fillText(msg, this.W / 2, this.W * 0.7); ctx.restore();
      }
      if (this.waiting) this.drawChamp();
    },
    // The world champion's line, with a small crown above it: "OLIVER is world champion in Snake". The champion is whoever
    // is number 1 on Snake's all-time top 10 right now (js/crown.js keeps track), so the line changes by itself when
    // someone takes the crown. Shown while the snake waits for the first move. Until a name is known nothing is drawn.
    drawChamp() {
      const who = typeof Arcade.champ === 'function' ? Arcade.champ('snake') : null;
      if (!who) return;
      const mx = this.W / 2, y = this.W * 0.26, u = 4, text = who.name + CHAMP;
      ctx.save();
      if (who.since) ctx.globalAlpha = Math.max(0, Math.min(1, (performance.now() - who.since) / 350)); // A name that just came in fades in.
      ctx.fillStyle = C.bg; ctx.fillRect(mx - 14 - 3, y - 40 - 3, 28 + 6, 16 + 6);
      ctx.fillStyle = C.amber;
      // The crown: a base, three points and two steps. The pieces overlap, so no hairline shows between them.
      ctx.fillRect(mx - 14, y - 32, 28, 8);
      for (const x of [-14, -2, 10]) ctx.fillRect(mx + x, y - 40, u, 12);
      ctx.fillRect(mx - 12, y - 36, 6, 8); ctx.fillRect(mx + 6, y - 36, 6, 8);
      // Names are up to 12 letters. With a long one the line is wider than the board, so it gets smaller letters.
      ctx.font = font(12); ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = C.bg;
      if (ctx.measureText(text).width > this.W - 24) ctx.font = font(10);
      ctx.strokeText(text, mx, y); ctx.fillText(text, mx, y);
      // Under it, the score to beat.
      const sub = who.you ? 'THAT IS YOU! YOUR RECORD: ' + who.score : 'BEAT ' + who.score + ' TO TAKE THE CROWN';
      ctx.font = font(9); ctx.lineWidth = 3; ctx.strokeText(sub, mx, y + 22); ctx.fillStyle = C.muted; ctx.fillText(sub, mx, y + 22);
      ctx.restore();
    },
    drawPad() {
      // See-through round arrows on the dark under the board. Where a finger hits is the same as before (BUTTONS),
      // so runs recorded on Jurtu TV still play back move for move.
      ctx.fillStyle = '#0a0812'; ctx.fillRect(0, this.W, this.W, PAD);
      ctx.fillStyle = 'rgba(184, 230, 92, 0.18)'; ctx.fillRect(0, this.W, this.W, 1);
      for (const b of BUTTONS) {
        const lit = b.lit || 0; if (lit > 0) b.lit = Math.max(0, lit - 0.08);
        const mx = b.x + BW / 2, my = b.y + BH / 2, rr = 27;
        ctx.beginPath(); ctx.arc(mx, my, rr, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.05 + 0.3 * lit) + ')'; ctx.fill();
        ctx.strokeStyle = 'rgba(184, 230, 92, ' + (0.32 + 0.6 * lit) + ')'; ctx.lineWidth = 2; ctx.stroke();
        // The arrow: a soft chevron pointing the way the button turns.
        const r = 9, px = -b.dy, py = b.dx; // px, py: across the arrow.
        ctx.strokeStyle = 'rgba(244, 236, 220, ' + (0.62 + 0.38 * lit) + ')'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(mx - b.dx * r * 0.45 + px * r, my - b.dy * r * 0.45 + py * r);
        ctx.lineTo(mx + b.dx * r * 0.55, my + b.dy * r * 0.55);
        ctx.lineTo(mx - b.dx * r * 0.45 - px * r, my - b.dy * r * 0.45 - py * r);
        ctx.stroke();
        ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
      }
    },
  };

  if (!PAD) { delete snake.press; delete snake.point; } // No arrow buttons: taps on the board are not buttons.
  Arcade.register('snake', snake);
})();
