This game lives in `games/jurtu-gt3/`. Run game commands from that folder. The website lives at the repository root. See `../../leaderboard/README.md` for existing integration details. Keep this branch separate from production.

# Jurtu GT3 beta handoff

Work on a feature branch. Start by reading README.md, the career guide and Race Weekend.md. Build both editions and record baseline results. Keep each change independently testable. This folder contains the game only. Do not deploy or change the live Jurtu website, account system or existing leaderboard.

## First release priorities

1. Measure startup and download size. Produce a web build with cached assets, loading progress, fullscreen and automatic quality selection. Keep both self-contained offline builds working.
2. Benchmark eight cars in rain on both circuits, in chase and cockpit views. Target 60 FPS on M1 iMac. Report resolution, average FPS, 1% lows and hardware. Check Chromebook performance separately.
3. Test collisions, pit entry, AI overtakes, finish penalties, career saves and switching circuits. Add regression tests for observed bugs.
4. Polish the animated main menu. Preserve the car-first flow, independent colour selection, rev previews, lights and drag rotation.
5. Add multitouch steering, throttle, braking, reverse, camera and pause. Test simultaneous steering and acceleration. Preserve keyboard and gamepad controls.
6. Prepare an optional time trial adapter for the existing Jurtu leaderboard. Inspect the existing clean-lap event in drive/weekend.js. Obtain the real site contract before wiring submissions. Keep circuit records separate, handle offline play and validate results server-side. Never ship credentials in client code.
7. Improve Harbour building variety, street lighting and wet reflections within the frame budget.

Later ideas include matchmaking, daily challenges, unlockable cars, racing wheel support and account-based cloud saves. Keep them separate from the first release.

## Source map

- drive/build.py defines script order and asset packaging. Edit source, then rebuild.
- drive/lobby.html, garage.js, career.js and presentation.js handle menus and career flow.
- drive/play.js, dynamics.js, opponents.js, steward.js and weekend.js handle simulation.
- drive/world.js, city.js, effects.js, detail.js and quality.js handle rendering.
- drive/network.js and server.cjs handle private rooms. Public hosting requires a separate deployment review.
- Large mesh, sound and terrain JS files are generated data. Avoid reformatting them.

Preserve S for braking and reversing, silent engineer captions, time-trial-only ghosts, randomized grids and existing local saves. Keep all changes scoped to GT3.
