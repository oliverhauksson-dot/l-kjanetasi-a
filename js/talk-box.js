/* The chat window of Talk to Jurtu (js/talk.js has the button, and loads this file the first time the chat is opened).
   Three pages in one window: a new message, the list of your chats, and one chat.
   - Everything a person wrote is put on the page as plain text (textContent), never as HTML.
   - A message that didn't get through stays in the box, and sending it again uses the same id, so it can't arrive twice.
   - What is being written is kept until the tab is closed (sessionStorage), so a page change doesn't lose it. Every chat has
     its own, and so has a new message.
   - While a chat is open and looked at, it asks for new answers by itself: every 8 seconds at first, every 30 after a while. */
(() => {
  const T = window.JurtuTalk;
  if (!T || T.box) return;
  const MOST = 1000; // Letters in a message (TALK_TEXT in leaderboard/worker.js).
  const DRAFT = 'arcade:talk-draft';
  const line = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';
  const KINDS = {
    bug: ['Bug', line('M8.5 9a3.5 3.5 0 0 1 7 0M7 10.5a1.5 1.5 0 0 1 1.5-1.5h7a1.5 1.5 0 0 1 1.5 1.5V15a5 5 0 0 1-10 0ZM12 10v10M7 12.5H3.5M20.5 12.5H17M7.2 16.5 4.5 19M16.8 16.5l2.7 2.5M7.5 9 5 6.5M16.5 9 19 6.5'), 'Which game, what happened, and on which phone or computer?'],
    game: ['Game idea', line('M7.5 8h9a4.5 4.5 0 0 1 4.4 5.4l-.6 2.9a2.2 2.2 0 0 1-3.9.9L15 15.5H9l-1.4 1.7a2.2 2.2 0 0 1-3.9-.9l-.6-2.9A4.5 4.5 0 0 1 7.5 8ZM8.5 10.5v3M7 12h3M15.5 11h.01M17 13h.01'), 'What is the game like? What do you do in it?'],
    feature: ['Feature', line('m11 4 1.8 4.7L17.5 10.5l-4.7 1.8L11 17l-1.8-4.7L4.5 10.5l4.7-1.8ZM18.5 15v5M16 17.5h5'), 'What should jurtu.com be able to do?'],
    feedback: ['Feedback', line('M12 19.5S4 15 4 9.6A4.1 4.1 0 0 1 12 8a4.1 4.1 0 0 1 8 1.6C20 15 12 19.5 12 19.5Z'), 'What do you like? What could be better?'],
    other: ['Something else', line('M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-7L7.5 20v-3.5H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5ZM8.5 11h.01M12 11h.01M15.5 11h.01'), 'Write your message'],
  };
  const ICON = {
    back: line('M14.5 5.5 8 12l6.5 6.5'), close: line('M6 6l12 12M18 6 6 18'),
    bin: line('M5 7h14M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7M10.5 10.5v5.5M13.5 10.5v5.5'), lock: line('M7 11V8a5 5 0 0 1 10 0v3M6 11h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1ZM12 14.5v2'),
    bell: line('M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15ZM10 20.5a2 2 0 0 0 4 0'), plus: line('M12 5v14M5 12h14'),
  };
  const phone = matchMedia('(max-width: 559px), (max-height: 520px)'), mouse = matchMedia('(hover: hover) and (pointer: fine)');
  function el(tag, cls, ...kids) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (tag === 'button') e.type = 'button';
    e.append(...kids.filter((k) => k !== null && k !== undefined && k !== false));
    return e;
  }
  const icon = (svg) => { const s = el('i', 'talk-i'); s.innerHTML = svg; return s; };
  const button = (cls, act, ...kids) => { const b = el('button', cls, ...kids); b.addEventListener('click', act); return b; };
  const mid = () => (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''));

  /* ---------- Times ---------- */
  let ahead = 0; // How far this device's clock is ahead of the server's.
  const two = (n) => String(n).padStart(2, '0');
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function when(at) {
    const t = new Date(at + ahead), now = new Date(), day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const days = Math.round((day(now) - day(t)) / 864e5), clock = two(t.getHours()) + ':' + two(t.getMinutes());
    if (now - t < 60e3) return 'just now';
    return days <= 0 ? clock : days === 1 ? 'yesterday ' + clock : t.getDate() + ' ' + MONTHS[t.getMonth()] + (t.getFullYear() === now.getFullYear() ? '' : ' ' + t.getFullYear());
  }

  /* ---------- The window ---------- */
  const title = el('h2', '', 'Talk to Jurtu'), sub = el('p', '');
  title.id = 'talk-title';
  const face = el('span', 'talk-ava'); face.innerHTML = T.FACE;
  const back = button('talk-hb', () => goList(), icon(ICON.back)), bin = button('talk-hb', () => askDelete(), icon(ICON.bin)), shut = button('talk-hb', () => close(), icon(ICON.close));
  back.setAttribute('aria-label', 'Back to your messages'); bin.setAttribute('aria-label', 'Delete this chat'); shut.setAttribute('aria-label', 'Close');
  const body = el('div', 'talk-body'), foot = el('div', 'talk-foot'), oops = el('p', 'talk-oops'), form = el('form', 'talk-form');
  oops.setAttribute('role', 'status');
  const text = el('textarea', ''), count = el('span', 'talk-count'), send = el('button', 'talk-send'), sent = el('span', 'talk-who');
  text.rows = 1; text.id = 'talk-text'; text.maxLength = MOST; text.setAttribute('aria-label', 'Your message'); text.autocomplete = 'off'; text.enterKeyHint = mouse.matches ? 'send' : 'enter';
  send.type = 'submit'; sent.setAttribute('role', 'status');
  form.append(text, count, send, sent); foot.append(oops, form);
  const win = el('section', 'talk-box', el('header', 'talk-head', back, face, el('div', 'talk-t', title, sub), bin, shut), body, foot);
  win.id = 'talkbox'; win.hidden = true; win.tabIndex = -1; win.setAttribute('role', 'dialog'); win.setAttribute('aria-labelledby', 'talk-title');
  const dim = el('div', 'talk-dim'); dim.hidden = true; dim.addEventListener('click', () => close());
  document.body.append(dim, win);

  /* ---------- The Send button ----------
     The words fold away into a paper plane, the plane waits for the server, flies off when the message has arrived, and "Sent"
     comes in its place. When it didn't arrive, the button says "Try again".
     This is FoldSend from React Bits (reactbits.dev), Copyright (c) 2026 David Haz, MIT + Commons Clause
     (https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md), written again without React and Motion, which this site
     doesn't have. The movements are in css/talk.css, by send.dataset.state:
     ready -> fold -> wait (only when the server takes longer than the folding) -> fly -> done -> ready, or -> error. */
  const FOLD = 480, FLY = 570, REST = 1700; // How long it folds, flies and says "Sent" (ms). FOLD and FLY are in css/talk.css too.
  const calm = matchMedia('(prefers-reduced-motion: reduce)'); // Then nothing moves, only the words and the sign change.
  const plane = (() => {
    // The plane's lines: flat, half folded, folded. The numbers in between are worked out here: Safari can't do that in CSS.
    const LINES = [
      ['M4 12 Q2 11 4 10.4 L26 3.8 Q29 3 28 6 L21 28 Q20.4 30 19.3 28 L14 18 Q13.8 17.5 13.2 17.2 Z', 'M4 11 Q2 10 4 10 L28 9 Q30 9 28 11 L9 23 Q7 24 8 22 L12 16 Q12.5 15 11 14.5 Z', 'M4 9 Q2 7 5 7.4 L29 11 Q31 11.4 29 13 L9 27 Q7 28 8 26 L11 16 Q11.2 15.4 10.5 15 Z'],
      ['M14 18 L27.5 4.5', 'M12 15 L28 10', 'M11 15.5 L29 12'],
      ['M14 18 L14 18 L14 18', 'M12 15 L9 22 L15 18', 'M11 15.5 L16 22 L17 14.5'],
    ];
    const SAY = { ready: 'Send message', fold: 'Sending', wait: 'Sending', fly: 'Sending', done: 'Sent', error: 'Try again' };
    const svg = (cls, ...d) => '<svg class="' + cls + '" viewBox="0 0 32 32">' + d.map((x) => '<path d="' + x + '" pathLength="1"/>').join('') + '</svg>';
    const sign = el('span', 'fs-tile'), word = el('span', '');
    sign.innerHTML = svg('fs-trail', 'M-6 17 Q55 14 148 -114', 'M2 23 Q45 22 103 -42') + '<span class="fs-plane"><svg class="fs-paper" viewBox="0 0 32 32"><path/><path/><path/></svg></span>' + svg('fs-yes', 'M5.5 16 L12.5 23 L26.5 9') + svg('fs-no', 'M5 11 A12 12 0 1 1 5 21 M5 4 V12 H13');
    const row = el('span', 'fs-row', sign, el('span', 'fs-label', word)), back = el('span', 'fs-back');
    row.setAttribute('aria-hidden', 'true'); send.append(back, row);
    const paper = [...sign.querySelectorAll('.fs-paper path')];
    const mix = (a, b, t) => { const to = b.match(/-?[\d.]+/g); let i = 0; return a.replace(/-?[\d.]+/g, (n) => +(+n + (to[i++] - n) * t).toFixed(2)); };
    const soft = (t) => t * t * (3 - 2 * t);
    function shape(t) { paper.forEach((e, i) => { const [a, b, c] = LINES[i]; e.setAttribute('d', t < .5 ? mix(a, b, soft(t * 2)) : mix(b, c, soft(t * 2 - 1))); }); } // t: 0 flat, 1 folded.
    let state = '', timer = 0, frame = 0;
    function set(to) {
      clearTimeout(timer); cancelAnimationFrame(frame);
      if (to === state) return;
      state = send.dataset.state = to; sent.textContent = to === 'done' ? 'Sent' : to === 'fold' ? 'Sending' : to === 'wait' || to === 'fly' ? sent.textContent : '';
      send.setAttribute('aria-label', to === 'error' ? 'Not sent. Try again' : SAY[to]);
      if (to === 'ready' || to === 'done' || to === 'error') word.textContent = SAY[to]; // While it is sending the last word fades out.
      shape(to === 'wait' || to === 'fly' ? 1 : 0);
    }
    set('ready');
    return {
      set,
      // Answers when the plane is folded: not before that can it fly.
      fold() {
        set('fold');
        if (calm.matches) { set('wait'); return null; }
        const from = performance.now(), step = (now) => { const t = Math.min(1, Math.max(0, (now - from) / FOLD)); shape(t); if (t < 1) frame = requestAnimationFrame(step); };
        frame = requestAnimationFrame(step);
        return new Promise((ok) => setTimeout(() => { if (state === 'fold') set('wait'); ok(); }, FOLD));
      },
      fly() {
        const land = () => { set('done'); timer = setTimeout(() => set('ready'), REST); };
        if (calm.matches) { land(); return; }
        set('fly'); timer = setTimeout(() => (text.value ? set('ready') : land()), FLY); // Somebody is writing the next one already: "Sent" would be in the way.
      },
      // Somebody writes on: the button is for the next message now.
      typed() { if (state === 'done' || state === 'error') set('ready'); },
    };
  })();

  /* ---------- What is on it ---------- */
  let isOpen = false, view = '', cur = '', key = '', chats = [], info = {}, chat = null, kind = '', busy = false, tried = null, sending = '', from = null, run = 0, asked = 0, timer = 0, lively = 0;
  const total = () => chats.reduce((n, c) => n + (c.n || 0), 0);
  const dots = () => back.classList.toggle('dot', chats.some((c) => c.n && c.id !== cur)); // An answer in another chat.
  const keep = () => { dots(); return T.note(key, { any: chats.length + (sending === 'new' ? 1 : 0), n: total(), at: Date.now() }); };
  const say = (msg) => { oops.textContent = msg || ''; };
  // What is not sent yet: { '<id of the chat>' or 'new': { text, kind, mid } }. mid: the id it was sent with, when no answer came.
  let book = {};
  try { const d = JSON.parse(sessionStorage.getItem(DRAFT) || 'null'); if (d && typeof d === 'object') for (const at of Object.keys(d)) if (d[at] && typeof d[at].text === 'string' && d[at].text.trim()) book[at] = d[at]; } catch (e) {}
  const spot = () => cur || 'new';
  function store(at, d) {
    if (d && d.text.trim()) book[at] = d; else delete book[at];
    try { if (Object.keys(book).length) sessionStorage.setItem(DRAFT, JSON.stringify(book)); else sessionStorage.removeItem(DRAFT); } catch (e) {}
  }
  const draft = () => { const d = book[spot()]; store(spot(), { text: text.value, kind, mid: d && d.text === text.value ? d.mid : undefined }); };
  function fill() { const d = book[spot()]; text.value = d ? d.text.slice(0, MOST) : ''; if (d && !cur && KINDS[d.kind]) kind = d.kind; grow(); }
  // Messages that were not sent, and why: { '<id of the chat>' or 'new': 'No answer from the server…' }. It is said where the message was written.
  let missed = {}, notice = ''; // notice: something to say above the list.
  function grow() {
    text.style.height = 'auto'; text.style.height = Math.min(text.scrollHeight, 150) + 'px';
    const left = MOST - text.value.length;
    count.textContent = left < 150 ? left + ' left' : ''; form.classList.toggle('has', !!text.value.trim());
  }
  const hint = (t) => { text.placeholder = t; grow(); };
  function page(to, flying) {
    const sure = win.querySelector('.talk-sure'); if (sure) sure.remove(); // "Delete this chat?" is about the chat it was asked in.
    view = to; if (to === 'chat') lively = Date.now(); tick(); say(''); body.textContent = ''; body.className = 'talk-body pg-' + to; win.dataset.page = to;
    back.hidden = to === 'list' || to === 'wait' || !chats.length; bin.hidden = to !== 'chat';
    foot.hidden = to === 'list' || to === 'wait'; if (!busy && !flying) plane.set('ready');
    title.textContent = to === 'chat' && chat ? KINDS[chat.kind] ? KINDS[chat.kind][0] : 'Chat' : 'Talk to Jurtu';
    sub.textContent = to === 'list' && info.as ? 'You are ' + info.as : to === 'chat' && info.as ? 'You are ' + info.as : 'Private and anonymous';
  }
  const bubble = (mine, ...kids) => el('div', 'talk-b' + (mine ? ' me' : ''), ...kids);
  // The owner's answers can have links to pages on jurtu.com in them. Other links stay plain text.
  function words(m) {
    const p = el('p', '');
    if (m.me) { p.textContent = m.text; return p; }
    m.text.split(/(https:\/\/(?:www\.)?jurtu\.com(?:\/[^\s<>"]*|(?![\w-]|\.\w|[:@])))/).forEach((part, i) => {
      if (i % 2) { const end = part.match(/[.,!?)]*$/)[0], url = part.slice(0, part.length - end.length), a = el('a', '', url.replace(/^https:\/\/(www\.)?/, '')); a.href = url; p.append(a, end); } else p.append(part);
    });
    return p;
  }

  /* ----- A new message ----- */
  function goNew() {
    cur = ''; chat = null; kind = ''; fill(); page('new');
    const hi = bubble(false, el('p', '', 'Hi! Found a bug? Got an idea for a game? Write to me, the person who makes jurtu.com. My answer comes right here.'));
    const pick = el('div', 'talk-kinds'); pick.setAttribute('role', 'group'); pick.setAttribute('aria-label', 'What is it about?');
    for (const [k, [name, svg]] of Object.entries(KINDS)) {
      const b = button('talk-kind', () => { kind = kind === k ? '' : k; mark(); draft(); if (mouse.matches) text.focus(); }, icon(svg), name);
      b.dataset.kind = k; pick.append(b);
    }
    const mark = () => { pick.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === kind))); hint(kind ? KINDS[kind][2] : 'Write your message'); };
    const more = el('a', '', 'Privacy policy'); more.href = T.ROOT + 'privacy.html#chat'; // Not #talk: that opens the chat, on every page.
    more.addEventListener('click', () => { if (phone.matches) close(); }); // On a phone it would cover the page it goes to.
    const safe = el('div', 'talk-safe', icon(ICON.lock), el('p', '', 'Anonymous, even when you are signed in. Please don’t write your real name, PIN, phone number or address. ', more));
    body.append(hi, el('p', 'talk-q', 'What is it about?'), pick, safe);
    text.disabled = send.disabled = false;
    if (info.closed) shutUp(); else say(missed.new);
    mark(); form.classList.toggle('off', !!info.closed); notice = '';
  }
  const shutUp = () => { say('You can’t send messages here any more.'); text.disabled = send.disabled = true; };

  /* ----- The list ----- */
  function goList() {
    cur = ''; chat = null;
    if (!chats.length) { goNew(); focus(); return; }
    page('list'); paintList(); focus(); refresh();
  }
  function paintList() {
    body.textContent = '';
    const lost = Object.keys(missed);
    if (notice || lost.length) body.append(el('p', 'talk-note', notice || (lost[0] === 'new' ? 'Your new message was not sent. Tap New message to try again.' : 'A message was not sent. Open the chat to try again.')));
    if (!info.closed) body.append(button('talk-plus', () => { goNew(); focus(); }, icon(ICON.plus), 'New message'));
    const ul = el('ul', 'talk-list');
    chats.forEach((c) => {
      const k = KINDS[c.kind] || KINDS.other, one = c.n > 0;
      const row = button('talk-row' + (one ? ' new' : ''), () => goChat(c.id), icon(k[1]),
        el('span', 'talk-rt', el('b', '', c.first), el('span', '', (c.mine ? 'You: ' : 'Jurtu: ') + c.newest)),
        el('span', 'talk-rs', el('time', '', when(c.last)), one ? el('b', 'talk-n', String(c.n)) : c.done ? el('em', '', 'Solved') : null));
      if (one) row.setAttribute('aria-label', (c.n === 1 ? '1 new answer' : c.n + ' new answers') + ': ' + c.first);
      ul.append(el('li', '', row));
    });
    body.append(ul, el('p', 'talk-fine', 'A chat is deleted 180 days after its last message, spam sooner. You can delete it yourself at any time.'));
  }

  /* ----- One chat ----- */
  async function goChat(id) {
    const c = chats.find((x) => x.id === id);
    cur = id; chat = { id, kind: c ? c.kind : 'other', done: !!(c && c.done), msgs: null }; fill();
    page('chat'); body.append(el('p', 'talk-wait', 'Loading…')); hint('Write a message');
    text.disabled = send.disabled = !!info.closed; notice = ''; say(missed[id]); focus();
    lively = Date.now(); await refresh();
  }
  let drawn = '';
  function paintChat(jump) {
    const now = JSON.stringify([chat, info.told, info.push, info.closed, Math.floor(Date.now() / 60e3)]);
    if (now === drawn && !jump && body.querySelector('.talk-log')) return;
    drawn = now;
    const low = jump || body.scrollHeight - body.scrollTop - body.clientHeight < 90; // Reading older messages: stay there.
    const old = body.querySelector('.talk-log'), log = old || el('div', 'talk-log');
    if (!old) { log.setAttribute('role', 'log'); body.textContent = ''; body.append(log); }
    const had = log.childElementCount;
    title.textContent = (KINDS[chat.kind] || KINDS.other)[0]; if (info.as) sub.textContent = 'You are ' + info.as;
    const list = chat.msgs || [];
    const from = String(list.length && list[0].at);
    if (had > list.length || log.dataset.from !== from) log.textContent = '';
    log.dataset.from = from;
    list.forEach((m, i) => {
      const next = list[i + 1], last = !next || next.me !== m.me || next.at - m.at > 10 * 60e3;
      let b = log.children[i];
      if (!b) { b = bubble(m.me, el('span', 'talk-who', m.me ? 'You said:' : 'Jurtu said:'), words(m), el('time', '')); log.append(b); }
      b.classList.toggle('last', last); b.querySelector('time').textContent = last ? when(m.at) : '';
    });
    body.querySelectorAll('.talk-after').forEach((x) => x.remove());
    const end = el('div', 'talk-after'), newest = list[list.length - 1];
    if (chat.done) end.append(el('p', 'talk-solved', el('b', '', 'Solved'), 'Something still wrong? Just write again.'));
    else if (newest && newest.me && !info.closed) end.append(el('p', 'talk-fine', 'Sent. The answer comes here.'));
    if (!info.closed && list.length) end.append(bellRow());
    body.append(end);
    if (info.closed) shutUp();
    if (low) body.scrollTop = body.scrollHeight;
  }

  /* ----- Notifications ----- */
  const canPush = () => !!(info.push && window.Notification && navigator.serviceWorker && window.PushManager);
  const worker = async () => { await navigator.serviceWorker.register(T.ROOT + 'sw.js'); return navigator.serviceWorker.ready; };
  function bellRow() {
    const row = el('div', 'talk-bell', icon(ICON.bell));
    if (!canPush() || Notification.permission === 'denied') { row.append(el('p', '', 'When there is an answer, you see a red dot on the chat button.')); return row; }
    const on = info.told && Notification.permission === 'granted';
    row.append(el('p', '', on ? 'You get a notification when Jurtu answers.' : 'Get a notification when Jurtu answers?'));
    row.append(button('talk-bb', (e) => (on ? bellOff : bellOn)(e.currentTarget), on ? 'Turn off' : 'Turn on'));
    return row;
  }
  async function bellOn(b) {
    b.disabled = true; say('');
    try {
      if (await Notification.requestPermission() !== 'granted') { paintAfter(); return; }
      const reg = await worker(), code = info.push.replace(/-/g, '+').replace(/_/g, '/');
      const opts = { userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(code), (c) => c.charCodeAt(0)) };
      // An address made with another key (the server's database was started again) has to go first.
      let s; try { s = await reg.pushManager.subscribe(opts); } catch (e) { const was = await reg.pushManager.getSubscription(); if (!was) throw e; await was.unsubscribe(); s = await reg.pushManager.subscribe(opts); }
      const k = key, r = await T.ask(k, 'push', { url: s.endpoint });
      if (k !== key) return; // "Switch player" was pressed in the meantime.
      if (!r.ok) { say(r.error); paintAfter(); return; }
      info.told = true;
    } catch (e) { say('Notifications don’t work in this browser. You see a red dot when there is an answer.'); }
    paintAfter();
  }
  async function bellOff(b) {
    b.disabled = true;
    const k = key, r = await T.ask(k, 'push', { url: null });
    if (k !== key) return;
    if (r.ok) { info.told = false; try { const s = await (await worker()).pushManager.getSubscription(); if (s) await s.unsubscribe(); } catch (e) {} } else say(r.error);
    paintAfter();
  }
  const paintAfter = () => { if (view === 'chat' && chat && chat.msgs) { drawn = ''; paintChat(); } };

  /* ----- Delete ----- */
  function askDelete() {
    const was = win.querySelector('.talk-sure'); if (was) { was.remove(); bin.focus(); return; }
    const id = cur, k = key, bar = el('div', 'talk-sure', el('p', '', 'Delete this chat? It is gone for good, for Jurtu too.'));
    const yes = button('talk-del', async () => {
      yes.disabled = true;
      const r = await T.ask(k, 'delete', { talk: id });
      if (k !== key) return;
      if (!r.ok && !r.gone) { yes.disabled = false; say(r.error); return; }
      bar.remove(); drop(id, '', r.any === 0);
      if (!chats.length && r.any && view === 'new') { const l = await list(); if (l && l.ok && view === 'new' && !text.value) goList(); } // Another tab started one more.
    }, 'Delete');
    bar.append(yes, button('talk-keep', () => { bar.remove(); bin.focus(); }, 'Keep'));
    body.before(bar); yes.focus();
  }
  // What was being written in a chat that is gone becomes a new message.
  function moveOut(id, why) {
    const d = book[id], was = book.new; store(id); delete missed[id];
    store('new', { text: ((was ? was.text + '\n\n' : '') + d.text).slice(0, MOST), kind: was ? was.kind : '' }); missed.new = why;
  }
  // A chat that is not there any more. why: what to tell the player when it was not their own doing; then what they were writing
  // in it becomes a new message. last: the server has no chat left with this key. Then the key goes too, so a next message can't
  // be tied to the old ones. Never do that just because a list is empty: another tab may be sending the first message.
  function drop(id, why, last) {
    const here = cur === id, lost = !!why && !!book[id];
    chats = chats.filter((c) => c.id !== id); if (lost) moveOut(id, why); else { store(id); delete missed[id]; }
    if (last && !info.closed) { const s = T.load(); if (s && s.key === key) T.save(null); key = ''; info = {}; T.paint(); } else keep();
    if (!here) { if (view === 'list') paintList(); else if (view === 'wait') begin(); return; } // 'wait': closed and opened again in the meantime.
    if (lost) { goNew(); focus(); return; }
    notice = why || ''; goList();
    if (why && view === 'new') say(why);
  }

  /* ---------- Asking the server ---------- */
  async function list() {
    const mine = ++run, k = key, r = await T.ask(k, 'list');
    if (mine !== run || k !== key) return null;
    if (!r.ok) return r;
    ahead = Date.now() - r.now; chats = r.talks; info = { as: r.as, told: r.told, push: r.push, closed: r.closed };
    // A first message that arrived although no answer came: it is a chat now.
    if (!busy && book.new && book.new.mid && chats.some((c) => c.mid === book.new.mid)) { store('new'); delete missed.new; }
    if (!busy) for (const at of Object.keys(book)) if (at !== 'new' && at !== cur && !chats.some((c) => c.id === at)) moveOut(at, 'That chat is not there any more. You can send this as a new message.');
    keep();
    return r;
  }
  async function refresh() {
    if (!isOpen || document.hidden || !key || busy) return;
    if (view === 'list') { const r = await list(); if (r && r.ok && view === 'list') { if (chats.length) paintList(); else goList(); } return; }
    if (view !== 'chat') return;
    // turn: an answer that is overtaken by a newer question, or by a message that was sent, is old news.
    const id = cur, k = key, turn = ++asked, r = await T.ask(k, 'read', { talk: id });
    if (!isOpen || turn !== asked || cur !== id || k !== key || view !== 'chat' || busy) return;
    if (r.gone) { drop(id, 'That chat is not there any more.'); return; }
    if (!r.ok) { if (!chat.msgs) { body.textContent = ''; body.append(again(r.error, () => goChat(id))); } return; }
    got(r);
  }
  // The Send button lost the focus while it was off.
  const refocus = () => { if (!isOpen) return; if (mouse.matches) text.focus({ preventScroll: true }); else if (!win.contains(document.activeElement)) win.focus({ preventScroll: true }); };
  const again = (msg, act) => el('div', 'talk-again', el('p', '', msg), button('talk-bb', act, 'Try again'));
  function got(r, jump) {
    ahead = Date.now() - r.now;
    const first = !chat.msgs, was = first ? 0 : chat.msgs.length, m = r.talk.msgs, last = m[m.length - 1];
    chat = r.talk; if (m.length !== was) lively = Date.now();
    const d = book[chat.id];
    if (d && d.mid && d.mid === chat.mid) { store(chat.id); delete missed[chat.id]; tried = null; text.value = ''; grow(); say(''); } // It arrived although no answer came.
    let c = chats.find((x) => x.id === chat.id);
    if (!c) { c = { id: chat.id }; chats.unshift(c); }
    const looking = isOpen && !document.hidden;
    Object.assign(c, { kind: chat.kind, done: chat.done, last: last.at, mine: last.me, first: m[0].text, newest: last.text, n: looking ? 0 : chat.n });
    chats.sort((a, b) => b.last - a.last); keep(); back.hidden = false;
    paintChat(first || jump);
    // Only now is an answer read: it is on the screen.
    if (looking && chat.n) T.ask(key, 'read', { talk: chat.id, seen: true });
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const said = text.value.trim();
    if (busy || text.disabled) return;
    if (!said) { text.focus(); return; }
    const isNew = !cur, id = cur, where = spot(), on = view;
    if (!key) key = T.makeKey();
    const k = key;
    if (!tried || tried.text !== said || tried.where !== where || tried.key !== k) {
      const d = book[where]; // The same text as before a page change, when no answer came: then it has its id already.
      tried = { text: said, where, key: k, mid: d && d.mid && d.text.trim() === said ? d.mid : mid() };
    }
    store(where, { text: text.value, kind, mid: tried.mid }); delete missed[where];
    if (isNew) T.note(k, { any: chats.length + 1 }); // Even if no answer comes, the message can have arrived: so it is asked about.
    busy = true; sending = where; asked++; say(''); send.disabled = true; text.readOnly = true;
    const [r] = await Promise.all([T.ask(k, 'send', Object.assign({ text: said, mid: tried.mid }, isNew ? { kind: kind || 'other' } : { talk: id })), plane.fold()]);
    busy = false; sending = ''; send.disabled = false; text.readOnly = false;
    if (k !== key) { plane.set('ready'); return; } // Another player took over while it was on its way.
    const here = cur === id && view === on; // false: the player went to another page of the window in the meantime.
    if (!here && view === 'chat' && chat && !chat.msgs) refresh(); // Another chat was opened, and had to wait for this one.
    if (!r.ok) {
      plane.set(here && !r.gone && !r.closed ? 'error' : 'ready');
      if (r.gone) { drop(id, 'That chat is not there any more. You can send this as a new message.'); return; }
      if (r.closed) { info.closed = true; if (view === 'chat' || view === 'new') shutUp(); return; }
      missed[where] = r.error;
      if (here) { say(r.error); refocus(); } else if (view === 'list') paintList();
      return;
    }
    tried = null; store(where);
    if (!here) { plane.set('ready'); if (view !== 'wait') list().then(() => { if (view === 'list') paintList(); }); return; } // 'wait': the list is on its way already.
    text.value = ''; grow();
    if (isOpen) plane.fly(); else plane.set('ready');
    if (isNew) { cur = r.talk.id; chat = { id: cur, kind: r.talk.kind, done: false, msgs: null }; page('chat', true); hint('Write a message'); }
    drawn = ''; got(r, true);
    refocus();
    if (isNew) { const l = await list(); if (l && l.ok) { sub.textContent = 'You are ' + info.as; back.hidden = false; paintAfter(); body.scrollTop = body.scrollHeight; } }
  });
  text.addEventListener('input', () => { grow(); draft(); delete missed[spot()]; if (!text.disabled) say(''); if (!busy) plane.typed(); });
  form.addEventListener('click', (e) => { if (e.target === form && !text.disabled) text.focus(); }); // Beside the button: still the box to write in.
  // 229: in Safari, the Enter that only finishes a Japanese, Chinese or Korean word.
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && mouse.matches) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : send.click(); } });

  /* ---------- Open and close ---------- */
  const focus = () => { if (!isOpen) return; if (mouse.matches && !foot.hidden && !text.disabled) text.focus({ preventScroll: true }); else win.focus({ preventScroll: true }); };
  function wait() { page('wait'); body.append(el('p', 'talk-wait', 'Loading…')); }
  async function begin() {
    const s = T.load();
    key = s ? s.key : ''; chats = []; info = {}; chat = null; cur = ''; tried = null; text.disabled = send.disabled = false; drawn = '';
    if (!s || !s.any) { goNew(); focus(); if (!s) return; }
    else wait();
    const r = await list();
    if (!r) return;
    if (!r.ok) { if (view === 'wait') { body.textContent = ''; body.append(again(r.error, begin)); } return; }
    if (!chats.length) { if (view === 'wait' || info.closed) { goNew(); focus(); } return; }
    if (view === 'new' && (text.value || busy)) { back.hidden = false; return; }
    // Straight to the chat with an answer in it, or to what was being written, or to the only chat there is.
    const unread = chats.filter((c) => c.n);
    if (!unread.length && book.new) { goNew(); focus(); return; }
    const to = unread.length ? (unread.length === 1 ? unread[0] : null) : chats.find((c) => book[c.id]) || (chats.length === 1 ? chats[0] : null);
    if (to) goChat(to.id); else goList();
  }
  // On a phone the window covers the page, so it looks like a page of its own and the Back button closes it. For that it gets a
  // step in the browser's history. js/arcade.js and js/sidebar.js ask T.box.back() first if a Back was only about that step.
  let step = false, own = 0, seen = null, ours = false;
  function stepBack(e) {
    if (e === seen) return ours;
    seen = e; ours = true;
    if (own) own--; else if (step && !(history.state && history.state.talk)) { step = false; close(); } else ours = false;
    return ours;
  }
  window.addEventListener('popstate', stepBack);
  function open() {
    if (isOpen || T.playing()) return;
    isOpen = true; from = document.activeElement;
    if (phone.matches) { try { history.pushState(Object.assign({}, history.state, { talk: 1 }), ''); step = true; } catch (e) {} }
    win.hidden = false; dim.hidden = false; T.opened(true); size();
    begin(); tick();
  }
  function close() {
    if (!isOpen) return;
    isOpen = false; run++; notice = ''; clearTimeout(timer);
    if (step) { step = false; if (history.state && history.state.talk) { own++; try { history.back(); } catch (e) { own--; } } }
    const inside = win.contains(document.activeElement) || document.activeElement === document.body;
    const bar = win.querySelector('.talk-sure'); if (bar) bar.remove();
    win.hidden = true; dim.hidden = true; T.opened(false);
    if (inside) { const b = T.button(), to = from && from !== document.body && from.isConnected && from.getClientRects().length ? from : b; if (to && !T.playing()) { to.focus({ preventScroll: true }); if (b && document.activeElement !== to) b.focus({ preventScroll: true }); } } // The link in a menu that is closed by now can't take it.
  }
  // Asks for new answers while the window is open and looked at.
  function tick() {
    clearTimeout(timer);
    if (!isOpen) return;
    timer = setTimeout(async () => { try { await refresh(); } finally { tick(); } }, view === 'chat' && Date.now() - lively < 3 * 60e3 ? 8000 : 30000);
  }
  document.addEventListener('visibilitychange', () => { if (isOpen && !document.hidden) { refresh(); tick(); } });
  // Keys pressed in the window belong to it: the page's own keys (Esc, the search box) stay quiet.
  win.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      const bar = win.querySelector('.talk-sure');
      if (bar) { bar.remove(); bin.focus(); } else close();
      return;
    }
    if (e.key !== 'Tab' || !phone.matches) return;
    // On a phone it covers the page, so Tab goes round inside it.
    const all = [...win.querySelectorAll('button, textarea, a[href]')].filter((x) => !x.disabled && x.getClientRects().length), a = all[0], z = all[all.length - 1];
    if (e.shiftKey && (document.activeElement === a || document.activeElement === win)) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  });
  document.addEventListener('keydown', (e) => { if (isOpen && e.key === 'Escape' && !e.defaultPrevented && (document.activeElement === document.body || document.activeElement === T.button())) close(); });

  // Phones: when the keyboard comes up, the window takes just the part of the screen that is left, so the box to write in
  // is never behind the keyboard.
  const vv = window.visualViewport;
  function size() {
    win.setAttribute('aria-modal', String(phone.matches));
    if (!isOpen || !vv || !phone.matches) { win.style.removeProperty('--talk-h'); win.style.removeProperty('--talk-y'); return; }
    const low = body.scrollHeight - body.scrollTop - body.clientHeight < 90;
    win.style.setProperty('--talk-h', Math.round(vv.height) + 'px'); win.style.setProperty('--talk-y', Math.round(vv.offsetTop) + 'px');
    win.classList.toggle('typing', vv.height < window.innerHeight * .8 || vv.height < 520);
    if (low && view === 'chat') body.scrollTop = body.scrollHeight;
  }
  if (vv) { vv.addEventListener('resize', size); vv.addEventListener('scroll', size); }
  if (phone.addEventListener) phone.addEventListener('change', size);

  T.box = {
    open, close, back: stepBack,
    // js/talk.js heard of an answer: show it at once.
    async news(n) { if (!isOpen || busy || view === 'wait' || n <= total()) return; await refresh(); if (isOpen && !busy && n > total()) await list(); },
    // Another tab changed what is on this device, or (other) another player is here now: "Switch player".
    own(other) {
      const s = T.load(), k = s ? s.key : '';
      if (k === key && !other) return;
      if (key || other) { book = {}; missed = {}; tried = null; notice = ''; try { sessionStorage.removeItem(DRAFT); } catch (e) {} } // Nobody may read what somebody else was writing.
      if (isOpen) { text.value = ''; begin(); } else { key = ''; chats = []; info = {}; text.value = ''; }
    },
  };
})();
