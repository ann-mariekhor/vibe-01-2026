# Catch the presents

A web game for any phone. Slide your finger to move Santa's sleigh, catch presents and dodge coal for 60 seconds.

- Present: +10
- Coal: −20 (the score never goes below 0)
- Snowflake: +50. They float down slowly from 20 seconds on, and one always falls last
- A perfect score is 1500
- The top 10 scores are saved on the phone you play on

## Play

Once GitHub Pages is on: https://ann-mariekhor.github.io/vibe-01-2026/

On a computer, open `index.html` in a browser. Steer with the mouse or the arrow keys.

## Live 1v1

Two players compete on their own phones with the same falling items, while the host's laptop or TV shows both games side by side. The host assigns teams, and the leaderboard ranks players and teams. [SETUP-LIVE.md](SETUP-LIVE.md) has the setup and how to run it.

## Develop

There is nothing to install or build. Run the tests with Node 22 or later:

```bash
node --test
```

See [DECISIONS.md](DECISIONS.md) for why it works this way, and [CLAUDE.md](CLAUDE.md) for working notes.
