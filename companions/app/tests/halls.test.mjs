// The Hallowed Halls of the Pantheon on a phone: the prayer floor of the four forces, open shrines readable by
// anyone, dark shrines and ring stones lit by typing the god's name (or a #/shrine/<name> link), GMs' own gods, and
// device-only offerings.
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
const CODES = { ring: NAMES.ring, god: NAMES.god };
const ALL = REAL || [{ kind: 'centre' }, { kind: 'void' }, { kind: 'force' }, { kind: 'god' }];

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

test('signed out: the floor shows the centre, the void and the four rings; other pedestals stay hidden; rings show only their force', { skip }, async () => {
  const { ctx, page, errors } = await phone();
  await page.goto(`${base}#/room/hallowed-halls`);
  await page.getByRole('heading', { level: 1, name: 'The Hallowed Halls of the Pantheon' }).waitFor();
  assert.equal(await page.locator('.hh-shrine').count(), ALL.filter((s) => s.kind !== 'god').length, 'undiscovered pedestals are hidden');
  assert.equal(await page.locator('.hh-shrine.hh-god').count(), 0);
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
  await card(page).getByText(/Learn their name, then type it below/).waitFor();
  // The great stones show their carved symbol to everyone (picture files name only the force).
  assert.equal(await page.locator('.hh-shrine.hh-force.dark image').count(), ALL.filter((s) => s.kind === 'force').length);
  assert.match(await card(page).locator('.hh-sym img').getAttribute('src'), /halls-art\/force-[a-z]+\.jpg$/);
  assert.ok(await noSideScroll(page));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('signed in: typing a god’s name lights a ring stone, a name link lights a shrine, and nobody else is lit', { skip }, async () => {
  const { ctx, page, errors } = await phone();
  await signIn(page);
  await page.goto(`${base}#/room/hallowed-halls`);
  await cardName(page, NAMES.centre).waitFor();
  await page.locator('#hhCode').fill('Nobody Atall');
  await page.getByRole('button', { name: 'Discover', exact: true }).click();
  await page.getByRole('alert').getByText('No god of that name is known in the Halls.').waitFor();
  await page.locator('#hhCode').fill(` ${CODES.ring.toLowerCase()} `);
  await page.getByRole('button', { name: 'Discover', exact: true }).click();
  await page.getByRole('status').getByText(`You have discovered ${NAMES.ring}. Their shrine is lit.`).waitFor();
  await cardName(page, NAMES.ring).waitFor();
  assert.equal(await page.locator('.hh-shrine.lit.hh-force').count(), 1);
  assert.equal(await page.locator('.hh-shrine.hh-god').count(), 0, 'pedestals still hidden');
  await shot(page, '03-ring-lit', { fullPage: true });
  // A QR link from the GM.
  await page.goto(`${base}#/shrine/${encodeURIComponent(CODES.god)}`);
  await cardName(page, NAMES.god).waitFor();
  await page.waitForURL(/#\/room\/hallowed-halls$/);
  assert.equal(await page.locator('.hh-shrine.hh-god.lit').count(), 1, 'the discovered god’s pedestal now stands on the floor');
  assert.equal(await page.getByRole('button', { name: NAMES.god, exact: true }).count(), 1, 'listed under gods you know');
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

test('a name link while signed out waits for sign-in, then lights the shrine', { skip }, async () => {
  const { ctx, page, errors } = await phone();
  await page.goto(`${base}#/shrine/${encodeURIComponent(CODES.god)}`);
  await page.getByText('Sign in and that god is discovered straight after.').waitFor();
  await signIn(page);
  await page.reload();
  await cardName(page, NAMES.god).waitFor();
  await page.getByRole('status').getByText(`You have discovered ${NAMES.god}. Their shrine is lit.`).waitFor();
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

test('a GM makes a god, places it on the floor, and only players at their table who type its name discover it', { skip }, async () => {
  const { ctx, page, errors } = await phone();
  const ids = await page.evaluate(async () => {
    const c = await import('./js/cloud.js');
    const gm = YSFake.addUser('GM One', 'gm');
    const p1 = YSFake.addUser('At the table', 'player');
    const p2 = YSFake.addUser('Elsewhere', 'player');
    YSFake.signInAs(gm);
    const { code } = await c.makeCode('table');
    YSFake.signInAs(p1);
    await c.redeemCode(code);
    YSFake.signInAs(gm);
    return { gm, p1, p2 };
  });
  await page.goto(`${base}#/room/hallowed-halls`);
  await page.getByRole('heading', { name: 'Your gods (GM)' }).waitFor();
  await page.getByRole('button', { name: 'Make a god' }).click();
  await page.locator('#hhGName').fill(NAMES.god);
  await page.locator('#hhGSphere').fill('Test: lost travellers');
  await page.getByRole('button', { name: 'Add to the Pantheon' }).click();
  await page.getByRole('alert').getByText('Place it on the floor first.').waitFor();
  // Placing: tap the floor near the bottom right (Chaos and Entropy).
  await page.getByRole('button', { name: 'Place it on the floor' }).click();
  const box = await page.locator('.hh-floor').boundingBox();
  await page.mouse.click(box.x + box.width * 0.66, box.y + box.height * 0.66);
  await page.getByText(/Placed: In Chaos and Entropy/).waitFor();
  await page.getByRole('button', { name: 'Add to the Pantheon' }).click();
  await page.getByText('That name belongs to one of the gods of the Pantheon already. Choose another.').waitFor();
  await page.locator('#hhGName').fill('Saint Ember');
  await page.locator('#hhGDesc').fill('Test description of a GM’s god.');
  await page.locator('.hh-glyphs label').nth(0).click();
  await page.getByText('Tall shrine').click();
  await shot(page, '07-gm-make', { fullPage: true });
  await page.getByRole('button', { name: 'Add to the Pantheon' }).click();
  await page.getByText(/Saint Ember stands in the Halls/).waitFor();
  await cardName(page, 'Saint Ember').waitFor();
  assert.equal(await page.locator('.hh-shrine.hh-custom.hh-mine.hh-style-tall').count(), 1);
  await shot(page, '08-gm-god', { fullPage: true });
  // The player at the table: hidden until they type the name.
  await page.evaluate((id) => YSFake.signInAs(id), ids.p1);
  await page.reload();
  await page.locator('.hh-floor').waitFor();
  assert.equal(await page.locator('.hh-custom').count(), 0);
  assert.equal(await page.getByRole('heading', { name: 'Your gods (GM)' }).count(), 0, 'players get no GM tools');
  await page.locator('#hhCode').fill('saint ember');
  await page.getByRole('button', { name: 'Discover', exact: true }).click();
  await page.getByText('You have discovered Saint Ember. Their shrine is lit.').waitFor();
  await card(page).getByText('Placed by your GM').waitFor();
  await card(page).getByText('Test description of a GM’s god.').waitFor();
  await shot(page, '09-player-finds-gm-god', { fullPage: true });
  // A player at another table cannot.
  await page.evaluate((id) => YSFake.signInAs(id), ids.p2);
  await page.reload();
  await page.locator('#hhCode').fill('Saint Ember');
  await page.getByRole('button', { name: 'Discover', exact: true }).click();
  await page.getByRole('alert').getByText('No god of that name is known in the Halls.').waitFor();
  // The GM puts it away: gone for the player, nothing lost.
  await page.evaluate((id) => YSFake.signInAs(id), ids.gm);
  await page.reload();
  await page.getByRole('button', { name: 'Put away' }).click();
  await page.getByText('Put away. Players no longer see it; nothing is lost.').waitFor();
  await page.evaluate((id) => YSFake.signInAs(id), ids.p1);
  await page.reload();
  await page.locator('.hh-floor').waitFor();
  assert.equal(await page.locator('.hh-custom').count(), 0);
  assert.ok(await noSideScroll(page));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a GM reveals their own god to a player at the table, like history; the player’s open Halls lights it', { skip }, async () => {
  const { ctx, page, errors } = await phone();
  const ids = await page.evaluate(async () => {
    const c = await import('./js/cloud.js');
    const gm = YSFake.addUser('GM One', 'gm');
    const p1 = YSFake.addUser('Tester Two', 'player');
    YSFake.seat(gm, p1);
    YSFake.signInAs(gm);
    const god = await c.saveCustomShrine({ name: 'Saint Ember', style: 'tall', x: 660, y: 660, symbol: '', words: { desc: 'Test description of a GM’s god.' } });
    return { gm, p1, god: god.id };
  });
  await page.goto(`${base}#/room/hallowed-halls`);
  await page.getByRole('heading', { name: 'Your gods (GM)' }).waitFor();
  await page.getByText('not revealed yet').waitFor();
  await page.getByRole('button', { name: 'Reveal to players' }).click();
  const row = page.locator('.hh-people li', { hasText: 'Tester Two' });
  await row.getByText('Not yet').waitFor();
  await row.getByRole('button', { name: 'Reveal' }).click();
  await page.getByText('Saint Ember revealed. Their shrine lights up for that player.').waitFor();
  await page.locator('.hh-people li', { hasText: 'Tester Two' }).getByText('Has discovered this god').waitFor();
  await page.getByText('revealed to 1 of 1').waitFor();
  await page.locator('.hh-gm').scrollIntoViewIfNeeded();
  await shot(page, '10-gm-reveal-god');
  // Hide again, then the player's Halls is open when it's revealed.
  await page.locator('.hh-people li', { hasText: 'Tester Two' }).getByRole('button', { name: 'Hide again' }).click();
  await page.getByText('Saint Ember hidden again from that player.').waitFor();
  await page.evaluate((id) => YSFake.signInAs(id), ids.p1);
  await page.reload();
  await page.locator('.hh-floor').waitFor();
  assert.equal(await page.locator('.hh-custom').count(), 0);
  await page.evaluate(async ([gm, p, god]) => {
    const c = await import('./js/cloud.js');
    YSFake.signInAs(gm);
    await c.revealCustomShrine(god, p, true);
    YSFake.signInAs(p);
  }, [ids.gm, ids.p1, ids.god]);
  await page.getByText('Your GM has revealed Saint Ember. Their shrine is lit.').waitFor({ timeout: 9000 });
  assert.equal(await page.locator('.hh-custom').count(), 1);
  await shot(page, '11-player-god-revealed');
  assert.deepEqual(errors, []);
  await ctx.close();
});
