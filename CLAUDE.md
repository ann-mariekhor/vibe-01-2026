# Catch the presents

A 60-second phone game for family play. Static web page: plain HTML, CSS and JavaScript, no build step, no dependencies. A learning project, so keep the code easy to read.

Read `DECISIONS.md` before changing how the game works. Add an entry when a decision is made or reversed.

## Commands

- Test: `node --test` (Node 22+, run from the repo root)
- Run: open `index.html`, or `python3 -m http.server` and visit http://localhost:8000

## Files

| File | Holds |
|---|---|
| `index.html` | All screens: menu, paused, name entry, leaderboard |
| `style.css` | Layout and look |
| `js/rules.js` | Points, difficulty, item schedule. No browser code |
| `js/scores.js` | Leaderboard storage. No browser code |
| `js/art.js` | All drawing |
| `js/sound.js` | Synthesised sounds and the mute setting |
| `js/game.js` | Game loop, input, switching screens |
| `tests/` | Tests for `rules.js` and `scores.js` |

Scripts load in the order listed in `index.html` and share globals: `Rules`, `Scores`, `Art`, `Sound`. They are not ES modules, so the game also works when the file is opened directly.

## Rules to keep

- **Works on any phone.** Test at 320 px wide, in portrait and sideways. Touch targets are at least 44 px.
- **Fair scores.** Every round has the same number of presents and coal, and fall speed depends on screen height, not pixels. If points or difficulty change, old scores are no longer comparable: raise the version in the storage key in `scores.js`.
- **Storage stays behind `scores.js`.** `game.js` only calls `top`, `qualifies`, `add`, `clear` and `isPersistent`, all async. A shared leaderboard replaces this file's store, not the game.
- **Names are untrusted text.** Show them with `textContent`, never `innerHTML`.
- **Relative paths only.** GitHub Pages serves the site from `/vibe-01-2026/`, so `/js/game.js` would break.
- **No secrets and no personal data in the repo.** It is meant to be public.
- **No outside requests.** No CDNs, web fonts or analytics.

## Publishing

GitHub Pages is intended to serve `main` from the root folder. A push to `main` then changes the live game, so run the tests and play one round first. `.nojekyll` tells Pages to serve the files as they are.
