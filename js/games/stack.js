/* Stack Tower. Loaded on demand by js/arcade.js the first time the game is opened.
   A block slides back and forth above the tower. Tap to drop it: the part that hangs over the edge is cut off
   and falls, so the tower gets narrower. Drop it right on top (a "perfect") and nothing is cut; three perfects
   in a row make the block a little wider again. Miss the tower completely and the game is over.
   The rules and speeds are the same as before the 2026-12 polish, so old leaderboard scores stay fair.
   Everything else here only changes how it looks: the city below, the sky that turns to space, the best-height
   line, sparks and rings on perfects, and the camera pulling back to show the whole tower at the end. */
(() => {
  const { ctx, C, clamp, font, sfx, store, setScore, over, tween, pop, shake, banner, calm, cached, lag } = Arcade;

  const W = 360, H = 560, BH = 24; // BH: block height.
  const D = 18, DX = 13; // How far the top face reaches up (D) and to the right (DX): the block's depth.
  const START_W = 180, BASE_Y = H - 76, PERFECT = 5, GROW = 10;
  const HOVER = 10; // The sliding block floats this far above the tower, and drops onto it.
  const MIN_W = 2; // A drop that would leave a sliver thinner than this counts as a miss. A hair-thin block was almost invisible.
  const BASE_X = Math.round((W - START_W - DX) / 2); // The tower stands in the middle, depth included.
  const GROUND = BASE_Y + BH; // Where the base block stands.
  // What shows of that world: all of it, or on a phone held sideways (see wide()) less of the height, bigger, and more of the city at both sides.
  // VX, VY: where the world's top left corner is in the picture. FLOORS: so many show under the sliding block before the camera goes up.
  let VW = W, VH = H, VX = 0, VY = 0, FLOORS = 9;
  const hue = (i) => (205 + i * 9) % 360;
  const color = (i, light, sat = 72) => 'hsl(' + hue(i) + ',' + sat + '%,' + (56 + light) + '%)';
  // Effects use their own random numbers, so they never touch Math.random (a Daily Challenge swaps that one out).
  let seed = (Date.now() % 2147483647) || 1;
  const fx = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const fxr = (a, b) => a + fx() * (b - a);

  // The city at the foot of the tower: two rows of buildings, painted once (same buildings every time).
  function city(far) {
    return cached('stack-city-' + (far ? 1 : 0), VW, 190, (g) => {
      let s = far ? 7 : 3;
      const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      g.fillStyle = far ? '#172452' : '#0f1838';
      for (let x = -10; x < VW + 10;) {
        const w = 18 + r() * (far ? 30 : 36), h = (far ? 70 : 34) + r() * (far ? 110 : 80);
        g.fillRect(x, 190 - h, w, h); // No gaps between buildings, or the sky would show through as thin lines.
        g.fillStyle = far ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.05)'; g.fillRect(x, 190 - h, 2, h);
        g.fillStyle = far ? '#172452' : '#0f1838';
        if (!far && r() < 0.35) g.fillRect(x + w / 2 - 2, 190 - h - 10, 3, 10); // an aerial
        g.fillStyle = far ? 'rgba(255,214,140,.22)' : 'rgba(255,214,140,.5)';
        for (let wy = 190 - h + 6; wy < 186; wy += 9) for (let wx = x + 4; wx < x + w - 6; wx += 7) if (r() < 0.28) g.fillRect(wx, wy, 3, 4);
        g.fillStyle = far ? '#172452' : '#0f1838';
        x += w;
      }
    });
  }

  const stack = {
    W, H, color: 'var(--cyan)', title: 'Stack Tower', label: 'Height',
    intro: 'Tap to drop each block on the tower. Whatever hangs over the edge gets cut off. Line them up perfectly to keep them wide.',
    hint: '<kbd>Space</kbd>, click or tap to drop the block. <kbd>P</kbd> to pause',
    wide(r) {
      VH = r ? 320 : H; VW = r ? Math.round(VH * r) : W; FLOORS = r ? 5 : 9;
      VX = (VW - W) / 2; VY = r ? VH - 30 - GROUND : 0;
      this.W = VW; this.H = VH;
      if (this.blocks) this.cam = this.high();
    },
    high() { return Math.max(0, (this.blocks.length - FLOORS) * BH); }, // Where the camera wants to be.
    reset() {
      this.blocks = [{ x: BASE_X, w: START_W, i: 0, sy: 1, flash: 0, oy: 0 }];
      this.bits = []; this.sparks = []; this.rings = [];
      this.score = 0; this.combo = 0; this.bestCombo = 0; this.perfects = 0;
      this.cam = 0; this.dead = 0; this.end = 0; this.t = 0;
      this.comboS = { s: 1 };
      this.best = store.get('stack') || 0; this.passed = false;
      this.next(-1);
    },
    // A new block comes in from the left or the right side.
    next(dir) {
      const top = this.blocks[this.blocks.length - 1], n = this.blocks.length;
      this.cur = { x: dir > 0 ? -top.w * 0.6 : W - top.w * 0.4, w: top.w, i: n, dir, sp: Math.min(150 + n * 6, 470) };
    },
    // Moves the sliding block on by dt seconds, turning round at the sides.
    slide(c, dt) {
      c.x += c.dir * c.sp * dt;
      const lo = -c.w * 0.6, hi = W - c.w * 0.4;
      if (c.x < lo) { c.x = lo; c.dir = 1; } else if (c.x > hi) { c.x = hi; c.dir = -1; }
    },
    key(e, down) { if (down && !e.repeat && ['Space', 'ArrowDown', 'Enter'].includes(e.code)) this.drop(); },
    press(down) { if (down) this.drop(); },
    drop() {
      if (this.dead || !this.cur) return;
      if (!this.score && this.t < 0.35) return; // The second half of a double click on Play again: it used to end the new game at once.
      const c = this.cur, top = this.blocks[this.blocks.length - 1];
      // The block moved on since the last frame was drawn. Drop it where it is at the moment of the tap,
      // not where it was a frame ago: on a fast tower that was up to 15 pixels off, so a perfect was partly luck.
      // lag() is the time since that frame. The shell measures it, so a recorded run (Jurtu TV) drops the same way.
      this.slide(c, clamp(lag(), 0, 1 / 30));
      const y = this.rowY(c.i);
      const left = Math.max(c.x, top.x), right = Math.min(c.x + c.w, top.x + top.w);
      if (right - left < MIN_W) {
        // Missed: the whole block tumbles down.
        this.bits.push({ x: c.x, y: y - HOVER, w: c.w, i: c.i, vx: c.dir * 60, vy: 0, r: 0, vr: c.dir * 2 });
        this.cur = null; this.combo = 0; sfx.lose(); shake(6, 300);
        this.dead = this.score >= 8 && !calm() ? 2.1 : 1; // A tall tower gets a moment to be admired (see draw).
        this.end = 0;
        return;
      }
      let b;
      const cx = (x, w) => x + (w + DX) / 2;
      if (Math.abs(c.x - top.x) <= PERFECT) {
        this.combo++; this.perfects++; this.bestCombo = Math.max(this.bestCombo, this.combo);
        b = { x: top.x, w: top.w, i: c.i, sy: 1, flash: 1, oy: 0 };
        let grew = 0;
        if (this.combo >= 3) { grew = Math.min(GROW, START_W - b.w); b.w += grew; b.x -= clamp(b.x + b.w / 2 - (BASE_X + START_W / 2), 0, grew); } // It grows back towards the middle, so a very tall tower can't wander off the screen.
        tween(b, { flash: 0 }, 450, { ease: 'out' });
        sfx.tone(520 + Math.min(this.combo, 12) * 60, 0.12, 'triangle', 0.06);
        this.rings.push({ x: b.x, w: b.w, y, t: 0 });
        for (let k = 0; k < 16; k++) {
          const along = fx();
          this.sparks.push({ x: b.x + along * (b.w + DX), y: y - D * fx(), vx: fxr(-50, 50), vy: fxr(-160, -60), g: 260,
            life: fxr(0.5, 0.9), age: 0, c: k % 3 ? '#fff6c8' : color(c.i, 24), s: k % 4 ? 2 : 3 });
        }
        // + cam: floating text is drawn on the screen, not in the tower's world.
        pop(VX + cx(b.x, b.w), VY + y - D - 14 + this.cam, 'PERFECT', '#fff6c8', 10);
        if (grew > 0) pop(VX + cx(b.x, b.w), VY + y - D - 34 + this.cam, '+WIDER', C.lime, 8);
        if (this.combo >= 2) { this.comboS = { s: 1.8 }; tween(this.comboS, { s: 1 }, 500, { ease: 'elastic' }); }
      } else {
        this.combo = 0;
        b = { x: left, w: right - left, i: c.i, sy: 1, flash: 0, oy: 0 };
        // The piece that hung over falls away, with a puff of chips where it was cut.
        const side = c.x < top.x ? -1 : 1, cutX = side < 0 ? c.x : right, cutW = c.w - b.w;
        this.bits.push({ x: cutX, y, w: cutW, i: c.i, vx: side * 50, vy: -40, r: 0, vr: side * 2.5 });
        const edge = side < 0 ? left : right;
        for (let k = 0; k < 7; k++) {
          this.sparks.push({ x: edge, y: y + fx() * BH, vx: side * fxr(20, 90), vy: fxr(-90, 10), g: 700,
            life: fxr(0.35, 0.6), age: 0, c: color(c.i, k % 2 ? 10 : -10), s: 3 });
        }
        sfx.hit();
      }
      // It drops the last few pixels, then squashes a little as it lands.
      b.oy = -HOVER; tween(b, { oy: 0 }, 70, { ease: 'in', done: () => { b.sy = 0.7; tween(b, { sy: 1 }, 380, { ease: 'elastic' }); } });
      this.blocks.push(b);
      this.score++; setScore(this.score);
      if (this.best > 0 && !this.passed && this.score > this.best) {
        this.passed = true;
        banner('NEW BEST!', { color: '#ffd666', size: 16, y: VH < H ? 62 : 120, style: 'slam', hold: 600 });
        sfx.tone(988, 0.18, 'triangle', 0.06, 1319);
      } else if (this.score % 10 === 0) banner(this.score + ' FLOORS!', { color: color(c.i, 14), size: 18, y: VH < H ? 62 : 120 });
      this.next(-c.dir);
    },
    rowY(i) { return BASE_Y - i * BH; },
    update(dt) {
      this.t += dt;
      if (this.cur) this.slide(this.cur, dt);
      for (const b of this.bits) { b.vy += 900 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt; }
      this.bits = this.bits.filter((b) => b.y + this.cam < H + 400); // On screen a piece is at y + cam (see draw).
      for (const s of this.sparks) { s.age += dt; s.vy += s.g * dt; s.x += s.vx * dt; s.y += s.vy * dt; }
      this.sparks = this.sparks.filter((s) => s.age < s.life);
      for (const r of this.rings) r.t += dt * 2.4;
      this.rings = this.rings.filter((r) => r.t < 1);
      // The camera follows the top of the tower.
      this.cam += (this.high() - this.cam) * clamp(dt * 5, 0, 1);
      if (this.dead) {
        this.dead -= dt; this.end += dt;
        if (this.dead <= 0) this.finish();
      }
    },
    finish() {
      this.dead = 0;
      const n = this.score, extra = this.perfects ? ' ' + this.perfects + ' perfect drop' + (this.perfects === 1 ? '' : 's') + (this.bestCombo >= 2 ? ', best combo ' + this.bestCombo : '') + '.' : '';
      over(n, 'Your tower is ' + n + ' block' + (n === 1 ? '' : 's') + ' high.' + extra);
    },
    // Leaving while the last block falls or the whole tower is shown: the game is over, so the height counts.
    finishNow() { if (this.dead) this.finish(); },
    // One block: the front, the top and the right side, so it looks solid.
    block(x, y, w, i, sy = 1, flash = 0) {
      const h = BH * sy, top = y + BH - h;
      ctx.fillStyle = color(i, -16); // the right side
      ctx.beginPath(); ctx.moveTo(x + w, top); ctx.lineTo(x + w + DX, top - D); ctx.lineTo(x + w + DX, top - D + h); ctx.lineTo(x + w, top + h); ctx.fill();
      ctx.fillStyle = color(i, 15); // the top
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x + DX, top - D); ctx.lineTo(x + w + DX, top - D); ctx.lineTo(x + w, top); ctx.fill();
      ctx.fillStyle = color(i, 0); ctx.fillRect(x, top, w, h); // the front
      ctx.fillStyle = 'rgba(0,0,0,.14)'; ctx.fillRect(x, top + h - 3, w, 3); // a seam between blocks
      ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(x, top, w, 2); // light on the front edge
      ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + 0.5, top); ctx.lineTo(x + DX + 0.5, top - D + 0.5); ctx.lineTo(x + w + DX, top - D + 0.5); ctx.stroke();
      if (flash > 0) {
        ctx.globalAlpha = flash * 0.85; ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x + DX, top - D); ctx.lineTo(x + w + DX, top - D); ctx.lineTo(x + w, top); ctx.fill();
        ctx.globalAlpha = flash * 0.35; ctx.fillRect(x, top, w, h);
        ctx.globalAlpha = 1;
      }
    },
    sky() {
      // The sky gets darker and starrier the higher the tower grows, until it is space.
      const k = clamp(this.cam / 2400, 0, 1);
      const g = ctx.createLinearGradient(0, 0, 0, VH);
      g.addColorStop(0, 'hsl(' + (228 + k * 22) + ',58%,' + (20 - k * 14) + '%)');
      g.addColorStop(0.65, 'hsl(' + (212 + k * 34) + ',52%,' + (34 - k * 24) + '%)');
      const glow = clamp(k * 3, 0, 1); // A warm glow over the city, gone by about floor 35.
      g.addColorStop(1, 'hsl(' + ((382 - glow * 130) % 360) + ',' + (60 - glow * 15) + '%,' + (52 - glow * 24 - k * 18) + '%)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
      if (k > 0.02) {
        for (let s = 0; s < 60; s++) {
          const sx = (s * 97 + (s % 7) * 13) % VW, sy = ((s * 61 + this.cam * 0.15) % (VH + 40)) - 20;
          const tw = 0.6 + 0.4 * Math.sin(this.t * (1.5 + (s % 5)) + s);
          ctx.globalAlpha = Math.min(1, k * 1.6) * (0.25 + (s % 5) / 7) * tw;
          ctx.fillStyle = s % 9 ? '#ffffff' : '#ffe6a8';
          ctx.fillRect(sx, sy, s % 3 ? 1 : 2, s % 3 ? 1 : 2);
        }
        ctx.globalAlpha = 1;
      }
      // A moon comes up once the tower is above the clouds.
      if (k > 0.25) {
        const mx = VW - 62, my = 70 + (1 - clamp((k - 0.25) * 2, 0, 1)) * 140;
        ctx.globalAlpha = clamp((k - 0.25) * 3, 0, 1);
        const halo = ctx.createRadialGradient(mx, my, 18, mx, my, 48);
        halo.addColorStop(0, 'rgba(255,240,200,.22)'); halo.addColorStop(1, 'rgba(255,240,200,0)');
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(mx, my, 48, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f3ead2'; ctx.beginPath(); ctx.arc(mx, my, 20, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,.08)'; ctx.beginPath(); ctx.arc(mx - 6, my - 5, 5, 0, Math.PI * 2); ctx.arc(mx + 7, my + 6, 3.5, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
      // The city far below, slower than the tower, so it feels far away.
      const cy1 = VY + GROUND + this.cam * 0.35, cy2 = VY + GROUND + this.cam * 0.6;
      if (cy1 - 190 < VH) { ctx.drawImage(city(true), 0, cy1 - 184, VW, 190); ctx.fillStyle = '#172452'; ctx.fillRect(0, cy1 + 5, VW, VH); }
      if (cy2 - 190 < VH) { ctx.drawImage(city(false), 0, cy2 - 182, VW, 190); ctx.fillStyle = '#0f1838'; ctx.fillRect(0, cy2 + 7, VW, VH); }
      // Clouds drifting past the lower floors.
      const ca = 0.13 * (1 - k);
      if (ca > 0.01) {
        ctx.fillStyle = 'rgba(255,255,255,' + ca + ')';
        for (let s = 0; s < 5; s++) {
          const cx = ((s * 140 + this.t * (8 + s * 3)) % (VW + 160)) - 80, cy = (s * 150 + this.cam * 0.5) % (VH + 100) - 50;
          ctx.beginPath(); ctx.ellipse(cx, cy, 50, 13, 0, 0, Math.PI * 2); ctx.ellipse(cx + 24, cy - 8, 30, 12, 0, 0, Math.PI * 2); ctx.ellipse(cx - 22, cy - 4, 22, 9, 0, 0, Math.PI * 2); ctx.fill();
        }
      }
    },
    draw() {
      this.sky();
      // The view. While playing it follows the top of the tower. After a miss on a tall tower it pulls back
      // to show the whole tower before the Game Over box comes up.
      let z = 1, ox = VX, oy = VY + this.cam, all = false;
      if (this.end > 0.35 && this.score >= 8 && !calm()) {
        const p = clamp((this.end - 0.35) / 1.1, 0, 1), e = p * p * (3 - 2 * p);
        const topY = this.rowY(this.score) - D - 60, span = GROUND + 34 - topY, zt = Math.min(1, (VH - 40) / span);
        z = 1 + (zt - 1) * e;
        ox += (VW / 2 - (W / 2) * zt - ox) * e;
        oy += (VH - 34 - (GROUND + 34) * zt - oy) * e;
        all = e > 0;
      }
      ctx.save(); ctx.translate(ox, oy); ctx.scale(z, z);
      // The ground the tower stands on: a plaza, with the tower's shadow.
      const gy = GROUND, wl = -VX, wr = VW - VX; // The left and right side of the picture.
      if ((gy - D) * z + oy < VH + 40) {
        ctx.fillStyle = '#121b3d'; ctx.fillRect(-VW, gy, VW * 3, 400);
        ctx.fillStyle = '#25356c'; ctx.fillRect(-VW, gy, VW * 3, 3);
        ctx.fillStyle = '#1b2754';
        ctx.beginPath(); ctx.moveTo(BASE_X - 20, gy + 22); ctx.lineTo(BASE_X - 8, gy); ctx.lineTo(BASE_X + START_W + DX + 8, gy); ctx.lineTo(BASE_X + START_W + DX + 20, gy + 22); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(BASE_X - 8, gy, START_W + DX + 16, 5);
      }
      // A mark every 10 floors, on the left.
      ctx.font = font(7); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      for (let n = 10; n <= this.blocks.length + 10; n += 10) {
        const my = this.rowY(n);
        if (my * z + oy < -10 || my * z + oy > VH + 10) continue;
        ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(wl, my, 10, 1);
        ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillText(String(n), wl + 13, my);
      }
      // Your best height so far: a dashed line to beat.
      if (this.best > 0) {
        const by = this.rowY(this.best);
        if (by * z + oy > -10 && by * z + oy < VH + 10) {
          ctx.strokeStyle = this.passed ? 'rgba(184,230,92,.5)' : 'rgba(255,214,102,.75)'; ctx.lineWidth = 2;
          ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(wl, by); ctx.lineTo(wr, by); ctx.stroke(); ctx.setLineDash([]);
          ctx.textAlign = 'right'; ctx.fillStyle = this.passed ? 'rgba(184,230,92,.8)' : '#ffd666';
          ctx.fillText('BEST ' + this.best, wr - 6, by * z + oy < 16 ? by + 10 / z : by - 9); // Under the line when it is at the very top.
        }
      }
      const from = all ? 0 : Math.max(0, Math.floor((BASE_Y + BH - (VH - oy)) / BH) - 1);
      for (let n = from; n < this.blocks.length; n++) { const b = this.blocks[n]; this.block(b.x, this.rowY(b.i) + b.oy, b.w, b.i, b.sy, b.flash); }
      if (this.cur) {
        const c = this.cur;
        // Its shadow on the tower top shows the part that would stay.
        const top = this.blocks[this.blocks.length - 1], ty = this.rowY(top.i);
        const l = Math.max(c.x, top.x), r = Math.min(c.x + c.w, top.x + top.w);
        if (r > l) {
          ctx.fillStyle = 'rgba(0,0,0,.22)';
          ctx.beginPath(); ctx.moveTo(l, ty); ctx.lineTo(l + DX, ty - D); ctx.lineTo(r + DX, ty - D); ctx.lineTo(r, ty); ctx.fill();
        }
        this.block(c.x, this.rowY(c.i) - HOVER, c.w, c.i);
      }
      for (const r of this.rings) { // A ring that spreads out from a perfect drop.
        const e = r.t * 26, a = 1 - r.t;
        ctx.strokeStyle = 'rgba(255,246,200,' + a + ')'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(r.x - e, r.y + e * 0.5); ctx.lineTo(r.x + DX - e, r.y - D - e * 0.5);
        ctx.lineTo(r.x + r.w + DX + e, r.y - D - e * 0.5); ctx.lineTo(r.x + r.w + e, r.y + e * 0.5); ctx.closePath(); ctx.stroke();
      }
      for (const b of this.bits) {
        ctx.save(); ctx.translate(b.x + b.w / 2, b.y + BH / 2); ctx.rotate(b.r);
        this.block(-b.w / 2, -BH / 2, b.w, b.i);
        ctx.restore();
      }
      for (const s of this.sparks) {
        ctx.globalAlpha = clamp(1 - s.age / s.life, 0, 1); ctx.fillStyle = s.c;
        ctx.fillRect(s.x - s.s / 2, s.y - s.s / 2, s.s, s.s);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      // Before the first drop: what to do.
      if (this.score === 0 && this.cur && !this.dead) {
        ctx.globalAlpha = 0.75 + 0.25 * Math.sin(this.t * 5);
        ctx.font = font(11); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
        const ty = VY + this.rowY(1) - HOVER - D - 36; // just above the sliding block
        ctx.lineWidth = 4; ctx.strokeStyle = C.bg; ctx.strokeText('TAP TO DROP', VW / 2, ty);
        ctx.fillStyle = C.ink; ctx.fillText('TAP TO DROP', VW / 2, ty);
        ctx.globalAlpha = 1;
      }
      if (this.combo >= 2) {
        ctx.save(); ctx.translate(VW / 2, 26); ctx.scale(this.comboS.s, this.comboS.s); // Bounces each time the combo grows.
        const label = 'COMBO x' + this.combo;
        ctx.font = font(9); const tw = ctx.measureText(label).width + 22;
        ctx.fillStyle = 'rgba(13,10,21,.55)'; ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-tw / 2, -11, tw, 22, 11); else ctx.rect(-tw / 2, -11, tw, 22);
        ctx.fill();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff6c8';
        ctx.fillText(label, 0, 1); ctx.restore();
      }
    },
  };

  Arcade.register('stack', stack);
})();
