// The egg pictures: plain until the first infusion, then the Aspect's own shell coming through.
// Screenshots at iPad size: set YS_SHOTS to a folder.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, statSync } from 'node:fs';
import { serve } from './serve.mjs';
import { ASPECT_FAMILIES } from '../rooms/genesis-egg.rules.js';
import { eggArt, PLAIN_EGG } from '../js/art.js';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* not installed */ }
const skip = chromium ? false : 'Playwright not installed';
const SHOTS = process.env.YS_SHOTS;
const file = (path) => new URL(`../art/${path}`, import.meta.url);

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(0);
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

test('every Aspect has its own egg, and each picture is small', () => {
  const paths = [PLAIN_EGG];
  for (const aspect of Object.values(ASPECT_FAMILIES).flat()) {
    assert.ok(eggArt(aspect), `${aspect} has an egg`);
    paths.push(eggArt(aspect));
  }
  assert.equal(new Set(paths).size, 26);
  for (const path of paths) {
    assert.ok(existsSync(file(path)), `${path} exists`);
    assert.ok(statSync(file(path)).size < 90 * 1024, `${path} is under 90 KB`);
  }
  assert.equal(eggArt('Other'), '');
});

test('the shell comes through a little more with each infusion', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 });
  const page = await ctx.newPage();
  const loaded = [];
  page.on('request', (r) => { const m = r.url().match(/art\/eggs\/([\w-]+)\.webp/); if (m) loaded.push(m[1]); });
  const shot = async (name) => {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator('.ge-egg img').evaluateAll((all) => Promise.all(all.map((i) => i.decode())));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
  };
  await page.goto(`${base}#/room/genesis-egg`);
  await page.getByLabel('Bonded character').fill('Thalor');
  await page.getByRole('button', { name: 'Start the egg' }).click();
  await page.getByLabel('Aspect', { exact: true }).selectOption('Fire');
  await shot('egg-0');
  assert.equal(await page.locator('.ge-egg-plain').count(), 1, 'choosing an Aspect does not change the egg yet');
  assert.deepEqual([...new Set(loaded)], ['plain'], 'only the plain egg is fetched');

  let before = 0;
  for (const n of [1, 2, 3, 4]) {
    if (n === 4) await page.getByLabel('Name your creature').fill('Ember');
    await page.getByRole('button', { name: `Make infusion ${n}` }).click();
    await page.getByRole('img', { name: `Your egg, glowing Fire, ${n} of 4 infusions` }).waitFor();
    await shot(`egg-${n}`);
    const seen = Number(await page.locator('.ge-shell').evaluate((e) => getComputedStyle(e).opacity));
    assert.ok(seen > before, `infusion ${n} shows more of the shell`);
    before = seen;
  }
  assert.equal(before, 1, 'the fourth infusion shows it in full');
  assert.equal(await page.locator('.ge-egg img').count(), 1, 'the plain egg is no longer needed underneath');
  assert.deepEqual([...new Set(loaded)].sort(), ['fire', 'plain'], 'no other egg is fetched');
  await ctx.close();
});
