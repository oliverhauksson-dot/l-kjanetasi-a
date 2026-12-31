-- The leaderboard's tables. Only needed when the database is made for the first time:
-- run this once in the D1 database console (Cloudflare dashboard > D1 > your database > Console).
-- A database from before December 2026 also has older tables (scores, daily, rooms, members, messages, blocks,
-- reports, kicked) from the weekly boards, the old Daily Challenge and the chat. Nothing uses them anymore.

-- Every board: one row per player name per game, holding that name's best score ever. It never resets.
CREATE TABLE IF NOT EXISTS best (
  game TEXT NOT NULL,
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (game, name)
);
CREATE INDEX IF NOT EXISTS best_by_game ON best (game, score);

-- Real games only (see worker.js, which makes these three by itself too).
-- The tickets of games whose score is on a board, and the name they were used by. Deleted after 30 days.
CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  at INTEGER NOT NULL
) WITHOUT ROWID;
-- Scores that wait until the owner has looked at them on the admin page (why: 'run' or 'fast'). Deleted after 30 days.
CREATE TABLE IF NOT EXISTS held (
  game TEXT NOT NULL,
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  at INTEGER NOT NULL,
  why TEXT NOT NULL,
  PRIMARY KEY (game, name)
);
-- The key the tickets are signed with. Never show it to anybody.
CREATE TABLE IF NOT EXISTS secrets (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
);

-- How many scores a visitor sent (n) in the 10 minutes from since, to stop one visitor flooding the database. The IP
-- address is hashed, never stored. worker.js makes this table by itself too. (Before 24 December 2026 this was table hits,
-- with one row per score. Nothing uses that one anymore.)
CREATE TABLE IF NOT EXISTS saves (
  who TEXT PRIMARY KEY,
  since INTEGER NOT NULL,
  n INTEGER NOT NULL
);

-- The pages that are open right now, for "people on the site now" on the admin page (POST /api/here). id is a random number
-- the page made up, and until is when the row runs out. DON'T add a name or a who here: it is only for counting.
-- worker.js makes this table by itself too.
CREATE TABLE IF NOT EXISTS here (
  id TEXT PRIMARY KEY,
  game TEXT NOT NULL,
  until INTEGER NOT NULL
) WITHOUT ROWID;

-- Player names. Each name belongs to whoever used it first, and only works with that player's 4-digit PIN.
-- Only a hash of the PIN is kept.
CREATE TABLE IF NOT EXISTS players (
  name TEXT PRIMARY KEY,
  pin TEXT NOT NULL,
  at INTEGER NOT NULL
);

