/* The two light effects of the front page. Nothing else on the page changes: they sit on top of the page as it was.
   1. The spiral: glowing lines that wind into a tunnel, behind the whole page (js/line-spiral.js draws it into
      <div class="spiral" id="spiral"> at the top of index.html). The lines bend and brighten near the mouse and a
      click or tap sends a wave of light out. It is behind everything and never takes a click or tap.
   2. The glowing jurtu.com: the title drawn as a neon sign (js/neon-logo.js), in the place of the pixel title and at
      about the same size. It heats up under the mouse or a finger and a click or tap lights it up.
   Both start once the page is idle, so they never hold up the games, and both need WebGL 2: without it the page looks
   exactly as it did before (pixel title, no spiral). Styles: the last block of css/arcade.css.
   Easy on phones and batteries: phones draw the spiral at a lower resolution and 30 frames a second; nothing is drawn
   while a game is open, while the sign-in box is open or in a background tab; with Data Saver on there is no spiral;
   with "reduce motion" the spiral is one still picture and the title doesn't move. */
(() => {
  const word = document.getElementById('neon');
  const layer = document.getElementById('spiral');
  const game = document.getElementById('game');
  const phone = matchMedia('(pointer: coarse)').matches;
  const saver = !!(navigator.connection && navigator.connection.saveData);
  let spiral = null;

  function startLogo() {
    if (!word || !window.NeonLogo) return;
    const title = word.closest('h1');
    const box = document.createElement('span');
    box.className = 'neon-box';
    box.setAttribute('aria-hidden', 'true');
    word.appendChild(box);
    let logo = null;
    try {
      logo = window.NeonLogo(box, {
        text: 'jurtu.com',
        fontFamily: '"Archivo Logo", ui-sans-serif, system-ui, sans-serif', // Archivo, only the letters of jurtu.com (fonts/fonts.css)
        fontWeight: 600,
        scale: 0.7, // the word takes 70% of the box; the rest is room for its glow
        baseColor: '#A598FF', // the colour it rests in where it isn't hot
        colors: ['#ffd1f3', '#f080dc', '#c45cf0', '#a6f3fa', '#72d8f7', '#5aaef0', '#3d3fbf', '#120e26'], // heat: rim to core
        heat: 0.5, radius: 1.5, softness: 0.18, swell: 0.1, speed: 2,
        idle: saver ? 'none' : 'drift',
        dpr: 2,
        fps: phone ? 30 : 0,
        onReady: () => { if (title) title.classList.add('lit'); }, // only now the pixel title makes way (css/arcade.css)
      });
    } catch (e) { logo = null; }
    if (!logo) box.remove();
    // The graphics chip was reset: the plain title is back until the glowing one can be drawn again.
    if (title) box.addEventListener('webglcontextlost', () => title.classList.remove('lit'), true);
  }

  function startSpiral() {
    if (!layer || saver || !window.LineSpiral) return;
    try {
      spiral = window.LineSpiral(layer, {
        colors: ['#f2f5ff', '#7fb2ff', '#2f6bff'], // the white and blues of the React Bits example
        lines: 5, layers: 3, twist: 1, speed: 1, spin: 0.2, streaks: 0.6, glow: 0.6,
        mouseInteraction: true, clickBurst: true,
        centerY: 0.44,
        dpr: phone ? 1 : Math.min(window.devicePixelRatio || 1, 1.5),
        fps: phone ? 30 : 0,
        maxPixels: phone ? 700000 : 2400000,
      });
    } catch (e) { spiral = null; }
    if (!spiral) return;
    requestAnimationFrame(() => layer.classList.add('on'));
    // Nothing is drawn while a game covers the page, and it stands still while the sign-in box is open.
    let hidden = null, still = null;
    const check = () => {
      const playing = !!game && !game.hidden;
      if (playing !== hidden) { hidden = playing; layer.classList.toggle('off', playing); }
      const pause = playing || !!document.getElementById('signin-pop');
      if (pause !== still) { still = pause; spiral.set({ paused: pause }); }
    };
    if (game) new MutationObserver(check).observe(game, { attributes: true, attributeFilter: ['hidden'] });
    new MutationObserver(check).observe(document.body, { childList: true });
    check();
  }

  const start = () => { startLogo(); startSpiral(); };
  if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 1200 });
  else setTimeout(start, 300);
})();
