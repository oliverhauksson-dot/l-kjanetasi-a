/* Moving previews: point at a game card with the mouse (or hold a finger on it on a phone) and a short clip of the
   game plays in the card. Lift the finger or move the mouse away and the card is back as it was.
   - The clips are previews/<game>.mp4: a few seconds long, no sound, small. A game has one when its line in
     _data/games.json says "preview": true (index.html puts those games in the menu's data-previews).
   - Nothing is downloaded until a card is pointed at or held, so the page loads as fast as before. Only the last
     KEEP clips stay in memory.
   - The card only changes once its clip is really playing, so a slow connection shows the normal card, not a black box.
   - Off with Data Saver, with "reduce motion", and in a browser that can't play the clips.
   - On a phone, letting go after holding does not open the game: tap the card to play. */
(() => {
  const menu = document.getElementById('menu');
  if (!menu) return;
  const have = new Set((menu.dataset.previews || '').split(/\s+/).filter(Boolean));
  const saver = !!(navigator.connection && navigator.connection.saveData);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let can = '';
  try { can = document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"'); } catch (e) {}
  if (!have.size || saver || calm || !can) return;

  const KEEP = 3; // Clips kept ready, so going back to a card you just looked at starts at once.
  const HOVER = 140; // Milliseconds the mouse must rest on a card, so sweeping across the page loads nothing.
  const HOLD = 350; // Milliseconds a finger must stay down.
  const MOVE = 10; // Pixels a held finger may move. More is a scroll.
  const made = []; // The cards that have a clip, oldest first.
  let now = null; // The card whose preview is playing (or loading).

  function build(card) {
    const gid = card.dataset.game;
    const box = document.createElement('span'), v = document.createElement('video'), cap = document.createElement('span');
    box.className = 'pv'; box.setAttribute('aria-hidden', 'true');
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.disablePictureInPicture = true;
    v.addEventListener('playing', () => { if (now === card) card.classList.add('previewing'); });
    // A clip that can't load: this card just stays a normal card.
    v.addEventListener('error', () => { have.delete(gid); if (now === card) now = null; drop(card); });
    v.src = 'previews/' + gid + '.mp4';
    cap.className = 'pvcap';
    const name = document.createElement('b'), tag = document.createElement('i');
    name.textContent = card.querySelector('h2').textContent;
    tag.textContent = matchMedia('(pointer: coarse)').matches ? 'TAP TO PLAY' : '▶ PLAY';
    cap.append(name, tag);
    box.append(v, cap);
    card.appendChild(box);
    made.push(card);
    while (made.length > KEEP) drop(made.find((c) => c !== card));
    return box;
  }
  function drop(card) {
    const i = made.indexOf(card), box = card.querySelector('.pv');
    if (i >= 0) made.splice(i, 1);
    card.classList.remove('previewing');
    if (!box) return;
    const v = box.querySelector('video');
    try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} // Gives the clip's memory back.
    box.remove();
  }
  function start(card) {
    if (now === card || !have.has(card.dataset.game) || card.hidden) return;
    stop();
    now = card;
    const v = (card.querySelector('.pv') || build(card)).querySelector('video');
    try { v.currentTime = 0; } catch (e) {}
    const p = v.play();
    if (p && p.catch) p.catch(() => {}); // Not allowed to play (some phones in low power mode): the card stays as it is.
  }
  function stop() {
    if (!now) return;
    const card = now, v = card.querySelector('.pv video');
    now = null;
    card.classList.remove('previewing');
    if (v) v.pause();
  }

  let timer = 0, press = null, heldAt = 0;
  const wait = (card, ms) => { clearTimeout(timer); timer = setTimeout(() => start(card), ms); };
  const letGo = (card) => { clearTimeout(timer); if (now === card) stop(); };
  const onThumb = (e) => !!(e.target.closest && e.target.closest('.like')); // The thumbs up (js/likes.js) is not the card.

  menu.querySelectorAll('.card[data-game]').forEach((card) => {
    // Mouse: rest on the card.
    card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') wait(card, HOVER); });
    card.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') letGo(card); });
    // Finger (or pen): hold still on the card.
    card.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || onThumb(e)) return;
      press = { card, x: e.clientX, y: e.clientY, id: e.pointerId, shown: false };
      clearTimeout(timer);
      timer = setTimeout(() => { if (press && press.card === card) { press.shown = true; start(card); } }, HOLD);
    });
    card.addEventListener('pointermove', (e) => {
      if (!press || press.id !== e.pointerId || press.shown) return;
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > MOVE) { clearTimeout(timer); press = null; }
    });
    const lift = (e) => {
      if (!press || press.id !== e.pointerId) return;
      if (press.shown && e.type === 'pointerup') heldAt = Date.now(); // The tap that follows was the hold, not a tap to play.
      press = null;
      letGo(card);
    };
    card.addEventListener('pointerup', lift);
    card.addEventListener('pointercancel', lift); // The browser took the finger over, to scroll the page.
    card.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'mouse') lift(e); });
    // Keyboard: the card that has the focus ring.
    card.addEventListener('focus', () => { try { if (card.matches(':focus-visible')) wait(card, 400); } catch (e) {} });
    card.addEventListener('blur', () => letGo(card));
  });
  // After a hold, the browser still sends a click when the finger lifts. It is stopped here, on its way down to the card.
  menu.addEventListener('click', (e) => {
    if (Date.now() - heldAt > 700) return;
    heldAt = 0;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  // Holding a finger down must not bring up the phone's own menu (copy, share) while the preview plays.
  menu.addEventListener('contextmenu', (e) => { if (press || Date.now() - heldAt < 700) e.preventDefault(); });

  // Never play where nobody is looking: a game was opened, or the tab was left.
  const A = window.Arcade;
  if (A && A.on) A.on('open', () => { clearTimeout(timer); press = null; stop(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(timer); press = null; stop(); } });
})();
