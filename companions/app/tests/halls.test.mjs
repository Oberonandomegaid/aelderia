// The Hallowed Halls of the Pantheon on a phone: the prayer floor of the four forces, open shrines readable by
// anyone, dark shrines and ring stones lit by the GM's code (typed or from a QR link), and device-only offerings.
// Uses tests/fake-cloud.js in place of the account service, with marked test shrines.
// For screenshots of the real shrines, point YS_SHRINES_JSON at the private shrines file and set YS_SHOTS.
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
const REAL = process.env.YS_SHRINES_JSON ? JSON.parse(readFileSync(process.env.YS_SHRINES_JSON, 'utf8')) : null;
const T = REAL
  ? { centre: REAL.find((s) => s.kind === 'centre'), void: REAL.find((s) => s.kind === 'void'), ring: REAL.find((s) => s.kind === 'force'), god: REAL.find((s) => s.kind === 'god') }
  : null;
const NAMES = {
  centre: REAL ? T.centre.name : 'Test Centre God',
  void: REAL ? T.void.name : 'Test Void God',
  ring: REAL ? T.ring.name : 'Test Ring God',
  ringLabel: REAL ? T.ring.label : 'Order',
  god: REAL ? T.god.name : 'Test Pedestal God',
};
const CODES = { ring: REAL ? T.ring.code : 'TRINGAA2', god: REAL ? T.god.code : 'TGODAAA2' };
const ALL = REAL || [{ kind: 'centre' }, {}, {}, {}];

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(0);
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

async function phone({ width = 390, height = 844 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: width < 700, hasTouch: true, reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 });
  await ctx.route('**/js/cloud.js', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
  if (REAL) await ctx.addInitScript((h) => { window.YS_FAKE_SHRINES = h; }, REAL);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}#/journal`);
  return { ctx, page, errors };
}
const shot = async (page, name, opts = {}) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, ...opts }); };
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const signIn = (page) => page.evaluate(async () => { await import('./js/cloud.js'); YSFake.signInAs(YSFake.addUser('Player One', 'player')); });
const card = (page) => page.locator('#hhCard');
const cardName = (page, name) => page.locator('#hhCardH', { hasText: name });

test('signed out: the floor shows every shrine; only the open ones can be read; rings show only their force', { skip }, async () => {
  const { ctx, page, errors } = await phone();
  await page.goto(`${base}#/room/hallowed-halls`);
  await page.getByRole('heading', { level: 1, name: 'The Hallowed Halls of the Pantheon' }).waitFor();
  assert.equal(await page.locator('.hh-shrine').count(), ALL.length);
  assert.equal(await page.locator('.hh-ring').count(), 4);
  // Starts at the centre, which is open to everyone.
  await cardName(page, NAMES.centre).waitFor();
  assert.equal(await page.getByText(NAMES.ring).count(), 0, 'a ring god’s name is never shown before its code');
  assert.equal(await page.getByText(NAMES.god).count(), 0, 'a dark shrine’s name is never shown before its code');
  assert.ok((await page.locator('.hh-shrine.dark .hh-force').allTextContents()).includes(NAMES.ringLabel.toUpperCase()));
  await page.getByText('Sign in', { exact: true }).waitFor();
  await shot(page, '01-floor-signed-out', { fullPage: true });
  // Tap the void shrine: open too.
  await page.locator('.hh-void').click();
  await cardName(page, NAMES.void).waitFor();
  await shot(page, '02-void', { fullPage: true });
  // A dark ring stone.
  await page.locator('.hh-shrine.hh-force').first().click();
  await card(page).getByRole('heading', { name: new RegExp(`The ring of ${NAMES.ringLabel}`) }).waitFor();
  await card(page).getByText(/Your GM will give you its code/).waitFor();
  assert.ok(await noSideScroll(page));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('signed in: a typed code lights a ring stone, a QR link lights a shrine, and nobody else is lit', { skip }, async () => {
  const { ctx, page, errors } = await phone();
  await signIn(page);
  await page.goto(`${base}#/room/hallowed-halls`);
  await cardName(page, NAMES.centre).waitFor();
  await page.locator('#hhCode').fill('wrong-999');
  await page.getByRole('button', { name: 'Light it' }).click();
  await page.getByRole('alert').getByText('That code doesn’t match a shrine in the Halls.').waitFor();
  await page.locator('#hhCode').fill(CODES.ring.toLowerCase());
  await page.getByRole('button', { name: 'Light it' }).click();
  await page.getByRole('status').getByText(`${NAMES.ring}’s shrine is lit.`).waitFor();
  await cardName(page, NAMES.ring).waitFor();
  assert.equal(await page.locator('.hh-shrine.lit.hh-force').count(), 1);
  await shot(page, '03-ring-lit', { fullPage: true });
  // A QR link from the GM.
  await page.goto(`${base}#/shrine/${CODES.god}`);
  await cardName(page, NAMES.god).waitFor();
  await page.waitForURL(/#\/room\/hallowed-halls$/);
  assert.equal(await page.getByRole('button', { name: NAMES.god, exact: true }).count(), 1, 'listed under lit shrines');
  await shot(page, '04-shrine-lit', { fullPage: true });
  // Offerings: just for show, on this device.
  await card(page).getByRole('button', { name: 'Light a candle' }).click();
  await card(page).getByRole('button', { name: 'Blow out the candle' }).waitFor();
  await card(page).getByRole('button', { name: 'Burn incense' }).click();
  await card(page).getByRole('button', { name: 'Leave an offering' }).click();
  assert.equal(await page.locator('.hh-shrine.picked .hh-candle').count(), 2);
  assert.equal(await page.locator('.hh-shrine.picked .hh-incense').count(), 1);
  await shot(page, '05-offerings', { fullPage: true });
  // Another player sees it dark.
  await page.evaluate(() => YSFake.signInAs(YSFake.addUser('Player Two', 'player')));
  await page.reload();
  await page.locator('.hh-floor').waitFor();
  assert.equal(await page.getByText(NAMES.god).count(), 0);
  assert.equal(await page.locator('.hh-shrine.lit').count(), REAL ? REAL.filter((s) => s.open).length : 2);
  assert.ok(await noSideScroll(page));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a QR link while signed out waits for sign-in, then lights the shrine', { skip }, async () => {
  const { ctx, page, errors } = await phone();
  await page.goto(`${base}#/shrine/${CODES.god}`);
  await page.getByText('Sign in and that shrine lights up straight after.').waitFor();
  await signIn(page);
  await page.reload();
  await cardName(page, NAMES.god).waitFor();
  await page.getByRole('status').getByText(`${NAMES.god}’s shrine is lit.`).waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('keyboard: shrines can be reached and opened without a mouse', { skip }, async () => {
  const { ctx, page } = await phone({ width: 1024, height: 1366 });
  await page.goto(`${base}#/room/hallowed-halls`);
  await page.locator('.hh-floor').waitFor();
  await page.locator('.hh-void').focus();
  await page.keyboard.press('Enter');
  await cardName(page, NAMES.void).waitFor();
  await shot(page, '06-tablet', { fullPage: true });
  await ctx.close();
});
