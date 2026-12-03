// Library and Your Adventures (testing feedback, 3 Dec 2026): the Annals of History is now one part of the Library,
// next to a Personal Diary and Publications. Your Adventures reads the same publication records, so a book ticked
// in one shows in the other. Set YS_SHOTS=<folder> to save screenshots.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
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
});

test('Publications and Your Adventures share records; the diary keeps torn-out pages', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

  // Contents: Library and Your Adventures.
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

  // Publications: tick a campaign and a companion book.
  await page.getByRole('button', { name: 'Publications' }).click();
  await page.getByRole('heading', { name: 'Shadow over Silverwood' }).waitFor();
  await page.locator('[data-mine="shadow-over-silverwood"]').check();
  await page.locator('[data-mine="genesis-eggs"]').check();
  await page.getByRole('link', { name: 'Open its chapter' }).waitFor();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/l3-publications.png` });
  assert.ok(await fits());

  // Your Adventures shows the campaign (not the companion book) and adds a one-shot.
  await page.goto(`${base}#/room/adventures`);
  await page.getByRole('heading', { name: 'Shadow over Silverwood' }).waitFor();
  assert.equal(await page.getByRole('heading', { name: 'Genesis Eggs' }).count(), 0, 'companion books are not adventures');
  await page.locator('#advS-shadow-over-silverwood').selectOption('playing');
  await page.locator('#advN-shadow-over-silverwood').fill('Session 4, at the old mill');
  await page.locator('#advN-shadow-over-silverwood').press('Tab');
  await page.locator('#advPick').selectOption('troll-bridge');
  await page.getByRole('button', { name: 'Add to my adventures' }).click();
  await page.locator('#advS-troll-bridge').selectOption('completed');
  await page.getByText('2 on your shelf · 1 completed').waitFor();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/l4-adventures.png` });
  assert.ok(await fits());

  // The one-shot added there is ticked in Publications, with its progress.
  await page.goto(`${base}#/room/annals`);
  await page.getByRole('button', { name: 'Publications' }).click();
  assert.ok(await page.locator('[data-mine="troll-bridge"]').isChecked());
  await page.locator('.lib-pub', { hasText: 'The Troll at the King’s Bridge' }).getByText('Completed').waitFor();

  // Personal Diary: write, tear out (two taps), put back.
  await page.getByRole('button', { name: 'Personal Diary' }).click();
  await page.getByLabel('Title (optional)').fill('After the bridge');
  await page.getByLabel('What happened, in your words').fill('The troll wants the king’s apology, not gold.');
  await page.getByRole('button', { name: 'Add to my diary' }).click();
  await page.getByRole('heading', { name: 'After the bridge' }).waitFor();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/l5-diary.png` });
  await page.getByRole('button', { name: 'Tear out' }).click();
  await page.getByRole('button', { name: 'Tap again to tear it out' }).click();
  await page.getByText('Torn-out pages (1)').click();
  await page.getByRole('button', { name: 'Put it back' }).click();
  await page.getByRole('heading', { name: 'After the bridge' }).waitFor();

  // Everything survives a reload, and the Library remembers the section.
  await page.reload();
  await page.getByRole('heading', { name: 'After the bridge' }).waitFor();
  assert.ok(await fits());
  assert.deepEqual(errors, []);
  await ctx.close();
});
