// The Arcane Forge with accounts: a player links their forger to a GM with the QR code, the GM
// approves with three hidden cards from their own phone, the player rolls, the GM reveals, the
// player finishes. Uses tests/fake-cloud.js in place of the account service (no Supabase needed).
// The real "GM notes are author only" rule is checked against Postgres in cloud-rules.test.mjs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { serve } from './serve.mjs';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* not installed */ }
const skip = chromium ? false : 'Playwright not installed';
const FAKE = readFileSync(new URL('./fake-cloud.js', import.meta.url), 'utf8');
const SHOTS = process.env.YS_SHOTS;

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(0);
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

test('player links a GM by code; GM approves and reveals from their own account', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 });
  await ctx.route('**/js/cloud.js', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
  await page.goto(`${base}#/journal`);
  const ids = await page.evaluate(async () => {
    await import('./js/cloud.js');
    return { gm: YSFake.addUser('Test GM', 'gm'), p: YSFake.addUser('Player One', 'player') };
  });
  const as = (id) => page.evaluate((i) => YSFake.signInAs(i), id);
  const openForge = async (hash = '#/room/arcane-forge') => {
    await page.goto(`${base}#/journal`);
    await page.locator('.contents').waitFor();
    await page.goto(`${base}${hash}`);
    await page.locator('.room-arcane-forge .room-hero h1').waitFor();
  };

  // Player starts a forger in their account and plans a project.
  await as(ids.p);
  await openForge();
  await page.getByLabel('Character name').fill('Brannoc Ashgrip');
  await page.getByRole('button', { name: 'Open the forge' }).click();
  await page.getByText('Saved to your account.').waitFor();
  await page.getByRole('button', { name: /^The Forge/ }).click();
  await page.getByRole('button', { name: 'Make something new' }).click();
  await page.getByLabel('Item', { exact: true }).selectOption('dagger');
  await page.getByRole('button', { name: '3. Hope' }).click();
  await page.getByLabel('Name (optional)').fill('Emberhook');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Ask my GM' }).click();
  await page.getByRole('button', { name: 'Link to my GM' }).click();
  await page.getByRole('button', { name: 'Show a code instead' }).click();
  await page.getByRole('heading', { name: 'Link Brannoc Ashgrip to your GM' }).waitFor();
  const code = (await page.locator('.code-big').innerText()).trim();
  assert.match(code, /^[A-Z2-9]{6}$/);
  await shot('10-link-code');

  // GM uses the code and lands on the forger.
  await as(ids.gm);
  await page.goto(`${base}#/link/${code}`);
  await page.getByRole('button', { name: 'Use code' }).click();
  const open = page.getByRole('link', { name: 'Open Brannoc Ashgrip' });
  await open.waitFor();
  assert.match(await open.getAttribute('href'), /^#\/room\/arcane-forge\/[0-9a-f-]{36}$/);
  await open.click();
  await page.getByText('You are the GM for Player One’s forger.').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Player', exact: true }).count(), 0, 'no role switch when linked');
  await page.getByRole('button', { name: /^Open (?!the)/ }).click();
  for (const [k, t] of [['sound', 'Sound card text.'], ['refined', 'Refined card text.'], ['exceptional', 'Exceptional card text.']]) {
    await page.locator(`#afV${k}Same`).uncheck();
    await page.locator(`#afV${k}E`).fill(t);
    await page.locator(`#afV${k}E`).blur();
  }
  await page.getByRole('button', { name: 'Approve: ready to forge' }).click();
  await page.getByText('Saved to your account.').waitFor();
  const forgerUrl = page.url();

  // Player: linked, can't see the cards, rolls an unused natural 20 (choose).
  await as(ids.p);
  await openForge();
  await page.getByText('Linked to your GM, Test GM.').waitFor();
  await page.getByRole('button', { name: /^The Forge/ }).click();
  await page.getByRole('button', { name: /Emberhook/ }).click();
  await page.getByRole('heading', { name: 'Your GM approved it' }).waitFor();
  assert.equal(await page.getByText('Refined card text.').count(), 0);
  const notesSeen = await page.evaluate(async () => (await import('./js/cloud.js')).getNotes((await (await import('./js/cloud.js')).myCreatures('arcane-forge'))[0].id));
  assert.equal(notesSeen, null, 'the player gets no GM notes');
  for (const [i, d] of [20, 12, 12, 12].entries()) {
    // No blueprint: two dice per stage, the lower counts.
    for (const k of ['a', 'b']) {
      await page.locator(`#afS${i}${k}`).fill(String(d));
      await page.locator(`#afS${i}${k}`).blur();
    }
    await page.locator('[data-act="stage-next"]').click();
  }
  await page.getByRole('button', { name: 'Lock in the result' }).click();
  await page.getByText('An unused natural 20!').waitFor();
  await page.getByText('Saved to your account.').waitFor();

  // GM reveals all three.
  await as(ids.gm);
  await page.goto(`${base}#/journal`);
  await page.goto(forgerUrl);
  await page.getByRole('button', { name: /^Open (?!the)/ }).click();
  await page.getByRole('button', { name: 'Reveal all three versions to the player' }).click();
  await page.getByText('Saved to your account.').waitFor();

  // Player turns them over and chooses Exceptional.
  await as(ids.p);
  await openForge();
  await page.getByRole('button', { name: /^The Forge/ }).click();
  await page.getByRole('button', { name: /Emberhook/ }).click();
  for (const b of ['Sound', 'Refined', 'Exceptional']) await page.getByRole('button', { name: `Turn over the ${b} card` }).click();
  await page.getByLabel('Choose Exceptional').check();
  await shot('11-choose');
  await page.getByRole('button', { name: 'Finish and reveal your item' }).click();
  await page.getByRole('dialog', { name: 'Common item forged' }).getByText('Exceptional card text.').waitFor();
  await page.getByText('Saved to your account.').waitFor();
  const stored = await page.evaluate(() => YSFake.dump().creatures[0].data.items[0]);
  assert.equal(stored.text, 'Exceptional card text.');
  assert.equal(stored.spec.effect, 'Exceptional card text.');
  assert.equal(stored.band, 'exceptional');
  assert.deepEqual(errors, []);
  await ctx.close();
});
