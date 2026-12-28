/* Jurtu, the site's mascot, alive. js/mascot-art.js draws it, css/mascot.css places and moves it, and this file decides what
   it does and says:
   - Front page: it stands in the empty room beside the title (on big screens on top of Jurtu TV), looks around, shows the
     games that are new, and says something else at every tap. Left alone for a while, it falls asleep.
   - At game over it comes up and cheers, but only when there is something to cheer about: a new best, a badge, a streak, a
     friend's challenge, a place in the top 10, the crown.
   - Tutorials: it teaches every game in a practice round that you play yourself. That is js/practice.js, and
     games/wingsuit/teach.js for Wingsuit, which has a page of its own. The strip and the hand they use are here.
   - Clothes: by the date, see SEASONS.
   - Secret days: on a few days every month Jurtu is not in its place but hides on the front page. The days come from the
     date, so they are the same for everyone. Whoever finds it 3 times gets a secret badge (js/progress.js).
   Everything it says is in SAY and SEASONS, so it can be changed or translated in one place.
   To see something before its day: jurtu.com/?outfit=santa (a name from SEASONS) or jurtu.com/?hiding (a secret day).
   What it has said and shown is kept on this device ("arcade:mascot"), so it doesn't say it twice. */
(() => {
  const Art = window.JurtuArt, A = window.Arcade && window.Arcade.on ? window.Arcade : null;
  if (!Art || !window.IntersectionObserver || !window.ResizeObserver) return;
  const $ = (s, from) => (from || document).querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32; // Not Math.random: in a Daily Challenge that gives everyone the same game, and one roll taken here would change it.
  const ask = new URLSearchParams(location.search);
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touch = A ? A.touch : matchMedia('(pointer: coarse)').matches;
  // On a Spanish page the words turn Spanish when they are shown (js/translate.js). inLang() is for a text that is typed letter by letter, put together or measured before that.
  const inLang = (t) => (window.Lang && window.Lang.say ? window.Lang.say(t) : t);

  /* ---------- What it says ---------- */
  // [title, words, button]. The button can be left out.
  const SAY = {
    name: 'Jurtu. Tap for a tip', close: 'Close', play: '▶ PLAY',
    hello: ['Hi, I\'m Jurtu!', 'I live here now. I show you new games and cheer when you do well.', 'HI JURTU!'],
    fresh: (game) => 'New: ' + game,
    about: { flappy: 'That\'s me! Fly me between the wooden posts.', bowling: 'Swipe up to throw. Can you beat me?' }, // Said instead of the words on the card: in these games he is in it himself.
    proud: (game) => ['Nice one in ' + game + '!', 'I saw that. Your best so far!'],
    waits: (n) => ['Your ' + n + '-day streak is waiting', 'One game today keeps it going.'],
    streak: (n) => [n + ' days in a row!', 'See you again tomorrow?'],
    daily: ['Today\'s word puzzle is ready', 'It is the same one for everyone, and there is a new one every day.', '▶ PLAY'],
    talk: ['Got an idea for a game?', 'Write to me. It is private, and you don\'t need a name.', '💬 WRITE'],
    pick: ['Can\'t choose?', 'Let me pick a game for you.', '🎲 PICK ONE'],
    tips: [
      ['See a game move', touch ? 'Hold your finger on a picture and the game starts to move.' : 'Rest the mouse on a picture and the game starts to move.'],
      ['New phone?', 'Save a score with a name and a PIN. Then your scores and badges come along to every device.'],
      ['Beat your friends', 'After a game, tap "Challenge a friend" to send them your score.'],
      ['Psst...', 'On some days I\'m not here. Then I\'m hiding. Can you find me?'],
      ['Did you know?', 'I blink about ten times a minute. I count them when nobody taps me.'],
      ['My favourite game?', 'The one you play next.'],
    ],
    tickle: ['Hey, that tickles!', 'Do it again.'],
    // Secret days: the sign that stands in its place, the hints, and what it says when it is found.
    sign: ['GONE', 'HIDING'], signName: 'A sign: gone hiding. Tap for a hint',
    seek: (n) => ['Jurtu is hiding!', n > 1 ? 'Somewhere on this page. Find me ' + n + ' times!' : 'Somewhere on this page. Find me one more time!'],
    where: ['Hint: I\'m near the top of the page.', 'Hint: I\'m about halfway down the page.', 'Hint: I\'m far down the page.'],
    hereName: 'Somebody is hiding here', found: ['Found me! 1 of 3', 'Again! 2 of 3', 'You win!'],
    won: ['You found me 3 times!', 'That is a secret badge. Look at My badges.'],
    // At game over.
    best: 'Your best ever!', more: (n) => n + ' more than before!', less: (n) => n + ' fewer than before!',
    first: 'Your first game! I\'m Jurtu.', badge: (n) => (n > 1 ? n + ' new badges!' : 'A new badge!'), days: (n) => n + ' days in a row!',
    friend: 'You beat your friend!', rank: (n) => 'You are number ' + n + '!', one: 'NUMBER ONE!', crown: 'The crown is yours!',
    // When it teaches a game.
    practice: 'PRACTICE', skip: 'SKIP', skipName: 'Skip the practice and play',
    well: ['Nice!', 'Yes, like that!', 'Great!', 'You are good at this!'], enough: 'Good enough!', oops: 'Oops! Once more.',
    taught: ['You\'ve got it!', 'Now for real. This one counts.', 'Play'],
  };

  /* ---------- Clothes for the time of year ---------- */
  // wear: the outfit in js/mascot-art.js. from, to: the first and the last day, as month * 100 + day (1227 is 27 December).
  // hi: what it says the first time a player sees it in these clothes. The first line that fits the date counts.
  const days = (from, to) => () => [from, to];
  const code = (d) => (d.getMonth() + 1) * 100 + d.getDate();
  const around = (y, a, b) => [a, b].map((n) => { const d = easter(y); d.setDate(d.getDate() + n); return code(d); });
  const SEASONS = [
    { wear: 'party', when: days(1227, 102), hi: (d) => {
      if (code(d) < 200) return ['Happy New Year!', 'Let\'s make ' + d.getFullYear() + ' the year of high scores.'];
      const left = 32 - d.getDate(), year = d.getFullYear() + 1;
      return ['Party hat on!', left > 1 ? 'Only ' + left + ' days until ' + year + '.' : 'Tomorrow it is ' + year + '!'];
    } },
    { wear: 'fool', when: days(401, 401), hi: () => ['What are you looking at?', 'Everything looks fine from here.'] }, // 1 April: upside down.
    { wear: 'hearts', when: days(210, 214), hi: (d) => [d.getDate() === 14 ? 'Happy Valentine\'s Day!' : 'Love is in the air', 'Challenge somebody you like to a game.'] },
    { wear: 'bunny', when: (y) => around(y, -7, 1), hi: (d) => [d < easter(d.getFullYear()) ? 'Easter is coming!' : 'Happy Easter!', 'I painted this egg all by myself.'] },
    { wear: 'summer', when: days(615, 831), hi: () => ['Hello summer!', 'Sun, shades and a high score. What more do you need?'] },
    { wear: 'birthday', when: days(1010, 1010), hi: (d) => ['It\'s our birthday!', 'jurtu.com opened ' + (d.getFullYear() - 2026 > 1 ? d.getFullYear() - 2026 + ' years' : 'a year') + ' ago today. Thank you for playing!'] },
    { wear: 'witch', when: days(1024, 1031), hi: () => ['Boo!', 'Did I scare you? It\'s Halloween.'] },
    { wear: 'santa', when: days(1201, 1226), hi: () => ['Ho ho ho!', 'I know who has been playing nice this year.'] },
    { wear: 'winter', when: days(103, 209), hi: () => ['Brr, it\'s cold!', 'Good thing the skiing is great. Want to go?', SAY.play, 'ski'] },
  ];
  // Easter Sunday: the usual way to work it out (for the calendar most of the world uses).
  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, g = Math.floor((8 * b + 13) / 25);
    const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30, l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
    const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
    return new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1);
  }
  function season(d = new Date()) {
    const want = ask.get('outfit'), n = code(d);
    if (want) return SEASONS.find((s) => s.wear === want) || null;
    return SEASONS.find((s) => { const [a, b] = s.when(d.getFullYear()); return a <= b ? n >= a && n <= b : n >= a || n <= b; }) || null;
  }
  const wears = () => (season() || {}).wear || '';

  /* ---------- Secret days ---------- */
  // Jurtu hides on 3 days of every month, a different 3 each month. More days can be added by hand, like '2027-06-17'.
  // It is always in its place on the big days, so everybody sees the clothes.
  const HIDES = 3, ALSO = [];
  const BIG_DAYS = [101, 214, 401, 1010, 1031, 1224, 1225];
  const dayOf = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  function hides(d = new Date()) {
    if (ask.has('hiding') || ALSO.includes(dayOf(d))) return true;
    if (BIG_DAYS.includes(code(d)) || dayOf(d) === dayOf(easter(d.getFullYear()))) return false;
    const picked = new Set(); let n = d.getFullYear() * 12 + d.getMonth();
    while (picked.size < HIDES) { n = (n * 48271) % 2147483647; picked.add((n % 28) + 1); }
    return picked.has(d.getDate());
  }

  /* ---------- What this device knows ----------
     hi: it has said hello. met: the games it has shown. dressed: the season it has said something about. quiet: the day the
     player closed its bubble (it says nothing by itself for the rest of that day). hunt: the secret day and how many times it
     was found. taught: the games it has taught (js/practice.js). */
  const KEY = 'arcade:mascot';
  function read(key) { try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
  function keep(change) { const v = read(KEY); change(v); try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
  const listed = (v) => (Array.isArray(v) ? v : []);
  const played = () => read('arcade:progress').played || {};
  const today = () => dayOf(new Date());

  /* ---------- One Jurtu ---------- */
  // act('wave', 1500): waves for a second and a half and then stands still (or does what comes third).
  function jurtu(outfit) {
    const box = el('span', 'jurtu' + (outfit === 'fool' ? ' fool' : ''));
    box.innerHTML = Art.draw(outfit);
    const svg = box.firstChild; let t = 0;
    const j = {
      el: box, svg, doing: 'idle',
      act(what, ms, then = 'idle') { clearTimeout(t); j.doing = svg.dataset.do = what; if (ms) t = setTimeout(() => j.act(then), ms); return j; },
      look(x, y) { svg.style.setProperty('--ex', x); svg.style.setProperty('--ey', y); },
    };
    return j;
  }
  // Paper squares that fly up out of the middle of a box and fall down.
  function confetti(where, n = 26) {
    if (calm()) return;
    const box = el('span', 'mascot-bits'), inks = ['g', 'p', 'c', 'y', 'w', 'b'], r = where.getBoundingClientRect(), mid = r.left + r.width / 2;
    const room = [mid, document.documentElement.clientWidth - mid].map((w) => Math.max(0, Math.min(1, (w - 12) / 180))); // Near the edge of a phone they stay closer. A square past the edge would make the page wider.
    for (let i = 0; i < n; i++) {
      const b = el('i'), a = -Math.PI / 2 + (rnd() - .5) * 2.6, far = 60 + rnd() * 90, x = Math.cos(a) * far;
      b.style.cssText = 'background:' + Art.INK[inks[i % inks.length]] + ';--x:' + Math.round(x * room[x < 0 ? 0 : 1]) + 'px;--y:' + Math.round(Math.sin(a) * far) + 'px;--r:' + Math.round(rnd() * 8) * 90 + 'deg;animation-delay:' + Math.round(rnd() * 160) + 'ms';
      box.append(b);
    }
    where.append(box); setTimeout(() => box.remove(), 2200);
  }
  const sound = (notes) => { if (A) notes.forEach((f, i) => setTimeout(() => A.sfx.tone(f, .09, 'square', .03), i * 85)); };
  const TAIL = '<svg class="mascot-tail" viewBox="0 0 6 4" aria-hidden="true" shape-rendering="crispEdges">' + Art.pix(0, 0, ['kkkkkk', 'gkkkkg', '.gkkg.', '..gg..']) + '</svg>';

  /* ---------- The speech bubble ---------- */
  // After a key press the keyboard goes along to where it is needed next. After a tap or a click (detail 1) it stays, or the button would get a frame for no reason.
  const follow = (e, to) => { if (!e.detail) to.focus({ preventScroll: true }); };
  // open({ title, words, button, card }) fills it and gives back how long the typing takes. card: a game card, for its picture.
  function bubble() {
    const box = el('div', 'mascot-say'), pic = el('span', 'mascot-pic'), text = el('p', 'mascot-text'), title = el('b'), words = el('span');
    const go = el('button', 'mascot-go'), shut = el('button', 'mascot-x', '✕');
    const aloud = el('span', 'sr'); // The whole line at once, for people who listen to the page: on the screen it comes letter by letter.
    go.type = shut.type = 'button'; shut.setAttribute('aria-label', SAY.close); aloud.setAttribute('role', 'status'); text.setAttribute('aria-hidden', 'true');
    text.append(title, words); box.append(pic, text, go, shut); box.insertAdjacentHTML('beforeend', TAIL); box.hidden = true;
    let typing = 0;
    function type(t) {
      clearInterval(typing);
      const on = el('span'), off = el('span', 'off', t); words.replaceChildren(on, off); // The rest of the line is there already, unseen, so the words don't jump.
      if (calm()) { on.textContent = t; off.textContent = ''; return 0; }
      let n = 0;
      typing = setInterval(() => { n += 2; on.textContent = t.slice(0, n); off.textContent = t.slice(n); if (n >= t.length) clearInterval(typing); }, 40);
      return t.length * 20;
    }
    // A copy of a card's picture. Its gradients get new names, so the copy never borrows them from the hidden card.
    const picture = (card) => $('svg', card).outerHTML.replace(/\bid="([^"]+)"/g, 'id="$1-j"').replace(/url\(#([^)]+)\)/g, 'url(#$1-j)').replace(/href="#([^"]+)"/g, 'href="#$1-j"');
    return {
      box, go, shut, aloud,
      open(l) {
        const said = inLang(l.words); title.textContent = l.title; pic.hidden = !l.card; pic.innerHTML = l.card ? picture(l.card) : '';
        go.hidden = !l.button; go.textContent = l.button || ''; aloud.textContent = inLang(l.title) + ' ' + said;
        box.hidden = false;
        return type(said);
      },
      close() { clearInterval(typing); box.hidden = true; aloud.textContent = ''; },
    };
  }

  /* ---------- Front page ---------- */
  // Something bigger is on the screen (a game, the chat, the sign-in box, Google's cookie message): then it waits.
  const busy = () => document.hidden || !!$('.fc-consent-root, .signin-pop') || /\b(lock|talk-open)\b/.test(document.documentElement.className);
  const home = $('#home'), head = $('#top');
  let proud = ''; // The game a new best was just set in, for a word about it back on the front page.
  if (A && home && head) front();
  function front() {
    const root = el('div', 'mascot'), me = el('button', 'mascot-me'), B = bubble(), { box, go, shut } = B;
    root.id = 'mascot'; me.type = 'button';
    root.append(me, box, B.aloud); head.after(root);

    // On phones the bubble lies exactly over the words under the title, so css/mascot.css has to know where they are.
    const under = $(':scope > p:not(.itip)', head);
    new ResizeObserver(() => { if (under && under.offsetHeight) { root.style.setProperty('--py', under.offsetTop + 'px'); root.style.setProperty('--ph', under.offsetHeight + 'px'); } }).observe(head);

    let J = null, line = null, inView = false, came = false, idle = 0, taps = [], closing = 0, seen = 0;
    function say(l) {
      clearTimeout(closing); clearTimeout(seen); idle = 0; line = l;
      J.act('talk', B.open(l) + 400, 'open');
      // It goes away by itself. A line with a button stays longer, and on big screens, where nothing is under it, until it is answered.
      if (!l.button || !matchMedia('(min-width: 1180px)').matches) closing = setTimeout(hush, (l.button ? 15000 : 5000) + l.words.length * 80);
      if (l.seen) seen = setTimeout(l.seen, 2500);
    }
    function hush() { clearTimeout(closing); clearTimeout(seen); B.close(); line = null; J.act('idle'); }
    go.addEventListener('click', () => { const l = line; if (!l) return; if (l.seen) l.seen(); hush(); if (l.go) l.go(); });
    shut.addEventListener('click', (e) => { if (line && line.seen) line.seen(); hush(); keep((v) => { v.quiet = today(); }); follow(e, me); });

    /* What it can say */
    const make = (id, [t, w, button], act, more) => Object.assign({ id, title: t, words: w, button, go: act }, more);
    // The games marked NEW that this player has not played and Jurtu has not shown yet, the newest first.
    function fresh() {
      const met = listed(read(KEY).met), done = played(), day = new Date().toISOString().slice(0, 10); // The same day js/popular.js uses for data-new.
      return A.cards().filter((c) => c.dataset.new >= day && !done[c.dataset.game] && !met.includes(c.dataset.game)).sort((a, b) => b.dataset.new.localeCompare(a.dataset.new));
    }
    const short = (t) => ((t.length > 60 && /^.*?[.!?](?= )/.exec(t)) || [t])[0]; // Of a long text only the first sentence: the bubble is small.
    const show = (card) => make('game-' + card.dataset.game, [SAY.fresh($('h2', card).textContent), SAY.about[card.dataset.game] || short($('p', card).textContent.trim()), SAY.play], () => card.click(), {
      card, seen: () => keep((v) => { v.met = [...new Set(listed(v.met).concat(card.dataset.game))]; }),
    });
    // A streak that ends tonight if no game is played today.
    function waiting() {
      const s = read('arcade:progress').streak || {}, d = new Date(); d.setDate(d.getDate() - 1);
      return s.n > 1 && s.last === dayOf(d) ? make('streak', SAY.waits(s.n)) : null;
    }
    function chat() {
      const p = read('arcade:progress'), s = p.streak || {}, late = waiting(), list = late ? [late] : [];
      if (s.n > 1 && s.last === today()) list.push(make('streak', SAY.streak(s.n)));
      if ($('#dplay') && !listed(p.dailyDays).includes(today())) list.push(make('daily', SAY.daily, () => $('#dplay').click()));
      const tips = SAY.tips.map((t, i) => make('tip-' + i, t));
      if ($('#random')) tips.splice(1, 0, make('pick', SAY.pick, () => $('#random').click()));
      if (window.JurtuTalk && window.JurtuTalk.button()) tips.splice(3, 0, make('talk', SAY.talk, () => window.JurtuTalk.start()));
      const from = new Date().getDate() % tips.length; // Not the same tip first every day.
      return list.concat(tips.slice(from), tips.slice(0, from));
    }
    // The next line at a tap: a new game and something else by turns, and nothing twice until everything was said.
    const told = new Set(); let turn = 0;
    function next() {
      if (line && line.seen) line.seen();
      const games = fresh(); let rest = chat().filter((l) => !told.has(l.id));
      if (!rest.length) { told.clear(); rest = chat(); }
      if (games.length && turn++ % 2 === 0) { say(show(games[0])); return; }
      told.add(rest[0].id); say(rest[0]);
    }
    // What it says by itself when the page is opened: one thing at most, and only something this player has not heard.
    function first() {
      const v = read(KEY), s = season(), tag = s && s.wear + '-' + new Date().getFullYear();
      const well = proud; proud = '';
      if (v.quiet === today()) return null;
      if (well) return make('proud', SAY.proud(well));
      if (!v.hi) return make('hello', SAY.hello, () => { J.act('wave', 900); setTimeout(next, 700); }, { seen: () => keep((k) => { k.hi = 1; }) });
      if (s && v.dressed !== tag) {
        const hi = s.hi(new Date());
        return make('season', hi, hi[3] && A.card(hi[3]) ? () => A.card(hi[3]).click() : null, { seen: () => keep((k) => { k.dressed = tag; }) });
      }
      let once = false; try { once = !!sessionStorage.getItem(KEY); sessionStorage.setItem(KEY, '1'); } catch (e) {}
      if (once) return null; // Said something in this visit already.
      const game = fresh()[0]; if (!game) return waiting();
      turn = 1; return show(game);
    }
    let due = null; // Something to say as soon as it is on the screen: a line, or true for whatever first() finds.
    function speak(l = true) {
      if (hiding || (l === true && !box.hidden)) return;
      if (!inView || home.hidden) { due = l; return; }
      if (busy()) { setTimeout(speak, 1200, l); return; }
      const now = l === true ? first() : l; if (now) say(now);
    }

    /* Its place and its clothes */
    let worn = null, hiding = null;
    const hunted = () => { const h = read(KEY).hunt || {}; return h.day === today() ? h.n || 0 : 0; };
    function sign() {
      const s = el('span', 'jurtu mascot-sign'), w = el('b');
      s.innerHTML = Art.draw('sign', 'none'); SAY.sign.forEach((t) => w.append(el('span', '', t))); s.append(w);
      return s;
    }
    function dress() {
      const want = wears(), away = hides() && hunted() < SPOTS.length;
      if (J && want === worn && away === hiding) return;
      worn = want; hiding = away; J = jurtu(want);
      me.replaceChildren(away ? sign() : J.el); me.setAttribute('aria-label', away ? SAY.signName : SAY.name);
      if (!box.hidden) hush();
    }

    /* Hiding: it peeks over the top edge of a box on the page, and moves on when it is found */
    // Three rounds, each further down the page: the boxes to pick from, and how far along their top edge (0 is left, 1 is right).
    const SPOTS = [
      [['#top5', .28], ['#top5', .62], ['#top5', .86], ['#shelvesA .strip', .4], ['#shelvesA .strip', .75]],
      [['#daily', .2], ['#daily', .55], ['#daily', .88], ['#tv', .3], ['#shelvesB .strip', .5]],
      [['#party', .25], ['#party', .6], ['#party', .85], ['#shelvesB .shelf:nth-child(4) .strip', .35], ['#shelvesB .shelf:nth-child(6) .strip', .7]],
    ];
    const spot = el('button', 'mascot-hide'), tag = el('b', 'mascot-tag'); spot.type = 'button'; tag.hidden = true; spot.setAttribute('aria-label', SAY.hereName);
    let H = null, at = -1;
    function place() {
      if (!spot.isConnected) return;
      const area = home.getBoundingClientRect(), list = SPOTS[Math.min(at, SPOTS.length - 1)];
      let n = at; for (const c of today()) n = (n * 31 + c.charCodeAt(0)) % 9973; // The same place for everyone on the same day.
      for (let i = 0; i < list.length; i++) {
        const [where, along] = list[(n + i) % list.length], b = $(where, home), r = b && b.getBoundingClientRect();
        if (!r || r.width < 80 || (where === '#tv' && matchMedia('(min-width: 1180px)').matches)) continue; // Not there right now, or the TV under its own place.
        const x = r.left + r.width * along, tile = [...b.querySelectorAll('.tpic')].map((t) => t.getBoundingClientRect()).find((t) => t.left <= x && t.right + 14 > x);
        const box = b.classList.contains('strip') && tile ? tile : r;
        spot.style.left = Math.round((tile === box ? tile.left + tile.width / 2 : x) - area.left) + 'px'; spot.style.top = Math.round(box.top - area.top) + 'px'; spot.hidden = false;
        return;
      }
      spot.hidden = true; // Searching, or a category is picked: the boxes are not there.
    }
    function hide() {
      if (!hiding) { spot.remove(); return; }
      at = hunted(); H = jurtu(worn).act('peek'); tag.hidden = true; spot.disabled = false;
      spot.className = 'mascot-hide'; spot.replaceChildren(H.el, tag);
      if (!spot.isConnected) home.append(spot);
      place();
    }
    spot.addEventListener('click', () => {
      const n = hunted() + 1; keep((v) => { v.hunt = { day: today(), n }; });
      if (hiding && !box.hidden) hush();
      spot.disabled = true; spot.classList.add('up'); H.act('cheer'); tag.textContent = inLang(SAY.found[n - 1] || SAY.found[2]); tag.hidden = false;
      tag.style.marginLeft = 0; const r = tag.getBoundingClientRect(); tag.style.marginLeft = Math.max(6 - r.left, Math.min(0, document.documentElement.clientWidth - 6 - r.right)) + 'px'; // At the edge of a phone: moved in, so that it can be read.
      if (n < SPOTS.length) { sound([523, 659, 784]); setTimeout(() => spot.classList.add('down'), 1500); setTimeout(hide, 2000); return; }
      sound([523, 659, 784, 1047]); confetti(spot, 40);
      A.stat('jurtufound'); // The badge: js/progress.js.
      setTimeout(() => spot.classList.add('down'), 4200);
      setTimeout(() => { dress(); hide(); speak(make('won', SAY.won)); }, 4700);
    });
    new ResizeObserver(place).observe(home);
    let sliding = 0; home.addEventListener('scroll', () => { clearTimeout(sliding); sliding = setTimeout(place, 120); }, true); // A row was slid sideways.

    /* Moves */
    me.addEventListener('click', () => {
      const now = Date.now(); taps = taps.filter((t) => now - t < 2200).concat(now); idle = 0;
      me.classList.remove('hop'); void me.offsetWidth; me.classList.add('hop');
      sound([523, 784]);
      if (hiding) { const left = SPOTS.length - hunted(), [t, w] = SAY.seek(left); say(make('seek', box.hidden ? [t, w] : [t, SAY.where[hunted()] || SAY.where[2]])); return; }
      if (taps.length > 3) { taps = []; say(make('tickle', SAY.tickle)); return; }
      next();
    });
    // It looks at the mouse. On a phone it just looks around now and then.
    let looking = 0;
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || !inView || looking) return;
      looking = requestAnimationFrame(() => {
        looking = 0; const r = me.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, step = (v, by, max) => Math.max(-max, Math.min(max, Math.round(v / by)));
        J.look(step(x, 120, 2), step(y, 200, 1));
        if (Math.hypot(x, y) < 260) { if (J.doing === 'sleep') J.act('wow', 700); idle = 0; }
      });
    }, { passive: true });
    setInterval(() => {
      if (document.hidden || home.hidden) return;
      if (H && !spot.hidden && spot.isConnected) H.look(Math.round(rnd() * 4) - 2, 0);
      if (!inView || hiding || !box.hidden || J.doing !== 'idle') return;
      if (++idle > 11) { J.act('sleep'); return; } // After three quarters of a minute.
      if (touch) J.look(Math.round(rnd() * 4) - 2, Math.round(rnd() * 2) - 1);
    }, 4000);

    /* Coming up, and what can change while the page is open */
    new IntersectionObserver((list) => {
      inView = list[list.length - 1].isIntersecting; root.classList.toggle('away', !inView);
      if (!inView) return;
      if (due) { const l = due; due = null; setTimeout(speak, 500, l); }
      if (came) return;
      came = true; root.classList.add('in'); if (!hiding) J.act('wave', 1800);
      setTimeout(speak, 2000);
    }).observe(me);
    A.on('home', () => { dress(); hide(); if (came && proud) setTimeout(speak, 900); }); // Back from a game.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { dress(); hide(); } }); // A page left open: it can be another day now.
    dress(); hide();
  }

  /* ---------- At game over ---------- */
  // Jurtu jumps for joy above the words "Game over", with one short line. Only when there is something to be happy about.
  // On a computer it is under the buttons: there the badges that were just won come in from the top and would hide it.
  let cheer = () => {};
  if (A && $('#ovt') && $('#stage')) cheers();
  function cheers() {
    const stage = $('#stage'), title = $('#ovt'), buttons = $('#ov .ovrow');
    // What js/progress.js knows. It hears of a game over first, so a look before and one after show what this game added.
    const look = () => { const p = read('arcade:progress'); return { total: p.total || 0, beat: p.beat || 0, days: (p.streak || {}).n || 0, badges: Object.keys(p.badges || {}).length }; };
    let was = look(), last = null, row = null;
    const again = () => { was = look(); };
    A.on('open', again); A.on('synced', again); // Badges from another device are nothing new.
    // "12 more than before!". For a time or a place it is just the best ever.
    function best(d) {
      const n = Math.abs(d.score - d.prev), plain = String(d.score) === (A.fmt ? A.fmt(d.board, d.score) : String(d.score));
      return plain && Number.isInteger(n) ? (d.lowerWins ? SAY.less(n) : SAY.more(n)) : SAY.best;
    }
    A.on('over', (d) => {
      const before = was, now = was = look(), record = d.better && d.prev !== null;
      last = d.better ? d : null; if (record) proud = d.title;
      if (A.playing()) return; // Dunk Duel and Stick Swing show the end of a match themselves, and play on.
      const words = now.beat > before.beat ? SAY.friend : record ? best(d) : !before.total ? SAY.first
        : now.badges > before.badges ? SAY.badge(now.badges - before.badges) : now.days > before.days && now.days > 1 ? SAY.days(now.days) : '';
      if (words) cheer(words, wears());
    });
    // The score was saved: a place in the top 10 is news if this game got it, not an older one.
    A.on('saved', (d) => {
      if (A.playing() || !last || last.board !== d.id || !d.me) return;
      const rank = d.me.rank, words = $('#ovp .crown-won') ? SAY.crown : rank === 1 ? SAY.one : rank <= 10 ? SAY.rank(rank) : '';
      if (words) cheer(words, rank === 1 ? 'crown' : wears());
    });
    cheer = (words, outfit = wears()) => {
      if (row) row.remove();
      // As big as the room allows. In a very low game it is small, beside the title, and says nothing.
      const low = touch ? 0 : buttons.offsetTop + buttons.offsetHeight, room = low ? stage.clientHeight - low - 10 : title.offsetTop, wide = stage.clientWidth;
      const size = room >= 155 && wide > 480 ? 4 : room >= 118 ? 3 : room >= 98 && devicePixelRatio > 1 ? 2.5 : room >= 78 ? 2 : 0;
      const J = jurtu(size || outfit === 'crown' ? outfit : '');
      row = el('span', 'mascot-cheer' + (size ? '' : ' beside')); row.style.setProperty('--size', (size || 1.5) + 'px'); row.append(J.el);
      if (!size) row.style.bottom = Math.max(-16, Math.min(0, title.offsetTop + title.offsetHeight - 42)) + 'px'; // A bit lower when the title is at the very top, so it can jump.
      if (size && low) { row.style.bottom = 'auto'; row.style.top = Math.round(low - title.offsetTop + size * 19 + 6) + 'px'; } // 19 squares: the hat, and the jump.
      row.style.maxWidth = wide - 6 + 'px'; // Long words go on two lines in a narrow game.
      if (size && wide >= 280) { const note = el('span', 'mascot-note', words); note.insertAdjacentHTML('beforeend', TAIL); row.append(note); }
      title.append(row); // The next text in the title takes it away again (showOverlay in js/arcade.js).
      J.act('cheer', 4600, 'open'); confetti(J.el);
      setTimeout(() => { if (row && row.isConnected && !A.playing()) sound([659, 784, 1047, 784, 1047]); }, 750); // After the game's own tune.
    };
  }

  /* ---------- When it teaches a game ---------- */
  // The strip in which Jurtu asks for a move, and on the game the hand that shows it and an arrow. js/practice.js uses them in
  // the game window, games/wingsuit/teach.js on Wingsuit's own page. What is taught, and when, is up to those two.
  const svg = (w, h, rows, cls) => '<svg class="' + cls + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true" shape-rendering="crispEdges">' + Art.pix(0, 0, rows) + '</svg>';
  const HAND = svg(14, 17, [
    '....kk........', '...kwwk.......', '...kwwk.......', '...kwwk.......', '...kwwkkk.....', '...kwwkwwkkk..', '...kwwkwwkwwkk', '.kkkwwkwwkwwkw', 'kwwkwwwwwwwwkw',
    'kwwwwwwwwwwwww', '.kwwwwwwwwwwws', '.kwwwwwwwwwwws', '..kwwwwwwwwwsk', '..kwwwwwwwwwsk', '...kwwwwwwwsk.', '...kssssssssk.', '....kkkkkkkk..',
  ], 'coach-hand-pic');
  const ARROW = svg(11, 11, ['..kkkkkkk..', '..khhhhhk..', '..kgggggk..', '..kgggggk..', 'kkkgggggkkk', 'kgggggggggk', '.kgggggggk.', '..kgggggk..', '...kgggk...', '....kgk....', '.....k.....'], 'coach-arrow-pic');
  const CAPS = { '←': ['ArrowLeft', 'KeyA'], '→': ['ArrowRight', 'KeyD'], '↑': ['ArrowUp', 'KeyW'], '↓': ['ArrowDown', 'KeyS'], Shift: ['ShiftLeft', 'ShiftRight'] };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (k) => (k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2);
  // steps: how many moves there are to learn, for the row of dots.
  function teacher(steps) {
    const J = jurtu(wears()), strip = el('div', 'coach'), box = el('div', 'coach-say'), top = el('b', 'coach-top', SAY.practice), dots = el('i', 'coach-dots');
    const words = el('span', 'coach-words'), caps = el('span', 'coach-caps'), skip = el('button', 'coach-skip', SAY.skip);
    const show = el('div', 'coach-show'), hand = el('span', 'coach-hand'), arrow = el('span', 'coach-arrow'), way = el('span', 'coach-way');
    skip.type = 'button'; skip.setAttribute('aria-label', SAY.skipName); words.setAttribute('role', 'status'); show.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < steps; i++) dots.append(el('i'));
    top.append(dots); box.append(top, words, caps, skip); box.insertAdjacentHTML('beforeend', TAIL); strip.append(J.el, box);
    hand.innerHTML = '<i class="coach-ring"></i>' + HAND; arrow.innerHTML = ARROW; show.append(way, hand, arrow);
    let at = 0, praised = 0, said = ''; // said: the line in the strip, as it was given to tell(). On a Spanish page the strip has it in Spanish.
    const T = {
      strip, show, skip, // The strip, what lies over the game, and the SKIP button.
      get line() { return said; },
      step(n) { at = n; [...dots.children].forEach((d, i) => { d.className = i < n ? 'done' : i === n ? 'on' : ''; }); },
      tell(line, look, ms) { if (said !== line) words.textContent = said = line; J.act(look, ms, 'open'); },
      ask(line, keys) { strip.classList.remove('well', 'oops'); T.keys(keys); T.tell(line, 'talk', 1100); T.hush(); },
      well(enough) { strip.classList.add('well'); dots.children[at].className = 'done'; T.hush(); T.keys(''); T.tell(enough ? SAY.enough : SAY.well[praised++ % SAY.well.length], 'cheer', 1000); },
      oops(line) { strip.classList.add('oops'); T.hush(); T.keys(''); T.tell(line || SAY.oops, 'wow', 1300); },
      // The keys to press, drawn as keys: '← → Space'. Only on a computer. pressed() lights them up.
      keys(list) {
        caps.replaceChildren(...(touch || !list ? [] : list.split(' ').map((k, i) => {
          const kbd = el('kbd', k.length > 1 ? 'wide' : '', k), codes = CAPS[k] || [k.length > 1 ? k : /\d/.test(k) ? 'Digit' + k : 'Key' + k];
          kbd.dataset.code = codes[0]; kbd.dataset.also = codes.slice(1).join(' '); kbd.style.animationDelay = i * .3 + 's'; return kbd;
        })));
      },
      pressed(code, on) { [...caps.children].forEach((k) => { if (k.dataset.code === code || k.dataset.also.split(' ').includes(code)) k.classList.toggle('on', on); }); },
      hush() { hand.classList.remove('in'); way.classList.remove('in'); },
      // The arrow points at m: { x, y, r }, in pixels on show. r is how big the thing is. below: it always points up from below. Nothing: no arrow.
      arrow(t, m) {
        arrow.classList.toggle('in', !!m); if (!m) return;
        const hop = calm() ? 0 : Math.round(Math.abs(Math.sin(t / 260)) * 3) * 3, up = !m.below && m.y - m.r > 52; // Near the top edge it points up from below.
        arrow.style.transform = 'translate(' + Math.round(clamp(m.x, 12, show.clientWidth - 12)) + 'px,' + Math.round(up ? m.y - m.r - 6 - hop : m.y + m.r + 6 + hop) + 'px)' + (up ? '' : ' rotate(180deg)');
      },
      // The hand shows a move at a, or from a to b. k: how far along the way it is. low: it presses.
      hand(t, move, a, b) {
        if (!hand.classList.contains('in')) { hand.classList.add('in'); hand.dataset.t = t; }
        const age = (t - hand.dataset.t) / 1000; let k = 0, low = false, dim = 1;
        if (move === 'tap') { const u = age % 1; low = u > .35 && u < .62; } else if (move === 'hold') { const u = age % 2.1; low = u > .35 && u < 1.75; } else if (move === 'slide') { low = true; k = .5 - Math.cos(age * 2.4) / 2; } else {
          const run = move === 'swipe' ? .42 : .95, u = age % (run + 1.15); low = u > .3 && u < run + .5; k = ease(clamp((u - .42) / run, 0, 1)); dim = u > run + .8 ? 0 : 1;
        }
        if (calm()) { low = true; dim = 1; k = b ? .5 : 0; }
        const x = b ? a.x + (b.x - a.x) * k : a.x, y = b ? a.y + (b.y - a.y) * k : a.y;
        hand.classList.toggle('low', low); hand.style.opacity = dim; hand.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
        way.classList.toggle('in', !!b);
        if (b) way.style.cssText = 'width:' + Math.round(Math.hypot(b.x - a.x, b.y - a.y)) + 'px;transform:translate(' + Math.round(a.x) + 'px,' + Math.round(a.y) + 'px) rotate(' + Math.atan2(b.y - a.y, b.x - a.x) + 'rad)';
      },
    };
    return T;
  }
  // The game is learnt: from now on it doesn't start with a practice by itself.
  const learned = (gid) => keep((v) => { v.taught = [...new Set(listed(v.taught).concat(gid))]; });

  // For the two that teach.
  window.Jurtu = { SAY, jurtu, wears, sound, touch, el, read, listed, played, cheer, teacher, learned, KEY };
})();
