/* Útlendingaleikurinn rooms: jurtu.com's live quiz (utlendingaleikurinn/game.js), played by up to 8 friends at once.
   It lives in the same Worker as the Apex GP race rooms (worker.js sends /api/race/quiz/<CODE> here), so it needs no
   setup of its own: Cloudflare builds it from GitHub together with the race rooms.

   How a game goes:
   - One player makes a room and gets a 4-letter code. Friends type the code and land in the lobby.
   - In the lobby everyone votes for a topic, and the host (the first player) sets how many questions and how many
     seconds each. The host presses Start: the host's phone picks the questions for the winning topic and sends them.
   - Each question is open ("Name a country that ends in -ia"). Phones check the typed answer against the question's
     list (in utlendingaleikurinn/questions.js) and send only a valid answer's key and how rare it is (tier 1-4).
   - When everyone has answered, or the time is up, the room shows all answers. Rarer answers score more, and an answer
     nobody else in the room gave gets a bonus. After the last question comes the podium, then back to the lobby.
   - Nothing is saved anywhere: there is no leaderboard. When the last player leaves, the room is wiped.
   Scores are kept by name, so a player whose phone drops out can join again with the same name and keep their points.

   Address: wss://pocketarcade.net/api/race/quiz/<CODE>?name=<NAME>[&make=1]   (make=1 makes the room)
   Messages from a player (JSON text):
     {t:'vote', topic}         my topic vote (lobby)
     {t:'set', n, secs}        the host sets the number of questions (5, 7, 10) and seconds (20, 30, 45) (lobby)
     {t:'start', topic, qs}    the host starts: the topic and the question ids, n of them (lobby)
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

const MAX = 8; // Players in a room.
const TOPICS = ['mix', 'geo', 'animals', 'sport', 'food', 'screen', 'music', 'iceland'];
const COUNTS = [5, 7, 10];
const SECONDS = [20, 30, 45];
const TIER_PTS = [0, 10, 25, 50, 100]; // Tier 1 = the answer everyone thinks of ... tier 4 = the rarest.
const ONLY = 25; // Bonus for an answer nobody else in the room gave (when at least 2 players answered).
const GRACE = 1500; // Extra time for slow phone lines after the clock hits 0.
const REVEAL = 9000; // How long the answers stay up before the next question.
const FLOOD = 20; // Messages one player may send in a second.

// Names that are refused: the same lists as the race rooms in worker.js (copied, so this file stands on its own).
const LONG = ['FUCK', 'SHIT', 'CUNT', 'BITCH', 'DICK', 'COCK', 'PUSSY', 'WHORE', 'SLUT', 'FAG', 'NIGG', 'NIGA', 'RETARD',
  'PENIS', 'VAGINA', 'BOOB', 'PORN', 'NAZI', 'HITLER', 'KKK', 'WANK', 'TWAT', 'BASTARD', 'ASSHOLE', 'DILDO',
  'KUNTA', 'TYPPI', 'HORA', 'HELVIT', 'DJOFULL', 'FOKK'];
const SHORT = ['ASS', 'TIT', 'TITS', 'SEX', 'CUM', 'FAP', 'GAY', 'HOMO', 'PISS', 'POO', 'POOP', 'JEW', 'KYS', 'FU', 'STFU', 'WTF', 'RAPE'];
function rude(name) {
  const flat = name.replace(/[ _-]/g, '').replace(/0/g, 'O').replace(/1/g, 'I').replace(/3/g, 'E').replace(/4/g, 'A').replace(/5/g, 'S').replace(/7/g, 'T').replace(/8/g, 'B');
  return SHORT.includes(flat) || LONG.some((w) => flat.includes(w));
}
const cleanName = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12);
const ID = /^[a-z0-9-]{1,24}$/; // A question id or an answer key.

export class QuizRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.room = null;
    this.flood = new Map();
    ctx.blockConcurrencyWhile(async () => { this.room = (await ctx.storage.get('room')) || null; });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  sockets(except) { return this.ctx.getWebSockets().filter((w) => w !== except && w.deserializeAttachment()); }
  players(except) { return this.sockets(except).map((w) => w.deserializeAttachment()).sort((a, b) => a.slot - b.slot); }
  save() { this.ctx.storage.put('room', this.room); }
  send(ws, msg) { try { ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg)); } catch (e) { /* That line just closed. */ } }
  all(msg, except) { const text = JSON.stringify(msg); for (const w of this.sockets(except)) this.send(w, text); }
  // The players taking part in the game that is on (by name).
  playing(except) { const r = this.room; return this.players(except).filter((p) => r.scores[p.name] !== undefined); }
  roomMsg(except) {
    const r = this.room, players = this.players(except);
    const votes = {};
    for (const p of players) if (r.votes[p.name]) votes[p.name] = r.votes[p.name];
    return {
      t: 'room', code: r.code, host: r.host, phase: r.phase, n: r.n, secs: r.secs, votes, topic: r.topic, i: r.i,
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
    const others = this.players();
    const refuse = (msg) => {
      server.accept();
      server.send(JSON.stringify({ t: 'error', msg }));
      server.close(4000, 'refused');
      return new Response(null, { status: 101, webSocket: client });
    };
    if (make && others.length) return refuse('taken');
    if (!make && !others.length) return refuse('No room with that code. Check the letters.');
    if (others.length >= MAX) return refuse('That room is full (' + MAX + ' players).');
    if (make || !this.room) {
      this.room = { code, host: 0, next: 1, phase: 'lobby', n: 7, secs: 30, votes: {}, topic: '', qs: [], i: -1, ends: 0, answers: {}, scores: {}, best: null };
      await this.ctx.storage.deleteAlarm();
    }
    const r = this.room;
    const used = new Set(others.map((p) => p.slot));
    let slot = 0; while (used.has(slot)) slot++;
    let name = cleanName(url.searchParams.get('name'));
    if (!name || rude(name)) name = 'PLAYER ' + (slot + 1);
    const names = new Set(others.map((p) => p.name));
    if (names.has(name)) { let k = 2; while (names.has(name.slice(0, 10) + ' ' + k)) k++; name = name.slice(0, 10) + ' ' + k; }
    const me = { id: r.next++, name, slot };
    if (!r.host || !others.some((p) => p.id === r.host)) r.host = me.id;
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(me);
    this.save();
    this.send(server, { t: 'hi', you: me.id, name });
    this.all(this.roomMsg());
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, msg) {
    const me = ws.deserializeAttachment(), r = this.room;
    if (!me || !r || typeof msg !== 'string' || msg.length > 1000) return;
    const sec = Math.floor(Date.now() / 1000), f = this.flood.get(me.id);
    if (!f || f.sec !== sec) this.flood.set(me.id, { sec, n: 1 });
    else if (++f.n > FLOOD) { try { ws.close(4001, 'too fast'); } catch (e) {} return; }
    let m; try { m = JSON.parse(msg); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    const host = me.id === r.host;

    if (m.t === 'vote' && r.phase === 'lobby' && TOPICS.includes(m.topic)) {
      r.votes[me.name] = m.topic; this.save(); this.all(this.roomMsg());
    } else if (m.t === 'set' && host && r.phase === 'lobby') {
      if (COUNTS.includes(m.n)) r.n = m.n;
      if (SECONDS.includes(m.secs)) r.secs = m.secs;
      this.save(); this.all(this.roomMsg());
    } else if (m.t === 'start' && host && r.phase === 'lobby') {
      if (!TOPICS.includes(m.topic) || !Array.isArray(m.qs) || m.qs.length !== r.n || !m.qs.every((q) => typeof q === 'string' && ID.test(q))) return;
      r.topic = m.topic; r.qs = m.qs; r.scores = {}; r.best = null;
      for (const p of this.players()) r.scores[p.name] = 0;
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
    if (!rest.length) { this.room = null; await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); return; }
    if (r.host === me.id) r.host = rest[0].id;
    if (r.phase === 'lobby') delete r.votes[me.name];
    this.save();
    this.all(this.roomMsg(ws), ws);
    await this.checkAll(ws);
  }
}
