import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOMS, parseRoute, roomHref, findRoom } from '../js/router.js';

test('four rooms, in journal order', () => {
  assert.deepEqual(ROOMS.map((r) => r.id), ['genesis-egg', 'arcane-forge', 'apothecaria', 'annals', 'hallowed-halls', 'adventures']);
  for (const r of ROOMS) assert.equal(typeof r.load, 'function', `${r.id} loads lazily`);
});

test('cover, contents and rooms parse', () => {
  assert.deepEqual(parseRoute(''), { view: 'cover' });
  assert.deepEqual(parseRoute('#/'), { view: 'cover' });
  assert.deepEqual(parseRoute('#/journal'), { view: 'journal' });
  assert.deepEqual(parseRoute('#/journal/'), { view: 'journal' });
  for (const r of ROOMS) assert.deepEqual(parseRoute(roomHref(r.id)), { view: 'room', roomId: r.id });
});

test('account, QR links, friend creatures and a chosen creature parse', () => {
  const id = '3f1c2b9a-1d2e-4f50-9a6b-7c8d9e0f1a2b';
  assert.deepEqual(parseRoute('#/account'), { view: 'account' });
  assert.deepEqual(parseRoute('#/link/abc234'), { view: 'link', code: 'ABC234' });
  assert.deepEqual(parseRoute(`#/creature/${id}`), { view: 'creature', id });
  assert.deepEqual(parseRoute(roomHref('genesis-egg', id)), { view: 'room', roomId: 'genesis-egg', param: id });
  assert.deepEqual(parseRoute('#/link/<script>'), { view: 'missing' });
  assert.deepEqual(parseRoute('#/scan/k7m2qxpa'), { view: 'room', roomId: 'annals', param: 'scan:K7M2QXPA' });
  assert.deepEqual(parseRoute('#/scan/<b>'), { view: 'missing' });
  assert.deepEqual(parseRoute('#/shrine/saint%20ember'), { view: 'room', roomId: 'hallowed-halls', param: 'shrine:SAINTEMBER' });
  assert.deepEqual(parseRoute('#/shrine/Old-Moss'), { view: 'room', roomId: 'hallowed-halls', param: 'shrine:OLDMOSS' });
  assert.deepEqual(parseRoute('#/shrine/<b>'), { view: 'missing' });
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
