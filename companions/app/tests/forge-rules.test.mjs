// Arcane Forge maths checked against the book's own numbers and examples.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../rooms/arcane-forge.rules.js';

test('harvest DC by CR, and Pristine', () => {
  assert.deepEqual(R.harvestBand(2), { tier: 'Common', dc: 10 });
  assert.deepEqual(R.harvestBand(6), { tier: 'Uncommon', dc: 15 });
  assert.deepEqual(R.harvestBand(9), { tier: 'Rare', dc: 20 });
  assert.deepEqual(R.harvestBand(13), { tier: 'Very Rare', dc: 23 });
  assert.deepEqual(R.harvestBand(17), { tier: 'Legendary', dc: 25 });
  assert.deepEqual(R.harvestResult({ natural: 20, total: 21, dc: 20 }), { success: true, pristine: true });
  assert.deepEqual(R.harvestResult({ natural: 15, total: 30, dc: 20 }), { success: true, pristine: true });
  assert.deepEqual(R.harvestResult({ natural: 20, total: 19, dc: 20 }), { success: false, pristine: false });
  assert.equal(R.tierUp('Rare'), 'Very Rare');
  assert.equal(R.tierUp('Very Rare'), 'Legendary');
  assert.equal(R.tierUp('Legendary'), 'Legendary');
});

test("Frank's dragon-scale gilet: 13 Medium scales cover a 12 CU gilet; reinforcing needs 6", () => {
  assert.equal(13 * R.unitCU('scale-m'), 13);
  assert.equal(R.cuNeeded('gilet'), 12);
  assert.equal(R.cuNeeded('gilet', { mode: 'reinforce' }), 6);
  assert.equal(R.cuNeeded('gilet', { small: true }), 8);
  assert.equal(R.cuNeeded('greatsword'), 5);
  assert.equal(R.cuNeeded('helmet', { mode: 'reinforce' }), 2); // half of 3, rounded up
  assert.equal(R.cuNeeded('other'), null);
  assert.equal(R.cuNeeded('other', { custom: 7 }), 7);
});

test('stage DCs and targets, above rank and the masterpiece', () => {
  assert.deepEqual(['Common', 'Uncommon', 'Rare', 'Very Rare', 'Legendary'].map((r) => R.stageDC(r).target), [48, 56, 68, 72, 80]);
  // "An Apprentice attempting a Rare sword with its blueprint rolls four stages against DC 22 each, total 88."
  const p = R.procedure({ rank: 'Apprentice', rarity: 'Rare', hasBlueprint: true });
  assert.equal(p.kind, 'four');
  assert.equal(p.aboveRank, true);
  assert.deepEqual(R.stageDC('Rare', { aboveRank: p.aboveRank }), { dc: 22, target: 88 });
  assert.equal(R.procedure({ rank: 'Apprentice', rarity: 'Rare', hasBlueprint: false }).disadvantage, true);
  assert.deepEqual(R.stageDC('Legendary', { masterpiece: true, aboveRank: true }), { dc: 25, target: 100 });
});

test('which procedure: four stages, one roll, automatic, or not allowed', () => {
  assert.equal(R.procedure({ rank: 'Journeyman', rarity: 'Rare', hasBlueprint: true }).kind, 'four');
  assert.equal(R.procedure({ rank: 'Journeyman', rarity: 'Uncommon', hasBlueprint: true }).kind, 'four'); // one below
  assert.equal(R.procedure({ rank: 'Journeyman', rarity: 'Common', hasBlueprint: true }).kind, 'single'); // two below
  assert.equal(R.procedure({ rank: 'Journeyman', rarity: 'Rare', hasBlueprint: true, familiar: true }).kind, 'single');
  assert.equal(R.procedure({ rank: 'Journeyman', rarity: 'Common', hasBlueprint: true, familiar: true }).kind, 'auto');
  assert.equal(R.procedure({ rank: 'Journeyman', rarity: 'Rare', hasBlueprint: true, familiar: true, exam: true }).kind, 'four');
  assert.equal(R.procedure({ rank: 'Initiate', rarity: 'Rare', hasBlueprint: true }).kind, 'not-allowed');
  // A Master has Very Rare and Legendary as normal capability.
  const m = R.procedure({ rank: 'Master', rarity: 'Legendary', hasBlueprint: true });
  assert.equal(m.kind, 'four');
  assert.equal(m.aboveRank, false);
});

