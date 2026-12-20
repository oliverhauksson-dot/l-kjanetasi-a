# The jurtu.com iPhone app

This folder holds the iPhone app. The app is not a second copy of the games: it is the website's
own files (the pages, `js/`, `css/`, the pictures) inside a thin app shell called Capacitor.
A game changed on the website is changed in the app the next time the app is built.

GitHub Pages does not publish this folder (`_config.yml` lists it under `exclude`).

**Status: first version, not on the App Store yet.** It has been checked in a test browser, not yet
on an iPhone or in Apple's simulator. See "What is not done yet" below.

## Run it in Xcode

You need a Mac with Xcode 26 or newer (Apple only takes apps built with Xcode 26 or newer). Nothing
else: no Node, no npm, no Terminal.

1. Open `app/ios/App/App.xcodeproj` in Xcode (double-click it).
2. If Xcode asks whether to trust the project, choose **Trust and Open**.
3. At the top of the window pick an iPhone simulator, for example "iPhone 17".
4. Press the Run button (▶). The first build takes a few minutes.

The app opens in the simulator with the front page of jurtu.com.

## How it works

- **The shell.** `ios/App/` is an ordinary Xcode project. Capacitor's iPhone code is kept in
  `ios/App/CapApp-SPM/vendor/capacitor-ios` (a copy of the npm package `@capacitor/ios`), so Xcode
  can build it with nothing else installed.
- **The site inside it.** Every build, the step "Build the site into the app" of the App target runs
  `scripts/build_web.py`. It reads the website's files from this repository, fills in the
  `{% ... %}` and `{{ ... }}` parts the way GitHub Pages does, and writes the result into the app.
  The top of that file says exactly what it does. It needs only the Python that comes with Xcode.
- **One switch.** While it builds for the app the script sets `site.app`, and the pages then load
  `web/in-app.js` first, which sets `window.JURTU_APP`. Everything the site does differently in the
  app hangs on those two names. On the website both are empty, and the site is as it always was.

## What is different in the app

| On the website | In the app |
| --- | --- |
| 25 games | 23: Apex GP and Maze Muncher are left out (card, page, game file, picture, preview, badges and news) |
| Pong and Breakout | They are called **Paddle Duel** and **Brick Breaker**: on the cards, their pages, above the game, in lists and on their pictures. Ids, page addresses and leaderboards are the same |
| Game pages say "in your browser", "no download", "works on phones, tablets and computers" | App wording (`APP_WORDING` in `scripts/build_web.py`) |
| Google ads and Plausible stats scripts | Neither is loaded. The app runs no code from other sites |
| Offline worker (`sw.js`), "Add to home screen", the "newer version" check | None of them: the files are on the phone already |
| The leaderboard is asked from jurtu.com | It is asked at `https://pocketarcade.net` from the app's own address, `capacitor://localhost` |
| A shared link points at the page you are on | It always points at `https://jurtu.com/...` |
| A link to a folder (`quiz/`) | Points at `quiz/index.html`: the app opens files, not folders |
| The admin page, sitemap, `robots.txt`, `llms.txt`, `ads.txt` | Not in the app |
| What a page tells search engines (description, keywords, the questions as data) | Taken out: it talks about browsers and the home screen |
| Text about playing "in your browser" with "no download" | App wording on the front page, About, Game guides, Contact and Terms |
| A name is removed by asking on the contact page | **Delete my account** at the bottom of My profile deletes it at once (see "Apple's rules") |
| No link for reporting a name on the Leaderboard page | "Report a name" under the list |
| The privacy policy tells about Plausible, GitHub Pages and Google ads | Those parts are left out, and it tells how to delete an account |

To leave a file out of the app, or put it back: `LEFT_OUT` in `scripts/build_web.py`.
To hold a whole game back, or bring it back: `NOT_IN_APP` in the same file (one line a game).
To give a game another name in the app: `APP_NAMES` there. If the game's picture
(`images/games/<id>.jpg`) has the name drawn on it, put the app's copy of the picture in
`web/images/games/` under the same file name.
To change a page only in the app: `{% if site.app %}` or `{% unless site.app %}` in the page.
To change what a script does only in the app: `if (window.JURTU_APP)`.

## The servers

