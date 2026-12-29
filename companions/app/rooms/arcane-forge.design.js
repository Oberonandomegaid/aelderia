// Arcane Forge: inventory, item designs and idea starters.
// None of this adds a rule. It turns the book's materials and the GM's choices into tidy records,
// so the player isn't retyping things and the GM isn't writing item cards from nothing.

import * as R from './arcane-forge.rules.js';

const num = (v, d = 0) => (v === '' || v == null || Number.isNaN(Number(v)) ? d : Number(v));
const round1 = (n) => Math.round(n * 10) / 10;

// ---------- Inventory ----------
// Category -> the book's structural material family (Standard structural material families) and how it is
// usually counted. Structural parts are counted in Crafting Units; a single magical part is counted in pieces.
// Each record keeps its own unit, so a single rare claw needn't be turned into CU.
export const CATEGORIES = [
  { key: 'Metal', family: 'Metal & Alloys', unit: 'CU' },
  { key: 'Wood', family: 'Wood & Plant', unit: 'CU' },
  { key: 'Stone or crystal', family: 'Stone, Glass & Crystal', unit: 'CU' },
  { key: 'Bone', family: 'Bone, Horn & Natural Armour', unit: 'CU' },
  { key: 'Horn', family: 'Bone, Horn & Natural Armour', unit: 'CU' },
  { key: 'Tooth or fang', family: 'Bone, Horn & Natural Armour', unit: 'pieces' },
  { key: 'Claw', family: 'Bone, Horn & Natural Armour', unit: 'pieces' },
  { key: 'Scale', family: 'Bone, Horn & Natural Armour', unit: 'CU' },
  { key: 'Shell or chitin', family: 'Bone, Horn & Natural Armour', unit: 'CU' },
  { key: 'Hide or leather', family: 'Hide, Leather & Textiles', unit: 'CU' },
  { key: 'Fur or feather', family: 'Hide, Leather & Textiles', unit: 'CU' },
  { key: 'Silk, web or sinew', family: 'Hide, Leather & Textiles', unit: 'CU' },
  { key: 'Cloth', family: 'Hide, Leather & Textiles', unit: 'CU' },
  { key: 'Gland or organ', family: '', unit: 'pieces' },
  { key: 'Eye', family: '', unit: 'pieces' },
  { key: 'Venom or blood', family: '', unit: 'pieces' },
  { key: 'Ooze', family: '', unit: 'pieces' },
  { key: 'Essence or core', family: '', unit: 'pieces' },
  { key: 'Binder', family: '', unit: 'pieces', binder: true },
  { key: 'Other', family: '', unit: 'pieces' },
];
export const category = (key) => CATEGORIES.find((c) => c.key === key) || CATEGORIES[CATEGORIES.length - 1];
export const isBinder = (m) => m.category === 'Binder';
// "Fire dragon claw", "Unspecified claw", "Steel billets".
const NOUN = { Claw: 'claw', Bone: 'bone', Horn: 'horn', 'Tooth or fang': 'fang', Scale: 'scales', 'Shell or chitin': 'shell', 'Hide or leather': 'hide', Eye: 'eye', Ooze: 'ooze', 'Gland or organ': 'gland', 'Fur or feather': 'pelt' };
export function matName(m) {
  const noun = NOUN[m.category];
  if (!m.origin) return `Unspecified ${m.category === 'Other' ? 'material' : (noun || m.category).toLowerCase()}`;
  if (!noun || m.origin.toLowerCase().includes(noun) || m.origin.includes('·')) return m.origin;
  return `${m.origin} ${noun}`;
}
export const unitLabel = (m, q = 2) => (m.unit === 'CU' ? 'CU' : q === 1 ? 'piece' : 'pieces');

