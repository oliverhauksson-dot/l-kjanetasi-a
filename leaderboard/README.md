# Leaderboard server

The leaderboard scores live on Cloudflare, not on GitHub Pages (GitHub Pages can only serve files, it can't save anything).
It is two pieces, both free:

- **D1**: a small database that holds the scores. It is called `arcade-scores`.
- **A Worker**: a small program that answers `pocketarcade.net/api/...`. Its code is `worker.js` in this folder,
  and in Cloudflare it is called `spring-morning-a0d9`.

What it keeps: every game's all-time top 10, the names and their PINs (only a scrambled copy of each PIN), how often
each game is played (the front page puts the most played first), each player's scores, badges and game progress for their other devices,
the thumbs up each game got (the "Most liked" row on the front page), and the last 20 times Snake's crown changed hands.
It also hands out the newest records for the strip of moving text along the bottom of the front page (see "The record
strip" below).

The site itself lives on **jurtu.com** (its DNS is on Cloudflare since 21 December 2026), while the Worker stays on `pocketarcade.net/api/*` (also on Cloudflare).
On jurtu.com the games call `https://pocketarcade.net/api/...` directly; the Worker's CORS headers allow that.
Only what keeps players signed in is asked at `jurtu.com/api/me` (see "Keep players signed in" below). So:

- Keep `pocketarcade.net` renewed, on Cloudflare, with its records orange-clouded. If that domain goes, the leaderboards,
  the scores on every device and the Apex GP friend races all stop.
- The redirect from pocketarcade.net to jurtu.com must **skip** `/api/`, or the leaderboard goes offline. The rule's expression is:
  `(http.host in {"pocketarcade.net" "www.pocketarcade.net"} and not starts_with(http.request.uri.path, "/api/"))`

## Make it update by itself (one time)

Until this is done, a change to `worker.js` only goes live when someone pastes the file into Cloudflare by hand
(Worker > **Edit code** > delete what's there > paste `worker.js` > **Deploy**). That step was easy to forget, and
a new game's scores did not save until it was done. After these steps, merging a pull request is enough,
the same way the race server in `race-server/` already works.

The database's ID is already in `wrangler.toml` in this folder (`database_id`). If the database is ever made again,
put the new ID there: Cloudflare shows it under **Storage & Databases > D1 SQL Database >** `arcade-scores`.

1. **Check the Worker's name.** In **Workers & Pages**, the leaderboard Worker should be called `spring-morning-a0d9`.
   If it has another name, change `name` in `wrangler.toml` to that name.
2. **Connect it to GitHub.** Open the Worker, go to **Settings > Builds** and press **Connect**. Pick the repository
   `oliverhauksson-dot/l-kjanetasi-a` and fill in:
   - **Production branch:** `main`
   - **Root directory:** `leaderboard`
   - **Build command:** leave it empty
   - **Deploy command:** `npx wrangler deploy` (it is usually filled in already)
   - If there is a switch for builds on other branches (non-production branches), turn it **off**. Otherwise every
     pull request shows a red "Workers Builds" check that has nothing to do with the pull request.
3. **Start the first build.** Press **Deploy** there, or merge any pull request. Wait until the build says it is done.
4. **Test it.** Open https://pocketarcade.net/api/scores?game=snake. You should see the top 10, starting with `{"all":true,"scores":[...`.
   Then play a game on jurtu.com and check that your score is saved.

If a build fails, nothing changes: the Worker keeps running the code it had. The build's log says what was wrong
(most often the name in step 1).

## Keep players signed in (one time)

A player's name and PIN are saved in their browser. Safari on iPhones, iPads and Macs throws that away when somebody has not been
on the site for a week, and the jurtu icon on an iPhone's home screen starts without it. So the Worker puts the name and PIN in a
locked cookie too, and a browser that forgot them gets them back from there ("Staying signed in" in `worker.js` and `js/arcade.js`).
Browsers only keep that cookie when it comes from jurtu.com itself, so the Worker has to answer there too:

1. In Cloudflare, open **Workers & Pages** and pick `spring-morning-a0d9`.
2. Go to **Settings > Domains & Routes**, press **Add** and choose **Route**.
3. Zone: `jurtu.com`. Route: `jurtu.com/api/*`. Press **Add route**.

It also needs the `worker.js` that has "Staying signed in" in it. Which one comes first doesn't matter: until both are there,
everything works as it did without the cookie. (With "Make it update by itself" switched on, the route comes by itself too.)

**Test it:** open https://jurtu.com/api/me. `{"error":"Method not allowed"}` is right. `{"error":"Not found"}` means the
Worker still has the old code, and a 404 page means the route is missing.

Good to know:

- Everything under `jurtu.com/api/` goes to the Worker, so the site can't have a folder called `api`.
- **Switch player** takes the cookie away. Without internet it goes the next time a page is open with internet.
- A private window still forgets, and a browser inside another app (like TikTok's) doesn't know who is signed in in Safari. Nothing
  can be done about that.
- To make every cookie worthless at once: `DELETE FROM secrets WHERE k = 'me';` in the D1 console, then **Deploy** the Worker again.
  Nobody is signed out by that: a device that still has the name and PIN gets a new cookie the next day it is used.

## The admin page

`jurtu.com/admin/` is a page only for the owner of the site: the numbers (players today, games started per day, likes,
every game's record), every full leaderboard, and buttons to remove a score, ban a name or reset a forgotten PIN.
Under **Messages** are the private messages from players (see "Talk to Jurtu" below).
It also lists games that crashed on players' devices. Its files are in `admin/` in the repository.

Anyone can open the address, but all they get is a password box. Every number and every button goes through this
Worker (`POST /api/admin`), and the Worker only answers with the admin password. **The password is not in any file**,
because the code is public on GitHub. It is a secret kept in Cloudflare.

**Set the password (one time):**

1. In Cloudflare, open **Workers & Pages** and pick `spring-morning-a0d9`.
2. Go to **Settings > Variables and Secrets** and press **Add**.
3. Type: **Secret**. Variable name: `ADMIN_KEY`. Value: your password, 12 letters or more. Use one you use nowhere else.
   (The password box on jurtu.com/admin/ has a "Make me a strong password" button once the Worker is updated.)
4. Press **Deploy**. Then open jurtu.com/admin/ and type the same password.

**Plausible visitor numbers on the admin page (one time):** make an API key in Plausible, then do the same steps as
above with Variable name `PLAUSIBLE_KEY` and the key as Value. The Worker asks Plausible for the numbers, so the key never
reaches a browser. The site's name in Plausible is `jurtu.com` in worker.js; a variable `PLAUSIBLE_SITE` changes it.

**A secret for the scrambled addresses (one time, optional):** the Worker never keeps a visitor's internet address, only a
scrambled copy that changes every day, to count things like new names and one play per visitor. There are only about 4
billion addresses, so someone who stole the database could try them all and find the real ones. A secret mixed in stops that.
Do the same steps as above with Variable name `VISITOR_KEY` and any long random text as Value (30 letters or more; you never
have to type it again, so nobody needs to remember it). Everything works without it too. On the day you set or
change it, that day's limits start over and people who already played are counted a second time in "Players today". The
Worker also wipes the scrambled address from older likes as new ones come in, by itself, with or without the secret.

Good to know:

- Never put `ADMIN_KEY`, `PLAUSIBLE_KEY` or `VISITOR_KEY` in `wrangler.toml` or anywhere else in the repository. A secret set in Cloudflare stays there
  when the Worker updates, as long as no file here uses the same name.
- To change the password, do the steps again with a new value. Pages that are open lock themselves.
- Without `ADMIN_KEY`, or with one shorter than 12 letters, the admin part refuses everyone.
- Wrong passwords: 3 in 15 minutes from one visitor, 15 in 15 minutes from everyone together, then nobody gets in
  until the 15 minutes have passed (also not with the right password). So nobody can guess it by trying.
- The page never saves the password in the browser. Closing or reloading the page, or **Lock**, forgets it, and it
  asks again. Let your browser's or phone's password manager remember it for you.
- **Remove** takes a score off a board. It waits under "Removed scores" for 30 days and can be put back with one tap.
- **Ban** takes a name off every board and locks it for good: nobody can use it again with any PIN, until the ban is lifted.
  Then it is free for the first one who types it, so the old player's badges, streak and game progress are deleted at that moment.
- A name that is off a game's board is off Jurtu TV for that game too. A browser that has the front page open, or had it open
  in the last 10 minutes, can still show it for a while.
- **Delete this player** deletes everything saved about a player, for good. See "Deleting everything saved about a player".
- **Reset the PIN** is for a player who forgot theirs. The scores stay. The next person to type the name picks a new
  PIN, so tell the player to do it right away. A device that is still signed in with the old PIN does not take the name
  back: it forgets that PIN and asks for the name and PIN again.
- "People on the site now" is counted by this Worker, not by Plausible. Every open page tells it about once a minute that it
  is still there, and once more when it is closed (`js/here.js`, `POST /api/here`). So it is right within seconds, also for a
  class where everyone has the same kind of computer on the same connection. It counts pages that are showing: someone who
  switched to another tab, or has not touched the page for 10 minutes, is not in it. A page that could not say goodbye (the
  battery died) is counted for up to 2 minutes more (longer when many are open: about 4 minutes with 100, 11 with 300). It
  counts up to about 600 pages (300 of them from one internet address); after that it says "or more". Your own visit to the
  site counts too, the admin page doesn't.
- "Players today" counts internet addresses that opened a game, so a whole school behind one address counts as one. The
  Plausible numbers have the same problem: the same address with the same kind of browser is one visitor there.
- Crashes: when a game stops with an error the player sees "Oops!", and the site tells the Worker which game and what
  the error said (`POST /api/oops`). One visitor counts once per game per day. Nothing about the player is kept.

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
   addresses (`pocketarcade.net/api/*` and `jurtu.com/api/*`) in place.

## Someone forgot their PIN

The easy way: on the admin page, find the name and press **Reset the PIN**. Or in the D1 **Console**, run (with the right name):

```sql
DELETE FROM players WHERE name = 'OLIVER';
```

Their scores stay. The next person to use that name picks a new PIN, so tell the player to do it right away.

## Removing a bad name

The easy way: on the admin page, **Remove** takes one score off, and **Ban this name** takes the name off every board
and stops it coming back. Or in the D1 **Console**, run (with the right game and name):

```sql
DELETE FROM best WHERE game = 'snake' AND name = 'BADNAME';
```

To take the name off every board: `DELETE FROM best WHERE name = 'BADNAME';`
The name is then off Jurtu TV too, by itself.
If the name ever was number 1 in Snake, also run `DELETE FROM crowns WHERE name = 'BADNAME' OR was = 'BADNAME';` and `DELETE FROM crowntapes WHERE name = 'BADNAME' OR was = 'BADNAME';` (see "The crown" below).
To also free up the name for someone else: `DELETE FROM players WHERE name = 'BADNAME';`

## Deleting everything saved about a player

contact.html says a player can ask for this. On the admin page, find the name and press **Delete this player** (twice). That
deletes the name and its PIN, every score (also under "Removed scores"), the copy of their badges, streak, best scores and game progress,
their runs on Jurtu TV, their profile pic and all their matches in Jurtu Rivals (the friends they played lose those old matches too). There is no way back. The name is free again after that; a banned name stays banned.
A device that is still signed in can't save anything with the name after that: it asks for the name and PIN again. If someone
then types the name, it is a new player, and the scores on that device go up with it. So a player who wants everything gone
should press **Switch player** first on every device where they use the name.

Private messages (Talk to Jurtu) are not deleted with a name, because nothing says which chat belongs to which name. The player
deletes a chat with the bin button in it, or you do it under **Messages**.

## Talk to Jurtu

Players can write to you privately with the round button in the corner of the site (`GET` and `POST /api/talk`). You read and
answer under **Messages** on the admin page. Nothing has to be set up: the Worker makes its tables, and the key pair that
notifications need, by itself the first time.

**On the admin page**

- **Waiting for you**: the player wrote last. The number on the tab counts these, and who has waited longest is on top.
- **Answered**, **Solved** and **Spam** are the other three lists. When a player writes again in a solved chat, it goes back
  to Waiting for you.
- The kind (Bug, Game idea, Feature, Feedback, Something else) is what the player picked. You can change it in the chat.
- **Block player**: they can't write any more, and all their chats go to Spam. They can still read your answers. The block ends
  by itself after 180 days, and somebody who clears their browser can write again as a new player. **Unblock** puts their
  chats back where they were.
- **Pause**: nobody can send anything until you turn it on again. The button goes away within half a day, except for players who
  have chats already: they can still read them.
- "read" under your answer means the player has opened it.

**Who is it?** You don't see it, and the database doesn't say it. The player's browser makes up one long random key, and
the database keeps a scrambled copy of it. Their leaderboard name, PIN and internet address are not with the chat, not even when
they are signed in. You see a made-up name, like Sleepy Penguin 42, that stays the same for all chats of one player.
Two things in Cloudflare keep it that way:

- Set `VISITOR_KEY` (see above). The Worker keeps a scrambled copy of internet addresses to stop spam and cheating, and the
  secret is what stops somebody with a copy of the database from working the addresses out. The limits per connection below
  count better with it too.
- Keep **invocation logs** off for this Worker (Settings > Observability): they hold a line with the internet address and the
  time of every request, and somebody could lay those beside the times of the messages.

**Against spam**: at most 1000 letters a message, 10 messages in a row without an answer and 20 chats for one player. One
internet connection can start 10 new chats an hour and 30 a day, everyone together 200 a day. More messages in chats that are
there already are counted apart: 60 an hour and 200 a day from one connection, 1000 a day from everyone. A first message with
two or more links in it, or one that three other chats of the last day have too, goes straight to Spam, so look there now and
then. The numbers are at the top of "Talk to Jurtu" in `worker.js` (`TALK_...`).

**What is deleted when**: a chat 180 days after its last message, spam 30 days after it was moved there (or after its last
message, if that came later), a block after 180 days, and the counts of messages per connection the next day.
privacy.html says the same: change both together.

**Notifications**: a player can turn them on in the chat. The Worker then sends an empty message through the maker of the
player's browser when you answer, and the site itself (`sw.js`) shows "Jurtu answered you". On an iPhone that only works when the site is on the
home screen; everyone else sees a red dot on the button.

## Blocking words

To block a word in names, add it to `LONG` (blocked anywhere in a name) or `SHORT` (blocked only as the whole name) at the top of `worker.js`.
A name that was taken before a word was blocked stays on the boards until you ban it.

## Cheating

A name only works with its PIN. A name that exists with a wrong PIN always says "This name is taken"; it never makes a new player.
Every PIN of 4 digits is allowed, and a player can try as often as they want. So somebody who is patient, or who knows that a friend picked 1234, can get into a name. There they can save a higher score or a run for Jurtu TV with it, and add to the saved copy of its badges and streak, but not take anything away from those. They can also see that copy, and play on in its saved games (Flip Rider, Stick Swing, Hot Dog Rush, Tower Defense, Bottle Flip), so spend the coins or start the hot dog stand over. They can't change the PIN, and there is no email or real name to find. On the admin page you can take a score off, or reset the PIN.
Only a script is stopped: after 1,000 wrong PINs from one internet address in an hour (`SCRIPT_TRIES`) nobody can sign in from that address until the hour is over.
One visitor can take at most 100 new names in an hour (`NEW_NAMES`), so nobody can take all the nice names or fill the database with made-up players.
A score typed in by hand doesn't get on a board: every game gets a ticket from the server when it starts, and a score only counts with the ticket of a game that lasted long enough for it ("Real games only" in `worker.js`). A score without that is saved when it is outside the top 10. If it would be in the top 10, nobody sees it until you decide on the admin page: **Scores**, then **Scores to check**. A player whose internet was gone when the game started ends up there too, so it isn't always a cheater.
Saving the badges and the streak never takes anything away, so somebody who gets into a name can't wipe them. The saved games are kept as the player's device sends them (`SAVES` in `js/arcade.js`): the one that is further stays.
The games run in the player's own browser, so a cheater who really knows how to program can still get past this. Take such a score off on the admin page. The Worker also refuses scores higher than a very good player can reach (each game has a maximum at the top of `worker.js`; raise one if real players hit it), names with rude words, scores sent from other websites, and more than 200 scores from one visitor in 10 minutes. More than 200 requests of any kind in 10 seconds are refused too. That stops almost everyone.
A visitor is one internet address. A whole school or family shares one, so these numbers are not as low as they would be for one player.
With the newer, longer addresses (IPv6) one home has billions of them, so there everyone with the same first half counts as one visitor.

## Likes (thumbs up)

Every game card has a thumbs up. One device can like a game once and take the like back. The front page shows the four
most liked games in a "Most liked" row, once four games have at least one like. **The number of likes is only shown
once a game has 100**: below that the Worker does not send the number at all (`SHOW_LIKES` in `worker.js`), so nobody
can read it out of the page either.

Likes are not tied to a name, so they can be faked a little. To keep it honest enough: likes only count from the site
itself, one internet address can add at most 40 likes to one game a day (a whole school shares one address, so the
limit is not 1), and at most 200 likes and take-backs a day in total. A like that is refused stays on the player's
device and is sent again later.

To look at the numbers: `SELECT * FROM liked ORDER BY n DESC;` in the D1 console.
To wipe one game's likes: `DELETE FROM likes WHERE game = 'snake'; DELETE FROM liked WHERE game = 'snake';`

## Jurtu TV

The screen on the front page plays the best runs of the day back. A run is not saved as video but as a "tape": the
player's keys and taps and how long every frame took, a few thousand letters. The website plays the tape back through
the game's own code (`js/tv.js`), so what you see is the real run.

- Only games marked `tv: true` in `GAMES` are on TV (Snake, Jurtu Run and Ski Runner), and only players with a name
  and PIN. The main `README.md` says what a game needs before it can be marked.
- The Worker keeps one tape per name per game per day, for the 3 best names (`TV_KEEP`), and the newest 30 runs of each
  game (`TV_RUNS`), however old they are. Older ones are deleted when a new run of that game comes in. One tape can be at most 120,000 letters (`TAPE_MAX`); a
  normal one is 1,000 to 10,000.
- The Worker cannot check that a run is real. Every browser does that instead: it plays the tape with the picture off
  and only shows it if it ends with the score it says. So a made-up score is never shown.
- A run only gets one of the day's three places when its score is on the game's board too. A run that arrives before its
  score waits for it (the newest 10 of each game, `TV_WAIT`) and is not shown until then. So a cheater can't fill the
  day's places with made-up runs without putting the made-up scores on the board, where you can see and remove them.
- Before anyone has played a game today, the TV shows one of its older runs, a different one each day. That is what the
  30 runs are for: the list in the answer to `GET /api/plays` has all of them. The demo runs in `tv/demo.json` (played by a
  bot) are only for a game that no player has a run of yet: after a game's first run by a player, its bot never
  comes back.

**The crown's run.** The run that won Snake's crown (see "The crown" below) is kept apart from the day's runs, in
table `crowntapes` (one row per game), so it is not deleted with them. The TV shows it with a crown and "The run that
took the crown from OLIVER": on the day it was won, and now and then on days nobody plays, for as long as the one who
won it is number 1. The score and the run reach the Worker
apart, so the copy is made when the second of the two arrives. When the crown changes hands the old row is not shown any
more, and the new champion's run takes its place; if that run never arrives, the TV has no crown run until the next change
(or until the old champion takes the crown back). A champion who beats their
own record keeps the crown, and the TV keeps the run that won it. The Worker makes the table by itself.

To see what is on: `SELECT game, day, name, score FROM tapes ORDER BY day DESC, game, score DESC;` in the D1 console,
and `SELECT game, name, score, was FROM crowntapes;` for the crown's run. (The first list also has the runs that wait for their score.)
A run is only shown while its score is on that game's board, so **Remove** and **Ban** on the admin page take it off the TV.
To take off only a run: `DELETE FROM tapes WHERE game = 'snake' AND name = 'BADNAME';` and, if it is the crown's run,
`DELETE FROM crowntapes WHERE name = 'BADNAME';`

## The record strip (news)

The band of moving text along the bottom of the front page ("OLIVER just set a new Snake record") asks the Worker at
`pocketarcade.net/api/news`. Nothing extra is saved for it: the Worker reads every board's top 10 with the time each
score was set, and sends the 16 newest plus every board's number 1. So only names that are on a top 10 anyway are sent,
and a name taken off a board (see "Removing a bad name") is gone from the strip within a minute or two.

A game with no leaderboard on the site must not show there: give its line in `GAMES` `noBoard: true` (Territory.io has it).

**Until the Worker is updated** (pasted by hand, or by itself after "Make it update by itself"), the old Worker answers
"Not found" for `/api/news`. The strip then still works, in a simpler way: it reads a few boards and shows who holds the
records, without "just" or "5 min ago", and its label says RECORDS instead of LIVE. To test: open
https://pocketarcade.net/api/news. A new Worker answers with `{"now":...,"news":[...`.

## The crown (Snake's world champion)

The number 1 of Snake's top 10 is its world champion: the game shows "OLIVER is world champion in Snake" with a small
crown. That needs nothing from this server but the top 10 itself, so it works with any version of `worker.js`.

What this version adds: every time the crown changes hands it is written down (table `crowns`: who took it, with
what score, from whom and when; only the last 20 changes are kept). With that, the old champion gets the
"You lost your crown" box on every phone and computer where they use their name, not only on the one that saw them
as champion. A champion who beats their own record keeps the crown, so nothing is written down then.

The record strip tells about it too: the answer of `/api/news` carries `crowns`, whom the champion took the crown
from, and the strip then says "TEDDA just took the Snake crown from OLIVER with 61" instead of "set a new Snake
record". It is only sent while that is still the news: the champion is still number 1 with the score that took the
crown (after a week the strip says "holds the Snake record" again), and the old champion is still on the top 10,
so the strip never shows a name the board doesn't.

The Worker makes the table by itself the first time it is needed. If anything goes wrong with it, the score is
still saved and the top 10 still answered, just without the crown part.

To look at it: `SELECT * FROM crowns ORDER BY at DESC;` in the D1 console.
To give another game a crown: add its id to `CROWNS` in `worker.js` and to `GAMES` in `js/crown.js`.

## Jurtu Rivals

A match that lasts a week, between two friends or in a group (jurtu.com/rivals/). Every Monday at midnight in Iceland the Worker picks five
games, the same five for everyone. Every player gets three tries in each, the best one counts, and who wins the most games wins the week.
In a group of up to 12 (`RIVAL_CROWD`) you get a point for every player you beat in a game, and most points win. A group stays together
and starts again at 0 every Monday.
The rules, the tables and every kind of question the page asks are written down at the top of "Jurtu Rivals" in `worker.js`.

- **It turns itself on.** The Worker makes the tables by itself. Until this version of `worker.js` is online, the site hides
  everything about Rivals. After that each visitor sees it from the next page they open.
- **Which games.** `RIVAL_GAMES` in `worker.js`: only games where two scores can be compared. A game never comes two weeks in a row.
  A new game goes in there with its kind, and it needs a line in `GAMES` with a highest score, as for a leaderboard.
- **To pick a week yourself**, put it in before its Monday begins (`week` is that Monday, and the ids have one space between them):

  ```sql
  INSERT INTO rivalweeks (week, games) VALUES ('2027-01-11', 'snake minigolf lights stack fishing');
  ```

- **Nobody can be found by strangers.** A match only starts with the link a player sends. **New link** on the page makes the old one
  useless, and **Stop playing** ends it with one person for good. There is no chat and nothing to upload.
- **Groups** have a link of their own, which everybody in the group can send. Who made the group can take players out and make a new link.
  When they leave, the one who has been in it longest takes over. Somebody can be put in a group with a tap only by a friend they have had a
  match with, and can always leave.
- **Real games only.** A try counts with the ticket of its own game, as on the leaderboards. A try is used when the game starts.
- **Prizes.** Every week with a win brings the next profile pic of `RIVAL_WINS`, and there are eight badges. `prizes()` works it out from
  the old results each time, so there is nothing to give or take by hand. A pic that is added at the end of the list goes to everybody who
  has already won enough weeks.
- **A banned name** can't play, and its friends don't see it anymore.
- To look at this week's matches: `SELECT * FROM rivals ORDER BY week DESC, at DESC LIMIT 50;` in the D1 console. The groups:
  `SELECT g.owner, COUNT(*) AS players FROM rivalgroups g JOIN rivalmembers m ON m.grp = g.id AND m.gone = 0 GROUP BY g.id;`

The profile pics (table `pics`) are saved by the same part of the Worker, and are also in the answers of `/api/scores` and `/api/profile`.
Who hasn't picked one has none there: the site gives every name one by itself. The golden snake is not in the table either. It is on
whoever is number 1 in Snake ("Profile pics" in `js/arcade.js`).

## The free limit of the database

Cloudflare's free plan counts every row the database reads. When 5 million are used up in a day, the leaderboards, sign-in,
likes and TV stop until midnight UTC. So the Worker keeps what many visitors ask for in its memory for a short time: the news for 20 seconds, the play
counts, likes and TV list for 1 minute, and the number of names on a board for 10 minutes. A player who saves
something sees it at once. Somebody else can see it that much later. (See "Kept in memory" in `worker.js`.)

## A new game

Add one line for it to `GAMES` at the top of `worker.js`, with the highest score a very good player can really reach.
A game with no leaderboard still needs a line, so its plays are counted for "most played".

## What was taken out (December 2026)

The old chat between players, the weekly boards, the old Daily Challenge boards and Blackjack are gone from `worker.js`: the site had
stopped using all four. Their old tables may still be in the database (`scores`, `daily`, `rooms`, `members`, `messages`, `blocks`,
`reports`, `kicked`, `hits`). Nothing reads them, and `DROP TABLE IF EXISTS` in the D1 console takes one away for good.
