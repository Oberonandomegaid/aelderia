// Genesis Eggs rules, taken from the 2024 edition of the book
// (companions/genesis-eggs/homebrewery-source.md). Pure data and maths only, no screen code.
// If the book changes, change it here. Page names refer to the book's headings.

export const STAGES = ['Hatchling', 'Juvenile', 'Adult', 'Ascended'];

// "The Aspect Families"
export const ASPECT_FAMILIES = {
  Elemental: ['Fire', 'Water', 'Earth', 'Air', 'Ice', 'Lightning', 'Storm'],
  'Planar/Spiritual': ['Celestial', 'Infernal', 'Fey', 'Shadow', 'Undead'],
  'Magical/Ethereal': ['Eldritch', 'Arcane', 'Dream', 'Chrono', 'Illusion', 'Psionic', 'Divination'],
  'Physical/Natural': ['Poison', 'Acid', 'Plant', 'Beast', 'Metal'],
  'Mythic/Bloodline': ['Draconic'],
};

// Shell glow colours. Look only, not a rule.
export const ASPECT_COLOURS = {
  Fire: '#e0782c', Water: '#2f7fb8', Earth: '#7a5a2e', Air: '#9fc7d8', Ice: '#8fd3e8', Lightning: '#8a7dff', Storm: '#5b6fa8',
  Celestial: '#f0c75a', Infernal: '#b5332a', Fey: '#6fbf73', Shadow: '#4b3f63', Undead: '#7f9a8a',
  Eldritch: '#5e2d7a', Arcane: '#4a7bd0', Dream: '#c79ad8', Chrono: '#c9a14a', Illusion: '#e48fc0', Psionic: '#b06ad8', Divination: '#6ab0c9',
  Poison: '#7fae3a', Acid: '#b8d13a', Plant: '#4f9a4a', Beast: '#9a6a3a', Metal: '#8f9aa6', Draconic: '#c0392b',
};
export const aspectColour = (a) => ASPECT_COLOURS[a] || '#c9a14a';

// "Genesis Egg: GM Notes on How to Infuse" + "Four Moments in the Egg's Story"
export const INFUSION_STEPS = [
  { n: 1, title: 'Initial Infusion', ask: 'What Aspect shapes the egg?' },
  { n: 2, title: 'Sustained Care', ask: 'How are you caring for it?' },
  { n: 3, title: 'Visualisation', ask: 'What creature do you imagine?' },
  { n: 4, title: 'Naming & Birth', ask: 'What do you name it?' },
];

// What can pay for an infusion. "No spell slots?" note: a used-up scroll counts as Magic.
// retired: no longer offered (owner's decision, 23 Dec 2026), kept so eggs already paid for that way still read properly.
export const INFUSION_SOURCES = {
  hitdie: { kind: 'health', label: 'Hit Die' },
  slot: { kind: 'magic', label: 'Spell slot (any level)' },
  charge: { kind: 'magic', label: 'Magic item charge', retired: true },
  scroll: { kind: 'magic', label: 'Spell scroll (used up)' },
};

// Bramblegut's tracker lists these care methods.
export const CARE_METHODS = ['Empathy', 'Dreams', 'Protective Urge', 'Whispered Communication', 'Sings to Egg', 'Damages Egg', 'Draws on Egg', 'Ignores', 'Other'];

// "Desired Form & Abilities" (Stage Three sheet)
export const MOVEMENT_TYPES = ['Walking', 'Flying', 'Burrowing', 'Climbing', 'Swimming', 'Teleporting/Phasing'];
export const ROLES = ['Physical Striker', 'Guardian', 'Balanced Support/Controller', 'Magical Striker', 'Noncombat/Utility'];

// "Hit Points — Fixed by Infusion": Hit Die by number of Health infusions.
const HIT_DIE = { 4: 12, 3: 10, 2: 8, 1: 6, 0: 4 };
export const countHealth = (infusions) => infusions.filter((i) => INFUSION_SOURCES[i.source]?.kind === 'health').length;
export const hitDieFor = (health) => HIT_DIE[health];
export const mixLabel = (health) => `${health} Health / ${4 - health} Magic`;

// Exhaustion (2024): −2 to every d20 roll and −5 ft speed per level; level 6 kills; long rest removes 1.
export const EXHAUSTION_MAX = 6;
export function exhaustionEffect(level) {
  if (level >= EXHAUSTION_MAX) return 'Level 6: your character dies.';
  if (level <= 0) return 'No exhaustion.';
  return `−${2 * level} to every d20 roll, −${5 * level} ft speed.`;
}

