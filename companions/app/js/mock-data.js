// ============================================================
//  SAMPLE DATA ONLY (Phase A preview)
//  Nothing here is saved, synced or used for rules.
//  Every record carries `sample: true` and shows a "Sample" badge.
//  Real records arrive with accounts in Phase B.
// ============================================================

// Taken from the Genesis Eggs book's worked example (Bramblegut, the Chitin Guardian).
export const SAMPLE_CREATURE = {
  id: 'sample-creature-1',
  sample: true,
  kind: 'Creature',
  title: 'Bramblegut',
  subtitle: 'The Chitin Guardian · from the Genesis Eggs book',
  artLabel: 'Bramblegut, from the Genesis Eggs book',
  art: 'samples/bramblegut.webp',
  fields: [
    { label: 'Aspect', value: 'Acid' },
    { label: 'Infusions', value: '3 Health / 1 Magic' },
    { label: 'Hit Die', value: 'd10' },
    { label: 'Role', value: 'Guardian' },
    { label: 'Bonded to', value: 'Thalor Greenbark' },
    { label: 'Care Score', value: '9' },
  ],
  text: '“Thalor’s loyal protector, born from a love of defence and acid magic.”',
  gmOnly: {
    label: 'GM notes',
    text: 'Sample of a hidden GM note. Players never see this box.',
  },
};

export const SAMPLE_ITEM = {
  id: 'sample-item-1',
  sample: true,
  kind: 'Item · Rare axe',
  title: 'The Giantbreaker’s Wrath',
  subtitle: 'Example from the Arcane Forge book',
  artLabel: 'The Giantbreaker’s Wrath, from the Arcane Forge book',
  art: 'samples/giantbreakers-wrath.webp',
  fields: [
    { label: 'Rarity', value: 'Rare' },
    { label: 'Materials', value: 'A well-made axe, Giant bone, a thunder-bearing creature part, a Rare binder' },
    { label: 'Four-stage target', value: '68' },
  ],
  text: 'Sound: +1 to attack and damage against all creatures, another +1 against Giants. Refined: Sound, plus 2d6 thunder damage on every hit against a Giant. Exceptional: Refined, plus once per long rest after hitting a Giant, a Strength (Athletics) contest with advantage to knock it prone.',
};

export const SAMPLE_PREPARATION = {
  id: 'sample-prep-1',
  sample: true,
  kind: 'Preparation',
  title: 'Serene Mind Draught',
  subtitle: 'A worked recipe from the Apothecaria book',
  artLabel: 'Bottle art',
  fields: [
    { label: 'Kind', value: 'Drinkable potion' },
    { label: 'Pot', value: '1 Mindleaf (Psychic), 1 Snowmoss (Cold)' },
    { label: 'Binder', value: 'Spring Water' },
    { label: 'Brewing', value: 'DC 15, 24 hours, no Harmony roll' },
  ],
  text: 'A soothing draught that could support resistance to fear or charm and offer modest healing, if the GM judges both effects appropriate.',
};

export const SAMPLE_DISCOVERY = {
  id: 'sample-lore-1',
  sample: true,
  kind: 'Discovery',
  title: 'A sealed entry',
  subtitle: 'Sample of a secret your GM can reveal',
  artLabel: 'Lore art',
  fields: [{ label: 'Revealed by', value: 'Your GM' }],
  text: 'This is where a revealed piece of lore will be written. Your GM decides what to show and when.',
};
