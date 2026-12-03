// The History of Aelderia in the Annals room, on a phone: blurred pages in date order, filled in
// by scanning a page's code (a QR link or typed), then scratched away to reveal the page.
// Uses tests/fake-cloud.js in place of the account service, with three marked test pages.
// For screenshots of the real pages, point YS_HISTORY_JSON at the private pages file and set YS_SHOTS.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* not installed */ }
const skip = chromium ? false : 'Playwright not installed';
const SHOTS = process.env.YS_SHOTS;
const FAKE = readFileSync(new URL('./fake-cloud.js', import.meta.url), 'utf8');
const REAL = process.env.YS_HISTORY_JSON ? JSON.parse(readFileSync(process.env.YS_HISTORY_JSON, 'utf8')) : null;
const REPO = fileURLToPath(new URL('../../../', import.meta.url));

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(0);
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

async function phone({ motion = 'reduce' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: motion, deviceScaleFactor: SHOTS ? 2 : 1 });
  await ctx.route('**/js/cloud.js', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
  // Art lives outside the app folder (oneshots/...); serve it from the repository.
  await ctx.route('**/oneshots/**', (r) => {
    const path = decodeURIComponent(new URL(r.request().url()).pathname).replace(/^.*?\/oneshots\//, 'oneshots/');
    try { r.fulfill({ contentType: 'image/jpeg', body: readFileSync(REPO + path) }); } catch { r.fulfill({ status: 404 }); }
  });
  if (REAL) await ctx.addInitScript((h) => { window.YS_FAKE_HISTORY = h; }, REAL);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}#/journal`);
  return { ctx, page, errors };
}
const shot = async (page, name, opts = {}) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, ...opts }); };
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const signIn = (page) => page.evaluate(async () => { await import('./js/cloud.js'); YSFake.signInAs(YSFake.addUser('Player One', 'player')); });
const codeOf = (i) => (REAL ? REAL[i].code : ['TESTAAAA', 'TESTBBBB', 'TESTCCCC'][i]);
const titleOf = (i) => (REAL ? REAL[i].title : ['Test page one', 'Test page two', 'Test page three'][i]);
const count = REAL ? REAL.length : 3;

