# Gatecrash Rally: rules for working here

Read `GAME.md` first: it is the design and the scope. If it is not in there, ask before adding it.

## Layout
- Plain JavaScript ES modules, no bundler, no framework: `game/` is the web build.
- No DOM and no WebGL, run in Node: `data.js` (all numbers and content), `track.js` (roads), `sim.js` (the race), `driver.js` (rivals and the test bot), `world.js` (scenery as arrays), `rng.js`.
- Browser: `render.js` (WebGL2 painter), `hud.js` (dashboard, drawn in the same canvas), `ui.js` (menus as HTML), `audio.js`, `music.js`, `input.js`, `save.js`, `main.js` (wiring, camera, clock).
- Everything on a road is placed by (path, s, d): metres along it and metres to the right. `h` is the heading, forward is (sin h, cos h), and right is (-cos h, sin h).
- `window.__pw` exposes the game for the tests. Keep it working.

## Keep
- Winning comes from driving. No items, no random rescues, no catch-up for the player.
- Smoothness comes first: check `node tools/pace.mjs 144 2560 1440` and `75 1920 1080` after changes to drawing. No late frames, about 1 ms of work per frame.
- Keep the dashboard and buttons clear of the top right and the bottom right corner: itch.io puts its own buttons there.
- After changes to rules or roads run `tools/balance.mjs` and compare with the targets in `GAME.md`.
- Every asset not made in this repo gets a line in `CREDITS.md` with its source and license.

## Done means
- `tools/verify.sh` passes: syntax check, the playtest (rules and bot runs), the web build (under 10 MB) and the browser test, which clicks through every screen, drives with real keys and lets the bot finish a race with no script errors.
- Look at the screenshots in `build/screens/` before calling a visual change done.
- The playtest bot (`game/js/driver.js`) still plays the real mechanic. When the mechanic changes, update the bot and keep (or add) checks. Never delete a check to get green.
- `itch/cover.png` (630x500) is up to date: run `node tools/cover.mjs` after art changes. The studio PC uploads it to itch.io by itself within 15 minutes of the change reaching `main`, so never ask the person to upload it.
- `itch/screenshots/` shows the game as it is now: run `node tools/store_shots.mjs` after changes players can see.
- `itch/embed.json` holds the itch.io embed size (default 1280x720). Keep it matching the game's layout; the studio PC applies it to the itch.io page automatically.
- `itch/page.json` is the itch.io store page: `tagline`, `genre` (action, adventure, puzzle, platformer, shooter, simulation, strategy, survival, rpg, other, ...), up to 10 `tags` (itch.io tag slugs people search, such as `roguelite` or `pixel-art`; not the genre or platform) and `description` (blank lines split paragraphs, `## ` starts a heading, `- ` lines make a list). Write it from `GAME.md`. The studio PC applies it automatically.
- `itch/devlog/YYYY-MM-DD-short-name.md` tells players about an update. Add one in the same change whenever the game is public on itch.io and a player would notice what is new or fixed. Leave it out for internal, docs or store page work and before the game is public. The studio PC publishes it as an itch.io devlog by itself once that build is live, so never post by hand. The file starts with a `---` line, `title: ...`, `type: general` (`major` only for real new content, never for fixes) and another `---` line, then the text (same markup as the `page.json` description, plus `**bold**`). Keep it short and in plain words for players: what changed and what they had complained about. Only claim what this update contains and you have checked, and name known problems that are still open. One file per update; a posted file is never posted again.
- Work on a `claude/*` branch and push it. A green build of the branch ships it: `automerge.yml` merges its PR, or opens one itself (or merges the branch straight into main) when none is open, and `main` auto-ships to itch.io. Open a PR when your session can; it is fine if it cannot. Never ask the person to click or merge. To keep a branch from shipping, open it as a draft PR or label its PR `hold`.

## Git
- Small commits with plain messages. PR description: what changed, how it was verified (paste the playtest output).
