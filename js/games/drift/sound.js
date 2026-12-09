/* Ultimate Drift: all the sounds, made live with Web Audio (no sound files). Each car's engine is built from its type:
   an inline four buzzes, a six is smoother, a V8 burbles, the rotary screams. The pitch follows the revs, the tone
   opens up with the throttle. On top: the turbo's whistle and blow-off valve, exhaust pops, tyre screech that grows
   with the slide, wind with speed, gear changes, the handbrake, hits, and a quiet background for each place. */
(() => {
  const UD = window.UD, { clamp, lerp } = UD.util;
  const S = UD.sound = { on: false };
  let ac, master, noiseBuf;
  const ENG = { // fires per revolution, wave mix, filter brightness, burble
    i4: { fire: 2, a: 'sawtooth', b: 'square', mixB: 0.35, bright: 1, burble: 0 },
    i6: { fire: 3, a: 'sawtooth', b: 'sawtooth', mixB: 0.5, bright: 1.25, burble: 0 },
    v6: { fire: 3, a: 'sawtooth', b: 'square', mixB: 0.45, bright: 1.1, burble: 0.15 },
    v8: { fire: 4, a: 'sawtooth', b: 'square', mixB: 0.6, bright: 0.75, burble: 0.5 },
    rot: { fire: 2, a: 'square', b: 'sawtooth', mixB: 0.7, bright: 1.6, burble: 0 },
  };
  function noise() {
    const n = ac.createBufferSource(); n.buffer = noiseBuf; n.loop = true; n.start(); return n;
  }
  function voice(dest) {
    const v = {};
    v.o1 = ac.createOscillator(); v.o2 = ac.createOscillator(); v.sub = ac.createOscillator(); v.sub.type = 'sine';
    v.g1 = ac.createGain(); v.g2 = ac.createGain(); v.gs = ac.createGain();
    v.shape = ac.createWaveShaper(); const c = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; c[i] = Math.tanh(x * 2.2); } v.shape.curve = c;
    v.lp = ac.createBiquadFilter(); v.lp.type = 'lowpass'; v.lp.Q.value = 2.5;
    v.am = ac.createGain(); v.lfo = ac.createOscillator(); v.lfoG = ac.createGain(); v.lfo.connect(v.lfoG); v.lfoG.connect(v.am.gain);
    v.out = ac.createGain(); v.out.gain.value = 0;
    v.o1.connect(v.g1); v.o2.connect(v.g2); v.sub.connect(v.gs);
    [v.g1, v.g2, v.gs].forEach((g) => g.connect(v.shape));
    v.shape.connect(v.lp); v.lp.connect(v.am); v.am.connect(v.out); v.out.connect(dest);
    [v.o1, v.o2, v.sub, v.lfo].forEach((o) => o.start());
    return v;
  }
  function setVoice(v, eng, rpm, thr, load, vol, t) {
    const E = ENG[eng] || ENG.i4;
    if (v.eng !== eng) { v.o1.type = E.a; v.o2.type = E.b; v.eng = eng; v.g2.gain.value = E.mixB * 0.5; v.g1.gain.value = 0.5; v.gs.gain.value = 0.35 + E.burble * 0.4; }
    const f = Math.max(18, rpm / 60 * E.fire);
    v.o1.frequency.setTargetAtTime(f, t, 0.02); v.o2.frequency.setTargetAtTime(f * 1.004 * 2, t, 0.02); v.sub.frequency.setTargetAtTime(f * 0.5, t, 0.02);
    v.lfo.frequency.setTargetAtTime(f * 0.25, t, 0.05); v.lfoG.gain.setTargetAtTime(E.burble * (1 - thr) * 0.5, t, 0.05); v.am.gain.value = 1 - E.burble * 0.25;
    v.lp.frequency.setTargetAtTime(clamp(f * (2.5 + thr * 6) * E.bright, 200, 9000), t, 0.04);
    v.out.gain.setTargetAtTime(vol * (0.35 + thr * 0.45 + load * 0.2), t, 0.04);
  }
  function filtered(type, f, q, dest) { const n = noise(), b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = ac.createGain(); g.gain.value = 0; n.connect(b); b.connect(g); g.connect(dest); return { n, b, g }; }

  S.start = () => {
    const sfx = window.Arcade && Arcade.sfx;
    if (!sfx) return;
    sfx.unlock(); ac = sfx.ac; if (!ac) return;
    if (!master) {
      master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      S.eng = voice(master); S.eng2 = voice(master);
      S.turbo = ac.createOscillator(); S.turbo.type = 'sine'; S.turboG = ac.createGain(); S.turboG.gain.value = 0; S.turbo.connect(S.turboG); S.turboG.connect(master); S.turbo.start();
      S.screech = filtered('bandpass', 1100, 6, master); S.screech2 = filtered('bandpass', 1700, 9, master);
      S.wind = filtered('lowpass', 500, 0.7, master);
      S.amb = filtered('lowpass', 300, 0.5, master);
      S.rumble = filtered('lowpass', 120, 1, master);
    }
    S.on = true;
  };
  S.stop = () => { if (!master) return; S.on = false; master.gain.setTargetAtTime(0, ac.currentTime, 0.05); };
  S.vol = 0.9;
  // Called every frame while driving. c: the player's car; other: the nearest computer car (or null) and its distance.
  S.update = (c, opt) => {
    if (!S.on || !master) return;
    const t = ac.currentTime, on = window.Arcade && Arcade.sfx.on && !opt.paused;
    master.gain.setTargetAtTime(on ? S.vol * 0.5 : 0, t, 0.05);
    if (!on) return;
    const s = c.spec, sp = c.speed || 0;
    setVoice(S.eng, s.eng, c.rpm, c.throttle, clamp(c.boost || 0, 0, 1), c.limiter ? 0.75 : 0.9, t);
    if (c.limiter) S.eng.out.gain.setValueAtTime((Math.random() < 0.5 ? 0.3 : 0.9) * 0.7, t);
    // The turbo spins up with boost; its whistle rises with it.
    S.turbo.frequency.setTargetAtTime(1800 + (c.boost || 0) * 4200, t, 0.05);
    S.turboG.gain.setTargetAtTime(s.boostMax > 0 ? clamp(c.boost / Math.max(0.3, s.boostMax), 0, 1) * 0.035 * c.throttle : 0, t, 0.05);
    // Tyres: screech by how fast the back (and front) tyres scrub over the road; grass and wet roads hiss instead.
    const slip = Math.max(c.slipR || 0, (c.slipF || 0) * 0.7), grass = c.surface === 'grass';
    const sq = grass ? 0 : clamp((slip - 2.5) / 9, 0, 1) * (opt.wet ? 0.35 : 1);
    S.screech.g.gain.setTargetAtTime(sq * 0.22, t, 0.04); S.screech2.g.gain.setTargetAtTime(sq * sq * 0.1, t, 0.04);
    S.screech.b.frequency.setTargetAtTime(900 + clamp(sp, 0, 40) * 10 + Math.sin(t * 13) * 60, t, 0.05);
    S.rumble.g.gain.setTargetAtTime((grass || c.surface === 'kerb' ? clamp(sp / 20, 0, 1) * 0.35 : 0) + (opt.wet ? clamp(sp / 30, 0, 1) * 0.08 : 0), t, 0.05);
    S.rumble.b.frequency.value = c.surface === 'kerb' ? 60 + sp * 3 : 140;
    S.wind.g.gain.setTargetAtTime(clamp(sp / 60, 0, 1) ** 2 * 0.18 * (opt.inside ? 0.4 : 1), t, 0.1); S.wind.b.frequency.value = 300 + sp * 12;
    S.amb.g.gain.setTargetAtTime(opt.ambient || 0.03, t, 0.3);
    // The other car: quieter with distance.
    if (opt.other) { const o = opt.other; setVoice(S.eng2, o.eng, o.rpm, o.thr, 0.3, clamp(1 - o.d / 60, 0, 1) * 0.5, t); } else S.eng2.out.gain.setTargetAtTime(0, t, 0.1);
    // One-off sounds.
    for (const e of c.events || []) {
      if (e === 'bov') burst('bandpass', 2200, 1.5, 0.16, 0.25, 0.006);
      else if (e === 'pop') burst('lowpass', 900 + Math.random() * 1500, 1, 0.22, 0.04 + Math.random() * 0.04, 0.001);
      else if (e === 'shift') { burst('highpass', 3000, 1, 0.05, 0.03, 0.001); if (s.boostMax > 0 && c.boost > 0.3) burst('bandpass', 2600, 2, 0.07, 0.12, 0.004); }
    }
  };
  // A short noise burst (blow-off, pops, clicks, hits).
  function burst(type, f, q, vol, dur, attack) {
    const t = ac.currentTime, n = ac.createBufferSource(); n.buffer = noiseBuf; n.playbackRate.value = 0.8 + Math.random() * 0.4;
    const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q;
    const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    n.connect(b); b.connect(g); g.connect(master); n.start(t, Math.random()); n.stop(t + dur + 0.05);
  }
  S.hit = (k) => { if (!S.on || !master || !(window.Arcade && Arcade.sfx.on)) return; burst('lowpass', 220, 1, clamp(k / 8, 0.1, 0.6), 0.35, 0.003); burst('bandpass', 1800, 3, clamp(k / 15, 0.05, 0.3), 0.2, 0.002); };
  S.hand = () => { if (S.on && master && Arcade.sfx.on) burst('highpass', 4000, 2, 0.06, 0.05, 0.001); };
  S.ui = (f = 880, d = 0.05) => { if (window.Arcade) Arcade.sfx.tone(f, d, 'triangle', 0.04); };
  S.ambience = (mapId, night) => {
    if (!master) return;
    const f = { city: 380, docks: 220, garage: 160, circuit: 500, airfield: 260, touge: 300 }[mapId] || 300;
    S.amb.b.frequency.value = f; S.ambLevel = mapId === 'city' ? 0.06 : mapId === 'garage' ? 0.05 : night ? 0.02 : 0.035;
  };
})();
