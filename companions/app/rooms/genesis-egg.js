// Genesis Egg room: the first real room.
// Raise an egg through its four infusions, hatch it, then track the creature, its training
// and the secrets your GM reveals. Rules come from rules in ./genesis-egg.rules.js (2024 book).
// Signed out it saves in this browser. Signed in it saves to the account (js/cloud.js): the GM's
// hidden notes and unrevealed secrets are kept apart by the database, never sent to players.

import * as R from './genesis-egg.rules.js';
import { pic, eggArt, PLAIN_EGG, bgArt, GE_SCENES } from '../js/art.js';
import * as cloud from '../js/cloud.js';
import * as device from '../js/device-saves.js';
import { savedPicture, shrinkPicture } from '../js/picture.js';

export const styles = new URL('./genesis-egg.css', import.meta.url).href;

const KEY = 'ys-genesis-v1';
const ROLE_KEY = 'ys-role';
const SCENE_KEY = 'ys-ge-scene'; // which background setting this device shows

const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);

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

const blankState = () => ({ tab: 'egg', egg: null, archive: [], secrets: [] });

function newEgg(f) {
  return {
    id: uid(),
    name: f.name || '',
    character: f.character || '',
    level: clampLevel(f.level),
    campaign: f.campaign || '',
    exhaustion: 0,
    infusions: [],
    answers: { aspect: '', aspectOther: '', care: { methods: [], detail: '', frequency: '' }, vision: { movement: [] }, name: '' },
    hatched: false,
    creature: null,
  };
}
const clampLevel = (n) => Math.min(20, Math.max(1, parseInt(n, 10) || 1));

function newCreature(egg) {
  const health = R.countHealth(egg.infusions);
  return {
    name: egg.answers.name || egg.name || 'Unnamed',
    stage: 'Hatchling',
    health,
    hitDie: R.hitDieFor(health),
    scores: null, // set by the GM when finalising the Hatchling
    finalised: false,
    saveProf: '',
    attackAbility: 'STR',
    conByLevel: [],
    hpOverride: '',
    careScore: null,
    asiUsed: 0,
    evoJuvenile: false,
    evoAdult: false,
    details: { sizeType: '', ac: '', speed: '', skills: '', senses: '', languages: '', resistances: '', actions: '', bonusActions: '', reactionText: '', traits: '', spells: '', flavour: '' },
    reaction: { name: '', uses: 0, used: 0 },
    castingsUsed: { l1: 0, l2: 0, l3: 0, l3or4: 0, signature: 0 },
    gmHidden: { plans: '', future: '' },
    art: '', // the player's own picture (js/picture.js)
    commands: [],
    trainedThisRest: false,
  };
}

// ---------- Small HTML helpers ----------
const field = (id, label, value, { type = 'text', bind, min, max, ph = '', rr = false, disabled = false, hint = '' } = {}) => `
  <div class="ge-field">
    <label for="${id}">${label}</label>
    <input id="${id}" type="${type}" value="${esc(value)}" ${bind ? `data-bind="${bind}"` : ''} ${rr ? 'data-rr' : ''}
      ${min != null ? `min="${min}"` : ''} ${max != null ? `max="${max}"` : ''} placeholder="${esc(ph)}" ${disabled ? 'disabled' : ''}>
    ${hint ? `<small>${hint}</small>` : ''}
  </div>`;
const area = (id, label, value, { bind, ph = '', disabled = false } = {}) => `
  <div class="ge-field">
    <label for="${id}">${label}</label>
    <textarea id="${id}" ${bind ? `data-bind="${bind}"` : ''} placeholder="${esc(ph)}" ${disabled ? 'disabled' : ''}>${esc(value)}</textarea>
  </div>`;
const readout = (label, value) => `<div class="ge-read"><span>${label}</span><b>${value ? esc(value) : '<i>Not set yet</i>'}</b></div>`;
const gmTag = '<span class="ge-gm-tag">GM</span>';

// Every Genesis Egg starts as the same plain, off-white grey egg. Each infusion brings its Aspect's shell further
// through, until the fourth shows it in full. An Aspect with no picture ("Other") keeps the plain shell and glows.
function eggPic(egg) {
  const n = egg?.infusions.length || 0;
  if (!n) return `<div class="ge-egg ge-egg-plain" role="img" aria-label="${egg ? 'Your egg, plain grey, 0 of 4 infusions' : 'A plain grey Genesis Egg'}">${pic(PLAIN_EGG, '')}</div>`;
  const aspect = egg.answers.aspect === 'Other' ? '' : egg.answers.aspect;
  const shell = eggArt(aspect);
  const show = Math.min(n, 4);
  const label = `Your egg${aspect ? `, glowing ${esc(aspect)}` : ''}, ${egg.hatched ? 'hatched' : `${n} of 4 infusions`}`;
  return `<div class="ge-egg ge-egg-infused${egg.hatched ? ' hatched' : ''}" style="--glow:${R.aspectColour(aspect)};--n:${show}" role="img" aria-label="${label}">
    ${shell && show === 4 ? '' : pic(PLAIN_EGG, '')}${shell ? pic(shell, '', 'ge-shell') : ''}</div>`;
}

// The creature's picture. Tapping it (or the empty frame) opens the device's photo picker.
function creatureArt(c, where) {
  const art = savedPicture(c.art);
  const does = art ? `Change ${esc(c.name)}’s picture` : `Add your own picture of ${esc(c.name)}`;
  return `
  <label class="ge-pick${art ? ' has-art' : ''}">
    <input type="file" accept="image/*" id="geArt-${where}" data-art aria-label="${does}">
    ${art ? `<img src="${art}" alt="${esc(c.name)}">` : `<span class="art-ph" aria-hidden="true"><span>ADD YOUR PICTURE</span><small>Tap to choose one</small></span>`}
  </label>`;
}

// The painted stage at the top of the Egg, Creature and Training tabs: the chosen setting's
// background with the egg (or creature) placed where the artwork's stand or open ground is.
function stageHTML(s, tab, ctx) {
  const sc = GE_SCENES.find((x) => x.id === s.scene) || GE_SCENES[0];
  const egg = s.egg;
  const view = tab === 'egg' && !egg?.hatched ? 'egg' : tab === 'training' ? 'training' : 'creature';
  const y = sc[view];
  let who = '';
  if (view === 'egg') who = `<div class="ge-spot" style="--y:${y - 200}"></div><div class="ge-on-stand" style="--y:${y}">${eggPic(egg)}</div>`;
  else if (egg?.hatched) {
    const c = egg.creature;
    const size = view === 'training' ? 300 : 380;
    who = `<div class="ge-spot" style="--y:${y - size / 2}"></div><div class="ge-on-ground" style="--y:${y};--s:${size}">${creatureArt(c, 'stage')}</div>`;
  }
  const picker = GE_SCENES.map((x) => `<button type="button" data-act="scene" data-scene="${x.id}" aria-pressed="${x.id === sc.id}">${x.label}</button>`).join('');
  return `
  <div class="ge-stage${sc.dusk ? ' dusk' : ''}" data-view="${view}">
    <img class="ge-bg" src="${bgArt(`ge-${view}-${sc.id}`)}" alt="" decoding="async">
    ${who}
  </div>
  <div class="ge-scenes" role="group" aria-label="Background setting">${picker}</div>`;
}

function exhaustionBox(egg) {
  const lvl = egg.exhaustion;
  const segs = Array.from({ length: R.EXHAUSTION_MAX }, (_, i) => `<span class="${i < lvl ? (i === 5 ? 'dead' : 'on') : ''}"></span>`).join('');
  return `
  <div class="ge-exh">
    <h3>${esc(egg.character || 'Your character')}'s exhaustion: ${lvl}</h3>
    <div class="ge-meter" aria-hidden="true">${segs}</div>
    <p class="${lvl >= 4 ? 'ge-warn' : 'ge-soft'}">${R.exhaustionEffect(lvl)}</p>
    <div class="ge-row">
      <button class="btn ghost" data-act="exh-up" type="button">+1 level</button>
      <button class="btn" data-act="long-rest" type="button">Long rest (removes 1)</button>
    </div>
  </div>`;
}

// ---------- Egg tab ----------
function eggTab(s, ctx) {
  const egg = s.egg;
  if (!egg) {
    return `
    <section class="room-section">
      <h2>Start a new egg</h2>
      <p>Your egg takes four infusions. Each one costs a Hit Die or a spell slot, and gives your character one level of exhaustion.</p>
      <form id="geStart" class="ge-grid">
        ${field('geStName', 'Egg name (optional)', '', { ph: 'You can name it later' })}
        ${field('geStChar', 'Bonded character', '', { ph: 'Your character’s name' })}
        ${field('geStLevel', 'Character level', 1, { type: 'number', min: 1, max: 20 })}
        ${field('geStCamp', 'Campaign (optional)', '')}
        <div class="ge-span"><button class="btn" type="submit">Start the egg</button></div>
      </form>
      <p class="ge-soft">One stable bond per character. Raising a second egg at the same time brings hidden story consequences from your GM.</p>
    </section>
    ${exampleSection(ctx)}`;
  }

  const done = egg.infusions.length;
  const steps = R.INFUSION_STEPS.map((st, i) => {
    if (i < done) return doneStep(egg, st, i, s);
    if (i === done && !egg.hatched) return currentStep(egg, st);
    return `<li class="ge-step locked"><span class="ge-num">${st.n}</span><div><h3>${st.title}</h3><p class="ge-soft">${st.ask}</p></div></li>`;
  }).join('');

  const health = R.countHealth(egg.infusions);
  const hatchPanel =
    done === 4 && !egg.hatched
      ? `<section class="room-section ge-hatch">
          <h2 id="geHatchH" tabindex="-1">Ready to hatch</h2>
          <p><b>${R.mixLabel(health)}</b> gives a <b>d${R.hitDieFor(health)}</b> Hit Die, fixed for life.</p>
          <p>Most it can ever know: ${R.magicText(R.magicAllowance(health, 'Adult'))}.</p>
          <p class="ge-soft">Your GM then finalises its Hatchling form, Care Score and abilities.</p>
          ${s.role === 'gm' ? `<button class="btn" data-act="hatch" type="button">${gmTag} Hatch the egg</button>` : passToGm(s)}
        </section>`
      : '';

  const hatchedNote = egg.hatched
    ? `<section class="room-section"><h2>${esc(egg.creature.name)} has hatched</h2><p>The egg’s story is kept below. See the <button class="linkish" data-act="tab" data-tab="creature" type="button">Creature page</button>.</p></section>`
    : '';

  return `
    ${hatchedNote}
    <section class="room-section">
      <h2>${esc(egg.name || 'Your egg')}</h2>
      <div class="ge-grid">
        ${field('geEggName', 'Egg name', egg.name, { bind: 'egg.name' })}
        ${field('geEggChar', 'Bonded character', egg.character, { bind: 'egg.character', rr: true })}
        ${field('geEggLevel', 'Character level', egg.level, { type: 'number', min: 1, max: 20, bind: 'egg.level', rr: true, disabled: egg.hatched, hint: egg.hatched ? 'Change level on the Creature page.' : '' })}
        ${field('geEggCamp', 'Campaign', egg.campaign, { bind: 'egg.campaign' })}
      </div>
      ${exhaustionBox(egg)}
    </section>
    ${hatchPanel}
    <section class="room-section">
      <h2>The four infusions</h2>
      <ol class="ge-steps">${steps}</ol>
      <p class="ge-soft">Rushing is risky. Each long rest clears one level of exhaustion, so plan on four days or more.</p>
    </section>
    ${s.lock ? '' : `<section class="room-section">
      <h2>Put this egg aside</h2>
      <p class="ge-soft">Starts a fresh egg. This one is kept in your records, never deleted.</p>
      ${
        s.confirmAside
          ? `<p class="ge-warn">Sure? You normally keep only one stable bond.</p>
             <div class="ge-row"><button class="btn" data-act="aside-yes" type="button">Yes, start a new egg</button><button class="btn ghost" data-act="aside-no" type="button">Cancel</button></div>`
          : `<button class="btn ghost" data-act="aside" type="button">Start a different egg</button>`
      }
      ${s.archive.length ? `<p class="ge-soft">${s.archive.length} earlier egg${s.archive.length > 1 ? 's' : ''} kept.</p>` : ''}
    </section>`}`;
}

