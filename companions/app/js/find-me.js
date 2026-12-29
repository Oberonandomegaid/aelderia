// Find me: once people are linked (friends, a GM's table), they're picked from a list by name.
// No QR code again for trades or for handing things to your GM. "Here now" = had the app open
// in the last 5 minutes. Phones' web apps can't use Bluetooth, so this works through the account.
import * as cloud from './cloud.js';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nameOf = (p) => p?.display_name || 'Someone';

export function howText(p) {
  const bits = [];
  if (p.my_gm) bits.push('your GM');
  if (p.my_player) bits.push('at your table');
  if (p.tablemate) bits.push('same table');
  if (p.friend) bits.push('friend');
  return bits.join(' · ');
}

// One row per person: a green dot when here now, their name, how you're linked, and a button.
export function peopleHTML(people, { button, empty = '' }) {
  if (!people.length) return empty;
  return `<ul class="fm-people">${people
    .map(
      (p) => `<li class="fm-person${p.here ? ' fm-here' : ''}">
        <span class="fm-dot" aria-hidden="true"></span>
        <span class="fm-who"><b>${esc(nameOf(p))}</b><small>${p.here ? 'Here now · ' : ''}${esc(howText(p))}</small></span>
        ${button(p)}
      </li>`
    )
    .join('')}</ul>`;
}

// Player side: "Link to my GM" shows the GMs whose table you joined. One tap hands it over.
// onCode() shows the old QR code instead (for a GM you haven't linked to yet).
export async function pickGm(box, { rowId, thing, onHanded, onCode }) {
  box.innerHTML = '<p class="fm-soft">Finding your GMs…</p>';
  let gms = [];
  try {
    gms = (await cloud.myPeople()).filter((p) => p.my_gm && p.role === 'gm');
  } catch (err) {
    box.innerHTML = `<p class="fm-warn" role="alert">${esc(err.message)}</p>`;
    return;
  }
  box.innerHTML = `<div class="fm-panel">
    <h3>Hand ${esc(thing)} to your GM</h3>
    ${peopleHTML(gms, {
      button: (p) => `<button type="button" class="btn small" data-fm-hand="${esc(p.id)}">Hand to ${esc(nameOf(p))}</button>`,
      empty: '<p class="fm-soft">No GM linked yet. Join your GM’s table once (they show you their table code) and their name will be here from then on.</p>',
    })}
    <p class="fm-msg" role="status" hidden></p>
    <p class="fm-soft">GM not listed? <button type="button" class="linkish" data-fm-code>Show a code instead</button></p>
  </div>`;
  box.querySelector('[data-fm-code]').onclick = () => onCode();
  box.querySelectorAll('[data-fm-hand]').forEach((b) => {
    b.onclick = async () => {
      const msg = box.querySelector('.fm-msg');
      b.disabled = true;
      try {
        const res = await cloud.handToGm(rowId, b.dataset.fmHand);
        await onHanded(res);
      } catch (err) {
        msg.hidden = false;
        msg.className = 'fm-msg fm-warn';
        msg.textContent = err.message;
        b.disabled = false;
      }
    };
  });
}

// GM side: at the top of Genesis Egg, the Forge and the Apothecaria, every player's thing handed to you.
const WORDS = {
  'genesis-egg': { title: 'Your players’ eggs and creatures', none: 'eggs or creatures' },
  'arcane-forge': { title: 'Your players’ forgers', none: 'forgers' },
  apothecaria: { title: 'Your players’ apothecaries', none: 'apothecaries' },
};
export async function gmPlayers(el, roomId) {
  const words = WORDS[roomId];
  if (!words || !cloud.configured() || !cloud.hasSavedSession()) return;
  let profile, rows, people;
  try {
    profile = await cloud.myProfile();
    if (profile.role !== 'gm') return;
    [rows, people] = await Promise.all([cloud.tableCreatures(), cloud.myPeople()]);
  } catch {
    return;
  }
  if (!el.isConnected) return;
  rows = rows.filter((r) => (r.room || 'genesis-egg') === roomId);
  const players = people.filter((p) => p.my_player);
  const byOwner = new Map();
  rows.forEach((r) => byOwner.set(r.owner, [...(byOwner.get(r.owner) || []), r]));
  const list = players
    .map((p) => ({ p, rows: byOwner.get(p.id) || [] }))
    .concat([...byOwner.keys()].filter((id) => !players.some((p) => p.id === id)).map((id) => ({ p: { id, display_name: '' }, rows: byOwner.get(id) })))
    .sort((a, b) => (b.rows.length > 0) - (a.rows.length > 0) || b.p.here - a.p.here);
  el.hidden = false;
  el.innerHTML = `<details class="fm-gm" open>
    <summary><span class="fm-gm-tag">GM</span> ${esc(words.title)}</summary>
    ${
      list.length
        ? `<ul class="fm-gm-list">${list
            .map(
              ({ p, rows }) => `<li class="${p.here ? 'fm-here' : ''}">
              <p class="fm-gm-name"><span class="fm-dot" aria-hidden="true"></span><b>${esc(nameOf(p))}</b>${p.here ? ' <small>Here now</small>' : ''}</p>
              ${
                rows.length
                  ? `<div class="fm-gm-things">${rows.map((r) => `<a class="btn ghost small" href="#/room/${roomId}/${esc(r.id)}">${esc(r.name || 'Unnamed')}</a>`).join('')}</div>`
                  : `<p class="fm-soft">No ${esc(words.none)} handed to you yet.</p>`
              }
            </li>`
            )
            .join('')}</ul>`
        : '<p class="fm-soft">No players yet. Show your table code once (Library, Annals of History) and players appear here when they hand things to you.</p>'
    }
  </details>`;
}

// While the app is open and signed in, tell linked people you're here (about once a minute).
let beat = null;
export function startHeartbeat() {
  if (beat || !cloud.configured() || !cloud.hasSavedSession()) return;
  const ping = () => {
    if (document.visibilityState === 'visible' && cloud.hasSavedSession()) cloud.iAmHere().catch(() => {});
  };
  ping();
  beat = setInterval(ping, 60000);
  document.addEventListener('visibilitychange', ping);
}
