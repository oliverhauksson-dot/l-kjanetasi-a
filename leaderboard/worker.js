/* jurtu.com leaderboard: a Cloudflare Worker that keeps the top scores for every game in a D1 database.
   It runs on pocketarcade.net/api/* (that domain's DNS is on Cloudflare). The site itself lives on jurtu.com,
   so the games call https://pocketarcade.net/api/... from there, and the CORS headers below allow that.
   Every board is all time: each name's best score ever in that game. It never resets.
   GET  /api/scores?game=snake[&name=BOB]  -> { scores: [{ name, score }, ...], total, me, all: true }   (the top 10)
   POST /api/scores { game, name, pin, score[, auto, was] } -> { ok: true, name, scores, total, me, all: true }
   me is { rank, score } for that name's best score (also when it is outside the top 10), or null.
   Names belong to one player. The first player to use a name claims it with a 4-digit PIN they pick; after that the name
   only works with that PIN (on any device). Two players can have the same PIN, since it always goes with the name.
   A wrong PIN is always answered with "This name is taken", and never makes a new player (see login()).
   POST /api/name { name, pin[, was] }    -> { ok: true, name, created }   (claims a free name, or checks the PIN)
   POST /api/me { name, pin }, {} or { out: true }   (keeps a player signed in: see "Staying signed in" further down)
   Scores also need the name's PIN, and a free name is claimed by its first score. Not with auto: 1, which a device adds to
   a score it sends by itself: then a free name is refused like a wrong PIN, and the device asks for the name and PIN again.
   A score that would be in the top 10 also has to come with the game it was made in: run and sum (see "Real games only"
   further down). Without that the answer has held: true, and the score waits for the owner on the admin page.
   POST /api/run { game }                 -> { ok: true, run }   (a game starts)
   Which games are played most (the front page puts those first):
   GET  /api/plays                        -> { days: 30, plays: { ski: 120, snake: 80, ... } }   (the last 30 days)
                                             also week: { ski: 40, ... } (the last 7 days, today too) and lastweek: {...}
                                             (the 7 days before), for the "Trending this week" row on the front page
   POST /api/plays { game }               -> { ok: true }   (counts one play; one per visitor per game per day)
   How many people are on the site right now, only for the admin page (see "On the site right now" further down):
   POST /api/here { id, game[, off] }     -> { ok: true, every }   (an open page tells that it is still there)
   Thumbs up (see "Likes" further down). The answer to GET /api/plays also carries them, so the front page asks once:
   liked: the games with at least one like, most liked first; likes: { game: number }, only for games with 100 or more.
   POST /api/likes { game, dev, on }      -> { ok: true, on }   (dev: the device's own random id; on: false takes the like back)
   The newest records, for the strip of moving text along the bottom of the front page (see "News" further down):
   GET  /api/news                         -> { now, news: [{ game, name, score, rank, at }, ...], crowns: [{ game, name, score, at, from }] }
   A player's scores and badges on every device (see "Profiles" further down):
   POST /api/profile { name, pin[, data] } -> { ok: true, name, data, best, lower }   (needs the name's PIN)
   Jurtu TV, the screen on the front page that plays the best runs of the day back (see "Jurtu TV" further down).
   The answer to GET /api/plays also carries tv: the runs there are, [{ game, day, name, score, at }, ...].
   GET  /api/tv?game=snake&day=2026-12-11&name=BOB -> { game, day, name, score, at, tape }   (one recorded run)
   POST /api/tv { game, name, pin, score, tape }   -> { ok: true, on, day, top }   (on: it is now one of the day's best)
   The run that won Snake's crown is kept apart, for as long as that champion is number 1 ("The crown's run" further
   down): GET /api/plays also carries tvcrown: [{ game, name, score, at, was }], and
   GET  /api/tv?game=snake&crown=1                 -> { game, day: 'crown', name, score, at, tape }
   The crown (see "Crowns" further down): the number 1 of Snake is its world champion. The answers to /api/scores for
   Snake also carry lost: { at } when that name was number 1 and someone took the crown from them.
   A match that lasts a week, between two friends or in a group, and the players' profile pics (see "Jurtu Rivals" at the end of
   this file): /api/rivals. The pic is also in the answers to /api/scores (each of the top 10) and /api/profile, as pic.
   Private messages to the owner, without a name (see "Talk to Jurtu" further down): /api/talk. */

// The best score a very good player can really reach in each game (for Memory, the fewest moves).
// Anything outside is refused, so a faked "Snake: 400" can't take the top spot. Raise a number if real players hit it.
const GAMES = {
  snake: { max: 397, tv: true }, // The 20x20 board is full at 397 fruit. tv: its runs can be on Jurtu TV (see "Jurtu TV" below).
  runner: { max: 30000, tv: true }, // Ski Runner. About 6 minutes at top speed.
  breakout: { max: 1000000 }, // 400 x level points per wall. The ball stops getting faster around wall 10, so a good run can go on for long: a million is about wall 70, an hour of play.
  memory: { min: 8, max: 999, lowerWins: true }, // 8 moves is a perfect game.
  pong: { max: 200 },
  snapgrid: { max: 1000000 },
  invaders: { max: 50000 }, // 810 points per wave, so about 60 waves.
  flappy: { max: 1000, tv: true }, // Sleigh Ride (it was called Flappy, so it keeps the old id and scores).
  muncher: { max: 200000 },
  rhythm: { max: 2000000 }, // Rhythm Jumper Endless: 1 a beat, 50 a coin, 10-30 a jump times the combo (up to x8). At most about 20000 a minute.
  chase: { max: 60000 }, // 10 points a second plus coins and crashes, so about an hour of play.
  ski: { max: 10000000 }, // Ten million: long runs with big trick combos add up.
  tower: { max: 500000 }, // Monster coins plus 10 x wave for each wave survived. Wave 60 is about 100000.
  fishing: { max: 20000 }, // One 60-second round. A Lake Shark is about 1500 at most.
  stack: { max: 5000 }, // Stack Tower, in blocks.
  minigolf: { min: 9, max: 63, lowerWins: true }, // Shots for 9 holes: 9 is all holes in one, 7 a hole is the most.
  words: { max: 100000 }, // Word Guesser: 10 to 60 points a word.
  higherlower: { max: 1000 }, // Higher or Lower: right guesses in a row.
  pool: { max: 100000 }, // 3D Pool: points for balls potted plus a win bonus, against the computer.
  pingpong: { max: 1000 }, // Ping Pong: 1 a point won, 10 a game won, 40 for winning the match (best of 3).
  dunkduel: { max: 100000, noBoard: true }, // Dunk Duel: the number of cups won. It has no leaderboard (see noBoard in the next line); it is here so its plays and likes are counted.
  stickswing: { max: 40, noBoard: true }, // Stick Swing: how many of its 40 levels are cleared. No leaderboard, the same as Dunk Duel.
  bowling: { max: 300, noBoard: true }, // Jurtu Bowling: the points in one game. No leaderboard, the same as Dunk Duel.
  hotdog: { max: 100000, noBoard: true }, // Hot Dog Rush: the most money made in one day, in dollars. No leaderboard either.
  reactionchain: { max: 10000, noBoard: true }, // Reaction Chain: the longest chain of words said back. No leaderboard, because anybody could write the words down.
  bottleflip: { max: 40, noBoard: true }, // Bottle Flip: how many of its 40 levels are cleared. No leaderboard, the same as Stick Swing.
  manhattan: { max: 0, noBoard: true }, // Manhattan Landscape: a 3D city to look around in, without points. It is here so its plays and likes are counted.
  city: { max: 0, noBoard: true }, // Jurtu City: a 3D city builder with a page of its own. No leaderboard. It is here so its plays, likes and crashes are counted.
  gt3: { max: 0, noBoard: true }, // Jurtu GT3: a 3D race game with a page of its own. No leaderboard. It is here so its plays, likes and crashes are counted.
  territory: { max: 1000000, noBoard: true }, // Territory.io: 1 a square of land captured and 100 a knock-out, x2 on Normal and x3 on Hard. Endless, so the cap is generous. noBoard: the site shows no leaderboard for it, so it is never in the news either.
  fliprider: { max: 40000 }, // Flip Rider: the total of the best points on its 20 levels, at most 2000 a level.
  lights: { min: 100, max: 1000, lowerWins: true }, // Start Lights: the average of 5 reaction times in milliseconds. Under 100 is a jump start in the game, 1000 its slowest time.
  slice: { max: 30000 }, // Smoothie Slice, Classic: 1 a fruit, as many again for a combo, 10 for a golden apple, all doubled in a Blender Blast. A bot that never misses gets about 1,500 in 5 minutes.
  slicerush: { max: 1500 }, // Smoothie Slice, 60-Second Rush: with every fruit sliced and all of them in combos, a round is about 750.
  wingsuit: { max: 10000000 }, // Wingsuit (games/wingsuit/scoring.js): 1 to 25 points a metre flown, by how close to the rock (none above 100 metres), plus 1,000 a near miss and 5,000 a cave, times a combo of up to x5. Endless, so like Endless Ski the cap is ten million.
  gp: { max: 0 }, // Apex GP has no board of its own (max 0 refuses every score), only one per track below. This line lets its plays be counted.
  // Apex GP: the fastest lap on each track, in hundredths of a second (6812 = 1:08.12). Lower is better.
  // The min is well below the best lap the game allows, so only made-up times are refused.
  gpharbour: { min: 6600, max: 360000, lowerWins: true }, // Harbour City: a perfect lap is about 1:20.
  gpvalley: { min: 6800, max: 360000, lowerWins: true }, // Pine Valley: a perfect lap is about 1:22.
  gpdunes: { min: 7500, max: 360000, lowerWins: true }, // Dune Lights: a perfect lap is about 1:30.
};
// Every object in JavaScript also answers to names like "constructor" and "toString". Without this line GAMES['constructor']
// counted as a game, and a score sent for it by hand was saved. Now only the names listed above are games.
Object.setPrototypeOf(GAMES, null);

// Names that are refused. Checked after removing spaces, dashes and look-alike digits (5H1T -> SHIT).
// LONG words are blocked anywhere in a name; SHORT ones only as the whole name, so a name like CLASS still works.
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

const TOP = 10;
const PIN = /^[0-9]{4}$/;
// Every PIN of 4 digits may be used, also 1234, and there is no limit on wrong PINs that a player can meet (oliver decided both in
// December 2026). Only a script gets to this many in an hour from one address. Without that, a script could try all 10,000 PINs of
// a name in about ten minutes.
const SCRIPT_TRIES = 1000;
const TRY_WINDOW = 60 * 60 * 1000;
const NEW_NAMES = 100; // New names one visitor can take in an hour, so nobody can take them all or fill the database with made-up players.
// Scores are only accepted from these sites.
const SITES = ['https://jurtu.com', 'https://www.jurtu.com', 'https://pocketarcade.net'];
const LIMIT = 200; // Score submissions one visitor can make (a whole school shares one address, so it counts as one visitor)...
const COPY_LIMIT = 600; // Saved copies of a profile (the site sends one after each game) one visitor can send, counted apart from the scores...
const WINDOW = 10 * 60 * 1000; // ...in this many milliseconds.
const BURST = 200; // Requests of any kind one visitor can make...
const BURST_WINDOW = 10 * 1000; // ...in these 10 seconds. A class that opens the site at the same moment stays under it.

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

// Names are 1 to 12 characters of capital letters, digits, spaces, dashes and underscores, like an arcade cabinet.
// Icelandic and accented letters become plain ones: ÞÓRA is THORA and ÓLIVER is OLIVER. js/arcade.js does exactly the same.
function cleanName(raw) {
  const plain = String(raw ?? '').toUpperCase().replace(/Þ/g, 'TH').replace(/Æ/g, 'AE').replace(/Ð/g, 'D').replace(/Ø/g, 'O').replace(/Ł/g, 'L').replace(/Đ/g, 'D').replace(/Œ/g, 'OE').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const name = plain.replace(/[^A-Z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12).trim(); // trim() again: a cut after 12 letters can leave a space at the end, and no button on the admin page finds such a name.
  return name.length ? name : null;
}

const NEW_SPELLING = Date.parse('2027-01-01'); // A name made after this day was most likely typed with the new spelling, so it is probably nobody's old one. (A few days after the site itself learned it.)
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);

// Until December 2026 the site left those letters out, so SIGRÚN became SIGRN. Now it sends SIGRUN, and the old spelling
// as was. If that name is there and the PIN is right, it is the same player, who keeps the old name.
// Answers { name }, or { error } when the old name is there, the PIN is not its PIN and nobody has the new spelling yet: then
// it is most likely that player with a typing mistake, who would otherwise get a new, empty account.
// A name whose PIN the owner has reset is not in players until someone picks a new PIN, but its scores are still there: then
// it counts as somebody's too, so that player gets back the name that has their scores.
async function nameOf(db, body, who) {
  if (body.mid) { // The third spelling, of names with a Ł, Đ or Œ and another such letter: BŁAŻEJ was BAZEJ for some days.
    const r = await nameOf(db, { name: body.name, was: body.mid, pin: body.pin }, who);
    if (r.error || r.name !== cleanName(body.name)) return r;
  }
  const name = cleanName(body.name), was = cleanName(body.was);
  if (!name || !was || was === name) return { name };
  const { results } = await db.prepare('SELECT name, at FROM players WHERE name IN (?, ?)').bind(name, was).all();
  const ids = Object.keys(GAMES), scored = async (n, before) => !!(await db.prepare(`SELECT 1 AS yes FROM best WHERE game IN (${ids.map(() => '?').join(',')}) AND name = ? AND at < ? LIMIT 1`).bind(...ids, n, before).first());
  const taken = async (n) => results.some((r) => r.name === n) || await scored(n, 9e15);
  const old = results.find((r) => r.name === was);
  if (!old) return { name: !(await taken(name)) && await taken(was) && !rude(was) ? was : name };
  const me = await login(db, was, body.pin, who);
  if (!me.error) return { name: was };
  // 400: not a PIN at all, or a name that is not allowed anymore. The check of the name itself says so too.
  if (me.status === 400 || await taken(name)) return { name };
  // The wrong PIN for LI, typed as ÓLI: a mistake if there was a LI before the new spelling came. A newer LI is somebody else.
  if (old.at >= NEW_SPELLING && !(await scored(was, NEW_SPELLING))) return { name };
  return me.status === 403 ? { ...me, error: `The name ${was} is taken (your name used to be saved like that). If it is yours, the PIN is wrong: try again. If not, type ${name}.` } : me;
}

/* ---------- Kept in memory ----------
   The free plan counts every row the database reads, so what many visitors ask for is kept in the Worker's memory for a
   short time: how many names are on each board, the news and the play counts (each with when it was read, at).
   Whoever saves something must see it at once, so a score, a like or a run that changes one of these throws it away, and
   the next visitor gets a fresh one. Cloudflare runs more than one copy of this Worker and each has its own memory, so
   somebody else can see the old answer for as long as it is kept. */
const SIZE_KEPT = 10 * 60 * 1000; // The number of names on a board: only the "of 2,001" in "Your place: #12 of 2,001".
const NEWS_KEPT = 20 * 1000;
const PLAYS_KEPT = 60 * 1000;
const kept = { sizes: {}, news: null, plays: null };
let changes = 0; // Goes up when something is saved that changes one of these. An answer the database was still working on then is already old.
function changed(what) { kept[what] = null; changes++; }
// The kept answer, or a new one from the database. When it gets too old, the first visitor who asks fetches the new one, and
// the others get the old one for that moment. Otherwise a class that opens the site at once would all make the database read
// everything. (They can't wait for the first one's answer: in Cloudflare a request can't wait for the work of another one.)
async function keep(what, ms, read) {
  const k = kept[what], now = Date.now();
  if (k && (now - k.at < ms || now - k.asked < 3000)) return k.data;
  if (k) k.asked = now;
  const n = changes, data = await read();
  if (n === changes) kept[what] = { data, at: Date.now(), asked: 0 };
  return data;
}
const fresh = (k, ms) => !!k && Date.now() - k.at < ms;
const forgetKept = () => { kept.sizes = {}; changed('news'); changed('plays'); }; // The owner changed a board on the admin page.
async function boardSize(db, game) {
  if (fresh(kept.sizes[game], SIZE_KEPT)) return kept.sizes[game].n;
  const { n } = await db.prepare('SELECT COUNT(*) AS n FROM best WHERE game = ?').bind(game).first();
  kept.sizes[game] = { n, at: Date.now() };
  return n;
}

// A game's board: every name's best score ever in that game (table best), the top 10 of it, and where one name stands:
// 1 + everyone with a better score (or the same score, set earlier).
async function board(db, game, name) {
  const low = GAMES[game].lowerWins;
  await makePicTable(db);
  const [top, mine, n] = await Promise.all([
    db.prepare(`SELECT b.name, b.score, p.pic FROM best b LEFT JOIN pics p ON p.name = b.name WHERE b.game = ? ORDER BY b.score ${low ? 'ASC' : 'DESC'}, b.at ASC LIMIT ?`).bind(game, TOP).all(),
    name ? db.prepare('SELECT score, at FROM best WHERE game = ? AND name = ?').bind(game, name).first() : null,
    boardSize(db, game),
  ]);
  let me = null;
  if (mine) {
    // Two counts and not one with OR: each can be read from the table's index alone, which is half the rows.
    const ahead = await db.prepare(`SELECT (SELECT COUNT(*) FROM best WHERE game = ?1 AND score ${low ? '<' : '>'} ?2) + (SELECT COUNT(*) FROM best WHERE game = ?1 AND score = ?2 AND at < ?3) AS n`)
      .bind(game, mine.score, mine.at).first();
    me = { rank: ahead.n + 1, score: mine.score };
  }
  const scores = top.results.map((r) => (r.pic ? r : { name: r.name, score: r.score })); // pic only for who has one.
  return { scores, total: Math.max(n, scores.length, me ? me.rank : 0), me };
}

// The newer, longer internet addresses (IPv6, with colons in them) are handed out in huge blocks: one home or phone can use
// a new one for every request. The first half is the same for the whole home, so only that counts.
function homeOf(ip) {
  if (ip.includes('.')) return ip.slice(ip.lastIndexOf(':') + 1); // The old kind, 1.2.3.4, which can also be written ::ffff:1.2.3.4.
  if (!ip.includes(':')) return ip;
  const [a, b] = ip.toLowerCase().split('::'), head = a ? a.split(':') : [], tail = b ? b.split(':') : []; // :: stands for a row of zeros.
  while (head.length + tail.length < 8) head.push('0');
  return head.concat(tail).slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':');
}
// Who is asking: a scrambled copy of the internet address. There are only about 4 billion addresses, so someone who got hold
// of the database could try them all and find the real ones. With a secret mixed in they can't: VISITOR_KEY, set in
// Cloudflare like ADMIN_KEY (see README.md). It is optional; without it everything works the same.
async function visitor(request, env) {
  const ip = homeOf(request.headers.get('cf-connecting-ip') || '');
  const day = new Date().toISOString().slice(0, 10); // The hash changes every day, so it can't follow anyone for long.
  const secret = typeof env.VISITOR_KEY === 'string' ? env.VISITOR_KEY.trim() : '';
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + '|' + day + (secret ? '|' + secret : '')));
  return [...new Uint8Array(bytes)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// The PIN is never stored, only a hash of it mixed with the name.
async function pinHash(name, pin) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('pocketarcade|' + name + '|' + pin));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Too many requests from one visitor in a few seconds: a script, not a player. It is counted in the Worker's memory, so it
// costs nothing. Cloudflare runs more than one copy of this Worker, each with its own count, so this only takes the top
// off a flood. The limits that matter (new names, scores, likes, runs) are counted in the database.
const lately = { from: 0, n: new Map() };
function tooFast(request) {
  const now = Date.now(), ip = homeOf(request.headers.get('cf-connecting-ip') || '');
  if (now - lately.from >= BURST_WINDOW) { lately.from = now; lately.n.clear(); }
  const n = (lately.n.get(ip) || 0) + 1;
  lately.n.set(ip, n);
  return n > BURST;
}

/* ---------- Names and PINs ---------- */
// How many wrong PINs came from each visitor in this hour, for SCRIPT_TRIES. Counted in the Worker's memory, like tooFast(), so
// nothing about it is saved and it costs nothing.
const wrong = { from: 0, n: new Map() };
function wrongPins(who, more) {
  if (Date.now() - wrong.from >= TRY_WINDOW) { wrong.from = Date.now(); wrong.n.clear(); }
  const n = (wrong.n.get(who) || 0) + more;
  if (more) wrong.n.set(who, n);
  return n;
}
const oldTries = (db, now) => db.prepare('DELETE FROM tries WHERE at < ?').bind(now - TRY_WINDOW);

// Claims the name if nobody has it yet, or checks the PIN if someone does. Returns { created } or { error, status }.
async function login(db, name, pin, who) {
  if (!PIN.test(String(pin ?? ''))) return { error: 'The PIN must be 4 digits.', status: 400 };
  if (rude(name)) return { error: 'Please pick a different name.', status: 400 };
  // Also for the right PIN: a script would otherwise see which one gets in. (The website knows this answer by its words:
  // AGAIN in js/arcade.js and games/wingsuit/board.js. It then keeps the score and sends it later.)
  if (wrongPins(who, 0) >= SCRIPT_TRIES) return { error: 'Too many wrong PINs. Try again in an hour.', status: 429 };
  const hash = await pinHash(name, pin), now = Date.now();
  const maker = 'new ' + who; // New names are written down in table tries, under this.
  // All in one batch, which the database does in one go: the new names so far are counted and this one is written down before
  // the next request gets its turn. Otherwise hundreds sent at the same moment would all see the old count.
  const [made, , row] = await db.batch([
    db.prepare(`INSERT INTO players (name, pin, at) SELECT ?1, ?2, ?3 WHERE NOT EXISTS (SELECT 1 FROM players WHERE name = ?1)
      AND (SELECT COUNT(*) FROM tries WHERE who = ?4 AND at > ?5) < ${NEW_NAMES}`).bind(name, hash, now, maker, now - TRY_WINDOW),
    db.prepare("INSERT INTO tries (who, name, at) SELECT ?1, '*new', ?2 FROM players WHERE name = ?3 AND at = ?2").bind(maker, now, name), // Only if it was made just now.
    db.prepare('SELECT pin FROM players WHERE name = ?').bind(name),
  ]);
  if (made.meta.changes) { await oldTries(db, now).run(); return { created: true }; } // Notes older than an hour go when a new one was written.
  if (!row.results[0]) return { error: 'Too many new names from here. Try again in an hour.', status: 429 };
  if (row.results[0].pin === hash) return { created: false };
  wrongPins(who, 1);
  return { error: 'This name is taken. If it is yours, the PIN is wrong: try again. If not, pick another name.', status: 403, taken: true };
}
// For what a device sends by itself (its profile, a run for the TV, a score with auto): the same check, but it never claims
// a free name. Otherwise a device that is still signed in would take a name back with the old PIN right after the owner
// reset it, before the player gets to pick a new one. taken tells the device that its PIN is no good anymore, so it asks for it again.
async function loginOnly(db, name, pin, who) {
  const has = await db.prepare('SELECT 1 AS yes FROM players WHERE name = ?').bind(name).first();
  return has ? login(db, name, pin, who) : { error: 'Nobody has this name right now.', status: 403, taken: true };
}

/* ---------- Real games only ----------
   A score typed in by hand (with the browser's tools, or by changing what is saved on a device) must not get on a board.
   So every game asks for a ticket when it starts (POST /api/run) and sends it along with its score: run is the ticket, and
   sum ties it to that score. The ticket says when the game started and is signed with a key only this server has, so nobody
   can make one up. A score is real when
   - its ticket is for that game, at most RUN_KEPT old, and not used by another name,
   - sum fits the score,
   - the game lasted long enough for that many points (PACE).
   A score that is not proven that way is not thrown away: a game that was started without internet has no ticket, and neither
   has a best from before December 2026. Outside the top 10 it is saved as always. One that would be in the top 10 is put in
   table held, and the owner puts it on the board or not (the admin page, "Scores to check"). After HELD_DAYS it is deleted.
   This stops scores made up by hand. It can't stop everything: the games run in the player's own browser. So the owner can
   still take any score off.
   The tables are made here the first time they are needed:
   - runs: the tickets that were used, and by which name. Kept as long as a ticket works.
   - held: the scores that wait. why: 'run' (no good ticket) or 'fast' (too many points for the time).
   - secrets: the key, made here the first time, and the one of "Staying signed in" below. They never leave the server. */
