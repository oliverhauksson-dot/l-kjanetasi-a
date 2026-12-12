# jurtu.com

Twenty-four retro games in one web page: Snake, Ski Runner, Breakout, Memory, Pong, Snap Grid, Invaders, Sleigh Ride, Maze Muncher, Rhythm Jumper, Police Chase, Endless Ski, Tower Defense, Fishing, Stack Tower, Minigolf, Word Guesser, Higher or Lower, Pool, Apex GP, Ping Pong, Territory.io, Flip Rider and Start Lights.

Play it at https://jurtu.com. Best scores are saved in your browser, and every game has a public all-time top 10 leaderboard (it never resets) that also shows your own place.

Every day there is one Daily Word Ladder (js/games/ladder.js), the same for everyone on the same date, with no leaderboard. Players build a daily streak, earn badges (shown on their profile) and can challenge a friend with a link that carries their score. The site can also be added to a phone's home screen, where it opens like an app and works offline.

## Run it on your computer (localhost)

The games load as separate files, so the site has to be served by a small local web server. Opening `index.html` straight from the folder won't work properly.

1. You need Python 3. Macs already have it. On Windows, install it from https://python.org (tick "Add Python to PATH").
2. Open a terminal in this folder (in GitHub Desktop: Repository > Open in Terminal, or Open in Command Prompt on Windows).
3. Run:

   ```
   python3 serve.py
   ```

   On Windows, type `python serve.py` instead.

4. Your browser opens http://localhost:8000. If it doesn't, open that address yourself.

Edit a file, save, and refresh the page to see the change. Press `Ctrl + C` in the terminal to stop the server.

Why `serve.py` and not a plain web server? The pages tell the browser to always use https. Safari does that on localhost too, so the games won't load there. `serve.py` drops that one rule, only on your computer.

## Change the Higher or Lower questions

All the Higher or Lower cards are in one file: `higher-or-lower-questions.txt` (at the top of the repository). Change it every week, or whenever you like.

1. On GitHub, open `higher-or-lower-questions.txt` and click the pencil (Edit).
2. Change the cards. Each card is one line, like `Iceland = 390 000`. `GAP: 8` under a topic means the next number is at most 8 higher or lower. A new topic starts with a `TOPIC:` line, and `UNIT:` is the word after the numbers (like `people` or `km/h`). `TITLE:` is the quiz name shown at the top of the game. `POPULAR: yes` under a topic makes the cards near the top of that topic come up much more often, so put the most famous ones first. A card can have a photo: add ` | File:<Wikimedia Commons file name> | Photo: <author>, <licence>` after the number. Only use free photos, like the ones on Wikimedia Commons. The notes at the top of the file explain it all.
3. Click "Commit changes". The new questions are live in a minute or two.

To try your changes first, run `python3 serve.py` and open Higher or Lower. On your own computer, any line the game could not read is listed under the cards, with the reason.

## How the code is laid out

Plain HTML, CSS and JavaScript. There is no build step: GitHub Pages serves these files as they are.

