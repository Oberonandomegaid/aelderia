// Arcane Forge room. Follows the Arcane Forge book (2024 wording), rules in ./arcane-forge.rules.js.
// The front door has four places: The Forge (make something, one step at a time), The Armoury
// (finished items and what you wear), The Market (trading with other players: rooms/arcane-forge.market.js) and Inventory
// (materials you hold, typed in by hand). The player proposes, the app does the arithmetic and the
// GM decides: the GM screen arrives filled in from the player's request.
// Signed out it saves in this browser. Signed in it saves to the account as a record in the
// creatures table (room 'arcane-forge'), so GM linking by QR, friends and saves work as in the
// Genesis Egg room. The GM's base item and hidden versions go in the GM's own notes, which players
// never receive. No gold, prices, fees or markets: the app tracks what you own, not what it cost.

import * as R from './arcane-forge.rules.js';
import * as D from './arcane-forge.design.js';
import * as cloud from '../js/cloud.js';
import { createMarket } from './arcane-forge.market.js';

export const styles = new URL('./arcane-forge.css', import.meta.url).href;

const KEY = 'ys-forge-v1';
const ROLE_KEY = 'ys-role';
const ROOM = 'arcane-forge';

const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const num = (v, d = 0) => (v === '' || v == null || Number.isNaN(Number(v)) ? d : Number(v));
const fmt = (n) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10));
const sign = (n) => (n >= 0 ? `+${n}` : `${n}`);
const validDie = (v) => Number.isInteger(Number(v)) && v !== '' && Number(v) >= 1 && Number(v) <= 20;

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

export const blankForger = (name = '') => ({
  v: 2,
  name,
  mark: '',
  rank: 'Initiate',
  xp: 0,
  trade1: '',
  trade2: '',
  tools: '',
  blueprints: [],
  materials: [],
  recipes: [],
  items: [],
  equip: {},
  projects: [],
  shelf: [], // projects set aside: kept whole so they can be brought back
  settings: { plainSelfService: false, plainRoll: 'common', ideas: [] },
  log: [],
});
const blankHidden = () => ({ cards: {}, notes: '' });

const GM_DEFAULTS = { rarity: '', itemKey: '', attune: false, binder: '', extra: 0, hours: '', resultType: 'cards', agreed: null, oneResult: '', masterpiece: false, note: '', later: false, self: false };

function newProject(f) {
  const cap = R.RARITIES[R.RANKS[R.rankIndex(f.rank)].cap[0]];
  return {
    id: uid(),
    status: 'draft', // draft -> withGM -> approved -> rolled -> (finished: moved to the log)
    step: 'what',
    group: 'weapon',
    name: '',
    customName: '',
    ambition: '',
    item: 'longsword',
    small: false,
    mode: 'new', // new | reinforce | infuse
    baseId: '',
    customCU: '',
    rarity: cap,
    family: 'Swords',
    materialPick: '',
    recipeId: '',
    exam: false,
    use: {},
    ability: '',
    prof: '',
    tradeApplies: false,
    gm: { ...GM_DEFAULTS },
    at: 0,
    stages: [0, 1, 2, 3].map(() => ({ d1: '', d2: '', mod: '', help: false })),
    single: { d1: '', d2: '', mod: '' },
    reroll: { stage: '', die: '' },
    result: null,
    revealed: {},
    flipped: {},
    chosen: '',
    lost: {},
    baseLost: false,
    d6: '',
    gmMake: false,
    gmText: '',
    finish: { name: '', metal: '#9aa3ad', accent: '#c9a24a', xp: '' },
  };
}

// Records saved by the first version of the room keep working: one project becomes a list, the bag
// becomes the inventory, and a chosen binder becomes one of the project's materials.
export function upgrade(raw) {
  const f = { ...blankForger(), ...raw };
  f.settings = { ...blankForger().settings, ...(raw.settings || {}) };
  f.materials = (f.materials || []).map(D.upgradeMaterial);
  if (!Array.isArray(raw.projects)) f.projects = raw.project ? [raw.project] : [];
  delete f.project;
  f.projects = f.projects.map((p) => {
    const q = { ...newProject(f), ...p, gm: { ...GM_DEFAULTS, ...(p.gm || {}) } };
    if (q.status === 'planning') q.status = 'draft';
    if (q.binderId) {
      q.use = { ...(q.use || {}), [q.binderId]: 1 };
      delete q.binderId;
    }
    if (!p.step) q.step = 'check';
    if (!p.group) q.group = R.findItem(q.item).show;
    return q;
  });
  f.shelf = Array.isArray(raw.shelf) ? raw.shelf : [];
  f.v = 2;
  return f;
}

// ---------- Small HTML helpers ----------
const field = (id, label, value, { type = 'text', bind, min, max, ph = '', dis = false, hint = '', redraw = false, step } = {}) => `
  <div class="af-field">
    <label for="${id}">${label}</label>
    <input id="${id}" type="${type}" value="${esc(value)}" ${bind ? `data-bind="${bind}"` : ''} ${type === 'number' ? 'data-num inputmode="numeric"' : ''}
      ${redraw ? 'data-redraw' : ''} ${min != null ? `min="${min}"` : ''} ${max != null ? `max="${max}"` : ''} ${step != null ? `step="${step}"` : ''} placeholder="${esc(ph)}" ${dis ? 'disabled' : ''}>
    ${hint ? `<small>${hint}</small>` : ''}
  </div>`;
const area = (id, label, value, { bind, ph = '', dis = false, hint = '' } = {}) => `
  <div class="af-field">
    <label for="${id}">${label}</label>
    <textarea id="${id}" ${bind ? `data-bind="${bind}"` : ''} placeholder="${esc(ph)}" ${dis ? 'disabled' : ''}>${esc(value)}</textarea>
    ${hint ? `<small>${hint}</small>` : ''}
  </div>`;
const select = (id, label, value, options, { bind, dis = false, redraw = true, hint = '', attr = '' } = {}) => `
  <div class="af-field">
    <label for="${id}">${label}</label>
    <select id="${id}" ${bind ? `data-bind="${bind}"` : ''} ${attr} ${redraw ? 'data-redraw' : ''} ${dis ? 'disabled' : ''}>
      ${options.map((o) => (Array.isArray(o) ? o : [o, o])).map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}
    </select>
    ${hint ? `<small>${hint}</small>` : ''}
  </div>`;
const check = (id, label, on, { bind, dis = false, redraw = true } = {}) => `
  <label class="af-check" for="${id}"><input type="checkbox" id="${id}" ${bind ? `data-bind="${bind}"` : ''} ${redraw ? 'data-redraw' : ''} ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}> <span>${label}</span></label>`;
const readout = (label, value) => `<div class="af-read"><span>${label}</span><b>${value === '' || value == null ? '<i>Not set</i>' : esc(value)}</b></div>`;
const gmTag = '<span class="af-gm-tag">GM</span>';
const pill = (t, cls = '') => `<span class="af-tier ${cls}">${esc(t)}</span>`;
const rarityName = (r) => (r === 'Mundane' ? 'Plain (no magic)' : r);
const rarityClass = (r) => String(r || 'Common').toLowerCase().replace(/\s+/g, '');

// ---------- Placeholder item pictures (shapes and colours until the art is ready) ----------
const SHAPES = ['dagger', 'sword', 'greatsword', 'axe', 'hammer', 'spear', 'staff', 'bow', 'shield', 'helmet', 'armour', 'pauldrons', 'bracers', 'boots', 'ring', 'amulet', 'cloak', 'trinket'];
export function shapeSVG(shape, metal = '#9aa3ad', accent = '#c9a24a', label = 'Item') {
  const m = esc(metal);
  const a = esc(accent);
  const wood = '#7a5232';
  const p = {
    dagger: `<polygon points="30,30 35,80 25,80" fill="${m}"/><rect x="18" y="80" width="24" height="5" rx="2" fill="${a}"/><rect x="27" y="85" width="6" height="16" fill="${wood}"/><circle cx="30" cy="104" r="4" fill="${a}"/>`,
    sword: `<polygon points="30,8 35,18 35,78 25,78 25,18" fill="${m}"/><rect x="14" y="78" width="32" height="6" rx="3" fill="${a}"/><rect x="27" y="84" width="6" height="20" fill="${wood}"/><circle cx="30" cy="107" r="5" fill="${a}"/>`,
    greatsword: `<polygon points="30,2 37,12 37,84 23,84 23,12" fill="${m}"/><rect x="8" y="84" width="44" height="7" rx="3" fill="${a}"/><rect x="27" y="91" width="6" height="20" fill="${wood}"/><circle cx="30" cy="114" r="5" fill="${a}"/>`,
    axe: `<rect x="27" y="10" width="6" height="104" rx="3" fill="${wood}"/><path d="M33 16 C52 14 56 30 54 46 C46 40 40 40 33 42 Z" fill="${m}"/><rect x="25" y="40" width="10" height="5" fill="${a}"/>`,
    hammer: `<rect x="27" y="14" width="6" height="100" rx="3" fill="${wood}"/><rect x="12" y="10" width="36" height="20" rx="3" fill="${m}"/><rect x="25" y="30" width="10" height="5" fill="${a}"/>`,
    spear: `<rect x="28" y="24" width="4" height="94" rx="2" fill="${wood}"/><polygon points="30,2 37,24 23,24" fill="${m}"/><rect x="25" y="24" width="10" height="5" fill="${a}"/>`,
    staff: `<rect x="27" y="22" width="6" height="96" rx="3" fill="${wood}"/><circle cx="30" cy="14" r="11" fill="${a}"/><circle cx="30" cy="14" r="5" fill="${m}"/>`,
    bow: `<path d="M22 6 C50 30 50 90 22 114" stroke="${wood}" stroke-width="6" fill="none"/><line x1="22" y1="6" x2="22" y2="114" stroke="${a}" stroke-width="1.5"/><rect x="34" y="54" width="8" height="12" rx="2" fill="${m}"/>`,
    shield: `<path d="M8 20 L30 10 L52 20 L50 62 C48 86 38 98 30 106 C22 98 12 86 10 62 Z" fill="${m}"/><path d="M30 22 L42 28 L41 58 C40 74 35 82 30 88 C25 82 20 74 19 58 L18 28 Z" fill="${a}"/>`,
    helmet: `<path d="M10 70 C10 30 50 30 50 70 L50 86 L38 86 L38 66 L22 66 L22 86 L10 86 Z" fill="${m}"/><rect x="28" y="28" width="4" height="40" fill="${a}"/>`,
    armour: `<path d="M14 18 L24 12 C28 18 32 18 36 12 L46 18 L52 34 L44 38 L44 100 L16 100 L16 38 L8 34 Z" fill="${m}"/><rect x="16" y="60" width="28" height="6" fill="${a}"/><path d="M24 12 C28 18 32 18 36 12" stroke="${a}" stroke-width="3" fill="none"/>`,
    pauldrons: `<path d="M4 50 C4 30 26 28 26 44 L26 60 L6 62 Z" fill="${m}"/><path d="M56 50 C56 30 34 28 34 44 L34 60 L54 62 Z" fill="${m}"/><rect x="8" y="56" width="16" height="4" fill="${a}"/><rect x="36" y="56" width="16" height="4" fill="${a}"/>`,
    bracers: `<rect x="8" y="30" width="18" height="56" rx="6" fill="${m}"/><rect x="34" y="30" width="18" height="56" rx="6" fill="${m}"/><rect x="8" y="52" width="18" height="6" fill="${a}"/><rect x="34" y="52" width="18" height="6" fill="${a}"/>`,
    boots: `<path d="M8 30 L24 30 L24 88 L28 100 L4 100 L8 88 Z" fill="${m}"/><path d="M36 30 L52 30 L52 88 L56 100 L32 100 L36 88 Z" fill="${m}"/><rect x="8" y="40" width="16" height="5" fill="${a}"/><rect x="36" y="40" width="16" height="5" fill="${a}"/>`,
    ring: `<circle cx="30" cy="66" r="18" stroke="${m}" stroke-width="7" fill="none"/><circle cx="30" cy="44" r="8" fill="${a}"/>`,
    amulet: `<path d="M12 14 C14 50 46 50 48 14" stroke="${m}" stroke-width="3" fill="none"/><circle cx="30" cy="62" r="14" fill="${m}"/><circle cx="30" cy="62" r="7" fill="${a}"/>`,
    cloak: `<path d="M18 12 L42 12 L52 104 L8 104 Z" fill="${m}"/><circle cx="30" cy="16" r="5" fill="${a}"/>`,
    trinket: `<rect x="14" y="40" width="32" height="40" rx="6" fill="${m}"/><circle cx="30" cy="60" r="9" fill="${a}"/>`,
  };
  return `<svg class="af-shape" viewBox="0 0 60 120" role="img" aria-label="${esc(label)} (placeholder picture)">${p[shape] || p.trinket}</svg>`;
}

// ---------- Working out a project ----------
// Everything the rules need, from the request plus the GM's choices. The rules engine decides the
// procedure (four stages, one roll or automatic) and whether there are one or two dice; the form follows.
function calc(f, p) {
  const itemKey = p.gm?.itemKey || p.item;
  const it = R.findItem(itemKey);
  const rarity = p.gm?.rarity || p.rarity; // may be 'Mundane'
  const mundane = rarity === 'Mundane';
  const dcRarity = mundane ? 'Common' : rarity;
  const family = (it.key === 'other' ? p.family : it.family) || p.family || '';
  const material = p.materialPick || D.mainFamily(f, p);
  const cats = Object.entries(p.use || {}).filter(([, q]) => num(q) > 0).map(([id]) => f.materials.find((x) => x.id === id)?.category).filter(Boolean);
  const bp =
    f.blueprints.find((b) => b.kind !== 'organic' && b.itemFamily === family && b.materialFamily === material && R.rarityIndex(b.maxRarity) >= R.rarityIndex(dcRarity)) ||
    f.blueprints.find((b) => R.organicCovers(b, { itemFamily: family, categories: cats, rarity: dcRarity }));
  const recipe = p.recipeId ? f.recipes.find((r) => r.id === p.recipeId) : null;
  let proc = R.procedure({ rank: f.rank, rarity: dcRarity, hasBlueprint: Boolean(bp), familiar: Boolean(recipe), exam: p.exam });
  // GM setting for plain items: the book lets the GM simplify routine mundane work without extra dice.
  if (mundane && f.settings?.plainRoll === 'none' && !p.exam) proc = { kind: 'auto', rel: proc.rel, advantage: false, disadvantage: false, aboveRank: false, plain: true };
  const { dc, target } = R.stageDC(dcRarity, { aboveRank: proc.aboveRank, masterpiece: p.gm?.masterpiece && rarity === 'Legendary' });
  const need = R.cuNeeded(itemKey, { small: p.small, mode: p.mode, custom: p.customCU });
  const used = Object.entries(p.use || {})
    .map(([id, q]) => ({ m: f.materials.find((x) => x.id === id), q: num(q) }))
    .filter((x) => x.m && x.q > 0);
  const have = used.filter((x) => x.m.unit === 'CU').reduce((a, x) => a + x.q, 0);
  const binder = used.find((x) => D.isBinder(x.m))?.m || null;
  const hours = mundane ? 'normal work hours, agreed with your GM' : R.infusionHours(dcRarity, it.group, p.gm?.extra);
  const stageSet = p.mode === 'infuse' ? 'infusion' : it.group === 'light' || /Jewellery/.test(family) ? 'jewellery' : String(material).startsWith('Hide') ? 'leather' : 'weapon';
  const spec = p.tradeApplies ? R.specBonus(f.rank) : 0;
  const baseMod = num(p.ability) + num(p.prof) + spec;
  const label = it.key === 'other' ? p.customName || 'Custom item' : it.label;
  return { it, itemKey, label, rarity, mundane, dcRarity, family, material, bp, recipe, proc, dc, target, need, used, have, binder, hours, stageNames: R.STAGE_NAMES[stageSet], spec, baseMod };
}