const RUN_KEPT = 30 * 864e5;
const HELD_DAYS = 30;
const RUN_OF = { __proto__: null, gpharbour: 'gp', gpvalley: 'gp', gpdunes: 'gp', slicerush: 'slice' }; // Boards of a game that has more than one.
// The most points somebody can have after t seconds (for the games where fewer is better: whether s is possible after t seconds).
// Far above what the best players do, so nobody real is ever stopped. A new game with a board needs a line here: without one
// only its ticket is looked at.
const upTo = (start, each) => (s, t) => s <= start + each * t;
const lasts = (secs) => (s, t) => t >= secs;
const lap = (s, t) => t >= s / 100 * 0.95; // The lap itself has to fit in the game.
const PACE = {
  __proto__: null,
  snake: upTo(10, 2.5), runner: upTo(300, 120), pong: upTo(3, 1), invaders: upTo(200, 130), flappy: upTo(5, 3),
  breakout: (s, t) => s <= 200 * (t / 6 + 1) ** 2, // The points for a brick grow with every wall.
  snapgrid: (s, t) => s <= 1000 + 100 * t + 5 * t * t, // And here with the combo.
  muncher: upTo(3500, 250), rhythm: upTo(1000, 500), chase: upTo(500, 100), ski: upTo(30000, 3000), tower: upTo(500, 400),
  fishing: upTo(3000, 400), stack: upTo(5, 4), words: upTo(200, 40), higherlower: upTo(3, 1.5), pool: upTo(1500, 30),
  pingpong: upTo(200, 5), slice: upTo(100, 30), slicerush: upTo(100, 30), wingsuit: upTo(30000, 3500),
  memory: lasts(5), minigolf: lasts(15), lights: lasts(8), gpharbour: lap, gpvalley: lap, gpdunes: lap,
};
const LEVEL_MOST = 2000; // Flip Rider's score is the total of its levels, so one game can only add one level to it.
let runTables = false, runKey = null;
async function makeRunTables(db) {
  if (runTables) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, name TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID'),
    db.prepare('CREATE TABLE IF NOT EXISTS held (game TEXT NOT NULL, name TEXT NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL, why TEXT NOT NULL, PRIMARY KEY (game, name))'),
    db.prepare('CREATE TABLE IF NOT EXISTS secrets (k TEXT PRIMARY KEY, v TEXT NOT NULL)'),
  ]);
  runTables = true;
}
async function getSecret(db, k) {
  await makeRunTables(db);
  const ask = () => db.prepare('SELECT v FROM secrets WHERE k = ?').bind(k).first();
  let row = await ask();
  if (!row) {
    await db.prepare('INSERT INTO secrets (k, v) VALUES (?, ?) ON CONFLICT DO NOTHING').bind(k, b64url(crypto.getRandomValues(new Uint8Array(32)))).run();
    row = await ask(); // Another copy of this Worker may have been first: then everybody uses that one.
  }
  return unb64url(row.v);
}
async function getRunKey(db) {
  if (runKey) return runKey;
  return (runKey = await crypto.subtle.importKey('raw', await getSecret(db, 'run'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']));
}
const runText = (game, at, id) => new TextEncoder().encode(['run', game, at, id].join('|'));
// The ticket of a game that started at ms. id: 16 letters nobody else has.
async function ticket(db, game, ms, id) {
  const at = ms.toString(36), sign = await crypto.subtle.sign('HMAC', await getRunKey(db), runText(game, at, id));
  return [at, id, b64url(new Uint8Array(sign))].join('.');
}
async function startRun(db, game) {
  if (!GAMES[game] || GAMES[game].noBoard) return json({ error: 'Unknown game' }, 400);
  return json({ ok: true, run: await ticket(db, game, Date.now(), b64url(crypto.getRandomValues(new Uint8Array(12)))) });
}
// js/arcade.js and games/wingsuit/board.js do exactly the same.
function runSum(text) {
  let a = 0x811c9dc5, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 0x9e3779b1); b = Math.imul(b ^ c, 0x5f356495); a ^= a >>> 15; b ^= b >>> 13; }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
// Answers { id } when the score comes from a real game, or { why }. best: the name's best on that board so far, or null.
async function realRun(db, body, name, score, best, now) {
  const m = /^([0-9a-z]{6,12})\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{43})$/.exec(typeof body.run === 'string' ? body.run : '');
  if (!m || body.sum !== runSum([body.run, body.game, score].join('|'))) return { why: 'run' };
  const at = parseInt(m[1], 36), id = m[2];
  if (!(at <= now + 60000 && now - at < RUN_KEPT)) return { why: 'run' };
  if (!await crypto.subtle.verify('HMAC', await getRunKey(db), unb64url(m[3]), runText(RUN_OF[body.game] || body.game, m[1], id))) return { why: 'run' };
  const used = await db.prepare('SELECT name FROM runs WHERE id = ?').bind(id).first();
  if (used && used.name !== name) return { why: 'run' }; // The same name again: the first answer got lost on the way.
  const secs = Math.max(0, now - at) / 1000, pace = PACE[body.game];
  if ((pace && !pace(score, secs)) || (body.game === 'fliprider' && score > (best || 0) + LEVEL_MOST)) return { why: 'fast' };
  return { id };
}

/* ---------- Staying signed in ----------
   The site keeps a player's name and PIN in the browser (localStorage, js/arcade.js). Safari on iPhones, iPads and Macs throws
   that away when somebody has not been on the site for a week, and the jurtu icon on an iPhone's home screen starts without it.
   A cookie that comes from the site's own server is not thrown away, and goes along to the home screen (since iOS 17.2). So the
   name and PIN are in a cookie too, and a browser that has lost its own copy asks for them here:
   POST /api/me { name, pin }   -> { ok: true, name }        (this player is signed in here: makes the cookie, or renews it)
   POST /api/me { out: true }   -> { ok: true, name: null }  (nobody is: takes the cookie away)
   POST /api/me {}              -> { ok: true, name, pin }   (who was it? Both null without a cookie)
   - The site asks jurtu.com/api/me and not pocketarcade.net/api/me, because a browser doesn't keep another site's cookie. That
     needs the route jurtu.com/api/* in Cloudflare (README.md, "Keep players signed in"). Without it everything works as it did
     before there was a cookie.
   - The cookie is locked with a key that only this server has, so nobody can read the PIN in it. Scripts can't see it
     (HttpOnly), it only goes to /api/, and another website can't make a browser send it (SameSite).
   - The PIN is not checked here. One that was reset in the meantime is found out right after, when the device asks for its
     scores, just like one that is still saved in the browser. So this costs the database nothing. */
const ME = 'jurtu_me'; // What the cookie is called.
const ME_DAYS = 400; // As long as a browser will keep one. js/arcade.js renews it once a day when the player is here.
let meKey = null;
async function getMeKey(db) {
  if (meKey) return meKey;
  return (meKey = await crypto.subtle.importKey('raw', await getSecret(db, 'me'), 'AES-GCM', false, ['encrypt', 'decrypt']));
}
async function lockMe(db, me) {
  const iv = crypto.getRandomValues(new Uint8Array(12)); // New every time: this lock is only safe that way.
  const locked = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await getMeKey(db), new TextEncoder().encode(me.name + '|' + me.pin));
  return b64url([...iv, ...new Uint8Array(locked)]);
}
async function openMe(db, text) {
  try {
    const all = unb64url(text), open = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, await getMeKey(db), all.slice(12));
    const [name, pin] = new TextDecoder().decode(open).split('|');
    return { name, pin };
  } catch (e) { return null; } // Somebody changed it, or the key is a new one (the database was made again).
}
async function staySignedIn(db, body, cookies) {
  const had = (new RegExp('(?:^|; *)' + ME + '=([^;]+)').exec(cookies || '') || [])[1], asks = body.name === undefined && !body.out;
  let me = null;
  if (asks) me = had ? await openMe(db, had) : null;
  else if (!body.out) {
    me = { name: cleanName(body.name), pin: String(body.pin ?? '') };
    if (!me.name || !PIN.test(me.pin)) return json({ error: 'Bad request' }, 400);
  }
  const res = json({ ok: true, name: me && me.name, ...(asks && { pin: me && me.pin }) });
  if (me || had) res.headers.set('set-cookie', `${ME}=${me ? await lockMe(db, me) : ''}; Max-Age=${me ? ME_DAYS * 86400 : 0}; Path=/api/; Secure; HttpOnly; SameSite=Strict`);
  return res;
}

/* ---------- Plays ----------
   Counts how often each game is opened, so the front page can show the most played games first.
   A visitor counts once per game per day (the visitor hash changes every day anyway), so reloading can't push a game up.
   The two tables are made here the first time they are needed, so no SQL has to be run in the D1 Console for this. */
const PLAY_DAYS = 30; // The front page ranks games by plays in the last 30 days, so a newer game can catch up.
const KEEP_PLAYS = 90; // Older daily counts are deleted.
let playTables = false;
async function makePlayTables(db) {
  if (playTables) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS plays (game TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (game, day))'),
    db.prepare('CREATE TABLE IF NOT EXISTS played (who TEXT NOT NULL, game TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY (who, game, day))'),
  ]);
  playTables = true;
}
async function getPlays(db) {
  const text = await keep('plays', PLAYS_KEPT, async () => JSON.stringify(await readPlays(db)));
  // Browsers may keep this answer for 10 minutes, so going back to the front page doesn't ask the database every time.
  return new Response(text, {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=600' },
  });
}
async function readPlays(db) {
  await makePlayTables(db);
  await makeLikeTables(db);
  await makeTvTable(db);
  const since = dayOf(Date.now() - (PLAY_DAYS - 1) * 864e5);
  const weekFrom = dayOf(Date.now() - 6 * 864e5), lastFrom = dayOf(Date.now() - 13 * 864e5); // This week: today and the 6 days before.
  const ids = Object.keys(GAMES); // Asking for the games by name lets the database use the table's key (game, day) and not read every day it has.
  // One trip to the database for all three lists.
  const [played, thumbs, taped] = await db.batch([
    db.prepare('SELECT game, SUM(n) AS n, SUM(CASE WHEN day >= ? THEN n ELSE 0 END) AS w, SUM(CASE WHEN day >= ? AND day < ? THEN n ELSE 0 END) AS l FROM plays WHERE game IN (' + ids.map(() => '?').join(',') + ') AND day >= ? GROUP BY game')
      .bind(weekFrom, lastFrom, weekFrom, ...ids, since),
    db.prepare('SELECT game, n FROM liked WHERE n > 0'),
    // The runs Jurtu TV can show: at most about TV_RUNS per game. Only runs whose score is on that game's board, so a name
    // the owner bans or takes off the board is off the TV too (and its run is back when the score is put back).
    db.prepare(`SELECT t.game, t.day, t.name, t.score, t.at FROM tapes t ${TV_REAL}`),
  ]);
  const plays = {}, week = {}, lastweek = {};
  for (const r of played.results) {
    if (!GAMES[r.game]) continue;
    plays[r.game] = r.n;
    if (r.w) week[r.game] = r.w;
    if (r.l) lastweek[r.game] = r.l;
  }
  // Most liked first. With the same number of likes, the game that is played more goes first.
  const rows = thumbs.results.filter((r) => GAMES[r.game]).sort((a, b) => b.n - a.n || (plays[b.game] || 0) - (plays[a.game] || 0) || (a.game < b.game ? -1 : 1));
  const likes = {};
  for (const r of rows) if (r.n >= SHOW_LIKES) likes[r.game] = r.n; // A smaller number never leaves the server.
  return { days: PLAY_DAYS, plays, week, lastweek, liked: rows.map((r) => r.game), likes, tv: tvList(taped.results), tvcrown: await tvCrownList(db) };
}
async function addPlay(db, game, who) {
  if (!GAMES[game]) return json({ error: 'Unknown game' }, 400);
  await makePlayTables(db);
  const now = Date.now(), day = dayOf(now);
  const first = await db.prepare('INSERT INTO played (who, game, day) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(who, game, day).run();
  if (first.meta.changes) {
    const row = await db.prepare('INSERT INTO plays (game, day, n) VALUES (?, ?, 1) ON CONFLICT (game, day) DO UPDATE SET n = n + 1 RETURNING n').bind(game, day).first();
    // Tidying reads both tables from end to end, so it is only done at a game's first play of the day, not at every play
    // (the free plan counts every row read).
    if (row && row.n === 1) await makeAdminTables(db), await makeSaveTable(db), await makeTalkTables(db), await makeRunTables(db), await db.batch([
      db.prepare('DELETE FROM played WHERE day < ?').bind(dayOf(now - 864e5)),
      db.prepare('DELETE FROM plays WHERE day < ?').bind(dayOf(now - KEEP_PLAYS * 864e5)),
      db.prepare('DELETE FROM saves WHERE since < ?').bind(now - WINDOW),
      db.prepare('DELETE FROM bin WHERE gone < ?').bind(now - BIN_DAYS * 864e5),
      db.prepare('DELETE FROM oops WHERE day < ?').bind(dayOf(now - OOPS_DAYS * 864e5)),
      db.prepare('DELETE FROM oopsed WHERE day < ?').bind(day),
      oldTries(db, now),
      db.prepare('DELETE FROM runs WHERE at < ?').bind(now - RUN_KEPT),
      db.prepare('DELETE FROM held WHERE at < ?').bind(now - HELD_DAYS * 864e5),
      db.prepare('DROP TABLE IF EXISTS guesses'), // Wrong PINs were kept here until December 2026.
      ...oldTalks(db, now),
    ]);
  }
  return json({ ok: true });
}

/* ---------- Likes ----------
   A thumbs up for a game. The front page shows a "Most liked" row, and the number of likes only once a game has 100.
   - One like per device for each game. The device makes up a random id once and sends it with the like. Only a scrambled
     copy of it is kept, mixed with the game's id, so the table can't tell which games one device liked.
   - Table likes has one row per like. Table liked keeps the number for each game, so reading it costs a handful of rows
     however many likes there are (the free plan counts every row read).
   - Against cheating: likes only come from the site itself (checked for every POST). One internet address can add at
     most LIKES_A_DAY new likes to one game in a day, and send at most LIKE_ACTS likes and take-backs in a day (table
     likehits counts them), so nobody can use up the database's free writes by tapping the thumb forever. A whole school
     shares one address, so the numbers are not tiny; a like that is refused is sent again by the website another day.
   The three tables are made here the first time they are needed, like the plays tables. */
const SHOW_LIKES = 100; // The number of likes is a secret until a game has this many.
const LIKES_A_DAY = 40; // New likes for one game from one internet address in one day.
const LIKE_ACTS = 200; // Likes and take-backs from one internet address in one day, over all games.
const DEV = /^[A-Za-z0-9-]{16,64}$/;
let likeTables = false;
async function makeLikeTables(db) {
  if (likeTables) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS likes (game TEXT NOT NULL, dev TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (game, dev))'),
    db.prepare('CREATE INDEX IF NOT EXISTS likes_by_who ON likes (who, game)'),
    db.prepare('CREATE TABLE IF NOT EXISTS liked (game TEXT PRIMARY KEY, n INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS likehits (who TEXT PRIMARY KEY, day TEXT NOT NULL, n INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS likehits_by_day ON likehits (day)'),
  ]);
  likeTables = true;
}
async function setLike(db, body, who) {
  const game = body.game, on = body.on !== false;
  if (!GAMES[game] || !DEV.test(String(body.dev ?? ''))) return json({ error: 'Bad request' }, 400);
  await makeLikeTables(db);
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('like|' + game + '|' + body.dev));
  const dev = [...new Uint8Array(bytes)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
  const now = Date.now(), day = dayOf(now);
  // All in one batch, which the database does in one go: the limits are looked at in the same step that writes the like, so
  // they also hold for likes sent at the same moment, and a like and the game's number always go together.
  // who is a scrambled copy of the internet address that changes every day, so both numbers are today's.
  // wish: this really changes something. Only then does it count against today's LIKE_ACTS (n stops one above it: too many).
  const there = 'EXISTS (SELECT 1 FROM likes WHERE game = ?1 AND dev = ?2)';
  const wish = on ? `NOT ${there} AND (SELECT COUNT(*) FROM likes WHERE who = ?3 AND game = ?1) < ${LIKES_A_DAY}` : there;
  const may = `${wish} AND (SELECT n FROM likehits WHERE who = ?3) <= ${LIKE_ACTS}`;
  const [seen, , , done, , now2] = await db.batch([
    db.prepare('SELECT 1 AS yes FROM likehits WHERE who = ?').bind(who),
    db.prepare(`INSERT INTO likehits (who, day, n) SELECT ?3, ?4, 1 WHERE ${wish} ON CONFLICT (who) DO UPDATE SET n = n + 1 WHERE likehits.n <= ${LIKE_ACTS}`).bind(game, dev, who, day),
    on ? db.prepare(`INSERT INTO liked (game, n) SELECT ?1, 1 WHERE ${may} ON CONFLICT (game) DO UPDATE SET n = n + 1`).bind(game, dev, who)
      : db.prepare(`UPDATE liked SET n = MAX(0, n - 1) WHERE game = ?1 AND ${may}`).bind(game, dev, who),
    on ? db.prepare(`INSERT INTO likes (game, dev, who, at) SELECT ?1, ?2, ?3, ?4 WHERE ${may}`).bind(game, dev, who, now)
      : db.prepare(`DELETE FROM likes WHERE game = ?1 AND dev = ?2 AND ${may}`).bind(game, dev, who),
    db.prepare('DELETE FROM likehits WHERE day < ?').bind(day),
    db.prepare('SELECT 1 AS yes FROM likes WHERE game = ? AND dev = ?').bind(game, dev),
  ]);
  if (done.meta.changes) {
    // who is only needed for today's limit, so it is wiped from older likes: nothing about an address is kept with a
    // like. It is done at a visitor's first like of the day, some at a time, so it never costs much.
    if (!seen.results[0]) await db.prepare("UPDATE likes SET who = '' WHERE rowid IN (SELECT rowid FROM likes WHERE who > '' AND at < ? LIMIT 500)").bind(Date.parse(day)).run();
    changed('plays'); // The likes go out with the play counts.
  } else if (on !== !!now2.results[0]) return json({ error: 'Too many likes from here today. Yours is kept on your device and sent again later.' }, 429);
  return json({ ok: true, on });
}

/* ---------- News ----------
   The newest records, for the strip of moving text along the bottom of the front page (js/ticker.js): "OLIVER just set
   a new Snake record". Nothing new is saved for it. Table best already holds each name's best score in every game and
   when it was set (at), so the news is read straight from the boards:
   - every board's top 10, each with its place (rank) and when the score was set;
   - of all those, the NEWS newest are sent, plus every board's number 1 (the record holder), however old.
   So only names that are on a top 10 anyway are ever sent. Games without a board (noBoard, or max 0) are left out.
   It is one trip to the database that reads at most 10 rows per board, whatever the number of players.
   now is the server's clock, so the website can say "5 min ago" without trusting the clock of the phone.
   crowns tells whom a game's champion took the crown from ("Crowns" further down), so the strip can say "TEDDA just
   took the Snake crown from OLIVER" instead of "set a new Snake record". It is only sent while it is still the news:
   the champion is still number 1 with the very score that took the crown, and the old champion is still on the
   top 10 (so no name is sent here that the board doesn't show anyway). */
const NEWS = 16; // The newest top 10 scores that are sent (the record holders come on top of that).
async function getNews(db) {
  const { news, crowns } = await keep('news', NEWS_KEPT, () => readNews(db));
  // Browsers may keep this answer for 20 seconds, so reloading the front page over and over doesn't ask the server every time.
  return new Response(JSON.stringify({ now: Date.now(), news, crowns }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=20' },
  });
}
async function readNews(db) {
  const ids = Object.keys(GAMES).filter((g) => GAMES[g].max > 0 && !GAMES[g].noBoard && /^[a-z]+$/.test(g));
  // One small SELECT per board, all sent to the database in one go (a batch counts as one question).
  // They must NOT be glued together with UNION ALL: Cloudflare's database allows at most 5 SELECTs in one statement
  // and answers "too many terms in compound SELECT" for more, which took the whole address down (error 1101).
  const lists = await db.batch(ids.map((g) => db.prepare(`SELECT name, score, at FROM best WHERE game = ? ORDER BY score ${GAMES[g].lowerWins ? 'ASC' : 'DESC'}, at ASC LIMIT ${TOP}`).bind(g)));
  const all = [];
  ids.forEach((g, n) => {
    const low = GAMES[g].lowerWins;
    ((lists[n] && lists[n].results) || [])
      .sort((a, b) => (low ? a.score - b.score : b.score - a.score) || a.at - b.at)
      .forEach((r, i) => all.push({ game: g, name: r.name, score: r.score, rank: i + 1, at: r.at }));
  });
  all.sort((a, b) => b.at - a.at);
  const news = all.filter((r, i) => i < NEWS || r.rank === 1);
  const crowns = [];
  for (const g of CROWNS) {
    try {
      const top = all.find((r) => r.game === g && r.rank === 1);
      if (!top) continue;
      const c = await db.prepare('SELECT at, name, score, was FROM crowns WHERE game = ? ORDER BY at DESC LIMIT 1').bind(g).first();
      if (c && c.name === top.name && c.score === top.score && c.was !== c.name && all.some((r) => r.game === g && r.name === c.was)) crowns.push({ game: g, name: c.name, score: c.score, at: c.at, from: c.was });
    } catch (e) { /* No crown has changed hands yet (the table isn't there), or it can't be read: the news goes out without. */ }
  }
  return { news, crowns };
}

/* ---------- Profiles ----------
   Lets a player's best scores, streak, badges and Fishing book follow their name and PIN to every phone and computer.
   The website keeps them on each device (localStorage) and merges them with this copy: on page load, after typing the
   name and PIN, and after each game. The merging is done by the website (js/arcade.js, "Your scores on every device"),
   so this only keeps one copy per name and hands it back.
   POST /api/profile { name, pin }        -> { ok, name, data, best, lower }   data: the saved copy (or null)
   POST /api/profile { name, pin, data }  -> the same, after saving data as the new copy
   best is { game: score } from the all-time board, and lower lists the games where fewer is better.
   The table is made here the first time it's needed, so no SQL has to be run in the D1 Console for this. */
