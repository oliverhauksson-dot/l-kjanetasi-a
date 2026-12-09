/* Ultimate Drift. Loaded on demand by js/arcade.js the first time the game is opened.
   A 3D drifting game: ten made-up cars shaped like the cars people drift, parts and tuning, six places to drive and six
   ways to play. This file is the game: loading, menus, the garage, the HUD, the modes, scoring, money and saving.
   The rest is in js/games/drift/: sim.js (cars and driving physics, drift scoring, computer drivers), maps.js (the six
   places), gfx.js + world.js + cars.js (the 3D picture, with three.js) and sound.js (engines and tyres, made live).

   Modes: Free Roam (any map, no clock), Drift Challenges (14 goals with rewards), Tandem (follow a computer car close and
   sideways), Time Attack (checkpoints and lap times), Drift Competition (90 seconds on the circuit, scored against seven
   rivals and posted to the jurtu leaderboard) and Mountain Touge (a downhill race against a rival).
   Money comes from drift points (one credit per ten points), challenges and wins; it buys cars and parts. Lifetime drift
   points (REP) unlock the maps. Everything is saved in this browser (localStorage, key arcade:ud).

   Controls. Computer: W/↑ throttle, S/↓ brake and reverse, A D/← → steer, Space handbrake, Shift/E gear up and
   Ctrl/Q gear down (manual gearbox), C camera, R reset the car, P pause. Esc leaves the game (the site's key).
   Phone and tablet (sideways): steer buttons bottom left; throttle, brake and handbrake bottom right. */
