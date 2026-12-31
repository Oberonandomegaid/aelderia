import { ROOMS, parseRoute, roomHref, loadRoom, findRoom } from './router.js';
import * as card from './card.js';
import { chapterArt, pic } from './art.js';
import * as sample from './mock-data.js';
import * as cloud from './cloud.js';
import { mountInstall } from './install.js';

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
        <div class="head-links"><a href="#/" class="close-book">Close the journal</a>${cloud.configured() ? `<a href="#/account" class="close-book acct-entry">${cloud.hasSavedSession() ? 'Account and friends' : 'Sign in'}</a>` : ''}</div>
        <h1>Your Story</h1>
        <p>Choose a chapter.</p>
      </header>
      <ol class="contents">
        ${ROOMS.map(
          (r, i) => `
          <li>
            <a class="entry entry-${r.id}" href="${roomHref(r.id)}" data-room="${r.id}">
              ${chapterArt(r.id) ? `<span class="entry-art">${pic(chapterArt(r.id), '')}</span>` : card.artPlaceholder(r.title)}
              <span class="entry-text">
                <span class="entry-num">Chapter ${['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][i]}</span>
                <span class="entry-title">${r.title}</span>
                <span class="entry-sub">${r.subtitle}</span>
              </span>
            </a>
          </li>`
        ).join('')}
      </ol>
      <div id="installSlot"></div>
      <p class="books-first">Optional companion. Every book works without it.<br><a href="privacy.html">Privacy notice</a></p>
    </section>`;
  mountInstall(document.getElementById('installSlot'));
  focusHeading();
}

async function renderRoom(id, param) {
  const room = findRoom(id);
  setScene(`room ${id}`);
  homeBar.hidden = false;
  document.title = `${room.title} · Your Story`;
  view.innerHTML = `<section class="loading"><h1>${room.title}</h1><p>Opening the chapter…</p></section>`;
  const startHash = location.hash;
  try {
    const mod = await loadRoom(id);
    if (location.hash !== startHash) return; // user moved on while loading
    if (mod.styles) useStyles(mod.styles);
    view.innerHTML = '';
    // GMs: every player's creature, forger or apothecary handed to you, at the top of those rooms.
    if (!param && ['genesis-egg', 'arcane-forge', 'apothecaria'].includes(id) && cloud.configured() && cloud.hasSavedSession()) {
      const strip = document.createElement('div');
      strip.className = 'fm-gm-wrap';
      strip.hidden = true;
      view.appendChild(strip);
      import('./find-me.js').then((fm) => fm.gmPlayers(strip, id)).catch(() => {});
    }
    const host = document.createElement('div');
    host.className = `room room-${id}${reduceMotion() ? '' : ' enter'}`;
    view.appendChild(host);
    await mod.render(host, { card, sample, room, param });
    if (location.hash !== startHash) return;
    focusHeading();
  } catch (err) {
    console.error(err);
    view.innerHTML = `
      <section class="pad">
        <h1>${room.title}</h1>
        <p>This chapter couldn't open. Check your connection and try again.</p>
        <p><button class="btn" id="retry">Try again</button></p>
      </section>`;
    document.getElementById('retry').onclick = () => renderRoom(id, param);
  }
}

function renderMissing() {
  setScene('journal');
  homeBar.hidden = false;
  view.innerHTML = `<section class="pad"><h1>Page not found</h1><p>That page isn't in this journal.</p><p><a class="btn" href="#/journal">Back to Your Story</a></p></section>`;
  focusHeading();
}

// Account, QR codes and friends' creatures: their code loads only when opened.
async function renderAccountPage(r) {
  setScene('journal');
  homeBar.hidden = true;
  const startHash = location.hash;
  try {
    const acct = await import('./account.js');
    if (location.hash !== startHash) return;
    useStyles(acct.styles);
    if (r.view === 'account') await acct.renderAccount(view);
    else if (r.view === 'link') await acct.renderLink(view, r.code);
    else await acct.renderCreature(view, r.id);
    if (location.hash === startHash) focusHeading();
  } catch (err) {
    console.error(err);
    view.innerHTML = `<section class="pad"><h1>Account</h1><p>This page couldn't open. Check your connection and try again.</p><p><a class="btn" href="#/journal">Back to Your Story</a></p></section>`;
  }
}

// A plain # link to a spot on the same page (such as "Skip to content") isn't a page address. Go to the
// spot and keep the real address, so reloading doesn't land on "Page not found".
function samePageLink(e) {
  if (!location.hash || location.hash.startsWith('#/')) return false;
  const old = e?.oldURL ? new URL(e.oldURL).hash : '';
  const spot = document.getElementById(location.hash.slice(1));
  if (!e || !spot) {
    location.replace('#/journal');
    return true;
  }
  history.replaceState(null, '', old || '#/');
  if (!spot.matches('a, button, input, select, textarea, [tabindex]')) spot.setAttribute('tabindex', '-1');
  spot.scrollIntoView({ block: 'start' });
  spot.focus({ preventScroll: true });
  return true;
}

function route(e) {
  if (samePageLink(e)) return;
  const r = parseRoute(location.hash);
  if (r.view === 'cover') renderCover();
  else if (r.view === 'journal') renderJournal();
  else if (r.view === 'room') renderRoom(r.roomId, r.param);
  else if (r.view === 'account' || r.view === 'link' || r.view === 'creature') renderAccountPage(r);
  else renderMissing();
}

window.addEventListener('hashchange', route);
route();
// Obi, the how-to guide: loads after the first page is up, so he never slows the journal down.
import('./guide.js').then((g) => g.start()).catch(() => {});
// Signed in: linked people see you as "here now" while the app is open.
if (cloud.configured() && cloud.hasSavedSession()) import('./find-me.js').then((fm) => fm.startHeartbeat()).catch(() => {});

// Offline support and "Add to Home Screen". Skipped on file:// and in tests.
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
