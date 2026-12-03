// Ampersand's Apothecaria brewing rules, from companions/apothecaria/homebrewery-source.md (2024 wording):
// "Brewing Rules", "Binders & Catalysts", "Complex Brewing and Harmony" and "Strength, Saves, Stacking and Time".
// Pure functions only: the room shows the numbers, the GM makes the judgement calls the book leaves to them.
import { PLANTS, BINDERS } from './apothecaria.data.js';

export const RARITIES = ['Common', 'Uncommon', 'Rare', 'Ultra Rare', 'Legendary'];
export const AFFINITIES = ['Fire', 'Cold', 'Lightning', 'Necrotic', 'Radiant', 'Psychic', 'Earth', 'Water', 'Air', 'Poison', 'Infernal', 'Eldritch', 'Arcane'];
export const KINDS = {
  drink: { label: 'Drinkable potion', short: 'Drinkable', uses: 1, how: 'Drinking it, or giving it to another creature, takes an action.' },
  throw: { label: 'Throwable flask', short: 'Throwable', uses: 1, how: 'Throwing it takes an action, range 20/60 feet. An area flask hits a point (no attack roll) and affects every creature in its radius, allies and thrower included.' },
  ointment: { label: 'Ointment', short: 'Ointment', uses: 3, how: '3 applications. Each lasts the binder’s duration and covers every eligible attack in that time. One application treats one weapon. One active coating per item.' },
};

export const plant = (name) => PLANTS.find((p) => p.name === name) || null;
export const binder = (name) => BINDERS.find((b) => b.name === name) || null;
export const rarityIndex = (r) => Math.max(0, RARITIES.indexOf(r));

// "Opposed affinities" box. Poison has no default opposite.
export const OPPOSED = [
  ['Fire', 'Cold'], ['Fire', 'Water'], ['Water', 'Earth'], ['Earth', 'Air'], ['Earth', 'Lightning'],
  ['Radiant', 'Necrotic'], ['Radiant', 'Infernal'], ['Psychic', 'Eldritch'], ['Psychic', 'Infernal'], ['Arcane', 'Eldritch'],
];
export const opposed = (a, b) => OPPOSED.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

// The pot: a list of herb names, one per handful (1 to 3). Repeats are the same herb again.
export function formula(pot) {
  const hands = pot.filter(Boolean);
  const distinct = [...new Set(hands)];
  const repeats = hands.length - distinct.length;
  // Base DC 10, +2 for each repeat of a herb beyond its first handful, +5 for each new distinct herb after the first.
  const dc = hands.length ? 10 + 2 * repeats + 5 * (distinct.length - 1) : null;
  const hours = { 1: 16, 2: 24, 3: 32 }[hands.length] || null;
  return { hands, distinct, repeats, dc, hours };
}

// Which distinct herbs must roll Harmony: only those in a genuinely opposed pair with another distinct herb.
// A binder never triggers a Harmony Test. Two handfuls of one herb count as one herb.
export function clashes(pot) {
  const ds = formula(pot).distinct.map(plant).filter(Boolean);
  const pairs = [];
  for (let i = 0; i < ds.length; i++) for (let j = i + 1; j < ds.length; j++) if (opposed(ds[i].affinity, ds[j].affinity)) pairs.push([ds[i].name, ds[j].name]);
  const names = [...new Set(pairs.flat())];
  return { pairs, names };
}

// A binder is aligned when it leans to the affinity of a herb in the pot. Only then may it shift one Harmony die by 1d4.
export function binderAligned(binderName, pot) {
  const b = binder(binderName);
  if (!b || !b.affinity?.length) return false;
  return formula(pot).distinct.some((n) => b.affinity.includes(plant(n)?.affinity));
}

export const harmonyBand = (v) => (v <= 5 ? 'lost' : v <= 14 ? 'harmonised' : 'dominant');
export const HARMONY = {
  lost: { title: 'Lost', text: 'Its magic fails, but it stays in the brew and still counts towards the DC.' },
  harmonised: { title: 'Harmonised', text: 'It adds its magical property.' },
  dominant: { title: 'Dominant', text: 'It strongly shapes the outcome, without necessarily erasing everything else.' },
};

// Harmony results. rolls: { herb: d20 }, shifts: { herb: +/- n } from Alchemist's Supplies proficiency
// (total size no more than the bonus), d4: { herb, value } from an aligned binder (value can be negative).
export function harmony(pot, { rolls = {}, shifts = {}, d4 = null, prof = 0, binderName = '' } = {}) {
  const { names } = clashes(pot);
  const used = names.reduce((a, n) => a + Math.abs(Number(shifts[n]) || 0), 0);
  const profOK = used <= Math.max(0, Number(prof) || 0);
  const d4OK = !d4 || !d4.herb || (binderAligned(binderName, pot) && Math.abs(Number(d4.value) || 0) <= 4);
  const rows = names.map((n) => {
    const die = Number(rolls[n]);
    const ok = Number.isInteger(die) && die >= 1 && die <= 20;
    const adj = ok ? die + (Number(shifts[n]) || 0) + (d4OK && d4?.herb === n ? Number(d4.value) || 0 : 0) : null;
    return { herb: n, die: ok ? die : null, adjusted: adj, band: ok ? harmonyBand(adj) : null };
  });
  const complete = rows.every((r) => r.band);
  const dominant = rows.filter((r) => r.band === 'dominant').sort((a, b) => b.adjusted - a.adjusted);
  const tie = dominant.length > 1 && dominant[0].adjusted === dominant[1].adjusted;
  const lead = dominant.length ? (tie ? null : dominant[0].herb) : null;
  // All conflicting herbs ending on 6-14: the GM may grant advantage on the brewing check.
  const reward = complete && rows.length > 0 && rows.every((r) => r.band === 'harmonised');
  // Every herb in the brew lost: a useless mixture unless the GM chooses a stranger result.
  const allLost = complete && rows.length > 0 && rows.every((r) => r.band === 'lost') && formula(pot).distinct.length === rows.length;
  return { needed: names.length > 0, rows, complete, used, profOK, d4OK, lead, tie, reward, allLost };
}

