/* jurtu.com race rooms: lets friends race each other live in Apex GP (js/games/gp.js, "FRIENDS" on its menu).
   A small Cloudflare Worker of its own (not the leaderboard one). Cloudflare builds it from this folder on GitHub
   (see README.md here), so nothing is pasted by hand.

   How it works, in short:
   - One player makes a room and gets a 4-letter code (only consonants, so a code is never a word). Friends type the code.
   - Every room is a Cloudflare "Durable Object": one small program per code that all the players in that room talk to,
     over a WebSocket (a line that stays open both ways).
   - Each player's phone drives its own car and sends where it is about 10 times a second. The room passes that on to
     the others. Crashes are worked out on each phone for its own car (js/games/gp.js), so the room never has to.
   - The room keeps who is in it, who is the host (the first player; the next one if they leave), the track, and the
     finish times. When the last player leaves, the room waits 3 minutes for someone to come back (a phone often drops
     the line while its player sends the code to a friend). Then it is wiped.
   Address: wss://pocketarcade.net/api/race/<CODE>?name=<NAME>[&key=<made up by the phone>][&make=1&track=0]
            (make=1 makes the room, without it the player joins one). https://pocketarcade.net/api/race/ping says {"ok":true}.

   Messages from a player (text):
     [s, d, v, hr, steer, prog, laps, flags]  where my car is (only during a race; passed on to the others as {t:'s', id, c})
     ping                                      keeps the line open (answered "pong" without waking the room)
     {t:'track', i}                            the host picks the track (0-2)
     {t:'start'}                               the host starts the race
     {t:'host'}                                is the host still there? If not, I am the host now
     {t:'fin', time, best, pits}               I crossed the line (seconds since the lights went out)
   Messages to a player:
     {t:'hi', you}                             your player number
     {t:'room', code, host, track, laps, phase, players: [{ id, name, slot, racing }], results}
     {t:'start', race: { n, grid: [ids], out }, track, laps}   everyone in the room races; out = when the lights go out
     {t:'s', id, c: [...]}                     another car
     {t:'res', results: { id: { time, best, pits } }}           finish times so far
     {t:'end', results}                        the race is over (everyone finished, or time ran out)
     {t:'error', msg}                          then the line closes (msg 'taken' means: that code is in use, pick another) */
import { DurableObject } from 'cloudflare:workers';
import { Flood, tooManyJoins } from './flood.js';
// The live quiz rooms of Útlendingaleikurinn (jurtu.com/utlendingaleikurinn) live in the same Worker: see quiz.js.
export { QuizRoom } from './quiz.js';

const SITES = ['https://jurtu.com', 'https://www.jurtu.com', 'https://pocketarcade.net'];
// Only when testing on a computer (`npx wrangler dev --var DEV:1`): pages served from localhost may connect too.
const allowed = (origin, env) => SITES.includes(origin) || (!!env.DEV && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin || ''));
const CODE = /^[BCDFGHJKLMNPQRSTVWXZ]{4}$/;
const MAX = 8; // Players in a room (the grid has 8 places).
const TRACKS = 3; // Harbour City, Pine Valley, Dune Lights.
const LAPS = 3;
const RACE_MAX = 20 * 60 * 1000; // A race that is still going after 20 minutes ends by itself.
const AFTER_FIRST = 60 * 1000; // After the winner crosses the line, the others have 60 seconds to finish.
const EMPTY = 3 * 60 * 1000; // How long a room without players is kept.
const FLOOD = 40; // Messages from one player in a second that are all passed on (a car sends 10). Car positions above that are skipped.
const FLOOD_JAR = 600; // Messages a player may send at once: a minute of driving, after bad signal. A script that goes on is cut off (flood.js).

// Names that are refused (the same idea as leaderboard/worker.js). Checked after removing spaces and look-alike digits.
const LONG = ['FUCK', 'FVCK', 'SHIT', 'CUNT', 'BITCH', 'DICK', 'COCK', 'PUSSY', 'WHORE', 'SLUT', 'RETARD',
  'PENIS', 'VAGINA', 'BOOB', 'PORN', 'CUMSHOT', 'BLOWJOB', 'JIZZ', 'PEDOPHIL', 'HITLER', 'SIEGHEIL', 'WANK', 'TWAT', 'BASTARD', 'ASSHOLE', 'DILDO',
  'KUNTA', 'TYPP', 'HELVIT', 'DJOFUL', 'ANDSKOT', 'FOKK', 'RASSGAT', 'DRUSL', 'NAUDG', 'HOMMATITT'];
