// The Hallowed Halls of the Pantheon (3 Dec 2026): the open-air prayer floor of the four forces.
// Four great circles are inlaid in the floor: Order (north), Creation (west), Chaos (south) and Entropy (east).
// Each god has one shrine where its nature falls among the circles: knee-to-hip pedestals with the god's symbol
// on top and the name round the edge, a stone in each ring for the god of that force, the centre for balance and
// a stone outside every circle for the Void.
// Where the shrines stand is open to everyone. A god's name and words come from the database only when the shrine
// is open to all or the player has lit it with the code their GM gave them (supabase/schema.sql). No names, words
// or codes are in this repository. Offerings (candles, incense, gifts) are only for show and stay on this device.
// Loaded only when the Halls are opened.

import * as cloud from '../js/cloud.js';

export const styles = new URL('./hallowed-halls.css', import.meta.url).href;

const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ROOM_ROOT = new URL('./', import.meta.url);
const PENDING = 'ys-pending-shrine';
const PICKED = 'ys-halls-picked';
const OFFER = 'ys-halls-offerings';

// The floor plan (1000 x 1000). Order north, Creation west, Chaos south, Entropy east.
export const RINGS = [
  { force: 'Order', cx: 500, cy: 300 },
  { force: 'Creation', cx: 300, cy: 500 },
  { force: 'Chaos', cx: 500, cy: 700 },
  { force: 'Entropy', cx: 700, cy: 500 },
];
export const RING_R = 290;
const SIZE = { centre: 58, force: 56, void: 46, god: 30 };
const OFFERINGS = [
  ['candle', 'Light a candle', 'Blow out the candle'],
  ['incense', 'Burn incense', 'Let the incense go out'],
  ['gift', 'Leave an offering', 'Take the offering back'],
];

export function artUrl(path) {
  if (!path) return '';
  if (/^(https?:|data:)/.test(path)) return path;
  return new URL(path.replace(/^\/+/, ''), ROOM_ROOT).href;
}

function readOfferings() {
  try {
    return JSON.parse(localStorage.getItem(OFFER) || '{}') || {};
  } catch {
    return {};
  }
}
function writeOfferings(o) {
  try {
    localStorage.setItem(OFFER, JSON.stringify(o));
  } catch {}
}

// Which circles a spot on the floor sits in, in plain words (used when the GM's words don't say).
export function forcesAt(x, y) {
  return RINGS.filter((r) => Math.hypot(x - r.cx, y - r.cy) < RING_R).map((r) => r.force);
}

function kindLine(o) {
  if (o.kind === 'centre') return 'The centre of the floor';
  if (o.kind === 'void') return 'Outside every circle';
  if (o.kind === 'force') return `The ring of ${o.label}`;
  const f = forcesAt(o.x, o.y);
  return f.length ? `A shrine in ${f.join(' and ')}` : 'A shrine';
}

function darkName(o) {
  if (o.kind === 'force') return `The ring of ${o.label}`;
  return 'A dark shrine';
}

