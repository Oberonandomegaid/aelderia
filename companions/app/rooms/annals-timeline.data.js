// The Timeline of Aelderia: general history anyone raised on the continent would know (3 Dec 2026).
// These entries show to everyone from the start. The one-shot pages of the History of Aelderia sit between them
// by year, and stay blurred until their code is scanned (rooms/annals-history.js).
//
// RULES (author's ruling, 3 Dec 2026):
// - Approved canon only. Anything marked OPTION, PROPOSAL or OPEN in the handovers stays out.
// - Nothing from the Secret History, ever. Lord Xanthos is only "Lord Xanthos" or "the House of Xanthos",
//   in public-fame wording only (Continental handover A4). No hint of how successive lords are connected.
// - Don't say how many gods there are. Undated one-shots stay undated until the author gives a year.
// - Years count from the High King uniting the regions (THK). The king is never named.
//
// sort: the year (THK) the entry sits at; before year 1 is below 1. Entries and pages with the same sort
// show general history first. book: a publication id (js/publications.js); the entry stays blank until the
// player has unlocked that book in Publications.
// Entries after 789 marked by century come from the "established crises" in the Continental History handover
// (section A3, confirmed) and its period anchors; their exact years wait for the author's full continental file.
// When that file arrives, add its approved entries here.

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
  { id: 'tollgate', sort: 175, when: 'c. 175 THK', title: 'The Tollgate Rebellion', text: 'Anger over the tolls on the King’s roads and bridges boils over into rebellion.' },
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
    id: 'great-archives-fall',
    sort: 297,
    when: 'c. 295–300 THK',
    title: 'The Great Archives are destroyed',
    text: 'The crown tries to take the ancient magical learning of the Great Archives, and the scholars resist. In the turmoil the Archives are destroyed. Who was to blame is still argued over.',
  },
  { id: 'marker-stones', sort: 450, when: 'c. 450 THK', title: 'The War of the Marker Stones', text: 'The clans go to war over the marker stones.' },
  { id: 'three-heirs', sort: 501, when: 'The 500s THK', title: 'The War of the Three Heirs', text: 'Three heirs fight for the crown, and the realm is torn apart.' },
  { id: 'famine', sort: 601, when: 'The 600s THK', title: 'Famine after the war', text: 'The farms and markets are ruined by war, and hunger follows.' },
  {
    id: 'silverwood-founded',
    sort: 789,
    when: '789 THK',
    title: 'Silverwood is founded',
    text: 'Five adventurers drive out the Cult of Shadows. Silver is found, and a village grows.',
  },
  {
    id: 'house-of-xanthos',
    sort: 850,
    when: 'The 800s THK onward',
    title: 'The House of Xanthos',
    text: 'Generations of celebrated Lords Xanthos win fame against dragons, undead lords and invaders. Ballads disagree on the details, but many communities owe them their lives.',
  },
  { id: 'plague-harbour', sort: 901, when: 'The 900s–1000s THK', title: 'Plague and the harbour disaster', text: 'A magical plague spreads, and disaster strikes the harbour. Both leave abandoned places behind them.' },
  { id: 'unnaming', sort: 1101, when: 'The 1100s THK', title: 'Persecution and the Unnaming', text: 'A time of religious persecution. Temples are abandoned, and the Unnaming begins.' },
  { id: 'crystal-rush', sort: 1201, when: 'The 1200s THK', title: 'The Crystal Rush', text: 'Prospectors flood out in search of crystals, digging into ruins older than the High Kings.' },
  { id: 'broken-oaths', sort: 1301, when: 'The 1300s–early 1400s THK', title: 'The War of the Broken Oaths', text: 'War breaks the kingdom apart, though the crown holds on to its heartland.' },
  { id: 'alara', sort: 1430, when: 'c. 1430s THK', title: 'Princess Alara', text: 'As the war ends, Princess Alara’s diplomacy helps bring the realm back together.' },
  { id: 'trade-returns', sort: 1440, when: '1440–1494 THK', title: 'Trade returns', text: 'Trade grows again. Old mountain passes and ruins open up, and adventurers follow.' },
  { id: 'mythril-boom', sort: 1494, when: '1494 THK', title: 'The mythril boom', text: 'Mythril is found and Silverwood booms, but food runs short.' },
];
