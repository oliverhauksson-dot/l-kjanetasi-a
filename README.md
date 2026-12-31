# jurtu.com

Twenty-five retro games in one web page: Snake, Ski Runner, Breakout, Memory, Pong, Snap Grid, Invaders, Jurtu Run, Maze Muncher, Rhythm Jumper, Police Chase, Endless Ski, Tower Defense, Fishing, Stack Tower, Minigolf, Word Guesser, Higher or Lower, Pool, Apex GP, Ping Pong, Territory.io, Flip Rider, Start Lights and Smoothie Slice.

Play it at https://jurtu.com. Best scores are saved in your browser, and every game has a public all-time top 10 leaderboard (it never resets) that also shows your own place.

Every day there is one Daily Word Ladder (js/games/ladder.js), the same for everyone on the same date, with no leaderboard. Its page is `games/ladder.html`: the Daily Challenge box from the front page (`_includes/daily-box.html`), the rules, and the past week's ladders with their answers, which `js/ladder-days.js` fills in by itself every day. Players build a daily streak, earn badges (shown on their profile) and can challenge a friend with a link that carries their score. The site can also be added to a phone's home screen, where it opens like an app and works offline.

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

Why `serve.py` and not a plain web server? The pages tell the browser to always use https. Safari does that on localhost too, so the games won't load there. `serve.py` drops that one rule, only on your computer. It also fills in the `{% ... %}` and `{{ ... }}` parts of a page, like GitHub does when it publishes the site. It knows the ones that are used here now: if a page needs a new one, teach it to `serve.py` too (`FILTERS` and `fill` in that file).

## Change the Higher or Lower questions

All the Higher or Lower cards are in one file: `higher-or-lower-questions.txt` (at the top of the repository). Right now they are songs and their plays on Spotify. Change it whenever you like.

1. On GitHub, open `higher-or-lower-questions.txt` and click the pencil (Edit).
2. Change the cards. Each card is one line, like `Iceland = 390 000`. `GAP: 8` under a topic means the next number is at most 8 higher or lower, and `GAP: x4` means at most 4 times bigger or smaller. A new topic starts with a `TOPIC:` line, and `UNIT:` is the word after the numbers (like `people` or `km/h`). `TITLE:` is the quiz name shown at the top of the game. `POPULAR: yes` under a topic makes the cards near the top of that topic come up much more often, so put the most famous ones first. `POPULAR: 200` does the same but softer (a bigger number mixes in more cards from further down). A card can have a photo: add ` | File:<Wikimedia Commons file name> | Photo: <author>, <licence>` after the number. `NUMBERS: short` shows big numbers as "1.23 billion". `PHOTOS: wide` under a topic shows the photos as wide pictures (for places), `PHOTOS: big` as big squares (for artists), and ` | bonus` at the end of a card lets that card come up next to any other card, whatever the gap. Only use free photos, like the ones on Wikimedia Commons. The notes at the top of the file explain it all.
3. Click "Commit changes". The new questions are live in a minute or two.

To try your changes first, run `python3 serve.py` and open Higher or Lower. On your own computer, any line the game could not read is listed under the cards, with the reason.

## How the code is laid out

Plain HTML, CSS and JavaScript. There is no build step: GitHub Pages serves these files as they are.