// These not where two words meet: ARNI GAUTI, BJARNI GG, ERIK KK, OLAF AG, ANNA ZIMSEN and CHEN TAI are fine names. With a
// space or a dash in it, such a word only counts from the start of a word: N IGGA and HEN TAI are refused.
const MEET = ['KKK', 'NIGG', 'NIGA', 'FAG', 'NAZI', 'PHUCK', 'HENTAI'].map((w) => new RegExp(w + '|(?<![A-Z0-9])' + w.split('').join('[ _-]*')));
const SHORT = ['ASS', 'TIT', 'TITS', 'SEX', 'CUM', 'FAP', 'GAY', 'HOMO', 'PISS', 'POO', 'POOP', 'JEW', 'KYS', 'FU', 'STFU', 'WTF', 'RAPE',
  'KUNT', 'PEDO', 'NEGRO', 'HOMMI', 'IABB']; // IABB is 1488, read as letters.
function rude(name) {
  const plain = name.replace(/0/g, 'O').replace(/1/g, 'I').replace(/3/g, 'E').replace(/4/g, 'A').replace(/5/g, 'S').replace(/7/g, 'T').replace(/8/g, 'B');
  const flat = plain.replace(/[ _-]/g, '');
  // HORA is not in LONG, because Thora, Thorarinn and Horatio are real names. A 6 or 9 can stand for a G, but only in these
  // two words: in every word it would hit names like ALFA99.
  return SHORT.includes(flat) || /(?<!T)HORA(?!TI)/.test(flat) || /NIGG[AEU]|FAGGOT/.test(flat.replace(/[69]/g, 'G')) || LONG.some((w) => flat.includes(w)) || MEET.some((r) => r.test(plain));
}
// Icelandic and accented letters become plain ones, as in js/arcade.js: ÞÓRA is THORA and ÓLIVER is OLIVER.
const plainName = (v) => String(v || '').toUpperCase().replace(/Þ/g, 'TH').replace(/Æ/g, 'AE').replace(/Ð/g, 'D').replace(/Ø/g, 'O').replace(/Ł/g, 'L').replace(/Đ/g, 'D').replace(/Œ/g, 'OE').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const cleanName = (v) => plainName(v).replace(/[^A-Z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12).trim();
const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/race/ping') {
      const origin = request.headers.get('origin');
      const headers = allowed(origin, env) ? { 'access-control-allow-origin': origin, vary: 'Origin' } : { vary: 'Origin' };
      return Response.json({ ok: true }, { headers });
    }
    // /api/race/<CODE> is an Apex GP room, /api/race/quiz/<CODE> an Útlendingaleikurinn quiz room.
    const m = url.pathname.match(/^\/api\/race\/(quiz\/)?([A-Za-z]{4})$/);
    if (!m) return new Response('Not found', { status: 404 });
    if ((request.headers.get('upgrade') || '').toLowerCase() !== 'websocket') return new Response('This address is for game rooms.', { status: 426 });
    if (!allowed(request.headers.get('origin'), env)) return new Response('Forbidden', { status: 403 });
    const code = m[2].toUpperCase();
    if (!CODE.test(code)) return new Response('Bad code', { status: 400 });
    if (tooManyJoins(request)) return new Response('Too many rooms from here. Try again in a few minutes.', { status: 429 });
    const rooms = m[1] ? env.QUIZ : env.ROOMS;
    const res = await rooms.get(rooms.idFromName(code)).fetch(request);
    if (res.status !== 409) return res;
    // Refused: a plain line, just to say why, then closed.
    const msg = await res.text(), [client, server] = Object.values(new WebSocketPair());
    server.accept(); server.send(JSON.stringify({ t: 'error', msg })); server.close(4000, 'refused');
    return new Response(null, { status: 101, webSocket: client });
  },
};

