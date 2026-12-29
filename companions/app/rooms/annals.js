// The Library (3 Dec 2026): Annals of History, Personal Diary and Publications (rooms/library.js).
// It keeps the room id "annals", so every scan code and saved link still opens it, on the Annals.
// Annals of History. Two parts:
//  * The History of Aelderia (rooms/annals-history.js): a book of blurred pages, one per adventure,
//    each filled in by scanning the code at the end of that adventure.
//  * From your GM: lore and history the GM reveals to players at their table.
// The GM writes entries; each stays sealed until the GM reveals it to chosen players.
// A revealed entry arrives face down and the player taps it to turn it over.
// Who can read what is enforced by the database (supabase/schema.sql), not just this file.
// No lore is written in this file. History pages come from the database; GM entries from the GM.

import * as cloud from '../js/cloud.js';

export const styles = new URL('./annals.css', import.meta.url).href;
const qrStyles = new URL('../css/account.css', import.meta.url).href;

const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nameOf = (p) => (p?.display_name ? p.display_name : 'Unnamed');
const KINDS = { discovery: 'Discovery', history: 'Historical reveal' };
const dateText = (iso) => {
  try {
    return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return '';
  }
};

// One lore entry as a shared card record.
export function loreRecord(e) {
  const fields = [];
  if (e.gm) fields.push({ label: 'Revealed by', value: nameOf(e.gm) });
  if (e.revealed_at) fields.push({ label: 'Revealed', value: dateText(e.revealed_at) });
  return {
    id: e.id,
    kind: KINDS[e.kind] || KINDS.discovery,
    title: e.title,
    subtitle: e.era || '',
    artLabel: 'Lore art',
    fields,
    text: e.body,
  };
}

function useCss(href) {
  if (document.querySelector(`link[data-room-css="${href}"]`)) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = href;
  l.dataset.roomCss = href;
  document.head.appendChild(l);
}

const SECTIONS = [
  ['annals', 'Annals of History', 'The lore and history your adventures uncover.'],
  ['diary', 'Personal Diary', 'Your own notes, kept for you.'],
  ['pubs', 'Publications', 'Your Oberon & Omega books and adventures.'],
];
const SECTION = 'ys-library-section';

export async function render(host, ctx) {
  const scanCode = typeof ctx.param === 'string' && ctx.param.startsWith('scan:') ? ctx.param.slice(5) : null;
  let bookCode = typeof ctx.param === 'string' && ctx.param.startsWith('book:') ? ctx.param.slice(5) : null;
  let section = 'annals';
  try {
    if (!scanCode) section = sessionStorage.getItem(SECTION) || 'annals';
  } catch {}
  if (bookCode) section = 'pubs';
  if (!SECTIONS.some(([id]) => id === section)) section = 'annals';
  host.innerHTML = `
    <header class="room-hero">
      <img class="an-hero-pic" src="${new URL('../art/backgrounds/lib-hero.webp', import.meta.url).href}" alt="" aria-hidden="true">
      <h1>Library</h1>
      <p id="libLine"></p>
    </header>
    <div class="room-body">
      <nav class="lib-sections" aria-label="Library">
        ${SECTIONS.map(([id, label]) => `<button type="button" data-section="${id}">${label}</button>`).join('')}
      </nav>
      <div id="libPart"></div>
    </div>`;
  const show = async (id, focus) => {
    section = id;
    try { sessionStorage.setItem(SECTION, id); } catch {}
    host.querySelectorAll('[data-section]').forEach((b) => b.setAttribute('aria-current', String(b.dataset.section === id)));
    host.querySelector('#libLine').textContent = SECTIONS.find(([s]) => s === id)[2];
    const old = host.querySelector('#libPart');
    const part = old.cloneNode(false); // a clean part, without the last section's listeners
    old.replaceWith(part);
    if (id === 'annals') await renderAnnals(part, ctx, scanCode);
    else {
      const lib = await import('./library.js');
      if (id === 'diary') await lib.renderDiary(part, { cloud });
      else {
        const code = bookCode;
        bookCode = null;
        if (code) history.replaceState(null, '', '#/room/annals');
        await lib.renderPublications(part, { cloud, code });
      }
    }
    if (focus) host.querySelector(`[data-section="${id}"]`)?.focus();
  };
  host.querySelector('.lib-sections').addEventListener('click', (e) => {
    const b = e.target.closest('[data-section]');
    if (b && b.dataset.section !== section) show(b.dataset.section, true);
  });
  await show(section, false);
}

