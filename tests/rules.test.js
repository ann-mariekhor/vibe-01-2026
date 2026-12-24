const test = require('node:test');
const assert = require('node:assert/strict');
const Rules = require('../js/rules.js');

function seeded(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const rounds = Array.from({ length: 300 }, (_, i) => Rules.buildSchedule(seeded(i + 1)));

test('every round has the same number of presents and coal', () => {
  const totals = new Set(rounds.map((r) => {
    const coal = r.filter((i) => i.kind === 'coal').length;
    return `${r.length - coal}/${coal}`;
  }));
  assert.equal(totals.size, 1, [...totals].join(' '));
});

test('items stay on screen and move sideways between drops', () => {
  for (const r of rounds) {
    r.forEach((item, i) => {
      assert.ok(item.x >= Rules.EDGE_MARGIN && item.x <= Rules.FIELD_WIDTH - Rules.EDGE_MARGIN);
      if (i) assert.ok(Math.abs(item.x - r[i - 1].x) >= Rules.MIN_STEP - 1e-9);
    });
  }
});

test('every item reaches the sleigh before the round ends', () => {
  for (const item of rounds[0]) {
    assert.ok(item.t + item.fall * Rules.SLEIGH_Y < Rules.ROUND_SECONDS);
  }
});

test('items land in the order they were dropped', () => {
  const lands = rounds[0].map((i) => i.t + i.fall * Rules.SLEIGH_Y);
  lands.forEach((t, i) => { if (i) assert.ok(t > lands[i - 1]); });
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
