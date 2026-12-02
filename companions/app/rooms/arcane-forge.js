// Arcane Forge room. Follows the Arcane Forge book (2024 wording), rules in ./arcane-forge.rules.js.
// One "forger" per character: rank and XP, blueprints, a materials bag, one project at a time,
// the GM's approval with three hidden cards (Sound / Refined / Exceptional), the four stage rolls
// typed in from the table, then the finished item in the armoury, on the equipment page and as a PDF.
// Signed out it saves in this browser. Signed in it saves to the account as a record in the
// creatures table (room 'arcane-forge'), so GM linking by QR, friends and saves work as in the
// Genesis Egg room. The GM's hidden cards go in the GM's own notes, which players never receive.
// No gold, prices, fees or markets: the app tracks what you own, not what it cost.

import * as R from './arcane-forge.rules.js';
import * as cloud from '../js/cloud.js';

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
  v: 1,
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
  project: null,
  log: [],
});
const blankHidden = () => ({ cards: {}, notes: '' });

function newProject(f) {
  return {
    id: uid(),
    status: 'planning', // planning -> withGM -> approved -> rolled -> (finished: moved to the log)
    name: '',
    ambition: '',
    item: 'longsword',
    small: false,
    mode: 'new', // new | reinforce | infuse
    baseId: '',
    customCU: '',
    rarity: R.RARITIES[R.RANKS[R.rankIndex(f.rank)].cap[0]],
    family: 'Swords',
    material: 'Metal & Alloys',
    recipeId: '',
    exam: false,
    use: {},
    binderId: '',
    workshop: '',
    ability: '',
    prof: '',
    tradeApplies: false,
    gm: { rarity: '', attune: false, binder: '', extra: 0, hours: '', resultType: 'cards', oneResult: '', masterpiece: false, note: '' },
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
const select = (id, label, value, options, { bind, dis = false, redraw = true, hint = '' } = {}) => `
  <div class="af-field">
    <label for="${id}">${label}</label>
    <select id="${id}" ${bind ? `data-bind="${bind}"` : ''} ${redraw ? 'data-redraw' : ''} ${dis ? 'disabled' : ''}>
      ${options.map((o) => (Array.isArray(o) ? o : [o, o])).map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(l)}</option>`).join('')}
    </select>
    ${hint ? `<small>${hint}</small>` : ''}
  </div>`;
const check = (id, label, on, { bind, dis = false, redraw = true } = {}) => `
  <label class="af-check" for="${id}"><input type="checkbox" id="${id}" ${bind ? `data-bind="${bind}"` : ''} ${redraw ? 'data-redraw' : ''} ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}> <span>${label}</span></label>`;
const readout = (label, value) => `<div class="af-read"><span>${label}</span><b>${value === '' || value == null ? '<i>Not set</i>' : esc(value)}</b></div>`;
const gmTag = '<span class="af-gm-tag">GM</span>';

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
function calc(f, p) {
  const it = R.findItem(p.item);
  const rarity = p.gm?.rarity || p.rarity;
  const family = p.family || it.family;
  const bp = f.blueprints.find((b) => b.itemFamily === family && b.materialFamily === p.material && R.rarityIndex(b.maxRarity) >= R.rarityIndex(rarity));
  const recipe = p.recipeId ? f.recipes.find((r) => r.id === p.recipeId) : null;
  const proc = R.procedure({ rank: f.rank, rarity, hasBlueprint: Boolean(bp), familiar: Boolean(recipe), exam: p.exam });
  const { dc, target } = R.stageDC(rarity, { aboveRank: proc.aboveRank, masterpiece: p.gm?.masterpiece && rarity === 'Legendary' });
  const need = R.cuNeeded(p.item, { small: p.small, mode: p.mode, custom: p.customCU });
  const used = Object.entries(p.use || {})
    .map(([id, q]) => ({ m: f.materials.find((x) => x.id === id), q: num(q) }))
    .filter((x) => x.m && x.q > 0);
  const have = used.filter((x) => x.m.kind === 'structural').reduce((a, x) => a + x.q, 0);
  const binder = p.binderId ? f.materials.find((x) => x.id === p.binderId) : null;
  const hours = R.infusionHours(rarity, it.group, p.gm?.extra);
  const stageSet = p.mode === 'infuse' ? 'infusion' : it.group === 'light' || /Jewellery/.test(family) ? 'jewellery' : p.material.startsWith('Hide') ? 'leather' : 'weapon';
  const spec = p.tradeApplies ? R.specBonus(f.rank) : 0;
  const baseMod = num(p.ability) + num(p.prof) + spec;
  return { it, rarity, family, bp, recipe, proc, dc, target, need, used, have, binder, hours, stageNames: R.STAGE_NAMES[stageSet], spec, baseMod };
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
    return { twoDice, ...R.resolveSingle({ dice: twoDice ? [p.single.d1, p.single.d2] : [p.single.d1], mod, rarity: c.rarity, advantage: c.proc.advantage, disadvantage: c.proc.disadvantage }) };
  }
  if (c.proc.kind === 'auto') return { twoDice: false, complete: true, outcome: 'success', why: 'Automatic success: an exact familiar recipe at least two tiers below your rank.' };
  return { complete: false };
}

const cardsFor = (h, p) => (h.cards[p.id] ||= { sound: '', refined: '', exceptional: '', limits: '' });

// ---------- The room ----------
export async function render(host, { card, sample, param }) {
  const store = readStore(KEY, {});
  const state = {
    f: store.f || null,
    hidden: { ...blankHidden(), ...(store.hidden || {}) },
    tab: store.tab || 'forger',
    role: readStore(ROLE_KEY, 'player') === 'gm' ? 'gm' : 'player',
    lock: null,
    openItem: '',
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
    st.f = on.row?.data && Object.keys(on.row.data).length ? { ...blankForger(), ...structuredClone(on.row.data) } : null;
    st.hidden = { ...blankHidden(), ...(on.notes || {}) };
    st.lock = on.lock;
    if (on.lock === 'gm') st.role = 'gm';
    if (on.lock === 'player' || on.lock === 'friend') st.role = 'player';
    st.tab = readStore(`${KEY}-tab`, st.tab);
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
      writeStore(`${KEY}-tab`, state.tab);
      cloudSave();
    } else writeStore(KEY, { f: state.f, hidden: state.hidden, tab: state.tab });
  };

  // ----- Bars and banners -----
  function roleBar() {
    if (online?.lock === 'gm') return `<div class="af-rolebar af-linked"><span>${gmTag} You are the GM for ${esc(online.ownerName)}’s forger.</span> <a href="#/account" class="linkish">Your table</a></div>`;
    if (online?.lock === 'player') return `<div class="af-rolebar af-linked"><span>Linked to your GM, <b>${esc(online.gmName)}</b>. Your GM makes the rules calls.</span></div>`;
    return `<div class="af-rolebar">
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

  // ----- Tab: Forger -----
  function forgerTab(f) {
    const gm = isGM();
    const ri = R.rankIndex(f.rank);
    const trial = R.trialEligible(f.rank, f.xp);
    const spec = R.RANKS[ri].spec;
    return `
    <section class="room-section">
      <h2>The forger</h2>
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
      <h2>Blueprints</h2>
      <p>A blueprint is an item family, a material family and the highest rarity it teaches (and everything below). Without one, every roll is at disadvantage.</p>
      ${
        f.blueprints.length
          ? `<ul class="af-list">${f.blueprints
              .map(
                (b, i) => `<li><b>${esc(b.itemFamily)}</b> in <b>${esc(b.materialFamily)}</b>, up to ${esc(b.maxRarity)}${b.source ? ` <span class="af-soft">· ${esc(b.source)}</span>` : ''}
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
    </section>

    <section class="room-section">
      <h2>Known recipes</h2>
      <p>Exact designs you’ve made successfully before. Making one again is a single roll with advantage.</p>
      ${
        f.recipes.length
          ? `<ul class="af-list">${f.recipes.map((r) => `<li><b>${esc(r.name)}</b> <span class="af-soft">${esc(r.label || '')} · ${esc(r.material || '')} · ${esc(r.rarity)}</span></li>`).join('')}</ul>`
          : '<p class="af-soft">None yet. A successful new design is added here.</p>'
      }
    </section>

    <section class="room-section">
      <h2>Past projects</h2>
      ${
        f.log.length
          ? `<ul class="af-list">${f.log
              .slice()
              .reverse()
              .map((l) => `<li><b>${esc(l.name || 'Project')}</b> <span class="af-soft">${esc(l.rarity || '')} · ${esc(l.outcome)}${l.xp ? ` · +${l.xp} XP` : ''} · ${esc(new Date(l.at).toLocaleDateString())}</span></li>`)
              .join('')}</ul>`
          : '<p class="af-soft">Nothing finished yet.</p>'
      }
      ${gm ? area('afNotes', `GM notes ${gmTag}`, state.hidden.notes, { bind: 'h.notes', hint: 'Only you see these.' }) : ''}
    </section>`;
  }

  // ----- Tab: Materials -----
  function materialsTab(f) {
    const live = f.materials.filter((m) => !m.gone && num(m.qty) > 0);
    const group = (kind, title, unit) => {
      const rows = live.filter((m) => m.kind === kind);
      return `<h3>${title}</h3>${
        rows.length
          ? `<ul class="af-mats">${rows
              .map((m) => {
                const i = f.materials.indexOf(m);
                return `<li>
                  <div><b>${esc(m.part || 'Part')}</b>${m.creature ? ` <span class="af-soft">from ${esc(m.creature)}</span>` : ''}<br>
                  <span class="af-tier">${esc(R.effectiveTier(m))}${m.pristine ? ` (Pristine ${esc(m.tier)})` : ''}</span>${m.family ? ` <span class="af-soft">· ${esc(m.family)}</span>` : ''}${m.notes ? `<br><span class="af-soft">${esc(m.notes)}</span>` : ''}</div>
                  <div class="af-qty">${field(`afQty${i}`, unit, m.qty, { type: 'number', bind: `f.materials.${i}.qty`, min: 0, step: kind === 'structural' ? 0.5 : 1 })}
                  <button type="button" class="btn ghost small" data-act="mat-gone" data-i="${i}" aria-label="Put away ${esc(m.part)}">Put away</button></div>
                </li>`;
              })
              .join('')}</ul>`
          : '<p class="af-soft">None.</p>'
      }`;
    };
    const totalCU = live.filter((m) => m.kind === 'structural').reduce((a, m) => a + num(m.qty), 0);
    return `
    <section class="room-section">
      <h2>Materials bag</h2>
      <p>Structural materials are counted in Crafting Units (CU). Eyes, glands, venoms and essences are special ingredients. Binders are kept apart.</p>
      <p class="af-big">${fmt(totalCU)} CU of structural material</p>
      ${group('structural', 'Structural (CU)', 'CU')}
      ${group('special', 'Special ingredients', 'Count')}
      ${group('binder', 'Binders', 'Count')}
    </section>

    <section class="room-section">
      <h2>Harvest helper</h2>
      <p>Name the part and roll d20 + ability + one proficiency bonus. Your GM says what you recover and how much.</p>
      <div class="af-row">
        ${field('afHvCr', 'Creature CR', '', { type: 'number', min: 0, ph: 'e.g. 9' })}
        ${field('afHvNat', 'Natural d20', '', { type: 'number', min: 1, max: 20 })}
        ${field('afHvTot', 'Total', '', { type: 'number' })}
      </div>
      <p id="afHvOut" class="af-out" aria-live="polite">Enter the CR to see the DC.</p>
    </section>

    <section class="room-section">
      <h2>Add to the bag</h2>
      <p class="af-soft">Add what your GM awarded. Your GM can change anything here.</p>
      ${field('afMPart', 'Part', '', { ph: 'Medium scales, a basilisk gallstone…' })}
      ${field('afMFrom', 'From (creature or source)', '', { ph: 'Optional' })}
      <div class="af-row">
        ${select('afMKind', 'Kind', 'structural', [['structural', 'Structural (CU)'], ['special', 'Special ingredient'], ['binder', 'Binder']], { redraw: false })}
        ${select('afMTier', 'Material tier', 'Common', R.RARITIES, { redraw: false })}
      </div>
      ${check('afMPristine', 'Pristine (one tier higher)', false, { redraw: false })}
      <div class="af-row" id="afMStruct">
        ${select('afMUnit', 'Unit', 'scale-m', R.MATERIAL_UNITS.map((u) => [u.key, `${u.label} = ${u.cu} CU`]), { redraw: false })}
        ${field('afMCount', 'How many', '1', { type: 'number', min: 0 })}
      </div>
      ${select('afMFam', 'Material family', R.MATERIAL_FAMILIES[1], ['', ...R.MATERIAL_FAMILIES], { redraw: false })}
      ${field('afMNotes', 'Notes', '', { ph: 'Optional' })}
      <p class="af-out" id="afMCu" aria-live="polite"></p>
      <button type="button" class="btn" data-act="mat-add">Add to the bag</button>
    </section>`;
  }

  // ----- Tab: Forge (the active project) -----
  function forgeTab(f) {
    const p = f.project;
    if (!p) {
      return `<section class="room-section">
        <h2>The workbench</h2>
        <p>One project at a time. Tell your GM what you want to make, then forge it and risk it.</p>
        <button type="button" class="btn" data-act="proj-new">Start a project</button>
      </section>`;
    }
    const c = calc(f, p);
    const gm = isGM();
    const planning = p.status === 'planning';
    const canPlan = gm || planning;
    const mats = f.materials.filter((m) => !m.gone && num(m.qty) > 0);
    const status = { planning: 'Planning', withGM: 'With your GM', approved: 'Approved: roll the dice', rolled: 'Rolled' }[p.status];
    const procText = {
      four: 'Four stage rolls, added together.',
      single: `One roll${c.proc.advantage && !c.proc.disadvantage ? ' with advantage' : ''}${c.proc.disadvantage && !c.proc.advantage ? ' at disadvantage' : ''} against DC ${R.STAGE_DC[R.rarityIndex(c.rarity)]}.`,
      auto: 'Automatic success, with the right materials, time and workshop.',
      'not-allowed': 'More than one rarity above your rank: not a standard attempt. Only your GM can make a story exception.',
    }[c.proc.kind];
    const items = f.items.filter((i) => !i.gone);

    const plan = `
    <section class="room-section">
      <div class="af-status"><span>${esc(status)}</span>${gm && p.status !== 'planning' ? `<button type="button" class="btn ghost small" data-act="proj-back">Back to planning</button>` : ''}</div>
      <h2>${esc(p.name || 'New project')}</h2>
      ${field('afPName', 'Name or concept', p.name, { bind: 'f.project.name', dis: !canPlan })}
      ${area('afPAmb', 'Your ambition', p.ambition, { bind: 'f.project.ambition', dis: !canPlan, ph: 'An axe that strikes Giants with thunder…' })}
      ${select('afPMode', 'Kind of work', p.mode, [['new', 'Make it new'], ['reinforce', 'Reinforce something I own (half the CU)'], ['infuse', 'Infuse a bought or existing base']], { bind: 'f.project.mode', dis: !canPlan })}
      ${p.mode !== 'new' ? select('afPBase', 'Base item', p.baseId, [['', 'Choose an item…'], ...items.map((i) => [i.id, i.name])], { bind: 'f.project.baseId', dis: !canPlan, hint: items.length ? 'The original stays intact on a setback. A catastrophe can destroy it.' : 'Add the base on the Armoury tab first.' }) : ''}
      <div class="af-row">
        ${select('afPItem', 'Item', p.item, R.ITEMS.map((i) => [i.key, i.cu == null ? i.label : `${i.label} (${i.small ? `${i.cu} / small ${i.small}` : i.cu} CU)`]), { bind: 'f.project.item', dis: !canPlan })}
        ${c.it.small ? check('afPSmall', 'For a Small wearer', p.small, { bind: 'f.project.small', dis: !canPlan }) : ''}
        ${c.it.cu == null ? field('afPCU', 'CU needed (GM sets)', p.customCU, { type: 'number', bind: 'f.project.customCU', min: 0, redraw: true, dis: !gm && !planning }) : ''}
      </div>
      <div class="af-row">
        ${select('afPFam', 'Item family', c.family, ['', ...R.ALL_ITEM_FAMILIES], { bind: 'f.project.family', dis: !canPlan })}
        ${select('afPMat', 'Material family', p.material, R.MATERIAL_FAMILIES, { bind: 'f.project.material', dis: !canPlan })}
      </div>
      ${select('afPRar', 'Rarity you’re hoping for', p.rarity, R.RARITIES, { bind: 'f.project.rarity', dis: !canPlan })}
      ${f.recipes.length ? select('afPRec', 'Exact recipe made before?', p.recipeId, [['', 'No, a new design'], ...f.recipes.map((r) => [r.id, r.name])], { bind: 'f.project.recipeId', dis: !canPlan }) : ''}
      ${check('afPExam', 'This is a Guild or mentor trial (always four stages)', p.exam, { bind: 'f.project.exam', dis: !canPlan })}

      <div class="af-checks">
        <p class="${c.bp ? 'af-ok' : 'af-warn'}">${c.bp ? `Blueprint: ${esc(c.bp.itemFamily)} in ${esc(c.bp.materialFamily)}, up to ${esc(c.bp.maxRarity)}.` : 'No matching blueprint: disadvantage on every roll.'}</p>
        ${c.proc.aboveRank ? '<p class="af-warn">One rarity above your rank: +5 to every stage DC (+20 to the total).</p>' : ''}
        <p><b>${esc(procText)}</b>${c.proc.kind === 'four' ? ` DC ${c.dc} per stage, <b>${c.target}</b> total.` : ''}</p>
      </div>
      ${c.proc.aboveRank ? `<blockquote class="af-warning"><p>“The forge respects neither titles nor courage. This plan is beyond what you have proved you can bind. Bring it to the anvil if you wish, but know that a single mistake may leave you holding nothing at all.”</p><p>Catastrophe can destroy the materials you commit, and anything already on the anvil.</p></blockquote>` : ''}
    </section>

    <section class="room-section">
      <h2>Materials for this project</h2>
      <p>${c.need == null ? 'Your GM sets the CU for this item.' : p.mode === 'infuse' ? 'The base already has its structure. Add only the magical ingredients.' : `Needs <b>${c.need} CU</b>${p.mode === 'reinforce' ? ' to reinforce' : ''}, plus sensible supporting supplies.`}</p>
      ${
        mats.length
          ? `<ul class="af-use">${mats
              .filter((m) => m.kind !== 'binder')
              .map(
                (m) => `<li><span><b>${esc(m.part)}</b> <span class="af-soft">${esc(R.effectiveTier(m))} · ${fmt(num(m.qty))} ${m.kind === 'structural' ? 'CU' : 'left'}</span></span>
                ${field(`afUse${m.id}`, 'Use', p.use[m.id] ?? '', { type: 'number', bind: `f.project.use.${m.id}`, min: 0, max: m.qty, step: m.kind === 'structural' ? 0.5 : 1, redraw: true, dis: !canPlan })}</li>`
              )
              .join('')}</ul>`
          : '<p class="af-soft">Your bag is empty. Add materials on the Materials tab.</p>'
      }
      ${c.need != null && p.mode !== 'infuse' ? `<p class="${c.have >= c.need ? 'af-ok' : 'af-warn'}">${fmt(c.have)} of ${c.need} CU committed.</p>` : ''}
      ${select('afPBinder', 'Binder', p.binderId, [['', 'No binder'], ...mats.filter((m) => m.kind === 'binder').map((m) => [m.id, `${m.part} (${R.effectiveTier(m)})`])], { bind: 'f.project.binderId', dis: !canPlan })}
      <p class="af-soft"><b>Binder guide for ${esc(c.rarity)}:</b> ${esc(R.binderGuide(c.rarity))} One binder serves the whole item and does not add powers.</p>
      ${field('afPWork', 'Workshop and time', p.workshop, { bind: 'f.project.workshop', dis: !canPlan, ph: 'Town workshop, bastion, Portable Arcane Forge…' })}
      <h3>Your roll bonus</h3>
      <div class="af-row">
        ${field('afPAbil', 'Ability modifier', p.ability, { type: 'number', bind: 'f.project.ability', redraw: true, dis: !canPlan })}
        ${field('afPProf', 'One proficiency bonus', p.prof, { type: 'number', bind: 'f.project.prof', redraw: true, dis: !canPlan })}
      </div>
      ${R.specBonus(f.rank) ? check('afPTrade', `My trade applies (+${R.specBonus(f.rank)})`, p.tradeApplies, { bind: 'f.project.tradeApplies', dis: !canPlan }) : ''}
      <p class="af-soft">Each roll: d20 ${sign(c.baseMod)}. Never add proficiency twice.</p>
      ${planning ? `<p class="af-warn" id="afSendMsg" role="alert" hidden></p><button type="button" class="btn" data-act="proj-send" ${c.proc.kind === 'not-allowed' && !gm ? 'disabled' : ''}>Ask my GM</button>` : ''}
      ${planning ? `<button type="button" class="btn ghost small" data-act="proj-drop">Set this project aside</button>` : ''}
    </section>`;

    return plan + gmPanel(f, p, c) + rollPanel(f, p, c) + resultPanel(f, p, c);
  }

  // The GM's moment: approve the whole item, and write one result or three hidden cards.
  function gmPanel(f, p, c) {
    if (p.status === 'planning') return '';
    const gm = isGM();
    if (!gm) {
      if (p.status !== 'withGM') {
        return `<section class="room-section"><h2>Your GM approved it</h2>
          ${readout('Rarity', c.rarity)}${readout('Attunement', p.gm.attune ? 'Required' : 'Not required')}${readout('Workbench time', p.gm.hours ? `${p.gm.hours} hours` : c.hours)}
          ${p.gm.binder ? readout('Binder', p.gm.binder) : ''}${p.gm.note ? `<p>${esc(p.gm.note)}</p>` : ''}
          ${p.gm.resultType === 'one' ? `<div class="af-agreed"><b>Agreed result</b><p>${esc(p.gm.oneResult)}</p></div>` : '<p>Your GM has written three possible results: <b>Sound</b>, <b>Refined</b> and <b>Exceptional</b>. A better total earns a better one. An unused natural 20 lets you choose.</p>'}
        </section>`;
      }
      return `<section class="room-section af-wait"><h2>Waiting for your GM</h2>
        <p>Your GM checks the whole design, sets the rarity, and writes the possible results before you roll.</p>
        ${linkHelp()}
      </section>`;
    }
    const h = cardsFor(state.hidden, p);
    const locked = p.status === 'rolled';
    const single = c.proc.kind !== 'four';
    const resultType = single ? 'one' : p.gm.resultType;
    return `
    <section class="room-section af-gm">
      <h2>${gmTag} The GM’s moment</h2>
      <p class="af-soft">Judge the complete item: what it does, how often, against whom, and with what else it stacks. Players see your rarity and limits, never the hidden cards until you reveal one.</p>
      <div class="af-row">
        ${select('afGRar', 'Final rarity', p.gm.rarity || p.rarity, R.RARITIES, { bind: 'f.project.gm.rarity', dis: locked })}
        ${check('afGAtt', 'Needs attunement', p.gm.attune, { bind: 'f.project.gm.attune', dis: locked })}
      </div>
      ${c.rarity === 'Legendary' ? check('afGMp', 'Bespoke Grandmaster masterpiece (DC 25, total 100)', p.gm.masterpiece, { bind: 'f.project.gm.masterpiece', dis: locked }) : ''}
      ${field('afGBinder', 'Binder needed? Why or why not', p.gm.binder, { bind: 'f.project.gm.binder', dis: locked, hint: R.binderGuide(c.rarity) })}
      <div class="af-row">
        ${field('afGExtra', 'Extra magical properties', p.gm.extra, { type: 'number', bind: 'f.project.gm.extra', min: 0, redraw: true, dis: locked, hint: `Time: ${c.hours}` })}
        ${field('afGHours', 'Hours rolled', p.gm.hours, { type: 'number', bind: 'f.project.gm.hours', min: 0, dis: locked })}
      </div>
      ${area('afGNote', 'Note to the player (they see this)', p.gm.note, { bind: 'f.project.gm.note', dis: locked, ph: 'Activation, range, uses, saving throw DC…' })}
      ${single ? '<p class="af-soft">One roll or automatic: agree one finished result before rolling.</p>' : select('afGType', 'Results', resultType, [['cards', 'Three hidden cards: Sound, Refined, Exceptional'], ['one', 'One agreed result']], { bind: 'f.project.gm.resultType', dis: locked })}
      ${
        resultType === 'one'
          ? area('afGOne', 'The agreed result (the player sees this)', p.gm.oneResult, { bind: 'f.project.gm.oneResult', dis: locked })
          : `<div class="af-cards-edit">
            ${area('afGSound', 'A: Sound (hidden)', h.sound, { bind: `h.cards.${p.id}.sound`, ph: 'The essential purpose.' })}
            ${area('afGRef', 'B: Refined (hidden)', h.refined, { bind: `h.cards.${p.id}.refined`, ph: 'A meaningful improvement.' })}
            ${area('afGExc', 'C: Exceptional (hidden)', h.exceptional, { bind: `h.cards.${p.id}.exceptional`, ph: 'Closest to the full ambition, same rarity.' })}
            ${field('afGLim', 'Limits (shown with the card)', h.limits, { bind: `h.cards.${p.id}.limits`, ph: 'Uses, targets, DC, range, duration, attunement' })}
            <p class="af-soft">All three must be things you’re happy to grant before the dice are touched.</p>
          </div>`
      }
      ${p.status === 'withGM' ? `<p class="af-warn" id="afApproveMsg" role="alert" hidden></p><button type="button" class="btn" data-act="proj-approve">Approve: ready to forge</button>` : ''}
    </section>`;
  }

  function linkHelp() {
    if (!online) return `<p>On this phone: hand it to your GM, who switches to <b>GM</b> view at the top.</p>`;
    if (online.lock === 'player') return `<p>Your GM, <b>${esc(online.gmName)}</b>, sees this under <b>Your table</b>. Or show them this QR to open it straight away.</p><button type="button" class="btn ghost small" data-act="show-open-qr">Show my GM a QR</button><div id="afQrBox"></div>`;
    return `<p>Link your GM first. They scan this QR, then they can approve your projects.</p><button type="button" class="btn small" data-act="link-gm">Link to my GM</button><div id="afQrBox"></div>`;
  }

  // The four stages (or one roll), typed in from the real dice at the table.
  function rollPanel(f, p, c) {
    if (p.status !== 'approved' && p.status !== 'rolled') return '';
    const locked = p.status === 'rolled' && !isGM();
    const res = rollsResult(f, p, c);
    let body = '';
    if (c.proc.kind === 'four') {
      body = `<p>Roll each stage at the table and type in the die${res.twoDice ? 's (both: the lower one counts)' : ''}. Stages can fail and still be rescued: only the total matters.</p>
      <ol class="af-stages">${p.stages
        .map((s, i) => {
          const row = res.rows?.[i];
          return `<li>
            <h3>Stage ${i + 1}: ${esc(c.stageNames[i])}</h3>
            <div class="af-row af-dice">
              ${field(`afS${i}a`, res.twoDice ? 'Die 1' : 'd20', s.d1, { type: 'number', bind: `f.project.stages.${i}.d1`, min: 1, max: 20, redraw: true, dis: locked })}
              ${res.twoDice ? field(`afS${i}b`, 'Die 2', s.d2, { type: 'number', bind: `f.project.stages.${i}.d2`, min: 1, max: 20, redraw: true, dis: locked }) : ''}
              ${field(`afS${i}m`, 'Bonus', s.mod === '' ? c.baseMod : s.mod, { type: 'number', bind: `f.project.stages.${i}.mod`, redraw: true, dis: locked })}
            </div>
            ${check(`afS${i}h`, 'A qualified helper assisted (+2)', s.help, { bind: `f.project.stages.${i}.help`, dis: locked })}
            ${row && Number.isInteger(row.kept) && row.kept >= 1 && row.kept <= 20 ? `<p class="af-stage-total">Kept ${row.kept}${row.kept === 20 ? ' (natural 20)' : row.kept === 1 ? ' (natural 1)' : ''}${row.rerolled ? ' after Steady Hand' : ''} → <b>${row.total}</b> <span class="af-soft">(DC ${c.dc})</span></p>` : ''}
          </li>`;
        })
        .join('')}</ol>
      ${
        R.hasSteadyHand(f.rank) && res.rows?.some((r) => r.kept === 1 || r.rerolled)
          ? `<div class="af-steady"><h3>Master’s Steady Hand</h3><p>Once this project, reroll one natural 1. The new die stands, even if it’s another 1.</p>
            <div class="af-row">${select('afRrS', 'Stage', p.reroll.stage, [['', 'Not used'], ...[0, 1, 2, 3].map((i) => [String(i), `Stage ${i + 1}`])], { bind: 'f.project.reroll.stage', dis: locked })}
            ${field('afRrD', 'New die', p.reroll.die, { type: 'number', bind: 'f.project.reroll.die', min: 1, max: 20, redraw: true, dis: locked })}</div></div>`
          : ''
      }
      ${res.complete ? `<p class="af-sum">Total <b>${res.sum}</b> of ${res.target} (${sign(res.margin)})${res.cancelled ? ` · ${res.cancelled} natural 1 cancelled by a 20` : ''}</p>` : ''}`;
    } else if (c.proc.kind === 'single') {
      body = `<p>One roll${res.twoDice ? ': type in both dice' : ''}. A kept natural 1 is a catastrophe.</p>
      <div class="af-row af-dice">
        ${field('afSg1', res.twoDice ? 'Die 1' : 'd20', p.single.d1, { type: 'number', bind: 'f.project.single.d1', min: 1, max: 20, redraw: true, dis: locked })}
        ${res.twoDice ? field('afSg2', 'Die 2', p.single.d2, { type: 'number', bind: 'f.project.single.d2', min: 1, max: 20, redraw: true, dis: locked }) : ''}
        ${field('afSgM', 'Bonus', p.single.mod === '' ? c.baseMod : p.single.mod, { type: 'number', bind: 'f.project.single.mod', redraw: true, dis: locked })}
      </div>
      ${res.complete ? `<p class="af-sum">Kept ${res.kept} → total <b>${res.total}</b> against DC ${res.dc}</p>` : ''}`;
    } else if (c.proc.kind === 'auto') {
      body = '<p>No roll needed: an exact familiar recipe well below your rank. It still takes the full time and materials.</p>';
    } else {
      body = '<p class="af-warn">This rarity is beyond a standard attempt for your rank.</p>';
    }
    return `<section class="room-section">
      <h2>Forge it</h2>
      ${body}
      ${p.status === 'approved' ? `<p class="af-warn" id="afRollMsg" role="alert" hidden></p><button type="button" class="btn" data-act="proj-roll" ${res.complete ? '' : 'disabled'}>Lock in the result</button>` : ''}
      ${p.status === 'rolled' && isGM() ? '<button type="button" class="btn ghost small" data-act="proj-unroll">Unlock the rolls</button>' : ''}
    </section>`;
  }

  // After the dice: success reveals a card; a failure lets the GM say what was lost.
  function resultPanel(f, p, c) {
    if (p.status !== 'rolled' || !p.result) return '';
    const r = p.result;
    const gm = isGM();
    const o = R.OUTCOMES[r.outcome] || { title: r.outcome === 'failed' ? 'Not made' : r.outcome, text: r.outcome === 'failed' ? 'The roll missed the DC. Your GM decides what that costs.' : '' };
    const success = r.outcome === 'success';
    const cards = p.gm.resultType === 'cards' && c.proc.kind === 'four';
    let body = `<div class="af-outcome af-o-${esc(r.outcome)}"><h3>${esc(o.title)}</h3><p>${esc(o.text)}</p>${r.why ? `<p class="af-soft">${esc(r.why)}</p>` : ''}</div>`;

    if (success && cards) {
      const earned = r.band;
      const want = earned === 'choose' ? ['sound', 'refined', 'exceptional'] : [earned];
      body += earned === 'choose' ? '<p><b>An unused natural 20!</b> All three versions are revealed and you choose.</p>' : `<p>Your total earned the <b>${esc(R.BANDS[earned])}</b> version.</p>`;
      if (gm && want.some((b) => !p.revealed[b])) {
        const h = cardsFor(state.hidden, p);
        const missing = want.filter((b) => !h[b]);
        body += missing.length
          ? `<p class="af-warn">Write the ${missing.map((b) => R.BANDS[b]).join(', ')} card above first.</p>`
          : `<button type="button" class="btn" data-act="reveal">Reveal ${earned === 'choose' ? 'all three cards' : `the ${R.BANDS[earned]} card`} to the player</button>`;
      }
      const shown = Object.keys(p.revealed);
      if (shown.length) {
        body += `<div class="af-sealed">${['sound', 'refined', 'exceptional']
          .filter((b) => p.revealed[b])
          .map((b) =>
            p.flipped[b] || gm
              ? `<article class="af-cardface"><p class="card-kind">${esc(R.BANDS[b])}</p><p>${esc(p.revealed[b].text)}</p>${p.revealed[b].limits ? `<p class="af-soft"><b>Limits:</b> ${esc(p.revealed[b].limits)}</p>` : ''}
                ${earned === 'choose' ? `<label class="af-check"><input type="radio" name="afChoose" value="${b}" data-act="choose" ${p.chosen === b ? 'checked' : ''}> <span>Choose ${esc(R.BANDS[b])}</span></label>` : ''}</article>`
              : `<button type="button" class="af-cardback" data-act="flip" data-band="${b}" aria-label="Turn over the ${esc(R.BANDS[b])} card"><span class="seal" aria-hidden="true">&amp;</span><span>${esc(R.BANDS[b])}</span><small>Tap to reveal</small></button>`
          )
          .join('')}</div>`;
      } else if (!gm) body += '<p>Waiting for your GM to reveal it.</p>';
    } else if (success) {
      body += p.gm.oneResult ? `<div class="af-agreed"><b>Agreed result</b><p>${esc(p.gm.oneResult)}</p></div>` : '';
    }

    const makesItem = success || p.gmMake;
    const ready = success ? (cards ? (r.band === 'choose' ? Boolean(p.chosen) && Object.keys(p.flipped).length >= 3 : Boolean(p.revealed[r.band]) && (p.flipped[r.band] || gm)) : true) : p.gmMake && p.gmText.trim();

    if (!success) {
      // What survives is the GM's call. Committed materials are listed for the GM to tick.
      const committed = c.used;
      body += `<h3>What was lost</h3>
        ${gm ? '<p class="af-soft">Tick what is lost. Anything not ticked goes back in the bag.</p>' : '<p class="af-soft">Your GM ticks what is lost.</p>'}
        <ul class="af-lost">${committed.map((x) => `<li>${check(`afLost${x.m.id}`, `${esc(x.m.part)}: ${fmt(x.q)} ${x.m.kind === 'structural' ? 'CU' : ''}`, p.lost[x.m.id], { bind: `f.project.lost.${x.m.id}`, dis: !gm })}</li>`).join('')}
        ${c.binder ? `<li>${check('afLostB', `Binder: ${esc(c.binder.part)}`, p.lost[c.binder.id], { bind: `f.project.lost.${c.binder.id}`, dis: !gm })}</li>` : ''}
        ${p.baseId ? `<li>${check('afLostBase', `The base item: ${esc(f.items.find((i) => i.id === p.baseId)?.name || 'base')}`, p.baseLost, { bind: 'f.project.baseLost', dis: !gm })}</li>` : ''}</ul>
        ${c.binder && r.outcome !== 'catastrophe' ? `<div class="af-row">${field('afD6', 'Optional d6: what survives', p.d6, { type: 'number', bind: 'f.project.d6', min: 1, max: 6, redraw: true, dis: !gm })}</div>${R.survives(p.d6) ? `<p class="af-out">${esc(R.survives(p.d6).text)}</p>` : ''}` : ''}
        ${
          r.outcome !== 'catastrophe' && r.outcome !== 'setback' && (gm || p.gmMake)
            ? `${check('afGMake', 'The item is still made, as the GM describes', p.gmMake, { bind: 'f.project.gmMake', dis: !gm })}
               ${p.gmMake ? area('afGText', 'What it does now', p.gmText, { bind: 'f.project.gmText', dis: !gm, ph: 'Reduced function, a quirk or impairment…' }) : ''}`
            : ''
        }`;
    }

    // Finish: name it, give it a look, record XP.
    const xp = R.xpAward({ rank: f.rank, rarity: c.rarity, success, firstNewDesign: !c.recipe });
    const base = p.baseId ? f.items.find((i) => i.id === p.baseId) : null;
    body += `<h3>${makesItem ? 'Finish' : 'Close the project'}</h3>
      ${
        makesItem && ready
          ? `${field('afFName', 'Item name', p.finish.name || base?.name || p.name, { bind: 'f.project.finish.name' })}
             <div class="af-row af-look">
               ${shapeSVG(c.it.shape, p.finish.metal, p.finish.accent, 'Preview')}
               <div>${field('afFMetal', 'Main colour', p.finish.metal, { type: 'color', bind: 'f.project.finish.metal', redraw: true })}
               ${field('afFAccent', 'Accent colour', p.finish.accent, { type: 'color', bind: 'f.project.finish.accent', redraw: true })}</div>
             </div>`
          : makesItem
            ? '<p class="af-soft">Turn the card over first.</p>'
            : ''
      }
      <p>${xp.dice ? `Crafting XP: roll <b>${xp.dice}</b> (${esc(xp.text)})` : esc(xp.text)}</p>
      ${xp.dice ? field('afFXp', 'XP rolled', p.finish.xp, { type: 'number', bind: 'f.project.finish.xp', min: 0 }) : ''}
      <button type="button" class="btn" data-act="proj-finish" ${makesItem && !ready ? 'disabled' : ''}>${makesItem ? (base ? 'Finish: update the item' : 'Finish: put it in my armoury') : 'Close the project'}</button>`;
    return `<section class="room-section"><h2>The result</h2>${body}</section>`;
  }

  // ----- Tab: Armoury -----
  function itemCardHTML(f, it, { editable = true } = {}) {
    const gm = isGM() && editable;
    const attunedCount = f.items.filter((i) => i.attuned && !i.gone).length;
    const fields = [
      ['Type', it.label || ''],
      ['Rarity', it.rarity],
      ['Attunement', it.attune ? 'Required' : 'Not required'],
      it.band ? ['Version', R.BANDS[it.band] || it.band] : null,
      it.madeBy ? ['Made by', it.madeBy] : null,
      it.mark ? ['Maker’s mark', it.mark] : null,
      it.from ? ['Made from', it.from] : null,
    ].filter(Boolean);
    return `<article class="af-item-card" id="afCard-${esc(it.id)}">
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
                  ${select(`afIR${it.id}`, 'Rarity', it.rarity, ['Mundane', ...R.RARITIES], { bind: `item.${it.id}.rarity` })}
                  ${check(`afIAt${it.id}`, 'Needs attunement', it.attune, { bind: `item.${it.id}.attune` })}
                  ${select(`afIS${it.id}`, 'Shown in the armoury as', it.show, [['weapon', 'Weapon'], ['armour', 'Armour'], ['accessory', 'Accessory or trinket']], { bind: `item.${it.id}.show` })}
                  ${area(`afIT${it.id}`, 'What it does', it.text, { bind: `item.${it.id}.text` })}
                </details>`
                  : ''
              }
              <div class="card-actions"><button type="button" class="btn small" data-act="pdf" data-id="${esc(it.id)}">Download PDF</button>
              <button type="button" class="btn ghost small" data-act="item-gone" data-id="${esc(it.id)}">Put away</button>
              <span class="af-soft" id="afPdfMsg-${esc(it.id)}" aria-live="polite"></span></div>`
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
    ${L.rest.length ? `<h3>Everything else</h3><ul class="af-rest">${L.rest.map((it) => `<li>${interactive ? `<button type="button" class="linkish" data-act="open-item" data-id="${esc(it.id)}">${esc(it.name)}</button>` : esc(it.name)} <span class="af-soft">${esc(it.rarity)}</span></li>`).join('')}</ul>` : ''}`;
  }

  function armouryTab(f) {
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
    return `
    <section class="room-section">
      <h2>Armoury</h2>
      <p>Your top three weapons hang on the rack, your top armour on the mannequin with the next two on pegs, and your top three accessories in the case. Tap one to see its card.</p>
      ${armouryScene(f)}
    </section>
    ${open ? `<section class="room-section" id="afOpen"><h2>Item card</h2>${itemCardHTML(f, open)}</section>` : ''}
    <section class="room-section">
      <h2>What goes on show</h2>
      ${live.length ? `<p class="af-soft">Order only changes what’s displayed, not what you’re wearing.</p>${order('weapon', 'Weapons')}${order('armour', 'Armour')}${order('accessory', 'Accessories and trinkets')}` : '<p class="af-soft">Nothing yet. Finish a project, or add something you already own.</p>'}
    </section>
    <section class="room-section">
      <h2>Add something you already own</h2>
      <p class="af-soft">A bought base or a found item, so you can show it, wear it or infuse it. Your GM can edit its rules.</p>
      ${field('afNIName', 'Name', '')}
      ${select('afNIType', 'Type', 'longsword', R.ITEMS.filter((i) => i.key !== 'other').map((i) => [i.key, i.label]).concat([['ring', 'Ring'], ['amulet', 'Amulet'], ['cloak', 'Cloak'], ['other', 'Other trinket']]), { redraw: false })}
      ${select('afNIRar', 'Rarity', 'Mundane', ['Mundane', ...R.RARITIES], { redraw: false })}
      ${check('afNIAtt', 'Needs attunement', false, { redraw: false })}
      ${area('afNIText', 'What it does', '', { ph: 'Optional' })}
      <button type="button" class="btn" data-act="item-add">Add to my armoury</button>
    </section>`;
  }

  // ----- Tab: Equipment -----
  function equipmentTab(f) {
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

  function exampleSection() {
    return `<section class="room-section"><h2>An example from the book</h2>
      <p class="af-soft">The Giantbreaker’s Wrath, from the Arcane Forge book, with its three possible results.</p>
      ${card.cardHTML(sample.SAMPLE_ITEM).replace(/<div class="card-actions">[\s\S]*?<\/div>/, '')}</section>`;
  }

  // ----- Friend view: read only -----
  function friendHTML(f) {
    return `<header class="room-hero"><div class="af-anvil" aria-hidden="true"></div><h1>${esc(f?.name || 'A forger')}</h1><p>${esc(online.ownerName)}’s armoury · read only</p></header>
      <div class="room-body"><section class="room-section"><h2>Armoury</h2>${f ? armouryScene(f, { interactive: false }) : '<p>Nothing on show yet.</p>'}</section>
      ${f ? `<section class="room-section"><h2>Items</h2>${f.items.filter((i) => !i.gone).map((i) => itemCardHTML(f, i, { editable: false })).join('') || '<p class="af-soft">None yet.</p>'}</section>` : ''}
      ${exampleSection()}</div>`;
  }

  const TABS = [
    ['forger', 'Forger'],
    ['materials', 'Materials'],
    ['forge', 'Workbench'],
    ['armoury', 'Armoury'],
    ['equipment', 'Equipment'],
  ];

  function draw() {
    if (!host.isConnected) return stopWatching();
    if (online?.lock === 'friend') {
      host.innerHTML = friendHTML(state.f);
      return;
    }
    const f = state.f;
    const y = window.scrollY;
    const tab = TABS.some(([k]) => k === state.tab) ? state.tab : 'forger';
    const body = !f
      ? startHTML()
      : { forger: forgerTab, materials: materialsTab, forge: forgeTab, armoury: armouryTab, equipment: equipmentTab }[tab](f);
    host.innerHTML = `
      <header class="room-hero">
        <div class="af-anvil" aria-hidden="true"></div>
        <h1>Arcane Forge</h1>
        <p>${f ? `${esc(f.name || 'Your forger')} · ${esc(f.rank)} · ${f.xp} XP` : 'Harvest, plan, forge it and risk it.'}</p>
      </header>
      ${roleBar()}
      ${
        f
          ? `<nav class="af-tabs" role="tablist" aria-label="Forge sections">${TABS.map(
              ([k, l]) => `<button type="button" role="tab" data-act="tab" data-tab="${k}" aria-selected="${tab === k}"${k === 'forge' && f.project ? ' class="af-dot"' : ''}>${l}</button>`
            ).join('')}</nav>`
          : ''
      }
      <div class="room-body">
        ${notice ? `<p class="af-banner" role="status">${esc(notice)}</p>` : ''}
        ${body}
        ${exampleSection()}
        ${footNote()}
      </div>`;
    window.scrollTo(0, y);
    wireMaterialForm();
  }

  // Live hints on the Materials tab (CU from unit x count; harvest DC and Pristine).
  function wireMaterialForm() {
    const q = (id) => host.querySelector(`#${id}`);
    const cuOut = q('afMCu');
    if (cuOut) {
      const upd = () => {
        const kind = q('afMKind').value;
        q('afMStruct').hidden = kind !== 'structural';
        cuOut.textContent = kind === 'structural' ? `= ${fmt(num(q('afMCount').value) * R.unitCU(q('afMUnit').value))} CU` : '';
      };
      ['afMKind', 'afMUnit', 'afMCount'].forEach((id) => q(id).addEventListener('input', upd));
      // Suggest the material family from the unit; the player can change it.
      const FAM = { billet: 0, timber: 3, bone: 1, sheet: 4, 'hide-s': 4, 'hide-m': 4, 'hide-l': 4, 'scale-s': 1, 'scale-m': 1, 'scale-l': 1 };
      q('afMUnit').addEventListener('change', () => (q('afMFam').value = R.MATERIAL_FAMILIES[FAM[q('afMUnit').value]] || ''));
      upd();
    }
    const hv = q('afHvOut');
    if (hv) {
      const upd = () => {
        const b = R.harvestBand(q('afHvCr').value === '' ? NaN : q('afHvCr').value);
        if (!b) return (hv.textContent = 'Enter the CR to see the DC.');
        let t = `${b.tier} material, harvest DC ${b.dc}.`;
        if (q('afHvTot').value !== '') {
          const r = R.harvestResult({ natural: q('afHvNat').value, total: q('afHvTot').value, dc: b.dc });
          t += r.success ? (r.pristine ? ` Success, and Pristine: counts as ${R.tierUp(b.tier)}.` : ' Success.') : ' Failed: that part is ruined. Other parts aren’t spoiled.';
          q('afMTier').value = b.tier;
          q('afMPristine').checked = r.pristine;
        }
        hv.textContent = t;
      };
      ['afHvCr', 'afHvNat', 'afHvTot'].forEach((id) => q(id).addEventListener('input', upd));
    }
  }

  // ----- Data binding -----
  function setBound(path, value) {
    const parts = path.split('.');
    let obj;
    if (parts[0] === 'f') obj = state.f;
    else if (parts[0] === 'h') obj = state.hidden;
    else if (parts[0] === 'equip') {
      state.f.equip[parts.slice(1).join('.')] = value;
      return;
    } else if (parts[0] === 'item') {
      obj = state.f.items.find((i) => i.id === parts[1]);
      parts.splice(0, 1);
    }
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
    if (!el || el.type === 'checkbox' || el.tagName === 'SELECT') return;
    setBound(el.dataset.bind, valueOf(el));
    if (el.dataset.bind === 'f.xp' && state.f.xp === '') state.f.xp = 0;
    save();
  });
  host.addEventListener('change', (e) => {
    const el = e.target.closest('[data-bind]');
    if (!el) return;
    setBound(el.dataset.bind, valueOf(el));
    if (el.dataset.bind === 'f.project.item') {
      const it = R.findItem(el.value);
      if (it.family) state.f.project.family = it.family;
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

  function finishProject() {
    const f = state.f;
    const p = f.project;
    const c = calc(f, p);
    const r = p.result;
    const success = r.outcome === 'success';
    const makesItem = success || p.gmMake;
    // Materials: a made item uses everything committed; a failure loses only what the GM ticked.
    const take = (m, q) => {
      m.qty = Math.max(0, Math.round((num(m.qty) - q) * 10) / 10);
    };
    for (const x of c.used) if (makesItem || p.lost[x.m.id]) take(x.m, x.q);
    if (c.binder && (makesItem || p.lost[c.binder.id])) take(c.binder, 1);
    let itemName = '';
    if (makesItem) {
      let text = p.gmMake && !success ? p.gmText : p.gm.oneResult;
      let bandKey = '';
      if (success && p.gm.resultType === 'cards' && c.proc.kind === 'four') {
        bandKey = r.band === 'choose' ? p.chosen : r.band;
        const card = p.revealed[bandKey];
        text = card ? `${card.text}${card.limits ? `\nLimits: ${card.limits}` : ''}` : '';
      }
      if (p.gm.note) text = `${text}${text ? '\n' : ''}${p.gm.note}`;
      const base = p.baseId ? f.items.find((i) => i.id === p.baseId) : null;
      const fields = {
        name: (p.finish.name || base?.name || p.name || 'Unnamed creation').trim(),
        label: c.it.key === 'other' ? base?.label || 'Item' : c.it.label,
        family: c.family,
        material: p.material,
        rarity: c.rarity,
        attune: Boolean(p.gm.attune),
        band: bandKey,
        text,
        madeBy: f.name,
        mark: f.mark,
        from: c.used.map((x) => x.m.part).concat(c.binder ? [c.binder.part] : []).join(', '),
        look: { metal: p.finish.metal, accent: p.finish.accent },
      };
      if (base) Object.assign(base, fields);
      else f.items.push({ id: uid(), show: c.it.show, shape: c.it.shape, attuned: false, gone: false, ...fields });
      itemName = fields.name;
      // An exact successful design becomes a known recipe.
      if (success && !c.recipe) f.recipes.push({ id: uid(), name: fields.name, label: fields.label, family: c.family, material: p.material, rarity: c.rarity });
    }
    if (p.baseLost && !makesItem) {
      const base = f.items.find((i) => i.id === p.baseId);
      if (base) base.gone = true;
    }
    const xp = num(p.finish.xp);
    if (xp > 0) f.xp = num(f.xp) + xp;
    f.log.push({ id: p.id, name: itemName || p.name, rarity: c.rarity, outcome: (R.OUTCOMES[r.outcome] || { title: 'Not made' }).title, xp, at: new Date().toISOString() });
    f.project = null;
    state.tab = makesItem ? 'armoury' : 'forger';
    notice = makesItem ? `${itemName} is in your armoury.` : 'Project closed.';
  }

  host.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const act = b.dataset.act;
    const f = state.f;
    const p = f?.project;
    const q = (id) => host.querySelector(`#${id}`);
    if (act === 'role') {
      state.role = b.dataset.role === 'gm' ? 'gm' : 'player';
      save();
      return draw();
    }
    if (act === 'tab') {
      state.tab = b.dataset.tab;
      notice = '';
      save();
      draw();
      host.querySelector('.af-tabs [aria-selected="true"]')?.focus();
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
    } else if (act === 'bp-del') {
      f.blueprints.splice(Number(b.dataset.i), 1);
    } else if (act === 'mat-add') {
      const part = q('afMPart').value.trim();
      if (!part) return q('afMPart').focus();
      const kind = q('afMKind').value;
      const count = num(q('afMCount').value, 1);
      f.materials.push({
        id: uid(),
        part,
        creature: q('afMFrom').value.trim(),
        kind,
        tier: q('afMTier').value,
        pristine: q('afMPristine').checked,
        qty: kind === 'structural' ? count * R.unitCU(q('afMUnit').value) : Math.max(1, count),
        family: q('afMFam').value,
        notes: q('afMNotes').value.trim(),
      });
      notice = `${part} added to the bag.`;
    } else if (act === 'mat-gone') {
      f.materials[Number(b.dataset.i)].gone = true;
    } else if (act === 'proj-new') {
      f.project = newProject(f);
    } else if (act === 'proj-drop') {
      f.log.push({ id: p.id, name: p.name || 'Project', rarity: p.rarity, outcome: 'Set aside', xp: 0, at: new Date().toISOString() });
      f.project = null;
    } else if (act === 'proj-send') {
      const c = calc(f, p);
      if (!p.name.trim()) return msg('afSendMsg', 'Give the project a name first.');
      if (c.proc.kind === 'not-allowed' && !isGM()) return msg('afSendMsg', 'That rarity is beyond a standard attempt.');
      p.status = 'withGM';
      if (!p.gm.rarity) p.gm.rarity = p.rarity;
    } else if (act === 'proj-back') {
      p.status = 'planning';
      p.result = null;
    } else if (act === 'proj-approve') {
      const c = calc(f, p);
      if (c.proc.kind === 'four' && p.gm.resultType === 'cards') {
        const h = cardsFor(state.hidden, p);
        if (!h.sound.trim() || !h.refined.trim() || !h.exceptional.trim()) return msg('afApproveMsg', 'Write all three cards, or choose one agreed result.');
      } else {
        if (c.proc.kind !== 'four') p.gm.resultType = 'one';
        if (!p.gm.oneResult.trim()) return msg('afApproveMsg', 'Write the agreed result first.');
      }
      p.status = 'approved';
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
    } else if (act === 'reveal') {
      const h = cardsFor(state.hidden, p);
      const want = p.result.band === 'choose' ? ['sound', 'refined', 'exceptional'] : [p.result.band];
      for (const k of want) p.revealed[k] = { text: h[k], limits: h.limits };
    } else if (act === 'flip') {
      p.flipped[b.dataset.band] = true;
    } else if (act === 'choose') {
      p.chosen = b.value;
    } else if (act === 'proj-finish') {
      finishProject();
    } else if (act === 'open-item') {
      state.openItem = b.dataset.id;
      draw();
      host.querySelector('#afOpen')?.scrollIntoView({ block: 'start' });
      host.querySelector('#afOpen h3')?.setAttribute('tabindex', '-1');
      host.querySelector('#afOpen h3')?.focus({ preventScroll: true });
      return;
    } else if (act === 'up' || act === 'down') {
      moveItem(b.dataset.id, act === 'up' ? -1 : 1);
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
      const key = q('afNIType').value;
      const it = R.ITEMS.find((i) => i.key === key);
      const extra = { ring: 'Ring', amulet: 'Amulet', cloak: 'Cloak', other: 'Trinket' };
      f.items.push({
        id: uid(),
        name,
        label: it ? it.label : extra[key],
        show: it ? it.show : 'accessory',
        shape: it ? it.shape : key === 'other' ? 'trinket' : key,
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
  async function showLinkCode() {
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
