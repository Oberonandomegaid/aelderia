// Obi, the how-to guide. The first time someone opens a page, Obi waits in the corner; tap him and he walks
// them round that page one thing at a time. GMs get a pop-up the first time they pick up something a player
// handed them. Switch him off (or bring the tours back) on the Account page.
// Seen tours are kept in this browser, and in the account when signed in (so a phone and an iPad agree).
// The tours themselves are in guide.tours.js.
import * as cloud from './cloud.js';
import { TOURS } from './guide.tours.js';

const KEY = 'ys-guide';
const ART = (pose) => new URL(`../art/obi/${pose || 'wave'}.webp`, import.meta.url).href;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- What has been seen ----------
let prefs = { on: true, seen: {} };
function readLocal() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (p && typeof p === 'object') prefs = { on: p.on !== false, seen: p.seen && typeof p.seen === 'object' ? p.seen : {} };
  } catch { /* private browsing: Obi still works, he just forgets */ }
}
let saveTimer = null;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch {}
  if (!(cloud.configured() && cloud.hasSavedSession() && typeof cloud.saveGuide === 'function')) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => cloud.saveGuide(prefs).catch(() => {}), 1200);
}
async function readCloud() {
  if (!(cloud.configured() && cloud.hasSavedSession() && typeof cloud.loadGuide === 'function')) return;
  try {
    const g = await cloud.loadGuide();
    if (!g) return save(); // first time on this account: keep what this device already knows
    prefs = { on: g.on !== false, seen: { ...prefs.seen, ...(g.seen || {}) } };
    save();
  } catch { /* offline: use this device's list */ }
}

export const isOn = () => prefs.on;
export function setOn(on) {
  prefs.on = Boolean(on);
  save();
  if (!prefs.on) { hideBadge(); stopTour(); } else check();
}
export function resetSeen() {
  prefs.seen = {};
  save();
  check();
}
const markSeen = (id) => {
  if (prefs.seen[id]) return;
  prefs.seen[id] = 1;
  save();
};

// ---------- Finding things on the page ----------
function find(sel, root = document) {
  if (!sel) return null;
  if (typeof sel === 'string') {
    const el = root.querySelector(sel);
    return el && visible(el) ? el : null;
  }
  const scope = sel.in ? root.querySelector(sel.in) : root.getElementById ? root.getElementById('view') : root;
  if (!scope) return null;
  const h = [...scope.querySelectorAll('h2, h3')].find((x) => x.textContent.replace(/\s+/g, ' ').trim().replace(/^GM\s+/, '').startsWith(sel.h) && visible(x));
  return h ? h.closest('section') || h : null;
}
const visible = (el) => Boolean(el.offsetParent || el.getClientRects().length);
const tourHere = () => TOURS.find((t) => find(t.when));

// ---------- The corner badge ----------
let badge = null;
let tip = null;
let tipTimer = null;
let badgeFor = null;
function hideBadge() {
  badge?.remove();
  tip?.remove();
  badge = tip = badgeFor = null;
  clearTimeout(tipTimer);
}
function showBadge(t) {
  if (badgeFor === t.id && badge?.isConnected) return;
  hideBadge();
  badgeFor = t.id;
  badge = document.createElement('button');
  badge.type = 'button';
  badge.className = `obi-badge${reduceMotion() ? '' : ' obi-bob'}`;
  badge.setAttribute('aria-label', 'Obi, your guide: show me how this page works');
  badge.innerHTML = `<img src="${ART('wave')}" alt="" width="64" height="76"><span class="obi-dot" aria-hidden="true"></span>`;
  badge.addEventListener('click', () => startTour(t));
  tip = document.createElement('div');
  tip.className = 'obi-tip';
  tip.setAttribute('role', 'status');
  tip.innerHTML = `<p>${esc(t.hello)}</p><button type="button" class="obi-x" aria-label="Not now, don't show this page's tour">✕</button>`;
  tip.querySelector('p').addEventListener('click', () => startTour(t));
  tip.querySelector('.obi-x').addEventListener('click', () => { markSeen(t.id); hideBadge(); });
  document.body.append(tip, badge);
  tipTimer = setTimeout(() => tip?.classList.add('obi-tip-gone'), 9000);
}

