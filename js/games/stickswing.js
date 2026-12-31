/* Stick Swing (game id "stickswing"). Loaded on demand by js/arcade.js the first time the game is opened.
   Short levels with a finish line. A stickman swings from hook to hook. One button:
   - HOLD: throw the rope to the lit hook and swing. (Held in the air, it hooks on as soon as a hook is close enough.)
   - LET GO: fly.
   Fall below the picture and the level starts again at once. Cross the chequered line, at any height, and the next one opens.

   Everything in the world is measured in metres, y down (higher up is a smaller y). The stickman is a ball of radius BODY for
   the rules; the rest of him is only for show.

   What a level is made of (written as text, see LEVELS, turned into things by build()):
   - hooks: points to swing from. Some move, some go round on a wheel, and hooks of ice break soon after you grab them.
   - bars, each a line with round ends:  bar = solid, you bounce off it.  pad = a spring, shoots you away.  spike = you fall.
     Some move, some spin.
   - fans that blow you up, cannons that shoot you where they point at the next press, and rings that make you fast.

   Everything that decides the game is in reset(), update() and press() and uses only + - * / and Math.sqrt, with no dice at
   all: the same presses at the same times always give the same run. What is only for show has dice of its own (fizz). So the
   game can be on Jurtu TV later (see README, "Jurtu TV"). */
