// The History of Aelderia: a book of blurred pages, one per adventure, in date order.
// Each page is filled in by scanning the code printed at the end of that adventure.
// The page's words and art come from the database only after the code is scanned while signed in;
// until then the app knows just its year and a tiny smudge of colour (supabase/schema.sql).
// Loaded only when the Annals room opens.

import * as cloud from '../js/cloud.js';
import { EVENTS, ERAS, MONTHS } from './annals-timeline.data.js';
import { monthWheel } from './annals-wheel.js';

const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SITE_ROOT = new URL('../../../', import.meta.url);
const PENDING_SCAN = 'ys-pending-scan';
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const PLACE = 'ys-history-page';
const VIEW = 'ys-history-view';

// Gibberish "foreign script" that is the same every time for a page.
const SYL = ['vor', 'eth', 'ka', 'lun', 'dra', 'im', 'os', 'thal', 've', 'nor', 'qua', 'sil', 'ur', 'ae', 'mor', 'esk', 'ti', 'ran', 'zo', 'hel', 'cyr', 'ob'];
function scribble(seed) {
  let r = 0;
  for (const ch of String(seed)) r = (r * 31 + ch.charCodeAt(0)) % 233280;
  const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  const word = () => Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => SYL[Math.floor(rnd() * SYL.length)]).join('');
  const words = (n) => Array.from({ length: n }, word).join(' ');
  return { title: words(3), place: words(2), paras: [words(26) + '.', words(32) + '.', words(18) + '.'] };
}

export function artUrl(path) {
  if (!path) return '';
  if (/^(https?:|data:)/.test(path)) return path;
  return new URL(path.replace(/^\/+/, ''), SITE_ROOT).href;
}

