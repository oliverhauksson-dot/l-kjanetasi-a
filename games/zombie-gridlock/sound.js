/* Zombie Gridlock: plays the sounds. sounds.js holds them all in one mp3, with a list of where each one starts.
   Every kind of sound has a few versions and never plays the same one twice in a row. Sounds in the city come from their own
   side, get quieter with distance, and get duller too, as they do behind a corner. */
function createSound() {
  const BANK = window.GRIDLOCK_SOUNDS, last = {}, before = {}, live = [], ear = { x: 0, z: 0 };
  let ac = null, out = null, limiter = null, buffer = null, shift = 0, on = true, volume = 1, air = null, talk = 0;

  // Unpacked while the game loads, before there is any click, so the first shot is not late.
  const ready = (async () => {
    const O = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!O || !BANK) return;
    const s = atob(BANK.mp3), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); BANK.mp3 = '';
    const c = new O(1, 1, 44100); buffer = await new Promise((ok, bad) => { const p = c.decodeAudioData(b.buffer, ok, bad); if (p && p.catch) p.catch(bad); });
    // Browsers add a different little gap at the start of an mp3. A tick near the start shows how big it is here.
    const d = buffer.getChannelData(0), n = Math.floor(.25 * buffer.sampleRate); let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i])); for (let i = 0; i < n; i++) if (Math.abs(d[i]) > peak * .4) { shift = i / buffer.sampleRate - BANK.mark; break; }
  })().catch(() => { buffer = null; });

  function start() {
    if (!ac) {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      ac = new A({ latencyHint: 'interactive' }); out = ac.createGain(); limiter = ac.createDynamicsCompressor();
      limiter.threshold.value = -10; limiter.knee.value = 8; limiter.ratio.value = 12; limiter.attack.value = .002; limiter.release.value = .16;
      out.connect(limiter); limiter.connect(ac.destination); level();
    }
    if (ac.state !== 'running') ac.resume();
    if (buffer && !air) { const [at, len] = BANK.at.air[0]; air = ac.createBufferSource(); air.buffer = buffer; air.loop = true; air.loopStart = at + shift; air.loopEnd = at + shift + len; const g = ac.createGain(); g.gain.value = .11; air.connect(g); g.connect(out); air.start(0, at + shift); }
  }
  // The music is two layers of the same length, started at the same moment: a bass line, and drums that come in when it gets busy.
  const tune = {}; let musicVol = .6;
  function music(calm, busy) { // How loud each layer is, 0 to 1.
    if (!ac || !buffer || ac.state !== 'running') return;
    if (!tune.music) for (const k of ['music', 'beat']) { const [at, len] = BANK.at[k][0], s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buffer; s.loop = true; s.loopStart = at + shift; s.loopEnd = at + shift + len; g.gain.value = 0; s.connect(g); g.connect(out); s.start(ac.currentTime + .06, at + shift); tune[k] = g; }
    const m = musicVol * musicVol * (ac.currentTime < talk ? .45 : 1); tune.music.gain.setTargetAtTime(calm * m, ac.currentTime, .5); tune.beat.gain.setTargetAtTime(busy * m, ac.currentTime, .8);
  }
  const level = () => { if (out) out.gain.setTargetAtTime(on ? volume * volume * .9 : 0, ac.currentTime, .02); };
  // Phones and Safari can stop the sound after a call or a tab change: any touch wakes it again.
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { if (ac && ac.state !== 'running') ac.resume(); }, { passive: true });

  /* play('moanA', { x, z, vol, rate, gap, most }): gap = shortest time between two of these, most = how many at once. */
  function play(name, o = {}) {
    if (!ac || !on || !buffer || ac.state !== 'running') return false;
    const list = BANK.at[name], t = ac.currentTime; if (!list || t - (last[name] ?? -9) < (o.gap ?? .03)) return false;
    for (let i = live.length - 1; i >= 0; i--) if (live[i].end < t) live.splice(i, 1);
    if (live.length > 34 || live.reduce((n, l) => n + (l.group === (o.group || name)), 0) >= (o.most ?? 6)) return false;
    let vol = o.vol ?? 1, dull = 0, pan = 0; if (o.group === 'speaker') talk = t + list[0][1]; else if (t < talk) vol *= .55; // Everything else makes room for the radio.
    if (o.x !== undefined) { const dx = o.x - ear.x, dz = o.z - ear.z, d = Math.hypot(dx, dz); vol /= 1 + (d / 6.5) ** 2; dull = Math.min(1, Math.max(0, (d - 5) / 14)); pan = Math.max(-.75, Math.min(.75, dx / 9)); if (vol < .015) return false; }
    let i = Math.floor(Math.random() * list.length); if (list.length > 1 && i === before[name]) i = (i + 1) % list.length; before[name] = i; last[name] = t;
    const [at, len] = list[i], rate = (o.rate ?? 1) * (1 + (Math.random() - .5) * (o.vary ?? .1)), s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buffer; s.playbackRate.value = rate; g.gain.value = vol; let node = s;
    if (dull > .02) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 9000 * (1 - dull) ** 2 + 700; f.Q.value = .3; node.connect(f); node = f; }
    node.connect(g); if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(out); } else g.connect(out);
    s.start(t, at + shift, len); live.push({ end: t + len / rate, group: o.group || name, s, g }); return true;
  }
  function hush(group) { if (ac) for (const l of live) if (l.group === group && l.end > ac.currentTime) { l.g.gain.setTargetAtTime(0, ac.currentTime, .03); l.s.stop(ac.currentTime + .2); } if (group === 'speaker') talk = 0; } // Cuts off what still plays.
  // A sound that goes on and on: loop('heli', loudness). 0 fades it out.
  const loops = {};
  function loop(name, vol) {
    let l = loops[name]; if (!ac || !buffer || !BANK.at[name] || (!l && !vol)) return;
    if (!l) { const [at, len] = BANK.at[name][0], s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buffer; s.loop = true; s.loopStart = at + shift; s.loopEnd = at + shift + len; g.gain.value = 0; s.connect(g); g.connect(out); s.start(0, at + shift); l = loops[name] = { s, g, vol: 0 }; }
    if (Math.abs(vol - l.vol) < .01 && vol) return; l.vol = vol; l.g.gain.setTargetAtTime(vol, ac.currentTime, vol ? .15 : .35); if (!vol) { l.s.stop(ac.currentTime + 2); delete loops[name]; }
  }
  const length = (name) => BANK?.at[name]?.[0][1] ?? 0;
  return { start, play, hush, loop, music, musicVolume(v) { musicVol = v; }, length, ready, ear, get on() { return on; }, set(v) { on = v; level(); }, volume(v) { volume = v; level(); }, get context() { return ac; }, get out() { return limiter; }, get buffer() { return buffer; } };
}
