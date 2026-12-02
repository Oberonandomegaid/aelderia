// Builds rooms/apothecaria.data.js from the Apothecaria book (companions/apothecaria/homebrewery-source.md,
// the 2024 wording). Run: node tools/extract-apothecaria.mjs  (from companions/app)
// Every herb, binder and d100 entry comes from the book's own tables. Nothing is made up here,
// except the binder affinity tags, which are read from each binder's description (see BINDER_AFFINITY).
import { readFileSync, writeFileSync } from 'node:fs';

const src = readFileSync(new URL('../../apothecaria/homebrewery-source.md', import.meta.url), 'utf8').split('\n');
const RAR = { C: 'Common', U: 'Uncommon', R: 'Rare', UR: 'Ultra Rare', L: 'Legendary' };
const clean = (s) => s.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
const cells = (line) => line.split('|').slice(1, -1).map((c) => c.trim());

// ---- Herbs: one table per affinity chapter ----
const plants = [];
const guide = {};
let aff = '';
let chapterAff = '';
let card = null;
let side = false;
for (let i = 0; i < src.length; i++) {
  const l = src[i];
  let m = l.match(/^##### THE FLORA ARCANA · (\w+)/);
  if (m) {
    chapterAff = m[1][0] + m[1].slice(1).toLowerCase();
    guide[chapterAff] = { drink: [], throw: [], ointment: [] };
    continue;
  }
  m = l.match(/^#### (Drink|Throw|Ointment)/i);
  if (m && chapterAff && !aff) {
    side = false;
    card = m[1].toLowerCase().startsWith('drink') ? 'drink' : m[1].toLowerCase().startsWith('throw') ? 'throw' : 'ointment';
    continue;
  }
  if (card && /^Side effects/i.test(l)) {
    side = true;
    continue;
  }
  if (card && /^- /.test(l)) {
    guide[chapterAff][card].push((side ? 'Possible side effect: ' : '') + clean(l.replace(/^- /, '')));
    continue;
  }
  if (card && /^}}/.test(l)) card = null;
  m = l.match(/^## (\w+)-Aligned Plants/);
  if (m) {
    aff = m[1];
    continue;
  }
  if (aff && /^\| \*\*/.test(l)) {
    const [name, part, effect, severe] = cells(l);
    const nm = name.match(/\*\*(.+?)\*\*\s*\((C|U|R|UR|L)\)/);
    plants.push({ name: nm[1].trim(), rarity: RAR[nm[2]], affinity: aff, part: clean(part), effect: clean(effect), severe: clean(severe) });
    continue;
  }
  if (aff && /^}}/.test(l)) aff = '';
}

// Habitats from the Rarity and Habitat Index.
const habitat = {};
for (const l of src) {
  const c = l.startsWith('|') ? cells(l) : [];
  if (c.length === 3 && plants.some((p) => p.name === c[0])) habitat[c[0]] = c[2];
}
for (const p of plants) p.habitat = habitat[p.name] || '';

