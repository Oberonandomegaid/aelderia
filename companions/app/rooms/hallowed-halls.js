// The Hallowed Halls of the Pantheon (3 Dec 2026): the open-air prayer floor of the four forces.
// Four great circles are inlaid in the floor: Order (north), Creation (west), Chaos (south) and Entropy (east).
// Each god has one shrine where its nature falls among the circles: knee-to-hip pedestals with the god's symbol
// on top and the name round the edge, a stone in each ring for the god of that force, the centre for balance and
// a stone outside every circle for the Void.
// The god's name is the code: a player discovers a god by typing its name (or opening a #/shrine/<name> link).
// Where the book's shrines stand is open to everyone. A god's name and words come from the database only when the
// shrine is open to all or the player has discovered it (supabase/schema.sql). No names, words or places are in this
// repository. GMs can make their own gods, place them on the floor and give the name to players at their table.
// Offerings (candles, incense, gifts) are only for show and stay on this device.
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
const SIZE = { centre: 58, force: 56, void: 46, god: 30, custom: 30 };
const OFFERINGS = [
  ['candle', 'Light a candle', 'Blow out the candle'],
  ['incense', 'Burn incense', 'Let the incense go out'],
  ['gift', 'Leave an offering', 'Take the offering back'],
];
// A GM's god: the kind of shrine, and a symbol for its top until real art exists.
export const STYLES = [
  ['pedestal', 'Pedestal', 'Knee-to-hip stone pedestal'],
  ['floor', 'Floor stone', 'A stone set flat in the floor'],
  ['tall', 'Tall shrine', 'A tall carved shrine'],
];
export const SYMBOLS = ['☀', '☾', '★', '✦', '✧', '❖', '✿', '☘', '♆', '⚔', '⚖', '♛', '☉', '◎', '△', '✠'];
// The carved symbol on each great ring stone (author's ruling, 5 Dec 2026). Shown to everyone, before the god is named.
// File names say only the force, never the god: the names are puzzle answers.
export const FORCE_ART = {
  Order: 'halls-art/force-order.jpg',
  Creation: 'halls-art/force-creation.jpg',
  Chaos: 'halls-art/force-chaos.jpg',
  Entropy: 'halls-art/force-entropy.jpg',
};
const nameKey = (n) => String(n || '').replace(/[^A-Za-z]/g, '').toUpperCase();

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

// Which circles a spot on the floor sits in.
export function forcesAt(x, y) {
  return RINGS.filter((r) => Math.hypot(x - r.cx, y - r.cy) < RING_R).map((r) => r.force);
}
function placeWords(x, y) {
  const f = forcesAt(x, y);
  return f.length === 4 ? 'Where all four forces meet' : f.length ? `In ${f.join(' and ')}` : 'Outside every circle, in the Void';
}

