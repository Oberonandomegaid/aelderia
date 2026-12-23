// The Genesis Egg room end to end on a phone: start an egg, four infusions, hatch,
// GM finalises, a training session, and a secret the player turns over.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* not installed */ }
const skip = chromium ? false : 'Playwright not installed';

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(0);
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

test('raise, hatch, finalise, train and reveal', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const noSideScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

  await page.goto(`${base}#/room/genesis-egg`);
  await page.getByRole('heading', { name: 'Start a new egg' }).waitFor();
  await page.getByLabel('Bonded character').fill('Thalor Greenbark');
  await page.getByLabel('Character level').fill('3');
  await page.getByRole('button', { name: 'Start the egg' }).click();

  // Infusion 1 needs an Aspect.
  await page.getByRole('button', { name: 'Make infusion 1' }).click();
  await page.getByText('Choose an Aspect first.').waitFor();
  await page.getByLabel('Aspect', { exact: true }).selectOption('Acid');
  assert.equal(await page.locator('.ge-egg-plain').count(), 1, 'plain grey until it is infused');
  assert.equal(await page.getByLabel(/Magic item charge/).count(), 0, 'charges no longer pay');
  await page.getByLabel('How did I do this?').fill('Bathed it in swamp acid');
  await page.getByRole('button', { name: 'Make infusion 1' }).click();
  await page.getByText('How: Bathed it in swamp acid').waitFor();
  assert.equal(await page.locator('.ge-egg-plain').count(), 0, 'no longer plain after the first infusion');
  await page.getByRole('button', { name: 'Make infusion 2' }).click();
  await page.getByLabel('What it looks like').fill('Mossy insectoid');
  await page.getByRole('button', { name: 'Make infusion 3' }).click();
  await page.getByLabel('Name your creature').fill('Bramblekin');
  await page.getByLabel('Spell slot (any level)').check();
  await page.getByRole('button', { name: 'Make infusion 4' }).click();
  await page.getByText("Thalor Greenbark's exhaustion: 4").waitFor();
  await page.getByText('−8 to every d20 roll, −20 ft speed.').waitFor();
  assert.ok(await noSideScroll(), 'egg page fits');

  await page.getByText('3 Health / 1 Magic').first().waitFor();
  // A player passes the egg on; only the GM hatches it.
  assert.equal(await page.getByRole('button', { name: /Hatch the egg/ }).count(), 0, 'no hatch button for a player');
  await page.getByText('Pass this to your GM to hatch it.').waitFor();
  await page.getByRole('button', { name: 'GM', exact: true }).click();
  await page.getByRole('button', { name: /Hatch the egg/ }).click();
  await page.getByRole('button', { name: 'Player', exact: true }).click();
  await page.getByRole('heading', { level: 2, name: 'Bramblekin' }).waitFor();
  await page.getByText(/Waiting for your GM/).waitFor();
  assert.equal(await page.locator('.ge-gm-only').count(), 0, 'player sees no GM box');

  // GM finalises.
  await page.getByRole('button', { name: 'GM', exact: true }).click();
  await page.getByRole('button', { name: /Fill in 13, 12, 12/ }).click();
  await page.getByLabel('STR score').fill('14');
  await page.getByLabel('STR score').press('Tab');
  await page.getByLabel('CON score').fill('14');
  await page.getByLabel('CON score').press('Tab');
  await page.getByLabel(/Care Score/).fill('9');
  await page.getByLabel(/Care Score/).press('Tab');
  await page.getByLabel('Evolution plans and story milestones').fill('Secret path to Juvenile');
  await page.getByLabel('Evolution plans and story milestones').press('Tab');
  await page.getByRole('button', { name: /Finalise Hatchling/ }).click();
  // Bramblegut's numbers: level 3, d10, CON 14 -> 28 HP; STR 14 + PB 2 -> +4.
  assert.equal(await page.locator('.ge-big div', { hasText: 'Hit points' }).locator('strong').innerText(), '28');
  await page.locator('.ge-care').getByText('Deep, enduring loyalty').waitFor();
  assert.ok(await noSideScroll(), 'GM creature page fits');

  // Back to player: results visible, hidden plans not.
  await page.getByRole('button', { name: 'Player', exact: true }).click();
  await page.locator('.ge-care').getByText('Deep, enduring loyalty').waitFor();
  assert.equal(await page.getByText('Secret path to Juvenile').count(), 0);
  assert.equal(await page.locator('.ge-ab input').count(), 0, 'player cannot edit scores');

  // Level up keeps old levels' HP: 28 + (6 + 2) = 36.
  await page.getByRole('button', { name: /levelled up/ }).click();
  assert.equal(await page.locator('.ge-big div', { hasText: 'Hit points' }).locator('strong').innerText(), '36');

  // Training: one session per long rest.
  await page.getByRole('tab', { name: 'Training' }).click();
  await page.getByLabel('What you want it to learn').fill('Guard the door');
  await page.getByRole('button', { name: 'Add command' }).click();
  await page.getByLabel(/Your d20 roll/).fill('20');
  await page.getByLabel(/ability modifier/).fill('2');
  await page.getByText('This earns 27 points').waitFor();
  await page.getByRole('button', { name: 'Record training' }).click();
  await page.getByText(/27 \/ 20 points/).waitFor();
  await page.getByText(/this long rest’s training session/).waitFor();
  assert.ok(await noSideScroll(), 'training page fits');

  // Learned commands show on the creature and in its stat block.
  await page.getByRole('tab', { name: 'Creature' }).click();
  await page.locator('.ge-known', { hasText: 'Guard the door' }).waitFor();
  const sb = page.locator('#geStatBlock');
  await sb.getByText(/Guard the door\. Simple, learned/).waitFor();
  assert.match(await sb.innerText(), /HP\s*36/);
  assert.doesNotMatch(await sb.innerText(), /Secret path/, 'player stat block has no GM notes');
  assert.ok(await noSideScroll(), 'creature page with stat block fits');

  // Player PDF downloads.
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.getByRole('button', { name: 'Download stat block PDF' }).click()]);
  assert.match(dl.suggestedFilename(), /^Bramblekin-stat-block\.pdf$/);
  const fs = await import('node:fs/promises');
  const pdf = await fs.readFile(await dl.path());
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');

  // GM copy includes the hidden notes.
  await page.getByRole('button', { name: 'GM', exact: true }).click();
  await page.locator('#geStatBlock').getByText(/Secret path to Juvenile/).waitFor();
  await page.getByRole('button', { name: 'Player', exact: true }).click();

  // GM writes and reveals a secret; the player turns it over.
  await page.getByRole('button', { name: 'GM', exact: true }).click();
  await page.getByRole('tab', { name: 'Secrets' }).click();
  await page.getByLabel('Title').fill('The voice in the shell');
  await page.getByLabel('What the card says').fill('It remembers an older bond.');
  await page.getByRole('button', { name: /Save secret/ }).click();
  await page.getByRole('button', { name: 'Player', exact: true }).click();
  await page.getByText('Nothing revealed yet.').waitFor();
  await page.getByRole('button', { name: 'GM', exact: true }).click();
  await page.getByRole('button', { name: 'Reveal to player' }).click();
  await page.getByRole('button', { name: 'Player', exact: true }).click();
  await page.getByRole('button', { name: /Turn over/ }).click();
  await page.getByRole('heading', { name: 'The voice in the shell' }).waitFor();

  // Everything survives a reload (saved in this browser).
  await page.reload();
  await page.getByRole('heading', { name: 'The voice in the shell' }).waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});

