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
  addUser(name, role, email = null, password = null) {
    const db = load();
    const id = uid();
    db.users[id] = { id, display_name: name, role };
    if (email) { db.logins ||= {}; db.logins[email.toLowerCase()] = { id, password }; }
    save(db);
    return id;
  },
  seed(owner, room, name, data, gm = null) {
    const db = load();
    db.creatures ||= [];
    const c = { id: uid(), owner, gm, room, name, data, archived: false, rev: 1, updated_at: now() };
    db.creatures.push(c);
    save(db);
    return c.id;
  },
  befriend(a, b) {
    const db = load();
    db.friends ||= [];
    db.friends.push([a, b]);
    save(db);
  },
  seat(gm, player) {
    const db = load();
    db.seats.push({ gm, player });
    save(db);
  },
  here(id) {
    const db = load();
    (db.here ||= {})[id] = Date.now();
    save(db);
  },
  signInAs(id) {
    const db = load();
    db.me = id;
    save(db);
  },
};

export const configured = () => true;
export async function signIn(email, password) {
  const db = load();
  const l = (db.logins || {})[String(email).toLowerCase()];
  if (!l || l.password !== password) throw new Error('That email and password don’t match an account.');
  db.me = l.id;
  save(db);
  return { id: l.id };
}
export const hasSavedSession = () => Boolean(load().me);
export async function currentUser() {
  const db = load();
  return db.me ? { id: db.me, email: 'test@example.test' } : null;
}
// Obi the guide's seen list, kept on the signed-in user (the real one uses the account's user metadata).
export async function loadGuide() {
  const [, u] = me();
  return u.guide || null;
}
export async function saveGuide(guide) {
  const [db] = me();
  db.users[db.me].guide = { on: guide.on !== false, seen: guide.seen || {} };
  save(db);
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
  if (c.kind === 'friend') (db.friends ||= []).push([c.owner, u.id]);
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
export async function friends() {
  const [db, u] = me();
  return (db.friends || []).filter((f) => f.includes(u.id)).map((f) => ({ ...db.users[f[0] === u.id ? f[1] : f[0]] }));
}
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
export async function customShrineFinders() {
  const [db, u] = me();
  const mine = new Set((db.customShrines || []).filter((c) => c.gm === u.id).map((c) => c.id));
  const out = {};
  for (const r of db.customUnlocks || []) if (mine.has(r.shrine_id) || r.player === u.id) (out[r.shrine_id] ||= []).push(r.player);
  return out;
}
export async function revealCustomShrine(shrineId, playerId, on) {
  const [db, u] = me();
  if (!(db.customShrines || []).some((c) => c.id === shrineId && c.gm === u.id)) throw new Error('Only the GM who made this god can reveal it.');
  db.customUnlocks ||= [];
  if (on) {
    if (!atTable(db, u.id, playerId)) throw new Error('That player isn\'t at your table.');
    if (!db.customUnlocks.some((x) => x.shrine_id === shrineId && x.player === playerId)) db.customUnlocks.push({ shrine_id: shrineId, player: playerId });
  } else db.customUnlocks = db.customUnlocks.filter((x) => !(x.shrine_id === shrineId && x.player === playerId));
  save(db);
}

// ---------- The Market (copies the trade_* functions in schema.sql) ----------
const ROOM_OF = { items: 'arcane-forge', materials: 'arcane-forge', potions: 'apothecaria', herbs: 'apothecaria', binders: 'apothecaria' };
const tnum = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? 0 : Number(v));
const strip = ({ attuned, secret, secretSeen, ...e }) => JSON.stringify(e, Object.keys(e).sort());
const thingName = (e) => e.name || e.plant || e.binder || e.origin || 'Something';
function tradeFree(d, list, e) {
  const q = tnum(e.qty);
  if (list === 'materials') return Math.max(0, q - (d.projects || []).reduce((s, p) => s + tnum(p.use?.[e.id]), 0));
  const key = list === 'herbs' ? 'plant' : 'binder';
  const nm = e[key];
  const held = (d[list] || []).filter((r) => r[key] === nm && !r.gone && tnum(r.qty) > 0).reduce((s, r) => s + tnum(r.qty), 0);
  const open = (d.brews || []).filter((b) => ['draft', 'withGM', 'approved'].includes(b.status));
  const aside = list === 'herbs' ? open.reduce((s, b) => s + (b.pot || []).filter((h) => h === nm).length, 0) : open.filter((b) => b.binder === nm).length;
  return Math.max(0, Math.min(q, held - aside));
}
function tradeThing(d, cid, t) {
  const e = (d[t.list] || []).find((x) => x.id === t.id);
  if (!e || e.gone) throw new Error('Something in this trade is no longer there.');
  let q = 1;
  if (t.list === 'items' && (d.projects || []).some((p) => p.baseId === e.id)) throw new Error(`${thingName(e)} is part of a project in the Forge. Finish or set aside that project first.`);
  if (!['items', 'potions'].includes(t.list)) {
    q = tnum(t.qty);
    if (q <= 0) throw new Error(`Choose how many of ${thingName(e)} to trade.`);
    const free = tradeFree(d, t.list, e);
    if (q > free) throw new Error(`Only ${free} of ${thingName(e)} can be traded. The rest is set aside or already gone.`);
  }
  return { creature: cid, room: ROOM_OF[t.list], list: t.list, id: e.id, qty: q, thing: structuredClone(e) };
}
const visibleTrade = (db, t, id) => t.a === id || t.b === id || (t.gms || []).includes(id) || [t.a, t.b].some((p) => p && (db.seats.some((s) => s.gm === id && s.player === p) || (db.creatures || []).some((c) => c.gm === id && c.owner === p)));
const pubTrade = ({ code, ...t }) => structuredClone(t);
function mineTrade(db, u, id) {
  const t = (db.trades || []).find((x) => x.id === id && [x.a, x.b].includes(u.id));
  if (!t) throw new Error('That trade isn’t yours.');
  if (t.status === 'done') throw new Error('That trade is already done.');
  if (t.status === 'cancelled') throw new Error('That trade was cancelled.');
  if (Date.parse(t.expires_at) <= Date.now()) throw new Error('That trade ran out of time. Start a new one.');
  return t;
}
export async function myTrades() {
  const [db, u] = me();
  return (db.trades || []).filter((t) => visibleTrade(db, t, u.id)).sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map(pubTrade);
}
export async function getTrade(id) {
  const [db, u] = me();
  const t = (db.trades || []).find((x) => x.id === id);
  return t && visibleTrade(db, t, u.id) ? pubTrade(t) : null;
}
export async function tradeStart(withId = null) {
  const [db, u] = me();
  if (withId && !(db.friends || []).some((f) => f.includes(u.id) && f.includes(withId)) && !atTable(db, u.id, withId) && !atTable(db, withId, u.id) && !db.seats.some((m1) => m1.player === u.id && atTable(db, m1.gm, withId))) throw new Error('You can only send a trade to a friend, or someone at your GM’s table. Show them the code instead.');
  db.trades ||= [];
  const code = withId ? null : Array.from({ length: 6 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
  const t = { id: uid(), code, a: u.id, b: withId, a_name: u.display_name, b_name: withId ? db.users[withId].display_name : '', a_things: [], b_things: [], a_ok: false, b_ok: false, version: 1, status: 'open', problem: '', gms: [], created_at: now(), updated_at: now(), expires_at: new Date(Date.now() + 864e5).toISOString(), done_at: null };
  db.trades.push(t);
  save(db);
  return { id: t.id, code };
}
export async function tradeCode(id) {
  const [db, u] = me();
  const t = (db.trades || []).find((x) => x.id === id && x.a === u.id && !x.b && x.status === 'open');
  return t?.code || null;
}
export async function tradeJoin(code) {
  const [db, u] = me();
  const t = (db.trades || []).find((x) => x.code && x.code === String(code).toUpperCase().replace(/[^A-Z0-9]/g, ''));
  if (!t) throw new Error('That trade code doesn’t match a trade.');
  if (t.a === u.id) throw new Error('That is your own trade. Show the code to the other player.');
  if (t.status !== 'open' || t.b) throw new Error('That trade has finished, been cancelled or already has two people.');
  Object.assign(t, { b: u.id, b_name: u.display_name, code: null, version: t.version + 1, updated_at: now() });
  save(db);
  return t.id;
}
export async function tradeSet(id, things) {
  const [db, u] = me();
  const t = mineTrade(db, u, id);
  if (things.length > 20) throw new Error('A trade can hold up to 20 things from each person.');
  const out = things.map((x) => {
    const c = (db.creatures || []).find((r) => r.id === x.creature && r.owner === u.id && r.room === ROOM_OF[x.list] && !r.archived);
    if (!c) throw new Error('That isn’t yours to trade.');
    return tradeThing(c.data, c.id, x);
  });
  Object.assign(t, u.id === t.a ? { a_things: out } : { b_things: out }, { a_ok: false, b_ok: false, problem: '', version: t.version + 1, updated_at: now() });
  save(db);
}
function tradeCommit(db, t) {
  const work = new Map();
  const mine = (db.creatures || []).filter((c) => [t.a, t.b].includes(c.owner) && ['arcane-forge', 'apothecaria'].includes(c.room) && !c.archived);
  for (const c of mine) work.set(c.id, structuredClone(c.data));
  const changed = new Set();
  const stamp = now();
  const fresh = [];
  for (const [giver, taker, things, gName, tName] of [[t.a, t.b, t.a_things, t.a_name, t.b_name], [t.b, t.a, t.b_things, t.b_name, t.a_name]]) {
    const incoming = [];
    for (const x of things) {
      const nm = thingName(x.thing);
      const d = work.get(x.creature);
      if (!d || !mine.some((c) => c.id === x.creature && c.owner === giver)) return `${nm} is no longer in ${gName}’s ${x.room === 'apothecaria' ? 'satchel' : 'forge'}.`;
      const idx = (d[x.list] || []).findIndex((e) => e.id === x.id);
      const e = d[x.list]?.[idx];
      if (!e || e.gone) return `${nm} has gone from ${gName}’s things since it was offered. Nothing moved.`;
      if (['items', 'potions'].includes(x.list)) {
        if (strip(e) !== strip(x.thing)) return `${nm} has changed since it was offered. Look again, then both agree again. Nothing moved.`;
        d[x.list].splice(idx, 1);
        if (x.list === 'items' && d.equip) for (const k of Object.keys(d.equip)) if (d.equip[k] === e.id) d.equip[k] = '';
        (d.traded ||= []).push({ at: stamp, trade: t.id, to: tName, list: x.list, thing: e });
        const { secret, secretSeen, ...rest } = e;
        incoming.push({ list: x.list, thing: { ...rest, attuned: false, came: { from: gName, at: stamp, trade: t.id } } });
      } else {
        const q = tnum(x.qty);
        if (q > tradeFree(d, x.list, e)) return `There isn’t enough ${nm} left to trade now. Nothing moved.`;
        const left = tnum(e.qty) - q;
        d[x.list][idx] = { ...e, qty: left, gone: left <= 0, history: [...(e.history || []), { at: stamp, change: -q, why: `traded to ${tName}` }] };
        incoming.push({ list: x.list, thing: { ...e, id: Math.random().toString(36).slice(2, 9), qty: q, gone: false, source: 'traded', came: { from: gName, at: stamp, trade: t.id }, history: [{ at: stamp, change: q, why: `traded from ${gName}` }] } });
      }
      changed.add(x.creature);
    }
    for (const x of incoming) {
      const room = ROOM_OF[x.list];
      let c = [...mine, ...fresh].filter((r) => r.owner === taker && r.room === room).sort((p, q) => q.updated_at.localeCompare(p.updated_at))[0];
      if (!c) {
        c = { id: uid(), owner: taker, gm: null, room, name: tName, data: room === 'arcane-forge' ? { v: 2, name: tName, items: [], materials: [] } : { v: 1, name: tName, herbs: [], binders: [], potions: [] }, archived: false, rev: 1, updated_at: now() };
        fresh.push(c);
        work.set(c.id, structuredClone(c.data));
      }
      const d = work.get(c.id);
      d[x.list] = [...(d[x.list] || []).filter((e) => e.id !== x.thing.id), x.thing];
      changed.add(c.id);
    }
  }
  db.creatures.push(...fresh);
  const gms = new Set();
  for (const id of changed) {
    const c = db.creatures.find((r) => r.id === id);
    c.data = work.get(id);
    c.rev += 1;
    c.updated_at = now();
    if (c.gm) gms.add(c.gm);
  }
  t.gms = [...gms];
  return '';
}
export async function tradeAgree(id, version) {
  const [db, u] = me();
  const t = mineTrade(db, u, id);
  if (!t.b) throw new Error('Nobody has joined this trade yet.');
  if (t.version !== version) throw new Error('The trade just changed. Look again before you agree.');
  if (!t.a_things.length && !t.b_things.length) throw new Error('Put something in the trade first.');
  if (u.id === t.a) t.a_ok = true;
  else t.b_ok = true;
  t.updated_at = now();
  if (!(t.a_ok && t.b_ok)) {
    save(db);
    return { status: 'open', problem: '' };
  }
  const why = tradeCommit(db, t);
  if (!why) Object.assign(t, { status: 'done', done_at: now(), problem: '', code: null });
  else Object.assign(t, { a_ok: false, b_ok: false, problem: why, version: t.version + 1 });
  save(db);
  return { status: t.status, problem: why };
}
export async function tradeCancel(id) {
  const [db, u] = me();
  const t = (db.trades || []).find((x) => x.id === id && [x.a, x.b].includes(u.id));
  if (!t) throw new Error('That trade isn’t yours.');
  if (t.status === 'done') throw new Error('That trade is already done.');
  Object.assign(t, { status: 'cancelled', code: null, a_ok: false, b_ok: false, updated_at: now() });
  save(db);
}
export const tradeUrl = (code) => `${location.href.split('#')[0]}#/trade/${code}`;

// Find me (copies my_people / hand_to_gm / hand_all_to_gm in schema.sql).
export async function myPeople() {
  const [db, u] = me();
  const out = {};
  const add = (id, how) => {
    if (!id || id === u.id || !db.users[id]) return;
    out[id] ||= { ...db.users[id], friend: false, my_gm: false, my_player: false, tablemate: false, here: Date.now() - ((db.here || {})[id] || 0) < 3e5 };
    out[id][how] = true;
  };
  (db.friends || []).filter((f) => f.includes(u.id)).forEach((f) => add(f[0] === u.id ? f[1] : f[0], 'friend'));
  db.seats.filter((s) => s.player === u.id).forEach((s) => add(s.gm, 'my_gm'));
  (db.creatures || []).filter((c) => c.owner === u.id && c.gm && !c.archived).forEach((c) => add(c.gm, 'my_gm'));
  db.seats.filter((s) => s.gm === u.id).forEach((s) => add(s.player, 'my_player'));
  (db.creatures || []).filter((c) => c.gm === u.id && !c.archived).forEach((c) => add(c.owner, 'my_player'));
  db.seats.filter((s) => s.player === u.id).forEach((m) => db.seats.filter((s) => s.gm === m.gm).forEach((s) => add(s.player, 'tablemate')));
  return Object.values(out).sort((a, b) => b.here - a.here || a.display_name.localeCompare(b.display_name));
}
export async function iAmHere() {
  const [db, u] = me();
  (db.here ||= {})[u.id] = Date.now();
  save(db);
}
export async function handToGm(creatureId, gmId) {
  const [db, u] = me();
  const c = (db.creatures || []).find((x) => x.id === creatureId && x.owner === u.id && !x.archived);
  if (!c) throw new Error('Only the owner can hand this to a GM.');
  if (!atTable(db, gmId, u.id)) throw new Error('Join that GM\'s table first (once): ask them for their table code.');
  c.gm = gmId;
  c.rev += 1;
  save(db);
  return { creature_id: c.id, creature_name: c.name, gm_name: db.users[gmId].display_name };
}
export async function handAllToGm(gmId) {
  const [db, u] = me();
  if (!atTable(db, gmId, u.id)) throw new Error('Join that GM\'s table first (once): ask them for their table code.');
  let n = 0;
  (db.creatures || []).filter((c) => c.owner === u.id && !c.gm && !c.archived).forEach((c) => { c.gm = gmId; c.rev += 1; n++; });
  save(db);
  return n;
}
// Genesis Egg secrets (just enough for the room to open in tests).
export async function listSecrets(creatureId) {
  const db = load();
  return (db.secrets || []).filter((s) => s.creature_id === creatureId);
}
