// TEST ONLY. An in-memory stand-in for js/cloud.js so the Annals room can be driven in a
// browser without a Supabase project. It copies the database rules the room relies on
// (players only get lore revealed to them; only a GM writes and reveals; reveals only go to
// players at the GM's table). The real rules live in supabase/schema.sql and are checked
// against Postgres in annals-rules.test.mjs. Data is kept in this browser's localStorage.
const KEY = 'ys-fake-cloud';
const load = () => JSON.parse(localStorage.getItem(KEY) || 'null') || { users: {}, seats: [], lore: [], reveals: [], codes: {}, me: null };
const save = (db) => localStorage.setItem(KEY, JSON.stringify(db));
const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const me = () => {
  const db = load();
  if (!db.me) throw new Error('Please sign in again.');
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

export async function makeCode(kind) {
  const [db, u] = me();
  if (kind === 'table' && u.role !== 'gm') throw new Error('Set your role to GM in Account first.');
  const code = Array.from({ length: 6 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
  const expires_at = new Date(Date.now() + 864e5).toISOString();
  db.codes[code] = { kind, owner: u.id, expires_at };
  save(db);
  return { code, expires_at };
}
export const linkUrl = (code) => `${location.href.split('#')[0]}#/link/${code}`;
export async function redeemCode(code) {
  const [db, u] = me();
  const c = db.codes[String(code).trim().toUpperCase()];
  if (!c || c.used) throw new Error('That code has expired or was already used. Ask for a new one.');
  if (c.owner === u.id) throw new Error('That is your own code.');
  c.used = true;
  if (c.kind === 'table' && !atTable(db, c.owner, u.id)) db.seats.push({ gm: c.owner, player: u.id });
  save(db);
  return { kind: c.kind, owner_name: db.users[c.owner].display_name };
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