const TAB = 'ys-annals-tab';

async function renderAnnals(host, ctx, scanCode) {
  const { card, sample } = ctx;
  let user = null;
  if (cloud.configured()) user = await cloud.currentUser().catch(() => null);
  let tab = 'history';
  try {
    if (!scanCode) tab = sessionStorage.getItem(TAB) || 'history';
  } catch {}
  host.innerHTML = `
    <div>
      <h2 class="lib-part-title">Annals of History</h2>
      <nav class="an-tabs" role="tablist" aria-label="Annals">
        <button type="button" role="tab" id="anTab-history" aria-controls="anPanel" data-tab="history">History of Aelderia</button>
        <button type="button" role="tab" id="anTab-gm" aria-controls="anPanel" data-tab="gm">From your GM</button>
      </nav>
      <div id="anPanel" class="an-panel" role="tabpanel"></div>
    </div>`;
  const show = async (t, focus) => {
    tab = t;
    try { sessionStorage.setItem(TAB, t); } catch {}
    host.querySelectorAll('[data-tab]').forEach((b) => {
      b.setAttribute('aria-selected', String(b.dataset.tab === t));
      b.tabIndex = b.dataset.tab === t ? 0 : -1;
    });
    const panel = host.querySelector('#anPanel');
    const fresh = panel.cloneNode(false); // a clean panel, without the last tab's listeners
    fresh.setAttribute('aria-labelledby', `anTab-${t}`);
    panel.replaceWith(fresh);
    if (t === 'history') {
      if (!cloud.configured()) renderSignedOut(fresh, card, sample);
      else if (typeof cloud.historyOutline !== 'function') fresh.innerHTML = updatedHTML();
      else {
        const { renderHistory } = await import('./annals-history.js');
        await renderHistory(fresh, { user, scanCode: focus === 'scan' ? scanCode : null });
      }
    } else {
      await gmPart(fresh, ctx, user);
    }
    if (focus === true) host.querySelector(`[data-tab="${t}"]`)?.focus();
    if (scanCode && focus === 'scan') history.replaceState(null, '', '#/room/annals');
  };
  host.querySelector('.an-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b && b.dataset.tab !== tab) show(b.dataset.tab, true);
  });
  host.querySelector('.an-tabs').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    show(tab === 'history' ? 'gm' : 'history', true);
  });
  await show(tab, scanCode ? 'scan' : false);
}

const updatedHTML = () => `<section class="room-section"><h2>The app was just updated</h2>
  <p>Reload once to finish the update. Nothing you’ve saved is lost.</p>
  <button class="btn" type="button" onclick="location.reload()">Reload now</button></section>`;

// "From your GM": the GM writes and reveals; players turn cards over.
async function gmPart(host, ctx, user) {
  const { card, sample } = ctx;
  if (!user) return renderSignedOut(host, card, sample);

  // A phone that had the app open before an update can still hold the older accounts code.
  if (typeof cloud.saveLore !== 'function' || typeof cloud.revealedLore !== 'function') {
    host.innerHTML = updatedHTML();
    return;
  }
  host.innerHTML = '<p class="an-soft">Opening…</p>';
  let profile;
  try {
    profile = await cloud.myProfile();
  } catch (e) {
    host.innerHTML = `<section class="room-section"><p class="an-msg error" role="alert">${esc(e.message)}</p>
      <button class="btn" type="button" id="anRetry">Try again</button></section>`;
    host.querySelector('#anRetry').onclick = () => gmPart(host, ctx, user);
    return;
  }
  useCss(qrStyles);
  if (profile.role === 'gm') return gmView(host, ctx, profile);
  return playerView(host, ctx, profile);
}