- `index.html`: the home page with the game cards and the game screen.
- `css/arcade.css`: styles for the home page and game screen. The colours (near-black, white and the spiral's blues) are set at the top of this file. Titles, buttons and labels use the Archivo Wide font, small text uses IBM Plex Mono. The block "Same spots as with the pixel letters" keeps every button, tab and box exactly where it was when the site used pixel letters: change it only together with a measurement against the old layout.
- `js/line-spiral.js`, `js/neon-logo.js`, `js/glow.js`: the moving spiral behind the front page and the glowing "jurtu.com" title. The first two draw them (WebGL 2, ported from React Bits, licence note at the top of each file), `js/glow.js` starts them and holds the settings (colours, speed, phone limits). The spiral never takes clicks, stops while a game or the sign-in box is open, is a still picture with "reduce motion", and is left out with Data Saver or without WebGL 2. Without WebGL 2 the title is plain text.
- `js/arcade.js`: the shared part (menu, game screen, controls, sound, saved scores).
- `js/progress.js`: daily streaks, badges, the My profile page, and "Challenge a friend" links. All saved in the player's own browser. To add a badge, add a line to `BADGES` in that file.
- `js/ticker.js`: the live record strip, the band of moving text along the bottom of the front page ("OLIVER just set a new Snake record: 60"). It shows the newest scores that stand in a top 10 and who holds each record, read from the leaderboard server, and asks again every minute and a half. When Snake's crown changes hands (see `js/crown.js`) the line says "TEDDA just took the Snake crown from OLIVER". A tap on a line opens that game's leaderboard, the ✕ hides the strip for the visit. Games without a leaderboard never show in it. It lies on top of the page, so nothing on the page moves. To switch it off, take the `<aside id="ticker">` lines out of `index.html`.
- `js/crown.js`: the world champion's crown. The number 1 of Snake's all-time top 10 gets the line "NAME er heimsmeistari í Snake" in the game by itself, a player who takes the top spot is told "You took the Snake crown from NAME!", and the old champion gets a "You lost your crown" box the next time they open the front page. Only Snake has a crown: to give another game one, add its id to `GAMES` in that file and to `CROWNS` in `leaderboard/worker.js`, and draw the line in the game (see `drawChamp` in `js/games/snake.js`).
- `higher-or-lower-questions.txt`: the cards for Higher or Lower (see above).
- `js/games/*.js`: one file per game. A game file is only downloaded when someone opens that game.
- `js/vendor/three.module.min.js`: three.js, the 3D engine Police Chase, Endless Ski, Minigolf and Pool use (MIT license, see `three-LICENSE.txt`). Only downloaded when one of those games is opened.
- `js/countdowns.js`: the countdown badges under the title on the front page (none right now; there is an example in the file). Each one goes away by itself a few days after its date. If a date moves, change it at the top of that file.
- `js/season.js`, `css/xmas.css`: the Christmas decorations (northern lights, snow, fairy lights, Santa's sleigh, tree, a live countdown to Christmas Eve, snowy hills). They turn on by themselves from 14 November to 6 January. Add `?xmas` to the address to see them on any other day.
- `fonts/`: the fonts, served from this site. Archivo Wide (titles, buttons, labels; sized in `fonts/fonts.css` to take the same room as the pixel letters did), Archivo (only the glowing title), IBM Plex Mono (small text) and Press Start 2P (the pixel letters inside the games).
- `sw.js`, `manifest.webmanifest`, `icons/`: what makes "Add to home screen" and offline play work.
- `favicon.ico`, `icons/favicon.svg`, `icons/icon-192.png`: the small icon in the browser tab and beside the site in Google and Bing results. They are real files (set in `_includes/head-end.html`), because search engines can only use an icon they can fetch.
- `og-image.jpg`: the picture shown when someone shares a link to the site (1200 x 630). It has no number of games on it, so it does not go out of date.
- `.github/workflows/indexnow.yml`, `.github/indexnow.py` and the 32-letter `.txt` file at the top: every time a change is published, GitHub tells Bing which pages changed (IndexNow), so Bing reads them again within hours. The `.txt` file is a public key that proves the list comes from this site: don't delete or rename it. Google does not use IndexNow; it reads `sitemap.xml`.
- `version.json`: changes every time the site is published. A page that was left open checks it when someone comes back, and reloads to the new version (only on the front page).
- `utlendingaleikurinn/`: Útlendingaleikurinn, the quiz for up to 8 friends at jurtu.com/utlendingaleikurinn, linked from the box at the bottom of the front page. It is not one of the game cards and has no leaderboard. `game.js` is the game, `questions.js` the 80 questions and their answer lists (how to add one is at the top of that file), `style.css` its look. Its live rooms run on the race server: see `race-server/README.md`.
- `leaderboard/`: the small Cloudflare server that keeps the leaderboard scores. See `leaderboard/README.md` for how to set it up, and how to make it update by itself when a pull request is merged.
- `admin/`: the owner's page at jurtu.com/admin/: the site's numbers, every full leaderboard, and buttons to remove a score, ban a name or reset a PIN. The files hold no password and no data: everything comes from the leaderboard server, which asks for a password that is kept as a secret in Cloudflare. No page links to it, and it loads no ads or visitor stats. See "The admin page" in `leaderboard/README.md`.
- `games/*.html`, `about.html`, `privacy.html`: the "how to play" and info pages, styled by `page.css`. Each game page also plays its game: two shared lines pull in `_includes/game-head.html` (the game code) and `_includes/game-screen.html` (the game screen, the same as on the front page).
- `_includes/cards.html`: the game cards, shared by the front page and the game pages. A new game gets its card here.
- `_data/games.json`: the one list of games (id, name, and the date its page last changed, for the sitemap). The number of games on every page, the "More games" links on each game page, the "How to play" links on the front page, `sitemap.xml`, the list in `sw.js` and the list in `llms.txt` are all filled in from it when the site is published, so none of them is typed by hand. `_includes/game-links.html` is the row of links. `_includes/game-names.html` is the same list as plain words ("Snake, Ski Runner ... and Start Lights"), used by the "Which games can I play?" answer on the front page.

### Adding a game

1. Add one line for it to `_data/games.json`.
2. Add its card to `_includes/cards.html`.
3. Make its page `games/<id>.html` (copy another game's page) and its code `js/games/<id>.js`, and a picture `images/games/<id>.jpg`.
4. Add one line for it to `GAMES` at the top of `leaderboard/worker.js`.
5. Write a few words about it in `about.html`, `games/index.html`, `llms.txt` and `whats-new.html`.
6. If you want its card to show a moving preview (it plays when the mouse is over the card, or a finger is held on it): put a short clip of the game at `previews/<id>.mp4` and add `"preview": true` to its line in `_data/games.json`. The clip is 480 x 268, about 6 seconds, without sound, H.264, and under about 150 KB. A game without one simply has no preview.

Everything else (the count, the links, the sitemap, offline play) follows by itself.
