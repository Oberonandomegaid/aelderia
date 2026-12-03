// The Annals of History room on a phone: a GM writes sealed lore, seats a player with a table
// code and reveals one entry; the player sees only that entry, face down, and turns it over.
// Uses tests/fake-cloud.js in place of the account service (no Supabase needed).
// Set YS_SHOTS=<folder> to save phone screenshots along the way.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { serve } from './serve.mjs';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* not installed */ }
const skip = chromium ? false : 'Playwright not installed';
const SHOTS = process.env.YS_SHOTS;
const FAKE = readFileSync(new URL('./fake-cloud.js', import.meta.url), 'utf8');

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(0);
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

async function phone({ fake = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 });
  if (fake) await ctx.route('**/js/cloud.js', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page, errors };
}
const shot = async (page, name, opts = {}) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, ...opts }); };
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
// Opens the Annals on the "From your GM" tab (the History tab is tested in annals-history.test.mjs).
const openAnnals = async (page, heading) => {
  await page.goto(`${base}#/journal`);
  await page.goto(`${base}#/room/annals`);
  await page.getByRole('tab', { name: 'From your GM' }).click();
  await page.getByRole('heading', { name: heading }).waitFor();
};

test('signed out: a marked sample card and a way to sign in', { skip }, async () => {
  const { ctx, page, errors } = await phone();
  await openAnnals(page, 'Sealed by your GM');
  await page.getByText('Sample', { exact: true }).waitFor({ state: 'attached' });
  assert.ok(await page.getByRole('link', { name: 'Sign in or make an account' }).isVisible());
  await shot(page, '01-signed-out');
  await page.getByRole('button', { name: 'Turn over the sealed card' }).click();
  await page.getByRole('heading', { name: 'A sealed entry' }).waitFor();
  assert.ok(await noSideScroll(page));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('GM writes and reveals; the player only ever sees what was revealed to them', { skip }, async () => {
  const { ctx, page, errors } = await phone();
  await page.goto(`${base}#/journal`);
  const ids = await page.evaluate(async () => {
    await import('./js/cloud.js');
    return { gm: YSFake.addUser('Test GM', 'gm'), p1: YSFake.addUser('Player One', 'player'), p2: YSFake.addUser('Player Two', 'player') };
  });
  const as = (id) => page.evaluate((i) => YSFake.signInAs(i), id);

  // GM writes a sealed entry.
  await as(ids.gm);
  await openAnnals(page, 'Write an entry');
  await page.getByRole('button', { name: 'Write a new entry' }).click();
  await page.getByRole('button', { name: 'Historical reveal' }).click();
  await page.getByLabel('Title').fill('Sample entry one (placeholder)');
  await page.getByLabel('When in the world').fill('GM’s own wording goes here');
  await page.getByLabel('What the players learn').fill('Placeholder text. The GM writes the real lore from their own campaign.');
  await shot(page, '02-gm-write');
  await page.getByRole('button', { name: 'Save sealed entry' }).click();
  await page.getByText('Saved sealed.').waitFor();
  await page.getByText('Sealed. No player has it yet.').waitFor();

  // A second entry that stays sealed.
  await page.getByRole('button', { name: 'Write a new entry' }).click();
  await page.getByLabel('Title').fill('Sample entry two (stays sealed)');
  await page.getByLabel('What the players learn').fill('The player must never see this.');
  await page.getByRole('button', { name: 'Save sealed entry' }).click();
  await page.getByText('Saved sealed.').waitFor();

  // Table code.
  await page.getByRole('button', { name: 'Show my table code' }).click();
  await page.getByRole('heading', { name: 'Your table code' }).waitFor();
  const code = (await page.locator('.code-big').innerText()).trim();
  assert.match(code, /^[A-Z2-9]{6}$/);
  await page.locator('.code-panel').scrollIntoViewIfNeeded();
  await shot(page, '03-gm-table-code');

  // Player One joins the table; nothing revealed yet.
  await as(ids.p1);
  await openAnnals(page, 'Your Annals');
  await page.getByText('Nothing here yet.').waitFor();
  await page.getByLabel('Table code').fill(code.toLowerCase());
  await page.getByRole('button', { name: 'Join table' }).click();
  await page.getByText('You joined Test GM’s table.').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Turn over the sealed card' }).count(), 0);

  // GM reveals entry one to Player One only.
  await as(ids.gm);
  await openAnnals(page, 'Your entries');
  const one = page.locator('.an-entry', { hasText: 'Sample entry one' });
  await one.getByRole('button', { name: 'Reveal to players' }).click();
  await one.locator('.an-people li', { hasText: 'Player One' }).getByRole('button', { name: 'Reveal' }).click();
  await page.locator('.an-entry', { hasText: 'Sample entry one' }).getByText('Waiting to be turned over').waitFor();
  await page.locator('.an-entry', { hasText: 'Sample entry one' }).getByText('Revealed to 1 of 1. 0 turned it over.').waitFor();
  await page.locator('.an-entry', { hasText: 'Sample entry one' }).scrollIntoViewIfNeeded();
  await shot(page, '04-gm-reveal');
  await page.locator('.an-entry', { hasText: 'Sample entry one' }).getByRole('button', { name: 'What players see' }).click();
  await page.locator('.an-preview h3').waitFor();
  await page.locator('.an-preview').scrollIntoViewIfNeeded();
  await shot(page, '05-gm-preview');
  assert.ok(await noSideScroll(page));

  // Player One: one sealed card waiting, the other entry is nowhere.
  await as(ids.p1);
  await openAnnals(page, 'New from your GM');
  await page.getByText('One sealed entry is waiting.').waitFor();
  assert.equal(await page.getByText('Sample entry two').count(), 0);
  assert.equal(await page.getByText('The player must never see this.').count(), 0);
  await shot(page, '06-player-sealed');
  await page.getByRole('button', { name: 'Turn over the sealed card' }).click();
  await page.getByRole('heading', { name: 'Sample entry one (placeholder)' }).waitFor();
  await shot(page, '07-player-turned-over');
  // After a reload it sits in the Annals timeline, turned over.
  await openAnnals(page, 'Your Annals');
  await page.locator('.an-timeline').getByRole('heading', { name: 'Sample entry one (placeholder)' }).waitFor();
  assert.equal(await page.getByRole('heading', { name: 'New from your GM' }).count(), 0);
  await page.locator('.an-filter').getByRole('button', { name: /History/ }).click();
  await page.locator('.an-timeline').getByText('Revealed by').waitFor();
  await page.getByRole('button', { name: /Discoveries/ }).click();
  await page.getByText('Nothing of this kind yet.').waitFor();
  await page.getByRole('button', { name: /All/ }).click();
  await shot(page, '08-player-annals', { fullPage: true });
  assert.ok(await noSideScroll(page));

  // GM sees it was turned over; Player Two (not at the table) sees nothing and can't be picked.
  await as(ids.gm);
  await openAnnals(page, 'Your entries');
  await page.locator('.an-entry', { hasText: 'Sample entry one' }).getByText('1 turned it over.').waitFor();
  assert.equal(await page.getByText('Player Two').count(), 0);
  await as(ids.p2);
  await openAnnals(page, 'Your Annals');
  await page.getByText('Nothing here yet.').waitFor();

  // GM hides it again: it leaves Player One's Annals.
  await as(ids.gm);
  await openAnnals(page, 'Your entries');
  const again = page.locator('.an-entry', { hasText: 'Sample entry one' });
  await again.getByRole('button', { name: 'Reveal to players' }).click();
  await again.getByRole('button', { name: 'Hide again' }).click();
  await page.locator('.an-entry', { hasText: 'Sample entry one' }).getByText('Sealed. No player has it yet.').waitFor();
  await as(ids.p1);
  await openAnnals(page, 'Your Annals');
  await page.getByText('Nothing here yet.').waitFor();

  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a phone still holding older accounts code is asked to reload, not shown an error', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, reducedMotion: 'reduce' });
  const OLD = FAKE.replace(/export async function (saveLore|revealedLore)\b/g, 'async function _old_$1');
  await ctx.route('**/js/cloud.js', (r) => r.fulfill({ contentType: 'text/javascript', body: OLD }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}#/journal`);
  await page.evaluate(async () => { await import('./js/cloud.js'); YSFake.signInAs(YSFake.addUser('Test GM', 'gm')); });
  await page.goto(`${base}#/room/annals`);
  await page.getByRole('tab', { name: 'From your GM' }).click();
  await page.getByRole('heading', { name: 'The app was just updated' }).waitFor();
  assert.ok(await page.getByRole('button', { name: 'Reload now' }).isVisible());
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the GM’s page notices a player joining, and the player’s page notices new lore, without reopening', { skip }, async () => {
  const { ctx, page, errors } = await phone();
  await page.goto(`${base}#/journal`);
  const ids = await page.evaluate(async () => {
    await import('./js/cloud.js');
    return { gm: YSFake.addUser('Test GM', 'gm'), p1: YSFake.addUser('Tester Two', 'player') };
  });
  // GM has the Annals open, showing the table code. Nobody yet.
  await page.evaluate((i) => YSFake.signInAs(i), ids.gm);
  await openAnnals(page, 'Your entries');
  await page.getByText('Nobody yet.').waitFor();
  await page.getByRole('button', { name: 'Show my table code' }).click();
  // The player joins from their own phone (here: written straight into the test database).
  await page.evaluate(([gm, p]) => YSFake.seat(gm, p), [ids.gm, ids.p1]);
  await page.getByText('Tester Two joined your table.').waitFor({ timeout: 9000 });
  await page.locator('.an-people', { hasText: 'Tester Two' }).waitFor();
  // GM writes and reveals an entry; the player's open page picks it up.
  await page.getByRole('button', { name: 'Write a new entry' }).click();
  await page.getByLabel('Title').fill('Test entry (placeholder)');
  await page.getByRole('button', { name: 'Save sealed entry' }).click();
  await page.getByText('Saved sealed.').waitFor();
  await page.evaluate((i) => YSFake.signInAs(i), ids.p1);
  await openAnnals(page, 'Your Annals');
  await page.getByText('Nothing here yet.').waitFor();
  await page.evaluate(async ([gm, p]) => {
    const c = await import('./js/cloud.js');
    YSFake.signInAs(gm);
    const [e] = await c.myLore();
    await c.setLoreRevealed(e.id, p, true);
    YSFake.signInAs(p);
  }, [ids.gm, ids.p1]);
  await page.getByText('Your GM has revealed something new.').waitFor({ timeout: 9000 });
  await page.getByRole('button', { name: 'Turn over the sealed card' }).waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});
