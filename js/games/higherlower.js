/* Higher or Lower. Loaded on demand by js/arcade.js the first time the game is opened.
   Two cards from the same topic: the left one shows its number (a price, plays on Spotify, people in a city...), the right one hides it.
   Guess if the right card's number is HIGHER or LOWER. Right: +1 and the right card slides over to the left.
   Wrong: game over. The score is how many you got right in a row. If two numbers are the same, both answers are right.
   After PER_TOPIC guesses the game jumps to another topic, so one run is a mix of everything.
   The more you get right, the closer the two numbers are to each other (GAP and APART in the questions file),
   and the more often the less known cards come up (POPULAR).
   The cards are not in this file: they are in higher-or-lower-questions.txt at the top of the site, so they are easy
   to change (see the notes at the top of that file). A card is not used twice in one run until every card has been used. */
(() => {
  const { $, shuffle, setScore, over, sfx, calm } = Arcade;

  const FILE = 'higher-or-lower-questions.txt';
  const PER_TOPIC = 3; // After this many guesses in a row from one topic, the next pair comes from another topic.
  const HARDEST = 20; // With this many right in a row, "GAP: x8 to x2" has gone all the way from x8 to x2.
  const MORE_FROM = 10; // From this many right in a row, a topic with a MORE file gets the cards in it too.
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
  // "x8" or "x8 to x2": the number for the start of a run, and the one for when it is hardest. null if it is written wrong.
  function range(text, read) {
    const p = text.split(/\s+to\s+/i).map(read);
    return p.length < 3 && p.every((n) => n > 0) ? [p[0], p[p.length - 1]] : null;
  }
  // With a topic, the text is that topic's MORE file: only cards, and they go after the ones it already has.
  function parse(text, topic = null) {
    const topics = [], skipped = [];
    let title = '', group = '';
    text.split(/\r?\n/).forEach((raw, i) => {
      const line = raw.trim(), n = i + 1;
      if (!line || line.startsWith('#')) return;
      const head = line.match(/^(TITLE|GROUP|TOPIC|UNIT|ASK|GAP|APART|POPULAR|PHOTOS|NUMBERS|MORE)\s*:\s*(.*)$/i);
      if (head) {
        const kind = head[1].toUpperCase(), value = head[2].trim();
        if (kind === 'TITLE') title = value;
        else if (kind === 'GROUP') group = value;
        else if (kind === 'TOPIC') {
          const [emoji, name] = splitEmoji(value);
          topic = { emoji: emoji || '❓', name: name || 'Quiz', group: group || name, unit: '', money: '', ask: null, gap: null, times: null, apart: null, percent: null, popular: null, wide: false, large: false, whole: false, flag: false, compact: false, more: '', cards: [] };
          topics.push(topic);
        }
        else if (!topic) skipped.push([n, raw, kind + ' must come after a TOPIC line']);
        // UNIT: $ to build makes the numbers prices: the sign goes in front of the number, on a price tag.
        else if (kind === 'UNIT') { const m = value.match(/^([$€£¥])\s*(.*)$/); topic.money = m ? m[1] : ''; topic.unit = m ? m[2] : value; }
        // ASK: Did * cost more or less than *? The first * is the card with the hidden number, the second * is the other one.
        else if (kind === 'ASK') {
          if (value.split('*').length === 3) topic.ask = value.split('*');
          else skipped.push([n, raw, 'ASK needs two *, one for each card']);
        }
        else if (kind === 'POPULAR') {
          // yes is the same as 20. A bigger number, like 200, mixes in more of the cards further down (see drawPopular).
          topic.popular = /^no$/i.test(value) ? null : range(value.replace(/^yes$/i, '20'), toNumber);
          if (!topic.popular && !/^no$/i.test(value)) skipped.push([n, raw, 'POPULAR must be yes, no or a number, like POPULAR: 200 or POPULAR: 20 to 200']);
        }
        else if (kind === 'PHOTOS') {
          const look = value.toLowerCase();
          if (/^(wide|big|whole|flag|square)$/.test(look)) { topic.flag = look === 'flag'; topic.wide = topic.flag || look === 'wide'; topic.whole = look === 'whole'; topic.large = topic.whole || look === 'big'; }
          else skipped.push([n, raw, 'PHOTOS must be wide, big, whole, flag or square']);
        }
        // NUMBERS: short shows 1 234 000 000 as "1.23 billion".
        else if (kind === 'NUMBERS') {
          if (/^(short|full)$/i.test(value)) topic.compact = /^short$/i.test(value);
          else skipped.push([n, raw, 'NUMBERS must be short or full']);
        }
        else if (kind === 'MORE') {
          if (/^[\w-]+\.txt$/.test(value)) topic.more = value;
          else skipped.push([n, raw, 'MORE needs the name of a file at the top of the site, like MORE: higher-or-lower-songs.txt']);
        }
        // APART: 10% is a gap in percent, APART: 5 is a gap in plain numbers.
        else if (kind === 'APART') {
          topic.percent = range(value, (x) => (/%$/.test(x) ? toNumber(x.slice(0, -1)) : NaN));
          topic.apart = topic.percent ? null : range(value, toNumber);
          if (!topic.percent && !topic.apart) skipped.push([n, raw, 'APART needs a percent or a number, like APART: 10%, APART: 50% to 10% or APART: 5 to 1']);
        }
        // GAP: x4 is a gap in times (at most 4 times bigger or smaller). GAP: 8 is a gap in plain numbers.
        else {
          topic.times = range(value, (x) => (/^x/i.test(x) && toNumber(x.slice(1)) > 1 ? toNumber(x.slice(1)) : NaN));
          topic.gap = topic.times ? null : range(value, toNumber);
          if (!topic.times && !topic.gap) skipped.push([n, raw, 'GAP needs a number, like GAP: 8, GAP: x4 or GAP: x8 to x2']);
        }
        return;
      }
      // After the number, optional parts split by | : a photo, the photo's credit, and the words whole and bonus.
      // The photo is a Wikimedia Commons file name (File:Lionel Messi 20180626.jpg) or a link that starts with https://
      // whole shows all of this card's photo in a topic with big photos. A bonus card skips the GAP rule: it can come up next to any card.
      const parts = line.split('|').map((x) => x.trim()), words = [];
      while (parts.length > 1 && /^(bonus|whole)$/i.test(parts[parts.length - 1])) words.push(parts.pop().toLowerCase());
      const bonus = words.includes('bonus'), whole = words.includes('whole');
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
      topic.cards.push({ rank: topic.cards.length, name, short: m ? m[1] : name, note: m ? m[2] : '', value, emoji: emoji || topic.emoji, photo, credit, bonus, whole, topic });
    });
    topics.forEach((t) => { t.big = t.cards.some((c) => Math.abs(c.value) >= 100000); });
    const usable = topics.filter((t) => t.cards.length >= 2);
    topics.filter((t) => t.cards.length < 2).forEach((t) => skipped.push([0, 'TOPIC: ' + t.name, 'a topic needs at least 2 cards']));
    return { title, topics: usable, skipped };
  }

  // Gets a file with cards from the site's top folder, also on the game's own page.
  // It asks the server every time if the file changed (no-cache), so new questions show up right away.
  const load = (file) => fetch((Arcade.root || '') + file, { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })
    .then((text) => { if (/^\s*</.test(text)) throw new Error('This is a web page, not the cards.'); return text; }); // A wifi login can answer with a page of its own.

  let quiz = null, quizError = '', ready = null;
  // If it could not load (no internet for a moment), the next time the game is opened asks again.
  const ask = () => ready || (ready = load(FILE)
    .then((text) => {
      quiz = parse(text);
      if (quiz.skipped.length) console.warn('Higher or Lower skipped these lines in ' + FILE + ':', quiz.skipped);
      if (!quiz.topics.length) quizError = 'There are no questions yet. Every TOPIC in ' + FILE + ' needs at least 2 cards.';
    })
    .catch(() => { quizError = 'The questions could not load. Check your connection and try again.'; ready = null; }));
  ask();
  // MORE: a big topic has its best known cards in the questions file, and the rest in a file of its own, so the game opens fast.
  // Only a good run gets the rest. If they can't load, the run goes on without them, and they are asked for again the next time.
  function loadMore(t) {
    const file = t.more, had = t.cards.length;
    if (!file) return;
    t.more = '';
    load(file).then((text) => {
      const { skipped } = parse(text, t), deck = game.decks.get(t);
      if (skipped.length) console.warn('Higher or Lower skipped these lines in ' + file + ':', skipped);
      if (deck) { deck.push(...t.cards.slice(had)); shuffle(deck); }
    }).catch(() => { t.more = file; });
  }

  // A Commons file name becomes a 250 pixel wide picture, and its credit links to the file's page on Commons.
  // A wide or big photo on a sharp screen (most phones) asks for 500 pixels, so it does not look blurry.
  const commons = (photo) => encodeURIComponent(photo.slice(5).trim().replace(/ /g, '_'));
  const photoUrl = (photo, large) => (photo.startsWith('File:')
    ? 'https://commons.wikimedia.org/wiki/Special:FilePath/' + commons(photo) + '?width=' + (large && devicePixelRatio > 1.3 ? 500 : 250) : photo);
  // A range from the questions file (x8 to x2) at this score: x8 at the start, x2 from HARDEST right in a row.
  const at = ([from, to], score) => from + (to - from) * Math.min(1, score / HARDEST);
  // APART: 10% (or APART: 5) keeps out two numbers that are so close that nobody could tell which one is higher.
  function tooClose(t, a, b, score) {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    if (t.apart) return hi - lo < at(t.apart, score);
    return !!t.percent && lo > 0 && hi / lo < 1 + at(t.percent, score) / 100;
  }
  // Is card c near enough to card not? GAP: 8 is at most 8 apart, GAP: x4 is at most 4 times bigger or smaller.
  // A bonus card is always near enough.
  function near(t, c, not, score) {
    if (tooClose(t, c.value, not.value, score)) return false;
    if (c.bonus || not.bonus) return true;
    const lo = Math.min(c.value, not.value), hi = Math.max(c.value, not.value);
    if (t.gap && hi - lo > at(t.gap, score)) return false;
    return !t.times || (lo > 0 && hi / lo <= at(t.times, score));
  }
  // The same name (a player who was sold twice) or the same photo (two clubs that share a stadium): these are never next to each other.
  const twins = (a, b) => a.short === b.short || (!!a.photo && a.photo === b.photo);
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
  // A price in two parts, the number with its sign and the word after it: $2.30, $45, $2,495, $1.96 million, €117.5 million, $12.8 billion.
  // like is the price it is counting up to: then it keeps that one's word and decimals all the way, so the price tag does not jump.
  function price(v, sign, like = v) {
    const [size, word] = like >= 999.95e6 ? [1e9, 'billion'] : like >= 999950 ? [1e6, 'million'] : [1, ''];
    const n = like / size, cents = Number.isInteger(like) ? 0 : 2; // $2.30 and $849.99 always have two decimals, as in a shop.
    const digits = size === 1 ? cents : (String(Number(n.toFixed(n < 10 ? 2 : 1))).split('.')[1] || '').length;
    return [sign + (v / size).toLocaleString('en', { minimumFractionDigits: digits, maximumFractionDigits: digits }), word];
  }
  // How wide a price is in Archivo Wide, measured in letter heights: it decides how big the letters on the price tag can be.
  const wide = (text) => [...text].reduce((sum, c) => sum + (c === ',' || c === '.' ? 0.4 : 0.93), 0.05);
  // 12,345 gets a comma, 1969 does not (it may be a year). In a topic with a UNIT (8,849 metres) or with big numbers, 2,484 gets one too.
  const fmt = (v, t) => (t && t.money ? price(v, t.money).join(' ').trim() : (t && t.compact && compact(v)) || full(v, t));
  const full = (v, t) => (Math.abs(v) >= (t && (t.big || t.unit) ? 1000 : 10000) ? v.toLocaleString('en', { maximumFractionDigits: 2 }) : String(Math.round(v * 100) / 100));
  // A right guess rings a bell. When it is a price, it sounds like the till in a shop: first the drawer, then the bell.
  const bell = () => { sfx.tone(1568, 0.35, 'triangle', 0.06); sfx.tone(2093, 0.5, 'triangle', 0.045); };
  const till = () => { sfx.tone(140, 0.06, 'square', 0.04); setTimeout(bell, 70); };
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
    // (see near() above). Twins are never next to each other.
    // With POPULAR, cards near the top of the topic are much more likely to be picked.
    draw(t, not) {
      const d = this.deck(t);
      if (t.popular) return this.drawPopular(t, d, not);
      if (!not) return d.pop() || null;
      const fits = (c) => c !== not && !twins(c, not) && near(t, c, not, this.score);
      let i = d.findIndex((c) => fits(c) && c.value !== not.value);
      if (i < 0) i = d.findIndex(fits);
      return i < 0 ? null : d.splice(i, 1)[0];
    },
    drawPopular(t, d, not) {
      const fits = (c) => !not || (c !== not && !twins(c, not) && near(t, c, not, this.score));
      // A card's weight is (its place in the list + 20) to the power -1.5, so the first 100 cards of a big list come up about 2 times in 3.
      // In a small topic (20 cards) the first card is only about 3 times as likely as the last.
      // POPULAR: 200 puts 200 in the place of 20: the first 100 cards come up about 1 time in 5, the first 1,000 about 3 times in 4.
      // POPULAR: 20 to 200 goes from one to the other: the famous ones at the start of a run, more of the others later on.
      const soft = at(t.popular, this.score);
      const pick = (ok) => {
        let best = -1, total = 0;
        d.forEach((c, i) => { if (!ok(c)) return; const w = Math.pow(c.rank + soft, -1.5); total += w; if (Math.random() * total < w) best = i; });
        return best;
      };
      let i = pick((c) => fits(c) && (!not || c.value !== not.value));
      if (i < 0) i = pick(fits);
      return i < 0 ? null : d.splice(i, 1)[0];
    },
    // When no card left in the topic fits the rules next to not (almost nothing costs as much as the space station):
    // the one that comes closest. If only cards with not's name are left, the rest of the topic is shuffled back in first.
    closest(t, not) {
      const d = this.deck(t), other = (c) => c !== not && c.short !== not.short;
      if (!d.some(other)) d.push(...shuffle(t.cards.filter((c) => c !== not && !d.includes(c))));
      const away = (c) => (tooClose(t, c.value, not.value, this.score) ? 9 : Math.abs(c.value - not.value) / (Math.max(Math.abs(c.value), Math.abs(not.value)) || 1));
      let best = -1;
      d.forEach((c, i) => { if (other(c) && (best < 0 || away(c) < away(d[best]))) best = i; });
      return best < 0 ? not : d.splice(best, 1)[0];
    },
    // The groups take turns, and so do the topics in a group: the one that has had the fewest turns is next (any of them, if there are more).
    // The turns are counted for as long as the page is open, so the next run doesn't start with the same thing again.
    turns: new Map(),
    pickTopic() {
      let left = quiz.topics.filter((t) => this.deck(t).length >= 2);
      if (!left.length) { this.decks.clear(); left = quiz.topics; } // Every card has been used: all of them come back.
      // Another group than the one before, or else another topic. With one topic only, stay in it.
      const other = (ok) => { const list = left.filter(ok); if (list.length) left = list; return list.length; };
      if (this.topic) other((t) => t.group !== this.topic.group) || other((t) => t !== this.topic);
      const had = (x) => this.turns.get(x) || 0;
      const next = (list) => { const least = Math.min(...list.map(had)); return shuffle(list.filter((x) => had(x) === least))[0]; };
      const group = next([...new Set(left.map((t) => t.group))]), topic = next(left.filter((t) => t.group === group));
      for (const x of [group, topic]) this.turns.set(x, had(x) + 1);
      return topic;
    },
    card(c, shown) {
      // PHOTOS: big, wide and whole also change the cards without a photo: the emoji gets a box as big as a photo, so the two cards line up.
      const t = c.topic, b = el('div', 'hlc' + (t.large ? ' large' : t.wide ? ' wide' : '') + (t.whole || (t.large && c.whole) ? ' whole' : t.flag ? ' flag' : ''));
      if (shown) this.fit(b, c);
      const name = el('b', 'hln', c.short);
      if (c.note) name.append(el('small', '', c.note));
      b.append(c.photo ? this.photo(c) : el('span', 'hle', c.emoji), name);
      const num = el('span', t.money ? 'hlv hlprice' : 'hlv');
      if (shown) this.write(num, c.value, t); else num.textContent = t.money + '?';
      b.append(num, el('span', 'hlu', t.unit || ' '));
      b.num = num;
      if (c.photo && c.credit) {
        // The photographer and licence, as free photos (like Wikimedia Commons) ask. It links to the photo's own page.
        const a = el('a', 'hlcred', c.credit); a.href = sourcePage(c.photo); a.target = '_blank'; a.rel = 'noopener';
        b.append(a);
      }
      return b;
    },
    // Long numbers get a smaller font, so they fit the card. A hidden number gets it when it shows, or a small "?" would give it away.
    fit(b, c) { b.style.setProperty('--len', Math.max(fmt(c.value, c.topic).length, 4)); },
    // Writes a number on a card. On a price tag, the word million or billion gets a line of its own.
    write(node, v, t, like = v) {
      if (!t.money) { node.textContent = fmt(v, t); return; }
      const [n, word] = price(v, t.money, like);
      node.textContent = n; if (word) node.append(el('small', '', word));
      node.style.setProperty('--len', Math.max(wide(price(like, t.money)[0]), 4));
    },
    // The card's photo. If it can't load, the card shows the topic's emoji instead (and drops the photo credit).
    // In a topic with wide photos, one that is higher than it is wide (a tower) is shown whole, with its top and its feet.
    photo(c) {
      const img = el('img', 'hlimg'); img.alt = ''; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
      if (c.topic.wide) img.onload = () => img.classList.toggle('tall', img.naturalHeight > img.naturalWidth);
      img.onerror = () => { img.closest('.hlc')?.querySelector('.hlcred')?.remove(); img.replaceWith(el('span', 'hle', c.emoji)); };
      img.src = photoUrl(c.photo, c.topic.wide || c.topic.large);
      return img;
    },
    // A new topic: both cards change.
    newPair(animated) {
      this.topic = this.pickTopic(); this.inTopic = 0;
      if (this.score >= MORE_FROM) loadMore(this.topic);
      this.left = this.draw(this.topic, null);
      this.right = this.draw(this.topic, this.left) || this.closest(this.topic, this.left);
      const paint = () => {
        this.box.classList.remove('tight', 'tighter');
        this.row.style.transition = 'none'; this.row.style.transform = '';
        this.row.innerHTML = '';
        this.leftEl = this.card(this.left, true); this.rightEl = this.card(this.right, false);
        this.row.append(this.leftEl, this.rightEl);
        this.tagEl.textContent = this.topic.emoji + ' ' + this.topic.name.toUpperCase();
        this.paintAsk(); this.squeeze(); this.later(() => this.squeeze(), 50); // Again when a friend's challenge box has come above the game.
        if (animated && !calm()) for (const [e, c] of [[this.view, 'swap'], [this.tagEl, 'new']]) { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); }
        this.lock = false;
      };
      if (animated && !calm()) { this.view.classList.add('out'); this.later(() => { this.view.classList.remove('out'); paint(); }, 260); }
      else paint();
    },
    paintAsk() {
      const [before, between, after] = this.topic.ask || ['Is ', ' higher or lower than ', '?'];
      this.askEl.textContent = '';
      this.askEl.append(before, el('b', '', this.right.short), between, el('b', '', this.left.short), after);
    },
    // HIGHER and LOWER must always be on the screen (it can't scroll during a game). With a long song name or a friend's
    // challenge above the game they would not fit, so then the cards get smaller, in two steps,
    // and stay small until the next topic (or until the phone is turned).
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
      this.fit(this.rightEl, this.right);
      this.countUp(this.rightEl.num, b, () => {
        this.hiBtn.classList.remove('picked'); this.loBtn.classList.remove('picked');
        this.rightEl.classList.add(right ? 'ok' : 'bad');
        if (!right) {
          sfx.hit(); // The game over screen shakes and plays the lose sound.
          const t = this.right.topic, unit = t.unit && !t.money ? ' ' + t.unit : '';
          this.ending = () => {
            this.ending = null;
            over(this.score, this.left.short + ': ' + fmt(a, this.left.topic) + unit + '. ' + this.right.short + ': ' + fmt(b, this.right.topic) + unit + '. ' +
              this.score + ' right in a row.');
          };
          this.later(this.ending, 900);
          return;
        }
        this.score++; setScore(this.score);
        (this.topic.money ? till : bell)();
        if (this.score === 10) Arcade.stat('quiz10'); // For the Know-it-all badge.
        this.inTopic++;
        this.later(() => this.next(), 450);
      });
    },
    // The hidden number counts up from 0, with a tick sound.
    countUp(node, value, done) {
      const ms = calm() ? 0 : 600, t0 = performance.now();
      let lastTick = 0;
      if (this.right.topic.money) { this.write(node, value, this.right.topic); node.style.minWidth = node.offsetWidth + 'px'; } // The price tag gets its full width first, so it doesn't shake while it counts.
      const step = (t) => {
        const k = ms ? Math.min(1, (t - t0) / ms) : 1, e = 1 - Math.pow(1 - k, 3);
        const v = value * e, shown = Number.isInteger(value) ? Math.round(v) : v;
        this.write(node, k >= 1 ? value : shown, this.right.topic, value);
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