function kindLine(o) {
  if (o.kind === 'centre') return 'The centre of the floor';
  if (o.kind === 'void') return 'Outside every circle';
  if (o.kind === 'force') return `The ring of ${o.label}`;
  if (o.kind === 'custom') return o.mine ? 'Your god · placed by you' : 'Placed by your GM';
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
  let profile = null;
  if (cloud.configured()) user = await cloud.currentUser().catch(() => null);
  if (user) profile = await cloud.myProfile().catch(() => null);
  const isGm = profile?.role === 'gm';
  const st = { outline: [], data: {}, custom: [], picked: null, msg: null, offerings: readOfferings(), draft: null, gmMsg: null, placing: false, players: [], finders: {}, revealOpen: null };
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
    st.custom = user ? await cloud.customShrines() : [];
    if (isGm) [st.players, st.finders] = await Promise.all([cloud.tablePlayers().catch(() => []), cloud.customShrineFinders().catch(() => ({}))]);
  }

  // Everything on the floor: the book's shrines, then GMs' gods (yours, or ones you discovered).
  function items() {
    const custom = st.custom
      .filter((c) => !c.archived)
      .map((c) => ({ id: c.id, kind: 'custom', style: c.style, x: c.x, y: c.y, lit: true, mine: c.gm === user?.id, row: c }));
    // The centre, the void and the four ring stones always stand on the floor. Every other god's pedestal
    // appears only once you've discovered that god (typed its name, or your GM revealed it). Author's ruling, 4 Dec 2026.
    return [...st.outline.filter((o) => o.kind !== 'god' || o.lit), ...custom];
  }
  const nameOf = (o) => (o.kind === 'custom' ? o.row.name : st.data[o.id]?.name);

  async function useCode(code, { fromScan = false } = {}) {
    if (!user) {
      try { sessionStorage.setItem(PENDING, code); } catch {}
      try { sessionStorage.setItem('ys-after-sign-in', `#/shrine/${code}`); } catch {}
      st.msg = { kind: 'info', text: 'Sign in and that god is discovered straight after.' };
      return draw();
    }
    try {
      const was = new Set(items().filter((o) => o.lit).map((o) => o.id));
      const id = await cloud.unlockShrine(code);
      await load();
      st.picked = id;
      const o = items().find((x) => x.id === id);
      const name = (o && nameOf(o)) || 'A god';
      st.msg = { kind: 'info', text: was.has(id) ? `You already know ${name}.` : `You have discovered ${name}. Their shrine is lit.` };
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
  if (!st.outline.length && !isGm) {
    body.innerHTML = '<section class="room-section hh-panel"><p>The shrines haven’t been set out yet.</p></section>';
    return;
  }
  if (!items().some((o) => o.id === st.picked)) st.picked = (st.outline.find((o) => o.kind === 'centre') || items()[0])?.id || null;

  function pedestal(o) {
    const d = o.kind === 'custom' ? null : o.lit ? st.data[o.id] : null;
    const name = o.kind === 'custom' ? o.row.name : d ? d.name : darkName(o);
    const r = SIZE[o.kind] || SIZE.god;
    const off = st.offerings[o.id] || {};
    const label = `${name}. ${o.lit ? kindLine(o) : o.kind === 'force' ? 'Its god is not yet known to you' : 'Not yet discovered'}.`;
    const rr = r + 9;
    const art = d?.art ? artUrl(d.art) : o.kind === 'force' ? artUrl(FORCE_ART[o.label]) : '';
    // A ring stone keeps its symbol on show; until its god is named, the rim names only the force.
    const forceDark = o.kind === 'force' && !o.lit;
    const titleRim = o.kind === 'force' && d?.title;
    const rb = rr + 11;
    let top;
    if (o.kind === 'custom') top = `<text class="hh-glyph" y="11">${esc(o.row.symbol || '✦')}</text>`;
    else if (!o.lit && !(forceDark && art)) top = o.kind === 'force' ? `<text class="hh-force" y="7">${esc(o.label.toUpperCase())}</text>` : '<circle class="hh-wick" r="5"/>';
    else if (art) top = `<image href="${esc(art)}" x="${-r}" y="${-r}" width="${2 * r}" height="${2 * r}" clip-path="url(#hhClip-${o.id})" preserveAspectRatio="xMidYMid slice"/>`;
    else top = `<circle class="hh-ph" r="${r - 8}"/><text class="hh-phtext" y="5">ART</text>`;
    const offer = [
      off.candle ? `<g class="hh-candle"><rect x="${-r - 4}" y="-14" width="7" height="16" rx="2"/><path class="hh-flame" d="M ${-r - 0.5} -24 q 5 7 0 10 q -5 -3 0 -10z"/></g><g class="hh-candle"><rect x="${r - 3}" y="-14" width="7" height="16" rx="2"/><path class="hh-flame" d="M ${r + 0.5} -24 q 5 7 0 10 q -5 -3 0 -10z"/></g>` : '',
      off.incense ? `<g class="hh-incense"><line x1="${-r * 0.55}" y1="${r * 0.9}" x2="${-r * 0.75}" y2="${r * 0.45}"/><path class="hh-smoke" d="M ${-r * 0.75} ${r * 0.45} q -8 -10 0 -18 q 8 -8 0 -18"/></g>` : '',
      off.gift ? `<g class="hh-gift"><circle cx="${r * 0.62}" cy="${r * 0.72}" r="7"/><circle cx="${r * 0.82}" cy="${r * 0.55}" r="5"/></g>` : '',
    ].join('');
    const plinth = o.kind === 'custom' && o.style === 'floor' ? '' : `<circle class="hh-plinth" r="${r + (o.style === 'tall' ? 24 : 17)}"/>`;
    const showName = o.kind === 'custom' || d;
    return `
      <g class="hh-shrine hh-${o.kind} ${o.style ? `hh-style-${o.style}` : ''} ${o.mine ? 'hh-mine' : ''} ${o.lit ? 'lit' : 'dark'} ${o.id === st.picked ? 'picked' : ''}" transform="translate(${o.x} ${o.y})"
         data-id="${esc(o.id)}" tabindex="0" role="button" aria-label="${esc(label)}" aria-pressed="${o.id === st.picked}">
        <clipPath id="hhClip-${esc(o.id)}"><circle r="${r}"/></clipPath>
        <path id="hhRim-${esc(o.id)}" fill="none" d="M ${-rr} 0 a ${rr} ${rr} 0 1 1 ${2 * rr} 0 a ${rr} ${rr} 0 1 1 ${-2 * rr} 0"/>
        <circle class="hh-hit" r="${r + 22}"/>
        <circle class="hh-glow" r="${r + 26}"/>
        ${plinth}
        <circle class="hh-top" r="${r}"/>
        ${top}
        ${showName ? `<text class="hh-rimtext"><textPath href="#hhRim-${esc(o.id)}" startOffset="25%">${esc(name.toUpperCase())}</textPath></text>` : ''}
        ${forceDark && art ? `<text class="hh-rimtext hh-force"><textPath href="#hhRim-${esc(o.id)}" startOffset="25%">${esc(o.label.toUpperCase())}</textPath></text>` : ''}
        ${titleRim ? `<path id="hhRimB-${esc(o.id)}" fill="none" d="M ${-rb} 0 a ${rb} ${rb} 0 0 0 ${2 * rb} 0"/><text class="hh-rimtext hh-rimtitle"><textPath href="#hhRimB-${esc(o.id)}" startOffset="50%">${esc(d.title.toUpperCase())}</textPath></text>` : ''}
        ${offer}
      </g>`;
  }

  function floor() {
    const d = st.draft;
    const marker = st.placing || (d && d.x != null)
      ? d && d.x != null
        ? `<g class="hh-marker" transform="translate(${d.x} ${d.y})" aria-hidden="true"><circle r="34"/><text y="11">${esc(d.symbol || '✦')}</text></g>`
        : ''
      : '';
    return `
      <svg class="hh-floor ${st.placing ? 'placing' : ''}" viewBox="0 0 1000 1000" role="group" aria-label="The prayer floor: four great circles, Order to the north, Creation to the west, Chaos to the south and Entropy to the east, with a shrine for each god">
        <defs>
          <radialGradient id="hhStone" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#e9dcc0"/><stop offset="1" stop-color="#bba98a"/></radialGradient>
        </defs>
        <rect class="hh-flags" width="1000" height="1000" rx="18"/>
        ${RINGS.map((r) => `<circle class="hh-ring" cx="${r.cx}" cy="${r.cy}" r="${RING_R}"/>`).join('')}
        ${items().filter((o) => !(d && d.id === o.id)).map(pedestal).join('')}
        ${marker}
      </svg>`;
  }

  const list = (arr) => (Array.isArray(arr) ? arr : []);

  function offerBox(o) {
    const off = st.offerings[o.id] || {};
    return `
      <div class="hh-offer">
        <h3>At the shrine</h3>
        <div class="hh-row">
          ${OFFERINGS.map(([k, on, offTxt]) => `<button type="button" class="btn ghost small" data-offer="${k}" aria-pressed="${Boolean(off[k])}">${off[k] ? offTxt : on}</button>`).join('')}
        </div>
        <p class="hh-soft">Offerings are just for you, kept on this phone or computer. They don’t change anything in the game.</p>
      </div>`;
  }

  function customCard(o) {
    const c = o.row;
    const w = c.words || {};
    const fields = [
      ['What they look after', w.sphere],
      ['Place on the floor', placeWords(c.x, c.y)],
      ['Symbol', w.symbol],
      ['Shrine', (STYLES.find(([k]) => k === c.style) || STYLES[0])[2]],
    ].filter(([, v]) => v);
    return `
      <article class="hh-card" id="hhCard" tabindex="-1" aria-labelledby="hhCardH">
        <div class="hh-sym hh-sym-glyph" aria-hidden="true"><span>${esc(c.symbol || '✦')}</span></div>
        <p class="hh-kind">${esc(kindLine(o))}</p>
        <h2 id="hhCardH">${esc(c.name)}</h2>
        <dl class="hh-fields">${fields.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        ${w.description ? `<div class="hh-desc">${String(w.description).split(/\n+/).map((p) => `<p>${esc(p)}</p>`).join('')}</div>` : ''}
        ${o.mine ? `<p class="hh-soft">Only you can see this until you give its name to players at your table. <button type="button" class="btn ghost small" data-gm-edit="${esc(c.id)}">Change this god</button></p>` : ''}
        ${offerBox(o)}
      </article>`;
  }

  function card(o) {
    if (!o) return '';
    if (o.kind === 'custom') return customCard(o);
    const d = o.lit ? st.data[o.id] : null;
    const forceArt = o.kind === 'force' ? FORCE_ART[o.label] : '';
    if (!d) {
      return `
        <article class="hh-card hh-card-dark" id="hhCard" tabindex="-1" aria-labelledby="hhCardH">
          ${forceArt ? `<div class="hh-sym"><img src="${esc(artUrl(forceArt))}" alt="${esc(`The symbol carved on the great stone of ${o.label}`)}" width="180" height="180" loading="lazy"></div>` : ''}
          <p class="hh-kind">${esc(o.kind === 'force' ? `The ring of ${o.label}` : kindLine(o))}</p>
          <h2 id="hhCardH">${esc(darkName(o))}</h2>
          <p>${o.kind === 'force'
            ? `The great stone of ${esc(o.label)} is carved with this symbol, but the god who holds it is not yet known to you. Learn their name, then type it below.`
            : 'The candles here are cold and the symbol on top is worn smooth. When you learn this god’s name, type it below to light the shrine.'}</p>
        </article>`;
    }
    const w = d.words || {};
    const symArt = d.art || forceArt;
    const rules = list(w.rules);
    const prayer = list(w.prayer);
    const fields = [
      ['Sphere', w.sphere],
      ['Place on the floor', w.place || kindLine(o)],
      ['Symbol', w.symbol],
      ['Nature', w.nature],
      ['Belief', w.belief],
      ['Ideals', w.ideals],
      ['Followers', w.followers],
      ['Worship', w.worship],
    ].filter(([, v]) => v);
    return `
      <article class="hh-card" id="hhCard" tabindex="-1" aria-labelledby="hhCardH">
        <div class="hh-sym">${symArt
          ? `<img src="${esc(artUrl(symArt))}" alt="${esc(`${d.name}’s symbol`)}" width="180" height="180" loading="lazy">`
          : `<div class="art-ph" role="img" aria-label="${esc(d.name)} symbol placeholder"><span>ART PLACEHOLDER</span><small>${esc(w.symbol || d.name)}</small></div>`}</div>
        <p class="hh-kind">${esc(kindLine(o))}</p>
        <h2 id="hhCardH">${esc(d.name)}</h2>
        ${d.title ? `<p class="hh-title">${esc(d.title)}</p>` : ''}
        ${w.motto || w.teaching ? `<blockquote class="hh-teaching"><p>${esc(w.motto || w.teaching)}</p></blockquote>` : ''}
        <dl class="hh-fields">${fields.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        ${rules.length ? `<h3>Followers’ rules</h3><ol class="hh-rules">${rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ol>` : ''}
        ${prayer.length ? `<h3>${esc(w.prayerTitle || 'A prayer')}</h3><div class="hh-prayer">${prayer.map((l) => `<p>${esc(l)}</p>`).join('')}</div>` : ''}
        ${offerBox(o)}
      </article>`;
  }

  function codeBox() {
    if (!user) {
      return `
        <section class="room-section hh-panel hh-code">
          <h2>Discover a god</h2>
          <p>When you learn a god’s name on your adventures, type it here to light their shrine. <a href="#/account">Sign in</a> to discover gods.</p>
        </section>`;
    }
    return `
      <section class="room-section hh-panel hh-code">
        <h2>Discover a god</h2>
        <p>When you learn a god’s name on your adventures, type it here to light their shrine.</p>
        <form id="hhForm" class="hh-inline">
          <label for="hhCode" class="sr">The god’s name</label>
          <input id="hhCode" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="40" placeholder="The god’s name">
          <button class="btn" type="submit">Discover</button>
        </form>
      </section>`;
  }

  // ---------- GM: your own gods ----------
  const has = (c, pid) => (st.finders[c.id] || []).includes(pid);
  function whoHas(c) {
    const n = st.players.filter((p) => has(c, p.id)).length;
    return n ? `revealed to ${n} of ${st.players.length}` : 'not revealed yet';
  }
  function revealPanel(c) {
    if (!st.players.length) return '<div class="hh-reveal"><p class="hh-soft">No players at your table yet. Show your table code in the Library (Annals of History).</p></div>';
    return `<div class="hh-reveal"><ul class="hh-people">${st.players
      .map((p) => {
        const on = has(c, p.id);
        return `<li><span><b>${esc(p.display_name || 'A player')}</b><small>${on ? 'Has discovered this god' : 'Not yet'}</small></span>
          <button type="button" class="btn ${on ? 'ghost' : ''} small" data-gm-reveal="${esc(c.id)}" data-player="${esc(p.id)}" aria-pressed="${on}">${on ? 'Hide again' : 'Reveal'}</button></li>`;
      })
      .join('')}</ul>
      <button type="button" class="btn small" data-gm-reveal-all="${esc(c.id)}">Reveal to everyone at the table</button></div>`;
  }
  function gmBox() {
    if (!isGm) return '';
    const mine = st.custom.filter((c) => c.gm === user.id);
    const live = mine.filter((c) => !c.archived);
    const away = mine.filter((c) => c.archived);
    const d = st.draft;
    const form = d
      ? `
        <form id="hhGmForm" class="hh-gm-form">
          <h3>${d.id ? `Change ${esc(d.name || 'this god')}` : 'Make a god'}</h3>
          <label for="hhGName">Name (this is what players type to discover it)</label>
          <input id="hhGName" maxlength="40" required value="${esc(d.name)}" placeholder="e.g. a name from your world">
          <label for="hhGSphere">What they look after</label>
          <input id="hhGSphere" maxlength="200" value="${esc(d.words.sphere || '')}" placeholder="e.g. lost travellers and crossroads">
          <label for="hhGDesc">Description</label>
          <textarea id="hhGDesc" rows="4" maxlength="2000" placeholder="What they are like, what their followers do…">${esc(d.words.description || '')}</textarea>
          <fieldset class="hh-glyphs"><legend>Symbol on top of the shrine</legend>
            ${SYMBOLS.map((g) => `<label><input type="radio" name="hhGGlyph" value="${g}" ${d.symbol === g ? 'checked' : ''}><span>${g}</span></label>`).join('')}
          </fieldset>
          <label for="hhGSymbol">The symbol in words (optional)</label>
          <input id="hhGSymbol" maxlength="200" value="${esc(d.words.symbol || '')}" placeholder="e.g. a key inside a closed eye">
          <fieldset class="hh-styles"><legend>Kind of shrine</legend>
            ${STYLES.map(([k, l, help]) => `<label><input type="radio" name="hhGStyle" value="${k}" ${d.style === k ? 'checked' : ''}> <b>${l}</b> <span class="hh-soft">${help}</span></label>`).join('')}
          </fieldset>
          <div class="hh-place">
            <b>Where it stands</b>
            <p class="hh-soft" id="hhGPlaceTxt">${d.x != null ? `${esc(placeWords(d.x, d.y))}. Tap “Move it” to choose again.` : 'Not placed yet.'}</p>
            <button type="button" class="btn ghost small" data-gm="place">${st.placing ? 'Tap the floor above…' : d.x != null ? 'Move it' : 'Place it on the floor'}</button>
          </div>
          ${st.gmMsg ? `<p class="hh-msg ${st.gmMsg.kind}" ${st.gmMsg.kind === 'error' ? 'role="alert"' : 'role="status"'}>${esc(st.gmMsg.text)}</p>` : ''}
          <div class="hh-row">
            <button class="btn" type="submit">${d.id ? 'Save changes' : 'Add to the Pantheon'}</button>
            <button class="btn ghost" type="button" data-gm="cancel">Cancel</button>
          </div>
        </form>`
      : `${st.gmMsg ? `<p class="hh-msg ${st.gmMsg.kind}" role="status">${esc(st.gmMsg.text)}</p>` : ''}<p><button type="button" class="btn" data-gm="new">Make a god</button></p>`;
    return `
      <section class="room-section hh-panel hh-gm" aria-labelledby="hhGmH">
        <h2 id="hhGmH">Your gods (GM)</h2>
        <p>Make a god of your own and set it on the floor. Then reveal it to players at your table, or give them its name to type in.</p>
        ${live.length ? `<ul class="hh-gm-list">${live.map((c) => `<li><span class="hh-gm-glyph" aria-hidden="true">${esc(c.symbol || '✦')}</span><b>${esc(c.name)}</b><span class="hh-soft">${esc(placeWords(c.x, c.y))} · ${esc(whoHas(c))}</span><span class="hh-row"><button type="button" class="btn small" data-gm-open="${esc(c.id)}" aria-expanded="${st.revealOpen === c.id}">${st.revealOpen === c.id ? 'Done choosing' : 'Reveal to players'}</button><button type="button" class="btn ghost small" data-gm-edit="${esc(c.id)}">Change</button><button type="button" class="btn ghost small" data-gm-away="${esc(c.id)}">Put away</button></span>${st.revealOpen === c.id ? revealPanel(c) : ''}</li>`).join('')}</ul>` : '<p class="hh-soft">You haven’t made any gods yet.</p>'}
        ${away.length ? `<details><summary>Put away (${away.length})</summary><ul class="hh-gm-list">${away.map((c) => `<li><b>${esc(c.name)}</b><button type="button" class="btn ghost small" data-gm-back="${esc(c.id)}">Bring back</button></li>`).join('')}</ul></details>` : ''}
        ${form}
      </section>`;
  }

  function readDraft() {
    const d = st.draft;
    if (!d) return;
    const f = body.querySelector('#hhGmForm');
    if (!f) return;
    d.name = f.querySelector('#hhGName').value;
    d.words = {
      ...d.words,
      sphere: f.querySelector('#hhGSphere').value.trim(),
      description: f.querySelector('#hhGDesc').value.trim(),
      symbol: f.querySelector('#hhGSymbol').value.trim(),
    };
    d.symbol = f.querySelector('input[name="hhGGlyph"]:checked')?.value || d.symbol;
    d.style = f.querySelector('input[name="hhGStyle"]:checked')?.value || d.style;
  }

  function draw(focusSel) {
    if (!host.isConnected) return;
    const all = items();
    const o = all.find((x) => x.id === st.picked) || all[0];
    if (o) try { sessionStorage.setItem(PICKED, o.id); } catch {}
    const lit = all.filter((x) => x.lit && nameOf(x));
    body.innerHTML = `
      ${st.msg ? `<p class="hh-msg ${st.msg.kind}" ${st.msg.kind === 'error' ? 'role="alert"' : 'role="status"'}>${esc(st.msg.text)}</p>` : ''}
      <section class="hh-floor-wrap" aria-labelledby="hhFloorH">
        <h2 id="hhFloorH" class="sr">The prayer floor</h2>
        <div class="hh-compass" aria-hidden="true"><span>Order · north</span></div>
        ${floor()}
        <div class="hh-compass bottom" aria-hidden="true"><span>Creation · west</span><span>Chaos · south</span><span>Entropy · east</span></div>
        <p class="hh-soft hh-tip" ${st.placing ? 'role="status"' : ''}>${st.placing ? 'Tap the spot on the floor where your god’s shrine should stand.' : 'Tap a shrine to walk over to it.'}</p>
      </section>
      ${card(o)}
      <nav class="room-section hh-panel" aria-label="Gods you know">
        <h2>Gods you know</h2>
        <div class="hh-chips">${lit.map((x) => `<button type="button" class="hh-chip" data-go="${esc(x.id)}" aria-pressed="${x.id === o?.id}">${esc(nameOf(x))}</button>`).join('')}</div>
      </nav>
      ${codeBox()}
      ${gmBox()}`;
    if (focusSel) body.querySelector(focusSel)?.focus({ preventScroll: focusSel === '#hhCode' });
  }

  function pick(id, focusCard) {
    st.picked = id;
    st.msg = null;
    readDraft();
    draw();
    if (focusCard) {
      const c = body.querySelector('#hhCard');
      c?.focus({ preventScroll: true });
      c?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }

  function floorPoint(e) {
    const svg = body.querySelector('.hh-floor');
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { x: Math.round(Math.min(960, Math.max(40, p.x))), y: Math.round(Math.min(960, Math.max(40, p.y))) };
  }

  function placeAt(p) {
    const clash = items().find((o) => o.id !== st.draft.id && Math.hypot(o.x - p.x, o.y - p.y) < (SIZE[o.kind] || 30) + 17 + 47);
    if (clash) {
      st.gmMsg = { kind: 'error', text: 'That spot is too close to another shrine. Tap a clearer spot.' };
      draw();
      return;
    }
    st.draft.x = p.x;
    st.draft.y = p.y;
    st.placing = false;
    st.gmMsg = { kind: 'info', text: `Placed: ${placeWords(p.x, p.y)}.` };
    draw('[data-gm="place"]');
  }

  body.addEventListener('click', async (e) => {
    if (st.placing && e.target.closest('.hh-floor')) {
      readDraft();
      return placeAt(floorPoint(e));
    }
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
      readDraft();
      return draw(`[data-offer="${k}"]`);
    }
    const gm = e.target.closest('[data-gm]');
    if (gm) {
      const act = gm.dataset.gm;
      if (act === 'new') {
        st.draft = { id: null, name: '', style: 'pedestal', symbol: SYMBOLS[3], words: {}, x: null, y: null };
        st.gmMsg = null;
        return draw('#hhGName');
      }
      if (act === 'cancel') {
        st.draft = null;
        st.placing = false;
        st.gmMsg = null;
        return draw('[data-gm="new"]');
      }
      if (act === 'place') {
        readDraft();
        st.placing = !st.placing;
        st.gmMsg = null;
        draw('[data-gm="place"]');
        if (st.placing) body.querySelector('.hh-floor')?.scrollIntoView({ block: 'center', behavior: 'auto' });
        return;
      }
    }
    const op = e.target.closest('[data-gm-open]');
    if (op) {
      const id = op.dataset.gmOpen;
      st.revealOpen = st.revealOpen === id ? null : id;
      st.gmMsg = null;
      if (st.revealOpen) {
        try { [st.players, st.finders] = await Promise.all([cloud.tablePlayers(), cloud.customShrineFinders()]); } catch (err) { st.gmMsg = { kind: 'error', text: err.message }; }
      }
      readDraft();
      return draw(`[data-gm-open="${id}"]`);
    }
    const rv = e.target.closest('[data-gm-reveal],[data-gm-reveal-all]');
    if (rv) {
      const id = rv.dataset.gmReveal || rv.dataset.gmRevealAll;
      const c = st.custom.find((x) => x.id === id);
      const targets = rv.dataset.gmRevealAll
        ? st.players.filter((p) => !has(c, p.id)).map((p) => [p.id, true])
        : [[rv.dataset.player, rv.getAttribute('aria-pressed') !== 'true']];
      rv.disabled = true;
      try {
        for (const [pid, on] of targets) await cloud.revealCustomShrine(id, pid, on);
        st.finders = await cloud.customShrineFinders();
        st.gmMsg = { kind: 'info', text: rv.dataset.gmRevealAll ? (targets.length ? `${c.name} revealed to ${targets.length} more.` : 'Everyone at the table already has this god.') : targets[0][1] ? `${c.name} revealed. Their shrine lights up for that player.` : `${c.name} hidden again from that player.` };
      } catch (err) {
        st.gmMsg = { kind: 'error', text: err.message };
      }
      readDraft();
      return draw(rv.dataset.gmRevealAll ? `[data-gm-reveal-all="${id}"]` : `[data-gm-reveal="${id}"][data-player="${rv.dataset.player}"]`);
    }
    const ed = e.target.closest('[data-gm-edit]');
    if (ed) {
      const c = st.custom.find((x) => x.id === ed.dataset.gmEdit);
      if (!c) return;
      st.draft = { id: c.id, name: c.name, style: c.style, symbol: c.symbol, words: { ...(c.words || {}) }, x: c.x, y: c.y };
      st.gmMsg = null;
      draw('#hhGName');
      body.querySelector('#hhGmForm')?.scrollIntoView({ block: 'start', behavior: 'auto' });
      return;
    }
    const away = e.target.closest('[data-gm-away],[data-gm-back]');
    if (away) {
      const id = away.dataset.gmAway || away.dataset.gmBack;
      try {
        await cloud.archiveCustomShrine(id, Boolean(away.dataset.gmAway));
        await load();
        st.gmMsg = { kind: 'info', text: away.dataset.gmAway ? 'Put away. Players no longer see it; nothing is lost.' : 'Back on the floor.' };
      } catch (err) {
        st.gmMsg = { kind: 'error', text: err.message };
      }
      readDraft();
      draw('#hhGmH');
    }
  });
  // Gods revealed by your GM (or players joining your table, for a GM) show up without reopening the Halls.
  if (user) {
    const recheck = async () => {
      if (!host.isConnected) { clearInterval(poll); document.removeEventListener('visibilitychange', onVisible); return; }
      if (document.visibilityState !== 'visible' || st.draft || st.placing) return;
      try {
        const before = new Set(st.custom.filter((c) => !c.archived).map((c) => c.id));
        const [custom, players, finders] = await Promise.all([
          cloud.customShrines(),
          isGm ? cloud.tablePlayers().catch(() => st.players) : Promise.resolve(st.players),
          isGm ? cloud.customShrineFinders().catch(() => st.finders) : Promise.resolve(st.finders),
        ]);
        const live = custom.filter((c) => !c.archived);
        const fresh = live.filter((c) => !before.has(c.id) && c.gm !== user.id);
        const changed = live.length !== before.size || fresh.length || JSON.stringify(players.map((p) => p.id)) !== JSON.stringify(st.players.map((p) => p.id)) || JSON.stringify(finders) !== JSON.stringify(st.finders);
        if (!changed) return;
        st.custom = custom;
        st.players = players;
        st.finders = finders;
        if (fresh.length) {
          st.picked = fresh[0].id;
          st.msg = { kind: 'info', text: `Your GM has revealed ${fresh.map((c) => c.name).join(' and ')}. ${fresh.length > 1 ? 'Their shrines are' : 'Their shrine is'} lit.` };
        }
        draw();
      } catch {}
    };
    const poll = setInterval(recheck, 6000);
    const onVisible = () => { if (document.visibilityState === 'visible') recheck(); };
    document.addEventListener('visibilitychange', onVisible);
  }

  body.addEventListener('keydown', (e) => {
    const s = e.target.closest?.('.hh-shrine');
    if (s && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      pick(s.dataset.id, true);
    }
  });
  body.addEventListener('submit', async (e) => {
    if (e.target.id === 'hhForm') {
      e.preventDefault();
      const v = body.querySelector('#hhCode').value.trim();
      if (v) useCode(v);
      return;
    }
    if (e.target.id === 'hhGmForm') {
      e.preventDefault();
      readDraft();
      const d = st.draft;
      if (nameKey(d.name).length < 2) {
        st.gmMsg = { kind: 'error', text: 'Give the god a name of at least two letters.' };
        return draw('#hhGName');
      }
      if (d.x == null) {
        st.gmMsg = { kind: 'error', text: 'Place it on the floor first.' };
        return draw('[data-gm="place"]');
      }
      try {
        const words = Object.fromEntries(Object.entries(d.words).filter(([, v]) => v));
        const saved = await cloud.saveCustomShrine({ id: d.id, name: d.name, style: d.style, x: d.x, y: d.y, symbol: d.symbol, words });
        await load();
        st.draft = null;
        st.placing = false;
        st.picked = saved.id;
        st.gmMsg = { kind: 'info', text: `${saved.name} stands in the Halls. Give players at your table the name “${saved.name}” to let them discover it.` };
        draw('#hhGmH');
      } catch (err) {
        st.gmMsg = { kind: 'error', text: /custom_shrines_gm_name|duplicate/i.test(err.message) ? 'You already have a god with that name.' : err.message };
        draw('#hhGName');
      }
    }
  });

  let pending = fromLink;
  if (fromLink) history.replaceState(null, '', '#/room/hallowed-halls');
  if (!pending && user) {
    try { pending = sessionStorage.getItem(PENDING); } catch {}
  }
  if (pending) await useCode(pending, { fromScan: true });
  else draw();
}
