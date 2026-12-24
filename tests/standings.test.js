const test = require('node:test');
const assert = require('node:assert/strict');
const { individuals, teamTotals, suggestPair, sharedPhones } = require('../js/standings.js');

const room = () => ({
  teams: { t1: { name: 'Elves', colour: 0 }, t2: { name: 'Reindeer', colour: 1 }, t3: { name: 'Stars', colour: 2 } },
  players: {
    a: { name: 'Ada', joinedAt: 1, online: true }, b: { name: 'Bo', joinedAt: 2, online: true },
    c: { name: 'Cy', joinedAt: 3, online: true }, d: { name: 'Di', joinedAt: 4, online: true },
    e: { name: 'Eve', joinedAt: 5, online: true },
  },
  assign: { a: 't1', b: 't1', c: 't2', d: 't3' },
  results: { a: { score: 300 }, b: { score: 250 }, c: { score: 400 } },
});

test('a team total is the sum of its players\' latest scores', () => {
  assert.deepEqual(teamTotals(room()).map((t) => [t.name, t.total, t.played, t.members]),
    [['Elves', 550, 2, 2], ['Reindeer', 400, 1, 1], ['Stars', 0, 0, 1]]);
});

test('individuals are ranked by score, with people who have not played last', () => {
  assert.deepEqual(individuals(room()).map((p) => p.name), ['Cy', 'Ada', 'Bo', 'Di', 'Eve']);
});

test('a score of 0 still counts as played', () => {
  const r = room();
  r.results.d = { score: 0 };
  assert.equal(teamTotals(r).find((t) => t.id === 't3').played, 1);
  assert.equal(individuals(r).at(-1).name, 'Eve');
});

test('a suggested pair is from different teams and has not played', () => {
  const r = room();
  assert.equal(suggestPair(r), null); // only Di is left with a team
  r.results = {};
  assert.deepEqual(suggestPair(r), ['a', 'c']);
  r.players.a.online = false;
  assert.deepEqual(suggestPair(r), ['b', 'c']);
});

test('suggested pairs get everyone through with 4 teams of 6', () => {
  const r = { players: {}, assign: {}, results: {} };
  for (let i = 0; i < 24; i++) {
    r.players[`p${i}`] = { name: `P${i}`, joinedAt: i, online: true };
    r.assign[`p${i}`] = `t${i % 4}`;
  }
  let matches = 0;
  for (let pair = suggestPair(r); pair; pair = suggestPair(r)) {
    assert.notEqual(r.assign[pair[0]], r.assign[pair[1]]);
    for (const uid of pair) r.results[uid] = { score: 100 };
    matches++;
  }
  assert.equal(matches, 12);
});

test('players on the same phone are grouped, and unknown phones are listed', () => {
  const { groups, unknown } = sharedPhones({ ...room(), devices: { a: 'phone1', b: 'phone2', c: 'phone1', d: 'phone3', gone: 'phone3' } });
  assert.deepEqual(groups.map((g) => g.map((p) => p.name)), [['Ada', 'Cy']]);
  assert.deepEqual(unknown.map((p) => p.name), ['Eve']);
});

test('an empty room works', () => {
  assert.deepEqual(sharedPhones({}), { groups: [], unknown: [] });
  assert.deepEqual(teamTotals({}), []);
  assert.deepEqual(individuals({}), []);
  assert.equal(suggestPair({}), null);
});
