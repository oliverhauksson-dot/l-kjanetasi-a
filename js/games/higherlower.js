/* Higher or Lower. Loaded on demand by js/arcade.js the first time the game is opened.
   Two cards from the same topic: the left one shows its number, the right one hides it.
   Guess if the right card's number is HIGHER or LOWER. Right: +1 and the right card slides over to the left.
   Wrong: game over. The score is how many you got right in a row. If two numbers are the same, both answers are right.
   The cards are not in this file: they are in higher-or-lower-questions.txt at the top of the site, so they are easy
   to change (see the notes at the top of that file). A card is not used twice in one run until every card has been used. */
(() => {
  const { $, shuffle, setScore, over, sfx, calm } = Arcade;

  const FILE = 'higher-or-lower-questions.txt';
  const PER_TOPIC = 5; // After this many guesses in a row from one topic, the next pair comes from another topic.
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

  /* ---------- Reading the questions file ---------- */
  // Digits, with spaces, commas or apostrophes between thousands. A dot is for decimals (4.5), but 1.450.000 also works.
  function toNumber(s) {
    let t = s.replace(/[\s,'’]/g, '');
    if ((t.match(/\./g) || []).length > 1) t = t.replace(/\./g, '');
    return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
  }
  const EMOJI = /^(\p{Extended_Pictographic}|\p{Regional_Indicator})[\p{Extended_Pictographic}\p{Regional_Indicator}‍️\p{Emoji_Modifier}]*\s*/u;
  const splitEmoji = (s) => { const m = s.match(EMOJI); return m ? [m[0].trim(), s.slice(m[0].length).trim()] : ['', s.trim()]; };
  function parse(text) {
    const topics = [], skipped = [];
    let title = '', topic = null;
    text.split(/\r?\n/).forEach((raw, i) => {
      const line = raw.trim(), n = i + 1;
      if (!line || line.startsWith('#')) return;
      const head = line.match(/^(TITLE|TOPIC|UNIT|GAP|POPULAR|PHOTOS|NUMBERS)\s*:\s*(.*)$/i);
      if (head) {
        const kind = head[1].toUpperCase(), value = head[2].trim();
        if (kind === 'TITLE') title = value;
        else if (kind === 'TOPIC') { const [emoji, name] = splitEmoji(value); topic = { emoji: emoji || '❓', name: name || 'Quiz', unit: '', gap: 0, times: 0, popular: 0, wide: false, large: false, compact: false, cards: [] }; topics.push(topic); }
        else if (!topic) skipped.push([n, raw, kind + ' must come after a TOPIC line']);
        else if (kind === 'UNIT') topic.unit = value;
        else if (kind === 'POPULAR') {
          // yes is the same as 20. A bigger number, like 200, mixes in more of the cards further down (see drawPopular).
          if (/^(yes|no)$/i.test(value)) topic.popular = /^yes$/i.test(value) ? 20 : 0;
          else if (/^\d+$/.test(value) && Number(value) > 0) topic.popular = Number(value);
          else skipped.push([n, raw, 'POPULAR must be yes, no or a number like 200']);
        }
        else if (kind === 'PHOTOS') {
          if (/^(wide|big|square)$/i.test(value)) { topic.wide = /^wide$/i.test(value); topic.large = /^big$/i.test(value); }
          else skipped.push([n, raw, 'PHOTOS must be wide, big or square']);
        }
        // NUMBERS: short shows 1 234 000 000 as "1.23 billion".
        else if (kind === 'NUMBERS') {
          if (/^(short|full)$/i.test(value)) topic.compact = /^short$/i.test(value);
          else skipped.push([n, raw, 'NUMBERS must be short or full']);
        }
        // GAP: x4 is a gap in times (at most 4 times bigger or smaller). GAP: 8 is a gap in plain numbers.
        else if (/^x\s*\d/i.test(value) && toNumber(value.slice(1)) > 1) { topic.times = toNumber(value.slice(1)); topic.gap = 0; }
        else if (toNumber(value) > 0) { topic.gap = toNumber(value); topic.times = 0; }
        else skipped.push([n, raw, 'GAP needs a number, like GAP: 8 or GAP: x4']);
        return;
      }
      // After the number, optional parts split by | : a photo, the photo's credit, and the word bonus.
      // The photo is a Wikimedia Commons file name (File:Lionel Messi 20180626.jpg) or a link that starts with https://
      // A bonus card skips the GAP rule: it can come up next to any card.
      const parts = line.split('|').map((x) => x.trim());
      const bonus = parts.length > 1 && /^bonus$/i.test(parts[parts.length - 1]);
      if (bonus) parts.pop();
      const [body, photoPart = '', credit = ''] = parts;
      const photo = /^file:/i.test(photoPart) ? photoPart.replace(/^file:\s*/i, 'File:') : /^https:\/\/\S+$/.test(photoPart) ? photoPart : '';
      if (photoPart && !photo) skipped.push([n, raw, 'the photo must be File:name.jpg from Wikimedia Commons, or a link that starts with https:// (the card is still used, without the photo)']);
      const eq = body.lastIndexOf('=');
      if (eq < 0) { skipped.push([n, raw, 'no = sign']); return; }
      if (!topic) { skipped.push([n, raw, 'this card comes before the first TOPIC line']); return; }
      const value = toNumber(body.slice(eq + 1)), [emoji, name] = splitEmoji(body.slice(0, eq));
      if (!name) { skipped.push([n, raw, 'no name before the = sign']); return; }
      if (!Number.isFinite(value)) { skipped.push([n, raw, 'the number after = is not a number']); return; }
      // Words in brackets at the end, like "L. Messi (FC Barcelona)", show as a small line under the name.
      const m = name.match(/^(.+?)\s*\(([^()]*)\)$/);
      topic.cards.push({ rank: topic.cards.length, name, short: m ? m[1] : name, note: m ? m[2] : '', value, emoji: emoji || topic.emoji, photo, credit, bonus, topic });
    });
    topics.forEach((t) => { t.big = t.cards.some((c) => Math.abs(c.value) >= 100000); });
    const usable = topics.filter((t) => t.cards.length >= 2);
    topics.filter((t) => t.cards.length < 2).forEach((t) => skipped.push([0, 'TOPIC: ' + t.name, 'a topic needs at least 2 cards']));
    return { title, topics: usable, skipped };
  }

  let quiz = null, quizError = '', ready = null;
  // Asks the server every time if the file changed (no-cache), so a new week's questions show up right away.
  // If it could not load (no internet for a moment), the next time the game is opened asks again.
  const ask = () => ready || (ready = fetch((Arcade.root || '') + FILE, { cache: 'no-cache' }) // From the site's top folder, also on the game's own page.
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })
    .then((text) => {
      quiz = parse(text);
      if (quiz.skipped.length) console.warn('Higher or Lower skipped these lines in ' + FILE + ':', quiz.skipped);
      if (!quiz.topics.length) quizError = 'There are no questions yet. Every TOPIC in ' + FILE + ' needs at least 2 cards.';
    })
    .catch(() => { quizError = 'The questions could not load. Check your connection and try again.'; ready = null; }));
  ask();

  // A Commons file name becomes a 250 pixel wide picture, and its credit links to the file's page on Commons.
  // A wide or big photo on a sharp screen (most phones) asks for 500 pixels, so it does not look blurry.
  const commons = (photo) => encodeURIComponent(photo.slice(5).trim().replace(/ /g, '_'));
  const photoUrl = (photo, large) => (photo.startsWith('File:')
    ? 'https://commons.wikimedia.org/wiki/Special:FilePath/' + commons(photo) + '?width=' + (large && devicePixelRatio > 1.3 ? 500 : 250) : photo);
  // Is card c near enough to card not? GAP: 8 is at most 8 apart, GAP: x4 is at most 4 times bigger or smaller.
  // A bonus card is always near enough.
  function near(t, c, not) {
    if (c.bonus || not.bonus) return true;
    if (t.gap && Math.abs(c.value - not.value) > t.gap) return false;
    if (t.times) {
      const lo = Math.min(c.value, not.value), hi = Math.max(c.value, not.value);
      if (lo <= 0 || hi / lo > t.times) return false;
    }
    return true;
  }
  // A Wikimedia Commons photo link (upload.wikimedia.org/.../File.jpg/250px-File.jpg) also points its credit at the photo's page there.
  function sourcePage(url) {
    if (url.startsWith('File:')) return 'https://commons.wikimedia.org/wiki/File:' + commons(url);
    const m = url.match(/^https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?]+)/);
    return m ? 'https://commons.wikimedia.org/wiki/File:' + m[1] : url;
  }
  // With NUMBERS: short, big numbers are easier to read: "1.23 billion", "456 million". Two decimals for billions, none for millions.
  function compact(v) {
    const m = Math.round(Math.abs(v) / 1e6), sign = v < 0 ? '-' : '';
    if (m >= 1000) return sign + (Math.round(Math.abs(v) / 1e7) / 100).toFixed(2) + ' billion';
    return m >= 1 ? sign + m + ' million' : '';
  }
  // 12,345 gets a comma, 1969 does not (it may be a year). In a topic with big numbers (city populations) 2,484 gets one too.
  const fmt = (v, t) => ((t && t.compact && compact(v)) || full(v, t));
  const full = (v, t) => (Math.abs(v) >= (t && t.big ? 1000 : 10000) ? v.toLocaleString('en', { maximumFractionDigits: 2 }) : String(Math.round(v * 100) / 100));
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

  const game = {
    dom: true, color: 'var(--cyan)', title: 'Higher or Lower', label: 'In a row',
    hint: 'Tap <b>HIGHER</b> or <b>LOWER</b>, or press <kbd>↑</kbd> / <kbd>↓</kbd>',
    shareText: (s) => 'I got ' + s.score + ' right in a row in Higher or Lower on jurtu.com. Can you beat it?',
    reset() {
      this.stop();
      this.score = 0; this.lock = true; this.topic = null; this.inTopic = 0;
      const box = $('#mem'); box.className = 'hl'; box.onclick = null; box.innerHTML = '';
      this.box = box;
      const run = this.run = {}; // A new run (Play again) makes the old one's waiting steps do nothing.
      if (!quiz && !ready) quizError = '';
      if (quiz || quizError) this.begin();
      else {
        box.append(el('p', 'hlmsg', 'Loading the questions...'));
        ask().then(() => { if (this.run === run) this.begin(); });
      }
    },
    begin() {
      const box = this.box; box.innerHTML = '';
      if (quizError) {
        const note = el('div', 'hlmsg'); note.append(el('p', '', quizError));
        if (!quiz) { // It could not load: a button that asks for the file again.
          const again = el('button', 'hlb hi', 'TRY AGAIN'); again.style.marginTop = '18px'; again.addEventListener('click', () => this.reset());
          note.append(again);
        }
        box.append(note); return;
      }
      this.decks = new Map();
      this.titleEl = el('p', 'hltitle', quiz.title); this.titleEl.hidden = !quiz.title;
      this.tagEl = el('p', 'hltag');
      this.view = el('div', 'hlview'); this.row = el('div', 'hlrow'); this.view.append(this.row);
      this.askEl = el('p', 'hlask');
      const btns = el('div', 'hlbtns');
      this.hiBtn = el('button', 'hlb hi'); this.hiBtn.innerHTML = '<span aria-hidden="true">▲</span> HIGHER';
      this.loBtn = el('button', 'hlb lo'); this.loBtn.innerHTML = '<span aria-hidden="true">▼</span> LOWER';
      this.hiBtn.addEventListener('click', () => this.guess(1));
      this.loBtn.addEventListener('click', () => this.guess(-1));
      btns.append(this.hiBtn, this.loBtn);
      box.append(this.titleEl, this.tagEl, this.view, this.askEl, btns);
      if (local && quiz.skipped.length) {
        // Only on your own computer (python3 serve.py): which lines of the questions file were skipped, and why.
        const warn = el('div', 'hlwarn');
        warn.append(el('b', '', 'Skipped lines in ' + FILE + ' (only you see this, on localhost):'));
        quiz.skipped.forEach(([n, raw, why]) => warn.append(el('span', '', (n ? 'Line ' + n + ': ' : '') + raw.trim() + '  (' + why + ')')));
        box.append(warn);
      }
      this.newPair(false);
    },
    // The cards of a topic that haven't been used yet in this run. When every card is used, they all come back.
    deck(t) {
      if (!this.decks.has(t)) this.decks.set(t, shuffle([...t.cards]));
      return this.decks.get(t);
    },
    // Takes a card from the topic to go next to not. Null if there is none left.
    // It prefers a card with a different number, and if the topic has a GAP, the number is at most GAP away from not's
    // (see near() above).
    // With POPULAR, cards near the top of the topic are much more likely to be picked.
    draw(t, not) {
      const d = this.deck(t);
      if (t.popular) return this.drawPopular(t, d, not);
      if (!not) return d.pop() || null;
      const fits = (c) => c !== not && c.name !== not.name && near(t, c, not);
      let i = d.findIndex((c) => fits(c) && c.value !== not.value);
      if (i < 0) i = d.findIndex(fits);
      return i < 0 ? null : d.splice(i, 1)[0];
    },
    drawPopular(t, d, not) {
      const fits = (c) => !not || (c !== not && c.name !== not.name && near(t, c, not));
      // A card's weight is (its place in the list + 20) to the power -1.5, so the first 100 cards of a big list come up about 2 times in 3.
      // In a small topic (20 cards) the first card is only about 3 times as likely as the last.
      // POPULAR: 200 puts 200 in the place of 20: the first 100 cards come up about 1 time in 5, the first 1,000 about 3 times in 4.
      const pick = (ok) => {
        let best = -1, total = 0;
        d.forEach((c, i) => { if (!ok(c)) return; const w = Math.pow(c.rank + t.popular, -1.5); total += w; if (Math.random() * total < w) best = i; });
        return best;
      };
      let i = pick((c) => fits(c) && (!not || c.value !== not.value));
      if (i < 0) i = pick(fits);
      return i < 0 ? null : d.splice(i, 1)[0];
    },
    pickTopic() {
      const ok = (t) => this.deck(t).length >= 2;
      let pool = quiz.topics.filter((t) => ok(t) && t !== this.topic);
      if (!pool.length) pool = quiz.topics.filter(ok); // Only this topic has cards left: stay in it.
      if (!pool.length) {
        // Every card has been used: all of them come back.
        this.decks.clear();
        pool = quiz.topics.filter((t) => t !== this.topic);
        if (!pool.length) pool = quiz.topics;
      }
      // Topics with more cards left come up more often.
      let r = Math.random() * pool.reduce((s, t) => s + this.deck(t).length, 0);
      for (const t of pool) { r -= this.deck(t).length; if (r < 0) return t; }
      return pool[pool.length - 1];
    },
    card(c, shown) {
      // PHOTOS: big also changes the cards without a photo: the emoji gets a box as big as a photo, so the two cards line up.
      const b = el('div', c.topic.large ? 'hlc large' : c.photo && c.topic.wide ? 'hlc wide' : 'hlc');
      b.style.setProperty('--len', Math.max(fmt(c.value, c.topic).length, 4)); // Long numbers get a smaller font, so they fit the card.
      const name = el('b', 'hln', c.short);
      if (c.note) name.append(el('small', '', c.note));
      b.append(c.photo ? this.photo(c) : el('span', 'hle', c.emoji), name);
      const num = el('span', 'hlv', shown ? fmt(c.value, c.topic) : '?');
      b.append(num, el('span', 'hlu', c.topic.unit || ' '));
      b.num = num;
      if (c.photo && c.credit) {
        // The photographer and licence, as free photos (like Wikimedia Commons) ask. It links to the photo's own page.
        const a = el('a', 'hlcred', c.credit); a.href = sourcePage(c.photo); a.target = '_blank'; a.rel = 'noopener';
        b.append(a);
      }
      return b;
    },
    // The card's photo. If it can't load, the card shows the topic's emoji instead (and drops the photo credit).
    photo(c) {
      const img = el('img', 'hlimg'); img.alt = ''; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
      img.onerror = () => { img.closest('.hlc')?.querySelector('.hlcred')?.remove(); img.replaceWith(el('span', 'hle', c.emoji)); };
      img.src = photoUrl(c.photo, c.topic.wide || c.topic.large);
      return img;
    },
    // A new topic: both cards change.
    newPair(animated) {
      this.topic = this.pickTopic(); this.inTopic = 0;
      this.left = this.draw(this.topic, null);
      this.right = this.draw(this.topic, this.left);
      if (!this.right) {
        // Only cards with the same name are left (two lines with one name): shuffle the rest of the topic back in.
        this.deck(this.topic).push(...shuffle(this.topic.cards.filter((c) => c.name !== this.left.name)));
        this.right = this.draw(this.topic, this.left) || this.left;
      }
      const paint = () => {
        this.row.style.transition = 'none'; this.row.style.transform = '';
        this.row.innerHTML = '';
        this.leftEl = this.card(this.left, true); this.rightEl = this.card(this.right, false);
        this.row.append(this.leftEl, this.rightEl);
        this.tagEl.textContent = this.topic.emoji + ' ' + this.topic.name.toUpperCase();
        this.paintAsk(); this.squeeze(); this.later(() => this.squeeze(), 50); // Again when a friend's challenge box has come above the game.
        if (animated && !calm()) { this.view.classList.remove('swap'); void this.view.offsetWidth; this.view.classList.add('swap'); }
        this.lock = false;
      };
      if (animated && !calm()) { this.view.classList.add('out'); this.later(() => { this.view.classList.remove('out'); paint(); }, 260); }
      else paint();
    },
    paintAsk() {
      this.askEl.textContent = '';
      this.askEl.append('Is ', el('b', '', this.right.short), ' higher or lower than ', el('b', '', this.left.short), '?');
    },
    // HIGHER and LOWER must always be on the screen (it can't scroll during a game). With a long song name or a friend's
    // challenge above the game they would not fit, so then the cards get smaller, in two steps,
    // and stay small for the rest of the run (or until the phone is turned).
    squeeze() {
      for (const c of ['tight', 'tighter']) if (this.hiBtn.getBoundingClientRect().bottom > innerHeight - 8) this.box.classList.add(c);
    },
    later(fn, ms) { const run = this.run; this.timers.push(setTimeout(() => { if (this.run === run) fn(); }, ms)); },
    timers: [],
    guess(dir) {
      if (!Arcade.playing() || this.lock || !this.right) return;
      this.lock = true;
      const a = this.left.value, b = this.right.value;
      const right = b === a || (dir > 0 ? b > a : b < a);
      (dir > 0 ? this.hiBtn : this.loBtn).classList.add('picked');
      this.countUp(this.rightEl.num, b, () => {
        this.hiBtn.classList.remove('picked'); this.loBtn.classList.remove('picked');
        this.rightEl.classList.add(right ? 'ok' : 'bad');
        if (!right) {
          sfx.hit(); // The game over screen shakes and plays the lose sound.
          const unit = this.right.topic.unit ? ' ' + this.right.topic.unit : '';
          this.ending = () => {
            this.ending = null;
            over(this.score, this.left.short + ': ' + fmt(a, this.left.topic) + unit + '. ' + this.right.short + ': ' + fmt(b, this.right.topic) + unit + '. ' +
              this.score + ' right in a row.');
          };
          this.later(this.ending, 900);
          return;
        }
        this.score++; setScore(this.score);
        if (this.score === 10) Arcade.stat('quiz10'); // For the Know-it-all badge.
        this.inTopic++;
        this.later(() => this.next(), 450);
      });
    },
    // The hidden number counts up from 0, with a tick sound.
    countUp(node, value, done) {
      const ms = calm() ? 0 : 600, t0 = performance.now();
      let lastTick = 0;
      const step = (t) => {
        const k = ms ? Math.min(1, (t - t0) / ms) : 1, e = 1 - Math.pow(1 - k, 3);
        const v = value * e, shown = Number.isInteger(value) ? Math.round(v) : v;
        node.textContent = fmt(k >= 1 ? value : shown, this.right.topic);
        if (t - lastTick > 70 && k < 1) { lastTick = t; sfx.tone(500 + 500 * e, 0.03, 'square', 0.025); }
        if (k < 1) this.raf = requestAnimationFrame(step); else done();
      };
      this.raf = requestAnimationFrame(step);
    },
    // Right guess: the right card slides over to the left and a new card comes in.
    // After PER_TOPIC guesses a new topic, if there is more than one.
    next() {
      const c = this.inTopic < PER_TOPIC || quiz.topics.length < 2 ? this.draw(this.topic, this.right) : null;
      if (!c) { this.newPair(true); return; }
      this.left = this.right; this.right = c;
      const incoming = this.card(c, false);
      this.row.append(incoming); this.squeeze();
      const settle = () => {
        this.leftEl.remove();
        this.row.style.transition = 'none'; this.row.style.transform = '';
        this.leftEl = this.rightEl; this.rightEl = incoming;
        this.leftEl.classList.remove('ok');
        this.paintAsk(); this.squeeze();
        this.lock = false;
      };
      if (calm()) { settle(); return; }
      void this.row.offsetWidth;
      this.row.style.transition = 'transform .42s cubic-bezier(.3, .7, .2, 1)';
      this.row.style.transform = 'translateX(calc(-50% - var(--hlgap) / 2))';
      this.later(settle, 440);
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
  window.addEventListener('resize', () => { if (game.run && game.hiBtn) { game.box.classList.remove('tight', 'tighter'); game.squeeze(); } });
  Arcade.register('higherlower', game);
})();