// ---- Binders ----
const binders = [];
let kind = '';
for (const l of src) {
  const m = l.match(/^## (Drinkable|Throwable|Ointment) Binders/);
  if (m) kind = { Drinkable: 'drink', Throwable: 'throw', Ointment: 'ointment' }[m[1]];
  else if (/^#{1,3} /.test(l)) kind = '';
  if (kind && /^\| \*\*/.test(l)) {
    const c = cells(l);
    const nm = c[0].match(/\*\*(.+?)\*\*\s*\((C|U|R|UR|L)\)/);
    binders.push({ name: nm[1].trim(), rarity: RAR[nm[2]], kind, type: c[1], traits: clean(c[2]), ...(kind === 'throw' ? { radius: c[3] } : kind === 'ointment' ? { duration: c[3] } : {}) });
  }
}

// Affinity each binder leans to, read from its description. '' = neutral (no affinity).
// The owner checks this list. A binder that leans several ways matches any of them for the Harmony d4.
const BINDER_AFFINITY = {
  'Spring Water': [], 'Dwarven Ale': [], 'Elven Wine': [], Moondew: ['Radiant', 'Psychic'], 'Tincture of Ash': ['Fire'], 'Twilight Tea': [],
  'Sunroot Juice': [], 'Ironbark Extract': ['Earth'], 'Void Milk': ['Psychic', 'Eldritch'], 'Dragonbone Broth': [], 'Rivergold Mead': [], 'Spectral Cordial': ['Necrotic'],
  'Spirit Resin': ['Fire'], 'Volatile Spirits': ['Fire', 'Lightning'], 'Troll Spit': ['Poison'], 'Greenglass Oil': [], 'Lightning Varnish': ['Lightning'], 'Cindersoot Paste': [],
  'Shimmerdust Flask': ['Radiant'], 'Noxfire Oil': ['Necrotic', 'Infernal'], 'Rattler Salts': ['Lightning'], 'Skyglass Powder': ['Psychic', 'Lightning'], 'Blast Honey': ['Fire'], 'Frostfire Gel': ['Cold', 'Fire'],
  'Cave Resin': [], 'Witchhazel Salve': [], 'Mithbark Oil': ['Fire', 'Cold', 'Lightning', 'Earth', 'Water', 'Air'], 'Drake Slime': ['Fire'], 'Ghost Fat Salve': ['Necrotic', 'Cold'], 'Gloam Jelly': ['Radiant'],
  'Frostcap Wax': ['Cold'], 'Blackroot Balm': ['Poison'], 'Sunsear Grease': ['Fire'], 'Thornmilk Butter': [], 'Voidpitch Paste': ['Psychic'], Stormwax: ['Lightning'],
};
for (const b of binders) {
  if (!(b.name in BINDER_AFFINITY)) throw new Error(`No affinity tag for binder ${b.name}`);
  b.affinity = BINDER_AFFINITY[b.name];
}

// ---- d100 tables ----
function d100(title) {
  const out = [];
  let on = false;
  for (const l of src) {
    if (l.startsWith('## ')) on = l.startsWith(`## ${title}`);
    if (!on) continue;
    const m = l.match(/^\| (\d+) \| (.+) \|$/);
    if (m) out[Number(m[1]) - 1] = clean(m[2]);
  }
  return out;
}
const useless = d100('Useless Potion (d100)');
const mishap = d100('Magical Mishap (d100)');

const check = (ok, why) => {
  if (!ok) throw new Error(why);
};
check(plants.length === 190, `expected 190 herbs, got ${plants.length}`);
check(binders.length === 36, `expected 36 binders, got ${binders.length}`);
check(useless.length === 100 && useless.every(Boolean), 'useless table incomplete');
check(mishap.length === 100 && mishap.every(Boolean), 'mishap table incomplete');
check(Object.keys(guide).length === 13, `expected 13 chapters, got ${Object.keys(guide).length}`);

const out = `// Generated by tools/extract-apothecaria.mjs from companions/apothecaria/homebrewery-source.md (2024).
// Don't edit by hand: change the book, then run the tool again.
export const PLANTS = ${JSON.stringify(plants, null, 0).replace(/},{/g, '},\n{')};
export const BINDERS = ${JSON.stringify(binders, null, 0).replace(/},{/g, '},\n{')};
export const GUIDE = ${JSON.stringify(guide, null, 1)};
export const USELESS = ${JSON.stringify(useless, null, 0).replace(/","/g, '",\n"')};
export const MISHAP = ${JSON.stringify(mishap, null, 0).replace(/","/g, '",\n"')};
`;
writeFileSync(new URL('../rooms/apothecaria.data.js', import.meta.url), out);
console.log(`${plants.length} herbs, ${binders.length} binders, ${useless.length}+${mishap.length} d100 entries, ${Object.keys(guide).length} chapters`);
