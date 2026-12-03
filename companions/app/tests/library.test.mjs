// Library and Your Adventures (testing feedback, 3 Dec 2026): the Annals of History is now one part of the Library,
// next to a Personal Diary and Publications. Your Adventures reads the same publication records, so a book ticked
// in one shows in the other. Set YS_SHOTS=<folder> to save screenshots.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
import { readFileSync } from 'node:fs';
import { ROOMS, parseRoute } from '../js/router.js';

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

test('the Library keeps the Annals room id, so every scan code still opens it', () => {
  assert.equal(ROOMS.find((r) => r.id === 'annals').title, 'Library');
  assert.deepEqual(parseRoute('#/scan/k7m2qxpa'), { view: 'room', roomId: 'annals', param: 'scan:K7M2QXPA' });
  assert.ok(ROOMS.some((r) => r.id === 'adventures'));
  assert.deepEqual(parseRoute('#/book/7kq2-m9xa'), { view: 'room', roomId: 'annals', param: 'book:7KQ2M9XA' });
});

const FAKE = readFileSync(new URL('./fake-cloud.js', import.meta.url), 'utf8');
async function phone() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 });
  await ctx.route('**/js/cloud.js', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page, errors };
}
const signIn = (page, name = 'Player One') => page.evaluate(async (n) => { await import('./js/cloud.js'); YSFake.signInAs(YSFake.addUser(n, 'player')); }, name);
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test('signed out: diary on this device, books need a code and an account', { skip }, async () => {
  const { ctx, page, errors } = await phone();
  await page.goto(`${base}#/journal`);
  await page.locator('.contents .entry-title').getByText('Library', { exact: true }).waitFor();
  await page.locator('.contents .entry-title').getByText('Your Adventures', { exact: true }).waitFor();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/l1-contents.png`, fullPage: true });

  // The Library opens on the Annals, as before.
  await page.goto(`${base}#/room/annals`);
  await page.getByRole('heading', { level: 1, name: 'Library' }).waitFor();
  await page.getByRole('heading', { name: 'Annals of History' }).waitFor();
  await page.getByRole('tab', { name: 'History of Aelderia' }).waitFor();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/l2-library-annals.png` });

  await page.getByRole('button', { name: 'Publications' }).click();
  await page.getByText('Sign in to unlock your books and adventures').waitFor();
  assert.equal(await page.locator('.lib-badge', { hasText: 'In your library' }).count(), 0, 'nothing is owned without a code');

  await page.getByRole('button', { name: 'Personal Diary' }).click();
  await page.getByText('Saved on this phone or computer only.', { exact: false }).waitFor();
  await page.getByLabel('Title (optional)').fill('Before I had an account');
  await page.getByLabel('What happened, in your words').fill('Notes from the first session.');
  await page.getByRole('button', { name: 'Add to my diary' }).click();
  await page.getByRole('heading', { name: 'Before I had an account' }).waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('signed in: codes unlock books in both places; diary and progress follow the account', { skip }, async () => {
  const { ctx, page, errors } = await phone();
  await page.goto(`${base}#/journal`);
  // Something written on this device before signing in moves up to the account.
  await page.evaluate(() => localStorage.setItem('ys-library-v1', JSON.stringify({ marks: {}, diary: [{ id: 'd0', at: '2026-12-01T10:00:00Z', title: 'Before I had an account', text: 'Notes.' }], torn: [] })));
  await signIn(page);

  // Publications: a wrong code, then the campaign's code.
  await page.goto(`${base}#/room/annals`);
  await page.getByRole('button', { name: 'Publications' }).click();
  await page.getByLabel('Code from the book').fill('NOPE1234');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await page.getByText('That code doesn’t match a book or adventure.').waitFor();
  await page.getByLabel('Code from the book').fill('pubs-ilvr');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await page.getByText('Shadow over Silverwood is in your library.').waitFor();
  await page.locator('.lib-pub', { hasText: 'Shadow over Silverwood' }).getByText('In your library').waitFor();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/l3-publications.png` });
  assert.ok(await fits(page));

  // A book's QR opens the Library and unlocks it straight away.
  await page.goto(`${base}#/book/PUBEGGS2`);
  await page.getByText('Genesis Eggs is in your library.').waitFor();
  await page.getByRole('link', { name: 'Open its chapter' }).waitFor();

  // Your Adventures: the campaign is there; a one-shot is unlocked here with its code.
  await page.goto(`${base}#/room/adventures`);
  await page.getByRole('heading', { name: 'Shadow over Silverwood' }).waitFor();
  assert.equal(await page.getByRole('heading', { name: 'Genesis Eggs' }).count(), 0, 'companion books are not adventures');
  await page.locator('#advS-shadow-over-silverwood').selectOption('playing');
  await page.locator('#advN-shadow-over-silverwood').fill('Session 4, at the old mill');
  await page.locator('#advN-shadow-over-silverwood').press('Tab');
  await page.getByLabel('Code from the book').fill('PUBTROLL');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await page.locator('#advS-troll-bridge').selectOption('completed');
  await page.getByText('2 on your shelf · 1 completed').waitFor();
  await page.getByText('Saved to your account', { exact: false }).waitFor();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/l4-adventures.png` });
  assert.ok(await fits(page));

  // Same records in Publications.
  await page.goto(`${base}#/room/annals`);
  await page.getByRole('button', { name: 'Publications' }).click();
  await page.locator('.lib-pub', { hasText: 'The Troll at the King’s Bridge' }).getByText('Completed').waitFor();

  // Diary: the page from before signing in is in the account; write, tear out, put back.
  await page.getByRole('button', { name: 'Personal Diary' }).click();
  await page.getByRole('heading', { name: 'Before I had an account' }).waitFor();
  await page.getByLabel('Title (optional)').fill('After the bridge');
  await page.getByLabel('What happened, in your words').fill('The troll wants the king’s apology, not gold.');
  await page.getByRole('button', { name: 'Add to my diary' }).click();
  await page.getByRole('heading', { name: 'After the bridge' }).waitFor();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/l5-diary.png` });
  await page.getByRole('button', { name: 'Tear out' }).first().click();
  await page.getByRole('button', { name: 'Tap again to tear it out' }).click();
  await page.getByText('Torn-out pages (1)').click();
  await page.getByRole('button', { name: 'Put it back' }).click();
  await page.getByRole('heading', { name: 'After the bridge' }).waitFor();

  // It follows the account, not the device: wipe this device's copy and it is all still there.
  await page.evaluate(() => localStorage.removeItem('ys-library-v1'));
  await page.reload();
  await page.getByRole('heading', { name: 'After the bridge' }).waitFor();
  await page.getByRole('heading', { name: 'Before I had an account' }).waitFor();
  await page.goto(`${base}#/room/adventures`);
  assert.equal(await page.locator('#advN-shadow-over-silverwood').inputValue(), 'Session 4, at the old mill');

  // Another player on the same phone sees none of it.
  await signIn(page, 'Player Two');
  await page.reload();
  await page.getByText('None yet.', { exact: false }).waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});
