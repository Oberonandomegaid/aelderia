// The Apothecaria brewing rules against the book (companions/apothecaria/homebrewery-source.md, 2024):
// brewing DC and time table, opposed affinities, Harmony bands and adjustments, defaults by rarest herb,
// result bands, stations, and that the data pulled from the book is complete.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../rooms/apothecaria.rules.js';
import { PLANTS, BINDERS, USELESS, MISHAP, GUIDE } from '../rooms/apothecaria.data.js';

test('the book data: 190 herbs in 13 affinities, 36 binders, two full d100 tables', () => {
  assert.equal(PLANTS.length, 190);
  assert.deepEqual([...new Set(PLANTS.map((p) => p.affinity))].sort(), [...R.AFFINITIES].sort());
  assert.ok(PLANTS.every((p) => p.effect && p.severe && p.part && R.RARITIES.includes(p.rarity)));
  assert.equal(new Set(PLANTS.map((p) => p.name)).size, 190, 'herb names are unique');
  assert.equal(BINDERS.length, 36);
  assert.deepEqual(['drink', 'throw', 'ointment'].map((k) => BINDERS.filter((b) => b.kind === k).length), [12, 12, 12]);
  assert.ok(BINDERS.filter((b) => b.kind === 'throw').every((b) => b.radius));
  assert.ok(BINDERS.filter((b) => b.kind === 'ointment').every((b) => b.duration));
  assert.equal(USELESS.length, 100);
  assert.equal(MISHAP.length, 100);
  assert.equal(Object.keys(GUIDE).length, 13);
  // Rarity index counts from the book: 8 Common, 89 Uncommon, 67 Rare, 21 Ultra Rare, 5 Legendary.
  assert.deepEqual(R.RARITIES.map((r) => PLANTS.filter((p) => p.rarity === r).length), [8, 89, 67, 21, 5]);
  const c = R.plant('Flameleaf');
  assert.equal(c.affinity, 'Fire');
  assert.equal(c.part, 'Leaf');
});

test('brewing DC and time: the Brewing Rules table', () => {
  const t = (pot) => {
    const f = R.formula(pot);
    return [f.dc, f.hours];
  };
  assert.deepEqual(t(['Flameleaf']), [10, 16]);
  assert.deepEqual(t(['Flameleaf', 'Flameleaf']), [12, 24]);
  assert.deepEqual(t(['Flameleaf', 'Snowmoss']), [15, 24]);
  assert.deepEqual(t(['Flameleaf', 'Flameleaf', 'Flameleaf']), [14, 32]);
  assert.deepEqual(t(['Flameleaf', 'Flameleaf', 'Snowmoss']), [17, 32]);
  assert.deepEqual(t(['Volcanthistle', 'Hoarfrost Petal', 'Pebblethorn']), [20, 32]);
  assert.deepEqual(t([]), [null, null]);
});

test('Harmony is only for genuinely opposed herbs; a binder never triggers it', () => {
  // Scorched Winter Flask: Charpod (Fire) and Frostpod (Cold) clash.
  assert.deepEqual(R.clashes(['Charpod', 'Frostpod']).names.sort(), ['Charpod', 'Frostpod']);
  // Serene Mind Draught: Mindleaf (Psychic) and Snowmoss (Cold) don't.
  assert.equal(R.clashes(['Mindleaf', 'Snowmoss']).names.length, 0);
  // Two handfuls of one herb count as one herb.
  assert.equal(R.clashes(['Flameleaf', 'Flameleaf']).names.length, 0);
  // Fire-Ice Stonecoat: Fire and Cold clash; Earth opposes neither, so it doesn't roll.
  assert.deepEqual(R.clashes(['Volcanthistle', 'Hoarfrost Petal', 'Pebblethorn']).names.sort(), ['Hoarfrost Petal', 'Volcanthistle']);
  // Poison has no opposite.
  const poison = PLANTS.find((p) => p.affinity === 'Poison').name;
  for (const a of R.AFFINITIES) assert.equal(R.opposed('Poison', a), false);
  assert.equal(R.clashes([poison, 'Flameleaf']).names.length, 0);
  for (const [a, b] of [['Fire', 'Cold'], ['Fire', 'Water'], ['Water', 'Earth'], ['Earth', 'Air'], ['Earth', 'Lightning'], ['Radiant', 'Necrotic'], ['Radiant', 'Infernal'], ['Psychic', 'Eldritch'], ['Psychic', 'Infernal'], ['Arcane', 'Eldritch']]) {
    assert.ok(R.opposed(a, b) && R.opposed(b, a), `${a}-${b}`);
  }
  assert.equal(R.opposed('Fire', 'Lightning'), false);
});

