// Account page: sign in, Player or GM role, friends, your table (for GMs), and using QR codes.
// Loaded only when one of these pages is opened.
import * as cloud from './cloud.js';
import { showCode } from './qr.js';
import * as device from './device-saves.js';
import { CONTACT_EMAIL } from './config.js';

export const styles = new URL('../css/account.css', import.meta.url).href;

const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PENDING = 'ys-pending-code';
// Where to go back to after signing in, when a scanned code (link, trade, page, book, god) needed an account.
const RETURN = 'ys-after-sign-in';
export function returnAfterSignIn(hash) {
  try { sessionStorage.setItem(RETURN, hash); } catch {}
}
// Goes to a page. If the address is already that page (a scanned code, then signing in on the same
// page), the browser sends no change event, so the page is drawn again by hand.
function go(hash) {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
}
const nameOf = (p) => (p?.display_name ? p.display_name : 'Unnamed');
const creatureLabel = (r) => r.name || device.eggName(r.data) || 'Unnamed egg';

function frame(view, inner, { back = '#/journal', backLabel = 'Back to Your Story' } = {}) {
  view.innerHTML = `
    <section class="journal-page acct">
      <header class="page-head">
        <a href="${back}" class="close-book">${backLabel}</a>
        ${inner.head}
      </header>
      ${inner.body}
    </section>`;
}

function say(el, text, kind = 'info') {
  if (!el) return;
  el.textContent = text;
  el.className = `acct-msg ${kind}`;
  el.hidden = !text;
  if (kind === 'error') el.setAttribute('role', 'alert');
  else el.removeAttribute('role');
}

