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
  kind: 'Item',
  title: 'Sample item',
  subtitle: 'Placeholder until the Arcane Forge rules are wired in',
  artLabel: 'Item art',
  fields: [
    { label: 'Type', value: 'To be set from the book' },
    { label: 'Rarity', value: 'To be set from the book' },
  ],
  text: 'Crafting steps and GM choices come straight from the Arcane Forge book in a later phase.',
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
