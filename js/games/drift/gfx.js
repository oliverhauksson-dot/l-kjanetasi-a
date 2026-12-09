/* Ultimate Drift: the 3D picture (three.js), drawn off screen and copied onto the arcade canvas under the HUD.
   The sky, sun and lights follow the time of day; rain wets the road (shinier, with spray) and fog closes in.
   Each map is built from its data in maps.js; the cars are side profiles pushed out into rounded bodies, with
   interiors for the cockpit camera. Effects: tyre smoke, tyre marks that stay, sparks off walls, exhaust flames.
   Three units are metres: X = map x, Z = map y, Y = up. A car model points along +X; heading h is rotation.y = -h. */
(() => {
  const UD = window.UD, { TAU, clamp, lerp, smooth, seeded } = UD.util;
  let X = null; // three.js
  const G = UD.gfx = { ok: false, q: 2, quality: 2 };

  /* ---------- Small helpers ---------- */
  function canvasTex(w, h, paint, repeat, srgb = true) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    const t = new X.CanvasTexture(c); if (srgb) t.colorSpace = X.SRGBColorSpace; t.anisotropy = 4;
    if (repeat) { t.wrapS = t.wrapT = X.RepeatWrapping; }
    return t;
  }
  const std = (o) => new X.MeshStandardMaterial(o);
  const lam = (c, o = {}) => new X.MeshLambertMaterial(Object.assign({ color: c }, o));
  const basic = (o) => new X.MeshBasicMaterial(o);
  function offset(mat, k) { mat.polygonOffset = true; mat.polygonOffsetFactor = -k; mat.polygonOffsetUnits = -2 * k; return mat; }
  // Noise for textures.
  function speckle(g, w, h, n, cols, a = 0.25, size = 2) { const r = seeded(w * 7 + h); for (let i = 0; i < n; i++) { g.globalAlpha = a * r(); g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(r() * w, r() * h, size * r() + 0.6, size * r() + 0.6); } g.globalAlpha = 1; }
  // One BufferGeometry from many quads/triangles: push(x,y,z, u,v) per vertex, three at a time.
  function builder() {
    const pos = [], uv = [], col = [];
    return {
      tri(a, b, c) { for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); uv.push(p[3] || 0, p[4] || 0); if (p[5]) col.push(...p[5]); } },
      quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); },
      geo() { const g = new X.BufferGeometry(); g.setAttribute('position', new X.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new X.Float32BufferAttribute(uv, 2)); if (col.length) g.setAttribute('color', new X.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g; },
      get n() { return pos.length / 3; },
    };
  }
  // Many copies of one mesh: list of {x, y, z, a (heading), s (scale) or sx, sy, sz, color}.
  const _m = () => new X.Matrix4(), _q = () => new X.Quaternion();
  function instances(geo, mat, list, shadow = false, parent) {
    if (!list.length) return null;
    const im = new X.InstancedMesh(geo, mat, list.length), m = _m(), q = _q(), e = new X.Euler(), p = new X.Vector3(), s = new X.Vector3();
    list.forEach((o, i) => {
      e.set(o.rx || 0, -(o.a || 0), o.rz || 0); q.setFromEuler(e);
      p.set(o.x, o.z || 0, o.y); s.set(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1);
      m.compose(p, q, s); im.setMatrixAt(i, m);
      if (o.color !== undefined) im.setColorAt(i, new X.Color(o.color));
    });
    im.castShadow = shadow; im.receiveShadow = true;
    (parent || G.world).add(im);
    return im;
  }
  G.util = { canvasTex, builder, instances };

  /* ---------- Setting up ---------- */
  G.init = (three, W, H) => {
    X = three; G.X = three;
    try {
      const R = new X.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
      R.setPixelRatio(1); R.outputColorSpace = X.SRGBColorSpace;
      R.shadowMap.enabled = true; R.shadowMap.type = X.PCFSoftShadowMap;
      R.toneMapping = X.ACESFilmicToneMapping; R.toneMappingExposure = 1.1;
      G.R = R; G.W = W; G.H = H;
    } catch (e) { G.ok = false; return false; }
    G.cam = new X.PerspectiveCamera(62, W / H, 0.1, 1800);
    G.tex = makeTextures();
    G.ok = true;
    return true;
  };
  function makeTextures() {
    return {
      glow: canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 1, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }),
      pool: canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 1, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }),
      blob: canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,0.8)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }),
      smoke: canvasTex(128, 128, (g) => {
        const r = seeded(5);
        for (let i = 0; i < 26; i++) { const x = 64 + (r() - 0.5) * 50, y = 64 + (r() - 0.5) * 50, rad = 18 + r() * 30; const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
      }),
      asphalt: canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#4a4c52'; g.fillRect(0, 0, w, h); speckle(g, w, h, 6000, ['#2c2e33', '#5d6068', '#6d7078', '#3a3c41'], 0.5, 2); }, true),
      concrete: canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#8b8c88'; g.fillRect(0, 0, w, h); speckle(g, w, h, 4000, ['#6f706c', '#a4a5a0', '#7c7d78'], 0.35, 3); g.strokeStyle = 'rgba(40,40,40,0.35)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); }, true),
      grass: canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#4f7a34'; g.fillRect(0, 0, w, h); speckle(g, w, h, 7000, ['#3d6427', '#638f3f', '#71994a', '#466e2d'], 0.5, 3); }, true),
      dirt: canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#6d5a44'; g.fillRect(0, 0, w, h); speckle(g, w, h, 6000, ['#57472f', '#826d52', '#4b5a33', '#5f7040'], 0.5, 3); }, true),
      kerb: canvasTex(64, 16, (g, w, h) => { for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#f2f2f2' : '#d8202c'; g.fillRect(i * 16, 0, 16, h); } }, true),
      tyreBand: canvasTex(64, 32, (g, w, h) => { g.fillStyle = '#16161a'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8e8e8'; g.fillRect(0, h * 0.42, w, h * 0.16); }, true),
      rail: canvasTex(64, 32, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#d9dde2'); gr.addColorStop(0.35, '#9aa1a9'); gr.addColorStop(0.5, '#eef0f3'); gr.addColorStop(0.7, '#8c939b'); gr.addColorStop(1, '#c4c9cf'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, true),
      skid: canvasTex(32, 32, (g, w, h) => { g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(0, 0, w, h); const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(10,10,12,0)'); gr.addColorStop(0.2, 'rgba(10,10,12,0.9)'); gr.addColorStop(0.8, 'rgba(10,10,12,0.9)'); gr.addColorStop(1, 'rgba(10,10,12,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }),
      spark: canvasTex(32, 32, (g) => { const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(0.3, 'rgba(255,190,80,0.9)'); gr.addColorStop(1, 'rgba(255,90,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }),
      flame: canvasTex(64, 32, (g) => { const gr = g.createRadialGradient(10, 16, 0, 10, 16, 40); gr.addColorStop(0, 'rgba(255,255,220,1)'); gr.addColorStop(0.2, 'rgba(120,180,255,0.9)'); gr.addColorStop(0.45, 'rgba(255,140,40,0.8)'); gr.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 32); }),
      rain: canvasTex(8, 64, (g) => { const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(200,215,235,0)'); gr.addColorStop(1, 'rgba(200,215,235,0.55)'); g.fillStyle = gr; g.fillRect(3, 0, 2, 64); }),
    };
  }

  /* ---------- Sky, sun and time of day ----------
     A dome with a gradient from the horizon colour to the top colour, a sun (or moon) disc and stars at night.
     Colours come from key times of day and blend in between. */
  const KEYS = [ // hour, top, horizon, sun colour, sun strength, ambient strength, fog colour, exposure
    [0, '#05070f', '#141a2c', '#9fb2ff', 0.18, 0.32, '#0d111c', 1.25],
    [5.2, '#0c1226', '#3a3550', '#ff9a6a', 0.25, 0.36, '#2a2a3a', 1.2],
    [6.4, '#3d5a8a', '#f0a070', '#ffb07a', 1.3, 0.62, '#c49a86', 1.05],
    [8, '#3d7fd1', '#a9cbe8', '#fff1d6', 2.6, 0.9, '#b9cde0', 1.0],
    [13, '#2f72cc', '#b6d3ea', '#ffffff', 3.0, 1.0, '#c2d6e6', 1.0],
    [17, '#3a6cb8', '#e6c19a', '#ffd9a6', 2.3, 0.85, '#d8bfa4', 1.02],
    [18.6, '#2b3866', '#ff8a4c', '#ff7a3a', 1.4, 0.6, '#b4705a', 1.08],
    [19.6, '#121a38', '#5a3a5c', '#ff6a50', 0.45, 0.4, '#3a2c40', 1.2],
    [21, '#05070f', '#151b2e', '#9fb2ff', 0.18, 0.32, '#0d111c', 1.25],
    [24, '#05070f', '#141a2c', '#9fb2ff', 0.18, 0.32, '#0d111c', 1.25],
  ];
  const ca = () => new X.Color(), cb = () => new X.Color();
  function skyAt(hour) {
    hour = ((hour % 24) + 24) % 24;
    let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= hour) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = (hour - a[0]) / (b[0] - a[0]);
    const mix = (k) => ca().set(a[k]).lerp(cb().set(b[k]), t);
    return { top: mix(1), hor: mix(2), sun: mix(3), sunI: lerp(a[4], b[4], t), amb: lerp(a[5], b[5], t), fog: mix(6), exp: lerp(a[7], b[7], t),
      night: 1 - smooth(5.6, 7.2, hour) + smooth(18.8, 20.4, hour) };
  }
  G.skyAt = (h) => skyAt(h);
  function makeSky() {
    const mat = new X.ShaderMaterial({
      side: X.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new X.Color() }, hor: { value: new X.Color() }, sunDir: { value: new X.Vector3(0, 1, 0) }, sunCol: { value: new X.Color() }, stars: { value: 0 }, moon: { value: 0 }, haze: { value: 0 } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
      fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; uniform float stars; uniform float moon; uniform float haze; varying vec3 vDir;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
        void main(){ vec3 d = normalize(vDir); float y = max(d.y, -0.05);
          vec3 c = mix(hor, top, pow(clamp(y,0.0,1.0), 0.55));
          c = mix(c, hor * 0.8, clamp(-d.y*6.0, 0.0, 1.0));
          float s = max(dot(d, normalize(sunDir)), 0.0);
          c += sunCol * (pow(s, 900.0) * 6.0 * (1.0-moon) + pow(s, 12.0) * 0.35 * (1.0 - moon*0.8) + pow(s, 3.0) * 0.12);
          c += vec3(0.85,0.9,1.0) * pow(s, 2500.0) * 3.0 * moon;
          vec3 g = floor(d * 380.0); float st = step(0.9965, h(g)) * stars * smoothstep(0.02, 0.25, d.y);
          c += vec3(st) * (0.6 + 0.4 * h(g + 1.0));
          c = mix(c, hor, haze * (1.0 - smoothstep(0.0, 0.5, y)));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const m = new X.Mesh(new X.SphereGeometry(1000, 32, 16), mat); m.renderOrder = -10; m.frustumCulled = false;
    return m;
  }

  /* ---------- The scene for a map ---------- */
  G.setMap = (map, look = {}) => {
    if (G.scene) disposeScene(G.scene);
    const S = G.scene = new X.Scene(); G.map = map;
    G.world = new X.Group(); S.add(G.world);
    S.fog = new X.FogExp2('#c2d6e6', 0.0016);
    G.sky = makeSky(); S.add(G.sky);
    G.hemi = new X.HemisphereLight('#cfe2ff', '#4a4636', 1); S.add(G.hemi);
    G.sun = new X.DirectionalLight('#ffffff', 2.5); G.sun.castShadow = true;
    const sc = G.sun.shadow; sc.mapSize.set(2048, 2048); sc.camera.left = -40; sc.camera.right = 40; sc.camera.top = 40; sc.camera.bottom = -40; sc.camera.near = 1; sc.camera.far = 400; sc.bias = -0.0004; sc.normalBias = 0.04;
    S.add(G.sun); S.add(G.sun.target);
    // The player's headlights (on at night and in fog).
    G.head = new X.SpotLight('#fff3d8', 0, 90, 0.5, 0.55, 1.2); G.head.castShadow = false; S.add(G.head); S.add(G.head.target);
    G.nightMats = []; G.glows = []; G.wetMats = [];
    G.build = { map };
    UD.buildWorld(G, X, map, look);
    makeFx();
    makeWeather();
    G.lastEnv = null;
    G.env = { hour: look.hour ?? 13, weather: look.weather || 'clear' };
    applyEnv(true);
    // Reflections for car paint and wet roads: the sky and ground baked once into an environment map.
    bakeEnv();
  };
  function disposeScene(S) {
    S.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (!G.keepMats || !G.keepMats.has(m)) { for (const k in m) if (m[k] && m[k].isTexture && !Object.values(G.tex).includes(m[k]) && !(G.keepTex && G.keepTex.has(m[k]))) m[k].dispose(); m.dispose(); } }); });
  }
  function bakeEnv() {
    try {
      const pm = new X.PMREMGenerator(G.R), es = new X.Scene();
      const sky = makeSky(); sky.material.uniforms = G.sky.material.uniforms; es.add(sky);
      const gnd = new X.Mesh(new X.CircleGeometry(500, 24), basic({ color: G.map.indoor ? '#3a3a3e' : '#4b4d44' })); gnd.rotation.x = -Math.PI / 2; gnd.position.y = -2; es.add(gnd);
      if (G.map.indoor || G.map.id === 'city') { // Lights to reflect in the paint.
        for (let i = 0; i < 8; i++) { const p = new X.Mesh(new X.PlaneGeometry(30, 3), basic({ color: G.map.indoor ? new X.Color(3, 3, 3.2) : new X.Color(i % 2 ? 3 : 0.5, 0.6, i % 2 ? 1.8 : 3) })); p.position.set(Math.cos(i) * 60, 25 + (i % 3) * 8, Math.sin(i) * 60); p.lookAt(0, 0, 0); es.add(p); }
      }
      if (G.envMap) G.envMap.dispose();
      G.envMap = pm.fromScene(es, 0.04).texture; pm.dispose();
      G.scene.environment = G.envMap;
      sky.geometry.dispose(); gnd.geometry.dispose();
    } catch (e) { G.scene.environment = null; }
  }
  G.rebakeEnv = bakeEnv;

  // Time of day and weather.
  G.setEnv = (hour, weather, bake) => { G.env.hour = hour; G.env.weather = weather; applyEnv(!bake); };
  function applyEnv(force) {
    const map = G.map, e = G.env, k = skyAt(map.indoor ? 13 : e.hour);
    const rain = e.weather === 'rain', fog = e.weather === 'fog';
    const u = G.sky.material.uniforms;
    // The sun's path: rises in the east at 6, highest at noon, sets in the west at 18. At night the moon takes over.
    const t = ((e.hour - 6) / 12) * Math.PI, night = k.night;
    const sx = Math.cos(t), sy = Math.sin(t);
    const dir = night > 0.5 ? new X.Vector3(-sx * 0.6, Math.max(0.35, -sy * 0.8), 0.45) : new X.Vector3(sx, Math.max(0.06, sy), 0.35);
    dir.normalize(); G.sunDir = dir;
    const grey = new X.Color('#7d8590');
    const top = k.top.clone(), hor = k.hor.clone();
    if (rain || fog) { top.lerp(night > 0.5 ? new X.Color('#0b0e14') : grey, 0.75); hor.lerp(night > 0.5 ? new X.Color('#1a1e26') : new X.Color('#a3abb5'), 0.75); }
    u.top.value.copy(top); u.hor.value.copy(hor); u.sunDir.value.copy(dir); u.sunCol.value.copy(k.sun).multiplyScalar(rain || fog ? 0.15 : 1);
    u.stars.value = rain || fog ? 0 : night; u.moon.value = night > 0.5 ? 1 : 0; u.haze.value = fog ? 0.9 : rain ? 0.5 : 0.15;
    const dim = rain ? 0.45 : fog ? 0.6 : 1;
    G.sun.color.copy(k.sun); G.sun.intensity = (night > 0.5 ? 0.35 : k.sunI) * dim;
    G.hemi.intensity = k.amb * (rain || fog ? 0.85 : 1); G.hemi.color.copy(hor).lerp(new X.Color('#ffffff'), 0.4); G.hemi.groundColor.set(night > 0.5 ? '#141418' : '#5a5040');
    G.R.toneMappingExposure = k.exp;
    const fc = k.fog.clone(); if (rain || fog) fc.lerp(hor, 0.7);
    G.scene.fog.color.copy(fc);
    G.scene.fog.density = fog ? 0.022 : rain ? 0.006 : map.indoor ? 0.004 : (map.id === 'touge' || map.id === 'airfield' ? 0.0011 : 0.0018);
    if (map.indoor) { G.sun.intensity = 0; G.hemi.intensity = 0.55; G.hemi.color.set('#e8eef8'); G.hemi.groundColor.set('#30302e'); G.scene.fog.color.set('#1b1c1f'); G.R.toneMappingExposure = 1.15; }
    G.night = map.indoor ? 1 : night;
    if (UD.tintFar) UD.tintFar(hor, night);
    G.wet = rain ? 1 : 0;
    // Lamps and windows glow at night; wet roads get shiny.
    for (const m of G.nightMats) { if (m.isMeshBasicMaterial || m.isSpriteMaterial) m.opacity = (m.userData.base || 1) * clamp(G.night * 1.2, 0, 1); else m.emissiveIntensity = (m.userData.base || 1) * clamp(0.15 + G.night, 0, 1.3); }
    for (const m of G.wetMats) { m.roughness = lerp(m.userData.dry, 0.18, G.wet); m.metalness = lerp(0, 0.35, G.wet); m.color.copy(m.userData.col).multiplyScalar(1 - 0.35 * G.wet); m.envMapIntensity = lerp(0.3, 1.4, G.wet); }
    G.rain.visible = rain;
    G.head.intensity = (G.night > 0.4 || fog || rain) ? 60 : 0;
    if (G.lastEnv && !force) bakeEnv();
    G.lastEnv = { hour: e.hour, weather: e.weather };
  }
  G.applyEnv = applyEnv;

  /* ---------- Effects: smoke, tyre marks, sparks, flames, rain ---------- */
  const SMOKE = 260, SKIDS = 5000, SPARKS = 220;
  function makeFx() {
    const S = G.scene, tx = G.tex;
    // Smoke: billboards that grow, rise and fade.
    const sg = new X.PlaneGeometry(1, 1);
    G.smoke = { list: [], i: 0, mesh: null };
    const smat = new X.MeshLambertMaterial({ map: tx.smoke, transparent: true, depthWrite: false, opacity: 1, color: '#e8e8ea', vertexColors: false });
    smat.onBeforeCompile = (sh) => { // Per-instance opacity from the instance colour's red channel... kept simple: alpha in instanceColor.
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAlpha; varying float vAlpha;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlpha = aAlpha;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlpha;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= vAlpha;');
    };
    const im = new X.InstancedMesh(sg, smat, SMOKE); im.frustumCulled = false; im.renderOrder = 5;
    const alpha = new X.InstancedBufferAttribute(new Float32Array(SMOKE), 1); sg.setAttribute('aAlpha', alpha);
    for (let i = 0; i < SMOKE; i++) { G.smoke.list.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1, g: 1, rot: 0 }); im.setMatrixAt(i, new X.Matrix4().makeScale(0, 0, 0)); }
    G.smoke.mesh = im; G.smoke.alpha = alpha; S.add(im);
    // Tyre marks: a ring buffer of quads lying on the ground.
    const pos = new Float32Array(SKIDS * 4 * 3), uv = new Float32Array(SKIDS * 4 * 2), al = new Float32Array(SKIDS * 4), idx = [];
    for (let i = 0; i < SKIDS; i++) { idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8); }
    const kg = new X.BufferGeometry(); kg.setAttribute('position', new X.BufferAttribute(pos, 3)); kg.setAttribute('uv', new X.BufferAttribute(uv, 2)); kg.setAttribute('aAlpha', new X.BufferAttribute(al, 1)); kg.setIndex(idx);
    const kmat = offset(new X.MeshBasicMaterial({ map: tx.skid, transparent: true, depthWrite: false, color: '#ffffff', opacity: 0.85 }), 4);
    kmat.onBeforeCompile = smat.onBeforeCompile;
    const km = new X.Mesh(kg, kmat); km.frustumCulled = false; km.renderOrder = 1; S.add(km);
    G.skids = { pos, al, geo: kg, n: 0, dirty: false };
    // Sparks: glowing points that fly and fall.
    const sp = new X.InstancedMesh(new X.PlaneGeometry(0.16, 0.16), new X.MeshBasicMaterial({ map: tx.spark, transparent: true, depthWrite: false, blending: X.AdditiveBlending, toneMapped: false }), SPARKS);
    sp.frustumCulled = false; sp.renderOrder = 6; S.add(sp);
    G.sparks = { mesh: sp, list: Array.from({ length: SPARKS }, () => ({ life: 0 })), i: 0 };
    for (let i = 0; i < SPARKS; i++) sp.setMatrixAt(i, new X.Matrix4().makeScale(0, 0, 0));
  }
  G.clearMarks = () => { if (!G.skids) return; G.skids.al.fill(0); G.skids.n = 0; G.skids.geo.attributes.aAlpha.needsUpdate = true; };
  G.puff = (x, y, z, vx, vy, size, life, grey = 1) => {
    const s = G.smoke.list[G.smoke.i]; G.smoke.i = (G.smoke.i + 1) % SMOKE;
    Object.assign(s, { life, max: life, x, y, z, vx, vy, vz: 0.4 + Math.random() * 0.5, s: size, g: size * (1.6 + Math.random()), rot: Math.random() * TAU, grey });
  };
  G.mark = (x0, y0, z0, x1, y1, z1, w, a) => {
    const K = G.skids, i = K.n % SKIDS; K.n++;
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l * w / 2, ny = dx / l * w / 2;
    K.pos.set([x0 - nx, z0 + 0.02, y0 - ny, x0 + nx, z0 + 0.02, y0 + ny, x1 + nx, z1 + 0.02, y1 + ny, x1 - nx, z1 + 0.02, y1 - ny], i * 12);
    K.al.set([a, a, a, a], i * 4);
    K.dirty = true;
  };
  G.spark = (x, y, z, vx, vy, n) => {
    for (let k = 0; k < n; k++) {
      const s = G.sparks.list[G.sparks.i]; G.sparks.i = (G.sparks.i + 1) % SPARKS;
      Object.assign(s, { life: 0.35 + Math.random() * 0.4, x, y, z: z + 0.3 + Math.random() * 0.3, vx: vx + (Math.random() - 0.5) * 6, vy: vy + (Math.random() - 0.5) * 6, vz: 1 + Math.random() * 3.5 });
    }
  };
  function makeWeather() {
    const N = 2200, geo = new X.BufferGeometry(), pos = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) { const x = (Math.random() - 0.5) * 60, y = Math.random() * 30, z = (Math.random() - 0.5) * 60; pos.set([x, y, z, x + 0.05, y - 0.9, z + 0.05], i * 6); }
    geo.setAttribute('position', new X.BufferAttribute(pos, 3));
    G.rain = new X.LineSegments(geo, new X.LineBasicMaterial({ color: '#b9c6d8', transparent: true, opacity: 0.45, depthWrite: false }));
    G.rain.frustumCulled = false; G.rain.visible = false; G.scene.add(G.rain); G.rainT = 0;
  }
  function stepFx(dt, camPos) {
    const m = new X.Matrix4(), q = G.cam.quaternion, p = new X.Vector3(), s = new X.Vector3();
    const sm = G.smoke, al = sm.alpha.array;
    const tint = G.night > 0.5 ? 0.55 : 1;
    sm.mesh.material.color.setScalar(0.9 * tint);
    for (let i = 0; i < SMOKE; i++) {
      const o = sm.list[i];
      if (o.life <= 0) { if (al[i] !== 0) { al[i] = 0; m.makeScale(0, 0, 0); sm.mesh.setMatrixAt(i, m); } continue; }
      o.life -= dt; const k = 1 - o.life / o.max;
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.vx *= 1 - 1.6 * dt; o.vy *= 1 - 1.6 * dt;
      const size = lerp(o.s, o.g, Math.sqrt(k));
      p.set(o.x, o.z, o.y); s.set(size, size, size);
      m.compose(p, q, s); sm.mesh.setMatrixAt(i, m);
      al[i] = Math.max(0, (k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88)) * 0.62 * (o.grey ?? 1);
    }
    sm.mesh.instanceMatrix.needsUpdate = true; sm.alpha.needsUpdate = true;
    const K = G.skids; if (K.dirty) { K.geo.attributes.position.needsUpdate = true; K.geo.attributes.aAlpha.needsUpdate = true; K.dirty = false; }
    const sp = G.sparks;
    for (let i = 0; i < SPARKS; i++) {
      const o = sp.list[i];
      if (o.life <= 0) { if (!o.hidden) { o.hidden = true; m.makeScale(0, 0, 0); sp.mesh.setMatrixAt(i, m); } continue; }
      o.hidden = false; o.life -= dt; o.vz -= 12 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      if (o.z < 0.02 + (o.floor || 0)) { o.vz = Math.abs(o.vz) * 0.4; o.z = 0.02 + (o.floor || 0); }
      p.set(o.x, o.z, o.y); s.setScalar(clamp(o.life * 3, 0.2, 1));
      m.compose(p, q, s); sp.mesh.setMatrixAt(i, m);
    }
    sp.mesh.instanceMatrix.needsUpdate = true;
    if (G.rain.visible) { // The rain box moves with the camera; drops fall through it.
      G.rainT = (G.rainT + dt * 22) % 30;
      G.rain.position.set(camPos.x, camPos.y - 10 - G.rainT + 15, camPos.z);
    }
  }
  G.stepFx = stepFx;

  /* ---------- Drawing a frame ---------- */
  G.size = (cw) => { if (G.cw !== cw) { G.cw = cw; G.ch = Math.round(cw * G.H / G.W); G.R.setSize(cw, G.ch, false); } };
  G.draw = (ctx, scene, cam) => {
    const q = G.q, base = q >= 2 ? 1280 : q === 1 ? 900 : 640;
    G.size(Math.min(Math.round(ctx.canvas.width), base));
    G.R.render(scene || G.scene, cam || G.cam);
    ctx.drawImage(G.R.domElement, 0, 0, G.W, G.H);
  };
  G.setQuality = (q) => {
    G.q = q;
    if (G.sun) { G.sun.castShadow = q >= 1; G.sun.shadow.mapSize.set(q >= 2 ? 2048 : 1024, q >= 2 ? 2048 : 1024); if (G.sun.shadow.map) { G.sun.shadow.map.dispose(); G.sun.shadow.map = null; } }
    G.R.shadowMap.enabled = q >= 1;
    G.cam.far = q >= 1 ? 1800 : 700; G.cam.updateProjectionMatrix();
  };
})();
