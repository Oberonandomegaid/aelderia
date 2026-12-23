// The Genesis Egg from player to GM, on an iPad: the player shows a code, the GM scans it, hatches the egg
// and gets to their choices. Uses tests/fake-cloud.js in place of the account service.
// Screenshots: set YS_SHOTS to a folder.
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

async function ipad({ guide = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 });
  await ctx.route('**/js/cloud.js', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
  if (guide) await ctx.addInitScript(() => { window.YS_GUIDE = true; });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}#/journal`);
  const as = (id) => page.evaluate((i) => YSFake.signInAs(i), id);
  const go = async (hash) => {
    await page.goto(`${base}#/journal`);
    await page.reload();
    await page.locator('.contents').waitFor();
    await page.goto(`${base}${hash}`);
  };
  const ids = await page.evaluate(async () => {
    await import('./js/cloud.js');
    return { player: YSFake.addUser('Wren', 'player'), gm: YSFake.addUser('Morrow', 'gm') };
  });
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
  return { ctx, page, errors, as, go, ids, shot };
}
const egg = (over = {}) => ({
  id: 'e1', name: 'Ember', character: 'Thalor', level: 3, campaign: '', exhaustion: 0,
  infusions: ['slot', 'hitdie', 'hitdie', 'charge'].map((source) => ({ source, paidBy: '', note: '', at: '2026-12-01T10:00:00Z' })),
  answers: { aspect: 'Infernal', aspectOther: '', care: { methods: [], detail: '', frequency: '' }, vision: { movement: [] }, name: 'Ember' },
  hatched: false, creature: null, ...over,
});

test('player shows a code, GM scans it, hatches the egg and reaches their choices', { skip }, async () => {
  const { ctx, page, errors, as, go, ids, shot } = await ipad();
  await as(ids.player);
  await go('#/room/genesis-egg');
  await page.locator('.ge-egg-plain img').waitFor();
  await page.getByLabel('Bonded character').fill('Thalor');
  await page.getByRole('button', { name: 'Start the egg' }).click();
  await page.getByLabel('Aspect', { exact: true }).selectOption('Infernal');
  await page.locator('.ge-egg-plain img').waitFor();
  assert.ok(await page.locator('.ge-egg-plain img').evaluate((i) => i.decode().then(() => i.naturalWidth > 0)), 'the plain egg picture loads');
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot('1-plain-egg');
  await page.getByLabel('How did I do this?').fill('Held it over a hellfire brazier all night');
  await page.getByLabel('How did I do this?').press('Tab');
  await page.getByLabel('How did I do this?').evaluate((e) => e.closest('.ge-step').scrollIntoView());
  await shot('2-how-box-and-payment');
  for (const n of [1, 2, 3]) await page.getByRole('button', { name: `Make infusion ${n}` }).click();
  await page.getByLabel('Name your creature').fill('Ember');
  await page.getByRole('button', { name: 'Make infusion 4' }).click();
  assert.equal(await page.getByRole('button', { name: /Hatch the egg/ }).count(), 0, 'a player has no hatch button');
  await page.getByRole('button', { name: 'Show the code for my GM' }).click();
  const code = (await page.locator('#geHatchBox .code-big').innerText()).trim();
  await page.locator('#geHatchBox .code-qr svg').waitFor();
  await page.locator('.ge-hatch').scrollIntoViewIfNeeded();
  await shot('3-pass-to-gm');

  // The GM scans it. The egg opens on the Egg page even if this device last showed the Creature page.
  await as(ids.gm);
  await page.evaluate(() => localStorage.setItem('ys-genesis-v1-tab', '"creature"'));
  await go(`#/link/${code}`);
  await page.getByRole('button', { name: 'Use code' }).click();
  await page.getByRole('link', { name: 'Open Ember' }).click();
  await page.getByText('How: Held it over a hellfire brazier all night').waitFor();
  await page.locator('.ge-hatch').scrollIntoViewIfNeeded();
  await shot('4-gm-hatches');
  await page.getByRole('button', { name: /Hatch the egg/ }).click();

  // "Go to the choices" stays on this page and shows them. It used to open "Page not found".
  const address = await page.evaluate(() => location.hash);
  await page.getByRole('button', { name: 'Go to the choices' }).click();
  await page.getByText('How the player gave it its Aspect').waitFor();
  assert.ok(await page.locator('#geSetupH').evaluate((h) => { const y = h.getBoundingClientRect().top; return y >= document.querySelector('.ge-tabs').getBoundingClientRect().bottom && y < innerHeight; }), 'the choices are on screen, below the tabs');
  assert.equal(await page.evaluate(() => location.hash), address);
  await shot('5-gm-choices');
  await page.reload();
  await page.getByText('You are the GM for Wren’s creature.').waitFor();

  // The player sees the hatched creature, and none of the GM's choices.
  await as(ids.player);
  await go('#/room/genesis-egg');
  await page.getByRole('tab', { name: 'Creature' }).click();
  await page.getByRole('heading', { level: 2, name: 'Ember' }).waitFor();
  assert.equal(await page.locator('#geSetup, .ge-gm-only').count(), 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('eggs from before the change still open: a charge already spent, handed to a GM, no "how" note', { skip }, async () => {
  const { ctx, page, errors, as, go, ids } = await ipad();
  const id = await page.evaluate(({ ids, data }) => YSFake.seed(ids.player, 'genesis-egg', 'Ember', data, ids.gm), { ids, data: egg() });
  await as(ids.player);
  await go('#/room/genesis-egg');
  await page.getByText('Magic item charge').waitFor();
  await page.getByText('Your GM has this egg now.').waitFor();
  await as(ids.gm);
  await go(`#/room/genesis-egg/${id}`);
  await page.getByText('2 Health / 2 Magic').first().waitFor();
  await page.getByRole('button', { name: /Hatch the egg/ }).waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a saved "#geSetup" address opens the journal, and "Skip to content" keeps the page', { skip }, async () => {
  const { ctx, page, errors } = await ipad();
  await page.goto('about:blank');
  await page.goto(`${base}#geSetup`);
  await page.locator('.contents').waitFor();
  await page.locator('.skip').focus();
  await page.keyboard.press('Enter');
  await page.locator('.contents').waitFor();
  await page.waitForFunction(() => location.hash === '#/journal' && document.activeElement.id === 'view');
  assert.equal(await page.getByText('Page not found').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Obi only explains the GM view to a GM', { skip }, async () => {
  const { ctx, page, errors, as, go, ids, shot } = await ipad({ guide: true });
  for (const [who, first] of [['player', 'The scene'], ['gm', 'Who you are']]) {
    await as(ids[who]);
    await page.evaluate((r) => { localStorage.removeItem('ys-guide'); localStorage.setItem('ys-role', JSON.stringify(r)); }, who);
    await go('#/room/genesis-egg');
    await page.getByText('First time with an egg?').waitFor();
    await page.getByRole('button', { name: /Obi, your guide/ }).click();
    await page.getByRole('dialog').getByRole('heading', { name: first }).waitFor();
    await shot(`6-obi-${who}`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});
