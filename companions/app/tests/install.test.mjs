// Home-screen install: the manifest and iPhone tags are right, and the help card
// shows iPhone steps in Safari, hides once installed, and remembers "Not now".
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
import { platform } from '../js/install.js';

const here = new URL('..', import.meta.url);
let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* not installed */ }
const skip = chromium ? false : 'Playwright not installed';

const IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15';

test('platform picks the right steps', () => {
  assert.equal(platform(IPHONE_SAFARI, 5), 'ios-safari');
  assert.equal(platform(IPHONE_CHROME, 5), 'ios-other');
  assert.equal(platform(IPAD, 5), 'ios-safari');
  assert.equal(platform(IPAD, 0), 'desktop');
  assert.equal(platform('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0 Mobile', 5), 'android');
});

test('manifest and iPhone tags', () => {
  const m = JSON.parse(readFileSync(new URL('manifest.webmanifest', here)));
  assert.equal(m.display, 'standalone');
  assert.equal(m.start_url, './');
  assert.ok(m.icons.some((i) => i.purpose === 'maskable'));
  for (const i of m.icons) assert.ok(readFileSync(new URL(i.src, here)).length > 100, i.src);
  const html = readFileSync(new URL('index.html', here), 'utf8');
  assert.match(html, /rel="apple-touch-icon" href="icons\/apple-touch-icon.png"/);
  assert.match(html, /apple-mobile-web-app-capable" content="yes"/);
  assert.match(html, /apple-mobile-web-app-title" content="Your Story"/);
  // 180x180 PNG with no see-through corners (iPhone would fill them black).
  const png = readFileSync(new URL('icons/apple-touch-icon.png', here));
  assert.equal(png.readUInt32BE(16), 180);
  assert.equal(png.readUInt32BE(20), 180);
  assert.equal(png[25], 2, 'colour type RGB, no alpha');
});

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(0);
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

async function iphone({ standalone = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: IPHONE_SAFARI, reducedMotion: 'reduce' });
  await ctx.addInitScript((sa) => {
    window.YS_CLOUD_CONFIG = { url: '', key: '' };
    if (sa) Object.defineProperty(navigator, 'standalone', { get: () => true });
  }, standalone);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page, errors };
}

test('iPhone Safari: contents page shows the Add to Home Screen steps', { skip }, async () => {
  const { ctx, page, errors } = await iphone();
  await page.goto(base + '#/journal');
  const card = page.locator('#installCard');
  await card.waitFor();
  assert.match(await card.innerText(), /Add to Home Screen/);
  assert.match(await card.innerText(), /Share/);
  assert.equal(await page.locator('#installNow').count(), 0, 'iPhone has no install button');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  // Not now -> a small link that brings the steps back, and stays that way after reload.
  await page.getByRole('button', { name: 'Not now' }).click();
  await page.getByRole('button', { name: /How to put Your Story/ }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: /How to put Your Story/ }).click();
  await card.waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('opened from the home screen: no install help', { skip }, async () => {
  const { ctx, page, errors } = await iphone({ standalone: true });
  await page.goto(base + '#/journal');
  await page.locator('.contents a').first().waitFor();
  assert.equal(await page.locator('#installCard, #installShow').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});