- `index.html`: the home page with the game cards and the game screen. It is one line: the page itself is `_includes/home.html`, because the Spanish front page (`es/index.html`) is made from it too.
- `es/`, `_data/es/`, `js/lang.js`, `js/translate.js`, `js/es/`: the site in Spanish and the language button. See "Spanish" below.
- `css/arcade.css`: styles for the home page and game screen. The colours (near-black, white and the spiral's blues) are set at the top of this file. Titles, buttons and labels use the Archivo Wide font, small text uses IBM Plex Mono. The block "Same spots as with the pixel letters" keeps every button, tab and box exactly where it was when the site used pixel letters: change it only together with a measurement against the old layout.
- `js/line-spiral.js`, `js/neon-logo.js`, `js/glow.js`: the moving spiral behind the front page (switched off in December 2026: `_includes/home.html` says how to bring it back) and the glowing "jurtu.com" title. The first two draw them (WebGL 2, ported from React Bits, licence note at the top of each file), `js/glow.js` starts them and holds the settings (colours, speed, phone limits). The spiral never takes clicks, stops while a game or the sign-in box is open, is a still picture with "reduce motion", and is left out with Data Saver or without WebGL 2. Without WebGL 2 the title is plain text.
- `js/arcade.js`: the shared part (menu, game screen, controls, sound, saved scores). With a leaderboard name the progress inside some games follows the player to every device: see `SAVES` in that file for which ones, and how to add a game.
- `js/progress.js`: daily streaks, badges, the My profile page, and "Challenge a friend" links. All saved in the player's own browser. To add a badge, add a line to `BADGES` in that file. With `true` at the end of the line it is a secret badge: My badges only says "Secret badge. Find it!" until the player has it.
- `js/here.js`: tells the leaderboard server that a page is open, about once a minute, so the admin page can say how many people are on the site right now and in which games (see `leaderboard/README.md`, "The admin page"). A new game with a page of its own (like Wingsuit and Manhattan Landscape) has to load this file too, and its name goes in `playing()` in that file.
- `js/ticker.js`: the live record strip, the band of moving text along the bottom of the front page ("OLIVER just set a new Snake record: 60"). It shows the newest scores that stand in a top 10 and who holds each record, read from the leaderboard server, and asks again every minute and a half. When Snake's crown changes hands (see `js/crown.js`) the line says "TEDDA just took the Snake crown from OLIVER". A tap on a line opens that game's leaderboard, the ✕ hides the strip for the visit. Games without a leaderboard never show in it. It lies on top of the page, so nothing on the page moves. To switch it off, take the `<aside id="ticker">` lines out of `_includes/home.html`.
- `js/talk.js`, `js/talk-box.js`, `css/talk.css`: Talk to Jurtu, the round button in the corner of every page with the menu, and the private chat it opens. Players write to the owner without anyone knowing who they are, and the owner answers on the admin page. The button stays hidden until the leaderboard server has this feature. A device with chats asks now and then if there is an answer; the notification for a closed site is shown by `sw.js`. The leaderboard name, PIN and the id for likes must never be sent along: see "Talk to Jurtu" in `leaderboard/README.md`. The paper plane on the Send button is FoldSend from [React Bits](https://reactbits.dev) by David Haz (MIT + Commons Clause), written again without React.
- `js/mascot.js`, `js/mascot-art.js`, `css/mascot.css`: Jurtu, the site's mascot (the green creature from the icon), alive. On the front page it stands beside the title, shows the new games and says something at every tap. At game over it cheers when there is something to cheer about. It changes clothes with the time of year, and on 3 secret days a month it hides on the front page: found 3 times, it gives a secret badge. `js/mascot-art.js` draws it (rows of letters, one letter for each square), `js/mascot.js` decides what it does. Everything it says there is in `SAY` and `SEASONS` (the clothes and their dates) in `js/mascot.js`; the secret days are under "Secret days" there. To see something before its day, open `jurtu.com/?outfit=santa` (or `party`, `winter`, `hearts`, `bunny`, `fool`, `summer`, `birthday`, `witch`) or `jurtu.com/?hiding`. To switch it off, take the lines with `mascot` and `practice` out of `_includes/home.html`, `_includes/game-head.html` and `sw.js`, and the line with `teach.js` out of `games/wingsuit.html`.
- `js/practice.js`: Jurtu's tutorials, a practice round that you play. The first time a game is opened on a device, and from the TEACH ME button on the game's own page, the real game starts with a strip above it. Jurtu asks for one move at a time, a hand on the game shows it, and the next one comes when you have done it. Nothing counts: no score, no badge, no visitor number, and levels and coins that were saved stay as they are ("Practice" in `js/arcade.js`). SKIP goes straight to the real game. What is asked in each game is in `PLANS`, and how a plan is written stands at the top of the file. Wingsuit has a page of its own, so its practice flight is in `games/wingsuit/teach.js`: there time stands still until you make the move, and TEACH ME is a button on its home screen.
- `js/crown.js`: the world champion's crown. The number 1 of Snake's all-time top 10 gets the line "NAME is world champion in Snake" in the game by itself, a player who takes the top spot is told "You took the Snake crown from NAME!", and the old champion gets a "You lost your crown" box the next time they open the front page. Only Snake has a crown: to give another game one, add its id to `GAMES` in that file and to `CROWNS` in `leaderboard/worker.js`, and draw the line in the game (see `drawChamp` in `js/games/snake.js`). Snake's champion also wears the golden snake as profile pic, see `js/pics.js`.
- `rivals/index.html`, `js/rivals.js`, `css/rivals.css`: Jurtu Rivals (jurtu.com/rivals/), a match between two friends that lasts a week: five games, three tries in each, and who wins the most games wins the week. The links, tries and results are on the leaderboard server (see "Jurtu Rivals" in `leaderboard/README.md`). The games themselves are the same ones: the page opens them as a try through `Arcade.openTry()` ("A try in Jurtu Rivals" in `js/arcade.js`). A game with a menu of modes says in `forTry()` which one counts, and must not offer that menu while `Arcade.trying()` is true (see `js/games/slice.js`). The link in the menu, the box on the front page and everything else with `data-rivals` are hidden until the server has Rivals. `images/rivals.jpg` is the picture that shows when somebody shares a link.
- `js/pics.js`, `icons/pics/`: the profile pics, round drawings of characters from the games. Every name on a leaderboard has one ("Profile pics" in `js/arcade.js`): the one the player picked, or else one that the name gets by itself. **Change pic**, under every leaderboard and on the profile page, opens the box of `js/pics.js`. The free ones are in `FREE` there and in `RIVAL_PICS` in `leaderboard/worker.js`, the ones to win in Jurtu Rivals in `PRIZES` and in `RIVAL_WINS`. A new one is a file here and its name at the end of both lists. Never take a file away that players may have picked. `goldsnake.svg` can't be picked or won: whoever is number 1 in Snake wears it, until somebody beats them. `fishhat.svg` is no pic: it is the fish on the head of who lost the last week in Rivals.
- `higher-or-lower-questions.txt`: the cards for Higher or Lower (see above).
- `js/games/*.js`: one file per game. A game file is only downloaded when someone opens that game.
- `js/vendor/three.module.min.js`: three.js, the 3D engine Police Chase, Endless Ski, Minigolf and Pool use (MIT license, see `three-LICENSE.txt`). Only downloaded when one of those games is opened.
- `js/countdowns.js`: the countdown badges under the title on the front page (none right now; there is an example in the file). Each one goes away by itself a few days after its date. If a date moves, change it at the top of that file.
- `fonts/`: the fonts, served from this site. Archivo Wide (titles, buttons, labels; sized in `fonts/fonts.css` to take the same room as the pixel letters did), Archivo (only the glowing title), IBM Plex Mono (small text) and Press Start 2P (the pixel letters inside the games).
- `js/tv.js`, `tv/demo.json`: Jurtu TV, the screen on the front page that plays the best runs of the day back (see "Jurtu TV" below).
- `sw.js`, `manifest.webmanifest`, `icons/`: what makes "Add to home screen" and offline play work.
- `favicon.ico`, `icons/favicon.svg`, `icons/icon-192.png`: the small icon in the browser tab and beside the site in Google and Bing results. They are real files (set in `_includes/head-end.html`), because search engines can only use an icon they can fetch.
- `og-image.jpg`: the picture shown when someone shares a link to the site (1200 x 630). It has no number of games on it, so it does not go out of date. The Spanish one is `images/es/og-image.jpg`.
- `.github/workflows/indexnow.yml`, `.github/indexnow.py` and the 32-letter `.txt` file at the top: every time a change is published, GitHub tells Bing which pages changed (IndexNow), so Bing reads them again within hours. The `.txt` file is a public key that proves the list comes from this site: don't delete or rename it. Google does not use IndexNow; it reads `sitemap.xml`.
- `version.json`: changes every time the site is published. A page that was left open checks it when someone comes back, and reloads to the new version (only on the front page).
- `utlendingaleikurinn/`: Útlendingaleikurinn, the quiz for up to 8 friends at jurtu.com/utlendingaleikurinn, linked from the box at the bottom of the front page. It is not one of the game cards and has no leaderboard. Alone there is a Daily Dive (7 questions, the same for everyone that day, one try, a day streak and a result to share), an endless dive with 3 air tanks, and practice: all of that runs on the player's phone and is saved only there. `game.js` is the game, `dive.js` + `dive.css` the sinking-answers animation, `questions.js` about 285 hand-written questions and their answer lists (how to add one is at the top of that file). About 185 of them are everyday questions like "Name a farm animal" (the ones whose id starts with `e-`, plus the hand-written ones listed in `EASY` at the end of that file). 6 of every 7 questions in a game and in every Daily Dive are everyday ones and the 7th is for fans (`EASY_SHARE` in `game.js`; the rarer an answer, the more points, so a rare answer is the bonus). Adding or removing a question changes which ones the dives pick from then on. `bank/` has over 10,000 niche questions built from Wikidata (see `bank/README.md`; a game of 5, 7 or 10 questions does not use them), `style.css` is its look. Its live rooms run on the race server: see `race-server/README.md`.
- `leaderboard/`: the small Cloudflare server that keeps the leaderboard scores. See `leaderboard/README.md` for how to set it up, and how to make it update by itself when a pull request is merged.
- `admin/`: the owner's page at jurtu.com/admin/: the site's numbers, the players' private messages (Talk to Jurtu), every full leaderboard, and buttons to remove a score, ban a name, reset a PIN or delete a player. The files hold no password and no data: everything comes from the leaderboard server, which asks for a password that is kept as a secret in Cloudflare. No page links to it, and it loads no ads or visitor stats. See "The admin page" in `leaderboard/README.md`.
- `games/*.html`, `about.html`, `privacy.html`: the "how to play" and info pages, styled by `page.css`. The pictures inside a guide are in `images/guides/<id>/` (about 900 pixels wide, in a `<div class="figs">`). Ten guides (Snake, Pong, Breakout, Invaders, Maze Muncher, Snap Grid, Stack Tower, Memory, Ski Runner, Word Guesser) are full of numbers that were measured with the game's own code: if you change a speed, a score or a rule in one of these games, correct the numbers in its guide too. Each game page also plays its game: two shared lines pull in `_includes/game-head.html` (the game code) and `_includes/game-screen.html` (the game screen, the same as on the front page).
- `_includes/nav.html`: the menu at the top of every page (Game guides, What's new, About, Contact, and the language button). On the info and game pages the back button sits in it. A new page gets the line `{% include nav.html root="../" back="◀ ALL GAMES" %}` right after `<main>`.
  It also holds the sidebar on the left (Home, Search, Recently played, New games, Daily challenge, Leaderboard, My badges, Jurtu TV, Random game, the game categories and the info pages). Big screens show it all the time, tablets show its icons, phones open it with the MENU button. Its look is `css/sidebar.css` and its code `js/sidebar.js`. A category is one line in the sidebar (`href="#sports" data-cat="sports"`) plus its name in `data-cats` on each of its games' cards in `_includes/cards.html`. On the front page it shows just those games, and the address becomes `jurtu.com/#sports`, so a category can be linked to. `jurtu.com/#all` shows every game card.
- `js/shelves.js`: the front page's Top 5 most played (from the play counts `js/popular.js` saves), Trending this week (the games played in the last 7 days, the biggest rise since the week before first; it needs the weekly counts from `leaderboard/worker.js`) and a row for each list in the sidebar (Recently played, New games, then every category), each with an "All" link to that list. Until it has filled them in, `_includes/home.html` holds empty places of the same size (class `wait`), so the page doesn't jump; `js/rows.js` hides the ones this device won't need. The big grid of every card (`#menu`) still holds the games and shows for a search, a category or All games; the rows only point at its cards. A new category in the sidebar gets its row by itself.
- `js/search.js`: the search box looks at the games' names only ("y" finds every game with a y in its name), names that start with what was typed first. When nothing matches, it shows the closest names under "Did you mean:" ("snaek" shows Snake).
- `js/boardpick.js`: on phones the Leaderboard shows one button with the game whose board is up, and the games open in a side panel (it is the row of game buttons from `js/arcade.js`, laid out as a list). Tablets and computers keep the rows of buttons.
- `games/index.html`: the Game guides page, a picture card for every guide (`_includes/guide-card.html`) with a find box (`js/guides.js`). Wingsuit's guide is `games/wingsuit-guide.html`, because `games/wingsuit.html` is the game itself.
- `stories/`, `js/stories/`, `css/stories.css`, `images/stories/`: How the games work, eight stories that show how a game works inside, each with something to press, turn or drive. `_data/stories.json` is the list of them, and `_includes/story-links.html` the links to them. See "Adding a story" below.
- `games/manhattan.html`, `games/manhattan/`, `games/manhattan-guide.html`: Manhattan Landscape, a 3D city to look around in (not a game: no points, no leaderboard). Like Wingsuit it is a page of its own (`"standalone": true` in `_data/games.json`), so it has neither the shared game screen nor `js/arcade.js`; `visit.js` does the few things that would have done (counts a play, Recently played, badges). `world.js` starts it, `tour.js` is the flight that plays first (a list of points to change), `build.js` the buildings, `street.js` everything on the pavement, `traffic.js` and `walkers.js` who moves where, `ride.js` the bicycle. The files with letters and numbers only (`city.js`, `net.js`, `*data.js`) are the packed map: don't edit them by hand. `LICENSE.txt` lists the sources. The map is under the ODbL, so the credit at the bottom of the page, the guide's list of sources and that file must stay. `sw.js` leaves its 12 MB out of the offline copy. For testing: `?fps` shows the pictures a second, `?go=3` opens at the fourth place, `?at=40.7484,-73.9857,200,30,-10` anywhere (latitude, longitude, height, compass, tilt).
- `_includes/cards.html`: the game cards, shared by the front page and the game pages. A new game gets its card here.
- `_data/games.json`: the one list of games (id, name, and the date its page last changed, for the sitemap). The number of games on every page, the "More games" links on each game page, the "How to play" links on the front page, `sitemap.xml`, the list in `sw.js` and the list in `llms.txt` are all filled in from it when the site is published, so none of them is typed by hand. `_includes/game-links.html` is the row of links. `_includes/game-names.html` is the same list as plain words ("Snake, Ski Runner ... and Start Lights"), used by the "Which games can I play?" answer on the front page.

### Adding a game

1. Add one line for it to `_data/games.json`.
2. Add its card to `_includes/cards.html`.
3. Make its page `games/<id>.html` (copy another game's page) and its code `js/games/<id>.js`, and a picture `images/games/<id>.jpg`. Make it work on a phone held sideways too: an upright game is only a thin strip there, so it gets a `wide(r)` that moves things to the sides (explained at the top of `js/arcade.js`, `js/games/stack.js` is a short example), or it takes the shape of the screen by itself with `Arcade.room()`, like Stick Swing.
4. Add one line for it to `GAMES` at the top of `leaderboard/worker.js`.
5. Write a few words about it in `about.html`, `llms.txt` and `whats-new.html`, and add its card to the Game guides page: one `guide-card.html` line in `games/index.html` and a small picture `images/guides/<id>.jpg` (480 x 268, a still from the preview clip: `ffmpeg -ss 2 -i previews/<id>.mp4 -frames:v 1 -q:v 4 images/guides/<id>.jpg`).
6. If you want its card to show a moving preview (it plays when the mouse is over the card, or a finger is held on it): put a short clip of the game at `previews/<id>.mp4` and add `"preview": true` to its line in `_data/games.json`. The clip is 480 x 268, about 6 seconds, without sound, H.264, and under about 150 KB. A game without one simply has no preview.
7. If it is a 3D game (it uses three.js): add `"three": true` to its line in `_data/games.json`. Its code is then saved for offline play together with three.js, once someone has played a 3D game, and not for every visitor.
8. Write its practice round: a plan of two to four moves in `PLANS` in `js/practice.js`. How is explained at the top of that file. Without one the game simply starts, with no tutorial and no TEACH ME button on its page.
9. Put it into Spanish (see "Spanish" below): its name, the line on its card and its badges in `_data/es/`, the words inside the game in `js/es/<id>.js`, and its card in `es/games/index.html`. Until that is done the game works on the Spanish pages too, only in English.

Everything else (the count, the links, the sitemap, offline play) follows by itself.

### Spanish

jurtu.com is in English, and in Spanish under `jurtu.com/es/`. Each language has its own addresses, so Google can show the Spanish pages to people who search in Spanish. Everybody plays the same games with the same names, PINs, leaderboards and saved progress. Only the words change.

The English files stay the way they are, with English words only. Spanish is put on top of them in two ways:

- **Words in the pages.** A Spanish page passes its English parts (the front page, the menus, the game cards) through `_includes/spanish.html`, which swaps every text that is in `_data/es/pages.json` or `_data/es/scripts.json`. This happens when the site is published, so Google reads Spanish.
- **Words that scripts write or draw.** Spanish pages load `js/translate.js`. Just before a text shows, it looks the text up in `_data/es/scripts.json` (the shared scripts) and in `js/es/<id>.js` (the words inside a game). English pages don't load any of it.

A text that is in no list simply stays English. **So whoever changes an English text changes its Spanish line too**, or that text falls back to English on the Spanish pages.

How to write a list:

- The left side is the English text exactly as it is in the code, the right side the Spanish: `'LEVEL {n}': 'NIVEL {n}'`.
- `{n}` is any number. `{name}` is a player's name and `{raw}` something a person wrote: both stay as they are. Any other word in braces, like `{a}`, is a text of our own, which is looked up as well.
- `{games}` in `pages.json` is the number of games. Don't use double quotes inside the Spanish in `pages.json` and `scripts.json`: those texts also stand between quotes in the pages.
- The Spanish is simple Latin American Spanish that says "tú". Words that are used everywhere: JUGAR, Jugar otra vez, Fin del juego, Récord, ranking, insignias, racha, computadora, teléfono. Numbers are written as in English (1,250 and 0.2). Use words that fit a boy and a girl.
- Spanish is longer. In a game, a text that would run off the picture is squeezed by itself. A game that measures, cuts or wraps a text itself has to ask for the Spanish first with `Arcade.say(text)`, and a word on a button gets the width of the button as the fourth thing in `fillText`.

What is missing? Open a Spanish page, play a bit, open the browser's console and type `await Lang.missing()`. It lists every text that came by without Spanish. It can't see words that stand in the styles (`content: "NEW"`): those get a second line that starts with `html[lang="es"]`, right under the English one.

The how-to-play pages are written out in Spanish, one file per game: `es/games/<id>.html`, a copy of `games/<id>.html` with every text in Spanish (the texts for Google at the top too). Each has its own picture with Spanish words in it, `images/es/<id>.jpg` (1200 x 630, like the English one in `images/games/`). A picture further down in a guide needs a Spanish copy only if it has words in it: `images/es/<id>/<name>.jpg`, the same size as the English one in `images/guides/`. Change both when a game changes, and the date at the top of the Spanish one. A game without a Spanish page opens its English one, and its card in `es/games/index.html` says so by itself. The menus, the sitemap, the offline copy and the links between the two languages follow by themselves.

Jurtu the mascot speaks Spanish too. What he says anywhere (the `SAY` lists and the seasons in `js/mascot.js` and `js/practice.js`) is in `_data/es/scripts.json`. The lines of a game's practice round are in `js/es/<id>.js` with the other words of that game (Word Guesser, Word Ladder and Higher or Lower have a list with only these lines). His strip above a game holds two short lines, about 45 letters. His bubble on the front page also shows the text of a new game's card, so keep that one under 75 letters.

Jurtu Rivals has a page of its own in Spanish as well: `es/rivals/index.html` is written out like a how-to-play page, its picture is `images/es/rivals.jpg`, and the words that `js/rivals.js` shows are in `js/es/rivals.js`. A friend gets the link in the language of the page it was sent from.

The language button and the question at the top ("¿Quieres jugar en español?") are in `_includes/nav.html` and `js/lang.js`. The choice is kept on the device. Nobody is sent to the other language because of their browser, only because of what they picked.

Still in English on the Spanish pages: Word Guesser, Word Ladder, Higher or Lower and Útlendingaleikurinn (they are about English words and questions), Wingsuit and Manhattan Landscape (not done yet), the stories about how the games work, and About, What's new, Contact, Terms and Privacy. The Spanish pages have no ads until somebody who speaks Spanish has read them: Google doesn't allow ads on pages with texts nobody has checked. To turn the ads on, take `ads="off"` out of the pages in `es/`.

### Adding a story

A story (`stories/<id>.html`) shows how something in the games works, and has at least one thing to try on the page.

1. Add one line for it to `_data/stories.json`: its id, its name, one short sentence, the games it is really about, and the day it last changed. The list at `stories/`, "More stories" under each story, "Look inside the game" in the guides of those games, `sitemap.xml` and `llms.txt` are filled in from it.
2. Copy another story's page. Its `<main data-story="<id>">` is how the code finds it.
3. Its code is `js/stories/<id>.js`, with the big lists it needs in `js/stories/<id>-data.js`. `js/stories/kit.js` has the parts every story needs: a canvas that fits its box and stands still while nobody sees it, sliders, and rows of buttons.
4. Two pictures: `images/stories/<id>.jpg` (1200 x 630, for shared links) and `images/stories/<id>-small.jpg` (480 x 268, for its card).
5. A game that has no "Look inside the game" in its guide yet gets the line `{% include story-links.html game="<game id>" %}` just above "More games".

The stories are full of numbers that were read from the code of the games or measured with it. If you change a speed, a
rule or a sound in Pong, Ping Pong, Dunk Duel, Pool, Minigolf, Apex GP, Police Chase, Word Ladder, Manhattan Landscape or
Rhythm Jumper, or one of the sounds that "How a game makes its own sounds" plays, correct its story too, and the day in its last line.

### Keeping the privacy page true

`privacy.html` says what the site saves, sends and logs. Whoever changes one of those things changes that page in the same
pull request, with the new date at the top: something new saved with a player's name, a new table in
`leaderboard/worker.js`, a new kind of message to a server, another company that visitors' browsers or addresses go
through, another time something is deleted. A table with a player's name in it also goes in `delete` in the admin part of
`leaderboard/worker.js`, so "Delete this player" takes everything.

### Jurtu TV

The TV on the front page plays back the best runs of the day. A run is not saved as video. `js/arcade.js` writes down
three things while a game is played: the number the game's dice started from, how long every frame took, and every key,
tap and drag with the frame it came before. That is a "tape", a few thousand letters. `js/tv.js` loads the game's file a
second time, gives that copy its own small canvas, and feeds it the tape: same dice, same frame times, same input, so
the same game happens again. The run that just ended is checked this way before it is sent to the leaderboard server,
and every viewer's browser checks a tape again (with the picture off) before showing it. A tape that does not end with
the score it claims is never shown, so a made-up score cannot get on TV.

There are three channels: Snake, Jurtu Run and Ski Runner (`CHANNELS` in `js/tv.js`). Each shows the best run of
today. The TV changes every day: on a day nobody has played a game yet, its channel shows another of the runs the
server keeps ("Today's pick"), a different one each day and the same one for every visitor, and the TV starts on
another channel each day. Days are UTC. With only one run saved for a game, its channel has nothing to change to. Only
players with a leaderboard name get on TV. The server keeps up to three best runs per game per day, and the newest 30
runs of each game (`leaderboard/README.md`). The demo runs in `tv/demo.json` (played by a bot) are only for a game that no player has a
run of yet: once a player's run is there, the bot never comes back on that channel. A player's own run is also kept on
their device (`arcade:tv-mine`), so their TV shows it even if the server could not be reached.

A game with a crown (Snake, `js/crown.js`) has one more run on its channel: the run that won the crown, with a crown
by the name and "The run that took the crown from OLIVER". The TV shows it for as long as the one who won it is
number 1. On the day it was won it takes turns with the best run of the day, and after that it is one of the runs that
come by on days nobody plays ("The crown's run" in `js/tv.js` and `leaderboard/worker.js`).

**Putting another game on TV.** A game can be on TV when playing the same tape twice always gives the same game:

1. Everything that changes the game happens in `reset`, `update`, the input functions (`key`, `press`, `point`, `swipe`,
   `tap`) or in `tween` callbacks. `draw` only draws: it must not change the game or call `Math.random()`.
2. The game does not read the clock (`Date.now()`, `performance.now()`), the screen size or saved scores to decide what
   happens. For "how long ago was the last frame" there is `Arcade.lag()`, for "is this a touch screen" `Arcade.touch`.
3. Its sums are plain plus, minus, times, divide and `Math.sqrt` (those give the same answer in every browser).
   `Math.sin`, `Math.cos`, `Math.hypot` and friends can differ by a hair between browsers, and a hair is enough to make
   a long run end differently on another phone. In `draw`, and for sound, they are fine.
   Sound must not call `Math.random()` either: with the sound off those calls don't happen, and the run plays back
   differently. Ski Runner's sound has dice of its own for that (`fizz` in `js/games/runner.js`).
4. Add `tape: 1` to the game's object (and `tvH` if only the top part of its canvas should be on TV, like Snake's board
   without the arrow buttons), add its id to `CHANNELS` in `js/tv.js`, and `tv: true` to its line in
   `leaderboard/worker.js`. Record a demo run for `tv/demo.json` if the channel should never be empty.

When a TV game's rules or speeds change, raise its `tape` number (1 to 2). Old tapes of that game are then skipped
instead of being played wrong, and the demo run for it has to be recorded again.
