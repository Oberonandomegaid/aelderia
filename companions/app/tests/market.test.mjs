// The Market: two players trade from their own accounts. Player One shows a code, puts in a finished
// item and some material; Player Two scans it, puts in a brew; both agree; everything changes hands at once.
// Uses tests/fake-cloud.js in place of the account service. The real database rules (set-aside stock,
// everything-or-nothing, who can see a trade) are checked against Postgres in market-rules.test.mjs.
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

const FORGE = {
  v: 2, name: 'Player One’s forger', rank: 'Journeyman', xp: 0,
  items: [
    { id: 'it1', name: 'Test longsword', label: 'Longsword', show: 'weapon', shape: 'sword', rarity: 'Uncommon', attune: true, attuned: true, text: 'Test words: +1 to attack and damage rolls.', madeBy: 'Player One’s forger', look: { metal: '#9aa3ad', accent: '#c9a24a' } },
    { id: 'it2', name: 'Test shield (being reinforced)', label: 'Shield', show: 'armour', shape: 'shield', rarity: 'Common' },
  ],
  equip: { 'Main hand': 'it1' },
  materials: [{ id: 'm1', category: 'Claw', rarity: 'Uncommon', origin: 'Test bear', qty: 4, unit: 'pieces', note: '', source: 'player', gmOk: true, history: [] }],
  projects: [{ id: 'p1', status: 'draft', name: 'Reinforce the shield', use: { m1: 1 }, baseId: 'it2', mode: 'reinforce' }],
};
const SATCHEL = {
  v: 1, name: 'Player Two’s satchel', station: { kind: 'producer', tier: 1 },
  potions: [{ id: 'po1', name: 'Test healing draught', kind: 'drink', effect: 'Test words: regain 2d4 + 2 hit points.', usesLeft: 1, at: '2026-12-03T10:00:00Z' }],
  herbs: [{ id: 'h1', plant: 'Test herb', qty: 3, source: 'found', history: [] }],
  binders: [], brews: [], shelf: [], diary: [],
};

