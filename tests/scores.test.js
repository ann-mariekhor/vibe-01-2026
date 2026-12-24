const test = require('node:test');
const assert = require('node:assert/strict');
const { createLocalStore, KEY, LIMIT } = require('../js/scores.js');

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = v; },
  };
}

test('keeps the ten best scores, highest first', async () => {
  const store = createLocalStore(fakeStorage());
  for (let i = 1; i <= 13; i++) await store.add({ name: `P${i}`, score: i * 10 });
  const top = await store.top();
  assert.equal(top.length, LIMIT);
  assert.equal(top[0].score, 130);
  assert.equal(top.at(-1).score, 40);
});

test('scores survive a reload', async () => {
  const storage = fakeStorage();
  await createLocalStore(storage).add({ name: 'Ada', score: 50 });
  assert.equal((await createLocalStore(storage).top())[0].name, 'Ada');
});

test('on a tie the earlier score stays ahead', async () => {
  const store = createLocalStore(fakeStorage({
    [KEY]: JSON.stringify([{ name: 'Late', score: 50, at: 2 }, { name: 'Early', score: 50, at: 1 }]),
  }));
  assert.deepEqual((await store.top()).map((e) => e.name), ['Early', 'Late']);
});

test('zero never qualifies, and a full board needs a higher score', async () => {
  const store = createLocalStore(fakeStorage());
  assert.equal(await store.qualifies(0), false);
  assert.equal(await store.qualifies(10), true);
  for (let i = 0; i < LIMIT; i++) await store.add({ name: 'A', score: 50 });
  assert.equal(await store.qualifies(50), false);
  assert.equal(await store.qualifies(60), true);
});

test('names are trimmed and shortened', async () => {
  const store = createLocalStore(fakeStorage());
  const entry = await store.add({ name: '  Grandma   of   many ', score: 10 });
  assert.equal(entry.name, 'Grandma of m');
});

test('damaged data is ignored', async () => {
  assert.deepEqual(await createLocalStore(fakeStorage({ [KEY]: '{oops' })).top(), []);
  assert.deepEqual(await createLocalStore(fakeStorage({ [KEY]: '[null,{"name":1}]' })).top(), []);
});

test('works for the visit when storage is blocked', async () => {
  const store = createLocalStore(null);
  await store.add({ name: 'Ada', score: 20 });
  assert.equal((await store.top()).length, 1);
  assert.equal(await store.isPersistent(), false);
});
