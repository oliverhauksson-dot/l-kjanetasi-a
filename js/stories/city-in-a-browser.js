/* The boxes in the story about the map of Manhattan (stories/city-in-a-browser.html). The piece of the map is in
   city-in-a-browser-data.js. grid(), WINDOW and h1() do the same sums as the game (games/manhattan/build.js, core.js). */
Story.story('city-in-a-browser', (el) => {
  const { C, num, clamp, calm, stage, picks, text, dot, line } = Story, [midX, midY] = Story.newYork.middle;
  const KINDS = ['brick', 'glass', 'limestone', 'concrete', 'brownstone', 'cast iron', 'white brick', 'dark metal and glass'], FLATIRON = 17310;
  // Where the glass is inside its piece of wall, for each of the eight kinds: left, right, bottom, top.
  const WINDOW = [[.29, .71, .22, .80], [.03, .97, .24, 1], [.25, .75, .16, .84], [.05, .95, .34, .86], [.24, .76, .14, .80], [.13, .87, .10, .86], [.16, .84, .30, .84], [.05, .95, .26, 1]];
  const hash = (n) => { n = Math.imul(n ^ n >>> 15, 2246822519); n = Math.imul(n ^ n >>> 13, 3266489917); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
  // Windows side by side (n), floors (nf), how high the ground floor is (gf), and the bare strip under the roof (top).
  function grid(st, s1, s2, w, lo, hi) {
    const h = hi - lo, bay = [2.7 + s1 * .8, 1.5 + s1 * .4, 2.5 + s1 * .9, 3.2 + s1 * 1.6, 2.1 + s1 * .4, 1.9 + s1 * .4, 4 + s1, 1.52][st], floor = [3.25 + s2 * .35, 3.9, 3.45 + s2 * .3, 3.3 + s2 * .35, 3.7, 4.1, 2.95, 3.8][st];
    const gf = lo < 3 ? (st === 4 ? 2.3 : Math.min(4.6, h * .45)) : 0, top = st === 1 || st === 7 ? .4 : 1.3;
    return { n: Math.max(1, Math.floor(w / bay + .5)), nf: h - gf - top < 1 ? 0 : Math.max(1, Math.floor((h - gf - top) / floor + .5)), gf, top };
  }
  // The same bit of luck as in the shader below: two numbers in, one between 0 and 1 out.
  const f32 = new Float32Array(2), bits = new Uint32Array(f32.buffer);
  function h1(x, y) {
    f32[0] = x; f32[1] = y;
    let n = Math.imul(bits[0] ^ bits[0] >>> 15, 1597334673) ^ Math.imul(bits[1] ^ bits[1] >>> 13, 3812015801);
    n ^= n >>> 15; n = Math.imul(n, 2246822519); n ^= n >>> 13;
    return (n >>> 8) * 5.9604645e-8;
  }

  /* ---------- Read the map: corners become walls and roofs ---------- */
  const houses = Story.newYork.houses.trim().split('\n').map((row) => {
    const [head, ...rest] = row.split('|'), [id, top, foot, kind, ...rgb] = head.split(' ').map(Number);
    let x = -midX, y = -midY;
    const rings = rest.map((part) => { const v = part.split(' ').map(Number), ring = []; for (let i = 0; i < v.length; i += 3) { x += v[i]; y += v[i + 1]; ring.push([x / 10, y / 10, v[i + 2]]); } return ring; });
    const n = rings.reduce((s, r) => s + r.length, 0);
    return { id, top: top / 10, foot: foot / 10, kind, rgb, rings, corners: n, windows: 0, bytes: 19 + rings.length * 2 + n * 5, a: hash(id * 7 + 1) * 255 | 0, b: hash(id * 13 + 5) * 255 | 0 };
  });
  // Cuts a flat shape into triangles: takes off one ear after the other. Gives back numbers of corners.
  function ears(pts) {
    const area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), left = pts.map((_, i) => i), out = [];
    let round = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; round += a[0] * b[1] - b[0] * a[1]; }
    const way = Math.sign(round);
    for (let guard = 0; left.length > 3 && guard < 900; guard++) {
      const i = guard % left.length, [p, q, r] = [left[(i + left.length - 1) % left.length], left[i], left[(i + 1) % left.length]], [a, b, c] = [pts[p], pts[q], pts[r]];
      if (area(a, b, c) * way < 0) continue;
      if (left.some((k) => k !== p && k !== q && k !== r && area(a, b, pts[k]) * way > 1e-9 && area(b, c, pts[k]) * way > 1e-9 && area(c, a, pts[k]) * way > 1e-9)) continue;
      out.push(p, q, r); left.splice(i, 1);
    }
    return out.concat(left);
  }
  const v = [], edge = [], spots = [], solid = []; // Numbers for the graphics chip, and the triangles again to find the house somebody taps.
  const FLOATS = 20, vertex = (p, n, u, wall, g, what, h, i, wait) => v.push(...p, ...n, ...u, ...wall, ...g, what, h.kind, h.a, h.b, i, wait);
  const color = [];
  houses.forEach((h, i) => {
    const wait = clamp(Math.hypot(...h.rings[0][0].slice(0, 2)) / 200, 0, 1), add = (tri) => { solid.push({ i, tri }); };
    const put = (...a) => { vertex(...a, h, i, wait); color.push(...h.rgb); };
    for (const ring of h.rings) ring.forEach((a, j) => {
      const b = ring[(j + 1) % ring.length], dx = b[0] - a[0], dy = b[1] - a[1], w = Math.hypot(dx, dy);
      edge.push(a[0], h.top, -a[1], wait, b[0], h.top, -b[1], wait, a[0], h.foot, -a[1], wait, a[0], h.top, -a[1], wait); spots.push(a[0], h.top, -a[1], wait);
      if (a[2] === 3 || w < 0.1) return; // A neighbour stands right behind this wall, so nobody can see it.
      const g = grid(h.kind, h.a / 255, h.b / 255, w, h.foot, h.top), tall = h.top - h.foot, n = [dy / w, 0, dx / w], lot = a[2] === 2 && h.top <= 52;
      if (!lot) h.windows += g.n * g.nf;
      else for (let u = 0; u < g.n; u++) if (h1(Math.fround(u * 1.7) + h.a, 3) >= .66) for (let k = 0; k < g.nf; k++) if (h1(u + h.a * 3, k + h.b * 2) >= .2) h.windows++;
      const P = [[a, h.foot, 0, 0], [b, h.foot, w, 0], [b, h.top, w, tall], [a, h.top, 0, tall]].map(([c, z, u, t]) => [[c[0], z, -c[1]], [u, t]]);
      for (const k of [0, 1, 2, 0, 2, 3]) put(P[k][0], n, P[k][1], [w, tall], [g.n, g.nf, g.gf, g.top], lot ? 2 : a[2]);
      add([P[0][0], P[1][0], P[2][0]]); add([P[0][0], P[2][0], P[3][0]]);
    });
    const roof = h.rings[0], t = ears(roof).map((k) => [roof[k][0], h.top, -roof[k][1]]);
    t.forEach((p) => put(p, [0, 1, 0], [p[0], p[2]], [1, 1], [1, 1, 0, 0], 4));
    for (let k = 0; k < t.length; k += 3) add(t.slice(k, k + 3));
  });
  const corners = spots.length / 4, all = houses.reduce((s, h) => ({ bytes: s.bytes + h.bytes, windows: s.windows + h.windows, rings: s.rings + h.rings.length }), { bytes: 0, windows: 0, rings: 0 });

  /* ---------- What the graphics chip does ---------- */
  const HEAD = `#version 300 es
precision highp float;
`, MOVE = `uniform mat4 uM; uniform float uGrow;
float up(float wait) { float t = clamp(uGrow * 1.7 - wait * .7, 0., 1.); return t * t * (3. - 2. * t); }`;
  const WALLS = [`${HEAD}${MOVE}
in vec3 aP, aN; in vec2 aU, aW; in vec4 aG; in vec4 aK; in vec2 aI; in vec3 aC;
out vec3 vN; out vec2 vU; out float vY; flat out vec2 vW; flat out vec4 vG, vK; flat out float vI; flat out vec3 vC;
void main() { vN = aN; vU = aU; vW = aW; vG = aG; vK = aK; vI = aI.x; vC = aC; vY = aP.y; gl_Position = uM * vec4(aP.x, aP.y * up(aI.y), aP.z, 1.); }`,
  `${HEAD}
in vec3 vN; in vec2 vU; in float vY; flat in vec2 vW; flat in vec4 vG, vK; flat in float vI; flat in vec3 vC;
uniform float uColour, uWindows, uNight, uPick; uniform vec3 uSun; uniform vec4 uGlass[8]; out vec4 o;
float h1(vec2 p) { uvec2 q = floatBitsToUint(p + 0.); uint n = (q.x ^ (q.x >> 15)) * 1597334673u ^ (q.y ^ (q.y >> 13)) * 3812015801u; n ^= n >> 15; n *= 2246822519u; n ^= n >> 13; return float(n >> 8) * 5.9604645e-8; }
float box(float x, float a, float b, float w) { float s = clamp((x - a) / w + .5, 0., 1.) - clamp((x - b) / w + .5, 0., 1.); return mix(s, b - a, smoothstep(.35, 1., w)); }
void main() {
  bool roof = vK.x > 3.5; vec3 N = normalize(vN); float a = vK.z, b = vK.w;
  vec3 base = mix(vec3(.10, .17, .40), pow(vC, vec3(2.2)), uColour);
  if (roof) base = mix(base * 1.25, base * .45 + .10 + .10 * h1(vec2(a, b)), uColour);
  vec3 light = mix(vec3(.30, .34, .44) + vec3(.10, .12, .16) * N.y + vec3(1.02, .95, .82) * max(dot(N, uSun), 0.), vec3(.030, .042, .085) + vec3(.02, .03, .06) * max(N.y, 0.), uNight);
  vec3 col = base * light * mix(1., .72 + .28 * smoothstep(0., 26., vY), 1. - uNight * .5), glow = vec3(0.);
  if (!roof) {
    float cw = vW.x / vG.x, fh = (vW.y - vG.z - vG.w) / max(vG.y, 1.), cx = vU.x / cw, cy = (vU.y - vG.z) / fh, fx = fwidth(vU.x) / cw, fy = fwidth(vU.y) / fh;
    vec2 id = vec2(floor(cx) + a * 3., floor(cy) + b * 2.); vec4 w = uGlass[int(vK.y + .5)];
    float on = step(.5, vG.y) * step(vG.z, vU.y) * step(vU.y, vW.y - vG.w);
    if (vK.x > 1.5) { w = vec4(.36, .64, .30, .74); on *= step(.66, h1(vec2(floor(cx) * 1.7 + a, 3.))) * step(.2, h1(id)); }
    float r1 = h1(id * .137 + .3), r2 = h1(id * .731 + 1.9), win = box(fract(cx), w.x, w.y, fx) * box(fract(cy), w.z, w.w, fy) * on;
    float shop = step(vU.y, vG.z * .78) * step(.5, vG.z) * step(.5, vK.x) * step(vK.x, 1.5) * step(vG.z * .12, vU.y) * box(fract(vU.x / 6.), .06, .94, fwidth(vU.x) / 6.);
    float lit = step(mix(.80, .58, a / 255.), r2) * step(.18, h1(vec2(floor(cy) * .31, a * .17)));
    vec3 warm = mix(vec3(1., .66, .30), vec3(.80, .90, 1.), step(.72, h1(id * .37)) * .5);
    float sky = .35 + .65 * smoothstep(0., 120., vY);
    vec3 glass = mix(vec3(.035, .055, .09) + vec3(.10, .16, .25) * sky * (.35 + .65 * r1), vec3(.004, .007, .016), uNight);
    float show = max(win, shop) * uWindows;
    col = mix(col, glass, show); glow += warm * lit * (.25 + .75 * r1) * win * uWindows * uNight * 1.5 + vec3(1., .74, .42) * shop * uWindows * uNight * .55;
    col += vec3(1., .72, .42) * base * uNight * .30 * exp(-vY / 7.);
  }
  if (abs(vI - uPick) < .5) { col = mix(col, vec3(.95, .62, .16) * (light * .8 + .12), .5); }
  col += glow; o = vec4(pow(col / (1. + col * .18), vec3(1. / 2.2)), 1.);
}`];
  const LINES = [`${HEAD}${MOVE}
in vec4 aP; uniform float uSize; void main() { gl_Position = uM * vec4(aP.x, aP.y * up(aP.w) + .15, aP.z, 1.); gl_Position.z -= .0012 * gl_Position.w; gl_PointSize = uSize; }`,
  `${HEAD}
uniform vec4 uColor; uniform float uRound; out vec4 o; void main() { float a = 1.; if (uRound > .5) { a = 1. - smoothstep(.34, .5, length(gl_PointCoord - .5)); } o = vec4(uColor.rgb, uColor.a * a); }`];
  const FLOOR = [`${HEAD}
in vec2 aP; uniform mat4 uM; out vec2 vP; void main() { vP = aP; gl_Position = uM * vec4(aP.x, 0., aP.y, 1.); }`,
  `${HEAD}
in vec2 vP; uniform float uNight; out vec4 o; void main() { float d = length(vP) / 250.; vec2 g = abs(fract(vP / 25. + .5) - .5) / fwidth(vP / 25.); float l = (1. - smoothstep(0., 1.2, min(g.x, g.y))) * .35;
  vec3 c = mix(vec3(.027, .043, .106), mix(vec3(.082, .118, .235), vec3(.075, .085, .15), uNight) + l * .06, 1. - smoothstep(.55, 1., d)); o = vec4(c, 1.); }`];

  let yaw = 2.86, tilt = 0.5, pick = -1, grow = 0, colour = 0, glass = 0, night = 0, pts = 1, aim = { grow: 0, colour: 0, glass: 0, night: 0, pts: 1 }, held = false, spin = 0.1, M = null, eye = null;
  const T = {};
  const city = stage(el('city'), (w) => (w < 520 ? 1.02 : 0.74), paint, '3d'), g = city.g;
  if (!g) { el('city').remove(); el('steps').remove(); el('told').textContent = 'This picture is in 3D, and 3D is switched off in this browser. The rest of the page works.'; }
  else {
    const program = ([vs, fs], names) => {
      const p = g.createProgram();
      for (const [kind, src] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]]) { const s = g.createShader(kind); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s)); g.attachShader(p, s); }
      g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p));
      return { p, u: Object.fromEntries(names.map((n) => [n, g.getUniformLocation(p, n)])) };
    };
    const buffer = (data) => { const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, data, g.STATIC_DRAW); return b; };
    const array = (p, parts) => { // parts: [name, buffer, how many numbers, bytes to the next one, where it starts]
      const a = g.createVertexArray(); g.bindVertexArray(a);
      for (const [name, b, n, stride = 0, at = 0, type = g.FLOAT] of parts) { const k = g.getAttribLocation(p, name); if (k < 0) continue; g.bindBuffer(g.ARRAY_BUFFER, b); g.enableVertexAttribArray(k); g.vertexAttribPointer(k, n, type, type !== g.FLOAT, stride, at); }
      g.bindVertexArray(null); return a;
    };
    T.walls = program(WALLS, ['uM', 'uGrow', 'uColour', 'uWindows', 'uNight', 'uPick', 'uSun', 'uGlass']); T.lines = program(LINES, ['uM', 'uGrow', 'uColor', 'uSize', 'uRound']); T.floor = program(FLOOR, ['uM', 'uNight']);
    const vb = buffer(new Float32Array(v)), cb = buffer(new Uint8Array(color)), S = FLOATS * 4;
    T.a = array(T.walls.p, [['aP', vb, 3, S, 0], ['aN', vb, 3, S, 12], ['aU', vb, 2, S, 24], ['aW', vb, 2, S, 32], ['aG', vb, 4, S, 40], ['aK', vb, 4, S, 56], ['aI', vb, 2, S, 72], ['aC', cb, 3, 0, 0, g.UNSIGNED_BYTE]]);
    T.e = array(T.lines.p, [['aP', buffer(new Float32Array(edge)), 4]]); T.s = array(T.lines.p, [['aP', buffer(new Float32Array(spots)), 4]]);
    T.f = array(T.floor.p, [['aP', buffer(new Float32Array([-260, -260, 260, -260, -260, 260, 260, 260])), 2]]);
    g.enable(g.DEPTH_TEST); g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA); g.clearColor(7 / 255, 11 / 255, 27 / 255, 1);
  }
  // The camera goes round the middle on a circle and always looks at it. T.x, T.y and T.z are its right, up and back.
  // It comes as close as it can: far enough that no house leaves the picture on the whole way round.
  const box = { x: 0, lo: 9, hi: -9 };
  for (let a = 0; a < 6.3; a += 0.2) for (const h of houses) for (const [x, y] of h.rings[0]) for (const z of [0, h.top]) {
    const r = Math.cos(a) * x + Math.sin(a) * y, d = Math.cos(a) * y - Math.sin(a) * x, c = Math.cos(0.5), s = Math.sin(0.5), deep = 640 - ((z - 34) * s + d * c), u = ((z - 34) * c - d * s) / deep;
    box.x = Math.max(box.x, Math.abs(r / deep)); box.lo = Math.min(box.lo, u); box.hi = Math.max(box.hi, u);
  }
  function camera(w, h) {
    const far = 640, at = [0, 34, 0], c = Math.cos(tilt); eye = [Math.sin(yaw) * c * far, at[1] + Math.sin(tilt) * far, Math.cos(yaw) * c * far];
    const norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], d3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const z = norm(eye.map((x, i) => x - at[i])), x = norm(cross([0, 1, 0], z)), y = cross(z, x), n = 60, r = 1200, V = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -d3(x, eye), -d3(y, eye), -d3(z, eye), 1];
    const fy = Math.min(1.9 / (box.hi - box.lo), 0.96 / box.x * w / h); T.lift = -(box.hi + box.lo) / 2 * fy;
    const P = [fy * h / w, 0, 0, 0, 0, fy, 0, 0, 0, -T.lift, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0];
    M = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) M[i * 4 + j] += P[k * 4 + j] * V[i * 4 + k];
    T.x = x; T.y = y; T.z = z; T.px = P[0]; T.py = P[5];
  }
  function paint(gl, w, h) {
    if (!T.a) return;
    camera(w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(T.floor.p); gl.uniformMatrix4fv(T.floor.u.uM, false, M); gl.uniform1f(T.floor.u.uNight, night); gl.depthMask(false); gl.bindVertexArray(T.f); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true);
    const u = T.walls.u; gl.useProgram(T.walls.p); gl.uniformMatrix4fv(u.uM, false, M); gl.uniform1f(u.uGrow, grow); gl.uniform1f(u.uColour, colour); gl.uniform1f(u.uWindows, glass); gl.uniform1f(u.uNight, night); gl.uniform1f(u.uPick, pick); gl.uniform3f(u.uSun, -0.50, 0.66, -0.56); gl.uniform4fv(u.uGlass, WINDOW.flat());
    gl.bindVertexArray(T.a); gl.drawArrays(gl.TRIANGLES, 0, v.length / FLOATS);
    const l = T.lines.u, k = gl.drawingBufferWidth / w; gl.useProgram(T.lines.p); gl.uniformMatrix4fv(l.uM, false, M); gl.uniform1f(l.uGrow, grow); gl.enable(gl.BLEND);
    gl.uniform4f(l.uColor, .62, .78, 1, .55 - .37 * colour - .1 * night); gl.uniform1f(l.uRound, 0); gl.bindVertexArray(T.e); gl.drawArrays(gl.LINES, 0, edge.length / 4);
    if (pts > 0.02) { gl.uniform4f(l.uColor, .95, .81, .49, pts); gl.uniform1f(l.uRound, 1); gl.uniform1f(l.uSize, (w < 520 ? 4.5 : 6) * k); gl.bindVertexArray(T.s); gl.drawArrays(gl.POINTS, 0, corners); }
    gl.disable(gl.BLEND);
  }
  // Which house is under this point of the picture: the first triangle that a line from the eye goes through.
  function under(p) {
    const a = (p.x / city.w * 2 - 1) / T.px, b = (1 - p.y / city.h * 2 - T.lift) / T.py, d = [0, 1, 2].map((i) => T.x[i] * a + T.y[i] * b - T.z[i]), lift = clamp(grow, 0, 1);
    let best = -1, near = Infinity;
    for (const { i, tri } of solid) {
      const [A, B, Q] = tri.map((q) => [q[0], q[1] * lift, q[2]]), e1 = B.map((x, k) => x - A[k]), e2 = Q.map((x, k) => x - A[k]), X = (m, n) => [m[1] * n[2] - m[2] * n[1], m[2] * n[0] - m[0] * n[2], m[0] * n[1] - m[1] * n[0]], dt = (m, n) => m[0] * n[0] + m[1] * n[1] + m[2] * n[2];
      const h = X(d, e2), det = dt(e1, h); if (Math.abs(det) < 1e-7) continue;
      const s = eye.map((x, k) => x - A[k]), u = dt(s, h) / det, q = X(s, e1), w = dt(d, q) / det, t = dt(e2, q) / det;
      if (u >= 0 && w >= 0 && u + w <= 1 && t > 0 && t < near) { near = t; best = i; }
    }
    return best;
  }

  /* ---------- The buttons ---------- */
  const size = [houses.length * 9 + all.rings * 2 + corners * 4, houses.length * 4, houses.length * 6 + corners, 0, 0], sum = (n) => size.slice(0, n).reduce((a, b) => a + b, 0);
  const TELL = {
    1: () => `<b>${houses.length} pieces of building and ${num(corners)} corners.</b> The file needs ${num(sum(1))} bytes for that.`,
    2: () => `<b>How high is each one?</b> Two more numbers for every piece, its top and its foot. Now it is ${num(sum(2))} bytes.`,
    3: () => `<b>A colour, one of eight kinds, and what stands behind each wall.</b> That makes ${num(sum(3))} bytes, and the file has nothing more to say.`,
    4: () => `<b>${num(all.windows)} windows.</b> Not one of them is in the file. The computer worked them all out, so it is still ${num(sum(4))} bytes.`,
    5: () => `<b>Who still has the light on?</b> That isn't in the file either. Still ${num(sum(5))} bytes. One photo of this corner from your phone would be about 600 times as big.`,
  };
  const AIM = { 1: { grow: 0, colour: 0, glass: 0, night: 0, pts: 1 }, 2: { grow: 1, colour: 0, glass: 0, night: 0, pts: 0.55 }, 3: { grow: 1, colour: 1, glass: 0, night: 0, pts: 0 }, 4: { grow: 1, colour: 1, glass: 1, night: 0, pts: 0 }, 5: { grow: 1, colour: 1, glass: 1, night: 1, pts: 0 } };
  function run(dt) { // Everything moves towards the step that is pressed, and the city turns slowly until somebody touches it.
    const to = (a, b, s) => (Math.abs(a - b) < s * dt ? b : a + Math.sign(b - a) * s * dt);
    grow = to(grow, aim.grow, 0.62); colour = to(colour, aim.colour, 1.4); glass = to(glass, aim.glass, 1.2); night = to(night, aim.night, 0.9); pts = to(pts, aim.pts, 1.2);
    if (!held) yaw += spin * dt;
    return spin > 0 || grow !== aim.grow || colour !== aim.colour || glass !== aim.glass || night !== aim.night || pts !== aim.pts;
  }
  if (g) {
    picks(el('steps'), (k) => {
      aim = AIM[k]; pick = -1; el('told').innerHTML = TELL[k]();
      if (calm.matches) { ({ grow, colour, glass, night, pts } = aim); city.draw(); } else city.play(run);
    });
    el('told').innerHTML = TELL[1](); if (calm.matches) spin = 0; else city.play(run);
    // A finger or the mouse turns the city. A short press without moving is a tap on a house.
    let from = null, moved = 0; const c = el('city'); c.style.touchAction = 'pan-y'; c.style.cursor = 'grab';
    c.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY }; moved = 0; held = true; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', (e) => { if (!from) return; const dx = e.clientX - from.x, dy = e.clientY - from.y; moved += Math.abs(dx) + Math.abs(dy); if (moved > 6) spin = 0; yaw -= dx * 0.008; if (e.pointerType === 'mouse') tilt = clamp(tilt + dy * 0.005, 0.16, 1.45); from = { x: e.clientX, y: e.clientY }; city.draw(); });
    for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, () => { from = null; held = false; });
    c.addEventListener('click', (e) => {
      if (moved > 6) return;
      const i = under(city.at(e)); spin = 0; pick = i === pick ? -1 : i;
      if (pick >= 0) tellHouse(houses[pick]);
      city.draw();
    });
    c.addEventListener('keydown', (e) => { const d = { ArrowLeft: 0.12, ArrowRight: -0.12 }[e.key]; if (d) { e.preventDefault(); spin = 0; yaw += d; city.draw(); } });
  }
  function tellHouse(h) {
    const name = h.id === FLATIRON ? 'The Flatiron Building' : 'This one', lift = h.foot > 0 ? `from ${num(h.foot, h.foot % 1 ? 1 : 0)} to ${num(h.top, h.top % 1 ? 1 : 0)} metres up` : `${num(h.top, h.top % 1 ? 1 : 0)} metres high`;
    el('told').innerHTML = `<b>${name}:</b> ${h.corners} corners, ${lift}, ${KINDS[h.kind]}. That is all, in ${h.bytes} bytes. Its ${num(h.windows)} windows are worked out.`;
  }

  /* ---------- One house written in three ways ---------- */
  const iron = houses.find((h) => h.id === FLATIRON), at = iron.rings[0].map(([x, y]) => [Math.round(x * 10) + midX, Math.round(y * 10) + midY]);
  const KX = Math.cos(40.7484 * Math.PI / 180) * 1113200, sign = (n) => (n < 0 ? '−' : '') + num(Math.abs(n)), plus = (n) => (n < 0 ? '−' : n ? '+' : '') + num(Math.abs(n));
  const WAYS = {
    map: { size: at.reduce((s, [x, y]) => s + `[${(-73.98566 + x / KX).toFixed(6)},${(40.7484 + y / 1111320).toFixed(6)}],`.length, 0), show: at.map(([x, y]) => `[${(-73.98566 + x / KX).toFixed(6)},${(40.7484 + y / 1111320).toFixed(6)}]`), tell: (n) => `This is how maps are usually passed around: degrees, written as text. <b>${n} bytes</b> for twelve corners.` },
    whole: { size: at.length * 8, show: at.map(([x, y]) => `${sign(x)} ${sign(y)}`), tell: (n) => `Whole numbers, counted in steps of 10 centimetres from the Empire State Building. Four bytes for each number, <b>${n} bytes</b> in all.` },
    steps: { size: 8 + at.length * 4, show: at.map(([x, y], i) => (i ? `${plus(x - at[i - 1][0])} ${plus(y - at[i - 1][1])}` : `${sign(x)} ${sign(y)}`)), tell: (n) => `Only the first corner says where it is. The others say how far to go from the one before. <b>${n} bytes.</b>` },
  };
  let way = 'map', step = 0, clock = 0;
  const plan = stage(el('plan'), (w) => (w < 520 ? 0.62 : 0.42), (c, w, h) => {
    // The house lies on its side here, because it is long and thin.
    const [a, b] = [at[4], [(at[0][0] + at[9][0]) / 2, (at[0][1] + at[9][1]) / 2]], ang = Math.atan2(a[1] - b[1], a[0] - b[0]), turn = at.map(([x, y]) => [x * Math.cos(-ang) - y * Math.sin(-ang), -(x * Math.sin(-ang) + y * Math.cos(-ang))]);
    const xs = turn.map((p) => p[0]), ys = turn.map((p) => p[1]), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], pad = w < 520 ? 34 : 48, k = Math.min((w - pad * 2) / (x1 - x0), (h - pad * 2) / (y1 - y0)), pts2 = turn.map(([x, y]) => [w / 2 + (x - (x0 + x1) / 2) * k, h / 2 + (y - (y0 + y1) / 2) * k]);
    c.fillStyle = 'rgba(47, 107, 255, .16)'; c.beginPath(); pts2.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.closePath(); c.fill(); line(c, [...pts2, pts2[0]], C.cyan, 2);
    if (way === 'steps') { const q = pts2.slice(0, step + 1); line(c, q, C.gold, 3.5); }
    pts2.forEach((p, i) => dot(c, ...p, i === step ? 7 : 4, i === step ? C.gold : i < step && way === 'steps' ? C.gold : C.ice));
    const mx = w / 2, my = h / 2, p = pts2[step], d = Math.hypot(p[0] - mx, p[1] - my) || 1; text(c, String(step + 1), clamp(p[0] + (p[0] - mx) / d * 20, 12, w - 12), clamp(p[1] + (p[1] - my) / d * 20, 12, h - 12), { size: 15, weight: 600, align: 'center', color: C.gold });
    text(c, 'From above, 60 m long', w / 2, h / 2, { size: w < 520 ? 11 : 13, align: 'center', color: C.muted });
  });
  function list() {
    el('numbers').replaceChildren(...WAYS[way].show.flatMap((t, i) => { const s = document.createElement('span'); s.textContent = t; return i ? [' ', s] : [s]; }));
    el('size').innerHTML = WAYS[way].tell(num(WAYS[way].size)); mark();
  }
  function mark() { [...el('numbers').children].forEach((s, i) => s.classList.toggle('now', i === step)); }
  picks(el('ways'), (k) => { way = k; step = 0; clock = 0; list(); plan.draw(); });
  list();
  if (!calm.matches) plan.play((dt) => { clock += dt; const n = Math.floor(clock / 0.8) % (at.length + 1); if (n < at.length && n !== step) { step = n; mark(); } });
});
