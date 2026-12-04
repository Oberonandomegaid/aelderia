// Obi, the how-to guide, on a phone: he waits in the corner on a page you haven't seen, tapping him walks you
// round it, a page you've seen stays quiet, he can be switched off (and the tours brought back) on the Account
// page, a signed-in account remembers what it has seen, and a GM gets a pop-up the first time they open
// something a player handed them. Uses tests/fake-cloud.js in place of the account service.
// Screenshots: set YS_SHOTS to a folder.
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
const { TOURS } = await import('../js/guide.tours.js');

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(0);
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

async function phone({ fake = false, guide = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 });
  if (fake) await ctx.route('**/js/cloud.js', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
  else await ctx.addInitScript(() => { window.YS_CLOUD_CONFIG = { url: '', key: '' }; });
  if (guide) await ctx.addInitScript(() => { window.YS_GUIDE = true; });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page, errors };
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
const seen = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ys-guide') || '{}').seen || {});

test('every tour has an id, a page to match, words and real poses', () => {
  const poses = ['wave', 'question', 'idea', 'map', 'book', 'laptop', 'cook', 'tinker', 'sleep', 'cheer', 'lantern', 'plant', 'dog', 'umbrella', 'cocoa'];
  const ids = new Set();
  for (const t of TOURS) {
    assert.ok(t.id && !ids.has(t.id), `unique id ${t.id}`);
    ids.add(t.id);
    assert.ok(t.when, `${t.id} has a page to match`);
    assert.ok(t.hello, `${t.id} has a first line`);
    assert.ok(poses.includes(t.pose), `${t.id} pose`);
    if (t.gm) assert.ok(t.title, `${t.id} GM pop-up has a title`);
    else assert.ok(t.steps.length, `${t.id} has steps`);
    for (const s of t.steps) {
      assert.ok(s.title && s.text, `${t.id} step words`);
      assert.ok(poses.includes(s.pose), `${t.id} step pose ${s.pose}`);
    }
    assert.doesNotMatch(JSON.stringify(t), /Project Freedom/i);
  }
});