(function () {
  'use strict';
  const { clamp, sfx, cached } = Arcade;

  /* ---------- How it moves ---------- */
  const R = {
    G: 23,        // Gravity.
    REACH: 10.5,  // How far away a hook can be.
    LONG: 7,      // The rope is pulled in to at most this,
    PULL: 0.9,    // and always to this part of what it was, which makes a catch feel springy.
    REEL: 4,      // How fast it is pulled in.
    SOFT: 30, TUG: 11, // The rope gives a little: how fast it stops you flying outwards, and how fast it pulls you back in.
    KEEP: 0.88,   // How much of the speed is turned along the circle at a catch, so a catch never feels like a stop.
    PUSH: 6, CRUISE: 14.5, FAST: 20, // A little push along the way below CRUISE, a brake above FAST.
    THROW: 1.07, LIFT: 1.4,          // What letting go adds.
    TOP: 25,      // Never faster than this.
    BODY: 0.46, BAR: 0.24,
    BOUNCE: 0.72, BUMP: 5.5,         // Off a bar: this part of the speed into it comes back, but at least BUMP.
    SPRING: 17.5,                    // Off a pad.
    ICE: 1.7,                        // Seconds until a hook of ice breaks, from the moment you grab it.
    BLOW: 12, HARD: 5, MOST: 75, ON: 5, // A fan: how fast it wants you to go up, how hard it tries, and the most it can do. ON: it carries you on to the right at least this fast.
    MOUTH: 2.3, SHOT: 19,            // A cannon: how near you have to come to get in, and how fast you come out.
    RING: 1.6, BOOST: 19,            // A ring: how far from its middle it still works, and how fast you fly on.
  };

  // A smooth to and fro between -1 and 1, once per p = 0..1, without Math.sin.
  const wave = (p) => { p -= Math.floor(p); return p < 0.5 ? 16 * p * (0.5 - p) : -16 * (p - 0.5) * (1 - p); };
  // The point on a circle for a turn of p = 0..1, without Math.sin and Math.cos.
  const turn = (p) => {
    p = (p - Math.floor(p)) * 4; const q = Math.floor(p), a = (p - q) * 0.7853981634, a2 = a * a, u = a * (1 + a2 * (1 / 3 + a2 * (2 / 15 + a2 * (17 / 315 + a2 * 62 / 2835)))), d = 1 + u * u, c = (1 - u * u) / d, s = 2 * u / d;
    return q === 0 ? [c, s] : q === 1 ? [-s, c] : q === 2 ? [-c, -s] : [s, -c];
  };

  // From a level's text to its things. The text is read from left to right with a cursor that starts where the stickman stands.
  // In the text y is up. "h x y" moves the cursor by x, y and puts a hook there; everything else is placed from the cursor.
  //   h x y            hook                         . x y          only move the cursor
  //   b x y X Y        bar from x, y to X, Y        p x y X Y [s]  pad (s: how strong, 1 is normal)     k x y X Y  spikes
  //   r x y half T     bar that spins, one turn in T seconds (minus: the other way)      R: the same with spikes
  //   i x y [s]        hook of ice, breaks s seconds after you grab it (moves the cursor, like h)
  //   o x y R n T [from]   wheel with n hooks, R metres from its middle, one turn in T seconds (minus: the other way). The cursor goes to its middle
  //   w x y half up [s]    fan at x, y, as wide as half to both sides, that blows you up for up metres (s: how strong, 1 is normal)
  //   c x y deg [to T [from]]   cannon that points deg degrees up from straight ahead (90: straight up), or swings from deg to to and back in T seconds
  //   g x y X Y [s]    ring that sends you on in the direction X, Y
  //   G s              how heavy everything is in this level. 1 is normal
  //   f x              the finish line
  //   any of them but o and G + "@x y T [from]"  moves to and fro by x, y in T seconds, starting at from = 0..1 of the way round
  function build(text) {
    const L = { hooks: [], bars: [{ kind: 'start', x: -1.35, y: 1.29, ax: -1.75, ay: 0, bx: 1.75, by: 0, mx: 0, my: 0, T: 0, ph: 0, spin: 0 }], wheels: [], fans: [], guns: [], rings: [], g: 1, end: 0, low: [], from: -6 };
    let cx = 0, cy = 0;
    for (const part of text.split(';')) {
      const [what, way] = part.split('@'), w = what.trim().split(/\s+/), k = w[0], n = w.slice(1).map(Number), m = way ? way.trim().split(/\s+/).map(Number) : [0, 0, 0, 0];
      if (!k) continue;
      const mv = { mx: m[0], my: -m[1], T: m[2], ph: m[3] || 0 };
      if (k === 'h' || k === 'i') { cx += n[0]; cy -= n[1]; L.hooks.push({ x: cx, y: cy, ...mv, ...(k === 'i' && { ice: n[2] || R.ICE }) }); }
      // A wheel's hooks: R says that they go round. mx and my: how far they get from its middle.
      else if (k === 'o') { cx += n[0]; cy -= n[1]; const o = { x: cx, y: cy, R: n[2], mx: n[2], my: n[2], T: n[4] }; L.wheels.push({ ...o, ph: n[5] || 0, n: n[3] }); for (let i = 0; i < n[3]; i++) L.hooks.push({ ...o, on: L.wheels.length, ph: (n[5] || 0) + i / n[3] }); }
      else if (k === 'w') L.fans.push({ x: cx + n[0], y: cy - n[1], half: n[2], up: n[3], pow: n[4] || 1, ...mv });
      else if (k === 'c') { const to = n[3] === undefined ? n[2] : n[3]; L.guns.push({ x: cx + n[0], y: cy - n[1], p: -(n[2] + to) / 720, sw: (to - n[2]) / 720, sT: n[4] || 1, sp: n[5] || 0, ...mv }); }
      else if (k === 'g') { const d = Math.sqrt(n[2] * n[2] + n[3] * n[3]); L.rings.push({ x: cx + n[0], y: cy - n[1], dx: n[2] / d, dy: -n[3] / d, pow: n[4] || 1, ...mv }); }
      else if (k === 'G') L.g = n[0];
      else if (k === '.') { cx += n[0]; cy -= n[1]; }
      else if (k === 'f') L.end = cx + n[0];
      else if (k === 'r' || k === 'R') L.bars.push({ kind: k === 'r' ? 'bar' : 'spike', x: cx + n[0], y: cy - n[1], ax: -n[2], ay: 0, bx: n[2], by: 0, spin: n[3], ...mv, ph: n[4] || 0 });
      else { const x = (n[0] + n[2]) / 2, y = -(n[1] + n[3]) / 2; L.bars.push({ kind: k === 'b' ? 'bar' : k === 'p' ? 'pad' : 'spike', x: cx + x, y: cy + y, ax: n[0] - x, ay: -n[1] - y, bx: n[2] - x, by: -n[3] - y, spin: 0, pow: n[4] || 1, ...mv }); }
    }
    // How low you may fall, for every metre of the way: a good bit below everything that is near.
    for (let x = L.from; x <= L.end + 14; x++) {
      let y = -1e9;
      for (const h of L.hooks) if (Math.abs(h.x - x) < 11) y = Math.max(y, h.y + Math.abs(h.my) + 11.5);
      for (const b of L.bars) if (Math.abs(b.x - x) < 9 + Math.abs(b.ax)) y = Math.max(y, b.y + Math.max(b.ay, b.by) + Math.abs(b.my) + 4);
      for (const o of [...L.fans, ...L.guns, ...L.rings]) if (Math.abs(o.x - x) < 9 + Math.abs(o.mx)) y = Math.max(y, o.y + Math.abs(o.my) + (o.up ? 4 : 9)); // Below a fan there is nothing anymore.
      L.low.push(y);
    }
    for (let i = 1; i < L.low.length; i++) if (L.low[i] < -1e8) L.low[i] = L.low[i - 1];
    return L;
  }
  const lowAt = (L, x) => { const p = clamp(x - L.from, 0, L.low.length - 1.001), i = Math.floor(p); return L.low[i] + (L.low[i + 1] - L.low[i]) * (p - i); };
  // Where a thing is at the time t, and (for bars) the way it points.
  const at = (o, t) => {
    if (!o.T) return [o.x, o.y]; if (o.R) { const [c, s] = turn(t / o.T + o.ph); return [o.x + o.R * c, o.y + o.R * s]; }
    const w = wave(t / o.T + o.ph); return [o.x + o.mx * w, o.y + o.my * w];
  };
  const aims = (c, t) => turn(c.sw ? c.p + c.sw * wave(t / c.sT + c.sp) : c.p); // Which way a cannon points.
  const ends = (b, t) => {
    const [x, y] = at(b, t); if (!b.spin) return [x + b.ax, y + b.ay, x + b.bx, y + b.by];
    const [c, s] = turn(t / b.spin + b.ph); return [x + b.ax * c, y + b.ax * s, x + b.bx * c, y + b.bx * s];
  };

  /* ---------- The levels ---------- How they are written: see build() in 1-rules.js. tip: a line at the start, where something is new. */
  const LEVELS = [
    // 1-10: hooks, bars and pads.
    { map: 'b 4 -7 27 -7; h 4.5 4.5; h 8 0; h 8 0; f 8' },
    { map: 'h 4.5 4.5; h 8 1.5; h 8 -2; h 8 1.5; f 8' },
    { map: 'h 4.5 4.5; h 8 0; p 5 -8 12 -8; h 15 2; f 8', tip: 'YELLOW SHOOTS YOU UP' },
    { map: 'h 4.5 4.5; h 7.5 2; b -2.5 -9 2.5 -9; h 7.5 2; b -2.5 -9 2.5 -9; h 7.5 2; b -2.5 -9 2.5 -9; h 8 2; b -2.5 -9 2.5 -9; h 8 -1; f 8' },
    { map: 'h 4.5 4.5; p 4 -8 12 -8; p 16 -8 24 -8; p 28 -8 36 -8; h 40 1; f 8' },
    { map: 'h 4.5 4.5; b 4 3 27 3; b 9 -9 13 -9; h 8 0; h 8 0; b 5 -9 9 -9; h 8 0; f 9' },
    { map: 'h 4.5 4.5; h 8 -2.5; b 4 -6 9 -9; h 8 -3; b 4 -6 9 -9; h 8 -3; b 4 -6 9 -9; h 8 -3; p 4 -9 11 -9; h 15 1; f 8' },
    { map: 'h 4.5 4.5; h 8 0; b 5.5 1.5 5.5 9; b 5.5 -5 5.5 -11; h 11 0; b 5.5 2.5 5.5 10; b 5.5 -4.5 5.5 -10; h 11 0; f 8' },
    { map: 'h 4.5 4.5; h 8 0; b 4.5 -5 4.5 -15; p 5.5 -15.5 13.5 -15.5 1.4; b 14.5 -8 14.5 -15; h 18 0; h 8 1; f 8' },
    { map: 'h 4.5 4.5; h 8 1; b 4 3 14 3; h 8.5 0; p 4 -8 12 -8; h 14.5 1; b 5.5 3 5.5 10; b 5.5 -6 5.5 -11; h 11 0; h 8 -2; f 9' },
    // 11-20: walls, shafts, big swings, and hooks that move.
    { map: 'h 4.5 4.5; b 6 0 10 0; b 6 0 8 3.4; b 10 0 8 3.4; h 14 0; b 5 -9 9 -9; b 5 -9 7 -5.6; b 9 -9 7 -5.6; h 14 0; b 5 1 9 1; b 5 1 7 4.4; b 9 1 7 4.4; h 14 0; f 8' },
    { map: 'h 4.5 4.5; p 3.5 -8 12 -8 1.25; b 13 -8 13 -4; h 14.5 3.5; p 3.5 -8 12 -8 1.25; b 13 -8 13 -4; h 14.5 3.5; h 8 0; f 8' },
    { map: 'h 4.5 4.5; h 8 0; b 5 -5 12 -9; b 12 -9 20 -12; b 20 -12 28 -13; p 28.6 -13 32 -12.4 1.1; h 38 -6; h 8 0; f 8' },
    { map: 'h 5 6; h 11.5 0; h 11.5 0; h 11.5 0; h 11.5 0; f 11' },
    { map: 'h 4.5 4.5; p 3.5 -8 13 -8; p 17 -6.5 27 -6.5; p 31 -5 41 -5; h 44 4; f 9' },
    { map: 'h 4.5 4.5; h 8.5 0 @ 0 2 3.6; h 8.5 0; h 8.5 0 @ 0 2 3.6 0.5; h 8.5 0; f 8', tip: 'SOME HOOKS MOVE' },
    { map: 'h 4.5 4.5; h 12 0 @ 4 0 4 0.5; h 12 0; b 4 -9 9 -9; h 13 1 @ 4 0 4 0.5; h 12 0; f 9' },
    { map: 'h 4 3.5; h 5 0; h 5 1; h 5 1; h 5 -1; h 5 -1; h 5 1; h 5 1; h 5 -1; f 7' },
    { map: 'h 4.5 4.5; b 4 3 14 3; b 6 -8 6 -14; h 8 0; b 7 3 7 -2; h 7 -4; b 5 -8 12 -8; h 8 0; b 5 -5 5 -8; b 5 0 5 6; h 9 3; b 4 3 14 3; h 8 0; f 9' },
    { map: 'h 4.5 4.5; h 9 1 @ 0 2 3.4; b 5 4 5 12; b 5 -4 5 -10; h 10 1; p 4.5 -9 11 -9; b 6 5 13 5; h 15 0; h 9 -2 @ 3 0 3.6; h 10 -1; f 8' },
    // 21-30: things that turn and move.
    { map: 'h 4.5 4.5; h 8 0; r 7 -3 2.6 3.2; h 14 0; r 7 -2 2.6 -3.2; h 14 0; r 7 -4 2.6 2.6; h 14 0; f 9', tip: 'WATCH THE SPINNERS' },
    { map: 'h 4.5 4.5; p 5 -8 11 -8 @ 0 1.5 3; p 17 -8 24 -8 @ 2.5 0 3.6; h 28 0; h 8 1; f 8' },
    { map: 'h 4.5 4.5; h 8 1; r 7 -2 2.6 2.8; h 13 1 @ 0 2 3; p 5 -10 11 -10 1.2; b 8 2 8 9 @ 0 2 2.6; h 14 -1; h 9 -2 @ 3 0 3.4; r 8 -3 2.4 -2.4; h 14 0; f 9' },
    { map: 'h 4.5 4.5; p 5 -8 32 -8; r 10 0 2.4 2.8; r 18 1 2.4 -2.8; r 26 0 2.4 2.8; h 35 0; h 8 0; f 8' },
    { map: 'h 4.5 4.5; h 8 0; b 5.5 3 5.5 10 @ 0 2.5 2.6; b 5.5 -4 5.5 -11 @ 0 2.5 2.6; h 11 0; b 5.5 3 5.5 10 @ 0 2.5 2.2 0.5; b 5.5 -4 5.5 -11 @ 0 2.5 2.2; h 11 0; b 5.5 2 5.5 10 @ 0 2.5 2.4 0.5; b 5.5 -5 5.5 -11 @ 0 2.5 2.4 0.5; h 11 0; f 8' },
    { map: 'h 4.5 4.5; p 5 -8 11 -8 1.4; h 14 8; h 8 -2; p 5 -10 11 -10 1.4; h 15 5; h 8 0; f 8' },
    { map: 'h 4.5 7; b 6 -2 10 -5; b 15 -8 11 -11; b 6 -13 10 -16; . 12 -17; h 5 -1; h 8 0; p 5 -8 11 -8; h 14 2; f 8' },
    { map: 'h 5 5 @ 2 0 3; h 9 1 @ 0 2 3; h 9 1 @ 2 0 3; h 9 0 @ 0 2 3; h 9 0 @ 2 0 3; h 9 0 @ 0 2 3; f 9' },
    { map: 'h 4.5 4.5; h 8 0; r 8 -4 3 5; r 8 -4 3 5 0.25; h 16 0; r 8 -1 3 -5; r 8 -1 3 -5 0.25; h 16 0; h 8 1; f 8' },
    { map: 'h 4.5 4.5; h 8 3 @ 0 4 5 0.6; b 5 -9 5 2.5; h 9 4; h 9 -3 @ 0 4 5; b 5 0 5 10; b 5 -12 5 -17; h 9 -3; h 8 0; f 8' },
    // 31-40: red is bad.
    { map: 'h 4.5 4.5; k 3 -8.5 14 -8.5; h 8 0; h 8 1; k 4 -9.5 14 -9.5; h 8 0; h 8 0; k 4 4 14 4; h 8 0; f 8', tip: 'DO NOT TOUCH RED' },
    { map: 'h 4.5 4.5; k 4 3 24 3; h 8 -0.5; h 8 -0.5; h 8 0; k 4 -8 8 -8; h 8 1; f 8' },
    { map: 'h 4.5 4.5; h 8 0; k 6 2 6 8; k 6 -5 6 -11; h 12 0; k 6 1.5 6 8; k 6 -5.5 6 -11; h 12 0; f 9' },
    { map: 'h 4.5 4.5; h 8 0; k 5.5 -10 5.5 -7 @ 0 1.6 2.6; h 10 0; k 5.5 4 5.5 1 @ 0 1.6 2.6; h 10.5 0; k 5.5 -10 5.5 -7 @ 0 1.6 2.2; h 10.5 0; f 8' },
    { map: 'h 4.5 4.5; h 8 0; R 7 -7.5 1.8 3; h 14 1; R 7 0.5 1.8 -3; h 14 0; R 7 -7.5 1.8 2.6; h 14 0; f 8' },
    { map: 'h 4.5 4.5; p 4.5 -8.5 11 -8.5; k 12 -9 17 -9; p 18 -8 25 -8; k 26 -9 30 -9; h 29 0; h 8 1; f 8' },
    { map: 'h 4 3.5; k 3 2.5 24 2.5; k 5 -7 24 -7; h 5 0; h 5 0; h 5 0; h 5 0; k 4 3 4 0.5; h 8 -1; f 8' },
    { map: 'h 4.5 4.5; p 4 -8 12 -8 1.25; k 13 -8 13 -4; h 15 4; k 1.5 -9 4 -9; p 5 -8 13 -8 1.25; k 14 -8 14 -4; k 9 6 13 6; h 16 4; h 8 0; f 8' },
    { map: 'h 5 6; h 11 0; k 5.5 -9 5.5 -6.5; h 11 -1; k 5.5 4.5 5.5 1; h 11 0 @ 0 2 3; k 5 -10 12 -10; h 11 1; k 5.5 -11 5.5 -7; h 11 0; f 11' },
    { map: 'h 4.5 4.5; h 8 1 @ 0 2 3; R 7 -6.5 1.8 3; h 13 0; p 4.5 -9 10 -9 1.2; k 11 -9.5 14 -9.5; h 15 1; h 9 -1 @ 3 0 3.2; k 5 3 5 9 @ 0 1.2 2; k 5 -7 5 -12 @ 0 1.2 2; h 11 0; r 7 -3 2.4 2.6; h 13 0; h 8 1; f 9' },
    // 41-50: the fair. Hooks that go round on wheels.
    { map: 'h 4.5 4.5; h 8 0; o 11 0 3 4 6; h 11 0; f 8', tip: 'THESE HOOKS GO ROUND' },
    { map: 'h 4.5 4.5; o 10.5 0.5 3 4 6; o 13 0 3 4 -6; h 11 0; f 8' },
    { map: 'h 4.5 4.5; h 8 1; o 10.5 3 3 3 5; o 11 4 3 3 5; h 10 2; f 8' },
    { map: 'h 4.5 4.5; h 8 0; o 13 2 5 6 -9; b 9.5 -14 9.5 -4.5; h 18 1; f 8' },
    { map: 'h 4.5 4.5; h 8 0; o 10 0 1.5 2 2.4; o 10 1 1.5 2 -2.4; o 10 -1 1.5 2 2.4; h 9 0; f 8' },
    { map: 'h 4.5 4.5; p 4 -8 11 -8; o 17 1 3 4 6; p 6 -10 13 -10; o 19 0 3 4 -6; f 10' },
    { map: 'h 4.5 4.5; o 10.5 1 3 4 6; r 7 -3 2.6 3; o 14.5 0 3 4 -6; r 7.5 -3 2.6 -3; h 14 0; f 8' },
    { map: 'h 4.5 4.5; h 8 0; o 10.5 0 3 4 6; b 6 4 6 11; b 6 -4.5 6 -12; h 12 0; o 11 0 3 4 -6; f 10' },
    { map: 'h 4.5 4.5; k 6 -9.6 30 -9.6; o 10.5 0 3 5 7; o 11 0 3 5 -7; h 11 0; f 8' },
    { map: 'h 4.5 4.5; h 8 1; o 14 4 6 8 -12; b 10.5 -16 10.5 -5; h 18 1; o 11 -2 3 3 5; f 10' },
    // 51-60: the windmills. Fans.
    { map: 'h 4.5 4.5; h 8 0; w 9 -10 3.6 11; h 18 0; f 8', tip: 'FANS BLOW YOU UP' },
    { map: 'h 4.5 4.5; w 9 -9 3 9; w 17 -9 3 9; w 25 -9 3 9; h 33 0; f 8' },
    { map: 'h 4.5 4.5; h 8 0; b 5 -6 5 -14; w 9.5 -12 3.5 22; b 14 -14 14 5; h 9.5 13; h 9 -1; f 8' },
    { map: 'h 4.5 4.5; h 8 0; b 5 3.5 20 2; w 9 -9 3 10; w 17 -9 3 10; h 26 0; h 8 1; f 8' },
    { map: 'h 4.5 4.5; w 9 -9 3.2 10; w 17 -6 3.2 10; w 25 -3 3.2 10; h 33 7; h 8 0; f 8' },
    { map: 'h 4.5 4.5; h 8 0; w 10 -9 3.4 10 @ 1.5 0 4; w 19.4 -9 3.4 10 @ 1.5 0 4 0.5; h 28 0; f 8' },
    { map: 'h 4.5 4.5; h 8 0; w 10 -9 4 11; r 10 -2.5 1.8 3; h 19 0; w 10 -9 4 11; r 10 -2.5 1.8 -3; h 19 0; f 8' },
    { map: 'h 4.5 4.5; h 8 0; w 9 -10 3.4 7; k 5 5 14 5; h 18 0; w 9 -10 3.4 7; k 5 5 14 5; h 18 0; f 8' },
    { map: 'h 4.5 4.5; h 8 0; w 8 -9 2.5 11; b 12 -11 12 -2; b 12 5 12 12; w 17 -9 2.5 9; b 21 -11 21 -3; b 21 4 21 12; h 26 0; f 8' },
    { map: 'h 4.5 4.5; h 8 1; w 10 -10 3 12; b 14 -13 14 -1; o 20 1 3 4 6; w 11 -11 3 11; k 6 5 16 5; w 20 -8 3 11 @ 0 1.5 3; h 28 3; f 9' },
    // 61-70: the ice. Hooks that break.
    { map: 'h 4.5 4.5; h 8 0; i 9 0 2.2; h 9 0; i 9 0 2.2; h 9 0; f 8', tip: 'ICE BREAKS. BE QUICK!' },
    { map: 'h 4.5 4.5; i 7.5 2; h 7.5 2; i 7.5 2; h 7.5 2; i 7.5 2; h 8 1; f 8' },
    { map: 'h 4.5 4.5; h 8 0; i 9 0 2 @ 0 1.6 3.6; i 9 0 2 @ 0 1.6 3.6 0.5; i 9 0 2 @ 0 1.6 3.6; h 9 0; f 8' },
    { map: 'h 4 3.5; i 5 0 1.4; i 5 1 1.4; i 5 1 1.4; i 5 -1 1.4; h 5 -1; i 5 1 1.4; i 5 1 1.4; h 5 -1; f 7' },
    { map: 'h 5 6; i 11 0; i 11 0; i 11 0; h 11 0; f 11' },
    { map: 'h 4.5 4.5; i 8 -2.5 2.2; b 5 -7 9 -9; i 8 -3 2.2; b 5 -7 9 -9; h 8 -3; b 5 -7 9 -9; i 8 -3 2.2; p 4 -9 12 -9; h 15 1; f 8' },
    { map: 'h 4.5 4.5; k 4 -9 31 -9; i 8 0.5; i 8 0; h 8 0; i 8 0; f 8' },
    { map: 'h 4.5 4.5; i 8 0; p 2.5 -8 10 -8; i 13 0; p 2.5 -8 10 -8; i 13 0; p 2.5 -8 10 -8; h 13 0; f 8' },
    { map: 'h 4.5 4.5; i 8 0; i 8 0; h 8 0; i 8 0; i 8 0 2.2; f 7' },
    { map: 'h 4.5 4.5; i 8 1; h 8 0; w 9 -10 3.5 11; i 18 1 2.4; b 5.5 5 5.5 11; b 5.5 -6 5.5 -12; h 11 0; i 9 1 2 @ 0 1.5 3; i 9 0; h 8.5 0; f 9' },
    // 71-80: the pirates. Cannons.
    { map: 'h 4.5 4.5; h 8 0; c 9 -5 50; h 20 1; f 8', tip: 'TAP TO SHOOT' },
    { map: 'h 4.5 4.5; h 8 0; c 9 -5 48; p 14 -10 21 -10; c 25.5 -5 48; h 37 0; f 8' },
    { map: 'h 4.5 4.5; h 8 0; c 9 -5 10 90 3; h 20 0; c 9 -5 10 90 3; h 20 0; f 8' },
    { map: 'h 4.5 4.5; h 8 0; c 9 -6 68; b 13.6 -11 13.6 -2.5; c 20 -6 68; b 24.6 -11 24.6 -2.5; h 31 0; f 8' },
    { map: 'h 4.5 4.5; h 8 0; c 9 -5 0 80 3.4; b 15 2.5 15 11; b 15 -4 15 -12; h 21 0; h 8 0; f 8' },
    { map: 'h 4.5 4.5; h 8 0; c 10 -6 90; b 7 1.5 7 14; b 13 -9 13 3; c 10 5 40; h 22 6; f 8' },
    { map: 'h 4.5 4.5; h 8 0; c 9 -5 45 @ 0 2 4; p 13 -11 20 -11; c 24 -5 45 @ 0 2 4; h 34 -1; f 8' },
    { map: 'h 4.5 4.5; h 8 0; c 9 -5 45; p 15 -10 31 -10; c 37 -4 20 80 3; h 48 0; f 8' },
    { map: 'h 4.5 4.5; h 8 0; c 9 -5 58; k 17 -10 17 -6; k 17 8 17 13; h 24 0; c 9 -5 58; k 17 -10 17 -6; h 24 0; f 8' },
    { map: 'h 4.5 4.5; h 8 0; c 9 -5 48; p 14 -10 21 -10; c 25.5 -5 10 80 3; o 37 1 3 4 6; c 10 -6 30 88 2.8; b 15.5 -11 15.5 -3; c 21 -3 48; h 32 1; f 8' },
    // 81-90: neon. Rings.
    { map: 'h 4.5 4.5; h 8 0; g 7 -2 3 1; h 20 0; f 8', tip: 'RINGS MAKE YOU FAST' },
    { map: 'h 4.5 4.5; h 8 0; g 7 -2 0.86 0.51; g 15 0 0.86 0.51; g 23 2 0.9 0.44; h 34 4; f 8' },
    { map: 'h 4.5 4.5; h 8 0; g 8 -4 0.2 1; b 12 -10 12 3; h 9 10; h 9 0; f 8' },
    { map: 'h 4.5 4.5; h 8 0; g 7 -2 0.6 0.8; g 12 2.5 0.9 0.44; g 18.5 4 0.99 -0.02; g 25 2.5 0.83 -0.55; g 30 -2 1 0.35; h 41 0; f 8' },
    { map: 'h 4.5 4.5; h 8 0; g 7 -1 3 1; b 12 3.5 12 11; b 12 -4 12 -11; h 20 0; g 7 -1 3 1; b 12 3.5 12 11; b 12 -4 12 -11; h 20 0; f 8' },
    { map: 'h 4.5 4.5; h 8 0; g 8 -1 2 1 @ 0 1.5 3; h 19 0; g 8 -1 2 1 @ 0 1.5 3 0.5; h 19 0; f 8' },
    { map: 'h 4.5 4.5; p 2.5 -8 12 -8; g 13 -1 3 1; p 23 -8 32 -8; g 34 -1 3 1; h 46 1; f 8' },
    { map: 'h 4.5 4.5; h 8 0; g 7 -2 0.94 0.33; g 15 -1.5 0.96 0.27; g 23 -1.5 0.95 0.31; k 11 3 27 3; k 11 -6.5 27 -6.5; h 35 0; f 8' },
    { map: 'h 4.5 4.5; h 8 0; g 7 -3 0.95 0.3; g 16 -3 0.7 0.72; g 21 0.5 -0.08 0.99; g 20.5 5.5 -0.83 0.54; g 16 7.5 -0.93 -0.36; g 11.5 5 -0.22 -0.97; g 10.5 0 0.46 -0.89; g 13 -5.8 0.96 0.29; h 32 -2; f 8' },
    { map: 'h 4.5 4.5; h 8 0; g 7 -2 0.58 0.81; g 13 3 0.89 0.44; g 20 4.5 0.96 -0.25; g 27 1 0.86 -0.5; g 33 -4 0.97 0.23; g 40 -4 0.68 0.73; g 46 0 0.8 0.6; c 60 -2 20 80 3; h 71 1; f 8' },
    // 91-100: space. Everything falls slowly (G), and a bit of all the worlds before.
    { map: 'G 0.5; h 5 4.5; h 12 0; h 12 0; h 12 0; f 12', tip: 'IN SPACE YOU FALL SLOWLY' },
    { map: 'G 0.5; h 5 4.5; h 11 3; h 11 4; h 11 4; h 12 0; f 10' },
    { map: 'G 0.5; h 5 4.5; o 13 1 3 3 7; o 15 1 3 3 -7; h 13 0; f 10' },
    { map: 'G 0.5; h 5 4.5; h 11 0; i 12 0 2.4 @ 0 2 4; i 12 0 2.4 @ 0 2 4 0.5; h 12 0; f 10' },
    { map: 'G 0.5; h 5 4.5; h 12 0; c 10 -4 10 80 3.2; p 13 -11 22 -11 0.75; h 27 0; c 10 -4 10 80 2.8; p 13 -11 22 -11 0.75; h 27 0; f 10' },
    { map: 'G 0.5; h 5 4.5; w 13 -8 3.5 12; b 18 -11 18 -1; w 23 -8 3.5 12; h 34 1; f 10' },
    { map: 'G 0.5; h 5 4.5; h 12 0; g 9 0 0.89 0.46; g 18 3 0.99 0.15; g 27 3 0.98 -0.18; g 36 0 0.94 0.34; h 22 -4; h 28 4; f 10' },
    { map: 'G 0.5; h 5 4.5; h 12 0; R 6.5 7 1.8 3; h 13 0; R 6.5 -11 1.8 -3; h 13 0; R 6.5 7.5 1.8 3; h 13 0; f 10' },
    { map: 'G 0.5; h 5 4.5; h 12 0; r 7 -2 2.6 3; h 14 0; b 6 -9 9 -6; b 7 6 10 4; h 14 1; r 7 0 2.6 -3; h 14 0; f 10' },
    { map: 'G 0.5; h 5 4.5; o 13 1 3 4 7; c 12 -4 10 80 3; p 15 -11 25 -11 0.75; i 28 1 2.4; g 9 0 1 0.3; h 24 2; w 12 -10 3.5 12; h 24 1; c 11 -4 48; h 28 2; f 11' },
  ];

  /* ---------- One try at a level ----------
     run: everything that changes while you play. mode: 'ready' (stands on the start, waits for the first press), 'go', 'fall'
     (missed: he drops out of the picture), 'won' (over the line). tell(what, ...) is how the rules tell the picture and the sound
     that something happened; it changes nothing.
     ice: for every hook of ice you have touched the seconds it still holds, -1 when it is gone. gun: the cannon you sit in (from: the one
     you came out of), gunT: how long you have been in it, or out of it. ring: the last ring, ringT: how long ago, rang: from when on each one works
     again. tap: there was a press since the start, or since you got in. */
  const fresh = (L) => ({ L, mode: 'ready', t: 0, x: 0, y: 0, vx: 0, vy: 0, held: false, rope: null, aim: -1, off: -1, tap: false, offT: 9, airT: 0, swings: 0, downT: 0, ice: [], gun: -1, from: -1, gunT: 9, ring: -1, ringT: 9, rang: [], sx: 0, sy: 0, blown: 0, tell: () => {} });

  // The hook the rope would go to now: the nearest, but one behind you, or the one (or the wheel) you just let go of, has to be a lot nearer.
  // Just after a cannon or a ring none behind you counts at all, or an early press would pull you back.
  function pick(r) {
    let best = -1, score = 1e9; const fwd = r.vx >= -3, rush = (r.from >= 0 && r.gunT < 0.8) || r.ringT < 0.6;
    r.L.hooks.forEach((h, i) => {
      const [hx, hy] = at(h, r.t), dx = hx - r.x, dy = hy - r.y, d = Math.sqrt(dx * dx + dy * dy); if (d > R.REACH || r.ice[i] < 0 || (rush && dx * r.vx + dy * r.vy < 0)) return;
      let s = d; if (dx < 0 && fwd) s += -dx * 0.9 + 1; if (dy > 0) s += dy * 0.7; if ((i === r.off || (h.on && h.on === r.L.hooks[r.off]?.on)) && r.offT < 0.45) s += 3;
      if (s < score) { score = s; best = i; }
    });
    return best;
  }

  function hookOn(r, i) {
    const h = r.L.hooks[i], [hx, hy] = at(h, r.t), dx = r.x - hx, dy = r.y - hy, d = Math.max(0.3, Math.sqrt(dx * dx + dy * dy));
    r.rope = { i, L: d, goal: clamp(d * R.PULL, 1.7, R.LONG), tight: false, want: 0, wantT: 0, t: 0, hx, hy }; r.swings++; if (h.ice && !r.ice[i]) r.ice[i] = h.ice; r.tell('hook', hx, hy);
  }

  function letGo(r, kick) {
    if (!r.rope) return; const o = r.rope; r.rope = null; r.off = o.i; r.offT = 0; r.airT = 0;
    if (kick) { r.vx *= R.THROW; r.vy = r.vy * R.THROW - R.LIFT; r.tell('fly', o.hx, o.hy); }
  }

  // Ice: every hook you have touched holds a little longer, then it is gone. If you still hang on it, you fly on.
  function melt(r, dt) {
    r.ice.forEach((s, i) => { if (!(s > 0)) return; r.ice[i] = s - dt; if (r.ice[i] > 0) return; r.ice[i] = -1; const [x, y] = at(r.L.hooks[i], r.t); if (r.rope && r.rope.i === i) letGo(r, false); r.tell('crack', x, y); });
  }

  // A fan never makes you slower than you are on your way up, it only catches you when you fall. And it carries you on a little, so nobody
  // hangs in the wind for ever.
  function blow(r, dt) {
    const was = r.blown; r.blown = 0;
    for (const f of r.L.fans) {
      const [x, y] = at(f, r.t), want = -R.BLOW * f.pow; if (Math.abs(r.x - x) > f.half || r.y > y || r.y < y - f.up) continue; r.blown = 1; if (!was) r.tell('blow', x, y);
      if (r.vy > want) r.vy += Math.max(-R.MOST, (want - r.vy) * R.HARD) * dt; if (!r.rope && r.vx < R.ON) r.vx += R.ON * dt;
    }
  }

  // A ring turns you its way. In the next tenth of a second he slips to its middle line, so it always sends him to the same place.
  function boost(r, dt) {
    r.L.rings.forEach((o, i) => {
      const [x, y] = at(o, r.t), dx = r.x - x, dy = r.y - y; if (dx * dx + dy * dy > R.RING * R.RING || r.t < (r.rang[i] || 0)) return;
      const off = dy * o.dx - dx * o.dy; r.sx = -o.dy * off; r.sy = o.dx * off; r.vx = o.dx * R.BOOST * o.pow; r.vy = o.dy * R.BOOST * o.pow; r.ring = i; r.ringT = 0; r.rang[i] = r.t + 1; if (r.rope) r.rope.tight = false; r.tell('ring', x, y);
    });
    if (r.ringT < 0.1) { r.x -= r.sx * dt / 0.1; r.y -= r.sy * dt / 0.1; }
  }

  // Cannons: come near one and you are in it. The next press shoots you out.
  function climbIn(r) {
    const i = r.L.guns.findIndex((c, k) => { if (k === r.from && r.gunT < 0.6) return false; const [x, y] = at(c, r.t), dx = r.x - x, dy = r.y - y; return dx * dx + dy * dy < R.MOUTH * R.MOUTH; }); if (i < 0) return false;
    const x = r.x, y = r.y; letGo(r, false); r.gun = i; r.gunT = 0; r.aim = -1; r.tap = false; r.vx = r.vy = 0; [r.x, r.y] = at(r.L.guns[i], r.t); r.tell('load', r.x, r.y, x, y); return true;
  }
  function shoot(r) {
    const c = r.L.guns[r.gun], [x, y] = at(c, r.t); r.x = x; r.y = y; r.airT = 0; if (!r.tap || r.gunT < 0.1) return false;
    const [ux, uy] = aims(c, r.t); r.vx = ux * R.SHOT; r.vy = uy * R.SHOT; r.x += ux; r.y += uy; r.from = r.gun; r.gun = -1; r.gunT = 0; r.off = -1; r.tap = false; r.tell('shot', r.x, r.y, ux, uy); return true;
  }

  function step(r, dt) {
    if (r.mode === 'ready') { if (!r.held && !r.tap) return; r.mode = 'go'; r.vx = 4.5; r.vy = -6; r.tell('leap'); }
    r.t += dt; r.offT += dt; r.airT += dt; r.gunT += dt; r.ringT += dt;
    if (r.mode === 'go') {
      if (r.gun >= 0 && !shoot(r)) return;
      if (r.ice.length) melt(r, dt);
      r.aim = r.rope ? r.rope.i : pick(r);
      if (r.held && !r.rope && r.aim >= 0 && (r.tap || r.gunT > 0.35)) hookOn(r, r.aim); // The press that shot you out of a cannon doesn't throw the rope right away.
      if (!r.held && r.rope) letGo(r, true);
      if (r.L.fans.length) blow(r, dt);
    } else r.downT += dt;
    if (r.mode === 'won') { const k = Math.min(1, 6 * dt); r.vx += ((r.L.end + 3.6 - r.x) * 3 - r.vx) * k; r.vy -= r.vy * k * 0.6; } else r.vy += R.G * r.L.g * dt; // Over the line he glides on to a spot clear of it and stops.
    r.x += r.vx * dt; r.y += r.vy * dt;
    if (r.rope) {
      const o = r.rope, [hx, hy] = at(r.L.hooks[o.i], r.t), hvx = (hx - o.hx) / dt, hvy = (hy - o.hy) / dt, L0 = o.L; o.hx = hx; o.hy = hy; o.t += dt; o.wantT -= dt;
      o.L = o.L > o.goal ? Math.max(o.goal, o.L - R.REEL * dt) : Math.min(o.goal, o.L + R.REEL * dt);
      const dx = r.x - hx, dy = r.y - hy, d = Math.max(0.05, Math.sqrt(dx * dx + dy * dy));
      if (d >= o.L) {
        // Tight: he is pulled onto a circle round the hook. (ux, uy) points from the hook to him, (-uy, ux) along the circle.
        const ux = dx / d, uy = dy / d; let vx = r.vx - hvx, vy = r.vy - hvy; const s = Math.sqrt(vx * vx + vy * vy); let along = -vx * uy + vy * ux; const out = vx * ux + vy * uy;
        if (!o.tight) { o.tight = true; const way = Math.abs(along) < 0.18 * s ? (uy > 0 ? -1 : 1) : along < 0 ? -1 : 1; o.want = way * Math.max(Math.abs(along), R.KEEP * s); o.wantT = 0.12; r.tell('tight', s); }
        if (o.wantT > 0) along += clamp(o.want - along, -160 * dt, 160 * dt);
        if (L0 > o.L) along *= L0 / o.L;
        const v = Math.abs(along), way = along < 0 ? -1 : v < 0.01 ? (uy > 0 ? -1 : 1) : 1;
        along += way * dt * (v < R.CRUISE ? R.PUSH : v > R.FAST ? -R.PUSH : 0);
        const pull = -(d - o.L) * R.TUG, o2 = out > pull ? out + (pull - out) * Math.min(1, R.SOFT * dt) : out; r.vx = hvx - along * uy + o2 * ux; r.vy = hvy + along * ux + o2 * uy;
      } else if (d < o.L - 0.25) o.tight = false;
    }
    const v = Math.sqrt(r.vx * r.vx + r.vy * r.vy); if (v > R.TOP) { r.vx *= R.TOP / v; r.vy *= R.TOP / v; }
    if (r.mode === 'fall' || r.mode === 'won') return;
    if (r.L.rings.length) boost(r, dt);
    if (r.L.guns.length && climbIn(r)) return;
    for (const b of r.L.bars) {
      const reach = R.BODY + R.BAR; if (Math.abs(b.x - r.x) > Math.abs(b.ax) + Math.abs(b.mx) + reach + 0.1) continue;
      const [ax, ay, bx, by] = ends(b, r.t), ex = bx - ax, ey = by - ay, k = clamp(((r.x - ax) * ex + (r.y - ay) * ey) / (ex * ex + ey * ey), 0, 1), px = ax + ex * k, py = ay + ey * k, dx = r.x - px, dy = r.y - py, d = Math.sqrt(dx * dx + dy * dy);
      if (d >= reach || d < 1e-6) continue;
      const nx = dx / d, ny = dy / d;
      if (b.kind === 'spike') { if (r.mode === 'go') { letGo(r, false); r.vx = nx * 5; r.vy = ny * 5 - 5; r.downT = 0; r.mode = 'fall'; r.tell('ouch', px, py); return; } continue; }
      // How fast the bar itself goes at that point.
      let wx = 0, wy = 0; if (b.T || b.spin) { const e = ends(b, r.t - dt), qx = e[0] + (e[2] - e[0]) * k, qy = e[1] + (e[3] - e[1]) * k; wx = (px - qx) / dt; wy = (py - qy) / dt; }
      r.x = px + nx * reach; r.y = py + ny * reach;
      const into = (r.vx - wx) * nx + (r.vy - wy) * ny; if (into >= 0) continue;
      const back = b.kind === 'pad' ? R.SPRING * b.pow : b.kind === 'start' ? 2 : Math.max(R.BUMP, -into * R.BOUNCE);
      r.vx += nx * (back - into); r.vy += ny * (back - into); if (r.rope) r.rope.tight = false;
      r.tell(b.kind === 'pad' ? 'spring' : 'bump', px, py, nx, ny, b, -into);
    }
    if (r.mode !== 'go') return;
    if (r.x >= r.L.end) { letGo(r, false); r.mode = 'won'; r.downT = 0; r.time = r.t; r.tell('won'); return; }
    if (r.y > lowAt(r.L, r.x) || r.x < r.L.from - 3) { letGo(r, false); r.mode = 'fall'; r.downT = 0; r.tell('miss'); }
  }

  /* ==========================================================================================================
     From here on everything is only for show. Nothing below changes how a level plays.
     ========================================================================================================== */
  let dice = 12345; const fizz = (a = 1, b) => { dice = (dice * 48271) % 2147483647; const v = dice / 2147483647; return b === undefined ? v * a : a + v * (b - a); };

  /* ---------- Sound, made on the fly ---------- */
  const WIND = 0.11, snd = {
    ready() { return sfx.on && sfx.ac && sfx.ac.state === 'running'; },
    buffer() { if (!this.noise || this.of !== sfx.ac) { this.of = sfx.ac; this.noise = sfx.ac.createBuffer(1, sfx.ac.sampleRate, sfx.ac.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = fizz() * 2 - 1; } return this.noise; },
    env(vol, dur, when, rise = 0.006) { const g = sfx.ac.createGain(); g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(vol, when + rise); g.gain.exponentialRampToValueAtTime(0.0001, when + dur); g.connect(sfx.ac.destination); return g; },
    note(f, dur, type, vol, delay = 0, to = 0) { if (!this.ready()) return; try { const t = sfx.ac.currentTime + delay, o = sfx.ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur); o.connect(this.env(vol, dur, t)); o.start(t); o.stop(t + dur + 0.02); } catch (e) {} },
    hiss(dur, vol, kind, f, to = 0, delay = 0, rise = 0.01) { if (!this.ready()) return; try { const t = sfx.ac.currentTime + delay, s = sfx.ac.createBufferSource(), q = sfx.ac.createBiquadFilter(); s.buffer = this.buffer(); s.loop = true; q.type = kind; q.Q.value = kind === 'bandpass' ? 1.2 : 0.7; q.frequency.setValueAtTime(f, t); if (to) q.frequency.exponentialRampToValueAtTime(to, t + dur); s.connect(q); q.connect(this.env(vol, dur, t, rise)); s.start(t, fizz() * 0.5); s.stop(t + dur + 0.02); } catch (e) {} },
    // The nearer the finish, the higher the note (k = 0 to 1 of the way).
    hook(k) { const f = [392, 440, 523.25, 587.33, 659.26, 783.99, 880, 1046.5][clamp(Math.floor(k * 8), 0, 7)]; this.hiss(0.08, 0.09, 'bandpass', 1500, 4600); this.note(f, 0.16, 'triangle', 0.09, 0.02); this.note(f * 2, 0.1, 'sine', 0.03, 0.02); },
    fly(v) { this.hiss(0.3, 0.05 + 0.006 * v, 'bandpass', 500, 1900, 0, 0.06); },
    // The rope pulls tight: a low tok, louder the faster he is.
    tight(v) { const now = sfx.ac ? sfx.ac.currentTime : 0; if (now - (this.tok || 0) < 0.25) return; this.tok = now; const k = clamp(v / 18, 0.3, 1); this.note(230, 0.11, 'triangle', 0.12 * k, 0, 120); this.hiss(0.06, 0.07 * k, 'bandpass', 900, 500); },
    // The air round him: nothing when he is slow, louder and higher the faster he goes. Told how fast once for every picture; when that stops
    // (a hidden tab, sound off) it fades out by itself. WIND is how loud it gets.
    wind(v) {
      if (!this.ready()) return;
      try {
        const ac = sfx.ac, t = ac.currentTime;
        if (!this.air || this.air.ac !== ac) {
          const len = ac.sampleRate * 3, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0), s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
          s.buffer = b; s.loop = true; q.type = 'bandpass'; q.Q.value = 0.8; q.frequency.value = 420; g.gain.value = 0; s.connect(q); q.connect(g); g.connect(ac.destination); s.start(); this.air = { ac, q, g };
        }
        const k = clamp((v - 6) / 16, 0, 1), { q, g } = this.air; q.frequency.setTargetAtTime(420 + 1300 * k, t, 0.05); g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(WIND * k * Math.sqrt(k), t, 0.05); g.gain.setTargetAtTime(0, t + 0.15, 0.06);
      } catch (e) {}
    },
    wow() { this.note(1174.66, 0.12, 'triangle', 0.06, 0.03); this.note(1567.98, 0.2, 'triangle', 0.07, 0.1); },
    leap() { this.note(260, 0.13, 'triangle', 0.07, 0, 520); },
    bump(v) { const k = clamp(v / 16, 0.2, 1); this.note(170, 0.12, 'sine', 0.22 * k, 0, 70); this.hiss(0.05, 0.08 * k, 'lowpass', 1400, 300); },
    spring() { this.note(180, 0.3, 'sine', 0.2, 0, 640); this.note(360, 0.22, 'triangle', 0.06, 0.03, 1100); },
    ouch() { this.note(420, 0.28, 'square', 0.045, 0, 90); this.hiss(0.12, 0.14, 'bandpass', 1800, 500); },
    miss() { this.note(520, 0.38, 'triangle', 0.08, 0, 130); },
    won() { [523.25, 659.26, 783.99, 1046.5].forEach((f, i) => { this.note(f, 0.32, 'triangle', 0.09, i * 0.075); this.note(f * 1.5, 0.3, 'sine', 0.035, i * 0.075 + 0.02); }); this.hiss(0.5, 0.05, 'highpass', 3000, 7000, 0.1, 0.1); },
    click() { this.note(620, 0.06, 'triangle', 0.06, 0, 820); },
    load() { this.note(150, 0.14, 'sine', 0.22, 0, 80); this.hiss(0.06, 0.1, 'lowpass', 1200, 400); this.note(330, 0.07, 'triangle', 0.05, 0.07); },
    shot() { this.note(130, 0.4, 'sine', 0.22, 0, 38); this.hiss(0.3, 0.15, 'lowpass', 1500, 160); this.hiss(0.35, 0.05, 'bandpass', 600, 2200, 0.05, 0.05); },
    // Ring after ring goes up the scale.
    ring(n) { const f = [523.25, 587.33, 659.26, 783.99, 880, 1046.5, 1174.66, 1318.51][Math.min(n, 7)]; this.note(f, 0.24, 'triangle', 0.09, 0, f * 1.02); this.note(f * 1.5, 0.2, 'sine', 0.05, 0.03); this.hiss(0.25, 0.06, 'bandpass', 900, 4200, 0, 0.03); },
    crack() { this.hiss(0.16, 0.16, 'highpass', 2600, 6500); [2093, 2637, 3136].forEach((f, i) => this.note(f, 0.09, 'triangle', 0.035, i * 0.035)); },
    blow() { this.hiss(0.7, 0.3, 'bandpass', 260, 900, 0, 0.2); },
  };

  /* ---------- Colours ---------- One set for every ten levels. sky: top to bottom. far, mid, near: the shapes behind. bar, lid: a bar and its light side. */
  const INK = '#17162a', WORLDS = [
    { name: 'MEADOW', sky: ['#4fc3f0', '#bdf0e4'], far: '#8fdceb', mid: '#6fcfd0', near: '#4fbdae', bar: '#2f6f8f', lid: '#6db4cc', hot: '#ff5d73', shape: 'hill' },
    { name: 'CITY', sky: ['#ff8a5c', '#ffd98a'], far: '#ffb878', mid: '#fb9a6c', near: '#ea7c67', bar: '#8a3b5e', lid: '#c9688a', hot: '#3d6bff', shape: 'city' },
    { name: 'CANDY', sky: ['#7d6bf0', '#f6b1ec'], far: '#a78cf0', mid: '#9476e0', near: '#7a5fcb', bar: '#43308f', lid: '#8a74dd', hot: '#ffb01f', shape: 'puff' },
    { name: 'NIGHT', sky: ['#121b46', '#3f5fa8'], far: '#2b437f', mid: '#22366b', near: '#182856', bar: '#5b7fd6', lid: '#a5c0ff', hot: '#ff5d73', shape: 'peak' },
    { name: 'FAIR', sky: ['#5a2a8c', '#ff9aa2'], far: '#a4589f', mid: '#7d4193', near: '#5a2f7d', bar: '#157a8c', lid: '#7fe0dd', shape: 'fair' },
    { name: 'WINDMILLS', sky: ['#62bdf7', '#fff2c4'], far: '#f3dc94', mid: '#e9c468', near: '#d6a344', bar: '#8a4b2d', lid: '#d49562', shape: 'mill' },
    { name: 'ICE', sky: ['#0d2b52', '#4fc4b4'], far: '#79cbd9', mid: '#a9e0ea', near: '#e6f7fb', bar: '#2f6690', lid: '#a4d8f3', shape: 'ice' },
    { name: 'PIRATES', sky: ['#19b3c7', '#ffefb5'], far: '#63cbcb', mid: '#2fa5b9', near: '#1a83a0', bar: '#6b3e26', lid: '#c98d5a', shape: 'sea' },
    { name: 'NEON', sky: ['#12042b', '#a3238e'], far: '#4a1a86', mid: '#321063', near: '#1e0a42', bar: '#0b7fa0', lid: '#7ef9ff', shape: 'neon' },
    { name: 'SPACE', sky: ['#05060f', '#33205e'], far: '#3d3768', mid: '#2f2a54', near: '#242041', bar: '#7f86b3', lid: '#dfe4fa', shape: 'space' },
  ];
  const worldOf = (i) => WORLDS[Math.floor(i / 10) % WORLDS.length];

  /* ---------- The size of the picture ---------- W, H in the arcade's own points. S.z: points for one metre.
     It takes the shape of the room the site has for it (Arcade.room: under the site's own bar, or beside it on a phone held sideways).
     b: how big the small buttons are, so that a finger can hit them on a small phone too. */
  const view = { W: 960, H: 540, tall: false, z: 34, ax: 0.33, b: 40 };
  function layout() {
    const box = (Arcade.room && Arcade.room()) || { w: innerWidth, h: innerHeight }, r = box.w / Math.max(1, box.h);
    if (r < 0.95) Object.assign(view, { tall: true, W: 540, H: Math.round(clamp(540 / r, 640, 1180)), z: 37, ax: 0.33 });
    else Object.assign(view, { tall: false, W: Math.round(clamp(540 * r, 720, 1260)), H: 540, z: 33, ax: 0.33 });
    view.b = Arcade.touch ? Math.round(clamp(44 / Math.max(0.1, Math.min(box.w / view.W, box.h / view.H)), 40, 72)) : 40;
  }
  const toX = (x) => view.W / 2 + (x - S.cx) * S.z, toY = (y) => view.H / 2 + (y - S.cy) * S.z;

  /* ---------- What is only for show ---------- */
  let S = null;
  const freshLooks = () => { const k = S || {}; S = { cx: 4, cy: -3, cvx: 0, cvy: 0, z: view.z, snap: true, lean: 0, t: k.t || 0, bits: k.bits && k.keep ? k.bits : [], trail: [], ang: 0, spin: 0, trick: 0, pose: null, vel: null, band: null, hot: [], lit: [], wob: new Map(), shake: 0, throwT: 9, old: null, fade: k.fade || 0, card: 0, hx: 0, hy: 0, keep: false, sq: 0, sqV: 0, flip: 0, flipW: 0, gold: false, chain: 0, kick: 0, ringHot: [], inX: 0, inY: 0 }; };
  const bit = (o) => { if (S.bits.length < 240) S.bits.push({ kind: 'dot', vx: 0, vy: 0, g: 10, life: 0.6, t: 0, r: 0.1, a: fizz(6.28), va: 0, c: '#fff', ...o }); };
  const burst = (x, y, n, c, sp, o = {}) => { for (let i = 0; i < n; i++) { const a = fizz(6.283), v = fizz(0.35, 1) * sp; bit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: Array.isArray(c) ? c[i % c.length] : c, r: fizz(0.06, 0.16), life: fizz(0.3, 0.7), ...o }); } };
  const PARTY = ['#ff5d73', '#ffd23f', '#3ddc97', '#4aa8ff', '#ffffff', '#b57bff'];

  /* ---------- The stickman ----------
     A pose is a list of angles: how the arms and legs stand from the body (0 = hangs straight down along the body, plus = forward).
     [near arm, its elbow, far arm, its elbow, near leg, its knee, far leg, its knee]. Each angle swings after its goal like a spring. */
  const POSES = {
    stand: [0.35, 0.3, -0.35, 0.3, 0.2, 0, -0.2, 0],
    ready: [0.9, 0.9, -0.7, 0.9, 0.55, -0.9, -0.25, -0.7],
    hang: [0, 0, 0.5, 0.5, 0.35, -0.5, -0.15, -0.45],
    fly: [2.5, 0.2, 2.1, 0.3, -0.35, -0.5, 0.1, -0.35],
    tuck: [0.9, 1.1, 0.7, 1.2, 1.75, -2.1, 1.5, -2],
    star: [2.2, 0.1, -2.2, -0.1, 0.65, 0, -0.65, 0],
    flail: [2.6, 0.7, -2.3, -0.8, 0.9, -0.9, -0.6, -0.7],
    kick: [-0.9, 0.5, 1.7, 0.4, 1.35, -0.1, -0.5, -1.2],
    cheer: [2.6, 0.15, -2.6, -0.15, 0.5, 0, -0.5, 0],
    danceA: [2.7, 0.35, -0.9, -1.5, 0.75, -0.95, -0.25, 0],
    danceB: [0.9, 1.5, -2.7, -0.35, 0.25, 0, -0.75, 0.95],
  };
  const LIMB = { torso: 0.6, head: 0.255, arm: 0.35, leg: 0.4, w: 0.17 };
  const turnTo = (a, b) => { let d = (b - a) % 6.28318; if (d > 3.14159) d -= 6.28318; if (d < -3.14159) d += 6.28318; return d; };

  function looks(dt) {
    const r = game.run, p = S; p.t += dt; const v = Math.sqrt(r.vx * r.vx + r.vy * r.vy), dir = r.vx < -1 ? -1 : 1;
    // The body: along the rope while he swings, a trick in the air.
    let goal = p.ang, name, stiff = 90, damp = 11, turning = false;
    if (r.mode === 'ready') { goal = 0.06; name = 'ready'; }
    else if (r.gun >= 0) { const [ux, uy] = aims(r.L.guns[r.gun], r.t); goal = Math.atan2(ux, -uy); name = 'tuck'; p.flip = 0; } // He looks out of the cannon.
    else if (r.rope) { const o = r.rope, along = (r.vx * -(r.y - o.hy) + r.vy * (r.x - o.hx)) / Math.max(1, o.L); goal = Math.atan2(o.hx - r.x, r.y - o.hy) - clamp(along, -16, 16) * 0.028; name = 'hang'; }
    else if (r.mode === 'won') { const beat = Math.floor((r.downT - 0.55) / 0.3); if (beat < 0) { name = 'cheer'; goal = 0; } else { name = beat % 2 ? 'danceB' : 'danceA'; goal = beat % 2 ? -0.2 : 0.2; } } // He lands on his plank, throws his arms up and dances.
    else if (r.mode === 'fall') { turning = true; name = 'flail'; }
    else if (r.blown && p.flip <= 0) { name = 'star'; goal = Math.sin(p.t * 5) * 0.3; stiff = 40; damp = 9; p.trick = 0; } // Arms and legs out, he floats on the wind.
    else { turning = p.flip <= 0 && p.trick !== 1; name = p.flip > 1.6 ? (p.trick === 3 ? 'kick' : 'tuck') : p.trick === 1 ? 'fly' : 'star'; if (p.trick === 1) { goal = Math.atan2(r.vx, -r.vy) * 0.8 + 0.25; stiff = 40; damp = 9; } }
    // A somersault (see flip() in 5-screen.js) always finishes its turn, also when the next rope has already caught him: that is the whip you see.
    if (p.flip > 0 && r.mode !== 'fall') { const d = Math.min(p.flip, Math.abs(p.flipW) * dt); p.ang += p.flipW < 0 ? -d : d; p.flip -= d; p.spin = p.flipW * 0.12; }
    else if (turning) p.ang += p.spin * dt; else { p.spin += (turnTo(p.ang, goal) * stiff * 2.2 - p.spin * damp * 1.7) * dt; p.ang += p.spin * dt; }
    const want = POSES[name], sway = r.rope ? clamp((r.vx * Math.cos(p.ang) + r.vy * Math.sin(p.ang)) * 0.075, -1.1, 1.1) : 0;
    if (!p.pose) { p.pose = want.slice(); p.vel = want.map(() => 0); }
    for (let i = 0; i < 8; i++) { let g = want[i]; if (name === 'hang') { if (i === 4 || i === 6) g -= sway * (i === 4 ? 1 : 0.75); if (i === 2) g -= sway * 0.9; } if (name === 'flail') g += Math.sin(p.t * 17 + i * 1.7) * 0.5; if (name === 'ready') g += Math.sin(p.t * 4 + i) * 0.05; p.vel[i] += ((g - p.pose[i]) * 190 - p.vel[i] * 17) * dt; p.pose[i] += p.vel[i] * dt; }
    p.sqV += (-p.sq * 420 - p.sqV * 17) * dt; p.sq += p.sqV * dt; p.throwT += dt; p.kick = Math.max(0, p.kick - dt * 4); for (const i in p.ringHot) p.ringHot[i] = Math.max(0, p.ringHot[i] - dt * 3); p.shake = Arcade.calm && Arcade.calm() ? 0 : Math.max(0, p.shake - dt * 3.4); p.fade = Math.max(0, p.fade - dt * 5);
    // The ends of his headband: two little chains that blow behind him.
    const b = bones(...seat(r)), kx = b.head.x - Math.cos(b.a) * LIMB.head * 0.8 * dir, ky = b.head.y - Math.sin(b.a) * LIMB.head * 0.8 * dir;
    if (!p.band || p.snap) p.band = [0, 1].map(() => Array.from({ length: 5 }, (_, i) => ({ x: kx - i * 0.13, y: ky, ox: kx - i * 0.13, oy: ky })));
    p.band.forEach((c, j) => { c[0].x = kx; c[0].y = ky; for (let i = 1; i < 5; i++) { const q = c[i], ux = (q.x - q.ox) * 0.45, uy = (q.y - q.oy) * 0.45; q.ox = q.x; q.oy = q.y; q.x += ux - (r.mode === 'ready' ? 2.2 : 0) * dt * 0.4; q.y += uy + (r.mode === 'ready' ? 0.25 : 1.1 + Math.sin(p.t * 21 - i * 1.3 + j * 2) * 2.4) * dt; const l = c[i - 1], dx = q.x - l.x, dy = q.y - l.y, d = Math.sqrt(dx * dx + dy * dy) || 1; q.x = l.x + dx / d * (0.13 + j * 0.02); q.y = l.y + dy / d * (0.13 + j * 0.02); } });
    // The white line he leaves behind.
    if (r.mode === 'go' || r.mode === 'won') { const l = p.trail[0]; if (!l || Math.abs(l.x - r.x) + Math.abs(l.y - r.y) > 0.22) p.trail.unshift({ x: r.x, y: r.y, v, t: 0, gold: p.gold }); }
    for (const q of p.trail) q.t += dt; while (p.trail.length && p.trail[p.trail.length - 1].t > (p.trail[p.trail.length - 1].gold ? 0.7 : 0.42)) p.trail.pop();
    for (const o of p.bits) { o.t += dt; o.vy += o.g * dt; if (o.kind === 'conf') { o.vx *= 1 - dt * 1.6; o.vy *= 1 - dt * 1.9; } o.x += o.vx * dt; o.y += o.vy * dt; o.a += o.va * dt; }
    if (p.bits.length) p.bits = p.bits.filter((o) => o.t < o.life);
    r.L.hooks.forEach((h, i) => { const on = r.mode === 'go' && (r.rope ? r.rope.i === i : r.aim === i) || (r.mode === 'ready' && i === 0); p.lit[i] = (p.lit[i] || 0) + ((on ? 1 : 0) - (p.lit[i] || 0)) * Math.min(1, dt * 16); p.hot[i] = Math.max(0, (p.hot[i] || 0) - dt * 4); });
    for (const [k, w] of p.wob) { w.v += (-w.a * 700 - w.v * 11) * dt; w.a += w.v * dt; w.t += dt; if (w.t > 1.2) p.wob.delete(k); }
    if (r.mode === 'won') p.card = Math.min(1, p.card + dt * 1.0);
    camera(dt);
  }

  // What has to be in the picture at every metre of the way: each hook, pad, red bar, fan, cannon and ring from a bit behind you to 14
  // metres ahead (more in space, where you fly further), moving ones wherever they can be. sight(L) works out the highest and lowest point once for each level, with soft steps.
  function sight(L) {
    if (L.sight) return L.sight; const n = Math.ceil(L.end) + 20, top = [], low = [], far = L.g < 1 ? 17 : 14, near = (a, b, x) => b > x - 2.5 && a < x + far;
    for (let i = 0; i < n; i++) {
      const x = i - 6; let t = 1e9, u = -1e9;
      for (const h of L.hooks) if (near(h.x - Math.abs(h.mx), h.x + Math.abs(h.mx), x)) { t = Math.min(t, h.y - Math.abs(h.my) - 0.6); u = Math.max(u, h.y + Math.abs(h.my) + (h.R ? 7.5 : 5.5)); }
      for (const o of [...L.fans, ...L.guns, ...L.rings]) if (near(o.x - Math.abs(o.mx), o.x + Math.abs(o.mx), x)) { u = Math.max(u, o.y + Math.abs(o.my) + (o.up ? 0.9 : 1.9)); if (!o.up) t = Math.min(t, o.y - Math.abs(o.my) - 1.9); }
      for (const o of L.bars) {
        const w = o.spin ? o.bx : Math.max(o.ax, o.bx), v = o.spin ? o.bx : Math.max(o.ay, o.by), my = Math.abs(o.my); if ((o.kind !== 'pad' && o.kind !== 'spike') || !near(o.x - w - Math.abs(o.mx), o.x + w + Math.abs(o.mx), x)) continue;
        // Of a tall red bar only the end that points to your way has to show: the lower end of one above the hooks, the upper end of one below.
        const h = L.hooks.reduce((m, k) => (Math.abs(k.x - o.x) < Math.abs(m.x - o.x) ? k : m)); if (o.kind === 'pad') u = Math.max(u, o.y + v + my + 0.7); else if (o.y < h.y + 1) t = Math.min(t, o.y + (L.g < 1 ? -v : v) - my - 0.9); // (In space there is room to show all of it.)
         else u = Math.max(u, o.y - v + my + 1.4 + (o.spin ? o.bx : 0));
      }
      top.push(t < 1e8 ? t : i ? top[i - 1] : -6); low.push(u > -1e8 ? u : i ? low[i - 1] : 2);
    }
    const soft = (l, pick) => { const wide = l.map((_, i) => pick(...l.slice(Math.max(0, i - 2), i + 3))); return wide.map((_, i) => { let q = 0, m = 0; for (let k = -2; k <= 2; k++) if (wide[i + k] !== undefined) { q += wide[i + k]; m++; } return q / m; }); };
    return (L.sight = { top: soft(top, Math.min), low: soft(low, Math.max) });
  }
  const along = (l, x) => { const p = clamp(x + 6, 0, l.length - 1.001), i = Math.floor(p); return l[i] + (l[i + 1] - l[i]) * (p - i); };

  // The camera sees where you are going: you are on the left, and it goes back a little where the hooks and pads lie far apart.
  function camera(dt) {
    const r = game.run, p = S, q = sight(r.L), fx = r.mode === 'ready' ? 0 : r.x, top = Math.min(along(q.top, fx), r.y + Math.min(0, r.vy) * 0.12 - 1.1), low = along(q.low, fx), edge = view.tall ? 64 : 58;
    // On an upright phone, which is narrow, a level with cannons or rings is seen from further away, most of all from inside a cannon: to see where you will come down.
    // How far back: everything between top and low (and he himself, when he flies higher) has to fit under the bar at the top of the picture.
    const won = r.mode === 'won', fast = r.L.guns.length || r.L.rings.length, most = view.z * (r.L.g < 1 ? 0.84 : 1) * (view.tall && fast ? (r.gun >= 0 ? 0.76 : 0.88) : 1), gz = won ? view.z * 1.35 : clamp((view.H - edge - 14) / Math.max(1, low - top), view.z * 0.62, most); if (p.snap) p.z = gz; else p.z += (gz - p.z) * Math.min(1, dt * (won ? 3 : 4));
    const z = p.z, Wm = view.W / z, Hm = view.H / z, head = edge / z;
    p.lean += ((r.rope ? clamp((r.rope.hx - r.x) * 0.42, -3, 3) : 0) - p.lean) * Math.min(1, dt * 6); const foot = r.x + p.lean + (r.gun >= 0 ? Wm * 0.1 : 0); // On the rope the picture hangs between him and the hook, so it doesn't swing along with him.
    let gx = foot + Wm * (0.5 - view.ax) + clamp(r.vx * 0.09, -0.8, 1.4), gy = (top + low) / 2 * 0.7 + r.y * 0.3 - head / 2 + (view.tall ? 1 : 0);
    // Top and low stay in the picture, and he himself always does.
    const a = low + 14 / z - Hm / 2, b = top - head + Hm / 2; gy = a < b ? clamp(gy, a, b) : (a + b) / 2; gy = clamp(gy, r.y - Hm * 0.42, r.y + Hm * 0.5 - head - 1.2); gx = Math.max(gx, Wm / 2 - (view.tall ? 3.4 : 6));
    if (r.mode === 'fall') { gx = p.cx; gy = p.cy; } if (won) { gx = r.x + Wm * 0.04; gy = r.y - (view.tall ? 0.6 : 2); }
    if (p.snap) { p.cx = gx; p.cy = gy; p.cvx = p.cvy = 0; p.snap = false; return; }
    const kx = won ? 5 : 9, ky = won ? 5 : 7;
    const rush = fast ? Math.max(0, r.vx - 14.5) : 0; // Out of a cannon or a ring he is so fast that it has to hurry.
    p.cvx += ((gx - p.cx) * kx * kx - (p.cvx - rush) * 2 * kx) * dt; p.cvy += ((gy - p.cy) * ky * ky - p.cvy * 2 * ky) * dt; p.cx += p.cvx * dt; p.cy += p.cvy * dt;
  }

  // Where he is drawn: in a cannon a bit further up, so that his head looks out.
  const seat = (r) => { if (r.gun < 0) return [r.x, r.y]; const [ux, uy] = aims(r.L.guns[r.gun], r.t), k = Math.max(0, 1 - r.gunT / 0.11); return [r.x + ux * 0.42 + S.inX * k, r.y + uy * 0.42 + S.inY * k]; }; // inX, inY: from where he slips in.

  // Where every joint is, in metres. A squash (S.sq) makes him short and wide for a moment after a bounce.
  function bones(x, y) {
    const a = S.ang, q = S.pose || POSES.ready, c = Math.cos(a), s = Math.sin(a), k = 1 - clamp(S.sq, -0.3, 0.4), dir = 1;
    const up = { x: s * k, y: -c * k }, neck = { x: x + up.x * 0.3, y: y + up.y * 0.3 }, hip = { x: x - up.x * 0.3, y: y - up.y * 0.3 }, head = { x: neck.x + up.x * 0.31, y: neck.y + up.y * 0.31 };
    const limb = (o, l, a1, a2) => { const t1 = a - a1 * dir, t2 = t1 - a2 * dir, m = { x: o.x - Math.sin(t1) * l * k, y: o.y + Math.cos(t1) * l * k }; return [o, m, { x: m.x - Math.sin(t2) * l * k, y: m.y + Math.cos(t2) * l * k }]; };
    const sh = { x: neck.x - up.x * 0.04, y: neck.y - up.y * 0.04 }, r = game.run; let near = limb(sh, LIMB.arm, q[0], q[1]);
    if (r.rope) { const dx = r.rope.hx - sh.x, dy = r.rope.hy - sh.y, d = Math.sqrt(dx * dx + dy * dy) || 1, l = Math.min(LIMB.arm * 2.05, d * 0.9); near = [sh, { x: sh.x + dx / d * l / 2, y: sh.y + dy / d * l / 2 }, { x: sh.x + dx / d * l, y: sh.y + dy / d * l }]; }
    return { a, neck, hip, head, near, far: limb(sh, LIMB.arm, q[2], q[3]), leg: limb(hip, LIMB.leg, q[4], q[5]), leg2: limb(hip, LIMB.leg, q[6], q[7]) };
  }

  function stickman(g, x, y, z, X, Y) {
    const b = bones(x, y), P = (o) => [X(o.x), Y(o.y)], w = LIMB.w * z, dir = game.run.vx < -1 ? -1 : 1;
    const line = (l) => { const [a, m, e] = l.map(P); g.moveTo(...a); g.quadraticCurveTo(m[0] * 1.5 - (a[0] + e[0]) * 0.25, m[1] * 1.5 - (a[1] + e[1]) * 0.25, ...e); };
    const body = () => { g.beginPath(); line(b.far); line(b.leg2); g.moveTo(...P(b.neck)); g.lineTo(...P(b.hip)); line(b.leg); line(b.near); g.stroke(); }, [hx, hy] = P(b.head), R0 = LIMB.head * z;
    const band = (c, j, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(X(c[0].x), Y(c[0].y)); for (let i = 1; i < 4; i++) g.quadraticCurveTo(X(c[i].x), Y(c[i].y), X((c[i].x + c[i + 1].x) / 2), Y((c[i].y + c[i + 1].y) / 2)); g.stroke(); };
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = w + 0.13 * z; body(); g.beginPath(); g.arc(hx, hy, R0 + 0.065 * z, 0, 7); g.fill();
    if (S.band) S.band.forEach((c, j) => band(c, j, '#fff', 0.2 * z)); if (S.band) S.band.forEach((c, j) => band(c, j, j ? '#d92f4d' : '#ff4d67', 0.1 * z));
    g.strokeStyle = g.fillStyle = INK; g.lineWidth = w; body(); g.beginPath(); g.arc(hx, hy, R0, 0, 7); g.fill();
    // The headband itself, across the head.
    g.save(); g.translate(hx, hy); g.rotate(b.a); g.beginPath(); g.arc(0, 0, R0, 0, 7); g.clip(); g.fillStyle = '#ff4d67'; g.fillRect(-R0, -R0 * 0.42, R0 * 2, R0 * 0.5); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(dir > 0 ? 0 : -R0, -R0 * 0.42, R0, R0 * 0.2); g.restore();
  }

  /* ---------- The world ---------- */
  // The later worlds. SKIES: what hangs in the sky, painted once for the whole picture. LAND: the three rows in front of it (n: 0 far, 1 mid,
  // 2 near), each a strip of T points that repeats, so everything stays clear of its ends or goes on at the other one.
  const dot = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }, stars = (c, W, H, n) => { for (let k = 0; k < n; k++) { c.globalAlpha = fizz(0.25, 0.95); c.fillStyle = '#fff'; dot(c, fizz(W), fizz(H * 0.8), fizz(0.6, 1.8)); } c.globalAlpha = 1; };
  const waves = (c, T, hh, y, w, up) => { c.beginPath(); c.moveTo(0, hh); c.lineTo(0, y); for (let x = 0; x < T; x += w) c.quadraticCurveTo(x + w / 2, y - up, x + w, y); c.lineTo(T, hh); c.fill(); };
  const hills = (c, T, hh, y, n, up) => { c.beginPath(); c.moveTo(0, hh); for (let x = 0; x <= T; x += 10) { const q = x / T * 6.28318; c.lineTo(x, y + Math.sin(q * n + n) * up + Math.sin(q * (n + 3) + n * 2) * up * 0.4); } c.lineTo(T, hh); c.fill(); };
  const SKIES = {
    fair(c, W, H, sy) { stars(c, W, H * 0.6, 50); c.fillStyle = '#ffe9b8'; dot(c, W * 0.8, sy, 30); // Fireworks far away.
      for (const [x, y, r, col] of [[0.22, 0.24, 46, '#ffd23f'], [0.52, 0.15, 34, '#7fe0dd'], [0.93, 0.38, 40, '#ff8fb1']]) { c.strokeStyle = col; c.lineWidth = 3; c.lineCap = 'round'; c.globalAlpha = 0.75; for (let i = 0; i < 12; i++) { const a = i * 0.5236; c.beginPath(); c.moveTo(W * x + Math.cos(a) * r * 0.45, H * y + Math.sin(a) * r * 0.45); c.lineTo(W * x + Math.cos(a) * r, H * y + Math.sin(a) * r); c.stroke(); } } c.globalAlpha = 1; },
    mill(c, W, H, sy) { c.globalAlpha = 0.6; c.fillStyle = '#fffbe0'; dot(c, W * 0.8, sy, 44); c.globalAlpha = 0.85; c.fillStyle = '#fff'; for (const [x, y, k] of [[0.16, 0.2, 1], [0.5, 0.12, 0.75], [0.95, 0.36, 0.9]]) { for (const [dx, dy, r] of [[-34, 4, 17], [-12, -8, 24], [16, -3, 20], [38, 5, 14]]) dot(c, W * x + dx * k, H * y + dy * k, r * k); c.fillRect(W * x - 36 * k, H * y + 2 * k, 76 * k, 17 * k); } c.globalAlpha = 1; },
    ice(c, W, H) { stars(c, W, H * 0.8, 70); // The northern lights: curtains of light.
      for (const [y, col, a, k] of [[0.17, '#5dffb0', 0.5, 0], [0.27, '#4be3e0', 0.4, 2], [0.12, '#c58bff', 0.32, 4]]) for (let x = 0; x < W; x += 6) { const q = x / W * 6.28318, m = H * (y + 0.045 * Math.sin(q * 1.3 + k) + 0.02 * Math.sin(q * 3.1 + k * 2)), h = H * (0.17 + 0.05 * Math.sin(q * 2.3 + k)), f = c.createLinearGradient(0, m - h, 0, m + h * 0.35); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(0.72, col); f.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = a * (0.7 + 0.3 * Math.sin(x * 0.11 + k)); c.fillStyle = f; c.fillRect(x, m - h, 7, h * 1.35); } c.globalAlpha = 1; },
    sea(c, W, H, sy) { c.globalAlpha = 0.65; c.fillStyle = '#fffbe0'; dot(c, W * 0.8, sy, 46); c.globalAlpha = 0.25; dot(c, W * 0.8, sy, 74); c.globalAlpha = 0.9; c.strokeStyle = '#fff'; c.lineWidth = 3.5; c.lineCap = 'round'; for (const [x, y, k] of [[0.2, 0.2, 1], [0.29, 0.26, 0.7], [0.55, 0.16, 0.8]]) { c.beginPath(); c.moveTo(W * x - 15 * k, H * y - 6 * k); c.quadraticCurveTo(W * x - 7 * k, H * y - 12 * k, W * x, H * y); c.quadraticCurveTo(W * x + 7 * k, H * y - 12 * k, W * x + 15 * k, H * y - 6 * k); c.stroke(); } c.globalAlpha = 1; },
    neon(c, W, H) { stars(c, W, H * 0.6, 60); const x = W * 0.72, y = H * 0.42, r = Math.min(W, H) * 0.24, f = c.createLinearGradient(0, y - r, 0, y + r); f.addColorStop(0, '#ffe14a'); f.addColorStop(0.5, '#ff7a59'); f.addColorStop(1, '#ff2fa0'); c.save(); c.beginPath(); for (let i = 0, a = y - r; a < y + r; i++) { const h = r * 0.34 - i * r * 0.022; c.rect(x - r, a, r * 2, h); a += h + r * 0.03 + i * r * 0.016; } c.clip(); c.fillStyle = f; dot(c, x, y, r); c.restore(); },
    space(c, W, H) { stars(c, W, H * 1.2, 170); c.save(); c.translate(W * 0.8, H * 0.24); c.rotate(-0.32); const ring = (a, b) => { c.strokeStyle = '#ffe0b0'; c.lineWidth = 7; c.beginPath(); c.ellipse(0, 0, 76, 17, 0, a, b); c.stroke(); };
      ring(3.1, 6.33); c.fillStyle = '#f0a35e'; dot(c, 0, 0, 42); c.beginPath(); c.arc(0, 0, 42, 0, 7); c.save(); c.clip(); c.fillStyle = '#d9824a'; c.fillRect(-50, -20, 100, 8); c.fillRect(-50, 20, 100, 10); c.restore(); ring(0, 3.15); c.restore(); // The ring goes round it: first the half behind, then the one in front.
      c.fillStyle = '#6fd0e8'; dot(c, W * 0.2, H * 0.36, 19); c.fillStyle = '#8be08b'; dot(c, W * 0.2 - 5, H * 0.36 - 4, 7); dot(c, W * 0.2 + 8, H * 0.36 + 6, 5); },
  };
  const LAND = {
    fair(c, n, T, hh, base, w) {
      if (n === 0) { c.fillRect(0, base + 215, T, hh); c.strokeStyle = w.far; for (const [x, y, r] of [[210, 118, 104], [930, 150, 78]]) { c.lineWidth = 9; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.lineWidth = 4; for (let i = 0; i < 12; i++) { const a = i * 0.5236; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.stroke(); dot(c, x + Math.cos(a) * (r + 7), y + Math.sin(a) * (r + 7), 10); } c.lineWidth = 11; c.beginPath(); c.moveTo(x - r * 0.62, hh); c.lineTo(x, y); c.lineTo(x + r * 0.62, hh); c.stroke(); }
        c.lineWidth = 9; c.beginPath(); c.moveTo(420, hh); for (let x = 420; x <= 780; x += 10) c.lineTo(x, 180 - Math.sin((x - 420) / 360 * 9.42478) * 70 * (1 - (x - 420) / 800)); c.lineTo(780, hh); c.stroke(); c.lineWidth = 4; for (let x = 450; x < 780; x += 30) { c.beginPath(); c.moveTo(x, 180 - Math.sin((x - 420) / 360 * 9.42478) * 70 * (1 - (x - 420) / 800)); c.lineTo(x, hh); c.stroke(); } }
      if (n === 1) { c.fillRect(0, base + 190, T, hh); for (const [x, b, h] of [[90, 150, 120], [330, 110, 84], [520, 190, 150], [820, 130, 100], [1010, 110, 80], [1200, 170, 130]]) { const y = base + 196; c.fillStyle = w.mid; c.beginPath(); c.moveTo(x - b / 2, y); c.lineTo(x - b * 0.42, y - h * 0.5); c.lineTo(x, y - h); c.lineTo(x + b * 0.42, y - h * 0.5); c.lineTo(x + b / 2, y); c.fill(); c.fillRect(x - 2, y - h - 26, 4, 30); c.beginPath(); c.moveTo(x, y - h - 26); c.lineTo(x + 24, y - h - 18); c.lineTo(x, y - h - 10); c.fill(); c.save(); c.globalAlpha = 0.15; c.fillStyle = '#fff'; for (const k of [-0.3, 0.02, 0.3]) { c.beginPath(); c.moveTo(x, y - h); c.lineTo(x + b * (k - 0.07), y - h * 0.5); c.lineTo(x + b * (k + 0.07), y - h * 0.5); c.fill(); } c.restore(); } }
      if (n === 2) { hills(c, T, hh, base + 120, 2, 12); c.strokeStyle = w.near; c.lineWidth = 6; for (let x = 0; x < T; x += 200) { c.beginPath(); c.moveTo(x + 100, hh); c.lineTo(x + 100, base + 40); c.stroke(); c.lineWidth = 3; c.beginPath(); c.moveTo(x - 100, base + 40); c.quadraticCurveTo(x, base + 88, x + 100, base + 40); c.stroke(); if (!x) { c.beginPath(); c.moveTo(T - 100, base + 40); c.quadraticCurveTo(T, base + 88, T + 100, base + 40); c.stroke(); } c.lineWidth = 6; for (let i = 1; i < 6; i++) { const q = i / 6; c.save(); c.fillStyle = PARTY[(i + x / 200) % 4 | 0]; for (const o of [0, T]) dot(c, x - 100 + q * 200 + o, base + 40 + 96 * q * (1 - q) + 6, 5.5); c.restore(); } } }
    },
    mill(c, n, T, hh, base, w) {
      hills(c, T, hh, base + 110 - n * 14, 2 + n, 30 - n * 5);
      if (n < 2) for (const [x, k] of n ? [[260, 1.25], [980, 1.05]] : [[120, 0.7], [560, 0.85], [1180, 0.75]]) { const q = x / T * 6.28318, y = base + 110 - n * 14 + Math.sin(q * (2 + n) + 2 + n) * (30 - n * 5) + Math.sin(q * (5 + n) + (2 + n) * 2) * (30 - n * 5) * 0.4 + 12, t = y - 104 * k; c.save(); c.fillStyle = n ? '#c9853f' : '#e6bf72'; c.beginPath(); c.moveTo(x - 27 * k, y); c.lineTo(x - 16 * k, t); c.lineTo(x + 16 * k, t); c.lineTo(x + 27 * k, y); c.fill(); c.fillStyle = n ? '#a9552f' : '#d99a58'; c.beginPath(); c.moveTo(x - 21 * k, t + 2); c.lineTo(x, t - 25 * k); c.lineTo(x + 21 * k, t + 2); c.fill(); c.translate(x, t + 2); c.rotate(0.35 + x); for (let i = 0; i < 4; i++) { c.rotate(1.5708); c.fillStyle = n ? '#fff6dc' : '#fbeec2'; c.fillRect(3 * k, 5 * k, 15 * k, 62 * k); c.fillStyle = n ? '#a9552f' : '#d99a58'; c.fillRect(-2 * k, 0, 4 * k, 68 * k); } c.restore(); }
      if (n === 2) { c.save(); c.globalAlpha = 0.35; c.strokeStyle = '#fff2b8'; c.lineWidth = 3; c.lineCap = 'round'; for (let i = 0; i < 90; i++) { const x = fizz(8, T - 8), y = base + 128 + fizz(0, 160); c.beginPath(); c.moveTo(x, y); c.lineTo(x + fizz(-4, 4), y - 16); c.stroke(); } c.restore(); }
    },
    ice(c, n, T, hh, base, w) {
      if (n < 2) { c.beginPath(); c.moveTo(0, hh); c.lineTo(0, base + 200); const tops = []; for (let x = 0; x < T; ) { const b = Math.min(T - x, fizz(90, 190)), h = fizz(60, n ? 130 : 200); tops.push([x + b * 0.45, base + 200 - h, b]); c.lineTo(x + b * 0.45, base + 200 - h); c.lineTo(x + b, base + 200); x += b; } c.lineTo(T, hh); c.fill(); c.save(); c.globalAlpha = 0.4; c.fillStyle = '#fff'; for (const [x, y, b] of tops) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + b * 0.17, y + 34); c.lineTo(x + b * 0.05, y + 27); c.lineTo(x - b * 0.04, y + 40); c.lineTo(x - b * 0.13, y + 28); c.fill(); } c.restore(); }
      else { hills(c, T, hh, base + 120, 2, 22); for (const x of [70, 130, 480, 700, 760, 1090, 1290]) { const q = x / T * 6.28318, y = base + 126 + Math.sin(q * 2 + 2) * 22 + Math.sin(q * 5 + 4) * 9, k = 0.8 + (x % 7) / 14; c.save(); c.fillStyle = '#2f7f86'; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(x - (27 - i * 6) * k, y - i * 22 * k); c.lineTo(x, y - (44 + i * 22) * k); c.lineTo(x + (27 - i * 6) * k, y - i * 22 * k); c.fill(); } c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x - 9 * k, y - 70 * k); c.lineTo(x, y - 88 * k); c.lineTo(x + 9 * k, y - 70 * k); c.fill(); c.restore(); } }
    },
    sea(c, n, T, hh, base, w) {
      if (n === 0) { c.save(); c.fillStyle = '#f2d592'; for (const [x, b] of [[240, 170], [880, 120]]) { c.beginPath(); c.ellipse(x, base + 176, b, 44, 0, 3.14159, 6.28319); c.fill(); } c.strokeStyle = '#8a5a35'; c.lineCap = 'round'; for (const [x, h, d] of [[200, 120, 22], [290, 92, -18], [880, 110, 20]]) { c.lineWidth = 9; c.beginPath(); c.moveTo(x, base + 142); c.quadraticCurveTo(x + d * 0.2, base + 142 - h * 0.6, x + d, base + 142 - h); c.stroke(); c.fillStyle = '#2f9e6e'; for (const a of [-2.7, -2.1, -1.2, -0.5, 0.15, 3.1]) { const X = x + d, Y = base + 142 - h; c.beginPath(); c.moveTo(X, Y); c.quadraticCurveTo(X + Math.cos(a) * 34, Y + Math.sin(a) * 34 - 16, X + Math.cos(a) * 58, Y + Math.sin(a) * 40 + 12); c.quadraticCurveTo(X + Math.cos(a) * 26, Y + Math.sin(a) * 26 - 2, X, Y); c.fill(); } } c.restore(); waves(c, T, hh, base + 172, 70, 14); }
      if (n === 1) { for (const [x, k, sail] of [[360, 1, '#fff7e3'], [1060, 0.8, '#ffe3b0']]) { const y = base + 176; c.save(); c.fillStyle = '#5b3a29'; c.beginPath(); c.moveTo(x - 92 * k, y - 34 * k); c.lineTo(x + 96 * k, y - 34 * k); c.lineTo(x + 112 * k, y - 54 * k); c.quadraticCurveTo(x + 96 * k, y + 26 * k, x + 50 * k, y + 26 * k); c.lineTo(x - 62 * k, y + 26 * k); c.quadraticCurveTo(x - 92 * k, y + 8 * k, x - 92 * k, y - 34 * k); c.fill(); for (const [m, h, b] of [[-44, 118, 42], [26, 146, 52]]) { c.fillStyle = '#5b3a29'; c.fillRect(x + m * k - 3, y - h * k - 34 * k, 6, h * k); c.fillStyle = sail; for (const [a, z] of [[0.12, 0.42], [0.52, 0.86]]) { c.beginPath(); c.moveTo(x + (m - b * (0.6 + a * 0.4)) * k, y - (34 + h * (1 - a)) * k); c.lineTo(x + (m + b * (0.6 + a * 0.4)) * k, y - (34 + h * (1 - a)) * k); c.quadraticCurveTo(x + (m + b * 1.25) * k, y - (34 + h * (1 - (a + z) / 2)) * k, x + (m + b * (0.6 + z * 0.4)) * k, y - (34 + h * (1 - z)) * k); c.lineTo(x + (m - b * (0.6 + z * 0.4)) * k, y - (34 + h * (1 - z)) * k); c.quadraticCurveTo(x + (m - b * 0.3) * k, y - (34 + h * (1 - (a + z) / 2)) * k, x + (m - b * (0.6 + a * 0.4)) * k, y - (34 + h * (1 - a)) * k); c.fill(); } } c.fillStyle = INK; c.beginPath(); c.moveTo(x + 26 * k, y - 206 * k); c.lineTo(x + 64 * k, y - 196 * k); c.lineTo(x + 26 * k, y - 182 * k); c.fill(); c.restore(); } waves(c, T, hh, base + 168, 100, 24); }
      if (n === 2) { waves(c, T, hh, base + 118, 140, 40); c.save(); c.globalAlpha = 0.3; c.strokeStyle = '#fff'; c.lineWidth = 4; c.lineCap = 'round'; for (let x = 0; x < T; x += 140) { c.beginPath(); c.moveTo(x + 34, base + 128); c.quadraticCurveTo(x + 70, base + 114, x + 106, base + 128); c.stroke(); } c.restore(); }
    },
    neon(c, n, T, hh, base, w) {
      const col = ['#ff5cc8', '#7ef9ff', '#c58bff'][n]; c.lineJoin = 'round'; c.beginPath(); c.moveTo(0, hh); c.lineTo(0, base + 200);
      if (n === 0) { for (let x = 0; x < T; ) { const b = Math.min(T - x, fizz(130, 240)); c.lineTo(x + b / 2, base + 200 - b * 0.62); c.lineTo(x + b, base + 200); x += b; } }
      if (n === 1) { for (let x = 0; x < T; ) { const b = Math.min(T - x, fizz(60, 120)), h = fizz(30, 170); c.lineTo(x + 8, base + 200); c.lineTo(x + 8, base + 200 - h); c.lineTo(x + b - 8, base + 200 - h); c.lineTo(x + b - 8, base + 200); c.lineTo(x + b, base + 200); x += b; } }
      if (n === 2) { c.lineTo(0, base + 130); c.lineTo(T, base + 130); }
      c.lineTo(T, hh); c.fill(); c.save(); c.strokeStyle = col; c.globalAlpha = 0.28; c.lineWidth = 9; c.stroke(); c.globalAlpha = 0.95; c.lineWidth = 2.5; c.stroke();
      if (n === 1) { c.globalAlpha = 0.5; c.fillStyle = '#ffe14a'; for (let i = 0; i < 70; i++) c.fillRect(fizz(20, T - 30), base + fizz(110, 190), 5, 5); }
      if (n === 2) { c.globalAlpha = 0.5; c.lineWidth = 2; for (let y = base + 130, d = 13; y < hh; y += d, d *= 1.45) { c.beginPath(); c.moveTo(0, y); c.lineTo(T, y); c.stroke(); } for (let x = 0; x <= T; x += 70) { c.beginPath(); c.moveTo(x, base + 130); c.lineTo(x, hh); c.stroke(); } } c.restore();
    },
    space(c, n, T, hh, base, w) {
      if (n === 0) { c.fillRect(0, base + 330, T, hh); for (const [x, y, r] of [[160, 60, 26], [240, 100, 12], [470, 150, 34], [700, 40, 18], [860, 120, 40], [940, 70, 13], [1180, 90, 28], [1260, 150, 15]]) { c.fillStyle = w.far; c.beginPath(); for (let i = 0; i < 9; i++) { const a = i * 0.69813, q = r * fizz(0.8, 1.12); c.lineTo(x + Math.cos(a) * q, base + y + Math.sin(a) * q); } c.closePath(); c.fill(); c.save(); c.globalAlpha = 0.25; c.fillStyle = '#000'; dot(c, x - r * 0.25, base + y - r * 0.1, r * 0.24); dot(c, x + r * 0.35, base + y + r * 0.3, r * 0.16); c.restore(); } return; }
      const y0 = base + (n === 1 ? 120 : 130); hills(c, T, hh, y0, n + 1, n === 1 ? 24 : 14); c.save(); for (let i = 0; i < 13; i++) { const x = fizz(60, T - 60), r = fizz(16, 44), q = x / T * 6.28318, y = y0 + Math.sin(q * (n + 1) + n + 1) * (n === 1 ? 24 : 14) + fizz(34, 150); c.globalAlpha = 0.3; c.fillStyle = '#000'; c.beginPath(); c.ellipse(x, y, r, r * 0.32, 0, 0, 7); c.fill(); c.globalAlpha = 0.14; c.fillStyle = '#fff'; c.beginPath(); c.ellipse(x, y + r * 0.1, r * 1.12, r * 0.36, 0, 0.2, 2.94); c.fill(); }
      if (n === 1) for (const x of [420, 1130]) { const q = x / T * 6.28318, y = y0 + Math.sin(q * 2 + 2) * 24 + Math.sin(q * 5 + 4) * 9.6 + 8; c.globalAlpha = 1; c.fillStyle = '#6d6b9a'; c.beginPath(); c.moveTo(x - 17, y - 24); c.lineTo(x - 17, y - 78); c.quadraticCurveTo(x - 14, y - 112, x, y - 126); c.quadraticCurveTo(x + 14, y - 112, x + 17, y - 78); c.lineTo(x + 17, y - 24); c.fill(); c.fillStyle = '#8d4a72'; c.beginPath(); c.moveTo(x - 17, y - 52); c.lineTo(x - 34, y); c.lineTo(x - 17, y - 16); c.fill(); c.beginPath(); c.moveTo(x + 17, y - 52); c.lineTo(x + 34, y); c.lineTo(x + 17, y - 16); c.fill(); c.fillStyle = '#4b88a8'; dot(c, x, y - 80, 8); } c.restore();
    },
  };

  function backdrop(g) {
    const w = worldOf(game.level), W = view.W, H = view.H, i = Math.floor(game.level / 10) % WORLDS.length;
    g.drawImage(cached('sky' + i + W + 'x' + H, W, H, (c) => {
      const f = c.createLinearGradient(0, 0, 0, H); f.addColorStop(0, w.sky[0]); f.addColorStop(1, w.sky[1]); c.fillStyle = f; c.fillRect(0, 0, W, H); dice = 77 + i; const sy = view.tall ? H * 0.115 + 14 : H * 0.2;
      if (w.shape === 'peak') { for (let k = 0; k < 90; k++) { c.globalAlpha = fizz(0.25, 0.9); c.fillStyle = '#fff'; c.beginPath(); c.arc(fizz(W), fizz(H * 0.75), fizz(0.6, 1.7), 0, 7); c.fill(); } c.globalAlpha = 1; c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(W * 0.8, sy, 34, 0, 7); c.fill(); c.fillStyle = w.sky[0]; c.beginPath(); c.arc(W * 0.8 + 15, sy - 9, 29, 0, 7); c.fill(); }
      else if (SKIES[w.shape]) SKIES[w.shape](c, W, H, sy);
      else { c.globalAlpha = 0.5; c.fillStyle = '#fffbe0'; c.beginPath(); c.arc(W * 0.78, sy, 46, 0, 7); c.fill(); c.globalAlpha = 0.2; c.beginPath(); c.arc(W * 0.78, sy, 74, 0, 7); c.fill(); c.globalAlpha = 1; }
    }), 0, 0, W, H);
    // Three rows of shapes, each a strip that repeats. The nearer, the faster it goes by.
    [['far', 0.12, 0.40], ['mid', 0.24, 0.30], ['near', 0.42, 0.18]].forEach(([k, sp, up], n) => {
      const T = 1400, hh = 420, img = cached('hill' + i + k, T, hh, (c) => {
        c.fillStyle = w[k]; dice = 900 + i * 31 + n * 7; const base = 90;
        if (w.shape === 'hill') { c.beginPath(); c.moveTo(0, hh); for (let x = 0; x <= T; x += 10) { const q = x / T * 6.28318; c.lineTo(x, base + 60 + Math.sin(q * (2 + n) + n) * 42 + Math.sin(q * (5 + n) + n * 2) * 17); } c.lineTo(T, hh); c.fill(); for (let q = 0; q < 9; q++) { const x = fizz(60, T - 60), a = x / T * 6.28318, y = base + 60 + Math.sin(a * (2 + n) + n) * 42 + Math.sin(a * (5 + n) + n * 2) * 17, s = fizz(15, 30); c.beginPath(); c.arc(x, y - s * 1.1, s, 0, 7); c.fill(); c.fillRect(x - 3, y - s, 6, s + 12); } }
        if (w.shape === 'city') for (let x = 0; x < T; ) { const b = Math.min(T - x, fizz(56, 110)), h = fizz(20, 200); c.fillRect(x, base + h, b - (n ? 6 : 0) + 1, hh); if (fizz() < 0.35) c.fillRect(x + b / 2 - 2, base + h - 34, 4, 40); c.save(); c.globalAlpha = 0.16; c.fillStyle = '#fff'; for (let yy = base + h + 14; yy < hh - 30; yy += 24) for (let xx = x + 11; xx < x + b - 20; xx += 19) if (fizz() < 0.4) c.fillRect(xx, yy, 8, 11); c.restore(); x += b; }
        if (w.shape === 'puff') { c.fillRect(0, base + 170, T, hh); for (let x = 0; x < T; x += 70) { const s = fizz(46, 92), y = base + 180 - fizz(0, 34); for (const o of [0, T, -T]) { c.beginPath(); c.arc(x + o, y, s, 0, 7); c.fill(); } } }
        if (LAND[w.shape]) LAND[w.shape](c, n, T, hh, base, w);
        if (w.shape === 'peak') { c.beginPath(); c.moveTo(0, hh); let y = 200; c.lineTo(0, base + y); for (let x = 0; x < T; ) { const s = fizz(70, 150); x = Math.min(T, x + s); y = x >= T ? 200 : y > 120 ? fizz(0, 80) : fizz(150, 240); c.lineTo(x, base + y); } c.lineTo(T, hh); c.fill(); }
      });
      const off = ((S.cx * sp * 26) % T + T) % T, y = H - hh * (0.45 + up) - S.cy * sp * 9 - 26;
      for (let x = -off; x < W; x += T) g.drawImage(img, x, y, T + 0.6, hh); if (y + hh < H) { g.fillStyle = w[k]; g.fillRect(0, y + hh - 1, W, H); }
    });
  }

  const pill = (g, ax, ay, bx, by, lw, c) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); };
  function bar(g, b, w) {
    const r = game.run, z = S.z; let [ax, ay, bx, by] = ends(b, r.t); const wob = S.wob.get(b); if (wob) { const o = wob.a; ax += wob.nx * o; bx += wob.nx * o; ay += wob.ny * o; by += wob.ny * o; }
    ax = toX(ax); ay = toY(ay); bx = toX(bx); by = toY(by); if (Math.max(ax, bx) < -80 || Math.min(ax, bx) > view.W + 80) return;
    const t = R.BAR * 2 * z, dx = bx - ax, dy = by - ay, len = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / len, uy = dy / len; let nx = uy, ny = -ux; if (ny > 0.001 || (Math.abs(ny) < 0.01 && nx > 0)) { nx = -nx; ny = -ny; }
    g.lineCap = 'round';
    if (b.spin) { const cx = toX(b.x), cy = toY(b.y); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.setLineDash([5, 9]); g.beginPath(); g.arc(cx, cy, b.bx * z, 0, 7); g.stroke(); g.setLineDash([]); }
    else if (b.T) { const X = toX(b.x), Y = toY(b.y), kx = b.mx * z, ky = b.my * z; g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.setLineDash([5, 9]); g.beginPath(); g.moveTo(X - kx, Y - ky); g.lineTo(X + kx, Y + ky); g.stroke(); g.setLineDash([]); }
    if (b.kind === 'spike') {
      const n = Math.max(2, Math.round(len / (0.42 * z))), s = len / n, h = 0.3 * z; g.lineJoin = 'round'; g.fillStyle = '#ff3b52'; g.strokeStyle = INK; g.lineWidth = 4;
      for (const side of [1, -1]) { g.beginPath(); for (let i = 0; i < n; i++) { const X = ax + ux * s * i, Y = ay + uy * s * i, o = t * 0.3 * side; g.moveTo(X + nx * o, Y + ny * o); g.lineTo(X + ux * s / 2 + nx * (o + h * side), Y + uy * s / 2 + ny * (o + h * side)); g.lineTo(X + ux * s + nx * o, Y + uy * s + ny * o); } g.stroke(); g.fill(); }
      pill(g, ax, ay, bx, by, t * 0.86 + 6, INK); pill(g, ax, ay, bx, by, t * 0.86, '#c2203a'); pill(g, ax + nx * t * 0.17, ay + ny * t * 0.17, bx + nx * t * 0.17, by + ny * t * 0.17, t * 0.18, '#ff7d8c');
    } else if (b.kind === 'pad') {
      pill(g, ax, ay, bx, by, t + 6, INK); pill(g, ax, ay, bx, by, t, '#ffb800'); pill(g, ax + nx * t * 0.16, ay + ny * t * 0.16, bx + nx * t * 0.16, by + ny * t * 0.16, t * 0.62, '#ffe14a');
      // Arrows show which way it shoots you: straight off its face.
      g.strokeStyle = INK; g.lineWidth = 3; g.lineJoin = 'round'; const n = Math.max(1, Math.round(len / (0.95 * z))), s = t * 0.2; g.beginPath(); for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, X = ax + dx * k, Y = ay + dy * k; g.moveTo(X - ux * s - nx * s * 0.6, Y - uy * s - ny * s * 0.6); g.lineTo(X + nx * s * 0.7, Y + ny * s * 0.7); g.lineTo(X + ux * s - nx * s * 0.6, Y + uy * s - ny * s * 0.6); } g.stroke();
    } else if (b.kind === 'start') {
      pill(g, ax, ay, bx, by, t + 6, INK); pill(g, ax, ay, bx, by, t, '#fff'); g.save(); g.beginPath(); g.lineCap = 'butt'; g.strokeStyle = INK; g.lineWidth = t / 2; g.setLineDash([t / 2, t / 2]); g.moveTo(ax, ay - t / 4); g.lineTo(bx, by - t / 4); g.moveTo(ax + t / 2, ay + t / 4); g.lineTo(bx, by + t / 4); g.stroke(); g.restore();
    } else {
      pill(g, ax, ay, bx, by, t + 6, INK); pill(g, ax, ay, bx, by, t, w.bar); pill(g, ax + nx * t * 0.17, ay + ny * t * 0.17, bx + nx * t * 0.17, by + ny * t * 0.17, t * 0.34, w.lid);
      if (b.spin) { g.fillStyle = INK; g.beginPath(); g.arc(toX(b.x), toY(b.y), t * 0.36, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(toX(b.x), toY(b.y), t * 0.17, 0, 7); g.fill(); }
    }
  }

  // The dotted line that a fan, a cannon or a ring moves along.
  function path(g, o) { if (!o.T) return; const X = toX(o.x), Y = toY(o.y), kx = o.mx * S.z, ky = o.my * S.z; g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 3; g.lineCap = 'round'; g.setLineDash([1, 10]); g.beginPath(); g.moveTo(X - kx, Y - ky); g.lineTo(X + kx, Y + ky); g.stroke(); g.setLineDash([]); }

  // A wheel is only thin and half clear, because you fly right through it. Its hooks are drawn like all the others.
  function wheel(g, o) {
    const r = game.run, z = S.z, x = toX(o.x), y = toY(o.y), q = o.R * z, m = Math.round(o.R * 6); if (x < -q - 60 || x > view.W + q + 60) return;
    g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 0.13 * z; g.beginPath(); g.arc(x, y, q, 0, 7); g.stroke(); g.lineWidth = 0.07 * z; g.beginPath(); g.arc(x, y, q * 0.8, 0, 7); g.stroke();
    g.beginPath(); for (let i = 0; i < o.n * 2; i++) { const [c, s] = turn(r.t / o.T + o.ph + i / o.n / 2); g.moveTo(x, y); g.lineTo(x + c * q, y + s * q); } g.stroke();
    for (let i = 0; i < m; i++) { const [c, s] = turn(r.t / o.T + o.ph + i / m); g.fillStyle = ['#ffd23f', '#ff8fb1', '#7fe0dd'][(i + Math.floor(S.t * 3)) % 3]; dot(g, x + c * q, y + s * q, 0.1 * z); }
    g.fillStyle = INK; dot(g, x, y, 0.27 * z); g.fillStyle = '#fff'; dot(g, x, y, 0.13 * z);
  }

  // A fan: a box with propellers, and the wind above it as far as it reaches.
  function fan(g, f) {
    const r = game.run, z = S.z, [wx, wy] = at(f, r.t), x = toX(wx), y = toY(wy), h = f.half * z, up = f.up * z, n = Math.max(1, Math.round(f.half / 1.4)); if (x + h < -60 || x - h > view.W + 60) return;
    path(g, f); const c = g.createLinearGradient(0, y, 0, y - up); c.addColorStop(0, 'rgba(255,255,255,.42)'); c.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = c; g.fillRect(x - h, y - up, h * 2, up);
    g.lineCap = 'round'; g.lineWidth = 0.12 * z; const m = Math.round(f.half * 4);
    for (let i = 0; i < m; i++) { const k = (S.t * (0.6 + (i * 5 % 7) * 0.05) + i * 0.618) % 1, X = x + ((i + 0.5) / m * 2 - 1) * h * 0.94, Y = y - k * up; g.strokeStyle = 'rgba(255,255,255,' + (Math.min(1, k * 6, (1 - k) * 2.2)).toFixed(2) + ')'; g.beginPath(); g.moveTo(X, Y); g.lineTo(X, Math.max(y - up, Y - 0.9 * z)); g.stroke(); }
    for (let i = 0; i < n; i++) {
      const X = x + ((i + 0.5) / n * 2 - 1) * h, b = h / n * 0.86 * Math.cos(S.t * 17 + i * 1.3); g.fillStyle = INK; g.fillRect(X - 0.08 * z, y - 0.12 * z, 0.16 * z, 0.3 * z);
      for (const e of [b, -b]) { g.beginPath(); g.ellipse(X + e / 2, y - 0.14 * z, Math.abs(e) / 2, 0.12 * z, 0, 0, 7); g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 5; g.stroke(); g.fill(); } g.fillStyle = '#ff5d73'; g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.arc(X, y - 0.14 * z, 0.15 * z, 0, 7); g.fill(); g.stroke();
    }
    g.fillStyle = INK; round(g, x - h - 3, y + 0.1 * z - 3, h * 2 + 6, 0.62 * z + 6, 0.2 * z + 3); g.fill(); g.fillStyle = '#4763b8'; round(g, x - h, y + 0.1 * z, h * 2, 0.62 * z, 0.2 * z); g.fill(); g.fillStyle = '#8fa8f0'; round(g, x - h + 0.12 * z, y + 0.18 * z, h * 2 - 0.24 * z, 0.14 * z, 0.07 * z); g.fill();
  }

  // A cannon. While you sit in it, dots show the way you would fly.
  function cannon(g, c, i) {
    const r = game.run, z = S.z, [wx, wy] = at(c, r.t), x = toX(wx), y = toY(wy); if (x < -90 || x > view.W + 90) return;
    const [ux, uy] = aims(c, r.t), full = r.gun === i, k = full ? 1 + 0.03 * Math.sin(S.t * 9) + Math.max(0, 0.18 - r.gunT) : 1, back = r.from === i ? S.kick * 0.4 * z : 0; path(g, c);
    if (full) { g.fillStyle = '#fff'; for (let q = 0; q < 9; q++) { const t = 0.07 + (q + (S.t * 2.5) % 1) * 0.062; g.globalAlpha = clamp(1.1 - t * 1.5, 0, 1); dot(g, toX(wx + ux * (1 + R.SHOT * t)), toY(wy + uy * (1 + R.SHOT * t) + R.G * r.L.g * t * t / 2), (0.15 - t * 0.12) * z); } g.globalAlpha = 1; }
    g.save(); g.translate(x, y); g.scale(k, k); g.save(); g.rotate(Math.atan2(uy, ux)); g.translate(-back, 0); g.lineJoin = 'round';
    g.beginPath(); g.moveTo(0.7 * z, -0.5 * z); g.lineTo(-0.45 * z, -0.62 * z); g.arc(-0.45 * z, 0, 0.62 * z, -1.5708, 1.5708, true); g.lineTo(0.7 * z, 0.5 * z); g.closePath(); g.strokeStyle = INK; g.lineWidth = 6; g.stroke(); g.fillStyle = '#3f4a78'; g.fill();
    g.fillStyle = '#7f8cc4'; round(g, -0.6 * z, -0.42 * z, 1.2 * z, 0.16 * z, 0.08 * z); g.fill(); g.fillStyle = INK; g.fillRect(-0.32 * z, -0.6 * z, 0.09 * z, 1.2 * z);
    g.fillStyle = INK; round(g, 0.58 * z - 3, -0.64 * z - 3, 0.3 * z + 6, 1.28 * z + 6, 0.1 * z + 3); g.fill(); g.fillStyle = full ? '#ffe14a' : '#ffb800'; round(g, 0.58 * z, -0.64 * z, 0.3 * z, 1.28 * z, 0.1 * z); g.fill(); g.restore();
    // Its wheel stands on nothing, like everything here.
    g.fillStyle = INK; dot(g, -0.12 * z, 0.62 * z, 0.5 * z + 3); g.fillStyle = '#c98d5a'; dot(g, -0.12 * z, 0.62 * z, 0.5 * z); g.fillStyle = '#8a5a35'; dot(g, -0.12 * z, 0.62 * z, 0.36 * z); g.strokeStyle = '#c98d5a'; g.lineWidth = 0.09 * z; g.beginPath(); for (let q = 0; q < 4; q++) { const a = q * 0.7854 + 0.3; g.moveTo(-0.12 * z + Math.cos(a) * 0.4 * z, 0.62 * z + Math.sin(a) * 0.4 * z); g.lineTo(-0.12 * z - Math.cos(a) * 0.4 * z, 0.62 * z - Math.sin(a) * 0.4 * z); } g.stroke(); g.fillStyle = INK; dot(g, -0.12 * z, 0.62 * z, 0.13 * z); g.restore();
  }

  // A ring, seen a bit from the side: half of it is behind him, half in front.
  function ring(g, o, i, front) {
    const r = game.run, z = S.z, [wx, wy] = at(o, r.t), x = toX(wx), y = toY(wy), hot = S.ringHot[i] || 0, q = (1.35 + hot * 0.4) * z; if (x < -90 || x > view.W + 90) return; if (!front) path(g, o);
    g.save(); g.translate(x, y); g.rotate(Math.atan2(o.dy, o.dx)); g.lineCap = 'butt';
    if (!front) { g.fillStyle = 'rgba(126,249,255,' + (0.2 + hot * 0.5) + ')'; g.beginPath(); g.ellipse(0, 0, q * 0.36, q, 0, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 0.13 * z; for (let k = 0; k < 3; k++) { const a = (S.t * 1.6 + k / 3) % 1, X = (a * 2.6 - 1.1) * z; g.globalAlpha = Math.sin(a * 3.14) * 0.9; g.beginPath(); g.moveTo(X - 0.16 * z, -0.3 * z); g.lineTo(X + 0.12 * z, 0); g.lineTo(X - 0.16 * z, 0.3 * z); g.stroke(); } g.globalAlpha = 1; g.lineCap = 'butt'; }
    for (const [c, w] of [[INK, 0.34 * z], [hot > 0.3 ? '#fff' : '#22d3ee', 0.34 * z - 6], [hot > 0.3 ? '#fff' : '#b8fbff', 0.09 * z]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); if (front) g.ellipse(0, 0, q * 0.36, q, 0, -1.58, 1.58); else g.ellipse(0, 0, q * 0.36, q, 0, 1.56, 4.73); g.stroke(); } g.restore();
  }

  // A hook of ice sits in a block that cracks more and more. The white line round it shows how long it still holds.
  function block(g, x, y, i, left) {
    const z = S.z, q = 0.6 * z; g.save(); g.translate(x, y); if (left < 1) { g.strokeStyle = left < 0.35 ? '#ff5d73' : '#fff'; g.lineWidth = 0.12 * z; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, q * 1.75, -1.5708, -1.5708 + 6.28318 * left); g.stroke(); }
    g.rotate(Math.sin(i * 2.4) * 0.16); g.fillStyle = INK; round(g, -q - 3, -q - 3, q * 2 + 6, q * 2 + 6, 0.2 * z + 3); g.fill(); g.fillStyle = '#bdeaff'; round(g, -q, -q, q * 2, q * 2, 0.2 * z); g.fill(); g.fillStyle = '#eefaff'; g.beginPath(); g.moveTo(-q * 0.8, -q * 0.05); g.lineTo(-q * 0.05, -q * 0.8); g.lineTo(q * 0.3, -q * 0.8); g.lineTo(-q * 0.8, q * 0.3); g.fill();
    if (left < 1) { g.strokeStyle = '#2f7fb8'; g.lineWidth = 2.5; g.lineJoin = 'round'; g.beginPath(); const n = Math.ceil((1 - left) * 7); for (let k = 0; k < n; k++) { const a = k * 2.4 + i, P = (d, e) => [Math.cos(a + e) * q * d, Math.sin(a + e) * q * d]; g.moveTo(...P(0.5, 0)); g.lineTo(...P(0.72, 0.3)); g.lineTo(...P(0.8, -0.1)); g.lineTo(...P(1, 0.12)); } g.stroke(); } g.restore();
  }

  function hook(g, h, i, w) {
    const r = game.run, z = S.z, [hx, hy] = at(h, r.t); let x = toX(hx), y = toY(hy); if (x < -60 || x > view.W + 60 || r.ice[i] < 0) return;
    const lit = S.lit[i] || 0, hot = S.hot[i] || 0, R1 = (0.33 + lit * 0.09 + hot * 0.12) * z;
    if (h.T && !h.R) { const kx = h.mx * z, ky = h.my * z, X = toX(h.x), Y = toY(h.y); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 3; g.lineCap = 'round'; g.setLineDash([1, 10]); g.beginPath(); g.moveTo(X - kx, Y - ky); g.lineTo(X + kx, Y + ky); g.stroke(); g.setLineDash([]); }
    if (h.ice) { const left = r.ice[i] > 0 ? r.ice[i] / h.ice : 1; if (left < 1) { x += Math.sin(S.t * 90) * (1 - left) * 0.07 * z; y += Math.cos(S.t * 83) * (1 - left) * 0.07 * z; } block(g, x, y, i, left); }
    if (lit > 0.02) { g.globalAlpha = lit * 0.45; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, R1 + (0.2 + 0.09 * Math.sin(S.t * 7)) * z, 0, 7); g.fill(); g.globalAlpha = 1; }
    g.fillStyle = INK; g.beginPath(); g.arc(x, y, R1 + 3, 0, 7); g.fill(); g.fillStyle = lit > 0.5 ? '#ffd23f' : '#fff'; g.beginPath(); g.arc(x, y, R1, 0, 7); g.fill(); g.fillStyle = INK; g.beginPath(); g.arc(x, y, R1 * 0.46, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = Math.max(1.5, R1 * 0.13); g.lineCap = 'round'; g.beginPath(); g.arc(x, y, R1 * 0.72, 3.5, 4.5); g.stroke();
  }

  function finish(g) {
    const r = game.run, z = S.z, q = 0.55 * z, x = toX(r.L.end); if (x > view.W + 60 || x < -200) return;
    // A tall chequered band, a bit slanted, from the top of the picture to the bottom.
    g.save(); const sl = 0.12, wob = r.mode === 'won' ? Math.max(0, 1 - r.downT * 2) * 0.3 : 0, y0 = toY(Math.floor((S.cy - view.H / z / 2) / 0.55 / 2) * 1.1) - 2 * q, n = Math.ceil(view.H / q) + 5;
    const X = (y) => x - (y - view.H / 2) * sl * 0 + Math.sin(y * 0.02 + S.t * 9) * wob * z;
    g.fillStyle = INK; g.fillRect(x - q * 1.5 - 4 + 0, -10, q * 3 + 8, view.H + 20);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { g.fillStyle = (i + c) % 2 ? INK : '#fff'; g.fillRect(X(y0 + i * q) - q * 1.5 + c * q, y0 + i * q, q + 0.5, q + 0.5); }
    g.restore();
  }

  function rope(g) {
    const r = game.run, z = S.z; if (!r.rope) {
      // A dotted line to the hook that would catch you.
      if (r.mode === 'go' && r.aim >= 0 && r.airT > 0.04) { const [hx, hy] = at(r.L.hooks[r.aim], r.t); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2.5; g.lineCap = 'round'; g.setLineDash([1, 9]); g.beginPath(); g.moveTo(toX(r.x), toY(r.y)); g.lineTo(toX(hx), toY(hy)); g.stroke(); g.setLineDash([]); }
      return;
    }
    const b = bones(r.x, r.y), e = b.near[2], k = Math.min(1, S.throwT / 0.06), hx = e.x + (r.rope.hx - e.x) * k, hy = e.y + (r.rope.hy - e.y) * k, dx = hx - e.x, dy = hy - e.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    const slack = clamp((r.rope.L - Math.sqrt((r.x - r.rope.hx) ** 2 + (r.y - r.rope.hy) ** 2)) * 0.5, 0, 2), wig = Math.max(0, 1 - S.throwT * 4.5) * Math.sin(S.throwT * 60) * 0.5, mx = (hx + e.x) / 2 - dy / d * wig, my = (hy + e.y) / 2 + dx / d * wig + slack;
    for (const [c, w] of [['rgba(255,255,255,.95)', 0.17 * z], [INK, 0.075 * z]]) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(toX(e.x), toY(e.y)); g.quadraticCurveTo(toX(mx), toY(my), toX(hx), toY(hy)); g.stroke(); }
  }

  // The plank he lands on behind the finish line. It grows from the middle.
  function plank(g, r) { const k = clamp((r.downT - 0.25) / 0.22, 0, 1), w = 1.5 * k * (2 - k); if (k > 0) bar(g, { kind: 'start', x: r.x, y: r.y + 1.29, ax: -w, ay: 0, bx: w, by: 0, mx: 0, my: 0, T: 0, ph: 0, spin: 0 }, WORLDS[0]); }

  // The line behind him: white, and gold with a white edge after a really fast throw (the double somersault).
  function trail(g) {
    const T = S.trail; if (T.length < 3) return;
    const strip = (from, to, gold) => {
      const L = [], Q = [], life = gold ? 0.7 : 0.42;
      for (let i = from; i <= to; i++) { const a = T[Math.max(0, i - 1)], b = T[Math.min(T.length - 1, i + 1)], dx = a.x - b.x, dy = a.y - b.y, d = Math.sqrt(dx * dx + dy * dy) || 1, k = Math.max(0, 1 - T[i].t / life) * clamp((T[i].v - 5) / 12, 0, 1) * (gold ? 0.32 * Math.min(1, (to - i) / 5) : 0.26); L.push([T[i].x - dy / d * k, T[i].y + dx / d * k]); Q.push([T[i].x + dy / d * k, T[i].y - dx / d * k]); }
      g.beginPath(); L.concat(Q.reverse()).forEach(([x, y], i) => (i ? g.lineTo(toX(x), toY(y)) : g.moveTo(toX(x), toY(y)))); g.closePath();
      if (gold) { g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke(); g.fillStyle = '#ffc21f'; } else g.fillStyle = 'rgba(255,255,255,.55)'; g.fill();
    };
    for (let i = 0; i < T.length - 1; ) { let j = i; while (j < T.length - 1 && T[j + 1].gold === T[i].gold) j++; strip(i, Math.min(j + 1, T.length - 1), T[i].gold); i = j + 1; }
  }

  function bits(g) {
    for (const o of S.bits) { const k = 1 - o.t / o.life, x = toX(o.x), y = toY(o.y); g.fillStyle = o.c; if (o.kind === 'conf') { g.save(); g.globalAlpha = Math.min(1, k * 3); g.translate(x, y); g.rotate(o.a); g.scale(1, Math.sin(o.a * 1.7)); g.fillRect(-o.r * S.z, -o.r * S.z * 0.6, o.r * 2 * S.z, o.r * 1.2 * S.z); g.restore(); } else { g.beginPath(); g.arc(x, y, Math.max(0.1, o.r * S.z * k), 0, 7); g.fill(); } }
  }

  /* ---------- Words and buttons on the picture ---------- */
  try { const f = new FontFace('Lilita One', 'url(' + (Arcade.root || '') + 'fonts/lilita-one.woff2)'); document.fonts.add(f); f.load().catch(() => {}); } catch (e) { /* The next letters in the list do. */ }
  const F = (s) => `400 ${Math.round(s)}px "Lilita One", "Arial Black", sans-serif`;
  function words(g, text, x, y, size, color = '#fff', o = {}) {
    g.save(); g.translate(x, y); if (o.k !== undefined) g.scale(o.k, o.k); if (o.a !== undefined) g.globalAlpha = clamp(o.a, 0, 1); if (o.tilt) g.rotate(o.tilt);
    g.font = F(size); g.textAlign = o.align || 'center'; g.textBaseline = 'middle'; const wide = g.measureText(text).width, max = o.max || view.W - 36; if (wide > max) g.scale(max / wide, max / wide);
    g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = Math.max(4, size * 0.2); if (!o.flat) { g.strokeText(text, 0, size * 0.05); g.strokeText(text, 0, 0); } g.fillStyle = color; g.fillText(text, 0, 0); g.restore();
  }
  const round = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  let hits = []; const hit = (id, x, y, w, h) => hits.push({ id, x, y, w, h });
  function button(g, id, x, y, w, h, fill = '#fff') { const on = game.over === id; g.fillStyle = INK; round(g, x - 3, y - 3 + (on ? 1 : 0), w + 6, h + 9, 13); g.fill(); g.fillStyle = fill; round(g, x, y, w, h, 11); g.fill(); if (on) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fill(); } hit(id, x - 6, y - 6, w + 12, h + 14); }
  const secs = (t) => (Math.floor(t * 100) / 100).toFixed(2) + ' s';

  function hud(g) {
    const r = game.run, W = view.W, y = 20, w = worldOf(game.level);
    // Two small buttons, and how far it is to the finish between this level's number and the next one's.
    const b = view.b, q = b / 40, icon = (x, draw) => { g.save(); g.translate(x, 14); g.scale(q, q); g.fillStyle = g.strokeStyle = INK; draw(); g.restore(); };
    button(g, 'levels', 14, 14, b, b * 0.95); icon(14, () => { for (let i = 0; i < 9; i++) g.fillRect(10 + (i % 3) * 8, 9 + Math.floor(i / 3) * 8, 5, 5); });
    if (r.mode === 'go') { button(g, 'again', 26 + b, 14, b, b * 0.95); icon(26 + b, () => { g.lineWidth = 4; g.lineCap = 'butt'; g.beginPath(); g.arc(20, 19, 9, -0.6, 4.4); g.stroke(); g.beginPath(); g.moveTo(22, 6); g.lineTo(33, 10); g.lineTo(24, 18); g.fill(); }); }
    if (r.mode === 'won') return;
    const L = Math.min(W * 0.42, 300), x0 = W / 2 - L / 2 + (view.tall ? 26 + (b - 40) * 1.2 : 0), k = clamp(r.x / r.L.end, 0, 1);
    g.fillStyle = INK; round(g, x0 - 4, y, L + 8, 22, 11); g.fill(); g.fillStyle = 'rgba(255,255,255,.28)'; round(g, x0, y + 4, L, 14, 7); g.fill(); g.fillStyle = '#ffd23f'; round(g, x0, y + 4, Math.max(14, L * k), 14, 7); g.fill();
    for (const [x, n, on] of [[x0 - 6, game.level + 1, true], [x0 + L + 6, game.level + 2, false]]) { g.fillStyle = INK; g.beginPath(); g.arc(x, y + 11, 21, 0, 7); g.fill(); g.fillStyle = on ? '#ffd23f' : '#fff'; g.beginPath(); g.arc(x, y + 11, 17, 0, 7); g.fill(); g.font = F(n > 99 ? 15 : 19); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK; if (n <= LEVELS.length) g.fillText(n, x, y + 12); else for (let i = 0; i < 16; i++) if ((i + Math.floor(i / 4)) % 2) g.fillRect(x - 10 + (i % 4) * 5, y + 1 + Math.floor(i / 4) * 5, 5, 5); }
    const cx = W / 2, low = view.H - (view.tall ? 150 : 66), beat = 1 + 0.05 * Math.sin(S.t * 5), lv = LEVELS[game.level];
    if (r.mode === 'ready') {
      // On a wide picture the words stand low, so they never cover the first hook.
      const tall = view.tall, tx = tall ? cx : view.W * 0.62, top = tall ? Math.min(view.H * 0.19, toY(r.L.hooks[0].y) - (game.level ? 90 : 146)) : view.H * 0.63; // Upright: always above the first hook.
      if (game.level === 0) { words(g, 'STICK', tx - (tall ? 0 : 98), top, tall ? 84 : 66, '#fff', { tilt: -0.03 }); words(g, 'SWING', tx + (tall ? 0 : 108), top + (tall ? 78 : 0), tall ? 84 : 66, '#ffd23f', { tilt: -0.03 }); }
      else { words(g, 'LEVEL ' + (game.level + 1), tx, top, tall ? 62 : 54); if (lv.tip) words(g, lv.tip, tx, top + (tall ? 50 : 44), 25, '#ffd23f'); }
      words(g, 'HOLD TO SWING', cx, low, 34, '#fff', { k: beat });
      if (game.falls >= 8 && game.level < LEVELS.length - 1) { const bw = 168, bx = view.tall ? cx - bw / 2 : W - bw - 20, by = view.tall ? low + 44 : view.H - 72; button(g, 'skip', bx, by, bw, 44); words(g, 'SKIP THIS LEVEL', bx + bw / 2, by + 23, 18, INK, { flat: true }); }
    } else if (r.gun >= 0 && !game.save.best[game.level] && Object.keys(game.save.best).filter((k) => LEVELS[k] && / c /.test(LEVELS[k].map)).length < 2) words(g, 'TAP TO SHOOT!', cx, low, 44, '#ffd23f', { k: beat }); // Until two levels with cannons are cleared.
    else if (r.mode === 'go' && game.level < 2 && !game.save.best[1]) {
      // The first two levels say when to press.
      const o = r.rope; if (o) { const ux = (r.x - o.hx) / o.L; if (ux > 0.42 && r.vx > 0 && r.y > o.hy) words(g, 'LET GO!', cx, low, 44, '#ffd23f', { k: 1.05 }); else words(g, 'KEEP HOLDING', cx, low, 32, '#fff'); }
      else if (r.airT > 0.12 && r.aim >= 0 && r.L.hooks[r.aim].x > r.x) words(g, 'HOLD!', cx, low, 44, '#fff', { k: 1.05 });
    }
  }

  function wonCard(g) {
    const r = game.run, W = view.W, H = view.H, cx = W / 2, c = S.card, pop = (d) => { const k = clamp((r.downT - d) / 0.28, 0, 1), q = 1 - k; return 1 + (k < 1 ? -q * q * q * 1.0 + Math.sin(k * 3.14) * 0.16 : 0); }, y = H * (view.tall ? 0.17 : 0.16), last = game.level === LEVELS.length - 1;
    if (r.downT > 0.12) words(g, 'LEVEL ' + (game.level + 1), cx, y, 34, '#fff', { k: pop(0.12) });
    if (r.downT > 0.2) words(g, last ? 'ALL DONE!' : 'CLEARED!', cx, y + 56, view.tall ? 78 : 70, '#ffd23f', { k: pop(0.2), tilt: -0.03 });
    if (r.downT > 0.5) words(g, secs(r.time) + (game.record && game.hadBest ? '   NEW BEST!' : game.hadBest ? '   BEST ' + secs(game.save.best[game.level]) : ''), cx, y + 112, 27, '#fff', { a: (r.downT - 0.5) * 5 });
    if (r.downT > 0.6) { const w = 230, h = 62, by = H - (view.tall ? 210 : 92), k = 1 + 0.03 * Math.sin(S.t * 6); g.save(); g.translate(cx, by + h / 2); g.scale(k, k); g.translate(-cx, -by - h / 2); button(g, last ? 'levels' : 'next', cx - w / 2, by, w, h, '#3ddc97'); g.restore(); words(g, last ? 'ALL LEVELS' : 'NEXT LEVEL', cx, by + h / 2 + 1, 31, '#fff'); }
  }

  // The page with the levels, fifty at a time (PAGE): one colour for every ten.
  const PAGE = 50;
  function levelPage(g) {
    const W = view.W, H = view.H, n = LEVELS.length, cols = view.tall ? 5 : 10, rows = PAGE / cols, top = 92, from = game.part * PAGE, tx = view.tall ? (208 + W - 18 - view.b) / 2 : W / 2, s = Math.min((W - 32) / cols, (H - top - 18) / rows, 104), gap = Math.max(7, s * 0.13), x0 = W / 2 - s * cols / 2, y0 = top + Math.max(0, (H - top - 18 - s * rows) * (view.tall ? 0.3 : 0.5)), done = Math.max(Object.keys(game.save.best).length, elsewhere());
    g.fillStyle = 'rgba(16,15,34,.62)'; g.fillRect(0, 0, W, H); words(g, 'LEVELS', tx, 34, 42, '#ffd23f'); words(g, done + ' of ' + n + ' cleared', tx, 70, 19, '#fff');
    const b = view.b, bx = W - 18 - b, m = b * 0.3; button(g, 'close', bx, 14, b, b * 0.95); g.strokeStyle = INK; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(bx + m, 14 + m * 0.92); g.lineTo(bx + b - m, 14 + b * 0.95 - m * 0.92); g.moveTo(bx + b - m, 14 + m * 0.92); g.lineTo(bx + m, 14 + b * 0.95 - m * 0.92); g.stroke();
    // One button for every fifty, at the top left.
    for (let k = 0; k < n / PAGE; k++) { const x = 16 + k * 100; button(g, 'part' + k, x, 14, 92, b * 0.95, k === game.part ? '#ffd23f' : '#fff'); words(g, k * PAGE + 1 + '-' + Math.min(n, (k + 1) * PAGE), x + 46, 14 + b * 0.48, 20, INK, { flat: true }); }
    for (let i = from; i < Math.min(n, from + PAGE); i++) {
      const x = x0 + (i % cols) * s + gap / 2, y = y0 + Math.floor((i - from) / cols) * s + gap / 2, q = s - gap, w = worldOf(i), open = i < game.save.open, best = game.save.best[i], here = i === game.cur;
      g.fillStyle = here ? '#fff' : INK; const e = here ? 5 : 3; round(g, x - e, y - e, q + e * 2, q + e * 2 + 3, 14); g.fill();
      const f = g.createLinearGradient(0, y, 0, y + q); f.addColorStop(0, w.sky[0]); f.addColorStop(1, w.sky[1]); g.fillStyle = open ? f : '#4a4866'; round(g, x, y, q, q, 11); g.fill(); if (game.over === 'l' + i && open) { g.fillStyle = 'rgba(255,255,255,.3)'; g.fill(); }
      if (open) { words(g, String(i + 1), x + q / 2, y + q * (best ? 0.42 : 0.52), q * 0.46); if (best) words(g, secs(best), x + q / 2, y + q * 0.81, q * 0.2, '#fff', { max: q - 6 }); }
      else { g.strokeStyle = g.fillStyle = '#8b88ad'; g.lineWidth = q * 0.07; g.beginPath(); g.arc(x + q / 2, y + q * 0.45, q * 0.12, 3.14, 6.29); g.stroke(); round(g, x + q * 0.32, y + q * 0.45, q * 0.36, q * 0.28, 4); g.fill(); }
      hit('l' + i, x, y, q, q);
    }
  }

  /* ---------- The game ---------- */
  const KEY = 'arcade:stickswing-levels', KEYS = ['Space', 'ArrowUp', 'KeyW', 'Enter', 'ArrowRight', 'KeyD'];
  let kept = null;
  // How many levels are cleared is the best score of the site, and that one follows the player's name to other devices: those levels are open there too.
  // How many levels are cleared, by the site's own count. It follows a signed in player to another phone or computer. The list of levels stays here.
  const elsewhere = () => clamp(Math.floor(Arcade.store ? Arcade.store.get('stickswing') || 0 : 0), 0, LEVELS.length);
  const loadSave = () => {
    let o = kept; try { o = JSON.parse(localStorage.getItem(KEY)) || o; } catch (e) {} o = o && typeof o === 'object' ? o : {}; const best = o.best && typeof o.best === 'object' ? o.best : {}, was = Math.floor(o.open) || 1;
    // The level after the last one you cleared is always open. The game had 40 levels until the end of 2026: whoever had cleared the last one goes on with 41.
    const last = Object.keys(best).reduce((m, k) => (best[k] > 0 && k < LEVELS.length ? Math.max(m, Number(k)) : m), -1), at = was <= 40 && last === 39 && Math.floor(o.at) === 39 ? 40 : Math.floor(o.at) || 0;
    return { open: clamp(Math.max(was, elsewhere() + 1, last + 2), 1, LEVELS.length), at: clamp(at, 0, LEVELS.length - 1), best };
  };
  const game = {
    color: 'var(--amber)', title: 'Stick Swing', label: 'Level', bestLabel: 'Cleared', quietScore: true, noBoard: true,
    intro: 'Hold to swing from the hooks, let go to fly. Get over the finish line.',
    hint: 'Hold <kbd>Space</kbd>, the mouse or a finger to swing. Let go to fly. <kbd>R</kbd> to start the level again, <kbd>L</kbd> for all levels, <kbd>P</kbd> to pause',
    get W() { layout(); return view.W; }, get H() { return view.H; },
    level: 0, falls: 0, page: false, part: 0, over: null, cur: 0,

    reset() { this.save = loadSave(); this.page = false; this.start(this.save.at); this.untouched = true; },
    // The game can be open in two tabs: what the other one saved is put together with this one, so no cleared level gets lost.
    store() { const s = this.save, o = loadSave(); s.open = Math.max(s.open, o.open); for (const k in o.best) if (o.best[k] > 0 && !(s.best[k] <= o.best[k])) s.best[k] = o.best[k]; kept = s; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} },
    // Opens a level, or starts the same one again.
    start(i) {
      if (i !== this.level || !this.map) { this.falls = 0; this.map = build(LEVELS[i].map); } this.level = i; this.cur = i; this.save.at = i; this.record = this.hadBest = false;
      this.run = fresh(this.map); this.run.tell = (...a) => this.told(...a); freshLooks(); Arcade.setScore(i + 1);
    },
    told(what, x, y, nx, ny, b, v) {
      const r = this.run;
      if (what === 'leap') { snd.leap(); burst(r.x - 0.2, r.y + 0.9, 6, '#fff', 3); }
      if (what === 'hook') { snd.hook(r.x / r.L.end); S.throwT = 0; S.gold = false; S.chain = 0; if (r.rope) S.hot[r.rope.i] = 1; burst(x, y, 7, ['#fff', '#ffd23f'], 5); }
      if (what === 'fly' && r.mode === 'go') { const v = Math.sqrt(r.vx * r.vx + r.vy * r.vy); snd.fly(v); this.flip(v < 10 ? 0 : v < 17 ? 1 : 2, v < 17 ? 16 : 25); S.gold = v >= 17; if (S.gold) { snd.wow(); burst(r.x, r.y, 9, ['#ffd23f', '#fff'], 7); } }
      if (what === 'tight' && r.rope && r.rope.t > 0.1) snd.tight(x);
      if (what === 'bump') { snd.bump(v); burst(x, y, 4 + v * 0.5, '#fff', 3 + v * 0.2); this.hitBar(b, nx, ny, 0.06 + v * 0.008); S.sqV = 4; S.trick = 0; S.flip = 0; S.gold = false; S.spin = clamp(r.vx, -9, 9); }
      if (what === 'spring') { snd.spring(); burst(x, y, 14, ['#ffd23f', '#fff'], 8); this.hitBar(b, nx, ny, 0.3); S.sqV = 8; this.flip(2, 13); }
      if (what === 'ouch') { snd.ouch(); burst(x, y, 16, ['#ff3b52', '#fff'], 8); S.shake = 1; S.spin = 13; }
      if (what === 'miss') snd.miss();
      if (what === 'crack') { snd.crack(); for (let i = 0; i < 16; i++) { const a = fizz(6.283), q = fizz(2, 8); bit({ kind: 'conf', x: x + Math.cos(a) * 0.3, y: y + Math.sin(a) * 0.3, vx: Math.cos(a) * q, vy: Math.sin(a) * q - 2, g: 20, life: fizz(0.5, 0.9), r: fizz(0.09, 0.2), va: fizz(-12, 12), c: ['#bdeaff', '#eefaff', '#8fd0f5'][i % 3] }); } }
      if (what === 'blow') snd.blow();
      if (what === 'load') { snd.load(); S.sqV = 5; S.flip = 0; S.gold = false; S.chain = 0; S.inX = nx - x; S.inY = ny - y; burst(x, y, 8, ['#fff', '#d5d9ee'], 4); }
      if (what === 'shot') { snd.shot(); S.kick = 1; S.shake = 0.45; S.gold = true; this.flip(2, 22); for (let i = 0; i < 20; i++) bit({ x, y, vx: nx * fizz(1, 11) + fizz(-2.5, 2.5), vy: ny * fizz(1, 11) + fizz(-2.5, 2.5), g: -2, life: fizz(0.35, 0.8), r: fizz(0.14, 0.42), c: ['#fff', '#d5d9ee', '#ffd23f'][i % 3] }); }
      if (what === 'ring') { snd.ring(S.chain++); S.ringHot[r.ring] = 1; S.gold = true; this.flip(1, 17); burst(x, y, 14, ['#7ef9ff', '#fff'], 9); }
      if (what === 'won') { snd.won(); S.flip = S.spin = 0; const h = view.H / S.z; for (let i = 0; i < 110; i++) bit({ kind: 'conf', x: r.L.end + fizz(-0.6, 1), y: r.y + fizz(-0.5, 0.42) * h, vx: fizz(-3, 13), vy: fizz(-9, 3), g: 5, life: fizz(1.6, 3.4), r: fizz(0.1, 0.19), va: fizz(-9, 9), c: PARTY[i % 6] }); this.cleared(); }
    },
    // A somersault: turns whole turns, w radians a second. The faster he flies, the wilder: slow = a long stretch, then one turn, then two.
    // It goes the way the swing was already turning him: backwards when he flies to the right.
    flip(turns, w) { S.trick = turns ? (turns > 1 ? 3 : 0) : 1; S.flip = turns * 6.28318; S.flipW = this.run.vx < 0 ? w : -w; },
    hitBar(b, nx, ny, a) { S.wob.set(b, { a: -a * 0.4, v: -a * 26, nx, ny, t: 0 }); },
    cleared() {
      const i = this.level, s = this.save, t = this.run.time; this.hadBest = !!s.best[i]; this.record = !s.best[i] || t < s.best[i]; if (this.record) s.best[i] = Math.round(t * 1000) / 1000;
      s.open = Math.max(s.open, Math.min(LEVELS.length, i + 2)); s.at = Math.min(i + 1, LEVELS.length - 1); this.store();
      // Counts for the streak and the badges, like any finished game. The best score is how many levels are cleared. A level past the number that came
      // from the player's other device is one more, even if this device doesn't have the ones before it in its list.
      const n = elsewhere(); if (Arcade.ended) Arcade.ended(Math.max(Object.keys(s.best).length, Math.min(LEVELS.length, !this.hadBest && i >= n ? n + 1 : n)));
    },

    update(dt) {
      if (this.page) { S.t += dt; return; } const r = this.run;
      // Over the line everything goes slow for a moment.
      const slow = r.mode === 'won' ? (r.downT < 0.35 ? 0.3 : 0.55) : 1; if (slow < 1) { r.downT += dt * (1 - slow); }
      step(r, dt * slow); looks(dt);
      if (r.mode === 'fall' && r.downT > (r.y > lowAt(r.L, r.x) ? 0.28 : 0.6)) { this.falls++; const f = this.falls; this.start(this.level); this.falls = f; S.fade = 1; }
    },
    // The button. A press that turns out to be on a small button of the picture (point() comes right after) is taken back.
    press(down) {
      this.untouched = false;
      if (!down && this.wait) { this.go(); return; } // A tap beside the picture (no point() came), on the card after a win.
      this.tapped = down; const r = this.run; if (this.page) return;
      if (r.mode === 'won') { if (down && r.downT > 0.6) this.wait = true; return; } r.held = down; if (down) r.tap = true; // Even the shortest tap starts the level.
    },
    point(p) {
      this.over = null; for (const h of hits) if (p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h) this.over = h.id;
      if (!this.tapped) return; this.tapped = false; const id = this.over;
      if (id && !(id === 'next')) { if (this.run.mode !== 'won') this.run.held = this.run.tap = false; this.wait = false; this.click(id); } else if (this.wait) this.go();
      if (this.page) this.wait = false;
    },
    // Any press on the card after a win goes on to the next level.
    go() { this.wait = false; if (this.run.mode !== 'won') return; snd.click(); if (this.level === LEVELS.length - 1) this.open(); else this.start(this.level + 1); },
    open() { this.page = true; this.cur = this.level; this.part = Math.floor(this.cur / PAGE); this.over = null; },
    click(id) {
      this.untouched = false; snd.click(); this.over = null;
      if (id === 'levels') this.open(); if (id === 'close') { this.page = false; if (this.run.mode !== 'ready') this.start(this.level); }
      if (id.startsWith('part')) this.part = Number(id.slice(4));
      if (id === 'again') this.start(this.level); if (id === 'skip') { this.save.open = Math.max(this.save.open, this.level + 2); this.start(this.level + 1); this.store(); }
      if (id[0] === 'l' && id !== 'levels') { const i = Number(id.slice(1)); if (i < this.save.open) { this.page = false; this.start(i); this.store(); } }
    },
    key(e, down) {
      const c = e.code;
      if (this.page) {
        if (!down) return; const cols = view.tall ? 5 : 10, d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[c];
        if (d) { const q = Math.floor(this.cur / PAGE) === this.part ? this.cur + d : this.part * PAGE; if (q >= 0 && q < LEVELS.length) { this.cur = q; this.part = Math.floor(q / PAGE); } } // From one page straight on to the other.
        else if (c === 'Enter' || c === 'Space') { if (!e.repeat) this.click('l' + this.cur); } else if (c === 'Escape' || c === 'KeyL') this.click('close'); return;
      }
      if (down && !e.repeat && c === 'KeyL') { this.click('levels'); return; } if (down && !e.repeat && c === 'KeyR') { this.start(this.level); return; }
      if (KEYS.includes(c) && !e.repeat) { this.press(down); this.tapped = false; if (this.wait) this.go(); }
    },
    esc() { if (!this.page) return false; this.click('close'); return true; }, // Esc closes the list of levels first, not the game.
    stop() {},

    draw() {
      const g = Arcade.ctx, r = this.run; hits = []; if (!S || !r) return; snd.wind(this.page || r.mode === 'ready' || r.mode === 'won' ? 0 : Math.sqrt(r.vx * r.vx + r.vy * r.vy)); if (r.mode === 'ready' && S.vw !== view.W + 'x' + view.H) { S.vw = view.W + 'x' + view.H; S.snap = true; looks(0.0001); }
      g.save(); backdrop(g); const w = worldOf(this.level); if (S.shake > 0) g.translate(Math.sin(S.t * 70) * 7 * S.shake * S.shake, Math.cos(S.t * 61) * 6 * S.shake * S.shake);
      const L = r.L, guns = () => L.guns.forEach((c, i) => cannon(g, c, i)), rings = (front) => L.rings.forEach((o, i) => ring(g, o, i, front));
      finish(g); for (const o of L.wheels) wheel(g, o); for (const f of L.fans) fan(g, f); for (const b of L.bars) bar(g, b, w); rings(false); trail(g); if (r.mode === 'won') plank(g, r); L.hooks.forEach((h, i) => hook(g, h, i, w)); rope(g);
      if (r.gun < 0) guns(); bits(g); stickman(g, ...seat(r), S.z, toX, toY); if (r.gun >= 0) guns(); rings(true); g.restore(); // In a cannon he is behind it.
      if (S.fade > 0) { g.globalAlpha = S.fade; g.fillStyle = w.sky[1]; g.fillRect(0, 0, view.W, view.H); g.globalAlpha = 1; }
      if (this.page) { levelPage(g); return; } hud(g); if (r.mode === 'won') wonCard(g);
    },
  };
  // Another player on this device (OWN_SAVES in js/arcade.js): their own levels.
  if (Arcade.on) Arcade.on('own', () => { kept = null; if (game.save) game.save = loadSave(); });
  // This player's own levels from another device (SAVES in js/arcade.js). If they have only just opened the game: the level they had come to there.
  if (Arcade.on) Arcade.on('saves', () => {
    if (!game.save) return; kept = null; game.save = loadSave();
    if ((Arcade.current() || {}).id === 'stickswing' && game.untouched && game.save.at !== game.level) game.start(game.save.at);
  });
  Arcade.register('stickswing', game);
})();
