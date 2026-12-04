// The Library's Personal Diary and Publications (3 Dec 2026).
// Publications and Your Adventures read the same records (js/publications.js). A publication joins your library
// when you type or scan its code, like the Annals history codes. Nothing is bought or priced in the app.
// Signed in, the diary and progress are saved to your account; signed out, on this device.
import * as P from '../js/publications.js';
import { pic, coverArt } from '../js/art.js';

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
export const whereSaved = (L) =>
  L.online
    ? '<p class="an-soft">Saved to your account, so it follows you to any phone or computer.</p>'
    : `<p class="an-soft">${L.error ? `${esc(L.error)} ` : ''}Saved on this phone or computer only. <a href="#/account">Sign in</a> to keep it in your account.</p>`;

// ---------- Personal Diary ----------
// Pages can be torn out and put back: nothing a player writes is lost by one tap.
export async function renderDiary(host, { cloud } = {}) {
  host.innerHTML = '<p class="an-soft">Opening your diary…</p>';
  const L = await P.openLibrary(cloud);
  const lib = L.lib;
  let editing = null;
  let armed = null;
  let msg = '';

  function draw(focusSel) {
    if (!host.isConnected) return;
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
          <p class="an-msg ${msg.startsWith('!') ? 'error' : ''}" role="status" ${msg ? '' : 'hidden'}>${esc(msg.replace(/^!/, ''))}</p>
        </form>
        ${whereSaved(L)}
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

  async function save(okMsg, focusSel) {
    msg = okMsg;
    try {
      await L.save();
    } catch (e) {
      msg = `!Not saved: ${e.message}`;
    }
    draw(focusSel);
  }

  host.addEventListener('submit', (e) => {
    if (e.target.id !== 'libDiaryForm') return;
    e.preventDefault();
    const title = host.querySelector('#libDTitle').value.trim();
    const text = host.querySelector('#libDText').value.trim();
    if (!text && !title) {
      msg = '!Write something first.';
      return draw('#libDText');
    }
    if (editing) {
      Object.assign(lib.diary.find((p) => p.id === editing), { title, text, edited: new Date().toISOString() });
      editing = null;
      return save('Page saved.');
    }
    lib.diary.push({ id: uid(), at: new Date().toISOString(), title, text });
    save('Added to your diary.');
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
      armed = null;
      const i = lib.diary.findIndex((p) => p.id === id);
      if (i >= 0) lib.torn.push(...lib.diary.splice(i, 1));
      if (editing === id) editing = null;
      return save('Torn out. You can put it back below.');
    }
    if (b.dataset.act === 'restore') {
      const i = lib.torn.findIndex((p) => p.id === id);
      if (i >= 0) lib.diary.push(...lib.torn.splice(i, 1));
      armed = null;
      return save('Put back.');
    }
    armed = null;
    draw();
  });
  draw();
}

// ---------- Publications ----------
// A code form shared by Publications and Your Adventures.
export function codeForm(L, id = 'libCode') {
  return L.online
    ? `<form class="lib-code" data-code-form>
        <label for="${id}">Code from the book</label>
        <div class="lib-row"><input id="${id}" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="e.g. 7KQ2 M9XA">
        <button class="btn" type="submit">Unlock</button></div>
        <p class="an-soft">Each Oberon &amp; Omega book, one-shot and campaign comes with a code or QR. Scanning the QR opens this page with it filled in.</p>
      </form>`
    : `<p>Sign in to unlock your books and adventures with the code that comes with each one.</p><p><a class="btn" href="#/account">Sign in or make an account</a></p>`;
}

// Unlocks a code typed in a code form. Returns a message for the page.
export async function useCode(L, code) {
  if (!P.cleanCode(code)) return { error: true, text: 'Type the code first.' };
  try {
    const id = await L.unlock(code);
    const p = P.publication(id);
    return { id, text: `${p ? p.title : 'It'} is in your library.` };
  } catch (e) {
    return { error: true, text: e.message };
  }
}

