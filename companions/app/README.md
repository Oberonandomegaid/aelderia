# Your Story: Aelderia companion app

One optional app for the Oberon & Omega books. You open an old journal called **Your Story**, then choose a chapter:

1. **Genesis Egg**: eggs, creatures and their habitats
2. **Arcane Forge**: crafting, armoury and equipment
3. **Ampersand's Apothecaria**: brewing, satchel and diary
4. **Annals of History**: lore your GM reveals

Every book still works without the app.

## Where things stand (Phase A)

- Journal cover, contents page and four themed rooms, built phone first.
- Rooms are placeholders. No game rules are used yet, and nothing is saved.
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

Checks the page routes, that rooms load only when opened, the way back to Your Story, GM notes staying hidden from players, and that nothing scrolls sideways on a phone.