test('Harmony bands, proficiency shifts, aligned binder d4, reward and all lost', () => {
  const pot = ['Emberberry', 'Rimedust Spores'];
  assert.equal(R.harmonyBand(5), 'lost');
  assert.equal(R.harmonyBand(6), 'harmonised');
  assert.equal(R.harmonyBand(14), 'harmonised');
  assert.equal(R.harmonyBand(15), 'dominant');
  // The book's worked recipe: Fire 19, Cold 16 → fire leads.
  let h = R.harmony(pot, { rolls: { Emberberry: 19, 'Rimedust Spores': 16 } });
  assert.equal(h.lead, 'Emberberry');
  assert.equal(h.reward, false);
  // Both 6-14: the GM may grant advantage.
  h = R.harmony(pot, { rolls: { Emberberry: 10, 'Rimedust Spores': 8 } });
  assert.ok(h.reward);
  // Equal Dominant: a tie for the GM, no single lead.
  h = R.harmony(pot, { rolls: { Emberberry: 20, 'Rimedust Spores': 20 } });
  assert.ok(h.tie);
  assert.equal(h.lead, null);
  // Proficiency +3 shared: total size counts, not the sum.
  h = R.harmony(pot, { rolls: { Emberberry: 4, 'Rimedust Spores': 16 }, shifts: { Emberberry: 2, 'Rimedust Spores': -2 }, prof: 3 });
  assert.equal(h.profOK, false);
  h = R.harmony(pot, { rolls: { Emberberry: 4, 'Rimedust Spores': 16 }, shifts: { Emberberry: 2, 'Rimedust Spores': -1 }, prof: 3 });
  assert.ok(h.profOK);
  assert.deepEqual(h.rows.map((r) => r.band), ['harmonised', 'dominant']);
  // Tincture of Ash (fire-aligned) may shift one die by 1d4: +2 to Emberberry 19 = 21, still Dominant.
  assert.ok(R.binderAligned('Tincture of Ash', pot));
  h = R.harmony(pot, { rolls: { Emberberry: 19, 'Rimedust Spores': 16 }, binderName: 'Tincture of Ash', d4: { herb: 'Emberberry', value: 2 } });
  assert.equal(h.rows.find((r) => r.herb === 'Emberberry').adjusted, 21);
  // Spring Water is neutral: no d4.
  assert.equal(R.binderAligned('Spring Water', pot), false);
  h = R.harmony(pot, { rolls: { Emberberry: 19, 'Rimedust Spores': 16 }, binderName: 'Spring Water', d4: { herb: 'Emberberry', value: 2 } });
  assert.equal(h.rows.find((r) => r.herb === 'Emberberry').adjusted, 19);
  // Every herb lost: useless mixture.
  h = R.harmony(pot, { rolls: { Emberberry: 2, 'Rimedust Spores': 5 } });
  assert.ok(h.allLost);
  // A non-clashing third herb still works, so not all lost.
  h = R.harmony([...pot, 'Pebblethorn'], { rolls: { Emberberry: 2, 'Rimedust Spores': 5 } });
  assert.equal(h.allLost, false);
});

test('defaults by the rarest herb: save DC 12/14/16 and damage 1d6 to 8d6', () => {
  const byR = (r) => PLANTS.find((p) => p.rarity === r).name;
  assert.deepEqual(R.RARITIES.map((r) => R.defaults([byR(r)], '').saveDC), [12, 12, 14, 16, 16]);
  assert.deepEqual(R.RARITIES.map((r) => R.defaults([byR(r)], '').damage), ['1d6', '2d6', '4d6', '6d6', '8d6']);
  assert.equal(R.defaults(['Flameleaf', byR('Rare')], '').rarest, 'Rare');
  assert.equal(R.defaults(['Charpod'], 'Volatile Spirits').radius, '10 ft radius');
  assert.equal(R.defaults(['Cinderroot'], 'Mithbark Oil').duration, '10 min');
});

test('brewing check result bands; natural 1 has no special effect; advantage keeps the higher', () => {
  const band = (d1, mod, dc) => R.brewCheck({ d1, mod, dc }).band;
  assert.equal(band(10, 5, 15), 'success');
  assert.equal(band(10, 4, 15), 'flawed');
  assert.equal(band(5, 5, 15), 'flawed');
  assert.equal(band(4, 5, 15), 'useless');
  assert.equal(band(1, 4, 15), 'useless'); // miss by 10, not a mishap just for the 1
  assert.equal(band(1, 3, 15), 'mishap');
  const adv = R.brewCheck({ d1: 3, d2: 18, mod: 2, advantage: true, dc: 15 });
  assert.equal(adv.kept, 18);
  assert.equal(adv.band, 'success');
  assert.equal(R.brewCheck({ d1: 3, mod: 2, advantage: true, dc: 15 }).complete, false);
  assert.ok(R.brewCheck({ d1: 20, mod: 0, dc: 20 }).nat20);
});

test('stations: Pop-Up Producer tiers 1-3, town lab 3', () => {
  assert.equal(R.slots({ kind: 'producer', tier: 1 }), 1);
  assert.equal(R.slots({ kind: 'producer', tier: 3 }), 3);
  assert.equal(R.slots({ kind: 'lab' }), 3);
  assert.equal(R.slots({ kind: 'none' }), 0);
});
