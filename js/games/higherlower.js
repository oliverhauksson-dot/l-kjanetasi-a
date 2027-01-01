/* Higher or Lower: Price Edition. Loaded on demand by js/arcade.js the first time the game is opened.
   Two big cards: the first thing shows its price, the second one hides it. Guess if the hidden price is HIGHER or LOWER.
   Right: +1, and the second card moves into the place of the first one. Wrong: game over. The score is how many you got right
   in a row. If two prices are the same, both answers are right.
   All kinds of things are mixed, so a supercar can meet a watch, a tower or a pizza. The more you get right, the closer the two
   prices are to each other (GAP and APART in the questions file). A card is not used twice in one run.
   The game fills the screen (fills, see fit() in js/arcade.js): the cards are side by side on a wide screen and one above the
   other on an upright one. The look and all the sizes are in css/arcade.css.
   The cards are not in this file: they are in higher-or-lower-questions.txt at the top of the site, so they are easy to change
   (see the notes at the top of that file). */
(() => {
  const { $, setScore, over, sfx, calm } = Arcade;

  const FILE = 'higher-or-lower-questions.txt';
  const HARDEST = 20; // With this many right in a row, "GAP: x10 to x2" has gone all the way from x10 to x2.
  const SAME = 0.25; // Two cards of the same topic next to each other: only a quarter as likely, because mixing is the fun of it.
  const LATELY = 250; // The last cards that were shown, also in the runs before, hardly come up again.
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

  /* ---------- Reading the questions file ---------- */
  // Digits, with spaces, commas or apostrophes between thousands. A dot is for cents (4.50).
  function toNumber(s) {
    const t = s.replace(/[\s,'’]/g, '');
    return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
  }
  const EMOJI = /^(\p{Extended_Pictographic}|\p{Regional_Indicator})[\p{Extended_Pictographic}\p{Regional_Indicator}‍️\p{Emoji_Modifier}]*\s*/u;
  const splitEmoji = (s) => { const m = s.match(EMOJI); return m ? [m[0].trim(), s.slice(m[0].length).trim()] : ['', s.trim()]; };
  // "x10" or "x10 to x2": the number for the start of a run, and the one for when it is hardest. null if it is written wrong.
  function range(text, read) {
    const p = text.split(/\s+to\s+/i).map(read);
    return p.length < 3 && p.every((n) => n > 0) ? [p[0], p[p.length - 1]] : null;
  }
  function parse(text) {
    const quiz = { gap: [10, 2], apart: [50, 10], topics: [], skipped: [] }; let topic = null;
    text.split(/\r?\n/).forEach((raw, i) => {
      const line = raw.trim(), skip = (why) => quiz.skipped.push([i + 1, raw, why]);
      if (!line || line.startsWith('#')) return;
      const head = line.match(/^(GAP|APART|TOPIC|UNIT|SHARE|PHOTOS)\s*:\s*(.*)$/i);
      if (head) {
        const kind = head[1].toUpperCase(), value = head[2].trim();
        if (kind === 'GAP') {
          const r = range(value, (x) => (/^x/i.test(x) && toNumber(x.slice(1)) > 1 ? toNumber(x.slice(1)) : NaN));
          if (r) quiz.gap = r; else skip('GAP must be like GAP: x4 or GAP: x10 to x2');
        } else if (kind === 'APART') {
          const r = range(value, (x) => (/%$/.test(x) ? toNumber(x.slice(0, -1)) : NaN));
          if (r) quiz.apart = r; else skip('APART must be like APART: 10% or APART: 50% to 10%');
        } else if (kind === 'TOPIC') {
          const [emoji, name] = splitEmoji(value);
          topic = { emoji: emoji || '💰', name, unit: '', share: 1, whole: false, cards: [] }; quiz.topics.push(topic);
        } else if (!topic) skip(kind + ' must come after a TOPIC line');
        else if (kind === 'UNIT') topic.unit = value;
        else if (kind === 'SHARE') { if (toNumber(value) > 0) topic.share = toNumber(value); else skip('SHARE needs a number, like SHARE: 3'); }
        else if (/^(whole|full)$/i.test(value)) topic.whole = /^whole$/i.test(value);
        else skip('PHOTOS must be full or whole');
        return;
      }
      // After the price, optional parts split by | : a photo, the photo's credit, and the word whole, full or top (how the photo of this card is shown).
      // The photo is a Wikimedia Commons file name (File:Ferrari LaFerrari.jpg) or a link that starts with https://
      const parts = line.split('|').map((x) => x.trim()), last = parts.length > 1 ? parts[parts.length - 1].toLowerCase() : '';
      const how = /^(whole|full|top)$/.test(last) ? last : ''; if (how) parts.pop();
      const [body, photoPart = '', credit = ''] = parts;
      const photo = /^file:/i.test(photoPart) ? photoPart.replace(/^file:\s*/i, 'File:') : /^https:\/\/\S+$/.test(photoPart) ? photoPart : '';
      if (photoPart && !photo) skip('the photo must be File:name.jpg from Wikimedia Commons, or a link that starts with https:// (the card is still used, without the photo)');
      const eq = body.lastIndexOf('=');
      if (eq < 0) { skip('no = sign'); return; }
      if (!topic) { skip('this card comes before the first TOPIC line'); return; }
      const value = toNumber(body.slice(eq + 1).replace('$', '')), [emoji, name] = splitEmoji(body.slice(0, eq));
      if (!name) { skip('no name before the = sign'); return; }
      if (!(value > 0)) { skip('the price after = is not a number'); return; }
      // Words in brackets at the end, like "LaFerrari (new in 2013)", show as a small line under the name.
      const m = name.match(/^(.+?)\s*\(([^()]*)\)$/);
      topic.cards.push({ rank: topic.cards.length, name, short: m ? m[1] : name, note: m ? m[2] : '', value, emoji: emoji || topic.emoji, photo, credit, whole: how ? how === 'whole' : topic.whole, top: how === 'top', topic });
    });
    quiz.topics = quiz.topics.filter((t) => t.cards.length);
    quiz.cards = quiz.topics.flatMap((t) => t.cards);
    return quiz;
  }

  let quiz = null, quizError = '', ready = null;
  // Asks the server every time if the file changed (no-cache), so new prices show up right away.
  // If it could not load (no internet for a moment), the next time the game is opened asks again.
  const ask = () => ready || (ready = fetch((Arcade.root || '') + FILE, { cache: 'no-cache' }) // From the site's top folder, also on the game's own page.
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })
    .then((text) => {
      if (!/^TOPIC:/m.test(text)) throw new Error('not the price list'); // The login page of a wifi, for example.
      quiz = parse(text);
      if (quiz.skipped.length) console.warn('Higher or Lower skipped these lines in ' + FILE + ':', quiz.skipped);
      if (quiz.cards.length < 3) quizError = 'There are no questions yet. ' + FILE + ' needs at least 3 cards.';
    })
    .catch(() => { quizError = 'The questions could not load. Check your connection and try again.'; ready = null; }));
  ask();

  /* ---------- Which card comes next ---------- */
  // A range from the questions file (x10 to x2) at this score: x10 at the start, x2 from HARDEST right in a row.
  const at = ([from, to], score) => from + (to - from) * Math.min(1, score / HARDEST);
  const times = (a, b) => Math.max(a.value, b.value) / Math.min(a.value, b.value); // How many times more the dearer one of two cards costs.
  // Far enough apart that somebody can know the answer, and near enough to make you think.
  const apart = (a, b, score) => times(a, b) >= 1 + at(quiz.apart, score) / 100;
  const near = (a, b, score) => apart(a, b, score) && times(a, b) <= at(quiz.gap, score);
  // The same name (a player who was sold twice) or the same photo: these are never next to each other.
  const twins = (a, b) => a.short === b.short || (!!a.photo && a.photo === b.photo);
  // One of the list, by chance. One with a bigger weight is more likely.
  function pick(list, weight) {
    let x = Math.random() * list.reduce((sum, e) => sum + weight(e), 0);
    return list.find((e) => (x -= weight(e)) < 0) || list[list.length - 1];
  }

  /* ---------- Photos and prices ---------- */
  const commons = (photo) => encodeURIComponent(photo.slice(5).trim().replace(/ /g, '_'));
  // The site has its own copy of the photos: File:Ferrari LaFerrari.jpg is images/prices/ferrari-laferrari.webp.
  const own = (photo) => (Arcade.root || '') + 'images/prices/' + photo.slice(5).replace(/\.\w+$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.webp';
  // Where to ask for a photo, one place after the other. One that has no copy on the site yet comes from Wikimedia Commons, 960 pixels wide.
  const places = (photo) => (photo.startsWith('File:') ? [own(photo), 'https://commons.wikimedia.org/wiki/Special:FilePath/' + commons(photo) + '?width=960'] : [photo]);
  const more = (img) => { const url = img.places.shift(); if (url) img.src = url; return !!url; }; // Asks at the next place. false: there is none left.
  const load = (img) => { img.places = places(img.of.photo); more(img); };
  const photoOf = (c) => { const img = new Image(); img.of = c; img.alt = ''; load(img); return img; };
  // The photo's credit links to the photo's own page on Commons.
  const sourcePage = (photo) => (photo.startsWith('File:') ? 'https://commons.wikimedia.org/wiki/File:' + commons(photo) : photo);
  // A price in two parts, the number and the word after it: $2.30, $45, $2,495, $1.96 million, $12.8 billion.
  // like is the price it is counting up to: then it keeps that one's word and decimals all the way, so the price tag does not jump.
  function price(v, like = v) {
    const [size, word] = like >= 999.95e6 ? [1e9, 'billion'] : like >= 999950 ? [1e6, 'million'] : [1, ''];
    const n = like / size, cents = Number.isInteger(like) ? 0 : 2; // $2.30 and $849.99 always have two decimals, as in a shop.
    const digits = size === 1 ? cents : (String(Number(n.toFixed(n < 10 ? 2 : 1))).split('.')[1] || '').length;
    return ['$' + (v / size).toLocaleString('en', { minimumFractionDigits: digits, maximumFractionDigits: digits }), word];
  }
  const money = (v) => price(v).join(' ').trim();
  // How wide a price is in Archivo Wide, measured in letter heights: it decides how big the letters on the price tag can be.
  const wide = (text) => [...text].reduce((sum, c) => sum + (c === ',' || c === '.' ? 0.4 : 0.93), 0.05);
  // A right guess sounds like the till in a shop: the drawer, then the bell.
  function till() {
    sfx.tone(140, 0.06, 'square', 0.04);
    setTimeout(() => { sfx.tone(1568, 0.35, 'triangle', 0.06); sfx.tone(2093, 0.5, 'triangle', 0.045); }, 70);
  }
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

  const game = {
    dom: true, fills: true, color: 'var(--cyan)', title: 'Higher or Lower: Price Edition', label: 'In a row',
    hint: 'Tap <b>HIGHER</b> or <b>LOWER</b>, or press <kbd>↑</kbd> / <kbd>↓</kbd>',
    shareText: (s) => 'I guessed ' + s.score + (s.score === 1 ? ' price' : ' prices in a row') + ' in Higher or Lower: Price Edition on jurtu.com. Can you beat it?',
    reset() {
      this.stop();
      this.score = 0; this.lock = true;
      const box = $('#mem'); box.className = 'hl'; box.onclick = null; box.innerHTML = '';
      this.box = box;
      const run = this.run = {}; // A new run (Play again) makes the old one's waiting steps do nothing.
      if (!quiz && !ready) quizError = '';
      if (quiz || quizError) this.begin();
      else {
        box.append(el('p', 'hlmsg', 'Loading the prices...'));
        ask().then(() => { if (this.run === run) this.begin(); });
      }
    },
    begin() {
      const box = this.box; box.innerHTML = '';
      if (quizError) {
        const note = el('div', 'hlmsg'); note.append(el('p', '', quizError));
        if (!quiz) { // It could not load: a button that asks for the file again.
          const again = el('button', 'hlb hi', 'TRY AGAIN'); again.addEventListener('click', () => this.reset());
          note.append(again);
        }
        box.append(note); return;
      }
      this.used = new Set();
      this.view = el('div', 'hlview'); this.row = el('div', 'hlrow'); this.view.append(this.row);
      this.askEl = el('p', 'hlask');
      const btns = el('div', 'hlbtns');
      this.hiBtn = el('button', 'hlb hi'); this.hiBtn.innerHTML = '<span aria-hidden="true">▲</span> HIGHER';
      this.loBtn = el('button', 'hlb lo'); this.loBtn.innerHTML = '<span aria-hidden="true">▼</span> LOWER';
      this.hiBtn.addEventListener('click', () => this.guess(1));
      this.loBtn.addEventListener('click', () => this.guess(-1));
      btns.append(this.hiBtn, this.loBtn);
      box.append(this.view, this.askEl, btns);
      if (local && quiz.skipped.length) {
        // Only on your own computer (python3 serve.py): which lines of the questions file were skipped, and why.
        const warn = el('div', 'hlwarn');
        warn.append(el('b', '', 'Skipped lines in ' + FILE + ' (only you see this, on localhost):'));
        quiz.skipped.forEach(([n, raw, why]) => warn.append(el('span', '', 'Line ' + n + ': ' + raw.trim() + '  (' + why + ')')));
        box.append(warn);
      }
      const first = this.next(null, 0);
      this.show(first, this.next(first, 0));
    },

    /* ---------- The cards ---------- */
    lately: [],
    // The card to put next to beside. First which kind of thing it is (SHARE in the questions file), then which one of them.
    // The ones near the top of a topic are the most famous: they come up most, above all at the start of a run.
    next(beside, score) {
      const again = !Arcade.trying() && new Set(this.lately); // In Jurtu Rivals both friends get the same cards, whatever they played before.
      const free = quiz.cards.filter((c) => c !== beside && !this.used.has(c) && !(beside && twins(c, beside)));
      const kinds = quiz.topics.map((t) => [t, free.filter((c) => c.topic === t && (!beside || near(c, beside, score)))]).filter(([, cards]) => cards.length);
      let c;
      if (kinds.length) {
        const [, cards] = pick(kinds, ([t, list]) => t.share * Math.min(1, list.length / 5) * (beside && t === beside.topic ? SAME : 1));
        const soft = 20 + 8 * Math.min(score, HARDEST);
        c = pick(cards, (x) => Math.pow(x.rank + soft, -1.5) * (again && again.has(x) ? 0.1 : 1));
      } else {
        // Nothing fits (almost nothing costs as much as the space station): the one that comes closest. When all cards are used, they come back.
        const list = free.length ? free : quiz.cards.filter((x) => x !== beside), far = (x) => (apart(x, beside, score) ? times(x, beside) : 1e12);
        c = list.reduce((best, x) => (far(x) < far(best) ? x : best));
      }
      this.used.add(c); this.lately.push(c); if (this.lately.length > LATELY) this.lately.shift();
      return c;
    },
    card(c, shown) {
      const b = el('div', 'hlc' + (!c.photo ? ' drawn' : c.whole ? ' whole' : ''));
      const pic = el('div', 'hlp'), text = el('div', 'hlt');
      pic.append(el('span', 'hle', c.emoji)); // The emoji is there until the photo has loaded, and stays if there is none.
      if (c.photo) {
        const img = this.ahead && this.ahead.of === c ? this.ahead : photoOf(c); // The one that prepare() asked for, if this is that card.
        const on = () => { img.classList.toggle('tall', img.naturalHeight > img.naturalWidth * 1.1); img.classList.add('on'); };
        let again = true;
        const off = () => { // It did not come from anywhere: asked for once more after a second. If that fails too, the emoji stays.
          if (more(img)) return;
          if (again) { again = false; setTimeout(() => { if (b.isConnected) load(img); }, 1000); return; }
          b.classList.remove('whole'); b.classList.add('drawn'); pic.replaceChildren(pic.firstChild);
        };
        img.className = 'hlimg' + (c.top ? ' top' : ''); img.onload = on; img.onerror = off; pic.append(img);
        if (img.complete) { if (img.naturalWidth) on(); else off(); }
        if (c.credit) { // The photographer and licence, as free photos (like Wikimedia Commons) ask. It links to the photo's own page.
          const a = el('a', 'hlcred', c.credit); a.href = sourcePage(c.photo); a.target = '_blank'; a.rel = 'noopener'; pic.append(a);
        }
      }
      b.num = el('span', 'hlprice'); if (shown) this.write(b.num, c.value); else b.num.textContent = '$?';
      text.append(el('b', 'hln', c.short), el('small', 'hls', [c.note, c.topic.unit.replace(/ /g, '\u00a0')].filter(Boolean).join('\u00a0· ')), b.num);
      b.append(pic, text);
      return b;
    },
    upright() { return getComputedStyle(this.row).flexDirection === 'column'; }, // The cards are one above the other.
    // Writes a price on a tag. --one and --two are how wide it is on one line and on two, for the size of the letters.
    write(node, v, like = v) {
      const [n, word] = price(v, like), w = wide(price(like)[0]);
      node.replaceChildren(el('span', '', n)); if (word) node.append(el('small', '', word));
      node.style.setProperty('--one', word ? w + 2.75 : w); node.style.setProperty('--two', w);
    },
    // Two new cards on the table.
    show(left, right) {
      this.left = left; this.right = right;
      this.leftEl = this.card(left, true); this.rightEl = this.card(right, false);
      this.row.style.transition = 'none'; this.row.style.transform = '';
      this.row.replaceChildren(this.leftEl, this.rightEl);
      this.settled();
    },
    // The cards stand still: the question under them, and the next card gets ready.
    settled() {
      this.askEl.replaceChildren('Higher or lower than ', el('b', '', this.left.short), '?');
      this.prepare(3);
      this.lock = false;
    },
    // Picks the next card and loads its photo, so it is there when the card slides in. A photo that can't load: another card comes
    // instead, so no card is without a picture. After three of them the internet is gone, and the card shows its emoji.
    // Not in Jurtu Rivals: both friends get the same cards there.
    prepare(tries) {
      const run = this.run, c = this.coming = this.next(this.right, this.score + 1);
      if (!c.photo) return;
      const img = this.ahead = photoOf(c); // card() takes this very picture later.
      img.onerror = () => { if (!more(img) && tries > 1 && this.run === run && this.ahead === img && !Arcade.trying()) this.prepare(tries - 1); };
    },

    /* ---------- Playing ---------- */
    later(fn, ms) { const run = this.run; this.timers.push(setTimeout(() => { if (this.run === run) fn(); }, ms)); },
    timers: [],
    guess(dir) {
      if (!Arcade.playing() || this.lock || !this.right) return;
      this.lock = true;
      const a = this.left, b = this.right;
      const right = b.value === a.value || (dir > 0 ? b.value > a.value : b.value < a.value);
      (dir > 0 ? this.hiBtn : this.loBtn).classList.add('picked');
      this.countUp(this.rightEl.num, b.value, () => {
        this.hiBtn.classList.remove('picked'); this.loBtn.classList.remove('picked');
        this.rightEl.classList.add(right ? 'ok' : 'bad');
        if (!right) {
          sfx.hit(); // The game over screen shakes and plays the lose sound.
          this.ending = () => {
            this.ending = null;
            over(this.score, a.short + ': ' + money(a.value) + '. ' + b.short + ': ' + money(b.value) + '. ' + this.score + ' right in a row.');
          };
          this.later(this.ending, 1100);
          return;
        }
        this.score++; setScore(this.score); till();
        if (this.score === 10) Arcade.stat('quiz10'); // For the Know-it-all badge.
        this.later(() => this.slide(), 600);
      });
    },
    // The hidden price counts up from 0, with a tick sound.
    countUp(node, value, done) {
      const ms = calm() ? 0 : 600, t0 = performance.now();
      let lastTick = 0;
      const step = (t) => {
        const k = ms ? Math.min(1, (t - t0) / ms) : 1, e = 1 - Math.pow(1 - k, 3);
        const v = value * e, shown = Number.isInteger(value) ? Math.round(v) : v;
        this.write(node, k >= 1 ? value : shown, value);
        if (t - lastTick > 70 && k < 1) { lastTick = t; sfx.tone(500 + 500 * e, 0.03, 'square', 0.025); }
        if (k < 1) this.raf = requestAnimationFrame(step); else done();
      };
      this.raf = requestAnimationFrame(step);
    },
    // Right guess: the second card moves into the place of the first one, and the next card comes in.
    slide() {
      this.left = this.right; this.right = this.coming;
      const incoming = this.card(this.right, false);
      this.row.append(incoming);
      const settle = () => {
        this.leftEl.remove();
        this.row.style.transition = 'none'; this.row.style.transform = '';
        this.leftEl = this.rightEl; this.rightEl = incoming;
        this.leftEl.classList.remove('ok');
        this.settled();
      };
      if (calm()) { settle(); return; }
      void this.row.offsetWidth;
      this.row.style.transition = 'transform .45s cubic-bezier(.3, .7, .2, 1)';
      this.row.style.transform = (this.upright() ? 'translateY' : 'translateX') + '(calc(-50% - var(--hlgap) / 2))';
      this.later(settle, 470);
    },
    key(e, down) {
      if (!down || e.repeat) return;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); this.guess(1); }
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); this.guess(-1); }
    },
    // Leaving while the wrong answer is still shown: the game is over, so the score counts.
    ending: null,
    finishNow() { if (this.ending) this.ending(); },
    stop() {
      this.run = null; this.ending = null;
      this.timers.forEach(clearTimeout); this.timers = [];
      cancelAnimationFrame(this.raf);
    },
  };
  Arcade.register('higherlower', game);
})();