test('four stages: sum against target, bands, natural 1 and 20', () => {
  const st = (...k) => k.map((d) => ({ dice: [d], mod: 5 }));
  // Rare, target 68. 4 x (d + 5).
  let r = R.resolveFour({ stages: st(12, 12, 12, 12), target: 68 }); // 68
  assert.equal(r.outcome, 'success');
  assert.equal(r.band, 'sound');
  r = R.resolveFour({ stages: st(15, 15, 14, 14), target: 68 }); // 78
  assert.equal(r.band, 'refined');
  r = R.resolveFour({ stages: st(19, 19, 18, 12), target: 68 }); // 88
  assert.equal(r.band, 'exceptional');
  // A brilliant recovery: one stage under its DC, total still made.
  r = R.resolveFour({ stages: st(2, 19, 19, 19), target: 68 });
  assert.equal(r.outcome, 'success');
  // Uncancelled natural 1 is catastrophe even when the total is met.
  r = R.resolveFour({ stages: st(1, 19, 19, 19), target: 40 });
  assert.equal(r.outcome, 'catastrophe');
  // A natural 20 cancels it.
  r = R.resolveFour({ stages: st(1, 20, 19, 19), target: 75 }); // 79
  assert.equal(r.outcome, 'success');
  assert.equal(r.unusedTwenty, false);
  assert.equal(r.band, 'sound'); // cancelled 20 doesn't unlock the choice
  // An unused 20 on success: reveal all three, player chooses.
  r = R.resolveFour({ stages: st(20, 12, 12, 12), target: 68 });
  assert.equal(r.band, 'choose');
  // An unused 20 doesn't turn failure into success.
  r = R.resolveFour({ stages: st(20, 2, 2, 2), target: 68 });
  assert.equal(r.band, null);
});

test('failure margins', () => {
  assert.equal(R.outcome(-1).outcome, 'partial');
  assert.equal(R.outcome(-3).outcome, 'rework');
  assert.equal(R.outcome(-5).outcome, 'flawed');
  assert.equal(R.outcome(-9).outcome, 'setback');
  assert.equal(R.outcome(-10).outcome, 'catastrophe');
});

test('disadvantage keeps the lower die; Steady Hand rerolls a 1 first', () => {
  const stages = [{ dice: [1, 15], mod: 3 }, { dice: [18, 12], mod: 3 }, { dice: [20, 9], mod: 3 }, { dice: [14, 16], mod: 3 }];
  let r = R.resolveFour({ stages, disadvantage: true, target: 48 });
  assert.deepEqual(r.rows.map((x) => x.kept), [1, 12, 9, 14]);
  assert.equal(r.outcome, 'catastrophe'); // the 20 wasn't kept
  r = R.resolveFour({ stages, disadvantage: true, target: 48, reroll: { stage: 0, die: 11 } });
  assert.equal(r.rows[0].kept, 11); // new 11 against the other original 15
  assert.equal(r.outcome, 'success'); // 11+12+9+14 + 12 = 58
  assert.equal(R.hasSteadyHand('Master'), true);
  assert.equal(R.hasSteadyHand('Journeyman'), false);
});

test('one roll: advantage, cancelled by disadvantage, kept 1 is catastrophe', () => {
  assert.equal(R.resolveSingle({ dice: [3, 15], mod: 2, rarity: 'Rare' }).outcome, 'success'); // 17 v 17
  assert.equal(R.resolveSingle({ dice: [3, 15], mod: 2, rarity: 'Rare', disadvantage: true }).outcome, 'failed'); // one die: 3
  assert.equal(R.resolveSingle({ dice: [1, 1], mod: 9, rarity: 'Common' }).outcome, 'catastrophe');
  assert.equal(R.resolveSingle({ dice: [1, 12], mod: 0, rarity: 'Common' }).outcome, 'success');
});

test('XP awards', () => {
  assert.equal(R.xpAward({ rank: 'Journeyman', rarity: 'Rare', success: true, firstNewDesign: true }).dice, '2d20');
  assert.equal(R.xpAward({ rank: 'Journeyman', rarity: 'Very Rare', success: true, firstNewDesign: true }).dice, '2d20');
  assert.equal(R.xpAward({ rank: 'Journeyman', rarity: 'Rare', success: true, firstNewDesign: false }).dice, '1d20');
  assert.equal(R.xpAward({ rank: 'Journeyman', rarity: 'Rare', success: false }).dice, '1d10');
  assert.equal(R.xpAward({ rank: 'Journeyman', rarity: 'Uncommon', success: true, firstNewDesign: true }).dice, null);
  assert.equal(R.xpAward({ rank: 'Grandmaster', rarity: 'Very Rare', success: true, firstNewDesign: true }).dice, null);
  assert.deepEqual(R.trialEligible('Apprentice', 310), { next: 'Journeyman', need: 300, eligible: true });
  assert.equal(R.trialEligible('Grandmaster', 2000), null);
});

