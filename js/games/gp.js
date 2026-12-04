/* Apex GP. Loaded on demand by js/arcade.js the first time the game is opened.
   A 3D open-wheel racing game: 5 laps against 7 computer cars on one of 3 made-up tracks, or a 3-lap Time Trial alone.
   Drawn with three.js (js/vendor, only downloaded for the 3D games); the picture is copied onto the arcade's canvas.

   How it works, in short:
   - Each track is a closed line of points 2 m apart, made from a list of corners with a radius each (a rounded polygon).
     For every point the game knows the direction, how much the road bends, how wide it is and where the walls are.
   - A car's place on the track is s (metres along the line) and d (metres to the right of the middle).
   - Your car is driven by real-ish physics in metres and seconds: engine power, air drag, brakes, and tyres that only grip
     so much in a corner (more at high speed, from the wings). Ask for more and the car slides wide and loses speed.
   - The computer cars follow a racing line worked out from the track (the smoothest line between the edges) at the fastest
     speed the tyres allow, brake in time for corners, pass slower cars, use the slipstream, wear their tyres and stop
     in the pits once. They always drive on Hard, but they can make a mistake.
   - Tyres wear a little every metre (more when they slide). Worn tyres grip less. The pit lane runs along the main straight:
     drive in, the car stops at its box by itself, the crew changes the tyres, and you drive out (80 km/h limit).
   - The leaderboard keeps your fastest lap on each track (in hundredths of a second), one board per track:
     gpharbour, gpvalley and gpdunes in leaderboard/worker.js. A lap where you cut the track (all wheels past the kerb)
     does not count as a best lap. */
