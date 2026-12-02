// Arcane Forge rules, taken from the Arcane Forge book (2024 wording):
// companions/arcane-forge/homebrewery-source.md. Page names in comments are the book's headings.
// Nothing here invents a rule. Where the book leaves a call to the GM, the app asks the GM.

export const RARITIES = ['Common', 'Uncommon', 'Rare', 'Very Rare', 'Legendary'];
export const rarityIndex = (r) => Math.max(0, RARITIES.indexOf(r));

// ---------- Harvesting monster parts ----------
// Creature CR -> material tier and harvest DC.
export function harvestBand(cr) {
  const n = Number(cr);
  if (!Number.isFinite(n) || n < 0) return null;
  if (n <= 2) return { tier: 'Common', dc: 10 };
  if (n <= 6) return { tier: 'Uncommon', dc: 15 };
  if (n <= 12) return { tier: 'Rare', dc: 20 };
  if (n <= 16) return { tier: 'Very Rare', dc: 23 };
  return { tier: 'Legendary', dc: 25 };
}

// A successful harvest is Pristine on a natural 20 or a total at least 10 over the DC.
export function harvestResult({ natural, total, dc }) {
  const success = Number(total) >= Number(dc);
  const pristine = success && (Number(natural) === 20 || Number(total) >= Number(dc) + 10);
  return { success, pristine };
}

// Pristine raises effective material rarity one tier, capped at Legendary.
export const tierUp = (tier) => RARITIES[Math.min(4, rarityIndex(tier) + 1)];
export const effectiveTier = (m) => (m.pristine ? tierUp(m.tier) : m.tier);

// ---------- Crafting Units ----------
export const MATERIAL_UNITS = [
  { key: 'billet', label: 'Metal billet (2 lb)', cu: 1 },
  { key: 'timber', label: 'Prepared timber billet', cu: 1 },
  { key: 'bone', label: 'Bone, horn, tooth, stone or crystal (2 lb)', cu: 1 },
  { key: 'sheet', label: 'Cloth, hide, leather or silk (0.05 m²)', cu: 1 },
  { key: 'scale-s', label: 'Small scale or plate', cu: 0.5 },
  { key: 'scale-m', label: 'Medium scale or plate', cu: 1 },
  { key: 'scale-l', label: 'Large scale or plate', cu: 2 },
  { key: 'hide-s', label: 'Small prepared whole hide', cu: 4 },
  { key: 'hide-m', label: 'Medium prepared whole hide', cu: 8 },
  { key: 'hide-l', label: 'Large prepared whole hide', cu: 16 },
];
export const unitCU = (key) => MATERIAL_UNITS.find((u) => u.key === key)?.cu ?? 1;

export const ITEM_FAMILIES = {
  Weapons: ['Short Blades', 'Swords', 'Axes', 'Polearms', 'Blunt Weapons', 'Bows', 'Crossbows', 'Staves & Magical Implements'],
  Armour: ['Flexible Armour', 'Mail & Linked Armour', 'Plate & Scale Armour', 'Shields', 'Helmets & Headgear', 'Armoured Accessories'],
  'Other items': ['Jewellery & Adornments', 'Clothing & Garments', 'Utility Trinkets'],
};
export const ALL_ITEM_FAMILIES = Object.values(ITEM_FAMILIES).flat();
export const MATERIAL_FAMILIES = ['Metal & Alloys', 'Bone, Horn & Natural Armour', 'Stone, Glass & Crystal', 'Wood & Plant', 'Hide, Leather & Textiles'];

