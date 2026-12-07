/* Rooftop Hoops. Loaded on demand by js/arcade.js the first time the game is opened.
   Streetball on a half court on a city rooftop, drawn in 3D with three.js (js/vendor, only downloaded for the 3D games).
   1 on 1, or 2 on 2 with a computer teammate. First to 11: baskets inside the arc are worth 1, from outside the arc 2.
   The ball changes hands after every basket (check ball at the top).

   The stars: every city has its own made-up star (see STARS). Each one is built to look and play a bit like the best-known
   player of that city's team in the 2026-27 season (height, build, hair, how they shoot, drive, pass and defend), but the
   names, faces and teams are our own. Their ratings (0-99) change how fast they run, how well they shoot from each range,
   whether they can dunk, and how well they handle, pass and defend.

   How to play
   - Move: drag anywhere on the left half of the screen (a stick shows up under your thumb), or arrows / WASD.
   - SHOOT (or Space): hold to jump, let go at the top of the jump. The meter shows the timing: let go in the green band for
     a perfect release. Close to the rim you go up for a layup, or a dunk if you are running (and your star can dunk).
   - MOVE (or Shift / E): a crossover. In front of a defender it can break their ankles.
   - PASS (2 on 2, or Q / F): pass to your teammate. When your teammate has the ball, the big button is CALL: ask for it.
   - On defence the buttons are JUMP (block and contest) and STEAL.
   - Streetball rules: after a steal or a defensive rebound the ball has to go back behind the arc. 12 second shot clock.

   The level (Rookie, Starter, All-Star) is how smart and quick the computer is. The ball flies with real gravity and
   bounces off the rim, backboard and floor (worked out here, not by three.js). Whether a shot goes in is decided at the
   release from the distance, the timing, the shooter's ratings and the defence; then the release is nudged a tiny bit
   (tried out in advance with the same physics) so the ball really goes in or really rims out.

   Points for the leaderboard: 1 for every point your side scores and 20 for winning, all times 1 on Rookie, 2 on Starter
   and 3 on All-Star. */