// Defaults the book gives when a herb doesn't print its own. Set by the rarest herb in the brew.
export function rarest(pot) {
  const ps = formula(pot).distinct.map(plant).filter(Boolean);
  return ps.length ? RARITIES[Math.max(...ps.map((p) => rarityIndex(p.rarity)))] : null;
}
export const SAVE_DC = { Common: 12, Uncommon: 12, Rare: 14, 'Ultra Rare': 16, Legendary: 16 };
export const DAMAGE = { Common: '1d6', Uncommon: '2d6', Rare: '4d6', 'Ultra Rare': '6d6', Legendary: '8d6' };
export const SAVE_ABILITY = {
  Fire: 'Dexterity', Lightning: 'Dexterity', Earth: 'Dexterity', Air: 'Dexterity',
  Cold: 'Constitution', Poison: 'Constitution', Necrotic: 'Constitution', Infernal: 'Constitution', Radiant: 'Constitution',
  Psychic: 'Wisdom', Eldritch: 'Wisdom',
  Water: 'Strength if it pushes or knocks down, otherwise GM picks', Arcane: 'GM picks the ability that fits',
};
export const DURATIONS = 'Immediate for damage or healing, 1 minute for battle effects, 10 minutes for defence or exploration, 1 hour for modest utility. Printed herb or binder durations come first.';

export function defaults(pot, binderName) {
  const r = rarest(pot);
  const b = binder(binderName);
  const affs = [...new Set(formula(pot).distinct.map((n) => plant(n)?.affinity).filter(Boolean))];
  return {
    rarest: r,
    saveDC: r ? SAVE_DC[r] : null,
    damage: r ? DAMAGE[r] : null,
    saves: affs.map((a) => `${a}: ${SAVE_ABILITY[a]}`),
    radius: b?.kind === 'throw' ? b.radius : '',
    duration: b?.kind === 'ointment' ? b.duration : '',
  };
}

// The brewing check. Intelligence (or Wisdom with Medicine) plus proficiency once. Natural 1 has no special effect.
// With advantage (GM's Harmony reward or a well-equipped lab) roll two d20 and keep the higher.
export function brewCheck({ d1, d2, mod, advantage = false, dc }) {
  const a = Number(d1);
  const b = Number(d2);
  const okA = Number.isInteger(a) && a >= 1 && a <= 20;
  const okB = Number.isInteger(b) && b >= 1 && b <= 20;
  if (!okA || (advantage && !okB) || dc == null) return { complete: false };
  const kept = advantage ? Math.max(a, b) : a;
  const total = kept + (Number(mod) || 0);
  const margin = total - dc;
  let band = 'success';
  if (margin < 0) band = margin >= -5 ? 'flawed' : margin >= -10 ? 'useless' : 'mishap';
  return { complete: true, kept, total, margin, band, nat20: kept === 20 };
}
export const BANDS = {
  success: { title: 'Success', text: 'It works as the potion you and your GM agreed.' },
  flawed: { title: 'Flawed but functional', text: 'Missed by 1 to 5: a weaker duration, less potency or a minor side effect. It must still do something meaningful. Your GM says how.' },
  useless: { title: 'Useless mixture', text: 'Missed by 6 to 10: a mostly harmless, strange result from the Useless Potion table.' },
  mishap: { title: 'Magical mishap', text: 'Missed by 11 or more: a dramatic reaction straight away, from the Magical Mishap table.' },
};

// Brewing stations: the Pop-Up Potion Producer brews 1 at tier 1, 2 at tier 2, 3 at tier 3. A town alchemy lab brews up to 3.
export function slots(station) {
  if (!station || station.kind === 'none') return 0;
  if (station.kind === 'lab') return 3;
  return Math.min(3, Math.max(1, Number(station.tier) || 1));
}

// Which kind of brew a herb's printed text is written for (3 Dec 2026 fix). The book often prints an effect for one
// delivery ("In a thrown potion, ignites… 2d6 fire"). Copying that into an ointment or a drink gave cards with damage
// that didn't belong. This only reads the words the book uses; it never decides what a herb does.
const SAYS = {
  throw: /\b(thrown|throwable|throwing|when thrown|on throw|traps?)\b/i,
  drink: /\b(drunk|drink|drinker|drinkable|ingested|consumed|draughts?|elixirs?)\b/i,
  ointment: /\b(ointments?|salves?|coat(?:ed|s|ing)?|weapons?|armour|applied)\b/i,
};
export function writtenFor(effect) {
  const kinds = Object.keys(SAYS).filter((k) => SAYS[k].test(effect || ''));
  return kinds; // [] means the book doesn't say: it fits any brew
}
// True when the printed effect names other kinds of brew but not this one.
export const meantForOther = (effect, kind) => {
  const k = writtenFor(effect);
  return k.length > 0 && !k.includes(kind);
};
export const kindWords = (kinds) => kinds.map((k) => ({ throw: 'a thrown potion', drink: 'a drinkable potion', ointment: 'an ointment' })[k]).join(' or ');