// Old (first version) bag records -> inventory records. Nothing is thrown away: old fields stay on the record.
const GUESS = [
  [/claw|talon/i, 'Claw'], [/fang|tooth|tusk/i, 'Tooth or fang'], [/horn|antler/i, 'Horn'], [/scale|plate/i, 'Scale'],
  [/shell|chitin|carapace/i, 'Shell or chitin'], [/bone|skull/i, 'Bone'], [/hide|leather|skin/i, 'Hide or leather'],
  [/fur|feather|pelt/i, 'Fur or feather'], [/silk|web|sinew/i, 'Silk, web or sinew'], [/cloth/i, 'Cloth'],
  [/gland|organ|heart|liver|gallstone/i, 'Gland or organ'], [/eye/i, 'Eye'], [/venom|blood|poison/i, 'Venom or blood'],
  [/ooze|slime/i, 'Ooze'], [/essence|core|ember|crystal heart/i, 'Essence or core'], [/billet|iron|steel|metal|ore|bronze|mithral/i, 'Metal'],
  [/timber|wood|bark/i, 'Wood'], [/stone|glass|crystal|gem|obsidian/i, 'Stone or crystal'],
];
const FAMILY_CAT = { 'Metal & Alloys': 'Metal', 'Wood & Plant': 'Wood', 'Stone, Glass & Crystal': 'Stone or crystal', 'Bone, Horn & Natural Armour': 'Bone', 'Hide, Leather & Textiles': 'Hide or leather' };
export function upgradeMaterial(m) {
  if (m.category) return m;
  const text = `${m.part || ''} ${m.notes || ''}`;
  let cat = m.kind === 'binder' ? 'Binder' : (GUESS.find(([re]) => re.test(text)) || [])[1];
  if (!cat) cat = m.kind === 'structural' ? FAMILY_CAT[m.family] || 'Other' : 'Other';
  return {
    ...m,
    category: cat,
    rarity: m.pristine ? R.tierUp(m.tier || 'Common') : m.tier || 'Common',
    origin: [m.creature, m.part].filter(Boolean).join(' · '),
    unit: m.kind === 'structural' ? 'CU' : 'pieces',
    source: m.source || 'player',
    history: m.history || [],
  };
}

// What other open projects have set aside from a record.
export function reserved(f, matId, exceptProjectId = '') {
  return (f.projects || [])
    .filter((p) => p.id !== exceptProjectId)
    .reduce((a, p) => a + num(p.use?.[matId]), 0);
}
export const available = (f, m, exceptProjectId = '') => Math.max(0, round1(num(m.qty) - reserved(f, m.id, exceptProjectId)));

// The picker: category -> rarity actually stocked -> variant -> quantity. Only stock this project can still use.
// `left` is what is still free after every open project's picks, this one's included.
export function stock(f) {
  return (f.materials || [])
    .filter((m) => !m.gone)
    .map((m) => ({ m, left: available(f, m) }))
    .filter((x) => x.left > 0);
}
export const stockedCategories = (rows) => CATEGORIES.map((c) => c.key).filter((k) => rows.some((x) => x.m.category === k));
export const stockedRarities = (rows, cat) => R.RARITIES.filter((r) => rows.some((x) => x.m.category === cat && x.m.rarity === r));
export const variants = (rows, cat, rar) => rows.filter((x) => x.m.category === cat && x.m.rarity === rar);

// Main structural material family for the blueprint check: the family with the most CU chosen.
export function mainFamily(f, p) {
  const tally = {};
  for (const [id, q] of Object.entries(p.use || {})) {
    const m = f.materials.find((x) => x.id === id);
    const fam = m && category(m.category).family;
    if (fam && num(q) > 0) tally[fam] = (tally[fam] || 0) + (m.unit === 'CU' ? num(q) : 0.01);
  }
  const best = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
  return best ? best[0] : '';
}

export function note(m, change, why) {
  m.history = m.history || [];
  m.history.push({ at: new Date().toISOString(), change, why });
  if (m.history.length > 40) m.history.splice(0, m.history.length - 40);
}

// ---------- Item designs ----------
// One design ("spec") describes an item exactly: the GM's base item, each of the three versions, the agreed
// result and the finished armoury record all use the same shape, so the card always shows approved numbers.
export const LOOKS = ['Plain', 'Fire', 'Frost', 'Lightning', 'Thunder', 'Venom', 'Acid', 'Shadow', 'Radiant', 'Nature', 'Arcane', 'Blood', 'Stone', 'Other'];
export const DAMAGE_TYPES = ['fire', 'cold', 'lightning', 'thunder', 'poison', 'acid', 'necrotic', 'radiant', 'force', 'psychic', 'piercing', 'slashing', 'bludgeoning'];
export const DIE_SIZES = ['d4', 'd6', 'd8', 'd10', 'd12'];
export const WHEN = [
  ['hit', 'on every hit'],
  ['turn', 'once per turn, on a hit'],
  ['rest', 'when the wielder chooses, limited uses (see uses)'],
  ['target', 'only against the creatures named in limits'],
];
export const blankSpec = () => ({ name: '', itemKey: 'longsword', label: '', rarity: 'Common', attune: false, bonus: 0, look: 'Plain', lookOther: '', effect: '', dmgN: 0, dmgDie: 'd6', dmgType: 'fire', dmgWhen: 'hit', uses: '', saveDC: '', limits: '' });
// A version's changes. Blank means "same as the base item", never "nothing".
export const blankVersion = () => ({ same: true, bonus: '', dmgN: '', dmgDie: '', dmgType: '', dmgWhen: '', effect: '', limits: '' });

