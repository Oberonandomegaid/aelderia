// The Timeline of Aelderia: general history anyone raised on the continent would know (3 Dec 2026).
// These entries show to everyone from the start. The one-shot pages of the History of Aelderia sit between them
// by year, and stay blurred until their code is scanned (rooms/annals-history.js).
//
// RULES (Darren, 3 Dec 2026):
// - Approved canon only. Anything marked OPTION, PROPOSAL or OPEN in the handovers stays out.
// - Nothing from the Secret History, ever. Lord Xanthos is only "Lord Xanthos" or "the House of Xanthos",
//   and for now he isn't on the timeline at all.
// - Don't say how many gods there are. Undated one-shots stay undated until Darren gives a year.
// - Years count from the High King uniting the regions (THK). The king is never named.
//
// sort: the year (THK) the entry sits at; before year 1 is below 1. Entries and pages with the same sort
// show general history first. book: a publication id (js/publications.js); the entry stays blank until the
// player has unlocked that book in Publications.
// When Darren's full continental timeline arrives, add its approved entries here.

export const MONTHS = ['Aethelwain', 'Vaelor', 'Sylphren', 'Ignisaur', 'Meridius', 'Zunith', 'Verdantis', 'Borealis', 'Kaelum', 'Umbral', 'Obsidian', 'Zenithar'];

export const ERAS = [
  { id: 'before', title: 'Before the High Kings', from: -Infinity },
  { id: 'kings', title: 'The Age of the High Kings', from: 1 },
  { id: 'undated', title: 'Somewhere in time', from: 9999, note: 'Pages whose year nobody can agree on.' },
];

export const EVENTS = [
  {
    id: 'fallen-sky',
    sort: -1,
    when: 'The old age',
    title: 'The Fallen Sky',
    text: 'Dragon riders guard the land, and airships cross it on the ley lines. An army from another continent calls down a meteor on one of the great bastions. The ley lines break, the land shifts, and airships, ships and dragons fall from the sky.',
  },
  { id: 'united', sort: 1, when: '1 THK', title: 'The regions are united', text: 'The High King ends the wars and unites the regions.' },
  {
    id: 'rolling-hills',
    sort: 2,
    when: 'The unification years',
    title: 'The Rolling Hills',
    text: 'The High King’s magic turns the western mountains into the restless Rolling Hills.',
  },
  {
    id: 'othrelis-journals',
    sort: 234,
    when: '234–235 THK',
    book: 'genesis-eggs',
    title: 'The private journals of Magister Othrelis Var',
    text: 'Two years of notes on six remarkable eggs, kept by a magister of the College of Living Thaumaturgy.',
    link: { href: '#/room/genesis-egg', label: 'Open the Genesis Egg' },
    locked: 'A blank book. It fills in when you add the Genesis Eggs book in Publications.',
  },
  {
    id: 'silverwood-founded',
    sort: 789,
    when: '789 THK',
    title: 'Silverwood is founded',
    text: 'Five adventurers drive out the Cult of Shadows. Silver is found, and a village grows.',
  },
  { id: 'mythril-boom', sort: 1494, when: '1494 THK', title: 'The mythril boom', text: 'Mythril is found and Silverwood booms, but food runs short.' },
];