// ---------- Signed out, or accounts not switched on ----------
function renderSignedOut(host, card, sample) {
  const canSignIn = cloud.configured();
  host.innerHTML = `
    <div class="an-sub">
      <section class="room-section">
        <h2>Sealed by your GM</h2>
        <p>When your GM reveals a piece of lore, it arrives face down. Tap it to turn it over.</p>
        <div id="anReveal">${card.revealCardHTML(sample.SAMPLE_DISCOVERY)}</div>
      </section>
      <section class="room-section">
        <h2>Your Annals</h2>
        ${
          canSignIn
            ? `<p>Sign in to join your GM’s table. Everything your GM reveals to you is kept here, in the order you found it.</p>
               <p><a class="btn" href="#/account">Sign in or make an account</a></p>`
            : '<p>Once accounts are switched on, your GM can reveal lore to you here.</p>'
        }
      </section>
    </div>`;
  card.wireReveals(host);
}

// ---------- Player ----------
async function playerView(host, ctx, profile) {
  const { card } = ctx;
  const st = { filter: 'all', lore: [], tables: [], msg: null, joinMsg: null };

  async function load() {
    [st.lore, st.tables] = await Promise.all([cloud.revealedLore(), cloud.myTables()]);
  }

  function draw(focusSel) {
    const sealed = st.lore.filter((e) => !e.flipped);
    const read = st.lore.filter((e) => e.flipped && (st.filter === 'all' || e.kind === st.filter));
    const readAll = st.lore.filter((e) => e.flipped);
    const count = (k) => readAll.filter((e) => k === 'all' || e.kind === k).length;
    host.innerHTML = `
      <div class="an-sub">
        ${st.msg ? `<p class="an-msg ${st.msg.kind}" ${st.msg.kind === 'error' ? 'role="alert"' : ''}>${esc(st.msg.text)}</p>` : ''}
        ${
          sealed.length
            ? `<section class="room-section an-new" aria-labelledby="anNewH">
                <h2 id="anNewH">New from your GM</h2>
                <p>${sealed.length === 1 ? 'One sealed entry is waiting.' : `${sealed.length} sealed entries are waiting.`} Tap a card to turn it over.</p>
                <div class="an-sealed">${sealed
                  .map((e) => `<div data-lore="${e.id}">${card.revealCardHTML(loreRecord(e))}</div>`)
                  .join('')}</div>
              </section>`
            : ''
        }
        <section class="room-section" aria-labelledby="anReadH">
          <h2 id="anReadH">Your Annals</h2>
          ${
            readAll.length
              ? `<div class="an-filter" role="group" aria-label="Show">
                  ${['all', 'discovery', 'history']
                    .map(
                      (k) =>
                        `<button type="button" data-filter="${k}" aria-pressed="${st.filter === k}">${k === 'all' ? 'All' : k === 'discovery' ? 'Discoveries' : 'History'} <span>${count(k)}</span></button>`
                    )
                    .join('')}
                </div>
                ${
                  read.length
                    ? `<ol class="an-timeline">${read
                        .map((e) => `<li data-lore-read="${e.id}">${card.cardHTML(loreRecord(e))}</li>`)
                        .join('')}</ol>`
                    : '<p class="an-soft">Nothing of this kind yet.</p>'
                }`
              : `<p class="an-soft">Nothing here yet. When your GM reveals lore to you, it arrives face down above.</p>`
          }
        </section>
        <section class="room-section" aria-labelledby="anTableH">
          <h2 id="anTableH">Your GM’s table</h2>
          ${
            st.tables.length
              ? `<ul class="an-people">${st.tables
                  .map(
                    (g) => `<li><b>${esc(nameOf(g))}</b><button type="button" class="btn ghost small" data-leave="${g.id}">Leave table</button></li>`
                  )
                  .join('')}</ul>`
              : '<p class="an-soft">Not at a table yet. If your GM has linked one of your creatures, you’re already at their table.</p>'
          }
          <p>Got a table code from your GM? Type it here, or scan their QR code with your phone camera.</p>
          <form id="anJoin" class="an-inline">
            <label for="anJoinIn" class="sr">Table code</label>
            <input id="anJoinIn" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="e.g. K7M2QX">
            <button class="btn" type="submit">Join table</button>
          </form>
          ${st.joinMsg ? `<p class="an-msg ${st.joinMsg.kind}" ${st.joinMsg.kind === 'error' ? 'role="alert"' : ''}>${esc(st.joinMsg.text)}</p>` : ''}
          <p class="an-soft">Signed in as ${esc(nameOf(profile))}, playing as a Player. GMs switch role in <a href="#/account">Account</a>.</p>
        </section>
      </div>`;
    card.wireReveals(host);
    if (focusSel) host.querySelector(focusSel)?.focus({ preventScroll: true });
  }

  try {
    await load();
  } catch (e) {
    st.msg = { kind: 'error', text: e.message };
  }
  draw();

  host.addEventListener('click', async (ev) => {
    const back = ev.target.closest('.reveal-back');
    if (back) {
      const id = back.closest('[data-lore]')?.dataset.lore;
      const entry = st.lore.find((e) => e.id === id);
      if (!entry) return;
      entry.flipped = true; // wireReveals has already turned the card over on screen
      cloud.flipLore(id).catch((e) => {
        st.msg = { kind: 'error', text: `Not saved: ${e.message}` };
      });
      return;
    }
    const f = ev.target.closest('[data-filter]');
    if (f) {
      st.filter = f.dataset.filter;
      st.msg = null;
      draw(`[data-filter="${st.filter}"]`);
      return;
    }
    const leave = ev.target.closest('[data-leave]');
    if (leave) {
      if (leave.dataset.confirm !== 'yes') {
        leave.dataset.confirm = 'yes';
        leave.textContent = 'Tap again to leave';
        return;
      }
      try {
        await cloud.leaveTable(leave.dataset.leave, profile.id);
        await load();
        st.joinMsg = { kind: 'info', text: 'You left the table. Lore you already have stays in your Annals.' };
      } catch (e) {
        st.joinMsg = { kind: 'error', text: e.message };
      }
      draw('#anJoinIn');
    }
  });

  // New lore from the GM arrives while this page is open: check every few seconds and when the app comes back.
  const recheck = async () => {
    if (!host.isConnected) return stopWatch();
    if (document.visibilityState !== 'visible') return;
    let lore;
    try { lore = await cloud.revealedLore(); } catch { return; }
    const was = new Set(st.lore.map((e) => e.id));
    const fresh = lore.filter((e) => !was.has(e.id));
    if (!fresh.length && lore.length === st.lore.length) return;
    try { await load(); } catch { return; }
    if (fresh.length) st.msg = { kind: 'info', text: fresh.length === 1 ? 'Your GM has revealed something new.' : `Your GM has revealed ${fresh.length} new things.` };
    draw();
  };
  const poll = setInterval(recheck, 6000);
  const onVisible = () => { if (document.visibilityState === 'visible') recheck(); };
  document.addEventListener('visibilitychange', onVisible);
  function stopWatch() {
    clearInterval(poll);
    document.removeEventListener('visibilitychange', onVisible);
  }

  host.addEventListener('submit', async (ev) => {
    if (ev.target.id !== 'anJoin') return;
    ev.preventDefault();
    const code = host.querySelector('#anJoinIn').value.trim();
    if (!code) {
      st.joinMsg = { kind: 'error', text: 'Type the code first.' };
      return draw('#anJoinIn');
    }
    try {
      const res = await cloud.redeemCode(code);
      await load();
      st.joinMsg =
        res.kind === 'table'
          ? { kind: 'info', text: `You joined ${res.owner_name || 'your GM'}’s table.` }
          : { kind: 'info', text: 'Code used. That was not a table code, so check Account for what it did.' };
    } catch (e) {
      st.joinMsg = { kind: 'error', text: e.message };
    }
    draw('#anJoinIn');
  });
}