async function busy(btn, fn) {
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Please wait…';
  try {
    return await fn();
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}

// ---------- Account page ----------
export async function renderAccount(view) {
  document.title = 'Account · Your Story';
  if (!cloud.configured()) {
    frame(view, {
      head: '<h1>Account</h1>',
      body: `<section class="acct-card"><h2>Accounts aren’t switched on yet</h2>
        <p>Everything you make is saved in this browser, on this device. Once accounts are switched on you’ll be able to sign in, sync across devices, add friends and link your creatures to your GM.</p></section>`,
    });
    return;
  }
  view.innerHTML = '<section class="loading"><h1>Account</h1><p>Opening…</p></section>';
  let user = null;
  try {
    user = await cloud.currentUser();
  } catch (e) {
    console.error(e);
  }
  if (!user) return renderSignIn(view);
  return renderSignedIn(view, user);
}

function renderSignIn(view, mode = 'in') {
  const pending = sessionStorage.getItem(PENDING);
  frame(view, {
    head: `<h1>${mode === 'in' ? 'Sign in' : 'Make an account'}</h1><p>Save your creatures online, use them on any device, add friends and link to your GM.</p>`,
    body: `
      <section class="acct-card">
        ${pending ? `<p class="acct-msg info">Sign in and code ${esc(pending)} will be used straight after.</p>` : ''}
        <form id="acctForm" class="acct-form" novalidate>
          ${mode === 'up' ? `<label for="acctName">Display name</label>
          <input id="acctName" autocomplete="nickname" maxlength="40" required placeholder="What friends and your GM see">` : ''}
          <label for="acctEmail">Email</label>
          <input id="acctEmail" type="email" autocomplete="email" required>
          <label for="acctPass">Password</label>
          <input id="acctPass" type="password" autocomplete="${mode === 'in' ? 'current-password' : 'new-password'}" minlength="8" required>
          ${mode === 'up' ? `<small>At least 8 characters. Keep it safe: ${cloud.canResetPassword() ? 'you’ll need it to sign in on other devices' : 'password reset by email isn’t set up yet'}.</small>` : ''}
          <p class="acct-msg" id="acctMsg" hidden></p>
          ${mode === 'up' ? '<p class="acct-small">Accounts are for people aged 13 or over. By making one you confirm that’s you. Our <a href="privacy.html">privacy notice</a> says what we keep and how to delete it.</p>' : ''}
          <button class="btn" type="submit">${mode === 'in' ? 'Sign in' : 'Make my account'}</button>
        </form>
        ${mode === 'in' ? '<p class="acct-switch"><button type="button" class="linkish" id="acctForgot">Forgot your password?</button></p>' : ''}
        <p class="acct-switch">${
          mode === 'in'
            ? 'New here? <button type="button" class="linkish" id="acctMode">Make an account</button>'
            : 'Already have one? <button type="button" class="linkish" id="acctMode">Sign in</button>'
        }</p>
        <p class="acct-small">Friends and your GM see your display name, never your email. <a href="privacy.html">Privacy notice</a></p>
      </section>`,
  });
  view.querySelector('#acctForgot')?.addEventListener('click', () => renderForgot(view, view.querySelector('#acctEmail').value.trim()));
  view.querySelector('#acctMode').onclick = () => renderSignIn(view, mode === 'in' ? 'up' : 'in');
  const form = view.querySelector('#acctForm');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = view.querySelector('#acctMsg');
    const email = form.querySelector('#acctEmail').value.trim();
    const pass = form.querySelector('#acctPass').value;
    const name = form.querySelector('#acctName')?.value.trim();
    if (mode === 'up' && !name) return say(msg, 'Choose a display name.', 'error');
    if (!/^\S+@\S+\.\S+$/.test(email)) return say(msg, 'Enter your email address.', 'error');
    if (pass.length < 8) return say(msg, 'Use a password of at least 8 characters.', 'error');
    try {
      await busy(form.querySelector('button[type=submit]'), () => (mode === 'in' ? cloud.signIn(email, pass) : cloud.signUp(email, pass, name)));
    } catch (err) {
      return say(msg, err.message, 'error');
    }
    import('./find-me.js').then((fm) => fm.startHeartbeat()).catch(() => {});
    let back = null;
    try { back = sessionStorage.getItem(RETURN); sessionStorage.removeItem(RETURN); } catch {}
    const code = sessionStorage.getItem(PENDING);
    const scan = sessionStorage.getItem('ys-pending-scan');
    const target = back || (code ? `#/link/${code}` : scan ? `#/scan/${scan}` : null);
    if (target) go(target);
    else renderAccount(view);
  });
  view.querySelector('h1')?.focus?.({ preventScroll: true });
}

// ---------- Forgotten password: email, then code and new password ----------
function renderForgot(view, email = '') {
  const back = () => {
    renderSignIn(view);
    focusTop(view);
  };
  if (!cloud.canResetPassword()) {
    frame(view, {
      head: '<h1>Forgot your password?</h1>',
      body: `<section class="acct-card">
        <p>Password reset by email isn’t switched on yet. Write to <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> from the email address on your account and we’ll help.</p>
        <p>Never send us your password.</p>
        <button type="button" class="btn ghost" id="acctBack">Back to sign in</button></section>`,
    });
    view.querySelector('#acctBack').onclick = back;
    return focusTop(view);
  }
  frame(view, {
    head: '<h1>Forgot your password?</h1><p>We’ll email you a code, then you choose a new one.</p>',
    body: `<section class="acct-card">
      <form id="acctReset" class="acct-form" novalidate>
        <label for="acctResetEmail">Email</label>
        <input id="acctResetEmail" type="email" autocomplete="email" value="${esc(email)}" required>
        <p class="acct-msg" id="acctResetMsg" hidden></p>
        <button class="btn" type="submit">Email me a code</button>
      </form>
      <p class="acct-switch"><button type="button" class="linkish" id="acctBack">Back to sign in</button></p></section>`,
  });
  view.querySelector('#acctBack').onclick = back;
  view.querySelector('#acctReset').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = view.querySelector('#acctResetMsg');
    const to = view.querySelector('#acctResetEmail').value.trim();
    if (!/^\S+@\S+\.\S+$/.test(to)) return say(msg, 'Enter your email address.', 'error');
    try {
      await busy(e.target.querySelector('button'), () => cloud.sendResetCode(to));
    } catch (err) {
      return say(msg, err.message, 'error');
    }
    renderNewPassword(view, to);
  });
  focusTop(view);
}

