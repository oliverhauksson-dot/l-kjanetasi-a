/* Shared by every story in stories/. Each story has its own file beside this one, and works only inside its own
   <main data-story="...">. This file does the parts they all need: a canvas that fits its box and only moves while somebody
   can see it, sliders, buttons where one of a few is picked, and a few drawing helpers in the colours of page.css. */
(() => {
  const C = { ink: '#f2f5ff', muted: '#a6afcb', ice: '#dce6ff', cyan: '#7fb2ff', blue: '#2f6bff', gold: '#f3cf7c', red: '#ff7b8b', green: '#7ee2a8', bg: '#05060e', panel: '#0b1026', line: '#263563', dim: 'rgba(126, 170, 255, .16)' };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const num = (v, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const stages = [];

  // story('name', (el) => { ... }): runs when the page has that story. el('x') finds the part with data-el="x".
  function story(name, make) {
    const root = document.querySelector('main[data-story="' + name + '"]');
    if (!root) return;
    const el = (n) => root.querySelector('[data-el="' + n + '"]');
    el.root = root;
    make(el);
  }

  /* A canvas as wide as its box. ratio is its height for a width of 1 (or a function of the width in pixels), and
     draw(g, w, h) paints it, in CSS pixels. play(step) moves it: step(dt) runs before every picture until it returns
     false. It stands still while it is off the screen or the tab is in the background. With '3d' at the end, g is the
     browser's 3D drawing (WebGL 2), or null where that is switched off. */
  function stage(canvas, ratio, draw, kind = '2d') {
    const flat = kind === '2d', g = flat ? canvas.getContext('2d') : canvas.getContext('webgl2', { antialias: true, alpha: false }), s = { canvas, g, w: 0, h: 0, step: null, seen: false };
    let last = 0, raf = 0;
    s.draw = () => {
      if (!s.w || !g) return;
      const k = canvas.width / s.w;
      if (flat) { g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, s.w, s.h); } else g.viewport(0, 0, canvas.width, canvas.height);
      draw(g, s.w, s.h);
    };
    const fit = () => {
      const w = canvas.clientWidth;
      if (!w || w === s.w) return;
      const h = Math.round(w * (typeof ratio === 'function' ? ratio(w) : ratio)), k = Math.min(2, window.devicePixelRatio || 1);
      s.w = w; s.h = h;
      canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); canvas.style.height = h + 'px';
      if (s.resized) s.resized();
      s.draw();
    };
    const tick = (now) => {
      raf = 0;
      if (!s.step || !s.seen || document.hidden) { last = 0; return; }
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      if (s.step(dt) === false) s.step = null;
      s.draw();
      raf = requestAnimationFrame(tick);
    };
    const wake = () => { if (s.step && s.seen && !document.hidden && !raf) { last = 0; raf = requestAnimationFrame(tick); } };
    s.play = (step) => { s.step = step; wake(); };
    s.stop = () => { s.step = null; };
    // Where on the canvas somebody pressed. tap() is a click, so moving the page with a finger never counts as one.
    s.at = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * s.w / r.width, y: (e.clientY - r.top) * s.h / r.height }; };
    s.tap = (fn) => { canvas.style.cursor = 'pointer'; canvas.addEventListener('click', (e) => fn(s.at(e))); };
    s.drag = (fn) => {
      canvas.style.touchAction = 'pan-y'; canvas.style.cursor = 'pointer';
      let on = false;
      canvas.addEventListener('pointerdown', (e) => { on = true; canvas.setPointerCapture(e.pointerId); fn(s.at(e)); });
      canvas.addEventListener('pointermove', (e) => { if (on) fn(s.at(e)); });
      for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { on = false; });
    };
    new ResizeObserver(fit).observe(canvas);
    new IntersectionObserver((list) => { s.seen = list[list.length - 1].isIntersecting; wake(); }).observe(canvas);
    document.addEventListener('visibilitychange', wake);
    stages.push(s);
    return s;
  }
  if (document.fonts) document.fonts.ready.then(() => stages.forEach((s) => s.draw())); // The first picture may have been drawn before the letters came.

  // A slider with its number beside it. show(v) makes the words, fn(v) gets every change.
  function slider(input, show, fn) {
    const out = input.closest('label').querySelector('output');
    const run = () => { const v = Number(input.value); out.textContent = show(v); return v; };
    input.addEventListener('input', () => fn(run()));
    run();
    return { get value() { return Number(input.value); }, set value(v) { input.value = v; run(); } };
  }
  // A row of buttons with exactly one pressed. fn gets the data-v of the new one.
  function picks(row, fn) {
    const all = [...row.querySelectorAll('button')];
    const set = (v) => all.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
    all.forEach((b) => b.addEventListener('click', () => { set(b.dataset.v); fn(b.dataset.v); }));
    return { set, get value() { return all.find((b) => b.getAttribute('aria-pressed') === 'true').dataset.v; } };
  }

  /* ---------- Drawing ---------- */
  const body = (px, weight = 400) => weight + ' ' + px + 'px "IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace';
  const display = (px) => px + 'px "Archivo Wide", ui-sans-serif, system-ui, Arial, sans-serif';
  function text(g, words, x, y, o = {}) {
    g.font = o.font || body(o.size || 13, o.weight);
    g.textAlign = o.align || 'left'; g.textBaseline = o.base || 'middle';
    if (o.halo) { g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = o.halo; g.strokeText(words, x, y); }
    g.fillStyle = o.color || C.muted;
    g.fillText(words, x, y);
  }
  function dot(g, x, y, r, color) { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  function line(g, pts, color, width = 2, dash = []) {
    if (pts.length < 2) return;
    g.strokeStyle = color; g.lineWidth = width; g.lineJoin = g.lineCap = 'round'; g.setLineDash(dash);
    g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
    g.setLineDash([]);
  }

  window.Story = { C, clamp, num, calm, story, stage, slider, picks, body, display, text, dot, line };
})();
