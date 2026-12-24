// Game rules only: no drawing, no browser APIs. Change difficulty and scoring here.
(function (root) {
  'use strict';

  const RULES = {
    ROUND_SECONDS: 60,
    POINTS: { present: 10, coal: -20, snowflake: 50, golden: 50 },
    FIELD_WIDTH: 400,     // game units; the drawing scales these to the screen
    EDGE_MARGIN: 34,
    SLEIGH_Y: 0.76,       // fraction of the screen height
    PRESENT_REACH: 48,    // half-width in which the sleigh catches a present or snowflake
    COAL_REACH: 36,       // smaller, so near misses with coal are forgiven
    FINALE_AT: 59.5,      // a snowflake is the last item, landing at this second
    SWAY: 26,             // how far snowflakes drift to each side
    MIN_STEP: 70,         // smallest sideways gap between one item and the next
  };

  // The round gets faster at 20 and 40 seconds. Items count in the stage they reach the sleigh.
  //   fall:    seconds to cross the screen. It is per screen height, so tall and short phones
  //            are equally hard
  //   float:   the same for snowflakes, which drift down more slowly
  //   batches: presents and coal are dealt in this many equal batches, so coal never bunches up
  //   maxStep: largest sideways gap between one item and the next
  //   uneven:  how irregular the timing is. 0 is a steady beat
  const STAGES = [
    { from: 0, to: 20, presents: 25, coal: 10, snowflakes: 0, batches: 5, fall: 2.7, float: 4.2, maxStep: 210, uneven: 0.08 },
    { from: 20, to: 40, presents: 35, coal: 15, snowflakes: 4, batches: 5, fall: 2.1, float: 3.7, maxStep: 240, uneven: 0.1 },
    { from: 40, to: 60, presents: 40, coal: 20, snowflakes: 6, batches: 10, fall: 1.6, float: 3.2, maxStep: 290, uneven: 0.16 },
  ];

  // The tiebreaker: half as long, at top speed from the start, with golden presents and far more
  // coal. A perfect score is also 1500: 30 presents, 20 golden presents and 4 snowflakes.
  const GOLDEN_STAGES = [
    { from: 0, to: 30, presents: 30, golden: 20, coal: 40, snowflakes: 4, batches: 10, fall: 1.6, float: 3.2, maxStep: 290, uneven: 0.16 },
  ];

  // Golden presents drift down, then dive. Each one gets its own mix, between these limits, so
  // nobody can tell when it will land. Speeds are in screen heights a second. Everything else in
  // a Golden Round falls at 0.625.
  const RUSH = {
    slow: [0.3, 0.6],  // speed at the start
    dive: [0.1, 0.5],  // how far down the screen it starts to speed up
    fast: [0.9, 1.5],  // speed when it reaches the sleigh
  };

  // finaleAt: a snowflake is the last item, landing at this second.
  const ROUNDS = {
    normal: { seconds: RULES.ROUND_SECONDS, finaleAt: RULES.FINALE_AT, stages: STAGES },
    golden: { seconds: 30, finaleAt: 29.5, stages: GOLDEN_STAGES },
  };

  // Random numbers that repeat for the same seed, so two phones can build the same round.
  function seeded(seed) {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  }

  function shuffle(list, rng) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  // Picks a random spot that does not make a pattern with the two items before it.
  function nextX(prev, beforePrev, maxStep, margin, rng) {
    const spots = [];
    for (let x = margin; x <= RULES.FIELD_WIDTH - margin; x++) {
      if (prev !== null) {
        const step = Math.abs(x - prev);
        if (step < RULES.MIN_STEP || step > maxStep) continue;
      }
      if (beforePrev !== null) {
        const straightOn = prev + (prev - beforePrev);
        if (Math.abs(x - straightOn) < 60) continue;  // no straight or diagonal lines
        if (Math.abs(x - beforePrev) < 40) continue;  // no bouncing between two spots
      }
      spots.push(x);
    }
    return spots[Math.floor(rng() * spots.length)];
  }

  // When each item of a stage reaches the sleigh.
  function landingTimes(stage, finaleAt, count, rng) {
    // The first item needs time to fall, and the last must leave room for the final snowflake.
    const from = Math.max(stage.from, stage.fall * RULES.SLEIGH_Y + 0.1);
    const to = Math.min(stage.to, finaleAt - 0.4);
    const gap = (to - from) / count;
    return Array.from({ length: count }, (_, i) =>
      from + (i + 0.5 + (rng() * 2 - 1) * stage.uneven) * gap);
  }

  function stageKinds(stage, snowflakes, rng) {
    const kinds = [];
    for (let b = 0; b < stage.batches; b++) {
      const batch = [
        ...Array(stage.presents / stage.batches).fill('present'),
        ...Array(stage.coal / stage.batches).fill('coal'),
        ...Array((stage.golden || 0) / stage.batches).fill('golden'),
      ];
      kinds.push(...shuffle(batch, rng));
    }
    // One snowflake somewhere in each equal part of the stage, so they are spread out.
    const part = kinds.length / snowflakes;
    for (let n = snowflakes - 1; n >= 0; n--) {
      kinds.splice(Math.floor((n + 0.15 + rng() * 0.7) * part), 0, 'snowflake');
    }
    return kinds;
  }

  // Coal flashes the screen red. More than 3 flashes in a second can be unsafe for some players.
  function flashIsSafe(landings) {
    const coal = landings.filter((item) => item.kind === 'coal');
    return coal.every((item, i) => i < 3 || item.land - coal[i - 3].land > 1.05);
  }

  // How one golden present falls. `seconds` is how long it takes to reach the sleigh.
  function randomRush(rng) {
    const between = ([low, high]) => low + rng() * (high - low);
    const rush = { slow: between(RUSH.slow), dive: between(RUSH.dive), fast: between(RUSH.fast) };
    const seconds = rush.dive / rush.slow + (RULES.SLEIGH_Y - rush.dive) / ((rush.slow + rush.fast) / 2);
    return { rush, seconds };
  }

  // The full list of falling items for one round, in the order they appear. Positions and order
  // are random, but the number of each kind is the same every round, so scores can be compared
  // fairly: 100 presents and 10 snowflakes make a perfect score of 1500.
  function buildSchedule(rng = Math.random, type = 'normal') {
    const { stages, finaleAt } = ROUNDS[type];
    const lastStage = stages[stages.length - 1];
    let landings = [];
    for (const stage of stages) {
      const isLast = stage === lastStage;
      let tried;
      do {
        const kinds = stageKinds(stage, stage.snowflakes - (isLast ? 1 : 0), rng);
        const times = landingTimes(stage, finaleAt, kinds.length, rng);
        tried = landings.concat(times.map((land, i) => ({ land, kind: kinds[i], stage })));
      } while (!flashIsSafe(tried)); // reshuffle until the coal is spread out enough
      landings = tried;
    }
    // The last snowflake of the round falls on its own, to end it.
    landings.push({ land: finaleAt, kind: 'snowflake', stage: lastStage });

    let prev = null;
    let beforePrev = null;
    const items = landings.map(({ land, kind, stage }) => {
      const floats = kind === 'snowflake';
      const fall = floats ? stage.float : stage.fall;
      const margin = floats ? RULES.EDGE_MARGIN + RULES.SWAY : RULES.EDGE_MARGIN;
      // Falling at their own speed, snowflakes cannot line up with other items, so they only
      // need to land away from the item before.
      const x = nextX(prev, floats ? null : beforePrev, stage.maxStep, margin, rng);
      [beforePrev, prev] = [prev, x];
      if (kind === 'golden') {
        let { rush, seconds } = randomRush(rng);
        while (seconds > land) ({ rush, seconds } = randomRush(rng)); // it cannot set off before the round starts
        return { t: land - seconds, fall: seconds / RULES.SLEIGH_Y, kind, x, rush };
      }
      return { t: land - fall * RULES.SLEIGH_Y, fall, kind, x };
    });
    // Snowflakes and golden presents do not set off in the order they land.
    return items.sort((a, b) => a.t - b.t);
  }

  // How far down the screen an item is: 0 at the top, 1 at the bottom.
  function crossedAt(item, time) {
    const gone = time - item.t;
    if (!item.rush) return gone / item.fall;
    const { slow, dive, fast } = item.rush;
    const diving = gone - dive / slow;
    if (diving <= 0) return gone * slow;
    const push = (fast * fast - slow * slow) / (2 * (RULES.SLEIGH_Y - dive)); // steady acceleration
    return dive + slow * diving + (push * diving * diving) / 2;
  }

  // Where an item is from side to side. `crossed` is how far down the screen it is, 0 to 1.
  // Snowflakes sway as they fall and arrive at the sleigh exactly on their x.
  const xAt = (item, crossed) => (item.kind === 'snowflake'
    ? item.x + RULES.SWAY * Math.sin((crossed - RULES.SLEIGH_Y) * 14)
    : item.x);

  const applyCatch = (score, kind) => Math.max(0, score + RULES.POINTS[kind]);
  const isCaught = (kind, dx) =>
    Math.abs(dx) <= (kind === 'coal' ? RULES.COAL_REACH : RULES.PRESENT_REACH);

  const api = { ...RULES, STAGES, ROUNDS, RUSH, seeded, buildSchedule, crossedAt, xAt, applyCatch, isCaught };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Rules = api;
})(this);
