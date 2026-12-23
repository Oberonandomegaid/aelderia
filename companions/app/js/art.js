// Artwork that already exists, placed into the app. Everything else keeps its marked placeholder.
// Pictures live in ../art/ and are made by tools/build-art.py from the one-shot folders, the god
// symbols and the pictures already used in the three companion books. To add a picture: put it in
// build-art.py, run it, then list it here.

const BASE = new URL('../art/', import.meta.url).href;
const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slug = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const artUrl = (path) => BASE + path;

// One <img>, lazy so a page only fetches what is on screen.
export function pic(path, alt, cls = '') {
  return `<img class="art-pic ${cls}" src="${esc(artUrl(path))}" alt="${esc(alt)}" loading="lazy" decoding="async">`;
}

// Contents page: one picture per chapter.
const CHAPTERS = new Set(['genesis-egg', 'arcane-forge', 'apothecaria', 'annals', 'hallowed-halls', 'adventures']);
export const chapterArt = (id) => (CHAPTERS.has(id) ? `chapters/${id}.webp` : '');

// The egg before any infusion: off-white grey, goose-egg shape. All the eggs are made by tools/build-eggs.py.
export const PLAIN_EGG = 'eggs/plain.webp';

// Genesis Egg: one painted egg per Aspect, the same egg in the same place as the plain one.
const EGGS = new Set(['Fire', 'Water', 'Earth', 'Air', 'Ice', 'Lightning', 'Storm', 'Celestial', 'Infernal', 'Fey', 'Shadow', 'Undead', 'Eldritch', 'Arcane', 'Dream', 'Chrono', 'Illusion', 'Psionic', 'Divination', 'Poison', 'Acid', 'Plant', 'Beast', 'Metal', 'Draconic']);
export const eggArt = (aspect) => (EGGS.has(aspect) ? `eggs/${slug(aspect)}.webp` : '');

// Apothecaria: the book's botanical plates (two per affinity). Other plants have none yet.
const PLANTS = new Set(['Pyrebark', 'Flameleaf', 'Snowmoss', 'Rimevine', 'Flashthorn', 'Thunderbloom', 'Wanevine', 'Gravepetal', 'Aurastem', 'Dawnsroot', 'Mistspores', 'Lucid Bulb', 'Stoneleaf', 'Marblepod', 'Lagoon Thorn', 'Mistleaf', 'Windreed Thorn', 'Skywhorl Petal', 'Nightfang Root', 'Weepblossom', 'Bloodberry', 'Hellsap', 'Umbral Bloom', 'Thoughtseed', 'Mystvine', 'Manaberry']);
export const plantArt = (name) => (PLANTS.has(name) ? `plants/${slug(name)}.webp` : '');

// Library: book covers. Shadow over Silverwood has no cover yet.
const COVERS = new Set(['great-archives', 'dead-shall-rise', 'fortress-that-walked', 'last-breath-of-mercy', 'drowned-bell', 'hollow-chain', 'brewmasters-debt', 'sky-that-failed', 'monolith-beneath-ice', 'library-childhood-dreams', 'thirteenth-tide', 'valtair-inheritance', 'prison-without-doors', 'crimson-dawn', 'hangover-in-hell', 'isoldes-vigilance', 'lunar-wolf', 'singing-bone', 'this-and-that', 'troll-bridge', 'genesis-eggs', 'arcane-forge', 'apothecaria']);
export const coverArt = (id) => (COVERS.has(id) ? `covers/${id}.webp` : '');

export const MISHAP = 'samples/mishap.webp';

// Backgrounds (4 Dec 2026), made by tools/build-backgrounds.py from the original ChatGPT pictures.
// Names: <app>-<view>-<setting>. A new (paid) setting = new pictures + one line in SCENES.
export const bgArt = (name) => artUrl(`backgrounds/${name}.webp`);

// Genesis Egg settings. y = where the egg rests / the creature stands, in the picture's own
// 1024 x 1536 pixels, measured from the artwork. dusk = tint a daytime picture to evening.
export const GE_SCENES = [
  { id: 'nature', label: 'Forest', egg: 820, creature: 1140, training: 870, dusk: true },
  { id: 'adventure', label: 'Mountain road', egg: 895, creature: 1160, training: 870 },
  { id: 'tavern', label: 'Tavern', egg: 840, creature: 1080, training: 900 },
  { id: 'study', label: 'Study', egg: 820, creature: 985, training: 1000 },
];
