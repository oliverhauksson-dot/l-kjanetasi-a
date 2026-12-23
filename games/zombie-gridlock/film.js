/* Zombie Gridlock: the start of every day. A garage door rolls up, light falls into the dark street, and you walk out with your gun.
   The camera begins low in front of the door and ends where the game's own camera hangs, so the game goes on without a cut.
   Any key or tap skips it. The door and the lit sign above it stay there for the rest of the day. */
function createFilm(G) {
  const { $, W, S, START, clamp } = G, T = THREE, X = START.x, WALL = -28, OPEN = 2.62, SIGN = { y: 4.52, w: 5.5, h: 2.6 };
  const TALK = [ // Who says what, another one each day.
    [['Hello? Is anybody still in there? Please, pick up!', 'open1'], ["Yeah. I'm here. I'm coming out.", 'yes1']],
    [["You're still alive? I really thought we had lost you!", 'open2'], ["Not yet. Let's do this.", 'yes2']],
    [["It's really bad out there tonight. Are you sure about this?", 'open3'], ['Nope. Here we go.', 'yes3']]];
  // When things happen, in seconds.
  const RADIO = .4, LAMP = 3.1, ANSWER = 3.55, DOOR = 4.3, UP = 2.3, WALK = 5.6, FROM = -30.9, SPEED = 2.35, OUT = WALK + (START.z - FROM) / SPEED, CRANE = OUT - 1.1, SHUT = OUT - .25, FALL = .72, TORCH = SHUT + FALL + .22, END = CRANE + 2.5;
  const ease = (a, b, t) => { const k = clamp((t - a) / (b - a), 0, 1); return k * k * k * (k * (k * 6 - 15) + 10); }, mix = (a, b, k) => a + (b - a) * k;
  for (const k of ['gshut', 'groom', 'gsign']) W.stock(k, 1);

  // The name of the game on a painted board, lit by the two lamps above it.
  const board = new T.Mesh(new T.PlaneGeometry(SIGN.w, SIGN.h), W.mat('out vec2 vu; out vec3 wp; void main(){ vu = uv; vec4 p = modelMatrix * vec4(position, 1.); wp = p.xyz; p.y *= flip; gl_Position = projectionMatrix * viewMatrix * p; }', `uniform sampler2D tName; uniform float lit; in vec2 vu; in vec3 wp;
    void main(){ vec2 p = (vu - .5) * vec2(${SIGN.w}, ${SIGN.h}); vec2 u = vec2(.5 + p.x * 157. / 900., (196. - p.y * 157.) / 468.); vec4 q = texture(tName, u) * step(abs(u.x - .5), .5) * step(abs(u.y - .5), .49);
      float run = noise(vec2(vu.x * 46., vu.y * 2.2)), spot = noise(vu * vec2(23., 11.) + 3.) * .6 + noise(vu * vec2(91., 43.)) * .4, rust = smoothstep(.60, .74, spot * .7 + run * .3 + .16 * smoothstep(.36, .5, max(abs(vu.x - .5), abs(vu.y - .5))));
      vec3 a = mix(vec3(.30, .31, .27), vec3(.17, .18, .155), run * .8) * (.75 + .5 * spot); a = mix(a, vec3(.13, .055, .022), rust); a = mix(a, q.rgb / max(q.a, .01) * (.82 + .3 * spot), q.a * (1. - rust * .55));
      vec3 key, from, l = around(wp, vec3(0., 0., 1.), key, from); for (int i = 0; i < 2; i++) { vec2 d = p - vec2(i > 0 ? 1.45 : -1.45, ${(SIGN.h / 2 + .10).toFixed(2)}); float r = dot(d, d) + .62; l += vec3(1., .80, .56) * lit * 2.6 * .62 / (r * sqrt(r)); }
      col = vec4(haze(a * l, wp), 1.); }`, { tName: { value: W.tex('name.webp', true, 900) }, lit: { value: 1 } }));
  board.position.set(X, SIGN.y + 1.40, WALL + .262); board.updateMatrixWorld(); board.matrixAutoUpdate = false; W.scene.add(board);

  let on = false, t = 0, before = 0, end = null, talk = TALK[0], door = 0, step_ = 0; const from = new T.Vector3(), to = new T.Vector3(), shot = { k: 0, from, to, fov: 40, air: 0 };
  const past = (s) => before < s && t >= s;
  function start(day, done) { on = true; t = before = step_ = 0; door = 0; end = done; talk = TALK[(day - 1) % TALK.length]; const me = G.me; Object.assign(me, { x: X, z: FROM, dir: Math.PI, move: 0, phase: 0, legs: 0 }); $('say').hidden = $('big').hidden = true; W.film = shot; pose(); }
  function stop(cut) { if (!on) return; on = false; door = 0; W.film = null; W.cam.shake = 0; $('say').hidden = true; Object.assign(G.me, { x: START.x, z: START.z, dir: Math.PI, move: 0, legs: 0, vx: 0, vz: 0 }); if (cut) { S.hush('speaker'); S.hush('film'); S.play('click', { vol: .8 }); } const f = end; end = null; f?.(cut); }
  function pose() { // Where the camera is.
    const wide = clamp((1.5 - W.W / W.H) / .9, 0, 1), a = ease(2.3, 3.9, t), b = ease(3.7, CRANE + .4, t), low = 1 - b * .12; // On a phone held upright it stands further back.
    from.set(X + mix(mix(2.3, .3, a), -.75, b), mix(.85, .62, b) + wide * .5, mix(-21.0, -21.8, b) + wide * .9); to.set(X + mix(-.35, mix(.25, .2, b), a), mix(4.95 - wide * .9, mix(1.62, 1.40, b), a), WALL + mix(0, 1.2, b)); shot.fov = 2 * Math.atan(Math.tan(mix(.40, .335, a) * low) * mix(1, 1.75, wide)) * 180 / Math.PI; shot.k = ease(CRANE, END, t);
  }
  function tick(dt) {
    if (!on) return; before = t; t += dt; const me = G.me; W.cam.x = START.x; W.cam.z = START.z; W.cam.shake *= Math.exp(-dt * 7);
    if (past(.05)) S.play('siren', { vol: .35, group: 'film' }); if (past(RADIO)) G.say(...talk[0]); if (past(LAMP)) { $('say').hidden = true; S.play('switch', { vol: .8, group: 'film' }); } if (past(ANSWER)) G.say(...talk[1]); if (past(ANSWER + 1.9)) $('say').hidden = true;
    if (past(DOOR)) S.play('rollup', { vol: 1, vary: 0, group: 'film' }); if (past(SHUT)) S.play('rolldown', { vol: .9, vary: 0, group: 'film' }); if (past(SHUT + FALL)) W.cam.shake = .10; if (past(TORCH)) S.play('click', { vol: .8, group: 'film' });
    // The door jerks once, then runs. It falls shut on its own weight and bounces a little.
    const u = (t - DOOR) / UP, f = (t - SHUT) / FALL; door = u <= 0 ? 0 : t < SHUT ? Math.min(1, .05 * ease(0, .07, u) + .95 * (ease(.12, 1.16, u) * .55 + .45 * clamp((u - .12) / .88, 0, 1)) + (u < 1 ? .004 * Math.sin(t * 61) : 0)) : f < 1 ? 1 - f * f : Math.max(0, .035 * Math.sin((f - 1) * 14) * Math.exp(-(f - 1) * 9)); if (t > SHUT + FALL + .6) door = 0;
    const going = t > WALK && t < OUT; me.x = X; me.z = clamp(FROM + (t - WALK) * SPEED, FROM, START.z); me.dir = Math.PI; me.move += ((going ? 1 : 0) - me.move) * Math.min(1, dt * 9); if (going) { me.phase += SPEED / (2.5 + SPEED * .08) * dt; const q = Math.floor(me.phase * 2); if (q !== step_) { step_ = q; S.play('step', { vol: .6, group: 'film' }); } }
    pose(); if (t >= END) stop(false);
  }
  // The garage is part of the city: this runs in every picture.
  function draw(time) {
    const near = !W.onRoof && Math.abs(W.cam.x - X) < 40 && Math.abs(W.cam.z - WALL) < 32, U = W.U, flick = Math.sin(time * 31) > .93 || Math.sin(time * 2.3) * Math.sin(time * 5.1) > .90 ? .25 : 1; board.visible = !W.onRoof; U.gate.value.set(X - 1.70, X + 1.70, 2.57, W.onRoof ? 0 : on ? 2 : 1); board.material.uniforms.lit.value = flick; if (!near) return;
    const gap = on && t > LAMP ? .035 : 0; W.thing('gshut', X, Math.max(gap, door * OPEN), WALL, 0); W.thing('gsign', X, SIGN.y, WALL, 0, { lit: .25 + .75 * flick });
    for (const s of [-1.45, 1.45]) W.put(W.glow, X + s, SIGN.y + 2.86, WALL + 1.02, .75, .9 * flick, 1, .74, .42); if (Math.abs(W.cam.x - X) < 17 && Math.abs(W.cam.z - WALL) < 20) W.lamp(X, SIGN.y + 1.2, WALL + 1.6, 1.15 * flick, .85 * flick, .52 * flick, 7.5);
    U.shade.value = on ? mix(.16, 1, ease(CRANE + .2, END, t)) : 1; if (!on) return;
    const lamp = t < LAMP ? 0 : t < LAMP + .5 ? (Math.sin(t * 74) > -.2 ? .8 : .1) : 1, dark = 1 - clamp((t - SHUT) / FALL, 0, 1) ** 2, o = Math.min(1, door * 1.3) * dark; // How much of the room you see.
    if (door > .004 || t > LAMP) W.thing('groom', X, 0, WALL, 0, { lit: lamp }); if (lamp && door > 0) { const b = o * lamp; W.lamp(X - .5, 2.7, WALL - 5.0, 2.6 * b, 1.9 * b, 1.0 * b, 4.6); W.put(W.glow, X - .5, 2.30, WALL - 4.7, .17, 14 * b, 1, .86, .62); W.put(W.glow, X - .5, 2.30, WALL - 4.7, 1.7, .8 * b, 1, .72, .40); }
    if (lamp && t < SHUT + FALL) W.line(X - 1.6, .03, WALL + .03, 3.2, 0, 0, .05, 1.6 * lamp * (1 - ease(0, .3, door)), 1, .72, .38, 1);
    if (t > SHUT + FALL) { const a = t - SHUT - FALL; if (a < 1.4) for (let i = 0; i < 9; i++) W.put(W.smoke, X - 1.7 + i * .42, .12 + a * .16, WALL + .15 + a * (.35 + .2 * (i % 3)), .22 + a * .5, .34 * (1 - a / 1.4), .5, .47, .42, i * .37, .4); }
    if (t < SHUT + FALL + .02) { W.torch(lamp ? { x: X - .5, y: 2.30, z: WALL - 4.75, dx: .07, dy: -.13, dz: 1, reach: 22, k: 4.2 * lamp, tint: [1, .76, .47] } : null); shot.air = mix(.085, .026, ease(.15, .95, door)); } else { if (t < TORCH) W.torch(null); shot.air = 0; }
  }
  return { start, tick, draw, stop, get on() { return on; }, get t() { return t; }, set t(v) { t = before = v; }, END, get ready() { return t > .5; } };
}
