// Annals of History room. Phase A: shows the "turn over a sealed card" idea
// with a sample card. Real reveals come from the GM once accounts exist.

export const styles = new URL('./annals.css', import.meta.url).href;

export function render(host, { card, sample }) {
  host.innerHTML = `
    <header class="room-hero">
      <div class="an-scroll" aria-hidden="true"></div>
      <h1>Annals of History</h1>
      <p>The lore and secrets your adventures uncover.</p>
    </header>
    <div class="room-body">
      <section class="room-section">
        <h2>Sealed by your GM</h2>
        <p>When your GM reveals a secret, it arrives face down. Tap it to turn it over.</p>
        <div id="anReveal">${card.revealCardHTML(sample.SAMPLE_DISCOVERY)}</div>
      </section>
      <section class="room-section">
        <h2>Coming to the Annals</h2>
        <ul class="coming">
          <li>Your GM sends you discoveries <span class="tag-later">Later</span></li>
          <li>A timeline of what you've learned <span class="tag-later">Later</span></li>
        </ul>
      </section>
    </div>`;
  card.wireReveals(host);
}
