// One list of Oberon & Omega publications, shared by the Library (Publications) and Your Adventures,
// so a book or adventure is one record wherever it shows. A one-shot's id matches its History of Aelderia page,
// so the Annals can tell Your Adventures when its page has been filled in.
// A publication is added to someone's library by its code (like the Annals codes). Their diary and adventure
// progress are saved to their account when signed in.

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

// A mark: { status: '' | 'playing' | 'completed', note: '' }. Owning a publication is not a mark: it comes from its code.
export const markOf = (lib, id) => ({ status: '', note: '', ...(lib.marks[id] || {}) });
export function setMark(lib, id, change) {
  lib.marks[id] = { ...markOf(lib, id), ...change };
  return lib.marks[id];
}
export const myPublications = (owned) => PUBLICATIONS.filter((p) => owned.has(p.id));
export const myAdventures = (owned) => myPublications(owned).filter(isAdventure);
export const cleanCode = (code) => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// Opens the player's library. Signed in: the diary and progress live in the account and follow them to any
// device, and publications they've unlocked with a code are theirs. Signed out: diary and progress stay on this
// device and nothing can be unlocked. The first time someone signs in, anything already on this device moves up.
export async function openLibrary(cloud) {
  let user = null;
  try {
    if (cloud?.configured?.() && typeof cloud.loadLibrary === 'function') user = await cloud.currentUser();
  } catch {
    user = null;
  }
  const L = { user, online: Boolean(user), lib: readLibrary(), owned: new Set(), filled: new Set(), error: '' };
  if (L.online) {
    try {
      const [saved, owned] = await Promise.all([cloud.loadLibrary(), cloud.myPublications()]);
      L.owned = new Set(owned);
      const here = readLibrary();
      if (saved) L.lib = { ...blank(), ...saved };
      else {
        // Nothing in the account yet: bring up what this device holds (if it isn't someone else's already).
        L.lib = here.movedTo && here.movedTo !== user.id ? blank() : { ...here, movedTo: undefined };
        await cloud.saveLibrary(L.lib);
        if (!here.movedTo) writeLibrary({ ...here, movedTo: user.id });
      }
    } catch (e) {
      L.error = `Couldn’t reach your account (${e.message}).`;
      L.online = false;
      L.lib = readLibrary();
    }
    L.filled = await filledHistoryPages(cloud);
  }
  L.save = async () => {
    if (!L.online) {
      if (!writeLibrary(L.lib)) throw new Error('This browser wouldn’t save. Private browsing can stop saving.');
      return;
    }
    await cloud.saveLibrary(L.lib);
  };
  L.unlock = async (code) => {
    if (!L.online) throw new Error('Sign in first, then type the code.');
    const id = await cloud.unlockPublication(cleanCode(code));
    L.owned.add(id);
    return id;
  };
  return L;
}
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