function renderNewPassword(view, email) {
  let codeUsed = false; // a code works once, so a second try at the password doesn't send it again
  frame(view, {
    head: '<h1>Choose a new password</h1>',
    body: `<section class="acct-card">
      <p>If ${esc(email)} has an account, a code is on its way. Look in your junk folder too.</p>
      <form id="acctNew" class="acct-form" novalidate>
        <label for="acctNewCode">Code from the email</label>
        <input id="acctNewCode" inputmode="numeric" autocomplete="one-time-code" maxlength="12" required>
        <label for="acctNewPass">New password</label>
        <input id="acctNewPass" type="password" autocomplete="new-password" minlength="8" required>
        <small>At least 8 characters. Your other devices will be signed out.</small>
        <p class="acct-msg" id="acctNewMsg" hidden></p>
        <button class="btn" type="submit">Save my new password</button>
      </form>
      <p class="acct-switch"><button type="button" class="linkish" id="acctAgain">Send another code</button></p></section>`,
  });
  view.querySelector('#acctAgain').onclick = () => renderForgot(view, email);
  view.querySelector('#acctNew').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = view.querySelector('#acctNewMsg');
    const code = view.querySelector('#acctNewCode').value.replace(/\D/g, '');
    const pass = view.querySelector('#acctNewPass').value;
    if (!codeUsed && code.length < 6) return say(msg, 'Type the code from the email.', 'error');
    if (pass.length < 8) return say(msg, 'Use a password of at least 8 characters.', 'error');
    try {
      await busy(e.target.querySelector('button'), async () => {
        if (!codeUsed) await cloud.useResetCode(email, code);
        codeUsed = true;
        await cloud.setNewPassword(pass);
      });
    } catch (err) {
      return say(msg, err.message, 'error');
    }
    import('./find-me.js').then((fm) => fm.startHeartbeat()).catch(() => {});
    await renderAccount(view);
    say(view.querySelector('#acctYouMsg'), 'Your new password is saved.');
    focusTop(view);
  });
  focusTop(view);
}