// Weapon material quantities and armour coverage (Medium and Small wearers).
// group: 'heavy' = weapons, body armour, shields; 'light' = jewellery, clothing, trinkets, accessories (Time at the Workbench).
// show: where it goes in the armoury. shape: the placeholder picture.
export const ITEMS = [
  { key: 'dagger', label: 'Dagger', cu: 1, family: 'Short Blades', group: 'heavy', show: 'weapon', shape: 'dagger' },
  { key: 'shortsword', label: 'Shortsword', cu: 2, family: 'Short Blades', group: 'heavy', show: 'weapon', shape: 'sword' },
  { key: 'longsword', label: 'Longsword', cu: 3, family: 'Swords', group: 'heavy', show: 'weapon', shape: 'sword' },
  { key: 'greatsword', label: 'Greatsword (two-handed)', cu: 5, family: 'Swords', group: 'heavy', show: 'weapon', shape: 'greatsword' },
  { key: 'spear', label: 'Spear', cu: 2, family: 'Polearms', group: 'heavy', show: 'weapon', shape: 'spear' },
  { key: 'handaxe', label: 'Handaxe', cu: 2, family: 'Axes', group: 'heavy', show: 'weapon', shape: 'axe' },
  { key: 'battleaxe', label: 'Battleaxe', cu: 3, family: 'Axes', group: 'heavy', show: 'weapon', shape: 'axe' },
  { key: 'greataxe', label: 'Greataxe (two-handed)', cu: 5, family: 'Axes', group: 'heavy', show: 'weapon', shape: 'axe' },
  { key: 'warhammer', label: 'Warhammer', cu: 3, family: 'Blunt Weapons', group: 'heavy', show: 'weapon', shape: 'hammer' },
  { key: 'quarterstaff', label: 'Quarterstaff', cu: 2, family: 'Staves & Magical Implements', group: 'heavy', show: 'weapon', shape: 'staff' },
  { key: 'shortbow', label: 'Shortbow', cu: 2, family: 'Bows', group: 'heavy', show: 'weapon', shape: 'bow' },
  { key: 'longbow', label: 'Longbow', cu: 3, family: 'Bows', group: 'heavy', show: 'weapon', shape: 'bow' },
  { key: 'helmet', label: 'Helmet or hood', cu: 3, small: 2, family: 'Helmets & Headgear', group: 'heavy', show: 'armour', shape: 'helmet' },
  { key: 'pauldrons', label: 'Pair of pauldrons', cu: 3, small: 2, family: 'Armoured Accessories', group: 'heavy', show: 'armour', shape: 'pauldrons' },
  { key: 'bracers', label: 'Pair of bracers or gauntlets', cu: 3, small: 2, family: 'Armoured Accessories', group: 'heavy', show: 'armour', shape: 'bracers' },
  { key: 'greaves', label: 'Pair of greaves or boots', cu: 4, small: 3, family: 'Armoured Accessories', group: 'heavy', show: 'armour', shape: 'boots' },
  { key: 'shield', label: 'Shield facing', cu: 4, small: 3, family: 'Shields', group: 'heavy', show: 'armour', shape: 'shield' },
  { key: 'gilet', label: 'Torso gilet / sleeveless facing', cu: 12, small: 8, family: 'Plate & Scale Armour', group: 'heavy', show: 'armour', shape: 'armour' },
  { key: 'suit', label: 'Complete suit', cu: 30, small: 20, family: 'Plate & Scale Armour', group: 'heavy', show: 'armour', shape: 'armour' },
  // Jewellery, clothing and trinkets: the book gives no CU table for these, so the GM sets the CU.
  { key: 'ring', label: 'Ring', cu: null, family: 'Jewellery & Adornments', group: 'light', show: 'accessory', shape: 'ring' },
  { key: 'amulet', label: 'Amulet or pendant', cu: null, family: 'Jewellery & Adornments', group: 'light', show: 'accessory', shape: 'amulet' },
  { key: 'circlet', label: 'Circlet or bracelet', cu: null, family: 'Jewellery & Adornments', group: 'light', show: 'accessory', shape: 'ring' },
  { key: 'cloak', label: 'Cloak', cu: null, family: 'Clothing & Garments', group: 'light', show: 'accessory', shape: 'cloak' },
  { key: 'garment', label: 'Gloves, belt or other garment', cu: null, family: 'Clothing & Garments', group: 'light', show: 'accessory', shape: 'cloak' },
  { key: 'trinket', label: 'Utility trinket', cu: null, family: 'Utility Trinkets', group: 'light', show: 'accessory', shape: 'trinket' },
  { key: 'other', label: 'Something else (GM sets the CU)', cu: null, family: '', group: 'light', show: 'accessory', shape: 'trinket' },
];
export const findItem = (key) => ITEMS.find((i) => i.key === key) || ITEMS[ITEMS.length - 1];

