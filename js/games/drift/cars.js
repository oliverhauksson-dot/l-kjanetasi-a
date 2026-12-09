/* Ultimate Drift: the 3D cars, the garage studio, the cameras and drawing a frame. Loaded after gfx.js and world.js.
   A car is a side profile (x along the car from the back -0.5 to the front 0.5, y metres up) pushed out sideways into a
   rounded body, with wheel arches cut in, a glass cabin you can see into (seats, dashboard, steering wheel), lights,
   mirrors, wings and wheels with brake discs. The player's parts change it: paint and finish, rims, ride height. */
(() => {
  const UD = window.UD, { TAU, clamp, lerp, smooth, wrap } = UD.util, G = UD.gfx;
  let X;
  const std = (o) => new X.MeshStandardMaterial(o);
  const tex = (...a) => G.util.canvasTex(...a);

  const SHAPES = {
    hachi: { top: [[-0.5, 0.38], [-0.5, 0.78], [-0.47, 0.84], [-0.33, 0.86], [0.2, 0.82], [0.46, 0.74], [0.5, 0.62], [0.5, 0.38], [0.47, 0.28]], cab: [[-0.36, 0.84], [-0.22, 1.26], [-0.12, 1.31], [0.06, 1.3], [0.2, 0.83]], fw: 0.3, rw: -0.3, wr: 0.3, cabW: 0.8, wing: 'duck' },
    kaizen: { top: [[-0.5, 0.38], [-0.5, 0.76], [-0.46, 0.82], [-0.3, 0.84], [0.16, 0.8], [0.44, 0.7], [0.5, 0.58], [0.5, 0.36], [0.47, 0.27]], cab: [[-0.3, 0.82], [-0.15, 1.24], [-0.04, 1.27], [0.06, 1.26], [0.2, 0.8]], fw: 0.31, rw: -0.31, wr: 0.31, cabW: 0.8, wing: 'duck' },
    rocket: { top: [[-0.5, 0.38], [-0.5, 0.8], [-0.47, 0.86], [-0.4, 0.87], [0.16, 0.8], [0.44, 0.68], [0.5, 0.56], [0.5, 0.36], [0.47, 0.27]], cab: [[-0.46, 0.86], [-0.12, 1.24], [-0.02, 1.27], [0.06, 1.26], [0.2, 0.8]], fw: 0.31, rw: -0.31, wr: 0.31, cabW: 0.8, wing: 'small', popups: true },
    tourer: { top: [[-0.5, 0.4], [-0.5, 0.82], [-0.46, 0.88], [-0.3, 0.9], [0.18, 0.86], [0.44, 0.78], [0.5, 0.66], [0.5, 0.4], [0.47, 0.3]], cab: [[-0.32, 0.88], [-0.22, 1.34], [-0.1, 1.4], [0.08, 1.39], [0.22, 0.86]], fw: 0.31, rw: -0.31, wr: 0.32, cabW: 0.82, doors4: true, wing: 'duck' },
    spirit: { top: [[-0.5, 0.4], [-0.5, 0.74], [-0.46, 0.82], [-0.36, 0.84], [-0.1, 0.82], [0.2, 0.76], [0.42, 0.64], [0.5, 0.5], [0.5, 0.36], [0.46, 0.27]], cab: [[-0.32, 0.82], [-0.2, 1.12], [-0.08, 1.2], [0.04, 1.19], [0.18, 0.78]], fw: 0.3, rw: -0.29, wr: 0.32, cabW: 0.74, wing: 'hoop' },
    zetta: { top: [[-0.5, 0.4], [-0.5, 0.8], [-0.46, 0.86], [-0.36, 0.87], [0.12, 0.84], [0.42, 0.72], [0.5, 0.58], [0.5, 0.38], [0.46, 0.28]], cab: [[-0.44, 0.86], [-0.24, 1.18], [-0.06, 1.3], [0.06, 1.28], [0.18, 0.83]], fw: 0.33, rw: -0.3, wr: 0.33, cabW: 0.76, wing: 'small' },
    supremo: { top: [[-0.5, 0.4], [-0.5, 0.8], [-0.46, 0.86], [-0.32, 0.88], [0.1, 0.84], [0.4, 0.7], [0.5, 0.54], [0.5, 0.36], [0.46, 0.27]], cab: [[-0.36, 0.86], [-0.16, 1.22], [-0.04, 1.26], [0.06, 1.25], [0.18, 0.82]], fw: 0.3, rw: -0.3, wr: 0.33, cabW: 0.76, wing: 'hoop' },
    raiden: { top: [[-0.5, 0.42], [-0.5, 0.88], [-0.46, 0.92], [-0.3, 0.93], [0.16, 0.88], [0.44, 0.78], [0.5, 0.64], [0.5, 0.38], [0.47, 0.28]], cab: [[-0.32, 0.9], [-0.2, 1.32], [-0.08, 1.36], [0.06, 1.35], [0.2, 0.86]], fw: 0.3, rw: -0.3, wr: 0.33, cabW: 0.8, wing: 'gt' },
    stallion: { top: [[-0.5, 0.42], [-0.5, 0.9], [-0.46, 0.95], [-0.38, 0.96], [0.08, 0.95], [0.42, 0.9], [0.5, 0.78], [0.5, 0.42], [0.47, 0.3]], cab: [[-0.38, 0.94], [-0.12, 1.33], [-0.02, 1.36], [0.06, 1.35], [0.18, 0.94]], fw: 0.31, rw: -0.31, wr: 0.34, cabW: 0.78, scoop: true, wing: 'duck' },
    oni: { top: [[-0.5, 0.36], [-0.5, 0.74], [-0.46, 0.8], [-0.34, 0.82], [0.12, 0.78], [0.44, 0.62], [0.5, 0.48], [0.5, 0.3], [0.46, 0.22]], cab: [[-0.3, 0.8], [-0.14, 1.16], [-0.04, 1.2], [0.06, 1.19], [0.2, 0.76]], fw: 0.3, rw: -0.3, wr: 0.33, cabW: 0.72, wing: 'big', wide: true, cage: true },
  };
  UD.SHAPES = SHAPES;

  // Keeps the part of a polygon where f(point) >= 0.
  function clipPoly(poly, f) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
      if (fa >= 0) out.push(a);
      if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    return out;
  }
  // Smooth shading across the rounded bevels, hard edges where faces meet sharply.
  function smoothNormals(geo, crease = 0.6) {
    const pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count, map = new Map(), fn = [];
    const v = new X.Vector3(), a = new X.Vector3(), b = new X.Vector3(), c = new X.Vector3();
    for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2); const f = new X.Vector3().subVectors(c, b).cross(v.subVectors(a, b)).normalize(); fn.push(f, f, f); }
    for (let i = 0; i < n; i++) { const k = Math.round(pos.getX(i) * 1e3) + ',' + Math.round(pos.getY(i) * 1e3) + ',' + Math.round(pos.getZ(i) * 1e3); if (!map.has(k)) map.set(k, []); map.get(k).push(i); }
    const cos = Math.cos(crease);
    for (const list of map.values()) for (const i of list) { v.set(0, 0, 0); for (const j of list) if (fn[i].dot(fn[j]) > cos) v.add(fn[j]); v.normalize(); nor.setXYZ(i, v.x, v.y, v.z); }
    nor.needsUpdate = true;
  }
  function extrude(poly, w, bevel, mat, parent, z = 0, lift = 0) {
    const d = Math.max(0.01, w - bevel * 2);
    const g = new X.ExtrudeGeometry(new X.Shape(poly.map(([x, y]) => new X.Vector2(x, y))), { depth: d, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.85, bevelSegments: bevel > 0 ? 3 : 0, steps: 1, curveSegments: 4 });
    g.translate(0, lift, z - d / 2); g.deleteAttribute('uv');
    smoothNormals(g);
    const m = new X.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  }
  function edgeX(poly, y, dir) {
    let best = null;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if ((a[1] - y) * (b[1] - y) > 0 || a[1] === b[1]) continue;
      const x = a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]);
      if (best === null || x * dir > best * dir) best = x;
    }
    return best ?? 0;
  }

  // Wheel faces, drawn in white and grey so the rim colour tints them. The gaps are see-through (brakes behind).
  const RIM_TEX = [];
  function rimTex(style) {
    if (RIM_TEX[style]) return RIM_TEX[style];
    return (RIM_TEX[style] = tex(128, 128, (g) => {
      g.clearRect(0, 0, 128, 128); g.translate(64, 64);
      const outer = (r, c) => { g.fillStyle = c; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); };
      outer(63, '#bfc3c9'); g.globalCompositeOperation = 'destination-out'; outer(style === 3 ? 44 : 54, '#000'); g.globalCompositeOperation = 'source-over';
      if (style === 3) { outer(46, '#7d8188'); g.globalCompositeOperation = 'destination-out'; outer(42, '#000'); g.globalCompositeOperation = 'source-over'; }
      g.fillStyle = '#e8eaee';
      const spoke = (n, w0, w1, len) => { for (let i = 0; i < n; i++) { g.save(); g.rotate(i * TAU / n); g.beginPath(); g.moveTo(-w0, 0); g.lineTo(-w1, -len); g.lineTo(w1, -len); g.lineTo(w0, 0); g.fill(); g.restore(); } };
      if (style === 0) spoke(5, 10, 7, 56);
      else if (style === 1) { g.strokeStyle = '#e8eaee'; g.lineWidth = 3; for (let i = 0; i < 16; i++) { g.save(); g.rotate(i * TAU / 16); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(22, -30, 0, -56); g.stroke(); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-22, -30, 0, -56); g.stroke(); g.restore(); } }
      else if (style === 2) spoke(6, 7, 5, 56);
      else if (style === 3) spoke(8, 5, 4, 44);
      else if (style === 4) { for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * TAU / 12); g.beginPath(); g.moveTo(4, -14); g.quadraticCurveTo(26, -30, 12, -56); g.lineTo(2, -56); g.quadraticCurveTo(12, -32, -4, -16); g.fill(); g.restore(); } }
      outer(16, '#d9dce1'); outer(6, '#6d7078');
      for (let i = 0; i < 5; i++) { g.fillStyle = '#3a3c42'; g.beginPath(); g.arc(Math.cos(i * TAU / 5) * 10, Math.sin(i * TAU / 5) * 10, 2, 0, TAU); g.fill(); }
    }));
  }
  let tyreTex = null;
  const plateTex = new Map();
  function plate(text) {
    if (plateTex.has(text)) return plateTex.get(text);
    const t = tex(128, 32, (g, w, h) => { g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, w, h); g.strokeStyle = '#1b1b22'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4); g.fillStyle = '#1b6b2b'; g.font = 'bold 20px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 1); });
    plateTex.set(text, t); return t;
  }
  let banner = null;

  function paintMat(color, finish) {
    const o = { color, envMapIntensity: 1 };
    if (finish === 0) Object.assign(o, { metalness: 0.15, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.05 });
    else if (finish === 1) Object.assign(o, { metalness: 0.75, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 });
    else if (finish === 2) Object.assign(o, { metalness: 0.1, roughness: 0.78, clearcoat: 0 });
    else Object.assign(o, { metalness: 0.4, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.04, iridescence: 0.8, iridescenceIOR: 1.6 });
    return new X.MeshPhysicalMaterial(o);
  }

  // Builds one car. spec: from UD.CARS; set: the player's setup (paint, finish, rims, height).
  function buildCar(car, set) {
    X = X || G.X;
    const g = new X.Group(), body = new X.Group(); g.add(body);
    const M = SHAPES[car.shape], L = car.L, Wd = car.Wd * (M.wide ? 0.97 : 0.94);
    const paint = paintMat(set.paint, set.finish);
    const glass = new X.MeshPhysicalMaterial({ color: '#0b1420', metalness: 0.2, roughness: 0.06, transparent: true, opacity: 0.55, clearcoat: 1, depthWrite: false });
    const black = std({ color: '#141519', roughness: 0.75 }), carbon = std({ color: '#1d1f24', roughness: 0.35, metalness: 0.4 });
    const P = (pts) => pts.map(([x, y]) => [x * L, y]);
    const top = P(M.top), cab = P(M.cab), fw = M.fw * L, rw = M.rw * L, wr = M.wr, by = 0.24;
    const out = top.slice(), ar = wr + 0.11;
    for (const ax of [fw, rw]) { const t0 = Math.asin(clamp((by - wr) / ar, -1, 1)); for (let k = 0; k <= 12; k++) { const t = t0 + (Math.PI - 2 * t0) * k / 12; out.push([ax + ar * Math.cos(t), wr + ar * Math.sin(t)]); } }
    out.push([top[0][0] + 0.04, by]);
    extrude(out, Wd, 0.09, paint, body);
    const box = (w, h, d, m, x, y, z, parent = body, cast = true) => { const b = new X.Mesh(new X.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = cast; parent.add(b); return b; };
    for (const ax of [fw, rw]) box(ar * 2, ar * 0.9, Wd - 0.6, black, ax, wr + ar * 0.3, 0);
    box(L * 0.9, 0.1, Wd * 0.7, black, 0, 0.26, 0);
    // Wide-body arches (ONI): flares over each wheel.
    if (M.wide) for (const ax of [fw, rw]) for (const sd of [-1, 1]) {
      const fl = [[ax - ar - 0.1, by + 0.05], [ax - ar + 0.05, wr + ar + 0.08], [ax + ar - 0.05, wr + ar + 0.08], [ax + ar + 0.1, by + 0.05], [ax + ar * 0.85, by + 0.05], [ax + ar * 0.85, wr + 0.05], [ax, wr + ar - 0.02], [ax - ar * 0.85, wr + 0.05], [ax - ar * 0.85, by + 0.05]];
      extrude(fl, 0.16, 0.04, paint, body, sd * (Wd / 2 + 0.04));
    }
    const belt = Math.min(...cab.map((p) => p[1])), roofY = Math.max(...cab.map((p) => p[1])), cabW = Wd * M.cabW;
    extrude(cab, cabW, 0.07, glass, body).castShadow = false;
    const roof = clipPoly(cab, (p) => p[1] - (roofY - 0.06));
    extrude(roof, cabW + 0.04, 0.07, paint, body, 0, 0.012);
    const xs = roof.map((p) => p[0]), mx = (Math.min(...xs) + Math.max(...xs)) / 2;
    box(0.12, roofY - belt - 0.02, cabW + 0.02, paint, mx - 0.12, (roofY + belt) / 2, 0); // B pillar.
    if (M.doors4) box(0.1, roofY - belt - 0.04, cabW + 0.02, paint, mx - 0.75, (roofY + belt) / 2 - 0.02, 0);
    // A pillars along the windscreen edges, and a sun strip across its top.
    const fa = cab[cab.length - 1], fb = cab[cab.length - 2];
    for (const sd of [-1, 1]) {
      const pil = new X.Mesh(new X.BoxGeometry(Math.hypot(fb[0] - fa[0], fb[1] - fa[1]), 0.07, 0.08), paint);
      pil.position.set((fa[0] + fb[0]) / 2, (fa[1] + fb[1]) / 2, sd * (cabW / 2 - 0.02)); pil.rotation.z = Math.atan2(fb[1] - fa[1], fb[0] - fa[0]); body.add(pil);
    }
    if (!banner) banner = tex(512, 64, (c, w, h) => { c.fillStyle = '#0c0c10'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffffff'; c.font = 'bold 40px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('ULTIMATE DRIFT', w / 2, h / 2 + 2); });
    { // The sun strip: lies on the windscreen near its top.
      const t = 0.84, th = Math.atan2(fb[1] - fa[1], fb[0] - fa[0]), phi = th - Math.PI / 2;
      const bm = new X.Mesh(new X.PlaneGeometry(cabW * 0.9, 0.13), new X.MeshBasicMaterial({ map: banner }));
      bm.rotation.order = 'ZYX'; bm.rotation.set(0, Math.PI / 2, phi);
      bm.position.set(fa[0] + (fb[0] - fa[0]) * t + Math.sin(th) * 0.012, fa[1] + (fb[1] - fa[1]) * t - Math.cos(th) * 0.012, 0);
      body.add(bm);
    }
    // Inside: dashboard with lit dials, seats, steering wheel (right-hand drive), a roll cage on the pro car.
    const inside = new X.Group(); body.add(inside);
    const dashX = edgeX(cab, belt + 0.05, 1) - 0.18;
    box(0.5, 0.6, cabW - 0.1, black, dashX - 0.1, belt - 0.17, 0, inside, false);
    const trim = std({ color: '#2a2b31', roughness: 0.8 });
    for (const sd of [-1, 1]) box(1.5, 0.5, 0.04, trim, mx - 0.05, belt - 0.17, sd * (cabW / 2 - 0.01), inside, false); // Door cards.
    const dial = std({ color: '#111', emissive: '#ff3348', emissiveIntensity: 0.35 });
    box(0.05, 0.08, 0.26, dial, dashX - 0.34, belt + 0.12, cabW * 0.28, inside, false);
    const wheel = new X.Mesh(new X.TorusGeometry(0.18, 0.025, 8, 22), black); wheel.rotation.y = Math.PI / 2; wheel.rotation.z = 0; wheel.position.set(dashX - 0.42, belt + 0.12, cabW * 0.28);
    const wpiv = new X.Group(); wpiv.position.copy(wheel.position); wheel.position.set(0, 0, 0); wpiv.rotation.z = 0.35; wpiv.add(wheel); inside.add(wpiv);
    const seatM = std({ color: M.cage ? '#a0121c' : '#26272d', roughness: 0.85 });
    for (const sd of [-1, 1]) { box(0.5, 0.12, 0.46, seatM, mx - 0.35, belt - 0.32, sd * cabW * 0.27, inside, false); box(0.12, 0.62, 0.46, seatM, mx - 0.62, belt + 0.0, sd * cabW * 0.27, inside, false); }
    box(0.95, 0.04, cabW - 0.06, std({ color: '#3a3b40', roughness: 0.9 }), mx - 0.3, roofY - 0.05, 0, inside, false); // Headliner.
    // Seen from the driver's seat (the outside is hidden there): the bonnet ahead and the windscreen pillars.
    box(L * 0.3, 0.05, Wd * 0.86, paint, dashX + 0.15 + L * 0.15, belt + 0.06, 0, inside, false);
    for (const sd of [-1, 1]) { const pil = new X.Mesh(new X.BoxGeometry(Math.hypot(fb[0] - fa[0], fb[1] - fa[1]), 0.07, 0.09), black); pil.position.set((fa[0] + fb[0]) / 2, (fa[1] + fb[1]) / 2, sd * (cabW / 2 - 0.06)); pil.rotation.z = Math.atan2(fb[1] - fa[1], fb[0] - fa[0]); inside.add(pil); }
    if (M.cage) { const cm = std({ color: '#c8ccd2', metalness: 0.7, roughness: 0.3 }); for (const sd of [-1, 1]) { box(0.05, roofY - belt + 0.2, 0.05, cm, mx - 0.25, (roofY + belt) / 2 - 0.1, sd * (cabW / 2 - 0.12), inside, false); } box(0.05, 0.05, cabW - 0.2, cm, mx - 0.25, roofY - 0.16, 0, inside, false); }
    // Bonnet scoop, wings.
    if (M.scoop) box(0.7, 0.1, 0.55, black, L * 0.2, top[4][1] + 0.04, 0);
    const wingM = M.wing === 'big' || M.wing === 'gt' ? carbon : paint;
    const tailTop = Math.max(top[1][1], top[2][1]);
    if (M.wing === 'duck') extrude([[0, 0], [0.22, 0], [0.24, 0.05], [0.02, 0.06]], Wd * 0.86, 0.015, paint, body).position.set(top[0][0] + 0.02, tailTop - 0.02, 0);
    else if (M.wing === 'small') extrude([[0, 0], [0.28, 0.01], [0.3, 0.045], [0.02, 0.06]], Wd * 0.8, 0.015, paint, body).position.set(top[0][0] + 0.06, tailTop + 0.08, 0);
    else if (M.wing) {
      const hgt = M.wing === 'big' ? 0.38 : M.wing === 'gt' ? 0.26 : 0.2, chord = M.wing === 'big' ? 0.4 : 0.32;
      extrude([[0, 0], [chord, 0.02], [chord + 0.02, 0.06], [0.03, 0.08]], M.wing === 'big' ? Wd * 1.02 : Wd * 0.9, 0.015, wingM, body).position.set(top[0][0] + 0.04, tailTop + hgt, 0);
      for (const sd of [-1, 1]) box(0.08, hgt, 0.04, wingM, top[0][0] + 0.2, tailTop + hgt / 2, sd * Wd * 0.32);
      if (M.wing !== 'hoop') for (const sd of [-1, 1]) box(chord + 0.08, 0.2, 0.02, wingM, top[0][0] + 0.06 + chord / 2, tailTop + hgt + 0.04, sd * (M.wing === 'big' ? Wd * 0.51 : Wd * 0.45));
    }
    if (M.wide) { box(0.3, 0.03, Wd * 1.02, carbon, L * 0.5 - 0.02, 0.24, 0); for (const sd of [-1, 1]) box(0.18, 0.02, 0.2, carbon, L * 0.46, 0.4, sd * Wd * 0.46); }
    // Lights.
    const ly = top[top.length - 3][1] - 0.08, fx = edgeX(out, ly, 1), bx = edgeX(out, ly + 0.06, -1);
    const headM = std({ color: '#fffbe6', emissive: '#fff4c8', emissiveIntensity: 0.6, roughness: 0.2 });
    const tailM = std({ color: '#7a0d16', emissive: '#ff1a2a', emissiveIntensity: 0.35, roughness: 0.3 });
    const parts = { headM, tailM, pops: [] };
    for (const z of [-1, 1]) {
      if (M.popups) { const pp = new X.Group(); pp.position.set(fx - 0.35, top[top.length - 4][1] - 0.02, z * Wd * 0.3); const lid = new X.Mesh(new X.BoxGeometry(0.34, 0.05, 0.38), paint); lid.position.set(-0.17, 0, 0); pp.add(lid); const lens = new X.Mesh(new X.BoxGeometry(0.04, 0.16, 0.32), headM); lens.position.set(0, -0.09, 0); pp.add(lens); body.add(pp); parts.pops.push(pp); box(0.06, 0.08, Wd * 0.22, std({ color: '#ffb000', emissive: '#ff9000', emissiveIntensity: 0.3 }), fx + 0.02, ly - 0.05, z * Wd * 0.33); }
      else box(0.1, M.shape === 'spirit' ? 0.08 : 0.12, Wd * 0.22, headM, fx + 0.03, ly, z * Wd * 0.32);
      box(0.1, 0.12, Wd * 0.26, tailM, bx - 0.03, ly + 0.08, z * Wd * 0.3);
      box(0.16, 0.09, 0.12, paint, edgeX(cab, belt + 0.06, 1) - 0.12, belt + 0.1, z * (cabW / 2 + 0.1)); // Mirror.
    }
    box(0.08, 0.13, Wd * 0.4, black, edgeX(out, ly - 0.16, 1) + 0.03, ly - 0.16, 0); // Grille.
    const pl = new X.Mesh(new X.PlaneGeometry(0.52, 0.13), std({ map: plate(car.name.split(' ').pop().slice(0, 3) + '-' + (car.hp % 97 + 10)), roughness: 0.6 }));
    pl.rotation.y = -Math.PI / 2; pl.position.set(edgeX(out, ly - 0.1, -1) - 0.09, ly - 0.1, 0); body.add(pl);
    const pipeM = std({ color: '#b0b5bd', metalness: 0.9, roughness: 0.25 });
    const px = edgeX(out, 0.34, -1) - 0.04, pz = car.eng === 'v8' ? [-Wd * 0.3, Wd * 0.3] : [Wd * 0.3];
    parts.pipes = pz.map((z) => { const p = new X.Mesh(new X.CylinderGeometry(0.055, 0.055, 0.22, 10), pipeM); p.rotation.z = Math.PI / 2; p.position.set(px, 0.32, z); body.add(p); return new X.Vector3(px - 0.1, 0.32, z); });
    // Brake glow, exhaust flame.
    const glowM = new X.SpriteMaterial({ map: G.tex.glow, color: '#ff2030', transparent: true, opacity: 0, depthWrite: false, blending: X.AdditiveBlending, toneMapped: false });
    for (const z of [-1, 1]) { const s = new X.Sprite(glowM); s.scale.set(0.9, 0.55, 1); s.position.set(bx - 0.2, ly + 0.08, z * Wd * 0.3); body.add(s); }
    const flameM = new X.SpriteMaterial({ map: G.tex.flame, transparent: true, opacity: 0, depthWrite: false, blending: X.AdditiveBlending, toneMapped: false });
    parts.flames = parts.pipes.map((p) => { const s = new X.Sprite(flameM); s.scale.set(0.7, 0.35, 1); s.position.copy(p).add(new X.Vector3(-0.25, 0, 0)); body.add(s); return s; });
    parts.flameM = flameM; parts.glowM = glowM;
    const blob = new X.Mesh(new X.PlaneGeometry(L * 1.2, Wd * 1.5), new X.MeshBasicMaterial({ map: G.tex.blob, color: '#000', transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; blob.renderOrder = 2; g.add(blob);
    // Wheels: tyre, rim face, brake disc and caliper. The front pair steers; all roll.
    if (!tyreTex) tyreTex = tex(64, 16, (c) => { c.fillStyle = '#18181b'; c.fillRect(0, 0, 64, 16); c.fillStyle = '#26262a'; for (let i = 0; i < 64; i += 4) c.fillRect(i, 0, 2, 16); }, true);
    const tyreG = new X.CylinderGeometry(wr, wr, 0.26, 24, 1, false); tyreG.rotateX(Math.PI / 2);
    const tyreM = std({ color: '#1a1a1d', roughness: 0.9, map: tyreTex });
    const rimM = new X.MeshStandardMaterial({ map: rimTex(set.rim), color: UD.RIM_COLORS[set.rimColor], metalness: 0.75, roughness: 0.28, transparent: true, alphaTest: 0.5, side: X.DoubleSide });
    const discM = std({ color: '#8e9299', metalness: 0.8, roughness: 0.4 }), calM = std({ color: '#d21a2a', roughness: 0.5 });
    const faceG = new X.CircleGeometry(wr * 0.74, 24);
    const discG = new X.CylinderGeometry(wr * 0.58, wr * 0.58, 0.03, 18); discG.rotateX(Math.PI / 2);
    const wheels = [], fronts = [], piv = [];
    const track = Wd / 2 - 0.13 + (M.wide ? 0.06 : 0);
    for (const [ax, front] of [[fw, true], [rw, false]]) for (const sd of [-1, 1]) {
      const pv = new X.Group(); pv.position.set(ax, wr, sd * track);
      const w = new X.Group(); const t = new X.Mesh(tyreG, tyreM); t.castShadow = true; w.add(t);
      const face = new X.Mesh(faceG, rimM); face.position.z = sd * 0.125; face.rotation.y = sd > 0 ? 0 : Math.PI; w.add(face);
      const inner = new X.Mesh(faceG, black); inner.position.z = sd * 0.03; inner.rotation.y = sd > 0 ? 0 : Math.PI; w.add(inner);
      pv.add(w);
      const disc = new X.Mesh(discG, discM); disc.position.z = sd * 0.07; pv.add(disc);
      const cal = new X.Mesh(new X.BoxGeometry(0.12, 0.16, 0.06), calM); cal.position.set(-0.1, 0.1, sd * 0.09); pv.add(cal);
      g.add(pv); wheels.push(w); piv.push(pv); if (front) fronts.push(pv);
    }
    return Object.assign(parts, { g, body, wheels, fronts, piv, inside, wpiv, wr, L, Wd, M, cabW, belt, roofY, mx, dashX, set, car });
  }
  G.buildCar = (car, set) => { X = G.X; return buildCar(car, set); };

  // Ride height, steering, rolling wheels, body lean, lights.
  G.poseCar = (m, c, dt, night) => {
    m.g.position.set(c.x, (c.z || 0), c.y); m.g.rotation.y = -c.h;
    // Follow the slope of the ground.
    if (c.gx !== undefined) { const fx = Math.cos(c.h), fy = Math.sin(c.h); const pitch = Math.atan(c.gx * fx + c.gy * fy), roll = Math.atan(-c.gx * fy + c.gy * fx); m.g.rotation.order = 'YXZ'; m.g.rotation.z = pitch; m.g.rotation.x = -roll; }
    const steer = c.steer || 0;
    for (const f of m.fronts) f.rotation.y = -steer;
    const rf = c.wheelF ?? c.wheel ?? 0, rr = c.wheelR ?? c.wheel ?? 0;
    m.wheels.forEach((w, i) => { w.rotation.z = -(i < 2 ? rf : rr); });
    if (m.wpiv) m.wpiv.rotation.x = -steer * 3;
    const drop = UD.TUNE.height.val[m.set.height] - UD.PARTS.suspension.drop[m.set.suspension || 0];
    m.body.position.y = drop; for (const p of m.piv) p.position.y = m.wr;
    m.body.rotation.x = (c.roll || 0) * 0.9; m.body.rotation.z = -(c.pitch || 0) * 0.9;
    const brake = (c.brake || 0) > 0.1 || c.hand;
    m.tailM.emissiveIntensity = brake ? 2.2 : night ? 1 : 0.35; m.glowM.opacity = brake ? 0.9 : night ? 0.3 : 0;
    m.headM.emissiveIntensity = night ? 3 : 0.6;
    for (const p of m.pops) p.rotation.z += ((night ? 0.9 : 0) - p.rotation.z) * Math.min(1, dt * 6);
    if (m.flameT > 0) { m.flameT -= dt; m.flameM.opacity = clamp(m.flameT * 10, 0, 1); for (const f of m.flames) f.scale.set(0.5 + Math.random() * 0.5, 0.3 + Math.random() * 0.15, 1); } else m.flameM.opacity = 0;
  };

  /* ---------- The garage studio ---------- */
  G.makeGarage = () => {
    X = G.X;
    const S = new X.Scene();
    S.add(new X.HemisphereLight('#e8e6ff', '#22202a', 0.9));
    const key = new X.DirectionalLight('#ffffff', 2.4); key.position.set(4, 9, 5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 }); S.add(key);
    const rim = new X.DirectionalLight('#ff3a55', 2.4); rim.position.set(-6, 3, -4); S.add(rim);
    const rim2 = new X.DirectionalLight('#4fb8ff', 1.6); rim2.position.set(7, 2, -5); S.add(rim2);
    const env = new X.Scene();
    env.add(new X.Mesh(new X.SphereGeometry(30, 24, 12), new X.MeshBasicMaterial({ color: '#101016', side: X.BackSide })));
    const panel = (w, h, c, x, y, z) => { const m = new X.Mesh(new X.PlaneGeometry(w, h), new X.MeshBasicMaterial({ color: c, side: X.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    panel(18, 7, new X.Color(5, 5, 5.4), 0, 15, 5); panel(10, 5, new X.Color(3, 3, 3.3), 14, 6, 9);
    panel(30, 1.4, new X.Color(4.5, 0.6, 1), -12, 3, -12); panel(30, 1.4, new X.Color(0.8, 2.2, 4), 13, 2, -11);
    try { const pm = new X.PMREMGenerator(G.R); S.environment = pm.fromScene(env, 0.035).texture; pm.dispose(); } catch (e) { /* no reflections */ }
    const floor = new X.Mesh(new X.CircleGeometry(30, 48), std({ color: '#121216', roughness: 0.35, metalness: 0.4 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; S.add(floor);
    const disk = new X.Mesh(new X.CylinderGeometry(3.4, 3.5, 0.12, 64), std({ color: '#1c1c22', roughness: 0.25, metalness: 0.6 })); disk.position.y = 0.06; disk.receiveShadow = true; S.add(disk);
    const ring = new X.Mesh(new X.TorusGeometry(3.45, 0.04, 8, 96), new X.MeshBasicMaterial({ color: '#ff2a4a', toneMapped: false })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.12; S.add(ring);
    // Light bars on the back wall.
    for (let i = -3; i <= 3; i++) { const b = new X.Mesh(new X.BoxGeometry(0.12, 5, 0.12), new X.MeshBasicMaterial({ color: i % 2 ? '#ff2a4a' : '#e8ecf4', toneMapped: false })); b.position.set(i * 2.6, 2.5, -9); S.add(b); }
    const wall = new X.Mesh(new X.PlaneGeometry(40, 12), std({ color: '#0e0e12', roughness: 0.9 })); wall.position.set(0, 6, -9.2); S.add(wall);
    const cam = new X.PerspectiveCamera(34, G.W / G.H, 0.1, 100);
    const holder = new X.Group(); holder.position.y = 0.12; S.add(holder);
    G.garage = { scene: S, cam, holder, car: null };
  };
  // Draws the garage: the car on the turntable; yaw/pitch/zoom from dragging; shift moves the car left on screen.
  G.drawGarage = (ctx, model, yaw, pitch, zoom, shiftX = 0) => {
    const gar = G.garage;
    if (gar.car !== model) { if (gar.car) gar.holder.remove(gar.car.g); gar.holder.add(model.g); gar.car = model; }
    model.g.position.set(0, 0, 0); model.g.rotation.set(0, 0, 0); model.body.rotation.set(0, 0, 0);
    G.poseCar(model, { x: 0, y: 0, z: 0, h: 0, steer: Math.sin(performance.now() / 900) * 0.25, wheelF: 0, wheelR: 0, roll: 0, pitch: 0 }, 1 / 60, false);
    model.g.position.y = 0.12;
    gar.holder.rotation.y = yaw;
    const d = lerp(10.5, 5.5, zoom), c = gar.cam;
    c.position.set(Math.sin(0.6) * d * Math.cos(pitch), 1 + d * Math.sin(pitch), Math.cos(0.6) * d * Math.cos(pitch));
    c.lookAt(0, 0.7, 0);
    c.setViewOffset(G.W, G.H, shiftX, 0, G.W, G.H);
    const exp = G.R.toneMappingExposure; G.R.toneMappingExposure = 1.15;
    G.draw(ctx, gar.scene, c);
    G.R.toneMappingExposure = exp;
  };

  /* ---------- Cameras ---------- */
  const CAMS = ['chase', 'close', 'hood', 'cockpit', 'cinema'];
  G.CAMS = CAMS;
  const cs = { yaw: 0, pos: null, look: null, cinT: 0, cinK: 0, fov: 62, shake: 0 };
  G.resetCam = () => { cs.pos = null; cs.cinT = 0; };
  G.shake = (k) => { cs.shake = Math.max(cs.shake, k); };
  function camera(mode, c, m, dt) {
    const cam = G.cam, V = new X.Vector3();
    const sp = Math.hypot(c.vx || 0, c.vy || 0), velA = Math.atan2(c.vy || 0, c.vx || 0);
    const want = sp > 3 && (c.u === undefined || c.u > -0.5) ? velA : c.h + (c.u < -0.5 ? 0 : 0);
    let dy = wrap(want - cs.yaw); cs.yaw += dy * Math.min(1, dt * (mode === 'close' ? 4 : 3));
    // Halfway between where the car points and where it goes: drifts show the angle without the camera swinging round.
    const yaw = cs.yaw + wrap(c.h - cs.yaw) * 0.35;
    const z = c.z || 0;
    let pos, look, fov = 62 + clamp(sp * 3.6 - 60, 0, 140) * 0.09;
    if (mode === 'chase' || mode === 'close') {
      const d = mode === 'chase' ? 6.6 : 4.6, h = mode === 'chase' ? 2.3 : 1.55;
      pos = new X.Vector3(c.x - Math.cos(yaw) * d, z + h, c.y - Math.sin(yaw) * d);
      look = new X.Vector3(c.x + Math.cos(yaw) * 2.5, z + 0.9, c.y + Math.sin(yaw) * 2.5);
      // Don't go through walls or the hillside: keep above the ground there.
      if (G.terrainAt) pos.y = Math.max(pos.y, G.terrainAt(pos.x, pos.z) + 1.2);
      if (G.map && G.map.indoor) pos.y = Math.min(pos.y, 2.6);
    } else if (mode === 'hood' || mode === 'cockpit') {
      m.body.updateWorldMatrix(true, false);
      const local = mode === 'hood' ? new X.Vector3(m.dashX + 0.35, m.belt + 0.32, 0) : new X.Vector3(m.mx - 0.32, Math.min(m.belt + 0.3, m.roofY - 0.2), m.cabW * 0.27);
      pos = local.clone().applyMatrix4(m.body.matrixWorld);
      look = new X.Vector3(1.5 + local.x, local.y - (mode === 'hood' ? 0.15 : 0.1), local.z).applyMatrix4(m.body.matrixWorld);
      fov = mode === 'cockpit' ? 70 : 66;
      cs.pos = pos.clone(); cs.look = look.clone();
    } else { // Cinematic: a different shot every few seconds.
      cs.cinT -= dt;
      if (cs.cinT <= 0) { cs.cinT = 4.5; cs.cinK = (cs.cinK + 1) % 4; cs.fixed = new X.Vector3(c.x + Math.cos(c.h) * 30 + Math.cos(c.h + 1.57) * 7, z + 1.3, c.y + Math.sin(c.h) * 30 + Math.sin(c.h + 1.57) * 7); if (G.terrainAt) cs.fixed.y = G.terrainAt(cs.fixed.x, cs.fixed.z) + 1.5; }
      const k = cs.cinK, t = performance.now() / 1000;
      if (k === 0) { pos = new X.Vector3(c.x + Math.cos(c.h + 1.9) * 5, z + 0.6, c.y + Math.sin(c.h + 1.9) * 5); look = new X.Vector3(c.x, z + 0.6, c.y); fov = 52; }
      else if (k === 1) { pos = cs.fixed.clone(); look = new X.Vector3(c.x, z + 0.8, c.y); fov = clamp(70 - Math.hypot(c.x - pos.x, c.y - pos.z) * 0.6, 18, 60); }
      else if (k === 2) { pos = new X.Vector3(c.x + Math.cos(t * 0.3) * 12, z + 8, c.y + Math.sin(t * 0.3) * 12); look = new X.Vector3(c.x, z, c.y); fov = 50; }
      else { pos = new X.Vector3(c.x + Math.cos(c.h) * 7, z + 1.0, c.y + Math.sin(c.h) * 7); look = new X.Vector3(c.x, z + 0.7, c.y); fov = 58; }
      if (G.terrainAt) pos.y = Math.max(pos.y, G.terrainAt(pos.x, pos.z) + 0.8);
      if (G.map && G.map.indoor) pos.y = Math.min(pos.y, 2.6);
      cs.pos = pos.clone(); cs.look = look.clone();
    }
    if (mode === 'chase' || mode === 'close') {
      if (!cs.pos || cs.mode !== mode) { cs.pos = pos.clone(); cs.look = look.clone(); }
      cs.pos.lerp(pos, Math.min(1, dt * 9)); cs.look.lerp(look, Math.min(1, dt * 12));
    }
    cs.mode = mode;
    cs.fov += (fov - cs.fov) * Math.min(1, dt * 4);
    cam.position.copy(cs.pos); cam.lookAt(cs.look);
    if (cs.shake > 0) { cam.position.x += (Math.random() - 0.5) * cs.shake * 0.4; cam.position.y += (Math.random() - 0.5) * cs.shake * 0.3; cs.shake = Math.max(0, cs.shake - dt * 3); }
    if (Math.abs(cam.fov - cs.fov) > 0.05) { cam.fov = cs.fov; cam.updateProjectionMatrix(); }
    // Inside the car: hide the body so it doesn't block the view (the dashboard and cage stay).
    m.inCar = mode === 'cockpit';
    void V;
  }

  /* ---------- Effects from the cars ---------- */
  function wheelWorld(c, lx, lz) { const fx = Math.cos(c.h), fy = Math.sin(c.h); return [c.x + fx * lx - fy * lz, c.y + fy * lx + fx * lz]; }
  function emit(c, m, dt, wet) {
    const fx = Math.cos(c.h), fy = Math.sin(c.h);
    const rearSlip = c.slipR !== undefined ? c.slipR : (c.drifting ? 6 : 0);
    const z = c.z || 0, rwx = m.M.rw * m.L, fwx = m.M.fw * m.L, tw = m.Wd / 2 - 0.13;
    c.markT = c.markT || [null, null, null, null];
    const surf = c.surface || 'asphalt', dirt = surf === 'grass';
    const wheelsOn = [[rwx, -tw, rearSlip, 2], [rwx, tw, rearSlip, 3], [fwx, -tw, (c.slipF || 0) + (c.hand ? 0 : 0), 0], [fwx, tw, c.slipF || 0, 1]];
    for (const [lx, lz, slip, k] of wheelsOn) {
      const [x, y] = wheelWorld(c, lx, lz);
      const marking = slip > 2.6 && !dirt;
      const prev = c.markT[k];
      if (marking && prev) { const d = Math.hypot(x - prev[0], y - prev[1]); if (d > 0.35) { G.mark(prev[0], prev[1], prev[2], x, y, z, 0.24, clamp((slip - 2.6) / 6, 0.25, 0.85)); c.markT[k] = [x, y, z]; } }
      else c.markT[k] = marking ? [x, y, z] : null;
      if (k >= 2 && slip > 3.5 && Math.random() < dt * (dirt ? 40 : 55) * clamp((slip - 3.5) / 8, 0.25, 1.2) * (c.spec ? c.spec.smoke : 1)) {
        const sz = dirt ? 1.2 : 1 + clamp(slip / 14, 0, 1.4);
        G.puff(x - fx * 0.3, y - fy * 0.3, z + 0.3, (c.vx || 0) * 0.25 + (Math.random() - 0.5) * 2, (c.vy || 0) * 0.25 + (Math.random() - 0.5) * 2, sz, 1.4 + Math.random() * 1.6 * (wet ? 0.4 : 1), dirt ? 0.7 : wet ? 0.5 : 1);
      }
      if (wet && k >= 2 && Math.hypot(c.vx || 0, c.vy || 0) > 10 && Math.random() < dt * 20) G.puff(x - fx * 0.6, y - fy * 0.6, z + 0.2, (c.vx || 0) * 0.6, (c.vy || 0) * 0.6, 0.6, 0.5, 0.45);
    }
    // Sparks where the car scrapes a wall.
    if (c.contact && (c.scrape > 2 || c.hit > 1.5)) { const n = Math.min(14, Math.round((c.scrape + c.hit * 2) * 0.8)); G.spark(c.contact.x, c.contact.y, z, (c.vx || 0) * 0.5 + c.contact.nx * 2, (c.vy || 0) * 0.5 + c.contact.ny * 2, n); }
    // Exhaust pops.
    if (c.events && c.events.includes('pop')) m.flameT = 0.09;
    if (c.events && c.events.includes('shift') && c.throttle > 0.7) m.flameT = 0.07;
  }

  /* ---------- A frame ---------- */
  G.frame = (ctx, s) => {
    X = G.X;
    const dt = Math.min(0.05, s.dt), night = G.night > 0.4;
    const p = s.player;
    for (const o of s.cars) { G.poseCar(o.model, o.car, dt, night); if (!s.paused) emit(o.car, o.model, dt, G.wet > 0.5); o.model.g.visible = true; }
    camera(s.cam, p.car, p.model, dt);
    // In the cockpit, hide the outside of the player's car except the cabin bits.
    p.model.body.children.forEach((ch) => { if (ch !== p.model.inside) ch.visible = !p.model.inCar; });
    // Sun shadows follow the car; the headlights point where it points.
    const c = p.car, z = c.z || 0;
    const sd = G.sunDir || new X.Vector3(0.4, 1, 0.3);
    G.sun.position.set(c.x + sd.x * 120, z + sd.y * 120, c.y + sd.z * 120); G.sun.target.position.set(c.x, z, c.y); G.sun.target.updateMatrixWorld();
    G.head.position.set(c.x + Math.cos(c.h) * 1.8, z + 0.9, c.y + Math.sin(c.h) * 1.8);
    G.head.target.position.set(c.x + Math.cos(c.h) * 22, z - 1, c.y + Math.sin(c.h) * 22); G.head.target.updateMatrixWorld();
    if (G.sky) G.sky.position.copy(G.cam.position);
    if (G.secrets) { const t = performance.now() / 600; G.secrets.forEach((g) => { g.rotation.y = t; g.children[0].position.y = Math.sin(t * 1.3) * 0.15; }); }
    if (G.tlights) { const ph = Math.floor(performance.now() / 6000) % 2; G.tlights.forEach((l) => l.m.emissive.set(l.phase === ph ? '#20ff60' : '#ff2020')); }
    if (G.cones && G.cones.dirty) G.cones.update();
    G.stepFx(s.paused ? 0 : dt, G.cam.position);
    G.draw(ctx);
    // Motion blur at speed: the picture drawn again, a little bigger and see-through (a zoom blur).
    if (s.blur && s.speed > 25) {
      const k = clamp((s.speed - 25) / 40, 0, 1) * 0.22, e = 6 + k * 40;
      ctx.globalAlpha = k; ctx.drawImage(G.R.domElement, -e, -e * G.H / G.W, G.W + 2 * e, G.H + 2 * e * G.H / G.W); ctx.globalAlpha = 1;
    }
  };
})();
