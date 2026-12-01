// Genesis Egg room. Phase A: themed placeholder only, no rules yet.
// Next phase turns this into the first real room (eggs, infusions, creature sheets).

export const styles = new URL('./genesis-egg.css', import.meta.url).href;

const EGG_SVG = `
<svg class="ge-egg" viewBox="0 0 300 400" role="img" aria-label="A Genesis Egg, glowing softly">
  <defs>
    <radialGradient id="geShell" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#fff8e6"/><stop offset=".55" stop-color="#e0782c"/><stop offset="1" stop-color="#14283f"/></radialGradient>
    <radialGradient id="geAura" cx="50%" cy="55%" r="55%"><stop offset="0" stop-color="#e0782c" stop-opacity=".7"/><stop offset="1" stop-color="#e0782c" stop-opacity="0"/></radialGradient>
  </defs>
  <ellipse class="ge-glow" cx="150" cy="220" rx="150" ry="180" fill="url(#geAura)"/>
  <ellipse cx="150" cy="372" rx="92" ry="14" fill="#000" opacity=".3"/>
  <path d="M150 40C215 40 255 150 255 245C255 320 210 365 150 365S45 320 45 245C45 150 85 40 150 40Z" fill="url(#geShell)" stroke="#0a1422" stroke-width="2"/>
  <path d="M110 80C95 110 85 140 82 170" stroke="#fff" stroke-opacity=".55" stroke-width="7" fill="none" stroke-linecap="round"/>
</svg>`;

export function render(host, { card, sample }) {
  host.innerHTML = `
    <header class="room-hero">
      ${EGG_SVG}
      <h1>Genesis Egg</h1>
      <p>Your eggs, the creatures that hatch from them, and the places they live.</p>
    </header>
    <div class="room-body">
      <section class="room-section">
        <h2>Your eggs</h2>
        <p>No eggs yet. Starting an egg and its four infusions comes in the next build.</p>
        <button class="btn" type="button" disabled>Start a new egg <span class="tag-later">Next</span></button>
      </section>

      <section class="room-section">
        <h2>Creature card</h2>
        <p>How a finished creature will look. This sample is Bramblegut from the book.</p>
        <label class="toggle"><input type="checkbox" id="geGmView"> Preview what the GM sees</label>
        <div id="geCard"></div>
      </section>

      <section class="room-section">
        <h2>Habitat</h2>
        <p>Pick where your creature lives. Friends' creatures can visit.</p>
        ${card.artPlaceholder('Habitat scene (tavern, campsite…)')}
        <ul class="coming">
          <li>Choose a habitat <span class="tag-later">Later</span></li>
          <li>Friendly visits: stroke, offer a cookie or meat stick <span class="tag-later">Later</span></li>
          <li>Movement follows the creature's Care Score <span class="tag-later">Later</span></li>
        </ul>
      </section>
    </div>`;

  const slot = host.querySelector('#geCard');
  const toggle = host.querySelector('#geGmView');
  const draw = () => (slot.innerHTML = card.cardHTML(sample.SAMPLE_CREATURE, { viewer: toggle.checked ? 'gm' : 'player' }));
  toggle.addEventListener('change', draw);
  draw();
}
