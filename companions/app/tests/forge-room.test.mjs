// The Arcane Forge room end to end, on one device (Player / GM switch), against the owner's acceptance
// scenarios (Arcane Forge UX handover, 2 Dec 2026): inventory picking, a creative request the GM receives
// filled in, GM overrides and three versions, step-by-step rolls with the reason for two dice, the card
// reveal and the Armoury; plain self-service items; identical versions; failure costs; old saves.
// Set YS_SHOTS=<folder> to save screenshots.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* not installed */ }
const skip = chromium ? false : 'Playwright not installed';
const SHOTS = process.env.YS_SHOTS;

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(0);
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
async function open(opts = {}) {
  const ctx = await browser.newContext({ ...PHONE, reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1, acceptDownloads: true, ...opts });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page, errors };
}
const shot = async (page, name, sel) => {
  if (!SHOTS) return;
  if (sel) await page.evaluate((s) => { const el = document.querySelector(s); if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 70); }, sel);
  else await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const asGM = (page) => page.getByRole('button', { name: 'GM', exact: true }).click();
const asPlayer = (page) => page.getByRole('button', { name: 'Player', exact: true }).click();
const door = (page, name) => page.getByRole('button', { name: new RegExp(`^${name}`) }).click();
const home = (page) => page.getByRole('button', { name: '‹ Front door' }).click();
async function start(page, name = 'Brannoc Ashgrip') {
  await page.goto(`${base}#/room/arcane-forge`);
  await page.getByLabel('Character name').fill(name);
  await page.getByRole('button', { name: 'Open the forge' }).click();
  await page.locator('.af-doors').waitFor();
}
async function addMat(page, cat, rar, origin, qty, unit) {
  await page.locator('#afICat').selectOption(cat);
  await page.locator('#afIRar').selectOption(rar);
  await page.locator('#afIOrigin').fill(origin);
  await page.locator('#afIQty').fill(String(qty));
  if (unit) await page.locator('#afIUnit').selectOption(unit);
  await page.getByRole('button', { name: 'Add to inventory' }).click();
}
async function pick(page, cat, rar, variant, qty) {
  await page.getByLabel('Category').selectOption(cat);
  await page.getByLabel('Rarity').selectOption(rar);
  if (variant) await page.getByLabel('Which one?').selectOption({ label: variant });
  if (qty) await page.locator('#afPkQty').selectOption(String(qty));
  await page.getByRole('button', { name: 'Add to this project' }).click();
}
async function typeStage(page, i, dice) {
  await page.locator(`#afS${i}a`).fill(String(dice[0]));
  await page.locator(`#afS${i}a`).blur();
  if (dice[1] != null) {
    await page.locator(`#afS${i}b`).fill(String(dice[1]));
    await page.locator(`#afS${i}b`).blur();
  }
}
async function bonus(page, ability, prof) {
  await page.getByLabel('Ability modifier').fill(String(ability));
  await page.getByLabel('Ability modifier').blur();
  await page.getByLabel('One proficiency bonus').fill(String(prof));
  await page.getByLabel('One proficiency bonus').blur();
}

