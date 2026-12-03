// TEST ONLY. An in-memory stand-in for js/cloud.js so the Annals room can be driven in a
// browser without a Supabase project. It copies the database rules the room relies on
// (players only get lore revealed to them; only a GM writes and reveals; reveals only go to
// players at the GM's table). The real rules live in supabase/schema.sql and are checked
// against Postgres in annals-rules.test.mjs. Data is kept in this browser's localStorage.
const KEY = 'ys-fake-cloud';
// History pages for the test: three marked test pages, or window.YS_FAKE_HISTORY if a test supplies its own.
const SMUDGE = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="12" height="18"><rect width="12" height="9" fill="#4a7ab0"/><rect y="9" width="12" height="9" fill="#7a5a3a"/></svg>');
const TEST_HISTORY = [
  { id: 'test-one', sort_key: 100, year_label: '100 THK', title: 'Test page one', place: 'Test place', body: ['Placeholder words for test page one.'], art: '', smudge: SMUDGE, code: 'TESTAAAA' },
  { id: 'test-two', sort_key: 200, year_label: '200 THK', title: 'Test page two', place: '', body: ['Placeholder words for test page two.'], art: '', smudge: SMUDGE, code: 'TESTBBBB' },
  { id: 'test-three', sort_key: 9999, year_label: 'Undated', title: 'Test page three', place: '', body: ['Placeholder words for test page three.'], art: '', smudge: SMUDGE, code: 'TESTCCCC' },
];
const HISTORY = () => globalThis.YS_FAKE_HISTORY || TEST_HISTORY;
const load = () => JSON.parse(localStorage.getItem(KEY) || 'null') || { users: {}, seats: [], lore: [], reveals: [], codes: {}, unlocks: [], me: null };
const save = (db) => localStorage.setItem(KEY, JSON.stringify(db));
const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const me = () => {
  const db = load();
  if (!db.me) throw new Error('Sign in first.');
  return [db, db.users[db.me]];
};
const atTable = (db, gm, player) => db.seats.some((s) => s.gm === gm && s.player === player);

// Test helpers (window.YSFake).
globalThis.YSFake = {
  addUser(name, role) {
    const db = load();
    const id = uid();
    db.users[id] = { id, display_name: name, role };
    save(db);
    return id;
  },
  signInAs(id) {
    const db = load();
    db.me = id;
    save(db);
  },
};

export const configured = () => true;
export const hasSavedSession = () => Boolean(load().me);
export async function currentUser() {
  const db = load();
  return db.me ? { id: db.me, email: 'test@example.test' } : null;
}
export async function myProfile() {
  const [, u] = me();
  return { ...u };
}
export async function profilesByIds(ids) {
  const db = load();
  return Object.fromEntries(ids.filter((i) => db.users[i]).map((i) => [i, { ...db.users[i] }]));
}