function focusTop(view) {
  const h = view.querySelector('h1');
  h?.setAttribute('tabindex', '-1');
  h?.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

async function renderSignedIn(view, user) {
  let profile, mine, table, friendList, linked;
  try {
    profile = await cloud.myProfile();
    [mine, friendList, table] = await Promise.all([
      cloud.myCreatures(),
      cloud.friends(),
      profile.role === 'gm' ? cloud.tableCreatures() : Promise.resolve([]),
    ]);
    linked = await cloud.myPeople().catch(() => []);
  } catch (e) {
    frame(view, { head: '<h1>Account</h1>', body: `<section class="acct-card"><p class="acct-msg error" role="alert">${esc(e.message)}</p><button class="btn" id="acctRetry">Try again</button></section>` });
    view.querySelector('#acctRetry').onclick = () => renderAccount(view);
    return;
  }
  const active = mine.filter((r) => !r.archived);
  const people = await cloud.profilesByIds([...active.map((r) => r.gm).filter(Boolean), ...table.map((r) => r.owner)]).catch(() => ({}));
  const gm = profile.role === 'gm';

  const creatureItem = (r) => `
    <li class="acct-item">
      <a href="#/room/genesis-egg/${r.id}" class="acct-link"><b>${esc(creatureLabel(r))}</b>
        <span>${r.gm ? `GM: ${esc(nameOf(people[r.gm]))}` : 'No GM linked yet'}</span></a>
      ${r.gm ? `<button type="button" class="btn ghost small" data-unlink="${r.id}">Unlink GM</button>` : ''}
    </li>`;

  const byPlayer = {};
  for (const r of table) (byPlayer[r.owner] ||= []).push(r);
  const tableHTML = Object.entries(byPlayer)
    .map(
      ([owner, rows]) => `<li class="acct-group"><h3>${esc(nameOf(people[owner]))}</h3><ul>${rows
        .map(
          (r) => `<li class="acct-item"><a href="#/room/${roomOf(r)}/${r.id}" class="acct-link"><b>${esc(creatureLabel(r))}</b><span>${esc(r.room === 'arcane-forge' ? `Forger · ${r.data?.rank || 'Initiate'}` : r.room === 'apothecaria' ? `Apothecary · ${(r.data?.brews || []).filter((b) => b.status === 'withGM').length} waiting` : r.data?.creature?.stage || (r.data?.hatched ? '' : 'Egg'))}</span></a>
          <button type="button" class="btn ghost small" data-unlink="${r.id}">Release</button></li>`
        )
        .join('')}</ul></li>`
    )
    .join('');

  frame(view, {
    head: `<h1>Account</h1><p>Signed in as ${esc(nameOf(profile))}</p>`,
    body: `
      <section class="acct-card">
        <h2>You</h2>
        <label for="acctDisplay">Display name</label>
        <input id="acctDisplay" maxlength="40" value="${esc(profile.display_name)}">
        <p class="acct-label" id="acctRoleLbl">I play as</p>
        <div class="acct-seg" role="group" aria-labelledby="acctRoleLbl">
          <button type="button" data-role="player" aria-pressed="${!gm}">Player</button>
          <button type="button" data-role="gm" aria-pressed="${gm}">GM</button>
        </div>
        <p class="acct-small">${gm ? 'As a GM, players at your table hand you their creatures by tapping your name. You can then edit anything on them. Your hidden notes are never shown to players.' : 'Players join their GM’s table once, then hand creatures to the GM by tapping the GM’s name.'}</p>
        <p class="acct-msg" id="acctYouMsg" hidden></p>
        <p class="acct-small">Email: ${esc(user.email || '')} (only you see this)</p>
        <button type="button" class="btn ghost" id="acctOut">Sign out</button>
      </section>

      ${
        device.shouldOffer()
          ? `<section class="acct-card acct-move"><h2>Saved on this device</h2>
              <p>You have ${device.deviceSaves().eggs.length} egg or creature saved in this browser. Move it into your account so it syncs and can be linked to your GM. A copy stays on this device as a backup.</p>
              <p class="acct-msg" id="acctMoveMsg" hidden></p>
              <button type="button" class="btn" id="acctMove">Move to my account</button></section>`
          : ''
      }

      <section class="acct-card">
        <h2>Use a code</h2>
        <p>Got a code from a friend, a GM’s table, or a player linking a creature to you? Type it here. You can also scan their QR code with your phone’s camera.</p>
        <form id="acctCode" class="acct-inline">
          <label for="acctCodeIn" class="sr">Code</label>
          <input id="acctCodeIn" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="e.g. K7M2QX">
          <button class="btn" type="submit">Use code</button>
        </form>
        <p class="acct-msg" id="acctCodeMsg" hidden></p>
      </section>

      ${
        gm
          ? `<section class="acct-card"><h2>Your table</h2>
              ${(() => {
                const ps = linked.filter((p) => p.my_player);
                return ps.length
                  ? `<p class="acct-small">At your table: ${ps.map((p) => `<b>${esc(nameOf(p))}</b>${p.here ? ' (here now)' : ''}`).join(', ')}.</p>`
                  : '<p class="acct-small">Nobody at your table yet. Show your table code (Library, Annals of History).</p>';
              })()}
              ${table.length ? `<ul class="acct-list">${tableHTML}</ul>` : '<p class="acct-small">Nothing handed to you yet. Show players your table code once (Library, Annals of History). Then they tap your name to hand you their creatures, forgers and apothecaries.</p>'}
            </section>`
          : ''
      }

      ${
        !gm
          ? `<section class="acct-card"><h2>Your GMs</h2>
              ${(() => {
                const gms = linked.filter((p) => p.my_gm && p.role === 'gm');
                if (!gms.length) return '<p class="acct-small">Join your GM’s table once: type or scan their table code above. After that you hand things to them by tapping their name, with no more codes.</p>';
                return `<ul class="acct-list">${gms
                  .map(
                    (g) => `<li class="acct-item fm-person${g.here ? ' fm-here' : ''}"><span class="fm-dot" aria-hidden="true"></span>
                      <span class="fm-who"><b>${esc(nameOf(g))}</b><small>${g.here ? 'Here now' : 'Your GM'}</small></span>
                      <button type="button" class="btn small" data-hand-all="${g.id}" data-name="${esc(nameOf(g))}">Hand everything to ${esc(nameOf(g))}</button></li>`
                  )
                  .join('')}</ul>
                  <p class="acct-small">“Hand everything” gives every creature, forger and apothecary that has no GM yet. Or hand them over one at a time with “Link to my GM” inside each one.</p>`;
              })()}
              <p class="acct-msg" id="acctHandMsg" hidden></p>
            </section>`
          : ''
      }

      <section class="acct-card">
        <h2>Your creatures</h2>
        ${active.length ? `<ul class="acct-list">${active.map(creatureItem).join('')}</ul>` : '<p class="acct-small">None yet. Start an egg in <a href="#/room/genesis-egg">Genesis Egg</a>.</p>'}
        <p class="acct-msg" id="acctUnlinkMsg" hidden></p>
      </section>

      <section class="acct-card">
        <h2>Friends</h2>
        <p>Friends can look at each other’s creatures. They can’t change anything, and never see secrets or GM notes.</p>
        <button type="button" class="btn ghost" id="acctFriendCode">Show my friend code</button>
        <div id="acctFriendBox"></div>
        ${
          friendList.length
            ? `<ul class="acct-list">${friendList
                .map(
                  (f) => `<li class="acct-group" data-friend="${f.id}">
                    <div class="acct-row"><h3>${esc(nameOf(f))}</h3>
                      <button type="button" class="btn ghost small" data-see="${f.id}" aria-expanded="false">See creatures</button></div>
                    <div class="acct-friend-creatures" hidden></div>
                    <button type="button" class="linkish acct-remove" data-remove="${f.id}">Remove friend</button>
                  </li>`
                )
                .join('')}</ul>`
            : '<p class="acct-small">No friends added yet.</p>'
        }
      </section>

      <section class="acct-card">
        <h2>Your data</h2>
        <p>Our <a href="privacy.html">privacy notice</a> says what we keep, who can see it and how to ask for a copy.</p>
        <button type="button" class="btn ghost" id="acctDelOpen" aria-expanded="false" aria-controls="acctDel">Delete my account</button>
        <form id="acctDel" class="acct-form acct-del" novalidate hidden>
          <h3>This can’t be undone</h3>
          <p>Deleting your account removes your sign-in and everything saved to it: creatures, forgers, apothecaries, pictures, notes, diary, unlocked pages, friends and trades.</p>
          ${gm ? '<p><b>You’re a GM.</b> Lore, secrets and gods you wrote disappear for your players too. Their own creatures stay with them, with no GM.</p>' : ''}
          <p>Things you’ve already traded stay with the other player, with your name taken off.</p>
          <label for="acctDelPass">Your password</label>
          <input id="acctDelPass" type="password" autocomplete="current-password" required>
          <label class="acct-tick" for="acctDelDevice"><input id="acctDelDevice" type="checkbox" checked> <span>Also clear everything Your Story has saved in this browser</span></label>
          <p class="acct-msg" id="acctDelMsg" hidden></p>
          <button class="btn danger" type="submit">Delete my account for good</button>
          <button class="btn ghost" type="button" id="acctDelKeep">Keep my account</button>
        </form>
      </section>`,
  });

  // Delete my account
  const delOpen = view.querySelector('#acctDelOpen');
  const del = view.querySelector('#acctDel');
  const showDel = (on) => {
    del.hidden = !on;
    delOpen.hidden = on;
    delOpen.setAttribute('aria-expanded', String(on));
    if (!on) del.reset();
    say(view.querySelector('#acctDelMsg'), '');
    (on ? view.querySelector('#acctDelPass') : delOpen).focus();
  };
  delOpen.onclick = () => showDel(true);
  view.querySelector('#acctDelKeep').onclick = () => showDel(false);
  del.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = view.querySelector('#acctDelMsg');
    const pass = view.querySelector('#acctDelPass').value;
    const clear = view.querySelector('#acctDelDevice').checked;
    const keep = view.querySelector('#acctDelKeep');
    if (!pass) return say(msg, 'Type your password first.', 'error');
    keep.disabled = true;
    try {
      await busy(del.querySelector('button[type=submit]'), () => cloud.deleteAccount(pass));
    } catch (err) {
      keep.disabled = false;
      return say(msg, err.message, 'error');
    }
    if (clear) device.clearDevice();
    frame(view, {
      head: '<h1>Your account is deleted</h1>',
      body: `<section class="acct-card"><p>Your sign-in and everything saved to it are gone.${clear ? ' This browser has been cleared too.' : ' Anything saved only in this browser is still here.'}</p>
        <p>Thank you for playing.</p><a class="btn" href="#/journal">Back to Your Story</a></section>`,
    });
    focusTop(view);
  });

  // Your GMs: hand everything with no GM yet to that GM.
  view.querySelectorAll('[data-hand-all]').forEach((b) =>
    b.addEventListener('click', async (e) => {
      const msg = view.querySelector('#acctHandMsg');
      try {
        const n = await busy(e.currentTarget, () => cloud.handAllToGm(b.dataset.handAll));
        say(msg, n ? `Handed ${n} to ${b.dataset.name}.` : 'Everything you have is already with a GM.');
        setTimeout(() => renderAccount(view), 1200);
      } catch (err) {
        say(msg, err.message, 'error');
      }
    })
  );

  // You
  const youMsg = view.querySelector('#acctYouMsg');
  view.querySelector('#acctDisplay').addEventListener('change', async (e) => {
    try {
      await cloud.updateProfile({ display_name: e.target.value });
      say(youMsg, 'Name saved.');
    } catch (err) {
      say(youMsg, err.message, 'error');
    }
  });
  view.querySelectorAll('[data-role]').forEach((b) =>
    b.addEventListener('click', async () => {
      try {
        await cloud.updateProfile({ role: b.dataset.role });
        await renderSignedIn(view, user);
        view.querySelector(`[data-role="${b.dataset.role}"]`)?.focus();
      } catch (err) {
        say(youMsg, err.message, 'error');
      }
    })
  );
  view.querySelector('#acctOut').onclick = async () => {
    await cloud.signOut().catch(() => {});
    renderAccount(view);
  };

  // Move device saves
  view.querySelector('#acctMove')?.addEventListener('click', async (e) => {
    const msg = view.querySelector('#acctMoveMsg');
    try {
      const n = await busy(e.currentTarget, () => device.moveToAccount());
      say(msg, `Moved ${n} into your account.`);
      setTimeout(() => renderSignedIn(view, user), 600);
    } catch (err) {
      say(msg, err.message, 'error');
    }
  });

  // Use a code
  view.querySelector('#acctCode').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = view.querySelector('#acctCodeMsg');
    const code = view.querySelector('#acctCodeIn').value.trim();
    if (!code) return say(msg, 'Type the code first.', 'error');
    try {
      const res = await busy(e.target.querySelector('button'), () => cloud.redeemCode(code));
      await renderSignedIn(view, user);
      say(view.querySelector('#acctCodeMsg'), resultText(res));
    } catch (err) {
      say(msg, err.message, 'error');
    }
  });

  // Unlink / release
  view.querySelectorAll('[data-unlink]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (b.dataset.confirm !== 'yes') {
        b.dataset.confirm = 'yes';
        b.textContent = 'Tap again to confirm';
        return;
      }
      try {
        await cloud.unlinkGm(b.dataset.unlink);
        await renderSignedIn(view, user);
      } catch (err) {
        say(view.querySelector('#acctUnlinkMsg'), err.message, 'error');
      }
    })
  );

  // Friend code
  let stopTimer = null;
  view.querySelector('#acctFriendCode').addEventListener('click', async (e) => {
    const box = view.querySelector('#acctFriendBox');
    try {
      const c = await busy(e.currentTarget, () => cloud.makeCode('friend'));
      stopTimer?.();
      stopTimer = await showCode(box, {
        code: c.code,
        url: cloud.linkUrl(c.code),
        expiresAt: c.expires_at,
        heading: 'Your friend code',
        help: 'Your friend scans this with their phone camera, or types the code in their Account page.',
      });
    } catch (err) {
      box.innerHTML = `<p class="acct-msg error" role="alert">${esc(err.message)}</p>`;
    }
  });

  // Friends' creatures (read only)
  view.querySelectorAll('[data-see]').forEach((b) =>
    b.addEventListener('click', async () => {
      const wrap = b.closest('[data-friend]').querySelector('.acct-friend-creatures');
      const open = b.getAttribute('aria-expanded') === 'true';
      b.setAttribute('aria-expanded', String(!open));
      wrap.hidden = open;
      if (open || wrap.dataset.loaded) return;
      wrap.innerHTML = '<p class="acct-small">Loading…</p>';
      try {
        const rows = await cloud.friendCreatures(b.dataset.see);
        wrap.dataset.loaded = '1';
        wrap.innerHTML = rows.length
          ? `<ul>${rows.map((r) => `<li class="acct-item"><a class="acct-link" href="#/creature/${r.id}"><b>${esc(creatureLabel(r))}</b><span>${r.room === 'arcane-forge' ? 'Armoury (read only)' : r.room === 'apothecaria' ? 'Brews (read only)' : 'Look (read only)'}</span></a></li>`).join('')}</ul>`
          : '<p class="acct-small">No creatures yet.</p>';
      } catch (err) {
        wrap.innerHTML = `<p class="acct-msg error">${esc(err.message)}</p>`;
      }
    })
  );
  view.querySelectorAll('[data-remove]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (b.dataset.confirm !== 'yes') {
        b.dataset.confirm = 'yes';
        b.textContent = 'Tap again to remove this friend';
        return;
      }
      await cloud.removeFriend(b.dataset.remove).catch(() => {});
      renderSignedIn(view, user);
    })
  );
}