export async function render(host, ctx = {}) {
  const fromLink = typeof ctx.param === 'string' && ctx.param.startsWith('shrine:') ? ctx.param.slice(7) : null;
  let user = null;
  if (cloud.configured()) user = await cloud.currentUser().catch(() => null);
  const st = { outline: [], data: {}, picked: null, msg: null, offerings: readOfferings() };
  try {
    st.picked = sessionStorage.getItem(PICKED);
  } catch {}

  host.innerHTML = `
    <header class="room-hero hh-hero">
      <div class="hh-sigil" aria-hidden="true"></div>
      <h1>The Hallowed Halls of the Pantheon</h1>
      <p>The open-air prayer floor at the top of the temple. There are no pews and no set places: walk to your god’s shrine and pray there.</p>
    </header>
    <div class="room-body" id="hhBody"><p class="hh-soft">Climbing the stairs to the pavilion…</p></div>`;
  const body = host.querySelector('#hhBody');

  if (!cloud.configured()) {
    body.innerHTML = '<section class="room-section hh-panel"><p>The Halls need accounts switched on.</p></section>';
    return;
  }

  async function load() {
    st.outline = await cloud.shrineOutline();
    const want = st.outline.filter((o) => o.lit && !st.data[o.id]).map((o) => o.id);
    if (want.length) for (const s of await cloud.shrines(want)) st.data[s.id] = s;
  }

  async function useCode(code, { fromScan = false } = {}) {
    if (!user) {
      try { sessionStorage.setItem(PENDING, code); } catch {}
      st.msg = { kind: 'info', text: 'Sign in and that shrine lights up straight after.' };
      return draw();
    }
    try {
      const was = new Set(st.outline.filter((o) => o.lit).map((o) => o.id));
      const id = await cloud.unlockShrine(code);
      await load();
      st.picked = id;
      const d = st.data[id];
      const name = d?.name || 'A shrine';
      st.msg = { kind: 'info', text: was.has(id) ? `${name}’s shrine was already lit for you.` : `${name}’s shrine is lit.` };
      try { sessionStorage.removeItem(PENDING); } catch {}
    } catch (e) {
      st.msg = { kind: 'error', text: e.message };
    }
    draw(fromScan ? '#hhCard' : '#hhCode');
  }

  try {
    await load();
  } catch (e) {
    body.innerHTML = `<section class="room-section hh-panel"><p class="hh-msg error" role="alert">${esc(e.message)}</p><button class="btn" type="button" id="hhRetry">Try again</button></section>`;
    body.querySelector('#hhRetry').onclick = () => render(host, ctx);
    return;
  }
  if (!st.outline.length) {
    body.innerHTML = '<section class="room-section hh-panel"><p>The shrines haven’t been set out yet.</p></section>';
    return;
  }
  if (!st.outline.some((o) => o.id === st.picked)) st.picked = (st.outline.find((o) => o.kind === 'centre') || st.outline[0]).id;

  function pedestal(o) {
    const d = o.lit ? st.data[o.id] : null;
    const r = SIZE[o.kind] || SIZE.god;
    const off = st.offerings[o.id] || {};
    const name = d ? d.name : darkName(o);
    const label = `${name}. ${o.lit ? kindLine(o) : o.kind === 'force' ? 'Its god is not yet known to you' : 'Not yet lit'}.`;
    const rr = r + 9;
    const art = d?.art ? artUrl(d.art) : '';
    const top = !o.lit
      ? o.kind === 'force'
        ? `<text class="hh-force" y="7">${esc(o.label.toUpperCase())}</text>`
        : '<circle class="hh-wick" r="5"/>'
      : art
        ? `<image href="${esc(art)}" x="${-r}" y="${-r}" width="${2 * r}" height="${2 * r}" clip-path="url(#hhClip-${o.id})" preserveAspectRatio="xMidYMid slice"/>`
        : `<circle class="hh-ph" r="${r - 8}"/><text class="hh-phtext" y="5">ART</text>`;
    const offer = [
      off.candle ? `<g class="hh-candle"><rect x="${-r - 4}" y="-14" width="7" height="16" rx="2"/><path class="hh-flame" d="M ${-r - 0.5} -24 q 5 7 0 10 q -5 -3 0 -10z"/></g><g class="hh-candle"><rect x="${r - 3}" y="-14" width="7" height="16" rx="2"/><path class="hh-flame" d="M ${r + 0.5} -24 q 5 7 0 10 q -5 -3 0 -10z"/></g>` : '',
      off.incense ? `<g class="hh-incense"><line x1="${-r * 0.55}" y1="${r * 0.9}" x2="${-r * 0.75}" y2="${r * 0.45}"/><path class="hh-smoke" d="M ${-r * 0.75} ${r * 0.45} q -8 -10 0 -18 q 8 -8 0 -18"/></g>` : '',
      off.gift ? `<g class="hh-gift"><circle cx="${r * 0.62}" cy="${r * 0.72}" r="7"/><circle cx="${r * 0.82}" cy="${r * 0.55}" r="5"/></g>` : '',
    ].join('');
    return `
      <g class="hh-shrine hh-${o.kind} ${o.lit ? 'lit' : 'dark'} ${o.id === st.picked ? 'picked' : ''}" transform="translate(${o.x} ${o.y})"
         data-id="${esc(o.id)}" tabindex="0" role="button" aria-label="${esc(label)}" aria-pressed="${o.id === st.picked}">
        <clipPath id="hhClip-${esc(o.id)}"><circle r="${r}"/></clipPath>
        <path id="hhRim-${esc(o.id)}" fill="none" d="M ${-rr} 0 a ${rr} ${rr} 0 1 1 ${2 * rr} 0 a ${rr} ${rr} 0 1 1 ${-2 * rr} 0"/>
        <circle class="hh-hit" r="${r + 22}"/>
        <circle class="hh-glow" r="${r + 26}"/>
        <circle class="hh-plinth" r="${r + 17}"/>
        <circle class="hh-top" r="${r}"/>
        ${top}
        ${d ? `<text class="hh-rimtext"><textPath href="#hhRim-${esc(o.id)}" startOffset="25%">${esc(d.name.toUpperCase())}</textPath></text>` : ''}
        ${offer}
      </g>`;
  }

  function floor() {
    return `
      <svg class="hh-floor" viewBox="0 0 1000 1000" role="group" aria-label="The prayer floor: four great circles, Order to the north, Creation to the west, Chaos to the south and Entropy to the east, with a shrine for each god">
        <defs>
          <radialGradient id="hhStone" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#e9dcc0"/><stop offset="1" stop-color="#bba98a"/></radialGradient>
        </defs>
        <rect class="hh-flags" width="1000" height="1000" rx="18"/>
        ${RINGS.map((r) => `<circle class="hh-ring" cx="${r.cx}" cy="${r.cy}" r="${RING_R}"/>`).join('')}
        ${st.outline.map(pedestal).join('')}
      </svg>`;
  }

  function list(arr) {
    return arr?.length ? arr : [];
  }

  function card(o) {
    const d = o.lit ? st.data[o.id] : null;
    if (!d) {
      return `
        <article class="hh-card hh-card-dark" id="hhCard" tabindex="-1" aria-labelledby="hhCardH">
          <p class="hh-kind">${esc(o.kind === 'force' ? `The ring of ${o.label}` : kindLine(o))}</p>
          <h2 id="hhCardH">${esc(darkName(o))}</h2>
          <p>${o.kind === 'force'
            ? `The great stone of ${esc(o.label)} is carved with a symbol you can’t yet read. Your GM will give you its code when you learn the name of the god who holds it.`
            : 'The candles here are cold and the symbol on top is worn smooth. Your GM will give you this shrine’s code when you discover its god.'}</p>
        </article>`;
    }
    const w = d.words || {};
    const rules = list(w.rules);
    const prayer = list(w.prayer);
    const off = st.offerings[o.id] || {};
    const fields = [
      ['Sphere', w.sphere],
      ['Place on the floor', w.place || kindLine(o)],
      ['Symbol', w.symbol],
      ['Nature', w.nature],
      ['Followers', w.followers],
    ].filter(([, v]) => v);
    return `
      <article class="hh-card" id="hhCard" tabindex="-1" aria-labelledby="hhCardH">
        <div class="hh-sym">${d.art
          ? `<img src="${esc(artUrl(d.art))}" alt="${esc(`${d.name}’s symbol`)}" width="180" height="180" loading="lazy">`
          : `<div class="art-ph" role="img" aria-label="${esc(d.name)} symbol placeholder"><span>ART PLACEHOLDER</span><small>${esc(w.symbol || d.name)}</small></div>`}</div>
        <p class="hh-kind">${esc(kindLine(o))}</p>
        <h2 id="hhCardH">${esc(d.name)}</h2>
        ${d.title ? `<p class="hh-title">${esc(d.title)}</p>` : ''}
        <dl class="hh-fields">${fields.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        ${w.teaching ? `<blockquote class="hh-teaching"><p>${esc(w.teaching)}</p></blockquote>` : ''}
        ${rules.length ? `<h3>Followers’ rules</h3><ol class="hh-rules">${rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ol>` : ''}
        ${prayer.length ? `<h3>${esc(w.prayerTitle || 'A prayer')}</h3><div class="hh-prayer">${prayer.map((l) => `<p>${esc(l)}</p>`).join('')}</div>` : ''}
        <div class="hh-offer">
          <h3>At the shrine</h3>
          <div class="hh-row">
            ${OFFERINGS.map(([k, on, offTxt]) => `<button type="button" class="btn ghost small" data-offer="${k}" aria-pressed="${Boolean(off[k])}">${off[k] ? offTxt : on}</button>`).join('')}
          </div>
          <p class="hh-soft">Offerings are just for you, kept on this phone or computer. They don’t change anything in the game.</p>
        </div>
      </article>`;
  }

  function codeBox() {
    if (!user) {
      return `
        <section class="room-section hh-panel hh-code">
          <h2>Light a shrine</h2>
          <p>When you discover a god, your GM gives you a code or a QR to scan. <a href="#/account">Sign in</a> to light shrines.</p>
        </section>`;
    }
    return `
      <section class="room-section hh-panel hh-code">
        <h2>Light a shrine</h2>
        <p>When you discover a god, your GM gives you a code or a QR. Scan it with your phone camera, or type the code here.</p>
        <form id="hhForm" class="hh-inline">
          <label for="hhCode" class="sr">Shrine code</label>
          <input id="hhCode" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="14" placeholder="Code from your GM">
          <button class="btn" type="submit">Light it</button>
        </form>
      </section>`;
  }

  function draw(focusSel) {
    if (!host.isConnected) return;
    const o = st.outline.find((x) => x.id === st.picked) || st.outline[0];
    try { sessionStorage.setItem(PICKED, o.id); } catch {}
    const lit = st.outline.filter((x) => x.lit && st.data[x.id]);
    body.innerHTML = `
      ${st.msg ? `<p class="hh-msg ${st.msg.kind}" ${st.msg.kind === 'error' ? 'role="alert"' : 'role="status"'}>${esc(st.msg.text)}</p>` : ''}
      <section class="hh-floor-wrap" aria-labelledby="hhFloorH">
        <h2 id="hhFloorH" class="sr">The prayer floor</h2>
        <div class="hh-compass" aria-hidden="true"><span>Order · north</span></div>
        ${floor()}
        <div class="hh-compass bottom" aria-hidden="true"><span>Creation · west</span><span>Chaos · south</span><span>Entropy · east</span></div>
        <p class="hh-soft hh-tip">Tap a shrine to walk over to it.</p>
      </section>
      ${card(o)}
      <nav class="room-section hh-panel" aria-label="Shrines you can read">
        <h2>Lit shrines</h2>
        <div class="hh-chips">${lit.map((x) => `<button type="button" class="hh-chip" data-go="${esc(x.id)}" aria-pressed="${x.id === o.id}">${esc(st.data[x.id].name)}</button>`).join('')}</div>
      </nav>
      ${codeBox()}`;
    if (focusSel) body.querySelector(focusSel)?.focus({ preventScroll: focusSel === '#hhCode' });
  }

  function pick(id, focusCard) {
    st.picked = id;
    st.msg = null;
    draw();
    if (focusCard) {
      const c = body.querySelector('#hhCard');
      c?.focus({ preventScroll: true });
      c?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }

  body.addEventListener('click', (e) => {
    const s = e.target.closest('.hh-shrine');
    if (s) return pick(s.dataset.id, true);
    const g = e.target.closest('[data-go]');
    if (g) return pick(g.dataset.go, true);
    const b = e.target.closest('[data-offer]');
    if (b) {
      const k = b.dataset.offer;
      const cur = st.offerings[st.picked] || {};
      st.offerings[st.picked] = { ...cur, [k]: !cur[k] };
      writeOfferings(st.offerings);
      draw(`[data-offer="${k}"]`);
    }
  });
  body.addEventListener('keydown', (e) => {
    const s = e.target.closest?.('.hh-shrine');
    if (s && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      pick(s.dataset.id, true);
    }
  });
  body.addEventListener('submit', (e) => {
    if (e.target.id !== 'hhForm') return;
    e.preventDefault();
    const v = body.querySelector('#hhCode').value.trim();
    if (v) useCode(v);
  });

  let pending = fromLink;
  if (fromLink) history.replaceState(null, '', '#/room/hallowed-halls');
  if (!pending && user) {
    try { pending = sessionStorage.getItem(PENDING); } catch {}
  }
  if (pending) await useCode(pending, { fromScan: true });
  else draw();
}