// Proficiency bonus by level (same as the bonded character's).
export const profBonus = (level) => 2 + Math.floor((Math.max(1, level) - 1) / 4);
export const mod = (score) => Math.floor((Number(score) - 10) / 2);
export const signed = (n) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

// "Step 1 — Starting Ability Scores"
export const ABILITIES = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'];
export const STARTING_ARRAY = [13, 12, 12, 10, 10, 8];
export const STARTING_CEILING = 14;
export const SCORE_CAP = 20;

// HP: maximum Hit Die + CON at level 1, then the fixed average (die/2 + 1) + CON each level after.
// conByLevel holds the CON modifier that applied when each level was gained, so later CON
// increases only affect new levels (never recalculated backwards).
export function hitPoints(die, conByLevel) {
  return conByLevel.reduce((hp, con, i) => hp + (i === 0 ? die : die / 2 + 1) + con, 0);
}

// "Egg Infusion and Magic, at a Glance": most it can know, by Health count and stage.
const NONE = { cantrips: 0, l1: 0, l2: 0, l3: 0, l3or4: 0 };
const M = (cantrips, l1 = 0, l2 = 0, l3 = 0, l3or4 = 0) => ({ cantrips, l1, l2, l3, l3or4 });
const MAGIC = {
  4: [NONE, NONE, NONE],
  3: [M(1), M(1), M(1)],
  2: [M(1), M(1, 1), M(2, 1, 1)],
  1: [M(1), M(2, 1, 1), M(3, 2, 1, 1)],
  0: [M(1), M(2, 1, 1), M(3, 2, 2, 0, 1)],
};
export function magicAllowance(health, stage) {
  const i = Math.min(STAGES.indexOf(stage), 2); // Ascended keeps the Adult allowance
  const m = { ...MAGIC[health][i], signature: stage === 'Ascended' ? 1 : 0 };
  return m;
}
export function magicText(m) {
  const parts = [];
  if (m.cantrips) parts.push(`${m.cantrips} cantrip${m.cantrips > 1 ? 's' : ''}`);
  if (m.l1) parts.push(`${m.l1 === 1 ? 'one' : 'two'} L1`);
  if (m.l2) parts.push(`${m.l2 === 1 ? 'one' : 'two'} L2`);
  if (m.l3) parts.push('one L3');
  if (m.l3or4) parts.push('one L3 or L4');
  let t = parts.length ? parts.join(' + ') : 'No magic';
  if (m.signature) t += ' + one level-5 signature ability (once per long rest)';
  return t;
}

// "Ability Score Improvements"
export const ASI_LEVELS = [4, 8, 12, 16, 19];
const ASI_CAP = { Hatchling: 1, Juvenile: 2, Adult: 3, Ascended: 3 };
export function asiStatus(level, stage) {
  const eligible = ASI_LEVELS.filter((l) => level >= l).length;
  const usable = Math.min(eligible, ASI_CAP[stage]);
  return { eligible, usable, banked: eligible - usable, cap: ASI_CAP[stage] };
}

// "Flight and Gliding by Growth Stage"
export const FLIGHT = {
  Hatchling: "Can't fly or hover. May glide while descending (each 5 ft dropped = up to 10 ft forward) if its body or GM-approved magic allows.",
  Juvenile: 'Up to 20 ft of flight on its turn; must end on solid footing. Can glide down. No rider.',
  Adult: 'Sustained flight if its body or earned Aspect traits justify it. Never a flying mount.',
  Ascended: 'May fly. A rider needs GM approval, the right body, size and carrying capacity.',
};

// "Custom Reaction Budgets" (suggested guidelines; a creature's own stat block wins)
export const REACTIONS = {
  Hatchling: '1 use per long rest',
  Juvenile: '2 uses per long rest',
  Adult: '2 per long rest for major protection, or 3 for modest protection',
  Ascended: 'No more than the Adult budget',
};

// "Tracking the Care Score"
export function careBand(score) {
  if (score >= 9) return { bond: 'Deep, enduring loyalty', does: 'Protects you; immune to the Charmed condition while the bond holds. Never mindless obedience.' };
  if (score >= 7) return { bond: 'Strong affection', does: 'Generally reliable, but may question unreasonable or dangerous commands.' };
  if (score >= 4) return { bond: 'Uncertain bond', does: 'May hesitate, misunderstand, refuse or withdraw.' };
  return { bond: 'Serious distrust', does: 'May flee or turn hostile.' };
}