// ---------- A tour ----------
let tour = null; // { t, steps, i, els }
function stopTour() {
  if (!tour) return;
  tour.els.forEach((e) => e.remove());
  window.removeEventListener('resize', place);
  window.removeEventListener('scroll', place, true);
  document.removeEventListener('keydown', onKey, true);
  tour.back?.focus?.({ preventScroll: true });
  tour = null;
}
function onKey(e) {
  if (!tour) return;
  if (e.key === 'Escape') { e.preventDefault(); stopTour(); check(); }
  if (e.key === 'Tab') { // keep keyboard focus inside the card
    const f = [...tour.card.querySelectorAll('button')];
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
}

function startTour(t, { intro = false } = {}) {
  stopTour();
  hideBadge();
  markSeen(t.id);
  // Steps whose thing isn't on this page (e.g. GM-only parts for a player) are left out.
  const steps = t.steps.filter((s) => !s.el || find(s.el));
  if (intro) steps.unshift({ pose: t.pose, title: t.title, text: t.hello, intro: true });
  if (!steps.length) return;
  const shade = Object.assign(document.createElement('div'), { className: 'obi-shade' });
  const ring = Object.assign(document.createElement('div'), { className: 'obi-ring' });
  const card = document.createElement('div');
  card.className = 'obi-card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-labelledby', 'obiTitle');
  card.setAttribute('aria-describedby', 'obiText');
  document.body.append(shade, ring, card);
  tour = { t, steps, i: 0, shade, ring, card, els: [shade, ring, card], back: document.activeElement };
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, true);
  document.addEventListener('keydown', onKey, true);
  card.addEventListener('click', (e) => {
    const b = e.target.closest('[data-obi]');
    if (!b) return;
    const act = b.dataset.obi;
    if (act === 'next') { if (tour.i < tour.steps.length - 1) show(tour.i + 1); else { stopTour(); check(); } }
    else if (act === 'back') show(Math.max(0, tour.i - 1));
    else { stopTour(); check(); }
  });
  show(0);
}

function show(i) {
  tour.i = i;
  const { t, steps, card } = tour;
  const s = steps[i];
  const last = i === steps.length - 1;
  const el = find(s.el);
  tour.target = el;
  if (el) el.scrollIntoView({ block: 'center', behavior: 'instant' });
  const label = t.gm ? '<span class="obi-gm">GM</span>' : '';
  const count = steps.length > 1 ? `${label}${s.intro ? 'First time' : `${i + (steps[0].intro ? 0 : 1)} of ${steps.length - (steps[0].intro ? 1 : 0)}`}` : label;
  const firstBtn = s.intro ? '<button type="button" class="obi-btn ghost" data-obi="stop">Not now</button>' : i > (steps[0].intro ? 1 : 0) ? '<button type="button" class="obi-btn ghost" data-obi="back">Back</button>' : '<button type="button" class="obi-btn ghost" data-obi="stop">Stop</button>';
  const nextLabel = s.intro ? (steps.length > 1 ? 'Show me' : 'Got it') : last ? 'Done' : 'Next';
  card.innerHTML = `
    <img class="obi-face" src="${ART(s.pose)}" alt="" width="72" height="84">
    <div class="obi-words">
      ${count ? `<p class="obi-count">${count}</p>` : ''}
      <h2 id="obiTitle">${esc(s.title)}</h2>
      <p id="obiText">${esc(s.text)}</p>
    </div>
    ${steps.length > 2 && !s.intro ? `<p class="obi-dots" aria-hidden="true">${steps.filter((x) => !x.intro).map((_, n) => `<i${n === i - (steps[0].intro ? 1 : 0) ? ' class="on"' : ''}></i>`).join('')}</p>` : ''}
    <div class="obi-row">${firstBtn}<button type="button" class="obi-btn" data-obi="next">${nextLabel}</button></div>`;
  place();
  card.querySelector('[data-obi="next"]').focus({ preventScroll: true });
}

