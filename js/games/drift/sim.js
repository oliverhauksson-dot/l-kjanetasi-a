/* Ultimate Drift: the simulation, with no drawing (js/games/drift.js loads it). Cars and their tuning, the driving
   physics, collisions, the maps' shapes, the drift scoring and the computer drivers. Everything is in metres, seconds
   and radians. The ground is x (east) and y (south), like a map on the screen; heights are separate.
   It runs the same in a browser and in Node (for test drivers), so it never touches the page. */
(() => {
  const UD = (typeof window !== 'undefined' ? window : globalThis).UD = (typeof window !== 'undefined' ? window : globalThis).UD || {};
  const TAU = Math.PI * 2, G = 9.81;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const wrap = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
  const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
  function seeded(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  UD.util = { TAU, G, clamp, lerp, wrap, smooth, seeded };

  /* ---------- Cars ----------
     All made-up cars, each shaped like a kind of car people drift (shape: the 3D body in gfx.js).
     mass kg, hp at the wheels, redline/idle rpm, eng: engine sound (i4, i6, v6, v8, rot), boost: stock turbo (0 = none),
     gears and final drive, front: share of the weight on the front wheels, wb: wheelbase, L/Wd/H: size in metres,
     lock: most steering in radians, grip: tyre grip. price: credits to buy (0 = yours from the start). */
  UD.CARS = [
    { id: 'hachi', name: 'HACHI 86', shape: 'hachi', price: 0, about: 'Light 80s coupe. Not much power, perfect balance.', paint: '#f1f1ee', eng: 'i4',
      mass: 940, hp: 135, redline: 7800, idle: 950, boost: 0, gears: [3.59, 2.06, 1.38, 1.0, 0.86], final: 4.3, front: 0.53, wb: 2.4, L: 4.2, Wd: 1.64, H: 1.33, lock: 0.95, grip: 1.0 },
    { id: 'kaizen', name: 'KAIZEN S', shape: 'kaizen', price: 0, about: 'The classic turbo drift coupe. Easy to slide.', paint: '#d8213a', eng: 'i4',
      mass: 1150, hp: 205, redline: 7200, idle: 900, boost: 0.35, gears: [3.32, 1.9, 1.31, 1.0, 0.8], final: 4.1, front: 0.54, wb: 2.47, L: 4.5, Wd: 1.69, H: 1.29, lock: 0.98, grip: 1.0 },
    { id: 'rocket', name: 'ROCKET 180', shape: 'rocket', price: 9000, about: 'Fastback with pop-up lights and a bigger turbo.', paint: '#1d1f2a', eng: 'i4',
      mass: 1190, hp: 240, redline: 7300, idle: 900, boost: 0.45, gears: [3.32, 1.9, 1.31, 1.0, 0.8], final: 4.1, front: 0.54, wb: 2.47, L: 4.54, Wd: 1.69, H: 1.29, lock: 1.0, grip: 1.0 },
    { id: 'tourer', name: 'TOURER V', shape: 'tourer', price: 16000, about: 'Four-door turbo sedan. Heavy, smooth, long angles.', paint: '#e9e7e1', eng: 'i6',
      mass: 1440, hp: 300, redline: 7000, idle: 750, boost: 0.5, gears: [3.55, 2.06, 1.4, 1.0, 0.78], final: 3.9, front: 0.55, wb: 2.73, L: 4.8, Wd: 1.76, H: 1.4, lock: 1.0, grip: 1.02 },
    { id: 'spirit', name: 'SPIRIT 7', shape: 'spirit', price: 24000, about: 'Curvy rotary coupe. Screams to 9,000 rpm.', paint: '#f2c230', eng: 'rot',
      mass: 1260, hp: 275, redline: 9000, idle: 1000, boost: 0.45, gears: [3.48, 2.02, 1.39, 1.0, 0.72], final: 4.3, front: 0.5, wb: 2.43, L: 4.3, Wd: 1.76, H: 1.23, lock: 1.0, grip: 1.03 },
    { id: 'zetta', name: 'ZETTA 35', shape: 'zetta', price: 31000, about: 'Short and wide V6 coupe. Grippy and stable.', paint: '#e45a1c', eng: 'v6',
      mass: 1440, hp: 310, redline: 7000, idle: 750, boost: 0, gears: [3.79, 2.32, 1.62, 1.27, 1.0, 0.79], final: 3.6, front: 0.53, wb: 2.65, L: 4.32, Wd: 1.82, H: 1.32, lock: 0.95, grip: 1.06 },
    { id: 'supremo', name: 'SUPREMO', shape: 'supremo', price: 43000, about: 'Long-nose turbo legend. Huge power high up.', paint: '#ff7a1a', eng: 'i6',
      mass: 1500, hp: 350, redline: 7200, idle: 800, boost: 0.6, gears: [3.83, 2.36, 1.69, 1.31, 1.0, 0.79], final: 3.3, front: 0.53, wb: 2.55, L: 4.52, Wd: 1.81, H: 1.27, lock: 1.0, grip: 1.04 },
    { id: 'raiden', name: 'RAIDEN 34', shape: 'raiden', price: 56000, about: 'Boxy turbo coupe, rear-drive built. Big wing.', paint: '#2a54c8', eng: 'i6',
      mass: 1500, hp: 380, redline: 7500, idle: 800, boost: 0.6, gears: [3.21, 1.93, 1.3, 1.0, 0.75], final: 4.1, front: 0.55, wb: 2.67, L: 4.6, Wd: 1.79, H: 1.36, lock: 1.02, grip: 1.04 },
    { id: 'stallion', name: 'STALLION GT', shape: 'stallion', price: 72000, about: 'American V8 muscle. Smoke everywhere.', paint: '#151619', eng: 'v8',
      mass: 1660, hp: 460, redline: 7000, idle: 700, boost: 0, gears: [3.66, 2.43, 1.69, 1.32, 1.0, 0.65], final: 3.55, front: 0.54, wb: 2.72, L: 4.8, Wd: 1.92, H: 1.38, lock: 0.98, grip: 1.05 },
    { id: 'oni', name: 'ONI PRO', shape: 'oni', price: 120000, about: 'Pro drift widebody. 720 hp, huge lock, huge wing.', paint: '#ff2a4a', eng: 'i6',
      mass: 1250, hp: 720, redline: 8200, idle: 1100, boost: 0.8, gears: [2.66, 1.78, 1.3, 1.0, 0.84], final: 4.1, front: 0.52, wb: 2.52, L: 4.45, Wd: 1.9, H: 1.25, lock: 1.15, grip: 1.12 },
  ];
  UD.carById = (id) => UD.CARS.find((c) => c.id === id) || UD.CARS[0];

  /* ---------- Parts and tuning ----------
     Each part has levels; level 0 is what the car comes with. price: credits for each level. */
  UD.PARTS = {
    engine: { name: 'ENGINE', levels: ['STOCK', 'STAGE 1', 'STAGE 2', 'STAGE 3'], price: [0, 3000, 6500, 11000], hp: [1, 1.12, 1.26, 1.42], about: 'More power everywhere in the rev range.' },
    turbo: { name: 'TURBO', levels: ['STOCK', 'STREET', 'SPORT', 'RACE'], price: [0, 2500, 5500, 9500], boost: [0, 0.18, 0.32, 0.5], about: 'More boost: big pull high up, with a whistle and a blow-off valve.' },
    tyres: { name: 'TYRES', levels: ['STREET', 'SPORT', 'DRIFT', 'SEMI-SLICK'], price: [0, 900, 1400, 2600], front: [1, 1.08, 1.08, 1.2], rear: [1, 1.06, 0.95, 1.15], smoke: [1, 1, 1.5, 0.8],
      about: 'Drift tyres let go easily and smoke a lot. Semi-slicks grip the most.' },
    suspension: { name: 'SUSPENSION', levels: ['STOCK', 'STREET', 'COILOVERS', 'PRO'], price: [0, 1200, 2600, 4800], drop: [0, 0.03, 0.06, 0.08], quick: [0.07, 0.055, 0.04, 0.03], roll: [1, 0.8, 0.6, 0.45],
      about: 'Lower and stiffer: the car reacts faster and leans less.' },
  };
  // Tuning: free settings with three steps each.
  UD.TUNE = {
    lock: { name: 'STEERING LOCK', steps: ['45°', '55°', '65°'], val: [0.79, 0.96, 1.13], about: 'More lock holds bigger angles without spinning.' },
    gearing: { name: 'GEARING', steps: ['SHORT', 'NORMAL', 'LONG'], val: [1.15, 1, 0.87], about: 'Short gears pull harder; long gears go faster.' },
    rear: { name: 'REAR GRIP', steps: ['LOOSE', 'NORMAL', 'TIGHT'], val: [0.93, 1, 1.07], about: 'Loose rear slides more; tight rear is steadier.' },
    height: { name: 'RIDE HEIGHT', steps: ['SLAMMED', 'NORMAL', 'HIGH'], val: [-0.05, 0, 0.05], about: 'How low the car sits. Slammed looks the best.' },
  };
  UD.PAINTS = ['#f1f1ee', '#16171c', '#d8213a', '#ff7a1a', '#f2c230', '#9fd630', '#1fbf8f', '#27b6e8', '#2a54c8', '#7b3fe0', '#ff4fa3', '#8a8f99', '#6b4a2e', '#0f3d2e'];
  UD.FINISH = ['GLOSS', 'METALLIC', 'MATTE', 'PEARL'];
  UD.RIMS = [
    { name: 'FIVE SPOKE', price: 0 }, { name: 'MESH', price: 900 }, { name: 'SIX SPOKE', price: 1200 }, { name: 'DEEP DISH', price: 1800 }, { name: 'TURBOFAN', price: 2200 },
  ];
  UD.RIM_COLORS = ['#c9ced6', '#1b1c20', '#d4a531', '#f4f4f4', '#8a5a2b', '#d8213a'];
  // A car's look and parts as saved: what the player picked.
  UD.defaultSetup = (car) => ({ paint: car.paint, finish: 0, rim: 0, rimColor: 0, engine: 0, turbo: 0, tyres: 0, suspension: 0, lock: 1, gearing: 1, rear: 1, height: 1, owned: { engine: 0, turbo: 0, tyres: 0, suspension: 0, rims: [0] } });

  // The numbers the physics uses: the car with its parts and tuning.
  UD.specOf = (car, set) => {
    set = set || UD.defaultSetup(car);
    const P = UD.PARTS, T = UD.TUNE;
    const hp = car.hp * P.engine.hp[set.engine];
    const boostMax = car.boost + P.turbo.boost[set.turbo];
    const redline = car.redline, idle = car.idle;
    // Peak torque so the power is hp at about 85% of the redline (the torque curve is in torqueAt).
    const tpk = hp * 745.7 / (0.8 * (1 + boostMax * 0.55) * redline * TAU / 60);
    return {
      car, id: car.id, name: car.name, mass: car.mass, hp, redline, idle, tpk, boostMax, spool: idle + (redline - idle) * 0.38,
      gears: car.gears, final: car.final * T.gearing.val[set.gearing], front: car.front, wb: car.wb, L: car.L, Wd: car.Wd, H: car.H,
      cgH: 0.5 + T.height.val[set.height] - P.suspension.drop[set.suspension],
      lock: T.lock.val[set.lock] * (car.lock / 0.96),
      muF: car.grip * P.tyres.front[set.tyres], muR: car.grip * P.tyres.rear[set.tyres] * T.rear.val[set.rear], smoke: P.tyres.smoke[set.tyres],
      quick: P.suspension.quick[set.suspension], roll: P.suspension.roll[set.suspension], wheelR: 0.31, eng: car.eng,
      brakeT: car.mass * 10.5, cda: 0.36,
    };
  };
  const torqueAt = (s, rpm) => { const x = clamp(rpm / s.redline, 0.05, 1.08); return s.tpk * Math.max(0.3, 0.55 + 1.35 * x - 1.05 * x * x); };
  UD.torqueAt = torqueAt;

  /* ---------- Driving physics ----------
     A two-axle car. Each axle's tyres push sideways by how much they slip sideways (slip angle), up to their grip times
     the weight on them; weight moves forward under braking and back under power. The back wheels are driven: if the
     engine pushes harder than they can grip, they spin, and a spinning tyre has less sideways grip left (the friction
     circle), so the back steps out. That is a power-over drift. The handbrake locks the back wheels the same way.
     Assists (settings): the front wheels turn toward where the car is going during a slide (counter-steer), and on HIGH a
     spin is caught before it happens. */
  UD.newCar = (spec, x, y, h) => ({
    spec, x, y, h, vx: 0, vy: 0, r: 0, z: 0, steer: 0, omega: 0, gear: 1, rpm: spec.idle, boost: 0, shiftT: 0,
    throttle: 0, brake: 0, hand: false, fyF: 0, fyR: 0, ax: 0, ay: 0, beta: 0, speed: 0, u: 0, v: 0, slipR: 0, slipF: 0, frontSpin: 0,
    pitch: 0, roll: 0, upT: 0, prevAb: 0, drifting: false, gx: 0, gy: 0, onRoad: true, surface: 'asphalt', limiter: false, hit: 0, scrape: 0, events: [], lastThrottle: 0, popT: 0, wheelF: 0, wheelR: 0, air: 0,
  });
  const lat = (al) => Math.sin(1.32 * Math.atan(20 * al)); // Sideways grip by slip angle: peak about 7 degrees, then a gentle drop.
  const lon = (k) => Math.sin(1.45 * Math.atan(11 * k)); // Grip along the tyre by wheel slip.
  const ground = { h: 0, gx: 0, gy: 0, mu: 1, drag: 0, road: true, surface: 'asphalt' };

  // inp: steer -1..1, throttle 0..1, brake 0..1, hand, up/down (gear change pressed), assist 0..2, auto (gearbox), wet (0..1).
  UD.stepCar = (c, inp, map, dt) => {
    const s = c.spec, m = s.mass, wb = s.wb, b = wb * s.front, a = wb - b, R = s.wheelR, Iz = m * wb * wb * 0.27;
    const fx = Math.cos(c.h), fy = Math.sin(c.h), rx = -fy, ry = fx;
    let u = c.vx * fx + c.vy * fy, v = c.vx * rx + c.vy * ry;
    const sp = Math.hypot(u, v);
    c.events.length = 0;
    // The ground under the car: height, slope, grip.
    if (map) map.ground(c.x, c.y, ground); else { ground.h = 0; ground.gx = 0; ground.gy = 0; ground.mu = 1; ground.drag = 0; ground.road = true; ground.surface = 'asphalt'; }
    c.z = ground.h; c.gx = ground.gx; c.gy = ground.gy; c.onRoad = ground.road; c.surface = ground.surface;
    const wetMu = 1 - 0.16 * (inp.wet || 0);
    const muF = s.muF * ground.mu * wetMu, muR = s.muR * ground.mu * wetMu;

    // Gearbox. Auto: up near the redline, down when the revs drop; S/brake at a standstill means reverse.
    const n = s.gears.length, assist = inp.assist ?? 1;
    let throttle = clamp(inp.throttle, 0, 1), brake = clamp(inp.brake, 0, 1);
    if (c.shiftT > 0) c.shiftT -= dt;
    if (inp.auto) {
      if (c.gear === -1) { // Reversing: S drives backwards, W brakes then goes forward again.
        if (throttle > 0.1) { if (u < -0.5) { brake = Math.max(brake, throttle); throttle = 0; } else c.gear = 1; }
        else if (brake > 0.1) { throttle = brake; brake = 0; }
      } else if (brake > 0.1 && throttle < 0.1 && u < 0.6 && sp < 1.2) { c.gear = -1; throttle = brake; brake = 0; }
      if (c.upT > 0) c.upT -= dt;
      if (c.gear >= 1 && c.shiftT <= 0 && !inp.hand) {
        // Up near the redline; down by road speed (not wheel speed, so a slide with spinning wheels keeps its gear).
        const road = (g) => sp / R * s.gears[g - 1] * s.final * 60 / TAU;
        const sliding = Math.abs(c.beta) > 0.15;
        if (c.gear < n && c.rpm > s.redline * 0.94 && throttle > 0.3 && road(c.gear + 1) > s.redline * (sliding ? 0.45 : 0.5)) { c.gear++; c.shiftT = 0.16; c.upT = 1.2; c.events.push('shift'); }
        else if (c.gear > 1 && c.upT <= 0 && road(c.gear - 1) < s.redline * 0.7 && road(c.gear) < s.redline * (sliding ? 0.22 : throttle > 0.5 ? 0.42 : 0.32)) { c.gear--; c.shiftT = 0.12; c.events.push('shift'); }
      }
    } else {
      if (inp.up && c.gear < n) { c.gear++; c.shiftT = 0.12; c.events.push('shift'); }
      if (inp.down && c.gear > -1) { if (c.gear !== 0 || u < 1.5) { c.gear--; c.shiftT = 0.12; c.events.push('shift'); } }
    }
    const gr = c.gear === -1 ? -3.4 * s.final : c.gear === 0 ? 0 : s.gears[c.gear - 1] * s.final;
    const clutch = gr !== 0 && !inp.hand && c.shiftT <= 0;

    // Engine and turbo.
    const wheelRpm = Math.abs(c.omega * gr) * 60 / TAU;
    if (clutch) c.rpm = Math.max(s.idle, wheelRpm);
    else c.rpm += ((s.idle + throttle * (s.redline * 1.02 - s.idle)) - c.rpm) * Math.min(1, dt * (throttle > 0.1 ? 7 : 3));
    c.limiter = c.rpm >= s.redline;
    const tgtBoost = s.boostMax > 0 ? s.boostMax * throttle * smooth(s.spool * 0.8, s.spool * 1.35, c.rpm) : 0;
    c.boost += (tgtBoost - c.boost) * Math.min(1, dt * (tgtBoost > c.boost ? 2.2 : 7));
    if (c.lastThrottle > 0.6 && throttle < 0.2 && c.boost > 0.25 && s.boostMax > 0) c.events.push('bov');
    if (throttle < 0.1 && c.rpm > s.redline * 0.62 && clutch) { c.popT -= dt; if (c.popT <= 0) { c.popT = 0.05 + Math.random() * 0.25; if (Math.random() < 0.55) c.events.push('pop'); } }
    c.lastThrottle = throttle; c.throttle = throttle; c.brake = brake; c.hand = !!inp.hand;
    // Launch help (assist on): going straight, the throttle eases off when the back wheels spin a lot, so the car pulls away
    // instead of just smoking. Turned in or sliding, the player gets all the power for drifting.
    if (assist >= 1 && Math.abs(inp.steer) < 0.25 && Math.abs(c.beta) < 0.12 && c.gear >= 1) {
      const spin = (c.omega * R - u) / Math.max(Math.abs(u), 3);
      if (spin > 0.18) throttle *= clamp(1 - (spin - 0.18) * 3, 0.25, 1);
    }
    let te = c.limiter ? 0 : torqueAt(s, c.rpm) * (1 + c.boost) * throttle;
    if (throttle < 0.05) te = -s.tpk * 0.12 * (c.rpm / s.redline); // Engine braking.

    // Steering: the player's wheel plus the counter-steer assist, less lock at speed while gripping.
    const beta = sp > 1.5 ? Math.atan2(v, Math.abs(u)) : 0;
    c.beta = beta;
    // While gripping, full steering asks for about what the front tyres can hold at this speed (so a turn at speed is a
    // turn, not a spin); in a slide the full lock is there for catching and holding the angle.
    const gripLock = Math.min(s.lock, wb * s.muF * G / Math.max(sp * sp, 1) + 0.08);
    const slideK = smooth(0.06, 0.3, Math.abs(beta));
    // Counter-steer assist: in a slide the front wheels line up with the way the front of the car is travelling, and the
    // player's steering moves them a little either side of that. With assists OFF the player does all of it.
    const frontVel = sp > 1.5 ? Math.atan2(v + a * c.r, Math.abs(u)) * Math.sign(u || 1) : 0;
    const reach = lerp(gripLock, assist === 0 ? s.lock : 0.34 * s.lock / 0.98, slideK);
    const target = clamp((assist === 0 ? 0 : frontVel * slideK) + inp.steer * reach, -s.lock, s.lock);
    const rate = (Math.abs(target) < Math.abs(c.steer) ? 7 : 4.5) * (1 + slideK);
    c.steer += clamp(target - c.steer, -rate * dt, rate * dt);

    // Weight on each axle.
    let Nf = m * G * b / wb - m * c.ax * s.cgH / wb, Nr = m * G * a / wb + m * c.ax * s.cgH / wb;
    Nf = Math.max(Nf, 0.15 * m * G); Nr = Math.max(Nr, 0.15 * m * G);
    const wf = Math.max(Math.abs(u), 2.5), dir = u >= 0 ? 1 : -1;
    const af = Math.atan2(v + a * c.r, wf) - c.steer * dir, ar = Math.atan2(v - b * c.r, wf);
    const fade = clamp(sp / 2.5, 0, 1); // Sideways forces fade out near a standstill (no turning on the spot).
    let FyF = -muF * Nf * lat(af) * fade;

    // Back wheels: one combined grip for both directions (the friction circle). The force points against the way the
    // tyre's contact patch slides over the road: a wheel spinning hard or locked by the handbrake has most of its grip
    // used up along the car, so it has little left sideways and the back steps out.
    const capR = muR * Nr * fade + muR * Nr * 0.15 * (1 - fade);
    const vyr = v - b * c.r;
    let FxR = 0, FyR = 0;
    const rearForce = (om) => {
      const den = Math.max(Math.abs(u), 4), sx = (om * R - u) / den, sy = -vyr / den, sg = Math.hypot(sx, sy);
      if (sg < 1e-6) { FxR = 0; FyR = 0; return; }
      const f = capR * Math.sin(1.4 * Math.atan(22 * sg)) / sg;
      FxR = f * sx; FyR = f * sy;
    };
    if (inp.hand) {
      c.omega = 0; rearForce(0); FxR *= 0.88; FyR *= 0.88; // Locked tyres slide a little more easily.
    } else {
      const Iw = 2.2 + (clutch ? 0.13 * gr * gr : 0), tw = clutch ? te * gr * 0.86 : 0;
      const tb = brake * s.brakeT * 0.32 * R; // A third of the braking on the back.
      const N = 8;
      for (let k = 0; k < N; k++) {
        rearForce(c.omega);
        let dw = (tw - FxR * R) / Iw * dt / N;
        if (tb > 0) { const db = tb / Iw * dt / N * Math.sign(c.omega); if (Math.abs(db) >= Math.abs(c.omega + dw)) { c.omega = 0; dw = 0; } else dw -= db; }
        c.omega += dw;
      }
      if (!clutch) c.omega += ((u / R) - c.omega) * Math.min(1, dt * 6); // Rolling freely.
      rearForce(c.omega);
    }
    // Front wheels: brakes and steering.
    let FxF = -dir * Math.min(brake * s.brakeT * 0.68 * (Math.abs(u) > 0.3 ? 1 : Math.abs(u) / 0.3), muF * Nf * 0.95);
    { const tot = Math.hypot(FxF, FyF), cap = muF * Nf; if (tot > cap) { FxF *= cap / tot; FyF *= cap / tot; } }
    // Tyres take a moment to build sideways force (softer suspension: longer).
    const k1 = Math.min(1, dt / s.quick);
    c.fyF += (FyF - c.fyF) * k1; c.fyR += (FyR - c.fyR) * k1;
    // Air, rolling, the ground (grass drags) and the slope.
    const drag = -s.cda * u * Math.abs(u) - (Math.abs(u) > 0.2 ? Math.sign(u) * (0.012 + ground.drag) * m * G : u * m * 0.5);
    const sx = -m * G * (ground.gx * fx + ground.gy * fy), sy = -m * G * (ground.gx * rx + ground.gy * ry);
    const cd = Math.cos(c.steer), sd = Math.sin(c.steer);
    const Fx = FxR + FxF * cd - c.fyF * sd + drag + sx;
    const Fy = c.fyR + c.fyF * cd + FxF * sd + sy - (1 - fade) * v * m * 2;
    let Mz = a * (c.fyF * cd + FxF * sd) - b * c.fyR;
    c.vx += (Fx * fx + Fy * rx) / m * dt; c.vy += (Fx * fy + Fy * ry) / m * dt;
    c.r += Mz / Iz * dt;
    // Near a standstill the car turns like it rolls (no sliding).
    if (sp < 4) { const kin = u * Math.tan(c.steer) / wb; c.r += (kin - c.r) * (1 - sp / 4) * Math.min(1, dt * 12); }
    // Drift assist (NORMAL and HIGH): during a slide it steadies the car around the angle the player asks for. Steering
    // into the turn asks for more angle, steering out asks for less, and lifting off the throttle straightens the car.
    // It works by nudging how fast the car rotates, so the tyres, weight and power still do the rest.
    const ab = Math.abs(beta), dAb = (ab - c.prevAb) / dt; c.prevAb = ab;
    if (!c.drifting && ab > 0.2 && sp > 6) c.drifting = true;
    else if (c.drifting && (ab < 0.07 || sp < 4)) c.drifting = false;
    if (assist > 0 && c.drifting) {
      const dirn = -Math.sign(beta), sIn = inp.steer * dirn;
      const tgt = clamp(0.36 + 0.34 * sIn + 0.22 * (throttle - 0.55) - (inp.hand ? 0 : 0), 0.02, assist === 2 ? 0.95 : 1.15);
      const k = (assist === 2 ? 2.6 : 1.8) * smooth(0.06, 0.2, ab) * clamp((sp - 5) / 5, 0, 1);
      c.r += dirn * ((tgt - ab) * 10 - clamp(dAb, -6, 6) * 2.2) * k * dt;
    }
    c.h = wrap(c.h + c.r * dt); c.x += c.vx * dt; c.y += c.vy * dt;
    // What's left for the effects, the camera and the sound.
    const nu = c.vx * Math.cos(c.h) + c.vy * Math.sin(c.h), nv = -c.vx * Math.sin(c.h) + c.vy * Math.cos(c.h);
    c.ax += ((nu - u) / dt - c.ax) * Math.min(1, dt / 0.09);
    c.ay += ((Fy / m) - c.ay) * Math.min(1, dt / 0.09);
    c.u = nu; c.v = nv; c.speed = Math.hypot(c.vx, c.vy);
    c.slipR = Math.hypot(c.omega * R - nu, nv - b * c.r); // How fast the back tyres scrub over the road.
    c.slipF = Math.abs(nv + a * c.r) * (Math.abs(af) > 0.25 ? 1 : 0);
    c.wheelR += c.omega * dt; c.wheelF += (nu / R) * dt;
    c.pitch += ((-c.ax * 0.006) * s.roll - c.pitch) * Math.min(1, dt * 8);
    c.roll += ((c.ay * 0.007) * s.roll - c.roll) * Math.min(1, dt * 8);
    c.hit = 0; c.scrape = 0;
    if (map) collide(c, map);
    return c;
  };

  /* ---------- Collisions ----------
     The car is two circles (front and back). Walls are line segments, posts are circles, other cars are moving circles.
     A hit is a proper bump: the car bounces a little, slides along, and spins if it was hit off-centre. */
  const tmp = { x: 0, y: 0 };
  function closestOnSeg(px, py, s) {
    const dx = s[2] - s[0], dy = s[3] - s[1], l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - s[0]) * dx + (py - s[1]) * dy) / l2 : 0; t = clamp(t, 0, 1);
    tmp.x = s[0] + dx * t; tmp.y = s[1] + dy * t; return tmp;
  }
  function impulse(c, ox, oy, nx, ny, depth, other) {
    const s = c.spec, m = s.mass, I = m * s.wb * s.wb * 0.27;
    c.x += nx * depth; c.y += ny * depth;
    const ovx = other ? other.vx : 0, ovy = other ? other.vy : 0;
    const vcx = c.vx - c.r * oy - ovx, vcy = c.vy + c.r * ox - ovy;
    const vn = vcx * nx + vcy * ny;
    if (vn >= 0) return;
    const rn = ox * ny - oy * nx, e = 0.25;
    const j = -(1 + e) * vn / (1 / m + rn * rn / I);
    c.vx += j * nx / m; c.vy += j * ny / m; c.r += rn * j / I;
    // Friction along the wall.
    const tx = -ny, ty = nx, vt = vcx * tx + vcy * ty, rt = ox * ty - oy * tx;
    let jt = -vt / (1 / m + rt * rt / I); jt = clamp(jt, -0.35 * j, 0.35 * j);
    c.vx += jt * tx / m; c.vy += jt * ty / m; c.r += rt * jt / I;
    c.hit = Math.max(c.hit, -vn); c.scrape = Math.max(c.scrape, Math.abs(vt));
    c.contact = { x: c.x + ox, y: c.y + oy, nx, ny };
  }
  function collide(c, map) {
    const s = c.spec, rad = s.Wd * 0.52, off = s.L * 0.3, fx = Math.cos(c.h), fy = Math.sin(c.h);
    c.contact = null;
    for (const sgn of [1, -1]) {
      const ox = fx * off * sgn, oy = fy * off * sgn, px = c.x + ox, py = c.y + oy;
      const near = map.near(px, py);
      for (const sg of near.segs) {
        const q = closestOnSeg(px, py, sg), dx = px - q.x, dy = py - q.y, d2 = dx * dx + dy * dy;
        if (d2 < rad * rad && d2 > 1e-8) { const d = Math.sqrt(d2); impulse(c, ox - dx / d * rad * 0, oy, dx / d, dy / d, rad - d); }
      }
      for (const ci of near.circles) {
        const dx = px - ci[0], dy = py - ci[1], d2 = dx * dx + dy * dy, rr = rad + ci[2];
        if (d2 < rr * rr && d2 > 1e-8) { const d = Math.sqrt(d2); impulse(c, ox, oy, dx / d, dy / d, rr - d); }
      }
      if (map.movers) for (const o of map.movers) {
        const dx = px - o.x, dy = py - o.y, d2 = dx * dx + dy * dy, rr = rad + o.rad;
        if (d2 < rr * rr && d2 > 1e-8) { const d = Math.sqrt(d2); impulse(c, ox, oy, dx / d, dy / d, rr - d, o); o.bumped = Math.max(o.bumped || 0, c.hit); }
      }
    }
  }
  // Distance from the car's corners to the nearest wall or post (for "close to the wall" points).
  UD.wallGap = (c, map) => {
    const s = c.spec, fx = Math.cos(c.h), fy = Math.sin(c.h), rx = -fy, ry = fx;
    let best = 99;
    for (const [l, w] of [[0.5, 0.5], [0.5, -0.5], [-0.5, 0.5], [-0.5, -0.5]]) {
      const px = c.x + fx * s.L * l + rx * s.Wd * w, py = c.y + fy * s.L * l + ry * s.Wd * w;
      const near = map.near(px, py);
      for (const sg of near.segs) { const q = closestOnSeg(px, py, sg); best = Math.min(best, Math.hypot(px - q.x, py - q.y)); }
      for (const ci of near.circles) best = Math.min(best, Math.hypot(px - ci[0], py - ci[1]) - ci[2]);
    }
    return best;
  };
  UD.closestOnSeg = (px, py, s) => { const q = closestOnSeg(px, py, s); return { x: q.x, y: q.y }; };
})();
