const test = require('node:test');
const assert = require('node:assert/strict');
const Rules = require('../js/rules.js');

function seeded(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const rounds = Array.from({ length: 300 }, (_, i) => Rules.buildSchedule(seeded(i + 1)));

const landsAt = (item) => item.t + item.fall * Rules.SLEIGH_Y;

test('one snowflake ends every round, in the last 5 seconds', () => {
  for (const r of rounds) {
    assert.equal(r.filter((i) => i.kind === 'snowflake').length, 1);
    assert.equal(r.at(-1).kind, 'snowflake');
    assert.ok(landsAt(r.at(-1)) > Rules.ROUND_SECONDS - 5);
    assert.ok(landsAt(r.at(-1)) - landsAt(r.at(-2)) > 0.4);
  }
});

test('a perfect score is 1000', () => {
  for (const r of rounds) {
    assert.equal(r.filter((i) => i.kind !== 'coal').reduce((s, i) => Rules.applyCatch(s, i.kind), 0), 1000);
  }
});

test('every round has 22/10, 33/15 and 44/20 presents and coal in its three stages', () => {
  for (const r of rounds) {
    const counts = [[0, 0], [0, 0], [0, 0]];
    for (const item of r.filter((i) => i.kind !== 'snowflake')) counts[Math.floor(landsAt(item) / 20)][item.kind === 'coal' ? 1 : 0]++;
    assert.deepEqual(counts, [[22, 10], [33, 15], [44, 20]]);
  }
});

test('items fall faster in each stage', () => {
  for (const item of rounds[0]) {
    assert.equal(item.fall, Rules.STAGES[Math.floor(landsAt(item) / 20)].fall);
  }
  const falls = Rules.STAGES.map((s) => s.fall);
  assert.ok(falls[0] > falls[1] && falls[1] > falls[2]);
});

test('items stay on screen and never form a line or bounce between two spots', () => {
  for (const r of rounds) {
    r.forEach((item, i) => {
      assert.ok(item.x >= Rules.EDGE_MARGIN && item.x <= Rules.FIELD_WIDTH - Rules.EDGE_MARGIN);
      if (i < 1) return;
      const step = item.x - r[i - 1].x;
      assert.ok(Math.abs(step) >= Rules.MIN_STEP);
      if (i < 2) return;
      assert.ok(Math.abs(step - (r[i - 1].x - r[i - 2].x)) >= 60, 'three in a line');
      assert.ok(Math.abs(item.x - r[i - 2].x) >= 40, 'back to the same spot');
    });
  }
});

test('items drop and land in order, inside the round', () => {
  for (const r of rounds) {
    assert.ok(r[0].t >= 0);
    assert.ok(landsAt(r.at(-1)) < Rules.ROUND_SECONDS);
    r.forEach((item, i) => {
      if (i) assert.ok(item.t > r[i - 1].t && landsAt(item) > landsAt(r[i - 1]));
    });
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
    const lands = r.filter((i) => i.kind === 'coal').map((i) => i.t + i.fall * Rules.SLEIGH_Y);
    lands.forEach((t, i) => { if (i >= 3) assert.ok(t - lands[i - 3] > 1); });
  }
});