export function resolve(base, v) {
  const s = { ...blankSpec(), ...base };
  if (!v || v.same) return s;
  for (const k of ['bonus', 'dmgN', 'dmgDie', 'dmgType', 'dmgWhen']) if (v[k] !== '' && v[k] != null) s[k] = k === 'bonus' || k === 'dmgN' ? num(v[k]) : v[k];
  if (v.effect && v.effect.trim()) s.effect = [s.effect, v.effect.trim()].filter(Boolean).join('\n');
  if (v.limits && v.limits.trim()) s.limits = v.limits.trim();
  return s;
}
const RULE_KEYS = ['itemKey', 'rarity', 'attune', 'bonus', 'effect', 'dmgN', 'dmgDie', 'dmgType', 'dmgWhen', 'uses', 'saveDC', 'limits'];
export const sameRules = (a, b) => RULE_KEYS.every((k) => String(a[k] ?? '') === String(b[k] ?? ''));

// The rule lines on a card, in plain words, from the design itself.
export function describe(s) {
  const it = R.findItem(s.itemKey);
  const lines = [];
  const b = num(s.bonus);
  if (b > 0) lines.push(it.show === 'weapon' ? `+${b} to attack and damage rolls.` : it.show === 'armour' ? `+${b} to Armor Class.` : `+${b} bonus (as your GM describes).`);
  if (num(s.dmgN) > 0) {
    const when = (WHEN.find(([k]) => k === s.dmgWhen) || WHEN[0])[1];
    lines.push(`Extra ${num(s.dmgN)}${s.dmgDie} ${s.dmgType} damage, ${when}.`);
  }
  if (s.effect && s.effect.trim()) lines.push(s.effect.trim());
  if (s.saveDC) lines.push(`Saving throw DC ${s.saveDC}.`);
  if (s.uses && s.uses.trim()) lines.push(`Uses: ${s.uses.trim()}`);
  if (s.limits && s.limits.trim()) lines.push(`Limits: ${s.limits.trim()}`);
  if (!lines.length) lines.push(s.rarity === 'Mundane' ? 'A well-made ordinary item. No magic.' : 'No extra properties.');
  return lines;
}
export const lookText = (s) => (s.look === 'Other' ? s.lookOther || '' : s.look === 'Plain' ? '' : s.look);
// One short line for previews ("+1 · 1d4 fire on every hit · glows").
export function summary(s) {
  const bits = [];
  if (num(s.bonus) > 0) bits.push(`+${num(s.bonus)}`);
  if (num(s.dmgN) > 0) bits.push(`${num(s.dmgN)}${s.dmgDie} ${s.dmgType}`);
  if (s.effect && s.effect.trim()) bits.push(s.effect.trim().split('\n')[0].slice(0, 60));
  return bits.join(' · ') || 'No bonus or extra effect';
}

