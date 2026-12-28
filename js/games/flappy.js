/* Jurtu Run (game id "flappy", so old scores, links and boards still work: it was Flappy first, then Sleigh Ride).
   Loaded on demand by js/arcade.js the first time the game is opened.
   The rules are the same as the old Flappy: tap to fly up, pass the gaps, a hit ends the flight.
   The look is simple on purpose: Jurtu, wooden posts, hills and a blue sky.
   The flight itself is always 360 wide and 480 high. On a phone held sideways the picture is wider and shows more of the way ahead,
   but the rules, the speeds and the random numbers stay the same, so old runs still play on Jurtu TV. */
(() => {
  const { ctx, rand, clamp, sfx, setScore, over, tween, pop, cached } = Arcade;

  const WHITE = '#ffffff', GOLD = '#ffd95a';
  const flapSound = () => sfx.tone(420, 0.1, 'triangle', 0.05, 640);

  const W = 360, H = 480, BX = 90, GAP = 140, NEXT = 211; // NEXT: how far it is from one gap to the next, give or take a pixel.
  // VW, VH: the size of the picture. VX: where the left side of the flight is in it.
  let VW = W, VH = H, VX = 0;
  const high = () => rand(70, H - 90 - GAP); // Where a gap starts.

  Arcade.register('flappy', {
    W, H, color: 'var(--lime)', title: 'Jurtu Run', label: 'Score',
    tape: 1, // Runs can be recorded for Jurtu TV (see js/arcade.js). Raise the number when the rules or speeds change.
    intro: 'Tap to fly Jurtu up and through the gaps. Touch a post or the ground and it is over.',
    hint: '<kbd>Space</kbd> <kbd>↑</kbd>, click or tap to fly up. <kbd>P</kbd> to pause',
    wide(r) { VH = r ? 460 : H; VW = r ? Math.round(VH * r) : W; VX = r ? Math.round(VW * 0.28) - BX : 0; this.W = VW; this.H = VH; },
    reset() {
      this.by = H / 2 - 40; this.vy = -300; this.pipes = []; this.score = 0; this.t = 0; this.dist = 0;
      this.sq = { x: 1, y: 1 }; this.wing = { k: 0 };
      // ahead: the next three gaps, which only a wide picture shows. gone: posts that left the flight on the left.
      this.ahead = [high(), high(), high()]; this.gone = [];
    },
    flap() {
      this.vy = -400; flapSound(); this.wing = { k: 1 }; tween(this.wing, { k: 0 }, 260);
      this.sq = { x: 0.92, y: 1.08 }; tween(this.sq, { x: 1, y: 1 }, 250);
    },
    key(e, down) { if (down && !e.repeat && ['Space', 'ArrowUp', 'KeyW'].includes(e.code)) this.flap(); },
    press(down) { if (down) this.flap(); },
    update(dt) {
      this.t += dt; const sp = 150 + Math.min(this.score, 40) * 2; this.dist += sp * dt;
      this.vy = Math.min(this.vy + 1400 * dt, 600); this.by += this.vy * dt;
      const last = this.pipes[this.pipes.length - 1];
      if (!last || last.x < W - 190) {
        // slip: a wide picture showed this post already, a pixel or two beside the place where it really comes in. That goes away on the way.
        this.pipes.push({ x: W + 20, gy: this.ahead.shift(), passed: false, slip: last ? last.x + last.slip + NEXT - W - 20 : 0 });
        this.ahead.push(high());
      }
      for (const p of this.gone) p.x -= sp * dt;
      for (const p of this.pipes) {
        p.x -= sp * dt; p.slip *= 1 - 4 * dt;
        if (!p.passed && p.x + 52 < BX) {
          p.passed = true; this.score++; setScore(this.score); pop(VX + BX, this.by - 26, '+1', GOLD);
        }
      }
      while (this.pipes.length && this.pipes[0].x <= -60) this.gone.push(this.pipes.shift());
      while (this.gone.length && this.gone[0].x < -VX - 80) this.gone.shift();
      const r = 11;
      const end = () => over(this.score, 'You flew through ' + this.score + ' gap' + (this.score === 1 ? '' : 's') + '.');
      if (this.by + r > H - 40 || this.by - r < 0) return end();
      for (const p of this.pipes) {
        if (BX + r > p.x && BX - r < p.x + 52 && (this.by - r < p.gy || this.by + r > p.gy + GAP)) return end();
      }
    },
    // Blue sky and a sun.
    sky() {
      const w = VW, h = VH;
      return cached('jurtu-sky' + w, w, h, (g) => {
        g.fillStyle = '#7fd0f5'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#fff0a8'; g.beginPath(); g.arc(w - 70, 76, 28, 0, Math.PI * 2); g.fill();
      });
    },
    // Three clouds and a row of hills. They repeat, and pass by slower than the posts.
    clouds() {
      const span = 480, off = -((this.dist * 0.12) % span);
      const strip = cached('jurtu-clouds', span, 200, (g) => {
        g.fillStyle = WHITE;
        for (const [x, y] of [[40, 70], [210, 130], [360, 50]]) { g.fillRect(x, y, 76, 16); g.fillRect(x + 14, y - 12, 44, 12); }
      });
      for (let x = off; x < VW; x += span) ctx.drawImage(strip, x, 0, span, 200);
    },
    hills() {
      const span = 480, off = -((this.dist * 0.25) % span);
      const strip = cached('jurtu-hills', span, 110, (g) => {
        g.fillStyle = '#5db8a0'; g.beginPath(); g.moveTo(0, 110);
        for (let x = 0; x <= span; x += 10) g.lineTo(x, 55 + Math.sin(x / span * Math.PI * 4) * 28);
        g.lineTo(span, 110); g.fill();
      });
      for (let x = off; x < VW; x += span) ctx.drawImage(strip, x, H - 150, span, 110);
    },
    // A plain wooden post. cap: where its end is.
    post(x, y, h, cap) {
      ctx.fillStyle = '#e08a4a'; ctx.fillRect(x, y, 52, h);
      ctx.fillStyle = '#c26f35'; ctx.fillRect(x + 40, y, 12, h);
      ctx.fillStyle = '#f3a765'; ctx.fillRect(x - 4, cap, 60, 16);
      ctx.fillStyle = '#c26f35'; ctx.fillRect(x + 44, cap, 12, 16);
    },
    // Jurtu as on the icon of the site, 24 squares wide and 18 high. His arms go down at every tap.
    jurtu() {
      const box = (c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect((x - 12) * 1.75, (y - 9) * 1.75, w * 1.75, h * 1.75); };
      const green = '#b8e65c', dark = '#93c043', ink = '#0b1026', arm = this.wing.k > 0.15 ? 9 : 3;
      box(dark, -4, arm, 5, 3); box(dark, 23, arm, 5, 3);
      box(dark, 0, 12, 4, 6); box(dark, 20, 12, 4, 6);
      box(green, 2, 0, 20, 12); box(green, 0, 6, 24, 6);
      box(dark, 2, 11, 20, 1);
      for (const x of [7, 15]) { box(ink, x, 3, 4, 4); box(WHITE, x + 1, 4, 1, 1); }
      box(ink, 10, 8, 1, 1); box(ink, 15, 8, 1, 1); box(ink, 11, 9, 4, 1);
    },
    draw() {
      ctx.drawImage(this.sky(), 0, 0, VW, VH);
      this.clouds(); this.hills();
      const posts = (x, gy) => {
        if (VX + x > VW + 4) return;
        const top = gy + GAP;
        this.post(VX + x, 0, gy, gy - 16);
        this.post(VX + x, top, H - 40 - top, top);
      };
      for (const p of this.gone) posts(p.x, p.gy);
      for (const p of this.pipes) posts(p.x + p.slip, p.gy);
      if (VW > W) { const p = this.pipes[this.pipes.length - 1]; let x = p ? p.x + p.slip : W + 20 - NEXT; for (const gy of this.ahead) posts(x += NEXT, gy); }
      ctx.fillStyle = '#d9b26a'; ctx.fillRect(0, H - 40, VW, 40);
      ctx.fillStyle = '#4f9e57'; ctx.fillRect(0, H - 40, VW, 10);
      ctx.fillStyle = '#c79d55'; for (let x = -(this.dist % 24); x < VW; x += 24) ctx.fillRect(x, H - 20, 12, 3);
      ctx.save(); ctx.translate(VX + BX, this.by); ctx.rotate(clamp(this.vy / 1400, -0.25, 0.4)); ctx.scale(this.sq.x, this.sq.y);
      this.jurtu();
      ctx.restore();
    },
  });
})();
