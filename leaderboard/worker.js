/* jurtu.com leaderboard: a Cloudflare Worker that keeps the top scores for every game in a D1 database.
   It runs on pocketarcade.net/api/* (that domain's DNS is on Cloudflare). The site itself lives on jurtu.com,
   so the games call https://pocketarcade.net/api/... from there, and the CORS headers below allow that.
   Every board is all time: each name's best score ever in that game. It never resets.
   GET  /api/scores?game=snake[&name=BOB]  -> { scores: [{ name, score }, ...], total, me, all: true }   (the top 10)
   POST /api/scores { game, name, pin, score } -> { ok: true, scores, total, me, all: true }
   me is { rank, score } for that name's best score (also when it is outside the top 10), or null.
   Names belong to one player. The first player to use a name claims it with a 4-digit PIN they pick; after that the name
   only works with that PIN (on any device). Two players can have the same PIN, since it always goes with the name.
   POST /api/name { name, pin }           -> { ok: true, name, created }   (claims a free name, or checks the PIN)
   Scores also need the name's PIN, and a free name is claimed by its first score.
   Which games are played most (the front page puts those first):
   GET  /api/plays                        -> { days: 30, plays: { ski: 120, snake: 80, ... } }   (the last 30 days)
   POST /api/plays { game }               -> { ok: true }   (counts one play; one per visitor per game per day)
   Thumbs up (see "Likes" further down). The answer to GET /api/plays also carries them, so the front page asks once:
   liked: the games with at least one like, most liked first; likes: { game: number }, only for games with 100 or more.
   POST /api/likes { game, dev, on }      -> { ok: true, on }   (dev: the device's own random id; on: false takes the like back)
   A player's scores and badges on every device (see "Profiles" further down):
   POST /api/profile { name, pin[, data] } -> { ok: true, name, data, best, lower }   (needs the name's PIN)
   Jurtu TV, the screen on the front page that plays the best runs of the day back (see "Jurtu TV" further down).
   The answer to GET /api/plays also carries tv: the runs there are, [{ game, day, name, score, at }, ...].
   GET  /api/tv?game=snake&day=2026-12-11&name=BOB -> { game, day, name, score, at, tape }   (one recorded run)
   POST /api/tv { game, name, pin, score, tape }   -> { ok: true, on, day, top }   (on: it is now one of the day's best) */

// The best score a very good player can really reach in each game (for Memory, the fewest moves).
// Anything outside is refused, so a faked "Snake: 400" can't take the top spot. Raise a number if real players hit it.
const GAMES = {
  snake: { max: 397, tv: true }, // The 20x20 board is full at 397 fruit. tv: its runs can be on Jurtu TV (see "Jurtu TV" below).
  runner: { max: 30000 }, // About 6 minutes at top speed.
  breakout: { max: 50000 }, // 400 x level points per board, so about 15 boards.
  memory: { min: 8, max: 999, lowerWins: true }, // 8 moves is a perfect game.
  pong: { max: 200 },
  snapgrid: { max: 1000000 },
  invaders: { max: 50000, tv: true }, // 810 points per wave, so about 60 waves.
  flappy: { max: 1000, tv: true }, // Sleigh Ride (it was called Flappy, so it keeps the old id and scores).
  muncher: { max: 200000 },
  rhythm: { max: 2000000 }, // Rhythm Jumper Endless: 1 a beat, 50 a coin, 10-30 a jump times the combo (up to x8). At most about 20000 a minute.
  chase: { max: 60000 }, // 10 points a second plus coins and crashes, so about an hour of play.
  ski: { max: 10000000 }, // Ten million: long runs with big trick combos add up.
  tower: { max: 500000 }, // Monster coins plus 10 x wave for each wave survived. Wave 60 is about 100000.
  fishing: { max: 20000 }, // One 60-second round. A Lake Shark is about 1500 at most.
  stack: { max: 5000, tv: true }, // Stack Tower, in blocks.
  minigolf: { min: 9, max: 63, lowerWins: true }, // Shots for 9 holes: 9 is all holes in one, 7 a hole is the most.
  words: { max: 100000 }, // Word Guesser: 10 to 60 points a word.
  higherlower: { max: 1000 }, // Higher or Lower: right guesses in a row.
  pool: { max: 100000 }, // 3D Pool: points for balls potted plus a win bonus, against the computer.
  pingpong: { max: 1000 }, // Ping Pong: 1 a point won, 10 a game won, 40 for winning the match (best of 3).
  territory: { max: 1000000 }, // Territory.io: 1 a square of land captured and 100 a knock-out, x2 on Normal and x3 on Hard. Endless, so the cap is generous.
  fliprider: { max: 40000 }, // Flip Rider: the total of the best points on its 20 levels, at most 2000 a level.
  lights: { min: 100, max: 1000, lowerWins: true }, // Start Lights: the average of 5 reaction times in milliseconds. Under 100 is a jump start in the game, 1000 its slowest time.
  gp: { max: 0 }, // Apex GP has no board of its own (max 0 refuses every score), only one per track below. This line lets its plays be counted.
  // Apex GP: the fastest lap on each track, in hundredths of a second (6812 = 1:08.12). Lower is better.
  // The min is well below the best lap the game allows, so only made-up times are refused.
  gpharbour: { min: 6600, max: 30000, lowerWins: true }, // Harbour City: a perfect lap is about 1:20.
  gpvalley: { min: 6800, max: 30000, lowerWins: true }, // Pine Valley: a perfect lap is about 1:22.
  gpdunes: { min: 7500, max: 30000, lowerWins: true }, // Dune Lights: a perfect lap is about 1:30.
};

