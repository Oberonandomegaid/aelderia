// Shared card viewer used by every room.
// One record in, one card out. GM-only parts are left out unless the viewer is the GM.

import { pic } from './art.js';

const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function artPlaceholder(label) {
  return `<div class="art-ph" role="img" aria-label="${esc(label)} placeholder"><span>ART PLACEHOLDER</span><small>${esc(label)}</small></div>`;
}

export function cardHTML(record, { viewer = 'player' } = {}) {
  const fields = (record.fields || [])
    .map((f) => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`)
    .join('');
  const gm =
    viewer === 'gm' && record.gmOnly
      ? `<aside class="card-gm"><b>${esc(record.gmOnly.label || 'GM only')}</b><p>${esc(record.gmOnly.text)}</p></aside>`
      : '';
  return `
  <article class="card" data-record="${esc(record.id)}">
    ${record.sample ? '<span class="badge">Sample</span>' : ''}
    ${record.art ? `<div class="card-art">${pic(record.art, record.artLabel || record.title)}</div>` : artPlaceholder(record.artLabel || record.kind)}
    <div class="card-body">
      <p class="card-kind">${esc(record.kind)}</p>
      <h3>${esc(record.title)}</h3>
      ${record.subtitle ? `<p class="card-sub">${esc(record.subtitle)}</p>` : ''}
      ${fields ? `<dl class="card-fields">${fields}</dl>` : ''}
      ${record.text ? `<p class="card-text">${esc(record.text)}</p>` : ''}
      ${gm}
      <div class="card-actions">
        <button type="button" class="btn" disabled title="Coming in a later phase">Download PDF</button>
        <span class="soon">PDF export comes later</span>
      </div>
    </div>
  </article>`;
}

// A face-down card that the player taps (or presses a button) to turn over.
export function revealCardHTML(record) {
  return `
  <div class="reveal" data-flipped="false">
    <button type="button" class="reveal-back" aria-label="Turn over the sealed card">
      <span class="seal" aria-hidden="true">&amp;</span>
      <span class="reveal-hint">Tap to reveal</span>
    </button>
    <div class="reveal-front" hidden>${cardHTML(record)}</div>
  </div>`;
}

export function wireReveals(root) {
  root.querySelectorAll('.reveal').forEach((r) => {
    const back = r.querySelector('.reveal-back');
    const front = r.querySelector('.reveal-front');
    back.addEventListener('click', () => {
      r.dataset.flipped = 'true';
      back.hidden = true;
      front.hidden = false;
      front.querySelector('h3')?.setAttribute('tabindex', '-1');
      front.querySelector('h3')?.focus();
    });
  });
}
