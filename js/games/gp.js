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
     speed the tyres allow, brake in time for corners, pass slower cars, use the slipstream, wear their tyres, burn fuel
     and stop in the pits once, at the end of lap 2 or 3. They always drive on Hard, but they can make a mistake.
   - Tyres wear a little every metre (more when they slide): about 60% is left after 3 laps, and below that the grip drops
     fast. A full tank lasts about 3½ laps, so a 5-lap race needs one stop (a 3-lap race none). An empty tank doesn't end
     the race: the car limps to the pits at up to 60 km/h. The pit lane runs along the main straight: drive in, the car
     stops at its box by itself, the crew changes the tyres and fills the tank, and you drive out (80 km/h limit).
   - The leaderboard keeps your fastest lap on each track (in hundredths of a second), one board per track:
     gpharbour, gpvalley and gpdunes in leaderboard/worker.js. A lap where you cut the track (all wheels past the kerb)
     does not count as a best lap.
   - Race friends (FRIENDS on the menu): one player makes a room and gets a 4-letter code, friends type it, and up to 8
     race 3 laps live, each on their own phone or computer. The rooms live in race-server/worker.js (a Cloudflare Worker).
     Each phone drives its own car and sends where it is 10 times a second; the friends' cars are drawn a moment ahead of
     where they were last heard of (by their speed), so they line up with what their owner sees. Crashes: each phone pushes
     only its own car when it touches a friend's car, so both players feel the hit. See "Racing friends" further down. */
