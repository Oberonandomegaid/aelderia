// Arcane Forge room. Phase A: themed placeholder. The armoury layout is drawn
// with empty, labelled slots; no crafting rules are used.

export const styles = new URL('./arcane-forge.css', import.meta.url).href;

const slot = (label) => `<div class="af-slot"><span>${label}</span></div>`;

export function render(host, { card, sample }) {
  host.innerHTML = `
    <header class="room-hero">
      <div class="af-anvil" aria-hidden="true"></div>
      <h1>Arcane Forge</h1>
      <p>Craft with your GM, then show off what you made.</p>
    </header>
    <div class="room-body">
      <section class="room-section">
        <h2>Armoury</h2>
        <p>Your best pieces go on display. Everything else stays in your list below.</p>
        <div class="af-armoury" role="img" aria-label="Armoury layout: weapons rack, mannequin with two pegs, and a three-shelf display case. All empty.">
          <div class="af-rack"><b>Weapons rack</b>${slot('1')}${slot('2')}${slot('3')}</div>
          <div class="af-mannequin"><b>Mannequin</b><div class="af-figure">${slot('Armour')}</div><div class="af-pegs">${slot('Peg')}${slot('Peg')}</div></div>
          <div class="af-case"><b>Display case</b>${slot('Shelf 1')}${slot('Shelf 2')}${slot('Shelf 3')}</div>
        </div>
      </section>

      <section class="room-section">
        <h2>Item card</h2>
        <div id="afCard"></div>
      </section>

      <section class="room-section">
        <h2>Coming to the Forge</h2>
        <ul class="coming">
          <li>Crafting steps from the Arcane Forge book <span class="tag-later">Later</span></li>
          <li>GM scan for the GM's choices <span class="tag-later">Later</span></li>
          <li>Equipment page: what your character is wearing <span class="tag-later">Later</span></li>
          <li>Colour and part choices for your item pictures <span class="tag-later">Later</span></li>
        </ul>
      </section>
    </div>`;
  host.querySelector('#afCard').innerHTML = card.cardHTML(sample.SAMPLE_ITEM);
}
