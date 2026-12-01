import { ROOMS, parseRoute, roomHref, loadRoom, findRoom } from './router.js';
import * as card from './card.js';
import * as sample from './mock-data.js';

const view = document.getElementById('view');
const homeBar = document.getElementById('homeBar');
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Each room brings its own stylesheet, added only when the room opens.
function useStyles(href) {
  if (document.querySelector(`link[data-room-css="${href}"]`)) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = href;
  l.dataset.roomCss = href;
  document.head.appendChild(l);
}

function setScene(name) {
  document.body.dataset.scene = name;
}

function focusHeading() {
  const h = view.querySelector('h1');
  if (h) {
    h.setAttribute('tabindex', '-1');
    h.focus({ preventScroll: true });
  }
  window.scrollTo(0, 0);
}

function renderCover() {
  setScene('cover');
  homeBar.hidden = true;
  document.title = 'Your Story · Oberon & Omega';
  view.innerHTML = `
    <section class="cover-scene">
      <a class="journal" href="#/journal" id="openJournal" aria-label="Open your journal: Your Story">
        <span class="journal-spine" aria-hidden="true"></span>
        <span class="journal-face">
          <span class="corner tl" aria-hidden="true"></span><span class="corner tr" aria-hidden="true"></span>
          <span class="corner bl" aria-hidden="true"></span><span class="corner br" aria-hidden="true"></span>
          <span class="emboss" aria-hidden="true">&amp;</span>
          <h1>Your Story</h1>
          <span class="rule" aria-hidden="true"></span>
          <span class="journal-by">Aelderia · Oberon &amp; Omega</span>
        </span>
        <span class="journal-strap" aria-hidden="true"></span>
      </a>
      <p class="cover-hint">Tap the journal to open it</p>
    </section>`;
  const j = document.getElementById('openJournal');
  j.addEventListener('click', (e) => {
    if (reduceMotion()) return; // plain navigation
    e.preventDefault();
    j.classList.add('opening');
    setTimeout(() => (location.hash = '#/journal'), 450);
  });
  focusHeading();
}

function renderJournal() {
  setScene('journal');
  homeBar.hidden = true;
  document.title = 'Contents · Your Story';
  view.innerHTML = `
    <section class="journal-page">
      <header class="page-head">
        <a href="#/" class="close-book">Close the journal</a>
        <h1>Your Story</h1>
        <p>Choose a chapter.</p>
      </header>
      <ol class="contents">
        ${ROOMS.map(
          (r, i) => `
          <li>
            <a class="entry entry-${r.id}" href="${roomHref(r.id)}" data-room="${r.id}">
              ${card.artPlaceholder(r.title)}
              <span class="entry-text">
                <span class="entry-num">Chapter ${['I', 'II', 'III', 'IV'][i]}</span>
                <span class="entry-title">${r.title}</span>
                <span class="entry-sub">${r.subtitle}</span>
              </span>
            </a>
          </li>`
        ).join('')}
      </ol>
      <p class="books-first">Optional companion. Every book works without it.</p>
    </section>`;
  focusHeading();
}

async function renderRoom(id) {
  const room = findRoom(id);
  setScene(`room ${id}`);
  homeBar.hidden = false;
  document.title = `${room.title} · Your Story`;
  view.innerHTML = `<section class="loading"><h1>${room.title}</h1><p>Opening the chapter…</p></section>`;
  try {
    const mod = await loadRoom(id);
    if (parseRoute(location.hash).roomId !== id) return; // user moved on while loading
    if (mod.styles) useStyles(mod.styles);
    view.innerHTML = '';
    const host = document.createElement('div');
    host.className = `room room-${id}${reduceMotion() ? '' : ' enter'}`;
    view.appendChild(host);
    mod.render(host, { card, sample, room });
    focusHeading();
  } catch (err) {
    console.error(err);
    view.innerHTML = `
      <section class="pad">
        <h1>${room.title}</h1>
        <p>This chapter couldn't open. Check your connection and try again.</p>
        <p><button class="btn" id="retry">Try again</button></p>
      </section>`;
    document.getElementById('retry').onclick = () => renderRoom(id);
  }
}

function renderMissing() {
  setScene('journal');
  homeBar.hidden = false;
  view.innerHTML = `<section class="pad"><h1>Page not found</h1><p>That page isn't in this journal.</p><p><a class="btn" href="#/journal">Back to Your Story</a></p></section>`;
  focusHeading();
}

function route() {
  const r = parseRoute(location.hash);
  if (r.view === 'cover') renderCover();
  else if (r.view === 'journal') renderJournal();
  else if (r.view === 'room') renderRoom(r.roomId);
  else renderMissing();
}

window.addEventListener('hashchange', route);
route();

// Offline support and "Add to Home Screen". Skipped on file:// and in tests.
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