// A new copy never takes anything away: every badge, fish and day stays, a count or a best only gets better, and the streak that
// was played last counts. So somebody who gets into a name can't wipe what its player has. js/arcade.js merges the same way
// (mergeProgress() and mergeBest()): change both together.
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o), listOf = (l) => (Array.isArray(l) ? l : []);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
function mergeCopies(a, b, now) { // a: the new copy, b: the one that is saved.
  if (!isObj(b)) return a;
  const low = (k) => k === 'gp' || !!(GAMES[k] && GAMES[k].lowerWins), best = Object.assign({}, isObj(b.best) ? b.best : {});
  for (const [k, v] of Object.entries(isObj(a.best) ? a.best : {})) if (typeof v === 'number' && (typeof best[k] !== 'number' || (low(k) ? v < best[k] : v > best[k]))) best[k] = v;
  const p = isObj(a.progress) ? a.progress : {}, q = isObj(b.progress) ? b.progress : {}, out = Object.assign({}, q, p);
  const sp = isObj(p.streak) ? p.streak : {}, sq = isObj(q.streak) ? q.streak : {}, max = dayOf(now + 2 * 864e5);
  const real = (d) => (String(d || '') <= max ? String(d || '') : ''), lp = real(sp.last), lq = real(sq.last);
  const s = lp > lq ? sp : lq > lp ? sq : num(sp.n) >= num(sq.n) ? sp : sq, o = s === sp ? sq : sp;
  const dayNo = (d) => Math.round(Date.parse(d + 'T12:00:00Z') / 864e5), gap = dayNo(real(s.last)) - dayNo(real(o.last));
  const n = gap >= 0 && gap <= num(s.n) ? Math.max(num(s.n), num(o.n) + gap) : num(s.n);
  out.streak = { n, best: Math.max(num(sp.best), num(sq.best), n), last: real(s.last) };
  for (const k of ['total', 'bests', 'words', 'saved', 'sent', 'beat']) out[k] = Math.max(num(p[k]), num(q[k]));
  out.played = {};
  for (const m of [p.played, q.played]) if (isObj(m)) for (const [k, v] of Object.entries(m)) out.played[k] = Math.max(out.played[k] || 0, num(v));
  out.flags = Object.assign({}, isObj(q.flags) ? q.flags : {}, isObj(p.flags) ? p.flags : {});
  for (const k in q.flags) if (q.flags[k] && !out.flags[k]) out.flags[k] = q.flags[k];
  out.badges = {}; // Each badge keeps the day it was first earned.
  for (const m of [p.badges, q.badges]) if (isObj(m)) for (const [k, v] of Object.entries(m)) { const t = num(v); if (t && (!out.badges[k] || t < out.badges[k])) out.badges[k] = t; }
  for (const k of ['dailyDays', 'ladderDays']) out[k] = [...new Set([...listOf(p[k]), ...listOf(q[k])].map(String))].sort().slice(-400);
  return Object.assign({}, b, a, { best, progress: out, fish: [...new Set([...listOf(a.fish), ...listOf(b.fish)].filter((f) => typeof f === 'string'))] });
}
const PROFILE_MAX = 20000; // Letters in one saved copy. A busy player's is about 3000. With every badge and more than a year of Daily Challenges it is about 15000.
let profileTable = false;
async function profile(db, body, who) {
  const name = cleanName(body.name);
  if (!name) return json({ error: 'Type a name first (A-Z, 0-9).' }, 400);
  const me = await loginOnly(db, name, body.pin, who);
  if (me.error) return json({ error: me.error, taken: !!me.taken }, me.status);
  if (!profileTable) {
    await db.prepare('CREATE TABLE IF NOT EXISTS profiles (name TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL)').run();
    profileTable = true;
  }
  let data = null;
  if (body.data !== undefined && body.data !== null) {
    if (typeof body.data !== 'object' || Array.isArray(body.data)) return json({ error: 'Bad request' }, 400);
    if (JSON.stringify(body.data).length > PROFILE_MAX) return json({ error: 'Too much to save.' }, 413);
    if (!await maySave(db, 'copy ' + who, Date.now(), COPY_LIMIT)) return json({ error: 'Slow down! Try again in a few minutes.' }, 429);
    const old = await db.prepare('SELECT data FROM profiles WHERE name = ?').bind(name).first();
    let was = null; try { was = old && JSON.parse(old.data); } catch (e) {}
    data = mergeCopies(body.data, was, Date.now());
    const text = JSON.stringify(data);
    if (text.length > PROFILE_MAX) return json({ error: 'Too much to save.' }, 413); // What is saved stays.
    if (!old || text !== old.data) await db.prepare('INSERT INTO profiles (name, data, at) VALUES (?, ?, ?) ON CONFLICT (name) DO UPDATE SET data = excluded.data, at = excluded.at')
      .bind(name, text, Date.now()).run();
  } else {
    const row = await db.prepare('SELECT data FROM profiles WHERE name = ?').bind(name).first();
    try { data = row ? JSON.parse(row.data) : null; } catch (e) { data = null; }
  }
  // The games are listed because the key of table best is (game, name): with only the name the database would have to read
  // every score of every player, and this is asked on every page load.
  const best = {}, ids = Object.keys(GAMES);
  const { results } = await db.prepare(`SELECT game, score FROM best WHERE game IN (${ids.map(() => '?').join(',')}) AND name = ?`).bind(...ids, name).all();
  for (const r of results) if (GAMES[r.game]) best[r.game] = r.score;
  const lower = ids.filter((g) => GAMES[g].lowerWins);
  return json({ ok: true, name, data, best, lower, pic: await picOf(db, name) });
}

/* ---------- Jurtu TV ----------
   The screen on the front page (js/tv.js) plays the best runs of the day back. A run is saved as a "tape": not video,
   but the keys and taps of the player and how long every frame took, a few thousand letters. The website plays a tape
   back through the game's own code and only shows it if it ends with the score it claims. So a made-up score is never
   shown, and this server doesn't have to understand tapes: it keeps them and hands them out.
   A run only counts here (is listed, and takes one of the day's places) when its score is on the game's board too: the name's
   best there is at least the run's score. Otherwise three made-up runs with a top score would fill the day's places, and
   no real run would get on. The run and its score arrive apart, in any order and mostly within a second or two, so a
   run whose score is not there (yet) waits: it is kept but not listed, and counts from the moment its score is saved.
   - Only for the games marked tv: true in GAMES (Snake, Sleigh Ride, Ski Runner), and only with a leaderboard name
     and its PIN.
   - Table tapes keeps one tape per name per game per day (that name's best run of the day), for at most TV_KEEP names
     per game per day: the best ones. Of each game the newest TV_RUNS runs stay, however old, and older ones are
     deleted as new tapes of that game come in, so the table stays small. The TV needs the older runs for the days
     nobody plays: it then shows another one of them each day (js/tv.js, "A different run every day"). And once a
     player has a run of a game, the TV never goes back to the demo run by the bot.
   - The front page gets the list of runs with GET /api/plays, and one tape when its channel comes on.
   The tables are made here the first time they are needed, so no SQL has to be run in the D1 Console for this.
   Only runs of names that are on the game's board are listed, so Remove and Ban on the admin page take them off the TV.
   To take off only a run: DELETE FROM tapes WHERE game = 'snake' AND name = 'BADNAME'; in the D1 Console
   (and DELETE FROM crowntapes WHERE name = 'BADNAME'; if it is the run that won a crown, see "The crown's run"). */
const TV_KEEP = 3; // Runs kept per game per day. The second and third are shown if the best can't be played on a device.
const TV_RUNS = 30; // Runs kept per game, the newest days first: on days nobody plays, the TV shows a different one of these each day.
const TV_WAIT = 10; // Runs kept per game that wait for their score, the newest ones. Runs of a name that was taken off the board are among them.
const TAPE_MAX = 120000; // Letters in one tape. Two minutes of Snake is 1,500 to 9,000, so this is a run of half an hour.
const DEMO_SEEDS = [89602448, 1547643287, 3265421530, 3918051338]; // The dice of the runs in tv/demo.json, and of the one it had before.
const TV_LIMIT = 30; // Tapes one visitor can get onto the TV in 10 minutes.
let tvTable = false;
async function makeTvTable(db) {
  if (tvTable) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS tapes (game TEXT NOT NULL, day TEXT NOT NULL, name TEXT NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL, tape TEXT NOT NULL, PRIMARY KEY (game, day, name))'),
    db.prepare('CREATE TABLE IF NOT EXISTS tapehits (who TEXT NOT NULL, at INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS crowntapes (game TEXT PRIMARY KEY, name TEXT NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL, was TEXT NOT NULL, tape TEXT NOT NULL)'),
  ]);
  tvTable = true;
}
const tvOrder = (game) => (GAMES[game].lowerWins ? 'ASC' : 'DESC');
// Put after "FROM tapes t": only the runs whose score is on the board. After "FROM tapes t LEFT" the others come along with an
// empty b.name. (Every game on TV counts up. For one where fewer is better the <= has to be turned round.)
const TV_REAL = 'JOIN best b ON b.game = t.game AND b.name = t.name AND t.score <= b.score';
// For the front page: each game's runs, the newest day first and the best run of a day first.
function tvList(rows) {
  const games = {};
  for (const r of rows) if (GAMES[r.game] && GAMES[r.game].tv) (games[r.game] = games[r.game] || []).push(r);
  return Object.keys(games).flatMap((game) => {
    const low = GAMES[game].lowerWins;
    return games[game].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : (low ? a.score - b.score : b.score - a.score) || a.at - b.at)).slice(0, TV_RUNS);
  });
}
async function getTape(db, url) {
  const game = url.searchParams.get('game'), crown = !!url.searchParams.get('crown');
  let day = url.searchParams.get('day') || '', name = cleanName(url.searchParams.get('name'));
  if (!GAMES[game] || !GAMES[game].tv || (!crown && (!/^\d{4}-\d\d-\d\d$/.test(day) || !name))) return json({ error: 'Bad request' }, 400);
  await makeTvTable(db);
  let row = null;
  if (crown) {
    // The run that won the crown: only handed out while the one who won it is still number 1.
    try {
      const top = await champion(db, game);
      row = top ? await db.prepare('SELECT name, score, at, tape FROM crowntapes WHERE game = ?').bind(game).first() : null;
      if (row && row.name !== top.name) row = null;
    } catch (e) { row = null; }
    if (row) { day = 'crown'; name = row.name; }
  } else row = await db.prepare(`SELECT t.score, t.at, t.tape FROM tapes t ${TV_REAL} WHERE t.game = ? AND t.day = ? AND t.name = ?`).bind(game, day, name).first();
  if (!row) return json({ error: 'Not found' }, 404);
  let tape = null;
  try { tape = JSON.parse(row.tape); } catch (e) { return json({ error: 'Not found' }, 404); }
  // The website asks for a run with its score in the address, so a browser may keep this answer for an hour.
  return new Response(JSON.stringify({ game, day, name, score: row.score, at: row.at, tape }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  });
}
async function addTape(db, body, who) {
  const rules = GAMES[body.game], name = cleanName(body.name), score = Number(body.score), tape = body.tape;
  if (!rules || !rules.tv || !name || !Number.isInteger(score) || score < (rules.min ?? 1) || score > rules.max) return json({ error: 'Invalid run' }, 400);
  // What can be checked here: it is a tape of this game with this score, of a sane length. Whether the run is real is
  // checked by every browser that plays it.
  if (!tape || typeof tape !== 'object' || Array.isArray(tape) || tape.v !== 1 || tape.g !== body.game || tape.score !== score
    || !Number.isInteger(tape.n) || tape.n < 30 || typeof tape.f !== 'string' || typeof tape.e !== 'string') return json({ error: 'Invalid run' }, 400);
  // Every run has dice of its own (seed), and a run only plays back with the right ones. So a copy of somebody else's run has the
  // same seed. The bot's demo runs are in a public file.
  if (!Number.isInteger(tape.seed) || tape.seed < 0 || tape.seed > 4294967295 || DEMO_SEEDS.includes(tape.seed)) return json({ error: 'Invalid run' }, 400);
  const text = JSON.stringify(tape);
  if (text.length > TAPE_MAX) return json({ error: 'That run is too long for the TV.' }, 413);
  const me = await loginOnly(db, name, body.pin, who);
  if (me.error) return json({ error: me.error, taken: !!me.taken }, me.status);
  await makeTvTable(db);
  const now = Date.now(), day = dayOf(now), game = body.game;
  // The day's best runs, for the answer too. This name's own run is in it also when its score is still on the way.
  const best = `SELECT t.name, t.score, t.at FROM tapes t LEFT ${TV_REAL}
    WHERE t.game = ? AND t.day = ? AND (b.name IS NOT NULL OR t.name = ?) ORDER BY t.score ${tvOrder(game)}, t.at ASC LIMIT ${TV_KEEP}`;
  const [hits, mine, top, copy] = await db.batch([
    db.prepare('SELECT COUNT(*) AS n FROM tapehits WHERE who = ? AND at > ?').bind(who, now - WINDOW),
    db.prepare('SELECT score FROM tapes WHERE game = ? AND day = ? AND name = ?').bind(game, day, name),
    db.prepare(best).bind(game, day, name),
    db.prepare(`SELECT 1 AS yes FROM tapes WHERE game = ?1 AND json_extract(tape, '$.seed') = ?2 AND (name != ?3 OR day != ?4)
      UNION ALL SELECT 1 FROM crowntapes WHERE game = ?1 AND json_extract(tape, '$.seed') = ?2 AND name != ?3 LIMIT 1`).bind(game, tape.seed, name, day),
  ]);
  if (copy.results[0]) return json({ error: 'Invalid run' }, 400); // Somebody else's run.
  if (hits.results[0].n >= TV_LIMIT) return json({ error: 'Slow down! Try again in a few minutes.' }, 429);
  const beats = (a, b) => (rules.lowerWins ? a < b : a > b);
  const own = mine.results[0], others = top.results.filter((r) => r.name !== name);
  // Kept if it beats this name's own run of today, and there is room or it beats the last one of the others.
  const on = (!own || beats(score, own.score)) && (others.length < TV_KEEP || beats(score, others[others.length - 1].score));
  if (!on) return json({ ok: true, on, day, top: top.results });
  // The limit and the score that is there are looked at again in the step that writes, for runs that arrive at the same moment.
  const room = `(SELECT COUNT(*) FROM tapehits WHERE who = ?1 AND at > ?2) < ${TV_LIMIT}`;
  const done = await db.batch([
    db.prepare(`INSERT INTO tapes (game, day, name, score, at, tape) SELECT ?3, ?4, ?5, ?6, ?7, ?8 WHERE ${room}
      ON CONFLICT (game, day, name) DO UPDATE SET score = excluded.score, at = excluded.at, tape = excluded.tape WHERE excluded.score ${rules.lowerWins ? '<' : '>'} tapes.score`).bind(who, now - WINDOW, game, day, name, score, now, text),
    db.prepare(`INSERT INTO tapehits (who, at) SELECT ?1, ?3 WHERE ${room}`).bind(who, now - WINDOW, now),
    db.prepare('DELETE FROM tapehits WHERE at < ?').bind(now - WINDOW),
    // The day's runs after the best TV_KEEP, and the waiting runs after the newest TV_WAIT. (LIMIT -1 OFFSET 3: all but the first 3.)
    db.prepare(`DELETE FROM tapes WHERE game = ?1 AND day = ?2 AND name IN
      (SELECT t.name FROM tapes t ${TV_REAL} WHERE t.game = ?1 AND t.day = ?2 ORDER BY t.score ${tvOrder(game)}, t.at ASC LIMIT -1 OFFSET ${TV_KEEP})`).bind(game, day),
    db.prepare(`DELETE FROM tapes WHERE game = ?1 AND rowid IN
      (SELECT t.rowid FROM tapes t LEFT ${TV_REAL} WHERE t.game = ?1 AND b.name IS NULL ORDER BY t.at DESC LIMIT -1 OFFSET ${TV_WAIT})`).bind(game),
    // Days before the one that holds this game's TV_RUNS-th newest run. With fewer runs than that there is no such day, and nothing goes.
    db.prepare(`DELETE FROM tapes WHERE game = ?1 AND day < (SELECT t.day FROM tapes t ${TV_REAL} WHERE t.game = ?1 ORDER BY t.day DESC LIMIT 1 OFFSET ?2)`).bind(game, TV_RUNS - 1),
    db.prepare(best).bind(game, day, name),
  ]);
  if (!done[0].meta.changes) { // A better run of the same player came in at the same moment, or the limit was reached.
    const list = done[done.length - 1].results, better = list.some((r) => r.name === name && !beats(score, r.score));
    return better ? json({ ok: true, on: false, day, top: list }) : json({ error: 'Slow down! Try again in a few minutes.' }, 429);
  }
  await keepCrownTape(db, game, name, score); // Was this the run that just won the crown? ("The crown's run" below.)
  changed('plays'); // The list of runs goes out with the play counts.
  return json({ ok: true, on, day, top: done[done.length - 1].results });
}

/* ---------- The crown's run ----------
   Jurtu TV also shows the run that won a game's crown (see "Crowns" below), not only the best runs of the day:
   "The run that took the crown from OLIVER". The day's runs are deleted in time, so that one run is copied to a
   table of its own (crowntapes, one row per game) and stays there until a later champion's run takes its place.
   - The score and the run arrive apart (POST /api/scores, then POST /api/tv a moment later, or the other way round),
     so this is tried from both: whichever comes second finds the other and makes the copy.
   - It is only copied when the run has exactly the score that took the crown. A champion who beats their own record
     later keeps the crown, and the TV keeps showing the run that won it.
   - When the crown changes hands the old row is not shown any more, and the next champion's run takes its place. If that
     run never arrives (no run is recorded on some devices), the TV simply has no crown run until the next change.
   - GET /api/plays lists it (tvcrown) only while its name is number 1, and names the old champion (was) only while
     that name is on the top 10. So nothing is shown that the board doesn't show: a name taken off the board is gone
     from here too.
   Nothing in here can stop a score or a run from being saved. */
async function keepCrownTape(db, game, name, score, changed) {
  if (!CROWNS.includes(game) || !GAMES[game].tv) return;
  try {
    await makeTvTable(db);
    if (changed) await db.prepare('DELETE FROM crowntapes WHERE game = ? AND name = ?').bind(game, name).run(); // A new champion's own old run is history. Another champion's stays: it is only shown while that player is #1.
    const c = await db.prepare('SELECT at, name, score, was FROM crowns WHERE game = ? ORDER BY at DESC LIMIT 1').bind(game).first();
    if (!c || c.name !== name || c.score !== score) return;
    const run = await db.prepare('SELECT tape FROM tapes WHERE game = ? AND name = ? AND score = ? ORDER BY day DESC LIMIT 1').bind(game, name, score).first();
    if (!run) return;
    await db.prepare('INSERT OR REPLACE INTO crowntapes (game, name, score, at, was, tape) VALUES (?, ?, ?, ?, ?, ?)').bind(game, name, score, c.at, c.was, run.tape).run();
  } catch (e) { /* No crown has changed hands yet, or a table can't be read: no crown run, nothing else is touched. */ }
}
// For the front page (GET /api/plays): the crown runs that can be shown, [{ game, name, score, at, was }].
async function tvCrownList(db) {
  const out = [];
  try {
    const games = CROWNS.filter((g) => GAMES[g] && GAMES[g].tv);
    if (!games.length) return out;
    // One trip to the database: the crown runs, and the top 10 names of each game with a crown.
    const [runs, ...tops] = await db.batch([
      db.prepare('SELECT game, name, score, at, was FROM crowntapes'),
      ...games.map((g) => db.prepare(`SELECT name FROM best WHERE game = ? ORDER BY score ${GAMES[g].lowerWins ? 'ASC' : 'DESC'}, at ASC LIMIT ${TOP}`).bind(g)),
    ]);
    for (const r of runs.results) {
      const i = games.indexOf(r.game), names = i < 0 ? [] : tops[i].results.map((x) => x.name);
      if (names[0] !== r.name) continue; // Not the champion any more, or taken off the board.
      out.push({ game: r.game, name: r.name, score: r.score, at: r.at, was: names.includes(r.was) ? r.was : '' });
    }
  } catch (e) { /* The play counts, likes and the day's runs go out without it. */ }
  return out;
}

/* ---------- Crowns ----------
   The number 1 of a game's board is that game's world champion: the game shows "OLIVER er heimsmeistari í Snake" with
   a crown (js/crown.js on the website). Only the games in CROWNS have one. For now that is Snake.
   Who wears the crown needs nothing saved: it is simply the top of the board. What is saved here is every time the
   crown changes hands (table crowns: who took it, with what score, from whom), so that
   - the old champion can be told "You lost your crown" the next time they open the site, on any phone or computer
     (the lost: { at } in the answers to /api/scores), and
   - the record strip can tell about it ("TEDDA just took the Snake crown from OLIVER": the crowns in the answer of
     /api/news, see "News" above), and Jurtu TV can show the run that won it ("The crown's run" above).
   A champion who beats their own record keeps the crown: nothing changes hands, so nothing is saved.
   Only the last CROWN_KEEP changes of a game are kept. The table is made here the first time it is needed.
   Nothing in here can stop a score from being saved: if the crown part fails, the board is answered without it. */
const CROWNS = ['snake'];
const CROWN_KEEP = 20; // Crown changes remembered for each game.
let crownTable = false;
async function makeCrownTable(db) {
  if (crownTable) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS crowns (game TEXT NOT NULL, at INTEGER NOT NULL, name TEXT NOT NULL, score INTEGER NOT NULL, was TEXT NOT NULL, was_score INTEGER NOT NULL, PRIMARY KEY (game, at))').run();
  crownTable = true;
}
// Who wears a game's crown right now: { name, score }, or null for an empty board or a game without a crown.
async function champion(db, game) {
  if (!CROWNS.includes(game)) return null;
  try {
    return await db.prepare(`SELECT name, score FROM best WHERE game = ? ORDER BY score ${GAMES[game].lowerWins ? 'ASC' : 'DESC'}, at ASC LIMIT 1`).bind(game).first();
  } catch (e) { return null; }
}
// Adds the crown part to a board's answer (out) for the player called name.
// before: who wore the crown just before name's score was saved (only after a POST).
async function crowned(db, game, name, out, before) {
  if (!CROWNS.includes(game)) return out;
  try {
    const top = out.scores[0];
    const took = !!top && !!before && top.name === name && before.name !== name; // This score took the crown from someone else.
    const other = !!top && !!name && top.name !== name; // name is not the champion: did they lose the crown?
    if (!took && !other) return out;
    await makeCrownTable(db);
    if (took) {
      await db.batch([
        db.prepare('INSERT OR REPLACE INTO crowns (game, at, name, score, was, was_score) VALUES (?, ?, ?, ?, ?, ?)').bind(game, Date.now(), name, top.score, before.name, before.score),
        db.prepare('DELETE FROM crowns WHERE game = ? AND at NOT IN (SELECT at FROM crowns WHERE game = ? ORDER BY at DESC LIMIT ?)').bind(game, game, CROWN_KEEP),
      ]);
      await keepCrownTape(db, game, name, top.score, true); // Jurtu TV keeps the run that won it ("The crown's run" above).
    }
    // The newest time they lost it counts. (Once they win it back they are number 1 again and this is skipped.)
    if (other) {
      const row = await db.prepare('SELECT at FROM crowns WHERE game = ? AND was = ? ORDER BY at DESC LIMIT 1').bind(game, name).first();
      if (row) out.lost = { at: row.at };
    }
  } catch (e) { /* The board itself is fine: answer without the crown part. */ }
  return out;
}