(() => {
  const { ctx, C, clamp, font, setScore, over, sfx } = Arcade;

  let T = null, failed = false;
  const here = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : (typeof location !== 'undefined' ? location.href : '');
  if (!window.GP_NO_3D) import(new URL('../vendor/three.module.min.js', here).href).then((m) => { T = m; }, () => { failed = true; });

  const W = 400, H = 640, TAU = Math.PI * 2, DS = 2, G = 9.81;
  const LAPS = 5, TT_LAPS = 3;
  const lerp = (a, b, k) => a + (b - a) * k;
  const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const ease = (k) => k * k * (3 - 2 * k);
  const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams('');
  // Christmas look: 1 December to 6 January, or ?xmas on the address (?xmas=off hides it).
  const XMAS = (() => {
    const q = params.get('xmas');
    if (q === 'off') return false;
    if (q !== null) return true;
    const d = new Date(), m = d.getMonth();
    return m === 11 || (m === 0 && d.getDate() <= 6);
  })();
  const TOUCH = typeof matchMedia === 'function' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);
  // A lap time in hundredths of a second, as 1:12.34.
  const fmtLap = (cs) => { if (cs == null || !isFinite(cs)) return '-:--.--'; cs = Math.max(0, Math.round(cs)); const m = Math.floor(cs / 6000), s = Math.floor(cs / 100) % 60, h = cs % 100; return m + ':' + String(s).padStart(2, '0') + '.' + String(h).padStart(2, '0'); };
  const fmtT = (sec) => fmtLap(sec * 100);

  /* ---------- Car performance (shared by you and the computer cars) ----------
     Speeds in m/s (92 m/s is 331 km/h). */
  const POWER = 700;            // Engine: the most it can speed the car up at a given speed is POWER / speed (m/s²).
  const TRACTION = 11.5;        // ...but never more than this (the rear tyres would just spin).
  const DRAG = POWER / (92 * 92 * 92); // Air drag, so the top speed is 92 m/s.
  const engine = (v) => Math.min(TRACTION, POWER / Math.max(v, 4));
  const brakes = (v) => G * (1.8 + 0.0004 * v * v);        // Braking gets stronger with speed (the wings push the car down).
  const cornering = (v) => G * (1.55 + 0.00035 * v * v);   // The sideways grip, also more with speed.
  // Grip left in tyres worn by w (0 = new, 1 = a full race on one set). Slowly at first, then a "cliff".
  const tyreGrip = (w) => (w < 0.6 ? 1 - 0.1 * w : Math.max(0.35, 1 - 0.06 - 1.5 * (w - 0.6) * (w - 0.6)));
  const WHEELBASE = 3.0, CAR_W = 2.0, PIT_SPEED = 22.2; // 80 km/h in the pit lane.

  /* ---------- The tracks ----------
     poly: the corners as [x, z, radius] in metres. The road is straight between them and a circle arc of that radius round
     each one. The start line is `start` of the way along the edge from corner 0 to corner 1 (the main straight). */
  const TRACKS = [
    {
      id: 'harbour', board: 'gpharbour', name: 'Harbour City', blurb: 'Street track by the sea. Walls close to the road, a tunnel and a hairpin.',
      poly: [[0, 0, 36], [520, 0, 30], [560, -170, 140], [500, -330, 40], [330, -360, 30], [300, -470, 28], [420, -520, 14], [250, -560, 30], [60, -600, 240], [-180, -560, 60], [-250, -450, 22], [-200, -400, 22], [-260, -320, 40], [-200, -200, 26], [-280, -110, 34]],
      start: 0.55, width: 11, pitSide: 1, theme: 'street', wear: 1, tunnel: [0.585, 0.7],
    },
    {
      id: 'valley', board: 'gpvalley', name: 'Pine Valley', blurb: 'Fast forest track in the hills. Long straights and sweeping bends.',
      poly: [[0, 0, 26], [900, 0, 90], [1080, -160, 120], [960, -360, 150], [1100, -560, 60], [900, -700, 300], [200, -760, 18], [340, -560, 70], [150, -420, 45], [-60, -420, 110]],
      start: 0.6, width: 14, pitSide: 1, theme: 'forest', wear: 1,
    },
    {
      id: 'dunes', board: 'gpdunes', name: 'Dune Lights', blurb: 'Desert track at night under floodlights. Big braking zones, hard on tyres.',
      poly: [[0, 0, 22], [950, 0, 22], [980, -300, 60], [800, -380, 35], [820, -600, 18], [360, -600, 30], [300, -650, 30], [100, -650, 60], [-140, -620, 40], [-80, -420, 40], [-280, -300, 130]],
      start: 0.62, width: 15, pitSide: 1, theme: 'desert', wear: 1.25,
    },
  ];

  // The rounded polygon as points about DS apart (first point: the start of corner 0's arc).
  function outline(poly) {
    const n = poly.length, out = [];
    const C2 = poly.map(([x, z, r], i) => {
      const a = poly[(i + n - 1) % n], b = poly[(i + 1) % n];
      const l1 = Math.hypot(x - a[0], z - a[1]), l2 = Math.hypot(b[0] - x, b[1] - z);
      const d1 = [(x - a[0]) / l1, (z - a[1]) / l1], d2 = [(b[0] - x) / l2, (b[1] - z) / l2];
      const th = Math.atan2(d1[0] * d2[1] - d1[1] * d2[0], d1[0] * d2[0] + d1[1] * d2[1]);
      const t = r * Math.tan(Math.abs(th) / 2);
      return { x, z, r, d1, d2, th, s: [x - d1[0] * t, z - d1[1] * t], e: [x + d2[0] * t, z + d2[1] * t] };
    });
    const edges = [];
    for (let i = 0; i < n; i++) {
      const c = C2[i], nx = C2[(i + 1) % n], sg = Math.sign(c.th);
      const cx = c.s[0] - c.d1[1] * c.r * sg, cz = c.s[1] + c.d1[0] * c.r * sg, a0 = Math.atan2(c.s[1] - cz, c.s[0] - cx);
      const m = Math.max(1, Math.round(Math.abs(c.th) * c.r / 0.5));
      for (let k = 0; k < m; k++) { const a = a0 + c.th * k / m; out.push([cx + Math.cos(a) * c.r, cz + Math.sin(a) * c.r]); }
      edges.push({ from: out.length, a: c.e, b: nx.s });
      const sl = Math.hypot(nx.s[0] - c.e[0], nx.s[1] - c.e[1]), ms = Math.max(1, Math.round(sl / 0.5));
      for (let k = 0; k < ms; k++) out.push([c.e[0] + (nx.s[0] - c.e[0]) * k / ms, c.e[1] + (nx.s[1] - c.e[1]) * k / ms]);
    }
    return { pts: out, edges };
  }

  /* Builds everything the game needs to know about a track. Arrays have one entry per point (N points, DS metres apart).
     x, z: the middle of the road. tx, tz: the direction. k: how much it bends (1/radius, + = to the right).
     wl, wr: how far the walls are, left and right of the middle. kerb: 1 where there are kerbs. line: the racing line
     (metres to the right of the middle). vmax: the fastest the tyres allow on the racing line, braking in time for what comes. */
  function buildTrack(def) {
    const { pts, edges } = outline(def.poly);
    // Start line: part way along the main straight (the edge after corner 0).
    const e0 = edges[0], sx = lerp(e0.a[0], e0.b[0], def.start), sz = lerp(e0.a[1], e0.b[1], def.start);
    let best = 0, bd = 1e18;
    pts.forEach((p, i) => { const d = (p[0] - sx) ** 2 + (p[1] - sz) ** 2; if (d < bd) { bd = d; best = i; } });
    const ring = pts.slice(best).concat(pts.slice(0, best));
    // Even spacing: DS metres between points.
    let total = 0; const cum = [0];
    for (let i = 1; i <= ring.length; i++) { const a = ring[i - 1], b = ring[i % ring.length]; total += Math.hypot(b[0] - a[0], b[1] - a[1]); cum.push(total); }
    const N = Math.round(total / DS), L = N * DS;
    let x = new Float64Array(N), z = new Float64Array(N);
    for (let i = 0, j = 0; i < N; i++) {
      const want = i * total / N;
      while (cum[j + 1] < want) j++;
      const a = ring[j], b = ring[(j + 1) % ring.length], k = (want - cum[j]) / (cum[j + 1] - cum[j] || 1);
      x[i] = lerp(a[0], b[0], k); z[i] = lerp(a[1], b[1], k);
    }
    // Soften the joins between straights and arcs a little.
    for (let pass = 0; pass < 3; pass++) {
      const nx = new Float64Array(N), nz = new Float64Array(N);
      for (let i = 0; i < N; i++) { const a = (i + N - 1) % N, b = (i + 1) % N; nx[i] = (x[a] + 2 * x[i] + x[b]) / 4; nz[i] = (z[a] + 2 * z[i] + z[b]) / 4; }
      x = nx; z = nz;
    }
    const tx = new Float64Array(N), tz = new Float64Array(N), k = new Float64Array(N), ang = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const a = (i + N - 1) % N, b = (i + 1) % N, dx = x[b] - x[a], dz = z[b] - z[a], l = Math.hypot(dx, dz);
      tx[i] = dx / l; tz[i] = dz / l; ang[i] = Math.atan2(tz[i], tx[i]);
    }
    for (let i = 0; i < N; i++) { const a = (i + N - 1) % N, b = (i + 1) % N; k[i] = (tx[a] * tz[b] - tz[a] * tx[b]) / (2 * DS); }
    const hw = def.width / 2;
    const T2 = { def, N, L, x, z, tx, tz, k, ang, hw };

    // Walls: how far out they would like to be (by track style), then pulled in where another part of the track is near.
    const wl = new Float64Array(N), wr = new Float64Array(N), runL = new Uint8Array(N), runR = new Uint8Array(N);
    const kerb = new Uint8Array(N);
    // Kerbs where the road bends (and a little before and after).
    for (let i = 0; i < N; i++) if (Math.abs(k[i]) > 1 / 320) for (let j = -12; j <= 12; j++) kerb[(i + j + N) % N] = 1;
    // Corner strength around each point, to give fast corners more room on the outside.
    for (let i = 0; i < N; i++) {
      let kk = 0; for (let j = -20; j <= 20; j += 2) kk = Math.max(kk, Math.abs(k[(i + j + N) % N]));
      const outSide = k[i] > 0 ? -1 : 1; // Turning right: the outside is on the left.
      let base, extra;
      if (def.theme === 'street') { base = hw + 2.2; extra = kk > 1 / 60 ? 5 : 0; }
      else if (def.theme === 'forest') { base = hw + 14; extra = kk > 1 / 200 ? 10 : 0; }
      else { base = hw + 16; extra = kk > 1 / 200 ? 6 : 0; }
      wl[i] = base + (outSide < 0 ? extra : 0); wr[i] = base + (outSide > 0 ? extra : 0);
      // Runoff kind: 0 = none/paved (street), 1 = grass, 2 = gravel, 3 = painted tarmac.
      if (def.theme === 'street') { runL[i] = runR[i] = 3; }
      else if (def.theme === 'forest') { runL[i] = outSide < 0 && kk > 1 / 260 ? 2 : 1; runR[i] = outSide > 0 && kk > 1 / 260 ? 2 : 1; }
      else { runL[i] = runR[i] = 3; }
    }
    // Keep walls clear of other parts of the track.
    const step = 3;
    for (let i = 0; i < N; i++) {
      const rx = -tz[i], rz = tx[i];
      for (let j = 0; j < N; j += step) {
        let gap = Math.abs(i - j); gap = Math.min(gap, N - gap);
        if (gap < 45) continue;
        const vx = x[j] - x[i], vz = z[j] - z[i];
        if (Math.abs(vx * tx[i] + vz * tz[i]) > 40) continue;
        const a = vx * rx + vz * rz, room = Math.max(hw + 1.5, (Math.abs(a) - hw) * 0.5);
        if (a > 0) wr[i] = Math.min(wr[i], room); else wl[i] = Math.min(wl[i], room);
      }
    }
    // Smooth the walls along the track: the lowest nearby value, then an average, so they never jump in or out.
    const smoothWall = (w) => {
      const m = new Float64Array(N);
      for (let i = 0; i < N; i++) { let v = 1e9; for (let j = -8; j <= 8; j++) v = Math.min(v, w[(i + j + N) % N]); m[i] = v; }
      for (let i = 0; i < N; i++) { let s = 0; for (let j = -6; j <= 6; j++) s += m[(i + j + N) % N]; w[i] = s / 13; }
    };
    smoothWall(wl); smoothWall(wr);

    // The pit lane, along the main straight on pitSide: from 150 m before the start line to 230 m after it.
    const side = def.pitSide, pitIn = N - 75, pitOut = 115, divD = hw + 2.4, laneD = hw + 6.2, boxD = hw + 10, outerD = hw + 12.5;
    const inPitZone = (i) => (i >= pitIn || i <= pitOut);
    const pitK = (i) => { // 0 outside, 1 in the full lane, a ramp at both ends
      const s = i >= pitIn ? i - pitIn : i + (N - pitIn);
      const len = (N - pitIn) + pitOut;
      return clamp(Math.min(s / 18, (len - s) / 18), 0, 1);
    };
    for (let i = 0; i < N; i++) if (inPitZone(i)) {
      const w = side > 0 ? wr : wl, want = lerp(w[i], Math.max(w[i], outerD), pitK(i));
      w[i] = want; (side > 0 ? runR : runL)[i] = 4; // 4 = pit lane tarmac
    }
    // The divider (pit wall) between the track and the pit lane: there except at the entry and exit.
    const div = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (inPitZone(i)) { const s = i >= pitIn ? i - pitIn : i + (N - pitIn), len = (N - pitIn) + pitOut; if (s > 24 && s < len - 24) div[i] = 1; }
    const box = N - 18; // Where the cars stop for new tyres: 36 m before the line.
    Object.assign(T2, { wl, wr, runL, runR, kerb, side, pitIn, pitOut, divD, laneD, boxD, outerD, div, box, inPitZone, pitK });

    // Tunnel (Harbour City): a share of the lap with a roof over it.
    const tun = new Uint8Array(N);
    if (def.tunnel) for (let i = Math.floor(def.tunnel[0] * N); i < def.tunnel[1] * N; i++) tun[i] = 1;
    T2.tun = tun;

    // The racing line: start in the middle, then pull every point toward the straight line between its neighbours
    // (a few metres either way), so the line takes the corners as wide and smooth as the road allows.
    const line = new Float64Array(N), lim = hw - 1.5;
    for (const [span, rounds] of [[16, 120], [8, 120], [4, 120], [2, 60]]) {
      for (let r = 0; r < rounds; r++) for (let i = 0; i < N; i++) {
        const a = (i + N - span) % N, b = (i + span) % N;
        const ax = x[a] - tz[a] * line[a], az = z[a] + tx[a] * line[a], bx = x[b] - tz[b] * line[b], bz = z[b] + tx[b] * line[b];
        const mx = (ax + bx) / 2, mz = (az + bz) / 2, px = x[i] - tz[i] * line[i], pz = z[i] + tx[i] * line[i];
        line[i] = clamp(line[i] + ((mx - px) * -tz[i] + (mz - pz) * tx[i]) * 0.6, -lim, lim);
      }
    }
    // How much the racing line bends, and so how fast it can be driven.
    const lk = new Float64Array(N), vmax = new Float64Array(N);
    const lx = (i) => x[i] - tz[i] * line[i], lz = (i) => z[i] + tx[i] * line[i];
    for (let i = 0; i < N; i++) {
      const a = (i + N - 3) % N, b = (i + 3) % N;
      const ax = lx(a), az = lz(a), px = lx(i), pz = lz(i), bx = lx(b), bz = lz(b);
      const d1x = px - ax, d1z = pz - az, d2x = bx - px, d2z = bz - pz;
      lk[i] = (d1x * d2z - d1z * d2x) / (Math.hypot(d1x, d1z) * Math.hypot(d2x, d2z) * Math.hypot(bx - ax, bz - az) / 2 || 1);
    }
    for (let i = 0; i < N; i++) {
      let kk = 0; for (let j = -2; j <= 2; j++) kk += Math.abs(lk[(i + j + N) % N]); kk /= 5;
      const a1 = 0.00035 * G;
      vmax[i] = kk > a1 + 1e-6 ? Math.min(92, Math.sqrt(1.55 * G / (kk - a1))) : 92;
    }
    T2.line = line; T2.lk = lk;
    T2.corner = Float64Array.from(vmax); // Before braking: the speed each corner itself allows.
    // Brake in time: going backwards round the lap twice, no point may need more braking than the brakes can give.
    for (let pass = 0; pass < 2; pass++) for (let i = N - 1; i >= 0; i--) {
      const nx = (i + 1) % N, v2 = vmax[nx];
      vmax[i] = Math.min(vmax[i], Math.sqrt(v2 * v2 + 2 * brakes(v2) * 0.82 * DS));
    }
    T2.vmax = vmax;
    // The best lap the car could do (accelerating forwards too), for the leaderboard limits and the tests.
    const v = Float64Array.from(vmax);
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < N; i++) {
      const nx = (i + 1) % N, a = engine(v[i]) - DRAG * v[i] * v[i];
      v[nx] = Math.min(v[nx], Math.sqrt(v[i] * v[i] + 2 * Math.max(0, a) * DS));
    }
    let lap = 0; for (let i = 0; i < N; i++) lap += DS / Math.max(5, v[i]);
    T2.ideal = lap; T2.vlap = v;

    // Braking boards (300, 200, 100 m) before every big stop.
    T2.brakeAt = [];
    for (let i = 0; i < N; i++) {
      const before = T2.vlap[(i + N - 1) % N], here2 = T2.vlap[i];
      if (before > 70 && T2.corner[(i + 40) % N] < 45 && here2 < before - 0.3 && !T2.brakeAt.some((b) => Math.abs(b - i) < 120 || N - Math.abs(b - i) < 120)) T2.brakeAt.push(i);
    }
    return T2;
  }

  // Where a point is on the track, starting the search from a nearby index. Returns { i, s, d }.
  function locate(tr, px, pz, near) {
    const N = tr.N;
    let bi = near, bd = 1e18;
    for (let j = -30; j <= 30; j++) {
      const i = (near + j + N) % N, dx = px - tr.x[i], dz = pz - tr.z[i], d = dx * dx + dz * dz;
      if (d < bd) { bd = d; bi = i; }
    }
    const dx = px - tr.x[bi], dz = pz - tr.z[bi];
    const along = dx * tr.tx[bi] + dz * tr.tz[bi], side = dx * -tr.tz[bi] + dz * tr.tx[bi];
    let s = bi * DS + along; s = ((s % tr.L) + tr.L) % tr.L;
    return { i: bi, s, d: side };
  }
  // The point at s metres along, d metres to the right: { x, z, a (direction) }.
  function at(tr, s, d) {
    const N = tr.N, f = ((s % tr.L) + tr.L) % tr.L / DS, i = Math.floor(f) % N, j = (i + 1) % N, k = f - Math.floor(f);
    const cx = lerp(tr.x[i], tr.x[j], k), cz = lerp(tr.z[i], tr.z[j], k);
    const a = tr.ang[i] + wrapA(tr.ang[j] - tr.ang[i]) * k;
    return { x: cx - Math.sin(a) * d, z: cz + Math.cos(a) * d, a, i };
  }
  const wrapS = (v, L) => ((v % L) + L * 1.5) % L - L / 2; // A distance along the lap, between -L/2 and L/2.
  const sample = (arr, s, N) => { const f = ((s / DS) % N + N) % N, i = Math.floor(f), k = f - i; return lerp(arr[i], arr[(i + 1) % N], k); };

  /* ---------- Teams and drivers (all made up) ---------- */
  const TEAMS = [
    { team: 'Vortex', col: '#d7263d', col2: '#f4f4f4', name: 'zoomzak', code: 'ZZK', num: 7 },
    { team: 'Halcyon', col: '#12a4a8', col2: '#16181d', name: 'kurvix', code: 'KRV', num: 11 },
    { team: 'Redline', col: '#ff7a1a', col2: '#1b2a5e', name: 'nitroNils', code: 'NIT', num: 23 },
    { team: 'Aurora', col: '#7b4bff', col2: '#d9dde6', name: 'apexJo', code: 'APX', num: 4 },
    { team: 'Nordwind', col: '#b9c2cc', col2: '#0b8f6a', name: 'dr1ftqueen', code: 'DRQ', num: 31 },
    { team: 'Kestrel', col: '#f2c230', col2: '#16181d', name: 'pitbull99', code: 'PBL', num: 99 },
    { team: 'Monarch', col: '#0f6e4a', col2: '#e9c46a', name: 'slipSam', code: 'SAM', num: 16 },
  ];
  const ME = { team: 'jurtu GP', col: '#2f6bff', col2: '#f3cf7c', name: 'YOU', code: 'YOU', num: 1 };

  // The tracks are worked out the first time each one is needed.
  const BUILT = [];
  const track = (i) => BUILT[i] || (BUILT[i] = buildTrack(TRACKS[i]));
  const store = Arcade.store;
  const saved = (k, d) => { const v = store.get(k); return v === null ? d : v; };

  /* ---------- The game ---------- */
  const game = {
    W, H, color: 'var(--cyan)', title: 'Apex GP', label: 'Best lap', lowerWins: true, quietScore: true, bestLabel: 'Best',
    hint: 'Phone: <b>◀ ▶</b> to steer (the car speeds up by itself) and <b>BRAKE</b> to slow down, or tilt the phone. Computer: <kbd>←</kbd><kbd>→</kbd> or <kbd>A</kbd><kbd>D</kbd> steer, <kbd>↑</kbd>/<kbd>W</kbd> gas, <kbd>↓</kbd>/<kbd>S</kbd> brake, <kbd>C</kbd> camera, <kbd>P</kbd> pause. Drive into the pit lane on the main straight for new tyres.',
    fmt: fmtLap,
    ti: clamp(saved('gptrack', 0), 0, 2),
    mode: saved('gpmode', 0) === 1 ? 'tt' : 'race',
    tilt: saved('gptilt', 0) === 1,
    get boardId() { return TRACKS[this.ti].board; },

    reset() {
      // A friend's challenge link can name the track (&board=gpvalley).
      const b = params.get('board'), i = TRACKS.findIndex((t) => t.board === b);
      if (i >= 0 && !this.usedLink) { this.ti = i; this.usedLink = true; }
      this.phase = 'menu'; this.t = 0; this.clock = 0; this.keys = {}; this.btn = {}; this.view = this.view || 0;
      this.cars = []; this.me = null; this.msgs = []; this.order = []; this.result = null; this.menuT = 0;
      this.bestLap = null; this.shake = 0; this.flash = null;
      setScore('-:--.--');
    },
    stop() { engineSound(0); },

    /* ---------- Starting a race ---------- */
    begin() {
      const tr = this.tr = track(this.ti);
      store.set('gptrack', this.ti); store.set('gpmode', this.mode === 'tt' ? 1 : 0);
      if (Arcade.best) Arcade.best(this.boardId);
      this.t = 0; this.cars = []; this.bestLap = null; this.lightsT = 0; this.lights = 0; this.jump = 0; this.radio = {};
      const mk = (info, ai) => ({
        ...info, ai, s: 0, d: 0, prog: 0, v: 0, x: 0, z: 0, h: 0, th: 0, steer: 0, slip: 0, wear: 0, laps: 0, lapStart: 0, last: null, best: null,
        clean: true, finished: false, finishT: 0, pits: 0, pit: null, idx: 0, pace: 1, top: 1, passD: 0, passT: 0, mistake: 0, sliding: 0, lane: false, wheel: 0, surf: 0, hit: 0,
      });
      if (this.mode === 'tt') {
        const me = this.me = mk(ME, false);
        me.s = tr.L - 160; me.prog = -160; me.d = tr.line[tr.N - 80]; me.v = 50; me.timed = false;
        this.cars.push(me);
        this.phase = 'race'; this.lightsOut = true;
      } else {
        // The computer cars: all fast (Hard), but not all the same. The fastest start at the front.
        const paces = [0.975, 0.97, 0.965, 0.96, 0.955, 0.95, 0.945].map((p) => p + (Math.random() - 0.5) * 0.008);
        const ais = TEAMS.map((t, i) => Object.assign(mk(t, true), { pace: paces[i], top: 1 + (Math.random() - 0.5) * 0.03 }));
        ais.sort(() => Math.random() - 0.5);
        ais.forEach((c, i) => { c.pace = paces[i]; });
        ais.forEach((c) => { c.pitLap = 2 + Math.floor(Math.random() * 2); if (Math.random() < 0.15) c.pitLap = 99; c.stopFor = 2.4 + Math.random() * 0.8; c.err = 0; });
        const me = this.me = mk(ME, false);
        this.cars = ais.concat([me]);
        // The grid: two by two, 8 m apart, the first car 12 m behind the line.
        this.cars.forEach((c, k) => { c.slot = k; c.box = (tr.box + (k - 4) * 6 + tr.N) % tr.N; const back = 12 + k * 8; c.s = tr.L - back; c.prog = -back; c.d = (k % 2 ? 1 : -1) * tr.hw * 0.45; });
        this.phase = 'grid'; this.lightsOut = false; this.gridT = 0;
        this.say('LIGHTS', '5 laps. Wait for the lights to go out!', '#ffd56b');
      }
      for (const c of this.cars) { const p = at(tr, c.s, c.d); c.x = p.x; c.z = p.z; c.h = c.th = p.a; c.idx = p.i; }
      this.me.box = this.me.box ?? tr.box;
      this.camSet = false; this.order = this.cars.slice();
      setScore('-:--.--');
    },
    say(text, sub, color, hold) { Arcade.banner(text, { sub: sub || '', color: color || '#ffd56b', hold: hold || 1300 }); },

    /* ---------- Every step (1/120 s) ---------- */
    update(dt) {
      this.clock += dt; this.menuT += dt;
      this.shake = Math.max(0, this.shake - dt);
      if (this.phase === 'menu' || this.phase === 'results') return;
      const tr = this.tr;
      if (this.phase === 'grid') {
        // The start lights: one more red light every 0.9 s, then all go out after a short random wait.
        this.gridT += dt;
        const n = Math.min(5, Math.floor((this.gridT - 0.8) / 0.9) + 1);
        if (n > this.lights && n >= 1) { this.lights = n; sfx.tone(440, 0.18, 'square', 0.05); }
        if (this.lights === 5 && this.outAt === undefined) this.outAt = this.gridT + 0.6 + Math.random() * 1.2;
        if (this.keys.u && this.lights >= 1 && !this.jump) { this.jump = 1; } // Gas before the lights go out: a jump start.
        if (this.outAt !== undefined && this.gridT >= this.outAt) {
          this.outAt = undefined; this.lights = 0; this.phase = 'race'; this.lightsOut = true; this.t = 0;
          sfx.tone(880, 0.4, 'square', 0.06);
          if (this.jump) this.say('JUMP START', '+5 second penalty', '#ff6b9a', 1500);
          else this.say('GO GO GO!', '', '#b8e65c', 700);
        }
        return;
      }
      this.t += dt;
      const me = this.me;
      // You (or the autopilot after the finish, in the pits, and in tests).
      this.drive(me, dt);
      for (const c of this.cars) if (c.ai) this.aiStep(c, dt);
      this.contacts();
      for (const c of this.cars) this.laps(c);
      // Standings: who is ahead (finished cars by their finish time).
      this.order = this.cars.slice().sort((a, b) => (a.finished && b.finished ? a.finishT - b.finishT : a.finished ? -1 : b.finished ? 1 : b.prog - a.prog));
      if (this.phase === 'done') { this.doneT += dt; if (this.doneT > 3.2) this.showResults(); }
    },

    // Lap counting, lap times and the finish.
    laps(c) {
      const tr = this.tr, total = this.mode === 'tt' ? TT_LAPS : LAPS;
      if (c.finished) return;
      const done = Math.floor(c.prog / tr.L);
      if (this.mode === 'tt' && !c.timed && c.prog >= 0) { c.timed = true; c.lapStart = this.t - c.prog / Math.max(1, c.v); c.clean = true; c.laps = 0; return; }
      if (done > c.laps && c.prog >= 0) {
        const cross = this.t - (c.prog - done * tr.L) / Math.max(1, c.v);
        const lap = cross - c.lapStart;
        c.laps = done; c.last = lap; c.lapStart = cross;
        if (!c.best || lap < c.best) c.best = lap;
        if (c === this.me) {
          if (c.clean && (this.bestLap === null || lap < this.bestLap)) { this.bestLap = lap; setScore(fmtT(lap)); }
          const fast = this.cars.every((o) => o === c || !o.best || o.best >= lap);
          const line = c.clean ? fmtT(lap) : 'Lap deleted (track limits)';
          if (done < total) this.say('LAP ' + (done + 1) + '/' + total, (done + 1 === total ? 'FINAL LAP · ' : '') + 'Last ' + line, c.clean && fast && this.mode === 'race' ? '#c77dff' : '#5ce1e6', 1100);
          c.clean = true;
        }
        if (done >= total) {
          c.finished = true; c.finishT = cross + (c === this.me && this.jump ? 5 : 0);
          if (c === this.me) this.finish();
        }
      }
    },
    finish() {
      this.phase = 'done'; this.doneT = 0;
      const tr = this.tr, total = this.mode === 'tt' ? TT_LAPS : LAPS;
      if (this.mode === 'tt') { this.say('CHEQUERED FLAG', 'Best lap ' + (this.bestLap ? fmtT(this.bestLap) : 'none'), '#ffd56b', 2200); return; }
      // Where everyone ends up: cars still racing get the time they are heading for.
      const res = this.cars.map((c) => {
        let t = c.finishT;
        if (!c.finished) t = this.t + (total * tr.L - c.prog) / Math.max(20, c.prog / Math.max(1, this.t));
        return { c, t };
      }).sort((a, b) => a.t - b.t);
      this.result = res;
      const place = res.findIndex((r) => r.c === this.me) + 1;
      this.finalPlace = place;
      this.say(place === 1 ? 'YOU WIN!' : 'FINISHED P' + place, place <= 3 ? 'On the podium!' : '', place === 1 ? '#ffd56b' : '#5ce1e6', 2400);
      if (place === 1) sfx.win();
    },
    showResults() {
      this.phase = 'results'; this.resT = 0;
      if (this.mode === 'race') {
        const p = this.finalPlace;
        if (p <= 3) Arcade.stat('gppodium');
        if (p === 1) Arcade.stat('gpwin');
        if (p === 1 && !this.me.pits) Arcade.stat('gpnostop');
        const prev = store.get('gp');
        if (prev === null || p < prev) store.set('gp', p);
      }
    },
    end() {
      if (this.phase !== 'results') return;
      const name = TRACKS[this.ti].name, best = this.bestLap;
      const score = best === null ? null : Math.round(best * 100);
      const lapTxt = best === null ? 'No clean lap (all were cut).' : 'Best lap ' + fmtT(best) + '.';
      this.phase = 'over'; if (typeof engineSound === "function") engineSound(0);
      if (this.mode === 'tt') over(score, name + ' time trial. ' + lapTxt, 'TIME TRIAL');
      else {
        const p = this.finalPlace;
        over(score, name + ': P' + p + ' of 8. ' + lapTxt + (this.jump ? ' (+5 s jump start)' : ''), p === 1 ? 'YOU WIN!' : p <= 3 ? 'PODIUM! P' + p : 'FINISHED P' + p);
      }
    },

    /* ---------- Your car ---------- */
    drive(c, dt) {
      const tr = this.tr, N = tr.N;
      let steerIn = 0, gas = 0, brake = 0;
      const autoNow = this.auto || this.phase === 'done' || c.pit;
      if (autoNow) { const a = this.pilot(c); steerIn = a.steer; gas = a.gas; brake = a.brake; }
      else {
        const k = this.keys, b = this.btn;
        steerIn = (k.r || b.R ? 1 : 0) - (k.l || b.L ? 1 : 0);
        if (this.tilt && this.tiltSteer !== undefined && !k.l && !k.r && !b.L && !b.R) steerIn = this.tiltSteer;
        brake = k.d || b.B ? 1 : 0;
        // The gas: held on a computer, by itself on a phone (unless braking).
        gas = this.keyGas ? (k.u ? 1 : 0) : (brake ? 0 : 1);
      }
      // Steering moves smoothly, faster back to the middle.
      const rate = autoNow ? 8 : (Math.sign(steerIn) !== Math.sign(c.steer) ? 7 : 4.5);
      c.steer += clamp(steerIn - c.steer, -rate * dt, rate * dt);
      const v = c.v;
      // The ground under the car.
      const ad = Math.abs(c.d), onSide = c.d > 0 ? 'R' : 'L';
      let grip = 1, drag = 0, bump = 0;
      if (ad > tr.hw) {
        const kerbHere = tr.kerb[c.idx] && ad < tr.hw + 1.3;
        const run = (onSide === 'R' ? tr.runR : tr.runL)[c.idx];
        if (kerbHere) { grip = 0.93; bump = 1; }
        else if (run === 1) { grip = 0.5; drag = 2.5 + 0.004 * v * v; bump = 2; }
        else if (run === 2) { grip = 0.42; drag = 7 + 0.006 * v * v; bump = 3; }
        else if (run === 4) { grip = 1; }
        else grip = 0.9;
      }
      c.surf = bump;
      grip *= tyreGrip(c.wear);
      // Slipstream: close behind another car on a straight, the air drag drops.
      let slip = 1; c.tow = 0;
      if (v > 35) for (const o of this.cars) {
        if (o === c) continue;
        let gap = o.s - c.s; if (gap < -tr.L / 2) gap += tr.L; if (gap > tr.L / 2) gap -= tr.L;
        if (gap > 4 && gap < 38 && Math.abs(o.d - c.d) < 2.2) { const k2 = 1 - gap / 38; slip = Math.min(slip, 1 - 0.38 * k2); c.tow = Math.max(c.tow, k2); }
      }
      // Along the car: engine, drag, rolling, brakes.
      let a = gas * engine(v) * Math.min(1, grip * 1.15) - DRAG * c.top * slip * v * v - 0.12 - drag;
      if (brake) a -= brakes(v) * Math.min(1, grip * 1.05) * brake;
      let nv = Math.max(0, v + a * dt);
      // The pit lane speed limit.
      const inLane = tr.inPitZone(c.idx) && c.d * tr.side > tr.divD + 0.5;
      if (inLane && tr.pitK(c.idx) > 0.5 && nv > PIT_SPEED) nv = Math.max(PIT_SPEED, nv - 18 * dt);
      // Sideways: the wheels ask for a turn, the tyres give what they can.
      const dmax = 0.42 / (1 + nv / 16);
      const latMax = cornering(nv) * grip, rMax = latMax / Math.max(nv, 2);
      let delta = c.steer * dmax;
      // A little help: the wheels never turn much further than the tyres can use.
      const dCap = Math.atan(1.3 * rMax * WHEELBASE / Math.max(nv, 2));
      delta = clamp(delta, -dCap, dCap);
      const rReq = nv * Math.tan(delta) / WHEELBASE, r = clamp(rReq, -rMax, rMax);
      const overAsk = Math.abs(rReq) / rMax - 1;
      c.sliding = Math.max(0, overAsk);
      if (overAsk > 0.1) nv = Math.max(0, nv - nv * 0.25 * (overAsk - 0.1) * dt * 4);
      c.th += r * dt;
      const slipT = overAsk > 0 ? Math.sign(rReq) * Math.min(0.2, overAsk * 0.4) : 0;
      c.slip += (slipT - c.slip) * Math.min(1, 6 * dt);
      if (bump >= 2) c.th += (Math.random() - 0.5) * 0.2 * dt * Math.min(1, nv / 20); // Grass and gravel shake the car about.
      c.h = c.th + c.slip;
      c.v = nv;
      c.x += Math.cos(c.th) * nv * dt; c.z += Math.sin(c.th) * nv * dt;
      // Tyre wear: a bit every metre, more when sliding. None in the Time Trial.
      if (this.mode === 'race') c.wear += nv * dt * (0.24 / tr.L) * tr.def.wear * (1 + c.sliding * 3);
      c.wheel += nv * dt / 0.34;
      this.place(c);
      this.walls(c, inLane);
      // Track limits: all four wheels past the kerb (not in the pit lane) and the lap time won't count.
      if (c === this.me && this.lightsOut && !inLane && Math.abs(c.d) > tr.hw + 2.6 && !tr.inPitZone(c.idx) && c.clean && c.prog > 0) {
        c.clean = false; if (this.phase === 'race') this.say('TRACK LIMITS', 'This lap time won\'t count', '#ff6b9a', 1000);
      }
      if (c === this.me) this.pitStop(c, dt, inLane);
    },
    // Work out s and d (and the lap progress) from x and z.
    place(c) {
      const tr = this.tr, old = c.s, p = locate(tr, c.x, c.z, c.idx);
      c.idx = p.i; c.s = p.s; c.d = p.d;
      let ds = c.s - old; if (ds > tr.L / 2) ds -= tr.L; if (ds < -tr.L / 2) ds += tr.L;
      c.prog += ds;
    },
    // Walls and the pit wall: push the car back and slow it down, more for a hard hit.
    walls(c, inLane) {
      const tr = this.tr, i = c.idx, half = CAR_W / 2 + 0.05;
      let lo = -tr.wl[i] + half, hi = tr.wr[i] - half;
      if (tr.div[i]) {
        // On the track side of the pit wall, or in the lane?
        if (c.lane) { if (tr.side > 0) lo = tr.divD + 0.3 + half; else hi = -tr.divD - 0.3 - half; }
        else if (tr.side > 0) hi = Math.min(hi, tr.divD - 0.3 - half); else lo = Math.max(lo, -tr.divD + 0.3 + half);
      } else c.lane = c.d * tr.side > tr.divD;
      if (c.d < lo || c.d > hi) {
        const into = c.d > hi ? 1 : -1, nd = c.d > hi ? hi : lo;
        const rel = wrapA(c.th - tr.ang[i]), sinr = Math.sin(rel) * into; // How straight into the wall the car is going.
        const p = at(tr, c.s, nd); c.x = p.x; c.z = p.z; c.d = nd;
        if (sinr > 0) {
          const hit = c.v * sinr;
          c.v *= Math.max(0.35, 1 - 1.2 * sinr);
          c.th = tr.ang[i] + rel * 0.25; c.slip *= 0.3;
          if (hit > 3 && c === this.me) { sfx.tone(120, 0.2, 'sawtooth', Math.min(0.09, 0.02 + hit * 0.004), 50); this.shake = Math.min(0.5, hit * 0.03); c.hit = 0.3; }
        }
      }
    },
    // The pit stop: in the lane, the car stops at its box by itself, then the crew fits new tyres.
    pitStop(c, dt, inLane) {
      const tr = this.tr;
      if (!c.pit) {
        if (inLane && !c.pitDone && this.mode === 'race') {
          let toBox = c.box * DS - c.s; if (toBox < -tr.L / 2) toBox += tr.L;
          if (toBox > 0 && toBox < 45) { c.pit = { stage: 'in' }; this.say('PIT STOP', 'The crew is ready', '#5ce1e6', 900); }
        }
        if (!tr.inPitZone(c.idx)) c.pitDone = false;
        return;
      }
      const p = c.pit;
      let toBox = c.box * DS - c.s; if (toBox < -tr.L / 2) toBox += tr.L;
      if (p.stage === 'in' && c.v < 0.4 && Math.abs(toBox) < 1.2) { p.stage = 'stop'; p.t = 0; c.v = 0; sfx.tone(660, 0.1, 'square', 0.05); }
      if (p.stage === 'stop') {
        p.t += dt; c.v = 0;
        if (p.t > 2.6) { c.wear = 0; c.pits++; p.stage = 'out'; sfx.tone(990, 0.15, 'square', 0.05); this.say('GO!', 'New tyres', '#b8e65c', 700); }
      }
      if (p.stage === 'out' && (toBox < -15 || !tr.inPitZone(c.idx))) { c.pit = null; c.pitDone = true; }
    },
    // The autopilot: drives along a line (the racing line, or the pit lane) at the speed the track allows.
    pilot(c) {
      const tr = this.tr;
      const look = Math.max(7, c.v * 0.45);
      let dT = sample(tr.line, c.s + look, tr.N), vT = sample(tr.vmax, c.s + c.v * 0.12, tr.N) * (this.auto ? this.autoPace || 0.985 : 0.9);
      const lane = tr.side * tr.laneD;
      if (c.pit) {
        dT = lane;
        let toBox = c.box * DS - c.s; if (toBox < -tr.L / 2) toBox += tr.L;
        if (c.pit.stage !== 'out' && toBox < 28) dT = tr.side * tr.boxD;
        if (c.pit.stage === 'in') vT = Math.min(PIT_SPEED, Math.sqrt(Math.max(0, 2 * 7 * (toBox - 0.4))));
        else if (c.pit.stage === 'stop') vT = 0;
        else vT = PIT_SPEED;
      } else if (this.auto && this.autoPit && !c.pitDone && this.mode === 'race' && c.laps === this.autoPit - 1 && c.prog > 0) {
        // Tests: head for the pit lane at the end of the chosen lap.
        const toIn = ((tr.pitIn * DS - c.s) % tr.L + tr.L) % tr.L;
        if (toIn < 160 || tr.inPitZone(c.idx)) { dT = lane; vT = Math.min(vT, tr.inPitZone(c.idx) ? PIT_SPEED : 40); }
      } else if (tr.inPitZone(c.idx) && c.lane) { dT = lane; vT = PIT_SPEED; }
      const p = at(tr, c.s + look, dT);
      const alpha = wrapA(Math.atan2(p.z - c.z, p.x - c.x) - c.th);
      const dist = Math.hypot(p.x - c.x, p.z - c.z);
      const delta = Math.atan(2 * WHEELBASE * Math.sin(alpha) / Math.max(dist, 1));
      const dmax = 0.42 / (1 + c.v / 16);
      const steer = clamp(delta / dmax, -1, 1);
      if (c.v > vT + 0.3) return { steer, gas: 0, brake: clamp((c.v - vT) / 2.5, 0.2, 1) };
      return { steer, gas: c.v < vT - 0.3 ? 1 : 0.5, brake: 0 };
    },

    /* ---------- The computer cars ---------- */
    aiStep(c, dt) {
      const tr = this.tr, N = tr.N, hw = tr.hw;
      if (c.finished && this.mode === 'race') { /* A cool-down lap: keep driving a little slower. */ }
      const grip = Math.sqrt(tyreGrip(c.wear));
      let want = sample(tr.line, c.s + 6, N);
      let vt = sample(tr.vmax, c.s + c.v * 0.1, N) * c.pace * grip * (c.finished ? 0.8 : 1);
      // A mistake now and then: locks up at a big stop and runs wide.
      if (c.mistake > 0) { c.mistake -= dt; vt *= 0.8; want = clamp(c.d + c.err * 3, -hw + 1.2, hw - 1.2); }
      else if (c.v > 60 && sample(tr.vmax, c.s + 60, N) < c.v - 25 && Math.random() < dt * 0.012) { c.mistake = 1.3; c.err = sample(tr.k, c.s + 70, N) > 0 ? -1 : 1; }
      // The pit stop, at the end of the chosen lap.
      const lane = tr.side * tr.laneD;
      let pitting = false;
      if (!c.pitDone && c.laps === c.pitLap - 1 && this.mode === 'race' && !c.finished) {
        const toIn = wrapS(tr.pitIn * DS - c.s, tr.L);
        if (c.pit || (toIn < 220 && toIn > -40)) pitting = true;
        c.toIn = toIn;
      }
      if (c.pit || pitting) {
        if (!c.pit && tr.inPitZone(c.idx) && Math.abs(c.d - lane) < 1.5) c.pit = { stage: 'in' };
        want = lane;
        if (tr.inPitZone(c.idx) && tr.pitK(c.idx) > 0.3) vt = Math.min(vt, PIT_SPEED);
        else if (!tr.inPitZone(c.idx) && c.toIn < 110) vt = Math.min(vt, 32);
        if (c.pit) {
          const toBox = wrapS(c.box * DS - c.s, tr.L);
          if (c.pit.stage !== 'out' && toBox < 28) want = tr.side * tr.boxD; // Into the box, out of the way of the others.
          if (c.pit.stage === 'in') { vt = Math.min(vt, Math.sqrt(Math.max(0, 2 * 7 * toBox))); if (toBox < 0.8) { c.pit.stage = 'stop'; c.pit.t = 0; c.v = 0; } }
          if (c.pit.stage === 'stop') { vt = 0; c.v = 0; c.pit.t += dt; if (c.pit.t > c.stopFor) { c.pit.stage = 'out'; c.wear = 0; c.pits++; } }
          if (c.pit.stage === 'out') { vt = Math.min(vt, PIT_SPEED); if (toBox < -20) { c.pit = null; c.pitDone = true; c.leaving = true; } }
        }
      }
      if (c.leaving) { // Out of the lane, back onto the track after the pit wall ends.
        if (tr.div[c.idx]) want = lane; else if (!tr.inPitZone(c.idx)) c.leaving = false;
        if (tr.inPitZone(c.idx) && tr.pitK(c.idx) > 0.3) vt = Math.min(vt, PIT_SPEED);
      }
      // Other cars: pass a slower car in front, or wait behind it; move over for a car alongside.
      let follow = Infinity; c.tow = 0;
      const free = !c.pit && !pitting && !c.leaving;
      for (const o of this.cars) {
        if (o === c) continue;
        let gap = o.s - c.s; if (gap < -tr.L / 2) gap += tr.L; if (gap > tr.L / 2) gap -= tr.L;
        const lat = o.d - c.d;
        if (gap > 3 && gap < 38 && Math.abs(lat) < 2.2 && c.v > 35) c.tow = Math.max(c.tow, 1 - gap / 38);
        if (!free) { if (gap > 0 && gap < 12 && Math.abs(lat) < 2.2) follow = Math.min(follow, o.v); continue; }
        if (gap > 0 && gap < 30 && Math.abs(o.d - want) < 2.4 && o.v < vt + 2) {
          if (c.passT <= 0) {
            const left = o.d - 3.1, right = o.d + 3.1, okL = left > -hw + 1.2, okR = right < hw - 1.2;
            if (okL || okR) { c.passD = !okR || (okL && Math.abs(left - c.d) < Math.abs(right - c.d)) ? left : right; c.passT = 1.6; }
          }
          if (gap < 11 && Math.abs(lat) < 2.2) follow = Math.min(follow, o.v - (gap < 7 ? 1.5 : 0));
        }
        if (Math.abs(gap) < 6.5 && Math.abs(lat) < 2.6 && Math.abs(lat) > 0.01) want = clamp(c.d - Math.sign(lat) * 2.6, -hw + 1.2, hw - 1.2);
      }
      if (c.passT > 0 && free) { c.passT -= dt; want = c.passD; }
      if (follow < Infinity) vt = Math.min(vt, Math.max(0, follow));
      // Move sideways smoothly.
      const latSpeed = 2.2 + c.v * 0.05;
      c.d += clamp(want - c.d, -latSpeed * dt, latSpeed * dt);
      const inLaneNow = tr.inPitZone(c.idx) && (c.pit || pitting || c.leaving);
      if (!inLaneNow) c.d = clamp(c.d, -tr.wl[c.idx] + 1.1, tr.wr[c.idx] - 1.1);
      // Speed: the same engine and brakes as yours.
      const slip = 1 - 0.38 * c.tow;
      if (c.v < vt) c.v = Math.min(vt, c.v + Math.max(0, engine(c.v) - DRAG * c.top * slip * c.v * c.v - 0.12) * dt);
      else c.v = Math.max(vt, c.v - brakes(c.v) * 0.95 * dt);
      const old = c.d;
      c.s += c.v * dt; c.prog += c.v * dt;
      if (c.s >= tr.L) c.s -= tr.L;
      if (this.mode === 'race') c.wear += c.v * dt * (0.24 / tr.L) * tr.def.wear * 0.95;
      c.wheel += c.v * dt / 0.34;
      const p = at(tr, c.s, c.d); c.x = p.x; c.z = p.z; c.idx = p.i;
      c.dv = lerp(c.dv || 0, (c.d - (c.lastD ?? c.d)) / dt, 0.2); c.lastD = old;
      c.th = p.a + Math.atan2(c.dv, Math.max(5, c.v)); c.h = c.th;
      c.steer = clamp(sample(tr.k, c.s + 4, N) * 18 + c.dv * 0.05, -1, 1);
    },
    // Cars touching: pushed apart. A side touch moves them sideways, a bump from behind slows the car behind.
    contacts() {
      const tr = this.tr, cs = this.cars, LEN = 5.4, WID = 2.0;
      for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
        const a = cs[i], b = cs[j];
        if ((a.pit && a.pit.stage === 'stop') || (b.pit && b.pit.stage === 'stop')) continue;
        let ds = b.s - a.s; if (ds < -tr.L / 2) ds += tr.L; if (ds > tr.L / 2) ds -= tr.L;
        const dd = b.d - a.d;
        if (Math.abs(ds) >= LEN || Math.abs(dd) >= WID) continue;
        const penS = LEN - Math.abs(ds), penD = WID - Math.abs(dd);
        const hitMe = a === this.me || b === this.me;
        if (penD / WID < penS / LEN) {
          const push = penD / 2 * Math.sign(dd || 1);
          a.d -= push; b.d += push;
          if (hitMe) { const m = a === this.me ? a : b; m.th += (m === a ? -1 : 1) * Math.sign(dd || 1) * 0.04; m.v *= 0.995; }
        } else {
          const back = ds > 0 ? a : b, front = ds > 0 ? b : a;
          const sep = penS / 2;
          back.s -= sep; back.prog -= sep; front.s += sep; front.prog += sep;
          const rel = back.v - front.v;
          if (rel > 0) { back.v -= rel * 0.6; front.v += rel * 0.4; if (hitMe && rel > 3) { sfx.tone(160, 0.15, 'sawtooth', 0.05, 70); this.shake = 0.25; } }
        }
        for (const c of [a, b]) {
          c.s = ((c.s % tr.L) + tr.L) % tr.L;
          if (c === this.me) { const p = at(tr, c.s, c.d); c.x = p.x; c.z = p.z; }
        }
      }
    },

    /* ---------- Input ---------- */
    key(e, down) {
      const k = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' }[e.code];
      if (k) { this.keys[k] = down; if (down) this.keyGas = true; }
      if (!down || e.repeat) return;
      if (this.phase === 'menu') {
        if (k === 'l') this.pickTrack(-1);
        else if (k === 'r') this.pickTrack(1);
        else if (k === 'u' || k === 'd') this.mode = this.mode === 'race' ? 'tt' : 'race';
        else if (e.code === 'Enter' || e.code === 'Space') this.go();
        return;
      }
      if (this.phase === 'results' && (e.code === 'Enter' || e.code === 'Space')) { this.end(); return; }
      if (e.code === 'KeyC') this.view = 1 - this.view;
    },
    pickTrack(dir) { this.ti = (this.ti + dir + TRACKS.length) % TRACKS.length; this.menuT = 0; if (Arcade.best) Arcade.best(this.boardId); sfx.tone(520, 0.05, 'square', 0.03); },
    go() { if (this.phase !== 'menu' || !this.ready()) return; this.begin(); },
    // Ready when the 3D track for the chosen layout has been built (or there is no 3D, in tests).
    ready() { return window.GP_NO_3D || (S && S.ti === this.ti); },
    // A finger or click on the game: buttons in the menu, on the results and while racing.
    touch(kind, id, p) {
      if (kind === 'down') this.keyGas = false;
      if (this.phase === 'race' || this.phase === 'grid' || this.phase === 'done') {
        if (kind === 'up') { this.fingers.delete(id); }
        else {
          const b = this.ui.find((u) => u.hold && p.x >= u.x && p.x <= u.x + u.w && p.y >= u.y && p.y <= u.y + u.h);
          if (b) this.fingers.set(id, b.hold); else if (kind === 'down') this.fingers.set(id, null);
          if (kind === 'down' && b === undefined) {
            const t = this.ui.find((u) => u.tap && p.x >= u.x && p.x <= u.x + u.w && p.y >= u.y && p.y <= u.y + u.h);
            if (t) t.tap();
          }
        }
        this.btn = {}; for (const v of this.fingers.values()) if (v) this.btn[v] = true;
        return;
      }
      if (kind === 'down') this.downAt = p;
      if (kind !== 'up' || !this.downAt) return;
      const t = this.ui.find((u) => u.tap && p.x >= u.x - 4 && p.x <= u.x + u.w + 4 && p.y >= u.y - 4 && p.y <= u.y + u.h + 4);
      this.downAt = null;
      if (t) t.tap();
      else if (this.phase === 'results') this.end();
    },
    fingers: new Map(), ui: [],
    askTilt() {
      if (this.tilt) { this.tilt = false; store.set('gptilt', 0); return; }
      const on = () => { this.tilt = true; store.set('gptilt', 1); listenTilt(); };
      const D = window.DeviceOrientationEvent;
      if (D && typeof D.requestPermission === 'function') D.requestPermission().then((r) => { if (r === 'granted') on(); }, () => {});
      else on();
    },

    /* ---------- Drawing ---------- */
    draw() {
      if (window.GP_NO_3D) return;
      if (!R && T && !failed) initRenderer();
      if (!R) return this.loading(failed ? "3D DIDN'T LOAD" : 'LOADING...', failed);
      const want = this.phase === 'menu' ? this.ti : this.tr ? TRACKS.indexOf(this.tr.def) : this.ti;
      if (!S || S.ti !== want) {
        // Building a track takes a moment: show a loading screen for one frame first.
        if (this.buildAsk !== want) { this.buildAsk = want; return this.loading('BUILDING ' + TRACKS[want].name.toUpperCase() + '...'); }
        buildScene(track(want), want);
      }
      this.ui = [];
      if (this.phase === 'menu') { this.menuCam(); renderScene(); this.menu(); return; }
      syncCars(this);
      this.camera();
      renderScene(this);
      if (this.phase === 'results') { this.results(); return; }
      this.hud();
      this.sound();
    },
    loading(text, bad) {
      ctx.fillStyle = '#060b1f'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = C.ink; ctx.font = font(12); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(text, W / 2, H / 2);
      if (bad) { ctx.font = font(8); ctx.fillStyle = C.muted; ctx.fillText('Check your connection and try again', W / 2, H / 2 + 24); }
    },
    // Menu background: a slow flight round the chosen track.
    menuCam() {
      const tr = track(this.ti), a = this.menuT * 0.06 + 0.6, cx = S.cx, cz = S.cz, r = S.rad * 1.05;
      S.cam.fov = 50; S.cam.near = 2; S.cam.far = 5000; S.cam.updateProjectionMatrix();
      S.cam.position.set(cx + Math.cos(a) * r, S.rad * 0.55 + 60, cz + Math.sin(a) * r);
      S.cam.lookAt(cx, 0, cz);
      S.sunAt(cx, cz, tr);
    },
    // The race camera: behind the car (chase) or in the cockpit. A TV-style camera after the finish.
    camera() {
      const me = this.me, tr = this.tr, cam = S.cam, dt = Math.min(0.05, this.clock - (this.camClock ?? this.clock)); this.camClock = this.clock;
      const sh = this.shake > 0 && !Arcade.calm() ? this.shake * 0.35 : 0;
      const rnd = () => (Math.random() - 0.5) * 2 * sh;
      const bump = me.surf && me.v > 5 && !Arcade.calm() ? (Math.random() - 0.5) * (me.surf * 0.03) * Math.min(1, me.v / 40) : 0;
      if (this.phase === 'grid' && this.gridT < 3.4) {
        // The start: swoop down from above the grid to behind your car.
        const k = ease(clamp(this.gridT / 3.4, 0, 1));
        const fx = Math.cos(me.h), fz = Math.sin(me.h);
        const hx = me.x - fx * 7.5, hz = me.z - fz * 7.5;
        cam.position.set(lerp(me.x + fx * 40 - fz * 30, hx, k), lerp(60, 2.6, k), lerp(me.z + fz * 40 + fx * 30, hz, k));
        cam.fov = 60; cam.near = 0.3; cam.far = 3000; cam.updateProjectionMatrix();
        cam.lookAt(lerp(me.x + fx * 10, me.x + fx * 6, k), 1, lerp(me.z + fz * 10, me.z + fz * 6, k));
        this.camSet = false;
        return;
      }
      if (this.phase === 'done' || this.phase === 'results') {
        const a = this.clock * 0.25, r = 11;
        cam.position.set(me.x + Math.cos(a) * r, 3.2, me.z + Math.sin(a) * r); cam.fov = 55; cam.updateProjectionMatrix();
        cam.lookAt(me.x, 0.8, me.z);
        return;
      }
      const fx = Math.cos(me.h), fz = Math.sin(me.h);
      if (this.view === 1) {
        // Cockpit: just above the driver's helmet.
        cam.position.set(me.x + fx * 0.35 + rnd() * 0.3, 1.02 + bump + rnd() * 0.2, me.z + fz * 0.35 + rnd() * 0.3);
        cam.fov = 68 + me.v * 0.08; cam.near = 0.1; cam.updateProjectionMatrix();
        cam.lookAt(me.x + fx * 20, 0.75, me.z + fz * 20);
        this.camSet = false;
        return;
      }
      // Chase: follows a little behind the turn, so you can see the car slide.
      if (!this.camSet) { this.camH = me.th; this.camSet = true; }
      this.camH += wrapA(me.th + me.slip * 0.3 - this.camH) * Math.min(1, dt * 6);
      const cx = Math.cos(this.camH), cz = Math.sin(this.camH);
      const back = 7.2 + me.v * 0.012, up = 2.45 + me.v * 0.004;
      cam.position.set(me.x - cx * back + rnd(), up + bump + rnd() * 0.5, me.z - cz * back + rnd());
      cam.fov = 62 + me.v * 0.12; cam.near = 0.3; cam.far = S.far; cam.updateProjectionMatrix();
      cam.lookAt(me.x + cx * 6, 1.05, me.z + cz * 6);
      S.sunAt(me.x, me.z, tr);
    },

    /* ---------- The flat bits on top: race info, buttons ---------- */
    hud() {
      const me = this.me, tr = this.tr, race = this.mode === 'race', total = race ? LAPS : TT_LAPS;
      const box = (x, y, w, h) => { ctx.fillStyle = 'rgba(6,11,31,0.62)'; ctx.fillRect(x, y, w, h); };
      ctx.textBaseline = 'middle';
      // Place and lap, top left.
      box(6, 6, 112, 52);
      ctx.textAlign = 'left';
      if (race) {
        const pos = this.order.indexOf(me) + 1;
        ctx.font = font(20); ctx.fillStyle = pos === 1 ? '#ffd56b' : C.ink; ctx.fillText('P' + pos, 14, 26);
        ctx.font = font(8); ctx.fillStyle = C.muted; ctx.fillText('/8', 14 + ctx.measureText('P' + pos).width * 2.5 + 4, 30);
      } else { ctx.font = font(10); ctx.fillStyle = '#c77dff'; ctx.fillText('TIME TRIAL', 14, 24); }
      ctx.font = font(9); ctx.fillStyle = C.ink;
      const lapNow = Math.min(total, Math.max(1, me.laps + 1));
      ctx.fillText(this.mode === 'tt' && !me.timed ? 'OUT LAP' : 'LAP ' + lapNow + '/' + total, 14, 47);
      // Lap times, top right.
      box(W - 136, 6, 130, 52);
      ctx.textAlign = 'right';
      const now = this.lightsOut && (me.timed !== false) ? this.t - me.lapStart : 0;
      ctx.font = font(12); ctx.fillStyle = me.clean ? C.ink : '#ff6b9a'; ctx.fillText(fmtT(Math.max(0, now)), W - 12, 22);
      ctx.font = font(7); ctx.fillStyle = C.muted;
      ctx.fillText('BEST ' + (this.bestLap ? fmtT(this.bestLap) : '-:--.--'), W - 12, 40);
      ctx.fillText('LAST ' + (me.last ? fmtT(me.last) : '-:--.--'), W - 12, 51);
      // Standings, down the left side.
      if (race) {
        this.order.forEach((c, i) => {
          const y = 66 + i * 14;
          ctx.fillStyle = c === me ? 'rgba(47,107,255,0.75)' : 'rgba(6,11,31,0.55)'; ctx.fillRect(6, y, 74, 13);
          ctx.fillStyle = c.col; ctx.fillRect(6, y, 3, 13);
          ctx.textAlign = 'left'; ctx.font = font(7); ctx.fillStyle = C.ink; ctx.fillText((i + 1) + ' ' + c.code, 13, y + 7);
          if (c.pit) { ctx.fillStyle = '#ffd56b'; ctx.fillText('PIT', 58, y + 7); }
        });
      }
      // Track map, top right.
      this.minimap(W - 104, 64, 98);
      // Speed, gear and tyres, bottom middle.
      const kmh = Math.round(me.v * 3.6), gear = me.v < 1 ? 'N' : String(clamp(1 + Math.floor(me.v / 11.5), 1, 8));
      const by = H - 66;
      box(W / 2 - 62, by - 6, 124, 50);
      ctx.textAlign = 'center'; ctx.font = font(18); ctx.fillStyle = C.ink; ctx.fillText(String(kmh), W / 2 - 14, by + 12);
      ctx.font = font(6); ctx.fillStyle = C.muted; ctx.fillText('KM/H', W / 2 - 14, by + 32);
      ctx.font = font(12); ctx.fillStyle = '#ffd56b'; ctx.fillText(gear, W / 2 + 40, by + 12);
      // Revs: a bar that fills up through each gear.
      const rev = me.v < 1 ? 0.15 : ((me.v / 11.5) % 1) * 0.75 + 0.25;
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(W / 2 - 56, by + 38, 112, 3);
      ctx.fillStyle = rev > 0.92 ? '#ff6b9a' : '#5ce1e6'; ctx.fillRect(W / 2 - 56, by + 38, 112 * rev, 3);
      if (race) {
        const g2 = tyreGrip(me.wear), col = me.wear < 0.45 ? '#7be07b' : me.wear < 0.75 ? '#ffd56b' : '#ff5a5a';
        ctx.lineWidth = 4; ctx.strokeStyle = '#111'; ctx.beginPath(); ctx.arc(W / 2 + 40, by + 30, 7, 0, TAU); ctx.stroke();
        ctx.lineWidth = 2.5; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(W / 2 + 40, by + 30, 7, 0, TAU); ctx.stroke();
        ctx.font = font(5); ctx.fillStyle = col; ctx.fillText(Math.round(g2 * 100) + '%', W / 2 + 40, by + 43);
      }
      if (me.tow > 0.15 && this.phase === 'race') { ctx.font = font(7); ctx.fillStyle = 'rgba(92,225,230,' + (0.4 + me.tow * 0.6) + ')'; ctx.fillText('SLIPSTREAM', W / 2, by - 16); }
      const tr2 = this.tr, lane = tr2.inPitZone(me.idx) && me.d * tr2.side > tr2.divD;
      if (lane) { ctx.font = font(7); ctx.fillStyle = '#ffd56b'; ctx.fillText(me.pit && me.pit.stage === 'stop' ? 'NEW TYRES...' : 'PIT LIMITER 80', W / 2, by - 28); }
      if (race && !me.pits && !me.pit && me.wear > 0.55 && this.phase === 'race' && Math.floor(this.clock * 2) % 2) { ctx.font = font(6); ctx.fillStyle = '#ff9f5a'; ctx.fillText('TYRES WORN: BOX THIS LAP?', W / 2, by - 40); }
      // The start lights.
      if (this.phase === 'grid') {
        box(W / 2 - 92, 72, 184, 46);
        for (let i = 0; i < 5; i++) {
          ctx.fillStyle = i < this.lights ? '#ff2236' : '#2a2030';
          ctx.beginPath(); ctx.arc(W / 2 - 72 + i * 36, 95, 13, 0, TAU); ctx.fill();
        }
      }
      // Buttons.
      const button = (x, y, w, h, label, hold, on, col) => {
        ctx.fillStyle = on ? 'rgba(255,255,255,0.32)' : 'rgba(6,11,31,0.38)'; ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = col || 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
        ctx.fillStyle = col || C.ink; ctx.font = font(label.length > 2 ? 10 : 20); ctx.textAlign = 'center'; ctx.fillText(label, x + w / 2, y + h / 2 + 1);
        this.ui.push({ x, y, w, h, hold });
      };
      if (TOUCH && this.phase !== 'done') {
        if (!this.tilt) { button(8, H - 104, 76, 96, '◀', 'L', this.btn.L); button(90, H - 104, 76, 96, '▶', 'R', this.btn.R); }
        button(W - 120, H - 112, 112, 104, 'BRAKE', 'B', this.btn.B, '#ff6b7a');
      }
      // Camera button.
      const cx = W - 104, cy = 168;
      ctx.fillStyle = 'rgba(6,11,31,0.55)'; ctx.fillRect(cx, cy, 98, 22);
      ctx.font = font(6); ctx.fillStyle = C.ink; ctx.textAlign = 'center'; ctx.fillText(this.view ? 'VIEW: COCKPIT' : 'VIEW: CHASE', cx + 49, cy + 11);
      this.ui.push({ x: cx, y: cy, w: 98, h: 22, tap: () => { this.view = 1 - this.view; } });
    },
    minimap(x, y, size) {
      const tr = this.tr || track(this.ti), m = mapShape(tr, size - 10);
      ctx.fillStyle = 'rgba(6,11,31,0.55)'; ctx.fillRect(x, y, size, size);
      ctx.save(); ctx.translate(x + 5 + m.ox, y + 5 + m.oy);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2.5; ctx.stroke(m.path);
      if (this.cars) for (const c of this.cars) {
        if (c === this.me) continue;
        ctx.fillStyle = c.col; ctx.beginPath(); ctx.arc(c.x * m.k, c.z * m.k, 2.4, 0, TAU); ctx.fill();
      }
      if (this.me) { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(this.me.x * m.k, this.me.z * m.k, 3.6, 0, TAU); ctx.fill(); ctx.fillStyle = ME.col; ctx.beginPath(); ctx.arc(this.me.x * m.k, this.me.z * m.k, 2.4, 0, TAU); ctx.fill(); }
      ctx.restore();
    },

    /* ---------- The menu ---------- */
    menu() {
      const def = TRACKS[this.ti], tr = track(this.ti);
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(6,11,31,0.55)'); g.addColorStop(0.5, 'rgba(6,11,31,0.25)'); g.addColorStop(1, 'rgba(6,11,31,0.8)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = font(26); ctx.fillStyle = '#0d0a15'; ctx.fillText('APEX GP', W / 2 + 3, 47); ctx.fillStyle = '#ffd56b'; ctx.fillText('APEX GP', W / 2, 44);
      ctx.font = font(7); ctx.fillStyle = C.ink; ctx.fillText('3D GRAND PRIX RACING', W / 2, 72);
      // The track card.
      const cy = 92, ch = 250;
      ctx.fillStyle = 'rgba(6,11,31,0.72)'; ctx.fillRect(40, cy, W - 80, ch);
      ctx.strokeStyle = 'rgba(126,170,255,0.4)'; ctx.lineWidth = 2; ctx.strokeRect(41, cy + 1, W - 82, ch - 2);
      ctx.font = font(12); ctx.fillStyle = C.ink; ctx.fillText(def.name.toUpperCase(), W / 2, cy + 22);
      const m = mapShape(tr, 150);
      ctx.save(); ctx.translate(W / 2 - 75 + m.ox, cy + 40 + m.oy);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke(m.path);
      const s0 = at(tr, 0, 0); ctx.fillStyle = '#ff3b5c'; ctx.beginPath(); ctx.arc(s0.x * m.k, s0.z * m.k, 4, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.font = '12px "IBM Plex Mono", monospace'; ctx.fillStyle = C.ink;
      wrapText(def.blurb, W / 2, cy + 206, W - 110, 15);
      ctx.font = font(7); ctx.fillStyle = C.muted;
      const best = store.get(def.board);
      ctx.fillText((tr.L / 1000).toFixed(2) + ' KM  ·  YOUR BEST LAP ' + (best ? fmtLap(best) : '-:--.--'), W / 2, cy + 238);
      // Arrows to change track.
      const arrow = (x, dir) => {
        ctx.fillStyle = 'rgba(6,11,31,0.72)'; ctx.fillRect(x, cy + 80, 34, 90);
        ctx.fillStyle = '#ffd56b'; ctx.font = font(16); ctx.fillText(dir < 0 ? '◀' : '▶', x + 17, cy + 126);
        this.ui.push({ x: x - 6, y: cy + 70, w: 46, h: 110, tap: () => this.pickTrack(dir) });
      };
      arrow(2, -1); arrow(W - 36, 1);
      for (let i = 0; i < TRACKS.length; i++) { ctx.fillStyle = i === this.ti ? '#ffd56b' : 'rgba(255,255,255,0.3)'; ctx.fillRect(W / 2 - 22 + i * 18, cy + ch + 10, 8, 8); }
      // Race or Time Trial.
      const pill = (x, y, w, h, title, sub, on, tap) => {
        ctx.fillStyle = on ? 'rgba(56,217,238,0.9)' : 'rgba(6,11,31,0.72)'; ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = on ? '#ffffff' : 'rgba(126,170,255,0.5)'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
        ctx.fillStyle = on ? '#06102e' : C.ink; ctx.font = font(10); ctx.fillText(title, x + w / 2, y + (sub ? h / 2 - 8 : h / 2));
        if (sub) { ctx.font = font(6); ctx.fillText(sub, x + w / 2, y + h / 2 + 11); }
        this.ui.push({ x, y, w, h, tap });
      };
      const my = 372;
      pill(30, my, 166, 56, 'RACE', '5 LAPS VS 7 CARS', this.mode === 'race', () => { this.mode = 'race'; });
      pill(204, my, 166, 56, 'TIME TRIAL', '3 LAPS ALONE', this.mode === 'tt', () => { this.mode = 'tt'; });
      if (TOUCH) {
        ctx.font = font(7); ctx.fillStyle = C.ink; ctx.fillText('STEERING', W / 2, my + 78);
        pill(60, my + 90, 136, 40, 'BUTTONS', '', !this.tilt, () => { if (this.tilt) this.askTilt(); });
        pill(204, my + 90, 136, 40, 'TILT', '', this.tilt, () => { if (!this.tilt) this.askTilt(); });
      }
      // Start.
      const sy = TOUCH ? 530 : 470, ready = this.ready();
      const pulse = 1 + Math.sin(this.clock * 4) * 0.03;
      ctx.save(); ctx.translate(W / 2, sy + 30); ctx.scale(pulse, pulse);
      ctx.fillStyle = ready ? '#ffd56b' : '#6b6450'; ctx.fillRect(-120, -30, 240, 60);
      ctx.fillStyle = '#06102e'; ctx.font = font(14); ctx.fillText(this.mode === 'race' ? 'START RACE' : 'START', 0, 1);
      ctx.restore();
      this.ui.push({ x: W / 2 - 120, y: sy, w: 240, h: 60, tap: () => this.go() });
      if (!TOUCH) { ctx.font = font(6); ctx.fillStyle = C.muted; ctx.fillText('← → TRACK  ·  ↑ ↓ MODE  ·  ENTER TO START', W / 2, sy + 84); }
    },

    /* ---------- The results ---------- */
    results() {
      this.resT = (this.resT || 0);
      ctx.fillStyle = 'rgba(6,11,31,0.78)'; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const def = this.tr.def;
      ctx.font = font(14); ctx.fillStyle = '#ffd56b'; ctx.fillText(this.mode === 'race' ? 'RESULTS' : 'TIME TRIAL', W / 2, 52);
      ctx.font = font(7); ctx.fillStyle = C.muted; ctx.fillText(def.name.toUpperCase() + (this.mode === 'race' ? ' · 5 LAPS' : ''), W / 2, 76);
      if (this.mode === 'race' && this.result) {
        const lead = this.result[0].t;
        this.result.forEach((r, i) => {
          const y = 104 + i * 40, c = r.c, mine = c === this.me;
          ctx.fillStyle = mine ? 'rgba(47,107,255,0.6)' : 'rgba(255,255,255,0.06)'; ctx.fillRect(24, y, W - 48, 34);
          ctx.fillStyle = c.col; ctx.fillRect(24, y, 5, 34);
          ctx.textAlign = 'left'; ctx.font = font(11); ctx.fillStyle = i < 3 ? ['#ffd56b', '#d9dde6', '#e0a070'][i] : C.ink; ctx.fillText(String(i + 1), 38, y + 17);
          ctx.font = font(8); ctx.fillStyle = C.ink; ctx.fillText(mine ? 'YOU' : c.name, 70, y + 12);
          ctx.font = font(6); ctx.fillStyle = C.muted; ctx.fillText(c.team.toUpperCase() + ' · ' + c.pits + (c.pits === 1 ? ' STOP' : ' STOPS'), 70, y + 25);
          ctx.textAlign = 'right'; ctx.font = font(8); ctx.fillStyle = C.ink;
          ctx.fillText(i === 0 ? fmtT(r.t) : '+' + (r.t - lead).toFixed(2) + 's', W - 34, y + 17);
        });
      }
      ctx.textAlign = 'center'; ctx.font = font(8); ctx.fillStyle = C.ink;
      const yb = this.mode === 'race' ? 440 : 200;
      ctx.fillText('YOUR BEST LAP: ' + (this.bestLap ? fmtT(this.bestLap) : 'NONE'), W / 2, yb);
      if (!this.bestLap) { ctx.font = font(6); ctx.fillStyle = C.muted; ctx.fillText('Every lap was cut (track limits)', W / 2, yb + 18); }
      ctx.fillStyle = '#ffd56b'; ctx.fillRect(W / 2 - 110, H - 110, 220, 50);
      ctx.fillStyle = '#06102e'; ctx.font = font(11); ctx.fillText('CONTINUE', W / 2, H - 84);
      this.ui.push({ x: W / 2 - 110, y: H - 110, w: 220, h: 50, tap: () => this.end() });
    },

    /* ---------- Engine sound ---------- */
    sound() {
      const me = this.me;
      if (!me || this.phase === 'results') { engineSound(0); return; }
      const g = me.v < 1 ? 0 : (me.v / 11.5) % 1, gear = clamp(1 + Math.floor(me.v / 11.5), 1, 8);
      engineSound(this.phase === 'grid' ? 0.5 : 1, 0.25 + g * 0.75, gear);
    },
  };

  // Wraps text over lines, centred on x.
  function wrapText(text, x, y, maxW, lh) {
    const words = text.split(' '), lines = [];
    let line = '';
    for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line);
    lines.forEach((l, i) => ctx.fillText(l, x, y + (i - (lines.length - 1) / 2) * lh));
  }
  // The track's outline for the small maps, scaled to fit a box. Kept once made.
  const shapes = new Map();
  function mapShape(tr, size) {
    const key = tr.def.id + size;
    if (shapes.has(key)) return shapes.get(key);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < tr.N; i++) { x0 = Math.min(x0, tr.x[i]); x1 = Math.max(x1, tr.x[i]); z0 = Math.min(z0, tr.z[i]); z1 = Math.max(z1, tr.z[i]); }
    const k = size / Math.max(x1 - x0, z1 - z0);
    const path = new Path2D();
    for (let i = 0; i <= tr.N; i += 4) { const j = i % tr.N; if (i === 0) path.moveTo(tr.x[j] * k, tr.z[j] * k); else path.lineTo(tr.x[j] * k, tr.z[j] * k); }
    path.closePath();
    const m = { k, path, ox: -x0 * k + (size - (x1 - x0) * k) / 2, oy: -z0 * k + (size - (z1 - z0) * k) / 2 };
    shapes.set(key, m);
    return m;
  }

  /* ---------- Tilt steering ---------- */
  let tiltOn = false;
  function listenTilt() {
    if (tiltOn || typeof window.addEventListener !== 'function') return;
    tiltOn = true;
    window.addEventListener('deviceorientation', (e) => {
      if (e.gamma === null) return;
      const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
      let v = ang === 90 ? e.beta : ang === -90 || ang === 270 ? -e.beta : e.gamma;
      v = Math.abs(v) < 2.5 ? 0 : v - Math.sign(v) * 2.5;
      game.tiltSteer = clamp(v / 22, -1, 1);
    });
  }
  if (game.tilt && TOUCH) listenTilt();

  /* ---------- Engine sound ----------
     Two oscillators through a filter, pitched by the revs. Silent whenever the game isn't being played. */
  let eng = null;
  function engineSound(level, rev, gear) {
    if (!sfx.ac || !sfx.on || !level) { if (eng) eng.g.gain.setTargetAtTime(0, eng.ac.currentTime, 0.05); return; }
    if (!eng) {
      try {
        const ac = sfx.ac, g = ac.createGain(), f = ac.createBiquadFilter(), a = ac.createOscillator(), b = ac.createOscillator();
        a.type = 'sawtooth'; b.type = 'square'; f.type = 'lowpass'; f.frequency.value = 1400; g.gain.value = 0;
        a.connect(f); b.connect(f); f.connect(g); g.connect(ac.destination); a.start(); b.start();
        eng = { ac, g, f, a, b };
      } catch (e) { return; }
    }
    const t = eng.ac.currentTime, hz = 70 + rev * 260 + gear * 8;
    eng.a.frequency.setTargetAtTime(hz, t, 0.03); eng.b.frequency.setTargetAtTime(hz / 2, t, 0.03);
    eng.f.frequency.setTargetAtTime(700 + rev * 1600, t, 0.05);
    eng.g.gain.setTargetAtTime(0.018 * level, t, 0.05);
  }
  // Stop the sound when the game is paused, closed or another game is opened.
  if (typeof setInterval === 'function' && !window.GP_NO_3D) setInterval(() => { const c = Arcade.current(); if (eng && (!Arcade.playing() || !c || c.id !== 'gp')) engineSound(0); }, 250);