// ---------- Idea starters ----------
// Small and editable. Words in the material names and the player's hopes suggest themes, as the book's
// "Let the material suggest its magic" and "Material flavour" do. They are ideas for the GM, never rules:
// using one only fills in text the GM then edits. No damage dice are ever added by an idea.
export const IDEAS = [
  { words: ['fire', 'flame', 'flames', 'burn', 'burns', 'ember', 'magma', 'lava', 'red', 'salamander', 'hell'], theme: 'Elemental fire', idea: 'Fire on impact, or protection from heat. Decide how often and how much.', look: 'Fire' },
  { words: ['frost', 'ice', 'cold', 'snow', 'white', 'winter', 'freeze', 'freezing'], theme: 'Elemental cold', idea: 'A cold strike, or warmth against freezing weather.', look: 'Frost' },
  { words: ['storm', 'lightning', 'spark', 'blue', 'shock', 'crackle', 'crackles'], theme: 'Storm and lightning', idea: 'Jumping lightning, or a burst of speed in a storm.', look: 'Lightning' },
  { words: ['thunder', 'boom', 'roar', 'horn'], theme: 'Concussive force', idea: 'Thunder on impact, a shove or a knockdown chance (with a save or contest).', look: 'Thunder' },
  { words: ['venom', 'poison', 'toxic', 'gland', 'green', 'wyvern', 'snake', 'serpent'], theme: 'Toxin', idea: 'Poison on a hit, or a short weakening toxin with a save.', look: 'Venom' },
  { words: ['acid', 'black', 'corrode', 'corrosive'], theme: 'Corrosion', idea: 'Acid that eats armour, or resistance to acid.', look: 'Acid' },
  { words: ['fang', 'tooth', 'teeth', 'bleed', 'bleeding', 'wolf'], theme: 'Bleeding wounds', idea: 'Wounds that keep bleeding; keep it short and limited.', look: '' },
  { words: ['claw', 'talon', 'sharp', 'blade', 'edge', 'cut'], theme: 'A keener edge', idea: 'A sharper weapon: a small bonus to hit or damage if the rarity allows.', look: '' },
  { words: ['ooze', 'slime', 'sticky', 'grab', 'grabbing'], theme: 'Grabbing and restraint', idea: 'A grabbing blade or sticky strike that briefly holds a foe (save ends).', look: '' },
  { words: ['spider', 'web', 'silk', 'climb'], theme: 'Webs and climbing', idea: 'Climbing, or a limited web that restrains (save, rest limit).', look: '' },
  { words: ['scale', 'scales', 'hide', 'shell', 'chitin', 'carapace', 'tough', 'armour', 'armor'], theme: 'Natural toughness', idea: 'Protection: Armor Class, damage reduction or resistance. Not all three.', look: '' },
  { words: ['feather', 'wing', 'wings', 'griffon', 'hawk', 'fly', 'flight'], theme: 'Air and movement', idea: 'Lighter steps, slowed falls or a burst of movement.', look: '' },
  { words: ['eye', 'eyes', 'see', 'sight', 'watch'], theme: 'Senses', idea: 'Seeing in darkness, spotting the hidden, or a warning sense.', look: '' },
  { words: ['basilisk', 'gallstone', 'stone', 'petrify', 'medusa'], theme: 'Petrification and restraint', idea: 'Stiffening limbs or slowing a target (save, rest limit).', look: 'Stone' },
  { words: ['voidglass', 'void', 'blink', 'teleport', 'displace'], theme: 'Space and displacement', idea: 'A short blink, or a blurred, hard-to-hit outline.', look: 'Arcane' },
  { words: ['moonstone', 'pearl', 'dream', 'dreams', 'moon'], theme: 'Dreams and emotion', idea: 'Calm, fear or a soothing light; small and limited.', look: 'Arcane' },
  { words: ['amber', 'resin', 'vine', 'root', 'treant', 'growth', 'living'], theme: 'Growth and nature', idea: 'Roots that hold, or slow natural healing.', look: 'Nature' },
  { words: ['psionic', 'mind', 'thought', 'memory', 'telepathy'], theme: 'Thought and memory', idea: 'A brief telepathic link or a perfect memory.', look: 'Arcane' },
  { words: ['infernal', 'devil', 'demon', 'fiend', 'curse', 'contract'], theme: 'Curses and bargains', idea: 'A curse on a foe, or a binding promise. Mind the cost.', look: 'Shadow' },
  { words: ['fey', 'feydust', 'glamour', 'charm', 'pixie'], theme: 'Glamour and trickery', idea: 'A disguise, a charm or a trick of the eye.', look: 'Arcane' },
  { words: ['vellum', 'time', 'foresight', 'preserve'], theme: 'Time and foresight', idea: 'A moment of foresight, such as advantage once per rest.', look: 'Arcane' },
  { words: ['shadow', 'night', 'dark', 'darkness', 'umbral'], theme: 'Shadow', idea: 'Hiding in dim light, or necrotic harm with limits.', look: 'Shadow' },
  { words: ['holy', 'radiant', 'sun', 'angel', 'celestial', 'light'], theme: 'Radiance', idea: 'Light, or radiant harm against fiends or undead.', look: 'Radiant' },
  { words: ['undead', 'ghost', 'ghoul', 'wraith', 'skeleton', 'zombie', 'lich'], theme: 'Against the dead', idea: 'Glows near undead, or a bane against them.', look: '' },
  { words: ['dragon', 'drake', 'wyrm'], theme: 'Dragon bane or dragon power', idea: 'Extra effect against Dragons, or a breath-like burst with limited uses.', look: '' },
  { words: ['giant', 'giants', 'troll', 'ogre'], theme: 'Giant bane', idea: 'Finds a Giant’s weakness: an extra bonus only against Giants (as in the Giantbreaker’s Wrath).', look: '' },
];

const words = (text) => String(text || '').toLowerCase().match(/[a-z]+/g) || [];
// Up to three themes, best match first. Unknown words simply give nothing.
export function ideasFor(texts, extra = []) {
  const bag = new Set(texts.flatMap(words));
  const lib = [...extra.filter((e) => e && e.words?.length && e.idea), ...IDEAS];
  return lib
    .map((e) => ({ ...e, hits: e.words.filter((w) => bag.has(String(w).toLowerCase())) }))
    .filter((e) => e.hits.length)
    .sort((a, b) => b.hits.length - a.hits.length)
    .slice(0, 3);
}
