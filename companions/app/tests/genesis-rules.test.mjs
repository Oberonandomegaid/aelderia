// Genesis Eggs rules maths, checked against the book's own examples.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../rooms/genesis-egg.rules.js';

const inf = (...kinds) => kinds.map((k) => ({ source: k === 'H' ? 'hitdie' : 'slot' }));

test('Hit Die comes from the infusion mix', () => {
  assert.equal(R.hitDieFor(R.countHealth(inf('H', 'H', 'H', 'H'))), 12);
  assert.equal(R.hitDieFor(R.countHealth(inf('H', 'H', 'H', 'M'))), 10);
  assert.equal(R.hitDieFor(R.countHealth(inf('H', 'H', 'M', 'M'))), 8);
  assert.equal(R.hitDieFor(R.countHealth(inf('H', 'M', 'M', 'M'))), 6);
  assert.equal(R.hitDieFor(R.countHealth(inf('M', 'M', 'M', 'M'))), 4);
  assert.equal(R.countHealth([{ source: 'charge' }, { source: 'scroll' }]), 0, 'charges and scrolls are Magic');
});

test('HP matches Bramblegut (d10)', () => {
  assert.equal(R.hitPoints(10, [2, 2, 2]), 28, 'Hatchling, level 3, CON 14');
  assert.equal(R.hitPoints(10, [2, 2, 2, 2, 2, 2, 2]), 60, 'Juvenile, level 7, CON 15');
  // Adult, level 12: CON rose to 18 only at level 12, so earlier levels keep +2.
  assert.equal(R.hitPoints(10, [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 4]), 102);
});

test('proficiency, exhaustion and ability increases', () => {
  assert.deepEqual([1, 4, 5, 9, 13, 17, 20].map(R.profBonus), [2, 2, 3, 4, 5, 6, 6]);
  assert.equal(R.exhaustionEffect(4), '−8 to every d20 roll, −20 ft speed.');
  assert.match(R.exhaustionEffect(6), /dies/);
  assert.deepEqual(R.asiStatus(10, 'Hatchling'), { eligible: 2, usable: 1, banked: 1, cap: 1 });
  assert.deepEqual(R.asiStatus(10, 'Juvenile'), { eligible: 2, usable: 2, banked: 0, cap: 2 });
  assert.deepEqual(R.asiStatus(20, 'Ascended'), { eligible: 5, usable: 3, banked: 2, cap: 3 });
});

test('magic allowance by mix and stage', () => {
  assert.equal(R.magicText(R.magicAllowance(4, 'Adult')), 'No magic');
  assert.equal(R.magicText(R.magicAllowance(3, 'Adult')), '1 cantrip');
  assert.equal(R.magicText(R.magicAllowance(2, 'Juvenile')), '1 cantrip + one L1');
  assert.equal(R.magicText(R.magicAllowance(1, 'Adult')), '3 cantrips + two L1 + one L2 + one L3');
  assert.equal(R.magicText(R.magicAllowance(0, 'Adult')), '3 cantrips + two L1 + two L2 + one L3 or L4');
  assert.match(R.magicText(R.magicAllowance(0, 'Ascended')), /level-5 signature/);
});

test('training points', () => {
  assert.equal(R.trainingPoints(1, 5, 3), 0, 'natural 1 earns nothing');
  assert.equal(R.trainingPoints(20, 2, 0), 27, 'natural 20 adds 5');
  assert.equal(R.trainingPoints(12, 3, 2), 17);
  assert.deepEqual(Object.values(R.COMMAND_TYPES).map((t) => t.target), [20, 35, 50]);
});

test('care score bands', () => {
  assert.equal(R.careBand(10).bond, 'Deep, enduring loyalty');
  assert.equal(R.careBand(7).bond, 'Strong affection');
  assert.equal(R.careBand(4).bond, 'Uncertain bond');
  assert.equal(R.careBand(1).bond, 'Serious distrust');
});
