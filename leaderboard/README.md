# Leaderboard server

The leaderboard scores live on Cloudflare, not on GitHub Pages (GitHub Pages can only serve files, it can't save anything).
It is two pieces, both free:

- **D1**: a small database that holds the scores. It is called `arcade-scores`.
- **A Worker**: a small program that answers `pocketarcade.net/api/...`. Its code is `worker.js` in this folder,
  and in Cloudflare it is called `spring-morning-a0d9`.

What it keeps: every game's all-time top 10, the names and their PINs (only a scrambled copy of each PIN), how often
each game is played (the front page puts the most played first), and each player's scores and badges for their other devices.

The site itself lives on **jurtu.com** (its DNS is at Wix), while the Worker stays on `pocketarcade.net/api/*` (that DNS is on Cloudflare).
On jurtu.com the games call `https://pocketarcade.net/api/...` directly; the Worker's CORS headers allow that. So:

- Keep `pocketarcade.net` renewed, on Cloudflare, with its records orange-clouded. If that domain goes, the leaderboards,
  the scores on every device and the Apex GP friend races all stop.
- The redirect from pocketarcade.net to jurtu.com must **skip** `/api/`, or the leaderboard goes offline. The rule's expression is:
  `(http.host in {"pocketarcade.net" "www.pocketarcade.net"} and not starts_with(http.request.uri.path, "/api/"))`

## Make it update by itself (one time)

Until this is done, a change to `worker.js` only goes live when someone pastes the file into Cloudflare by hand
(Worker > **Edit code** > delete what's there > paste `worker.js` > **Deploy**). That step was easy to forget, and
a new game's scores did not save until it was done. After these steps, merging a pull request is enough,
the same way the race server in `race-server/` already works.

1. **Find the database ID.** In Cloudflare, go to **Storage & Databases > D1 SQL Database** and open `arcade-scores`.
   Copy the **Database ID** (a long code like `1a2b3c4d-5e6f-...`).
2. **Put it in `wrangler.toml`** in this folder, in place of `PASTE-THE-DATABASE-ID-HERE`, and commit.
   (Or send the ID to Claude and ask for it to be put in.) The ID is not a password: it is fine for it to be on GitHub.
3. **Check the Worker's name.** In **Workers & Pages**, the leaderboard Worker should be called `spring-morning-a0d9`.
   If it has another name, change `name` in `wrangler.toml` to that name.
4. **Connect it to GitHub.** Open the Worker, go to **Settings > Builds** and press **Connect**. Pick the repository
   `oliverhauksson-dot/l-kjanetasi-a` and fill in:
   - **Production branch:** `main`
   - **Root directory:** `leaderboard`
   - **Build command:** leave it empty
   - **Deploy command:** `npx wrangler deploy` (it is usually filled in already)
   - If there is a switch for builds on other branches (non-production branches), turn it **off**. Otherwise every
     pull request shows a red "Workers Builds" check that has nothing to do with the pull request.
5. **Start the first build.** Press **Deploy** there, or merge any pull request. Wait until the build says it is done.
6. **Test it.** Open https://pocketarcade.net/api/scores?game=snake. You should see the top 10, starting with `{"all":true,"scores":[...`.
   Then play a game on jurtu.com and check that your score is saved.

If a build fails, nothing changes: the Worker keeps running the code it had. The build's log says what was wrong
(most often the name in step 3 or the ID in step 2).

## Set it up from nothing

Only needed if the Worker or the database is ever lost. All in the Cloudflare dashboard.

0. **Put the domain on Cloudflare first.** The Worker only sees visits that go through Cloudflare.
   - `pocketarcade.net` must be added as a site, and your domain registrar must use Cloudflare's two nameservers.
   - Under **DNS > Records**, the records for `pocketarcade.net` and `www` must show an **orange cloud (Proxied)**, not a grey one.
   - Under **SSL/TLS > Overview**, choose **Full**. ("Flexible" makes the site loop forever between http and https.)
1. **Make the database.** Go to **Storage & Databases > D1 SQL Database > Create**. Name it `arcade-scores`.
2. **Make the tables.** Open the database, go to **Console**, paste everything in `schema.sql` and press **Execute**.
3. **Make the Worker.** Go to **Workers & Pages > Create > Create Worker** (start from "Hello World") and click **Deploy**.
   Put the name it gets in `wrangler.toml` (`name`), and the new database's ID too (`database_id`).
4. **Connect it to GitHub** as in "Make it update by itself" above. The build puts the code, the database and the
   address (`pocketarcade.net/api/*`) in place.

## Someone forgot their PIN

In the D1 **Console**, run (with the right name):

```sql
DELETE FROM players WHERE name = 'OLIVER';
```

Their scores stay. The next person to use that name picks a new PIN, so tell the player to do it right away.

## Removing a bad name

In the D1 **Console**, run (with the right game and name):

```sql
DELETE FROM best WHERE game = 'snake' AND name = 'BADNAME';
```

To take the name off every board: `DELETE FROM best WHERE name = 'BADNAME';`
To also free up the name for someone else: `DELETE FROM players WHERE name = 'BADNAME';`
To block a word in names, add it to `LONG` (blocked anywhere in a name) or `SHORT` (blocked only as the whole name) at the top of `worker.js`.

## Cheating

Nobody can use someone else's name without its PIN, and one visitor gets only 10 wrong PINs an hour (one name gets 50 from everyone), so guessing a PIN takes days.
There are no real accounts, so a determined cheater can still send a fake score. The Worker refuses scores higher than a very good player can reach (each game has a maximum at the top of `worker.js`; raise one if real players hit it), names with rude words, scores sent from other websites, and more than 20 scores from one visitor in 10 minutes. That stops almost everyone.

## A new game

Add one line for it to `GAMES` at the top of `worker.js`, with the highest score a very good player can really reach.
A game with no leaderboard still needs a line, so its plays are counted for "most played".

## What was taken out (December 2026)

The chat, the weekly boards, the old Daily Challenge boards and Blackjack are gone from `worker.js`: the site had
stopped using all four. Their old tables are still in the database and nothing reads them. Nothing was deleted from the database.