export default {
  // Lets jurtu.com read the answers, even though the Worker lives on pocketarcade.net.
  async fetch(request, env, ctx) {
    const origin = request.headers.get('origin');
    const cors = SITES.includes(origin)
      ? { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', vary: 'Origin' }
      : { vary: 'Origin' };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    // Five addresses have their own part at the end of this file: POST /api/oops (a game crashed, see "Crashes"),
    // POST /api/here (a page is open, see "On the site right now"), POST /api/admin (the owner's admin page, see "Admin"),
    // /api/talk (private messages to the owner, see "Talk to Jurtu") and /api/rivals (a match between two friends, see
    // "Jurtu Rivals"). Everything else is in handle() below.
    const path = new URL(request.url).pathname;
    let res;
    try {
      res = tooFast(request) ? json({ error: 'Slow down! Try again in a few minutes.' }, 429) : await (path === '/api/admin' ? admin(request, env, ctx) : path === '/api/talk' ? talk(request, env) : path === '/api/rivals' ? rivals(request, env) : path === '/api/oops' ? oops(request, env) : path === '/api/here' ? here(request, env) : handle(request, env));
    } catch (e) {
      // Something went wrong that nothing further down expected. Without this the visitor gets Cloudflare's own
      // "Error 1101" page, which the website can't read. The error is in the Worker's log in Cloudflare.
      console.error(path, e && (e.stack || e.message || e));
      res = json({ error: 'Server error' }, 500);
    }
    for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
    return res;
  },
};

/* ---------- How often one visitor can save ----------
   Table saves has one row per visitor: how many scores they sent (n) in the WINDOW that started at since (and one more, with
   'copy ' in front, for how many times their profile was saved). So a save reads
   and writes one small row, however busy the visitor is. (Until December 2026 every score had a row of its own in table
   hits, and all of them were read again at every save. The free plan counts every row.)
   A score over the limit writes nothing. Old rows go once a day (addPlay()). The table is made here the first time. */
let saveTable = false;
async function makeSaveTable(db) {
  if (saveTable) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS saves (who TEXT PRIMARY KEY, since INTEGER NOT NULL, n INTEGER NOT NULL)').run();
  await db.prepare('DELETE FROM hits').run().catch(() => {}); // What was left in the old table. (A new database doesn't have it.)
  saveTable = true;
}
async function maySave(db, who, now, most = LIMIT) {
  await makeSaveTable(db);
  const row = await db.prepare(`INSERT INTO saves (who, since, n) VALUES (?1, ?2, 1) ON CONFLICT (who) DO UPDATE SET
    n = CASE WHEN saves.since <= ?3 THEN 1 ELSE saves.n + 1 END, since = CASE WHEN saves.since <= ?3 THEN ?2 ELSE saves.since END
    WHERE saves.since <= ?3 OR saves.n < ${most} RETURNING n`).bind(who, now, now - WINDOW).first();
  return !!row; // No row: nothing was changed, because the limit is reached.
}

async function handle(request, env) {
  const url = new URL(request.url);
  const isName = url.pathname === '/api/name';
  const isPlays = url.pathname === '/api/plays';
  const isProfile = url.pathname === '/api/profile';
  const isLikes = url.pathname === '/api/likes';
  const isTv = url.pathname === '/api/tv';
  const isNews = url.pathname === '/api/news';
  const isRun = url.pathname === '/api/run';
  const isMe = url.pathname === '/api/me';
  if (url.pathname !== '/api/scores' && !isName && !isPlays && !isProfile && !isLikes && !isTv && !isNews && !isRun && !isMe) return json({ error: 'Not found' }, 404);
  if (isPlays && request.method === 'GET') return getPlays(env.DB);
  if (isTv && request.method === 'GET') return getTape(env.DB, url);
  if (isNews) return request.method === 'GET' ? getNews(env.DB) : json({ error: 'Method not allowed' }, 405);

  if (request.method === 'GET' && !isName && !isProfile && !isLikes && !isRun && !isMe) {
    const game = url.searchParams.get('game');
    if (!GAMES[game]) return json({ error: 'Unknown game' }, 400);
    const asker = cleanName(url.searchParams.get('name'));
    return json(await crowned(env.DB, game, asker, Object.assign({ all: true }, await board(env.DB, game, asker))));
  }

  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  // Scores only come from the site itself. (A determined cheater can fake this; it stops casual abuse.)
  if (!SITES.includes(request.headers.get('origin'))) return json({ error: 'Forbidden' }, 403);

  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'Bad request' }, 400); }
  if (!body || typeof body !== 'object') return json({ error: 'Bad request' }, 400);
  if (['game', 'name', 'was', 'mid', 'pin', 'score', 'dev'].some((k) => body[k] !== null && typeof body[k] === 'object')) return json({ error: 'Bad request' }, 400);
  if (isRun) return startRun(env.DB, body.game);
  if (isMe) return staySignedIn(env.DB, body, request.headers.get('cookie'));
  const now = Date.now();
  const who = await visitor(request, env);
  if (isPlays) return addPlay(env.DB, body.game, who);
  if (isLikes) return setLike(env.DB, body, who);
  if (isTv) return addTape(env.DB, body, who);
  if (isProfile) return profile(env.DB, body, who);
  if (isName) {
    const found = await nameOf(env.DB, body, who), name = found.name;
    if (found.error) return json({ error: found.error, taken: !!found.taken }, found.status);
    if (!name) return json({ error: 'Type a name first (A-Z, 0-9).' }, 400);
    const r = await login(env.DB, name, body.pin, who);
    if (r.error) return json({ error: r.error, taken: !!r.taken }, r.status);
    return json({ ok: true, name, created: r.created });
  }
  const rules = GAMES[body.game];
  const score = Number(body.score);
  if (!rules || !Number.isInteger(score) || score < (rules.min ?? 1) || score > rules.max) return json({ error: 'Invalid score' }, 400);
  const found = await nameOf(env.DB, body, who), name = found.name;
  if (found.error) return json({ error: found.error, taken: !!found.taken }, found.status);
  if (!name) return json({ error: 'Invalid score' }, 400);
  const me = await (body.auto ? loginOnly : login)(env.DB, name, body.pin, who); // auto: the device sends it by itself.
  if (me.error) return json({ error: me.error, taken: !!me.taken }, me.status);

  if (!await maySave(env.DB, who, now)) return json({ error: 'Slow down! Try again in a few minutes.' }, 429);

  // Was it made in a real game? If not, and it would be in the top 10, it waits for the owner ("Real games only" above).
  await makeRunTables(env.DB);
  const own = await env.DB.prepare('SELECT score FROM best WHERE game = ? AND name = ?').bind(body.game, name).first();
  const better = !own || (rules.lowerWins ? score < own.score : score > own.score);
  const real = better ? await realRun(env.DB, body, name, score, own && own.score, now) : {};
  if (real.why) {
    const { n } = await env.DB.prepare(`SELECT COUNT(*) AS n FROM (SELECT 1 FROM best WHERE game = ?1 AND name != ?2 AND score ${rules.lowerWins ? '<=' : '>='} ?3 LIMIT ${TOP})`).bind(body.game, name, score).first();
    if (n < TOP) {
      await env.DB.prepare(`INSERT INTO held (game, name, score, at, why) VALUES (?, ?, ?, ?, ?) ON CONFLICT (game, name)
        DO UPDATE SET score = excluded.score, at = excluded.at, why = excluded.why WHERE excluded.score ${rules.lowerWins ? '<' : '>'} held.score`).bind(body.game, name, score, now, real.why).run();
      return json(await crowned(env.DB, body.game, name, Object.assign({ ok: true, all: true, held: true, name }, await board(env.DB, body.game, name))));
    }
  }

  const before = await champion(env.DB, body.game); // Who wears the crown now, to see if this score takes it ("Crowns" above).
  // The score is kept only when it beats that name's best.
  const beats = rules.lowerWins ? 'excluded.score < best.score' : 'excluded.score > best.score';
  const [had, done] = await env.DB.batch([
    env.DB.prepare('SELECT 1 AS yes FROM best WHERE game = ? AND name = ?').bind(body.game, name),
    env.DB.prepare(`INSERT INTO best (game, name, score, at) VALUES (?, ?, ?, ?)
      ON CONFLICT (game, name) DO UPDATE SET score = excluded.score, at = excluded.at WHERE ${beats}`).bind(body.game, name, score, now),
    ...(real.id ? [
      env.DB.prepare('INSERT INTO runs (id, name, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(real.id, name, now),
      env.DB.prepare(`DELETE FROM held WHERE game = ? AND name = ? AND score ${rules.lowerWins ? '>=' : '<='} ?`).bind(body.game, name, score), // This one is as good, and it needs no check.
    ] : []),
  ]);
  if (!had.results[0] && kept.sizes[body.game]) kept.sizes[body.game].n++; // One more name on this board.
  const out = await crowned(env.DB, body.game, name, Object.assign({ ok: true, all: true, name }, await board(env.DB, body.game, name)), before);
  // A new best changes the news when it is in a top 10, and the list of runs on Jurtu TV when the game is on TV ("Kept in memory" above).
  if (done.meta.changes) {
    if (out.me && out.me.rank <= TOP) changed('news');
    if (rules.tv) changed('plays');
  }
  return json(out);
}

/* ---------- Crashes ----------
   When a game stops with an error, the player sees "Oops!" with a Restart button (js/arcade.js), and the website tells
   this server which game it was and what the error said. The admin page lists them, so a game that breaks on players'
   phones gets noticed.
   POST /api/oops { game, text }          -> { ok: true }
   A visitor counts once per game per day (the same scrambled internet address as for plays, it changes every day), so
   the number says how many players a crash hit, and nobody can fill the database by sending the same crash forever.
   Nothing about the player is kept with it. The counts are deleted after 30 days.
   The two tables are made here the first time they are needed. */
const OOPS_TEXT = 160; // Letters kept of one error message.
const OOPS_DAYS = 30;
let oopsTables = false;
async function makeOopsTables(db) {
  if (oopsTables) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS oops (game TEXT NOT NULL, text TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (game, text, day))'),
    db.prepare('CREATE TABLE IF NOT EXISTS oopsed (who TEXT NOT NULL, game TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY (who, game, day))'),
  ]);
  oopsTables = true;
}
async function oops(request, env) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!SITES.includes(request.headers.get('origin'))) return json({ error: 'Forbidden' }, 403);
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'Bad request' }, 400); }
  if (!body || typeof body !== 'object') return json({ error: 'Bad request' }, 400);
  // 'ladder' is the Daily Challenge's Word Ladder (not in GAMES). Anything else that is not a game is filed under 'other'.
  const game = GAMES[body.game] || body.game === 'ladder' ? body.game : 'other';
  const text = String(body.text ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, OOPS_TEXT);
  if (!text) return json({ error: 'Bad request' }, 400);
  const db = env.DB, now = Date.now(), day = dayOf(now);
  await makeOopsTables(db);
  const first = await db.prepare('INSERT INTO oopsed (who, game, day) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(await visitor(request, env), game, day).run();
  if (first.meta.changes) {
    await db.batch([
      db.prepare('INSERT INTO oops (game, text, day, n, at) VALUES (?, ?, ?, 1, ?) ON CONFLICT (game, text, day) DO UPDATE SET n = n + 1, at = excluded.at').bind(game, text, day, now),
      db.prepare('DELETE FROM oopsed WHERE day < ?').bind(day),
      db.prepare('DELETE FROM oops WHERE day < ?').bind(dayOf(now - OOPS_DAYS * 864e5)),
    ]);
  }
  return json({ ok: true });
}

/* ---------- On the site right now ----------
   The admin page says how many people are on the site right now, and in which games. Every open page tells it here
   (js/here.js), about once a minute while it is showing, and once more when it is closed or put away.
   POST /api/here { id, game }            -> { ok: true, every }   (every: seconds until the page should tell again)
   POST /api/here { id, off: 1 }          -> { ok: true }          (the page is closed, or something came in front of it)
   Table here has one row per open page: a random number the page made up, the game that is open ('' for none) and when the
   row runs out (until), for a page that could not say goodbye. Nothing in it says who the player is or where they are.
   Don't count by internet address here: a whole school shares one. Plausible does that (address + kind of browser), and
   showed 1 when 3 were playing on the same kind of computer.
   The free plan counts every request and every row written. So the more pages there are, the longer they wait: 300
   pages tell again about 30 times a minute in all, HERE_MAX pages about 60 (coming, leaving and opening another game come on
   top of that).
   Past HERE_MAX new pages are not counted and write nothing.
   The table is made here the first time it is needed. */
const HERE_EVERY = 60; // Seconds between two times a page tells that it is still open.
const HERE_SPARE = 40; // Seconds a page may be late before it is not counted anymore.
const HERE_MAX = 600; // Open pages that are counted at most.
const HERE_HOME = 300; // ...and how many of them can be behind one internet address (a whole school shares one), so one address can never fill the list and hide everybody else.
const HERE_ALSO = ['ladder', 'utlendingaleikurinn']; // Things to play that are not in GAMES.
let hereTable = false;
let hereLast = { at: 0, n: 0 }; // How many there were, looked up at most once a minute. New pages since then are counted on top.
const HERE_NEW = 60; // New pages one internet address can add in a minute (a whole school shares one: the rest is counted a minute later).
const hereNew = { from: 0, n: new Map() };
const hereHomes = new Map(); // Internet address -> its open pages and when they run out. Only in the Worker's memory, never saved.
function newPageOk(home) {
  const now = Date.now();
  if (now - hereNew.from >= 60000) {
    hereNew.from = now; hereNew.n.clear();
    for (const [h, pages] of hereHomes) { for (const [id, until] of pages) if (until < now) pages.delete(id); if (!pages.size) hereHomes.delete(h); }
  }
  const n = (hereNew.n.get(home) || 0) + 1;
  hereNew.n.set(home, n);
  return n <= HERE_NEW;
}
async function makeHereTable(db) {
  if (hereTable) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS here (id TEXT PRIMARY KEY, game TEXT NOT NULL, until INTEGER NOT NULL) WITHOUT ROWID').run();
  hereTable = true;
}
async function here(request, env) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!SITES.includes(request.headers.get('origin'))) return json({ error: 'Forbidden' }, 403);
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'Bad request' }, 400); }
  if (!body || typeof body !== 'object' || typeof body.id !== 'string' || !DEV.test(body.id)) return json({ error: 'Bad request' }, 400);
  const db = env.DB, now = Date.now(), home = homeOf(request.headers.get('cf-connecting-ip') || '');
  await makeHereTable(db);
  if (body.off) {
    hereHomes.get(home)?.delete(body.id);
    await db.prepare('DELETE FROM here WHERE id = ?').bind(body.id).run();
    return json({ ok: true });
  }
  if (now - hereLast.at > 60000) {
    hereLast.at = now; // At once, so only one of the pages that come at the same moment looks it up.
    const [, left] = await db.batch([db.prepare('DELETE FROM here WHERE until < ?').bind(now), db.prepare('SELECT COUNT(*) AS n FROM here')]);
    hereLast.n = left.results[0].n;
  }
  const every = Math.max(HERE_EVERY, Math.min(hereLast.n, 300) * 2), g = typeof body.game === 'string' ? body.game : '', game = GAMES[g] || HERE_ALSO.includes(g) ? g : '';
  const until = now + (every + HERE_SPARE) * 1000;
  // A page that is counted already: its row changes. A new one: only while there is room, and not too many from one address.
  const up = await db.prepare('UPDATE here SET game = ?2, until = ?3 WHERE id = ?1').bind(body.id, game, until).run();
  if (!up.meta.changes) {
    const room = hereLast.n < HERE_MAX && !(hereHomes.get(home)?.size >= HERE_HOME);
    // Not counted (that writes nothing). With room left it asks again in a minute, so a whole class is counted after a few.
    if (!room || !newPageOk(home)) return json({ ok: true, every: room ? HERE_EVERY : every });
    hereLast.n++; // Before the waiting, so pages that come at the same moment can't all slip under the limit.
    await db.prepare('INSERT INTO here (id, game, until) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET game = excluded.game, until = excluded.until').bind(body.id, game, until).run();
  }
  if (!hereHomes.has(home)) hereHomes.set(home, new Map());
  hereHomes.get(home).set(body.id, until);
  return json({ ok: true, every });
}
// For the admin page: how many people are on the site, and how many of them have which game open, the busiest game first.
async function hereNow(db) {
  await makeHereTable(db);
  const { results } = await db.prepare('SELECT game, COUNT(*) AS n FROM here WHERE until >= ? GROUP BY game ORDER BY n DESC, game').bind(Date.now()).all();
  const live = results.reduce((n, r) => n + r.n, 0);
  return { live, more: live >= HERE_MAX, playing: results.filter((r) => r.game).map((r) => [r.game, r.n]) }; // more: there can be more than that.
}

/* ---------- Admin ----------
   For the admin page (admin/ on the site, jurtu.com/admin/): the site's numbers, and tidying the leaderboards.
   Everything goes through one address, and every request must carry the admin password:
   POST /api/admin { key, act, ... }      -> { ok: true, ... }
   THE PASSWORD IS NOT IN THIS FILE, and must never be: this file is public on GitHub. It is a secret kept in Cloudflare
   (Worker > Settings > Variables and Secrets > Add > type Secret, name ADMIN_KEY), which this code reads as env.ADMIN_KEY.
   Until that secret exists (12 letters or more), every request here is refused, so nothing is open by accident.
   Wrong passwords are counted in the database (table tries, under the name *admin, which no player can have):
   ADMIN_TRIES in 15 minutes from one visitor and ADMIN_ALL_TRIES in 15 minutes from everyone, then the door stays shut
   (also for the right password) until those 15 minutes have passed.
   key is checked on every request; there is no "logged in" state on the server, and the page keeps it only in memory.
   What act can be:
     see                     everything the page shows first: plays, players today, likes, every board's size and record,
                             the newest scores, crashes, removed scores, banned names
     board   { game }        every name on one board (up to BOARD_ROWS), best first
     find    { q }           names with q in them
     name    { name }        one name: when it was taken, whether it is banned, its score and place on every board
     remove  { game, name }  takes one score off a board. It goes to table bin, so it can be put back for BIN_DAYS days
     wipe    { name }        takes a name off every board (also to the bin)
     restore { game, name }  puts a removed score back, unless the name has set a better one since
     heldok  { game, name }  puts a score that waits ("Real games only" above) on the board, unless the name has a better one there
     heldno  { game, name }  deletes a score that waits
     ban     { name }        takes the name off every board and locks it: its PIN is replaced by the word in BANNED,
                             which no PIN can ever match, so nobody can use the name again
     unban   { name }        frees a banned name: the next player to use it picks a new PIN (and gets nothing of the old player's)
     pin     { name }        forgets a name's PIN (someone forgot theirs). The scores stay. The next player to type the
                             name picks a new PIN, so tell the player to do it right away
     delete  { name }        deletes everything saved about a player, for good: the name and its PIN, every score (also the
                             removed ones), the copy of their badges and streak, their runs on Jurtu TV, their profile pic
                             and their matches in Jurtu Rivals. The name is free again after that, but a banned name stays banned
     clear                   empties the crash list
     visits  { range, from, to, filters }  visitor numbers from Plausible (see "Visitors" below), or why there are none
     live                    how many people are on the site right now, and in which games (see "On the site right now" above),
                             and how many private messages wait for an answer
     talks, talk, talkreply, talkset, talkblock, talkdelete, talkpause     the players' private messages (see "Talk to
                             Jurtu: the owner's side" further down)
   Tables bin, oops and oopsed are made here the first time they are needed. */
const ADMIN_V = 4; // The admin page shows a note when this number is lower than the one it was written for.
const ADMIN_MIN = 12; // The shortest password that is accepted as ADMIN_KEY.
const ADMIN_TRIES = 3; // Wrong passwords one visitor can send in ADMIN_WINDOW...
const ADMIN_ALL_TRIES = 15; // ...and everyone together.
const ADMIN_WINDOW = 15 * 60 * 1000; // 15 minutes.
const ADMIN_NAME = '*admin'; // Wrong passwords are filed under this name in table tries. A player's name can't have a * in it.
const BANNED = 'banned'; // What a banned name has in place of its PIN's hash. A real hash is 64 letters and digits.
const BIN_DAYS = 30; // How long a removed score can be put back.
const NEWEST = 40; // The newest scores the page gets.
const BOARD_ROWS = 500;
const NEAR = 0.9; // A score this close to the game's maximum (or minimum) gets a mark on the admin page.

// Compares the typed password with the secret without giving away, through timing, how much of it was right.
async function sameSecret(a, b) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))]);
  const p = new Uint8Array(x), q = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < p.length; i++) diff |= p[i] ^ q[i];
  return diff === 0;
}
let adminTables = false;
async function makeAdminTables(db) {
  if (adminTables) return;
  await makePlayTables(db);
  await makeLikeTables(db);
  await makeOopsTables(db);
  await makeTalkTables(db);
  await makeRunTables(db);
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS bin (game TEXT NOT NULL, name TEXT NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL, gone INTEGER NOT NULL, PRIMARY KEY (game, name))'),
    db.prepare('CREATE TABLE IF NOT EXISTS profiles (name TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL)'),
  ]);
  adminTables = true;
}
const TALK_WAIT = "SELECT COUNT(*) AS n FROM talks WHERE state = 'open' AND lastby = 0"; // Chats that wait for an answer.
const hasBoard = (game) => GAMES[game].max > 0 && !GAMES[game].noBoard;
// Is this score suspiciously good? Within a tenth of the best the server accepts at all for that game.
function near(game, score) {
  const r = GAMES[game];
  if (!r) return false;
  return r.lowerWins ? r.min !== undefined && score <= r.min / NEAR : score >= r.max * NEAR;
}
// Moves scores from the boards to the bin: one name's score in one game, or (without game) on every board.
// A name's older removed score in the same game is replaced. Removed scores older than BIN_DAYS are deleted for good.
function toBin(db, name, game, now) {
  const where = game ? 'game = ? AND name = ?' : 'name = ?', args = game ? [game, name] : [name];
  return [
    db.prepare(`INSERT INTO bin (game, name, score, at, gone) SELECT game, name, score, at, ? FROM best WHERE ${where}
      ON CONFLICT (game, name) DO UPDATE SET score = excluded.score, at = excluded.at, gone = excluded.gone`).bind(now, ...args),
    db.prepare(`DELETE FROM best WHERE ${where}`).bind(...args),
    db.prepare('DELETE FROM bin WHERE gone < ?').bind(now - BIN_DAYS * 864e5),
  ];
}

