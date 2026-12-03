// The Library's Personal Diary and Publications (3 Dec 2026).
// Publications and Your Adventures read the same records (js/publications.js): marking a book as yours here
// is the same mark Your Adventures uses. Nothing is bought or priced in the app; marking is on trust.
import * as P from '../js/publications.js';

const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const uid = () => Math.random().toString(36).slice(2, 10);
const when = (iso) => {
  try {
    return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return '';
  }
};
const SAVED_HERE = '<p class="an-soft">Saved on this phone or computer only, for now.</p>';

// ---------- Personal Diary ----------
// Pages can be torn out and put back: nothing a player writes is lost by one tap.
export function renderDiary(host) {
  let lib = P.readLibrary();
  let editing = null;
  let armed = null;
  let msg = '';

  function draw(focusSel) {
    const pages = [...lib.diary].sort((a, b) => (a.at < b.at ? 1 : -1));
    const ed = editing ? lib.diary.find((p) => p.id === editing) : null;
    host.innerHTML = `
      <h2 class="lib-part-title">Personal Diary</h2>
      <section class="room-section">
        <h3>${ed ? 'Change this page' : 'Write a page'}</h3>
        <form id="libDiaryForm" class="lib-form">
          <label for="libDTitle">Title (optional)</label>
          <input id="libDTitle" maxlength="120" value="${esc(ed?.title || '')}" placeholder="e.g. After the bridge">
          <label for="libDText">What happened, in your words</label>
          <textarea id="libDText" rows="6" placeholder="Names, clues, promises, things to ask the GM…">${esc(ed?.text || '')}</textarea>
          <div class="lib-row">
            <button class="btn" type="submit">${ed ? 'Save changes' : 'Add to my diary'}</button>
            ${ed ? '<button class="btn ghost" type="button" data-act="cancel">Cancel</button>' : ''}
          </div>
          <p class="an-msg" role="status" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        </form>
        ${SAVED_HERE}
      </section>
      <section class="room-section">
        <h3>Your pages</h3>
        ${
          pages.length
            ? `<ol class="lib-pages">${pages
                .map(
                  (p) => `<li class="lib-page">
                    <p class="an-soft">${esc(when(p.at))}${p.edited ? ' · changed' : ''}</p>
                    ${p.title ? `<h4>${esc(p.title)}</h4>` : ''}
                    <p class="lib-text">${esc(p.text)}</p>
                    <div class="lib-row">
                      <button class="btn ghost small" type="button" data-act="edit" data-id="${p.id}">Change</button>
                      <button class="btn ghost small" type="button" data-act="tear" data-id="${p.id}">${armed === p.id ? 'Tap again to tear it out' : 'Tear out'}</button>
                    </div>
                  </li>`
                )
                .join('')}</ol>`
            : '<p class="an-soft">No pages yet.</p>'
        }
      </section>
      ${
        lib.torn.length
          ? `<details class="room-section"><summary>Torn-out pages (${lib.torn.length})</summary>
              <ul class="lib-pages">${lib.torn
                .map((p) => `<li class="lib-page">${p.title ? `<h4>${esc(p.title)}</h4>` : ''}<p class="lib-text">${esc(p.text)}</p><button class="btn ghost small" type="button" data-act="restore" data-id="${p.id}">Put it back</button></li>`)
                .join('')}</ul></details>`
          : ''
      }`;
    if (focusSel) host.querySelector(focusSel)?.focus();
  }

  function save() {
    if (!P.writeLibrary(lib)) msg = 'This browser wouldn’t save. Private browsing can stop saving.';
  }

  host.addEventListener('submit', (e) => {
    if (e.target.id !== 'libDiaryForm') return;
    e.preventDefault();
    const title = host.querySelector('#libDTitle').value.trim();
    const text = host.querySelector('#libDText').value.trim();
    if (!text && !title) {
      msg = 'Write something first.';
      return draw('#libDText');
    }
    if (editing) {
      Object.assign(lib.diary.find((p) => p.id === editing), { title, text, edited: new Date().toISOString() });
      msg = 'Page saved.';
      editing = null;
    } else {
      lib.diary.push({ id: uid(), at: new Date().toISOString(), title, text });
      msg = 'Added to your diary.';
    }
    save();
    draw();
  });
  host.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const id = b.dataset.id;
    msg = '';
    if (b.dataset.act === 'edit') {
      editing = id;
      armed = null;
      return draw('#libDText');
    }
    if (b.dataset.act === 'cancel') editing = null;
    if (b.dataset.act === 'tear') {
      if (armed !== id) {
        armed = id;
        return draw(`[data-act="tear"][data-id="${id}"]`);
      }
      const i = lib.diary.findIndex((p) => p.id === id);
      if (i >= 0) lib.torn.push(...lib.diary.splice(i, 1));
      if (editing === id) editing = null;
      msg = 'Torn out. You can put it back below.';
      save();
    }
    if (b.dataset.act === 'restore') {
      const i = lib.torn.findIndex((p) => p.id === id);
      if (i >= 0) lib.diary.push(...lib.torn.splice(i, 1));
      save();
    }
    armed = null;
    draw();
  });
  lib = P.readLibrary();
  draw();
}