// ---------- GM ----------
async function gmView(host, ctx, profile) {
  const { card } = ctx;
  const st = { lore: [], players: [], editing: null, open: null, preview: null, msg: null, writing: false };
  let stopTimer = null;

  async function load() {
    [st.lore, st.players] = await Promise.all([cloud.myLore(), cloud.tablePlayers()]);
  }

  const statusLine = (e) => {
    const shown = e.reveals.filter((r) => r.revealed);
    if (!shown.length) return 'Sealed. No player has it yet.';
    const turned = shown.filter((r) => r.flipped).length;
    return `Revealed to ${shown.length} of ${st.players.length || shown.length}. ${turned} turned it over.`;
  };

  const form = (e) => `
    <form class="an-form" id="anForm" data-id="${e?.id || ''}">
      <p class="an-label" id="anKindLbl">Kind of entry</p>
      <div class="an-seg" role="group" aria-labelledby="anKindLbl">
        ${Object.entries(KINDS)
          .map(([k, label]) => `<button type="button" data-kind="${k}" aria-pressed="${(e?.kind || 'discovery') === k}">${label}</button>`)
          .join('')}
      </div>
      <input type="hidden" name="kind" value="${esc(e?.kind || 'discovery')}">
      <label for="anTitle">Title</label>
      <input id="anTitle" name="title" maxlength="120" required value="${esc(e?.title || '')}">
      <label for="anEra">When in the world <small>(optional)</small></label>
      <input id="anEra" name="era" maxlength="80" value="${esc(e?.era || '')}" placeholder="Your own wording, as players should see it">
      <label for="anBody">What the players learn</label>
      <textarea id="anBody" name="body" rows="6" maxlength="4000">${esc(e?.body || '')}</textarea>
      <p class="an-soft">${e ? 'Players who already have this entry see your changes.' : 'Saved sealed. Nobody sees it until you reveal it.'}</p>
      <div class="an-row">
        <button class="btn" type="submit">${e ? 'Save changes' : 'Save sealed entry'}</button>
        <button class="btn ghost" type="button" data-act="cancel">Cancel</button>
      </div>
    </form>`;

  const revealPanel = (e) => {
    if (!st.players.length)
      return `<div class="an-reveal-panel"><p class="an-soft">No players at your table yet. Show your table code below.</p></div>`;
    return `<div class="an-reveal-panel">
      <ul class="an-people">${st.players
        .map((p) => {
          const r = e.reveals.find((x) => x.player === p.id);
          const on = r?.revealed;
          const state = on ? (r.flipped ? 'Turned over' : 'Waiting to be turned over') : 'Sealed';
          return `<li><span><b>${esc(nameOf(p))}</b><small>${state}</small></span>
            <button type="button" class="btn ${on ? 'ghost' : ''} small" data-act="toggle" data-id="${e.id}" data-player="${p.id}" aria-pressed="${Boolean(on)}">${on ? 'Hide again' : 'Reveal'}</button></li>`;
        })
        .join('')}</ul>
      <button type="button" class="btn small" data-act="all" data-id="${e.id}">Reveal to everyone at the table</button>
    </div>`;
  };

  const entryItem = (e) => `
    <li class="an-entry" data-entry="${e.id}">
      <div class="an-entry-head">
        <span class="an-tag an-${e.kind}">${KINDS[e.kind]}</span>
        <h3>${esc(e.title)}</h3>
        ${e.era ? `<p class="an-era">${esc(e.era)}</p>` : ''}
        <p class="an-soft">${statusLine(e)}</p>
      </div>
      <div class="an-row">
        <button type="button" class="btn small" data-act="reveal" data-id="${e.id}" aria-expanded="${st.open === e.id}">${st.open === e.id ? 'Done choosing' : 'Reveal to players'}</button>
        <button type="button" class="btn ghost small" data-act="preview" data-id="${e.id}" aria-expanded="${st.preview === e.id}">What players see</button>
        <button type="button" class="btn ghost small" data-act="edit" data-id="${e.id}">Edit</button>
        <button type="button" class="btn ghost small" data-act="archive" data-id="${e.id}">Put away</button>
      </div>
      ${st.open === e.id ? revealPanel(e) : ''}
      ${st.preview === e.id ? `<div class="an-preview">${card.cardHTML(loreRecord({ ...e, gm: profile }))}</div>` : ''}
      ${st.editing === e.id ? form(e) : ''}
    </li>`;

  function draw(focusSel) {
    stopTimer?.();
    stopTimer = null;
    host.innerHTML = `
      <div class="an-sub">
        ${st.msg ? `<p class="an-msg ${st.msg.kind}" ${st.msg.kind === 'error' ? 'role="alert"' : ''}>${esc(st.msg.text)}</p>` : ''}
        <section class="room-section" aria-labelledby="anWriteH">
          <h2 id="anWriteH">Write an entry</h2>
          ${st.writing ? form(null) : `<p>Entries stay sealed until you reveal them. You choose which players get each one.</p>
            <button type="button" class="btn" data-act="write">Write a new entry</button>`}
        </section>
        <section class="room-section" aria-labelledby="anListH">
          <h2 id="anListH">Your entries</h2>
          ${st.lore.length ? `<ul class="an-entries">${st.lore.map(entryItem).join('')}</ul>` : '<p class="an-soft">No entries yet.</p>'}
        </section>
        <section class="room-section" aria-labelledby="anTableH">
          <h2 id="anTableH">Your table</h2>
          <p>Players at your table can receive lore. Players whose creature you’ve linked are already here.</p>
          ${
            st.players.length
              ? `<ul class="an-people">${st.players
                  .map(
                    (p) => `<li><span><b>${esc(nameOf(p))}</b><small>${p.seated ? 'Joined with your table code' : 'Through a linked creature'}</small></span>
                    ${p.seated ? `<button type="button" class="btn ghost small" data-act="release" data-player="${p.id}">Release</button>` : ''}</li>`
                  )
                  .join('')}</ul>`
              : '<p class="an-soft">Nobody yet.</p>'
          }
          <button type="button" class="btn ghost" data-act="code">Show my table code</button>
          <div id="anCodeBox"></div>
          <p class="an-soft">Signed in as ${esc(nameOf(profile))}, playing as GM. Switch role in <a href="#/account">Account</a>.</p>
        </section>
      </div>`;
    if (focusSel) host.querySelector(focusSel)?.focus({ preventScroll: true });
  }

  try {
    await load();
  } catch (e) {
    st.msg = { kind: 'error', text: e.message };
  }
  draw();

  const refresh = async (focusSel) => {
    try {
      await load();
    } catch (e) {
      st.msg = { kind: 'error', text: e.message };
    }
    draw(focusSel);
  };

  // Players join from their own phone, so keep the table list fresh: check every few seconds while
  // this page is open (and straight away when the GM comes back to the app), and say who joined.
  const recheck = async () => {
    if (!host.isConnected) return stopWatch();
    if (document.visibilityState !== 'visible') return;
    if (host.querySelector('form#anForm')) return; // don't redraw over a half-written entry
    let players;
    try { players = await cloud.tablePlayers(); } catch { return; }
    const was = new Set(st.players.map((p) => p.id));
    const joined = players.filter((p) => !was.has(p.id));
    if (!joined.length && players.length === st.players.length) return;
    st.players = players;
    if (joined.length) st.msg = { kind: 'info', text: `${joined.map(nameOf).join(' and ')} joined your table.` };
    draw();
  };
  const poll = setInterval(recheck, 5000);
  const onVisible = () => { if (document.visibilityState === 'visible') recheck(); };
  document.addEventListener('visibilitychange', onVisible);
  function stopWatch() {
    clearInterval(poll);
    document.removeEventListener('visibilitychange', onVisible);
  }

  host.addEventListener('click', async (ev) => {
    const kindBtn = ev.target.closest('[data-kind]');
    if (kindBtn) {
      const f = kindBtn.closest('form');
      f.kind.value = kindBtn.dataset.kind;
      f.querySelectorAll('[data-kind]').forEach((b) => b.setAttribute('aria-pressed', String(b === kindBtn)));
      return;
    }
    const b = ev.target.closest('[data-act]');
    if (!b) return;
    const id = b.dataset.id;
    const act = b.dataset.act;
    st.msg = null;
    if (act === 'write') {
      st.writing = true;
      st.editing = null;
      return draw('#anTitle');
    }
    if (act === 'cancel') {
      st.writing = false;
      st.editing = null;
      return draw();
    }
    if (act === 'edit') {
      st.editing = st.editing === id ? null : id;
      st.writing = false;
      return draw(st.editing ? '#anTitle' : `[data-act="edit"][data-id="${id}"]`);
    }
    if (act === 'reveal') {
      st.open = st.open === id ? null : id;
      return draw(`[data-act="reveal"][data-id="${id}"]`);
    }
    if (act === 'preview') {
      st.preview = st.preview === id ? null : id;
      return draw(`[data-act="preview"][data-id="${id}"]`);
    }
    if (act === 'archive') {
      if (b.dataset.confirm !== 'yes') {
        b.dataset.confirm = 'yes';
        b.textContent = 'Tap again to put away';
        return;
      }
      try {
        await cloud.archiveLore(id);
        st.msg = { kind: 'info', text: 'Put away. Players who already have it keep it.' };
      } catch (e) {
        st.msg = { kind: 'error', text: e.message };
      }
      return refresh();
    }
    if (act === 'toggle' || act === 'all') {
      const e = st.lore.find((x) => x.id === id);
      const targets =
        act === 'all'
          ? st.players.filter((p) => !e.reveals.find((r) => r.player === p.id && r.revealed)).map((p) => [p.id, true])
          : [[b.dataset.player, b.getAttribute('aria-pressed') !== 'true']];
      b.disabled = true;
      try {
        for (const [pid, on] of targets) await cloud.setLoreRevealed(id, pid, on);
        if (act === 'all') st.msg = { kind: 'info', text: targets.length ? `Revealed to ${targets.length} more.` : 'Everyone at the table already has it.' };
      } catch (err) {
        st.msg = { kind: 'error', text: err.message };
      }
      return refresh(act === 'all' ? `[data-act="all"][data-id="${id}"]` : `[data-act="toggle"][data-id="${id}"][data-player="${b.dataset.player}"]`);
    }
    if (act === 'release') {
      if (b.dataset.confirm !== 'yes') {
        b.dataset.confirm = 'yes';
        b.textContent = 'Tap again to release';
        return;
      }
      try {
        await cloud.leaveTable(profile.id, b.dataset.player);
      } catch (e) {
        st.msg = { kind: 'error', text: e.message };
      }
      return refresh();
    }
    if (act === 'code') {
      const box = host.querySelector('#anCodeBox');
      try {
        b.disabled = true;
        const c = await cloud.makeCode('table');
        const { showCode } = await import('../js/qr.js');
        stopTimer?.();
        stopTimer = await showCode(box, {
          code: c.code,
          url: cloud.linkUrl(c.code),
          expiresAt: c.expires_at,
          heading: 'Your table code',
          help: 'Players scan this with their phone camera, or type the code in the Annals of History.',
        });
      } catch (e) {
        box.innerHTML = `<p class="an-msg error" role="alert">${esc(e.message)}</p>`;
      } finally {
        b.disabled = false;
      }
    }
  });

  host.addEventListener('submit', async (ev) => {
    if (ev.target.id !== 'anForm') return;
    ev.preventDefault();
    const f = ev.target;
    const title = f.title.value.trim();
    if (!title) {
      st.msg = { kind: 'error', text: 'Give the entry a title.' };
      f.title.focus();
      return;
    }
    const btn = f.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      const saved = await cloud.saveLore({ id: f.dataset.id || null, kind: f.kind.value, title, era: f.era.value, body: f.body.value });
      st.msg = { kind: 'info', text: f.dataset.id ? 'Changes saved.' : 'Saved sealed. Tap “Reveal to players” when they earn it.' };
      st.writing = false;
      st.editing = null;
      st.open = f.dataset.id ? st.open : saved.id;
      await refresh(`[data-act="reveal"][data-id="${saved.id}"]`);
    } catch (e) {
      btn.disabled = false;
      st.msg = { kind: 'error', text: e.message };
      draw();
    }
  });
}
