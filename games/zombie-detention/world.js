/* Zombie Detention, everything that is drawn.
   Each room was built and lit in Blender (light maps + colour table), so the browser only has to look the light up.
   Characters are vertex tables: every frame of every walk is stored in a texture and picked in the vertex shader, so a
   whole horde is one draw call per kind of zombie. Their light comes from one small light map of the whole school.
   Shadows are the same shapes pressed flat along the sun. They only mark the floor (in the stencil), and the marked floor is
   then painted again without sunlight, so a shadow never looks darker than a real one would.
   Walls south of you sink down, or you would only see their backs.
   The roof is a room of its own, next to the school on the map: zone(true) shows it, with the street far below. */
function createWorld(canvas, base) {
  const T = THREE, D = window.ZOMBIE_DATA, MAP = window.ZOMBIE_MAP, WX = MAP.x1 - MAP.x0, WZ = MAP.z1 - MAP.z0;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = T.LinearSRGBColorSpace; // The colour table already gives finished screen colours.
  renderer.setClearColor(0x05060a, 1);
  renderer.autoClear = true;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(31.9, 16 / 9, 1, 60);
  const SUN = new T.Vector3(1, .40, -.22).normalize(); // Points at the sun.

  // ---------- files
  const wait = [], loader = new T.TextureLoader(), all = [];
  const small = matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory || 8) <= 4; // Little memory: keep the pictures of the walls and tables smaller.
  let done = 0, total = 0, onLoad = () => {};
  function tex(name, srgb, max = 0) {
    total++;
    const t = new T.Texture(), mips = true; all.push(t);
    wait.push(new Promise((ok, bad) => loader.load(base + name, (l) => {
      t.image = l.image; if (small && max && l.image.width > max) { const c = document.createElement('canvas'); c.width = max; c.height = Math.round(l.image.height * max / l.image.width); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(l.image, 0, 0, c.width, c.height); t.image = c; }
      t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.generateMipmaps = mips;
      t.minFilter = mips ? T.LinearMipmapLinearFilter : T.LinearFilter; t.magFilter = T.LinearFilter;
      t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; done++; onLoad(done / total * .75); ok();
    }, undefined, () => bad(new Error('Could not load ' + name)))));
    return t;
  }
  const lut = new T.Data3DTexture(new Uint8Array(32 * 32 * 32 * 4), 32, 32, 32);
  lut.format = T.RGBAFormat; lut.minFilter = lut.magFilter = T.LinearFilter; lut.unpackAlignment = 1;
  wait.push(new Promise((ok, bad) => {
    const im = new Image();
    im.onload = () => {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 32;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
      const p = x.getImageData(0, 0, 1024, 32).data, o = lut.image.data;
      for (let g = 0; g < 32; g++) for (let i = 0; i < 1024; i++) {
        const s = (g * 1024 + i) * 4, d = (((i >> 5) * 32 + g) * 32 + (i & 31)) * 4;
        o[d] = p[s]; o[d + 1] = p[s + 1]; o[d + 2] = p[s + 2]; o[d + 3] = 255;
      }
      lut.needsUpdate = true; ok();
    };
    im.onerror = () => bad(new Error('Could not load lut.png'));
    im.src = base + 'lut.png';
  }));

  const bytes = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
  const u16 = (s) => new Uint16Array(bytes(s)), i8 = (s) => new Int8Array(bytes(s)), u8 = (s) => new Uint8Array(bytes(s));
  function geometry(g) {
    const q = u16(g.p), p = new Float32Array(q.length), geo = new T.BufferGeometry();
    for (let i = 0; i < q.length; i++) p[i] = g.lo[i % 3] + q[i] / 65535 * (g.hi[i % 3] - g.lo[i % 3]);
    geo.setAttribute('position', new T.BufferAttribute(p, 3));
    if (g.uv) geo.setAttribute('uv', new T.BufferAttribute(u16(g.uv), 2, true));
    if (g.c) geo.setAttribute('color', new T.BufferAttribute(u8(g.c), 3, true));
    if (g.n3) geo.setAttribute('normal', new T.BufferAttribute(i8(g.n3), 3, true));
    geo.setIndex(new T.BufferAttribute(u16(g.i), 1));
    return geo;
  }

  // ---------- shared shader parts
  // Where there is floor (rooms and doorways). Zombies coming in through a dark door are not drawn before they are inside.
  const inside = new T.DataTexture(new Uint8Array(Math.round(WX * 8) * Math.round(WZ * 8)), Math.round(WX * 8), Math.round(WZ * 8), T.RedFormat); inside.magFilter = inside.minFilter = T.LinearFilter; inside.unpackAlignment = 1;
  { const d = inside.image, fill = (x0, z0, x1, z1) => { for (let j = Math.max(0, Math.round((MAP.z1 - z1) * 8)); j < Math.min(d.height, Math.round((MAP.z1 - z0) * 8)); j++) for (let i = Math.max(0, Math.round((x0 - MAP.x0) * 8)); i < Math.min(d.width, Math.round((x1 - MAP.x0) * 8)); i++) d.data[j * d.width + i] = 255; };
    for (const o of MAP.rooms) { const e = o.open ? 1.6 : .3; fill(o.x - o.X - e, o.z - o.Y - e, o.x + o.X + e, o.z + o.Y + e); } inside.needsUpdate = true; }
  const U = { // Uniforms that every material shares (the same objects, so one change reaches all).
    lut: { value: lut }, res: { value: new T.Vector2(1, 1) }, time: { value: 0 }, sunDir: { value: SUN }, fine: { value: 1 },
    flash: { value: new T.Vector4(0, 0, 0, 0) }, flashCol: { value: new T.Vector3(1, .55, .18) },
    tAmb: { value: tex('world-amb.webp') }, tSun: { value: tex('world-sun.webp', false, 1280) }, tIn: { value: inside },
    lampPos: { value: [0, 0, 0].map(() => new T.Vector3(0, -99, 0)) }, lampCol: { value: [0, 0, 0].map(() => new T.Vector3()) },
    rAmb: { value: MAP.amb }, rSun: { value: MAP.sun }, sign: { value: 1 }, dim: { value: 0 }, white: { value: 0 }, you: { value: new T.Vector2() },
  };
  const COMMON = `
    precision highp float; precision highp sampler3D;
    uniform sampler3D lut; uniform vec2 res; uniform float time, fine, sign, dim, white; uniform vec4 flash; uniform vec3 flashCol, sunDir;
    uniform sampler2D tAmb, tSun, tIn; uniform float rAmb, rSun;
    vec2 floorUv(vec2 p){ return vec2(p.x - ${MAP.x0.toFixed(2)}, ${MAP.z1.toFixed(2)} - p.y) / vec2(${WX.toFixed(2)}, ${WZ.toFixed(2)}); }
    vec3 un(vec3 c, float r){ return c * c * r; }`;
  const FRAG = `
    vec3 grade(vec3 c){
      vec2 q = gl_FragCoord.xy / res - .5; float v = 1. - .42 * smoothstep(.28, .85, length(q * vec2(1.05, 1.)));
      c = max(c, 0.) * v; vec3 e = clamp((log2(c + 1e-6) + 10.) / 16.5, 0., 1.);
      c = texture(lut, e * (31. / 32.) + .5 / 32.).rgb;
      return mix(mix(c, vec3(c.g * .5, 0., 0.) + c * vec3(1.05, .55, .55), dim), vec3(1., .96, .86), white);
    }
    vec3 flashAt(vec3 p){ vec3 d = p - flash.xyz; return flashCol * flash.w / (1. + dot(d, d) * 1.6); }
    float inRoom(vec3 p){ return step(.5, texture(tIn, floorUv(p.xz)).r); }`;
  const mat = (vs, fs, u = {}, o = {}) => new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: { ...U, ...u }, vertexShader: COMMON + vs, fragmentShader: COMMON + FRAG + '\nout vec4 col;\n' + fs, ...o });

  // ---------- the rooms
  // The neon signs as seen in the wet floor: follow the mirrored view line to the north wall and look what hangs there.
  const REFLECT = `
    uniform vec4 signAt[NS]; uniform vec3 signCol[NS]; uniform float northWall, cut;
    float slab(vec2 p, vec2 c, vec2 h, float s){ vec2 d = abs(p - c) - h; return (1. - smoothstep(0., s, d.x)) * (1. - smoothstep(0., s, d.y)); }
    vec3 mirror(vec3 p, vec3 n, float blur){
      vec3 r = reflect(normalize(p - cameraPosition), n), o = vec3(0.);
      if (r.z < -.02 && cut > 2.) { float t = (northWall - p.z) / r.z; vec2 h = (p + r * t).xy; float s = .12 + t * blur;
        for (int i = 0; i < NS; i++) { vec3 c = signCol[i]; o += c * 4.8 * (c.r < .05 && c.b > .9 ? sign : 1.) * slab(h, signAt[i].xy, signAt[i].zw, s) / (1. + s * 1.5); } }
      return o;
    }`;
  const FLOORFS = (sun) => `
    uniform sampler2D tFloor, tWet, tA, tS; uniform float rA, rS; in vec3 wp; in vec2 vu; ${REFLECT}
    void main(){
      vec3 a = texture(tFloor, vu).rgb; vec3 l = un(texture(tA, vu).rgb, rA)${sun ? ' + un(texture(tS, vu).rgb, rS)' : ''} + flashAt(wp);
      vec3 c = a * l;
      if (fine > .5) { float w = texture(tWet, vu).r; vec3 n = normalize(vec3((a.r - .25) * .05, 1., (a.g - .25) * .05)); c += mirror(wp, n, mix(.5, .10, w)) * mix(.035, .22, w); }
      col = vec4(grade(c), 1.);
    }`;
  const ROOMVS = 'out vec2 vu; out vec3 wp; void main(){ vu = uv; vec4 p = modelMatrix * vec4(position, 1.); wp = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }';
  const sillGeo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), sill = mat(ROOMVS, 'in vec3 wp; void main(){ vec3 l = un(textureLod(tAmb, floorUv(wp.xz), 1.).rgb, rAmb) + vec3(.03, .04, .06); col = vec4(grade(vec3(.17, .16, .15) * (l + flashAt(wp))), 1.); }');
  const LOW = .28, HIGH = 2.95, rooms = MAP.rooms.map((o) => {
    const at = new T.Group(); at.position.set(o.x, 0, o.z); scene.add(at); const cutAt = { value: HIGH }, defs = { NS: o.signs.length };
    // Doorways: middle x and z, half width, half depth. They get a floor, and nothing hangs over them when the wall is down.
    const doors = [...o.doors.north.map((x) => [x, -o.Y - .3, .85, .3]), ...o.doors.west.map((z) => [-o.X - .3, z, .3, .85]), ...o.doors.east.map((z) => [o.X + .3, z, .3, .85]), ...o.dark.map(([x, z, dx, dz]) => dz ? [x, -o.Y - .15, .85, .15] : [-Math.sign(dx) * (o.X + .15), z, .15, .85])];
    for (const [x, z, w, d] of doors) { const m = new T.Mesh(sillGeo, sill); m.position.set(x, 0, z); m.scale.set(w * 2, 1, d * 2); m.renderOrder = -9.5; at.add(m); }
    if (!doors.length) doors.push([0, -999, .1, .1]); const u = { tFloor: { value: tex(o.name + '-floor.webp', true, 1536) }, tWet: { value: tex(o.name + '-wet.webp', false, 640) }, tA: { value: tex(o.name + '-amb.webp') }, tS: { value: tex(o.name + '-sun.webp', false, 1024) }, rA: { value: o.range.amb }, rS: { value: o.range.sun },
      signAt: { value: o.signs.map((s) => new T.Vector4(o.x + s[0], s[1], s[2], s[3])) }, signCol: { value: o.signs.map((s) => new T.Vector3(s[4], s[5], s[6])) }, northWall: { value: o.z - o.Y }, cut: cutAt };
    // The floor. A long hall is stored as strips above each other.
    const g = new T.BufferGeometry(), v = [], q = [], ix = []; for (let k = 0; k < o.rows; k++) { const x0 = -o.X + 2 * o.X * k / o.rows, x1 = x0 + 2 * o.X / o.rows, i = k * 4; v.push(x0, 0, o.Y, x1, 0, o.Y, x1, 0, -o.Y, x0, 0, -o.Y); const a = 1 - (k + 1) / o.rows, b = 1 - k / o.rows; q.push(0, a, 1, a, 1, b, 0, b); ix.push(i, i + 1, i + 2, i, i + 2, i + 3); }
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(q, 2)); g.setIndex(ix);
    const floor = new T.Mesh(g, mat(ROOMVS, FLOORFS(true), u, { defines: defs })); floor.renderOrder = -10; at.add(floor);
    const shaded = new T.Mesh(g, mat(ROOMVS, FLOORFS(false), u, { defines: defs, stencilWrite: true, stencilRef: 1, stencilFunc: T.EqualStencilFunc })); shaded.renderOrder = -8.5; at.add(shaded);
    // Walls, tables and everything else that stands still. "cut" presses the walls down, but keeps the order of their layers.
    at.add(new T.Mesh(geometry(o.props), mat(
      `uniform float cut; out vec2 vu; out vec3 wp; void main(){ vu = uv; vec3 q = position; if (cut < 2.9 && (q.z < ${(1.15 - o.Y).toFixed(2)} || abs(q.x) > ${(o.X - .02).toFixed(2)}) && q.y > cut) q.y = cut + (q.y - cut) * .004; vec4 p = modelMatrix * vec4(q, 1.); wp = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
      `uniform sampler2D tAlb, tPA, tPS; uniform float rPA, rPS, cut; uniform vec2 you; uniform vec4 door[${doors.length}]; in vec2 vu; in vec3 wp;
      void main(){ if (wp.y > (cut < 2.3 ? .1 : 2.2)) for (int i = 0; i < ${doors.length}; i++) { vec2 e = abs(wp.xz - door[i].xy) - door[i].zw; if (max(e.x, e.y) < .0 && (cut < 2.3 || distance(you, door[i].xy) < 1.7)) discard; } vec3 c = texture(tAlb, vu).rgb * (un(texture(tPA, vu).rgb, rPA) + un(texture(tPS, vu).rgb, rPS) + flashAt(wp)); col = vec4(grade(c), 1.); }`,
      { cut: cutAt, door: { value: doors.map(([x, z, w, d]) => new T.Vector4(o.x + x, o.z + z, w === .85 ? w : .42, d === .85 ? d : .42)) }, tAlb: { value: tex(o.name + '-props.webp', true, 1280) }, tPA: { value: tex(o.name + '-pamb.webp', false, 768) }, tPS: { value: tex(o.name + '-psun.webp', false, 768) }, rPA: { value: o.range.pamb }, rPS: { value: o.range.psun } })));
    const lit = new T.Mesh(geometry(o.neon), mat('out vec3 vc; void main(){ vc = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      'in vec3 vc; void main(){ float s = vc.r < .05 && vc.b > .9 ? sign : 1.; col = vec4(grade(vc * 5.2 * s), 1.); }', {}, { vertexColors: true })); at.add(lit);
    const signs = new T.Group(); at.add(signs);
    for (const [x, y, w, , cr, cg, cb] of o.signs) if (w > .5) { // A soft halo around each sign.
      const m = new T.Mesh(new T.PlaneGeometry(w * 2 + 2, 2), mat('out vec2 q; void main(){ q = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        `in vec2 q; void main(){ vec2 e = max(abs(q) - vec2(.62, .12), 0.) / vec2(.38, .88); float s = max(0., 1. - length(e)); col = vec4(vec3(${Math.min(1, cr + .03).toFixed(2)}, ${Math.min(1, cg + .05).toFixed(2)}, ${Math.min(1, cb + .08).toFixed(2)}) * s * s * s * .42 ${cr < .05 && cb > .9 ? '* sign' : ''}, 1.); }`, {}, { transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      m.position.set(x, y, -o.Y + .3); m.rotation.x = -.38; m.renderOrder = 4; signs.add(m); }
    if (o.name === 'canteen') { // Sunset behind the canteen's windows.
      const sky = new T.Mesh(new T.PlaneGeometry(14, 2.6), mat('out vec2 vu; void main(){ vu = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', 'in vec2 vu; void main(){ col = vec4(grade(mix(vec3(5.5, 1.9, .55), vec3(2.2, .5, .75), vu.y)), 1.); }'));
      sky.rotation.y = -Math.PI / 2; sky.position.set(o.X + .28, 1.4, 0); signs.add(sky); }
    at.visible = !o.open; return { ...o, at, cutAt, lit, signs };
  });
  // The street below the roof: one picture on a flat plane, drawn from the camera's angle.
  const roof = rooms.find((o) => o.open), Y = MAP.yard, street = new T.Mesh(new T.PlaneGeometry(Y.x * 2, Y.y1 - Y.y0).rotateX(-Math.PI / 2), mat('out vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', `uniform sampler2D tStreet; in vec2 q; void main(){ vec3 c = un(texture(tStreet, q).rgb, ${Y.r.toFixed(2)}); col = vec4(grade(c * .85 + vec3(.012, .016, .030)), 1.); }`, { tStreet: { value: tex('roof-yard.webp', false, 1280) } }));
  street.position.set(roof.x, Y.h, roof.z - (Y.y0 + Y.y1) / 2); street.visible = false; scene.add(street); let onRoof = false;
  function zone(up) { onRoof = up; for (const o of rooms) o.at.visible = !!o.open === up; street.visible = up; plates.m.visible = !up; pools.length = 0; nextSplat = 0; }
  const LAMPS = MAP.rooms.flatMap((o) => o.signs.filter((s) => s[2] > .5).map((s) => ({ p: new T.Vector3(o.x + s[0], 2.1, o.z - o.Y + .6), c: new T.Vector3(s[4], s[5] + .05, s[6] + .08), flicker: s[4] < .05 && s[6] > .9 })));
  // Which walls are in the way, and which three signs light the characters.
  function lookFrom(x, z, dt) {
    U.you.value.set(x, z);
    for (const o of rooms) { const want = !o.open && o.z - o.Y > z - .1 ? LOW : HIGH, c = o.cutAt; c.value += (want - c.value) * Math.min(1, dt * 11); if (Math.abs(want - c.value) < .01) c.value = want; o.lit.visible = o.signs.visible = c.value > 2.2; }
    LAMPS.sort((a, b) => (a.p.x - x) ** 2 + (a.p.z - z) ** 2 - (b.p.x - x) ** 2 - (b.p.z - z) ** 2);
    for (let i = 0; i < 3; i++) { U.lampPos.value[i].copy(LAMPS[i].p); U.lampCol.value[i].copy(LAMPS[i].c).multiplyScalar(LAMPS[i].flicker ? U.sign.value : 1); }
  }

  // ---------- characters
  const MAX = 110, dummy = new T.Object3D(), M4 = new T.Matrix4(), Q = new T.Quaternion(), UP = new T.Vector3(0, 1, 0), V1 = new T.Vector3(), V2 = new T.Vector3();
  const VAT = `
    uniform highp sampler2D tPos, tNor; uniform vec3 lo, hi; in float vid, low; in vec4 anim, more;
    vec3 at(float r){ return lo + texelFetch(tPos, ivec2(int(vid + .5), int(r + .5)), 0).xyz * (hi - lo); }
    vec3 nt(float r){ return texelFetch(tNor, ivec2(int(vid + .5), int(r + .5)), 0).xyz; }
    vec3 yaw(vec3 p, float a){ float s = sin(a), c = cos(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
    vec3 pose(){ vec3 p = mix(at(anim.x), at(anim.y), anim.z); if (more.y > .001) p = mix(p, at(more.x), more.y);
      p = yaw(p, more.z * low); float q = more.w; p.y *= 1. - q * .93; p.xz *= 1. + q * .75; return p; }`;
  const CHARVS = VAT + `
    out vec2 vu; out vec3 wp, vn; out float hurt, gone;
    void main(){ vu = uv; hurt = anim.w; gone = more.w; vec3 n = mix(nt(anim.x), nt(anim.y), anim.z); if (more.y > .001) n = mix(n, nt(more.x), more.y); n = yaw(n, more.z * low);
      vec4 p = instanceMatrix * vec4(pose(), 1.); wp = p.xyz; vn = mat3(instanceMatrix) * n; gl_Position = projectionMatrix * viewMatrix * p; }`;
  const CHARFS = `
    uniform sampler2D tAlb, tN; uniform vec3 eye, lampPos[3], lampCol[3]; in vec2 vu; in vec3 wp, vn; in float hurt, gone;
    void main(){
      if (inRoom(wp) < .5) discard;
      vec4 a = texture(tAlb, vu); vec3 n = normalize(vn);
      if (fine > .5) { vec3 dx = dFdx(wp), dy = dFdy(wp); vec2 ux = dFdx(vu), uy = dFdy(vu); vec3 t = dx * uy.y - dy * ux.y, b = dy * ux.x - dx * uy.x; float k = inversesqrt(max(dot(t, t), dot(b, b)) + 1e-12);
        vec3 m = texture(tN, vu).xyz * 2. - 1.; n = normalize(t * k * m.x * 1.4 + b * k * m.y * 1.4 + n * m.z); }
      vec2 f = floorUv(wp.xz); vec3 amb = un(textureLod(tAmb, f, 1.).rgb, rAmb);
      vec2 g = floorUv(wp.xz - sunDir.xz / sunDir.y * wp.y); vec3 sl = un(textureLod(tSun, g, 0.).rgb, rSun); float sv = smoothstep(.12, .75, sl.r) * step(0., min(g.x, g.y)) ;
      if (g.x > 1. || g.y > 1. || g.x < 0. || g.y < 0.) sv = .35;
      vec3 v = normalize(cameraPosition - wp), h = normalize(v + sunDir); float nl = max(dot(n, sunDir), 0.);
      vec3 l = amb * mix(.55, 1.45, n.y * .5 + .5) + vec3(.10, .13, .20) * (.6 + .4 * n.y) + vec3(1., .42, .20) * 3.9 * nl * sv;
      for (int i = 0; i < 3; i++) { vec3 pd = lampPos[i] - wp; float pl = dot(pd, pd); l += lampCol[i] * 2.4 * max(dot(n, pd) / sqrt(pl), 0.) / (1. + pl * .45); }
      vec3 fd = flash.xyz - wp; l += flashAt(wp) * max(dot(n, normalize(fd)), .15) * 1.4;
      float rim = pow(1. - max(dot(n, v), 0.), 3.); l += (vec3(.25, .42, .75) + vec3(1., .42, .2) * sv) * rim * .8;
      vec3 c = a.rgb * l + vec3(1., .5, .28) * pow(max(dot(n, h), 0.), 28.) * sv * .5;
      c += eye * (1. - a.a) * 6.; c = mix(c, vec3(1.5, 2.1, 1.0), hurt * .32 * (1. - gone)); c = mix(c, vec3(.16, .74, .03) * l + vec3(1., .85, .6) * pow(max(dot(n, h), 0.), 60.) * (sv + .2), smoothstep(0., .35, gone)); col = vec4(grade(c), 1.);
    }`;
  const SHADOWVS = VAT + 'out vec3 wp; void main(){ vec4 p = instanceMatrix * vec4(pose(), 1.); p.xz -= sunDir.xz / sunDir.y * p.y; p.y = .002; wp = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }';
  const chars = {};
  function character(name, max, eye) {
    const g = D.chars[name], geo = new T.InstancedBufferGeometry(), n = g.n, ids = new Float32Array(n);
    for (let i = 0; i < n; i++) ids[i] = i;
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('vid', new T.BufferAttribute(ids, 1)); geo.setAttribute('uv', new T.BufferAttribute(u16(g.uv), 2, true));
    geo.setAttribute('low', new T.BufferAttribute(u8(g.low), 1, true)); geo.setIndex(new T.BufferAttribute(u16(g.i), 1));
    const p = u16(g.p), q = i8(g.n3), N = n * g.rows, fp = new Uint16Array(N * 4), fn = new Int8Array(N * 4), half = T.DataUtils.toHalfFloat;
    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { fp[i * 4 + k] = half(p[i * 3 + k] / 65535); fn[i * 4 + k] = q[i * 3 + k]; }
    const tp = new T.DataTexture(fp, n, g.rows, T.RGBAFormat, T.HalfFloatType), tn = new T.DataTexture(fn, n, g.rows, T.RGBAFormat, T.ByteType);
    tn.internalFormat = 'RGBA8_SNORM'; tp.needsUpdate = tn.needsUpdate = true;
    const anim = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4), more = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    anim.setUsage(T.DynamicDrawUsage); more.setUsage(T.DynamicDrawUsage); geo.setAttribute('anim', anim); geo.setAttribute('more', more);
    const u = { tPos: { value: tp }, tNor: { value: tn }, lo: { value: new T.Vector3(...g.lo) }, hi: { value: new T.Vector3(...g.hi) }, tAlb: { value: tex(name + '.webp', true) }, tN: { value: tex(name + '-n.webp') }, eye: { value: new T.Vector3(...eye) } };
    const mesh = new T.InstancedMesh(geo, mat(CHARVS, CHARFS, u), max), shade = new T.InstancedMesh(geo, mat(SHADOWVS, 'in vec3 wp; void main(){ col = vec4(0.); }', u, { side: T.DoubleSide, colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilZPass: T.ReplaceStencilOp }), max);
    shade.instanceMatrix = mesh.instanceMatrix; mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); mesh.frustumCulled = shade.frustumCulled = false; shade.renderOrder = -9;
    mesh.count = shade.count = 0; scene.add(shade, mesh);
    chars[name] = { mesh, shade, anim, more, count: 0, max, meta: g };
  }
  character('player', 1, [0, 0, 0]);
  character('walkA', MAX, [1, .75, .08]); character('walkB', MAX, [1, .75, .08]); character('cook', 24, [1, .6, .05]); character('coach', 24, [1, .25, .05]);
  // One frame's worth of characters: begin(), add() for each, end().
  function begin() { for (const k in chars) chars[k].count = 0; glow.n = blob.n = staples.n = 0; }
  function add(kind, x, z, dir, scale, a) {
    const c = chars[kind]; if (c.count >= c.max) return;
    const i = c.count++; dummy.position.set(x, a.y || 0, z); dummy.rotation.set(a.lean || 0, dir, 0, 'YXZ'); dummy.scale.setScalar(scale); dummy.updateMatrix(); c.mesh.setMatrixAt(i, dummy.matrix);
    c.anim.setXYZW(i, a.r0, a.r1, a.f, a.hurt || 0); c.more.setXYZW(i, a.act || 0, a.actW || 0, a.legs || 0, a.squash || 0);
    if (!(a.squash > .3)) {
      if (!a.y) quad(blob, x, .014, z, .62 * scale, .5);
      if (kind !== 'player') quad(glow, x - Math.sin(dir) * .2 * scale, 1.78 * scale + (a.y || 0), z - Math.cos(dir) * .2 * scale, a.mad ? .46 : .30, a.mad ? .55 : .26, a.mad ? 1 : 1, a.mad ? .12 : .62, a.mad ? .05 : .08);
    }
  }
  function end() {
    for (const k in chars) { const c = chars[k]; c.mesh.count = c.shade.count = c.count; c.mesh.instanceMatrix.needsUpdate = c.anim.needsUpdate = c.more.needsUpdate = true; }
    for (const q of [glow, blob]) flush(q);
  }

  // ---------- flat quads that face the camera (glow, dust) or lie on the floor (soft shadow under the feet)
  function quads(max, lying, fs, blending) {
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4), b = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(T.DynamicDrawUsage); b.setUsage(T.DynamicDrawUsage); g.setAttribute('a', a); g.setAttribute('b', b);
    const m = new T.Mesh(g, mat(`in vec4 a, b; out vec2 q; out vec4 k; out vec3 wp; void main(){ q = position.xy; k = b; vec3 p = a.xyz; ${lying ? 'p.xz += q * a.w; wp = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);' : 'wp = p; vec4 v = viewMatrix * vec4(p, 1.); v.xy += q * a.w; gl_Position = projectionMatrix * v;'} }`,
      'in vec2 q; in vec4 k; in vec3 wp;' + fs, {}, { transparent: true, depthWrite: false, blending, side: T.DoubleSide }));
    m.frustumCulled = false; scene.add(m); return { m, a, b, n: 0, max };
  }
  function quad(q, x, y, z, s, alpha, r = 0, g = 0, b = 0) { if (q.n >= q.max) return; q.a.setXYZW(q.n, x, y, z, s); q.b.setXYZW(q.n++, r, g, b, alpha); }
  function flush(q) { q.m.geometry.instanceCount = q.n; q.a.needsUpdate = q.b.needsUpdate = true; }
  const SOFT = 'void main(){ float d = length(q); if (d > 1.) discard; float s = 1. - d; ';
  const blob = quads(160, true, SOFT + 'if (inRoom(wp) < .5) discard; col = vec4(0., 0., .02, s * s * k.a * 1.15); }', T.NormalBlending); blob.m.renderOrder = -8;
  const glow = quads(600, false, SOFT + 'if (inRoom(wp) < .5) discard; col = vec4(k.rgb * s * s * k.a, 1.); }', T.AdditiveBlending); glow.m.renderOrder = 6;
  const puffs = quads(260, false, SOFT + 'vec3 l = .35 + un(textureLod(tAmb, floorUv(wp.xz), 0.).rgb, rAmb) + un(textureLod(tSun, floorUv(wp.xz), .5).rgb, rSun) * .5; col = vec4(grade(k.rgb * l), smoothstep(0., .7, s) * k.a); }', T.NormalBlending); puffs.m.renderOrder = 5;
  const rings = quads(24, true, 'void main(){ float d = length(q); float r = smoothstep(.80, .97, d) * (1. - smoothstep(.97, 1., d)) + .13 * step(d, .97) * d * d; col = vec4(k.rgb * r * k.a, 1.); }', T.AdditiveBlending); rings.m.renderOrder = -7;
  // Dust in the sunbeams.
  const motes = quads(150, false, 'void main(){ float d = length(q); if (d > 1.) discard; vec2 f = floorUv(wp.xz - sunDir.xz / sunDir.y * wp.y); float s = un(textureLod(tSun, f, 0.).rgb, rSun).r; col = vec4(vec3(1., .62, .34) * (1. - d) * s * k.a, 1.); }', T.AdditiveBlending); motes.m.renderOrder = 7;
  const mote = Array.from({ length: 150 }, () => [Math.random() * 20, .3 + Math.random() * 2.2, Math.random() * 14, Math.random() * 6.28, .008 + Math.random() * .014]);
  // ---------- slime, drops, guns
  const LIT = `
    vec3 light(vec3 p, vec3 n, out float sv){ vec3 a = un(textureLod(tAmb, floorUv(p.xz), 0.).rgb, rAmb); vec2 g = floorUv(p.xz - sunDir.xz / sunDir.y * p.y); sv = smoothstep(.12, .75, un(textureLod(tSun, g, 0.).rgb, rSun).r);
      return a * mix(.6, 1.4, n.y * .5 + .5) + vec3(.10, .13, .2) + vec3(1., .42, .2) * 3.9 * max(dot(n, sunDir), 0.) * sv + flashAt(p) * 1.2; }`;
  const INVS = 'in vec3 tint; out vec3 vn, wp, vc; void main(){ vc = tint; vec4 p = instanceMatrix * vec4(position, 1.); wp = p.xyz; vn = normalize(mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }';
  const SLIMEFS = LIT + `
    in vec3 vn, wp, vc; void main(){ if (inRoom(wp) < .5) discard; vec3 n = normalize(vn), v = normalize(cameraPosition - wp), h = normalize(v + sunDir); float sv; vec3 l = light(wp, n, sv);
      float wob = .5 + .5 * sin(wp.x * 5.1 + sin(wp.z * 3.7) * 1.6) * sin(wp.z * 4.3 + sin(wp.x * 2.9) * 1.8); vec3 b = mix(vec3(.07, .46, .02), vec3(.27, .82, .05), wob * .75 + .25 * n.y) * vc;
      vec3 c = b * (l + vec3(.10, .16, .05)) + vec3(1., .75, .55) * pow(max(dot(n, h), 0.), 90.) * (sv * 2.6 + .3) + vec3(.8, .95, 1.) * pow(max(dot(n, normalize(v + vec3(-.1, 1., -.25))), 0.), 160.) * 1.5;
      col = vec4(grade(c), 1.); }`;
  const splats = [0, 1, 2, 3].map((i) => instanced(geometry(D.items['splat' + i]), 40, SLIMEFS, -6));
  function instanced(geo, max, fs, order = 0) {
    const g = new T.InstancedBufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index);
    const tint = new T.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); tint.setUsage(T.DynamicDrawUsage); g.setAttribute('tint', tint);
    const m = new T.InstancedMesh(g, mat(INVS, fs), max); m.count = 0; m.frustumCulled = false; m.renderOrder = order; m.instanceMatrix.setUsage(T.DynamicDrawUsage); scene.add(m); return { m, tint, n: 0, max };
  }
  const drops = instanced(new T.IcosahedronGeometry(1, 2), 420, SLIMEFS);
  const SOLIDFS = LIT + 'in vec3 vn, wp, vc; void main(){ vec3 n = normalize(vn); float sv; vec3 c = vc * light(wp, n, sv); if (vc.r > 1.5) c = vc; col = vec4(grade(c), 1.); }';
  const bits = instanced(new T.BoxGeometry(1, 1, 1), 160, SOLIDFS);
  const plates = instanced(new T.BoxGeometry(1, 1, 1), 40, SOLIDFS, -5); // Metal strips on the floor in the doorways.
  function plate(x, z, w, d) { M4.compose(V2.set(x, -.02, z), Q.identity(), dummy.scale.set(w, .05, d)); plates.m.setMatrixAt(plates.n, M4); plates.tint.setXYZ(plates.n++, .13, .14, .15); plates.m.count = plates.n; }
  // Things made in Blender that lie or stand somewhere: the two guns and what you look for on the mission.
  const guns = {}, props = {}, shapes = {};
  for (const [k, put, shape] of [['staple', guns, 'staple'], ['chalk', guns, 'chalk'], ['keys', props, 'keys'], ['fuse0', props, 'fuse'], ['fuse1', props, 'fuse'], ['fuse2', props, 'fuse'], ['power', props, 'power'], ...[0, 1, 2, 3, 4, 5].map((i) => ['gear' + i, props, 'gear']), ['lift', props, 'lift'], ['door0', props, 'liftdoor'], ['door1', props, 'liftdoor'], ['heli', props, 'heli'], ['rotor', props, 'rotor'], ['tail', props, 'tailr']]) {
    put[k] = new T.Mesh(shapes[shape] = shapes[shape] || geometry(D.items[shape]), mat('out vec3 vn, wp, vc; void main(){ vc = color; vec4 p = modelMatrix * vec4(position, 1.); wp = p.xyz; vn = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }',
      LIT + 'in vec3 vn, wp, vc; void main(){ vec3 n = normalize(vn); float sv; vec3 l = light(wp, n, sv); vec3 h = normalize(normalize(cameraPosition - wp) + sunDir); col = vec4(grade(vc * l + vec3(1., .6, .4) * pow(max(dot(n, h), 0.), 50.) * (sv * 2. + .25)), 1.); }', {}, { vertexColors: true }));
    put[k].visible = false; scene.add(put[k]);
  }
  // The helicopter: the body, both rotors and a thin grey disc where the blades turn too fast to see.
  const heli = new T.Group(), disc = new T.Mesh(new T.CircleGeometry(3.4, 48).rotateX(-Math.PI / 2), mat('out vec2 q; void main(){ q = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', 'in vec2 q; void main(){ float d = length(q) / 3.4, a = atan(q.y, q.x) * 2. + time * 9.; col = vec4(grade(vec3(.30, .32, .36)), (.10 + .10 * pow(.5 + .5 * sin(a), 3.) + .20 * smoothstep(.90, .97, d)) * (1. - smoothstep(.985, 1., d))); }', {}, { transparent: true, depthWrite: false, side: T.DoubleSide })); disc.renderOrder = 9;
  heli.add(props.heli, props.rotor, props.tail, disc); props.rotor.position.set(0, 2.62, .1); disc.position.set(0, 2.66, .1); props.tail.position.set(.14, 1.98, 4.6); for (const k of ['heli', 'rotor', 'tail']) props[k].visible = true; heli.visible = false; scene.add(heli);
  function fly(o) { heli.visible = !!o; if (!o) return; const t = U.time.value; heli.position.set(o.x, o.y, o.z); heli.rotation.set(o.pitch || 0, o.dir, o.roll || 0, 'YXZ'); props.rotor.rotation.y = t * 31; props.tail.rotation.x = t * 40; }
  // Staples: a flat bar with two legs that point forward. Bright while they fly, plain metal once they are stuck.
  const bars = [[.17, .026, .03, 0, 0], [.026, .026, .15, -.072, -.075], [.026, .026, .15, .072, -.075]].map(([w, h, d, x, z]) => new T.BoxGeometry(w, h, d).translate(x, 0, z)), U3 = new T.BufferGeometry();
  for (const k of ['position', 'normal']) { const a = bars.map((b) => b.attributes[k].array), f = new Float32Array(a.reduce((n, b) => n + b.length, 0)); let o = 0; for (const b of a) { f.set(b, o); o += b.length; } U3.setAttribute(k, new T.BufferAttribute(f, 3)); }
  { let o = 0; const ix = []; for (const b of bars) { for (const i of b.index.array) ix.push(i + o); o += b.attributes.position.count; } U3.setIndex(ix); }
  const staples = instanced(U3, 560, LIT + 'in vec3 vn, wp, vc; void main(){ if (inRoom(wp) < .5) discard; vec3 n = normalize(vn); float sv; vec3 l = light(wp, n, sv), h = normalize(normalize(cameraPosition - wp) + vec3(.1, 1., .2)); vec3 c = vc * (l + .25) + vec3(.9, .95, 1.) * pow(max(dot(n, h), 0.), 22.) * .9; if (vc.r > 1.5) c = vc; col = vec4(grade(c), 1.); }');
  function staple(x, y, z, dir, pitch = 0, roll = 0, s = 1, hot = 0) { if (staples.n >= staples.max) return; dummy.position.set(x, y, z); dummy.rotation.set(pitch, dir, roll, 'YXZ'); dummy.scale.setScalar(s); dummy.updateMatrix(); staples.m.setMatrixAt(staples.n, dummy.matrix); const c = hot ? 2.6 : .8; staples.tint.setXYZ(staples.n++, c, c, c * 1.05); }
  // Mission markers: a column of light, a bobbing arrow above it, and an arrow on the floor that shows the way.
  const flat = (geo, vs, fs, order, o = {}) => { const c = { value: new T.Vector3() }, m = new T.Mesh(geo, mat('out vec2 q; out vec3 vn; void main(){ q = uv; vn = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }' + vs, 'uniform vec3 tone; in vec2 q; in vec3 vn; ' + fs, { tone: c }, o)); m.renderOrder = order; m.visible = false; m.tone = c.value; scene.add(m); return m; };
  const shine = { transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide };
  const arrowDown = new T.ExtrudeGeometry(new T.Shape([[-.13, .36], [-.13, .02], [-.34, .02], [0, -.36], [.34, .02], [.13, .02], [.13, .36]].map((p) => new T.Vector2(...p))), { depth: .14, bevelEnabled: false }).translate(0, 0, -.07);
  const marks = [0, 1, 2, 3, 4, 5].map(() => ({ beam: flat(new T.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, .5, 0), '', 'void main(){ float s = 1. - q.y; col = vec4(tone * s * s * .55, 1.); }', 4, shine),
    tip: flat(arrowDown, '', 'void main(){ col = vec4(tone * (normalize(vn).z > .3 ? 1. : .42), 1.); }', 8) }));
  const chev = new T.BufferGeometry(); chev.setAttribute('position', new T.Float32BufferAttribute([0, 0, -.34, .30, 0, .14, 0, 0, -.02, -.30, 0, .14], 3)); chev.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0], 2)); chev.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); chev.setIndex([0, 2, 1, 0, 3, 2]);
  const guide = flat(chev, '', 'void main(){ col = vec4(tone, .9); }', -6.5, { transparent: true, depthWrite: false, side: T.DoubleSide });
  function mark(i, o) { // o = { x, z, c: colour, r: size of the column (0 = none), y: height of the arrow } or nothing.
    const m = marks[i]; m.beam.visible = !!o && o.r > 0; m.tip.visible = !!o; if (!o) return; const t = U.time.value; m.beam.position.set(o.x, .02, o.z); m.beam.scale.set(o.r, 1.5 + .1 * Math.sin(t * 2), o.r); m.beam.tone.set(...o.c); m.tip.position.set(o.x, o.y + .12 * Math.sin(t * 4), o.z); m.tip.rotation.set(-.5, Math.sin(t * 1.5) * .5, 0); m.tip.tone.set(...o.c); if (o.r > 0) quad(rings, o.x, .025, o.z, o.r, .9, ...o.c);
  }
  function point(x, z, dir, c) { guide.visible = !!c; if (c) { guide.position.set(x, .03, z); guide.rotation.y = dir; guide.tone.set(...c); } }
  const laser = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -.5), mat('out vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    'in vec2 q; void main(){ float s = 1. - abs(q.x * 2. - 1.); col = vec4(vec3(1., .05, .06) * s * mix(1., .45, q.y), 1.); }', {}, { transparent: true, depthWrite: false, blending: T.AdditiveBlending })); laser.renderOrder = 3; scene.add(laser);
  function put(q, x, y, z, sx, sy, sz, dx = 0, dy = 1, dz = 0, r = 1, g = 1, b = 1) { // Long side (sy) along dx, dy, dz.
    if (q.n >= q.max) return; Q.setFromUnitVectors(UP, V1.set(dx, dy, dz).normalize()); M4.compose(V2.set(x, y, z), Q, dummy.scale.set(sx, sy, sz)); q.m.setMatrixAt(q.n, M4); q.tint.setXYZ(q.n++, r, g, b);
  }
  function send(q) { q.m.count = q.n; q.m.instanceMatrix.needsUpdate = q.tint.needsUpdate = true; }
  // Slime on the floor. The oldest splats make room for new ones.
  const pools = []; let nextSplat = 0;
  function splat(x, z, size, grow = .16) { const i = nextSplat++ % 120; pools[i] = { x, z, size, rot: Math.random() * 6.28, t: 0, grow, kind: i % 4 }; }

  // ---------- camera and screen
  const cam = { x: 0, z: 1, dist: 14.5, shake: 0 }; let ratio = 1, W = 1, H = 1;
  const DIR = new T.Vector3();
  function size(r) {
    if (r) ratio = r; W = Math.max(1, canvas.clientWidth); H = Math.max(1, canvas.clientHeight); renderer.setPixelRatio(ratio); renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix(); renderer.getDrawingBufferSize(U.res.value);
  }
  function view(zoom, angle) {
    const up = T.MathUtils.degToRad(angle); DIR.set(0, Math.sin(up), Math.cos(up));
    const a = camera.aspect, k = 2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)); // Narrow screens stand further back, so you still see what is coming.
    cam.dist = Math.max(15.4, 7 / (k * a)) * zoom;
    const s = cam.shake, t = U.time.value * 40; camera.position.set(cam.x, .35, cam.z).addScaledVector(DIR, cam.dist);
    camera.lookAt(cam.x, .35, cam.z); camera.position.x += Math.sin(t * 1.3) * s; camera.position.y += Math.sin(t * 1.7 + 2) * s;
    camera.updateMatrixWorld();
  }
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  function pointAt(px, py, height) { // Where on a flat plane at this height the mouse points.
    ndc.set(px / W * 2 - 1, 1 - py / H * 2); ray.setFromCamera(ndc, camera); const o = ray.ray.origin, d = ray.ray.direction, t = (height - o.y) / d.y; return { x: o.x + d.x * t, z: o.z + d.z * t };
  }
  const wrap = (v, c, w) => v - Math.round((v - c) / w) * w;
  const spot = new T.Vector3(), sees = (x, z) => { spot.set(x, 1, z).project(camera); return Math.abs(spot.x) < 1.1 && Math.abs(spot.y) < 1.15; }; // Is this place on the screen?
  function draw(dt) {
    U.time.value += dt; const t = U.time.value; U.sign.value = Math.sin(t * 1.7) > .93 && Math.sin(t * 47) > 0 ? .25 : 1;
    for (const s of splats) s.n = 0;
    for (const p of pools) if (p) { p.t += dt; const k = p.size * Math.min(1, .35 + .65 * Math.sqrt(p.t / p.grow)), s = splats[p.kind]; M4.compose(V2.set(p.x, .004, p.z), Q.setFromAxisAngle(UP, p.rot), dummy.scale.set(k, Math.min(1.2, k * 1.3), k)); s.m.setMatrixAt(s.n++, M4); }
    for (const s of splats) send(s);
    motes.n = 0; if (U.fine.value) for (const m of mote) quad(motes, wrap(m[0] + Math.sin(t * .13 + m[3]) * .8, cam.x, 20), m[1] + Math.sin(t * .21 + m[3] * 2) * .3, wrap(m[2] + Math.cos(t * .11 + m[3]) * .8, cam.z, 14), m[4], .10 + .08 * Math.sin(t + m[3])); flush(motes);
    renderer.render(scene, camera);
  }
  return { scene, camera, renderer, cam, U, chars, guns, laser, glow, blob, puffs, rings, drops, bits, props, staples, staple, mark, point, begin, add, end, quad, flush, put, send, splat, pools, size, view, pointAt, draw,
    ready: async () => { await Promise.all(wait); for (let i = 0; i < all.length; i++) { renderer.initTexture(all[i]); onLoad(.75 + .25 * (i + 1) / all.length); await new Promise((r) => setTimeout(r)); } }, // Hand every picture to the graphics chip now, or each new room would stutter.
    lookFrom, plate, rooms, sees, zone, fly, get onRoof() { return onRoof; }, progress: (f) => { onLoad = f; }, get ratio() { return ratio; }, map: MAP, clear() { pools.length = 0; nextSplat = 0; } };
}
