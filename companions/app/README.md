# Your Story: Aelderia companion app

One optional app for the Oberon & Omega books. You open an old journal called **Your Story**, then choose a chapter:

1. **Genesis Egg**: eggs, creatures and their habitats
2. **Arcane Forge**: crafting, armoury and equipment
3. **Ampersand's Apothecaria**: brewing, satchel and diary
4. **Annals of History**: lore your GM reveals

Every book still works without the app.

## Where things stand (Phase A)

- Journal cover, contents page and four themed rooms, built phone first.
- **Genesis Egg is the first real room**, using the 2024 Genesis Eggs rules (`rooms/genesis-egg.rules.js`):
  - Egg: start an egg, the four infusions with their player prompts (Aspect, care, visualisation, name), Hit Die / spell slot / charge / scroll, helpers who pay, exhaustion with 2024 penalties, long rest, hatch.
  - Creature: Hit Die from the mix, level and proficiency from the bonded character, HP (later CON rises only count for new levels), attack and spell numbers, magic allowance by stage, ability increases (earned, usable, banked), flight, reaction budget, Care Score bands, and the commands it has learned or mastered.
  - Stat block: a 2024-style stat block on the creature page, with **Download stat block PDF**. The player's copy never includes GM hidden notes; the GM's copy does. The PDF tool (`vendor/html2pdf.bundle.min.js`, MIT) loads only when the button is pressed.
  - Training: commands, one session per long rest, natural 1 and 20, targets 20/35/50, three demonstrations to master.
  - Secrets: the GM writes secrets and reveals them; the player taps a sealed card to turn it over.
  - Player / GM switch. The GM can edit anything and has a hidden notes box. The player sees results but not the hidden notes.
  - Saved in the browser on that device only, until accounts arrive.
- The other three rooms are still placeholders.
- All data is sample data (`js/mock-data.js`) and shows a red **Sample** badge. The Genesis Egg sample is Bramblegut, taken from the book.
- No artwork yet. Dashed boxes marked **ART PLACEHOLDER** show where art goes.
- No gold, prices or currency, by design.
- Accounts, GM linking and QR codes come in Phase B.

## How it's built

- Plain HTML, CSS and JavaScript. No build step, no packages, £0 hosting (GitHub Pages).
- Opening the app loads only the journal. Each room's code (`rooms/<room>.js`) and styles (`rooms/<room>.css`) download the first time that room is opened.
- Shared pieces: `js/router.js` (pages and rooms), `js/card.js` (the card viewer used by every room).
- Works as a web app: on a phone, use **Add to Home Screen**. Works offline after the first visit (`sw.js`).

## Try it on a computer

```
cd companions/app
node tests/serve.mjs
```

Then open http://localhost:8080

## Tests

```
cd companions/app
npm test
```

Checks the Genesis Eggs maths against the book's examples, a full egg-to-creature run on a phone, the page routes, that rooms load only when opened, the way back to Your Story, GM notes staying hidden from players, and that nothing scrolls sideways on a phone.
