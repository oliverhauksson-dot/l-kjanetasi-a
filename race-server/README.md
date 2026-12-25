# Race server (Apex GP: race your friends)

This is the small server behind **FRIENDS** in Apex GP. One player makes a room and gets a 4-letter code, friends type
the code, and they race each other live. It is a Cloudflare Worker of its own, called `jurtu-race`. The leaderboard
Worker (`leaderboard/worker.js`) is not touched.

Each room is a Cloudflare **Durable Object**: one small program per room code that all the players in the room talk to.
Cloudflare only lets these be made by its deploy tool, not by pasting code into the dashboard. So Cloudflare builds
this Worker straight from this folder on GitHub, and nothing needs to be installed on your computer.

Until this is set up, the game still works. Only FRIENDS says "Can't reach the race server".

The same Worker also runs the quiz rooms of **Útlendingaleikurinn** (jurtu.com/utlendingaleikurinn): `quiz.js`, at
`wss://pocketarcade.net/api/race/quiz/<CODE>`. They need no extra setup: Cloudflare builds them together with the race
rooms when `main` changes (the `v2` migration in `wrangler.toml` makes their room class the first time). A quiz room
holds up to 8 players and has no leaderboard. An empty room waits 3 minutes, so a player who lost the internet can come back to
their name and points. After that nothing is kept. One 7-question game of 8 players uses
roughly 150 of the 100,000 free Durable Object requests a day.

To try the quiz rooms on a computer: `npx wrangler dev --var DEV:1` in this folder, `python3 serve.py` in the
repository, then open `http://localhost:8000/utlendingaleikurinn/?utlserver=ws://127.0.0.1:8787` (a browser with the page's
connect rules relaxed, as the live page only talks to `wss://pocketarcade.net`).

## Set it up (one time, in the Cloudflare dashboard)

1. Merge the pull request, so this folder is on `main`.
2. In Cloudflare, go to **Workers & Pages > Create**. Under **Import a repository**, pick **GitHub**.
   The first time, GitHub asks you to let Cloudflare see your repositories. Allow it for `l-kjanetasi-a`.
3. Pick the repository `oliverhauksson-dot/l-kjanetasi-a`, then fill in:
   - **Project name:** `jurtu-race` (exactly this; it must match `name` in `wrangler.toml`)
   - **Advanced settings > Path (root directory):** `race-server`
   - **Build command:** leave it empty
   - **Deploy command:** `npx wrangler deploy` (it is usually filled in already)
4. Press **Create and deploy** and wait until the build says it is done (a minute or two).
5. Test it: open https://pocketarcade.net/api/race/ping. You should see `{"ok":true}`.
6. Try a race: on jurtu.com open Apex GP, press **FRIENDS > MAKE A ROOM** on one phone or computer, and
   **FRIENDS > JOIN WITH A CODE** on another.

If step 5 shows the leaderboard's "Not found" instead: in the Worker `jurtu-race`, go to
**Settings > Domains & Routes > Add > Route**. Zone: `pocketarcade.net`. Route: `pocketarcade.net/api/race*`. Save.

After this, Cloudflare builds the race server again by itself whenever `main` changes. Optional: under the Worker's
**Settings > Build > Build watch paths**, set `race-server/*`, so it only rebuilds when this folder changes.

The redirect from pocketarcade.net to jurtu.com already skips `/api/`, so `/api/race` is not redirected.

## What it costs

Nothing on the Workers Free plan for normal use. A 4-player race of 3 laps uses about 500 of the 100,000 free
Durable Object requests a day, so a few hundred races a day are free. If the free limit runs out, FRIENDS stops working
until midnight UTC (nothing is charged on the Free plan). Players' cars are sent 10 times a second. An empty room waits
3 minutes, so the code still works when the host's phone dropped the line while the code was sent to a friend. After that
nothing is stored.

To make it hard for one person with a script to use up the day (`flood.js`; it slows such a person down, but can't stop somebody who
keeps at it): a player who goes on sending more than 20 messages a
second is cut off. A phone with bad signal sends its waiting messages all at once, so up to 600 at once are fine after a minute of driving (60 in the quiz).
One internet address can make or join 300 rooms in 10 minutes. A whole school shares one address, so that number is not
small.

## How it works

See the comment at the top of `worker.js`. In short: each phone drives its own car and sends where it is; the room
passes that on to the others, keeps who is in the room and who is the host, starts the race for everyone at once, and
collects the finish times. A race ends when everyone has finished, 60 seconds after the winner, or after 20 minutes.