// CU needed. Reinforcing existing equipment needs half the coverage, rounded up.
export function cuNeeded(itemKey, { small = false, mode = 'new', custom = null } = {}) {
  const it = findItem(itemKey);
  const full = it.cu == null ? (custom == null || custom === '' ? null : Number(custom)) : small && it.small ? it.small : it.cu;
  if (full == null) return null;
  if (mode === 'reinforce') return Math.ceil(full / 2);
  if (mode === 'infuse') return 0; // a bought or existing base keeps its structure
  return full;
}

// ---------- Binders (Magical Ingredients & Binders) ----------
export const BINDER_GUIDE = [
  'Normally optional when the materials and small effect make sense. GM decides.',
  'Recommended for ambitious enchantments. Can be left out if the source already supports a modest power.',
  'Normally required if lower-tier ingredients are being raised to a Rare result. Otherwise GM decides.',
  'Normally required, especially where lesser materials must hold stronger magic.',
  'Normally required, unless the GM approves a single self-stabilising legendary source.',
];
export const binderGuide = (rarity, mundane = false) => (mundane ? 'Never required for a mundane item.' : BINDER_GUIDE[rarityIndex(rarity)]);

// ---------- Ranks, XP and specialisation ----------
export const RANKS = [
  { name: 'Initiate', xp: 0, cap: [0], spec: 0 },
  { name: 'Apprentice', xp: 100, cap: [1], spec: 0 },
  { name: 'Journeyman', xp: 300, cap: [2], spec: 2 },
  { name: 'Master', xp: 750, cap: [3, 4], spec: 3 },
  { name: 'Grandmaster', xp: 1000, cap: [3, 4], spec: 5 },
];
export const rankIndex = (name) => Math.max(0, RANKS.findIndex((r) => r.name === name));
export const specBonus = (rank) => RANKS[rankIndex(rank)].spec;

// XP makes a crafter eligible for a trial; promotion only comes when the GM confirms the trial was passed.
export function trialEligible(rank, xp) {
  const i = rankIndex(rank);
  const next = RANKS[i + 1];
  if (!next) return null;
  return { next: next.name, need: next.xp, eligible: Number(xp) >= next.xp };
}

// How an item's rarity sits against the crafter's rank.
// 'at' = normal capability; 'below1' = one tier below; 'below2' = two or more below;
// 'above1' = one above (allowed at +5 DC per stage); 'beyond' = more than one above (not a standard attempt).
export function relation(rank, rarity) {
  const cap = RANKS[rankIndex(rank)].cap;
  const r = rarityIndex(rarity);
  if (cap.includes(r)) return 'at';
  const lo = Math.min(...cap);
  const hi = Math.max(...cap);
  if (r > hi) return r === hi + 1 ? 'above1' : 'beyond';
  return lo - r >= 2 ? 'below2' : 'below1';
}

// Experience Changes the Roll: which procedure applies.
// Returns { kind: 'four' | 'single' | 'auto' | 'not-allowed', advantage, disadvantage, aboveRank }.
export function procedure({ rank, rarity, hasBlueprint, familiar = false, exam = false }) {
  const rel = relation(rank, rarity);
  const disadvantage = !hasBlueprint;
  if (rel === 'beyond') return { kind: 'not-allowed', rel, advantage: false, disadvantage, aboveRank: false };
  const aboveRank = rel === 'above1';
  if (exam || aboveRank) return { kind: 'four', rel, advantage: false, disadvantage, aboveRank };
  if (familiar && rel === 'below2') return { kind: 'auto', rel, advantage: false, disadvantage, aboveRank };
  if (familiar || rel === 'below2') return { kind: 'single', rel, advantage: true, disadvantage, aboveRank };
  return { kind: 'four', rel, advantage: false, disadvantage, aboveRank };
}