// Names that are refused. Checked after removing spaces, dashes and look-alike digits (5H1T -> SHIT).
// LONG words are blocked anywhere in a name; SHORT ones only as the whole name, so a name like CLASS still works.
const LONG = ['FUCK', 'SHIT', 'CUNT', 'BITCH', 'DICK', 'COCK', 'PUSSY', 'WHORE', 'SLUT', 'FAG', 'NIGG', 'NIGA', 'RETARD',
  'PENIS', 'VAGINA', 'BOOB', 'PORN', 'NAZI', 'HITLER', 'KKK', 'WANK', 'TWAT', 'BASTARD', 'ASSHOLE', 'DILDO',
  'KUNTA', 'TYPPI', 'HORA', 'HELVIT', 'DJOFULL', 'FOKK'];
const SHORT = ['ASS', 'TIT', 'TITS', 'SEX', 'CUM', 'FAP', 'GAY', 'HOMO', 'PISS', 'POO', 'POOP', 'JEW', 'KYS', 'FU', 'STFU', 'WTF', 'RAPE'];
function rude(name) {
  const flat = name.replace(/[ _-]/g, '').replace(/0/g, 'O').replace(/1/g, 'I').replace(/3/g, 'E').replace(/4/g, 'A').replace(/5/g, 'S').replace(/7/g, 'T').replace(/8/g, 'B');
  return SHORT.includes(flat) || LONG.some((w) => flat.includes(w));
}

const TOP = 10;
const PIN = /^[0-9]{4}$/;
const TRIES = 10; // Wrong PINs one visitor can get in an hour...
const NAME_TRIES = 50; // ...and one name can get in an hour from everyone, so nobody can guess a PIN by trying all 10,000.
const TRY_WINDOW = 60 * 60 * 1000;
// Scores are only accepted from these sites.
const SITES = ['https://jurtu.com', 'https://www.jurtu.com', 'https://pocketarcade.net'];
const LIMIT = 20; // Score submissions one visitor can make...
const WINDOW = 10 * 60 * 1000; // ...in this many milliseconds.

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

// Names are 1 to 12 characters of capital letters, digits, spaces, dashes and underscores, like an arcade cabinet.
function cleanName(raw) {
  const name = String(raw ?? '').toUpperCase().replace(/[^A-Z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12);
  return name.length ? name : null;
}

const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);

// A game's board: every name's best score ever in that game (table best), the top 10 of it, and where one name stands:
// 1 + everyone with a better score (or the same score, set earlier).
async function board(db, game, name) {
  const low = GAMES[game].lowerWins;
  const [top, mine, { n }] = await Promise.all([
    db.prepare(`SELECT name, score FROM best WHERE game = ? ORDER BY score ${low ? 'ASC' : 'DESC'}, at ASC LIMIT ?`).bind(game, TOP).all(),
    name ? db.prepare('SELECT score, at FROM best WHERE game = ? AND name = ?').bind(game, name).first() : null,
    db.prepare('SELECT COUNT(*) AS n FROM best WHERE game = ?').bind(game).first(),
  ]);
  let me = null;
  if (mine) {
    const ahead = await db.prepare(`SELECT COUNT(*) AS n FROM best WHERE game = ? AND (score ${low ? '<' : '>'} ? OR (score = ? AND at < ?))`)
      .bind(game, mine.score, mine.score, mine.at).first();
    me = { rank: ahead.n + 1, score: mine.score };
  }
  return { scores: top.results, total: n, me };
}

