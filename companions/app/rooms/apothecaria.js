// Ampersand's Apothecaria room. Follows the Apothecaria book (2024 wording), rules in ./apothecaria.rules.js,
// herbs, binders and d100 tables in ./apothecaria.data.js (generated from the book).
// The front door has three places: The Brewing Table (make a brew, one step at a time), The Satchel
// (herbs, binders and finished brews) and The Diary. The player chooses what they're making, fills the pot
// from their satchel, picks a binder and rolls Harmony if two herbs clash; the GM's screen arrives filled in.
// Signed out it saves in this browser. Signed in it saves to the account as a record in the creatures table
// (room 'apothecaria'), so GM linking by QR, friends and saves work as in the other rooms. A GM's hidden
// effect goes in the GM's own notes, which players never receive, until the GM reveals it.
// No gold, prices, fees or markets: the app tracks what you hold, not what it cost.

import * as R from './apothecaria.rules.js';
import { PLANTS, BINDERS, GUIDE, USELESS, MISHAP } from './apothecaria.data.js';
import { pic, plantArt, MISHAP as MISHAP_ART } from '../js/art.js';
import * as cloud from '../js/cloud.js';

export const styles = new URL('./apothecaria.css', import.meta.url).href;

const KEY = 'ys-apothecaria-v1';
const ROLE_KEY = 'ys-role';
const ROOM = 'apothecaria';

const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const num = (v, d = 0) => (v === '' || v == null || Number.isNaN(Number(v)) ? d : Number(v));
const sign = (n) => (n >= 0 ? `+${n}` : `${n}`);
const validDie = (v, max = 20) => v !== '' && v != null && Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= max;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const today = () => new Date().toISOString();

function readStore(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}
function writeStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode: keeps working for this visit */
  }
}

export const blankApothecary = (name = '') => ({
  v: 1,
  name,
  station: { kind: 'producer', tier: 1 },
  herbs: [],
  binders: [],
  brews: [], // brews being planned or brewed
  shelf: [], // brews set aside: kept whole so they can come back
  potions: [], // finished brews
  diary: [],
});
const blankHidden = () => ({ secrets: {}, notes: '' });
const GM_DEFAULTS = { name: '', effect: '', saveDC: '', damage: '', radius: '', duration: '', advantage: false, note: '', later: false, flawText: '', override: '', split: false, prefillKey: '', refilled: false };

function newBrew() {
  return {
    id: uid(),
    status: 'draft', // draft -> withGM -> approved -> brewing -> rolled -> (bottled: moved to potions)
    step: 'kind',
    kind: 'drink',
    pot: [],
    binder: '',
    name: '',
    hope: '',
    harm: { rolls: {}, shifts: {}, prof: '', d4herb: '', d4: '', d4dir: '+' },
    gm: { ...GM_DEFAULTS },
    hoursDone: 0,
    check: { d1: '', d2: '', mod: '' },
    result: null,
    d100: '',
    confirm: '',
  };
}

export function upgrade(raw) {
  const a = { ...blankApothecary(), ...raw };
  a.station = { ...blankApothecary().station, ...(raw.station || {}) };
  for (const k of ['herbs', 'binders', 'brews', 'shelf', 'potions', 'diary']) if (!Array.isArray(a[k])) a[k] = [];
  a.brews = a.brews.map((b) => ({ ...newBrew(), ...b, harm: { ...newBrew().harm, ...(b.harm || {}) }, gm: { ...GM_DEFAULTS, ...(b.gm || {}) }, check: { ...newBrew().check, ...(b.check || {}) } }));
  return a;
}

// ---------- The satchel: what you hold ----------
const live = (rows) => rows.filter((r) => !r.gone && num(r.qty) > 0);
const SETTING_ASIDE = ['draft', 'withGM', 'approved'];
export function held(a, type, name) {
  return live(type === 'herb' ? a.herbs : a.binders)
    .filter((r) => (type === 'herb' ? r.plant : r.binder) === name)
    .reduce((s, r) => s + num(r.qty), 0);
}
// Handfuls or binders picked for brews that haven't started yet are set aside so they can't be used twice.
export function setAside(a, type, name, exceptId = '') {
  return a.brews
    .filter((b) => b.id !== exceptId && SETTING_ASIDE.includes(b.status))
    .reduce((s, b) => s + (type === 'herb' ? b.pot.filter((n) => n === name).length : b.binder === name ? 1 : 0), 0);
}
export const free = (a, type, name, exceptId = '') => held(a, type, name) - setAside(a, type, name, exceptId);
function note(row, change, why) {
  row.history = row.history || [];
  row.history.push({ at: today(), change, why });
}
function take(a, type, name, why) {
  const row = live(type === 'herb' ? a.herbs : a.binders).find((r) => (type === 'herb' ? r.plant : r.binder) === name);
  if (!row) return false;
  row.qty = num(row.qty) - 1;
  note(row, -1, why);
  return true;
}
function log(a, text, kind = 'auto') {
  a.diary.push({ id: uid(), at: today(), text, kind });
}

// ---------- Small HTML helpers ----------
const field = (id, label, value, { type = 'text', bind, min, max, ph = '', dis = false, hint = '', redraw = false } = {}) => `
  <div class="ap-field">
    <label for="${id}">${label}</label>
    <input id="${id}" type="${type}" value="${esc(value)}" ${bind ? `data-bind="${esc(bind)}"` : ''} ${type === 'number' ? 'data-num inputmode="numeric"' : ''}
      ${redraw ? 'data-redraw' : ''} ${min != null ? `min="${min}"` : ''} ${max != null ? `max="${max}"` : ''} placeholder="${esc(ph)}" ${dis ? 'disabled' : ''}>
    ${hint ? `<small>${hint}</small>` : ''}
  </div>`;
const area = (id, label, value, { bind, ph = '', dis = false, hint = '' } = {}) => `
  <div class="ap-field">
    <label for="${id}">${label}</label>
    <textarea id="${id}" ${bind ? `data-bind="${esc(bind)}"` : ''} placeholder="${esc(ph)}" ${dis ? 'disabled' : ''}>${esc(value)}</textarea>
    ${hint ? `<small>${hint}</small>` : ''}
  </div>`;
const select = (id, label, value, options, { bind, dis = false, redraw = true, hint = '', attr = '' } = {}) => `
  <div class="ap-field">
    <label for="${id}">${label}</label>
    <select id="${id}" ${bind ? `data-bind="${esc(bind)}"` : ''} ${attr} ${redraw ? 'data-redraw' : ''} ${dis ? 'disabled' : ''}>
      ${options.map((o) => (Array.isArray(o) ? o : [o, o])).map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}
    </select>
    ${hint ? `<small>${hint}</small>` : ''}
  </div>`;
const check = (id, label, on, { bind, dis = false, redraw = true } = {}) => `
  <label class="ap-check" for="${id}"><input type="checkbox" id="${id}" ${bind ? `data-bind="${bind}"` : ''} ${redraw ? 'data-redraw' : ''} ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}> <span>${label}</span></label>`;
const readout = (label, value) => `<div class="ap-read"><span>${label}</span><b>${value === '' || value == null ? '<i>Not set</i>' : esc(value)}</b></div>`;
const gmTag = '<span class="ap-gm-tag">GM</span>';
const pill = (t, cls = '') => `<span class="ap-pill ${cls}">${esc(t)}</span>`;
const affPill = (aff) => `<span class="ap-aff" style="--c:${AFF_COLOUR[aff] || '#888'}">${esc(aff)}</span>`;

// Placeholder bottles, coloured by affinity, until the art is ready.
export const AFF_COLOUR = {
  Fire: '#e0653a', Cold: '#7cc6e8', Lightning: '#e8d84a', Necrotic: '#6f8a5a', Radiant: '#f4e3a0', Psychic: '#c47ad8', Earth: '#a07a4a',
  Water: '#3a8fd0', Air: '#cfe3ea', Poison: '#7ec850', Infernal: '#b8322a', Eldritch: '#5a4ab8', Arcane: '#5ad0c0',
};
export function bottleSVG(kind, colour = '#7ac08a', label = 'Brew') {
  const c = esc(colour);
  const shapes = {
    drink: `<rect x="25" y="6" width="10" height="14" rx="2" fill="#8a6a3a"/><path d="M24 20 h12 v12 c12 6 16 16 16 30 c0 20 -10 34 -22 34 s-22 -14 -22 -34 c0 -14 4 -24 16 -30 z" fill="${c}" stroke="#ffffff55" stroke-width="2"/><path d="M14 66 q16 8 32 0" stroke="#ffffff66" stroke-width="2" fill="none"/>`,
    throw: `<rect x="26" y="4" width="8" height="10" rx="2" fill="#8a6a3a"/><path d="M27 14 h6 v8 l12 16 c6 10 6 22 0 32 c-4 8 -10 12 -15 12 s-11 -4 -15 -12 c-6 -10 -6 -22 0 -32 l12 -16 z" fill="${c}" stroke="#ffffff55" stroke-width="2"/><path d="M30 0 l3 6 l-6 0 z" fill="#e8d84a"/>`,
    ointment: `<rect x="12" y="40" width="36" height="10" rx="3" fill="#8a6a3a"/><rect x="10" y="50" width="40" height="40" rx="8" fill="${c}" stroke="#ffffff55" stroke-width="2"/><rect x="16" y="62" width="28" height="12" rx="2" fill="#f6eedb"/>`,
  };
  return `<svg class="ap-bottle" viewBox="0 0 60 100" role="img" aria-label="${esc(label)} (placeholder picture)">${shapes[kind] || shapes.drink}</svg>`;
}

// ---------- Working out a brew ----------
function calc(a, b) {
  const f = R.formula(b.pot);
  const cl = R.clashes(b.pot);
  const bd = R.binder(b.binder);
  const h = R.harmony(b.pot, {
    rolls: b.harm.rolls,
    shifts: b.harm.shifts,
    prof: b.harm.prof,
    binderName: b.binder,
    d4: b.harm.d4herb && validDie(b.harm.d4, 4) ? { herb: b.harm.d4herb, value: (b.harm.d4dir === '-' ? -1 : 1) * num(b.harm.d4) } : null,
  });
  const def = R.defaults(b.pot, b.binder);
  const aligned = R.binderAligned(b.binder, b.pot);
  const herbs = f.distinct.map(R.plant).filter(Boolean);
  const mainAff = (h.lead && R.plant(h.lead)?.affinity) || herbs[0]?.affinity || '';
  const short = [];
  for (const n of f.distinct) {
    const need = b.pot.filter((x) => x === n).length;
    if (free(a, 'herb', n, b.id) < need) short.push(`${n}: you hold ${held(a, 'herb', n)}, this brew needs ${need}${setAside(a, 'herb', n, b.id) ? ` and ${setAside(a, 'herb', n, b.id)} ${setAside(a, 'herb', n, b.id) === 1 ? 'is' : 'are'} set aside for another brew` : ''}`);
  }
  if (b.binder && free(a, 'binder', b.binder, b.id) < 1) short.push(`${b.binder}: none free in your satchel`);
  const problems = [];
  if (!f.hands.length) problems.push('Put at least one handful in the pot.');
  if (!bd) problems.push('Choose a binder.');
  else if (bd.kind !== b.kind) problems.push(`${bd.name} is a ${R.KINDS[bd.kind].short.toLowerCase()} binder. Choose a ${R.KINDS[b.kind].short.toLowerCase()} one.`);
  if (h.needed && !h.complete) problems.push('Roll Harmony for the clashing herbs.');
  if (h.needed && !h.profOK) problems.push('Your proficiency shifts add up to more than your bonus.');
  problems.push(...short);
  return { f, cl, bd, h, def, aligned, herbs, mainAff, problems, short };
}
const brewLabel = (b) => b.gm?.name || b.name || (b.pot.length ? `${R.KINDS[b.kind].short} of ${[...new Set(b.pot)].join(' and ')}` : `New ${R.KINDS[b.kind].short.toLowerCase()}`);