// ---------- The Four Stages of Creation ----------
export const STAGE_DC = [12, 14, 17, 18, 20];
export const MASTERPIECE_DC = 25;

// DC per stage and the four-stage total. A bespoke Grandmaster masterpiece is DC 25 / 100
// and takes no above-rank penalty (it is still Legendary).
export function stageDC(rarity, { aboveRank = false, masterpiece = false } = {}) {
  const base = masterpiece ? MASTERPIECE_DC : STAGE_DC[rarityIndex(rarity)];
  const dc = base + (aboveRank && !masterpiece ? 5 : 0);
  return { dc, target: dc * 4 };
}

export const STAGE_NAMES = {
  weapon: ['Prepare and heat', 'Shape and forge', 'Temper and align', 'Finish and bind magic'],
  leather: ['Prepare and cut', 'Fit and shape', 'Stitch and reinforce', 'Treat and weave magic'],
  jewellery: ['Prepare components', 'Form the setting', 'Set and engrave', 'Seal and bind magic'],
  infusion: ['Prepare the base', 'Infuse materials', 'Stabilise effects', 'Complete final binding'],
};

const n = (v) => (v === '' || v == null ? NaN : Number(v));
const validDie = (d) => Number.isInteger(d) && d >= 1 && d <= 20;

// Kept die for one check: with disadvantage the lower of two, with advantage the higher.
export function keptDie(dice, { advantage = false, disadvantage = false } = {}) {
  const [a, b] = dice.map(n);
  if (advantage && disadvantage) return a; // they cancel: one ordinary die
  if (disadvantage) return Math.min(a, b);
  if (advantage) return Math.max(a, b);
  return a;
}
export const diceNeeded = ({ advantage = false, disadvantage = false } = {}) => (advantage !== disadvantage ? 2 : 1);

// Resolve four typed-in stage rolls.
// stages: [{ dice: [d] or [d1, d2], mod }]. reroll: { stage, die } for the Master's Steady Hand.
export function resolveFour({ stages, disadvantage = false, target, reroll = null }) {
  const rows = stages.map((s, i) => {
    let dice = (s.dice || []).map(n);
    let rerolled = false;
    if (reroll && reroll.stage === i && validDie(n(reroll.die))) {
      const kept0 = keptDie(dice, { disadvantage });
      if (kept0 === 1) {
        // Replace one die showing 1, then apply disadvantage with the other original die.
        const at = dice.indexOf(1);
        dice = dice.slice();
        dice[at] = n(reroll.die);
        rerolled = true;
      }
    }
    const kept = keptDie(dice, { disadvantage });
    const mod = Number(s.mod) || 0;
    return { kept, mod, total: kept + mod, rerolled };
  });
  const complete = rows.length === 4 && rows.every((r) => validDie(r.kept));
  if (!complete) return { complete: false, rows };
  const sum = rows.reduce((a, r) => a + r.total, 0);
  const ones = rows.filter((r) => r.kept === 1).length;
  const twenties = rows.filter((r) => r.kept === 20).length;
  const cancelled = Math.min(ones, twenties);
  const uncancelledOne = ones > cancelled;
  const unusedTwenty = twenties > cancelled;
  const margin = sum - target;
  return { complete: true, rows, sum, target, margin, ones, twenties, cancelled, uncancelledOne, unusedTwenty, ...outcome(margin, uncancelledOne), band: band(margin, uncancelledOne, unusedTwenty) };
}

