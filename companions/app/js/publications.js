// One list of Oberon & Omega publications, shared by the Library (Publications) and Your Adventures,
// so a book or adventure is one record wherever it shows. A one-shot's id matches its History of Aelderia page,
// so the Annals can tell Your Adventures when its page has been filled in.
// The player's own marks (in my library, progress, notes) and their Personal Diary are kept on this device for now.

export const KINDS = {
  campaign: { label: 'Campaign', plural: 'Campaigns', adventure: true },
  'one-shot': { label: 'One-shot', plural: 'One-shots', adventure: true },
  companion: { label: 'Companion book', plural: 'Companion books', adventure: false },
};

export const PUBLICATIONS = [
  { id: 'shadow-over-silverwood', title: 'Shadow over Silverwood', kind: 'campaign' },
  { id: 'great-archives', title: 'The Destruction of the Great Archives', kind: 'one-shot' },
  { id: 'dead-shall-rise', title: 'The Dead Shall Rise', kind: 'one-shot' },
  { id: 'fortress-that-walked', title: 'The Fortress That Walked', kind: 'one-shot' },
  { id: 'last-breath-of-mercy', title: 'The Last Breath of Mercy', kind: 'one-shot' },
  { id: 'drowned-bell', title: 'The Drowned Bell', kind: 'one-shot' },
  { id: 'hollow-chain', title: 'The Hollow Chain', kind: 'one-shot' },
  { id: 'brewmasters-debt', title: 'Brewmaster’s Debt', kind: 'one-shot' },
  { id: 'sky-that-failed', title: 'The Sky That Failed', kind: 'one-shot' },
  { id: 'monolith-beneath-ice', title: 'The Monolith Beneath the Ice', kind: 'one-shot' },
  { id: 'library-childhood-dreams', title: 'The Library of Childhood Dreams', kind: 'one-shot' },
  { id: 'thirteenth-tide', title: 'The Thirteenth Tide', kind: 'one-shot' },
  { id: 'valtair-inheritance', title: 'The Valtair Inheritance', kind: 'one-shot' },
  { id: 'prison-without-doors', title: 'The Prison Without Doors', kind: 'one-shot' },
  { id: 'crimson-dawn', title: 'Crimson Dawn', kind: 'one-shot' },
  { id: 'hangover-in-hell', title: 'Hangover in Hell', kind: 'one-shot' },
  { id: 'isoldes-vigilance', title: 'Isolde’s Vigilance', kind: 'one-shot' },
  { id: 'lunar-wolf', title: 'Eclipse of the Lunar Wolf', kind: 'one-shot' },
  { id: 'singing-bone', title: 'The Singing Bone', kind: 'one-shot' },
  { id: 'this-and-that', title: 'This and That, That and This!', kind: 'one-shot' },
  { id: 'troll-bridge', title: 'The Troll at the King’s Bridge', kind: 'one-shot' },
  { id: 'genesis-eggs', title: 'Genesis Eggs', kind: 'companion', room: 'genesis-egg' },
  { id: 'arcane-forge', title: 'Arcane Forge', kind: 'companion', room: 'arcane-forge' },
  { id: 'apothecaria', title: 'Ampersand’s Apothecaria', kind: 'companion', room: 'apothecaria' },
];

export const STATUSES = { '': 'Not started', playing: 'Playing', completed: 'Completed' };

export const publication = (id) => PUBLICATIONS.find((p) => p.id === id) || null;
export const isAdventure = (p) => Boolean(p && KINDS[p.kind]?.adventure);

const KEY = 'ys-library-v1';
const blank = () => ({ marks: {}, diary: [], torn: [] });

export function readLibrary() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    return s && typeof s === 'object' ? { ...blank(), ...s } : blank();
  } catch {
    return blank();
  }
}
export function writeLibrary(lib) {
  try {
    localStorage.setItem(KEY, JSON.stringify(lib));
    return true;
  } catch {
    return false;
  }
}

// A mark: { mine: true, status: '' | 'playing' | 'completed', note: '' }.
export const markOf = (lib, id) => ({ mine: false, status: '', note: '', ...(lib.marks[id] || {}) });
export function setMark(lib, id, change) {
  lib.marks[id] = { ...markOf(lib, id), ...change };
  return lib.marks[id];
}
export const myPublications = (lib) => PUBLICATIONS.filter((p) => markOf(lib, p.id).mine);
export const myAdventures = (lib) => myPublications(lib).filter(isAdventure);

// History of Aelderia pages already filled in (signed in only). Returns a Set of one-shot ids; empty if unavailable.
export async function filledHistoryPages(cloud) {
  try {
    if (!cloud?.configured?.() || typeof cloud.historyOutline !== 'function') return new Set();
    const me = await cloud.currentUser();
    if (!me) return new Set();
    const outline = await cloud.historyOutline();
    return new Set(outline.filter((p) => p.unlocked).map((p) => p.id));
  } catch {
    return new Set();
  }
}