export class RaceRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.room = null;
    this.flood = new Flood(FLOOD, FLOOD_JAR);
    // The room's state is kept in storage, because the room sleeps between messages (and wakes up as a new copy).
    ctx.blockConcurrencyWhile(async () => { this.room = (await ctx.storage.get('room')) || null; });
    // "ping" is answered without waking the room up.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  // Everyone in the room (leaving out one line that is closing).
  sockets(except) { return this.ctx.getWebSockets().filter((w) => w !== except && w.deserializeAttachment()); }
  players(except) { return this.sockets(except).map((w) => w.deserializeAttachment()).sort((a, b) => a.slot - b.slot); }
  save() { this.room.at = Date.now(); this.ctx.storage.put('room', this.room); } // at: when something last happened here.
  send(ws, msg) { try { ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg)); } catch (e) { /* That line just closed. */ } }
  all(msg, except) { const text = JSON.stringify(msg); for (const w of this.sockets(except)) this.send(w, text); }
  roomMsg(except) {
    const r = this.room;
    return { t: 'room', code: r.code, host: r.host, track: r.track, laps: LAPS, phase: r.phase, players: this.players(except).map(({ id, name, slot, racing }) => ({ id, name, slot, racing })), results: r.results || {} }; // Never the key: with it somebody else could take the place.
  }

  async fetch(request) {
    const url = new URL(request.url);
    const code = url.pathname.slice(-4).toUpperCase();
    const make = url.searchParams.get('make') === '1';
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    // The same phone again (it sends a key of its own), while the room has not noticed yet that its old line is dead: the new
    // line takes the old one's place. Otherwise the host comes back as "OLIVER 2", and nobody can start the race.
    const asked = cleanName(url.searchParams.get('name')), key = String(url.searchParams.get('key') || '').slice(0, 40);
    let old = null;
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
    if (others.length >= MAX) return refuse('That room is full (8 players).');
    if (make) {
      const t = Math.floor(Number(url.searchParams.get('track')));
      this.room = { code, host: 0, next: 1, track: t >= 0 && t < TRACKS ? t : 0, phase: 'lobby', n: 0, grid: [], results: {}, out: 1 };
    }
    // A new room, or the first one back in an empty one: it no longer has to be wiped, and a race that everybody left is over.
    if (!others.length) { this.room.phase = 'lobby'; await this.ctx.storage.deleteAlarm(); }
    const r = this.room;
    const used = new Set(others.map((p) => p.slot));
    let slot = 0; while (used.has(slot)) slot++;
    let name = old ? old.name : asked;
    if (!name || rude(name)) name = 'PLAYER ' + (slot + 1);
    // Two players with the same name get a number on the end.
    const names = new Set(others.map((p) => p.name));
    if (names.has(name)) { let k = 2; while (names.has(name.slice(0, 10) + ' ' + k)) k++; name = name.slice(0, 10) + ' ' + k; }
    const me = { id: r.next++, name, slot, racing: false, asked, key, since: Date.now() };
    if (!r.host || !others.some((p) => p.id === r.host)) r.host = me.id;
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(me);
    this.save();
    this.send(server, { t: 'hi', you: me.id });
    this.all(this.roomMsg());
    if (old && old.racing) await this.checkEnd(); // The old line was still in the race: the others need not wait for it.
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, msg) {
    const me = ws.deserializeAttachment(), r = this.room;
    if (!me || !r) return;
    // Too many messages in a second. After a few seconds of bad signal a phone's waiting messages all come at once: then the
    // extra car positions are skipped (they are old) and the rest still counts, like a finish. Only a real flood is cut off.
    const speed = this.flood.count(me.id, me.since);
    if (speed === 'cut') { try { ws.close(4001, 'too fast'); } catch (e) {} await this.left(ws); return; }
    if (typeof msg !== 'string' || msg.length > 400 || (speed === 'extra' && msg[0] === '[')) return;

    if (msg[0] === '[') {
      // A car: passed on to the others in the race, as it is (after checking it is just a few numbers).
      if (r.phase !== 'race' || !me.racing) return;
      let c; try { c = JSON.parse(msg); } catch (e) { return; }
      if (!Array.isArray(c) || c.length > 12 || !c.every((x, i) => typeof x === 'number' && Math.abs(x) <= (i === 2 ? 150 : 1e5))) return;
      const text = '{"t":"s","id":' + me.id + ',"c":' + msg + '}';
      for (const w of this.sockets(ws)) { const p = w.deserializeAttachment(); if (p.racing) this.send(w, text); }
      return;
    }
    let m; try { m = JSON.parse(msg); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    const host = me.id === r.host;
    if (m.t === 'track' && host && r.phase === 'lobby') {
      const i = num(m.i, 0, TRACKS - 1);
      if (i === null || i !== Math.floor(i)) return;
      if (i === r.track) return;
      r.track = i; this.all(this.roomMsg());
      this.saving = this.saving || setTimeout(() => { this.saving = 0; if (this.room) this.save(); }, 1000); // One save for a lot of taps on the arrows.
    } else if (m.t === 'start' && host && r.phase === 'lobby') {
      // Everyone in the room races. The grid order is drawn at random; out is the wait after the fifth red light.
      const list = this.sockets();
      const grid = list.map((w) => w.deserializeAttachment().id);
      for (let i = grid.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [grid[i], grid[j]] = [grid[j], grid[i]]; }
      for (const w of list) { const p = w.deserializeAttachment(); p.racing = true; w.serializeAttachment(p); }
      r.phase = 'race'; r.began = Date.now(); r.n++; r.grid = grid; r.results = {}; r.out = 0.6 + Math.random() * 1.2;
      this.save();
      await this.ctx.storage.setAlarm(Date.now() + RACE_MAX);
      this.all({ t: 'start', race: { n: r.n, grid, out: r.out }, track: r.track, laps: LAPS });
      this.all(this.roomMsg());
    } else if (m.t === 'host' && !host && r.phase === 'lobby') {
      // A player who waits for the start asks this once a minute. When nothing came from the host's phone for 2.5 minutes (a page
      // pings every 20 seconds, a hidden one every minute), its line is dead, also when nothing said so. Then the one who asks is host.
      const p = this.sockets().map((w) => [w, w.deserializeAttachment()]).find(([, q]) => q.id === r.host);
      const seen = p && this.ctx.getWebSocketAutoResponseTimestamp(p[0]);
      if (p && Date.now() - Math.max(seen ? seen.getTime() : 0, p[1].since) < 150000) return;
      r.host = me.id; this.save(); this.all(this.roomMsg());
    } else if (m.t === 'fin' && r.phase === 'race' && me.racing && !r.results[me.id]) {
      const time = num(m.time, 190, 3600);
      const since = (Date.now() - (r.began || 0)) / 1000; // Seconds since START RACE.
      if (time === null || since < 200 || time > since + 5) return; // Nobody drives 3 laps in 200 seconds, or longer than the race is going on (5: a phone's clock can be a little fast).
      const first = !Object.keys(r.results).length;
      r.results[me.id] = { time: Math.round(time * 1000) / 1000, best: num(m.best, 1, 3600), pits: num(m.pits, 0, 20) || 0, name: me.name, slot: me.slot };
      this.save();
      if (first) await this.ctx.storage.setAlarm(Date.now() + AFTER_FIRST);
      this.all({ t: 'res', results: r.results });
      await this.checkEnd();
    }
  }

  // The race is over when every car still in the room has finished.
  async checkEnd(except) {
    const r = this.room;
    if (!r || r.phase !== 'race') return;
    const racing = this.players(except).filter((p) => p.racing);
    if (racing.every((p) => r.results[p.id])) await this.endRace(except);
  }
  async endRace(except) {
    const r = this.room;
    r.phase = 'lobby';
    for (const w of this.sockets(except)) { const p = w.deserializeAttachment(); if (p.racing) { p.racing = false; w.serializeAttachment(p); } }
    this.save();
    await this.ctx.storage.deleteAlarm();
    this.all({ t: 'end', results: r.results }, except);
    this.all(this.roomMsg(except), except);
  }
  // Time ran out (20 minutes, or 60 seconds after the winner): the race ends for the ones still driving. In an empty room:
  // nobody came back, so it is wiped. (A race's alarm that is left after a restart can come too early for that. Then it waits.)
  async alarm() {
    const r = this.room;
    if (!r) return;
    if (!this.players().length) {
      const wait = r.at + EMPTY - Date.now();
      if (wait > 0) await this.ctx.storage.setAlarm(Date.now() + wait);
      else { this.room = null; await this.ctx.storage.deleteAll(); }
      return;
    }
    if (r.phase === 'race') await this.endRace();
  }

  async webSocketClose(ws, code) {
    try { ws.close(1000, 'bye'); } catch (e) { /* Already closed. */ }
    await this.left(ws);
  }
  async webSocketError(ws) { await this.left(ws); }
  async left(ws) {
    const me = ws.deserializeAttachment(), r = this.room;
    if (!me || !r) return;
    ws.serializeAttachment(null); // So this line is never counted again.
    const rest = this.players(ws);
    if (!rest.length) { r.phase = 'lobby'; r.host = 0; this.save(); await this.ctx.storage.setAlarm(Date.now() + EMPTY); return; } // See alarm().
    if (r.host === me.id) r.host = rest[0].id;
    this.save();
    this.all(this.roomMsg(ws), ws);
    await this.checkEnd(ws);
  }
}
