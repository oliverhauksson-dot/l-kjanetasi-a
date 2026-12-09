/* Ultimate Drift: builds each map's 3D world from its data (maps.js): ground, roads and markings, walls, buildings,
   containers, hangars, trees, lamps, signs and far scenery. Loaded after gfx.js; gfx.setMap() calls UD.buildWorld. */
(() => {
  const UD = window.UD, { TAU, clamp, lerp, seeded } = UD.util;
  let X, G, W; // three.js, the gfx object, the world group

  const std = (o) => new X.MeshStandardMaterial(o);
  const lam = (c, o = {}) => new X.MeshLambertMaterial(Object.assign({ color: c }, o));
  const basic = (o) => new X.MeshBasicMaterial(o);
  const offset = (mat, k) => { mat.polygonOffset = true; mat.polygonOffsetFactor = -k; mat.polygonOffsetUnits = -2 * k; return mat; };
  const tex = (...a) => G.util.canvasTex(...a);
  const add = (geo, mat, x = 0, y = 0, z = 0, a = 0, shadow = true, parent = W) => { const m = new X.Mesh(geo, mat); m.position.set(x, z, y); m.rotation.y = -a; m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m; };
  function wet(mat) { mat.userData.dry = mat.roughness; mat.userData.col = mat.color.clone(); G.wetMats.push(mat); return mat; }
  function nightGlow(mat, base = 1) { mat.userData.base = base; G.nightMats.push(mat); return mat; }
  const glowSprite = (color, size, base = 1) => { const m = nightGlow(new X.SpriteMaterial({ map: G.tex.glow, color, transparent: true, depthWrite: false, blending: X.AdditiveBlending, toneMapped: false }), base); const s = new X.Sprite(m); s.scale.set(size, size, 1); return s; };

  // A flat strip along a road from side offset d0 to d1 (metres; + is the right side), lift above the road surface.
  function strip(sp, d0, d1, lift, mat, opt = {}) {
    const b = G.util.builder(), N = sp.N, last = sp.closed ? N : N - 1, vLen = opt.vLen || 8;
    const keep = opt.keep || (() => true);
    for (let i = 0; i < last; i++) {
      const a = sp.pts[i], c = sp.pts[(i + 1) % N];
      if (!keep(a, i)) continue;
      const P = (p, d, u) => [p.x + p.nx * d, (p.z || 0) + lift, p.y + p.ny * d, u, p.s / vLen];
      const sEnd = (i + 1 === N) ? sp.len : c.s;
      const A0 = P(a, d0, 0), A1 = P(a, d1, opt.u || 1), C0 = P(c, d0, 0), C1 = P(c, d1, opt.u || 1);
      C0[4] = C1[4] = sEnd / vLen;
      b.quad(A0, A1, C1, C0);
    }
    const geo = b.geo(); geo.computeVertexNormals();
    const m = new X.Mesh(geo, mat); m.receiveShadow = true; W.add(m); return m;
  }
  // A flat rectangle on the ground (rotated by a), with a texture repeating every rep metres.
  function patch(x, y, w, d, a, z, mat, rep = 8) {
    const geo = new X.PlaneGeometry(w, d); geo.rotateX(-Math.PI / 2);
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / rep, uv.getY(i) * d / rep);
    const m = new X.Mesh(geo, mat); m.position.set(x, z, y); m.rotation.y = -a; m.receiveShadow = true; W.add(m); return m;
  }
  function groundPlane(map, mat, rep, z = -0.02, size = 3000) {
    const b = map.box, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    return patch(cx, cy, size, size, 0, z, mat, rep);
  }
  // Far scenery: a ring of mountains (not fogged, tinted to the sky each time it changes).
  function mountains(cx, cy, R, n, hmin, hmax, seed, col = '#4a5a6a') {
    const r = seeded(seed), mat = lam(col, { fog: false, flatShading: true });
    G.farMats.push(mat);
    const geo = new X.ConeGeometry(1, 1, 7, 1); geo.translate(0, 0.5, 0);
    const list = [];
    for (let i = 0; i < n; i++) { const a = i / n * TAU + r() * 0.2, d = R * (0.85 + r() * 0.3), h = hmin + r() * (hmax - hmin); list.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, z: -20, sx: h * (1.4 + r()), sy: h, sz: h * (1.4 + r()), a: r() * TAU }); }
    G.util.instances(geo, mat, list, false);
  }
  // Trees: a trunk and a dark cone (cedar) or a round crown.
  function trees(list, kind = 'mix') {
    if (!list.length) return;
    const trunk = new X.CylinderGeometry(0.18, 0.28, 1, 6); trunk.translate(0, 0.5, 0);
    const cone = new X.ConeGeometry(1, 1, 7); cone.translate(0, 0.5, 0);
    const ball = new X.IcosahedronGeometry(1, 1);
    const tm = lam('#4a3626'), cm = lam('#2c5a2e', { flatShading: true }), bm = lam('#3f7a35', { flatShading: true });
    G.util.instances(trunk, tm, list.map((t) => ({ x: t.x, y: t.y, z: t.z || 0, sx: 1, sy: t.h * 0.45, sz: 1 })), true);
    const cones = [], balls = [], r = seeded(list.length);
    list.forEach((t) => {
      const c = kind === 'cedar' || (kind === 'mix' && r() < 0.5);
      const shade = new X.Color(c ? '#2c5a2e' : '#3f7a35').multiplyScalar(0.8 + r() * 0.4);
      if (c) cones.push({ x: t.x, y: t.y, z: (t.z || 0) + t.h * 0.25, sx: t.h * 0.24, sy: t.h * 0.85, sz: t.h * 0.24, color: shade });
      else balls.push({ x: t.x, y: t.y, z: (t.z || 0) + t.h * 0.62, sx: t.h * 0.3, sy: t.h * 0.33, sz: t.h * 0.3, a: r() * TAU, color: shade });
    });
    G.util.instances(cone, cm, cones, true); G.util.instances(ball, bm, balls, true);
  }
  // Street lamps and flood lights: a pole, a head, and at night a glow and a pool of light on the ground.
  function lamps(list, style = 'street') {
    if (!list.length) return;
    const pole = new X.CylinderGeometry(0.09, 0.12, 1, 6); pole.translate(0, 0.5, 0);
    const pm = std({ color: '#3a3d44', roughness: 0.6, metalness: 0.5 });
    const headM = nightGlow(std({ color: '#cfd3da', emissive: style === 'tube' ? '#e8f4ff' : '#ffd9a0', emissiveIntensity: 1 }), 2.2);
    const H = style === 'mast' ? 22 : style === 'flood' ? 16 : style === 'edge' ? 0.35 : style === 'tube' ? 0 : 7.5;
    if (style !== 'tube') G.util.instances(pole, pm, list.map((l) => ({ x: l.x, y: l.y, z: l.z || 0, sx: style === 'mast' ? 2.2 : 1, sz: style === 'mast' ? 2.2 : 1, sy: H })), true);
    const head = style === 'tube' ? new X.BoxGeometry(2.4, 0.08, 0.25) : style === 'edge' ? new X.SphereGeometry(0.12, 6, 4) : new X.BoxGeometry(style === 'street' ? 0.9 : 2.2, 0.25, style === 'street' ? 0.4 : 1.2);
    G.util.instances(head, headM, list.map((l) => ({ x: l.x + (style === 'street' ? Math.cos(l.a || 0) * 1.6 : 0), y: l.y + (style === 'street' ? Math.sin(l.a || 0) * 1.6 : 0), z: (l.z || 0) + H + (style === 'tube' ? 2.88 : 0), a: l.a || 0 })), false);
    // Glows and pools.
    const col = style === 'tube' ? '#dff0ff' : style === 'edge' ? '#ffd27a' : '#ffc97a';
    const poolM = nightGlow(offset(basic({ map: G.tex.pool, color: col, transparent: true, depthWrite: false, blending: X.AdditiveBlending, opacity: 0.5 }), 3), style === 'tube' ? 0.35 : style === 'edge' ? 0 : 0.55);
    const pool = new X.PlaneGeometry(1, 1); pool.rotateX(-Math.PI / 2);
    const sz = style === 'mast' ? 46 : style === 'flood' ? 34 : style === 'tube' ? 14 : 15;
    if (style !== 'edge') G.util.instances(pool, poolM, list.map((l) => ({ x: l.x + (style === 'street' ? Math.cos(l.a || 0) * 3 : 0), y: l.y + (style === 'street' ? Math.sin(l.a || 0) * 3 : 0), z: (l.z || 0) + 0.06, s: sz })), false).renderOrder = 2;
    const gm = nightGlow(new X.SpriteMaterial({ map: G.tex.glow, color: col, transparent: true, depthWrite: false, blending: X.AdditiveBlending, toneMapped: false }), 1);
    const gsz = style === 'edge' ? 1.4 : style === 'tube' ? 3 : style === 'mast' ? 7 : 3.2;
    // Sprites can't be instanced; for many small lights use points instead.
    const pts = new Float32Array(list.length * 3);
    list.forEach((l, i) => pts.set([l.x + (style === 'street' ? Math.cos(l.a || 0) * 1.6 : 0), (l.z || 0) + H + (style === 'tube' ? 2.8 : -0.15), l.y + (style === 'street' ? Math.sin(l.a || 0) * 1.6 : 0)], i * 3));
    const pg = new X.BufferGeometry(); pg.setAttribute('position', new X.BufferAttribute(pts, 3));
    const pmat = nightGlow(new X.PointsMaterial({ map: G.tex.glow, color: col, size: gsz, sizeAttenuation: true, transparent: true, depthWrite: false, blending: X.AdditiveBlending, toneMapped: false }), 1);
    const P = new X.Points(pg, pmat); P.frustumCulled = false; W.add(P);
    gm.dispose();
  }
  // Painted text on a board (signs, ads).
  function board(text, w, h, bg, fg, font = 'bold 40px sans-serif') {
    return tex(256, Math.round(256 * h / w), (g, cw, ch) => { g.fillStyle = bg; g.fillRect(0, 0, cw, ch); g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, cw / 2, ch / 2 + 2); });
  }

  /* ---------- Walls ---------- */
  function walls(map) {
    const tyres = [], railSegs = [], posts = [], concrete = [], fences = [];
    for (const s of map.segs) {
      const k = s[4], L = Math.hypot(s[2] - s[0], s[3] - s[1]); if (L < 0.01) continue;
      if (k === 'tyre') { const n = Math.max(1, Math.round(L / 0.72)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; for (let lvl = 0; lvl < 2; lvl++) tyres.push({ x: s[0] + (s[2] - s[0]) * t, y: s[1] + (s[3] - s[1]) * t, z: lvl * 0.3, alt: (i + lvl) % 2 }); } }
      else if (k === 'rail') { railSegs.push(s); const n = Math.max(1, Math.round(L / 4)); for (let i = 0; i < n; i++) { const t = i / n; posts.push({ x: s[0] + (s[2] - s[0]) * t, y: s[1] + (s[3] - s[1]) * t, z: (s.z0 || 0) + ((s.z1 || 0) - (s.z0 || 0)) * t }); } }
      else if (k === 'concrete' || k === 'wall' || k === 'pits' || k === 'stand') concrete.push(s);
      else if (k === 'fence' || k === 'quay' || k === 'building') fences.push(s);
    }
    if (tyres.length) {
      const g = new X.CylinderGeometry(0.36, 0.36, 0.3, 10); g.translate(0, 0.15, 0);
      const ma = std({ map: G.tex.tyreBand, roughness: 0.9 }), mb = std({ color: '#151518', roughness: 0.9 });
      G.util.instances(g, ma, tyres.filter((t) => t.alt), true); G.util.instances(g, mb, tyres.filter((t) => !t.alt), true);
    }
    if (railSegs.length) { // The W-beam: a band between 0.45 and 0.8 m, both faces.
      const b = G.util.builder();
      for (const s of railSegs) {
        const z0 = s.z0 || 0, z1 = s.z1 || 0, L = Math.hypot(s[2] - s[0], s[3] - s[1]);
        b.quad([s[0], z0 + 0.42, s[1], 0, 0], [s[2], z1 + 0.42, s[3], L / 4, 0], [s[2], z1 + 0.8, s[3], L / 4, 1], [s[0], z0 + 0.8, s[1], 0, 1]);
      }
      const m = new X.Mesh(b.geo(), std({ map: G.tex.rail, roughness: 0.35, metalness: 0.6, side: X.DoubleSide })); m.castShadow = true; m.receiveShadow = true; W.add(m);
      const pg = new X.BoxGeometry(0.12, 0.85, 0.12); pg.translate(0, 0.42, 0);
      G.util.instances(pg, std({ color: '#7d838b', roughness: 0.5, metalness: 0.5 }), posts, true);
    }
    if (concrete.length) {
      const b = G.util.builder();
      for (const s of concrete) {
        const h = s[5] || 1.2, L = Math.hypot(s[2] - s[0], s[3] - s[1]), z = s.z0 || 0;
        b.quad([s[0], z, s[1], 0, 0], [s[2], z, s[3], L / 4, 0], [s[2], z + h, s[3], L / 4, h / 4], [s[0], z + h, s[1], 0, h / 4]);
      }
      const m = new X.Mesh(b.geo(), std({ map: G.tex.concrete, roughness: 0.85, side: X.DoubleSide })); m.castShadow = true; m.receiveShadow = true; W.add(m);
    }
    return fences;
  }
  function fenceLine(segs, h = 2.2) {
    const b = G.util.builder(), posts = [];
    for (const s of segs) {
      const L = Math.hypot(s[2] - s[0], s[3] - s[1]);
      b.quad([s[0], 0, s[1], 0, 0], [s[2], 0, s[3], L / 2, 0], [s[2], h, s[3], L / 2, h / 2], [s[0], h, s[1], 0, h / 2]);
      for (let t = 0; t < L; t += 3) posts.push({ x: s[0] + (s[2] - s[0]) * t / L, y: s[1] + (s[3] - s[1]) * t / L });
    }
    const mesh = tex(64, 64, (g) => { g.clearRect(0, 0, 64, 64); g.strokeStyle = 'rgba(190,196,204,0.8)'; g.lineWidth = 2; for (let i = -64; i < 128; i += 12) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); } }, true);
    W.add(new X.Mesh(b.geo(), std({ map: mesh, transparent: true, alphaTest: 0.3, side: X.DoubleSide, roughness: 0.6, metalness: 0.4 })));
    const pg = new X.CylinderGeometry(0.05, 0.05, h, 5); pg.translate(0, h / 2, 0);
    G.util.instances(pg, std({ color: '#8a9098', metalness: 0.6, roughness: 0.4 }), posts, false);
  }

  /* ---------- Road surfaces and markings ---------- */
  function roadMats() {
    return {
      road: wet(std({ map: G.tex.asphalt, roughness: 0.92, color: '#ffffff' })),
      conc: wet(std({ map: G.tex.concrete, roughness: 0.9, color: '#ffffff' })),
      white: wet(offset(std({ color: '#e9e9e4', roughness: 0.7 }), 2)),
      yellow: wet(offset(std({ color: '#e8b828', roughness: 0.7 }), 2)),
      kerb: offset(std({ map: G.tex.kerb, roughness: 0.6 }), 2),
    };
  }
  function roadWithLines(rd, M, o = {}) {
    const sp = rd.sp, w = rd.w;
    strip(sp, -w, w, 0.02, M.road);
    strip(sp, -w + 0.25, -w + 0.45, 0.03, M.white); strip(sp, w - 0.45, w - 0.25, 0.03, M.white);
    if (o.center) strip(sp, -0.08, 0.08, 0.03, o.center === 'y' ? M.yellow : M.white, { keep: (p) => o.solid || Math.floor(p.s / 6) % 2 === 0 });
    if (rd.kerbs) for (const sd of [-1, 1]) strip(sp, sd < 0 ? -w - 0.6 : w, sd < 0 ? -w : w + 0.6, 0.04, M.kerb, { vLen: 4, keep: (p) => Math.abs(p.k) > 1 / 110 && Math.sign(p.k) !== sd ? true : Math.abs(p.k) > 1 / 110 });
  }

  /* ---------- Car-like boxes (parked cars, traffic) ---------- */
  function parkedCars(list) {
    if (!list.length) return;
    const PAL = ['#c9ccd2', '#1c1d22', '#8e1a22', '#264a8a', '#e6e2d8', '#4d5560', '#2f5d3a', '#b88a2a'];
    const body = new X.BoxGeometry(4.3, 0.75, 1.75); body.translate(0, 0.62, 0);
    const cab = new X.BoxGeometry(2.2, 0.55, 1.5); cab.translate(-0.25, 1.25, 0);
    const wh = new X.CylinderGeometry(0.32, 0.32, 1.8, 10); wh.rotateX(Math.PI / 2); wh.translate(0, 0.32, 0);
    const bm = std({ roughness: 0.35, metalness: 0.3 }), gm = std({ color: '#141922', roughness: 0.15, metalness: 0.5 }), tm = std({ color: '#111', roughness: 0.9 });
    const L = list.map((c) => ({ x: c.x, y: c.y, a: c.a, color: PAL[c.tint % 8] }));
    G.util.instances(body, bm, L, true); G.util.instances(cab, gm, L, true);
    G.util.instances(wh, tm, list.flatMap((c) => [1.35, -1.35].map((k) => ({ x: c.x + Math.cos(c.a) * k, y: c.y + Math.sin(c.a) * k, a: c.a }))), false);
  }

  /* ---------- Each map ---------- */
  const BUILD = {};
  BUILD.circuit = (map, M) => {
    groundPlane(map, lam('#ffffff', { map: G.tex.grass }), 10);
    const rd = map.roads[0]; roadWithLines(rd, M);
    // Run-off: a gravel strip between the grass and the tyre wall.
    const grav = wet(std({ map: G.tex.dirt, roughness: 1, color: '#c9b79a' }));
    strip(rd.sp, rd.w + 3, rd.w + 6, 0.01, grav); strip(rd.sp, -rd.w - 6, -rd.w - 3, 0.01, grav);
    map.areas.forEach((a) => patch(a.x, a.y, a.w, a.d, a.a || 0, 0.015, M.conc, 8));
    fenceLine(walls(map));
    // Start line, grid boxes and the gantry over it.
    const st = map.start, sp = rd.sp, p0 = sp.pts[0];
    const chk = tex(64, 16, (g) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4'; g.fillRect(i * 4, j * 4, 4, 4); } });
    const sl = patch(p0.x, p0.y, 1.4, rd.w * 2, st.h, 0.035, offset(std({ map: chk, roughness: 0.6 }), 3), 100); sl.material.map.repeat.set(1, 1);
    sl.geometry.attributes.uv.array.set([0, 1, 1, 1, 0, 0, 1, 0]);
    const gm = std({ color: '#25272d', roughness: 0.5, metalness: 0.6 });
    for (const sd of [-1, 1]) add(new X.BoxGeometry(0.5, 7, 0.5), gm, p0.x + p0.nx * sd * (rd.w + 1.5), p0.y + p0.ny * sd * (rd.w + 1.5), 3.5);
    const beam = add(new X.BoxGeometry(1.2, 1.6, rd.w * 2 + 4), std({ map: board('ULTIMATE DRIFT', 800, 100, '#0d0e12', '#ff2a4a', 'bold 22px sans-serif') }), p0.x, p0.y, 7.4, st.h);
    beam.castShadow = true;
    // Pits building and grandstand.
    map.boxes.forEach((b) => {
      if (b.kind === 'pits') { add(new X.BoxGeometry(b.w, b.h, b.d), std({ color: '#d8d9dc', roughness: 0.7 }), b.x, b.y, b.h / 2, b.a); add(new X.BoxGeometry(b.w + 2, 0.3, b.d + 3), std({ color: '#c41e30', roughness: 0.6 }), b.x, b.y - 1, b.h + 0.15, b.a); for (let i = 0; i < 8; i++) add(new X.BoxGeometry(10, 4, 0.2), std({ color: '#2a2c33', roughness: 0.5 }), b.x - b.w / 2 + 8 + i * 14.5, b.y - b.d / 2 - 0.05, 2, b.a, false); }
      if (b.kind === 'stand') {
        const crowd = tex(256, 64, (g, w, h) => { g.fillStyle = '#3a3d46'; g.fillRect(0, 0, w, h); const r = seeded(8); for (let i = 0; i < 900; i++) { g.fillStyle = ['#e33', '#fff', '#36c', '#fc3', '#222', '#e8c'][Math.floor(r() * 6)]; g.fillRect(r() * w, r() * h, 2, 3); } }, true);
        const cm = std({ map: crowd, roughness: 0.9 }), sm = std({ color: '#9aa0a8', roughness: 0.8 });
        for (let k = 0; k < 6; k++) add(new X.BoxGeometry(b.w, 1.2 + k * 1.3, 2.2), k % 2 ? cm : sm, b.x, b.y - b.d / 2 + k * 2.2, (1.2 + k * 1.3) / 2, b.a);
        add(new X.BoxGeometry(b.w + 2, 0.3, b.d + 2), std({ color: '#e9e9ea', roughness: 0.5 }), b.x, b.y, 10, b.a);
      }
    });
    // Ad boards along the walls, chevrons before corners, clipping zone markers.
    const ADS = [['ZENKAI TYRES', '#ffcc00', '#111'], ['REDLINE OIL', '#d4141e', '#fff'], ['JURTU.COM', '#17171c', '#ff2a4a'], ['APEX BRAKES', '#0f3d8a', '#fff'], ['KAZE WHEELS', '#f4f4f4', '#111']];
    const adM = ADS.map(([t, bg, fg]) => std({ map: board(t, 400, 60, bg, fg, 'bold 26px sans-serif'), roughness: 0.6 }));
    for (let i = 0, k = 0; i < sp.N; i += 70, k++) {
      const p = sp.pts[i], sd = k % 2 ? 1 : -1;
      if (Math.abs(p.k) > 1 / 200) continue;
      add(new X.BoxGeometry(6, 1, 0.12), adM[k % ADS.length], p.x + p.nx * sd * (rd.w + 7.6), p.y + p.ny * sd * (rd.w + 7.6), 0.9, Math.atan2(p.ty, p.tx), false);
    }
    const chevT = tex(128, 64, (g, w, h) => { g.fillStyle = '#111'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffcc00'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(14 + i * 38, 8); g.lineTo(40 + i * 38, 32); g.lineTo(14 + i * 38, 56); g.lineTo(26 + i * 38, 56); g.lineTo(52 + i * 38, 32); g.lineTo(26 + i * 38, 8); g.fill(); } });
    const chevM = std({ map: chevT, roughness: 0.6 }), chevMr = chevM.clone(); chevMr.map = chevT.clone(); chevMr.map.repeat.x = -1; chevMr.map.wrapS = X.RepeatWrapping; chevMr.map.needsUpdate = true;
    map.decor.filter((d) => d.kind === 'chevron').forEach((d) => add(new X.BoxGeometry(2.4, 1.2, 0.1), d.side > 0 ? chevM : chevMr, d.x, d.y, 1.4, d.a + Math.PI / 2, false));
    const zoneIn = offset(basic({ color: '#ffd23a', transparent: true, opacity: 0.45, depthWrite: false }), 3), zoneOut = offset(basic({ color: '#2ee6ff', transparent: true, opacity: 0.35, depthWrite: false }), 3);
    const ring = new X.RingGeometry(0.8, 1, 32); ring.rotateX(-Math.PI / 2);
    map.zones.forEach((z) => {
      const m = new X.Mesh(ring, z.kind === 'in' ? zoneIn : zoneOut); m.position.set(z.x, 0.05, z.y); m.scale.setScalar(z.r); W.add(m);
      const p = sp.pts[z.i], sd = Math.sign((z.x - p.x) * p.nx + (z.y - p.y) * p.ny) || 1;
      const pole = add(new X.CylinderGeometry(0.12, 0.12, 2.4, 8), std({ color: z.kind === 'in' ? '#ffd23a' : '#2ee6ff', emissive: z.kind === 'in' ? '#ffb000' : '#00c8ff', emissiveIntensity: 0.6 }), p.x + p.nx * sd * (rd.w + 1.6), p.y + p.ny * sd * (rd.w + 1.6), 1.2);
      pole.castShadow = true;
    });
    lamps(map.lights, 'flood');
    trees(map.posts.filter((p) => p.kind === 'tree').map((t) => ({ x: t.x, y: t.y, h: t.h || 9 })), 'mix');
    // More trees further out, and hills far away.
    const r = seeded(3), extra = [];
    for (let i = 0; i < 260; i++) { const a = r() * TAU, d = 380 + r() * 300, x = 280 + Math.cos(a) * d, y = 300 + Math.sin(a) * d; extra.push({ x, y, h: 8 + r() * 8 }); }
    trees(extra, 'mix');
    mountains(280, 300, 1100, 26, 120, 300, 11);
  };

  BUILD.garage = (map, M) => {
    const b = map.bounds, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, w = b.x1 - b.x0, d = b.y1 - b.y0;
    const floor = wet(std({ map: G.tex.concrete, roughness: 0.55, color: '#b4b6b8' }));
    patch(cx, cy, w, d, 0, 0, floor, 6);
    patch(cx, cy, w + 40, d + 40, 0, -0.05, lam('#2a2a2c'), 10);
    const ceil = patch(cx, cy, w, d, 0, 3.1, new X.MeshBasicMaterial({ color: '#5b5e64', side: X.DoubleSide, map: G.tex.concrete }), 8); ceil.rotation.x = Math.PI; ceil.castShadow = false;
    // Outer walls: tall concrete with a painted band.
    const wallM = std({ map: G.tex.concrete, roughness: 0.9, color: '#9a9c9e' }), band = std({ color: '#2f6fd6', roughness: 0.6 });
    [[cx, b.y0, w, 0], [cx, b.y1, w, 0], [b.x0, cy, d, Math.PI / 2], [b.x1, cy, d, Math.PI / 2]].forEach(([x, y, L, a]) => { add(new X.BoxGeometry(L, 3.1, 0.4), wallM, x, y, 1.55, a, false); add(new X.BoxGeometry(L, 0.5, 0.42), band, x, y, 0.9, a, false); });
    // Pillars with yellow and black bands at the bottom.
    const stripe = tex(64, 64, (g) => { for (let i = -4; i < 8; i++) { g.fillStyle = i % 2 ? '#111' : '#f2c230'; g.beginPath(); g.moveTo(i * 12, 64); g.lineTo(i * 12 + 12, 64); g.lineTo(i * 12 + 24, 0); g.lineTo(i * 12 + 12, 0); g.fill(); } }, true);
    const pill = map.posts.filter((p) => p.kind === 'pillar');
    const pg = new X.BoxGeometry(1, 3.1, 1); pg.translate(0, 1.55, 0);
    G.util.instances(pg, std({ color: '#a7a9ab', roughness: 0.85 }), pill, true);
    const sg = new X.BoxGeometry(1.04, 1, 1.04); sg.translate(0, 0.5, 0);
    G.util.instances(sg, std({ map: stripe, roughness: 0.7 }), pill, false);
    // Bay lines and lane arrows.
    const lineM = M.white, yel = M.yellow;
    for (const y of [34, 58, 82]) {
      for (let x = 16; x <= b.x1 - 16; x += 15.8) for (const sd of [-1, 1]) patch(x + 7.9, y + sd * 3.2, 0.12, 5.2, 0, 0.02, lineM, 1);
      for (const sd of [-1, 1]) patch(cx, y + sd * 6, w - 24, 0.15, 0, 0.02, yel, 1);
    }
    for (const y of [3.2, d - 3.2]) for (let x = 10; x < b.x1 - 10; x += 3) patch(x, y, 0.1, 4.6, 0, 0.02, lineM, 1);
    parkedCars(map.boxes.filter((o) => o.kind === 'car').map((o) => ({ x: o.x, y: o.y, a: (o.a || 0) + Math.PI / 2, tint: o.tint })));
    lamps(map.lights, 'tube');
    // The ramp up at the end, closed with a barrier.
    const rp = map.decor.find((o) => o.kind === 'ramp');
    const ramp = add(new X.BoxGeometry(14, 0.3, 10), floor, rp.x - 4, rp.y, 1.2, 0); ramp.rotation.z = 0.22;
    add(new X.BoxGeometry(0.3, 1, 10), std({ map: stripe, roughness: 0.6 }), rp.x - 12, rp.y, 0.5, 0);
    const exitT = board('EXIT CLOSED', 256, 64, '#0a7a3a', '#ffffff', 'bold 30px sans-serif');
    add(new X.BoxGeometry(0.1, 0.7, 2.8), nightGlow(std({ map: exitT, emissive: '#ffffff', emissiveMap: exitT, emissiveIntensity: 1 }), 0.8), rp.x - 12.6, rp.y, 2.4, 0, false);
    const lvl = board('B2', 128, 128, '#2f6fd6', '#ffffff', 'bold 80px sans-serif');
    for (const x of [30, 95, 160]) add(new X.BoxGeometry(1.6, 1.6, 0.06), std({ map: lvl, roughness: 0.6 }), x, 1, 2.1, 0, false);
  };

  BUILD.docks = (map, M) => {
    const b = map.bounds;
    patch((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, b.x1 - b.x0, b.y1 - b.y0, 0, 0, M.conc, 10);
    patch((b.x0 + b.x1) / 2, b.y0 - 300, 2000, 600, 0, -0.03, lam('#5b5d58', { map: G.tex.concrete }), 12);
    // Water past the quay.
    const water = std({ color: '#163447', roughness: 0.12, metalness: 0.5 });
    patch((b.x0 + b.x1) / 2, b.y1 + 600, 3000, 1200, 0, -2.2, water, 50);
    add(new X.BoxGeometry(b.x1 - b.x0, 2.4, 1.4), std({ map: G.tex.concrete, color: '#9a9a96' }), (b.x0 + b.x1) / 2, b.y1 + 0.7, -1.1, 0, false);
    add(new X.BoxGeometry(b.x1 - b.x0, 0.25, 0.5), std({ color: '#e7c21e', roughness: 0.6 }), (b.x0 + b.x1) / 2, b.y1 - 0.3, 0.12, 0, false);
    // Side fences and the road markings of the yard.
    fenceLine(map.segs.filter((s) => s[4] === 'quay' && !(Math.abs(s[1] - b.y1) < 1 && Math.abs(s[3] - b.y1) < 1)), 2.6);
    for (let y = 60; y <= 262; y += 202) patch(210, y, 390, 0.3, 0, 0.02, M.yellow, 1);
    // Warehouses: corrugated walls and a roof.
    const corr = (col) => tex(128, 128, (g, w, h) => { g.fillStyle = col; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 8) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x, 0, 3, h); g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(x + 4, 0, 2, h); } }, true);
    const whT = corr('#7c8a96');
    map.boxes.filter((o) => o.kind === 'warehouse').forEach((o, i) => {
      const geo = new X.BoxGeometry(o.w, o.h, o.d), uv = geo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * o.w / 8, uv.getY(k) * o.h / 8);
      add(geo, std({ map: whT, roughness: 0.6, metalness: 0.4, color: ['#ffffff', '#d8c8b0', '#b8d0d8'][i % 3] }), o.x, o.y, o.h / 2);
      add(new X.BoxGeometry(o.w + 1, 0.6, o.d + 1), std({ color: '#545b63', roughness: 0.7 }), o.x, o.y, o.h + 0.3);
      for (let k = -1; k <= 1; k++) add(new X.BoxGeometry(9, 7, 0.2), std({ color: '#3b4148', roughness: 0.6, metalness: 0.4 }), o.x + k * 25, o.y + o.d / 2 + 0.1, 3.5, 0, false);
      const sign = board(['PORT 1', 'PORT 2', 'PORT 3'][i], 512, 96, '#0d2b44', '#ffffff', 'bold 54px sans-serif');
      add(new X.BoxGeometry(20, 3.6, 0.2), std({ map: sign, roughness: 0.6 }), o.x, o.y + o.d / 2 + 0.2, o.h - 2.4, 0, false);
    });
    // Containers: one instance per container, stacked.
    const ct = tex(128, 64, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 6) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x, 0, 2, h); } g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 3; g.strokeRect(1, 1, w - 2, h - 2); }, true);
    const CPAL = ['#b8322a', '#1f5f9e', '#d68a1c', '#2b7a4b', '#8a8f96', '#5a2e7a'];
    const cl = [];
    map.boxes.filter((o) => o.kind === 'container').forEach((o) => { for (let k = 0; k < o.stack; k++) cl.push({ x: o.x, y: o.y, z: k * 2.6 + 1.3, sx: o.w, sy: 2.58, sz: o.d, color: CPAL[(o.tint + k * 2) % 6] }); });
    G.util.instances(new X.BoxGeometry(1, 1, 1), std({ map: ct, roughness: 0.55, metalness: 0.3 }), cl, true);
    // Gantry cranes.
    const cm = std({ color: '#d6481c', roughness: 0.6, metalness: 0.3 });
    map.decor.filter((o) => o.kind === 'crane').forEach((o) => {
      for (const [dx, dy] of [[-9, -14], [9, -14], [-9, 6], [9, 6]]) add(new X.BoxGeometry(1.4, 34, 1.4), cm, o.x + dx, o.y + 4 + dy, 17);
      for (const dx of [-9, 9]) add(new X.BoxGeometry(1.6, 2, 70), cm, o.x + dx, o.y + 16, 34);
      add(new X.BoxGeometry(20, 2, 2), cm, o.x, o.y - 10, 34); add(new X.BoxGeometry(20, 2, 2), cm, o.x, o.y + 10, 34);
      add(new X.BoxGeometry(6, 4, 5), std({ color: '#e8e4dc' }), o.x, o.y + 12, 31);
      const tip = glowSprite('#ff3030', 2.5, 1); tip.position.set(o.x, 36, o.y + 50); W.add(tip);
    });
    // Ships out on the water.
    const ship = std({ color: '#2d3640', roughness: 0.7 });
    [[-200, 520, 220], [520, 700, 260], [180, 1100, 300]].forEach(([x, y, L]) => { add(new X.BoxGeometry(L, 14, 34), ship, x, y, 2, 0.1, false); add(new X.BoxGeometry(30, 18, 26), std({ color: '#e7e3dc' }), x - L / 2 + 25, y, 18, 0.1, false); });
    map.posts.filter((p) => p.kind === 'bollard').forEach((p) => add(new X.CylinderGeometry(0.3, 0.38, 0.7, 10), std({ color: '#222', roughness: 0.5 }), p.x, p.y, 0.35));
    lamps(map.lights, 'mast');
    mountains(210, 150, 1300, 20, 80, 220, 23, '#3d4c5a');
    // The city skyline behind the warehouses.
    const r = seeded(9), sky = [];
    for (let i = 0; i < 60; i++) sky.push({ x: -300 + r() * 1000, y: -160 - r() * 300, z: 0, sx: 20 + r() * 30, sy: 30 + r() * 110, sz: 20 + r() * 30 });
    const winT = windowsTex(3);
    const sg = new X.BoxGeometry(1, 1, 1); sg.translate(0, 0.5, 0);
    G.util.instances(sg, nightGlow(std({ color: '#5a6470', map: winT, emissive: '#ffffff', emissiveMap: winT, emissiveIntensity: 0.8, roughness: 0.8 }), 0.9), sky, false);
  };

  BUILD.airfield = (map, M) => {
    groundPlane(map, lam('#ffffff', { map: G.tex.grass, color: '#c8d0a8' }), 12);
    const runT = tex(512, 64, (g, w, h) => { g.drawImage(G.tex.asphalt.image, 0, 0, w, h); g.fillStyle = '#e9e9e4'; for (let x = 0; x < w; x += 64) g.fillRect(x + 8, h / 2 - 2, 36, 4); g.fillRect(0, 2, w, 2); g.fillRect(0, h - 4, w, 2); }, true);
    map.areas.forEach((a, i) => {
      if (a.surface === 'runway') { const m = patch(a.x, a.y, a.w, a.d, 0, 0.01, wet(std({ map: runT, roughness: 0.9 })), 1); const uv = m.geometry.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * a.w / 80, uv.getY(k)); }
      else patch(a.x, a.y, a.w, a.d, a.a || 0, 0.012 + i * 0.001, a.surface === 'concrete' ? M.conc : M.road, 8);
    });
    // Runway ends: threshold stripes and numbers.
    for (const sd of [-1, 1]) {
      for (let k = -4; k <= 4; k++) if (k) patch(sd * 470, k * 4.2, 24, 2, 0, 0.03, M.white, 1);
      const n = board(sd < 0 ? '09' : '27', 128, 128, 'rgba(0,0,0,0)', '#e9e9e4', 'bold 100px sans-serif');
      const p = patch(sd * 440, 0, 18, 18, sd < 0 ? -Math.PI / 2 : Math.PI / 2, 0.03, offset(basic({ map: n, transparent: true }), 3), 18);
      p.geometry.attributes.uv.array.set([0, 1, 1, 1, 0, 0, 1, 0]);
    }
    patch(0, -110, 1000, 0.3, 0, 0.03, M.yellow, 1);
    fenceLine(map.segs.filter((s) => s[4] === 'fence'), 2.4);
    // Hangars: an arched roof over a box; the middle one is open at the front.
    const hm = std({ color: '#8d969f', roughness: 0.55, metalness: 0.45 }), endM = std({ color: '#6f7780', roughness: 0.6, metalness: 0.3, side: X.DoubleSide });
    map.boxes.filter((o) => o.kind === 'hangar').forEach((o) => {
      const arch = new X.CylinderGeometry(o.w / 2, o.w / 2, o.d, 24, 1, true, -Math.PI / 2, Math.PI); arch.rotateX(Math.PI / 2);
      const m = add(arch, new X.MeshStandardMaterial({ color: '#8d969f', roughness: 0.55, metalness: 0.45, side: X.DoubleSide }), o.x, o.y, 0); m.scale.y = 0.55;
      const disc = new X.CircleGeometry(o.w / 2, 24, 0, Math.PI);
      const back = add(disc, endM, o.x, o.y - o.d / 2, 0, 0); back.scale.y = 0.55;
      if (o.open === undefined) { const f = add(disc, endM, o.x, o.y + o.d / 2, 0, 0); f.scale.y = 0.55; add(new X.BoxGeometry(o.w * 0.6, 9, 0.2), std({ color: '#454b52', roughness: 0.5 }), o.x, o.y + o.d / 2 + 0.1, 4.5, 0, false); }
      else { const inside = std({ color: '#4a4e55', roughness: 0.8 }); patch(o.x, o.y, o.w - 1, o.d - 1, 0, 0.02, M.conc, 6); const l = glowSprite('#ffe6b0', 6, 1); l.position.set(o.x, 12, o.y); W.add(l); inside.dispose(); }
      void hm;
    });
    // Old planes: a body, wings and a tail.
    const pm = std({ color: '#d9dcd6', roughness: 0.45, metalness: 0.5 }), red = std({ color: '#b8222a', roughness: 0.5 });
    map.decor.filter((o) => o.kind === 'plane').forEach((o) => {
      const g = new X.Group(); g.position.set(o.x, 0, o.y); g.rotation.y = -o.a; W.add(g);
      const body = new X.Mesh(new X.CylinderGeometry(1.1, 0.6, 15, 14), pm); body.rotation.z = Math.PI / 2; body.position.y = 2.3; body.castShadow = true; g.add(body);
      const nose = new X.Mesh(new X.SphereGeometry(1.1, 12, 8), pm); nose.position.set(7.5, 2.3, 0); g.add(nose);
      const wing = new X.Mesh(new X.BoxGeometry(3, 0.25, 22), pm); wing.position.set(1.5, 2, 0); wing.castShadow = true; g.add(wing);
      const tail = new X.Mesh(new X.BoxGeometry(2, 3, 0.25), red); tail.position.set(-6.8, 3.8, 0); g.add(tail);
      const tw = new X.Mesh(new X.BoxGeometry(1.6, 0.2, 6), pm); tw.position.set(-6.8, 2.5, 0); g.add(tw);
      for (const z of [-2.8, 2.8]) { const e = new X.Mesh(new X.CylinderGeometry(0.6, 0.6, 2.4, 10), red); e.rotation.z = Math.PI / 2; e.position.set(2.6, 1.6, z); g.add(e); }
      for (const [x, z] of [[5.5, 0], [0.5, -1.8], [0.5, 1.8]]) { const w = new X.Mesh(new X.CylinderGeometry(0.4, 0.4, 0.3, 10), std({ color: '#111' })); w.rotation.x = Math.PI / 2; w.position.set(x, 0.4, z); g.add(w); }
    });
    // Control tower and a windsock.
    add(new X.BoxGeometry(6, 18, 6), std({ color: '#cfcfca', roughness: 0.8 }), 200, -250, 9);
    add(new X.BoxGeometry(8, 3.5, 8), nightGlow(std({ color: '#203040', roughness: 0.1, metalness: 0.6, emissive: '#7fc6ff', emissiveIntensity: 0.6 }), 0.7), 200, -250, 19.75);
    add(new X.CylinderGeometry(0.06, 0.06, 7, 6), std({ color: '#ddd' }), -200, -150, 3.5);
    const sock = add(new X.ConeGeometry(0.5, 3, 10, 1, true), std({ color: '#ff6a00', side: X.DoubleSide }), -198.5, -150, 6.6); sock.rotation.z = Math.PI / 2;
    // Cones (they can be knocked over: the game moves them).
    G.cones = coneSet(map.decor.filter((o) => o.kind === 'cone'));
    lamps(map.lights.filter((l) => l.kind === 'edge'), 'edge');
    lamps(map.lights.filter((l) => l.kind === 'mast'), 'mast');
    const r = seeded(5), tl = [];
    for (let i = 0; i < 300; i++) { const x = -700 + r() * 1400, y = r() < 0.5 ? 160 + r() * 200 : -380 - r() * 200; tl.push({ x, y, h: 8 + r() * 9 }); }
    trees(tl, 'mix');
    mountains(0, -100, 1400, 28, 150, 380, 77, '#5b6b72');
  };
  function coneSet(list) {
    const g = new X.ConeGeometry(0.28, 0.75, 12); g.translate(0, 0.375, 0);
    const t = tex(32, 64, (c) => { c.fillStyle = '#ff5a14'; c.fillRect(0, 0, 32, 64); c.fillStyle = '#f4f4f4'; c.fillRect(0, 22, 32, 12); });
    const im = new X.InstancedMesh(g, std({ map: t, roughness: 0.6 }), list.length); im.castShadow = true;
    const state = list.map((o) => ({ x: o.x, y: o.y, x0: o.x, y0: o.y, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, wr: 0, hit: false }));
    W.add(im);
    const set = { mesh: im, list: state, dirty: true };
    set.update = () => {
      const m = new X.Matrix4(), q = new X.Quaternion(), e = new X.Euler(), p = new X.Vector3(), s = new X.Vector3(1, 1, 1);
      state.forEach((c, i) => { e.set(c.rx, 0, c.rz); q.setFromEuler(e); p.set(c.x, c.z, c.y); m.compose(p, q, s); im.setMatrixAt(i, m); });
      im.instanceMatrix.needsUpdate = true; set.dirty = false;
    };
    set.update();
    return set;
  }

  function windowsTex(seed) {
    return tex(128, 256, (g, w, h) => {
      const r = seeded(seed * 31 + 7);
      g.fillStyle = '#20242c'; g.fillRect(0, 0, w, h);
      for (let y = 6; y < h - 6; y += 12) for (let x = 6; x < w - 6; x += 12) {
        const lit = r() < 0.4;
        g.fillStyle = lit ? ['#ffd890', '#fff1c8', '#bfe0ff', '#ffc070'][Math.floor(r() * 4)] : '#0c0f14';
        g.globalAlpha = lit ? 0.7 + r() * 0.3 : 1; g.fillRect(x, y, 7, 8);
      }
      g.globalAlpha = 1;
    }, true);
  }

  BUILD.city = (map, M) => {
    const gd = map.grid, b = map.bounds;
    patch((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, 2600, 2600, 0, -0.02, lam('#26282c'), 20);
    patch((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, b.x1 - b.x0, b.y1 - b.y0, 0, 0, M.road, 8);
    // Sidewalks (a kerb you can drive over), lane lines and crossings.
    const side = wet(std({ map: G.tex.concrete, color: '#a8a8a6', roughness: 0.85 }));
    const P = gd.P, ST = gd.ST, B = gd.B;
    for (let i = 0; i < gd.NB; i++) for (let j = 0; j < gd.NB; j++) {
      const cx = i * P + P / 2, cy = j * P + P / 2;
      const lot = map.decor.find((o) => o.kind === 'lot' && Math.abs(o.x - cx) < 1 && Math.abs(o.y - cy) < 1);
      add(new X.BoxGeometry(B, 0.16, B), lot ? M.road : side, cx, cy, 0.08, 0, false);
      if (lot) for (let k = -3; k <= 3; k++) patch(cx + k * 8, cy, 0.15, B - 12, 0, 0.18, M.white, 1);
      const park = map.decor.find((o) => o.kind === 'park' && Math.abs(o.x - cx) < 1 && Math.abs(o.y - cy) < 1);
      if (park) patch(cx, cy, B - 6, B - 6, 0, 0.17, lam('#ffffff', { map: G.tex.grass }), 6);
    }
    for (let i = 0; i <= gd.NB; i++) for (let j = 0; j < gd.NB; j++) {
      const a = j * P + ST / 2 + 2, L = P - ST - 4;
      for (let t = 0; t < L; t += 6) { patch(i * P, a + t + 1.5, 0.18, 3, 0, 0.02, M.white, 1); patch(a + t + 1.5, i * P, 3, 0.18, 0, 0.02, M.white, 1); }
      for (let k = -3; k <= 3; k++) { patch(i * P + k * 2.2, j * P + ST / 2 + 1, 1.1, 2.6, 0, 0.02, M.white, 1); patch(j * P + ST / 2 + 1, i * P + k * 2.2, 2.6, 1.1, 0, 0.02, M.white, 1); }
    }
    // Buildings: lit windows at night, a neon sign each.
    const NEON = [['RAMEN', '#ff2a4a'], ['KARAOKE', '#2ee6ff'], ['HOTEL', '#ff4fd8'], ['ARCADE', '#7cff4f'], ['DRIFT BAR', '#ffcf2e'], ['SUSHI', '#ff7a2a']];
    const winM = [0, 1, 2, 3].map((k) => { const t = windowsTex(k); return nightGlow(std({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 1, roughness: 0.5, metalness: 0.2, color: ['#9aa3ad', '#b5a895', '#8e9aa8', '#a59aa0'][k] }), 0.9); });
    const roofM = std({ color: '#3a3d42', roughness: 0.9 });
    const neonM = NEON.map(([t, c]) => { const tx = tex(256, 64, (g, w, h) => { g.fillStyle = '#07070a'; g.fillRect(0, 0, w, h); g.shadowColor = c; g.shadowBlur = 14; g.strokeStyle = c; g.lineWidth = 3; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = '#ffffff'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h / 2 + 2); g.fillStyle = c; g.globalAlpha = 0.6; g.fillText(t, w / 2, h / 2 + 2); }); return nightGlow(basic({ map: tx, toneMapped: false, transparent: true, opacity: 1 }), 1); });
    const neonDay = NEON.map(() => null);
    map.boxes.filter((o) => o.kind === 'building').forEach((o, i) => {
      const geo = new X.BoxGeometry(o.w, o.h, o.d), uv = geo.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * Math.max(o.w, o.d) / 16, uv.getY(k) * o.h / 32);
      const mats = [winM[i % 4], winM[i % 4], roofM, roofM, winM[i % 4], winM[i % 4]];
      add(geo, mats, o.x, o.y, o.h / 2);
      // A vertical neon sign on a corner and a horizontal one over the street.
      const nm = neonM[o.neon % NEON.length];
      const s1 = add(new X.PlaneGeometry(10, 2.5), nm, o.x, o.y + o.d / 2 + 0.3, 5 + (o.seed % 3) * 2, 0, false); s1.castShadow = false;
      const s2 = add(new X.PlaneGeometry(10, 2.5), nm, o.x, o.y - o.d / 2 - 0.3, 6, Math.PI, false); s2.castShadow = false;
      const gl = glowSprite(NEON[o.neon % NEON.length][1], 14, 0.35); gl.position.set(o.x, 6, o.y + o.d / 2 + 2); W.add(gl);
      void neonDay;
    });
    // Tall buildings all round the outside (the edge of the map).
    const r = seeded(12), ring = [], span = b.x1 - b.x0;
    for (let k = 0; k < 4; k++) for (let t = 0; t < span + 60; t += 34) {
      const h = 30 + r() * 70, w = 32, x = k === 0 ? b.x0 - 30 + t : k === 1 ? b.x1 + 18 : k === 2 ? b.x0 - 30 + t : b.x0 - 18, y = k === 0 ? b.y0 - 18 : k === 1 ? b.y0 - 30 + t : k === 2 ? b.y1 + 18 : b.y0 - 30 + t;
      ring.push({ x, y, z: 0, sx: w, sy: h, sz: w });
    }
    const rg = new X.BoxGeometry(1, 1, 1); rg.translate(0, 0.5, 0);
    G.util.instances(rg, winM[1], ring, true);
    // The fountain on the roundabout.
    const f = map.posts.find((p) => p.kind === 'fountain');
    add(new X.CylinderGeometry(f.r, f.r + 0.3, 0.6, 32), std({ map: G.tex.concrete, color: '#c8c6c0' }), f.x, f.y, 0.3);
    add(new X.CylinderGeometry(f.r - 0.6, f.r - 0.6, 0.1, 32), std({ color: '#2a6f9a', roughness: 0.05, metalness: 0.5 }), f.x, f.y, 0.62, 0, false);
    add(new X.CylinderGeometry(0.8, 1.2, 3.4, 16), std({ color: '#d8d6cf' }), f.x, f.y, 1.7);
    const fg = glowSprite('#7fd8ff', 10, 0.6); fg.position.set(f.x, 3, f.y); W.add(fg);
    trees(map.posts.filter((p) => p.kind === 'tree').map((t) => ({ x: t.x, y: t.y, h: t.h, z: 0.17 })), 'round');
    lamps(map.lights, 'street');
    // Traffic lights at the crossings (just for looks).
    const tlM = std({ color: '#222', roughness: 0.6 });
    G.tlights = [];
    for (let i = 1; i < gd.NB; i++) for (let j = 1; j < gd.NB; j++) {
      if (i === 2 && j === 2) continue;
      for (const [dx, dy] of [[1, 1], [-1, -1]]) {
        const x = i * P + dx * (ST / 2 + 1.2), y = j * P + dy * (ST / 2 + 1.2);
        add(new X.CylinderGeometry(0.1, 0.1, 5, 6), tlM, x, y, 2.5);
        const lm = std({ color: '#111', emissive: '#ff2020', emissiveIntensity: 2 });
        add(new X.BoxGeometry(0.4, 1.1, 0.4), lm, x, y, 5.2, 0, false);
        G.tlights.push({ m: lm, phase: (i + j) % 2 });
      }
    }
    mountains(164, 164, 1300, 20, 60, 160, 31, '#2a3040');
  };

  BUILD.touge = (map, M) => {
    const rd = map.roads[0], sp = rd.sp;
    // Terrain: follows the road where it is, and the hillside between the bends; flattens to the road at its edges.
    const pts = sp.pts.filter((_, i) => i % 3 === 0);
    // The hillside's general slope: height against y (least squares).
    let sy = 0, sz = 0, syy = 0, syz = 0; for (const p of pts) { sy += p.y; sz += p.z; syy += p.y * p.y; syz += p.y * p.z; }
    const n = pts.length, slope = (n * syz - sy * sz) / (n * syy - sy * sy), icpt = (sz - slope * sy) / n;
    const b = map.box, x0 = b.x0 - 260, x1 = b.x1 + 260, y0 = b.y0 - 260, y1 = b.y1 + 300, step = 6;
    const nx = Math.ceil((x1 - x0) / step), ny = Math.ceil((y1 - y0) / step);
    const geo = new X.PlaneGeometry(x1 - x0, y1 - y0, nx, ny); geo.rotateX(-Math.PI / 2); geo.translate((x0 + x1) / 2, 0, (y0 + y1) / 2);
    const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3), r = seeded(99);
    const noise = (x, y) => Math.sin(x * 0.021 + 1.3) * Math.cos(y * 0.017) * 6 + Math.sin(x * 0.053 + y * 0.041) * 2.5 + Math.sin(x * 0.11 - y * 0.09) * 0.8;
    const lookZ = map.areas.map((a) => a);
    G.terrainH = (x, y) => 0;
    const H = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getZ(i);
      let ws = 0, zs = 0, dmin = 1e9, zmin = 0;
      for (const p of pts) {
        const d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (d2 < dmin) { dmin = d2; zmin = p.z; }
        if (d2 < 140 * 140) { const w = 1 / (d2 + 30) ** 2; ws += w; zs += w * p.z; }
      }
      const d = Math.sqrt(dmin), plane = icpt + slope * y + noise(x, y) * 1.6;
      let h = ws > 0 ? zs / ws : plane;
      h = lerp(h, plane + noise(x, y) * 1.4, clamp((d - 30) / 90, 0, 1));
      h += noise(x * 1.7, y * 1.3) * clamp((d - 9) / 30, 0, 1) * 0.6;
      // Hug the road (just under it) near its edges.
      if (d < rd.w + 8) h = lerp(zmin - 0.25, h, clamp((d - rd.w - 1.8) / 6, 0, 1));
      for (const a of lookZ) if (Math.abs(x - a.x) < a.w / 2 + 4 && Math.abs(y - a.y) < Math.max(a.w, a.d) / 2 + 4) h = Math.min(h, a.z - 0.25);
      H[i] = h; pos.setY(i, h);
    }
    geo.computeVertexNormals();
    const nor = geo.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const up = nor.getY(i), k = r() * 0.12;
      const c = up > 0.82 ? new X.Color('#4e7a36') : up > 0.6 ? new X.Color('#5d6b3a') : new X.Color('#6d655a');
      c.offsetHSL(0, 0, k - 0.06); cols.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new X.BufferAttribute(cols, 3));
    const tm = new X.Mesh(geo, lam('#ffffff', { vertexColors: true, map: G.tex.grass }));
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x1 - x0) / 10, uv.getY(i) * (y1 - y0) / 10);
    tm.receiveShadow = true; W.add(tm);
    // Lookup for heights (trees, lamps).
    const hAt = (x, y) => { const i = clamp(Math.round((x - x0) / step), 0, nx), j = clamp(Math.round((y - y0) / step), 0, ny); return H[j * (nx + 1) + i]; };
    roadWithLines(rd, M, { center: 'y' });
    map.areas.forEach((a) => patch(a.x, a.y, a.w, a.d, a.a || 0, (a.z || 0) + 0.015, M.road, 8));
    walls(map);
    // Cedar forest on the hillside, kept off the road.
    const tl = [];
    for (let i = 0; i < 2600; i++) {
      const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0);
      let ok = true; for (const p of pts) if ((p.x - x) ** 2 + (p.y - y) ** 2 < 14 * 14) { ok = false; break; }
      if (ok) for (const a of map.areas) if (Math.abs(x - a.x) < a.w / 2 + 6 && Math.abs(y - a.y) < Math.max(a.w, a.d) / 2 + 6) ok = false;
      if (ok) tl.push({ x, y, z: hAt(x, y) - 0.3, h: 9 + r() * 10 });
    }
    trees(tl, 'cedar');
    // Lamps at the hairpins, lookout furniture, vending machines at the summit.
    const ll = (map.hairpins || []).map((i) => { const p = sp.pts[i], sd = -Math.sign(p.k); return { x: p.x + p.nx * sd * (rd.w + 1.6), y: p.y + p.ny * sd * (rd.w + 1.6), z: p.z, a: Math.atan2(-p.ny * sd, -p.nx * sd) }; });
    lamps(ll, 'street');
    const benchM = std({ color: '#6b4a2e', roughness: 0.8 });
    map.lookouts.forEach((l) => {
      add(new X.BoxGeometry(2, 0.45, 0.5), benchM, l.x - Math.cos(l.a) * 4, l.y - Math.sin(l.a) * 4, l.z + 0.45, l.a + Math.PI / 2);
      const sign = board(l.name, 512, 96, '#1d4d2b', '#f4f4f4', 'bold 46px sans-serif');
      add(new X.BoxGeometry(4.2, 0.8, 0.12), std({ map: sign }), l.x - Math.cos(l.a) * 6, l.y - Math.sin(l.a) * 6, l.z + 1.6, l.a + Math.PI / 2, false);
      add(new X.CylinderGeometry(0.08, 0.08, 1.2, 6), std({ color: '#555' }), l.x - Math.cos(l.a) * 6, l.y - Math.sin(l.a) * 6, l.z + 0.6);
    });
    const s0 = sp.pts[0], vend = nightGlow(std({ color: '#e9eef4', emissive: '#bfe4ff', emissiveIntensity: 1, roughness: 0.4 }), 1.2);
    for (let k = 0; k < 3; k++) add(new X.BoxGeometry(1, 1.9, 0.9), vend, s0.x - 30 + k * 1.1, s0.y - 31, s0.z + 0.95, 0);
    const vg = glowSprite('#bfe4ff', 7, 0.6); vg.position.set(s0.x - 29, s0.z + 1.5, s0.y - 29); W.add(vg);
    const fin = sp.pts[sp.N - 1];
    const fb = board('FINISH', 512, 96, '#0d0e12', '#ff2a4a', 'bold 60px sans-serif');
    for (const sd of [-1, 1]) add(new X.BoxGeometry(0.3, 5, 0.3), std({ color: '#333' }), fin.x - fin.tx * 20 + fin.nx * sd * (rd.w + 1), fin.y - fin.ty * 20 + fin.ny * sd * (rd.w + 1), fin.z + 2.5);
    add(new X.BoxGeometry(0.4, 1.2, rd.w * 2 + 2), std({ map: fb }), fin.x - fin.tx * 20, fin.y - fin.ty * 20, fin.z + 5.2, Math.atan2(fin.ty, fin.tx));
    mountains((x0 + x1) / 2, (y0 + y1) / 2, 1200, 30, 200, 450, 5, '#4d5d55');
    // The valley far below to the south: a hazy plain.
    patch((x0 + x1) / 2, y1 + 1200, 4000, 2400, 0, icpt + slope * y1 - 40, lam('#4f6b3e'), 30);
    G.terrainAt = hAt;
  };

  UD.buildWorld = (g, three, map, look) => {
    G = g; X = three; W = G.world; G.farMats = []; G.cones = null; G.tlights = null; G.terrainAt = null;
    const M = roadMats();
    BUILD[map.id](map, M);
    // Hidden tokens: a spinning ring with a glow.
    G.secrets = map.secrets.map((s) => {
      const g2 = new X.Group(); g2.position.set(s.x, (s.z || (map.heightAt ? map.heightAt(s.x, s.y) : 0)) + 1.2, s.y);
      const ring = new X.Mesh(new X.TorusGeometry(0.7, 0.14, 10, 28), std({ color: '#ffd23a', emissive: '#ffb000', emissiveIntensity: 1.4, metalness: 0.8, roughness: 0.3 }));
      g2.add(ring); const gl = glowSprite('#ffd23a', 4, 1); gl.material.userData.base = 1; gl.material.opacity = 1; G.nightMats.splice(G.nightMats.indexOf(gl.material), 1); g2.add(gl);
      W.add(g2); return g2;
    });
    void look;
  };
  // Far scenery takes the sky's colour (it isn't fogged).
  UD.tintFar = (hor, night) => { for (const m of G.farMats || []) m.color.copy(hor).lerp(new X.Color(night > 0.5 ? '#05060a' : '#2e3a44'), 0.55); };
})();