export async function renderPublications(host, { cloud, code = null } = {}) {
  host.innerHTML = '<p class="an-soft">Opening your shelves…</p>';
  const L = await P.openLibrary(cloud);
  let show = 'all';
  let msg = null;

  function card(p) {
    const mine = L.owned.has(p.id);
    const m = P.markOf(L.lib, p.id);
    const kind = P.KINDS[p.kind];
    const cover = coverArt(p.id);
    return `<li class="lib-pub ${mine ? 'mine' : ''}">
      ${cover ? `<div class="lib-cover">${pic(cover, '')}</div>` : '<div class="lib-cover lib-cover-ph" aria-hidden="true"><span>Cover art to come</span></div>'}
      <div class="lib-pub-head">
        <span class="lib-pub-kind">${esc(kind.label)}</span>
        <h4>${esc(p.title)}</h4>
        <span class="lib-badge ${mine ? '' : 'locked'}">${mine ? 'In your library' : 'Locked'}</span>
        ${L.filled.has(p.id) ? '<span class="lib-badge">History page filled in</span>' : ''}
        ${mine && P.isAdventure(p) ? `<span class="lib-badge soft">${esc(P.STATUSES[m.status])}</span>` : ''}
      </div>
      ${
        mine && (p.room || P.isAdventure(p))
          ? `<div class="lib-row">${p.room ? `<a class="btn ghost small" href="#/room/${p.room}">Open its chapter</a>` : ''}${P.isAdventure(p) ? '<a class="btn ghost small" href="#/room/adventures">In Your Adventures</a>' : ''}</div>`
          : ''
      }
    </li>`;
  }

  function draw(focusSel) {
    if (!host.isConnected) return;
    const list = P.PUBLICATIONS.filter((p) => show === 'all' || L.owned.has(p.id));
    const groups = Object.entries(P.KINDS)
      .map(([k, v]) => [v.plural, list.filter((p) => p.kind === k)])
      .filter(([, l]) => l.length);
    host.innerHTML = `
      <h2 class="lib-part-title">Publications</h2>
      <section class="room-section">
        <h3>Add a book or adventure</h3>
        ${codeForm(L)}
        <p class="an-msg ${msg?.error ? 'error' : ''}" role="status" ${msg ? '' : 'hidden'}>${esc(msg?.text || '')}</p>
      </section>
      <section class="room-section">
        <div class="an-filter" role="group" aria-label="Show">
          <button type="button" data-show="all" aria-pressed="${show === 'all'}">Everything <span>${P.PUBLICATIONS.length}</span></button>
          <button type="button" data-show="mine" aria-pressed="${show === 'mine'}">In my library <span>${P.myPublications(L.owned).length}</span></button>
        </div>
        <p class="an-soft">Unlocked ones also show in Your Adventures.</p>
      </section>
      ${
        groups.length
          ? groups.map(([title, l]) => `<section class="room-section"><h3>${esc(title)}</h3><ul class="lib-pubs">${l.map(card).join('')}</ul></section>`).join('')
          : '<section class="room-section"><p class="an-soft">Nothing unlocked yet.</p></section>'
      }`;
    if (focusSel) host.querySelector(focusSel)?.focus();
  }

  host.addEventListener('submit', async (e) => {
    if (!e.target.matches('[data-code-form]')) return;
    e.preventDefault();
    msg = await useCode(L, e.target.querySelector('input').value);
    draw(msg.error ? '#libCode' : null);
  });
  host.addEventListener('click', (e) => {
    const b = e.target.closest('[data-show]');
    if (!b) return;
    show = b.dataset.show;
    draw(`[data-show="${show}"]`);
  });
  // Opened from a book's QR: use its code straight away (or ask to sign in first, keeping the code).
  if (code) {
    if (L.online) msg = await useCode(L, code);
    else {
      try { sessionStorage.setItem('ys-pending-book', code); } catch {}
      try { sessionStorage.setItem('ys-after-sign-in', `#/book/${code}`); } catch {}
      msg = { text: 'Sign in and this book unlocks straight after.' };
    }
  } else if (L.online) {
    let pending = null;
    try { pending = sessionStorage.getItem('ys-pending-book'); sessionStorage.removeItem('ys-pending-book'); } catch {}
    if (pending) msg = await useCode(L, pending);
  }
  draw();
}