The leaderboard server (`leaderboard/worker.js`) and the room server (`race-server/worker.js`) only
answer sites on their `SITES` list. The app's address, `capacitor://localhost`, is on that list in
this branch. **Until this branch is merged into `main` the live servers do not know the app**, so in
the app the leaderboards, names, likes, the news strip and the quiz rooms stay empty or say they
could not connect. The games themselves play.

## What is not done yet

- Never built in Xcode or run in the simulator. The project was made on a computer without Xcode.
- Ads in the app (AdMob), reminders, the share sheet, haptics, a tab bar, live updates and
  links from the website into the app.
- The app's id is `com.jurtu.app` (in `capacitor.config.json` and the Xcode project). It can be
  changed freely until the app is first listed on the App Store, and never after that.
- The icon and launch picture are drawn from the site's icon (`icons/favicon.svg`).

## Apple's rules

The app has to pass Apple's App Store Review Guidelines
(https://developer.apple.com/app-store/review/guidelines/). Checked on 20 December 2026. What the code
does for them, by rule number:

- **5.1.1(v) Account deletion.** A leaderboard name with a PIN is an account, and an account made in
  an app must be deletable in the app. My profile has **Delete my account** (`index.html`,
  `js/progress.js`, `js/arcade.js`). It asks the server to delete the name with everything saved for
  it: `POST /api/name` with `forget: true`, see "Deleting a name" in `leaderboard/worker.js`. Then it
  erases what the app saved on the phone. The server part only works once this branch is on `main`.
- **1.2 Names other players can see.** Apple asks for four things. A filter: `rude()` in both
  Workers. A way to report: "Report a name" on the Leaderboard page, which opens the contact page.
  A way to block: remove and ban on the admin page. Contact details: the contact page.
- **5.1.1(i) Privacy policy.** `privacy.html` is in the app, with app wording where the website's
  does not fit (`{% if site.app %}`). A paragraph that has both wordings must be changed in both.
  **When ads are added, its "Advertising and cookies" part for the app must be rewritten first.**
- **4.2 More than a website.** Apple turns down apps that are only a website in a box. The pages in
  the app do not talk about browsers, downloads or the home screen, and the games are inside the app,
  so it plays without internet. The reminders, share sheet, haptics and tab bar under "What is not
  done yet" are what make it an app in Apple's eyes, so they are needed before it is sent in.
- **4.1 and 5.2.1 Other people's names and looks.** Oliver's decision on 20 December 2026: Pong and
  Breakout are Atari trademarks, so the app calls them Paddle Duel and Brick Breaker, and their
  pages lose the "short history" of the Atari games. Maze Muncher is held back until its maze is
  redrawn, because the maze is too close to Pac-Man's. Invaders stays: its name is generic.
- **2.5.2 New code after release.** The app may load new versions of its own games and pages, as long
  as that does not turn it into a different app (Apple Developer Program License Agreement 3.3.1(B)).
  A brand new kind of feature goes through a normal App Store update.
- **5.6.1 Asking for ratings.** Only with Apple's own rating box, never a box of our own. The site
  has none.
- **Export rules.** `Info.plist` says the app uses no encryption of its own
  (`ITSAppUsesNonExemptEncryption`), only ordinary https.

Still to do before sending the app to Apple, and not code: see the plan document.

## Checking the app's files without Xcode

    python3 app/scripts/build_web.py

writes the app's files to `app/www` and checks them: every link and file a page asks for must be
there, no page may load a script from another site, and the games in `NOT_IN_APP` and the old
names in `APP_NAMES` must be gone. A problem stops the
build with a line that says what and where (in Xcode the same line shows as a build error).

## Changing the Capacitor version (rarely)

This is the only part that needs Node (24 or newer):

    cd app
    npm install @capacitor/core@latest @capacitor/ios@latest @capacitor/cli@latest
    python3 scripts/vendor_ios.py

`vendor_ios.py` copies the new iPhone code into `ios/App/CapApp-SPM/vendor/` and writes the app's
settings (`capacitor.config.json`) into the Xcode project. Run it too after changing
`capacitor.config.json`. Do not run `npx cap sync` and stop there: it points the Xcode project back
at `node_modules`. Run `vendor_ios.py` after it.
