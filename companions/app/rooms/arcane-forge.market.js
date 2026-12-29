// The Market, inside the Arcane Forge: player-to-player trading (3 Dec 2026).
import { peopleHTML } from '../js/find-me.js';
// Swap or give finished Forge items, Forge materials, Apothecaria brews, herbs and binders.
// No gold, prices or wallets anywhere in the app: people agree any payment at the table.
// One flow: start a trade (show a code as a QR, or send it to a friend) -> each person puts in what they
// give -> both look at exactly the same trade -> both Agree -> everything moves in one go, or nothing does.
// The checking and moving happens in the database (trade_* functions in supabase/schema.sql), never here.

import * as cloud from '../js/cloud.js';
import * as D from './arcane-forge.design.js';

const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, d = 0) => (v === '' || v == null || Number.isNaN(Number(v)) ? d : Number(v));
const fmt = (n) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10));
const plural = (n, one, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;
const KIND = { drink: 'Drinkable', throw: 'Throwable', ointment: 'Ointment' };
const POLL_MS = 4000;

const when = (iso) => {
  try {
    return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
};
const expired = (t) => t.status === 'open' && Date.parse(t.expires_at) <= Date.now();

// One line naming a thing in a trade.
export function thingName(x) {
  const e = x.thing || {};
  if (x.list === 'items') return e.name || e.label || 'Item';
  if (x.list === 'materials') return `${fmt(num(x.qty))} ${e.unit || 'pieces'} · ${D.matName(e)}`;
  if (x.list === 'potions') return e.name || 'Brew';
  if (x.list === 'herbs') return `${plural(num(x.qty), 'handful')} of ${e.plant}`;
  if (x.list === 'binders') return `${fmt(num(x.qty))} × ${e.binder}`;
  return 'Something';
}

// The small card each person sees for a thing: exactly what will move.
export function thingCard(x) {
  const e = x.thing || {};
  const rows = [];
  let kind = '';
  let words = '';
  if (x.list === 'items') {
    kind = e.label || 'Item';
    rows.push(['Rarity', e.rarity === 'Mundane' ? 'Plain (no magic)' : e.rarity || '']);
    rows.push(['Attunement', e.attune ? 'Required' : 'Not required']);
    if (e.flawed) rows.push(['Made', 'With a flaw']);
    if (e.madeBy) rows.push(['Made by', e.madeBy]);
    words = e.text || '';
  } else if (x.list === 'materials') {
    kind = 'Material';
    rows.push(['Rarity', e.rarity || '']);
    rows.push(['Kind', e.category || '']);
    if (e.note) words = e.note;
  } else if (x.list === 'potions') {
    kind = KIND[e.kind] || 'Brew';
    if (e.kind === 'ointment') rows.push(['Uses left', `${num(e.usesLeft, 3)} of 3`]);
    if (e.saveDC) rows.push(['Save DC', e.saveDC]);
    if (e.damage) rows.push(['Damage', e.damage]);
    if (e.flawed) rows.push(['Brewed', 'With a flaw']);
    words = e.effect || '';
  } else if (x.list === 'herbs') kind = 'Herbs';
  else if (x.list === 'binders') kind = 'Binder';
  return `<article class="mk-thing mk-${esc(x.list)}">
    <p class="card-kind">${esc(kind)}</p>
    <h4>${esc(thingName(x))}</h4>
    ${rows.length ? `<dl class="card-fields">${rows.filter(([, v]) => v !== '').map(([l, v]) => `<div><dt>${esc(l)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
    ${words ? `<p class="mk-words">${esc(words)}</p>` : ''}
  </article>`;
}

// Everything a person could put in a trade, from their forger and apothecary records.
// Set-aside stock (open projects and brews) never shows, matching the database's own check.
export function tradeable({ forge, apoth, availableMat, freeHerb }) {
  const out = [];
  if (forge) {
    const f = forge.data;
    const bases = new Set((f.projects || []).map((p) => p.baseId).filter(Boolean));
    for (const it of f.items || []) {
      if (it.gone || bases.has(it.id)) continue;
      const worn = Object.values(f.equip || {}).includes(it.id);
      out.push({ group: 'Armoury', creature: forge.id, list: 'items', id: it.id, max: 1, thing: it, note: it.attuned ? 'Attuned now: that ends if it goes.' : worn ? 'Worn now: it comes off if it goes.' : '' });
    }
    for (const m of f.materials || []) {
      if (m.gone) continue;
      const left = availableMat(f, m);
      if (left > 0) out.push({ group: 'Inventory', creature: forge.id, list: 'materials', id: m.id, max: left, thing: m, note: left < num(m.qty) ? `${fmt(num(m.qty) - left)} set aside for a project.` : '' });
    }
  }
  if (apoth) {
    const a = apoth.data;
    for (const p of a.potions || []) if (!p.gone) out.push({ group: 'Satchel: brews', creature: apoth.id, list: 'potions', id: p.id, max: 1, thing: p, note: '' });
    for (const [list, key, type] of [['herbs', 'plant', 'herb'], ['binders', 'binder', 'binder']]) {
      for (const r of a[list] || []) {
        if (r.gone || num(r.qty) <= 0) continue;
        const left = Math.max(0, Math.min(num(r.qty), freeHerb(a, type, r[key])));
        if (left > 0) out.push({ group: list === 'herbs' ? 'Satchel: herbs' : 'Satchel: binders', creature: apoth.id, list, id: r.id, max: left, thing: r, note: left < num(r.qty) ? `${fmt(num(r.qty) - left)} set aside for a brew.` : '' });
      }
    }
  }
  return out;
}

export function createMarket({ upgradeForge, refresh }) {
  const st = {
    view: 'list', // list | start | trade | pick
    me: null,
    trades: [],
    trade: null,
    code: '',
    qr: '',
    friends: null,
    stock: null,
    picks: {},
    msg: '',
    err: '',
    busy: false,
    armed: '',
    seenDone: new Set(),
    startCode: '',
    loaded: false,
  };
  let el = null;
  let poll = null;

  const youAreA = (t) => t.a === st.me?.id;
  const party = (t) => st.me && (t.a === st.me.id || t.b === st.me.id);
  const other = (t) => (youAreA(t) ? t.b_name || (t.b ? 'the other player' : '') : t.a_name || 'the other player');
  const mineOf = (t) => (youAreA(t) ? t.a_things : t.b_things) || [];
  const theirsOf = (t) => (youAreA(t) ? t.b_things : t.a_things) || [];
  const myOk = (t) => (youAreA(t) ? t.a_ok : t.b_ok);
  const theirOk = (t) => (youAreA(t) ? t.b_ok : t.a_ok);

  function statusText(t) {
    if (t.status === 'done') return 'Done';
    if (t.status === 'cancelled') return 'Called off';
    if (expired(t)) return 'Ran out of time';
    if (!party(t)) return 'Open';
    if (!t.b) return 'Waiting for someone to scan the code';
    if (myOk(t)) return `Waiting for ${other(t)} to agree`;
    if (theirOk(t)) return `${other(t)} has agreed. Your turn`;
    return 'Talking it over';
  }

  // ----- Loading -----
  async function loadTrades() {
    st.trades = await cloud.myTrades();
  }
  async function loadStock() {
    const [forges, apoths, A] = await Promise.all([cloud.myCreatures('arcane-forge'), cloud.myCreatures('apothecaria'), import('./apothecaria.js')]);
    const forge = forges.find((r) => !r.archived) || null;
    const apoth = apoths.find((r) => !r.archived) || null;
    st.stock = tradeable({
      forge: forge && { id: forge.id, data: upgradeForge(structuredClone(forge.data || {})) },
      apoth: apoth && { id: apoth.id, data: A.upgrade(structuredClone(apoth.data || {})) },
      availableMat: (f, m) => D.available(f, m),
      freeHerb: (a, type, name) => A.free(a, type, name),
    });
  }
  async function openTrade(id) {
    st.trade = await cloud.getTrade(id);
    st.view = 'trade';
    st.code = '';
    st.qr = '';
    if (st.trade && youAreA(st.trade) && !st.trade.b && st.trade.status === 'open' && !expired(st.trade)) {
      st.code = (await cloud.tradeCode(id)) || '';
      if (st.code) {
        const { qrSVG } = await import('../js/qr.js');
        st.qr = await qrSVG(cloud.tradeUrl(st.code), 'QR code for this trade');
      }
    }
    watch();
  }

  // Keep the open trade fresh while both people are looking at it.
  function watch() {
    clearInterval(poll);
    poll = setInterval(async () => {
      if (!el?.isConnected) return stop();
      if (st.view !== 'trade' || !st.trade || st.trade.status !== 'open' || st.busy || document.hidden) return;
      try {
        const t = await cloud.getTrade(st.trade.id);
        if (!t) return;
        const changed = t.version !== st.trade.version || t.a_ok !== st.trade.a_ok || t.b_ok !== st.trade.b_ok || t.status !== st.trade.status || t.b !== st.trade.b;
        if (!changed) return;
        if (t.b && !st.trade.b) st.code = '';
        st.trade = t;
        await afterDone(t);
        paint();
      } catch {
        /* offline: try again */
      }
    }, POLL_MS);
  }
  function stop() {
    clearInterval(poll);
    poll = null;
  }
  async function afterDone(t) {
    if (t.status !== 'done' || st.seenDone.has(t.id)) return;
    st.seenDone.add(t.id);
    st.stock = null;
    await refresh?.();
  }

  // ----- Screens -----
  function signedOutHTML() {
    return `<section class="room-section">
      <h2>The Market</h2>
      <p>Swap or give items with another player. Both of you see exactly the same trade, both agree, and everything changes hands in one go.</p>
      <p><b>Sign in to trade.</b> Trades need an account so both people can agree from their own phones.</p>
      ${st.pendingCode ? `<p class="af-soft">Sign in and trade ${esc(st.pendingCode)} opens straight after.</p>` : ''}
      <p><a class="btn" href="#/account">Sign in</a></p>
      ${noGold()}
    </section>`;
  }
  const noGold = () => '<p class="af-soft mk-gold">No gold in the app. Agree any payment at the table; the app only moves what changes hands.</p>';
  const banner = () => `${st.err ? `<p class="af-warn" role="alert">${esc(st.err)}</p>` : ''}${st.msg ? `<p class="af-banner" role="status">${esc(st.msg)}</p>` : ''}`;
  const back = (label = 'The Market', act = 'mk-list') => `<nav class="af-crumb"><button type="button" class="btn ghost small" data-act="${act}">‹ ${esc(label)}</button></nav>`;

  function rowHTML(t) {
    const mine = party(t);
    const give = (mine ? mineOf(t) : t.a_things).map(thingName);
    const get = (mine ? theirsOf(t) : t.b_things).map(thingName);
    const who = mine ? (other(t) ? `With ${esc(other(t))}` : 'New trade') : `${esc(t.a_name || 'A player')} and ${esc(t.b_name || 'someone')}`;
    const sum = mine
      ? `${give.length ? `You give ${esc(give.join(', '))}` : 'You give nothing'} · ${get.length ? `you get ${esc(get.join(', '))}` : 'you get nothing'}`
      : `${esc(t.a_name)} gives ${esc(give.join(', ') || 'nothing')} · ${esc(t.b_name || 'the other player')} gives ${esc(get.join(', ') || 'nothing')}`;
    return `<li><button type="button" class="mk-row" data-act="mk-open" data-id="${esc(t.id)}">
      <span class="mk-row-who">${who}</span>
      <span class="mk-row-sum">${sum}</span>
      <span class="mk-row-st ${t.status === 'done' ? 'ok' : ''}">${esc(statusText(t))} · ${esc(when(t.done_at || t.updated_at))}</span>
    </button></li>`;
  }

  function listHTML() {
    const mine = st.trades.filter(party);
    const open = mine.filter((t) => t.status === 'open' && !expired(t));
    const past = mine.filter((t) => !(t.status === 'open' && !expired(t)));
    const table = st.trades.filter((t) => !party(t));
    return `<section class="room-section">
      <h2>The Market</h2>
      <p>Swap or give items with another player: finished items, materials, brews, herbs and binders. You both see the same trade, both agree, and everything changes hands in one go. If anything has changed, nothing moves.</p>
      ${banner()}
      <div class="af-actions"><button type="button" class="btn" data-act="mk-start">Start a trade</button></div>
      <form class="mk-join" data-form="mk-join">
        <div class="af-field"><label for="mkCode">Got a trade code?</label><input id="mkCode" autocomplete="off" autocapitalize="characters" maxlength="8" placeholder="e.g. KX4P2M"></div>
        <button type="submit" class="btn ghost">Join the trade</button>
      </form>
      ${noGold()}
    </section>
    <section class="room-section">
      <h2>Open trades</h2>
      ${open.length ? `<ul class="mk-list">${open.map(rowHTML).join('')}</ul>` : '<p class="af-soft">None open.</p>'}
    </section>
    ${table.length ? `<section class="room-section"><h2><span class="af-gm-tag">GM</span> Trades at your table</h2><p class="af-soft">You can see these; only the two players change them.</p><ul class="mk-list">${table.map(rowHTML).join('')}</ul></section>` : ''}
    <section class="room-section">
      <details class="af-add" ${past.length && !open.length ? 'open' : ''}><summary>Your trade history (${past.length})</summary>
        <p class="af-soft">Only you (and your GM) can see this.</p>
        ${past.length ? `<ul class="mk-list">${past.map(rowHTML).join('')}</ul>` : '<p class="af-soft">No finished trades yet.</p>'}
      </details>
    </section>`;
  }

  function startHTML() {
    const people = st.people || [];
    return `${back()}
    <section class="room-section">
      <h2>Start a trade</h2>
      <p>Who with? Tap their name. People with a green dot have the app open now.</p>
      ${peopleHTML(people, {
        button: (p) => `<button type="button" class="btn small" data-act="mk-new" data-with="${esc(p.id)}">Trade</button>`,
        empty: '<p class="af-soft">Nobody linked yet. Add a friend in <a href="#/account" class="linkish">Account</a>, or join your GM’s table, and they’ll be here from then on.</p>',
      })}
      <h3>Someone new?</h3>
      <div class="af-actions"><button type="button" class="btn ghost" data-act="mk-new">Show a code</button></div>
      <p class="af-soft">They scan the QR code (or type the code) once. After the trade, add them as a friend so next time you just tap their name.</p>
    </section>`;
  }

  function tradeHTML() {
    const t = st.trade;
    if (!t) return `${back()}<section class="room-section"><p>That trade isn’t shared with you.</p></section>`;
    if (!party(t)) {
      return `${back()}<section class="room-section"><h2><span class="af-gm-tag">GM</span> ${esc(t.a_name)} and ${esc(t.b_name || 'someone')}</h2>
        <p><b>${esc(statusText(t))}</b>${t.done_at ? ` · ${esc(when(t.done_at))}` : ''}</p>
        <h3>${esc(t.a_name)} gives</h3>${t.a_things.map(thingCard).join('') || '<p class="af-soft">Nothing.</p>'}
        <h3>${esc(t.b_name || 'The other player')} gives</h3>${t.b_things.map(thingCard).join('') || '<p class="af-soft">Nothing.</p>'}
      </section>`;
    }
    const open = t.status === 'open' && !expired(t);
    const mine = mineOf(t);
    const theirs = theirsOf(t);
    const name = other(t);
    let head = '';
    if (t.status === 'done') {
      head = `<div class="mk-done" role="status"><p class="mk-done-title">Done. Everything has changed hands.</p>
        <p>${mine.length ? `You gave ${esc(mine.map(thingName).join(', '))}.` : 'You gave nothing.'} ${theirs.length ? `You got ${esc(theirs.map(thingName).join(', '))}.` : ''}</p>
        ${theirs.some((x) => x.list === 'items' && x.thing?.attune) ? '<p class="af-soft">An item that needs attunement arrives unattuned. Attune it in the usual way, then tick it in the Armoury.</p>' : ''}
        <p class="af-soft">Find what you got in your ${[theirs.some((x) => x.room === 'arcane-forge') ? 'Armoury and Inventory' : '', theirs.some((x) => x.room === 'apothecaria') ? 'Satchel in the Apothecaria' : ''].filter(Boolean).join(' and ') || 'things'}.</p></div>`;
    } else if (!open) {
      head = `<p class="af-banner" role="status">${t.status === 'cancelled' ? 'This trade was called off. Nothing moved.' : 'This trade ran out of time. Nothing moved. Start a new one if you still want to swap.'}</p>`;
    } else if (!t.b) {
      head = `<div class="code-panel mk-code">
          <h3>Show this to the other player</h3>
          ${st.qr ? `<div class="code-qr">${st.qr}</div>` : ''}
          <p class="code-big" aria-label="Trade code">${esc(st.code)}</p>
          <p class="code-help">They scan it, or type the code in their Market. It works once, for 24 hours.</p>
        </div>`;
    }
    const agreeLine = t.b
      ? `<ul class="mk-agree">
          <li class="${myOk(t) ? 'ok' : ''}">You: ${myOk(t) ? 'agreed ✓' : 'not agreed yet'}</li>
          <li class="${theirOk(t) ? 'ok' : ''}">${esc(name)}: ${theirOk(t) ? 'agreed ✓' : 'not agreed yet'}</li>
        </ul>`
      : '';
    const empty = !mine.length && !theirs.length;
    return `${back()}
    <section class="room-section mk-trade">
      <h2>${t.b ? `Trade with ${esc(name)}` : 'New trade'}</h2>
      <p class="af-soft">${esc(statusText(t))}${open ? ` · open until ${esc(when(t.expires_at))}` : ''}</p>
      ${banner()}
      ${t.problem && open ? `<p class="af-warn" role="alert">${esc(t.problem)}</p>` : ''}
      ${head}
      <div class="mk-sides">
        <div class="mk-side">
          <h3>You give</h3>
          ${mine.map(thingCard).join('') || '<p class="af-soft">Nothing yet. Leave this empty for a gift to you.</p>'}
          ${open ? `<button type="button" class="btn ghost small" data-act="mk-pick">${mine.length ? 'Change what you give' : 'Choose what you give'}</button>` : ''}
        </div>
        <div class="mk-side">
          <h3>You get</h3>
          ${t.b ? theirs.map(thingCard).join('') || `<p class="af-soft">Nothing yet. ${open ? `${esc(name)} can add things, or leave it empty to give you a gift.` : ''}</p>` : '<p class="af-soft">Once they join, you’ll see what they give here.</p>'}
        </div>
      </div>
      ${open && t.b ? `${agreeLine}
        <p class="af-soft">Talk it over out loud. If either of you changes anything, both agreements clear.</p>
        <div class="af-actions">${myOk(t) ? `<p class="mk-waiting">You’ve agreed. Waiting for ${esc(name)}.</p>` : `<button type="button" class="btn" data-act="mk-agree" ${empty || st.busy ? 'disabled' : ''}>Agree to this trade</button>`}</div>` : ''}
      ${open ? `<p class="mk-cancel"><button type="button" class="btn ghost small ${st.armed === 'cancel' ? 'armed' : ''}" data-act="mk-cancel">${st.armed === 'cancel' ? 'Tap again to call it off' : 'Call off this trade'}</button></p>` : ''}
      ${noGold()}
    </section>`;
  }

  function pickHTML() {
    const t = st.trade;
    const rows = st.stock || [];
    const groups = [...new Set(rows.map((r) => r.group))];
    const key = (r) => `${r.creature}:${r.list}:${r.id}`;
    const pickRow = (r) => {
      const k = key(r);
      const on = k in st.picks;
      const counted = !['items', 'potions'].includes(r.list);
      const label = counted ? thingName({ list: r.list, thing: r.thing, qty: r.max }) : thingName({ list: r.list, thing: r.thing });
      return `<li class="mk-pick ${on ? 'on' : ''}">
        <label class="af-check"><input type="checkbox" data-pick-key="${esc(k)}" ${on ? 'checked' : ''}> <span>${esc(label)}${counted ? ' <span class="mk-free">free to trade</span>' : ''}</span></label>
        ${r.note ? `<small class="af-soft">${esc(r.note)}</small>` : ''}
        ${counted && on ? `<div class="af-field mk-qty"><label for="mkQ-${esc(r.id)}">How many?</label><input id="mkQ-${esc(r.id)}" type="number" inputmode="decimal" min="${r.list === 'materials' ? '0.1' : '1'}" step="${r.list === 'materials' ? 'any' : '1'}" max="${r.max}" value="${esc(st.picks[k])}" data-pick-qty="${esc(k)}"></div>` : ''}
      </li>`;
    };
    return `${back('Back to the trade', 'mk-back')}
    <section class="room-section">
      <h2>What do you give?</h2>
      <p class="af-soft">Only things free to trade are shown. Anything set aside for a Forge project or a brew stays put.</p>
      ${banner()}
      ${groups.length ? groups.map((g) => `<h3>${esc(g)}</h3><ul class="mk-picks">${rows.filter((r) => r.group === g).map(pickRow).join('')}</ul>`).join('') : '<p>You have nothing to trade yet. Finished items and materials live in the Arcane Forge; brews, herbs and binders in the Apothecaria’s Satchel.</p>'}
      <div class="af-actions"><button type="button" class="btn" data-act="mk-save" ${st.busy ? 'disabled' : ''}>${Object.keys(st.picks).length ? `Put ${Object.keys(st.picks).length === 1 ? 'this' : 'these'} in the trade` : 'Give nothing'}</button></div>
      ${t?.a_ok || t?.b_ok ? '<p class="af-soft">Changing what you give clears both agreements.</p>' : ''}
    </section>`;
  }

  function paint() {
    if (!el?.isConnected) return stop();
    let html;
    if (!st.me) html = signedOutHTML();
    else if (!st.loaded) html = '<section class="room-section"><h2>The Market</h2><p>Opening the Market…</p></section>';
    else html = { list: listHTML, start: startHTML, trade: tradeHTML, pick: pickHTML }[st.view]();
    el.innerHTML = html;
  }

  async function act(fn) {
    st.busy = true;
    st.err = '';
    try {
      await fn();
    } catch (e) {
      st.err = e.message || 'Something went wrong.';
    } finally {
      st.busy = false;
      paint();
    }
  }

  // ----- Events -----
  function wire() {
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || !b.dataset.act.startsWith('mk-')) return;
      const a = b.dataset.act;
      if (a !== 'mk-cancel') st.armed = '';
      st.msg = '';
      if (a === 'mk-list') {
        st.view = 'list';
        st.err = '';
        return act(loadTrades);
      }
      if (a === 'mk-start') {
        st.view = 'start';
        st.err = '';
        return act(async () => {
          // Everyone linked (friends, your GM's table), here-now first. Fetched fresh so the dots are current.
          st.people = await cloud.myPeople().catch(() => cloud.friends().catch(() => []));
        });
      }
      if (a === 'mk-new') {
        return act(async () => {
          const r = await cloud.tradeStart(b.dataset.with || null);
          await openTrade(r.id);
        });
      }
      if (a === 'mk-open') return act(() => openTrade(b.dataset.id));
      if (a === 'mk-back') {
        st.view = 'trade';
        st.err = '';
        return paint();
      }
      if (a === 'mk-pick') {
        return act(async () => {
          st.trade = (await cloud.getTrade(st.trade.id)) || st.trade;
          await loadStock();
          st.picks = Object.fromEntries(mineOf(st.trade).map((x) => [`${x.creature}:${x.list}:${x.id}`, x.qty]));
          st.view = 'pick';
        });
      }
      if (a === 'mk-save') {
        return act(async () => {
          const things = Object.entries(st.picks).map(([k, qty]) => {
            const [creature, list, id] = k.split(':');
            return ['items', 'potions'].includes(list) ? { creature, list, id } : { creature, list, id, qty: num(qty) };
          });
          await cloud.tradeSet(st.trade.id, things);
          st.trade = await cloud.getTrade(st.trade.id);
          st.view = 'trade';
          st.msg = things.length ? 'Your side of the trade is updated.' : 'You give nothing in this trade.';
        });
      }
      if (a === 'mk-agree') {
        return act(async () => {
          const r = await cloud.tradeAgree(st.trade.id, st.trade.version);
          st.trade = await cloud.getTrade(st.trade.id);
          if (r.problem) st.err = r.problem;
          await afterDone(st.trade);
        });
      }
      if (a === 'mk-cancel') {
        if (st.armed !== 'cancel') {
          st.armed = 'cancel';
          return paint();
        }
        st.armed = '';
        return act(async () => {
          await cloud.tradeCancel(st.trade.id);
          st.trade = await cloud.getTrade(st.trade.id);
        });
      }
    });
    el.addEventListener('change', (e) => {
      const k = e.target.dataset.pickKey;
      if (k) {
        if (e.target.checked) {
          const r = (st.stock || []).find((x) => `${x.creature}:${x.list}:${x.id}` === k);
          st.picks[k] = ['items', 'potions'].includes(r?.list) ? 1 : Math.min(1, r?.max || 1);
        } else delete st.picks[k];
        return paint();
      }
      const q = e.target.dataset.pickQty;
      if (q) st.picks[q] = e.target.value;
    });
    el.addEventListener('submit', (e) => {
      if (e.target.dataset.form !== 'mk-join') return;
      e.preventDefault();
      const code = el.querySelector('#mkCode').value;
      if (!code.trim()) return el.querySelector('#mkCode').focus();
      act(async () => {
        const id = await cloud.tradeJoin(code);
        await openTrade(id);
      });
    });
  }

  // ----- Mounting: called after each redraw of the Forge; the Market keeps its own place. -----
  // Opened from a trade code while signed out: keep the code so signing in comes straight back to it.
  const keep = (code) => {
    if (!code) return;
    st.pendingCode = code;
    try { sessionStorage.setItem('ys-after-sign-in', `#/trade/${code}`); } catch {}
  };
  async function first(startCode) {
    if (!cloud.configured() || !cloud.hasSavedSession()) { keep(startCode); return paint(); }
    try {
      st.me = await cloud.currentUser();
      if (!st.me) { keep(startCode); return paint(); }
      paint();
      await loadTrades();
      st.loaded = true;
      if (startCode) {
        try {
          const id = await cloud.tradeJoin(startCode);
          await openTrade(id);
        } catch (e) {
          st.err = e.message;
        }
      }
    } catch (e) {
      st.loaded = true;
      st.err = `Couldn’t reach the Market (${e.message}).`;
    }
    paint();
  }

  let started = false;
  return {
    mount(node, startCode = '') {
      el = node;
      wire();
      if (!started) {
        started = true;
        first(startCode);
      } else {
        paint();
        if (st.view === 'trade') watch();
      }
    },
    stop,
  };
}
