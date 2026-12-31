/* The words on a Spanish page that the scripts write: the menus of the games, "Game over", a badge that was earned.
   The scripts stay in English, and only Spanish pages (es/) load this file, so nothing here can touch an English page.
   It sits between the scripts and the screen: just before a text is shown, it is looked up in the word lists.
   - What scripts put on the page is changed right after it is put there, before the browser paints it. So a script that
     measures a text at once, or cuts it in pieces first, has to ask for the Spanish itself: Lang.say('NEW BEST!'),
     or Arcade.say in a game.
   - What a game draws (fillText) is changed as it is drawn. The game itself doesn't notice, so Jurtu TV and the daily
     challenge stay the same in every language.
   The lists: _data/es/scripts.json for the shared scripts (js/es/shared.js hands it over) and js/es/<game>.js for a game, which
   is loaded together with the game. How to write them, and how to find what is missing: "Spanish" in README.md. */
(() => {
  const Lang = window.Lang;
  if (!Lang) return;
  const ME = document.currentScript, ROOT = new URL('../', ME.src).href, VERSION = new URL(ME.src).search;
  const NUMBER = /\d+(?:[.,:]\d+)*/g; // 12, 1,250 and 1:12.34 are one number each.
  const as = new Map(); // Texts as they are, with their spaces.
  const same = new Map(); // Texts with numbers, with {n} for every number: "LEVEL {n}".
  const shapes = []; // Texts with a part that can be anything: "Badge unlocked: {a}".
  const lists = {}; // The word list of each game that was opened.
  const found = new Map(), missing = new Map(), made = new Set(); // made: the Spanish that came out. It comes by again when a script moves or copies it.

  // "{n} of {n}" -> "{0} of {1}": which number of the text goes where. from: which numbers of the text these are.
  const point = (text, from) => { let i = 0; return text.replace(/\{n(\d?)\}/g, (m, k) => '{' + from[k ? k - 1 : i++] + '}'); };

  function shape(en, es) {
    const parts = en.split(/\{(\w+)\}/).map((text, i) => (i % 2 ? { name: text } : { text: text.replace(NUMBER, '{n}') }));
    const plain = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return {
      es,
      size: parts.reduce((n, p) => n + (p.text ? p.text.length : 0), 0),
      // The longest fixed piece: a text that doesn't have it can't be this one.
      mark: parts.reduce((m, p) => (p.text && p.text.length > m.length ? p.text : m), ''),
      re: new RegExp('^' + parts.map((p) => (p.text !== undefined ? plain(p.text) : p.name === 'n' ? '\\{n\\}' : '([\\s\\S]+?)')).join('') + '$'),
      make(hit) {
        let at = 0, k = 1;
        const from = [], got = {}, count = (s) => (s.match(/\{n\}/g) || []).length;
        for (const p of parts) {
          if (p.text !== undefined) at += count(p.text);
          else if (p.name === 'n') from.push(at++);
          else {
            const text = hit[k++], nums = Array.from({ length: count(text) }, () => at++);
            // {raw}: what somebody wrote. {name}: what a player is called, always in capitals ("your friend" is someone without a name).
            const ours = p.name !== 'raw' && (p.name !== 'name' || /[a-z]{2}/.test(text));
            const known = ours ? as.get(text) ?? look(text) : null;
            got[p.name] = known === null ? point(text, nums) : known.replace(/\{(\d+)\}/g, (m, i) => '{' + nums[i] + '}');
          }
        }
        return point(es, from).replace(/\{([a-z]+)\}/g, (m, name) => (name in got ? got[name] : m));
      },
    };
  }

  // A text with {n} for its numbers -> the Spanish one with {0}, {1}... for them, or null.
  function look(key) {
    const [, before, text, after] = key.match(/^(\s*)([\s\S]*?)(\s*)$/);
    let out = same.get(text);
    if (out === undefined) for (const s of shapes) { const hit = text.includes(s.mark) && s.re.exec(text); if (hit) { out = s.make(hit); break; } }
    return out === undefined ? null : before + out + after;
  }

  function say(text) {
    text = String(text);
    const whole = as.get(text) ?? as.get(text.trim());
    if (whole !== undefined) return as.has(text) ? whole : text.replace(text.trim(), () => whole);
    if (!/[A-Za-z]{2}/.test(text)) return text; // Numbers and signs.
    const nums = [], key = text.replace(NUMBER, (n) => (nums.push(n), '{n}'));
    let out = found.get(key);
    if (out === undefined) {
      if (found.size > 4000) { found.clear(); made.clear(); }
      found.set(key, out = look(key));
      if (out !== null) made.add(out.replace(/\{\d+\}/g, '{n}'));
      else if (!made.has(key) && missing.size < 1000) missing.set(key, text);
    }
    return out === null ? text : out.replace(/\{(\d+)\}/g, (m, i) => nums[i]);
  }

  // list: { 'English': 'Español' }. {n} is a number, {name} a player, {raw} something a person wrote, and any other {word} a text of our own.
  function add(list) {
    const gid = document.currentScript && document.currentScript.dataset.game; // The list of a game (see load below).
    if (gid) lists[gid] = list;
    for (const [en, es] of Object.entries(list)) {
      const names = [...en.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
      if (!names.length) {
        as.set(en, es);
        const nums = en.match(NUMBER), key = en.trim().replace(NUMBER, '{n}');
        if (nums && !same.has(key)) same.set(key, es.trim().replace(NUMBER, (n) => { const i = nums.indexOf(n); if (i < 0) return n; nums[i] = ''; return '{' + i + '}'; })); // "POT THE 8!" is also found inside a longer text.
        continue;
      }
      if (names.some((n) => n !== 'n')) {
        const old = shapes.findIndex((s) => s.en === en);
        shapes.splice(old < 0 ? shapes.length : old, 1, { en, ...shape(en.trim(), es.trim()) });
        continue;
      }
      const from = []; let i = 0; // Numbers that are written out in the list ("Level {n} of 15") count too.
      en.replace(/\{n\}|\d+(?:[.,:]\d+)*/g, (m) => { if (m === '{n}') from.push(i); i++; });
      same.set(en.trim().replace(NUMBER, '{n}'), point(es.trim(), from));
    }
    shapes.sort((a, b) => b.size - a.size); // The one with the most fixed words first.
    found.clear();
  }

  /* ---------- On the page ---------- */
  // What people wrote, and what they are called, stays as it is.
  const THEIRS = '.lb ol, #who b, .tk-item b, .tvwho b, .cname, .gnone b, .talk-b p, .talk-rt b, .rvname';
  const WORDS = ['aria-label', 'title', 'placeholder'];
  const text = (node) => {
    if (!/[A-Za-z]{2}/.test(node.data) || !node.parentElement || node.parentElement.closest(THEIRS + ', script, style')) return;
    const es = say(node.data);
    if (es !== node.data) node.data = es;
  };
  const words = (el) => WORDS.forEach((name) => { const en = el.getAttribute(name), es = en && say(en); if (en !== es) el.setAttribute(name, es); });
  function all(el) {
    if (el.nodeType === 3) { text(el); return; }
    if (el.nodeType !== 1) return;
    words(el);
    el.querySelectorAll('[aria-label], [title], [placeholder]').forEach(words);
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), list = [];
    while (walk.nextNode()) list.push(walk.currentNode);
    list.forEach(text);
  }
  const watch = new MutationObserver((changes) => {
    for (const c of changes) {
      if (c.type === 'childList') c.addedNodes.forEach(all);
      else if (c.type === 'characterData') text(c.target);
      else words(c.target);
    }
    watch.takeRecords(); // The changes made just now are not news.
  });
  watch.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: WORDS });
  for (const name of ['alert', 'confirm']) { const was = window[name]; window[name] = (t) => was.call(window, say(t)); }

  /* ---------- In a game's drawing ---------- */
  // Spanish is often longer. A text that would run off the edge of the picture is squeezed until it fits.
  const pen = CanvasRenderingContext2D.prototype, measure = pen.measureText;
  function room(g, x, y) {
    const m = g.getTransform(), at = m.a * x + m.c * y + m.e, size = Math.hypot(m.a, m.b) || 1, w = g.canvas.width, edge = w * 0.015;
    const left = at - edge, right = w - edge - at, side = g.textAlign;
    if (Math.abs(m.b) > size * 0.1 || at < 0 || at > w) return Infinity; // Turned (more than a little), or sliding in from the side.
    return (side === 'center' ? 2 * Math.min(left, right) : side === 'right' || side === 'end' ? left : right) / size;
  }
  for (const name of ['fillText', 'strokeText']) {
    const was = pen[name];
    pen[name] = function (en, x, y, max) {
      const es = say(en);
      if (es === String(en)) { if (max === undefined) was.call(this, en, x, y); else was.call(this, en, x, y, max); return; }
      const fit = es.length > 5 ? room(this, x, y) : Infinity;
      if (max === undefined && fit > 0 && fit < Infinity && measure.call(this, es).width > fit) max = Math.max(fit, measure.call(this, String(en)).width);
      if (max === undefined) was.call(this, es, x, y); else was.call(this, es, x, y, max);
    };
  }
  pen.measureText = function (t) { return measure.call(this, say(t)); };

  /* ---------- For the other scripts ---------- */
  const asked = {};
  Object.assign(Lang, {
    add, say,
    pages: [], games: [], // The pages that exist in Spanish and the games that have a word list: filled in by js/es/shared.js.
    home: 'es/',
    page: (path) => (Lang.pages.includes(path) ? 'es/' : '') + path,
    // A game that has no Spanish page yet starts on the Spanish front page.
    play: (gid) => (Lang.pages.includes('games/' + gid + '.html') ? 'es/games/' + gid + '.html#play' : 'es/?play=' + gid),
    // Gets a game's words: when its script is loaded, and again each time it is opened, so its own words win over those of
    // another game. The game's script has to be put on the page right after this, also with async off: then the two run in that order.
    load(gid) {
      if (lists[gid]) add(lists[gid]);
      if (asked[gid] || !Lang.games.includes(gid)) return;
      asked[gid] = true;
      const s = document.createElement('script');
      s.src = ROOT + 'js/es/' + gid + '.js' + VERSION; s.async = false; s.dataset.game = gid;
      s.onerror = () => { asked[gid] = false; s.remove(); }; // The game goes on in English, and the words are asked for again the next time.
      document.head.appendChild(s);
    },
    // For whoever translates: open a page, play, and type await Lang.missing() in the browser's console. It lists every text that
    // came by without Spanish. (Names stand in it too. What is already Spanish on the page or in a word list does not.)
    async missing() {
      const low = (t) => t.trim().toLowerCase(), page = low((await (await fetch(location.href)).text()).replace(/&amp;/g, '&'));
      const known = [...as.values(), ...same.values(), ...shapes.map((s) => s.es)].map(low), all = known.join('\n');
      return [...missing.values()].filter((t) => { const l = low(t); return !known.includes(l) && !page.includes(l) && !(l.length > 12 && all.includes(l)); });
    },
  });
})();