async function visitor(request) {
  const ip = request.headers.get('cf-connecting-ip') || '';
  const day = new Date().toISOString().slice(0, 10); // The hash changes every day, so it can't follow anyone for long.
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + '|' + day));
  return [...new Uint8Array(bytes)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// The PIN is never stored, only a hash of it mixed with the name.
async function pinHash(name, pin) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('pocketarcade|' + name + '|' + pin));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Claims the name if nobody has it yet, or checks the PIN if someone does. Returns { created } or { error, status }.
async function login(db, name, pin, who) {
  if (!PIN.test(String(pin ?? ''))) return { error: 'The PIN must be 4 digits.', status: 400 };
  if (rude(name)) return { error: 'Please pick a different name.', status: 400 };
  const now = Date.now();
  const [mine, theirs] = await Promise.all([
    db.prepare('SELECT COUNT(*) AS n FROM tries WHERE who = ? AND at > ?').bind(who, now - TRY_WINDOW).first(),
    db.prepare('SELECT COUNT(*) AS n FROM tries WHERE name = ? AND at > ?').bind(name, now - TRY_WINDOW).first(),
  ]);
  if (mine.n >= TRIES || theirs.n >= NAME_TRIES) return { error: 'Too many wrong PINs. Try again in an hour.', status: 429 };
  const hash = await pinHash(name, pin);
  const made = await db.prepare('INSERT INTO players (name, pin, at) VALUES (?, ?, ?) ON CONFLICT (name) DO NOTHING').bind(name, hash, now).run();
  if (made.meta.changes) return { created: true };
  const row = await db.prepare('SELECT pin FROM players WHERE name = ?').bind(name).first();
  if (row && row.pin === hash) return { created: false };
  await db.batch([
    db.prepare('INSERT INTO tries (who, name, at) VALUES (?, ?, ?)').bind(who, name, now),
    db.prepare('DELETE FROM tries WHERE at < ?').bind(now - TRY_WINDOW),
  ]);
  return { error: 'That name is taken. Type its PIN, or pick another name.', status: 403, taken: true };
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
  await makePlayTables(db);
  await makeLikeTables(db);
  await makeTvTable(db);
  const since = dayOf(Date.now() - (PLAY_DAYS - 1) * 864e5);
  // One trip to the database for all three lists.
  const [played, thumbs, taped] = await db.batch([
    db.prepare('SELECT game, SUM(n) AS n FROM plays WHERE day >= ? GROUP BY game').bind(since),
    db.prepare('SELECT game, n FROM liked WHERE n > 0'),
    db.prepare('SELECT game, day, name, score, at FROM tapes WHERE day >= ?').bind(dayOf(Date.now() - (TV_DAYS - 1) * 864e5)),
  ]);
  const plays = {};
  for (const r of played.results) if (GAMES[r.game]) plays[r.game] = r.n;
  // Most liked first. With the same number of likes, the game that is played more goes first.
  const rows = thumbs.results.filter((r) => GAMES[r.game]).sort((a, b) => b.n - a.n || (plays[b.game] || 0) - (plays[a.game] || 0) || (a.game < b.game ? -1 : 1));
  const likes = {};
  for (const r of rows) if (r.n >= SHOW_LIKES) likes[r.game] = r.n; // A smaller number never leaves the server.
  // Browsers and Cloudflare may keep this answer for 10 minutes, so a busy front page doesn't ask the database every time.
  return new Response(JSON.stringify({ days: PLAY_DAYS, plays, liked: rows.map((r) => r.game), likes, tv: tvList(taped.results) }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=600' },
  });
}
async function addPlay(db, game, who) {
  if (!GAMES[game]) return json({ error: 'Unknown game' }, 400);
  await makePlayTables(db);
  const now = Date.now(), day = dayOf(now);
  const first = await db.prepare('INSERT INTO played (who, game, day) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(who, game, day).run();
  if (first.meta.changes) {
    await db.batch([
      db.prepare('INSERT INTO plays (game, day, n) VALUES (?, ?, 1) ON CONFLICT (game, day) DO UPDATE SET n = n + 1').bind(game, day),
      db.prepare('DELETE FROM played WHERE day < ?').bind(dayOf(now - 864e5)),
      db.prepare('DELETE FROM plays WHERE day < ?').bind(dayOf(now - KEEP_PLAYS * 864e5)),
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
  // who is a scrambled copy of the internet address that changes every day, so both numbers are today's.
  const [acts, same] = await db.batch([
    db.prepare('SELECT n FROM likehits WHERE who = ?').bind(who),
    db.prepare('SELECT COUNT(*) AS n FROM likes WHERE who = ? AND game = ?').bind(who, game),
  ]);
  if ((acts.results[0] ? acts.results[0].n : 0) >= LIKE_ACTS || (on && same.results[0].n >= LIKES_A_DAY)) {
    return json({ error: 'Too many likes from here today. Yours is kept on your device and sent again later.' }, 429);
  }
  const now = Date.now(), day = dayOf(now);
  const done = on
    ? await db.prepare('INSERT INTO likes (game, dev, who, at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(game, dev, who, now).run()
    : await db.prepare('DELETE FROM likes WHERE game = ? AND dev = ?').bind(game, dev).run();
  // Only a like that really changed something moves the game's number (and counts against today's LIKE_ACTS).
  if (done.meta.changes) {
    await db.batch([
      on ? db.prepare('INSERT INTO liked (game, n) VALUES (?, 1) ON CONFLICT (game) DO UPDATE SET n = n + 1').bind(game)
        : db.prepare('UPDATE liked SET n = MAX(0, n - 1) WHERE game = ?').bind(game),
      db.prepare('INSERT INTO likehits (who, day, n) VALUES (?, ?, 1) ON CONFLICT (who) DO UPDATE SET n = n + 1').bind(who, day),
      db.prepare('DELETE FROM likehits WHERE day < ?').bind(day),
    ]);
  }
  return json({ ok: true, on });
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
const PROFILE_MAX = 32000; // Letters in one saved copy. A busy player's is about 3000.
let profileTable = false;
async function profile(db, body, who) {
  const name = cleanName(body.name);
  if (!name) return json({ error: 'Type a name first (A-Z, 0-9).' }, 400);
  const me = await login(db, name, body.pin, who);
  if (me.error) return json({ error: me.error, taken: !!me.taken }, me.status);
  if (!profileTable) {
    await db.prepare('CREATE TABLE IF NOT EXISTS profiles (name TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL)').run();
    profileTable = true;
  }
  let data = null;
  if (body.data !== undefined && body.data !== null) {
    if (typeof body.data !== 'object' || Array.isArray(body.data)) return json({ error: 'Bad request' }, 400);
    const text = JSON.stringify(body.data);
    if (text.length > PROFILE_MAX) return json({ error: 'Too much to save.' }, 413);
    await db.prepare('INSERT INTO profiles (name, data, at) VALUES (?, ?, ?) ON CONFLICT (name) DO UPDATE SET data = excluded.data, at = excluded.at')
      .bind(name, text, Date.now()).run();
    data = body.data;
  } else {
    const row = await db.prepare('SELECT data FROM profiles WHERE name = ?').bind(name).first();
    try { data = row ? JSON.parse(row.data) : null; } catch (e) { data = null; }
  }
  const best = {};
  const { results } = await db.prepare('SELECT game, score FROM best WHERE name = ?').bind(name).all();
  for (const r of results) if (GAMES[r.game]) best[r.game] = r.score;
  const lower = Object.keys(GAMES).filter((g) => GAMES[g].lowerWins);
  return json({ ok: true, name, data, best, lower });
}

/* ---------- Jurtu TV ----------
   The screen on the front page (js/tv.js) plays the best runs of the day back. A run is saved as a "tape": not video,
   but the keys and taps of the player and how long every frame took, a few thousand letters. The website plays a tape
   back through the game's own code and only shows it if it ends with the score it claims. So a made-up score is never
   shown, and this server doesn't have to understand tapes: it keeps them and hands them out.
   - Only for the games marked tv: true in GAMES, and only with a leaderboard name and its PIN.
   - Table tapes keeps one tape per name per game per day (that name's best run of the day), for at most TV_KEEP names
     per game per day: the best ones. Days older than TV_DAYS are deleted as new tapes come in, so the table stays small.
   - The front page gets the list of runs with GET /api/plays, and one tape when its channel comes on.
   Both tables are made here the first time they are needed, so no SQL has to be run in the D1 Console for this.
   To take a run off the TV: DELETE FROM tapes WHERE game = 'snake' AND name = 'BADNAME'; in the D1 Console. */
const TV_KEEP = 3; // Runs kept per game per day. The second and third are shown if the best can't be played on a device.
const TV_DAYS = 7; // A game nobody has played today shows its newest day, up to a week back.
const TAPE_MAX = 120000; // Letters in one tape. Two minutes of Snake is 1,500 to 9,000, so this is a run of half an hour.
const TV_LIMIT = 30; // Tapes one visitor can get onto the TV in 10 minutes.
let tvTable = false;
async function makeTvTable(db) {
  if (tvTable) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS tapes (game TEXT NOT NULL, day TEXT NOT NULL, name TEXT NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL, tape TEXT NOT NULL, PRIMARY KEY (game, day, name))'),
    db.prepare('CREATE TABLE IF NOT EXISTS tapehits (who TEXT NOT NULL, at INTEGER NOT NULL)'),
  ]);
  tvTable = true;
}
const tvOrder = (game) => (GAMES[game].lowerWins ? 'ASC' : 'DESC');
// For the front page: each game's newest day, best run first.
function tvList(rows) {
  const games = {};
  for (const r of rows) {
    if (!GAMES[r.game] || !GAMES[r.game].tv) continue;
    const g = games[r.game];
    if (!g || r.day > g[0].day) games[r.game] = [r]; else if (r.day === g[0].day) g.push(r);
  }
  return Object.keys(games).flatMap((game) => {
    const low = GAMES[game].lowerWins;
    return games[game].sort((a, b) => (low ? a.score - b.score : b.score - a.score) || a.at - b.at).slice(0, TV_KEEP);
  });
}
async function getTape(db, url) {
  const game = url.searchParams.get('game'), day = url.searchParams.get('day') || '', name = cleanName(url.searchParams.get('name'));
  if (!GAMES[game] || !GAMES[game].tv || !/^\d{4}-\d\d-\d\d$/.test(day) || !name) return json({ error: 'Bad request' }, 400);
  await makeTvTable(db);
  const row = await db.prepare('SELECT score, at, tape FROM tapes WHERE game = ? AND day = ? AND name = ?').bind(game, day, name).first();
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
  const text = JSON.stringify(tape);
  if (text.length > TAPE_MAX) return json({ error: 'That run is too long for the TV.' }, 413);
  const me = await login(db, name, body.pin, who);
  if (me.error) return json({ error: me.error, taken: !!me.taken }, me.status);
  await makeTvTable(db);
  const now = Date.now(), day = dayOf(now), game = body.game;
  const best = `SELECT name, score, at FROM tapes WHERE game = ? AND day = ? ORDER BY score ${tvOrder(game)}, at ASC LIMIT ${TV_KEEP}`;
  const [hits, mine, top] = await db.batch([
    db.prepare('SELECT COUNT(*) AS n FROM tapehits WHERE who = ? AND at > ?').bind(who, now - WINDOW),
    db.prepare('SELECT score FROM tapes WHERE game = ? AND day = ? AND name = ?').bind(game, day, name),
    db.prepare(best).bind(game, day),
  ]);
  if (hits.results[0].n >= TV_LIMIT) return json({ error: 'Slow down! Try again in a few minutes.' }, 429);
  const beats = (a, b) => (rules.lowerWins ? a < b : a > b);
  const own = mine.results[0], rows = top.results;
  // Kept if it beats this name's own run of today, or (for a name with no run today) there is room or it beats the last one kept.
  const on = own ? beats(score, own.score) : rows.length < TV_KEEP || beats(score, rows[rows.length - 1].score);
  if (!on) return json({ ok: true, on, day, top: rows });
  const done = await db.batch([
    db.prepare('INSERT INTO tapehits (who, at) VALUES (?, ?)').bind(who, now),
    db.prepare('DELETE FROM tapehits WHERE at < ?').bind(now - WINDOW),
    db.prepare(`INSERT INTO tapes (game, day, name, score, at, tape) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (game, day, name) DO UPDATE SET score = excluded.score, at = excluded.at, tape = excluded.tape`).bind(game, day, name, score, now, text),
    db.prepare(`DELETE FROM tapes WHERE game = ? AND day = ? AND name NOT IN
      (SELECT name FROM tapes WHERE game = ? AND day = ? ORDER BY score ${tvOrder(game)}, at ASC LIMIT ${TV_KEEP})`).bind(game, day, game, day),
    db.prepare('DELETE FROM tapes WHERE day < ?').bind(dayOf(now - (TV_DAYS - 1) * 864e5)),
    db.prepare(best).bind(game, day),
  ]);
  return json({ ok: true, on, day, top: done[5].results });
}

export default {
  // Lets jurtu.com read the answers, even though the Worker lives on pocketarcade.net.
  async fetch(request, env) {
    const origin = request.headers.get('origin');
    const cors = SITES.includes(origin)
      ? { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', vary: 'Origin' }
      : { vary: 'Origin' };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const res = await handle(request, env);
    for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
    return res;
  },
};

async function handle(request, env) {
  const url = new URL(request.url);
  const isName = url.pathname === '/api/name';
  const isPlays = url.pathname === '/api/plays';
  const isProfile = url.pathname === '/api/profile';
  const isLikes = url.pathname === '/api/likes';
  const isTv = url.pathname === '/api/tv';
  if (url.pathname !== '/api/scores' && !isName && !isPlays && !isProfile && !isLikes && !isTv) return json({ error: 'Not found' }, 404);
  if (isPlays && request.method === 'GET') return getPlays(env.DB);
  if (isTv && request.method === 'GET') return getTape(env.DB, url);

  if (request.method === 'GET' && !isName && !isProfile && !isLikes) {
    const game = url.searchParams.get('game');
    if (!GAMES[game]) return json({ error: 'Unknown game' }, 400);
    return json(Object.assign({ all: true }, await board(env.DB, game, cleanName(url.searchParams.get('name')))));
  }

  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  // Scores only come from the site itself. (A determined cheater can fake this; it stops casual abuse.)
  if (!SITES.includes(request.headers.get('origin'))) return json({ error: 'Forbidden' }, 403);

  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'Bad request' }, 400); }
  if (!body || typeof body !== 'object') return json({ error: 'Bad request' }, 400);
  const now = Date.now();
  const who = await visitor(request);
  if (isPlays) return addPlay(env.DB, body.game, who);
  if (isLikes) return setLike(env.DB, body, who);
  if (isTv) return addTape(env.DB, body, who);
  if (isProfile) return profile(env.DB, body, who);
  if (isName) {
    const name = cleanName(body.name);
    if (!name) return json({ error: 'Type a name first (A-Z, 0-9).' }, 400);
    const r = await login(env.DB, name, body.pin, who);
    if (r.error) return json({ error: r.error, taken: !!r.taken }, r.status);
    return json({ ok: true, name, created: r.created });
  }
  const rules = GAMES[body.game];
  const name = cleanName(body.name);
  const score = Number(body.score);
  if (!rules || !name || !Number.isInteger(score) || score < (rules.min ?? 1) || score > rules.max) return json({ error: 'Invalid score' }, 400);
  const me = await login(env.DB, name, body.pin, who);
  if (me.error) return json({ error: me.error, taken: !!me.taken }, me.status);

  const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM hits WHERE who = ? AND at > ?').bind(who, now - WINDOW).first();
  if (n >= LIMIT) return json({ error: 'Slow down! Try again in a few minutes.' }, 429);

  // The score is kept only when it beats that name's best.
  const beats = rules.lowerWins ? 'excluded.score < best.score' : 'excluded.score > best.score';
  await env.DB.batch([
    env.DB.prepare('INSERT INTO hits (who, at) VALUES (?, ?)').bind(who, now),
    env.DB.prepare('DELETE FROM hits WHERE at < ?').bind(now - WINDOW),
    env.DB.prepare(`INSERT INTO best (game, name, score, at) VALUES (?, ?, ?, ?)
      ON CONFLICT (game, name) DO UPDATE SET score = excluded.score, at = excluded.at WHERE ${beats}`).bind(body.game, name, score, now),
  ]);
  return json(Object.assign({ ok: true, all: true }, await board(env.DB, body.game, name)));
}
