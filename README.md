# Gatecrash Rally

A retro battle royale racing game for the browser. 36 cars leave on one long road with six gates. Each gate lets a fixed number through (27, 19, 13, 8, 4, 1), then the shutter slams and everyone behind it is out.

Plain JavaScript modules and WebGL2: no engine, no bundler, no build step. `GAME.md` is the design, `CLAUDE.md` the rules for working here, `CREDITS.md` the sources.

## Commands
```bash
npm ci
npm run dev                        # http://127.0.0.1:8080/  (?test stops the page's own clock, for the tests)
node tests/playtest.mjs            # rule checks, bots drive whole races
node tests/smoke.mjs               # the page in Chromium, clicks and keys; pictures in build/screens
tools/verify.sh                    # everything CI runs, and the web build in build/web
node tools/balance.mjs 12          # win rates per road, level and driver skill
node tools/timetrial.mjs           # what sliding, nitro and short cuts are worth, per vehicle
node tools/shots.mjs coast out 40  # pictures of a bot race at given seconds
node tools/pace.mjs 144 2560 1440  # how even the frames are in Firefox at that screen rate (needs geckodriver)
node tools/cover.mjs               # itch/cover.png, painted by the game
node tools/import_models.mjs       # pack the Kenney models into game/assets/models.bin
```

## Shipping
Push a `claude/*` branch. A green build merges itself and `main` ships to the itch.io draft.
