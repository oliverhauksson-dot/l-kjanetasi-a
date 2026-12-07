/* Football Duel. Loaded on demand by js/arcade.js the first time the game is opened.
   1 against 1 arcade football, seen from the side: big heads, small bodies, one ball and two goals.
   Run, jump and kick. Headers happen by themselves when the ball hits your head.
   Every touch of the ball (and every second) fills your power bar. When it is full, your next kick is a fire shot:
   a hard, low shot that knocks over anyone in its way.

   Two modes, picked on the start screen:
   - CUP: beat 5 computer players in a row, each one better than the last. A match is 60 seconds; a draw goes to a golden goal
     (next goal wins). Lose a match and the cup is over. Points for the leaderboard: 10 for every goal you score,
     25 x the round for every match you win, and 100 more for winning the cup.
   - 2 PLAYERS: two people on one device. No points are saved.

   Controls. Computer: A D move, W jump, S or Space kick (player 1 / you). Player 2: arrow keys and Down or Enter to kick.
   Against the computer the arrow keys work for you too. Phone or tablet: buttons on the screen (best with the phone sideways).

   Sizes are in the game's own pixels (800 x 450). The ground is at y = GROUND; a player's x, y is where their feet are. */
(() => {
  const { ctx, clamp, rand, font, setScore, over, sfx, pop, shake, cached } = Arcade;

  const W = 800, H = 450, GROUND = 392;
  const GOAL_W = 60, BAR_Y = 240, BAR_T = 10; // The goals: 60 px deep, the crossbar 152 px above the grass.
  const BALL_R = 15, HEAD_R = 30, BODY_R = 18, HEAD_UP = 80, BODY_UP = 32, HIP_UP = 26, LEG = 30;
  const G_PLAYER = 1800, G_BALL = 1150, JUMP_V = 700, RUN = 270;
  const MATCH = 60; // Seconds in a match.
  const KICK_TIME = 0.2, KICK_HIT = 0.14, KICK_WAIT = 0.32;
  const MAX_BALL = 1300;
  const TOUCH = typeof matchMedia === 'function' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);

  // The 5 cup rivals, easiest first. Made-up players. speed: running speed (x RUN). react: seconds between decisions.
  // jump: how well they time jumps and headers (0 to 1). aim: how often they kick when the ball is in reach.
  // err: how far off (px) they stand. keep: how much they hang back to defend (0 to 1).
  const RIVALS = [
    { name: 'PIP', full: 'Pip Puddle', shirt: '#4fb3ff', shorts: '#1d4f7a', skin: '#f2c9a0', hair: '#e8b04a', style: 'bowl', speed: 0.6, react: 0.34, jump: 0.2, aim: 0.45, err: 55, keep: 0.2 },
    { name: 'BRUNO', full: 'Bruno Brick', shirt: '#e8503a', shorts: '#5a1a12', skin: '#c98d62', hair: '#2a1a12', style: 'flat', speed: 0.72, react: 0.26, jump: 0.4, aim: 0.6, err: 40, keep: 0.35 },
    { name: 'KIKO', full: 'Kiko Quick', shirt: '#7ad36b', shorts: '#2a5a22', skin: '#8a5a3a', hair: '#141014', style: 'spikes', speed: 0.84, react: 0.2, jump: 0.55, aim: 0.75, err: 28, keep: 0.4 },
    { name: 'VERA', full: 'Vera Volley', shirt: '#b07cff', shorts: '#3d2470', skin: '#f5d3b8', hair: '#c2412b', style: 'bun', speed: 0.94, react: 0.14, jump: 0.72, aim: 0.88, err: 18, keep: 0.5 },
    { name: 'MAX', full: 'Max Volt', shirt: '#ffd23a', shorts: '#222', skin: '#6b4226', hair: '#f4f4f4', style: 'mohawk', speed: 1.04, react: 0.09, jump: 0.88, aim: 0.97, err: 10, keep: 0.6 },
  ];
  const YOU = { name: 'YOU', shirt: '#ff8a3a', shorts: '#f4ecdc', skin: '#f0c095', hair: '#5a3418', style: 'spikes' };
  const P2 = { name: 'P2', shirt: '#3ad0c8', shorts: '#14403e', skin: '#d8a27a', hair: '#141014', style: 'flat' };

  /* ---------- Small helpers ---------- */
  // Pushes a circle (x, y, r) out of a box. Returns { nx, ny, d } (the way out and how far) or null if they don't touch.
  function circleBox(x, y, r, bx, by, bw, bh) {
    const cx = clamp(x, bx, bx + bw), cy = clamp(y, by, by + bh);
    let dx = x - cx, dy = y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return null;
    if (d2 < 1e-6) { // The centre is inside the box: go out the nearest side.
      const up = y - by, down = by + bh - y;
      return up < down ? { nx: 0, ny: -1, d: up + r } : { nx: 0, ny: 1, d: down + r };
    }
    const d = Math.sqrt(d2);
    return { nx: dx / d, ny: dy / d, d: r - d };
  }
  const BARS = [[0, BAR_Y, GOAL_W, BAR_T], [W - GOAL_W, BAR_Y, GOAL_W, BAR_T]];

  function makePlayer(side, look) {
    // side -1: the left player (attacks to the right), +1: the right player (attacks to the left).
    return { side, face: -side, look, x: W / 2 + side * 170, y: GROUND, vx: 0, vy: 0, ground: true,
      kickT: -1, kickWait: 0, kicked: false, power: 0, stun: 0, noHit: 0, blink: 0,
      inp: { l: false, r: false, jump: false, kick: false }, was: { jump: false, kick: false } };
  }
  // The foot of a player: swings from behind to up in front during a kick.
  function foot(p) {
    let a = 1.35; // Angle of the kicking leg from straight ahead (radians, down is positive). Standing: a little in front.
    if (p.kickT >= 0) {
      const t = p.kickT / KICK_TIME;
      a = t < 0.25 ? 1.35 + t / 0.25 * 0.6 : 1.95 - (t - 0.25) / 0.75 * 2.4; // Back first, then a fast swing up to the front.
      if (t > 0.75) a = -0.45 + (t - 0.75) / 0.25 * 1.8;
    }
    return { x: p.x + p.face * Math.cos(a) * LEG, y: p.y - HIP_UP + Math.sin(a) * LEG, a };
  }

  /* ---------- The game ---------- */
  const game = {
    W, H, color: 'var(--lime)', title: 'Football Duel', label: 'Points', quietScore: true,
    intro: 'Beat 5 rivals in a row in the cup, or play a friend on one device.',
    hint: TOUCH
      ? 'Turn your phone sideways. ◀ ▶ run, ▲ jump, ⚽ kick. Fill the power bar for a fire shot.'
      : 'You: <kbd>A</kbd><kbd>D</kbd> or <kbd>←</kbd><kbd>→</kbd> run, <kbd>W</kbd> / <kbd>↑</kbd> jump, <kbd>Space</kbd> / <kbd>S</kbd> kick. Player 2: <kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd> and <kbd>↓</kbd> or <kbd>Enter</kbd> to kick. <kbd>P</kbd> to pause',
    keys: new Set(),
    fingers: new Map(), // pointerId -> { x, y } for every finger (or mouse button) down on the game.
    touchy: TOUCH,

    reset() {
      this.phase = 'menu'; this.mode = null; this.pts = 0; this.pick = 0; setScore(0);
      this.keys.clear(); this.fingers.clear();
      this.t = 0; this.fx = []; this.flash = 0;
      this.p1 = makePlayer(-1, YOU); this.p2 = makePlayer(1, RIVALS[0]);
      this.ball = { x: W / 2, y: 160, vx: 0, vy: 0, spin: 0, fire: 0, last: null };
    },
    stop() { this.keys.clear(); this.fingers.clear(); },

    begin(mode) {
      this.mode = mode; this.round = 0; this.pts = 0; setScore(0);
      this.startMatch();
    },
    startMatch() {
      const two = this.mode === 'two';
      this.rival = two ? null : RIVALS[this.round];
      this.p1 = makePlayer(-1, YOU); this.p2 = makePlayer(1, two ? P2 : this.rival);
      this.goals = [0, 0]; this.clock = MATCH; this.golden = false; this.ai = { next: 0, tx: W - 200, jumpAt: 0 };
      this.kickoff(0);
      this.phase = 'intro'; this.wait = 1.7;
      if (two) Arcade.banner('KICK OFF!', { sub: 'Player 1 vs Player 2 · 60 seconds', color: '#b8e65c' });
      else Arcade.banner('ROUND ' + (this.round + 1) + ' OF 5', { sub: 'vs ' + this.rival.full, color: '#ffd56b' });
    },
    // Both players back to their places and the ball dropped in the middle. toward: the side it drifts to (0: straight down).
    kickoff(toward) {
      for (const p of [this.p1, this.p2]) { p.x = W / 2 + p.side * 170; p.y = GROUND; p.vx = p.vy = 0; p.kickT = -1; p.stun = 0; }
      Object.assign(this.ball, { x: W / 2, y: 150, vx: toward * 40, vy: 0, fire: 0, last: null });
    },

    /* ---------- Input ---------- */
    key(e, down) {
      if (e.repeat && down) return;
      if (down) this.keys.add(e.code); else this.keys.delete(e.code);
      if (!down || this.phase !== 'menu') return;
      if (e.code === 'Digit1') this.begin('cup');
      else if (e.code === 'Digit2') this.begin('two');
      else if (['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(e.code)) this.pick = 1 - this.pick;
      else if (e.code === 'Space' || e.code === 'Enter') this.begin(this.pick ? 'two' : 'cup');
    },
    touch(kind, id, p) {
      if (kind === 'up') { this.fingers.delete(id); return; }
      if (kind === 'down') {
        if (this.phase === 'menu') { const i = MENU.findIndex((b) => p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h); if (i >= 0) this.begin(MENU[i].mode); return; }
      }
      this.fingers.set(id, p);
    },
    // The touch buttons for the current mode: { who: 1 or 2, act, x, y, r, icon }.
    buttons() {
      if (this.mode === 'two') {
        const set = (who, x0, dir) => [
          { who, act: 'l', x: x0, y: 408, r: 30, icon: '◀' }, { who, act: 'r', x: x0 + dir * 70, y: 408, r: 30, icon: '▶' },
          { who, act: 'jump', x: x0, y: 336, r: 28, icon: '▲' }, { who, act: 'kick', x: x0 + dir * 70, y: 336, r: 28, icon: 'K' },
        ];
        const a = set(1, 40, 1), b = set(2, W - 40, -1);
        // Player 2's left and right stay left and right on the screen.
        b[0].act = 'r'; b[0].icon = '▶'; b[1].act = 'l'; b[1].icon = '◀';
        return a.concat(b);
      }
      return [
        { who: 1, act: 'l', x: 52, y: 400, r: 38, icon: '◀' }, { who: 1, act: 'r', x: 146, y: 400, r: 38, icon: '▶' },
        { who: 1, act: 'jump', x: W - 146, y: 400, r: 38, icon: '▲' }, { who: 1, act: 'kick', x: W - 52, y: 400, r: 38, icon: 'K' },
      ];
    },
    readInput() {
      const k = this.keys, two = this.mode === 'two';
      const i1 = { l: k.has('KeyA'), r: k.has('KeyD'), jump: k.has('KeyW'), kick: k.has('KeyS') || k.has('Space') };
      const arrows = { l: k.has('ArrowLeft'), r: k.has('ArrowRight'), jump: k.has('ArrowUp'), kick: k.has('ArrowDown') || k.has('Enter') || k.has('KeyL') };
      let i2 = { l: false, r: false, jump: false, kick: false };
      if (two) i2 = arrows;
      else for (const a in arrows) i1[a] = i1[a] || arrows[a];
      if (!two && (k.has('KeyX') || k.has('KeyK'))) i1.kick = true;
      // Fingers: each one presses the nearest button it is on.
      if (this.fingers.size) {
        const btns = this.buttons();
        for (const f of this.fingers.values()) {
          let best = null, bd = 1e9;
          for (const b of btns) { const d = Math.hypot(f.x - b.x, f.y - b.y); if (d < b.r * 1.45 && d < bd) { bd = d; best = b; } }
          if (best) (best.who === 1 ? i1 : i2)[best.act] = true;
        }
      }
      this.p1.inp = i1;
      if (two) this.p2.inp = i2;
    },

    /* ---------- The computer player ---------- */
    // p: the computer's player, L: its skill (one of RIVALS), ai: what it has decided. Works for either side.
    think(dt, p = this.p2, L = this.rival, ai = this.ai) {
      const b = this.ball, f = p.face;
      const inp = { l: false, r: false, jump: false, kick: false };
      ai.next -= dt;
      if (ai.next <= 0) {
        ai.next = L.react * rand(0.7, 1.3);
        // Where the ball will be soon. Better players look further ahead.
        const look = 0.15 + L.jump * 0.25;
        let px = b.x + b.vx * look;
        if (px < BALL_R) px = 2 * BALL_R - px;
        if (px > W - BALL_R) px = 2 * (W - BALL_R) - px;
        // In front: towards the goal it attacks. Stand just behind the ball, so a kick sends it the right way.
        // If the ball is behind the player (nearer its own goal), get back round it first.
        let tx = (b.x - p.x) * f < 6 ? px - f * 60 : px - f * 26;
        // Hang back a little when the ball is far away on the other half.
        const home = W / 2 - f * W * 0.2;
        if ((b.x - W / 2) * f > W * 0.08) tx += (home - tx) * L.keep * 0.6;
        ai.tx = clamp(tx + rand(-L.err, L.err), f < 0 ? GOAL_W + 10 : 30, f < 0 ? W - 30 : W - GOAL_W - 10);
        ai.kickOk = Math.random() < L.aim;
        ai.jumpOk = Math.random() < L.jump;
      }
      const dx = ai.tx - p.x;
      if (dx < -8) inp.l = true; else if (dx > 8) inp.r = true;
      // Ball in front of the feet: kick it.
      const fx = (b.x - p.x) * f, fy = b.y - (p.y - HIP_UP);
      if (ai.kickOk && fx > -6 && fx < 64 && fy > -70 && fy < 40) inp.kick = true;
      // A high ball coming near: jump for a header (or to block a shot).
      const hx = Math.abs(b.x - p.x), headY = p.y - HEAD_UP;
      if (ai.jumpOk && p.ground && b.y < headY + 10 && b.y > headY - 170 && hx < 70 + Math.abs(b.vx) * 0.12 && (b.vy > -200 || hx < 40)) inp.jump = true;
      // A shot coming at its goal: the best ones jump to block it.
      if (ai.jumpOk && L.jump > 0.5 && p.ground && -b.vx * f > 300 && fx > 0 && fx < 200 && b.y < headY - 10) inp.jump = true;
      // Running back to a ball that is behind, near the feet: hop over it instead of pushing it into its own goal.
      if (p.ground && fx < 10 && fx > -75 && b.y > p.y - 70 && dx * f < 0) { inp.jump = true; inp.kick = false; }
      p.inp = inp;
    },

    /* ---------- One step of play ---------- */
    update(dt) {
      this.t += dt;
      this.fx = this.fx.filter((f) => (f.life -= dt) > 0);
      for (const f of this.fx) { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 600 * dt; }
      if (this.flash > 0) this.flash -= dt;
      if (this.phase === 'menu') return;
      if (this.sideways()) return; // Waiting for the phone to be turned sideways.
      if (this.phase === 'intro' || this.phase === 'goal' || this.phase === 'end') {
        this.wait -= dt;
        // The ball and players keep moving a little (a goal rolls into the net) but nobody controls them.
        this.p1.inp = this.p2.inp = { l: false, r: false, jump: false, kick: false };
        if (this.phase !== 'intro') this.physics(dt);
        if (this.wait <= 0) this.next();
        return;
      }
      // Playing.
      this.readInput();
      if (this.mode !== 'two') this.think(dt);
      this.physics(dt);
      if (this.phase !== 'play') return;
      this.clock -= dt;
      for (const p of [this.p1, this.p2]) p.power = Math.min(1, p.power + dt / 22);
      if (this.clock <= 0 && !this.golden) {
        this.clock = 0;
        if (this.goals[0] === this.goals[1]) {
          this.golden = true;
          Arcade.banner('GOLDEN GOAL', { sub: 'Next goal wins!', color: '#ffd56b' });
          sfx.tone(440, 0.3, 'square', 0.05, 880);
        } else this.fullTime();
      }
    },
    // After a pause (kick off, goal, full time): what comes next.
    next() {
      if (this.phase === 'intro') { this.phase = 'play'; sfx.tone(1400, 0.25, 'square', 0.04); return; }
      if (this.phase === 'goal') {
        if (this.golden) { this.fullTime(); return; }
        this.kickoff(this.lastGoal === 0 ? 1 : -1);
        this.phase = 'intro'; this.wait = 0.9; return;
      }
      if (this.phase === 'end') this.afterMatch();
    },
    fullTime() {
      this.phase = 'end'; this.wait = 2.2;
      const [a, b] = this.goals, two = this.mode === 'two';
      sfx.tone(1200, 0.5, 'square', 0.04); setTimeout(() => sfx.tone(1200, 0.9, 'square', 0.04), 260);
      if (two) Arcade.banner(a > b ? 'PLAYER 1 WINS!' : 'PLAYER 2 WINS!', { sub: a + ' - ' + b, color: '#ffd56b', style: 'slam', hold: 1600 });
      else if (a > b) {
        this.pts += 25 * (this.round + 1); setScore(this.pts);
        Arcade.banner('YOU WIN!', { sub: a + ' - ' + b + ' · +' + 25 * (this.round + 1) + ' points', color: '#b8e65c', style: 'slam', hold: 1600 });
        sfx.win();
      } else Arcade.banner('FULL TIME', { sub: this.rival.full + ' wins ' + b + ' - ' + a, color: '#ff6b9a', hold: 1600 });
    },
    afterMatch() {
      const [a, b] = this.goals;
      if (this.mode === 'two') {
        const w = a > b ? 'Player 1' : 'Player 2';
        over(0, w + ' won ' + Math.max(a, b) + ' - ' + Math.min(a, b) + '. Points only count in the cup.', w.toUpperCase() + ' WINS!');
        return;
      }
      if (a > b) {
        Arcade.stat('fbwin');
        if (b === 0) Arcade.stat('fbclean');
        if (this.round === 4) {
          this.pts += 100; setScore(this.pts);
          Arcade.stat('fbcup');
          over(this.pts, 'You beat all 5 rivals and won the cup! ' + this.pts + ' points.', 'CHAMPION!');
          return;
        }
        this.round++;
        this.startMatch();
        return;
      }
      over(this.pts, 'Knocked out in round ' + (this.round + 1) + ' by ' + this.rival.full + ' (' + a + ' - ' + b + '). ' + this.pts + ' points.');
    },
    scored(who) { // who: 0 = the left player scored, 1 = the right player.
      this.goals[who]++; this.lastGoal = who;
      this.phase = 'goal'; this.wait = 1.8; this.flash = 0.25;
      const mine = who === 0;
      if (this.mode !== 'two' && mine) { this.pts += 10; setScore(this.pts); }
      if (this.mode !== 'two' && mine && this.ball.fire > 0) Arcade.stat('fbfire');
      const two = this.mode === 'two';
      Arcade.banner('GOAL!', { sub: two ? (mine ? 'Player 1 scores' : 'Player 2 scores') : (mine ? 'You score! +10' : this.rival.full + ' scores'), color: mine || two ? '#b8e65c' : '#ff6b9a', style: 'slam', hold: 900 });
      if (mine || two) sfx.win(); else sfx.lose();
      shake(6, 300);
      // Confetti from the goal.
      const gx = who === 0 ? W - GOAL_W / 2 : GOAL_W / 2;
      for (let i = 0; i < 40; i++) this.fx.push({ x: gx, y: BAR_Y + 40, vx: rand(-260, 260), vy: rand(-520, -120), life: rand(0.8, 1.6), c: ['#ffd56b', '#ff6b9a', '#5ce1e6', '#b8e65c', '#fff'][i % 5] });
    },

    physics(dt) {
      const b = this.ball, players = [this.p1, this.p2];
      // Players.
      for (const p of players) {
        const i = p.stun > 0 ? { l: false, r: false, jump: false, kick: false } : p.inp;
        p.stun = Math.max(0, p.stun - dt); p.noHit = Math.max(0, p.noHit - dt); p.kickWait = Math.max(0, p.kickWait - dt);
        const want = ((i.r ? 1 : 0) - (i.l ? 1 : 0)) * RUN * (p === this.p2 && this.rival ? this.rival.speed : 1);
        const acc = p.ground ? 3200 : 1600;
        p.vx += clamp(want - p.vx, -acc * dt, acc * dt);
        if (i.jump && !p.was.jump && p.ground) { p.vy = -JUMP_V; p.ground = false; sfx.tone(300, 0.1, 'square', 0.03, 600); }
        if (i.kick && !p.was.kick && p.kickWait <= 0) { p.kickT = 0; p.kicked = false; p.kickWait = KICK_WAIT; }
        p.was.jump = i.jump; p.was.kick = i.kick;
        p.vy += G_PLAYER * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.y >= GROUND) { p.y = GROUND; p.vy = 0; p.ground = true; }
        p.x = clamp(p.x, HEAD_R + 4, W - HEAD_R - 4);
        // Heads bump the crossbars.
        for (const [bx, by, bw, bh] of BARS) {
          const h = circleBox(p.x, p.y - HEAD_UP, HEAD_R, bx, by, bw, bh);
          if (h) { p.x += h.nx * h.d; p.y += h.ny * h.d; if (h.ny > 0.5 && p.vy < 0) p.vy = 0; if (Math.abs(h.nx) > 0.5) p.vx = 0; }
        }
        if (p.kickT >= 0) { p.kickT += dt; if (p.kickT > KICK_TIME) p.kickT = -1; }
        if (p.blink > 0) p.blink -= dt; else if (Math.random() < dt * 0.4) p.blink = 0.12;
      }
      // The two players can't walk through each other.
      const [a, c] = players, gap = a.x - c.x;
      if (Math.abs(gap) < 50 && Math.abs(a.y - c.y) < 90) {
        const push = (50 - Math.abs(gap)) / 2 * (gap < 0 ? -1 : 1);
        a.x = clamp(a.x + push, HEAD_R + 4, W - HEAD_R - 4); c.x = clamp(c.x - push, HEAD_R + 4, W - HEAD_R - 4);
        // Landing on the other player's head: bounce off it.
        for (const [top, low] of [[a, c], [c, a]]) if (top.vy > 0 && top.y < low.y - HEAD_UP && top.y > low.y - HEAD_UP - HEAD_R - 10) { top.vy = -JUMP_V * 0.55; top.vx += (top.x < low.x ? -1 : 1) * 120; }
      }

      // Kicks.
      for (const p of players) {
        if (p.kickT < 0 || p.kicked || p.kickT > KICK_HIT + 0.04) continue;
        const f = foot(p), fx = (b.x - p.x) * p.face, fy = b.y - (p.y - HIP_UP);
        const near = Math.hypot(b.x - f.x, b.y - f.y) < BALL_R + 20 || (fx > -8 && fx < 64 && fy > -64 && fy < 44);
        if (!near) continue;
        p.kicked = true; p.noHit = 0.12;
        const fire = p.power >= 1;
        let vx, vy;
        if (fire) { vx = 1120; vy = fy < -30 ? 40 : -140; p.power = 0; b.fire = 1.4; }
        else if (fy < -34) { vx = 640; vy = -170; } // A volley at waist height: hard and flat.
        else if (fy > 10) { vx = 520; vy = -520; } // Under the ball: a chip, high over the other player.
        else { vx = 600; vy = -380; }
        b.vx = vx * p.face + p.vx * 0.35; b.vy = vy + Math.min(0, p.vy) * 0.3;
        b.last = p; b.spin = -p.face * 14;
        p.power = Math.min(1, p.power + (fire ? 0 : 0.1));
        if (fire) { sfx.tone(160, 0.4, 'sawtooth', 0.07, 60); shake(5, 250); Arcade.banner('FIRE SHOT!', { color: '#ff8a3a', hold: 400, size: 14, y: 70 }); }
        else sfx.tone(180, 0.08, 'triangle', 0.1, 90);
      }

      // The ball, in two half steps so a fast shot can't pass through a head.
      for (let s = 0; s < 2; s++) this.ballStep(dt / 2);
    },
    ballStep(dt) {
      const b = this.ball, players = [this.p1, this.p2];
      b.vy += G_BALL * dt;
      b.vx *= 1 - 0.12 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.spin += (b.vx / BALL_R - b.spin) * Math.min(1, dt * (b.y > GROUND - BALL_R - 1 ? 12 : 0.5));
      if (b.fire > 0) { b.fire -= dt; if (Math.random() < 0.6) this.fx.push({ x: b.x, y: b.y, vx: rand(-40, 40), vy: rand(-80, -20), life: 0.35, c: Math.random() < 0.5 ? '#ffb347' : '#ff5a3a', fire: true }); }
      // Grass, roof and the walls behind the goals.
      if (b.y > GROUND - BALL_R) {
        b.y = GROUND - BALL_R;
        if (b.vy > 0) { if (b.vy > 160) sfx.tone(120, 0.05, 'triangle', Math.min(0.06, b.vy / 9000)); b.vy = b.vy > 90 ? -b.vy * 0.6 : 0; }
        b.vx *= 1 - 1.1 * dt;
      }
      if (b.y < BALL_R) { b.y = BALL_R; b.vy = Math.abs(b.vy) * 0.6; }
      const net = b.y > BAR_Y; // Below the bar the walls are goal nets: they catch the ball.
      if (b.x < BALL_R) { b.x = BALL_R; b.vx = Math.abs(b.vx) * (net ? 0.15 : 0.6); }
      if (b.x > W - BALL_R) { b.x = W - BALL_R; b.vx = -Math.abs(b.vx) * (net ? 0.15 : 0.6); }
      // Crossbars.
      for (const [bx, by, bw, bh] of BARS) {
        const h = circleBox(b.x, b.y, BALL_R, bx, by, bw, bh);
        if (!h) continue;
        b.x += h.nx * h.d; b.y += h.ny * h.d;
        const vn = b.vx * h.nx + b.vy * h.ny;
        if (vn < 0) { b.vx -= 1.7 * vn * h.nx; b.vy -= 1.7 * vn * h.ny; if (vn < -200) { sfx.tone(900, 0.12, 'square', 0.04); pop(b.x, BAR_Y - 20, 'BAR!', '#f4ecdc', 10); } }
        // A ball sitting on top of the crossbar rolls off, away from the goal.
        if (h.ny < -0.5 && Math.abs(b.vx) < 40) b.vx += (bx === 0 ? 1 : -1) * 300 * dt;
      }
      // Heads and bodies.
      for (const p of players) {
        if (p.noHit > 0 && b.last === p) continue;
        for (const [cy, r, isHead] of [[p.y - HEAD_UP, HEAD_R, true], [p.y - BODY_UP, BODY_R, false]]) {
          const dx = b.x - p.x, dy = b.y - cy, d = Math.hypot(dx, dy);
          if (d >= r + BALL_R || d < 1e-6) continue;
          // A fire shot knocks the other player over and keeps going.
          if (b.fire > 0 && b.last && b.last !== p) {
            if (p.stun <= 0) { p.stun = 1.1; p.vx = Math.sign(b.vx) * 380; p.vy = -380; p.ground = false; sfx.tone(90, 0.3, 'sawtooth', 0.06); pop(p.x, p.y - 130, 'OOF!', '#ff8a3a', 12); }
            b.vx *= 0.85; continue;
          }
          const nx = dx / d, ny = dy / d;
          b.x = p.x + nx * (r + BALL_R); b.y = cy + ny * (r + BALL_R);
          const rvx = b.vx - p.vx, rvy = b.vy - p.vy, vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            const e = isHead ? 0.55 : 0.3;
            b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny;
            // A header in the air gets a push towards the other goal.
            if (isHead && !p.ground && ny < 0.3) { b.vx += p.face * 260; b.vy -= 120; }
            if (vn < -150) { sfx.tone(isHead ? 260 : 200, 0.05, 'triangle', 0.07); if (b.last !== p) p.power = Math.min(1, p.power + 0.08); }
            b.last = p; b.fire = 0;
          }
        }
      }
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > MAX_BALL) { b.vx *= MAX_BALL / sp; b.vy *= MAX_BALL / sp; }
      // Goal? The whole ball is past the line, under the bar.
      if (this.phase === 'play' && b.y > BAR_Y + BAR_T) {
        if (b.x < GOAL_W - BALL_R) this.scored(1);
        else if (b.x > W - GOAL_W + BALL_R) this.scored(0);
      }
    },

    /* ---------- Drawing ---------- */
    sideways() { return TOUCH && typeof innerWidth === 'number' && innerHeight > innerWidth * 1.05; },
    draw() {
      ctx.drawImage(cached('fb-pitch', W, H, paintPitch), 0, 0, W, H);
      if (this.phase === 'menu') { this.drawMenu(); return; }
      const b = this.ball;
      // Shadows.
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (const p of [this.p1, this.p2]) { const k = clamp(1 - (GROUND - p.y) / 300, 0.4, 1); ellipse(p.x, GROUND + 3, 30 * k, 6 * k); }
      const bk = clamp(1 - (GROUND - b.y) / 400, 0.3, 1); ellipse(b.x, GROUND + 3, 15 * bk, 4 * bk);
      drawPlayer(this.p1, b); drawPlayer(this.p2, b);
      for (const f of this.fx) { ctx.globalAlpha = clamp(f.life * (f.fire ? 3 : 1.5), 0, 1); ctx.fillStyle = f.c; ctx.fillRect(f.x - 3, f.y - 3, f.fire ? 7 : 5, f.fire ? 7 : 5); }
      ctx.globalAlpha = 1;
      drawBall(b, this.t);
      ctx.drawImage(cached('fb-goals', W, H, paintGoalFronts), 0, 0, W, H); // The goal posts and nets in front of the ball.
      if (this.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + this.flash + ')'; ctx.fillRect(0, 0, W, H); }
      this.drawHud();
      if (this.touchy) this.drawButtons();
      if (this.sideways()) {
        ctx.fillStyle = 'rgba(13,10,21,0.85)'; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#ffd56b'; ctx.font = font(22); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('TURN YOUR PHONE', W / 2, H / 2 - 20); ctx.fillText('SIDEWAYS ↻', W / 2, H / 2 + 22);
      }
    },
    drawHud() {
      const two = this.mode === 'two';
      // Scoreboard.
      ctx.fillStyle = 'rgba(13,10,21,0.82)'; roundRect(W / 2 - 150, 8, 300, 50, 8); ctx.fill();
      ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      ctx.font = font(22); ctx.fillStyle = '#f4ecdc';
      ctx.fillText(this.goals[0] + '-' + this.goals[1], W / 2, 34);
      ctx.font = font(10);
      ctx.fillStyle = this.p1.look.shirt; ctx.textAlign = 'right'; ctx.fillText(two ? 'P1' : 'YOU', W / 2 - 58, 26);
      ctx.fillStyle = this.p2.look.shirt; ctx.textAlign = 'left'; ctx.fillText(two ? 'P2' : this.rival.name, W / 2 + 58, 26);
      // Power bars under the names.
      for (const [p, x] of [[this.p1, W / 2 - 138], [this.p2, W / 2 + 58]]) {
        ctx.fillStyle = '#2a2240'; ctx.fillRect(x, 40, 80, 8);
        const full = p.power >= 1;
        ctx.fillStyle = full ? (Math.floor(this.t * 8) % 2 ? '#ff5a3a' : '#ffd56b') : '#ff8a3a';
        ctx.fillRect(x, 40, 80 * p.power, 8);
      }
      // The clock.
      ctx.fillStyle = 'rgba(13,10,21,0.82)'; roundRect(W / 2 - 46, 60, 92, 24, 6); ctx.fill();
      ctx.font = font(11); ctx.textAlign = 'center';
      const s = Math.ceil(this.clock);
      ctx.fillStyle = this.golden ? '#ffd56b' : s <= 10 ? '#ff6b9a' : '#f4ecdc';
      ctx.fillText(this.golden ? 'GOLDEN' : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'), W / 2, 73);
      if (!two) { ctx.font = font(8); ctx.fillStyle = '#a39abb'; ctx.fillText('ROUND ' + (this.round + 1) + ' OF 5', W / 2, 96); }
    },
    drawButtons() {
      for (const b of this.buttons()) {
        const on = (b.who === 1 ? this.p1 : this.p2).inp[b.act];
        ctx.globalAlpha = on ? 0.6 : 0.32;
        ctx.fillStyle = b.who === 1 ? '#13101c' : '#0f2a2a'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = on ? 0.95 : 0.7; ctx.strokeStyle = '#f4ecdc'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#f4ecdc'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (b.act === 'kick') { drawBall({ x: b.x, y: b.y, spin: 0, fire: 0 }, 0, b.r * 0.42); }
        else { ctx.font = font(Math.round(b.r * 0.55)); ctx.fillText(b.icon, b.x + (b.icon === '▲' ? 0 : 1), b.y + 2); }
      }
      ctx.globalAlpha = 1;
    },
    drawMenu() {
      ctx.fillStyle = 'rgba(13,10,21,0.55)'; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = font(30); ctx.lineJoin = 'round'; ctx.lineWidth = 8; ctx.strokeStyle = '#0d0a15';
      ctx.strokeText('FOOTBALL DUEL', W / 2, 62); ctx.fillStyle = '#ffd56b'; ctx.fillText('FOOTBALL DUEL', W / 2, 62);
      ctx.font = font(10); ctx.fillStyle = '#f4ecdc'; ctx.fillText('1 VS 1 · RUN, JUMP, KICK, SCORE', W / 2, 100);
      MENU.forEach((m, i) => {
        const sel = this.pick === i && !this.touchy;
        ctx.fillStyle = sel ? '#2a2240' : 'rgba(13,10,21,0.85)'; roundRect(m.x, m.y, m.w, m.h, 10); ctx.fill();
        ctx.strokeStyle = m.c; ctx.lineWidth = sel ? 4 : 2; ctx.stroke();
        ctx.font = font(16); ctx.fillStyle = m.c; ctx.fillText(m.label, W / 2, m.y + 26);
        ctx.font = font(8); ctx.fillStyle = '#a39abb'; ctx.fillText(m.sub, W / 2, m.y + 52);
      });
      // The five rivals in a row.
      RIVALS.forEach((r, i) => {
        const x = W / 2 - 220 + i * 110, y = 418;
        const p = makePlayer(1, r); p.x = x; p.y = y; p.face = -1;
        ctx.save(); ctx.translate(x, y); ctx.scale(0.5, 0.5); ctx.translate(-x, -y); drawPlayer(p, { x: W / 2, y: 200 }); ctx.restore();
        ctx.font = font(7); ctx.fillStyle = '#f4ecdc'; ctx.fillText(r.name, x, y + 12);
      });
      ctx.font = font(7); ctx.fillStyle = '#a39abb';
      ctx.fillText(this.touchy ? 'TAP A MODE' : 'PRESS 1 OR 2, OR ARROWS + SPACE', W / 2, 330);
    },
  };
  const MENU = [
    { mode: 'cup', x: W / 2 - 200, y: 130, w: 400, h: 72, label: 'CUP', sub: 'BEAT 5 RIVALS IN A ROW', c: '#b8e65c' },
    { mode: 'two', x: W / 2 - 200, y: 218, w: 400, h: 72, label: '2 PLAYERS', sub: 'PLAY A FRIEND ON ONE DEVICE', c: '#5ce1e6' },
  ];

  /* ---------- Painting helpers ---------- */
  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function ellipse(x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2); ctx.fill(); }

  // The stadium, painted once.
  function paintPitch(g) {
    const sky = g.createLinearGradient(0, 0, 0, 200);
    sky.addColorStop(0, '#16123a'); sky.addColorStop(1, '#35306b');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // Floodlights.
    for (const x of [90, W - 90]) {
      g.fillStyle = '#2a2650'; g.fillRect(x - 3, 30, 6, 120);
      g.fillStyle = '#fff6c8'; for (let i = 0; i < 4; i++) g.fillRect(x - 22 + i * 12, 18, 9, 9);
      const glow = g.createRadialGradient(x, 24, 4, x, 24, 90); glow.addColorStop(0, 'rgba(255,246,200,0.45)'); glow.addColorStop(1, 'rgba(255,246,200,0)');
      g.fillStyle = glow; g.fillRect(x - 90, 0, 180, 120);
    }
    // The crowd: rows of little heads in the stands.
    g.fillStyle = '#231e48'; g.fillRect(0, 150, W, 150);
    const cols = ['#ff8a3a', '#5ce1e6', '#ffd56b', '#ff6b9a', '#b8e65c', '#f4ecdc', '#a78bfa'];
    let s = 7;
    const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let row = 0; row < 7; row++) {
      const y = 162 + row * 19;
      g.fillStyle = row % 2 ? '#2b2552' : '#2f2959'; g.fillRect(0, y + 6, W, 13);
      for (let x = 6 + (row % 2) * 7; x < W; x += 14) {
        if (r() < 0.12) continue;
        g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(x - 4, y + 4, 8, 8);
        g.fillStyle = ['#f2c9a0', '#c98d62', '#8a5a3a', '#6b4226'][Math.floor(r() * 4)]; g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill();
      }
    }
    // Advert boards.
    g.fillStyle = '#0d0a15'; g.fillRect(0, 296, W, 26);
    g.font = font(10); g.textBaseline = 'middle'; g.textAlign = 'center';
    const ads = ['JURTU.COM', 'PLAY FREE', 'JURTU.COM', 'NO DOWNLOAD', 'JURTU.COM'];
    ads.forEach((t, i) => { const x = 80 + i * 160; g.fillStyle = i % 2 ? '#5ce1e6' : '#ffd56b'; g.fillText(t, x, 310); });
    // The grass, in stripes.
    for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? '#3f9b3c' : '#47a844'; g.fillRect(i * W / 10, 322, W / 10 + 1, H - 322); }
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 322, W, 6);
    // Lines.
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(W / 2, 330); g.lineTo(W / 2, GROUND + 40); g.stroke();
    g.beginPath(); g.ellipse(W / 2, GROUND - 6, 90, 20, 0, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(GOAL_W, 334); g.lineTo(GOAL_W, GROUND + 40); g.moveTo(W - GOAL_W, 334); g.lineTo(W - GOAL_W, GROUND + 40); g.stroke();
    g.beginPath(); g.moveTo(0, GROUND + 18); g.lineTo(W, GROUND + 18); g.stroke();
    // The backs of the goals (behind the players): the net.
    for (const left of [true, false]) {
      const x0 = left ? 0 : W - GOAL_W;
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x0, BAR_Y, GOAL_W, GROUND - BAR_Y);
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1;
      for (let x = x0; x <= x0 + GOAL_W; x += 8) { g.beginPath(); g.moveTo(x, BAR_Y); g.lineTo(x, GROUND); g.stroke(); }
      for (let y = BAR_Y; y <= GROUND; y += 8) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + GOAL_W, y); g.stroke(); }
    }
  }
  // The posts and crossbars, drawn over the ball.
  function paintGoalFronts(g) {
    for (const left of [true, false]) {
      const post = left ? GOAL_W - 4 : W - GOAL_W - 4;
      g.fillStyle = '#f4f4f4'; g.fillRect(left ? 0 : W - GOAL_W, BAR_Y, GOAL_W, BAR_T); g.fillRect(post, BAR_Y, 8, GROUND - BAR_Y + 4);
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(left ? 0 : W - GOAL_W, BAR_Y + BAR_T - 3, GOAL_W, 3); g.fillRect(post + 5, BAR_Y, 3, GROUND - BAR_Y + 4);
    }
  }

  function drawBall(b, t, r = BALL_R) {
    ctx.save(); ctx.translate(b.x, b.y);
    if (b.fire > 0) { ctx.fillStyle = 'rgba(255,120,40,0.45)'; ctx.beginPath(); ctx.arc(0, 0, r * 1.7, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.clip();
    // Patches that turn with the ball.
    b.rot = (b.rot || 0) + (b.spin || 0) / 60;
    ctx.rotate(b.rot);
    ctx.fillStyle = '#1b1b22';
    const patch = (x, y, s) => { ctx.beginPath(); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 - Math.PI / 2; ctx.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); } ctx.closePath(); ctx.fill(); };
    patch(0, 0, r * 0.38);
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 - Math.PI / 2; patch(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95, r * 0.3); }
    ctx.restore();
    ctx.strokeStyle = '#1b1b22'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2); ctx.stroke();
  }

  function drawPlayer(p, ball) {
    const L = p.look, f = p.face, x = p.x, y = p.y;
    const hipY = y - HIP_UP;
    const run = p.ground && Math.abs(p.vx) > 20 ? Math.sin(p.x * 0.09) : 0;
    ctx.lineCap = 'round';
    // The standing leg (behind) and the kicking leg (in front).
    const ft = foot(p);
    ctx.strokeStyle = L.skin; ctx.lineWidth = 8;
    const back = { x: x - f * 8 + run * 8 * f, y: p.ground ? y - 4 : y - 10 };
    ctx.beginPath(); ctx.moveTo(x - f * 5, hipY); ctx.lineTo(back.x, back.y); ctx.stroke();
    ctx.fillStyle = '#16161c'; ctx.beginPath(); ctx.ellipse(back.x + f * 4, back.y + 1, 9, 5, 0, 0, Math.PI * 2); ctx.fill();
    const fr = p.kickT >= 0 ? ft : { x: x + f * 8 - run * 8 * f, y: p.ground ? y - 4 : y - 12 };
    ctx.strokeStyle = L.skin; ctx.beginPath(); ctx.moveTo(x + f * 4, hipY); ctx.lineTo(fr.x, fr.y); ctx.stroke();
    ctx.fillStyle = L === YOU || L === P2 ? '#16161c' : '#16161c'; ctx.beginPath(); ctx.ellipse(fr.x + f * 5, fr.y + 1, 10, 5.5, p.kickT >= 0 ? -f * 0.5 : 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = L.shirt === '#ffd23a' ? '#ff5a3a' : '#ffd56b'; ctx.fillRect(fr.x + f * 1, fr.y - 2, 4, 2);
    // Shorts and shirt.
    ctx.fillStyle = L.shorts; roundRect(x - 14, hipY - 8, 28, 13, 4); ctx.fill();
    ctx.fillStyle = L.shirt; roundRect(x - 16, y - BODY_UP - 18, 32, 28, 9); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x - 2, y - BODY_UP - 16, 4, 24);
    // Arm swinging.
    ctx.strokeStyle = L.skin; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(x - f * 10, y - BODY_UP - 10); ctx.lineTo(x - f * (16 + run * 6), y - BODY_UP + 6 - (p.ground ? 0 : 14)); ctx.stroke();
    // The big head.
    const hy = y - HEAD_UP;
    ctx.fillStyle = L.skin; ctx.beginPath(); ctx.arc(x, hy, HEAD_R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2; ctx.stroke();
    drawHair(L, x, hy, f);
    // Ear.
    ctx.fillStyle = L.skin; ctx.beginPath(); ctx.arc(x - f * 22, hy + 2, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 1.5; ctx.stroke();
    // Eye that follows the ball.
    const ex = x + f * 12, ey = hy - 2;
    if (p.stun > 0) {
      ctx.strokeStyle = '#16161c'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(ex - 5, ey - 5); ctx.lineTo(ex + 5, ey + 5); ctx.moveTo(ex + 5, ey - 5); ctx.lineTo(ex - 5, ey + 5); ctx.stroke();
      ctx.fillStyle = '#ffd56b';
      for (let i = 0; i < 3; i++) { const a = performance.now() / 200 + i * 2.1; ctx.fillRect(x + Math.cos(a) * 26 - 3, hy - 36 + Math.sin(a) * 6 - 3, 6, 6); }
    } else {
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(ex, ey, 8, p.blink > 0 ? 1.5 : 9, 0, 0, Math.PI * 2); ctx.fill();
      if (p.blink <= 0) {
        const a = Math.atan2(ball.y - ey, ball.x - ex);
        ctx.fillStyle = '#16161c'; ctx.beginPath(); ctx.arc(ex + Math.cos(a) * 3.5, ey + Math.sin(a) * 4, 4, 0, Math.PI * 2); ctx.fill();
      }
      // Eyebrow.
      ctx.strokeStyle = L.hair === '#f4f4f4' ? '#888' : L.hair; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(ex - 8, ey - 13 + (p.kickT >= 0 ? 2 : 0)); ctx.lineTo(ex + 7, ey - 11 - (p.kickT >= 0 ? 2 : 0)); ctx.stroke();
    }
    // Mouth.
    ctx.strokeStyle = '#7a2a2a'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    if (p.kickT >= 0 || !p.ground) ctx.arc(x + f * 14, hy + 15, 4, 0, Math.PI * 2); else { ctx.moveTo(x + f * 6, hy + 15); ctx.quadraticCurveTo(x + f * 13, hy + 19, x + f * 20, hy + 13); }
    ctx.stroke();
  }
  function drawHair(L, x, hy, f) {
    ctx.fillStyle = L.hair;
    switch (L.style) {
      case 'bowl': ctx.beginPath(); ctx.arc(x, hy - 2, HEAD_R + 2, Math.PI, Math.PI * 2); ctx.lineTo(x + f * (HEAD_R + 2), hy - 6); ctx.lineTo(x - f * (HEAD_R + 2), hy + 6); ctx.fill(); break;
      case 'flat': ctx.beginPath(); ctx.arc(x, hy, HEAD_R + 1, Math.PI * 1.08, Math.PI * 1.92); ctx.closePath(); ctx.fill(); ctx.fillRect(x - HEAD_R + 4, hy - HEAD_R - 3, HEAD_R * 2 - 8, 10); break;
      case 'spikes':
        ctx.beginPath(); ctx.arc(x, hy, HEAD_R + 1, Math.PI * 1.05, Math.PI * 1.95); ctx.closePath(); ctx.fill();
        for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(x + i * 11 - 7, hy - HEAD_R + 8); ctx.lineTo(x + i * 11 - f * 6, hy - HEAD_R - 12 + Math.abs(i) * 3); ctx.lineTo(x + i * 11 + 7, hy - HEAD_R + 8); ctx.fill(); }
        break;
      case 'bun':
        ctx.beginPath(); ctx.arc(x, hy, HEAD_R + 1, Math.PI * 1.02, Math.PI * 1.98); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.arc(x - f * 18, hy - HEAD_R - 2, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(x - f * 30 - 4, hy - 10, 8, 30);
        break;
      case 'mohawk':
        ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.beginPath(); ctx.arc(x, hy, HEAD_R, Math.PI * 1.1, Math.PI * 1.9); ctx.closePath(); ctx.fill();
        ctx.fillStyle = L.hair;
        for (let i = -3; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(x + i * 8, hy - HEAD_R + 2); ctx.lineTo(x + i * 8 - f * 6, hy - HEAD_R - 18); ctx.lineTo(x + i * 8 + 8, hy - HEAD_R + 2); ctx.fill(); }
        // A headband.
        ctx.fillStyle = '#ff5a3a'; ctx.fillRect(x - HEAD_R + 1, hy - 18, HEAD_R * 2 - 2, 6);
        break;
    }
  }

  /* ---------- Fingers and the mouse ---------- */
  const cv = typeof document !== 'undefined' && typeof document.getElementById === 'function' && document.getElementById('cv');
  if (cv && !window.FB_NO_DOM) {
    const mine = () => { const c = Arcade.current(); return c && c.id === 'football' && Arcade.playing(); };
    const toGame = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; };
    cv.addEventListener('pointerdown', (e) => { if (!mine()) return; if (e.pointerType === 'touch') game.touchy = true; game.touch('down', e.pointerId, toGame(e)); });
    cv.addEventListener('pointermove', (e) => { if (mine() && game.fingers.has(e.pointerId)) game.touch('move', e.pointerId, toGame(e)); });
    const up = (e) => game.touch('up', e.pointerId);
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  }

  // For tests: ?fbtest puts the game on window.FB.
  game._t = { RIVALS, MENU, foot };
  if (typeof location !== 'undefined' && /[?&]fbtest/.test(location.search)) window.FB = game;
  Arcade.register('football', game);
})();
