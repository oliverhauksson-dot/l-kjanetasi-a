# The jurtu.com iPhone app

This folder holds the iPhone app. The app is not a second copy of the games: it is the website's
own files (the pages, `js/`, `css/`, the pictures) inside a thin app shell called Capacitor.
A game changed on the website is changed in the app the next time the app is built.

GitHub Pages does not publish this folder (`_config.yml` lists it under `exclude`).

**Status: first version, not on the App Store yet.** It has been checked in a test browser, not yet
on an iPhone or in Apple's simulator. See "What is not done yet" below.

## Run it in Xcode

You need a Mac with Xcode 16 or newer. Nothing else: no Node, no npm, no Terminal.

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
| 25 games | 24: Apex GP is left out (its card, page, game file, badges and news) |
| Google ads and Plausible stats scripts | Neither is loaded. The app runs no code from other sites |
| Offline worker (`sw.js`), "Add to home screen", the "newer version" check | None of them: the files are on the phone already |
| The leaderboard is asked from jurtu.com | It is asked at `https://pocketarcade.net` from the app's own address, `capacitor://localhost` |
| A shared link points at the page you are on | It always points at `https://jurtu.com/...` |
| A link to a folder (`quiz/`) | Points at `quiz/index.html`: the app opens files, not folders |
| The admin page, sitemap, `robots.txt`, `llms.txt`, `ads.txt` | Not in the app |

To leave something else out of the app, or put it back: `LEFT_OUT` in `scripts/build_web.py`.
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
- Ads in the app (AdMob), reminders, the share sheet, haptics, a tab bar, live updates,
  links from the website into the app, and a way to delete your leaderboard name from inside the app.
- The app's id is `com.jurtu.app` (in `capacitor.config.json` and the Xcode project). It can be
  changed freely until the app is first listed on the App Store, and never after that.
- The icon and launch picture are drawn from the site's icon (`icons/favicon.svg`).

## Checking the app's files without Xcode

    python3 app/scripts/build_web.py

writes the app's files to `app/www` and checks them: every link and file a page asks for must be
there, no page may load a script from another site, and Apex GP must be gone. A problem stops the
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
