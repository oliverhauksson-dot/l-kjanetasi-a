This game lives in `games/jurtu-gt3/`. Run game commands from that folder. The website lives at the repository root. See `../../leaderboard/README.md` for existing integration details. Keep this branch separate from production.

# Jurtu GT3

Offline WebGL racing with three cars, two circuits, time trials, eight-car races, career championships and optional private rooms.

## Build

Run from the game folder with Python 3. No package installation or Blender export is needed.

```sh
python3 drive/build.py
```

Open `Jurtu-GT3.html` or `Jurtu-GT3-Chromebook.html` in Chrome. Both files are generated locally and excluded from Git. For a local HTTP session with Node.js, run `node drive/server.cjs` and open the printed URL.

## Test

```sh
cd drive
node test.cjs
node career-test.cjs
node endurance-test.cjs
node racing-test.cjs
```

The Chrome screenshot harness and M1 benchmark assume macOS with Google Chrome installed. After building, run `python3 weekend-check.py choosePaint career harbourLap pits` from drive. Run `python3 rain-bench.py beta auto` on the target Mac.

- [Controls and multiplayer](Race%20Weekend.md)
- [Career guide](Career%20Guide.md)
- [Beta development brief](CLAUDE.md)
- [Asset credits](drive/materials/CREDITS.txt) and [Three.js license](drive/LICENSE-three)

The current Blender models and exported assets are included. Some optional asset regeneration scripts require external Blender inputs. The site and other games are outside this folder.
