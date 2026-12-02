// The Arcane Forge room end to end on a phone, on one device (Player / GM switch):
// start a forger, harvest and bag materials, learn a blueprint, plan a project, the GM approves it
// with three hidden cards, the four rolls are typed in, the GM reveals the earned card, the player
// turns it over, and the item lands in the armoury, on the equipment page and as a PDF.
// Set YS_SHOTS=<folder> to save phone screenshots.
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

// A phone-screen screenshot, scrolled so `sel` sits just under the sticky bars.
const shot = async (page, name, sel) => {
  if (!SHOTS) return;
  if (sel) await page.evaluate((s) => { const el = document.querySelector(s); if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 120); }, sel);
  else await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

test('forge an item from harvest to armoury', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const noSideScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  const tab = (name) => page.getByRole('tab', { name }).click();

  await page.goto(`${base}#/room/arcane-forge`);
  await page.getByRole('heading', { name: 'Start your forge' }).waitFor();
  await page.getByLabel('Character name').fill('Brannoc Ashgrip');
  await page.getByRole('button', { name: 'Open the forge' }).click();
  await page.getByText('Brannoc Ashgrip · Initiate · 0 XP').waitFor();

  // GM sets the forger up as an Apprentice with 120 XP (Darren: the GM can edit anything).
  await page.getByRole('button', { name: 'GM', exact: true }).click();
  await page.getByLabel(/^Rank/).selectOption('Apprentice');
  await page.getByLabel(/^Crafting XP/).fill('120');
  await page.getByLabel(/^Crafting XP/).blur();
  await page.getByText('Journeyman trial at 300 XP (180 to go).').waitFor();
  await page.getByRole('button', { name: 'Player', exact: true }).click();

  // Blueprint: Swords in Metal, up to Uncommon.
  await page.getByText('Add a blueprint').click();
  await page.getByLabel('Item family').selectOption('Swords');
  await page.getByLabel('Material family').selectOption('Metal & Alloys');
  await page.getByLabel('Highest rarity taught').selectOption('Uncommon');
  await page.getByRole('button', { name: 'Add blueprint' }).click();
  await page.getByText('up to Uncommon').waitFor();
  await shot(page, '01-forger', '.room-hero');

  // Harvest helper and the bag.
  await tab('Materials');
  await page.getByLabel('Creature CR').fill('9');
  await page.getByLabel('Natural d20').fill('14');
  await page.getByLabel('Total', { exact: true }).fill('31');
  await page.getByText('Rare material, harvest DC 20. Success, and Pristine: counts as Very Rare.').waitFor();
  await page.getByLabel('Part', { exact: true }).fill('Storm wyvern fang');
  await page.getByLabel('From (creature or source)').fill('Storm wyvern');
  await page.getByLabel('Kind').selectOption('special');
  await page.getByRole('button', { name: 'Add to the bag' }).click();
  await page.getByLabel('Part', { exact: true }).fill('Steel billets');
  await page.getByLabel('Unit').selectOption('billet');
  await page.getByLabel('How many').fill('4');
  await page.getByLabel('Material tier').selectOption('Common');
  await page.getByText('= 4 CU', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Add to the bag' }).click();
  await page.getByText('4 CU of structural material').waitFor();
  await page.getByText('Very Rare (Pristine Rare)').waitFor();
  await shot(page, '02-materials');

  // Plan a project: an Uncommon longsword, 3 CU.
  await tab('Workbench');
  await page.getByRole('button', { name: 'Start a project' }).click();
  await page.getByLabel('Name or concept').fill('Stormfang');
  await page.getByLabel('Your ambition').fill('A longsword that crackles with the wyvern’s storm.');
  await page.getByLabel('Rarity you’re hoping for').selectOption('Uncommon');
  await page.getByText('Blueprint: Swords in Metal & Alloys, up to Uncommon.').waitFor();
  await page.getByText('DC 14 per stage,').waitFor();
  await page.getByLabel('Use').first().fill('1'); // the fang
  await page.getByLabel('Use').first().blur();
  await page.getByLabel('Use').nth(1).fill('3');
  await page.getByLabel('Use').nth(1).blur();
  await page.getByText('3 of 3 CU committed.').waitFor();
  await page.getByLabel('Ability modifier').fill('3');
  await page.getByLabel('Ability modifier').blur();
  await page.getByLabel('One proficiency bonus').fill('2');
  await page.getByLabel('One proficiency bonus').blur();
  await page.getByText('Each roll: d20 +5.').waitFor();
  await page.getByRole('button', { name: 'Ask my GM' }).click();
  await page.getByRole('heading', { name: 'Waiting for your GM' }).waitFor();
  assert.ok(await noSideScroll(), 'project page fits');
  await shot(page, '03-waiting', '.af-checks');

  // GM: three hidden cards, then approve.
  await page.getByRole('button', { name: 'GM', exact: true }).click();
  await page.getByLabel('Needs attunement').check();
  await page.getByLabel('A: Sound (hidden)').fill('+1 to attack and damage rolls.');
  await page.getByLabel('B: Refined (hidden)').fill('Sound, plus 1d6 lightning damage on a hit.');
  await page.getByLabel('C: Exceptional (hidden)').fill('Refined, plus once per long rest the target can’t take reactions until its next turn.');
  await page.getByLabel('Limits (shown with the card)').fill('Lightning only on a hit; reaction lock 1/long rest.');
  await shot(page, '04-gm-cards', '.af-cards-edit');
  await page.getByRole('button', { name: 'Approve: ready to forge' }).click();

  // Back to the player: the hidden cards are not on the page.
  await page.getByRole('button', { name: 'Player', exact: true }).click();
  await page.getByRole('heading', { name: 'Your GM approved it' }).waitFor();
  assert.equal(await page.getByText('1d6 lightning').count(), 0, 'hidden card text not shown to the player');

  // Four stages: 13 + 15 + 9 + 17 (+5 each) = 74 against 56: +18, Refined.
  for (const [i, d] of [13, 15, 9, 17].entries()) {
    await page.locator(`#afS${i}a`).fill(String(d));
    await page.locator(`#afS${i}a`).blur();
  }
  await page.getByText('Total 74 of 56 (+18)').waitFor();
  await shot(page, '05-rolls', '.af-stages li:nth-child(3)');
  await page.getByRole('button', { name: 'Lock in the result' }).click();
  await page.getByRole('heading', { name: 'Successful creation' }).waitFor();
  await page.getByText('Waiting for your GM to reveal it.').waitFor();

  // GM reveals the Refined card.
  await page.getByRole('button', { name: 'GM', exact: true }).click();
  await page.getByRole('button', { name: 'Reveal the Refined card to the player' }).click();
  await page.getByRole('button', { name: 'Player', exact: true }).click();
  assert.equal(await page.getByText('+1 to attack and damage rolls.').count(), 0, 'Sound card never shown');
  await shot(page, '06-sealed', '.af-outcome');
  await page.getByRole('button', { name: 'Turn over the Refined card' }).click();
  await page.getByText('Sound, plus 1d6 lightning damage on a hit.').waitFor();
  await page.getByText('Crafting XP: roll 2d20').waitFor();
  await page.getByLabel('XP rolled').fill('23');
  await shot(page, '07-revealed', '.af-outcome');
  await page.getByRole('button', { name: 'Finish: put it in my armoury' }).click();

  // Armoury: on the rack. 120 + 23 = 143 XP. Materials used.
  await page.getByText('Stormfang is in your armoury.').waitFor();
  await page.getByText('Brannoc Ashgrip · Apprentice · 143 XP').waitFor();
  await page.getByRole('button', { name: 'Stormfang: open its card' }).click();
  await page.getByRole('heading', { name: 'Stormfang' }).waitFor();
  await page.getByText('Limits: Lightning only on a hit; reaction lock 1/long rest.').waitFor();
  await page.getByLabel('Attuned (0 of 3)').click();
  await page.getByText('Attuned (1 of 3)').waitFor();
  assert.ok(await noSideScroll(), 'armoury fits');
  await shot(page, '08-armoury', '.af-armoury');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  assert.match(dl.suggestedFilename(), /^Stormfang-item-card\.pdf$/);

  // Equipment: wear it.
  await tab('Equipment');
  await page.getByLabel('Main hand').selectOption({ label: 'Stormfang' });
  await page.getByText('Attuned: 1 of 3').waitFor();
  await shot(page, '09-equipment', '.af-equip');

  // A known recipe now, and the bag is down to 1 CU.
  await tab('Forger');
  await page.getByText('Uncommon', { exact: false }).first().waitFor();
  assert.equal(await page.locator('.af-list li', { hasText: 'Stormfang' }).count(), 2, 'recipe and past project');
  await tab('Materials');
  await page.getByText('1 CU of structural material').waitFor();

  // Everything survives a reload.
  await page.reload();
  await page.getByText('Brannoc Ashgrip · Apprentice · 143 XP').waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('catastrophe: an uncancelled natural 1; the GM ticks what is lost', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}#/room/arcane-forge`);
  await page.getByLabel('Character name').fill('Test forger');
  await page.getByRole('button', { name: 'Open the forge' }).click();
  await page.getByRole('tab', { name: 'Materials' }).click();
  await page.getByLabel('Part', { exact: true }).fill('Iron');
  await page.getByLabel('Unit').selectOption('billet');
  await page.getByLabel('How many').fill('2');
  await page.getByRole('button', { name: 'Add to the bag' }).click();
  await page.getByRole('tab', { name: 'Workbench' }).click();
  await page.getByRole('button', { name: 'Start a project' }).click();
  await page.getByLabel('Name or concept').fill('Plain dagger');
  await page.getByLabel('Item', { exact: true }).selectOption('dagger');
  await page.getByText('No matching blueprint: disadvantage on every roll.').waitFor();
  await page.getByLabel('Use').first().fill('1');
  await page.getByLabel('Use').first().blur();
  await page.getByRole('button', { name: 'Ask my GM' }).click();
  await page.getByRole('button', { name: 'GM', exact: true }).click();
  await page.getByLabel('Results').selectOption('one');
  await page.getByLabel('The agreed result (the player sees this)').fill('A sturdy dagger that never rusts.');
  await page.getByRole('button', { name: 'Approve: ready to forge' }).click();
  // Disadvantage: two dice per stage, the lower counts. Stage 1 keeps a 1.
  const dice = [[1, 18], [19, 20], [18, 19], [20, 15]]; // no kept 20 to cancel it
  for (const [i, [a, b]] of dice.entries()) {
    await page.locator(`#afS${i}a`).fill(String(a));
    await page.locator(`#afS${i}a`).blur();
    await page.locator(`#afS${i}b`).fill(String(b));
    await page.locator(`#afS${i}b`).blur();
  }
  await page.getByRole('button', { name: 'Lock in the result' }).click();
  await page.getByRole('heading', { name: 'Catastrophe' }).waitFor();
  await page.getByText('An uncancelled natural 1.').waitFor();
  await page.getByLabel('Iron: 1 CU').check();
  await page.getByText('Crafting XP: roll 1d10').waitFor();
  await page.getByRole('button', { name: 'Close the project' }).click();
  await page.getByText('Project closed.').waitFor();
  await page.getByRole('tab', { name: 'Materials' }).click();
  await page.getByText('1 CU of structural material').waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});
