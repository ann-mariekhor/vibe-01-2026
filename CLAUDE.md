# Catch the presents

A 60-second phone game for family play, with a live 1v1 mode run from a laptop. Static web pages: plain HTML, CSS and JavaScript, no build step. The only libraries are the copies in `vendor/`. A learning project, so keep the code easy to read.

Read `DECISIONS.md` before changing how the game works. Add an entry when a decision is made or reversed.

## Commands

- Test: `node --test` (Node 22+, run from the repo root)
- Run: open `index.html`, or `python3 -m http.server` and visit http://localhost:8000

To test the live mode without the real database, run the Firebase emulator with project `demo-presents` (auth on port 9099, database on port 9000, rules from `database.rules.json`), then open `host.html?emulator` on localhost.

## Files

| File | Holds |
|---|---|
| `index.html` | The one-phone game: menu, paused, name entry, leaderboard |
| `join.html` | A player's phone in a live match |
| `host.html` | The host's laptop and TV: teams, matches side by side, leaderboard |
| `style.css`, `live.css` | The shared look, and extras for the two live pages |
| `js/check.js` | Tells a phone that is too old for the game. Loads first and uses only very old JavaScript |
| `js/rules.js` | Points, difficulty, item schedule. No browser code |
| `js/scores.js` | One-phone leaderboard storage. No browser code |
| `js/standings.js` | Live team totals, rankings, next pair, ties and shared phones. No browser code |
| `js/art.js` | All drawing |
| `js/sound.js` | Synthesised sounds and the mute setting |
| `js/engine.js` | One round: movement, catching, drawing, steering. Shared by all pages |
| `js/game.js` | Screens and clock of the one-phone game |
| `js/live.js` | Firebase connection, server clock, room codes |
| `js/scoreboard.js` | The scores view on a phone |
| `js/join.js`, `js/host.js` | The two live pages |
| `js/firebase-config.js` | Which Firebase project to use |
| `database.rules.json` | Who can read and write. Must also be published in the Firebase console |
| `vendor/` | Firebase 13.5.1 (Apache 2.0) and qrcode-generator 2.0.4 (MIT). Do not edit |
| `tests/` | Tests for the files marked "No browser code" |

Scripts load in the order listed in each page and share globals: `Rules`, `Scores`, `Art`, `Sound`, `Engine`, `Live`, `Standings`. They are not ES modules, so the one-phone game also works when the file is opened directly.

## Rules to keep

- **Works on any phone.** Test at 320 px wide, in portrait and sideways. Touch targets are at least 44 px.
- **Older phones.** The phone pages aim for iOS 13.4 and Chrome 80 or newer. Avoid later features there, such as `||=`, `.at()`, `replaceAll`, `replaceChildren` and CSS `inset`. If the minimum changes, update `js/check.js`.
- **Fair scores.** Every round has the same number of presents and coal, and fall speed depends on screen height, not pixels. If points or difficulty change, old scores are no longer comparable: raise the version in the storage key in `scores.js`.
- **Storage stays behind `scores.js`.** `game.js` only calls `top`, `qualifies`, `add`, `clear` and `isPersistent`, all async. A shared leaderboard replaces this file's store, not the game.
- **Names are untrusted text.** Show them with `textContent`, never `innerHTML`.
- **Relative paths only.** GitHub Pages serves the site from `/vibe-01-2026/`, so `/js/game.js` would break.
- **No secrets and no personal data in the repo.** It is meant to be public.
- **No outside requests** from the one-phone game. The live pages talk to Firebase only. No CDNs, web fonts or analytics.
- **Phones and host must match.** Both build the round from the same seed, so any change to `rules.js` or to what is sent needs a higher `VERSION` in `live.js`. Phones on old code are then told to reload. A higher `VERSION` also closes rooms that are already open. For a new kind of round, use a ready mark that old code does not send instead, as `Live.readyMark` does.
- **The database rules are the security.** The site is public, so never rely on the page to stop someone. After changing `database.rules.json`, test it and publish it in the console.

## Publishing

GitHub Pages is intended to serve `main` from the root folder. A push to `main` then changes the live game, so run the tests and play one round first. `.nojekyll` tells Pages to serve the files as they are.