export async function renderHistory(panel, { user, scanCode, onChange } = {}) {
  // view: 'timeline' (general history with the pages between, by year) or 'page' (one page of the book).
  const st = { outline: [], pages: {}, owned: new Set(), at: 0, msg: null, busy: false, view: 'timeline' };
  try {
    const saved = sessionStorage.getItem(PLACE);
    if (saved) st.wanted = saved;
    if (sessionStorage.getItem(VIEW) === 'page' && saved) st.view = 'page';
  } catch {}

  async function load() {
    st.outline = await cloud.historyOutline();
    const open = st.outline.filter((p) => p.unlocked).map((p) => p.id);
    const missing = open.filter((id) => !st.pages[id]);
    if (user && missing.length) for (const p of await cloud.historyPages(missing)) st.pages[p.id] = p;
    if (user && typeof cloud.myPublications === 'function') st.owned = new Set(await cloud.myPublications().catch(() => []));
    if (st.wanted) {
      const i = st.outline.findIndex((p) => p.id === st.wanted);
      if (i >= 0) st.at = i;
      st.wanted = null;
    }
  }

  panel.innerHTML = '<p class="an-soft">Opening the book…</p>';

  // A code from a QR scan or typed in.
  async function useCode(code, { fromScan = false } = {}) {
    if (!user) {
      try { sessionStorage.setItem(PENDING_SCAN, code); } catch {}
      try { sessionStorage.setItem('ys-after-sign-in', `#/scan/${code}`); } catch {}
      st.msg = { kind: 'info', text: 'Sign in and this page fills in straight after.' };
      return draw();
    }
    try {
      const id = await cloud.unlockHistory(code);
      await load();
      const i = st.outline.findIndex((p) => p.id === id);
      if (i >= 0) st.at = i;
      st.view = 'page';
      const page = st.outline[st.at];
      st.msg = page?.scratched
        ? { kind: 'info', text: 'This page was already filled in.' }
        : { kind: 'info', text: reduceMotion() ? 'A page has been filled in.' : 'A page is filling in. Rub it with your finger to scratch away the old ink.' };
      try { sessionStorage.removeItem(PENDING_SCAN); } catch {}
    } catch (e) {
      st.msg = { kind: 'error', text: e.message };
    }
    draw(fromScan ? null : '#hpCode');
    onChange?.();
  }

  try {
    if (cloud.configured()) await load();
  } catch (e) {
    panel.innerHTML = `<p class="an-msg error" role="alert">${esc(e.message)}</p><button class="btn" type="button" id="hpRetry">Try again</button>`;
    panel.querySelector('#hpRetry').onclick = () => renderHistory(panel, { user, scanCode, onChange });
    return;
  }
  if (!st.outline.length) st.view = 'timeline';

  let pendingCode = scanCode;
  if (!pendingCode && user) {
    try { pendingCode = sessionStorage.getItem(PENDING_SCAN); } catch {}
  }

  function lockedSheet(o) {
    const g = scribble(o.id);
    return `
      <div class="hp-sheet hp-locked">
        <p class="hp-year">${esc(o.year_label)}</p>
        <h3 class="hp-title hp-gib" aria-hidden="true">${esc(g.title)}</h3>
        <p class="hp-place hp-gib" aria-hidden="true">${esc(g.place)}</p>
        <div class="hp-art"><img class="hp-smudge" src="${esc(o.smudge)}" alt=""></div>
        <div class="hp-text hp-gib" aria-hidden="true">${g.paras.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
        <p class="sr">This page is still unwritten.</p>
      </div>`;
  }

  function openSheet(o, p) {
    return `
      <div class="hp-sheet hp-open" data-page="${esc(o.id)}">
        <p class="hp-year">${esc(p.year_label || o.year_label)}</p>
        <h3 class="hp-title">${esc(p.title)}</h3>
        ${p.place ? `<p class="hp-place">${esc(p.place)}</p>` : ''}
        <div class="hp-art">${p.art ? `<img src="${esc(artUrl(p.art))}" alt="${esc(p.title)}" loading="lazy">` : ''}</div>
        <div class="hp-text">${(Array.isArray(p.body) ? p.body : [String(p.body || '')]).map((t) => `<p>${esc(t)}</p>`).join('')}</div>
        ${o.scratched || reduceMotion() ? '' : '<canvas class="hp-scratch" aria-hidden="true"></canvas>'}
      </div>
      ${o.scratched || reduceMotion() ? '' : '<p class="hp-row"><button type="button" class="btn ghost small" id="hpRevealAll">Reveal the whole page</button></p>'}`;
  }

  // The timeline: what everyone knows, with the adventure pages between, in year order.
  function timelineItems() {
    const items = [
      ...EVENTS.map((e, n) => ({ sort: e.sort, n, kind: 'event', e })),
      // A one-shot only joins the timeline once it has been played (its page filled in).
      ...st.outline.map((o, i) => ({ sort: o.sort_key ?? 0, n: 1000 + i, kind: 'page', o, i })).filter((x) => x.o.unlocked && st.pages[x.o.id]),
    ];
    return items.sort((a, b) => a.sort - b.sort || a.n - b.n);
  }

  function eventCard(e) {
    const open = !e.book || st.owned.has(e.book);
    if (!open) {
      const g = scribble(e.id);
      return `<li class="tl-item tl-book"><p class="tl-when">${esc(e.when)}</p>
        <div class="tl-card tl-blank"><h4 class="hp-gib" aria-hidden="true">${esc(g.title)}</h4>
        <p>${esc(e.locked || 'A blank book.')}</p></div></li>`;
    }
    return `<li class="tl-item${e.book ? ' tl-book' : ''}"><p class="tl-when">${esc(e.when)}</p>
      <div class="tl-card"><h4>${esc(e.title)}</h4><p>${esc(e.text)}</p>
      ${e.link ? `<p><a href="${esc(e.link.href)}">${esc(e.link.label)}</a></p>` : ''}</div></li>`;
  }

  function pageCard(o, i) {
    const p = st.pages[o.id];
    const when = o.sort_key >= 9999 ? '' : `<p class="tl-when">${esc(o.year_label)}</p>`;
    if (o.unlocked && p) {
      return `<li class="tl-item tl-page">${when}
        <button type="button" class="tl-card tl-open" data-open="${i}"><h4>${esc(p.title)}</h4>
        ${p.place ? `<p class="tl-place">${esc(p.place)}</p>` : ''}<p class="tl-go">Read this page ›</p></button></li>`;
    }
    return '';
  }

  function drawTimeline(focusSel) {
    try { sessionStorage.setItem(VIEW, 'timeline'); } catch {}
    const filled = st.outline.filter((x) => x.unlocked).length;
    const items = timelineItems();
    const eras = ERAS.map((era, k) => {
      const to = ERAS[k + 1]?.from ?? Infinity;
      const mine = items.filter((x) => x.sort >= era.from && x.sort < to);
      if (!mine.length) return '';
      return `<h3 class="tl-era">${esc(era.title)}</h3>
        ${era.note ? `<p class="an-soft">${esc(era.note)}</p>` : ''}
        <ol class="tl">${mine.map((x) => (x.kind === 'event' ? eventCard(x.e) : pageCard(x.o, x.i))).join('')}</ol>`;
    }).join('');
    panel.innerHTML = `
      <section class="room-section hp-book" aria-labelledby="hpH">
        <h2 id="hpH">The History of Aelderia</h2>
        <p class="an-soft">Years count from the day the High King united the regions, written THK.${
          st.outline.length ? ` Adventures you have played appear here in gold. ${filled} of ${st.outline.length} pages filled in.` : ''
        }</p>
        ${st.outline.length ? `<p class="hp-row"><button type="button" class="btn ghost small" data-open="${st.at}">Open the book of pages</button></p>` : ''}
        ${st.msg ? `<p class="an-msg ${st.msg.kind}" ${st.msg.kind === 'error' ? 'role="alert"' : 'role="status"'}>${esc(st.msg.text)}</p>` : ''}
        <details class="tl-months-box" open><summary>The twelve months</summary>${monthWheel(MONTHS)}</details>
        ${eras}
      </section>`;
    if (focusSel) panel.querySelector(focusSel)?.focus({ preventScroll: true });
  }

  function draw(focusSel) {
    if (st.view === 'timeline' || !st.outline.length) return drawTimeline(focusSel);
    try { sessionStorage.setItem(VIEW, 'page'); } catch {}
    const o = st.outline[st.at];
    const p = st.pages[o.id];
    const filled = st.outline.filter((x) => x.unlocked).length;
    const prev = st.outline[st.at - 1];
    const next = st.outline[st.at + 1];
    try { sessionStorage.setItem(PLACE, o.id); } catch {}
    panel.innerHTML = `
      <section class="room-section hp-book" aria-labelledby="hpH">
        <p class="hp-row"><button type="button" class="btn ghost small" data-timeline>‹ The timeline</button></p>
        <h2 id="hpH" tabindex="-1">The History of Aelderia</h2>
        <p class="an-soft">${filled} of ${st.outline.length} pages filled in. Finish an adventure and scan the code at the end of its book to fill in its page.</p>
        <nav class="hp-contents" aria-label="Pages">
          ${st.outline
            .map(
              (x, i) =>
                `<button type="button" data-go="${i}" class="${x.unlocked ? 'on' : ''}" aria-current="${i === st.at ? 'page' : 'false'}" aria-label="${esc(x.year_label)}${x.unlocked ? ', filled in' : ', unwritten'}">${esc(x.year_label)}</button>`
            )
            .join('')}
        </nav>
        ${st.msg ? `<p class="an-msg ${st.msg.kind}" ${st.msg.kind === 'error' ? 'role="alert"' : 'role="status"'}>${esc(st.msg.text)}</p>` : ''}
        <article class="hp-page" aria-label="Page ${st.at + 1} of ${st.outline.length}">
          ${o.unlocked && p ? openSheet(o, p) : lockedSheet(o)}
        </article>
        ${
          o.unlocked && p
            ? ''
            : `<div class="hp-scan">
                <b>This page is still unwritten</b>
                <p>Scan the QR code at the end of the adventure with your phone camera, or type its code here.</p>
                <form id="hpForm" class="an-inline">
                  <label for="hpCode" class="sr">Page code</label>
                  <input id="hpCode" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="14" placeholder="e.g. K7M2QXPA">
                  <button class="btn" type="submit">Fill in</button>
                </form>
                ${user ? '' : '<p class="an-soft">You’ll need to <a href="#/account">sign in</a> to fill in pages.</p>'}
              </div>`
        }
        <div class="hp-nav">
          <button type="button" class="btn ghost small" data-go="${st.at - 1}" ${prev ? '' : 'disabled'}>‹ ${prev ? esc(prev.year_label) : 'Start'}</button>
          <span class="an-soft">Page ${st.at + 1} of ${st.outline.length}</span>
          <button type="button" class="btn ghost small" data-go="${st.at + 1}" ${next ? '' : 'disabled'}>${next ? esc(next.year_label) : 'End'} ›</button>
        </div>
      </section>`;
    panel.querySelector('.hp-contents [aria-current="page"]')?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
    const canvas = panel.querySelector('.hp-scratch');
    if (canvas) setupScratch(canvas, o);
    else if (o.unlocked && p && !o.scratched) finishScratch(o); // reduced motion: no scratching
    if (focusSel) panel.querySelector(focusSel)?.focus({ preventScroll: true });
  }

  function finishScratch(o) {
    if (o.scratched) return;
    o.scratched = true;
    cloud.scratchHistory(o.id).catch(() => {});
    const c = panel.querySelector('.hp-scratch');
    if (c) {
      c.classList.add('gone');
      setTimeout(() => c.remove(), 600);
    }
    panel.querySelector('#hpRevealAll')?.closest('.hp-row')?.remove();
    st.msg = null;
    panel.querySelector('.an-msg')?.remove();
  }

  // The old ink: a canvas over the page that the player rubs away.
  function setupScratch(canvas, o) {
    const sheet = canvas.parentElement;
    const w = sheet.offsetWidth;
    const h = sheet.offsetHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#efe0bd';
    ctx.fillRect(0, 0, w, h);
    const g = scribble(o.id);
    const art = sheet.querySelector('.hp-art');
    const drawInk = () => {
      ctx.save();
      ctx.filter = 'blur(2px)';
      ctx.fillStyle = '#6b5a43';
      ctx.font = 'italic 17px Georgia, serif';
      const text = sheet.querySelector('.hp-text');
      let y = text.offsetTop + 22;
      const words = g.paras.join(' ').split(' ');
      let line = '';
      for (const word of words) {
        if (ctx.measureText(line + word).width > w - 24) {
          ctx.fillText(line, 12, y);
          y += 28;
          line = '';
          if (y > h - 10) break;
        }
        line += word + ' ';
      }
      ctx.font = 'bold 28px Georgia, serif';
      ctx.fillText(g.title, 12, sheet.querySelector('.hp-title').offsetTop + 30);
      ctx.restore();
    };
    const img = new Image();
    img.onload = () => {
      ctx.save();
      ctx.filter = 'blur(14px)';
      ctx.drawImage(img, art.offsetLeft, art.offsetTop, art.offsetWidth, art.offsetHeight);
      ctx.restore();
      drawInk();
    };
    img.onerror = drawInk;
    img.src = o.smudge || '';
    if (!o.smudge) drawInk();

    let down = false;
    let moves = 0;
    const rub = (e) => {
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(x, y, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      if (++moves % 12 === 0 && cleared() > 0.5) finishScratch(o);
    };
    const cleared = () => {
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let clear = 0;
      let n = 0;
      for (let i = 3; i < data.length; i += 4 * 97) {
        n++;
        if (data[i] === 0) clear++;
      }
      return clear / n;
    };
    canvas.addEventListener('pointerdown', (e) => {
      down = true;
      canvas.setPointerCapture?.(e.pointerId);
      rub(e);
    });
    canvas.addEventListener('pointermove', (e) => down && rub(e));
    canvas.addEventListener('pointerup', () => (down = false));
    canvas.addEventListener('pointercancel', () => (down = false));
  }

  panel.addEventListener('click', (e) => {
    const open = e.target.closest('[data-open]');
    if (open) {
      st.at = Number(open.dataset.open);
      st.view = 'page';
      st.msg = null;
      draw('#hpH');
      panel.scrollIntoView?.({ block: 'start' });
      return;
    }
    if (e.target.closest('[data-timeline]')) {
      const i = st.at;
      st.view = 'timeline';
      st.msg = null;
      draw(`[data-open="${i}"]`);
      return;
    }
    const go = e.target.closest('[data-go]');
    if (go && !go.disabled) {
      const i = Number(go.dataset.go);
      if (i >= 0 && i < st.outline.length) {
        st.at = i;
        st.msg = null;
        draw(`.hp-contents [data-go="${i}"]`);
      }
      return;
    }
    if (e.target.closest('#hpRevealAll')) {
      finishScratch(st.outline[st.at]);
      panel.querySelector('.hp-title')?.setAttribute('tabindex', '-1');
      panel.querySelector('.hp-title')?.focus();
    }
  });
  panel.addEventListener('submit', (e) => {
    if (e.target.id !== 'hpForm') return;
    e.preventDefault();
    const code = panel.querySelector('#hpCode').value.trim();
    if (!code) {
      st.msg = { kind: 'error', text: 'Type the code first.' };
      return draw('#hpCode');
    }
    useCode(code);
  });

  if (pendingCode) await useCode(pendingCode, { fromScan: true });
  else draw();
}