test('no Obi in automated browsers unless asked for, so he never covers the app’s own tests', { skip }, async () => {
  const { ctx, page, errors } = await phone({ guide: false });
  await page.goto(`${base}#/journal`);
  await page.locator('.contents').waitFor();
  await page.waitForTimeout(900);
  assert.equal(await page.locator('.obi-badge').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('first visit: Obi waits in the corner; tapping him walks round the page; then he stays quiet', { skip }, async () => {
  const { ctx, page, errors } = await phone();
  await page.goto(`${base}#/journal`);
  const badge = page.getByRole('button', { name: /Obi, your guide/ });
  await badge.waitFor();
  await page.getByText('Hello, I’m Obi!').waitFor();
  await shot(page, '01-first-visit');
  await badge.click();
  const card = page.getByRole('dialog');
  await card.getByRole('heading', { name: 'Your Story' }).waitFor();
  assert.match(await card.innerText(), /1 of \d/i);
  await page.getByRole('button', { name: 'Next' }).click();
  await card.getByRole('heading', { name: 'Genesis Egg' }).waitFor();
  // The ring sits on the Genesis Egg chapter.
  const [ring, entry] = await Promise.all([page.locator('.obi-ring').boundingBox(), page.locator('.entry-genesis-egg').boundingBox()]);
  assert.ok(Math.abs(ring.y + 6 - entry.y) < 4 && Math.abs(ring.height - 12 - entry.height) < 4, 'ring around the chapter');
  await shot(page, '02-walkthrough-step');
  await page.getByRole('button', { name: 'Back' }).click();
  await card.getByRole('heading', { name: 'Your Story' }).waitFor();
  // Through to the end.
  while (await page.getByRole('button', { name: 'Next' }).count()) await page.getByRole('button', { name: 'Next' }).click();
  await card.getByRole('heading', { name: 'That’s the tour!' }).waitFor();
  await shot(page, '03-last-step');
  await page.getByRole('button', { name: 'Done' }).click();
  await card.waitFor({ state: 'detached' });
  assert.equal(await badge.count(), 0);
  assert.equal((await seen(page)).contents, 1);
  // Back again later: quiet.
  await page.reload();
  await page.locator('.contents').waitFor();
  await page.waitForTimeout(900);
  assert.equal(await badge.count(), 0);
  // A new page: Obi again, with that page's line. Escape stops a tour.
  await page.goto(`${base}#/room/genesis-egg`);
  await page.getByText('First time with an egg?').waitFor();
  await badge.click();
  await card.getByRole('heading', { name: 'Who you are' }).waitFor();
  await page.keyboard.press('Escape');
  await card.waitFor({ state: 'detached' });
  assert.equal((await seen(page)).genesis, 1);
  // ✕ on the tip means "not now" for that page.
  await page.goto(`${base}#/room/annals`);
  await page.getByText('Welcome to the Library!').waitFor();
  await page.getByRole('button', { name: /Not now/ }).click();
  assert.equal(await badge.count(), 0);
  assert.equal((await seen(page))['library-annals'], 1);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('inner pages get their own tour: the Forge’s front door', { skip }, async () => {
  const { ctx, page, errors } = await phone();
  await page.goto(`${base}#/room/arcane-forge`);
  await page.getByText('Welcome to the Arcane Forge!').waitFor();
  await page.getByLabel('Character name').fill('Brannoc');
  await page.getByRole('button', { name: 'Open the forge' }).click();
  await page.getByText('Four doors here.').waitFor();
  await page.getByRole('button', { name: /Obi, your guide/ }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('dialog').getByRole('heading', { name: 'The Forge' }).waitFor();
  await shot(page, '04-forge-doors');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Account: switch Obi off, and bring every tour back', { skip }, async () => {
  const { ctx, page, errors } = await phone();
  await page.goto(`${base}#/account`);
  const box = page.locator('#obiSettings');
  await box.waitFor();
  await page.getByRole('button', { name: /Obi, your guide/ }).waitFor();
  await shot(page, '05-account-settings');
  await page.getByLabel('Show Obi').uncheck();
  await page.getByText('Obi is off.').waitFor();
  assert.equal(await page.locator('.obi-badge').count(), 0);
  await page.goto(`${base}#/journal`);
  await page.locator('.contents').waitFor();
  await page.waitForTimeout(900);
  assert.equal(await page.locator('.obi-badge').count(), 0, 'off means off');
  // Bring the tours back: switches him on again too.
  await page.goto(`${base}#/account`);
  await page.getByRole('button', { name: 'Show me all the tours again' }).click();
  assert.equal(await page.getByLabel('Show Obi').isChecked(), true);
  await page.goto(`${base}#/journal`);
  await page.getByRole('button', { name: /Obi, your guide/ }).waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('signed in: the account remembers what Obi has shown, on any device', { skip }, async () => {
  const { ctx, page, errors } = await phone({ fake: true });
  await page.goto(`${base}#/journal`);
  const id = await page.evaluate(async () => {
    await import('./js/cloud.js');
    const p = YSFake.addUser('Player One', 'player');
    YSFake.signInAs(p);
    return p;
  });
  await page.reload();
  await page.getByRole('button', { name: /Obi, your guide/ }).click();
  await page.getByRole('button', { name: 'Stop' }).click();
  await page.waitForFunction((i) => YSFake.dump().users[i].guide?.seen?.contents === 1, id, { timeout: 5000 });
  // "Another device": nothing in this browser's own list, same account.
  await page.evaluate(() => localStorage.removeItem('ys-guide'));
  await page.reload();
  await page.locator('.contents').waitFor();
  await page.waitForTimeout(1200);
  assert.equal(await page.locator('.obi-badge').count(), 0, 'seen on the account');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('GM pop-up the first time a GM opens a forger a player handed them, then never again', { skip }, async () => {
  const { ctx, page, errors } = await phone({ fake: true });
  await page.goto(`${base}#/journal`);
  const fid = await page.evaluate(async () => {
    await import('./js/cloud.js');
    const { blankForger } = await import('./rooms/arcane-forge.js');
    const gm = YSFake.addUser('Test GM', 'gm');
    const p = YSFake.addUser('Player One', 'player');
    YSFake.seat(gm, p);
    const id = YSFake.seed(p, 'arcane-forge', 'Brannoc', blankForger('Brannoc'), gm);
    YSFake.signInAs(gm);
    return id;
  });
  await page.goto(`${base}#/room/arcane-forge/${fid}`);
  const card = page.getByRole('dialog');
  await card.getByRole('heading', { name: 'A player handed you their forger' }).waitFor();
  assert.match(await card.innerText(), /GM/);
  await shot(page, '06-gm-first-forger');
  await page.getByRole('button', { name: 'Show me' }).click();
  await card.getByRole('heading', { name: 'The Forge' }).waitFor();
  await shot(page, '07-gm-show-me');
  await page.getByRole('button', { name: 'Stop' }).click();
  await card.waitFor({ state: 'detached' });
  assert.equal((await seen(page))['gm-forge'], 1);
  await page.goto(`${base}#/journal`);
  await page.goto(`${base}#/room/arcane-forge/${fid}`);
  await page.getByText('You are the GM for Player One’s forger.').waitFor();
  await page.waitForTimeout(1000);
  assert.equal(await card.count(), 0, 'only the first time');
  assert.deepEqual(errors, []);
  await ctx.close();
});
