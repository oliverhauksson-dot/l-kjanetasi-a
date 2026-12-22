/* Draugaskóli, small test: every sound is made here with the Web Audio API, so there is nothing to download. */
function createSound() {
  let ac = null, out = null, noise = null, on = true;
  const last = {};
  function start() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    ac = new A(); out = ac.createDynamicsCompressor(); out.threshold.value = -16; out.ratio.value = 6;
    const v = ac.createGain(); v.gain.value = .5; out.connect(v); v.connect(ac.destination); out.vol = v;
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const hum = ac.createOscillator(), hg = ac.createGain(), lp = ac.createBiquadFilter(); hum.type = 'sawtooth'; hum.frequency.value = 50; lp.type = 'lowpass'; lp.frequency.value = 160; hg.gain.value = .02; hum.connect(lp); lp.connect(hg); hg.connect(out); hum.start();
  }
  const ok = (k, gap) => { if (!ac || !on) return false; const t = ac.currentTime; if (t - (last[k] || -9) < gap) return false; last[k] = t; return true; };
  function env(vol, len, at = 0, attack = .003) { const g = ac.createGain(), t = ac.currentTime + at; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + len); g.connect(out); return g; }
  function tone(type, f0, f1, len, vol, at = 0, attack) { const o = ac.createOscillator(), t = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len); o.connect(env(vol, len, at, attack)); o.start(t); o.stop(t + len + .02); return o; }
  function hiss(type, f0, f1, q, len, vol, at = 0, attack) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), t = ac.currentTime + at; s.buffer = noise; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + len); s.connect(b); b.connect(env(vol, len, at, attack)); s.start(t, Math.random()); s.stop(t + len + .02); }
  const R = (a, b) => a + Math.random() * (b - a);
  return {
    start, get on() { return on; }, set(v) { on = v; if (out) out.vol.gain.value = v ? .5 : 0; },
    staple() { if (ok('s', .03)) { hiss('highpass', 2600, 1400, .7, .05, .35); tone('square', R(300, 340), 90, .06, .22); tone('triangle', 1900, 700, .03, .16, .018); } },
    chalk() { if (ok('c', .05)) { hiss('lowpass', 2400, 240, .8, .30, .9); tone('sine', 150, 44, .22, .8); hiss('highpass', 3200, 5200, .5, .35, .16, .04); } },
    hit() { if (ok('h', .035)) { hiss('bandpass', R(500, 800), 220, 2.4, .08, .4); } },
    splat() { if (ok('p', .04)) { hiss('lowpass', R(900, 1300), 160, 6, .22, .7); tone('sine', R(200, 260), 60, .16, .4); hiss('bandpass', 1800, 500, 5, .10, .25, .05); } },
    groan() { if (ok('g', .5)) { const f = R(70, 120), o = tone('sawtooth', f, f * R(.6, .85), R(.7, 1.2), .07, 0, .2), l = ac.createOscillator(), g = ac.createGain(); l.frequency.value = R(5, 9); g.gain.value = 9; l.connect(g); g.connect(o.frequency); l.start(); l.stop(ac.currentTime + 1.3); } },
    whistle() { if (ok('w', .4)) for (const [at, len] of [[0, .16], [.22, .55]]) { const o = tone('sine', 2350, 2300, len, .22, at, .01), l = ac.createOscillator(), g = ac.createGain(); l.frequency.value = 38; g.gain.value = 130; l.connect(g); g.connect(o.frequency); l.start(); l.stop(ac.currentTime + 1); hiss('bandpass', 2400, 2400, 6, len, .12, at, .01); } },
    lob() { if (ok('l', .1)) { tone('sine', 260, 620, .28, .16, 0, .03); } },
    plop() { if (ok('o', .08)) { tone('sine', 320, 70, .2, .4); hiss('lowpass', 900, 200, 5, .25, .5); } },
    hurt() { if (ok('u', .15)) { tone('square', 210, 70, .22, .3); hiss('lowpass', 1200, 200, 1, .16, .5); } },
    dash() { if (ok('d', .1)) hiss('bandpass', 500, 2600, 1.2, .24, .4, 0, .05); },
    swap() { if (ok('x', .05)) { tone('square', 520, 520, .04, .12); tone('square', 780, 780, .05, .12, .05); } },
    pick() { if (ok('k', .05)) [523, 659, 784].forEach((f, i) => tone('triangle', f, f, .14, .25, i * .06)); },
    over() { if (ok('v', 1)) [330, 262, 208, 156].forEach((f, i) => { tone('sawtooth', f, f * .97, .42, .16, i * .26); tone('sine', f / 2, f / 2, .42, .25, i * .26); }); },
  };
}
