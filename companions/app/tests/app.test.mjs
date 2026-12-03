// Browser tests: the journal opens, rooms load only when opened, the way home works,
// and nothing scrolls sideways on a phone. Uses the Playwright that is already installed;
// skipped if it isn't there.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* not installed */ }
const skip = chromium ? false : 'Playwright not installed';

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(0);
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

async function phonePage({ reducedMotion = 'reduce' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion });
  // These tests run with accounts switched off, so they never reach the live account service.
  await ctx.addInitScript(() => { window.YS_CLOUD_CONFIG = { url: '', key: '' }; });
  const page = await ctx.newPage();
  const requested = [];
  page.on('request', (r) => requested.push(new URL(r.url()).pathname));
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { page, requested, errors, ctx };
}
const roomFiles = (list) => list.filter((p) => p.includes('/rooms/'));
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test('opening the app loads no room code or room styles', { skip }, async () => {
  const { page, requested, errors, ctx } = await phonePage();
  await page.goto(base);
  await page.getByRole('heading', { name: 'Your Story' }).waitFor();
  await page.waitForLoadState('networkidle');
  assert.deepEqual(roomFiles(requested), []);
  assert.ok(await noSideScroll(page));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('cover -> contents -> room -> back, loading only that room', { skip }, async () => {
  const { page, requested, errors, ctx } = await phonePage({ reducedMotion: 'no-preference' });
  await page.goto(base);
  await page.getByRole('link', { name: /Open your journal/ }).click();
  await page.waitForURL(/#\/journal$/);
  assert.equal(await page.locator('.contents a').count(), 6);
  await page.waitForLoadState('networkidle');
  assert.deepEqual(roomFiles(requested), [], 'contents page loads no rooms');

  await page.getByRole('link', { name: /Genesis Egg/ }).click();
  await page.getByRole('heading', { level: 1, name: 'Genesis Egg' }).waitFor();
  await page.locator('.room-genesis-egg .card').waitFor();
  await page.waitForLoadState('networkidle');
  assert.deepEqual(roomFiles(requested).sort(), ['/rooms/genesis-egg.css', '/rooms/genesis-egg.js', '/rooms/genesis-egg.rules.js']);
  assert.ok(await noSideScroll(page));

  await page.getByRole('link', { name: 'Your Story' }).click();
  await page.waitForURL(/#\/journal$/);
  await page.locator('.contents').waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('every room opens straight from a link, fits a phone, and shows a way home', { skip }, async () => {
  for (const id of ['genesis-egg', 'arcane-forge', 'apothecaria', 'annals', 'hallowed-halls', 'adventures']) {
    const { page, requested, errors, ctx } = await phonePage();
    await page.goto(`${base}#/room/${id}`);
    await page.locator(`.room-${id} .room-hero h1`).waitFor();
    await page.waitForLoadState('networkidle');
    // Your Adventures shares the Library's code form.
    assert.ok(roomFiles(requested).every((p) => p.includes(`/rooms/${id}.`) || p.includes(`/rooms/${id}-`) || (id === 'adventures' && p.includes('/rooms/library.'))), `${id} loaded only itself: ${roomFiles(requested)}`);
    assert.ok(await page.locator('#homeBar').isVisible(), `${id} home link visible`);
    assert.ok(await noSideScroll(page), `${id} no sideways scroll`);
    if (id !== 'adventures' && id !== 'hallowed-halls') assert.ok(await page.locator('.badge', { hasText: 'Sample' }).count() >= 1, `${id} sample badge shown`);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('GM notes stay hidden from the player view', { skip }, async () => {
  const { page, ctx } = await phonePage();
  await page.goto(`${base}#/room/genesis-egg`);
  await page.locator('.room-genesis-egg .card').waitFor();
  assert.equal(await page.locator('.card-gm').count(), 0);
  await page.getByRole('button', { name: 'GM', exact: true }).click();
  await page.locator('.card-gm').waitFor();
  assert.equal(await page.locator('.card-gm').count(), 1);
  await ctx.close();
});

test('sealed lore card turns over with a tap', { skip }, async () => {
  const { page, ctx } = await phonePage();
  await page.goto(`${base}#/room/annals`);
  await page.getByRole('button', { name: /Turn over/ }).click();
  await page.getByRole('heading', { name: 'A sealed entry' }).waitFor();
  await ctx.close();
});

test('unknown page shows a friendly message', { skip }, async () => {
  const { page, ctx } = await phonePage();
  await page.goto(`${base}#/room/nowhere`);
  await page.getByRole('heading', { name: 'Page not found' }).waitFor();
  await ctx.close();
});