(() => {
  const A = window.Arcade, { ctx, store } = A;
  const W = 960, H = 540, TAU = Math.PI * 2;
  const here = document.currentScript ? document.currentScript.src : '';
  const Q = (here.match(/\?.*$/) || [''])[0], BASE = here.replace(/drift\.js(\?.*)?$/, '');
  const TOUCH = typeof matchMedia === 'function' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const fmtN = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fmtT = (s) => { if (!isFinite(s)) return '--:--.--'; const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(2); };
  const RED = '#ff2a4a', BLUE = '#4fb8ff', WHITE = '#f4f6fa', MUTED = '#8d93a3', DARK = '#0b0c10', GOLD = '#ffd23a';
  // Small text is drawn a little bigger on phones and tablets, where the game screen is small.
  const F = (px, w = 600) => w + ' ' + (TOUCH && px < 20 ? Math.round(px * 1.2) : px) + 'px "IBM Plex Mono", monospace';
  const FB = (px) => 'italic 800 ' + px + 'px system-ui, "Segoe UI", sans-serif';
  let UD = null, THREE = null;

  /* ---------- Saving ---------- */
  const KEY = 'arcade:ud';
  function blankSave() {
    return { v: 1, money: 6000, rep: 0, earned: 0, car: 'kaizen', cars: {}, best: {}, chal: {}, secrets: {}, ach: {}, maps: {}, wins: { touge: 0, comp: 0 },
      set: { quality: -1, blur: 1, gearbox: 0, assist: 1, cam: 0, time: 0, weather: 0, vol: 8, units: 0 } };
  }
  function loadSave() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { s = null; }
    const b = blankSave();
    if (!s || s.v !== 1) return b;
    s.set = Object.assign(b.set, s.set || {});
    for (const k of Object.keys(b)) if (s[k] === undefined) s[k] = b[k];
    return s;
  }
  let SAVE = loadSave();
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(SAVE)); } catch (e) { /* private mode: nothing saved */ } };
  const setupOf = (id) => { if (!SAVE.cars[id]) return null; return SAVE.cars[id]; };

  /* ---------- Modes, challenges, achievements ---------- */
  const MODES = [
    { id: 'free', name: 'FREE ROAM', about: 'Drive anywhere with no clock. Drift for money, find the hidden tokens.', maps: null },
    { id: 'chal', name: 'DRIFT CHALLENGES', about: '14 goals across the maps, with rewards and up to three stars.', maps: [] },
    { id: 'tandem', name: 'TANDEM DRIFT', about: 'Follow the lead car close and sideways. Closer means more points.', maps: ['circuit', 'docks', 'airfield', 'touge'] },
    { id: 'ta', name: 'TIME ATTACK', about: 'Hit every checkpoint as fast as you can. Three laps, best lap counts.', maps: null },
    { id: 'comp', name: 'DRIFT COMPETITION', about: '90 seconds on Sunset Circuit, judged against seven rivals. Posts to the leaderboard.', maps: ['circuit'] },
    { id: 'touge', name: 'MOUNTAIN TOUGE', about: 'Downhill battle on Kuroyama Pass. Beat the rival to the bottom.', maps: ['touge'] },
  ];
  const CHAL = [
    { id: 'c1', name: 'FIRST SLIDE', map: 'circuit', type: 'score', target: 6000, time: 60, reward: 1500, about: 'Score 6,000 drift points in 60 seconds.' },
    { id: 'c2', name: 'CLIPPING POINTS', map: 'circuit', type: 'zones', target: 4, time: 90, reward: 2500, about: 'Slide through 4 clipping zones (yellow and blue rings) in 90 s.' },
    { id: 'c3', name: 'PILLAR DANCE', map: 'garage', type: 'zones', target: 3, time: 75, reward: 2500, about: 'Drift close past 3 marked pillars in 75 s.' },
    { id: 'c4', name: 'LONG HAUL', map: 'garage', type: 'chaintime', target: 6, time: 90, reward: 2000, about: 'Keep one drift chain going for 6 seconds.' },
    { id: 'c5', name: 'DONUT KING', map: 'docks', type: 'donut', target: 5, time: 60, reward: 3000, about: 'Spin 5 donuts in the open square between the containers.' },
    { id: 'c6', name: 'CONTAINER RUN', map: 'docks', type: 'score', target: 15000, time: 90, reward: 3500, about: 'Score 15,000 in 90 seconds in the port.' },
    { id: 'c7', name: 'TOP SPEED', map: 'airfield', type: 'speed', target: 220, time: 60, reward: 3000, about: 'Reach 220 km/h on the runway. Needs a fast car.' },
    { id: 'c8', name: 'BIG ANGLE', map: 'airfield', type: 'angle', target: 3, time: 60, reward: 3000, about: 'Hold more than 55 degrees of angle for 3 seconds.' },
    { id: 'c9', name: 'FIGURE EIGHT', map: 'airfield', type: 'zonescore', target: 8000, time: 75, reward: 3500, about: 'Score 8,000 inside the cone circles on the apron. No cones down!' },
    { id: 'c10', name: 'NEON NIGHTS', map: 'city', type: 'score', target: 20000, time: 120, reward: 5000, about: 'Score 20,000 in the city without hitting traffic.', noTraffic: true },
    { id: 'c11', name: 'ROUNDABOUT', map: 'city', type: 'donut', target: 3, time: 90, reward: 4000, about: 'Drift 3 full laps around the fountain.' },
    { id: 'c12', name: 'DOWNHILL', map: 'touge', type: 'run', target: 140, time: 0, reward: 6000, about: 'Reach the bottom of the pass in under 2:20.' },
    { id: 'c13', name: 'TOUGE STYLE', map: 'touge', type: 'runscore', target: 30000, time: 0, reward: 7000, about: 'Score 30,000 on one run down the mountain.' },
    { id: 'c14', name: 'TREASURE HUNT', map: 'docks', type: 'secrets', target: 3, time: 0, reward: 5000, about: 'Find all 3 hidden tokens in the port. No clock.' },
  ];
  const ACH = [
    ['first', 'FIRST SLIDE', 'Bank your first drift.'], ['k10', '10K CHAIN', 'Bank 10,000 in one chain.'], ['k50', '50K CHAIN', 'Bank 50,000 in one chain.'],
    ['x5', 'MAX COMBO', 'Reach a x5 multiplier.'], ['a60', 'BIG ANGLE', 'Drift at 60 degrees.'], ['s200', '200 CLUB', 'Hit 200 km/h.'],
    ['long', 'LONG HAUL', 'Keep one chain going for 10 s.'], ['token', 'EXPLORER', 'Find a hidden token.'], ['tokens', 'TREASURE HUNTER', 'Find all 18 hidden tokens.'],
    ['buy', 'NEW RIDE', 'Buy a car.'], ['built', 'FULLY BUILT', 'Max every part on one car.'], ['tandem', 'TANDEM PRO', 'Win a tandem run.'],
    ['touge', 'TOUGE KING', 'Win a touge battle.'], ['champ', 'CHAMPION', 'Win a Drift Competition.'], ['tour', 'WORLD TOUR', 'Drive on all six maps.'],
    ['rain', 'RAIN DANCER', 'Bank 5,000 in the rain.'], ['night', 'NIGHT RIDER', 'Bank 5,000 at night.'], ['rich', 'HIGH ROLLER', 'Earn 100,000 credits in total.'],
  ];
  const RIVALS = ['KENJI', 'MIA', 'RYO', 'SOFIA', 'DAX', 'YUKI', 'LEO'];
  const TIMES = [{ name: 'MAP DEFAULT' }, { name: 'DAY', h: 13 }, { name: 'SUNSET', h: 18.6 }, { name: 'NIGHT', h: 22.5 }, { name: 'DAY/NIGHT CYCLE', h: -1 }];
  const WEATHERS = ['CLEAR', 'RAIN', 'FOG', 'RANDOM'];
  const CAM_NAMES = { chase: 'CHASE', close: 'CLOSE CHASE', hood: 'HOOD', cockpit: 'COCKPIT', cinema: 'CINEMATIC' };

  /* ---------- Loading ---------- */
  const FILES = ['drift/sim.js', 'drift/maps.js', 'drift/gfx.js', 'drift/world.js', 'drift/cars.js', 'drift/sound.js'];
  function script(src) {
    return new Promise((ok, no) => { const s = document.createElement('script'); s.src = BASE + src + Q; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  }
  let booting = null;
  function boot(game) {
    if (booting) return booting;
    game.load = { done: 0, total: FILES.length + 3, text: 'LOADING ENGINE' };
    const three = import(new URL('../vendor/three.module.min.js', here).href).then((m) => { THREE = m; game.load.done++; }, () => { THREE = null; game.load.done++; });
    booting = (async () => {
      for (const f of FILES) { game.load.text = 'LOADING ' + f.split('/')[1].replace('.js', '').toUpperCase(); await script(f); game.load.done++; }
      UD = window.UD;
      await three;
      game.load.text = 'STARTING 3D';
      await new Promise((r) => setTimeout(r, 30));
      if (!THREE || !UD.gfx.init(THREE, W, H)) { game.noGL = true; return; }
      UD.gfx.makeGarage();
      if (!SAVE.cars.kaizen) { for (const id of ['hachi', 'kaizen']) SAVE.cars[id] = UD.defaultSetup(UD.carById(id)); persist(); }
      game.load.done++;
      game.load.text = 'READY';
      game.applyQuality();
      game.load.done = game.load.total;
    })().then(() => { game.ready = !game.noGL; if (game.ready) game.go('title'); }, (e) => { console.error(e); game.failed = true; });
    return booting;
  }

  /* ---------- The game ---------- */
  const game = {
    W, H, color: 'var(--pink)', title: 'Ultimate Drift', label: 'Score', quietScore: true, typing: true,
    hint: TOUCH ? 'Turn your phone sideways. Steer bottom left; gas, brake and handbrake bottom right.' : 'W/S throttle and brake, A/D steer, Space handbrake, C camera, R reset, P pause.',
    screen: 'loading', btns: [], focus: 0, keys: new Set(), fingers: new Map(), t: 0, toasts: [], again: null,

    reset() {
      this.keys.clear(); this.fingers.clear(); this.toasts = [];
      if (!this.ready) { boot(this); this.screen = 'loading'; return; }
      if (this.again === 'comp') { this.again = null; this.start('comp', 'circuit'); return; }
      this.go('title');
    },
    stop() { if (UD && UD.sound) UD.sound.stop(); },
    go(screen) {
      this.screen = screen; this.focus = 0; this.scroll = 0; this.t = 0; if (screen === 'custom' && this.tab === undefined) this.tab = 0;
      if (screen !== 'drive' && screen !== 'pause' && screen !== 'results' && UD && UD.sound) UD.sound.stop();
      if (['title', 'garage', 'custom', 'modes', 'maps', 'chal', 'settings', 'records'].includes(screen)) { this.view = this.view || { yaw: 0.6, pitch: 0.12, zoom: 0.35, spin: true }; }
      A.setScore(0);
    },
    applyQuality() {
      const q = SAVE.set.quality;
      UD.gfx.setQuality(q < 0 ? (TOUCH ? 1 : 2) : q);
      this.autoQ = q < 0; this.lagT = 0; this.lagN = 0;
    },

    /* ----- Cars and money ----- */
    carModel(id, set) {
      const car = UD.carById(id), s = set || setupOf(id) || UD.defaultSetup(car);
      const key = id + '|' + s.paint + '|' + s.finish + '|' + s.rim + '|' + s.rimColor + '|' + s.height + '|' + s.suspension;
      this.models = this.models || new Map();
      let m = this.models.get(key);
      if (!m) { m = UD.gfx.buildCar(car, s); m.key = key; this.models.set(key, m); if (this.models.size > 14) { const k0 = this.models.keys().next().value; const old = this.models.get(k0); this.models.delete(k0); if (old.g.parent) old.g.parent.remove(old.g); } }
      return m;
    },
    pay(n) { if (SAVE.money < n) { this.toast('NOT ENOUGH CREDITS', RED); UD.sound.ui(220, 0.12); return false; } SAVE.money -= n; persist(); UD.sound.ui(1320, 0.08); return true; },
    earn(n) { n = Math.round(n); if (n <= 0) return; SAVE.money += n; SAVE.earned += n; if (SAVE.earned >= 100000) this.ach('rich'); persist(); },
    ach(id) { if (SAVE.ach[id]) return; SAVE.ach[id] = 1; persist(); const a = ACH.find((x) => x[0] === id); if (a) this.toast('ACHIEVEMENT: ' + a[1], GOLD, 3); },
    mapOpen(id) { const m = UD.MAP_LIST.find((x) => x.id === id); return SAVE.rep >= m.rep; },

    /* ----- Starting a run ----- */
    start(mode, mapId, chal) {
      this.mode = mode; this.mapId = mapId; this.chal = chal || null;
      this.screen = 'building'; this.buildT = 0;
      // Build on the next frame so the "loading map" screen shows first.
      setTimeout(() => this.build(), 40);
    },
    build() {
      const G = UD.gfx, map = UD.getMap(this.mapId), info = UD.MAP_LIST.find((m) => m.id === this.mapId), s = SAVE.set;
      // Time of day and weather.
      let hour = [13, 18.6, 22.5][info.time];
      if (TIMES[s.time].h > 0) hour = TIMES[s.time].h; else if (s.time === 4) hour = hour === 22.5 ? 21 : 17.2;
      if (this.mode === 'comp') hour = 18.6;
      this.cycle = s.time === 4; this.hour = hour;
      this.weather = ['clear', 'rain', 'fog', 'r'][s.weather];
      if (this.weather === 'r') this.weather = Math.random() < 0.6 ? 'clear' : Math.random() < 0.5 ? 'rain' : 'fog';
      if (this.mode === 'comp') this.weather = 'clear';
      if (G.map !== map) { G.setMap(map, { hour, weather: this.weather }); this.minimap = null; }
      else { G.setEnv(hour, this.weather, true); }
      G.clearMarks();
      this.map = map;
      // The player's car.
      const id = SAVE.car, set = setupOf(id) || UD.defaultSetup(UD.carById(id));
      this.spec = UD.specOf(UD.carById(id), set);
      this.model = this.carModel(id, set);
      G.scene.add(this.model.g);
      const st = map.start;
      this.car = UD.newCar(this.spec, st.x, st.y, st.h);
      this.car.z = map.heightAt(st.x, st.y);
      this.sc = UD.newScore();
      this.runT = 0; this.left = 0; this.cd = 3.2; this.toasts = []; this.done = false; this.result = null; this.moneyRun = 0; this.coneHits = 0; this.trafficHits = 0;
      this.zonesHit = 0; this.donut = 0; this.donutA = null; this.angleT = 0; this.zoneScore = 0; this.topKmh = 0; this.prog = 0; this.botDoneT = 0; this.idx = UD.locate(map.route.sp, st.x, st.y).i;
      this.tokens = (SAVE.secrets[map.id] || [0, 0, 0]).slice();
      G.secrets.forEach((g, i) => { g.visible = !this.tokens[i]; });
      if (G.cones) { G.cones.list.forEach((c) => Object.assign(c, { x: c.x0, y: c.y0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, hit: false })); G.cones.dirty = true; }
      // Others: traffic in the city, a lead car for tandem, a rival for the touge.
      if (this.others) for (const o of this.others) if (o.model && o.model.g.parent) o.model.g.parent.remove(o.model.g);
      if (this.simple) for (const o of this.simple) if (o.g.parent) o.g.parent.remove(o.g);
      this.others = []; this.simple = []; this.bot = null; map.movers = [];
      if (map.id === 'city' && this.mode !== 'ta') {
        const tr = UD.makeTraffic(map);
        tr.forEach((b) => { this.simple.push({ car: b, g: trafficModel(b.tint) }); map.movers.push(b); });
        this.simple.forEach((o) => G.scene.add(o.g));
      }
      if (this.mode === 'tandem' || this.mode === 'touge') {
        const rid = this.mode === 'touge' ? ['supremo', 'raiden', 'oni'][Math.min(2, SAVE.wins.touge)] : 'oni';
        const rset = Object.assign(UD.defaultSetup(UD.carById(rid)), { paint: this.mode === 'touge' ? '#f1f1ee' : '#16171c', rim: 3, rimColor: 2, height: 0 });
        const bot = UD.newBot(map, { s: this.idx * map.route.sp.step + (this.mode === 'touge' ? 20 : 14), speedK: this.mode === 'touge' ? 0.9 + 0.04 * Math.min(4, SAVE.wins.touge) : 0.92, driftK: 1, spec: UD.specOf(UD.carById(rid), rset) });
        bot.model = this.carModel(rid, rset); bot.eng = UD.carById(rid).eng; G.scene.add(bot.model.g);
        this.bot = bot; this.others.push({ car: bot, model: bot.model }); map.movers.push(bot);
      }
      // Clock and goals.
      const c = this.chal;
      this.left = this.mode === 'comp' ? 90 : c && c.time ? c.time : 0;
      this.laps = 0; this.lapT = 0; this.best = Infinity; this.cp = 0; this.lapTimes = [];
      this.cps = 8; this.routeLen = map.route.len;
      this.camI = clamp(SAVE.set.cam, 0, 4);
      UD.gfx.resetCam();
      if (!SAVE.maps[map.id]) { SAVE.maps[map.id] = 1; persist(); if (Object.keys(SAVE.maps).length >= 6) this.ach('tour'); }
      UD.sound.start(); UD.sound.ambience(map.id, UD.gfx.night > 0.5);
      this.screen = 'drive'; this.t = 0;
      A.setScore(0);
    },
    title2() { const c = this.chal; return c ? c.name : MODES.find((m) => m.id === this.mode).name; },

    /* ----- Input ----- */
    key(e, down) {
      const k = e.code;
      if (down) this.keys.add(k); else this.keys.delete(k);
      if (!down || e.repeat) return;
      if (this.screen === 'drive') {
        if (k === 'KeyC') this.nextCam();
        else if (k === 'KeyR') this.resetCar();
        else if (k === 'KeyP') this.pause();
        else if (k === 'Space') UD.sound.hand();
        else if (SAVE.set.gearbox === 1 && (k === 'ShiftLeft' || k === 'ShiftRight' || k === 'KeyE')) this.shiftUp = true;
        else if (SAVE.set.gearbox === 1 && (k === 'ControlLeft' || k === 'ControlRight' || k === 'KeyQ')) this.shiftDown = true;
        return;
      }
      if (this.screen === 'pause' && (k === 'KeyP')) { this.resume(); return; }
      // Menus: arrows move between buttons, Enter or Space presses, Backspace goes back.
      const n = this.btns.length;
      if (!n) return;
      if (k === 'ArrowDown' || k === 'ArrowRight' || k === 'KeyS' || k === 'KeyD' || k === 'Tab') { this.focus = (this.focus + 1) % n; UD && UD.sound.ui(660, 0.03); }
      else if (k === 'ArrowUp' || k === 'ArrowLeft' || k === 'KeyW' || k === 'KeyA') { this.focus = (this.focus - 1 + n) % n; UD && UD.sound.ui(660, 0.03); }
      else if (k === 'Enter' || k === 'Space') { const b = this.btns[this.focus]; if (b) this.pressBtn(b); }
      else if (k === 'Backspace') { const b = this.btns.find((x) => x.back); if (b) this.pressBtn(b); }
      if (e.preventDefault && (k === 'Tab' || k === 'Backspace')) e.preventDefault();
    },
    pressBtn(b) { if (b.off) { UD.sound.ui(200, 0.08); if (b.why) this.toast(b.why, RED); return; } UD.sound.ui(990, 0.04); b.act(); },
    touch(kind, id, p) {
      if (kind === 'down') {
        A.sfx.unlock();
        if (this.screen === 'drive') {
          const b = this.touchBtn(p); this.fingers.set(id, { p, b, x0: p.x });
          if (b === 'cam') this.nextCam(); else if (b === 'reset') this.resetCar(); else if (b === 'pause') this.pause();
          else if (b === 'hand') UD.sound.hand();
          return;
        }
        // Menus: drag in the garage turns the car; a tap presses a button.
        this.fingers.set(id, { p, x0: p.x, y0: p.y, moved: false, down: performance.now() });
        return;
      }
      const f = this.fingers.get(id);
      if (!f) return;
      if (kind === 'move') {
        if (this.screen === 'drive') { f.p = p; f.b = this.touchBtn(p) || f.b; return; }
        const dx = p.x - f.p.x, dy = p.y - f.p.y;
        if (Math.hypot(p.x - f.x0, p.y - f.y0) > 12) f.moved = true;
        if (f.moved && this.view && this.dragOk(f)) { this.view.yaw += dx * 0.01; this.view.pitch = clamp(this.view.pitch + dy * 0.004, 0.02, 0.6); this.view.spin = false; }
        if (f.moved && this.listBox && f.x0 > this.listBox.x && f.x0 < this.listBox.x + this.listBox.w) this.scroll = Math.max(0, (this.scroll || 0) - dy);
        f.p = p;
        return;
      }
      this.fingers.delete(id);
      if (this.screen !== 'drive' && !f.moved) {
        const b = this.btns.find((x) => f.p.x >= x.x && f.p.x <= x.x + x.w && f.p.y >= x.y && f.p.y <= x.y + x.h);
        if (b) { this.focus = this.btns.indexOf(b); this.pressBtn(b); }
      }
    },
    wheel(dy) { if (this.view && (this.screen === 'garage' || this.screen === 'custom' || this.screen === 'title')) this.view.zoom = clamp(this.view.zoom - dy * 0.001, 0, 1); else this.scroll = Math.max(0, (this.scroll || 0) + dy * 0.5); },
    dragOk(f) { return !this.listBox || f.x0 < this.listBox.x || f.x0 > this.listBox.x + this.listBox.w; },
    // Touch buttons while driving.
    touchBtn(p) {
      if (p.y < 70) { if (p.x > W - 70) return 'pause'; if (p.x > W - 140) return 'cam'; if (p.x > W - 210) return 'reset'; return null; }
      if (p.x < 130 && p.y > 300) return 'left';
      if (p.x >= 130 && p.x < 270 && p.y > 300) return 'right';
      if (p.x > W - 140 && p.y > 300) return 'gas';
      if (p.x > W - 270 && p.x <= W - 140 && p.y > 410) return 'brake';
      if (p.x > W - 270 && p.x <= W - 140 && p.y > 300) return 'hand';
      return null;
    },
    inputs(dt) {
      const k = this.keys, held = (b) => { for (const f of this.fingers.values()) if (f.b === b) return true; return false; };
      const left = k.has('KeyA') || k.has('ArrowLeft') || held('left'), right = k.has('KeyD') || k.has('ArrowRight') || held('right');
      const gas = k.has('KeyW') || k.has('ArrowUp') || held('gas'), brk = k.has('KeyS') || k.has('ArrowDown') || held('brake');
      const hand = k.has('Space') || held('hand');
      const want = (right ? 1 : 0) - (left ? 1 : 0);
      this.steerIn = this.steerIn || 0;
      const rate = want === 0 ? 6 : Math.sign(want) !== Math.sign(this.steerIn) ? 9 : 4.2;
      this.steerIn += clamp(want - this.steerIn, -rate * dt, rate * dt);
      this.thrIn = this.thrIn || 0; this.thrIn += clamp((gas ? 1 : 0) - this.thrIn, -8 * dt, 6 * dt);
      const inp = { steer: this.steerIn, throttle: this.thrIn, brake: brk ? 1 : 0, hand, assist: SAVE.set.assist, auto: SAVE.set.gearbox === 0, wet: UD.gfx.wet, up: this.shiftUp, down: this.shiftDown };
      this.shiftUp = this.shiftDown = false;
      return inp;
    },
    nextCam() { this.camI = (this.camI + 1) % 5; SAVE.set.cam = this.camI; persist(); this.toast(CAM_NAMES[UD.gfx.CAMS[this.camI]], BLUE, 1); UD.gfx.resetCam(); },
    pause() { if (this.screen !== 'drive') return; this.screen = 'pause'; this.focus = 0; this.keys.clear(); },
    resume() { this.screen = 'drive'; this.keys.clear(); },
    resetCar() {
      const map = this.map, sp = map.route.sp, c = this.car;
      const at = UD.locate(sp, c.x, c.y);
      const p = sp.pts[at.i];
      let h = Math.atan2(p.ty, p.tx);
      if (this.mode === 'free' || this.mode === 'chal') { const d = Math.cos(c.h - h); if (d < 0) h += Math.PI; }
      Object.assign(c, { x: p.x, y: p.y, h, vx: 0, vy: 0, r: 0, omega: 0, steer: 0, gear: 1, rpm: c.spec.idle, boost: 0 });
      c.z = map.heightAt(p.x, p.y);
      if (this.sc.active) { UD.bank(this.sc); }
      UD.gfx.resetCam(); this.toast('RESET', MUTED, 0.8);
    },
    toast(text, col = WHITE, life = 1.6, big = false) { this.toasts.push({ text, col, life, max: life, big }); if (this.toasts.length > 5) this.toasts.shift(); },

    /* ----- Every step (1/120 s) ----- */
    update(dt) {
      this.t += dt;
      for (const t of this.toasts) t.life -= dt;
      this.toasts = this.toasts.filter((t) => t.life > 0);
      if (this.screen === 'drive') this.drive(dt);
      else if (this.screen === 'results' && this.overT > 0) { this.overT -= dt; if (this.overT <= 0) this.toLeaderboard(); }
      if (this.view && this.view.spin) this.view.yaw += dt * 0.22;
    },
    drive(dt) {
      const c = this.car, map = this.map, sc = this.sc, G = UD.gfx;
      const inp = this.inputs(dt);
      if (this.cd > 0) {
        const was = Math.ceil(this.cd); this.cd -= dt;
        if (Math.ceil(this.cd) !== was && this.cd > 0) { this.toast(String(Math.ceil(this.cd)), WHITE, 0.8, true); A.sfx.tone(440, 0.12, 'square', 0.05); }
        if (this.cd <= 0) { this.toast('GO!', RED, 1, true); A.sfx.tone(880, 0.25, 'square', 0.06); }
        UD.stepCar(c, Object.assign(inp, { brake: 1, hand: true }), map, dt);
        UD.sound.update(c, { wet: G.wet, ambient: UD.sound.ambLevel });
        return;
      }
      UD.stepCar(c, inp, map, dt);
      this.runT += dt;
      const kmh = c.speed * 3.6; this.topKmh = Math.max(this.topKmh, kmh);
      if (kmh > 200) this.ach('s200');
      if (c.hit > 2.2) { UD.sound.hit(c.hit); G.shake(clamp(c.hit / 8, 0.2, 1)); }
      // Where the car is along the route (for checkpoints, laps and the computer cars).
      const sp = map.route.sp, at = UD.locate(sp, c.x, c.y, this.idx, 40);
      let d = at.i - this.idx; if (sp.closed) { if (d < -sp.N / 2) d += sp.N; if (d > sp.N / 2) d -= sp.N; }
      if (at.d < 40) { this.prog = (this.prog || 0) + d * sp.step; this.idx = at.i; }
      // Other cars.
      if (this.simple.length) {
        UD.stepTraffic(map.movers.filter((m) => m.traffic), [c, ...map.movers], dt);
        for (const m of map.movers) if (m.traffic && m.hitBy !== m.stun && m.stun > 1.95) { this.trafficHits++; m.hitBy = m.stun; }
      }
      let tandem;
      if (this.bot) {
        const b = this.bot, gap = b.s - (this.prog || 0);
        let slow = 1;
        if (this.mode === 'tandem') slow = gap > 16 ? clamp(1 - (gap - 16) / 40, 0.45, 1) : gap < 5 ? 1.06 : 1;
        else slow = gap < -6 ? 1.05 : gap > 70 ? 0.85 : 1;
        b.bumpT = (b.bumpT || 0) - dt; if (b.bumped && b.bumpT <= 0) { b.v *= 0.85; b.bumpT = 0.8; } b.bumped = 0;
        UD.stepBot(b, dt, slow);
        b.rpm = 3000 + b.v * 120; b.thr = 0.8;
        if (this.mode === 'tandem' && b.drifting && gap > -3) tandem = Math.hypot(b.x - c.x, b.y - c.y);
      }
      // Cones (airfield): knocked over when the car touches them.
      if (G.cones) {
        const fx = Math.cos(c.h), fy = Math.sin(c.h);
        for (const k of G.cones.list) {
          if (!k.hit) {
            const dx = k.x - c.x, dy = k.y - c.y; if (dx * dx + dy * dy > 16) continue;
            const lx = dx * fx + dy * fy, ly = -dx * fy + dy * fx;
            if (Math.abs(lx) < c.spec.L / 2 + 0.25 && Math.abs(ly) < c.spec.Wd / 2 + 0.25) { k.hit = true; k.vx = c.vx * 0.9 + (Math.random() - 0.5) * 3; k.vy = c.vy * 0.9 + (Math.random() - 0.5) * 3; k.vz = 2 + c.speed * 0.15; k.wr = (Math.random() - 0.5) * 12; this.coneHits++; this.toast('CONE!', '#ff7a2a', 0.8); }
          } else if (k.vz !== 0 || Math.abs(k.vx) + Math.abs(k.vy) > 0.05) {
            k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt; k.vz -= 9.8 * dt; k.rx += k.wr * dt;
            if (k.z <= 0) { k.z = 0; k.vz = 0; k.vx *= 0.9; k.vy *= 0.9; k.rx = Math.PI / 2; k.wr = 0; }
            G.cones.dirty = true;
          }
        }
      }
      // Hidden tokens.
      map.secrets.forEach((s, i) => {
        if (this.tokens[i] || Math.hypot(s.x - c.x, s.y - c.y) > 3.4) return;
        this.tokens[i] = 1; SAVE.secrets[map.id] = this.tokens.slice(); G.secrets[i].visible = false;
        this.earn(2500); this.moneyRun += 2500; this.toast('HIDDEN TOKEN FOUND  +2,500 CR', GOLD, 2.5, true); A.sfx.win();
        this.ach('token');
        const all = UD.MAP_LIST.every((m) => (SAVE.secrets[m.id] || []).filter(Boolean).length === 3); if (all) this.ach('tokens');
        persist();
      });
      // Drift scoring.
      this.gapT = (this.gapT || 0) - dt;
      if (this.gapT <= 0) { this.gap = UD.wallGap(c, map); this.gapT = 0.05; }
      const zones = map.zones.filter((z) => z.kind === 'in' || z.kind === 'out' || z.kind === 'pillar');
      UD.scoreStep(sc, c, { gap: this.gap, tandem, zones }, dt);
      const deg = Math.abs(c.beta) * 57.3;
      if (sc.drifting && deg > 60) this.ach('a60');
      if (sc.chainT >= 10) this.ach('long');
      for (const e of sc.events) this.scoreEvent(e);
      A.setScore(sc.total);
      this.goals(dt, deg);
      // Day and night move on in the cycle setting: an hour of game time every 20 seconds.
      if (this.cycle) { this.hour = (this.hour + dt / 20) % 24; this.envT = (this.envT || 0) - dt; if (this.envT <= 0) { this.envT = 1; this.bakeT = (this.bakeT || 0) - 1; G.setEnv(this.hour, this.weather, this.bakeT <= 0); if (this.bakeT <= 0) this.bakeT = 20; } }
      const other = this.bot ? { eng: this.bot.eng, rpm: this.bot.rpm, thr: 0.8, d: Math.hypot(this.bot.x - c.x, this.bot.y - c.y) } : null;
      UD.sound.vol = SAVE.set.vol / 10;
      UD.sound.update(c, { wet: G.wet, ambient: UD.sound.ambLevel, other, inside: UD.gfx.CAMS[this.camI] === 'cockpit' });
    },
    scoreEvent(e) {
      const sc = this.sc;
      if (e.kind === 'bank') {
        const pts = e.pts; if (pts <= 0) return;
        const cr = Math.round(pts / 10); this.earn(cr); this.moneyRun += cr; SAVE.rep += pts; persist();
        this.toast('+' + fmtN(pts) + '   +' + fmtN(cr) + ' CR', '#7dff9a', 1.8, true);
        this.ach('first'); if (pts >= 10000) { this.ach('k10'); A.stat('drift10k'); } if (pts >= 50000) this.ach('k50');
        if (pts >= 5000 && this.weather === 'rain') this.ach('rain');
        if (pts >= 5000 && UD.gfx.night > 0.5 && !this.map.indoor) this.ach('night');
        A.sfx.tone(660, 0.08, 'triangle', 0.05); A.sfx.tone(990, 0.1, 'triangle', 0.04);
        const bk = 'chain:' + this.map.id; if (pts > (SAVE.best[bk] || 0)) SAVE.best[bk] = pts;
      } else if (e.kind === 'lost') { this.toast(e.text + '  -' + fmtN(sc.lostPts || 0), RED, 1.6, true); A.sfx.tone(160, 0.25, 'sawtooth', 0.05); }
      else if (e.kind === 'mult') { this.toast('x' + e.text.slice(1) + ' COMBO', GOLD, 1); A.sfx.tone(520 + sc.mult * 110, 0.09, 'triangle', 0.05); if (sc.mult === 5) { this.ach('x5'); A.stat('driftx5'); } }
      else { if (e.kind === 'clip') this.zonesHit++; this.toast(e.text + (e.pts ? '  +' + fmtN(e.pts) : ''), e.col || BLUE, 1.3); A.sfx.tone(1180, 0.05, 'triangle', 0.04); }
    },
    // Each mode's clock, checkpoints and finish.
    goals(dt, deg) {
      const c = this.car, map = this.map, ch = this.chal, sc = this.sc, len = this.routeLen;
      if (this.left > 0) { this.left -= dt; if (this.left <= 0) { this.left = 0; return this.finish('time'); } }
      const prog = this.prog || 0;
      if (this.mode === 'ta' || this.mode === 'tandem') {
        if (map.route.sp.closed) {
          const lapProg = prog - this.laps * len, k = Math.floor(lapProg / (len / this.cps));
          if (k > this.cp && k <= this.cps) { this.cp = k; if (this.mode === 'ta' && k < this.cps) this.toast('CHECKPOINT ' + k + '/' + this.cps + '   ' + fmtT(this.runT - this.lapT), BLUE, 1.2); A.sfx.tone(1400, 0.05, 'triangle', 0.04); }
          if (lapProg >= len) {
            const t = this.runT - this.lapT; this.lapTimes.push(t); this.lapT = this.runT; this.laps++; this.cp = 0;
            if (this.mode === 'ta') { const nb = t < this.best; this.best = Math.min(this.best, t); this.toast('LAP ' + this.laps + '  ' + fmtT(t) + (nb ? '  BEST' : ''), nb ? GOLD : WHITE, 2, true); }
            const laps = this.mode === 'ta' ? 3 : 2;
            if (this.laps >= laps) return this.finish('laps');
          }
        } else if (prog >= map.finishS) return this.finish('bottom');
        if (this.mode === 'tandem' && this.bot.done && prog >= map.finishS - 5) return this.finish('bottom');
      }
      if (this.mode === 'touge') {
        if (prog >= map.finishS) return this.finish(this.bot.done ? 'lose' : 'win');
        if (this.bot.done && !this.botDoneT) { this.botDoneT = this.runT; this.toast('RIVAL FINISHED', RED, 2, true); }
        if (this.botDoneT && this.runT - this.botDoneT > 3) return this.finish('lose');
      }
      if (!ch) return;
      const kmh = c.speed * 3.6;
      if (ch.noTraffic && this.trafficHits > 0) return this.finish('fail', 'YOU HIT TRAFFIC');
      switch (ch.type) {
        case 'zones': if (this.zonesHit >= ch.target) return this.finish('done'); break;
        case 'chaintime': if (sc.chainT >= ch.target) return this.finish('done'); break;
        case 'speed': if (kmh >= ch.target) return this.finish('done'); break;
        case 'angle': this.angleT = sc.drifting && deg > 55 ? this.angleT + dt : 0; if (this.angleT >= ch.target) return this.finish('done'); break;
        case 'secrets': if (this.tokens.filter(Boolean).length >= 3) return this.finish('done'); break;
        case 'run': case 'runscore': if (prog >= map.finishS) return this.finish('bottom'); break;
        case 'zonescore': {
          const z = map.zones.find((q) => q.kind === 'eight');
          if (sc.drifting && Math.hypot(c.x - z.x, c.y - z.y) < z.r) this.zoneScore += sc.rate * sc.mult * dt;
          if (this.coneHits > 0) return this.finish('fail', 'A CONE WENT DOWN');
          if (this.zoneScore >= ch.target * 2) return this.finish('done');
          break;
        }
        case 'donut': {
          const city = map.id === 'city', z = city ? map.posts.find((p) => p.kind === 'fountain') : map.zones.find((q) => q.kind === 'donut');
          const R = city ? 30 : 14, inside = Math.hypot(c.x - z.x, c.y - z.y) < R;
          const a = city ? Math.atan2(c.y - z.y, c.x - z.x) : c.h;
          if (inside && Math.abs(c.beta) > 0.3 && c.speed > 3) {
            if (this.donutA !== null) { let da = a - this.donutA; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU; this.donutAcc = (this.donutAcc || 0) + da; }
            if (Math.abs(this.donutAcc || 0) >= TAU) { this.donut++; this.donutAcc = 0; this.toast((city ? 'LAP ' : 'DONUT ') + this.donut + '/' + ch.target, GOLD, 1.2, true); A.sfx.tone(1200, 0.08, 'triangle', 0.05); }
            this.donutA = a;
          } else { this.donutA = null; this.donutAcc = (this.donutAcc || 0) * Math.pow(0.2, dt); }
          if (this.donut >= ch.target) return this.finish('done');
          break;
        }
        default: break;
      }
    },
    finish(why, msg) {
      if (this.done) return;
      this.done = true;
      const sc = this.sc; UD.bank(sc); for (const e of sc.events) this.scoreEvent(e);
      A.setScore(sc.total);
      const r = { why, msg, score: sc.total, best: sc.best, mult: sc.bestMult, angle: sc.maxAngle, time: this.runT, top: this.topKmh, money: this.moneyRun, lines: [], win: false, stars: 0, reward: 0 };
      const ch = this.chal, map = this.map;
      if (ch) {
        let v = 0, pass = false;
        if (why === 'fail') pass = false;
        else if (ch.type === 'score') { v = sc.total; pass = v >= ch.target; r.stars = pass ? (v >= ch.target * 2 ? 3 : v >= ch.target * 1.5 ? 2 : 1) : 0; }
        else if (ch.type === 'zonescore') { v = this.zoneScore; pass = v >= ch.target; r.stars = pass ? (v >= ch.target * 2 ? 3 : v >= ch.target * 1.5 ? 2 : 1) : 0; }
        else if (ch.type === 'run') { pass = why === 'bottom' && this.runT <= ch.target; r.stars = pass ? (this.runT <= ch.target * 0.85 ? 3 : this.runT <= ch.target * 0.93 ? 2 : 1) : 0; }
        else if (ch.type === 'runscore') { pass = sc.total >= ch.target; r.stars = pass ? (sc.total >= ch.target * 2 ? 3 : sc.total >= ch.target * 1.5 ? 2 : 1) : 0; }
        else { pass = why === 'done'; const frac = ch.time ? this.left / ch.time : 0.5; r.stars = pass ? (frac > 0.5 ? 3 : frac > 0.25 ? 2 : 1) : 0; }
        r.win = pass;
        const prev = SAVE.chal[ch.id] || 0;
        if (pass) { r.reward = prev ? Math.round(ch.reward * 0.2) : ch.reward; SAVE.chal[ch.id] = Math.max(prev, r.stars); }
        r.title = pass ? 'CHALLENGE COMPLETE' : 'CHALLENGE FAILED';
        r.lines.push(ch.about);
        if (msg) r.lines.push(msg);
      } else if (this.mode === 'ta') {
        const key = 'ta:' + map.id, t = map.route.sp.closed ? this.best : this.runT, old = SAVE.best[key];
        r.title = 'TIME ATTACK'; r.lap = t; r.win = true;
        if (!old || t < old) { SAVE.best[key] = t; r.record = true; r.reward = 2500; } else r.reward = 1000;
        r.lines.push((map.route.sp.closed ? 'BEST LAP ' : 'RUN TIME ') + fmtT(t) + (old ? '   RECORD ' + fmtT(Math.min(old, t)) : ''));
      } else if (this.mode === 'tandem') {
        const target = { circuit: 25000, docks: 15000, airfield: 25000, touge: 30000 }[map.id] || 20000;
        r.win = sc.total >= target; r.title = r.win ? 'TANDEM WIN' : 'TANDEM: TRY AGAIN'; r.reward = r.win ? 4000 : 500;
        r.lines.push('TARGET ' + fmtN(target) + ' POINTS. STAY CLOSE BEHIND THE LEAD CAR WHILE IT SLIDES.');
        if (r.win) this.ach('tandem');
      } else if (this.mode === 'touge') {
        r.win = why === 'win'; r.title = r.win ? 'YOU WIN THE TOUGE' : 'RIVAL WINS'; r.reward = r.win ? 8000 : 1000;
        r.lines.push('RUN TIME ' + fmtT(this.runT));
        if (r.win) { SAVE.wins.touge++; this.ach('touge'); const k = 'touge'; if (!SAVE.best[k] || this.runT < SAVE.best[k]) { SAVE.best[k] = this.runT; r.record = true; } }
      } else if (this.mode === 'comp') {
        const lvl = SAVE.wins.comp, scores = RIVALS.map((n, i) => ({ name: n, score: Math.round((150000 - i * 16000) * (1 + Math.min(5, lvl) * 0.12) * (0.94 + Math.random() * 0.12) / 100) * 100 }));
        scores.push({ name: 'YOU', score: sc.total, you: true }); scores.sort((a, b) => b.score - a.score);
        r.table = scores; r.place = scores.findIndex((s) => s.you) + 1; r.win = r.place === 1;
        r.reward = [0, 12000, 7000, 4500, 3000, 2000, 1500, 1000, 800][r.place];
        r.title = r.place === 1 ? 'CHAMPION!' : 'PLACE ' + r.place + ' OF 8';
        if (r.win) { SAVE.wins.comp++; this.ach('champ'); }
        if (sc.total >= 100000) A.stat('driftking');
        const k = 'comp'; if (!SAVE.best[k] || sc.total > SAVE.best[k]) { SAVE.best[k] = sc.total; r.record = true; }
        this.overT = 4.5;
      } else {
        r.title = 'SESSION OVER';
      }
      if (this.mode !== 'ta' && this.mode !== 'comp') { const k = this.mode + ':' + map.id; if (sc.total > (SAVE.best[k] || 0)) { SAVE.best[k] = sc.total; if (sc.total > 0) r.record = true; } }
      if (r.reward) this.earn(r.reward);
      persist();
      this.result = r; this.screen = 'results'; this.focus = 0;
      if (r.win) A.sfx.win(); else if (this.mode !== 'free') A.sfx.lose();
    },
    // The competition's score goes on the jurtu leaderboard (the site's game over screen).
    toLeaderboard() {
      const r = this.result; this.overT = 0; this.again = 'comp';
      UD.sound.stop();
      A.over(r.score, 'Place ' + r.place + ' of 8 with ' + fmtN(r.score) + ' points.', r.place === 1 ? 'Champion!' : null);
    },

    /* ----- Drawing ----- */
    draw() {
      this.btns = []; this.listBox = null;
      const s = this.screen;
      if (s === 'loading' || !this.ready) return this.drawLoading();
      if (s === 'building') return this.drawBuilding();
      if (s === 'drive' || s === 'pause' || s === 'results') {
        const G = UD.gfx, cam = s === 'results' && this.mode !== 'free' ? 'cinema' : G.CAMS[this.camI];
        const cars = [{ car: this.car, model: this.model }, ...this.others];
        for (const o of this.simple) { o.g.position.set(o.car.x, o.car.z || 0, o.car.y); o.g.rotation.y = -o.car.h; }
        G.frame(ctx, { cars, player: cars[0], cam, dt: 1 / 60, paused: s !== 'drive' && s !== 'results', blur: SAVE.set.blur, speed: this.car.speed });
        this.watchLag();
        if (s === 'drive') this.drawHud();
        else if (s === 'pause') { this.drawHud(true); this.drawPause(); }
        else this.drawResults();
      } else this.drawMenu();
      this.drawToasts();
      if (TOUCH && innerHeight > innerWidth) { ctx.fillStyle = 'rgba(8,9,12,0.88)'; ctx.fillRect(0, 0, W, H); txt('TURN YOUR PHONE SIDEWAYS', W / 2, H / 2 - 10, FB(44), WHITE); txt('Ultimate Drift plays in landscape.', W / 2, H / 2 + 34, F(20), MUTED); }
    },
    // Slow devices: lower the picture quality by itself (AUTO graphics).
    watchLag() {
      const now = performance.now(); if (this.lastFrame) { const d = now - this.lastFrame; this.lagT += Math.min(d, 200); this.lagN++; } this.lastFrame = now;
      if (this.autoQ && this.lagN >= 120) { const avg = this.lagT / this.lagN; this.lagT = 0; this.lagN = 0; if (avg > 30 && UD.gfx.q > 0) { UD.gfx.setQuality(UD.gfx.q - 1); } }
    },
    drawLoading() {
      bg();
      logo(W / 2, 190, 1.2, 'center');
      const L = this.load || { done: 0, total: 1, text: 'LOADING' }, k = L.done / L.total;
      rr(W / 2 - 220, 300, 440, 10, 5, '#1c1e26'); rr(W / 2 - 220, 300, 440 * k, 10, 5, RED);
      txt(this.noGL ? '3D GRAPHICS ARE NOT AVAILABLE' : this.failed ? 'COULD NOT LOAD. CHECK YOUR CONNECTION AND REOPEN THE GAME.' : L.text + '  ' + Math.round(k * 100) + '%', W / 2, 344, F(16), this.noGL || this.failed ? RED : MUTED);
      if (this.noGL) txt('This game needs WebGL. Try another browser or turn on hardware acceleration.', W / 2, 376, F(15), MUTED);
      txt('TIP: ' + TIPS[Math.floor(performance.now() / 4000) % TIPS.length], W / 2, 470, F(15), '#c8ccd6');
    },
    drawBuilding() {
      bg(); const info = UD.MAP_LIST.find((m) => m.id === this.mapId);
      logo(60, 120, 0.7, 'left');
      txt('LOADING MAP', W / 2, 240, F(18), MUTED); txt(info.name, W / 2, 290, FB(52), WHITE);
      txt(this.title2(), W / 2, 330, F(18), RED);
      txt('TIP: ' + TIPS[Math.floor(performance.now() / 4000) % TIPS.length], W / 2, 470, F(15), '#c8ccd6');
    },

    /* ----- Menus ----- */
    drawMenu() {
      const s = this.screen, G = UD.gfx;
      // The car on the turntable behind every menu.
      let carId = SAVE.car, set = setupOf(carId);
      if (s === 'garage') { carId = UD.CARS[this.gsel ?? UD.CARS.findIndex((c) => c.id === SAVE.car)].id; set = setupOf(carId) || UD.defaultSetup(UD.carById(carId)); }
      if (s === 'custom' && this.preview) set = this.preview;
      const shift = s === 'title' ? -170 : s === 'garage' || s === 'custom' ? -200 : -250;
      G.drawGarage(ctx, this.carModel(carId, set), this.view.yaw, this.view.pitch, this.view.zoom, shift);
      ctx.fillStyle = 'rgba(8,9,12,0.35)'; ctx.fillRect(0, 0, W, H);
      const lg = ctx.createLinearGradient(0, 0, 520, 0); lg.addColorStop(0, 'rgba(8,9,12,0.92)'); lg.addColorStop(1, 'rgba(8,9,12,0)'); ctx.fillStyle = lg; ctx.fillRect(0, 0, 520, H);
      this['m_' + s]();
      // Money and reputation, top right.
      txt(fmtN(SAVE.money) + ' CR', W - 24, 36, F(20), WHITE, 'right'); txt('REP ' + fmtN(SAVE.rep), W - 24, 58, F(14), MUTED, 'right');
    },
    m_title() {
      logo(40, 74, 0.82, 'left');
      const items = [['PLAY', () => this.go('modes')], ['GARAGE', () => { this.gsel = UD.CARS.findIndex((c) => c.id === SAVE.car); this.go('garage'); }], ['CUSTOMIZE', () => { this.tab = 0; this.go('custom'); }],
        ['MAPS', () => { this.pickMode = 'free'; this.fromTitle = true; this.go('maps'); }], ['CHALLENGES', () => this.go('chal')], ['SETTINGS', () => { this.setFrom = 'title'; this.go('settings'); }], ['RECORDS', () => this.go('records')]];
      items.forEach(([l, act], i) => this.button(40, 150 + i * 50, 300, 42, l, act, { big: true }));
      const car = UD.carById(SAVE.car);
      txt(car.name, W - 40, H - 58, FB(34), WHITE, 'right'); txt(car.about, W - 40, H - 30, F(14), MUTED, 'right');
    },
    m_modes() {
      header('PLAY', 'Pick a way to play');
      MODES.forEach((m, i) => {
        const maps = m.maps === null ? UD.MAP_LIST.map((x) => x.id) : m.maps, open = m.id === 'chal' || maps.some((id) => this.mapOpen(id));
        this.button(40, 120 + i * 62, 420, 54, m.name, () => {
          this.pickMode = m.id; this.fromTitle = false;
          if (m.id === 'chal') this.go('chal');
          else if (maps.length === 1) this.start(m.id, maps[0]);
          else this.go('maps');
        }, { sub: open ? m.about : 'LOCKED: UNLOCK ' + UD.MAP_LIST.find((x) => x.id === maps[0]).name + ' FIRST', off: !open, why: 'Earn more REP to unlock that map.' });
      });
      this.button(40, H - 60, 140, 40, 'BACK', () => this.go('title'), { back: true });
    },
    m_maps() {
      const mode = MODES.find((m) => m.id === (this.pickMode || 'free'));
      header('MAPS', mode.name);
      const list = UD.MAP_LIST.filter((m) => mode.maps === null || mode.maps.includes(m.id));
      list.forEach((m, i) => {
        const open = this.mapOpen(m.id), tokens = (SAVE.secrets[m.id] || []).filter(Boolean).length;
        const best = SAVE.best[(mode.id === 'ta' ? 'ta:' : mode.id + ':') + m.id];
        const sub = !open ? 'LOCKED: ' + fmtN(m.rep) + ' REP NEEDED' : m.about + (best ? '   BEST ' + (mode.id === 'ta' ? fmtT(best) : fmtN(best)) : '') + (mode.id === 'free' ? '   TOKENS ' + tokens + '/3' : '');
        this.button(40, 120 + i * 62, 450, 54, m.name, () => this.start(mode.id, m.id), { sub, off: !open, why: 'Drift more to earn REP. ' + fmtN(m.rep - SAVE.rep) + ' to go.' });
      });
      this.button(40, H - 60, 140, 40, 'BACK', () => this.go(this.pickMode === 'free' && this.fromTitle !== false ? 'title' : 'modes'), { back: true });
    },
    m_chal() {
      header('DRIFT CHALLENGES', fmtN(Object.values(SAVE.chal).reduce((a, b) => a + b, 0)) + ' / ' + CHAL.length * 3 + ' STARS');
      this.listBox = { x: 30, y: 110, w: 480, h: H - 180 };
      clipList(this.listBox, () => {
        CHAL.forEach((c, i) => {
          const y = 116 + i * 58 - (this.scroll || 0), open = this.mapOpen(c.map), info = UD.MAP_LIST.find((m) => m.id === c.map), st = SAVE.chal[c.id] || 0;
          this.button(40, y, 460, 50, c.name, () => this.start('chal', c.map, c), { sub: open ? info.name + '  ·  ' + fmtN(c.reward) + ' CR  ·  ' + c.about : 'LOCKED: UNLOCK ' + info.name + ' (' + fmtN(info.rep) + ' REP)', off: !open, why: 'Earn REP to unlock ' + info.name + '.', stars: st, inList: true });
        });
      });
      this.scroll = clamp(this.scroll || 0, 0, Math.max(0, CHAL.length * 58 - this.listBox.h + 10));
      this.button(40, H - 60, 140, 40, 'BACK', () => this.go('title'), { back: true });
    },
    m_garage() {
      header('GARAGE', 'Pick a car. Drag to turn it, scroll or pinch to zoom.');
      if (this.gsel === undefined || this.gsel < 0) this.gsel = 0;
      this.listBox = { x: 30, y: 104, w: 330, h: H - 170 };
      clipList(this.listBox, () => {
        UD.CARS.forEach((c, i) => {
          const owned = !!SAVE.cars[c.id], y = 110 + i * 44 - (this.scroll || 0);
          this.button(40, y, 310, 38, c.name, () => { this.gsel = i; }, { right: owned ? (SAVE.car === c.id ? 'DRIVING' : 'OWNED') : fmtN(c.price) + ' CR', sel: this.gsel === i, inList: true });
        });
      });
      this.scroll = clamp(this.scroll || 0, 0, Math.max(0, UD.CARS.length * 44 - this.listBox.h + 8));
      const car = UD.CARS[this.gsel], owned = !!SAVE.cars[car.id], spec = UD.specOf(car, owned ? SAVE.cars[car.id] : null);
      // Stats on the right.
      const x = W - 330, y = 300;
      panel(x - 16, y - 46, 320, 214);
      txt(car.name, x, y - 16, FB(28), WHITE, 'left'); txt(car.about, x, y + 6, F(12), MUTED, 'left', 290);
      const top = Math.min(330, Math.round(Math.cbrt(spec.hp * 745.7 * (1 + spec.boostMax * 0.3) / (0.5 * 1.2 * spec.cda * 2.2)) * 3.6 * 0.92));
      bar(x, y + 30, 'POWER', fmtN(spec.hp * (1 + spec.boostMax * 0.3)) + ' HP', spec.hp * (1 + spec.boostMax * 0.3) / 900);
      bar(x, y + 58, 'WEIGHT', fmtN(spec.mass) + ' KG', spec.mass / 1800);
      bar(x, y + 86, 'GRIP', (spec.muR * 100).toFixed(0), (spec.muR - 0.8) / 0.5);
      bar(x, y + 114, 'ENGINE', { i4: 'INLINE 4', i6: 'INLINE 6', v6: 'V6', v8: 'V8', rot: 'ROTARY' }[car.eng] + (car.boost ? ' TURBO' : ''), car.redline / 9500);
      bar(x, y + 142, 'TOP SPEED', top + ' KM/H', top / 330);
      if (owned) this.button(W - 346, H - 60, 150, 42, SAVE.car === car.id ? 'SELECTED' : 'SELECT', () => { SAVE.car = car.id; persist(); }, { accent: SAVE.car !== car.id });
      else this.button(W - 346, H - 60, 150, 42, 'BUY ' + fmtN(car.price), () => { if (this.pay(car.price)) { SAVE.cars[car.id] = UD.defaultSetup(car); SAVE.car = car.id; persist(); this.ach('buy'); this.toast(car.name + ' IS YOURS', GOLD, 2, true); } }, { accent: true, off: SAVE.money < car.price, why: 'Not enough credits yet. Drift to earn more.' });
      this.button(W - 186, H - 60, 160, 42, 'CUSTOMIZE', () => { if (!owned) return; SAVE.car = car.id; persist(); this.tab = 0; this.go('custom'); }, { off: !owned, why: 'Buy this car first.' });
      this.button(40, H - 60, 140, 40, 'BACK', () => this.go('title'), { back: true });
    },
    m_custom() {
      const car = UD.carById(SAVE.car), set = SAVE.cars[car.id];
      header('CUSTOMIZE', car.name);
      const tabs = ['PAINT', 'WHEELS', 'PARTS', 'TUNING'];
      tabs.forEach((t, i) => this.button(40 + i * 112, 104, 104, 34, t, () => { this.tab = i; this.scroll = 0; }, { sel: this.tab === i, small: true }));
      this.preview = null;
      const y0 = 156;
      if (this.tab === 0) {
        txt('COLOUR', 40, y0 + 4, F(14), MUTED, 'left');
        UD.PAINTS.forEach((p, i) => this.swatch(40 + (i % 7) * 62, y0 + 18 + Math.floor(i / 7) * 62, 52, p, set.paint === p, () => { set.paint = p; persist(); }));
        txt('FINISH', 40, y0 + 162, F(14), MUTED, 'left');
        const fp = [0, 600, 0, 1500];
        UD.FINISH.forEach((f, i) => this.button(40 + i * 108, y0 + 176, 100, 36, f, () => { if (set.finish === i) return; const own = (set.owned.fin || [0, 2]).includes(i); if (own || this.pay(fp[i])) { set.owned.fin = [...new Set([...(set.owned.fin || [0, 2]), i])]; set.finish = i; persist(); } }, { sel: set.finish === i, small: true, right2: (set.owned.fin || [0, 2]).includes(i) || !fp[i] ? '' : fmtN(fp[i]) }));
      } else if (this.tab === 1) {
        txt('RIMS', 40, y0 + 4, F(14), MUTED, 'left');
        UD.RIMS.forEach((r, i) => { const own = set.owned.rims.includes(i); this.button(40, y0 + 16 + i * 44, 300, 38, r.name, () => { if (!own && !this.pay(r.price)) return; if (!own) set.owned.rims.push(i); set.rim = i; persist(); }, { sel: set.rim === i, right: own ? (set.rim === i ? 'FITTED' : 'OWNED') : fmtN(r.price) + ' CR' }); });
        txt('RIM COLOUR', 40, y0 + 250, F(14), MUTED, 'left');
        UD.RIM_COLORS.forEach((c, i) => this.swatch(40 + i * 58, y0 + 262, 48, c, set.rimColor === i, () => { set.rimColor = i; persist(); }));
      } else if (this.tab === 2) {
        Object.entries(UD.PARTS).forEach(([k, p], j) => {
          const y = y0 + j * 84;
          txt(p.name, 40, y + 6, F(15), WHITE, 'left'); txt(p.about, 40, y + 24, F(11), MUTED, 'left');
          p.levels.forEach((lv, i) => {
            const own = set.owned[k] >= i;
            this.button(40 + i * 112, y + 34, 104, 38, lv, () => { if (!own) { if (i > set.owned[k] + 1) { this.toast('BUY ' + p.levels[set.owned[k] + 1] + ' FIRST', RED); return; } if (!this.pay(p.price[i])) return; set.owned[k] = i; } set[k] = i; persist(); if (['engine', 'turbo', 'tyres', 'suspension'].every((q) => set.owned[q] === 3)) this.ach('built'); },
              { sel: set[k] === i, small: true, right2: own ? '' : fmtN(p.price[i]) });
          });
        });
      } else {
        Object.entries(UD.TUNE).forEach(([k, t], j) => {
          const y = y0 + j * 84;
          txt(t.name, 40, y + 6, F(15), WHITE, 'left'); txt(t.about, 40, y + 24, F(11), MUTED, 'left');
          t.steps.forEach((st, i) => this.button(40 + i * 150, y + 34, 140, 38, st, () => { set[k] = i; persist(); }, { sel: set[k] === i, small: true }));
        });
      }
      this.button(40, H - 60, 140, 40, 'BACK', () => this.go('title'), { back: true });
      this.button(196, H - 60, 160, 40, 'GARAGE', () => { this.gsel = UD.CARS.findIndex((c) => c.id === SAVE.car); this.go('garage'); });
    },
    m_settings() {
      header('SETTINGS', 'Saved in this browser');
      const s = SAVE.set;
      const rows = [
        ['GRAPHICS', ['AUTO', 'LOW', 'MEDIUM', 'HIGH'][s.quality + 1], () => { s.quality = s.quality >= 2 ? -1 : s.quality + 1; this.applyQuality(); }],
        ['MOTION BLUR', s.blur ? 'ON' : 'OFF', () => { s.blur = s.blur ? 0 : 1; }],
        ['GEARBOX', s.gearbox ? 'MANUAL (SHIFT/E UP, CTRL/Q DOWN)' : 'AUTOMATIC', () => { s.gearbox = s.gearbox ? 0 : 1; }],
        ['DRIFT ASSIST', ['OFF (EXPERT)', 'NORMAL', 'HIGH'][s.assist], () => { s.assist = (s.assist + 1) % 3; }],
        ['TIME OF DAY', TIMES[s.time].name, () => { s.time = (s.time + 1) % TIMES.length; }],
        ['WEATHER', WEATHERS[s.weather], () => { s.weather = (s.weather + 1) % 4; }],
        ['CAMERA', CAM_NAMES[['chase', 'close', 'hood', 'cockpit', 'cinema'][s.cam]], () => { s.cam = (s.cam + 1) % 5; this.camI = s.cam; }],
        ['VOLUME', s.vol + ' / 10', () => { s.vol = (s.vol + 1) % 11; UD.sound.vol = s.vol / 10; }],
      ];
      rows.forEach(([l, v, act], i) => this.button(40, 108 + i * 45, 460, 39, l, () => { act(); persist(); }, { right: v, small: true }));
      this.button(196, H - 60, 304, 40, this.confirmWipe ? 'TAP AGAIN TO ERASE ALL' : 'RESET SAVE', () => { if (this.confirmWipe) { SAVE = blankSave(); for (const id of ['hachi', 'kaizen']) SAVE.cars[id] = UD.defaultSetup(UD.carById(id)); persist(); this.confirmWipe = false; this.toast('PROGRESS ERASED', RED); } else { this.confirmWipe = true; setTimeout(() => { this.confirmWipe = false; }, 3000); } }, { small: true, danger: true });
      this.button(40, H - 60, 140, 40, 'BACK', () => this.go(this.setFrom === 'pause' ? 'pause' : 'title'), { back: true });
    },
    m_records() {
      header('RECORDS', 'Personal bests and achievements');
      panel(30, 104, 440, H - 180);
      let y = 132;
      const line = (a, b) => { txt(a, 48, y, F(13), MUTED, 'left'); txt(b, 452, y, F(13), WHITE, 'right'); y += 22; };
      line('DRIFT COMPETITION', SAVE.best.comp ? fmtN(SAVE.best.comp) : '-');
      line('TOUGE BATTLE WINS', String(SAVE.wins.touge)); line('COMPETITION WINS', String(SAVE.wins.comp));
      UD.MAP_LIST.forEach((m) => line(m.name, 'CHAIN ' + (SAVE.best['chain:' + m.id] ? fmtN(SAVE.best['chain:' + m.id]) : '-') + '   LAP ' + (SAVE.best['ta:' + m.id] ? fmtT(SAVE.best['ta:' + m.id]) : '-')));
      line('TOTAL EARNED', fmtN(SAVE.earned) + ' CR'); line('REP', fmtN(SAVE.rep));
      txt('The Drift Competition posts to the jurtu leaderboard.', 48, y + 8, F(12), MUTED, 'left');
      const got = ACH.filter((a) => SAVE.ach[a[0]]).length;
      panel(488, 102, 456, 392);
      txt('ACHIEVEMENTS ' + got + '/' + ACH.length, 500, 124, F(14), WHITE, 'left');
      ACH.forEach((a, i) => { const x = 500 + (i % 2) * 222, yy = 140 + Math.floor(i / 2) * 38, on = SAVE.ach[a[0]]; rr(x, yy, 212, 32, 6, on ? 'rgba(255,42,74,0.22)' : 'rgba(20,22,28,0.8)'); txt(a[1], x + 10, yy + 14, F(12), on ? WHITE : '#5d6270', 'left'); txt(a[2], x + 10, yy + 27, F(9, 400), on ? '#d0d4de' : '#4a4f5c', 'left'); });
      this.button(40, H - 60, 140, 40, 'BACK', () => this.go('title'), { back: true });
    },
    // A button: drawn now, pressed by a tap or Enter.
    button(x, y, w, h, label, act, o = {}) {
      const b = { x, y, w, h, act, back: o.back, off: o.off, why: o.why };
      if (o.inList && this.listBox && (y < this.listBox.y - 2 || y + h > this.listBox.y + this.listBox.h + 2)) { if (y + h < this.listBox.y || y > this.listBox.y + this.listBox.h) return; }
      this.btns.push(b);
      const foc = this.btns.length - 1 === this.focus && !TOUCH;
      const fill = o.sel ? 'rgba(255,42,74,0.28)' : o.accent ? RED : o.danger ? 'rgba(120,16,28,0.6)' : 'rgba(18,20,27,0.86)';
      rr(x, y, w, h, 8, fill);
      ctx.strokeStyle = foc ? WHITE : o.sel ? RED : 'rgba(255,255,255,0.09)'; ctx.lineWidth = foc ? 2 : 1; rrPath(x + 0.5, y + 0.5, w - 1, h - 1, 8); ctx.stroke();
      if (foc || o.sel) { ctx.fillStyle = RED; ctx.fillRect(x, y + 8, 3, h - 16); }
      const col = o.off ? '#5d6270' : WHITE;
      if (o.sub) { txt(label, x + 16, y + h / 2 - 5, o.big ? FB(22) : F(17), col, 'left'); txt(o.sub, x + 16, y + h / 2 + 14, F(11, 400), o.off ? '#4a4f5c' : MUTED, 'left', w - 30); }
      else if (o.big) txt(label, x + 18, y + h / 2 + 8, FB(24), col, 'left');
      else txt(label, o.right ? x + 14 : x + w / 2, y + h / 2 + 5, F(o.small ? 14 : 16), col, o.right ? 'left' : 'center', w - 20);
      if (o.right) txt(o.right, x + w - 14, y + h / 2 + 5, F(13), o.sel ? WHITE : MUTED, 'right');
      if (o.right2) txt(o.right2, x + w - 8, y + 12, F(10), GOLD, 'right');
      if (o.stars !== undefined) for (let i = 0; i < 3; i++) star(x + w - 60 + i * 18, y + 16, 7, i < o.stars ? GOLD : '#3a3e4a');
    },
    swatch(x, y, s, col, sel, act) {
      this.btns.push({ x, y, w: s, h: s, act });
      const foc = this.btns.length - 1 === this.focus && !TOUCH;
      rr(x, y, s, s, 8, col); ctx.strokeStyle = sel ? RED : foc ? WHITE : 'rgba(255,255,255,0.2)'; ctx.lineWidth = sel || foc ? 3 : 1; rrPath(x, y, s, s, 8); ctx.stroke();
    },

    /* ----- The HUD while driving ----- */
    drawHud(dim) {
      const c = this.car, sc = this.sc, kmh = c.speed * 3.6, touch = TOUCH || this.touchy;
      const lg = ctx.createLinearGradient(0, 0, 0, 90); lg.addColorStop(0, 'rgba(6,7,10,0.55)'); lg.addColorStop(1, 'rgba(6,7,10,0)'); ctx.fillStyle = lg; ctx.fillRect(0, 0, W, 90);
      // Top left: car, mode and clock.
      txt(this.spec.name, 20, 30, FB(22), WHITE, 'left');
      txt(this.title2() + ' · ' + UD.MAP_LIST.find((m) => m.id === this.map.id).name, 20, 50, F(12), MUTED, 'left');
      let clock = '';
      if (this.left > 0 || this.mode === 'comp' || (this.chal && this.chal.time)) clock = fmtT(this.left);
      else if (this.mode === 'ta' || this.mode === 'touge' || (this.chal && (this.chal.type === 'run'))) clock = fmtT(this.mode === 'ta' && this.map.route.sp.closed ? this.runT - this.lapT : this.runT);
      if (clock) txt(clock, 20, 82, FB(28), this.left > 0 && this.left < 10 ? RED : WHITE, 'left');
      let goal = '';
      const ch = this.chal;
      if (this.mode === 'ta' && this.map.route.sp.closed) goal = 'LAP ' + Math.min(3, this.laps + 1) + '/3  ·  CP ' + this.cp + '/' + this.cps + (isFinite(this.best) ? '  ·  BEST ' + fmtT(this.best) : '');
      else if (this.mode === 'tandem') goal = 'LAP ' + Math.min(2, this.laps + 1) + '/2  ·  GAP ' + (this.bot ? Math.round(Math.hypot(this.bot.x - c.x, this.bot.y - c.y)) + ' M' : '');
      else if (this.mode === 'touge') goal = (this.prog || 0) > this.bot.s ? 'YOU LEAD' : 'RIVAL AHEAD ' + Math.round(this.bot.s - (this.prog || 0)) + ' M';
      else if (ch) goal = ({ score: fmtN(sc.total) + ' / ' + fmtN(ch.target), zones: this.zonesHit + ' / ' + ch.target + ' ZONES', chaintime: sc.chainT.toFixed(1) + ' / ' + ch.target + ' S', donut: this.donut + ' / ' + ch.target, speed: Math.round(this.topKmh) + ' / ' + ch.target + ' KM/H', angle: this.angleT.toFixed(1) + ' / ' + ch.target + ' S OVER 55°', zonescore: fmtN(this.zoneScore) + ' / ' + fmtN(ch.target), run: 'UNDER ' + fmtT(ch.target), runscore: fmtN(sc.total) + ' / ' + fmtN(ch.target), secrets: this.tokens.filter(Boolean).length + ' / 3 TOKENS' })[ch.type];
      else if (this.mode === 'free') goal = 'TOKENS ' + this.tokens.filter(Boolean).length + '/3  ·  +' + fmtN(this.moneyRun) + ' CR THIS SESSION';
      if (goal) txt(goal, 20, clock ? 104 : 80, F(13), '#d6dae4', 'left');
      // Top middle: score, chain and multiplier.
      txt(fmtN(sc.total), W / 2, 40, FB(34), WHITE);
      if (sc.active) {
        const k = 1 + Math.sin(this.t * 10) * 0.03 * sc.mult;
        txt('+' + fmtN(sc.chain), W / 2, 78, FB(26 * k), sc.close ? GOLD : '#7dff9a');
        const mx = W / 2 + 120; ctx.beginPath(); ctx.arc(mx, 66, 22, 0, TAU); ctx.fillStyle = 'rgba(10,11,16,0.75)'; ctx.fill();
        ctx.beginPath(); ctx.arc(mx, 66, 22, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(sc.multT / 2.5, 0, 1)); ctx.strokeStyle = RED; ctx.lineWidth = 4; ctx.stroke();
        txt('x' + sc.mult, mx, 74, FB(20), WHITE);
        txt(Math.round(Math.abs(c.beta) * 57.3) + '°', W / 2 - 120, 74, FB(22), BLUE);
        const gk = clamp(sc.grace / 1.25, 0, 1); if (!sc.drifting) { rr(W / 2 - 60, 88, 120, 4, 2, 'rgba(255,255,255,0.15)'); rr(W / 2 - 60, 88, 120 * gk, 4, 2, RED); }
        if (sc.tandem > 0) txt('TANDEM x' + (1 + sc.tandem).toFixed(1), W / 2, 108, F(14), GOLD);
      }
      // Top right: buttons (touch), minimap.
      if (touch) { const icons = ['↺', '◉', 'II']; for (let i = 0; i < 3; i++) { const x = W - 210 + i * 70 + 6; rr(x, 10, 58, 50, 10, 'rgba(10,11,16,0.6)'); txt(icons[i], x + 29, 44, F(22), WHITE); } }
      this.drawMinimap(W - 190, touch ? 70 : 14, 176);
      // Bottom: speed, revs, gear, boost, handbrake.
      const gx = touch ? W / 2 : W - 140, gy = H - 86;
      this.gauge(gx, gy, c);
      if (touch && !dim) this.drawTouch();
      if (dim) { ctx.fillStyle = 'rgba(6,7,10,0.55)'; ctx.fillRect(0, 0, W, H); }
    },
    gauge(x, y, c) {
      const s = c.spec, k = clamp(c.rpm / (s.redline * 1.05), 0, 1), a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
      ctx.beginPath(); ctx.arc(x, y, 70, 0, TAU); ctx.fillStyle = 'rgba(8,9,13,0.72)'; ctx.fill();
      ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(255,255,255,0.1)'; ctx.beginPath(); ctx.arc(x, y, 60, a0, a1); ctx.stroke();
      const red = a0 + (a1 - a0) * (s.redline * 0.9) / (s.redline * 1.05);
      ctx.strokeStyle = 'rgba(255,42,74,0.35)'; ctx.beginPath(); ctx.arc(x, y, 60, red, a1); ctx.stroke();
      ctx.strokeStyle = c.rpm > s.redline * 0.9 ? RED : WHITE; ctx.beginPath(); ctx.arc(x, y, 60, a0, a0 + (a1 - a0) * k); ctx.stroke();
      for (let i = 0; i <= Math.floor(s.redline / 1000); i++) { const a = a0 + (a1 - a0) * (i * 1000) / (s.redline * 1.05); ctx.fillStyle = MUTED; ctx.fillRect(x + Math.cos(a) * 48 - 1, y + Math.sin(a) * 48 - 1, 2, 2); }
      const kmh = Math.round(c.speed * 3.6);
      txt(String(kmh), x, y + 8, FB(36), WHITE); txt('KM/H', x, y + 26, F(11), MUTED);
      const g = c.gear === -1 ? 'R' : c.gear === 0 ? 'N' : String(c.gear);
      txt(g, x, y - 22, FB(24), c.limiter ? RED : BLUE);
      if (s.boostMax > 0) { rr(x - 34, y + 38, 68, 5, 2, 'rgba(255,255,255,0.12)'); rr(x - 34, y + 38, 68 * clamp(c.boost / s.boostMax, 0, 1), 5, 2, BLUE); txt('BOOST', x, y + 56, F(9), MUTED); }
      // Handbrake light.
      ctx.beginPath(); ctx.arc(x + 58, y - 52, 13, 0, TAU); ctx.fillStyle = c.hand ? RED : 'rgba(20,22,28,0.85)'; ctx.fill(); txt('HB', x + 58, y - 48, F(10), c.hand ? WHITE : '#5d6270');
      if (SAVE.set.gearbox === 1) txt('MANUAL', x - 58, y - 48, F(9), MUTED);
    },
    drawTouch() {
      const held = (b) => { for (const f of this.fingers.values()) if (f.b === b) return true; return false; };
      const pad = (x, y, w, h, label, b, col) => { rr(x, y, w, h, 16, held(b) ? (col || 'rgba(255,42,74,0.55)') : 'rgba(10,11,16,0.45)'); ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2; rrPath(x, y, w, h, 16); ctx.stroke(); txt(label, x + w / 2, y + h / 2 + 9, FB(26), WHITE); };
      pad(14, 330, 110, 196, '◀', 'left'); pad(136, 330, 110, 196, '▶', 'right');
      pad(W - 126, 310, 112, 216, 'GAS', 'gas', 'rgba(60,220,120,0.5)');
      pad(W - 252, 418, 112, 108, 'BRAKE', 'brake'); pad(W - 252, 310, 112, 96, 'HAND', 'hand', 'rgba(79,184,255,0.55)');
    },
    drawMinimap(x, y, s) {
      const map = this.map, b = map.box, sc = Math.min(s / (b.x1 - b.x0), s / (b.y1 - b.y0)), ox = x + (s - (b.x1 - b.x0) * sc) / 2, oy = y + (s - (b.y1 - b.y0) * sc) / 2;
      if (!this.minimap) {
        const cv = document.createElement('canvas'); cv.width = s * 2; cv.height = s * 2; const g = cv.getContext('2d'); g.scale(2, 2);
        const P = (px, py) => [(px - b.x0) * sc + (s - (b.x1 - b.x0) * sc) / 2, (py - b.y0) * sc + (s - (b.y1 - b.y0) * sc) / 2];
        g.fillStyle = 'rgba(70,74,86,0.9)';
        map.areas.forEach((a) => { g.save(); const [cx, cy] = P(a.x, a.y); g.translate(cx, cy); g.rotate(a.a || 0); if (a.r) { g.beginPath(); g.arc(0, 0, a.r * sc, 0, TAU); g.fill(); } else g.fillRect(-a.w * sc / 2, -a.d * sc / 2, a.w * sc, a.d * sc); g.restore(); });
        if (map.paved) { const [x0, y0] = P(b.x0, b.y0); g.fillRect(x0, y0, (b.x1 - b.x0) * sc, (b.y1 - b.y0) * sc); }
        g.lineCap = g.lineJoin = 'round';
        map.roads.forEach((rd) => { g.strokeStyle = 'rgba(90,94,108,1)'; g.lineWidth = Math.max(2, rd.w * 2 * sc); g.beginPath(); rd.sp.pts.forEach((p, i) => { const [px, py] = P(p.x, p.y); i ? g.lineTo(px, py) : g.moveTo(px, py); }); if (rd.sp.closed) g.closePath(); g.stroke(); });
        g.fillStyle = 'rgba(20,22,28,0.95)';
        map.boxes.forEach((o) => { g.save(); const [cx, cy] = P(o.x, o.y); g.translate(cx, cy); g.rotate(o.a || 0); g.fillRect(-o.w * sc / 2, -o.d * sc / 2, o.w * sc, o.d * sc); g.restore(); });
        g.strokeStyle = 'rgba(255,42,74,0.55)'; g.lineWidth = 1.2; g.beginPath(); map.route.sp.pts.forEach((p, i) => { const [px, py] = P(p.x, p.y); i ? g.lineTo(px, py) : g.moveTo(px, py); }); if (map.route.sp.closed) g.closePath(); g.stroke();
        this.minimap = cv;
      }
      rr(x - 6, y - 6, s + 12, s + 12, 10, 'rgba(8,9,13,0.6)');
      ctx.drawImage(this.minimap, x, y, s, s);
      const dot = (o, col, r) => { const px = ox + (o.x - b.x0) * sc, py = oy + (o.y - b.y0) * sc; ctx.save(); ctx.translate(px, py); ctx.rotate(o.h); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(r * 1.4, 0); ctx.lineTo(-r, -r); ctx.lineTo(-r * 0.5, 0); ctx.lineTo(-r, r); ctx.closePath(); ctx.fill(); ctx.restore(); };
      for (const o of this.simple) dot(o.car, 'rgba(200,204,214,0.8)', 2.5);
      if (this.bot) dot(this.bot, GOLD, 4);
      dot(this.car, WHITE, 5);
    },
    drawToasts() {
      let y = this.screen === 'drive' ? 150 : 110, yb = 210;
      if (this.screen === 'results') { y = 512; yb = -1; }
      for (const t of this.toasts) {
        if (yb < 0 && y > H - 4) break;
        const a = clamp(t.life / 0.3, 0, 1) * clamp((t.max - t.life) / 0.12, 0, 1);
        ctx.globalAlpha = a;
        if (t.big && yb >= 0) { txt(t.text, W / 2, yb, FB(30), t.col); yb += 40; } else { txt(t.text, W / 2, y, F(17), t.col); y += 26; }
        ctx.globalAlpha = 1;
      }
    },
    drawPause() {
      panel(W / 2 - 200, 110, 400, 330);
      txt('PAUSED', W / 2, 150, FB(32), WHITE);
      const s = SAVE.set;
      const items = [['RESUME', () => this.resume()], ['RESTART', () => this.start(this.mode, this.mapId, this.chal)],
        ['CAMERA: ' + CAM_NAMES[UD.gfx.CAMS[this.camI]], () => this.nextCam()], ['ASSIST: ' + ['OFF', 'NORMAL', 'HIGH'][s.assist] + '   GEARS: ' + (s.gearbox ? 'MANUAL' : 'AUTO'), () => { if (s.assist === 2) { s.assist = 0; s.gearbox = s.gearbox ? 0 : 1; } else s.assist++; persist(); }],
        [this.mode === 'free' ? 'END SESSION' : 'QUIT TO MENU', () => { if (this.mode === 'free') this.finish('end'); else this.go('title'); }]];
      items.forEach(([l, act], i) => this.button(W / 2 - 170, 176 + i * 50, 340, 42, l, act, { small: true }));
      txt('P resumes · Esc leaves the game', W / 2, 432, F(11), MUTED);
    },
    drawResults() {
      const r = this.result;
      ctx.fillStyle = 'rgba(6,7,10,0.6)'; ctx.fillRect(0, 0, W, H);
      panel(W / 2 - 300, 50, 600, 440);
      txt(r.title, W / 2, 100, FB(38), r.win || this.mode === 'free' ? WHITE : RED);
      if (r.stars) for (let i = 0; i < 3; i++) star(W / 2 - 40 + i * 40, 132, 14, i < r.stars ? GOLD : '#3a3e4a');
      let y = r.stars ? 172 : 140;
      for (const l of r.lines) { txt(l, W / 2, y, F(13), MUTED, 'center', 560); y += 22; }
      if (r.table) {
        r.table.forEach((s, i) => { const yy = y + 4 + i * 24; rr(W / 2 - 200, yy - 16, 400, 22, 4, s.you ? 'rgba(255,42,74,0.3)' : 'rgba(255,255,255,0.03)'); txt((i + 1) + '. ' + s.name, W / 2 - 186, yy, F(14), s.you ? WHITE : '#c4c8d2', 'left'); txt(fmtN(s.score), W / 2 + 186, yy, F(14), WHITE, 'right'); });
        y += r.table.length * 24 + 14;
        txt('Opening the leaderboard...', W / 2, y + 6, F(12), MUTED);
      } else {
        const stat = (a, b, yy) => { txt(a, W / 2 - 200, yy, F(14), MUTED, 'left'); txt(b, W / 2 + 200, yy, F(16), WHITE, 'right'); };
        stat('DRIFT POINTS', fmtN(r.score) + (r.record ? '  NEW BEST' : ''), y + 10);
        stat('BEST CHAIN', fmtN(r.best) + '  (x' + r.mult + ')', y + 38);
        stat('MAX ANGLE', Math.round(r.angle) + '°', y + 66);
        stat('TOP SPEED', Math.round(r.top) + ' KM/H', y + 94);
        stat('CREDITS EARNED', '+' + fmtN(r.money + r.reward) + ' CR', y + 122);
        if (r.reward) txt('REWARD +' + fmtN(r.reward) + ' CR', W / 2, y + 156, F(15), GOLD);
      }
      if (!r.table) {
        this.button(W / 2 - 250, 420, 160, 44, 'RETRY', () => this.start(this.mode, this.mapId, this.chal), { accent: true });
        this.button(W / 2 - 80, 420, 160, 44, 'GARAGE', () => { this.gsel = UD.CARS.findIndex((c) => c.id === SAVE.car); this.go('garage'); });
        this.button(W / 2 + 90, 420, 160, 44, 'MENU', () => this.go('title'));
      }
    },
  };

  /* ---------- Drawing helpers ---------- */
  const TIPS = ['Tap the handbrake (Space) to throw the car sideways, then hold the throttle.', 'Lifting off the throttle straightens the car.',
    'Steer into the turn for more angle, away from it for less.', 'Drift close to walls for PROXIMITY points.', 'Switch sides without stopping for a TRANSITION bonus.',
    'Drift tyres slide more and smoke more.', 'Each map hides three golden tokens.', 'C changes the camera. Try the cockpit view.', 'Rain makes the road slippery and shiny.'];
  function txt(s, x, y, font, col, align = 'center', maxW) { ctx.font = font; ctx.fillStyle = col; ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; if (maxW) ctx.fillText(s, x, y, maxW); else ctx.fillText(s, x, y); }
  function rrPath(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function rr(x, y, w, h, r, col) { if (w <= 0) return; rrPath(x, y, w, h, Math.min(r, w / 2, h / 2)); ctx.fillStyle = col; ctx.fill(); }
  function panel(x, y, w, h) { rr(x, y, w, h, 14, 'rgba(10,11,16,0.86)'); ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 1; rrPath(x + 0.5, y + 0.5, w - 1, h - 1, 14); ctx.stroke(); }
  function bg() { const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#0b0c12'); g.addColorStop(1, '#15070c'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.strokeStyle = 'rgba(255,42,74,0.08)'; ctx.lineWidth = 1; for (let x = -H; x < W; x += 28) { ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x + H, 0); ctx.stroke(); } }
  function logo(x, y, k, align) {
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
    ctx.font = FB(60); ctx.textAlign = align; ctx.fillStyle = WHITE; ctx.fillText('ULTIMATE', 0, 0);
    ctx.fillStyle = RED; ctx.fillText('DRIFT', align === 'center' ? 0 : 0, 56);
    const w = ctx.measureText('ULTIMATE').width, x0 = align === 'center' ? -w / 2 : 0;
    ctx.fillStyle = BLUE; ctx.fillRect(x0, 72, w * 0.4, 4); ctx.fillStyle = WHITE; ctx.fillRect(x0 + w * 0.44, 72, w * 0.12, 4);
    ctx.restore();
  }
  function header(t, sub) { txt(t, 40, 62, FB(40), WHITE, 'left'); txt(sub, 40, 88, F(14), MUTED, 'left'); ctx.fillStyle = RED; ctx.fillRect(40, 70, 60, 3); }
  function bar(x, y, label, val, k) { txt(label, x, y, F(11), MUTED, 'left'); txt(val, x + 290, y, F(12), WHITE, 'right'); rr(x, y + 6, 290, 5, 2, 'rgba(255,255,255,0.1)'); rr(x, y + 6, 290 * clamp(k, 0.03, 1), 5, 2, RED); }
  function star(x, y, r, col) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); } ctx.closePath(); ctx.fillStyle = col; ctx.fill(); }
  function clipList(b, draw) { ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip(); draw(); ctx.restore(); }
  // City traffic: simple boxy cars.
  let trafficParts = null;
  function trafficModel(tint) {
    const X = THREE;
    if (!trafficParts) {
      const body = new X.BoxGeometry(4.3, 0.8, 1.75); body.translate(0, 0.65, 0);
      const cab = new X.BoxGeometry(2.3, 0.6, 1.55); cab.translate(-0.2, 1.33, 0);
      const wh = new X.CylinderGeometry(0.32, 0.32, 1.8, 10); wh.rotateX(Math.PI / 2);
      trafficParts = { body, cab, wh, glass: new X.MeshStandardMaterial({ color: '#121822', roughness: 0.1, metalness: 0.5 }), tyre: new X.MeshStandardMaterial({ color: '#111', roughness: 0.9 }),
        lamp: new X.MeshStandardMaterial({ color: '#fff', emissive: '#fff2c8', emissiveIntensity: 2 }), tail: new X.MeshStandardMaterial({ color: '#600', emissive: '#ff2020', emissiveIntensity: 1.5 }),
        pal: ['#c9ccd2', '#1c1d22', '#8e1a22', '#264a8a', '#e6e2d8', '#d8b02a', '#2f5d3a', '#e9e9ea'].map((c) => new X.MeshPhysicalMaterial({ color: c, roughness: 0.35, metalness: 0.3, clearcoat: 1 })) };
    }
    const P = trafficParts, g = new X.Group();
    const b = new X.Mesh(P.body, P.pal[tint % 8]); b.castShadow = true; g.add(b);
    g.add(new X.Mesh(P.cab, P.glass));
    for (const x of [1.35, -1.35]) { const w = new X.Mesh(P.wh, P.tyre); w.position.set(x, 0.32, 0); g.add(w); }
    for (const z of [-0.6, 0.6]) { const l = new X.Mesh(new X.BoxGeometry(0.05, 0.14, 0.3), P.lamp); l.position.set(2.16, 0.75, z); g.add(l); const t = new X.Mesh(new X.BoxGeometry(0.05, 0.14, 0.3), P.tail); t.position.set(-2.16, 0.78, z); g.add(t); }
    return g;
  }

  /* ---------- Fingers, the mouse and the wheel ---------- */
  const cv = document.getElementById('cv');
  if (cv && !window.DK_NO_DOM) {
    const mine = () => { const c = A.current(); return c && c.id === 'drift' && A.playing(); };
    const toGame = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; };
    cv.addEventListener('pointerdown', (e) => { if (!mine()) return; if (e.pointerType === 'touch') game.touchy = true; try { cv.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } game.touch('down', e.pointerId, toGame(e)); });
    cv.addEventListener('pointermove', (e) => { if (mine() && game.fingers.has(e.pointerId)) game.touch('move', e.pointerId, toGame(e)); });
    const up = (e) => { if (game.fingers.has(e.pointerId)) game.touch('up', e.pointerId, toGame(e)); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { if (!mine() || game.screen === 'drive') return; e.preventDefault(); game.wheel(e.deltaY); }, { passive: false });
    cv.style.touchAction = 'none';
  }

  if (typeof location !== 'undefined' && /[?&]dktest/.test(location.search)) { window.DK = game; game._CHAL = CHAL; window.UDx = () => UD; }
  A.register('drift', game);
  boot(game); // Start downloading right away, while the site shows the game screen.
})();
