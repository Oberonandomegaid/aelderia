// ============================================================
//  SAMPLE DATA ONLY (Phase A preview)
//  Nothing here is saved, synced or used for rules.
//  Every record carries `sample: true` and shows a "Sample" badge.
//  Real records arrive with accounts in Phase B.
// ============================================================

// Made-up values, to show the card. Worked examples stay in the book.
export const SAMPLE_CREATURE = {
  id: 'sample-creature-1',
  sample: true,
  kind: 'Creature',
  title: 'A sample creature',
  subtitle: 'Made up, to show how this page looks',
  artLabel: 'Sample creature art',
  art: 'samples/bramblegut.webp',
  fields: [
    { label: 'Aspect', value: 'Your choice' },
    { label: 'Infusions', value: '2 Health / 2 Magic' },
    { label: 'Hit Die', value: 'd8' },
    { label: 'Role', value: 'Agreed with your GM' },
    { label: 'Bonded to', value: 'Your character' },
    { label: 'Care Score', value: 'Shown here' },
  ],
  text: '“A sample companion, to show how this page looks.”',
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
    { label: 'Materials', value: 'Listed in your book' },
    { label: 'Four-stage target', value: '68' },
  ],
  text: 'A sample item. What each quality level does is written here once your GM approves it.',
};

export const SAMPLE_PREPARATION = {
  id: 'sample-prep-1',
  sample: true,
  kind: 'Preparation',
  title: 'A sample potion',
  subtitle: 'Made up, to show how this page looks',
  artLabel: 'Bottle art',
  fields: [
    { label: 'Kind', value: 'Drinkable potion' },
    { label: 'Pot', value: 'Two different herbs that don’t clash' },
    { label: 'Binder', value: 'Any that suits a drink' },
    { label: 'Brewing', value: 'DC 15, 24 hours, no Harmony roll' },
  ],
  text: 'Its effect is written here once your GM approves it.',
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