// Ordinary failures and catastrophe.
export const OUTCOMES = {
  success: { title: 'Successful creation', text: 'The item is made.' },
  partial: { title: 'Partial success', text: 'Reduced function until it is re-tuned, or a shortfall the GM describes.' },
  rework: { title: 'Delay or rework', text: 'Usually 1d4 more hours of work.' },
  flawed: { title: 'Flawed result', text: 'An approved quirk or impairment.' },
  setback: { title: 'Significant setback', text: 'Time is lost and possibly part of the added materials.' },
  catastrophe: { title: 'Catastrophe', text: 'The project and the materials committed to it may be destroyed. An existing item on the anvil is at risk too.' },
};
export function outcome(margin, uncancelledOne = false) {
  if (uncancelledOne) return { outcome: 'catastrophe', why: 'An uncancelled natural 1.' };
  if (margin >= 0) return { outcome: 'success', why: '' };
  const short = -margin;
  if (short === 1) return { outcome: 'partial', why: '1 point short.' };
  if (short <= 3) return { outcome: 'rework', why: `${short} points short.` };
  if (short <= 5) return { outcome: 'flawed', why: `${short} points short.` };
  if (short <= 9) return { outcome: 'setback', why: `${short} points short.` };
  return { outcome: 'catastrophe', why: `${short} points short.` };
}

// Three Possible Creations: which hidden card the total earns.
export const BANDS = { sound: 'Sound', refined: 'Refined', exceptional: 'Exceptional' };
export function band(margin, uncancelledOne, unusedTwenty) {
  if (uncancelledOne || margin < 0) return null;
  if (unusedTwenty) return 'choose';
  if (margin >= 20) return 'exceptional';
  if (margin >= 10) return 'refined';
  return 'sound';
}

// One roll (familiar recipe, or new design two tiers below): single-stage DC; a kept 1 is catastrophe.
// Master's Steady Hand applies here too: reroll = the new die, replacing one die showing 1 when the kept die is a 1.
export function resolveSingle({ dice, mod, rarity, advantage = true, disadvantage = false, reroll = null }) {
  let ds = dice.map(n);
  let rerolled = false;
  if (reroll != null && reroll !== '' && validDie(n(reroll)) && keptDie(ds, { advantage, disadvantage }) === 1) {
    ds = ds.slice();
    ds[ds.indexOf(1)] = n(reroll);
    rerolled = true;
  }
  const kept = keptDie(ds, { advantage, disadvantage });
  if (!validDie(kept)) return { complete: false };
  const dc = STAGE_DC[rarityIndex(rarity)];
  const total = kept + (Number(mod) || 0);
  if (kept === 1) return { complete: true, kept, total, dc, rerolled, outcome: 'catastrophe', why: 'A kept natural 1.' };
  return { complete: true, kept, total, dc, rerolled, outcome: total >= dc ? 'success' : 'failed', why: total >= dc ? '' : `${dc - total} short of DC ${dc}.` };
}

// Master's Steady Hand: Masters and Grandmasters, once per project.
export const hasSteadyHand = (rank) => rankIndex(rank) >= 3;

// d6: what survives a non-catastrophic failed magical infusion (only when a binder was used).
export function survives(d6) {
  const v = Number(d6);
  if (v === 1 || v === 2) return { binder: false, component: false, text: 'Binder and magical component are lost.' };
  if (v === 3 || v === 4) return { binder: true, component: false, text: 'Binder remains, monster component is lost.' };
  if (v === 5 || v === 6) return { binder: false, component: true, text: 'Monster component remains, binder is lost.' };
  return null;
}

// ---------- Time at the Workbench ----------
const HOURS = { heavy: [[1, 6], [2, 8], [3, 10], [4, 10], [4, 12]], light: [[1, 4], [2, 6], [3, 8], [4, 8], [4, 10]] };
// Add one die of the same type for each distinct approved magical property.
export function infusionHours(rarity, group = 'heavy', extraProps = 0) {
  const [count, die] = HOURS[group === 'light' ? 'light' : 'heavy'][rarityIndex(rarity)];
  return `${count + Math.max(0, Number(extraProps) || 0)}d${die} hours`;
}

