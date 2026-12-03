// Your Adventures (3 Dec 2026): the campaigns and one-shots on this account, with where each one stands.
// It uses the same publication records as the Library's Publications (js/publications.js):
// an adventure ticked there shows here, and one added here is ticked there. No copies.
import * as cloud from '../js/cloud.js';
import * as P from '../js/publications.js';

export const styles = new URL('./adventures.css', import.meta.url).href;

const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export async function render(host) {
  let lib = P.readLibrary();
  let filled = new Set();
  let msg = '';

  function row(p) {
    const m = P.markOf(lib, p.id);
    return `<li class="adv-item adv-${m.status || 'new'}">
      <div class="adv-head">
        <span class="adv-kind">${esc(P.KINDS[p.kind].label)}</span>
        <h3>${esc(p.title)}</h3>
        ${filled.has(p.id) ? '<span class="adv-badge">History page filled in</span>' : ''}
      </div>
      <div class="adv-grid">
        <div class="adv-field"><label for="advS-${p.id}">Where you are</label>
          <select id="advS-${p.id}" data-status="${p.id}">${Object.entries(P.STATUSES).map(([k, v]) => `<option value="${k}" ${m.status === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></div>
        <div class="adv-field"><label for="advN-${p.id}">Note (optional)</label>
          <input id="advN-${p.id}" data-note="${p.id}" maxlength="160" value="${esc(m.note)}" placeholder="e.g. Session 4, just reached the bridge"></div>
      </div>
      ${filled.has(p.id) && m.status !== 'completed' ? '<p class="adv-soft">Its page in the History of Aelderia is filled in. Mark it completed if you’ve finished it.</p>' : ''}
    </li>`;
  }

  function draw(focusSel) {
    const mine = P.myAdventures(lib);
    const order = { playing: 0, '': 1, completed: 2 };
    mine.sort((a, b) => order[P.markOf(lib, a.id).status] - order[P.markOf(lib, b.id).status]);
    const others = P.PUBLICATIONS.filter((p) => P.isAdventure(p) && !P.markOf(lib, p.id).mine);
    const done = mine.filter((p) => P.markOf(lib, p.id).status === 'completed').length;
    host.innerHTML = `
      <header class="room-hero">
        <div class="adv-map" aria-hidden="true"></div>
        <h1>Your Adventures</h1>
        <p>Your campaigns and one-shots, and how far you’ve come.</p>
      </header>
      <div class="room-body">
        <p class="adv-msg" role="status" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <section class="room-section">
          <h2>Your adventures</h2>
          ${
            mine.length
              ? `<p class="adv-soft">${mine.length} on your shelf · ${done} completed</p><ul class="adv-list">${mine.map(row).join('')}</ul>`
              : '<p>None yet. Add one below, or tick it in the Library’s Publications.</p>'
          }
        </section>
        <section class="room-section">
          <h2>Add an adventure</h2>
          ${
            others.length
              ? `<form id="advAdd" class="adv-grid">
                  <div class="adv-field"><label for="advPick">Adventure</label>
                    <select id="advPick"><option value="">Choose…</option>${['campaign', 'one-shot']
                      .map((k) => `<optgroup label="${esc(P.KINDS[k].plural)}">${others.filter((p) => p.kind === k).map((p) => `<option value="${p.id}">${esc(p.title)}</option>`).join('')}</optgroup>`)
                      .join('')}</select></div>
                  <div class="adv-field adv-end"><button class="btn" type="submit">Add to my adventures</button></div>
                </form>`
              : '<p class="adv-soft">Every adventure is already on your shelf.</p>'
          }
          <p class="adv-soft">This is the same list as the Library’s Publications. <a href="#/room/annals" data-lib="pubs">Open Publications</a>.</p>
          <p class="adv-soft">Saved on this phone or computer only, for now.</p>
        </section>
      </div>`;
    if (focusSel) host.querySelector(focusSel)?.focus();
  }

  const save = () => {
    if (!P.writeLibrary(lib)) msg = 'This browser wouldn’t save. Private browsing can stop saving.';
  };
  host.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.status) {
      P.setMark(lib, t.dataset.status, { status: t.value });
      msg = '';
      save();
      draw(`#${t.id}`);
    } else if (t.dataset.note) {
      P.setMark(lib, t.dataset.note, { note: t.value.trim() });
      save();
    }
  });
  host.addEventListener('submit', (e) => {
    if (e.target.id !== 'advAdd') return;
    e.preventDefault();
    const id = host.querySelector('#advPick').value;
    if (!id) return host.querySelector('#advPick').focus();
    P.setMark(lib, id, { mine: true });
    msg = `${P.publication(id).title} added.`;
    save();
    draw(`#advS-${id}`);
  });
  host.addEventListener('click', (e) => {
    const a = e.target.closest('[data-lib]');
    if (!a) return;
    try { sessionStorage.setItem('ys-library-section', a.dataset.lib); } catch {}
  });
  draw();
  filled = await P.filledHistoryPages(cloud);
  if (filled.size && host.isConnected) draw();
}
