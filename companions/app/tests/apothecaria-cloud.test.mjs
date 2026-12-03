// The Apothecaria with accounts: a player links their apothecary to a GM with the QR code, the GM approves
// from their own account with a hidden effect, the player brews and drinks it, and only then does the GM turn
// the hidden effect over. Uses tests/fake-cloud.js in place of the account service (no Supabase needed).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { serve } from './serve.mjs';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* not installed */ }
const skip = chromium ? false : 'Playwright not installed';
const FAKE = readFileSync(new URL('./fake-cloud.js', import.meta.url), 'utf8');

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(0);
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

test('player links a GM by code; the hidden effect stays in the GM’s notes until it is turned over', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await ctx.route('**/js/cloud.js', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}#/journal`);
  const ids = await page.evaluate(async () => {
    await import('./js/cloud.js');
    return { gm: YSFake.addUser('Test GM', 'gm'), p: YSFake.addUser('Player One', 'player') };
  });
  const as = (id) => page.evaluate((i) => YSFake.signInAs(i), id);
  const openRoom = async (hash = '#/room/apothecaria') => {
    await page.goto(`${base}#/journal`);
    await page.locator('.contents').waitFor();
    await page.goto(`${base}${hash}`);
    await page.locator('.room-apothecaria .room-hero h1').waitFor();
  };
  const saved = () => page.getByText('Saved to your account.').waitFor();
  const playerData = () => page.evaluate(() => YSFake.dump().creatures[0].data);

  // Player: an apothecary in their account, a herb and a binder, one brew sent.
  await as(ids.p);
  await openRoom();
  await page.getByLabel('Character name').fill('Wren Tallowmere');
  await page.getByRole('button', { name: 'Open the apothecary' }).click();
  await saved();
  await page.getByRole('button', { name: /^The Satchel/ }).click();
  await page.locator('#apAddHerb summary').click();
  await page.locator('#apHName').selectOption('Flameleaf');
  await page.locator('#apAddHerb').getByRole('button', { name: 'Add to satchel' }).click();
  await page.locator('#apAddBinder summary').click();
  await page.locator('#apBName').selectOption('Spring Water');
  await page.locator('#apAddBinder').getByRole('button', { name: 'Add to satchel' }).click();
  await page.getByRole('button', { name: '‹ Front door' }).click();
  await page.getByRole('button', { name: /^The Brewing Table/ }).click();
  await page.getByRole('button', { name: 'Make a new brew' }).click();
  await page.getByRole('button', { name: '2. Pot' }).click();
  await page.locator('#apPotHerb').selectOption('Flameleaf');
  await page.getByRole('button', { name: 'Add to the pot' }).click();
  await page.getByRole('button', { name: '3. Binder' }).click();
  await page.locator('#apBinder').selectOption('Spring Water');
  await page.getByRole('button', { name: '4. Aim' }).click();
  await page.getByLabel('Name (optional)').fill('Hearthwarm Draught');
  await page.getByRole('button', { name: '6. Send' }).click();
  await page.getByRole('button', { name: 'Ask my GM' }).click();
  await page.getByRole('button', { name: 'Link to my GM' }).click();
  await page.getByRole('button', { name: 'Show a code instead' }).click();
  await page.getByRole('heading', { name: 'Link Wren Tallowmere to your GM' }).waitFor();
  const code = (await page.locator('.code-big').innerText()).trim();

  // GM uses the code and lands in the apothecary.
  await as(ids.gm);
  await page.goto(`${base}#/link/${code}`);
  await page.getByRole('button', { name: 'Use code' }).click();
  const open = page.getByRole('link', { name: 'Open Wren Tallowmere' });
  await open.waitFor();
  assert.match(await open.getAttribute('href'), /^#\/room\/apothecaria\/[0-9a-f-]{36}$/);
  await open.click();
  await page.getByText('You are the GM for Player One’s apothecary.').waitFor();
  await page.getByRole('button', { name: 'Open Hearthwarm Draught' }).click();
  await page.locator('#apGEffect').fill('Resistance to cold damage for 1 hour.');
  await page.locator('#apGEffect').blur();
  await page.locator('#apGSecret').fill('Secretly, the drinker glows faintly in the dark.');
  await page.locator('#apGSecret').blur();
  await page.getByRole('button', { name: 'Approve: ready to brew' }).click();
  await saved();
  const roomUrl = page.url();
  assert.doesNotMatch(JSON.stringify(await playerData()), /glows faintly/, 'the hidden effect is not in the player’s record');

  // Player brews, bottles and drinks it.
  await as(ids.p);
  await openRoom();
  await page.getByText('Linked to your GM, Test GM.').waitFor();
  await page.getByRole('button', { name: /^The Brewing Table/ }).click();
  await page.getByRole('button', { name: /Hearthwarm Draught/ }).click();
  assert.equal(await page.getByText('glows faintly').count(), 0);
  await page.getByRole('button', { name: 'Start brewing' }).click();
  await page.getByRole('button', { name: 'Tap again: use the ingredients and start' }).click();
  await page.getByRole('button', { name: 'Finish the time' }).click();
  await page.locator('#apC1').fill('15');
  await page.locator('#apC1').blur();
  await page.getByRole('button', { name: 'Lock in the result' }).click();
  await page.getByRole('button', { name: 'Bottle it' }).click();
  await page.getByRole('button', { name: 'Drink it' }).click();
  await page.getByRole('button', { name: 'Tap again: it’s used up' }).click();
  await saved();
  assert.doesNotMatch(JSON.stringify(await playerData()), /glows faintly/);

  // GM turns it over; the player sees it.
  await as(ids.gm);
  await page.goto(`${base}#/journal`);
  await page.goto(roomUrl);
  await page.getByRole('button', { name: 'Reveal it in the Satchel' }).click();
  await page.getByRole('button', { name: 'It was used: reveal it to the player' }).click();
  await saved();
  await as(ids.p);
  await openRoom();
  await page.getByRole('button', { name: 'See it in the Satchel' }).click();
  await page.getByRole('button', { name: /Your GM has turned something over/ }).click();
  await page.getByText('glows faintly', { exact: false }).first().waitFor();
  await saved();
  assert.deepEqual(errors, []);
  await ctx.close();
});
