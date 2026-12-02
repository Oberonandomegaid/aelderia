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
  - Signed out: saved in the browser on that device. Signed in: saved to the account and synced.
- **Annals of History is the second real room** (needs accounts; signed out it shows a marked sample card):
  - GM: write entries (Discovery or Historical reveal, title, an optional "when in the world" line in the GM's own words, and the text). Every entry is saved **sealed**.
  - GM: show a **table code** (QR, 24 hours) so players join the table. Players whose creature the GM has linked are already at the table.
  - GM: reveal each entry to chosen players, or everyone at the table, and hide it again. See who has turned it over, and preview the card players get. "Put away" hides an entry from the GM's list without deleting it.
  - Player: revealed entries arrive face down under **New from your GM**; tap to turn over. Turned-over entries build a timeline, newest first, filtered by Discoveries or History.
  - No lore is built in. Everything comes from the GM.
- **The History of Aelderia** (first tab of the Annals): a book of blurred pages, one per adventure, in date order (undated ones at the end). Each page shows only its year, a smudge of colour and gibberish script until it is filled in. Scanning the QR code at the end of that adventure (it opens `#/scan/<code>`), or typing the code, fills the page in for that signed-in player; they rub the old ink away with a finger (or press "Reveal the whole page"; with reduced motion it simply appears).
  - The pages' words and their codes are **not in this repository**, which is public. They live in the database, loaded from a private file kept with the project. The app only ever gets a page's words after its code is scanned.
- **Arcane Forge is the third real room**, using the 2024 Arcane Forge rules (`rooms/arcane-forge.rules.js`, from `companions/arcane-forge/homebrewery-source.md`):
  - Forger: rank (Initiate to Grandmaster), crafting XP, trade bonus (+2/+3/+5), maker's mark, blueprints (item family + material family + highest rarity), known recipes, past projects. XP only makes you eligible; the GM confirms a passed trial to promote.
  - Materials bag: structural parts in Crafting Units, special ingredients, binders, tier and Pristine. Harvest helper: DC from the creature's CR, Pristine on a natural 20 or 10 over. Players add their own harvests; the GM can edit them.
  - Workbench (one project at a time): item and CU from the book's tables (reinforce = half, rounded up), blueprint check (disadvantage without one), one rarity above rank (+5 per stage, with the book's warning), binder guide, roll bonus.
  - GM's moment: final rarity, attunement, binder, extra properties and time dice, then one agreed result or three hidden cards (Sound, Refined, Exceptional). Signed in, the cards are kept in the GM's own notes, which players never receive.
  - Rolls are typed in from the real dice: four stages added together (48/56/68/72/80, 100 for a masterpiece), natural 1s cancelled by 20s, Master's Steady Hand, the failure table; or one roll / automatic success for familiar and low-tier work. The GM reveals the earned card; an unused natural 20 reveals all three and the player chooses.
  - After a failure the GM ticks what was lost (optional d6 "what survives" when a binder was used), and can still let a partial, reworked or flawed item be made with a described shortfall.
  - Finish: name, colours, XP suggestion (2d20 / 1d20 / 1d10 / none). The item goes to the armoury; a reinforced or infused base keeps its identity.
  - Armoury: top three weapons on the rack, top armour on the mannequin and next two on pegs, top three accessories in the case; Up/Down changes only what's shown. Item card with **Download PDF** (A5). Equipment page with placeholder slots and the 2024 limit of 3 attuned items.
  - Item pictures are placeholder shapes in the colours you pick. No gold, prices, fees or markets.
  - Signed in, a forger is stored in the creatures table (room `arcane-forge`), so GM linking by QR, friends (read-only armoury) and safe saves work as in the Genesis Egg. No database change needed.
- Apothecaria is still a placeholder.
- All data is sample data (`js/mock-data.js`) and shows a red **Sample** badge. The Genesis Egg sample is Bramblegut, taken from the book.
- No artwork yet. Dashed boxes marked **ART PLACEHOLDER** show where art goes.
- No gold, prices or currency, by design.