const bpName = (b) => (b.kind === 'organic' ? `Specialist training: ${(b.materials || []).join(', ')}${b.itemFamily ? ` for ${b.itemFamily}` : ''}, up to ${b.maxRarity}` : `Blueprint: ${b.itemFamily} in ${b.materialFamily}, up to ${b.maxRarity}`);

// Why there are one or two dice, in plain words, shown at every roll.
function diceReason(c) {
  const k = c.proc;
  const bpText = c.bp ? `${bpName(c.bp)}.` : '';
  const missing = `No suitable blueprint or specialist training for ${c.family || 'this item'} in ${c.material || 'these materials'} up to ${c.dcRarity}`;
  if (k.kind === 'four') return k.disadvantage ? { two: true, text: `${missing}: roll two d20s at disadvantage. The lower die counts.` } : { two: false, text: `${bpText} Roll one d20 for each stage.` };
  if (k.kind === 'single') {
    const why = c.recipe ? 'An exact recipe you’ve made before' : 'A new design at least two rarities below your rank';
    if (k.advantage && k.disadvantage) return { two: false, text: `${why} gives advantage, but ${missing.charAt(0).toLowerCase() + missing.slice(1)}, so they cancel out: roll one d20.` };
    return { two: true, text: `${why}: one roll with advantage. Roll two d20s; the higher die counts.` };
  }
  return { two: false, text: '' };
}

function rollsResult(f, p, c) {
  const twoDice = c.proc.kind === 'four' ? c.proc.disadvantage : R.diceNeeded(c.proc) === 2;
  if (c.proc.kind === 'four') {
    const stages = p.stages.map((s) => ({ dice: c.proc.disadvantage ? [s.d1, s.d2] : [s.d1], mod: (s.mod === '' ? c.baseMod : num(s.mod)) + (s.help ? 2 : 0) }));
    const reroll = R.hasSteadyHand(f.rank) && p.reroll.stage !== '' ? { stage: num(p.reroll.stage), die: p.reroll.die } : null;
    return { twoDice, ...R.resolveFour({ stages, disadvantage: c.proc.disadvantage, target: c.target, reroll }) };
  }
  if (c.proc.kind === 'single') {
    const mod = p.single.mod === '' ? c.baseMod : num(p.single.mod);
    const reroll = R.hasSteadyHand(f.rank) ? p.single.reroll : null;
    return { twoDice, ...R.resolveSingle({ dice: twoDice ? [p.single.d1, p.single.d2] : [p.single.d1], mod, rarity: c.dcRarity, advantage: c.proc.advantage, disadvantage: c.proc.disadvantage, reroll }) };
  }
  if (c.proc.kind === 'auto') return { twoDice: false, complete: true, outcome: 'success', why: c.proc.plain ? 'Plain item: your GM’s setting is no roll for routine plain work.' : 'Automatic success: an exact familiar recipe at least two tiers below your rank.' };
  return { complete: false };
}

// The GM's private plan for a project: a base item and three versions that start "same as the base".
// Plans written by the first version of the room (three lines of text) are read as versions with that text.
function cardsFor(h, p) {
  const c = (h.cards[p.id] ||= {});
  for (const b of ['sound', 'refined', 'exceptional']) {
    if (typeof c[b] === 'string') c[b] = { ...D.blankVersion(), same: !c[b].trim(), effect: c[b] };
    else c[b] = { ...D.blankVersion(), ...(c[b] || {}) };
  }
  if (!c.base) c.base = { ...D.blankSpec(), name: p.name || '', limits: typeof c.limits === 'string' ? c.limits : '' };
  return c;
}
// The base item with the parts the player can see (item type, rarity, attunement) taken from the project.
function fullBase(p, h, c) {
  return { ...D.blankSpec(), ...cardsFor(h, p).base, itemKey: c.itemKey, label: c.label, rarity: c.rarity, attune: Boolean(p.gm.attune) };
}
const plainSpec = (p, c) => ({ ...D.blankSpec(), name: p.name || c.label, itemKey: c.itemKey, label: c.label, rarity: 'Mundane' });

const STEPS = [
  ['what', 'What'],
  ['materials', 'Materials'],
  ['hope', 'Hope'],
  ['check', 'Send'],
];
const ACTIVE = ['withGM', 'approved', 'rolled'];
function statusOf(p) {
  if (p.status === 'draft') return p.step === 'check' ? 'Ready to ask GM' : 'Draft saved';
  if (p.status === 'withGM') return p.gm.later ? 'GM will review later' : 'Awaiting GM approval';
  if (p.status === 'approved') return 'Ready to forge';
  if (p.status === 'rolled') return 'Rolled: see the result';
  return p.status;
}

