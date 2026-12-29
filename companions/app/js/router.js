// Routes and the list of rooms.
// Each room's code is fetched only when that room is first opened (dynamic import),
// so opening the app loads just the journal shell.

export const ROOMS = [
  {
    id: 'genesis-egg',
    title: 'Genesis Egg',
    subtitle: 'Eggs, creatures and their habitats',
    book: 'Genesis Eggs',
    load: () => import('../rooms/genesis-egg.js'),
  },
  {
    id: 'arcane-forge',
    title: 'Arcane Forge',
    subtitle: 'Crafting, your armoury and equipment',
    book: 'Arcane Forge',
    load: () => import('../rooms/arcane-forge.js'),
  },
  {
    id: 'apothecaria',
    title: "Ampersand's Apothecaria",
    subtitle: 'Brewing, your satchel and a short diary',
    book: "Ampersand's Apothecaria",
    load: () => import('../rooms/apothecaria.js'),
  },
  {
    // Kept as 'annals' so scan codes and saved links still work. Renamed Library on 3 Dec 2026.
    id: 'annals',
    title: 'Library',
    subtitle: 'Annals of History, your diary and your books',
    book: 'Lore Library',
    load: () => import('../rooms/annals.js'),
  },
  {
    id: 'hallowed-halls',
    title: 'The Hallowed Halls',
    subtitle: 'The Pantheon’s prayer floor, where you discover the gods',
    book: 'Shadow over Silverwood',
    load: () => import('../rooms/hallowed-halls.js'),
  },
  {
    id: 'adventures',
    title: 'Your Adventures',
    subtitle: 'Your campaigns and one-shots, and how far you’ve come',
    book: 'Oberon & Omega adventures',
    load: () => import('../rooms/adventures.js'),
  },
];

export function findRoom(id) {
  return ROOMS.find((r) => r.id === id) || null;
}

// '#/' or '' -> cover; '#/journal' -> contents; '#/room/<id>' -> a room ('#/room/<id>/<creature>' opens one creature);
// '#/scan/<code>' -> fill in a history page; '#/account' -> account, friends and your table; '#/link/<code>' -> use a QR code;
// '#/market' -> the Market; '#/trade/<code>' -> join another player's trade; '#/creature/<id>' -> a friend's creature.
export function parseRoute(hash) {
  const path = String(hash || '').replace(/^#/, '').replace(/\/+$/, '');
  if (path === '' || path === '/') return { view: 'cover' };
  if (path === '/journal') return { view: 'journal' };
  if (path === '/account') return { view: 'account' };
  let m = path.match(/^\/room\/([a-z0-9-]+)(?:\/([0-9a-f-]{36}))?$/);
  if (m) {
    if (!findRoom(m[1])) return { view: 'missing' };
    return m[2] ? { view: 'room', roomId: m[1], param: m[2] } : { view: 'room', roomId: m[1] };
  }
  // A history page code from the end of an adventure book: opens the Annals and fills in that page.
  m = path.match(/^\/scan\/([A-Za-z0-9-]{6,14})$/);
  if (m) return { view: 'room', roomId: 'annals', param: `scan:${m[1].toUpperCase()}` };
  // A book's code (printed as a QR with each publication): opens the Library's Publications and unlocks it.
  m = path.match(/^\/book\/([A-Za-z0-9-]{6,14})$/);
  if (m) return { view: 'room', roomId: 'annals', param: `book:${m[1].toUpperCase().replace(/-/g, '')}` };
  // A god's name (the name is the code): opens the Hallowed Halls and discovers that god.
  m = path.match(/^\/shrine\/([A-Za-z0-9%' -]{2,90})$/);
  if (m) {
    let name = m[1];
    try { name = decodeURIComponent(name); } catch { return { view: 'missing' }; }
    const key = name.replace(/[^A-Za-z]/g, '').toUpperCase();
    return key.length >= 2 ? { view: 'room', roomId: 'hallowed-halls', param: `shrine:${key}` } : { view: 'missing' };
  }
  // The Market (in the Arcane Forge), and a trade code shown as a QR by another player.
  if (path === '/market') return { view: 'room', roomId: 'arcane-forge', param: 'market' };
  m = path.match(/^\/trade\/([A-Za-z0-9]{4,12})$/);
  if (m) return { view: 'room', roomId: 'arcane-forge', param: `trade:${m[1].toUpperCase()}` };
  // A code shown as a QR: links a creature to a GM, or adds a friend.
  m = path.match(/^\/link\/([A-Za-z0-9]{4,12})$/);
  if (m) return { view: 'link', code: m[1].toUpperCase() };
  // A friend's creature, read only.
  m = path.match(/^\/creature\/([0-9a-f-]{36})$/);
  if (m) return { view: 'creature', id: m[1] };
  return { view: 'missing' };
}

export function roomHref(id, param) {
  return param ? `#/room/${id}/${param}` : `#/room/${id}`;
}

// Loads a room once and reuses it afterwards.
const loaded = new Map();
export function loadRoom(id) {
  const room = findRoom(id);
  if (!room) return Promise.reject(new Error(`Unknown room: ${id}`));
  if (!loaded.has(id)) {
    const p = room.load().catch((err) => {
      loaded.delete(id); // allow a retry after a network blip
      throw err;
    });
    loaded.set(id, p);
  }
  return loaded.get(id);
}