// ---------- Publications ----------
export async function renderPublications(host, { cloud } = {}) {
  let lib = P.readLibrary();
  let filled = new Set();
  let show = 'all';

  function card(p) {
    const m = P.markOf(lib, p.id);
    const kind = P.KINDS[p.kind];
    return `<li class="lib-pub ${m.mine ? 'mine' : ''}">
      <div class="lib-pub-head">
        <span class="lib-pub-kind">${esc(kind.label)}</span>
        <h4>${esc(p.title)}</h4>
        ${filled.has(p.id) ? '<span class="lib-badge">History page filled in</span>' : ''}
        ${m.mine && P.isAdventure(p) ? `<span class="lib-badge soft">${esc(P.STATUSES[m.status])}</span>` : ''}
      </div>
      <div class="lib-row">
        <label class="lib-mine"><input type="checkbox" data-mine="${p.id}" ${m.mine ? 'checked' : ''}> In my library</label>
        ${m.mine && p.room ? `<a class="btn ghost small" href="#/room/${p.room}">Open its chapter</a>` : ''}
        ${m.mine && P.isAdventure(p) ? '<a class="btn ghost small" href="#/room/adventures">In Your Adventures</a>' : ''}
      </div>
    </li>`;
  }

  function draw(focusSel) {
    const list = P.PUBLICATIONS.filter((p) => show === 'all' || P.markOf(lib, p.id).mine);
    const groups = Object.entries(P.KINDS)
      .map(([k, v]) => [v.plural, list.filter((p) => p.kind === k)])
      .filter(([, l]) => l.length);
    host.innerHTML = `
      <h2 class="lib-part-title">Publications</h2>
      <section class="room-section">
        <p>Oberon &amp; Omega books, one-shots and campaigns. Tick the ones you have. They then show in Your Adventures too.</p>
        <div class="an-filter" role="group" aria-label="Show">
          <button type="button" data-show="all" aria-pressed="${show === 'all'}">Everything <span>${P.PUBLICATIONS.length}</span></button>
          <button type="button" data-show="mine" aria-pressed="${show === 'mine'}">In my library <span>${P.myPublications(lib).length}</span></button>
        </div>
        ${SAVED_HERE}
      </section>
      ${
        groups.length
          ? groups.map(([title, l]) => `<section class="room-section"><h3>${esc(title)}</h3><ul class="lib-pubs">${l.map(card).join('')}</ul></section>`).join('')
          : '<section class="room-section"><p class="an-soft">Nothing ticked yet.</p></section>'
      }`;
    if (focusSel) host.querySelector(focusSel)?.focus();
  }

  host.addEventListener('change', (e) => {
    const id = e.target.dataset.mine;
    if (!id) return;
    P.setMark(lib, id, { mine: e.target.checked });
    P.writeLibrary(lib);
    draw(`[data-mine="${id}"]`);
  });
  host.addEventListener('click', (e) => {
    const b = e.target.closest('[data-show]');
    if (!b) return;
    show = b.dataset.show;
    draw(`[data-show="${show}"]`);
  });
  draw();
  filled = await P.filledHistoryPages(cloud);
  if (filled.size && host.isConnected) draw();
}
