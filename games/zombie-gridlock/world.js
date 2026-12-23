/* Zombie Gridlock, everything that is drawn.
   The city was built and lit in Blender. What comes here is the shape of 98 kinds of things (parts.js), a plan that says where
   they stand (plan.js) and pictures of the light: one of the ground, one of all walls, and one that says how much light comes
   from five sides at every half metre, for everything that stands free or walks around.
   At the start the plan is turned into one long list of triangles, cut into 96 blocks, so the whole city takes about ten draw calls.
   People are tables: every frame of every move is stored in a picture and picked in the vertex shader.
   A frame is drawn in four steps: the mirror image for the wet streets, the city, the glow around bright things, and the colours. */
function createWorld(canvas, base) {
  const T = THREE, PLAN = window.GRIDLOCK_PLAN, PARTS = window.GRIDLOCK_PARTS, MEN = window.GRIDLOCK_PEOPLE, LIGHT = window.GRIDLOCK_LIGHT, ROOF = PLAN.roof;
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = T.LinearSRGBColorSpace; renderer.setClearColor(0x000000, 1); renderer.autoClear = false; renderer.info.autoReset = false;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(40, 16 / 9, 1.5, 120), city = new T.Group(), roof = new T.Group(); scene.add(city, roof); roof.visible = false;
  const small = matchMedia('(pointer: coarse)').matches, tight = (navigator.deviceMemory || 8) <= 4; // Little memory: smaller pictures.

  // ---------- files
  const wait = [], loader = new T.ImageLoader(), all = []; let done = 0, total = 0, onLoad = () => {};
  const picture = (name) => { total++; return new Promise((ok, bad) => loader.load(base + name, (im) => { done++; onLoad(done / total * .7); ok(im); }, undefined, () => bad(new Error('Could not load ' + name)))); };
  const bytes = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
  const u16 = (s) => new Uint16Array(bytes(s)), i8 = (s) => new Int8Array(bytes(s)), u8 = (s) => new Uint8Array(bytes(s));
  function tex(name, srgb, max = 0, mips = true) {
    const cap = tight ? max : small ? max * 1.5 : 0; // Phones show fewer pixels, so they need smaller pictures.
    const t = new T.Texture(); all.push(t); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.generateMipmaps = mips; t.minFilter = mips ? T.LinearMipmapLinearFilter : T.LinearFilter; t.magFilter = T.LinearFilter;
    t.anisotropy = mips ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;
    wait.push(picture(name).then((im) => { t.image = im; if (cap && im.width > cap) { const c = document.createElement('canvas'); c.width = cap; c.height = Math.round(im.height * cap / im.width); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); t.image = c; } t.needsUpdate = true; }));
    return t;
  }
  function stack(name, srgb) { // Sixteen pictures above each other in one file become the sixteen layers of one texture.
    const t = new T.DataArrayTexture(new Uint8Array(16 * 4), 1, 1, 4); t.format = T.RGBAFormat; t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); all.push(t);
    wait.push(picture(name).then((im) => { const s = tight ? im.width / 2 : im.width, d = new Uint8Array(s * s * 4 * 16), c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; for (let i = 0; i < 16; i++) { x.drawImage(im, 0, i * im.width, im.width, im.width, 0, 0, s, s); d.set(x.getImageData(0, 0, s, s).data, i * s * s * 4); } t.image = { data: d, width: s, height: s, depth: 16 }; t.needsUpdate = true; }));
    return t;
  }
  const lut = new T.Data3DTexture(new Uint8Array(32 * 32 * 32 * 4), 32, 32, 32); lut.format = T.RGBAFormat; lut.minFilter = lut.magFilter = T.LinearFilter; lut.unpackAlignment = 1;
  wait.push(picture('lut.png').then((im) => { const c = document.createElement('canvas'); c.width = 1024; c.height = 32; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const p = x.getImageData(0, 0, 1024, 32).data, o = lut.image.data; for (let g = 0; g < 32; g++) for (let i = 0; i < 1024; i++) { const s = (g * 1024 + i) * 4, d = (((i >> 5) * 32 + g) * 32 + (i & 31)) * 4; o[d] = p[s]; o[d + 1] = p[s + 1]; o[d + 2] = p[s + 2]; o[d + 3] = 255; } lut.needsUpdate = true; }));

  // ---------- what all shaders share
  const BRIGHT = 1.75; // How strong the baked light is.
  const LAMPS = 6, NB = PLAN.buildings.length, cutData = new Float32Array((NB + 1) * 4).fill(99), tCut = new T.DataTexture(cutData, NB + 1, 1, T.RGBAFormat, T.FloatType); tCut.needsUpdate = true;
  const place = (tag, a, ph, pw) => ({ tG: { value: tex('light-' + tag + 'ground.webp', false, 0, true) }, tP: { value: tex('light-' + tag + 'spots.webp', false, 0, false) }, rG: { value: LIGHT[tag + 'ground'] * BRIGHT }, rP: { value: LIGHT[tag + 'spots'] * BRIGHT }, area: { value: new T.Vector4(...a) }, spots: { value: new T.Vector2(pw, ph) } });
  const [ax0, az0, ax1, az1] = PLAN.area, inCity = place('', [ax0, az0, 1 / (ax1 - ax0), 1 / (az1 - az0)], PLAN.probe[1], PLAN.probe[0]), onTop = place('roof', [ROOF.x - ROOF.X, ROOF.z - ROOF.Y, 1 / (2 * ROOF.X), 1 / (2 * ROOF.Y)], ROOF.Y * 4, ROOF.X * 4);
  const here = {}; for (const k in inCity) here[k] = { value: inCity[k].value }; // The place you are in now: people and loose things use its light.
  const grain = (() => { const d = new Uint16Array(65536); let s = 12345; for (let i = 0; i < 65536; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = T.DataUtils.toHalfFloat((s >>> 8) / 16777216); } const t = new T.DataTexture(d, 256, 256, T.RedFormat, T.HalfFloatType); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t; })(); // Random numbers for clouds, puddles and flames.
  const U = {
    res: { value: new T.Vector2(1, 1) }, time: { value: 0 }, fine: { value: 1 }, tT: { value: stack('tiles.webp', true) }, tB: { value: stack('bumps.webp') }, tA: { value: tex('atlas.webp', true, 2048) }, tW: { value: tex('light-walls.webp', false, 0, true) }, rW: { value: LIGHT.walls * BRIGHT }, tCut: { value: tCut },
    lp: { value: Array.from({ length: LAMPS }, () => new T.Vector4(0, -99, 0, 1)) }, lc: { value: Array.from({ length: LAMPS }, () => new T.Vector3()) }, torch: { value: new T.Vector4(0, -99, 0, 9) }, torchTo: { value: new T.Vector3(0, 0, -1) }, torchCol: { value: new T.Vector3() },
    hole: { value: new T.Vector4(0, 0, 0, 0) }, flip: { value: 1 }, tS: { value: null }, tR: { value: grain }, torchMat: { value: new T.Matrix4() }, casts: { value: 0 }, tM: { value: null }, wetness: { value: 1 }, power: { value: 1 }, gate: { value: new T.Vector4() }, shade: { value: 1 },
  };
  const SIZE = 'const float SIZE[16] = float[16](4., 3., 2.4, 3., 3., 4., 2., 2., 2., 2., 4., 3., 1., 2., 4., 1.5);';
  // pool(): light falls in pools. Weak light turns to black, strong light keeps its colour.
  const COMMON = `precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler3D; precision highp sampler2DShadow;
    uniform vec2 res; uniform float time, fine, flip;
    uniform sampler2D tG, tP; uniform float rG, rP; uniform vec4 area; uniform vec2 spots;
    vec3 un(vec3 c, float r){ return c * c * r; }
    vec3 pool(vec3 l){ float m = max(l.r, max(l.g, l.b)), g = dot(l, vec3(.33)); return max(mix(vec3(g), l, 1.22), 0.) * m / (m + .34); }`;
  const LIT = `uniform vec4 lp[${LAMPS}], torch; uniform vec3 lc[${LAMPS}], torchTo, torchCol; uniform sampler2DShadow tS; uniform sampler2D tR; uniform mat4 torchMat; uniform float casts;
    float beam(vec3 p, float soft){ // Does the flashlight reach p, or does something stand in between?
      if (casts < .5) return 1.; vec4 s = torchMat * vec4(p, 1.); if (s.w < .3) return 1.; vec3 u = s.xyz / s.w * .5 + .5; u.z -= .0012 / s.w; if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1. || u.z > 1.) return 1.;
      vec2 k = vec2(soft, -soft) / 1024.; return .25 * (texture(tS, u + vec3(k.xx, 0.)) + texture(tS, u + vec3(k.xy, 0.)) + texture(tS, u + vec3(k.yx, 0.)) + texture(tS, u + vec3(k.yy, 0.))); }
    float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float noise(vec2 p){ vec2 i = floor(p), f = p - i; return textureLod(tR, (i + f * f * (3. - 2. * f) + .5) / 256., 0.).r; }
    vec2 areaUv(vec2 p){ return (p - area.xy) * area.zw; }
    vec3 side(vec2 q, float k){ return un(textureLod(tP, vec2(q.x, (clamp(q.y, .5 / spots.y, 1. - .5 / spots.y) + k) / 5.), 0.).rgb, rP); } // 0 from above, then what faces east, west, south, north
    vec3 around(vec3 p, vec3 n, out vec3 key, out vec3 from){ // Light on something at p that faces n, and the brightest direction, for shine.
      vec2 q = areaUv(p.xz); vec3 u = side(q, 0.), x = side(q, n.x > 0. ? 1. : 2.), z = side(q, n.z > 0. ? 3. : 4.), w = n * n;
      vec3 a = abs(vec3(dot(x, vec3(1.)), dot(u, vec3(1.)), dot(z, vec3(1.)))) + 1e-4; from = normalize(a * vec3(clamp(n.x * 5., -1., 1.), 1., clamp(n.z * 5., -1., 1.))); key = max(max(u, x), z); key /= 1. + .45 * max(key.r, max(key.g, key.b));
      vec3 o = pool(w.x * x + w.z * z + w.y * (n.y > 0. ? u : (x + z) * .22) + (u + x + z) * .05); return o / (1. + .52 * max(o.r, max(o.g, o.b))) + vec3(.0016, .0022, .0026); }
    vec3 extra(vec3 p, vec3 n, float wrap){ vec3 o = vec3(0.); int m = fine > .5 ? ${LAMPS} : 3;
      for (int i = 0; i < m; i++) { vec3 d = lp[i].xyz - p; float q = dot(d, d), l = sqrt(q) + 1e-4, r = lp[i].w; o += lc[i] * max((dot(n, d) / l + wrap) / (1. + wrap), 0.) * max(0., 1. - q / (r * r)) / (1. + q * .5); }
      vec3 d = p - torch.xyz; float l = length(d) + 1e-4; d /= l; float c = dot(d, torchTo), t = smoothstep(.855, .97, c) * (.55 + .45 * smoothstep(.95, .995, c)) * pow(max(0., 1. - l / torch.w), 1.25) * smoothstep(.2, 1.1, l); wrap = max(wrap, .32);
      if (t > .002) o += torchCol * t * max((dot(n, -d) + wrap) / (1. + wrap), 0.) * beam(p + n * .035, 1.4);
      return o / (1. + .22 * max(o.r, max(o.g, o.b))); }
    vec3 glint(vec3 p, vec3 n, vec3 v, float e){ vec3 o = vec3(0.); int m = fine > .5 ? ${LAMPS} : 2; // Shine of the lights that move.
      for (int i = 0; i < m; i++) { vec3 d = lp[i].xyz - p; float q = dot(d, d), r = lp[i].w; if (q > r * r) continue; o += lc[i] * pow(max(dot(n, normalize(v + d * inversesqrt(q + 1e-4))), 0.), e) * max(0., 1. - q / (r * r)) / (1. + q * .35); } return o; }
    vec3 haze(vec3 c, vec3 p){ // Damp night air: far things fade, and near a lamp the air has the lamp's colour.
      vec2 q = areaUv(p.xz); float d = distance(cameraPosition, p), f = 1. - exp(-max(0., d - 20.) * .034), in_ = step(0., min(q.x, q.y)) * step(max(q.x, q.y), 1.); vec3 l = side(clamp(q, 0., 1.), 0.) * in_; l /= 1. + .5 * max(l.r, max(l.g, l.b));
      return c * (1. - f * .62) + (l * .075 + vec3(.0034, .0040, .0040)) * (f * .85 + .10); }
    vec3 mirrored(vec3 p, vec3 r){ // What a shiny thing at p shows in direction r: lamps near there, dark sky, far windows.
      vec2 q = areaUv(p.xz + r.xz * (1.2 + 3.4 * (1. - abs(r.y)))); vec3 s = side(q, 0.) * .55 + side(q, r.x > 0. ? 2. : 1.) * abs(r.x) * .5 + side(q, r.z > 0. ? 4. : 3.) * abs(r.z) * .5; s = s / (1. + .42 * max(s.r, max(s.g, s.b)));
      vec2 g = vec2(atan(r.z, r.x) * 7. + p.x * .22, r.y * 9. + p.z * .05), c = floor(g), f = fract(g) - .5; float h = hash(c + 3.), w = smoothstep(.40, .28, abs(f.x)) * smoothstep(.34, .22, abs(f.y)) * step(.72, h) * smoothstep(.75, .45, r.y) * smoothstep(-.02, .12, r.y);
      return s * (.35 + .65 * smoothstep(-.2, .5, r.y)) + vec3(.010, .016, .032) * (1. + r.y) + mix(vec3(1., .58, .24), vec3(.45, .75, 1.), step(.93, h)) * w * .55; }`;
  const mat = (vs, fs, u, o = {}) => { const { uni = inCity, ...p } = o; return new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: { ...U, ...uni, ...u }, vertexShader: COMMON + vs, fragmentShader: COMMON + LIT + '\nlayout(location = 0) out vec4 col;\n' + fs, ...p }); };

  // ---------- one long list of triangles
  const parts = {}; // Unpacks the shape of one kind of thing the first time it is used.
  function part(name) {
    if (parts[name]) return parts[name];
    const g = PARTS[name], n = g.n, q = u16(g.p), p = new Float32Array(n * 3), l = u8(g.l), uq = u16(g.uv), uv = new Float32Array(n * 2);
    for (let i = 0; i < n * 3; i++) p[i] = g.lo[i % 3] + q[i] / 65535 * (g.hi[i % 3] - g.lo[i % 3]);
    for (let i = 0; i < n; i++) { const pic = (l[i] & 31) === 16; uv[i * 2] = pic ? uq[i * 2] / 65535 : uq[i * 2] / 65535 * 16 - 8; uv[i * 2 + 1] = pic ? uq[i * 2 + 1] / 65535 : 8 - uq[i * 2 + 1] / 65535 * 16; }
    return parts[name] = { n, p, no: i8(g.no), uv, l, c: u8(g.c), e: u8(g.e), a: u8(g.a), i: u16(g.i), box: g.box, lo: g.lo, hi: g.hi };
  }
  const PICS = Object.values(PLAN.pics), PICN = Object.keys(PLAN.pics), sq = (v) => Math.round(Math.sqrt(Math.max(0, Math.min(1, v))) * 255);
  const own = Object.fromEntries(['roofac', 'vent', 'hut', 'tank', 'sky'].map((k) => [k, 1]));
  function soup(rows, blocks, extraQuads = []) { // rows: things from the plan. blocks: which block a thing at (x, z) belongs to.
    let nv = 0, ni = 0; for (const r of rows) { const g = part(PLAN.kinds[r[0]]); nv += g.n; ni += g.i.length; } nv += extraQuads.length * 4; ni += extraQuads.length * 6;
    const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), uv = new Float32Array(nv * 2), info = new Uint8Array(nv * 4), col = new Uint8Array(nv * 4), wuv = new Uint16Array(nv * 2), lists = new Map(); let v = 0;
    const list = (x, z) => { const k = blocks(x, z); if (!lists.has(k)) lists.set(k, { ix: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); return lists.get(k); };
    const wall = (sh, x, y, z) => { const s = PLAN.sheets[sh], [W, H] = PLAN.sheet, [ox, oz, dx, dz, L, h, rx, ry, w, hh] = s; const c = (q, m) => Math.max(.5 / m, Math.min(1 - .5 / m, q)); return sh % 5 === 4 ? [(rx + c((x - ox) / L, w) * w) / W, (ry + c((z - oz) / h, hh) * hh) / H] : [(rx + c(((x - ox) * dx + (z - oz) * dz) / L, w) * w) / W, (ry + c(1 - y / h, hh) * hh) / H]; };
    rows.forEach((r, id) => {
      const [k, x, z, turn, y, s, sx, sy, pic, em, tr, tg, tb, b, sh] = r, name = PLAN.kinds[k], g = part(name), c = Math.cos(turn), d = Math.sin(turn), S = s * sx, SY = s * sy, l = list(x, z), at = v, rect = pic >= 0 ? PICS[pic] : null, bright = name === 'sign' ? 4.2 : name === 'front' || name === 'sdoor' ? 2.0 : name === 'win' ? 1.5 : 1;
      for (let i = 0; i < g.n; i++, v++) {
        const X = g.p[i * 3] * S, Y = g.p[i * 3 + 1] * SY, Z = g.p[i * 3 + 2] * s, wx = x + X * c + Z * d, wy = y + Y, wz = z - X * d + Z * c, lay = g.l[i] & 31, mine = g.l[i] & 32 && tr >= 0, p3 = v * 3, p4 = v * 4;
        pos[p3] = wx; pos[p3 + 1] = wy; pos[p3 + 2] = wz; const nx = g.no[i * 3], nz = g.no[i * 3 + 2]; nor[p4] = nx * c + nz * d; nor[p4 + 1] = g.no[i * 3 + 1]; nor[p4 + 2] = -nx * d + nz * c; nor[p4 + 3] = g.a[i] >> 1;
        const pc = lay === 16; if (pc && rect) { uv[v * 2] = rect[0] + g.uv[i * 2] * (rect[2] - rect[0]); uv[v * 2 + 1] = rect[3] - g.uv[i * 2 + 1] * (rect[3] - rect[1]); } else { uv[v * 2] = g.uv[i * 2]; uv[v * 2 + 1] = g.uv[i * 2 + 1]; }
        info[p4] = pc && !rect ? 8 : lay; info[p4 + 1] = b + 1; info[p4 + 2] = (id * 37) % 256; info[p4 + 3] = sh >= 0 ? 1 : 0;
        col[p4] = mine ? sq(tr) : g.c[i * 3]; col[p4 + 1] = mine ? sq(tg) : g.c[i * 3 + 1]; col[p4 + 2] = mine ? sq(tb) : g.c[i * 3 + 2]; if (pc && !rect) col[p4] = col[p4 + 1] = col[p4 + 2] = 30;
        col[p4 + 3] = pc ? Math.min(255, g.e[i] * Math.max(0, em) * bright) : g.e[i] * (em < 0 ? 1 : em);
        if (sh >= 0) { const w = wall(sh, wx, wy, wz); wuv[v * 2] = w[0] * 65535; wuv[v * 2 + 1] = w[1] * 65535; }
        l.lo[0] = Math.min(l.lo[0], wx); l.hi[0] = Math.max(l.hi[0], wx); l.lo[1] = Math.min(l.lo[1], wy); l.hi[1] = Math.max(l.hi[1], wy); l.lo[2] = Math.min(l.lo[2], wz); l.hi[2] = Math.max(l.hi[2], wz);
      }
      for (let i = 0; i < g.i.length; i++) l.ix.push(at + g.i[i]);
    });
    for (const q of extraQuads) { // Walls and flat roofs of the buildings.
      const at = v, l = list((q.p[0][0] + q.p[2][0]) / 2, (q.p[0][2] + q.p[2][2]) / 2);
      q.p.forEach((p, i) => { pos.set(p, v * 3); nor.set([q.n[0] * 127, q.n[1] * 127, q.n[2] * 127, 127], v * 4); uv.set(q.uv[i], v * 2); info.set([q.lay, q.b + 1, 0, 1 + (q.wall ? 2 : 0)], v * 4); col.set([sq(q.t[0]), sq(q.t[1]), sq(q.t[2]), 0], v * 4); const w = wall(q.sh, ...p); wuv[v * 2] = w[0] * 65535; wuv[v * 2 + 1] = w[1] * 65535; for (let a = 0; a < 3; a++) { l.lo[a] = Math.min(l.lo[a], p[a]); l.hi[a] = Math.max(l.hi[a], p[a]); } v++; });
      l.ix.push(at, at + 1, at + 2, at, at + 2, at + 3);
    }
    const A = { position: new T.BufferAttribute(pos, 3), nor: new T.BufferAttribute(nor, 4, true), uv: new T.BufferAttribute(uv, 2), info: new T.BufferAttribute(info, 4), tone: new T.BufferAttribute(col, 4, true), wuv: new T.BufferAttribute(wuv, 2, true) };
    return [...lists.values()].map((l) => { const g = new T.BufferGeometry(); for (const k in A) g.setAttribute(k, A[k]); g.setIndex(new T.BufferAttribute(new Uint32Array(l.ix), 1)); g.boundingBox = new T.Box3(new T.Vector3(...l.lo), new T.Vector3(...l.hi)); g.boundingSphere = g.boundingBox.getBoundingSphere(new T.Sphere()); return g; });
  }
  const WORLDVS = (o) => `uniform sampler2D tCut; in vec4 nor, info, tone; in vec2 wuv; out vec2 vu, vw; out vec3 wp, lq, vn; out vec4 vt; flat out vec3 vi; out float low, vz;
    void main(){ vec3 p = position; vu = uv; vw = wuv; low = 0.; ${o.inst ? '' : `if (info.y > .5) { float h = texelFetch(tCut, ivec2(int(info.y + .5), 0), 0).r; if (p.y > h) { float q = h + (p.y - h) * .004; low = clamp((p.y - h) * .8, 0., 1.); if (info.w > 2.5) vu.y *= q / p.y; p.y = q; } }`}
      vt = vec4(tone.rgb * tone.rgb, tone.a); vi = vec3(info.x, info.z, info.w); ${o.inst ? 'vec4 w = instanceMatrix * vec4(p, 1.); lq = w.xyz; vn = normalize(mat3(instanceMatrix) * nor.xyz); vt.a *= more.a; if (more.r >= 0.) vt.rgb = more.rgb;' : 'vec4 w = modelMatrix * vec4(p, 1.); lq = p; vn = nor.xyz;'} vu = vu; low = min(low, 1.); wp = w.xyz; ao_ = nor.w * 2.;
      ${o.mirror ? 'w.y = -w.y;' : ''} vec4 v = viewMatrix * w; vz = -v.z; gl_Position = projectionMatrix * v; }`.replace('out float low, vz;', 'out float low, vz, ao_;' + (o.inst ? ' in vec4 more;' : ''));
  const GATE = 'if (gate.w > .5 && lq.y < gate.z && lq.x > gate.x && lq.x < gate.y && lq.z > -28.5 && lq.z < -27.8) discard;'; // Here the wall is open, for the garage door that moves (film.js).
  const WORLDFS = (o) => `uniform vec4 gate; uniform sampler2DArray tT, tB; uniform sampler2D tA, tW; uniform float rW, power; uniform vec4 hole; in vec2 vu, vw; in vec3 wp, lq, vn; in vec4 vt; flat in vec3 vi; in float low, vz, ao_;
    void main(){ int lay = int(vi.x + .5); vec3 n = normalize(vn), a; float rough = .5, shine = 0.;
      ${o.inst ? '' : GATE}
      ${o.mirror || o.inst ? '' : 'if (hole.z > 0. && vz < hole.w && lq.y > 1.9) { float d = length(gl_FragCoord.xy - hole.xy) / hole.z; if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) > smoothstep(.62, 1., d)) discard; }'}
      vec3 geo = n;
      if (lay == 16) { vec4 q = texture(tA, vu${o.mirror ? ', 1.' : ''}); if (q.a < .5) discard; a = q.rgb * vt.rgb; rough = .5; }
      else if (lay == 17) { a = vt.rgb * .45; rough = .10; shine = .7; }
      else if (lay == 18) { vec3 d = texture(tT, vec3(vu, 8.)).rgb * 2.; float dust = noise(lq.xz * 2.3) * .6 + noise(lq.xz * 7.1 + lq.y * 5.) * .4; a = vt.rgb * mix(vec3(1.), d, .22); a = mix(a, vec3(.16, .135, .11), smoothstep(.26, .72, dust) * .62 * (.4 + .6 * max(n.y, 0.))); a = min(a, vec3(.26)) * .40; a = mix(a, vec3(.070, .034, .018), smoothstep(.62, .74, noise(lq.xz * 3.1 + lq.y * 2.3) * .42 + noise(lq.xz * 13. + lq.y * 11.) * .38 + noise(lq.zx * 31. + lq.y * 23.) * .20 + .10 * (1. - smoothstep(.2, .8, lq.y))) * .75); rough = .34 + .40 * smoothstep(.30, .75, dust); shine = .22; }
      else { a = texture(tT, vec3(vu, vi.x)${o.mirror ? ', 1.5' : ''}).rgb * 2. * vt.rgb;
        ${o.mirror ? '' : `if (fine > .5) { vec3 dx = dFdx(wp), dy = dFdy(wp); vec2 ux = dFdx(vu), uy = dFdy(vu); vec3 t = dx * uy.y - dy * ux.y, b = dy * ux.x - dx * uy.x; float k = inversesqrt(max(dot(t, t), dot(b, b)) + 1e-14); vec3 m = texture(tB, vec3(vu, vi.x)).xyz; rough = m.z; m.xy = m.xy * 2. - 1.; n = normalize(n + (t * m.x - b * m.y) * k * (lay == 8 || lay == 15 ? .45 : 1.3)); }`}
        shine = lay == 15 ? .8 : lay == 8 ? .45 : lay == 13 || lay == 12 ? .25 : .05; }
      a = mix(vec3(dot(a, vec3(.3, .55, .15))) * vec3(1.05, 1., .92), a, ${o.inst ? '.95' : 'lay == 16 ? .80 : .50'}) * (lay == 18 ? .72 : lay == 16 ? .9 : .86);
      vec3 key, from, l;
      if (vi.z > .5) { key = pool(un(texture(tW, vw).rgb, rW)); l = key * (.80 + .35 * dot(n, geo) - .35 + .20 * max(n.y, 0.)) + vec3(.0014, .0018, .0022); from = normalize(geo + vec3(0., 1., 0.)); }
      else { l = around(lq + vec3(geo.x, 0., geo.z) * .35, n, key, from); float up = mix(1., .07, smoothstep(3.5, 4.5, lq.y)); l *= up; key *= up; }
      l *= ao_ * ao_ * .75 + .25;
      ${o.mirror ? '' : 'l += extra(wp, n, .15) * (.4 + .6 * ao_);'}
      vec3 c = a * l;
      ${o.mirror ? '' : `vec3 v = normalize(cameraPosition - wp), h = normalize(v + from); rough = max(rough, .22); float e = mix(150., 6., sqrt(rough)), f = .04 + .96 * pow(1. - max(dot(n, v), 0.), 5.);
      vec3 tone = lay == 15 ? a * 2. + .1 : vec3(1.);
      c += key * shine * (pow(max(dot(n, h), 0.), e) * (e * .05 + .4) * (lay == 17 ? .3 : 1.) + f * .35) * tone * .8; if (shine > .2) c += glint(wp, n, v, mix(260., 24., rough)) * shine * tone * (1.6 - rough);
      if (lay == 17 || lay == 18) { vec3 r = reflect(-v, n); c += mirrored(lq, r) * (lay == 17 ? .05 + .8 * f : (.03 + .5 * f) * (1.25 - rough)) * ao_; }`}
      float fl = vi.y < 22. ? step(.12, fract(sin(floor(time * (9. + vi.y)) * 12.9 + vi.y) * 4375.5)) * .8 + .2 : 1.;
      c += a * vt.a * 10. * fl * power;
      if (lq.y > 5.) { float up = max(geo.y, 0.) * smoothstep(5., 6., lq.y); c = mix(c, vec3(dot(c, vec3(.33))) * vec3(1.05, 1., .92), up * .75) * (1. - .62 * up); } // Roofs lie above the lamps.
      if (low > .01) c = mix(c, a * .030 + vec3(.0020, .0020, .0019), low * .95);
      ${o.mirror ? '' : 'c = haze(c, wp);'} col = vec4(c, 1.); }`;
  // ---------- the city
  const quads4 = [], TOW = PLAN.buildings.findIndex((b) => b[9] === 'tower');
  PLAN.buildings.forEach(([x0, z0, x1, z1, H, m, r, g, b], i) => {
    const s = [4, 3, 2.4, 3, 3, 4][m], t = [r, g, b], side = (n, p, q, sh) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]); quads4.push({ p: [[p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], H, q[1]], [p[0], H, p[1]]], uv: [[0, 0], [L / s, 0], [L / s, -H / s], [0, -H / s]], n, lay: m, t: t.map((v) => v * .62), b: i, sh: i * 5 + sh, wall: true }); };
    side([0, 0, 1], [x0, z1], [x1, z1], 0); side([0, 0, -1], [x1, z0], [x0, z0], 1); side([-1, 0, 0], [x0, z0], [x0, z1], 2); side([1, 0, 0], [x1, z1], [x1, z0], 3);
    if (i !== TOW) quads4.push({ p: [[x0, H, z1], [x1, H, z1], [x1, H, z0], [x0, H, z0]], uv: [[x0 / 4, z1 / 4], [x1 / 4, z1 / 4], [x1 / 4, z0 / 4], [x0 / 4, z0 / 4]], n: [0, 1, 0], lay: 5, t: [.085, .085, .088], b: i, sh: i * 5 + 4 });
  });
  const cityRows = PLAN.things.filter((r) => !(r[13] === TOW && r[4] >= 39)), blockOf = (x, z) => Math.max(0, Math.min(11, Math.floor((x + 66) / 11))) + 12 * Math.max(0, Math.min(7, Math.floor((z + 48) / 11.8)));
  const blocks = soup(cityRows, blockOf, quads4), worldMat = mat(WORLDVS({}), WORLDFS({}), {}), mirrorMat = mat(WORLDVS({ mirror: 1 }), WORLDFS({ mirror: 1 }), {}, { side: T.BackSide });
  const cityMeshes = blocks.map((g) => { const m = new T.Mesh(g, worldMat); m.matrixAutoUpdate = false; city.add(m); return m; });
  // ---------- the ground
  const GROUND = PLAN.ground, GV = [], GN = [], GT = [], GI = [];
  const rectangle = (x0, z0, x1, z1, k, V = GV, N = GN, C = GT, I = GI) => { const [lay, r, g, b, wet] = k, i = V.length / 3; V.push(x0, 0, z1, x1, 0, z1, x1, 0, z0, x0, 0, z0); for (let q = 0; q < 4; q++) { N.push(lay, wet); C.push(r, g, b); } I.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  for (const [k, ...r] of GROUND.rects) rectangle(...r, GROUND.kinds[k]);
  for (const [x0, z0, x1, z1] of GROUND.kerbs) { const K = [3, .30, .29, .275, .5], D = [0, .052, .052, .055, 1.6]; for (const [w, o, k] of [[.10, .10, D], [.17, 0, K]]) { const a = x0 - o, b = z0 - o, c = x1 + o, d = z1 + o; rectangle(a, b, c, b + w, k); if (z1 < 40) rectangle(a, d - w, c, d, k); rectangle(a, b, a + w, d, k); rectangle(c - w, b, c, d, k); } }
  const ringOf = (X, Z, r0, r1, k, V, N, C, I) => { const i = V.length / 3; for (let q = 0; q <= 72; q++) { const a = q / 72 * Math.PI * 2; for (const r of [r0, r1]) { V.push(X + Math.sin(a) * r, 0, Z + Math.cos(a) * r); N.push(k[0], k[4]); C.push(k[1], k[2], k[3]); } if (q < 72) I.push(i + q * 2, i + q * 2 + 1, i + q * 2 + 3, i + q * 2, i + q * 2 + 3, i + q * 2 + 2); } };
  for (const [x, z, a] of [[19, -5, 4.6], [-13.6, 35.6, 3.4]]) ringOf(x, z, a - .22, a + .24, [3, .27, .26, .245, .5], GV, GN, GT, GI);
  const flat = (V, N, C, I) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(V, 3)); g.setAttribute('kind', new T.Float32BufferAttribute(N, 2)); g.setAttribute('tone', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); return g; };
  const GROUNDFS = (pic) => `${SIZE} uniform sampler2DArray tT, tB; uniform sampler2D tM, tA; uniform float wetness; in vec3 wp, lq, vt; flat in vec2 vk; ${pic ? 'in vec2 vu; in float va; flat in float gloss;' : ''}
    void main(){ int lay = int(vk.x + .5); vec2 w = lq.xz; float wetk = vk.y * wetness; vec3 a, n = vec3(0., 1., 0.); float alpha = 1.;
      float big = noise(w * .21) * .6 + noise(w * .55 + 7.) * .4;
      ${pic ? 'vec4 q = texture(tA, vu); alpha = q.a * va; if (alpha < .02) discard; a = q.rgb * vt; float rough = .5; vec2 s = vec2(0.);' : `vec3 t = vec3(w / SIZE[lay], vk.x); a = texture(tT, t).rgb * 2. * vt * (.72 + .56 * big); vec3 m = texture(tB, t).xyz; vec2 s = m.xy * 2. - 1.; float rough = m.z;`}
      float pud = noise(w * .30 + 3.1) * .60 + noise(w * 1.05 + 9.) * .28 + noise(w * 3.6) * .07 + (1. - rough) * .16, wet = smoothstep(.600, .640, pud) * min(wetk, 1.), damp = clamp(wetk, 0., 1.) * (.55 + .45 * smoothstep(.36, .56, pud));
      if (vk.y > 2.5) { wet = 1.; damp = 1.; s = vec2(noise(w * 1.4 + time * .5), noise(w * 1.6 - time * .4)) * .5 - .25; }
      vec2 rip = (vec2(noise(w * 5. + time * .35), noise(w * 5. + 40. - time * .3)) - .5) * .016; ${pic ? 'wet *= 1. - gloss * .3;' : ''}
      n = normalize(vec3(s.x * mix(1.5, .0, wet) + rip.x * wet, 1., -s.y * mix(1.5, .0, wet) + rip.y * wet)); if (vk.y > 2.5) n = normalize(vec3(s.x * .1, 1., -s.y * .1)); a *= mix(mix(1., .60, damp * .75), .34, wet);
      vec2 q2 = areaUv(w); vec3 l = q2.x < 0. || q2.y < 0. || q2.x > 1. || q2.y > 1. ? vec3(0.) : pool(un(texture(tG, q2).rgb, rG)); l = l / (1. + .24 * max(l.r, max(l.g, l.b))) + vec3(.0018, .0025, .0030); vec3 still = l, v = normalize(cameraPosition - wp); l += extra(wp, n, .1);
      vec3 c = a * l * (.95 + .85 * (n.x + n.z));
      if (wetk > .01) { vec2 o = n.xz * vec2(.16, .24) * (vk.y > 2.5 ? .5 : 1.), r = gl_FragCoord.xy / res + o; vec3 m = vec3(0.);
        if (wet > .01) m += min(textureLod(tM, r, .4).rgb, 14.) * wet * .46;
        if (wet < .99) { vec3 k = textureLod(tM, r + vec2(0., .012), 3.).rgb * .34 + textureLod(tM, r + vec2(0., -.022), 3.6).rgb * .26 + textureLod(tM, r + vec2(0., .055), 4.).rgb * .22 + textureLod(tM, r + vec2(0., -.065), 4.4).rgb * .18; m += min(k, 6.) * (1. - wet) * damp * .10 * (.55 + 1.1 * (1. - rough)); }
        c += m ${pic ? '* mix(1., 1.3, gloss)' : ''}; if (fine > .5) c += glint(wp, n, v, mix(26., 420., wet)) * mix(.10, 1.4, wet) * damp; }
      ${pic ? '' : 'float mist = smoothstep(.40, .80, noise(w * .11 + time * .035) * .62 + noise(w * .31 - time * .05) * .38); c = mix(c, still * .13 + vec3(.004, .006, .011), mist * .26);'}
      ${pic ? 'c += l * gloss * (a * .55 + .16 * smoothstep(.60, .80, noise(w * 13.)) * smoothstep(.45, .7, noise(w * 41.)) * q.a);' : ''}
      c = haze(c, wp); col = vec4(c, alpha); }`;
  const GROUNDVS = 'in vec2 kind; in vec3 tone; out vec3 wp, lq, vt; flat out vec2 vk; void main(){ lq = position; vt = tone; vk = kind; vec4 p = modelMatrix * vec4(position, 1.); wp = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }';
  const cityGround = new T.Mesh(flat(GV, GN, GT, GI), mat(GROUNDVS, GROUNDFS(false), {}, { depthFunc: T.AlwaysDepth })); cityGround.renderOrder = -11; city.add(cityGround);
  // Flat pictures on the ground: road paint, cracks, paper, and the blood that zombies leave behind.
  const DECALVS = 'in vec4 a, b, c; out vec3 wp, lq, vt; out vec2 vu; out float va; flat out float gloss; flat out vec2 vk; void main(){ vec2 q = position.xy, s = q * a.zw * .5; float k = cos(b.x), d = sin(b.x); vec3 p = vec3(a.x + s.x * k + s.y * d, .004, a.y - s.x * d + s.y * k); vu = mix(c.xy, c.zw, q * .5 + .5); va = b.y; gloss = b.z; vt = vec3(1.); vk = vec2(0., b.w); lq = p; vec4 w = modelMatrix * vec4(p, 1.); wp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
  const QUAD = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
  function decals(max, uni, order, group) {
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(QUAD, 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const [a, b, c] = ['a', 'b', 'c'].map((k) => { const t = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); g.setAttribute(k, t); return t; });
    const m = new T.Mesh(g, mat(DECALVS, GROUNDFS(true), {}, { uni, transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); m.frustumCulled = false; m.renderOrder = order; group.add(m); g.instanceCount = 0;
    return { m, max, n: 0, set(i, pic, x, z, w, d, turn, alpha, gloss = 0, wet = .8) { a.setXYZW(i, x, z, w, d); b.setXYZW(i, turn, alpha, gloss, wet); c.setXYZW(i, ...PICS[pic]); }, send(n) { g.instanceCount = n; a.needsUpdate = b.needsUpdate = c.needsUpdate = true; } };
  }
  const paint = decals(PLAN.marks.length, inCity, -10.5, city); PLAN.marks.forEach(([p, x, z, w, d, r, al], i) => paint.set(i, p, x, z, w, d, r, PICN[p] === "patch" || PICN[p] === "tyre" ? al * .42 : al)); paint.send(PLAN.marks.length);
  // ---------- the roof of the tower
  { const V = [], N = [], C = [], I = [], X = ROOF.x, Z = ROOF.z, tar = [0, .150, .150, .158, .55], pad = [3, .185, .185, .190, .6], yel = [8, .62, .40, .03, .3], whi = [8, .62, .62, .60, .3]; rectangle(X - ROOF.X, Z - ROOF.Y, X + ROOF.X, Z + ROOF.Y, tar, V, N, C, I);
    const ring = (r0, r1, k) => ringOf(X, Z, r0, r1, k, V, N, C, I);
    ring(0, 4.75, pad); ring(4.35, 4.62, yel); for (const x of [-1.35, 1.0]) rectangle(X + x, Z - 1.9, X + x + .36, Z + 1.9, whi, V, N, C, I); rectangle(X - 1.0, Z - .2, X + 1.0, Z + .2, whi, V, N, C, I);
    const floor = new T.Mesh(flat(V, N, C, I), mat(GROUNDVS, GROUNDFS(false), {}, { uni: onTop, depthFunc: T.AlwaysDepth })); floor.renderOrder = -10; roof.add(floor);
    const roofMat = mat(WORLDVS({}), WORLDFS({}), {}, { uni: onTop }), rows = ROOF.things.map((r) => { const q = r.slice(); q[1] += X; q[2] += Z; return q; }); for (const g of soup(rows, () => 0)) roof.add(new T.Mesh(g, roofMat)); }
  let onRoof = false;
  function zone(up) { onRoof = up; roof.visible = up; city.position.y = up ? -ROOF.h : 0; city.updateMatrixWorld(true); for (const m of cityMeshes) m.matrixWorld.copy(city.matrixWorld); const p = up ? onTop : inCity; for (const k in here) here[k].value = p[k].value; U.wetness.value = up ? .55 : 1; clear(); }

  // ---------- the camera stands south-east of you, so the streets run slantwise. Buildings between it and you are pressed down.
  const YAW = .66, TURN = [Math.sin(YAW), Math.cos(YAW)], LOOK = [[0, 0], [3.2, 0], [-3.2, 0], [0, 3], [0, -2.5]].map(([a, b]) => [a * TURN[1] + b * TURN[0], b * TURN[1] - a * TURN[0]]); let steep = 1.2;
  const between = (b, x, z, far) => { let lo = 0, hi = far; for (const [p, d, a, c] of [[x, TURN[0], b[0], b[2]], [z, TURN[1], b[1], b[3]]]) { lo = Math.max(lo, (a - p) / d); hi = Math.min(hi, (c - p) / d); } return lo < hi; };
  const full = PLAN.buildings.map((b) => b[4] + .6), cut = full.slice();
  function lookFrom(x, z, dt) {
    PLAN.buildings.forEach((b, i) => { const want = !onRoof && !(film && film.k < .4) && LOOK.some(([a, c]) => between(b, x + a, z + c, (full[i] - 1) / steep)) ? .75 : full[i]; cut[i] += (want - cut[i]) * Math.min(1, dt * 9); if (Math.abs(want - cut[i]) < .02) cut[i] = want; cutData[(i + 1) * 4] = cut[i]; }); tCut.needsUpdate = true;
  }

  // ---------- people
  const dummy = new T.Object3D(), M4 = new T.Matrix4(), Q = new T.Quaternion(), UP = new T.Vector3(0, 1, 0), V1 = new T.Vector3(), V2 = new T.Vector3(), V3 = new T.Vector3();
  const VAT = `uniform highp sampler2D tPos, tNor; in float vid, low; in vec4 anim, more, c1, c2, lamp;
    vec3 at(float r){ return texelFetch(tPos, ivec2(int(vid + .5), int(r + .5)), 0).xyz; } vec3 nt(float r){ return texelFetch(tNor, ivec2(int(vid + .5), int(r + .5)), 0).xyz; }
    vec3 yaw(vec3 p, float a){ float s = sin(a), c = cos(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
    vec3 pose(){ vec3 p = mix(at(anim.x), at(anim.y), anim.z); if (more.y > .001) p = mix(p, at(more.x), more.y); return yaw(p, more.z * low); }`;
  const MANVS = VAT + `centroid out vec2 vu; centroid out vec3 wp, vn; out vec3 t1, t2; out float hurt, burn; void main(){ vu = uv; hurt = anim.w; burn = more.w; t1 = c1.rgb; t2 = c2.rgb; vec3 n = mix(nt(anim.x), nt(anim.y), anim.z); if (more.y > .001) n = mix(n, nt(more.x), more.y); n = yaw(n, more.z * low); vec4 p = instanceMatrix * vec4(pose(), 1.); wp = p.xyz; vn = mat3(instanceMatrix) * n; p.y *= flip; gl_Position = projectionMatrix * viewMatrix * p; }`;
  const MANCAST = VAT + 'uniform mat4 torchMat; void main(){ gl_Position = torchMat * instanceMatrix * vec4(pose(), 1.); }', CAST = 'void main(){ col = vec4(1.); }';
  const MANFS = `uniform sampler2D tAlb, tN; uniform vec3 eye; uniform float hero, shade; centroid in vec2 vu; centroid in vec3 wp, vn; in vec3 t1, t2; in float hurt, burn;
    void main(){ if (wp.y < -.02) discard; vec4 a = texture(tAlb, vu); vec3 m = texture(tN, vu).xyz, n = normalize(vn); float top = smoothstep(.62, .9, m.z), bot = 1. - smoothstep(.1, .38, m.z); vec3 al = a.rgb * mix(mix(vec3(1.), t1, top), t2, bot); if (hero < .5) al = mix(vec3(dot(al, vec3(.3, .59, .11))) * vec3(1.10, 1., .86), al, .68) * .82;
      if (fine > .5) { vec3 dx = dFdx(wp), dy = dFdy(wp); vec2 ux = dFdx(vu), uy = dFdy(vu); vec3 t = dx * uy.y - dy * ux.y, b = dy * ux.x - dx * uy.x; float k = inversesqrt(max(dot(t, t), dot(b, b)) + 1e-14); vec2 q = m.xy * 2. - 1.; n = normalize(n + (t * q.x - b * q.y) * k * 1.2); }
      vec3 key, from, l = around(wp, n, key, from) * 1.25; float g = .42 + .58 * smoothstep(0., 1.1, wp.y); float own = hero > .5 ? shade : 1.; l = l * g * own + extra(wp, n, .12) * 1.15;
      vec3 v = normalize(cameraPosition - wp), h = normalize(v + from); float f = pow(1. - max(dot(normalize(vn), v), 0.), 3.);
      l = l * 1.18 + own * vec3(.070, .080, .080) * (1. + hero * .35) * max(dot(n, vec3(.35, .80, .45)), 0.); vec3 c = al * l + (key * pow(max(dot(n, h), 0.), 18.) * .22 + glint(wp, n, v, 22.) * .2) * (1. - .7 * max(top * (1. - hero), bot)) + (key * .16 + vec3(.030, .036, .034) + hero * vec3(.04, .04, .04)) * f * own;
      if (own < 1.) c += torchCol * (1. - own) * pow(1. - max(dot(normalize(vn), v), 0.), 5.) * max(dot(normalize(vn), normalize(torch.xyz - wp)) + .25, 0.) * pow(max(dot(-v, normalize(torch.xyz - wp)), 0.), 3.) * .30; // The opening scene: the lamp is behind him, so only the outline shines.
      c += eye * smoothstep(.45, .9, 1. - a.a) * 3.2; c = mix(c, vec3(1.1, .55, .38), hurt * .22); c = mix(c, al * .10 + vec3(1., .22, .03) * pow(noise(vu * 40. + time * 3.), 4.) * 5., burn); col = vec4(c, 1.); }`;
  // The shadow of a person, thrown on the ground by the nearest street lamp.
  const SHADEVS = VAT + 'out float k; void main(){ vec4 p = instanceMatrix * vec4(pose(), 1.); float y = clamp(p.y, 0., lamp.z - 1.5); p.xz += (p.xz - lamp.xy) * y / (lamp.z - y); k = lamp.w * (1. - .35 * y / 1.8); p.y = .006; gl_Position = projectionMatrix * viewMatrix * p; }';
  const people = {};
  function person(name, max, eye) {
    const g = MEN[name]; if (!g) return; const n = g.n, R = g.rows, q = u16(g.p), no = i8(g.no), bi = u8(g.b), bw = u8(g.w), A = new Float32Array(bytes(g.A)), co = new Float32Array(n * 3), fp = new Uint16Array(n * R * 4), fn = new Int8Array(n * R * 4), half = T.DataUtils.toHalfFloat, m = new Float64Array(12); for (let i = 0; i < n * 3; i++) co[i] = g.lo[i % 3] + q[i] / 65535 * (g.hi[i % 3] - g.lo[i % 3]);
    for (let r = 0; r < R; r++) for (let i = 0; i < n; i++) { // Bend the shape with its bones, once for every frame of every move. Blender's z is up, here y is.
      m.fill(0); for (let k = 0; k < 4; k++) { const w = bw[i * 4 + k] / 255; if (!w) continue; const o = (r * 13 + bi[i * 4 + k]) * 12; for (let e = 0; e < 12; e++) m[e] += A[o + e] * w; }
      const x = co[i * 3], y = co[i * 3 + 1], z = co[i * 3 + 2], a = no[i * 3], b = no[i * 3 + 1], c = no[i * 3 + 2], o = (r * n + i) * 4; fp[o] = half(m[0] * x + m[1] * y + m[2] * z + m[3]); fp[o + 2] = half(-(m[4] * x + m[5] * y + m[6] * z + m[7])); fp[o + 1] = half(m[8] * x + m[9] * y + m[10] * z + m[11]); fn[o] = m[0] * a + m[1] * b + m[2] * c; fn[o + 2] = -(m[4] * a + m[5] * b + m[6] * c); fn[o + 1] = m[8] * a + m[9] * b + m[10] * c; }
    const tp = new T.DataTexture(fp, n, R, T.RGBAFormat, T.HalfFloatType), tn = new T.DataTexture(fn, n, R, T.RGBAFormat, T.ByteType); tn.internalFormat = 'RGBA8_SNORM'; tp.needsUpdate = tn.needsUpdate = true;
    const geo = new T.InstancedBufferGeometry(), ids = new Float32Array(n).map((_, i) => i); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('vid', new T.BufferAttribute(ids, 1)); geo.setAttribute('uv', new T.BufferAttribute(u16(g.uv), 2, true)); geo.setAttribute('low', new T.BufferAttribute(u8(g.low), 1, true)); geo.setIndex(new T.BufferAttribute(u16(g.i), 1));
    const at = {}; for (const k of ['anim', 'more', 'c1', 'c2', 'lamp']) { at[k] = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); at[k].setUsage(T.DynamicDrawUsage); geo.setAttribute(k, at[k]); }
    const u = { tPos: { value: tp }, tNor: { value: tn }, tAlb: { value: tex(name + '.webp', true, 512) }, tN: { value: tex(name + '-n.webp', false, 512) }, eye: { value: new T.Vector3(...eye) }, hero: { value: name === 'hero' ? 1 : 0 } };
    const mesh = new T.InstancedMesh(geo, mat(MANVS, MANFS, u, { uni: here, ...(name === 'hero' ? { stencilWrite: true, stencilRef: 2, stencilZPass: T.ReplaceStencilOp } : {}) }), max), shade = new T.InstancedMesh(geo, mat(SHADEVS, 'in float k; void main(){ col = vec4(0., 0., 0., k); }', u, { uni: here, side: T.DoubleSide, transparent: true, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: T.NotEqualStencilFunc, stencilZPass: T.ReplaceStencilOp }), max);
    // Behind something: only the outline shows.
    const ghost = name === 'hero' ? new T.InstancedMesh(geo, mat(MANVS, 'centroid in vec3 wp, vn; void main(){ if (wp.y < .1) discard; float f = 1. - abs(dot(normalize(vn), normalize(cameraPosition - wp))); col = vec4(vec3(1., .42, .06) * (.10 + 1.1 * f * f), 1.); }', u, { uni: here, transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthFunc: T.GreaterDepth, stencilWrite: true, stencilRef: 2, stencilFunc: T.NotEqualStencilFunc }), 1) : null;
    for (const o of [mesh, shade, ghost]) if (o) { o.instanceMatrix = mesh.instanceMatrix; o.frustumCulled = false; o.count = 0; scene.add(o); } mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); shade.renderOrder = -9; if (ghost) ghost.renderOrder = 3;
    const cast = mat(MANCAST, CAST, u, { uni: here, colorWrite: false }), twin = mat(MANVS, MANFS, u, { uni: here, side: T.BackSide });
    people[name] = { mesh, shade, ghost, cast, twin, own: mesh.material, at, max, n: 0, clips: g.clips, hand: g.hand, left: g.left };
  }
  person('hero', 1, [0, 0, 0]); for (const k of ['z1', 'z2', 'z3', 'z4', 'z5', 'z6', 'z7', 'z8']) person(k, 60, [1, .62, .10]); person('giant', 4, [1, .16, .03]);
  const street = PLAN.lights.filter((l) => l[0] === 'street' || l[0] === 'flood').map((l) => ({ x: l[1], y: Math.min(l[2], 5.2), z: l[3], w: l[7] })), above = ROOF.lights.filter((l) => l[0] === 'spot').map((l) => ({ x: l[1] + ROOF.x, y: l[2], z: l[3] + ROOF.z, w: l[5] * .4 }));
  function lampFor(o, x, z, dt) { // Which lamp throws the shadow. It fades out before it jumps to another lamp.
    let best = null, most = 0; for (const l of onRoof ? above : street) { const d = (l.x - x) ** 2 + (l.z - z) ** 2; if (d > 200) continue; const p = l.w / (d + 26); if (p > most) { most = p; best = l; } }
    if (!o.lamp) { o.lamp = best; o.dark = 0; } const want = o.lamp === best && best ? Math.min(.62, most * .13) : 0; o.dark += (want - o.dark) * Math.min(1, dt * 9); if (o.lamp !== best && o.dark < .04) o.lamp = best;
  }
  function begin() { for (const k in people) people[k].n = 0; for (const q of flying) q.n = 0; for (const k in loose) loose[k].n = 0; lamps.length = 0; }
  function add(name, x, z, dir, scale, a) { // a: r0, r1, f = two frames and the mix of them; act, actW = another move on top; legs = turn of the legs; hurt; burn; y; tilt; t1, t2 = colours of the clothes
    const c = people[name]; if (!c || c.n >= c.max) return; const i = c.n++; dummy.position.set(x, a.y || 0, z); dummy.rotation.set(a.tilt || 0, dir, 0, 'YXZ'); dummy.scale.setScalar(scale); dummy.updateMatrix(); c.mesh.setMatrixAt(i, dummy.matrix);
    c.at.anim.setXYZW(i, a.r0, a.r1, a.f, a.hurt || 0); c.at.more.setXYZW(i, a.act || 0, a.actW || 0, a.legs || 0, a.burn || 0); const p = a.t1 || ONE, q = a.t2 || ONE; c.at.c1.setXYZW(i, p[0], p[1], p[2], 1); c.at.c2.setXYZW(i, q[0], q[1], q[2], 1); const l = a.lamp; if (l) c.at.lamp.setXYZW(i, l.x, l.z, l.y, a.dark * (a.y ? Math.max(0, 1 + a.y) : 1)); else c.at.lamp.setXYZW(i, x, z, 9, 0);
  }
  const ONE = [1, 1, 1];

  // ---------- loose things: barrels, gears, guns, the helicopter
  const loose = {};
  function looseGeometry(name, extraGeo) {
    const g = extraGeo || part(name), geo = new T.InstancedBufferGeometry(), info = new Uint8Array(g.n * 4), nor = new Int8Array(g.n * 4), tone = new Uint8Array(g.n * 4); for (let i = 0; i < g.n; i++) { const l = g.l[i] & 31; info[i * 4] = l === 16 ? 8 : l; info[i * 4 + 2] = 99; for (let k = 0; k < 3; k++) { nor[i * 4 + k] = g.no[i * 3 + k]; tone[i * 4 + k] = l === 16 ? 200 : g.c[i * 3 + k]; } nor[i * 4 + 3] = g.a[i] >> 1; tone[i * 4 + 3] = l === 16 ? 0 : g.e[i]; }
    geo.setAttribute('position', new T.BufferAttribute(g.p, 3)); geo.setAttribute('nor', new T.BufferAttribute(nor, 4, true)); geo.setAttribute('uv', new T.BufferAttribute(g.uv, 2)); geo.setAttribute('info', new T.BufferAttribute(info, 4)); geo.setAttribute('tone', new T.BufferAttribute(tone, 4, true)); geo.setAttribute('wuv', new T.BufferAttribute(new Uint16Array(g.n * 2), 2, true)); geo.setIndex(new T.BufferAttribute(g.i, 1)); return geo;
  }
  const looseMat = mat(WORLDVS({ inst: 1 }), WORLDFS({ inst: 1 }), {}, { uni: here });
  function stock(name, max, geo) { const g = looseGeometry(name, geo), more = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); more.setUsage(T.DynamicDrawUsage); g.setAttribute('more', more); const m = new T.InstancedMesh(g, looseMat, max); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; scene.add(m); loose[name] = { m, more, n: 0, max }; }
  stock('barrel', 40); stock('gearm', 8); stock('medkit', 12); for (const k of ['g_pistol', 'g_smg', 'g_rifle', 'g_shotgun', 'g_auto', 'g_hmg', 'g_rocket']) stock(k, 2); stock('rocket', 12);
  function thing(name, x, y, z, turn, o = {}) { const q = loose[name]; if (!q || q.n >= q.max) return; const i = q.n++; dummy.position.set(x, y, z); dummy.rotation.set(o.pitch || 0, turn, o.roll || 0, 'YXZ'); dummy.scale.setScalar(o.s || 1); dummy.updateMatrix(); q.m.setMatrixAt(i, dummy.matrix); q.more.setXYZW(i, -1, 0, 0, o.lit ?? 1); }

  // ---------- light that moves: shots, fires, police cars
  const lamps = [], fires = PLAN.fires.map(([x, y, z, s], i) => ({ x, y, z, s, i })), police = PLAN.things.filter((r) => PLAN.kinds[r[0]] === 'police' || PLAN.kinds[r[0]] === 'ambul').map((r) => ({ x: r[1], z: r[2], r: r[3], y: PLAN.kinds[r[0]] === 'police' ? 1.75 : 2.9 }));
  const lamp = (x, y, z, r, g, b, reach = 8) => lamps.push({ x, y, z, r, g, b, reach, d: 0 });
  const WARM = [1, .90, .74];
  function torch(o) { if (!o) { U.torchCol.value.set(0, 0, 0); return; } U.torch.value.set(o.x, o.y, o.z, o.reach || 13); U.torchTo.value.set(o.dx, o.dy ?? -.12, o.dz).normalize(); U.torchCol.value.setScalar(o.k ?? 1).multiply(V1.fromArray(o.tint || WARM)); }

  // ---------- small flat things that face you: glow, smoke, drops, flames
  const flying = [];
  function sprites(max, order, vs, fs, blending, uni = here) {
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(QUAD, 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const a = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4), b = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4), c = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); for (const [k, t] of [['a', a], ['b', b], ['c', c]]) { t.setUsage(T.DynamicDrawUsage); g.setAttribute(k, t); }
    const m = new T.Mesh(g, mat('in vec4 a, b, c; out vec2 q; out vec4 k, e; out vec3 wp; ' + vs, 'in vec2 q; in vec4 k, e; in vec3 wp; ' + fs, {}, { uni, transparent: true, depthWrite: false, blending, side: T.DoubleSide })); m.frustumCulled = false; m.renderOrder = order; scene.add(m); const o = { m, a, b, c, n: 0, max }; flying.push(o); return o;
  }
  const FACE = 'void main(){ q = position.xy; k = b; e = c; wp = a.xyz; vec4 v = viewMatrix * vec4(wp.x, wp.y * flip, wp.z, 1.); v.xy += q * a.w; gl_Position = projectionMatrix * v; }', LIE = 'void main(){ q = position.xy; k = b; e = c; wp = a.xyz + vec3(q.x, 0., q.y) * a.w; gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.); }';
  const LINE = 'void main(){ q = position.xy; k = b; e = c; vec3 d = vec3(c.x, c.y, c.z), p = a.xyz + d * (q.y * .5 + .5); vec3 s = normalize(cross(d, cameraPosition - p)); wp = p + s * q.x * a.w; gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.); }';
  const glow = sprites(500, 6, FACE, 'void main(){ float d = length(q); if (d > 1.) discard; float s = 1. - d; col = vec4(k.rgb * s * s * k.a, 1.); }', T.AdditiveBlending);
  const smoke = sprites(320, 5, FACE, 'void main(){ float d = length(q); if (d > 1.) discard; float s = smoothstep(1., .1, d + (noise(q * 2.2 + e.xy * 9.) - .5) * .9); vec3 key, from; vec3 l = around(wp, vec3(0., 1., 0.), key, from) + key * .3 + extra(wp, normalize(vec3(q.x, .6, -q.y)), 1.); col = vec4(k.rgb * l, s * k.a); }', T.NormalBlending);
  const drops = sprites(420, 4, FACE, 'void main(){ float d = length(q); if (d > 1.) discard; vec3 key, from, n = normalize(vec3(q.x, sqrt(1. - d * d), -q.y)); vec3 l = around(wp, n, key, from) + extra(wp, n, .4); col = vec4(k.rgb * l + key * pow(max(n.y, 0.), 24.) * .5 * e.x + k.rgb * e.y, 1.); }', T.NormalBlending);
  const lines = sprites(90, 7, LINE, 'void main(){ float s = 1. - abs(q.x), f = q.y * .5 + .5; col = vec4(k.rgb * s * s * k.a * mix(e.w, 1., f), 1.); }', T.AdditiveBlending);
  const rings = sprites(20, -8.5, LIE, 'void main(){ float d = length(q), r = smoothstep(.80, .97, d) * (1. - smoothstep(.97, 1., d)) + e.x * step(d, .97) * d * d; col = vec4(k.rgb * r * k.a, 1.); }', T.AdditiveBlending);
  const under = sprites(110, -8.8, LIE, 'void main(){ float d = length(q); if (d > 1.) discard; float s = 1. - d; col = vec4(0., 0., 0., s * s * k.a); }', T.NormalBlending);
  const flames = sprites(90, 5.5, 'void main(){ q = position.xy; k = b; e = c; wp = a.xyz; vec4 v = viewMatrix * vec4(wp.x, (wp.y + b.x * (q.y + .72)) * flip, wp.z, 1.); v.x += q.x * a.w; v.z += .35; gl_Position = projectionMatrix * v; }',
    'void main(){ float y = q.y * .5 + .5, t = time * 1.35 + e.x * 17.; vec2 p = vec2(q.x * 1.5 + e.x * 7., y * 1.9 - t * 1.5); float n = noise(p * 1.7) * .6 + noise(p * 3.9 + 4.) * .3 + noise(p * 8.5) * .14; float w = 1. - abs(q.x + (n - .5) * .7 * y) * (1.15 + y * 1.7), f = w * 1.25 + n * .9 - y * 1.35 - .32; f *= smoothstep(0., .10, y); f = clamp(f, 0., 1.); vec3 c = mix(vec3(1., .10, .008), mix(vec3(1., .36, .05), vec3(1., .74, .32), smoothstep(.5, .95, f)), smoothstep(.12, .55, f)); col = vec4(c * smoothstep(0., .35, f) * (.8 + 2.2 * f) * k.a, 1.); }', T.AdditiveBlending);
  const put = (q, x, y, z, s, alpha, r = 0, g = 0, b = 0, ...e) => { if (q.n >= q.max) return; q.a.setXYZW(q.n, x, y, z, s); q.b.setXYZW(q.n, r, g, b, alpha); q.c.setXYZW(q.n++, e[0] || 0, e[1] || 0, e[2] || 0, e[3] || 0); };
  const line = (x, y, z, dx, dy, dz, w, alpha, r, g, b, tail = 0) => put(lines, x, y, z, w, alpha, r, g, b, dx, dy, dz, tail);
  // The flashlight sees the street too: what it can't see lies in shadow.
  const CASTS = 1024, tShade = new T.WebGLRenderTarget(CASTS, CASTS, { depthBuffer: true, stencilBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter }); tShade.depthTexture = new T.DepthTexture(CASTS, CASTS, T.UnsignedIntType); tShade.depthTexture.compareFunction = T.LessEqualCompare; tShade.depthTexture.minFilter = tShade.depthTexture.magFilter = T.LinearFilter; U.tS.value = tShade.depthTexture; renderer.setRenderTarget(tShade); renderer.clear(); renderer.setRenderTarget(null); // Must exist even when no shadows are drawn, or the graphics card skips the whole city.
  const eye = new T.PerspectiveCamera(66, 1, .35, 18), castCity = mat('uniform mat4 torchMat; out vec3 lq; void main(){ lq = position; gl_Position = torchMat * modelMatrix * vec4(position, 1.); }', `uniform vec4 gate; in vec3 lq; void main(){ ${GATE.replace('.5 &&', '1.5 &&')} col = vec4(1.); }`, {}, { colorWrite: false, side: T.DoubleSide }), castLoose = mat('uniform mat4 torchMat; void main(){ gl_Position = torchMat * instanceMatrix * vec4(position, 1.); }', CAST, {}, { colorWrite: false });
  const air = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -.5), mat('out vec3 wp; void main(){ vec4 p = modelMatrix * vec4(position, 1.); wp = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', 'in vec3 wp; void main(){ vec3 d = wp - torch.xyz; float l = length(d.xz); float c = dot(normalize(vec3(d.x, 0., d.z)), normalize(vec3(torchTo.x, 0., torchTo.z))); float t = smoothstep(.885, .985, c) * smoothstep(.3, 1.4, l) * pow(max(0., 1. - l / torch.w), 1.7); if (t < .003) discard; float s = beam(vec3(wp.x, 1.25, wp.z), 2.2) * .5 + beam(vec3(wp.x, .7, wp.z), 2.2) * .5; col = vec4(torchCol * t * s * (.014 + .024 * noise(wp.xz * 1.3 + time * .25)), 1.); }', {}, { uni: here, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide })); air.frustumCulled = false; air.renderOrder = 4.4; scene.add(air);
  // Soft cones of light under the street lamps.
  { const lit = PLAN.lights.filter((l) => l[0] === 'street' && l[2] > 5), g = new T.InstancedBufferGeometry(), c = new T.CylinderGeometry(.20, 3.6, 6.9, 40, 1, true).translate(0, 3.55, 0); g.setAttribute('position', c.attributes.position); g.setAttribute('normal', c.attributes.normal); g.setIndex(c.index); const at = new Float32Array(lit.length * 4), hue = new Float32Array(lit.length * 3); lit.forEach((l, i) => { at.set([l[1], 0, l[3], 1], i * 4); hue.set(l.slice(4, 7), i * 3); }); g.setAttribute('a', new T.InstancedBufferAttribute(at, 4)); g.setAttribute('hue', new T.InstancedBufferAttribute(hue, 3));
    const m = new T.Mesh(g, mat('in vec4 a; in vec3 hue; out float y; out vec3 n, v, tint; void main(){ tint = hue; y = position.y / 7.; n = normal; vec4 p = modelMatrix * vec4(position + a.xyz, 1.); v = cameraPosition - p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', 'in float y; in vec3 n, v, tint; void main(){ float f = abs(dot(normalize(n), normalize(v))); col = vec4(tint * f * f * pow(y, 1.7) * .15, 1.); }', {}, { transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.FrontSide })); m.frustumCulled = false; m.renderOrder = 4.5; city.add(m); }
  // Blood on the ground. New spots take the place of the oldest.
  const mess = decals(300, here, -9.4, scene), spots = []; let nextSpot = 0; const GOO = ['goo', 'goo2', 'goo3'].map((k) => PICN.indexOf(k)), FAN = ['fan', 'fan2'].map((k) => PICN.indexOf(k)), SOOT = PICN.indexOf('oil');
  function splat(x, z, size, kind = 0, dx, dz) { const l = kind ? [SOOT] : dx === undefined ? GOO : FAN; spots[nextSpot++ % 300] = { x, z, size, r: dx === undefined ? Math.random() * 6.28 : Math.atan2(-dz, dx), t: 0, pic: l[Math.floor(Math.random() * l.length)], kind }; } // With a direction (dx, dz) it flies that way.
  function clear() { spots.length = 0; nextSpot = 0; }

  // ---------- the picture: mirror, city, glow, colours
  const tri = new T.BufferGeometry(); tri.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const flatCam = new T.OrthographicCamera(), flatScene = new T.Scene(), flatMesh = new T.Mesh(tri); flatMesh.frustumCulled = false; flatScene.add(flatMesh);
  const pass = (fs, u, o = {}) => new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: u, vertexShader: 'out vec2 q; void main(){ q = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'precision highp float; precision highp sampler3D; in vec2 q; out vec4 col; ' + fs, depthTest: false, depthWrite: false, ...o });
  const run = (m, target) => { flatMesh.material = m; renderer.setRenderTarget(target); renderer.render(flatScene, flatCam); };
  const target = (w, h, o = {}) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, ...o });
  const down = pass('uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(float x, float y){ vec3 c = texture(t, q + px * vec2(x, y)).rgb; if (first > .5) { c = min(max(c, 0.), 24.); float b = max(c.r, max(c.g, c.b)); c *= smoothstep(.35, 1.6, b); } return c; } void main(){ col = vec4(s(0., 0.) * .25 + (s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.)) * .125 + (s(-2., 0.) + s(2., 0.) + s(0., 2.) + s(0., -2.)) * .0625, 1.); }', { t: { value: null }, px: { value: new T.Vector2() }, first: { value: 0 } });
  const up = pass('uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 c = texture(t, q).rgb * 4.; c += (texture(t, q + px * vec2(1., 0.)).rgb + texture(t, q - px * vec2(1., 0.)).rgb + texture(t, q + px * vec2(0., 1.)).rgb + texture(t, q - px * vec2(0., 1.)).rgb) * 2.; c += texture(t, q + px).rgb + texture(t, q - px).rgb + texture(t, q + px * vec2(1., -1.)).rgb + texture(t, q + px * vec2(-1., 1.)).rgb; col = vec4(c / 16. * k, 1.); }', { t: { value: null }, px: { value: new T.Vector2() }, k: { value: 1 } }, { blending: T.AdditiveBlending, transparent: true });
  const nearness = pass(`uniform sampler2D d; uniform vec4 lens; uniform vec2 px; // Soft dark in corners and where feet and wheels stand on the street, worked out from the depth of the picture.
    vec3 at(vec2 u){ ivec2 k = clamp(ivec2(u / px), ivec2(0), ivec2(1. / px + .5) - 1); u = (vec2(k) + .5) * px; float z = lens.x * lens.y / (lens.y - texelFetch(d, k, 0).r * (lens.y - lens.x)); return vec3((u * 2. - 1.) * lens.zw * z, -z); }
    void main(){ vec3 p = at(q), a = at(q + vec2(px.x, 0.)) - p, b = p - at(q - vec2(px.x, 0.)), c = at(q + vec2(0., px.y)) - p, e = p - at(q - vec2(0., px.y)); vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(e.z) ? c : e));
      float r = .55 / (-p.z * lens.w), s = 0., t = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.283; for (int i = 0; i < 11; i++) { float f = (float(i) + .5) / 11., g = t + float(i) * 2.39996; vec2 o = vec2(cos(g), sin(g)) * r * .5 * f; o.x *= lens.w / lens.z; vec3 v = at(q + o) - p; float l = dot(v, v); s += max(dot(v, n) - .022, 0.) / (l + .012) * smoothstep(.62, .20, l); }
      col = vec4(clamp(1. - s * .135, 0., 1.), -p.z, 0., 1.); }`, { d: { value: null }, lens: { value: new T.Vector4() }, px: { value: new T.Vector2() } });
  const calm = pass('uniform sampler2D t; uniform vec2 px; void main(){ vec2 m = texture(t, q).rg; float s = 0., w = 0.; for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { vec2 c = texture(t, q + (vec2(x, y) + .5) * px).rg; float k = max(0., 1. - abs(c.g - m.g) * 5.) + .001; s += c.r * k; w += k; } col = vec4(s / w, m.g, 0., 1.); }', { t: { value: null }, px: { value: new T.Vector2() } });
  const white = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
  const F = { ao: { value: white }, crisp: { value: .35 }, t: { value: null }, b: { value: null }, lut: { value: lut }, glow: { value: .16 }, expo: { value: 3.05 }, dim: { value: 0 }, red: { value: 0 }, white: { value: 0 }, fade: { value: 0 }, time: U.time, res: U.res };
  const final = pass(`uniform sampler2D t, b, ao; uniform float crisp; uniform sampler3D lut; uniform float glow, expo, dim, red, white, fade, time; uniform vec2 res;
    vec3 see(vec2 u){ vec3 c = max(texture(t, u).rgb, 0.); return c / (1. + max(c.r, max(c.g, c.b))); }
    float h2(vec2 p){ vec3 k = fract(vec3(p.xyx) * .1031); k += dot(k, k.yzx + 33.33); return fract((k.x + k.y) * k.z); } float nz(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + 1.), f.x), f.y); }
    void main(){ vec2 o = 1. / res; vec3 m = see(q), e1 = see(q + vec2(o.x, 0.)), e2 = see(q - vec2(o.x, 0.)), e3 = see(q + vec2(0., o.y)), e4 = see(q - vec2(0., o.y)), lo = min(m, min(min(e1, e2), min(e3, e4))), hi = max(m, max(max(e1, e2), max(e3, e4)));
      vec3 c = clamp(m + (m * 4. - e1 - e2 - e3 - e4) * crisp, lo, hi); c = c / max(1. - max(c.r, max(c.g, c.b)), .004); float dark = texture(ao, q).r; c *= mix(dark, 1., smoothstep(.8, 4., max(c.r, max(c.g, c.b)))); c += texture(b, q).rgb * glow; vec2 e = q - .5; float v = length(e * vec2(1.05, 1.)); c *= expo * (1. - .62 * smoothstep(.28, .86, v));
      vec3 g = clamp((log2(c + 1e-6) + 10.) / 16.5, 0., 1.); c = texture(lut, g * (31. / 32.) + .5 / 32.).rgb; float y = dot(c, vec3(.3, .59, .11)); c = mix(vec3(y), c, 1.02); c = mix(c, c * c * (3. - 2. * c), .34); c += vec3(-.002, .003, .004) * (1. - y) * (1. - y);
      c = mix(c, vec3(y * .9, y * .35, y * .32), dim); if (red > .004) { vec2 a = q * vec2(res.x / res.y, 1.); float s = max(abs(e.x), abs(e.y)) * .75 + length(e) * .62 + (nz(a * 2.6 + 4.) - .5) * .34 + red * .30 - .70, hot = nz(a * 7. + 3.); c = mix(c, vec3(.33, .012, .009) * (.25 + 1.1 * hot * nz(a * 31.)), smoothstep(-.05, .24, s) * .85);
        for (int i = 0; i < 2; i++) { float k = i > 0 ? 92. : 44.; vec2 u = a * k, g = floor(u); float h = h2(g + 5.), w = h2(g + 19.); vec2 o = vec2(h2(g + 31.), h2(g + 47.)) * .5 + .25; float d = length(fract(u) - o) - .04 - .22 * w * w; c = mix(c, vec3(.62, .020, .016) * (.5 + .8 * h2(g + 61.)), (1. - smoothstep(-.03, .05, d)) * step(h, pow(smoothstep(-.12, .30, s), 1.6) * .60) * .92); } } c = mix(c, vec3(1., .96, .88), white); c *= 1. - fade;
      float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(time * 7.) * 61., vec2(.06711056, .00583715)))); col = vec4(c + (n - .5) * (5. / 255.), 1.); }`, F);
  let main = null, mirror = null, aoA = null, aoB = null, aoOn = true, castOn = true, glowT = [], ratio = 1, W = 1, H = 1, msaa = 4, mirrorOn = true, glowOn = true; const PX = new T.Vector2();
  function size(o = {}) {
    ratio = o.r ?? ratio; msaa = o.msaa ?? msaa; mirrorOn = o.mirror ?? mirrorOn; glowOn = o.glow ?? glowOn; aoOn = o.ao ?? aoOn; castOn = o.cast ?? castOn; W = Math.max(1, canvas.clientWidth); H = Math.max(1, canvas.clientHeight); renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); renderer.getDrawingBufferSize(PX); U.res.value.copy(PX);
    for (const t of [main, mirror, aoA, aoB, ...glowT]) { t?.depthTexture?.dispose(); t?.dispose(); } main = target(PX.x, PX.y, { depthBuffer: true, stencilBuffer: true, samples: msaa }); aoA = aoB = null; if (aoOn) { main.depthTexture = new T.DepthTexture(PX.x, PX.y, T.UnsignedInt248Type); main.depthTexture.format = T.DepthStencilFormat; aoA = target(PX.x >> 1, PX.y >> 1); aoB = target(PX.x >> 1, PX.y >> 1); } const k = Math.min(1, (aoOn ? 1100 : 640) / Math.max(PX.x, PX.y)); mirror = target(Math.max(2, Math.round(PX.x * k)), Math.max(2, Math.round(PX.y * k)), { depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); U.tM.value = mirror.texture;
    glowT = []; let w = PX.x, h = PX.y; for (let i = 0; i < 6 && Math.min(w, h) > 8; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); glowT.push(target(w, h)); } fresh = true;
  }
  let fresh = true;
  // ---------- camera
  let film = null; // The opening scene: { k, from, to, fov }. k = 0 is its own camera, k = 1 the one of the game.
  const cam = { x: 0, z: 0, dist: 20, shake: 0, y: 0 }, FOV = camera.fov, aim = new T.Vector3(), DIR = new T.Vector3(), sway = new T.Vector2();
  function view(zoom, angle) { const u = T.MathUtils.degToRad(angle); DIR.set(TURN[0] * Math.cos(u), Math.sin(u), TURN[1] * Math.cos(u)); steep = Math.tan(u); const k = 2 * Math.tan(T.MathUtils.degToRad(FOV / 2)); cam.dist = Math.max(small ? 20.5 : 23.5, 10. / (k * camera.aspect)) * zoom; const s = cam.shake, t = U.time.value * 40; camera.position.set(cam.x, .6 + cam.y, cam.z).addScaledVector(DIR, cam.dist); aim.set(cam.x, .6 + cam.y, cam.z);
    const near = film ? .3 : 1.5, fov = film ? film.fov + (FOV - film.fov) * film.k : FOV; if (film) { camera.position.lerp(film.from, 1 - film.k); aim.lerp(film.to, 1 - film.k); } if (near !== camera.near || fov !== camera.fov) { camera.near = near; camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.lookAt(aim); camera.position.x += Math.sin(t * 1.3) * s; camera.position.y += Math.sin(t * 1.7 + 2) * s; camera.updateMatrixWorld(); }
  const ray = new T.Raycaster(), ndc = new T.Vector2(), spot = new T.Vector3();
  function pointAt(px, py, h) { ndc.set(px / W * 2 - 1, 1 - py / H * 2); ray.setFromCamera(ndc, camera); const o = ray.ray.origin, d = ray.ray.direction, t = (h - o.y) / d.y; return { x: o.x + d.x * t, z: o.z + d.z * t }; }
  const sees = (x, z, m = 1.05, y = 1) => { spot.set(x, y, z).project(camera); return Math.abs(spot.x) < m && Math.abs(spot.y) < m + .06; }, screen = (x, y, z) => { spot.set(x, y, z).project(camera); return { x: (spot.x + 1) / 2 * W, y: (1 - spot.y) / 2 * H }; };
  const you = { x: 0, z: 0 }; const fr = new T.Frustum(), PV = new T.Matrix4();
  function ambience(t) { // Fires, police lights and steam that belong to the city itself.
    if (onRoof) return; const near = (x, z, d) => Math.abs(x - cam.x) < d && Math.abs(z - cam.z) < d;
    for (const f of fires) if (near(f.x, f.z, 27)) { const w = .8 + .2 * Math.sin(t * 11 + f.i * 5) * Math.sin(t * 7.3 + f.i); for (let k = 0; k < 3; k++) put(flames, f.x + (k - 1) * .42 * f.s, f.y - .1, f.z + (k % 2) * .16, .62 * f.s, .8, .85 * f.s * (k === 1 ? 1.25 : .9), 0, 0, f.i * .37 + k * .21); put(glow, f.x, f.y + .5, f.z, 2.2 * f.s, .12 * w, 1, .34, .06); lamp(f.x, f.y + .9, f.z, .62 * f.s * w, .20 * f.s * w, .035 * f.s * w, 6 * Math.max(.7, f.s)); const u = (t * .32 + f.i * .7) % 1; for (let k = 0; k < 3; k++) { const v = (u + k / 3) % 1; put(smoke, f.x + Math.sin(f.i + k * 2 + v * 2) * .5 * v, f.y + .9 * f.s + v * 3.4, f.z, (.35 + v * 1.1) * f.s, .30 * Math.sin(v * 3.14), .12, .11, .11, k * .3 + f.i, 0); } const e = (t * .9 + f.i) % 1; put(glow, f.x + Math.sin(f.i * 9 + Math.floor(t * .9 + f.i) * 5) * .5, f.y + .6 + e * 2.4, f.z, .05, (1 - e) * 7, 1, .4, .06); }
    for (const l of posts) if (near(l.x, l.z, 27)) { put(glow, l.x, l.y - .15, l.z, .75, 1.3, l.r, l.g, l.b); put(glow, l.x, l.y - 1., l.z, 4.4, .055, l.r, l.g, l.b); }
    for (const p of police) if (near(p.x, p.z, 26)) { const a = Math.floor(t * 5.2) % 4, L = Math.cos(p.r) * .38, Z = -Math.sin(p.r) * .38; if (a < 2) { lamp(p.x + L, p.y + .1, p.z + Z, .10, .25, 2.4, 9); put(glow, p.x + L, p.y, p.z + Z, .9, .8, .06, .2, 1); } else { lamp(p.x - L, p.y + .1, p.z - Z, 2.4, .10, .06, 9); put(glow, p.x - L, p.y, p.z - Z, .9, .8, 1, .05, .03); } }
  }
  const posts = PLAN.lights.filter((l) => l[0] === 'street' && l[2] > 5).map(([, x, y, z, r, g, b]) => ({ x, y, z, r, g, b }));
  const steam = PLAN.marks.filter((m) => PICN[m[0]] === 'hole').map((m, i) => ({ x: m[1], z: m[2], i }));
  function draw(dt) {
    U.time.value += dt; const t = U.time.value; ambience(t);
    if (!onRoof) for (const s of steam) if (s.i % 3 !== 1 && Math.abs(s.x - cam.x) < 24 && Math.abs(s.z - cam.z) < 24) for (let k = 0; k < 6; k++) { const v = (t * .22 + k / 6 + s.i * .13) % 1; put(smoke, s.x + Math.sin(t * .4 + k * 2.1 + s.i) * .3 * v + v * .7, .1 + v * 2.6, s.z - v * .3, .25 + v * .95, .20 * Math.sin(v * 3.14), .8, .82, .85, k * .17 + s.i, .3); }
    let m = 0; for (const s of spots) if (s) { s.t += dt; const k = s.size * Math.min(1, .4 + .6 * Math.sqrt(s.t / .2)); mess.set(m++, s.pic, s.x, s.z, k, k, s.r, s.kind ? .75 : .96, s.kind ? 0 : 1, s.kind ? .3 : 1); } mess.send(m);
    for (const l of lamps) l.d = ((l.x - you.x) ** 2 + (l.z - you.z) ** 2 * 1.3 + 4) / (l.r + l.g + l.b); lamps.sort((a, b) => a.d - b.d); for (let i = 0; i < LAMPS; i++) { const l = lamps[i]; if (l) { U.lp.value[i].set(l.x, l.y, l.z, l.reach); U.lc.value[i].set(l.r, l.g, l.b); } else { U.lp.value[i].set(0, -99, 0, 1); U.lc.value[i].set(0, 0, 0); } }
    for (const k in people) { const c = people[k]; c.mesh.count = c.shade.count = c.n; if (c.ghost) c.ghost.count = film ? 0 : c.n; if (!c.n) continue; c.mesh.instanceMatrix.needsUpdate = true; for (const a in c.at) c.at[a].needsUpdate = true; }
    for (const k in loose) { const q = loose[k]; q.m.count = q.n; if (q.n) { q.m.instanceMatrix.needsUpdate = true; q.more.needsUpdate = true; } }
    for (const q of flying) { q.m.geometry.instanceCount = q.n; if (q.n) q.a.needsUpdate = q.b.needsUpdate = q.c.needsUpdate = true; }
    spot.set(you.x, 1.0, you.z).project(camera); const d = camera.position.distanceTo(V1.set(you.x, 1, you.z)); if (you.on && !film) U.hole.value.set((spot.x + 1) / 2 * PX.x, (spot.y + 1) / 2 * PX.y, PX.y * 1.9 / (d * 2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2))), d - 1.2); else U.hole.value.z = 0;
    camera.updateMatrixWorld(); PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(PV); renderer.info.reset();
    const shine = U.torchCol.value.x > .01; U.casts.value = (castOn || film) && shine ? 1 : 0; air.visible = shine && castOn && !film;
    if (air.visible) { const o = U.torch.value, d = U.torchTo.value; air.position.set(o.x, 1.05, o.z); air.rotation.set(0, Math.atan2(-d.x, -d.z), 0); air.scale.set(o.w * 1.1, 1, o.w); air.updateMatrixWorld(); }
    if (U.casts.value) { // Once more from the flashlight, only how far things are.
      const o = U.torch.value; eye.position.set(o.x, o.y, o.z); eye.lookAt(V1.copy(eye.position).add(U.torchTo.value)); eye.far = o.w + 1; eye.updateProjectionMatrix(); eye.updateMatrixWorld(); U.torchMat.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse); fr.setFromProjectionMatrix(U.torchMat.value);
      const hidden = []; for (const c of scene.children) if (c !== city && c.visible) { c.visible = false; hidden.push(c); } for (const c of city.children) if (c.visible) { if (cityMeshes.includes(c)) { c.material = castCity; c.frustumCulled = false; c.visible = !onRoof && fr.intersectsSphere(c.geometry.boundingSphere); } else c.visible = false; hidden.push(c); }
      for (const k in people) if ((k !== 'hero' || film) && people[k].n) { const m = people[k].mesh; m.material = people[k].cast; m.visible = true; } const solid = [loose.barrel, film && loose.gshut].filter((q) => q && q.n); for (const q of solid) { q.m.material = castLoose; q.m.visible = true; }
      renderer.setRenderTarget(tShade); renderer.clear(); renderer.render(scene, eye); for (const k in people) people[k].mesh.material = people[k].own; for (const q of solid) q.m.material = looseMat; for (const c of cityMeshes) { c.material = worldMat; c.frustumCulled = true; } for (const c of hidden) c.visible = true; fr.setFromProjectionMatrix(PV);
    }
    if (mirrorOn && !onRoof) { // The city upside down, small: this is what the wet streets show.
      const hidden = [], keep = new Set([city, flames.m, glow.m]); for (const k in people) if (people[k].n) { keep.add(people[k].mesh); people[k].mesh.material = people[k].twin; } for (const o of [...scene.children, cityGround, paint.m, ...city.children.filter((c) => !cityMeshes.includes(c))]) if (!keep.has(o) && o.visible) { o.visible = false; hidden.push(o); }
      const was = U.casts.value; U.casts.value = 0; U.flip.value = -1; for (const c of cityMeshes) { c.material = mirrorMat; c.frustumCulled = false; const b = c.geometry.boundingSphere; V2.set(b.center.x, -b.center.y, b.center.z); c.visible = fr.intersectsSphere(new T.Sphere(V2, b.radius)); }
      U.tM.value = null; renderer.setRenderTarget(mirror); renderer.setClearColor(0x05080f, 1); renderer.clear(); renderer.render(scene, camera); renderer.setClearColor(0x000000, 1); U.tM.value = mirror.texture; U.flip.value = 1; U.casts.value = was; for (const k in people) people[k].mesh.material = people[k].own; for (const c of cityMeshes) { c.material = worldMat; c.frustumCulled = true; c.visible = true; } for (const o of hidden) o.visible = true;
    } else if (fresh || onRoof !== wasRoof) { renderer.setRenderTarget(mirror); renderer.setClearColor(0x080c16, 1); renderer.clear(); renderer.setClearColor(0x000000, 1); fresh = false; } wasRoof = onRoof;
    renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera);
    if (glowOn) { let src = main.texture, w = PX.x, h = PX.y; glowT.forEach((g, i) => { down.uniforms.t.value = src; down.uniforms.px.value.set(1 / w, 1 / h); down.uniforms.first.value = i ? 0 : 1; run(down, g); src = g.texture; w = g.width; h = g.height; }); if (film?.air && U.casts.value && aoOn) shafts(film.air); for (let i = glowT.length - 1; i > 0; i--) { up.uniforms.t.value = glowT[i].texture; up.uniforms.px.value.set(1 / glowT[i].width, 1 / glowT[i].height); up.uniforms.k.value = 1.0; run(up, glowT[i - 1]); } }
    if (aoOn) { const u = nearness.uniforms, k = Math.tan(T.MathUtils.degToRad(camera.fov / 2)); u.d.value = main.depthTexture; u.lens.value.set(camera.near, camera.far, k * camera.aspect, k); u.px.value.set(1 / PX.x, 1 / PX.y); run(nearness, aoA); calm.uniforms.t.value = aoA.texture; calm.uniforms.px.value.set(1 / aoA.width, 1 / aoA.height); run(calm, aoB); } F.ao.value = aoOn ? aoB.texture : white; F.crisp.value = ratio < 1 ? .30 : .16;
    F.t.value = main.texture; F.b.value = glowT[0].texture; F.glow.value = glowOn ? .115 : 0; run(final, null);
  }
  let wasRoof = false;
  // Light in damp air, for the opening scene: walks along every line of sight and asks at 18 places if the garage lamp gets there. Small and soft, added to the glow.
  const ray3 = [new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()], shaft = mat('out vec2 q; void main(){ q = position.xy; gl_Position = vec4(q, 0., 1.); }', `in vec2 q; uniform sampler2D dep; uniform vec4 lens; uniform vec3 at, fwd, rgt, upp; uniform float thick;
    float lit(vec3 p){ vec4 s = torchMat * vec4(p, 1.); vec3 u = s.xyz / s.w * .5 + .5; return texture(tS, vec3(u.xy, u.z - .0012 / s.w)); }
    void main(){ vec3 r = fwd + rgt * q.x + upp * q.y; float z = lens.x * lens.y / (lens.y - texture(dep, q * .5 + .5).r * (lens.y - lens.x)); vec3 a = (vec3(43., 0., -34.) - at) / r, b = (vec3(57., 3.6, -16.) - at) / r, lo = min(a, b), hi = max(a, b); float t0 = max(max(lo.x, lo.y), max(lo.z, .3)), t1 = min(min(hi.x, hi.y), min(hi.z, z)); if (t1 <= t0) discard;
      float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), s = 0.; for (int i = 0; i < 18; i++) { vec3 p = at + r * mix(t0, t1, (float(i) + j) / 18.), d = p - torch.xyz; float l = length(d), c = dot(d / l, torchTo), k = smoothstep(.80, .95, c) * pow(max(0., 1. - l / torch.w), 1.3) * smoothstep(.3, 1.5, l); if (k > .004) s += k * lit(p) * (.45 + .8 * noise(p.xz * .9 + vec2(p.y, time * .22))); }
      col = vec4(torchCol * s / 18. * (t1 - t0) * length(r) * thick, 1.); }`, { dep: { value: null }, lens: { value: new T.Vector4() }, thick: { value: 1 }, at: { value: ray3[0] }, fwd: { value: ray3[1] }, rgt: { value: ray3[2] }, upp: { value: ray3[3] } }, { transparent: true, depthTest: false, depthWrite: false, blending: T.AdditiveBlending });
  function shafts(k) { const h = Math.tan(T.MathUtils.degToRad(camera.fov / 2)); camera.matrixWorld.extractBasis(ray3[2], ray3[3], ray3[1]); ray3[0].copy(camera.position); ray3[1].negate(); ray3[2].multiplyScalar(h * camera.aspect); ray3[3].multiplyScalar(h); shaft.uniforms.dep.value = main.depthTexture; shaft.uniforms.lens.value.set(camera.near, camera.far, 0, 0); shaft.uniforms.thick.value = k; run(shaft, glowT[1]); }
  return { get film() { return film; }, set film(v) { film = v; }, mat, tex, here, scene, camera, renderer, cam, U, F, people, loose, glow, smoke, drops, lines, rings, under, flames, put, line, thing, lamp, torch, begin, add, lampFor, splat, clear, size, view, pointAt, sees, screen, draw, lookFrom, turn: (x, y) => [x * TURN[1] + y * TURN[0], y * TURN[1] - x * TURN[0]], zone, part, you, cut, stock, PLAN, ROOF, small,
    ready: async () => { await Promise.all(wait); for (let i = 0; i < all.length; i++) { renderer.initTexture(all[i]); onLoad(.7 + .25 * (i + 1) / all.length); await new Promise((r) => setTimeout(r)); } },
    warm() { lookFrom(0, 0, 9); view(1, 50); begin(); for (const k in people) add(k, 0, 0, 0, 1, { r0: 0, r1: 0, f: 0 }); thing('barrel', 0, 0, 0, 0); torch({ x: 0, y: 1.3, z: 0, dx: 0, dz: -1 }); draw(0); begin(); torch(null); onLoad(1); }, progress: (f) => { onLoad = f; }, get ratio() { return ratio; }, get onRoof() { return onRoof; }, get W() { return W; }, get H() { return H; } };
}
