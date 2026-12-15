/* Strandvegur (coast road), DRIVING TEST. Loaded on demand by js/arcade.js the first time the game is opened.
   Only the test page test/coast.html opens it for now: it has no card, no leaderboard and no game over yet.
   The point of this first version is to get the driving to feel smooth before anything else is built.

   How it works, in short:
   - The road is endless and made as you drive: a line of points 2 m apart (DS), with gentle curves that ease in and out
     and small hills. It never gets narrower. Three lanes, all going your way, with a guard rail on both sides,
     the sea and cliffs on the left and green hills with trees on the right.
   - Your car's place is s (metres along the road), d (metres right of the middle) and rel (its angle to the road).
     So it can never fall off the world, and the rails are simply |d| <= RAIL.
   - Driving is "arcade smooth" on purpose: the steering eases in and out, the car turns as much as the tyres allow
     (grip, in g) and never spins by itself. Ask for more than the grip and it runs wide and scrubs a little speed.
     Hitting a rail or a car slows you down and lines you up, it never bounces you around.
   - Traffic: cars, vans and trucks cruise in the lanes at 80 to 125 km/h, brake for the car in front and now and then
     change lane. You weave past them.
   - The TUNE button (test page only) shows sliders for grip, steering, top speed and so on. They are saved on the device.
   - Drawn with three.js (js/vendor), only downloaded when this game opens. The picture is copied onto the arcade's canvas. */
