/* Útlendingaleikurinn rooms: jurtu.com's live quiz (utlendingaleikurinn/game.js), played by up to 8 friends at once.
   It lives in the same Worker as the Apex GP race rooms (worker.js sends /api/race/quiz/<CODE> here), so it needs no
   setup of its own: Cloudflare builds it from GitHub together with the race rooms.

   How a game goes:
   - One player makes a room and gets a 4-letter code. Friends type the code and land in the lobby.
   - In the lobby the host (the first player) sets how many questions and how many seconds each, and presses Start:
     the host's phone picks the questions at random from all of them and sends them. There is no topic to choose.
   - Each question is open ("Name a country that ends in -ia"). Phones check the typed answer against the question's
     list (in utlendingaleikurinn/questions.js) and send only a valid answer's key and how rare it is (tier 1-4).
   - When everyone has answered, or the time is up, the room shows all answers. Rarer answers score more, and an answer
     nobody else in the room gave gets a bonus. After the last question comes the podium, then back to the lobby.
   - Nothing is saved anywhere: there is no leaderboard. When the last player leaves, the room waits 3 minutes for
     someone to come back (a phone often drops the line while its player sends the code to a friend). Then it is wiped.
   Scores are kept by name, so a player whose phone drops out can join again with the same name and keep their points.
   The phone sends a random key of its own too: with the same name and key it takes its old place, also when the room
   hasn't noticed yet that the old line is dead. Somebody else who types that name in the middle of a game becomes "OLI 2".

   Address: wss://pocketarcade.net/api/race/quiz/<CODE>?name=<NAME>[&key=<KEY>][&make=1]
            (make=1 makes the room; pages from before the key don't send one)
   Messages from a player (JSON text):
     {t:'set', n, secs}        the host sets the number of questions (5, 7, 10) and seconds (20, 30, 45) (lobby)
     {t:'start', qs}           the host starts: the question ids, n of them (lobby)
     {t:'ans', i, a, tier}     my answer to question i: its key and tier (1-4). a: '' means I give up on this one.
     {t:'next'}                the host skips the wait after an answer reveal
     {t:'again'}               the host goes back to the lobby after the podium
     ping                      keeps the line open (answered "pong" without waking the room)
   Messages to a player:
     {t:'hi', you, name}       your player number and name (a number is added if the name is taken)
     {t:'room', ...}           everything about the room (see roomMsg below)
     {t:'q', i, id, secs, left}            question i starts; left = milliseconds to answer
     {t:'got', who: [names]}               who has answered so far
     {t:'reveal', i, id, res: {name: {a, tier, pts, only}}, scores, last}
     {t:'end', scores, best: {name, a, id, pts}}   the game is over (podium)
     {t:'error', msg}          then the line closes (msg 'taken' means: that code is in use, pick another) */
import { DurableObject } from 'cloudflare:workers';
import { Flood } from './flood.js';

const MAX = 8; // Players in a room.
const COUNTS = [5, 7, 10];
const SECONDS = [20, 30, 45];
const TIER_PTS = [0, 10, 25, 50, 100]; // Tier 1 = the answer everyone thinks of ... tier 4 = the rarest.
const ONLY = 25; // Bonus for an answer nobody else in the room gave (when at least 2 players answered).
const GRACE = 1500; // Extra time for slow phone lines after the clock hits 0.
const REVEAL = 11000; // How long the answers stay up before the next question (the sinking takes up to ~6 s).
const EMPTY = 180000; // How long a room without players is kept.
const FLOOD_JAR = 60; // Messages one player may send at once. A script that goes on is cut off (flood.js).

// Names that are refused: the same lists as the race rooms in worker.js (copied, so this file stands on its own).
const LONG = ['FUCK', 'FVCK', 'SHIT', 'CUNT', 'BITCH', 'DICK', 'COCK', 'PUSSY', 'WHORE', 'SLUT', 'RETARD',
  'PENIS', 'VAGINA', 'BOOB', 'PORN', 'CUMSHOT', 'BLOWJOB', 'JIZZ', 'PEDOPHIL', 'HITLER', 'SIEGHEIL', 'KKK', 'WANK', 'TWAT', 'BASTARD', 'ASSHOLE', 'DILDO',
  'KUNTA', 'TYPP', 'HELVIT', 'DJOFUL', 'ANDSKOT', 'FOKK', 'RASSGAT', 'DRUSL', 'NAUDG', 'HOMMATITT'];