function resultText(res) {
  if (res?.kind === 'gm') return `Linked. ${res.creature_name || 'The creature'} (${res.owner_name || 'a player'}) is now at your table.`;
  if (res?.kind === 'friend') return `You and ${res.owner_name || 'your friend'} are now friends.`;
  if (res?.kind === 'table') return `You joined ${res.owner_name || 'your GM'}’s table. Lore they reveal to you appears in the Annals of History.`;
  return 'Done.';
}

// ---------- A code opened from a QR (#/link/CODE) ----------
export async function renderLink(view, code) {
  document.title = 'Use a code · Your Story';
  if (!cloud.configured()) return renderAccount(view);
  const user = await cloud.currentUser().catch(() => null);
  if (!user) {
    sessionStorage.setItem(PENDING, code);
    returnAfterSignIn(`#/link/${code}`);
    return renderSignIn(view);
  }
  sessionStorage.removeItem(PENDING);
  frame(view, {
    head: '<h1>Use this code?</h1>',
    body: `<section class="acct-card">
      <p class="code-big">${esc(code)}</p>
      <p>This links a creature to you as its GM, adds a friend, or seats you at a GM’s table, depending on who made it.</p>
      <p class="acct-msg" id="linkMsg" hidden></p>
      <div class="acct-row"><button class="btn" id="linkGo" type="button">Use code</button><a class="btn ghost" href="#/account">Not now</a></div>
    </section>`,
  });
  view.querySelector('#linkGo').addEventListener('click', async (e) => {
    const msg = view.querySelector('#linkMsg');
    try {
      const res = await busy(e.currentTarget, () => cloud.redeemCode(code));
      const next =
        res.kind === 'gm'
          ? `<a class="btn" href="#/room/${esc(await linkedRoom(res.creature_id))}/${esc(res.creature_id)}">Open ${esc(res.creature_name || 'the creature')}</a>`
          : res.kind === 'table'
            ? '<a class="btn" href="#/room/annals">Open the Annals of History</a>'
            : '<a class="btn" href="#/account">See your friends</a>';
      view.querySelector('.acct-card').innerHTML = `<h2>Done</h2><p>${esc(resultText(res))}</p><p>${next}</p>`;
    } catch (err) {
      say(msg, err.message, 'error');
    }
  });
}