async function adminSee(db) {
  const now = Date.now(), today = dayOf(now), start = Date.parse(today), month = dayOf(now - 29 * 864e5);
  // One trip to the database for the whole page.
  const [plays, seen, thumbs, tops, newest, scores, people, banned, crashes, bin, wait, held] = await db.batch([
    db.prepare('SELECT game, day, n FROM plays WHERE day >= ? ORDER BY day').bind(month),
    db.prepare('SELECT day, COUNT(DISTINCT who) AS n FROM played WHERE day >= ? GROUP BY day').bind(dayOf(now - 864e5)),
    db.prepare('SELECT game, n FROM liked WHERE n > 0'),
    // Every board's size, with its highest and its lowest score (which of the two is the record depends on the game).
    db.prepare(`SELECT game, name, score, hi, lo, n FROM (SELECT game, name, score,
      ROW_NUMBER() OVER (PARTITION BY game ORDER BY score DESC, at ASC) AS hi,
      ROW_NUMBER() OVER (PARTITION BY game ORDER BY score ASC, at ASC) AS lo,
      COUNT(*) OVER (PARTITION BY game) AS n FROM best) WHERE hi = 1 OR lo = 1`),
    db.prepare('SELECT game, name, score, at FROM best ORDER BY at DESC LIMIT ?').bind(NEWEST),
    db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(at >= ?), 0) AS fresh FROM best').bind(start),
    db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(at >= ?), 0) AS fresh FROM players WHERE pin != ?').bind(start, BANNED),
    db.prepare('SELECT name, at FROM players WHERE pin = ? ORDER BY at DESC LIMIT 200').bind(BANNED),
    db.prepare(`SELECT game, text, SUM(n) AS n, SUM(CASE WHEN day >= ? THEN n ELSE 0 END) AS week, MAX(at) AS last
      FROM oops WHERE day >= ? GROUP BY game, text ORDER BY last DESC LIMIT 100`).bind(dayOf(now - 6 * 864e5), month),
    db.prepare('SELECT game, name, score, at, gone FROM bin WHERE gone >= ? ORDER BY gone DESC LIMIT 200').bind(now - BIN_DAYS * 864e5),
    db.prepare(TALK_WAIT),
    db.prepare('SELECT game, name, score, at, why FROM held WHERE at >= ? ORDER BY at DESC LIMIT 200').bind(now - HELD_DAYS * 864e5),
  ]);
  const boards = {};
  for (const g in GAMES) boards[g] = { n: 0, top: null, low: !!GAMES[g].lowerWins, off: !hasBoard(g) };
  for (const r of tops.results) {
    const b = boards[r.game];
    if (!b) continue;
    b.n = r.n;
    if ((b.low ? r.lo : r.hi) === 1) b.top = [r.name, r.score];
  }
  const likes = {};
  for (const r of thumbs.results) if (GAMES[r.game]) likes[r.game] = r.n;
  const count = (day) => (seen.results.find((r) => r.day === day) || { n: 0 }).n;
  const list = plays.results.filter((r) => GAMES[r.game]);
  return json({
    ok: true, v: ADMIN_V, now,
    today: {
      day: today, players: count(today), was: count(dayOf(now - 864e5)),
      plays: list.reduce((n, r) => n + (r.day === today ? r.n : 0), 0),
      names: people.results[0].fresh, scores: scores.results[0].fresh,
    },
    names: people.results[0].n, scores: scores.results[0].n,
    plays: list.map((r) => [r.game, r.day, r.n]),
    boards, likes,
    newest: newest.results.filter((r) => GAMES[r.game]).map((r) => ({ game: r.game, name: r.name, score: r.score, at: r.at, near: near(r.game, r.score) })),
    crashes: crashes.results, bin: bin.results.filter((r) => GAMES[r.game]), banned: banned.results, wait: wait.results[0].n,
    held: held.results.filter((r) => GAMES[r.game]),
  });
}
async function adminName(db, name) {
  const [who, scores, saved] = await db.batch([
    db.prepare('SELECT pin, at FROM players WHERE name = ?').bind(name),
    db.prepare('SELECT game, score, at FROM best WHERE name = ?').bind(name),
    db.prepare('SELECT at FROM profiles WHERE name = ?').bind(name),
  ]);
  const rows = scores.results.filter((r) => GAMES[r.game]);
  // The name's place on each board: 1 + everyone with a better score (or the same score, set earlier).
  const ahead = rows.length ? await db.batch(rows.map((r) => db.prepare(`SELECT COUNT(*) AS n FROM best WHERE game = ? AND (score ${GAMES[r.game].lowerWins ? '<' : '>'} ? OR (score = ? AND at < ?))`)
    .bind(r.game, r.score, r.score, r.at))) : [];
  const me = who.results[0];
  return json({
    ok: true, name, made: me ? me.at : null, banned: !!me && me.pin === BANNED, saved: !!saved.results[0],
    scores: rows.map((r, i) => ({ game: r.game, score: r.score, at: r.at, rank: ahead[i].results[0].n + 1 })).sort((a, b) => a.rank - b.rank || b.at - a.at),
  });
}
async function admin(request, env, ctx) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!SITES.includes(request.headers.get('origin'))) return json({ error: 'Forbidden' }, 403);
  const secret = typeof env.ADMIN_KEY === 'string' ? env.ADMIN_KEY.trim() : ''; // A space pasted in by accident must not lock the owner out.
  if (secret.length < ADMIN_MIN) return json({ error: 'No admin password is set.' }, 503);
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'Bad request' }, 400); }
  if (!body || typeof body !== 'object') return json({ error: 'Bad request' }, 400);
  const db = env.DB, now = Date.now(), who = await visitor(request, env);
  // Counted and written down in one go, as for the new names in login(). In two steps, tries sent at the same moment would all see
  // the old count, and one visitor alone could use up the tries that are for everyone together and shut the owner out.
  const right = typeof body.key === 'string' && await sameSecret(body.key.trim(), secret), since = now - ADMIN_WINDOW;
  const [past] = await db.batch([
    db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(who = ?), 0) AS mine FROM tries WHERE name = ? AND at > ?').bind(who, ADMIN_NAME, since),
    ...(right ? [] : [db.prepare(`INSERT INTO tries (who, name, at) SELECT ?1, ?2, ?3
      WHERE (SELECT COUNT(*) FROM tries WHERE name = ?2 AND at > ?4 AND who = ?1) < ${ADMIN_TRIES}
      AND (SELECT COUNT(*) FROM tries WHERE name = ?2 AND at > ?4) < ${ADMIN_ALL_TRIES}`).bind(who, ADMIN_NAME, now, since)]),
  ]);
  const tried = past.results[0];
  if (tried.mine >= ADMIN_TRIES || tried.n >= ADMIN_ALL_TRIES) return json({ error: 'Too many wrong passwords. Try again in 15 minutes.' }, 429);
  if (!right) {
    await oldTries(db, now).run();
    return json({ error: 'Wrong password.' }, 403);
  }
  await makeAdminTables(db);

  const act = body.act;
  if (act === 'see') return adminSee(db);
  if (act === 'visits') return adminVisits(env, body);
  if (act === 'live') return json(Object.assign({ ok: true, wait: (await db.prepare(TALK_WAIT).first()).n }, await hereNow(db)));
  if (typeof act === 'string' && act.startsWith('talk')) return adminTalk(db, body, ctx);
  if (act === 'clear') {
    await db.prepare('DELETE FROM oops').run();
    return json({ ok: true });
  }
  if (act === 'board') {
    if (!GAMES[body.game]) return json({ error: 'Unknown game' }, 400);
    const [rows, total] = await db.batch([
      db.prepare(`SELECT name, score, at FROM best WHERE game = ? ORDER BY score ${GAMES[body.game].lowerWins ? 'ASC' : 'DESC'}, at ASC LIMIT ?`).bind(body.game, BOARD_ROWS),
      db.prepare('SELECT COUNT(*) AS n FROM best WHERE game = ?').bind(body.game),
    ]);
    return json({ ok: true, total: total.results[0].n, rows: rows.results.map((r) => [r.name, r.score, r.at]) });
  }
  if (act === 'find') {
    const q = cleanName(body.q);
    if (!q) return json({ ok: true, names: [], more: false });
    // _ can be part of a name, but in LIKE it stands for any letter, so it is escaped.
    const like = '%' + q.replace(/[\\%_]/g, '\\$&') + '%';
    const { results } = await db.prepare("SELECT name FROM players WHERE name LIKE ? ESCAPE '\\' UNION SELECT name FROM best WHERE name LIKE ? ESCAPE '\\' ORDER BY name LIMIT 31").bind(like, like).all();
    return json({ ok: true, names: results.slice(0, 30).map((r) => r.name), more: results.length > 30 });
  }

  // Everything below is about one name.
  // Until December 2026 a name could be saved with a space as its 12th letter. Such a name is taken as it is: without the space
  // it is another player, and that one must not be removed or banned by mistake.
  const clean = cleanName(body.name), name = clean && body.name.length === 12 && body.name === clean + ' ' ? body.name : clean;
  if (!name) return json({ error: 'Type a name first (A-Z, 0-9).' }, 400);
  if (act === 'name') return adminName(db, name);
  if (act === 'remove') {
    if (!GAMES[body.game]) return json({ error: 'Unknown game' }, 400);
    const done = await db.batch(toBin(db, name, body.game, now));
    forgetKept();
    return json({ ok: true, n: done[1].meta.changes });
  }
  if (act === 'wipe') {
    const done = await db.batch(toBin(db, name, null, now));
    forgetKept();
    return json({ ok: true, n: done[1].meta.changes });
  }
  if (act === 'restore') {
    const rules = GAMES[body.game];
    if (!rules) return json({ error: 'Unknown game' }, 400);
    const [gone, me] = await db.batch([
      db.prepare('SELECT score FROM bin WHERE game = ? AND name = ?').bind(body.game, name),
      db.prepare('SELECT pin FROM players WHERE name = ?').bind(name),
    ]);
    if (!gone.results[0]) return json({ error: 'That score is not among the removed ones anymore.' }, 400);
    if (me.results[0] && me.results[0].pin === BANNED) return json({ error: name + ' is banned. Lift the ban first.' }, 400);
    // Back on the board, unless the name has set a better score in the meantime: then that one stays.
    const beats = rules.lowerWins ? 'excluded.score < best.score' : 'excluded.score > best.score';
    const done = await db.batch([
      db.prepare(`INSERT INTO best (game, name, score, at) SELECT game, name, score, at FROM bin WHERE game = ? AND name = ?
        ON CONFLICT (game, name) DO UPDATE SET score = excluded.score, at = excluded.at WHERE ${beats}`).bind(body.game, name),
      db.prepare('DELETE FROM bin WHERE game = ? AND name = ?').bind(body.game, name),
    ]);
    forgetKept();
    return json({ ok: true, kept: !done[0].meta.changes });
  }
  if (act === 'heldok' || act === 'heldno') {
    const rules = GAMES[body.game], drop = db.prepare('DELETE FROM held WHERE game = ? AND name = ?').bind(body.game, name);
    if (!rules) return json({ error: 'Unknown game' }, 400);
    if (act === 'heldno') { await drop.run(); return json({ ok: true }); }
    const beats = rules.lowerWins ? 'excluded.score < best.score' : 'excluded.score > best.score';
    const [there, done] = await db.batch([
      db.prepare('SELECT 1 AS yes FROM held WHERE game = ? AND name = ?').bind(body.game, name),
      db.prepare(`INSERT INTO best (game, name, score, at) SELECT game, name, score, at FROM held WHERE game = ? AND name = ?
        ON CONFLICT (game, name) DO UPDATE SET score = excluded.score, at = excluded.at WHERE ${beats}`).bind(body.game, name),
      drop,
    ]);
    if (!there.results[0]) return json({ error: 'That score is not waiting anymore.' }, 400);
    forgetKept();
    return json({ ok: true, kept: !done.meta.changes });
  }
  if (act === 'ban') {
    await makeRivalTables(db);
    const done = await db.batch([
      db.prepare('INSERT INTO players (name, pin, at) VALUES (?, ?, ?) ON CONFLICT (name) DO UPDATE SET pin = excluded.pin, at = excluded.at').bind(name, BANNED, now),
      ...toBin(db, name, null, now),
      db.prepare('DELETE FROM held WHERE name = ?').bind(name),
      db.prepare('DELETE FROM rivalmembers WHERE name = ?').bind(name), // Out of the groups of Jurtu Rivals, and nobody plays in "their" group anymore.
      ...passOn(db, name),
    ]);
    forgetKept();
    return json({ ok: true, name, n: done[2].meta.changes });
  }
  if (act === 'unban') {
    // The old player's badges, streak, runs, crown and matches go too, or the next one to pick the name would get them. The scores the ban
    // took off the boards stay in the bin for BIN_DAYS: a ban by mistake is put right by lifting it and putting them back.
    await makeTvTable(db);
    await makeCrownTable(db);
    await makeRivalTables(db);
    const done = await db.batch([
      ...['profiles', 'tapes', 'crowntapes', 'crowns', ...RIVAL_TABLES].map((t) => `DELETE FROM ${t} WHERE name = ?1`)
        .concat("UPDATE crowns SET was = '', was_score = 0 WHERE was = ?1", "UPDATE crowntapes SET was = '' WHERE was = ?1", 'DELETE FROM rivals WHERE (a = ?1 OR b = ?1)', 'DELETE FROM rivaloff WHERE other = ?1')
        .map((q) => db.prepare(q + ' AND EXISTS (SELECT 1 FROM players WHERE name = ?1 AND pin = ?2)').bind(name, BANNED)),
      db.prepare('DELETE FROM players WHERE name = ? AND pin = ?').bind(name, BANNED),
    ]);
    forgetKept();
    return json({ ok: true, name, n: done[done.length - 1].meta.changes });
  }
  if (act === 'delete') {
    await makeTvTable(db);
    await makeCrownTable(db);
    await makeRivalTables(db);
    // Every table that has a player's name in it. A new one must be added here too (and to privacy.html).
    const done = await db.batch([
      ...['best', 'bin', 'profiles', 'tapes', 'crowntapes', 'crowns', 'held', 'runs', ...RIVAL_TABLES].map((t) => db.prepare(`DELETE FROM ${t} WHERE name = ?`).bind(name)),
      db.prepare('DELETE FROM rivals WHERE a = ?1 OR b = ?1').bind(name), // Also out of the old matches of the friends they played.
      db.prepare('DELETE FROM rivaloff WHERE other = ?').bind(name),
      ...passOn(db, name), // The groups they made go to the next player in them.
      // "TEDDA took the crown from OLIVER": TEDDA's crown stays, without the name it was taken from.
      db.prepare("UPDATE crowns SET was = '', was_score = 0 WHERE was = ?").bind(name),
      db.prepare("UPDATE crowntapes SET was = '' WHERE was = ?").bind(name),
      db.prepare('DELETE FROM players WHERE name = ? AND pin != ?').bind(name, BANNED),
      db.prepare('SELECT COUNT(*) AS n FROM players WHERE name = ?').bind(name),
    ]);
    forgetKept();
    return json({ ok: true, name, n: done[0].meta.changes, banned: done[done.length - 1].results[0].n > 0 });
  }
  if (act === 'pin') {
    const done = await db.prepare('DELETE FROM players WHERE name = ? AND pin != ?').bind(name, BANNED).run();
    return json({ ok: true, name, n: done.meta.changes });
  }
  return json({ error: 'Bad request' }, 400);
}

/* ---------- Visitors (Plausible), for the admin page ----------
   The site counts visits with Plausible (js/stats.js). The admin page shows the numbers through here, so the Plausible
   key never reaches a browser. THE KEY IS NOT IN THIS FILE: it is a secret kept in Cloudflare (Worker > Settings >
   Variables and Secrets > Add > type Secret, name PLAUSIBLE_KEY). Without it the admin page says how to add it.
   The site's name in Plausible is PLAUSIBLE_SITE, unless a variable PLAUSIBLE_SITE in Cloudflare says otherwise.
   visits { range, from, to, filters }:
     range    day | 7d | 30d | month | 12mo | custom (then from and to, YYYY-MM-DD). Days are UTC days (Iceland's time).
     filters  up to 5 [kind, value] pairs, kind one of VISIT_DIMS, e.g. ['country', 'Iceland']: only those visitors.
   It answers the totals, the same totals for the period just before (for the up/down arrows), visitors over time
   (by hour for one day, by month past 92 days, by day otherwise), and the top 10 of each list in VISIT_DIMS. That is 12
   questions to Plausible (Stats API v2); Plausible allows 600 an hour.
   Plausible knows a visitor by internet address and kind of browser. So a class where everyone has the same computer on the
   same connection is one visitor here. How many are on the site right now is counted without it: "On the site right now". */