const MEET = ['NIGG', 'NIGA', 'FAG', 'NAZI', 'PHUCK', 'HENTAI']; // Not looked for where two words meet: ARNI GAUTI, BJARNI GG, OLAF AGUST, ANNA ZIMSEN and CHEN TAI are fine names.
const SHORT = ['ASS', 'TIT', 'TITS', 'SEX', 'CUM', 'FAP', 'GAY', 'HOMO', 'PISS', 'POO', 'POOP', 'JEW', 'KYS', 'FU', 'STFU', 'WTF', 'RAPE',
  'KUNT', 'PEDO', 'NEGRO', 'HOMMI', 'IABB']; // IABB is 1488, read as letters.
function rude(name) {
  const plain = name.replace(/0/g, 'O').replace(/1/g, 'I').replace(/3/g, 'E').replace(/4/g, 'A').replace(/5/g, 'S').replace(/7/g, 'T').replace(/8/g, 'B');
  const flat = plain.replace(/[ _-]/g, '');
  // The same, but two real words (3 letters or more, or a GG at the end) stay apart. N I G G A is still one word.
  const apart = plain.split(/[ _-]+/).reduce((a, w) => a + (a.split(' ').pop().length > 2 && (w.length > 2 || w === 'GG') ? ' ' : '') + w, '');
  // HORA is not in LONG, because Thora, Thorarinn and Horatio are real names. A 6 or 9 can stand for a G, but only in these
  // two words: in every word it would hit names like ALFA99.
  return SHORT.includes(flat) || /(?<!T)HORA(?!TI)/.test(flat) || /NIGG[AEU]|FAGGOT/.test(flat.replace(/[69]/g, 'G')) || LONG.some((w) => flat.includes(w)) || MEET.some((w) => apart.includes(w));
}
// Iceland's letters and accents become plain letters, as on the page itself: ÞÓRA is THORA.
const cleanName = (v) => String(v || '').toUpperCase().replace(/Þ/g, 'TH').replace(/Ð/g, 'D').replace(/Æ/g, 'AE').replace(/[ÖØ]/g, 'O').replace(/Ł/g, 'L').replace(/Đ/g, 'D').replace(/Œ/g, 'OE')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12).trim();
const ID = /^[a-z0-9-]{1,24}$/; // A question id or an answer key.

