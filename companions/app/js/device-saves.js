// Creatures saved on this device before accounts existed, and moving them into an account.
// The device copy is never deleted: it stays as a backup.
import * as cloud from './cloud.js';

const KEY = 'ys-genesis-v1';
const MOVED = 'ys-genesis-moved';

function read(key) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
}

export function deviceSaves() {
  const s = read(KEY);
  if (!s) return null;
  const eggs = [...(s.archive || []).map((egg) => ({ egg, archived: true })), ...(s.egg ? [{ egg: s.egg, archived: false }] : [])];
  return eggs.length ? { eggs, secrets: s.secrets || [] } : null;
}

export function alreadyMoved() {
  try {
    return Boolean(localStorage.getItem(MOVED));
  } catch {
    return false;
  }
}

export const shouldOffer = () => Boolean(deviceSaves()) && !alreadyMoved();

export function withoutHidden(egg) {
  if (!egg) return egg;
  const copy = structuredClone(egg);
  if (copy.creature) delete copy.creature.gmHidden;
  return copy;
}

// Forgets everything Your Story has saved in this browser (used after deleting an account, if they ask).
export function clearDevice() {
  for (const store of [localStorage, sessionStorage]) {
    try {
      Object.keys(store).filter((k) => k.startsWith('ys-')).forEach((k) => store.removeItem(k));
    } catch {}
  }
}

export const eggName = (egg) => egg?.creature?.name || egg?.answers?.name || egg?.name || '';

export async function moveToAccount() {
  const saves = deviceSaves();
  if (!saves) return 0;
  let activeId = null;
  let lastId = null;
  for (const { egg, archived } of saves.eggs) {
    const row = await cloud.createCreature({ name: eggName(egg), data: withoutHidden(egg), archived });
    const h = egg.creature?.gmHidden;
    if (h && (h.plans || h.future)) await cloud.saveNotes(row.id, h);
    lastId = row.id;
    if (!archived) activeId = row.id;
  }
  for (const x of saves.secrets) {
    await cloud.addSecret(activeId || lastId, { title: x.title || 'Secret', text: x.text || '', revealed: Boolean(x.revealed), flipped: Boolean(x.flipped) });
  }
  try {
    localStorage.setItem(MOVED, new Date().toISOString());
  } catch {
    /* ignore */
  }
  return saves.eggs.length;
}
