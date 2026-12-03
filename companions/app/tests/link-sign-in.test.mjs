// Scanning a code while signed out: the sign-in form appears, and signing in on that same page
// must carry straight on to the code (it used to just sit there, because the address didn't change).
// Uses tests/fake-cloud.js in place of the account service.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { serve } from './serve.mjs';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* not installed */ }
const skip = chromium ? false : 'Playwright not installed';
const FAKE = readFileSync(new URL('./fake-cloud.js', import.meta.url), 'utf8');

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(0);
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

async function phoneWith(setup) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await ctx.route('**/js/cloud.js', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}#/journal`);
  await page.locator('.contents').waitFor();
  const out = await page.evaluate(setup);
  return { ctx, page, errors, out };
}
async function signIn(page, email, pass) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(pass);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test('a friend code scanned while signed out carries on after signing in', { skip }, async () => {
  const { ctx, page, errors, out } = await phoneWith(async () => {
    const c = await import('./js/cloud.js');
    const a = YSFake.addUser('Tester', 'player', 'tester@example.test', 'pw-tester-1');
    YSFake.addUser('Tester Two', 'player', 'two@example.test', 'pw-tester-2');
    YSFake.signInAs(a);
    const { code } = await c.makeCode('friend');
    localStorage.setItem('ys-fake-cloud', JSON.stringify({ ...JSON.parse(localStorage.getItem('ys-fake-cloud')), me: null }));
    return { code };
  });
  // The camera opens the link: signed out, so it asks to sign in first.
  await page.goto(`${base}#/link/${out.code}`);
  await page.getByText(`code ${out.code} will be used straight after`).waitFor();
  await signIn(page, 'two@example.test', 'wrong-password');
  await page.getByText('That email and password don’t match an account.').waitFor();
  await signIn(page, 'two@example.test', 'pw-tester-2');
  await page.getByRole('heading', { name: 'Use this code?' }).waitFor({ timeout: 5000 });
  await page.getByRole('button', { name: 'Use code' }).click();
  await page.getByText('You and Tester are now friends.').waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a trade code scanned while signed out opens the trade after signing in', { skip }, async () => {
  const { ctx, page, errors, out } = await phoneWith(async () => {
    const c = await import('./js/cloud.js');
    const a = YSFake.addUser('Tester', 'player', 'tester@example.test', 'pw-tester-1');
    YSFake.addUser('Tester Two', 'player', 'two@example.test', 'pw-tester-2');
    YSFake.signInAs(a);
    const { code } = await c.tradeStart();
    localStorage.setItem('ys-fake-cloud', JSON.stringify({ ...JSON.parse(localStorage.getItem('ys-fake-cloud')), me: null }));
    return { code };
  });
  await page.goto(`${base}#/trade/${out.code}`);
  await page.getByText(`Sign in and trade ${out.code} opens straight after.`).waitFor();
  await page.getByRole('link', { name: 'Sign in' }).last().click();
  await signIn(page, 'two@example.test', 'pw-tester-2');
  await page.waitForFunction((c) => location.hash === `#/trade/${c}`, out.code);
  await page.getByText(/Tester/).first().waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});