// Testing feedback, 3 Dec 2026: a level 6 creature taught "Bite". The app works out what the rules fix,
// the GM makes the choices, a Bite command points at its natural attack, and the stat block sits near the top.
const SHOTS = process.env.YS_SHOTS;
const BONEY = {
  tab: 'creature',
  egg: {
    id: 'boney', name: '', character: 'Moi', level: 6, campaign: '', exhaustion: 0,
    infusions: [{ source: 'hitdie' }, { source: 'hitdie' }, { source: 'hitdie' }, { source: 'slot' }],
    answers: { aspect: 'Draconic', aspectOther: '', care: { methods: [], detail: '', frequency: '' }, vision: { movement: ['Walking', 'Climbing'] }, name: 'Boney' },
    hatched: true,
    creature: {
      name: 'Boney', stage: 'Hatchling', health: 3, hitDie: 10, scores: null, finalised: false, saveProf: '', attackAbility: 'STR',
      conByLevel: [], hpOverride: '', careScore: 6, asiUsed: 0, evoJuvenile: false, evoAdult: false,
      details: { sizeType: '', ac: '', speed: '', skills: '', senses: '', languages: '', resistances: '', actions: '', bonusActions: '', reactionText: '', traits: '', spells: 'Spare the Dying', flavour: '' },
      reaction: { name: '', uses: 0, used: 0 }, castingsUsed: { l1: 0, l2: 0, l3: 0, l3or4: 0, signature: 0 }, gmHidden: { plans: '', future: '' },
      commands: [{ id: 'c1', name: 'Bite', type: 'Simple', points: 25, mastery: 3, log: [] }], trainedThisRest: false,
    },
  },
  archive: [], secrets: [],
};

