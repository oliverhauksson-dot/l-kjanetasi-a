/* The boxes in the story about word ladders (stories/word-ladder-map.html). The words are in word-ladder-map-data.js.
   neighbours() and rings() work like neighbours() and shortest() in js/games/ladder.js. */
Story.story('word-ladder-map', (el) => {
  const { C, num, calm, stage, text, dot, line, body } = Story;
  const words = Story.words.match(/.{4}/g), known = new Set(words), labels = new Map(), up = (w) => w.toUpperCase();
  const label = (w, i) => w.slice(0, i) + '_' + w.slice(i + 1);
  for (const w of words) for (let i = 0; i < 4; i++) { const k = label(w, i); if (labels.has(k)) labels.get(k).push(w); else labels.set(k, [w]); }
  function neighbours(w) {
    const out = [];
    for (let i = 0; i < 4; i++) for (const v of labels.get(label(w, i)) || []) if (v !== w) out.push(v);
    return out;
  }
  // Goes round a word in circles: which circle every word is in, and from which word it was reached. Stops at `goal`.
  function rings(from, goal) {
    const step = new Map([[from, 0]]), prev = new Map(), q = [from];
    for (let i = 0; i < q.length && !(goal && step.has(goal)); i++) for (const v of neighbours(q[i])) {
      if (!step.has(v)) { step.set(v, step.get(q[i]) + 1); prev.set(v, q[i]); q.push(v); }
      else if (prev.get(v) === 'aids' && step.get(v) === step.get(q[i]) + 1) prev.set(v, q[i]); // As short, and it doesn't make anybody think of an illness.
    }
    return { step, prev, order: q };
  }
  const wayTo = (r, w) => { const out = []; for (let v = w; v; v = r.prev.get(v)) out.unshift(v); return out; };
  // How many different ladders are as short as the shortest one.
  function howMany(from, to) {
    const { step, order } = rings(from), n = new Map([[from, 1]]);
    for (const w of order) if (w !== from) n.set(w, neighbours(w).reduce((s, v) => s + (step.get(v) === step.get(w) - 1 ? n.get(v) : 0), 0));
    return n.get(to);
  }

  /* ---------- Two words ---------- */
  const from = el('from'), to = el('to'), told = el('told');
  function solve() {
    const a = from.value.toLowerCase(), b = to.value.toLowerCase(), list = el('ladder');
    if (a.length < 4 || b.length < 4) { list.replaceChildren(); told.textContent = 'Two words with four letters, please.'; return; }
    const stranger = [a, b].find((w) => !known.has(w));
    if (stranger) { list.replaceChildren(); told.innerHTML = `<b>${up(stranger).replace(/[^A-Z]/g, '?')}</b> is not one of the 1,513 everyday words. Try another one.`; return; }
    const r = rings(a, b);
    if (!r.step.has(b)) {
      const lone = r.order.length === 1 ? a : rings(b).order.length === 1 ? b : null, few = r.order.length < 1000 ? r.order : rings(b).order;
      list.replaceChildren();
      told.innerHTML = lone ? `There is no ladder. <b>${up(lone)}</b> has no neighbour at all.` : `There is no ladder. <b>${up(few === r.order ? a : b)}</b> lives on an island with ${few.length - 1 === 1 ? 'one other word' : num(few.length - 1) + ' other words'}: ${few.slice(1, 9).map(up).join(', ')}.`;
      return;
    }
    const way = wayTo(r, b), n = howMany(a, b);
    list.replaceChildren(...way.map((w, k) => {
      const li = document.createElement('li');
      [...up(w)].forEach((c, i) => { if (k && way[k - 1][i] !== w[i]) { const m = document.createElement('b'); m.textContent = c; li.append(m); } else li.append(c); });
      return li;
    }));
    const s = way.length - 1;
    told.innerHTML = s ? `<b>${s} step${s > 1 ? 's' : ''}.</b> ${n === 1 ? 'No other ladder is this short.' : num(n) + ' different ladders are this short.'} The computer looked at ${num(r.order.length)} words to be sure.` : 'You are there already.';
  }
  for (const box of [from, to]) {
    box.addEventListener('input', () => { const v = box.value.replace(/[^a-z]/gi, '').toUpperCase(); if (v !== box.value) box.value = v; solve(); });
    box.addEventListener('focus', () => box.select());
  }
  const main = rings('cold').order; // The big group that hangs together.
  el('random').addEventListener('click', () => {
    let a, b;
    do { a = main[Math.floor(Math.random() * main.length)]; b = main[Math.floor(Math.random() * main.length)]; } while (rings(a, b).step.get(b) < 3);
    from.value = up(a); to.value = up(b); solve();
  });
  solve();

  /* ---------- The map ---------- */
  let r = null, middle = 'cold', chosen = null, place = new Map(), last = 0, grown = 99;
  const far = (ring) => Math.pow(ring / Math.max(1, last), 0.75); // How far out a circle is, from 0 to 1. The full circles in the middle get more room.
  const map = stage(el('map'), 1, (g, w) => {
    const c = w / 2, big = c - 16, at = (v) => { const p = place.get(v), d = far(p.ring) * big; return [c + Math.cos(p.a) * d, c + Math.sin(p.a) * d]; };
    const small = w < 520;
    for (let k = 1; k <= last; k++) { g.strokeStyle = 'rgba(126, 170, 255, .1)'; g.lineWidth = 1; g.beginPath(); g.arc(c, c, far(k) * big, 0, 7); g.stroke(); }
    g.lineWidth = small ? 0.6 : 0.8;
    for (let k = last; k >= 1; k--) { // One stroke for each circle, so a thousand lines stay quick.
      if (k > grown) continue;
      const t = k / last; g.strokeStyle = `rgba(${Math.round(110 + 40 * t)}, ${Math.round(160 - 40 * t)}, 255, ${0.5 - 0.22 * t})`; g.beginPath();
      for (const v of r.order) { const p = place.get(v); if (p.ring !== k) continue; const [x, y] = at(v), [u, z] = at(r.prev.get(v)), m = (far(k) + far(k - 1)) / 2 * big; g.moveTo(u, z); g.quadraticCurveTo(c + Math.cos(p.a) * m, c + Math.sin(p.a) * m, x, y); }
      g.stroke();
    }
    for (const v of r.order) { const p = place.get(v); if (p.ring > grown) continue; const [x, y] = at(v), t = p.ring / Math.max(1, last); dot(g, x, y, p.ring ? (small ? 1.5 : 2.1) : 5, p.ring ? `rgb(${Math.round(190 - 70 * t)}, ${Math.round(214 - 50 * t)}, 255)` : C.gold); }
    const size = small ? 11 : 13;
    if (chosen && grown >= last) {
      const way = wayTo(r, chosen); line(g, way.map(at), C.gold, small ? 2 : 2.5);
      way.forEach((v) => { const [x, y] = at(v); dot(g, x, y, small ? 3 : 4, C.gold); });
      // The names stand beside the line, on the side that points away from the middle of the picture.
      const boxes = [];
      way.slice().reverse().forEach((v, i) => {
        const [x, y] = at(v), wide = size * 2.6;
        for (const [dx, dy, align] of [[9, 0, 'left'], [-9, 0, 'right'], [0, -13, 'center'], [0, 14, 'center'], [9, -11, 'left'], [-9, 11, 'right'], [9, 12, 'left'], [-9, -11, 'right']]) {
          const x0 = x + dx - (align === 'right' ? wide : align === 'center' ? wide / 2 : 0), y0 = y + dy - size * 0.6, box = [x0, y0, x0 + wide, y0 + size * 1.2];
          if (box[0] < 2 || box[2] > w - 2 || box[1] < 2 || box[3] > w - 2 || boxes.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1])) continue;
          boxes.push(box); text(g, up(v), x + dx, y + dy, { font: body(size, 600), align, color: i === 0 || v === middle ? C.gold : C.ink, halo: '#070b1b' }); return;
        }
      });
    } else text(g, up(middle), c, c - 16, { font: body(size + 1, 600), align: 'center', color: C.gold, halo: '#070b1b' });
  });
  // Every word gets a slice of the circle as wide as the number of words that hang on it.
  function lay() {
    const kids = new Map(r.order.map((v) => [v, []]));
    for (const v of r.order) if (r.prev.has(v)) kids.get(r.prev.get(v)).push(v);
    const need = new Map();
    for (const v of r.order.slice().reverse()) need.set(v, Math.max(1, kids.get(v).reduce((s, k) => s + need.get(k), 0)));
    place = new Map([[middle, { ring: 0, a: 0, from: -Math.PI / 2, wide: Math.PI * 2 }]]);
    for (const v of r.order) {
      const p = place.get(v); let a = p.from;
      for (const k of kids.get(v)) { const wide = p.wide * need.get(k) / need.get(v); place.set(k, { ring: p.ring + 1, a: a + wide / 2, from: a, wide }); a += wide; }
    }
    last = place.get(r.order[r.order.length - 1]).ring;
  }
  function tell() {
    const way = chosen && wayTo(r, chosen), s = way ? way.length - 1 : 0, much = r.order.length - 1;
    el('found').innerHTML = !much ? `<b>${up(middle)}</b> stands alone. No everyday word is one letter away from it.` : `From <b>${up(middle)}</b> to <b>${up(chosen)}</b> in ${s} step${s > 1 ? 's' : ''}: ${way.slice(1).join(', ')}. The dots are all ${num(much)} words you can reach from ${up(middle)}.`;
    el('centre').disabled = !chosen;
    el('centre').textContent = chosen ? `Put ${up(chosen)} in the middle` : 'Nobody to visit here';
  }
  function centre(w) {
    middle = w; r = rings(w); lay();
    chosen = r.order.length > 1 ? r.order[r.order.length - 1] : null; tell();
    if (calm.matches) { grown = 99; map.draw(); return; }
    grown = 0; let t = 0;
    map.play((dt) => { t += dt; grown = Math.floor(t / 0.09); return grown < last + 1; });
  }
  map.tap(({ x, y }) => {
    const c = map.w / 2, big = c - 16; let best = null, bd = 34;
    for (const v of r.order) { const p = place.get(v), d = far(p.ring) * big, q = Math.hypot(c + Math.cos(p.a) * d - x, c + Math.sin(p.a) * d - y); if (p.ring && q < bd) { bd = q; best = v; } }
    if (best) { chosen = best; grown = 99; tell(); map.draw(); }
  });
  el('centre').addEventListener('click', () => { if (chosen) centre(chosen); });
  for (const b of el.root.querySelectorAll('[data-word]')) b.addEventListener('click', () => centre(b.dataset.word));
  r = rings(middle); lay(); chosen = 'amps'; tell();
  let first = true;
  new IntersectionObserver((l) => { if (first && l[l.length - 1].isIntersecting) { first = false; centre('cold'); } }, { threshold: 0.4 }).observe(el('map'));
});
