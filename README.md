# jurtu.com

Twenty-three retro games in one web page: Snake, Ski Runner, Breakout, Memory, Pong, Snap Grid, Invaders, Sleigh Ride, Maze Muncher, Rhythm Jumper, Police Chase, Endless Ski, Tower Defense, Fishing, Stack Tower, Minigolf, Word Guesser, Higher or Lower, Pool, Apex GP, Ping Pong, Territory.io and Flip Rider.

Play it at https://jurtu.com. Best scores are saved in your browser, and every game has a public all-time top 10 leaderboard (it never resets) that also shows your own place. The server still keeps a weekly board too, but the site no longer shows it.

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

- `index.html`: the home page (the spiral look: a night sky with a moving spiral of light behind everything): top bar, hero, featured game, game grid, daily challenge, top players, footer, and the game screen.
- `css/tokens.css`: the spiral look's colours (near-black, white, light blue, deep blue), font (Archivo), corners, shadows and spacing, in one place.
- `css/site.css`: the parts of the spiral look that every view shares (the spiral layer, top bar, phone bottom bar, footer, buttons) and its version of the game screen, leaderboard and profile.
- `css/home.css`: the home page's own sections.
- `js/game-data.js`: the game registry: each game's categories, picture and release day, the featured game and the six pictures next to the title. A new game gets one line here.
- `js/home.js`: builds the home page from the game cards and the registry (grid, categories, search, favourites, recently played, top players). `js/site.js`: the top bar and bottom bar. `js/library.js`: favourites and recently played (saved in the browser). `js/search.js`: the game search. `js/neon-logo.js`: the glowing jurtu.com at the top of the front page (WebGL 2, ported from React Bits' NeonLogo; without WebGL 2 the plain word shows). `js/line-spiral.js`: the spiral of light lines that moves behind the whole front page, the leaderboard and the profile, and follows the mouse (WebGL 2, ported from React Bits' LineSpiral; it lives in `<div class="wave" id="wave">` at the top of index.html and is switched on by its `data-spiral`; `js/home.js` starts it and lays a shade over it below the first screen; it stops while a game is open; without WebGL 2 or with Data Saver a plain dark page with a soft blue glow shows).
- `images/thumbs/<game>.webp`: the game pictures on the home page (640 x 480, real screenshots of each game).
- `css/arcade.css`: styles for the game screen (and the pixel look the other pages still use). Its colours are set at the top of this file and are the same as the spiral's (near-black, white, light blue, deep blue, a little gold); `page.css` repeats them for the info and game pages.
- `js/arcade.js`: the shared part (menu, game screen, controls, sound, saved scores).
- `js/progress.js`: daily streaks, badges, the My profile page, and "Challenge a friend" links. All saved in the player's own browser. To add a badge, add a line to `BADGES` in that file.
- `higher-or-lower-questions.txt`: the cards for Higher or Lower (see above).
- `js/games/*.js`: one file per game. A game file is only downloaded when someone opens that game.
- `js/vendor/three.module.min.js`: three.js, the 3D engine Police Chase, Endless Ski, Minigolf and Pool use (MIT license, see `three-LICENSE.txt`). Only downloaded when one of those games is opened.
- `js/countdowns.js`: the countdown badges under the title on the front page (none right now; there is an example in the file). Each one goes away by itself a few days after its date. If a date moves, change it at the top of that file.
- `js/season.js`, `css/xmas.css`: the Christmas decorations (northern lights, snow, fairy lights, Santa's sleigh, tree, a live countdown to Christmas Eve, snowy hills). They turn on by themselves from 14 November to 6 January. Add `?xmas` to the address to see them on any other day.
- `fonts/`: the two fonts, served from this site.
- `sw.js`, `manifest.webmanifest`, `icons/`: what makes "Add to home screen" and offline play work.
- `version.json`: changes every time the site is published. A page that was left open checks it when someone comes back, and reloads to the new version (only on the front page).
- `leaderboard/`: the small Cloudflare server that keeps the leaderboard scores. See `leaderboard/README.md` for how to set it up.
- `games/*.html`, `about.html`, `privacy.html`: the "how to play" and info pages, styled by `page.css`. Each game page also plays its game: two shared lines pull in `_includes/game-head.html` (the game code) and `_includes/game-screen.html` (the game screen, the same as on the front page).
- `_includes/cards.html`: the game cards, shared by the front page and the game pages. A new game gets its card here.
