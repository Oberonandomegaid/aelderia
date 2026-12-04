// Find me: once linked (friends or the same GM's table), people are picked by name. A player hands their
// apothecary to the GM with one tap, the GM finds it in the "Your players" list at the top of the room,
// and the Market lists linked people (here-now first) to trade with, no code.
// Uses tests/fake-cloud.js in place of the account service; the real rules are in find-me-rules.test.mjs.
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

const SATCHEL = {
  v: 1, name: 'Tester’s satchel', station: { kind: 'producer', tier: 1 },
  potions: [{ id: 'po1', name: 'Test healing draught', kind: 'drink', effect: 'Test words.', usesLeft: 1, at: '2026-12-03T10:00:00Z' }],
  herbs: [], binders: [], brews: [], shelf: [], diary: [],
};

test('linked people are picked by name: hand to the GM, GM list, trade list', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 });
  await ctx.route('**/js/cloud.js', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const shot = async (name, full = false) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: full }); };
  await page.goto(`${base}#/journal`);
  const ids = await page.evaluate(async (satchel) => {
    await import('./js/cloud.js');
    const one = YSFake.addUser('Tester', 'player');
    const two = YSFake.addUser('Tester Two', 'player');
    const gm = YSFake.addUser('Darren the GM', 'gm');
    YSFake.seat(gm, one);
    YSFake.seat(gm, two);
    YSFake.here(two);
    YSFake.here(gm);
    const sat = YSFake.seed(one, 'apothecaria', satchel.name, satchel);
    const egg = YSFake.seed(one, 'genesis-egg', 'Tester’s egg', { id: 'e1', name: 'Tester’s egg', character: 'Wren', level: 3, campaign: '', exhaustion: 0, infusions: [], answers: { aspect: '', aspectOther: '', care: { methods: [], detail: '', frequency: '' }, vision: { movement: [] }, name: '' }, hatched: false, creature: null });
    return { one, two, gm, sat, egg };
  }, SATCHEL);
  const as = (id) => page.evaluate((i) => YSFake.signInAs(i), id);
  const go = async (hash) => {
    await page.goto(`${base}#/journal`);
    await page.locator('.contents').waitFor();
    await page.goto(`${base}${hash}`);
  };

  // Tester: Account shows their GM with one button for everything.
  await as(ids.one);
  await go('#/account');
  await page.getByRole('heading', { name: 'Your GMs' }).waitFor();
  await page.getByRole('button', { name: 'Hand everything to Darren the GM' }).waitFor();
  if (SHOTS) await page.locator('section.acct-card', { hasText: 'Your GMs' }).screenshot({ path: `${SHOTS}/01-account-your-gms.png` });

  // Inside a creature: Link to my GM lists the GM by name. One tap, no code.
  await go(`#/room/genesis-egg/${ids.egg}`);
  await page.getByText('Playing as a Player. Your GM fills in the GM details once you hand this to them.').waitFor();
  assert.equal(await page.locator('[data-act="role"]').count(), 0, 'a signed-in player has no GM switch');
  await page.getByRole('button', { name: 'Link to my GM' }).first().click();
  await page.getByRole('heading', { name: /^Hand .* to your GM$/ }).waitFor();
  await page.locator('.fm-panel').scrollIntoViewIfNeeded();
  await shot('02-hand-to-gm');
  await page.getByRole('button', { name: 'Hand to Darren the GM' }).click();
  await page.getByText(/Handed to Darren the GM/).waitFor();
  assert.equal(await page.evaluate((id) => JSON.parse(localStorage.getItem('ys-fake-cloud')).creatures.find((c) => c.id === id).gm, ids.egg), ids.gm);
  // Then the rest in one go from Account (the apothecary).
  await go('#/account');
  await page.getByRole('button', { name: 'Hand everything to Darren the GM' }).click();
  await page.getByText('Handed 1 to Darren the GM.').waitFor();

  // Tester: the Market lists Tester Two (here now) and the GM, ready to trade with a tap.
  await go('#/market');
  await page.getByRole('button', { name: 'Start a trade' }).click();
  await page.locator('.fm-person', { hasText: 'Tester Two' }).waitFor();
  assert.equal(await page.locator('.fm-person.fm-here', { hasText: 'Tester Two' }).count(), 1, 'Tester Two shows as here now');
  await shot('03-market-pick-a-name');
  await page.locator('.fm-person', { hasText: 'Tester Two' }).getByRole('button', { name: 'Trade' }).click();
  await page.getByRole('heading', { name: 'Trade with Tester Two' }).waitFor();

  // GM: the Apothecaria opens with the players' list; Tester's apothecary is one tap away.
  await as(ids.gm);
  await go('#/room/apothecaria');
  await page.locator('.fm-gm').getByText('Your players’ apothecaries').waitFor();
  await page.locator('.fm-gm').getByRole('link', { name: SATCHEL.name }).waitFor();
  assert.equal(await page.locator('.fm-gm-list > li').count(), 2, 'both players at the table are listed');
  await shot('04-gm-your-players');
  await page.locator('.fm-gm').getByRole('link', { name: SATCHEL.name }).click();
  await page.waitForFunction((id) => location.hash.endsWith(id), ids.sat);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scroll');
  assert.deepEqual(errors, []);
  await ctx.close();
});