test('two players trade an item, a material and a brew; everything moves at once', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 });
  await ctx.route('**/js/cloud.js', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); };
  await page.goto(`${base}#/journal`);
  const ids = await page.evaluate(async ({ forge, satchel }) => {
    await import('./js/cloud.js');
    const a = YSFake.addUser('Player One', 'player');
    const b = YSFake.addUser('Player Two', 'player');
    const gm = YSFake.addUser('Test GM', 'gm');
    YSFake.seed(a, 'arcane-forge', forge.name, forge, gm);
    YSFake.seed(b, 'apothecaria', satchel.name, satchel);
    return { a, b, gm };
  }, { forge: FORGE, satchel: SATCHEL });
  const as = (id) => page.evaluate((i) => YSFake.signInAs(i), id);
  const go = async (hash) => {
    await page.goto(`${base}#/journal`);
    await page.locator('.contents').waitFor();
    await page.goto(`${base}${hash}`);
  };

  // Player One: the Market door, then a code to show.
  await as(ids.a);
  await go('#/room/arcane-forge');
  await page.getByRole('button', { name: /^The Market/ }).click();
  await page.getByRole('heading', { name: 'Open trades' }).waitFor();
  await shot('01-market');
  await page.getByRole('button', { name: 'Start a trade' }).click();
  await page.getByRole('button', { name: 'Someone here: show a code' }).click();
  const code = (await page.locator('.code-big').innerText()).trim();
  assert.match(code, /^[A-Z2-9]{6}$/);

  // Choose what to give: the shield being reinforced and the set-aside claw don't show.
  await page.getByRole('button', { name: 'Choose what you give' }).click();
  assert.equal(await page.getByText('Test shield').count(), 0, 'an item in a project cannot be offered');
  await page.getByText('Attuned now: that ends if it goes.').waitFor();
  await page.getByText('1 set aside for a project.').waitFor();
  await page.getByLabel(/Test longsword/).check();
  await page.getByLabel(/Test bear claw/).check();
  const qty = page.getByLabel('How many?');
  assert.equal(await qty.getAttribute('max'), '3');
  await qty.fill('2');
  await qty.blur();
  await shot('02-choose');
  await page.getByRole('button', { name: 'Put these in the trade' }).click();
  await page.getByText('Your side of the trade is updated.').waitFor();
  await shot('03-code-and-offer');

  // Player Two scans the code: sees exactly what Player One gives, adds a brew.
  await as(ids.b);
  await go(`#/trade/${code}`);
  await page.getByRole('heading', { name: 'Trade with Player One' }).waitFor();
  await page.locator('.mk-side').nth(1).getByText('Test longsword').waitFor();
  await page.locator('.mk-side').nth(1).getByText('2 pieces · Test bear claw').waitFor();
  await page.getByRole('button', { name: 'Choose what you give' }).click();
  await page.getByLabel(/Test healing draught/).check();
  await page.getByRole('button', { name: 'Put this in the trade' }).click();
  await page.getByText('Your side of the trade is updated.').waitFor();
  await page.getByRole('button', { name: 'Agree to this trade' }).click();
  await page.getByText('You’ve agreed. Waiting for Player One.').waitFor();
  await shot('04-agreed-waiting');

  // Player One agrees: done.
  await as(ids.a);
  await go('#/market');
  await page.getByRole('button', { name: /With Player Two/ }).click();
  await page.getByText('Player Two: agreed ✓').waitFor();
  await page.getByRole('button', { name: 'Agree to this trade' }).click();
  await page.getByText('Done. Everything has changed hands.').waitFor();
  await page.getByText('An item that needs attunement arrives unattuned.').count();
  await shot('05-done');

  const db = await page.evaluate(() => YSFake.dump());
  const forgeA = db.creatures.find((c) => c.owner === ids.a && c.room === 'arcane-forge').data;
  const apothA = db.creatures.find((c) => c.owner === ids.a && c.room === 'apothecaria')?.data;
  const forgeB = db.creatures.find((c) => c.owner === ids.b && c.room === 'arcane-forge')?.data;
  const apothB = db.creatures.find((c) => c.owner === ids.b && c.room === 'apothecaria').data;
  assert.ok(!forgeA.items.some((i) => i.id === 'it1'), 'the sword left Player One');
  assert.equal(forgeA.equip['Main hand'], '', 'and is no longer worn');
  assert.equal(forgeA.materials[0].qty, 2);
  const sword = forgeB.items.find((i) => i.id === 'it1');
  assert.equal(sword.attuned, false);
  assert.equal(sword.came.from, 'Player One');
  assert.equal(forgeB.materials[0].qty, 2);
  assert.ok(apothA.potions.some((p) => p.id === 'po1'), 'the brew reached Player One');
  assert.ok(!apothB.potions.some((p) => p.id === 'po1'), 'and left Player Two');

  // Player One's Apothecaria shows the brew; Player Two's Armoury shows the sword with where it came from.
  await go('#/room/apothecaria');
  const door = page.getByRole('link', { name: /^The Market/ });
  assert.equal(await door.getAttribute('href'), '#/market');
  await shot('08-apothecaria-door');
  await page.getByRole('button', { name: /^The Satchel/ }).click();
  await page.getByText('Test healing draught').first().waitFor();
  await page.getByRole('link', { name: /Trade with another player/ }).waitFor();
  await page.getByRole('link', { name: 'Trade', exact: true }).first().waitFor();
  await door.count();
  await page.getByRole('button', { name: /Front door/ }).first().click();
  await page.getByRole('link', { name: /^The Market/ }).click();
  await page.getByRole('heading', { name: 'Open trades' }).waitFor();
  await as(ids.b);
  await go('#/room/arcane-forge');
  await page.getByRole('button', { name: /^The Armoury/ }).click();
  await page.getByRole('button', { name: /Test longsword/ }).first().click();
  await page.getByText('Player One (traded)').first().waitFor();
  await shot('06-armoury-after');

  // Give away as a PDF: two taps, the PDF downloads and the item leaves the Armoury.
  await page.getByText('Give away as a PDF').first().click();
  await page.getByRole('button', { name: 'Give it away' }).first().click();
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Tap again: download and give it away' }).click();
  assert.match((await dl).suggestedFilename(), /Test-longsword.*\.pdf$/);
  await page.getByText('Test longsword was given away.').waitFor();
  const given = await page.evaluate((b) => YSFake.dump().creatures.find((c) => c.owner === b && c.room === 'arcane-forge').data.items.find((i) => i.id === 'it1'), ids.b);
  assert.equal(given.gone, true);
  assert.ok(given.givenAway?.at);

  // The GM sees the trade at their table, read only.
  await as(ids.gm);
  await go('#/market');
  await page.getByRole('heading', { name: /Trades at your table/ }).waitFor();
  await shot('07-gm-table');

  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a trade that changed after agreeing moves nothing; calling off works', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route('**/js/cloud.js', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}#/journal`);
  const r = await page.evaluate(async ({ forge, satchel }) => {
    const c = await import('./js/cloud.js');
    const a = YSFake.addUser('Player One', 'player');
    const b = YSFake.addUser('Player Two', 'player');
    const fa = YSFake.seed(a, 'arcane-forge', forge.name, forge);
    YSFake.seed(b, 'apothecaria', satchel.name, satchel);
    YSFake.befriend(a, b);
    YSFake.signInAs(a);
    const { id } = await c.tradeStart(b);
    await c.tradeSet(id, [{ creature: fa, list: 'items', id: 'it1' }]);
    YSFake.signInAs(b);
    let t = await c.getTrade(id);
    await c.tradeAgree(id, t.version);
    // Player One renames the sword after Player Two agreed, then agrees.
    YSFake.signInAs(a);
    const row = await c.getCreature(fa);
    row.data.items[0].text = 'Changed words.';
    await c.saveCreature(fa, row.rev, { data: row.data });
    t = await c.getTrade(id);
    const out = await c.tradeAgree(id, t.version);
    const still = (await c.getCreature(fa)).data.items.some((i) => i.id === 'it1');
    await c.tradeCancel(id);
    return { out, still, status: (await c.getTrade(id)).status };
  }, { forge: FORGE, satchel: SATCHEL });
  assert.equal(r.out.status, 'open');
  assert.match(r.out.problem, /changed since it was offered/);
  assert.equal(r.still, true);
  assert.equal(r.status, 'cancelled');
  assert.deepEqual(errors, []);
  await ctx.close();
});
