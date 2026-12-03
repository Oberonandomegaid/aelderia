// Your Adventures (3 Dec 2026): the campaigns and one-shots on this account, with where each one stands.
// It uses the same publication records as the Library's Publications (js/publications.js): an adventure unlocked
// with its code in either place shows in both. Progress is saved to the account when signed in.
import * as cloud from '../js/cloud.js';
import * as P from '../js/publications.js';
import { codeForm, useCode, whereSaved } from './library.js';

export const styles = new URL('./adventures.css', import.meta.url).href;

const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export async function render(host) {
  host.innerHTML = '<p class="adv-soft">Opening your adventures…</p>';
  const L = await P.openLibrary(cloud);
  const lib = L.lib;
  let msg = null;

  function row(p) {
    const m = P.markOf(lib, p.id);
    return `<li class="adv-item adv-${m.status || 'new'}">
      <div class="adv-head">
        <span class="adv-kind">${esc(P.KINDS[p.kind].label)}</span>
        <h3>${esc(p.title)}</h3>
        ${L.filled.has(p.id) ? '<span class="adv-badge">History page filled in</span>' : ''}
      </div>
      <div class="adv-grid">
        <div class="adv-field"><label for="advS-${p.id}">Where you are</label>
          <select id="advS-${p.id}" data-status="${p.id}">${Object.entries(P.STATUSES).map(([k, v]) => `<option value="${k}" ${m.status === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></div>
        <div class="adv-field"><label for="advN-${p.id}">Note (optional)</label>
          <input id="advN-${p.id}" data-note="${p.id}" maxlength="160" value="${esc(m.note)}" placeholder="e.g. Session 4, just reached the bridge"></div>
      </div>
      ${L.filled.has(p.id) && m.status !== 'completed' ? '<p class="adv-soft">Its page in the History of Aelderia is filled in. Mark it completed if you’ve finished it.</p>' : ''}
    </li>`;
  }

  function draw(focusSel) {
    if (!host.isConnected) return;
    const mine = P.myAdventures(L.owned);
    const order = { playing: 0, '': 1, completed: 2 };
    mine.sort((a, b) => order[P.markOf(lib, a.id).status] - order[P.markOf(lib, b.id).status]);
    const done = mine.filter((p) => P.markOf(lib, p.id).status === 'completed').length;
    host.innerHTML = `
      <header class="room-hero">
        <div class="adv-map" aria-hidden="true"></div>
        <h1>Your Adventures</h1>
        <p>Your campaigns and one-shots, and how far you’ve come.</p>
      </header>
      <div class="room-body">
        <p class="adv-msg ${msg?.error ? 'error' : ''}" role="status" ${msg ? '' : 'hidden'}>${esc(msg?.text || '')}</p>
        <section class="room-section">
          <h2>Your adventures</h2>
          ${
            mine.length
              ? `<p class="adv-soft">${mine.length} on your shelf · ${done} completed</p><ul class="adv-list">${mine.map(row).join('')}</ul>`
              : '<p>None yet. Unlock one below with the code that comes with it.</p>'
          }
        </section>
        <section class="room-section">
          <h2>Add an adventure</h2>
          ${codeForm(L, 'advCode')}
          <p class="adv-soft">The same list as the Library’s Publications. <a href="#/room/annals" data-lib="pubs">Open Publications</a>.</p>
          ${whereSaved(L).replace('an-soft', 'adv-soft')}
        </section>
      </div>`;
    if (focusSel) host.querySelector(focusSel)?.focus();
  }

  async function save(focusSel) {
    try {
      await L.save();
    } catch (e) {
      msg = { error: true, text: `Not saved: ${e.message}` };
      draw(focusSel);
    }
  }
  host.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.status) {
      P.setMark(lib, t.dataset.status, { status: t.value });
      msg = null;
      draw(`#${t.id}`);
      save(`#${t.id}`);
    } else if (t.dataset.note) {
      P.setMark(lib, t.dataset.note, { note: t.value.trim() });
      save();
    }
  });
  host.addEventListener('submit', async (e) => {
    if (!e.target.matches('[data-code-form]')) return;
    e.preventDefault();
    msg = await useCode(L, e.target.querySelector('input').value);
    if (msg.id && !P.isAdventure(P.publication(msg.id))) msg.text += ' It’s a companion book, so it shows in the Library, not here.';
    draw(msg.id && P.isAdventure(P.publication(msg.id)) ? `#advS-${msg.id}` : '#advCode');
  });
  host.addEventListener('click', (e) => {
    const a = e.target.closest('[data-lib]');
    if (!a) return;
    try { sessionStorage.setItem('ys-library-section', a.dataset.lib); } catch {}
  });
  draw();
}