// Only the GM hatches an egg. The player passes it over with a code the GM scans.
function passToGm(s) {
  if (s.lock === 'player') return `<p class="ge-banner">Your GM has this egg now. They’ll hatch it, and your creature will appear here.</p>`;
  if (s.canCode) {
    return `<p><b>Pass this to your GM to hatch it.</b> Show them the code and they scan it with their own device.</p>
      <button class="btn" data-act="hatch-code" type="button">Show the code for my GM</button>
      <div id="geHatchBox"></div>`;
  }
  return `<p><b>Pass this to your GM to hatch it.</b></p>${
    s.canSignIn ? '<p>Sign in to get a code your GM can scan.</p><p><a class="btn" href="#/account">Sign in</a></p>' : ''
  }`;
}

function answerSummary(egg, i) {
  const a = egg.answers;
  if (i === 0) return `Aspect: <b>${esc(a.aspect === 'Other' ? a.aspectOther || 'Other' : a.aspect)}</b>${a.aspectHow ? `<br>How: ${esc(a.aspectHow)}` : ''}`;
  if (i === 1) return `Care: ${esc([...a.care.methods, a.care.detail].filter(Boolean).join(', ') || '—')}${a.care.frequency ? ` (${esc(a.care.frequency)})` : ''}`;
  if (i === 2) return `Imagined: ${esc(a.vision.shape || '—')}${a.vision.role ? ` · hoped role: ${esc(a.vision.role)}` : ''}`;
  return `Named: <b>${esc(a.name || '—')}</b>`;
}

function doneStep(egg, st, i, s) {
  const inf = egg.infusions[i];
  const src = R.INFUSION_SOURCES[inf.source];
  const isLast = i === egg.infusions.length - 1 && !egg.hatched;
  return `
  <li class="ge-step done">
    <span class="ge-num" aria-label="Done">✓</span>
    <div>
      <h3>${st.title}</h3>
      <p><span class="ge-pill ${src.kind}">${src.kind === 'health' ? 'Health' : 'Magic'}</span> ${esc(src.label)}${
        inf.paidBy ? ` · paid by ${esc(inf.paidBy)}` : ''
      } · +1 exhaustion</p>
      <p>${answerSummary(egg, i)}</p>
      ${inf.note ? `<p class="ge-soft">${esc(inf.note)}</p>` : ''}
      ${isLast && s.role === 'gm' ? `<button class="btn ghost small" data-act="undo-inf" type="button">${gmTag} Undo this infusion</button>` : ''}
    </div>
  </li>`;
}