(() => {
  const { ctx, C, clamp, font, setScore, over } = Arcade;

  let T = null, failed = false;
  const here = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : location.href;
  if (!window.HOOPS_NO_3D) import(new URL('../vendor/three.module.min.js', here).href).then((m) => { T = m; }, () => { failed = true; });

  const W = 400, H = 640;
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth01 = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.73;
  const angLerp = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
  const box = (x, y, w, h, r, fill) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); ctx.fillStyle = fill; ctx.fill(); };
  const inBox = (p, b) => p.x >= b[0] && p.x <= b[0] + b[2] && p.y >= b[1] && p.y <= b[1] + b[3];
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const colorGap = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };

  /* ---------- The court ---------- */
  // Metres. The rim's centre is right above (0, 0) on the floor; the court runs towards +z, the baseline is behind the rim.
  // A 3x3 half court: 15 m wide, 11 m deep, the arc 6.75 m from the rim.
  const RIM_Y = 3.05, RIM_R = 0.235, RIM_T = 0.011;
  const BR = 0.12; // The ball's radius.
  const BOARD_Z = -0.385, BOARD_W = 1.8, BOARD_Y0 = 2.9, BOARD_Y1 = 3.95;
  const BASE_Z = -1.575, TOP_Z = 9.425, SIDE_X = 7.5;
  const ARC = 6.75, CORNER_X = 6.6, CORNER_Z = Math.sqrt(ARC * ARC - CORNER_X * CORNER_X);
  const KEY_W = 2.45, FT_Z = BASE_Z + 5.8;
  const GRAV = 9.81;
  const SUB = 1 / 240;
  const isTwo = (x, z) => (z < CORNER_Z ? Math.abs(x) > CORNER_X : Math.hypot(x, z) > ARC);
  const TO_WIN = 11;
  const SPOTS = [[-5.4, 4.2], [5.4, 4.2], [0, 7.6], [-6.4, 0.6], [6.4, 0.6], [-3.4, 6.6], [3.4, 6.6]]; // Where a teammate waits for a pass.

  /* ---------- The stars ---------- */
  // One made-up star for every city, built to look and play like the best-known player of that city's team today
  // (2026-27 rosters, December 2026). h: height in metres. build: 0.86 slim to 1.24 strong.
  // Looks: skin, hair (style + colour), beard, band (headband colour), sleeve (arm sleeve, L or R). Kit: the city's colours.
  // Ratings 0-99: spd speed, s3 three-point shooting, mid mid-range, fin finishing at the rim, dnk dunking,
  // hnd handles, pas passing, def defence (steals, contests), blk blocks.
  const SKIN = { pale: '#efcfb4', light: '#dcae8a', tan: '#b98158', brown: '#8c5a3a', dark: '#6b4129', deep: '#4c2c1b' };
  const S = (code, city, kit, name, num, pos, h, build, look, r) => ({ code, city, kit, name, num, pos, h, build, look, r });
  const STARS = [
    S('ATL', 'Atlanta', ['#c8202f', '#f4f4f4', '#1a1a1a'], 'Darnell Pryce', '1', 'PF', 2.06, 1.02, { skin: SKIN.brown, hair: 'twists', hc: '#1a120c', beard: 'stubble' }, { spd: 80, s3: 68, mid: 72, fin: 86, dnk: 88, hnd: 78, pas: 82, def: 76, blk: 66 }),
    S('BOS', 'Boston', ['#1d7a46', '#f4f1e6', '#b8974d'], 'Gavin Holt', '4', 'SF', 2.03, 1.0, { skin: SKIN.brown, hair: 'fade', hc: '#16100b', beard: 'short', sleeve: 'R' }, { spd: 74, s3: 84, mid: 90, fin: 80, dnk: 76, hnd: 84, pas: 76, def: 80, blk: 60 }),
    S('BKN', 'Brooklyn', ['#151515', '#f4f4f4', '#9a9a9a'], 'Theo Varga', '13', 'SF', 2.08, 0.94, { skin: SKIN.pale, hair: 'swept', hc: '#5a3a22', beard: 'stubble' }, { spd: 66, s3: 91, mid: 84, fin: 72, dnk: 64, hnd: 66, pas: 58, def: 58, blk: 50 }),
    S('CHA', 'Charlotte', ['#1d8a99', '#2c1e5c', '#f4f4f4'], 'Miles Ardent', '24', 'SF', 2.06, 0.92, { skin: SKIN.tan, hair: 'curly', hc: '#1a120c', beard: 'none' }, { spd: 76, s3: 88, mid: 80, fin: 72, dnk: 70, hnd: 72, pas: 64, def: 68, blk: 56 }),
    S('CHI', 'Chicago', ['#c8202f', '#151515', '#f4f4f4'], 'Rory Callan', '3', 'PG', 2.03, 0.94, { skin: SKIN.pale, hair: 'messy', hc: '#4a2e1a', beard: 'none' }, { spd: 76, s3: 70, mid: 72, fin: 78, dnk: 60, hnd: 82, pas: 93, def: 66, blk: 44 }),
    S('CLE', 'Cleveland', ['#6f1d3b', '#f2b632', '#f4f4f4'], 'Dez Whitaker', '45', 'SG', 1.91, 1.06, { skin: SKIN.brown, hair: 'buzz', hc: '#120c08', beard: 'short' }, { spd: 88, s3: 84, mid: 86, fin: 88, dnk: 86, hnd: 88, pas: 74, def: 68, blk: 40 }),
    S('DAL', 'Dallas', ['#1a5fb4', '#c4ced4', '#0b1f3a'], 'Owen Brandt', '32', 'PF', 2.06, 0.98, { skin: SKIN.pale, hair: 'fade', hc: '#6b4a2e', beard: 'none' }, { spd: 80, s3: 76, mid: 80, fin: 84, dnk: 82, hnd: 76, pas: 74, def: 88, blk: 80 }),
    S('DEN', 'Denver', ['#0e2240', '#fec524', '#8b2131'], 'Marko Petrin', '15', 'C', 2.11, 1.18, { skin: SKIN.pale, hair: 'buzz', hc: '#2b1d12', beard: 'stubble' }, { spd: 56, s3: 78, mid: 92, fin: 94, dnk: 55, hnd: 78, pas: 99, def: 68, blk: 62 }),
    S('DET', 'Detroit', ['#1d42ba', '#c8102e', '#f4f4f4'], 'Jordan Vale', '2', 'PG', 1.98, 1.06, { skin: SKIN.brown, hair: 'buzz', hc: '#120c08', beard: 'short' }, { spd: 78, s3: 80, mid: 84, fin: 86, dnk: 72, hnd: 90, pas: 91, def: 74, blk: 50 }),
    S('GSW', 'Golden State', ['#1d428a', '#ffc72c', '#f4f4f4'], 'Kenny Lark', '30', 'PG', 1.88, 0.92, { skin: SKIN.light, hair: 'fade', hc: '#1d140d', beard: 'short' }, { spd: 84, s3: 99, mid: 92, fin: 82, dnk: 40, hnd: 95, pas: 86, def: 60, blk: 30 }),
    S('HOU', 'Houston', ['#c8102e', '#c4ced4', '#151515'], 'Silas Reed', '7', 'SF', 2.11, 0.88, { skin: SKIN.brown, hair: 'buzz', hc: '#120c08', beard: 'short' }, { spd: 74, s3: 88, mid: 98, fin: 84, dnk: 74, hnd: 84, pas: 70, def: 70, blk: 72 }),
    S('IND', 'Indiana', ['#002d62', '#fdbb30', '#f4f4f4'], 'Tobias Wren', '0', 'PG', 1.96, 0.9, { skin: SKIN.brown, hair: 'curly', hc: '#120c08', beard: 'none', band: '#f4f4f4' }, { spd: 82, s3: 88, mid: 78, fin: 74, dnk: 52, hnd: 84, pas: 97, def: 62, blk: 38 }),
    S('ING', 'Inglewood', ['#1d428a', '#c8102e', '#f4f4f4'], 'Jace Monroe', '10', 'PG', 1.85, 0.9, { skin: SKIN.brown, hair: 'fade', hc: '#120c08', beard: 'none' }, { spd: 86, s3: 86, mid: 82, fin: 76, dnk: 46, hnd: 92, pas: 84, def: 56, blk: 30 }),
    S('LA', 'Los Angeles', ['#552583', '#fdb927', '#f4f4f4'], 'Matej Kovar', '77', 'PG', 2.01, 1.1, { skin: SKIN.pale, hair: 'swept', hc: '#7a5232', beard: 'short' }, { spd: 66, s3: 92, mid: 93, fin: 86, dnk: 50, hnd: 96, pas: 96, def: 58, blk: 40 }),
    S('MEM', 'Memphis', ['#12173f', '#5d76a9', '#f4f4f4'], 'Brody Kane', '12', 'PF', 2.06, 1.12, { skin: SKIN.brown, hair: 'fade', hc: '#120c08', beard: 'none' }, { spd: 72, s3: 68, mid: 76, fin: 86, dnk: 84, hnd: 70, pas: 66, def: 74, blk: 70 }),
    S('MIA', 'Miami', ['#98002e', '#151515', '#f9a01b'], 'Marcus Odum', '34', 'PF', 2.11, 1.16, { skin: SKIN.deep, hair: 'buzz', hc: '#0d0906', beard: 'stubble' }, { spd: 86, s3: 52, mid: 70, fin: 97, dnk: 99, hnd: 76, pas: 80, def: 88, blk: 84 }),
    S('MIL', 'Milwaukee', ['#00471b', '#eee1c6', '#0077c0'], 'Cody Fairbanks', '14', 'SG', 1.96, 0.94, { skin: SKIN.pale, hair: 'fade', hc: '#2b1d12', beard: 'stubble' }, { spd: 74, s3: 90, mid: 88, fin: 72, dnk: 50, hnd: 80, pas: 72, def: 56, blk: 32 }),
    S('MIN', 'Minnesota', ['#0c2340', '#78be20', '#f4f4f4'], 'Tre Sanders', '5', 'SG', 1.93, 1.12, { skin: SKIN.dark, hair: 'twists', hc: '#120c08', beard: 'none' }, { spd: 90, s3: 84, mid: 80, fin: 90, dnk: 97, hnd: 86, pas: 70, def: 80, blk: 54 }),
    S('MIN', 'Minnesota', ['#0c2340', '#78be20', '#f4f4f4'], 'Nico Vance', '1', 'PG', 2.01, 0.88, { skin: SKIN.tan, hair: 'long', hc: '#d9b35c', beard: 'none', sleeve: 'L' }, { spd: 84, s3: 84, mid: 74, fin: 80, dnk: 70, hnd: 95, pas: 95, def: 60, blk: 40 }),
    S('NOP', 'New Orleans', ['#0c2340', '#c8102e', '#85714d'], 'Andre Toussaint', '1', 'PF', 1.98, 1.24, { skin: SKIN.brown, hair: 'buzz', hc: '#120c08', beard: 'none' }, { spd: 80, s3: 44, mid: 60, fin: 97, dnk: 97, hnd: 72, pas: 72, def: 60, blk: 58 }),
    S('NYK', 'New York', ['#006bb6', '#f58426', '#f4f4f4'], 'Danny Reyes', '11', 'PG', 1.88, 1.06, { skin: SKIN.tan, hair: 'fade', hc: '#120c08', beard: 'short' }, { spd: 78, s3: 86, mid: 93, fin: 88, dnk: 40, hnd: 93, pas: 84, def: 58, blk: 26 }),
    S('OKC', 'Oklahoma City', ['#007ac1', '#ef3b24', '#002d62'], 'Isaiah Wolde', '2', 'PG', 1.98, 0.9, { skin: SKIN.light, hair: 'fade', hc: '#120c08', beard: 'mustache' }, { spd: 86, s3: 84, mid: 98, fin: 95, dnk: 66, hnd: 95, pas: 82, def: 86, blk: 52 }),
    S('ORL', 'Orlando', ['#0077c0', '#151515', '#c4ced4'], 'Benny Castell', '5', 'PF', 2.08, 1.12, { skin: SKIN.light, hair: 'curly', hc: '#1d140d', beard: 'stubble' }, { spd: 72, s3: 74, mid: 84, fin: 88, dnk: 82, hnd: 80, pas: 76, def: 68, blk: 60 }),
    S('PHI', 'Philadelphia', ['#006bb6', '#ed174c', '#f4f4f4'], 'Rashad Lyle', '23', 'PF', 2.06, 1.18, { skin: SKIN.brown, hair: 'buzz', hc: '#120c08', beard: 'full', band: '#f4f4f4' }, { spd: 76, s3: 80, mid: 84, fin: 95, dnk: 88, hnd: 86, pas: 95, def: 70, blk: 62 }),
    S('PHX', 'Phoenix', ['#1d1160', '#e56020', '#f4f4f4'], 'Victor Salas', '1', 'SG', 1.96, 0.94, { skin: SKIN.light, hair: 'fade', hc: '#120c08', beard: 'short' }, { spd: 76, s3: 86, mid: 96, fin: 80, dnk: 60, hnd: 86, pas: 76, def: 56, blk: 34 }),
    S('POR', 'Portland', ['#c8102e', '#151515', '#f4f4f4'], 'Jaylin Cross', '12', 'PG', 1.88, 0.86, { skin: SKIN.brown, hair: 'locs', hc: '#120c08', beard: 'none', band: '#151515' }, { spd: 97, s3: 66, mid: 78, fin: 93, dnk: 98, hnd: 92, pas: 82, def: 58, blk: 40 }),
    S('SAC', 'Sacramento', ['#5a2d81', '#63727a', '#f4f4f4'], 'Tomas Lukas', '10', 'PF', 2.06, 1.16, { skin: SKIN.pale, hair: 'buzz', hc: '#3a2817', beard: 'stubble' }, { spd: 58, s3: 60, mid: 80, fin: 90, dnk: 60, hnd: 70, pas: 89, def: 62, blk: 56 }),
    S('SAS', 'San Antonio', ['#c4ced4', '#151515', '#f4f4f4'], 'Remy Delacroix', '1', 'C', 2.24, 0.84, { skin: SKIN.dark, hair: 'twists', hc: '#120c08', beard: 'none' }, { spd: 76, s3: 80, mid: 80, fin: 92, dnk: 94, hnd: 72, pas: 66, def: 92, blk: 99 }),
    S('TOR', 'Toronto', ['#ce1141', '#151515', '#a1a1a4'], 'Calvin Ashby', '2', 'SF', 2.01, 1.1, { skin: SKIN.brown, hair: 'cornrows', hc: '#120c08', beard: 'full' }, { spd: 72, s3: 82, mid: 93, fin: 84, dnk: 72, hnd: 80, pas: 68, def: 95, blk: 64 }),
    S('UTA', 'Utah', ['#4b2e83', '#f9a01b', '#f4f4f4'], 'Aleksi Virta', '23', 'PF', 2.13, 0.92, { skin: SKIN.pale, hair: 'swept', hc: '#d6b26a', beard: 'none' }, { spd: 66, s3: 88, mid: 84, fin: 82, dnk: 76, hnd: 62, pas: 58, def: 58, blk: 62 }),
    S('WAS', 'Washington', ['#002b5c', '#e31837', '#c4ced4'], 'Darius Holloway', '3', 'PF', 2.08, 1.04, { skin: SKIN.brown, hair: 'fade', hc: '#120c08', beard: 'stubble', unibrow: true }, { spd: 72, s3: 62, mid: 82, fin: 90, dnk: 86, hnd: 66, pas: 64, def: 88, blk: 94 }),
  ];
  STARS.forEach((s) => {
    const r = s.r;
    s.ovr = Math.round([r.spd, Math.max(r.s3, r.mid), r.fin, r.hnd, r.pas, Math.max(r.def, r.blk)].sort((a, b) => b - a).slice(0, 4).reduce((a, b) => a + b, 0) / 4);
    s.last = s.name.split(' ').slice(-1)[0].toUpperCase();
    const inch = Math.round(s.h / 0.0254);
    s.feet = Math.floor(inch / 12) + "'" + (inch % 12) + '"';
  });
  const ORDER = STARS.map((s, i) => i).sort((a, b) => STARS[b].ovr - STARS[a].ovr || STARS[a].city.localeCompare(STARS[b].city)); // The picker shows the best first.

  // The three levels: how smart and quick the computer is. speed: times its stars' own speed. react: how late it reads
  // your moves (s). gap: how close it guards. stealTry: how often it reaches. ankle: how easily your crossovers drop it.
  // green: how often its release is perfect. err: how far off its timing is otherwise. open: room it wants for a jumper.
  // contest: how often it jumps at your shots. aim: times its make chance. mult: leaderboard points times this.
  const LEVELS = [
    { id: 'rookie', name: 'ROOKIE', info: 'Slow to react, takes bad shots', color: '#1f9a6a', speed: 0.86, react: 0.32, gap: 1.4, stealTry: 0.22, ankle: 1.3, green: 0.12, err: 0.17, open: 1.5, contest: 0.4, aim: 0.86, mult: 1 },
    { id: 'starter', name: 'STARTER', info: 'Guards you, hits open shots', color: '#2d62d9', speed: 0.94, react: 0.22, gap: 1.15, stealTry: 0.4, ankle: 0.9, green: 0.28, err: 0.12, open: 1.65, contest: 0.75, aim: 0.95, mult: 2 },
    { id: 'allstar', name: 'ALL-STAR', info: 'Quick hands, blocks, buckets', color: '#d8452b', speed: 1.0, react: 0.14, gap: 1.0, stealTry: 0.55, ankle: 0.6, green: 0.42, err: 0.085, open: 1.8, contest: 0.95, aim: 1, mult: 3 },
  ];
  const save = {
    get(k, d) { try { const v = localStorage.getItem('hoops-' + k); return v === null ? d : +v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('hoops-' + k, String(v)); } catch (e) { /* Private mode. */ } },
  };

  /* ---------- Ball physics ---------- */
  function stepBall(b, dt, hit) {
    const py = b.y, pz = b.z;
    b.vy -= GRAV * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    // The rim: a ring. Find the nearest point of the ring to the ball, and push the ball out of it.
    const hd = Math.hypot(b.x, b.z);
    if (Math.abs(b.y - RIM_Y) < BR + RIM_T + 0.02 && hd < RIM_R + BR + RIM_T + 0.02) {
      const ux = hd > 1e-6 ? b.x / hd : 1, uz = hd > 1e-6 ? b.z / hd : 0;
      let nx = b.x - ux * RIM_R, ny = b.y - RIM_Y, nz = b.z - uz * RIM_R;
      const d = Math.hypot(nx, ny, nz), min = BR + RIM_T;
      if (d < min && d > 1e-6) {
        nx /= d; ny /= d; nz /= d;
        b.x += nx * (min - d); b.y += ny * (min - d); b.z += nz * (min - d);
        const vn = b.vx * nx + b.vy * ny + b.vz * nz;
        if (vn < 0) {
          const e = 0.55, f = 0.82, tx = b.vx - vn * nx, ty = b.vy - vn * ny, tz = b.vz - vn * nz;
          b.vx = tx * f - e * vn * nx; b.vy = ty * f - e * vn * ny; b.vz = tz * f - e * vn * nz;
          if (hit) hit('rim', -vn);
        }
      }
    }
    // The backboard (only its front face).
    if (pz - BR >= BOARD_Z - 0.001 && b.z - BR < BOARD_Z && Math.abs(b.x) < BOARD_W / 2 + BR * 0.5 && b.y > BOARD_Y0 - BR * 0.5 && b.y < BOARD_Y1 + BR * 0.5) {
      b.z = BOARD_Z + BR;
      if (b.vz < 0) { const v = -b.vz; b.vz = v * 0.6; b.vx *= 0.85; b.vy *= 0.85; if (hit) hit('board', v); }
    }
    if (py >= RIM_Y && b.y < RIM_Y && Math.hypot(b.x, b.z) < RIM_R && hit) hit('net', 0);
    if (b.y < RIM_Y && b.y > RIM_Y - 0.45 && Math.hypot(b.x, b.z) < RIM_R) { const k = Math.exp(-dt * 7); b.vx *= k; b.vz *= k; if (b.vy < -2.5) b.vy *= Math.exp(-dt * 4); }
    if (b.y < BR) {
      b.y = BR;
      if (b.vy < 0) { const v = -b.vy; b.vy = v > 0.6 ? v * 0.74 : 0; b.vx *= 0.9; b.vz *= 0.9; if (hit) hit('floor', v); }
      const k = Math.exp(-dt * 0.8); b.vx *= k; b.vz *= k;
    }
  }
  function trial(b0) {
    const b = { ...b0 };
    let res = null, touched = false;
    const hit = (k) => { if (k === 'net') res = 'make'; else if (k === 'rim' || k === 'board') touched = true; };
    for (let t = 0; t < 4 && !res; t += SUB) {
      stepBall(b, SUB, hit);
      if (b.vy < 0 && b.y < RIM_Y - 0.5) res = 'miss';
    }
    return { res: res || 'miss', touched };
  }
  function launch(pos, angle, es = 0, ey = 0) {
    const dx = -pos.x, dz = -pos.z, D = Math.hypot(dx, dz) || 0.01, h = RIM_Y + 0.02 - pos.y;
    const c = Math.cos(angle), s = Math.sin(angle);
    const den = 2 * c * c * (D * Math.tan(angle) - h);
    const v = Math.sqrt(GRAV * D * D / Math.max(den, 0.05)) * (1 + es);
    const yaw = Math.atan2(dx, dz) + ey;
    return { x: pos.x, y: pos.y, z: pos.z, vx: Math.sin(yaw) * c * v, vy: s * v, vz: Math.cos(yaw) * c * v };
  }
  function planShot(pos, angle, make, wide) {
    const perfect = launch(pos, angle);
    if (make) {
      for (let i = 0; i < 14; i++) {
        const s = launch(pos, angle, gauss() * 0.008 * (i < 7 ? 1 : 0.4), gauss() * 0.008 * (i < 7 ? 1 : 0.4));
        if (trial(s).res === 'make') return s;
      }
      return perfect;
    }
    for (let i = 0; i < 16; i++) {
      const k = (wide || 1) * (1 + i * 0.08);
      const s = launch(pos, angle, (Math.random() < 0.5 ? -1 : 1) * (0.014 + Math.random() * 0.026) * k * (Math.random() < 0.7 ? 1 : 0.3), (Math.random() - 0.5) * 0.05 * k);
      if (trial(s).res === 'miss') return s;
    }
    return launch(pos, angle, -0.12, 0.04);
  }
  // How likely a shot is to go in. d: metres from the rim. timing: 'green', or how far off the perfect release.
  // contest: 0 (wide open) to 1 (a hand in the face). r: the shooter's ratings.
  function makeChance(d, timing, contest, layup, r) {
    let p;
    if (layup) p = 0.9 * (0.72 + r.fin * 0.003);
    else {
      if (d < 3) p = 0.88 * (0.62 + Math.max(r.fin, r.mid) * 0.004);
      else if (d < 5) p = 0.82 * (0.6 + r.mid * 0.0045);
      else if (d < ARC) p = 0.76 * (0.58 + r.mid * 0.0048);
      else if (d < 8) p = 0.66 * (0.5 + r.s3 * 0.0055);
      else if (d < 10) p = 0.36 * (0.4 + r.s3 * 0.0068);
      else p = 0.1;
      if (timing === 'green') p = d < 8 ? Math.min(0.98, p + 0.22) : p + 0.15;
      else p *= clamp(1 - (timing - 0.06) / 0.32, 0.06, 1) * 0.84;
    }
    return clamp(p * (1 - 0.62 * contest), 0.02, 0.99);
  }

  /* ---------- Players ---------- */
  function newPlayer(i, team, star, human) {
    const r = star.r;
    return { i, team, star, r, human, k: star.h / 2, x: 0, z: 0, vx: 0, vz: 0, y: 0, vy: 0, face: Math.PI, mode: 'run', mt: 0, cd: 0, stun: 0, lock: 0, hand: 1,
      drib: 0, cross: null, reach: 0, celebrate: 0, shot: null, lag: 0, hist: [], contest: null, plan: null, think: 0, wait: 0, passT: 0,
      size: 0.33 * (0.9 + star.build * 0.12), run: 4.35 + r.spd * 0.0125 };
  }

  /* ---------- Input ---------- */
  const BTN = { shoot: { x: 330, y: 560, r: 46 }, act: { x: 236, y: 598, r: 32 }, pass: { x: 356, y: 462, r: 30 } };
  const pads = new Map();
  const stick = { on: false, ox: 0, oy: 0, x: 0, y: 0 };
  let touchy = false;
  let active = null;
  const menuish = (g) => g.phase === 'menu' || g.phase === 'pick';
  function toGame(e) {
    const r = ctx.canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  }
  function onDown(e) {
    if (!active || !Arcade.playing()) return;
    touchy = e.pointerType === 'touch';
    const p = toGame(e), g = active;
    if (menuish(g)) { pads.set(e.pointerId, { kind: 'ui', x0: p.x, y0: p.y, moved: false }); return; }
    const near = (b, extra) => Math.hypot(p.x - b.x, p.y - b.y) < b.r + extra;
    if (near(BTN.shoot, 14)) { pads.set(e.pointerId, { kind: 'shoot' }); g.button('shoot', true); return; }
    if (g.duo && near(BTN.pass, 10)) { pads.set(e.pointerId, { kind: 'pass' }); g.button('pass', true); return; }
    if (near(BTN.act, 12)) { pads.set(e.pointerId, { kind: 'act' }); g.button('act', true); return; }
    if (p.x < W * 0.62 && p.y > 150) {
      pads.set(e.pointerId, { kind: 'stick' });
      stick.on = true; stick.ox = p.x; stick.oy = p.y; stick.x = p.x; stick.y = p.y;
    }
  }
  function onMove(e) {
    if (!active) return;
    const pad = pads.get(e.pointerId), p = toGame(e);
    if (menuish(active)) {
      active.hover = p;
      if (pad && pad.kind === 'ui' && !pad.moved && active.phase === 'pick' && Math.abs(p.x - pad.x0) > 40 && Math.abs(p.y - pad.y0) < 60) { pad.moved = true; active.browse(p.x < pad.x0 ? 1 : -1); }
      return;
    }
    if (!pad || pad.kind !== 'stick') return;
    stick.x = p.x; stick.y = p.y;
    const dx = stick.x - stick.ox, dy = stick.y - stick.oy, d = Math.hypot(dx, dy), R = 52;
    if (d > R) { stick.ox = stick.x - dx / d * R; stick.oy = stick.y - dy / d * R; }
  }
  function onUp(e) {
    const pad = pads.get(e.pointerId);
    if (!pad) return;
    pads.delete(e.pointerId);
    if (pad.kind === 'ui') { if (!pad.moved && active && menuish(active)) active.uiTap(toGame(e)); return; }
    if (pad.kind === 'stick') stick.on = false;
    else if (active) active.button(pad.kind, false);
  }
  if (typeof window.addEventListener === 'function' && ctx && ctx.canvas && ctx.canvas.addEventListener) {
    const cv = ctx.canvas;
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', () => { pads.clear(); stick.on = false; if (active) ['shoot', 'act', 'pass'].forEach((b) => active.button(b, false)); });
  }

  // Buttons on the menu and the picker: [x, y, w, h].
  const UI = {
    mode: [[40, 196, 150, 64], [210, 196, 150, 64]],
    level: LEVELS.map((l, i) => [50, 300 + i * 62, 300, 52]),
    next: [70, 504, 260, 54],
    prev: [6, 200, 52, 70], fwd: [342, 200, 52, 70],
    back: [16, 580, 104, 46], pick: [132, 580, 252, 46],
  };

  /* ---------- The game ---------- */
  const game = {
    W, H, color: 'var(--amber)', title: 'Rooftop Hoops', label: 'Points', quietScore: true,
    hint: 'Pick 1 on 1 or 2 on 2 and your star. Drag on the left to move. Hold <b>SHOOT</b>, let go at the top of the jump. <b>MOVE</b> crossover, <b>PASS</b> to your teammate. Keys: arrows, <kbd>Space</kbd>, <kbd>Shift</kbd>, <kbd>Q</kbd>. <kbd>P</kbd> to pause',
    reset() {
      active = this;
      this.t = 0; this.keys = {}; pads.clear(); stick.on = false;
      this.duo = save.get('duo', 0) === 1;
      this.levelIx = clamp(save.get('level', 0), 0, LEVELS.length - 1); this.L = LEVELS[this.levelIx];
      this.mine = clamp(save.get('star', ORDER[0]), 0, STARS.length - 1);
      this.mateStar = clamp(save.get('mate', ORDER[1]), 0, STARS.length - 1);
      if (this.mateStar === this.mine) this.mateStar = ORDER[this.mine === ORDER[0] ? 1 : 0];
      this.score = [0, 0]; this.pts = 0; setScore(0);
      this.ball = { x: 0, y: 1, z: 6, vx: 0, vy: 0, vz: 0, state: 'held', owner: 0, last: 0, shot: null, pass: null, acc: 0, spin: 0 };
      this.cam = null; this.msg = null; this.flash = null; this.fx = [];
      this.shootDown = false; this.actDown = false; this.passDown = false; this.call = 0;
      this.netKick = 0; this.wait = 0; this.ending = null; this.clock = 12; this.cleared = [true, true]; this.lastTeam = null;
      this.hover = null; this.previewSpin = 0;
      this.cast();
      this.setupCheck(0, true);
      this.phase = 'menu';
    },
    stop() { active = null; pads.clear(); stick.on = false; },

    /* ---------- Menu and picker ---------- */
    // The players for the game: you (and your teammate) against one or two others the computer picks.
    cast() {
      const used = new Set([this.mine]); if (this.duo) used.add(this.mateStar);
      const pool = STARS.map((s, i) => i).filter((i) => !used.has(i));
      const pickFoe = () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      const team0 = [this.mine].concat(this.duo ? [this.mateStar] : []);
      const team1 = this.duo ? [pickFoe(), pickFoe()] : [pickFoe()];
      this.pl = [];
      team0.forEach((s, j) => this.pl.push(newPlayer(this.pl.length, 0, STARS[s], j === 0)));
      team1.forEach((s) => this.pl.push(newPlayer(this.pl.length, 1, STARS[s], false)));
      const n = team0.length;
      this.pl.forEach((p) => { p.match = p.team === 0 ? p.i + n : p.i - n; }); // Who guards who.
      this.you = this.pl[0];
      // Both sides wear their own city's kit; if the two kits look alike, the other side wears white.
      const k0 = STARS[team0[0]].kit, k1 = STARS[team1[0]].kit;
      this.kits = [k0, colorGap(k0[0], k1[0]) < 120 ? ['#f4f4f4', k1[0], k1[0]] : k1];
      this.built = false;
    },
    uiTap(p) {
      if (this.phase === 'menu') {
        UI.mode.forEach((b, i) => { if (inBox(p, b)) { this.duo = i === 1; save.set('duo', this.duo ? 1 : 0); this.tick(); } });
        UI.level.forEach((b, i) => { if (inBox(p, b)) { this.levelIx = i; this.L = LEVELS[i]; save.set('level', i); this.tick(); } });
        if (inBox(p, UI.next)) this.toPick('you');
      } else if (this.phase === 'pick') {
        if (inBox(p, UI.prev)) this.browse(-1);
        else if (inBox(p, UI.fwd)) this.browse(1);
        else if (inBox(p, UI.back)) this.pickBack();
        else if (inBox(p, UI.pick)) this.pickThis();
      }
    },
    tick() { const s = Arcade.sfx; if (s && s.on) s.tone(520, 0.04, 'triangle', 0.04); },
    toPick(step) {
      this.phase = 'pick'; this.pickStep = step; this.tick();
      const cur = step === 'you' ? this.mine : this.mateStar;
      this.pickPos = Math.max(0, ORDER.indexOf(cur));
      if (step === 'mate' && ORDER[this.pickPos] === this.mine) this.pickPos = (this.pickPos + 1) % ORDER.length;
      this.previewSpin = 0;
    },
    browse(d) {
      let n = (this.pickPos + d + ORDER.length) % ORDER.length;
      if (this.pickStep === 'mate' && ORDER[n] === this.mine) n = (n + d + ORDER.length) % ORDER.length;
      this.pickPos = n; this.previewSpin = 0; this.tick();
    },
    pickBack() { this.tick(); if (this.pickStep === 'mate') this.toPick('you'); else this.phase = 'menu'; },
    pickThis() {
      const s = ORDER[this.pickPos];
      if (this.pickStep === 'you') {
        this.mine = s; save.set('star', s);
        if (this.duo) { if (this.mateStar === s) this.mateStar = ORDER[(this.pickPos + 1) % ORDER.length]; this.toPick('mate'); return; }
      } else { this.mateStar = s; save.set('mate', s); }
      this.start();
    },
    start() {
      this.cast();
      this.score = [0, 0]; this.pts = 0; setScore(0);
      this.setupCheck(Math.random() < 0.5 ? 0 : 1, true);
      this.phase = 'intro'; this.wait = 2.2;
      const names = (t) => this.pl.filter((p) => p.team === t).map((p) => p.star.last).join(' & ');
      this.say(names(0) + ' vs ' + names(1), this.L.name + ' · first to 11', '#ffd56b', 2.2, false);
    },

    say(title, sub, color, dur = 1.4, big = false) { this.msg = { title, sub, color, t: dur, dur, big }; },
    pop(text, color, x, z) { this.fx.push({ text, color, t: 1.1, x, z }); },
    mates(pl) { return this.pl.filter((q) => q.team === pl.team && q !== pl); },
    foes(pl) { return this.pl.filter((q) => q.team !== pl.team); },
    nearestFoe(pl) { let best = null, bd = 1e9; for (const q of this.foes(pl)) { const d = Math.hypot(q.x - pl.x, q.z - pl.z); if (d < bd) { bd = d; best = q; } } return best; },
    hasBall(pl) { return this.ball.state === 'held' && this.ball.owner === pl.i; },
    holder() { return this.ball.state === 'held' ? this.pl[this.ball.owner] : null; },
    ballTeam() {
      const b = this.ball;
      if (b.state === 'held') return this.pl[b.owner].team;
      if (b.state === 'shot' && b.shot) return this.pl[b.shot.by].team;
      if (b.state === 'pass' && b.pass) return this.pl[b.pass.from].team;
      return null;
    },
    ballMsg(team) {
      const h = this.pl.find((p) => p.team === team);
      return { text: team === 0 ? 'YOUR BALL' : h.star.last + "'S BALL", color: team === 0 ? '#5ce1e6' : '#ff9a7d', t: 1.1 };
    },

    // Check ball at the top of the key: team `off` has the ball, the other team guards.
    setupCheck(off, quiet) {
      for (const pl of this.pl) Object.assign(pl, { vx: 0, vz: 0, y: 0, vy: 0, mode: 'run', mt: 0, cd: 0, stun: 0, lock: 0, cross: null, reach: 0, shot: null, celebrate: 0, contest: null, hist: [], plan: null, passT: 0, wait: 0.3 + Math.random() * 0.8 });
      const O = this.pl.filter((p) => p.team === off), D = this.pl.filter((p) => p.team !== off);
      O[0].x = (Math.random() - 0.5) * 0.6; O[0].z = 7.7; O[0].face = Math.PI;
      if (O[1]) { const s = Math.random() < 0.5 ? -1 : 1; O[1].x = s * 5.3; O[1].z = 3.6; O[1].face = Math.PI; }
      for (const d of D) { const m = this.pl[d.match], hd = Math.hypot(m.x, m.z); d.x = m.x - m.x / hd * 1.5; d.z = m.z - m.z / hd * 1.5; d.face = Math.atan2(m.x - d.x, m.z - d.z); }
      Object.assign(this.ball, { state: 'held', owner: O[0].i, last: O[0].i, shot: null, pass: null, vx: 0, vy: 0, vz: 0 });
      this.clock = 12; this.cleared = [true, true]; this.lastTeam = off; this.call = 0;
      this.phase = 'check'; this.wait = quiet ? 0 : 1.0;
      if (!quiet) this.flash = this.ballMsg(off);
    },

    /* ---------- Input ---------- */
    key(e, down) {
      this.keys[e.code] = down;
      if (!down || e.repeat) { if (!down && !menuish(this)) this.keyButtons(e, false); return; }
      if (this.phase === 'menu') {
        if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { this.duo = !this.duo; save.set('duo', this.duo ? 1 : 0); this.tick(); }
        if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
          this.levelIx = (this.levelIx + (e.code === 'ArrowUp' ? LEVELS.length - 1 : 1)) % LEVELS.length; this.L = LEVELS[this.levelIx]; save.set('level', this.levelIx); this.tick();
        }
        if (e.code === 'Space' || e.code === 'Enter') this.toPick('you');
        return;
      }
      if (this.phase === 'pick') {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.browse(-1);
        if (e.code === 'ArrowRight' || e.code === 'KeyD') this.browse(1);
        if (e.code === 'Backspace' || e.code === 'Escape' || e.code === 'ArrowDown') this.pickBack();
        if (e.code === 'Space' || e.code === 'Enter') this.pickThis();
        return;
      }
      this.keyButtons(e, true);
    },
    keyButtons(e, down) {
      if (e.code === 'Space' || e.code === 'KeyJ') this.button('shoot', down);
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE' || e.code === 'KeyK') this.button('act', down);
      if (e.code === 'KeyQ' || e.code === 'KeyF' || e.code === 'KeyL') this.button('pass', down);
    },
    button(which, down) {
      if (which === 'shoot') {
        if (down && !this.shootDown) this.shootPress();
        if (!down && this.shootDown) this.shootRelease();
        this.shootDown = down;
      } else if (which === 'act') {
        if (down && !this.actDown) this.actPress();
        this.actDown = down;
      } else {
        if (down && !this.passDown) this.passPress();
        this.passDown = down;
      }
    },
    input() {
      const k = this.keys;
      let ix = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0);
      let iz = (k.ArrowDown || k.KeyS ? 1 : 0) - (k.ArrowUp || k.KeyW ? 1 : 0);
      let m = Math.hypot(ix, iz);
      if (m > 0) { ix /= m; iz /= m; m = 1; }
      if (stick.on) {
        const dx = stick.x - stick.ox, dy = stick.y - stick.oy, d = Math.hypot(dx, dy);
        if (d > 6) { ix = dx / d; iz = dy / d; m = clamp((d - 6) / 38, 0, 1); }
      }
      const a = this.camYaw || 0, c = Math.cos(a), s = Math.sin(a);
      return { x: ix * c + iz * s, z: -ix * s + iz * c, m };
    },
    shootPress() {
      if (this.phase !== 'live') return;
      const p = this.you, h = this.holder();
      if (this.hasBall(p)) {
        if (!this.cleared[0]) { this.flash = { text: 'TAKE IT BEHIND THE ARC FIRST', color: '#ffd56b', t: 1.2 }; return; }
        this.startShot(p);
      } else if (h && h.team === 0) this.call = 2; // Your teammate has it: call for the ball.
      else if (p.y === 0 && p.mode === 'run' && p.stun <= 0 && p.lock <= 0) this.jump(p);
    },
    shootRelease() { const p = this.you; if (p.mode === 'shoot' && p.shot && !p.shot.released) this.release(p); },
    actPress() {
      if (this.phase !== 'live') return;
      const p = this.you;
      if (this.hasBall(p)) this.crossover(p, this.input());
      else if (this.ballTeam() !== 0) this.steal(p);
    },
    passPress() {
      if (this.phase !== 'live' || !this.duo) return;
      const p = this.you, h = this.holder();
      if (this.hasBall(p) && p.mode === 'run' && p.y === 0) this.pass(p, this.mates(p)[0]);
      else if (h && h.team === 0) this.call = 2;
    },

    /* ---------- Moves ---------- */
    jump(pl, power = 1) { pl.vy = (3.7 + pl.r.blk * 0.004) * power; pl.y = 0.001; pl.mode = 'jump'; pl.mt = 0; },
    canDunk(pl, sp, d) { return pl.r.dnk >= 55 && sp > 3.1 && d < 1.7 + (pl.r.dnk - 55) * 0.013 + (pl.k - 1) * 2; },
    nearRim(pl) { const d = Math.hypot(pl.x, pl.z); return d < 2.3 + (pl.r.dnk > 90 ? 0.3 : 0) && pl.z > -0.7; },
    startShot(pl) {
      if (pl.mode !== 'run' || pl.y > 0 || pl.stun > 0) return;
      if (this.nearRim(pl)) { this.startLayup(pl); return; }
      const d = Math.hypot(pl.x, pl.z);
      pl.mode = 'shoot'; pl.mt = 0; pl.shot = { released: false, m: 0, d, two: isTwo(pl.x, pl.z) };
      pl.face = Math.atan2(-pl.x, -pl.z);
      if (!pl.human) { const L = this.lvl(pl); pl.release = clamp(Math.random() < L.green ? 0.81 + gauss() * 0.02 : 0.81 + gauss() * L.err, 0.35, 1); }
      this.contestShot(pl);
    },
    startLayup(pl) {
      const sp = Math.hypot(pl.vx, pl.vz), d = Math.hypot(pl.x, pl.z);
      const dunk = this.canDunk(pl, sp, d) && (pl.human || Math.random() < 0.3 + pl.r.dnk * 0.005);
      pl.mode = 'layup'; pl.mt = 0;
      pl.shot = { released: false, layup: true, dunk, two: false, d, fx: pl.x, fz: pl.z };
      pl.face = Math.atan2(-pl.x, -pl.z);
      pl.vy = dunk ? 4.6 : 4.1; pl.y = 0.001;
      this.contestShot(pl);
    },
    // The nearest defender, if the computer runs it, sees the shot and (after its reaction time) runs at it and jumps.
    contestShot(shooter) {
      const d = this.nearestFoe(shooter);
      if (!d || d.human) return;
      const L = this.lvl(d);
      const dist = Math.hypot(d.x - shooter.x, d.z - shooter.z);
      if (dist > 3.2 || Math.random() > L.contest || d.stun > 0) return;
      d.contest = { t: L.react * (0.7 + Math.random() * 0.6) + (shooter.mode === 'layup' ? 0 : 0.12), on: shooter.i };
    },
    release(pl) {
      const s = pl.shot, b = this.ball, def = this.nearestFoe(pl);
      s.released = true;
      const fx = Math.sin(pl.face), fz = Math.cos(pl.face);
      const pos = s.layup
        ? { x: pl.x + fx * 0.35, y: pl.y + (s.dunk ? 2.75 : 2.45) * pl.k, z: pl.z + fz * 0.35 }
        : { x: pl.x + fx * 0.22, y: pl.y + 2.3 * pl.k, z: pl.z + fz * 0.22 };
      const dx = def.x - pl.x, dz = def.z - pl.z, dd = Math.hypot(dx, dz);
      const front = (dx * fx + dz * fz) / (dd || 1);
      let contest = clamp(1 - (dd - 0.7) / 1.7, 0, 1) * (front > 0.2 ? 1 : 0.35) * (def.y > 0.1 ? 1 : 0.6) * (def.stun > 0 ? 0 : 1);
      contest *= 0.7 + def.r.def * 0.0025 + (def.k - pl.k) * 0.8; // Taller, better defenders bother shots more.
      contest = clamp(contest, 0, 1);
      let timing = 0;
      if (!s.layup) {
        s.m = clamp(pl.mt / 0.62, 0, 1);
        const off = Math.abs(s.m - 0.81);
        timing = off < 0.065 ? 'green' : off;
        s.green = timing === 'green';
      }
      let p = s.dunk ? 0.97 * (1 - 0.35 * contest) : makeChance(s.d, timing, contest, s.layup, pl.r);
      if (!pl.human) p *= this.lvl(pl).aim;
      const make = Math.random() < p;
      s.make = make;
      let shot;
      if (s.dunk && make) {
        shot = { x: clamp(pl.x * 0.25, -0.08, 0.08), y: RIM_Y + 0.32, z: clamp(pl.z * 0.25, -0.08, 0.08), vx: -pl.x * 0.3, vy: -2.5, vz: -pl.z * 0.3 };
      } else {
        const angle = s.layup ? 1.08 : clamp(0.95 - s.d * 0.015, 0.82, 0.95);
        shot = planShot(pos, angle, make, s.layup ? 0.7 : s.green ? 0.6 : 1 + contest * 0.5);
      }
      Object.assign(b, shot, { state: 'shot', owner: null, last: pl.i, acc: 0, pass: null, shot: { by: pl.i, two: s.two, touched: false, t: 0, green: s.green, dunk: s.dunk && make, layup: s.layup, blockable: true } });
      if (s.green && pl.human) this.pop('GREEN!', '#7dffa0', pl.x, pl.z);
      this.sound('shot');
    },
    crossover(pl, dir) {
      if (pl.cd > 0 || pl.mode !== 'run' || pl.y > 0 || pl.stun > 0) return;
      const fx = Math.sin(pl.face), fz = Math.cos(pl.face), rx = -fz, rz = fx;
      let side = -pl.hand;
      if (dir && dir.m > 0.3) { const sd = dir.x * rx + dir.z * rz; if (Math.abs(sd) > 0.25) side = Math.sign(sd); }
      pl.cross = { t: 0, side, from: pl.hand };
      pl.hand = side; pl.cd = 0.85;
      const boost = 6.2 + pl.r.hnd * 0.012;
      pl.vx = rx * side * boost + fx * 1.5; pl.vz = rz * side * boost + fz * 1.5;
      this.sound('cross');
      const d = this.nearestFoe(pl), dx = d.x - pl.x, dz = d.z - pl.z, dd = Math.hypot(dx, dz);
      const hl = Math.hypot(pl.x, pl.z) || 1, ahead = (dx * -pl.x + dz * -pl.z) / hl;
      if (dd < 1.8 && ahead > 0.2 && d.stun <= 0 && d.y === 0) {
        const skill = (0.45 + pl.r.hnd * 0.006) * (1.35 - d.r.def * 0.006);
        const chance = d.human ? 0.04 + this.levelIx * 0.03 : skill * 0.34 * (d.team === 1 ? this.L.ankle : 0.9) * (d.lock > 0 ? 1.5 : 1);
        if (Math.random() < chance) {
          d.stun = 1.05; d.mode = 'stun'; d.vx *= 0.2; d.vz *= 0.2; d.fall = -side;
          this.pop('ANKLES!', '#ffd56b', d.x, d.z);
          if (pl.human) Arcade.stat('hoopsankles');
          this.sound('ankles');
        } else d.lag = 0.12;
      }
    },
    steal(pl) {
      if (pl.mode !== 'run' || pl.y > 0 || pl.stun > 0 || pl.lock > 0) return;
      pl.reach = 0.35;
      const o = this.holder(), b = this.ball;
      if (!o || o.team === pl.team) { pl.lock = 0.4; return; }
      const d = Math.hypot(o.x - pl.x, o.z - pl.z);
      const base = pl.human ? 0.42 - this.levelIx * 0.06 : 0.3;
      const p = base * (0.6 + pl.r.def * 0.008) * (1.45 - o.r.hnd * 0.007) * (Math.hypot(o.vx, o.vz) < 1 ? 1.35 : 1) * (o.cross ? 1.4 : 1);
      if (d < 1.3 && o.mode === 'run' && Math.random() < p) {
        const dx = pl.x - o.x, dz = pl.z - o.z, l = Math.hypot(dx, dz) || 1;
        Object.assign(b, { state: 'loose', owner: null, last: pl.i, vx: dx / l * 2.5 + (Math.random() - 0.5), vy: 2.2, vz: dz / l * 2.5 + (Math.random() - 0.5), y: 0.9,
          x: o.x + dx / l * 0.4, z: o.z + dz / l * 0.4, acc: 0, shot: null, pass: null, grabT: 0.15 });
        this.pop('STEAL!', pl.team === 0 ? '#7dffa0' : '#ff9a7d', pl.x, pl.z);
        this.sound('steal');
      } else pl.lock = 0.5;
    },
    // A chest pass to a teammate, led a little to where they are going. If a defender is in the way, a lob over them.
    pass(from, to) {
      if (!to || from.mode !== 'run' || from.y > 0 || from.stun > 0) return;
      const lob = !this.laneClear(from, to);
      const b = this.ball, sp = (9.5 + from.r.pas * 0.04) * (lob ? 0.7 : 1);
      const T0 = clamp(Math.hypot(to.x - from.x, to.z - from.z) / sp, 0.18, 0.9);
      const tx = clamp(to.x + to.vx * T0 * 0.8, -SIDE_X + 0.3, SIDE_X - 0.3), tz = clamp(to.z + to.vz * T0 * 0.8, BASE_Z + 0.3, TOP_Z - 0.3);
      const T1 = clamp(Math.hypot(tx - from.x, tz - from.z) / sp, 0.18, 0.95);
      const fx = Math.sin(from.face), fz = Math.cos(from.face);
      Object.assign(b, { state: 'pass', owner: null, last: from.i, shot: null, pass: { from: from.i, to: to.i, t: 0, T: T1, arc: lob ? 1.5 : 0.25, x0: from.x + fx * 0.3, y0: 1.25 * from.k, z0: from.z + fz * 0.3, x1: tx, y1: 1.2 * to.k, z1: tz, tried: {} } });
      from.face = Math.atan2(tx - from.x, tz - from.z);
      from.passT = 0.25; this.call = 0;
      this.sound('pass');
    },

    /* ---------- Playing ---------- */
    update(dt) {
      dt = Math.min(dt, 0.05);
      this.t += dt;
      if (this.phase === 'menu') return;
      if (this.phase === 'pick') { this.previewSpin += dt; return; }
      if (this.msg) { this.msg.t -= dt; if (this.msg.t <= 0) this.msg = null; }
      if (this.flash) { this.flash.t -= dt; if (this.flash.t <= 0) this.flash = null; }
      this.fx = this.fx.filter((f) => (f.t -= dt) > 0);
      this.netKick = Math.max(0, this.netKick - dt);
      this.call = Math.max(0, this.call - dt);
      if (this.phase === 'intro') { this.wait -= dt; if (this.wait <= 0) { this.phase = 'check'; this.wait = 0.8; this.flash = this.ballMsg(this.ballTeam()); } }
      else if (this.phase === 'check') { this.wait -= dt; if (this.wait <= 0) this.phase = 'live'; }
      else if (this.phase === 'score' || this.phase === 'dead' || this.phase === 'end') {
        this.wait -= dt;
        if (this.wait <= 0) {
          if (this.phase === 'end') { const e = this.ending; this.ending = null; this.phase = 'over'; over(e.score, e.msg, e.title); return; }
          this.setupCheck(this.nextBall, false);
        }
      }
      if (this.phase === 'over') return;
      const live = this.phase === 'live';
      if (live) { this.clock -= dt; if (this.clock <= 0 && this.ball.state === 'held') { this.turnover('SHOT CLOCK', this.holder().team); return; } }
      for (const pl of this.pl) { pl.hist.push({ t: this.t, x: pl.x, z: pl.z, vx: pl.vx, vz: pl.vz }); while (pl.hist.length > 2 && pl.hist[0].t < this.t - 0.6) pl.hist.shift(); }
      const moving = live || this.phase === 'score' || this.phase === 'dead';
      const inp = this.input();
      for (const pl of this.pl) {
        let want = { x: 0, z: 0 };
        if (moving) {
          if (pl.human) {
            const sp = this.hasBall(pl) ? pl.run * 0.94 : pl.run;
            want = { x: inp.x * inp.m * sp, z: inp.z * inp.m * sp };
            if (inp.m < 0.05 && this.ball.state === 'loose' && live) want = this.chase(pl, pl.run);
          } else want = this.think(pl, dt);
        }
        this.movePlayer(pl, want, dt);
      }
      for (let a = 0; a < this.pl.length; a++) for (let c = a + 1; c < this.pl.length; c++) this.collide(this.pl[a], this.pl[c]);
      for (const pl of this.pl) {
        if (pl.mode === 'shoot' && pl.shot && !pl.shot.released) {
          if (!pl.human && pl.mt / 0.62 >= pl.release) this.release(pl);
          else if (pl.mt >= 0.68) this.release(pl);
        }
        if (pl.mode === 'layup' && pl.shot && !pl.shot.released && pl.mt >= (pl.shot.dunk ? 0.4 : 0.34)) this.release(pl);
      }
      this.updateBall(dt);
      const h = this.holder();
      if (h && isTwo(h.x, h.z)) this.cleared[h.team] = true;
    },
    chase(pl, sp) {
      const b = this.ball, la = 0.25;
      const tx = clamp(b.x + b.vx * la, -SIDE_X + 0.3, SIDE_X - 0.3), tz = clamp(b.z + b.vz * la, BASE_Z + 0.3, TOP_Z - 0.3);
      return this.go(pl, tx, tz, sp);
    },
    go(pl, tx, tz, sp) {
      const dx = tx - pl.x, dz = tz - pl.z, d = Math.hypot(dx, dz);
      if (d < 0.04) return { x: 0, z: 0 };
      const s = Math.min(sp, d * 5);
      return { x: dx / d * s, z: dz / d * s };
    },
    movePlayer(pl, want, dt) {
      pl.mt += dt; pl.cd = Math.max(0, pl.cd - dt); pl.lock = Math.max(0, pl.lock - dt); pl.reach = Math.max(0, pl.reach - dt);
      pl.celebrate = Math.max(0, pl.celebrate - dt); pl.lag = Math.max(0, pl.lag - dt); pl.passT = Math.max(0, pl.passT - dt);
      if (pl.stun > 0) { pl.stun -= dt; want = { x: 0, z: 0 }; if (pl.stun <= 0) { pl.stun = 0; pl.mode = 'run'; } }
      const air = pl.y > 0;
      if (pl.mode === 'shoot') want = { x: 0, z: 0 };
      if (pl.mode === 'layup') {
        const s = pl.shot, d = Math.hypot(pl.x, pl.z), l0 = Math.hypot(s.fx, s.fz) || 1;
        const tx = s.fx / l0 * 0.55, tz = s.fz / l0 * 0.55, dx = tx - pl.x, dz = tz - pl.z, l = Math.hypot(dx, dz);
        want = l > 0.05 && d > 0.5 ? { x: dx / l * Math.min(4.5, l * 4), z: dz / l * Math.min(4.5, l * 4) } : { x: 0, z: 0 };
      }
      if (pl.cross) { pl.cross.t += dt; if (pl.cross.t > 0.26) pl.cross = null; }
      if (pl.lock > 0) { want.x *= 0.25; want.z *= 0.25; }
      const acc = pl.cross ? 4 : air && pl.mode !== 'layup' ? 2 : pl.mode === 'shoot' ? 40 : 24 + pl.r.spd * 0.06;
      const dvx = want.x - pl.vx, dvz = want.z - pl.vz, dl = Math.hypot(dvx, dvz), mx = acc * dt;
      if (dl > mx) { pl.vx += dvx / dl * mx; pl.vz += dvz / dl * mx; } else { pl.vx = want.x; pl.vz = want.z; }
      pl.x += pl.vx * dt; pl.z += pl.vz * dt;
      pl.x = clamp(pl.x, -SIDE_X + 0.25, SIDE_X - 0.25); pl.z = clamp(pl.z, BASE_Z + 0.25, TOP_Z - 0.2);
      if (pl.z < BASE_Z + 0.9 && Math.abs(pl.x) < 0.5) pl.z = BASE_Z + 0.9;
      if (pl.y > 0) {
        pl.vy -= GRAV * dt; pl.y += pl.vy * dt;
        if (pl.y <= 0) { pl.y = 0; pl.vy = 0; if (pl.mode === 'jump' || pl.mode === 'shoot' || pl.mode === 'layup') { pl.mode = 'run'; pl.shot = null; } }
      } else if (pl.mode === 'shoot' && pl.mt > 0.09 && pl.vy === 0 && !pl.shot.released) { pl.vy = 3.6; pl.y = 0.001; }
      else if (pl.mode === 'shoot' && pl.shot && pl.shot.released && pl.y === 0) { pl.mode = 'run'; pl.shot = null; }
      // Which way they face: a defender faces the ball, the ball handler faces where they go, or the rim.
      const sp = Math.hypot(pl.vx, pl.vz), b = this.ball, bt = this.ballTeam();
      let face = pl.face;
      if (pl.mode === 'shoot' || pl.mode === 'layup') face = Math.atan2(-pl.x, -pl.z);
      else if (pl.stun > 0 || pl.passT > 0) face = pl.face;
      else if (this.hasBall(pl)) face = sp > 1.5 && !pl.cross ? Math.atan2(pl.vx, pl.vz) : Math.atan2(-pl.x, -pl.z);
      else if (bt !== null && bt !== pl.team) face = Math.atan2(b.x - pl.x, b.z - pl.z);
      else if (sp > 1) face = Math.atan2(pl.vx, pl.vz);
      else face = Math.atan2(b.x - pl.x, b.z - pl.z);
      pl.face = angLerp(pl.face, face, 1 - Math.exp(-dt * 12));
      const rate = 1.5 + sp * 0.2, before = pl.drib;
      pl.drib += dt * rate;
      if (this.hasBall(pl) && Math.floor(before + 0.5) !== Math.floor(pl.drib + 0.5)) this.sound('bounce');
    },
    collide(a, b) {
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = a.size + b.size;
      if (d < min && d > 1e-4) {
        const push = (min - d) / 2, nx = dx / d, nz = dz / d;
        // Heavier players move less when they bump.
        const ka = (a.y > 0 ? 0.3 : 1) / a.star.build, kb = (b.y > 0 ? 0.3 : 1) / b.star.build, s = ka + kb;
        a.x -= nx * push * 2 * ka / s; a.z -= nz * push * 2 * ka / s;
        b.x += nx * push * 2 * kb / s; b.z += nz * push * 2 * kb / s;
        const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (rv < 0) { a.vx += nx * rv * 0.5; a.vz += nz * rv * 0.5; b.vx -= nx * rv * 0.5; b.vz -= nz * rv * 0.5; }
      }
    },

    /* ---------- The computer ---------- */
    lvl(pl) { return pl.team === 1 ? this.L : LEVELS[1]; }, // Your teammate always plays like a Starter.
    think(pl, dt) {
      const L = this.lvl(pl), b = this.ball, live = this.phase === 'live', sp = pl.run * L.speed;
      let want;
      if (!live) {
        want = this.go(pl, clamp(pl.x * 0.6, -5, 5), 6.2, 2.2); // Between plays: walk back out.
      } else if (b.state === 'loose') {
        pl.reactLoose = (pl.reactLoose ?? L.react) - dt;
        // The nearer player of each team goes for it; a teammate further away waits back.
        const mine = Math.hypot(b.x - pl.x, b.z - pl.z);
        const closer = this.mates(pl).some((m) => Math.hypot(b.x - m.x, b.z - m.z) < mine - 0.3);
        if (pl.reactLoose > 0) want = { x: pl.vx, z: pl.vz };
        else if (!closer || mine < 2) want = this.chase(pl, sp + 0.3);
        else want = this.go(pl, b.x * 0.4, Math.max(1.5, b.z * 0.4 + 1.5), sp * 0.8);
      } else {
        pl.reactLoose = L.react;
        const bt = this.ballTeam();
        if (bt === pl.team) want = this.hasBall(pl) ? this.aiHandler(pl, dt, sp) : this.aiOffBall(pl, dt, sp);
        else want = this.aiDefend(pl, dt, sp);
      }
      // Contesting a shot: run at the shooter, then jump.
      if (pl.contest) {
        const sh = this.pl[pl.contest.on];
        pl.contest.t -= dt;
        if (pl.contest.t <= 0) {
          const d = Math.hypot(sh.x - pl.x, sh.z - pl.z);
          if (pl.y === 0 && pl.mode === 'run' && pl.stun <= 0 && d < 1.9) this.jump(pl, d < 1.2 ? 1.05 : 0.9);
          pl.contest = null;
        } else if (sh.mode === 'shoot' || sh.mode === 'layup') {
          const hd = Math.hypot(sh.x, sh.z) || 1;
          want = this.go(pl, sh.x - sh.x / hd * 0.75, sh.z - sh.z / hd * 0.75, sp);
        }
      }
      return want;
    },
    // Where pl's man was a moment ago: what a defender reacts to.
    seen(pl, man) {
      const L = this.lvl(pl), lag = L.react + pl.lag;
      let h = man.hist[0] || { x: man.x, z: man.z, vx: 0, vz: 0 };
      for (const s of man.hist) { if (s.t <= this.t - lag) h = s; else break; }
      const r = L.react * 0.6;
      return { x: h.x + h.vx * r, z: h.z + h.vz * r };
    },
    aiDefend(pl, dt, sp) {
      const L = this.lvl(pl), man = this.pl[pl.match], h = this.holder();
      const onBall = h === man;
      const m = this.seen(pl, man), hd = Math.hypot(m.x, m.z) || 1;
      let gap = onBall ? L.gap : 1.8;
      if (onBall && !this.cleared[man.team]) gap = 2.2;
      else if (onBall && hd > 8.5) gap += (hd - 8.5) * 0.8;
      let tx = m.x - m.x / hd * gap, tz = m.z - m.z / hd * gap;
      // Off the ball: sag a little towards the ball, to help.
      if (!onBall && h) { tx = lerp(tx, h.x, 0.2); tz = lerp(tz, Math.min(h.z, tz), 0.2); }
      pl.think -= dt;
      const d = Math.hypot(man.x - pl.x, man.z - pl.z);
      if (onBall && pl.think <= 0 && d < 1.2 && pl.mode === 'run' && pl.lock <= 0) {
        pl.think = 0.45;
        if (Math.random() < L.stealTry * 0.45) this.steal(pl);
      }
      return this.go(pl, tx, tz, sp);
    },
    aiOffBall(pl, dt, sp) {
      const h = this.holder();
      pl.think -= dt;
      if (!this.cleared[pl.team]) return this.go(pl, pl.x < 0 ? -5.6 : 5.6, 5.2, sp * 0.8); // Get out past the arc for the pass.
      if (pl.think <= 0 || !pl.plan) {
        pl.think = 1.2 + Math.random() * 1.5;
        const open = this.openness(pl);
        if (Math.random() < 0.22 + pl.r.fin * 0.002 && open < 2.5) pl.plan = { x: (Math.random() - 0.5) * 2, z: 1.0, cut: true }; // A cut to the rim.
        else {
          // A spot away from the ball, where they like to shoot from (outside the arc for shooters).
          let best = null, bs = -1e9;
          for (const [x, z] of SPOTS) {
            const far = h ? Math.hypot(x - h.x, z - h.z) : 5, three = Math.hypot(x, z) > ARC;
            const score = Math.min(far, 6) + (three ? (pl.r.s3 - 70) * 0.05 : 0) + Math.random();
            if (score > bs) { bs = score; best = { x, z }; }
          }
          pl.plan = best;
        }
      }
      return this.go(pl, pl.plan.x, pl.plan.z, pl.plan.cut ? sp : sp * 0.8);
    },
    // How open a player is: how far the nearest defender is (stumbling defenders count as far away).
    openness(pl) {
      let best = 9;
      for (const q of this.foes(pl)) { const d = q.stun > 0 ? 9 : Math.hypot(q.x - pl.x, q.z - pl.z); if (d < best) best = d; }
      return best;
    },
    // Is the way for a pass clear? No defender near the line.
    laneClear(a, b) {
      const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
      for (const q of this.foes(a)) {
        const t = clamp(((q.x - a.x) * dx + (q.z - a.z) * dz) / l2, 0, 1);
        if (Math.hypot(a.x + dx * t - q.x, a.z + dz * t - q.z) < 0.8 && t > 0.1 && t < 0.95) return false;
      }
      return true;
    },
    aiHandler(pl, dt, sp) {
      const L = this.lvl(pl), r = pl.r;
      const hd = Math.hypot(pl.x, pl.z) || 1, hx = -pl.x / hd, hz = -pl.z / hd;
      if (pl.mode !== 'run' || pl.stun > 0) return { x: 0, z: 0 };
      const mate = this.mates(pl)[0];
      // You called for the ball: your teammate gives it to you.
      if (mate && mate.human && this.call > 0) { this.pass(pl, mate); return { x: 0, z: 0 }; }
      if (!this.cleared[pl.team]) {
        if (mate && isTwo(mate.x, mate.z) && this.openness(mate) > 1.8 && this.laneClear(pl, mate) && Math.random() < dt * 2) { this.pass(pl, mate); return { x: 0, z: 0 }; }
        const a = Math.atan2(pl.x, Math.max(pl.z, 0.5));
        return this.go(pl, Math.sin(a) * 7.5, Math.max(Math.cos(a) * 7.5, 2), sp * 0.85);
      }
      const d = this.nearestFoe(pl), dx = d.x - pl.x, dz = d.z - pl.z, dd = Math.hypot(dx, dz);
      const ahead = dx * hx + dz * hz, side = dx * -hz + dz * hx;
      const open = d.stun > 0 || ahead < 0.15 ? 9 : dd;
      if (pl.wait > 0) { pl.wait -= dt; if (dd > 1.0) return { x: 0, z: 0 }; }
      if (hd < 2.1) { this.startShot(pl); return { x: 0, z: 0 }; }
      pl.think -= dt;
      if (pl.think <= 0) {
        pl.think = 0.22;
        const two = isTwo(pl.x, pl.z), range = hd < (r.s3 > 85 ? 9 : 8.2);
        // How much this star likes the shot from here.
        const like = two ? (r.s3 - 50) / 45 : hd > 3 ? (r.mid - 50) / 45 : 0.5;
        // Pass to an open teammate now and then (more for good passers), above all when guarded closely.
        if (mate && this.openness(mate) > 2.2 && this.laneClear(pl, mate) && Math.random() < (dd < 1.4 ? 0.25 : 0.08) * (0.5 + r.pas / 100)) { this.pass(pl, mate); return { x: 0, z: 0 }; }
        if (this.clock < 1.8 || (range && open > L.open && Math.random() < (0.15 + like * 0.3) * (two ? 1 : 1.2)) || (range && open > 3 && Math.random() < 0.5 * like + 0.1)) {
          this.startShot(pl); return { x: 0, z: 0 };
        }
        if (ahead > 0.3 && dd < 1.6 && pl.cd <= 0 && Math.random() < (0.1 + r.hnd * 0.003) * (0.6 + this.levelIx * 0.25)) {
          const s = -Math.sign(side || 1);
          this.crossover(pl, { x: -hz * s, z: hx * s, m: 1 });
          return { x: pl.vx, z: pl.vz };
        }
        const s = Math.abs(side) < 0.3 ? (pl.lean || (pl.lean = Math.random() < 0.5 ? -1 : 1)) : -Math.sign(side);
        pl.plan = ahead > 0 && dd < 2.4 ? { x: pl.x + hx * 2.2 + -hz * s * 1.6, z: pl.z + hz * 2.2 + hx * s * 1.6 } : { x: hx * -0.4, z: 0.6 };
        if (Math.random() < 0.04) pl.wait = 0.4 + Math.random() * 0.5;
      }
      const t = pl.plan || { x: 0, z: 0.6 };
      return this.go(pl, clamp(t.x, -SIDE_X + 0.5, SIDE_X - 0.5), clamp(t.z, 0.2, TOP_Z - 0.5), sp);
    },

    /* ---------- The ball ---------- */
    handPos(pl) {
      const fx = Math.sin(pl.face), fz = Math.cos(pl.face), rx = -fz, rz = fx;
      let side = pl.hand;
      if (pl.cross) side = lerp(pl.cross.from, pl.hand, smooth01(pl.cross.t / 0.24));
      return { x: pl.x + (rx * side * 0.34 + fx * 0.3) * pl.k, z: pl.z + (rz * side * 0.34 + fz * 0.3) * pl.k };
    },
    updateBall(dt) {
      const b = this.ball;
      if (b.state === 'held') {
        const pl = this.pl[b.owner];
        if (pl.mode === 'shoot' || pl.mode === 'layup') {
          const fx = Math.sin(pl.face), fz = Math.cos(pl.face);
          const k = smooth01(pl.mt / (pl.mode === 'shoot' ? 0.25 : 0.3)), hp = this.handPos(pl);
          b.x = lerp(hp.x, pl.x + fx * 0.22, k); b.z = lerp(hp.z, pl.z + fz * 0.22, k);
          b.y = lerp(b.y, pl.y + (pl.mode === 'shoot' ? 2.2 : 1.6 + k * 0.8) * pl.k, 1 - Math.exp(-dt * 25));
        } else {
          const hp = this.handPos(pl);
          b.x = hp.x; b.z = hp.z;
          let ph = pl.drib % 1;
          if (pl.cross) ph = 0.5 * clamp(pl.cross.t / 0.26, 0, 1) + 0.25;
          b.y = BR + (0.9 * pl.k - BR) * Math.abs(Math.cos(Math.PI * ph)) * (pl.cross ? 0.5 : 1) * (pl.stun > 0 ? 0.6 : 1);
        }
        b.vx = b.vz = b.vy = 0; b.spin += dt * 6;
        return;
      }
      if (b.state === 'pass') { this.flyPass(dt); return; }
      b.acc += dt;
      const sh = b.shot;
      while (b.acc >= SUB) {
        b.acc -= SUB;
        stepBall(b, SUB, (k, v) => this.ballHit(k, v));
        if (sh) sh.t += SUB;
        if (b.state === 'shot') this.blockCheck();
        if (b.state === 'shot' && b.vy < 0 && b.y < RIM_Y - 0.45) b.state = 'loose';
      }
      b.spin += dt * 10;
      if (b.grabT) b.grabT = Math.max(0, b.grabT - dt);
      if (b.state === 'loose' && this.phase === 'live' && b.y < 1.2 && (Math.abs(b.x) > SIDE_X || b.z > TOP_Z || b.z < BASE_Z)) { this.turnover('OUT OF BOUNDS', this.pl[b.last].team); return; }
      if (b.state === 'loose' && this.phase === 'live' && !b.grabT) {
        let best = null, bd = 9;
        for (const pl of this.pl) {
          if (pl.stun > 0 || pl.mode === 'shoot' || pl.mode === 'layup') continue;
          const d = Math.hypot(b.x - pl.x, b.z - pl.z);
          if (d < 0.62 && b.y < 2.55 * pl.k + pl.y && d < bd) { best = pl; bd = d; }
        }
        if (best) this.grab(best);
      }
    },
    flyPass(dt) {
      const b = this.ball, ps = b.pass;
      ps.t += dt;
      const k = clamp(ps.t / ps.T, 0, 1);
      const px = b.x, py = b.y, pz = b.z;
      b.x = lerp(ps.x0, ps.x1, k); b.z = lerp(ps.z0, ps.z1, k); b.y = lerp(ps.y0, ps.y1, k) + Math.sin(k * Math.PI) * ps.arc;
      b.vx = (b.x - px) / dt; b.vy = (b.y - py) / dt; b.vz = (b.z - pz) / dt;
      b.spin += dt * 8;
      // A defender in the way can get a hand on it.
      const from = this.pl[ps.from];
      for (const q of this.foes(from)) {
        if (ps.tried[q.i] || q.stun > 0) continue;
        if (Math.hypot(b.x - q.x, b.z - q.z) < 0.55 * q.k && b.y < 2.5 * q.k + q.y) {
          ps.tried[q.i] = true;
          const chance = (q.human ? 0.55 : 0.3 + this.levelIx * 0.08) * (0.6 + q.r.def * 0.006) * (1.3 - from.r.pas * 0.005);
          if (Math.random() < chance) {
            if (Math.random() < 0.5) this.grab(q, true);
            else Object.assign(b, { state: 'loose', vx: -b.vx * 0.3 + (Math.random() - 0.5) * 2, vy: 1.5, vz: -b.vz * 0.3 + (Math.random() - 0.5) * 2, pass: null, last: q.i, acc: 0, grabT: 0.12 });
            this.pop('PICKED OFF!', q.team === 0 ? '#7dffa0' : '#ff9a7d', q.x, q.z);
            this.sound('steal');
            return;
          }
        }
      }
      if (k >= 1) {
        const to = this.pl[ps.to];
        if (Math.hypot(to.x - b.x, to.z - b.z) < 1.6 && to.stun <= 0 && to.mode === 'run') this.grab(to, true);
        else Object.assign(b, { state: 'loose', pass: null, acc: 0, vx: b.vx * 0.5, vz: b.vz * 0.5, vy: 0 });
      }
    },
    ballHit(kind, v) {
      const b = this.ball;
      if (kind === 'rim' || kind === 'board') {
        if (b.shot && !b.shot.touched) { b.shot.touched = true; if (this.phase === 'live') this.clock = 12; }
        if (b.state === 'shot') b.shot.blockable = false;
        this.sound(kind, v);
        if (kind === 'rim') this.netKick = 0.25;
      } else if (kind === 'floor') {
        if (v > 0.8) this.sound('bounce', v);
        if (b.state === 'shot') b.state = 'loose';
      } else if (kind === 'net' && b.state === 'shot' && this.phase === 'live') this.scored();
    },
    blockCheck() {
      const b = this.ball, sh = b.shot;
      if (!sh.blockable || sh.t > 0.45 || sh.dunk) return;
      const shooter = this.pl[sh.by];
      for (const d of this.foes(shooter)) {
        if (d.y < 0.08 || d.stun > 0) continue;
        const hand = { x: d.x + Math.sin(d.face) * 0.25, y: d.y + 2.55 * d.k, z: d.z + Math.cos(d.face) * 0.25 };
        const reach = (d.human ? 0.3 : 0.2) * (0.8 + d.r.blk * 0.004);
        if (Math.hypot(b.x - hand.x, b.y - hand.y, b.z - hand.z) < reach + BR) {
          sh.blockable = false;
          if (!d.human && Math.random() > (0.25 + (d.team === 1 ? this.levelIx + 1 : 2) * 0.12) * (0.6 + d.r.blk * 0.005)) return;
          const dx = b.x - shooter.x, dz = b.z - shooter.z, l = Math.hypot(dx, dz) || 1;
          b.vx = -dx / l * 3 + (Math.random() - 0.5) * 2; b.vz = -dz / l * 3 + (Math.random() - 0.5) * 2; b.vy = -1.5;
          b.state = 'loose'; b.last = d.i;
          this.pop('BLOCKED!', d.team === 0 ? '#7dffa0' : '#ff9a7d', d.x, d.z);
          this.sound('block');
          return;
        }
      }
    },
    grab(pl, caught) {
      const b = this.ball, sh = b.shot;
      const offReb = sh && this.pl[sh.by].team === pl.team && sh.touched;
      const change = this.lastTeam !== pl.team;
      Object.assign(b, { state: 'held', owner: pl.i, last: pl.i, shot: null, pass: null });
      if (change) { this.cleared[pl.team] = isTwo(pl.x, pl.z); this.clock = 12; this.call = 0; }
      else if (offReb) this.cleared[pl.team] = true;
      if (change && !this.cleared[pl.team]) this.flash = { text: pl.team === 0 ? 'TAKE IT BACK' : pl.star.last + ' TAKES IT BACK', color: '#ffd56b', t: 1.2 };
      this.lastTeam = pl.team;
      pl.hand = 1; pl.drib = 0.5; pl.wait = 0; pl.think = 0.15 + Math.random() * 0.2;
      this.sound(caught ? 'catch' : 'grab');
    },
    scored() {
      const b = this.ball, sh = b.shot, who = this.pl[sh.by], pts = sh.two ? 2 : 1;
      this.score[who.team] += pts;
      b.state = 'loose'; b.shot = null; b.last = who.i;
      this.netKick = 0.6; who.celebrate = 1.2;
      const word = sh.dunk ? 'SLAM DUNK!' : sh.green && !sh.touched ? 'SPLASH!' : !sh.touched ? 'SWISH!' : sh.layup ? 'LAYUP' : 'BUCKET';
      if (who.team === 0) {
        this.pts += pts * this.L.mult; setScore(this.pts);
        if (sh.dunk && who.human) Arcade.stat('hoopsdunk');
        this.pop('+' + pts, '#7dffa0', who.x, who.z);
      }
      this.say(word, who.star.last + ' · ' + this.score[0] + ' - ' + this.score[1], who.team === 0 ? '#7dffa0' : '#ff9a7d', 1.4, sh.dunk || pts === 2);
      this.sound(who.team === 0 ? 'swish' : 'swishC');
      if (this.score[who.team] >= TO_WIN) { this.finish(who.team); return; }
      this.phase = 'score'; this.wait = 1.6; this.nextBall = 1 - who.team; this.lastTeam = null;
    },
    turnover(why, team) {
      this.flash = { text: why, color: '#ffd56b', t: 1.4 };
      this.phase = 'dead'; this.wait = 1.3; this.nextBall = 1 - team;
      const b = this.ball;
      if (b.state === 'held' || b.state === 'pass') { b.state = 'loose'; b.vx = 0; b.vy = 1.5; b.vz = 0; b.shot = null; b.pass = null; }
      this.lastTeam = null;
      this.sound('whistle');
    },
    finish(team) {
      const youWon = team === 0;
      if (youWon) { this.pts += 20 * this.L.mult; setScore(this.pts); if (this.levelIx > 0) Arcade.stat('hoopswin'); }
      const foes = this.pl.filter((p) => p.team === 1).map((p) => p.star.name).join(' and ');
      const lvl = this.L.name.charAt(0) + this.L.name.slice(1).toLowerCase();
      this.ending = {
        score: this.pts,
        msg: (youWon ? 'You beat ' + foes + ' ' + this.score[0] + '-' + this.score[1] : foes + ' won ' + this.score[1] + '-' + this.score[0]) + ' on ' + lvl + '. Points: ' + this.pts + '.',
        title: youWon ? 'You win!' : null,
      };
      this.phase = 'end'; this.wait = 2.4;
      this.say(youWon ? 'GAME!' : 'GAME OVER', 'Final ' + this.score[0] + ' - ' + this.score[1], youWon ? '#7dffa0' : '#ff9a7d', 2.4, true);
    },
    sound(kind, v = 1) {
      const s = Arcade.sfx;
      if (!s || !s.on) return;
      if (kind === 'bounce') s.tone(95, 0.07, 'triangle', clamp(0.05 * v, 0.02, 0.09), 60);
      else if (kind === 'rim') s.tone(520 + Math.random() * 80, 0.18, 'square', clamp(0.012 * v, 0.008, 0.035), 380);
      else if (kind === 'board') s.tone(150, 0.1, 'square', 0.03, 90);
      else if (kind === 'shot') s.tone(300, 0.08, 'sine', 0.03, 420);
      else if (kind === 'swish') { s.tone(1800, 0.18, 'sawtooth', 0.012, 700); setTimeout(() => s.win(), 120); }
      else if (kind === 'swishC') s.tone(1600, 0.18, 'sawtooth', 0.01, 600);
      else if (kind === 'cross') s.tone(140, 0.05, 'triangle', 0.06, 90);
      else if (kind === 'ankles') { s.tone(700, 0.1, 'square', 0.04, 1200); setTimeout(() => s.tone(300, 0.25, 'sawtooth', 0.03, 80), 90); }
      else if (kind === 'steal') s.tone(900, 0.08, 'square', 0.04, 1400);
      else if (kind === 'block') s.tone(120, 0.18, 'sawtooth', 0.06, 50);
      else if (kind === 'grab') s.tone(200, 0.04, 'triangle', 0.05);
      else if (kind === 'pass') s.tone(260, 0.05, 'triangle', 0.05, 340);
      else if (kind === 'catch') s.tone(180, 0.05, 'triangle', 0.06);
      else if (kind === 'whistle') s.tone(2200, 0.3, 'sine', 0.04, 2100);
    },

    /* ---------- Drawing ---------- */
    draw() {
      if (!G && T && !failed) setup();
      if (!G) {
        ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = C.ink; ctx.font = font(12); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(failed ? "3D DIDN'T LOAD" : 'HEADING UP TO THE ROOF...', W / 2, H / 2);
        if (failed) { ctx.font = font(8); ctx.fillStyle = C.muted; ctx.fillText('Check your connection and try again', W / 2, H / 2 + 24); }
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        return;
      }
      const cw = Math.min(ctx.canvas.width, QUAL[G.q].px), ch = Math.round(cw * H / W);
      if (G.cw !== cw) { G.cw = cw; G.r.setSize(cw, ch, false); }
      const now = performance.now(), fdt = G.lastT ? now - G.lastT : 16; G.lastT = now;
      if (fdt < 150 && this.phase === 'live') {
        G.ft += (fdt - G.ft) * 0.05;
        G.slow = G.ft > 25 ? G.slow + fdt / 1000 : Math.max(0, G.slow - fdt / 1000);
        if (G.slow > 3 && G.q > 0) { setQuality(G.q - 1); G.slow = 0; G.ft = 16; }
      }
      const gdt = clamp(this.t - (G.lt ?? this.t), 0, 0.05); G.lt = this.t;
      if (this.phase === 'pick') this.placePreview(gdt);
      else { this.syncModels(); this.place3d(gdt); this.placeCamera(gdt); }
      G.r.render(G.scene, G.cam);
      ctx.drawImage(G.r.domElement, 0, 0, W, H);
      this.hud();
    },
    // Build the players' 3D models for this game (their own looks, in their team's kit).
    syncModels() {
      if (this.built && G.models.length === this.pl.length) return;
      G.models.forEach((m) => { G.scene.remove(m.root); disposeTree(m.root); });
      G.rings.forEach((r) => { G.scene.remove(r); r.geometry.dispose(); r.material.dispose(); });
      G.models = this.pl.map((pl) => { const m = makePlayer(pl.star, this.kits[pl.team]); G.scene.add(m.root); return m; });
      G.rings = this.pl.map((pl) => ring(pl.human ? '#5ce1e6' : pl.team === 0 ? '#b6f7f9' : '#ff7a5c', pl.human ? 0.5 : 0.42));
      this.built = true;
    },
    // The picker: the star stands on the court, turning slowly, lit for a photo. The camera stays put, so the
    // tall ones really look taller.
    placePreview(dt) {
      const s = STARS[ORDER[this.pickPos]];
      if (!G.preview || G.preview.star !== s) {
        if (G.preview) { G.scene.remove(G.preview.root); disposeTree(G.preview.root); }
        G.preview = makePlayer(s, s.kit); G.preview.star = s; G.scene.add(G.preview.root);
      }
      G.models.forEach((m) => { m.root.visible = false; }); G.rings.forEach((r) => { r.visible = false; });
      G.ball.visible = false; G.bshadow.visible = false;
      const M = G.preview; M.root.visible = true;
      const fake = { x: 0, z: 4.6, y: 0, vx: 0, vz: 0, face: Math.sin(this.previewSpin * 0.6) * 0.55, mode: 'idle', mt: this.previewSpin, stun: 0, reach: 0, celebrate: 0, cross: null, hand: 1, k: s.h / 2, i: -1, team: 0, passT: 0 };
      posePlayer(this, fake, M, dt);
      G.cam.position.set(0, 1.15, 4.6 + 5.6); G.cam.lookAt(0, 0.46, 4.6);
    },
    placeCamera(dt) {
      const b = this.ball, p = this.you;
      const free = b.state !== 'held';
      let fx = free ? lerp(b.x, p.x, 0.5) : b.x, fz = free ? lerp(b.z, p.z, 0.5) : b.z;
      if (this.duo) {
        // 2 on 2: lean towards the middle of all four players, so more of them are in the picture.
        const n = this.pl.length, mx = this.pl.reduce((a, q) => a + q.x, 0) / n, mz = this.pl.reduce((a, q) => a + q.z, 0) / n;
        fx = lerp(fx, mx, 0.35); fz = lerp(fz, mz, 0.35);
      }
      fx = clamp(fx, -7, 7); fz = clamp(fz, -0.5, 9.3);
      if (!this.cam) this.cam = { x: fx, z: fz };
      const k = 1 - Math.exp(-dt * 3);
      this.cam.x = lerp(this.cam.x, fx, k); this.cam.z = lerp(this.cam.z, fz, k);
      const cx = this.cam.x, cz = this.cam.z;
      const a = clamp(Math.atan2(cx, cz + 1.2), -1.0, 1.0), sa = Math.sin(a), ca = Math.cos(a);
      const dist = Math.hypot(cx, cz);
      const lx = cx * 0.45, lz = cz * 0.45, ly = 2.3;
      const back = 9.6 + Math.max(0, 6 - dist) * 0.3 + (this.duo ? 1.6 : 0);
      const px = lx + sa * back, pz = lz + ca * back, py = 5.0 + Math.max(0, dist - 5) * 0.1 + (this.duo ? 0.8 : 0);
      G.cam.position.set(px, py, pz); G.cam.lookAt(lx, ly, lz);
      this.camYaw = Math.atan2(px - lx, pz - lz);
    },
    place3d(dt) {
      const b = this.ball;
      if (G.preview) G.preview.root.visible = false;
      G.ball.visible = true; G.bshadow.visible = G.q === 0;
      G.ball.position.set(b.x, b.y, b.z);
      G.ball.rotation.x = -b.spin * 1.7; G.ball.rotation.z = b.spin * 0.4;
      G.bshadow.position.set(b.x, 0.004, b.z);
      G.bshadow.material.opacity = clamp(0.42 - b.y * 0.08, 0.08, 0.42);
      G.bshadow.scale.setScalar(1 + b.y * 0.25);
      this.pl.forEach((pl, i) => {
        const M = G.models[i]; M.root.visible = true;
        posePlayer(this, pl, M, dt);
        const r = G.rings[i]; r.visible = true; r.position.set(pl.x, 0.01, pl.z);
        r.material.opacity = (this.hasBall(pl) ? 0.95 : 0.5) * (pl.team === 0 ? 1 : 0.8);
        if (pl.human) r.rotation.z += dt * 1.5;
      });
      const nk = this.netKick, s = nk > 0.25 ? Math.sin((0.6 - nk) * 20) * (nk - 0.25) * 0.7 : Math.sin(nk * 60) * nk * 0.25;
      G.net.scale.set(1 - s * 0.25, 1 + s, 1 - s * 0.25);
      G.rimGroup.rotation.x = nk > 0 && nk <= 0.25 ? Math.sin(nk * 80) * nk * 0.04 : 0;
    },
    toScreen(x, y, z) {
      const v = G.v1.set(x, y, z).project(G.cam);
      return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H };
    },
    hud() {
      ctx.save();
      if (this.phase === 'menu') { this.drawMenu(); ctx.restore(); return; }
      if (this.phase === 'pick') { this.drawPick(); ctx.restore(); return; }
      this.scoreboard();
      const p = this.you;
      if (p.mode === 'shoot' && p.shot) {
        const s = this.toScreen(p.x, p.y + 1.2, p.z), x = clamp(s.x + 38, 20, W - 30), y = clamp(s.y - 40, 60, H - 140), h = 84, w = 12;
        const m = p.shot.released ? p.shot.m : clamp(p.mt / 0.62, 0, 1);
        box(x - 3, y - 3, w + 6, h + 6, 6, 'rgba(15, 18, 30, 0.78)');
        box(x, y + h * (1 - 0.875), w, h * 0.13, 2, 'rgba(90, 230, 130, 0.55)');
        const col = p.shot.released ? (p.shot.green ? '#5ef08a' : Math.abs(m - 0.81) < 0.16 ? '#ffd56b' : '#ff6b5a') : '#ffffff';
        box(x + 2, y + h * (1 - m), w - 4, h * m, 2, col);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 5, y + h * (1 - 0.81) - 1, w + 10, 2);
      }
      const h = this.holder();
      if (this.phase === 'live' && h && h.team === 0 && !this.cleared[0]) {
        this.pill('TAKE IT BACK PAST THE ARC', H - 150, '#ffd56b');
        if (h === p) {
          const s = this.toScreen(p.x, 0, p.z), a = Math.atan2(p.x, Math.max(p.z, 0.4));
          const e = this.toScreen(p.x + Math.sin(a) * 1.2, 0, p.z + Math.cos(a) * 1.2), d = Math.hypot(e.x - s.x, e.y - s.y) || 1;
          const ux = (e.x - s.x) / d, uy = (e.y - s.y) / d, bob = Math.sin(this.t * 8) * 4;
          const tx = s.x + ux * (40 + bob), ty = s.y + uy * (40 + bob);
          ctx.beginPath(); ctx.moveTo(tx + ux * 12, ty + uy * 12); ctx.lineTo(tx - uy * 9, ty + ux * 9); ctx.lineTo(tx + uy * 9, ty - ux * 9); ctx.closePath();
          ctx.fillStyle = '#ffd56b'; ctx.fill();
        }
      }
      // Names over the heads in 2 on 2, so you can tell who is who. A player out of the picture gets a tag at the edge
      // of the screen, with an arrow pointing to where they are.
      if (this.duo && this.phase !== 'intro') {
        ctx.font = font(6); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const used = [];
        for (const q of this.pl) {
          const s = this.toScreen(q.x, q.y + 2.3 * q.k, q.z), f = this.toScreen(q.x, 0, q.z);
          const t = q.human ? 'YOU' : q.star.last, tw = ctx.measureText(t).width + 8;
          const out = f.x < 6 || f.x > W - 6 || s.y < 70;
          const x = clamp(s.x, tw / 2 + 4, W - tw / 2 - 4);
          let y = clamp(s.y, 78, H - 120);
          while (used.some((u) => Math.abs(u.x - x) < (u.w + tw) / 2 && Math.abs(u.y - y) < 14)) y += 15; // Tags never cover each other.
          used.push({ x, y, w: tw });
          ctx.globalAlpha = out ? 0.75 : 0.9;
          box(x - tw / 2, y - 7, tw, 13, 4, q.team === 0 ? 'rgba(20, 110, 120, 0.9)' : 'rgba(150, 50, 40, 0.9)');
          ctx.fillStyle = '#ffffff'; ctx.fillText(t, x, y + 1);
          if (out) {
            const ax = f.x < 6 ? -1 : f.x > W - 6 ? 1 : 0, ay = s.y < 70 ? -1 : 0, ex = x + ax * (tw / 2 + 2), ey = y + ay * 9;
            ctx.beginPath(); ctx.moveTo(ex + ax * 6, ey + ay * 6); ctx.lineTo(ex - ay * 4, ey + ax * 4); ctx.lineTo(ex + ay * 4, ey - ax * 4); ctx.closePath(); ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }
      for (const f of this.fx) {
        const s = this.toScreen(f.x, 2.6 + (1.1 - f.t) * 0.8, f.z);
        ctx.globalAlpha = clamp(f.t * 2.5, 0, 1);
        ctx.font = font(11); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10, 12, 24, 0.85)'; ctx.strokeText(f.text, s.x, s.y);
        ctx.fillStyle = f.color; ctx.fillText(f.text, s.x, s.y);
        ctx.globalAlpha = 1;
      }
      if (this.flash) { ctx.globalAlpha = clamp(this.flash.t * 3, 0, 1); this.pill(this.flash.text, 140, this.flash.color); ctx.globalAlpha = 1; }
      this.drawMsg();
      this.controls();
      ctx.restore();
    },
    pill(msg, y, col) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = font(8);
      const tw = ctx.measureText(msg).width + 24;
      box(W / 2 - tw / 2, y - 12, tw, 24, 12, 'rgba(15, 18, 30, 0.86)');
      ctx.fillStyle = col; ctx.fillText(msg, W / 2, y + 1);
    },
    controls() {
      const p = this.you, mine = this.hasBall(p), live = this.phase === 'live' || this.phase === 'check';
      if (!live) return;
      if (stick.on) {
        ctx.beginPath(); ctx.arc(stick.ox, stick.oy, 50, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.stroke();
        ctx.beginPath(); ctx.arc(stick.x, stick.y, 24, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
      } else if (touchy) {
        ctx.font = font(6); ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillText('DRAG HERE TO MOVE', 100, H - 40);
      }
      const h = this.holder(), mateHas = h && h.team === 0 && h !== p;
      const d = Math.hypot(p.x, p.z);
      const shootWord = p.mode === 'layup' && p.shot ? (p.shot.dunk ? 'DUNK' : 'LAYUP') : mine ? (!this.cleared[0] ? 'CLEAR' : this.nearRim(p) ? (this.canDunk(p, Math.hypot(p.vx, p.vz), d) ? 'DUNK' : 'LAYUP') : 'SHOOT') : mateHas ? 'CALL' : 'JUMP';
      const btn = (b, word, on, col, dim) => {
        ctx.globalAlpha = dim ? 0.45 : 1;
        ctx.beginPath(); ctx.arc(b.x, b.y + 3, b.r, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
        ctx.beginPath(); ctx.arc(b.x, b.y + (on ? 3 : 0), b.r, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.stroke();
        ctx.font = font(b.r > 40 ? 9 : 7); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff';
        ctx.fillText(word, b.x, b.y + (on ? 4 : 1));
        ctx.globalAlpha = 1;
      };
      btn(BTN.shoot, shootWord, this.shootDown, mine ? 'rgba(240, 120, 40, 0.88)' : mateHas ? (this.call > 0 ? 'rgba(90, 200, 120, 0.9)' : 'rgba(30, 150, 140, 0.85)') : 'rgba(45, 98, 217, 0.85)', mine && !this.cleared[0]);
      if (!mateHas) btn(BTN.act, mine ? 'MOVE' : 'STEAL', this.actDown, mine ? 'rgba(30, 150, 140, 0.85)' : 'rgba(200, 60, 60, 0.85)', (mine ? p.cd : p.lock) > 0);
      if (this.duo && mine) btn(BTN.pass, 'PASS', this.passDown, 'rgba(120, 80, 200, 0.88)', false);
    },
    scoreboard() {
      const x0 = 10, y0 = 10, w = 176, rh = 20;
      box(x0, y0, w, rh * 2, 8, 'rgba(15, 18, 30, 0.86)');
      const bt = this.ballTeam();
      ctx.textBaseline = 'middle';
      [0, 1].forEach((t) => {
        const y = y0 + t * rh, cy = y + rh / 2 + 1, col = t === 0 ? '#5ce1e6' : '#ff9a7d';
        const names = this.pl.filter((p) => p.team === t).map((p) => (this.duo ? p.star.code : p.star.last)).join(' + ');
        ctx.textAlign = 'left'; ctx.font = font(7); ctx.fillStyle = col; ctx.fillText(names.slice(0, 14), x0 + 9, cy);
        if (bt === t) { ctx.beginPath(); ctx.arc(x0 + w - 44, cy - 1, 4, 0, Math.PI * 2); ctx.fillStyle = '#f08a28'; ctx.fill(); }
        box(x0 + w - 32, y + 2, 28, rh - 4, 4, 'rgba(255,255,255,0.1)');
        ctx.textAlign = 'center'; ctx.font = font(9); ctx.fillStyle = '#ffffff'; ctx.fillText(String(this.score[t]), x0 + w - 18, cy);
      });
      ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(x0 + 6, y0 + rh, w - 12, 1);
      ctx.textAlign = 'left'; ctx.font = font(6); ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.85;
      ctx.fillText((this.duo ? '2 ON 2 · ' : '1 ON 1 · ') + this.L.name + ' · TO ' + TO_WIN, x0 + 2, y0 + rh * 2 + 11); ctx.globalAlpha = 1;
      const cx = W - 34, cy = 32, sc = Math.max(0, Math.ceil(this.clock));
      ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI * 2); ctx.fillStyle = 'rgba(15, 18, 30, 0.86)'; ctx.fill();
      ctx.beginPath(); ctx.arc(cx, cy, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(this.clock / 12, 0, 1));
      ctx.lineWidth = 3; ctx.strokeStyle = this.clock < 4 ? '#ff5a4a' : '#ffd56b'; ctx.stroke();
      ctx.textAlign = 'center'; ctx.font = font(11); ctx.fillStyle = this.clock < 4 ? '#ff8a7a' : '#ffffff'; ctx.fillText(String(sc), cx + 1, cy + 1);
    },
    drawMenu() {
      ctx.fillStyle = 'rgba(14, 16, 30, 0.66)'; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = font(18); ctx.fillStyle = '#ffd56b'; ctx.fillText('ROOFTOP HOOPS', W / 2, 92);
      ctx.font = font(7); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillText('STREETBALL WITH A STAR FROM EVERY CITY', W / 2, 124);
      ctx.font = font(8); ctx.fillStyle = '#ffffff'; ctx.fillText('MODE', W / 2, 178);
      const hv = this.hover;
      ['1 ON 1', '2 ON 2'].forEach((t, i) => {
        const b = UI.mode[i], on = this.duo === (i === 1), hov = hv && inBox(hv, b);
        box(b[0], b[1], b[2], b[3], 14, on ? '#ffffff' : hov ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.12)');
        ctx.font = font(12); ctx.fillStyle = on ? '#141626' : '#ffffff'; ctx.fillText(t, b[0] + b[2] / 2, b[1] + 26);
        ctx.font = font(6); ctx.fillStyle = on ? '#4a4d60' : 'rgba(255,255,255,0.7)'; ctx.fillText(i ? 'YOU + A TEAMMATE' : 'JUST YOU', b[0] + b[2] / 2, b[1] + 48);
      });
      ctx.font = font(8); ctx.fillStyle = '#ffffff'; ctx.fillText('LEVEL', W / 2, 284);
      LEVELS.forEach((l, i) => {
        const b = UI.level[i], on = i === this.levelIx, hov = hv && inBox(hv, b);
        box(b[0], b[1], b[2], b[3], 12, on ? '#ffffff' : hov ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.12)');
        ctx.beginPath(); ctx.arc(b[0] + 20, b[1] + 18, 6, 0, Math.PI * 2); ctx.fillStyle = l.color; ctx.fill();
        ctx.textAlign = 'left'; ctx.font = font(9); ctx.fillStyle = on ? '#141626' : '#ffffff'; ctx.fillText(l.name, b[0] + 34, b[1] + 18);
        ctx.font = font(6); ctx.fillStyle = on ? '#4a4d60' : 'rgba(255,255,255,0.7)'; ctx.fillText(l.info.toUpperCase(), b[0] + 34, b[1] + 36);
        ctx.textAlign = 'right'; ctx.font = font(7); ctx.fillText('x' + l.mult + ' PTS', b[0] + b[2] - 12, b[1] + 18);
        ctx.textAlign = 'center';
      });
      const b = UI.next;
      box(b[0], b[1], b[2], b[3], 16, '#f08a28');
      ctx.font = font(10); ctx.fillStyle = '#ffffff'; ctx.fillText('PICK YOUR STAR ▶', b[0] + b[2] / 2, b[1] + b[3] / 2 + 1);
      ctx.font = font(6); ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillText(touchy ? 'TAP TO CHOOSE' : 'ARROW KEYS: MODE AND LEVEL · SPACE TO GO ON', W / 2, 590);
    },
    drawPick() {
      const s = STARS[ORDER[this.pickPos]], r = s.r;
      // A dark band at the top and a card at the bottom; the star stands in between.
      const top = ctx.createLinearGradient(0, 0, 0, 96); top.addColorStop(0, 'rgba(12,14,28,0.9)'); top.addColorStop(1, 'rgba(12,14,28,0)');
      ctx.fillStyle = top; ctx.fillRect(0, 0, W, 96);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = font(12); ctx.fillStyle = '#ffd56b'; ctx.fillText(this.pickStep === 'you' ? 'PICK YOUR STAR' : 'PICK YOUR TEAMMATE', W / 2, 26);
      ctx.font = font(6); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillText((this.pickPos + 1) + ' / ' + ORDER.length + '  ·  ' + (touchy ? 'SWIPE OR TAP THE ARROWS' : 'LEFT / RIGHT TO BROWSE, SPACE TO PICK'), W / 2, 46);
      [[UI.prev, '◀'], [UI.fwd, '▶']].forEach(([b, t]) => { box(b[0], b[1], b[2], b[3], 14, 'rgba(15, 18, 30, 0.7)'); ctx.font = font(16); ctx.fillStyle = '#ffffff'; ctx.fillText(t, b[0] + b[2] / 2, b[1] + b[3] / 2 + 1); });
      // The card
      const y0 = 392;
      box(12, y0, W - 24, 178, 16, 'rgba(15, 18, 30, 0.92)');
      ctx.fillStyle = s.kit[0] === '#151515' ? s.kit[1] : s.kit[0]; ctx.fillRect(28, y0, W - 56, 4);
      box(26, y0 + 14, 46, 20, 6, s.kit[0]); ctx.font = font(8); ctx.fillStyle = s.kit[0] === '#c4ced4' ? '#151515' : '#ffffff'; ctx.textAlign = 'center'; ctx.fillText(s.code, 49, y0 + 25);
      ctx.textAlign = 'left'; ctx.font = font(7); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillText(s.city.toUpperCase(), 80, y0 + 25);
      ctx.font = font(12); ctx.fillStyle = '#ffffff';
      let fs = 12; while (ctx.measureText(s.name.toUpperCase()).width > W - 130 && fs > 8) { fs--; ctx.font = font(fs); }
      ctx.fillText(s.name.toUpperCase(), 26, y0 + 52);
      ctx.font = font(7); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillText('#' + s.num + '  ·  ' + s.pos + '  ·  ' + s.feet + '  ·  ' + s.h.toFixed(2) + ' M', 26, y0 + 73);
      ctx.beginPath(); ctx.arc(W - 50, y0 + 42, 24, 0, Math.PI * 2); ctx.fillStyle = s.ovr >= 88 ? '#ffd56b' : s.ovr >= 84 ? '#d5dceb' : '#d6915a'; ctx.fill();
      ctx.textAlign = 'center'; ctx.font = font(12); ctx.fillStyle = '#141626'; ctx.fillText(String(s.ovr), W - 50, y0 + 40); ctx.font = font(5); ctx.fillText('OVR', W - 50, y0 + 55);
      const bars = [['SPEED', r.spd], ['3 POINT', r.s3], ['MID RANGE', r.mid], ['DUNK', r.dnk], ['HANDLES', r.hnd], ['DEFENCE', Math.round((r.def + r.blk) / 2)]];
      bars.forEach(([t, v], i) => {
        const cx = i % 2 ? 212 : 26, cy = y0 + 96 + Math.floor(i / 2) * 25;
        ctx.textAlign = 'left'; ctx.font = font(6); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillText(t, cx, cy);
        ctx.textAlign = 'right'; ctx.fillStyle = '#ffffff'; ctx.fillText(String(v), cx + 160, cy);
        box(cx, cy + 7, 160, 5, 2, 'rgba(255,255,255,0.12)');
        box(cx, cy + 7, 160 * v / 99, 5, 2, v >= 90 ? '#7dffa0' : v >= 75 ? '#ffd56b' : '#ff9a7d');
      });
      const bk = UI.back, pk = UI.pick;
      box(bk[0], bk[1], bk[2], bk[3], 14, 'rgba(15, 18, 30, 0.85)');
      ctx.textAlign = 'center'; ctx.font = font(9); ctx.fillStyle = '#ffffff'; ctx.fillText('◀ BACK', bk[0] + bk[2] / 2, bk[1] + bk[3] / 2 + 1);
      box(pk[0], pk[1], pk[2], pk[3], 14, '#f08a28');
      ctx.fillStyle = '#ffffff';
      ctx.fillText(this.pickStep === 'you' && this.duo ? 'PICK, THEN TEAMMATE ▶' : 'PICK AND PLAY ▶', pk[0] + pk[2] / 2, pk[1] + pk[3] / 2 + 1);
    },
    drawMsg() {
      const m = this.msg;
      if (!m) return;
      const age = m.dur - m.t, a = clamp(Math.min(age / 0.12, m.t / 0.3), 0, 1), pop = 1 + 0.18 * Math.max(0, 1 - age / 0.18);
      ctx.globalAlpha = a;
      const ts = m.big ? 16 : 11;
      ctx.font = font(ts); let tw = ctx.measureText(m.title).width;
      let fs = ts; while (tw > W - 50 && fs > 7) { fs--; ctx.font = font(fs); tw = ctx.measureText(m.title).width; }
      ctx.font = font(7); const sw = m.sub ? ctx.measureText(m.sub).width : 0;
      const bw = Math.min(W - 20, Math.max(tw, sw) + 40), bh = m.sub ? fs + 32 : fs + 20;
      ctx.save(); ctx.translate(W / 2, 100); ctx.scale(pop, pop);
      box(-bw / 2, -bh / 2, bw, bh, 10, 'rgba(15, 18, 30, 0.9)');
      ctx.fillStyle = m.color; ctx.fillRect(-bw / 2 + 14, -bh / 2, bw - 28, 3);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = font(fs); ctx.fillStyle = m.color; ctx.fillText(m.title, 0, m.sub ? -8 : 1);
      if (m.sub) { ctx.font = font(7); ctx.fillStyle = '#ffffff'; ctx.fillText(m.sub, 0, fs - 1); }
      ctx.restore();
      ctx.globalAlpha = 1;
    },
  };

  /* ---------- Player poses ---------- */
  // Every joint is turned towards a target pose, smoothly. For arms and legs, minus x swings them forward.
  function posePlayer(g, pl, M, dt) {
    const sp = Math.hypot(pl.vx, pl.vz), has = pl.i >= 0 && g.hasBall(pl), k = 1 - Math.exp(-dt * 16);
    M.root.position.set(pl.x, pl.y, pl.z);
    M.root.rotation.y = pl.face;
    const P = { lean: 0.08, hipL: 0, hipR: 0, kneeL: 0.1, kneeR: 0.1, shLx: 0.1, shRx: 0.1, shLz: 0.12, shRz: -0.12, elL: -0.25, elR: -0.25, tilt: 0, twist: 0, headY: 0 };
    M.step += dt * (2.2 + sp * 1.25) * (sp > 0.4 ? 1 : 0);
    const st = Math.min(1, sp / 5), ph = M.step;
    if (sp > 0.4) {
      P.hipL = -Math.sin(ph) * 0.75 * st; P.hipR = Math.sin(ph) * 0.75 * st;
      P.kneeL = 0.2 + Math.max(0, Math.sin(ph + 1.4)) * 1.3 * st; P.kneeR = 0.2 + Math.max(0, Math.sin(ph + 1.4 + Math.PI)) * 1.3 * st;
      P.shLx = Math.sin(ph) * 0.65 * st; P.shRx = -Math.sin(ph) * 0.65 * st; P.elL = P.elR = -1.1 * st - 0.2;
      P.lean = 0.12 + st * 0.18;
    }
    if (pl.mode === 'idle') {
      // On the picker: a relaxed stance, breathing, looking round now and then.
      const b = Math.sin(pl.mt * 2.2);
      P.kneeL = 0.16; P.kneeR = 0.08; P.hipL = -0.08; P.hipR = 0.02; P.lean = 0.04 + b * 0.015;
      P.shLz = 0.16 + b * 0.02; P.shRz = -0.16 - b * 0.02; P.elL = -0.35; P.elR = -0.3; P.shLx = 0.05; P.shRx = 0.1;
      P.headY = Math.sin(pl.mt * 0.7) * 0.25; P.twist = Math.sin(pl.mt * 0.5) * 0.08;
    }
    const ballTeam = pl.i >= 0 ? g.ballTeam() : null;
    const defending = pl.i >= 0 && !has && ballTeam !== null && ballTeam !== pl.team && pl.mode === 'run';
    if (defending) {
      P.kneeL += 0.55; P.kneeR += 0.55; P.hipL -= 0.45; P.hipR -= 0.45; P.lean = 0.32;
      P.shLz = 0.75; P.shRz = -0.75; P.shLx = -0.55; P.shRx = -0.75; P.elL = -0.95; P.elR = -0.7;
    }
    if (has && pl.mode === 'run') {
      const ballY = g.ball.y / pl.k, hand = pl.cross ? 0 : pl.hand;
      const push = clamp((ballY - 0.4) / 0.5, 0, 1);
      const dr = { x: -0.55 - push * 0.25, el: -0.35 - (1 - push) * 0.1, z: 0.25 };
      if (hand >= 0) { P.shRx = dr.x; P.elR = dr.el; P.shRz = -dr.z; P.shLx = -0.7; P.elL = -0.9; P.shLz = 0.55; }
      else { P.shLx = dr.x; P.elL = dr.el; P.shLz = dr.z; P.shRx = -0.7; P.elR = -0.9; P.shRz = -0.55; }
      if (pl.cross) { P.shLx = P.shRx = -0.6; P.shLz = 0.2; P.shRz = -0.2; P.kneeL += 0.4; P.kneeR += 0.4; P.hipL -= 0.3; P.hipR -= 0.3; P.twist = -pl.cross.side * 0.35; P.lean = 0.35; }
      P.kneeL += 0.2; P.kneeR += 0.2; P.hipL -= 0.15; P.hipR -= 0.15; P.lean += 0.1;
    }
    if (pl.passT > 0) { P.shLx = P.shRx = -1.45; P.elL = P.elR = -0.15; P.shLz = 0.15; P.shRz = -0.15; }
    if (pl.mode === 'shoot') {
      const rel = pl.shot && pl.shot.released, air = pl.y > 0;
      const crouch = air ? 0 : smooth01(pl.mt / 0.09);
      P.kneeL = P.kneeR = 0.15 + crouch * 0.8; P.hipL = P.hipR = -crouch * 0.5; P.lean = 0.05;
      if (air) { P.kneeL = 0.35; P.kneeR = 0.2; P.hipL = -0.15; P.hipR = 0.05; }
      P.shRx = rel ? -2.7 : -2.35; P.elR = rel ? -0.05 : -1.35; P.shRz = -0.1;
      P.shLx = rel ? -2.2 : -2.15; P.elL = rel ? -0.4 : -1.3; P.shLz = 0.35;
    }
    if (pl.mode === 'layup') {
      P.hipL = -1.1; P.kneeL = 1.3; P.hipR = 0.2; P.kneeR = 0.4; P.lean = 0.0;
      const up = pl.shot && pl.shot.dunk ? -3.0 : -2.7;
      P.shRx = up; P.elR = -0.15; P.shLx = pl.shot && pl.shot.dunk ? up : -1.2; P.elL = -0.6; P.shLz = 0.3;
    }
    if (pl.mode === 'jump') { P.shLx = P.shRx = -2.95; P.elL = P.elR = -0.08; P.shLz = 0.18; P.shRz = -0.18; P.kneeL = P.kneeR = 0.45; P.hipL = P.hipR = -0.2; P.lean = -0.05; }
    if (pl.reach > 0) { P.shRx = -1.5; P.elR = -0.1; P.lean = 0.45; P.hipL -= 0.4; P.kneeL += 0.5; }
    if (pl.stun > 0) {
      const t = 1.05 - pl.stun, f = smooth01(t / 0.3) * (1 - smooth01((t - 0.75) / 0.3));
      P.tilt = (pl.fall || 1) * 0.5 * f; P.lean = -0.35 * f; P.kneeL = 0.3 + 1.6 * f; P.kneeR = 0.3 + 0.4 * f; P.hipL = -0.6 * f; P.hipR = -1.4 * f;
      P.shLz = 1.3 * f; P.shRz = -1.3 * f; P.shLx = -0.4; P.shRx = -0.4; P.elL = P.elR = -0.3;
    }
    if (pl.celebrate > 0 && pl.mode === 'run' && !has) { P.shRx = -2.9; P.elR = -0.3; P.shRz = -0.25; }
    const J = M.j, kk = (name, v) => { J[name] = lerp(J[name] ?? v, v, k); return J[name]; };
    M.pelvis.rotation.z = kk('tilt', P.tilt);
    M.spine.rotation.x = kk('lean', P.lean);
    M.spine.rotation.y = kk('twist', P.twist);
    M.head.rotation.y = kk('headY', P.headY);
    M.head.rotation.x = -M.spine.rotation.x * 0.6;
    M.hipL.rotation.x = kk('hipL', P.hipL); M.hipR.rotation.x = kk('hipR', P.hipR);
    M.kneeL.rotation.x = kk('kneeL', P.kneeL); M.kneeR.rotation.x = kk('kneeR', P.kneeR);
    M.shL.rotation.x = kk('shLx', P.shLx); M.shR.rotation.x = kk('shRx', P.shRx);
    M.shL.rotation.z = kk('shLz', P.shLz); M.shR.rotation.z = kk('shRz', P.shRz);
    M.elL.rotation.x = kk('elL', P.elL); M.elR.rotation.x = kk('elR', P.elR);
    // The hips sit as high as the straighter leg reaches, so a foot is always on the floor.
    const reach = (h, kn) => 0.46 * Math.cos(h) + 0.49 * Math.cos(h + kn);
    M.pelvis.position.y = 0.08 + Math.max(reach(J.hipL, J.kneeL), reach(J.hipR, J.kneeR)) - 0.02;
  }

  /* ---------- 3D ---------- */
  let G = null;
  function canvasTex(w, h, paint) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  // Free a player's model. Shapes shared by all players (GEO) are kept.
  function disposeTree(o) {
    o.traverse((m) => {
      if (m.geometry && !m.geometry.userData.keep) m.geometry.dispose();
      if (m.material) [].concat(m.material).forEach((x) => { if (x.map) x.map.dispose(); x.dispose(); });
    });
  }
  function ring(col, r) {
    const m = new T.Mesh(new T.RingGeometry(r - 0.07, r, 32, 1, 0, Math.PI * 1.7), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; G.scene.add(m); return m;
  }
  const QUAL = [{ px: 440, shadow: 0 }, { px: 560, shadow: 1024 }, { px: 760, shadow: 2048 }];
  function setQuality(q) {
    G.q = q;
    const k = G.sun, n = QUAL[q].shadow, was = k.castShadow;
    k.castShadow = n > 0; G.r.shadowMap.enabled = n > 0;
    if (n) k.shadow.mapSize.set(n, n);
    if (k.shadow.map) { k.shadow.map.dispose(); k.shadow.map = null; }
    if (was !== n > 0) G.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
  }

  // Shapes shared by every player (made once, never freed).
  let GEO = null;
  function geos() {
    if (GEO) return GEO;
    const cap = (r, len) => new T.CapsuleGeometry(r, len, 5, 12);
    // The body: a lathe from the waist up to the shoulders (wide chest, narrow waist), flattened front to back.
    const torsoPts = [[0.0, 0], [0.155, 0], [0.16, 0.08], [0.168, 0.2], [0.19, 0.33], [0.205, 0.44], [0.2, 0.52], [0.16, 0.58], [0.09, 0.62], [0.0, 0.63]].map(([r, y]) => new T.Vector2(r, y));
    const jerseyPts = [[0.165, -0.04], [0.17, 0.08], [0.178, 0.2], [0.2, 0.33], [0.213, 0.44], [0.21, 0.52], [0.17, 0.585], [0.1, 0.627]].map(([r, y]) => new T.Vector2(r, y));
    // Arms and legs: lathes too, with a bicep, a forearm, a thigh and a calf that taper to the joints. Points go up.
    const limb = (pts) => new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), 14);
    GEO = {
      torso: new T.LatheGeometry(torsoPts, 22), jersey: new T.LatheGeometry(jerseyPts, 22),
      upper: limb([[0, -0.32], [0.036, -0.315], [0.046, -0.29], [0.05, -0.24], [0.06, -0.15], [0.063, -0.1], [0.062, -0.05], [0.058, 0], [0.04, 0.03], [0, 0.04]]),
      fore: limb([[0, -0.3], [0.028, -0.295], [0.033, -0.26], [0.04, -0.18], [0.05, -0.08], [0.052, -0.04], [0.048, 0], [0.03, 0.025], [0, 0.03]]),
      thigh: limb([[0, -0.5], [0.05, -0.49], [0.06, -0.44], [0.072, -0.3], [0.082, -0.15], [0.086, -0.04], [0.08, 0.02], [0, 0.05]]),
      shin: limb([[0, -0.42], [0.035, -0.415], [0.038, -0.36], [0.045, -0.28], [0.064, -0.14], [0.066, -0.09], [0.058, -0.02], [0.05, 0.02], [0, 0.04]]),
      delt: new T.SphereGeometry(0.068, 14, 12), hand: new T.SphereGeometry(0.045, 10, 8), calf: new T.SphereGeometry(0.05, 10, 8),
      shortLeg: new T.CylinderGeometry(0.098, 0.112, 0.4, 16, 1, true), waist: new T.CylinderGeometry(0.185, 0.2, 0.2, 18),
      waistBand: new T.TorusGeometry(0.188, 0.011, 6, 20), stripe: new T.BoxGeometry(0.012, 0.36, 0.05), collar: new T.TorusGeometry(0.085, 0.012, 6, 20, Math.PI),
      sock: new T.CylinderGeometry(0.043, 0.041, 0.13, 12), shoe: cap(0.056, 0.16), sole: new T.BoxGeometry(0.12, 0.035, 0.3),
      neck: new T.CylinderGeometry(0.058, 0.066, 0.14, 12), trap: new T.SphereGeometry(0.1, 12, 8),
      skull: new T.SphereGeometry(0.1, 22, 18), jaw: new T.SphereGeometry(0.072, 16, 12), ear: new T.SphereGeometry(0.024, 8, 8),
      eye: new T.SphereGeometry(0.0135, 12, 8), iris: new T.SphereGeometry(0.0078, 10, 6), brow: new T.BoxGeometry(0.036, 0.009, 0.012),
      nose: new T.SphereGeometry(0.019, 10, 8), lip: cap(0.0085, 0.028),
      cap: new T.SphereGeometry(0.107, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), hairBall: new T.SphereGeometry(0.03, 8, 6),
      twist: new T.CylinderGeometry(0.011, 0.008, 0.05, 5), loc: new T.CylinderGeometry(0.012, 0.01, 0.2, 5), band: new T.TorusGeometry(0.104, 0.013, 6, 24),
      row: new T.TorusGeometry(0.104, 0.006, 4, 16, Math.PI * 0.9),
      sleeve: new T.CylinderGeometry(0.066, 0.05, 0.4, 12, 1, true), wrist: new T.CylinderGeometry(0.039, 0.037, 0.05, 10),
      back: new T.PlaneGeometry(0.3, 0.3), front: new T.PlaneGeometry(0.28, 0.14),
    };
    Object.values(GEO).forEach((g) => { g.userData.keep = true; });
    return GEO;
  }
  // Text that fits: shrink the font until it is no wider than w.
  function fitText(c, text, x, y, w, px, stroke) {
    let s = px; c.font = 'bold ' + s + 'px Arial, sans-serif';
    while (c.measureText(text).width > w && s > 10) { s -= 2; c.font = 'bold ' + s + 'px Arial, sans-serif'; }
    if (stroke) c.strokeText(text, x, y);
    c.fillText(text, x, y);
  }
  // A player made of simple shapes, with a face, hair and the star's own height and build. Feet at y = 0, facing +z.
  function makePlayer(star, kit) {
    const g = geos(), look = star.look, wide = star.build;
    const mat = (c, r = 0.65) => new T.MeshStandardMaterial({ color: c, roughness: r });
    const skin = mat(look.skin, 0.55), jersey = mat(kit[0], 0.75), trim = mat(kit[1], 0.7), shoeM = mat(kit[2] === '#f4f4f4' ? kit[0] : kit[2], 0.45);
    const white = mat('#f6f6f6', 0.6), eyeW = mat('#ebe4dc', 0.35), hairM = mat(look.hc, 0.95), dark = mat('#24150e', 0.3), lipM = mat(new T.Color(look.skin).multiplyScalar(0.72), 0.5);
    const root = new T.Group(), body = new T.Group(); root.add(body); body.scale.setScalar(star.h / 2);
    const add = (parent, geo, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); parent.add(o); return o; };
    const pelvis = new T.Group(); pelvis.position.y = 1.0; body.add(pelvis);
    // Shorts: the waist here, a leg on each thigh (so they move with the legs).
    add(pelvis, g.waist, jersey, 0, -0.02, 0, wide, 1, 0.72 * wide);
    add(pelvis, g.waistBand, trim, 0, 0.075, 0, wide, 0.72 * wide, 1).rotation.x = Math.PI / 2;
    // Body
    const spine = new T.Group(); spine.position.y = 0.06; pelvis.add(spine);
    add(spine, g.torso, skin, 0, 0, 0, wide, 1, 0.62 * wide);
    add(spine, g.jersey, jersey, 0, 0, 0, wide, 1, 0.64 * wide);
    add(spine, g.trap, skin, 0, 0.555, -0.01, 1.35 * wide, 0.45, 0.62 * wide);
    add(spine, g.collar, trim, 0, 0.6, 0.035, wide, 1, 0.9).rotation.set(Math.PI / 2 + 0.35, 0, Math.PI);
    // Name and number on the back, city and number on the front.
    const numTex = canvasTex(256, 256, (c, w) => {
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = kit[1]; c.strokeStyle = kit[2] === kit[1] ? kit[0] : kit[2]; c.lineWidth = 10; c.lineJoin = 'round';
      fitText(c, star.last, w / 2, 40, 230, 34, false);
      fitText(c, star.num, w / 2, 150, 230, 150, true);
    });
    const frontTex = canvasTex(256, 128, (c, w) => {
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = kit[1];
      fitText(c, star.city.toUpperCase(), w / 2, 34, 240, 44, false);
      fitText(c, star.num, w / 2, 96, 200, 70, false);
    });
    const back = new T.Mesh(g.back, new T.MeshBasicMaterial({ map: numTex, transparent: true, depthWrite: false }));
    back.position.set(0, 0.3, -0.13 * wide); back.rotation.set(-0.05, Math.PI, 0); spine.add(back);
    const front = new T.Mesh(g.front, new T.MeshBasicMaterial({ map: frontTex, transparent: true, depthWrite: false }));
    front.position.set(0, 0.36, 0.137 * wide); front.rotation.x = -0.08; spine.add(front);
    // Neck and head: skull, jaw, ears, eyes, brows, nose, lips.
    add(spine, g.neck, skin, 0, 0.67, 0.005, wide, 1, wide);
    const head = new T.Group(); head.position.y = 0.8; spine.add(head);
    add(head, g.skull, skin, 0, 0.02, -0.005, 0.9, 1.06, 1.0);
    add(head, g.jaw, skin, 0, -0.05, 0.03, 1.0, 0.82, 0.95);
    for (const s of [-1, 1]) {
      add(head, g.ear, skin, s * 0.092, 0.005, -0.01, 0.45, 1, 0.8);
      add(head, g.eye, eyeW, s * 0.034, 0.021, 0.083, 1.35, 0.68, 0.75);
      add(head, g.iris, dark, s * 0.033, 0.021, 0.0915, 1, 1, 0.55);
      add(head, g.brow, hairM, s * (look.unibrow ? 0.026 : 0.035), 0.046, 0.09, look.unibrow ? 1.45 : 1, 1, 1).rotation.z = s * -0.12;
    }
    add(head, g.nose, skin, 0, -0.005, 0.098, 1.05, 1.2, 1.2);
    const beard = look.beard || 'none', full = beard === 'full' || beard === 'short';
    if (full) add(head, g.jaw, hairM, 0, -0.056, 0.032, 1.08 * (beard === 'full' ? 1.04 : 1), 0.88, 1.06 * (beard === 'full' ? 1.04 : 1));
    if (beard === 'stubble') add(head, g.jaw, new T.MeshStandardMaterial({ color: look.hc, roughness: 1, transparent: true, opacity: 0.4 }), 0, -0.052, 0.031, 1.04, 0.86, 1.0);
    if (beard === 'mustache' || full) add(head, g.lip, hairM, 0, -0.032, full ? 0.104 : 0.099, 1.25, 1.5, 1).rotation.z = Math.PI / 2;
    add(head, g.lip, lipM, 0, -0.05, full ? 0.11 : beard === 'stubble' ? 0.1 : 0.096).rotation.z = Math.PI / 2;
    // Hair
    const hair = look.hair;
    if (hair !== 'bald') {
      const cs = { buzz: [1.0, 0.92, 1.03], fade: [1.0, 1.0, 1.04], curly: [1.14, 1.25, 1.12], twists: [1.04, 1.08, 1.06], locs: [1.04, 1.05, 1.06], long: [1.06, 1.12, 1.1], swept: [1.02, 1.1, 1.08], messy: [1.06, 1.12, 1.1], cornrows: [1.0, 0.95, 1.03] }[hair] || [1, 1, 1];
      add(head, g.cap, hairM, 0, 0.035, -0.012, cs[0] * 0.88, cs[1], cs[2]).rotation.x = -0.25;
      if (hair === 'curly' || hair === 'messy') for (let i = 0; i < 26; i++) { const a = i * 2.4, t = (i % 7) / 7; add(head, g.hairBall, hairM, Math.cos(a) * 0.078 * (1 - t * 0.6), 0.1 + t * 0.045, Math.sin(a) * 0.08 * (1 - t * 0.6) - 0.01, 1, 0.8, 1); }
      if (hair === 'twists') for (let i = 0; i < 28; i++) {
        const a = i * 2.39996, rr = 0.085 * Math.sqrt((i + 1) / 28);
        add(head, g.twist, hairM, Math.cos(a) * rr * 0.9, 0.13 - rr * 0.35, Math.sin(a) * rr - 0.01).rotation.set(Math.sin(a) * rr * 6, 0, -Math.cos(a) * rr * 6);
      }
      if (hair === 'locs' || hair === 'long') for (let i = 0; i < 18; i++) {
        // Around the sides and the back, hanging down and out.
        const a = Math.PI * (-0.15 + 1.3 * i / 17);
        add(head, g.loc, hairM, Math.cos(a) * 0.095, -0.02 - (hair === 'long' ? 0.03 : 0), -Math.sin(a) * 0.1 - 0.01, 1, hair === 'long' ? 1.2 : 0.9, 1).rotation.set(Math.sin(a) * 0.25, 0, Math.cos(a) * 0.25);
      }
      if (hair === 'swept') add(head, g.hairBall, hairM, 0.02, 0.1, 0.06, 2.6, 1.0, 1.4).rotation.z = -0.3;
      if (hair === 'cornrows') for (let i = -3; i <= 3; i++) {
        const x = i * 0.022, s = Math.sqrt(1 - (x / 0.115) ** 2) + 0.02;
        add(head, g.row, hairM, x, 0.02, -0.01, 1, s * 1.06, s * 1.04).rotation.set(0, Math.PI / 2, 0);
      }
    }
    if (look.band) add(head, g.band, mat(look.band, 0.7), 0, 0.055, -0.008, 0.93, 1, 1.02).rotation.x = Math.PI / 2 + 0.2;
    // Arms: shoulder -> upper arm -> elbow -> forearm -> hand.
    const arm = (s) => {
      const shp = new T.Group(); shp.position.set(s * 0.255 * wide, 0.5, 0); spine.add(shp);
      add(shp, g.delt, skin, 0, -0.01, 0, wide, 1.05, wide);
      add(shp, g.upper, skin, 0, 0, 0, wide, 1, wide);
      const el = new T.Group(); el.position.y = -0.3; shp.add(el);
      add(el, g.fore, skin, 0, 0, 0, wide, 1, wide);
      add(el, g.hand, skin, 0, -0.335, 0.004, 0.85, 1.35, 0.62);
      if (look.sleeve === (s > 0 ? 'L' : 'R')) { add(shp, g.sleeve, trim, 0, -0.16, 0, wide * 1.02, 0.85, wide * 1.02); add(el, g.sleeve, trim, 0, -0.12, 0, wide * 0.86, 0.6, wide * 0.86); }
      else if ((s > 0) === (star.num.length % 2 === 0)) add(el, g.wrist, white, 0, -0.262, 0, wide, 1, wide);
      return [shp, el];
    };
    const [shL, elL] = arm(1), [shR, elR] = arm(-1);
    // Legs: hip -> thigh (in the shorts) -> knee -> shin -> shoe.
    const leg = (s) => {
      const hp = new T.Group(); hp.position.set(s * 0.105 * wide, -0.08, 0); pelvis.add(hp);
      add(hp, g.thigh, skin, 0, 0, 0, wide, 1, wide);
      add(hp, g.shortLeg, jersey, 0, -0.13, 0, wide, 1, wide);
      add(hp, g.stripe, trim, s * 0.103 * wide, -0.13, 0);
      const kn = new T.Group(); kn.position.y = -0.46; hp.add(kn);
      add(kn, g.shin, skin, 0, 0, 0, wide * 0.95, 1, wide * 0.95);
      add(kn, g.calf, skin, 0, -0.12, -0.02, wide, 1.8, wide);
      add(kn, g.sock, white, 0, -0.38, 0);
      add(kn, g.shoe, shoeM, 0, -0.45, 0.05, 1.05, 0.72, 1).rotation.x = Math.PI / 2;
      add(kn, g.sole, white, 0, -0.487, 0.05);
      return [hp, kn];
    };
    const [hipL, kneeL] = leg(1), [hipR, kneeR] = leg(-1);
    root.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = false; } });
    back.castShadow = front.castShadow = false;
    return { root, pelvis, spine, head, shL, shR, elL, elR, hipL, hipR, kneeL, kneeR, j: {}, step: 0 };
  }

  function setup() {
    try { G = { r: new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }) }; } catch (e) { failed = true; G = null; return; }
    const r = G.r, phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    r.setPixelRatio(1); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true; r.shadowMap.type = phone ? T.PCFShadowMap : T.PCFSoftShadowMap;
    G.v1 = new T.Vector3(); G.ft = 16; G.slow = 0; G.lastT = 0; G.models = []; G.rings = []; G.preview = null;
    const S = G.scene = new T.Scene();
    G.cam = new T.PerspectiveCamera(46, W / H, 0.1, 400);
    G.cam.position.set(0, 6, 16); G.cam.lookAt(0, 2, 3);
    const add = (m, cast = true, recv = true) => { m.castShadow = cast; m.receiveShadow = recv; S.add(m); return m; };
    const std = (c, r2 = 0.7, m = 0) => new T.MeshStandardMaterial({ color: c, roughness: r2, metalness: m });

    const sky = canvasTex(8, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#3d6fc4'); gr.addColorStop(0.45, '#7fa8de'); gr.addColorStop(0.72, '#f3c592'); gr.addColorStop(0.86, '#ff9e6b'); gr.addColorStop(1, '#f7b98a');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    S.background = sky;
    S.fog = new T.Fog('#f2b98f', 70, 260);
    S.add(new T.HemisphereLight('#cfe0ff', '#a26a4a', 0.95));
    const sun = G.sun = new T.DirectionalLight('#ffe2b8', 2.4);
    sun.position.set(-10, 16, 12); sun.target.position.set(0, 0, 4);
    const sc = sun.shadow.camera; sc.left = -11; sc.right = 11; sc.top = 11; sc.bottom = -11; sc.near = 1; sc.far = 50;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    S.add(sun, sun.target);
    // A soft light from the camera's side, so faces are never in the dark.
    const fill = new T.DirectionalLight('#fff1e0', 0.55); fill.position.set(2, 4, 16); S.add(fill);

    const roofTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#8b8f97'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 6000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2; for (let x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); g.beginPath(); g.moveTo(0, x); g.lineTo(w, x); g.stroke(); }
    });
    roofTex.wrapS = roofTex.wrapT = T.RepeatWrapping; roofTex.repeat.set(8, 8);
    const roof = add(new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshStandardMaterial({ map: roofTex, roughness: 0.95 })), false, true);
    roof.rotation.x = -Math.PI / 2; roof.position.set(0, -0.01, 4);

    const PX = 64;
    const cw = (SIDE_X * 2 + 1) * PX, chh = (TOP_Z - BASE_Z + 1) * PX;
    const courtTex = canvasTex(cw, chh, (g, w, h) => {
      const X = (x) => (x + SIDE_X + 0.5) * PX, Z = (z) => (z - BASE_Z + 0.5) * PX;
      g.fillStyle = '#c65a3a'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#2f68b5'; g.fillRect(X(-SIDE_X), Z(BASE_Z), SIDE_X * 2 * PX, (TOP_Z - BASE_Z) * PX);
      g.save(); g.beginPath(); g.moveTo(X(-CORNER_X), Z(BASE_Z)); g.lineTo(X(-CORNER_X), Z(CORNER_Z));
      g.arc(X(0), Z(0), ARC * PX, Math.PI - Math.atan2(CORNER_Z, CORNER_X), Math.atan2(CORNER_Z, CORNER_X), true);
      g.lineTo(X(CORNER_X), Z(BASE_Z)); g.closePath(); g.fillStyle = '#3d7ccc'; g.fill(); g.restore();
      g.fillStyle = '#e9773d'; g.fillRect(X(-KEY_W), Z(BASE_Z), KEY_W * 2 * PX, (FT_Z - BASE_Z) * PX);
      for (let i = 0; i < 26000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      g.save(); g.translate(X(0), Z(8.2)); g.globalAlpha = 0.28;
      g.fillStyle = '#ffd56b'; g.beginPath(); g.arc(0, 0, 0.9 * PX, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#2f68b5'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 0.9 * PX, 0, Math.PI * 2); g.moveTo(-0.9 * PX, 0); g.lineTo(0.9 * PX, 0); g.moveTo(0, -0.9 * PX); g.lineTo(0, 0.9 * PX); g.stroke();
      g.restore();
      g.strokeStyle = '#f7f4ec'; g.lineWidth = 0.05 * PX;
      g.strokeRect(X(-SIDE_X), Z(BASE_Z), SIDE_X * 2 * PX, (TOP_Z - BASE_Z) * PX);
      g.strokeRect(X(-KEY_W), Z(BASE_Z), KEY_W * 2 * PX, (FT_Z - BASE_Z) * PX);
      g.beginPath(); g.arc(X(0), Z(FT_Z), 1.8 * PX, 0, Math.PI); g.stroke();
      g.setLineDash([0.3 * PX, 0.25 * PX]); g.beginPath(); g.arc(X(0), Z(FT_Z), 1.8 * PX, Math.PI, Math.PI * 2); g.stroke(); g.setLineDash([]);
      g.beginPath(); g.arc(X(0), Z(0), 1.25 * PX, 0, Math.PI); g.stroke();
      g.beginPath(); g.moveTo(X(-CORNER_X), Z(BASE_Z)); g.lineTo(X(-CORNER_X), Z(CORNER_Z));
      g.arc(X(0), Z(0), ARC * PX, Math.PI - Math.atan2(CORNER_Z, CORNER_X), Math.atan2(CORNER_Z, CORNER_X), true);
      g.lineTo(X(CORNER_X), Z(BASE_Z)); g.stroke();
      g.save(); g.translate(X(0), Z(-1.05)); g.fillStyle = 'rgba(247,244,236,0.85)'; g.font = 'bold ' + Math.round(0.5 * PX) + 'px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('R O O F T O P', 0, 0); g.restore();
    });
    const court = add(new T.Mesh(new T.PlaneGeometry(SIDE_X * 2 + 1, TOP_Z - BASE_Z + 1), new T.MeshStandardMaterial({ map: courtTex, roughness: 0.82 })), false, true);
    court.rotation.x = -Math.PI / 2; court.position.set(0, 0, (BASE_Z + TOP_Z) / 2);

    const wallM = std('#b9a58c', 0.9);
    const wall = (x, z, w, d) => { const m = add(new T.Mesh(new T.BoxGeometry(w, 1.0, d), wallM)); m.position.set(x, 0.5, z); };
    wall(0, BASE_Z - 3.5, 30, 0.4); wall(-13, 6, 0.4, 19); wall(13, 6, 0.4, 19);
    const fenceTex = canvasTex(128, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(40,44,52,0.85)'; g.lineWidth = 2;
      for (let i = -w; i < w * 2; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke(); }
    });
    fenceTex.wrapS = fenceTex.wrapT = T.RepeatWrapping;
    const fence = (x, z, len, rotY) => {
      const t = fenceTex.clone(); t.needsUpdate = true; t.repeat.set(len / 0.8, 5);
      const m = new T.Mesh(new T.PlaneGeometry(len, 4), new T.MeshBasicMaterial({ map: t, transparent: true, side: T.DoubleSide, depthWrite: false, fog: true }));
      m.position.set(x, 2, z); m.rotation.y = rotY; S.add(m);
      const rail = add(new T.Mesh(new T.CylinderGeometry(0.035, 0.035, len, 6), std('#3a3f48', 0.4, 0.6))); rail.rotation.z = Math.PI / 2; rail.rotation.y = rotY; rail.position.set(x, 4, z);
      for (let i = 0; i <= len; i += 3) {
        const pz = Math.cos(rotY) * (i - len / 2), px = Math.sin(rotY) * (i - len / 2);
        const post = add(new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 4, 6), std('#3a3f48', 0.4, 0.6))); post.position.set(x + pz, 2, z - px);
      }
    };
    fence(0, BASE_Z - 3.0, 22, 0);
    fence(-10.5, 5, 16, Math.PI / 2); fence(10.5, 5, 16, Math.PI / 2);
    const bench = (x, z) => {
      const seat = add(new T.Mesh(new T.BoxGeometry(2.2, 0.08, 0.45), std('#d98b3a', 0.7))); seat.position.set(x, 0.45, z); seat.rotation.y = Math.PI / 2;
      for (const s of [-0.9, 0.9]) { const l = add(new T.Mesh(new T.BoxGeometry(0.06, 0.45, 0.4), std('#2b2f38', 0.5, 0.5))); l.position.set(x, 0.22, z + s); }
    };
    bench(-9.2, 3); bench(9.2, 6.5);
    const cooler = add(new T.Mesh(new T.BoxGeometry(0.6, 0.45, 0.4), std('#e24b3b', 0.5))); cooler.position.set(-9.2, 0.23, 5.2);
    const tower = new T.Group(); tower.position.set(-13, 0, -9); S.add(tower);
    const tank = new T.Mesh(new T.CylinderGeometry(2.2, 2.2, 4, 16), std('#7a5236', 0.9)); tank.position.y = 7; tower.add(tank);
    const capT = new T.Mesh(new T.ConeGeometry(2.4, 1.4, 16), std('#5a3c28', 0.9)); capT.position.y = 9.7; tower.add(capT);
    for (const [lx, lz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) { const lg = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 5, 6), std('#3a3f48', 0.6, 0.4)); lg.position.set(lx, 2.5, lz); tower.add(lg); }
    tower.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    for (const [x, z] of [[-9.5, BASE_Z - 2.5], [9.5, BASE_Z - 2.5]]) {
      const pole = add(new T.Mesh(new T.CylinderGeometry(0.08, 0.1, 9, 8), std('#3a3f48', 0.5, 0.5))); pole.position.set(x, 4.5, z);
      const lamp = add(new T.Mesh(new T.BoxGeometry(1.2, 0.6, 0.3), std('#2a2d33', 0.5, 0.4))); lamp.position.set(x * 0.95, 9, z + 0.2); lamp.rotation.x = 0.4;
      const glow = new T.Mesh(new T.PlaneGeometry(1.0, 0.45), new T.MeshBasicMaterial({ color: '#fff6d8' })); glow.position.set(x * 0.95, 8.95, z + 0.37); glow.rotation.x = 0.4; S.add(glow);
    }
    const winTex = (base, lit) => canvasTex(64, 128, (g, w, h) => {
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      for (let y = 6; y < h - 4; y += 10) for (let x = 4; x < w - 4; x += 10) {
        g.fillStyle = Math.random() < lit ? (Math.random() < 0.5 ? '#ffd998' : '#ffe9c2') : 'rgba(20,28,45,0.55)';
        g.fillRect(x, y, 6, 6);
      }
    });
    const bmats = ['#a9b6cc', '#c9b3a2', '#93a6c0', '#d8c7b8', '#b7a3b3', '#9fb2c8'].map((c, i) => {
      const t = winTex(c, 0.18 + (i % 3) * 0.06); t.wrapS = t.wrapT = T.RepeatWrapping; return new T.MeshStandardMaterial({ map: t, roughness: 0.85 });
    });
    const rnd = Arcade.seeded(7);
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * Math.PI * 2 + rnd() * 0.05, dist = 45 + rnd() * 75;
      const x = Math.sin(a) * dist, z = 4 - Math.cos(a) * dist;
      if (z > 20 && Math.abs(x) < 25) continue;
      const w = 7 + rnd() * 12, d = 7 + rnd() * 12, hgt = 6 + rnd() * (dist > 75 ? 55 : 26) - (z > 0 ? 12 : 0);
      if (hgt < 4) continue;
      const m = bmats[Math.floor(rnd() * bmats.length)].clone();
      m.map = m.map.clone(); m.map.needsUpdate = true; m.map.repeat.set(Math.max(1, Math.round(w / 6)), Math.max(1, Math.round(hgt / 12)));
      const b = new T.Mesh(new T.BoxGeometry(w, hgt, d), m); b.position.set(x, hgt / 2 - 6, z); b.rotation.y = rnd() * 0.3; S.add(b);
      if (rnd() < 0.3) { const ant = new T.Mesh(new T.CylinderGeometry(0.15, 0.15, 6, 5), std('#444a55', 0.6)); ant.position.set(x, hgt - 3, z); S.add(ant); }
    }
    const pole = add(new T.Mesh(new T.BoxGeometry(0.22, 3.9, 0.22), std('#25324a', 0.5, 0.4))); pole.position.set(0, 1.95, BASE_Z - 0.9);
    const pad = add(new T.Mesh(new T.BoxGeometry(0.36, 1.8, 0.36), std('#e9773d', 0.8))); pad.position.set(0, 0.9, BASE_Z - 0.9);
    const armM = add(new T.Mesh(new T.BoxGeometry(0.14, 0.14, Math.abs(BOARD_Z - (BASE_Z - 0.9)) + 0.1), std('#25324a', 0.5, 0.4))); armM.position.set(0, 3.5, (BOARD_Z + BASE_Z - 0.9) / 2 - 0.05);
    const glass = new T.Mesh(new T.BoxGeometry(BOARD_W, BOARD_Y1 - BOARD_Y0, 0.03), new T.MeshStandardMaterial({ color: '#dff3ff', transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.1, depthWrite: false }));
    glass.position.set(0, (BOARD_Y0 + BOARD_Y1) / 2, BOARD_Z - 0.015); S.add(glass);
    const frameM = std('#f5f5f5', 0.5);
    const bar = (w, h, x, y) => { const m = add(new T.Mesh(new T.BoxGeometry(w, h, 0.05), frameM)); m.position.set(x, y, BOARD_Z - 0.02); };
    bar(BOARD_W, 0.05, 0, BOARD_Y1); bar(BOARD_W, 0.05, 0, BOARD_Y0); bar(0.05, BOARD_Y1 - BOARD_Y0, -BOARD_W / 2, (BOARD_Y0 + BOARD_Y1) / 2); bar(0.05, BOARD_Y1 - BOARD_Y0, BOARD_W / 2, (BOARD_Y0 + BOARD_Y1) / 2);
    const sq = (w, h, x, y) => { const m = new T.Mesh(new T.BoxGeometry(w, h, 0.01), new T.MeshBasicMaterial({ color: '#ffffff' })); m.position.set(x, y, BOARD_Z + 0.002); S.add(m); };
    sq(0.59, 0.04, 0, 3.05 + 0.15); sq(0.59, 0.04, 0, 3.05 + 0.15 + 0.45); sq(0.04, 0.45, -0.275, 3.05 + 0.375); sq(0.04, 0.45, 0.275, 3.05 + 0.375);
    G.rimGroup = new T.Group(); G.rimGroup.position.set(0, RIM_Y, BOARD_Z); S.add(G.rimGroup);
    const rim = new T.Mesh(new T.TorusGeometry(RIM_R, RIM_T, 8, 32), std('#f0591f', 0.4, 0.5)); rim.rotation.x = Math.PI / 2; rim.position.z = -BOARD_Z; rim.castShadow = true; G.rimGroup.add(rim);
    const brk = new T.Mesh(new T.BoxGeometry(0.12, 0.03, 0.16), std('#f0591f', 0.4, 0.5)); brk.position.set(0, -0.01, 0.08); G.rimGroup.add(brk);
    const netPts = [], N = 12, top = RIM_R, bot = RIM_R * 0.62, NH = 0.42;
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, am = (a0 + a1) / 2;
      const p = (r2, a, y) => new T.Vector3(Math.cos(a) * r2, y, Math.sin(a) * r2);
      netPts.push(p(top, a0, 0), p((top + bot) / 2 + 0.02, am, -NH / 2), p((top + bot) / 2 + 0.02, am, -NH / 2), p(bot, a0 + Math.PI / N * 2, -NH));
      netPts.push(p(top, a1, 0), p((top + bot) / 2 + 0.02, am, -NH / 2));
      netPts.push(p(bot, a0, -NH), p(bot, a1, -NH));
    }
    const net = new T.LineSegments(new T.BufferGeometry().setFromPoints(netPts), new T.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }));
    G.net = new T.Group(); G.net.add(net); G.net.position.set(0, -0.005, -BOARD_Z); G.rimGroup.add(G.net);
    const ballTex = canvasTex(256, 128, (g, w, h) => {
      g.fillStyle = '#e8702a'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2500; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,200,150,0.08)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      g.strokeStyle = '#1b1310'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
      g.beginPath(); g.moveTo(w / 4, 0); g.lineTo(w / 4, h); g.moveTo(w * 3 / 4, 0); g.lineTo(w * 3 / 4, h); g.stroke();
      g.beginPath(); for (let x = 0; x <= w; x += 2) { const y = h / 2 + Math.sin(x / w * Math.PI * 2) * h * 0.36; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    });
    G.ball = add(new T.Mesh(new T.SphereGeometry(BR, 24, 16), new T.MeshStandardMaterial({ map: ballTex, roughness: 0.65 })), true, false);
    G.bshadow = new T.Mesh(new T.CircleGeometry(BR * 1.1, 16), new T.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.4, depthWrite: false }));
    G.bshadow.rotation.x = -Math.PI / 2; S.add(G.bshadow);
    setQuality(phone ? 1 : 2);
  }

  game._t = { stepBall, trial, launch, planShot, makeChance, isTwo, LEVELS, STARS, ORDER };
  Object.defineProperty(game, '_G', { get: () => G });
  if (typeof location !== 'undefined' && /[?&]hoopstest\b/.test(location.search)) window.HOOPS = game;
  Arcade.register('hoops', game);
})();
