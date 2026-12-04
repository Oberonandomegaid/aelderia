// Obi's tours: one per page, plus GM pop-ups the first time a GM picks up something a player handed them.
// The words only say what the app does. They make up no rules.
//
// Each tour:
//   id     saved in the "seen" list (so it shows once per account, or per device when signed out)
//   when   a CSS selector (or { h: 'heading text' }) that is on screen only on that page
//   gm     true for a GM pop-up: it opens by itself instead of waiting for a tap on Obi
//   pose   Obi's picture on the corner tip or the GM pop-up
//   hello  the line beside Obi on a first visit (or the GM pop-up's words)
//   steps  [{ el, pose, title, text }]. el is a selector or { h: 'heading text' }; a step whose el isn't on
//          screen is skipped, and a step with no el sits in the middle of the screen.
// The first tour whose `when` matches wins, so GM pop-ups and inner pages come before the general ones.

export const TOURS = [
  // ---------- GM pop-ups ----------
  {
    id: 'gm-genesis',
    gm: true,
    when: '.room-genesis-egg .ge-rolebar.ge-linked .ge-gm-tag',
    pose: 'plant',
    title: 'A player handed you a creature',
    hello: 'You can now change anything on it, including hidden stats, its Aspect, flavour text and training numbers. The player sees the results, never your hidden notes or plans.',
    steps: [
      { el: '#geTab-creature', pose: 'plant', title: 'Creature', text: 'Its stats and your GM choices. Anything you change here, the player sees on their creature card.' },
      { el: '#geTab-training', pose: 'idea', title: 'Training', text: 'The commands it learns and their numbers.' },
      { el: '#geTab-secrets', pose: 'book', title: 'Secrets', text: 'Write secrets about the creature. Each stays sealed until you reveal it, then the player turns it over like a card.' },
    ],
  },
  {
    id: 'gm-forge',
    gm: true,
    when: '.room-arcane-forge .af-rolebar.af-linked .af-gm-tag',
    pose: 'tinker',
    title: 'A player handed you their forger',
    hello: 'When they send you a project, it waits for you here. Their choices and materials are already filled in. Check them, change anything you need, and they type in their real rolls. They only see the finished card, never your notes.',
    steps: [
      { el: '.af-gm-banner', pose: 'idea', title: 'Waiting for you', text: 'Projects waiting for you show up here. Tap Open to pick one up.' },
      { el: '.af-door-forge', pose: 'tinker', title: 'The Forge', text: 'All of their projects, including ones they haven’t sent yet.' },
      { el: '.af-door-inventory', pose: 'map', title: 'Inventory', text: 'Their crafting materials. You can change these.' },
      { el: '.af-forger-strip', pose: 'question', title: 'Their forger', text: 'Rank, crafting XP and blueprints. GM settings are at the bottom of this page.' },
    ],
  },
  {
    id: 'gm-apothecaria',
    gm: true,
    when: '.room-apothecaria .ap-rolebar.ap-linked .ap-gm-tag',
    pose: 'cook',
    title: 'A player handed you their apothecary',
    hello: 'Their brews come to you before they’re bottled. Check each one, change anything you need, then reveal the result. Hidden effects stay hidden until you turn them over.',
    steps: [
      { el: '.ap-gm-banner', pose: 'idea', title: 'Waiting for you', text: 'Brews and hidden effects waiting for you show up here.' },
      { el: '.ap-door-table', pose: 'cook', title: 'The Brewing Table', text: 'Brews they’ve sent you, ready for you to check.' },
      { el: '.ap-door-satchel', pose: 'map', title: 'The Satchel', text: 'Their finished brews, herbs and binders. Reveal hidden effects from here.' },
      { el: '.ap-strip', pose: 'question', title: 'Their station', text: 'Your GM notes for this apothecary are on the station page. Only you see them.' },
    ],
  },
  {
    id: 'gm-players',
    gm: true,
    when: '.fm-gm-wrap:not([hidden]) .fm-person',
    pose: 'dog',
    title: 'Your players',
    hello: 'The top of this chapter lists everything your players have handed you here. A green dot means their app is open right now. Tap a name to open theirs.',
    steps: [],
  },
  {
    id: 'gm-library',
    gm: true,
    when: '.room-annals #anWriteH',
    pose: 'book',
    title: 'Your table and your lore',
    hello: 'As a GM you write lore here and choose which players see it. Your table code is here too: players scan it once to join your table.',
    steps: [
      { el: { h: 'Write an entry' }, pose: 'book', title: 'Write an entry', text: 'Write a piece of lore. Nobody sees it until you reveal it.' },
      { el: { h: 'Your entries' }, pose: 'map', title: 'Your entries', text: 'Everything you’ve written. Choose who sees each one.' },
      { el: { h: 'Your table' }, pose: 'dog', title: 'Your table', text: 'Show your table code here. Players join once, and then they can hand you their creatures, forgers and apothecaries.' },
    ],
  },
  {
    id: 'gm-market',
    gm: true,
    when: { h: 'Trades at your table' },
    pose: 'question',
    title: 'Trades at your table',
    hello: 'You can see the trades your players make. You don’t need to approve them. Only the two players can change a trade.',
    steps: [],
  },
  {
    id: 'gm-halls',
    gm: true,
    when: '.room-hallowed-halls .hh-gm',
    pose: 'lantern',
    title: 'Your own gods',
    hello: 'GMs can make gods for their own world here. Each one stays hidden until you reveal it to players, or they type its name.',
    steps: [{ el: '.hh-gm', pose: 'lantern', title: 'Make a god', text: 'Give it a name, a symbol and its words. Then use the reveal list to show it to your players.' }],
  },
  {
    id: 'gm-account',
    gm: true,
    when: { h: 'Your table', in: '.journal-page.acct' },
    pose: 'dog',
    title: 'Your table',
    hello: 'Players join your table once with your table code (Library, Annals of History). Then they tap your name to hand you their creatures, forgers and apothecaries, and they all show up here.',
    steps: [],
  },

  // ---------- Pages ----------
  {
    id: 'contents',
    when: '.journal-page .contents',
    pose: 'wave',
    hello: 'Hello, I’m Obi! New here? Tap me and I’ll show you round.',
    steps: [
      { el: '.journal-page .page-head', pose: 'map', title: 'Your Story', text: 'This is your journal’s contents. Each chapter is a part of the app. Tap one to open it.' },
      { el: '.entry-genesis-egg', pose: 'plant', title: 'Genesis Egg', text: 'Start an egg, give it its infusions and raise the creature that hatches.' },
      { el: '.entry-arcane-forge', pose: 'tinker', title: 'Arcane Forge', text: 'Make weapons, armour and trinkets, keep them in your Armoury and trade in the Market.' },
      { el: '.entry-apothecaria', pose: 'cook', title: 'Ampersand’s Apothecaria', text: 'Brew potions, flasks and ointments from the herbs you gather.' },
      { el: '.entry-annals', pose: 'book', title: 'Library', text: 'The history of Aelderia, your own diary, and the books you’ve unlocked.' },
      { el: '.entry-hallowed-halls', pose: 'lantern', title: 'The Hallowed Halls', text: 'Discover the gods. A god’s name is the key to their shrine.' },
      { el: '.entry-adventures', pose: 'map', title: 'Your Adventures', text: 'The adventures you’ve unlocked.' },
      { el: '.acct-entry', pose: 'laptop', title: 'Account', text: 'Sign in to save online, choose Player or GM, add friends and join your GM’s table. You can switch me off there too.' },
      { pose: 'cheer', title: 'That’s the tour!', text: 'I’ll pop up the first time you open each page. Tap me whenever you want a walk round.' },
    ],
  },
  {
    id: 'account',
    when: '.journal-page.acct',
    pose: 'laptop',
    hello: 'This is your Account. Tap me for a quick look round.',
    steps: [
      { el: '.journal-page.acct form:not(#acctCode)', pose: 'laptop', title: 'Sign in', text: 'Sign in, or make an account, to save online and use the app on any device. Friends and your GM see your display name, never your email.' },
      { el: '.acct-seg', pose: 'question', title: 'Player or GM', text: 'Choose how you play. GMs have a table that players join. Players hand their things to their GM.' },
      { el: '#acctCode', pose: 'laptop', title: 'Use a code', text: 'Type a code from a friend, your GM’s table, or a player. You can also scan their QR code with your phone’s camera.' },
      { el: { h: 'Your GMs' }, pose: 'dog', title: 'Your GMs', text: 'After you join your GM’s table, their name is here. Tap it to hand things to them, with no more codes.' },
      { el: { h: 'Your creatures' }, pose: 'plant', title: 'Your creatures', text: 'Every creature you have. Tap one to open it.' },
      { el: { h: 'Friends' }, pose: 'dog', title: 'Friends', text: 'Swap friend codes. Friends can look at your creatures, but can’t change anything and never see secrets or GM notes.' },
      { el: '#obiSettings', pose: 'wave', title: 'Me!', text: 'Switch me off here, or bring back all the tours.' },
    ],
  },
  {
    id: 'genesis',
    when: '.room-genesis-egg .ge-tabs',
    pose: 'plant',
    hello: 'First time with an egg? Tap me and I’ll show you how it works.',
    steps: [
      { el: '.ge-rolebar', pose: 'question', title: 'Who you are', text: 'Shows whether you’re seeing this as the player or the GM. Once your creature is with your GM, they make the rules calls.' },
      { el: '[data-act=scene]', pose: 'umbrella', title: 'The scene', text: 'Choose where your egg rests. This only changes the picture.' },
      { el: '#geTab-egg', pose: 'plant', title: 'Egg', text: 'Start your egg here and record each of its four infusions.' },
      { el: '#geTab-creature', pose: 'dog', title: 'Creature', text: 'Once it hatches, its creature card and stat block live here.' },
      { el: '#geTab-training', pose: 'idea', title: 'Training', text: 'Teach your creature commands once it has hatched.' },
      { el: '#geTab-secrets', pose: 'book', title: 'Secrets', text: 'Things your GM reveals about your creature. Tap a sealed card to turn it over.' },
      { el: { h: 'Example from the book' }, pose: 'book', title: 'An example', text: 'A finished creature from the Genesis Eggs book, so you can see where you’re heading.' },
    ],
  },
  {
    id: 'forge-step',
    when: '.room-arcane-forge .af-step',
    pose: 'tinker',
    hello: 'Making something? Tap me and I’ll show you how the steps work.',
    steps: [
      { el: '.af-step', pose: 'tinker', title: 'One step at a time', text: 'Answer each question, then go on to the next. Nothing goes to your GM until the last step.' },
      { el: '.af-crumb', pose: 'map', title: 'Going back', text: 'Use this to get back to all your projects. Your draft is kept.' },
    ],
  },
  {
    id: 'forge-start',
    when: '.room-arcane-forge #afNewName',
    pose: 'tinker',
    hello: 'Welcome to the Arcane Forge! Tap me for a quick look round.',
    steps: [
      { el: '#afNewName', pose: 'tinker', title: 'Start your forge', text: 'You get one forger per character. Type your character’s name, then open the forge.' },
      { el: '.af-rolebar', pose: 'question', title: 'Who you are', text: 'Shows whether you’re seeing this as the player or the GM.' },
    ],
  },
  {
    id: 'forge-home',
    when: '.room-arcane-forge[data-view=home] .af-doors',
    pose: 'tinker',
    hello: 'Four doors here. Tap me and I’ll tell you what’s behind each one.',
    steps: [
      { el: '.af-forger-strip', pose: 'question', title: 'Your forger', text: 'Your rank, crafting XP and blueprints. Tap Your forger to see it all.' },
      { el: '.af-door-forge', pose: 'tinker', title: 'The Forge', text: 'Make something new, or improve an item you own. You choose what it is and what goes in, then send it to your GM.' },
      { el: '.af-door-armoury', pose: 'cheer', title: 'The Armoury', text: 'Your finished items, and the equipment you have on you.' },
      { el: '.af-door-market', pose: 'idea', title: 'The Market', text: 'Swap or give items to other players. No gold changes hands in the app: settle that at the table.' },
      { el: '.af-door-inventory', pose: 'map', title: 'Inventory', text: 'The crafting materials your character holds.' },
    ],
  },
  {
    id: 'forge-forge',
    when: '.room-arcane-forge[data-view=forge]',
    pose: 'tinker',
    hello: 'This is where things get made. Tap me to see how.',
    steps: [
      { el: '[data-act=proj-new]', pose: 'tinker', title: 'Make something new', text: 'Start a project. The steps take you through what it is and which materials go in, then you send it to your GM.' },
      { pose: 'idea', title: 'Then what?', text: 'Your GM checks the project and fills in their part. Then you type in your real dice rolls. The finished item goes into your Armoury.' },
    ],
  },
  {
    id: 'forge-armoury',
    when: '.room-arcane-forge[data-view=armoury]',
    pose: 'cheer',
    hello: 'Your Armoury! Tap me for a quick look.',
    steps: [
      { el: '[data-act=armtab]', pose: 'cheer', title: 'Armoury and Equipment', text: 'The Armoury holds your finished items. Equipment is what you have on you.' },
      { el: '#afNIName', pose: 'map', title: 'Add an item', text: 'Got an item from your adventures? Add it here.' },
    ],
  },
  {
    id: 'forge-inventory',
    when: '.room-arcane-forge[data-view=inventory]',
    pose: 'map',
    hello: 'Your crafting materials live here. Tap me to see how.',
    steps: [
      { el: '#afAddMat', pose: 'map', title: 'Add a material', text: 'Add harvests and materials as you find them. Your GM can change them.' },
    ],
  },
  {
    id: 'forge-forger',
    when: '.room-arcane-forge[data-view=forger]',
    pose: 'question',
    hello: 'All about your forger. Tap me for a quick look.',
    steps: [
      { el: { h: 'Your forger' }, pose: 'question', title: 'Your forger', text: 'Your character, maker’s mark, rank and tools.' },
      { el: { h: 'Blueprints and training' }, pose: 'book', title: 'Blueprints and training', text: 'Item families your character has learned to make.' },
      { el: { h: 'Known recipes' }, pose: 'idea', title: 'Known recipes', text: 'Exact designs you’ve made successfully.' },
      { el: { h: 'GM settings' }, pose: 'question', title: 'GM settings', text: 'Only your GM can change these.' },
    ],
  },
  {
    id: 'market',
    when: '.room-arcane-forge[data-view=market]',
    pose: 'idea',
    hello: 'The Market! Tap me and I’ll show you how trading works.',
    steps: [
      { el: { h: 'The Market' }, pose: 'idea', title: 'Trading', text: 'Swap or give items, materials, brews and herbs to another player. Pick someone you’re linked to, or show them a trade code.' },
      { pose: 'question', title: 'How a swap works', text: 'Both players agree, then everything swaps at once. An offer ends after 24 hours. Attunement ends when an item changes hands.' },
      { pose: 'map', title: 'No gold', text: 'No gold changes hands in the app. Settle any payment at the table.' },
    ],
  },
  {
    id: 'apothecaria-step',
    when: '.room-apothecaria .ap-step',
    pose: 'cook',
    hello: 'Brewing something? Tap me and I’ll show you how the steps work.',
    steps: [
      { el: '.ap-step', pose: 'cook', title: 'One step at a time', text: 'Answer each question, then press Next. Nothing goes to your GM until the last step.' },
      { el: '.ap-crumb', pose: 'map', title: 'Going back', text: 'Use this to get back to all your brews.' },
    ],
  },
  {
    id: 'apothecaria-start',
    when: '.room-apothecaria [data-act=start]',
    pose: 'cook',
    hello: 'Welcome to the Apothecaria! Tap me for a quick look round.',
    steps: [
      { el: '.room-apothecaria .room-section', pose: 'cook', title: 'Open your apothecary', text: 'You get one per character. Type your character’s name, then open it.' },
      { el: '.ap-rolebar', pose: 'question', title: 'Who you are', text: 'Shows whether you’re seeing this as the player or the GM.' },
    ],
  },
  {
    id: 'apothecaria-home',
    when: '.room-apothecaria[data-view=home] .ap-doors',
    pose: 'cook',
    hello: 'Tap me and I’ll tell you what’s behind each door.',
    steps: [
      { el: '.ap-strip', pose: 'question', title: 'Your station', text: 'Where you brew, and how many brews you can have going at once.' },
      { el: '.ap-door-table', pose: 'cook', title: 'The Brewing Table', text: 'Make a new brew one step at a time, then send it to your GM.' },
      { el: '.ap-door-satchel', pose: 'map', title: 'The Satchel', text: 'Your finished brews, herbs and binders.' },
      { el: '.ap-door-diary', pose: 'cocoa', title: 'The Diary', text: 'Every brew, use and change writes a line here.' },
      { el: '.ap-door-market', pose: 'idea', title: 'The Market', text: 'Swap or give brews, herbs and binders to other players.' },
    ],
  },
  {
    id: 'apothecaria-table',
    when: '.room-apothecaria[data-view=table]',
    pose: 'cook',
    hello: 'Ready to brew? Tap me to see how.',
    steps: [
      { el: '[data-act=brew-new]', pose: 'cook', title: 'Make a new brew', text: 'Choose what you’re making. The steps take you through the rest, then it goes to your GM.' },
      { pose: 'idea', title: 'Then what?', text: 'Your GM checks the brew. Once it’s bottled it goes into your Satchel.' },
    ],
  },
  {
    id: 'apothecaria-satchel',
    when: '.room-apothecaria[data-view=satchel]',
    pose: 'map',
    hello: 'Your Satchel. Tap me for a quick look.',
    steps: [
      { el: '#apBrews', pose: 'cook', title: 'Brews', text: 'Your finished brews. If your GM turns over a hidden effect, you’ll see it here.' },
      { el: { h: 'Herbs' }, pose: 'plant', title: 'Herbs', text: 'Add handfuls of herbs as you gather them.' },
      { el: { h: 'Binders' }, pose: 'idea', title: 'Binders', text: 'Every brew needs exactly one binder.' },
    ],
  },
  {
    id: 'apothecaria-diary',
    when: '.room-apothecaria[data-view=diary]',
    pose: 'cocoa',
    hello: 'The Diary. Tap me to see what goes in it.',
    steps: [
      { el: '.ap-diary-page', pose: 'cocoa', title: 'The Diary', text: 'Each brew, use and change writes a line here by itself. You can add your own lines too.' },
    ],
  },
  {
    id: 'apothecaria-station',
    when: '.room-apothecaria[data-view=station]',
    pose: 'question',
    hello: 'Your station. Tap me for a quick look.',
    steps: [
      { el: { h: 'Your station' }, pose: 'question', title: 'Your station', text: 'Your character and where you brew.' },
      { el: { h: 'GM notes' }, pose: 'question', title: 'GM notes', text: 'Only your GM sees these.' },
    ],
  },
  {
    id: 'library-diary',
    when: '.lib-sections [data-section=diary][aria-current=true]',
    pose: 'cocoa',
    hello: 'Your Personal Diary. Tap me to see how it works.',
    steps: [
      { el: { h: 'Write a page' }, pose: 'cocoa', title: 'Write a page', text: 'Write what happened, in your own words. Sign in to keep it in your account.' },
      { el: { h: 'Your pages' }, pose: 'book', title: 'Your pages', text: 'Everything you’ve written, kept in order.' },
    ],
  },
  {
    id: 'library-publications',
    when: '.lib-sections [data-section=publications][aria-current=true]',
    pose: 'book',
    hello: 'Publications. Tap me to see how books unlock.',
    steps: [
      { el: { h: 'Add a book or adventure' }, pose: 'laptop', title: 'Unlock a book', text: 'Each book and adventure comes with a code. Type it here (you need to be signed in).' },
      { el: { h: 'Everything' }, pose: 'book', title: 'Your shelf', text: 'Every book, and which ones are in your library. Unlocked adventures also show in Your Adventures.' },
    ],
  },
  {
    id: 'library-annals',
    when: '.lib-sections',
    pose: 'book',
    hello: 'Welcome to the Library! Tap me for a look round.',
    steps: [
      { el: '.lib-sections', pose: 'book', title: 'Three shelves', text: 'Annals of History, your Personal Diary, and Publications.' },
      { el: '#anTab-history', pose: 'map', title: 'History of Aelderia', text: 'The timeline of the continent. Pages from an adventure stay blurred until you scan the code at the end of it.' },
      { el: '#anTab-gm', pose: 'book', title: 'From your GM', text: 'Lore your GM reveals to you. Tap a sealed card to turn it over.' },
    ],
  },
  {
    id: 'halls',
    when: '.room-hallowed-halls .hh-ring',
    pose: 'lantern',
    hello: 'The Hallowed Halls. Tap me and I’ll show you how to find the gods.',
    steps: [
      { el: '.hh-ring', pose: 'lantern', title: 'The prayer floor', text: 'The four forces are around the floor. Other gods’ places appear only once you discover them.' },
      { el: '.hh-code', pose: 'idea', title: 'Speak a name', text: 'A god’s name is the key. Type it here to light their shrine.' },
    ],
  },
  {
    id: 'adventures',
    when: '.room-adventures',
    pose: 'map',
    hello: 'Your Adventures. Tap me to see how they unlock.',
    steps: [
      { el: { h: 'Your adventures' }, pose: 'map', title: 'Your adventures', text: 'Adventures you’ve unlocked appear here.' },
      { el: { h: 'Add an adventure' }, pose: 'laptop', title: 'Add an adventure', text: 'Type the code that comes with the book to unlock it.' },
    ],
  },
];
