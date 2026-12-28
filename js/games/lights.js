/* Start Lights. Loaded on demand by js/arcade.js the first time the game is opened.
   A reaction test with racing start lights. Five red lights come on one by one, then after a random wait they all
   turn green: tap as fast as you can. A tap before green (or less than 100 ms after it, which is a guess and not a
   reaction) is a jump start.
   SOLO: a race is 5 starts and the score is the average reaction time in milliseconds, so lower is better.
   A jump start is done again; a second one in the same race disqualifies you (no score).
   LIGHTS OUT: the same race, but started like a real Formula 1 race. One red light a second, a wait of 0.2 to 3 seconds,
   and then the lights go out. Nothing turns green and there is no beep: only the dark lights. Same top 10 as Solo.
   2 PLAYERS: the phone lies flat on the table with a button at each end. The first tap after green wins the start,
   a jump start gives the point to the other player, and the first to 5 points wins. That mode has no leaderboard.
   On a phone held sideways the two sit next to each other: player 1 has the left half, player 2 the right.
   Timing: a tap counts from the moment the finger lands (pointerdown, with the browser's own time for that touch),
   measured from the frame in which the green lights (or the dark ones) were painted. */
(() => {
  const { ctx, clamp, font, sfx, store, setScore, over, cached, calm } = Arcade;

  // The picture, and where things are in it. LX: the middle of the lights and of the words under them, UP: how much higher than upright
  // those words are, GY: the top of the gantry, CY: the row with the times. KX, KY: the big button. HZ: the horizon.
  let W, H, LX, UP, GY, CY, KX, KY, HZ;
  const MENU = { out: { x: 40, y: 280, w: 280, h: 58 }, solo: { x: 40, y: 347, w: 280, h: 58 }, duel: { x: 40, y: 414, w: 280, h: 58 } };
  const PILL = { x: 10, y: 520, w: 92, h: 30 }; // "< MODES", only before the first start of a race.
  function place(r) {
    W = 360; H = 560; LX = KX = W / 2; UP = 0; GY = 40; CY = 336; KY = 470; HZ = 244; PILL.y = 520;
    if (r) { // A phone held sideways, r times as wide as it is high: the lights and the words on the left, the button on the right.
      H = Math.max(340, Math.round(690 / r)); W = Math.round(H * r);
      const m = (W - 640) / 3;
      LX = m + 180; KX = W - m - 140; UP = -52; GY = 14; CY = 264; KY = H / 2 + 6; HZ = 190; PILL.y = H - 38;
    }
    [MENU.out, MENU.solo, MENU.duel].forEach((b, i) => { b.x = KX - 140; b.y = (r ? H / 2 - 96 : 280) + i * 67; });
  }
  place(0);
  const STARTS = 5; // Starts in a solo race.
  const FIRST = 0.45, STEP = 0.65; // Seconds until the first red light, and between the lights.
  const HOLD_MIN = 0.5, HOLD_MAX = 3; // All five are red for a random time between these, in seconds.
  const F1_STEP = 1, F1_HOLD_MIN = 0.2; // Lights out: a light every second, and the shortest wait. As in Formula 1.
  const EARLY = 100; // A tap sooner than this many ms after green is a guess: a jump start.
  const SLOW = 1000; // No tap by then counts as 1000 ms. Also the slowest time the leaderboard takes.
  const DUEL_TO = 5, DUEL_WAIT = 3000; // 2 players: points to win, and how long green waits for a tap (ms).
  const RANKS = [[180, 'LIGHTNING'], [230, 'PRO DRIVER'], [290, 'RACER'], [Infinity, 'LEARNER']];
  const rankOf = (ms) => RANKS.find((r) => ms < r[0])[1];
  const LAMP = { red: ['#ff6a5c', '#e3140f', '#6b0606'], green: ['#9dffb0', '#19e05a', '#05631f'], amber: ['#ffe08a', '#ffad1f', '#7a4300'] };
  const INK = { red: '#ff5a4f', green: '#3dff7a', amber: '#ffb23a', white: '#f4ecdc', violet: '#a78bfa' };
  const TINT = { red: 'rgba(255,30,20,.16)', green: 'rgba(30,230,90,.22)', amber: 'rgba(255,170,30,.18)', violet: 'rgba(102,88,211,.22)' };
  const PLAYER = ['#4aa8ff', '#ff6b9a']; // Player 1 (bottom) and player 2 (top).
  const TOUCH = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);

  // A chunky font for the big words (Lilita One, served from this site). Until it has loaded the fallback is used.
  const BIG = '"Lilita One", "Arial Black", Impact, sans-serif';
  const big = (px) => px + 'px ' + BIG;
  try { const ff = new FontFace('Lilita One', 'url(' + Arcade.root + 'fonts/lilita-one.woff2)'); document.fonts.add(ff); ff.load().catch(() => {}); } catch (e) {}

  // The time of a tap or key press. Browsers stamp the event when the finger lands, which is a little earlier (and
  // fairer) than the moment this code runs. Old browsers stamp it on another clock, so then it is "now".
  const stamp = (e) => { const now = performance.now(), t = e && e.timeStamp; return t > 0 && t <= now && now - t < 250 ? t : now; };

  const rr = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };

  /* ---------- Drawings that never change, painted once ---------- */
  // The night, the grandstand and the starting grid.
  const night = () => cached('lights-night', W, H, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#070a12'); sky.addColorStop(0.45, '#0d1220'); sky.addColorStop(1, '#141a28');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.fillStyle = '#0a0e18'; g.fillRect(0, HZ - 30, W, 30);
    g.fillStyle = 'rgba(255,255,255,.05)'; for (let x = 6; x < W; x += 9) g.fillRect(x, HZ - 24 + (x % 4), 4, 3);
    g.fillStyle = '#1b2130'; g.beginPath(); g.moveTo(LX - 60, HZ); g.lineTo(LX + 60, HZ); g.lineTo(LX + 320, H); g.lineTo(LX - 320, H); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(LX - 60, HZ); g.lineTo(LX - 320, H); g.moveTo(LX + 60, HZ); g.lineTo(LX + 320, H); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 1.5;
    for (const [k, side] of [[0.057, -1], [0.152, 1], [0.285, -1], [0.468, 1]]) { // grid boxes
      const y = HZ + k * (H - HZ), half = 60 + k * 270, w = half * 0.5, cx = LX + side * half * 0.45, up = 6 + k * 10;
      g.beginPath(); g.moveTo(cx - w / 2, y - up); g.lineTo(cx - w / 2, y); g.lineTo(cx + w / 2, y); g.lineTo(cx + w / 2, y - up); g.stroke();
    }
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, HZ, W, H - HZ);
  });
  // A wash of the lights' colour over the night.
  const tint = (name) => cached('lights-tint-' + name, W, H, (g) => {
    const t = g.createRadialGradient(LX, 120, 10, LX, 120, 330); t.addColorStop(0, TINT[name]); t.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = t; g.fillRect(0, 0, W, H);
  });
  // One lamp: lit in a colour (with its glow), or switched off.
  const LS = 84, LR = 20; // The lamp picture's size and the lamp's radius.
  const lamp = (name) => cached('lights-lamp-' + name, LS, LS, (g) => {
    const c = LS / 2, col = LAMP[name];
    g.beginPath(); g.arc(c, c, LR + 3, 0, 7); g.fillStyle = '#05070a'; g.fill();
    const rg = g.createRadialGradient(c - 5, c - 6, 2, c, c, LR);
    if (col) { rg.addColorStop(0, col[0]); rg.addColorStop(0.55, col[1]); rg.addColorStop(1, col[2]); g.shadowColor = col[1]; g.shadowBlur = 18; }
    else { rg.addColorStop(0, '#3a2a2c'); rg.addColorStop(1, '#1a1214'); }
    g.beginPath(); g.arc(c, c, LR, 0, 7); g.fillStyle = rg; g.fill(); g.shadowBlur = 0;
    g.beginPath(); g.arc(c - 6, c - 7, 4, 0, 7); g.fillStyle = col ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.07)'; g.fill();
  });
  // The gantry: a beam with five pods. Solo has two lamps in each pod, 2 players one (there is less room).
  const GW = 360, PW = 54, PGAP = 9, PX = (GW - (PW * 5 + PGAP * 4)) / 2;
  const gantry = (rows) => cached('lights-gantry-' + rows, GW, 200, (g) => {
    const ph = rows === 2 ? 132 : 74;
    if (rows === 2) { g.fillStyle = '#20242e'; g.fillRect(8, 0, 10, 190); g.fillRect(GW - 18, 0, 10, 190); }
    rr(g, 0, 4, GW, 16, 3); g.fillStyle = '#272c38'; g.fill();
    g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, 4, GW, 2);
    for (let i = 0; i < 5; i++) {
      const x = PX + i * (PW + PGAP);
      g.fillStyle = '#2b303c'; g.fillRect(x + PW / 2 - 4, 16, 8, 8);
      rr(g, x, 20, PW, ph, 10); g.fillStyle = '#101319'; g.fill();
      g.strokeStyle = '#323846'; g.lineWidth = 2; g.stroke();
    }
  });
  // The big round button, in its three looks.
  const BS = 210, BR = 66;
  const knob = (look) => cached('lights-knob-' + look, BS, BS, (g) => {
    const c = BS / 2;
    g.beginPath(); g.arc(c, c + 6, BR, 0, 7); g.fillStyle = 'rgba(0,0,0,.5)'; g.fill();
    const rg = g.createRadialGradient(c - 18, c - 22, 6, c, c, BR);
    if (look === 'go') { rg.addColorStop(0, '#a6ffbc'); rg.addColorStop(0.5, '#1fd45a'); rg.addColorStop(1, '#0a7a2f'); g.shadowColor = '#19e05a'; g.shadowBlur = 34; }
    else if (look === 'amber') { rg.addColorStop(0, '#ffd27a'); rg.addColorStop(0.5, '#e08a12'); rg.addColorStop(1, '#7a4300'); }
    else { rg.addColorStop(0, '#4a5163'); rg.addColorStop(0.6, '#2a2f3b'); rg.addColorStop(1, '#171a22'); }
    g.beginPath(); g.arc(c, c, BR, 0, 7); g.fillStyle = rg; g.fill(); g.shadowBlur = 0;
    g.lineWidth = 4; g.strokeStyle = look === 'go' ? '#d9ffe3' : look === 'amber' ? '#ffe3a8' : '#5a6275'; g.stroke();
  });

  const inside = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

  const game = {
    W, H, color: 'var(--pink)', title: 'Start Lights', label: 'Average', lowerWins: true, quietScore: true, bestLabel: 'Best',
    hint: '<kbd>Space</kbd> or tap on green, or when the lights go out',
    // Shown at game over where the top 10 would be, when there is no time to save (a disqualified race).
    noScore: ['No time to save', 'Finish a race with at most one jump start to get on the board.'],
    mode: null, // 'solo' or 'duel'. Kept for "Play again"; back to the menu when the game is closed.
    out: false, // Solo, but the start is the red lights going out (LIGHTS OUT on the menu).

    wide(r) { place(r); this.W = W; this.H = H; },
    reset() {
      this.tick = performance.now(); this.clock = 0; this.fresh = false; this.squish = [0, 0];
      if (this.mode) { this.begin(this.mode, this.out); return; }
      this.state = 'menu'; this.t = 0; this.lit = 0; this.goAt = null; this.noBoard = false;
      this.header('Average', 0);
    },
    stop() { this.mode = null; },
    forTry() { this.mode = 'solo'; this.out = false; }, // A match in Jurtu Rivals is always played on green, alone.
    // The label and number above the game: the average so far, or the 2 player score.
    header(label, value) { const el = Arcade.$('#slabel'); if (el) el.textContent = label; setScore(value); },
    begin(mode, out = false) {
      this.mode = mode; this.out = out; this.noBoard = mode === 'duel'; // No top 10 for a 2 player match.
      this.state = 'ready'; this.t = 0; this.lit = 0; this.goAt = null;
      this.times = []; this.jumps = 0; this.newFast = false; this.fastBefore = store.get('lights-fast');
      this.score = [0, 0]; this.winner = -1; this.jumper = -1; this.lastMs = 0;
      this.header(mode === 'duel' ? 'Score' : 'Average', mode === 'duel' ? '0 - 0' : 0);
    },
    lights() {
      this.state = 'lights'; this.t = 0; this.lit = 0; this.goAt = null; this.winner = -1; this.jumper = -1;
      const min = this.out ? F1_HOLD_MIN : HOLD_MIN;
      this.hold = min + Math.random() * (HOLD_MAX - min);
    },

    /* ---------- Input ---------- */
    press(down, e) { if (down) { this.downAt = stamp(e); this.fresh = true; } },
    // The shell calls point() right after press() for a finger that lands, and again whenever it moves.
    point(p) {
      if (W > H && this.mode === 'duel' && !inside(p, PILL)) p = { x: p.x, y: p.x < W / 2 ? H : 0 }; // Sideways: the left half counts as player 1's end.
      if (!this.fresh) return;
      this.fresh = false;
      if (this.state === 'menu') { if (inside(p, MENU.solo)) this.begin('solo'); else if (inside(p, MENU.out)) this.begin('solo', true); else if (inside(p, MENU.duel)) this.begin('duel'); return; }
      if (this.state === 'ready' && inside(p, PILL) && !Arcade.trying()) { this.mode = null; this.reset(); return; }
      this.hit(this.mode === 'duel' && p.y < H / 2 ? 1 : 0, this.downAt);
    },
    key(e, down) {
      if (!down || e.repeat) return;
      const c = e.code;
      if (this.state === 'menu') { if (c === 'Digit1' || c === 'Space' || c === 'Enter') this.begin('solo', true); else if (c === 'Digit2') this.begin('solo'); else if (c === 'Digit3') this.begin('duel'); return; }
      if (c === 'KeyM' && this.state === 'ready' && !Arcade.trying()) { this.mode = null; this.reset(); return; }
      if (this.mode === 'duel') { if (c === 'KeyA') this.hit(0, stamp(e)); else if (c === 'KeyL') this.hit(1, stamp(e)); return; }
      if (c === 'Space' || c === 'Enter' || c === 'ArrowUp' || c === 'ArrowDown') this.hit(0, stamp(e));
    },
    // Player who (0 or 1) tapped at time at.
    hit(who, at) {
      this.squish[who] = 1;
      switch (this.state) {
        case 'ready': this.lights(); sfx.tone(520, 0.06); break;
        case 'lights': if (this.t < FIRST) break; // The other player's "Tap to start", or a double tap: no red light is on yet.
        // falls through
        case 'hold': this.jump(who); break;
        case 'go': {
          if (this.goAt === null) { this.jump(who); break; } // The green (or dark) lights are not on the screen yet.
          const ms = Math.round(at - this.goAt);
          if (ms < EARLY) this.jump(who); else this.react(who, Math.min(ms, SLOW));
          break;
        }
        case 'result': case 'jump': case 'point': if (this.t > 0.5) this.next(); break;
      }
    },
    jump(who) {
      this.t = 0; this.lit = 5;
      sfx.tone(170, 0.45, 'sawtooth', 0.06, 90);
      try { if (navigator.vibrate) navigator.vibrate(80); } catch (e) {}
      if (this.mode === 'duel') { this.jumper = who; this.givePoint(1 - who); return; }
      this.jumps++;
      this.state = this.jumps >= 2 ? 'out' : 'jump';
    },
    react(who, ms) {
      this.t = 0;
      if (this.mode === 'duel') { this.lastMs = ms; sfx.point(); this.givePoint(who); return; }
      this.times.push(ms);
      const fast = store.get('lights-fast');
      this.newFast = ms < SLOW && (fast === null || ms < fast);
      if (this.newFast) store.set('lights-fast', ms);
      this.state = 'result';
      if (ms >= SLOW) sfx.tone(200, 0.3, 'triangle', 0.07); else if (this.newFast) sfx.win(); else sfx.point();
      setScore(this.average());
    },
    givePoint(who) {
      this.t = 0; this.winner = who; this.score[who]++;
      this.state = this.score[who] >= DUEL_TO ? 'end' : 'point';
      setScore(this.score[0] + ' - ' + this.score[1]);
    },
    average() { return this.times.length ? Math.round(this.times.reduce((a, b) => a + b, 0) / this.times.length) : 0; },
    next() {
      if (this.mode === 'solo' && this.times.length >= STARTS) this.finish(); else this.lights();
    },
    finish() {
      const avg = clamp(this.average(), EARLY, SLOW), best = Math.min(...this.times);
      this.state = 'done'; this.final = avg;
      if (avg < 230) Arcade.stat('lightspro');
      if (avg < 180) Arcade.stat('lightsfast');
      over(avg, 'Your average over 5 starts is ' + avg + ' ms. Fastest start: ' + best + ' ms.' + (this.jumps ? ' 1 jump start.' : ''), rankOf(avg) + '!');
    },
    // Leaving while the time of the last start is still shown: all five are done, so the average counts.
    finishNow() { if (this.mode === 'solo' && this.state === 'result' && this.times.length >= STARTS) this.finish(); },

    update(dt) {
      const now = performance.now();
      // Back from a pause or another tab in the middle of a start: the lights begin again, so nobody is caught out.
      if (now - this.tick > 400 && (this.state === 'lights' || this.state === 'hold' || this.state === 'go')) this.lights();
      this.tick = now;
      this.t += dt; this.clock += dt;
      for (let i = 0; i < 2; i++) this.squish[i] = Math.max(0, this.squish[i] - dt * 6);
      const duel = this.mode === 'duel';
      switch (this.state) {
        case 'lights': {
          const n = this.t < FIRST ? 0 : Math.min(5, Math.floor((this.t - FIRST) / (this.out ? F1_STEP : STEP)) + 1);
          if (n > this.lit) { this.lit = n; sfx.tone(440, 0.12, 'square', 0.05); }
          if (n === 5) { this.state = 'hold'; this.t = 0; }
          break;
        }
        case 'hold': if (this.t >= this.hold) { this.state = 'go'; this.t = 0; this.goAt = null; } break; // goAt is set when green is painted.
        case 'go':
          if (this.goAt === null) break;
          if (!duel && now - this.goAt >= SLOW) this.react(0, SLOW);
          else if (duel && now - this.goAt >= DUEL_WAIT) { this.state = 'point'; this.t = 0; this.winner = -1; this.jumper = -1; }
          break;
        case 'result': if (this.t > (this.times.length >= STARTS ? 1.3 : 1.6)) this.next(); break;
        case 'jump': if (this.t > 2.2) this.next(); break;
        case 'point': if (this.t > 1.8) this.next(); break;
        case 'out':
          if (this.t > 1.7) { this.state = 'done'; this.final = null; over(null, 'Two jump starts, so you are disqualified. Wait ' + (this.out ? 'until the lights go out!' : 'for the green lights!')); }
          break;
        case 'end':
          if (this.t > 1.5) {
            const w = this.winner; this.state = 'done';
            over(null, 'Player ' + (w + 1) + ' wins ' + this.score[w] + ' - ' + this.score[1 - w] + '.', 'PLAYER ' + (w + 1) + ' WINS!');
          }
          break;
      }
    },

    /* ---------- Drawing ---------- */
    // Which colour the lights show now, and how many of the five are on.
    lamps() {
      const s = this.state;
      if (s === 'menu') { const n = Math.floor(this.clock * 2.2) % 10; return n <= 5 ? ['red', n] : n <= 8 ? ['green', 5] : ['red', 0]; }
      if (s === 'lights' || s === 'hold') return ['red', this.lit];
      if (this.out && (s === 'go' || s === 'result')) return ['red', 0]; // Lights out: that is the start.
      if (s === 'go' || s === 'result' || s === 'end') return ['green', 5];
      if (s === 'point') return this.winner < 0 ? ['red', 0] : this.jumper >= 0 ? ['amber', 5] : ['green', 5];
      if (s === 'jump' || s === 'out') return ['amber', this.t < 0.9 && Math.floor(this.t * 10) % 2 && !calm() ? 0 : 5];
      return ['red', 0];
    },
    drawGantry(x, y, rows, col, lit) { // x: its middle.
      const left = x - GW / 2;
      ctx.drawImage(gantry(rows), left, y, GW, 200);
      for (let i = 0; i < 5; i++) for (let j = 0; j < rows; j++) {
        const cx = left + PX + i * (PW + PGAP) + PW / 2, cy = y + (rows === 2 ? 56 + j * 58 : 57);
        ctx.drawImage(lamp(i < lit ? col : 'off'), cx - LS / 2, cy - LS / 2, LS, LS);
      }
    },
    words(text, y, px, col, glow) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.font = big(px);
      if (glow) { ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = 16; }
      ctx.fillStyle = col; ctx.fillText(text, LX, y);
      if (glow) ctx.restore();
    },
    small(lines, y, col = '#c9c2d9', px = 9) {
      ctx.font = font(px); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = col;
      lines.forEach((l, i) => ctx.fillText(l, LX, y + i * 15));
    },
    knob(cx, cy, look, label, who, scale = 1) {
      const s = scale * (1 - 0.07 * this.squish[who]);
      ctx.drawImage(knob(look), cx - BS / 2 * s, cy - BS / 2 * s, BS * s, BS * s);
      ctx.font = big((look === 'go' ? 40 : 28) * s); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = look === 'idle' ? '#8d93a3' : '#0b1a10';
      ctx.fillText(label, cx, cy + 2);
    },
    chips(y, gold) {
      const cw = 58, gap = 8, x0 = LX - (cw * 5 + gap * 4) / 2, s = this.state, n = this.times.length;
      const best = gold ? Math.min(...this.times) : -1;
      for (let i = 0; i < STARTS; i++) {
        const x = x0 + i * (cw + gap);
        let text = '-', ink = '#5a6275', line = 'rgba(255,255,255,.12)', bg = 'rgba(255,255,255,.06)';
        if (i < n) { text = String(this.times[i]); ink = INK.white; if (this.times[i] === best) { ink = line = '#ffd23f'; bg = 'rgba(255,210,63,.12)'; } }
        else if (i === n && (s === 'lights' || s === 'hold')) { text = '...'; ink = '#ff8a80'; line = INK.red; }
        else if (i === n && s === 'go') { text = '...'; ink = this.out ? INK.white : '#9dffb0'; line = this.out ? INK.white : INK.green; }
        else if (i === n && (s === 'jump' || s === 'out')) { text = 'JUMP'; ink = '#ffcf70'; line = INK.amber; bg = 'rgba(255,170,30,.14)'; }
        rr(ctx, x, y, cw, 30, 8); ctx.fillStyle = bg; ctx.fill(); ctx.strokeStyle = line; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.font = font(9); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = ink; ctx.fillText(text, x + cw / 2, y + 16);
      }
    },
    pill() {
      if (Arcade.trying()) return;
      rr(ctx, PILL.x, PILL.y, PILL.w, PILL.h, 14); ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.font = font(8); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#c9c2d9';
      ctx.fillText('< MODES', PILL.x + PILL.w / 2, PILL.y + PILL.h / 2 + 1);
    },

    draw() {
      const s = this.state, [col, lit] = this.lamps();
      ctx.drawImage(night(), 0, 0, W, H);
      if (s === 'done' && this.mode === 'solo') ctx.drawImage(tint('violet'), 0, 0, W, H);
      else if (lit) ctx.drawImage(tint(col), 0, 0, W, H);
      if (s === 'menu') this.drawMenu(col, lit);
      else if (this.mode === 'duel') this.drawDuel(col, lit);
      else this.drawSolo(col, lit);
      // The reaction clock starts with the frame that shows green, or the lights out (those make no sound, as on a real grid).
      if (s === 'go' && this.goAt === null) { this.goAt = performance.now(); if (!this.out) sfx.tone(880, 0.3, 'square', 0.06); }
    },
    drawMenu(col, lit) {
      this.drawGantry(LX, GY, 2, col, lit);
      this.words('START LIGHTS', 258 + UP, 38, INK.white, true);
      const btn = (r, title, text, c) => {
        rr(ctx, r.x, r.y, r.w, r.h, 14); ctx.fillStyle = 'rgba(12,15,24,.85)'; ctx.fill(); ctx.strokeStyle = c; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        ctx.font = big(26); ctx.fillStyle = c; ctx.fillText(title, r.x + r.w / 2, r.y + 29);
        ctx.font = font(8); ctx.fillStyle = '#c9c2d9'; ctx.fillText(text, r.x + r.w / 2, r.y + 47);
      };
      btn(MENU.solo, 'SOLO', 'TAP ON GREEN - TOP 10', INK.green);
      btn(MENU.out, 'LIGHTS OUT', 'LIKE AN F1 START - TOP 10', INK.red);
      btn(MENU.duel, '2 PLAYERS', TOUCH ? 'ONE PHONE - FIRST TO 5' : 'KEYS A AND L - FIRST TO 5', PLAYER[0]);
      const avg = store.get('lights'), fast = store.get('lights-fast');
      this.small(['BEST AVERAGE  ' + (avg === null ? '-' : avg + ' MS'), 'FASTEST START ' + (fast === null ? '-' : fast + ' MS')], UP ? 240 : 498, '#a39abb', 8);
      this.small([TOUCH ? 'EVERY RACE IS 5 STARTS' : 'PRESS 1, 2 OR 3'], UP ? 286 : 540, '#8d93a3', 8);
    },
    drawSolo(col, lit) {
      const s = this.state, n = this.times.length, fast = store.get('lights-fast');
      ctx.font = font(9); ctx.textBaseline = 'top'; ctx.fillStyle = '#a39abb';
      ctx.textAlign = 'left'; ctx.fillText(s === 'done' ? 'FINISHED' : 'START ' + Math.min(n + 1, STARTS) + '/' + STARTS, 14, 16);
      ctx.textAlign = 'right'; ctx.fillText('FASTEST ' + (fast === null ? '-' : fast + ' MS'), W - 14, 16);
      if (s === 'done' && this.final !== null) { this.drawCard(); return; }
      this.drawGantry(LX, GY, 2, col, lit);
      const last = this.times[n - 1];
      if (s === 'ready') { this.words('Tap to start', 262 + UP, 30, INK.white, false); this.small(['THEN TAP THE MOMENT', this.out ? 'THE RED LIGHTS GO OUT' : 'THE LIGHTS TURN GREEN'], 290 + UP); }
      else if (s === 'lights' || s === 'hold') this.words(this.out ? 'Wait for lights out...' : 'Wait for green...', 262 + UP, 28, INK.red, true);
      else if (s === 'go') { if (this.out) this.words('LIGHTS OUT!', 264 + UP, 42, INK.white, true); else this.words('GO!', 266 + UP, 52, INK.green, true); }
      else if (s === 'result') {
        this.words(last + ' ms', 266 + UP, 46, last >= SLOW ? INK.amber : INK.white, true);
        this.small([last >= SLOW ? 'TOO SLOW! WAKE UP!' : this.newFast ? 'YOUR FASTEST START EVER!' : rankOf(last)], 294 + UP, this.newFast ? '#ffd23f' : '#c9c2d9');
      } else if (s === 'jump') { this.words('JUMP START!', 262 + UP, 36, INK.amber, true); this.small(['TOO EARLY. THIS START IS', 'DONE AGAIN. 1 MORE = OUT'], 290 + UP); }
      else if (s === 'out' || s === 'done') { this.words('DISQUALIFIED', 262 + UP, 36, INK.red, true); this.small(['TWO JUMP STARTS'], 290 + UP); }
      this.chips(CY, false);
      if (this.jumps === 1 && s !== 'jump') this.small(['1 JUMP START'], CY + 52, '#ffcf70', 8);
      const look = s === 'go' && !this.out ? 'go' : s === 'jump' || s === 'out' ? 'amber' : 'idle';
      this.knob(KX, KY, look, s === 'go' ? 'TAP!' : look === 'amber' ? '!' : s === 'ready' ? 'START' : 'TAP', 0);
      if (s === 'ready') this.pill();
    },
    // The finished race: the average, the rank and the five times. The Game over box lies over the middle of it.
    drawCard() {
      const avg = this.final, fast = store.get('lights-fast');
      rr(ctx, LX - 158, 46, 316, 176, 16); ctx.fillStyle = 'rgba(12,15,24,.88)'; ctx.fill(); ctx.strokeStyle = 'rgba(167,139,250,.5)'; ctx.lineWidth = 2; ctx.stroke();
      this.small(['YOUR AVERAGE'], 80, '#a39abb', 9);
      ctx.save(); ctx.shadowColor = INK.violet; ctx.shadowBlur = 18; ctx.font = big(64); ctx.textAlign = 'right'; ctx.fillStyle = INK.white; ctx.fillText(String(avg), LX + 34, 146); ctx.restore();
      ctx.font = big(26); ctx.textAlign = 'left'; ctx.fillStyle = '#a39abb'; ctx.fillText('ms', LX + 42, 146);
      rr(ctx, LX - 78, 164, 156, 30, 15); ctx.fillStyle = '#6658D3'; ctx.fill();
      this.small([rankOf(avg)], 184, '#fff', 9);
      const record = this.fastBefore === null || Math.min(...this.times) < this.fastBefore;
      this.small([(record ? 'NEW FASTEST START: ' : 'FASTEST START: ') + (record ? Math.min(...this.times) : fast) + ' MS'], 212, record ? '#ffd23f' : '#a39abb', 8);
      this.chips(246, true);
      if (this.jumps) this.small(['1 JUMP START (DONE AGAIN)'], 298, '#8d93a3', 8);
      ctx.font = font(8); ctx.textAlign = 'left'; ctx.fillStyle = '#8d93a3';
      ['UNDER 180 MS  LIGHTNING', '180-229 MS    PRO DRIVER', '230-289 MS    RACER', '290 MS +      LEARNER'].forEach((t, i) => ctx.fillText(t, KX - 96, KY - 2 + i * 17));
    },
    drawDuel(col, lit) {
      const s = this.state;
      const beside = W > H, pw = beside ? W / 2 : W; // How wide a player's part is.
      this.drawGantry(W / 2, beside ? 2 : 222, 1, col, lit);
      for (let who = 0; who < 2; who++) {
        ctx.save();
        // Each player gets one end of the phone. On a touch screen player 2's end is turned around to face them.
        // On a phone held sideways they sit next to each other, under the lights.
        if (beside) ctx.translate(who * pw, 102 + (H - 340) / 2);
        else if (who === 0) ctx.translate(0, 338); else if (TOUCH) { ctx.translate(W, 222); ctx.rotate(Math.PI); }
        const c = PLAYER[who], won = this.winner === who, lost = this.winner === 1 - who;
        rr(ctx, 8, 8, pw - 16, 206, 18);
        ctx.fillStyle = s === 'go' ? 'rgba(30,230,90,.16)' : won ? 'rgba(255,210,63,.16)' : 'rgba(12,15,24,.6)'; ctx.fill();
        ctx.strokeStyle = won ? '#ffd23f' : c; ctx.globalAlpha = lost ? 0.35 : 0.85; ctx.lineWidth = 2.5; ctx.stroke(); ctx.globalAlpha = 1;
        ctx.font = font(9); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = c; ctx.fillText('PLAYER ' + (who + 1), 22, 28);
        for (let i = 0; i < DUEL_TO; i++) { // points
          ctx.beginPath(); ctx.arc(pw - 26 - i * 18, 27, 6, 0, 7);
          if (i < this.score[who]) { ctx.fillStyle = c; ctx.fill(); } else { ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 1.5; ctx.stroke(); }
        }
        let text = 'Tap to start', ink = INK.white;
        if (s === 'lights' || s === 'hold') { text = 'Wait...'; ink = INK.red; }
        else if (s === 'go') { text = 'GO!'; ink = INK.green; }
        else if (s === 'point') {
          if (this.winner < 0) { text = 'Too slow!'; ink = '#8d93a3'; }
          else if (won) { text = this.jumper >= 0 ? 'Point!' : this.lastMs + ' ms'; ink = '#ffd23f'; }
          else { text = this.jumper === who ? 'Too soon!' : 'Too slow!'; ink = this.jumper === who ? INK.amber : '#8d93a3'; }
        } else if (s === 'end' || s === 'done') { text = won ? 'You win!' : 'You lose'; ink = won ? '#ffd23f' : '#8d93a3'; }
        ctx.font = big(26); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = ink; ctx.fillText(text, pw / 2, 68);
        const look = s === 'go' ? 'go' : this.jumper === who && (s === 'point' || s === 'end') ? 'amber' : 'idle';
        this.knob(pw / 2, 140, look, TOUCH ? (s === 'go' ? 'TAP!' : 'TAP') : who === 0 ? 'A' : 'L', who, 0.78);
        ctx.restore();
      }
      if (s === 'ready') this.pill();
    },
  };

  Arcade.register('lights', game);
})();