(() => {
  const { ctx, C, clamp, font, sfx } = Arcade;
  if (document.fonts && document.fonts.load) document.fonts.load('italic 800 20px Archivo').catch(() => {}); // The racing numbers on screen.

  let T = null, failed = false;
  const here = document.currentScript ? document.currentScript.src : location.href;
  import(new URL('../vendor/three.module.min.js', here).href).then((m) => { T = m; }, () => { failed = true; });

  const W = 400, H = 640, DS = 2, CH = 40;        // CH: road points per 3D piece (80 m).
  const HALF = 6, RAIL = 6.4, CAR_W = 0.95;       // Half the road's width, where the rails are, half a car's width.
  const LANES = [-3.5, 0, 3.5];
  const G0 = 9.81, WHEELBASE = 2.7;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const hash = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }; // Same "random" number for the same point every time.
  const elev = (s) => 3.5 * Math.sin(s / 260) + 2 * Math.sin(s / 113 + 2) + 1.2 * Math.sin(s / 47 + 1); // Gentle hills.

  /* ---------- Tuning ---------- */
  const TUNE_KEY = 'arcade:coast-tune';
  const DEFAULTS = { grip: 1.5, steer: 1, steerSpeed: 7, top: 260, accel: 9, camDist: 6.5, camLag: 5 };
  const SLIDERS = [
    ['grip', 'Grip (g)', 0.8, 3, 0.05],
    ['steer', 'Steering amount', 0.4, 2, 0.05],
    ['steerSpeed', 'Steering speed', 2, 16, 0.5],
    ['top', 'Top speed (km/h)', 120, 360, 5],
    ['accel', 'Acceleration', 4, 18, 0.5],
    ['camDist', 'Camera distance', 4, 12, 0.25],
    ['camLag', 'Camera follow', 1.5, 12, 0.25],
  ];
  const tune = Object.assign({}, DEFAULTS);
  try { Object.assign(tune, JSON.parse(localStorage.getItem(TUNE_KEY)) || {}); } catch (e) {}
  const saveTune = () => { try { localStorage.setItem(TUNE_KEY, JSON.stringify(tune)); } catch (e) {} };

  /* ---------- The road ---------- */
  // Points along the middle of the road: x, z (flat position), h (heading), k (curvature: + bends right), y (height).
  let R = null;
  function newRoad() {
    R = { x: [0], z: [0], h: [0], k: [0], y: [elev(0)], kNow: 0, kAim: 0, left: 300 };
  }
  // Makes the road at least up to s metres.
  function growRoad(s) {
    while ((R.x.length - 1) * DS < s) {
      if ((R.left -= DS) <= 0) {
        const h = R.h[R.h.length - 1];
        if (Math.random() < 0.3) { R.kAim = 0; R.left = rnd(100, 300); }
        else {
          const rad = rnd(170, 700);
          // Lean back towards the main direction, so the road never curls round onto itself.
          let side = Math.random() < 0.5 ? -1 : 1;
          if (h > 0.8) side = -1; else if (h < -0.8) side = 1;
          R.kAim = side / rad; R.left = Math.min(rnd(80, 260), rad * 1.1);
        }
      }
      // Curves ease in and out (the bend changes a little every metre) so the steering never has to jerk.
      const step = DS / 90 / 170;
      R.kNow += clamp(R.kAim - R.kNow, -step, step);
      const i = R.x.length - 1, h = R.h[i] + R.kNow * DS;
      R.h.push(h); R.k.push(R.kNow);
      R.x.push(R.x[i] + Math.cos(h) * DS); R.z.push(R.z[i] + Math.sin(h) * DS);
      R.y.push(elev((i + 1) * DS));
    }
  }
  // The road at s metres, smoothly between the points.
  function at(s, out) {
    const f = Math.max(0, s / DS), i = Math.min(Math.floor(f), R.x.length - 2), t = f - i;
    out.x = R.x[i] + (R.x[i + 1] - R.x[i]) * t;
    out.z = R.z[i] + (R.z[i + 1] - R.z[i]) * t;
    out.y = R.y[i] + (R.y[i + 1] - R.y[i]) * t;
    out.h = R.h[i] + (R.h[i + 1] - R.h[i]) * t;
    out.k = R.k[i] + (R.k[i + 1] - R.k[i]) * t;
    out.slope = (R.y[i + 1] - R.y[i]) / DS;
    return out;
  }
  // World position of a spot d metres right of the middle at s.
  function spot(s, d, out) {
    at(s, out);
    out.x += -Math.sin(out.h) * d; out.z += Math.cos(out.h) * d;
    return out;
  }

  /* ---------- 3D ---------- */
  let G = null, lastQ = null;
  function canvas(w, h, paint) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }
  // The road picture: 12 m wide, 24 m long, with edge lines and dashed lane lines.
  function paintRoad(g, w, h) {
    g.fillStyle = '#4a4d54'; g.fillRect(0, 0, w, h);
    for (let n = 0; n < 2600; n++) { const v = 60 + Math.random() * 40; g.fillStyle = 'rgb(' + v + ',' + v + ',' + (v + 6) + ')'; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
    const px = w / 12;
    // Darker, smoother bands where the tyres run, in the middle of each lane.
    for (const m of [2.5, 6, 9.5]) for (const o of [-0.85, 0.85]) {
      const gr = g.createLinearGradient((m + o - 0.5) * px, 0, (m + o + 0.5) * px, 0);
      gr.addColorStop(0, 'rgba(30,30,34,0)'); gr.addColorStop(0.5, 'rgba(30,30,34,0.28)'); gr.addColorStop(1, 'rgba(30,30,34,0)');
      g.fillStyle = gr; g.fillRect((m + o - 0.5) * px, 0, px, h);
    }
    g.fillStyle = '#ece9df';
    g.fillRect(0.6 * px, 0, 0.18 * px, h); g.fillRect(11.22 * px, 0, 0.18 * px, h);
    for (const m of [4.25, 7.75]) { g.fillRect(m * px - 0.07 * px, 0, 0.14 * px, h * 0.25); g.fillRect(m * px - 0.07 * px, h * 0.5, 0.14 * px, h * 0.25); }
  }
  // Quality steps for slow phones. The picture stays sharp as long as possible: 2 is everything at full sharpness,
  // 1 drops the real shadows (still full sharpness), 0 draws a slightly smaller picture, -1 a smaller one still.
  function quality(q) {
    G.q = q; G.watch = 0; G.lag = 1 / 60; coast.lowest = q <= -1;
    G.sun.castShadow = q >= 2;
  }
  // A soft round spot (clouds, the sun's glow, the shadow under a car).
  const softDot = (inner, outer, col) => canvas(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, inner, 64, 64, 64);
    r.addColorStop(0, col.replace('A', '1')); r.addColorStop(1, col.replace('A', '0'));
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
  // A bumpy picture for the sea, so the light sparkles on small waves. It repeats without a seam.
  function seaBumps() {
    const N = 128, h = new Float32Array(N * N), tex = document.createElement('canvas');
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const a = (x / N) * Math.PI * 2, b = (y / N) * Math.PI * 2;
      h[y * N + x] = Math.sin(a * 3 + b) + 0.6 * Math.sin(a * 5 - b * 4 + 1) + 0.4 * Math.sin(b * 7 + a * 2 + 2) + 0.25 * Math.sin(a * 11 + b * 9);
    }
    tex.width = tex.height = N;
    const g = tex.getContext('2d'), img = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N], dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
      const nx = -dx * 0.9, ny = -dy * 0.9, l = Math.sqrt(nx * nx + ny * ny + 1), i = (y * N + x) * 4;
      img.data[i] = (nx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new T.CanvasTexture(tex); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(260, 260);
    return t;
  }
  function build() {
    G = { chunks: new Map(), mats: {}, geos: {} };
    // Never start blurry: at worst start without shadows, and only step lower if this visit is slow too.
    if (lastQ === null) lastQ = Math.max(1, Arcade.gfx ? Arcade.gfx.start('coast', 2, -1) : 2);
    try { G.r = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch (e) { failed = true; G = null; return; }
    G.r.setPixelRatio(1);
    G.r.toneMapping = T.ACESFilmicToneMapping; G.r.toneMappingExposure = 1.05;
    G.r.shadowMap.enabled = true; G.r.shadowMap.type = T.PCFSoftShadowMap;
    G.q = 2; G.lag = 0; G.watch = 0;
    const scene = G.scene = new T.Scene();
    const HAZE = '#f4cfac';
    scene.fog = new T.Fog(HAZE, 260, 1150);
    G.cam = new T.PerspectiveCamera(62, W / H, 0.3, 2000);
    scene.add(new T.HemisphereLight('#ffeedd', '#4e5f40', 1.5));
    G.sunDir = new T.Vector3(1, 0.16, -0.55).normalize();
    // The sun: a warm light from low ahead-left. Its shadows only cover the ground round your car, so they stay sharp and cheap.
    const sun = G.sun = new T.DirectionalLight('#ffd9b0', 3.2); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 120 });
    scene.add(sun); scene.add(sun.target);
    // A soft cool light from behind you, so the back of your car (the side you look at) isn't lost in shadow.
    G.fill = new T.DirectionalLight('#cdd8ff', 1.1); scene.add(G.fill); scene.add(G.fill.target);

    // Sky: a big ball round the camera, deep blue above and warm at the horizon, with a low sun and its glow.
    const skyGeo = new T.SphereGeometry(1600, 32, 16), col = [], p = skyGeo.attributes.position;
    const top = new T.Color('#3d73c4'), mid = new T.Color('#9cc0e6'), hor = new T.Color(HAZE);
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 1600, c = y > 0.2 ? mid.clone().lerp(top, Math.min(1, (y - 0.2) / 0.6)) : hor.clone().lerp(mid, Math.max(0, y / 0.2));
      col.push(c.r, c.g, c.b);
    }
    skyGeo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    const skyMat = new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false });
    G.sky = new T.Mesh(skyGeo, skyMat); G.sky.renderOrder = -3; scene.add(G.sky);
    G.sunDisc = new T.Mesh(new T.CircleGeometry(34, 32), new T.MeshBasicMaterial({ color: '#fff4dc', fog: false, depthWrite: false, toneMapped: false }));
    G.sunDisc.renderOrder = -2; scene.add(G.sunDisc);
    G.glow = new T.Sprite(new T.SpriteMaterial({ map: softDot(0, 64, 'rgba(255,214,160,A)'), fog: false, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.85 }));
    G.glow.scale.set(300, 300, 1); G.glow.renderOrder = -1; scene.add(G.glow);

    // Clouds: soft puffs far away, moving with you like the sky.
    const cloudTex = canvas(256, 128, (g) => {
      for (let k = 0; k < 14; k++) {
        const x = 40 + Math.random() * 176, y = 50 + Math.random() * 40, r = 22 + Math.random() * 30;
        const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
      }
    });
    G.clouds = [];
    for (let k = 0; k < 14; k++) {
      const s = new T.Sprite(new T.SpriteMaterial({ map: cloudTex, fog: false, depthWrite: false, color: '#fff1e4', opacity: 0.55 + Math.random() * 0.35 }));
      const a = Math.random() * Math.PI * 2, d = 900 + Math.random() * 400, w = 260 + Math.random() * 320;
      s.scale.set(w, w * 0.35, 1); s.renderOrder = -1;
      G.clouds.push([s, Math.cos(a) * d, 150 + Math.random() * 260, Math.sin(a) * d]); scene.add(s);
    }

    // Hot air balloons drifting over the hills.
    G.balloons = [];
    {
      const geo = new T.SphereGeometry(1, 16, 12), c = [], pp = geo.attributes.position, cols = [['#e94b3c', '#f6c344'], ['#3d7be0', '#f2f2f2'], ['#7a4bd6', '#ff9a3c']];
      for (let i = 0; i < pp.count; i++) { const y = pp.getY(i); pp.setY(i, y > 0 ? y * 1.15 : y * 1.35 * (1 - 0.35 * -y)); }
      geo.computeVertexNormals();
      for (const [k, [a, b]] of cols.entries()) {
        const g2 = geo.clone(), col = [], q = g2.attributes.position, ca = new T.Color(a), cb = new T.Color(b);
        for (let i = 0; i < q.count; i++) { const ang = Math.atan2(q.getZ(i), q.getX(i)); const cc = Math.floor((ang + Math.PI) / (Math.PI / 4)) % 2 ? ca : cb; col.push(cc.r, cc.g, cc.b); }
        g2.setAttribute('color', new T.Float32BufferAttribute(col, 3));
        const b2 = new T.Group(), env = new T.Mesh(g2, new T.MeshLambertMaterial({ vertexColors: true }));
        env.scale.setScalar(9); b2.add(env);
        const basket = new T.Mesh(new T.BoxGeometry(3, 2.4, 3), new T.MeshLambertMaterial({ color: '#6b4a2b' })); basket.position.y = -15; b2.add(basket);
        scene.add(b2);
        G.balloons.push([b2, [[200, -380], [520, 160], [-260, 420]][k], 55 + k * 22, k * 2]);
      }
      void c;
    }
    // Far mountains and islands: a ring round you beyond the fog, pale blue in the haze.
    {
      const N = 160, R0 = 1250, pos = [], cols = [], low = new T.Color('#9fb1c6'), high = new T.Color('#c4cedb');
      const hgt = (k) => { const a = k / N * Math.PI * 2; return Math.max(0, 70 * Math.sin(a * 3 + 1) + 50 * Math.sin(a * 7 + 2) + 30 * Math.sin(a * 13) + 25); };
      for (let k = 0; k < N; k++) {
        const a0 = k / N * Math.PI * 2, a1 = (k + 1) / N * Math.PI * 2, h0 = hgt(k), h1 = hgt(k + 1);
        const v = [[Math.cos(a0) * R0, -15, Math.sin(a0) * R0, low], [Math.cos(a1) * R0, -15, Math.sin(a1) * R0, low],
          [Math.cos(a0) * R0, h0, Math.sin(a0) * R0, high], [Math.cos(a1) * R0, h1, Math.sin(a1) * R0, high]];
        for (const j of [0, 2, 1, 1, 2, 3]) { pos.push(v[j][0], v[j][1], v[j][2]); cols.push(v[j][3].r, v[j][3].g, v[j][3].b); }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
      G.hills = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, fog: false, side: T.DoubleSide, depthWrite: false }));
      G.hills.renderOrder = -1; scene.add(G.hills);
    }

    // Light for the shiny things: the sky itself, so paint, glass, rails and sea reflect it.
    {
      const env = new T.Scene();
      env.add(new T.Mesh(skyGeo, skyMat));
      const sd = new T.Mesh(new T.CircleGeometry(120, 24), new T.MeshBasicMaterial({ color: '#fff0d0', side: T.DoubleSide }));
      sd.position.copy(G.sunDir).multiplyScalar(1000); sd.lookAt(0, 0, 0); env.add(sd);
      const ground = new T.Mesh(new T.CircleGeometry(1500, 16), new T.MeshBasicMaterial({ color: '#3b4a3e' }));
      ground.rotation.x = -Math.PI / 2; ground.position.y = -40; env.add(ground);
      const pm = new T.PMREMGenerator(G.r);
      scene.environment = pm.fromScene(env, 0.02).texture; scene.environmentIntensity = 1.25;
      pm.dispose();
    }

    // The sea: one big plane that moves with you, with small sparkling waves.
    G.seaBump = seaBumps();
    G.sea = new T.Mesh(new T.PlaneGeometry(5000, 5000), new T.MeshStandardMaterial({ color: '#1c5a86', roughness: 0.12, metalness: 0.2, normalMap: G.seaBump, normalScale: new T.Vector2(0.6, 0.6) }));
    G.sea.rotation.x = -Math.PI / 2; G.sea.position.y = -11; G.sea.receiveShadow = false; scene.add(G.sea);

    const roadTex = canvas(256, 512, paintRoad);
    roadTex.wrapS = T.ClampToEdgeWrapping; roadTex.wrapT = T.RepeatWrapping; roadTex.anisotropy = G.r.capabilities.getMaxAnisotropy();
    G.mats.road = new T.MeshStandardMaterial({ map: roadTex, roughness: 0.42, metalness: 0.18, side: T.DoubleSide }); // a little wet: it shines towards the sun
    G.mats.land = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide });
    G.mats.rail = new T.MeshStandardMaterial({ color: '#e4e8ee', metalness: 0.45, roughness: 0.35, side: T.DoubleSide });
    G.mats.post = new T.MeshStandardMaterial({ color: '#b4bac2', metalness: 0.4, roughness: 0.45 });
    G.mats.trunk = new T.MeshLambertMaterial({ color: '#6e4a2f' });
    G.mats.leaf = new T.MeshLambertMaterial({ color: '#ffffff', flatShading: true });
    G.box = new T.BoxGeometry(1, 1, 1);
    G.trunkGeo = new T.CylinderGeometry(0.22, 0.32, 1, 6);
    G.leafGeo = new T.IcosahedronGeometry(1, 1);
    G.pineGeo = new T.ConeGeometry(1, 1, 7);
    G.shadowTex = softDot(6, 64, 'rgba(0,0,0,A)');

    G.player = makeCar('#3c4760', 'sport');
    G.traffic = [];
    G.o = {}; G.o2 = {};
    if (lastQ < 2) quality(lastQ);
  }

  /* ---------- Cars ---------- */
  // A car's side outline, pushed out sideways with rounded edges. Points are [x, y], or [control x, control y, x, y] for a curve.
  function side(pts, depth, bevel) {
    const sh = new T.Shape(); sh.moveTo(pts[0][0], pts[0][1]);
    for (const q of pts.slice(1)) { if (q.length === 4) sh.quadraticCurveTo(q[0], q[1], q[2], q[3]); else sh.lineTo(q[0], q[1]); }
    const g = new T.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: Math.min(bevel, 0.035), bevelSegments: 5, curveSegments: 12 });
    g.translate(0, 0, -depth / 2); g.computeVertexNormals();
    return g;
  }
  // Outlines (side view, metres, nose towards +x), one body and one glass part for each kind of car.
  const SHAPES = {
    sport: {
      body: [[-2.3, 0.26], [2.15, 0.26], [2.45, 0.28, 2.4, 0.4], [2.1, 0.52, 1.3, 0.58], [0.4, 0.64, -0.3, 0.7], [-1.4, 0.8, -2.1, 0.86], [-2.42, 0.86, -2.4, 0.6], [-2.3, 0.26]],
      glass: [[0.2, 0.6], [0.2, 0.6]], // (the canopy is a stretched ball instead, see makeCar)
      bodyW: 1.46, glassW: 0.1, bevel: 0.14, wheels: [1.42, -1.45], wz: 0.86, wr: 0.37,
    },
    car: {
      body: [[-2.1, 0.32], [2.0, 0.32], [2.25, 0.34, 2.2, 0.66], [2.0, 0.8, 1.1, 0.83], [-1.9, 0.9], [-2.25, 0.88, -2.2, 0.6], [-2.1, 0.32]],
      glass: [[1.0, 0.78], [0.5, 1.3, -0.2, 1.33], [-1.0, 1.32], [-1.5, 1.27, -1.75, 0.86], [-1.75, 0.76]],
      bodyW: 1.62, glassW: 1.42, bevel: 0.1, wheels: [1.35, -1.35], wz: 0.8, wr: 0.33,
    },
    van: {
      body: [[-2.45, 0.32], [2.3, 0.32], [2.5, 0.36, 2.45, 0.8], [2.3, 1.0, 1.7, 1.08], [-2.45, 1.12], [-2.45, 0.32]],
      glass: [[1.75, 1.0], [1.2, 1.95, 0.6, 2.0], [-2.4, 2.0], [-2.4, 1.0]],
      bodyW: 1.78, glassW: 1.74, bevel: 0.1, wheels: [1.6, -1.6], wz: 0.86, wr: 0.36,
    },
  };
  function carGeo(kind) {
    if (G.geos[kind]) return G.geos[kind];
    const s = SHAPES[kind];
    return (G.geos[kind] = { body: side(s.body, s.bodyW, s.bevel), glass: side(s.glass, s.glassW, s.bevel * 0.8) });
  }
  // Paint: shiny with a clear coat on your car, a little plainer on the traffic (lighter for the phone).
  function paint(color, fancy) {
    const key = (fancy ? 'p' : 's') + color;
    if (G.mats[key]) return G.mats[key];
    return (G.mats[key] = fancy
      ? new T.MeshPhysicalMaterial({ color, metalness: 0.75, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.05 })
      : new T.MeshStandardMaterial({ color, metalness: 0.45, roughness: 0.38 }));
  }
  function common() {
    if (G.mats.glass) return;
    G.mats.glass = new T.MeshStandardMaterial({ color: '#0d141d', metalness: 0.9, roughness: 0.06 });
    G.mats.tyre = new T.MeshStandardMaterial({ color: '#141518', roughness: 0.9 });
    G.mats.rim = new T.MeshStandardMaterial({ color: '#c9ced6', metalness: 1, roughness: 0.25 });
    G.mats.dark = new T.MeshStandardMaterial({ color: '#0e0f12', roughness: 0.6, metalness: 0.2 });
    G.mats.carbon = new T.MeshStandardMaterial({ color: '#1a1b1f', roughness: 0.35, metalness: 0.5 });
    G.mats.tail = new T.MeshStandardMaterial({ color: '#40050a', emissive: '#ff1a2e', emissiveIntensity: 3, toneMapped: false });
    G.mats.head = new T.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff4dd', emissiveIntensity: 1.6 });
    G.mats.white = new T.MeshStandardMaterial({ color: '#eceef0', roughness: 0.5, metalness: 0.1 });
    G.tyreGeo = new T.CylinderGeometry(1, 1, 1, 24); G.tyreGeo.rotateX(Math.PI / 2);
    G.rimGeo = new T.CylinderGeometry(1, 1, 1, 10); G.rimGeo.rotateX(Math.PI / 2);
    G.spokeGeo = new T.BoxGeometry(1, 1, 1);
    G.archGeo = new T.CylinderGeometry(1, 1, 1, 20, 1, true, -Math.PI / 2, Math.PI); G.archGeo.rotateX(Math.PI / 2);
  }
  // Your car's extra parts: wide hips over the wheels, a bubble cabin, a fin, a big wing on two necks, and at the back
  // a glowing red brow, a slatted grille, twin six-sided exhausts and diffuser fins.
  function hypercar(mesh, body) {
    const M = G.mats;
    if (!G.ballGeo) {
      G.ballGeo = new T.SphereGeometry(1, 28, 18);
      G.hexGeo = new T.CylinderGeometry(1, 1, 1, 6); G.hexGeo.rotateZ(Math.PI / 2);
      const pts = [[-0.86, 0.6], [-0.8, 0.7], [-0.55, 0.75], [-0.2, 0.72], [0, 0.7], [0.2, 0.72], [0.55, 0.75], [0.8, 0.7], [0.86, 0.6]]
        .map(([z, y]) => new T.Vector3(0, y, z));
      G.browGeo = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 40, 0.028, 6, false);
      G.badge = canvas(256, 64, (g) => { g.fillStyle = '#101218'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#e8ebf0'; g.font = 'italic 800 40px Archivo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('J U R T U', 128, 34); });
      M.badge = new T.MeshBasicMaterial({ map: G.badge, toneMapped: false });
      M.canopy = new T.MeshPhysicalMaterial({ color: '#0a0f17', metalness: 0.6, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02 });
    }
    for (const z of [0.78, -0.78]) {
      mesh(G.ballGeo, body, 1.42, 0.5, z, 0.85, 0.26, 0.3, true);    // front wheel hips
      mesh(G.ballGeo, body, -1.4, 0.58, z, 1.15, 0.36, 0.36, true);  // rear wheel hips
    }
    mesh(G.ballGeo, M.canopy, -0.15, 0.72, 0, 1.35, 0.4, 0.58, true); // bubble cabin
    mesh(G.box, body, -1.55, 0.92, 0, 1.3, 0.18, 0.05, true);         // fin along the back
    // Wing on two swan necks.
    mesh(G.box, M.carbon, -2.12, 1.2, 0, 0.42, 0.035, 1.9, true);
    for (const z of [0.96, -0.96]) mesh(G.box, M.carbon, -2.12, 1.12, z, 0.46, 0.2, 0.025);
    for (const z of [0.36, -0.36]) mesh(G.box, M.carbon, -2.05, 1.03, z, 0.12, 0.34, 0.04);
    // The back.
    mesh(G.box, M.dark, -2.4, 0.56, 0, 0.06, 0.4, 1.56);                   // dark panel
    for (let k = 0; k < 6; k++) mesh(G.box, M.carbon, -2.43, 0.4 + k * 0.05, 0, 0.02, 0.012, 1.3); // grille slats
    const brow = mesh(G.browGeo, M.tail, -2.42, 0, 0); brow.scale.set(1, 1, 1);
    mesh(G.box, M.tail, -2.43, 0.33, 0, 0.03, 0.05, 0.06);                // small red light low in the middle
    for (const z of [0.17, -0.17]) {
      mesh(G.hexGeo, M.rim, -2.42, 0.48, z, 0.12, 0.1, 0.1);
      mesh(G.hexGeo, M.dark, -2.47, 0.48, z, 0.02, 0.075, 0.075);
    }
    const plate = mesh(new T.PlaneGeometry(0.42, 0.1), M.badge, -2.44, 0.63, 0); plate.rotation.y = -Math.PI / 2;
    for (let k = -3; k <= 3; k++) mesh(G.box, M.carbon, -2.36, 0.33, k * 0.2, 0.16, 0.1, 0.02); // diffuser fins
    for (const z of [0.55, -0.55]) mesh(G.box, M.head, 2.33, 0.42, z, 0.1, 0.035, 0.32);   // thin headlights
    for (const z of [0.98, -0.98]) mesh(G.box, M.carbon, 0.35, 0.78, z, 0.16, 0.06, 0.1);  // mirrors
    mesh(G.box, M.carbon, 0, 0.27, 0, 4.2, 0.05, 1.6);                                    // skirts
  }
  // A car pointing along +x. kind: sport (yours), car, van, truck.
  const SIZES = { sport: [4.8, 1.98, 1.2], car: [4.4, 1.85, 1.45], van: [5, 2, 2.1], truck: [8.5, 2.4, 3.2] };
  function makeCar(color, kind) {
    common();
    const g = new T.Group(), body = new T.Group(), fancy = kind === 'sport', M = G.mats;
    const mesh = (geo, mat, x, y, z, sx, sy, sz, shadow) => {
      const m = new T.Mesh(geo, mat); m.position.set(x, y, z); if (sx) m.scale.set(sx, sy, sz); m.castShadow = !!shadow; body.add(m); return m;
    };
    const wheels = [];
    const wheel = (x, z, r, w) => {
      const wg = new T.Group(); wg.position.set(x, r, z);
      const t = new T.Mesh(G.tyreGeo, M.tyre); t.scale.set(r, r, w); t.castShadow = true; wg.add(t);
      const out = Math.sign(z) * (w / 2 + 0.005);
      const rim = new T.Mesh(G.rimGeo, M.rim); rim.scale.set(r * 0.68, r * 0.68, 0.02); rim.position.z = out; wg.add(rim);
      for (let k = 0; k < 5; k++) { const sp = new T.Mesh(G.spokeGeo, M.dark); sp.scale.set(r * 1.2, r * 0.1, 0.02); sp.rotation.z = k * Math.PI / 5; sp.position.z = out + Math.sign(z) * 0.012; wg.add(sp); }
      g.add(wg); wheels.push(wg);
    };
    if (kind === 'truck') {
      mesh(G.box, M.white, -1.1, 1.85, 0, 6.2, 2.6, 2.4, true);
      mesh(G.box, paint(color, false), 3.15, 1.3, 0, 2.2, 1.9, 2.3, true);
      mesh(G.box, M.glass, 4.26, 1.75, 0, 0.04, 0.7, 2.0);
      mesh(G.box, M.dark, 0.5, 0.45, 0, 7.6, 0.35, 2.0);
      for (const z of [0.95, -0.95]) mesh(G.box, M.tail, -4.21, 0.75, z, 0.04, 0.22, 0.32);
      for (const x of [3.1, -2.95, -1.85]) for (const z of [1.02, -1.02]) wheel(x, z, 0.5, 0.36);
    } else {
      const s = SHAPES[kind], geo = carGeo(kind), L = SIZES[kind][0];
      mesh(geo.body, paint(color, fancy), 0, 0, 0, 0, 0, 0, true);
      if (!fancy) mesh(geo.glass, M.glass, 0, 0, 0, 0, 0, 0, true);
      // Dark wheel arches, seen from the side as half circles round each wheel.
      for (const x of s.wheels) mesh(G.archGeo, M.dark, x, s.wr - 0.02, 0, s.wr + 0.07, s.wr + 0.07, fancy ? 1.86 : s.bodyW + s.bevel * 2 + 0.01);
      for (const x of s.wheels) for (const z of [s.wz, -s.wz]) wheel(x, z, s.wr, fancy ? 0.3 : 0.24);
      if (fancy) hypercar(mesh, paint(color, true));
      else {
        for (const z of [0.62, -0.62]) mesh(G.box, M.tail, -L / 2 - 0.08, kind === 'van' ? 0.9 : 0.72, z, 0.08, 0.16, 0.34);
        mesh(G.box, M.dark, -L / 2 - 0.06, 0.42, 0, 0.08, 0.14, 1.6);
      }
    }
    g.add(body);
    const [L, Wd] = SIZES[kind];
    const sh = new T.Mesh(new T.PlaneGeometry(L * 1.2, Wd * 1.5), new T.MeshBasicMaterial({ map: G.shadowTex, transparent: true, depthWrite: false, opacity: 0.8 }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.03; g.add(sh);
    g.rotation.order = 'YZX';
    G.scene.add(g);
    return { g, body, wheels, kind };
  }

  // One 3D piece of road: road, rails, posts, land on both sides and trees. Built from points i0 .. i0 + CH.
  function buildChunk(c) {
    const i0 = c * CH, i1 = i0 + CH, group = new T.Group(), geos = [];
    const P = {};
    // A strip along the road through a list of [d, height, colour] across it. Wide strips on the inside of a curve are
    // pulled in, so they don't fold over themselves.
    const strip = (profile, mat, uv) => {
      const pos = [], col = [], uvs = [], rows = [];
      for (let i = i0; i <= i1; i++) {
        const k = R.k[i], row = [];
        for (const [d0, dy, c0, rough] of profile) {
          let d = d0;
          if (k * d > 0) d = Math.sign(d) * Math.min(Math.abs(d), Math.max(HALF + 2, 0.6 / Math.abs(k)));
          const n = rough ? (hash(i * 7 + d0) - 0.5) * rough : 0;
          const x = R.x[i] - Math.sin(R.h[i]) * d, z = R.z[i] + Math.cos(R.h[i]) * d;
          row.push([x, R.y[i] + dy + n, z, c0, d0]);
        }
        rows.push(row);
      }
      const color = new T.Color();
      for (let r = 0; r < rows.length - 1; r++) for (let q = 0; q < profile.length - 1; q++) {
        const a = rows[r][q], b = rows[r][q + 1], cc = rows[r + 1][q], dd = rows[r + 1][q + 1];
        for (const v of [a, cc, b, b, cc, dd]) {
          pos.push(v[0], v[1], v[2]);
          if (uv) { const row = v === a || v === b ? r : r + 1; uvs.push((v[4] + HALF) / (2 * HALF), (i0 + row) * DS / 24); }
          else { color.set(v[3]); const j = 0.92 + hash(i0 + r + q * 13) * 0.16; col.push(color.r * j, color.g * j, color.b * j); }
        }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      if (uv) geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); else geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      geo.computeVertexNormals();
      geos.push(geo);
      const m = new T.Mesh(geo, mat); m.receiveShadow = true; group.add(m); return m;
    };
    strip([[-HALF, 0.02, ''], [HALF, 0.02, '']], G.mats.road, true);
    // Left: gravel, then rocks down to the sea.
    strip([[-HALF, 0.02, '#9a958c'], [-7.4, 0.02, '#8f8a80'], [-9, -1.2, '#7d776c', 0.6], [-15, -6.5, '#6e675d', 2], [-24, -13, '#5f5a52', 3], [-34, -16, '#575249', 2]], G.mats.land);
    // Right: gravel, a grass verge, then hills.
    strip([[HALF, 0.02, '#9a958c'], [7.4, 0.02, '#8f8a80'], [9, 0.25, '#7da650'], [18, 2.5, '#6f9d47', 1], [36, 9, '#5f8f3e', 3], [70, 20, '#55803a', 6], [120, 34, '#6b8a4d', 9]], G.mats.land);
    // Rails: an upright strip on each side.
    for (const s of [-1, 1]) strip([[s * RAIL, 0.42, ''], [s * RAIL, 0.85, '']].map(([d, dy]) => [d, dy, '#cdd2d9']), G.mats.rail);
    // Posts every 4 m and trees on the hills.
    const posts = [], trees = [], o = new T.Object3D();
    for (let i = i0; i < i1; i += 2) for (const s of [-1, 1]) {
      const d = s * (RAIL + 0.08);
      o.position.set(R.x[i] - Math.sin(R.h[i]) * d, R.y[i] + 0.4, R.z[i] + Math.cos(R.h[i]) * d); o.scale.set(0.12, 0.8, 0.12); o.rotation.set(0, -R.h[i], 0);
      o.updateMatrix(); posts.push(o.matrix.clone());
    }
    for (let i = i0; i < i1; i++) {
      if (hash(i * 3.1) > 0.45) continue;
      let d = 14 + hash(i * 5.7) * 55;
      if (R.k[i] > 0) d = Math.min(d, 0.6 / R.k[i] - 2);
      if (d < 12) continue;
      const hgt = d < 18 ? 0.25 + (d - 9) / 9 * 2.25 : d < 36 ? 2.5 + (d - 18) / 18 * 6.5 : 9 + (d - 36) / 34 * 11;
      const x = R.x[i] - Math.sin(R.h[i]) * d, z = R.z[i] + Math.cos(R.h[i]) * d, y = R.y[i] + hgt - 0.3, sz = 0.8 + hash(i * 9.3) * 0.9;
      trees.push([x, y, z, sz, hash(i * 2.2)]);
    }
    const inst = (geo, mat, n, fill) => { const m = new T.InstancedMesh(geo, mat, Math.max(1, n)); m.count = n; for (let k = 0; k < n; k++) fill(m, k); group.add(m); return m; };
    inst(G.box, G.mats.post, posts.length, (m, k) => m.setMatrixAt(k, posts[k]));
    const leafCols = ['#3f8a3c', '#4f9a44', '#367a37', '#5ea64c'].map((c) => new T.Color(c)), pineCols = ['#24563a', '#2d6644', '#1f4d34'].map((c) => new T.Color(c));
    inst(G.trunkGeo, G.mats.trunk, trees.length, (m, k) => { const [x, y, z, sz] = trees[k]; o.position.set(x, y + sz * 0.9, z); o.scale.set(sz, sz * 1.8, sz); o.rotation.set(0, 0, 0); o.updateMatrix(); m.setMatrixAt(k, o.matrix); });
    const round = trees.filter((t) => t[4] < 0.55), pines = trees.filter((t) => t[4] >= 0.55);
    inst(G.leafGeo, G.mats.leaf, round.length, (m, k) => {
      const [x, y, z, sz, r] = round[k];
      o.position.set(x, y + sz * 2.6, z); o.scale.set(sz * 1.5, sz * 1.9, sz * 1.5); o.rotation.set(0, r * 6, 0); o.updateMatrix();
      m.setMatrixAt(k, o.matrix); m.setColorAt(k, leafCols[Math.floor(r * 7) % 4]);
    });
    inst(G.pineGeo, G.mats.leaf, pines.length, (m, k) => {
      const [x, y, z, sz, r] = pines[k];
      o.position.set(x, y + sz * 3.2, z); o.scale.set(sz * 1.2, sz * 4.2, sz * 1.2); o.rotation.set(0, r * 6, 0); o.updateMatrix();
      m.setMatrixAt(k, o.matrix); m.setColorAt(k, pineCols[Math.floor(r * 9) % 3]);
    });
    G.scene.add(group);
    P.group = group; P.geos = geos;
    return P;
  }
  function dropChunk(P) {
    G.scene.remove(P.group);
    for (const g of P.geos) g.dispose();
    P.group.traverse((m) => { if (m.isInstancedMesh) m.dispose(); });
  }
  // Keeps the 3D pieces from 120 m behind you to 1000 m ahead.
  function chunks(s) {
    const first = Math.max(0, Math.floor((s - 120) / (CH * DS))), last = Math.floor((s + 1000) / (CH * DS));
    for (const [c, P] of G.chunks) if (c < first || c > last) { dropChunk(P); G.chunks.delete(c); }
    for (let c = first; c <= last; c++) if (!G.chunks.has(c)) G.chunks.set(c, buildChunk(c));
  }

  /* ---------- Engine sound ---------- */
  // Pretend gears: which gear (0 = first) and how far up its revs (0 to 1), for the sound and the rev dial.
  const GEARS = [0, 13, 24, 35, 47, 60, 999];
  function gearOf(v) {
    const a = Math.abs(v);
    let gi = 0; while (a > GEARS[gi + 1]) gi++;
    return [gi, clamp((a - GEARS[gi]) / ((GEARS[gi + 1] === 999 ? 80 : GEARS[gi + 1]) - GEARS[gi]), 0, 1)];
  }
  const E = { o1: null, o2: null, f: null, g: null, seen: 0, timer: 0 };
  function engine(v, thr) {
    E.seen = performance.now();
    const ac = sfx.ac;
    if (!sfx.on || !ac || ac.state !== 'running') { if (E.g) E.g.gain.value = 0; return; }
    if (!E.g) {
      try {
        E.o1 = ac.createOscillator(); E.o1.type = 'sawtooth';
        E.o2 = ac.createOscillator(); E.o2.type = 'square';
        E.f = ac.createBiquadFilter(); E.f.type = 'lowpass'; E.f.frequency.value = 700; E.f.Q.value = 2;
        E.g = ac.createGain(); E.g.gain.value = 0;
        E.o1.connect(E.f); E.o2.connect(E.f); E.f.connect(E.g); E.g.connect(ac.destination);
        E.o1.start(); E.o2.start();
        E.timer = setInterval(() => { if (E.g && performance.now() - E.seen > 150) E.g.gain.setTargetAtTime(0, ac.currentTime, 0.03); }, 100);
      } catch (e) { E.g = null; return; }
    }
    const [gi, frac] = gearOf(v);
    const f = 48 + frac * 70 + gi * 6, t = ac.currentTime;
    E.o1.frequency.setTargetAtTime(f, t, 0.04); E.o2.frequency.setTargetAtTime(f / 2, t, 0.04);
    E.f.frequency.setTargetAtTime(500 + thr * 900 + frac * 300, t, 0.05);
    E.g.gain.setTargetAtTime(0.018 + thr * 0.022, t, 0.05);
  }
  function engineOff() {
    if (E.timer) clearInterval(E.timer);
    try { if (E.o1) { E.o1.stop(); E.o2.stop(); E.g.disconnect(); } } catch (e) {}
    E.o1 = E.o2 = E.f = E.g = null; E.timer = 0;
  }

  /* ---------- Tune panel (test page only) ---------- */
  function tunePanel() {
    const stage = document.getElementById('stage');
    if (!stage || document.getElementById('coast-tune-btn')) return;
    const btn = document.createElement('button');
    btn.id = 'coast-tune-btn'; btn.type = 'button'; btn.textContent = 'TUNE';
    btn.style.cssText = 'position:absolute;right:8px;top:8px;z-index:5;padding:6px 10px;font:12px monospace;background:rgba(10,10,20,.7);color:#fff;border:1px solid rgba(255,255,255,.5);border-radius:6px';
    const box = document.createElement('div');
    box.hidden = true;
    box.style.cssText = 'position:absolute;left:8px;right:8px;top:44px;z-index:5;padding:10px 12px;background:rgba(10,10,20,.85);color:#fff;font:12px monospace;border-radius:8px;max-height:70%;overflow:auto';
    const vals = document.createElement('p'); vals.style.cssText = 'margin:8px 0 0;opacity:.8;user-select:all';
    const show = () => { vals.textContent = SLIDERS.map(([k]) => k + ' ' + tune[k]).join(' · '); };
    const inputs = [];
    for (const [k, label, min, max, step] of SLIDERS) {
      const row = document.createElement('label'); row.style.cssText = 'display:block;margin:4px 0';
      const name = document.createElement('span'); name.style.cssText = 'display:flex;justify-content:space-between';
      const val = document.createElement('b');
      name.append(label, val);
      const r = document.createElement('input'); r.type = 'range'; r.min = min; r.max = max; r.step = step; r.value = tune[k];
      r.style.cssText = 'width:100%';
      const set = () => { tune[k] = Number(r.value); val.textContent = r.value; saveTune(); show(); };
      r.addEventListener('input', set); val.textContent = r.value;
      r.addEventListener('keydown', (e) => e.stopPropagation());
      row.append(name, r); box.append(row); inputs.push([k, r, val]);
    }
    const reset = document.createElement('button'); reset.type = 'button'; reset.textContent = 'Reset to start values';
    reset.style.cssText = 'margin-top:6px;padding:4px 8px;font:12px monospace';
    reset.addEventListener('click', () => { Object.assign(tune, DEFAULTS); for (const [k, r, val] of inputs) { r.value = tune[k]; val.textContent = r.value; } saveTune(); show(); });
    box.append(reset, vals); show();
    btn.addEventListener('click', () => { box.hidden = !box.hidden; btn.textContent = box.hidden ? 'TUNE' : 'CLOSE'; });
    for (const el of [btn, box]) el.addEventListener('pointerdown', (e) => e.stopPropagation());
    stage.style.position = stage.style.position || 'relative';
    stage.append(box, btn);
  }

  /* ---------- The game ---------- */
  const coast = {
    W, H, color: 'var(--cyan)', title: 'Strandvegur (test)', label: 'km',
    ownQuality: 1, lowest: false,
    quietScore: true, noBoard: true,
    intro: 'Driving test. Drive the coast road and weave past the traffic.',
    hint: '<kbd>↑</kbd> gas, <kbd>↓</kbd> brake, <kbd>←</kbd><kbd>→</kbd> steer (or <kbd>WASD</kbd>). On a phone the car drives by itself: put a finger down and slide it left or right to steer, slide down to brake. <kbd>P</kbd> pauses. TUNE changes how the car feels.',

    stop() { engineOff(); if (G) { lastQ = G.q; for (const P of G.chunks.values()) dropChunk(P); if (Arcade.free3d) Arcade.free3d(G.r); G = null; } },
    reset() {
      newRoad(); growRoad(1200);
      this.pl = { s: 30, d: LANES[1], rel: 0, v: 0, r: 0, steer: 0, slip: 0, roll: 0, pitch: 0, scrape: 0 };
      this.dist = 0; this.t = 0; this.shake = 0; this.bumpAt = 0; this.kmShown = -1; this.passed = 0; this.passFx = 0;
      this.keys = {}; this.stick = { down: false, base: null, x: 0, y: 0 }; this.auto = Arcade.touch;
      this.cam = null;
      this.traffic = [];
      for (let k = 0; k < 16; k++) this.spawn(rnd(45, 650));
      if (G) { for (const P of G.chunks.values()) dropChunk(P); G.chunks.clear(); for (const o of G.traffic) { o.free = true; o.g.visible = false; } }
      tunePanel();
    },

    /* ---------- Input ---------- */
    key(e, down) {
      const k = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' }[e.code];
      if (k) { this.keys[k] = down; if (k === 'u' && down) this.auto = false; }
    },
    press(down) { this.stick.down = down; if (!down) { this.stick.base = null; this.stick.x = 0; this.stick.y = 0; } else this.auto = true; },
    point(p) {
      const s = this.stick;
      if (!s.down) return;
      if (!s.base) s.base = { x: p.x, y: p.y };
      s.x = clamp((p.x - s.base.x) / 55, -1, 1);
      s.y = clamp((p.y - s.base.y) / 60, -1, 1);
    },

    /* ---------- Traffic ---------- */
    spawn(ahead) {
      const pl = this.pl;
      for (let tries = 0; tries < 10; tries++) {
        const lane = Math.floor(Math.random() * 3), s = pl.s + ahead + rnd(-30, 30);
        if (s < 10) continue;
        if (this.traffic.some((t) => t.lane === lane && Math.abs(t.s - s) < 35)) continue;
        const roll = Math.random(), kind = roll < 0.12 ? 'truck' : roll < 0.3 ? 'van' : 'car';
        const cruise = kind === 'truck' ? rnd(22, 25) : lane === 0 ? rnd(30, 35) : lane === 1 ? rnd(26, 31) : rnd(22, 27);
        const cols = ['#f4f4f2', '#1e1f24', '#7d8590', '#2f5fa8', '#b8bcc2', '#8a1c22', '#e9c46a', '#3f6b4c', '#d96c2c'];
        growRoad(s + 50);
        this.traffic.push({ s, d: LANES[lane], lane, v: cruise, cruise, kind, col: cols[Math.floor(Math.random() * cols.length)], change: rnd(5, 16), len: SIZES[kind][0], wid: SIZES[kind][1], o: null, ahead: s > pl.s });
        return;
      }
    },
    drive(t, dt) {
      const pl = this.pl;
      // Slow down for whatever is in front in the same lane (another car, or you).
      let want = t.cruise;
      for (const o of this.traffic) {
        if (o === t || Math.abs(o.d - t.d) > 2.4) continue;
        const gap = o.s - t.s - (o.len + t.len) / 2;
        if (gap > 0 && gap < 40) want = Math.min(want, o.v + (gap - 12) * 0.25);
      }
      if (Math.abs(pl.d - t.d) < 2.4) {
        const gap = pl.s - t.s - (4.5 + t.len) / 2;
        if (gap > 0 && gap < 40) want = Math.min(want, pl.v + (gap - 10) * 0.3);
      }
      want = Math.max(0, want);
      t.v += clamp(want - t.v, -7 * dt, 2.5 * dt);
      t.s += t.v * dt;
      // Now and then change lane, if the lane next to it is free.
      if ((t.change -= dt) <= 0) {
        t.change = rnd(7, 18);
        const to = t.lane + (Math.random() < 0.5 ? -1 : 1);
        if (to >= 0 && to < 3 && t.kind !== 'truck'
          && !this.traffic.some((o) => o !== t && Math.abs(o.d - LANES[to]) < 2.4 && Math.abs(o.s - t.s) < 22)
          && !(Math.abs(pl.d - LANES[to]) < 2.6 && Math.abs(pl.s - t.s) < 16)) t.lane = to;
      }
      t.d += clamp(LANES[t.lane] - t.d, -1.3 * dt, 1.3 * dt);
    },

    /* ---------- Driving ---------- */
    update(dt) {
      if (!G) return; // Still downloading the 3D engine.
      const pl = this.pl, k = this.keys, st = this.stick;
      this.t += dt;
      this.shake = Math.max(0, this.shake - dt * 2);
      const vmax = tune.top / 3.6;

      // What the player asks for.
      let steerIn = (k.r ? 1 : 0) - (k.l ? 1 : 0), thr = k.u ? 1 : 0, brk = k.d ? 1 : 0;
      if (!steerIn && st.base) steerIn = Math.abs(st.x) < 0.06 ? 0 : st.x;
      if (st.base && st.y > 0.45) brk = Math.max(brk, (st.y - 0.45) / 0.55);
      if (this.auto && !brk) thr = 1;
      if (pl.v < 0.5 && k.d && !k.u) { thr = 0; brk = 0; pl.v = Math.max(-7, pl.v - 5 * dt); } // Hold brake when stopped: reverse.

      // Steering eases towards the input (and back to the middle a little faster).
      const rate = tune.steerSpeed * (Math.abs(steerIn) < Math.abs(pl.steer) ? 1.4 : 1);
      pl.steer += (steerIn - pl.steer) * Math.min(1, rate * dt);

      // How fast the car turns: what the front wheels ask for, but never more than the tyres can hold.
      const v = pl.v, av = Math.abs(v);
      const angle = pl.steer * 0.42 * tune.steer / (1 + av / 22);
      const ask = v * Math.tan(angle) / WHEELBASE;
      const most = tune.grip * G0 / Math.max(av, 1);
      const over = Math.abs(ask) / most;
      const aim = clamp(ask, -most, most);
      pl.r += (aim - pl.r) * Math.min(1, 10 * dt);
      // Asking for more grip than there is scrubs speed, and the auto gas lifts a little.
      if (over > 1) { pl.v -= Math.sign(v) * Math.min(over - 1, 1.5) * 3 * dt; if (this.auto) thr /= over; }

      // Engine, brakes and air.
      if (pl.v >= 0) {
        const a = tune.accel * thr * Math.max(0, 1 - (pl.v / vmax) * (pl.v / vmax)) - brk * 16 - (thr ? 0 : 0.5) - 0.00025 * pl.v * pl.v;
        pl.v = Math.max(0, pl.v + a * dt);
      } else if (!k.d) pl.v = Math.min(0, pl.v + 6 * dt);

      // Move along the road (s along, d across, rel = angle to the road).
      const road = at(pl.s, G.o);
      const along = pl.v * Math.cos(pl.rel) / Math.max(0.2, 1 - pl.d * road.k);
      pl.s += along * dt;
      pl.d += pl.v * Math.sin(pl.rel) * dt;
      pl.rel = wrap(pl.rel + (pl.r - road.k * along) * dt);
      this.dist += Math.max(0, along * dt);

      // Rails: slide along them and lose a bit of speed, the harder the hit the more.
      const lim = RAIL - CAR_W - 0.05;
      if (Math.abs(pl.d) > lim) {
        const side = Math.sign(pl.d), into = pl.v * Math.sin(pl.rel) * side;
        pl.d = side * lim;
        if (into > 0) {
          pl.v -= into * 0.55;
          pl.rel *= 0.25; pl.r *= 0.4;
          if (into > 2 && this.t - this.bumpAt > 0.25) { this.bumpAt = this.t; this.shake = Math.min(1, into / 10); sfx.tone(90 + into * 4, 0.12, 'sawtooth', 0.05, 50); }
        }
        pl.v *= 1 - 0.4 * dt; // scraping
        pl.scrape = 0.2;
      }
      pl.scrape = Math.max(0, pl.scrape - dt);
      // Never point backwards: gently line the car up again if it ends up across the road.
      if (Math.abs(pl.rel) > 1.2) pl.rel -= Math.sign(pl.rel) * (Math.abs(pl.rel) - 1.2) * Math.min(1, 4 * dt);

      // Traffic.
      for (const t of this.traffic) this.drive(t, dt);
      // Count the cars you overtake.
      for (const t of this.traffic) {
        const ahead = t.s > pl.s;
        if (t.ahead && !ahead && pl.v > t.v) { this.passed++; this.passFx = 1; }
        t.ahead = ahead;
      }
      this.passFx = Math.max(0, this.passFx - dt * 2);
      for (const t of this.traffic) this.hit(t);
      this.traffic = this.traffic.filter((t) => { const keep = t.s > pl.s - 90 && t.s < pl.s + 1000; if (!keep && t.o) t.o.g.visible = false, t.o.free = true; return keep; });
      while (this.traffic.length < 18) this.spawn(pl.v > 24 || Math.random() < 0.5 ? rnd(380, 680) : -rnd(130, 170));
      growRoad(pl.s + 1300);

      // Looks only: the body leans and slides a little.
      const latG = pl.r * pl.v / G0;
      pl.slip += (clamp(pl.r * 0.05 + Math.sign(ask) * Math.max(0, Math.min(over - 1, 1)) * 0.1, -0.2, 0.2) - pl.slip) * Math.min(1, 5 * dt);
      pl.roll += (clamp(-latG * 0.03, -0.06, 0.06) - pl.roll) * Math.min(1, 6 * dt);
      pl.pitch += (clamp((brk * 0.025) - thr * 0.012 * (1 - pl.v / vmax), -0.03, 0.03) - pl.pitch) * Math.min(1, 5 * dt);

      // Camera: behind the car, following its angle to the road with a soft delay, a bit further back and wider at speed.
      // It works along the road (like the car), so it follows the bends and never ends up outside the rails.
      const me = spot(pl.s, pl.d, G.o2), rh = me.h;
      const c = this.cam || (this.cam = { rel: pl.rel, x: 0, y: 0, z: 0, fresh: true });
      c.rel += (pl.rel - c.rel) * Math.min(1, tune.camLag * dt);
      const back = tune.camDist + av * 0.025, up = 2.1 + av * 0.006;
      const cs = Math.max(0, pl.s - back * Math.cos(c.rel)), cd = clamp(pl.d - back * Math.sin(c.rel), -RAIL + 0.6, RAIL - 0.6);
      const cp = spot(cs, cd, G.o);
      const ty = Math.max(cp.y, me.y) + up;
      const fk = c.fresh ? 1 : Math.min(1, 14 * dt); c.fresh = false;
      c.x += (cp.x - c.x) * fk; c.z += (cp.z - c.z) * fk; c.y += (ty - c.y) * fk;
      const lh = rh + c.rel;
      c.lx = me.x + Math.cos(lh) * 8; c.lz = me.z + Math.sin(lh) * 8; c.ly = me.y + 1;
      c.fov = 60 + clamp(av / vmax, 0, 1) * 14;

      engine(pl.v, thr);
      const km = Math.floor(this.dist / 100) / 10;
      if (km !== this.kmShown) { this.kmShown = km; Arcade.setScore(km); }
    },
    // Bumping a car in the traffic. Both are pushed apart and you slow to its speed; nobody spins.
    hit(t) {
      const pl = this.pl, ds = t.s - pl.s, dd = t.d - pl.d;
      const ls = (t.len + 4.5) / 2, ld = (t.wid + 1.95) / 2;
      if (Math.abs(ds) >= ls || Math.abs(dd) >= ld) return;
      const ps = ls - Math.abs(ds), pd = ld - Math.abs(dd);
      let hard = 0;
      if (pd < ps * 0.7) {
        const side = Math.sign(dd) || 1;
        pl.d -= side * pd * 0.8; t.d += side * pd * 0.2;
        const into = pl.v * Math.sin(pl.rel) * side;
        if (into > 0) { pl.rel *= 0.3; pl.r *= 0.5; hard = into; }
        pl.v *= 0.995;
      } else if (ds > 0) {
        pl.s = t.s - ls;
        const gap = pl.v - t.v;
        if (gap > 0) { pl.v = t.v - gap * 0.15; t.v += gap * 0.3; hard = gap; }
      } else {
        t.s = pl.s - ls;
        const gap = t.v - pl.v;
        if (gap > 0) { t.v = pl.v - gap * 0.1; pl.v += gap * 0.3; hard = gap; }
      }
      if (hard > 1.5 && this.t - this.bumpAt > 0.3) {
        this.bumpAt = this.t; this.shake = Math.min(1, hard / 12);
        sfx.tone(140, 0.14, 'square', 0.06, 60);
      }
    },

    /* ---------- Drawing ---------- */
    draw() {
      if (!G && T && !failed) build();
      if (!G) {
        ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = C.ink; ctx.font = font(12); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(failed ? "3D DIDN'T LOAD" : 'LOADING ROAD...', W / 2, H / 2);
        return;
      }
      const pl = this.pl;
      chunks(pl.s);
      const place = (o, s, d, h, lift) => {
        const p = spot(s, d, G.o2);
        o.g.position.set(p.x, p.y + (lift || 0), p.z);
        o.g.rotation.set(0, -h, Math.atan(p.slope));
      };
      const road = at(pl.s, G.o);
      place(G.player, pl.s, pl.d, road.h + pl.rel + pl.slip);
      G.player.body.rotation.set(pl.roll, 0, -pl.pitch);
      for (const w of G.player.wheels) w.rotation.z -= pl.v / 0.36 / 60;
      for (const t of this.traffic) {
        if (!t.o) {
          t.o = G.traffic.find((o) => o.free && o.kind === t.kind && o.col === t.col);
          if (t.o) { t.o.free = false; t.o.g.visible = true; } else { t.o = makeCar(t.col, t.kind); t.o.col = t.col; G.traffic.push(t.o); }
        }
        place(t.o, t.s, t.d, at(t.s, G.o).h + (LANES[t.lane] - t.d) * 0.05);
        for (const w of t.o.wheels) w.rotation.z -= t.v / 0.34 / 60;
      }

      // Camera, with a little shake after a bump.
      const c = this.cam;
      if (c) {
        const sh = this.shake * 0.25;
        G.cam.position.set(c.x + (Math.random() - 0.5) * sh, c.y + (Math.random() - 0.5) * sh, c.z + (Math.random() - 0.5) * sh);
        G.cam.lookAt(c.lx, c.ly, c.lz);
        if (Math.abs(G.cam.fov - c.fov) > 0.05) { G.cam.fov = c.fov; G.cam.updateProjectionMatrix(); }
        const cp = G.cam.position;
        G.sky.position.copy(cp); G.hills.position.set(cp.x, 0, cp.z);
        G.sunDisc.position.copy(cp).addScaledVector(G.sunDir, 1400); G.sunDisc.lookAt(cp);
        G.glow.position.copy(cp).addScaledVector(G.sunDir, 1300);
        for (const [s, x, y, z] of G.clouds) s.position.set(cp.x + x, y, cp.z + z);
        for (const [b, [x, z], y, ph] of G.balloons) b.position.set(cp.x + x, y + Math.sin(this.t * 0.4 + ph) * 3, cp.z + z);
        // The sea moves with you in whole wave lengths, so the waves don't slide along with the car.
        const step = 5000 / 260;
        G.sea.position.x = Math.round(c.x / step) * step; G.sea.position.z = Math.round(c.z / step) * step;
        G.seaBump.offset.set(this.t * 0.004, this.t * 0.0025);
        // The sun's shadows only cover the ground round your car.
        const car = G.player.g.position;
        G.sun.position.set(car.x + G.sunDir.x * 60, car.y + 30, car.z + G.sunDir.z * 60); G.sun.target.position.copy(car); G.sun.target.updateMatrixWorld();
        G.fill.position.set(cp.x, cp.y + 3, cp.z); G.fill.target.position.copy(car); G.fill.target.updateMatrixWorld();
      }

      // A phone that can't keep up (under about 38 frames a second for 3 seconds) gets a smaller picture.
      const now = performance.now(), fdt = Math.min(0.1, (now - (G.last || now)) / 1000); G.last = now;
      if (fdt > 0) { G.watch += fdt; G.lag = G.lag * 0.97 + fdt * 0.03; if (G.watch > 3 && G.lag > 1 / 38 && G.q > -1) { quality(G.q - 1); if (Arcade.gfx) Arcade.gfx.keep('coast', G.q); } }
      const cw = Math.round(Math.min(ctx.canvas.width, 1200) * (G.q >= 1 ? 1 : G.q === 0 ? 0.8 : 0.62)), ch = Math.round(cw * H / W);
      if (G.cw !== cw) { G.cw = cw; G.r.setSize(cw, ch, false); }
      G.r.render(G.scene, G.cam);
      ctx.drawImage(G.r.domElement, 0, 0, W, H);
      this.hud();
    },
    hud() {
      const pl = this.pl, kmh = Math.round(Math.abs(pl.v) * 3.6);
      const ui = (px) => 'italic 800 ' + px + 'px Archivo, "Arial Black", sans-serif';
      const text = (str, x, y, px, col, align) => {
        ctx.font = ui(px); ctx.textAlign = align || 'left';
        ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillText(str, x + 1.5, y + 1.5);
        ctx.fillStyle = col; ctx.fillText(str, x, y);
      };
      ctx.textBaseline = 'alphabetic';

      // Top left: the clock, in big red racing numbers, and the distance under it.
      const tm = Math.floor(this.t / 60), ts = this.t - tm * 60;
      text('TIME', 12, 20, 10, 'rgba(255,255,255,0.8)');
      text(tm + ':' + (ts < 10 ? '0' : '') + ts.toFixed(2), 10, 50, 30, '#ff3b3b');
      text((this.dist / 1000).toFixed(2) + ' KM', 12, 68, 11, '#ffffff');

      // Top middle: overtakes, with a star at 10, 25 and 50.
      const n = this.passed, pop = 1 + this.passFx * 0.25;
      ctx.save(); ctx.translate(W / 2, 20);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath(); ctx.moveTo(-46, -9); ctx.lineTo(50, -9); ctx.lineTo(46, 6); ctx.lineTo(-50, 6); ctx.closePath(); ctx.fill();
      ctx.font = ui(10); ctx.textAlign = 'center'; ctx.fillStyle = '#14161c'; ctx.fillText('OVERTAKES', 0, 2);
      ctx.restore();
      ctx.save(); ctx.translate(W / 2, 50); ctx.scale(pop, pop); text(String(n), 0, 0, 26, '#ffffff', 'center'); ctx.restore();
      for (let k = 0; k < 3; k++) {
        const x = W / 2 - 16 + k * 16, y = 62, on = n >= [10, 25, 50][k];
        ctx.fillStyle = on ? '#ffd34d' : 'rgba(255,255,255,0.35)';
        ctx.beginPath();
        for (let q = 0; q < 10; q++) { const r = q % 2 ? 2.6 : 6, a = -Math.PI / 2 + q * Math.PI / 5; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
        ctx.closePath(); ctx.fill();
      }

      // Bottom left: a round map of the road ahead, turned so you always drive up.
      const mx = 62, my = H - 66, mr = 50;
      ctx.save();
      ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fillStyle = 'rgba(12,14,20,0.6)'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.stroke();
      ctx.clip();
      const here = at(pl.s, G.o), cx0 = here.x, cz0 = here.z, h0 = here.h + pl.rel, ch = Math.cos(h0), sh = Math.sin(h0), k = 0.16;
      const toMap = (x, z) => { const dx = x - cx0, dz = z - cz0; return [mx + (-dx * sh + dz * ch) * k, my + 16 - (dx * ch + dz * sh) * k]; };
      ctx.beginPath();
      for (let ss = Math.max(0, pl.s - 120); ss < pl.s + 420; ss += 8) { const q = at(ss, G.o2); const [x, y] = toMap(q.x, q.z); if (ss === Math.max(0, pl.s - 120)) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 7; ctx.stroke();
      ctx.strokeStyle = '#ff8a3d'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#ffffff';
      for (const t of this.traffic) {
        if (Math.abs(t.s - pl.s) > 300) continue;
        const q = spot(t.s, t.d, G.o2), [x, y] = toMap(q.x, q.z);
        ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      }
      ctx.restore();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(mx, my + 8); ctx.lineTo(mx + 6, my + 22); ctx.lineTo(mx, my + 18); ctx.lineTo(mx - 6, my + 22); ctx.closePath(); ctx.fill();

      // Bottom right: the rev dial, with the gear in the middle and the speed under it.
      const [gi, frac] = gearOf(pl.v), rpm = Math.abs(pl.v) < 0.5 ? 0.9 : 1.6 + frac * 6;
      const dx = W - 68, dy = H - 66, dr = 54, a0 = Math.PI * 0.75, sweep = Math.PI * 1.5, ang = (r) => a0 + sweep * r / 8;
      ctx.save();
      ctx.beginPath(); ctx.arc(dx, dy, dr, 0, Math.PI * 2); ctx.fillStyle = 'rgba(12,14,20,0.6)'; ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.arc(dx, dy, dr - 6, a0, ang(7)); ctx.stroke();
      ctx.strokeStyle = '#ff3b3b'; ctx.beginPath(); ctx.arc(dx, dy, dr - 6, ang(7), ang(8)); ctx.stroke();
      ctx.strokeStyle = rpm > 7 ? '#ff3b3b' : '#ffffff'; ctx.beginPath(); ctx.arc(dx, dy, dr - 6, a0, ang(Math.min(8, rpm))); ctx.stroke();
      ctx.font = ui(9); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let r = 0; r <= 8; r++) {
        const a = ang(r);
        ctx.fillStyle = r >= 7 ? '#ff6b6b' : 'rgba(255,255,255,0.8)';
        ctx.fillText(String(r), dx + Math.cos(a) * (dr - 18), dy + Math.sin(a) * (dr - 18));
      }
      const na = ang(Math.min(8.2, rpm));
      ctx.strokeStyle = '#ff3b3b'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(dx + Math.cos(na) * 10, dy + Math.sin(na) * 10); ctx.lineTo(dx + Math.cos(na) * (dr - 8), dy + Math.sin(na) * (dr - 8)); ctx.stroke();
      ctx.textBaseline = 'alphabetic';
      text(Math.abs(pl.v) < 0.5 && !this.keys.u && !this.auto ? 'N' : pl.v < -0.3 ? 'R' : String(gi + 1), dx, dy + 10, 30, '#ffffff', 'center');
      text(String(kmh), dx, dy + 32, 15, '#ffffff', 'center');
      ctx.font = ui(7); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillText('KM/H', dx, dy + 42);
      ctx.restore();

      // Steering, as a thin bar at the bottom, so a phone player can see how far the finger turns the wheel.
      if (this.stick.base || Arcade.touch) {
        ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(W / 2 - 50, H - 8, 100, 3);
        ctx.fillStyle = '#ff8a3d'; ctx.fillRect(W / 2 + Math.min(0, pl.steer * 50), H - 8, Math.abs(pl.steer * 50), 3);
      }
      if (this.t < 5) {
        ctx.globalAlpha = Math.min(1, 5 - this.t);
        ctx.fillStyle = 'rgba(10,10,20,0.55)'; ctx.fillRect(30, 96, W - 60, 46);
        text(this.auto ? 'FINGER DOWN, SLIDE TO STEER' : 'ARROWS OR WASD TO DRIVE', W / 2, 115, 12, '#ffffff', 'center');
        text(this.auto ? 'SLIDE DOWN TO BRAKE' : 'TUNE: CHANGE THE FEEL', W / 2, 133, 12, '#ffffff', 'center');
        ctx.globalAlpha = 1;
      }
    },
  };

  Arcade.register('coast', coast);
})();
