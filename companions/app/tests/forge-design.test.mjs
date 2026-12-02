// Arcane Forge inventory, item designs and idea starters.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../rooms/arcane-forge.design.js';

const m = (id, category, rarity, origin, qty, unit = 'pieces') => ({ id, category, rarity, origin, qty, unit });

test('picker lists only real stock: category, then rarity, then variant with amounts left', () => {
  const f = { materials: [m('a', 'Claw', 'Uncommon', 'Bear', 4), m('b', 'Claw', 'Rare', 'Fire dragon', 2), m('c', 'Claw', 'Rare', '', 3), m('d', 'Scale', 'Rare', '', 0)], projects: [] };
  const rows = D.stock(f);
  assert.deepEqual(D.stockedCategories(rows), ['Claw']);
  assert.deepEqual(D.stockedRarities(rows, 'Claw'), ['Uncommon', 'Rare']);
  assert.deepEqual(D.variants(rows, 'Claw', 'Rare').map((x) => [D.matName(x.m), x.left]), [['Fire dragon claw', 2], ['Unspecified claw', 3]]);
  // Set aside by a project: no longer offered, and not double-spent.
  f.projects.push({ id: 'p1', use: { b: 2 } });
  assert.deepEqual(D.variants(D.stock(f), 'Claw', 'Rare').map((x) => x.m.id), ['c']);
  assert.equal(D.available(f, f.materials[1]), 0);
});

test('old bag records become inventory records without losing anything', () => {
  const u = D.upgradeMaterial({ id: 'x', part: 'Medium scales', creature: 'Young red dragon', kind: 'structural', tier: 'Rare', pristine: true, qty: 6, family: 'Bone, Horn & Natural Armour' });
  assert.equal(u.category, 'Scale');
  assert.equal(u.rarity, 'Very Rare');
  assert.equal(u.unit, 'CU');
  assert.equal(u.part, 'Medium scales');
  assert.equal(D.upgradeMaterial({ id: 'y', part: 'Elemental coil', kind: 'binder', tier: 'Rare', qty: 1 }).category, 'Binder');
});

test('versions: blank means same as the base item; identical versions are detected', () => {
  const base = { ...D.blankSpec(), itemKey: 'greataxe', rarity: 'Uncommon', dmgN: 1, dmgDie: 'd4', dmgType: 'fire' };
  const same = D.resolve(base, D.blankVersion());
  assert.ok(D.sameRules(same, base));
  const plusOne = D.resolve(base, { ...D.blankVersion(), same: false, bonus: '1' });
  assert.equal(plusOne.bonus, 1);
  assert.equal(plusOne.dmgN, 1, 'unchanged fields stay');
  assert.ok(!D.sameRules(plusOne, base));
  // "Not same" but nothing filled in is still the base item, never "no item".
  assert.ok(D.sameRules(D.resolve(base, { ...D.blankVersion(), same: false }), base));
  assert.deepEqual(D.describe(plusOne).slice(0, 2), ['+1 to attack and damage rolls.', 'Extra 1d4 fire damage, on every hit.']);
});

test('a fiery look never adds fire damage', () => {
  const s = { ...D.blankSpec(), itemKey: 'longsword', rarity: 'Common', look: 'Fire' };
  assert.equal(D.describe(s).join(' ').includes('fire damage'), false);
  assert.equal(D.lookText(s), 'Fire');
});

test('idea starters: at most three, from material names and hopes; unknown words give none', () => {
  const ideas = D.ideasFor(['A two-handed axe that burns enemies', 'Fire dragon Claw']);
  assert.ok(ideas.length <= 3 && ideas.length > 0);
  assert.equal(ideas[0].theme, 'Elemental fire');
  assert.ok(ideas.every((e) => !('dmgN' in e) && !('bonus' in e)), 'ideas carry no numbers');
  assert.deepEqual(D.ideasFor(['zzqx blorp']), []);
  assert.equal(D.ideasFor(['kraken'], [{ words: ['kraken'], theme: 'Deep', idea: 'Grasp' }])[0].theme, 'Deep');
});