test('hours, binders, d6 survival and armoury layout', () => {
  assert.equal(R.infusionHours('Rare', 'heavy'), '3d10 hours');
  assert.equal(R.infusionHours('Very Rare', 'light', 1), '5d8 hours');
  assert.match(R.binderGuide('Legendary'), /Normally required/);
  assert.match(R.binderGuide('Rare', true), /Never required/);
  assert.equal(R.survives(4).binder, true);
  assert.equal(R.survives(6).component, true);
  const items = [1, 2, 3, 4].map((i) => ({ id: `w${i}`, show: 'weapon' })).concat([1, 2, 3, 4].map((i) => ({ id: `a${i}`, show: 'armour' })), [{ id: 'c1', show: 'accessory' }]);
  const L = R.armouryLayout(items);
  assert.deepEqual(L.rack.map((i) => i.id), ['w1', 'w2', 'w3']);
  assert.deepEqual(L.mannequin.map((i) => i.id), ['a1']);
  assert.deepEqual(L.pegs.map((i) => i.id), ['a2', 'a3']);
  assert.deepEqual(L.rest.map((i) => i.id), ['w4', 'a4']);
});

// ---------- Rework (2 Dec 2026): dice audit, Steady Hand on one roll, organic training ----------
test('dice audit: one d20 per stage with a blueprint, two (lower counts) without', () => {
  assert.equal(R.procedure({ rank: 'Initiate', rarity: 'Common', hasBlueprint: true }).disadvantage, false);
  assert.equal(R.procedure({ rank: 'Initiate', rarity: 'Common', hasBlueprint: false }).disadvantage, true);
  // The author's test rolls 12/15, 15/20, 18/15: without a blueprint the lower die is kept (book rule), and a 20 under disadvantage isn't kept.
  const r = R.resolveFour({ stages: [[12, 15], [15, 20], [18, 15], [10, 11]].map((dice) => ({ dice, mod: 2 })), disadvantage: true, target: 48 });
  assert.deepEqual(r.rows.map((x) => x.kept), [12, 15, 15, 10]);
  assert.equal(r.unusedTwenty, false);
  // Familiar recipe without a blueprint: advantage and disadvantage cancel to one die.
  const fam = R.procedure({ rank: 'Apprentice', rarity: 'Uncommon', hasBlueprint: false, familiar: true });
  assert.equal(fam.kind, 'single');
  assert.equal(R.diceNeeded(fam), 1);
});

test('a high total alone never gives the choice; an unused natural 20 does', () => {
  assert.equal(R.band(25, false, false), 'exceptional');
  assert.equal(R.band(0, false, true), 'choose');
  assert.equal(R.band(-1, false, true), null);
});

test("Master's Steady Hand on a single familiar roll", () => {
  const base = { dice: [1, 1], mod: 5, rarity: 'Rare', advantage: true };
  assert.equal(R.resolveSingle(base).outcome, 'catastrophe');
  const r = R.resolveSingle({ ...base, reroll: 15 });
  assert.equal(r.kept, 15);
  assert.equal(r.rerolled, true);
  assert.equal(r.outcome, 'success');
  // The new die stands even if it's another 1.
  assert.equal(R.resolveSingle({ ...base, reroll: 1 }).outcome, 'catastrophe');
  // No reroll when the kept die isn't a 1.
  assert.equal(R.resolveSingle({ dice: [1, 12], mod: 5, rarity: 'Rare', advantage: true, reroll: 20 }).kept, 12);
});

test('specialist organic training counts as suitable knowledge within its scope', () => {
  const t = { kind: 'organic', materials: ['Ooze', 'Silk, web or sinew'], itemFamily: '', maxRarity: 'Rare' };
  assert.equal(R.organicCovers(t, { itemFamily: 'Swords', categories: ['Metal', 'Ooze'], rarity: 'Rare' }), true);
  assert.equal(R.organicCovers(t, { itemFamily: 'Swords', categories: ['Metal'], rarity: 'Rare' }), false);
  assert.equal(R.organicCovers(t, { itemFamily: 'Swords', categories: ['Ooze'], rarity: 'Very Rare' }), false);
  assert.equal(R.organicCovers({ ...t, itemFamily: 'Shields' }, { itemFamily: 'Swords', categories: ['Ooze'], rarity: 'Common' }), false);
});

test('enhancement guide by rarity', () => {
  assert.equal(R.bonusCap('weapon', 'longsword', 'Common'), 0);
  assert.equal(R.bonusCap('weapon', 'longsword', 'Rare'), 2);
  assert.equal(R.bonusCap('armour', 'gilet', 'Rare'), 1);
  assert.equal(R.bonusCap('armour', 'shield', 'Rare'), 2);
  assert.equal(R.bonusCap('accessory', 'ring', 'Rare'), null);
});