function currentStep(egg, st) {
  const a = egg.answers;
  let prompt = '';
  if (st.n === 1) {
    const groups = Object.entries(R.ASPECT_FAMILIES)
      .map(([fam, list]) => `<optgroup label="${fam}">${list.map((x) => `<option ${a.aspect === x ? 'selected' : ''}>${x}</option>`).join('')}</optgroup>`)
      .join('');
    prompt = `
      <div class="ge-field"><label for="geAspect">Aspect</label>
        <select id="geAspect" data-bind="egg.answers.aspect" data-rr>
          <option value="">Choose an Aspect…</option>${groups}
          <option value="Other" ${a.aspect === 'Other' ? 'selected' : ''}>Suggest your own…</option>
        </select>
        <small>An Aspect sets the theme only. It gives no free spells, immunities or attacks.</small>
      </div>
      ${a.aspect === 'Other' ? field('geAspectOther', 'Your Aspect idea (your GM agrees it)', a.aspectOther, { bind: 'egg.answers.aspectOther', ph: 'e.g. Music, Void, Emotion' }) : ''}
      ${area('geAspectHow', 'How did I do this?', a.aspectHow || '', { bind: 'egg.answers.aspectHow', ph: 'How your character gave the egg this Aspect. Your GM will read this.' })}`;
  } else if (st.n === 2) {
    prompt = `
      <fieldset class="ge-checks"><legend>Care method</legend>
        ${R.CARE_METHODS.map(
          (m, k) => `<label><input type="checkbox" data-list="egg.answers.care.methods" value="${m}" ${a.care.methods.includes(m) ? 'checked' : ''} id="geCare${k}"> ${m}</label>`
        ).join('')}
      </fieldset>
      ${area('geCareDetail', 'In your own words', a.care.detail, { bind: 'egg.answers.care.detail', ph: 'How you nurture and handle the egg' })}
      ${field('geCareFreq', 'How often', a.care.frequency, { bind: 'egg.answers.care.frequency', ph: 'e.g. Daily, during downtime' })}`;
  } else if (st.n === 3) {
    const v = a.vision;
    prompt = `
      <p class="ge-soft">A dream, not a contract. Your GM uses this to shape how it grows.</p>
      ${field('geVisWork', 'Working name', v.working, { bind: 'egg.answers.vision.working' })}
      ${area('geVisShape', 'What it looks like', v.shape, { bind: 'egg.answers.vision.shape', ph: 'Colour, size, posture, scales, wings, claws…' })}
      <fieldset class="ge-checks"><legend>Movement</legend>
        ${R.MOVEMENT_TYPES.map(
          (m, k) => `<label><input type="checkbox" data-list="egg.answers.vision.movement" value="${m}" ${(v.movement || []).includes(m) ? 'checked' : ''} id="geMove${k}"> ${m}</label>`
        ).join('')}
      </fieldset>
      ${field('geVisTemp', 'Temperament', v.temperament, { bind: 'egg.answers.vision.temperament', ph: 'Kind? Fierce? Stoic? Trickster?' })}
      <div class="ge-field"><label for="geVisRole">Primary role you hope for</label>
        <select id="geVisRole" data-bind="egg.answers.vision.role"><option value="">Choose one…</option>${R.ROLES.map((r) => `<option ${v.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select>
      </div>
      ${area('geVisFeat', 'Special features hoped for (2–3)', v.features, { bind: 'egg.answers.vision.features', ph: 'e.g. breath weapon, healing aura' })}
      ${area('geVisDream', 'Ultimate vision (its Ascended dream)', v.dream, { bind: 'egg.answers.vision.dream' })}
      <p class="ge-soft">Hoped-for wings don’t give a Hatchling flight.</p>`;
  } else {
    prompt = field('geName', 'Name your creature', a.name, { bind: 'egg.answers.name', ph: 'Its name' });
  }

  const deadly = egg.exhaustion >= R.EXHAUSTION_MAX - 1;
  return `
  <li class="ge-step current">
    <span class="ge-num">${st.n}</span>
    <form class="ge-inf" id="geInfForm">
      <h3 tabindex="-1">${st.title}</h3>
      <p class="ge-ask">${st.ask}</p>
      ${prompt}
      <fieldset class="ge-checks"><legend>What pays for this infusion?</legend>
        ${Object.entries(R.INFUSION_SOURCES)
          .filter(([, v]) => !v.retired)
          .map(([k, v], j) => `<label><input type="radio" name="geSrc" value="${k}" ${j === 0 ? 'checked' : ''}> ${v.label} <span class="ge-pill ${v.kind}">${v.kind === 'health' ? 'Health' : 'Magic'}</span></label>`)
          .join('')}
      </fieldset>
      ${field('gePaidBy', 'Paid by another character? (optional)', '', { ph: 'Leave blank if you paid' })}
      <small class="ge-soft">Someone else can pay, but ${esc(egg.character || 'your character')} still takes the exhaustion. Helpers have no influence on the egg.</small>
      ${area('geInfNote', 'Notes (delivery, surroundings, how the egg responds)', '', {})}
      ${deadly ? `<p class="ge-warn">This infusion takes ${esc(egg.character || 'your character')} to exhaustion level 6, which kills them.</p><label class="toggle"><input type="checkbox" id="geDeadly" required> I understand</label>` : ''}
      <p class="ge-soft">Only spend a Hit Die or slot you actually have available.</p>
      <button class="btn" type="submit" id="geInfuse">Make infusion ${st.n}</button>
    </form>
  </li>`;
}

// ---------- Creature tab ----------
function ensureHP(c, level) {
  // Until the GM finalises the Hatchling, every level uses its current CON.
  // After that, each new level locks in the CON modifier it was gained with.
  if (!c.scores) return;
  const con = R.mod(c.scores.CON);
  if (!c.finalised) c.conByLevel = [];
  while (c.conByLevel.length < level) c.conByLevel.push(con);
  if (c.conByLevel.length > level) c.conByLevel.length = level;
}

// Creatures saved before 3 Dec 2026 lack the newer fields.
function upgrade(c) {
  if (!c) return c;
  c.attack = { name: '', kind: 'Melee', reach: '5 ft', dice: '', type: '', ...(c.attack || {}) };
  if (!Array.isArray(c.skills)) c.skills = [];
  if (c.size == null) c.size = '';
  if (c.ctype == null) c.ctype = '';
  c.details = { sizeType: '', ac: '', speed: '', skills: '', senses: '', languages: '', resistances: '', actions: '', bonusActions: '', reactionText: '', traits: '', spells: '', flavour: '', ...(c.details || {}) };
  const atkName = String(c.attack.name || '').trim().toLowerCase();
  for (const cmd of c.commands || []) {
    if (cmd.uses == null) cmd.uses = '';
    // A command with the same name as its natural attack (e.g. "Bite") is that attack, unless the GM said otherwise.
    if (cmd.uses === '' && atkName && String(cmd.name).trim().toLowerCase() === atkName) cmd.uses = 'attack';
  }
  return c;
}

// Every number the rules let the app work out, in one place, so the sheet and the stat block agree.
function derive(egg) {
  const c = upgrade(egg.creature);
  const lvl = egg.level;
  const pb = R.profBonus(lvl);
  ensureHP(c, lvl);
  const hpCalc = c.scores ? R.hitPoints(c.hitDie, c.conByLevel) : null;
  const hp = c.hpOverride !== '' && c.hpOverride != null ? c.hpOverride : hpCalc;
  const m = (a) => (c.scores ? R.mod(c.scores[a]) : null);
  const mental = c.scores ? ['INT', 'WIS', 'CHA'].reduce((best, a) => (c.scores[a] > c.scores[best] ? a : best), 'INT') : null;
  const allowance = R.magicAllowance(c.health, c.stage);
  const aspect = egg.answers.aspect === 'Other' ? egg.answers.aspectOther || 'Other' : egg.answers.aspect;
  const atk = c.attack;
  const atkMod = m(c.attackAbility);
  const attack = atk.name && c.scores
    ? { name: atk.name, kind: atk.kind || 'Melee', reach: atk.reach || '5 ft', bonus: R.attackBonus(pb, atkMod), damage: R.damageText(atk.dice, atkMod), type: atk.type }
    : null;
  const skills = c.scores ? c.skills.filter((k) => R.SKILLS[k]).map((k) => ({ name: k, bonus: R.skillBonus(m(R.SKILLS[k]), pb) })) : [];
  const passive = c.scores ? R.passivePerception(m('WIS'), pb, c.skills.includes('Perception')) : null;
  const sizeType = [c.size, c.ctype ? c.ctype.toLowerCase() : ''].filter(Boolean).join(' ');
  return { c, lvl, pb, hp, hpCalc, m, mental, allowance, aspect, attack, skills, passive, sizeType };
}

function attackLine(a) {
  return `${a.kind} Attack Roll: ${R.signed(a.bonus)}, ${a.kind === 'Ranged' ? 'range' : 'reach'} ${a.reach}. Hit: ${a.damage ? `${a.damage}${a.type ? ` ${a.type}` : ''} damage` : 'damage not set yet'}.`;
}

// What the GM still has to decide, so finalising is a short list of choices, not a blank form.
function stillToDecide(egg, x) {
  const c = x.c;
  const todo = [];
  if (!c.scores) todo.push('Ability scores (one tap fills in the book’s 13, 12, 12, 10, 10, 8)');
  if (!c.saveProf) todo.push('Its one proficient saving throw');
  if (!c.skills.length) todo.push('One or two skills');
  if (!c.size || !c.ctype) todo.push('Size and creature type');
  if (!c.details.ac) todo.push('Armour Class');
  if (!c.details.speed) todo.push('Speed');
  if (!c.attack.name || !c.attack.dice) todo.push('Its primary natural attack (name, damage dice and type)');
  if (!c.careScore) todo.push('Care Score');
  if (x.allowance.cantrips && !c.details.spells) todo.push(`Its cantrip${x.allowance.cantrips > 1 ? 's' : ''} (chosen with the player)`);
  return todo;
}

const selectField = (id, label, value, options, { bind, rr = true, blank = 'Choose…', hint = '' } = {}) => `
  <div class="ge-field"><label for="${id}">${label}</label>
    <select id="${id}" ${bind ? `data-bind="${bind}"` : ''} ${rr ? 'data-rr' : ''}>
      ${blank != null ? `<option value="">${esc(blank)}</option>` : ''}
      ${options.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(value) === String(v) ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}
    </select>${hint ? `<small>${hint}</small>` : ''}</div>`;

function creatureTab(s, ctx) {
  const egg = s.egg;
  if (!egg?.hatched) {
    return `<section class="room-section"><h2>No creature yet</h2><p>${s.role === 'gm' ? 'Hatch the egg first.' : 'Your GM hatches your egg.'} Its creature page appears here.</p></section>${exampleSection(ctx)}`;
  }
  const gm = s.role === 'gm';
  const x = derive(egg);
  const { c, lvl, pb, hp, hpCalc, m, mental, allowance, aspect } = x;
  const asi = R.asiStatus(lvl, c.stage);
  const band = c.careScore ? R.careBand(c.careScore) : null;
  const d = c.details;
  const todo = gm ? stillToDecide(egg, x) : [];

  const scoresRow = R.ABILITIES.map((a) => {
    const sc = c.scores?.[a];
    const save = c.scores ? m(a) + (c.saveProf === a ? pb : 0) : null;
    return `<div class="ge-ab">
      <b>${a}</b>
      <input aria-label="${a} score" type="number" min="1" max="${R.SCORE_CAP}" value="${sc ?? ''}" data-score="${a}" placeholder="–">
      <small>${c.scores ? R.signed(m(a)) : ''}</small>
      <small class="ge-save">${save != null ? `Save ${R.signed(save)}` : ''}</small>
    </div>`;
  }).join('');

  const tickRow = (key, max, label) =>
    max
      ? `<div class="ge-ticks"><span>${label}</span>${Array.from({ length: max }, (_, i) => `<button type="button" class="ge-tick ${i < c.castingsUsed[key] ? 'used' : ''}" data-act="cast" data-key="${key}" data-i="${i}" aria-label="${label} casting ${i + 1}${i < c.castingsUsed[key] ? ', used' : ''}"></button>`).join('')}</div>`
      : '';

  const detail = (key, label, opts = {}) =>
    opts.long ? area(`geD_${key}`, label, d[key], { bind: `egg.creature.details.${key}`, ph: opts.ph || '' }) : field(`geD_${key}`, label, d[key], { bind: `egg.creature.details.${key}`, ph: opts.ph || '', hint: opts.hint || '' });

  const moves = (egg.answers.vision?.movement || []).join(', ');
  const skillBoxes = Object.entries(R.SKILLS)
    .map(([k, ab], i) => {
      const on = c.skills.includes(k);
      const full = !on && c.skills.length >= R.MAX_SKILLS;
      return `<label class="ge-skill"><input type="checkbox" data-list="egg.creature.skills" value="${esc(k)}" id="geSk${i}" ${on ? 'checked' : ''} ${full ? 'disabled' : ''} data-rr> ${esc(k)} <small>${ab}${c.scores ? ` ${R.signed(R.skillBonus(m(ab), pb))}` : ''}</small></label>`;
    })
    .join('');

  // ----- Everyone: the creature at a glance, with the stat block near the top -----
  const head = `
  <section class="room-section ge-sheet">
    <div class="ge-sheet-head">
      <div class="ge-art">${creatureArt(c, 'sheet')}</div>
      <div>
        <p class="card-kind">${esc(c.stage)} · ${esc(aspect)} Aspect</p>
        ${gm ? field('geCName', 'Name', c.name, { bind: 'egg.creature.name', rr: true }) : `<h2>${esc(c.name)}</h2>`}
        <p class="ge-soft">${x.sizeType ? esc(x.sizeType) + ' · ' : ''}Bonded to ${esc(egg.character || 'your character')} · ${R.mixLabel(c.health)}</p>
        ${savedPicture(c.art) ? '<p class="ge-pick-links"><label class="linkish" for="geArt-sheet">Change picture</label><button class="linkish" type="button" data-act="art-off">Remove picture</button></p>' : ''}
      </div>
    </div>
    <p class="ge-warn" id="geArtMsg" role="alert" hidden></p>
    ${
      !c.finalised
        ? `<p class="ge-banner">Waiting for your GM to finalise its Hatchling form: ability scores, Care Score and abilities.${gm ? ' The app has worked out everything the rules fix. You only make the choices below.' : ''}</p>`
        : ''
    }
    ${
      gm && todo.length
        ? `<div class="ge-todo"><b>${gmTag} Still for you to choose</b><ul>${todo.map((t) => `<li>${esc(t)}</li>`).join('')}</ul><button class="linkish" type="button" data-act="go-setup">Go to the choices</button></div>`
        : ''
    }
    ${!c.finalised && gm ? `<button class="btn" type="button" data-act="finalise" ${c.scores ? '' : 'disabled'}>${gmTag} Finalise Hatchling</button>` : ''}
    <div class="ge-big">
      <div><small>Level</small><strong>${lvl}</strong></div>
      <div><small>Hit points</small><strong>${hp ?? '–'}</strong></div>
      <div><small>Armour Class</small><strong>${d.ac || '–'}</strong></div>
      <div><small>Speed</small><strong class="ge-long">${d.speed ? esc(d.speed) : "–"}</strong></div>
      <div><small>Proficiency</small><strong>${R.signed(pb)}</strong></div>
      <div><small>Initiative</small><strong>${c.scores ? R.signed(m('DEX')) : '–'}</strong></div>
    </div>
  </section>

  <section class="room-section">
    <h2>Stat block</h2>
    <p class="ge-soft">${gm ? 'The GM copy includes your hidden notes.' : 'Your copy. Your GM’s hidden notes are never included.'}</p>
    <div class="ge-sb-wrap">${statBlockHTML(egg, gm)}</div>
    <div class="ge-row">
      <button class="btn" data-act="pdf" type="button">Download stat block PDF${gm ? ' (GM copy)' : ''}</button>
      <span class="ge-soft" id="gePdfMsg" aria-live="polite"></span>
    </div>
  </section>

  <section class="room-section">
    <h2>Commands</h2>
    ${commandsKnownHTML(c, x.attack)}
    <button class="linkish" data-act="tab" data-tab="training" type="button">Go to training</button>
  </section>`;

  // ----- During play: castings, reaction uses, long rest -----
  const play = `
  <section class="room-section">
    <h2>Today</h2>
    ${
      allowance.l1 || allowance.l2 || allowance.l3 || allowance.l3or4 || allowance.signature
        ? `<h3>Castings used</h3>${tickRow('l1', allowance.l1, 'L1')}${tickRow('l2', allowance.l2, 'L2')}${tickRow('l3', allowance.l3, 'L3')}${tickRow('l3or4', allowance.l3or4, 'L3 or L4')}${tickRow('signature', allowance.signature, 'Signature')}`
        : ''
    }
    ${
      c.reaction.name && c.reaction.uses
        ? `<div class="ge-ticks"><span>${esc(c.reaction.name)}</span>${Array.from({ length: c.reaction.uses }, (_, i) => `<button type="button" class="ge-tick ${i < c.reaction.used ? 'used' : ''}" data-act="rx" data-i="${i}" aria-label="${esc(c.reaction.name)} use ${i + 1}${i < c.reaction.used ? ', used' : ''}"></button>`).join('')}</div>`
        : '<p class="ge-soft">No custom reaction yet.</p>'
    }
    <div class="ge-row">
      <button class="btn" data-act="long-rest" type="button">Long rest</button>
      <button class="btn ghost" type="button" data-act="level-up" ${lvl >= 20 ? 'disabled' : ''}>${esc(egg.character || 'My character')} levelled up</button>
      ${gm ? `<button class="btn ghost" type="button" data-act="level-down" ${lvl <= 1 ? 'disabled' : ''}>${gmTag} Level down</button>` : ''}
    </div>
    <p class="ge-soft">${longRestDoes(egg)} Its level and proficiency always match ${esc(egg.character || 'your character')}.</p>
  </section>

  <section class="room-section">
    <h2>Bond</h2>
    ${
      band
        ? `<div class="ge-care"><strong>${c.careScore}</strong><div><b>${band.bond}</b><p>${band.does}</p></div></div>`
        : '<p>Care Score not set yet. Your GM sets it at hatching (1 to 10).</p>'
    }
    ${
      gm
        ? `<div class="ge-row">${[-2, -1, 1, 2].map((n) => `<button class="btn ghost small" type="button" data-act="care" data-n="${n}">${n > 0 ? '+' : '−'}${Math.abs(n)}</button>`).join('')}
            ${field('geCare', `${gmTag} Care Score`, c.careScore ?? '', { type: 'number', min: 1, max: 10, bind: 'egg.creature.careScore', rr: true })}</div>
           <p class="ge-soft">±1 for a significant act of care or neglect, ±2 for a defining moment.</p>`
        : ''
    }
  </section>

  <section class="room-section">
    <h2>Growth and magic</h2>
    ${
      gm
        ? `<div class="ge-field"><label for="geStage">${gmTag} Growth stage</label><select id="geStage" data-bind="egg.creature.stage" data-rr>${R.STAGES.map((st) => `<option ${c.stage === st ? 'selected' : ''}>${st}</option>`).join('')}</select><small>You decide when it evolves. It never happens automatically at a level. Ascended needs an exceptional story event.</small></div>`
        : readout('Growth stage', c.stage) + '<p class="ge-soft">Your GM decides when it evolves, through the story.</p>'
    }
    <div class="ge-reads">
      ${readout('Ability increases earned', `${asi.eligible} (at levels 4, 8, 12, 16, 19)`)}
      ${readout(`Can use as a ${c.stage}`, `${asi.usable} of ${asi.cap}`)}
      ${readout('Banked until it grows', String(asi.banked))}
      ${gm ? field('geAsiUsed', `${gmTag} Increases applied`, c.asiUsed, { type: 'number', min: 0, max: asi.usable, bind: 'egg.creature.asiUsed', rr: true }) : readout('Increases applied', String(c.asiUsed))}
    </div>
    <p class="ge-soft">Each increase: +2 to one score, +1 to two, or one modest trait the GM approves. Also +1 to one score on becoming Juvenile, and +1 on becoming Adult.</p>
    ${
      gm && c.stage !== 'Hatchling'
        ? `<label class="toggle"><input type="checkbox" data-bind="egg.creature.evoJuvenile" ${c.evoJuvenile ? 'checked' : ''}> Juvenile +1 applied</label>
           ${c.stage !== 'Juvenile' ? `<label class="toggle"><input type="checkbox" data-bind="egg.creature.evoAdult" ${c.evoAdult ? 'checked' : ''}> Adult +1 applied</label>` : ''}`
        : ''
    }
    ${readout(`Most magic it can know now (${c.stage})`, R.magicText(allowance))}
    <p class="ge-soft">L1 to L4 mean castings per long rest, not spell levels it knows. Cantrips can be repeated but still use its action. Every levelled spell needs a fresh command. It casts with its highest mental score${mental ? ` (${mental})` : ''}.</p>
    ${readout('In fights', R.encounterWeight(c.stage))}
  </section>`;

  if (!gm) return head + play + laterSection();

  // ----- GM: choices, with everything the rules fix already worked out -----
  const atk = c.attack;
  const atkMod = m(c.attackAbility);
  const setup = `
  <section class="room-section" id="geSetup">
    <h2 id="geSetupH" tabindex="-1">${gmTag} Your choices</h2>
    ${egg.answers.aspectHow ? `<div class="ge-read ge-how"><span>How the player gave it its Aspect</span><b>${esc(egg.answers.aspectHow)}</b></div>` : ''}
    <p class="ge-soft">Worked out for you from the rules: HP, proficiency, initiative, saves, skill bonuses, Passive Perception, attack bonus, damage modifier, spell DC and magic limits. You choose the rest. You can still edit everything.</p>

    <h3>Ability scores</h3>
    <div class="ge-abs">${scoresRow}</div>
    <p class="ge-soft">Hatchling start: ${R.STARTING_ARRAY.join(', ')} (nothing above ${R.STARTING_CEILING}). Cap ${R.SCORE_CAP}.</p>
    ${!c.scores ? `<button class="btn ghost small" type="button" data-act="fill-array">${gmTag} Fill in 13, 12, 12, 10, 10, 8 to rearrange</button>` : ''}
    <div class="ge-grid">
      <div class="ge-field"><label for="geSaveProf">Proficient saving throw</label><select id="geSaveProf" data-bind="egg.creature.saveProf" data-rr><option value="">None yet</option>${R.ABILITIES.map((a) => `<option ${c.saveProf === a ? 'selected' : ''}>${a}</option>`).join('')}</select><small>The book: one saving throw that fits its role.</small></div>
    </div>

    <h3>Skills (choose ${R.MAX_SKILLS === 2 ? 'one or two' : R.MAX_SKILLS})</h3>
    <div class="ge-skills">${skillBoxes}</div>
    <p class="ge-soft">Bonus = ability modifier + proficiency, worked out for you. Passive Perception includes Perception if you tick it.</p>

    <h3>Size and type</h3>
    <div class="ge-grid">
      ${selectField('geSize', 'Size', c.size, R.SIZES, { bind: 'egg.creature.size' })}
      ${selectField('geCType', 'Creature type', c.ctype, R.CREATURE_TYPES, { bind: 'egg.creature.ctype', hint: 'One mechanical type at hatching. Words like insectoid or storm describe its form.' })}
    </div>
    ${field('geD_sizeType', 'Form and alignment (optional)', d.sizeType, { bind: 'egg.creature.details.sizeType', ph: 'e.g. insectoid; acid, neutral good' })}

    <h3>Armour Class and speed</h3>
    <div class="ge-grid">
      ${field('geD_ac', 'Armour Class', d.ac, { bind: 'egg.creature.details.ac', rr: true, ph: R.AC_BANDS[c.stage] || '', hint: R.AC_BANDS[c.stage] ? `The book’s sample band for a ${c.stage}: ${R.AC_BANDS[c.stage]}. Upper end for a genuinely defensive creature.` : '' })}
      ${field('geD_speed', 'Speed', d.speed, { bind: 'egg.creature.details.speed', rr: true, ph: 'e.g. 30 ft., swim 20 ft.', hint: `${moves ? `The player imagined: ${esc(moves)}. ` : ''}The book sets no fixed speed.` })}
    </div>

    <h3>Primary natural attack</h3>
    <p class="ge-soft">New companions normally start with one natural attack. Commands use it; they do not add another.</p>
    <div class="ge-grid">
      ${field('geAtkName', 'Name', atk.name, { bind: 'egg.creature.attack.name', rr: true, ph: 'e.g. Bite, Claw' })}
      <div class="ge-field"><label for="geAtkAb">Uses</label><select id="geAtkAb" data-bind="egg.creature.attackAbility" data-rr>${R.ABILITIES.map((a) => `<option ${c.attackAbility === a ? 'selected' : ''}>${a}</option>`).join('')}</select></div>
      ${selectField('geAtkKind', 'Melee or ranged', atk.kind, ['Melee', 'Ranged'], { bind: 'egg.creature.attack.kind', blank: null })}
      ${field('geAtkReach', atk.kind === 'Ranged' ? 'Range' : 'Reach', atk.reach, { bind: 'egg.creature.attack.reach', rr: true, ph: atk.kind === 'Ranged' ? '30/120 ft' : '5 ft' })}
      ${selectField('geAtkDice', 'Damage dice', atk.dice, R.DAMAGE_DICE, { bind: 'egg.creature.attack.dice' })}
      ${selectField('geAtkType', 'Damage type', atk.type, R.DAMAGE_TYPES, { bind: 'egg.creature.attack.type' })}
    </div>
    <p class="ge-soft">${esc(R.ATTACK_EXAMPLES)}</p>
    ${x.attack ? `<p class="ge-ok"><b>${esc(x.attack.name)}.</b> ${esc(attackLine(x.attack))}</p>` : c.scores ? '' : '<p class="ge-soft">Attack bonus appears once ability scores are in.</p>'}

    <h3>Senses, languages and defences</h3>
    <div class="ge-grid">
      ${detail('senses', 'Extra senses (optional)', { ph: 'e.g. darkvision 60 ft.', hint: x.passive != null ? `Passive Perception ${x.passive} is added for you.` : '' })}
      ${detail('languages', 'Languages', { ph: 'Understands trained commands' })}
      ${detail('resistances', 'Resistances and immunities', { ph: 'Only what you approve. An Aspect is not a free grant.' })}
      ${detail('skills', 'Other skills (optional)', { ph: 'Only if you allow more than two' })}
    </div>

    <h3>Other abilities</h3>
    <p class="ge-soft">Start a line with its name and a full stop (e.g. “Stand Guard. Uses its action to…”) and the stat block shows the name in bold.</p>
    ${detail('actions', 'Other actions', { long: true, ph: 'e.g. Guard. Spends its action watching a place or a friend.' })}
    ${detail('spells', allowance.cantrips ? `Spells it has learned (most now: ${R.magicText(allowance)})` : 'Spells it has learned (none allowed by its infusions)', { long: true })}
    ${detail('bonusActions', 'Bonus actions', { long: true })}
    <div class="ge-grid">${field('geRxName', 'Custom reaction name', c.reaction.name, { bind: 'egg.creature.reaction.name', rr: true })}${field('geRxUses', 'Uses per long rest', c.reaction.uses, { type: 'number', min: 0, max: 3, bind: 'egg.creature.reaction.uses', rr: true, hint: `Suggested as a ${c.stage}: ${R.REACTIONS[c.stage]}.` })}</div>
    ${detail('reactionText', 'What its reaction does', { long: true })}
    ${detail('traits', 'Traits and temperament', { long: true })}
    ${detail('flavour', 'Flavour text (the player sees this)', { long: true })}
  </section>

  <section class="room-section ge-gm-only">
    <h2>${gmTag} Hidden from the player</h2>
    ${area('geGmPlans', 'Evolution plans and story milestones', c.gmHidden.plans, { bind: 'egg.creature.gmHidden.plans', ph: 'e.g. Ten real interceptions might prompt Juvenile' })}
    ${area('geGmFuture', 'Future and hereditary stats', c.gmHidden.future, { bind: 'egg.creature.gmHidden.future' })}
    <div class="ge-grid">
      ${field('geHitDie', 'Hit Die override', c.hitDie, { type: 'number', min: 4, max: 12, bind: 'egg.creature.hitDie', rr: true, hint: `Infusions give d${R.hitDieFor(c.health)}.` })}
      ${field('geHpOver', 'HP override (blank uses the rules)', c.hpOverride, { type: 'number', min: 1, bind: 'egg.creature.hpOverride', rr: true, hint: hpCalc != null ? `Rules give ${hpCalc}.` : '' })}
    </div>
    <div class="ge-field"><label for="geAspectEdit">Aspect</label><input id="geAspectEdit" value="${esc(aspect)}" data-bind="egg.answers.aspectOther" data-aspect-edit data-rr></div>
    <button class="btn ghost small" data-act="recalc-hp" type="button">Rework HP using current CON for every level</button>
  </section>`;

  return head + setup + play + laterSection();
}

// ---------- Training tab ----------
// The most recent training roll, whichever command it was for.
function lastSession(c) {
  let last = null;
  for (const cmd of c.commands) {
    const roll = (cmd.log || []).at(-1);
    if (roll && (!last || roll.at > last.roll.at)) last = { cmd, roll };
  }
  return last;
}

// After a session: how it went, and the one thing to do next, right here.
function trainedPanel(egg) {
  const c = egg.creature;
  const last = lastSession(c);
  let went = '';
  if (last) {
    const { cmd, roll } = last;
    const left = R.COMMAND_TYPES[cmd.type].target - cmd.points;
    const name = `“${esc(cmd.name)}”`;
    const points = `${roll.earned} point${roll.earned === 1 ? '' : 's'}`;
    went = left <= 0
      ? `<p><b>${esc(c.name)} has learned ${name}.</b> That session earned ${points}.</p>`
      : `<p><b>${roll.earned ? `${esc(c.name)} hasn’t learned ${name} yet.` : 'No points this time.'}</b> ${roll.earned ? `That session earned ${points}.` : 'Nothing is lost.'} ${left} more to go.</p>`;
  }
  return `
    <div class="ge-banner" id="geTrained">
      ${went}
      <p>To train again, take a long rest.</p>
      <button class="btn" data-act="long-rest" data-then="train" type="button">Take a long rest</button>
      <p class="ge-soft">${longRestDoes(egg)}</p>
    </div>`;
}

const longRestDoes = (egg) =>
  `A long rest resets today’s castings, reaction uses and training session, and removes 1 exhaustion from ${esc(egg.character || 'your character')}${egg.exhaustion ? ` (now ${egg.exhaustion})` : ''}.`;

function trainingTab(s) {
  const egg = s.egg;
  if (!egg?.hatched) return `<section class="room-section"><h2>Training</h2><p>Once your egg has hatched you can teach it commands here.</p></section>`;
  const gm = s.role === 'gm';
  const pb = R.profBonus(egg.level);
  const { c, attack: atk } = derive(egg);

  const list = c.commands.length
    ? c.commands
        .map((cmd) => {
          const t = R.COMMAND_TYPES[cmd.type];
          const learned = cmd.points >= t.target;
          const pct = Math.min(100, Math.round((cmd.points / t.target) * 100));
          const ticks = Array.from(
            { length: R.MASTERY_NEEDED },
            (_, i) =>
              `<button type="button" class="ge-tick ${i < cmd.mastery ? 'used' : ''}" ${gm && learned ? `data-act="mastery" data-id="${cmd.id}" data-i="${i}"` : 'disabled'} aria-label="Demonstration ${i + 1}${i < cmd.mastery ? ', done' : ''}"></button>`
          ).join('');
          return `
          <li class="ge-cmd">
            <div class="ge-cmd-head"><h3>${esc(cmd.name)}</h3>
              ${
                gm
                  ? `<select aria-label="Type for ${esc(cmd.name)}" data-cmdtype="${cmd.id}">${Object.keys(R.COMMAND_TYPES).map((k) => `<option ${cmd.type === k ? 'selected' : ''}>${k}</option>`).join('')}</select>`
                  : `<span class="ge-pill">${cmd.type}</span>`
              }
            </div>
            <div class="ge-bar" role="progressbar" aria-valuenow="${cmd.points}" aria-valuemin="0" aria-valuemax="${t.target}" aria-label="${esc(cmd.name)} training points"><i style="width:${pct}%"></i></div>
            <p>${cmd.points} / ${t.target} points · ${learned ? (cmd.mastery >= R.MASTERY_NEEDED ? '<b>Mastered</b>' : '<b>Learned</b>') : 'Learning'} · Commanding it costs: ${t.playerCost}</p>
            ${
              gm
                ? `<div class="ge-field"><label for="geUses_${cmd.id}">${gmTag} When commanded, it…</label><select id="geUses_${cmd.id}" data-cmduses="${cmd.id}">${Object.entries(R.COMMAND_USES).map(([k, v]) => `<option value="${k}" ${cmd.uses === k ? 'selected' : ''}>${k === 'attack' && atk ? `Makes its ${esc(atk.name)} attack` : esc(v)}</option>`).join('')}</select></div>
                   ${cmd.uses === 'attack' && !c.attack.name ? `<p class="ge-warn">It has no natural attack yet. Training can’t create one.</p><button class="btn ghost small" type="button" data-act="name-attack" data-id="${cmd.id}">${gmTag} Make “${esc(cmd.name)}” its natural attack (then set its damage on the Creature tab)</button>` : ''}`
                : cmd.uses
                  ? `<p class="ge-soft">${esc(commandDoes(cmd, atk) || R.COMMAND_USES[cmd.uses])}</p>`
                  : ''
            }
            ${learned ? `<div class="ge-ticks"><span>Demonstrations (${cmd.mastery}/3)</span>${ticks}</div>` : ''}
            ${gm ? `<div class="ge-row">${field(`gePts_${cmd.id}`, `${gmTag} Points`, cmd.points, { type: 'number', min: 0 }).replace('<input', `<input data-cmdpts="${cmd.id}"`)}</div>` : ''}
          </li>`;
        })
        .join('')
    : '<li class="ge-soft">No commands yet. Add one below.</li>';

  const last = lastSession(c);
  const options = c.commands.map((cmd) => `<option value="${cmd.id}" ${cmd.id === last?.cmd.id ? 'selected' : ''}>${esc(cmd.name)} (${cmd.type})</option>`).join('');
  const session = c.trainedThisRest
    ? trainedPanel(egg)
    : c.commands.length
      ? `<form id="geTrain" class="ge-grid">
          <div class="ge-field ge-span"><label for="geTrCmd">Command</label><select id="geTrCmd">${options}</select></div>
          ${field('geTrRoll', 'Your d20 roll (the number on the die)', '', { type: 'number', min: 1, max: 20 })}
          ${field('geTrMod', 'Your ability modifier for how you teach', 0, { type: 'number', min: -5, max: 10 })}
          <label class="toggle ge-span"><input type="checkbox" id="geTrProf"> Add my proficiency (${R.signed(pb)}): a skill that fits, if the GM agrees</label>
          <p class="ge-span" id="geTrPreview" aria-live="polite"></p>
          <div class="ge-span"><button class="btn" type="submit">Record training</button></div>
        </form>`
      : '';

  return `
  <section class="room-section">
    <h2>${esc(c.name)}’s commands</h2>
    <ul class="ge-cmds">${list}</ul>
  </section>
  <section class="room-section">
    <h2 id="geTrainH" tabindex="-1">Training session</h2>
    <p>One points-earning session per long rest, about 30 minutes. Tell your GM what you’re teaching and how.</p>
    ${session}
  </section>
  <section class="room-section">
    <h2>Teach a new command</h2>
    <form id="geAddCmd" class="ge-grid">
      ${field('geCmdName', 'What you want it to learn', '', { ph: 'e.g. Guard this doorway' })}
      <div class="ge-field"><label for="geCmdType">Type</label><select id="geCmdType">${Object.entries(R.COMMAND_TYPES).map(([k, v]) => `<option value="${k}">${k} (${v.target} points)</option>`).join('')}</select><small>${gm ? 'You decide the type.' : 'Your GM decides the type. Pick your best guess.'}</small></div>
      <div class="ge-field"><label for="geCmdUses">When commanded, it…</label><select id="geCmdUses">${Object.entries(R.COMMAND_USES).map(([k, v]) => `<option value="${k}">${k === 'attack' && atk ? `Makes its ${esc(atk.name)} attack` : esc(v)}</option>`).join('')}</select><small>An attack command uses the attack it already has. Training never creates a new one.</small></div>
      <div class="ge-span"><button class="btn ghost" type="submit">Add command</button></div>
    </form>
  </section>
  <section class="room-section">
    <h2>How training works</h2>
    <ul class="ge-rules">
      <li>Roll d20 + the ability that fits how you teach. Add a skill proficiency if it fits. Animal Handling is optional.</li>
      <li>The total goes on that command: Simple 20, Advanced 35, Complex 50.</li>
      <li>A natural 1 earns 0 points (you never lose points). A natural 20 adds 5.</li>
      <li>A learned command is mastered after 3 meaningful demonstrations your GM recognises.</li>
      <li>Advanced is further training of a mastered Simple command.</li>
      <li>Training can’t give it a new attack, language or spell beyond its body, stage and what the GM allows. Combat commands earn no points.</li>
      <li>Standing orders: once it’s trained in an attack, an attack or cantrip order keeps going each round until the target falls or the GM rules it breaks off. Every levelled spell needs a fresh command.</li>
    </ul>
  </section>`;
}

// ---------- Secrets tab ----------
function secretsTab(s, ctx) {
  const gm = s.role === 'gm';
  if (gm) {
    const list = s.secrets.length
      ? s.secrets
          .map(
            (x) => `<li class="ge-secret">
              <div><h3>${esc(x.title)}</h3><p>${esc(x.text)}</p>
              <p class="ge-soft">${x.revealed ? (x.flipped ? 'Revealed. The player has turned it over.' : 'Revealed. Waiting for the player to turn it over.') : 'Hidden from the player.'}</p></div>
              <button class="btn ${x.revealed ? 'ghost' : ''} small" type="button" data-act="reveal" data-id="${x.id}">${x.revealed ? 'Hide again' : 'Reveal to player'}</button>
            </li>`
          )
          .join('')
      : '<li class="ge-soft">No secrets written yet.</li>';
    return `
    <section class="room-section">
      <h2>${gmTag} Secrets and hidden paths</h2>
      <p>Write lore, secrets or paths for this creature. When you reveal one, the player gets a sealed card to tap and turn over.</p>
      <form id="geAddSecret" class="ge-grid">
        ${field('geSecTitle', 'Title', '', { ph: 'e.g. The voice in the shell' })}
        ${area('geSecText', 'What the card says', '', {})}
        <div class="ge-span"><button class="btn" type="submit">Save secret (hidden)</button></div>
      </form>
    </section>
    <section class="room-section ge-diary"><h2>Your secrets</h2><ul class="ge-secrets">${list}</ul></section>`;
  }
  const shown = s.secrets.filter((x) => x.revealed);
  return `
  <section class="room-section ge-diary">
    <h2>Secrets</h2>
    <p>Things your GM has revealed about your creature. Tap a sealed card to turn it over.</p>
    ${
      shown.length
        ? `<div class="ge-reveals">${shown
            .map((x) => {
              const rec = { id: x.id, kind: 'Revealed by your GM', title: x.title, text: x.text, artLabel: 'Secret art' };
              return `<div data-secret="${x.id}">${x.flipped ? ctx.card.cardHTML(rec) : ctx.card.revealCardHTML(rec)}</div>`;
            })
            .join('')}</div>`
        : '<p class="ge-soft">Nothing revealed yet. Your GM decides what to show and when.</p>'
    }
  </section>`;
}

function exampleSection(ctx) {
  return `
  <section class="room-section">
    <h2>A sample creature card</h2>
    <p>Made-up details, so you can see what a finished creature card looks like.</p>
    <div class="ge-example">${ctx.card.cardHTML(ctx.sample.SAMPLE_CREATURE, { viewer: ctx.state.role })}</div>
  </section>`;
}

// ---------- Commands it knows ----------
const learnedCommands = (c) =>
  c.commands
    .filter((cmd) => cmd.points >= R.COMMAND_TYPES[cmd.type].target)
    .map((cmd) => ({ ...cmd, mastered: cmd.mastery >= R.MASTERY_NEEDED, cost: R.COMMAND_TYPES[cmd.type].playerCost }));

// What a command makes the creature do, in words. A command never creates an attack: it points at one it has.
function commandDoes(cmd, attack) {
  if (cmd.uses === 'attack') {
    return attack
      ? `It makes its ${attack.name} attack (see Actions). Once ordered, it keeps attacking that target each round on its own action, until the target falls or the GM rules it breaks off.`
      : 'It makes its natural attack, which your GM hasn’t set yet.';
  }
  if (cmd.uses === 'cantrip') return 'It casts a cantrip it knows. Cantrip orders carry on like attacks.';
  return '';
}

function commandsKnownHTML(c, attack) {
  const known = learnedCommands(c);
  const learning = c.commands.filter((cmd) => cmd.points < R.COMMAND_TYPES[cmd.type].target);
  const list = known.length
    ? `<ul class="ge-known">${known
        .map(
          (k) => `<li><b>${esc(k.name)}</b> <span class="ge-pill">${k.type}</span> <span class="ge-pill ${k.mastered ? 'health' : ''}">${k.mastered ? 'Mastered' : `Learned · ${k.mastery}/3 demonstrations`}</span><br><small class="ge-soft">Commanding it costs: ${k.cost}; it uses its action.</small>${commandDoes(k, attack) ? `<br><small>${esc(commandDoes(k, attack))}</small>` : ''}</li>`
        )
        .join('')}</ul>`
    : '<p class="ge-soft">None learned yet. Commands appear here once their training points reach the target.</p>';
  const still = learning.length
    ? `<p class="ge-soft">Still learning: ${learning.map((cmd) => `${esc(cmd.name)} (${cmd.points}/${R.COMMAND_TYPES[cmd.type].target})`).join(', ')}.</p>`
    : '';
  return list + still;
}

// ---------- 2024-style stat block ----------
// Lines that start "Name. text" show the name in bold, like a printed stat block.
function sbLines(text) {
  return String(text || '')
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^([^.:]{1,48}\.)\s+(.*)$/);
      return m ? `<p><b><i>${esc(m[1])}</i></b> ${esc(m[2])}</p>` : `<p>${esc(l)}</p>`;
    })
    .join('');
}

export function statBlockHTML(egg, gm) {
  const x = derive(egg);
  const { c, lvl, pb, hp, allowance, aspect } = x;
  const d = c.details;
  const m = (a) => (c.scores ? R.mod(c.scores[a]) : 0);
  const mental = x.mental || 'WIS';
  const dash = '—';
  const band = c.careScore ? R.careBand(c.careScore) : null;

  const abil = (a) => {
    const sc = c.scores?.[a];
    const save = c.scores ? m(a) + (c.saveProf === a ? pb : 0) : null;
    return `<tr><th>${a}</th><td>${sc ?? dash}</td><td>${c.scores ? R.signed(m(a)) : dash}</td><td>${save != null ? R.signed(save) : dash}</td></tr>`;
  };
  const table = (list) => `<table class="ge-sb-ab"><thead><tr><th></th><th></th><th>Mod</th><th>Save</th></tr></thead><tbody>${list.map(abil).join('')}</tbody></table>`;

  const passive = x.passive != null ? `Passive Perception ${x.passive}` : '';
  const senses = d.senses && /passive/i.test(d.senses) ? d.senses : [d.senses, passive].filter(Boolean).join('; ');
  const skills = [x.skills.map((k) => `${k.name} ${R.signed(k.bonus)}`).join(', '), d.skills].filter(Boolean).join(', ');
  const line = (label, value) => (value ? `<p><b>${label}</b> ${esc(value)}</p>` : '');
  const typeLine = x.sizeType ? `${x.sizeType}${d.sizeType ? ` (${d.sizeType})` : ''}` : d.sizeType || `${c.stage} Genesis Creature (${aspect})`;

  const spellcasting = allowance.cantrips
    ? `<p><b><i>Spellcasting.</i></b> ${esc(c.name)} casts using ${mental}${c.scores ? ` (spell save DC ${8 + pb + m(mental)}, ${R.signed(pb + m(mental))} to hit with spell attacks)` : ''}. Most it can know as a ${c.stage}: ${esc(R.magicText(allowance))}.${
        d.spells ? ` Known: ${esc(d.spells.replace(/\n+/g, '; '))}.` : ''
      } Each casting needs a command.</p>`
    : '';
  const reaction =
    c.reaction.name || d.reactionText
      ? c.reaction.name
        ? `<p><b><i>${esc(c.reaction.name)}${c.reaction.uses ? ` (${c.reaction.uses}/Long Rest)` : ''}.</i></b> ${esc(d.reactionText || '')}</p>`
        : sbLines(d.reactionText)
      : '';
  const known = learnedCommands(c);
  const attack = x.attack ? `<p><b><i>${esc(x.attack.name)}.</i></b> ${esc(attackLine(x.attack))}</p>` : '';
  const actions = attack + sbLines(d.actions);

  return `
  <article class="ge-sb" id="geStatBlock">
    <header>
      <h3>${esc(c.name)}</h3>
      <p class="ge-sb-type">${esc(typeLine)}</p>
    </header>
    <div class="ge-sb-rule"></div>
    <p><b>AC</b> ${esc(d.ac || dash)} <span class="ge-sb-gap"></span><b>Initiative</b> ${c.scores ? `${R.signed(m('DEX'))} (${10 + m('DEX')})` : dash}</p>
    <p><b>HP</b> ${hp ?? dash} (level ${lvl}; d${c.hitDie} Hit Die)</p>
    <p><b>Speed</b> ${esc(d.speed || dash)}</p>
    <div class="ge-sb-abs">${table(['STR', 'DEX', 'CON'])}${table(['INT', 'WIS', 'CHA'])}</div>
    ${line('Skills', skills)}
    ${line('Resistances and Immunities', d.resistances)}
    ${line('Senses', senses)}
    ${line('Languages', d.languages || 'Understands trained commands')}
    <p><b>Proficiency Bonus</b> ${R.signed(pb)} <span class="ge-sb-gap"></span><b>Infusions</b> ${R.mixLabel(c.health)}; d${c.hitDie}</p>
    <p><b>Bond</b> ${esc(egg.character || 'Bonded character')} (level ${lvl}) · ${esc(c.stage)}${band ? ` · Care Score ${c.careScore} (${band.bond})` : ''}</p>
    <div class="ge-sb-rule"></div>

    <h4>Traits</h4>
    <p><b><i>Bonded Companion.</i></b> Shares initiative with ${esc(egg.character || 'its bonded character')}. Its actions and standing orders follow the command rules in your book. The GM has the final say.</p>
    <p><b><i>Aspect Infused.</i></b> Formed by the ${esc(aspect)} influence. Aspect sets its theme, not free resistances, immunities or spells.</p>
    <p><b><i>Movement.</i></b> ${esc(R.FLIGHT[c.stage])}</p>
    ${sbLines(d.traits)}

    <h4>Actions</h4>
    ${actions || '<p><i>Natural attack not set yet. Your GM chooses it.</i></p>'}
    ${spellcasting}
    ${d.bonusActions ? `<h4>Bonus Actions</h4>${sbLines(d.bonusActions)}` : ''}
    ${reaction ? `<h4>Reactions</h4>${reaction}` : ''}

    <h4>Commands</h4>
    ${
      known.length
        ? known.map((k) => `<p><b><i>${esc(k.name)}.</i></b> ${k.type}, ${k.mastered ? 'mastered' : `learned (${k.mastery}/3 demonstrations)`}. Costs ${k.cost.toLowerCase()}; uses its action.${commandDoes(k, x.attack) ? ` ${esc(commandDoes(k, x.attack))}` : ''}</p>`).join('')
        : '<p><i>No commands learned yet.</i></p>'
    }
    ${d.flavour ? `<p class="ge-sb-flavour">${esc(d.flavour)}</p>` : ''}
    ${
      gm && (c.gmHidden?.plans || c.gmHidden?.future)
        ? `<div class="ge-sb-gm"><h4>GM only</h4>${c.gmHidden.plans ? `<p><b>Evolution plans.</b> ${esc(c.gmHidden.plans)}</p>` : ''}${c.gmHidden.future ? `<p><b>Future and hereditary stats.</b> ${esc(c.gmHidden.future)}</p>` : ''}</div>`
        : ''
    }
    <footer>Genesis Eggs · Your Story · Oberon &amp; Omega</footer>
  </article>`;
}

// Turns the stat block into a PDF file. The PDF tool (about 900 KB) loads only when asked.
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

async function downloadPDF(egg, gm, msg) {
  msg.textContent = 'Making your PDF…';
  try {
    const html2pdf = await loadPdfLib();
    // A detached copy at a fixed, roomy width; html2pdf places it on its own page to draw it.
    const box = document.createElement('div');
    box.innerHTML = statBlockHTML(egg, gm).replace('id="geStatBlock"', 'class="ge-sb ge-sb-print"').replace('<article class="ge-sb" ', '<article ');
    if (document.fonts?.ready) await document.fonts.ready;
    const safe = (egg.creature.name || 'creature').replace(/[^\w-]+/g, '-');
    const worker = html2pdf()
      .set({
        margin: 0,
        image: { type: 'jpeg', quality: 0.95 },
        html2canvas: { scale: 2, backgroundColor: '#f6eedb', useCORS: true, scrollX: 0, scrollY: 0 },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      })
      .from(box.firstElementChild)
      .toPdf();
    const canvas = await worker.get('canvas');
    // Reuse html2pdf's document, but lay the pages out ourselves.
    const pdf = await worker.get('pdf');
    const old = pdf.getNumberOfPages();
    pdf.addPage();
    for (let i = old; i >= 1; i--) pdf.deletePage(i);
    // A4 with 10 mm margins. A stat block a little too long is shrunk to fit one page;
    // a much longer one runs on to further pages.
    const M = 10, W = 190, H = 277;
    const fullH = (canvas.height / canvas.width) * W;
    if (fullH <= H * 1.35) {
      const k = Math.min(1, H / fullH);
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', M + (W - W * k) / 2, M, W * k, fullH * k);
    } else {
      const slicePx = Math.floor((H / W) * canvas.width);
      for (let y = 0, page = 0; y < canvas.height; y += slicePx, page++) {
        const part = document.createElement('canvas');
        part.width = canvas.width;
        part.height = Math.min(slicePx, canvas.height - y);
        part.getContext('2d').drawImage(canvas, 0, -y);
        if (page) pdf.addPage();
        pdf.setPage(page + 1);
        pdf.addImage(part.toDataURL('image/jpeg', 0.95), 'JPEG', M, M, W, (part.height / canvas.width) * W);
      }
    }
    pdf.save(`${safe}-stat-block${gm ? '-GM' : ''}.pdf`);
    msg.textContent = 'PDF downloaded.';
  } catch (err) {
    console.error(err);
    msg.textContent = 'The PDF couldn’t be made. Check your connection and try again.';
  }
}

function laterSection() {
  return `
  <section class="room-section">
    <h2>Coming with accounts</h2>
    <ul class="coming">
      <li>Show your GM a QR code to link this creature <span class="tag-later">Later</span></li>
      <li>Friends can look at your creature (read only) <span class="tag-later">Later</span></li>
      <li>Habitats and friendly visits <span class="tag-later">Later</span></li>
    </ul>
  </section>`;
}

// ---------- Room ----------
const TABS = [
  ['egg', 'Egg'],
  ['creature', 'Creature'],
  ['training', 'Training'],
  ['secrets', 'Secrets'],
];

const blankHidden = () => ({ plans: '', future: '' });

// Loads a creature from the account. Works out who is looking: its GM, its owner, or neither.
async function loadOnline(me, param) {
  let row = null;
  let archivedCount = 0;
  if (param) row = await cloud.getCreature(param);
  else {
    const mine = await cloud.myCreatures('genesis-egg');
    row = mine.find((r) => !r.archived) || null;
    archivedCount = mine.filter((r) => r.archived).length;
  }
  const on = { me, row, rev: row?.rev, archivedCount, lock: null, gmName: '', ownerName: '', notes: null, secrets: [] };
  // A signed-in player's own thing with no GM yet: Player view only (the GM fills in GM details after hand-over).
  if (!row || (row.owner === me.id && !row.gm)) on.solo = await cloud.myProfile().then((p) => p.role !== 'gm').catch(() => false);
  if (!row) return on;
  if (row.gm === me.id) on.lock = 'gm';
  else if (row.owner === me.id && row.gm) on.lock = 'player';
  else if (row.owner !== me.id) on.lock = 'friend';
  if (on.lock === 'friend') return on;
  const [people, secrets, notes] = await Promise.all([
    cloud.profilesByIds([row.owner, row.gm].filter(Boolean)).catch(() => ({})),
    cloud.listSecrets(row.id),
    on.lock === 'player' ? Promise.resolve(null) : cloud.getNotes(row.id),
  ]);
  on.gmName = people[row.gm]?.display_name || 'your GM';
  on.ownerName = people[row.owner]?.display_name || 'a player';
  on.secrets = secrets;
  on.notes = notes;
  return on;
}

function applyOnline(state, on) {
  const egg = on.row?.data && Object.keys(on.row.data).length ? structuredClone(on.row.data) : null;
  if (egg?.creature) egg.creature.gmHidden = { ...blankHidden(), ...(on.notes || {}) };
  state.egg = egg;
  state.archive = [];
  state.secrets = on.secrets;
  state.lock = on.lock;
  if (on.lock === 'gm') state.role = 'gm';
  if (on.lock === 'player') state.role = 'player';
  if (on.solo) state.role = 'player';
  on.lastData = JSON.stringify(device.withoutHidden(egg));
  on.lastHidden = JSON.stringify(egg?.creature?.gmHidden || null);
}

export async function render(host, { card, sample, param }) {
  const state = Object.assign(blankState(), readStore(KEY, {}));
  state.role = readStore(ROLE_KEY, 'player') === 'gm' ? 'gm' : 'player';
  state.scene = readStore(SCENE_KEY, 'nature');
  state.confirmAside = false;
  const ctx = { card, sample, state };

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
    host.innerHTML = `<section class="pad"><h1>Genesis Egg</h1><p>${notice || 'Sign in to open this creature.'}</p><p><a class="btn" href="#/account">Account</a></p></section>`;
    return;
  }
  if (online && param && !online.row) {
    host.innerHTML = `<section class="pad"><h1>Genesis Egg</h1><p>This creature isn’t shared with you.</p><p><a class="btn" href="#/account">Back to Account</a></p></section>`;
    return;
  }
  if (online?.lock === 'friend') {
    location.hash = `#/creature/${online.row.id}`;
    return;
  }
  if (online) {
    state.tab = readStore(`${KEY}-tab`, state.tab);
    applyOnline(state, online);
    // A GM opening a player's unhatched egg starts on the Egg page, where the infusions and hatching are.
    if (online.lock === 'gm' && state.egg && !state.egg.hatched) state.tab = 'egg';
  }
  let sync = online ? 'Saved to your account.' : '';
  let codePanel = null; // { stop } while a GM link code is showing
  let linkPoll = null;

  const canWriteNotes = () => online && online.lock !== 'player' && state.role === 'gm';
  let saving = false;
  let again = false;
  async function cloudSave() {
    if (!online?.row) return;
    if (saving) {
      again = true;
      return;
    }
    saving = true;
    setSync('Saving…');
    try {
      do {
        again = false;
        const egg = state.egg;
        const data = device.withoutHidden(egg);
        const dataStr = JSON.stringify(data);
        const name = device.eggName(egg);
        if (dataStr !== online.lastData || name !== online.row.name) {
          const r = await cloud.saveCreature(online.row.id, online.rev, { data, name });
          online.rev = r.rev;
          online.lastData = dataStr;
          online.row.name = name;
        }
        const hidden = egg?.creature?.gmHidden;
        const hiddenStr = JSON.stringify(hidden || null);
        if (hidden && canWriteNotes() && hiddenStr !== online.lastHidden) {
          await cloud.saveNotes(online.row.id, hidden);
          online.lastHidden = hiddenStr;
        }
      } while (again);
      setSync('Saved to your account.');
    } catch (e) {
      if (e instanceof cloud.StaleError) {
        await reloadOnline(online.lock === 'gm' ? 'The player just changed this creature.' : online.lock === 'player' ? 'Your GM just changed this creature.' : 'This creature was changed on another device.');
      } else setSync(`Not saved: ${e.message}`, true);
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
    const el = host.querySelector('#geSync');
    if (el) {
      el.textContent = text;
      el.classList.toggle('bad', bad);
    }
  }

  // Pick up changes made elsewhere (the GM, or another device) when the page comes back into view.
  async function checkForChanges() {
    if (!host.isConnected) return stopWatching();
    if (!online?.row || saving || document.hidden) return;
    if (host.contains(document.activeElement) && document.activeElement.matches('input, textarea, select')) return;
    try {
      const r = await cloud.creatureStamp(online.row.id);
      if (r && r.rev !== online.rev && !saving) await reloadOnline('');
      else if (r && r.gm !== online.row.gm) await reloadOnline('');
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
    codePanel?.stop?.();
    document.removeEventListener('visibilitychange', onVisible);
  }

  const save = () => {
    const { role, confirmAside, lock, scene, canCode, canSignIn, ...rest } = state;
    writeStore(ROLE_KEY, role);
    if (online) {
      writeStore(`${KEY}-tab`, state.tab);
      cloudSave();
    } else writeStore(KEY, rest);
  };

  // Link to my GM: pick a GM whose table you joined (one tap), or show a code for a GM you haven't linked to yet.
  async function showLinkCode() {
    const box = host.querySelector('#geLinkBox');
    const fm = await import('../js/find-me.js');
    await fm.pickGm(box, {
      rowId: online.row.id,
      thing: device.eggName(state.egg) || 'your creature',
      onCode: () => showCodeOnly(),
      onHanded: async (res) => {
        await reloadOnline('');
        notice = `Handed to ${res.gm_name || online.gmName || 'your GM'}. Your GM can now edit this creature.`;
        draw();
      },
    });
  }
  async function showCodeOnly(where = '#geLinkBox', heading = '') {
    const box = host.querySelector(where);
    try {
      const c = await cloud.makeCode('gm', online.row.id);
      const { showCode } = await import('../js/qr.js');
      if (!document.querySelector('link[data-room-css$="account.css"]')) {
        const l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = new URL('../css/account.css', import.meta.url).href;
        l.dataset.roomCss = l.href;
        document.head.appendChild(l);
      }
      codePanel?.stop?.();
      const stop = await showCode(box, {
        code: c.code,
        url: cloud.linkUrl(c.code),
        expiresAt: c.expires_at,
        heading: heading || `Link ${device.eggName(state.egg) || 'your creature'} to your GM`,
        help: 'Your GM scans this with their phone camera, or types the code on their Account page. They’ll then be able to edit anything on this creature.',
        onExpire: () => clearInterval(linkPoll),
      });
      codePanel = { stop };
      clearInterval(linkPoll);
      linkPoll = setInterval(async () => {
        if (!host.isConnected) return stopWatching();
        const r = await cloud.creatureStamp(online.row.id).catch(() => null);
        if (r?.gm) {
          clearInterval(linkPoll);
          codePanel?.stop?.();
          codePanel = null;
          await reloadOnline('');
          notice = `Linked to ${online.gmName}. Your GM can now edit this creature.`;
          draw();
        }
      }, 4000);
    } catch (e) {
      box.innerHTML = `<p class="ge-warn" role="alert">${esc(e.message)}</p>`;
    }
  }

  function roleBar() {
    if (online?.lock === 'gm') {
      return `<div class="ge-rolebar ge-linked" data-viewing="gm"><span>${gmTag} You are the GM for ${esc(online.ownerName)}’s creature.</span> <a href="#/account" class="linkish">Your table</a></div>`;
    }
    if (online?.lock === 'player') {
      return `<div class="ge-rolebar ge-linked"><span>Linked to your GM, <b>${esc(online.gmName)}</b>. Your GM makes the rules calls.</span></div>`;
    }
    if (online?.solo) return `<div class="ge-rolebar ge-linked"><span>Playing as a Player. Your GM fills in the GM details once you hand this to them.</span></div>
      ${online?.row ? `<div class="ge-linkbar"><button type="button" class="btn ghost small" data-act="link-gm">Link to my GM</button><div id="geLinkBox"></div></div>` : ''}`;
    return `<div class="ge-rolebar" data-viewing="${state.role}">
        <span id="geRoleLbl">Viewing as</span>
        <div class="ge-seg" role="group" aria-labelledby="geRoleLbl">
          <button type="button" data-act="role" data-role="player" aria-pressed="${state.role === 'player'}">Player</button>
          <button type="button" data-act="role" data-role="gm" aria-pressed="${state.role === 'gm'}">GM</button>
        </div>
      </div>
      ${online?.row ? `<div class="ge-linkbar"><button type="button" class="btn ghost small" data-act="link-gm">Link to my GM</button><div id="geLinkBox"></div></div>` : ''}`;
  }

  function footNote() {
    if (online) {
      return `<p class="ge-local"><span id="geSync" aria-live="polite">${esc(sync)}</span> Syncs to your other devices.${online.archivedCount ? ` ${online.archivedCount} earlier egg${online.archivedCount > 1 ? 's' : ''} kept in your account.` : ''}</p>`;
    }
    const signIn = cloud.configured() ? ' <a href="#/account" class="linkish">Sign in</a> to save online and link your GM.' : ' Accounts and syncing come later.';
    return `<p class="ge-local">Saved in this browser on this device only.${signIn}${state.role === 'gm' ? ' GM view on a shared device is a preview, not real security.' : ''}</p>`;
  }

  function topBanner() {
    const parts = [];
    if (notice) parts.push(`<p class="ge-banner" role="status">${esc(notice)}</p>`);
    if (online && !online.lock && !param && device.shouldOffer()) {
      parts.push(`<div class="ge-banner"><p>You have an egg or creature saved on this device from before you signed in.</p><a class="btn small" href="#/account">Move it to my account</a></div>`);
    }
    return parts.join('');
  }

  function draw(focusSel) {
    codePanel?.stop?.();
    codePanel = null;
    clearInterval(linkPoll);
    const scrollY = window.scrollY;
    state.canCode = Boolean(online?.row);
    state.canSignIn = !online && cloud.configured();
    const tab = state.tab;
    const body = { egg: eggTab, creature: creatureTab, training: trainingTab, secrets: secretsTab }[tab](state, ctx);
    const staged = tab !== 'secrets';
    host.innerHTML = `
      <header class="room-hero${staged ? ' ge-hero-staged' : ''}">
        ${staged ? stageHTML(state, tab, ctx) : eggPic(state.egg)}
        <h1>Genesis Egg</h1>
        <p>${state.egg?.hatched ? `${esc(state.egg.creature.name)}, your ${esc(state.egg.creature.stage.toLowerCase())}.` : state.egg ? `Infusion ${Math.min(state.egg.infusions.length + 1, 4)} of 4.` : 'Raise an egg, hatch it, and watch it grow.'}</p>
      </header>
      ${roleBar()}
      <nav class="ge-tabs" role="tablist" aria-label="Genesis Egg pages">
        ${TABS.map(([id, label]) => `<button type="button" role="tab" id="geTab-${id}" aria-selected="${tab === id}" aria-controls="gePanel" data-act="tab" data-tab="${id}">${label}</button>`).join('')}
      </nav>
      <div class="room-body" id="gePanel" role="tabpanel" aria-labelledby="geTab-${tab}">
        ${topBanner()}
        ${body}
        ${footNote()}
      </div>`;
    card.wireReveals(host);
    window.scrollTo(0, scrollY);
    if (focusSel) host.querySelector(focusSel)?.focus({ preventScroll: true });
  }

  const setPath = (path, value) => {
    const keys = path.split('.');
    let o = state;
    for (const k of keys.slice(0, -1)) o = o[k];
    o[keys.at(-1)] = value;
  };

  function longRest() {
    const egg = state.egg;
    if (!egg) return;
    egg.exhaustion = Math.max(0, egg.exhaustion - 1);
    if (egg.creature) {
      egg.creature.trainedThisRest = false;
      egg.creature.castingsUsed = { l1: 0, l2: 0, l3: 0, l3or4: 0, signature: 0 };
      egg.creature.reaction.used = 0;
    }
  }

  host.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || !host.contains(b)) return;
    const act = b.dataset.act;
    const egg = state.egg;
    const c = egg?.creature;
    let focus = null;
    switch (act) {
      case 'go-setup': {
        // Scrolls down this page. Not a # link: the app reads those as page addresses.
        const h = host.querySelector('#geSetupH');
        h?.scrollIntoView({ block: 'start' });
        h?.focus({ preventScroll: true });
        return;
      }
      case 'hatch-code':
        b.disabled = true;
        showCodeOnly('#geHatchBox', 'Pass this egg to your GM').finally(() => (b.disabled = false));
        return;
      case 'link-gm':
        b.disabled = true;
        showLinkCode().finally(() => (b.disabled = false));
        return;
      case 'role':
        if (online?.lock || online?.solo) return;
        state.role = b.dataset.role;
        focus = `[data-act="role"][data-role="${state.role}"]`;
        break;
      case 'scene':
        state.scene = b.dataset.scene;
        writeStore(SCENE_KEY, state.scene);
        focus = `[data-act="scene"][data-scene="${state.scene}"]`;
        break;
      case 'tab':
        state.tab = b.dataset.tab;
        focus = `#geTab-${state.tab}`;
        break;
      case 'exh-up':
        egg.exhaustion = Math.min(R.EXHAUSTION_MAX, egg.exhaustion + 1);
        break;
      case 'long-rest':
        longRest();
        if (b.dataset.then === 'train') focus = '#geTrainH';
        break;
      case 'art-off':
        if (b.dataset.confirm !== 'yes') {
          b.dataset.confirm = 'yes';
          b.textContent = 'Tap again to remove it';
          return;
        }
        c.art = '';
        focus = '#geArt-sheet';
        break;
      case 'undo-inf':
        egg.infusions.pop();
        egg.exhaustion = Math.max(0, egg.exhaustion - 1);
        break;
      case 'hatch':
        if (state.role !== 'gm') return;
        egg.hatched = true;
        egg.creature = newCreature(egg);
        state.tab = 'creature';
        focus = '#geTab-creature';
        break;
      case 'aside':
        state.confirmAside = true;
        break;
      case 'aside-no':
        state.confirmAside = false;
        break;
      case 'aside-yes':
        state.confirmAside = false;
        if (online) {
          if (online.lock) return;
          const id = online.row.id;
          cloud
            .saveCreature(id, online.rev, { archived: true })
            .then(() => {
              online.row = null;
              online.archivedCount += 1;
              state.egg = null;
              state.secrets = [];
              notice = '';
              draw();
            })
            .catch((e) => (e instanceof cloud.StaleError ? reloadOnline('This creature was just changed elsewhere.') : setSync(`Not saved: ${e.message}`, true)));
          return;
        }
        state.archive.push({ ...egg, setAside: new Date().toISOString() });
        state.egg = null;
        break;
      case 'level-up':
        egg.level = clampLevel(egg.level + 1);
        break;
      case 'level-down':
        egg.level = clampLevel(egg.level - 1);
        break;
      case 'fill-array':
        c.scores = Object.fromEntries(R.ABILITIES.map((a, i) => [a, R.STARTING_ARRAY[i]]));
        c.conByLevel = [];
        break;
      case 'finalise':
        c.finalised = true;
        break;
      case 'name-attack': {
        const cmd = c.commands.find((x) => x.id === b.dataset.id);
        upgrade(c).attack.name = cmd.name;
        break;
      }
      case 'pdf':
        downloadPDF(state.egg, state.role === 'gm', host.querySelector('#gePdfMsg'));
        return;
      case 'recalc-hp':
        c.conByLevel = [];
        break;
      case 'care': {
        const n = Number(b.dataset.n);
        c.careScore = Math.min(10, Math.max(1, (c.careScore || 5) + n));
        break;
      }
      case 'cast': {
        const i = Number(b.dataset.i);
        const k = b.dataset.key;
        c.castingsUsed[k] = c.castingsUsed[k] > i ? i : i + 1;
        break;
      }
      case 'rx': {
        const i = Number(b.dataset.i);
        c.reaction.used = c.reaction.used > i ? i : i + 1;
        break;
      }
      case 'mastery': {
        const cmd = c.commands.find((x) => x.id === b.dataset.id);
        const i = Number(b.dataset.i);
        cmd.mastery = cmd.mastery > i ? i : i + 1;
        break;
      }
      case 'reveal': {
        const x = state.secrets.find((y) => y.id === b.dataset.id);
        x.revealed = !x.revealed;
        if (!x.revealed) x.flipped = false;
        if (online) cloud.setRevealed(x.id, x.revealed).catch((e) => setSync(`Not saved: ${e.message}`, true));
        break;
      }
      default:
        return;
    }
    save();
    draw(focus);
  });

  // A sealed card turned over by the player stays turned over.
  host.addEventListener('click', (e) => {
    const back = e.target.closest('.reveal-back');
    if (!back) return;
    const id = back.closest('[data-secret]')?.dataset.secret;
    const x = state.secrets.find((y) => y.id === id);
    if (x) {
      x.flipped = true;
      if (online) cloud.flipSecret(x.id).catch(() => {});
      else save();
    }
  });

  async function addPicture(input) {
    const frame = input.closest('.ge-pick');
    const forEgg = state.egg.id;
    frame.classList.add('busy');
    try {
      const art = await shrinkPicture(input.files[0]);
      // The page may have been redrawn, or moved on to another egg, while the picture was being made smaller.
      if (!host.isConnected || state.egg?.id !== forEgg || !state.egg.creature) return;
      state.egg.creature.art = art;
      save();
      draw(`#${input.id}`);
    } catch (err) {
      frame.classList.remove('busy');
      input.value = '';
      showPictureProblem(err.message);
    }
  }

  // Under the frame on the Creature page; under the scene on the Training page, which has only that one frame.
  function showPictureProblem(text) {
    let msg = host.querySelector('#geArtMsg');
    if (!msg) {
      msg = document.createElement('p');
      msg.id = 'geArtMsg';
      msg.className = 'ge-warn';
      msg.setAttribute('role', 'alert');
      host.querySelector('.ge-stage').after(msg);
    }
    msg.textContent = text;
    msg.hidden = false;
  }

  host.addEventListener('change', (e) => {
    const t = e.target;
    const c = state.egg?.creature;
    if (t.hasAttribute('data-art')) {
      if (t.files[0]) addPicture(t);
    } else if (t.dataset.bind) {
      let v = t.type === 'checkbox' ? t.checked : t.value;
      if (t.type === 'number') v = t.value === '' ? '' : Number(t.value);
      if (t.dataset.bind === 'egg.level') v = clampLevel(v);
      if (t.dataset.bind === 'egg.creature.careScore') v = v === '' ? null : Math.min(10, Math.max(1, v));
      if (t.dataset.bind === 'egg.creature.hitDie') v = [4, 6, 8, 10, 12].includes(v) ? v : c.hitDie;
      if (t.dataset.bind === 'egg.creature.reaction.uses') v = Math.min(3, Math.max(0, v || 0));
      if (t.hasAttribute('data-aspect-edit')) {
        const known = Object.values(R.ASPECT_FAMILIES).flat().find((a) => a.toLowerCase() === String(v).trim().toLowerCase());
        state.egg.answers.aspect = known || 'Other';
        state.egg.answers.aspectOther = known ? '' : String(v).trim();
      } else setPath(t.dataset.bind, v);
      save();
      if (t.hasAttribute('data-rr')) draw(`#${t.id}`);
      else if (state.egg?.hatched && host.querySelector('#geStatBlock')) host.querySelector('#geStatBlock').outerHTML = statBlockHTML(state.egg, state.role === 'gm');
    } else if (t.dataset.list) {
      const arr = t.dataset.list.split('.').reduce((o, k) => o[k], state);
      const i = arr.indexOf(t.value);
      if (t.checked && i < 0) arr.push(t.value);
      if (!t.checked && i >= 0) arr.splice(i, 1);
      save();
      if (t.hasAttribute('data-rr')) draw(`#${t.id}`);
    } else if (t.dataset.cmduses) {
      c.commands.find((x) => x.id === t.dataset.cmduses).uses = t.value;
      save();
      draw();
    } else if (t.dataset.score) {
      if (!c.scores) c.scores = Object.fromEntries(R.ABILITIES.map((a) => [a, 10]));
      const n = Math.min(R.SCORE_CAP, Math.max(1, parseInt(t.value, 10) || 10));
      c.scores[t.dataset.score] = n;
      save();
      draw(`[data-score="${t.dataset.score}"]`);
    } else if (t.dataset.cmdtype) {
      c.commands.find((x) => x.id === t.dataset.cmdtype).type = t.value;
      save();
      draw();
    } else if (t.dataset.cmdpts) {
      c.commands.find((x) => x.id === t.dataset.cmdpts).points = Math.max(0, parseInt(t.value, 10) || 0);
      save();
      draw();
    }
  });

  // Live preview of training points.
  host.addEventListener('input', (e) => {
    if (!e.target.closest('#geTrain')) return;
    const f = host.querySelector('#geTrain');
    const roll = parseInt(f.querySelector('#geTrRoll').value, 10);
    const out = f.querySelector('#geTrPreview');
    if (!(roll >= 1 && roll <= 20)) return (out.textContent = '');
    const pts = R.trainingPoints(roll, f.querySelector('#geTrMod').value, f.querySelector('#geTrProf').checked ? R.profBonus(state.egg.level) : 0);
    out.textContent = roll === 1 ? 'Natural 1: no points this time.' : `This earns ${pts} points${roll === 20 ? ' (natural 20: +5 included)' : ''}.`;
  });
  host.addEventListener('change', (e) => {
    if (e.target.id === 'geTrProf') host.querySelector('#geTrRoll')?.dispatchEvent(new Event('input', { bubbles: true }));
  });

  host.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const egg = state.egg;
    let focus = null;
    if (f.id === 'geStart') {
      state.egg = newEgg({
        name: f.querySelector('#geStName').value.trim(),
        character: f.querySelector('#geStChar').value.trim(),
        level: f.querySelector('#geStLevel').value,
        campaign: f.querySelector('#geStCamp').value.trim(),
      });
      if (online) {
        try {
          online.row = await cloud.createCreature({ name: device.eggName(state.egg), data: device.withoutHidden(state.egg) });
          online.rev = online.row.rev;
          online.lock = null;
          online.lastData = JSON.stringify(online.row.data);
          state.secrets = [];
          notice = '';
        } catch (err) {
          state.egg = null;
          notice = `Couldn’t start the egg: ${err.message}`;
          return draw();
        }
      }
      focus = '#geInfForm h3';
    } else if (f.id === 'geInfForm') {
      const n = egg.infusions.length + 1;
      const a = egg.answers;
      const need =
        (n === 1 && (!a.aspect || (a.aspect === 'Other' && !a.aspectOther.trim())) && 'Choose an Aspect first.') ||
        (n === 4 && !a.name.trim() && 'Give your creature a name first.');
      if (need) {
        let msg = f.querySelector('.ge-need');
        if (!msg) {
          msg = document.createElement('p');
          msg.className = 'ge-warn ge-need';
          msg.setAttribute('role', 'alert');
          f.querySelector('#geInfuse').before(msg);
        }
        msg.textContent = need;
        return;
      }
      egg.infusions.push({
        source: f.querySelector('input[name="geSrc"]:checked').value,
        paidBy: f.querySelector('#gePaidBy').value.trim(),
        note: f.querySelector('#geInfNote').value.trim(),
        at: new Date().toISOString(),
      });
      if (n === 4 && !egg.name) egg.name = a.name;
      egg.exhaustion = Math.min(R.EXHAUSTION_MAX, egg.exhaustion + 1);
      focus = egg.infusions.length < 4 ? '#geInfForm h3' : '#geHatchH';
    } else if (f.id === 'geAddCmd') {
      const name = f.querySelector('#geCmdName').value.trim();
      if (!name) return;
      const atkName = upgrade(egg.creature).attack.name.trim().toLowerCase();
      const uses = f.querySelector('#geCmdUses').value || (atkName && atkName === name.toLowerCase() ? 'attack' : '');
      egg.creature.commands.push({ id: uid(), name, type: f.querySelector('#geCmdType').value, uses, points: 0, mastery: 0, log: [] });
    } else if (f.id === 'geTrain') {
      const roll = parseInt(f.querySelector('#geTrRoll').value, 10);
      if (!(roll >= 1 && roll <= 20)) return f.querySelector('#geTrRoll').focus();
      const cmd = egg.creature.commands.find((x) => x.id === f.querySelector('#geTrCmd').value);
      const modv = Number(f.querySelector('#geTrMod').value || 0);
      const prof = f.querySelector('#geTrProf').checked ? R.profBonus(egg.level) : 0;
      const earned = R.trainingPoints(roll, modv, prof);
      cmd.points += earned;
      cmd.log.push({ roll, mod: modv, prof, earned, at: new Date().toISOString() });
      egg.creature.trainedThisRest = true;
      focus = '#geTrainH';
    } else if (f.id === 'geAddSecret') {
      const title = f.querySelector('#geSecTitle').value.trim();
      const text = f.querySelector('#geSecText').value.trim();
      if (!title) return f.querySelector('#geSecTitle').focus();
      let id = uid();
      if (online) {
        try {
          id = await cloud.addSecret(online.row.id, { title, text });
        } catch (err) {
          notice = `Secret not saved: ${err.message}`;
          return draw();
        }
      }
      state.secrets.push({ id, title, text, revealed: false, flipped: false });
    } else return;
    save();
    draw(focus);
  });

  draw();
}