(() => {
  const { ctx, C, clamp, font, setScore, over, sfx, ready3d = (r) => (r ? 1 : 0), bar3d = () => {} } = Arcade;

  let T = null, failed = false;
  const here = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : (typeof location !== 'undefined' ? location.href : '');
  // Asked for again each time the game is opened, until it is there. The ?again is for browsers that remember a failed import.
  let tries = 0;
  const load3d = () => {
    failed = false;
    import(new URL('../vendor/three.module.min.js', here).href + (tries++ ? '?again=' + tries : '')).then((m) => { T = m; }, () => { failed = true; });
  };
  if (!window.GP_NO_3D) load3d();

  // The size of the picture. On a phone held sideways (WIDE) it is r times as wide as it is high (see wide() in js/arcade.js), and the
  // menus have two columns, COL wide: X1 and X2 are their left edges, and M1 and M2 their middles. Upright M1 and M2 are the middle of the picture.
  let W, H, WIDE, X1, X2, M1, M2;
  const COL = 288;
  function size(r) {
    WIDE = r > 0; H = WIDE ? 360 : 640; W = WIDE ? Math.round(H * r) : 400;
    X1 = WIDE ? Math.max(8, Math.min(70, Math.round((W - COL * 2) / 3))) : 56; X2 = W - X1 - COL;
    M1 = WIDE ? X1 + COL / 2 : W / 2; M2 = WIDE ? X2 + COL / 2 : W / 2;
  }
  size(0);
  const TAU = Math.PI * 2, DS = 2, G = 9.81;
  const LAPS = 5, TT_LAPS = 3, FRIEND_LAPS = 3;
  const lerp = (a, b, k) => a + (b - a) * k;
  const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const ease = (k) => k * k * (3 - 2 * k);
  const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams('');
  const TOUCH = typeof matchMedia === 'function' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);
  // A lap time in hundredths of a second, as 1:12.34.
  const fmtLap = (cs) => { if (cs == null || !isFinite(cs)) return '-:--.--'; cs = Math.max(0, Math.round(cs)); const m = Math.floor(cs / 6000), s = Math.floor(cs / 100) % 60, h = cs % 100; return m + ':' + String(s).padStart(2, '0') + '.' + String(h).padStart(2, '0'); };
  const fmtT = (sec) => fmtLap(sec * 100);

  /* ---------- Car performance (shared by you and the computer cars) ----------
     The cars are like a real Formula 4 car: about 170 hp, 570 kg with the driver, small wings, top speed about 240 km/h,
     0-100 km/h in about 3.5 seconds and up to about 2 g in the corners and under braking.
     Speeds in m/s (66.5 m/s is 239 km/h). */
  const VTOP = 66.5;
  const POWER = 215;            // Engine: the most it can speed the car up at a given speed is POWER / speed (m/s²).
  const TRACTION = 8.2;         // ...but never more than this (the rear tyres would just spin).
  const DRAG = POWER / (VTOP * VTOP * VTOP); // Air drag, so the top speed is VTOP.
  const engine = (v) => Math.min(TRACTION, POWER / Math.max(v, 4));
  const GRIP0 = 1.42, GRIPV = 0.0001;  // Sideways grip in g: GRIP0 when slow, plus a little more with speed (the wings).
  const brakes = (v) => G * (1.5 + 0.00012 * v * v);       // Braking, a little stronger with speed: about 2 g at top speed.
  const cornering = (v) => G * (GRIP0 + GRIPV * v * v);
  const GEARS = 6, GEAR_V = VTOP / 5.8;  // A 6-speed gearbox: each gear covers about 41 km/h.
  // Tyres: wear w goes up about WEAR_LAP a lap (more on a hot track, and much more when sliding), so after about 3 laps
  // only 60% of the tyre is left (w = TYRE_CLIFF): the normal time to change them. Up to there the grip drops slowly;
  // after it, fast (the "cliff"). The tyre ring on the screen shows the tyre left: 100% new, 60% time to box.
  const WEAR_LAP = 0.12, TYRE_CLIFF = 0.4;
  const tyreGrip = (w) => (w < TYRE_CLIFF ? 1 - 0.1 * w : Math.max(0.35, 1 - 0.1 * TYRE_CLIFF - 0.4 * (w - TYRE_CLIFF) - 2 * (w - TYRE_CLIFF) * (w - TYRE_CLIFF)));
  // Fuel: 1 is a full tank, enough for FUEL_LAPS laps with the gas held down (a little more if you lift off). So a 3-lap
  // race needs no stop and a 5-lap race needs one, best on lap 3. A full tank weighs the car down a little (the engine
  // pushes 4% less), so the car gets faster as the fuel burns off. With an empty tank the engine only just runs: the car
  // limps along at up to 60 km/h (LIMP_V) until it gets to the pits.
  const FUEL_LAPS = 3.4, FUEL_WEIGHT = 0.04, LIMP_V = 16.7;
  const heavy = (f) => 1 + FUEL_WEIGHT * f;
  // What an empty engine does (m/s²): pulls as usual when slow (so the car still gets off the grass), less and less up to
  // LIMP_V, and above it holds the car back (up to 3 m/s²), so it slows to limping speed over a few seconds.
  const limpPush = (v) => (v < LIMP_V ? Math.min(engine(v), (LIMP_V - v) * 1.2) : -Math.min(3, (v - LIMP_V) * 0.6));
  // A pit stop: new tyres take TYRE_STOP seconds, filling the tank from empty FILL_TIME more (about 3 to 6 s in all).
  const TYRE_STOP = 2.6, FILL_TIME = 3.4;
  const WHEELBASE = 2.75, CAR_W = 1.8, PIT_SPEED = 22.2; // 80 km/h in the pit lane.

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
      const a1 = GRIPV * G;
      vmax[i] = kk > a1 + 1e-6 ? Math.min(VTOP, Math.sqrt(GRIP0 * G / (kk - a1))) : VTOP;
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

    // Braking boards (150, 100 and 50 m) before every big stop.
    T2.brakeAt = [];
    for (let i = 0; i < N; i++) {
      const before = T2.vlap[(i + N - 1) % N], here2 = T2.vlap[i];
      if (before > VTOP * 0.78 && T2.corner[(i + 40) % N] < 34 && here2 < before - 0.3 && !T2.brakeAt.some((b) => Math.abs(b - i) < 120 || N - Math.abs(b - i) < 120)) T2.brakeAt.push(i);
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
  // Racing friends: each player in a room has a place (0-7) and keeps its car colours on every screen.
  // Place 0 (usually the one who made the room) gets the blue jurtu car, the others the teams' cars.
  const SLOTS = [ME].concat(TEAMS);
  const meshOf = (slot) => (slot === 0 ? 7 : slot - 1); // Which of the 8 built cars (TEAMS..., ME) a place uses.
  const short = (name) => (String(name).replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'CAR');
  const MENUS = new Set(['menu', 'friends', 'join', 'room']); // The screens over the slow flight round the track.
  // A car in a race (yours, a computer car or a friend's).
  const carState = (info, ai) => ({
    ...info, ai, s: 0, d: 0, prog: 0, v: 0, x: 0, z: 0, h: 0, th: 0, steer: 0, slip: 0, wear: 0, fuel: 1, laps: 0, lapStart: 0, last: null, best: null,
    clean: true, finished: false, finishT: 0, pits: 0, pit: null, idx: 0, pace: 1, top: 1, passD: 0, passT: 0, mistake: 0, sliding: 0, lane: false, wheel: 0, surf: 0, hit: 0,
  });
  // Room codes: 4 letters, no vowels (so a code is never a word). The same letters as race-server/worker.js.
  const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
  const newCode = () => { const b = new Uint8Array(4); crypto.getRandomValues(b); return [...b].map((x) => CODE_LETTERS[x % 20]).join(''); };
  // The room server. On jurtu.com it is on pocketarcade.net (like the leaderboard); a local copy of the site asks itself.
  const raceUrl = () => window.GP_RACE_URL || (/(^|\.)jurtu\.com$/.test(location.hostname) ? 'wss://pocketarcade.net' : (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host) + '/api/race/';

  // The tracks are worked out the first time each one is needed.
  const BUILT = [];
  const track = (i) => BUILT[i] || (BUILT[i] = buildTrack(TRACKS[i]));
  const store = Arcade.store;
  const saved = (k, d) => { const v = store.get(k); return v === null ? d : v; };

  /* ---------- The game ---------- */
  const game = {
    W, H, color: 'var(--cyan)', title: 'Apex GP', label: 'Best lap', lowerWins: true, quietScore: true, bestLabel: 'Best',
    ownQuality: 1, lowest: false, // The shell leaves the picture quality to this game (see quality()); lowest: it can't go lighter.
    hint: 'Phone: <b>◀ ▶</b> to steer (the car speeds up by itself) and <b>BRAKE</b> to slow down, or tilt the phone. Computer: <kbd>←</kbd><kbd>→</kbd> or <kbd>A</kbd><kbd>D</kbd> steer, <kbd>↑</kbd>/<kbd>W</kbd> gas, <kbd>↓</kbd>/<kbd>S</kbd> brake, <kbd>C</kbd> camera, <kbd>P</kbd> pause. Drive into the pit lane on the main straight for new tyres and fuel (a 5-lap race needs one stop). Race friends: press <b>FRIENDS</b>, make a room and send them the 4-letter code.',
    fmt: fmtLap,
    ti: clamp(saved('gptrack', 0), 0, 2),
    mode: saved('gpmode', 0) === 1 ? 'tt' : 'race',
    tilt: saved('gptilt', 0) === 1,
    get boardId() { return TRACKS[this.ti].board; },
    get typing() { return this.phase === 'join'; }, // Typing a room code: P is a letter, not pause.
    net: null, // The friends room we are in (see "Racing friends").
    totalLaps() { return this.mode === 'tt' ? TT_LAPS : this.net ? FRIEND_LAPS : LAPS; },

    reset() {
      if (failed && !T) load3d();
      // A friend's challenge link can name the track (&board=gpvalley).
      const b = params.get('board'), i = TRACKS.findIndex((t) => t.board === b);
      if (i >= 0 && !this.usedLink) { this.ti = i; this.usedLink = true; }
      this.phase = 'menu'; this.t = 0; this.clock = 0; this.keys = {}; this.btn = {}; this.view = this.view || 0;
      this.cars = []; this.me = null; this.msgs = []; this.order = []; this.result = null; this.menuT = 0;
      this.bestLap = null; this.shake = 0; this.flash = null;
      if (this.net) this.leave(true);
      setScore('-:--.--');
    },
    wide(r) { size(r); this.W = W; this.H = H; this.fingers.clear(); this.btn = {}; }, // The phone was turned: all buttons move, so every finger lets go.
    // Closing the game also gives the 3D picture's memory back (see Arcade.free3d). draw() builds it again next time.
    stop() { engineSound(0); this.leave(true); lastQ = null; if (R) { if (S) disposeScene(); if (Arcade.free3d) Arcade.free3d(R); R = null; } },

    /* ---------- Starting a race ---------- */
    begin() {
      const tr = this.tr = track(this.ti);
      store.set('gptrack', this.ti); store.set('gpmode', this.mode === 'tt' ? 1 : 0);
      if (Arcade.best) Arcade.best(this.boardId);
      this.t = 0; this.cars = []; this.bestLap = null; this.lightsT = 0; this.lights = 0; this.jump = 0; this.radio = {};
      this.fingers.clear(); this.btn = {};
      const mk = carState;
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
        // Every computer car stops once, at the end of lap 2 or 3 (a full tank doesn't last 5 laps).
        ais.forEach((c) => { c.pitLap = 2 + Math.floor(Math.random() * 2); c.stopFor = 2.4 + Math.random() * 0.8; c.err = 0; });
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
      if (this.net) this.netTick(dt);
      // In a friends race the cars keep going on the results screen, so the others still see your car.
      if (MENUS.has(this.phase) || this.phase === 'over' || (this.phase === 'results' && !(this.net && this.me))) return;
      if (this.phase === 'grid') {
        if (this.net) this.netStep(dt);
        // The start lights: one more red light every 0.9 s, then all go out after a short random wait.
        this.gridT += dt;
        const n = Math.min(5, Math.floor((this.gridT - 0.8) / 0.9) + 1);
        if (n > this.lights && n >= 1) { this.lights = n; sfx.tone(440, 0.18, 'square', 0.05); }
        if (this.lights === 5 && this.outAt === undefined) this.outAt = this.gridT + (this.net ? this.net.race.out : 0.6 + Math.random() * 1.2);
        if (this.keys.u && this.lights >= 1 && !this.jump) { this.jump = 1; } // Gas before the lights go out: a jump start.
        if (this.outAt !== undefined && this.gridT >= this.outAt) {
          this.outAt = undefined; this.lights = 0; this.phase = 'race'; this.lightsOut = true; this.t = 0;
          // Friends' finish times count from here, by the clock (a pause doesn't stop it). Pausing on the grid doesn't either: see outBy.
          const now = performance.now() / 1000; this.outWall = this.net ? Math.min(now, this.net.outBy) : now;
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
      me.parked = me.v < 1 && !me.pit ? (me.parked || 0) + dt : 0; // Seconds your car has stood still outside its box (see aiStep).
      for (const c of this.cars) if (c.ai) this.aiStep(c, dt);
      if (this.net) this.netStep(dt);
      this.contacts();
      for (const c of this.cars) if (!c.remote) this.laps(c);
      // Standings: who is ahead (finished cars by their finish time).
      this.order = this.cars.filter((c) => !c.left).sort((a, b) => (a.finished && b.finished ? a.finishT - b.finishT : a.finished ? -1 : b.finished ? 1 : b.prog - a.prog));
      if (this.phase === 'done') { this.doneT += dt; if (this.doneT > 3.2) this.showResults(); }
    },

    // Lap counting, lap times and the finish.
    laps(c) {
      const tr = this.tr, total = this.totalLaps();
      if (c.finished || c.dnf) return; // dnf: a friends race ran out of time. The car still drives home, but that is no finish.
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
          c.finished = true; c.finishT = (this.net && c === this.me ? performance.now() / 1000 - this.outWall : cross) + (c === this.me && this.jump ? 5 : 0);
          if (c === this.me) this.finish();
        }
      }
    },
    finish() {
      this.phase = 'done'; this.doneT = 0;
      const tr = this.tr, total = this.totalLaps();
      if (this.mode === 'tt') { this.say('CHEQUERED FLAG', 'Best lap ' + (this.bestLap ? fmtT(this.bestLap) : 'none'), '#ffd56b', 2200); return; }
      if (this.net) { this.netFinish(); return; }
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
      if (this.net) return;
      if (this.mode === 'race') {
        const p = this.finalPlace;
        if (p <= 3) Arcade.stat('gppodium');
        if (p === 1) Arcade.stat('gpwin');
        if (p === 1 && this.me.pits === 1) Arcade.stat('gpnostop'); // One stop hero (the badge's old name was No stop hero).
        const prev = store.get('gp');
        if (prev === null || p < prev) store.set('gp', p);
      }
    },
    // The player leaves, and the race is over but CONTINUE was never pressed: the lap counts all the same.
    // So does the best clean lap of a race or time trial that isn't over yet: a race takes 7 minutes, and leaving it early
    // used to throw the lap away. (A friends race has nothing to save: it goes back to its room.)
    finishNow() {
      if (this.net) return;
      if (this.phase === 'done') this.showResults();
      if (this.phase === 'race' && this.bestLap !== null) { this.phase = 'results'; this.finalPlace = 0; } // 0: no place, so nothing but the lap counts.
      this.end();
    },
    end() {
      if (this.phase !== 'results') return;
      if (this.net) { this.backToRoom(); return; }
      const name = TRACKS[this.ti].name, best = this.bestLap;
      const score = best === null ? null : Math.round(best * 100);
      const lapTxt = best === null ? 'No clean lap (all were cut).' : 'Best lap ' + fmtT(best) + '.';
      this.phase = 'over'; if (typeof engineSound === "function") engineSound(0);
      if (this.mode === 'tt') over(score, name + ' time trial. ' + lapTxt, 'TIME TRIAL');
      else {
        const p = this.finalPlace;
        if (!p) { over(score, name + ', left early. ' + lapTxt, 'LAP SAVED'); return; }
        over(score, name + ': P' + p + ' of 8. ' + lapTxt + (this.jump ? ' (+5 s jump start)' : ''), p === 1 ? 'YOU WIN!' : p <= 3 ? 'PODIUM! P' + p : 'FINISHED P' + p);
      }
    },

    /* ---------- Your car ---------- */
    drive(c, dt) {
      const tr = this.tr;
      let steerIn = 0, gas = 0, brake = 0;
      const autoNow = this.auto || this.phase === 'done' || this.phase === 'results' || c.pit;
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
        // Gravel: slows a fast car hard (the same from about 33 km/h up), but a car that has stopped in it can still
        // crawl out at about 15 km/h (it used to hold a stopped car for ever).
        else if (run === 2) { grip = 0.42; drag = Math.min(7, 0.6 + 0.7 * v) + 0.006 * v * v; bump = 3; }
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
      // Along the car: engine (a little weaker with a full tank, hardly anything with an empty one), drag, rolling, brakes.
      const race = this.mode === 'race';
      const push = !race ? engine(v) : c.fuel > 0 ? engine(v) / heavy(c.fuel) : limpPush(v);
      let a = (push < 0 ? push : gas * push * Math.min(1, grip * 1.15)) - DRAG * c.top * slip * v * v - 0.12 - drag;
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
      // Tyre wear: a bit every metre, more when sliding. Fuel: a bit every metre, a little less off the gas.
      // Neither in the Time Trial, and no fuel is used after the finish.
      if (race) c.wear += nv * dt * (WEAR_LAP / tr.L) * tr.def.wear * (1 + c.sliding * 3);
      if (race && !c.finished && c.fuel > 0) {
        c.fuel = Math.max(0, c.fuel - nv * dt * (0.8 + 0.2 * gas) / (FUEL_LAPS * tr.L));
        if (c.fuel <= 0 && c === this.me) { this.say('OUT OF FUEL', 'Limp to the pits', '#ff6b9a', 2000); sfx.tone(90, 0.5, 'sawtooth', 0.06, 40); }
      }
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
        // Straight sideways from the nearest point of the track, as locate() measures it. (By way of at() a car against a wall in a
        // bend was put back a little every step, and stood still with its wheels turning.)
        c.x -= tr.tz[i] * (nd - c.d); c.z += tr.tx[i] * (nd - c.d); c.d = nd;
        if (sinr > 0) {
          const hit = c.v * sinr;
          c.v *= Math.max(0.35, 1 - 1.2 * sinr);
          c.th = tr.ang[i] + rel * 0.25; c.slip *= 0.3;
          if (hit > 3 && c === this.me) { sfx.tone(120, 0.2, 'sawtooth', Math.min(0.09, 0.02 + hit * 0.004), 50); this.shake = Math.min(0.5, hit * 0.03); c.hit = 0.3; }
        }
      }
    },
    // The pit stop: in the lane, the car stops at its box by itself, then the crew fits new tyres and fills the tank
    // (the fuel gauge fills up as they do). The emptier the tank, the longer the stop.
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
      // A car that came in too fast slides past its box: it is served where it stops (it can't go back).
      if (p.stage === 'in' && c.v < 0.4 && toBox < 1.2) { p.stage = 'stop'; p.t = 0; p.f0 = c.fuel; p.need = TYRE_STOP + FILL_TIME * (1 - c.fuel); c.v = 0; sfx.tone(660, 0.1, 'square', 0.05); }
      if (p.stage === 'stop') {
        p.t += dt; c.v = 0;
        c.fuel = Math.min(1, p.f0 + (1 - p.f0) * p.t / Math.max(0.1, p.need - 0.2));
        if (p.t > TYRE_STOP) c.wear = 0;
        if (p.t > p.need) { c.wear = 0; c.fuel = 1; c.pits++; p.stage = 'out'; sfx.tone(990, 0.15, 'square', 0.05); this.say('GO!', 'New tyres, full tank', '#b8e65c', 700); }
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
      else if (c.v > 45 && sample(tr.vmax, c.s + 50, N) < c.v - 18 && Math.random() < dt * 0.012) { c.mistake = 1.3; c.err = sample(tr.k, c.s + 70, N) > 0 ? -1 : 1; }
      // The pit stop, at the end of the chosen lap (or the next time round, with an empty tank).
      const lane = tr.side * tr.laneD, empty = c.fuel <= 0;
      if (empty) vt = Math.min(vt, Math.max(LIMP_V, c.v - 3 * dt)); // Slows down to limping speed over a few seconds.
      let pitting = false;
      if (((!c.pitDone && c.laps === c.pitLap - 1) || empty) && this.mode === 'race' && !c.finished) {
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
          if (c.pit.stage === 'in') { vt = Math.min(vt, Math.sqrt(Math.max(0, 2 * 7 * toBox))); if (toBox < 0.8) { c.pit.stage = 'stop'; c.pit.t = 0; c.pit.f0 = c.fuel; c.pit.need = c.stopFor + FILL_TIME * (1 - c.fuel); c.v = 0; } }
          if (c.pit.stage === 'stop') {
            vt = 0; c.v = 0; c.pit.t += dt;
            c.fuel = Math.min(1, c.pit.f0 + (1 - c.pit.f0) * c.pit.t / Math.max(0.1, c.pit.need - 0.2));
            if (c.pit.t > c.pit.need) { c.pit.stage = 'out'; c.wear = 0; c.fuel = 1; c.pits++; }
          }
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
        if (!free) {
          // In the pit lane: wait behind the car in front, but go round one that is parked there (it stands still, and not in its box).
          if (o.parked > 3 && gap > -8 && gap < 20 && Math.abs(o.d - want) < 2.3) { const od = Math.abs(o.d); want = tr.side * (od - 2.3 > tr.divD + 1.2 ? od - 2.3 : od + 2.3); }
          if (gap > 0 && gap < 12 && Math.abs(lat) < 2.2 && !(o.parked > 3 && gap > 5)) follow = Math.min(follow, o.v);
          continue;
        }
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
      // Speed: the same engine and brakes as yours (and the same fuel weight).
      const slip = 1 - 0.38 * c.tow, push = empty ? limpPush(c.v) : engine(c.v) / heavy(c.fuel);
      if (c.v < vt) c.v = Math.min(vt, c.v + Math.max(0, push - DRAG * c.top * slip * c.v * c.v - 0.12) * dt);
      else c.v = Math.max(vt, c.v - brakes(c.v) * 0.95 * dt);
      const old = c.d;
      c.s += c.v * dt; c.prog += c.v * dt;
      if (c.s >= tr.L) c.s -= tr.L;
      if (this.mode === 'race') c.wear += c.v * dt * (WEAR_LAP / tr.L) * tr.def.wear * 0.95;
      if (this.mode === 'race' && !c.finished) c.fuel = Math.max(0, c.fuel - c.v * dt * 0.97 / (FUEL_LAPS * tr.L));
      c.wheel += c.v * dt / 0.34;
      const p = at(tr, c.s, c.d); c.x = p.x; c.z = p.z; c.idx = p.i;
      c.dv = lerp(c.dv || 0, (c.d - (c.lastD ?? c.d)) / dt, 0.2); c.lastD = old;
      c.th = p.a + Math.atan2(c.dv, Math.max(5, c.v)); c.h = c.th;
      c.steer = clamp(sample(tr.k, c.s + 4, N) * 18 + c.dv * 0.05, -1, 1);
    },
    // Cars touching: pushed apart. A side touch moves them sideways, a bump from behind slows the car behind.
    contacts() {
      if (this.net) { this.netContacts(); return; }
      const tr = this.tr, cs = this.cars, LEN = 4.5, WID = 1.8;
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
        else if (e.code === 'KeyF') this.toScreen('friends');
        else if (e.code === 'Enter' || e.code === 'Space') this.go();
        return;
      }
      if (this.phase === 'join') {
        const ch = (e.key || '').toUpperCase();
        if (e.code === 'Backspace') { if (this.typed) this.typeCode(null); else this.toScreen('friends'); }
        else if (e.code === 'Enter') this.typeCode('GO');
        else if (ch.length === 1 && /[A-Z]/.test(ch)) this.typeCode(ch);
        return;
      }
      if (this.phase === 'friends') {
        if (e.code === 'Enter' || e.code === 'Space') this.makeRoom();
        else if (e.code === 'KeyJ') this.toScreen('join');
        else if (e.code === 'Backspace') this.toScreen('menu');
        return;
      }
      if (this.phase === 'room') {
        if (k === 'l') this.roomTrack(-1);
        else if (k === 'r') this.roomTrack(1);
        else if (e.code === 'Enter' || e.code === 'Space') this.roomStart();
        else if (e.code === 'Backspace') this.leave();
        return;
      }
      if (this.phase === 'results' && (e.code === 'Enter' || e.code === 'Space')) { this.end(); return; }
      if (e.code === 'KeyC') this.view = 1 - this.view;
    },
    pickTrack(dir) { this.ti = (this.ti + dir + TRACKS.length) % TRACKS.length; this.menuT = 0; if (Arcade.best) Arcade.best(this.boardId); sfx.tone(520, 0.05, 'square', 0.03); },
    go() { if (this.phase !== 'menu' || !this.ready()) return; this.begin(); },
    // Ready when the 3D track for the chosen layout has been built (or there is no 3D, in tests).
    ready() { return window.GP_NO_3D || (S && S.on && S.ti === this.ti); },
    // A finger or click on the game: buttons in the menu, on the results and while racing.
    touch(kind, id, p) {
      if (kind === 'down') this.keyGas = false;
      if (kind === 'gone') this.fingers.delete(id); // The phone took the finger away (a system gesture): nothing is pressed.
      if (kind === 'up') this.fingers.delete(id); // On every screen: a thumb that lifts on the results must not brake in the next race.
      if (this.phase === 'race' || this.phase === 'grid' || this.phase === 'done') {
        if (kind !== 'up' && kind !== 'gone') {
          const b = this.ui.find((u) => u.hold && p.x >= u.x && p.x <= u.x + u.w && p.y >= u.y && p.y <= u.y + u.h);
          if (b) this.fingers.set(id, b.hold); else if (kind === 'down') this.fingers.set(id, null);
          if (kind === 'down' && b === undefined) {
            const t = this.ui.find((u) => u.tap && p.x >= u.x && p.x <= u.x + u.w && p.y >= u.y && p.y <= u.y + u.h);
            if (t) t.tap();
          }
        }
        this.holdBtns();
        return;
      }
      if (kind === 'down') this.downAt = p;
      if (kind === 'gone') this.downAt = null;
      if (kind !== 'up' || !this.downAt) return;
      const t = this.ui.find((u) => u.tap && p.x >= u.x - 4 && p.x <= u.x + u.w + 4 && p.y >= u.y - 4 && p.y <= u.y + u.h + 4);
      this.downAt = null;
      if (t) t.tap();
      else if (this.phase === 'results') this.end();
    },
    // Which buttons are held now, from the fingers that are down.
    holdBtns() { this.btn = {}; for (const v of this.fingers.values()) if (v) this.btn[v] = true; },
    fingers: new Map(), ui: [],
    askTilt() {
      if (this.tilt) { this.tilt = false; store.set('gptilt', 0); return; }
      const on = () => { this.tilt = true; store.set('gptilt', 1); listenTilt(); };
      const D = window.DeviceOrientationEvent;
      if (D && typeof D.requestPermission === 'function') D.requestPermission().then((r) => { if (r === 'granted') on(); }, () => {});
      else on();
    },

    /* ---------- Racing friends ----------
       Screens: friends (make a room or join one), join (type the code), room (the code, who is in, the track, START).
       Then the usual grid, race and finish, and a results list that fills in as friends cross the line.
       The rooms live in race-server/worker.js. Each phone drives its own car and sends it 10 times a second as
       [s, d, speed, heading against the road, steering, progress, laps, flags]. */
    toScreen(phase, msg) {
      this.phase = phase; this.friendMsg = msg || ''; this.menuT = 0; engineSound(0);
      if (phase === 'join') this.typed = '';
      if (phase !== 'room') { this.cars = []; this.me = null; }
      sfx.tone(520, 0.05, 'square', 0.03);
    },
    makeRoom() { this.connect(newCode(), true, 0); },
    // A letter of the code from the keys on the screen or the keyboard (null = delete one).
    typeCode(ch) {
      const t = this.typed || '';
      if (ch === null) { this.typed = t.slice(0, -1); this.friendMsg = ''; return; }
      if (ch === 'GO') { if (t.length === 4) this.connect(t, false, 0); else this.friendMsg = 'The code has 4 letters.'; return; }
      if (!CODE_LETTERS.includes(ch)) { this.friendMsg = 'Codes have no vowels (A E I O U Y).'; return; }
      if (t.length >= 4) return;
      this.typed = t + ch; this.friendMsg = ''; sfx.tone(700, 0.03, 'square', 0.02);
      if (this.typed.length === 4) this.connect(this.typed, false, 0); // All 4 letters: join straight away.
    },
    connect(code, make, tries) {
      this.leave(true);
      const name = Arcade.player && Arcade.player.lastName ? Arcade.player.lastName() : '';
      const net = { code, make, tries, you: 0, host: 0, players: [], phase: 'lobby', track: this.ti, results: {}, race: null, error: '', lag: 0.1, pingT: 2, pingAt: 0, sendT: 0, open: false, ws: null, from: performance.now() };
      this.net = net; this.toScreen('room'); this.backAt = performance.now();
      // So the room knows this phone again when its line dropped and the room has not noticed yet. The others never see it.
      if (!this.netKey) {
        try { this.netKey = sessionStorage.getItem('gp:key'); } catch (e) { /* No storage: for this page only. */ }
        this.netKey = this.netKey || Math.random().toString(36).slice(2) + Date.now().toString(36);
        try { sessionStorage.setItem('gp:key', this.netKey); } catch (e) { /* The same. */ }
      }
      try { net.ws = new WebSocket(raceUrl() + code + '?name=' + encodeURIComponent(name) + '&key=' + this.netKey + (make ? '&make=1&track=' + this.ti : '')); } catch (e) { this.netClosed(net); return; }
      net.ws.onopen = () => { net.open = true; };
      // Keeps the line open. Not from the game loop: that stands still while the page is in the background.
      // Once a minute somebody who waits for the start asks if the host is still there. If not, the room makes them the host.
      net.pinger = setInterval(() => { this.netPing(net); if (this.phase === 'room' && !this.isHost() && (net.waits = (net.waits || 0) + 1) % 3 === 0) this.netSendRaw({ t: 'host' }); }, 20000);
      net.ws.onmessage = (e) => { if (this.net === net) this.onNet(net, e.data); };
      net.ws.onclose = (e) => {
        // The same browser came in again (a copied tab). This one stops here, or the two would throw each other out all the time.
        if (e.code === 4002) net.error = 'This room is open in another tab.';
        if (this.net === net) this.netClosed(net);
      };
    },
    // Leave the room (quiet: without going back to the friends screen).
    leave(quiet) {
      const net = this.net;
      if (!net) return;
      this.net = null; clearInterval(net.pinger); clearTimeout(net.timer);
      if (net.ws) { net.ws.onclose = null; net.ws.onmessage = null; try { net.ws.close(1000); } catch (e) {} }
      this.mode = saved('gpmode', 0) === 1 ? 'tt' : 'race';
      if (!quiet) this.toScreen('friends');
    },
    netClosed(net) {
      net.ws = null; clearInterval(net.pinger);
      // The code was already in use: pick another one (a few tries).
      if (net.make && net.error === 'taken' && net.tries < 5) { this.connect(newCode(), true, net.tries + 1); return; }
      // The line dropped in the room (a phone often does that while its player sends the code to a friend): go back in,
      // at once and then after 1, 2, 4 and 8 seconds, because the internet can be away for a moment. again: how many
      // times it was tried. It starts over when the line has held for 10 seconds.
      const again = net.was && performance.now() - net.from > 10000 ? 0 : net.again || 0;
      if (this.phase === 'room' && (net.was || again) && !net.error && again < 5) {
        net.open = false; // The room says CONNECTING...
        net.timer = setTimeout(() => {
          if (this.net !== net) return; // LEAVE was pressed.
          this.connect(net.code, false, 0);
          if (this.net) { this.net.again = again + 1; this.net.made = net.make || net.made; }
        }, again ? 1000 * 2 ** (again - 1) : 0);
        return;
      }
      const msg = net.again ? 'Lost the connection to the room.' : net.error && net.error !== 'taken' ? net.error : net.open ? 'Lost the connection to the room.' : 'Can\'t reach the race server. Check your connection and try again.';
      if (this.me && !MENUS.has(this.phase)) {
        // In a race: finish it on your own.
        net.lost = true;
        for (const c of this.cars) if (c.remote) c.left = true;
        this.say('CONNECTION LOST', 'Finish the race on your own', '#ff6b9a', 1800);
        return;
      }
      this.leave(true);
      this.toScreen(net.make || net.made ? 'friends' : 'join', msg);
    },
    netSendRaw(msg) {
      const ws = this.net && this.net.ws;
      if (ws && ws.readyState === 1) ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
    },
    onNet(net, data) {
      const now = performance.now() / 1000;
      net.deaf = 0;
      if (data === 'pong') { const rtt = now - net.pingAt; if (rtt > 0 && rtt < 3) net.lag = clamp(net.lag * 0.7 + rtt * 0.3, 0.02, 0.35); return; }
      let m; try { m = JSON.parse(data); } catch (e) { return; }
      if (!m) return;
      if (m.t === 's') { const c = this.cars.find((o) => o.remote && o.id === m.id); if (c && Array.isArray(m.c)) c.net = { c: m.c, at: now }; return; }
      if (m.t === 'hi') net.you = m.you;
      else if (m.t === 'error') net.error = String(m.msg || '');
      else if (m.t === 'room') {
        const was = net.players.length;
        net.was = true; // We are in: when the line drops, it is tried again.
        net.code = m.code; net.host = m.host; net.players = m.players || []; net.phase = m.phase; net.track = m.track;
        if (this.phase === 'room' && m.track !== this.ti) this.ti = m.track;
        for (const c of this.cars) if (c.remote && !net.players.some((p) => p.id === c.id)) c.left = true;
        if (this.phase === 'room' && was && net.players.length > was) sfx.tone(880, 0.08, 'square', 0.03); // Someone joined.
      } else if (m.t === 'start') {
        if ((this.phase === 'room' || this.phase === 'results' || this.phase === 'done') && m.race && (m.race.grid || []).includes(net.you)) { this.ti = m.track; this.beginFriends(m); }
      } else if (m.t === 'res' || m.t === 'end') {
        net.results = m.results || {};
        for (const c of this.cars) { const r = net.results[c.id]; if (c.remote && r && !c.finished) { c.finished = true; c.finishT = r.time; } }
        if (this.me && this.me.finished && net.results[net.you]) this.netPlace();
        if (m.t === 'end') {
          net.over = true;
          // The time ran out before you finished (60 seconds after the winner).
          if (this.me && !this.me.finished && (this.phase === 'race' || this.phase === 'grid')) { this.me.dnf = true; this.phase = 'done'; this.doneT = 0; this.say('RACE OVER', 'Time ran out', '#ff6b9a', 2000); }
        }
      }
    },
    // A ping keeps the line open, and measures how long news takes. Every 20 seconds (see connect), and every 2 in a race.
    netPing(net) {
      const now = net.pingAt = performance.now() / 1000;
      // Nothing came back for 30 seconds: the line is dead, also when nothing said so.
      if (!net.deaf) net.deaf = now;
      else if (now - net.deaf > 30 && net.ws && this.net === net) { const ws = net.ws; ws.onclose = null; try { ws.close(); } catch (e) {} this.netClosed(net); return; }
      this.netSendRaw('ping');
    },
    netTick(dt) {
      const net = this.net;
      net.pingT -= dt;
      if (net.pingT <= 0 && this.me && !net.over && !MENUS.has(this.phase)) { net.pingT = 2; this.netPing(net); }
    },
    // In a race: send my car, and move the friends' cars.
    netStep(dt) {
      const net = this.net, tr = this.tr, me = this.me, now = performance.now() / 1000;
      if (!me) return;
      net.sendT -= dt;
      if (net.sendT <= 0 && !net.over && net.ws && net.ws.readyState === 1 && net.ws.bufferedAmount < 2000) {
        net.sendT = 0.1;
        const r = (x, k = 100) => Math.round(x * k) / k, hr = wrapA(me.h - at(tr, me.s, me.d).a);
        const flags = (me.pit ? 2 : 0) | (me.pit && me.pit.stage === 'stop' ? 1 : 0) | (me.finished ? 4 : 0);
        net.ws.send(JSON.stringify([r(me.s), r(me.d), r(me.v), r(hr, 1000), r(me.steer), r(me.prog, 10), me.laps, flags]));
      }
      for (const c of this.cars) {
        if (!c.remote || !c.net) continue;
        const st = c.net.c, heard = now - c.net.at, num = (k) => (Math.abs(st[k]) < 1e6 ? +st[k] : 0);
        c.stale = heard > 3;
        // Where the car is now: where it was, moved on by its speed for as long as the news took to get here.
        const v = num(2), ahead = v * Math.min(0.6, heard + net.lag), aim = num(0) + ahead;
        const err = wrapS(aim - c.s, tr.L);
        if (!c.seen || Math.abs(err) > 30) { c.s = aim; c.d = num(1); c.seen = true; } else c.s += v * dt + err * Math.min(1, dt * 6);
        c.s = ((c.s % tr.L) + tr.L) % tr.L;
        c.d += (num(1) - c.d) * Math.min(1, dt * 8);
        c.v = v; c.prog = num(5) + ahead; c.laps = num(6); c.steer = clamp(num(4), -1, 1);
        const fl = num(7);
        c.pit = fl & 2 ? { stage: fl & 1 ? 'stop' : 'go' } : null;
        const p = at(tr, c.s, c.d); c.x = p.x; c.z = p.z; c.idx = p.i; c.th = c.h = p.a + num(3);
        c.wheel += v * dt / 0.34;
      }
    },
    // Crashes with friends' cars. Only my car is moved here: their phones move theirs, so both feel the hit.
    netContacts() {
      const tr = this.tr, me = this.me, LEN = 4.5, WID = 1.8;
      if (!me || (me.pit && me.pit.stage === 'stop')) return;
      let moved = false;
      for (const o of this.cars) {
        if (o === me || o.left || o.stale || !o.seen || (o.pit && o.pit.stage === 'stop')) continue;
        const ds = wrapS(o.s - me.s, tr.L), dd = o.d - me.d;
        if (!(Math.abs(ds) < LEN && Math.abs(dd) < WID)) continue; // Also for a number that isn't one.
        const penS = LEN - Math.abs(ds), penD = WID - Math.abs(dd), fresh = this.t - (o.bumpAt ?? -9) > 0.35;
        moved = true;
        if (penD / WID < penS / LEN) {
          // Side by side: pushed apart, and a little knock to the steering.
          const side = Math.sign(dd || 1);
          me.d -= side * penD * 0.6; me.th -= side * 0.04; me.v *= 0.995;
          if (fresh) { o.bumpAt = this.t; sfx.tone(200, 0.08, 'sawtooth', 0.04, 90); this.shake = Math.max(this.shake, 0.12); }
        } else {
          // Nose to tail: the car behind loses speed, the one in front is shoved on (and a big hit can turn it).
          const behind = ds > 0, step = penS * 0.6 * (behind ? -1 : 1);
          me.s += step; me.prog += step;
          const rel = behind ? me.v - o.v : o.v - me.v; // How fast the car behind comes in.
          if (fresh && rel > 0) {
            o.bumpAt = this.t;
            if (behind) me.v -= rel * 0.6;
            else { me.v += rel * 0.4; if (rel > 8) me.th += (Math.random() < 0.5 ? -1 : 1) * Math.min(0.25, rel * 0.012); }
            if (rel > 3) { sfx.tone(160, 0.15, 'sawtooth', 0.05, 70); this.shake = Math.min(0.5, rel * 0.03); me.hit = 0.3; }
          }
        }
      }
      if (moved) { me.s = ((me.s % tr.L) + tr.L) % tr.L; const p = at(tr, me.s, me.d); me.x = p.x; me.z = p.z; }
    },
    // The host pressed START: everyone in the room gets this at the same moment.
    beginFriends(m) {
      const net = this.net, tr = this.tr = track(this.ti);
      this.mode = 'race';
      if (Arcade.best) Arcade.best(this.boardId);
      this.t = 0; this.cars = []; this.me = null; this.bestLap = null; this.lightsT = 0; this.lights = 0; this.jump = 0; this.radio = {};
      this.result = null; this.outAt = undefined; this.shake = 0; this.keys = {}; this.btn = {}; this.fingers.clear(); this.finalPlace = 0;
      net.race = m.race; net.results = {}; net.over = false; net.sendT = 0; net.pingT = 0;
      // The race clock starts by this moment at the latest, also for someone who is in another tab: the five lights take
      // 4.4 seconds, then the room's own wait, and 3 more for a phone that is slow to get going.
      net.outBy = performance.now() / 1000 + 4.4 + (m.race.out || 0) + 3;
      m.race.grid.forEach((id, k) => {
        const p = net.players.find((q) => q.id === id), slot = p ? p.slot : k, name = p ? p.name : 'PLAYER ' + (slot + 1);
        const liv = SLOTS[slot % SLOTS.length], mine = id === net.you;
        const c = carState({ team: name, col: liv.col, col2: liv.col2, name, code: mine ? 'YOU' : short(name), num: liv.num }, false);
        Object.assign(c, { id, room: slot, mesh: meshOf(slot % 8), remote: !mine, slot: k });
        // The grid: two by two, 8 m apart (the same as a race against the computer).
        c.box = (tr.box + (k - 4) * 6 + tr.N) % tr.N;
        const back = 12 + k * 8; c.s = tr.L - back; c.prog = -back; c.d = (k % 2 ? 1 : -1) * tr.hw * 0.45;
        const q = at(tr, c.s, c.d); c.x = q.x; c.z = q.z; c.h = c.th = q.a; c.idx = q.i;
        if (mine) this.me = c;
        this.cars.push(c);
      });
      if (!this.me) { this.toScreen('room'); return; }
      this.phase = 'grid'; this.lightsOut = false; this.gridT = 0; this.camSet = false; this.order = this.cars.slice(); this.doneT = 0;
      this.say('LIGHTS', FRIEND_LAPS + ' laps against your friends. Wait for the lights!', '#ffd56b');
      setScore('-:--.--');
    },
    // You crossed the line: tell the room. Your place comes back with the finish times (a friend may have crossed
    // the line a moment before you, and that news can still be on its way).
    netFinish() {
      const me = this.me, net = this.net;
      if (net.ws && !net.lost) { this.netSendRaw({ t: 'fin', time: me.finishT, best: this.bestLap, pits: me.pits }); this.say('CHEQUERED FLAG', '', '#ffd56b', 900); return; }
      this.netPlace(1 + this.cars.filter((c) => c !== me && c.finished && c.finishT < me.finishT).length);
    },
    // Your place, from the room's finish times (or as worked out here, without a connection).
    netPlace(place) {
      const net = this.net;
      if (!place) { const list = Object.entries(net.results).sort((a, b) => a[1].time - b[1].time); place = list.findIndex(([id]) => +id === net.you) + 1; }
      if (!place || place === this.finalPlace) return;
      const first = !this.finalPlace;
      this.finalPlace = place;
      if (!first) { this.say('PHOTO FINISH', 'You are P' + place, '#5ce1e6', 2000); return; }
      this.say(place === 1 ? 'YOU WIN!' : 'FINISHED P' + place, place === 1 ? 'You beat your friends!' : '', place === 1 ? '#ffd56b' : '#5ce1e6', 2400);
      if (place === 1) sfx.win();
    },
    backToRoom() {
      const net = this.net;
      if (!net || net.lost || !net.ws) { this.leave(true); this.toScreen('friends', net && net.lost ? 'Lost the connection to the room.' : ''); return; }
      this.ti = net.track; this.toScreen('room'); this.backAt = performance.now();
    },
    isHost() { return !!(this.net && this.net.you && this.net.host === this.net.you); },
    roomTrack(dir) {
      if (!this.isHost() || this.net.phase !== 'lobby') return;
      this.pickTrack(dir); this.net.track = this.ti; this.netSendRaw({ t: 'track', i: this.ti });
    },
    roomStart() {
      if (!this.isHost() || this.net.phase !== 'lobby' || !this.ready() || performance.now() - (this.backAt || -1e4) < 800) return; // Not the second tap of a double tap on BACK TO ROOM.
      this.netSendRaw({ t: 'start' });
    },

    /* ---------- Drawing ---------- */
    draw() {
      if (window.GP_NO_3D) return;
      if (!R && T && !failed) initRenderer();
      if (!R) return this.loading(failed ? "3D DIDN'T LOAD" : 'LOADING...', failed, failed ? 0 : ready3d());
      const want = MENUS.has(this.phase) ? this.ti : this.tr ? TRACKS.indexOf(this.tr.def) : this.ti;
      const building = 'BUILDING ' + TRACKS[want].name.toUpperCase() + '...';
      if (!S || S.ti !== want) {
        // Building a track takes a moment: show a loading screen for one frame first.
        if (this.buildAsk !== want) { this.buildAsk = want; return this.loading(building, false, ready3d()); }
        buildScene(track(want), want);
      }
      const on = ready3d(R, S.scene, S.cam, () => this.picture()); S.on = on === 1;
      if (on < 1) return this.loading(building, false, on);
      this.ui = [];
      this.picture();
      if (MENUS.has(this.phase)) {
        if (this.phase === 'menu') this.menu(); else if (this.phase === 'friends') this.friendsMenu(); else if (this.phase === 'join') this.joinMenu(); else this.roomMenu();
        return;
      }
      if (this.phase === 'results') { this.results(); return; }
      this.hud();
      this.sound();
    },
    // The 3D picture: the chosen track behind a menu, or the race.
    picture() {
      if (MENUS.has(this.phase)) { this.menuCam(); renderScene(); return; }
      syncCars(this);
      this.camera();
      renderScene(this);
    },
    loading(text, bad, on) {
      ctx.fillStyle = '#060b1f'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = C.ink; ctx.font = font(12); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(text, W / 2, H / 2);
      if (bad) { ctx.font = font(8); ctx.fillStyle = C.muted; ctx.fillText(T ? 'This device can\'t show 3D games' : 'Check your connection and try again', W / 2, H / 2 + 24); }
      else bar3d(on, W / 2, H / 2 + 22);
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
      const lens = WIDE ? 0.78 : 1, away = WIDE ? 1.2 : 1; // A wide picture: zoomed in a bit, from a bit further away.
      const bump = me.surf && me.v > 5 && !Arcade.calm() ? (Math.random() - 0.5) * (me.surf * 0.03) * Math.min(1, me.v / 40) : 0;
      if (this.phase === 'grid' && this.gridT < 3.4) {
        // The start: swoop down from above the grid to behind your car.
        const k = ease(clamp(this.gridT / 3.4, 0, 1));
        const fx = Math.cos(me.h), fz = Math.sin(me.h);
        const hx = me.x - fx * 6.2 * away, hz = me.z - fz * 6.2 * away;
        cam.position.set(lerp(me.x + fx * 40 - fz * 30, hx, k), lerp(60, 2.15 * away, k), lerp(me.z + fz * 40 + fx * 30, hz, k));
        cam.fov = 60 * lens; cam.near = 0.3; cam.far = 3000; cam.updateProjectionMatrix();
        cam.lookAt(lerp(me.x + fx * 10, me.x + fx * 6, k), 1, lerp(me.z + fz * 10, me.z + fz * 6, k));
        this.camSet = false;
        return;
      }
      if (this.phase === 'done' || this.phase === 'results') {
        const a = this.clock * 0.25, r = 9;
        cam.position.set(me.x + Math.cos(a) * r, 3.2, me.z + Math.sin(a) * r); cam.fov = 55 * lens; cam.updateProjectionMatrix();
        cam.lookAt(me.x, 0.8, me.z);
        return;
      }
      const fx = Math.cos(me.h), fz = Math.sin(me.h);
      if (this.view === 1) {
        // Cockpit: just above the driver's helmet.
        cam.position.set(me.x + fx * 0.22 + rnd() * 0.3, 1.0 + bump + rnd() * 0.2, me.z + fz * 0.22 + rnd() * 0.3);
        cam.fov = (68 + me.v * 0.08) * (WIDE ? 0.88 : 1); cam.near = 0.1; cam.updateProjectionMatrix();
        cam.lookAt(me.x + fx * 20, 0.45, me.z + fz * 20);
        this.camSet = false;
        return;
      }
      // Chase: follows a little behind the turn, so you can see the car slide.
      if (!this.camSet) { this.camH = me.th; this.camSet = true; }
      this.camH += wrapA(me.th + me.slip * 0.3 - this.camH) * Math.min(1, dt * 6);
      const cx = Math.cos(this.camH), cz = Math.sin(this.camH);
      const back = (5.9 + me.v * 0.014) * away, up = (2.05 + me.v * 0.004) * away;
      cam.position.set(me.x - cx * back + rnd(), up + bump + rnd() * 0.5, me.z - cz * back + rnd());
      cam.fov = (62 + me.v * 0.12) * lens; cam.near = 0.3; cam.far = S.far; cam.updateProjectionMatrix();
      cam.lookAt(me.x + cx * 6, 0.85, me.z + cz * 6);
      S.sunAt(me.x, me.z, tr);
    },

    /* ---------- The flat bits on top: race info, buttons ---------- */
    hud() {
      const me = this.me, tr = this.tr, race = this.mode === 'race', total = this.totalLaps();
      const box = (x, y, w, h) => { ctx.fillStyle = 'rgba(6,11,31,0.62)'; ctx.fillRect(x, y, w, h); };
      ctx.textBaseline = 'middle';
      // Place and lap, top left.
      box(6, 6, 112, 52);
      ctx.textAlign = 'left';
      if (race) {
        const pos = this.order.indexOf(me) + 1;
        ctx.font = font(20); ctx.fillStyle = pos === 1 ? '#ffd56b' : C.ink; ctx.fillText('P' + pos, 14, 26);
        ctx.font = font(8); ctx.fillStyle = C.muted; ctx.fillText('/' + this.order.length, 14 + ctx.measureText('P' + pos).width * 2.5 + 4, 30);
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
      // Speed, gear, tyres and fuel, bottom middle. Sideways at the top, where they don't hide the car. note: where the words next to them go.
      const kmh = Math.round(me.v * 3.6), gear = me.v < 1 ? 'N' : String(clamp(1 + Math.floor(me.v / GEAR_V), 1, GEARS));
      const by = WIDE ? 12 : H - 66, note = (k) => (WIDE ? 68 + k * 12 : by - 16 - k * 12);
      box(W / 2 - 62, by - 6, 136, 52);
      ctx.textAlign = 'center'; ctx.font = font(18); ctx.fillStyle = C.ink; ctx.fillText(String(kmh), W / 2 - 20, by + 12);
      ctx.font = font(6); ctx.fillStyle = C.muted; ctx.fillText('KM/H', W / 2 - 20, by + 32);
      ctx.font = font(12); ctx.fillStyle = '#ffd56b'; ctx.fillText(gear, W / 2 + 38, by + 9);
      // Revs: a bar that fills up through each gear.
      const rev = me.v < 1 ? 0.15 : (me.v >= GEAR_V * (GEARS - 1) ? Math.min(1, (me.v - GEAR_V * (GEARS - 1)) / (VTOP - GEAR_V * (GEARS - 1))) : (me.v / GEAR_V) % 1) * 0.75 + 0.25;
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(W / 2 - 56, by + 38, 64, 3);
      ctx.fillStyle = rev > 0.92 ? '#ff6b9a' : '#5ce1e6'; ctx.fillRect(W / 2 - 56, by + 38, 64 * rev, 3);
      if (race) {
        // The tyre ring (the tyre left: 100% new, red under 60%) and the fuel gauge (fills round like a dial).
        const life = clamp(1 - me.wear, 0, 1), tcol = life >= 0.7 ? '#7be07b' : life >= 0.6 ? '#ffd56b' : '#ff5a5a';
        const fcol = me.fuel > 0.35 ? '#7be07b' : me.fuel > 0.15 ? '#ffd56b' : '#ff5a5a';
        const ring = (x, k, col, letter) => {
          ctx.lineWidth = 4; ctx.strokeStyle = '#111'; ctx.beginPath(); ctx.arc(x, by + 27, 7, 0, TAU); ctx.stroke();
          if (k > 0) { ctx.lineWidth = 2.5; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(x, by + 27, 7, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.stroke(); }
          ctx.font = font(5); ctx.fillStyle = C.muted; ctx.fillText(letter, x + 0.5, by + 27.5);
          ctx.fillStyle = col; ctx.fillText(Math.round(k * 100) + '%', x, by + 41);
        };
        ring(W / 2 + 24, life, tcol, 'T');
        ring(W / 2 + 52, me.fuel, fcol, 'F');
      }
      if (me.tow > 0.15 && this.phase === 'race') { ctx.font = font(7); ctx.fillStyle = 'rgba(92,225,230,' + (0.4 + me.tow * 0.6) + ')'; ctx.fillText('SLIPSTREAM', W / 2, note(0)); }
      const tr2 = this.tr, lane = tr2.inPitZone(me.idx) && me.d * tr2.side > tr2.divD;
      const stopped = me.pit && me.pit.stage === 'stop';
      if (lane) { ctx.font = font(7); ctx.fillStyle = '#ffd56b'; ctx.fillText(stopped ? (me.pit.t < TYRE_STOP ? 'NEW TYRES + FUEL...' : 'FUEL...') : 'PIT LIMITER 80', W / 2, note(1)); }
      // A warning a lap before the fuel runs out (with the gas held down), and when the tyres are down to about 60%.
      if (race && this.phase === 'race' && !me.pit) {
        const left = total * tr.L - me.prog, fuelM = me.fuel * FUEL_LAPS * tr.L, toIn = ((tr.pitIn * DS - me.s) % tr.L + tr.L) % tr.L;
        let warn = null;
        if (me.fuel <= 0) warn = 'OUT OF FUEL: LIMP TO THE PITS';
        else if (fuelM < left && fuelM < toIn + tr.L) warn = 'FUEL LOW: BOX THIS LAP';
        else if (me.wear > TYRE_CLIFF - 0.03 && left > 1.3 * tr.L) warn = 'TYRES AT 60%: BOX THIS LAP?';
        if (warn && Math.floor(this.clock * 2) % 2) { ctx.font = font(6); ctx.fillStyle = me.fuel <= 0 ? '#ff6b9a' : '#ff9f5a'; ctx.fillText(warn, W / 2, note(2)); }
      }
      // The start lights.
      if (this.phase === 'grid') {
        box(W / 2 - 92, 72, 184, 46);
        for (let i = 0; i < 5; i++) {
          ctx.fillStyle = i < this.lights ? '#ff2236' : '#2a2030';
          ctx.beginPath(); ctx.arc(W / 2 - 72 + i * 36, 95, 13, 0, TAU); ctx.fill();
        }
      }
      // Buttons.
      // See-through round buttons over the track. A finger still counts anywhere in the old square (x, y, w, h).
      const button = (x, y, w, h, label, hold, on, col) => {
        const mx = x + w / 2, my = y + h / 2, r = Math.min(w, h) / 2 - 2;
        ctx.beginPath(); ctx.arc(mx, my, r, 0, TAU);
        ctx.fillStyle = on ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.08)'; ctx.fill();
        ctx.strokeStyle = col ? (on ? col : 'rgba(255,107,122,0.55)') : (on ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.4)'); ctx.lineWidth = 2; ctx.stroke();
        ctx.globalAlpha = on ? 1 : 0.75;
        ctx.fillStyle = col || C.ink; ctx.font = font(label.length > 2 ? 9 : 20); ctx.textAlign = 'center'; ctx.fillText(label, mx, my + 1);
        ctx.globalAlpha = 1;
        this.ui.push({ x, y, w, h, hold });
      };
      if (TOUCH && this.phase !== 'done') {
        if (!this.tilt || this.tiltSteer === undefined) { button(8, H - 104, 76, 96, '◀', 'L', this.btn.L); button(90, H - 104, 76, 96, '▶', 'R', this.btn.R); }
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
        if (c === this.me || c.left || c.stale) continue;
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
      ctx.font = font(26); ctx.fillStyle = '#0d0a15'; ctx.fillText('APEX GP', M2 + 3, 47); ctx.fillStyle = '#ffd56b'; ctx.fillText('APEX GP', M2, 44);
      ctx.font = font(7); ctx.fillStyle = C.ink; ctx.fillText('3D GRAND PRIX RACING', M2, 72);
      // The track card. Sideways it is the left column.
      const cx = WIDE ? X1 + 38 : 40, cw = WIDE ? COL - 76 : W - 80, cy = WIDE ? 16 : 92, ch = WIDE ? 304 : 250;
      ctx.fillStyle = 'rgba(6,11,31,0.72)'; ctx.fillRect(cx, cy, cw, ch);
      ctx.strokeStyle = 'rgba(126,170,255,0.4)'; ctx.lineWidth = 2; ctx.strokeRect(cx + 1, cy + 1, cw - 2, ch - 2);
      ctx.font = font(12); ctx.fillStyle = C.ink; ctx.fillText(def.name.toUpperCase(), M1, cy + 22);
      const m = mapShape(tr, 150);
      ctx.save(); ctx.translate(M1 - 75 + m.ox, cy + 40 + m.oy);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke(m.path);
      const s0 = at(tr, 0, 0); ctx.fillStyle = '#ff3b5c'; ctx.beginPath(); ctx.arc(s0.x * m.k, s0.z * m.k, 4, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.font = '12px "IBM Plex Mono", monospace'; ctx.fillStyle = C.ink;
      wrapText(def.blurb, M1, cy + (WIDE ? 228 : 206), WIDE ? cw - 16 : W - 110, 15);
      ctx.font = font(7); ctx.fillStyle = C.muted;
      const best = store.get(def.board), km = (tr.L / 1000).toFixed(2) + ' KM';
      if (WIDE) { ctx.fillText(km, M1, cy + 276); ctx.fillText('YOUR BEST LAP: ' + (best ? fmtLap(best) : 'NONE'), M1, cy + 290); }
      else ctx.fillText(km + '  ·  YOUR BEST LAP ' + (best ? fmtLap(best) : '-:--.--'), W / 2, cy + 238);
      // Arrows to change track.
      const arrow = (x, dir) => {
        ctx.fillStyle = 'rgba(6,11,31,0.72)'; ctx.fillRect(x, cy + 80, 34, 90);
        ctx.fillStyle = '#ffd56b'; ctx.font = font(16); ctx.fillText(dir < 0 ? '◀' : '▶', x + 17, cy + 126);
        this.ui.push({ x: x - 6, y: cy + 70, w: 46, h: 110, tap: () => this.pickTrack(dir) });
      };
      arrow(cx - 38, -1); arrow(cx + cw + 4, 1);
      for (let i = 0; i < TRACKS.length; i++) { ctx.fillStyle = i === this.ti ? '#ffd56b' : 'rgba(255,255,255,0.3)'; ctx.fillRect(M1 - 22 + i * 18, cy + ch + 10, 8, 8); }
      // Race or Time Trial.
      const pill = (x, y, w, h, title, sub, on, tap) => {
        ctx.fillStyle = on ? 'rgba(56,217,238,0.9)' : 'rgba(6,11,31,0.72)'; ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = on ? '#ffffff' : 'rgba(126,170,255,0.5)'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
        ctx.fillStyle = on ? '#06102e' : C.ink; ctx.font = font(10); ctx.fillText(title, x + w / 2, y + (sub ? h / 2 - 8 : h / 2));
        if (sub) { ctx.font = font(6); ctx.fillText(sub, x + w / 2, y + h / 2 + 11); }
        this.ui.push({ x, y, w, h, tap });
      };
      const my = WIDE ? 92 : 372;
      pill(WIDE ? X2 : 10, my, WIDE ? 100 : 122, 56, 'RACE', '5 LAPS VS 7 CARS', this.mode === 'race', () => { this.mode = 'race'; });
      pill(WIDE ? X2 + 103 : 139, my, WIDE ? 106 : 122, 56, 'TIME TRIAL', '3 LAPS ALONE', this.mode === 'tt', () => { this.mode = 'tt'; });
      pill(WIDE ? X2 + 212 : 268, my, WIDE ? 76 : 122, 56, 'FRIENDS', 'RACE BY CODE', false, () => this.toScreen('friends'));
      if (TOUCH) {
        ctx.font = font(7); ctx.fillStyle = C.ink; ctx.fillText('STEERING', M2, my + (WIDE ? 74 : 78));
        pill(M2 - 140, my + (WIDE ? 84 : 90), 136, 40, 'BUTTONS', '', !this.tilt, () => { if (this.tilt) this.askTilt(); });
        pill(M2 + 4, my + (WIDE ? 84 : 90), 136, 40, 'TILT', '', this.tilt, () => { if (!this.tilt) this.askTilt(); });
      }
      // Start.
      const sy = WIDE ? 250 : TOUCH ? 530 : 470, ready = this.ready();
      const pulse = 1 + Math.sin(this.clock * 4) * 0.03;
      ctx.save(); ctx.translate(M2, sy + 30); ctx.scale(pulse, pulse);
      ctx.fillStyle = ready ? '#ffd56b' : '#6b6450'; ctx.fillRect(-120, -30, 240, 60);
      ctx.fillStyle = '#06102e'; ctx.font = font(14); ctx.fillText(this.mode === 'race' ? 'START RACE' : 'START', 0, 1);
      ctx.restore();
      this.ui.push({ x: M2 - 120, y: sy, w: 240, h: 60, tap: () => this.go() });
      if (!TOUCH) { ctx.font = font(6); ctx.fillStyle = C.muted; ctx.fillText('LEFT/RIGHT: TRACK  ·  UP/DOWN: MODE  ·  ENTER: START', W / 2, sy + 84); ctx.fillText('F: RACE FRIENDS', W / 2, sy + 100); }
    },

    /* ---------- The friends screens ---------- */
    shade() {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(6,11,31,0.7)'); g.addColorStop(0.5, 'rgba(6,11,31,0.45)'); g.addColorStop(1, 'rgba(6,11,31,0.85)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    },
    heading(text, y) {
      ctx.textAlign = 'center'; ctx.font = font(16); ctx.fillStyle = '#0d0a15'; ctx.fillText(text, M1 + 2, y + 2); ctx.fillStyle = '#ffd56b'; ctx.fillText(text, M1, y);
    },
    // A button: kind 'go' (yellow), 'alt' (dark with a blue edge) or 'off' (greyed out, still tappable for a message).
    uiBtn(x, y, w, h, label, kind, tap, size) {
      ctx.fillStyle = kind === 'go' ? '#ffd56b' : kind === 'off' ? 'rgba(107,100,80,0.85)' : 'rgba(6,11,31,0.78)'; ctx.fillRect(x, y, w, h);
      if (kind === 'alt') { ctx.strokeStyle = 'rgba(126,170,255,0.6)'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2); }
      ctx.fillStyle = kind === 'alt' ? C.ink : '#06102e'; ctx.font = font(size || 11); ctx.textAlign = 'center'; ctx.fillText(label, x + w / 2, y + h / 2 + 1);
      this.ui.push({ x, y, w, h, tap });
    },
    note(text, y, col) {
      if (!text) return;
      ctx.font = '12px "IBM Plex Mono", monospace'; ctx.fillStyle = col || '#ff8fae'; ctx.textAlign = 'center';
      wrapText(text, M1, y, WIDE ? COL : W - 60, 15);
    },
    friendsMenu() {
      this.shade();
      this.heading('RACE FRIENDS', 50);
      const bx = WIDE ? X1 : 30, bw = WIDE ? COL : W - 60, by = WIDE ? 78 : 306; // The box with the words, and the buttons: under it, or right of it.
      ctx.fillStyle = 'rgba(6,11,31,0.72)'; ctx.fillRect(bx, 84, bw, 196);
      ctx.strokeStyle = 'rgba(126,170,255,0.4)'; ctx.lineWidth = 2; ctx.strokeRect(bx + 1, 85, bw - 2, 194);
      ctx.font = '13px "IBM Plex Mono", monospace'; ctx.fillStyle = C.ink;
      wrapText('Race your friends live, each on your own phone or computer. One of you makes a room and sends the code to the others.', M1, 136, WIDE ? COL - 20 : W - 100, 17);
      ctx.font = font(8); ctx.fillStyle = '#5ce1e6'; ctx.fillText(FRIEND_LAPS + ' LAPS · UP TO 8 PLAYERS', M1, 200);
      ctx.fillStyle = '#ff8fae'; ctx.fillText('CARS CAN CRASH!', M1, 222);
      const name = Arcade.player && Arcade.player.lastName ? Arcade.player.lastName() : '';
      ctx.font = font(6); ctx.fillStyle = C.muted;
      ctx.fillText(name ? 'YOU RACE AS ' + name : 'NO NAME SAVED: YOU RACE AS PLAYER 1, 2...', M1, 254);
      this.uiBtn(M2 - 144, by, 288, 60, 'MAKE A ROOM', 'go', () => this.makeRoom(), 13);
      this.uiBtn(M2 - 144, by + 74, 288, 60, 'JOIN WITH A CODE', 'alt', () => this.toScreen('join'), 11);
      this.note(this.friendMsg, WIDE ? 312 : 474);
      this.uiBtn(M2 - 80, WIDE ? 236 : 548, 160, 44, '◀ BACK', 'alt', () => this.toScreen('menu'), 9);
      if (!TOUCH) { ctx.font = font(6); ctx.fillStyle = C.muted; ctx.fillText('ENTER: MAKE A ROOM  ·  J: JOIN  ·  BACKSPACE: BACK', W / 2, 612); }
    },
    joinMenu() {
      this.shade();
      this.heading('JOIN A ROOM', 44);
      ctx.font = font(7); ctx.fillStyle = C.ink; ctx.fillText('TYPE YOUR FRIEND\'S CODE', M1, 74);
      const t = this.typed || '';
      for (let i = 0; i < 4; i++) {
        const x = M1 - 116 + i * 60;
        ctx.fillStyle = 'rgba(6,11,31,0.85)'; ctx.fillRect(x, 92, 52, 62);
        ctx.strokeStyle = i === t.length ? '#ffd56b' : 'rgba(126,170,255,0.5)'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, 93, 50, 60);
        if (t[i]) { ctx.font = font(24); ctx.fillStyle = '#ffd56b'; ctx.fillText(t[i], x + 27, 125); }
      }
      // The keys: the 20 letters a code can have. Under the code, or right of it.
      const kx = WIDE ? X2 : 24, ky = WIDE ? 36 : 178, kd = WIDE ? 59 : 72;
      for (let i = 0; i < CODE_LETTERS.length; i++) {
        const ch = CODE_LETTERS[i], x = kx + (i % 5) * kd, y = ky + Math.floor(i / 5) * 58;
        this.uiBtn(x, y, kd - 8, 50, ch, 'alt', () => this.typeCode(ch), 16);
      }
      this.uiBtn(kx, ky + 234, kd * 2 - 8, 52, 'DELETE', 'alt', () => this.typeCode(null), 9);
      this.uiBtn(kx + kd * 2, ky + 234, kd * 3 - 8, 52, 'JOIN', t.length === 4 ? 'go' : 'off', () => this.typeCode('GO'), 12);
      this.note(this.friendMsg, WIDE ? 200 : 494);
      this.uiBtn(M1 - 80, WIDE ? 262 : 548, 160, 44, '◀ BACK', 'alt', () => this.toScreen('friends'), 9);
    },
    roomMenu() {
      const net = this.net;
      this.shade();
      if (!net) return;
      const host = this.isHost(), ok = net.open && net.you;
      ctx.font = font(10); ctx.fillStyle = C.ink; ctx.fillText('FRIENDS ROOM', M1, 26);
      // The code, big.
      const bx = WIDE ? X1 : 40, bw = WIDE ? COL : W - 80, px = WIDE ? X2 : 40, py = WIDE ? 28 : 210; // The boxes, and the list of players: under them, or right of them.
      ctx.fillStyle = 'rgba(6,11,31,0.8)'; ctx.fillRect(bx, 42, bw, 92);
      ctx.strokeStyle = 'rgba(255,213,107,0.6)'; ctx.lineWidth = 2; ctx.strokeRect(bx + 1, 43, bw - 2, 90);
      ctx.font = font(6); ctx.fillStyle = C.muted; ctx.fillText('ROOM CODE', M1, 56);
      if (ok) {
        ctx.font = font(30); ctx.fillStyle = '#ffd56b'; ctx.fillText(net.code.split('').join(' '), M1, 90);
        ctx.font = font(6); ctx.fillStyle = C.ink; ctx.fillText('SEND THIS CODE TO YOUR FRIENDS', M1, 120);
      } else { ctx.font = font(10); ctx.fillStyle = C.ink; ctx.fillText(Math.floor(this.clock * 3) % 2 ? 'CONNECTING...' : 'CONNECTING..', M1, 92); }
      // The track: the host picks it.
      ctx.fillStyle = 'rgba(6,11,31,0.72)'; ctx.fillRect(bx, 144, bw, 50);
      ctx.font = font(10); ctx.fillStyle = C.ink; ctx.fillText(TRACKS[this.ti].name.toUpperCase(), M1, 162);
      ctx.font = font(6); ctx.fillStyle = C.muted; ctx.fillText(host ? 'TAP THE ARROWS TO CHANGE TRACK' : 'THE HOST PICKS THE TRACK', M1, 182);
      if (host && net.phase === 'lobby') {
        const arrow = (x, dir) => {
          ctx.fillStyle = 'rgba(6,11,31,0.85)'; ctx.fillRect(x, 144, 34, 50);
          ctx.fillStyle = '#ffd56b'; ctx.font = font(14); ctx.fillText(dir < 0 ? '◀' : '▶', x + 17, 170);
          this.ui.push({ x: x - 8, y: 136, w: 50, h: 66, tap: () => this.roomTrack(dir) });
        };
        arrow(WIDE ? bx : 4, -1); arrow(WIDE ? bx + bw - 34 : W - 38, 1);
      }
      // Who is in.
      ctx.textAlign = 'left'; ctx.font = font(6); ctx.fillStyle = C.muted; ctx.fillText('PLAYERS ' + net.players.length + '/8', px + 4, py);
      net.players.forEach((p, i) => {
        const y = py + 10 + i * (WIDE ? 38 : 30), mine = p.id === net.you, liv = SLOTS[p.slot % SLOTS.length];
        ctx.fillStyle = mine ? 'rgba(47,107,255,0.6)' : 'rgba(6,11,31,0.72)'; ctx.fillRect(px, y, bw, 26);
        ctx.fillStyle = liv.col; ctx.fillRect(px, y, 6, 26);
        ctx.textAlign = 'left'; ctx.font = font(8); ctx.fillStyle = C.ink; ctx.fillText(p.name + (mine ? ' (YOU)' : ''), px + 16, y + 14);
        ctx.textAlign = 'right'; ctx.font = font(6);
        if (p.id === net.host) { ctx.fillStyle = '#ffd56b'; ctx.fillText('HOST', px + bw - 8, y + 14); }
        else if (net.phase === 'race' && p.racing) { ctx.fillStyle = '#5ce1e6'; ctx.fillText('RACING', px + bw - 8, y + 14); }
      });
      ctx.textAlign = 'center';
      // Start, or wait.
      const me = net.players.find((p) => p.id === net.you), raceOn = net.phase === 'race';
      let line = '';
      if (!ok) line = '';
      else if (raceOn) line = me && me.racing ? 'Waiting for the others to finish the race...' : 'A race is on. You will race in the next one.';
      else if (host) line = net.players.length < 2 ? 'Waiting for friends to join... You can also start alone.' : '';
      else line = 'Waiting for the host to start the race...';
      this.note(line, WIDE ? 220 : 476, C.ink);
      if (host && ok) this.uiBtn(M1 - 120, WIDE ? 244 : 500, 240, 56, 'START RACE', !raceOn && this.ready() ? 'go' : 'off', () => this.roomStart(), 14);
      this.uiBtn(M1 - 80, WIDE ? 308 : 574, 160, 44, 'LEAVE', 'alt', () => this.leave(), 9);
      if (!TOUCH) { ctx.font = font(6); ctx.fillStyle = C.muted; ctx.fillText((host ? 'ENTER: START  ·  ' : '') + 'BACKSPACE: LEAVE', W / 2, 630); }
    },
    // The results of a friends race: filled in as friends cross the line.
    friendsResults() {
      const net = this.net, me = this.me;
      ctx.fillStyle = 'rgba(6,11,31,0.78)'; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = font(14); ctx.fillStyle = '#ffd56b'; ctx.fillText('RESULTS', W / 2, WIDE ? 32 : 52);
      ctx.font = font(7); ctx.fillStyle = C.muted; ctx.fillText(this.tr.def.name.toUpperCase() + ' · ' + FRIEND_LAPS + ' LAPS · FRIENDS', W / 2, WIDE ? 56 : 76);
      const rows = [];
      for (const [id, r] of Object.entries(net.results || {})) rows.push({ id: +id, name: r.name, col: SLOTS[(r.slot || 0) % SLOTS.length].col, time: r.time, best: r.best, pits: r.pits, done: true });
      if (me && me.finished && !rows.some((r) => r.id === net.you)) rows.push({ id: net.you, name: me.name, col: me.col, time: me.finishT, best: this.bestLap, pits: me.pits, done: true });
      rows.sort((a, b) => a.time - b.time);
      for (const c of this.order) if (!c.left && !rows.some((r) => r.id === c.id)) rows.push({ id: c.id, name: c.name, col: c.col, laps: c.laps, done: false, dnf: net.over || c.dnf });
      const lead = rows.length && rows[0].done ? rows[0].time : 0;
      rows.slice(0, 8).forEach((r, i) => {
        const [x, y, w] = this.rowAt(i, 100), mine = r.id === net.you;
        ctx.fillStyle = mine ? 'rgba(47,107,255,0.6)' : 'rgba(255,255,255,0.06)'; ctx.fillRect(x, y, w, 34);
        ctx.fillStyle = r.col; ctx.fillRect(x, y, 5, 34);
        ctx.textAlign = 'left'; ctx.font = font(11); ctx.fillStyle = r.done && i < 3 ? ['#ffd56b', '#d9dde6', '#e0a070'][i] : C.ink; ctx.fillText(r.done ? String(i + 1) : '-', x + 14, y + 17);
        ctx.font = font(8); ctx.fillStyle = C.ink; ctx.fillText(mine ? 'YOU' : r.name, x + 46, y + 12);
        ctx.font = font(6); ctx.fillStyle = C.muted;
        ctx.fillText(r.done ? 'BEST LAP ' + (r.best ? fmtT(r.best) : '-:--.--') + ' · ' + r.pits + (r.pits === 1 ? ' STOP' : ' STOPS') : 'LAP ' + Math.min(FRIEND_LAPS, r.laps + 1) + '/' + FRIEND_LAPS, x + 46, y + 25);
        ctx.textAlign = 'right'; ctx.font = font(8); ctx.fillStyle = r.done ? C.ink : r.dnf ? '#ff6b9a' : '#5ce1e6';
        ctx.fillText(r.done ? (i === 0 ? fmtT(r.time) : '+' + (r.time - lead).toFixed(2) + 's') : r.dnf ? 'DNF' : 'RACING', x + w - 10, y + 17);
      });
      ctx.textAlign = 'center'; ctx.font = font(8); ctx.fillStyle = C.ink;
      ctx.fillText('YOUR BEST LAP: ' + (this.bestLap ? fmtT(this.bestLap) : 'NONE'), W / 2, WIDE ? 256 : 440);
      if (!net.over && rows.some((r) => !r.done)) { ctx.font = font(6); ctx.fillStyle = C.muted; ctx.fillText('WAITING FOR THE OTHERS TO FINISH...', W / 2, WIDE ? 274 : 462); }
      this.uiBtn(W / 2 - 120, H - (WIDE ? 68 : 110), 240, 50, net.lost ? 'CONTINUE' : 'BACK TO ROOM', 'go', () => this.end(), 11);
    },

    /* ---------- The results ---------- */
    // Where a row of the results goes (left, top, width), with the first one at y0. Sideways: two columns of four.
    rowAt(i, y0) { return WIDE ? [i < 4 ? 20 : W / 2 + 5, 74 + (i % 4) * 40, W / 2 - 25] : [24, y0 + i * 40, W - 48]; },
    results() {
      this.resT = (this.resT || 0);
      if (this.net) { this.friendsResults(); return; }
      ctx.fillStyle = 'rgba(6,11,31,0.78)'; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const def = this.tr.def;
      ctx.font = font(14); ctx.fillStyle = '#ffd56b'; ctx.fillText(this.mode === 'race' ? 'RESULTS' : 'TIME TRIAL', W / 2, WIDE ? 32 : 52);
      ctx.font = font(7); ctx.fillStyle = C.muted; ctx.fillText(def.name.toUpperCase() + (this.mode === 'race' ? ' · 5 LAPS' : ''), W / 2, WIDE ? 56 : 76);
      if (this.mode === 'race' && this.result) {
        const lead = this.result[0].t;
        this.result.forEach((r, i) => {
          const [x, y, w] = this.rowAt(i, 104), c = r.c, mine = c === this.me;
          ctx.fillStyle = mine ? 'rgba(47,107,255,0.6)' : 'rgba(255,255,255,0.06)'; ctx.fillRect(x, y, w, 34);
          ctx.fillStyle = c.col; ctx.fillRect(x, y, 5, 34);
          ctx.textAlign = 'left'; ctx.font = font(11); ctx.fillStyle = i < 3 ? ['#ffd56b', '#d9dde6', '#e0a070'][i] : C.ink; ctx.fillText(String(i + 1), x + 14, y + 17);
          ctx.font = font(8); ctx.fillStyle = C.ink; ctx.fillText(mine ? 'YOU' : c.name, x + 46, y + 12);
          ctx.font = font(6); ctx.fillStyle = C.muted; ctx.fillText(c.team.toUpperCase() + ' · ' + c.pits + (c.pits === 1 ? ' STOP' : ' STOPS'), x + 46, y + 25);
          ctx.textAlign = 'right'; ctx.font = font(8); ctx.fillStyle = C.ink;
          ctx.fillText(i === 0 ? fmtT(r.t) : '+' + (r.t - lead).toFixed(2) + 's', x + w - 10, y + 17);
        });
      }
      ctx.textAlign = 'center'; ctx.font = font(8); ctx.fillStyle = C.ink;
      const yb = WIDE ? (this.mode === 'race' ? 256 : 150) : this.mode === 'race' ? 440 : 200, yc = H - (WIDE ? 68 : 110); // yc: the CONTINUE button.
      ctx.fillText('YOUR BEST LAP: ' + (this.bestLap ? fmtT(this.bestLap) : 'NONE'), W / 2, yb);
      if (!this.bestLap) { ctx.font = font(6); ctx.fillStyle = C.muted; ctx.fillText('Every lap was cut (track limits)', W / 2, yb + 18); }
      ctx.fillStyle = '#ffd56b'; ctx.fillRect(W / 2 - 110, yc, 220, 50);
      ctx.fillStyle = '#06102e'; ctx.font = font(11); ctx.fillText('CONTINUE', W / 2, yc + 26);
      this.ui.push({ x: W / 2 - 110, y: yc, w: 220, h: 50, tap: () => this.end() });
    },

    /* ---------- Engine sound ---------- */
    sound() {
      const me = this.me;
      if (!me || this.phase === 'results') { engineSound(0); return; }
      const gear = clamp(1 + Math.floor(me.v / GEAR_V), 1, GEARS), g = me.v < 1 ? 0 : gear === GEARS ? Math.min(1, (me.v - GEAR_V * (GEARS - 1)) / (VTOP - GEAR_V * (GEARS - 1))) : (me.v / GEAR_V) % 1;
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
  if (game.tilt && TOUCH) {
    // iPhones and iPads forget the "motion and orientation" yes each time the page is closed, and only ask again from a tap.
    // Without that the car got no tilt at all (and TILT hides the ◀ ▶ buttons). So the first tap in Apex GP asks again;
    // a "no" switches back to the buttons.
    const D = window.DeviceOrientationEvent;
    if (D && typeof D.requestPermission === 'function' && typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      let asking = false;
      const done = () => ['pointerup', 'click'].forEach((t) => document.removeEventListener(t, ask, true));
      const ask = () => {
        const c = Arcade.current && Arcade.current();
        if (asking || !c || c.id !== 'gp') return;
        if (!game.tilt) { done(); return; }
        asking = true;
        D.requestPermission().then((r) => {
          asking = false; done();
          if (r === 'granted') listenTilt(); else { game.tilt = false; store.set('gptilt', 0); }
        }, () => { asking = false; }); // Not counted as a tap: try again at the next one.
      };
      ['pointerup', 'click'].forEach((t) => document.addEventListener(t, ask, true));
    } else listenTilt();
  }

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

  /* =====================================================================
     The 3D world. Built once per track (the first time it is shown), and thrown away when another track is picked.
     ===================================================================== */
  let R = null, S = null, lastQ = null; // lastQ: the picture quality the game was opened with (Arcade.gfx knows what helped here before).
  function initRenderer() {
    if (lastQ === null) lastQ = Arcade.gfx ? Arcade.gfx.start('gp', 2, -1) : 2;
    try { R = new T.WebGLRenderer({ antialias: lastQ >= 0, powerPreference: 'high-performance' }); } catch (e) { failed = true; R = null; return; }
    R.setPixelRatio(1); R.outputColorSpace = T.SRGBColorSpace;
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
    R.q = lastQ; R.lag = 1 / 60; R.watch = 0; // Quality: 2 = everything, 1 = no shadows and a smaller picture, 0 = smaller, less scenery, -1 = smallest, no smooth edges.
  }
  const rnd = (a, b) => a + Math.random() * (b - a);
  function canvasTex(w, h, paint, repeat) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  }
  function speckle(g, w, h, n, cols, size) { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; const s = size * (0.5 + Math.random()); g.fillRect(Math.random() * w, Math.random() * h, s, s); } }
  const mtx = (x, y, z, ry, sx, sy, sz) => { const o = new T.Object3D(); o.position.set(x, y, z); o.rotation.y = ry || 0; o.scale.set(sx ?? 1, sy ?? 1, sz ?? 1); o.updateMatrix(); return o.matrix.clone(); };
  function inst(geo, mat, list, opt = {}) {
    if (!list.length) return null;
    const m = new T.InstancedMesh(geo, mat, list.length);
    list.forEach((it, k) => { m.setMatrixAt(k, it.m || it); if (it.c) m.setColorAt(k, new T.Color(it.c)); });
    m.castShadow = !!opt.cast; m.receiveShadow = !!opt.receive;
    S.scene.add(m); return m;
  }
  // Joins many small shapes (same kind of material) into one, so they draw in one go. Each gets a colour.
  function merge(parts) {
    const geos = parts.map(({ geo, m, c }) => {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      g.applyMatrix4(m);
      const n = g.attributes.position.count, col = new Float32Array(n * 3), cc = new T.Color(c || '#ffffff');
      for (let i = 0; i < n; i++) { col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b; }
      g.setAttribute('color', new T.BufferAttribute(col, 3));
      return g;
    });
    const out = new T.BufferGeometry();
    for (const name of ['position', 'normal', 'uv', 'color']) {
      const size = geos[0].attributes[name].itemSize, total = geos.reduce((s, g) => s + g.attributes[name].count, 0), arr = new Float32Array(total * size);
      let o = 0; for (const g of geos) { arr.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
      out.setAttribute(name, new T.BufferAttribute(arr, size));
    }
    geos.forEach((g) => g.dispose());
    return out;
  }
  // Points round the lap from a to b (b may be past the end: it wraps round).
  const span = (tr, a, b, step = 1) => { const out = []; for (let i = a; i <= b; i += step) out.push(((i % tr.N) + tr.N) % tr.N); return out; };
  // A flat band along the track between two distances from the middle. off(i) -> [left d, right d].
  function band(tr, list, off, y, opt = {}) {
    const n = list.length, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), col = opt.col ? new Float32Array(n * 6) : null, idx = [];
    let v = 0;
    list.forEach((i, k) => {
      const [a, b] = off(i), rx = -tr.tz[i], rz = tr.tx[i], yy = typeof y === 'function' ? y(i) : y;
      pos.set([tr.x[i] + rx * a, yy, tr.z[i] + rz * a, tr.x[i] + rx * b, yy, tr.z[i] + rz * b], k * 6);
      if (k) v += DS / (opt.vlen || 10);
      const u0 = opt.uw ? a / opt.uw : 0, u1 = opt.uw ? b / opt.uw : 1;
      uv.set([u0, v, u1, v], k * 4);
      if (col) { const c = opt.col(i); col.set([c, c, c * (opt.blue || 1), c, c, c * (opt.blue || 1)], k * 6); }
      if (k < n - 1) { const p = k * 2; idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    if (col) g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    // Facing up whichever way the points run.
    const nrm = g.attributes.normal; for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
    return g;
  }
  // A standing wall along the track, at distance d(i) from the middle, from y0 to y1.
  function fence(tr, list, d, y0, y1, ulen) {
    const n = list.length, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = [];
    let u = 0;
    list.forEach((i, k) => {
      const dd = d(i), x = tr.x[i] - tr.tz[i] * dd, z = tr.z[i] + tr.tx[i] * dd;
      pos.set([x, y0, z, x, y1, z], k * 6);
      if (k) u += DS / ulen;
      uv.set([u, 0, u, 1], k * 4);
      if (k < n - 1) { const p = k * 2; idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  // Runs of points where test(i) is true, as lists (wrapping round the end of the lap).
  function runs(tr, test) {
    const out = []; let cur = null;
    const N = tr.N; let first = 0; while (first < N && test(first)) first++;
    if (first === N) return [span(tr, 0, N)];
    for (let k = 1; k <= N; k++) {
      const i = (first + k) % N;
      if (test(i)) { if (!cur) { cur = [(i + N - 1) % N]; out.push(cur); } cur.push(i); } else if (cur) { cur.push(i); cur = null; }
    }
    return out;
  }

  /* ---------- Textures ---------- */
  const BRANDS = [['VOLTA', '#1d3fb8', '#ffffff'], ['PIXEL COLA', '#d7263d', '#ffffff'], ['jurtu.com', '#06102e', '#f3cf7c'], ['NORTHWIND', '#f4f4f4', '#0f3d6e'], ['ZEPHYR TYRES', '#ffd23f', '#16181d'], ['ORBIT', '#12a4a8', '#ffffff'], ['SKYLINE BANK', '#16181d', '#5ce1e6'], ['KOMET', '#ff7a1a', '#ffffff']];
  function textures(theme) {
    const X = {};
    X.road = canvasTex(256, 512, (g, w, h) => {
      g.fillStyle = theme === 'desert' ? '#34363b' : '#393b40'; g.fillRect(0, 0, w, h);
      speckle(g, w, h, 9000, ['#3a3c42', '#52545a', '#5b5d63', '#34363b'], 1.6);
      g.fillStyle = 'rgba(0,0,0,0.08)'; for (let i = 0; i < 6; i++) g.fillRect(rnd(30, w - 30), 0, rnd(2, 6), h);
      g.fillStyle = '#eeeeee'; g.fillRect(6, 0, 6, h); g.fillRect(w - 12, 0, 6, h);
    }, true);
    X.road.anisotropy = 8;
    X.kerb = canvasTex(32, 64, (g, w, h) => { g.fillStyle = '#d42a2a'; g.fillRect(0, 0, w, h / 2); g.fillStyle = '#f2f2f2'; g.fillRect(0, h / 2, w, h / 2); g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(0, 0, 3, h); }, true);
    X.grass = canvasTex(64, 256, (g, w, h) => {
      g.fillStyle = '#4f8f3a'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#5a9c42'; g.fillRect(0, 0, w, h / 2);
      speckle(g, w, h, 900, ['#457f33', '#64a84a', '#3d722d'], 1.5);
    }, true);
    X.gravel = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#c9b48a'; g.fillRect(0, 0, w, h); speckle(g, w, h, 3000, ['#b39d73', '#ddc9a0', '#a68f66', '#e8d8b4'], 1.6); }, true);
    X.tarmac = canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = theme === 'desert' ? '#5a5c62' : '#5d5f63'; g.fillRect(0, 0, w, h); speckle(g, w, h, 2000, ['#55575b', '#66686c'], 1.4);
      if (theme === 'desert') { g.fillStyle = '#2a5bd7'; g.fillRect(0, 0, w, 20); g.fillStyle = '#d7263d'; g.fillRect(0, 64, w, 20); }
    }, true);
    X.pit = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#4b4d52'; g.fillRect(0, 0, w, h); speckle(g, w, h, 1500, ['#444649', '#57595d'], 1.4); g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, 3, h); }, true);
    X.ground = canvasTex(256, 256, (g, w, h) => {
      const base = theme === 'desert' ? '#d8b98a' : theme === 'street' ? '#a8a49a' : '#5b9a43';
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      speckle(g, w, h, 5000, theme === 'desert' ? ['#cfae7c', '#e0c497', '#c6a372'] : theme === 'street' ? ['#9d998f', '#b3afa5', '#96928a'] : ['#548f3d', '#64a54b', '#4b8337'], 3);
    }, true);
    X.ads = canvasTex(1024, 64, (g, w, h) => {
      BRANDS.forEach(([t, bg, fg], i) => {
        g.fillStyle = bg; g.fillRect(i * 128, 0, 128, h);
        g.fillStyle = fg; g.font = 'bold ' + (t.length > 8 ? 17 : 22) + 'px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(t, i * 128 + 64, h / 2 + 2);
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(i * 128 + 126, 0, 2, h);
      });
    }, true);
    X.barrier = canvasTex(256, 64, (g, w, h) => {
      if (theme === 'forest') { // Tyre wall with a strip of ads above.
        g.fillStyle = '#1b1c1f'; g.fillRect(0, h * 0.45, w, h * 0.55);
        for (let x = 0; x < w; x += 16) { g.fillStyle = '#2b2c30'; g.beginPath(); g.arc(x + 8, h * 0.72, 7, 0, TAU); g.fill(); }
        g.fillStyle = '#e8e8e8'; g.fillRect(0, h * 0.42, w, 3);
      } else { g.fillStyle = '#e9e9e6'; g.fillRect(0, h * 0.45, w, h * 0.55); g.fillStyle = 'rgba(0,0,0,0.12)'; for (let x = 0; x < w; x += 64) g.fillRect(x, h * 0.45, 2, h); }
      g.drawImage(X.ads.image, 0, 0, 1024, 64, 0, 0, w, h * 0.45);
    }, true);
    X.fence = canvasTex(64, 64, (g, w, h) => {
      g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(200,205,210,0.75)'; g.lineWidth = 1.2;
      for (let i = -64; i < 128; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke(); g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); }
      g.fillStyle = 'rgba(120,125,130,0.9)'; g.fillRect(0, 0, 3, h); g.fillRect(0, 0, w, 2);
    }, true);
    X.crowd = canvasTex(256, 128, (g, w, h) => {
      g.fillStyle = '#2a2d36'; g.fillRect(0, 0, w, h);
      const cols = ['#d7263d', '#f2c230', '#2f6bff', '#ffffff', '#12a4a8', '#ff7a1a', '#7b4bff', '#e8c39e', '#8a5a3c', '#1b1c1f', '#b8e65c'];
      for (let r = 0; r < 8; r++) for (let x = 0; x < w; x += 6) { if (Math.random() < 0.12) continue; g.fillStyle = cols[Math.floor(Math.random() * cols.length)]; g.fillRect(x + rnd(-1, 1), r * 16 + 4, 4, 7); g.fillStyle = '#e3b48f'; g.fillRect(x + 0.5, r * 16 + 1, 3, 3); }
    }, true);
    X.windows = canvasTex(64, 64, (g, w, h) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = Math.random() < 0.2 ? '#7d8da3' : '#3f5470'; g.fillRect(x * 16 + 3, y * 16 + 4, 10, 9); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x * 16 + 3, y * 16 + 4, 10, 2); }
    }, true);
    X.night = canvasTex(64, 64, (g, w, h) => {
      g.fillStyle = '#20232d'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const on = Math.random() < 0.55; g.fillStyle = on ? ['#ffd88a', '#fff2c6', '#9ad8ff'][Math.floor(Math.random() * 3)] : '#2d313d'; g.fillRect(x * 8 + 2, y * 8 + 2, 4, 4); }
    }, true);
    X.glow = canvasTex(64, 64, (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,250,230,0.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
    X.blob = canvasTex(64, 64, (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(0,0,0,0.7)'); r.addColorStop(0.6, 'rgba(0,0,0,0.35)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
    X.sky = canvasTex(32, 512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      if (theme === 'desert') { gr.addColorStop(0, '#02030b'); gr.addColorStop(0.42, '#0b1430'); gr.addColorStop(0.5, '#2c2440'); gr.addColorStop(0.53, '#120f1c'); gr.addColorStop(1, '#0a0a10'); }
      else if (theme === 'street') { gr.addColorStop(0, '#3f78c8'); gr.addColorStop(0.45, '#9fc7ee'); gr.addColorStop(0.5, '#f3dcc0'); gr.addColorStop(0.53, '#c9d6e2'); gr.addColorStop(1, '#8aa0b8'); }
      else { gr.addColorStop(0, '#2f6fd0'); gr.addColorStop(0.45, '#a9d2f5'); gr.addColorStop(0.5, '#e6f2fb'); gr.addColorStop(0.53, '#c4d8c8'); gr.addColorStop(1, '#7f9a7e'); }
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    return X;
  }

  /* ---------- A car ----------
     A Formula 4 car: about 4.4 m long and 1.75 m wide, pointing along +x, right side +z.
     The body is "lofted": rounded slices from the nose to the gearbox, joined into one smooth shape.
     It has a halo over the cockpit, an airbox with a shark fin, a two-part front and rear wing, wishbones and mirrors. */
  const CARGEO = {};
  const AXLE_F = 1.35, AXLE_R = -1.4; // 2.75 m between the axles.
  // A smooth body through slices [x, half width, bottom, top], each a rounded rectangle (n = how square).
  // u runs along the car (0 at x = 2.1, 1 at x = -2.1) and v round it (0 underneath, 0.25 right side, 0.5 top, 0.75 left side).
  function loft(sl, zc = 0, n = 3.2, seg = 16) {
    const pos = [], uv = [], idx = [];
    const sp = (t) => Math.sign(t) * Math.pow(Math.abs(t), 2 / n);
    sl.forEach(([x, hw, yb, yt]) => {
      for (let j = 0; j <= seg; j++) {
        const a = -Math.PI / 2 + (j / seg) * TAU, cy = (yb + yt) / 2, ry = (yt - yb) / 2;
        pos.push(x, cy + ry * sp(Math.sin(a)), zc + hw * sp(Math.cos(a)));
        uv.push((2.1 - x) / 4.2, 1 - j / seg);
      }
    });
    const r = seg + 1;
    for (let i = 0; i < sl.length - 1; i++) for (let j = 0; j < seg; j++) {
      const a = i * r + j, b = a + r;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    // Close both ends with a fan.
    for (const [i, flip] of [[0, false], [sl.length - 1, true]]) {
      const c = pos.length / 3; const [x, , yb, yt] = sl[i];
      pos.push(x, (yb + yt) / 2, zc); uv.push((2.1 - x) / 4.2, 0.5);
      for (let j = 0; j < seg; j++) { const a = i * r + j; if (flip) idx.push(c, a, a + 1); else idx.push(c, a + 1, a); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  // A thin rod from point a to point b.
  function rod(a, b, r = 0.018) {
    const A = new T.Vector3(...a), B = new T.Vector3(...b), len = A.distanceTo(B);
    const g = new T.CylinderGeometry(r, r, len, 5); g.translate(0, len / 2, 0);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
    g.translate(A.x, A.y, A.z);
    return g;
  }
  function carParts() {
    if (CARGEO.body) return CARGEO;
    const box = (w, h, d) => new T.BoxGeometry(w, h, d);
    const at2 = (geo, x, y, z, rx, ry, rz) => { const o = new T.Object3D(); o.position.set(x, y, z); o.rotation.set(rx || 0, ry || 0, rz || 0); o.updateMatrix(); return { geo, m: o.matrix.clone() }; };
    const I = new T.Matrix4();
    // The tub: nose, cockpit and the tail round the gearbox.
    const tub = loft([[2.08, 0.05, 0.2, 0.27], [1.95, 0.1, 0.17, 0.33], [1.6, 0.15, 0.15, 0.41], [1.1, 0.22, 0.11, 0.5], [0.65, 0.29, 0.08, 0.57],
      [0.2, 0.32, 0.07, 0.6], [-0.3, 0.32, 0.07, 0.61], [-0.8, 0.27, 0.09, 0.55], [-1.3, 0.19, 0.13, 0.44], [-1.72, 0.13, 0.17, 0.35], [-1.82, 0.08, 0.2, 0.3]]);
    // The sidepods, with the radiator inlets at the front.
    const pod = (s) => loft([[0.5, 0.13, 0.1, 0.4], [0.38, 0.17, 0.09, 0.43], [0.0, 0.18, 0.09, 0.44], [-0.55, 0.15, 0.1, 0.38], [-1.05, 0.08, 0.12, 0.24], [-1.25, 0.04, 0.13, 0.18]], s * 0.47, 4);
    // The engine cover: the airbox over the driver's head, falling away to the gearbox.
    const cover = loft([[-0.12, 0.1, 0.55, 0.88], [-0.3, 0.14, 0.52, 0.95], [-0.7, 0.14, 0.48, 0.84], [-1.2, 0.1, 0.38, 0.6], [-1.65, 0.06, 0.3, 0.4], [-1.8, 0.03, 0.28, 0.34]], 0, 2.6);
    CARGEO.body = merge([tub, pod(1), pod(-1), cover].map((geo) => ({ geo, m: I, c: '#ffffff' })));
    // Carbon parts: floor, diffuser, gearbox, wing elements, halo, wishbones, mirrors, inlets, cockpit opening.
    const fin = new T.Shape(); fin.moveTo(-0.45, 0.94); fin.lineTo(-1.78, 0.98); fin.lineTo(-1.78, 0.62); fin.lineTo(-1.0, 0.72); fin.closePath();
    const finG = new T.ExtrudeGeometry(fin, { depth: 0.016, bevelEnabled: false }); finG.translate(0, 0, -0.008);
    const halo = new T.TubeGeometry(new T.CatmullRomCurve3([[-0.28, 0.62, -0.27], [0.05, 0.76, -0.29], [0.35, 0.8, -0.17], [0.45, 0.8, 0], [0.35, 0.8, 0.17], [0.05, 0.76, 0.29], [-0.28, 0.62, 0.27]].map((p) => new T.Vector3(...p))), 24, 0.028, 6);
    const parts = [
      at2(box(3.3, 0.035, 1.15), -0.05, 0.065, 0), // Floor.
      at2(box(0.5, 0.03, 0.95), -1.9, 0.12, 0, 0, 0, -0.32), // Diffuser.
      at2(box(0.42, 0.2, 0.28), -1.75, 0.27, 0), // Gearbox.
      at2(box(0.64, 0.025, 0.44), 0.32, 0.6, 0), // Cockpit opening.
      at2(box(0.02, 0.2, 0.24), 0.51, 0.27, 0.47), at2(box(0.02, 0.2, 0.24), 0.51, 0.27, -0.47), // Radiator inlets.
      at2(box(0.02, 0.15, 0.13), -0.11, 0.79, 0), // Airbox inlet.
      { geo: finG, m: I }, { geo: halo, m: I },
      { geo: rod([0.45, 0.8, 0], [0.72, 0.56, 0], 0.026), m: I }, // Halo pillar.
      // Front wing: main plane, flap, endplates and the two pylons under the nose.
      at2(box(0.34, 0.03, 1.62), 2.08, 0.1, 0), at2(box(0.2, 0.022, 1.5), 1.93, 0.16, 0, 0, 0, 0.32),
      at2(box(0.5, 0.17, 0.018), 2.0, 0.15, 0.81), at2(box(0.5, 0.17, 0.018), 2.0, 0.15, -0.81),
      at2(box(0.16, 0.1, 0.02), 1.98, 0.17, 0.07), at2(box(0.16, 0.1, 0.02), 1.98, 0.17, -0.07),
      // Rear wing: main plane, upper flap, endplates and the pylon from the gearbox.
      at2(box(0.3, 0.03, 0.92), -1.98, 0.84, 0), at2(box(0.2, 0.022, 0.92), -1.9, 0.95, 0, 0, 0, 0.42),
      at2(box(0.58, 0.44, 0.018), -1.93, 0.8, 0.47), at2(box(0.58, 0.44, 0.018), -1.93, 0.8, -0.47),
      at2(box(0.14, 0.48, 0.035), -1.86, 0.58, 0),
      // Mirrors on stalks.
      { geo: rod([0.52, 0.52, 0.27], [0.58, 0.64, 0.44]), m: I }, { geo: rod([0.52, 0.52, -0.27], [0.58, 0.64, -0.44]), m: I },
      at2(box(0.05, 0.08, 0.15), 0.58, 0.66, 0.47), at2(box(0.05, 0.08, 0.15), 0.58, 0.66, -0.47),
    ];
    // Double wishbones and a pushrod to every wheel.
    for (const [x, zw, zb] of [[AXLE_F, 0.7, 0.16], [AXLE_R, 0.66, 0.15]]) for (const s of [-1, 1]) {
      const hub = [x, 0.29, s * zw], hubU = [x, 0.4, s * (zw - 0.03)], hubL = [x, 0.2, s * (zw - 0.03)];
      for (const dx of [-0.24, 0.24]) {
        parts.push({ geo: rod([x + dx, 0.42, s * zb], hubU), m: I }, { geo: rod([x + dx, 0.2, s * zb], hubL), m: I });
      }
      parts.push({ geo: rod([x - 0.05, 0.22, s * (zw - 0.05)], [x - 0.15, 0.48, s * zb]), m: I });
      void hub;
    }
    CARGEO.dark = merge(parts.map((p) => ({ ...p, c: '#ffffff' })));
    // Wing endplate panels and the halo top in the team's second colour.
    CARGEO.wing = merge([
      at2(box(0.46, 0.13, 0.022), 2.0, 0.15, 0.825), at2(box(0.46, 0.13, 0.022), 2.0, 0.15, -0.825),
      at2(box(0.5, 0.2, 0.022), -1.93, 0.88, 0.485), at2(box(0.5, 0.2, 0.022), -1.93, 0.88, -0.485),
      at2(box(0.24, 0.024, 0.93), -1.9, 0.975, 0, 0, 0, 0.42),
    ].map((p) => ({ ...p, c: '#ffffff' })));
    CARGEO.helmet = new T.SphereGeometry(0.15, 12, 10); CARGEO.helmet.scale(1.1, 1, 0.95);
    CARGEO.visor = new T.SphereGeometry(0.152, 10, 6, -0.9, 1.8, 1.2, 0.5);
    CARGEO.light = box(0.025, 0.07, 0.11); // The red rain light.
    // Sticker shapes: a number disc lying on the nose (read from behind), discs on the engine cover sides, names on the sidepods.
    const disc = (r, rx, ry, x, y, z) => { const g = new T.PlaneGeometry(r, r); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; };
    CARGEO.numbers = merge([
      { geo: disc(0.2, -Math.PI / 2, -Math.PI / 2, 1.42, 0.455, 0), m: I },
      { geo: disc(0.2, 0, 0, -0.72, 0.69, 0.146), m: I }, { geo: disc(0.2, 0, Math.PI, -0.72, 0.69, -0.146), m: I },
    ].map((p) => ({ ...p, c: '#ffffff' })));
    const nm = (z, ry) => { const g = new T.PlaneGeometry(0.62, 0.116); if (ry) g.rotateY(ry); g.translate(-0.3, 0.28, z); return g; };
    CARGEO.names = merge([{ geo: nm(0.652, 0), m: I }, { geo: nm(-0.652, Math.PI), m: I }].map((p) => ({ ...p, c: '#ffffff' })));
    // Tyres with rounded shoulders (front 13-inch slicks, wider at the back), turned on their side; the rim is a spoked disc.
    const tyre = (R, w) => {
      const h = w / 2, p = [[0.19, -h], [R - 0.05, -h], [R - 0.015, -h + 0.012], [R, -h + 0.045], [R, h - 0.045], [R - 0.015, h - 0.012], [R - 0.05, h], [0.19, h]].map(([a, b]) => new T.Vector2(a, b));
      const g = new T.LatheGeometry(p, 22); g.rotateX(Math.PI / 2); return g;
    };
    CARGEO.tyreF = tyre(0.28, 0.24); CARGEO.tyreR = tyre(0.29, 0.3);
    CARGEO.rim = new T.CylinderGeometry(0.19, 0.19, 1, 18); CARGEO.rim.rotateX(Math.PI / 2);
    CARGEO.wheelSW = new T.TorusGeometry(0.13, 0.022, 6, 16);
    CARGEO.blob = new T.PlaneGeometry(4.9, 2.2); CARGEO.blob.rotateX(-Math.PI / 2);
    return CARGEO;
  }
  // The paint: the team colour with a stripe in the second colour over the top and a swoosh down each side.
  // (u runs along the car, v round it: the top is the middle row of the picture, the sides are at a quarter and three quarters.)
  function liveryTex(info) {
    return canvasTex(256, 128, (g, w, h) => {
      g.fillStyle = info.col; g.fillRect(0, 0, w, h);
      g.fillStyle = info.col2; g.fillRect(0, h * 0.44, w, h * 0.12);
      for (const y of [0.25, 0.75]) { g.beginPath(); g.moveTo(w * 0.05, h * y); g.lineTo(w * 0.5, h * (y - 0.06)); g.lineTo(w, h * (y - 0.05)); g.lineTo(w, h * (y + 0.05)); g.lineTo(w * 0.5, h * (y + 0.06)); g.closePath(); g.fill(); }
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, 0, w, h * 0.07); g.fillRect(0, h * 0.93, w, h * 0.07);
    });
  }
  // Stickers: the car number (on the nose and both sides of the engine cover) and the team name (on the sidepods).
  function numberTex(info) {
    return canvasTex(64, 64, (g, w) => {
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(w / 2, w / 2, w * 0.46, 0, TAU); g.fill();
      g.fillStyle = '#111111'; g.font = 'bold ' + (info.num > 9 ? 30 : 36) + 'px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(info.num), w / 2, w / 2 + 2);
    });
  }
  function nameTex(info) {
    return canvasTex(256, 48, (g, w, h) => {
      g.clearRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.font = 'bold 34px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(info.team.toUpperCase(), w / 2, h / 2 + 2);
    });
  }
  // The rim: a dark disc with spokes, so you can see the wheels turn.
  function rimTex() {
    return (canvasTex(64, 64, (g, w) => {
      g.fillStyle = '#2a2c31'; g.fillRect(0, 0, w, w);
      g.fillStyle = '#8d939c'; g.beginPath(); g.arc(w / 2, w / 2, w * 0.46, 0, TAU); g.fill();
      g.fillStyle = '#2a2c31'; for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(w / 2, w / 2); g.arc(w / 2, w / 2, w * 0.4, k * TAU / 6 + 0.2, k * TAU / 6 + 0.75); g.closePath(); g.fill(); }
      g.fillStyle = '#d0d4da'; g.beginPath(); g.arc(w / 2, w / 2, w * 0.1, 0, TAU); g.fill();
    }));
  }
  function makeCar(info, mats) {
    const P = carParts(), g = new T.Group();
    const bodyM = new T.MeshPhongMaterial({ map: liveryTex(info), shininess: 80, specular: '#666666' });
    const wingM = new T.MeshLambertMaterial({ color: info.col2 });
    const body = new T.Mesh(P.body, bodyM), dark = new T.Mesh(P.dark, mats.carbon), wing = new T.Mesh(P.wing, wingM);
    const helmet = new T.Mesh(P.helmet, new T.MeshPhongMaterial({ color: info.col2, shininess: 90 })); helmet.position.set(0.02, 0.76, 0);
    const visor = new T.Mesh(P.visor, mats.visor); visor.rotation.z = -0.15; helmet.add(visor);
    for (const m of [body, dark, wing, helmet]) { m.castShadow = true; g.add(m); }
    const light = new T.Mesh(P.light, mats.rain); light.position.set(-1.96, 0.42, 0); g.add(light);
    const numM = new T.MeshLambertMaterial({ map: numberTex(info), transparent: true, alphaTest: 0.3, polygonOffset: true, polygonOffsetFactor: -2 });
    const nameM = new T.MeshBasicMaterial({ map: nameTex(info), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    g.add(new T.Mesh(P.numbers, numM), new T.Mesh(P.names, nameM));
    const wheels = [];
    for (const [x, z, front] of [[AXLE_F, 0.79, 1], [AXLE_F, -0.79, 1], [AXLE_R, 0.77, 0], [AXLE_R, -0.77, 0]]) {
      const piv = new T.Group(); piv.position.set(x, front ? 0.28 : 0.29, z);
      const w = new T.Mesh(front ? P.tyreF : P.tyreR, mats.tyre); w.castShadow = true; piv.add(w); g.add(piv);
      const rim = new T.Mesh(P.rim, mats.rim); rim.scale.z = (front ? 0.24 : 0.3) - 0.01; w.add(rim);
      wheels.push({ piv, w, front });
    }
    // The steering wheel, only seen from the cockpit.
    const sw = new T.Mesh(P.wheelSW, mats.carbon); sw.position.set(0.42, 0.6, 0); sw.rotation.y = Math.PI / 2; sw.visible = false; g.add(sw);
    const blob = new T.Mesh(P.blob, mats.blob); blob.position.y = 0.03; blob.renderOrder = 1; g.add(blob);
    S.scene.add(g);
    return { g, wheels, helmet, sw, body, light, mats: [bodyM, wingM, helmet.material, numM, nameM], label: info.team };
  }

  /* ---------- Building a whole track ---------- */
  function buildScene(tr, ti) {
    if (S) disposeScene();
    const def = tr.def, theme = def.theme, night = theme === 'desert';
    const scene = new T.Scene();
    S = { ti, scene, tr, cars: null, lamps: [], lights: [], marks: null, markN: 0 };
    const X = S.tex = textures(theme);
    // Middle and size, for the menu camera.
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < tr.N; i++) { x0 = Math.min(x0, tr.x[i]); x1 = Math.max(x1, tr.x[i]); z0 = Math.min(z0, tr.z[i]); z1 = Math.max(z1, tr.z[i]); }
    S.cx = (x0 + x1) / 2; S.cz = (z0 + z1) / 2; S.rad = Math.max(x1 - x0, z1 - z0) * 0.6;
    S.far = night ? 1400 : 2600;
    const fogCol = night ? '#0b1022' : theme === 'street' ? '#c9d6e2' : '#cfe0ea';
    scene.fog = new T.Fog(fogCol, night ? 180 : 350, S.far);
    scene.background = new T.Color(fogCol);
    S.cam = new T.PerspectiveCamera(60, W / H, 0.3, S.far);
    // Sky dome.
    const sky = new T.Mesh(new T.SphereGeometry(4000, 24, 12), new T.MeshBasicMaterial({ map: X.sky, side: T.BackSide, fog: false, depthWrite: false }));
    sky.renderOrder = -10; scene.add(sky); S.sky = sky;
    // Light.
    scene.add(new T.HemisphereLight(night ? '#9fb2e8' : '#e6f2ff', night ? '#3a3026' : '#6f6a58', night ? 1.2 : 1.3));
    const sun = S.sun = new T.DirectionalLight(night ? '#e8efff' : '#fff1d6', night ? 1.5 : 2.1);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 200 });
    sun.shadow.bias = -0.0006;
    scene.add(sun, sun.target);
    const sunDir = night ? [0.1, 1, 0.15] : [-0.45, 0.8, -0.35];
    S.sunAt = (x, z) => { sun.position.set(x + sunDir[0] * 80, sunDir[1] * 80, z + sunDir[2] * 80); sun.target.position.set(x, 0, z); sun.target.updateMatrixWorld(); sky.position.set(x, 0, z); };
    S.sunAt(S.cx, S.cz);

    const M = S.mats = {
      carbon: new T.MeshPhongMaterial({ color: '#1a1b1f', shininess: 40 }),
      tyre: new T.MeshLambertMaterial({ map: canvasTex(64, 16, (g, w, h) => { g.fillStyle = '#18191c'; g.fillRect(0, 0, w, h); g.fillStyle = '#26272b'; for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 3, h); g.fillStyle = '#e8c23a'; g.fillRect(0, 1, w, 2); g.fillRect(0, h - 3, w, 2); }) }),
      blob: new T.MeshBasicMaterial({ map: X.blob, transparent: true, depthWrite: false }),
      rim: new T.MeshPhongMaterial({ map: rimTex(), shininess: 60 }),
      visor: new T.MeshPhongMaterial({ color: '#15171c', shininess: 120, specular: '#9aa4b8' }),
      rain: new T.MeshBasicMaterial({ color: '#ff2a2a' }),
    };
    // The ground everywhere.
    // A little lower than the road and cut into smaller squares: one giant flat shape can show through the road on some phones.
    const ground = new T.Mesh(new T.PlaneGeometry(14000, 14000, 70, 70), new T.MeshLambertMaterial({ map: X.ground }));
    X.ground.repeat.set(1400, 1400); ground.rotation.x = -Math.PI / 2; ground.position.set(S.cx, -0.22, S.cz); ground.receiveShadow = true;
    scene.add(ground);

    /* The road, its kerbs and what is beside it. */
    const hw = tr.hw, all = span(tr, 0, tr.N);
    // Darker inside the tunnel.
    const shade = (i) => { let k = 1; for (let j = -10; j <= 10; j += 5) if (tr.tun[(i + j + tr.N) % tr.N]) k -= 0.13; return Math.max(0.42, k); };
    const road = new T.Mesh(band(tr, all, () => [-hw, hw], 0, { vlen: 20, col: shade }), new T.MeshLambertMaterial({ map: X.road, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    road.receiveShadow = true; scene.add(road);
    // The rubber laid down on the racing line.
    const rub = new T.Mesh(band(tr, all, (i) => [tr.line[i] - 1.1, tr.line[i] + 1.1], 0.012, { vlen: 20 }), new T.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.16, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -2 }));
    scene.add(rub);
    const off = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 };
    const runMat = { 1: new T.MeshLambertMaterial({ map: X.grass, ...off }), 2: new T.MeshLambertMaterial({ map: X.gravel, ...off }), 3: new T.MeshLambertMaterial({ map: X.tarmac, ...off }), 4: new T.MeshLambertMaterial({ map: X.pit, ...off }) };
    for (const sd of [-1, 1]) {
      const run = sd > 0 ? tr.runR : tr.runL, wall = sd > 0 ? tr.wr : tr.wl;
      for (const kind of [1, 2, 3, 4]) for (const list of runs(tr, (i) => run[i] === kind)) {
        const m = new T.Mesh(band(tr, list, (i) => (sd > 0 ? [hw, wall[i]] : [-wall[i], -hw]), 0.004, { vlen: kind === 1 ? 16 : 12, uw: 12 }), runMat[kind]);
        m.receiveShadow = true; scene.add(m);
      }
      // Kerbs.
      for (const list of runs(tr, (i) => tr.kerb[i])) {
        const m = new T.Mesh(band(tr, list, () => (sd > 0 ? [hw - 0.15, hw + 1.25] : [-hw - 1.25, -hw + 0.15]), 0.03, { vlen: 3 }), new T.MeshLambertMaterial({ map: X.kerb, polygonOffset: true, polygonOffsetFactor: -2 }));
        m.receiveShadow = true; scene.add(m);
      }
      // The wall, with ads, and a catch fence above on the street and desert tracks.
      const wm = new T.MeshLambertMaterial({ map: X.barrier, side: T.DoubleSide });
      const wallMesh = new T.Mesh(fence(tr, all, (i) => sd * wall[i], 0, 1.05, 32), wm); scene.add(wallMesh);
      if (theme !== 'forest') {
        const fm = new T.MeshBasicMaterial({ map: X.fence, transparent: true, side: T.DoubleSide, depthWrite: false, alphaTest: 0.05 });
        X.fence.repeat.set(1, 1);
        const f = new T.Mesh(fence(tr, all, (i) => sd * (wall[i] + 0.15), 1.05, 3.8, 3), fm); f.renderOrder = 2; scene.add(f); (S.extras = S.extras || []).push(f);
      }
    }
    // The pit wall between the track and the pit lane.
    const divRuns = runs(tr, (i) => tr.div[i]);
    for (const list of divRuns) {
      const inner = list.slice(1, -1);
      const wm = new T.MeshLambertMaterial({ color: '#dfe3ea', side: T.DoubleSide });
      for (const off of [-0.3, 0.3]) scene.add(new T.Mesh(fence(tr, inner, () => tr.side * (tr.divD + off), 0, 1.0, 8), wm));
      scene.add(new T.Mesh(band(tr, inner, () => (tr.side > 0 ? [tr.divD - 0.3, tr.divD + 0.3] : [-tr.divD - 0.3, -tr.divD + 0.3]), 1.0), wm));
    }

    /* Start line, grid boxes and the start lights. */
    const paint = new T.MeshBasicMaterial({ color: '#f2f2f2', polygonOffset: true, polygonOffsetFactor: -3 });
    const chk = new T.MeshBasicMaterial({ map: canvasTex(64, 8, (g) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4'; g.fillRect(x * 4, y * 4, 4, 4); } }), polygonOffset: true, polygonOffsetFactor: -3 });
    const decal = (s, d, len, wid, mat) => { const p = at(tr, s, d), m = new T.Mesh(new T.PlaneGeometry(len, wid), mat); m.rotation.set(-Math.PI / 2, 0, -p.a); m.position.set(p.x, 0.02, p.z); scene.add(m); return m; };
    decal(0, 0, 1.2, hw * 2, chk);
    for (let k = 0; k < 8; k++) { const back = 12 + k * 8, d = (k % 2 ? 1 : -1) * hw * 0.45; decal(tr.L - back + 3.1, d, 0.25, 2.6, paint); decal(tr.L - back + 1.8, d - 1.25, 2.6, 0.2, paint); decal(tr.L - back + 1.8, d + 1.25, 2.6, 0.2, paint); }
    // Pit boxes: a coloured patch for each team.
    TEAMS.concat([ME]).forEach((t, k) => { const box = (tr.box + (k - 4) * 6 + tr.N) % tr.N; decal(box * DS, tr.side * tr.boxD, 6, 3.2, new T.MeshBasicMaterial({ color: t.col, transparent: true, opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -3 })); });
    // The gantry over the start line, with 5 pairs of red lights.
    {
      const p = at(tr, 0, 0), g = new T.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = -p.a; scene.add(g);
      const steel = new T.MeshLambertMaterial({ color: '#30343c' });
      const reach = hw + 2;
      for (const sd of [-1, 1]) { const post = new T.Mesh(new T.BoxGeometry(0.5, 7.6, 0.5), steel); post.position.set(0, 3.8, sd * reach); g.add(post); }
      const beam = new T.Mesh(new T.BoxGeometry(1.0, 1.0, reach * 2 + 0.6), steel); beam.position.y = 7.2; g.add(beam);
      const sign = new T.Mesh(new T.PlaneGeometry(reach * 1.6, 0.9), new T.MeshBasicMaterial({ map: canvasTex(512, 64, (c, w, h) => { c.fillStyle = '#06102e'; c.fillRect(0, 0, w, h); c.fillStyle = '#f3cf7c'; c.font = 'bold 40px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('APEX GP · ' + def.name.toUpperCase(), w / 2, h / 2 + 2); }) }));
      sign.position.set(-0.52, 8.15, 0); sign.rotation.y = -Math.PI / 2; g.add(sign);
      const sign2 = sign.clone(); sign2.position.x = 0.52; sign2.rotation.y = Math.PI / 2; g.add(sign2);
      for (let k = 0; k < 5; k++) {
        const pod = new T.Mesh(new T.BoxGeometry(0.4, 1.3, 0.55), new T.MeshLambertMaterial({ color: '#111215' })); pod.position.set(-0.6, 6.3, (k - 2) * 0.8); g.add(pod);
        const lm = new T.MeshBasicMaterial({ color: '#2a0a0c' });
        for (const y of [-0.3, 0.25]) { const l = new T.Mesh(new T.CircleGeometry(0.17, 12), lm); l.position.set(-0.81, 6.3 + y, (k - 2) * 0.8); l.rotation.y = -Math.PI / 2; g.add(l); }
        S.lamps.push(lm);
      }
    }

    /* Scenery. */
    const free = freeTest(tr);
    S.free = free;
    const deco = S.deco = new T.Group(); scene.add(deco); // Things a slow phone can drop.
    // Grandstands: along the main straight (across from the pits) and at the big braking zones.
    const standSpots = [[-60, -tr.side, 110], [70, -tr.side, 90]];
    for (const b of tr.brakeAt.slice(0, 4)) { const apex = b + 50, sd = sample(tr.k, apex * DS, tr.N) > 0 ? -1 : 1; standSpots.push([apex * DS, sd, 70]); }
    for (const [s, sd, len] of standSpots) grandstand(tr, s, sd, len, X, deco, free);
    // Pit garages.
    garages(tr, X);
    // Marshal posts and braking boards.
    const posts = [];
    for (let s = 120; s < tr.L - 100; s += 280) { const i = Math.floor(s / DS), sd = (Math.floor(s / 280) % 2 ? 1 : -1); if (tr.inPitZone(i)) continue; const wall = sd > 0 ? tr.wr[i] : tr.wl[i], p = at(tr, s, sd * (wall + 1.6)); posts.push(mtx(p.x, 1.1, p.z, -p.a)); }
    inst(new T.BoxGeometry(1.4, 2.2, 1.4), new T.MeshLambertMaterial({ color: '#f07a1a' }), posts);
    boards(tr);
    // Each track's own look.
    if (theme === 'street') harbour(tr, X, deco, free, x1);
    else if (theme === 'forest') valley(tr, X, deco, free);
    else desert(tr, X, deco, free);

    /* Cars, skid marks and smoke. */
    S.cars = TEAMS.concat([ME]).map((t) => makeCar(t, M));
    const markGeo = new T.PlaneGeometry(1, 1); markGeo.rotateX(-Math.PI / 2);
    S.marks = new T.InstancedMesh(markGeo, new T.MeshBasicMaterial({ color: '#141416', transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), 600);
    S.marks.count = 0; S.marks.frustumCulled = false; scene.add(S.marks);
    S.puffs = [];
    // Smoke: soft round sprites that always face the camera.
    for (let k = 0; k < 40; k++) { const p = new T.Sprite(new T.SpriteMaterial({ map: X.glow, color: '#e4e6ea', transparent: true, depthWrite: false })); p.visible = false; scene.add(p); S.puffs.push({ m: p, life: 0 }); }
    parkCars(tr);
    quality(R.q);
  }
  function disposeScene() {
    S.scene.traverse((o) => {
      if (o.geometry && !Object.values(CARGEO).includes(o.geometry)) o.geometry.dispose();
      if (o.material) for (const m of [].concat(o.material)) { if (m.map) m.map.dispose(); m.dispose(); }
    });
    for (const t of Object.values(S.tex)) t.dispose();
    S = null;
  }
  // The 8 cars on the grid (for the menu).
  function parkCars(tr) {
    S.cars.forEach((o, k) => {
      const back = 12 + k * 8, p = at(tr, tr.L - back, (k % 2 ? 1 : -1) * tr.hw * 0.45);
      o.g.position.set(p.x, 0, p.z); o.g.rotation.y = -p.a;
    });
  }
  // Is a spot clear of the track (with room to spare)? Uses a grid of the track's points.
  function freeTest(tr) {
    const cell = 60, grid = new Map(), key = (a, b) => a * 100003 + b;
    for (let i = 0; i < tr.N; i += 2) { const k = key(Math.floor(tr.x[i] / cell), Math.floor(tr.z[i] / cell)); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
    return (x, z, margin) => {
      const cx = Math.floor(x / cell), cz = Math.floor(z / cell), r = Math.ceil((margin + 40) / cell);
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
        const list = grid.get(key(cx + a, cz + b)); if (!list) continue;
        for (const i of list) { const d = Math.hypot(x - tr.x[i], z - tr.z[i]); if (d < Math.max(tr.wl[i], tr.wr[i]) + margin) return false; }
      }
      return true;
    };
  }
  // A grandstand: a sloped block covered in crowd, with a roof, facing the track.
  function grandstand(tr, s, sd, len, X, parent, free) {
    const i = Math.floor((((s % tr.L) + tr.L) % tr.L) / DS), wall = sd > 0 ? tr.wr[i] : tr.wl[i], depth = 14, hgt = 9;
    const p = at(tr, s, sd * (wall + 3 + depth / 2));
    const g = new T.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = -p.a + (sd > 0 ? Math.PI : 0); // local +z points at the track
    // The slope: front low (+z), back high (-z).
    const geo = new T.BufferGeometry(), L2 = len / 2, D2 = depth / 2;
    const v = [-L2, 1, D2, L2, 1, D2, -L2, hgt, -D2, L2, hgt, -D2];
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(v), 3));
    geo.setAttribute('uv', new T.BufferAttribute(new Float32Array([0, 0, len / 16, 0, 0, 1, len / 16, 1]), 2));
    geo.setIndex([0, 1, 2, 2, 1, 3]); geo.computeVertexNormals();
    const crowd = new T.Mesh(geo, new T.MeshLambertMaterial({ map: X.crowd, side: T.DoubleSide })); g.add(crowd);
    const concrete = new T.MeshLambertMaterial({ color: '#c9ccd3' });
    const back = new T.Mesh(new T.BoxGeometry(len, hgt, 0.6), concrete); back.position.set(0, hgt / 2, -D2); g.add(back);
    for (const sx of [-1, 1]) { const side = new T.Mesh(new T.BoxGeometry(0.6, hgt, depth), concrete); side.position.set(sx * L2, hgt / 2, 0); side.scale.y = 1; g.add(side); }
    const front = new T.Mesh(new T.BoxGeometry(len, 1, 0.4), concrete); front.position.set(0, 0.5, D2); g.add(front);
    const roof = new T.Mesh(new T.BoxGeometry(len + 2, 0.4, depth + 3), new T.MeshLambertMaterial({ color: '#eef1f6' })); roof.position.set(0, hgt + 4, 0.5); roof.rotation.x = -0.06; g.add(roof);
    for (let x = -L2; x <= L2; x += len / 4) { const post = new T.Mesh(new T.BoxGeometry(0.4, 4.2, 0.4), concrete); post.position.set(x, hgt + 2, -D2 + 0.3); g.add(post); }
    parent.add(g);
    (S.stands = S.stands || []).push({ g, len, hgt, depth });
  }
  // The garages along the pit lane, one for each team in its colour.
  function garages(tr, X) {
    const teams = TEAMS.concat([ME]);
    const door = canvasTex(128, 64, (c, w, h) => { c.fillStyle = '#d8dce3'; c.fillRect(0, 0, w, h); c.fillStyle = '#1d2027'; c.fillRect(10, 18, w - 20, h - 18); c.fillStyle = 'rgba(255,255,255,0.25)'; for (let y = 22; y < h; y += 6) c.fillRect(10, y, w - 20, 1); });
    const doorM = new T.MeshLambertMaterial({ map: door }), wallM = new T.MeshLambertMaterial({ color: '#e7eaf0' }), glass = new T.MeshPhongMaterial({ color: '#2d4f73', shininess: 80 });
    const parts = [];
    teams.forEach((t, k) => {
      const box = (tr.box + (k - 4) * 6 + tr.N) % tr.N, p = at(tr, box * DS, tr.side * (tr.outerD + 6.5));
      const base = new T.Group(); base.position.set(p.x, 0, p.z); base.rotation.y = -p.a + (tr.side > 0 ? Math.PI : 0);
      const b = new T.Mesh(new T.BoxGeometry(12, 6, 12), wallM); b.position.y = 3; base.add(b);
      const d = new T.Mesh(new T.PlaneGeometry(10, 5), doorM); d.position.set(0, 2.6, 6.02); base.add(d);
      const band2 = new T.Mesh(new T.BoxGeometry(12.05, 0.8, 12.05), new T.MeshLambertMaterial({ color: t.col })); band2.position.y = 5.5; base.add(band2);
      const up = new T.Mesh(new T.BoxGeometry(12, 3.5, 10), glass); up.position.set(0, 7.75, -1); base.add(up);
      S.scene.add(base); parts.push(base);
    });
    // The pit lane's outer wall.
  }
  // Braking boards: 150, 100 and 50 metres before each big stop, on the outside.
  function boards(tr) {
    const mats = ['150', '100', '50'].map((t) => new T.MeshBasicMaterial({ map: canvasTex(64, 64, (c, w, h) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); c.strokeStyle = '#111'; c.lineWidth = 4; c.strokeRect(2, 2, w - 4, h - 4); c.fillStyle = '#111'; c.font = 'bold ' + (t.length > 2 ? 24 : 30) + 'px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, w / 2, h / 2 + 2); }) }));
    const pole = new T.MeshLambertMaterial({ color: '#888c94' });
    for (const b of tr.brakeAt) {
      // Where the corner starts: the slowest point soon after.
      let turn = b, low = 1e9; for (let j = 0; j < 120; j++) { const i = (b + j) % tr.N; if (tr.corner[i] < low) { low = tr.corner[i]; turn = i; } }
      const sd = tr.k[turn] > 0 ? -1 : 1; // The outside of the corner.
      [75, 50, 25].forEach((back, n) => {
        const i = (turn - back - 20 + tr.N) % tr.N, wall = sd > 0 ? tr.wr[i] : tr.wl[i];
        if (tr.inPitZone(i)) return;
        const p = at(tr, i * DS, sd * Math.min(wall - 0.6, tr.hw + 4));
        const m = new T.Mesh(new T.PlaneGeometry(1.4, 1.4), mats[n]); m.position.set(p.x, 1.6, p.z); m.rotation.y = -p.a - Math.PI / 2; S.scene.add(m);
        const m2 = new T.Mesh(new T.BoxGeometry(0.12, 1.0, 0.12), pole); m2.position.set(p.x, 0.5, p.z); S.scene.add(m2);
      });
    }
  }

  /* ---------- Harbour City: a street track by the sea ---------- */
  function harbour(tr, X, deco, free, maxX) {
    const scene = S.scene;
    // The sea on the far side of the harbour straight, with a stone quay and yachts.
    const seaX = maxX + 45;
    const water = new T.Mesh(new T.PlaneGeometry(3000, 6000), new T.MeshPhongMaterial({ color: '#1f5f8f', shininess: 90, specular: '#88aacc' }));
    water.rotation.x = -Math.PI / 2; water.position.set(seaX + 1500, 0.02, S.cz); scene.add(water); S.water = water;
    const quay = new T.Mesh(new T.BoxGeometry(6, 2, 6000), new T.MeshLambertMaterial({ color: '#c8b99a' })); quay.position.set(seaX - 3, -0.9, S.cz); scene.add(quay);
    // Yachts: a hull, a cabin and a mast each, drawn many at once.
    const hull = new T.BoxGeometry(1, 1, 1); { const p = hull.attributes.position; for (let i = 0; i < p.count; i++) { if (p.getX(i) > 0.2) p.setZ(i, p.getZ(i) * 0.35); if (p.getY(i) < 0) p.setZ(i, p.getZ(i) * 0.6); } hull.computeVertexNormals(); }
    const hulls = [], cabins = [], masts = [];
    for (let row = 0; row < 3; row++) for (let k = 0; k < 16; k++) {
      const len = rnd(12, 28), x = seaX + 30 + row * 45 + rnd(-4, 4), z = S.cz - 420 + k * 52 + rnd(-6, 6), ry = Math.PI / 2 + rnd(-0.06, 0.06);
      hulls.push({ m: mtx(x, 1.1, z, ry, len, 2.6, len * 0.28), c: Math.random() < 0.8 ? '#f4f4f2' : '#1d2b4a' });
      cabins.push(mtx(x, 3.0, z + 1, ry, len * 0.45, 1.8, len * 0.2));
      if (Math.random() < 0.6) masts.push(mtx(x, 3 + len * 0.6, z, 0, 0.25, len * 1.2, 0.25));
    }
    inst(hull, new T.MeshLambertMaterial({ color: '#ffffff' }), hulls);
    inst(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial({ color: '#e9edf2' }), cabins);
    inst(new T.CylinderGeometry(0.5, 0.5, 1, 5), new T.MeshLambertMaterial({ color: '#d0d4da' }), masts);
    // City blocks along the track, behind the walls, and up the hill behind.
    const parts = [], taken = [], cols = ['#e9dcc2', '#f1e6d2', '#d9b99b', '#c99a7a', '#efe9df', '#e6c9a8', '#bfc7cf', '#f3d9b1'];
    const room = (x, z, r) => taken.every((t) => Math.hypot(t[0] - x, t[1] - z) > t[2] + r);
    const block = (x, z, ry, w, d, h, col) => {
      const geo = new T.BoxGeometry(w, h, d), uv = geo.attributes.uv;
      for (let f = 0; f < 6; f++) { const width = f < 2 ? d : w; for (let v = f * 4; v < f * 4 + 4; v++) uv.setXY(v, uv.getX(v) * (f === 2 || f === 3 ? 0.01 : width / 8), uv.getY(v) * (f === 2 || f === 3 ? 0.01 : h / 4)); }
      parts.push({ geo, m: mtx(x, h / 2, z, ry), c: col }); taken.push([x, z, Math.max(w, d) * 0.55]);
    };
    for (let s = 0; s < tr.L; s += 26) {
      const i = Math.floor(s / DS);
      for (const sd of [-1, 1]) {
        if (tr.inPitZone(i) && sd === tr.side) continue;
        const wall = sd > 0 ? tr.wr[i] : tr.wl[i], w = rnd(16, 24), d = rnd(14, 22), h = rnd(12, 34);
        const p = at(tr, s, sd * (wall + 5 + d / 2));
        if (p.x + d > seaX - 8 || !free(p.x, p.z, d / 2 + 4) || !room(p.x, p.z, Math.max(w, d) * 0.55)) continue;
        block(p.x, p.z, -p.a, w, d, h, cols[Math.floor(Math.random() * cols.length)]);
      }
    }
    for (let k = 0; k < 420; k++) {
      const x = rnd(S.cx - 1100, seaX - 40), z = rnd(S.cz - 1100, S.cz + 1100), w = rnd(18, 34), d = rnd(18, 34), h = rnd(14, 60);
      if (!free(x, z, Math.max(w, d) * 0.7 + 6) || !room(x, z, Math.max(w, d) * 0.6)) continue;
      block(x, z, rnd(0, 3), w, d, h + Math.max(0, (S.cx - x) * 0.04), cols[Math.floor(Math.random() * cols.length)]);
    }
    // A tall hotel by the hairpin, with its name on top.
    let hp = 0, low = 1e9; for (let i = 0; i < tr.N; i++) if (tr.corner[i] < low) { low = tr.corner[i]; hp = i; }
    const sd = tr.k[hp] > 0 ? -1 : 1, hpP = at(tr, hp * DS, sd * ((sd > 0 ? tr.wr[hp] : tr.wl[hp]) + 22));
    block(hpP.x, hpP.z, -hpP.a, 30, 22, 70, '#f6f1e7');
    const sign = new T.Mesh(new T.PlaneGeometry(26, 5), new T.MeshBasicMaterial({ map: canvasTex(256, 48, (c, w, h) => { c.fillStyle = '#0d2a4a'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffd56b'; c.font = 'bold 30px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('HOTEL AURORA', w / 2, h / 2 + 2); }), side: T.DoubleSide }));
    sign.position.set(hpP.x, 73, hpP.z); sign.rotation.y = -hpP.a; scene.add(sign);
    // Buildings on top of the tunnel.
    const tunRuns = runs(tr, (i) => tr.tun[i]);
    const facadeM = new T.MeshLambertMaterial({ map: X.windows, vertexColors: true });
    S.scene.add(new T.Mesh(merge(parts), facadeM));
    // The tunnel: walls, a roof with lights, and a building above.
    for (const list of tunRuns) {
      const dark = new T.MeshLambertMaterial({ color: '#56575c', side: T.DoubleSide });
      for (const sd2 of [-1, 1]) scene.add(new T.Mesh(fence(tr, list, (i) => sd2 * ((sd2 > 0 ? tr.wr[i] : tr.wl[i]) + 0.1), 0, 7, 8), dark));
      scene.add(new T.Mesh(band(tr, list, (i) => [-tr.wl[i] - 0.2, tr.wr[i] + 0.2], 7), dark));
      scene.add(new T.Mesh(band(tr, list, () => [-0.4, 0.4], 6.95, { vlen: 6 }), new T.MeshBasicMaterial({ map: canvasTex(8, 32, (c) => { c.fillStyle = '#2a2a2a'; c.fillRect(0, 0, 8, 32); c.fillStyle = '#fff2c0'; c.fillRect(0, 0, 8, 12); }), side: T.DoubleSide })));
      const top = []; for (let k = 4; k < list.length - 4; k += 14) { const i = list[k], p = at(tr, i * DS, 0); top.push({ geo: new T.BoxGeometry(24, 18, tr.wl[i] + tr.wr[i] + 8), m: mtx(p.x, 7 + 9, p.z, -p.a), c: cols[k % cols.length] }); }
      if (top.length) scene.add(new T.Mesh(merge(top), facadeM));
    }
    // Palm trees and plane trees on the pavements.
    trees(tr, free, 'palm', 90, 30, deco, seaX - 10);
    trees(tr, free, 'round', 110, 20, deco, seaX - 10);
  }

  /* ---------- Pine Valley: hills, forests and a lake ---------- */
  function valley(tr, X, deco, free) {
    const scene = S.scene;
    // Mountains all round.
    const hills = [];
    for (let k = 0; k < 26; k++) {
      const a = k / 26 * TAU + rnd(-0.1, 0.1), r = rnd(1500, 2400), h = rnd(160, 420), w = rnd(320, 620);
      hills.push({ m: mtx(S.cx + Math.cos(a) * r, h / 2 - 5, S.cz + Math.sin(a) * r, rnd(0, 3), w, h, w), c: ['#3f6f3a', '#4a7a40', '#36613a', '#587f4a'][k % 4] });
    }
    inst(new T.ConeGeometry(1, 1, 7), new T.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), hills);
    // A lake inside the track.
    for (let tries = 0; tries < 200; tries++) {
      const x = S.cx + rnd(-200, 200), z = S.cz + rnd(-200, 200);
      if (free(x, z, 95)) { const lake = new T.Mesh(new T.CircleGeometry(80, 32), new T.MeshPhongMaterial({ color: '#3d7fa8', shininess: 80 })); lake.rotation.x = -Math.PI / 2; lake.scale.set(1.3, 0.8, 1); lake.position.set(x, 0.02, z); scene.add(lake); break; }
    }
    // A footbridge over the longest straight that isn't the main one.
    let bestRun = null;
    for (const list of runs(tr, (i) => Math.abs(tr.k[i]) < 1 / 2000 && !tr.inPitZone(i))) if (!bestRun || list.length > bestRun.length) bestRun = list;
    if (bestRun && bestRun.length > 60) {
      const i = bestRun[Math.floor(bestRun.length / 2)], p = at(tr, i * DS, 0), wdt = tr.wl[i] + tr.wr[i] + 6;
      const g = new T.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = -p.a; scene.add(g);
      const deck = new T.Mesh(new T.BoxGeometry(3, 1.2, wdt), new T.MeshLambertMaterial({ color: '#dfe3ea' })); deck.position.y = 7; g.add(deck);
      const ad = new T.Mesh(new T.PlaneGeometry(wdt - 2, 1.1), new T.MeshBasicMaterial({ map: canvasTex(512, 32, (c, w, h) => { c.fillStyle = '#06102e'; c.fillRect(0, 0, w, h); c.fillStyle = '#f3cf7c'; c.font = 'bold 24px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let k = 0; k < 3; k++) c.fillText('jurtu.com', w * (k + 0.5) / 3, h / 2 + 1); }), side: T.DoubleSide }));
      ad.rotation.y = Math.PI / 2; ad.position.set(-1.55, 7, 0); g.add(ad); const ad2 = ad.clone(); ad2.position.x = 1.55; g.add(ad2);
      for (const z of [-wdt / 2 + 0.6, wdt / 2 - 0.6]) { const leg = new T.Mesh(new T.BoxGeometry(1, 7, 1), new T.MeshLambertMaterial({ color: '#b8bcc4' })); leg.position.set(0, 3.5, z); g.add(leg); }
    }
    trees(tr, free, 'pine', 1100, 14, deco);
  }

  /* ---------- Dune Lights: a desert track at night ---------- */
  function desert(tr, X, deco, free) {
    const scene = S.scene;
    // Stars and a moon.
    const sp = []; for (let k = 0; k < 900; k++) { const a = rnd(0, TAU), e = rnd(0.08, 1.4), r = 3500; sp.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r); }
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(new Float32Array(sp), 3));
    const stars = new T.Points(sg, new T.PointsMaterial({ color: '#dfe8ff', size: 2, sizeAttenuation: false, fog: false })); S.sky.add(stars);
    const moon = new T.Mesh(new T.CircleGeometry(90, 24), new T.MeshBasicMaterial({ color: '#f4efd8', fog: false })); moon.position.set(-1800, 1500, -2200); moon.lookAt(0, 0, 0); S.sky.add(moon);
    // Sand dunes.
    const dunes = [];
    for (let k = 0; k < 70; k++) { const a = rnd(0, TAU), r = rnd(500, 2200), x = S.cx + Math.cos(a) * r, z = S.cz + Math.sin(a) * r, s = rnd(80, 260); if (!free(x, z, s + 20)) continue; dunes.push({ m: mtx(x, -s * 0.05, z, rnd(0, 3), s * 1.6, s * 0.28, s), c: '#c9a473' }); }
    inst(new T.SphereGeometry(1, 12, 6, 0, TAU, 0, Math.PI / 2), new T.MeshLambertMaterial({ color: '#ffffff' }), dunes);
    // A city skyline far away, its windows lit.
    const towers = [];
    for (let k = 0; k < 60; k++) {
      const a = -2.4 + k * 0.03 + rnd(-0.01, 0.01), r = rnd(1500, 1800), w = rnd(26, 60), h = rnd(60, 260);
      const geo = new T.BoxGeometry(w, h, w), uv = geo.attributes.uv;
      for (let v = 0; v < uv.count; v++) uv.setXY(v, uv.getX(v) * w / 10, uv.getY(v) * h / 10);
      towers.push({ geo, m: mtx(S.cx + Math.cos(a) * r, h / 2, S.cz + Math.sin(a) * r, rnd(0, 1)), c: '#ffffff' });
    }
    scene.add(new T.Mesh(merge(towers), new T.MeshBasicMaterial({ map: X.night, vertexColors: true })));
    // Floodlights: tall towers all round the lap, each with a bright lamp and a pool of light on the ground.
    const poles = [], heads = [], glows = [], pools = [];
    for (let s = 0, n = 0; s < tr.L; s += 90, n++) {
      const i = Math.floor(s / DS), sd = n % 2 ? 1 : -1;
      if (tr.inPitZone(i) && sd === tr.side) continue;
      const wall = sd > 0 ? tr.wr[i] : tr.wl[i], p = at(tr, s, sd * (wall + 4));
      poles.push(mtx(p.x, 13, p.z, 0, 1, 26, 1));
      heads.push(mtx(p.x, 26, p.z, -p.a, 3.4, 1.6, 0.8));
      glows.push(p.x, 26, p.z);
      const q = at(tr, s, sd * (wall * 0.4)); pools.push(mtx(q.x, 0.05, q.z, 0, 1, 1, 1));
    }
    inst(new T.CylinderGeometry(0.35, 0.5, 1, 6), new T.MeshLambertMaterial({ color: '#8a8f99' }), poles);
    inst(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: '#fffbe8' }), heads);
    const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.BufferAttribute(new Float32Array(glows), 3));
    const glow = new T.Points(gg, new T.PointsMaterial({ map: X.glow, size: 26, transparent: true, depthWrite: false, blending: T.AdditiveBlending, color: '#fff6d8' })); scene.add(glow);
    const poolGeo = new T.PlaneGeometry(60, 60); poolGeo.rotateX(-Math.PI / 2);
    const pm = inst(poolGeo, new T.MeshBasicMaterial({ map: X.glow, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.18, color: '#ffeec4' }), pools);
    if (pm) pm.renderOrder = 1;
    // A glass arch over the track near the end of the lap, lit up in changing colours.
    const i0 = Math.floor(tr.N * 0.8), p = at(tr, i0 * DS, 0), wdt = tr.wl[i0] + tr.wr[i0] + 10;
    const arch = new T.Mesh(new T.TorusGeometry(wdt / 2, 1.6, 8, 32, Math.PI), new T.MeshBasicMaterial({ color: '#5ce1e6' }));
    arch.position.set(p.x, 0, p.z); arch.rotation.y = -p.a + Math.PI / 2; scene.add(arch); S.arch = arch;
    trees(tr, free, 'palm', 160, 22, deco);
  }

  /* ---------- Trees ---------- */
  function trees(tr, free, kind, count, margin, parent, maxX) {
    const trunks = [], tops = [];
    const reach = kind === 'pine' ? 900 : 650;
    for (let tries = 0; tries < count * 8 && trunks.length < count; tries++) {
      let x, z;
      if (Math.random() < 0.6) { const i = Math.floor(Math.random() * tr.N), sd = Math.random() < 0.5 ? -1 : 1, wall = sd > 0 ? tr.wr[i] : tr.wl[i], p = at(tr, i * DS, sd * (wall + margin * rnd(0.6, 4))); x = p.x; z = p.z; }
      else { x = S.cx + rnd(-reach, reach); z = S.cz + rnd(-reach, reach); }
      if (maxX !== undefined && x > maxX) continue;
      if (!free(x, z, margin * 0.5)) continue;
      const s = rnd(0.8, 1.35);
      if (kind === 'pine') { trunks.push(mtx(x, 1.5 * s, z, 0, s, 3 * s, s)); tops.push({ m: mtx(x, 7 * s, z, rnd(0, 3), 3.4 * s, 10 * s, 3.4 * s), c: ['#2f5e2e', '#356b33', '#29522a'][tries % 3] }); }
      else if (kind === 'palm') { trunks.push(mtx(x, 4.5 * s, z, rnd(0, 3), s * 0.8, 9 * s, s * 0.8)); tops.push({ m: mtx(x, 9 * s, z, rnd(0, 3), 3.6 * s, 1.3 * s, 3.6 * s), c: '#3f7d34' }); }
      else { trunks.push(mtx(x, 1.6 * s, z, 0, s, 3.2 * s, s)); tops.push({ m: mtx(x, 5 * s, z, rnd(0, 3), 3.2 * s, 3 * s, 3.2 * s), c: ['#4f8f3a', '#5a9a40', '#467e35'][tries % 3] }); }
    }
    const add = (m) => { if (m) { S.scene.remove(m); parent.add(m); } };
    add(inst(new T.CylinderGeometry(0.25, 0.35, 1, 5), new T.MeshLambertMaterial({ color: kind === 'palm' ? '#8a6a48' : '#5a3f2a' }), trunks));
    const topGeo = kind === 'pine' ? new T.ConeGeometry(1, 1, 7) : kind === 'palm' ? (() => { const g = new T.ConeGeometry(1, 1, 6, 1, true); g.scale(1, -1, 1); return g; })() : new T.IcosahedronGeometry(1, 0);
    add(inst(topGeo, new T.MeshLambertMaterial({ color: '#ffffff', flatShading: true, side: kind === 'palm' ? T.DoubleSide : T.FrontSide }), tops));
  }

  /* ---------- Every frame: put the cars where the race says, then draw ---------- */
  function syncCars(gm) {
    const me = gm.me;
    S.cars.forEach((o) => { o.g.visible = false; });
    gm.cars.forEach((c) => {
      if (c.left || c.stale) return; // A friend who left (or whose phone went quiet).
      const o = S.cars[c.mesh ?? (c === me ? 7 : TEAMS.indexOf(TEAMS.find((t) => t.code === c.code)))];
      o.g.visible = true;
      // The name on the sidepods: the team, or a friend's name.
      if (o.label !== c.team) { const m = o.mats[4]; m.map.dispose(); m.map = nameTex(c); m.needsUpdate = true; o.label = c.team; }
      // A little lift on the kerbs and a wobble on the grass.
      const lift = c.surf === 1 ? 0.04 : 0;
      o.g.position.set(c.x, lift + (c.surf >= 2 ? Math.random() * 0.03 : 0), c.z);
      o.g.rotation.set(0, -c.h, 0);
      for (const w of o.wheels) { w.w.rotation.z = -c.wheel; if (w.front) w.piv.rotation.y = -c.steer * 0.32; }
      const cockpit = c === me && gm.view === 1 && gm.phase !== 'done' && gm.phase !== 'grid';
      o.helmet.visible = !cockpit; o.sw.visible = cockpit; if (cockpit) o.sw.rotation.z = c.steer * 1.2;
    });
    if (S.lamps.length) S.lamps.forEach((m, k) => m.color.set(gm.phase === 'grid' && k < gm.lights ? '#ff2236' : '#2a0a0c'));
    // Skid marks and smoke when you slide, lock up or run on the grass.
    const lock = me.v > 15 && (gm.keys.d || gm.btn.B) && me.v > 30 && me.wear > 0.75;
    if ((me.sliding > 0.25 || lock || me.surf >= 2) && me.v > 8) {
      const cx = Math.cos(me.h), cz = Math.sin(me.h), rx = -cz, rz = cx;
      for (const side of [-0.77, 0.77]) {
        const x = me.x - cx * 1.4 + rx * side, z = me.z - cz * 1.4 + rz * side, key = side < 0 ? 'mL' : 'mR', last = me[key];
        if (last && Math.hypot(last[0] - x, last[1] - z) < 4) {
          const o = new T.Object3D(), len = Math.hypot(x - last[0], z - last[1]);
          o.position.set((x + last[0]) / 2, 0.025, (z + last[1]) / 2); o.rotation.y = -Math.atan2(z - last[1], x - last[0]); o.scale.set(len + 0.1, 1, 0.3); o.updateMatrix();
          if (me.surf < 2) { S.marks.setMatrixAt(S.markN % 600, o.matrix); S.markN++; S.marks.count = Math.min(600, S.markN); S.marks.instanceMatrix.needsUpdate = true; }
        }
        me[key] = [x, z];
      }
      if (Math.random() < 0.35) puff(me.x - cx * 2.0, me.z - cz * 2.0, me.surf >= 2 ? (me.surf === 3 ? '#cdb78e' : '#8a7b5a') : '#e4e6ea');
    } else { me.mL = me.mR = null; }
    if (me.hit > 0) { me.hit -= 1 / 60; for (let k = 0; k < 2; k++) puff(me.x, me.z, '#ffb347', 0.25); }
    for (const p of S.puffs) {
      if (p.life <= 0) { p.m.visible = false; continue; }
      p.life -= 1 / 60; p.m.visible = true; p.m.position.y += 0.02; p.m.scale.multiplyScalar(1.015);
      p.m.material.opacity = Math.max(0, p.life) * 0.22;
    }
  }
  function puff(x, z, col, size) {
    const p = S.puffs.find((q) => q.life <= 0); if (!p) return;
    p.life = 1; p.m.position.set(x + rnd(-0.5, 0.5), 0.5, z + rnd(-0.5, 0.5)); p.m.scale.setScalar((size || 0.6) * 1.8); p.m.material.color.set(col);
  }
  // Slow phones step down: 1 drops the shadows and draws a smaller picture, 0 also hides most of the scenery.
  function quality(q) {
    R.q = q; R.watch = 0; R.lag = 1 / 60; game.lowest = q <= -1;
    if (!S) return;
    S.sun.castShadow = q >= 2;
    S.deco.visible = q >= 1;
    if (S.extras) S.extras.forEach((m) => { m.visible = q >= 1; });
    S.scene.fog.far = q >= 1 ? S.far : S.far * 0.6;
    R.shadowMap.needsUpdate = true;
  }
  function renderScene(gm) {
    // A phone that can't keep up (under about 40 frames a second for 3 seconds) gets a lighter picture, if that helps (see Arcade.gfx.step).
    const now = performance.now(), fdt = Math.min(0.1, (now - (R.last || now)) / 1000); R.last = now;
    if (fdt > 0 && !game.keepQ) { R.watch += fdt; R.lag = R.lag * 0.96 + fdt * 0.04; if (R.watch > 3 && Arcade.gfx?.step) { const q = Arcade.gfx.step('gp', R, R.lag, 1 / 40); if (q !== R.q) quality(q); R.watch = 0; } }
    const t = performance.now() / 1000;
    if (S.water) S.water.material.color.setHSL(0.57, 0.6, 0.32 + Math.sin(t * 0.5) * 0.01);
    if (S.arch) S.arch.material.color.setHSL((t * 0.05) % 1, 0.8, 0.6);
    const most = R.q === 2 ? 900 : R.q === 1 ? 640 : R.q === 0 ? 460 : 300; // Pixels across, held upright. A wide picture has as many points in all.
    const cw = Math.min(ctx.canvas.width, Math.round(most * (WIDE ? Math.sqrt(1.6 * W / H) : 1))), ch = Math.round(cw * H / W);
    if (R.cw !== cw || R.ch !== ch) { R.cw = cw; R.ch = ch; R.setSize(cw, ch, false); }
    S.cam.aspect = W / H; S.cam.updateProjectionMatrix();
    R.render(S.scene, S.cam);
    ctx.drawImage(R.domElement, 0, 0, W, H);
  }

  /* ---------- Fingers and the mouse ---------- */
  const cv = typeof document !== 'undefined' && typeof document.getElementById === 'function' && document.getElementById('cv');
  if (cv && !window.GP_NO_3D) {
    const mine = () => { const c = Arcade.current(); return c && c.id === 'gp' && Arcade.playing(); };
    const toGame = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; };
    cv.addEventListener('pointerdown', (e) => { if (mine()) game.touch('down', e.pointerId, toGame(e)); });
    cv.addEventListener('pointermove', (e) => { if (mine() && (game.fingers.has(e.pointerId) || game.downAt)) game.touch('move', e.pointerId, toGame(e)); });
    const up = (e) => { if (mine()) game.touch(e.type === 'pointercancel' ? 'gone' : 'up', e.pointerId, toGame(e)); else { game.fingers.delete(e.pointerId); game.holdBtns(); } }; // Lifted while paused: let go of the button too.
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  }

  // For tests: ?gptest puts the game on window.GP (GP.auto = true lets the autopilot drive your car).
  game._t = { buildTrack, TRACKS, track, locate, at, tyreGrip, get S() { return S; }, get R() { return R; }, quality: (q) => quality(q) };
  if (params.has('gptest') || window.GP_NO_3D) window.GP = game;
  Arcade.register('gp', game);
})();
