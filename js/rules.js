// Game rules only: no drawing, no browser APIs. Change difficulty and scoring here.
(function (root) {
  'use strict';

  const RULES = {
    ROUND_SECONDS: 60,
    POINTS: { present: 10, coal: -20, snowflake: 10 },
    FIELD_WIDTH: 400,     // game units; the drawing scales these to the screen
    EDGE_MARGIN: 34,
    SLEIGH_Y: 0.76,       // fraction of the screen height
    PRESENT_REACH: 48,    // half-width in which the sleigh catches a present or the snowflake
    COAL_REACH: 36,       // smaller, so near misses with coal are forgiven
    SNOWFLAKE_AT: 59.5,   // the one snowflake is the last item, landing at this second
    MIN_STEP: 70,         // smallest sideways gap between one item and the next
  };

  // The round gets faster at 20 and 40 seconds. Items count in the stage they reach the sleigh.
  //   fall:    seconds to cross the screen. It is per screen height, so tall and short phones
  //            are equally hard
  //   maxStep: largest sideways gap between one item and the next
  //   uneven:  how irregular the timing is. 0 is a steady beat
  const STAGES = [
    { from: 0, to: 20, presents: 22, coal: 10, fall: 2.7, maxStep: 210, uneven: 0.08 },
    { from: 20, to: 40, presents: 33, coal: 15, fall: 2.1, maxStep: 240, uneven: 0.1 },
    { from: 40, to: 60, presents: 44, coal: 20, fall: 1.6, maxStep: 290, uneven: 0.16 },
  ];
  const BATCH = 16; // every 16 items hold 11 presents and 5 coal, so coal never bunches up

  function shuffle(list, rng) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  // Picks a random spot that does not make a pattern with the two items before it.
  function nextX(prev, beforePrev, maxStep, rng) {
    const spots = [];
    for (let x = RULES.EDGE_MARGIN; x <= RULES.FIELD_WIDTH - RULES.EDGE_MARGIN; x++) {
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
  function landingTimes(stage, rng) {
    const count = stage.presents + stage.coal;
    // The first item needs time to fall, and the last must leave room for the snowflake.
    const from = Math.max(stage.from, stage.fall * RULES.SLEIGH_Y + 0.1);
    const to = Math.min(stage.to, RULES.SNOWFLAKE_AT - 0.4);
    const gap = (to - from) / count;
    return Array.from({ length: count }, (_, i) =>
      from + (i + 0.5 + (rng() * 2 - 1) * stage.uneven) * gap);
  }

  function stageKinds(stage, rng) {
    const kinds = [];
    const batches = (stage.presents + stage.coal) / BATCH;
    for (let b = 0; b < batches; b++) {
      const coal = stage.coal / batches;
      kinds.push(...shuffle(Array.from({ length: BATCH }, (_, i) => (i < coal ? 'coal' : 'present')), rng));
    }
    return kinds;
  }

  // Coal flashes the screen red. More than 3 flashes in a second can be unsafe for some players.
  function flashIsSafe(landings) {
    const coal = landings.filter((item) => item.kind === 'coal');
    return coal.every((item, i) => i < 3 || item.land - coal[i - 3].land > 1.05);
  }

  // The full list of falling items for one round. Positions and order are random, but the
  // number of presents and coal is the same every round, so scores can be compared fairly.
  // 99 presents and the snowflake make a perfect score of 1000.
  function buildSchedule(rng = Math.random) {
    let landings = [];
    for (const stage of STAGES) {
      let tried;
      do {
        const kinds = stageKinds(stage, rng);
        tried = landings.concat(landingTimes(stage, rng).map((land, i) => ({ land, kind: kinds[i], stage })));
      } while (!flashIsSafe(tried)); // reshuffle until the coal is spread out enough
      landings = tried;
    }
    landings.push({ land: RULES.SNOWFLAKE_AT, kind: 'snowflake', stage: STAGES.at(-1) });

    let prev = null;
    let beforePrev = null;
    return landings.map(({ land, kind, stage }) => {
      const x = nextX(prev, beforePrev, stage.maxStep, rng);
      [beforePrev, prev] = [prev, x];
      return { t: land - stage.fall * RULES.SLEIGH_Y, fall: stage.fall, kind, x };
    });
  }

  const applyCatch = (score, kind) => Math.max(0, score + RULES.POINTS[kind]);
  const isCaught = (kind, dx) =>
    Math.abs(dx) <= (kind === 'coal' ? RULES.COAL_REACH : RULES.PRESENT_REACH);

  const api = { ...RULES, STAGES, buildSchedule, applyCatch, isCaught };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Rules = api;
})(this);