test('signed out: every page is blurred, nothing readable, and scanning asks you to sign in', { skip }, async () => {
  const { ctx, page, errors } = await phone();
  await page.goto(`${base}#/room/annals`);
  await page.getByRole('heading', { name: 'The History of Aelderia' }).waitFor();
  // The timeline comes first: general history readable by everyone, the adventure pages blurred between.
  await page.getByText(`0 of ${count} pages filled in.`, { exact: false }).waitFor();
  await page.getByRole('heading', { name: 'The regions are united' }).waitFor();
  await page.getByRole('heading', { name: 'Silverwood is founded' }).waitFor();
  assert.equal(await page.locator('.tl-page').count(), 0, 'one-shots stay off the timeline until played');
  await page.getByRole('img', { name: /The twelve months, in order: Aethelwain/ }).waitFor();
  assert.equal(await page.getByText('Magister Othrelis Var').count(), 0, 'the Genesis Eggs journals stay blank without the book');
  assert.equal(await page.getByText(titleOf(0)).count(), 0);
  await shot(page, '15-timeline-signed-out', { fullPage: true });
  assert.ok(await noSideScroll(page));
  await page.getByRole('button', { name: 'Open the book of pages' }).click();
  assert.equal(await page.locator('.hp-contents button').count(), count);
  assert.equal(await page.getByText(titleOf(0)).count(), 0);
  await page.getByText('This page is still unwritten').first().waitFor();
  await shot(page, '10-history-unwritten');
  assert.ok(await noSideScroll(page));

  // A QR link while signed out keeps the code until you sign in.
  await page.goto(`${base}#/scan/${codeOf(1).toLowerCase()}`);
  await page.getByText('Sign in and this page fills in straight after.').waitFor();
  await signIn(page);
  await page.goto(`${base}#/journal`);
  await page.goto(`${base}#/room/annals`);
  await page.getByText(`1 of ${count} pages filled in.`).waitFor();
  await page.getByRole('button', { name: 'Reveal the whole page' }).waitFor({ state: 'attached' }).catch(() => {});
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('scanning fills in the right page, and only that page; a wrong code is refused', { skip }, async () => {
  const { ctx, page, errors } = await phone();
  await signIn(page);
  await page.goto(`${base}#/room/annals`);
  await page.getByText(`0 of ${count} pages filled in.`, { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Open the book of pages' }).click();
  await page.getByLabel('Page code').fill('NOTACODE');
  await page.getByRole('button', { name: 'Fill in' }).click();
  await page.getByText('That code doesn’t match a page in the Annals.').waitFor();

  await page.goto(`${base}#/scan/${codeOf(count - 1)}`);
  await page.getByRole('heading', { name: titleOf(count - 1) }).waitFor();
  await page.getByText(`1 of ${count} pages filled in.`).waitFor();
  assert.equal(await page.locator('.hp-scratch').count(), 0, 'reduced motion: no scratching, just the page');
  assert.equal(new URL(page.url()).hash, '#/room/annals', 'the code leaves the address bar');
  // The other pages stay blurred.
  await page.locator('.hp-contents button').first().click();
  await page.getByText('This page is still unwritten').first().waitFor();
  assert.equal(await page.getByText(titleOf(0)).count(), 0);
  // Typing a code on its page works too, with spaces and lower case.
  await page.getByLabel('Page code').fill(` ${codeOf(0).toLowerCase()} `);
  await page.getByRole('button', { name: 'Fill in' }).click();
  await page.getByRole('heading', { name: titleOf(0) }).waitFor();
  await page.getByText(`2 of ${count} pages filled in.`).waitFor();
  assert.ok(await noSideScroll(page));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('with motion on, the old ink scratches away under a finger, or with one button', { skip }, async () => {
  const { ctx, page, errors } = await phone({ motion: 'no-preference' });
  await signIn(page);
  const target = REAL ? REAL.findIndex((p) => p.id === 'prison-without-doors') : 1;
  await page.goto(`${base}#/scan/${codeOf(target)}`);
  const canvas = page.locator('.hp-scratch');
  await canvas.waitFor();
  await page.waitForTimeout(400);
  await shot(page, '11-history-ink');
  // Rub part of the page.
  const box = await canvas.boundingBox();
  const vh = 844;
  await page.mouse.move(box.x + 20, Math.max(box.y + 40, 120));
  await page.mouse.down();
  for (let y = Math.max(box.y + 40, 120); y < Math.min(box.y + box.height, vh - 40); y += 22) {
    await page.mouse.move(box.x + box.width - 20, y, { steps: 4 });
    await page.mouse.move(box.x + 20, y + 11, { steps: 4 });
  }
  await page.mouse.up();
  await shot(page, '12-history-scratching');
  // Finish with the button (also the way in for anyone who can't rub).
  if (await page.getByRole('button', { name: 'Reveal the whole page' }).count()) await page.getByRole('button', { name: 'Reveal the whole page' }).click();
  await page.locator('.hp-scratch').waitFor({ state: 'detached' });
  await page.getByRole('heading', { name: titleOf(target) }).waitFor();
  await shot(page, '13-history-revealed', { fullPage: true });
  // Opening it again: already scratched, no ink.
  await page.goto(`${base}#/journal`);
  await page.goto(`${base}#/room/annals`);
  await page.getByRole('heading', { name: titleOf(target) }).waitFor();
  assert.equal(await page.locator('.hp-scratch').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the timeline: a filled-in page shows its title and opens; the Genesis Eggs journals fill in with the book', { skip }, async () => {
  const { ctx, page, errors } = await phone();
  await signIn(page);
  await page.goto(`${base}#/scan/${codeOf(0)}`);
  await page.getByRole('heading', { name: titleOf(0) }).waitFor();
  await page.getByRole('button', { name: '‹ The timeline' }).click();
  await page.getByRole('heading', { name: 'The Fallen Sky' }).waitFor();
  await page.getByRole('button', { name: new RegExp(titleOf(0)) }).waitFor();
  assert.equal(await page.locator('.tl-page').count(), 1, 'only the played one-shot joins the timeline');
  assert.equal(await page.getByText('Magister Othrelis Var').count(), 0);
  // Add the Genesis Eggs book: the blank journal fills in.
  await page.evaluate(async () => { const c = await import('./js/cloud.js'); const codes = globalThis.YS_FAKE_PUB_CODES || {}; const code = Object.keys(codes).find((k) => codes[k] === 'genesis-eggs'); if (code) await c.unlockPublication(code); else { const db = JSON.parse(localStorage.getItem('ys-fake-cloud')); db.pubs = [...(db.pubs || []), { pub_id: 'genesis-eggs', player: db.me }]; localStorage.setItem('ys-fake-cloud', JSON.stringify(db)); } });
  await page.goto(`${base}#/journal`);
  await page.goto(`${base}#/room/annals`);
  await page.getByRole('heading', { name: 'The private journals of Magister Othrelis Var' }).waitFor();
  await shot(page, '16-timeline-signed-in', { fullPage: true });
  // Tapping a filled-in page opens it.
  await page.getByRole('button', { name: new RegExp(titleOf(0)) }).click();
  await page.getByRole('heading', { name: titleOf(0), level: 3 }).waitFor();
  assert.ok(await noSideScroll(page));
  assert.deepEqual(errors, []);
  await ctx.close();
});
