/* Bottle Flip (game id "bottleflip"). Loaded on demand by js/arcade.js the first time the game is opened.
   Flip a bottle from one piece of furniture to the next, through 40 short levels in five places, on to the winner's stand.
   One button:
   - TAP: the bottle jumps forward with a flip. That jump is always the same.
   - TAP AGAIN IN THE AIR: one more flip. The later you tap, the further it goes.
   Some things ruin the bottle when it lands on them: hot things, glass, water, a cactus, the bin. Fly over those.
   Every level has three bottle caps to find. Caps open new bottles.

   The 3D picture is drawn with three.js (js/vendor, only downloaded for the 3D games) and copied onto the arcade's canvas
   every frame. The words and buttons are drawn on top of it with the usual 2D canvas.

   Everything is measured in bottles: the bottle is 1 high, about 20 cm in real life, so a table is 3.3. x goes to the right
   (the way you flip), y up, z towards you. The game itself is flat, in x and y: a piece of furniture is a box from x0 to x1
   with its top at y and its underside at b (0: solid down to the floor), and the bottle is the point where it stands. */
(() => {
  'use strict';
  const { ctx, clamp, sfx, cached, ready3d = (r) => (r ? 1 : 0), bar3d = () => {} } = Arcade; // ready3d, bar3d: an old js/arcade.js in an open tab doesn't have them.

  /* ---------- How it moves ---------- */
  const R = {
    G: 35.2,           // Gravity.
    V: 3.73,           // How fast it goes forward in the air (aim() makes that a bit more or less).
    JUMP: 15.36,       // How fast it goes up after a tap, and after a tap in the air: a jump is 3.35 high and 3.26 long.
    FOOT: 0.17,        // Half as wide as the foot of the bottle.
    EASY: 0.03,        // The middle of the bottle may be this far past an edge and still stand. Further out it tips over the edge and falls.
    STEP: 0.08,        // Coming in this much too low it still gets on to the edge (from one picture to the next it falls further than that). Lower down it hits the side.
    BURN: 0.08,        // With a good thing right beside a bad one, its middle may be this far over the bad one.
    HELP: [0.6, 0.6], MORE: [1.1, 1.8], // A flight that would come down just beside something is bent on to it from the start, by this much at the most (further, less far): after the first tap, and after the second...
    SWAY: 1.5,         // ...and it never goes forward more than this faster or slower than usual. Once it is there, nothing moves it any more: a miss has to look like one.
    SAVE: 0.24,        // Tipping over an edge: this long a tap can still save it.
    SOON: 0.12,        // Quick players tap for the next jump just before the bottle is down. A tap this long before the landing counts as one right after it.
    LATE: 0.12,        // It stands on a bad thing for this long before that ruins it: a second tap that comes a bit too late still counts.
    END: 0.25,         // A belt stops carrying the bottle this far from its end: it never throws it off.
    PRESS: 0.075,      // How long a springy thing is pressed in before it throws the bottle.
    WIND: 77, BLOW: 10.5, // Wind from below: how hard it pushes, and how fast the bottle goes up in it at the most.
    CAP: 0.44,         // How near a bottle cap has to be.
  };

  /* ---------- The furniture ----------
     w, h: how wide it is and how high its top is, when the level doesn't say. thin: it is a top on legs this thick. free: it
     has no legs, so you can fall in under it. What it does:
       spring: throws the bottle up this fast        belt: carries the bottle along, this fast
       bad: the end of the bottle, as soon as it lands there: 'hot' melts it, 'glass' breaks under it, 'spike' pricks it,
            'wet' and 'bin' swallow it. all: its side does the same (a fire, a cactus)
       cat: a cat pushes the bottle off after this long
       crumble: falls over this long after you land  wind: blows everything above it up
       lamp: hangs from the ceiling, don't bump into it (h is its underside)
     parts: a thing with more than one top: [from, to, height, what it does]. A to under 1 counts back from the right side. */
  const KINDS = {
    F: { w: 2.6, h: 2.4 }, // The winner's stand.
    box: { w: 1.5, h: 1.4 }, table: { w: 4, h: 3.3, thin: 0.3 }, chair: { w: 1.8, h: 2.1, thin: 0.3 }, stool: { w: 1.4, h: 2.7, thin: 0.25 }, shelf: { w: 3, h: 4.6, thin: 0.22, free: 1 },
    // Kitchen.
    counter: { w: 5, h: 4 }, fridge: { w: 2.4, h: 6.2 }, washer: { w: 2.6, h: 3.6 }, stove: { w: 2.6, h: 4, bad: 'hot' }, toaster: { w: 1.5, h: 0.95, spring: 17.8 }, pot: { w: 1.5, h: 0.95 }, micro: { w: 2.2, h: 1.25 }, cereal: { w: 1.05, h: 1.55 },
    // Living room.
    sofa: { w: 6, h: 1.95, parts: (w, h) => [[0, 0.85, h + 0.95], [0.85, w - 0.85, h], [w - 0.85, w, h + 0.95]] }, coffee: { w: 3.6, h: 1.7, thin: 0.25 }, tv: { w: 5, h: 1.9 }, bookcase: { w: 3, h: 4.6 }, speaker: { w: 1.7, h: 3.2, spring: 16.8 }, vac: { w: 1.7, h: 0.5 }, tread: { w: 5, h: 1, belt: -1.3 }, side: { w: 1.5, h: 2.5, thin: 0.22 }, glass: { w: 2.2, h: 1.7, thin: 0.12, bad: 'glass' }, heater: { w: 2, h: 2.6, bad: 'hot' },
    // Kid's room.
    bed: { w: 6, h: 2.2, parts: (w, h) => [[0, 0.4, h + 1.7], [0.4, w, h, { spring: 18 }]] }, cubes: { w: 1.3, h: 2.6 }, dresser: { w: 2.6, h: 3.8 }, drawer: { w: 1.9, h: 2.6, thin: 0.7 }, train: { w: 2.3, h: 1.2 }, drum: { w: 1.9, h: 1.9, spring: 16 }, jack: { w: 1.6, h: 2.6, thin: 0.95 }, skate: { w: 2.3, h: 0.62 }, desk: { w: 4.6, h: 3.4, thin: 0.3 }, tank: { w: 2.1, h: 2.8, bad: 'wet' },
    // School.
    sdesk: { w: 2.5, h: 3.1, thin: 0.75 }, schair: { w: 1.6, h: 2, thin: 0.25 }, tdesk: { w: 4.6, h: 3.4 }, books: { w: 1.5, h: 2.8, crumble: 2.4 }, locker: { w: 1.7, h: 5.6 }, cubby: { w: 4, h: 3.5 }, fan: { w: 1.9, h: 0.9, spring: 12, wind: 4.6 }, lamp: { w: 1.9, h: 8, lamp: 1 }, cart: { w: 2.4, h: 2.9, thin: 0.25 }, bin: { w: 1.4, h: 2.2, bad: 'bin' },
    // Garden.
    picnic: { w: 5, h: 3.2, thin: 0.3 }, bench: { w: 4, h: 1.9, thin: 0.25 }, grill: { w: 2.3, h: 3.4, bad: 'hot' }, fire: { w: 2, h: 1.1, bad: 'hot', all: 1, parts: (w, h) => [[0.35, w - 0.35, h]] }, cactus: { w: 1.4, h: 2.4, bad: 'spike', all: 1, parts: (w, h) => [[0.25, w - 0.25, h]] }, tramp: { w: 4.4, h: 2.2, thin: 0.3, spring: 20.6 }, stump: { w: 1.5, h: 1.8 }, swing: { w: 2, h: 2.4, thin: 0.2, free: 1 }, float: { w: 2.3, h: 0.5 }, cooler: { w: 2.3, h: 1.7 }, barrel: { w: 1.7, h: 2.6 }, sprinkler: { w: 1.7, h: 0.5, spring: 12, wind: 4.6 }, umbrella: { w: 3, h: 7.4, lamp: 1 },
  };

  /* From a level's text to its things. The text goes from left to right; every piece stands to the right of the one before it.
       table 1 4 3.3     a table: 1 away from the last piece, 4 wide, its top 3.3 high (width and height can be left out, or be -)
       ^box 2 1.5 1.4    a box on top of the last piece: 2 from its left side, 1.5 wide, 1.4 high
       !lamp 1 2 6       a lamp above the last piece: 1 from its left side, 2 wide, its underside 6 high
       *1.2 2.4          a bottle cap: 1.2 from the left side of the last piece and 2.4 above its top
       pool 14           water on the floor, from here on, 14 wide
       ... @2 0 4 0.5    moves to and fro by 2, 0 in 4 seconds, starting half way round
       ... cat           a cat sits on it                    ... belt 1.5, cat 1.9   another number than usual
       ... at 3          only for the first piece: the bottle starts this far from its left side (0.8 if it doesn't say)
     The first tap of a level always has to land somewhere, because its way is painted on the wall (see trace() below).
     Between two pieces there may be something bad, but the way over it has to be fair. */
  function build(text) {
    const L = { things: [], models: [], caps: [], pools: [], end: 0, far: 0 };
    let cx = 0, base = null; // cx: the right side of the last piece. base: that piece, for what stands on it.
    for (const part of text.split(';')) {
      const [what, way] = part.split('@'), words = what.trim().split(/\s+/), k = words[0], n = [], more = {};
      if (!k) continue;
      for (let i = 1; i < words.length; i++) { const v = words[i]; if (v === '-') n.push(undefined); else if (/^[a-z]/.test(v)) more[v] = /^[-\d.]+$/.test(words[i + 1] || '') ? Number(words[++i]) : true; else n.push(Number(v)); }
      if (k[0] === '*') { L.caps.push({ x: base.x0 + Number(k.slice(1)), y: base.y + n[0] }); continue; }
      if (k === 'pool') { L.pools.push([cx, cx + n[0]]); continue; }
      const up = k[0] === '^', hang = k[0] === '!', name = up || hang ? k.slice(1) : k, K = KINDS[name], [gap, w = K.w, h = K.h] = n;
      const x0 = (up || hang ? base.x0 : cx) + gap, b = up ? base.y : hang ? h : 0, y = up ? b + h : hang ? 99 : h;
      const go = way ? way.trim().split(/\s+/).map(Number) : up ? base.go : [0, 0, 0, 0], mv = { mx: go[0], my: go[1], T: go[2], ph: go[3] || 0, len: go[4] || 0 };
      const model = { k: name, x0, w, h: y - b, b, y, go, ...mv, more, at: L.things.length }; L.models.push(model);
      const { parts, thin, w: _w, h: _h, ...does } = K; if (more.cat) more.cat = more.cat === true ? 2.8 : more.cat;
      for (const [from, to, top, own] of parts ? parts(w, h) : [[0, w, y]]) {
        L.things.push({ k: name, x0: x0 + from, x1: x0 + to, y: top, b: hang ? b : thin ? top - thin : b, ...mv, ...does, ...own, ...(more.cat && { cat: more.cat }), ...(more.belt && { belt: more.belt }), ...(more.spring && { spring: more.spring }), model, i: L.things.length });
      }
      if (!up && !hang) { cx = x0 + w; base = { x0, y, go }; }
      if (name === 'F') L.end = L.things.length - 1;
      L.far = Math.max(L.far, x0 + w);
    }
    L.from = L.things[0].x0 + (L.models[0].more.at || 0.8);
    return L;
  }

  // How far a thing has moved from its place at the time t.
  function moved(o, t) {
    if (!o.T) return [0, 0];
    const k = Math.sin((t / o.T + o.ph) * 6.2831853);
    if (o.len) { const a = Math.asin(o.mx / o.len) * k; return [o.len * Math.sin(a), o.len * (1 - Math.cos(a))]; } // A swing on ropes of this length.
    return [o.mx * k, o.my * k];
  }

  /* ---------- One try at a level ----------
     mode: 'stand', 'air', 'tip' (half over an edge), 'down' (this try is over, why says how) or 'won'.
     x, y: where the bottle stands or would stand. s: x as if the thing it stands on had not moved. left: flips left in the air.
     v: how fast this flight goes forward. hit: how fast it came down on a near edge, while it skims on to it.
     tell(what, ...) is how the rules tell the picture and the sound that something happened; it changes nothing. */
  const fresh = (L) => ({ L, mode: 'stand', t: 0, x: L.from, y: L.things[0].y, vx: 0, vy: 0, on: 0, s: L.from, left: 0, stay: 0, tipT: 0, want: -9, over: 0, broken: {}, caps: 0, why: '', way: 0, flips: 0, wall: false, late: 0, hit: 0, v: R.V, tell: () => {} });

  function leap(r, up) { r.mode = 'air'; r.vy = up; r.left = 1; r.from = r.on; r.on = -1; r.wall = false; r.late = r.hit = 0; r.flips++; aim(r, R.HELP); }

  /* Nobody has to be perfect. When a flight starts, and at the second tap, this looks where it is going to come down. If that is just beside something, or on the
     very edge, it goes forward a bit faster or slower, so that it lands there. The player only sees that it lands. A bad thing is a miss too: next to a safe
     edge it helps, in the middle of the stove it doesn't. most: how far it may move the landing, in bottles: further, and less far. */
  function aim(r, most) {
    const near = r.L.things.filter((o) => o.x1 + Math.abs(o.mx) > r.x - 1 && o.x0 - Math.abs(o.mx) < r.x + 11), fly = (v) => { const q = { ...r, near, broken: { ...r.broken }, tell: () => {}, want: -9, caps: 7, v }; let t = 0; while (q.mode === 'air' && t < 4) { step(q, 1 / 120); t += 1 / 120; } const o = q.mode === 'stand' || q.mode === 'won' ? r.L.things[q.on] : null; return { t, ok: o && q.edge >= Math.min(0.25, (o.x1 - o.x0) * 0.2) }; };
    r.v = r.vx = R.V; if (fly(R.V).ok) return;
    for (let k = 1; k <= 27; k++) for (const n of [0, 1]) { const d = k * 0.1, v = R.V + (n ? -d : d); if (d * 0.4 > most[n] || d > R.SWAY && !r.wall) continue; const f = fly(v); if (f.ok && d * f.t <= most[n]) { r.v = r.vx = v; return; } }
  }

  // A tap.
  function tap(r) {
    if (r.mode === 'stand' && !r.L.things[r.on].spring || r.mode === 'tip' && r.tipT < R.SAVE) { const saved = r.mode === 'tip'; leap(r, R.JUMP); r.tell('jump', saved); return; }
    if (r.mode !== 'air' || r.vy > R.JUMP) return; // A springy thing has just thrown it up, faster than a flip could: the flip is kept for later.
    const o = r.vy <= 0 && soon(r); if (o && (o.spring || o.i === r.L.end)) return; // It is about to bounce, or to win: let it.
    if (!r.left) { r.want = r.t; return; }
    if (!o) r.left--; // Just above a good thing it is the next jump already, so its second flip is still to come.
    r.vy = R.JUMP; r.hit = 0; r.flips++; aim(r, r.wall ? [0, 3] : R.MORE); r.tell('again');
  }

  // The thing it comes down on in the next moment, if that is a good one.
  function soon(r) {
    const q = { ...r, broken: { ...r.broken }, tell: () => {}, want: -9, caps: 7 }; for (let t = 0; t < R.SOON && q.mode === 'air'; t += 1 / 120) step(q, 1 / 120);
    return q.mode === 'stand' || q.mode === 'won' ? r.L.things[q.on] : null;
  }

  const down = (r, why, way = 0) => { r.mode = 'down'; r.why = why; r.way = way; r.tell('down', why, way); };

  function land(r, i, ox, oy) {
    const o = r.L.things[i], v = Math.min(r.vy, r.hit); r.on = i; r.s = r.x - ox; r.y = o.y + oy; r.stay = r.left = r.vx = r.vy = 0;
    const edge = r.edge = Math.min(r.s - o.x0, o.x1 - r.s), mid = Math.abs(r.s - (o.x0 + o.x1) / 2), good = mid <= clamp((o.x1 - o.x0) * 0.07, 0.14, 0.3);
    if (o.bad) { down(r, o.bad); return; }
    if (edge < 0 && tips(r)) return;
    r.mode = 'stand';
    if (o.crumble && r.broken[i] === undefined) r.broken[i] = r.t;
    if (i === r.L.end) { r.mode = 'won'; r.tell('won', edge, good, v); return; }
    r.tell('land', edge, good, v, o);
    if (!o.spring && r.t - r.want < R.SOON) { r.want = -9; tap(r); }
  }

  // A pile of books that lies on the floor by now.
  const gone = (r, o) => !!o.crumble && r.broken[o.i] !== undefined && r.t - r.broken[o.i] >= o.crumble;

  // It stands when there is something under both halves of its foot. If not, it tips over to the empty side and falls, unless a quick tap saves it.
  function tips(r) {
    let left = false, right = false;
    for (const o of r.L.things) {
      const [ox, oy] = moved(o, r.t), a = o.x0 + ox - r.x, b = o.x1 + ox - r.x; if (o.lamp || gone(r, o) || Math.abs(o.y + oy - r.y) > 0.06) continue;
      if (a < R.EASY && b > -R.FOOT) left = true; if (b > -R.EASY && a < R.FOOT) right = true;
    }
    if (left && right) return false;
    r.mode = 'tip'; r.tipT = 0; r.way = right ? -1 : 1; r.tell('edge', r.way); return true;
  }

  function step(r, dt) {
    const L = r.L; r.t += dt;
    if (r.mode === 'down' || r.mode === 'won') { r.over += dt; if (r.mode === 'won') { const o = L.things[r.on], [ox, oy] = moved(o, r.t); r.x = r.s + ox; r.y = o.y + oy; } return; }
    if (r.mode === 'stand') {
      const o = L.things[r.on]; r.stay += dt; if (o.belt && (o.belt < 0 ? r.s > o.x0 + R.END : r.s < o.x1 - R.END)) r.s += o.belt * dt;
      const [ox, oy] = moved(o, r.t); r.x = r.s + ox; r.y = o.y + oy;
      // A drawer that closes: the cupboard it slides into holds the bottle back.
      if (o.mx) for (const p of L.things) if (p !== o && !p.lamp && p.y > r.y + 0.3 && p.b < r.y + 0.8) { const px = moved(p, r.t)[0], a = p.x0 + px - 0.16, b = p.x1 + px + 0.16; if (r.x > a && r.x < b) { r.s += (r.x < (a + b) / 2 ? a : b) - r.x; r.x = r.s + ox; } }
      if ((r.s < o.x0 || r.s > o.x1) && tips(r)) return;
      if (o.spring && r.stay >= R.PRESS) { leap(r, o.spring); r.tell('boing', o); return; }
      if (o.cat && r.stay >= o.cat) { down(r, 'cat', 1); return; }
      if (o.crumble && r.t - r.broken[r.on] >= o.crumble) { down(r, 'books'); return; }
    } else if (r.mode === 'tip') {
      const o = L.things[r.on], [ox, oy] = moved(o, r.t); r.tipT += dt; r.x = r.s + ox; r.y = o.y + oy;
      if (r.tipT >= R.SAVE) { down(r, 'edge', r.way); return; }
    } else air(r, dt);
    if (r.mode === 'down') return;
    for (let i = 0; i < L.caps.length; i++) {
      if (r.caps & 1 << i) continue; const c = L.caps[i], dx = c.x - r.x, dy = c.y - clamp(c.y, r.y + 0.12, r.y + 0.9);
      if (dx * dx + dy * dy < R.CAP * R.CAP) { r.caps |= 1 << i; r.tell('cap', i, c); }
    }
  }

  // How much too low it may come in and still get on top. In front of a bad thing it slides down, and one more flip can still save it.
  const lip = (o) => (o.bad ? 0.02 : R.STEP);

  function air(r, dt) {
    const L = r.L, all = r.near || L.things, y0 = r.y; let g = R.G, held = false; // near: only what is near enough, to be quicker (see aim()).
    for (const o of all) if (o.wind && r.x > o.x0 - 0.1 && r.x < o.x1 + 0.1 && r.y < o.y + o.wind && r.y > o.y - 0.3) { g = r.vy < R.BLOW ? R.G - R.WIND : 0; break; }
    r.x += r.v * dt; r.y += r.vy * dt - g * dt * dt / 2; r.vy -= g * dt;
    const near = [], tops = []; let best = null;
    for (const o of all) {
      if (r.x < o.x0 - Math.abs(o.mx) - 0.4 || r.x > o.x1 + Math.abs(o.mx) + 0.4) continue;
      if (gone(r, o)) continue;
      const [ox, oy] = moved(o, r.t), a = o.x0 + ox, b = o.x1 + ox, top = o.y + oy; near.push([o, a, b, top, o.b + oy]);
      // On to its top. A top that comes up by itself counts too.
      if (o.lamp) continue; const was = o.T ? o.y + moved(o, r.t - dt)[1] : top;
      const out = o.bad ? 0.05 : R.FOOT; if (r.vy <= (top - was) / dt + 0.01 && r.y <= top && y0 >= was - lip(o) && r.x >= a - out && r.x <= b + out) {
        tops.push(o); const inside = Math.min(r.x - a, b - r.x) - (o.bad ? 2 * R.BURN : 0);
        if (!best || inside > best.inside) best = { o, ox, oy, inside, front: a - r.x }; // Where two pieces stand side by side it lands on the one that is more under it.
      }
    }
    if (best && best.o.bad && r.left && r.late < R.LATE) { r.late += dt; r.x -= r.v * dt; r.y = best.o.y + best.oy; r.vx = r.vy = 0; r.wall = false; return; }
    // Only the front of its foot is on the near edge: it skims on, as fast as it flew, until its middle is on it too.
    if (best && !best.o.bad && best.front > -0.05) { r.hit = Math.min(r.hit, r.vy); r.y = best.o.y + best.oy; r.vy = 0; r.vx = r.v; r.wall = false; return; }
    if (best) { land(r, best.o.i, best.ox, best.oy); return; }
    for (const [o, a, b, top, low] of near) {
      if (tops.includes(o)) continue;
      if (r.x < a - 0.16 || r.x > b + 0.1 || r.y + 0.9 <= (o.lamp || o.free || r.x > a ? low : 0) || r.y >= top - lip(o)) continue; // Nothing gets in under a table from the side: there are its legs.
      // Its head against a lamp, or the underside of a table: that only stops the way up, and it gets its flip back. From the side a lamp just swings out of the way.
      if (y0 + 0.9 <= low + 0.1 && r.x > a - 0.1) { r.y = low - 0.9; if (r.vy > 0) { r.vy = -1; r.left = 1; r.tell('bump', o); } continue; }
      if (o.lamp) continue;
      // Against its side: it stays there, and goes on as soon as it is high enough. One more flip can be just enough for that.
      if (r.x < a + 0.3 && o.all) { r.on = o.i; r.x = r.s = a - 0.1; r.y = Math.max(0, r.y); down(r, o.bad); return; }
      if (r.x < a + 0.3) { r.x = a - 0.16; held = true; if (!r.wall) r.tell('side', o); }
    }
    r.wall = held; r.vx = held ? 0 : r.v; if (held && r.vy < 0) r.left = 1; // It falls down along that side, and gets its flip back: a quick tap can still save it.
    if (r.y <= 0) { r.y = 0; down(r, L.pools.some(([a, b]) => r.x > a && r.x < b) ? 'splash' : 'floor'); }
  }

  // How long this flight still takes, how high it goes, and if it ends well. Only for show.
  function ahead(r) {
    const q = { ...r, broken: { ...r.broken }, tell: () => {}, want: -9, caps: 7 }; let t = 0, top = r.y;
    while (q.mode === 'air' && t < 5) { step(q, 1 / 120); t += 1 / 120; top = Math.max(top, q.y); }
    return { t, top, x: q.x, y: q.y, on: q.on >= 0 && q.mode !== 'air' && q.mode !== 'tip', ok: q.mode === 'stand' || q.mode === 'won', won: q.mode === 'won', edge: q.on >= 0 && q.mode !== 'air' ? Math.min(q.s - q.L.things[q.on].x0, q.L.things[q.on].x1 - q.s) : -1 };
  }

  /* ---------- The levels ---------- How they are written: see build() above. tip: a line at the start, where something is new. */
  const LEVELS = [
    // 1-8: the kitchen.
    { name: 'FIRST FLIPS', map: 'table 0 5; *3.3 2.9; counter 0.8 5.5; *2.6 3; table 0.6 4.4; *3.6 3.3; F 0.4 3' },
    { name: 'TWO FLIPS', map: 'counter 0 4.5; table 2.2 3.6; *1 4.1; counter 1.6 4; *0.3 1.9; washer 1.6 3; *0.5 1.7; F 2.6 2.8', tip: 'TAP AGAIN IN THE AIR' },
    { name: 'BREAKFAST', map: 'table 0 4.5 at 2.9; chair 1; *1.9 5; table 1.3 3.6; chair 0.6; *1.4 5; counter 1.2 4; chair 1.2; *1.1 3.5; table 1.4 3.4; F 2.1' },
    { name: 'TOAST', map: 'counter 0 6.5 at 1.3; ^toaster 3.6; *7.9 2.7; table 2 4.2; *2 1.2; counter 1.1 6; ^toaster 3.4; *5.8 1; washer 2 2.9; F 2.4', tip: 'THE TOASTER THROWS YOU' },
    { name: 'BAR STOOLS', map: 'counter 0 3.6 at 3; stool 1.8 2; *0.5 5.2; stool 1.2 2; stool 1.5 2; *-1.2 5.2; counter 1 3.6; stool 1.8 2 3.2; stool 1.5 2; *1.3 2.7; F 1.6' },
    { name: 'HOT STOVE', map: 'counter 0 4.5; stove 0 2.3; counter 0 3.7; *2.6 3.3; table 1.3 3.4; *0.7 1; counter 0.8 3.4; stove 0 2.1; counter 0 4; stove 0 2.2; *-0.2 2.7; counter 0 3.6; F 0.8', tip: 'HOT! IT MELTS THE BOTTLE' },
    { name: 'TO THE TOP', map: 'table 0 3.6 at 2.2; washer 1; *0.8 4.3; shelf 0.9 2.6 5; fridge 0.8; *1.2 1; shelf 1.4 2.4 4.4; *0.9 1.9; table 1.2 3.4; counter 1.8 3; F 2' },
    { name: 'THE BIG BREAKFAST', map: 'counter 0 8.2; ^pot 3; ^toaster 6.6; *5.2 1.2; stove 0 2.3; counter 0 4.4; ^micro 1.6; stool 1.8 2; *-0.5 2.7; table 1.7 4.7; ^cereal 2.3 1.3; stove 0.5 1.8; counter 0 6; ^toaster 3.4; *5.7 1.9; F 0.9 3' },
    // 9-16: the living room.
    { name: 'COUCH', map: 'tv 0 4.4 at 3.7; coffee 1.3 2.8; *3.5 5.2; sofa 1.5 6.7; *2 3.3; glass 0.4 2.1; sofa 0.6 5.6; *2.8 1.2; F 1.4', tip: 'GLASS BREAKS' },
    { name: 'BASS', map: 'bookcase 0 4.5 3.6; speaker 1.4; speaker 1.6; *-0.15 1.7; speaker 1.9; coffee 1.6 3.4; *-2.4 2.7; speaker 1.4 1.7 3.6; bookcase 2 3 4.4; *2 1.2; speaker 2; F 2.4', tip: 'SPEAKERS BOUNCE' },
    { name: 'THE CAT', map: 'coffee 0 4.5; tv 1.3 5.5 1.9 cat; *3 5.2; side 1; sofa 1.2 5; *1 4.1; side 1 1.8 2.9; tv 1.2 4.4 1.9 cat; *-0.8 3.3; F 1', tip: 'QUICK! THE CAT PUSHES BOTTLES' },
    { name: 'ROBOT VACUUM', map: 'coffee 0 4.4; vac 2.4 2.1 @1.4 0 5; *2 1.7; coffee 1.8 3; *2 1.2; bookcase 1.2 2.6 3.4; vac 1.9 2.1 @1.3 0 5; tv 2.4 3.4; *0 1.2; F 1.8', tip: 'THE ROBOT DRIVES AROUND' },
    { name: 'BOOKCASES', map: 'tv 0 3.6 at 3.2; bookcase 1.1 2.2 3.6; *3.5 2.5; heater 0.4 2.1; bookcase 0.6 2.8 4.6; bookcase 1.2 2.1 5.4; *-1 1.9; heater 0.4 1.8; bookcase 0.5 2.4 4.4; side 1.7; *-1 4.3; speaker 1.8; F 1.8', tip: 'THE HEATER IS HOT' },
    { name: 'TREADMILL', map: 'tv 0 4.5 2; tread 1.2 6 1 belt -1.2; *2.5 4.3; coffee 1.2 2.6; tread 1.2 5 1 belt 1.6; *2.5 3.8; side 1.2 1.7; *2.7 4.6; tread 1.6 3.6 1 belt -1.2; F 1.4', tip: 'THE BELT CARRIES YOU' },
    { name: 'HOUSE PARTY', map: 'bookcase 0 3.4 3.6 at 2.4; speaker 1.7; coffee 1.9 3 1.7 cat; *2.5 5; speaker 2; glass 0.2 1.4; speaker 0.2; *1.6 3.3; side 1.8; sofa 1.3 4.9 1.95 cat; *1.9 3.5; speaker 1.9 2 3.6; glass 0.4 1.8; F 0.4 3' },
    { name: 'MOVIE NIGHT', map: 'coffee 0 4.5 at 4; sofa 0.8 4.8; *0.9 4.3; vac 2 1.9 @1.3 0 4; bookcase 1.7 2.1 3.4 cat; *-0.8 1.5; speaker 1.4; heater 0.3 1.8 2.4; tread 0.3 3.8 1 belt -1.2; side 1.2 1.6 2.5; *4 1.2; glass 0.35 2; tv 0.35 2.7 1.9 cat; F 2.2' },
    // 17-24: the kid's room.
    { name: 'BOUNCY BED', map: 'desk 0 4.4 at 3; bed 1 7.6; *5.5 4.3; cubes 2.4 1.8 2.4; bed 0.4 5.9; *1.5 3.5; desk 0.6 3.5; *0.3 1.2; F 1.7', tip: 'BOING!' },
    { name: 'DRAWERS', map: 'desk 0 3.6 at 2; dresser 0.9 2.4 3.6; drawer -0.45 2.3 2.4 @0.55 0 4; *2.4 2.5; desk 1.4 3; dresser 1.4 2.2 4.4; drawer -0.75 2.3 3 @0.55 0 3.2; *2.8 1.7; cubes 1.6 1.6 2; drawer 1.9 2.3 3 @0.55 0 3.2 0.5; dresser -0.75 2.2 4; *0.6 1.9; F 2.2', tip: 'DRAWERS OPEN AND CLOSE' },
    { name: 'TAKE THE TRAIN', map: 'desk 0 4.5 at 0.6; train 1.8 2.8 @1.7 0 6; *0.7 1.9; cubes 1.8 2.2 2.4; desk 0.9 3.2; *0 1.2; train 2 2.6 @1.4 0 5; train 0.3 2.6 @1.4 0 5; *-0.5 4.3; dresser 2 2.8 3; F 1.6', tip: 'TAKE THE TRAIN' },
    { name: 'JACK IN THE BOX', map: 'desk 0 4.5 at 0.6; jack 1 1.7 2.6 @0 1.3 3; *-0.15 2.5; cubes 1.3 1.5 2.6; jack 1.6 1.7 3 @0 1.5 3; jack 2.2 1.7 3 @0 1.5 3 0.5; *-0.15 2.5; dresser 1.6 2.4 3.8; jack 1.8 1.6 2.6 @0 1.4 2.4; *-0.2 4.1; F 2' },
    { name: 'SKATE PARK', map: 'desk 0 4.5 at 0.6; skate 2.3 2.3 @1.8 0 4; *2.6 1.9; cubes 2.1 1.5 2; skate 2.6 2.2 @2 0 3.2; bed 2.5 5.4; *2.5 1.2; cubes 1.8 2 2.4; skate 2.8 2.2 @1.8 0 4; *1.1 5.8; dresser 2.6 2.2 2.6; F 2' },
    { name: 'ABC', map: 'desk 0 3.4 at 2.6; cubes 1.6 1.7 2.4; cubes 0.9 1.7 3.4; *0.85 3.8; cubes 1.7 1.7 4.4; cubes 2 1.8 3.4; *-0.65 3.5; tank 0.3 2.1; cubes 0.5 1.8 2.4; tank 0.4 2.2 2.4; cubes 0.4 1.7 1.4; *-0.65 5.2; dresser 1.6 2.1 3; F 1.9', tip: 'MIND THE FISH TANK' },
    { name: 'DRUM KIT', map: 'desk 0 3.4 at 2.6; drum 1.6; drum 2.43; *-2.05 5.2; drum 0.9; cubes 1.6 1.4 2.6; *-2.3 3.5; drum 2.6 1.8; drum 1.6 2; *0.1 4.3; drum 1.3 1.8; desk 2.3 2.4; F 1.3' },
    { name: 'TOY BOX', map: 'desk 0 3 at 2.2; bed 1.2 4.4; cubes 0.9 2.6 1.4; *0.5 4.1; jack 1.2 2.1 2.6 @0 1 3; drum 1.6 2.4; tank 0.3 1.5; cubes 0.3 2.6 2.4; train 1.4 3.1 @1.1 0 4.6; *-1.9 2.7; drawer 1.9 2.7 2.8 @0.55 0 3 0.5; dresser -0.75 2.2 3.4; *2.5 1.2; drum 1.7 2.1; tank 0.25 1.6; F 0.25 3' },
    // 25-32: school.
    { name: 'FIRST LESSON', map: 'tdesk 0 4.5 at 3; sdesk 1.5 2.8; bin 0.8 1.4; schair 0.35; *-0.2 4.1; sdesk 0.7; schair 1.4; sdesk 1; *2.25 1.7; schair 1.5; bin 0.25 1.3; sdesk 0.25; *-1.5 3.5; cubby 1 3; F 2', tip: 'STAY OUT OF THE BIN' },
    { name: 'MIND THE LAMPS', map: 'tdesk 0 4.6; !lamp 1.6 1.6 8.4; sdesk 1.1; schair 1.1; !lamp 0.1 1.8 8; *-0.4 3.8; tdesk 0.8 5.2; !lamp 2 1.8 8.5; *5.3 3.5; sdesk 1.7; *3.2 2.5; schair 0.9; !lamp 0.4 2 7.2; cubby 0.8 3; F 2.2', tip: 'DO NOT BUMP THE LAMPS' },
    { name: 'THE CART', map: 'tdesk 0 4.5; cart 2 2.5 @1.6 0 4; *2.7 1.9; cubby 1.8 2.8; cart 2.2 2.4 @1.4 0 3.6; cart 3.2 2.4 @1.4 0 3.6 0.5; *-2.3 4.3; schair 2.5; *-0.7 2.7; sdesk 1.2; F 1.6' },
    { name: 'WOBBLY BOOKS', map: 'tdesk 0 4.5; books 1.4 1.6 2.8; *-2.2 5.2; sdesk 1.4; books 1.9 1.6 3.4; books 2 1.6 2.6; *-0.7 5.2; cubby 1.3 3; books 1.9 1.5 4.2; books 1.7 1.5 3.2; *-2.8 1.9; F 1.8', tip: 'THE BOOKS FALL OVER' },
    { name: 'THE FAN', map: 'tdesk 0 4.5; fan 2.5 2.2; *1.45 5.2; cubby 1.9 3; *1 1.2; fan 0.4 1.8; locker 1.5 1.8 5.2; sdesk 0.9 2.4; fan 1.3; *-2.05 4.3; cubby 1.6 3.5; F 2.4', tip: 'THE FAN BLOWS YOU UP' },
    { name: 'LOCKERS', map: 'cubby 0 3.4 at 2.2; locker 0.7 1.9 4.6; locker 1.6 1.7 5.6; *2.85 1.7; locker 1.3 1.9 6.6; bin 0.5 1.4; sdesk 0.5; *-1 4.1; cubby 1 2.9; locker 1.6 1.6 5; books 1.5 1.6 3.6; *-0.25 3.3; F 1.8' },
    { name: 'BOOK FAIR', map: 'tdesk 0 3.6 at 2.8; books 1.5 1.5 3; !lamp 1.9 1.6 7.8; books 2 1.6 3; *-0.25 1.7; fan 2.2 2.4; books 1.3 2.4 3; *0.2 3.6; books 1.3 1.9 3; sdesk 1.8 2.4; !lamp 1.8 1.8 7.7; books 1.1 1.9 2.4; fan 1.4; *-2.05 2.7; F 1.5' },
    { name: 'LAST BELL', map: 'tdesk 0 3 at 1.4; schair 1.4; cart 2.4 2.4 @1.4 0 4; *-0.4 1.2; books 1.9 1.7 3.4; fan 1.7 2.6; locker 1.8 1.7 4.8; *1.3 1.9; bin 0.5 1.4; sdesk 0.5 2.5 3.1 cat; sdesk 1.2 2.3 3; !lamp 1.4 1.6 7.6; cart 2.2 2.6 @1 0 4; *-0.4 1.2; F 2.4' },
    // 33-40: the garden.
    { name: 'TRAMPOLINE', map: 'picnic 0 4.5; tramp 1.6; *1.3 5.2; barrel 0.9; tramp 1.7 4; tramp 1.9 4; *-2.4 4.3; stump 2 1.6; picnic 1.4 3; *0 1.2; F 2', tip: 'HIGH IN THE SKY' },
    { name: 'BARBECUE', map: 'picnic 0 4.6; grill 0.4 2; picnic 0.4 3.6; *2.1 1.2; cooler 1.5 2.4; grill 0.3 1.7; barrel 0.3 2.1 2.4; *0.9 4.3; grill 0.4 1.9; tramp 0.4 4.2; *0.8 2.7; F 1.6', tip: 'THE GRILL IS HOT' },
    { name: 'POOL PARTY', map: 'bench 0 4.5; pool 13.8; float 1.4 2.6 0.5 @0 0.15 3; float 1.4 2.6 0.5 @0.8 0 4; *0.2 4.1; float 1.9 2.6 0.5 @1 0 4 0.5; cooler 2.4 2.6; *3.3 4.2; pool 8.3; float 2.1 2.6 0.5 @1 0 4; barrel 2 2 2; *1.3 1.2; F 1.8', tip: 'DO NOT GET WET' },
    { name: 'SWINGS', map: 'picnic 0 4.5; swing 2.2 2.1 2.4 @1.5 0 4 0 6; *2.5 2.7; barrel 2.3 1.9; *1.85 3.8; swing 2.6 2.2 2.4 @1.4 0 3.6 0 6; swing 3 2.2 2.4 @1.4 0 3.6 0.5 6; *0 3.3; picnic 1.8 3; F 1.8' },
    { name: 'SPRINKLERS', map: 'picnic 0 4.5; sprinkler 2.3; barrel 2.3; !umbrella 2.4 2.6 7.4; stump 2.6 1.6 2; *-0.2 4.1; sprinkler 1.3; sprinkler 1.8; *-2.15 4.3; cooler 1.4 2.4 2.6; grill 0.5 2; bench 0.3 2.3; !umbrella 0.6 2 6.4; *3.6 3.8; F 0.6' },
    { name: 'CATS IN THE GARDEN', map: 'bench 0 3 1.9 at 2.4; picnic 0.8 3.4 3.2 cat 2.6; *0.2 3.5; cactus 0.15 1.3; barrel 0.15 2.4 2.6 cat 2.6; tramp 1.9 4; *2.3 3.5; cooler 1.7 2.8 1.9; swing 1.4 2.1 2.6 @1.2 0 3.6 0 6; bench 2 2.8 1.9 cat 2.6; *-0.2 2.7; stump 1.8 2.2 3 cat 2.6; cactus 0.5 1.4; F 0.4 3', tip: 'THE CACTUS PRICKS' },
    { name: 'STUMPS', map: 'bench 0 3 at 2.4; stump 2 1.8 1.6; stump 1.2 1.9 2.6; *1.3 4.3; fire 0.4 1.7; stump 0.4 2 1.6; *-0.8 2.5; cactus 0.4 1.3; stump 0.3 1.9 2.6; stump 1 1.8 3.4; stump 1.2 2 2; *-2.7 5; fire 0.4 1.7; F 0.5', tip: 'SIT BY THE FIRE, NOT IN IT' },
    { name: 'THE LAST FLIP', map: 'picnic 0 3 at 2.5; tramp 1.5 3.9; barrel 1.3 1.8 3; *1.9 5; pool 9.3; float 2 2.5 0.5 @0 0.15 3.6; swing 2.2 2.6 2.4 @1 0 3.6 0.25 6; cooler 2.2 2.6 2.6; *3.1 1; stump 1.4 1.8 2.6 cat 2.6; sprinkler 1.4; stump 1.4 1.7 3.4; cactus 0.5 1.4; tramp 0.4 4; *1.4 1.2; fire 0.35 1.4; F 0.3 3' },
  ];

  /* ==========================================================================================================
     From here on everything is only for show. Nothing below changes how a level plays.
     ========================================================================================================== */
  let T = null, failed = false, tries = 0;
  const here = document.currentScript ? document.currentScript.src : location.href;
  // three.js is asked for again each time the game is opened, until it is there. The ?again is for browsers that remember a failed import.
  const load3d = () => { failed = false; import(new URL('../vendor/three.module.min.js', here).href + (tries++ ? '?again=' + tries : '')).then((m) => { T = m; }, () => { failed = true; }); };
  load3d();
  const TAU = Math.PI * 2, lerp = (a, b, k) => a + (b - a) * k, ease = (k) => k * k * (3 - 2 * k), nudge = (rate, dt) => 1 - Math.exp(-rate * dt);
  // Dice of its own for the looks, so a level always looks the same.
  const dice = (s) => { s = (s * 7919 + 12345) % 2147483647 || 1; const next = () => (s = (s * 48271) % 2147483647) / 2147483647; for (let i = 0; i < 4; i++) next(); return next; };
  const fizz = (a, b) => a + Math.random() * (b - a);

  /* ---------- Shapes ----------
     A pile of triangles with a colour at every corner. All the furniture of a level goes into one pile, so a phone draws it in one go.
     Everything is made of four shapes: a box with cut edges, a turned shape (cups, legs, wheels), a rod and a ball. */
  // The sides of a box with cut edges: every corner is there three times, once for each side it touches. The light then rounds the edges off.
  const BOX = (() => {
    const at = (x, y, z, a) => (x * 4 + y * 2 + z) * 3 + a, out = [], pos = (v) => { const c = Math.floor(v / 3), a = v % 3, s = [c >> 2 & 1, c >> 1 & 1, c & 1].map((q) => (q ? 1 : -1)); return s.map((q, i) => (i === a ? q : q * 0.8)); };
    const add = (...v) => { const [p, q, r] = v.map(pos), u = q.map((n, i) => n - p[i]), w = r.map((n, i) => n - p[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; if (n[0] * p[0] + n[1] * p[1] + n[2] * p[2] < 0) v.reverse(); for (let i = 2; i < v.length; i++) out.push(v[0], v[i - 1], v[i]); };
    for (const s of [0, 1]) { add(at(s, 0, 0, 0), at(s, 1, 0, 0), at(s, 1, 1, 0), at(s, 0, 1, 0)); add(at(0, s, 0, 1), at(1, s, 0, 1), at(1, s, 1, 1), at(0, s, 1, 1)); add(at(0, 0, s, 2), at(1, 0, s, 2), at(1, 1, s, 2), at(0, 1, s, 2)); }
    for (const a of [0, 1]) for (const b of [0, 1]) { add(at(a, b, 0, 0), at(a, b, 1, 0), at(a, b, 1, 1), at(a, b, 0, 1)); add(at(a, 0, b, 0), at(a, 1, b, 0), at(a, 1, b, 2), at(a, 0, b, 2)); add(at(0, a, b, 1), at(1, a, b, 1), at(1, a, b, 2), at(0, a, b, 2)); for (const c of [0, 1]) add(at(a, b, c, 0), at(a, b, c, 1), at(a, b, c, 2)); }
    return out;
  })();
  const colours = new Map(), rgb = (c) => { let v = colours.get(c); if (!v) { const k = new T.Color(c); colours.set(c, v = [k.r, k.g, k.b]); } return v; };

  // Between two colours.
  const mix = (a, b, k) => '#' + [1, 3, 5].map((i) => Math.round(lerp(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), k)).toString(16).padStart(2, '0')).join('');

  class Pile {
    constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.i = []; this.m = null; }
    corner(x, y, z, nx, ny, nz, c, k = 1, u = 0, v = 0) {
      const m = this.m && this.m.elements;
      if (m) { const X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Z = m[2] * x + m[6] * y + m[10] * z + m[14], A = m[0] * nx + m[4] * ny + m[8] * nz, B = m[1] * nx + m[5] * ny + m[9] * nz; nz = m[2] * nx + m[6] * ny + m[10] * nz; x = X; y = Y; z = Z; nx = A; ny = B; }
      this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(c[0] * k, c[1] * k, c[2] * k); this.u.push(u, v); return this.p.length / 3 - 1;
    }
    // Everything fn() makes is moved to x, y, z and turned.
    at(x, y, z, fn, ry = 0, rz = 0, rx = 0) { const was = this.m, m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z); this.m = was ? was.clone().multiply(m) : m; fn(); this.m = was; }
    // A box. r: how much is cut off its edges. lo: how much darker it gets towards its foot. top: another colour for its top.
    box(x0, x1, y0, y1, z0, z1, col, r = 0.06, { lo = 0.86, top = null } = {}) {
      if (r >= 0.12 && !top) { this.soft(x0, x1, y0, y1, z0, z1, col, r, lo); return; } const c = rgb(col), ct = top ? rgb(top) : c, at = this.p.length / 3, cut = Math.min(r, (x1 - x0) * 0.48, (y1 - y0) * 0.48, (z1 - z0) * 0.48);
      for (let k = 0; k < 24; k++) { const q = Math.floor(k / 3), a = k % 3, sx = q >> 2 & 1, sy = q >> 1 & 1, sz = q & 1; this.corner(sx ? x1 - (a === 0 ? 0 : cut) : x0 + (a === 0 ? 0 : cut), sy ? y1 - (a === 1 ? 0 : cut) : y0 + (a === 1 ? 0 : cut), sz ? z1 - (a === 2 ? 0 : cut) : z0 + (a === 2 ? 0 : cut), a === 0 ? sx * 2 - 1 : 0, a === 1 ? sy * 2 - 1 : 0, a === 2 ? sz * 2 - 1 : 0, sy && a === 1 ? ct : c, sy ? 1 : lo); }
      for (const v of BOX) this.i.push(at + v);
    }
    // A box with round edges: a ball pulled apart into eight corners.
    soft(x0, x1, y0, y1, z0, z1, col, r, lo) {
      const c = rgb(col), n = 3, q = Math.min(r, (x1 - x0) * 0.499, (y1 - y0) * 0.499, (z1 - z0) * 0.499), at = this.p.length / 3, wide = 4 * (n + 1) + 1;
      for (let j = 0; j < 2 * (n + 1); j++) { const up = j > n, a = ((up ? j - n - 1 : j - n) / n) * Math.PI / 2, C = Math.cos(a), S = Math.sin(a); for (let i = 0; i < wide; i++) { const k = i % (wide - 1), part = Math.floor(k / (n + 1)), w = (part + (k % (n + 1)) / n) * Math.PI / 2, dx = Math.cos(w) * C, dz = Math.sin(w) * C, right = part === 0 || part === 3, front = part < 2; this.corner((right ? x1 - q : x0 + q) + dx * q, (up ? y1 - q : y0 + q) + S * q, (front ? z1 - q : z0 + q) + dz * q, dx, S, dz, c, up ? 1 : lo); } }
      for (let j = 0; j < 2 * n + 1; j++) for (let i = 0; i < wide - 1; i++) { const k = at + j * wide + i; this.i.push(k, k + wide, k + wide + 1, k, k + wide + 1, k + 1); }
      const lid = at + (2 * n + 1) * wide, e = n + 1; this.i.push(lid, lid + 2 * e, lid + e, lid, lid + 3 * e, lid + 2 * e, at, at + e, at + 2 * e, at, at + 2 * e, at + 3 * e);
    }
    // A turned shape, standing at x, y, z. line: its outline from the foot up as [how far from the middle, how high, colour if it changes here]. wave: a wavy edge.
    turn(x, y, z, line, col, { seg = 14, lo = 0.88, sx = 1, sz = 1, wave = 0 } = {}) {
      const top = line[line.length - 1][1], low = line[0][1]; let c = rgb(col); const dir = (i) => { const dr = line[i + 1][0] - line[i][0], dy = line[i + 1][1] - line[i][1], d = Math.hypot(dr, dy) || 1; return [dy / d, -dr / d]; };
      for (let i = 0; i < line.length - 1; i++) {
        if (line[i][2]) c = rgb(line[i][2]); const d = dir(i), a = i ? dir(i - 1) : d, b = i < line.length - 2 ? dir(i + 1) : d, soft = (n) => { if (n[0] * d[0] + n[1] * d[1] < 0.55) return d; const x = n[0] + d[0], y = n[1] + d[1], l = Math.hypot(x, y); return [x / l, y / l]; }, n0 = soft(a), n1 = soft(b), at = this.p.length / 3;
        for (let s = 0; s <= seg; s++) { const w = s / seg * TAU, e = s % 2 ? 1 - wave : 1, C = Math.cos(w) * e, S = Math.sin(w) * e; for (const [q, n] of [[line[i], n0], [line[i + 1], n1]]) this.corner(x + q[0] * C * sx, y + q[1], z + q[0] * S * sz, n[0] * C, n[1], n[0] * S, c, lerp(lo, 1, (q[1] - low) / (top - low || 1))); }
        for (let s = 0; s < seg; s++) { const k = at + s * 2; this.i.push(k, k + 1, k + 3, k, k + 3, k + 2); }
      }
    }
    cyl(x, y0, y1, z, r, col, o = {}) { const r2 = o.r2 === undefined ? r : o.r2, e = Math.min(o.cut === undefined ? 0.04 : o.cut, r * 0.4, (y1 - y0) * 0.4); this.turn(x, 0, z, [[0, y0], [r - e, y0], [r, y0 + e], [r2, y1 - e], [r2 - e, y1], [0, y1]], col, o); }
    ball(x, y, z, r, col, o = {}) { const n = o.rings || 8, line = []; for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI * i / n; line.push([Math.max(0, Math.cos(a)) * r, Math.sin(a) * r * (o.sy || 1)]); } this.turn(x, y, z, line, col, { seg: 12, lo: 0.9, ...o }); }
    // A round rod from one point to another.
    rod(a, b, r, col, o = {}) { const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length(), was = this.m, m = new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())).setPosition(a[0], a[1], a[2]); this.m = was ? was.clone().multiply(m) : m; this.cyl(0, 0, len, 0, r, col, { seg: 8, cut: 0.01, lo: 1, ...o }); this.m = was; }
    // A flat four-sided piece (a picture, a shadow): its corners from the lower left against the clock, uv: the piece of the picture.
    flat(q, uv, c = [1, 1, 1]) { const a = q[0], b = q[1], d = q[3], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, at = this.p.length / 3, [u0, v0, u1, v1] = uv; [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].forEach((t, i) => this.corner(...q[i], n[0] / l, n[1] / l, n[2] / l, c, 1, t[0], t[1])); this.i.push(at, at + 1, at + 2, at, at + 2, at + 3); }
    mesh(mat, uv) {
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2));
      g.setIndex(this.p.length / 3 > 65535 ? new T.Uint32BufferAttribute(this.i, 1) : new T.Uint16BufferAttribute(this.i, 1)); return new T.Mesh(g, mat);
    }
  }

  /* ---------- Pictures ---------- One big sheet with every small picture of a level on it: letters, posters, screens. Painted when a level is opened. */
  const SHEET = 1024;
  function sheet() {
    const c = document.createElement('canvas'); c.width = c.height = SHEET; const g = c.getContext('2d'), t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter;
    let x = 2, y = 2, high = 0, has = new Map(); return {
      t, clear() { x = y = 2; high = 0; has = new Map(); g.fillStyle = '#fff'; g.fillRect(0, 0, SHEET, SHEET); },
      // The place of a picture on the sheet. paint(g, w, h) draws it the first time.
      of(name, w, h, paint) {
        let q = has.get(name); if (q) return q; if (x + w + 4 > SHEET) { x = 2; y += high + 4; high = 0; } if (y + h > SHEET) return [0, 0, 0.001, 0.001];
        g.save(); g.beginPath(); g.rect(x - 1, y - 1, w + 2, h + 2); g.clip(); g.translate(x, y); g.lineJoin = g.lineCap = 'round'; paint(g, w, h); g.restore(); q = [(x + 1) / SHEET, 1 - (y + h - 1) / SHEET, (x + w - 1) / SHEET, 1 - (y + 1) / SHEET]; has.set(name, q); x += w + 4; high = Math.max(high, h); t.needsUpdate = true; return q;
      },
    };
  }

  // What a piece of furniture is built with: piles for solid things, for things that shine by themselves (hot: and glow up and down), for clear glass, for
  // pictures (glass: pictures that shine) and for soft shadows. fires: where flames burn, as [x, y, z, how high, how wide].
  class Kit {
    constructor() { this.solid = new Pile(); this.shine = new Pile(); this.hot = new Pile(); this.clear = new Pile(); this.fires = []; this.pics = new Pile(); this.glass = new Pile(); this.dark = new Pile(); }
    at(x, y, z, fn, ...r) { [this.solid, this.shine, this.hot, this.clear, this.pics, this.dark].reduceRight((f, pile) => () => pile.at(x, y, z, f, ...r), fn)(); }
    flame(x, y, z, h, wide) { const v = new T.Vector3(x, y, z); if (this.solid.m) v.applyMatrix4(this.solid.m); this.fires.push([v.x, v.y, v.z, h, wide]); }
    box(...a) { this.solid.box(...a); } turn(...a) { this.solid.turn(...a); } cyl(...a) { this.solid.cyl(...a); } ball(...a) { this.solid.ball(...a); } rod(...a) { this.solid.rod(...a); }
    // A picture on something: seen from the front, from the left, or from above.
    pic(name, x0, x1, y0, y1, z, px, paint) { const w = Math.round(px), h = Math.max(4, Math.round(px * (y1 - y0) / (x1 - x0))); this.pics.flat([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], G.sheet.of(name, w, h, paint)); }
    left(name, x, y0, y1, z0, z1, px, paint) { const w = Math.round(px), h = Math.max(4, Math.round(px * (y1 - y0) / (z1 - z0))); this.pics.flat([[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]], G.sheet.of(name, w, h, paint)); }
    top(name, x0, x1, y, z0, z1, px, paint) { const w = Math.round(px), h = Math.max(4, Math.round(px * (z1 - z0) / (x1 - x0))); this.pics.flat([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], G.sheet.of(name, w, h, paint)); }
    // A soft shadow on what it stands on.
    shade(x0, x1, z0, z1, y = 0.012, soft = 0.7) { this.dark.flat([[x0 - soft, y, z1 + soft], [x1 + soft, y, z1 + soft], [x1 + soft, y, z0 - soft], [x0 - soft, y, z0 - soft]], [0, 0, 1, 1]); }
    group(cast = true) {
      const g = new T.Group(), add = (pile, mat, uv, order) => { if (!pile.i.length) return null; const m = pile.mesh(mat, uv); m.frustumCulled = false; if (order) m.renderOrder = order; g.add(m); return m; };
      const s = add(this.solid, G.m.solid); if (s) { s.castShadow = cast; s.receiveShadow = true; } add(this.shine, G.m.shine); add(this.hot, G.m.hot); add(this.clear, G.m.clear, false, 1); const p = add(this.pics, G.m.pics, true); if (p) p.receiveShadow = true; add(this.glass, G.m.glass, true); add(this.dark, G.m.dark, true, 1); return g;
    }
  }

  /* ---------- The furniture ---------- How every kind of thing looks. b: the kit it is built with. It stands from x = 0 to w, y = 0 to h.
     The bottle stands at z = 0. BACK, FRONT: how deep most things are. o.rnd: dice, o.c: the colours of this place, o.at: which piece it is. */
  const BACK = -2, FRONT = 0.95, WALL = -2.5, INK = '#2a2740', PAPER = '#fffdf6';
  const WOOD = '#dfa468', WOOD2 = '#c07f47', WOOD3 = '#8a5532', WHITE = '#fbf7ef', STEEL = '#cdd6e0', IRON = '#59607a', RUBBER = '#34344a', RED = '#f0524f', YELLOW = '#ffc933', BLUE = '#3f9bf0', GREEN = '#46c07a', PINK = '#ff86b0', PURPLE = '#8d6bef', ORANGE = '#ff9142', TEAL = '#2fb9ad';
  const TOYS = [RED, YELLOW, BLUE, GREEN, ORANGE, PURPLE, PINK, TEAL];
  const some = (o, list) => list[Math.floor(o.rnd() * list.length) % list.length];
  // The first of these places on a top that is not right behind the bottle at the start of a level (o.from), or 0. half: half as wide as what goes there.
  const clear = (o, half, ...places) => places.find((x) => Math.abs(x - o.from) > half + 0.7) || 0;
  // Big letters for pictures.
  const big = (g, text, x, y, size, col, font = '"Lilita One", "Arial Black", sans-serif') => { g.font = `400 ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(text, x, y); };
  const paper = (g, w, h, c) => { g.fillStyle = c; g.fillRect(-2, -2, w + 4, h + 4); };
  const star = (g, x, y, r, c, n = 5) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r * 0.45 : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); };
  const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };

  // Four legs under a top.
  const legs = (b, w, h, z0, z1, r, col, foot = null) => { for (const x of [r + 0.06, w - r - 0.06]) for (const z of [z0 + r, z1 - r]) { b.cyl(x, 0, h, z, r * 0.8, col, { r2: r, seg: 10 }); if (foot) b.cyl(x, 0, 0.12, z, r * 0.95, foot, { seg: 10 }); } };
  const knob = (b, x, y, z, r = 0.075, c = STEEL) => b.ball(x, y, z, r, c, { seg: 8, rings: 6 });
  // A door or a drawer on the front, with a sunk panel.
  const door = (b, x0, x1, y0, y1, z, col, side = 0) => { b.box(x0, x1, y0, y1, z - 0.05, z + 0.06, col, 0.035, { lo: 0.95 }); const m = Math.min(0.17, (y1 - y0) * 0.22); if (y1 - y0 > 0.8) b.box(x0 + m, x1 - m, y0 + m, y1 - m, z, z + 0.075, col, 0.03, { lo: 0.8 }); if (side) b.box(side > 0 ? x1 - 0.17 : x0 + 0.1, side > 0 ? x1 - 0.1 : x0 + 0.17, (y0 + y1) / 2 - 0.02, y1 - 0.2, z + 0.05, z + 0.15, STEEL, 0.03); else b.box((x0 + x1) / 2 - 0.2, (x0 + x1) / 2 + 0.2, (y0 + y1) / 2 - 0.035, (y0 + y1) / 2 + 0.035, z + 0.05, z + 0.15, STEEL, 0.03); };
  // A row of books with their backs to the front.
  const books = (b, x0, x1, y, h, z, o) => { let x = x0 + 0.04; while (x < x1 - 0.12) { const w = Math.min(0.1 + o.rnd() * 0.16, x1 - x - 0.02), t = h * (0.66 + o.rnd() * 0.3); if (o.rnd() < 0.08) { x += 0.2; continue; } b.box(x, x + w - 0.012, y, y + t, z - 0.75, z - o.rnd() * 0.08, some(o, TOYS.concat('#f7efe0', '#3c4a78', '#a8425e')), 0.02, { lo: 0.94 }); x += w; } };
  // A plant in a pot.
  const plant = (b, x, y, z, s, o) => { b.cyl(x, y, y + 0.42 * s, z, 0.2 * s, some(o, ['#e07a4f', WHITE, '#5b7fd6', YELLOW]), { r2: 0.27 * s }); const n = 9; for (let i = 0; i < n; i++) { const a = i * 2.4, k = 0.16 + (i % 3) * 0.13, q = (0.55 + (i % 4) * 0.17) * s; b.at(x + Math.cos(a) * k * s, y + 0.42 * s + q * 0.55, z + Math.sin(a) * k * s, () => b.ball(0, 0, 0, 0.17 * s, i % 2 ? '#3fae63' : '#58c874', { sy: 2.2, sz: 0.5, seg: 8, rings: 6 }), -a, -0.5 + 0.12 * (i % 3)); } };
  const wheel = (b, x, y, z, r, col = RUBBER, rim = STEEL, t = 0.16) => { b.at(x, y, z, () => { b.cyl(0, -t / 2, t / 2, 0, r, col, { seg: 14, cut: 0.03, lo: 1 }); b.cyl(0, -t / 2 - 0.012, t / 2 + 0.012, 0, r * 0.5, rim, { seg: 10, lo: 1 }); }, 0, 0, Math.PI / 2); };

  const THINGS = {
    // The winner's stand.
    F(b, w, h) {
      b.box(0, w, h - 0.24, h, -1.35, 1.25, '#ffd84a', 0.08, { top: '#ffe681' }); b.box(0.14, w - 0.14, 0, h - 0.2, -1.2, 1.1, WHITE, 0.06, { lo: 0.8 }); b.box(0.02, w - 0.02, 0, 0.26, -1.33, 1.23, '#ff5d73', 0.05);
      const one = (g, W, H) => { paper(g, W, H, WHITE); star(g, W / 2, H * 0.52, W * 0.42, '#ffcf33'); big(g, '1', W / 2, H * 0.56, W * 0.46, '#fff'); }; const s = Math.min(w * 0.36, (h - 0.6) * 0.45), y = (h - 0.2 + 0.26) / 2; b.pic('one', w / 2 - s, w / 2 + s, y - s, y + s, 1.112, 160, one); b.left('one', 0.128, y - s, y + s, -s, s, 160, one);
      b.shade(0, w, -1.3, 1.2);
    },
    box(b, w, h) { b.box(0, w, 0, h, -w / 2, w / 2, '#d9a066', 0.03); b.box(w * 0.42, w * 0.58, h - 0.02, h + 0.004, -w / 2 - 0.004, w / 2 + 0.004, '#f0d9a8', 0.002); b.box(w * 0.42, w * 0.58, h * 0.66, h, w / 2 - 0.02, w / 2 + 0.008, '#f0d9a8', 0.002); },
    table(b, w, h, o) {
      const c = some(o, [[WOOD, WOOD2], [WHITE, WOOD2], ['#f2b872', '#a9683a']]); b.box(0, w, h - 0.26, h, BACK + 0.1, FRONT, c[0], 0.08, { lo: 0.8 }); b.box(0.35, w - 0.35, h - 0.52, h - 0.2, BACK + 0.35, BACK + 0.45, c[1]); legs(b, w, h - 0.2, BACK + 0.2, FRONT - 0.12, 0.17, c[1]);
      if (w > 3 && !o.busy) { const x = o.first ? clear(o, 0.55, w * 0.72, w - 0.6, 0.6) : w * (0.3 + o.rnd() * 0.4), kind = x ? o.rnd() : 1; if (kind < 0.45) { b.turn(x, h, -1.35, [[0.2, 0], [0.24, 0.06], [0.5, 0.3], [0.46, 0.32], [0.2, 0.12], [0, 0.1]], '#6ec6e8'); [[-0.16, 0.05, RED], [0.17, 0.03, ORANGE], [0, -0.17, '#8bd05a'], [0.02, 0.2, YELLOW]].forEach(([dx, dz, k]) => b.ball(x + dx, h + 0.33, -1.35 + dz, 0.17, k, { seg: 10 })); } else if (kind < 0.8) plant(b, x, h, -1.4, 0.95, o); }
      b.shade(0.2, w - 0.2, BACK + 0.3, FRONT - 0.2, 0.012, 1);
    },
    chair(b, w, h, o) {
      const c = some(o, [RED, YELLOW, BLUE, TEAL, WHITE]), d = w / 2; b.box(0, w, h - 0.28, h, -d, d, c, 0.1, { lo: 0.8 }); legs(b, w, h - 0.2, -d, d, 0.1, WOOD2);
      for (const x of [0.14, w - 0.14]) b.box(x - 0.09, x + 0.09, h - 0.1, h + 2, -d - 0.04, -d + 0.16, WOOD2, 0.05); for (const y of [0.75, 1.55]) b.box(0.1, w - 0.1, h + y, h + y + 0.42, -d - 0.02, -d + 0.13, c, 0.06); b.shade(0.1, w - 0.1, -d, d);
    },
    stool(b, w, h, o) { const c = some(o, [RED, YELLOW, TEAL, BLUE]), r = w / 2; b.cyl(r, h - 0.25, h, 0, r, c, { seg: 22, cut: 0.09, lo: 0.8 }); b.cyl(r, h - 0.34, h - 0.22, 0, r * 0.86, STEEL, { seg: 18 }); for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + 0.6; b.rod([r + Math.cos(a) * r * 0.55, h - 0.3, Math.sin(a) * r * 0.55], [r + Math.cos(a) * r * 0.95, 0, Math.sin(a) * r * 0.95], 0.06, STEEL); } b.turn(r, h * 0.36, 0, [[r * 0.8, -0.03], [r * 0.86, 0], [r * 0.8, 0.03], [r * 0.76, 0], [r * 0.8, -0.03]], STEEL, { seg: 18, lo: 1 }); b.shade(0.1, w - 0.1, -r, r); },
    // A shelf on the wall.
    shelf(b, w, h) { b.box(0, w, h - 0.22, h, WALL, 0.72, WOOD, 0.05, { lo: 0.82 }); for (const x of [0.45, w - 0.45]) { b.box(x - 0.06, x + 0.06, h - 1.4, h - 0.2, WALL, WALL + 0.14, IRON, 0.03); b.rod([x, h - 1.25, WALL + 0.12], [x, h - 0.26, 0.2], 0.05, IRON); } },

    /* The kitchen. */
    counter(b, w, h, o) {
      const c = o.c[0]; b.box(0, w, h - 0.26, h, BACK, FRONT, '#f3e3cb', 0.06, { lo: 0.86, top: '#fbf0dd' }); b.box(0.06, w - 0.06, 0.34, h - 0.24, BACK, FRONT - 0.16, c, 0.03, { lo: 0.8 }); b.box(0.2, w - 0.2, 0, 0.36, BACK, FRONT - 0.45, INK, 0.02);
      const n = Math.max(1, Math.round(w / 1.7)), s = (w - 0.16) / n; for (let i = 0; i < n; i++) { const x = 0.08 + i * s; door(b, x + 0.05, x + s - 0.05, h - 0.95, h - 0.34, FRONT - 0.16, c); door(b, x + 0.05, x + s - 0.05, 0.44, h - 1.03, FRONT - 0.16, c, i % 2 ? -1 : 1); }
      const x = w > 3.4 && !o.busy && clear(o, 0.3, w - 0.7, 0.5); if (x) { b.cyl(x, h, h + 0.62, -1.45, 0.24, '#7fd3e6'); [[-0.08, 0.3, WOOD], [0.09, -0.24, WOOD2], [0, 0.05, RED]].forEach(([dx, tilt, k]) => b.at(x + dx, h + 0.4, -1.45, () => { b.rod([0, 0, 0], [0, 0.75, 0], 0.035, k); b.ball(0, 0.8, 0, 0.11, k, { sz: 0.5, sy: 1.3, seg: 8, rings: 6 }); }, 0, tilt)); }
      b.shade(0, w, BACK, FRONT);
    },
    fridge(b, w, h) { b.box(0, w, 0.12, h, BACK, FRONT - 0.12, '#8fd8dc', 0.14, { lo: 0.78 }); b.box(0.1, w - 0.1, 0, 0.2, BACK, FRONT - 0.3, INK); const y = h * 0.63; for (const [y0, y1] of [[0.24, y - 0.04], [y + 0.04, h - 0.06]]) b.box(0.05, w - 0.05, y0, y1, FRONT - 0.2, FRONT, '#a5e4e6', 0.1, { lo: 0.86 }); b.box(0.24, 0.36, y - 1.3, y - 0.2, FRONT, FRONT + 0.14, STEEL, 0.05); b.box(0.24, 0.36, y + 0.2, y + 1.05, FRONT, FRONT + 0.14, STEEL, 0.05); b.pic('note', w * 0.5, w * 0.82, y + 0.65, y + 1.15, FRONT + 0.006, 90, (g, W, H) => { paper(g, W, H, '#fff3a3'); g.strokeStyle = '#d8a93c'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(10, 16 + i * 15); g.lineTo(W - 12 - i * 12, 16 + i * 15); g.stroke(); } }); [[0.45, 0.95, RED], [0.72, 0.4, YELLOW], [0.62, 1.3, BLUE]].forEach(([x, dy, k]) => b.ball(w * x, y - dy, FRONT + 0.01, 0.075, k, { sz: 0.6, seg: 8, rings: 6 })); b.shade(0, w, BACK, FRONT); },
    washer(b, w, h) { b.box(0, w, 0, h, BACK, FRONT, WHITE, 0.1, { lo: 0.8 }); b.box(0.1, w - 0.1, h - 0.75, h - 0.18, FRONT - 0.04, FRONT + 0.03, '#dfe8f2', 0.03); const y = (h - 0.75) / 2 + 0.05, r = Math.min(w * 0.36, y * 0.78); b.at(w / 2, y, FRONT, () => { b.turn(0, 0, 0, [[r, -0.02], [r, 0.09], [r * 0.82, 0.13], [r * 0.78, 0.06]], STEEL, { seg: 24, lo: 1 }); b.turn(0, 0, 0, [[r * 0.8, 0.02], [r * 0.6, 0.07], [0, 0.09]], '#4c86b8', { seg: 24, lo: 1 }); }, 0, 0, Math.PI / 2); b.at(w - 0.5, h - 0.46, FRONT + 0.03, () => b.cyl(0, 0, 0.1, 0, 0.17, STEEL, { seg: 16 }), 0, 0, Math.PI / 2); for (let i = 0; i < 3; i++) b.ball(0.45 + i * 0.3, h - 0.46, FRONT + 0.03, 0.07, [GREEN, YELLOW, RED][i], { seg: 8, rings: 6 }); b.shade(0, w, BACK, FRONT); },
    // The rings glow: nothing for a bottle.
    stove(b, w, h) {
      b.box(0, w, 0.15, h - 0.1, BACK, FRONT - 0.08, '#eef1f4', 0.05, { lo: 0.8 }); b.box(0.1, w - 0.1, 0, 0.2, BACK, FRONT - 0.35, INK); b.box(0, w, h - 0.16, h, BACK, FRONT, '#3a3950', 0.05, { lo: 1 }); b.box(0.2, w - 0.2, 0.5, h - 1.2, FRONT - 0.1, FRONT + 0.02, '#3a3950', 0.06); b.box(0.2, w - 0.2, h - 1.1, h - 1, FRONT + 0.06, FRONT + 0.15, STEEL, 0.04); for (let i = 0; i < 4; i++) b.at(0.4 + i * (w - 0.8) / 3, h - 0.5, FRONT - 0.06, () => b.cyl(0, 0, 0.13, 0, 0.12, i % 2 ? RED : INK, { seg: 12 }), 0, 0, Math.PI / 2);
      const R1 = Math.min(0.42, w * 0.19), R2 = R1 * 0.8, x1 = w * 0.27, x2 = w * 0.74; for (const [x, z, r] of [[x1, 0.1, R1], [x2, -0.05, R1], [x1, -1.2, R2], [x2, -1.25, R2]]) for (const q of [1, 0.66, 0.32]) b.hot.turn(x, h, z, [[r * q + 0.055, 0.008], [r * q + 0.03, 0.03], [r * q - 0.03, 0.03], [r * q - 0.055, 0.008]], q === 0.66 ? '#ffb03a' : '#ff5a26', { seg: 20, lo: 1 });
      // Soup on one of the back rings, a fried egg on the other.
      b.cyl(x1, h + 0.04, h + 0.62, -1.25, R2 * 1.02, STEEL, { seg: 22, lo: 0.75 }); b.cyl(x1, h + 0.58, h + 0.64, -1.25, R2 * 0.92, '#ff9142', { seg: 22, lo: 1 }); for (const s of [-1, 1]) b.box(x1 + s * R2 * 1.15 - 0.09, x1 + s * R2 * 1.15 + 0.09, h + 0.44, h + 0.52, -1.37, -1.13, INK, 0.03);
      b.turn(x2, h + 0.04, -1.25, [[R2 * 0.85, 0], [R2 * 1.08, 0.16], [R2 * 1, 0.16], [R2 * 0.8, 0.05], [0, 0.05]], '#4a4960', { seg: 22, lo: 1 }); b.cyl(x2, h + 0.08, h + 0.12, -1.22, R2 * 0.62, '#ffffff', { seg: 14, lo: 1 }); b.ball(x2, h + 0.13, -1.2, R2 * 0.26, '#ffc21f', { sy: 0.6, seg: 10, rings: 6 }); b.rod([x2 + R2 * 0.95, h + 0.17, -1.35], [x2 + R2 * 0.95 + 0.62, h + 0.27, -1.5], 0.05, INK, { seg: 6 });
      b.shade(0, w, BACK, FRONT);
    },
    toaster(b, w, h) { b.box(0.03, w - 0.03, 0.07, h, -0.62, 0.62, RED, 0.17, { lo: 0.8 }); b.box(0.1, w - 0.1, 0, 0.12, -0.55, 0.55, INK, 0.03); for (const z of [-0.24, 0.24]) b.box(0.2, w - 0.2, h - 0.01, h + 0.014, z - 0.12, z + 0.12, INK, 0.006, { lo: 1 }); b.box(-0.06, 0.06, h * 0.35, h * 0.55, -0.12, 0.12, STEEL, 0.04); b.at(w * 0.8, h * 0.35, 0.62, () => b.cyl(0, 0, 0.07, 0, 0.12, STEEL, { seg: 12 }), 0, 0, Math.PI / 2); },
    pot(b, w, h) { const r = w / 2 - 0.06; b.cyl(w / 2, 0, h - 0.08, 0, r - 0.05, STEEL, { seg: 24, r2: r, lo: 0.75 }); b.cyl(w / 2, h - 0.12, h, 0, r + 0.06, '#e3eaf2', { seg: 24, cut: 0.04, lo: 0.9 }); for (const s of [-1, 1]) b.box(w / 2 + s * (r + 0.1) - 0.14, w / 2 + s * (r + 0.1) + 0.14, h * 0.62, h * 0.74, -0.2, 0.2, INK, 0.05); },
    micro(b, w, h) { b.box(0, w, 0.06, h, -1, 0.72, '#55596f', 0.07, { lo: 0.8, top: '#686d86' }); b.box(0.14, w * 0.7, 0.2, h - 0.14, 0.7, 0.76, '#22223a', 0.04); b.box(w * 0.74, w - 0.12, h - 0.42, h - 0.16, 0.7, 0.75, '#16202e', 0.02); b.pic('clock1200', w * 0.75, w - 0.13, h - 0.41, h - 0.17, 0.754, 80, (g, W, H) => { paper(g, W, H, '#101a26'); big(g, '12:00', W / 2, H * 0.54, H * 0.8, '#5dffb0'); }); for (let i = 0; i < 6; i++) b.ball(w * 0.79 + (i % 3) * w * 0.055, h * 0.48 - Math.floor(i / 3) * 0.16, 0.74, 0.04, WHITE, { seg: 6, rings: 4 }); },
    cereal(b, w, h) { b.box(0, w, 0, h, -0.3, 0.3, YELLOW, 0.015); const p = (g, W, H) => { const f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, '#ffd84a'); f.addColorStop(1, '#ff9142'); g.fillStyle = f; g.fillRect(-2, -2, W + 4, H + 4); g.save(); g.translate(W / 2, H * 0.24); g.rotate(-0.08); big(g, 'FLIP', 0, -H * 0.05, W * 0.36, '#e8354f'); big(g, "O'S", 0, H * 0.12, W * 0.36, '#e8354f'); g.restore(); disc(g, W / 2, H * 0.72, W * 0.34, '#fff'); for (let i = 0; i < 11; i++) { g.strokeStyle = ['#e8354f', '#3f9bf0', '#46c07a', '#ff9142'][i % 4]; g.lineWidth = W * 0.045; g.beginPath(); g.arc(W / 2 + Math.cos(i * 2.4) * W * 0.2 * Math.sqrt(i / 9), H * 0.7 + Math.sin(i * 2.4) * W * 0.2 * Math.sqrt(i / 9), W * 0.055, 0, 7); g.stroke(); } }; b.pic('cereal', 0.01, w - 0.01, 0.01, h - 0.01, 0.304, 150, p); b.left('cereal2', -0.004, 0.01, h - 0.01, -0.29, 0.29, 70, (g, W, H) => { paper(g, W, H, '#ff9142'); g.fillStyle = '#fff'; g.fillRect(W * 0.15, H * 0.15, W * 0.7, H * 0.4); g.fillStyle = INK; for (let i = 0; i < 6; i++) g.fillRect(W * 0.22, H * (0.2 + i * 0.055), W * (0.35 + (i % 3) * 0.1), 3); }); },

    /* The living room. */
    sofa(b, w, h, o) {
      const c = o.c[1], d = o.c[2]; b.box(0.1, w - 0.1, 0.3, h - 0.55, BACK - 0.1, FRONT - 0.05, d, 0.14, { lo: 0.8 }); b.box(0.5, w - 0.5, 0.5, h + 1.9, BACK - 0.25, BACK + 0.7, c, 0.3, { lo: 0.78 });
      for (const x of [0, w - 0.85]) b.box(x, x + 0.85, 0.25, h + 0.95, BACK - 0.2, FRONT, c, 0.22, { lo: 0.78 }); const n = Math.max(2, Math.round((w - 1.7) / 1.9)), s = (w - 1.7) / n;
      for (let i = 0; i < n; i++) { b.box(0.86 + i * s, 0.84 + (i + 1) * s, h - 0.62, h, BACK + 0.5, FRONT - 0.02, d, 0.17, { lo: 0.8 }); b.box(0.9 + i * s, 0.8 + (i + 1) * s, h - 0.05, h + 1.55, BACK + 0.45, BACK + 1, d, 0.24, { lo: 0.84 }); }
      b.at(1.35, h + 0.5, BACK + 1.25, () => b.box(-0.5, 0.5, -0.5, 0.5, -0.15, 0.15, YELLOW, 0.14), 0, 0.12, -0.3); for (const x of [0.3, w - 0.3]) b.cyl(x, 0, 0.32, FRONT - 0.35, 0.1, WOOD3); b.shade(0, w, BACK, FRONT);
    },
    coffee(b, w, h, o) { b.box(0, w, h - 0.22, h, BACK + 0.5, FRONT, WOOD, 0.08, { lo: 0.82 }); b.box(0.25, w - 0.25, 0.42, 0.54, BACK + 0.7, FRONT - 0.2, WOOD2, 0.04); legs(b, w, h - 0.18, BACK + 0.55, FRONT - 0.05, 0.12, WOOD3); b.box(0.6, 1.5, 0.54, 0.62, -0.9, 0.3, RED, 0.02); b.box(0.7, 1.55, 0.62, 0.69, -0.8, 0.35, '#5cc3e8', 0.02); const x = w > 2.8 && !o.busy && clear(o, 0.25, w * 0.72, 0.5); if (x) { b.turn(x, h, -1.05, [[0.17, 0], [0.19, 0.03], [0.2, 0.4], [0.17, 0.4], [0.16, 0.08], [0, 0.07]], '#ff86b0', { seg: 12 }); b.rod([x + 0.2, h + 0.3, -1.05], [x + 0.33, h + 0.2, -1.05], 0.035, '#ff86b0'); b.rod([x + 0.33, h + 0.2, -1.05], [x + 0.2, h + 0.1, -1.05], 0.035, '#ff86b0'); } b.shade(0, w, BACK + 0.6, FRONT); },
    // A low cupboard with the TV on it, at the back.
    tv(b, w, h, o) {
      b.box(0, w, h - 0.2, h, BACK, FRONT, WOOD, 0.05, { lo: 0.86 }); b.box(0.08, w - 0.08, 0.2, h - 0.18, BACK, FRONT - 0.14, WOOD2, 0.04, { lo: 0.8 }); const n = Math.max(2, Math.round(w / 1.6)), s = (w - 0.3) / n; for (let i = 0; i < n; i++) b.box(0.18 + i * s, 0.12 + (i + 1) * s, 0.32, h - 0.3, FRONT - 0.18, FRONT - 0.07, i % 2 ? '#e9b77e' : WHITE, 0.04), knob(b, 0.15 + (i + 0.5) * s, h * 0.5, FRONT - 0.04, 0.07, WOOD3); for (const x of [0.3, w - 0.3]) b.cyl(x, 0, 0.24, FRONT - 0.4, 0.09, WOOD3);
      if (w > 2.6) { const W = Math.min(w - 0.7, 3.8), H = W * 0.56, x = (w - W) / 2, y = h + 0.3, z = BACK + 0.55; b.box(x + W * 0.35, x + W * 0.65, h, h + 0.08, z - 0.3, z + 0.3, INK, 0.03); b.box(w / 2 - 0.12, w / 2 + 0.12, h, y + 0.1, z - 0.1, z + 0.02, INK); b.box(x, x + W, y, y + H, z - 0.08, z + 0.08, '#23223a', 0.05, { lo: 1 }); b.pic('tv' + (o.at % 3), x + 0.1, x + W - 0.1, y + 0.1, y + H - 0.1, z + 0.083, 300, SCREENS[o.at % 3]); }
      b.shade(0, w, BACK, FRONT);
    },
    bookcase(b, w, h, o) {
      const c = some(o, [WOOD2, WHITE, '#a9683a']), n = Math.max(2, Math.round((h - 0.3) / 1.25)), s = (h - 0.42) / n; b.box(0, w, h - 0.2, h, BACK, FRONT, c, 0.04, { lo: 0.9 }); b.box(0.02, w - 0.02, 0, 0.24, BACK, FRONT - 0.04, c, 0.03); b.box(0.02, 0.18, 0.2, h - 0.1, BACK, FRONT - 0.03, c, 0.03, { lo: 0.82 }); b.box(w - 0.18, w - 0.02, 0.2, h - 0.1, BACK, FRONT - 0.03, c, 0.03, { lo: 0.82 }); b.box(0.1, w - 0.1, 0.2, h - 0.1, BACK, BACK + 0.1, WOOD3, 0.02);
      for (let i = 0; i < n; i++) { const y = 0.24 + i * s; if (i) b.box(0.1, w - 0.1, y - 0.07, y + 0.05, BACK, FRONT - 0.12, c, 0.03, { lo: 1 }); const k = o.rnd(); if (k < 0.72 || w < 2.1) books(b, 0.2, w - 0.2, y + 0.05, s - 0.18, FRONT - 0.25, o); else { books(b, 0.2, w * 0.55, y + 0.05, s - 0.18, FRONT - 0.25, o); if (k < 0.86) plant(b, w * 0.78, y + 0.05, 0.1, 0.62, o); else b.ball(w * 0.78, y + 0.05 + s * 0.3, 0.2, s * 0.3, some(o, TOYS)); } }
      b.shade(0, w, BACK, FRONT);
    },
    speaker(b, w, h) {
      const d = w / 2 + 0.05; b.box(0, w, 0.08, h, -d, d, '#3b3a58', 0.08, { lo: 0.75, top: '#55537c' }); b.box(0.1, w - 0.1, 0, 0.12, -d + 0.1, d - 0.1, INK);
      const cone = (x, y, r, side) => b.at(side ? -0.005 : x, y, side ? x : d, () => { b.turn(0, 0, 0, [[r, 0], [r, 0.07], [r * 0.86, 0.09], [r * 0.8, 0.03]], '#ff5d8f', { seg: 20, lo: 1 }); b.turn(0, 0, 0, [[r * 0.82, 0.04], [r * 0.35, -0.02], [r * 0.3, 0.06], [0, 0.1]], '#8987b8', { seg: 20, lo: 0.7 }); }, 0, side ? Math.PI / 2 : 0, side ? 0 : Math.PI / 2);
      const r = Math.min(w * 0.38, h * 0.22); cone(w / 2, h * 0.32, r); cone(w / 2, h * 0.75, r * 0.62); cone(0, h * 0.32, r, 1); cone(0, h * 0.75, r * 0.62, 1); b.shade(0, w, -d, d);
    },
    vac(b, w, h) { const r = w / 2; b.cyl(r, 0.06, h - 0.04, 0, r - 0.03, '#eef1f6', { seg: 26, cut: 0.1, lo: 0.75 }); b.cyl(r, h - 0.08, h, 0, r * 0.8, '#5a6b9a', { seg: 26, cut: 0.03, lo: 1 }); b.cyl(r, 0, 0.1, 0, r * 0.7, INK, { seg: 16 }); b.shine.ball(r * 0.62, h * 0.6, r * 0.86, 0.075, '#59ffb2', { seg: 8, rings: 6 }); b.shine.ball(r * 1.38, h * 0.6, r * 0.86, 0.075, '#59ffb2', { seg: 8, rings: 6 }); b.shade(0, w, -r, r, 0.012, 0.35); },
    // The belt itself is a picture that runs (see belts in 7-show.js).
    tread(b, w, h) { b.box(0, w, 0.1, h - 0.06, -1.05, 1.05, '#4b4a6a', 0.1, { lo: 0.75 }); for (const z of [-1.02, 0.86]) b.box(0, w, h - 0.12, h, z, z + 0.16, '#ff5d73', 0.05, { lo: 1 }); for (const x of [0.4, w - 0.4]) b.box(x - 0.2, x + 0.2, 0, 0.16, -1, 1, INK, 0.04); b.rod([w - 0.5, h, -1.05], [w - 0.2, h + 2.5, -1.2], 0.07, STEEL); b.rod([w - 0.25, h + 1.6, -1.18], [w - 1.5, h + 1.5, -1.15], 0.055, STEEL); b.at(w - 0.35, h + 2.6, -1.2, () => { b.box(-0.75, 0.35, -0.3, 0.35, -0.1, 0.1, '#4b4a6a', 0.06); b.shine.box(-0.6, 0.2, -0.16, 0.22, 0.09, 0.112, '#7cf0ff', 0.01); }, 0.15); b.shade(0, w, -1, 1); },
    side(b, w, h, o) { const r = w / 2; b.cyl(r, h - 0.2, h, 0, r, some(o, [WOOD, WHITE, '#f2b872']), { seg: 24, cut: 0.06, lo: 0.85 }); b.cyl(r, 0.1, h - 0.15, 0, 0.1, WOOD3); b.turn(r, 0, 0, [[r * 0.75, 0], [r * 0.75, 0.08], [0.1, 0.2]], WOOD3, { seg: 18 }); b.shade(0.1, w - 0.1, -r, r); },

    // A table of glass. Its pane is a thing of its own (see scenery), because it breaks.
    glass(b, w, h) { const z0 = BACK + 0.62, z1 = FRONT - 0.12, y = h - 0.14; for (const x of [0.12, w - 0.12]) { for (const z of [z0, z1]) b.rod([x, 0, z], [x, y, z], 0.055, STEEL, { seg: 8 }); b.rod([x, y, z0], [x, y, z1], 0.05, STEEL, { seg: 8 }); b.rod([x, 0.35, z0], [x, 0.35, z1], 0.035, STEEL, { seg: 6 }); } for (const z of [z0, z1]) b.rod([0.12, y, z], [w - 0.12, y, z], 0.05, STEEL, { seg: 8 }); b.shade(0.1, w - 0.1, z0, z1, 0.012, 0.45); },
    // A stove with a wood fire in it. Its top glows.
    heater(b, w, h) {
      for (const x of [0.2, w - 0.2]) for (const z of [-0.95, 0.6]) b.cyl(x, 0, 0.4, z, 0.09, INK, { seg: 8 }); b.box(0.04, w - 0.04, 0.34, h - 0.16, -1.25, 0.78, '#4a4960', 0.1, { lo: 0.75 }); b.box(0, w, h - 0.2, h - 0.03, -1.32, 0.86, '#3a3950', 0.05, { lo: 1 }); b.hot.box(0.14, w - 0.14, h - 0.06, h, -1.16, 0.72, '#ff5a26', 0.03, { lo: 1 }); for (let i = 1; i < 4; i++) b.box(0.1, w - 0.1, h - 0.05, h + 0.008, -1.2 + i * 0.5 - 0.05, -1.2 + i * 0.5 + 0.05, '#3a3950', 0.01, { lo: 1 });
      const y0 = 0.7, y1 = h - 0.62; b.box(0.22, w - 0.22, y0 - 0.12, y1 + 0.12, 0.74, 0.86, '#6a6984', 0.05); b.hot.box(0.32, w - 0.32, y0, y1, 0.84, 0.88, '#7a1f10', 0.01, { lo: 1 }); const n = 3; for (let i = 0; i < n; i++) b.flame(w * (0.3 + 0.2 * i), y0, 0.86, (y1 - y0) * (i === 1 ? 0.92 : 0.66), 0.75); for (let i = 1; i < 4; i++) b.box(0.32 + i * (w - 0.64) / 4 - 0.025, 0.32 + i * (w - 0.64) / 4 + 0.025, y0, y1, 1.1, 1.14, '#2a2740', 0.01);
      const y = h + 1.15; b.cyl(w / 2, h - 0.1, y, -1, 0.2, '#4a4960', { seg: 14, lo: 1 }); b.ball(w / 2, y, -1, 0.2, '#4a4960', { seg: 14 }); b.rod([w / 2, y, -1], [w / 2, y, WALL], 0.2, '#4a4960', { seg: 14 }); b.rod([w / 2, y, WALL], [w / 2, y, WALL + 0.12], 0.34, '#6a6984', { seg: 16 }); b.cyl(w / 2, h - 0.05, h + 0.12, -1, 0.27, '#6a6984', { seg: 14 }); b.shade(0, w, -1.2, 0.8);
    },

    /* The kid's room. */
    bed(b, w, h, o) {
      const c = o.c[1]; b.box(0, 0.36, 0, h + 1.7, BACK, FRONT, WOOD, 0.14, { lo: 0.8 }); b.box(0.2, w, 0.35, h - 0.7, BACK, FRONT - 0.02, WOOD2, 0.05, { lo: 0.85 }); b.box(w - 0.24, w, 0, h - 0.4, BACK, FRONT, WOOD, 0.08, { lo: 0.8 }); b.box(0.36, w - 0.1, h - 0.85, h - 0.06, BACK + 0.08, FRONT - 0.06, WHITE, 0.17, { lo: 0.85 });
      b.box(1.9, w - 0.02, h - 0.95, h, BACK + 0.02, FRONT + 0.03, c, 0.15, { lo: 0.85 }); b.box(1.7, 2.35, h - 0.6, h + 0.012, BACK + 0.01, FRONT + 0.04, WHITE, 0.1); b.box(0.5, 1.5, h - 0.2, h + 0.32, BACK + 0.25, BACK + 1.45, '#fff', 0.2); for (let i = 0; i < Math.floor(w * 1.6); i++) { const x = 2.6 + o.rnd() * (w - 3), z = BACK + 0.3 + o.rnd() * 2.4; b.top('star', x - 0.17, x + 0.17, h + 0.006, z - 0.17, z + 0.17, 40, (g, W, H) => { paper(g, W, H, c); star(g, W / 2, H / 2, W * 0.48, '#ffe681'); }); }
      b.at(0.95, h + 0.62, BACK + 1.1, () => bear(b), 0.3); b.shade(0, w, BACK, FRONT);
    },
    cubes(b, w, h, o) { const n = Math.max(1, Math.round(h / 1.35)), s = h / n; for (let i = 0; i < n; i++) { const c = TOYS[(o.at * 3 + i * 5) % 8], turn = i === n - 1 ? 0 : (o.rnd() - 0.5) * 0.26, l = 'JURTUFLIPS'[(o.at * 2 + i) % 10]; b.at(w / 2, i * s, 0, () => { const q = w / 2, paint = (g, W, H) => { paper(g, W, H, '#fff6e0'); g.strokeStyle = c; g.lineWidth = W * 0.17; g.strokeRect(0, 0, W, H); big(g, l, W / 2, H * 0.55, H * 0.66, c); }; b.box(-q, q, 0, s, -q, q, c, 0.07, { lo: 0.85 }); b.pic('cube' + l + c, -q + 0.07, q - 0.07, 0.07, s - 0.07, q + 0.004, 90, paint); b.left('cube' + l + c, -q - 0.004, 0.07, s - 0.07, -q + 0.07, q - 0.07, 90, paint); }, turn); } b.shade(0, w, -w / 2, w / 2, 0.012, 0.5); },
    dresser(b, w, h, o) { const c = o.c[0]; b.box(0, w, h - 0.2, h, BACK, FRONT, WHITE, 0.06, { lo: 0.9 }); b.box(0.06, w - 0.06, 0.2, h - 0.15, BACK + 0.04, FRONT - 0.12, c, 0.05, { lo: 0.78 }); for (const x of [0.2, w - 0.2]) b.cyl(x, 0, 0.25, FRONT - 0.35, 0.1, WHITE); const n = Math.max(2, Math.round(h / 1.1)), s = (h - 0.55) / n; for (let i = 0; i < n; i++) { b.box(0.16, w - 0.16, 0.36 + i * s, 0.28 + (i + 1) * s, FRONT - 0.16, FRONT - 0.03, i % 2 ? '#fff' : '#ffeaf2', 0.05, { lo: 0.94 }); for (const x of [w * 0.32, w * 0.68]) knob(b, x, 0.32 + (i + 0.5) * s, FRONT, 0.075, YELLOW); } b.shade(0, w, BACK, FRONT); },
    // A drawer that slides out to the side, full of socks.
    drawer(b, w, h, o) { const t = 0.7, y = h - t; b.box(0, w, y, y + 0.12, -1.35, 0.72, WOOD, 0.03); for (const [x0, x1, z0, z1] of [[0, w, -1.35, -1.23], [0, w, 0.6, 0.72]]) b.box(x0, x1, y, h - 0.06, z0, z1, WOOD, 0.03, { lo: 0.9 }); for (const x of [-0.06, w - 0.1]) { b.box(x, x + 0.16, y - 0.1, h, -1.45, 0.82, o.c[0], 0.05, { lo: 0.85 }); knob(b, x < 0 ? x - 0.05 : x + 0.21, h - 0.35, -0.3, 0.1, YELLOW); } const n = Math.max(3, Math.round(w / 0.42)); for (let i = 0; i < n; i++) for (const z of [-0.95, -0.32, 0.3]) b.box(0.1 + i * (w - 0.2) / n, 0.1 + (i + 1) * (w - 0.2) / n, h - 0.35, h - 0.01, z - 0.3, z + 0.29, TOYS[Math.floor(o.rnd() * 8)], 0.12, { lo: 0.9 }); },
    train(b, w, h) { b.box(0.05, w - 0.05, 0.26, 0.46, -0.62, 0.62, INK, 0.05); b.box(0, w, 0.42, h, -0.66, 0.66, RED, 0.13, { lo: 0.8, top: '#ff7b70' }); b.box(0.02, w - 0.02, 0.44, 0.58, -0.69, 0.69, YELLOW, 0.04); for (let i = 0; i < 3; i++) b.box(w * (0.14 + i * 0.27), w * (0.32 + i * 0.27), h * 0.62, h * 0.86, 0.6, 0.68, '#bdeaff', 0.03, { lo: 1 }); b.box(-0.02, 0.06, h * 0.62, h * 0.86, -0.4, 0.4, '#bdeaff', 0.02, { lo: 1 }); for (const x of [w * 0.2, w * 0.5, w * 0.8]) for (const z of [-0.62, 0.62]) wheel(b, x, 0.24, z, 0.24, INK, YELLOW, 0.14); b.shine.ball(w - 0.02, 0.72, 0.3, 0.09, '#fff3a3', { seg: 8, rings: 6 }); b.shine.ball(w - 0.02, 0.72, -0.3, 0.09, '#fff3a3', { seg: 8, rings: 6 }); b.shade(0, w, -0.6, 0.6, 0.02, 0.35); },
    drum(b, w, h, o) { const r = w / 2, c = TOYS[(o.at * 3 + 2) % 8]; b.cyl(r, 0.06, h - 0.06, 0, r - 0.05, c, { seg: 26, cut: 0.02, lo: 0.78 }); for (const y of [0, h - 0.18]) b.turn(r, y, 0, [[r - 0.06, 0], [r, 0.03], [r, 0.15], [r - 0.08, 0.18]], YELLOW, { seg: 26, lo: 1 }); b.cyl(r, h - 0.08, h, 0, r - 0.06, '#fffdf3', { seg: 26, cut: 0.02, lo: 1 }); const n = 14; for (let i = 0; i < n; i++) { const a = i / n * TAU, e = (i + 0.5) / n * TAU, q = r - 0.02; b.rod([r + Math.cos(a) * q, 0.18, Math.sin(a) * q], [r + Math.cos(e) * q, h - 0.18, Math.sin(e) * q], 0.028, WHITE, { seg: 5 }); b.rod([r + Math.cos(e) * q, h - 0.18, Math.sin(e) * q], [r + Math.cos(a + TAU / n) * q, 0.18, Math.sin(a + TAU / n) * q], 0.028, WHITE, { seg: 5 }); } b.shade(0, w, -r, r); },
    // The head of the jack in the box, flat on top. Its box and its spring stay on the floor (see DEEP).
    jack(b, w, h, o) { const r = w / 2, c = [YELLOW, '#7fe0b0', PINK][o.at % 3], face = (eye) => (g, W, H) => { paper(g, W, H, c); for (const x of [0.3, 0.7]) { disc(g, W * (x + eye), H * 0.36, H * 0.13, '#fff'); disc(g, W * (x + eye) + H * 0.03, H * 0.38, H * 0.07, INK); } g.strokeStyle = INK; g.lineWidth = H * 0.07; g.beginPath(); g.arc(W * (0.5 + eye), H * 0.46, H * 0.3, 0.35, 2.79); g.stroke(); disc(g, W * (0.16 + eye), H * 0.62, H * 0.08, 'rgba(255,80,90,.5)'); disc(g, W * (0.84 + eye), H * 0.62, H * 0.08, 'rgba(255,80,90,.5)'); };
      b.box(0, w, h - 0.95, h, -r, r, c, 0.1, { lo: 0.86, top: '#fff3c4' }); b.box(0.1, w - 0.1, h - 1.06, h - 0.9, -r + 0.1, r - 0.1, RED, 0.05); b.pic('face' + c, 0.1, w - 0.1, h - 0.9, h - 0.08, r + 0.004, 128, face(0)); b.left('face2' + c, -0.004, h - 0.9, h - 0.08, -r + 0.1, r - 0.1, 128, face(0.16)); },
    skate(b, w, h, o) { const c = TOYS[(o.at * 5 + 1) % 8]; b.box(0.2, w - 0.2, h - 0.13, h, -0.42, 0.42, c, 0.05, { lo: 0.8, top: '#3c3a55' }); b.at(0.22, h - 0.07, 0, () => b.box(-0.3, 0.05, -0.06, 0.06, -0.4, 0.4, c, 0.05), 0, -0.35); b.at(w - 0.22, h - 0.07, 0, () => b.box(-0.05, 0.3, -0.06, 0.06, -0.4, 0.4, c, 0.05), 0, 0.35); for (const x of [0.5, w - 0.5]) { b.box(x - 0.08, x + 0.08, 0.2, h - 0.1, -0.15, 0.15, STEEL, 0.03); for (const z of [-0.3, 0.3]) wheel(b, x, 0.18, z, 0.18, YELLOW, WHITE, 0.18); } b.shade(0.1, w - 0.1, -0.35, 0.35, 0.012, 0.35); },
    desk(b, w, h, o) { const c = o.c[0]; b.box(0, w, h - 0.24, h, BACK + 0.1, FRONT, WOOD, 0.07, { lo: 0.85 }); if (w > 3) { b.box(0.15, 1.45, 0.1, h - 0.2, BACK + 0.2, FRONT - 0.15, c, 0.05, { lo: 0.8 }); for (let i = 0; i < 3; i++) { b.box(0.24, 1.36, 0.25 + i * (h - 0.6) / 3, 0.15 + (i + 1) * (h - 0.6) / 3, FRONT - 0.2, FRONT - 0.08, WHITE, 0.04); knob(b, 0.8, 0.2 + (i + 0.5) * (h - 0.6) / 3, FRONT - 0.05, 0.07, YELLOW); } for (const z of [BACK + 0.35, FRONT - 0.2]) b.cyl(w - 0.3, 0, h - 0.2, z, 0.12, WHITE); } else legs(b, w, h - 0.2, BACK + 0.2, FRONT - 0.1, 0.13, WHITE); if (w > 2.8 && !o.busy) { const x = clear(o, 0.2, w - 0.75, 0.45), q = clear(o, 0.45, w - 1.75, 0.6); if (x) { b.cyl(x, h, h + 0.5, -1.35, 0.2, c); [RED, YELLOW, BLUE].forEach((k, i) => b.at(x, h + 0.3, -1.35, () => b.rod([0, 0, 0], [0, 0.65, 0], 0.035, k, { seg: 6 }), i * 2, 0.22)); } if (q && Math.abs(q - x) > 0.7) { b.box(q - 0.45, q + 0.4, h, h + 0.09, -1.7, -1, BLUE, 0.02); b.box(q - 0.35, q + 0.45, h + 0.09, h + 0.16, -1.65, -0.95, YELLOW, 0.02); } } b.shade(0.1, w - 0.1, BACK + 0.2, FRONT); },

    // A fish tank on a cupboard, open on top. The fish swims by itself (see scenery).
    tank(b, w, h, o) {
      const y = h - 1.45, z0 = -1.15, z1 = 0.8, c = o.c[0]; b.box(0, w, 0.14, y, z0, z1, WHITE, 0.05, { lo: 0.82 }); b.box(0.1, w - 0.1, 0, 0.18, z0 + 0.1, z1 - 0.2, INK, 0.02); door(b, 0.08, w / 2 - 0.03, 0.24, y - 0.1, z1, c, 1); door(b, w / 2 + 0.03, w - 0.08, 0.24, y - 0.1, z1, c, -1);
      b.shine.box(0.05, w - 0.05, y + 0.02, h - 0.2, z0 + 0.06, z1 - 0.04, '#58c4f0', 0.02, { lo: 0.86, top: '#9fe2fb' }); b.box(0.05, w - 0.05, y, y + 0.22, z0 + 0.05, z1 - 0.02, '#f0d79a', 0.03, { lo: 0.95 });
      for (const [x, k, t] of [[w * 0.16, '#3fae63', 0.75], [w * 0.24, '#58c874', 0.5], [w * 0.86, '#3fae63', 0.6]]) b.at(x, y + 0.2 + t / 2, z1, () => b.ball(0, 0, 0, 0.09, k, { sy: t * 5.4, sz: 0.4, seg: 7, rings: 6 }), 0, 0.1);
      for (const [x, q, r] of [[0.68, 0.55, 0.045], [0.71, 0.75, 0.06], [0.67, 0.98, 0.05]]) b.shine.ball(w * x, y + q, z1, r, '#e8fbff', { seg: 7, rings: 5 });
      for (const x of [0.03, w - 0.03]) for (const z of [z0, z1]) b.rod([x, y, z], [x, h - 0.03, z], 0.045, STEEL, { seg: 6 }); for (const z of [z0, z1]) b.box(0, w, h - 0.09, h, z - 0.05, z + 0.05, STEEL, 0.02); for (const x of [0.04, w - 0.04]) b.box(x - 0.04, x + 0.04, h - 0.09, h, z0, z1, STEEL, 0.02); b.shade(0, w, z0, z1);
    },

    /* School. */
    sdesk(b, w, h, o) { b.box(0, w, h - 0.16, h, -0.95, 0.9, '#efc188', 0.06, { lo: 0.9 }); b.box(0.12, w - 0.12, h - 0.74, h - 0.12, -0.8, 0.7, '#8fa3b8', 0.05, { lo: 0.8 }); b.box(0.25, w - 0.25, h - 0.62, h - 0.24, 0.66, 0.72, '#3f4c63', 0.02); for (const x of [0.22, w - 0.22]) { for (const z of [-0.7, 0.62]) b.rod([x, 0.1, z], [x, h - 0.7, z], 0.06, o.c[1]); b.rod([x, 0.08, -0.95], [x, 0.08, 0.9], 0.06, o.c[1]); } if (o.rnd() < 0.6) { b.at(w * 0.62, h + 0.05, -0.55, () => { b.box(-0.35, 0.35, -0.04, 0.04, -0.27, 0.27, some(o, TOYS), 0.02); }, 0.3); b.rod([w * 0.3, h + 0.04, -0.7], [w * 0.55, h + 0.04, -0.35], 0.035, YELLOW, { seg: 6 }); } b.shade(0.1, w - 0.1, -0.8, 0.8); },
    schair(b, w, h, o) { const c = o.c[2], d = w / 2; b.box(0, w, h - 0.18, h, -d, d, c, 0.09, { lo: 0.85 }); b.box(0.12, w - 0.12, h + 0.85, h + 1.7, -d - 0.08, -d + 0.06, c, 0.08); for (const x of [0.2, w - 0.2]) { b.rod([x, h - 0.1, -d + 0.1], [x, h + 1.2, -d - 0.06], 0.055, STEEL); b.rod([x, 0, d + 0.05], [x, h - 0.14, d - 0.25], 0.055, STEEL); b.rod([x, 0, -d - 0.1], [x, h - 0.14, -d + 0.2], 0.055, STEEL); } b.shade(0.1, w - 0.1, -d, d); },
    tdesk(b, w, h, o) { b.box(0, w, h - 0.24, h, BACK + 0.1, FRONT, '#e2a15f', 0.06, { lo: 0.86 }); b.box(0.15, w - 0.15, 0.1, h - 0.2, BACK + 0.3, FRONT - 0.2, '#c98245', 0.04, { lo: 0.78 }); const n = Math.max(2, Math.round(w / 1.8)), s = (w - 0.5) / n; for (let i = 0; i < n; i++) b.box(0.3 + i * s, 0.2 + (i + 1) * s, 0.4, h - 0.5, FRONT - 0.24, FRONT - 0.14, '#d99354', 0.05, { lo: 0.9 }); if (!o.busy) { const x = clear(o, 0.2, w * 0.28, w * 0.48, 0.4), q = clear(o, 0.45, w * 0.55 + 0.42, w - 0.6, 0.6); if (x && Math.abs(x - q) > 0.65) { b.ball(x, h + 0.19, -1.3, 0.21, RED); b.rod([x, h + 0.36, -1.3], [x + 0.05, h + 0.52, -1.3], 0.025, WOOD3, { seg: 5 }); } if (q) for (let i = 0; i < 4; i++) b.box(q - 0.42 + i * 0.03, q + 0.43 - i * 0.04, h + i * 0.13, h + 0.12 + i * 0.13, -1.7, -1.05, TOYS[(i * 3 + o.at) % 8], 0.025); } b.shade(0.1, w - 0.1, BACK + 0.2, FRONT); },
    // A stack of books that falls over.
    books(b, w, h, o) { const n = Math.max(4, Math.round(h / 0.36)), s = h / n; for (let i = 0; i < n; i++) { const last = i === n - 1, dx = last ? 0 : (o.rnd() - 0.5) * 0.22, c = TOYS[(i * 3 + o.at * 5) % 8]; b.at(w / 2 + dx, i * s, 0, () => { const q = w / 2, d = 0.62 + (i % 3) * 0.05; b.box(-q, q, 0, s * 0.16, -d, d, c, 0.02, { lo: 1 }); b.box(-q, q, s * 0.84, s, -d, d, c, 0.02, { lo: 1 }); b.box(-q, -q + 0.07, 0, s, -d, d, c, 0.02); b.box(-q + 0.05, q - 0.06, s * 0.14, s * 0.86, -d + 0.05, d - 0.06, '#fff8e6', 0.01, { lo: 0.9 }); }, last ? 0 : (o.rnd() - 0.5) * 0.3); } b.shade(0.05, w - 0.05, -0.6, 0.6, 0.012, 0.4); },
    locker(b, w, h, o) { const c = o.c[1]; b.box(0, w, 0.15, h, BACK + 0.3, FRONT - 0.05, c, 0.05, { lo: 0.78 }); b.box(0.06, w - 0.06, 0, 0.2, BACK + 0.4, FRONT - 0.2, INK); b.box(0.12, w - 0.12, 0.34, h - 0.14, FRONT - 0.1, FRONT, c, 0.05, { lo: 0.86 }); for (let i = 0; i < 3; i++) for (const y of [h - 0.6, 0.75]) b.box(0.4, w - 0.4, y - i * 0.17, y - i * 0.17 + 0.07, FRONT - 0.01, FRONT + 0.012, INK, 0.01, { lo: 1 }); b.box(w - 0.42, w - 0.3, h * 0.42, h * 0.55, FRONT, FRONT + 0.12, STEEL, 0.03); b.pic('no' + (o.at + 60), 0.42, w - 0.42, h * 0.62, h * 0.62 + 0.42, FRONT + 0.006, 80, (g, W, H) => { paper(g, W, H, WHITE); big(g, String(o.at + 60), W / 2, H * 0.55, H * 0.8, INK); }); b.shade(0, w, BACK + 0.4, FRONT); },
    cubby(b, w, h, o) { const n = Math.max(2, Math.round(w / 1.35)), s = (w - 0.12) / n, m = Math.max(2, Math.round(h / 1.6)), t = (h - 0.3) / m; b.box(0, w, h - 0.18, h, BACK, FRONT, '#efc188', 0.05, { lo: 0.9 }); b.box(0.02, w - 0.02, 0, 0.18, BACK, FRONT - 0.03, '#efc188', 0.03); b.box(0.05, w - 0.05, 0.1, h - 0.1, BACK, BACK + 0.1, '#b9854c', 0.02); for (let i = 0; i <= n; i++) b.box(i * s, i * s + 0.12, 0.1, h - 0.1, BACK, FRONT - 0.04, '#e3ae70', 0.03, { lo: 0.85 }); for (let j = 1; j < m; j++) b.box(0.05, w - 0.05, 0.12 + j * t, 0.24 + j * t, BACK, FRONT - 0.05, '#e3ae70', 0.03, { lo: 1 }); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const x = i * s + 0.2, y = 0.18 + j * t + (j ? 0.06 : 0), k = o.rnd(); if (k < 0.55) { b.box(x, x + s - 0.28, y, y + t * 0.62, -1, FRONT - 0.2, TOYS[(i * 3 + j * 5 + o.at) % 8], 0.07, { lo: 0.8 }); b.box(x + s * 0.28, x + s * 0.5, y + t * 0.36, y + t * 0.46, FRONT - 0.22, FRONT - 0.17, INK, 0.02); } else if (k < 0.85) books(b, x - 0.05, x + s - 0.2, y, t * 0.8, FRONT - 0.3, o); } b.shade(0, w, BACK, FRONT); },
    fan(b, w, h) { const r = w / 2; b.box(0, w, 0, 0.3, -r, r, IRON, 0.08, { lo: 0.8 }); b.turn(r, 0.2, 0, [[r * 0.86, 0], [r, 0.12], [r, h - 0.34], [r - 0.08, h - 0.2], [r - 0.16, h - 0.24], [r - 0.12, 0.05]], '#69c7f0', { seg: 28, lo: 0.8 }); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; b.rod([r, h - 0.02, 0], [r + Math.cos(a) * (r - 0.1), h - 0.02, Math.sin(a) * (r - 0.1)], 0.02, WHITE, { seg: 4 }); } for (const q of [0.34, 0.62]) b.turn(r, h - 0.02, 0, [[r * q - 0.02, 0], [r * q, 0.02], [r * q + 0.02, 0], [r * q, -0.02], [r * q - 0.02, 0]], WHITE, { seg: 24, lo: 1 }); b.cyl(r, h - 0.1, h, 0, 0.16, RED); b.shade(0, w, -r, r); },
    // A lamp that hangs from the ceiling. h is far too high; its underside is at 0.
    lamp(b, w) { const r = w / 2; b.turn(r, 0, 0, [[r, 0], [r, 0.08], [r * 0.62, 0.5], [0.16, 0.78], [0.1, 0.95], [0, 0.95]], RED, { seg: 26, lo: 1 }); b.turn(r, 0, 0, [[0.14, 0.6], [r * 0.58, 0.44], [r - 0.05, 0.03]], '#fff1c9', { seg: 26, lo: 1 }); b.shine.ball(r, 0.2, 0, 0.24, '#fff6cf'); b.rod([r, 0.9, 0], [r, 12, 0], 0.035, INK, { seg: 6 }); },
    cart(b, w, h, o) { const c = o.c[1]; for (const y of [0.45, h * 0.52, h - 0.2]) b.box(0, w, y, y + 0.2, -0.85, 0.85, c, 0.06, { lo: 0.85 }); for (const x of [0.13, w - 0.13]) for (const z of [-0.72, 0.72]) { b.rod([x, 0.36, z], [x, h - 0.15, z], 0.05, STEEL); wheel(b, x, 0.2, z, 0.2); } books(b, 0.25, w - 0.25, 0.65, h * 0.3, 0.5, o); books(b, 0.25, w * 0.6, h * 0.52 + 0.2, h * 0.27, 0.5, o); b.ball(w * 0.78, h * 0.52 + 0.45, 0.1, 0.27, ORANGE); b.shade(0.1, w - 0.1, -0.75, 0.75); },

    // The bin for bottles, open on top: a bottle that falls in is gone.
    bin(b, w, h) {
      const r = w / 2, c = '#2fa565'; b.turn(r, 0, 0, [[0, 0.02], [r * 0.76, 0], [r * 0.95, h - 0.24], [r, h - 0.22, '#37bd75'], [r, h - 0.02], [r - 0.05, h], [r - 0.1, h - 0.02], [r - 0.13, h - 0.24, '#17492f'], [r * 0.7, 0.3], [0, 0.3]], c, { seg: 26, lo: 0.85 }); b.ball(r * 0.62, h - 0.42, -r * 0.42, 0.24, WHITE, { seg: 7, rings: 5 }); b.ball(r * 1.36, h - 0.46, -r * 0.4, 0.2, '#ffe9a8', { seg: 7, rings: 5 });
      const s = r * 0.5, y = h * 0.46; b.pic('recycle', r - s, r + s, y - s, y + s, r * 0.97, 110, (g, W) => { paper(g, W, W, c); g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = W * 0.13; g.lineCap = 'butt'; for (let i = 0; i < 3; i++) { g.save(); g.translate(W / 2, W * 0.54); g.rotate(i * TAU / 3); g.beginPath(); g.moveTo(-W * 0.2, -W * 0.27); g.lineTo(W * 0.09, -W * 0.27); g.stroke(); g.beginPath(); g.moveTo(W * 0.07, -W * 0.42); g.lineTo(W * 0.28, -W * 0.25); g.lineTo(W * 0.07, -W * 0.12); g.closePath(); g.fill(); g.restore(); } }); b.shade(0, w, -r, r);
    },

    /* The garden. */
    picnic(b, w, h, o) {
      for (let i = 0; i < 5; i++) b.box(0, w, h - 0.18, h - 0.008, BACK + 0.12 + i * 0.57, BACK + 0.65 + i * 0.57, i % 2 ? WOOD : '#e8b27a', 0.04, { lo: 0.85 }); for (const x of [0.55, w - 0.55]) { b.rod([x, 0, BACK - 0.2], [x, h - 0.15, -0.9], 0.1, WOOD2, { seg: 6 }); b.rod([x, 0, FRONT + 0.3], [x, h - 0.15, -0.2], 0.1, WOOD2, { seg: 6 }); b.box(x - 0.1, x + 0.1, h * 0.42, h * 0.42 + 0.18, BACK - 0.6, FRONT + 1.1, WOOD2, 0.03); }
      b.box(0.1, w - 0.1, h * 0.42 + 0.18, h * 0.42 + 0.32, FRONT + 0.55, FRONT + 1.15, WOOD, 0.05, { lo: 0.9 }); const cw = Math.min(1.9, w * 0.5), x = (w - cw) / 2; b.top('cloth', x, x + cw, h, BACK + 0.1, FRONT + 0.02, 128, CHECK); b.pic('cloth2', x, x + cw, h - 0.6, h, FRONT + 0.024, 128, CHECK); const q = !o.busy && clear(o, 0.45, w * 0.5, w - 0.6); if (q) { b.turn(q, h, -1.35, [[0.3, 0], [0.42, 0.28], [0.38, 0.28], [0, 0.12]], WOOD2, { seg: 14 }); for (let i = 0; i < 5; i++) b.ball(q + Math.cos(i * 1.3) * 0.18, h + 0.32, -1.35 + Math.sin(i * 1.3) * 0.18, 0.13, i % 2 ? RED : '#8bd05a', { seg: 8, rings: 6 }); } b.shade(0.2, w - 0.2, BACK, FRONT + 1, 0.012, 0.9);
    },
    bench(b, w, h) { for (let i = 0; i < 3; i++) b.box(0, w, h - 0.17, h, -0.8 + i * 0.56, -0.28 + i * 0.56, i % 2 ? '#5cc38a' : '#6fd39b', 0.05, { lo: 0.85 }); for (let i = 0; i < 2; i++) b.box(0, w, h + 0.55 + i * 0.6, h + 1 + i * 0.6, -1.08, -0.94, '#6fd39b', 0.05); for (const x of [0.4, w - 0.4]) { b.box(x - 0.08, x + 0.08, 0, h - 0.12, -0.75, -0.6, IRON, 0.03); b.box(x - 0.08, x + 0.08, 0, h - 0.12, 0.6, 0.75, IRON, 0.03); b.box(x - 0.08, x + 0.08, h - 0.2, h - 0.1, -0.95, 0.78, IRON, 0.03); b.box(x - 0.07, x + 0.07, h - 0.15, h + 1.65, -0.98, -0.84, IRON, 0.03); } b.shade(0.1, w - 0.1, -0.8, 0.8); },
    grill(b, w, h) { b.box(0.05, w - 0.05, h - 0.95, h - 0.08, -1.05, 0.95, '#d8433f', 0.12, { lo: 0.75 }); b.box(0, w, h - 0.14, h - 0.03, -1.1, 1, '#3a3950', 0.04, { lo: 1 }); b.hot.box(0.16, w - 0.16, h - 0.05, h - 0.02, -0.95, 0.85, '#ff6a2a', 0.01, { lo: 1 }); for (let i = 0; i < 4; i++) b.flame(w * (0.2 + i * 0.2), h - 0.06, i % 2 ? 0.5 : 0.1, i % 2 ? 0.5 : 0.66, 0.8); const n = 9; for (let i = 0; i < n; i++) b.box(0.12 + i * (w - 0.3) / (n - 1), 0.18 + i * (w - 0.3) / (n - 1), h - 0.04, h, -1, 0.9, '#4e4d66', 0.015, { lo: 1 }); for (const x of [0.3, w - 0.3]) for (const z of [-0.8, 0.7]) b.rod([x, 0.1, z], [x, h - 0.8, z], 0.07, IRON); b.box(0.2, w - 0.2, 0.8, 0.92, -0.85, 0.75, IRON, 0.03); wheel(b, 0.3, 0.24, 0.84, 0.24); wheel(b, w - 0.3, 0.24, 0.84, 0.24); for (let i = 0; i < 3; i++) b.ball(0.6 + i * (w - 1.2) / 2, h - 0.5, 0.95, 0.1, STEEL, { seg: 8, rings: 6 }); b.shade(0.1, w - 0.1, -0.9, 0.9); },
    // A camp fire: stones, logs and flames.
    fire(b, w, h) { const r = w / 2, n = 10; for (let i = 0; i < n; i++) { const a = i / n * TAU; b.ball(r + Math.cos(a) * (r - 0.2), 0.13, Math.sin(a) * (r - 0.2) * 0.8, 0.21 + (i % 3) * 0.025, i % 2 ? '#9a9bb0' : '#b7b8c9', { sy: 0.75, seg: 8, rings: 6 }); } for (let i = 0; i < 3; i++) { const a = 0.5 + i * TAU / 3; b.rod([r + Math.cos(a) * r * 0.62, 0.12, Math.sin(a) * r * 0.5], [r - Math.cos(a) * 0.12, 0.62, -Math.sin(a) * 0.1], 0.12, i % 2 ? WOOD3 : WOOD2, { seg: 8 }); } b.flame(r - 0.36, 0.16, 0.1, h * 0.72, 1.15); b.flame(r + 0.36, 0.16, 0.14, h * 0.8, 1.15); b.flame(r, 0.2, 0.22, h * 1.12, 1.5); b.shade(0, w, -r * 0.7, r * 0.7, 0.012, 0.5); },
    // Spikes all round.
    cactus(b, w, h) {
      const m = w / 2, p = Math.min(0.72, h * 0.32), q = w * 0.27, c = '#3fb568', d = '#2f9e62'; b.cyl(m, 0, p - 0.1, 0, w * 0.27, '#e07a4f', { r2: w * 0.35, seg: 20, lo: 0.8 }); b.cyl(m, p - 0.2, p, 0, w * 0.4, '#ef9168', { seg: 20, cut: 0.05 }); b.cyl(m, p - 0.04, p + 0.02, 0, w * 0.33, '#6b4630', { seg: 18, lo: 1 });
      const pin = (x, y, z, a, e) => b.rod([x, y, z], [x + Math.cos(a) * Math.cos(e) * 0.15, y + Math.sin(e) * 0.15, z + Math.sin(a) * Math.cos(e) * 0.15], 0.018, '#fff6d8', { seg: 4 }), stem = (x, y0, y1, r, z = 0) => { const H = y1 - y0; b.turn(x, y0, z, [[r * 0.8, 0], [r, H * 0.2], [r, H - r * 0.9], [r * 0.8, H - r * 0.36], [r * 0.42, H - r * 0.08], [0, H]], c, { seg: 20, wave: 0.11, lo: 0.82 }); const n = Math.max(2, Math.round(H / 0.34)); for (let j = 0; j < n; j++) for (let i = 0; i < 5; i++) { const a = 0.35 + i * 0.6 + (j % 2) * 0.3; pin(x + Math.cos(a) * r * 0.95, y0 + (j + 0.7) * H / (n + 0.6), z + Math.sin(a) * r * 0.95, a, 0.25); } for (let i = 0; i < 5; i++) pin(x + Math.cos(i * 1.26) * r * 0.4, y1 - r * 0.1, z + Math.sin(i * 1.26) * r * 0.4, i * 1.26, 1); };
      stem(m, p, h - 0.06, q); for (const [s, y, t] of [[-1, 0.38, 0.72], [1, 0.52, 0.86]]) { const y0 = p + (h - p) * y, x = m + s * (w / 2 - w * 0.12), y1 = p + (h - p) * t; b.rod([m + s * q * 0.7, y0, 0], [x, y0, 0], w * 0.095, d, { seg: 10 }); b.ball(x, y0, 0, w * 0.1, d, { seg: 10 }); stem(x, y0 - 0.02, y1, w * 0.11); } for (let i = 0; i < 5; i++) b.ball(m + Math.cos(i * TAU / 5) * 0.11, h - 0.04, Math.sin(i * TAU / 5) * 0.11, 0.085, PINK, { seg: 7, rings: 5 }); b.ball(m, h, 0, 0.07, YELLOW, { seg: 7, rings: 5 }); b.shade(w * 0.15, w * 0.85, -w * 0.3, w * 0.3, 0.012, 0.4);
    },
    tramp(b, w, h) { const r = w / 2; b.turn(r, h - 0.2, 0, [[r - 0.3, 0.02], [r - 0.06, 0], [r, 0.1], [r - 0.06, 0.2], [r - 0.42, 0.19]], '#3f7ff0', { seg: 34, sz: 0.62, lo: 0.85 }); b.cyl(r, h - 0.1, h - 0.015, 0, r - 0.34, '#3a3950', { seg: 34, sz: 0.62, cut: 0.02, lo: 1 }); b.turn(r, h - 0.012, 0, [[r * 0.3, 0], [r * 0.33, 0.004], [r * 0.36, 0]], WHITE, { seg: 26, sz: 0.62, lo: 1 }); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.3, x = r + Math.cos(a) * (r - 0.15), z = Math.sin(a) * (r - 0.15) * 0.62; b.rod([x, 0, z], [x, h - 0.12, z], 0.07, STEEL); } b.shade(0.1, w - 0.1, -r * 0.6, r * 0.6); },
    stump(b, w, h) { const r = w / 2; b.turn(r, 0, 0, [[r * 1.18, 0], [r * 1.02, 0.25], [r * 0.95, 0.6], [r, h - 0.05], [r - 0.05, h]], '#9a6640', { seg: 15, lo: 0.75 }); b.turn(r, h - 0.001, 0, [[r - 0.05, 0], [0, 0.001]], '#f0c78d', { seg: 15, lo: 1 }); for (const q of [0.75, 0.5, 0.25]) b.turn(r, h + 0.004, 0, [[(r - 0.05) * q + 0.025, 0], [(r - 0.05) * q - 0.025, 0.001]], '#cf9a5e', { seg: 18, lo: 1 }); b.ball(r * 1.9, 0.12, r * 0.6, 0.17, RED, { sy: 0.7 }); b.cyl(r * 1.9, 0, 0.14, r * 0.6, 0.06, WHITE); b.shade(0, w, -r, r); },
    // The seat of the swing. The frame stays where it is (see DEEP).
    swing(b, w, h, o) { b.box(0, w, h - 0.18, h, -0.55, 0.55, YELLOW, 0.06, { lo: 0.85 }); for (const x of [0.12, w - 0.12]) for (const z of [-0.42, 0.42]) b.rod([x, h - 0.05, z], [w / 2 + (x - w / 2) * 0.8, h + o.len, z * 0.1], 0.03, '#f6ead0', { seg: 5 }); },
    float(b, w, h, o) { const c = [PINK, YELLOW, ORANGE, '#7fe0b0'][o.at % 4], r = w / 2; b.turn(r, h - 0.42, 0, [[r * 0.72, 0], [r * 0.95, 0.06], [r, 0.2], [r * 0.93, 0.36], [r * 0.76, 0.42], [r * 0.6, 0.38]], c, { seg: 28, lo: 0.85 }); b.cyl(r, h - 0.2, h - 0.03, 0, r * 0.68, WHITE, { seg: 24, lo: 1 }); for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + 0.3; b.ball(r + Math.cos(a) * r * 0.9, h - 0.17, Math.sin(a) * r * 0.9, r * 0.2, WHITE, { seg: 8, rings: 6, sy: 0.8 }); } },
    cooler(b, w, h) { b.box(0, w, 0, h * 0.72, -0.85, 0.85, BLUE, 0.1, { lo: 0.8 }); b.box(-0.02, w + 0.02, h * 0.7, h, -0.9, 0.9, WHITE, 0.1, { lo: 0.85 }); b.box(w * 0.42, w * 0.58, h * 0.52, h * 0.8, 0.86, 0.95, STEEL, 0.03); b.rod([0.05, h * 0.55, 0.93], [w - 0.05, h * 0.55, 0.93], 0.05, WHITE); b.shade(0, w, -0.85, 0.85); },
    barrel(b, w, h) { const r = w / 2; b.turn(r, 0, 0, [[r * 0.82, 0], [r * 0.96, h * 0.25], [r, h * 0.5], [r * 0.96, h * 0.75], [r * 0.9, h - 0.05], [r * 0.86, h]], '#c07f47', { seg: 18, lo: 0.8 }); b.turn(r, h - 0.001, 0, [[r * 0.88, 0], [0, 0.001]], '#e3ae70', { seg: 18, lo: 1 }); for (const k of [0.16, 0.8]) b.turn(r, h * k, 0, [[r * 0.93, -0.09], [r * 0.995, -0.08], [r * 0.995, 0.08], [r * 0.93, 0.09]], IRON, { seg: 18, lo: 1 }); b.shade(0, w, -r, r); },
    sprinkler(b, w, h) { const r = w / 2; b.cyl(r, 0, 0.2, 0, r, '#46c07a', { seg: 24, cut: 0.08, lo: 0.8 }); b.cyl(r, 0.15, h, 0, r * 0.62, YELLOW, { seg: 20, r2: r * 0.5, lo: 0.85 }); b.cyl(r, h - 0.02, h + 0.02, 0, r * 0.36, '#6fd0ff', { seg: 14 }); b.rod([0.1, 0.09, -0.2], [-1.4, 0.09, -1.5], 0.07, '#46c07a', { seg: 6 }); b.shade(0, w, -r, r, 0.012, 0.4); },
    umbrella(b, w) { const r = w / 2, n = 10; for (let i = 0; i < n; i++) { const a = i / n * TAU, e = (i + 1) / n * TAU, c = i % 2 ? RED : WHITE; const P = (q, k) => [r + Math.cos(k) * r * q, 1.05 * (1 - q * q) + 0.02, Math.sin(k) * r * q]; for (const [q0, q1] of [[1, 0.6], [0.6, 0]]) { const v = [P(q0, e), P(q0, a), P(q1, a), P(q1, e)]; b.solid.flat(v, [0, 0, 1, 1], rgb(c)); b.solid.flat([v[1], v[0], v[3], v[2]], [0, 0, 1, 1], rgb(c).map((k) => k * 0.6)); } } b.rod([r, 0.9, -0.1], [r, 1.35, -0.1], 0.06, STEEL); },
  };

  // The parts of a moving thing that stay where they are: [the thing's kind](kit, model), in the level's own places.
  const DEEP = {
    jack(b, m) { const r = m.w / 2, h = Math.max(0.3, m.y - Math.abs(m.my) - 1.05); b.box(m.x0 - 0.05, m.x0 + m.w + 0.05, 0, h, -r - 0.05, r + 0.05, YELLOW, 0.07, { lo: 0.8 }); b.box(m.x0 + 0.05, m.x0 + m.w - 0.05, h - 0.02, h + 0.01, -r + 0.05, r - 0.05, INK, 0.004); const p = (g, W, H) => { paper(g, W, H, PINK); for (let i = 0; i < 4; i++) star(g, W * (0.27 + 0.46 * (i % 2)), H * (0.27 + 0.46 * Math.floor(i / 2)), W * 0.17, '#fff'); }; b.pic('jackbox', m.x0 + 0.1, m.x0 + m.w - 0.1, 0.15, h - 0.12, r + 0.056, 120, p); b.left('jackbox', m.x0 - 0.056, 0.15, h - 0.12, -r + 0.1, r - 0.1, 120, p); b.shade(m.x0, m.x0 + m.w, -r, r); },
    // The swing hangs from the branch of a tree that stands behind it.
    swing(b, m, o) { const top = m.y + m.len, x = m.x0 + m.w / 2, c = '#8a5a3a', side = m.at % 2 ? 1 : -1, tx = x + side * 1.9; b.turn(tx, 0, -2.6, [[0.85, 0], [0.55, 0.5], [0.44, 2], [0.4, top - 1], [0.34, top + 0.6]], c, { seg: 10 }); b.rod([tx, top - 1.2, -2.6], [x + side * 0.9, top + 0.1, -0.5], 0.26, c); b.rod([x + side * 1.1, top + 0.08, -0.6], [x - side * 1.7, top + 0.05, 0.1], 0.19, c, { r2: 0.12 }); const n = 9, g = ['#56b85f', '#6fce6c', '#48a558']; for (let i = 0; i < n; i++) b.ball(tx - side * 0.8 + Math.cos(i * 2.4) * (0.5 + (i % 3) * 1.15), top + 1.5 + (i % 4) * 0.62, -2.1 + Math.sin(i * 2.4) * 1.1, 1.15 + (i % 3) * 0.22, g[i % 3], { seg: 9, rings: 6, lo: 0.75 }); b.shade(tx - 1.6, tx + 1.6, -3, -1.4, 0.012, 1.2); },
    train(b, m) { const x0 = m.x0 - m.mx - 0.3, x1 = m.x0 + m.w + m.mx + 0.3; for (let x = x0; x < x1; x += 0.5) b.box(x, x + 0.2, 0, 0.05, -0.75, 0.75, WOOD3, 0.02); for (const z of [-0.56, 0.5]) b.box(x0, x1, 0.04, 0.1, z, z + 0.06, STEEL, 0.02); },
    umbrella(b, m) { const x = m.x0 + m.w / 2; b.rod([x, 0, -0.1 - 1.4], [x, m.b + 0.9, -0.1], 0.07, STEEL); b.cyl(x, 0, 0.3, -1.5, 0.5, IRON); },
  };
  const CHECK = (g, w, h) => { paper(g, w, h, '#fff'); const s = w / 8; g.fillStyle = 'rgba(240,82,79,.55)'; for (let x = 0; x < w; x += s * 2) g.fillRect(x, 0, s, h); for (let y = 0; y < h; y += s * 2) g.fillRect(0, y, w, s); };
  // What is on TV.
  const SCREENS = [
    (g, w, h) => { const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#4fc3f0'); f.addColorStop(1, '#c4f3e6'); g.fillStyle = f; g.fillRect(-2, -2, w + 4, h + 4); disc(g, w * 0.78, h * 0.25, h * 0.12, '#fff3a3'); g.fillStyle = '#58c874'; g.beginPath(); g.moveTo(0, h); g.quadraticCurveTo(w * 0.3, h * 0.45, w * 0.6, h * 0.8); g.quadraticCurveTo(w * 0.8, h * 0.6, w, h * 0.75); g.lineTo(w, h); g.fill(); big(g, 'JURTU TV', w * 0.4, h * 0.3, h * 0.2, '#fff'); },
    (g, w, h) => { paper(g, w, h, '#2f8f4e'); for (let i = 0; i < 8; i += 2) { g.fillStyle = '#35a058'; g.fillRect(i * w / 8, 0, w / 8, h); } g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(12, 12, w - 24, h - 24); g.beginPath(); g.moveTo(w / 2, 12); g.lineTo(w / 2, h - 12); g.moveTo(w / 2 + h * 0.2, h / 2); g.arc(w / 2, h / 2, h * 0.2, 0, 7); g.stroke(); [[0.2, 0.4, RED], [0.36, 0.7, RED], [0.7, 0.3, BLUE], [0.62, 0.66, BLUE], [0.85, 0.5, BLUE]].forEach(([x, y, c]) => disc(g, w * x, h * y, h * 0.055, c)); disc(g, w * 0.44, h * 0.42, h * 0.035, '#fff'); g.fillStyle = INK; g.fillRect(18, 18, w * 0.3, h * 0.16); big(g, '2 - 1', 18 + w * 0.15, 18 + h * 0.085, h * 0.12, '#fff'); },
    (g, w, h) => { paper(g, w, h, '#241a4f'); for (let i = 0; i < 40; i++) disc(g, (i * 97) % w, (i * 53) % h, 1 + i % 2, '#fff'); disc(g, w * 0.7, h * 0.42, h * 0.24, '#ff9142'); g.strokeStyle = '#ffd9a0'; g.lineWidth = 6; g.beginPath(); g.ellipse(w * 0.7, h * 0.42, h * 0.4, h * 0.09, -0.3, 0, 7); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(w * 0.3, h * 0.6, h * 0.08, h * 0.2, 0.6, 0, 7); g.fill(); g.fillStyle = RED; g.beginPath(); g.moveTo(w * 0.24, h * 0.74); g.lineTo(w * 0.16, h * 0.9); g.lineTo(w * 0.3, h * 0.78); g.fill(); },
  ];
  // A teddy bear.
  function bear(b) { const c = '#c58a52', d = '#f3d3a2'; b.ball(0, -0.18, 0, 0.32, c, { sy: 1.1 }); b.ball(0, 0.3, 0, 0.27, c); b.ball(0, 0.24, 0.2, 0.13, d, { seg: 8 }); for (const s of [-1, 1]) { b.ball(s * 0.2, 0.52, 0, 0.1, c, { seg: 8, rings: 6 }); b.ball(s * 0.33, -0.12, 0.12, 0.12, c, { seg: 8, rings: 6, sy: 1.5 }); b.ball(s * 0.2, -0.45, 0.24, 0.14, c, { seg: 8, rings: 6 }); b.ball(s * 0.1, 0.36, 0.235, 0.035, INK, { seg: 6, rings: 4 }); } b.ball(0, 0.28, 0.32, 0.045, INK, { seg: 6, rings: 4 }); }

  /* ---------- The five places ---------- Eight levels in each. looks: the colours, a new set every second level.
     wall, wall2: the wall and its pattern. floor: the floor. c: the colours of the furniture. sun, sky, low: the light from the sun, from above and from below. */
  const PLACES = [
    { name: 'KITCHEN', sun: ['#fff0d2', 2.35], sky: '#ffffff', low: '#e6cdd8', hemi: 1.75, looks: [
      { wall: '#dff5f1', floor: ['#58b3aa', '#58b3aa'], c: ['#ff8a6b', '#4f7fe0', '#ff9142'] },
      { wall: '#fff2d6', floor: ['#f2a25c', '#f2a25c'], c: ['#35aca6', '#4f7fe0', '#ff9142'] },
      { wall: '#e1eeff', floor: ['#6a9be2', '#6a9be2'], c: ['#ffc94a', '#ff8a5c', '#ff9142'] },
      { wall: '#ffe8e3', floor: ['#ea8c80', '#ea8c80'], c: ['#5a7de0', '#35aca6', '#ff9142'] }] },
    { name: 'LIVING ROOM', sun: ['#ffdca6', 2.5], sky: '#fff3e4', low: '#d8b6c8', hemi: 1.6, looks: [
      { wall: '#fdecdb', floor: ['#b98260', '#b98260'], c: [WHITE, '#2796a3', '#52c0c4'] },
      { wall: '#e8e9ff', floor: ['#8b8bd2', '#8b8bd2'], c: [WHITE, '#f5774a', '#ffa070'] },
      { wall: '#e4f6e8', floor: ['#74b087', '#74b087'], c: [WHITE, '#7f5fe6', '#a78cf5'] },
      { wall: '#ffe5eb', floor: ['#cb7f96', '#cb7f96'], c: [WHITE, '#3766d4', '#6b95ee'] }] },
    { name: "KID'S ROOM", sun: ['#fff0d8', 2.3], sky: '#ffffff', low: '#dccbe8', hemi: 1.8, looks: [
      { wall: '#dff0ff', floor: ['#f4b063', '#f4b063'], c: ['#ff9142', '#3f63d8', '#ff86b0'] },
      { wall: '#f0e6ff', floor: ['#f08fb0', '#f08fb0'], c: ['#2fb9ad', '#ff6f91', '#ffc933'] },
      { wall: '#e2f8e8', floor: ['#7fa9ee', '#7fa9ee'], c: ['#ff86b0', '#8d6bef', '#ffc933'] },
      { wall: '#fff0d9', floor: ['#6cc3a3', '#6cc3a3'], c: ['#8d6bef', '#1fa9a0', '#ff86b0'] }] },
    { name: 'SCHOOL', sun: ['#fff6e4', 2.3], sky: '#ffffff', low: '#d2d0e4', hemi: 1.8, looks: [
      { wall: '#fff6dd', floor: ['#6fb7ab', '#6fb7ab'], c: ['#efc188', '#3f7fe0', '#ff8a3c'] },
      { wall: '#e6f1ff', floor: ['#e79a6c', '#e79a6c'], c: ['#efc188', '#36ab7c', '#f0524f'] },
      { wall: '#fdf0e4', floor: ['#7e93e0', '#7e93e0'], c: ['#efc188', '#ff8648', '#3f9bf0'] },
      { wall: '#e8f7e6', floor: ['#d98696', '#d98696'], c: ['#efc188', '#7c62e8', '#ffc02e'] }] },
    { name: 'GARDEN', out: true, sun: ['#fff2cf', 2.7], sky: '#eaf7ff', low: '#a8c99a', hemi: 1.7, looks: [
      { air: ['#49b6f2', '#c9f2fb'], floor: ['#7ed36a', '#72c85f'], c: [WHITE, '#3f7fe0', '#ff8a3c'], far: ['#a6e3b2', '#7fd092'], haze: '#8fdcb0' },
      { air: ['#4aa7ee', '#ffe9b8'], floor: ['#8fd45e', '#83c953'], c: [WHITE, '#3f7fe0', '#ff8a3c'], far: ['#c3e59a', '#9ad27a'], haze: '#d6ea8c' },
      { air: ['#ff9a86', '#ffe2ae'], floor: ['#8ccb68', '#80c05d'], c: [WHITE, '#3f7fe0', '#ff8a3c'], far: ['#ffb7a6', '#e8a0b4'], haze: '#ffd98c', sun: ['#ffc98a', 2.7] },
      { air: ['#5a7fe8', '#ffc3d3'], floor: ['#68c47e', '#5db873'], c: [WHITE, '#3f7fe0', '#ff8a3c'], far: ['#b3b4ee', '#86c3a6'], haze: '#8fc4cf', sun: ['#ffd9c0', 2.5] }] },
  ];
  const placeOf = (i) => PLACES[Math.floor(i / 8) % PLACES.length], lookOf = (i) => placeOf(i).looks[Math.floor((i % 8) / 2)];

  // A pattern that is repeated over a wall or a floor. size: how many bottles wide one piece of it is.
  function pattern(w, h, size, paint) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.lineJoin = g.lineCap = 'round'; paint(g, w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; t.repeat.set(1 / size, 1 / (size * h / w)); return t; }
  // A big flat piece with a pattern on it, that starts to repeat at 0, 0.
  function sheetOf(x0, x1, a0, a1, map, lying, z, shadeTo = 1) {
    const g = new T.BufferGeometry(), n = 6, p = [], u = [], c = [], i = [], N = []; for (let k = 0; k <= n; k++) { const a = lerp(a0, a1, k / n), s = lerp(1, shadeTo, k / n); for (const x of [x0, x1]) { if (lying) p.push(x, z, a); else p.push(x, a, z); u.push(x, a); c.push(s, s, s); N.push(0, lying ? 1 : 0, lying ? 0 : 1); } if (k) { const q = k * 2; if (lying) i.push(q - 2, q, q + 1, q - 2, q + 1, q - 1); else i.push(q - 2, q - 1, q + 1, q - 2, q + 1, q); } }
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(i); const m = new T.Mesh(g, new T.MeshLambertMaterial({ map, vertexColors: true })); m.receiveShadow = true; m.frustumCulled = false; return m;
  }

  // The view from a window.
  const VIEW = (l) => (g, w, h) => { const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, l[0]); f.addColorStop(1, l[1]); g.fillStyle = f; g.fillRect(-2, -2, w + 4, h + 4); g.fillStyle = 'rgba(255,255,255,.85)'; for (const [x, y, s] of [[0.25, 0.25, 1], [0.7, 0.16, 0.7]]) for (const [dx, r] of [[-0.09, 0.05], [0, 0.08], [0.09, 0.055]]) disc(g, w * (x + dx * s), h * y, h * r * s * 1.2, 'rgba(255,255,255,.9)'); g.fillStyle = '#8fd694'; g.beginPath(); g.moveTo(-5, h); g.quadraticCurveTo(w * 0.25, h * 0.5, w * 0.62, h * 0.78); g.quadraticCurveTo(w * 0.85, h * 0.6, w + 5, h * 0.72); g.lineTo(w + 5, h + 5); g.lineTo(-5, h + 5); g.fill(); disc(g, w * 0.78, h * 0.62, h * 0.15, '#5cbf74'); disc(g, w * 0.7, h * 0.7, h * 0.12, '#66cb7d'); g.fillStyle = '#8a5a3a'; g.fillRect(w * 0.755, h * 0.7, w * 0.02, h * 0.2); };
  const DAY = ['#6cc5f5', '#d8f5ff'], EVE = ['#ff9d6c', '#ffe2a0'];
  function windowOn(b, x, y, w, h, view, cloth) {
    const z = WALL; b.shine.flat([[x - w / 2, y, z + 0.03], [x + w / 2, y, z + 0.03], [x + w / 2, y + h, z + 0.03], [x - w / 2, y + h, z + 0.03]], [0, 0, 1, 1], [1, 1, 1]); G.views.push([x - w / 2, x + w / 2, y, y + h, z + 0.045, view]);
    for (const [x0, x1, y0, y1] of [[x - w / 2 - 0.16, x + w / 2 + 0.16, y + h, y + h + 0.2], [x - w / 2 - 0.16, x - w / 2 + 0.04, y, y + h + 0.1], [x + w / 2 - 0.04, x + w / 2 + 0.16, y, y + h + 0.1], [x - 0.05, x + 0.05, y, y + h], [x - w / 2, x + w / 2, y + h * 0.56, y + h * 0.56 + 0.1]]) b.box(x0, x1, y0, y1, z, z + 0.14, WHITE, 0.03, { lo: 1 }); b.box(x - w / 2 - 0.3, x + w / 2 + 0.3, y - 0.18, y + 0.02, z, z + 0.42, WHITE, 0.05);
    if (cloth) { b.rod([x - w / 2 - 0.7, y + h + 0.45, z + 0.3], [x + w / 2 + 0.7, y + h + 0.45, z + 0.3], 0.05, WOOD2); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.box(x + s * (w / 2 + 0.38 - i * 0.2) - 0.13, x + s * (w / 2 + 0.38 - i * 0.2) + 0.13, y - 0.35 + (i % 2) * 0.04, y + h + 0.45, z + 0.16 + (i % 2) * 0.08, z + 0.36 + (i % 2) * 0.08, cloth, 0.09, { lo: 0.9 }); }
  }
  const framed = (b, x, y, w, h, name, paint, col = WOOD3) => { b.box(x - w / 2 - 0.1, x + w / 2 + 0.1, y - 0.1, y + h + 0.1, WALL, WALL + 0.12, col, 0.03, { lo: 1 }); b.pic(name, x - w / 2, x + w / 2, y, y + h, WALL + 0.125, 150, paint); };
  const poster = (b, x, y, w, h, name, paint) => b.pic(name, x - w / 2, x + w / 2, y, y + h, WALL + 0.02, 160, paint);
  const clock = (b, x, y) => { b.at(x, y, WALL + 0.02, () => b.cyl(0, 0, 0.16, 0, 0.78, RED, { seg: 28, lo: 1 }), 0, 0, Math.PI / 2); b.pic('clock', x - 0.5, x + 0.5, y - 0.5, y + 0.5, WALL + 0.19, 100, (g, w) => { paper(g, w, w, WHITE); for (let i = 0; i < 12; i++) disc(g, w / 2 + Math.cos(i * TAU / 12) * w * 0.4, w / 2 + Math.sin(i * TAU / 12) * w * 0.4, w * 0.025, INK); g.strokeStyle = INK; g.lineWidth = w * 0.06; g.beginPath(); g.moveTo(w / 2, w * 0.24); g.lineTo(w / 2, w / 2); g.lineTo(w * 0.68, w * 0.6); g.stroke(); }); };
  // Pictures for the walls.
  const ART = {
    fruit: (g, w, h) => { paper(g, w, h, '#ffe9c7'); disc(g, w * 0.38, h * 0.55, h * 0.22, RED); disc(g, w * 0.64, h * 0.6, h * 0.2, ORANGE); g.fillStyle = '#58b368'; g.beginPath(); g.ellipse(w * 0.47, h * 0.28, w * 0.11, h * 0.05, -0.5, 0, 7); g.fill(); },
    hills: (g, w, h) => VIEW(EVE)(g, w, h),
    fish: (g, w, h) => { paper(g, w, h, '#bfe9f5'); g.fillStyle = ORANGE; g.beginPath(); g.ellipse(w * 0.46, h * 0.5, w * 0.26, h * 0.2, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(w * 0.68, h * 0.5); g.lineTo(w * 0.88, h * 0.3); g.lineTo(w * 0.88, h * 0.7); g.fill(); disc(g, w * 0.32, h * 0.45, h * 0.035, INK); g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.moveTo(w * 0.47, h * 0.33); g.lineTo(w * 0.47, h * 0.67); g.stroke(); },
    dots: (g, w, h) => { paper(g, w, h, '#fff6e6'); disc(g, w * 0.35, h * 0.38, h * 0.24, '#2f7fc4'); disc(g, w * 0.62, h * 0.6, h * 0.27, 'rgba(255,120,90,.9)'); disc(g, w * 0.66, h * 0.27, h * 0.1, YELLOW); },
    rocket: (g, w, h) => { paper(g, w, h, '#2c2f6b'); for (let i = 0; i < 30; i++) disc(g, (i * 71) % w, (i * 113) % h, 1.5, '#fff'); g.save(); g.translate(w / 2, h * 0.48); g.rotate(0.35); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, 0, w * 0.13, h * 0.24, 0, 0, 7); g.fill(); g.fillStyle = RED; g.beginPath(); g.moveTo(-w * 0.12, h * 0.08); g.lineTo(-w * 0.24, h * 0.26); g.lineTo(w * 0.24, h * 0.26); g.lineTo(w * 0.12, h * 0.08); g.fill(); disc(g, 0, -h * 0.06, w * 0.055, BLUE); g.fillStyle = YELLOW; g.beginPath(); g.moveTo(-w * 0.07, h * 0.27); g.lineTo(0, h * 0.42); g.lineTo(w * 0.07, h * 0.27); g.fill(); g.restore(); },
    dino: (g, w, h) => { paper(g, w, h, '#fff0b8'); g.fillStyle = '#4fbf77'; g.beginPath(); g.ellipse(w * 0.5, h * 0.64, w * 0.26, h * 0.16, 0, 0, 7); g.fill(); g.lineWidth = w * 0.13; g.strokeStyle = '#4fbf77'; g.beginPath(); g.moveTo(w * 0.66, h * 0.58); g.quadraticCurveTo(w * 0.8, h * 0.45, w * 0.74, h * 0.28); g.stroke(); g.beginPath(); g.moveTo(w * 0.3, h * 0.66); g.lineTo(w * 0.1, h * 0.76); g.lineWidth = w * 0.07; g.stroke(); disc(g, w * 0.77, h * 0.25, w * 0.09, '#4fbf77'); disc(g, w * 0.79, h * 0.23, w * 0.02, INK); g.fillStyle = '#4fbf77'; g.fillRect(w * 0.34, h * 0.68, w * 0.09, h * 0.2); g.fillRect(w * 0.56, h * 0.68, w * 0.09, h * 0.2); for (let i = 0; i < 4; i++) star(g, w * (0.32 + i * 0.1), h * (0.5 - (i % 2) * 0.02), w * 0.05, ORANGE, 3); },
    abc: (g, w, h) => { paper(g, w, h, '#fffaf0'); ['A', 'B', 'C', '1', '2', '3'].forEach((t, i) => big(g, t, w * (0.22 + (i % 3) * 0.28), h * (0.3 + Math.floor(i / 3) * 0.42), h * 0.34, TOYS[i])); },
    world: (g, w, h) => { paper(g, w, h, '#8fd4f5'); g.fillStyle = '#6cc07a'; for (const [x, y, a, c] of [[0.24, 0.36, 0.13, 0.16], [0.32, 0.7, 0.07, 0.17], [0.53, 0.32, 0.09, 0.12], [0.55, 0.62, 0.08, 0.18], [0.74, 0.34, 0.16, 0.16], [0.85, 0.74, 0.07, 0.08]]) { g.beginPath(); g.ellipse(w * x, h * y, w * a, h * c, 0.2, 0, 7); g.fill(); } },
    frog: (g, w, h) => { paper(g, w, h, '#ffd6e4'); g.fillStyle = '#5cc978'; g.beginPath(); g.ellipse(w / 2, h * 0.58, w * 0.32, h * 0.25, 0, 0, 7); g.fill(); for (const x of [0.32, 0.68]) { disc(g, w * x, h * 0.33, w * 0.12, '#5cc978'); disc(g, w * x, h * 0.32, w * 0.075, '#fff'); disc(g, w * x, h * 0.33, w * 0.035, INK); } g.strokeStyle = INK; g.lineWidth = w * 0.025; g.beginPath(); g.arc(w / 2, h * 0.52, w * 0.17, 0.3, 2.84); g.stroke(); },
  };
  const BOARD = (n) => (g, w, h) => { paper(g, w, h, '#2f6b57'); g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 18; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(w * 0.1 * i, h * 0.9); g.lineTo(w * 0.1 * i + w * 0.3, h * 0.1); g.stroke(); } const t = ['1 + 1 = 2', 'NO FLIPPING!', 'BOTTLE = 1', 'A B C D E F'][n % 4]; big(g, t, w / 2, h * 0.32, h * 0.23, '#f5fff9'); g.strokeStyle = '#f5fff9'; g.lineWidth = 5; g.beginPath(); g.moveTo(w * 0.12, h * 0.78); g.quadraticCurveTo(w * 0.32, h * 0.38, w * 0.5, h * 0.78); g.stroke(); g.setLineDash([3, 14]); g.beginPath(); g.moveTo(w * 0.5, h * 0.78); g.quadraticCurveTo(w * 0.68, h * 0.45, w * 0.86, h * 0.78); g.stroke(); g.setLineDash([]); };

  // What hangs on the walls of every place: a list of pieces [how wide, what draws it at x].
  const DECOR = [
    [ // Kitchen.
      [4.6, (b, x, o) => windowOn(b, x, 5.3, 3, 3.1, 'day', some(o, ['#ff8a6b', '#fff3d6', '#7cc9bb']))],
      [5.2, (b, x, o) => { const c = o.c[0]; b.box(x - 2.2, x + 2.2, 7.4, 10.4, WALL, WALL + 0.75, c, 0.06, { lo: 0.86 }); for (let i = 0; i < 3; i++) { b.box(x - 2.12 + i * 1.44, x - 0.75 + i * 1.44, 7.5, 10.3, WALL + 0.7, WALL + 0.82, c, 0.04, { lo: 0.95 }); b.box(x - 1.9 + i * 1.44, x - 0.97 + i * 1.44, 7.75, 10.05, WALL + 0.76, WALL + 0.84, c, 0.03, { lo: 0.82 }); knob(b, x - 0.95 + i * 1.44, 7.75, WALL + 0.88, 0.07); } }],
      [4, (b, x, o) => { b.rod([x - 1.5, 7.5, WALL + 0.2], [x + 1.5, 7.5, WALL + 0.2], 0.05, STEEL); for (let i = 0; i < 4; i++) { const X = x - 1.1 + i * 0.73, c = [RED, WOOD, TEAL, IRON][i]; b.rod([X, 7.45, WALL + 0.25], [X, 6.4, WALL + 0.25], 0.045, c); if (i % 2) b.box(X - 0.2, X + 0.2, 5.8, 6.45, WALL + 0.2, WALL + 0.28, c, 0.04); else b.ball(X, 6.2, WALL + 0.25, 0.26, c, { sz: 0.35, seg: 10 }); } }],
      [3, (b, x) => clock(b, x, 7.6)], [3.6, (b, x) => framed(b, x, 6, 2, 1.6, 'fruit', ART.fruit)],
    ],
    [ // Living room.
      [4.8, (b, x, o) => windowOn(b, x, 5, 3, 3.5, 'eve', some(o, ['#fff3d6', o.c[1], '#ffd58a']))],
      [4, (b, x) => framed(b, x, 6.2, 2.6, 1.9, 'hills', ART.hills, '#e8b54a')], [3.4, (b, x) => framed(b, x, 6, 1.7, 2.1, 'dots', ART.dots, INK)], [3.6, (b, x) => framed(b, x, 6.5, 2.1, 1.6, 'fish', ART.fish, WHITE)],
      [3.4, (b, x) => { framed(b, x - 0.75, 7.2, 1.05, 1.05, 'frog', ART.frog, WHITE); framed(b, x + 0.75, 6.4, 1.05, 1.4, 'dino', ART.dino, WOOD2); framed(b, x - 0.75, 5.7, 1.05, 1.05, 'fruit', ART.fruit, INK); }],
      [3, (b, x) => { b.cyl(x, 0, 0.14, -1.9, 0.55, INK); b.rod([x, 0.1, -1.9], [x, 5.3, -1.9], 0.05, INK); b.turn(x, 4.7, -1.9, [[0.95, 0], [0.62, 1.2], [0.55, 1.2]], '#ffe2a8', { seg: 20, lo: 1 }); b.shine.ball(x, 4.85, -1.9, 0.26, '#fffbe0'); }],
    ],
    [ // Kid's room.
      [4.6, (b, x, o) => windowOn(b, x, 5.3, 3, 3, 'day', some(o, [YELLOW, PINK, '#7fe0b0']))],
      [3, (b, x) => poster(b, x, 5.8, 1.9, 2.6, 'rocket', ART.rocket)], [3, (b, x) => poster(b, x, 5.8, 2.1, 2.3, 'dino', ART.dino)], [3.4, (b, x) => framed(b, x, 6.2, 2.2, 1.6, 'abc', ART.abc, YELLOW)], [3, (b, x) => framed(b, x, 6, 1.7, 1.7, 'frog', ART.frog, WHITE)],
      [5.4, (b, x) => { const at = (k) => [x - 2.4 + k * 4.8, 9.2 - Math.sin(k * Math.PI) * 0.8]; for (let i = 0; i < 8; i++) { const [ax, ay] = at(i / 8), [cx, cy] = at((i + 1) / 8); b.rod([ax, ay, WALL + 0.12], [cx, cy, WALL + 0.12], 0.02, WHITE, { seg: 4 }); const mx = (ax + cx) / 2, my = (ay + cy) / 2; b.solid.flat([[mx - 0.25, my, WALL + 0.13], [mx, my - 0.6, WALL + 0.13], [mx, my - 0.6, WALL + 0.13], [mx + 0.25, my, WALL + 0.13]], [0, 0, 1, 1], rgb(TOYS[i % 8])); } }],
    ],
    [ // School.
      [7, (b, x, o) => { b.box(x - 3, x + 3, 5.2, 8.5, WALL, WALL + 0.12, WOOD, 0.04, { lo: 1 }); b.pic('board' + o.at % 4, x - 2.85, x + 2.85, 5.35, 8.35, WALL + 0.125, 360, BOARD(o.at)); b.box(x - 2.8, x + 2.8, 5.1, 5.2, WALL, WALL + 0.35, WOOD2, 0.03); b.box(x - 0.4, x - 0.15, 5.2, 5.27, WALL + 0.15, WALL + 0.22, WHITE, 0.02); b.box(x + 0.9, x + 1.4, 5.2, 5.35, WALL + 0.1, WALL + 0.28, BLUE, 0.03); }],
      [4.4, (b, x) => windowOn(b, x, 5.3, 3.1, 3.4, 'day')], [3, (b, x) => clock(b, x, 7.8)], [4, (b, x) => poster(b, x, 5.8, 3, 2, 'world', ART.world)], [3.4, (b, x) => poster(b, x, 5.9, 2.2, 1.9, 'abc', ART.abc)], [3, (b, x) => poster(b, x, 5.9, 1.6, 2.1, 'rocket', ART.rocket)],
    ],
  ];

  // Builds the place round a level: walls, floor, what hangs on the wall and what lies on the floor.
  function room(grp, b, L, i) {
    const P = placeOf(i), l = lookOf(i), x0 = -16, x1 = L.far + 30, o = { rnd: dice(i + 11), c: l.c, at: i }; G.views = [];
    const add = (m) => { grp.add(m); return m; };
    if (P.out) { garden(add, b, L, l, o, x0, x1); return; }
    const k = Math.floor(i / 8) % 5;
    const plain = (c) => pattern(8, 8, 4, (g, w) => paper(g, w, w, c));
    add(sheetOf(x0, x1, 0, 40, plain(l.wall), false, WALL)); add(sheetOf(x0, x1, WALL, 14, plain(l.floor[1]), true, 0)); b.box(x0, x1, 0, 0.3, WALL, WALL + 0.08, mix(l.floor[1], '#5a5f8a', 0.35), 0.02, { lo: 0.9 });
  }

  // The garden: grass, a fence, hills and a sky behind it.
  function garden(add, b, L, l, o, x0, x1) {
    add(sheetOf(x0 - 20, x1 + 40, -16, 12, pattern(256, 256, 8, (g, w) => { paper(g, w, w, l.floor[0]); g.fillStyle = l.floor[1]; g.fillRect(0, 0, w / 2, w); const r = dice(4); g.lineWidth = 2; for (let n = 0; n < 420; n++) { const x = r() * w, y = r() * w; g.strokeStyle = r() < 0.5 ? 'rgba(255,255,190,.22)' : 'rgba(20,90,30,.16)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 5, y - 6); g.stroke(); } }), true, 0));
    const sky = new T.Mesh(new T.PlaneGeometry(260, 90), new T.MeshBasicMaterial({ map: pattern(8, 256, 1, (g, w, h) => { const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0.44, l.air[0]); f.addColorStop(0.68, l.air[1]); g.fillStyle = f; g.fillRect(0, 0, w, h); }), depthWrite: false })); sky.material.map.repeat.set(1, 1); sky.position.set(L.far / 2, 14, -46); sky.renderOrder = -5; sky.frustumCulled = false; add(sky);
    // Hills and trees far away, clouds that drift. Whatever is far off takes on the colour of the hills, so that the bottle stands out in front of it.
    for (let i = 0; i < 11; i++) { const R = 9 + o.rnd() * 5; b.shine.ball(-34 + i * 11 + o.rnd() * 5, (i % 2 ? -1.4 : 0.2) + o.rnd() * 1.6 - R * 0.62, -34 + (i % 2) * 5, R, l.far[i % 2], { sz: 0.3, sy: 0.62, seg: 18, lo: 1 }); }
    for (let x = x0; x < x1 + 10; x += 3 + o.rnd() * 4.6) { const z = -8 - o.rnd() * 7, s = 0.66 + o.rnd() * 0.42, far = (c) => mix(c, l.haze, 0.3 - (z + 8) * 0.045), c = far(some(o, ['#5cbb6c', '#74cc72', '#52b071', '#8ad67a'])); b.cyl(x, 0, 2.2 * s, z, 0.2 * s, far('#9a6a48'), { seg: 7 }); if (o.rnd() < 0.3) for (let k = 0; k < 3; k++) b.turn(x, (1.3 + k * 1.05) * s, z, [[(1.35 - k * 0.33) * s, 0], [0, 1.7 * s]], far('#46a869'), { seg: 9, lo: 0.8 }); else for (let k = 0; k < 4; k++) b.ball(x + Math.cos(k * 2.1) * 0.62 * s, (2.7 + (k % 3) * 0.65) * s, z + Math.sin(k * 2.1) * 0.5 * s, (1.05 - k * 0.09) * s, c, { seg: 9, rings: 6, lo: 0.8 }); }
    // The fence, with bushes and flowers at its foot.
    const F = WALL - 0.5; for (let x = x0; x < x1; x += 0.62) { b.box(x, x + 0.46, 0.12, 2.6, F, F + 0.12, WHITE, 0.04, { lo: 0.82 }); b.box(x + 0.09, x + 0.37, 2.52, 2.78, F, F + 0.12, WHITE, 0.1, { lo: 1 }); } for (const y of [0.6, 1.9]) b.box(x0, x1, y, y + 0.26, F - 0.1, F + 0.02, '#e6ddd0', 0.02);
    for (let x = x0; x < x1; x += 1.6 + o.rnd() * 3.5) { const c = some(o, ['#4db767', '#5fca72', '#43a75d']); for (let k = 0; k < 3; k++) b.ball(x + k * 0.55, 0.42 + (k % 2) * 0.2, F + 0.45, 0.62 - (k % 2) * 0.08, c, { seg: 9, rings: 6, lo: 0.72 }); if (o.rnd() < 0.6) { const f = some(o, [PINK, YELLOW, '#fff', RED, PURPLE]); for (let k = 0; k < 5; k++) b.ball(x - 0.2 + k * 0.38, 0.62 + ((k * 7) % 5) * 0.14, F + 1.02, 0.1, f, { seg: 7, rings: 5 }); } }
    for (let x = -4 + o.rnd() * 3; x < L.far + 6; x += 2 + o.rnd() * 4) { const z = 2.4 + o.rnd() * 3.4; if (L.pools.some(([a, c]) => x > a - 1 && x < c + 1)) continue; const f = some(o, [PINK, YELLOW, '#fff', RED]); for (let k = 0; k < 3; k++) { const X = x + Math.cos(k * 2.2) * 0.4, Z = z + Math.sin(k * 2.2) * 0.3, h = 0.4 + k * 0.1; b.rod([X, 0, Z], [X, h, Z], 0.025, '#3f9c55', { seg: 4 }); b.ball(X, h, Z, 0.13, f, { seg: 7, rings: 5, sy: 0.6 }); b.ball(X, h + 0.05, Z, 0.06, f === YELLOW ? ORANGE : YELLOW, { seg: 6, rings: 4 }); } }
    G.clouds = []; for (let i = 0; i < 10; i++) { const c = new Pile(); for (const [dx, dy, r] of [[-1.7, 0, 1], [-0.5, 0.5, 1.4], [0.9, 0.35, 1.2], [2, -0.05, 0.85]]) c.ball(dx, dy, 0, r, '#ffffff', { seg: 10, rings: 7, sz: 0.5, lo: 0.9 }); const m = c.mesh(G.m.shine); m.position.set(-14 + i * 9 + o.rnd() * 5, i % 2 ? 1.6 + o.rnd() * 1.4 : 6 + o.rnd() * 4, -41); m.scale.setScalar(1.1 + o.rnd() * 0.7); m.frustumCulled = false; add(m); G.clouds.push(m); }
    for (const [a, c] of L.pools) pool(add, b, a, c);
  }

  // A pool in the lawn.
  function pool(add, b, x0, x1) {
    const z0 = -2.2, z1 = 4.6; for (const [a, c, d, e] of [[x0 - 0.45, x1 + 0.45, z0 - 0.45, z0], [x0 - 0.45, x1 + 0.45, z1, z1 + 0.45], [x0 - 0.45, x0, z0, z1], [x1, x1 + 0.45, z0, z1]]) b.box(a, c, 0, 0.16, d, e, '#fff6e6', 0.05, { lo: 0.9 });
    const m = sheetOf(x0, x1, z0, z1, G.tex.water, true, 0.05); m.material = new T.MeshBasicMaterial({ map: G.tex.water }); m.receiveShadow = false; add(m); b.ladder = 1; for (const z of [2.6, 3.4]) { b.rod([x0 - 0.3, 0.1, z], [x0 - 0.1, 1.1, z], 0.06, STEEL); b.rod([x0 - 0.1, 1.1, z], [x0 + 0.35, 1.05, z], 0.06, STEEL); b.rod([x0 + 0.35, 1.05, z], [x0 + 0.4, 0, z], 0.06, STEEL); }
  }

  /* ---------- The bottles ----------
     need: how many bottle caps you have to have found to use it. shape: its outline from the foot up, [how far from the middle, how high].
     shell: colour of the bottle and how much of it you see. wet: colour of what is in it, of the top of that, and how full it is.
     lid: what is on top. label: from, to, and its picture. */
  const OUTLINE = {
    pet: [[0, 0.018], [0.11, 0], [0.152, 0.012], [0.17, 0.05], [0.17, 0.25], [0.16, 0.28], [0.16, 0.56], [0.17, 0.59], [0.166, 0.65], [0.142, 0.725], [0.098, 0.8], [0.066, 0.84], [0.058, 0.865], [0.058, 0.9]],
    milk: [[0, 0.015], [0.13, 0], [0.165, 0.014], [0.178, 0.05], [0.178, 0.5], [0.162, 0.58], [0.112, 0.7], [0.086, 0.78], [0.08, 0.86], [0.094, 0.885], [0.094, 0.925]],
    squeeze: [[0, 0.012], [0.14, 0], [0.165, 0.014], [0.172, 0.05], [0.16, 0.3], [0.172, 0.52], [0.158, 0.62], [0.115, 0.69], [0.1, 0.7], [0.1, 0.72]],
    sport: [[0, 0.015], [0.12, 0], [0.158, 0.014], [0.17, 0.05], [0.17, 0.24], [0.142, 0.33], [0.142, 0.43], [0.17, 0.52], [0.17, 0.7], [0.15, 0.76], [0.132, 0.78], [0.132, 0.8]],
    soap: [[0, 0.012], [0.15, 0], [0.176, 0.014], [0.182, 0.05], [0.168, 0.6], [0.14, 0.68], [0.08, 0.73], [0.06, 0.76], [0.06, 0.79]],
    flask: [[0, 0.015], [0.1, 0], [0.16, 0.03], [0.225, 0.13], [0.242, 0.25], [0.222, 0.37], [0.16, 0.48], [0.09, 0.56], [0.07, 0.62], [0.07, 0.83], [0.092, 0.85], [0.092, 0.885]],
    lamp: [[0.12, 0.25], [0.165, 0.36], [0.17, 0.48], [0.15, 0.66], [0.11, 0.82], [0.1, 0.85]],
  };
  const screw = (c, y = 0.885, r = 0.074) => (p) => { p.turn(0, 0, 0, [[r + 0.008, y - 0.03], [r + 0.012, y - 0.02], [r + 0.008, y - 0.008]], c, { seg: 18, lo: 0.8 }); p.turn(0, 0, 0, [[r - 0.004, y], [r, y + 0.01], [r, 0.98], [r - 0.012, 1], [0, 1]], c, { seg: 18, lo: 0.85 }); };
  const NAME = (bg, fg, text, extra) => (g, w, h) => { paper(g, w, h, bg); for (const x of [0.25, 0.75]) { if (extra) { g.save(); g.translate(w * x, 0); extra(g, w / 2, h); g.restore(); } big(g, text, w * x, h * 0.53, Math.min(h * 0.62, w * 0.5 / text.length), fg); } };
  const BOTTLES = [
    { name: 'WATER', need: 0, shape: 'pet', shell: ['#bfe9ff', 0.16], wet: ['#3fb0f2', '#b4e8ff', 0.5], lid: screw('#2f73e0'), label: [0.3, 0.54, NAME('#ffffff', '#2f73e0', 'JURTU', (g, w, h) => { g.fillStyle = '#7fd0ff'; g.fillRect(-w / 2, h * 0.84, w, h * 0.16); g.fillRect(-w / 2, 0, w, h * 0.1); })] },
    { name: 'FIZZ', need: 5, shape: 'pet', shell: ['#ffd9c4', 0.12], wet: ['#5a2415', '#d99a63', 0.62], fizz: true, lid: screw('#e8323c'), label: [0.3, 0.54, NAME('#e8323c', '#ffffff', 'FIZZ', (g, w, h) => { g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = h * 0.07; g.beginPath(); g.moveTo(-w / 2, h * 0.92); g.quadraticCurveTo(0, h * 0.7, w / 2, h * 0.92); g.stroke(); })] },
    { name: 'ORANGE', need: 12, shape: 'milk', shell: ['#fff3da', 0.14], wet: ['#ff9d1c', '#ffd584', 0.66], lid: screw('#3fae5a', 0.905, 0.1), label: [0.14, 0.42, (g, w, h) => { paper(g, w, h, '#fff4d8'); for (const x of [0.25, 0.75]) { disc(g, w * x, h * 0.5, h * 0.36, '#ff9d1c'); disc(g, w * x, h * 0.5, h * 0.29, '#ffd08a'); g.strokeStyle = '#ff9d1c'; g.lineWidth = h * 0.045; for (let i = 0; i < 4; i++) { const a = i * TAU / 8; g.beginPath(); g.moveTo(w * x - Math.cos(a) * h * 0.29, h * 0.5 - Math.sin(a) * h * 0.29); g.lineTo(w * x + Math.cos(a) * h * 0.29, h * 0.5 + Math.sin(a) * h * 0.29); g.stroke(); } } }] },
    { name: 'MILK', need: 20, shape: 'milk', shell: ['#e6f3ff', 0.2], wet: ['#fbfaf3', '#ffffff', 0.86], lid: screw('#5b9cf5', 0.905, 0.1), label: [0.1, 0.46, (g, w, h) => { paper(g, w, h, '#fbfaf3'); g.fillStyle = '#34344a'; for (const [x, y, a, b] of [[0.08, 0.3, 0.05, 0.2], [0.22, 0.75, 0.06, 0.16], [0.37, 0.25, 0.04, 0.17], [0.52, 0.7, 0.05, 0.2], [0.68, 0.25, 0.06, 0.16], [0.86, 0.66, 0.05, 0.2], [0.97, 0.3, 0.03, 0.14]]) { g.beginPath(); g.ellipse(w * x, h * y, w * a, h * b, 0.4, 0, 7); g.fill(); } }] },
    { name: 'KETCHUP', need: 30, shape: 'squeeze', shell: ['#e8322a', 1], lid: (p) => p.turn(0, 0, 0, [[0.108, 0.7], [0.112, 0.74], [0.09, 0.8], [0.04, 0.93], [0.034, 0.99], [0.02, 1], [0, 1]], '#ffffff', { seg: 18, lo: 0.85 }), label: [0.17, 0.46, NAME('#fff6e6', '#e8322a', 'KETCHUP', (g, w, h) => { g.fillStyle = '#46b058'; g.fillRect(-w / 2, 0, w, h * 0.1); g.fillRect(-w / 2, h * 0.9, w, h * 0.1); })] },
    { name: 'SPORTS', need: 40, shape: 'sport', shell: ['#e9ffd0', 0.16], wet: ['#8fe01f', '#dcff9a', 0.62], lid: (p) => { p.turn(0, 0, 0, [[0.15, 0.775], [0.156, 0.79], [0.156, 0.855], [0.13, 0.885], [0.05, 0.905]], '#2f3350', { seg: 20, lo: 0.85 }); p.turn(0, 0, 0, [[0.05, 0.9], [0.05, 0.94], [0.062, 0.95], [0.062, 0.985], [0.045, 1], [0, 1]], '#ff8a3c', { seg: 14 }); }, label: [0.52, 0.7, NAME('#2f3350', '#b8ff3d', 'ZOOM')] },
    { name: 'SOAP', need: 52, shape: 'soap', shell: ['#a8f5dc', 0.35], wet: ['#35cba0', '#c9fff0', 0.68], fizz: true, lid: (p) => { p.turn(0, 0, 0, [[0.084, 0.77], [0.088, 0.785], [0.088, 0.85], [0.074, 0.865], [0.026, 0.87], [0.026, 0.93]], '#ffffff', { seg: 16, lo: 0.85 }); p.box(-0.19, 0.075, 0.925, 1, -0.05, 0.05, '#ffffff', 0.025); p.box(-0.19, -0.145, 0.885, 0.94, -0.032, 0.032, '#ffffff', 0.015); }, label: [0.14, 0.5, (g, w, h) => { paper(g, w, h, '#ffffff'); for (const x of [0.25, 0.75]) { for (const [dx, y, r] of [[-0.05, 0.42, 0.24], [0.06, 0.62, 0.17], [0.07, 0.27, 0.11], [-0.075, 0.76, 0.1]]) { disc(g, w * (x + dx), h * y, h * r, '#9be8ff'); disc(g, w * (x + dx) - h * r * 0.35, h * (y - r * 0.35), h * r * 0.25, '#ffffff'); } } }] },
    { name: 'SLIME', need: 65, shape: 'pet', shell: ['#d8ffb8', 0.14], wet: ['#5cd63a', '#c4ff9c', 0.74], thick: true, lid: screw('#8d4be8'), label: null, eyes: true },
    { name: 'GALAXY', need: 80, shape: 'pet', shell: ['#c8b6ff', 0.14], wet: ['#3b1f9c', '#d58cff', 0.8], look: 1, lid: screw('#ffcf33'), label: null },
    { name: 'POTION', need: 95, shape: 'flask', shell: ['#f0dcff', 0.18], wet: ['#c12fe6', '#ffb0fa', 0.62], fizz: true, lid: (p) => p.turn(0, 0, 0, [[0.066, 0.86], [0.078, 0.9], [0.088, 0.985], [0.075, 1], [0, 1]], '#c08a55', { seg: 14, lo: 0.8 }), label: [0.17, 0.35, (g, w, h) => { paper(g, w, h, '#f7e6c4'); for (const x of [0.25, 0.75]) star(g, w * x, h * 0.53, h * 0.4, '#8d2fc4'); }] },
    { name: 'LAVA', need: 110, shape: 'lamp', shell: ['#ffd7a8', 0.16], wet: ['#e0291c', '#ffd23f', 1], look: 2, lid: (p) => { p.turn(0, 0, 0, [[0, 0.004], [0.165, 0], [0.18, 0.02], [0.1, 0.15], [0.13, 0.27]], '#c9ced9', { seg: 20, lo: 0.7 }); p.turn(0, 0, 0, [[0.112, 0.82], [0.075, 0.985], [0.06, 1], [0, 1]], '#c9ced9', { seg: 18, lo: 0.85 }); }, label: null },
    { name: 'GOLD', need: 120, shape: 'pet', shell: ['#ffc21f', 1], gold: true, lid: screw('#fff0b0'), label: [0.3, 0.54, (g, w, h) => { paper(g, w, h, '#ffe48a'); for (const x of [0.13, 0.38, 0.63, 0.88]) star(g, w * x, h * 0.54, h * 0.36, '#e08a00'); }] },
  ];

  // How high the water stands in a tilted bottle, for 33 tilts from upright to upside down, so that there is always the same much of it.
  function waterLine(line, fill) {
    const rnd = dice(7), dots = [], wide = Math.max(...line.map((p) => p[0])), at = (y) => { for (let i = 1; i < line.length; i++) if (y <= line[i][1] && line[i][1] > line[i - 1][1]) return lerp(line[i - 1][0], line[i][0], (y - line[i - 1][1]) / (line[i][1] - line[i - 1][1])); return 0; };
    const y0 = line[0][1], y1 = line[line.length - 1][1]; for (let n = 0; n < 8000 && dots.length < 1100; n++) { const x = (rnd() * 2 - 1) * wide, z = (rnd() * 2 - 1) * wide, y = lerp(y0, y1, rnd()), r = at(y); if (x * x + z * z < r * r) dots.push([x, y]); }
    return Array.from({ length: 33 }, (_, k) => { const a = k / 32 * Math.PI, s = Math.sin(a), c = Math.cos(a), d = dots.map(([x, y]) => x * s + y * c).sort((p, q) => p - q); return d[Math.min(d.length - 1, Math.floor(fill * d.length))] + (fill === 1 ? 1 : 0); });
  }

  const VERT = 'varying vec3 vN, vP, vL; void main() { vN = normalMatrix * normal; vL = position; vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * p; }';
  // The bottle itself: see-through in the middle, more to see at its sides, with a window shining on it.
  const SHELL = 'uniform vec3 uC; uniform float uA, uGold; varying vec3 vN, vP, vL; void main() { vec3 n = normalize(vN), v = normalize(-vP), r = reflect(-v, n); float f = 1.0 - abs(dot(n, v)), d = max(dot(n, normalize(vec3(-0.45, 0.7, 0.55))), 0.0), s = smoothstep(0.86, 0.95, dot(r, normalize(vec3(-0.62, 0.5, 0.6)))) * 0.8 + smoothstep(0.93, 0.97, dot(r, normalize(vec3(0.75, 0.2, 0.62)))) * 0.45, rim = pow(f, 2.0); vec3 c = uC * (0.62 + 0.5 * d); c = mix(c, uC * uC * 0.55, rim * (uA > 0.9 ? 0.45 : 0.6)); c += uGold * (0.35 * smoothstep(0.2, 0.9, sin(r.y * 7.0 + r.x * 3.0)) * vec3(1.0, 0.85, 0.4)); gl_FragColor = vec4(c + s, clamp(uA + rim * 0.62 + s, 0.0, 1.0)); #include <colorspace_fragment>\n }'.replace('#include', '\n#include');
  // What is in it: cut off flat at the water line. The inside that you then look into is painted as the top of the water.
  const WATER = 'uniform vec3 uC, uTop, uN; uniform float uD, uT, uLook; varying vec3 vN, vP, vL; float rnd(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); } void main() { float k = dot(vL, uN) - uD; if (k > 0.0) discard; vec3 n = normalize(vN), c = uTop; if (gl_FrontFacing) { float d = max(dot(n, normalize(vec3(-0.45, 0.7, 0.55))), 0.0), f = 1.0 - abs(n.z); c = uC * (0.72 + 0.5 * d) + uTop * 0.18 * (1.0 - f); if (uLook > 0.5 && uLook < 1.5) { vec3 g = floor(vL * 34.0); float q = rnd(g); c += vec3(0.9, 0.35, 0.9) * 0.35 * smoothstep(0.1, 0.9, sin(vL.y * 9.0 + vL.x * 6.0 + uT * 0.6)); if (q > 0.93) c += vec3(1.0, 0.95, 0.8) * (0.5 + 0.5 * sin(uT * 3.0 + q * 90.0)); } if (uLook > 1.5) { float q = sin(vL.y * 15.0 - uT * 1.1) + sin(vL.y * 9.0 + uT * 0.8 + vL.x * 8.0) + sin(vL.x * 12.0 + uT * 0.5); c = mix(c * 1.1, uTop, smoothstep(0.7, 1.1, q)); } c = mix(c, uTop, smoothstep(-0.022, -0.008, k) * 0.85); } gl_FragColor = vec4(c, 1.0); #include <colorspace_fragment>\n }'.replace('#include', '\n#include');

  // Builds bottle number i: a group that stands with its foot at 0, 0. face(a): turns its label to the camera. tilt(a, slosh): turns the water, a: how the bottle leans, slosh: how the water does.
  function bottle(i) {
    const B = BOTTLES[i], g = new T.Group(), line = OUTLINE[B.shape], add = (m, order = 0, cast = false) => { m.frustumCulled = false; m.renderOrder = order; m.castShadow = cast; g.add(m); return m; }, clear = B.shell[1] < 1;
    const skin = new Pile(); skin.turn(0, 0, 0, line, '#ffffff', { seg: 26, lo: 1 }); const shell = add(skin.mesh(new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: SHELL, transparent: clear, depthWrite: !clear, uniforms: { uC: { value: new T.Color(B.shell[0]) }, uA: { value: B.shell[1] }, uGold: { value: B.gold ? 1 : 0 } } })), clear ? 4 : 0, true);
    const lid = new Pile(); B.lid(lid); if (B.eyes) for (const s of [-1, 1]) { lid.ball(s * 0.075, 0.5, 0.15, 0.062, '#ffffff', { seg: 12, sz: 0.55 }); lid.ball(s * 0.07, 0.49, 0.18, 0.03, INK, { seg: 8, rings: 6, sz: 0.5 }); } const front = [add(lid.mesh(new T.MeshLambertMaterial({ vertexColors: true })), 0, true)];
    if (B.label) { const [y0, y1, paint] = B.label, c = document.createElement('canvas'); c.width = 512; c.height = 128; const k = c.getContext('2d'); k.lineJoin = k.lineCap = 'round'; paint(k, 512, 128); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; const r = (y) => { for (let n = 1; n < line.length; n++) if (y <= line[n][1]) return lerp(line[n - 1][0], line[n][0], (y - line[n - 1][1]) / (line[n][1] - line[n - 1][1] || 1)); return 0.1; }, p = new Pile(), seg = 26, rows = 4; for (let a = 0; a <= rows; a++) for (let s = 0; s <= seg; s++) { const y = lerp(y0, y1, a / rows), w = -Math.PI * 1.5 + s / seg * TAU, q = r(y) + 0.005; p.corner(Math.sin(w) * q, y, Math.cos(w) * q, Math.sin(w), 0, Math.cos(w), [1, 1, 1], 1, s / seg, a / rows); if (a && s) { const n = p.p.length / 3 - 1, m = n - seg - 1; p.i.push(m - 1, m, n, m - 1, n, n - 1); } } front.push(add(p.mesh(new T.MeshLambertMaterial({ map: t }), true), 1, true)); }
    let wet = null, table = null; if (B.wet) { const w = new Pile(); w.turn(0, 0, 0, line.map(([r, y]) => [r * 0.93, lerp(y, 0.45, 0.02)]), '#ffffff', { seg: 22, lo: 1 }); table = waterLine(line, B.wet[2]); wet = add(w.mesh(new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: WATER, side: T.DoubleSide, uniforms: { uC: { value: new T.Color(B.wet[0]) }, uTop: { value: new T.Color(B.wet[1]) }, uN: { value: new T.Vector3(0, 1, 0) }, uD: { value: 0.4 }, uT: { value: 0 }, uLook: { value: B.look || 0 } } })), 0); }
    return { g, B, shell, face(a) { for (const m of front) m.rotation.y = a; }, tilt(a, slosh, t) { if (!wet) return; const u = wet.material.uniforms, w = slosh - a, k = Math.abs(((w + Math.PI) % TAU + TAU) % TAU - Math.PI) / Math.PI * 32, n = Math.min(31, Math.floor(k)); u.uN.value.set(-Math.sin(w), Math.cos(w), 0); u.uD.value = lerp(table[n], table[n + 1], k - n); u.uT.value = t; } };
  }

  /* ---------- The cat ---------- It sits behind the bottle, looks at it and then can't help itself. */
  const FURS = [['#ff9d3f', '#ffe8c8', '#e27a22'], ['#5a5f7d', '#eef0f6', '#454a66'], ['#f7efe2', '#ffffff', '#c98a55'], ['#3a3850', '#fff5e8', '#2b293d']];
  function makeCat(n) {
    const [c, d, e] = FURS[n % FURS.length], g = new T.Group(), part = (fn, x = 0, y = 0, z = 0, on = g) => { const p = new Pile(); fn(p); const m = p.mesh(G.m.solid); m.castShadow = true; m.frustumCulled = false; m.position.set(x, y, z); on.add(m); return m; };
    part((p) => { p.turn(0, 0, 0, [[0.3, 0], [0.5, 0.06], [0.55, 0.3], [0.45, 0.75], [0.3, 1.05], [0.2, 1.15]], c, { seg: 16, lo: 0.8, sz: 0.85 }); p.ball(0, 0.62, 0.17, 0.33, d, { sy: 1.25, sz: 0.8, lo: 0.95 }); for (const s of [-1, 1]) { p.ball(s * 0.34, 0.12, 0.3, 0.17, d, { sy: 0.65, sz: 1.35 }); for (const y of [0.45, 0.66]) p.ball(s * 0.44, y, -0.02, 0.1, e, { sy: 0.45, sz: 2.4, seg: 8, rings: 6 }); } });
    const head = part((p) => {
      p.ball(0, 0.3, 0, 0.42, c, { sy: 0.88, sz: 0.9, seg: 16, lo: 0.92 }); for (const s of [-1, 1]) { p.at(s * 0.25, 0.55, 0, () => { p.turn(0, 0, 0, [[0.17, 0], [0.1, 0.17], [0, 0.32]], c, { seg: 8, sz: 0.55, lo: 0.95 }); p.turn(0, 0.02, 0.05, [[0.1, 0], [0.05, 0.13], [0, 0.22]], '#ff9fb2', { seg: 6, sz: 0.5, lo: 1 }); }, 0, -s * 0.3); p.ball(s * 0.16, 0.36, 0.33, 0.1, '#ffffff', { sz: 0.5, seg: 10 }); p.ball(s * 0.155, 0.355, 0.375, 0.06, INK, { sz: 0.45, sy: 1.2, seg: 8, rings: 6 }); p.ball(s * 0.135, 0.385, 0.4, 0.02, '#ffffff', { seg: 6, rings: 4 }); p.ball(s * 0.08, 0.18, 0.35, 0.11, d, { sz: 0.7, sy: 0.75, seg: 10 }); for (const k of [0, 1]) p.rod([s * 0.14, 0.2 - k * 0.05, 0.4], [s * 0.5, 0.25 - k * 0.12, 0.34], 0.008, '#ffffff', { seg: 4 }); }
      p.ball(0, 0.25, 0.42, 0.045, '#ff7f96', { seg: 8, rings: 6, sy: 0.7 }); for (const x of [-0.12, 0, 0.12]) p.ball(x, 0.62, 0.12, 0.05, e, { sz: 2.6, sy: 0.6, seg: 6, rings: 5 });
    }, 0, 1.02, 0.08);
    const paw = part((p) => { p.rod([0, 0, 0], [0, -0.62, 0], 0.1, c, { r2: 0.11, seg: 10 }); p.ball(0, -0.68, 0.03, 0.14, d, { seg: 10 }); }, 0.22, 0.78, 0.22), tail = part((p) => { let a = [0, 0, 0]; for (let i = 0; i < 6; i++) { const k = (i + 1) / 6, q = [0.24 * i + 0.24, 0.05 + Math.pow(k, 2.2) * 0.75, 0]; p.rod(a, q, 0.09, i > 3 ? e : c, { seg: 8 }); p.ball(...q, 0.09, i > 3 ? e : c, { seg: 8, rings: 6 }); a = q; } }, 0.35, 0.12, -0.3);
    return { g, head, paw, tail };
  }

  /* ---------- The size of the picture ---------- W, H in the arcade's own points. It takes the shape of the room the site has for it.
     The camera stands straight in front of the wall and looks a bit down. across, high: how many bottles wide and high the picture is. far: how far away
     the camera is. pitch: how far it looks down. lead: how far in front of the bottle it looks. mid: how high it looks. up: from there to the top of the picture.
     b: how big the small buttons are, so that a finger can hit them on a small phone too. */
  const view = { W: 960, H: 540, tall: false, b: 40, across: 22, high: 12.6, far: 11, pitch: 0.237, lead: 1.3, mid: 4.1, up: 5.7 };
  function layout() {
    const box = (Arcade.room && Arcade.room()) || { w: innerWidth, h: innerHeight }, r = box.w / Math.max(1, box.h);
    if (r < 0.95) Object.assign(view, { tall: true, W: 540, H: Math.round(clamp(540 / r, 640, 1180)) }); else Object.assign(view, { tall: false, W: Math.round(clamp(540 * r, 720, 1260)), H: 540 });
    const high = Math.max(12.6, 7.1 * view.H / view.W); Object.assign(view, { high, across: high * view.W / view.H, far: high * 0.866, up: high * 0.451 });
    view.b = Arcade.touch ? Math.round(clamp(44 / Math.max(0.1, Math.min(box.w / view.W, box.h / view.H)), 40, 72)) : 40;
  }

  /* ---------- The 3D picture ---------- G: everything of three.js. It is made when the game is opened and given back when it is closed. */
  let G = null, lastQ = null; // lastQ: the picture quality the game was opened with (Arcade.gfx knows what helped here before).
  const spot = (n, paint) => { const c = document.createElement('canvas'); c.width = c.height = n; paint(c.getContext('2d'), n); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
  function setup() {
    if (lastQ === null) lastQ = Arcade.gfx ? Arcade.gfx.start('bottleflip', 2, -1) : 2;
    try { G = { r: new T.WebGLRenderer({ antialias: lastQ >= 0, powerPreference: 'high-performance' }) }; } catch (e) { failed = true; G = null; return; }
    const r = G.r; r.setPixelRatio(1); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
    G.q = lastQ; G.lag = 0; G.watch = 0; G.sheet = sheet(); G.views = []; G.clouds = []; G.built = -1; G.v = new T.Vector3();
    G.scene = new T.Scene(); G.cam = new T.PerspectiveCamera(30, 1, 2, 120); G.hemi = new T.HemisphereLight('#ffffff', '#dccbe0', 1.8); G.sun = new T.DirectionalLight('#fff0d2', 2.3); G.scene.add(G.hemi, G.sun, G.sun.target);
    const s = G.sun.shadow; G.sun.castShadow = true; s.mapSize.set(1024, 1024); s.bias = -0.0007; s.normalBias = 0.035; Object.assign(s.camera, { near: 1, far: 46 });
    // A soft shadow: dark in the middle, nothing at its edge.
    const dark = spot(64, (g) => { const im = g.createImageData(64, 64), f = (v) => ease(clamp(Math.min(v, 63 - v) / 24, 0, 1)); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) im.data.set([44, 30, 74, f(x) * f(y) * 72], (y * 64 + x) * 4); g.putImageData(im, 0, 0); });
    const round1 = spot(64, (g) => { const f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(34,22,64,.62)'); f.addColorStop(0.55, 'rgba(34,22,64,.42)'); f.addColorStop(1, 'rgba(34,22,64,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); });
    const water = pattern(256, 256, 4.5, (g, w) => { paper(g, w, w, '#38bdf0'); const rnd = dice(21), dots = Array.from({ length: 11 }, () => [rnd() * w, rnd() * w]); g.strokeStyle = 'rgba(255,255,255,.5)'; for (const [x, y] of dots) for (const ox of [-w, 0, w]) for (const oy of [-w, 0, w]) { g.lineWidth = 5; g.beginPath(); for (let i = 0; i <= 14; i++) { const a = i / 14 * TAU, q = 34 + 9 * Math.sin(a * 3 + x) + 5 * Math.sin(a * 2 + y); g[i ? 'lineTo' : 'moveTo'](x + ox + Math.cos(a) * q, y + oy + Math.sin(a) * q); } g.stroke(); } });
    const belt = pattern(64, 32, 1.1, (g, w, h) => { paper(g, w, h, '#33324c'); g.strokeStyle = '#ffd23f'; g.lineWidth = 5; g.beginPath(); g.moveTo(w * 0.4, h * 0.2); g.lineTo(w * 0.62, h * 0.5); g.lineTo(w * 0.4, h * 0.8); g.stroke(); });
    // Water that goes round in a washing machine.
    const swirl = spot(128, (g) => { disc(g, 64, 64, 64, '#58b8ec'); g.lineCap = 'round'; for (const [c, w, o] of [['#2f8fd0', 11, 0], ['#ffffff', 7, 0.5], ['#a9dcf7', 6, 0.27]]) for (let k = 0; k < 3; k++) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 24; i++) { const q = 8 + i * 2.2, a = (k / 3 + o / 3) * TAU + i * 0.13; g[i ? 'lineTo' : 'moveTo'](64 + Math.cos(a) * q, 64 + Math.sin(a) * q); } g.stroke(); } });
    G.tex = { water, belt, swirl };
    G.m = { solid: new T.MeshLambertMaterial({ vertexColors: true }), shine: new T.MeshBasicMaterial({ vertexColors: true }), pics: new T.MeshLambertMaterial({ map: G.sheet.t, vertexColors: true }), glass: new T.MeshBasicMaterial({ map: G.sheet.t }), dark: new T.MeshBasicMaterial({ map: dark, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), blob: new T.MeshBasicMaterial({ map: round1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), hot: new T.MeshBasicMaterial({ vertexColors: true }), clear: new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false }) };
    // The bottle's own shadow, straight under it: it tells where it is.
    G.blob = new T.Mesh(new T.PlaneGeometry(1, 1), G.m.blob); G.blob.rotation.x = -Math.PI / 2; G.blob.renderOrder = 2; G.blob.frustumCulled = false; G.scene.add(G.blob);
    // The ribbon behind the bottle.
    const N = 34, rg = new T.BufferGeometry(); rg.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 6), 3).setUsage(T.DynamicDrawUsage)); rg.setAttribute('color', new T.BufferAttribute(new Float32Array(N * 8), 4).setUsage(T.DynamicDrawUsage)); const ri = []; for (let i = 0; i < N - 1; i++) ri.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2); rg.setIndex(ri);
    G.ribbon = new T.Mesh(rg, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide })); G.ribbon.frustumCulled = false; G.ribbon.renderOrder = 3; G.scene.add(G.ribbon);
    // A bottle cap to collect.
    const cap = new Pile(); cap.at(0, 0, 0, () => { cap.turn(0, 0, 0, [[0.25, -0.075], [0.3, -0.07], [0.285, -0.02]], '#e02a48', { seg: 42, lo: 1, wave: 0.08 }); cap.turn(0, 0, 0, [[0.285, -0.02], [0.25, 0.045], [0.2, 0.062]], '#ff4560', { seg: 42, lo: 1, wave: 0.03 }); cap.turn(0, 0, 0, [[0.215, 0.05], [0.205, 0.068], [0.18, 0.07]], '#ffffff', { seg: 28, lo: 1 }); cap.turn(0, 0, 0, [[0.19, 0.064], [0, 0.066]], '#ff4560', { seg: 28, lo: 1 }); cap.turn(0, 0, 0, [[0, -0.02], [0.2, -0.02], [0.25, -0.075]], '#f3e4cc', { seg: 20, lo: 1 }); const y = 0.073, P = (a, q) => [Math.sin(a) * q, y, -Math.cos(a) * q]; for (let i = 0; i < 5; i++) { const a = i * TAU / 5; cap.flat([[0, y, 0], P(a + TAU / 10, 0.068), P(a, 0.16), P(a - TAU / 10, 0.068)], [0, 0, 1, 1], rgb('#ffffff')); } }, 0, 0, Math.PI / 2);
    // One flame, 1 high: orange, with a yellow heart in front.
    const fl = new Pile(); fl.turn(0, 0, 0, [[0.03, 0], [0.17, 0.09], [0.2, 0.25], [0.12, 0.6], [0, 1]], '#ff7a1f', { seg: 10, lo: 1 }); fl.turn(0, 0, 0.13, [[0.02, 0], [0.095, 0.06], [0.11, 0.17], [0.065, 0.42], [0, 0.66]], '#ffd84a', { seg: 8, lo: 1 }); G.flame = fl.mesh(G.m.hot).geometry;
    // One piece of a broken bottle: thin, with four crooked corners.
    const bitOf = new Pile(), Z = 0.014, P4 = [[-0.1, -0.07], [0.07, -0.11], [0.11, 0.05], [-0.03, 0.12]]; bitOf.flat(P4.map(([x, y]) => [x, y, Z]), [0, 0, 1, 1]); bitOf.flat([...P4].reverse().map(([x, y]) => [x, y, -Z]), [0, 0, 1, 1]); P4.forEach(([x, y], i) => { const [u, v] = P4[(i + 1) % 4]; bitOf.flat([[x, y, -Z], [u, v, -Z], [u, v, Z], [x, y, Z]], [0, 0, 1, 1]); });
    G.bits3 = new T.InstancedMesh(bitOf.mesh(G.m.solid).geometry, G.m.solid, BITS); G.bits3.castShadow = true; G.bits3.frustumCulled = false; G.bits3.visible = false; G.scene.add(G.bits3);
    G.capMesh = cap.mesh(G.m.solid); G.capGhost = new T.MeshLambertMaterial({ color: '#ff7d8f', transparent: true, opacity: 0.4, depthWrite: false });
    quality(G.q);
  }
  // Slow phones get a lighter picture: 1 = fewer pixels, 0 = no shadows either, -1 = also a small picture with no smooth edges.
  function quality(q) { G.q = q; game.lowest = q <= -1; G.sun.castShadow = q >= 1; }

  const drop = (o) => o.traverse((m) => { if (m.isInstancedMesh) m.dispose(); if (m.geometry && m.geometry !== G.capMesh.geometry && m.geometry !== G.flame) m.geometry.dispose(); const k = m.material; if (k && !Object.values(G.m).includes(k) && k !== G.capGhost) { if (k.map && !Object.values(G.tex).includes(k.map) && k.map !== G.sheet.t) k.map.dispose(); k.dispose(); } });

  // What a springy thing gives when the bottle lands on it, as a part of its height.
  const GIVE = { toaster: 0.2, speaker: 0.1, drum: 0.09, bed: 0.1, tramp: 0.2 };
  // Small round things: the cat stands behind them and looks over the edge.
  const SMALL = ['barrel', 'stump', 'stool', 'side', 'cubes', 'locker'];

  /* Where the first jump of a level goes, painted on the wall: the bottle in the air, darker and darker. It is painted so that it is right from where the
     camera stands at the start. The rest of the level shows nothing: when to tap is up to the player. */
  function trace(L, out) {
    const q = fresh(L), way = []; tap(q); while (q.mode === 'air' && way.length < 300) { step(q, DT); way.push([q.x, q.y]); }
    const D = view.far, z = Math.cos(view.pitch) * D, cx = L.from + framing(L.from)[0], cy = view.mid + Math.sin(view.pitch) * D, k = (z - WALL - 0.03) / z, line = OUTLINE.pet, p = [], c = [], ix = [];
    [0.12, 0.25, 0.39, 0.54, 0.69].forEach((t, n) => {
      const [x, y] = way[Math.min(way.length - 1, Math.round(t / DT))], a = -TAU * Math.min(1, t / SPIN), C = Math.cos(a), Q = Math.sin(a), at = p.length / 3; if (t > way.length * DT - 0.1) return;
      for (const [r0, h] of line) for (const r1 of [-r0, r0]) { const v = h - MID, X = x + r1 * C - v * Q, Y = y + MID + r1 * Q + v * C; p.push(cx + (X - cx) * k, cy + (Y - cy) * k, WALL + 0.03); c.push(...(out ? [1, 1, 1, 0.2 + n * 0.09] : [0.2, 0.26, 0.4, 0.12 + n * 0.07])); }
      for (let i = 0; i < line.length - 1; i++) { const b = at + i * 2; ix.push(b, b + 1, b + 3, b, b + 3, b + 2); }
    });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 4)); g.setIndex(ix); const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide })); m.frustumCulled = false; return m;
  }

  // The word FINISH over the winner's stand: on the wall, or on a banner in the garden.
  function finish(b, o, wall) {
    const x = (o.x0 + o.x1) / 2, w = 2.7, y = o.y + 3.1, z = wall ? WALL + 0.03 : -1.9, letters = (g, W, H) => { g.font = F(H * 0.78); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#d98f1f'; for (let i = Math.round(H * 0.09); i > 0; i--) g.fillText('FINISH', W / 2, H * 0.5 + i); g.fillStyle = '#ffd23f'; g.fillText('FINISH', W / 2, H * 0.5); };
    if (wall) { b.pic('finish' + wall, x - w, x + w, y, y + 1.55, z, 420, (g, W, H) => { paper(g, W, H, wall); letters(g, W, H); }); return; }
    for (const s of [-1, 1]) b.rod([x + s * (w + 0.1), 0, z], [x + s * (w + 0.1), y + 1.8, z], 0.09, WHITE); b.box(x - w, x + w, y - 0.1, y + 1.65, z - 0.05, z + 0.02, WHITE, 0.02, { lo: 1 }); b.pic('finish', x - w, x + w, y - 0.1, y + 1.65, z + 0.03, 420, (g, W, H) => { paper(g, W, H, '#ff5d73'); const c = H / 8; for (let i = 0; i * c < W; i++) for (const k of [0, 1]) { g.fillStyle = (i + k) % 2 ? '#2a2740' : '#ffffff'; g.fillRect(i * c, k * c, c + 1, c + 1); g.fillRect(i * c, H - (k + 1) * c, c + 1, c + 1); } g.save(); g.translate(0, H * 0.02); g.font = F(H * 0.56); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.fillText('FINISH', W / 2, H * 0.5); g.restore(); });
  }

  // Builds level i: its place, its furniture, and everything in it that moves.
  function scenery(L, i) {
    if (G.lvl) { G.scene.remove(G.lvl); drop(G.lvl); } G.lvl = new T.Group(); G.scene.add(G.lvl); G.sheet.clear(); G.built = i;
    const P = placeOf(i), l = lookOf(i), b = new Kit(), sun = l.sun || P.sun; G.hemi.color.set(P.sky); G.hemi.groundColor.set(P.low); G.hemi.intensity = P.hemi; G.sun.color.set(sun[0]); G.sun.intensity = sun[1]; G.scene.background = new T.Color(P.out ? l.air[1] : l.wall);
    room(G.lvl, b, L, i); G.lvl.add(trace(L, P.out)); finish(b, L.things[L.end], P.out ? '' : l.wall); G.acts = []; G.cats = []; G.stacks = []; G.caps = []; G.belts = []; G.fans = []; G.spins = []; G.panes = []; G.fish = []; G.flames = null;
    L.models.forEach((m, n) => {
      const K = KINDS[m.k], w = m.w, h = m.h > 50 ? 1 : m.h, busy = !!m.more.cat || L.models.some((q) => q !== m && q.b > 0 && Math.abs(q.b - m.y) < 0.01 && q.x0 < m.x0 + w && q.x0 + q.w > m.x0) || L.caps.some((c) => c.x > m.x0 && c.x < m.x0 + w && c.y < m.y + 1.4), o = { rnd: dice(i * 41 + n * 7 + 5), c: l.c, at: i * 3 + n, busy, len: m.len, first: !n, from: n ? -9 : L.from - m.x0 };
      if (m.k === 'books') { stack(m, o); b.shade(m.x0 + 0.1, m.x0 + w - 0.1, -0.6, 0.6, 0.012, 0.4); return; }
      if (DEEP[m.k]) DEEP[m.k](b, m, o);
      const alive = m.T || GIVE[m.k] || m.k === 'lamp' || m.k === 'umbrella' || m.k === 'bin';
      if (!alive) b.at(m.x0, m.b, 0, () => THINGS[m.k](b, w, h, o));
      else {
        const k = new Kit(), a = { m, press: 0, v: 0, swing: 0, sv: 0 }; if (m.k === 'swing') k.at(-w / 2, -(m.y + m.len), 0, () => THINGS.swing(k, w, m.y, o)); else if (m.k === 'lamp') k.at(-w / 2, -8, 0, () => THINGS.lamp(k, w, 1, o)); else THINGS[m.k](k, w, h, o);
        a.g = k.group(); G.lvl.add(a.g); G.acts.push(a);
        if (m.k === 'jack') { const c = new Pile(); let q = [0.36, 0, 0]; for (let s = 1; s <= 30; s++) { const e = s / 30 * TAU * 3.5, p = [Math.cos(e) * 0.36, s / 30, Math.sin(e) * 0.36]; c.rod(q, p, 0.045, STEEL, { seg: 5 }); q = p; } a.coil = c.mesh(G.m.solid); a.coil.castShadow = true; a.coil.frustumCulled = false; G.lvl.add(a.coil); a.foot = Math.max(0.3, m.y - Math.abs(m.my) - 1.05); }
        if (m.k === 'toaster') { a.toast = [-0.24, 0.24].map((z) => { const p = new Pile(); p.box(-0.38, 0.38, -0.36, 0.3, -0.07, 0.07, '#c97f3a', 0.06); p.box(-0.31, 0.31, -0.29, 0.24, -0.078, 0.078, '#f2c27c', 0.05); const t = p.mesh(G.m.solid); t.castShadow = true; t.frustumCulled = false; G.lvl.add(t); return { t, z, y: 0, v: 0, a: 0, w: 0, up: false }; }); }
      }
      if (K.belt || m.more.belt) { const p = new Pile(); p.flat([[m.x0 + 0.06, m.y + 0.004, 0.86], [m.x0 + w - 0.06, m.y + 0.004, 0.86], [m.x0 + w - 0.06, m.y + 0.004, -0.86], [m.x0 + 0.06, m.y + 0.004, -0.86]], [0, 0, 1, 1]); const q = p.mesh(new T.MeshLambertMaterial({ map: G.tex.belt }), true); q.receiveShadow = true; q.frustumCulled = false; G.lvl.add(q); G.belts.push({ q, w, v: m.more.belt || K.belt }); }
      if (m.k === 'washer') { const y = (h - 0.75) / 2 + 0.05, q = new T.Mesh(new T.CircleGeometry(Math.min(w * 0.36, y * 0.78) * 0.79, 28), new T.MeshBasicMaterial({ map: G.tex.swirl })); q.position.set(m.x0 + w / 2, y, FRONT + 0.1); q.visible = false; q.frustumCulled = false; G.lvl.add(q); G.spins.push({ q, m, v: 0 }); }
      // The pane of a glass table: clear, with a light edge and two streaks of light on it.
      if (m.k === 'glass') { const k = new Kit(), z0 = BACK + 0.5, s = (x, d) => k.shine.flat([[x, h + 0.004, FRONT - 0.3], [x + d, h + 0.004, FRONT - 0.3], [x + d + 0.55, h + 0.004, z0 + 0.5], [x + 0.55, h + 0.004, z0 + 0.5]], [0, 0, 1, 1]); k.clear.box(0, w, h - 0.1, h, z0, FRONT, '#9fdcf2', 0.02, { lo: 1, top: '#c4eefa' }); k.shine.box(0, w, h - 0.1, h, FRONT - 0.02, FRONT + 0.004, '#e6faff', 0.008, { lo: 1 }); s(w * 0.2, 0.16); s(w * 0.2 + 0.28, 0.07); const g = k.group(false); g.position.x = m.x0; G.lvl.add(g); G.panes.push({ m, g }); }
      if (m.k === 'tank') { const p = new Pile(), c = ['#ff8a2b', '#ff5d73', '#ffc933'][n % 3]; p.ball(0, 0, 0, 0.24, c, { sy: 0.68, sz: 0.4, seg: 14 }); p.ball(0.02, -0.02, 0.03, 0.17, WHITE, { sy: 0.7, sz: 0.42, seg: 10 }); p.at(-0.27, 0, 0, () => { p.ball(-0.06, 0.08, 0, 0.11, c, { sy: 1.1, sz: 0.3, seg: 8, rings: 6 }); p.ball(-0.06, -0.08, 0, 0.11, c, { sy: 1.1, sz: 0.3, seg: 8, rings: 6 }); }); for (const s of [-1, 1]) { p.ball(0.13, 0.045, 0.085 * s, 0.045, WHITE, { seg: 8, rings: 6 }); p.ball(0.145, 0.045, 0.12 * s, 0.024, INK, { seg: 6, rings: 4 }); } const q = p.mesh(G.m.solid); q.frustumCulled = false; G.lvl.add(q); G.fish.push({ q, m, n }); }
      if (m.k === 'fan') { const p = new Pile(); for (let s = 0; s < 4; s++) p.at(0, 0, 0, () => p.at(w * 0.2, 0, 0, () => p.box(-0.08, w * 0.22, -0.015, 0.015, -0.13, 0.13, '#ffffff', 0.01, { lo: 1 }), 0, 0, 0.5), s * Math.PI / 2); const q = p.mesh(G.m.solid); q.position.set(m.x0 + w / 2, m.y - 0.16, 0); q.frustumCulled = false; G.lvl.add(q); G.fans.push(q); }
      if (m.more.cat) { const c = makeCat(i + n), peek = SMALL.includes(m.k); G.lvl.add(c.g); G.cats.push({ ...c, m, peek, x: m.x0 + w * (peek ? 0.5 : 0.62), home: m.x0 + w * (peek ? 0.5 : 0.62), y: peek ? m.y - 0.72 : m.y, z: peek ? -Math.min(w / 2, 1.9) - 0.42 : -1.2, look: 0, hit: 0, t: n * 1.7 }); }
    });
    G.lvl.add(b.group()); if (b.fires.length) { const q = new T.InstancedMesh(G.flame, G.m.hot, b.fires.length); q.frustumCulled = false; G.lvl.add(q); G.flames = { q, at: b.fires }; }
    L.caps.forEach((c, n) => { const m = new T.Mesh(G.capMesh.geometry, G.m.solid); m.castShadow = true; m.frustumCulled = false; m.position.set(c.x, c.y, 0); G.lvl.add(m); G.caps.push({ m, c, n, got: 0 }); });
  }

  // A stack of loose books: every cover and every block of pages is one of many copies, so they can all fly apart.
  function stack(m, o) {
    const n = Math.max(4, Math.round(m.y / 0.36)), s = m.y / n, books = []; for (let i = 0; i < n; i++) { const last = i === n - 1; books.push({ x: m.x0 + m.w / 2 + (last ? 0 : (o.rnd() - 0.5) * 0.24), y: (i + 0.5) * s, z: 0, ry: last ? 0 : (o.rnd() - 0.5) * 0.34, rz: 0, rx: 0, d: 1.2 + (i % 3) * 0.12, c: TOYS[(i * 3 + o.at * 5) % 8], vx: 0, vy: 0, vz: 0, w: 0, u: 0 }); }
    const cover = new Pile(), pages = new Pile(); cover.box(-0.5, 0.5, 0.34, 0.5, -0.5, 0.5, '#ffffff', 0.02, { lo: 1 }); cover.box(-0.5, 0.5, -0.5, -0.34, -0.5, 0.5, '#ffffff', 0.02, { lo: 1 }); cover.box(-0.5, -0.45, -0.5, 0.5, -0.5, 0.5, '#ffffff', 0.02, { lo: 1 }); pages.box(-0.47, 0.46, -0.36, 0.36, -0.46, 0.46, '#fff6e0', 0.01, { lo: 0.92 });
    const make = (p) => { const q = p.mesh(G.m.solid), k = new T.InstancedMesh(q.geometry, G.m.solid, n); k.castShadow = k.receiveShadow = true; k.frustumCulled = false; G.lvl.add(k); return k; }, a = make(cover), b = make(pages); books.forEach((q, i) => a.setColorAt(i, new T.Color(q.c))); G.stacks.push({ m, s, books, a, b, start: books.map((q) => ({ ...q })), fell: false, wob: 0 });
  }

  /* ---------- What is only for show ---------- S: where the camera is, how the bottle turns, what flies about. */
  let S = null;
  const freshLooks = () => {
    const k = S || {}, r = game.run; S = { t: k.t || 0, rest: 0, cx: r.x + view.lead, cy: view.mid, zoom: 1, lead: view.lead, top: 0, set: false, ang: 0, w: 0, lean: 0, leanV: 0, slosh: 0, sloshV: 0, fly: null, body: null, broke: -1, bits: [], trail: [], melt: 0, fade: k.fade || 0, good: 0, hop: 0 };
    if (G && G.built === game.level) { for (const c of G.caps) c.got = 0; for (const s of G.stacks) { s.fell = false; s.wob = 0; s.books = s.start.map((q) => ({ ...q })); } for (const c of G.cats) { c.hit = 0; c.x = c.home; } for (const s of G.spins) { s.on = false; s.v = 0; } for (const q of G.panes) q.g.visible = true; for (const a of G.acts) { a.press = a.v = a.swing = a.sv = 0; } }
  };
  const bit = (o) => { if (S.bits.length < 260) S.bits.push({ kind: 'dot', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 9, life: 0.6, t: 0, r: 0.08, a: fizz(0, 6.28), va: 0, c: '#fff', ...o }); };
  const burst = (x, y, z, n, c, sp, o = {}) => { for (let i = 0; i < n; i++) { const a = fizz(0, TAU), b = fizz(-0.3, 1.2), v = fizz(0.35, 1) * sp; bit({ x, y, z, vx: Math.cos(a) * Math.cos(b) * v, vy: Math.sin(b) * v, vz: Math.sin(a) * Math.cos(b) * v, c: Array.isArray(c) ? c[i % c.length] : c, r: fizz(0.04, 0.1), life: fizz(0.3, 0.65), ...o }); } };
  // A ring of dust round the foot of a bottle that lands.
  const dust = (x, y, n, c = 'rgba(255,255,255,.85)') => { for (let i = 0; i < n; i++) { const a = i / n * TAU + fizz(0, 0.3), v = fizz(1.2, 2.2); bit({ kind: 'puff', x: x + Math.cos(a) * 0.15, y: y + 0.05, z: Math.sin(a) * 0.15, vx: Math.cos(a) * v, vy: fizz(0.1, 0.5), vz: Math.sin(a) * v, g: 0, drag: 6, c, r: fizz(0.07, 0.13), life: fizz(0.28, 0.45) }); } };

  // How the camera stands for a bottle that stands at x: how far in front of it it looks, and how close it is. The next thing has to be in the picture.
  function framing(x) {
    const n = game.run.L.things.find((o) => !o.lamp && !o.bad && o.x0 > x + 0.3), need = n ? Math.min(n.x1 + Math.abs(n.mx), n.x0 + 2, x + 7.6) + 0.3 - x : 0, half = view.across / 2, lead = view.lead + clamp(need - view.lead - half, 0, 1);
    return [lead, clamp(half / Math.max(0.1, need - lead), 0.8, 1)];
  }

  /* The bottle leaves the ground: it turns round once, always just as fast, and then comes down standing. A second tap in the air: on to the end of one more
     turn, in the same time. Only where it lands sooner does it turn faster. */
  const SPIN = 0.6875;
  function takeOff(on) {
    const r = game.run, a = ahead(r), f = S.fly, goal = on && f ? f.goal - TAU : -TAU; S.top = a.top;
    S.fly = { from: on ? S.ang : 0, goal, t0: r.t, len: a.on ? Math.min(SPIN, a.t) : SPIN }; if (!on) S.ang = 0;
  }
  // It bumped into something: the turn goes on, but it may have less time left.
  function bumped() { const r = game.run, f = S.fly, a = ahead(r); if (!f) return; const left = Math.max(0.02, f.t0 + f.len - r.t); S.fly = { from: S.ang, goal: f.goal, t0: r.t, len: a.on ? Math.min(left, a.t) : left }; }

  // Everything that moves for show: the turn, the water, the camera.
  function looks(dt) {
    const r = game.run, L = r.L, was = S.ang; S.t += dt; S.rest += dt;
    if (r.mode === 'air' && S.fly) { const f = S.fly; S.ang = lerp(f.from, f.goal, clamp((r.t + game.rest - f.t0) / f.len, 0, 1)); S.w = dt > 0 ? (S.ang - was) / dt : 0; }
    else if (r.mode === 'tip') { S.leanV += S.lean * 53 * dt; S.lean += S.leanV * dt; } else if (r.mode !== 'down') { S.ang = S.w = S.lean = S.leanV = 0; }
    if (S.body) { const b = S.body; tumble(b, dt); if (b.leak > 0 && S.broke < 0) { b.leak -= dt; const q = BOTTLES[game.bottle].wet; for (let n = 0; n < 3; n++) bit({ x: b.x, y: b.y, z: b.z, vx: fizz(-3.4, 3.4), vy: fizz(0, 4), vz: fizz(-1, 2), g: 20, c: q ? q[n % 2] : '#ffffff', r: fizz(0.045, 0.085), life: 0.5 }); } } if (S.broke >= 0) shards(dt);
    // Down a side it scrapes.
    if (r.mode === 'air' && r.wall && r.vy < 0 && Math.random() < dt * 45) bit({ kind: 'puff', x: r.x + 0.17, y: r.y + fizz(0.1, 0.8), z: 0.2, vx: fizz(-0.9, -0.2), vy: fizz(0.4, 1.4), g: 0, drag: 3, c: 'rgba(255,255,255,.8)', r: fizz(0.05, 0.09), life: 0.35 });
    // The water swings back to level, pulled along by the bottle when that turns.
    const drag = r.mode === 'air' ? clamp(S.w * 0.06, -0.75, 0.75) : 0, th = BOTTLES[game.bottle].thick; S.sloshV += ((drag - S.slosh) * (th ? 90 : 170) - S.sloshV * (th ? 9 : 5)) * dt; S.slosh = clamp(S.slosh + S.sloshV * dt, -1.1, 1.1);
    if (r.mode === 'down' && r.why === 'hot') S.melt = Math.min(1, S.melt + dt * 2.4); if (r.mode === 'won') S.hop += dt;
    // The camera follows softly from side to side. It stays at one height, unless the bottle goes so high that it would leave the picture.
    if (r.mode === 'stand' || !S.set) { S.aim = framing(r.x); S.top = r.y + 3.35; } const soft = (rate) => (S.set ? nudge(rate, dt) : 1), x = r.x + (r.mode === 'air' ? r.vx * game.rest : 0);
    S.lead += (S.aim[0] - S.lead) * soft(3.4); S.zoom += (S.aim[1] - S.zoom) * soft(3); S.cx += (x + S.lead - S.cx) * soft(6.7); S.cy += (Math.max(view.mid, S.top + 1.1 - view.up / S.zoom) - S.cy) * soft(5); S.set = true;
    S.fade = Math.max(0, S.fade - dt * 4.5);
    // The thin white line behind the bottle: where its middle was in the last moments.
    if (r.mode === 'air') { const [px, py] = middle(); S.trail.unshift([px, py, 0]); } for (const q of S.trail) q[2] += dt; while (S.trail.length && (S.trail[S.trail.length - 1][2] > 0.34 || S.trail.length > 34)) S.trail.pop();
    for (const q of S.bits) { q.t += dt; if (q.drag) { const d = Math.exp(-q.drag * dt); q.vx *= d; q.vy *= d; q.vz *= d; } q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.a += q.va * dt; if (q.floor !== undefined && q.y < q.floor) { q.y = q.floor; q.vy = 0; q.vx *= 0.8; q.vz *= 0.8; } } S.bits = S.bits.filter((q) => q.t < q.life);
    // Steam from hot things, streaks of wind, drops from a sprinkler: only near the bottle.
    S.puff = (S.puff || 0) + dt; if (S.puff > 0.07) { S.puff = 0; for (const o of L.things) { if (Math.abs((o.x0 + o.x1) / 2 - S.cx) > view.across) continue; const x = fizz(o.x0 + 0.2, o.x1 - 0.2); if (o.bad === 'hot' && Math.random() < 0.55) bit({ kind: 'puff', x, y: o.y + 0.1, z: fizz(-1, 0.5), vx: 0, vy: fizz(0.8, 1.5), g: -0.4, c: 'rgba(255,255,255,.45)', r: fizz(0.07, 0.15), life: fizz(0.6, 1), va: 1 }); if (o.wind) bit(o.k === 'fan' ? { kind: 'line', x, y: o.y + 0.2, z: fizz(-0.5, 0.5), vy: fizz(9, 13), g: 0, c: 'rgba(255,255,255,.75)', r: fizz(0.5, 0.9), life: fizz(0.3, 0.46) } : { kind: 'dot', x: (o.x0 + o.x1) / 2, y: o.y, z: 0, vx: fizz(-0.9, 0.9), vz: fizz(-0.75, 0.75), vy: fizz(14, 19.5), g: 35.2, c: Math.random() < 0.4 ? '#ffffff' : '#7fd8ff', r: fizz(0.05, 0.1), life: 1 }); } }
    if (r.mode === 'down' && r.why === 'hot' && r.over < 1.3 && !S.body && Math.random() < dt * 24) bit({ kind: 'puff', x: r.x + fizz(-0.3, 0.3), y: r.y + 1.05 - S.melt * 0.7, z: fizz(-0.3, 0), vx: fizz(-0.4, 0.4), vy: fizz(1.4, 2.4), g: 0, c: 'rgba(255,255,255,.6)', r: fizz(0.07, 0.14), life: 0.7 });
  }
  // The middle of the bottle, where it turns round.
  const MID = 0.5, middle = () => { const r = game.run; return [r.x, r.y + MID]; };

  /* A bottle that falls: a stiff thing with six corners that turns, and bounces off the furniture. On the floor it breaks. */
  const CORNERS = [[-0.16, -0.5], [0.16, -0.5], [0.14, 0.25], [-0.14, 0.25], [0.05, 0.5], [-0.05, 0.5]];
  function tumble(b, dt) {
    const L = game.run.L, t = game.run.t; if (b.into) { b.vy -= R.G * dt; b.x += (b.into[0] - b.x) * nudge(14, dt); b.a += (0.2 - b.a) * nudge(9, dt); b.y = Math.max(b.into[1], b.y + b.vy * dt); return; }
    if (b.wet) { b.t += dt; const y = (b.level || 0) - 0.02 + Math.sin(b.t * 5) * 0.05 * Math.exp(-b.t); b.y += (y - b.y) * nudge(5, dt); b.a += (b.lie - b.a) * nudge(4, dt); b.x += b.vx * dt; b.vx *= Math.exp(-3 * dt); return; }
    for (let n = Math.ceil(dt / 0.005); n > 0; n--) {
      const h = Math.min(0.005, dt); b.vy -= R.G * h; b.x += b.vx * h; b.y += b.vy * h; b.a += b.w * h; b.z += b.vz * h; const C = Math.cos(b.a), Q = Math.sin(b.a); b.hits = 0;
      for (const [u, v] of CORNERS) {
        const rx = u * C - v * Q, ry = u * Q + v * C, x = b.x + rx, y = b.y + ry; let nx = 0, ny = 0, deep = 0; if (y < 0) { smash(b); return; }
        if (Math.abs(b.z) < 0.9) for (const o of L.things) { if (o.lamp || o.i === S.gone || gone(game.run, o)) continue; const [ox, oy] = moved(o, t), a = o.x0 + ox, e = o.x1 + ox, top = o.y + oy, low = o.b + oy; if (x <= a || x >= e || y >= top || y <= low) continue; const up = top - y, left = x - a, right = e - x, m = Math.min(up, left, right); if (m > 0.6) continue; if (m === up) { nx = 0; ny = 1; } else if (m === left) { nx = -1; ny = 0; } else { nx = 1; ny = 0; } deep = m; }
        if (!deep) continue; const vx = b.vx - b.w * ry, vy = b.vy + b.w * rx, vn = vx * nx + vy * ny, rn = rx * ny - ry * nx; b.x += nx * deep * 0.5; b.y += ny * deep * 0.5; b.hits++; if (vn >= 0) continue;
        const bounce = vn < -1.4 ? 0.38 : 0, j = -(1 + bounce) * vn / (1 + rn * rn / 0.1); b.vx += j * nx; b.vy += j * ny; b.w += rn * j / 0.1; const tx = -ny, ty = nx, vt = (b.vx - b.w * ry) * tx + (b.vy + b.w * rx) * ty, rt = rx * ty - ry * tx, f = clamp(-vt / (1 + rt * rt / 0.1), -0.35 * j, 0.35 * j); b.vx += f * tx; b.vy += f * ty; b.w += rt * f / 0.1; b.vz *= 0.93;
        if (vn < -2.2 && S.t - (b.said || -1) > 0.09) { b.said = S.t; snd.clonk(-vn); dust(x, Math.max(0, y), 5); }
      }
      if (b.hits > 1) b.w *= 0.985;
    }
  }

  // It breaks into pieces in its own colours: glass, label and lid. They drop down and stay there.
  const BITS = 14;
  function smash(b) {
    if (S.broke >= 0) return; const q = BOTTLES[game.bottle], C = Math.cos(b.a), Q = Math.sin(b.a), cols = [q.shell[1] < 0.5 ? mix(q.shell[0], '#ffffff', 0.3) : q.shell[0], '#ffffff', q.wet ? q.wet[0] : q.shell[0], q.shell[1] < 0.5 ? mix(q.shell[0], '#7fa8c8', 0.35) : mix(q.shell[0], '#000000', 0.15)]; S.broke = 0; S.body = null; S.hide = true; snd.smash();
    S.bitsOf = Array.from({ length: BITS }, (_, i) => { const v = (i + 0.5) / BITS - 0.5, u = fizz(-0.14, 0.14); return { x: b.x + u * C - v * Q, y: Math.max(0.1, b.y + u * Q + v * C), z: b.z + fizz(-0.12, 0.14), vx: b.vx * 0.35 + fizz(-1.7, 1.7), vy: fizz(-1, 3.4), vz: fizz(-0.7, 1.8), a: fizz(0, 6), b: fizz(0, 6), c: fizz(0, 6), w: fizz(-13, 13), u: fizz(-13, 13), s: fizz(0.75, 1.3), col: cols[i % 4], down: false }; });
    if (q.wet) burst(b.x, 0.25, b.z, 12, [q.wet[0], q.wet[1]], 4.2, { g: 20, life: 0.5 });
  }
  function shards(dt) {
    S.broke += dt; for (const q of S.bitsOf) { if (q.down) { const k = nudge(16, dt); q.a += (Math.PI / 2 + q.tip - q.a) * k; q.x += q.vx * dt; q.z += q.vz * dt; q.vx *= 1 - nudge(9, dt); q.vz *= 1 - nudge(9, dt); continue; } q.vy -= R.G * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.a += q.w * dt; q.b += q.u * dt; if (q.y < 0.05) { q.y = 0.05; if (q.vy < -5) { q.vy *= -0.24; q.vx *= 0.7; } else { q.down = true; q.a %= Math.PI; q.tip = fizz(-0.3, 0.3); } } }
  }

  // Where the bottle is drawn: its foot, and how far it is turned.
  // How far down it can be drawn just before it lands: not into the thing that is right under it.
  function lowest(r, x) {
    let y = -1; if (r.vy < 0) for (const o of r.L.things) { const [ox, oy] = moved(o, r.t), top = o.y + oy; if (top > y && top <= r.y + 0.001 && x > o.x0 + ox - R.FOOT && x < o.x1 + ox + R.FOOT && !o.lamp && !gone(r, o)) y = top; } return y;
  }
  function pose() {
    const r = game.run, b = S.body; if (b) return { x: b.x + Math.sin(b.a) * MID, y: b.y - Math.cos(b.a) * MID, z: b.z, a: b.a };
    let x = r.x, y = r.y, a = S.ang; if (r.why === 'hot' && r.L.things[r.on].k === 'fire') y -= Math.min(1, S.melt * 1.6) * (y - 0.3); if (r.mode === 'air') { x += r.vx * game.rest; y = Math.max(y + r.vy * game.rest, lowest(r, x)); return { x: x + Math.sin(a) * MID, y: y + MID - Math.cos(a) * MID, z: 0, a }; }
    const o = r.on >= 0 ? r.L.things[r.on] : null; if (o && r.mode === 'stand' && (o.T || o.belt)) { const [ox, oy] = moved(o, r.t + game.rest); x += ox - moved(o, r.t)[0]; y = o.y + oy; } const act = o && G ? G.acts.find((q) => q.m === o.model) : null; if (act && act.press) y -= act.press * (GIVE[o.k] || 0) * o.model.h;
    if (o && o.k === 'swing') { const m = o.model, w = Math.asin(m.mx / m.len) * Math.sin((r.t / m.T + m.ph) * TAU), px = m.x0 + m.w / 2, sx = r.s - px; x = px + sx * Math.cos(w) + m.len * Math.sin(w); y = m.y + m.len + sx * Math.sin(w) - m.len * Math.cos(w); a += w; }
    // Over an edge: it turns round that edge.
    if ((r.mode === 'tip' || r.why === 'edge') && S.lean) { const ox = moved(o, r.t)[0], p = clamp((r.way > 0 ? o.x1 : o.x0) + ox - x, -0.17, 0.17); return { x: x + p - p * Math.cos(S.lean), y: y - p * Math.sin(S.lean), z: 0, a: S.lean }; } return { x, y, z: 0, a };
  }

  // Puts everything in its place for this picture and draws it.
  const toS = (x, y, z) => { const v = G.v.set(x, y, z), d = v.distanceTo(G.cam.position); v.project(G.cam); return [(v.x + 1) / 2 * view.W, (1 - v.y) / 2 * view.H, G.unit / d]; };
  function scene(dt) {
    const r = game.run, L = r.L, W = view.W, H = view.H, t = r.t + game.rest; if (G.built !== game.level) scenery(L, game.level); if (!G.bottle || G.bottleOf !== game.bottle) { if (G.bottle) { G.scene.remove(G.bottle.g); drop(G.bottle.g); } G.bottle = bottle(game.bottle); G.bottleOf = game.bottle; G.scene.add(G.bottle.g); }
    // The furniture that moves.
    for (const a of G.acts) {
      const m = a.m, [ox, oy] = moved(m, t); a.v += (-a.press * 700 - a.v * 15) * dt; a.press = clamp(a.press + a.v * dt, -0.6, 1); a.sv += (-a.swing * 60 - a.sv * 1.6) * dt; a.swing += a.sv * dt;
      if (m.k === 'swing') { a.g.position.set(m.x0 + m.w / 2, m.y + m.len, 0); a.g.rotation.z = Math.asin(m.mx / m.len) * Math.sin((t / m.T + m.ph) * TAU); }
      else if (m.k === 'lamp') { a.g.position.set(m.x0 + m.w / 2, m.b + 8, 0); a.g.rotation.z = a.swing; }
      else { const g = (GIVE[m.k] || 0) * a.press; a.g.position.set(m.x0 + ox, m.b + oy, 0); a.g.scale.set(1, 1 - g, 1); if (m.k === 'umbrella') a.g.rotation.z = a.swing * 0.3; if (m.k === 'bin') a.g.rotation.z = a.swing * 0.12; if (g) { a.g.scale.x = 1 + g * 0.35; a.g.position.x -= m.w * g * 0.175; } }
      if (a.coil) { const top = m.y + oy - 0.98; a.coil.position.set(m.x0 + m.w / 2, a.foot - 0.02, 0); a.coil.scale.y = Math.max(0.05, top - a.foot); }
      if (a.toast) for (const q of a.toast) { if (q.up) { q.v -= 15 * dt; q.y += q.v * dt; q.a += q.w * dt; if (q.y < -0.2 && q.v < 0) { q.up = false; q.y = 0; q.a = 0; } } q.t.position.set(m.x0 + m.w / 2, m.b + m.h - 0.42 + q.y, q.z + q.y * q.z * 0.5); q.t.rotation.x = q.a; q.t.visible = q.y > -0.1; }
    }
    for (const s of G.stacks) books3(s, dt, r);
    for (const c of G.cats) catMoves(c, dt, r);
    for (const b of G.belts) { const u = b.q.geometry.attributes.uv, k = b.w, q = -b.v * t, way = Math.sign(b.v); [[0, 0], [k, 0], [k, 1], [0, 1]].forEach(([a, v], i) => u.setXY(i, (a + q) * way, v)); u.needsUpdate = true; }
    for (const f of G.fans) f.rotation.y = S.rest * 22; for (const s of G.spins) { s.q.visible = s.on; if (s.on) { s.v += (9 - s.v) * nudge(2.5, dt); s.q.rotation.z -= s.v * dt; } } G.tex.water.offset.set(Math.sin(S.rest * 0.4) * 0.12, S.rest * 0.06); G.clouds.forEach((c, i) => { c.position.x += dt * (0.25 + i * 0.05); }); G.m.hot.color.setScalar(0.9 + 0.1 * Math.sin(S.rest * 4.4)); if (G.flames) flicker(G.flames); for (const f of G.fish) swim(f, r);
    // The bottle caps turn, and fly up when they are found.
    for (const c of G.caps) { const has = r.caps >> c.n & 1, old = game.had >> c.n & 1; if (has) c.got += dt; c.m.visible = c.got < 0.3; c.m.material = old ? G.capGhost : G.m.solid; c.m.castShadow = !old; c.m.rotation.y = Math.sin(S.rest * 1.9 + c.n * 2) * 0.85; c.m.position.y = c.c.y + Math.sin(S.rest * 2.6 + c.n * 2) * 0.05 + c.got * 3; c.m.scale.setScalar((1 + Math.sin(Math.min(1, c.got / 0.3) * Math.PI) * 0.6) * (c.got > 0.15 ? 1 - (c.got - 0.15) / 0.16 : 1) * 1.12 || 0.001); }
    // The bottle.
    const p = pose(), b = G.bottle; b.g.position.set(p.x, p.y, p.z); b.g.rotation.set(0, 0, p.a); const fat = 1 + S.melt * 0.9; b.g.scale.set(fat, 1 - S.melt * 0.78, fat); b.g.visible = !S.hide; b.face(0); pieces(); b.tilt(p.a, S.slosh, S.rest);
    // Its shadow: on the highest thing under it.
    let under = L.pools.some(([a, c]) => p.x > a && p.x < c) ? 0.06 : 0.02; for (const o of L.things) { if (o.lamp) continue; const [ox, oy] = moved(o, t); if (p.x > o.x0 + ox - 0.12 && p.x < o.x1 + ox + 0.12 && o.y + oy < Math.max(r.y, p.y) + 0.12 && Math.abs(p.z) < 1.1 && !(o.crumble && r.broken[o.i] !== undefined && t - r.broken[o.i] > o.crumble)) under = Math.max(under, o.y + oy); }
    const off = clamp((r.mode === 'air' ? r.y : p.y) - under, 0, 6), gone = S.hide || S.body && (S.body.wet || S.body.into); G.blob.position.set(r.mode === 'air' ? r.x : p.x, under + 0.016, p.z); G.blob.scale.setScalar(0.72 + off * 0.09); G.m.blob.opacity = (0.95 - off * 0.1) * (gone ? 0 : 1);
    ribbon(); lights();
    // The camera.
    const cam = G.cam, high = view.high / S.zoom, D = view.far; cam.aspect = W / H; cam.fov = 2 * Math.atan(high / 2 / D) * 180 / Math.PI; cam.updateProjectionMatrix();
    cam.position.set(S.cx, S.cy + Math.sin(view.pitch) * D, Math.cos(view.pitch) * D); cam.lookAt(S.cx, S.cy, 0); cam.updateMatrixWorld(); G.unit = H / 2 / Math.tan(cam.fov * Math.PI / 360);
    const cw = Math.min(ctx.canvas.width, [420, 700, 1000, 1500][G.q + 1]), ch = Math.round(cw * H / W); if (G.cw !== cw || G.ch !== ch) { G.cw = cw; G.ch = ch; G.r.setSize(cw, ch, false); }
    G.r.render(G.scene, cam);
  }
  // Flames lick up and down, each in its own time.
  function flicker(f) { const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), Z = new T.Vector3(); f.at.forEach(([x, y, z, h, w], i) => { const k = S.rest * 9 + i * 2.1, s = 1 + 0.15 * Math.sin(k) + 0.09 * Math.sin(k * 2.3 + 1); M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, 0, 0.13 * Math.sin(k * 0.6 + i))), Z.set(w * (1.6 - s * 0.6), h * s, w)); f.q.setMatrixAt(i, M); }); f.q.instanceMatrix.needsUpdate = true; }
  // The fish swims to and fro behind the front pane. A bottle that falls in makes it jump.
  function swim(f, r) { const m = f.m, k = S.rest * 0.8 + f.n * 2, wide = m.w / 2 - 0.62, up = r.mode === 'down' && r.why === 'wet' && r.L.things[r.on].model === m ? Math.sin(clamp(r.over / 0.75, 0, 1) * Math.PI) : 0; f.q.position.set(m.x0 + m.w / 2 + Math.sin(k) * wide * (1 - up * 0.6), m.y - 0.72 + Math.sin(k * 2.3) * 0.07 + up * 1.5, 0.84); f.q.rotation.set(0, Math.cos(k) > 0 ? 0 : Math.PI, up * 0.9); }
  // The pieces of a broken bottle: many copies of one small shape.
  function pieces() {
    const m = G.bits3; m.visible = S.broke >= 0; if (!m.visible) return; const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), Z = new T.Vector3(), C = new T.Color();
    S.bitsOf.forEach((q, i) => { M.compose(V.set(q.x, q.y, q.z), Q.setFromEuler(E.set(q.a, 0, q.b)), Z.setScalar(q.s)); m.setMatrixAt(i, M); m.setColorAt(i, C.set(q.col)); }); m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
  }
  function lights() { const s = Math.max(8, view.across * 0.62), x = S.cx, y = S.cy; G.sun.position.set(x + 2.4, y + 10, 18); G.sun.target.position.set(x, y, 0); G.sun.target.updateMatrixWorld(); const c = G.sun.shadow.camera; if (c.right !== s) { c.left = -s; c.right = s; c.top = s; c.bottom = -s; c.updateProjectionMatrix(); } }
  function ribbon() {
    const g = G.ribbon.geometry, p = g.attributes.position, c = g.attributes.color, T0 = S.trail, n = p.count / 2, col = [1, 1, 1];
    for (let i = 0; i < n; i++) { const q = T0[Math.min(i, T0.length - 1)] || [0, -50, 1], a = T0[Math.max(0, Math.min(i, T0.length - 1) - 1)] || q, e = T0[Math.min(i + 1, T0.length - 1)] || q, dx = a[0] - e[0], dy = a[1] - e[1], d = Math.hypot(dx, dy) || 1, k = i < T0.length ? Math.max(0, 1 - q[2] / 0.34) : 0, w = 0.075 * k; p.setXYZ(i * 2, q[0] - dy / d * w, q[1] + dx / d * w, -0.24); p.setXYZ(i * 2 + 1, q[0] + dy / d * w, q[1] - dx / d * w, -0.24); for (const s of [0, 1]) c.setXYZW(i * 2 + s, ...col, k * 0.8); }
    p.needsUpdate = c.needsUpdate = true;
  }
  // The books shake more and more, and when their time is up (since: 1) they fly apart.
  function books3(s, dt, r) {
    const o = r.L.things.find((q) => q.model === s.m), since = r.broken[o.i] === undefined ? -1 : (r.t - r.broken[o.i]) / o.crumble, n = s.books.length, M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), Z = new T.Vector3();
    if (since >= 1 && !s.fell) { s.fell = true; snd.books(); for (const q of s.books) { q.vx = fizz(-2.4, 2.4); q.vy = fizz(0, 2.5); q.vz = fizz(-0.6, 2.6); q.w = fizz(-6, 6); q.u = fizz(-4, 4); } dust(s.m.x0 + s.m.w / 2, 0.1, 10); }
    s.books.forEach((q, k) => { let x = q.x, rz = q.rz; if (s.fell) { q.vy -= 20 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.rz += q.w * dt; q.rx += q.u * dt; if (q.y < s.s * 0.6 + (k % 3) * 0.04) { q.y = s.s * 0.6 + (k % 3) * 0.04; if (q.vy < -2) { q.vy *= -0.3; } else q.vy = 0; q.vx *= 0.82; q.vz *= 0.82; q.w *= 0.7; q.u *= 0.7; const a = Math.round(q.rz / Math.PI) * Math.PI, e = Math.round(q.rx / Math.PI) * Math.PI; q.rz += (a - q.rz) * 0.25; q.rx += (e - q.rx) * 0.25; } x = q.x; rz = q.rz; } else if (since >= 0) { const w = since * since * 0.1 * ((k + 1) / n), u = since * o.crumble; x += Math.sin(u * 26 + k * 0.8) * w; rz += Math.sin(u * 23 + k) * w * 0.4; } M.compose(V.set(x, q.y, q.z), Q.setFromEuler(E.set(q.rx, q.ry, rz)), Z.set(s.m.w, s.s, q.d)); s.a.setMatrixAt(k, M); s.b.setMatrixAt(k, M); }); s.a.instanceMatrix.needsUpdate = s.b.instanceMatrix.needsUpdate = true;
  }
  // The cat: sneaks up to the bottle, lifts its paw, and then...
  function catMoves(c, dt, r) {
    c.t += dt; const here = r.mode === 'stand' && r.L.things[r.on].model === c.m, o = r.L.things.find((q) => q.model === c.m && q.cat), k = here ? clamp(r.stay / o.cat, 0, 1) : 0, p = pose(); if (r.mode === 'down' && r.why === 'cat' && r.L.things[r.on].model === c.m) c.hit = Math.min(1, c.hit + dt * 8); else if (!here) c.hit = Math.max(0, c.hit - dt * 3);
    const near = here || c.hit > 0, gx = near ? p.x - 0.1 - (c.hit ? 0 : 0.18) : c.home; if (!c.hit) c.x += (clamp(gx, c.m.x0 + (c.peek ? c.m.w * 0.5 : 0.5), c.m.x0 + c.m.w - (c.peek ? c.m.w * 0.5 : 0.5)) - c.x) * nudge(near ? 5 : 2, dt); const z = c.z + (near && !c.peek ? 0.42 * ease(Math.max(k, c.hit)) : 0), wig = here && k > 0.35 ? Math.sin(c.t * 26) * 0.05 * k : 0;
    c.g.position.set(c.x + wig, c.y + (c.peek ? (near ? 0.12 : -0.05) : 0), z); c.g.scale.set(1, 1 - (here ? 0.08 * k : 0) + Math.sin(c.t * 2.2) * 0.012, 1); c.g.rotation.y = 0; const dx = p.x - c.x, dy = p.y + 0.4 - (c.y + 1.2), want = clamp(Math.atan2(dx, 1.5), -1.05, 1.05); c.look += (want - c.look) * nudge(9, dt); c.head.rotation.set(clamp(-dy * 0.13, -0.5, 0.45), c.look, r.why === 'cat' && r.over > 0.3 ? 0.28 : Math.sin(c.t * 1.3) * 0.04);
    const up = c.hit ? lerp(-2.3, -1.15, c.hit) : -ease(clamp((k - 0.4) / 0.5, 0, 1)) * 2.3; c.paw.rotation.set(up, 0, c.hit ? 0.25 - c.hit * 0.5 : 0); c.paw.scale.setScalar(1 + (c.hit || k > 0.4 ? 0.35 : 0)); c.tail.rotation.set(0, Math.sin(c.t * (near ? 7 : 1.7)) * (near ? 0.4 : 0.25), 0);
  }

  // Dust, stars, steam, drops and confetti are drawn on top of the 3D picture.
  function bits(g) {
    for (const o of S.bits) {
      const k = 1 - o.t / o.life, [x, y, u] = toS(o.x, o.y, o.z); if (x < -60 || x > view.W + 60) continue; g.fillStyle = g.strokeStyle = o.c;
      if (o.kind === 'conf') { g.save(); g.globalAlpha = Math.min(1, k * 3); g.translate(x, y); g.rotate(o.a); g.scale(1, Math.sin(o.a * 1.7)); g.fillRect(-o.r * u, -o.r * u * 0.6, o.r * 2 * u, o.r * 1.2 * u); g.restore(); }
      else if (o.kind === 'shard') { g.save(); g.globalAlpha = Math.min(0.95, k * 4); g.translate(x, y); g.rotate(o.a); const q = o.r * u; g.beginPath(); g.moveTo(-q, -q * 0.6); g.lineTo(q, -q * 0.25); g.lineTo(-q * 0.1, q * 0.8); g.closePath(); g.fill(); g.restore(); }
      else if (o.kind === 'star') { g.save(); g.translate(x, y); g.rotate(o.a); star(g, 0, 0, o.r * u * 1.6 * Math.min(1, k * 2), o.c); g.restore(); }
      else if (o.kind === 'line') { g.globalAlpha = Math.sin(k * Math.PI) * 0.8; g.lineWidth = 0.035 * u; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + o.r * u); g.stroke(); g.globalAlpha = 1; }
      else if (o.kind === 'ring') { g.globalAlpha = k * 0.9; g.lineWidth = 0.09 * u * k; g.beginPath(); g.ellipse(x, y, (0.25 + (1 - k) * 0.75) * u * o.r, (0.25 + (1 - k) * 0.75) * u * o.r * 0.32, 0, 0, 7); g.stroke(); g.globalAlpha = 1; }
      else { g.globalAlpha = o.kind === 'puff' ? Math.min(1, k * 1.6) : 1; g.beginPath(); g.arc(x, y, Math.max(0.1, o.r * u * (o.kind === 'puff' ? 1.5 - 0.5 * k : k)), 0, 7); g.fill(); g.globalAlpha = 1; }
    }
  }

  /* ---------- Sound, made on the fly ---------- */
  const MADE = { fridge: 'metal', washer: 'metal', stove: 'metal', toaster: 'metal', pot: 'metal', micro: 'metal', tread: 'metal', vac: 'metal', locker: 'metal', grill: 'metal', cart: 'metal', fan: 'metal', sofa: 'soft', bed: 'soft', float: 'soft', drawer: 'soft', tramp: 'soft', stool: 'soft' };
  const snd = {
    ready() { return sfx.on && sfx.ac && sfx.ac.state === 'running'; },
    buffer() { if (!this.noise || this.of !== sfx.ac) { this.of = sfx.ac; this.noise = sfx.ac.createBuffer(1, sfx.ac.sampleRate, sfx.ac.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return this.noise; },
    env(vol, dur, when, rise = 0.005) { const g = sfx.ac.createGain(); g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(vol, when + rise); g.gain.exponentialRampToValueAtTime(0.0001, when + dur); g.connect(sfx.ac.destination); return g; },
    note(f, dur, type, vol, delay = 0, to = 0) { if (!this.ready()) return; try { const t = sfx.ac.currentTime + delay, o = sfx.ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur); o.connect(this.env(vol, dur, t)); o.start(t); o.stop(t + dur + 0.02); } catch (e) {} },
    hiss(dur, vol, kind, f, to = 0, delay = 0, rise = 0.01, q = 1.1) { if (!this.ready()) return; try { const t = sfx.ac.currentTime + delay, s = sfx.ac.createBufferSource(), k = sfx.ac.createBiquadFilter(); s.buffer = this.buffer(); s.loop = true; k.type = kind; k.Q.value = q; k.frequency.setValueAtTime(f, t); if (to) k.frequency.exponentialRampToValueAtTime(to, t + dur); s.connect(k); k.connect(this.env(vol, dur, t, rise)); s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.02); } catch (e) {} },
    // The water in the bottle.
    glug(n = 2, vol = 0.05, delay = 0) { for (let i = 0; i < n; i++) { const f = 330 + Math.random() * 260; this.note(f, 0.07, 'sine', vol, delay + i * 0.075, f * 1.7); this.hiss(0.06, vol * 0.8, 'bandpass', 700, 1500, delay + i * 0.075, 0.01, 4); } },
    flip(again) { this.hiss(0.24, 0.18, 'bandpass', again ? 800 : 520, again ? 2400 : 1700, 0, 0.07, 1.4); this.note(again ? 360 : 280, 0.12, 'triangle', 0.065, 0, again ? 660 : 520); this.glug(1, 0.03, 0.08); },
    land(kind, v) { const k = clamp(v / 12, 0.35, 1), m = MADE[kind] || 'wood'; if (m === 'soft') { this.hiss(0.14, 0.22 * k, 'lowpass', 520, 160, 0, 0.012); this.note(120, 0.12, 'sine', 0.16 * k, 0, 60); } else if (m === 'metal') { this.note(520, 0.14, 'triangle', 0.07 * k, 0, 460); this.note(1240, 0.09, 'sine', 0.03 * k); this.note(150, 0.1, 'sine', 0.2 * k, 0, 80); this.hiss(0.04, 0.1 * k, 'bandpass', 2600, 1200); } else { this.note(210, 0.09, 'sine', 0.24 * k, 0, 95); this.note(430, 0.05, 'triangle', 0.08 * k, 0, 240); this.hiss(0.05, 0.13 * k, 'lowpass', 1700, 400); } this.glug(2, 0.045 * k, 0.03); },
    // Right in the middle: the more in a row, the higher.
    good(n) { const f = [523.25, 587.33, 659.26, 783.99, 880, 1046.5, 1174.66, 1318.5][Math.min(7, n - 1)]; this.note(f, 0.26, 'triangle', 0.1, 0.02); this.note(f * 1.5, 0.22, 'sine', 0.04, 0.05); this.note(f * 2, 0.3, 'sine', 0.035, 0.09); },
    boing(kind) {
      if (kind === 'speaker') { this.note(95, 0.32, 'sine', 0.34, 0, 38); this.note(190, 0.16, 'square', 0.035, 0, 70); this.hiss(0.05, 0.1, 'highpass', 5000); } else if (kind === 'drum') { this.note(165, 0.26, 'sine', 0.3, 0, 72); this.hiss(0.09, 0.16, 'bandpass', 900, 400); } else if (kind === 'toaster') { this.note(1318.5, 0.35, 'sine', 0.08); this.note(2637, 0.2, 'sine', 0.03); this.note(200, 0.2, 'square', 0.04, 0, 620); }
      else if (kind === 'fan' || kind === 'sprinkler') this.hiss(0.75, 0.13, 'bandpass', kind === 'fan' ? 420 : 1800, kind === 'fan' ? 1000 : 4200, 0, 0.12); else { const f = kind === 'tramp' ? 130 : 170; this.note(f, 0.34, 'sine', 0.24, 0, f * 3.6); this.note(f * 2, 0.26, 'triangle', 0.06, 0.02, f * 6.5); }
    },
    bump() { this.note(880, 0.4, 'sine', 0.07, 0, 850); this.note(2210, 0.25, 'sine', 0.03); this.hiss(0.04, 0.09, 'bandpass', 2400, 900); },
    side() { this.note(190, 0.08, 'triangle', 0.14, 0, 110); this.hiss(0.05, 0.1, 'lowpass', 1300, 300); },
    clonk(v) { const k = clamp(v / 10, 0.2, 1); this.note(300 + Math.random() * 120, 0.06, 'triangle', 0.13 * k, 0, 160); this.hiss(0.045, 0.12 * k, 'bandpass', 1500, 600); this.glug(1, 0.03 * k, 0.02); },
    edge() { this.note(520, 0.2, 'triangle', 0.06, 0, 400); },
    cap() { this.hiss(0.12, 0.1, 'highpass', 4500, 8000); this.note(1174.66, 0.12, 'triangle', 0.09); this.note(1760, 0.3, 'triangle', 0.1, 0.07); this.note(3520, 0.2, 'sine', 0.025, 0.07); },
    hot() { this.hiss(0.7, 0.16, 'highpass', 3200, 6500, 0, 0.03); this.note(340, 0.5, 'triangle', 0.06, 0, 90); },
    splash() { this.hiss(0.5, 0.3, 'bandpass', 900, 2600, 0, 0.012, 0.6); this.note(260, 0.22, 'sine', 0.16, 0, 70); this.glug(5, 0.06, 0.18); },
    meow() { if (!this.ready()) return; try { const t = sfx.ac.currentTime, o = sfx.ac.createOscillator(), q = sfx.ac.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(420, t); o.frequency.linearRampToValueAtTime(720, t + 0.12); o.frequency.linearRampToValueAtTime(390, t + 0.42); q.type = 'bandpass'; q.Q.value = 3; q.frequency.setValueAtTime(800, t); q.frequency.linearRampToValueAtTime(1700, t + 0.14); q.frequency.linearRampToValueAtTime(700, t + 0.42); o.connect(q); q.connect(this.env(0.21, 0.45, t, 0.05)); o.start(t); o.stop(t + 0.47); } catch (e) {} this.hiss(0.07, 0.16, 'bandpass', 1900, 700, 0.03); },
    books() { for (let i = 0; i < 6; i++) { this.note(120 + Math.random() * 90, 0.08, 'triangle', 0.13, i * 0.055 + 0.12, 70); this.hiss(0.06, 0.1, 'lowpass', 1500, 400, i * 0.055 + 0.12); } },
    // A table of glass breaks.
    crash() { this.hiss(0.16, 0.13, 'highpass', 2600, 7000, 0, 0.004, 0.7); for (let i = 0; i < 13; i++) { const f = 2400 + Math.random() * 3600; this.note(f, 0.1 + Math.random() * 0.14, 'sine', 0.04 * (1 - i / 17), i * 0.022 + Math.random() * 0.03, f * 0.98); } },
    // Pricked: a pop, and then the air goes out.
    prick() { this.note(700, 0.05, 'triangle', 0.12, 0, 1500); this.hiss(0.6, 0.1, 'bandpass', 2600, 900, 0.03, 0.02, 2.2); this.note(1500, 0.55, 'triangle', 0.03, 0.05, 400); },
    // Into the bin, between the paper.
    bin() { this.note(150, 0.18, 'sine', 0.24, 0.12, 70); this.hiss(0.09, 0.14, 'lowpass', 900, 300, 0.12, 0.005); for (let i = 0; i < 4; i++) this.hiss(0.05, 0.05, 'highpass', 3000, 5200, 0.15 + i * 0.055); },
    // It breaks: one crack, and then the pieces that drop on the floor.
    smash() { this.hiss(0.09, 0.18, 'highpass', 1800, 5200, 0, 0.004, 0.7); this.note(180, 0.09, 'sine', 0.16, 0, 70); for (let i = 0; i < 9; i++) { const d = 0.02 + i * 0.028 + Math.random() * 0.03, f = 2100 + Math.random() * 2600; this.note(f, 0.07 + Math.random() * 0.08, 'sine', 0.05 * (1 - i / 12), d, f * 0.97); this.hiss(0.03, 0.05, 'highpass', 4200, 0, d); } },
    won() { [523.25, 659.26, 783.99, 1046.5].forEach((f, i) => { this.note(f, 0.34, 'triangle', 0.1, 0.08 + i * 0.085); this.note(f * 1.5, 0.3, 'sine', 0.035, 0.1 + i * 0.085); }); this.note(1318.5, 0.6, 'triangle', 0.08, 0.46); this.hiss(0.6, 0.06, 'highpass', 3000, 7000, 0.08, 0.1); },
    fresh() { [659.26, 830.61, 987.77, 1318.5, 1661.2].forEach((f, i) => this.note(f, 0.4, 'triangle', 0.08, i * 0.09)); },
    click() { this.note(620, 0.06, 'triangle', 0.06, 0, 820); },
  };

  /* ---------- Words and buttons on the picture ---------- */
  try { const f = new FontFace('Lilita One', 'url(' + (Arcade.root || '') + 'fonts/lilita-one.woff2)'); document.fonts.add(f); f.load().catch(() => {}); } catch (e) { /* The next letters in the list do. */ }
  const F = (s) => `400 ${Math.round(s)}px "Lilita One", "Arial Black", sans-serif`;
  // Plain letters. block: thick ones for the name of the game, block is the colour of their side. soft: a soft shadow under them, to read them on flowers and water.
  function words(g, text, x, y, size, color = '#fff', o = {}) {
    g.save(); g.translate(x, y); if (o.k !== undefined) g.scale(o.k, o.k); if (o.a !== undefined) g.globalAlpha = clamp(o.a, 0, 1);
    g.font = F(size); g.textAlign = o.align || 'center'; g.textBaseline = 'middle'; const wide = g.measureText(text).width, max = o.max || view.W - 36; if (wide > max) g.scale(max / wide, max / wide);
    if (o.block) { const n = Math.round(size * 0.11); g.fillStyle = 'rgba(30,40,80,.16)'; g.fillText(text, size * 0.03, n + size * 0.05); g.fillStyle = o.block; for (let i = n; i > 0; i--) g.fillText(text, 0, i); } if (o.soft) { g.fillStyle = 'rgba(24,60,40,.5)'; for (const [a, b] of [[-1.5, 1.5], [1.5, 1.5], [0, 3]]) g.fillText(text, a, b); } g.fillStyle = color; g.fillText(text, 0, 0); g.restore();
  }
  function round(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  let hits = []; const hit = (id, x, y, w, h) => hits.push({ id, x, y, w, h });
  // A flat button with a darker edge under it. It goes down a bit when the pointer is on it.
  function button(g, id, x, y, w, h, fill = '#4f7fe0', big = 0) { const on = game.over === id, e = Math.max(4, h * 0.08), r = Math.min(h * 0.24, 18), d = on ? e * 0.5 : 0; g.fillStyle = mix(fill, '#1c2150', 0.34); round(g, x, y + d, w, h + e - d, r); g.fill(); g.fillStyle = fill; round(g, x, y + d, w, h, r); g.fill(); if (on) { g.fillStyle = 'rgba(255,255,255,.18)'; g.fill(); } hit(id, x - 6 - big, y - 6 - big, w + 12 + big * 2, h + 14 + big * 2); }
  // A bottle cap: found, found before, or not yet.
  function capIcon(g, x, y, r, on, dim = false) {
    g.save(); g.translate(x, y); g.beginPath(); for (let i = 0; i < 32; i++) { const a = i / 32 * TAU, q = r * (i % 2 ? 0.93 : 1.06); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fillStyle = on ? (dim ? '#f0a3af' : '#ff3f5c') : 'rgba(60,72,110,.28)'; g.fill();
    if (on) { g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.arc(0, 0, r * 0.72, 0, 7); g.fill(); star(g, 0, r * 0.03, r * 0.58, '#fff'); } g.restore();
  }
  const cross = (g, x, y, s) => { const m = s * 0.3; g.strokeStyle = '#fff'; g.lineWidth = s * 0.125; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + m, y + m * 0.92); g.lineTo(x + s - m, y + s * 0.95 - m * 0.92); g.moveTo(x + s - m, y + m * 0.92); g.lineTo(x + m, y + s * 0.95 - m * 0.92); g.stroke(); };
  const count = (n) => { let c = 0; while (n) { c += n & 1; n >>= 1; } return c; };

  /* ---------- Where the first jump lands ----------
     Before the first tap of a level a ring shows where the bottle comes down; the way there is painted on the wall (see trace()). After that the player is
     alone: nothing says when to tap. That the first tap lands is up to the level (see build()). */
  function firstJump(g) {
    const r = game.run; if (r.flips || r.mode !== 'stand') return;
    if (S.first !== r) { S.first = r; const q = { ...r, broken: {}, tell: () => {}, caps: 7 }; tap(q); for (let n = 0; q.mode === 'air' && n < 600; n++) step(q, DT); S.ends = [q.x, q.y]; }
    const [X, Y, u] = toS(S.ends[0], S.ends[1] + 0.03, 0), k = u * (0.34 + 0.05 * Math.sin(S.rest * 6)); g.beginPath(); g.ellipse(X, Y, k, k * 0.32, 0, 0, 7); g.fillStyle = 'rgba(255,255,255,.35)'; g.fill(); for (const [w, c] of [[6, 'rgba(50,66,102,.3)'], [3, '#fff']]) { g.lineWidth = w; g.strokeStyle = c; g.stroke(); }
  }

  // A hand that taps, its finger at x, y.
  function hand(g, x, y, s, k) {
    g.save(); g.translate(x, y); g.rotate(-0.32); g.scale(s * (1 - k * 0.1), s * (1 - k * 0.1)); g.lineJoin = g.lineCap = 'round'; g.beginPath(); g.moveTo(-0.1, 0.12); g.arc(0, 0.1, 0.1, Math.PI, 0); g.lineTo(0.1, 0.5); g.arc(0.2, 0.5, 0.1, Math.PI, 0); g.lineTo(0.3, 0.58); g.arc(0.39, 0.58, 0.09, Math.PI, 0); g.lineTo(0.48, 0.68); g.arc(0.56, 0.68, 0.08, Math.PI, 0); g.lineTo(0.64, 0.95); g.quadraticCurveTo(0.62, 1.3, 0.3, 1.32); g.lineTo(0.12, 1.32); g.quadraticCurveTo(-0.08, 1.28, -0.18, 1.08); g.lineTo(-0.38, 0.78); g.quadraticCurveTo(-0.4, 0.62, -0.26, 0.64); g.lineTo(-0.1, 0.82); g.closePath();
    g.strokeStyle = SLATE; g.lineWidth = 0.15; g.stroke(); g.fillStyle = '#fff'; g.fill(); g.restore(); if (k > 0.3) { g.save(); g.globalAlpha = (1 - k) * 1.2; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, s * 0.42 * k, 0, 7); g.stroke(); g.restore(); }
  }
  // The colour of what stands on the wall, and the small pictures on the buttons (drawn 40 by 40).
  const SLATE = '#4d6187', PINKY = '#ff5d73', tone = () => (placeOf(game.level).out ? '#ffffff' : SLATE);
  const ICON = {
    levels: (g) => { for (let i = 0; i < 9; i++) g.fillRect(9.5 + (i % 3) * 7.8, 9.5 + Math.floor(i / 3) * 7.8, 5.4, 5.4); },
    bottle: (g) => { g.translate(20, 20); g.rotate(0.6); round(g, -3.6, -15.5, 7.2, 4.4, 1.4); g.fill(); g.beginPath(); g.moveTo(-2.8, -10); g.lineTo(2.8, -10); g.lineTo(2.8, -7.4); g.quadraticCurveTo(7, -4.4, 7, 0); g.lineTo(7, 12); g.quadraticCurveTo(7, 14.6, 4.4, 14.6); g.lineTo(-4.4, 14.6); g.quadraticCurveTo(-7, 14.6, -7, 12); g.lineTo(-7, 0); g.quadraticCurveTo(-7, -4.4, -2.8, -7.4); g.closePath(); g.fill(); },
  };
  const picture = (g, id, x, y, s) => { g.save(); g.translate(x, y); g.scale(s / 40, s / 40); g.fillStyle = '#fff'; ICON[id](g); g.restore(); };

  function hud(g) {
    const r = game.run, W = view.W, H = view.H, tall = view.tall, b = view.b, mid = W / 2, lv = LEVELS[game.level], ink = tone();
    if (r.flips === 0 && r.mode === 'stand') {
      // Before the first tap: the name of the game, the level, a hand that taps, all levels, the bottles, and how many bottle caps there are.
      const size = tall ? 100 : 78, y = tall ? H * 0.115 : 68, q = tall ? 84 : 66, low = tall ? Math.min(H * 0.845, H - q * 0.5 - 90) : H - 54, [X, Y, u] = toS(r.x, r.y, 0), k = 0.5 + 0.5 * Math.sin(S.rest * 5.4), level = 'LEVEL ' + (game.level + 1), more = lv.tip || lv.name, col = lv.tip ? '#ffe680' : '#fff', soft = !!placeOf(game.level).out;
      words(g, 'BOTTLE', mid, y, size, '#fff', { block: '#a9bdd6' }); words(g, 'FLIP', mid, y + size * 0.96, size, '#ffd23f', { block: '#e2992a' }); if (tall) { words(g, level, mid, low + q * 0.5 + 34, 28, '#fff', { soft }); words(g, more, mid, low + q * 0.5 + 66, 28, col, { soft }); } else { words(g, level, mid - q * 0.5 - 20, low, 26, '#fff', { align: 'right', soft }); words(g, more, mid + q * 0.5 + 20, low, 26, col, { align: 'left', max: W / 2 - q - 20, soft }); }
      hand(g, X + u * 0.72, Y - u * 0.1, Math.max(46, u * 0.95), k); button(g, 'levels', 16, 16, b * 1.15, b * 1.1); picture(g, 'levels', 16 + b * 0.075, 16 + b * 0.05, b); button(g, 'bottles', mid - q / 2, low - q / 2, q, q * 0.95, PINKY); picture(g, 'bottle', mid - q / 2, low - q * 0.52, q);
      if (game.newBottles()) { g.fillStyle = '#fff'; g.beginPath(); g.arc(mid + q / 2 - 2, low - q / 2 + 2, 12, 0, 7); g.fill(); g.fillStyle = '#ffb01f'; g.beginPath(); g.arc(mid + q / 2 - 2, low - q / 2 + 2, 8.5, 0, 7); g.fill(); } capIcon(g, W - 36, 16 + b * 0.55, 17, true); words(g, String(game.total()), W - 62, 16 + b * 0.58, 26, ink, { align: 'right' });
      return;
    }
    if (r.mode === 'won') return;
    // How far it is to the winner's stand, and the three bottle caps of this level.
    const L = tall ? W * 0.44 : 260, x0 = mid - L / 2, y = tall ? H * 0.092 : 40, k = progress(r); g.strokeStyle = g.fillStyle = ink; g.lineWidth = 2.5; round(g, x0, y - 8, L, 16, 8); g.stroke(); if (k > 0.01) { round(g, x0, y - 8, Math.max(16, L * k), 16, 8); g.fill(); }
    words(g, String(game.level + 1), x0 - 14, y + 2, 38, ink, { align: 'right' }); if (game.level + 2 <= LEVELS.length) words(g, String(game.level + 2), x0 + L + 14, y + 2, 38, ink, { align: 'left' }); else star(g, x0 + L + 30, y, 17, '#ffb01f');
    for (let i = 0; i < 3; i++) { const now = r.caps >> i & 1, old = game.had >> i & 1, t = S.capAt && S.capAt[i] !== undefined ? S.rest - S.capAt[i] : 9, pop = t < 0.4 ? 1 + Math.sin(t / 0.4 * Math.PI) * 0.7 : 1; capIcon(g, mid + (i - 1) * 30, y + 34, 10 * pop, now || old, !now); }
  }
  // Which part of the way to the winner's stand is done, 0 to 1.
  const progress = (r) => { const e = r.L.things[r.L.end]; return clamp((r.x - r.L.from) / ((e.x0 + e.x1) / 2 - r.L.from), 0, 1); };

  // What ruined the bottle, in a word.
  const WHY = { hot: 'TOO HOT!', glass: 'THE GLASS BROKE!', spike: 'OUCH!', wet: 'SPLASH!', splash: 'SPLASH!', bin: 'IN THE BIN!' };
  // After a fall: how much of the level was done. A tap starts it again. After five misses the level can be skipped.
  function fellCard(g) {
    const W = view.W, H = view.H, a = clamp((game.since() - 0.5) / 0.2, 0, 1), mid = W / 2, tall = view.tall; if (!a) return; g.globalAlpha = a; g.fillStyle = 'rgba(24,30,58,.62)'; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
    words(g, Math.floor(progress(game.run) * 100) + '%', mid, H * 0.24, tall ? 74 : 64, '#ff7a8e', { a }); words(g, 'COMPLETED', mid, H * 0.24 + (tall ? 58 : 50), tall ? 36 : 32, '#fff', { a }); if (WHY[game.run.why]) words(g, WHY[game.run.why], mid, H * 0.24 + (tall ? 116 : 98), tall ? 34 : 30, '#ffd23f', { a }); words(g, 'TAP TO CONTINUE', mid, H * 0.86, tall ? 32 : 28, '#fff', { a: a * (0.72 + 0.28 * Math.sin(S.rest * 5)) });
    if (game.falls >= 4 && game.level < LEVELS.length - 1) { const w = 230, h = 60; button(g, 'skip', mid - w / 2, H * 0.55 - h / 2, w, h, PINKY); words(g, 'SKIP THIS LEVEL', mid, H * 0.55 + 2, 25); }
  }

  // The card after a win: what you found, and what it opened.
  function wonCard(g) {
    const r = game.run, W = view.W, H = view.H, cx = W / 2, t = S.hop, pop = (d) => { const k = clamp((t - d) / 0.24, 0, 1), q = 1 - k; return 1 - q * q * q; }, tall = view.tall, y = H * (tall ? 0.2 : 0.14), last = game.level === LEVELS.length - 1, a = clamp((t - 0.55) / 0.25, 0, 1);
    if (!a) return; g.fillStyle = 'rgba(24,30,58,' + 0.72 * a + ')'; g.fillRect(0, 0, W, H); bits(g);
    words(g, 'LEVEL ' + (game.level + 1), cx, y, tall ? 46 : 40, '#fff', { k: pop(0.6), a }); words(g, last ? 'ALL DONE!' : 'COMPLETE!', cx, y + (tall ? 64 : 54), tall ? 74 : 60, '#ffd23f', { k: pop(0.66), a });
    for (let i = 0; i < 3; i++) if (t > 0.75 + i * 0.1) { const on = (r.caps | game.had) >> i & 1; g.save(); g.translate(cx + (i - 1) * 62, y + (tall ? 144 : 118)); g.scale(pop(0.75 + i * 0.1), pop(0.75 + i * 0.1)); capIcon(g, 0, 0, 22, on, !(r.caps >> i & 1)); g.restore(); }
    if (t > 1) {
      const all = game.total(), next = BOTTLES.findIndex((b) => b.need > all), won = game.opened, by = H - (tall ? 200 : 96), w = 240, h = 62;
      if (won >= 0) { const side = !tall || H < 780, s = side ? 118 : 150, x = side ? W - (tall ? 82 : 130) : cx, Y = side ? H * 0.42 : by - 250, used = game.bottle === won; g.save(); g.translate(x, Y + s * 0.6); const k = pop(1); g.scale(k, k); g.fillStyle = used ? '#3ddc97' : game.over === 'use' ? '#fff' : '#ffd23f'; round(g, -s / 2 - 5, -s * 0.6 - 5, s + 10, s * 1.2 + 10, 19); g.fill(); g.drawImage(thumb(won, true), -s / 2, -s * 0.6, s, s * 1.2); g.restore(); words(g, 'NEW BOTTLE!', x, Y - 24, 27, '#ffd23f', { k, max: tall ? W : 220 }); words(g, BOTTLES[won].name, x, Y + s * 1.2 * 0.885, s * 0.155, SLATE, { k, max: s * 0.92 }); words(g, used ? 'IN USE' : 'TAP TO USE IT', x, Y + s * 1.2 + 25, 20, used ? '#3ddc97' : '#fff', { max: side ? s + 20 : W }); if (!used) hit('use', x - s / 2 - 8, Y - 8, s + 16, s * 1.2 + 50); }
      else if (next > 0) { const L = 210, x = cx - L / 2, Y = tall ? by - 78 : by - 62, was = BOTTLES[next - 1].need, k = clamp((all - was) / (BOTTLES[next].need - was), 0, 1); words(g, 'NEXT BOTTLE', cx, Y - 18, 19, '#fff', { a: (t - 1) * 5 }); g.fillStyle = 'rgba(255,255,255,.25)'; round(g, x, Y, L, 18, 9); g.fill(); g.fillStyle = PINKY; round(g, x, Y, Math.max(18, L * k), 18, 9); g.fill(); words(g, all + ' / ' + BOTTLES[next].need, cx, Y + 10, 15); }
      button(g, last ? 'levels' : 'next', cx - w / 2, by, w, h, '#2fbf86'); words(g, last ? 'ALL LEVELS' : 'NEXT LEVEL', cx, by + h / 2 + 2, 32, '#fff');
    }
  }

  // A picture of a bottle, made with the same 3D as the game. dark: one that is still closed shows only its shape.
  function thumb(i, open) {
    return cached('bottleflip-' + i + (open ? '' : 'x'), 150, 180, (g) => {
      const s = new T.Scene(), b = bottle(i), cam = new T.PerspectiveCamera(20, 150 / 180, 0.5, 20), sun = new T.DirectionalLight('#fff4e0', 2.4), col = open ? '#dff3ff' : '#55527a'; s.background = new T.Color(col); s.add(new T.HemisphereLight('#ffffff', '#c9c4e4', 1.9), sun); sun.position.set(-3, 4, 5); if (!open) s.overrideMaterial = new T.MeshBasicMaterial({ color: '#34315a' }); else b.tilt(0.14, 0.03, 2);
      b.g.rotation.z = 0.14; b.g.position.set(0.07, 0, 0); s.add(b.g); cam.position.set(0, 0.72, 4.1); cam.lookAt(0, 0.37, 0); G.r.setSize(300, 360, false); G.cw = 0; const was = G.r.shadowMap.enabled; G.r.shadowMap.enabled = false; G.r.render(s, cam); G.r.shadowMap.enabled = was; round(g, 0, 0, 150, 180, 16); g.clip(); g.drawImage(G.r.domElement, 0, 0, 150, 180); drop(b.g); if (s.overrideMaterial) s.overrideMaterial.dispose();
    });
  }
  const pageTop = (g, name, line) => { const W = view.W, b = view.b; g.fillStyle = 'rgba(24,30,58,.78)'; g.fillRect(0, 0, W, view.H); words(g, name, W / 2, 36, 42, '#ffd23f'); words(g, line, W / 2, 70, 19, '#fff'); button(g, 'close', W - 18 - b, 14, b, b * 0.95, PINKY); cross(g, W - 18 - b, 14, b); };
  const lock = (g, x, y, q) => { g.strokeStyle = g.fillStyle = '#8b88ad'; g.lineWidth = q * 0.07; g.beginPath(); g.arc(x + q / 2, y + q * 0.45, q * 0.12, 3.14, 6.29); g.stroke(); round(g, x + q * 0.32, y + q * 0.45, q * 0.36, q * 0.28, 4); g.fill(); };

  // The page with all the levels: eight for every place, in one row or in two, whichever makes them bigger.
  const columns = () => (view.tall && (view.H - 104) / 10 - 14 > (view.W - 40) / 8 ? 4 : 8);
  function levelPage(g) {
    const W = view.W, H = view.H, tall = view.tall, cols = columns(), rows = 8 / cols, top = 92, head = tall ? 28 : 21, s = Math.min((W - 40) / cols, ((H - top - 12) / 5 - head) / rows, 104), tallS = s, x0 = W / 2 - s * cols / 2, y0 = top + Math.max(0, (H - top - 12 - 5 * (head + tallS * rows)) * 0.4), gap = Math.max(6, s * 0.11); pageTop(g, 'LEVELS', game.cleared() + ' of ' + LEVELS.length + ' cleared');
    PLACES.forEach((P, p) => {
      const Y = y0 + p * (head + tallS * rows); words(g, P.name, x0 + gap / 2 + 2, Y + head * 0.55, head * 0.68, '#fff', { align: 'left' }); const n = p * 8, found = [0, 1, 2, 3, 4, 5, 6, 7].reduce((a, i) => a + count(game.save.caps[n + i] || 0), 0); capIcon(g, x0 + s * cols - gap / 2 - 64, Y + head * 0.52, head * 0.27, true); words(g, found + '/24', x0 + s * cols - gap / 2 - 2, Y + head * 0.55, head * 0.62, '#fff', { align: 'right' });
      for (let j = 0; j < 8; j++) {
        const i = n + j, x = x0 + (j % cols) * s + gap / 2, y = Y + head + Math.floor(j / cols) * tallS + gap / 2, q = s - gap, open = i < game.save.open, mask = game.save.caps[i], l = P.looks[Math.floor(j / 2)], here = i === game.cur; g.fillStyle = here ? '#fff' : INK; const e = here ? 5 : 3; round(g, x - e, y - e, q + e * 2, q + e * 2 + 3, 14); g.fill();
        const f = g.createLinearGradient(0, y, 0, y + q), [a, b] = P.out ? l.air : [l.c[p === 1 || p === 3 ? 1 : 0], l.wall]; f.addColorStop(0, a); f.addColorStop(1, b); g.fillStyle = open ? f : '#4a4866'; round(g, x, y, q, q, 11); g.fill(); if (game.over === 'l' + i && open) { g.fillStyle = 'rgba(255,255,255,.3)'; g.fill(); }
        if (open) { words(g, String(i + 1), x + q / 2, y + q * (mask === undefined ? 0.53 : 0.4), q * 0.46); if (mask !== undefined) for (let k = 0; k < 3; k++) capIcon(g, x + q / 2 + (k - 1) * q * 0.27, y + q * 0.8, q * 0.095, mask >> k & 1); } else lock(g, x, y, q); hit('l' + i, x, y, q, q);
      }
    });
  }
  // The page with the bottles.
  function bottlePage(g) {
    const W = view.W, H = view.H, tall = view.tall, n = BOTTLES.length, cols = tall ? 3 : 6, rows = Math.ceil(n / cols), top = 96, all = game.total(), w = Math.min((W - 36) / cols, (H - top - 14) / rows / 1.38, 178), h = w * 1.38, x0 = W / 2 - w * cols / 2, y0 = top + Math.max(0, (H - top - 14 - h * rows) * 0.35), gap = w * 0.09; pageTop(g, 'BOTTLES', all + ' of ' + LEVELS.length * 3 + ' bottle caps found');
    BOTTLES.forEach((b, i) => {
      const x = x0 + (i % cols) * w + gap / 2, y = y0 + Math.floor(i / cols) * h + gap / 2, q = w - gap, p = q * 1.2, open = all >= b.need, here = i === game.curB; const mine = i === game.bottle, e = mine || here ? 5 : 0; g.fillStyle = INK; round(g, x - e - 3, y - e - 3, q + e * 2 + 6, p + e * 2 + 9, 17 + e); g.fill(); if (e) { g.fillStyle = mine ? '#3ddc97' : '#fff'; round(g, x - e, y - e, q + e * 2, p + e * 2, 14 + e); g.fill(); } g.drawImage(thumb(i, open), x, y, q, p); if (game.over === 'b' + i && open) { g.fillStyle = 'rgba(255,255,255,.22)'; round(g, x, y, q, p, 14); g.fill(); }
      if (open) words(g, b.name, x + q / 2, y + p * 0.885, q * 0.155, SLATE, { max: q * 0.92 }); else { capIcon(g, x + q * 0.34, y + p * 0.88, q * 0.085, true); words(g, String(b.need), x + q * 0.6, y + p * 0.885, q * 0.19); }
      if (mine) { const X = x + q - 9, Y = y + 9, k = clamp(q * 0.13, 12, 18); g.fillStyle = INK; g.beginPath(); g.arc(X, Y, k + 3, 0, 7); g.fill(); g.fillStyle = '#3ddc97'; g.beginPath(); g.arc(X, Y, k, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = k * 0.28; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(X - k * 0.45, Y + k * 0.02); g.lineTo(X - k * 0.1, Y + k * 0.38); g.lineTo(X + k * 0.48, Y - k * 0.34); g.stroke(); }
      hit('b' + i, x, y, q, p);
    });
  }

  /* ---------- The game ---------- */
  const KEY = 'arcade:bottleflip-save', KEYS = ['Space', 'ArrowUp', 'KeyW', 'Enter', 'ArrowRight', 'KeyD'], DT = 1 / 120, PARTY = ['#ff5d73', '#ffd23f', '#3ddc97', '#4aa8ff', '#ffffff', '#b57bff'];
  let kept = null;
  // How many levels are cleared, by the site's own count. It follows a signed in player to another phone or computer.
  const elsewhere = () => clamp(Math.floor(Arcade.store ? Arcade.store.get('bottleflip') || 0 : 0), 0, LEVELS.length);
  // What is kept: open: how many levels are open. at: the level to go on with. caps: for every cleared level which of its three bottle caps are found (1 + 2 + 4). bottle: the one in use.
  const loadSave = () => {
    let o = kept; try { o = JSON.parse(localStorage.getItem(KEY)) || o; } catch (e) {} o = o && typeof o === 'object' ? o : {}; const caps = {}; if (o.caps && typeof o.caps === 'object') for (const k in o.caps) if (/^\d+$/.test(k) && k < LEVELS.length) caps[k] = o.caps[k] & 7;
    return { open: clamp(Math.max(Math.floor(o.open) || 1, elsewhere() + 1), 1, LEVELS.length), at: clamp(Math.floor(o.at) || 0, 0, LEVELS.length - 1), caps, bottle: clamp(Math.floor(o.bottle) || 0, 0, BOTTLES.length - 1), seen: clamp(Math.floor(o.seen) || 0, 0, BOTTLES.length - 1) };
  };
  const game = {
    color: 'var(--blue)', title: 'Bottle Flip', label: 'Level', bestLabel: 'Cleared', quietScore: true, noBoard: true,
    ownQuality: 1, lowest: false, // The shell leaves the picture quality to this game (see quality()); lowest: it can't go lighter.
    intro: 'Tap to flip the bottle on to the next thing. Tap again in the air to flip further.',
    hint: 'Tap, click or press <kbd>Space</kbd> to flip. Do it again in the air for one more flip. <kbd>R</kbd> to start the level again, <kbd>L</kbd> for all levels, <kbd>B</kbd> for the bottles, <kbd>P</kbd> to pause',
    get W() { layout(); return view.W; }, get H() { return view.H; },
    level: 0, falls: 0, page: '', over: null, cur: 0, curB: 0, bottle: 0, had: 0, opened: -1, rest: 0,

    reset() { if (failed && !T) load3d(); this.save = loadSave(); this.page = ''; this.bottle = BOTTLES[this.save.bottle].need <= this.total() ? this.save.bottle : 0; this.start(this.save.at); this.untouched = true; },
    // Closing the game gives the 3D picture's memory back (see Arcade.free3d). draw() builds it again next time, and tries again if it could not before.
    stop() { lastQ = null; if (T) failed = false; if (G) { if (Arcade.free3d) Arcade.free3d(G.r); G = null; } },
    total() { let n = 0; for (const k in this.save.caps) n += count(this.save.caps[k]); return n; },
    cleared() { return Math.max(Object.keys(this.save.caps).length, elsewhere()); },
    // The last bottle that is open but was never looked at.
    newBottles() { const all = this.total(); let n = 0; BOTTLES.forEach((b, i) => { if (b.need <= all) n = i; }); return n > this.save.seen; },
    // The game can be open in two tabs: what the other one saved is put together with this one, so nothing gets lost.
    store() { const s = this.save, o = loadSave(); s.open = Math.max(s.open, o.open); s.seen = Math.max(s.seen, o.seen); for (const k in o.caps) s.caps[k] = (s.caps[k] || 0) | o.caps[k]; s.bottle = this.bottle; kept = s; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} },
    // Opens a level, or starts the same one again.
    start(i) {
      if (i !== this.level || !this.map) { this.falls = 0; this.map = build(LEVELS[i].map); if (G) G.built = -1; } this.level = i; this.cur = i; this.save.at = i; this.had = this.save.caps[i] || 0; this.opened = -1; this.rest = 0; this.tapped = false;
      this.run = fresh(this.map); this.run.tell = (...a) => this.told(...a); freshLooks(); S.capAt = []; Arcade.setScore(i + 1);
    },
    // Something happened in the rules: show it and let it be heard.
    told(what, a, b, c, d) {
      const r = this.run, act = (o) => (G && G.built === this.level ? G.acts.find((q) => q.m === o.model) : null), on = r.on >= 0 ? r.L.things[r.on] : null;
      if (what === 'jump' || what === 'again') { snd.flip(what === 'again'); takeOff(what === 'again'); }
      if (what === 'boing') { snd.boing(a.k); takeOff(false); const q = act(a); if (q) { q.v = -22; if (q.toast) for (const t of q.toast) Object.assign(t, { up: true, v: 7.5 + Math.random(), w: 5 + Math.random() * 3 }); } }
      if (what === 'land' || what === 'won') {
        // It stands still at once. Right in the middle: a small ring and a note, higher and higher for every one in a row.
        const o = what === 'won' ? on : d, q = act(o); snd.land(o.k, Math.abs(c) * 0.6); S.fly = null; S.sloshV += 6; if (q && o.spring) q.v += 30; if (o.spring) return; if (G && G.built === this.level) for (const s of G.spins) if (s.m === o.model) s.on = true;
        if (b) { S.good++; snd.good(S.good); bit({ kind: 'ring', x: r.x, y: r.y + 0.04, r: 1.3, g: 0, life: 0.4, c: '#ffffff' }); if (Arcade.stat && S.good === 5) Arcade.stat('flipperfect'); } else S.good = 0;
      }
      if (what === 'won') { snd.won(); for (let i = 0; i < 110; i++) bit({ kind: 'conf', x: r.x + (i % 2 ? 1 : -1) * 1.6, y: r.y - 0.2, z: fizz(-0.5, 1), vx: (i % 2 ? -1 : 1) * fizz(-0.6, 3.4), vy: fizz(6, 14), vz: fizz(-1.5, 2), g: 8.5, drag: 0.5, life: fizz(1.6, 3), r: fizz(0.07, 0.14), va: fizz(-9, 9), c: PARTY[i % 6] }); this.done(); }
      if (what === 'edge') { snd.edge(); S.fly = null; S.ang = 0; S.lean = -a * 0.04; S.leanV = -a * (0.5 + 4 * clamp(-r.edge, 0, R.FOOT)); } // The further out, the faster it goes over.
      if (what === 'cap') { snd.cap(); S.capAt[a] = S.rest; burst(b.x, b.y, 0, 10, ['#ff3f5c', '#ffd23f', '#fff'], 4.5, { kind: 'star', r: 0.09, va: 6 }); }
      if (what === 'bump') { snd.bump(); const q = act(a); if (q) q.sv = 2.4; bumped(); }
      if (what === 'side') { snd.side(); bumped(); }
      if (what === 'down') this.fell(a, b);
    },
    // This try is over.
    fell(why, way) {
      const r = this.run, on = r.on >= 0 ? r.L.things[r.on] : null, side = on && r.x < on.x0 - 0.05; if (on && on.bad && !side) { S.fly = null; S.ang = 0; } const p = pose(), a = p.a, body = { x: p.x - Math.sin(a) * MID, y: p.y + Math.cos(a) * MID, z: 0, a, vx: 0, vy: 0, vz: 0, w: 0, t: 0 }; S.good = 0;
      // Hot things melt it, and it falls over when it only touched the side of a fire.
      if (why === 'hot') { snd.hot(); for (let i = 0; i < 9; i++) bit({ kind: 'puff', x: r.x + (i % 2 ? 0.3 : -0.3), y: r.y + 0.1, z: fizz(-0.4, 0.2), vx: (i % 2 ? 1 : -1) * fizz(0.6, 2), vy: fizz(0.6, 1.8), g: -1, drag: 2, c: 'rgba(255,255,255,.75)', r: fizz(0.08, 0.14), life: 0.7 }); burst(r.x, r.y + 0.1, 0.2, 9, ['#ffb03a', '#ff5a26'], 4, { g: 6, r: 0.06 }); if (side) S.body = { ...body, vx: -0.7, w: 1.6 }; return; }
      if (why === 'glass') { snd.crash(); S.gone = on.i; const q = G && G.built === this.level && G.panes.find((o) => o.m === on.model); if (q) q.g.visible = false; for (let i = 0; i < 34; i++) bit({ kind: 'shard', x: fizz(on.x0 + 0.1, on.x1 - 0.1), y: on.y - 0.05, z: fizz(-1.2, 0.9), vx: fizz(-1.6, 1.6), vy: fizz(-1.5, 3.5), vz: fizz(-0.4, 1.4), g: 24, c: i % 3 ? '#c4eefa' : '#ffffff', r: fizz(0.09, 0.22), life: fizz(0.45, 0.8), va: fizz(-9, 9) }); S.body = { ...body, vx: 0.4, vy: -2, w: -1 }; return; }
      if (why === 'spike') { snd.prick(); burst(p.x, p.y + 0.3, 0.3, 9, ['#ffd23f', '#ffffff'], 4.5, { kind: 'star', r: 0.1, va: 6 }); S.body = { ...body, vx: side ? -1.6 : 1.2, vy: 7.5, vz: 3.8, w: side ? 6 : -7, leak: 0.8 }; return; }
      if (why === 'bin') { snd.bin(); const q = G && G.built === this.level && G.acts.find((o) => o.m === on.model); if (q) q.sv = -3; for (let i = 0; i < 7; i++) bit({ kind: 'shard', x: (on.x0 + on.x1) / 2 + fizz(-0.35, 0.35), y: on.y - 0.1, z: fizz(-0.3, 0.3), vx: fizz(-1.6, 1.6), vy: fizz(4, 7), g: 13, drag: 0.8, c: i % 3 ? '#ffffff' : '#ffe08a', r: fizz(0.12, 0.19), life: fizz(0.8, 1.1), va: fizz(-7, 7) }); S.body = { ...body, vy: -5, into: [clamp(r.x, (on.x0 + on.x1) / 2 - 0.2, (on.x0 + on.x1) / 2 + 0.2), on.y - 1.3] }; return; }
      if (why === 'wet') { snd.splash(); for (let i = 0; i < 26; i++) bit({ x: r.x, y: on.y - 0.1, z: 0, vx: fizz(-2.4, 2.4), vy: fizz(3, 8), vz: fizz(-1.4, 2), g: 19, c: i % 3 ? '#8fdcff' : '#ffffff', r: fizz(0.05, 0.12), life: 0.9 }); S.body = { ...body, x: clamp(r.x, on.x0 + 0.6, on.x1 - 0.6), wet: true, level: on.y - 0.12, lie: -1.2 }; return; }
      if (why === 'splash') { snd.splash(); for (let i = 0; i < 34; i++) bit({ x: r.x, y: 0.1, z: 0, vx: fizz(-3, 3), vy: fizz(3, 9), vz: fizz(-2, 2.5), g: 17, c: i % 3 ? '#8fdcff' : '#ffffff', r: fizz(0.06, 0.14), life: 1 }); for (let i = 0; i < 2; i++) bit({ kind: 'ring', x: r.x, y: 0.08, r: 1.8 + i, g: 0, life: 0.6 + i * 0.25, c: '#ffffff' }); S.body = { ...body, y: -0.25, wet: true, lie: -1.25, vx: 1.4 }; return; }
      if (why === 'floor') { smash({ ...body, vx: r.wall ? 0 : r.v }); return; }
      // Over the edge it goes on turning round that edge. The cat pushes it off to the front.
      if (why === 'edge') Object.assign(body, { w: S.leanV, vx: -S.leanV * MID * Math.cos(a), vy: S.leanV * -MID * Math.sin(a) }); if (why === 'books') Object.assign(body, { vx: 0.4, w: -1.6 });
      if (why === 'cat') { snd.meow(); Object.assign(body, { vx: 2, vy: 3, vz: 3.8, w: -7 }); } S.body = body;
    },
    // How long ago a try ended: since the bottle lies there in pieces, has melted, or floats in the water. Below 0: not yet.
    since() { const r = this.run; return r.mode !== 'down' ? -1 : S.broke < 0 && ['hot', 'splash', 'wet', 'bin'].includes(r.why) ? r.over - 0.45 : Math.max(S.broke, r.over - 1.8); },
    done() {
      const i = this.level, s = this.save, before = this.total(), first = s.caps[i] === undefined, n = elsewhere(); s.caps[i] = (s.caps[i] || 0) | this.run.caps; s.open = Math.max(s.open, Math.min(LEVELS.length, i + 2)); s.at = Math.min(i + 1, LEVELS.length - 1); const now = this.total();
      // Bottle caps open bottles.
      BOTTLES.forEach((b, k) => { if (b.need > before && b.need <= now) this.opened = k; }); if (this.opened >= 0) setTimeout(() => { if (this.opened >= 0) snd.fresh(); }, 1000); this.store();
      // Counts for the streak and the badges, like any finished game. The best score is how many levels are cleared. A level past the number that came
      // from the player's other device is one more, even if this device doesn't have the ones before it in its list.
      if (Arcade.stat) { if (count(s.caps[i]) === 3 && this.run.caps) Arcade.stat('flipcaps'); if (Object.keys(s.caps).length >= LEVELS.length) Arcade.stat('flipdone'); if (now >= LEVELS.length * 3) Arcade.stat('flipgold'); } if (Arcade.ended) Arcade.ended(Math.max(Object.keys(s.caps).length, Math.min(LEVELS.length, first && i >= n ? n + 1 : n)));
    },

    update(dt) {
      if (!G || !G.on) return; if (this.page) { S.rest += dt; return; } if (this.tapped) { this.tapped = false; this.act(); } const r = this.run;
      this.rest += dt; while (this.rest >= DT) { step(r, DT); this.rest -= DT; } looks(dt); if (r.mode === 'stand' || r.mode === 'down') this.rest = Math.min(this.rest, DT);
    },
    again() { const f = this.falls + 1; this.start(this.level); this.falls = f; S.fade = 1; },
    // R: the level from its start. A try that had begun counts as a miss, so that the skip button comes for keyboard players too.
    redo() { if (this.run.flips && this.run.mode !== 'won') this.again(); else this.start(this.level); },
    // A tap that is not on a button.
    act() { const r = this.run; if (!G || !G.on) return; if (r.mode === 'won') { if (S.hop > 0.9) this.go(); return; } if (r.mode === 'down') { if (this.since() > 0.3) this.again(); return; } tap(r); },
    // A press that turns out to be on a small button of the picture (point() comes right after it) is not a flip.
    press(down) { if (!G || !G.on) return; this.untouched = false; if (down) this.tapped = !this.page; this.pressed = down; }, // A quick tap can be over before the next update(): lifting the finger must not take it back.
    point(p) {
      this.over = null; for (const h of hits) if (p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h) this.over = h.id; if (!this.pressed) return; this.pressed = false; const id = this.over;
      if (id) { this.tapped = false; this.click(id); } else if (this.tapped) { this.tapped = false; this.act(); }
    },
    go() { if (this.run.mode !== 'won') return; snd.click(); if (this.level === LEVELS.length - 1) this.open('levels'); else this.start(this.level + 1); },
    open(page) { this.page = page; this.cur = this.level; this.curB = this.bottle; this.over = null; if (page === 'bottles') { const all = this.total(); BOTTLES.forEach((b, i) => { if (b.need <= all) this.save.seen = Math.max(this.save.seen, i); }); this.store(); } },
    click(id) {
      this.untouched = false; this.over = null; if (id === 'next') { this.go(); return; } snd.click(); if (id === 'use') { this.bottle = this.curB = this.opened; this.store(); burst(this.run.x, this.run.y + 0.6, 0, 18, ['#ffd23f', '#fff', '#3ddc97'], 5, { kind: 'star', r: 0.1, va: 6 }); return; }
      if (id === 'levels' || id === 'bottles') this.open(id); if (id === 'close') { this.page = ''; if (this.run.flips || this.run.mode !== 'stand') this.start(this.level); }
      if (id === 'again') this.start(this.level); if (id === 'skip') { this.save.open = Math.max(this.save.open, this.level + 2); this.start(this.level + 1); this.store(); }
      if (/^l\d/.test(id)) { const i = Number(id.slice(1)); if (i < this.save.open) { this.page = ''; this.start(i); this.store(); } }
      if (/^b\d/.test(id)) { const i = Number(id.slice(1)); if (BOTTLES[i].need <= this.total()) { this.bottle = i; this.curB = i; this.store(); this.page = ''; if (this.run.flips || this.run.mode !== 'stand') this.start(this.level); } }
    },
    key(e, down) {
      const c = e.code; if (!down || !G || !G.on) return; // Nothing to press while it is still loading.
      if (this.page) {
        const levels = this.page === 'levels', cols = levels ? columns() : view.tall ? 3 : 6, n = levels ? LEVELS.length : BOTTLES.length, d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[c], k = levels ? 'cur' : 'curB';
        if (d) { const q = this[k] + d; if (q >= 0 && q < n) this[k] = q; } else if (c === 'Enter' || c === 'Space') { if (!e.repeat) this.click((levels ? 'l' : 'b') + this[k]); } else if (c === 'Escape' || c === 'KeyL' || c === 'KeyB') this.click('close'); return;
      }
      if (e.repeat) return; this.untouched = false; if (c === 'KeyL') this.click('levels'); else if (c === 'KeyB') this.click('bottles'); else if (c === 'KeyR') this.redo(); else if (KEYS.includes(c)) this.act();
    },
    esc() { if (!this.page) return false; this.click('close'); return true; }, // Esc closes the page first, not the game.

    draw() {
      const g = Arcade.ctx, W = view.W, H = view.H; hits = []; if (!G && T && !failed) setup();
      // Its graphics get ready bit by bit, so that the page doesn't stand still (see "3D games get ready" in js/arcade.js). on: how far that is.
      const on = failed || !S ? 0 : ready3d(G && G.r, G && G.scene, G && G.cam, () => scene(0)); if (G) G.on = on === 1;
      if (on < 1) { g.fillStyle = '#c5eae3'; g.fillRect(0, 0, W, H); words(g, failed ? "3D DIDN'T LOAD" : 'LOADING...', W / 2, H / 2, 40); if (!failed) bar3d(on, W / 2, H / 2 + 32); if (failed) words(g, T ? "THIS DEVICE CAN'T SHOW 3D GAMES" : 'CHECK YOUR CONNECTION AND TRY AGAIN', W / 2, H / 2 + 44, 20); return; }
      const now = performance.now(), dt = Math.min(0.1, (now - (G.last || now)) / 1000); G.last = now;
      // A phone that can't keep up gets a lighter picture (see quality()). Judged on 3 seconds of play, not a number of frames. Arcade.gfx.step takes it back if it doesn't help.
      if (dt > 0) { G.watch += dt; G.lag = G.lag * 0.97 + dt * 0.03; if (G.watch > 3 && Arcade.gfx && Arcade.gfx.step) { const q = Arcade.gfx.step('bottleflip', G, G.lag, 1 / 38); if (q !== G.q) { quality(q); G.lag = 1 / 60; } G.watch = 0; } }
      scene(Math.min(1 / 30, dt)); g.drawImage(G.r.domElement, 0, 0, W, H); if (!this.page) firstJump(g); bits(g);
      if (S.fade > 0) { g.globalAlpha = S.fade; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
      if (this.page === 'levels') levelPage(g); else if (this.page) bottlePage(g); else { hud(g); if (this.run.mode === 'won') wonCard(g); else if (this.run.mode === 'down') fellCard(g); }
    },
  };
  // Another player on this device (OWN_SAVES in js/arcade.js): their own levels.
  if (Arcade.on) Arcade.on('own', () => { kept = null; if (game.save) { game.save = loadSave(); game.bottle = game.save.bottle; } });
  // This player's own levels from another device (SAVES in js/arcade.js). If they have only just opened the game: the level they had come to there.
  if (Arcade.on) Arcade.on('saves', () => {
    if (!game.save) return; kept = null; game.save = loadSave(); game.had = game.save.caps[game.level] || 0;
    if ((Arcade.current() || {}).id === 'bottleflip' && game.untouched) { game.bottle = game.save.bottle; if (game.save.at !== game.level) game.start(game.save.at); }
  });
  Arcade.register('bottleflip', game);
})();