## Accounts, friends and GM linking (Phase B)

Switched on once `js/config.js` holds the Supabase Project URL and publishable key (see `supabase/SETUP.md`). Until then the app works exactly as before, on the device only.

- **Account** (from the contents page): sign in or make an account (email and password), set a display name, and choose **Player** or **GM**.
- **Online saves**: creatures save to the account and sync across devices. A creature saved on the device before signing in can be moved into the account; the device copy stays as a backup.
- **Link to my GM**: on the creature, the player shows a QR code (also a 6-letter code). It works for 10 minutes and once only. The GM scans it with their phone camera, or types it on their Account page. The GM must have chosen the GM role.
- **GM**: sees linked creatures under **Your table**, and can edit anything on them: scores, HP, Hit Die, Aspect, training, flavour text, plus hidden notes and secrets. The player keeps the results but loses the GM switch.
- **Secrets**: the GM writes and reveals them; the player taps the sealed card to turn it over.
- **Friends**: swap a friend code (24 hours). Friends can look at each other's creatures, read only.
- **Saves never clash silently**: if the GM and player change the same creature at once, the second save is refused and the latest copy is shown.

What the database enforces (`supabase/schema.sql`, row-level security), whatever the app does:
- GM hidden notes are stored apart from the creature and only the GM who wrote them can read them. They can't be stored inside the shared creature record at all.
- Unrevealed secrets are invisible to the player. The player can only turn over a revealed card.
- Friends can read creatures but not change them, and never see notes or secrets. Strangers see nothing.
- Only a code can link a GM. Nobody can change a creature's owner. Creatures can't be deleted from the app.
- History pages: anyone can see the outline (years and a tiny smudge). The words and art link come back only for pages you unlocked with that page's code, while signed in. Codes are never readable, and one player's scan unlocks the page for that player only.
- Annals lore: only GM-role accounts write it. A player can read an entry only after its GM has revealed it to them, and only players at that GM's table (joined by code, or with a linked creature) can be chosen. Only the player can turn their card over. Hiding an entry again takes it away from the player.

Not enforced by the database yet: once a GM is linked, the app stops the player from making GM edits, but a determined player could still change their own creature's numbers outside the app. Locking individual fields can come later if needed.


## How it's built

- Plain HTML, CSS and JavaScript. No build step, no packages, £0 hosting (GitHub Pages). Accounts use Supabase's free plan.
- Opening the app loads only the journal. Each room's code (`rooms/<room>.js`) and styles (`rooms/<room>.css`) download the first time that room is opened.
- Shared pieces: `js/router.js` (pages and rooms), `js/card.js` (the card viewer used by every room), `js/cloud.js` (accounts and online saves), `js/account.js` (account, friends, your table; loads only when opened).
- Third-party files are in `vendor/` (see `vendor/THIRD-PARTY.md`). Each loads only when needed: Supabase when an account is used, the QR maker when a code is shown, the PDF tool when a PDF is downloaded.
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

Two extra test files check accounts against a real **test** Supabase project and are skipped unless you point them at one (never the live project):

```
YS_TEST_SUPABASE_URL=... YS_TEST_SUPABASE_KEY=... npm test
```

`annals-rules.test.mjs` checks the Annals database rules on a throwaway local Postgres (skipped unless `YS_TEST_PG` is set). `annals-room.test.mjs` runs a GM and two players through the room on a phone, using a test stand-in for the account service (`tests/fake-cloud.js`).

`cloud-rules.test.mjs` proves the database rules (players never get GM notes or unrevealed secrets, friends read only, strangers nothing, codes single use). `cloud-app.test.mjs` runs a player, a GM and a friend in three phone browsers from sign-up to a turned-over secret.

The rest checks the Genesis Eggs maths against the book's examples, a full egg-to-creature run on a phone, the page routes, that rooms load only when opened, the way back to Your Story, GM notes staying hidden from players, and that nothing scrolls sideways on a phone.