// Ring around the thing, card where it doesn't cover it.
function place() {
  if (!tour) return;
  const { ring, card, target } = tour;
  const vh = window.innerHeight;
  if (!target || !target.isConnected) {
    ring.hidden = true;
    tour.shade.classList.add('obi-dim');
    card.style.top = `${Math.max(80, vh / 2 - card.offsetHeight / 2)}px`;
    card.style.bottom = 'auto';
    return;
  }
  tour.shade.classList.remove('obi-dim');
  ring.hidden = false;
  const r = target.getBoundingClientRect();
  const pad = 6;
  const top = Math.max(4, r.top - pad);
  const bottom = Math.min(vh - 4, r.bottom + pad);
  Object.assign(ring.style, { left: `${Math.max(4, r.left - pad)}px`, top: `${top}px`, width: `${Math.min(window.innerWidth - 8, r.width + pad * 2)}px`, height: `${Math.max(0, bottom - top)}px` });
  const ch = card.offsetHeight;
  const below = vh - bottom;
  if (below >= ch + 20) { card.style.top = `${bottom + 12}px`; card.style.bottom = 'auto'; }
  else if (top >= ch + 20) { card.style.top = `${top - ch - 12}px`; card.style.bottom = 'auto'; }
  else { card.style.top = 'auto'; card.style.bottom = 'calc(12px + env(safe-area-inset-bottom))'; }
}

// ---------- Settings card on the Account page ----------
function mountSettings() {
  const page = document.querySelector('#view .journal-page.acct');
  if (!page || location.hash !== '#/account' || page.querySelector('#obiSettings')) return;
  const sec = document.createElement('section');
  sec.className = 'acct-card obi-settings';
  sec.id = 'obiSettings';
  sec.innerHTML = `
    <img src="${ART('wave')}" alt="" width="72" height="86" class="obi-settings-pic">
    <h2>Obi, your guide</h2>
    <p class="acct-small">Obi pops up the first time you open a page. Tap him for a short walk round. GMs also get a note the first time they pick up something a player handed them.</p>
    <label class="obi-switch"><input type="checkbox" id="obiOn" ${prefs.on ? 'checked' : ''}> <span>Show Obi</span></label>
    <p><button type="button" class="btn ghost" id="obiReset">Show me all the tours again</button></p>
    <p class="acct-msg" id="obiMsg" role="status" hidden></p>`;
  page.appendChild(sec);
  const msg = sec.querySelector('#obiMsg');
  const say = (t) => { msg.textContent = t; msg.className = 'acct-msg info'; msg.hidden = false; };
  sec.querySelector('#obiOn').addEventListener('change', (e) => { setOn(e.target.checked); say(e.target.checked ? 'Obi is on.' : 'Obi is off. Switch him back on here any time.'); });
  sec.querySelector('#obiReset').addEventListener('click', () => {
    resetSeen();
    if (!prefs.on) { setOn(true); sec.querySelector('#obiOn').checked = true; }
    say('Done. Obi will show each page’s tour again.');
  });
}

// ---------- Watching the page ----------
let timer = null;
function check() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    mountSettings();
    if (tour) {
      // The page changed under a tour (e.g. it re-drew): follow the thing if it's still there.
      if (tour.target && !tour.target.isConnected) { tour.target = find(tour.steps[tour.i].el); place(); }
      return;
    }
    if (!prefs.on) return hideBadge();
    const t = tourHere();
    if (!t || prefs.seen[t.id]) return hideBadge();
    if (t.gm) startTour(t, { intro: true });
    else showBadge(t);
  }, 450);
}

let started = false;
export function start() {
  if (started) return;
  // Automated browsers (the app's own tests) get no Obi unless a test asks for him, so he never covers a button.
  if (navigator.webdriver && !globalThis.YS_GUIDE) return;
  started = true;
  readLocal();
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('../css/guide.css', import.meta.url).href;
  document.head.appendChild(l);
  const view = document.getElementById('view');
  new MutationObserver(check).observe(view, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-view', 'hidden', 'aria-current'] });
  window.addEventListener('hashchange', () => { stopTour(); hideBadge(); check(); });
  readCloud().finally(check);
}
