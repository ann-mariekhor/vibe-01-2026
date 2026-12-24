const test = require('node:test');
const assert = require('node:assert/strict');
const Rules = require('../js/rules.js');

const { seeded } = Rules;
const rounds = Array.from({ length: 1000 }, (_, i) => Rules.buildSchedule(seeded(i + 1)));

const landsAt = (item) => item.t + item.fall * Rules.SLEIGH_Y;
const byLanding = (r) => [...r].sort((a, b) => landsAt(a) - landsAt(b));
const stageOf = (item) => Math.floor(landsAt(item) / 20);

test('every round has the agreed number of presents, coal and snowflakes in each stage', () => {
  for (const r of rounds) {
    const counts = [0, 1, 2].map((stage) => ['present', 'coal', 'snowflake']
      .map((kind) => r.filter((i) => i.kind === kind && stageOf(i) === stage).length));
    assert.deepEqual(counts, [[25, 10, 0], [35, 15, 4], [40, 20, 6]]);
  }
});

test('a perfect score is 1500', () => {
  for (const r of rounds) {
    assert.equal(r.filter((i) => i.kind !== 'coal').reduce((s, i) => Rules.applyCatch(s, i.kind), 0), 1500);
  }
});

test('a snowflake ends every round, on its own', () => {
  for (const r of rounds) {
    const [before, last] = byLanding(r).slice(-2);
    assert.equal(last.kind, 'snowflake');
    assert.ok(landsAt(last) > Rules.ROUND_SECONDS - 1 && landsAt(last) < Rules.ROUND_SECONDS);
    assert.ok(landsAt(last) - landsAt(before) > 0.4);
  }
});

test('each stage falls faster, and snowflakes always fall more slowly than the rest', () => {
  for (const item of rounds[0]) {
    const stage = Rules.STAGES[stageOf(item)];
    assert.equal(item.fall, item.kind === 'snowflake' ? stage.float : stage.fall);
    assert.ok(stage.float > stage.fall * 1.5);
  }
  const falls = Rules.STAGES.map((s) => s.fall);
  assert.ok(falls[0] > falls[1] && falls[1] > falls[2]);
});

test('snowflakes sway but stay on screen, and reach the sleigh on their x', () => {
  for (const item of rounds.flat().filter((i) => i.kind === 'snowflake')) {
    for (let c = 0; c <= 1; c += 0.02) {
      const x = Rules.xAt(item, c);
      assert.ok(x >= Rules.EDGE_MARGIN && x <= Rules.FIELD_WIDTH - Rules.EDGE_MARGIN);
    }
    assert.equal(Rules.xAt(item, Rules.SLEIGH_Y), item.x);
  }
});

test('items stay on screen and never form a line or bounce between two spots', () => {
  for (const round of rounds) {
    const r = byLanding(round);
    r.forEach((item, i) => {
      assert.ok(item.x >= Rules.EDGE_MARGIN && item.x <= Rules.FIELD_WIDTH - Rules.EDGE_MARGIN);
      if (i < 1) return;
      const step = item.x - r[i - 1].x;
      assert.ok(Math.abs(step) >= Rules.MIN_STEP);
      if (i < 2 || item.kind === 'snowflake') return;
      assert.ok(Math.abs(step - (r[i - 1].x - r[i - 2].x)) >= 60, 'three in a line');
      assert.ok(Math.abs(item.x - r[i - 2].x) >= 40, 'back to the same spot');
    });
  }
});

test('items are listed in the order they appear, and none start before the round', () => {
  for (const r of rounds) {
    assert.ok(r[0].t >= 0);
    r.forEach((item, i) => { if (i) assert.ok(item.t >= r[i - 1].t); });
  }
});

test('scoring: presents add, coal subtracts, never below zero', () => {
  assert.equal(Rules.applyCatch(0, 'present'), 10);
  assert.equal(Rules.applyCatch(50, 'coal'), 30);
  assert.equal(Rules.applyCatch(10, 'coal'), 0);
});

test('coal has a smaller reach than presents', () => {
  assert.equal(Rules.isCaught('present', 45), true);
  assert.equal(Rules.isCaught('coal', 45), false);
  assert.equal(Rules.isCaught('coal', -20), true);
});

test('coal never lands more than 3 times in a second, so the red flash stays safe', () => {
  for (const r of rounds) {
    const lands = r.filter((i) => i.kind === 'coal').map(landsAt);
    lands.forEach((t, i) => { if (i >= 3) assert.ok(t - lands[i - 3] > 1); });
  }
});

test('the same seed always gives the same round', () => {
  assert.deepEqual(Rules.buildSchedule(seeded(42)), Rules.buildSchedule(seeded(42)));
  assert.notDeepEqual(Rules.buildSchedule(seeded(42)), Rules.buildSchedule(seeded(43)));
});

const goldenRounds = Array.from({ length: 1000 }, (_, i) => Rules.buildSchedule(seeded(i + 1), 'golden'));

test('every Golden Round has the same items, worth 1500, all inside 30 seconds', () => {
  for (const r of goldenRounds) {
    const n = (kind) => r.filter((i) => i.kind === kind).length;
    assert.deepEqual([n('present'), n('golden'), n('coal'), n('snowflake')], [30, 20, 40, 4]);
    assert.equal(r.filter((i) => i.kind !== 'coal').reduce((s, i) => Rules.applyCatch(s, i.kind), 0), 1500);
    assert.ok(r[0].t >= 0 && r.every((i) => landsAt(i) < Rules.ROUNDS.golden.seconds));
    assert.equal(byLanding(r)[r.length - 1].kind, 'snowflake');
  }
});

test('Golden Rounds keep items on screen, apart from each other, and the red flash safe', () => {
  for (const r of goldenRounds.map(byLanding)) {
    r.forEach((item, i) => {
      assert.ok(item.x >= Rules.EDGE_MARGIN && item.x <= Rules.FIELD_WIDTH - Rules.EDGE_MARGIN);
      if (i) assert.ok(Math.abs(item.x - r[i - 1].x) >= Rules.MIN_STEP);
    });
    const coal = r.filter((i) => i.kind === 'coal').map(landsAt);
    coal.forEach((t, i) => { if (i >= 3) assert.ok(t - coal[i - 3] > 1); });
  }
});
