/* The dive: how Útlendingaleikurinn shows the answers (and, at the end, who won).
   A tall sea, from a winter sky with northern lights down to the sea floor 1,000 m below, where Útlendingastofnun
   stands. Everyone's answer drops into the water on a card and sinks: the camera follows them down, the common
   answers stop near the top, and the rarest keep sinking alone, all the way to the bottom.
   Depth is points x 10: 10 pts = 100 m, 25 = 250 m, 50 = 500 m, 100 = 1,000 m (the floor).
   game.js calls UtlDive.run(); nothing here talks to the room. Players who asked their device for less motion get
   the end picture at once. */
(() => {
  const CH = 54, GAP = 8; // A card's height and the room between cards.
  const SKY = 170; // The sky above the water (px).
  const FLOOR = 1000; // Metres to the sea floor.
  // Metres to pixels: 3 px a metre for the first 100 m (so the top zone has room), then 2.
  const yOf = (m) => SKY + (m <= 100 ? m * 3 : 300 + (m - 100) * 2);
  const mOf = (y) => { const d = y - SKY; return d <= 0 ? 0 : d <= 300 ? d / 3 : 100 + (d - 300) / 2; };
  const H = yOf(FLOOR) + 120;
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const calm = () => !document.body.animate || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const fmt = (m) => Math.round(m).toLocaleString('en-US') + ' m';

  /* ---------- Pictures (all drawn here, nothing downloaded) ---------- */
  const FISH = '<svg viewBox="0 0 40 16"><path d="M2 8C8 1 20 0 30 8 20 16 8 15 2 8Z M29 8 39 2 37 8 39 14Z" fill="currentColor"/><circle cx="9" cy="7" r="1.4" fill="#02071a"/></svg>';
  const WHALE = '<svg viewBox="0 0 200 60"><path d="M4 30C10 12 40 6 80 8c40 2 70 10 90 18l22-14c-2 12-6 20-14 24 8 4 12 12 14 22l-24-12C150 52 110 56 70 54 30 52 6 46 4 30Z" fill="currentColor"/><path d="M60 50c6 6 16 8 26 6" stroke="#02071a" stroke-width="3" fill="none" opacity=".5"/></svg>';
  const SHARK = '<svg viewBox="0 0 160 50"><path d="M2 28C14 18 40 14 70 15l10-12 6 13c24 2 44 6 56 10l16-12-4 16 4 16-16-12c-14 6-40 10-70 10-30 0-58-6-72-16Z" fill="currentColor"/><circle cx="22" cy="25" r="2" fill="#5a7a9a"/></svg>';
  const JELLY = '<svg viewBox="0 0 40 60"><path d="M4 20C4 8 12 2 20 2s16 6 16 18c-4-2-8 2-12 0s-8 2-12 0-6 2-8 0Z" fill="currentColor"/><path d="M10 22c-2 10 4 18 0 30M18 22c2 12-4 20 2 34M26 22c-2 10 4 16 0 28M33 21c2 8-2 14 2 22" stroke="currentColor" stroke-width="1.6" fill="none" opacity=".7"/></svg>';
  const PUFFIN = '<svg viewBox="0 0 40 44"><ellipse cx="20" cy="30" rx="11" ry="13" fill="#0b0f1c"/><ellipse cx="22" cy="33" rx="6" ry="9" fill="#f2f5ff"/><circle cx="19" cy="13" r="9" fill="#0b0f1c"/><ellipse cx="20" cy="14" rx="6" ry="5" fill="#f2f5ff"/><path d="M25 8c7 0 12 4 12 8-4 3-9 3-12 2Z" fill="#ff6a2b"/><path d="M25 8c2 3 2 7 0 10" stroke="#f3cf7c" stroke-width="2" fill="none"/><path d="M27 13h9" stroke="#b8361a" stroke-width="1.2"/><circle cx="21" cy="13" r="1.4" fill="#0b0f1c"/><path d="M14 43h5M22 43h5" stroke="#ff7a3d" stroke-width="2.5" stroke-linecap="round"/></svg>';
  const BERG = '<svg viewBox="0 0 120 70" preserveAspectRatio="none"><path d="M0 30 20 14 34 18 50 2 70 12 86 8 104 22 120 30 110 70H8Z" fill="#dff0ff"/><path d="M50 2 58 30 46 30Z M86 8 92 30 80 30Z" fill="#a9cdf0"/><path d="M0 30h120" stroke="#fff" stroke-width="2" opacity=".7"/></svg>';
  const HILLS = '<svg viewBox="0 0 600 60" preserveAspectRatio="none"><path d="M0 60V38l40-10 50-14 60-4 40 6 30-6 60 2 40 12 40-4 50 10 60-10 50 6 60 14 20 4v16Z" fill="#081638"/><path d="M90 14l60-4 40 6 30-6 60 2-6 4-30-2-26 6-44-6-52 5Z" fill="#dce8ff" opacity=".85"/></svg>';
  const HOUSE = '<svg viewBox="0 0 170 120"><path d="M126 6v58" stroke="#c9d3e6" stroke-width="2"/><rect x="127" y="7" width="30" height="20" fill="#02529c"/><path d="M127 17h30M137 7v20" stroke="#fff" stroke-width="6"/><path d="M127 17h30M137 7v20" stroke="#dc1e35" stroke-width="3"/><rect x="10" y="50" width="120" height="66" rx="3" fill="#1b2a4c" stroke="#f3cf7c" stroke-width="2"/><path d="M4 52 70 22l66 30Z" fill="#26375e" stroke="#f3cf7c" stroke-width="2"/><g fill="#f3cf7c" opacity=".9"><rect x="22" y="64" width="16" height="14" rx="2"/><rect x="48" y="64" width="16" height="14" rx="2"/><rect x="102" y="64" width="16" height="14" rx="2"/><rect x="22" y="88" width="16" height="14" rx="2"/><rect x="102" y="88" width="16" height="14" rx="2"/></g><rect x="70" y="84" width="22" height="32" rx="2" fill="#0b1430" stroke="#f3cf7c" stroke-width="1.5"/></svg>';
  const KELP = '<svg viewBox="0 0 30 90"><path d="M15 90C5 70 25 60 12 42 4 30 20 18 14 0" stroke="currentColor" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M16 60c8-4 10-10 8-16M12 36c-8-2-10-8-8-14" stroke="currentColor" stroke-width="4" fill="none" stroke-linecap="round"/></svg>';

  // Things that live (or would stand) at a depth, with a small note. Depths in metres.
  const FACTS = [
    [60, 'puffins dive this deep for fish'],
    [75, 'Hallgrímskirkja is 74.5 m tall: its top would be here'],
    [170, 'cod (þorskur) like it around here'],
    [200, 'most of the sunlight is gone'],
    [420, 'sperm whales hunt squid this deep, and deeper'],
    [640, 'pitch black and near freezing'],
    [760, 'Greenland sharks (hákarl) swim here. They live for hundreds of years'],
    [914, 'Esja is 914 m tall: it would just fit down here'],
  ];
  // [what, metres, left %, size px, colour, seconds to swim across (0: stays), flip]
  const LIFE = [
    ['fish', 40, 8, 26, '#8fd3ff', 22, 0], ['fish', 48, 18, 18, '#8fd3ff', 22, 0], ['fish', 44, 26, 22, '#8fd3ff', 22, 0],
    ['fish', 150, 70, 40, '#5f9fd6', 30, 1], ['fish', 165, 82, 34, '#5f9fd6', 30, 1],
    ['whale', 400, 10, 190, '#123d75', 60, 0],
    ['shark', 740, 60, 150, '#1a3358', 70, 1],
    ['jelly', 560, 84, 30, '#c58cff', 0, 0], ['jelly', 860, 14, 24, '#7fe0ff', 0, 0], ['jelly', 690, 30, 18, '#ff8ccf', 0, 0],
  ];

  function world(lines) {
    const w = mk('div', 'dv-world');
    w.style.height = H + 'px';
    const sky = mk('div', 'dv-sky'); sky.style.height = (SKY + 2) + 'px';
    sky.append(mk('i', 'dv-aurora a1'), mk('i', 'dv-aurora a2'));
    const hills = mk('div', 'dv-hills'); hills.innerHTML = HILLS; sky.appendChild(hills);
    const berg = mk('div', 'dv-berg'); berg.innerHTML = BERG;
    const puffin = mk('div', 'dv-puffin'); puffin.innerHTML = PUFFIN; berg.appendChild(puffin);
    sky.appendChild(berg);
    const water = mk('div', 'dv-water'); water.style.top = SKY + 'px'; water.style.height = (H - SKY) + 'px';
    water.append(mk('i', 'dv-rays'), mk('i', 'dv-snow'));
    const waves = mk('div', 'dv-waves'); waves.style.top = (SKY - 9) + 'px';
    w.append(sky, water, waves);
    // The ruler on the right: every 100 m.
    for (let m = 100; m < FLOOR; m += 100) { const t = mk('i', 'dv-tick', m + ' m'); t.style.top = yOf(m) + 'px'; w.appendChild(t); }
    FACTS.forEach(([m, text]) => { const f = mk('p', 'dv-fact', text); f.style.top = yOf(m) + 'px'; w.appendChild(f); });
    LIFE.forEach(([kind, m, x, size, col, secs, flip]) => {
      const c = mk('i', 'dv-life dv-' + kind + (flip ? ' flip' : ''));
      c.innerHTML = { fish: FISH, whale: WHALE, shark: SHARK, jelly: JELLY }[kind];
      Object.assign(c.style, { top: yOf(m) + 'px', left: x + '%', width: size + 'px', color: col });
      if (secs) c.style.animationDuration = secs + 's';
      w.appendChild(c);
    });
    // The sea floor, with Útlendingastofnun on it.
    const floor = mk('div', 'dv-floor'); floor.style.top = yOf(FLOOR) + 'px'; floor.style.height = (H - yOf(FLOOR)) + 'px';
    const house = mk('div', 'dv-house'); house.innerHTML = HOUSE;
    floor.appendChild(house);
    [4, 12, 30, 70, 88, 95].forEach((x, k) => { const kelp = mk('i', 'dv-kelp'); kelp.innerHTML = KELP; kelp.style.left = x + '%'; kelp.style.animationDelay = (-k * 0.7) + 's'; floor.appendChild(kelp); });
    w.appendChild(floor);
    // The lines where answers stop: one per tier (or per place, at the end).
    const lineEls = lines.map((L) => {
      const line = mk('div', 'dv-line' + (L.cls ? ' ' + L.cls : ''));
      line.style.top = yOf(L.m) + 'px';
      line.append(mk('span', null, L.name), mk('b', null, L.right)); // b sits right after the name.
      w.appendChild(line);
      return line;
    });
    return { w, lineEls };
  }

  /* cards: [{ who, ans, tier, pts, only, me, m }]: m is how deep it stops (0 = it floats on top).
     lines: [{ m, name, right, cls }]. opts.bonus: text for the "nobody else said it" sticker.
     Returns { ms, stop }: ms is how long the dive takes (0 when nothing moves). */
  function run(host, cards, lines, opts) {
    opts = opts || {};
    host.textContent = '';
    host.classList.add('dv');
    const view = mk('div', 'dv-view');
    const { w, lineEls } = world(lines);
    view.appendChild(w);
    const meter = mk('div', 'dv-meter'); meter.append(mk('small', null, 'Depth'), mk('b', null, '0 m'));
    const mine = mk('div', 'dv-mine'); mine.append(mk('small', null, opts.mineLabel || 'You'), mk('b', null, ''));
    const flash = mk('i', 'dv-flash');
    view.append(meter, mine, flash);
    host.appendChild(view);
    const V = view.clientHeight || 480;
    const camTo = (c) => { w.style.transform = 'translate3d(0,' + -Math.round(c) + 'px,0)'; };

    // Who goes where. The deepest cards lead the way down; every group of cards that stops at the same depth keeps
    // its shape, so cards never run into each other.
    const list = cards.map((c, k) => Object.assign({ k }, c)).sort((a, b) => b.m - a.m || a.k - b.k);
    const two = list.length > 1 && !opts.oneColumn;
    list.forEach((c, k) => {
      c.row = two ? Math.floor(k / 2) : k;
      c.col = two ? k % 2 : -1;
      c.y0 = -CH - 14 - c.row * (CH + GAP); // Start: above the top of the picture, falling in.
    });
    const groups = [];
    list.forEach((c) => { let g = groups.find((x) => x.m === c.m); if (!g) groups.push(g = { m: c.m, cards: [] }); g.cards.push(c); });
    groups.sort((a, b) => b.m - a.m); // Deepest first.
    let prev = Infinity;
    groups.forEach((g) => {
      const low = Math.max(...g.cards.map((c) => c.y0));
      const stopAt = g.m > 0 ? yOf(g.m) - CH - 4 : SKY - CH * 0.55; // Top of the lowest card when it stops.
      g.T = Math.min(prev, stopAt - low);
      prev = g.T;
    });
    groups.reverse(); // Now shallowest first: the order they stop in.

    list.forEach((c) => {
      const card = mk('div', 'dv-card t' + c.tier + (c.me ? ' me' : '') + (c.col < 0 ? ' cc' : ' c' + c.col) + (c.m ? '' : ' float'));
      card.append(mk('span', 'who', c.who), mk('span', 'ans', c.ans));
      if (c.only && opts.bonus) card.appendChild(mk('em', 'only', c.me ? opts.bonus : opts.bonusOther || opts.bonus));
      c.el = card;
      w.appendChild(card);
    });
    const place = (c, s) => { c.y = c.y0 + Math.min(s, c.group.T); c.el.style.transform = (c.col < 0 ? 'translate3d(-50%,' : 'translate3d(0,') + c.y + 'px,0)'; };
    groups.forEach((g) => g.cards.forEach((c) => { c.group = g; }));
    const camFor = (y) => Math.max(0, Math.min(H - V, y + CH - V * 0.62));
    const deepest = groups[groups.length - 1];
    const setMeter = (y) => { meter.lastChild.textContent = fmt(Math.min(FLOOR, mOf(y + CH + 4))); };
    const me = list.find((c) => c.me);
    const showMine = () => { if (me && opts.mineText) { mine.lastChild.textContent = opts.mineText; mine.classList.add('on'); } };

    // The end picture straight away: for less motion, or when there are no cards.
    if (calm() || !list.length) {
      list.forEach((c) => place(c, Infinity));
      const low = deepest ? Math.max(...deepest.cards.map((c) => c.y)) : 0;
      camTo(camFor(low)); setMeter(low); showMine();
      lineEls.forEach((l) => l.classList.add('passed'));
      return { ms: 0, stop() {} };
    }

    // The schedule: one leg down to each group's stop, with a short pause when it lands.
    const legs = [];
    let from = 0, t = 350; // A moment to see the cards coming.
    groups.forEach((g) => {
      const dist = g.T - from;
      const dur = dist <= 0 ? 0 : (legs.length ? 380 : 520) + dist / 1.5;
      legs.push({ g, from, to: g.T, t0: t, t1: t + dur });
      t += dur + (g.m ? 420 : 260);
      from = g.T;
    });
    const total = t;
    let stopped = false, raf = 0, bubT = 0;
    const start = performance.now();
    list.forEach((c) => place(c, 0));
    camTo(0);

    function land(g) {
      g.cards.forEach((c, k) => {
        const big = c.tier >= 3;
        c.el.classList.add('landed');
        c.el.animate([{ transform: c.el.style.transform + ' scale(1.08)' }, { transform: c.el.style.transform }], { duration: 380, easing: 'cubic-bezier(.3,1.6,.5,1)' });
        const pop = mk('i', 'dv-pop t' + c.tier, c.label || '');
        pop.style.transform = 'translate3d(0,' + c.y + 'px,0)';
        pop.style.left = (c.col < 0 ? w.clientWidth / 2 : c.el.offsetLeft + c.el.offsetWidth / 2) + 'px';
        w.appendChild(pop);
        pop.animate([{ opacity: 0, translate: '-50% 0' }, { opacity: 1, translate: '-50% -34px', offset: 0.25 }, { opacity: 0, translate: '-50% -70px' }], { duration: 1500, delay: k * 60, easing: 'ease-out', fill: 'both' }).onfinish = () => pop.remove();
        if (c.m && (big || opts.burstAll)) burst(c, big ? 16 : 8);
        if (c.m === 0) splash(c);
      });
      if (g.m) {
        const tierLine = lineEls.find((l, i) => lines[i].m === g.m);
        if (tierLine) tierLine.classList.add('hit');
      }
      const top = Math.max(...g.cards.map((c) => c.tier));
      if (g.m && top >= 3) {
        flash.className = 'dv-flash t' + top;
        flash.animate([{ opacity: 0 }, { opacity: top >= 4 ? 0.55 : 0.3 }, { opacity: 0 }], { duration: 750, easing: 'ease-out' });
        if (top >= 4 || opts.shakeLast === g) view.animate([{ translate: '0 0' }, { translate: '-5px 2px' }, { translate: '5px -2px' }, { translate: '-3px 1px' }, { translate: '0 0' }], { duration: 360 });
      }
      if (g.cards.includes(me)) showMine();
      if (opts.onLand) opts.onLand(g);
    }
    function burst(c, n) {
      const cx = c.col < 0 ? w.clientWidth / 2 : c.el.offsetLeft + c.el.offsetWidth / 2, cy = c.y + CH / 2;
      for (let i = 0; i < n; i++) {
        const p = mk('i', 'dv-spark t' + c.tier);
        p.style.left = cx + 'px'; p.style.top = cy + 'px';
        w.appendChild(p);
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.4, r = 50 + Math.random() * 60;
        p.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: 'translate(calc(-50% + ' + Math.cos(a) * r + 'px), calc(-50% + ' + Math.sin(a) * r * 0.7 + 'px)) scale(.3)', opacity: 0 }],
          { duration: 700 + Math.random() * 300, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => p.remove();
      }
    }
    function splash(c) {
      const cx = c.col < 0 ? w.clientWidth / 2 : c.el.offsetLeft + c.el.offsetWidth / 2;
      for (let i = 0; i < 9; i++) {
        const p = mk('i', 'dv-drop');
        p.style.left = cx + (i - 4) * 9 + 'px'; p.style.top = SKY - 4 + 'px';
        w.appendChild(p);
        const up = 24 + Math.random() * 26;
        p.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: 'translate(' + (i - 4) * 4 + 'px,' + -up + 'px)', opacity: 1, offset: 0.45 }, { transform: 'translate(' + (i - 4) * 7 + 'px,6px)', opacity: 0 }],
          { duration: 650, easing: 'ease-out' }).onfinish = () => p.remove();
      }
    }
    function bubbles(now) { // A trail of bubbles behind the cards that are still sinking.
      if (now - bubT < 110) return;
      bubT = now;
      list.forEach((c) => {
        if (c.landed || c.y < SKY || Math.random() < 0.45) return;
        const b = mk('i', 'dv-bub');
        const x = (c.col < 0 ? w.clientWidth / 2 : c.el.offsetLeft + c.el.offsetWidth / 2) + (Math.random() - 0.5) * 120;
        b.style.left = x + 'px'; b.style.top = c.y - 6 + 'px';
        const s = 4 + Math.random() * 7; b.style.width = b.style.height = s + 'px';
        w.appendChild(b);
        b.animate([{ transform: 'translate(0,0)', opacity: 0.8 }, { transform: 'translate(' + (Math.random() - 0.5) * 20 + 'px,-110px)', opacity: 0 }], { duration: 1100, easing: 'ease-out' }).onfinish = () => b.remove();
      });
    }

    let leg = 0;
    const step = (now) => {
      if (stopped) return;
      const t = now - start;
      while (leg < legs.length && t >= legs[leg].t1) {
        const L = legs[leg];
        L.g.cards.forEach((c) => { c.landed = true; place(c, L.to); });
        land(L.g);
        leg++;
      }
      let s;
      if (leg >= legs.length) s = legs.length ? legs[legs.length - 1].to : 0;
      else {
        const L = legs[leg];
        s = t < L.t0 ? L.from : L.from + (L.to - L.from) * ease((t - L.t0) / Math.max(1, L.t1 - L.t0));
      }
      list.forEach((c) => { if (!c.landed) place(c, s); });
      const moving = list.filter((c) => !c.landed);
      const lead = Math.max(...(moving.length ? moving : list).map((c) => c.y));
      camTo(camFor(lead));
      setMeter(lead);
      lineEls.forEach((l, i) => { if (!l.classList.contains('passed') && lead + CH > yOf(lines[i].m)) l.classList.add('passed'); });
      bubbles(now);
      if (leg < legs.length) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return { ms: total, stop() { stopped = true; cancelAnimationFrame(raf); } };
  }

  /* The surface: a strip of the same sea, for the menu and the question screen. Players hang as name tags over the
     water and drop in, bobbing, when they lock in an answer (no answer is shown, only that they have one).
     Returns { el, set(names, done, me) }. */
  function surface(host, opts) {
    opts = opts || {};
    const s = mk('div', 'dv-surf' + (opts.cls ? ' ' + opts.cls : ''));
    s.setAttribute('aria-hidden', 'true');
    const sky = mk('div', 'dv-sky');
    sky.append(mk('i', 'dv-aurora a1'), mk('i', 'dv-aurora a2'));
    const hills = mk('div', 'dv-hills'); hills.innerHTML = HILLS; sky.appendChild(hills);
    const berg = mk('div', 'dv-berg'); berg.innerHTML = BERG;
    const puffin = mk('div', 'dv-puffin'); puffin.innerHTML = PUFFIN; berg.appendChild(puffin);
    sky.appendChild(berg);
    const water = mk('div', 'dv-water'); water.appendChild(mk('i', 'dv-rays'));
    const fish = mk('i', 'dv-life dv-fish'); fish.innerHTML = FISH; Object.assign(fish.style, { color: '#8fd3ff', width: '24px', animationDuration: '16s' }); water.appendChild(fish);
    const waves = mk('div', 'dv-waves');
    const tags = mk('div', 'dv-tags');
    s.append(sky, water, waves, tags);
    host.appendChild(s);
    const shown = new Map();
    return {
      el: s,
      set(names, done, me) {
        const n = names.length;
        names.forEach((name, i) => {
          let t = shown.get(name);
          if (!t) {
            t = mk('span', 'dv-tag' + (name === me ? ' me' : ''));
            t.append(mk('i', null, '✓'), document.createTextNode(name));
            tags.appendChild(t); shown.set(name, t);
            if (!calm() && !(opts.seen && opts.seen.has(name))) t.animate([{ opacity: 0, translate: '0 -16px' }, { opacity: 1, translate: '0 0' }], { duration: 300, easing: 'ease-out' });
            if (opts.seen) opts.seen.add(name);
          }
          t.style.left = (n > 3 ? 13 + i * 74 / (n - 1) : (i + 0.5) / n * 100) + '%'; // A name is at most 26 % wide: the first and the last stay inside.
          t.style.animationDelay = (-i * 0.37) + 's';
          // Two rows, so 8 names fit on a phone: hanging in the sky, then floating in the water.
          const top = 8 + (i % 2) * 26, drop = 84 + (i % 2) * 14 - top;
          t.style.top = top + 'px'; t.style.setProperty('--drop', drop + 'px');
          const was = t.classList.contains('in'), now = done.includes(name);
          if (now && !was) {
            t.classList.add('in');
            if (!calm()) {
              t.animate([{ translate: '0 0' }, { translate: '0 ' + drop + 'px', offset: 0.7 }, { translate: '0 ' + (drop - 6) + 'px', offset: 0.85 }, { translate: '0 ' + drop + 'px' }], { duration: 650, easing: 'cubic-bezier(.5,0,.6,1)' });
              const x = t.offsetLeft;
              for (let k = 0; k < 7; k++) {
                const d = mk('i', 'dv-drop');
                d.style.left = x + (k - 3) * 7 + 'px'; d.style.top = '80px';
                tags.appendChild(d);
                d.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: 'translate(' + (k - 3) * 4 + 'px,' + -(16 + Math.random() * 18) + 'px)', opacity: 1, offset: 0.45 }, { transform: 'translate(' + (k - 3) * 7 + 'px,6px)', opacity: 0 }],
                  { duration: 600, delay: 420, easing: 'ease-out', fill: 'backwards' }).onfinish = () => d.remove();
              }
            }
          } else if (!now && was) t.classList.remove('in');
        });
        for (const [name, t] of shown) if (!names.includes(name)) { t.remove(); shown.delete(name); }
      },
    };
  }

  window.UtlDive = { run, surface, yOf, FLOOR };
})();