-- New names from the last hour (name '*new', and 'new ' in front of who), so nobody can take hundreds of names, and wrong
-- admin passwords (name '*admin'). The visitor is hashed like in saves.
CREATE TABLE IF NOT EXISTS tries (
  who TEXT NOT NULL,
  name TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS tries_by_who ON tries (who, at);
CREATE INDEX IF NOT EXISTS tries_by_name ON tries (name, at);

-- How often each game is played, per day, so the front page can show the most played games first (GET /api/plays).
-- worker.js also makes these two tables by itself the first time it needs them, so running this part is optional.
CREATE TABLE IF NOT EXISTS plays (
  game TEXT NOT NULL,
  day TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (game, day)
);
-- Who already counted a play today (a hash of the visitor that changes every day), so one visitor counts once per game per day.
CREATE TABLE IF NOT EXISTS played (
  who TEXT NOT NULL,
  game TEXT NOT NULL,
  day TEXT NOT NULL,
  PRIMARY KEY (who, game, day)
);

-- A player's best scores, streak, badges and Fishing book, so they follow the name to every device (POST /api/profile).
-- worker.js makes this table by itself too.
CREATE TABLE IF NOT EXISTS profiles (
  name TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  at INTEGER NOT NULL
);

-- Scores the owner removed on the admin page (POST /api/admin). They can be put back for 30 days, then they are deleted.
-- worker.js makes this table and the next two by itself too.
CREATE TABLE IF NOT EXISTS bin (
  game TEXT NOT NULL,
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  at INTEGER NOT NULL,
  gone INTEGER NOT NULL,
  PRIMARY KEY (game, name)
);
-- Games that stopped with an error on a player's device (POST /api/oops): how many players each error hit, per day.
CREATE TABLE IF NOT EXISTS oops (
  game TEXT NOT NULL,
  text TEXT NOT NULL,
  day TEXT NOT NULL,
  n INTEGER NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (game, text, day)
);
-- Who already reported a crash in a game today (the same hashed visitor as in played), so one visitor counts once.
CREATE TABLE IF NOT EXISTS oopsed (
  who TEXT NOT NULL,
  game TEXT NOT NULL,
  day TEXT NOT NULL,
  PRIMARY KEY (who, game, day)
);

-- Thumbs up (POST /api/likes). worker.js makes these three tables by itself too.
-- One row per like. dev is a scrambled copy of the device's own random id (different for every game), who is the same
-- hashed visitor as in played. who is only needed on the day of the like, and is emptied after that.
CREATE TABLE IF NOT EXISTS likes (
  game TEXT NOT NULL,
  dev TEXT NOT NULL,
  who TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (game, dev)
);
CREATE INDEX IF NOT EXISTS likes_by_who ON likes (who, game);
-- The number of likes for each game, kept up to date with every like, so reading it is cheap.
CREATE TABLE IF NOT EXISTS liked (
  game TEXT PRIMARY KEY,
  n INTEGER NOT NULL
);
-- How many likes and take-backs a visitor sent today, to stop one visitor flooding the database.
CREATE TABLE IF NOT EXISTS likehits (
  who TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  n INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS likehits_by_day ON likehits (day);

-- Jurtu TV (GET and POST /api/tv). worker.js makes these two tables by itself too.
-- A "tape" is one recorded run: the player's keys and taps and how long every frame took, as text. Not video.
-- One row per name per game per day (that name's best run of the day), at most 3 names per game per day. The newest 30
-- runs of each game are kept, so the TV can show a different one each day when nobody plays. On top of that come at most
-- 10 runs per game whose score is not on the board (yet): they are not shown.
CREATE TABLE IF NOT EXISTS tapes (
  game TEXT NOT NULL,
  day TEXT NOT NULL,
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  at INTEGER NOT NULL,
  tape TEXT NOT NULL,
  PRIMARY KEY (game, day, name)
);
-- Tapes a visitor got onto the TV in the last 10 minutes, to stop one visitor flooding it. Hashed like in saves.
CREATE TABLE IF NOT EXISTS tapehits (
  who TEXT NOT NULL,
  at INTEGER NOT NULL
);

-- Every time Snake's crown changed hands: name took it with score, from was (who had was_score), at that time.
-- Only the last 20 changes of a game are kept. worker.js makes this table by itself too (see "Crowns" there).
CREATE TABLE IF NOT EXISTS crowns (
  game TEXT NOT NULL,
  at INTEGER NOT NULL,
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  was TEXT NOT NULL,
  was_score INTEGER NOT NULL,
  PRIMARY KEY (game, at)
);

-- Jurtu TV: the run that won a game's crown, one row per game, shown while the one who won it is number 1.
-- worker.js makes this table by itself too (see "The crown's run" there).
CREATE TABLE IF NOT EXISTS crowntapes (
  game TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  at INTEGER NOT NULL,
  was TEXT NOT NULL,
  tape TEXT NOT NULL
);

-- Talk to Jurtu: private messages from players to the owner (GET and POST /api/talk). worker.js makes these tables by itself too.
-- owner is a scrambled copy of a random key that the player's browser made up. DON'T add a name, a who or a game here:
-- nobody may be able to see who wrote a message.
CREATE TABLE IF NOT EXISTS talks (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  kind TEXT NOT NULL,              -- bug, game, feature, feedback or other
  state TEXT NOT NULL,             -- open, done (solved) or spam
  at INTEGER NOT NULL,
  last INTEGER NOT NULL,           -- the time of the newest message
  lastby INTEGER NOT NULL,         -- 0: the player wrote it, 1: the owner
  seen INTEGER NOT NULL DEFAULT 0, -- the newest answer the player has read (id in talkmsgs)
  aseen INTEGER NOT NULL DEFAULT 0, -- the newest message the owner has read
  spamat INTEGER NOT NULL DEFAULT 0, -- when it was filed as spam
  was TEXT NOT NULL DEFAULT 'open' -- the state before that
);
CREATE INDEX IF NOT EXISTS talks_by_owner ON talks (owner);
CREATE INDEX IF NOT EXISTS talks_by_state ON talks (state, lastby, last);
CREATE TABLE IF NOT EXISTS talkmsgs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  talk TEXT NOT NULL,
  me INTEGER NOT NULL,             -- 0: from the player, 1: from the owner
  text TEXT NOT NULL,
  at INTEGER NOT NULL,
  mid TEXT NOT NULL                -- a random id for the message, so one that is sent twice only counts once
);
CREATE UNIQUE INDEX IF NOT EXISTS talkmsgs_by_mid ON talkmsgs (talk, mid);
CREATE INDEX IF NOT EXISTS talkmsgs_by_talk ON talkmsgs (talk, id);
-- How many messages came from one internet address this hour and today, and from everyone today (who is *). It does not say which
-- chat they were for. who is made in its own way (talkWho() in worker.js), so it can't be matched to the who in the tables
-- above, and WITHOUT ROWID keeps no order in which the rows came in.
CREATE TABLE IF NOT EXISTS talkhits (
  who TEXT NOT NULL,
  slot TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (who, slot)
) WITHOUT ROWID;
-- Players the owner has blocked, the browser addresses for notifications, and two settings (paused, and the key pair for notifications).
CREATE TABLE IF NOT EXISTS talkblocks (owner TEXT PRIMARY KEY, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS talkpush (owner TEXT PRIMARY KEY, url TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS talkset (k TEXT PRIMARY KEY, v TEXT NOT NULL);

-- Jurtu Rivals: a match that lasts a week, between two friends or in a group (GET and POST /api/rivals). worker.js makes these tables by itself too, and
-- says at "Jurtu Rivals" what is in them. week is always a Monday, like '2026-12-28'.
-- The profile pics. They are also shown on the leaderboards.
CREATE TABLE IF NOT EXISTS pics (
  name TEXT PRIMARY KEY,
  pic TEXT NOT NULL,               -- the name of a drawing in icons/pics/
  at INTEGER NOT NULL
);
-- The five games of each week, with a space between them.
CREATE TABLE IF NOT EXISTS rivalweeks (week TEXT PRIMARY KEY, games TEXT NOT NULL);
-- The code in each player's link.
CREATE TABLE IF NOT EXISTS rivalcodes (name TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, at INTEGER NOT NULL);
-- Who plays against whom. a and b are in the order of the alphabet.
CREATE TABLE IF NOT EXISTS rivals (
  a TEXT NOT NULL,
  b TEXT NOT NULL,
  week TEXT NOT NULL,
  at INTEGER NOT NULL,
  done INTEGER NOT NULL DEFAULT 0, -- when the result was written down (0: not yet)
  wa INTEGER,                      -- how many games a won, and b. Empty if one of the two never played
  wb INTEGER,
  back INTEGER NOT NULL DEFAULT 0, -- 1: the winner was behind on the last day
  games TEXT,                      -- the best scores of both
  PRIMARY KEY (a, b, week)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS rivals_by_b ON rivals (b);
-- The tries: n is 1, 2 or 3, at is when it started, got when its score came in. Deleted after four weeks.
CREATE TABLE IF NOT EXISTS rivaltries (
  week TEXT NOT NULL,
  name TEXT NOT NULL,
  game TEXT NOT NULL,
  n INTEGER NOT NULL,
  at INTEGER NOT NULL,
  run TEXT NOT NULL,
  score INTEGER,
  got INTEGER,
  PRIMARY KEY (week, name, game, n)
) WITHOUT ROWID;
-- name wants no more matches with other.
CREATE TABLE IF NOT EXISTS rivaloff (name TEXT NOT NULL, other TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (name, other)) WITHOUT ROWID;
-- Groups of up to 12 players. done is the newest week whose results are written down.
CREATE TABLE IF NOT EXISTS rivalgroups (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,       -- the code in its link
  owner TEXT NOT NULL,             -- who made it
  at INTEGER NOT NULL,
  done TEXT NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS rivalgroups_by_owner ON rivalgroups (owner);
-- Who is in which group. gone: since when not anymore (0: still in), and why: 1 if they were taken out, 2 if they left.
CREATE TABLE IF NOT EXISTS rivalmembers (
  grp TEXT NOT NULL,
  name TEXT NOT NULL,
  at INTEGER NOT NULL,
  gone INTEGER NOT NULL DEFAULT 0,
  why INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (grp, name)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS rivalmembers_by_name ON rivalmembers (name);
-- How a week ended in a group: one row for everybody who played.
CREATE TABLE IF NOT EXISTS rivalplaces (
  grp TEXT NOT NULL,
  week TEXT NOT NULL,
  name TEXT NOT NULL,
  place INTEGER NOT NULL,
  points INTEGER NOT NULL,         -- one for every player they beat, in every game
  size INTEGER NOT NULL,           -- how many played
  win INTEGER NOT NULL,            -- 1: they won the week
  won INTEGER NOT NULL,            -- how many games they won
  back INTEGER NOT NULL,           -- 1: they won the week, and somebody was ahead of them when Sunday began
  games TEXT NOT NULL,             -- their best scores
  PRIMARY KEY (grp, week, name)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS rivalplaces_by_name ON rivalplaces (name);
