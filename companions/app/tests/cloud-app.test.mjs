// Accounts end to end in phone browsers: a player moves their device creature into an account,
// links it to a GM by code, the GM edits it and writes hidden notes and a secret, the player
// sees the results but never the notes, and a friend gets a read-only look.
// Skipped unless pointed at a TEST Supabase project (never the live one):
//   YS_TEST_SUPABASE_URL=... YS_TEST_SUPABASE_KEY=... npm test
// Set YS_SHOTS=<folder> to save phone screenshots along the way.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const URL_ = process.env.YS_TEST_SUPABASE_URL;
const KEY = process.env.YS_TEST_SUPABASE_KEY;
const SHOTS = process.env.YS_SHOTS;
let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* not installed */ }
const skip = !chromium ? 'Playwright not installed' : URL_ && KEY ? false : 'Set YS_TEST_SUPABASE_URL and YS_TEST_SUPABASE_KEY to run';

let server, browser, base;
const run = Math.random().toString(36).slice(2, 8);
before(async () => {
  if (skip) return;
  server = await serve(0);
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

async function phone(tag) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 });
  await ctx.addInitScript(([url, key]) => { window.YS_CLOUD_CONFIG = { url, key }; }, [URL_, KEY]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`${tag}: ${e.message}`));
  const bodies = [];
  page.on('response', async (r) => { if (r.url().startsWith(URL_)) bodies.push(await r.text().catch(() => '')); });
  return { ctx, page, errors, bodies };
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false }); };
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

async function signUp(page, name) {
  await page.goto(`${base}#/account`);
  await page.getByRole('button', { name: 'Make an account' }).click();
  await page.getByLabel('Display name').fill(name);
  await page.getByLabel('Email').fill(`${name.toLowerCase()}-${run}@example.test`);
  await page.getByLabel('Password').fill(`pw-${run}-long`);
  await page.getByRole('button', { name: 'Make my account' }).click();
  await page.getByText(`Signed in as ${name}`).waitFor();
}