const STEPS = [
  ['kind', 'Make'],
  ['pot', 'Pot'],
  ['binder', 'Binder'],
  ['aim', 'Aim'],
  ['harmony', 'Harmony'],
  ['send', 'Send'],
];
function statusOf(a, b) {
  if (b.status === 'draft') return b.step === 'send' ? 'Ready to ask GM' : 'Draft saved';
  if (b.status === 'withGM') return b.gm.later ? 'GM will review later' : 'Awaiting GM';
  if (b.status === 'approved') return 'Ready to brew';
  if (b.status === 'brewing') {
    const hrs = R.formula(b.pot).hours;
    return num(b.hoursDone) >= hrs ? 'Ready for the brewing check' : `Brewing: ${num(b.hoursDone)} of ${hrs} hours`;
  }
  if (b.status === 'rolled') return 'Rolled: see the result';
  return b.status;
}

// ---------- The room ----------
export async function render(host, { card, sample, param }) {
  const store = readStore(KEY, {});
  const state = {
    a: store.a ? upgrade(store.a) : null,
    hidden: { ...blankHidden(), ...(store.hidden || {}) },
    view: 'home',
    brewId: '',
    role: readStore(ROLE_KEY, 'player') === 'gm' ? 'gm' : 'player',
    lock: null,
    pick: { herb: '', aff: '' },
    confirm: '',
    flash: '',
  };

  // ----- Online (signed in) or this device only -----
  let online = null;
  let notice = '';
  if (cloud.configured() && (cloud.hasSavedSession() || param)) {
    try {
      const me = await cloud.currentUser();
      if (me) online = await loadOnline(me, param);
    } catch (e) {
      console.error(e);
      notice = `Couldn’t reach your account (${e.message}). Showing what’s saved on this device.`;
    }
  }
  if (param && !online) {
    host.innerHTML = `<section class="pad"><h1>Ampersand's Apothecaria</h1><p>${esc(notice || 'Sign in to open this apothecary.')}</p><p><a class="btn" href="#/account">Account</a></p></section>`;
    return;
  }
  if (online && param && !online.row) {
    host.innerHTML = `<section class="pad"><h1>Ampersand's Apothecaria</h1><p>This apothecary isn’t shared with you.</p><p><a class="btn" href="#/account">Back to Account</a></p></section>`;
    return;
  }
  if (online) applyOnline(state, online);

  async function loadOnline(me, id) {
    let row = null;
    if (id) row = await cloud.getCreature(id);
    else row = (await cloud.myCreatures(ROOM)).find((r) => !r.archived) || null;
    if (row && row.room !== ROOM) row = null;
    const on = { me, row, rev: row?.rev, lock: null, gmName: '', ownerName: '', notes: null };
    // A signed-in player's own thing with no GM yet: Player view only (the GM fills in GM details after hand-over).
    if (!row || (row.owner === me.id && !row.gm)) on.solo = await cloud.myProfile().then((p) => p.role !== 'gm').catch(() => false);
    if (!row) return on;
    if (row.gm === me.id) on.lock = 'gm';
    else if (row.owner === me.id && row.gm) on.lock = 'player';
    else if (row.owner !== me.id) on.lock = 'friend';
    const [people, notes] = await Promise.all([
      cloud.profilesByIds([row.owner, row.gm].filter(Boolean)).catch(() => ({})),
      on.lock === 'player' || on.lock === 'friend' ? Promise.resolve(null) : cloud.getNotes(row.id).catch(() => null),
    ]);
    on.gmName = people[row.gm]?.display_name || 'your GM';
    on.ownerName = people[row.owner]?.display_name || 'a player';
    on.notes = notes;
    return on;
  }
  function applyOnline(st, on) {
    st.a = on.row?.data && Object.keys(on.row.data).length ? upgrade(structuredClone(on.row.data)) : null;
    st.hidden = { ...blankHidden(), ...(on.notes || {}) };
    st.lock = on.lock;
    if (on.lock === 'gm') st.role = 'gm';
    if (on.solo) st.role = 'player';
    if (on.lock === 'player' || on.lock === 'friend') st.role = 'player';
    on.lastData = JSON.stringify(st.a);
    on.lastHidden = JSON.stringify(st.hidden);
  }

  let sync = online ? 'Saved to your account.' : '';
  const isGM = () => state.role === 'gm';
  const canWriteNotes = () => online && online.lock !== 'player' && online.lock !== 'friend' && isGM();
  let saving = false;
  let again = false;

  async function cloudSave() {
    if (!online?.row || online.lock === 'friend') return;
    if (saving) {
      again = true;
      return;
    }
    saving = true;
    setSync('Saving…');
    try {
      do {
        again = false;
        const dataStr = JSON.stringify(state.a);
        if (dataStr !== online.lastData || state.a.name !== online.row.name) {
          const r = await cloud.saveCreature(online.row.id, online.rev, { data: state.a, name: state.a.name });
          online.rev = r.rev;
          online.lastData = dataStr;
          online.row.name = state.a.name;
        }
        const hStr = JSON.stringify(state.hidden);
        if (canWriteNotes() && hStr !== online.lastHidden) {
          await cloud.saveNotes(online.row.id, state.hidden);
          online.lastHidden = hStr;
        }
      } while (again);
      setSync('Saved to your account.');
    } catch (e) {
      if (e instanceof cloud.StaleError) await reloadOnline(online.lock === 'gm' ? 'The player just changed this apothecary.' : online.lock === 'player' ? 'Your GM just changed this apothecary.' : 'This apothecary was changed on another device.');
      else setSync(`Not saved: ${e.message}`, true);
    } finally {
      saving = false;
    }
  }
  async function reloadOnline(why) {
    try {
      const fresh = await loadOnline(online.me, online.row?.id || param);
      Object.assign(online, fresh);
      applyOnline(state, online);
      notice = why ? `${why} You’re seeing the latest now. If your last change is missing, make it again.` : '';
      draw();
    } catch (e) {
      setSync(`Couldn’t refresh: ${e.message}`, true);
    }
  }
  function setSync(text, bad = false) {
    sync = text;
    const el = host.querySelector('#apSync');
    if (el) {
      el.textContent = text;
      el.classList.toggle('bad', bad);
    }
  }
  let linkPoll = null;
  let codeStop = null;
  async function checkForChanges() {
    if (!host.isConnected) return stopWatching();
    if (!online?.row || saving || document.hidden) return;
    if (host.contains(document.activeElement) && document.activeElement.matches('input, textarea, select')) return;
    try {
      const r = await cloud.getCreature(online.row.id);
      if (r && (r.rev !== online.rev || r.gm !== online.row.gm) && !saving) await reloadOnline('');
    } catch {
      /* offline: try later */
    }
  }
  const onVisible = () => !document.hidden && checkForChanges();
  const poll = online ? setInterval(checkForChanges, 30000) : null;
  if (online) document.addEventListener('visibilitychange', onVisible);
  function stopWatching() {
    clearInterval(poll);
    clearInterval(linkPoll);
    codeStop?.();
    document.removeEventListener('visibilitychange', onVisible);
  }

  const save = () => {
    writeStore(ROLE_KEY, state.role);
    if (online) cloudSave();
    else writeStore(KEY, { a: state.a, hidden: state.hidden });
  };

  // ----- Bars and banners -----
  function roleBar() {
    if (online?.lock === 'gm') return `<div class="ap-rolebar ap-linked" data-viewing="gm"><span>${gmTag} You are the GM for ${esc(online.ownerName)}’s apothecary.</span> <a href="#/account" class="linkish">Your table</a></div>`;
    if (online?.lock === 'player') return `<div class="ap-rolebar ap-linked"><span>Linked to your GM, <b>${esc(online.gmName)}</b>. Your GM makes the rules calls.</span></div>`;
    if (online?.solo) return `<div class="ap-rolebar ap-linked"><span>Playing as a Player. Your GM fills in the GM details once you hand this to them.</span></div>`;
    return `<div class="ap-rolebar" data-viewing="${state.role}">
      <span id="apRoleLbl">Viewing as</span>
      <div class="ap-seg" role="group" aria-labelledby="apRoleLbl">
        <button type="button" data-act="role" data-role="player" aria-pressed="${!isGM()}">Player</button>
        <button type="button" data-act="role" data-role="gm" aria-pressed="${isGM()}">GM</button>
      </div>
    </div>`;
  }
  function footNote() {
    if (online) return `<p class="ap-local"><span id="apSync" aria-live="polite">${esc(sync)}</span> Syncs to your other devices.</p>`;
    const signIn = cloud.configured() ? ' <a href="#/account" class="linkish">Sign in</a> to save online and link your GM.' : '';
    return `<p class="ap-local">Saved in this browser on this device only.${signIn}${isGM() ? ' GM view on a shared device is a preview, not real security.' : ''}</p>`;
  }
  const crumb = (label = 'Front door', view = 'home') => `<nav class="ap-crumb"><button type="button" class="btn ghost small" data-act="go" data-view="${view}">‹ ${esc(label)}</button></nav>`;
  const curBrew = () => state.a?.brews.find((b) => b.id === state.brewId) || null;
  const twoTap = (key, label, again = 'Tap again to confirm', cls = 'btn ghost small', attrs = '') =>
    `<button type="button" class="${cls}" data-act="${key.split(':')[0]}" data-key="${esc(key)}" ${attrs}>${state.confirm === key ? again : label}</button>`;

  // ----- Start screen -----
  function startHTML() {
    return `<section class="room-section">
      <h2>Open your apothecary</h2>
      <p>One per character. You’ll keep your satchel of herbs and binders, your brews and a short diary here.</p>
      ${field('apNewName', 'Character name', '', { ph: 'Who is doing the brewing?' })}
      <p class="ap-warn" id="apStartMsg" role="alert" hidden></p>
      <button type="button" class="btn" data-act="start">Open the apothecary</button>
    </section>`;
  }

  // ----- Front door -----
  function homeHTML(a) {
    const gm = isGM();
    const waiting = a.brews.filter((b) => b.status === 'withGM');
    const drafts = a.brews.filter((b) => b.status === 'draft');
    const toReveal = revealsWaiting(a);
    const flawed = a.brews.filter((b) => b.status === 'rolled' && b.result?.band === 'flawed' && !b.gm.flawText);
    const brewing = a.brews.filter((b) => b.status === 'brewing').length;
    const potions = a.potions.filter((p) => !p.gone);
    const herbs = live(a.herbs).reduce((s, r) => s + num(r.qty), 0);
    const tableSub = a.brews.length ? a.brews.slice(0, 2).map((b) => `${esc(brewLabel(b))}: ${esc(statusOf(a, b))}`).join('<br>') : 'Make a new brew';
    const door = (view, title, sub, icon) => `<button type="button" class="ap-door ap-door-${view}" data-act="go" data-view="${view}"><span class="ap-door-icon" aria-hidden="true">${icon}</span><span class="ap-door-title">${title}</span><span class="ap-door-sub">${sub}</span></button>`;
    const banner = (text, id, label) => `<p class="ap-banner ap-gm-banner" role="status">${gmTag} ${text} <button type="button" class="linkish" data-act="open-brew" data-id="${esc(id)}">${esc(label)}</button></p>`;
    return `
      ${gm && waiting.length ? banner(`${waiting.length === 1 ? 'A brew is' : `${waiting.length} brews are`} waiting for you.`, waiting[0].id, `Open ${brewLabel(waiting[0])}`) : ''}
      ${gm && flawed.length ? banner('A brew came out flawed. Say how it’s weaker.', flawed[0].id, `Open ${brewLabel(flawed[0])}`) : ''}
      ${gm && !waiting.length && drafts.length ? banner('A draft hasn’t been sent yet.', drafts[0].id, `Open ${brewLabel(drafts[0])}`) : ''}
      ${gm && toReveal.length ? `<p class="ap-banner ap-gm-banner" role="status">${gmTag} ${esc(toReveal[0].name)} was used and has a hidden effect. <button type="button" class="linkish" data-act="go" data-view="satchel">Reveal it in the Satchel</button></p>` : ''}
      ${!gm && a.potions.some((p) => p.secret && !p.secretSeen) ? '<p class="ap-banner" role="status">Your GM has turned something over. <button type="button" class="linkish" data-act="go" data-view="satchel">See it in the Satchel</button></p>' : ''}
      <section class="ap-strip">
        <div><b>${esc(a.name || 'Your apothecary')}</b><span>${esc(stationName(a.station))} · ${plural(R.slots(a.station), 'brew')} at once${brewing ? ` · ${brewing} brewing` : ''}</span></div>
        <button type="button" class="btn ghost small" data-act="go" data-view="station">Your station</button>
      </section>
      <nav class="ap-doors" aria-label="Ampersand's Apothecaria">
        ${door('table', 'The Brewing Table', tableSub, '⚗')}
        ${door('satchel', 'The Satchel', `${plural(potions.length, 'brew')} · ${plural(herbs, 'handful')} of herbs`, '👜')}
        ${door('diary', 'The Diary', a.diary.length ? `${plural(a.diary.length, 'entry', 'entries')}` : 'What happened, in your words', '✎')}
        ${state.lock === 'gm' ? '' : '<a class="ap-door ap-door-market" href="#/market"><span class="ap-door-icon" aria-hidden="true">⇄</span><span class="ap-door-title">The Market</span><span class="ap-door-sub">Swap or give brews, herbs and binders with other players. No gold: settle any payment at the table.</span></a>'}
      </nav>`;
  }
  const stationName = (s) => (s.kind === 'lab' ? 'Town alchemy lab' : s.kind === 'none' ? 'No station yet' : `Pop-Up Potion Producer, tier ${R.slots(s)}`);

  // ----- Your station -----
  function stationPage(a) {
    const gm = isGM();
    const s = a.station;
    return `${crumb()}
    <section class="room-section">
      <h2>Your station</h2>
      ${field('apName', 'Character', a.name, { bind: 'a.name' })}
      ${select('apStation', 'Where you brew', s.kind, [['producer', 'Ampersand’s Perfectly Portable Pop-Up Potion Producer™'], ['lab', 'A town alchemy lab'], ['none', 'Nowhere yet']], { bind: 'a.station.kind' })}
      ${
        s.kind === 'producer'
          ? `${gm ? select('apTier', `Tier ${gmTag}`, s.tier, [[1, 'Tier 1: 1 brew at a time'], [2, 'Tier 2: 2 at once'], [3, 'Tier 3: 3 at once']], { bind: 'a.station.tier' }) : readout('Tier', `${R.slots(s)} (${plural(R.slots(s), 'brew')} at once)`)}
             <p class="ap-soft">The bag unfolds into a 5-foot brewing station (one action to open or fold). Each slot keeps its own time. Folded away, unfinished brews pause. ${gm ? '' : 'Upgrades come from specialist apothecaries, quests or tinkering: your GM confirms them.'}</p>`
          : s.kind === 'lab'
            ? '<p class="ap-soft">A town or guild workshop: up to 3 brews at once. The book leaves the fee to your table, so the app doesn’t track it. A well-equipped lab may give advantage on the brewing check, if your GM allows.</p>'
            : '<p class="ap-soft">You can plan brews and ask your GM, but you’ll need a station to start brewing.</p>'
      }
    </section>
    <section class="room-section ${gm ? 'ap-gm' : ''}">
      <h2>${gmTag} GM notes</h2>
      ${gm ? area('apNotes', 'Notes', state.hidden.notes, { bind: 'h.notes', hint: 'Only you see these.' }) : '<p class="ap-soft">Only your GM sees these.</p>'}
    </section>`;
  }

  // ----- The satchel -----
  function satchelPage(a) {
    const gm = isGM();
    // Used-up brews stay on show while a hidden effect waits to be turned over.
    const potions = a.potions.filter((p) => !p.gone || (gm && secretOf(p) && !p.secret) || (p.secret && !p.secretSeen) || p.id === state.justFlipped);
    const herbRows = live(a.herbs);
    const binderRows = live(a.binders);
    const byAff = R.AFFINITIES.map((aff) => [aff, herbRows.filter((r) => R.plant(r.plant)?.affinity === aff)]).filter(([, rows]) => rows.length);
    const pk = state.pick;
    const herbOpts = PLANTS.filter((p) => !pk.aff || p.affinity === pk.aff)
      .slice()
      .sort((x, y) => x.name.localeCompare(y.name))
      .map((p) => [p.name, `${p.name} (${p.rarity}, ${p.part})`]);
    if (pk.herb && !herbOpts.some(([v]) => v === pk.herb)) pk.herb = '';
    const ph = R.plant(pk.herb);
    const row = (r, type) => {
      const name = type === 'herb' ? r.plant : r.binder;
      const info = type === 'herb' ? R.plant(name) : R.binder(name);
      const aside = setAside(a, type, name);
      return `<li class="ap-inv-row">
        <div>${type === 'herb' && plantArt(name) ? `<span class="ap-plate">${pic(plantArt(name), '')}</span>` : ''}<b>${esc(name)}</b> ${type === 'herb' ? affPill(info?.affinity) : pill(R.KINDS[info?.kind]?.short || '')} ${pill(info?.rarity || '')}
          <span class="ap-qty">× ${num(r.qty)}</span>
          <span class="ap-src ${r.gmOk ? 'ok' : ''}">${r.source === 'traded' ? `Traded${r.came?.from ? ` from ${esc(r.came.from)}` : ''}` : r.source === 'bought' ? 'Bought' : r.source === 'gift' ? 'Given' : 'Found'} · ${r.gmOk ? 'GM-confirmed' : 'Player-entered'}</span>
          ${aside ? `<br><span class="ap-soft">${aside} set aside for a brew</span>` : ''}
          ${r.note ? `<br><span class="ap-soft">${esc(r.note)}</span>` : ''}</div>
        <details class="ap-add"><summary>Details</summary>
          ${type === 'herb' ? `<p class="ap-soft"><b>${esc(info?.part)}.</b> ${esc(info?.effect)}</p><p class="ap-soft"><b>Severe harvest failure:</b> ${esc(info?.severe)}</p>` : `<p class="ap-soft">${esc(info?.traits)}${info?.radius ? ` Radius: ${esc(info.radius)}.` : ''}${info?.duration ? ` Duration: ${esc(info.duration)} per application.` : ''}</p>`}
          ${field(`apQ${r.id}`, 'How many', r.qty, { type: 'number', bind: `${type}.${r.id}.qty`, min: 0, redraw: true })}
          ${field(`apN${r.id}`, 'Note', r.note || '', { bind: `${type}.${r.id}.note` })}
          ${gm ? check(`apG${r.id}`, `GM-confirmed ${gmTag}`, r.gmOk, { bind: `${type}.${r.id}.gmOk` }) : ''}
          ${r.history?.length ? `<p class="ap-soft"><b>History:</b> ${r.history.slice(-5).reverse().map((x) => `${esc(new Date(x.at).toLocaleDateString())} ${x.change > 0 ? '+' : ''}${esc(x.change)} (${esc(x.why)})`).join('; ')}</p>` : ''}
          ${aside ? '<p class="ap-soft">Set aside for a brew, so it can’t be put away.</p>' : twoTap(`row-gone:${type}:${r.id}`, 'Put away', 'Tap again to put it away')}
        </details>
      </li>`;
    };
    return `${crumb()}
    ${state.lock === 'gm' ? '' : '<p class="ap-trade"><a class="btn ghost small" href="#/market">⇄ Trade with another player</a> <span class="ap-soft">Swap or give brews, herbs and binders in the Market.</span></p>'}
    <section class="room-section" id="apBrews">
      <h2>Brews</h2>
      ${potions.length ? potions.map((p) => potionCard(a, p, { editable: true })).join('') : '<p class="ap-soft">No finished brews yet. Make one at the Brewing Table.</p>'}
    </section>
    <section class="room-section">
      <h2>Herbs</h2>
      <p class="ap-soft">Handfuls your character holds. Add them as you find, buy or are given them; the Brewing Table picks from this list.</p>
      ${byAff.length ? byAff.map(([aff, rows]) => `<h3>${esc(aff)}</h3><ul class="ap-inv">${rows.map((r) => row(r, 'herb')).join('')}</ul>`).join('') : '<p class="ap-soft">No herbs yet.</p>'}
      <details class="ap-add" id="apAddHerb" ${state.flash === 'herb' || state.openHerb ? 'open' : ''}><summary>Add a herb</summary>
        ${select('apHAff', 'Affinity (to narrow the list)', pk.aff, [['', 'All 13 affinities'], ...R.AFFINITIES], { attr: 'data-pick="aff"', redraw: false })}
        ${select('apHName', 'Herb', pk.herb, [['', 'Choose a herb…'], ...herbOpts], { attr: 'data-pick="herb"', redraw: false })}
        ${ph && plantArt(ph.name) ? `<div class="ap-plate">${pic(plantArt(ph.name), `${ph.name}, a plate from the Apothecaria book`)}</div>` : ''}
        ${ph ? `<p class="ap-soft">${affPill(ph.affinity)} ${pill(ph.rarity)} <b>${esc(ph.part)}.</b> ${esc(ph.effect)}</p>` : ''}
        <div class="ap-row">
          ${field('apHQty', 'Handfuls', '1', { type: 'number', min: 1 })}
          ${select('apHSrc', 'Where from', 'found', [['found', 'Found or harvested'], ['bought', 'Bought'], ['gift', 'Given to me']], { redraw: false })}
        </div>
        ${field('apHNote', 'Note (optional)', '')}
        <p class="ap-warn" id="apHMsg" role="alert" hidden></p>
        <button type="button" class="btn small" data-act="herb-add">Add to satchel</button>
      </details>
    </section>
    <section class="room-section">
      <h2>Binders</h2>
      <p class="ap-soft">Every brew needs exactly one. The binder decides how it’s used: drunk, thrown or spread on.</p>
      ${binderRows.length ? `<ul class="ap-inv">${binderRows.map((r) => row(r, 'binder')).join('')}</ul>` : '<p class="ap-soft">No binders yet. Spring Water, Spirit Resin and Witchhazel Salve are the common ones.</p>'}
      <details class="ap-add" id="apAddBinder" ${state.flash === 'binder' ? 'open' : ''}><summary>Add a binder</summary>
        ${select('apBName', 'Binder', 'Spring Water', ['drink', 'throw', 'ointment'].flatMap((k) => BINDERS.filter((x) => x.kind === k).map((x) => [x.name, `${R.KINDS[k].short}: ${x.name} (${x.rarity})`])), { redraw: false })}
        <div class="ap-row">
          ${field('apBQty', 'How many', '1', { type: 'number', min: 1 })}
          ${select('apBSrc', 'Where from', 'found', [['found', 'Found or made'], ['bought', 'Bought'], ['gift', 'Given to me']], { redraw: false })}
        </div>
        <p class="ap-warn" id="apBMsg" role="alert" hidden></p>
        <button type="button" class="btn small" data-act="binder-add">Add to satchel</button>
      </details>
    </section>
    ${
      a.potions.some((p) => p.gone)
        ? `<details class="room-section ap-fold"><summary>Used up</summary><ul class="ap-list">${a.potions
            .filter((p) => p.gone)
            .map((p) => `<li><span><b>${esc(p.name)}</b> <span class="ap-soft">${esc(R.KINDS[p.kind].short)} · used ${esc(new Date(p.usedAt || p.at).toLocaleDateString())}</span>${p.secret && (p.secretSeen || gm) ? `<br><span class="ap-soft">Revealed: ${esc(p.secret)}</span>` : ''}</span></li>`)
            .join('')}</ul></details>`
        : ''
    }`;
  }

  // A GM hidden effect lives in the GM's notes under its brew, so the player can bottle it without ever receiving it.
  const secretOf = (p) => state.hidden.secrets?.[p.id] || (p.brewId ? state.hidden.secrets?.[`brew-${p.brewId}`] : '') || '';
  // A used brew with a GM hidden effect the GM hasn't turned over yet.
  function revealsWaiting(a) {
    return a.potions.filter((p) => (p.used || p.gone) && !p.secret && secretOf(p));
  }

  function potionCard(a, p, { editable = false } = {}) {
    const k = R.KINDS[p.kind];
    const gm = isGM();
    const left = num(p.usesLeft, k.uses);
    const facts = [
      ['Kind', k.label],
      p.radius ? ['Radius', p.radius] : null,
      p.duration ? ['Each application lasts', p.duration] : null,
      p.saveDC ? ['Saving throw DC', p.saveDC] : null,
      p.damage ? ['Damage', p.damage] : null,
      ['Made from', p.from],
      p.kind === 'ointment' ? ['Applications left', `${left} of 3`] : null,
    ].filter(Boolean);
    const secretWaiting = gm && (p.used || p.gone) && !p.secret && secretOf(p);
    return `<article class="ap-card ${p.flawed ? 'ap-flawed' : ''} ${p.useless ? 'ap-useless' : ''}" id="apP-${esc(p.id)}">
      <div class="ap-card-pic">${bottleSVG(p.kind, AFF_COLOUR[p.affinity] || '#7ac08a', p.name)}<span class="ap-ph-note">Placeholder art</span></div>
      <div class="ap-card-body">
        <h3>${esc(p.name)}</h3>
        <p class="ap-card-tags">${p.affinity ? affPill(p.affinity) : ''} ${p.rarest ? pill(p.rarest) : ''} ${p.flawed ? pill('Flawed', 'warn') : ''} ${p.useless ? pill('Useless mixture', 'warn') : ''}</p>
        <p class="ap-effect">${esc(p.effect || 'No effect written.')}</p>
        <dl class="ap-facts">${facts.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>
        <p class="ap-soft">${esc(k.how)}</p>
        ${p.secret ? `<div class="ap-secret ${p.secretSeen || gm ? 'open' : ''}">${p.secretSeen || gm ? `<b>Revealed by your GM</b><p>${esc(p.secret)}</p>` : `<button type="button" class="ap-cardback" data-act="secret-flip" data-id="${esc(p.id)}"><span aria-hidden="true">✦</span>Your GM has turned something over<small>Tap to see</small></button>`}</div>` : ''}
        ${gm && secretOf(p) && !p.secret ? `<div class="ap-gm-secret">${gmTag} <b>Hidden effect</b> (the player can’t see this): ${esc(secretOf(p))}${secretWaiting ? `<br><button type="button" class="btn small" data-act="secret-reveal" data-id="${esc(p.id)}">It was used: reveal it to the player</button>` : '<br><span class="ap-soft">You can reveal it once it’s used.</span>'}</div>` : ''}
        ${
          editable && !p.gone
            ? `<div class="ap-actions">
                ${p.kind === 'ointment' ? twoTap(`use:${p.id}`, 'Use one application', 'Tap again: use one', 'btn small') : twoTap(`use:${p.id}`, p.kind === 'throw' ? 'Throw it' : 'Drink it', 'Tap again: it’s used up', 'btn small')}
                <button type="button" class="btn ghost small" data-act="pdf" data-id="${esc(p.id)}">Download PDF</button>
                ${state.lock === 'gm' ? '' : '<a class="btn ghost small" href="#/market">Trade</a>'}
              </div><p class="ap-soft" id="apPdfMsg-${esc(p.id)}" aria-live="polite"></p>`
            : ''
        }
      </div>
    </article>`;
  }

  // ----- The Diary -----
  function diaryPage(a) {
    const rows = a.diary.filter((d) => !d.gone).slice().reverse();
    return `${crumb()}
    <section class="room-section ap-diary-page">
      <h2>The Diary</h2>
      <p class="ap-soft">Each brew, use and change writes a line here. Add your own notes too, like Zoltan’s field journal.</p>
      ${area('apDiaryNew', 'Write a note', '', { ph: 'What the brew did, how it tasted, who complained…' })}
      <button type="button" class="btn small" data-act="diary-add">Add to the diary</button>
      ${
        rows.length
          ? `<ol class="ap-diary">${rows
              .map(
                (d) => `<li class="${d.kind === 'note' ? 'ap-note' : ''}"><time>${esc(new Date(d.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }))}</time><p>${esc(d.text)}</p>
                ${d.kind === 'note' ? twoTap(`diary-gone:${d.id}`, 'Remove', 'Tap again to remove') : ''}</li>`
              )
              .join('')}</ol>`
          : '<p class="ap-soft">Nothing written yet.</p>'
      }
    </section>`;
  }

  // ----- The Brewing Table -----
  function tablePage(a) {
    const b = curBrew();
    if (b) return brewView(a, b);
    const used = a.brews.filter((x) => x.status === 'brewing' || x.status === 'rolled').length;
    return `${crumb()}
    <section class="room-section">
      <h2>The Brewing Table</h2>
      <p>Choose what you’re making, fill the pot from your satchel and pick a binder. The app works out the rules, your GM agrees the effect, then you brew.</p>
      <button type="button" class="btn" data-act="brew-new">Make a new brew</button>
      ${
        a.brews.length
          ? `<h3>Your brews</h3><ul class="ap-projects">${a.brews.map((x) => `<li><button type="button" class="ap-proj" data-act="open-brew" data-id="${esc(x.id)}"><b>${esc(brewLabel(x))}</b><span class="ap-chip ap-chip-${esc(x.status)}">${esc(statusOf(a, x))}</span></button></li>`).join('')}</ul>
             <p class="ap-soft">Your station brews ${plural(R.slots(a.station), 'potion')} at once (${used} in use).</p>`
          : ''
      }
      ${
        a.shelf.length
          ? `<h3>Set aside</h3><ul class="ap-projects">${a.shelf.map((x) => `<li class="ap-shelf"><span><b>${esc(brewLabel(x))}</b> <span class="ap-soft">set aside ${esc(new Date(x.shelvedAt || Date.now()).toLocaleDateString())}</span></span><button type="button" class="btn ghost small" data-act="brew-back" data-id="${esc(x.id)}">Bring back</button></li>`).join('')}</ul>`
          : ''
      }
    </section>
    ${exampleHTML()}`;
  }
  function exampleHTML() {
    return `<details class="room-section ap-fold"><summary>Worked recipes from the book</summary>
      <ul class="ap-list">
        <li><span><b>Scorched Winter Flask</b>: 1 Charpod (Fire), 1 Frostpod (Cold), Frostfire Gel. Throwable, DC 15, 24 hours. Fire and Cold clash, so both roll Harmony.</span></li>
        <li><span><b>Serene Mind Draught</b>: 1 Mindleaf (Psychic), 1 Snowmoss (Cold), Spring Water. Drinkable, DC 15, 24 hours. No clash.</span></li>
        <li><span><b>Fire-Ice Stonecoat</b>: Volcanthistle (Fire), Hoarfrost Petal (Cold), Pebblethorn (Earth), Mithbark Oil. Ointment, DC 20, 32 hours.</span></li>
      </ul>
      <p class="ap-soft">Examples, not fixed formulae. Your GM decides the exact blend.</p>
      ${card.cardHTML(sample.SAMPLE_PREPARATION).replace(/<div class="card-actions">[\s\S]*?<\/div>/, '')}
    </details>`;
  }

  function brewView(a, b) {
    const c = calc(a, b);
    const gm = isGM();
    let body = '';
    if (b.status === 'draft') body = (gm ? gmDraftBox(a, b) : '') + wizard(a, b, c);
    else if (b.status === 'withGM') body = gm ? gmScreen(a, b, c) : waitingHTML(a, b, c);
    else if (b.status === 'approved') body = (gm ? gmScreen(a, b, c) : agreedHTML(a, b, c)) + startPanel(a, b, c);
    else if (b.status === 'brewing') body = agreedHTML(a, b, c) + brewingPanel(a, b, c);
    else if (b.status === 'rolled') body = resultPanel(a, b, c);
    return `${crumb('All brews', 'table')}
      <div class="ap-status"><span class="ap-chip ap-chip-${esc(b.status)}">${esc(statusOf(a, b))}</span><b>${esc(brewLabel(b))}</b></div>
      ${body}`;
  }

  function gmDraftBox(a, b) {
    return `<section class="room-section ap-gm">
      <h2>${gmTag} Still the player’s draft</h2>
      <p>The player hasn’t sent this yet. You can set it up now: it moves to your GM screen, filled in from what’s here.</p>
      <button type="button" class="btn" data-act="gm-take">Set it up as GM now</button>
    </section>`;
  }

  // ----- Player: one step at a time -----
  function wizard(a, b, c) {
    const at = STEPS.findIndex(([k]) => k === b.step);
    const nav = `<ol class="ap-steps" aria-label="Steps">${STEPS.map(([k, l], i) => `<li><button type="button" data-act="step" data-step="${k}" ${i === at ? 'aria-current="step"' : ''} class="${i < at ? 'done' : ''}">${i + 1}. ${l}</button></li>`).join('')}</ol>`;
    const next = STEPS[at + 1]?.[0];
    const back = STEPS[at - 1]?.[0];
    const nextBack = `<div class="ap-nav">${back ? `<button type="button" class="btn ghost" data-act="step" data-step="${back}">Back</button>` : '<span></span>'}${next ? `<button type="button" class="btn" data-act="step" data-step="${next}">Next</button>` : ''}</div>`;
    const steps = { kind: stepKind, pot: stepPot, binder: stepBinder, aim: stepAim, harmony: stepHarmony, send: stepSend };
    return `${nav}<section class="room-section ap-step">${steps[b.step](a, b, c)}${nextBack}</section>`;
  }

  function stepKind(a, b) {
    return `<h2>What are you making?</h2>
      <div class="ap-kinds" role="group" aria-label="What you are making">
        ${Object.entries(R.KINDS)
          .map(([k, v]) => `<button type="button" class="ap-kind" data-act="kind" data-kind="${k}" aria-pressed="${b.kind === k}">${bottleSVG(k, '#c9a14a', v.label)}<b>${v.label}</b><span>${k === 'ointment' ? '3 applications' : 'One use'}</span></button>`)
          .join('')}
      </div>
      <p class="ap-soft">${esc(R.KINDS[b.kind].how)}</p>`;
  }

  function stepPot(a, b, c) {
    const names = [...new Set(live(a.herbs).map((r) => r.plant))].sort();
    const opts = names.map((n) => [n, `${n} (${R.plant(n)?.affinity}, ${free(a, 'herb', n, b.id) - b.pot.filter((x) => x === n).length} free)`]).filter((o) => free(a, 'herb', o[0], b.id) - b.pot.filter((x) => x === o[0]).length > 0);
    if (state.pick.herb && !opts.some(([v]) => v === state.pick.herb)) state.pick.herb = '';
    const full = b.pot.length >= 3;
    return `<h2>Fill the pot</h2>
      <p class="ap-soft">1 to 3 handfuls, from your satchel. Three handfuls make one stronger brew, not three bottles.</p>
      ${
        b.pot.length
          ? `<ol class="ap-pot">${b.pot
              .map((n, i) => {
                const p = R.plant(n);
                return `<li><span>${affPill(p?.affinity)} <b>${esc(n)}</b> <span class="ap-soft">${esc(p?.part)} · ${esc(p?.rarity)}</span></span><button type="button" class="btn ghost small" data-act="pot-del" data-i="${i}" aria-label="Take ${esc(n)} out">Take out</button></li>`;
              })
              .join('')}</ol>`
          : '<p>The pot is empty.</p>'
      }
      ${
        full
          ? '<p class="ap-ok">The pot is full: three handfuls is the most.</p>'
          : opts.length
            ? `<div class="ap-picker">${select('apPotHerb', 'Add a handful', state.pick.herb, [['', 'Choose from your satchel…'], ...opts], { attr: 'data-pick="herb"', redraw: false })}
               <button type="button" class="btn small" data-act="pot-add" ${state.pick.herb ? '' : 'disabled'}>Add to the pot</button></div>`
            : `<p class="ap-soft">${live(a.herbs).length ? 'Every herb you hold is already in a pot.' : 'Your satchel has no herbs yet.'}</p>`
      }
      <p><button type="button" class="btn ghost small" data-act="go-add" data-what="herb">Add herbs to my satchel</button></p>
      ${formulaBox(c)}`;
  }
  function formulaBox(c) {
    if (!c.f.hands.length) return '';
    const why = [`base 10`];
    if (c.f.repeats) why.push(`+2 for ${c.f.repeats === 1 ? 'a repeated handful' : `${c.f.repeats} repeated handfuls`}`);
    if (c.f.distinct.length > 1) why.push(`+5 for each new herb after the first (${c.f.distinct.length - 1})`);
    return `<div class="ap-checks">
      <p><b>Brewing DC ${c.f.dc}</b>, ${c.f.hours} hours. <span class="ap-soft">(${why.join(', ')})</span></p>
      ${c.cl.pairs.length ? `<p class="ap-warn">${c.cl.pairs.map(([x, y]) => `${esc(x)} (${esc(R.plant(x).affinity)}) and ${esc(y)} (${esc(R.plant(y).affinity)})`).join('; ')} oppose each other, so you’ll roll Harmony.</p>` : c.f.distinct.length > 1 ? '<p class="ap-ok">No opposed herbs: no Harmony roll needed.</p>' : ''}
    </div>`;
  }

  function stepBinder(a, b, c) {
    const rows = [...new Set(live(a.binders).map((r) => r.binder))].filter((n) => R.binder(n)?.kind === b.kind);
    const opts = rows.map((n) => [n, `${n} (${free(a, 'binder', n, b.id)} free)`]).filter((o) => free(a, 'binder', o[0], b.id) > 0 || o[0] === b.binder);
    const bd = c.bd;
    return `<h2>Choose the binder</h2>
      <p class="ap-soft">Exactly one. For a ${esc(R.KINDS[b.kind].label.toLowerCase())} it must be a ${esc(R.KINDS[b.kind].short.toLowerCase())} binder.</p>
      ${
        opts.length
          ? select('apBinder', 'Binder from your satchel', b.binder, [['', 'Choose…'], ...opts], { bind: 'b.binder' })
          : `<p class="ap-warn">You have no ${esc(R.KINDS[b.kind].short.toLowerCase())} binders free.</p>`
      }
      ${bd && bd.kind !== b.kind ? `<p class="ap-warn">${esc(bd.name)} is a ${esc(R.KINDS[bd.kind].short.toLowerCase())} binder.</p>` : ''}
      ${
        bd
          ? `<div class="ap-checks"><p><b>${esc(bd.name)}</b> ${pill(bd.rarity)}: ${esc(bd.traits)}</p>
             ${bd.radius ? `<p>Radius: <b>${esc(bd.radius)}</b></p>` : ''}${bd.duration ? `<p>Each application lasts <b>${esc(bd.duration)}</b>.</p>` : ''}
             <p class="${c.aligned ? 'ap-ok' : 'ap-soft'}">${c.aligned ? `Matches the ${esc(bd.affinity.filter((x) => c.herbs.some((h) => h.affinity === x)).join(' and '))} in your pot: it can tint the theme, and if you roll Harmony it may shift one die by 1d4.` : bd.affinity.length ? `Leans ${esc(bd.affinity.join(' / '))}, which isn’t in your pot. That’s fine: it just flavours the result.` : 'A neutral binder: it adds no affinity.'}</p>
             <p class="ap-soft">A binder never causes a Harmony roll by itself.</p></div>`
          : ''
      }
      <p><button type="button" class="btn ghost small" data-act="go-add" data-what="binder">Add binders to my satchel</button></p>`;
  }

  function prediction(b, c) {
    return `<ul class="ap-predict">${c.herbs
      .map((p) => {
        const hr = c.h.rows.find((r) => r.herb === p.name);
        return `<li>${affPill(p.affinity)} <b>${esc(p.name)}</b>${b.pot.filter((x) => x === p.name).length > 1 ? ` × ${b.pot.filter((x) => x === p.name).length}` : ''}${hr?.band ? ` ${pill(R.HARMONY[hr.band].title, hr.band)}` : ''}
          <p>${esc(p.effect)}</p>
          ${R.meantForOther(p.effect, b.kind) ? `<p class="ap-warn">The book writes this for ${esc(R.kindWords(R.writtenFor(p.effect)))}, not ${b.kind === 'ointment' ? 'an ointment' : `a ${esc(R.KINDS[b.kind].short.toLowerCase())} potion`}. It isn’t copied into this brew’s effect. Your GM decides what it does here.</p>` : ''}
          <details><summary>What ${esc(p.affinity)} herbs can do in ${b.kind === 'ointment' ? 'an ointment' : `a ${R.KINDS[b.kind].short.toLowerCase()}`}</summary><ul>${(GUIDE[p.affinity]?.[b.kind] || []).map((g) => `<li>${esc(g)}</li>`).join('')}</ul></details></li>`;
      })
      .join('')}</ul>
      <dl class="ap-facts">
        ${c.def.saveDC ? `<div><dt>Save DC if it needs one</dt><dd>${c.def.saveDC} (rarest herb: ${esc(c.def.rarest)})</dd></div>` : ''}
        ${b.kind === 'throw' && c.def.damage ? `<div><dt>Damage if none is printed</dt><dd>${esc(c.def.damage)}, half on a save</dd></div>` : ''}
        ${c.def.radius ? `<div><dt>Radius</dt><dd>${esc(c.def.radius)}</dd></div>` : ''}
        ${c.def.duration ? `<div><dt>Each application</dt><dd>${esc(c.def.duration)}</dd></div>` : ''}
        ${c.def.saves.length ? `<div><dt>Save ability</dt><dd>${esc(c.def.saves.join('; '))}</dd></div>` : ''}
      </dl>`;
  }

  function stepAim(a, b, c) {
    return `<h2>What will it do?</h2>
      ${c.herbs.length ? `<p class="ap-soft">From the book: each herb’s reliable effect, and ideas for this kind of brew.</p>${prediction(b, c)}` : '<p class="ap-warn">Put something in the pot first.</p>'}
      ${field('apBName', 'Name (optional)', b.name, { bind: 'b.name', ph: brewLabel({ ...b, name: '' }) })}
      ${area('apBHope', 'What are you aiming for?', b.hope, { bind: 'b.hope', ph: 'A draught that keeps the cold out on the mountain pass.', hint: 'Your GM turns this into the final effect. Or leave it blank to experiment and see what you get.' })}`;
  }

  function stepHarmony(a, b, c) {
    if (!c.h.needed) {
      return `<h2>Harmony</h2>
        <p class="ap-ok">No Harmony roll needed.</p>
        <p>${c.f.distinct.length > 1 ? 'None of these herbs oppose each other, so each simply adds its effect.' : 'There’s only one herb in the pot, so nothing can clash.'}</p>
        ${opposedList()}`;
    }
    const h = c.h;
    const prof = num(b.harm.prof);
    return `<h2>Harmony</h2>
      <p class="ap-why">${c.cl.pairs.map(([x, y]) => `${esc(R.plant(x).affinity)} and ${esc(R.plant(y).affinity)}`).join(', ')} oppose each other, so each clashing herb rolls <b>1d20</b>. Herbs that don’t clash just add their effect.</p>
      <div class="ap-harm">
        ${h.rows
          .map(
            (r) => `<div class="ap-harm-row">
          <h3>${affPill(R.plant(r.herb).affinity)} ${esc(r.herb)}</h3>
          <div class="ap-row">
            ${field(`apH${r.herb.replace(/\W/g, '')}`, 'Your d20', b.harm.rolls[r.herb] ?? '', { type: 'number', bind: `b.harm.rolls.${r.herb}`, min: 1, max: 20, redraw: true })}
            ${prof > 0 ? field(`apS${r.herb.replace(/\W/g, '')}`, 'Proficiency shift', b.harm.shifts[r.herb] ?? '', { type: 'number', bind: `b.harm.shifts.${r.herb}`, min: -prof, max: prof, redraw: true }) : ''}
          </div>
          ${r.band ? `<p class="ap-band ap-band-${r.band}">${r.adjusted !== r.die ? `${r.die} → ${r.adjusted}: ` : `${r.die}: `}<b>${R.HARMONY[r.band].title}.</b> ${esc(R.HARMONY[r.band].text)}</p>` : ''}
        </div>`
          )
          .join('')}
      </div>
      <details class="ap-add" ${prof || c.aligned ? 'open' : ''}><summary>Adjust the dice</summary>
        ${field('apProf', 'Proficient with Alchemist’s Supplies? Your proficiency bonus', b.harm.prof, { type: 'number', bind: 'b.harm.prof', min: 0, max: 6, redraw: true, hint: 'Share it out as ups and downs across the Harmony dice. The total size can’t be more than your bonus.' })}
        ${prof ? `<p class="${h.profOK ? 'ap-soft' : 'ap-warn'}">${h.used} of ${prof} used.</p>` : ''}
        ${
          c.aligned
            ? `<p>Your binder (${esc(b.binder)}) matches a herb here, so it may shift <b>one</b> die by 1d4.</p>
               <div class="ap-row">
                 ${select('apD4h', 'Which die', b.harm.d4herb, [['', 'Not used'], ...h.rows.map((r) => r.herb)], { bind: 'b.harm.d4herb' })}
                 ${b.harm.d4herb ? field('apD4', 'Your d4', b.harm.d4, { type: 'number', bind: 'b.harm.d4', min: 1, max: 4, redraw: true }) : ''}
                 ${b.harm.d4herb ? select('apD4d', 'Up or down', b.harm.d4dir, [['+', 'Up'], ['-', 'Down']], { bind: 'b.harm.d4dir' }) : ''}
               </div>`
            : `<p class="ap-soft">Only a binder that matches a herb’s affinity can add a d4${b.binder ? `; ${esc(b.binder)} doesn’t` : ''}.</p>`
        }
      </details>
      ${harmonySummary(c)}`;
  }
  function harmonySummary(c) {
    const h = c.h;
    if (!h.needed || !h.complete) return '';
    const lines = [];
    if (h.allLost) lines.push('<p class="ap-warn">Every herb was Lost: a useless mixture, unless your GM chooses something stranger.</p>');
    else if (h.tie) lines.push('<p class="ap-ok">Two herbs are equally Dominant: your GM may allow an extraordinary blend of both.</p>');
    else if (h.lead) lines.push(`<p><b>${esc(h.lead)}</b> leads the brew.</p>`);
    if (h.reward) lines.push('<p class="ap-ok">Perfect harmony: every clashing herb Harmonised. Your GM may give you advantage on the brewing check.</p>');
    return `<div class="ap-checks">${lines.join('')}</div>`;
  }
  const opposedList = () => `<details class="ap-add"><summary>Which affinities oppose?</summary><p class="ap-soft">${R.OPPOSED.map(([x, y]) => `${x}–${y}`).join(', ')}. Poison has no opposite.</p></details>`;

  function summary(a, b, c) {
    return `<dl class="ap-summary">
      <div><dt>Making</dt><dd>${esc(R.KINDS[b.kind].label)}</dd></div>
      <div><dt>In the pot</dt><dd>${b.pot.length ? b.pot.map((n) => `${esc(n)} (${esc(R.plant(n)?.affinity)})`).join('<br>') : '<i>Nothing yet</i>'}</dd></div>
      <div><dt>Binder</dt><dd>${b.binder ? esc(b.binder) : '<i>None chosen</i>'}</dd></div>
      <div><dt>Rules</dt><dd>${c.f.dc != null ? `DC ${c.f.dc} · ${c.f.hours} hours` : '<i>Pot is empty</i>'}</dd></div>
      <div><dt>Harmony</dt><dd>${!c.h.needed ? 'Not needed' : c.h.complete ? c.h.rows.map((r) => `${esc(r.herb)}: ${r.adjusted} ${R.HARMONY[r.band].title}`).join('<br>') : '<i>Not rolled yet</i>'}</dd></div>
      <div><dt>Their words</dt><dd>${b.hope ? `“${esc(b.hope)}”` : '<i>Experimenting: nothing written</i>'}</dd></div>
    </dl>`;
  }

  function stepSend(a, b, c) {
    return `<h2>Check and send</h2>
      ${summary(a, b, c)}
      ${c.problems.length ? `<div class="ap-checks"><p class="ap-warn">Before you can send it:</p><ul>${c.problems.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>` : '<p class="ap-ok">Everything is ready. Your herbs and binder are set aside for this brew.</p>'}
      <div class="ap-actions"><button type="button" class="btn" data-act="brew-send" ${c.problems.length ? 'disabled' : ''}>Ask my GM</button></div>
      ${linkHelp()}
      <p class="ap-aside">${twoTap(`brew-drop:${b.id}`, 'Set this brew aside', 'Tap again to set it aside')} <span class="ap-soft">Its herbs go back to your satchel. You can bring it back.</span></p>`;
  }

  function waitingHTML(a, b, c) {
    return `<section class="room-section ap-wait"><h2>${b.gm.later ? 'Your GM will look at this later' : 'Waiting for your GM'}</h2>
      <p>Your brew is saved and its ingredients are set aside. Your GM agrees what it does before you start brewing.</p>
      ${summary(a, b, c)}
      ${b.gm.note ? `<p><b>From your GM:</b> ${esc(b.gm.note)}</p>` : ''}
      ${linkHelp()}
      <p><button type="button" class="btn ghost small" data-act="brew-edit">Change my brew</button></p>
    </section>`;
  }

  function agreedHTML(a, b, c) {
    const g = b.gm;
    return `<section class="room-section"><h2>The agreed brew</h2>
      ${readout('Name', brewLabel(b))}
      <div class="ap-agreed"><b>What it does</b><p>${esc(g.effect || 'Your GM didn’t write an effect.')}</p></div>
      ${g.saveDC ? readout('Saving throw DC', g.saveDC) : ''}${g.damage ? readout('Damage', g.damage) : ''}${g.radius ? readout('Radius', g.radius) : ''}${g.duration ? readout('Each application', g.duration) : ''}
      ${readout('Brewing check', `DC ${c.f.dc}${g.advantage ? ', with advantage' : ''}`)}${readout('Time', `${c.f.hours} hours`)}
      ${g.note ? `<p><b>From your GM:</b> ${esc(g.note)}</p>` : ''}
    </section>`;
  }

  // ----- GM: decisions, not paperwork -----
  // The GM screen arrives filled in, but only with what fits this brew:
  // - herbs whose printed text is written for another kind of brew are not copied in (the GM sees them, flagged);
  // - Lost herbs add nothing; the player's aim stays in the request, not on the player's card;
  // - a save DC only when the copied text calls for a save, or for a throwable flask;
  // - if the player changes the brew after the GM looked, it is filled in again from the new brew.
  const brewKey = (b, c) => JSON.stringify([b.kind, [...b.pot].sort(), b.binder, c.h.rows.map((r) => [r.herb, r.band])]);
  function gmPrefill(b, c) {
    const g = b.gm;
    const key = brewKey(b, c);
    if (g.prefilled && g.prefillKey === key) return;
    if (g.prefilled && !g.prefillKey) {
      // Filled in before this fix: keep whatever the GM already has.
      g.prefillKey = key;
      return;
    }
    if (g.prefilled) {
      // The brew changed: start again from the new brew, so nothing from the old pot carries over.
      Object.assign(g, { name: '', effect: '', saveDC: '', damage: '', radius: '', duration: '' });
      g.refilled = true;
    }
    const parts = usable(b, c).map((p) => `${p.name}: ${p.effect}`);
    g.name = g.name || b.name || brewLabel(b);
    g.effect = g.effect || parts.join('\n');
    const wantsSave = b.kind === 'throw' || parts.some((t) => /\bsave\b/i.test(t));
    g.saveDC = g.saveDC || (wantsSave && c.def.saveDC ? String(c.def.saveDC) : '');
    g.damage = g.damage || (b.kind === 'throw' && c.def.damage ? `${c.def.damage} (if no damage is printed)` : '');
    g.radius = g.radius || c.def.radius;
    g.duration = g.duration || c.def.duration;
    g.prefilled = true;
    g.prefillKey = key;
  }
  // Herbs that still work in this brew and whose printed text suits this kind of brew.
  function usable(b, c) {
    const lost = new Set(c.h.rows.filter((r) => r.band === 'lost').map((r) => r.herb));
    return c.herbs.filter((p) => !lost.has(p.name) && !R.meantForOther(p.effect, b.kind));
  }
  function gmScreen(a, b, c) {
    gmPrefill(b, c);
    const g = b.gm;
    const lab = a.station.kind === 'lab';
    return `
    <section class="room-section ap-gm">
      <h2>${gmTag} The request</h2>
      ${summary(a, b, c)}
      ${formulaBox(c)}${harmonySummary(c)}
    </section>
    <section class="room-section ap-gm">
      <h2>${gmTag} What the book says</h2>
      ${prediction(b, c)}
      <p class="ap-soft">Durations where nothing is printed: ${esc(R.DURATIONS)} Strong one-use brews are allowed: balance by rarity, time and quantity.</p>
    </section>
    <section class="room-section ap-gm">
      <h2>${gmTag} The brew the player gets</h2>
      ${field('apGName', 'Name', g.name, { bind: 'b.gm.name' })}
      ${g.refilled ? '<p class="ap-warn">The player changed this brew since you last looked, so these boxes were filled in again from the new brew.</p>' : ''}
      ${b.hope ? `<p><b>The player is aiming for:</b> “${esc(b.hope)}”</p>` : ''}
      ${area('apGEffect', 'What it does (the player sees this)', g.effect, { bind: 'b.gm.effect', hint: 'Filled in only from herb effects the book writes for this kind of brew. Edit it into the final effect. Nothing is invented for you.' })}
      <div class="ap-row">
        ${field('apGSave', 'Saving throw DC', g.saveDC, { bind: 'b.gm.saveDC', ph: 'None' })}
        ${b.kind === 'throw' ? field('apGDmg', 'Damage', g.damage, { bind: 'b.gm.damage', ph: 'None' }) : ''}
      </div>
      <div class="ap-row">
        ${b.kind === 'throw' ? field('apGRad', 'Radius', g.radius, { bind: 'b.gm.radius' }) : ''}
        ${b.kind === 'ointment' ? field('apGDur', 'Each application lasts', g.duration, { bind: 'b.gm.duration' }) : ''}
      </div>
      ${check('apGAdv', `Advantage on the brewing check${c.h.reward ? ' (perfect harmony: the book says you may)' : lab ? ' (a well-equipped lab: the book says you may)' : ''}`, g.advantage, { bind: 'b.gm.advantage' })}
      ${area('apGSecret', 'Hidden effect (only you see this)', state.hidden.secrets?.[`brew-${b.id}`] || '', { bind: `h.secrets.brew-${b.id}`, ph: 'Optional. A surprise that turns over when the brew is used.', hint: 'Kept in your own notes. The player never receives it until you reveal it, after the brew is used.' })}
      ${area('apGNote', 'Note to the player (they see this)', g.note, { bind: 'b.gm.note', ph: 'Anything they should know…' })}
      ${
        b.status === 'withGM'
          ? `<div class="ap-actions"><button type="button" class="btn" data-act="gm-approve">Approve: ready to brew</button>
             <button type="button" class="btn ghost" data-act="gm-later">Review later</button>
             <button type="button" class="btn ghost small" data-act="gm-back">Send back to the player</button></div>`
          : '<p class="ap-soft">Approved. You can still change things until brewing starts.</p><button type="button" class="btn ghost small" data-act="gm-unapprove">Take back the approval</button>'
      }
    </section>`;
  }

  function linkHelp() {
    if (!online) return '<p class="ap-soft">On this phone: hand it to your GM, who switches to <b>GM</b> at the top.</p>';
    if (online.lock === 'player') return `<p class="ap-soft">Your GM, <b>${esc(online.gmName)}</b>, finds this in their players’ list at the top of the Apothecaria. Or show them this QR to open it now.</p><button type="button" class="btn ghost small" data-act="show-open-qr">Show my GM a QR</button><div id="apQrBox"></div>`;
    if (online.lock === 'gm') return '';
    return `<p class="ap-soft">Link your GM first: tap their name, or show them a QR code. Then they can approve your brews.</p><button type="button" class="btn small" data-act="link-gm">Link to my GM</button><div id="apQrBox"></div>`;
  }

  // ----- Start brewing, then tick off the hours -----
  function startPanel(a, b, c) {
    const busy = a.brews.filter((x) => x.status === 'brewing' || x.status === 'rolled').length;
    const slots = R.slots(a.station);
    const problems = [...c.short];
    if (!slots) problems.push('You need a station first (Your station, on the front door).');
    else if (busy >= slots) problems.push(`Your station is full: ${plural(busy, 'brew')} on the go, room for ${slots}.`);
    return `<section class="room-section">
      <h2>Start brewing</h2>
      <p>Starting uses up the herbs and the binder, whatever the result.</p>
      ${problems.length ? `<ul class="ap-warn">${problems.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
      ${twoTap(`brew-start:${b.id}`, 'Start brewing', 'Tap again: use the ingredients and start', 'btn', problems.length ? 'disabled' : '')}
    </section>`;
  }
  function brewingPanel(a, b, c) {
    const hrs = c.f.hours;
    const done = num(b.hoursDone);
    const g = b.gm;
    if (done < hrs) {
      return `<section class="room-section">
        <h2>Brewing</h2>
        <div class="ap-meter" role="progressbar" aria-valuemin="0" aria-valuemax="${hrs}" aria-valuenow="${done}" aria-label="Hours brewed"><span style="width:${Math.round((done / hrs) * 100)}%"></span></div>
        <p class="ap-center"><b>${done} of ${hrs} hours</b></p>
        <p class="ap-soft">Downtime, ticked off as it passes at the table. It can pause between sessions; it doesn’t need constant attention.</p>
        <div class="ap-actions">
          <button type="button" class="btn small" data-act="hours" data-n="1">+1 hour</button>
          <button type="button" class="btn small" data-act="hours" data-n="8">+8 hours</button>
          <button type="button" class="btn small" data-act="hours" data-n="${hrs - done}">Finish the time</button>
          ${done ? '<button type="button" class="btn ghost small" data-act="hours" data-n="-1">−1</button>' : ''}
        </div>
      </section>`;
    }
    const res = R.brewCheck({ d1: b.check.d1, d2: b.check.d2, mod: b.check.mod, advantage: g.advantage, dc: c.f.dc });
    return `<section class="room-section">
      <h2>The brewing check</h2>
      <p class="ap-why">Intelligence check, plus your proficiency bonus once if you’re proficient in Arcana, Nature, Alchemist’s Supplies or the Herbalism Kit (or a Wisdom check with Medicine). DC <b>${c.f.dc}</b>. ${g.advantage ? 'Your GM gave you <b>advantage</b>: roll two d20 and keep the higher.' : ''} A natural 1 has no special effect.</p>
      <div class="ap-row ap-dice">
        ${field('apC1', g.advantage ? 'First d20' : 'Your d20', b.check.d1, { type: 'number', bind: 'b.check.d1', min: 1, max: 20, redraw: true })}
        ${g.advantage ? field('apC2', 'Second d20', b.check.d2, { type: 'number', bind: 'b.check.d2', min: 1, max: 20, redraw: true }) : ''}
        ${field('apCM', 'Your bonus', b.check.mod, { type: 'number', bind: 'b.check.mod', redraw: true })}
      </div>
      ${res.complete ? `<p class="ap-sum">${g.advantage ? `Kept ${res.kept} · ` : ''}Total <b>${res.total}</b> against DC ${c.f.dc} (${sign(res.margin)})</p><p class="ap-center"><b>${esc(R.BANDS[res.band].title)}</b></p>` : ''}
      <button type="button" class="btn" data-act="brew-roll" ${res.complete ? '' : 'disabled'}>Lock in the result</button>
    </section>`;
  }

  // ----- After the dice -----
  function resultPanel(a, b, c) {
    const r = b.result;
    const gm = isGM();
    const o = R.BANDS[r.band];
    let body = `<div class="ap-outcome ap-o-${esc(r.band)}"><h3>${esc(o.title)}</h3><p>Total ${r.total} against DC ${r.dc} (${sign(r.margin)}). ${esc(o.text)}</p></div>`;
    let ready = true;
    let button = 'Bottle it';
    if (r.band === 'success') {
      if (r.nat20) body += `<p class="ap-ok">A natural 20! It may come with a memorable flourish.</p>${gm ? check('apSplit', `${gmTag} Divide it into two portions (the book allows this on a natural 20)`, b.gm.split, { bind: 'b.gm.split' }) : b.gm.split ? '<p>Your GM is dividing it into two portions.</p>' : ''}`;
      body += `<div class="ap-agreed"><b>${esc(brewLabel(b))}</b><p>${esc(b.gm.effect)}</p></div>`;
    } else if (r.band === 'flawed') {
      if (gm) body += area('apGFlaw', `${gmTag} How it’s flawed (the player sees this)`, b.gm.flawText, { bind: 'b.gm.flawText', ph: 'Shorter duration, less potent, or a minor side effect. It must still do something meaningful.', hint: `The agreed effect was: ${esc(b.gm.effect)}` });
      else body += b.gm.flawText ? `<div class="ap-agreed"><b>Your GM says</b><p>${esc(b.gm.flawText)}</p></div>` : '<p class="ap-wait-note">Waiting for your GM to say how it’s weaker.</p>';
      ready = Boolean(b.gm.flawText.trim());
    } else {
      const table = r.band === 'useless' ? USELESS : MISHAP;
      const entry = validDie(b.d100, 100) ? table[num(b.d100) - 1] : '';
      body += `<p class="ap-why">Roll a d100 on the ${r.band === 'useless' ? 'Useless Potion' : 'Magical Mishap'} table and type it in. Your GM can always choose something more fitting.</p>
        ${field('apD100', 'Your d100', b.d100, { type: 'number', bind: 'b.d100', min: 1, max: 100, redraw: true })}
        ${entry ? `<div class="ap-agreed"><b>${num(b.d100)}.</b><p>${esc(entry)}</p></div>` : ''}
        ${gm ? area('apGOver', `${gmTag} Something more fitting instead (optional)`, b.gm.override, { bind: 'b.gm.override' }) : b.gm.override ? `<div class="ap-agreed"><b>Your GM chose instead</b><p>${esc(b.gm.override)}</p></div>` : ''}`;
      ready = Boolean(entry || b.gm.override.trim());
      if (r.band === 'mishap') button = 'Close the brew';
      if (r.band === 'mishap') body = `<div class="ap-mishap-art">${pic(MISHAP_ART, 'A brew bursting in a cloud of coloured smoke')}</div>` + body + '<p class="ap-soft">A mishap happens straight away: nothing is bottled.</p>';
    }
    return `<section class="room-section">
      <h2>The result</h2>
      ${body}
      ${!ready && gm ? '<p class="ap-soft">Fill this in to finish.</p>' : ''}
      <div class="ap-actions"><button type="button" class="btn" data-act="brew-finish" ${ready ? '' : 'disabled'}>${button}</button></div>
      ${gm ? '<button type="button" class="btn ghost small" data-act="brew-unroll">Unlock the roll</button>' : ''}
    </section>`;
  }

  function bottle(a, b) {
    const c = calc(a, b);
    const r = b.result;
    const g = b.gm;
    if (r.band === 'mishap') {
      log(a, `${brewLabel(b)}: magical mishap. ${g.override.trim() || MISHAP[num(b.d100) - 1]}`);
      return null;
    }
    const useless = r.band === 'useless';
    const effect = r.band === 'flawed' ? g.flawText.trim() : useless ? g.override.trim() || USELESS[num(b.d100) - 1] : g.effect;
    const potion = {
      id: uid(),
      name: brewLabel(b),
      kind: b.kind,
      affinity: c.mainAff,
      rarest: c.def.rarest,
      effect,
      saveDC: useless ? '' : g.saveDC,
      damage: useless ? '' : b.kind === 'throw' ? g.damage : '',
      radius: b.kind === 'throw' ? g.radius || c.def.radius : '',
      duration: b.kind === 'ointment' ? g.duration || c.def.duration : '',
      from: [...b.pot, b.binder].join(', '),
      usesLeft: R.KINDS[b.kind].uses,
      flawed: r.band === 'flawed',
      useless,
      brewId: b.id,
      at: today(),
    };
    const out = [potion];
    if (r.band === 'success' && r.nat20 && g.split) out.push({ ...potion, id: uid(), name: `${potion.name} (second portion)` });
    a.potions.push(...out);
    log(a, `Bottled ${potion.name} (${R.KINDS[b.kind].short.toLowerCase()}${out.length > 1 ? ', two portions' : ''}): ${R.BANDS[r.band].title.toLowerCase()}, ${r.total} against DC ${r.dc}.`);
    return potion;
  }

  // ----- Friend view: read only -----
  function friendHTML(a) {
    return `<header class="room-hero"><div class="ap-shelf" aria-hidden="true">${['#3fa36b', '#c9a14a', '#7a5ab8', '#c0563a', '#3a8fb8'].map((c) => `<span style="--c:${c}"></span>`).join('')}</div><h1>${esc(a?.name || 'An apothecary')}</h1><p>${esc(online.ownerName)}’s brews · read only</p></header>
      <div class="room-body"><section class="room-section"><h2>Brews</h2>${a ? a.potions.filter((p) => !p.gone).map((p) => potionCard(a, p)).join('') || '<p class="ap-soft">None yet.</p>' : '<p>Nothing yet.</p>'}</section></div>`;
  }

  const VIEWS = { home: homeHTML, station: stationPage, satchel: satchelPage, diary: diaryPage, table: tablePage };

  function draw() {
    if (!host.isConnected) return stopWatching();
    if (online?.lock === 'friend') {
      host.innerHTML = friendHTML(state.a);
      return;
    }
    const a = state.a;
    const y = window.scrollY;
    const view = VIEWS[state.view] ? state.view : 'home';
    const body = !a ? startHTML() + exampleHTML() : VIEWS[view](a);
    const small = a && view !== 'home';
    host.dataset.view = view; // picks the background picture (apothecaria.css)
    host.innerHTML = `
      <header class="room-hero ${small ? 'ap-hero-small' : ''}">
        ${small ? '' : `<div class="ap-shelf" aria-hidden="true">${['#3fa36b', '#c9a14a', '#7a5ab8', '#c0563a', '#3a8fb8'].map((c) => `<span style="--c:${c}"></span>`).join('')}</div>`}
        <h1>Ampersand's Apothecaria</h1>
        <p>${a ? `${esc(a.name || 'Your apothecary')} · ${esc(stationName(a.station))}` : 'Brew from what you gather, keep it in your satchel, note what happened.'}</p>
      </header>
      ${roleBar()}
      <div class="room-body">
        ${notice ? `<p class="ap-banner" role="status">${esc(notice)}</p>` : ''}
        ${body}
        ${footNote()}
      </div>`;
    window.scrollTo(0, y);
    if (state.flash) {
      const el = host.querySelector(state.flash === 'herb' ? '#apAddHerb' : state.flash === 'binder' ? '#apAddBinder' : `#apP-${state.flash}`);
      el?.scrollIntoView({ block: 'start' });
      state.flash = '';
    }
  }

  // ----- Data binding -----
  function setBound(path, value) {
    const parts = path.split('.');
    let obj;
    if (parts[0] === 'a') obj = state.a;
    else if (parts[0] === 'h') obj = state.hidden;
    else if (parts[0] === 'b') obj = curBrew();
    else if (parts[0] === 'herb' || parts[0] === 'binder') {
      obj = (parts[0] === 'herb' ? state.a.herbs : state.a.binders).find((r) => r.id === parts[1]);
      parts.splice(0, 1);
    }
    if (!obj) return;
    // Herb names can hold spaces and apostrophes but never dots, so splitting on dots is safe.
    for (let i = 1; i < parts.length - 1; i++) {
      const k = parts[i];
      if (obj[k] == null || typeof obj[k] !== 'object') obj[k] = {};
      obj = obj[k];
    }
    obj[parts[parts.length - 1]] = value;
  }
  function valueOf(el) {
    if (el.type === 'checkbox') return el.checked;
    if (el.hasAttribute('data-num')) return el.value === '' ? '' : Number(el.value);
    return el.value;
  }
  const isQty = (bind) => /^(herb|binder)\.[^.]+\.qty$/.test(bind);
  host.addEventListener('input', (e) => {
    const el = e.target.closest('[data-bind]');
    if (!el || el.type === 'checkbox' || el.tagName === 'SELECT' || isQty(el.dataset.bind)) return;
    setBound(el.dataset.bind, valueOf(el));
    save();
  });
  host.addEventListener('change', (e) => {
    const pickEl = e.target.closest('[data-pick]');
    if (pickEl) {
      state.pick[pickEl.dataset.pick] = pickEl.value;
      if (pickEl.dataset.pick === 'aff') state.pick.herb = '';
      if (state.view === 'satchel') state.openHerb = true;
      return draw();
    }
    const el = e.target.closest('[data-bind]');
    if (!el) return;
    const bind = el.dataset.bind;
    if (isQty(bind)) {
      const [type, id] = bind.split('.');
      const row = (type === 'herb' ? state.a.herbs : state.a.binders).find((x) => x.id === id);
      const before = num(row?.qty);
      const v = Math.max(0, num(valueOf(el)));
      if (row && v !== before) {
        row.qty = v;
        note(row, v - before, isGM() ? 'changed by the GM' : 'changed by hand');
      }
    } else setBound(bind, valueOf(el));
    if (bind === 'b.harm.prof') {
      const b = curBrew();
      if (b && !num(b.harm.prof)) b.harm.shifts = {};
    }
    save();
    if (el.hasAttribute('data-redraw')) draw();
  });

  // ----- Actions -----
  const msg = (id, text) => {
    const el = host.querySelector(`#${id}`);
    if (el) {
      el.textContent = text;
      el.hidden = !text;
    }
  };
  const goTop = () => window.scrollTo(0, 0);
  // Destructive actions take two taps: the first arms the button, the second does it.
  const armed = (b) => {
    const key = b.dataset.key;
    if (state.confirm === key) {
      state.confirm = '';
      return true;
    }
    state.confirm = key;
    draw();
    return false;
  };

  host.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act;
    if (!btn.dataset.key && state.confirm) state.confirm = '';
    const a = state.a;
    const b = a ? curBrew() : null;
    const q = (id) => host.querySelector(`#${id}`);
    if (act === 'role') {
      if (online?.lock || online?.solo) return;
      state.role = btn.dataset.role === 'gm' ? 'gm' : 'player';
      save();
      return draw();
    }
    if (act === 'go') {
      state.openHerb = false;
      state.view = btn.dataset.view;
      state.brewId = '';
      notice = '';
      draw();
      return goTop();
    }
    if (act === 'start') {
      const name = q('apNewName').value.trim();
      if (!name) return msg('apStartMsg', 'Give your character’s name first.');
      state.a = blankApothecary(name);
      log(state.a, `${name} opened an apothecary.`);
      if (online && !online.row) {
        try {
          online.row = await cloud.createCreature({ room: ROOM, name, data: state.a });
          online.rev = online.row.rev;
          online.lastData = JSON.stringify(state.a);
        } catch (err) {
          state.a = null;
          return msg('apStartMsg', `Couldn’t make it in your account: ${err.message}`);
        }
      }
      save();
      return draw();
    }
    if (act === 'go-add') {
      state.view = 'satchel';
      state.flash = btn.dataset.what;
      notice = 'Add what you need, then go back to the Brewing Table: your brew is saved.';
      return draw();
    }
    if (act === 'herb-add') {
      const name = state.pick.herb;
      const qty = Math.floor(num(q('apHQty').value));
      if (!name) return msg('apHMsg', 'Choose a herb.');
      if (!(qty > 0)) return msg('apHMsg', 'Enter how many handfuls.');
      const row = { id: uid(), plant: name, qty, source: q('apHSrc').value, note: q('apHNote').value.trim(), gmOk: isGM(), history: [] };
      note(row, qty, isGM() ? 'added by the GM' : row.source === 'bought' ? 'bought' : row.source === 'gift' ? 'given' : 'found');
      a.herbs.push(row);
      state.pick.herb = '';
      state.flash = 'herb';
      notice = `${plural(qty, 'handful')} of ${name} added to your satchel.`;
    } else if (act === 'binder-add') {
      const name = q('apBName').value;
      const qty = Math.floor(num(q('apBQty').value));
      if (!(qty > 0)) return msg('apBMsg', 'Enter how many.');
      const row = { id: uid(), binder: name, qty, source: q('apBSrc').value, gmOk: isGM(), history: [] };
      note(row, qty, isGM() ? 'added by the GM' : row.source === 'bought' ? 'bought' : row.source === 'gift' ? 'given' : 'found');
      a.binders.push(row);
      state.flash = 'binder';
      notice = `${qty} × ${name} added to your satchel.`;
    } else if (act === 'row-gone') {
      if (!armed(btn)) return;
      const [, type, id] = btn.dataset.key.split(':');
      const row = (type === 'herb' ? a.herbs : a.binders).find((x) => x.id === id);
      if (row && !setAside(a, type, type === 'herb' ? row.plant : row.binder)) {
        row.gone = true;
        note(row, 0, 'put away');
        notice = `${type === 'herb' ? row.plant : row.binder} put away. Its history is kept.`;
      }
    } else if (act === 'use') {
      if (!armed(btn)) return;
      const p = a.potions.find((x) => x.id === btn.dataset.key.split(':')[1]);
      if (!p || p.gone) return draw();
      p.usesLeft = num(p.usesLeft, R.KINDS[p.kind].uses) - 1;
      p.used = true;
      if (p.usesLeft <= 0) {
        p.gone = true;
        p.usedAt = today();
      }
      log(a, p.kind === 'ointment' ? `Used one application of ${p.name} (${Math.max(0, p.usesLeft)} left).` : `${p.kind === 'throw' ? 'Threw' : 'Drank'} ${p.name}.`);
      notice = p.gone ? `${p.name} is used up. It’s kept under “Used up” and in the diary.` : `${p.name}: ${p.usesLeft} application${p.usesLeft === 1 ? '' : 's'} left.`;
    } else if (act === 'secret-reveal') {
      const p = a.potions.find((x) => x.id === btn.dataset.id);
      if (p && secretOf(p)) {
        p.secret = secretOf(p);
        p.secretSeen = false;
        log(a, `The GM revealed something about ${p.name}.`);
        notice = 'Revealed. The player taps the card to turn it over.';
      }
    } else if (act === 'secret-flip') {
      const p = a.potions.find((x) => x.id === btn.dataset.id);
      if (p) {
        p.secretSeen = true;
        state.justFlipped = p.id;
      }
    } else if (act === 'pdf') {
      return downloadPDF(a, a.potions.find((x) => x.id === btn.dataset.id), q(`apPdfMsg-${btn.dataset.id}`));
    } else if (act === 'diary-add') {
      const text = q('apDiaryNew').value.trim();
      if (!text) return q('apDiaryNew').focus();
      log(a, text, 'note');
    } else if (act === 'diary-gone') {
      if (!armed(btn)) return;
      const d = a.diary.find((x) => x.id === btn.dataset.key.split(':')[1]);
      if (d) d.gone = true;
    } else if (act === 'brew-new') {
      const nb = newBrew();
      a.brews.push(nb);
      state.brewId = nb.id;
      state.pick.herb = '';
      goTop();
    } else if (act === 'open-brew') {
      state.view = 'table';
      state.brewId = btn.dataset.id;
      notice = '';
      state.pick.herb = '';
      draw();
      return goTop();
    } else if (act === 'brew-back') {
      const i = a.shelf.findIndex((x) => x.id === btn.dataset.id);
      if (i >= 0) {
        const [nb] = a.shelf.splice(i, 1);
        nb.status = 'draft';
        nb.step = 'send';
        a.brews.push(nb);
        state.brewId = nb.id;
        notice = 'Brought back as a draft. Check its herbs are still in your satchel.';
      }
    } else if (!b) {
      if (act === 'link-gm') return showLinkCode();
      if (act === 'show-open-qr') return showOpenQR();
      return;
    } else if (act === 'step') {
      b.step = btn.dataset.step;
      goTop();
    } else if (act === 'kind') {
      b.kind = btn.dataset.kind;
      if (b.binder && R.binder(b.binder)?.kind !== b.kind) b.binder = '';
    } else if (act === 'pot-add') {
      const n = state.pick.herb;
      if (n && b.pot.length < 3 && free(a, 'herb', n, b.id) - b.pot.filter((x) => x === n).length > 0) b.pot.push(n);
      state.pick.herb = '';
    } else if (act === 'pot-del') {
      b.pot.splice(Number(btn.dataset.i), 1);
      // Harmony rolls only belong to herbs still clashing.
      const still = new Set(R.clashes(b.pot).names);
      for (const k of Object.keys(b.harm.rolls)) if (!still.has(k)) delete b.harm.rolls[k];
      for (const k of Object.keys(b.harm.shifts)) if (!still.has(k)) delete b.harm.shifts[k];
      if (!still.has(b.harm.d4herb)) b.harm.d4herb = '';
    } else if (act === 'brew-drop') {
      if (!armed(btn)) return;
      a.brews = a.brews.filter((x) => x.id !== b.id);
      a.shelf.push({ ...b, shelvedAt: today() });
      state.brewId = '';
      notice = `${brewLabel(b)} set aside. Its herbs are free again.`;
    } else if (act === 'brew-send') {
      if (calc(a, b).problems.length) return draw();
      b.status = 'withGM';
      b.gm.later = false;
      log(a, `Asked the GM about ${brewLabel(b)}.`);
      notice = 'Sent to your GM.';
    } else if (act === 'brew-edit') {
      b.status = 'draft';
      b.step = 'send';
    } else if (act === 'gm-take') {
      b.status = 'withGM';
      b.gm.later = false;
    } else if (act === 'gm-approve') {
      b.status = 'approved';
      b.gm.later = false;
      b.gm.refilled = false;
      log(a, `The GM approved ${brewLabel(b)}.`);
      notice = 'Approved. The player can start brewing.';
    } else if (act === 'gm-later') {
      b.gm.later = true;
      state.brewId = '';
      state.view = 'home';
    } else if (act === 'gm-back') {
      b.status = 'draft';
      b.step = 'send';
      notice = 'Sent back to the player as a draft.';
    } else if (act === 'gm-unapprove') {
      b.status = 'withGM';
    } else if (act === 'brew-start') {
      if (!armed(btn)) return;
      const c = calc(a, b);
      const busy = a.brews.filter((x) => x.status === 'brewing' || x.status === 'rolled').length;
      if (c.short.length || busy >= R.slots(a.station)) return draw();
      const why = `used in ${brewLabel(b)}`;
      for (const n of b.pot) take(a, 'herb', n, why);
      take(a, 'binder', b.binder, why);
      b.status = 'brewing';
      b.hoursDone = 0;
      log(a, `Started brewing ${brewLabel(b)}: ${b.pot.join(', ')} with ${b.binder}. ${c.f.hours} hours.`);
      notice = 'The ingredients are in. Tick off the hours as they pass.';
    } else if (act === 'hours') {
      const hrs = R.formula(b.pot).hours;
      b.hoursDone = Math.min(hrs, Math.max(0, num(b.hoursDone) + num(btn.dataset.n)));
    } else if (act === 'brew-roll') {
      const c = calc(a, b);
      const res = R.brewCheck({ d1: b.check.d1, d2: b.check.d2, mod: b.check.mod, advantage: b.gm.advantage, dc: c.f.dc });
      if (!res.complete) return draw();
      b.result = { ...res, dc: c.f.dc };
      b.status = 'rolled';
    } else if (act === 'brew-unroll') {
      b.status = 'brewing';
      b.result = null;
    } else if (act === 'brew-finish') {
      const p = bottle(a, b);
      a.brews = a.brews.filter((x) => x.id !== b.id);
      state.brewId = '';
      if (p) {
        state.view = 'satchel';
        state.flash = p.id;
        notice = `${p.name} is in your satchel.`;
      } else {
        state.view = 'table';
        notice = 'The brew is closed. It’s written in the diary.';
      }
    } else if (act === 'link-gm') {
      return showLinkCode();
    } else if (act === 'show-open-qr') {
      return showOpenQR();
    } else return;
    save();
    draw();
  });

  // ----- QR codes -----
  function ensureAccountCss() {
    if (document.querySelector('link[data-room-css$="account.css"]')) return;
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = new URL('../css/account.css', import.meta.url).href;
    l.dataset.roomCss = l.href;
    document.head.appendChild(l);
  }
  // Link to my GM: pick a GM whose table you joined (one tap), or show a code for a GM you haven't linked to yet.
  async function showLinkCode() {
    const box = host.querySelector('#apQrBox');
    const fm = await import('../js/find-me.js');
    await fm.pickGm(box, {
      rowId: online.row.id,
      thing: state.a.name || 'your apothecary',
      onCode: () => showCodeOnly(),
      onHanded: async (res) => {
        await reloadOnline('');
        notice = `Handed to ${res.gm_name || online.gmName || 'your GM'}. Your GM can now approve your brews.`;
        draw();
      },
    });
  }
  async function showCodeOnly() {
    const box = host.querySelector('#apQrBox');
    try {
      const c = await cloud.makeCode('gm', online.row.id);
      const { showCode } = await import('../js/qr.js');
      ensureAccountCss();
      codeStop?.();
      codeStop = await showCode(box, {
        code: c.code,
        url: cloud.linkUrl(c.code),
        expiresAt: c.expires_at,
        heading: `Link ${state.a.name || 'your apothecary'} to your GM`,
        help: 'Your GM scans this with their phone camera, or types the code on their Account page. They can then approve your brews and edit anything here.',
        onExpire: () => clearInterval(linkPoll),
      });
      clearInterval(linkPoll);
      linkPoll = setInterval(async () => {
        if (!host.isConnected) return stopWatching();
        const r = await cloud.getCreature(online.row.id).catch(() => null);
        if (r?.gm) {
          clearInterval(linkPoll);
          codeStop?.();
          await reloadOnline('');
          notice = `Linked to ${online.gmName}. Your GM can now approve your brews.`;
          draw();
        }
      }, 4000);
    } catch (err) {
      box.innerHTML = `<p class="ap-warn" role="alert">${esc(err.message)}</p>`;
    }
  }
  async function showOpenQR() {
    const box = host.querySelector('#apQrBox');
    try {
      const { qrSVG } = await import('../js/qr.js');
      ensureAccountCss();
      const url = `${location.href.split('#')[0]}#/room/${ROOM}/${online.row.id}`;
      box.innerHTML = `<div class="code-panel"><h3>Open ${esc(state.a.name)}’s apothecary</h3><div class="code-qr">${await qrSVG(url, 'QR code to open this apothecary')}</div><p class="code-help">Only your linked GM can open it.</p></div>`;
    } catch (err) {
      box.innerHTML = `<p class="ap-warn" role="alert">${esc(err.message)}</p>`;
    }
  }

  // ----- PDF: one brew card, readable without the app. Never includes a GM hidden effect that isn't revealed. -----
  let pdfLib;
  function loadPdfLib() {
    if (window.html2pdf) return Promise.resolve(window.html2pdf);
    if (!pdfLib) {
      pdfLib = new Promise((ok, fail) => {
        const sc = document.createElement('script');
        sc.src = new URL('../vendor/html2pdf.bundle.min.js', import.meta.url).href;
        sc.onload = () => ok(window.html2pdf);
        sc.onerror = () => {
          pdfLib = null;
          fail(new Error('PDF tool did not load'));
        };
        document.head.appendChild(sc);
      });
    }
    return pdfLib;
  }
  async function downloadPDF(a, p, out) {
    if (!p) return;
    out.textContent = 'Making your PDF…';
    try {
      const html2pdf = await loadPdfLib();
      const role = state.role;
      state.role = 'player'; // the PDF is the player's copy: no GM-only lines
      const cardHTML = potionCard(a, { ...p, secretSeen: true });
      state.role = role;
      const box = document.createElement('div');
      box.innerHTML = `<article class="ap-print">${cardHTML}<p class="ap-print-foot">Ampersand's Apothecaria · Your Story · Oberon &amp; Omega</p></article>`;
      if (document.fonts?.ready) await document.fonts.ready;
      await html2pdf()
        .set({
          margin: 8,
          filename: `${(p.name || 'brew').replace(/[^\w-]+/g, '-')}-brew-card.pdf`,
          image: { type: 'jpeg', quality: 0.95 },
          html2canvas: { scale: 2, backgroundColor: '#f6eedb' },
          jsPDF: { unit: 'mm', format: 'a5', orientation: 'portrait' },
        })
        .from(box.firstElementChild)
        .save();
      out.textContent = 'PDF downloaded.';
    } catch (err) {
      console.error(err);
      out.textContent = 'The PDF couldn’t be made. Check your connection and try again.';
    }
  }

  draw();
}
