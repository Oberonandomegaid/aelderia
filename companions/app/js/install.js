// "Put Your Story on your home screen": a small help card on the contents page.
// iPhone and iPad Safari have no install button, so they get plain steps.
// Android and desktop Chrome/Edge get a real Install button when the browser offers one.
// Hidden once the journal is already running from the home screen.

const KEY = 'ys-install-v1';
let deferred = null; // the browser's install offer (Android / desktop Chrome)
const listeners = new Set();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    listeners.forEach((fn) => fn());
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    remember('installed');
    listeners.forEach((fn) => fn());
  });
}

function recall() {
  try { return localStorage.getItem(KEY) || ''; } catch { return ''; }
}
function remember(v) {
  try { localStorage.setItem(KEY, v); } catch { /* private mode: fine */ }
}

export function isStandalone(w = window) {
  try {
    if (w.navigator.standalone === true) return true;
    return !!(w.matchMedia && w.matchMedia('(display-mode: standalone)').matches);
  } catch { return false; }
}

// Which steps to show. Exported for tests.
export function platform(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints || 0) {
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
  if (ios) return /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua) ? 'ios-other' : 'ios-safari';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}

const shareIcon = `<svg class="ins-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7.5 7.5L12 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
const plusIcon = `<svg class="ins-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

function steps(kind) {
  if (kind === 'ios-safari') {
    return `<ol class="ins-steps">
      <li>Tap the <b>Share</b> button ${shareIcon}. On iOS 26 it is inside the <b>•••</b> button next to the address bar.</li>
      <li>Scroll down and tap <b>Add to Home Screen</b> ${plusIcon}. If you can't see it, tap <b>View More</b> first.</li>
      <li>Leave <b>Open as Web App</b> switched on, then tap <b>Add</b>.</li>
    </ol>`;
  }
  if (kind === 'ios-other') {
    return `<p>On iPhone and iPad this works best from <b>Safari</b>. Open this page in Safari, then:</p>
      <ol class="ins-steps">
        <li>Tap <b>Share</b> ${shareIcon} (on iOS 26, inside the <b>•••</b> button).</li>
        <li>Tap <b>Add to Home Screen</b> ${plusIcon}, then <b>Add</b>.</li>
      </ol>`;
  }
  if (kind === 'android') {
    return `<ol class="ins-steps">
      <li>Tap the browser menu <b>⋮</b> at the top right.</li>
      <li>Tap <b>Install app</b> or <b>Add to Home screen</b>, then <b>Install</b>.</li>
    </ol>`;
  }
  return `<p>In Chrome or Edge, use the install icon at the end of the address bar, or the browser menu then <b>Install</b>.</p>`;
}

function cardHTML(kind, open) {
  return `
    <section class="install-card" id="installCard" aria-labelledby="installH">
      <h2 id="installH">Put Your Story on your home screen</h2>
      <p>It opens full screen like an app, with its own icon, and keeps working when the signal drops.</p>
      ${deferred ? `<p><button class="btn" type="button" id="installNow">Install Your Story</button></p>` : ''}
      ${open || !deferred ? steps(kind) : ''}
      <p class="ins-soft">The home-screen journal keeps its own sign-in, so sign in once more when you first open it. Everything saved to your account is there.</p>
      <p class="ins-row"><button class="btn ghost small" type="button" id="installLater">Not now</button></p>
    </section>`;
}

function linkHTML() {
  return `<p class="install-again"><button class="link-btn" type="button" id="installShow">How to put Your Story on your home screen</button></p>`;
}

// Fills `slot` (an element on the contents page) and keeps it up to date.
export function mountInstall(slot) {
  if (!slot) return;
  if (isStandalone()) { slot.innerHTML = ''; return; }
  const kind = platform();
  let showing = recall() !== 'later' && recall() !== 'installed';
  const draw = () => {
    if (!slot.isConnected) { listeners.delete(draw); return; }
    slot.innerHTML = showing ? cardHTML(kind, false) : linkHTML();
    slot.querySelector('#installLater')?.addEventListener('click', () => {
      remember('later');
      showing = false;
      draw();
      slot.querySelector('#installShow')?.focus();
    });
    slot.querySelector('#installShow')?.addEventListener('click', () => {
      showing = true;
      draw();
      slot.querySelector('#installH')?.setAttribute('tabindex', '-1');
      slot.querySelector('#installH')?.focus();
    });
    slot.querySelector('#installNow')?.addEventListener('click', async () => {
      const offer = deferred;
      if (!offer) return;
      deferred = null;
      offer.prompt();
      try {
        const { outcome } = await offer.userChoice;
        if (outcome === 'accepted') { remember('installed'); showing = false; }
      } catch { /* ignore */ }
      draw();
    });
  };
  listeners.add(draw);
  draw();
}