export class QuizRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.room = null;
    this.flood = new Flood(FLOOD_JAR, FLOOD_JAR);
    ctx.blockConcurrencyWhile(async () => { this.room = (await ctx.storage.get('room')) || null; });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  sockets(except) { return this.ctx.getWebSockets().filter((w) => w !== except && w.deserializeAttachment()); }
  players(except) { return this.sockets(except).map((w) => w.deserializeAttachment()).sort((a, b) => a.slot - b.slot); }
  save() { this.room.at = Date.now(); this.ctx.storage.put('room', this.room); } // at: when something last happened here.
  send(ws, msg) { try { ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg)); } catch (e) { /* That line just closed. */ } }
  all(msg, except) { const text = JSON.stringify(msg); for (const w of this.sockets(except)) this.send(w, text); }
  // The players taking part in the game that is on (by name).
  playing(except) { const r = this.room; return this.players(except).filter((p) => r.scores[p.name] !== undefined); }
  roomMsg(except) {
    const r = this.room, players = this.players(except);
    return {
      t: 'room', code: r.code, host: r.host, phase: r.phase, n: r.n, secs: r.secs, i: r.i,
      qs: r.phase === 'lobby' ? [] : r.qs, players: players.map((p) => ({ id: p.id, name: p.name, slot: p.slot })),
      scores: r.scores, got: Object.keys(r.answers || {}), left: r.phase === 'q' ? Math.max(0, r.ends - Date.now()) : 0,
    };
  }

  async fetch(request) {
    const url = new URL(request.url);
    const code = url.pathname.slice(-4).toUpperCase();
    const make = url.searchParams.get('make') === '1';
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const asked = cleanName(url.searchParams.get('name')), key = String(url.searchParams.get('key') || '').slice(0, 40);
    let old = null; // The place this same phone still has in the room, on a line that is dead or about to be closed.
    if (key && !make) for (const w of this.sockets()) {
      const p = w.deserializeAttachment();
      if (p.key !== key || p.asked !== asked) continue;
      old = p;
      w.serializeAttachment(null);
      try { w.close(4002, 'joined again'); } catch (e) { /* Already closed. */ }
    }
    const others = this.players();
    // Empty for too long: the room is over. The alarm wipes it, but one left behind by a restart has no alarm.
    if (this.room && !old && !others.length && !(Date.now() - this.room.at < EMPTY)) { this.room = null; await this.ctx.storage.deleteAll(); }
    const refuse = (msg) => new Response(msg, { status: 409 }); // worker.js tells the player (this room can go back to sleep at once).
    if (make && this.room) return refuse('taken');
    if (!make && !this.room) return refuse('No room with that code. Check the letters.');
    if (others.length >= MAX) return refuse('That room is full (' + MAX + ' players).');
    if (make) {
      this.room = { code, host: 0, next: 1, phase: 'lobby', n: 7, secs: 30, qs: [], i: -1, ends: 0, answers: {}, scores: {}, best: null };
      await this.ctx.storage.deleteAlarm();
    } else if (!others.length && !old) { // The first one back in an empty room: the game goes on where it stopped.
      const w = this.room;
      if (w.phase === 'q') await this.ctx.storage.setAlarm(Math.max(w.ends + GRACE, Date.now() + 1000));
      else if (w.phase === 'reveal') await this.ctx.storage.setAlarm(Date.now() + 1000);
      else await this.ctx.storage.deleteAlarm();
    }
    const r = this.room;
    const used = new Set(others.map((p) => p.slot));
    let slot = 0; while (used.has(slot)) slot++;
    // Back after a dropped line: the name this phone had in the game that is on, also when it was given a number.
    const back = key && Object.keys(r.keys || {}).find((n) => r.keys[n] === asked + '|' + key && !others.some((p) => p.name === n));
    let name = old ? old.name : back || asked;
    if (!name || rude(name)) name = 'PLAYER ' + (slot + 1);
    // Somebody else can't take the name, and with it the points, of a player whose line dropped in the middle of a game.
    const names = new Set(others.map((p) => p.name).concat(r.phase === 'lobby' || back || old ? [] : Object.keys(r.keys || {}).filter((n) => n === name && r.keys[n] !== asked + '|' + key)));
    if (names.has(name)) { let k = 2; while (names.has(name.slice(0, 10) + ' ' + k)) k++; name = name.slice(0, 10) + ' ' + k; }
    const me = { id: r.next++, name, slot, asked, key };
    if (!r.host || !others.some((p) => p.id === r.host)) r.host = me.id;
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(me);
    this.save();
    this.send(server, { t: 'hi', you: me.id, name });
    this.all(this.roomMsg());
    if (r.phase === 'end') this.send(server, { t: 'end', scores: r.scores, best: r.best });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, msg) {
    const me = ws.deserializeAttachment(), r = this.room;
    if (!me || !r) return;
    if (this.flood.count(me.id) === 'cut') { try { ws.close(4001, 'too fast'); } catch (e) {} await this.left(ws); return; }
    if (typeof msg !== 'string' || msg.length > 1000) return;
    let m; try { m = JSON.parse(msg); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    const host = me.id === r.host;

    if (m.t === 'set' && host && r.phase === 'lobby') {
      if (COUNTS.includes(m.n)) r.n = m.n;
      if (SECONDS.includes(m.secs)) r.secs = m.secs;
      this.save(); this.all(this.roomMsg());
    } else if (m.t === 'start' && host && r.phase === 'lobby') {
      if (!Array.isArray(m.qs) || m.qs.length !== r.n || !m.qs.every((q) => typeof q === 'string' && ID.test(q))) return;
      r.qs = m.qs; r.scores = {}; r.best = null;
      r.keys = {};
      for (const p of this.players()) { r.scores[p.name] = 0; if (p.key) r.keys[p.name] = p.asked + '|' + p.key; }
      await this.ask(0);
    } else if (m.t === 'ans' && r.phase === 'q' && m.i === r.i && r.scores[me.name] !== undefined && !r.answers[me.name]) {
      const a = typeof m.a === 'string' && (m.a === '' || ID.test(m.a)) ? m.a : null;
      const tier = a ? Math.floor(Number(m.tier)) : 0;
      if (a === null || (a && !(tier >= 1 && tier <= 4))) return;
      r.answers[me.name] = { a, tier };
      this.save();
      this.all({ t: 'got', who: Object.keys(r.answers) });
      await this.checkAll();
    } else if (m.t === 'next' && host && r.phase === 'reveal') {
      await this.after();
    } else if (m.t === 'again' && host && r.phase === 'end') {
      r.phase = 'lobby'; r.i = -1; r.qs = []; r.answers = {};
      this.save(); this.all(this.roomMsg());
    }
  }

  // Question i starts for everyone.
  async ask(i) {
    const r = this.room;
    r.phase = 'q'; r.i = i; r.answers = {}; r.ends = Date.now() + r.secs * 1000;
    this.save();
    await this.ctx.storage.setAlarm(r.ends + GRACE);
    this.all(this.roomMsg()); // First the room (who plays this game), then the question.
    this.all({ t: 'q', i, id: r.qs[i], secs: r.secs, left: r.secs * 1000 });
  }
  // Everyone still in the game has answered: show the answers now.
  async checkAll(except) {
    const r = this.room;
    if (!r || r.phase !== 'q') return;
    const left = this.playing(except);
    if (left.length && left.every((p) => r.answers[p.name])) await this.reveal(except);
  }
  async reveal(except) {
    const r = this.room;
    const res = {}, count = {};
    const valid = Object.values(r.answers).filter((x) => x.a);
    for (const x of valid) count[x.a] = (count[x.a] || 0) + 1;
    for (const [name, x] of Object.entries(r.answers)) {
      const only = !!x.a && valid.length >= 2 && count[x.a] === 1;
      const pts = x.a ? TIER_PTS[x.tier] + (only ? ONLY : 0) : 0;
      res[name] = { a: x.a, tier: x.tier, pts, only };
      if (r.scores[name] !== undefined) r.scores[name] += pts;
      if (pts && (!r.best || pts > r.best.pts)) r.best = { name, a: x.a, id: r.qs[r.i], pts };
    }
    r.phase = 'reveal';
    this.save();
    await this.ctx.storage.setAlarm(Date.now() + REVEAL);
    this.all({ t: 'reveal', i: r.i, id: r.qs[r.i], res, scores: r.scores, last: r.i >= r.qs.length - 1 }, except);
    this.all(this.roomMsg(except), except);
  }
  // After a reveal: the next question, or the podium.
  async after() {
    const r = this.room;
    if (!this.playing().length) { r.phase = 'lobby'; r.i = -1; r.qs = []; r.answers = {}; this.save(); await this.ctx.storage.deleteAlarm(); this.all(this.roomMsg()); return; }
    if (r.i < r.qs.length - 1) return this.ask(r.i + 1);
    r.phase = 'end';
    this.save();
    await this.ctx.storage.deleteAlarm();
    this.all({ t: 'end', scores: r.scores, best: r.best });
    this.all(this.roomMsg());
  }
  async alarm() {
    const r = this.room;
    if (!r) return;
    if (!this.players().length) { // Nobody is here: wipe the room when it has been empty for long enough.
      const wait = r.at + EMPTY - Date.now();
      if (wait > 0) await this.ctx.storage.setAlarm(Date.now() + wait);
      else { this.room = null; await this.ctx.storage.deleteAll(); }
      return;
    }
    if (r.phase === 'q') await this.reveal();
    else if (r.phase === 'reveal') await this.after();
  }

  async webSocketClose(ws) {
    try { ws.close(1000, 'bye'); } catch (e) { /* Already closed. */ }
    await this.left(ws);
  }
  async webSocketError(ws) { await this.left(ws); }
  async left(ws) {
    const me = ws.deserializeAttachment(), r = this.room;
    if (!me || !r) return;
    ws.serializeAttachment(null);
    const rest = this.players(ws);
    if (!rest.length) { r.host = 0; this.save(); await this.ctx.storage.setAlarm(Date.now() + EMPTY); return; } // See alarm().
    if (r.host === me.id) r.host = rest[0].id;
    this.save();
    this.all(this.roomMsg(ws), ws);
    await this.checkAll(ws);
  }
}
