// Game rules only: no drawing, no browser APIs. Change difficulty and scoring here.
(function (root) {
  'use strict';

  const RULES = {
    ROUND_SECONDS: 60,
    PRESENT_POINTS: 10,
    COAL_POINTS: -20,
    FIELD_WIDTH: 400,     // game units; the drawing scales these to the screen
    EDGE_MARGIN: 34,
    SLEIGH_Y: 0.76,       // fraction of the screen height
    PRESENT_REACH: 48,    // half-width in which the sleigh catches a present
    COAL_REACH: 36,       // smaller, so near misses with coal are forgiven
    MIN_STEP: 76,         // sideways gap between one item and the next
    MAX_STEP: 230,
  };

  const lerp = (a, b, t) => a + (b - a) * t;

  // Seconds until the next item, and seconds an item takes to cross the screen.
  // Speed is per screen height, so tall and short phones are equally hard.
  const spawnGap = (t) => lerp(0.85, 0.4, t / RULES.ROUND_SECONDS);
  const fallSeconds = (t) => lerp(2.9, 1.7, t / RULES.ROUND_SECONDS);
  const coalPerTen = (t) => (t < 15 ? 2 : t < 40 ? 3 : 4);

  function shuffle(list, rng) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function nextX(prev, rng) {
    const min = RULES.EDGE_MARGIN;
    const max = RULES.FIELD_WIDTH - RULES.EDGE_MARGIN;
    if (prev === null) return lerp(min, max, rng());
    const step = lerp(RULES.MIN_STEP, RULES.MAX_STEP, rng());
    const dir = rng() < 0.5 ? -1 : 1;
    const x = prev + dir * step;
    if (x >= min && x <= max) return x;
    const other = prev - dir * step;
    if (other >= min && other <= max) return other;
    return prev < RULES.FIELD_WIDTH / 2 ? max : min;
  }

  // The full list of falling items for one round. Positions and order are random, but the
  // number of presents and coal is the same every round, so scores can be compared fairly.
  function buildSchedule(rng = Math.random) {
    // Everything dropped must reach the sleigh before time runs out.
    const lands = (t) => t + fallSeconds(t) * RULES.SLEIGH_Y <= RULES.ROUND_SECONDS - 0.3;
    const times = [];
    for (let t = 0.2; lands(t); t += spawnGap(t)) times.push(t);

    const items = [];
    let x = null;
    for (let i = 0; i < times.length; i += 10) {
      const group = times.slice(i, i + 10);
      const coal = Math.round((group.length * coalPerTen(group[0])) / 10);
      const kinds = shuffle(group.map((_, n) => (n < coal ? 'coal' : 'present')), rng);
      group.forEach((t, n) => {
        x = nextX(x, rng);
        items.push({ t, fall: fallSeconds(t), kind: kinds[n], x });
      });
    }
    return items;
  }

  const points = (kind) => (kind === 'coal' ? RULES.COAL_POINTS : RULES.PRESENT_POINTS);
  const applyCatch = (score, kind) => Math.max(0, score + points(kind));
  const isCaught = (kind, dx) =>
    Math.abs(dx) <= (kind === 'coal' ? RULES.COAL_REACH : RULES.PRESENT_REACH);

  const api = { ...RULES, buildSchedule, applyCatch, isCaught, points };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Rules = api;
})(this);
