/* Moving previews: point at a game card with the mouse (or hold a finger on it on a phone) and a short clip of the
   game plays in the card. Lift the finger or move the mouse away and the card is back as it was.
   - The clips are previews/<game>.mp4: a few seconds long, no sound, small. A game has one when its line in
     _data/games.json says "preview": true (index.html puts those games in the menu's data-previews).
   - Nothing is downloaded until a card is pointed at or held, so the page loads as fast as before. Only the last
     KEEP clips stay in memory.
   - The card only changes once its clip is really playing, so a slow connection shows the normal card, not a black box.
   - Off with Data Saver, with "reduce motion", and in a browser that can't play the clips.
   - On a phone, letting go after holding does not open the game: tap the card to play.
   - The tiles of the top 5 and the rows of games (js/shelves.js) play their clip the same way, inside the picture.
     Those tiles come and go (the rows are drawn again after a game), so they are found when the mouse or a finger
     reaches them, instead of each getting its own listeners. */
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

  // A game card or a tile: its game, and where its clip goes (a tile's picture, a card's whole box).
  const gidOf = (el) => el.dataset.game || el.dataset.for;
  const hostOf = (el) => (el.classList.contains('tile') ? el.querySelector('.tpic') || el : el);
  const tileOf = (t) => (t && t.closest ? t.closest('.tile[data-for]') : null);

  function build(card) {
    const gid = gidOf(card);
    const box = document.createElement('span'), v = document.createElement('video'), cap = document.createElement('span');
    box.className = 'pv'; box.setAttribute('aria-hidden', 'true');
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.disablePictureInPicture = true;
    v.addEventListener('playing', () => { if (now === card) card.classList.add('previewing'); });
    // A clip that can't load: this card just stays a normal card, and the clip is asked for again the next time.
    v.addEventListener('error', () => { if (now === card) now = null; drop(card); });
    v.src = (window.Arcade ? Arcade.root : '') + 'previews/' + gid + '.mp4'; // From the top folder: the Spanish front page is in es/.
    box.append(v);
    if (card.querySelector('h2')) { // A card gets the name and PLAY on the clip. A tile has its name under the picture.
      cap.className = 'pvcap';
      const name = document.createElement('b'), tag = document.createElement('i');
      name.textContent = card.querySelector('h2').textContent;
      tag.textContent = matchMedia('(pointer: coarse)').matches ? 'TAP TO PLAY' : '▶ PLAY';
      cap.append(name, tag);
      box.append(cap);
    }
    hostOf(card).appendChild(box);
    made.push(card);
    while (made.length > KEEP) drop(made.find((c) => c !== card));
    return box;
  }
  function drop(card) {
    const i = made.indexOf(card), box = hostOf(card).querySelector('.pv');
    if (i >= 0) made.splice(i, 1);
    card.classList.remove('previewing');
    if (!box) return;
    const v = box.querySelector('video');
    try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} // Gives the clip's memory back.
    box.remove();
  }
  function start(card) {
    if (now === card || !have.has(gidOf(card)) || card.hidden || !card.isConnected) return;
    stop();
    now = card;
    const v = (hostOf(card).querySelector('.pv') || build(card)).querySelector('video');
    try { v.currentTime = 0; } catch (e) {}
    const p = v.play();
    if (p && p.catch) p.catch(() => {}); // Not allowed to play (some phones in low power mode): the card stays as it is.
  }
  function stop() {
    if (!now) return;
    const card = now, v = hostOf(card).querySelector('.pv video');
    now = null;
    card.classList.remove('previewing');
    if (v) v.pause();
  }

  let timer = 0, press = null, heldAt = 0;
  const wait = (card, ms) => { clearTimeout(timer); timer = setTimeout(() => start(card), ms); };
  const letGo = (card) => { clearTimeout(timer); if (now === card) stop(); };
  const onThumb = (e) => !!(e.target.closest && e.target.closest('.like')); // The thumbs up (js/likes.js) is not the card.

  // Mouse: rest on it.
  const enter = (card, e) => { if (e.pointerType === 'mouse') wait(card, HOVER); };
  const leave = (card, e) => { if (e.pointerType === 'mouse') letGo(card); else lift(card, e); };
  // Finger (or pen): hold still on it.
  const down = (card, e) => {
    if (e.pointerType === 'mouse' || onThumb(e)) return;
    press = { card, x: e.clientX, y: e.clientY, id: e.pointerId, shown: false };
    clearTimeout(timer);
    timer = setTimeout(() => { if (press && press.card === card) { press.shown = true; start(card); } }, HOLD);
  };
  const move = (card, e) => {
    if (!press || press.id !== e.pointerId || press.shown) return;
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > MOVE) { clearTimeout(timer); press = null; }
  };
  const lift = (card, e) => {
    if (!press || press.id !== e.pointerId) return;
    if (press.shown && e.type === 'pointerup') heldAt = Date.now(); // The tap that follows was the hold, not a tap to play.
    press = null;
    letGo(card);
  };
  // Keyboard: the one that has the focus ring.
  const focus = (card) => { try { if (card.matches(':focus-visible')) wait(card, 400); } catch (e) {} };

  menu.querySelectorAll('.card[data-game]').forEach((card) => {
    card.addEventListener('pointerenter', (e) => enter(card, e));
    card.addEventListener('pointerleave', (e) => leave(card, e));
    card.addEventListener('pointerdown', (e) => down(card, e));
    card.addEventListener('pointermove', (e) => move(card, e));
    card.addEventListener('pointerup', (e) => lift(card, e));
    card.addEventListener('pointercancel', (e) => lift(card, e)); // The browser took the finger over, to scroll.
    card.addEventListener('focus', () => focus(card));
    card.addEventListener('blur', () => letGo(card));
  });
  // The tiles: the events of the whole front page, sorted by the tile they happen on. Over and out also fire between
  // the parts of one tile, so only a move from outside the tile counts as entering it (and into the outside as leaving).
  const scope = document.getElementById('home') || menu;
  scope.addEventListener('pointerover', (e) => { const t = tileOf(e.target); if (t && !t.contains(e.relatedTarget)) enter(t, e); });
  scope.addEventListener('pointerout', (e) => { const t = tileOf(e.target); if (t && !t.contains(e.relatedTarget)) leave(t, e); });
  scope.addEventListener('pointerdown', (e) => { const t = tileOf(e.target); if (t) down(t, e); });
  scope.addEventListener('pointermove', (e) => { const t = tileOf(e.target); if (t) move(t, e); });
  scope.addEventListener('pointerup', (e) => { const t = tileOf(e.target); if (t) lift(t, e); });
  scope.addEventListener('pointercancel', (e) => { if (press) lift(press.card, e); }); // A row or the page started to slide.
  scope.addEventListener('focusin', (e) => { const t = tileOf(e.target); if (t) focus(t); });
  scope.addEventListener('focusout', (e) => { const t = tileOf(e.target); if (t) letGo(t); });
  // After a hold, the browser still sends a click when the finger lifts. It is stopped here, on its way down to the card.
  scope.addEventListener('click', (e) => {
    if (Date.now() - heldAt > 700) return;
    heldAt = 0;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  // Holding a finger down must not bring up the phone's own menu (copy, share) while the preview plays.
  scope.addEventListener('contextmenu', (e) => { if (press || Date.now() - heldAt < 700) e.preventDefault(); });

  // Never play where nobody is looking: a game was opened, or the tab was left.
  const A = window.Arcade;
  if (A && A.on) A.on('open', () => { clearTimeout(timer); press = null; stop(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(timer); press = null; stop(); } });
})();
