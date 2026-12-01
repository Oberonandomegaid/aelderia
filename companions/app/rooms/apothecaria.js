// Ampersand's Apothecaria room. Phase A: themed placeholder, no brewing rules.

export const styles = new URL('./apothecaria.css', import.meta.url).href;

export function render(host, { card, sample }) {
  const bottles = ['#3fa36b', '#c9a14a', '#7a5ab8', '#c0563a', '#3a8fb8'];
  host.innerHTML = `
    <header class="room-hero">
      <div class="ap-shelf" aria-hidden="true">${bottles.map((c) => `<span style="--c:${c}"></span>`).join('')}</div>
      <h1>Ampersand's Apothecaria</h1>
      <p>Brew from what you gather, keep it in your satchel, note what happened.</p>
    </header>
    <div class="room-body">
      <section class="room-section">
        <h2>Your satchel</h2>
        <p>Empty for now. Brews you make will be kept here.</p>
        ${card.artPlaceholder('Satchel')}
      </section>
      <section class="room-section">
        <h2>Brew card</h2>
        <div id="apCard"></div>
      </section>
      <section class="room-section">
        <h2>Coming to the Apothecaria</h2>
        <ul class="coming">
          <li>Brewing steps from the Apothecaria book <span class="tag-later">Later</span></li>
          <li>Drink or use a brew and remove it <span class="tag-later">Later</span></li>
          <li>A short diary of what each brew did <span class="tag-later">Later</span></li>
        </ul>
      </section>
    </div>`;
  host.querySelector('#apCard').innerHTML = card.cardHTML(sample.SAMPLE_PREPARATION);
}
