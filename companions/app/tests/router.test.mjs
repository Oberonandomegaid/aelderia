import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOMS, parseRoute, roomHref, findRoom } from '../js/router.js';

test('four rooms, in journal order', () => {
  assert.deepEqual(ROOMS.map((r) => r.id), ['genesis-egg', 'arcane-forge', 'apothecaria', 'annals']);
  for (const r of ROOMS) assert.equal(typeof r.load, 'function', `${r.id} loads lazily`);
});

test('cover, contents and rooms parse', () => {
  assert.deepEqual(parseRoute(''), { view: 'cover' });
  assert.deepEqual(parseRoute('#/'), { view: 'cover' });
  assert.deepEqual(parseRoute('#/journal'), { view: 'journal' });
  assert.deepEqual(parseRoute('#/journal/'), { view: 'journal' });
  for (const r of ROOMS) assert.deepEqual(parseRoute(roomHref(r.id)), { view: 'room', roomId: r.id });
});

test('unknown pages are caught', () => {
  assert.deepEqual(parseRoute('#/room/dragon-shop'), { view: 'missing' });
  assert.deepEqual(parseRoute('#/nonsense'), { view: 'missing' });
  assert.equal(findRoom('nope'), null);
});

test('no gold, prices or currency anywhere in room names', () => {
  const text = JSON.stringify(ROOMS.map(({ load, ...r }) => r)).toLowerCase();
  for (const w of ['gold', 'price', 'coin', 'wallet']) assert.ok(!text.includes(w), w);
});
