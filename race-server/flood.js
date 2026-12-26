/* Rate limits for the rooms (worker.js and quiz.js), so nobody can use up the day's free messages or flood a room.
   Everything is counted in memory and forgotten when the Worker or the room sleeps, which is fine. */

// Messages from one player. A car sends 10 a second. most: how many in one second are all passed on. Above that count()
// answers 'extra' (the room skips what it can miss). Each player also has a jar of messages: every message takes one out,
// and STEADY come back every second. After bad signal a phone's waiting messages all come at once, and the jar is big
// enough for that. A script that goes on and on empties it: 'cut'. A room that slept has forgotten the jars, so the player's
// jar is then what a car would have saved up since that line was opened (since), and not the little a new line starts with.
const STEADY = 20;
export class Flood {
  constructor(most, jar) { this.most = most; this.jar = jar; this.lines = new Map(); }
  count(id, since) {
    const now = Date.now(), sec = Math.floor(now / 1000);
    let f = this.lines.get(id);
    if (!f) this.lines.set(id, f = { left: Math.min(this.jar, 100 + (since ? (now - since) / 1000 * (STEADY - 10) : 0)), at: now, sec, n: 0 });
    f.left = Math.min(this.jar, f.left + (now - f.at) / 1000 * STEADY) - 1; f.at = now;
    if (f.sec !== sec) { f.sec = sec; f.n = 0; }
    f.n++;
    return f.left < 0 ? 'cut' : f.n > this.most ? 'extra' : 'ok';
  }
}

// Rooms made and joined from one internet address. A whole school shares one, so it is a lot more than one player needs.
const JOINS = 300, JOINS_WINDOW = 10 * 60 * 1000;
const joins = { from: 0, n: new Map() };
export function tooManyJoins(request) {
  const now = Date.now();
  let ip = request.headers.get('cf-connecting-ip') || '';
  if (ip.includes(':') && !ip.includes('.')) ip = ip.split('::')[0].split(':').slice(0, 4).join(':'); // The newer, longer addresses: one home has billions, all with the same first half.
  if (now - joins.from >= JOINS_WINDOW) { joins.from = now; joins.n.clear(); }
  const n = (joins.n.get(ip) || 0) + 1;
  joins.n.set(ip, n);
  return n > JOINS;
}