test('player, GM and friend with real accounts', { skip, timeout: 120000 }, async () => {
  const P = await phone('player');
  const p = P.page;

  // 1. Signed out: the journal offers sign-in but doesn't download the account library.
  const asked = [];
  p.on('request', (r) => asked.push(new URL(r.url()).pathname));
  await p.goto(`${base}#/journal`);
  await p.getByRole('link', { name: 'Sign in' }).waitFor();
  await shot(p, '00-journal-sign-in');
  // Raise and hatch an egg on this device.
  await p.goto(`${base}#/room/genesis-egg`);
  await p.getByText(/Sign in/).first().waitFor();
  await p.getByLabel('Bonded character').fill('Thalor Greenbark');
  await p.getByLabel('Character level').fill('3');
  await p.getByRole('button', { name: 'Start the egg' }).click();
  await p.getByLabel('Aspect', { exact: true }).selectOption('Acid');
  await p.getByRole('button', { name: 'Make infusion 1' }).click();
  await p.getByRole('button', { name: 'Make infusion 2' }).click();
  await p.getByRole('button', { name: 'Make infusion 3' }).click();
  await p.getByLabel('Name your creature').fill('Bramblekin');
  await p.getByRole('button', { name: 'Make infusion 4' }).click();
  await p.getByRole('button', { name: 'GM', exact: true }).click();
  await p.getByRole('button', { name: /Hatch the egg/ }).click();
  await p.getByRole('button', { name: 'Player', exact: true }).click();
  await p.getByRole('heading', { level: 2, name: 'Bramblekin' }).waitFor();

  assert.ok(!asked.some((x) => x.endsWith('/vendor/supabase.js')), 'no account library until it is needed');

  // 2. Make an account and move the device creature into it.
  await signUp(p, 'Wren');
  await shot(p, '01-account-player');
  assert.ok(await noSideScroll(p), 'account page fits');
  await p.getByRole('button', { name: 'Move to my account' }).click();
  await p.locator('.acct-link', { hasText: 'Bramblekin' }).waitFor();
  await p.locator('.acct-link', { hasText: 'Bramblekin' }).getByText('No GM linked yet').waitFor();

  // 3. Show the GM code.
  await p.goto(`${base}#/room/genesis-egg`);
  await p.getByText('Saved to your account.').waitFor();
  await p.getByRole('button', { name: 'Link to my GM' }).click();
  await p.getByRole('button', { name: 'Show a code instead' }).click();
  const code = (await p.locator('.code-big').innerText()).trim();
  assert.match(code, /^[A-Z2-9]{6}$/);
  await p.locator('.code-qr svg').waitFor();
  await p.locator('.code-panel').scrollIntoViewIfNeeded();
  await shot(p, '02-link-code');
  assert.ok(await noSideScroll(p), 'code panel fits');

  // 4. GM signs up, switches role to GM, scans the QR (opens the link) and uses it.
  const G = await phone('gm');
  const g = G.page;
  await signUp(g, 'Morrow');
  await g.getByRole('button', { name: 'GM', exact: true }).click();
  await g.getByRole('heading', { name: 'Your table' }).waitFor();
  await g.goto(`${base}#/link/${code}`);
  await g.getByRole('button', { name: 'Use code' }).click();
  await g.getByText(/Bramblekin \(Wren\) is now at your table/).waitFor();
  await g.getByRole('link', { name: 'Open Bramblekin' }).click();

  // The player's page notices the link by itself.
  await p.getByText(/Linked to your GM, Morrow/).first().waitFor({ timeout: 15000 });

  // 5. GM finalises the creature and writes hidden notes and a secret.
  await g.getByText(/You are the GM for Wren’s creature/).waitFor();
  await g.getByRole('tab', { name: 'Creature' }).click();
  await g.getByRole('button', { name: /Fill in 13, 12, 12/ }).click();
  await g.getByLabel('STR score').fill('15');
  await g.getByLabel('STR score').press('Tab');
  await g.getByLabel('Evolution plans and story milestones').fill('Becomes a storm wyrm at level 9');
  await g.getByLabel('Evolution plans and story milestones').press('Tab');
  await g.getByRole('button', { name: /Finalise Hatchling/ }).click();
  await g.getByText('Saved to your account.').waitFor();
  await g.evaluate(() => window.scrollTo(0, 0));
  await shot(g, '03-gm-editing');
  await g.getByRole('tab', { name: 'Secrets' }).click();
  await g.getByLabel('Title').fill('The voice in the shell');
  await g.getByLabel('What the card says').fill('It remembers an older bond.');
  await g.getByRole('button', { name: /Save secret/ }).click();
  await g.getByRole('button', { name: 'Reveal to player' }).click();
  await g.getByText('Waiting for the player to turn it over.').waitFor();

  // 6. Player sees the GM's numbers and the sealed card, never the hidden notes.
  await p.reload();
  await p.getByText(/Linked to your GM, Morrow/).first().waitFor();
  assert.equal(await p.getByRole('button', { name: 'GM', exact: true }).count(), 0, 'no GM switch once linked');
  await p.getByRole('tab', { name: 'Creature' }).click();
  await p.locator('#geStatBlock').waitFor();
  assert.match(await p.locator('#geStatBlock').innerText(), /STR\s*15/);
  assert.equal(await p.getByText(/storm wyrm/).count(), 0, 'hidden notes not on the page');
  assert.ok(!P.bodies.some((b) => b.includes('storm wyrm')), 'hidden notes never sent to the player');
  await p.getByRole('tab', { name: 'Secrets' }).click();
  await shot(p, '04-player-sealed-card');
  await p.getByRole('button', { name: /Turn over/ }).click();
  await p.getByRole('heading', { name: 'The voice in the shell' }).waitFor();
  await shot(p, '05-player-revealed');
  await g.reload();
  await g.getByRole('tab', { name: 'Secrets' }).click();
  await g.getByText('Revealed. The player has turned it over.').waitFor();

  // 7. Player training saves; the GM sees it.
  await p.getByRole('tab', { name: 'Training' }).click();
  await p.getByLabel('What you want it to learn').fill('Guard the door');
  await p.getByRole('button', { name: 'Add command' }).click();
  await p.getByText('Saved to your account.').waitFor();
  await g.reload();
  await g.getByRole('tab', { name: 'Training' }).click();
  await g.getByText('Guard the door').first().waitFor();

  // 8. Friend: read only, no notes, no secrets.
  const F = await phone('friend');
  const f = F.page;
  await signUp(f, 'Sable');
  await p.goto(`${base}#/account`);
  await p.getByRole('button', { name: 'Show my friend code' }).click();
  const fcode = (await p.locator('.code-big').innerText()).trim();
  await f.getByLabel('Code').fill(fcode);
  await f.getByRole('button', { name: 'Use code' }).click();
  await f.getByText('You and Wren are now friends.').waitFor();
  await f.getByRole('button', { name: 'See creatures' }).click();
  await f.locator('.acct-link', { hasText: 'Bramblekin' }).click();
  await f.getByText('Wren’s creature · read only').waitFor();
  await f.locator('#geStatBlock').waitFor();
  await shot(f, '06-friend-read-only');
  assert.ok(await noSideScroll(f), 'friend view fits');
  assert.equal(await f.locator('input, textarea').count(), 0, 'nothing editable');
  assert.ok(!F.bodies.some((b) => b.includes('storm wyrm') || b.includes('voice in the shell')), 'friend never receives notes or secrets');
  await G.page.goto(`${base}#/account`);
  await g.locator('.acct-group', { hasText: 'Wren' }).getByText('Bramblekin').waitFor();
  await g.getByRole('heading', { name: 'Your table' }).scrollIntoViewIfNeeded();
  await g.evaluate(() => window.scrollBy(0, -80));
  await shot(g, '07-gm-table');

  assert.deepEqual([...P.errors, ...G.errors, ...F.errors], []);
  await Promise.all([P.ctx.close(), G.ctx.close(), F.ctx.close()]);
});