// Which room a linked record belongs to (a Genesis creature, an Arcane Forge forger or an Apothecaria apothecary).
const roomOf = (r) => (r?.room === 'arcane-forge' || r?.room === 'apothecaria' ? r.room : 'genesis-egg');
async function linkedRoom(id) {
  const row = await cloud.getCreature(id).catch(() => null);
  return roomOf(row);
}

// ---------- A friend's creature, read only (#/creature/ID) ----------
export async function renderCreature(view, id) {
  document.title = 'Creature · Your Story';
  const user = cloud.configured() ? await cloud.currentUser().catch(() => null) : null;
  if (!user) return renderAccount(view);
  view.innerHTML = '<section class="loading"><h1>Creature</h1><p>Opening…</p></section>';
  let row = null;
  let owner = null;
  try {
    row = await cloud.getCreature(id);
    if (row) owner = (await cloud.profilesByIds([row.owner]))[row.owner];
  } catch (e) {
    console.error(e);
  }
  if (!row) {
    frame(view, { head: '<h1>Not found</h1>', body: '<section class="acct-card"><p>This creature isn’t shared with you.</p></section>' }, { back: '#/account', backLabel: 'Back to Account' });
    return;
  }
  if (row.owner === user.id || row.gm === user.id || row.room === 'arcane-forge' || row.room === 'apothecaria') {
    location.hash = `#/room/${roomOf(row)}/${row.id}`;
    return;
  }
  const egg = row.data || {};
  let block = '';
  if (egg.hatched && egg.creature) {
    const ge = await import('../rooms/genesis-egg.js');
    ensureCss(ge.styles);
    block = `<div class="room-genesis-egg acct-sb">${ge.statBlockHTML(egg, false)}</div>`;
  } else {
    block = `<p>Still an egg: ${Math.min((egg.infusions || []).length, 4)} of 4 infusions made.</p>`;
  }
  frame(
    view,
    {
      head: `<h1>${esc(creatureLabel(row))}</h1><p>${esc(nameOf(owner))}’s creature · read only</p>`,
      body: `<section class="acct-card">${block}</section>`,
    },
    { back: '#/account', backLabel: 'Back to Account' }
  );
}

function ensureCss(href) {
  if (document.querySelector(`link[data-room-css="${href}"]`)) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = href;
  l.dataset.roomCss = href;
  document.head.appendChild(l);
}
