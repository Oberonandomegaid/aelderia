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
  - Egg: start an egg, the four infusions with their player prompts (Aspect, care, visualisation, name), Hit Die / spell slot / scroll, helpers who pay, exhaustion with 2024 penalties, long rest. The first infusion has a “How did I do this?” box the GM reads. The egg is plain grey until it is first infused. Only the GM hatches it: the player shows a code, the GM scans it.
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
- **Arcane Forge is the third real room**, using the 2024 Arcane Forge rules (`rooms/arcane-forge.rules.js`, from `companions/arcane-forge/homebrewery-source.md`, 31 October 2026 edition). Reworked 2 Dec 2026 to the owner's UX handover: the flow changed, the rules didn't.
  - **Front door, four places:** The Forge, The Armoury (with Equipment), The Market (trading with other players, see below) and Inventory. "Your forger" holds rank, XP, trade, blueprints, specialist organic training, recipes, past projects and the GM settings.
  - **Inventory:** materials typed in by hand (category, rarity, optional origin, quantity in pieces or CU, note). Player-entered or GM-confirmed. Materials picked for a project are set aside so they can't be spent twice; each record keeps a short history. Old bag records are converted on load.
  - **The Forge, one step at a time:** What (weapon / armour / trinket, then the item) → Materials (category → rarity actually held → variant → quantity, from the inventory) → Hope (free text, hoped-for rarity or plain) → Check and send. Projects save as drafts and show their state: Draft saved / Ready to ask GM / Awaiting GM approval / Ready to forge. One project underway at a time (book rule).
  - **Plain items:** a GM setting lets players make plain items without asking. Plain items roll as Common, or the GM can choose no roll for routine work.
  - **GM screen, filled in:** the request (item, materials, hopes, the rules check), the base item (item type, final rarity, attunement, bonus with the book's guide as a warning, a look kept separate from mechanical effect, extra damage dice and when, uses, save DC, limits, binder, time), up to three idea starters from a small editable word list (ideas fill in text only, never numbers), and the results: one agreed result, or Sound / Refined / Exceptional that start "same as the base item". Approve, Review later or Send back. Signed in, the base item and versions are kept in the GM's own notes.
  - **Rolls:** one stage at a time, with the reason for one or two dice on screen (blueprint or not; familiar advantage; both cancelling). Four stages added together, natural 1s and 20s, Master's Steady Hand (also on single rolls), the failure table. An unused natural 20 reveals all three; identical versions are never offered as a choice.
  - **The reveal:** a 2D card built from the approved item, bigger animation for rarer items, Skip animation, and none with reduced motion. Then View in Armoury. Flawed items aren't celebrated.
  - **After a failure:** the GM ticks what is lost; the rest goes back to the inventory (optional d6 for binder or component).
  - Armoury, equipment, attunement limit 3, item PDF, friends' read-only armoury and GM linking work as before. No gold, prices or fees.
- **Ampersand's Apothecaria is the fourth real room**, using the 2024 Apothecaria rules (`rooms/apothecaria.rules.js`). Every herb, binder and d100 entry comes from the book: `rooms/apothecaria.data.js` is generated from `companions/apothecaria/homebrewery-source.md` by `node tools/extract-apothecaria.mjs` (190 herbs in 13 affinities, 36 binders, both d100 tables, each chapter's usage ideas). Agreed with the owner 2 Dec 2026.
  - **Front door:** The Brewing Table, The Satchel and The Diary, plus "Your station": the Pop-Up Potion Producer (tier 1 to 3, so 1 to 3 brews at once; the GM sets the tier) or a town lab (3 at once).
  - **The Satchel:** herbs picked from the book's list (narrowed by affinity), with their part, rarity, effect and severe harvest failure; binders by type; marked found, bought or given (no price). Player-entered or GM-confirmed, with a short history; put away takes two taps and keeps the history. Finished brews show as cards.
  - **The Brewing Table, one step at a time:** Make (drinkable, throwable or ointment) → Pot (1 to 3 handfuls from the satchel; DC 10 / +2 per repeat / +5 per new herb and 16 / 24 / 32 hours shown as you go) → Binder (only that type; says whether it matches a herb's affinity) → Aim (each herb's effect from the book, the chapter's ideas for that kind of brew, default save DC and damage from the rarest herb; the player writes what they're aiming for, or leaves it blank to experiment) → Harmony (only if two herbs oppose, with the reason on screen; one d20 per clashing herb, Alchemist's Supplies proficiency shifts, an aligned binder's d4; Lost / Harmonised / Dominant; perfect harmony flags the GM's optional advantage) → Send. Herbs and binder are set aside so they can't be used twice. States: Draft saved / Ready to ask GM / Awaiting GM / Ready to brew / Brewing x of y hours / Ready for the brewing check.
  - **GM screen, filled in:** the request, the rules, what the book says, and the brew the player gets: name and effect pre-filled from the herbs and the player's aim, save DC, damage and radius (throwable) or duration (ointment) from the book's defaults, advantage (perfect harmony or a lab), an optional **hidden effect** kept in the GM's own notes, and a note. Approve, Review later or Send back. A GM can also set up a draft the player hasn't sent.
  - **Brewing:** start (two taps; uses the ingredients whatever the result), tick off downtime hours by hand, then the brewing check typed from the real dice (two d20 with advantage). Result bands: success, flawed (the GM says how it's weaker), useless (d100 table) and mishap (d100 table, nothing bottled); the GM can always choose something more fitting. A natural 20 lets the GM divide it into two portions.
  - **Brew cards:** placeholder bottles coloured by affinity, effect, save DC, damage, radius or applications. Drink / Throw (two taps) or use one of an ointment's 3 applications. Download PDF (the player's copy). Once a brew with a hidden effect is used, the GM turns it over and the player taps the card to see it.
  - **The Diary:** every brew, use and reveal writes a line; the player adds their own notes.
  - Left out on purpose: foraging and harvesting helpers (players add what they've got), shop prices, lab fees and bargaining. Giving a brew to another player comes later with the shared transfer system.
- **The Hallowed Halls of the Pantheon** (3 Dec 2026, agreed with the owner): the open-air prayer floor from the Silverwood temple, where players discover the gods.
  - The floor: four great inlaid circles, Order (north), Creation (west), Chaos (south) and Entropy (east). Each god has one shrine where its nature falls among the circles: a stone in each ring for the god of that force, the balance god at the exact centre, the Void outside every circle, and knee-to-hip pedestals for the other gods with the god's symbol on top and the name round the edge.
  - Tap a shrine (or use the list of lit shrines, or the keyboard) to walk over and read it: sphere, place on the floor, symbol, nature, teaching, followers, rules and prayer where the books give them.
  - Two shrines are open to everyone (the centre and the Void). The others stay dark, and the ring stones show only their force, until the player **types the god's name** (the name is the code; a `#/shrine/<name>` link works too). Signing in is needed; one player's discovery is theirs alone.
  - **GMs' own gods:** a GM-role account can make a god (name, what they look after, description, a symbol and its words, and the kind of shrine: pedestal, floor stone or tall shrine), tap the floor to place it, change it later or put it away (nothing is deleted). Only players at that GM's table who type the name discover it. A god of the Pantheon's name can't be reused, and each GM's names are unique to them.
  - Offerings (a candle, incense, a gift) are only for show and stay on the device. They change nothing in the game.
  - No names, words or placements are in this repository (the four cosmic gods' names are a puzzle answer in Shadow over Silverwood). They live in the database, loaded from a private file kept with the project. Shrine ids are opaque for the same reason. Symbol art is cut from the approved banners (`rooms/halls-art/`); the four cosmic gods have marked placeholders.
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
- Hallowed Halls: anyone can see where the book's shrines stand and the force of each ring stone. A god's name and words come back only for shrines open to all, or discovered by typing the name while signed in; the list of names is never readable. Only GM-role accounts make gods, only their author edits them, and only players at that GM's table who typed the name can read one.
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

`apothecaria-rules.test.mjs` checks the brewing maths and the book data; `apothecaria-room.test.mjs` runs a brew from satchel to bottle on a phone, switching Player and GM; `apothecaria-cloud.test.mjs` links a GM by code and proves the hidden effect never reaches the player's record before it's turned over.

`annals-rules.test.mjs` checks the Annals database rules on a throwaway local Postgres (skipped unless `YS_TEST_PG` is set). `annals-room.test.mjs` runs a GM and two players through the room on a phone, using a test stand-in for the account service (`tests/fake-cloud.js`).

`cloud-rules.test.mjs` proves the database rules (players never get GM notes or unrevealed secrets, friends read only, strangers nothing, codes single use). `cloud-app.test.mjs` runs a player, a GM and a friend in three phone browsers from sign-up to a turned-over secret.

The rest checks the Genesis Eggs maths against the book's examples, a full egg-to-creature run on a phone, the page routes, that rooms load only when opened, the way back to Your Story, GM notes staying hidden from players, and that nothing scrolls sideways on a phone.

## The Market (3 Dec 2026)

Player-to-player trading, inside the Arcane Forge (`rooms/arcane-forge.market.js`). Open it from the Forge's front door, from **Trade** on an Armoury card, from **Trade with another player** in the Apothecaria's Satchel, or at `#/market`.

- Start a trade: show a code as a QR (`#/trade/<code>`, works once, 24 hours), or send it to a friend.
- Each person puts in what they give: finished items, Forge materials, brews, herbs and binders. Anything set aside for a Forge project or a brew can't be offered.
- Both see exactly the same trade. Any change clears both agreements. When both agree, everything moves in one go; if anything has gone or changed, nothing moves.
- Attunement ends and worn items come off when they move. GM hidden notes stay with the GM.
- The GM sees trades at their table, read only. Each person keeps a private history. No gold anywhere.
- **Give away as a PDF** (on an Armoury card) hands an item to someone without the app: the PDF downloads and the item leaves the Armoury.
- The checking and moving is done by the database: `trade_*` functions at the end of `supabase/schema.sql`. Re-run `schema.sql` in the Supabase SQL Editor after merging. Rules test: `tests/market-rules.test.mjs` (needs `YS_TEST_PG`).


## Artwork

Pictures that already existed are in `art/` (made by `tools/build-art.py`, listed in `js/art.js`):
chapter pictures on the contents page, Forge and Apothecaria door pictures, 26 plant plates from the Apothecaria book, the mishap
picture, the book samples (Bramblegut, the Giantbreaker’s Wrath) and 23 book covers in Publications.

The Genesis Eggs (`art/eggs/`) are made by `tools/build-eggs.py` from the big painted eggs: one plain egg and one
for each of the 25 Aspects, all the same egg in the same place, so the app can bring the Aspect's shell through a
little more with each infusion. A page only fetches the plain egg and its own Aspect's egg.

Still marked placeholders until art is made: Your Adventures chapter, the Market doors, players' own creatures, Forge item shapes and rarity frames, Apothecaria bottles,
other plants, the four cosmic god symbols, the Shadow over Silverwood cover. No Lord Xanthos art is used.

## Obi, the how-to guide (4 Dec 2026)

- The first time someone opens a page, Obi waits in the corner with a one-line hello. Tap him and he walks them round that page: the page dims, one thing at a time is ringed, and a card says what it does (Back / Next / Stop, Escape stops). The ✕ on his hello means "not now" for that page.
- GMs get a pop-up by themselves the first time they open something a player handed them (creature, forger, apothecary), the "Your players" strip, their table on the Account page, the GM side of the Library, GM trades in the Market and their own gods in the Halls.
- Account page: "Show Obi" switch (on by default) and "Show me all the tours again".
- Seen tours: saved in this browser, and in the signed-in account's own settings (Supabase user metadata `ys_guide`), so no database change. A phone and an iPad agree.
- Code: `js/guide.js` (badge, tours, settings card), `js/guide.tours.js` (every tour's words and which page it matches), `css/guide.css`, pictures in `art/obi/` (cut from the original Obi sheet in project files `art-originals/mascot/`). Words only describe what the app does; no rules.
- Automated browsers get no Obi unless a test sets `window.YS_GUIDE = true` (tests/guide.test.mjs), so he never covers a button in the other tests.
