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
  artLabel: 'Creature art',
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
  artLabel: 'Item art',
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
  title: 'Sample brew',
  subtitle: "Placeholder until the Apothecaria rules are wired in",
  artLabel: 'Bottle art',
  fields: [
    { label: 'Form', value: 'To be set from the book' },
    { label: 'Save DC', value: 'To be set from the book' },
  ],
  text: 'Harvesting, Harmony and brewing follow the Apothecaria book in a later phase.',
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