test('creative request: inventory → GM pre-filled → approval → step rolls → reveal → Armoury', { skip }, async () => {
  const { ctx, page, errors } = await open();
  await start(page);
  await shot(page, '01-front-door');

  // Scenario 2: inventory, category → rarity → variant, only real stock.
  await door(page, 'Inventory');
  await addMat(page, 'Claw', 'Uncommon', 'Bear', 4);
  await addMat(page, 'Claw', 'Rare', 'Fire dragon', 2);
  await addMat(page, 'Claw', 'Rare', '', 3);
  await addMat(page, 'Metal', 'Common', 'Steel billets', 6, 'CU');
  await page.getByText('Unspecified claw').waitFor();
  await shot(page, '02-inventory');

  // Step A: what.
  await home(page);
  await door(page, 'The Forge');
  await page.getByRole('button', { name: 'Make something new' }).click();
  await page.getByLabel('Item', { exact: true }).selectOption('greataxe');
  await page.getByText('Needs 5 CU of structural material.').waitFor();
  await shot(page, '03-step-what');
  await page.getByRole('button', { name: 'Next' }).click();

  // Step B: materials from inventory.
  await page.getByLabel('Category').selectOption('Claw');
  assert.deepEqual(await page.locator('#afPkRar option').allInnerTexts(), ['Choose…', 'Uncommon', 'Rare']);
  await page.getByLabel('Rarity').selectOption('Rare');
  assert.deepEqual(await page.locator('#afPkVar option').allInnerTexts(), ['Choose…', 'Fire dragon claw (2 pieces left)', 'Unspecified claw (3 pieces left)']);
  await page.getByLabel('Which one?').selectOption({ label: 'Fire dragon claw (2 pieces left)' });
  await page.locator('#afPkQty').selectOption('1');
  await page.getByRole('button', { name: 'Add to this project' }).click();
  await page.getByLabel('Category').selectOption('Metal');
  await page.getByLabel('Rarity').selectOption('Common');
  // One variant: chosen for you.
  await page.getByText('Steel billets (6 CU left)').waitFor();
  await page.locator('#afPkQty').selectOption('5');
  await page.getByRole('button', { name: 'Add to this project' }).click();
  await page.getByText('5 of 5 CU picked.').waitFor();
  await shot(page, '04-step-materials');
  await page.getByRole('button', { name: 'Next' }).click();

  // Step C: hopes.
  await page.getByLabel('What do you hope to create?').fill('A two-handed axe that burns enemies, using my fire dragon’s claw.');
  await page.getByLabel('How strong are you hoping for?').selectOption('Uncommon');
  await page.getByRole('button', { name: 'Next' }).click();

  // Step D: check and send. An Initiate making Uncommon is one rarity above rank; no blueprint.
  await page.getByText('One rarity above your rank: +5 to every stage DC (+20 to the total).').waitFor();
  await page.getByText(/roll two d20s at disadvantage\. The lower die counts\./).first().waitFor();
  await shot(page, '05-step-send', '.af-steps');
  await page.getByRole('button', { name: 'Ask my GM' }).click();
  await page.getByRole('heading', { name: 'Waiting for your GM' }).waitFor();
  assert.ok(await noSideScroll(page));

  // The front door shows the state, never a dead button.
  await page.getByRole('button', { name: '‹ All projects' }).click();
  await page.getByText('Awaiting GM approval').waitFor();
  await home(page);
  await page.getByText(/Greataxe \(two-handed\): Awaiting GM approval/).waitFor();

  // Scenario 3/4: the GM's screen arrives filled in.
  await asGM(page);
  await page.getByText('A project is waiting for you.').waitFor();
  await page.getByRole('button', { name: /^Open (?!the)/ }).click();
  await page.getByText('“A two-handed axe that burns enemies, using my fire dragon’s claw.”').waitFor();
  await page.getByText('Fire dragon claw (Rare) × 1 piece').waitFor();
  assert.equal(await page.getByLabel('Item type').inputValue(), 'greataxe');
  assert.equal(await page.getByLabel('Final rarity').inputValue(), 'Uncommon');
  await page.getByText('Elemental fire').waitFor();
  await shot(page, '06-gm-request');
  // Ideas never add numbers.
  await page.getByRole('button', { name: 'Use as a starting point' }).first().click();
  assert.equal(await page.getByLabel('Extra damage dice').inputValue(), '0');
  assert.match(await page.getByLabel('Mechanical effect').inputValue(), /^Elemental fire:/);
  assert.equal(await page.getByLabel('Look (flavour only)').inputValue(), 'Fire');
  // Overrides: change the item, keep +0, the look apart from the effect, add 1d4 fire.
  await page.getByLabel('Item type').selectOption('battleaxe');
  await page.getByLabel('Mechanical effect').fill('Sheds dim light like embers.');
  await page.getByLabel('Mechanical effect').blur();
  await page.getByLabel('Extra damage dice').selectOption('1');
  await page.getByLabel('Die', { exact: true }).selectOption('d4');
  await page.getByLabel('Damage type').selectOption('fire');
  // Bonus above the book's guide gets a warning (Uncommon weapon: up to +1).
  await page.getByLabel('Attack and damage bonus').selectOption('2');
  await page.getByText('The book’s guide is up to +1 for an Uncommon weapon.').waitFor();
  await page.getByLabel('Attack and damage bonus').selectOption('0');
  // Exceptional: +1. Sound and Refined stay as the base item.
  await page.locator('#afVexceptionalSame').uncheck();
  await page.locator('#afVexceptionalB').selectOption('1');
  await page.locator('.af-version', { hasText: 'Exceptional' }).getByText('+1 · 1d4 fire · Sheds dim light like embers.').waitFor();
  await shot(page, '07-gm-versions', '.af-version');
  await page.getByRole('button', { name: 'Approve: ready to forge' }).click();

  // Player: hidden versions never leak before the reveal.
  await asPlayer(page);
  await page.getByText('Your GM changed the item to Battleaxe.').waitFor();
  assert.equal(await page.getByText('1d4 fire').count(), 0);
  assert.equal(await page.getByText('Sheds dim light').count(), 0);

  // Scenario 6: one stage at a time, with the reason for two dice. +5 bonus. DC 19 per stage, 76 total.
  await bonus(page, 3, 2);
  await page.getByRole('heading', { name: 'Stage 1 of 4: Prepare and heat' }).waitFor();
  await page.getByText('No suitable blueprint or specialist training for Axes in Metal & Alloys up to Uncommon: roll two d20s at disadvantage. The lower die counts.').first().waitFor();
  assert.equal(await page.locator('#afS1a').count(), 0, 'only the current stage is on screen');
  await typeStage(page, 0, [12, 15]);
  await page.getByText('Kept 12 (the lower die) +5 = 17').waitFor();
  await page.getByRole('button', { name: 'Next: stage 2' }).click();
  await typeStage(page, 1, [15, 20]);
  await shot(page, '08-stage-2', '.af-stage-now');
  await page.getByRole('button', { name: 'Next: stage 3' }).click();
  await typeStage(page, 2, [18, 15]);
  await page.getByRole('button', { name: 'Next: stage 4' }).click();
  await typeStage(page, 3, [19, 17]);
  await page.getByRole('button', { name: 'See the total' }).click();
  // 12 + 15 + 15 + 17 = 59, +20 = 79 of 76: Sound. The 20 wasn't kept, so no choice.
  await page.getByText('Total 79 of 76 (+3)').waitFor();
  await page.getByRole('button', { name: 'Lock in the result' }).click();
  await page.getByText('Your total earned the Sound version.').waitFor();
  await page.getByText('Waiting for your GM to reveal it.').waitFor();

  // GM reveals; player turns it over.
  await asGM(page);
  await page.getByRole('button', { name: 'Reveal the Sound version to the player' }).click();
  await asPlayer(page);
  await page.getByRole('button', { name: 'Turn over the Sound card' }).click();
  await page.getByText('Extra 1d4 fire damage, on every hit.').first().waitFor();
  assert.equal(await page.getByText('+1 to attack').count(), 0, 'the Exceptional +1 stays hidden');
  await page.getByLabel('Item name').fill('Emberbite');
  await page.getByLabel('XP rolled').fill('23');
  await page.getByRole('button', { name: 'Finish and reveal your item' }).click();

  // Scenario 8: the reveal, from the approved record.
  const reveal = page.getByRole('dialog', { name: 'Uncommon item forged' });
  await reveal.waitFor();
  await reveal.getByText('Extra 1d4 fire damage, on every hit.').waitFor();
  await reveal.getByText('Fire (flavour)').waitFor();
  await shot(page, '09a-reveal');
  await reveal.getByRole('button', { name: 'Skip animation' }).click();
  await reveal.getByRole('button', { name: 'View in Armoury' }).click();

  // Scenario 9/10: one item, in the Armoury, materials used, XP added, PDF, equipment, reload.
  await page.getByRole('heading', { name: 'Emberbite' }).waitFor();
  await page.getByText('Brannoc Ashgrip · Initiate · 23 XP').waitFor();
  assert.equal(await page.locator('.af-slot.filled', { hasText: 'Emberbite' }).count(), 1);
  await shot(page, '09-armoury', '.af-armoury');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  assert.match(dl.suggestedFilename(), /^Emberbite-item-card\.pdf$/);
  await page.getByRole('button', { name: 'Equipment' }).click();
  await page.getByLabel('Main hand').selectOption({ label: 'Emberbite' });
  await home(page);
  await door(page, 'Inventory');
  await page.locator('.af-inv-row', { hasText: 'Steel billets' }).getByText('1 CU').waitFor();
  await page.locator('.af-inv-row', { hasText: 'Fire dragon claw' }).getByText('1 piece').waitFor();
  await page.locator('.af-inv-row', { hasText: 'Unspecified claw' }).getByText('3 pieces').waitFor();
  await page.reload();
  await page.getByText('Brannoc Ashgrip · Initiate · 23 XP').waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('plain sword: GM allows self-service, blueprint means one die, ordinary card', { skip }, async () => {
  const { ctx, page, errors } = await open();
  await start(page, 'Test forger');
  await door(page, 'Your forger');
  await asGM(page);
  await page.getByLabel('Players may make plain items (no magic) without asking me').check();
  await asPlayer(page);
  await page.getByText('Add a blueprint').click();
  await page.getByLabel('Item family').selectOption('Swords');
  await page.getByLabel('Material family').selectOption('Metal & Alloys');
  await page.getByRole('button', { name: 'Add blueprint' }).click();
  await home(page);
  await door(page, 'Inventory');
  await addMat(page, 'Metal', 'Common', 'Iron billets', 3, 'CU');
  await home(page);
  await door(page, 'The Forge');
  await page.getByRole('button', { name: 'Make something new' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await pick(page, 'Metal', 'Common', null, 3);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('How strong are you hoping for?').selectOption('Mundane');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByText('Blueprint: Swords in Metal & Alloys, up to Common.').first().waitFor();
  await page.getByRole('button', { name: 'Start forging (plain item)' }).click();
  await page.getByRole('heading', { name: 'Ready to forge' }).waitFor();
  await page.getByText('A well-made ordinary item. No magic.').waitFor();
  await bonus(page, 2, 2);
  assert.equal(await page.locator('#afS0b').count(), 0, 'one die per stage with a blueprint');
  await page.getByText('Roll one d20 for each stage.').waitFor();
  for (const i of [0, 1, 2, 3]) {
    await typeStage(page, i, [11]);
    await page.locator('[data-act="stage-next"]').click();
  }
  await page.getByText('Total 60 of 48 (+12)').waitFor();
  await page.getByRole('button', { name: 'Lock in the result' }).click();
  // No three hidden magic cards for a plain item.
  assert.equal(await page.getByText('Waiting for your GM to reveal it.').count(), 0);
  await page.getByRole('button', { name: 'Finish and reveal your item' }).click();
  const reveal = page.getByRole('dialog', { name: 'Finished' });
  await reveal.getByText('Plain (no magic)').waitFor();
  await reveal.getByText('A well-made ordinary item. No magic.').waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('identical versions and an unused natural 20: no choosing between duplicate cards', { skip }, async () => {
  const { ctx, page, errors } = await open();
  await start(page, 'Twin');
  await door(page, 'The Forge');
  await page.getByRole('button', { name: 'Make something new' }).click();
  await page.getByRole('button', { name: '4. Send' }).click();
  await page.getByRole('button', { name: 'Ask my GM' }).click();
  await asGM(page);
  await page.getByText('All three are the same item. The player gets it without choosing between identical cards.').waitFor();
  await page.getByRole('button', { name: 'Approve: ready to forge' }).click();
  // Initiate, Common longsword, no blueprint: two dice. A kept 20 in stage 1.
  for (const [i, d] of [[20, 20], [10, 10], [10, 10], [10, 10]].entries()) {
    await typeStage(page, i, d);
    await page.locator('[data-act="stage-next"]').click();
  }
  await page.getByRole('button', { name: 'Lock in the result' }).click();
  await page.getByText('An unused natural 20!').waitFor();
  await page.getByRole('button', { name: 'Reveal all three versions to the player' }).click();
  await asPlayer(page);
  await page.getByText('All three versions are the same item, so there’s nothing to choose between.').waitFor();
  assert.equal(await page.locator('.af-cardback').count(), 1);
  await page.getByRole('button', { name: 'Turn over the item card' }).click();
  assert.equal(await page.getByLabel(/^Choose/).count(), 0);
  await page.getByRole('button', { name: 'Finish and reveal your item' }).click();
  await page.getByRole('dialog', { name: 'Common item forged' }).waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('catastrophe: only what the GM ticks is lost; the rest goes back', { skip }, async () => {
  const { ctx, page, errors } = await open();
  await start(page, 'Unlucky');
  await door(page, 'Inventory');
  await addMat(page, 'Metal', 'Common', 'Iron', 2, 'CU');
  await addMat(page, 'Ooze', 'Uncommon', 'Black', 1);
  await home(page);
  await door(page, 'The Forge');
  await page.getByRole('button', { name: 'Make something new' }).click();
  await page.getByLabel('Item', { exact: true }).selectOption('dagger');
  await page.getByRole('button', { name: 'Next' }).click();
  await pick(page, 'Metal', 'Common', null, 1);
  await pick(page, 'Ooze', 'Uncommon', null, 1);
  await page.getByRole('button', { name: '4. Send' }).click();
  await page.getByRole('button', { name: 'Ask my GM' }).click();
  await asGM(page);
  await page.getByRole('button', { name: 'One agreed result' }).click();
  await page.getByRole('button', { name: 'Approve: ready to forge' }).click();
  for (const [i, d] of [[1, 18], [19, 19], [18, 19], [19, 15]].entries()) {
    await typeStage(page, i, d);
    await page.locator('[data-act="stage-next"]').click();
  }
  await page.getByRole('button', { name: 'Lock in the result' }).click();
  await page.getByRole('heading', { name: 'Catastrophe' }).waitFor();
  await page.getByText('An uncancelled natural 1.').waitFor();
  await page.getByLabel('Iron: 1 CU').check();
  await page.getByRole('button', { name: 'Close the project' }).click();
  await page.getByText('Project closed. Anything not lost is back in your inventory.').waitFor();
  await home(page);
  await door(page, 'Inventory');
  await page.locator('.af-inv-row', { hasText: 'Iron' }).getByText('1 CU').waitFor();
  await page.locator('.af-inv-row', { hasText: 'Black ooze' }).getByText('1 piece').waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a forger saved by the first version still opens, with its project and bag', { skip }, async () => {
  const { ctx, page, errors } = await open();
  await page.goto(`${base}#/journal`);
  await page.evaluate(() => {
    const p = { id: 'old1', status: 'withGM', name: 'Old blade', ambition: 'Sharp', item: 'longsword', small: false, mode: 'new', baseId: '', customCU: '', rarity: 'Common', family: 'Swords', material: 'Metal & Alloys', recipeId: '', exam: false, use: { m1: 2 }, binderId: '', ability: '', prof: '', tradeApplies: false, gm: { rarity: 'Common', attune: false, binder: '', extra: 0, hours: '', resultType: 'cards', oneResult: '', masterpiece: false, note: '' }, stages: [0, 1, 2, 3].map(() => ({ d1: '', d2: '', mod: '', help: false })), single: { d1: '', d2: '', mod: '' }, reroll: { stage: '', die: '' }, result: null, revealed: {}, flipped: {}, chosen: '', lost: {}, baseLost: false, d6: '', gmMake: false, gmText: '', finish: { name: '', metal: '#9aa3ad', accent: '#c9a24a', xp: '' } };
    const f = { v: 1, name: 'Old Hand', mark: '', rank: 'Apprentice', xp: 120, trade1: '', trade2: '', tools: '', blueprints: [], materials: [{ id: 'm1', part: 'Steel billets', creature: '', kind: 'structural', tier: 'Common', pristine: false, qty: 4, family: 'Metal & Alloys', notes: '' }], recipes: [], items: [], equip: {}, project: p, log: [] };
    localStorage.setItem('ys-forge-v1', JSON.stringify({ f, hidden: { cards: { old1: { sound: 'Old sound text.', refined: 'Old refined text.', exceptional: 'Old exceptional text.', limits: '' } }, notes: '' }, tab: 'forge' }));
  });
  await page.goto(`${base}#/room/arcane-forge`);
  await page.getByText(/Old blade: Awaiting GM approval/).waitFor();
  await door(page, 'Inventory');
  await page.locator('.af-inv-row', { hasText: 'Steel billets' }).getByText('2 set aside for Old blade', { exact: false }).waitFor();
  await home(page);
  await asGM(page);
  await page.getByRole('button', { name: /^Open (?!the)/ }).click();
  assert.equal(await page.locator('#afVsoundE').inputValue(), 'Old sound text.');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('desktop: front door and GM screen fit a wide window', { skip }, async () => {
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 860 }, isMobile: false, hasTouch: false });
  await start(page, 'Desk');
  assert.ok(await noSideScroll(page));
  await shot(page, '10-desktop-front-door');
  await door(page, 'The Forge');
  await page.getByRole('button', { name: 'Make something new' }).click();
  await page.getByRole('button', { name: '4. Send' }).click();
  await page.getByRole('button', { name: 'Ask my GM' }).click();
  await asGM(page);
  await page.getByRole('heading', { name: /The base item/ }).waitFor();
  assert.ok(await noSideScroll(page));
  await shot(page, '11-desktop-gm');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('reveal: a Legendary item gets the big animation; Skip and reduced motion stop it', { skip }, async () => {
  const run = async (reducedMotion) => {
    const { ctx, page, errors } = await open({ reducedMotion });
    await start(page, 'Grand');
    await door(page, 'Your forger');
    await asGM(page);
    await page.getByLabel(/^Rank/).selectOption('Master');
    await home(page);
    await door(page, 'The Forge');
    await page.getByRole('button', { name: 'Make something new' }).click();
    await page.getByRole('button', { name: '4. Send' }).click();
    await page.getByRole('button', { name: 'Ask my GM' }).click();
    await page.getByLabel('Final rarity').selectOption('Legendary');
    await page.getByRole('button', { name: 'Approve: ready to forge' }).click();
    for (const i of [0, 1, 2, 3]) {
      await typeStage(page, i, [20, 20]);
      await page.locator('[data-act="stage-next"]').click();
    }
    await page.getByRole('button', { name: 'Lock in the result' }).click();
    await page.getByRole('button', { name: 'Reveal all three versions to the player' }).click();
    await page.getByRole('button', { name: 'Finish and reveal your item' }).click();
    const dialog = page.getByRole('dialog', { name: 'Legendary item forged' });
    await dialog.waitFor();
    const anim = () => page.locator('.af-rv-card').evaluate((el) => getComputedStyle(el).animationName);
    const first = await anim();
    if (reducedMotion === 'no-preference') await shot(page, '12-legendary-reveal');
    await dialog.getByRole('button', { name: 'Skip animation' }).click();
    const after = await anim();
    assert.deepEqual(errors, []);
    await ctx.close();
    return [first, after];
  };
  assert.deepEqual(await run('no-preference'), ['afBurst', 'none']);
  assert.deepEqual(await run('reduce'), ['none', 'none']);
});

test('one person testing both roles: GM sets up a draft; a set-aside project comes back', { skip }, async () => {
  const { ctx, page, errors } = await open();
  await start(page, 'Solo');
  await door(page, 'Inventory');
  await addMat(page, 'Metal', 'Common', 'Iron', 3, 'CU');
  await home(page);
  await door(page, 'The Forge');
  await page.getByRole('button', { name: 'Make something new' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await pick(page, 'Metal', 'Common', null, 3);

  // Switch to GM on the player's unsent draft: a clear way into the GM screen.
  await asGM(page);
  await page.getByRole('heading', { name: /Still the player’s draft/ }).waitFor();
  await shot(page, '13-gm-on-draft');
  await page.getByRole('button', { name: 'Set it up as GM now' }).click();
  await page.getByRole('heading', { name: /The base item/ }).waitFor();
  await page.getByText('Iron (Common) × 3 CU').waitFor();
  await page.getByRole('button', { name: 'Approve: ready to forge' }).click();
  await asPlayer(page);
  await page.getByRole('heading', { name: 'Your GM approved it' }).waitFor();
  await asGM(page);
  await asPlayer(page);
  await page.getByRole('heading', { name: 'Stage 1 of 4: Prepare and heat' }).waitFor();

  // A second project, set aside (two taps), then brought back with its materials.
  await page.getByRole('button', { name: '‹ All projects' }).click();
  await page.getByRole('button', { name: 'Make something new' }).click();
  await page.getByRole('button', { name: '4. Send' }).click();
  await page.getByRole('button', { name: 'Set this project aside' }).click();
  await page.getByRole('button', { name: 'Tap again to set it aside' }).click();
  await page.getByText('Bring it back any time from the Forge.').waitFor();
  await page.getByRole('heading', { name: 'Set aside' }).waitFor();
  await shot(page, '14-set-aside', '.af-shelf');
  await page.getByRole('button', { name: 'Bring back' }).click();
  await page.getByText('Project brought back as a draft.').waitFor();
  await page.getByRole('button', { name: '‹ All projects' }).click();
  assert.equal(await page.locator('.af-projects li').count(), 2);
  await page.reload();
  await door(page, 'The Forge');
  assert.equal(await page.locator('.af-projects li').count(), 2, 'both projects survive a reload');
  assert.deepEqual(errors, []);
  await ctx.close();
});