export async function makeCode(kind, creatureId = null) {
  const [db, u] = me();
  if (kind === 'table' && u.role !== 'gm') throw new Error('Set your role to GM in Account first.');
  if (kind === 'gm' && !(db.creatures || []).some((c) => c.id === creatureId && c.owner === u.id)) throw new Error('Only the creature\'s owner can make its GM code.');
  const code = Array.from({ length: 6 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
  const expires_at = new Date(Date.now() + 864e5).toISOString();
  db.codes[code] = { kind, owner: u.id, expires_at, creature_id: kind === 'gm' ? creatureId : null };
  save(db);
  return { code, expires_at };
}
export const linkUrl = (code) => `${location.href.split('#')[0]}#/link/${code}`;
export async function redeemCode(code) {
  const [db, u] = me();
  const c = db.codes[String(code).trim().toUpperCase()];
  if (!c || c.used) throw new Error('That code has expired or was already used. Ask for a new one.');
  if (c.owner === u.id) throw new Error('That is your own code.');
  if (c.kind === 'gm' && u.role !== 'gm') throw new Error('Set your role to GM in Account first.');
  c.used = true;
  if (c.kind === 'table' && !atTable(db, c.owner, u.id)) db.seats.push({ gm: c.owner, player: u.id });
  let cname;
  if (c.kind === 'gm') {
    const cr = db.creatures.find((x) => x.id === c.creature_id);
    cr.gm = u.id;
    cr.rev += 1;
    cname = cr.name;
  }
  save(db);
  return { kind: c.kind, owner_name: db.users[c.owner].display_name, creature_id: c.creature_id, creature_name: cname };
}

export async function tablePlayers() {
  const [db, u] = me();
  return db.seats.filter((s) => s.gm === u.id).map((s) => ({ ...db.users[s.player], seated: true }));
}
export async function myTables() {
  const [db, u] = me();
  return db.seats.filter((s) => s.player === u.id).map((s) => ({ ...db.users[s.gm] }));
}
export async function leaveTable(gm, player) {
  const [db, u] = me();
  if (![gm, player].includes(u.id)) throw new Error('Not your seat.');
  db.seats = db.seats.filter((s) => !(s.gm === gm && s.player === player));
  save(db);
}

export async function myLore() {
  const [db, u] = me();
  return db.lore
    .filter((e) => e.author === u.id && !e.archived)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((e) => ({ ...e, reveals: db.reveals.filter((r) => r.entry_id === e.id) }));
}
export async function revealedLore() {
  const [db, u] = me();
  return db.reveals
    .filter((r) => r.player === u.id && r.revealed)
    .sort((a, b) => b.revealed_at.localeCompare(a.revealed_at))
    .map((r) => {
      const e = db.lore.find((x) => x.id === r.entry_id);
      return { ...e, flipped: r.flipped, revealed_at: r.revealed_at, gm: db.users[e.author] };
    });
}
export async function saveLore({ id, kind, title, era, body }) {
  const [db, u] = me();
  if (u.role !== 'gm') throw new Error('new row violates row-level security policy');
  let e = id && db.lore.find((x) => x.id === id && x.author === u.id);
  if (!e) {
    e = { id: uid(), author: u.id, archived: false, created_at: now() };
    db.lore.push(e);
  }
  Object.assign(e, { kind, title, era, body, updated_at: now() });
  save(db);
  return { ...e };
}
export async function archiveLore(id) {
  const [db, u] = me();
  const e = db.lore.find((x) => x.id === id && x.author === u.id);
  if (e) e.archived = true;
  save(db);
}
export async function setLoreRevealed(entryId, player, revealed) {
  const [db, u] = me();
  const e = db.lore.find((x) => x.id === entryId && x.author === u.id);
  if (!e) throw new Error('new row violates row-level security policy');
  let r = db.reveals.find((x) => x.entry_id === entryId && x.player === player);
  if (revealed && !atTable(db, u.id, player)) throw new Error('new row violates row-level security policy');
  if (!r) db.reveals.push((r = { entry_id: entryId, player, flipped: false }));
  if (revealed && !r.revealed) r.revealed_at = now();
  r.revealed = revealed;
  if (!revealed) r.flipped = false;
  save(db);
}
export async function flipLore(entryId) {
  const [db, u] = me();
  const r = db.reveals.find((x) => x.entry_id === entryId && x.player === u.id && x.revealed);
  if (r) r.flipped = true;
  save(db);
}

export async function historyOutline() {
  const db = load();
  const mine = (db.unlocks || []).filter((u) => u.player === db.me);
  return [...HISTORY()]
    .sort((a, b) => a.sort_key - b.sort_key)
    .map((p) => {
      const u = mine.find((x) => x.page_id === p.id);
      return { id: p.id, sort_key: p.sort_key, year_label: p.year_label, smudge: p.smudge, unlocked: Boolean(u), scratched: Boolean(u?.scratched) };
    });
}
export async function historyPages(ids) {
  const db = load();
  const mine = new Set((db.unlocks || []).filter((u) => u.player === db.me).map((u) => u.page_id));
  return HISTORY()
    .filter((p) => ids.includes(p.id) && mine.has(p.id))
    .map(({ code, smudge, ...p }) => p);
}
export async function unlockHistory(code) {
  const [db, u] = me();
  const clean = String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const page = HISTORY().find((p) => p.code === clean);
  if (!page) throw new Error('That code doesn’t match a page in the Annals.');
  db.unlocks ||= [];
  if (!db.unlocks.some((x) => x.page_id === page.id && x.player === u.id)) db.unlocks.push({ page_id: page.id, player: u.id, scratched: false });
  save(db);
  return page.id;
}
export async function scratchHistory(id) {
  const [db, u] = me();
  const x = (db.unlocks || []).find((y) => y.page_id === id && y.player === u.id);
  if (x) x.scratched = true;
  save(db);
}

// ---------- Creatures (also Arcane Forge forgers) and GM notes ----------
// Rules copied from schema.sql: owner, GM and friends see a record; owner and GM edit it (rev check);
// GM notes are readable only by their author.
const canSee = (db, c, id) => c.owner === id || c.gm === id || (db.friends || []).some((f) => (f[0] === id && f[1] === c.owner) || (f[1] === id && f[0] === c.owner));
const pub = (c) => structuredClone(c);
export class StaleError extends Error {}
export async function myCreatures(room = 'genesis-egg') {
  const [db, u] = me();
  return (db.creatures || []).filter((c) => c.owner === u.id && c.room === room).map(pub);
}
export async function tableCreatures() {
  const [db, u] = me();
  return (db.creatures || []).filter((c) => c.gm === u.id && !c.archived).map(pub);
}
export async function friendCreatures(friendId) {
  const [db, u] = me();
  return (db.creatures || []).filter((c) => c.owner === friendId && !c.archived && canSee(db, c, u.id)).map(pub);
}
export async function getCreature(id) {
  const [db, u] = me();
  const c = (db.creatures || []).find((x) => x.id === id);
  return c && canSee(db, c, u.id) ? pub(c) : null;
}
export async function createCreature({ room = 'genesis-egg', name = '', data, archived = false }) {
  const [db, u] = me();
  db.creatures ||= [];
  const c = { id: uid(), owner: u.id, gm: null, room, name, data, archived, rev: 1, updated_at: now() };
  db.creatures.push(c);
  save(db);
  return pub(c);
}
export async function saveCreature(id, rev, fields) {
  const [db, u] = me();
  const c = (db.creatures || []).find((x) => x.id === id);
  if (!c || ![c.owner, c.gm].includes(u.id)) throw new Error('new row violates row-level security policy');
  if (c.rev !== rev) throw new StaleError('Changed somewhere else.');
  Object.assign(c, fields, { rev: c.rev + 1, updated_at: now() });
  save(db);
  return { rev: c.rev, updated_at: c.updated_at };
}
export async function unlinkGm(id) {
  const [db, u] = me();
  const c = db.creatures.find((x) => x.id === id && [x.owner, x.gm].includes(u.id));
  if (c) { c.gm = null; c.rev += 1; }
  save(db);
}
export async function getNotes(creatureId) {
  const [db, u] = me();
  return (db.notes || []).find((n) => n.creature_id === creatureId && n.author === u.id)?.hidden || null;
}
export async function saveNotes(creatureId, hidden) {
  const [db, u] = me();
  const c = (db.creatures || []).find((x) => x.id === creatureId);
  if (!c || ![c.owner, c.gm].includes(u.id)) throw new Error('new row violates row-level security policy');
  db.notes ||= [];
  const n = db.notes.find((x) => x.creature_id === creatureId && x.author === u.id);
  if (n) n.hidden = hidden;
  else db.notes.push({ creature_id: creatureId, author: u.id, hidden });
  save(db);
}
export async function friends() { return []; }
export async function updateProfile(fields) {
  const [db, u] = me();
  Object.assign(db.users[u.id], fields);
  save(db);
  return { ...db.users[u.id] };
}
// Test helper: everything stored, to prove what a player's browser never received.
globalThis.YSFake.dump = () => load();

// ---------- Library (copies schema.sql: unlock by code; your own library row only) ----------
const TEST_PUB_CODES = { PUBTROLL: 'troll-bridge', PUBSILVR: 'shadow-over-silverwood', PUBEGGS2: 'genesis-eggs' };
export async function unlockPublication(code) {
  const [db, u] = me();
  const id = (globalThis.YS_FAKE_PUB_CODES || TEST_PUB_CODES)[String(code).toUpperCase().replace(/[^A-Z0-9]/g, '')];
  if (!id) throw new Error('That code doesn’t match a book or adventure.');
  db.pubs ||= [];
  if (!db.pubs.some((x) => x.pub_id === id && x.player === u.id)) db.pubs.push({ pub_id: id, player: u.id });
  save(db);
  return id;
}
export async function myPublications() {
  const [db, u] = me();
  return (db.pubs || []).filter((x) => x.player === u.id).map((x) => x.pub_id);
}
export async function loadLibrary() {
  const [db, u] = me();
  return structuredClone((db.libraries || {})[u.id] || null);
}
export async function saveLibrary(data) {
  const [db, u] = me();
  db.libraries ||= {};
  db.libraries[u.id] = structuredClone(data);
  save(db);
}

// ---------- Hallowed Halls (copies schema.sql: outline for all; words only if open or lit by your code) ----------
// Marked test shrines, or window.YS_FAKE_SHRINES if a test supplies its own (e.g. the private shrines file for screenshots).
const TEST_SHRINES = [
  { id: 't-centre', sort_key: 1, kind: 'centre', label: '', x: 500, y: 500, open: true, name: 'Test Centre God', title: 'Test centre title', words: { sphere: 'Test sphere words.', teaching: 'Test teaching.', followers: 'Test followers.' }, art: '' },
  { id: 't-void', sort_key: 2, kind: 'void', label: '', x: 110, y: 110, open: true, name: 'Test Void God', title: 'Test void title', words: { sphere: 'Test void words.' }, art: '' },
  { id: 't-order', sort_key: 3, kind: 'force', label: 'Order', x: 500, y: 110, open: false, name: 'Test Ring God', title: 'Test ring title', words: { sphere: 'Test ring words.' }, art: '' },
  { id: 't-god', sort_key: 4, kind: 'god', label: '', x: 420, y: 300, open: false, name: 'Test Pedestal God', title: 'Test pedestal title', words: { sphere: 'Test pedestal words.', place: 'Test place words.' }, art: '' },
];
const SHRINES = () => globalThis.YS_FAKE_SHRINES || TEST_SHRINES;
const litByMe = (db) => new Set((db.shrineUnlocks || []).filter((u) => u.player === db.me).map((u) => u.shrine_id));
export async function shrineOutline() {
  const db = load();
  const lit = litByMe(db);
  return [...SHRINES()]
    .sort((a, b) => a.sort_key - b.sort_key)
    .map((s) => ({ id: s.id, sort_key: s.sort_key, kind: s.kind, label: s.label, x: s.x, y: s.y, lit: Boolean(s.open || lit.has(s.id)) }));
}
export async function shrines(ids) {
  const db = load();
  const lit = litByMe(db);
  return SHRINES()
    .filter((s) => ids.includes(s.id) && (s.open || lit.has(s.id)))
    .map(({ id, kind, label, name, title, words, art }) => ({ id, kind, label, name, title, words, art }));
}
export async function unlockShrine(code) {
  const [db, u] = me();
  const k = nameKey(code);
  const s = SHRINES().find((x) => nameKey(x.name) === k);
  if (s) {
    db.shrineUnlocks ||= [];
    if (!db.shrineUnlocks.some((x) => x.shrine_id === s.id && x.player === u.id)) db.shrineUnlocks.push({ shrine_id: s.id, player: u.id });
    save(db);
    return s.id;
  }
  // A GM's own god: only the GM, or players at that GM's table.
  const mine = (db.customShrines || []).filter((c) => c.name_key === k && !c.archived && (c.gm === u.id || atTable(db, c.gm, u.id)));
  if (!mine.length) throw new Error('No god of that name is known in the Halls.');
  db.customUnlocks ||= [];
  for (const c of mine) if (!db.customUnlocks.some((x) => x.shrine_id === c.id && x.player === u.id)) db.customUnlocks.push({ shrine_id: c.id, player: u.id });
  save(db);
  return mine[0].id;
}
const nameKey = (n) => String(n || '').replace(/[^A-Za-z]/g, '').toUpperCase();
export async function customShrines() {
  const [db, u] = me();
  const found = new Set((db.customUnlocks || []).filter((x) => x.player === u.id).map((x) => x.shrine_id));
  return (db.customShrines || []).filter((c) => c.gm === u.id || (!c.archived && found.has(c.id))).map(({ name_key, ...c }) => structuredClone(c));
}
export async function saveCustomShrine({ id, name, style, x, y, symbol, words }) {
  const [db, u] = me();
  const key = nameKey(name);
  if (key.length < 2) throw new Error('Give the god a name of at least two letters.');
  if (!id && u.role !== 'gm') throw new Error('Set your role to GM in Account first.');
  if (SHRINES().some((s) => nameKey(s.name) === key)) throw new Error('That name belongs to one of the gods of the Pantheon already. Choose another.');
  db.customShrines ||= [];
  if (db.customShrines.some((c) => c.gm === u.id && c.name_key === key && c.id !== id)) throw new Error('duplicate key value violates unique constraint "custom_shrines_gm_name"');
  let c = id ? db.customShrines.find((x) => x.id === id && x.gm === u.id) : null;
  if (id && !c) throw new Error('Not found.');
  if (!c) { c = { id: uid(), gm: u.id, archived: false, created_at: now() }; db.customShrines.push(c); }
  Object.assign(c, { name: String(name).trim(), name_key: key, style, x: Math.round(x), y: Math.round(y), symbol, words });
  save(db);
  const { name_key, ...out } = c;
  return structuredClone(out);
}
export async function archiveCustomShrine(id, archived = true) {
  const [db, u] = me();
  const c = (db.customShrines || []).find((x) => x.id === id && x.gm === u.id);
  if (c) c.archived = archived;
  save(db);
}
