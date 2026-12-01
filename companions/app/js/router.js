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
    id: 'annals',
    title: 'Annals of History',
    subtitle: 'Lore and secrets you uncover',
    book: 'Lore Library',
    load: () => import('../rooms/annals.js'),
  },
];

export function findRoom(id) {
  return ROOMS.find((r) => r.id === id) || null;
}

// '#/' or '' -> cover; '#/journal' -> contents; '#/room/<id>' -> a room.
export function parseRoute(hash) {
  const path = String(hash || '').replace(/^#/, '').replace(/\/+$/, '');
  if (path === '' || path === '/') return { view: 'cover' };
  if (path === '/journal') return { view: 'journal' };
  const m = path.match(/^\/room\/([a-z0-9-]+)$/);
  if (m) {
    return findRoom(m[1]) ? { view: 'room', roomId: m[1] } : { view: 'missing' };
  }
  return { view: 'missing' };
}

export function roomHref(id) {
  return `#/room/${id}`;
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