// ---------- The room ----------
export async function render(host, { card, sample, param }) {
  // '#/market' and '#/trade/<code>' open the Market in your own forge.
  let marketCode = '';
  let openMarket = false;
  if (param === 'market' || /^trade:/.test(param || '')) {
    openMarket = true;
    marketCode = param.startsWith('trade:') ? param.slice(6) : '';
    param = undefined;
  }
  const store = readStore(KEY, {});
  const state = {
    f: store.f ? upgrade(store.f) : null,
    hidden: { ...blankHidden(), ...(store.hidden || {}) },
    view: openMarket ? 'market' : 'home', // always open at the front door (or the Market from a trade code)
    projId: '',
    armTab: 'armoury',
    role: readStore(ROLE_KEY, 'player') === 'gm' ? 'gm' : 'player',
    lock: null,
    openItem: '',
    pick: { cat: '', rar: '', id: '' },
    reveal: '',
    revealSkip: false,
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
    host.innerHTML = `<section class="pad"><h1>Arcane Forge</h1><p>${esc(notice || 'Sign in to open this forger.')}</p><p><a class="btn" href="#/account">Account</a></p></section>`;
    return;
  }
  if (online && param && !online.row) {
    host.innerHTML = `<section class="pad"><h1>Arcane Forge</h1><p>This forger isn’t shared with you.</p><p><a class="btn" href="#/account">Back to Account</a></p></section>`;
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
    st.f = on.row?.data && Object.keys(on.row.data).length ? upgrade(structuredClone(on.row.data)) : null;
    st.hidden = { ...blankHidden(), ...(on.notes || {}) };
    st.lock = on.lock;
    if (on.lock === 'gm') st.role = 'gm';
    if (on.solo) st.role = 'player';
    if (on.lock === 'player' || on.lock === 'friend') st.role = 'player';
    on.lastData = JSON.stringify(st.f);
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
        const dataStr = JSON.stringify(state.f);
        if (dataStr !== online.lastData || state.f.name !== online.row.name) {
          const r = await cloud.saveCreature(online.row.id, online.rev, { data: state.f, name: state.f.name });
          online.rev = r.rev;
          online.lastData = dataStr;
          online.row.name = state.f.name;
        }
        const hStr = JSON.stringify(state.hidden);
        if (canWriteNotes() && hStr !== online.lastHidden) {
          await cloud.saveNotes(online.row.id, state.hidden);
          online.lastHidden = hStr;
        }
      } while (again);
      setSync('Saved to your account.');
    } catch (e) {
      if (e instanceof cloud.StaleError) await reloadOnline(online.lock === 'gm' ? 'The player just changed this forger.' : online.lock === 'player' ? 'Your GM just changed this forger.' : 'This forger was changed on another device.');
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
    const el = host.querySelector('#afSync');
    if (el) {
      el.textContent = text;
      el.classList.toggle('bad', bad);
    }
  }
  // Pick up the GM's (or player's) changes when the page comes back into view, and every 30 seconds.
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
    if (online) {
      cloudSave();
    } else writeStore(KEY, { f: state.f, hidden: state.hidden });
  };

  // ----- Bars and banners -----
  function roleBar() {
    if (online?.lock === 'gm') return `<div class="af-rolebar af-linked" data-viewing="gm"><span>${gmTag} You are the GM for ${esc(online.ownerName)}’s forger.</span> <a href="#/account" class="linkish">Your table</a></div>`;
    if (online?.lock === 'player') return `<div class="af-rolebar af-linked"><span>Linked to your GM, <b>${esc(online.gmName)}</b>. Your GM makes the rules calls.</span></div>`;
    if (online?.solo) return `<div class="af-rolebar af-linked"><span>Playing as a Player. Your GM fills in the GM details once you hand this to them.</span></div>`;
    return `<div class="af-rolebar" data-viewing="${state.role}">
      <span id="afRoleLbl">Viewing as</span>
      <div class="af-seg" role="group" aria-labelledby="afRoleLbl">
        <button type="button" data-act="role" data-role="player" aria-pressed="${!isGM()}">Player</button>
        <button type="button" data-act="role" data-role="gm" aria-pressed="${isGM()}">GM</button>
      </div>
    </div>`;
  }
  function footNote() {
    if (online) return `<p class="af-local"><span id="afSync" aria-live="polite">${esc(sync)}</span> Syncs to your other devices.</p>`;
    const signIn = cloud.configured() ? ' <a href="#/account" class="linkish">Sign in</a> to save online and link your GM.' : '';
    return `<p class="af-local">Saved in this browser on this device only.${signIn}${isGM() ? ' GM view on a shared device is a preview, not real security.' : ''}</p>`;
  }

  // ----- Start screen -----
  function startHTML() {
    return `<section class="room-section">
      <h2>Start your forge</h2>
      <p>One forger per character. You’ll keep your rank, crafting XP, blueprints, materials, projects and finished items here.</p>
      ${field('afNewName', 'Character name', '', { ph: 'Who is doing the forging?' })}
      <p class="af-warn" id="afStartMsg" role="alert" hidden></p>
      <button type="button" class="btn" data-act="start">Open the forge</button>
    </section>`;
  }

  // ----- Shared bits -----
  const crumb = (label = 'Front door', view = 'home') => `<nav class="af-crumb"><button type="button" class="btn ghost small" data-act="go" data-view="${view}">‹ ${esc(label)}</button></nav>`;
  const openProjects = (f) => f.projects || [];
  const activeProject = (f, exceptId = '') => openProjects(f).find((p) => p.id !== exceptId && ACTIVE.includes(p.status));
  const curProject = () => openProjects(state.f).find((p) => p.id === state.projId) || null;

  // ----- Front door: four places -----
  function homeHTML(f) {
    const gm = isGM();
    const ps = openProjects(f);
    const waiting = ps.filter((p) => p.status === 'withGM' || (p.status === 'rolled' && p.result?.outcome === 'success' && p.gm.resultType === 'cards' && !Object.keys(p.revealed || {}).length && !calc(f, p).mundane && calc(f, p).proc.kind === 'four'));
    const live = f.items.filter((i) => !i.gone);
    const mats = f.materials.filter((m) => !m.gone && num(m.qty) > 0);
    const forgeSub = ps.length ? ps.map((p) => `${esc(p.name || calc(f, p).label)}: ${esc(statusOf(p))}`).slice(0, 2).join('<br>') : 'Make a new item';
    const door = (view, title, sub, icon, extra = '') => `<button type="button" class="af-door af-door-${view}" data-act="go" data-view="${view}"><span class="af-door-icon" aria-hidden="true">${icon}</span><span class="af-door-title">${title}</span><span class="af-door-sub">${sub}</span>${extra}</button>`;
    return `
      ${gm && !waiting.length && ps.some((p) => p.status === 'draft') ? `<p class="af-banner af-gm-banner" role="status">${gmTag} A draft hasn’t been sent yet. <button type="button" class="linkish" data-act="open-proj" data-id="${esc(ps.find((p) => p.status === 'draft').id)}">Open ${esc(ps.find((p) => p.status === 'draft').name || calc(f, ps.find((p) => p.status === 'draft')).label)}</button></p>` : ''}
      ${gm && waiting.length ? `<p class="af-banner af-gm-banner" role="status">${gmTag} ${waiting.length === 1 ? 'A project is' : `${waiting.length} projects are`} waiting for you${waiting[0].status === 'rolled' ? ' to reveal a result' : ''}. <button type="button" class="linkish" data-act="open-proj" data-id="${esc(waiting[0].id)}">Open ${esc(waiting[0].name || calc(f, waiting[0]).label)}</button></p>` : ''}
      <section class="af-forger-strip">
        <div><b>${esc(f.name || 'Your forger')}</b><span>${esc(f.rank)} · ${f.xp} XP · ${f.blueprints.length} blueprint${f.blueprints.length === 1 ? '' : 's'}</span></div>
        <button type="button" class="btn ghost small" data-act="go" data-view="forger">Your forger</button>
      </section>
      <nav class="af-doors" aria-label="Arcane Forge">
        ${door('forge', 'The Forge', forgeSub, '⚒')}
        ${door('armoury', 'The Armoury', `${live.length} item${live.length === 1 ? '' : 's'} · equipment`, '⚔')}
        ${door('market', 'The Market', 'Swap or give items with other players', '⇄')}
        ${door('inventory', 'Inventory', `${mats.length} material${mats.length === 1 ? '' : 's'} held`, '◈')}
      </nav>`;
  }

  // ----- Your forger: rank, blueprints, recipes, past projects, GM settings -----
  function forgerPage(f) {
    const gm = isGM();
    const ri = R.rankIndex(f.rank);
    const trial = R.trialEligible(f.rank, f.xp);
    const spec = R.RANKS[ri].spec;
    const s = f.settings;
    return `${crumb()}
    <section class="room-section">
      <h2>Your forger</h2>
      <div class="af-row">
        ${field('afName', 'Character', f.name, { bind: 'f.name' })}
        ${field('afMark', 'Maker’s mark', f.mark, { bind: 'f.mark', ph: 'A sign stamped on your work' })}
      </div>
      <div class="af-row">
        ${gm ? select('afRank', `Rank ${gmTag}`, f.rank, R.RANKS.map((r) => r.name), { bind: 'f.rank' }) : readout('Rank', f.rank)}
        ${gm ? field('afXp', `Crafting XP ${gmTag}`, f.xp, { type: 'number', bind: 'f.xp', min: 0, redraw: true }) : readout('Crafting XP', String(f.xp))}
      </div>
      <p class="af-soft">Can normally make: <b>${R.RANKS[ri].cap.map((i) => R.RARITIES[i]).join(' and ')}</b>${ri === 4 ? ', and exceptional masterpieces' : ''}. One rarity above that is allowed at +5 to every stage DC.</p>
      ${
        trial
          ? `<div class="af-trial ${trial.eligible ? 'ready' : ''}">
            ${trial.eligible ? `<p><b>Eligible for the ${esc(trial.next)} trial.</b> XP alone doesn’t promote you: pass a Guild or mentor trial first.</p>` : `<p>${esc(trial.next)} trial at ${trial.need} XP (${Math.max(0, trial.need - f.xp)} to go).</p>`}
            ${trial.eligible && gm ? `<button type="button" class="btn small" data-act="promote">Trial passed: promote to ${esc(trial.next)}</button>` : ''}
          </div>`
          : '<p class="af-soft">Grandmaster: the top of the craft.</p>'
      }
      <div class="af-row">
        ${field('afTrade1', `Trade${spec ? ` (+${spec})` : ''}`, f.trade1, { bind: 'f.trade1', ph: 'Weaponsmith, Armoursmith, Jeweller, Artificer…', dis: ri < 2 && !gm, hint: ri < 2 ? 'Chosen at Journeyman.' : '' })}
        ${ri === 4 ? field('afTrade2', 'Second trade (+5)', f.trade2, { bind: 'f.trade2' }) : ''}
      </div>
      ${field('afTools', 'Tools you are proficient with', f.tools, { bind: 'f.tools', ph: 'Smith’s tools, leatherworker’s tools…' })}
      ${R.hasSteadyHand(f.rank) ? '<p class="af-soft"><b>Master’s Steady Hand:</b> once per project, reroll one natural 1.</p>' : ''}
    </section>

    <section class="room-section">
      <h2>Blueprints and training</h2>
      <p>A blueprint is an item family, a material family and the highest rarity it teaches (and everything below). Without a suitable blueprint or specialist training, every roll is at disadvantage: two dice, the lower counts.</p>
      ${
        f.blueprints.length
          ? `<ul class="af-list">${f.blueprints
              .map(
                (b, i) => `<li>${b.kind === 'organic' ? `<b>Specialist training</b>: ${esc((b.materials || []).join(', '))}${b.itemFamily ? ` for ${esc(b.itemFamily)}` : ''}, up to ${esc(b.maxRarity)}` : `<b>${esc(b.itemFamily)}</b> in <b>${esc(b.materialFamily)}</b>, up to ${esc(b.maxRarity)}`}${b.source ? ` <span class="af-soft">· ${esc(b.source)}</span>` : ''}
                <button type="button" class="btn ghost small" data-act="bp-del" data-i="${i}" aria-label="Remove blueprint ${esc(b.itemFamily)} in ${esc(b.materialFamily)}">Remove</button></li>`
              )
              .join('')}</ul>`
          : '<p class="af-soft">No blueprints yet.</p>'
      }
      <details class="af-add"><summary>Add a blueprint</summary>
        ${select('afBpItem', 'Item family', R.ITEM_FAMILIES.Weapons[1], R.ALL_ITEM_FAMILIES, { redraw: false })}
        ${select('afBpMat', 'Material family', R.MATERIAL_FAMILIES[0], R.MATERIAL_FAMILIES, { redraw: false })}
        ${select('afBpMax', 'Highest rarity taught', 'Common', R.RARITIES, { redraw: false })}
        ${field('afBpSrc', 'Learned from', '', { ph: 'A Guild, a master, a lost workshop…' })}
        <button type="button" class="btn small" data-act="bp-add">Add blueprint</button>
      </details>
      <details class="af-add"><summary>Add specialist organic training</summary>
        <p class="af-soft">For living machinery: spinnerets, ooze tissue, breathing coral. A tutor teaches chosen materials, equipment and a highest rarity. It counts like a blueprint across that scope.</p>
        <fieldset class="af-cats"><legend>Materials taught</legend>${D.CATEGORIES.filter((c) => !c.binder).map((c, i) => `<label class="af-check"><input type="checkbox" name="afOrgM" value="${esc(c.key)}" id="afOrgM${i}"> <span>${esc(c.key)}</span></label>`).join('')}</fieldset>
        ${select('afOrgItem', 'Equipment', '', [['', 'Any equipment'], ...R.ALL_ITEM_FAMILIES], { redraw: false })}
        ${select('afOrgMax', 'Highest rarity taught', 'Common', R.RARITIES, { redraw: false })}
        ${field('afOrgSrc', 'Tutor', '', { ph: 'Who taught you' })}
        <button type="button" class="btn small" data-act="org-add">Add training</button>
      </details>
    </section>

    <section class="room-section">
      <h2>Known recipes</h2>
      <p>Exact designs you’ve made successfully before. Making one again is a single roll with advantage.</p>
      ${f.recipes.length ? `<ul class="af-list">${f.recipes.map((r) => `<li><b>${esc(r.name)}</b> <span class="af-soft">${esc(r.label || '')} · ${esc(r.material || '')} · ${esc(rarityName(r.rarity))}</span></li>`).join('')}</ul>` : '<p class="af-soft">None yet. A successful new design is added here.</p>'}
    </section>

    <section class="room-section">
      <h2>Past projects</h2>
      ${
        f.log.length
          ? `<ul class="af-list">${f.log
              .slice()
              .reverse()
              .map((l) => `<li><b>${esc(l.name || 'Project')}</b> <span class="af-soft">${esc(rarityName(l.rarity || ''))} · ${esc(l.outcome)}${l.xp ? ` · +${l.xp} XP` : ''} · ${esc(new Date(l.at).toLocaleDateString())}</span></li>`)
              .join('')}</ul>`
          : '<p class="af-soft">Nothing finished yet.</p>'
      }
    </section>

    <section class="room-section ${gm ? 'af-gm' : ''}">
      <h2>${gmTag} GM settings</h2>
      ${
        gm
          ? `${check('afSelf', 'Players may make plain items (no magic) without asking me', s.plainSelfService, { bind: 'f.settings.plainSelfService' })}
             ${select('afPlainRoll', 'How plain items are made', s.plainRoll, [['common', 'Roll as a Common item (DC 12 per stage, or one roll if familiar)'], ['none', 'No roll: routine plain work just takes the time']], { bind: 'f.settings.plainRoll' })}
             <h3>Idea words</h3>
             <p class="af-soft">Words in materials or a player’s hopes suggest ideas on your screen. Add your own. Ideas only fill in text you then edit; they never add numbers.</p>
             ${s.ideas.length ? `<ul class="af-list">${s.ideas.map((e, i) => `<li><span><b>${esc(e.words.join(', '))}</b> → ${esc(e.idea)}</span><button type="button" class="btn ghost small" data-act="idea-del" data-i="${i}">Remove</button></li>`).join('')}</ul>` : ''}
             <details class="af-add"><summary>Add idea words</summary>
               ${field('afIdW', 'Words (separate with commas)', '', { ph: 'kraken, tentacle' })}
               ${field('afIdT', 'Theme', '', { ph: 'Grasping deep' })}
               ${field('afIdI', 'Idea', '', { ph: 'A grabbing strike that holds a foe briefly (save ends).' })}
               <button type="button" class="btn small" data-act="idea-add">Add idea</button>
             </details>
             ${area('afNotes', 'GM notes', state.hidden.notes, { bind: 'h.notes', hint: 'Only you see these.' })}`
          : `${readout('Plain items without asking the GM', s.plainSelfService ? 'Allowed' : 'Ask your GM')}
             ${readout('Plain items', s.plainRoll === 'none' ? 'No roll' : 'Rolled as Common')}`
      }
    </section>`;
  }

  // ----- Inventory: honour-based, typed in by hand -----
  function inventoryPage(f) {
    const gm = isGM();
    const live = f.materials.filter((m) => !m.gone);
    const byCat = D.CATEGORIES.map((c) => [c.key, live.filter((m) => m.category === c.key)]).filter(([, rows]) => rows.length);
    const row = (m) => {
      const res = D.reserved(f, m.id);
      const users = openProjects(f).filter((p) => num(p.use?.[m.id]) > 0).map((p) => p.name || calc(f, p).label);
      return `<li class="af-inv-row">
        <div class="af-inv-main"><b>${esc(D.matName(m))}</b> ${pill(m.rarity)}
          <span class="af-inv-qty">${fmt(num(m.qty))} ${D.unitLabel(m, num(m.qty))}</span>
          ${res ? `<span class="af-soft">· ${fmt(res)} set aside for ${esc(users.join(', '))}</span>` : ''}
          ${m.came?.from ? `<span class="af-soft">· traded from ${esc(m.came.from)}</span>` : ''}
          <span class="af-src ${m.gmOk ? 'ok' : ''}">${m.gmOk ? 'GM-confirmed' : 'Player-entered'}</span>
          ${m.note ? `<br><span class="af-soft">${esc(m.note)}</span>` : ''}</div>
        <details class="af-add"><summary>Edit</summary>
          ${select(`afMc${m.id}`, 'Category', m.category, D.CATEGORIES.map((c) => c.key), { bind: `mat.${m.id}.category` })}
          ${select(`afMr${m.id}`, 'Rarity', m.rarity, R.RARITIES, { bind: `mat.${m.id}.rarity` })}
          ${field(`afMo${m.id}`, 'Origin or kind', m.origin, { bind: `mat.${m.id}.origin`, ph: 'Fire dragon, bear, black ooze…' })}
          <div class="af-row">${field(`afMq${m.id}`, 'Quantity', m.qty, { type: 'number', bind: `mat.${m.id}.qty`, min: 0, step: m.unit === 'CU' ? 0.5 : 1, redraw: true })}
          ${select(`afMu${m.id}`, 'Counted in', m.unit, [['pieces', 'Pieces'], ['CU', 'Crafting Units (CU)']], { bind: `mat.${m.id}.unit` })}</div>
          ${field(`afMn${m.id}`, 'Note', m.note || '', { bind: `mat.${m.id}.note` })}
          ${gm ? check(`afMg${m.id}`, `GM-confirmed ${gmTag}`, m.gmOk, { bind: `mat.${m.id}.gmOk` }) : ''}
          ${m.history?.length ? `<p class="af-soft"><b>History:</b> ${m.history.slice(-5).reverse().map((h) => `${esc(new Date(h.at).toLocaleDateString())} ${h.change > 0 ? '+' : ''}${esc(fmt(h.change))} (${esc(h.why)})`).join('; ')}</p>` : ''}
          <button type="button" class="btn ghost small" data-act="mat-gone" data-id="${esc(m.id)}" ${res ? 'disabled' : ''}>Put away</button>${res ? ' <span class="af-soft">Set aside for a project.</span>' : ''}
        </details>
      </li>`;
    };
    return `${crumb()}
    <section class="room-section">
      <h2>Inventory</h2>
      <p>The crafting materials your character holds. Add them as your GM awards them; the Forge picks from this list.</p>
      ${byCat.length ? byCat.map(([cat, rows]) => `<h3>${esc(cat)}</h3><ul class="af-inv">${rows.map(row).join('')}</ul>`).join('') : '<p class="af-soft">Nothing yet.</p>'}
    </section>
    <section class="room-section" id="afAddMat">
      <h2>Add a material</h2>
      <div class="af-row">
        ${select('afICat', 'Category', 'Claw', D.CATEGORIES.map((c) => c.key), { redraw: false })}
        ${select('afIRar', 'Rarity', 'Common', R.RARITIES, { redraw: false })}
      </div>
      ${field('afIOrigin', 'Origin or kind (optional)', '', { ph: 'Fire dragon, bear, black ooze… Leave blank if unknown.' })}
      <div class="af-row">
        ${field('afIQty', 'Quantity', '1', { type: 'number', min: 0, step: 0.5 })}
        ${select('afIUnit', 'Counted in', D.category('Claw').unit, [['pieces', 'Pieces'], ['CU', 'Crafting Units (CU)']], { redraw: false })}
      </div>
      ${field('afINote', 'Note (optional)', '')}
      <details class="af-add"><summary>How many CU is that?</summary>
        <ul class="af-soft">${R.MATERIAL_UNITS.map((u) => `<li>${esc(u.label)} = ${u.cu} CU</li>`).join('')}</ul>
      </details>
      <p class="af-warn" id="afIMsg" role="alert" hidden></p>
      <button type="button" class="btn" data-act="mat-add">Add to inventory</button>
    </section>`;
  }

  // ----- The Forge: your projects -----
  function forgePage(f) {
    const p = curProject();
    if (p) return projectView(f, p);
    const ps = openProjects(f);
    return `${crumb()}
    <section class="room-section">
      <h2>The Forge</h2>
      <p>Tell the forge what you want to make. The app works out the rules, your GM decides the magic, then you roll.</p>
      <button type="button" class="btn" data-act="proj-new">Make something new</button>
      ${
        ps.length
          ? `<h3>Your projects</h3><ul class="af-projects">${ps
              .map((p) => `<li><button type="button" class="af-proj" data-act="open-proj" data-id="${esc(p.id)}"><b>${esc(p.name || calc(f, p).label)}</b><span class="af-chip af-chip-${esc(p.status)}">${esc(statusOf(p))}</span></button></li>`)
              .join('')}</ul><p class="af-soft">The book allows one project underway at a time. Drafts can wait.</p>`
          : ''
      }
      ${
        (f.shelf || []).length
          ? `<h3>Set aside</h3><ul class="af-projects">${f.shelf
              .map((p) => `<li class="af-shelf"><span><b>${esc(p.name || calc(f, p).label)}</b> <span class="af-soft">set aside ${esc(new Date(p.shelvedAt || Date.now()).toLocaleDateString())}</span></span><button type="button" class="btn ghost small" data-act="proj-back-in" data-id="${esc(p.id)}">Bring back</button></li>`)
              .join('')}</ul>`
          : ''
      }
    </section>
    ${exampleHTML()}`;
  }
  function exampleHTML() {
    return `<details class="room-section af-example"><summary>An example from the book</summary>
      <p class="af-soft">The Giantbreaker’s Wrath, with its three possible results.</p>
      ${card.cardHTML(sample.SAMPLE_ITEM).replace(/<div class="card-actions">[\s\S]*?<\/div>/, '')}
    </details>`;
  }

  function projectView(f, p) {
    const c = calc(f, p);
    const gm = isGM();
    let body = '';
    if (p.status === 'draft') body = (gm ? gmDraftBox(f, p) : '') + wizard(f, p, c);
    else if (p.status === 'withGM') body = gm ? gmScreen(f, p, c) : waitingHTML(f, p, c);
    else if (p.status === 'approved') body = (gm ? gmScreen(f, p, c) : approvedHTML(f, p, c)) + rollPanel(f, p, c);
    else if (p.status === 'rolled') body = rollPanel(f, p, c) + resultPanel(f, p, c);
    return `${crumb('All projects', 'forge')}
      <div class="af-status"><span class="af-chip af-chip-${esc(p.status)}">${esc(statusOf(p))}</span><b>${esc(p.name || c.label)}</b></div>
      ${body}`;
  }

  // A GM looking at a draft (often the same person testing on one device) can take it straight to the GM screen.
  function gmDraftBox(f, p) {
    const other = activeProject(f, p.id);
    return `<section class="room-section af-gm">
      <h2>${gmTag} Still the player’s draft</h2>
      <p>The player hasn’t sent this yet. You can set it up now: it moves to your GM screen, filled in from what’s here.</p>
      ${other ? `<p class="af-warn">One project at a time: ${esc(other.name || calc(f, other).label)} is underway. Finish or set it aside first.</p>` : ''}
      <p class="af-warn" id="afTakeMsg" role="alert" hidden></p>
      <button type="button" class="btn" data-act="gm-take" ${other ? 'disabled' : ''}>Set it up as GM now</button>
    </section>`;
  }

  // ----- Player: one step at a time -----
  function wizard(f, p, c) {
    const at = STEPS.findIndex(([k]) => k === p.step);
    const nav = `<ol class="af-steps" aria-label="Steps">${STEPS.map(([k, l], i) => `<li><button type="button" data-act="step" data-step="${k}" ${i === at ? 'aria-current="step"' : ''} class="${i < at ? 'done' : ''}">${i + 1}. ${l}</button></li>`).join('')}</ol>`;
    const nextBack = (back, next, nextLabel = 'Next') => `<div class="af-nav">${back ? `<button type="button" class="btn ghost" data-act="step" data-step="${back}">Back</button>` : '<span></span>'}${next ? `<button type="button" class="btn" data-act="step" data-step="${next}">${nextLabel}</button>` : ''}</div>`;
    let step = '';
    if (p.step === 'what') step = stepWhat(f, p, c) + nextBack('', 'materials');
    else if (p.step === 'materials') step = stepMaterials(f, p, c) + nextBack('what', 'hope');
    else if (p.step === 'hope') step = stepHope(f, p, c) + nextBack('materials', 'check');
    else step = stepCheck(f, p, c) + nextBack('hope', '');
    return `${nav}<section class="room-section af-step">${step}</section>`;
  }

  function stepWhat(f, p, c) {
    const items = f.items.filter((i) => !i.gone);
    const groups = [['weapon', 'Weapon'], ['armour', 'Armour'], ['accessory', 'Trinket or accessory']];
    const opts = R.ITEMS.filter((i) => i.show === p.group && i.key !== 'other').map((i) => [i.key, i.label]).concat([['other', 'Other / custom']]);
    return `<h2>What are you making?</h2>
      <div class="af-seg af-seg-wide" role="group" aria-label="Kind of item">${groups.map(([k, l]) => `<button type="button" data-act="group" data-group="${k}" aria-pressed="${p.group === k}">${l}</button>`).join('')}</div>
      ${select('afPItem', 'Item', p.item, opts, { bind: 'p.item' })}
      ${p.item === 'other' ? `${field('afPCustom', 'What is it?', p.customName, { bind: 'p.customName', ph: 'A war fan, a lantern, a mask…' })}${select('afPFam', 'Closest item family', p.family, ['', ...R.ALL_ITEM_FAMILIES], { bind: 'p.family' })}` : ''}
      ${c.it.small ? check('afPSmall', 'For a Small wearer', p.small, { bind: 'p.small' }) : ''}
      ${select('afPMode', 'New, or improve something you own?', p.mode, [['new', 'Make it new'], ['reinforce', 'Reinforce something I own (half the CU)'], ['infuse', 'Add magic to something I own']], { bind: 'p.mode' })}
      ${p.mode !== 'new' ? select('afPBase', 'Which item?', p.baseId, [['', 'Choose an item…'], ...items.map((i) => [i.id, i.name])], { bind: 'p.baseId', hint: items.length ? 'A setback leaves it intact. A catastrophe can destroy it.' : 'Add it in the Armoury first.' }) : ''}
      <p class="af-soft">${c.need == null ? 'Your GM sets how many Crafting Units this needs.' : p.mode === 'infuse' ? 'It already has its structure: only magical ingredients are needed.' : `Needs <b>${c.need} CU</b> of structural material${p.mode === 'reinforce' ? ' to reinforce' : ''}.`}</p>`;
  }

  function stepMaterials(f, p, c) {
    const rows = D.stock(f);
    const pk = state.pick;
    const cats = D.stockedCategories(rows);
    if (pk.cat && !cats.includes(pk.cat)) Object.assign(pk, { cat: '', rar: '', id: '' });
    const rars = pk.cat ? D.stockedRarities(rows, pk.cat) : [];
    if (pk.rar && !rars.includes(pk.rar)) Object.assign(pk, { rar: '', id: '' });
    const vars = pk.cat && pk.rar ? D.variants(rows, pk.cat, pk.rar) : [];
    if (vars.length === 1) pk.id = vars[0].m.id;
    if (pk.id && !vars.some((x) => x.m.id === pk.id)) pk.id = '';
    const chosen = vars.find((x) => x.m.id === pk.id);
    const qtyOpts = chosen ? (chosen.m.unit === 'CU' ? Array.from({ length: Math.floor(chosen.left * 2) }, (_, i) => (i + 1) / 2) : Array.from({ length: Math.floor(chosen.left) }, (_, i) => i + 1)) : [];
    const derived = D.mainFamily(f, p);
    return `<h2>Which materials will you use?</h2>
      <p class="af-soft">Picked from your Inventory and set aside for this project.</p>
      ${
        c.used.length
          ? `<ul class="af-use">${c.used.map((x) => `<li><span><b>${esc(D.matName(x.m))}</b> ${pill(x.m.rarity)} <span class="af-soft">× ${fmt(x.q)} ${D.unitLabel(x.m, x.q)}</span></span><button type="button" class="btn ghost small" data-act="use-del" data-id="${esc(x.m.id)}" aria-label="Remove ${esc(D.matName(x.m))}">Remove</button></li>`).join('')}</ul>`
          : '<p>No materials picked yet.</p>'
      }
      ${c.need != null && p.mode !== 'infuse' ? `<p class="${c.have >= c.need ? 'af-ok' : 'af-warn'}">${fmt(c.have)} of ${c.need} CU picked.</p>` : ''}
      ${
        cats.length
          ? `<div class="af-picker"><h3>Add a material</h3>
            ${select('afPkCat', 'Category', pk.cat, [['', 'Choose…'], ...cats], { attr: 'data-pick="cat"', redraw: false })}
            ${pk.cat ? select('afPkRar', 'Rarity', pk.rar, [['', 'Choose…'], ...rars], { attr: 'data-pick="rar"', redraw: false }) : ''}
            ${vars.length > 1 ? select('afPkVar', 'Which one?', pk.id, [['', 'Choose…'], ...vars.map((x) => [x.m.id, `${D.matName(x.m)} (${fmt(x.left)} ${D.unitLabel(x.m, x.left)} left)`])], { attr: 'data-pick="id"', redraw: false }) : chosen ? readout('Material', `${D.matName(chosen.m)} (${fmt(chosen.left)} ${D.unitLabel(chosen.m, chosen.left)} left)`) : ''}
            ${chosen ? select('afPkQty', `How many ${chosen.m.unit === 'CU' ? 'CU' : ''}`.trim(), qtyOpts[0], qtyOpts.map((q) => [q, fmt(q)]), { redraw: false }) : ''}
            ${chosen ? '<button type="button" class="btn small" data-act="use-add">Add to this project</button>' : ''}
          </div>`
          : `<p class="af-soft">${f.materials.some((m) => !m.gone) ? 'Everything in your inventory is already set aside.' : 'Your inventory is empty.'}</p>`
      }
      <p><button type="button" class="btn ghost small" data-act="go" data-view="inventory">Add materials to my inventory</button></p>
      ${select('afPMat', 'Main material (for the blueprint check)', p.materialPick, [['', `From my materials${derived ? `: ${derived}` : ''}`], ...R.MATERIAL_FAMILIES], { bind: 'p.materialPick' })}`;
  }

  function stepHope(f, p, c) {
    return `<h2>What are you hoping it will do?</h2>
      ${field('afPName', 'Name (optional)', p.name, { bind: 'p.name', ph: c.label })}
      ${area('afPAmb', 'What do you hope to create?', p.ambition, { bind: 'p.ambition', ph: 'A two-handed axe that burns enemies, using my fire dragon’s claw.' })}
      ${select('afPRar', 'How strong are you hoping for?', p.rarity, [['Mundane', 'Plain (no magic)'], ...R.RARITIES], { bind: 'p.rarity', hint: 'Your GM decides the final rarity. The rarity of your materials doesn’t set it.' })}`;
  }

  function rulesBox(f, p, c) {
    const procText = {
      four: `Four stage rolls, added together: DC ${c.dc} per stage, <b>${c.target}</b> total.`,
      single: `One roll against DC ${R.STAGE_DC[R.rarityIndex(c.dcRarity)]}.`,
      auto: c.proc.plain ? 'No roll: your GM’s setting for plain items.' : 'Automatic success, with the right materials, time and workshop.',
      'not-allowed': 'More than one rarity above your rank: not a standard attempt. Only your GM can make a story exception.',
    }[c.proc.kind];
    const why = diceReason(c);
    return `<div class="af-checks">
      <p class="${c.bp ? 'af-ok' : 'af-warn'}">${c.bp ? esc(`${bpName(c.bp)}.`) : esc(c.material ? `No suitable blueprint or training (${c.family || 'item'} in ${c.material}, up to ${c.dcRarity}).` : 'No materials picked yet, so no blueprint can match.')}</p>
      ${c.proc.aboveRank ? '<p class="af-warn">One rarity above your rank: +5 to every stage DC (+20 to the total).</p>' : ''}
      <p><b>${procText}</b> ${why.text ? esc(why.text) : ''}</p>
      ${c.need != null && p.mode !== 'infuse' ? `<p>${fmt(c.have)} of ${c.need} CU picked.</p>` : ''}
      <p class="af-soft">Binder: ${esc(R.binderGuide(c.dcRarity, c.mundane))} Time: ${esc(c.hours)}.</p>
    </div>
    ${c.proc.aboveRank ? `<blockquote class="af-warning"><p>“The forge respects neither titles nor courage. This plan is beyond what you have proved you can bind. Bring it to the anvil if you wish, but know that a single mistake may leave you holding nothing at all.”</p><p>Catastrophe can destroy the materials you commit, and anything already on the anvil.</p></blockquote>` : ''}`;
  }

  function requestSummary(f, p, c) {
    return `<dl class="af-summary">
      <div><dt>Making</dt><dd>${esc(c.label)}${p.small ? ' (Small)' : ''}${p.mode === 'reinforce' ? ' · reinforcing' : p.mode === 'infuse' ? ' · adding magic' : ''}${p.baseId ? ` · ${esc(f.items.find((i) => i.id === p.baseId)?.name || '')}` : ''}</dd></div>
      <div><dt>Materials</dt><dd>${c.used.length ? c.used.map((x) => `${esc(D.matName(x.m))} (${esc(x.m.rarity)}) × ${fmt(x.q)} ${D.unitLabel(x.m, x.q)}`).join('<br>') : '<i>None picked</i>'}</dd></div>
      <div><dt>Hoping for</dt><dd>${esc(rarityName(p.rarity))}</dd></div>
      <div><dt>Their words</dt><dd>${p.ambition ? `“${esc(p.ambition)}”` : '<i>Nothing written</i>'}</dd></div>
    </dl>`;
  }

  function stepCheck(f, p, c) {
    const selfOK = c.mundane && f.settings.plainSelfService;
    const other = activeProject(f, p.id);
    return `<h2>Check and send</h2>
      ${requestSummary(f, p, c)}
      ${f.recipes.length ? select('afPRec', 'Made this exact item before?', p.recipeId, [['', 'No, a new design'], ...f.recipes.map((r) => [r.id, r.name])], { bind: 'p.recipeId' }) : ''}
      ${check('afPExam', 'This is a Guild or mentor trial (always four stages)', p.exam, { bind: 'p.exam' })}
      ${rulesBox(f, p, c)}
      ${other ? `<p class="af-warn">One project at a time: ${esc(other.name || calc(f, other).label)} is underway. This one stays saved as a draft.</p>` : ''}
      <p class="af-warn" id="afSendMsg" role="alert" hidden></p>
      <div class="af-actions">
        ${selfOK ? '<button type="button" class="btn" data-act="proj-self">Start forging (plain item)</button>' : ''}
        <button type="button" class="btn ${selfOK ? 'ghost' : ''}" data-act="proj-send" ${c.proc.kind === 'not-allowed' && !isGM() ? 'disabled' : ''}>Ask my GM</button>
      </div>
      <p class="af-aside"><button type="button" class="btn ghost small" data-act="proj-drop">${state.confirmDrop === p.id ? 'Tap again to set it aside' : 'Set this project aside'}</button> <span class="af-soft">You can bring it back from the Forge.</span></p>`;
  }

  function waitingHTML(f, p, c) {
    return `<section class="room-section af-wait"><h2>${p.gm.later ? 'Your GM will look at this later' : 'Waiting for your GM'}</h2>
      <p>Your project is saved. Your GM checks the whole design, sets the rarity and plans the possible results before you roll.</p>
      ${requestSummary(f, p, c)}
      ${p.gm.note ? `<p><b>From your GM:</b> ${esc(p.gm.note)}</p>` : ''}
      ${linkHelp()}
      <p><button type="button" class="btn ghost small" data-act="proj-edit">Change my request</button></p>
    </section>`;
  }

  function approvedHTML(f, p, c) {
    const changed = p.gm.itemKey && p.gm.itemKey !== p.item;
    return `<section class="room-section"><h2>${p.gm.self ? 'Ready to forge' : 'Your GM approved it'}</h2>
      ${changed ? `<p class="af-banner">Your GM changed the item to <b>${esc(c.label)}</b>.</p>` : ''}
      ${readout('Item', c.label)}${readout('Rarity', rarityName(c.rarity))}${readout('Attunement', p.gm.attune ? 'Required' : 'Not required')}${readout('Workbench time', p.gm.hours ? `${p.gm.hours} hours` : c.hours)}
      ${p.gm.binder ? readout('Binder', p.gm.binder) : ''}${p.gm.note ? `<p>${esc(p.gm.note)}</p>` : ''}
      ${
        p.gm.resultType === 'one' || c.proc.kind !== 'four'
          ? `<div class="af-agreed"><b>Agreed result</b>${p.gm.agreed ? `<p>${esc(D.describe(p.gm.agreed).join('\n'))}</p>` : `<p>${esc(p.gm.oneResult)}</p>`}</div>`
          : '<p>Your GM has planned three possible versions: <b>Sound</b>, <b>Refined</b> and <b>Exceptional</b>. A better total earns a better one. An unused natural 20 lets you choose.</p>'
      }
    </section>`;
  }

  // ----- GM: decisions, not paperwork -----
  function gmScreen(f, p, c) {
    const h = cardsFor(state.hidden, p);
    const b = h.base;
    if (!b.name) b.name = p.name || c.label;
    const base = fullBase(p, state.hidden, c);
    const cap = R.bonusCap(c.it.show, c.itemKey, c.rarity);
    const ideas = D.ideasFor([p.ambition, p.name, ...c.used.map((x) => `${x.m.origin} ${x.m.category}`)], f.settings.ideas);
    const single = c.proc.kind !== 'four' || c.mundane;
    const resultType = single ? 'one' : p.gm.resultType;
    const vers = ['sound', 'refined', 'exceptional'].map((k) => [k, D.resolve(base, h[k])]);
    const allSame = vers.every(([, s]) => D.sameRules(s, vers[0][1]));
    const opts = R.ITEMS.map((i) => [i.key, i.key === 'other' ? `Other: ${p.customName || 'custom'}` : i.label]);
    const bonusOpts = [0, 1, 2, 3].map((n) => [n, n ? `+${n}` : '+0 (none)']);
    const versionHTML = (k) => {
      const v = h[k];
      const s = D.resolve(base, v);
      return `<div class="af-version">
        <h4>${R.BANDS[k]}</h4>
        ${check(`afV${k}Same`, 'Same as the base item', v.same, { bind: `h.cards.${p.id}.${k}.same` })}
        ${
          v.same
            ? ''
            : `<div class="af-row">
                ${select(`afV${k}B`, 'Bonus', v.bonus, [['', 'Same'], ...bonusOpts], { bind: `h.cards.${p.id}.${k}.bonus` })}
                ${select(`afV${k}N`, 'Extra dice', v.dmgN, [['', 'Same'], [0, 'None'], 1, 2, 3, 4], { bind: `h.cards.${p.id}.${k}.dmgN` })}
                ${select(`afV${k}D`, 'Die', v.dmgDie, [['', 'Same'], ...D.DIE_SIZES], { bind: `h.cards.${p.id}.${k}.dmgDie` })}
                ${select(`afV${k}T`, 'Type', v.dmgType, [['', 'Same'], ...D.DAMAGE_TYPES], { bind: `h.cards.${p.id}.${k}.dmgType` })}
              </div>
              ${area(`afV${k}E`, 'Added effect', v.effect, { bind: `h.cards.${p.id}.${k}.effect`, ph: 'Added to the base item’s effect. Blank adds nothing.' })}
              ${field(`afV${k}L`, 'Different limits', v.limits, { bind: `h.cards.${p.id}.${k}.limits`, ph: 'Blank keeps the base item’s limits' })}`
        }
        <p class="af-preview">${esc(D.summary(s))}${cap != null && num(s.bonus) > cap ? ` <span class="af-warn">Above the book’s usual +${cap} for ${esc(c.rarity)}.</span>` : ''}</p>
      </div>`;
    };
    const locked = p.status === 'rolled';
    return `
    <section class="room-section af-gm">
      <h2>${gmTag} The request</h2>
      ${requestSummary(f, p, c)}
      ${readout('Forger', `${f.rank}${f.trade1 ? `, ${f.trade1}` : ''}`)}
      ${rulesBox(f, p, c)}
    </section>
    <section class="room-section af-gm">
      <h2>${gmTag} The base item</h2>
      <div class="af-row">
        ${select('afGItem', 'Item type', c.itemKey, opts, { bind: 'p.gm.itemKey', dis: locked })}
        ${select('afGRar', 'Final rarity', c.rarity, [['Mundane', 'Plain (no magic)'], ...R.RARITIES], { bind: 'p.gm.rarity', dis: locked })}
      </div>
      ${field('afGName', 'Name', b.name, { bind: `h.cards.${p.id}.base.name` })}
      ${check('afGAtt', 'Needs attunement', p.gm.attune, { bind: 'p.gm.attune', dis: locked })}
      ${c.rarity === 'Legendary' ? check('afGMp', 'Bespoke Grandmaster masterpiece (DC 25, total 100)', p.gm.masterpiece, { bind: 'p.gm.masterpiece', dis: locked }) : ''}
      ${
        c.mundane
          ? '<p class="af-soft">A plain item: no bonus, no magic, no binder.</p>'
          : `<div class="af-row">
        ${select('afGBonus', c.it.show === 'weapon' ? 'Attack and damage bonus' : c.it.show === 'armour' ? 'Armor Class bonus' : 'Bonus', b.bonus, bonusOpts, { bind: `h.cards.${p.id}.base.bonus` })}
        ${select('afGLook', 'Look (flavour only)', b.look, D.LOOKS, { bind: `h.cards.${p.id}.base.look` })}
      </div>
      ${cap != null && num(b.bonus) > cap ? `<p class="af-warn">The book’s guide is up to +${cap} for ${/^[UA]/.test(c.rarity) ? 'an' : 'a'} ${esc(c.rarity)} ${esc(c.it.show === 'weapon' ? 'weapon' : c.itemKey === 'shield' ? 'shield' : 'piece of armour')}.</p>` : ''}
      ${b.look === 'Other' ? field('afGLookO', 'Describe the look', b.lookOther, { bind: `h.cards.${p.id}.base.lookOther` }) : ''}
      <p class="af-soft">A fiery look doesn’t deal fire damage. Add any damage or effect below.</p>
      ${area('afGEffect', 'Mechanical effect', b.effect, { bind: `h.cards.${p.id}.base.effect`, ph: 'What it actually does in play. Blank means no special effect.' })}
      <div class="af-row">
        ${select('afGDN', 'Extra damage dice', b.dmgN, [[0, 'None'], 1, 2, 3, 4], { bind: `h.cards.${p.id}.base.dmgN` })}
        ${num(b.dmgN) > 0 ? select('afGDD', 'Die', b.dmgDie, D.DIE_SIZES, { bind: `h.cards.${p.id}.base.dmgDie` }) : ''}
        ${num(b.dmgN) > 0 ? select('afGDT', 'Damage type', b.dmgType, D.DAMAGE_TYPES, { bind: `h.cards.${p.id}.base.dmgType` }) : ''}
      </div>
      ${num(b.dmgN) > 0 ? select('afGDW', 'When', b.dmgWhen, D.WHEN, { bind: `h.cards.${p.id}.base.dmgWhen` }) : ''}
      <div class="af-row">
        ${field('afGUses', 'Uses and recharge', b.uses, { bind: `h.cards.${p.id}.base.uses`, ph: 'e.g. 3 charges, regain all at dawn' })}
        ${field('afGSave', 'Saving throw DC', b.saveDC, { bind: `h.cards.${p.id}.base.saveDC`, ph: R.SAVE_DC[c.rarity] ? `Suggested ${R.SAVE_DC[c.rarity]}` : '' })}
      </div>
      ${field('afGLim', 'Limits', b.limits, { bind: `h.cards.${p.id}.base.limits`, ph: 'Targets, range, duration, once per turn…' })}
      ${field('afGBinder', 'Binder: needed? why or why not', p.gm.binder, { bind: 'p.gm.binder', dis: locked, hint: R.binderGuide(c.dcRarity) })}
      <div class="af-row">
        ${field('afGExtra', 'Extra magical properties', p.gm.extra, { type: 'number', bind: 'p.gm.extra', min: 0, redraw: true, dis: locked, hint: `Time: ${c.hours}` })}
        ${field('afGHours', 'Hours rolled', p.gm.hours, { type: 'number', bind: 'p.gm.hours', min: 0, dis: locked })}
      </div>`
      }
      ${area('afGNote', 'Note to the player (they see this)', p.gm.note, { bind: 'p.gm.note', dis: locked, ph: 'Workshop, time, anything they should know…' })}
    </section>
    ${
      c.mundane
        ? ''
        : `<section class="room-section af-gm">
      <h2>${gmTag} Ideas from the request</h2>
      ${
        ideas.length
          ? `<ul class="af-ideas">${ideas.map((e, i) => `<li><div><b>${esc(e.theme)}</b> <span class="af-soft">(from “${esc(e.hits.join('”, “'))}”)</span><br>${esc(e.idea)}</div><button type="button" class="btn ghost small" data-act="idea-use" data-i="${i}">Use as a starting point</button></li>`).join('')}</ul>
             <p class="af-soft">Ideas only fill in the effect text for you to edit. They never add bonuses or dice. Ignore them all if you have your own idea.</p>`
          : '<p class="af-soft">No ideas from these words. Write your own in the effect box.</p>'
      }
    </section>`
    }
    <section class="room-section af-gm">
      <h2>${gmTag} Possible results</h2>
      ${single ? `<p class="af-soft">${c.mundane ? 'A plain item has one result.' : 'One roll or automatic: the book says agree one result before rolling.'}</p>` : `<div class="af-seg af-seg-wide" role="group" aria-label="Results">
        <button type="button" data-act="rtype" data-v="cards" aria-pressed="${resultType === 'cards'}" ${locked ? 'disabled' : ''}>Three hidden versions</button>
        <button type="button" data-act="rtype" data-v="one" aria-pressed="${resultType === 'one'}" ${locked ? 'disabled' : ''}>One agreed result</button></div>`}
      ${
        resultType === 'one'
          ? `<div class="af-agreed"><b>The agreed result (the player sees this)</b><p>${esc(D.describe(base).join('\n'))}</p></div>`
          : `<p class="af-soft">Each version starts as the base item. Change only what should differ, all within ${esc(c.rarity)}. The player never sees these until you reveal one.</p>
             ${['sound', 'refined', 'exceptional'].map(versionHTML).join('')}
             ${allSame ? '<p class="af-ok">All three are the same item. The player gets it without choosing between identical cards.</p>' : ''}`
      }
      ${
        p.status === 'withGM'
          ? `<p class="af-warn" id="afApproveMsg" role="alert" hidden></p>
             <div class="af-actions"><button type="button" class="btn" data-act="gm-approve">Approve: ready to forge</button>
             <button type="button" class="btn ghost" data-act="gm-later">Review later</button>
             <button type="button" class="btn ghost small" data-act="gm-back">Send back to the player</button></div>`
          : p.status === 'approved'
            ? '<p class="af-soft">Approved. You can still change things until the dice are rolled.</p><button type="button" class="btn ghost small" data-act="gm-unapprove">Take back the approval</button>'
            : ''
      }
    </section>`;
  }

  function linkHelp() {
    if (!online) return `<p>On this phone: hand it to your GM, who switches to <b>GM</b> view at the top.</p>`;
    if (online.lock === 'player') return `<p>Your GM, <b>${esc(online.gmName)}</b>, finds this in their players’ list at the top of the Arcane Forge. Or show them this QR to open it straight away.</p><button type="button" class="btn ghost small" data-act="show-open-qr">Show my GM a QR</button><div id="afQrBox"></div>`;
    return `<p>Link your GM first: tap their name, or show them a QR code. Then they can approve your projects.</p><button type="button" class="btn small" data-act="link-gm">Link to my GM</button><div id="afQrBox"></div>`;
  }

  // ----- The rolls, one stage at a time, typed in from the real dice -----
  function rollPanel(f, p, c) {
    const locked = p.status === 'rolled' && !isGM();
    const done = p.status === 'rolled';
    const res = rollsResult(f, p, c);
    const why = diceReason(c);
    const dis = locked || done;
    const bonusLine = `d20 ${sign(num(p.ability))} ability ${sign(num(p.prof))} proficiency${c.spec ? ` +${c.spec} trade` : ''} = <b>${sign(c.baseMod)}</b>`;
    const bonusBox = done
      ? ''
      : `<div class="af-bonus"><h3>Your roll bonus: ${sign(c.baseMod)}</h3>
        <div class="af-row">
          ${field('afPAbil', 'Ability modifier', p.ability, { type: 'number', bind: 'p.ability', redraw: true })}
          ${field('afPProf', 'One proficiency bonus', p.prof, { type: 'number', bind: 'p.prof', redraw: true })}
        </div>
        ${R.specBonus(f.rank) ? check('afPTrade', `My trade applies (+${R.specBonus(f.rank)})`, p.tradeApplies, { bind: 'p.tradeApplies' }) : ''}
        <p class="af-soft">Each roll: ${bonusLine}. Never add proficiency twice.</p>
      </div>`;
    let body = '';
    if (c.proc.kind === 'four') {
      const at = done ? 4 : Math.min(4, Math.max(0, num(p.at)));
      const stageOK = (s) => validDie(s.d1) && (!res.twoDice || validDie(s.d2));
      const doneRows = p.stages
        .slice(0, at)
        .map((s, i) => {
          const row = res.rows?.[i];
          const kept = row && validDie(row.kept) ? row.kept : null;
          return `<li class="af-stage-done"><span><b>Stage ${i + 1}</b> · ${esc(c.stageNames[i])}</span><span>${res.twoDice ? `${esc(s.d1)} and ${esc(s.d2)}, kept ` : ''}${kept ?? '?'}${kept === 20 ? ' (nat 20)' : kept === 1 ? ' (nat 1)' : ''}${row?.rerolled ? ' after Steady Hand' : ''} ${sign(row ? row.mod : 0)} = <b>${row && kept ? row.total : '?'}</b></span>${dis ? '' : `<button type="button" class="btn ghost small" data-act="stage-go" data-i="${i}" aria-label="Change stage ${i + 1}">Change</button>`}</li>`;
        })
        .join('');
      const running = res.rows ? res.rows.slice(0, at).reduce((a, r) => a + (validDie(r.kept) ? r.total : 0), 0) : 0;
      let current = '';
      if (at < 4) {
        const s = p.stages[at];
        current = `<div class="af-stage-now">
          <h3>Stage ${at + 1} of 4: ${esc(c.stageNames[at])}</h3>
          <p class="af-soft">DC ${c.dc} for this stage. Stages can miss and still be rescued: only the total of all four counts.</p>
          <p class="af-why ${why.two ? 'two' : ''}">${esc(why.text)}</p>
          <div class="af-row af-dice">
            ${field(`afS${at}a`, why.two ? 'First d20' : 'Your d20', s.d1, { type: 'number', bind: `p.stages.${at}.d1`, min: 1, max: 20, redraw: true })}
            ${why.two ? field(`afS${at}b`, 'Second d20', s.d2, { type: 'number', bind: `p.stages.${at}.d2`, min: 1, max: 20, redraw: true }) : ''}
            ${field(`afS${at}m`, 'Bonus', s.mod === '' ? c.baseMod : s.mod, { type: 'number', bind: `p.stages.${at}.mod`, redraw: true })}
          </div>
          ${check(`afS${at}h`, 'A qualified helper assisted this stage (+2)', s.help, { bind: `p.stages.${at}.help` })}
          ${res.rows?.[at] && validDie(res.rows[at].kept) ? `<p class="af-stage-total">Kept <b>${res.rows[at].kept}</b>${res.twoDice ? ' (the lower die)' : ''} ${sign(res.rows[at].mod)} = <b>${res.rows[at].total}</b></p>` : ''}
          <button type="button" class="btn" data-act="stage-next" ${stageOK(s) ? '' : 'disabled'}>${at === 3 ? 'See the total' : `Next: stage ${at + 2}`}</button>
        </div>`;
      }
      const steady =
        at === 4 && R.hasSteadyHand(f.rank) && res.rows?.some((r) => r.kept === 1 || r.rerolled)
          ? `<div class="af-steady"><h3>Master’s Steady Hand</h3><p>Once this project, reroll one natural 1. The new die stands, even if it’s another 1.</p>
            <div class="af-row">${select('afRrS', 'Stage', p.reroll.stage, [['', 'Not used'], ...[0, 1, 2, 3].map((i) => [String(i), `Stage ${i + 1}`])], { bind: 'p.reroll.stage', dis })}
            ${field('afRrD', 'New die', p.reroll.die, { type: 'number', bind: 'p.reroll.die', min: 1, max: 20, redraw: true, dis })}</div></div>`
          : '';
      body = `${at < 4 ? '' : `<p class="af-why ${why.two ? 'two' : ''}">${esc(why.text)}</p>`}
        ${doneRows ? `<ol class="af-stages">${doneRows}</ol>` : ''}
        ${at > 0 && at < 4 ? `<p class="af-soft af-center">Running total ${running} · needed ${c.target} by the end</p>` : ''}
        ${current}${steady}
        ${at === 4 && res.complete ? `<p class="af-sum">Total <b>${res.sum}</b> of ${res.target} (${sign(res.margin)})${res.cancelled ? ` · ${res.cancelled} natural 1 cancelled by a 20` : ''}</p>` : ''}`;
    } else if (c.proc.kind === 'single') {
      body = `<p class="af-why ${why.two ? 'two' : ''}">${esc(why.text)}</p>
      <p class="af-soft">A kept natural 1 is a catastrophe.</p>
      <div class="af-row af-dice">
        ${field('afSg1', why.two ? 'First d20' : 'Your d20', p.single.d1, { type: 'number', bind: 'p.single.d1', min: 1, max: 20, redraw: true, dis })}
        ${why.two ? field('afSg2', 'Second d20', p.single.d2, { type: 'number', bind: 'p.single.d2', min: 1, max: 20, redraw: true, dis }) : ''}
        ${field('afSgM', 'Bonus', p.single.mod === '' ? c.baseMod : p.single.mod, { type: 'number', bind: 'p.single.mod', redraw: true, dis })}
      </div>
      ${
        R.hasSteadyHand(f.rank) && res.complete && (res.kept === 1 || res.rerolled)
          ? `<div class="af-steady"><h3>Master’s Steady Hand</h3><p>Once this project, reroll one natural 1. The new die stands, even if it’s another 1.</p>
            ${field('afSgR', 'New die', p.single.reroll ?? '', { type: 'number', bind: 'p.single.reroll', min: 1, max: 20, redraw: true, dis })}</div>`
          : ''
      }
      ${res.complete ? `<p class="af-sum">Kept ${res.kept}${res.rerolled ? ' after Steady Hand' : ''} → total <b>${res.total}</b> against DC ${res.dc}</p>` : ''}`;
    } else if (c.proc.kind === 'auto') {
      body = `<p>${c.proc.plain ? 'No roll needed: your GM’s setting for plain items.' : 'No roll needed: an exact familiar recipe well below your rank.'} It still takes the full time and materials.</p>`;
    } else {
      body = '<p class="af-warn">This rarity is beyond a standard attempt for your rank.</p>';
    }
    const canLock = res.complete && (c.proc.kind !== 'four' || num(p.at) >= 4);
    return `<section class="room-section">
      <h2>${done ? 'The rolls' : 'Forge it'}</h2>
      ${c.proc.kind === 'auto' || c.proc.kind === 'not-allowed' ? '' : bonusBox}
      ${body}
      ${p.status === 'approved' && (c.proc.kind !== 'four' || num(p.at) >= 4) ? `<p class="af-warn" id="afRollMsg" role="alert" hidden></p><button type="button" class="btn" data-act="proj-roll" ${canLock ? '' : 'disabled'}>${c.proc.kind === 'auto' ? 'Record the success' : 'Lock in the result'}</button>` : ''}
      ${done && isGM() ? '<button type="button" class="btn ghost small" data-act="proj-unroll">Unlock the rolls</button>' : ''}
    </section>`;
  }

  // ----- After the dice -----
  function cardFace(spec) {
    return `<p>${esc(D.describe(spec).join('\n'))}</p>`;
  }
  function revealedSpec(r) {
    if (!r) return null;
    if (r.spec) return r.spec;
    return { ...D.blankSpec(), effect: r.text || '', limits: r.limits || '' }; // first-version cards
  }

  function resultPanel(f, p, c) {
    if (!p.result) return '';
    const r = p.result;
    const gm = isGM();
    const o = R.OUTCOMES[r.outcome] || { title: r.outcome === 'failed' ? 'Not made' : r.outcome, text: r.outcome === 'failed' ? 'The roll missed the DC. Your GM decides what that costs.' : '' };
    const success = r.outcome === 'success';
    const cards = p.gm.resultType === 'cards' && c.proc.kind === 'four' && !c.mundane;
    let body = `<div class="af-outcome af-o-${esc(r.outcome)}"><h3>${esc(o.title)}</h3><p>${esc(o.text)}</p>${r.why ? `<p class="af-soft">${esc(r.why)}</p>` : ''}</div>`;

    if (success && cards) {
      const earned = r.band;
      const want = earned === 'choose' ? ['sound', 'refined', 'exceptional'] : [earned];
      body += earned === 'choose' ? '<p><b>An unused natural 20!</b> All three versions are revealed and you choose.</p>' : `<p>Your total earned the <b>${esc(R.BANDS[earned])}</b> version.</p>`;
      if (gm && !want.some((b) => p.revealed[b])) body += `<button type="button" class="btn" data-act="reveal">Reveal ${earned === 'choose' ? 'all three versions' : `the ${R.BANDS[earned]} version`} to the player</button>`;
      const shown = ['sound', 'refined', 'exceptional'].filter((b) => p.revealed[b]);
      if (shown.length) {
        if (p.allSame) body += '<p class="af-soft">All three versions are the same item, so there’s nothing to choose between.</p>';
        body += `<div class="af-sealed">${shown
          .map((b) =>
            p.flipped[b] || gm
              ? `<article class="af-cardface"><p class="card-kind">${esc(p.allSame ? 'Your item' : R.BANDS[b])}</p>${cardFace(revealedSpec(p.revealed[b]))}
                ${earned === 'choose' && !p.allSame ? `<label class="af-check"><input type="radio" name="afChoose" value="${b}" data-act="choose" ${p.chosen === b ? 'checked' : ''}> <span>Choose ${esc(R.BANDS[b])}</span></label>` : ''}</article>`
              : `<button type="button" class="af-cardback" data-act="flip" data-band="${b}" aria-label="Turn over the ${esc(p.allSame ? 'item' : R.BANDS[b])} card"><span class="seal" aria-hidden="true">&amp;</span><span>${esc(p.allSame ? 'Your item' : R.BANDS[b])}</span><small>Tap to reveal</small></button>`
          )
          .join('')}</div>`;
      } else if (!gm) body += '<p>Waiting for your GM to reveal it.</p>';
    } else if (success) {
      body += p.gm.agreed ? `<div class="af-agreed"><b>Agreed result</b>${cardFace(p.gm.agreed)}</div>` : p.gm.oneResult ? `<div class="af-agreed"><b>Agreed result</b><p>${esc(p.gm.oneResult)}</p></div>` : '';
    }

    const makesItem = success || p.gmMake;
    const shownBands = ['sound', 'refined', 'exceptional'].filter((b) => p.revealed[b]);
    const ready = success
      ? cards
        ? r.band === 'choose' && !p.allSame
          ? Boolean(p.chosen) && shownBands.every((b) => p.flipped[b] || gm)
          : shownBands.length > 0 && shownBands.every((b) => p.flipped[b] || gm)
        : true
      : p.gmMake && p.gmText.trim();

    if (!success) {
      body += `<h3>What was lost</h3>
        ${gm ? '<p class="af-soft">Tick what is lost. Anything not ticked goes back to the inventory. The book: a setback doesn’t destroy everything; a catastrophe may.</p>' : '<p class="af-soft">Your GM ticks what is lost. Anything not ticked goes back to your inventory.</p>'}
        <ul class="af-lost">${c.used.map((x) => `<li>${check(`afLost${x.m.id}`, `${esc(D.matName(x.m))}: ${fmt(x.q)} ${D.unitLabel(x.m, x.q)}`, p.lost[x.m.id], { bind: `p.lost.${x.m.id}`, dis: !gm })}</li>`).join('')}
        ${p.baseId ? `<li>${check('afLostBase', `The base item: ${esc(f.items.find((i) => i.id === p.baseId)?.name || 'base')}`, p.baseLost, { bind: 'p.baseLost', dis: !gm })}</li>` : ''}</ul>
        ${c.binder && r.outcome !== 'catastrophe' ? `<div class="af-row">${field('afD6', 'Optional d6: what survives', p.d6, { type: 'number', bind: 'p.d6', min: 1, max: 6, redraw: true, dis: !gm })}</div>${R.survives(p.d6) ? `<p class="af-out">${esc(R.survives(p.d6).text)}</p>` : ''}` : ''}
        ${
          r.outcome !== 'catastrophe' && r.outcome !== 'setback' && (gm || p.gmMake)
            ? `${check('afGMake', 'The item is still made, as the GM describes', p.gmMake, { bind: 'p.gmMake', dis: !gm })}
               ${p.gmMake ? area('afGText', 'What it does now', p.gmText, { bind: 'p.gmText', dis: !gm, ph: 'Reduced function, a quirk or impairment…' }) : ''}`
            : ''
        }`;
    }

    const xp = R.xpAward({ rank: f.rank, rarity: c.dcRarity, success, firstNewDesign: !c.recipe });
    const base = p.baseId ? f.items.find((i) => i.id === p.baseId) : null;
    body += `<h3>${makesItem ? 'Finish' : 'Close the project'}</h3>
      ${
        makesItem && ready
          ? `${field('afFName', 'Item name', p.finish.name || base?.name || p.name || c.label, { bind: 'p.finish.name' })}
             <div class="af-row af-look">
               ${shapeSVG(c.it.shape, p.finish.metal, p.finish.accent, 'Preview')}
               <div>${field('afFMetal', 'Main colour', p.finish.metal, { type: 'color', bind: 'p.finish.metal', redraw: true })}
               ${field('afFAccent', 'Accent colour', p.finish.accent, { type: 'color', bind: 'p.finish.accent', redraw: true })}</div>
             </div>`
          : makesItem
            ? `<p class="af-soft">${success && cards && !shownBands.length ? 'Waiting for the reveal.' : 'Turn the card over first.'}</p>`
            : ''
      }
      <p>${xp.dice ? `Crafting XP: roll <b>${xp.dice}</b> (${esc(xp.text)})` : esc(xp.text)}</p>
      ${xp.dice ? field('afFXp', 'XP rolled', p.finish.xp, { type: 'number', bind: 'p.finish.xp', min: 0 }) : ''}
      <button type="button" class="btn" data-act="proj-finish" ${makesItem && !ready ? 'disabled' : ''}>${makesItem ? (base ? 'Finish and reveal the item' : 'Finish and reveal your item') : 'Close the project'}</button>`;
    return `<section class="room-section"><h2>The result</h2>${body}</section>`;
  }

  // ----- The Armoury and equipment -----
  function itemCardHTML(f, it, { editable = true } = {}) {
    const gm = isGM() && editable;
    const attunedCount = f.items.filter((i) => i.attuned && !i.gone).length;
    const look = it.spec ? D.lookText(it.spec) : '';
    const fields = [
      ['Type', it.label || ''],
      ['Rarity', rarityName(it.rarity)],
      ['Attunement', it.attune ? 'Required' : 'Not required'],
      it.band ? ['Version', R.BANDS[it.band] || it.band] : null,
      it.flawed ? ['Made', 'With a flaw'] : null,
      look ? ['Look', `${look} (flavour)`] : null,
      it.madeBy ? ['Made by', it.madeBy] : null,
      it.mark ? ['Maker’s mark', it.mark] : null,
      it.from ? ['Made from', it.from] : null,
      it.came?.from ? ['Came from', `${it.came.from} (traded)`] : null,
    ].filter(Boolean);
    return `<article class="af-item-card af-r-${rarityClass(it.rarity)}" id="afCard-${esc(it.id)}">
      <div class="af-item-pic">${shapeSVG(it.shape, it.look?.metal, it.look?.accent, it.name)}<span class="af-ph-note">Placeholder picture</span></div>
      <div class="af-item-body">
        <p class="card-kind">${esc(it.label || 'Item')}</p>
        <h3>${esc(it.name)}</h3>
        <dl class="card-fields">${fields.map(([l, v]) => `<div><dt>${esc(l)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        ${it.text ? `<p class="af-rules">${esc(it.text)}</p>` : ''}
        ${
          editable
            ? `${it.attune ? check(`afAtt${it.id}`, `Attuned (${attunedCount} of ${R.ATTUNE_LIMIT})`, it.attuned, { bind: `item.${it.id}.attuned`, dis: !it.attuned && attunedCount >= R.ATTUNE_LIMIT }) : ''}
              <details class="af-add"><summary>Change its look</summary>
                ${field(`afIN${it.id}`, 'Name', it.name, { bind: `item.${it.id}.name` })}
                ${select(`afISh${it.id}`, 'Shape', it.shape, SHAPES, { bind: `item.${it.id}.shape` })}
                ${field(`afIM${it.id}`, 'Main colour', it.look?.metal || '#9aa3ad', { type: 'color', bind: `item.${it.id}.look.metal`, redraw: true })}
                ${field(`afIA${it.id}`, 'Accent colour', it.look?.accent || '#c9a24a', { type: 'color', bind: `item.${it.id}.look.accent`, redraw: true })}
                <p class="af-soft">Looks never change the item’s rules.</p>
              </details>
              ${
                gm
                  ? `<details class="af-add"><summary>${gmTag} Edit the rules</summary>
                  ${select(`afIR${it.id}`, 'Rarity', it.rarity, [['Mundane', 'Plain (no magic)'], ...R.RARITIES], { bind: `item.${it.id}.rarity` })}
                  ${check(`afIAt${it.id}`, 'Needs attunement', it.attune, { bind: `item.${it.id}.attune` })}
                  ${select(`afIS${it.id}`, 'Shown in the armoury as', it.show, [['weapon', 'Weapon'], ['armour', 'Armour'], ['accessory', 'Accessory or trinket']], { bind: `item.${it.id}.show` })}
                  ${area(`afIT${it.id}`, 'What it does', it.text, { bind: `item.${it.id}.text` })}
                </details>`
                  : ''
              }
              <div class="card-actions"><button type="button" class="btn small" data-act="pdf" data-id="${esc(it.id)}">Download PDF</button>
              <button type="button" class="btn ghost small" data-act="go" data-view="market">Trade</button>
              <button type="button" class="btn ghost small" data-act="item-gone" data-id="${esc(it.id)}">Put away</button>
              <span class="af-soft" id="afPdfMsg-${esc(it.id)}" aria-live="polite"></span></div>
              <details class="af-add af-give" ${state.armGive === it.id ? 'open' : ''}><summary>Give away as a PDF</summary>
                <p class="af-soft">For a player without the app. You get the item’s PDF to send them, and the item leaves your Armoury for good. This is on trust.</p>
                <button type="button" class="btn ghost small ${state.armGive === it.id ? 'armed' : ''}" data-act="give-pdf" data-id="${esc(it.id)}">${state.armGive === it.id ? 'Tap again: download and give it away' : 'Give it away'}</button>
              </details>`
            : ''
        }
      </div>
    </article>`;
  }

  function armouryScene(f, { interactive = true } = {}) {
    const L = R.armouryLayout(f.items);
    const slot = (it, label, cls = '') =>
      it
        ? `<button type="button" class="af-slot filled ${cls}" ${interactive ? `data-act="open-item" data-id="${esc(it.id)}"` : 'disabled'} aria-label="${esc(it.name)}${interactive ? ': open its card' : ''}">${shapeSVG(it.shape, it.look?.metal, it.look?.accent, it.name)}<span>${esc(it.name)}</span></button>`
        : `<div class="af-slot ${cls}"><span>${label}</span></div>`;
    return `<div class="af-armoury" aria-label="Your armoury">
      <div class="af-rack"><b>Weapons rack</b>${[0, 1, 2].map((i) => slot(L.rack[i], `Rack ${i + 1}`)).join('')}</div>
      <div class="af-mannequin"><b>Mannequin</b><div class="af-figure">${slot(L.mannequin[0], 'Armour', 'af-big-slot')}</div><div class="af-pegs">${slot(L.pegs[0], 'Peg')}${slot(L.pegs[1], 'Peg')}</div></div>
      <div class="af-case"><b>Display case</b>${[0, 1, 2].map((i) => slot(L.shelves[i], `Shelf ${i + 1}`)).join('')}</div>
    </div>
    <p class="af-soft af-center">Shapes are placeholder pictures until the art is ready.</p>
    ${L.rest.length ? `<h3>Everything else</h3><ul class="af-rest">${L.rest.map((it) => `<li>${interactive ? `<button type="button" class="linkish" data-act="open-item" data-id="${esc(it.id)}">${esc(it.name)}</button>` : esc(it.name)} <span class="af-soft">${esc(rarityName(it.rarity))}</span></li>`).join('')}</ul>` : ''}`;
  }

  function armouryPage(f) {
    const seg = `<div class="af-seg af-seg-wide" role="group" aria-label="Armoury or equipment">
      <button type="button" data-act="armtab" data-v="armoury" aria-pressed="${state.armTab === 'armoury'}">Armoury</button>
      <button type="button" data-act="armtab" data-v="equipment" aria-pressed="${state.armTab === 'equipment'}">Equipment</button></div>`;
    return `${crumb()}${seg}${state.armTab === 'equipment' ? equipmentHTML(f) : armouryHTML(f)}`;
  }

  function armouryHTML(f) {
    const live = f.items.filter((i) => !i.gone);
    const open = live.find((i) => i.id === state.openItem);
    const order = (show, title) => {
      const rows = live.filter((i) => i.show === show);
      if (!rows.length) return '';
      return `<h3>${title}</h3><ol class="af-order">${rows
        .map(
          (it, i) => `<li><span>${esc(it.name)}</span>
          <span class="af-order-btns"><button type="button" class="btn ghost small" data-act="up" data-id="${esc(it.id)}" ${i === 0 ? 'disabled' : ''} aria-label="Move ${esc(it.name)} up">Up</button>
          <button type="button" class="btn ghost small" data-act="down" data-id="${esc(it.id)}" ${i === rows.length - 1 ? 'disabled' : ''} aria-label="Move ${esc(it.name)} down">Down</button></span></li>`
        )
        .join('')}</ol>`;
    };
    const ownOpts = R.ITEMS.filter((i) => i.key !== 'other').map((i) => [i.key, i.label]);
    return `
    <section class="room-section">
      <h2>The Armoury</h2>
      <p>Your top three weapons hang on the rack, your top armour on the mannequin with the next two on pegs, and your top three accessories in the case. Tap one to see its card.</p>
      ${armouryScene(f)}
    </section>
    ${open ? `<section class="room-section" id="afOpen"><h2>Item card</h2>${itemCardHTML(f, open)}</section>` : ''}
    <details class="room-section af-fold"><summary>What goes on show</summary>
      ${live.length ? `<p class="af-soft">Order only changes what’s displayed, not what you’re wearing.</p>${order('weapon', 'Weapons')}${order('armour', 'Armour')}${order('accessory', 'Accessories and trinkets')}` : '<p class="af-soft">Nothing yet. Finish a project, or add something you already own.</p>'}
    </details>
    <details class="room-section af-fold"><summary>Add something you already own</summary>
      <p class="af-soft">A bought base or a found item, so you can show it, wear it or improve it. Your GM can edit its rules.</p>
      ${field('afNIName', 'Name', '')}
      ${select('afNIType', 'Type', 'longsword', ownOpts, { redraw: false })}
      ${select('afNIRar', 'Rarity', 'Mundane', [['Mundane', 'Plain (no magic)'], ...R.RARITIES], { redraw: false })}
      ${check('afNIAtt', 'Needs attunement', false, { redraw: false })}
      ${area('afNIText', 'What it does', '', { ph: 'Optional' })}
      <button type="button" class="btn" data-act="item-add">Add to my armoury</button>
    </details>`;
  }

  function equipmentHTML(f) {
    const live = f.items.filter((i) => !i.gone);
    const attuned = live.filter((i) => i.attuned).length;
    const worn = (slot) => live.find((i) => i.id === f.equip[slot]);
    return `
    <section class="room-section">
      <h2>Equipment</h2>
      <p>What your character is wearing and carrying. This is separate from the armoury: a sword can be on the rack and in your hand.</p>
      <div class="af-equip">
        <svg class="af-body" viewBox="0 0 120 240" role="img" aria-label="Character outline (placeholder)">
          <circle cx="60" cy="26" r="18"/><rect x="52" y="44" width="16" height="10"/><path d="M30 56 H90 L96 120 H84 L80 74 V140 H40 V74 L36 120 H24 Z"/>
          <rect x="40" y="140" width="40" height="12"/><path d="M40 152 H58 L56 226 H40 Z M62 152 H80 V226 H64 Z"/>
        </svg>
        <ul class="af-slots">${R.SLOTS.map((slot, i) => {
          const it = worn(slot);
          return `<li>${select(`afEq${i}`, slot, it?.id || '', [['', 'Empty'], ...live.map((x) => [x.id, x.name])], { bind: `equip.${slot}` })}</li>`;
        }).join('')}</ul>
      </div>
      <p class="af-soft">Slots are placeholders. Your GM decides what fits where.</p>
      <p class="${attuned > R.ATTUNE_LIMIT ? 'af-warn' : ''}"><b>Attuned: ${attuned} of ${R.ATTUNE_LIMIT}</b> (2024 rules). Attune on an item’s card in the Armoury.</p>
    </section>`;
  }

  // ----- The Market: its own module, mounted into this space after each redraw -----
  const market = createMarket({
    upgradeForge: upgrade,
    // After a trade, show the forger as it now is (the database moved things in and out).
    refresh: async () => {
      if (online?.me) {
        if (!online.row) {
          const fresh = await loadOnline(online.me, param).catch(() => null);
          if (fresh) Object.assign(online, fresh);
          applyOnline(state, online);
          return draw();
        }
        if (online.row.owner === online.me.id) await reloadOnline('');
      }
    },
  });
  function marketPage() {
    return `${crumb()}<div id="afMarket" class="mk"></div>`;
  }

  // ----- The reveal: the reward moment -----
  function revealHTML(f) {
    const it = f.items.find((i) => i.id === state.reveal);
    if (!it) return '';
    const cls = it.flawed ? 'plain' : rarityClass(it.rarity);
    const title = it.flawed ? 'Made, with a flaw' : it.rarity === 'Mundane' ? 'Finished' : `${it.rarity} item forged`;
    return `<div class="af-reveal af-rv-${cls} ${state.revealSkip ? 'af-rv-skip' : ''}" role="dialog" aria-modal="true" aria-labelledby="afRvTitle">
      <div class="af-rv-inner">
        <div class="af-rv-glow" aria-hidden="true"></div>
        <p class="af-rv-title" id="afRvTitle">${esc(title)}</p>
        <div class="af-rv-card">${itemCardHTML(f, it, { editable: false })}</div>
        <div class="af-rv-actions">
          ${state.revealSkip ? '' : '<button type="button" class="btn ghost small" data-act="rv-skip">Skip animation</button>'}
          <button type="button" class="btn" data-act="rv-armoury">View in Armoury</button>
        </div>
      </div>
    </div>`;
  }

  // ----- Friend view: read only -----
  function friendHTML(f) {
    return `<header class="room-hero"><div class="af-anvil" aria-hidden="true"></div><h1>${esc(f?.name || 'A forger')}</h1><p>${esc(online.ownerName)}’s armoury · read only</p></header>
      <div class="room-body"><section class="room-section"><h2>Armoury</h2>${f ? armouryScene(f, { interactive: false }) : '<p>Nothing on show yet.</p>'}</section>
      ${f ? `<section class="room-section"><h2>Items</h2>${f.items.filter((i) => !i.gone).map((i) => itemCardHTML(f, i, { editable: false })).join('') || '<p class="af-soft">None yet.</p>'}</section>` : ''}</div>`;
  }

  const VIEWS = { home: homeHTML, forger: forgerPage, inventory: inventoryPage, forge: forgePage, armoury: armouryPage, market: marketPage };

  function draw() {
    if (!host.isConnected) return stopWatching();
    if (online?.lock === 'friend') {
      host.innerHTML = friendHTML(state.f);
      return;
    }
    const f = state.f;
    const y = window.scrollY;
    const view = VIEWS[state.view] ? state.view : 'home';
    const body = view === 'market' && !state.reveal ? marketPage() : !f ? startHTML() + exampleHTML() : VIEWS[view](f);
    const small = f && view !== 'home';
    host.dataset.view = view; // picks the background picture (arcane-forge.css)
    host.innerHTML = `
      <header class="room-hero ${small ? 'af-hero-small' : ''}">
        ${small ? '' : '<div class="af-anvil" aria-hidden="true"></div>'}
        <h1>Arcane Forge</h1>
        <p>${f ? `${esc(f.name || 'Your forger')} · ${esc(f.rank)} · ${f.xp} XP` : 'Make it, risk it, wear it.'}</p>
      </header>
      ${view === 'market' ? '' : roleBar()}
      <div class="room-body">
        ${notice ? `<p class="af-banner" role="status">${esc(notice)}</p>` : ''}
        ${body}
        ${footNote()}
      </div>
      ${f && state.reveal ? revealHTML(f) : ''}`;
    window.scrollTo(0, y);
    wireForms();
    const mk = host.querySelector('#afMarket');
    if (mk) {
      ensureAccountCss();
      market.mount(mk, marketCode);
      marketCode = '';
    } else market.stop();
    if (state.reveal) host.querySelector('.af-rv-actions .btn:last-child')?.focus({ preventScroll: true });
  }

  // Inventory form: the unit follows the category unless changed by hand.
  function wireForms() {
    const cat = host.querySelector('#afICat');
    if (cat) cat.addEventListener('change', () => (host.querySelector('#afIUnit').value = D.category(cat.value).unit));
  }

  // ----- Data binding -----
  function setBound(path, value) {
    const parts = path.split('.');
    let obj;
    if (parts[0] === 'f') obj = state.f;
    else if (parts[0] === 'h') obj = state.hidden;
    else if (parts[0] === 'p') {
      obj = { p: curProject() };
      parts.unshift('_');
    } else if (parts[0] === 'equip') {
      state.f.equip[parts.slice(1).join('.')] = value;
      return;
    } else if (parts[0] === 'item' || parts[0] === 'mat') {
      obj = (parts[0] === 'item' ? state.f.items : state.f.materials).find((i) => i.id === parts[1]);
      parts.splice(0, 1);
    }
    if (!obj) return;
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
  host.addEventListener('input', (e) => {
    const el = e.target.closest('[data-bind]');
    if (!el || el.type === 'checkbox' || el.tagName === 'SELECT' || /^mat\.[^.]+\.qty$/.test(el.dataset.bind)) return;
    setBound(el.dataset.bind, valueOf(el));
    if (el.dataset.bind === 'f.xp' && state.f.xp === '') state.f.xp = 0;
    save();
  });
  host.addEventListener('change', (e) => {
    const pickEl = e.target.closest('[data-pick]');
    if (pickEl) {
      const k = pickEl.dataset.pick;
      state.pick[k] = pickEl.value;
      if (k === 'cat') Object.assign(state.pick, { rar: '', id: '' });
      if (k === 'rar') state.pick.id = '';
      return draw();
    }
    const el = e.target.closest('[data-bind]');
    if (!el) return;
    const bind = el.dataset.bind;
    const m = bind.match(/^mat\.([^.]+)\.qty$/);
    if (m) {
      const mat = state.f.materials.find((x) => x.id === m[1]);
      const before = num(mat?.qty);
      setBound(bind, valueOf(el) === '' ? 0 : valueOf(el));
      if (mat && num(mat.qty) !== before) D.note(mat, num(mat.qty) - before, 'changed by hand');
    } else setBound(bind, valueOf(el));
    const p = curProject();
    if (bind === 'p.item' && p) {
      const it = R.findItem(el.value);
      if (it.family) p.family = it.family;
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
  function moveItem(id, dir) {
    const items = state.f.items;
    const i = items.findIndex((x) => x.id === id);
    const it = items[i];
    let j = i + dir;
    while (j >= 0 && j < items.length && (items[j].show !== it.show || items[j].gone)) j += dir;
    if (j < 0 || j >= items.length) return;
    [items[i], items[j]] = [items[j], items[i]];
  }
  const goTop = () => window.scrollTo(0, 0);

  function finishProject() {
    const f = state.f;
    const p = curProject();
    const c = calc(f, p);
    const r = p.result;
    const success = r.outcome === 'success';
    const makesItem = success || p.gmMake;
    const why = makesItem ? `used in ${p.name || c.label}` : `lost: ${(R.OUTCOMES[r.outcome] || { title: 'failed' }).title.toLowerCase()}`;
    // Materials: a made item uses everything committed; a failure loses only what the GM ticked,
    // and the d6 (when a binder was used) can save the binder or the monster component.
    const keep = R.survives(p.d6);
    for (const x of c.used) {
      let lost = makesItem || p.lost[x.m.id];
      if (!makesItem && keep && r.outcome !== 'catastrophe') {
        if (D.isBinder(x.m) && keep.binder) lost = false;
        if (!D.isBinder(x.m) && x.m.unit !== 'CU' && keep.component) lost = false;
      }
      if (lost) {
        x.m.qty = Math.max(0, Math.round((num(x.m.qty) - x.q) * 10) / 10);
        D.note(x.m, -x.q, why);
      }
    }
    let item = null;
    if (makesItem) {
      let spec;
      let bandKey = '';
      if (success && p.gm.resultType === 'cards' && c.proc.kind === 'four' && !c.mundane) {
        bandKey = r.band === 'choose' ? (p.allSame ? 'sound' : p.chosen) : r.band;
        spec = revealedSpec(p.revealed[bandKey]);
        if (p.allSame) bandKey = '';
      } else if (success) spec = p.gm.agreed || { ...D.blankSpec(), effect: p.gm.oneResult || '' };
      else spec = { ...(p.gm.agreed || D.blankSpec()), effect: p.gmText };
      spec = { ...spec, itemKey: c.itemKey, label: c.label, rarity: c.rarity, attune: Boolean(p.gm.attune) };
      let text = D.describe(spec).join('\n');
      if (p.gm.note) text = `${text}\n${p.gm.note}`;
      const base = p.baseId ? f.items.find((i) => i.id === p.baseId) : null;
      const fields = {
        name: (p.finish.name || base?.name || p.name || spec.name || c.label).trim(),
        label: c.it.key === 'other' ? p.customName || base?.label || 'Item' : c.label,
        family: c.family,
        material: c.material,
        rarity: c.rarity,
        attune: Boolean(p.gm.attune),
        band: bandKey,
        spec,
        text,
        flawed: !success,
        madeBy: f.name,
        mark: f.mark,
        from: c.used.map((x) => D.matName(x.m)).join(', '),
        look: { metal: p.finish.metal, accent: p.finish.accent },
      };
      if (base) item = Object.assign(base, fields);
      else {
        item = { id: uid(), show: c.it.show, shape: c.it.shape, attuned: false, gone: false, ...fields };
        f.items.push(item);
      }
      // An exact successful design becomes a known recipe.
      if (success && !c.recipe) f.recipes.push({ id: uid(), name: fields.name, label: fields.label, family: c.family, material: c.material, rarity: c.rarity });
    }
    if (p.baseLost && !makesItem) {
      const base = f.items.find((i) => i.id === p.baseId);
      if (base) base.gone = true;
    }
    const xp = num(p.finish.xp);
    if (xp > 0) f.xp = num(f.xp) + xp;
    f.log.push({ id: p.id, name: item?.name || p.name || c.label, rarity: c.rarity, outcome: (R.OUTCOMES[r.outcome] || { title: 'Not made' }).title, xp, at: new Date().toISOString() });
    f.projects = f.projects.filter((x) => x.id !== p.id);
    state.projId = '';
    if (item) {
      state.reveal = item.id;
      state.revealSkip = false;
    } else {
      state.view = 'forge';
      notice = 'Project closed. Anything not lost is back in your inventory.';
    }
  }

  host.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const act = b.dataset.act;
    if (act.startsWith('mk-')) return; // the Market handles its own buttons
    if (act !== 'proj-drop') state.confirmDrop = '';
    if (act !== 'give-pdf') state.armGive = '';
    const f = state.f;
    const p = f ? curProject() : null;
    const q = (id) => host.querySelector(`#${id}`);
    if (act === 'role') {
      if (online?.lock || online?.solo) return;
      state.role = b.dataset.role === 'gm' ? 'gm' : 'player';
      save();
      return draw();
    }
    if (act === 'go') {
      state.view = b.dataset.view;
      state.projId = '';
      notice = '';
      save();
      draw();
      goTop();
      return;
    }
    if (act === 'start') {
      const name = q('afNewName').value.trim();
      if (!name) return msg('afStartMsg', 'Give your character’s name first.');
      state.f = blankForger(name);
      if (online && !online.row) {
        try {
          online.row = await cloud.createCreature({ room: ROOM, name, data: state.f });
          online.rev = online.row.rev;
          online.lastData = JSON.stringify(state.f);
        } catch (err) {
          state.f = null;
          return msg('afStartMsg', `Couldn’t make it in your account: ${err.message}`);
        }
      }
      save();
      return draw();
    }
    if (act === 'promote') {
      const t = R.trialEligible(f.rank, f.xp);
      if (t?.eligible) f.rank = t.next;
      notice = `Promoted to ${f.rank}.`;
    } else if (act === 'bp-add') {
      f.blueprints.push({ id: uid(), itemFamily: q('afBpItem').value, materialFamily: q('afBpMat').value, maxRarity: q('afBpMax').value, source: q('afBpSrc').value.trim() });
      // A higher blueprint replaces lower copies for the same item and material family.
      const last = f.blueprints[f.blueprints.length - 1];
      f.blueprints = f.blueprints.filter((x) => x === last || x.itemFamily !== last.itemFamily || x.materialFamily !== last.materialFamily || R.rarityIndex(x.maxRarity) > R.rarityIndex(last.maxRarity));
    } else if (act === 'org-add') {
      const mats = [...host.querySelectorAll('input[name="afOrgM"]:checked')].map((x) => x.value);
      if (!mats.length) return host.querySelector('#afOrgM0').focus();
      f.blueprints.push({ id: uid(), kind: 'organic', materials: mats, itemFamily: q('afOrgItem').value, maxRarity: q('afOrgMax').value, source: q('afOrgSrc').value.trim() });
    } else if (act === 'bp-del') {
      f.blueprints.splice(Number(b.dataset.i), 1);
    } else if (act === 'idea-add') {
      const words = q('afIdW').value.split(',').map((w) => w.trim().toLowerCase()).filter(Boolean);
      const idea = q('afIdI').value.trim();
      if (!words.length || !idea) return q(words.length ? 'afIdI' : 'afIdW').focus();
      f.settings.ideas.push({ words, theme: q('afIdT').value.trim() || words[0], idea, look: '' });
    } else if (act === 'idea-del') {
      f.settings.ideas.splice(Number(b.dataset.i), 1);
    } else if (act === 'mat-add') {
      const qty = num(q('afIQty').value);
      if (!(qty > 0)) return msg('afIMsg', 'Enter how many you have.');
      const m = { id: uid(), category: q('afICat').value, rarity: q('afIRar').value, origin: q('afIOrigin').value.trim(), qty, unit: q('afIUnit').value, note: q('afINote').value.trim(), source: 'player', gmOk: isGM(), history: [] };
      D.note(m, qty, isGM() ? 'added by the GM' : 'added');
      f.materials.push(m);
      notice = `${D.matName(m)} added to your inventory.`;
    } else if (act === 'mat-gone') {
      const m = f.materials.find((x) => x.id === b.dataset.id);
      if (m && !D.reserved(f, m.id)) {
        m.gone = true;
        D.note(m, 0, 'put away');
      }
    } else if (act === 'proj-new') {
      const np = newProject(f);
      f.projects.push(np);
      state.projId = np.id;
      state.pick = { cat: '', rar: '', id: '' };
      goTop();
    } else if (act === 'open-proj') {
      state.view = 'forge';
      state.projId = b.dataset.id;
      notice = '';
      goTop();
    } else if (act === 'step') {
      p.step = b.dataset.step;
      goTop();
    } else if (act === 'group') {
      p.group = b.dataset.group;
      const first = R.ITEMS.find((i) => i.show === p.group && i.key !== 'other');
      p.item = first.key;
      p.family = first.family;
    } else if (act === 'use-add') {
      const id = state.pick.id;
      const qty = num(q('afPkQty')?.value);
      if (!id || !(qty > 0)) return;
      p.use[id] = Math.round((num(p.use[id]) + qty) * 10) / 10;
      state.pick = { cat: '', rar: '', id: '' };
    } else if (act === 'use-del') {
      delete p.use[b.dataset.id];
    } else if (act === 'proj-drop' && state.confirmDrop !== p.id) {
      state.confirmDrop = p.id;
    } else if (act === 'proj-drop') {
      state.confirmDrop = '';
      f.shelf = f.shelf || [];
      f.shelf.push({ ...structuredClone(p), shelvedAt: new Date().toISOString(), use: {}, keptUse: p.use });
      f.log.push({ id: p.id, name: p.name || calc(f, p).label, rarity: p.rarity, outcome: 'Set aside', xp: 0, at: new Date().toISOString() });
      f.projects = f.projects.filter((x) => x.id !== p.id);
      state.projId = '';
      notice = 'Project set aside. Its materials are free again. Bring it back any time from the Forge.';
    } else if (act === 'proj-send' || act === 'proj-self') {
      const c = calc(f, p);
      const other = activeProject(f, p.id);
      if (other) return msg('afSendMsg', `One project at a time: finish or set aside ${other.name || calc(f, other).label} first. This one is saved as a draft.`);
      if (c.proc.kind === 'not-allowed' && !isGM()) return msg('afSendMsg', 'That rarity is beyond a standard attempt.');
      if (p.item === 'other' && !p.customName.trim()) return msg('afSendMsg', 'Say what the item is first (step 1).');
      if (p.mode !== 'new' && !p.baseId) return msg('afSendMsg', 'Choose the item you’re improving first (step 1).');
      p.gm = { ...GM_DEFAULTS, ...p.gm, rarity: p.rarity, itemKey: p.item, later: false };
      if (act === 'proj-self') {
        if (!(c.mundane && f.settings.plainSelfService)) return;
        p.gm = { ...p.gm, rarity: 'Mundane', resultType: 'one', agreed: plainSpec(p, c), self: true };
        p.status = 'approved';
      } else p.status = 'withGM';
      goTop();
    } else if (act === 'proj-back-in') {
      const s = (f.shelf || []).find((x) => x.id === b.dataset.id);
      if (!s) return;
      f.shelf = f.shelf.filter((x) => x.id !== s.id);
      const { keptUse = {}, shelvedAt, ...back } = s;
      back.status = 'draft';
      back.step = 'check';
      back.use = {};
      f.projects.push(back);
      // Take back only what is still in the inventory.
      for (const [id, qty] of Object.entries(keptUse)) {
        const m = f.materials.find((x) => x.id === id && !x.gone);
        const free = m ? D.available(f, m) : 0;
        if (free > 0) back.use[id] = Math.min(num(qty), free);
      }
      state.projId = back.id;
      notice = 'Project brought back as a draft.';
    } else if (act === 'gm-take') {
      const other = activeProject(f, p.id);
      if (other) return msg('afTakeMsg', `One project at a time: finish or set aside ${other.name || calc(f, other).label} first.`);
      p.gm = { ...GM_DEFAULTS, ...p.gm, rarity: p.rarity, itemKey: p.item, later: false };
      p.status = 'withGM';
      goTop();
    } else if (act === 'proj-edit') {
      p.status = 'draft';
      p.step = 'check';
    } else if (act === 'gm-later') {
      p.gm.later = true;
      notice = 'Saved for later. The player sees that you’ll review it.';
      state.projId = '';
      state.view = 'forge';
    } else if (act === 'gm-back') {
      p.status = 'draft';
      p.step = 'check';
    } else if (act === 'rtype') {
      p.gm.resultType = b.dataset.v;
    } else if (act === 'idea-use') {
      const c = calc(f, p);
      const ideas = D.ideasFor([p.ambition, p.name, ...c.used.map((x) => `${x.m.origin} ${x.m.category}`)], f.settings.ideas);
      const idea = ideas[Number(b.dataset.i)];
      const base = cardsFor(state.hidden, p).base;
      if (idea) {
        base.effect = [base.effect, `${idea.theme}: ${idea.idea}`].filter(Boolean).join('\n');
        if (idea.look && (!base.look || base.look === 'Plain')) base.look = idea.look;
      }
    } else if (act === 'gm-approve' || act === 'gm-unapprove') {
      if (act === 'gm-unapprove') p.status = 'withGM';
      else {
        const c = calc(f, p);
        const single = c.proc.kind !== 'four' || c.mundane;
        if (single) p.gm.resultType = 'one';
        const base = fullBase(p, state.hidden, c);
        p.gm.agreed = p.gm.resultType === 'one' ? { ...base, ...(c.mundane ? { bonus: 0, dmgN: 0, effect: base.effect } : {}) } : null;
        p.gm.later = false;
        p.status = 'approved';
        p.at = 0;
      }
    } else if (act === 'stage-next') {
      p.at = Math.min(4, num(p.at) + 1);
    } else if (act === 'stage-go') {
      p.at = Number(b.dataset.i);
    } else if (act === 'proj-roll') {
      const c = calc(f, p);
      const res = rollsResult(f, p, c);
      if (!res.complete) return msg('afRollMsg', 'Type in every die first (1 to 20).');
      p.result = { outcome: res.outcome, why: res.why, band: res.band || (res.outcome === 'success' ? 'sound' : null), sum: res.sum ?? res.total, target: res.target ?? res.dc };
      p.status = 'rolled';
    } else if (act === 'proj-unroll') {
      p.status = 'approved';
      p.result = null;
      p.revealed = {};
      p.flipped = {};
      p.chosen = '';
      p.allSame = false;
      p.at = 0;
    } else if (act === 'reveal') {
      const c = calc(f, p);
      const h = cardsFor(state.hidden, p);
      const base = fullBase(p, state.hidden, c);
      const specs = Object.fromEntries(['sound', 'refined', 'exceptional'].map((k) => [k, { ...D.resolve(base, h[k]), name: base.name }]));
      const want = p.result.band === 'choose' ? ['sound', 'refined', 'exceptional'] : [p.result.band];
      p.allSame = want.length > 1 && want.every((k) => D.sameRules(specs[k], specs.sound));
      for (const k of p.allSame ? ['sound'] : want) p.revealed[k] = { spec: specs[k] };
      if (p.allSame) p.chosen = 'sound';
    } else if (act === 'flip') {
      p.flipped[b.dataset.band] = true;
    } else if (act === 'choose') {
      p.chosen = b.value;
    } else if (act === 'proj-finish') {
      finishProject();
    } else if (act === 'rv-skip') {
      state.revealSkip = true;
      return draw();
    } else if (act === 'rv-armoury') {
      state.openItem = state.reveal;
      state.reveal = '';
      state.view = 'armoury';
      state.armTab = 'armoury';
      save();
      draw();
      host.querySelector('#afOpen')?.scrollIntoView({ block: 'start' });
      return;
    } else if (act === 'armtab') {
      state.armTab = b.dataset.v;
    } else if (act === 'open-item') {
      state.openItem = b.dataset.id;
      draw();
      host.querySelector('#afOpen')?.scrollIntoView({ block: 'start' });
      host.querySelector('#afOpen h3')?.setAttribute('tabindex', '-1');
      host.querySelector('#afOpen h3')?.focus({ preventScroll: true });
      return;
    } else if (act === 'up' || act === 'down') {
      moveItem(b.dataset.id, act === 'up' ? -1 : 1);
    } else if (act === 'give-pdf') {
      const it = f.items.find((i) => i.id === b.dataset.id && !i.gone);
      if (!it) return draw();
      if (state.armGive !== it.id) {
        state.armGive = it.id;
        return draw();
      }
      state.armGive = '';
      const out = host.querySelector(`#afPdfMsg-${CSS.escape(it.id)}`) || document.createElement('span');
      await downloadPDF(f, it, out);
      if (!/downloaded/.test(out.textContent)) return;
      it.gone = true;
      it.attuned = false;
      it.givenAway = { at: new Date().toISOString() };
      for (const k of Object.keys(f.equip)) if (f.equip[k] === it.id) f.equip[k] = '';
      state.openItem = '';
      notice = `${it.name} was given away. Its PDF is in your downloads.`;
    } else if (act === 'item-gone') {
      const it = f.items.find((i) => i.id === b.dataset.id);
      if (it) {
        it.gone = true;
        it.attuned = false;
        for (const k of Object.keys(f.equip)) if (f.equip[k] === it.id) f.equip[k] = '';
      }
      state.openItem = '';
    } else if (act === 'item-add') {
      const name = q('afNIName').value.trim();
      if (!name) return q('afNIName').focus();
      const it = R.findItem(q('afNIType').value);
      f.items.push({
        id: uid(),
        name,
        label: it.label,
        show: it.show,
        shape: it.shape,
        rarity: q('afNIRar').value,
        attune: q('afNIAtt').checked,
        attuned: false,
        text: q('afNIText').value.trim(),
        look: { metal: '#9aa3ad', accent: '#c9a24a' },
        gone: false,
      });
      notice = `${name} added to your armoury.`;
    } else if (act === 'pdf') {
      return downloadPDF(f, f.items.find((i) => i.id === b.dataset.id), q(`afPdfMsg-${b.dataset.id}`));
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
    const box = host.querySelector('#afQrBox');
    const fm = await import('../js/find-me.js');
    await fm.pickGm(box, {
      rowId: online.row.id,
      thing: state.f.name || 'your forger',
      onCode: () => showCodeOnly(),
      onHanded: async (res) => {
        await reloadOnline('');
        notice = `Handed to ${res.gm_name || online.gmName || 'your GM'}. Your GM can now approve this project.`;
        draw();
      },
    });
  }
  async function showCodeOnly() {
    const box = host.querySelector('#afQrBox');
    try {
      const c = await cloud.makeCode('gm', online.row.id);
      const { showCode } = await import('../js/qr.js');
      ensureAccountCss();
      codeStop?.();
      codeStop = await showCode(box, {
        code: c.code,
        url: cloud.linkUrl(c.code),
        expiresAt: c.expires_at,
        heading: `Link ${state.f.name || 'your forger'} to your GM`,
        help: 'Your GM scans this with their phone camera, or types the code on their Account page. They can then approve your projects and edit anything here.',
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
          notice = `Linked to ${online.gmName}. Your GM can now approve this project.`;
          draw();
        }
      }, 4000);
    } catch (err) {
      box.innerHTML = `<p class="af-warn" role="alert">${esc(err.message)}</p>`;
    }
  }
  async function showOpenQR() {
    const box = host.querySelector('#afQrBox');
    try {
      const { qrSVG } = await import('../js/qr.js');
      ensureAccountCss();
      const url = `${location.href.split('#')[0]}#/room/${ROOM}/${online.row.id}`;
      box.innerHTML = `<div class="code-panel"><h3>Open ${esc(state.f.name)}’s forge</h3><div class="code-qr">${await qrSVG(url, 'QR code to open this forger')}</div><p class="code-help">Only your linked GM can open it.</p></div>`;
    } catch (err) {
      box.innerHTML = `<p class="af-warn" role="alert">${esc(err.message)}</p>`;
    }
  }

  // ----- PDF: one item card, readable without the app. Never includes the GM's hidden cards. -----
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
  async function downloadPDF(f, it, out) {
    if (!it) return;
    out.textContent = 'Making your PDF…';
    try {
      const html2pdf = await loadPdfLib();
      const box = document.createElement('div');
      box.innerHTML = `<article class="af-print">${itemCardHTML(f, it, { editable: false })}<p class="af-print-foot">Arcane Forge · Your Story · Oberon &amp; Omega</p></article>`;
      if (document.fonts?.ready) await document.fonts.ready;
      await html2pdf()
        .set({
          margin: 8,
          filename: `${(it.name || 'item').replace(/[^\w-]+/g, '-')}-item-card.pdf`,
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