// ---------- Crafting XP ----------
// Current-rank rarity for XP: Initiate Common, Apprentice Uncommon, Journeyman Rare,
// Master Very Rare or Legendary, Grandmaster Legendary.
const XP_RANK = [[0], [1], [2], [3, 4], [4]];
export function xpAward({ rank, rarity, success, firstNewDesign, meaningful = true }) {
  const at = XP_RANK[rankIndex(rank)];
  const r = rarityIndex(rarity);
  const atRank = at.includes(r);
  const oneAbove = r === Math.max(...at) + 1;
  if (!atRank && !oneAbove) return { dice: null, text: 'No XP: below your current rank.' };
  if (success && firstNewDesign) return { dice: '2d20', text: 'First successful completion of a new design.' };
  if (success && atRank) return { dice: '1d20', text: 'Successful repetition at your current rarity.' };
  if (success) return { dice: null, text: 'No XP for this repeat.' };
  if (meaningful) return { dice: '1d10', text: 'A meaningful failed attempt.' };
  return { dice: null, text: 'No XP.' };
}

// ---------- Attunement (2024 rules) ----------
export const ATTUNE_LIMIT = 3;

// ---------- Equipment page (placeholder slots: the book defines none) ----------
export const SLOTS = ['Head', 'Neck', 'Shoulders', 'Torso', 'Arms and hands', 'Waist', 'Legs', 'Feet', 'Main hand', 'Off hand'];

// ---------- Armoury: what goes on show ----------
// Top three weapons on the rack; top armour on the mannequin, next two on pegs; top three accessories in the case.
export function armouryLayout(items) {
  const live = items.filter((i) => !i.gone);
  const of = (k) => live.filter((i) => (i.show || 'accessory') === k);
  const w = of('weapon');
  const a = of('armour');
  const c = of('accessory');
  return {
    rack: w.slice(0, 3),
    mannequin: a.slice(0, 1),
    pegs: a.slice(1, 3),
    shelves: c.slice(0, 3),
    rest: [...w.slice(3), ...a.slice(3), ...c.slice(3)],
  };
}

// ---------- GM Quick References: enhancement envelopes ----------
// Highest normal enhancement by rarity (Common .. Legendary). Guidance the app warns about; the GM decides.
// Weapons: attack and damage (Weapon rarity guide). Body armour and shields: magical AC (Protection rarity guide).
export const BONUS_CAP = {
  weapon: [0, 1, 2, 3, 3],
  armour: [0, 0, 1, 2, 3],
  shield: [0, 1, 2, 3, 3],
};
export function bonusCap(show, itemKey, rarity) {
  if (rarity === 'Mundane') return 0;
  const kind = itemKey === 'shield' ? 'shield' : show === 'weapon' ? 'weapon' : show === 'armour' ? 'armour' : null;
  return kind ? BONUS_CAP[kind][rarityIndex(rarity)] : null;
}
// Suggested saving throw DCs (Arbitration 2). Reference points, not a formula.
export const SAVE_DC = { Uncommon: '13', Rare: '15', 'Very Rare': '16–17', Legendary: '17–18' };

// ---------- Specialist organics (separate from standard blueprints) ----------
// A tutor's training: the GM sets which materials, which equipment and the highest rarity taught.
// It counts as suitable knowledge across that scope and lower rarities. Without it: the normal no-blueprint disadvantage.
// training: { kind: 'organic', materials: [category...], itemFamily: '' (any) or a family, maxRarity }
export function organicCovers(training, { itemFamily, categories, rarity }) {
  if (training?.kind !== 'organic') return false;
  if (rarityIndex(training.maxRarity) < rarityIndex(rarity)) return false;
  if (training.itemFamily && training.itemFamily !== itemFamily) return false;
  return (training.materials || []).some((m) => categories.includes(m));
}