test('GM choices only: stats worked out, Bite linked to its natural attack, stat block near the top', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}#/room/genesis-egg`);
  await page.evaluate((s) => localStorage.setItem('ys-genesis-v1', JSON.stringify(s)), BONEY);
  await page.reload();
  const sb = page.locator('#geStatBlock');
  await sb.waitFor();
  // The old disconnect: a mastered Bite with no attack. Now the player is told why.
  await sb.getByText('Natural attack not set yet. Your GM chooses it.').waitFor();

  await page.getByRole('button', { name: 'GM', exact: true }).click();
  await page.locator('.ge-todo').getByText('Its primary natural attack', { exact: false }).waitFor();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/g1-gm-todo.png` });
  await page.getByRole('button', { name: /Fill in 13, 12, 12/ }).click();
  await page.getByLabel('Proficient saving throw').selectOption('STR');
  await page.getByLabel('Athletics').check();
  await page.getByLabel('Perception').check();
  assert.ok(await page.getByLabel('Stealth').isDisabled(), 'no more than two skills');
  await page.getByLabel('Size', { exact: true }).selectOption('Small');
  await page.getByLabel('Creature type').selectOption('Dragon');
  await page.getByLabel('Armour Class', { exact: true }).fill('13');
  await page.getByLabel('Armour Class', { exact: true }).press('Tab');
  await page.getByLabel('Speed', { exact: true }).fill('25 ft., climb 15 ft.');
  await page.getByLabel('Speed', { exact: true }).press('Tab');
  await page.getByLabel('Name', { exact: true }).nth(1).fill('Bite');
  await page.getByLabel('Name', { exact: true }).nth(1).press('Tab');
  await page.getByLabel('Damage dice').selectOption('1d6');
  await page.getByLabel('Damage type').selectOption('piercing');
  if (SHOTS) { await page.locator('#geSetup').scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollTo(0, document.querySelector('#geSetup').getBoundingClientRect().top + window.scrollY - 60)); await page.screenshot({ path: `${SHOTS}/g2-gm-choices.png` }); }

  // Training: the GM says Bite makes its natural attack.
  await page.getByRole('tab', { name: 'Training' }).click();
  await page.getByLabel(/When commanded, it…/).first().selectOption('attack');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/g3-training-link.png` });
  await page.getByRole('tab', { name: 'Creature' }).click();
  await page.getByRole('button', { name: /Finalise Hatchling/ }).click();

  // The player's copy: STR 13 (+1), PB +3 at level 6.
  await page.getByRole('button', { name: 'Player', exact: true }).click();
  const text = await sb.innerText();
  assert.match(text, /Small dragon/);
  assert.match(text, /AC\s*13/);
  assert.match(text, /Speed\s*25 ft\., climb 15 ft\./);
  assert.match(text, /Bite\.\s*Melee Attack Roll: \+4, reach 5 ft\. Hit: 1d6 \+ 1 piercing damage\./);
  assert.match(text, /Athletics \+4, Perception \+3/);
  assert.match(text, /Passive Perception 13/);
  assert.match(text, /STR\s*13\s*\+1\s*\+4/, 'proficient STR save');
  assert.match(text, /Bite\. Simple, mastered\. Costs your action; uses its action\. It makes its Bite attack/);
  // The stat block comes before the bond, growth and the example from the book.
  const order = await page.evaluate(() => {
    const top = (sel) => document.querySelector(sel)?.getBoundingClientRect().top ?? -1;
    const byText = (t) => [...document.querySelectorAll('h2')].find((h) => h.textContent.trim() === t)?.getBoundingClientRect().top ?? -1;
    return { sb: top('#geStatBlock'), bond: byText('Bond'), growth: byText('Growth and magic') };
  });
  assert.ok(order.sb > 0 && order.sb < order.bond && order.sb < order.growth, JSON.stringify(order));
  assert.equal(await page.locator('.ge-ab input').count(), 0, 'player cannot edit scores');
  assert.equal(await page.locator('#geSetup').count(), 0, 'player sees no GM choices');
  if (SHOTS) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${SHOTS}/g4-player-top.png` });
    await page.evaluate(() => window.scrollTo(0, document.querySelector('#geStatBlock').getBoundingClientRect().top + window.scrollY - 60));
    await page.screenshot({ path: `${SHOTS}/g5-player-statblock.png` });
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'fits the phone');
  assert.deepEqual(errors, []);
  await ctx.close();
});