// "Learning and Mastery" + "Command Cost — Player Action"
export const COMMAND_TYPES = {
  Simple: { target: 20, playerCost: 'Your action' },
  Advanced: { target: 35, playerCost: 'Your bonus action' },
  Complex: { target: 50, playerCost: 'Your action' },
};
export const MASTERY_NEEDED = 3;

// One training roll: d20 + ability modifier (+ proficiency if the GM agrees it fits).
// A natural 1 earns 0 points; a natural 20 adds 5 bonus points.
export function trainingPoints(natural, abilityMod, profAdded) {
  const d = Number(natural);
  if (d === 1) return 0;
  const total = d + Number(abilityMod || 0) + Number(profAdded || 0);
  return Math.max(0, total + (d === 20 ? 5 : 0));
}

// "Genesis Companions: Encounter Adjustment" quick rule
export const encounterWeight = (stage) => (stage === 'Hatchling' ? 'Counts as nothing when building fights.' : 'Counts as half a character when it actively fights.');

// ---------- Filled in for the GM (3 Dec 2026) ----------
// Only values the book (or the 2024 core rules it builds on) fixes are worked out here.
// Anything the book leaves to the GM stays a GM choice: these lists just save typing.

// 2024 skills and the ability each uses.
export const SKILLS = {
  Acrobatics: 'DEX', 'Animal Handling': 'WIS', Arcana: 'INT', Athletics: 'STR', Deception: 'CHA', History: 'INT',
  Insight: 'WIS', Intimidation: 'CHA', Investigation: 'INT', Medicine: 'WIS', Nature: 'INT', Perception: 'WIS',
  Performance: 'CHA', Persuasion: 'CHA', Religion: 'INT', 'Sleight of Hand': 'DEX', Stealth: 'DEX', Survival: 'WIS',
};
// "Step 2 — Give It a Clear Role": proficient in one saving throw and one or two skills.
export const MAX_SKILLS = 2;

// Size words on the book's blank companion sheet and example companions.
export const SIZES = ['Tiny', 'Small', 'Medium', 'Large'];
// "Choose one mechanical creature type at hatching" (the 2024 creature types).
export const CREATURE_TYPES = ['Aberration', 'Beast', 'Celestial', 'Construct', 'Dragon', 'Elemental', 'Fey', 'Fiend', 'Giant', 'Monstrosity', 'Ooze', 'Plant', 'Undead'];

// "AC, HP, Attack Bonus and DC": sample AC bands. A guide for the GM, not a rule the app applies.
export const AC_BANDS = { Hatchling: '12–14', Juvenile: '14–17', Adult: '15–19' };

// Natural attack. The GM picks the dice; the book gives examples, not a formula, so the app never chooses them.
export const DAMAGE_DICE = ['1d4', '1d6', '1d8', '1d10', '1d12', '2d4', '2d6', '2d8', '2d10', '2d12', '3d4', '3d6', '3d8', '3d10'];
export const DAMAGE_TYPES = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'];
export const ATTACK_EXAMPLES = 'Book examples: Bramblegut as a Hatchling, 1d8 + STR; as a Juvenile, 2d8 + STR. Adult guides: Guardian about 2d10 + 4, striker about 3d10 + 4, balanced about 2d8 + 3. Hatchlings start well below Adult.';

// "Attack and Magic Formula": attack bonus = proficiency + ability modifier. Damage adds the same modifier,
// as every example companion in the book does (e.g. Chitin Bash +4, 1d8 + 2 with STR 14 at PB +2).
export const attackBonus = (pb, abilityMod) => pb + abilityMod;
export function damageText(dice, abilityMod) {
  if (!dice) return '';
  if (!abilityMod) return dice;
  return `${dice} ${abilityMod > 0 ? '+' : '−'} ${Math.abs(abilityMod)}`;
}
export const skillBonus = (abilityMod, pb) => abilityMod + pb;
// Passive Perception = 10 + Wisdom (Perception) bonus.
export const passivePerception = (wisMod, pb, proficient) => 10 + wisMod + (proficient ? pb : 0);

// What a command makes the creature do. Training never creates an attack ("Learning and Mastery"):
// a command can only point at something it already has.
export const COMMAND_USES = {
  '': 'Not said yet',
  attack: 'Makes its natural attack',
  cantrip: 'Casts a cantrip it knows',
  other: 'Something else (not an attack)',
};