const PLAUSIBLE_SITE = 'jurtu.com';
const VISIT_DIMS = { country: 'visit:country_name', city: 'visit:city_name', source: 'visit:source', page: 'event:page', entry: 'visit:entry_page', exit: 'visit:exit_page', device: 'visit:device', browser: 'visit:browser', os: 'visit:os' };
Object.setPrototypeOf(VISIT_DIMS, null);
const VISIT_RANGES = ['day', '7d', '30d', 'month', '12mo', 'custom'];
function plausible(env) {
  const key = typeof env.PLAUSIBLE_KEY === 'string' ? env.PLAUSIBLE_KEY.trim() : '';
  const site = (typeof env.PLAUSIBLE_SITE === 'string' && env.PLAUSIBLE_SITE.trim()) || PLAUSIBLE_SITE;
  return { key, site };
}
function visitFail(e) {
  const why = e.status === 401 ? 'badkey' : e.status === 402 ? 'plan' : 'error';
  return json({ ok: true, visits: null, why, text: String(e.message || e).slice(0, 300) });
}
async function askPlausible(key, path, init) {
  const res = await fetch('https://plausible.io' + path, Object.assign({}, init, { headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' } }));
  let data = null;
  try { data = await res.json(); } catch (e) {}
  if (!res.ok || data === null) {
    const err = new Error((data && data.error) || 'Plausible answered ' + res.status);
    err.status = res.status;
    throw err;
  }
  return data;
}
const isDay = (d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d + 'T00:00:00Z'));
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
async function adminVisits(env, body) {
  const { key, site } = plausible(env);
  if (!key) return json({ ok: true, visits: null, why: 'nokey' });
  // Which days.
  const today = new Date().toISOString().slice(0, 10);
  const range = VISIT_RANGES.includes(body.range) ? body.range : '30d';
  let from, to = today;
  if (range === 'day') from = today;
  else if (range === '7d') from = addDays(today, -6);
  else if (range === '30d') from = addDays(today, -29);
  else if (range === 'month') from = today.slice(0, 8) + '01';
  else if (range === '12mo') { const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 11); from = d.toISOString().slice(0, 10); }
  else {
    if (!isDay(body.from) || !isDay(body.to)) return json({ error: 'Pick a start and an end day.' }, 400);
    from = body.from; to = body.to;
    if (from > to) [from, to] = [to, from];
    if (to > today) to = today;
    if (from > today) from = today;
  }
  const length = daysBetween(from, to) + 1;
  const prevTo = addDays(from, -1), prevFrom = addDays(prevTo, -(length - 1));
  const interval = length === 1 ? 'hour' : length > 92 ? 'month' : 'day';
  // Which visitors.
  const filters = [];
  for (const f of Array.isArray(body.filters) ? body.filters.slice(0, 5) : []) {
    if (!Array.isArray(f) || !VISIT_DIMS[f[0]] || typeof f[1] !== 'string' || !f[1] || f[1].length > 300) return json({ error: 'Bad filter' }, 400);
    filters.push(['is', VISIT_DIMS[f[0]], [f[1]]]);
  }
  const ask = (dates, metrics, dimension) => {
    const query = { site_id: site, metrics, date_range: dates };
    if (dimension) query.dimensions = [dimension];
    if (filters.length) query.filters = filters;
    return askPlausible(key, '/api/v2/query', { method: 'POST', body: JSON.stringify(query) }).then((d) => {
      if (!Array.isArray(d.results)) throw new Error('Plausible gave no results');
      return d.results;
    });
  };
  const TOTALS = ['visitors', 'pageviews', 'visit_duration', 'bounce_rate'];
  const first = (rows) => (rows[0] && rows[0].metrics) || [0, 0, 0, 0];
  const top = (rows) => rows.map((r) => [String(r.dimensions[0]), Number(r.metrics[0]) || 0]).filter((r) => r[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const kinds = Object.keys(VISIT_DIMS);
  try {
    const [totals, prev, series, ...lists] = await Promise.all([
      ask([from, to], TOTALS, null),
      ask([prevFrom, prevTo], TOTALS, null),
      ask([from, to], ['visitors', 'pageviews'], 'time:' + interval),
      ...kinds.map((k) => ask([from, to], ['visitors'], VISIT_DIMS[k])),
    ]);
    // Every hour, day or month of the period gets a bar, also the ones nobody visited in.
    const slot = (v) => (interval === 'hour' ? v.slice(11, 13) : interval === 'month' ? v.slice(0, 7) : v.slice(0, 10));
    const got = {};
    for (const r of series) got[slot(String(r.dimensions[0]))] = [Number(r.metrics[0]) || 0, Number(r.metrics[1]) || 0];
    const slots = [];
    if (interval === 'hour') for (let h = 0; h < 24; h++) slots.push(String(h).padStart(2, '0'));
    else if (interval === 'month') { for (let m = from.slice(0, 7); m <= to.slice(0, 7);) { slots.push(m); const d = new Date(m + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + 1); m = d.toISOString().slice(0, 7); } }
    else for (let d = from; d <= to; d = addDays(d, 1)) slots.push(d);
    const out = { site, range, from, to, interval, totals: first(totals), prev: first(prev), series: slots.map((k) => [k, ...(got[k] || [0, 0])]), lists: {} };
    kinds.forEach((k, i) => { out.lists[k] = top(lists[i]); });
    return json({ ok: true, visits: out });
  } catch (e) {
    return visitFail(e);
  }
}

/* ---------- Talk to Jurtu ----------
   Private messages from players to the owner of the site: a bug, an idea for a game, a wish, or anything else. The round
   button in the corner of every page opens it (js/talk.js, js/talk-box.js), and the owner reads and answers on the admin
   page ("Admin" above, the acts whose name starts with talk).

   Everybody is anonymous, even a player who is signed in:
   - The browser makes up one long random key the first time something is sent, and that key is all there is. Whoever has it
     can read those chats, so it is only ever sent inside a message (POST), never in an address, and the database keeps
     only a scrambled copy (owner). The website never sends the leaderboard name, the PIN or the id used for likes along.
   - What a chat says about the player is what the player wrote in it. The owner sees a made-up name, like "Sleepy Penguin 42",
     so two players can be told apart.
   - How many messages an internet address sent is counted (table talkhits), but apart from the chats: nothing in the
     database says which chat an address wrote in. The scrambled address there is made in its own way (talkWho()), with a
     secret in it. DON'T use visitor() for it: tries, saves and played keep that one, and through them it leads to a
     leaderboard name. DON'T add who, a name or a game to these tables either.
   Because nothing ties a chat to a name, "Delete this player" on the admin page can't find it. The player deletes a chat with
   the button in it.

   GET  /api/talk                                          -> { ok, on }      on: false while the owner has paused it
   POST /api/talk { key, act: 'send', text, mid, kind }    -> { ok, talk }    a new chat. kind is one of TALK_KINDS
   POST /api/talk { key, act: 'send', text, mid, talk }    -> { ok, talk }    one more message in a chat
        mid: a random id for this message. Sent twice (a bad connection), it still only counts once.
   POST /api/talk { key, act: 'list' }                     -> { ok, as, talks, closed, told, push }
   POST /api/talk { key, act: 'read', talk, seen }         -> { ok, talk }    seen: the answers are on the player's screen now
   POST /api/talk { key, act: 'peek' }                     -> { ok, n, any }  n: answers not read yet, any: chats there are
   POST /api/talk { key, act: 'delete', talk }             -> { ok, any }     gone for good, for both
   POST /api/talk { key, act: 'push', url }                -> { ok, told }    where to send a notification (null: nowhere)

   Against spam: only from the site itself; TALK_TEXT letters a message; at most TALK_ROW messages in a row without an answer
   and TALK_MINE chats for one key; and the limits in TALK_NEW and TALK_MSGS for an internet address and for everybody
   together, so nobody can fill the database. New chats and messages in a chat that is there already are counted apart, so a
   flood of new chats can't stop the players who are answering the owner. A first message with two or more links in it, or
   one that three other chats of the same day have too, goes to the Spam list on the admin page. The owner can block a player
   (table talkblocks) and pause the whole thing.
   A chat is deleted TALK_KEEP days after its last message, spam TALK_SPAM days after it was filed as spam (oldTalks(), once a
   day from addPlay()).
   The tables are made here the first time they are needed, so no SQL has to be run in the D1 Console for this. */
const TALK_KINDS = ['bug', 'game', 'feature', 'feedback', 'other'];
const TALK_TEXT = 1000; // Letters in one message.
const TALK_ROW = 10;
const TALK_MINE = 20;
// New chats, and messages in chats that are there already. A whole school shares one address, so hour and day are not tiny.
const TALK_NEW = { hour: 10, day: 30, all: 200 }; // One address in an hour, one address in a day, everybody in a day.
const TALK_MSGS = { hour: 60, day: 200, all: 1000 };
const TALK_KEEP = 180; // Days.
const TALK_SPAM = 30;
const TALK_SHOW = 300; // The newest messages of a chat that are sent to the website.
const TALK_KEY = /^[A-Za-z0-9_-]{40,64}$/;
const TALK_ID = /^[0-9a-f]{16}$/;
const TALK_MID = /^[A-Za-z0-9-]{16,64}$/;
let talkTables = false;
async function makeTalkTables(db) {
  if (talkTables) return;
  await db.batch([
    // state: open, done (solved) or spam. lastby: 0 when the newest message is the player's, 1 when it is the owner's.
    // seen: the newest answer the player has read. aseen: the newest message the owner has read. Both are ids in talkmsgs.
    // spamat: when it was filed as spam. was: the state it had before that.
    db.prepare("CREATE TABLE IF NOT EXISTS talks (id TEXT PRIMARY KEY, owner TEXT NOT NULL, kind TEXT NOT NULL, state TEXT NOT NULL, at INTEGER NOT NULL, last INTEGER NOT NULL, lastby INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0, aseen INTEGER NOT NULL DEFAULT 0, spamat INTEGER NOT NULL DEFAULT 0, was TEXT NOT NULL DEFAULT 'open')"),
    db.prepare('CREATE INDEX IF NOT EXISTS talks_by_owner ON talks (owner)'),
    db.prepare('CREATE INDEX IF NOT EXISTS talks_by_state ON talks (state, lastby, last)'),
    // me: 0 the player wrote it, 1 the owner.
    db.prepare('CREATE TABLE IF NOT EXISTS talkmsgs (id INTEGER PRIMARY KEY AUTOINCREMENT, talk TEXT NOT NULL, me INTEGER NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, mid TEXT NOT NULL)'),
    db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS talkmsgs_by_mid ON talkmsgs (talk, mid)'),
    db.prepare('CREATE INDEX IF NOT EXISTS talkmsgs_by_talk ON talkmsgs (talk, id)'),
    // WITHOUT ROWID: so the order in which the rows came in is not kept, which would say who wrote first.
    db.prepare('CREATE TABLE IF NOT EXISTS talkhits (who TEXT NOT NULL, slot TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (who, slot)) WITHOUT ROWID'),
    db.prepare('CREATE TABLE IF NOT EXISTS talkblocks (owner TEXT PRIMARY KEY, at INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS talkpush (owner TEXT PRIMARY KEY, url TEXT NOT NULL, at INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS talkset (k TEXT PRIMARY KEY, v TEXT NOT NULL)'),
  ]);
  talkTables = true;
}
// Everything that is too old. The messages go first, because they are found through their chat.
function oldTalks(db, now) {
  const old = "SELECT id FROM talks WHERE last < ?1 OR (state = 'spam' AND MAX(last, spamat) < ?2)", ages = [now - TALK_KEEP * 864e5, now - TALK_SPAM * 864e5];
  return [
    db.prepare(`DELETE FROM talkmsgs WHERE talk IN (${old})`).bind(...ages),
    db.prepare(`DELETE FROM talks WHERE id IN (${old})`).bind(...ages),
    db.prepare('DELETE FROM talkpush WHERE owner NOT IN (SELECT owner FROM talks)'),
    db.prepare('DELETE FROM talkblocks WHERE at < ?').bind(ages[0]),
    oldHits(db, now),
  ];
}
// The counts of earlier hours and earlier days are of no use any more. A slot starts with d and the day, or with h and the hour.
const talkHour = (now) => new Date(now).toISOString().slice(0, 13);
const oldHits = (db, now) => db.prepare("DELETE FROM talkhits WHERE slot < ?1 OR (slot >= 'h' AND slot < ?2)").bind('d' + dayOf(now), 'h' + talkHour(now));
let talkSwept = '';
async function talkHash(what, text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('talk|' + what + '|' + text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
// "Sleepy Penguin 42": the same for all chats of one player, and it says nothing about who that is.
const TALK_LOOKS = ['Sleepy', 'Brave', 'Snowy', 'Speedy', 'Happy', 'Tiny', 'Clever', 'Golden', 'Cosmic', 'Lucky', 'Quiet', 'Jolly', 'Turbo', 'Frosty', 'Sunny', 'Mighty', 'Curious', 'Neon', 'Fluffy', 'Bouncy'];
const TALK_ANIMALS = ['Penguin', 'Puffin', 'Fox', 'Otter', 'Panda', 'Koala', 'Tiger', 'Whale', 'Owl', 'Seal', 'Rabbit', 'Turtle', 'Dolphin', 'Hedgehog', 'Reindeer', 'Lynx', 'Falcon', 'Badger', 'Gecko', 'Moose', 'Llama', 'Squid', 'Beaver', 'Raven'];
function talkName(owner) {
  const n = (from) => parseInt(owner.slice(from, from + 6), 16);
  return TALK_LOOKS[n(0) % TALK_LOOKS.length] + ' ' + TALK_ANIMALS[n(6) % TALK_ANIMALS.length] + ' ' + (10 + n(12) % 90);
}
// Tidies a message: no invisible control letters (some turn the text around), at most one empty line in a row.
function talkText(raw) {
  const text = String(raw).replace(/\r\n?/g, '\n').replace(/\t/g, ' ').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200e\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, '')
    .split('\n').map((line) => line.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return text.toWellFormed ? text.toWellFormed() : text;
}
const talkEmpty = (text) => !/[\p{L}\p{N}\p{Extended_Pictographic}?!]/u.test(text); // Only dots, spaces or invisible letters.
// The internet address, scrambled for talkhits only, and in another way every hour (or day): when. The secret is needed because
// there are few enough addresses to try them all. Without VISITOR_KEY it is a random one that is only in the memory of this
// Worker, so then another copy of the Worker counts by itself. Never ADMIN_KEY: somebody with a copy of the database could
// guess passwords with it. One home can have 256 of the blocks homeOf() makes of the newer addresses, so here they count
// together: half of the fourth group is left out.
let talkSalt = '';
async function talkWho(request, env, when) {
  const ip = homeOf(request.headers.get('cf-connecting-ip') || ''), g = ip.split(':');
  if (g.length === 4) g[3] = g[3].padStart(4, '0').slice(0, 2);
  const secret = (typeof env.VISITOR_KEY === 'string' && env.VISITOR_KEY.trim()) || (talkSalt = talkSalt || crypto.randomUUID());
  return (await talkHash('who', g.join(':') + '|' + when + '|' + secret)).slice(0, 24);
}
// Counts one more for who in slot, unless there are most already: then nothing is written and the answer is false.
async function talkHit(db, who, slot, most) {
  return !!await db.prepare('INSERT INTO talkhits (who, slot, n) VALUES (?1, ?2, 1) ON CONFLICT (who, slot) DO UPDATE SET n = n + 1 WHERE n < ?3 RETURNING n').bind(who, slot, most).first();
}
// Is it paused? Asked for every message, so it is kept in memory for a minute (see "Kept in memory" above).
let talkPause = null;
async function talkPaused(db) {
  if (!fresh(talkPause, PLAYS_KEPT)) {
    const row = await db.prepare("SELECT v FROM talkset WHERE k = 'paused'").first();
    talkPause = { on: !!row && row.v === '1', at: Date.now() };
  }
  return talkPause.on;
}
const TALK_GONE = { error: 'This chat is not there any more.', gone: true };
const talkNo = (error, status, more) => json(Object.assign({ error }, more), status);

async function talk(request, env) {
  const db = env.DB;
  if (request.method === 'GET') {
    await makeTalkTables(db);
    return new Response(JSON.stringify({ ok: true, on: !await talkPaused(db) }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=300' } });
  }
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!SITES.includes(request.headers.get('origin'))) return json({ error: 'Forbidden' }, 403);
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'Bad request' }, 400); }
  if (!body || typeof body !== 'object' || typeof body.key !== 'string' || !TALK_KEY.test(body.key)) return json({ error: 'Bad request' }, 400);
  if (body.talk !== undefined && (typeof body.talk !== 'string' || !TALK_ID.test(body.talk))) return json({ error: 'Bad request' }, 400);
  await makeTalkTables(db);
  const owner = await talkHash('key', body.key), act = body.act;
  if (act === 'send') return talkSend(db, owner, body, (when) => talkWho(request, env, when));
  if (act === 'list') return talkList(db, owner);
  if (act === 'peek') {
    const row = await db.prepare(`SELECT COUNT(*) AS chats, COALESCE(SUM((SELECT COUNT(*) FROM talkmsgs m WHERE m.talk = t.id AND m.id > t.seen AND m.me = 1)), 0) AS n FROM talks t WHERE t.owner = ?`).bind(owner).first();
    return json({ ok: true, n: row.n, any: row.chats });
  }
  if (act === 'push') return talkPush(db, owner, body.url);
  if (body.talk && act === 'read') return talkOne(db, owner, body.talk, body.seen === true);
  if (body.talk && act === 'delete') {
    // Only the player's own chat: both lines ask for the owner too.
    await db.batch([
      db.prepare('DELETE FROM talkmsgs WHERE talk = ?1 AND EXISTS (SELECT 1 FROM talks WHERE id = ?1 AND owner = ?2)').bind(body.talk, owner),
      db.prepare('DELETE FROM talks WHERE id = ? AND owner = ?').bind(body.talk, owner),
    ]);
    const { n } = await db.prepare('SELECT COUNT(*) AS n FROM talks WHERE owner = ?').bind(owner).first();
    if (!n) await db.prepare('DELETE FROM talkpush WHERE owner = ?').bind(owner).run();
    return json({ ok: true, any: n });
  }
  return json({ error: 'Bad request' }, 400);
}
// The player's chats, the one with the newest message first. A player is not told that a chat was filed as spam. mid: the id of
// the message that started it, so the browser sees that a message arrived although no answer came.
async function talkList(db, owner) {
  const [chats, blocked, told] = await db.batch([
    db.prepare(`SELECT t.id, t.kind, t.state, t.last, t.lastby,
      (SELECT text FROM talkmsgs m WHERE m.talk = t.id ORDER BY m.id LIMIT 1) AS first,
      (SELECT mid FROM talkmsgs m WHERE m.talk = t.id ORDER BY m.id LIMIT 1) AS mid,
      (SELECT text FROM talkmsgs m WHERE m.talk = t.id ORDER BY m.id DESC LIMIT 1) AS newest,
      (SELECT COUNT(*) FROM talkmsgs m WHERE m.talk = t.id AND m.id > t.seen AND m.me = 1) AS n
      FROM talks t WHERE t.owner = ? ORDER BY t.last DESC`).bind(owner),
    db.prepare('SELECT 1 AS yes FROM talkblocks WHERE owner = ?').bind(owner),
    db.prepare('SELECT 1 AS yes FROM talkpush WHERE owner = ?').bind(owner),
  ]);
  const cut = (s) => [...String(s || '')].slice(0, 120).join('');
  return json({
    ok: true, now: Date.now(), as: talkName(owner), closed: !!blocked.results[0], told: !!told.results[0], push: chats.results.length ? await pushName(db) : null,
    talks: chats.results.map((t) => ({ id: t.id, kind: t.kind, done: t.state === 'done', last: t.last, mine: !t.lastby, first: cut(t.first), newest: cut(t.newest), n: t.n, mid: t.mid })),
  });
}
// One chat with its messages, oldest first. n: the answers in it that are not read yet. seen: now they are, the player has
// them on the screen. mid: the id of the player's own newest message.
async function talkOne(db, owner, id, seen) {
  const [chat, msgs] = await db.batch([
    db.prepare('SELECT id, kind, state, seen FROM talks WHERE id = ? AND owner = ?').bind(id, owner),
    db.prepare(`SELECT id, me, text, at, mid FROM talkmsgs WHERE talk = ?1 AND EXISTS (SELECT 1 FROM talks WHERE id = ?1 AND owner = ?2) ORDER BY id DESC LIMIT ${TALK_SHOW}`).bind(id, owner),
  ]);
  const t = chat.results[0];
  if (!t) return json(TALK_GONE, 404);
  const list = msgs.results.reverse(), newest = list.reduce((n, m) => (m.me ? m.id : n), 0);
  if (seen && newest > t.seen) await db.prepare('UPDATE talks SET seen = ?1 WHERE id = ?2 AND owner = ?3 AND seen < ?1').bind(newest, id, owner).run();
  return json({ ok: true, now: Date.now(), talk: { id: t.id, kind: t.kind, done: t.state === 'done', n: seen ? 0 : list.filter((m) => m.me && m.id > t.seen).length, mid: list.reduce((v, m) => (m.me ? v : m.mid), null), msgs: list.map((m) => ({ me: !m.me, text: m.text, at: m.at })) } });
}
async function talkSend(db, owner, body, whoIn) {
  const mid = body.mid, isNew = body.talk === undefined, long = 'That message is too long. Please make it shorter.';
  if (typeof body.text !== 'string' || typeof mid !== 'string' || !TALK_MID.test(mid) || (isNew && !TALK_KINDS.includes(body.kind))) return json({ error: 'Bad request' }, 400);
  if (body.text.length > TALK_TEXT * 3) return talkNo(long, 400); // Before the tidying, which takes longer for a long text.
  const text = talkText(body.text);
  if (text.length > TALK_TEXT) return talkNo(long, 400);
  // A new chat's id is made from the message that starts it, so sending that one again finds the same chat.
  const id = isNew ? (await talkHash('chat', owner + '|' + mid)).slice(0, 16) : body.talk;
  const [had, blocked, mine, tail] = await db.batch([
    db.prepare('SELECT 1 AS yes FROM talkmsgs WHERE talk = ? AND mid = ?').bind(id, mid),
    db.prepare('SELECT 1 AS yes FROM talkblocks WHERE owner = ?').bind(owner),
    db.prepare('SELECT id FROM talks WHERE owner = ?').bind(owner),
    db.prepare(`SELECT me, text FROM talkmsgs WHERE talk = ?1 AND EXISTS (SELECT 1 FROM talks WHERE id = ?1 AND owner = ?2) ORDER BY id DESC LIMIT ${TALK_ROW}`).bind(id, owner),
  ]);
  if (had.results[0]) return talkOne(db, owner, id, false); // It arrived the first time.
  if (blocked.results[0]) return talkNo('You can’t send messages here any more.', 403, { closed: true });
  if (!isNew && !mine.results.some((t) => t.id === id)) return json(TALK_GONE, 404);
  if (talkEmpty(text)) return talkNo('Write a few words first.', 400);
  if (await talkPaused(db)) return talkNo('Talk to Jurtu is taking a short break. Please try again another day.', 503);
  if (isNew && mine.results.length >= TALK_MINE) return talkNo('You have a lot of chats already. Write in one of them, or delete an old one.', 429);
  const last = tail.results;
  if (last[0] && !last[0].me && last[0].text === text) return talkNo('You just sent that.', 400);
  if (last.length >= TALK_ROW && last.every((m) => !m.me)) return talkNo('That is a lot of messages in a row. Wait for an answer first.', 429);
  // The visitor's own limits come first, so somebody who is over them can't use up what is there for everybody.
  const now = Date.now(), day = dayOf(now), hour = talkHour(now), what = isNew ? ' new' : ' more', most = isNew ? TALK_NEW : TALK_MSGS;
  const many = 'A lot of messages came from your internet connection. Try again ';
  if (!await talkHit(db, await whoIn(hour), 'h' + hour + what, most.hour)) return talkNo(many + 'in an hour.', 429);
  if (!await talkHit(db, await whoIn(day), 'd' + day + what, most.day)) return talkNo(many + 'tomorrow.', 429);
  if (!await talkHit(db, '*', 'd' + day + what, most.all)) return talkNo('Jurtu got a lot of messages today. Please try again tomorrow.', 429);
  if (talkSwept !== hour) { talkSwept = hour; await oldHits(db, now).run(); }
  let state = 'open';
  if (isNew) {
    // Only real links: a player who asks for a game like agar.io or slither.io is no spammer. Links to this site don't count.
    const links = (text.match(/(?:https?:\/\/|www\.)\S+/gi) || []).filter((l) => !/^(https?:\/\/)?(www\.)?jurtu\.com(?![\w-]|\.\w)/i.test(l)).length;
    // Only the newest messages are looked through, so this reads few rows however many there are.
    // Short ones ("Add more games") can be the same by accident.
    const same = text.length < 20 ? 0 : (await db.prepare('SELECT COUNT(DISTINCT talk) AS n FROM (SELECT talk, me, text, at FROM talkmsgs ORDER BY id DESC LIMIT 200) WHERE me = 0 AND text = ? AND at > ?').bind(text, now - 864e5).first()).n;
    if (links >= 2 || same >= 3) state = 'spam';
  }
  // The two limits are in here once more, for messages that are sent at the very same moment.
  const done = await db.batch([
    ...(isNew ? [db.prepare(`INSERT INTO talks (id, owner, kind, state, at, last, lastby, spamat) SELECT ?1, ?2, ?3, ?4, ?5, ?5, 0, ?6 WHERE (SELECT COUNT(*) FROM talks WHERE owner = ?2) < ${TALK_MINE} ON CONFLICT DO NOTHING`).bind(id, owner, body.kind, state, now, state === 'spam' ? now : 0)] : []),
    db.prepare(`INSERT INTO talkmsgs (talk, me, text, at, mid) SELECT ?1, 0, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM talks WHERE id = ?1 AND owner = ?5)
      AND (SELECT COUNT(*) FROM (SELECT me FROM talkmsgs WHERE talk = ?1 ORDER BY id DESC LIMIT ${TALK_ROW}) WHERE me = 0) < ${TALK_ROW} ON CONFLICT DO NOTHING`).bind(id, text, now, mid, owner),
    // A new message opens a solved chat again.
    db.prepare("UPDATE talks SET last = ?1, lastby = 0, state = CASE WHEN state = 'done' THEN 'open' ELSE state END WHERE id = ?2 AND owner = ?3 AND EXISTS (SELECT 1 FROM talkmsgs WHERE talk = ?2 AND mid = ?4)").bind(now, id, owner, mid),
  ]);
  if (!done[isNew ? 1 : 0].meta.changes && !done[isNew ? 2 : 1].meta.changes) return talkNo('That is a lot of messages at once. Wait a little and try again.', 429);
  return talkOne(db, owner, id, false);
}

/* ---------- Talk to Jurtu: notifications ----------
   A player who wants to know about an answer while the site is closed can turn notifications on. The browser then gives an
   address at its own maker (Google, Mozilla, Apple or Microsoft), which is kept in table talkpush until the player turns it
   off or their last chat is gone. The message that is sent there is empty: what the notification says is in sw.js, so the
   answer itself never goes through another company.
   The makers want to know that every message comes from the same site: it is signed with a key pair, made here the first time
   and kept in table talkset (k 'vapid'). The secret half never leaves the server. */
// Only the browsers' own addresses. Without this, somebody could make this server send requests to any address they like.
const PUSH_HOSTS = /^(fcm\.googleapis\.com|jmt17\.google\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;
function pushUrl(raw) {
  if (typeof raw !== 'string' || raw.length > 1000) return null;
  try { const u = new URL(raw); return u.protocol === 'https:' && !u.port && !u.username && !u.password && PUSH_HOSTS.test(u.hostname) ? u.href : null; } catch (e) { return null; }
}
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
let pushKeys = null;
async function getPushKeys(db) {
  if (pushKeys) return pushKeys;
  const ask = () => db.prepare("SELECT v FROM talkset WHERE k = 'vapid'").first();
  let row = await ask();
  if (!row) {
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const { kty, crv, x, y, d } = await crypto.subtle.exportKey('jwk', pair.privateKey);
    await db.prepare("INSERT INTO talkset (k, v) VALUES ('vapid', ?) ON CONFLICT DO NOTHING").bind(JSON.stringify({ kty, crv, x, y, d })).run();
    row = await ask(); // Another copy of this Worker may have been first: then everybody uses that one.
  }
  const jwk = JSON.parse(row.v);
  const secret = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  pushKeys = { secret, open: b64url([4, ...unb64url(jwk.x), ...unb64url(jwk.y)]) };
  return pushKeys;
}
// The public half, which the browser needs. Without it the website simply doesn't offer notifications.
async function pushName(db) { try { return (await getPushKeys(db)).open; } catch (e) { console.error('push keys', e && e.message); return null; } }
async function talkPush(db, owner, raw) {
  if (raw === null) { await db.prepare('DELETE FROM talkpush WHERE owner = ?').bind(owner).run(); return json({ ok: true, told: false }); }
  const url = pushUrl(raw);
  if (!url) return talkNo('Notifications don’t work in this browser.', 400);
  const done = await db.prepare('INSERT INTO talkpush (owner, url, at) SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM talks WHERE owner = ?1) ON CONFLICT (owner) DO UPDATE SET url = excluded.url, at = excluded.at').bind(owner, url, Date.now()).run();
  if (!done.meta.changes) return json(TALK_GONE, 404);
  // One browser belongs to one player: after "Switch player" the one before must not get their answers told here any more.
  await db.prepare('DELETE FROM talkpush WHERE url = ? AND owner != ?').bind(url, owner).run();
  return json({ ok: true, told: true });
}
// Tells the player's browser that there is an answer. Whatever goes wrong here, the answer itself is saved already.
async function pushTell(db, owner) {
  try {
    const row = await db.prepare('SELECT url FROM talkpush WHERE owner = ?').bind(owner).first(), url = row && pushUrl(row.url);
    if (!url) return;
    const { secret, open } = await getPushKeys(db), enc = new TextEncoder(), part = (o) => b64url(enc.encode(JSON.stringify(o)));
    const head = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(url).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://jurtu.com/contact.html' });
    const sign = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, secret, enc.encode(head));
    // ttl: how many seconds the browser's maker keeps it for a phone that is off. Two weeks.
    const res = await fetch(url, { method: 'POST', redirect: 'manual', headers: { ttl: '1209600', urgency: 'normal', authorization: `vapid t=${head}.${b64url(sign)}, k=${open}` } });
    if (res.status === 404 || res.status === 410) await db.prepare('DELETE FROM talkpush WHERE owner = ? AND url = ?').bind(owner, row.url).run(); // The player turned it off in the browser.
    else if (res.status >= 300) console.error('push', new URL(url).hostname, res.status);
  } catch (e) { console.error('push', e && e.message); }
}

/* ---------- Talk to Jurtu: the owner's side ----------
   For the Messages page of the admin page. admin() has checked the password before anything here runs.
     talks      { box, kind, from }     a page of chats: box wait (the player wrote last), answered, done or spam
     talk       { talk }                one chat with all its messages. Opening it counts as read
     talkreply  { talk, text, mid, done }  answers, and with done marks it as solved too. The player gets a notification
     talkset    { talk, kind, state }   another kind, or state open, done or spam
     talkblock  { talk, on }            on: nothing more from this player, and all their chats go to spam. on: false lifts it,
                                        and the chats that went there with the block get the state back that they had
     talkdelete { talk }                deletes a chat for good, for the player too
     talkpause  { on }                  on: nobody can send messages until it is lifted. Reading still works */
const TALK_PAGE = 50;
const TALK_BOXES = { wait: "state = 'open' AND lastby = 0", answered: "state = 'open' AND lastby = 1", done: "state = 'done'", spam: "state = 'spam'" };
Object.setPrototypeOf(TALK_BOXES, null);
// Files chats as spam. The days until it is deleted count from now, also for an old chat (see oldTalks()).
const TALK_TO_SPAM = "UPDATE talks SET was = state, spamat = ?1, state = 'spam' WHERE state != 'spam' AND ";
async function adminTalk(db, body, ctx) {
  const act = body.act, now = Date.now();
  await makeTalkTables(db);
  if (act === 'talks') {
    const where = TALK_BOXES[body.box], kind = TALK_KINDS.includes(body.kind) ? body.kind : null, from = Number.isInteger(body.from) && body.from > 0 ? body.from : 0;
    if (!where) return json({ error: 'Bad request' }, 400);
    const [counts, rows] = await db.batch([
      db.prepare("SELECT CASE WHEN state != 'open' THEN state WHEN lastby = 0 THEN 'wait' ELSE 'answered' END AS box, kind, COUNT(*) AS n FROM talks GROUP BY 1, 2"),
      // Who has waited longest comes first, everything else newest first.
      db.prepare(`SELECT t.id, t.owner, t.kind, t.state, t.last, t.lastby,
        (SELECT text FROM talkmsgs m WHERE m.talk = t.id ORDER BY m.id DESC LIMIT 1) AS newest,
        (SELECT COUNT(*) FROM talkmsgs m WHERE m.talk = t.id) AS n,
        (SELECT COUNT(*) FROM talkmsgs m WHERE m.talk = t.id AND m.id > t.aseen AND m.me = 0) AS fresh
        FROM talks t WHERE ${where} ${kind ? 'AND kind = ?3' : ''} ORDER BY t.last ${body.box === 'wait' ? 'ASC' : 'DESC'}, t.id LIMIT ?1 OFFSET ?2`).bind(TALK_PAGE + 1, from, ...(kind ? [kind] : [])),
    ]);
    const list = rows.results.slice(0, TALK_PAGE);
    talkPause = null;
    return json({
      ok: true, now, on: !await talkPaused(db), counts: counts.results.map((r) => [r.box, r.kind, r.n]), more: rows.results.length > TALK_PAGE,
      talks: list.map((t) => ({ id: t.id, as: talkName(t.owner), kind: t.kind, state: t.state, last: t.last, mine: !!t.lastby, newest: [...String(t.newest || '')].slice(0, 160).join(''), n: t.n, fresh: t.fresh })),
    });
  }
  if (act === 'talkpause') {
    await db.prepare("INSERT INTO talkset (k, v) VALUES ('paused', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(body.on ? '1' : '0').run();
    talkPause = null;
    return json({ ok: true, on: !body.on });
  }
  // Everything below is about one chat.
  const id = body.talk;
  if (typeof id !== 'string' || !TALK_ID.test(id)) return json({ error: 'Bad request' }, 400);
  const chat = await db.prepare('SELECT owner, state FROM talks WHERE id = ?').bind(id).first();
  if (!chat) return json({ error: 'This chat is gone. The player may have deleted it.', gone: true }, 404);
  if (act === 'talk') return adminOne(db, id);
  if (act === 'talkreply') {
    if (typeof body.mid !== 'string' || !TALK_MID.test(body.mid) || typeof body.text !== 'string') return json({ error: 'Bad request' }, 400);
    const text = body.text.length > TALK_TEXT * 12 ? body.text : talkText(body.text);
    if (!text) return json({ error: 'Write an answer first.' }, 400);
    if (text.length > TALK_TEXT * 4) return json({ error: 'That answer is too long.' }, 400);
    const [put] = await db.batch([
      db.prepare('INSERT INTO talkmsgs (talk, me, text, at, mid) SELECT ?1, 1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM talks WHERE id = ?1) ON CONFLICT DO NOTHING').bind(id, text, now, body.mid),
      // Only when this answer is the newest message. The admin page sends it again when the connection broke, and by then the
      // player may have written back: that message must not disappear from the list of those that wait.
      db.prepare('UPDATE talks SET last = ?1, lastby = 1, state = ?2 WHERE id = ?3 AND (SELECT mid FROM talkmsgs WHERE talk = ?3 ORDER BY id DESC LIMIT 1) = ?4').bind(now, body.done ? 'done' : 'open', id, body.mid),
    ]);
    if (put.meta.changes) { const job = pushTell(db, chat.owner); if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job; }
    return adminOne(db, id);
  }
  if (act === 'talkset') {
    if (body.kind !== undefined) {
      if (!TALK_KINDS.includes(body.kind)) return json({ error: 'Bad request' }, 400);
      await db.prepare('UPDATE talks SET kind = ? WHERE id = ?').bind(body.kind, id).run();
    }
    if (body.state !== undefined) {
      if (!['open', 'done', 'spam'].includes(body.state)) return json({ error: 'Bad request' }, 400);
      if (body.state === 'spam') await db.prepare(TALK_TO_SPAM + 'id = ?2').bind(now, id).run();
      else await db.prepare('UPDATE talks SET state = ? WHERE id = ?').bind(body.state, id).run();
    }
    return adminOne(db, id);
  }
  if (act === 'talkblock') {
    await db.batch(body.on ? [
      db.prepare('INSERT INTO talkblocks (owner, at) VALUES (?, ?) ON CONFLICT DO NOTHING').bind(chat.owner, now),
      db.prepare(TALK_TO_SPAM + 'owner = ?2').bind(now, chat.owner),
      db.prepare('DELETE FROM talkpush WHERE owner = ?').bind(chat.owner),
    ] : [
      db.prepare("UPDATE talks SET state = was WHERE owner = ?1 AND state = 'spam' AND spamat >= (SELECT at FROM talkblocks WHERE owner = ?1)").bind(chat.owner),
      db.prepare('DELETE FROM talkblocks WHERE owner = ?').bind(chat.owner),
    ]);
    return adminOne(db, id);
  }
  if (act === 'talkdelete') {
    await db.batch([
      db.prepare('DELETE FROM talkmsgs WHERE talk = ?').bind(id),
      db.prepare('DELETE FROM talks WHERE id = ?').bind(id),
      db.prepare('DELETE FROM talkpush WHERE owner = ?1 AND NOT EXISTS (SELECT 1 FROM talks WHERE owner = ?1)').bind(chat.owner),
    ]);
    return json({ ok: true });
  }
  return json({ error: 'Bad request' }, 400);
}
async function adminOne(db, id) {
  const [chat, msgs] = await db.batch([
    db.prepare(`SELECT t.*, (SELECT COUNT(*) FROM talks o WHERE o.owner = t.owner) AS chats, EXISTS (SELECT 1 FROM talkblocks b WHERE b.owner = t.owner) AS blocked,
      EXISTS (SELECT 1 FROM talkpush p WHERE p.owner = t.owner) AS told FROM talks t WHERE t.id = ?`).bind(id),
    db.prepare(`SELECT id, me, text, at FROM talkmsgs WHERE talk = ? ORDER BY id DESC LIMIT ${TALK_SHOW}`).bind(id),
  ]);
  const t = chat.results[0];
  if (!t) return json({ error: 'This chat is gone. The player may have deleted it.', gone: true }, 404);
  const list = msgs.results.reverse(), newest = list.reduce((n, m) => (m.me ? n : m.id), 0);
  if (newest > t.aseen) await db.prepare('UPDATE talks SET aseen = ?1 WHERE id = ?2 AND aseen < ?1').bind(newest, id).run();
  // read: the player has seen this answer. The owner never gets the player's key, not even the scrambled copy.
  return json({ ok: true, now: Date.now(), talk: {
    id: t.id, as: talkName(t.owner), kind: t.kind, state: t.state, at: t.at, chats: t.chats, blocked: !!t.blocked, told: !!t.told,
    msgs: list.map((m) => ({ me: !!m.me, text: m.text, at: m.at, read: !!m.me && m.id <= t.seen })),
  } });
}

/* ---------- Jurtu Rivals ----------
   A match that lasts a week, from Monday to Sunday, between two friends or in a group (the page is rivals/index.html, its code
   js/rivals.js).
   Every week has five games, the same five for everyone. A player gets three tries in each and the best one counts. The better
   score wins the game (nobody does if they are the same), and who wins the most games wins the week.
   - A player has one link. A friend who opens it is in a match with them, and so is the next friend: the tries belong to the
     player and not to the match, so they count against everyone they play that week.
   - A group is up to RIVAL_CROWD players with one link. In every game somebody gets a point for each player of the group they beat
     there, so it is the same rule as between two, and most points win the week. Who has no score this week yet is not counted.
     Nobody has to ask for a rematch: the group stays together and begins again at 0 every Monday. It is called after who made it,
     so there is no name to make up. Everyone in it has the link. Only who made it can take somebody out or make a new link, and
     when they leave themselves, the one who has been in it longest takes over.
   - Without a link nobody can find a player or start a match with them. There is nothing to write or upload: the profile
     pics are our own drawings (icons/pics/).
   - A try is used the moment its game starts. The server then gives out the game's ticket ("Real games only" above) and its
     dice (seed): the same dice for everyone in the same try of the same game, so both friends get the same course in the games
     where that can be. A score only counts with the ticket of its own try.
   - The week changes at midnight in Iceland (UTC). A game that began before that may still end: its score is taken for one more
     hour (RIVAL_LATE). After that the result is written down in table rivals, when one of the two looks at it or else in the
     week after, and then it can't change anymore. The tries themselves are deleted after RIVAL_KEEP weeks.
   GET  /api/rivals                        -> { ok }   yes, this server has it. Until then the site keeps Rivals hidden (js/sidebar.js)
   POST /api/rivals { act, name, pin, ... } where act is one of:
     week    { code, group }               -> { now, week, end, games, lower, crowd, from, gone }   needs no name and PIN. from: the
                                              name and pic of the player whose link has this code, gone: nobody has it (anymore).
                                              group: it is a group's link. Then from is { owner, players: [{ name, pic }] }
     see                                   -> everything the page shows, see rivalSee(). Most of the others answer the same
     join    { code }                      a match with the player whose link it is
     rematch { rival }                     a match with somebody they have played before
     try     { week, game, id }            -> { n, run, seed }   a try starts. id: 16 random letters, so that a try that is asked
                                              for twice (the first answer got lost) is only used once
     score   { week, game, n, score, run, sum }   how it ended. A try without a score is a try somebody left
     pic     { pic }                       -> { pic }   the player's profile pic: a free one, or one they have won
     link                                  a new link. The old one stops working
     off     { rival }                     no more matches with this player. The one that is running goes on for the other player
     group                                 makes a group (a player can make one). The answer says which one in group, as for enter
     enter   { code }                      into the group whose link this is
     add     { group, rival }              puts somebody they have had a match with in the group. Not somebody who left it themselves
     leave   { group }                     out of the group. With the link they can come back
     drop    { group, rival }              takes somebody out, only for who made the group. The link doesn't work for them anymore
     relink  { group }                     a new link for the group, only for who made it. The old one stops working
   What there is to win: a profile pic for every week somebody wins, against a friend or in a group, and eight badges. prizes()
   works that out from tables rivals and rivalplaces every time, so it is not written down anywhere, and weeks from before it existed
   count too.
   The tables are made here the first time they are needed:
   - rivalweeks: the five games of each week. They are picked when the week's first visitor comes and then they stay, also when this
     file changes. To pick a coming week yourself, put it in by hand (week: its Monday, games: five ids with a space between).
   - rivalcodes: the code in each player's link.
   - rivals: one row for every two players and week. a and b are their names in the order of the alphabet, wa and wb how many games each
     of them won (empty if one of the two never played, then the week does not count), back is 1 if the winner was behind on
     the last day, games has the best scores of both, and done is when the result was written down (0: not yet).
   - rivaltries: at is when the try started, got when its score came in.
   - rivaloff: name wants no more matches with other.
   - rivalgroups: id, code (in the link), owner (who made it), at, and done: the newest week whose results are written down.
   - rivalmembers: who is in which group. at is since when, gone since when not anymore (0: still in), and why is 1 if they were taken
     out, or 2 if they left.
   - rivalplaces: how a week ended in a group, one row for everybody who played: place, points, size (how many played), win (1: won
     the week), won (how many games they won), back (1: they won, and somebody was ahead of them when Sunday began), and games with
     their best scores.
   - pics: the profile pics. They are also on the leaderboards. */
const RIVAL_GAMES = { // Only games where two scores can be compared. The word is the kind of game: a week never has three of a kind.
  __proto__: null,
  snake: 'arcade', pong: 'arcade', breakout: 'arcade', invaders: 'arcade', muncher: 'arcade',
  flappy: 'run', runner: 'run', ski: 'run', chase: 'run',
  stack: 'aim', minigolf: 'aim', fishing: 'aim', slicerush: 'aim',
  lights: 'mind', memory: 'mind', higherlower: 'mind',
};
const RIVAL_FIRST = ['snake', 'minigolf', 'lights', 'stack', 'fishing']; // The games of the very first week, picked by oliver.
const RIVAL_TRIES = 3;
const RIVAL_MOST = 20; // Matches one player can have in one week.
const RIVAL_CROWD = 12; // Players in one group.
const RIVAL_GROUPS = 5; // Groups one player can be in at the same time.
const RIVAL_PAST = 8; // Weeks a group's page looks back.
const RIVAL_LATE = 60 * 60 * 1000;
const RIVAL_KEEP = 4;
const RIVAL_OLD = 150; // Old matches that are sent to the page at most. All of them are read, because they all count for prizes().
const RIVAL_LIMIT = 600; // What one visitor can save here in 10 minutes. A whole school counts as one visitor.
// The profile pics. All of them are in js/pics.js too. RIVAL_PICS are free. RIVAL_WINS are the ones to win, in this order: one for
// every week with a win. A new one goes in at the end, and players who have won more weeks than there were pics have it right away.
// Never take one away that somebody may have. The golden snake is in neither list, because nobody picks or keeps it: the site shows it
// next to whoever is number 1 in Snake (picOf() in js/arcade.js).
const RIVAL_PICS = ['snake', 'jurtu', 'alien', 'shark', 'skier', 'ninja', 'fish', 'melon', 'helmet', 'cube', 'eight', 'golf'];
const RIVAL_WINS = ['hotdog', 'basket', 'wing', 'muncher', 'queen', 'police', 'golem', 'count'];
const RIVAL_LETTERS = 'bcdfghjkmnpqrstvwxyz23456789'; // For the codes. No vowels, so a code is never a word.
const RIVAL_TABLES = ['pics', 'rivalcodes', 'rivaltries', 'rivaloff', 'rivalmembers', 'rivalplaces']; // Those with a player's name in the column name, for the admin page's delete.
const WEEK = 7 * 864e5, A_MONDAY = Date.parse('2026-12-21');
const weekOf = (ms) => dayOf(ms - (ms - A_MONDAY) % WEEK); // The Monday of that week, like '2026-12-21'.
const weekEnd = (week) => Date.parse(week) + WEEK;
const weeksBack = (week, n) => dayOf(Date.parse(week) - n * WEEK);

let picTable = false;
async function makePicTable(db) {
  if (picTable) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS pics (name TEXT PRIMARY KEY, pic TEXT NOT NULL, at INTEGER NOT NULL)').run();
  picTable = true;
}
async function picOf(db, name) {
  await makePicTable(db);
  const row = await db.prepare('SELECT pic FROM pics WHERE name = ?').bind(name).first();
  return row ? row.pic : null;
}
let rivalTables = false, rivalWeek = null;
async function makeRivalTables(db) {
  if (rivalTables) return;
  await makePicTable(db);
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS rivalweeks (week TEXT PRIMARY KEY, games TEXT NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS rivalcodes (name TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, at INTEGER NOT NULL)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS rivals (a TEXT NOT NULL, b TEXT NOT NULL, week TEXT NOT NULL, at INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0,
      wa INTEGER, wb INTEGER, back INTEGER NOT NULL DEFAULT 0, games TEXT, PRIMARY KEY (a, b, week)) WITHOUT ROWID`),
    db.prepare('CREATE INDEX IF NOT EXISTS rivals_by_b ON rivals (b)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS rivaltries (week TEXT NOT NULL, name TEXT NOT NULL, game TEXT NOT NULL, n INTEGER NOT NULL, at INTEGER NOT NULL,
      run TEXT NOT NULL, score INTEGER, got INTEGER, PRIMARY KEY (week, name, game, n)) WITHOUT ROWID`),
    db.prepare('CREATE TABLE IF NOT EXISTS rivaloff (name TEXT NOT NULL, other TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (name, other)) WITHOUT ROWID'),
    db.prepare('CREATE TABLE IF NOT EXISTS rivalgroups (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, owner TEXT NOT NULL, at INTEGER NOT NULL, done TEXT NOT NULL) WITHOUT ROWID'),
    db.prepare('CREATE INDEX IF NOT EXISTS rivalgroups_by_owner ON rivalgroups (owner)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS rivalmembers (grp TEXT NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL, gone INTEGER NOT NULL DEFAULT 0,
      why INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (grp, name)) WITHOUT ROWID`),
    db.prepare('CREATE INDEX IF NOT EXISTS rivalmembers_by_name ON rivalmembers (name)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS rivalplaces (grp TEXT NOT NULL, week TEXT NOT NULL, name TEXT NOT NULL, place INTEGER NOT NULL, points INTEGER NOT NULL,
      size INTEGER NOT NULL, win INTEGER NOT NULL, won INTEGER NOT NULL, back INTEGER NOT NULL, games TEXT NOT NULL, PRIMARY KEY (grp, week, name)) WITHOUT ROWID`),
    db.prepare('CREATE INDEX IF NOT EXISTS rivalplaces_by_name ON rivalplaces (name)'),
  ]);
  rivalTables = true;
}

// This week and its five games.
async function thisWeek(db, now) {
  const week = weekOf(now);
  if (rivalWeek && rivalWeek.week === week) return rivalWeek;
  const read = async () => (await db.prepare('SELECT week, games FROM rivalweeks WHERE week <= ? ORDER BY week DESC LIMIT 8').bind(week).all()).results.map((w) => ({ week: w.week, games: rivalGames(w.games) }));
  let weeks = await read();
  if (!weeks.length || weeks[0].week !== week) { // The first visitor of the week.
    const { meta } = await db.prepare('INSERT INTO rivalweeks (week, games) VALUES (?, ?) ON CONFLICT DO NOTHING').bind(week, pickFive(weeks.map((w) => w.games)).join(' ')).run();
    weeks = await read(); // Somebody else may have been first by a moment: then theirs count.
    if (meta.changes) try { await tidyRivals(db, week, now); } catch (e) { console.error('tidy rivals', e && e.message); }
  }
  return (rivalWeek = weeks[0]);
}
const rivalGames = (text) => text.split(' ').filter((g) => RIVAL_GAMES[g]);
// Five games for a new week. weeks: the games of the weeks before, the newest first. None of last week's come back, those that
// have waited longest go first, and there are at most two of a kind.
function pickFive(weeks) {
  if (!weeks.length) return RIVAL_FIRST;
  const waited = (g) => { const i = weeks.findIndex((games) => games.includes(g)); return i < 0 ? weeks.length : i; };
  const dice = new Map(Object.keys(RIVAL_GAMES).map((g) => [g, Math.random()])), kinds = {};
  return [...dice.keys()].filter((g) => waited(g) > 0).sort((x, y) => waited(y) - waited(x) || dice.get(x) - dice.get(y))
    .filter((g) => { const k = RIVAL_GAMES[g]; kinds[k] = (kinds[k] || 0) + 1; return kinds[k] <= 2; }).slice(0, 5);
}
// Once a week: results that nobody came to see are written down, and then the old tries can go.
async function tidyRivals(db, week, now) {
  const { results } = await db.prepare('SELECT a, b, week FROM rivals WHERE done = 0 AND week < ? LIMIT 500').bind(weeksBack(week, 1)).all();
  if (results.length) await judge(db, results, await triesOf(db, results.flatMap((r) => [[r.week, r.a], [r.week, r.b]])), now);
  // The groups. First those where nobody played in the weeks that are still open, all at once: there is nothing to work out.
  const last = weeksBack(week, 2), open = JSON.stringify(Array.from({ length: RIVAL_KEEP - 1 }, (_, i) => weeksBack(week, i + 2)));
  await db.prepare(`UPDATE rivalgroups SET done = ?1 WHERE done < ?1 AND NOT EXISTS (SELECT 1 FROM rivalmembers m CROSS JOIN json_each(?2) w
    CROSS JOIN rivaltries t ON t.week = w.value AND t.name = m.name WHERE m.grp = rivalgroups.id AND w.value > rivalgroups.done)`).bind(last, open).run();
  const { results: crews } = await db.prepare(`SELECT g.id, g.done, m.name, m.at, m.gone FROM (SELECT id, done FROM rivalgroups WHERE done < ? LIMIT 100) g
    JOIN rivalmembers m ON m.grp = g.id ORDER BY g.id, m.at, m.name`).bind(last).all();
  const groups = crewsOf(crews);
  await judgeGroups(db, groups, now);
  if (results.length === 500 || groups.length === 100) return; // There are more, and those still need their tries.
  await db.batch([
    db.prepare('DELETE FROM rivaltries WHERE week < ?').bind(weeksBack(week, RIVAL_KEEP)),
    db.prepare('DELETE FROM rivals WHERE done > 0 AND wa IS NULL AND week < ?').bind(weeksBack(week, RIVAL_KEEP)), // Weeks that did not count.
    db.prepare('DELETE FROM rivalmembers WHERE grp NOT IN (SELECT id FROM rivalgroups)'), // Of groups that everybody has left.
  ]);
}

// Reads the tries for a list of [week, name] and answers with a function: of(week, name) is that player's tries in that week.
async function triesOf(db, keys) {
  const { results } = await db.prepare(`SELECT t.week, t.name, t.game, t.n, t.score, t.got FROM json_each(?) k CROSS JOIN rivaltries t
    ON t.week = json_extract(k.value, '$[0]') AND t.name = json_extract(k.value, '$[1]') ORDER BY t.n`).bind(JSON.stringify([...new Map(keys.map((k) => [k.join(' '), k])).values()])).all();
  const all = new Map();
  for (const t of results) { const k = t.week + ' ' + t.name; if (!all.has(k)) all.set(k, []); all.get(k).push(t); }
  return (week, name) => all.get(week + ' ' + name) || [];
}
// Who is ahead: how many of the games a and b win with their best tries, and those scores. a and b are lists of tries. before: only
// the scores that had come in by then.
function standing(games, a, b, before = Infinity) {
  let wa = 0, wb = 0;
  const rows = games.map((g) => {
    const x = bestTry(g, a, before), y = bestTry(g, b, before);
    if (beats(g, x, y)) wa++; else if (beats(g, y, x)) wb++;
    return [g, x, y];
  });
  return { wa, wb, rows };
}
const bestTry = (g, tries, before = Infinity) => tries.reduce((s, t) => (t.game !== g || t.score === null || t.got >= before || (s !== null && !beats(g, t.score, s)) ? s : t.score), null);
// Is score x better than y in this game? null is no score: somebody who is the only one to play a game wins it.
const beats = (g, x, y) => x !== null && x !== y && (y === null || (GAMES[g].lowerWins ? x < y : x > y));
// The table of a group: in every game a point for each player somebody beats there. players: [name, tries] of everyone in it, and only those with
// a score somewhere count. Answers { name, place, points, win, won, games }, the best first. With the same points they share the place, and
// if they all have the same, nobody wins the week. won: the games in which they beat everyone. games: [[game, best score], ...].
// before: only counts the scores from before that time.
function groupTable(games, players, before) {
  const rows = players.map(([name, tries]) => ({ name, games: games.map((g) => [g, bestTry(g, tries, before)]) })).filter((r) => r.games.some(([, v]) => v !== null));
  for (const r of rows) {
    const beaten = r.games.map(([g, v], i) => rows.filter((o) => beats(g, v, o.games[i][1])).length);
    r.points = beaten.reduce((a, b) => a + b, 0);
    r.won = rows.length > 1 ? beaten.filter((n) => n === rows.length - 1).length : 0;
  }
  rows.sort((x, y) => y.points - x.points);
  for (const r of rows) { r.place = 1 + rows.filter((o) => o.points > r.points).length; r.win = r.place === 1 && r.points > rows[rows.length - 1].points ? 1 : 0; }
  return rows;
}
// Works out matches of weeks that are over (rows of table rivals, which get wa, wb, back and games), and writes down those that
// can't change anymore.
async function judge(db, rows, of, now) {
  if (!rows.length) return;
  const games = await gamesOf(db, rows.map((r) => r.week));
  for (const r of rows) {
    const five = games.get(r.week) || [], a = of(r.week, r.a), b = of(r.week, r.b), end = standing(five, a, b);
    const counts = [a, b].every((tries) => tries.some((t) => t.score !== null)); // Both of them have played.
    // Behind at the start of the last day, or after any score that came in on it, and still the winner.
    const sunday = weekEnd(r.week) - 864e5, ahead = Math.sign(end.wa - end.wb);
    const back = ahead !== 0 && [sunday, ...[...a, ...b].filter((t) => t.got >= sunday).map((t) => t.got + 1)].some((ms) => { const s = standing(five, a, b, ms); return Math.sign(s.wa - s.wb) === -ahead; });
    Object.assign(r, { wa: counts ? end.wa : null, wb: counts ? end.wb : null, back: counts && back ? 1 : 0, games: JSON.stringify(end.rows) });
  }
  const over = rows.filter((r) => now >= weekEnd(r.week) + RIVAL_LATE);
  if (!over.length) return;
  await db.prepare(`UPDATE rivals SET done = ?1, wa = v.wa, wb = v.wb, back = v.back, games = v.games FROM (SELECT json_extract(value, '$.a') AS a, json_extract(value, '$.b') AS b,
    json_extract(value, '$.week') AS week, json_extract(value, '$.wa') AS wa, json_extract(value, '$.wb') AS wb, json_extract(value, '$.back') AS back, json_extract(value, '$.games') AS games FROM json_each(?2)) v
    WHERE rivals.a = v.a AND rivals.b = v.b AND rivals.week = v.week AND rivals.done = 0`).bind(now, JSON.stringify(over)).run();
  for (const r of over) r.done = now;
}
// The games of these weeks: a Map.
async function gamesOf(db, weeks) {
  const { results } = await db.prepare('SELECT week, games FROM rivalweeks WHERE week IN (SELECT value FROM json_each(?))').bind(JSON.stringify([...new Set(weeks)])).all();
  return new Map(results.map((w) => [w.week, rivalGames(w.games)]));
}
// Groups with their players, from rows that have a group's id, code, owner and done and one player's name, at and gone.
function crewsOf(rows) {
  const all = new Map();
  for (const { id, code, owner, done, ...m } of rows) { if (!all.has(id)) all.set(id, { id, code, owner, done, who: [] }); all.get(id).who.push(m); }
  return [...all.values()];
}
// The same as judge(), for groups: works out their weeks that are over and not written down yet, and writes down those that can't change
// anymore. Answers the new rows of table rivalplaces, also those that are not sure yet (final: false).
async function judgeGroups(db, groups, now) {
  const week = weekOf(now), sure = weeksBack(weekOf(now - RIVAL_LATE), 1), open = []; // sure: the newest week that all scores are in of.
  for (const g of groups) {
    for (let n = RIVAL_KEEP; n > 0; n--) { // Of the weeks before there are no tries anymore.
      const w = weeksBack(week, n), end = weekEnd(w);
      if (w > g.done) open.push({ grp: g.id, week: w, who: g.who.filter((m) => m.at < end && (!m.gone || m.gone >= end)).map((m) => m.name) });
    }
  }
  if (!open.length) return [];
  const of = await triesOf(db, open.flatMap((o) => o.who.map((name) => [o.week, name]))), games = await gamesOf(db, open.map((o) => o.week));
  const rows = open.flatMap((o) => {
    const five = games.get(o.week) || [], players = o.who.map((name) => [name, of(o.week, name)]), table = groupTable(five, players);
    const early = groupTable(five, players, weekEnd(o.week) - 864e5), had = (name) => (early.find((r) => r.name === name) || { points: 0 }).points; // As it stood when Sunday began.
    return table.length < 2 ? [] : table.map((r) => ({ ...r, grp: o.grp, week: o.week, size: table.length, back: r.win && early.some((e) => e.points > had(r.name)) ? 1 : 0,
      games: JSON.stringify(r.games), final: o.week <= sure })); // One player alone is no match.
  });
  if (groups.some((g) => g.done < sure)) await db.batch([
    db.prepare(`INSERT INTO rivalplaces (grp, week, name, place, points, size, win, won, back, games) SELECT json_extract(value, '$.grp'), json_extract(value, '$.week'),
      json_extract(value, '$.name'), json_extract(value, '$.place'), json_extract(value, '$.points'), json_extract(value, '$.size'), json_extract(value, '$.win'),
      json_extract(value, '$.won'), json_extract(value, '$.back'), json_extract(value, '$.games') FROM json_each(?) WHERE true ON CONFLICT DO NOTHING`).bind(JSON.stringify(rows.filter((r) => r.final))),
    db.prepare('UPDATE rivalgroups SET done = ?1 WHERE done < ?1 AND id IN (SELECT value FROM json_each(?2))').bind(sure, JSON.stringify(groups.map((g) => g.id))),
  ]);
  return rows;
}

// What their weeks have brought a player: badges (their ids in js/progress.js) and pics, the oldest first. rows: all their matches of weeks
// that are over, after judge(). places: their rows of table rivalplaces. Each one gets a list, got, of what came with it.
function prizes(rows, places, name) {
  const badges = [], pics = [], met = {}, all = [...places.map((r) => Object.assign(r, { at: 0 })), ...rows]; // In a week the groups come first.
  let week = '', hit = true, run = 0, won = 0; // hit: there is a win in this week already. run: how many weeks they played were won in a row. won: all of them.
  for (const r of all.sort((x, y) => (x.week < y.week ? -1 : x.week > y.week ? 1 : x.at - y.at))) {
    r.got = [];
    if (r.wa === null) continue; // One of the two never played, so it does not count.
    const give = (list, id) => { if (id && !list.includes(id)) { list.push(id); r.got.push(id); } };
    const [me, them, other] = r.grp ? [r.won, 0, ''] : r.a === name ? [r.wa, r.wb, r.b] : [r.wb, r.wa, r.a]; // me: the games they won.
    if (r.week !== week) { if (!hit) run = 0; week = r.week; hit = false; }
    give(badges, 'rivalfirst');
    if (other) met[other] = (met[other] || 0) + 1;
    if (other && met[other] >= 10) give(badges, 'rivalold');
    if (r.grp && r.size >= RIVAL_CROWD) give(badges, 'rivalfull');
    if (r.grp ? !r.win : me <= them) continue;
    give(badges, 'rivalwon');
    if (r.grp) give(badges, 'rivalgroup');
    if (r.back) give(badges, 'rivalback');
    if (me === 5) give(badges, 'rivalsweep');
    if (hit) continue; // Two friends beaten in one week is still one week won.
    hit = true;
    if (++run >= 3) give(badges, 'rivalhat');
    give(pics, RIVAL_WINS[won++]);
  }
  return { badges, pics };
}

// The player whose link has this code: { name, pic }, or null.
async function linkOwner(db, code) {
  if (typeof code !== 'string' || !/^[a-z0-9]{8}$/.test(code)) return null;
  return db.prepare('SELECT c.name, p.pic FROM rivalcodes c JOIN players o ON o.name = c.name AND o.pin != ? LEFT JOIN pics p ON p.name = c.name WHERE c.code = ?').bind(BANNED, code).first();
}
const newCode = () => [...crypto.getRandomValues(new Uint8Array(8))].map((n) => RIVAL_LETTERS[n % RIVAL_LETTERS.length]).join('');
// Gives a player a code, or with again a new one.
async function giveCode(db, name, again) {
  const code = newCode();
  const [, row] = await db.batch([
    db.prepare(`INSERT INTO rivalcodes (name, code, at) VALUES (?, ?, ?) ON CONFLICT (name) DO ${again ? 'UPDATE SET code = excluded.code, at = excluded.at' : 'NOTHING'}`).bind(name, code, Date.now()),
    db.prepare('SELECT code FROM rivalcodes WHERE name = ?').bind(name),
  ]);
  return row.results[0].code;
}

// The group whose link has this code: { id, owner, players: [{ name, pic }] }, or null.
async function linkGroup(db, code) {
  if (typeof code !== 'string' || !/^[a-z0-9]{8}$/.test(code)) return null;
  const { results } = await db.prepare(`SELECT g.id, g.owner, m.name, p.pic FROM rivalgroups g JOIN rivalmembers m ON m.grp = g.id AND m.gone = 0
    JOIN players o ON o.name = m.name AND o.pin != ? LEFT JOIN pics p ON p.name = m.name WHERE g.code = ? ORDER BY m.at, m.name`).bind(BANNED, code).all();
  return results.length ? { id: results[0].id, owner: results[0].owner, players: results.map((r) => ({ name: r.name, pic: r.pic })) } : null;
}
// Puts a player in a group. again: who may come back, those who were taken out (1) or those who left (2). Answers nothing, or why it can't be:
// out or left (they are one of the others), full (the group) or many (they are in too many groups).
async function intoGroup(db, grp, name, again, now) {
  const [, there] = await db.batch([
    db.prepare(`INSERT INTO rivalmembers (grp, name, at) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM rivalmembers WHERE grp = ?1 AND gone = 0) < ${RIVAL_CROWD}
      AND (SELECT COUNT(*) FROM rivalmembers WHERE name = ?2 AND gone = 0) < ${RIVAL_GROUPS}
      ON CONFLICT (grp, name) DO UPDATE SET at = excluded.at, gone = 0, why = 0 WHERE rivalmembers.gone > 0 AND rivalmembers.why = ?4`).bind(grp, name, now, again),
    db.prepare('SELECT SUM(gone = 0) AS players, SUM(name = ?2 AND gone = 0) AS yes, MAX(CASE WHEN name = ?2 THEN why END) AS why FROM rivalmembers WHERE grp = ?1').bind(grp, name),
  ]);
  const { players, yes, why } = there.results[0];
  return yes ? '' : why && why !== again ? ['', 'out', 'left'][why] : players >= RIVAL_CROWD ? 'full' : 'many';
}
// After somebody has gone out of a group they made: the one who has been in it longest has it now. A group with nobody in it goes.
const passOn = (db, name) => [
  db.prepare(`UPDATE rivalgroups SET owner = COALESCE((SELECT m.name FROM rivalmembers m WHERE m.grp = rivalgroups.id AND m.gone = 0 ORDER BY m.at, m.name LIMIT 1), '')
    WHERE owner = ?1 AND NOT EXISTS (SELECT 1 FROM rivalmembers m WHERE m.grp = rivalgroups.id AND m.name = ?1 AND m.gone = 0)`).bind(name),
  db.prepare("DELETE FROM rivalgroups WHERE owner = ''"),
];
// The dice for one try. Nobody can work them out before that try starts.
async function rivalSeed(db, week, game, n) {
  const sign = await crypto.subtle.sign('HMAC', await getRunKey(db), new TextEncoder().encode(['rivals', week, game, n].join('|')));
  return new DataView(sign).getUint32(0);
}
const rivalLower = Object.keys(RIVAL_GAMES).filter((g) => GAMES[g].lowerWins);

/* Everything the page shows:
   now, week (its Monday), end (when it is over), games, tries (how many each player gets), lower (the games where fewer is better)
   name, code (for the link), pics: { name: pic } of the player and everyone below
   mine: { game: [score or null, ...] }, one for each try used. null: no score (left, or still playing)
   rivals: this week's matches, [{ name, at, tries: the same as mine }], the oldest first
   past: the weeks before, the newest first: [{ name, week, me, them, games: [[game, my best, their best], ...], final, got }]. me and them
         are the games won, or null if the week did not count. final: the last scores are in. got: the badges and pics that came with it
   won, badges: all the pics and badges the player has won, see prizes()
   crowd: how many players fit in a group
   groups: the groups they are in, [{ id, code, owner, players: [{ name, at, tries }] }], the player too. Those who have been in it longest first
   weeks: how the last weeks ended in those groups, the newest first: [{ group, week, final, got, table }]. table: what groupTable() answers */
async function rivalState(db, name) {
  const now = Date.now(), { week, games } = await thisWeek(db, now), cols = 'SELECT a, b, week, at, done, wa, wb, back, games FROM rivals WHERE';
  const [asA, asB, codes, off, mates, places, tables] = await db.batch([
    db.prepare(`${cols} a = ?`).bind(name),
    db.prepare(`${cols} b = ?`).bind(name),
    db.prepare('SELECT code FROM rivalcodes WHERE name = ?').bind(name),
    db.prepare('SELECT other FROM rivaloff WHERE name = ?').bind(name),
    db.prepare(`SELECT g.id, g.code, g.owner, g.done, x.name, x.at, x.gone FROM rivalmembers m JOIN rivalgroups g ON g.id = m.grp JOIN rivalmembers x ON x.grp = g.id
      WHERE m.name = ? AND m.gone = 0 ORDER BY m.at, g.id, x.at, x.name`).bind(name),
    db.prepare('SELECT grp, week, size, win, won, back FROM rivalplaces WHERE name = ?').bind(name),
    db.prepare(`SELECT p.grp, p.week, p.name, p.place, p.points, p.win, p.games FROM rivalmembers m JOIN rivalplaces p ON p.grp = m.grp
      WHERE m.name = ? AND m.gone = 0 AND p.week >= ? ORDER BY p.week DESC, p.place, p.name`).bind(name, weeksBack(week, RIVAL_PAST)),
  ]);
  const all = [...asA.results, ...asB.results], gone = new Set(off.results.map((r) => r.other)), other = (r) => (r.a === name ? r.b : r.a);
  const groups = crewsOf(mates.results), fresh = await judgeGroups(db, groups, now), here = (m) => !m.gone, rows = [...tables.results, ...fresh];
  const crew = new Set([...groups.flatMap((g) => g.who.filter(here)), ...rows].map((m) => m.name));
  const { results: faces } = await db.prepare(`SELECT n.value AS name, p.pic FROM json_each(?) n LEFT JOIN pics p ON p.name = n.value
    WHERE NOT EXISTS (SELECT 1 FROM players WHERE name = n.value AND pin = ?)`).bind(JSON.stringify([...new Set([name, ...all.map(other), ...crew])]), BANNED).all();
  const pics = Object.fromEntries(faces.filter((r) => !gone.has(r.name) || crew.has(r.name)).map((r) => [r.name, r.pic])); // Without those the player or the owner has shut out.
  const list = all.filter((r) => other(r) in pics && !gone.has(other(r))).sort((x, y) => (x.week < y.week ? 1 : x.week > y.week ? -1 : x.at - y.at));
  const running = list.filter((r) => r.week === week), old = all.filter((r) => r.week < week), open = old.filter((r) => !r.done);
  const of = await triesOf(db, [...[name, ...running.map(other), ...groups.flatMap((g) => g.who.filter(here).map((m) => m.name))].map((n) => [week, n]), ...open.flatMap((r) => [[r.week, r.a], [r.week, r.b]])]);
  await judge(db, open, of, now);
  const own = [...places.results, ...fresh.filter((r) => r.name === name)];
  const { pics: won, badges } = prizes(old, own, name); // Also from weeks against somebody they don't see here anymore.
  const scores = (tries) => { const out = {}; for (const t of tries) (out[t.game] = out[t.game] || []).push(t.score); return out; };
  return {
    ok: true, now, week, end: weekEnd(week), games, tries: RIVAL_TRIES, lower: rivalLower, won, badges,
    name, code: codes.results[0] ? codes.results[0].code : await giveCode(db, name), pics,
    mine: scores(of(week, name)),
    rivals: running.map((r) => ({ name: other(r), at: r.at, tries: scores(of(week, other(r))) })),
    past: list.filter((r) => r.week < week).slice(0, RIVAL_OLD).map((r) => {
      const flip = r.b === name, rows = JSON.parse(r.games || '[]');
      return { name: other(r), week: r.week, me: flip ? r.wb : r.wa, them: flip ? r.wa : r.wb, games: flip ? rows.map(([g, x, y]) => [g, y, x]) : rows, final: r.done > 0, got: r.got };
    }),
    crowd: RIVAL_CROWD,
    groups: groups.map((g) => ({ id: g.id, code: g.code, owner: g.owner, players: g.who.filter((m) => here(m) && m.name in pics).map((m) => ({ name: m.name, at: m.at, tries: scores(of(week, m.name)) })) })),
    weeks: own.filter((o) => o.week >= weeksBack(week, RIVAL_PAST) && groups.some((g) => g.id === o.grp)).sort((x, y) => (x.week < y.week ? 1 : x.week > y.week ? -1 : 0)).map((o) => ({
      group: o.grp, week: o.week, final: o.final !== false, got: o.got,
      table: rows.filter((r) => r.grp === o.grp && r.week === o.week && r.name in pics).map((r) => ({ name: r.name, place: r.place, points: r.points, win: r.win, games: JSON.parse(r.games) })),
    })),
  };
}
const rivalSee = async (db, name, more) => json({ ...await rivalState(db, name), ...more });

async function rivals(request, env) {
  if (request.method === 'GET') return json({ ok: true, crowd: RIVAL_CROWD });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!SITES.includes(request.headers.get('origin'))) return json({ error: 'Forbidden' }, 403);
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'Bad request' }, 400); }
  if (!body || typeof body !== 'object' || Object.values(body).some((v) => v !== null && typeof v === 'object')) return json({ error: 'Bad request' }, 400);
  const db = env.DB, now = Date.now(), act = body.act;
  await makeRivalTables(db);
  const { week, games } = await thisWeek(db, now);
  if (act === 'week') {
    const from = body.code ? await (body.group ? linkGroup : linkOwner)(db, body.code) : null;
    if (from) delete from.id; // Only for who is in the group.
    return json({ ok: true, now, week, end: weekEnd(week), games, tries: RIVAL_TRIES, lower: rivalLower, crowd: RIVAL_CROWD, from, gone: !!body.code && !from });
  }

  const who = await visitor(request, env), name = cleanName(body.name);
  if (!name) return json({ error: 'Type a name first (A-Z, 0-9).' }, 400);
  const me = await loginOnly(db, name, body.pin, who);
  if (me.error) return json({ error: me.error, taken: !!me.taken }, me.status);
  if (act === 'see') return rivalSee(db, name);
  if (!await maySave(db, 'rival ' + who, now, RIVAL_LIMIT)) return json({ error: 'Slow down! Try again in a few minutes.' }, 429);

  if (act === 'pic') {
    if (!RIVAL_PICS.includes(body.pic) && !(await rivalState(db, name)).won.includes(body.pic)) return json({ error: 'You have to win this pic first.' }, 400);
    await db.prepare('INSERT INTO pics (name, pic, at) VALUES (?, ?, ?) ON CONFLICT (name) DO UPDATE SET pic = excluded.pic, at = excluded.at').bind(name, body.pic, now).run();
    return json({ ok: true, pic: body.pic });
  }
  if (act === 'link') {
    await giveCode(db, name, true);
    return rivalSee(db, name);
  }
  if (act === 'try') {
    if (body.week !== week) return json({ error: 'A new week has started.', stale: true }, 409); // The page was still open from last week.
    if (!games.includes(body.game) || typeof body.id !== 'string' || !/^[A-Za-z0-9_-]{16}$/.test(body.id)) return json({ error: 'Bad request' }, 400);
    const key = [week, name, body.game];
    const [, mine] = await db.batch([
      db.prepare(`INSERT INTO rivaltries (week, name, game, n, at, run) SELECT ?1, ?2, ?3, u.n + 1, ?4, ?5
        FROM (SELECT COUNT(*) AS n, COALESCE(SUM(run = ?5), 0) AS same FROM rivaltries WHERE week = ?1 AND name = ?2 AND game = ?3) u
        WHERE u.n < ${RIVAL_TRIES} AND u.same = 0`).bind(...key, now, body.id),
      db.prepare('SELECT n, at FROM rivaltries WHERE week = ?1 AND name = ?2 AND game = ?3 AND run = ?4').bind(...key, body.id),
    ]);
    const t = mine.results[0];
    if (!t) return json({ error: 'You have used all your tries in this game.', used: true }, 409);
    return json({ ok: true, n: t.n, run: await ticket(db, RUN_OF[body.game] || body.game, t.at, body.id), seed: await rivalSeed(db, week, body.game, t.n) });
  }
  if (act === 'score') {
    const rules = RIVAL_GAMES[body.game] && GAMES[body.game], score = Number(body.score);
    if (!rules || body.score === null || !Number.isInteger(score) || score < (rules.min ?? 0) || score > rules.max || !isDay(body.week)) return json({ error: 'Invalid score' }, 400);
    if (now >= weekEnd(body.week) + RIVAL_LATE) return json({ error: 'That week is over.', late: true }, 409);
    const real = await realRun(db, body, name, score, null, now);
    if (real.why) return json({ error: 'Invalid score' }, 400);
    // The first score of a try counts. If it is there already, it was sent twice.
    await db.prepare('UPDATE rivaltries SET score = ?, got = ? WHERE week = ? AND name = ? AND game = ? AND n = ? AND run = ? AND score IS NULL')
      .bind(score, now, body.week, name, body.game, Number(body.n) || 0, real.id).run();
    return rivalSee(db, name);
  }
  // Somebody they have had a match with, and who isn't banned.
  const friend = (old) => old && db.prepare(`SELECT o.name FROM players o WHERE o.name = ?1 AND o.pin != ?3
    AND EXISTS (SELECT 1 FROM rivals WHERE a = min(?1, ?2) AND b = max(?1, ?2))`).bind(old, name, BANNED).first();
  const NO_LINK = { error: 'This link does not work anymore. Ask your friend for a new one.', gone: true };
  if (act === 'join' || act === 'rematch') {
    const old = act === 'rematch' && cleanName(body.rival);
    const to = act === 'join' ? await linkOwner(db, body.code) : await friend(old);
    const shut = act === 'join' ? NO_LINK : { error: (old || 'Your friend') + ' can\'t play right now.' };
    if (!to) return json(shut, 404);
    if (to.name === name) return json({ error: 'This is your own link. Send it to a friend!', own: true }, 400);
    if (await db.prepare('SELECT 1 AS yes FROM rivaloff WHERE name = ? AND other = ?').bind(to.name, name).first()) return json(shut, 404);
    const [a, b] = [name, to.name].sort(), count = (n) => `(SELECT COUNT(*) FROM rivals WHERE week = ?3 AND (a = ?${n} OR b = ?${n}))`;
    const [, , there] = await db.batch([
      db.prepare('DELETE FROM rivaloff WHERE name = ? AND other = ?').bind(name, to.name), // They want to play again after all.
      db.prepare(`INSERT INTO rivals (a, b, week, at) SELECT ?1, ?2, ?3, ?4 WHERE ${count(1)} < ${RIVAL_MOST} AND ${count(2)} < ${RIVAL_MOST} ON CONFLICT DO NOTHING`).bind(a, b, week, now),
      db.prepare('SELECT 1 AS yes FROM rivals WHERE a = ? AND b = ? AND week = ?').bind(a, b, week),
    ]);
    if (!there.results[0]) return json({ error: 'One of you has no room for more matches this week.', full: true }, 409);
    return rivalSee(db, name, { with: to.name });
  }
  if (act === 'off') {
    const rival = cleanName(body.rival);
    if (!rival || rival === name) return json({ error: 'Bad request' }, 400);
    await db.prepare('INSERT INTO rivaloff (name, other, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(name, rival, now).run();
    return rivalSee(db, name);
  }

  // Groups.
  const FULL = { error: 'This group is full. ' + RIVAL_CROWD + ' players are in it.', full: true };
  const MANY = { error: 'You are in ' + RIVAL_GROUPS + ' groups already. Leave one first.', many: true };
  if (act === 'group') {
    const id = newCode();
    const [, , own] = await db.batch([
      db.prepare(`INSERT INTO rivalgroups (id, code, owner, at, done) SELECT ?1, ?2, ?3, ?4, ?5 WHERE NOT EXISTS (SELECT 1 FROM rivalgroups WHERE owner = ?3)
        AND (SELECT COUNT(*) FROM rivalmembers WHERE name = ?3 AND gone = 0) < ${RIVAL_GROUPS}`).bind(id, newCode(), name, now, weeksBack(week, 1)),
      db.prepare('INSERT INTO rivalmembers (grp, name, at) SELECT id, owner, at FROM rivalgroups WHERE id = ?').bind(id),
      db.prepare('SELECT id FROM rivalgroups WHERE owner = ? ORDER BY at LIMIT 1').bind(name),
    ]);
    if (!own.results[0]) return json(MANY, 409);
    return rivalSee(db, name, { group: own.results[0].id });
  }
  if (act === 'enter') {
    const to = await linkGroup(db, body.code);
    if (!to) return json(NO_LINK, 404);
    const no = await intoGroup(db, to.id, name, 2, now);
    if (no) return json(no === 'full' ? FULL : no === 'many' ? MANY : { error: 'You can\'t join this group.', gone: true }, 409);
    return rivalSee(db, name, { group: to.id });
  }
  if (['add', 'leave', 'drop', 'relink'].includes(act)) {
    const grp = typeof body.group === 'string' ? body.group : '', rival = cleanName(body.rival);
    const in_ = await db.prepare('SELECT g.owner FROM rivalgroups g JOIN rivalmembers m ON m.grp = g.id WHERE g.id = ? AND m.name = ? AND m.gone = 0').bind(grp, name).first();
    if (!in_) return json({ error: 'You are not in this group anymore.', gone: true }, 404);
    const boss = in_.owner === name;
    if (act === 'leave') {
      await db.batch([db.prepare('UPDATE rivalmembers SET gone = ?, why = 2 WHERE grp = ? AND name = ?').bind(now, grp, name), ...passOn(db, name)]);
      return rivalSee(db, name);
    }
    if (act === 'add') {
      const cant = { error: (rival || 'Your friend') + ' can\'t play right now.' };
      if (!await friend(rival) || await db.prepare('SELECT 1 AS yes FROM rivaloff WHERE name = ? AND other = ?').bind(rival, name).first()) return json(cant, 404);
      const no = await intoGroup(db, grp, rival, boss ? 1 : 0, now);
      if (no) return json(no === 'full' ? FULL : no === 'many' ? { error: rival + ' is in ' + RIVAL_GROUPS + ' groups already.' } : { error: no === 'left' ? rival + ' has left this group. With the link they can come back.' : 'Only ' + in_.owner + ' can let ' + rival + ' in again.' }, 409);
      return rivalSee(db, name, { group: grp });
    }
    if (!boss) return json({ error: 'Only ' + in_.owner + ' can do that.' }, 403);
    if (act === 'drop') {
      if (rival === name) return json({ error: 'Bad request' }, 400);
      await db.prepare('UPDATE rivalmembers SET gone = ?, why = 1 WHERE grp = ? AND name = ? AND gone = 0').bind(now, grp, rival).run();
    } else {
      await db.batch([ // With the new link everybody can come in again, also who was taken out.
        db.prepare('UPDATE rivalgroups SET code = ? WHERE id = ?').bind(newCode(), grp),
        db.prepare('DELETE FROM rivalmembers WHERE grp = ? AND why = 1').bind(grp),
      ]);
    }
    return rivalSee(db, name, { group: grp });
  }
  return json({ error: 'Bad request' }, 400);
}
