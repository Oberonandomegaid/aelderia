// The Apothecaria room end to end on one phone, switching Player / GM (the owner's agreed flow, 2 Dec 2026):
// fill the satchel, choose what you're making, fill the pot, pick a binder, see the prediction, roll Harmony,
// the GM's screen arrives filled in, start brewing, tick the hours, the brewing check, bottle, use, a hidden
// effect turned over, the diary; and a mishap that bottles nothing. Set YS_SHOTS=<folder> to save screenshots.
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
async function open() {
  const ctx = await browser.newContext({ ...PHONE, reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1, acceptDownloads: true });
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
async function home(page) {
  const back = page.getByRole('button', { name: '‹ All brews' });
  if (await back.count()) await back.click();
  await page.getByRole('button', { name: '‹ Front door' }).click();
}
const next = (page) => page.getByRole('button', { name: 'Next', exact: true }).click();
async function typeIn(page, sel, v) {
  await page.locator(sel).fill(String(v));
  await page.locator(sel).blur();
}
async function start(page) {
  await page.goto(`${base}#/room/apothecaria`);
  await page.getByLabel('Character name').fill('Wren Tallowmere');
  await page.getByRole('button', { name: 'Open the apothecary' }).click();
  await page.locator('.ap-doors').waitFor();
}
async function addHerb(page, aff, name, qty, src = 'found') {
  if (!(await page.locator('#apAddHerb').evaluate((d) => d.open))) await page.locator('#apAddHerb summary').click();
  await page.locator('#apHAff').selectOption(aff);
  await page.locator('#apHName').selectOption(name);
  await page.locator('#apHQty').fill(String(qty));
  await page.locator('#apHSrc').selectOption(src);
  await page.getByRole('button', { name: 'Add to satchel' }).first().click();
  await page.getByText(`of ${name} added to your satchel.`).waitFor();
}
async function addBinder(page, name, qty) {
  if (!(await page.locator('#apAddBinder').evaluate((d) => d.open))) await page.locator('#apAddBinder summary').click();
  await page.locator('#apBName').selectOption(name);
  await page.locator('#apBQty').fill(String(qty));
  await page.locator('#apAddBinder').getByRole('button', { name: 'Add to satchel' }).click();
  await page.getByText(`${qty} × ${name} added to your satchel.`).waitFor();
}

test('a brew from satchel to bottle: pot, binder, Harmony, GM screen, hours, check, use, hidden effect, diary', { skip }, async () => {
  const { ctx, page, errors } = await open();
  await start(page);
  await shot(page, '01-front-door');

  // The satchel: herbs picked from the book's list, binders by type.
  await door(page, 'The Satchel');
  await addHerb(page, 'Fire', 'Emberberry', 2);
  await addHerb(page, 'Cold', 'Rimedust Spores', 1, 'bought');
  await addBinder(page, 'Tincture of Ash', 1);
  await addBinder(page, 'Spring Water', 1);
  await page.getByText('Bought · Player-entered').waitFor();
  await shot(page, '02-satchel', '.ap-inv');

  // 1. What are you making?
  await home(page);
  await door(page, 'The Brewing Table');
  await page.getByRole('button', { name: 'Make a new brew' }).click();
  await page.getByRole('button', { name: /Drinkable potion/ }).click();
  await shot(page, '03-step-make');
  await next(page);

  // 2. The pot, from the satchel only. DC and time worked out as you go; a clash is flagged.
  assert.deepEqual(await page.locator('#apPotHerb option').allInnerTexts(), ['Choose from your satchel…', 'Emberberry (Fire, 2 free)', 'Rimedust Spores (Cold, 1 free)']);
  await page.locator('#apPotHerb').selectOption('Emberberry');
  await page.getByRole('button', { name: 'Add to the pot' }).click();
  await page.getByText('Brewing DC 10, 16 hours.').waitFor();
  await page.locator('#apPotHerb').selectOption('Rimedust Spores');
  await page.getByRole('button', { name: 'Add to the pot' }).click();
  await page.getByText('Brewing DC 15, 24 hours.').waitFor();
  await page.getByText(/oppose each other, so you’ll roll Harmony/).waitFor();
  // Rimedust is all used now: it's no longer offered.
  assert.deepEqual(await page.locator('#apPotHerb option').allInnerTexts(), ['Choose from your satchel…', 'Emberberry (Fire, 1 free)']);
  await shot(page, '04-step-pot', '.ap-steps');
  await next(page);

  // 3. Binder: only drinkable ones are offered for a drinkable potion.
  assert.deepEqual(await page.locator('#apBinder option').allInnerTexts(), ['Choose…', 'Tincture of Ash (1 free)', 'Spring Water (1 free)']);
  await page.locator('#apBinder').selectOption('Tincture of Ash');
  await page.getByText(/Matches the Fire in your pot/).waitFor();
  await shot(page, '05-step-binder', '.ap-steps');
  await next(page);

  // 4. Aim: the book's effects and ideas for this kind of brew.
  await page.getByText('When brewed and drunk, grants one fiery breath', { exact: false }).waitFor();
  await page.getByLabel('Name (optional)').fill('Dragon’s Cough');
  await page.getByLabel('What are you aiming for?').fill('Fiery breath with a chilly fog after it.');
  await shot(page, '06-step-aim', '.ap-steps');
  await next(page);

  // 5. Harmony: why it applies, one d20 per clashing herb, bands shown.
  await page.getByText('Fire and Cold oppose each other', { exact: false }).waitFor();
  await typeIn(page, '#apHEmberberry', 10);
  await typeIn(page, '#apHRimedustSpores', 8);
  await page.getByText(/Perfect harmony/).waitFor();
  assert.equal(await page.locator('.ap-band-harmonised').count(), 2);
  await shot(page, '07-step-harmony', '.ap-steps');
  await next(page);

  // 6. Send.
  await page.getByText('Everything is ready.', { exact: false }).waitFor();
  await shot(page, '08-step-send', '.ap-steps');
  await page.getByRole('button', { name: 'Ask my GM' }).click();
  await page.getByRole('heading', { name: 'Waiting for your GM' }).waitFor();
  assert.ok(await noSideScroll(page));

  // The GM's screen arrives filled in from the herbs. The player's aim is shown to the GM, not pasted onto the card.
  await asGM(page);
  await page.getByRole('heading', { name: /The brew the player gets/ }).waitFor();
  await page.getByText('The player is aiming for:', { exact: false }).waitFor();
  assert.match(await page.locator('#apGEffect').inputValue(), /Emberberry: When brewed and drunk/);
  assert.doesNotMatch(await page.locator('#apGEffect').inputValue(), /Aim:/);
  assert.equal(await page.locator('#apGSave').inputValue(), '12');
  assert.equal(await page.locator('#apGName').inputValue(), 'Dragon’s Cough');
  await page.locator('#apGEffect').fill('As an action, breathe a 15 ft cone of fire (1d6 fire, DC 12 Dex for half). A freezing fog then lightly obscures the cone for 1 round.');
  await page.locator('#apGEffect').blur();
  await page.getByLabel(/Advantage on the brewing check \(perfect harmony/).check();
  await page.locator('#apGSecret').fill('The fog smells of the drinker’s childhood home for a day.');
  await page.locator('#apGSecret').blur();
  await shot(page, '09-gm-screen', '.ap-gm:last-of-type');
  await page.getByRole('button', { name: 'Approve: ready to brew' }).click();

  // Player: the agreed brew, then start brewing (two taps), which uses the ingredients.
  await asPlayer(page);
  await page.getByRole('heading', { name: 'The agreed brew' }).waitFor();
  assert.equal(await page.getByText('freezing fog', { exact: false }).count() > 0, true);
  assert.equal(await page.getByText('childhood home').count(), 0, 'the hidden effect never shows to the player');
  await page.getByRole('button', { name: 'Start brewing' }).click();
  await page.getByRole('button', { name: 'Tap again: use the ingredients and start' }).click();
  await page.getByText('0 of 24 hours', { exact: true }).waitFor();
  await page.getByRole('button', { name: '+8 hours' }).click();
  await page.getByText('8 of 24 hours', { exact: true }).waitFor();
  await shot(page, '10-brewing', '.ap-meter');
  await page.getByRole('button', { name: 'Finish the time' }).click();

  // The brewing check, with advantage from perfect harmony.
  await page.getByText('Your GM gave you advantage', { exact: false }).waitFor();
  await typeIn(page, '#apC1', 4);
  await typeIn(page, '#apC2', 13);
  await typeIn(page, '#apCM', 4);
  await page.getByText('Total 17 against DC 15 (+2)', { exact: false }).waitFor();
  await shot(page, '11-check', '.ap-why');
  await page.getByRole('button', { name: 'Lock in the result' }).click();
  await page.getByRole('heading', { name: 'Success' }).waitFor();
  await page.getByRole('button', { name: 'Bottle it' }).click();

  // The card in the satchel.
  const card = page.locator('.ap-card').first();
  await card.getByRole('heading', { name: 'Dragon’s Cough' }).waitFor();
  await shot(page, '12-bottled', '.ap-card');
  // Ingredients are gone; the second Emberberry is still there.
  assert.equal(await page.locator('.ap-inv-row', { hasText: 'Rimedust Spores' }).count(), 0);
  await page.locator('.ap-inv-row', { hasText: 'Emberberry' }).getByText('× 1').waitFor();

  // PDF of the player's card.
  const dl = page.waitForEvent('download');
  await card.getByRole('button', { name: 'Download PDF' }).click();
  assert.match((await dl).suggestedFilename(), /Dragon-s-Cough-brew-card\.pdf/);

  // Drink it (two taps). The GM then turns the hidden effect over; the player flips the card.
  await card.getByRole('button', { name: 'Drink it' }).click();
  await card.getByRole('button', { name: 'Tap again: it’s used up' }).click();
  await page.getByText('is used up', { exact: false }).waitFor();
  await asGM(page);
  await home(page);
  await page.getByText('was used and has a hidden effect', { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Reveal it in the Satchel' }).click();
  // Used-up brews leave the shelf; the GM reveals from the used list's card.
  await page.getByRole('button', { name: 'It was used: reveal it to the player' }).click();
  await asPlayer(page);
  await page.getByRole('button', { name: /Your GM has turned something over/ }).first().click();
  await page.getByText('childhood home', { exact: false }).first().waitFor();
  await shot(page, '13-revealed', '.ap-secret');

  // The diary wrote it all down, and takes notes.
  await home(page);
  await door(page, 'The Diary');
  await page.getByLabel('Write a note').fill('Bram says it tasted of burnt toffee.');
  await page.getByRole('button', { name: 'Add to the diary' }).click();
  for (const t of ['Started brewing Dragon’s Cough', 'Bottled Dragon’s Cough', 'Drank Dragon’s Cough', 'burnt toffee']) await page.getByText(t, { exact: false }).first().waitFor();
  await shot(page, '14-diary');
  assert.ok(await noSideScroll(page));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a mishap bottles nothing; stock, binder kind and station limits are checked; set aside and bring back', { skip }, async () => {
  const { ctx, page, errors } = await open();
  await start(page);
  await door(page, 'The Satchel');
  await addHerb(page, 'Fire', 'Charpod', 2);
  await addBinder(page, 'Spirit Resin', 1);
  await home(page);
  await door(page, 'The Brewing Table');
  await page.getByRole('button', { name: 'Make a new brew' }).click();
  await page.getByRole('button', { name: /Throwable flask/ }).click();
  // Straight to Send: what's missing is listed and the button is off.
  await page.getByRole('button', { name: '6. Send' }).click();
  await page.getByText('Put at least one handful in the pot.').waitFor();
  assert.ok(await page.getByRole('button', { name: 'Ask my GM' }).isDisabled());
  await page.getByRole('button', { name: '2. Pot' }).click();
  await page.locator('#apPotHerb').selectOption('Charpod');
  await page.getByRole('button', { name: 'Add to the pot' }).click();
  await page.getByRole('button', { name: '3. Binder' }).click();
  await page.locator('#apBinder').selectOption('Spirit Resin');
  await page.getByText('Radius:', { exact: false }).waitFor();
  await page.getByRole('button', { name: '5. Harmony' }).click();
  await page.getByText('No Harmony roll needed.').waitFor();
  await page.getByRole('button', { name: '6. Send' }).click();
  await page.getByRole('button', { name: 'Ask my GM' }).click();

  // A second brew can't take the Spirit Resin already set aside.
  await page.getByRole('button', { name: '‹ All brews' }).click();
  await page.getByRole('button', { name: 'Make a new brew' }).click();
  await page.getByRole('button', { name: /Throwable flask/ }).click();
  await page.getByRole('button', { name: '3. Binder' }).click();
  await page.getByText('You have no throwable binders free.').waitFor();
  // Set it aside (two taps), then bring it back.
  await page.getByRole('button', { name: '6. Send' }).click();
  await page.getByRole('button', { name: 'Set this brew aside' }).click();
  await page.getByRole('button', { name: 'Tap again to set it aside' }).click();
  await page.getByRole('heading', { name: 'Set aside' }).waitFor();
  await page.getByRole('button', { name: 'Bring back' }).click();
  await page.getByRole('button', { name: '‹ All brews' }).click();

  // GM approves the first; damage and radius are filled in from the book's defaults.
  await asGM(page);
  await page.getByRole('button', { name: /Throwable of Charpod/ }).click();
  assert.equal(await page.locator('#apGRad').inputValue(), '5 ft radius');
  assert.match(await page.locator('#apGDmg').inputValue(), /^2d6/);
  await page.getByRole('button', { name: 'Approve: ready to brew' }).click();
  // No station: can't start.
  await asPlayer(page);
  await home(page);
  await page.getByRole('button', { name: 'Your station' }).click();
  await page.getByLabel('Where you brew').selectOption('none');
  await home(page);
  await door(page, 'The Brewing Table');
  await page.getByRole('button', { name: /Throwable of Charpod/ }).click();
  await page.getByText('You need a station first', { exact: false }).waitFor();
  assert.ok(await page.getByRole('button', { name: 'Start brewing' }).isDisabled());
  await home(page);
  await page.getByRole('button', { name: 'Your station' }).click();
  await page.getByLabel('Where you brew').selectOption('lab');
  await home(page);
  await door(page, 'The Brewing Table');
  await page.getByRole('button', { name: /Throwable of Charpod/ }).click();
  await page.getByRole('button', { name: 'Start brewing' }).click();
  await page.getByRole('button', { name: 'Tap again: use the ingredients and start' }).click();
  await page.getByRole('button', { name: 'Finish the time' }).click();
  // Miss by 11+: a mishap.
  await typeIn(page, '#apC1', 1);
  await typeIn(page, '#apCM', -2);
  await page.getByRole('button', { name: 'Lock in the result' }).click();
  await page.getByRole('heading', { name: 'Magical mishap' }).waitFor();
  assert.ok(await page.getByRole('button', { name: 'Close the brew' }).isDisabled());
  await typeIn(page, '#apD100', 3);
  await page.getByText('A thunderous bang deafens', { exact: false }).waitFor();
  await shot(page, '15-mishap', '.ap-outcome');
  await page.getByRole('button', { name: 'Close the brew' }).click();
  await page.getByText('The brew is closed.', { exact: false }).waitFor();
  await home(page);
  await door(page, 'The Satchel');
  assert.equal(await page.locator('.ap-card').count(), 0, 'nothing bottled');
  await page.locator('.ap-inv-row', { hasText: 'Charpod' }).getByText('× 1').waitFor();
  assert.ok(await noSideScroll(page));
  assert.deepEqual(errors, []);
  await ctx.close();
});

// Testing feedback, 3 Dec 2026: an ointment came out with damage meant for a thrown potion.
// Herb text the book writes for another kind of brew is flagged and not copied; no save DC unless the text needs one;
// a brew changed after the GM looked is filled in again, so nothing carries over from the old pot.
test('an ointment only gets herb effects written for ointments; changed brews are refilled', { skip }, async () => {
  const { ctx, page, errors } = await open();
  await start(page);
  await door(page, 'The Satchel');
  await addHerb(page, 'Fire', 'Sparkspore', 1);
  await addHerb(page, 'Fire', 'Cinderroot', 1);
  await addBinder(page, 'Witchhazel Salve', 1);
  await home(page);
  await door(page, 'The Brewing Table');
  await page.getByRole('button', { name: 'Make a new brew' }).click();
  await page.getByRole('button', { name: /Ointment/ }).click();
  await next(page);
  for (const h of ['Sparkspore', 'Cinderroot']) {
    await page.locator('#apPotHerb').selectOption(h);
    await page.getByRole('button', { name: 'Add to the pot' }).click();
  }
  await next(page);
  await page.locator('#apBinder').selectOption('Witchhazel Salve');
  await next(page);
  // The player is told up front which herb text doesn't fit an ointment.
  await page.getByText('The book writes this for a thrown potion, not an ointment.', { exact: false }).waitFor();
  await page.getByRole('button', { name: '6. Send' }).click();
  await page.getByRole('button', { name: 'Ask my GM' }).click();

  await asGM(page);
  await page.getByRole('heading', { name: /The brew the player gets/ }).waitFor();
  const effect = await page.locator('#apGEffect').inputValue();
  assert.match(effect, /Cinderroot: When brewed into a suitable weapon ointment/);
  assert.doesNotMatch(effect, /Sparkspore|2d6/, 'thrown-potion damage is not copied into an ointment');
  assert.equal(await page.locator('#apGSave').inputValue(), '', 'no save DC: nothing in the copied text calls for a save');
  await shot(page, '16-ointment-gm', '.ap-gm');

  // Sent back, the player takes Cinderroot out; the GM screen refills from the new pot.
  await page.getByRole('button', { name: 'Send back to the player' }).click();
  await asPlayer(page);
  await page.getByRole('button', { name: '2. Pot' }).click();
  await page.getByRole('button', { name: 'Take Cinderroot out' }).click();
  await page.getByRole('button', { name: '6. Send' }).click();
  await page.getByRole('button', { name: 'Ask my GM' }).click();
  await asGM(page);
  await page.getByText('The player changed this brew since you last looked', { exact: false }).waitFor();
  assert.doesNotMatch(await page.locator('#apGEffect').inputValue(), /Cinderroot/, 'nothing carries over from the old pot');
  assert.deepEqual(errors, []);
  await ctx.close();
});
