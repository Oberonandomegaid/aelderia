# -*- coding: utf-8 -*-
# Content for The Queen Within. Uses helpers from build.py.
Q = "Queen Cressida"
EXTRA_CSS = styles[4] + '''<style>
.page .qw-hand{background:#efe2c4;border:1px solid #b89f72;box-shadow:inset 0 0 50px rgba(120,85,30,.3),0 2px 6px rgba(0,0,0,.25);padding:26px 30px;margin:8px 0 6px;position:relative}
.page .qw-hand p{font:italic 17px/1.7 Georgia,serif;color:#3a2a1a;margin:0 0 14px}
.page .handout-page .qw-hand{min-height:600px;padding:34px 38px}
.page .handout-page .qw-pamph{min-height:780px;padding:34px 38px}
.page .qw-pamph p{font-size:17px!important;line-height:1.65!important;margin-bottom:16px!important}
.page .qw-hand.ink p{font-style:normal}
.page .qw-hand .scent{position:absolute;right:18px;top:12px;font:9px Arial,sans-serif;letter-spacing:2px;color:#9a6f8f}
.page .qw-hand .seal{position:absolute;right:22px;bottom:16px;width:54px;height:54px;border-radius:50%;background:radial-gradient(circle at 38% 34%,#b08ad0 0,#6e3f8c 50%,#40214f 85%);box-shadow:0 2px 3px rgba(0,0,0,.35),inset 0 0 0 5px rgba(60,20,80,.5);color:#f1e3ff;font:20px/54px Georgia,serif;text-align:center}
.page .qw-hand table{font:12.5px Georgia,serif;background:transparent}
.page .qw-hand table td,.page .qw-hand table th{background:transparent!important;border-bottom:1px solid #c9b48a;padding:3px 6px}
.page .qw-sketch{height:300px;border:1px dashed #9a8560;display:flex;align-items:center;justify-content:center;text-align:center;font:italic 13px Georgia,serif;color:#7a6446;background:repeating-linear-gradient(135deg,#efe2c4 0 12px,#ebdcbc 12px 24px);margin-bottom:12px}
.page .qw-pamph{background:#f3efe6;border:1px solid #8c8577;padding:22px 26px;box-shadow:0 2px 6px rgba(0,0,0,.25)}
.page .qw-pamph h4{font:900 26px/1 Georgia,serif!important;text-align:center;letter-spacing:2px;border:0!important;margin:0 0 4px!important;color:#1d1d1d!important}
.page .qw-pamph .sub{text-align:center;font:10px Arial,sans-serif;letter-spacing:3px;border-top:2px solid #1d1d1d;border-bottom:2px solid #1d1d1d;padding:3px 0;margin-bottom:12px}
.page .qw-pamph p{font:13px/1.5 Georgia,serif;color:#1d1d1d;margin:0 0 8px}
.page .qw-track{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:8px 0 12px}
.page .qw-track div{border:1px solid #c8b99f;background:#f1ebde;padding:8px;font-size:11.5px;line-height:1.35}
.page .qw-track b{display:block;color:var(--accent);font:700 10px Arial,sans-serif;letter-spacing:1px;margin-bottom:3px}
.page .qw-say td:first-child{width:28px;text-align:center!important;font-weight:bold;color:var(--accent)}
</style>'''


IMGS=[]
def banner(name,h,alt,pos='50% 50%'):
    IMGS.append((name,'banner',alt)); return f'<figure class="tb-banner" style="height:{h}px"><img alt="" src="{BASE}/img/{name}.jpg" style="object-position:{pos}"></figure>'
def pic(name,h,cap,pos='50% 30%'):
    IMGS.append((name,'pic',cap)); return f'<figure class="tb-pic"><div class="tb-frame" style="height:{h}px"><img alt="{cap}" src="{BASE}/img/{name}.jpg" style="object-position:{pos}"></div><figcaption>{cap}</figcaption></figure>'
def castp(name,text):
    return f'<div class="cast"><img alt="" src="{BASE}/img/{name}.jpg" style="object-position:50% 15%"><div>{text}</div></div>'

# ================= 1 COVER =================
pages.append(f'''<div class="pf-body edition-cover" style="--accent:{ACC}"><div class="cv-art"><img alt="Cover art" src="{BASE}/img/cover.jpg" style="object-position:50% 40%"></div><img class="cv-logo" alt="Oberon &amp; Omega" src="https://oberonandomegaid.github.io/aelderia/oneshots/shared/oberon-omega-logo.png"><div class="cv-band"><img class="cv-mark" alt="" src="data:image/svg+xml;base64,{SYMB64}"><p class="cv-series">AN INDEPENDENT ONE-SHOT ADVENTURE</p><h1 id="queen-within-title">The Queen Within</h1><p class="cv-sub">A frightened princess, a sprite in a stone, and a crown someone wants for her son.</p><p class="cv-meta">LEVEL 4 · 4–6 PLAYERS · 4½ HOURS</p><p class="cv-ed">GAME MASTER EDITION</p><div class="cv-foot"><span>OBERON &amp; OMEGA</span><span>AELDERIA</span></div></div></div>''')

# ================= 2 SYNOPSIS =================
n = len(pages)+1
pages.append(f'''<div class="running" style="--accent:{ACC}"><span>{T}</span><span>GM ONLY</span></div><div class="pf-body gm-synopsis" style="--accent:{ACC}"><h1>GM synopsis</h1><p class="synopsis-deck">The Queen Within</p><div class="synopsis-columns"><div><h3>The adventure</h3><p>The Adventurers’ Guild in Valenne gives the party a dull job: take a crate of fever remedy to a woodcutters’ camp, by way of a lonely waystation on the old forest road. The courier turned back because royal search patrols have closed the road. Everyone is looking for the missing princess.</p><p>At the waystation the party finds a wild child stealing bread. She is Princess Elara, nine years old, and she talks to someone nobody else can see. That evening, an assassin comes for her.</p><h3>What is really happening</h3><p>Elara’s stepmother, {Q}, wants her own two-year-old son on the throne. She believes a strange, soft child would ruin the kingdom. She has replaced Elara’s guards with her own, dismissed the butler who objected, and hired a killer. The one thing she didn’t count on is Lirien: a little wind sprite trapped in the gem of Elara’s necklace for centuries, who saved the girl once and has almost nothing left.</p></div><div><h3>Where it leads</h3><ul><li><strong>Act 1:</strong> the guild job and the rumours.</li><li><strong>Act 2:</strong> Fallow’s Rest, and earning Elara’s trust.</li><li><strong>Act 3:</strong> the Quiet Man attacks. A contract that smells of Mother.</li><li><strong>Act 4:</strong> the dismissed butler and his records.</li><li><strong>Act 5:</strong> Elara’s real guards, and the letter that proves it.</li><li><strong>Act 6:</strong> the Dowager Queen opens a way in.</li><li><strong>Act 7:</strong> the Great Hall. Lirien breaks free.</li><li><strong>Ending:</strong> a tiny crown for a tiny queen.</li></ul><p>Built for six level-4 characters in one session of about 4½ hours. Set in Valenne and the old forest road, in Kaelum, 1455 THK.</p></div></div><section class="story-navigation"><h2>At the table</h2><div class="nav-grid"><div><h4>Story route</h4><p><a href="#p3">Running this adventure</a></p><p><a href="#p5">Act 1 · The Guild</a></p><p><a href="#p7">Act 2 · Fallow’s Rest</a></p><p><a href="#p9">Act 3 · The Quiet Man</a></p><p><a href="#p13">Act 4 · Barnaby Thrupp</a></p><p><a href="#p15">Act 5 · The River-Gate Barracks</a></p><p><a href="#p17">Act 6 · The Road to the King</a></p><p><a href="#p19">Act 7 · The Great Hall</a></p><p><a href="#p23">Ending · The Tiny Crown</a></p></div><div><h4>Reference</h4><p><a href="#p25">GM quick reference</a></p><p><a href="#p26">Theatre of the mind</a></p><p><a href="#p27">Characters</a></p><p><a href="#p16">Evidence tracker</a></p><p><a href="#p10">Stat blocks · the Quiet Man</a></p><p><a href="#p21">Stat blocks · the Great Hall</a></p><p><a href="#p29">Player handouts</a></p></div></div></section></div><div class="folio-footer"><span>{T}</span><span>{n}</span></div>''')

# ================= 3 RUNNING =================
page(banner('banner-balcony',300,'The night Lirien caught her','50% 40%') + cols(
'<h2>1 / Running this adventure</h2><h3>What’s really going on</h3>' + ul(
 f'<b>{Q}</b> wants her son, <b>Prince Benedict</b> (“Benny”, two years old), to inherit. Benny knows nothing and is safe in every ending.',
 'She truly believes she is protecting the realm. To her, Elara is a soft, strange child who “talks to air”, and a weak queen in dangerous times. That belief excuses nothing.',
 'She swapped Elara’s guards for the <b>Gilded Guard</b> (her own inner-court guard), dismissed the butler <b>Barnaby Thrupp</b> when he objected, and hired a killer through her private household.',
 'Eight nights ago the killer came. <b>Lirien</b>, the sprite in Elara’s gem, blasted him away, but the blast also threw Elara off her balcony. Lirien caught her on a cushion of air, then guided her out of the castle.',
 'That took nearly everything Lirien had. Inside the gem she can manage one small gust a day at best. She cannot fight. She can advise, warn and complain.',
 'Lirien steered Elara down the old forest road towards the Thistlewood, where Lirien came from. After six days on foot, Elara is hiding in the trees beside <b>Fallow’s Rest</b>, a waystation two days’ ride from Valenne, living on the bread the keeper leaves out.',
 '<b>King Aldous</b> believes his daughter is lost, perhaps dead. The Queen plays the grieving stepmother in public and leads the search.'),
'<h3>The fixed rules</h3>' + table(['Rule','What it means'],[
 ['Elara never dies','She can be frightened, hurt, captured or taken into custody. If things go badly she is captured, never killed.'],
 ['No early proof','The Queen can be suspected from Act 3. Nothing proves it before Captain Ashby’s letter in Act 5.'],
 ['Trust is earned','Elara trusts the party through kindness, patience and respect for Lirien. Never through one roll.'],
 ['The Queen is not a cackling villain','She is calm, certain and wrong. Play her that way.'],
 ['The farewell always happens','If Elara reaches the Great Hall, Lirien breaks free and says goodbye, in every ending.']]) +
'<h3>Who’s who</h3>' + table(['Who','At the table'],[
 ['Princess Elara','Nine. Frightened, prickly, brave underneath. Quotes Lirien constantly.'],
 ['Lirien','The sprite in the gem. Only Elara can hear her. Opinions on everything.'],
 [Q,'Elara’s stepmother. Composed, cold and certain.'],
 ['King Aldous','Elara’s father. Decent and worn thin by the treaty talks.'],
 ['Dowager Queen Wilhelmina','The King’s mother. Sharp, suspicious, secretly on Elara’s side.'],
 ['Barnaby Thrupp','The dismissed butler. Fussy, loyal, frightened, brave.'],
 ['Captain Maud Ashby','Elara’s real guard captain, kept at arm’s length.']])))

# ================= 4 SETTING =================
page(banner('banner-valenne',200,'Valenne on its hill above the flat plain') + cols(
'<h3>The setting</h3><p><b>Valenne</b> is the capital, built on the only high ground for miles. The castle crowns the hill; the lower town spills down to the river gate. Below the walls the land runs flat to every horizon: fields, dykes, windmills and long straight roads.</p><p>The <b>old forest road</b> leaves the plain two days south of the city and winds into thick woodland towards the Thistlewood. Few use it now. <b>Fallow’s Rest</b> is the last waystation before the trees close in.</p><p>It is <b>Kaelum, 1455 THK</b>: wet leaves, early dark, cold mornings. The court is busy with a trade treaty with the <b>Free City Federation</b>, and the whole kingdom is talking about the missing princess.</p>'
'<h3>Running it</h3>' + ul('<b>Six characters of level 4</b>, 2024 rules. The level-4 pre-built characters are at the back.',
 '<b>You need:</b> the six handouts (or phones for the QR codes), a way to show Lirien’s sayings, and the evidence tracker on page 16.',
 '<b>Pacing:</b> Act 1 about 15 minutes, Act 2 about 45, Act 3 about 40, Act 4 about 45, Act 5 about 45, Act 6 about 20, Act 7 and the ending about 60. About 4½ hours in all.'),
'<h3>The clocks</h3><p>If nobody interferes, this is what happens. Day 1 is the day the party reaches Fallow’s Rest.</p>' + table(['Day','What happens'],[
 ['Day 1','The keeper’s report of “a wild child stealing bread” has reached the Queen’s household through the patrols. The Quiet Man is sent.'],
 ['Day 2','The Quiet Man finds Elara at dusk. Without the party, she dies.'],
 ['Day 4','The treaty talks reach their final session in the Great Hall. If Elara isn’t back, the Queen has the King declare her dead and Benny named heir.']]) +
'<p>Valenne is <b>two days’ ride</b> from Fallow’s Rest (three on foot). That leaves the party roughly one day in the city before the final session. Spend it well.</p><h3>Scaling</h3>' + table(['Party','Change'],[
 ['<b>6</b>','As written'],['<b>5</b>','Remove one tough from each fight and one battle-mage’s second attack'],['<b>4</b>','Remove two toughs from each fight and one battle-mage entirely']])))

# ================= 5 ACT 1 =================
page(banner('banner-guild',170,'The guild hall in the rain') + cols(
'<h2>Act 1 — The Guild</h2><p><em>About 15 minutes.</em></p><h3>An ordinary job</h3>' + ra(
 'Rain drums on the guild-hall windows. The job board is half empty: the whole city seems to be out searching for a lost princess. Behind the counter, a brisk woman with ink on her fingers and a pencil behind each ear looks you up and down.',
 '“You’ll do,” she says. “Medicine. One crate of fever remedy for the woodcutters’ camp past Fallow’s Rest, on the old forest road. Our courier turned back at the royal checkpoints, and the camp has sick children. Standard guild pay. Don’t get clever.”') +
note('Playing Hettie Marsh','Guild clerk, twenty years behind that counter. Talks in short bursts, writes while she talks, and calls everyone “love” whether she likes them or not. Voice: a kettle just before it boils.') + pic('portrait-hettie',230,'Hettie Marsh, who calls everyone “love”.','50% 20%'),
'<h3>The job</h3>' + ul('<b>The cargo:</b> a padded crate of fever remedy (twelve stoppered bottles), sealed with the guild mark.',
 '<b>The route:</b> two days’ ride south across the plain, then the old forest road to Fallow’s Rest, then half a day on to the woodcutters’ camp.',
 '<b>The pay:</b> 50 gp each on delivery, plus the guild lends them horses.',
 '<b>The snag:</b> royal search patrols are stopping everyone on the forest road. The guild seal gets them through.') +
'<h3>Rumours in the hall</h3><p>While they sign, let each player hear one rumour (roll a d6 or pick). Every one is true, half-true or a red herring the players will meet later.</p>' + table(['d6','Rumour'],[
 ['1','“The princess went off her balcony in the night. They say she flew.”'],
 ['2','“The Queen hasn’t slept since. Leads the search herself, poor woman.”'],
 ['3','“The old butler was turned out a day before she vanished. Funny timing.”'],
 ['4','“The anti-royalists are celebrating in the taverns. Ned Ploughwright’s printing pamphlets again.”'],
 ['5','“The old Dowager Queen’s been seen in the lower town, asking questions.”'],
 ['6','“Envoys from the Free City are here for some treaty. The King hasn’t left the Great Hall in days.”']])))

# ================= 6 ACT 1 cont =================
page(cols(
'<h3>The party is not hired to find the princess</h3><p>Don’t steer them. They are couriers with a crate of medicine. If someone wants to hunt for the princess instead, Hettie snorts: “So does every fool in Valenne, love. The woodcutters’ children are a sure thing.”</p>'
'<h3>If they refuse the job</h3><p>Another crew takes it. Three days later the news reaches the party in a tavern: the princess was found dead near a forest waystation, and the medicine never arrived. The children at the camp are worse. Hettie offers the job again, “since the last lot came back white as sheets and won’t say why”. If they still refuse, the adventure ends there. Never force it.</p>'
'<h3>The road south</h3><p>Two days of flat, wet country: dykes, windmills, geese, and long grey skies. Pass it quickly. On the evening of the second day the trees rise ahead like a wall, and the old forest road leads in.</p>' + pic('scene-checkpoint',300,'The Gilded Guard checkpoint where the trees begin.'),
'<h3>The checkpoint (optional, 5 minutes)</h3><p>Where the road enters the trees, four soldiers in gold-trimmed cloaks have a pole across the road and a brazier burning. These are <b>Gilded Guard</b>, the Queen’s own inner-court guard, a long way from the castle.</p>' + ra(
 '“Halt. By order of the Queen. Business on the forest road?” The sergeant holds up a charcoal sketch of a little girl with dark curls and a gem at her throat. “Seen her? Speak up. There’s a reward.”') +
ul('<b>The guild seal</b> gets the party waved through.',
 '<b>A DC 13 Wisdom (Insight) check</b> notices the sergeant isn’t worried about the girl. He’s worried about finding her first.',
 'If the party asks about the gold trim: “Inner-court guard. Queen’s orders. Everyone’s on the search.” A DC 12 Intelligence (History) check knows the inner-court guard normally never leaves the castle.') +
note('Why this matters','This is the first sign that the people looking for Elara aren’t the people who love her. Don’t point it out. Let it sit.') +
'<h3>Arriving at Fallow’s Rest</h3><p>They reach the waystation at noon on Day 1. Turn to Act 2.</p>'))

# ================= 7 ACT 2 =================
page(banner('banner-fallows-rest',170,'Fallow’s Rest in its clearing') + cols(
'<h2>Act 2 — Fallow’s Rest</h2><p><em>About 45 minutes.</em></p><h3>The waystation</h3><p>A stone-and-timber supply post in a clearing: a stable, a well, a storehouse, a smoky common room and a rail of hitching posts. The forest crowds in on three sides. A path runs on south to the woodcutters’ camp.</p>' + ra(
 'Fallow’s Rest sits in its clearing like a toad in a puddle: squat, damp and cheerful about it. Smoke curls from the chimney. A thin old man in a leather apron hurries out wiping his hands, peering past you at the trees as if expecting someone else.',
 '“Guild? Oh, thank the gods. The medicine. The camp’s been sending a boy every morning to ask. Come in, come in, mind the step, the step’s a liar.”') +
note('Playing Gideon Fallow','The keeper. Kind, nervous, chatty when frightened. Keeps glancing at the trees. Voice: a robin that has seen a cat.'),
'<h3>The shipment</h3><p>The party need to leave the crate here for the camp’s runner, or take it on themselves. Either way, Gideon has a problem he can’t keep in.</p>' + ra(
 '“Someone’s been taking bread. Not stealing, exactly, I leave it out. A little one. A wild child, I thought, from the woods. I told a patrol, thinking they’d help her. They asked a lot of questions. Too many.” He wrings his apron. “I haven’t seen her since this morning.”') +
'<h3>What the party can find</h3>' + ul(
 '<b>The bread plate</b> on the storehouse step: empty, crumbs, and tiny bare footprints in the mud leading into the trees.',
 '<b>A DC 10 Wisdom (Survival) check</b> follows the prints to a hollow under a fallen oak, 200 feet into the woods: a nest of stolen sacking, apple cores, and a velvet ribbon, filthy but expensive.',
 '<b>A DC 13 Intelligence (Investigation) check</b> on the ribbon: royal purple, the kind sewn on the clothes of noble children.',
 '<b>Gideon’s patrol:</b> he spoke to soldiers in gold-trimmed cloaks two days ago. If the party met the checkpoint, they know who.') +
note('Don’t rush this','Let the party poke about and put it together. The girl is watching them from the bracken the whole time.')))

# ================= 8 ACT 2 cont =================
say_rows = [['1','“Lirien says you’re not very good at this.”'],['2','“Lirien thinks your sword is terribly unimpressive.”'],['3','“Lirien says that’s not how you address royalty.”'],['4','“Lirien says a proper queen never runs. She glides.”'],['5','“Lirien says the bread man is kind, but his bread is dreadful.”'],['6','“Lirien says if you were really a knight, you’d have a better hat.”'],['7','“Lirien says that one is lying. His ears went pink.”'],['8','“Lirien says Queen Hespera would have had you all knighted. Or boiled. She can’t remember which.”'],['9','“Lirien says you can stay. For now.”'],['10','“Lirien says thank you. She doesn’t say that very often.”']]
page(cols(
'<h3>Finding Elara</h3>' + ra(
 'The bracken shivers. A small, mud-streaked face glares out at you: a girl of about nine, dark curls full of leaves, a man’s cloak wrapped round her twice. Something at her throat catches the light, a cut gem the size of a thumbnail, faintly blue.',
 'She looks at you, then at the empty air beside her shoulder, and nods as if someone has said something sensible. “Lirien says you’re not very good at this.”') +
'<h3>Earning her trust</h3><p>Elara has been hunted for eight days. Track her <b>Trust</b> from 0 to 5. She won’t leave the woods with the party until it reaches 3, and won’t tell the truth about who she is until it reaches 4.</p>' + table(['Gains Trust','Loses Trust'],[
 ['Food, a blanket, a warm fire','Grabbing her or chasing her'],
 ['Talking to Lirien, not just to Elara','Saying Lirien isn’t real'],
 ['Being honest about why they’re here','Mentioning the reward'],
 ['Kneeling to her height; being patient','Talk of taking her “home to Mother”'],
 ['Making her laugh','Lying (Lirien always knows)']]) +
'<p><b>No single roll:</b> a good Persuasion or Animal Handling roll can earn 1 Trust, no more.</p>',
'<h3>What Elara will say</h3>' + ul('<b>Trust 1–2:</b> her name is “Ela”, she lives “nowhere”, and Lirien says strangers are dangerous.',
 '<b>Trust 3:</b> a man came into her room at night. Lirien blew him away. She fell off the balcony and Lirien caught her. She won’t go back to the castle.',
 '<b>Trust 4:</b> she is Princess Elara. Her guards were changed before it happened. She wants Barnaby, her butler. “Barnaby is kind. Barnaby always knows what to do.”',
 '<b>Trust 5:</b> she shows them the gem. “Lirien lives in here. She’s very old and very bossy. She’s been sleepy since she saved me.”') +
'<h3>Lirien says…</h3><p>Use these whenever Elara speaks for her friend. Your table will soon find its own.</p><table class="qw-say"><tbody>' + ''.join(f'<tr><td>{a}</td><td>{b}</td></tr>' for a,b in say_rows) + '</tbody></table>' +
note('Another Elara','Lirien once knew another Elara, long ago, before the gem. She knows this girl isn’t her. She has never told Elara why the name makes her a little sad. If anyone asks, Lirien says it is none of their business, thank you.')))

# ================= 9 ACT 3 =================
page(cols(
'<h2>Act 3 — The Quiet Man</h2><p><em>About 40 minutes.</em></p><h3>Dusk on Day 2</h3><p>The Quiet Man reaches Fallow’s Rest at dusk on Day 2, wherever Elara is: in the hollow, in the waystation, or on the road with the party. If the party moves fast and leaves on Day 1, he catches them at their first camp instead.</p>' + ra(
 'The light goes grey and then blue. The birds stop. Elara goes very still, her hand closed round the gem at her throat.',
 '“Lirien says there’s a man in the trees,” she whispers. “She says he smells of smoke and oranges.”',
 'A crossbow string snaps. A bolt thuds into the post beside her head.') +
'<h3>Who comes</h3><p><b>Jory Kett, the Quiet Man</b>, with four hired blades (toughs) and two scouts in the trees. Stat blocks are on the next page.</p>' +
combat('How it runs',
 'Roll initiative. Kett opens from the trees with his crossbow and smoke, then closes on Elara.',
 'Kett wants this <b>quiet</b>. He tries to grab Elara (escape DC 15) and carry her into the dark, where he can finish the job alone.',
 'The toughs tie up the party; the scouts shoot anyone guarding Elara.',
 'At half his hit points, or when his blades are down, Kett runs. If cornered, he surrenders and bargains.'),
pic('portrait-kett',230,'Jory Kett, the Quiet Man.','50% 25%') + '<h3>Protecting Elara</h3>' + ul('Elara has <b>AC 11, 9 hit points</b>, and hides on her turn if she can. If she drops to 0 she is unconscious, never dead.',
 'Lirien gives one warning per round. Use it to tell the players where the next attack is coming from: <em>“Lirien says behind the well!”</em>',
 '<b>Lirien’s gust:</b> once in this fight, when Kett has hold of Elara, the gem flares and a gust knocks him back 10 feet and drops her. Then the gem goes dark and Elara cries. Lirien has nothing left for days.') +
'<h3>What the players can change</h3>' + ul('<b>Catch Kett alive:</b> he talks (see page 11).',
 '<b>Let him escape:</b> he reports back. The Queen learns the girl has protectors, and the corrupt soldiers in Act 5 are expecting trouble.',
 '<b>Kill him:</b> his body still carries the contract and the sketch.') +
note('If Kett takes her','If the party loses the fight, Kett carries Elara off. Give the party one chase: a DC 14 Survival trail to his camp by the stream, where he is waiting for dawn to finish it. They catch him in time. Elara is captured, never killed.')))

# ================= 10 STATS ACT 3 =================
kett = statcard('Jory Kett, “the Quiet Man”', 'Medium Humanoid (human), Neutral Evil · original design',
 '<b>AC</b> 15 · <b>Initiative</b> +4 (14) · <b>HP</b> 78 (12d8 + 24) · <b>Speed</b> 30 ft.',
 ['11 (+0)','18 (+4)','14 (+2)','13 (+1)','14 (+2)','12 (+1)'],
 '<b>Saving Throws</b> Dex +7, Int +4 · <b>Skills</b> Deception +4, Perception +5, Stealth +10 · <b>Senses</b> Passive Perception 15 · <b>Languages</b> Common, Thieves’ Cant',
 '5 (XP 1,800; PB +3)',
 traits=[('Quiet Kill','Once per turn, Kett deals an extra 10 (3d6) Piercing damage when he hits a creature with an attack roll that has Advantage, or when one of his allies is within 5 feet of the target.')],
 actions=[('Multiattack','Kett makes two Shortsword attacks, or makes one Shortsword attack and grabs Elara.'),
  ('Shortsword','<em>Melee Attack Roll:</em> +7, reach 5 ft. <em>Hit:</em> 7 (1d6 + 4) Piercing damage plus 7 (2d6) Poison damage.'),
  ('Hand Crossbow','<em>Ranged Attack Roll:</em> +7, range 30/120 ft. <em>Hit:</em> 7 (1d6 + 4) Piercing damage plus 7 (2d6) Poison damage.'),
  ('Grab Elara','Elara has the Grappled condition (escape DC 15). While she is grappled, Kett can move at full speed carrying her.')],
 bonus=[('Cunning Action','Kett takes the Dash, Disengage or Hide action.'),
  ('Smoke Vial (Recharge 5–6)','A 10-foot-radius sphere of smoke fills a point within 30 feet. It is Heavily Obscured until the end of Kett’s next turn.')],
 reactions=[('Uncanny Dodge','When an attacker Kett can see hits him with an attack roll, he halves the attack’s damage.')])
elara = statcard('Princess Elara', 'Small Humanoid (human), Neutral Good · original design',
 '<b>AC</b> 11 · <b>Initiative</b> +1 (11) · <b>HP</b> 9 (2d6 + 2) · <b>Speed</b> 25 ft.',
 ['7 (−2)','12 (+1)','12 (+1)','13 (+1)','14 (+2)','13 (+1)'],
 '<b>Skills</b> Stealth +3 · <b>Senses</b> Passive Perception 12 · <b>Languages</b> Common',
 '0 (XP 0)',
 traits=[('Protected','If Elara drops to 0 Hit Points, she falls Unconscious and is stable. She never dies.'),
  ('Lirien’s Warning','Once per round, Elara shouts a warning from Lirien. One ally of the party’s choice can’t be Surprised and gains Advantage on its next Dexterity saving throw before the end of the round.')],
 actions=[('Hide','Elara takes the Hide action. She does this every turn she can.')])
statpage('STAT BLOCKS · ACT 3', 'The Quiet Man at Fallow’s Rest',
 'Jory Kett · 4 toughs · 2 scouts · Moderate, 3,800 XP. Toughs and scouts use the statistics in SRD 5.2.1.',
 [kett, elara],
 '<div class="combat-note"><h4>The rest of his crew</h4><p><b>4 toughs</b> (hired blades from Valenne’s docks): they want pay, not death, and flee when Kett does. <b>2 scouts</b> in the trees with longbows: one drops from a branch if hit hard, the other runs to warn Kett if the fight goes against him.</p></div>')

# ================= 11 AFTERMATH =================
page(cols(
'<h3>What the Quiet Man carries</h3>' + ul('<b>A charcoal sketch</b> of Elara, exactly like the one at the checkpoint (Handout 1).',
 '<b>A written contract</b> promising a large payment “for discretion” and “a quiet end to the matter in the forest” (Handout 2). It isn’t signed.',
 'A purse of 40 gp, a smoke vial, and a second hand crossbow.') +
ra('As you unfold the contract, a smell rolls off the paper so thick you can almost taste it: lilacs, and something bitter, like orange peel left too long in the sun.',
 'Elara backs away, coughing. Her face crumples. “That smells like Mother,” she says. “I don’t like that smell. It makes me cough.”') +
note('Suspicion, not proof','This is the first real clue. But many court ladies wear lilac scent, and the anti-royalists claim Madame Lucette, the Queen’s perfumer, sells it at market to anyone with silver. Let the players argue about it.') + pic('portrait-elara',260,'Princess Elara, nine years old and nobody’s fool.','50% 20%'),
'<h3>If Kett is taken alive</h3><p>He is a professional. He won’t name his employer, because he doesn’t know it.</p>' + ra('“I never met the client. I never do. The money came through a steward’s man in a grey coat, the paper smelled like a perfumer’s shop, and the price was more than I make in a year. You don’t ask questions at that price.”') +
ul('<b>A DC 14 Wisdom (Insight) check:</b> he’s telling the truth.',
 '<b>A DC 15 Charisma (Intimidation) check:</b> he adds that the steward’s man paid in new crowns “straight from somebody’s strongbox”.',
 'Kett can be handed to the guild, the Dowager, or Captain Ashby later. He will not testify unless promised his life.') +
'<h3>Elara decides</h3><p>After the fight, Elara’s Trust rises by 1 if the party protected her. She refuses to go near the castle until she knows who sent the man. She asks to be taken to Barnaby, “who lives above the candle shop in the lower town. He showed me once.”</p>' +
note('Why not take her straight to the King?','Access to the King is controlled by the Gilded Guard, the Queen’s own people. Any child brought to the castle gate would be taken “for her safety”, straight to the Queen. If the party forces it anyway, see Act 6.')))

# ================= 12 ROAD =================
page(cols(
'<h3>The road to Valenne</h3><p>Two days’ ride back across the plain. Elara rides in front of whoever has earned the most Trust, wrapped in someone’s cloak, and talks more as the miles go by.</p><h3>The camp that night</h3><p>Give the players a quiet scene. This is where they fall in love with her.</p>' + ra(
 'Elara sits close to the fire, turning the gem in her fingers. It glows very faintly, like a candle behind frosted glass.',
 '“Lirien’s been in here for hundreds of years,” she says. “She watched all the old queens. She knows how you’re meant to curtsey and which fork is for fish. She says I’m doing it wrong, mostly.” A small smile. “She saved me. Now she’s too tired to talk much. I talk for both of us.”') +
'<h3>What Lirien knows</h3><p>If the party asks Elara to ask Lirien questions, Lirien answers through her, slowly and crossly:</p>' + ul(
 '“The man in the room had a key. Doors don’t open themselves.”',
 '“Your new guards came the week before. They didn’t know your name.”',
 '“The old queens had poisoners too. The clever ones always smiled at dinner.”') + pic('scene-campfire',260,'Elara and the faint glow of the gem by the fire.'),
'<h3>Disguising the princess</h3><p>Everyone in Valenne has seen the sketch. The party must get Elara into the city unnoticed.</p>' + ul(
 '<b>Cut her curls and dress her as a boy:</b> Elara is furious, then delighted. Lirien is scandalised.',
 '<b>Hide her in a cart or a sack:</b> a DC 12 Dexterity (Stealth) check for the group at the gate.',
 '<b>Magic</b> such as <em>Disguise Self</em> on a companion, or a story to the gate guard: let it work if it’s clever.') +
'<h3>Gossip in the city</h3><p>Valenne is buzzing. As they reach the lower town, the party hears:</p>' + ul(
 '“The Queen’s ordered the inner guard doubled at the castle.”',
 '“Ned Ploughwright’s lot were drinking to the princess’s death in the Crooked Quill. Disgusting.”',
 '“The old Dowager’s carriage was outside the barracks by the river gate yesterday.”') +
note('Time check','The party should reach Valenne on the evening of Day 3 or the morning of Day 4. The final session is at noon on Day 4. Tell the players the bells will ring for it. They have one morning.') + pic('scene-valenne-gate',230,'The river gate of Valenne.')))

# ================= 13 ACT 4 =================
page(cols(
'<h2>Act 4 — Barnaby Thrupp</h2><p><em>About 45 minutes.</em></p><h3>The candle shop</h3><p><b>Ruddock’s Candles</b> is a chandler’s shop in a crooked lane of the lower town, all wax-smell and dangling wicks. Barnaby lodges in two rooms upstairs. Across the lane, a man in a gold-trimmed cloak is pretending to read a pamphlet: the Gilded Guard are watching the house.</p>' + ra(
 'The stairs creak. The door opens a crack on its chain, and a long, anxious face peers out: grey whiskers, a dressing gown buttoned to the throat, a candlestick held like a sword.',
 'Then he sees the child behind you. The candlestick drops. “Your Highness,” he whispers, and he is on his knees in the doorway with his arms round her, and Elara is crying, and so, quite openly, is he.') +
note('Playing Barnaby Thrupp','Forty years in royal service. Fussy, precise, apologises to furniture. Terrified, and brave anyway. Voice: a grandfather clock that has been told bad news.') +
'<h3>Getting past the watcher</h3>' + ul('A DC 13 Dexterity (Stealth) check to slip in round the back.',
 'Distract him: a dropped purse, a loud argument, a candle cart.',
 'If he sees them, he runs to report. The Queen hears by morning; the corrupt soldiers in Act 5 are ready.'),
'<h3>Barnaby’s story</h3>' + ra(
 '“A fortnight before Her Highness vanished, her guards were changed. Her own guard, Captain Ashby and her people, sent to the old barracks by the river gate. In their place, the Gilded Guard. They guard the King and Queen, not children. I thought it most improper, with the treaty and the envoys in the castle.”',
 '“I said so to Her Majesty. She told me I was old, and slow, and that I would have been let go by midsummer anyway. I was dismissed that evening. The next night…” He looks at Elara and can’t finish.') +
'<h3>Barnaby’s records</h3><p>Barnaby kept copies. Taking royal papers home was against the rules, and he knows it, but he couldn’t bear to leave them.</p>' + ul(
 '<b>The duty rosters</b> for the princess’s household, before and after (Handout 3).',
 '<b>The signed order</b> moving Captain Ashby’s guard to the river gate and the Gilded Guard to the princess’s door. It is signed by the Queen’s household steward, <b>Percival Lisle</b>, “by Her Majesty’s command”.') +
'<p>This is <b>evidence</b> (see the tracker on page 16), but not proof of murder. A queen may move guards as she pleases.</p>' +
note('Barnaby’s advice','“Find Captain Ashby. She loves that child like her own. But they will be watching her, as they are watching me. I cannot go with you. If I am seen with Her Highness, they will say I took her.”')))

# ================= 14 ACT 4 cont =================
page(cols(
'<h3>The red herrings</h3><p>Three people look guilty. None of them did it. Each has their own secret, and each can be cleared. The party can meet them in any order, on the morning of Day 4 or the evening before.</p>'
'<h3>Barnaby himself</h3><p><b>Why he looks guilty:</b> dismissed a day before the attack, bitter, and the rumours say so.</p><p><b>His secret:</b> he took the duty records home, which is theft from the crown.</p><p><b>Cleared by:</b> the records themselves, which show the guard change was the Queen’s doing, and by Elara, who trusts him completely.</p>'
'<h3>Ned Ploughwright and the anti-royalists</h3><p>A big, loud printer with ink to the elbows, holding court in a back room of the <b>Crooked Quill</b> tavern. Some of his friends openly hope the princess is dead: “one less royal mouth to feed”.</p><p><b>Their secret:</b> they paid a palace kitchen maid for gossip about the search, and they print pamphlets mocking the King (Handout 6).</p><p><b>Cleared by:</b> Ned’s notes on the gossip show they were as surprised by the disappearance as anyone. A DC 13 Intelligence (Investigation) check of his accounts shows every penny went on paper and ink, not assassins.</p>' +
ra('“Kill a child? I print rude pictures of the King with a donkey’s ears, friend. That’s my whole revolution.” He jabs a thick finger at you. “But if you want to know who hates that little girl, ask who gains. It isn’t me.”'),
'<h3>Dowager Queen Wilhelmina</h3><p>The King’s mother: tiny, ancient, silver cane, eyes like a hawk. She openly distrusts the Queen and has been making her own enquiries. She finds the party, not the other way round: her carriage pulls up beside them in the street.</p>' + ra(
 'The carriage door opens. A small, very old woman in black looks you over, then looks at the child. Something in her face cracks, just for a moment.',
 '“Get in,” she says. “All of you. Quickly. And somebody tell that sprite to stop sulking. I knew her crown before your grandparents were born.”') +
'<p><b>Her secret:</b> she has hired an informant inside the Gilded Guard, and has been meeting Ned Ploughwright behind her son’s back to learn what the anti-royalists know.</p><p><b>Cleared by:</b> her informant’s notes, which point at the Queen’s private household, and by her joining the party. She becomes their ally for the rest of the adventure.</p>' +
note('Playing Wilhelmina','Sharp, rude, funny and frightened for her grandchild. Never says please. Taps her cane when she has decided something. Voice: a duchess crossed with a pair of scissors.') +
note('No proof yet','None of this proves the Queen ordered the attack. It all points the same way, and the players will feel it. The proof comes in Act 5.')))

# ================= 15 ACT 5 =================
page(cols(
'<h2>Act 5 — The River-Gate Barracks</h2><p><em>About 45 minutes.</em></p><h3>The old barracks</h3><p>A tired stone building by the river gate: a drill yard, a drying yard full of washing, a stable, and a barred gate onto the street. Captain Ashby’s guard have been posted here “until further notice” to watch barges. They are bored, angry and loyal.</p><p>They are also being watched. A squad of <b>corrupt court soldiers</b> loiters at the gate, under orders to stop anyone reaching Ashby and to report anything odd to the Queen’s steward.</p>' + ra(
 'Rain on the river. Washing flapping in the drying yard. At the barracks gate, a knot of soldiers in court colours dice on an upturned barrel. They look up as you come along the quay, and one of them stands, slowly, hand on his sword.') +
combat('The corrupt soldiers','<b>8 guards, 2 warrior veterans and 1 spy</b>, using the statistics in SRD 5.2.1. Low, 1,800 XP. More come if a horn is blown (the spy carries it).') + pic('scene-barracks',280,'The old barracks by the river gate.'),
'<h3>Three ways in</h3>' + ul(
 '<b>Talk them down:</b> a DC 15 Charisma (Persuasion or Deception) check with a good story gets the party through the gate. Wilhelmina’s presence or her seal gives Advantage.',
 '<b>Sneak in:</b> over the wall of the drying yard, a DC 13 Dexterity (Stealth) group check. Fail, and the spy sees them.',
 '<b>Fight:</b> the guards are paid men and surrender when the veterans fall. The veterans know what they’re protecting and fight on.') +
'<h3>If the horn is blown</h3><p>Four more guards arrive in 3 rounds, and Captain Ashby’s people pour out of the barracks with drawn swords, on the party’s side. The fight is over quickly, but the Queen knows by noon that her secret is out.</p>' +
note('If the watcher reported','If Barnaby’s watcher or the Quiet Man got word back, the soldiers are expecting the party: the spy is already on the roof, and talking them down needs DC 18.') +
'<h3>Captain Maud Ashby</h3>' + ra(
 'A tall woman with cropped grey hair and a scar through one eyebrow strides across the yard, takes one look at the child beside you, and drops to one knee in the mud. “Your Highness. Oh, you wicked, brave girl. We looked everywhere.”') +
note('Playing Captain Ashby','Blunt, warm, furious. Has been sick with guilt for eight days. Swears like a soldier, then apologises to Elara for it. Voice: a drill sergeant at a christening.')))

# ================= 16 ACT 5 cont + TRACKER =================
page(
'<h3>The letter</h3>' + ra(
 '“Ten days before it happened, I got this,” Ashby says. She pulls a folded paper from inside her jacket. “Orders to report to Her Majesty alone. Not to the King. Because ‘the castle may have been infiltrated’. Then they moved us here.”',
 'She hands it to you. The smell hits you before the words do: lilacs and bitter orange.') +
'<div class="layout-cols"><div class="flow-col"><h3>This is the moment</h3><p>Put the letter (Handout 4) beside the contract (Handout 2). Let the players compare them.</p>' + ul(
 '<b>The scent:</b> the same lilac and bitter orange.',
 '<b>The paper:</b> the same heavy cream stock with a faint watermark of a swan.',
 '<b>The folding:</b> both folded in three, then the corner tucked in. A DC 12 Intelligence (Investigation) check spots it; anyone who has handled court letters knows it at once.',
 '<b>The handwriting:</b> the same looping hand, with the same odd crossed “t”.') +
'<p><b>The case is earned here.</b> The letter is signed by the Queen herself. The contract came from the same desk.</p></div><div class="flow-col"><h3>The steward’s ledger</h3><p>Ashby’s guards have been watching the watchers. They know the corrupt soldiers are paid weekly by a man in a grey coat from the Queen’s household, <b>Percival Lisle’s</b> clerk.</p>' + ul(
 '<b>Search the spy</b> or the veterans: a page torn from a payment ledger (Handout 5), listing payments to “the forest matter”, “the gate men” and “J.K., in full on completion”.',
 '<b>Or follow the clerk</b> to the steward’s offices in the castle’s lower ward, with Ashby’s help, and lift the ledger itself (DC 14 Dexterity (Sleight of Hand) or a clever distraction).') +
note('Ashby joins','Captain Ashby and her guard will stand with the party in the Great Hall. She cannot get them near the King: the Gilded Guard hold every door.') + '</div></div>' +
'<h3>Evidence tracker</h3><p>Any <b>two</b> of these, shown after Lirien breaks free in the Great Hall, convince the King. Tick them off as the party finds them.</p><div class="qw-track">'
'<div><b>1 · THE CONTRACT &amp; SKETCH</b>On the Quiet Man, Act 3. Scent of lilac and bitter orange.</div>'
'<div><b>2 · CAPTAIN ASHBY’S LETTER</b>Act 5. Same scent, paper, folding and hand as the contract. Signed by the Queen.</div>'
'<div><b>3 · BARNABY’S RECORDS</b>Act 4. Duty rosters and the guard-change order signed by the steward.</div>'
'<div><b>4 · THE STEWARD’S LEDGER</b>Act 5. Payments to “the forest matter” and “J.K.”, from the Queen’s household.</div></div>' +
'<p><b>Also helpful:</b> Wilhelmina’s informant’s notes; the Quiet Man himself, if alive and promised his life.</p>', wide=True)

# ================= 17 ACT 6 =================
page(cols(
'<h2>Act 6 — The Road to the King</h2><p><em>About 20 minutes.</em></p><h3>A council of war</h3><p>Barnaby and the Dowager Queen meet the party (in Wilhelmina’s carriage, in the barracks, or in Barnaby’s rooms, whichever is safest). Both want the same thing now: Elara back with her father, and the truth told in front of everyone.</p>' + ra(
 'Wilhelmina taps her cane on the floor, twice. “The King is in the Great Hall with the Free City envoys. Every door is held by Cressida’s gilded peacocks. We are not getting the child in by asking nicely.”',
 'Barnaby clears his throat. “There is,” he says, “a servants’ stair.”') +
'<h3>Three ways in</h3><p>Let the players choose. Each brings them to the Great Hall during the noon session.</p>' + table(['Way','How it works'],[
 ['<b>The servants’ stair</b>','Barnaby knows the kitchens and the old wine stair up behind the Great Hall’s musicians’ gallery. A DC 13 Dexterity (Stealth) group check to slip through the kitchens in borrowed aprons. Fail: a cook recognises Barnaby and shrieks, and they arrive with the Gilded Guard on their heels.'],
 ['<b>A royal summons</b>','Wilhelmina writes a summons in her own hand: the party are “witnesses for the Dowager’s petition”. The Gilded Guard can’t refuse the King’s mother, but they can delay. A DC 14 Charisma (Intimidation or Persuasion) check, with Wilhelmina glaring, gets them in on time.'],
 ['<b>The Dowager’s escort</b>','The party walk in as Wilhelmina’s attendants, Elara hidden in the folds of her great black cloak. Everyone stares at the Dowager; nobody looks at the servants. Simple, bold, and Wilhelmina enjoys it enormously.']]),
'<h3>Taking the evidence</h3><p>Everything the party has found goes with them. Barnaby carries his records in a leather case he has polished twice. Wilhelmina carries her informant’s notes in her sleeve.</p>' +
'<h3>If the party forced it early</h3><p>If the party tried to take Elara straight to the castle (before Act 4 or 5), she was taken “for her safety” by the Gilded Guard at the gate and delivered to the Queen. She is alive, locked in her rooms: the Queen needs a public, deniable end, not a body.</p><p>The party can still gather evidence and come in by one of the ways above. In the Great Hall, Elara is brought in under guard by the Queen as “the impostor”, and the finale becomes a rescue: one extra battle-mage, and the party must reach her through the fight.</p>' +
note('What the Queen knows','By noon on Day 4 the Queen knows the party is coming, from the watcher, the horn, or simply because her assassin never reported back. She has placed Magus Sabran Holt and his battle-mages in the musicians’ gallery and her agents among the servants. She has her accusation ready.') +
note('The King','King Aldous has hardly slept in eight days. He is gentle, tired, and has been told by everyone he trusts that his daughter is dead. He wants to believe otherwise more than anything, which is exactly why he will not believe it without proof.')))

# ================= 18 THE HALL: WHO'S THERE =================
page(banner('banner-great-hall',230,'The Great Hall of Valenne') + cols(
'<h3>The Great Hall</h3><p>A long hall of pale stone with a hammer-beam roof, tall windows on both sides, and a musicians’ gallery at the far end above the doors. The treaty table runs down the middle, covered in maps and seals. The King sits at its head. The Queen sits at his right hand.</p>'
'<h3>Who is in the room</h3>' + table(['Who','Where','What they do'],[
 ['King Aldous','Head of the table','Demands calm. Will not act without proof.'],
 [Q,'At his right','Accuses the party. Gives the signal.'],
 ['Prince Benedict','With his nurse, by the side door','Hurried out at the first shout. Safe throughout.'],
 ['Free City envoys (4)','Down the table','Shocked. Shield themselves; later witnesses.'],
 ['Gilded Guard (8)','Doors and walls','Most are honest and confused. See page 22.'],
 ['Magus Holt and 2 battle-mages','Musicians’ gallery','Knowingly complicit. Strike on the signal.'],
 ['The Queen’s agents (2 spies, 4 toughs)','Among the servants','Knowingly complicit.'],
 ['Captain of the Gilded Guard','By the King','Knowingly complicit. Fights.']]),
'<h3>Arranging the scene</h3><p>Before the party arrives, sketch the hall for your players: the long table, the gallery at the back, the doors. Allies come in with the party: Barnaby, Wilhelmina, Captain Ashby and some of her guard (as many as the players have earned).</p>' +
note('The Queen’s certainty',f'{Q} is not frightened. She is sure she is right, and she has rehearsed this. When she speaks, she speaks calmly, sadly, as a grieving mother forced to defend her husband. She is very good. Let the players feel how dangerous that is.') +
'<h3>The singing stone</h3><p>Every courtier knows the old story: the gem in the crown of Queen Hespera, centuries ago, that was said to <b>sing</b> on windy nights. It passed down through the royal jewels into Elara’s necklace. Most people think it’s a nursery tale. It isn’t.</p>' +
note('Time','The noon bell rings as the party reaches the hall. The session has begun. Turn the page.')))

# ================= 19 ACT 7 =================
page(banner('banner-accusation',230,'The Queen rises','50% 35%') + cols(
'<h2>Act 7 — The Great Hall</h2><p><em>About 60 minutes, with the ending.</em></p>' + ra(
 'The doors open on a long, bright hall full of silence. At the far end, at the head of a table heaped with maps, a tired man in a plain crown looks up from a document. He sees the child beside you.',
 'For a moment nobody breathes. The King half rises. “Elara?”',
 'Then the woman at his right hand stands, quite slowly, and her voice rings down the hall like a bell. “Guards. Those people are assassins. My husband, my daughter is dead. That child is a magical impostor, brought here to reach you. Do not let her near the King.”') +
'<h3>The accusation</h3><p>The Queen has rehearsed this. She claims:</p>' + ul('The party are hired killers come to disrupt the treaty and murder the King.',
 'The real princess is dead: “her body was found in the river, and I have wept for her every night since”.',
 'This child is an illusion or a changeling. “Look at her. Does that look like a princess to you?”'),
'<h3>The room splits</h3><p>Give each ally a moment, quickly, in turn:</p>' + ul(
 '<b>The King:</b> “Everyone stand down! Nobody moves!”',
 '<b>Wilhelmina:</b> “Let the child speak, Aldous. For once in your life, listen.”',
 '<b>Barnaby:</b> fumbles open his leather case. “Your Majesty, I have the records…”',
 '<b>Captain Ashby:</b> steps in front of Elara, sword drawn but lowered.',
 '<b>The envoys:</b> on their feet, calling for calm.') +
'<p>The players can speak too. Let them try. They get one sentence each before it goes wrong.</p>' +
ra('The Queen’s eyes go to the musicians’ gallery. She nods, once.',
 'Up in the gallery, three figures in grey robes raise their hands together, and the air of the hall tears open with light.') +
note('No stopping it','The Queen has already given the order. Whatever the players say, the attack comes. This is the story, not the GM forcing it: she cannot afford to let the child speak.')))

# ================= 20 LIRIEN BREAKS FREE (wide) =================
page(
'<h3>Lirien breaks free</h3>' + ra(
 'A blaze of fire, lightning and force roars down from the gallery towards the child and everyone around her.',
 'And the gem at Elara’s throat answers. It flares blue-white. A wind comes out of nowhere, out of everywhere, a howling wall of air that catches the spell in mid-flight and flings it up into the hammer-beams, where it bursts harmlessly in a shower of sparks.',
 'The gem cracks. Then it shatters.',
 'Hanging in the air in front of Elara, at the heart of a whirlwind that sends maps and seals and hats flying across the hall, is a tiny luminous figure no bigger than your hand: a girl made of light and wind, with hair like streaming cloud and a face like thunder.',
 '“How DARE you,” says Lirien, and every window in the Great Hall rattles. “How dare you attack my princess.”') +
'<div class="layout-cols"><div class="flow-col"><h3>What it proves</h3><p>Every courtier knows the story of the singing stone. The moment Lirien appears, everyone in the hall knows this is the real princess: no impostor would carry Queen Hespera’s gem, and no illusion could hold a sprite. The King knows his daughter.</p><p>It does not yet prove who sent the killer. That is what the evidence is for.</p>' +
note('Lirien does not win the fight','Lirien has spent everything she has on that one wind. She stays at Elara’s shoulder, shielding her, shouting abuse at the enemy, and once per round can grant one creature within 30 feet half cover from the swirling air. She does not attack. The party must win this.') +
'</div><div class="flow-col"><h3>The final battle</h3>' + ul(
 '<b>The Queen’s knowingly complicit followers fight:</b> Magus Holt, two battle-mages, the Captain of the Gilded Guard, two spies and four toughs. High, 5,600 XP. Stat blocks on the next page.',
 '<b>The honest people try to stop it:</b> the King, Wilhelmina, Barnaby, Ashby and the envoys call for surrender, protect the innocent, and shout the truth. Ashby’s guards hold the doors.',
 '<b>The ordinary Gilded Guard waver.</b> They were told the party were assassins. Each round, a player can use their action to show evidence or shout the truth: the honest guards drop out of the fight one group at a time and start helping.',
 '<b>The Queen does not fight.</b> She stands at the head of the table, white-faced, and keeps giving orders until she has no one left to give them to.') +
combat('Elara in the battle','Elara stays behind Lirien. If an enemy reaches her, Ashby or Barnaby throws themselves in the way. If everything goes wrong, Holt’s mages seize her as a hostage, never kill her.') + '</div></div>', wide=True)

# ================= 21 STATS FINALE =================
mage = statcard('Court Battle-Mage', 'Medium Humanoid (any), Lawful Neutral · original design',
 '<b>AC</b> 12 (15 with <em>Mage Armor</em>) · <b>Initiative</b> +2 (12) · <b>HP</b> 49 (9d8 + 9) · <b>Speed</b> 30 ft.',
 ['9 (−1)','14 (+2)','12 (+1)','17 (+3)','12 (+1)','11 (+0)'],
 '<b>Saving Throws</b> Int +5, Wis +3 · <b>Skills</b> Arcana +5 · <b>Senses</b> Passive Perception 11 · <b>Languages</b> Common and two others',
 '3 (XP 700; PB +2)',
 traits=[('Sworn to the Queen','The battle-mage knows exactly what it is doing. If Magus Holt falls, it can be talked into surrendering with a DC 13 Charisma (Persuasion or Intimidation) check.')],
 actions=[('Multiattack','The battle-mage makes two Arcane Bolt attacks.'),
  ('Arcane Bolt','<em>Ranged Attack Roll:</em> +5, range 120 ft. <em>Hit:</em> 10 (2d6 + 3) Force damage.'),
  ('Spellcasting','The battle-mage casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 13): <em>At will:</em> <em>Light</em>, <em>Mage Hand</em>. <em>1/day each:</em> <em>Mage Armor</em>, <em>Shatter</em>, <em>Thunderwave</em>.')],
 reactions=[('Shield (1/Day)','When hit by an attack roll, the battle-mage gains +5 AC until the start of its next turn, including against the triggering attack.')])
holt = statcard('Magus Sabran Holt', 'Medium Humanoid (human), Lawful Neutral · original design',
 '<b>AC</b> 12 (15 with <em>Mage Armor</em>) · <b>Initiative</b> +3 (13) · <b>HP</b> 82 (15d8 + 15) · <b>Speed</b> 30 ft.',
 ['9 (−1)','14 (+2)','12 (+1)','19 (+4)','13 (+1)','14 (+2)'],
 '<b>Saving Throws</b> Int +7, Wis +4 · <b>Skills</b> Arcana +7, Insight +4 · <b>Senses</b> Passive Perception 11 · <b>Languages</b> Common and three others',
 '6 (XP 2,300; PB +3)',
 traits=[('The Queen’s Man','Holt believes in the Queen’s cause and fights to the end while she stands. If she surrenders or flees, he surrenders.')],
 actions=[('Multiattack','Holt makes three Arcane Bolt attacks, or casts a spell and makes one Arcane Bolt attack.'),
  ('Arcane Bolt','<em>Ranged Attack Roll:</em> +7, range 120 ft. <em>Hit:</em> 13 (2d8 + 4) Force damage.'),
  ('Spellcasting','Holt casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 15): <em>At will:</em> <em>Mage Hand</em>, <em>Message</em>. <em>1/day each:</em> <em>Fireball</em>, <em>Lightning Bolt</em>, <em>Mage Armor</em>.')],
 bonus=[('Misty Step (2/Day)','Holt teleports up to 30 feet to an unoccupied space he can see.')],
 reactions=[('Counterspell (1/Day)','Holt casts <em>Counterspell</em> in response to a spell he can see being cast within 60 feet.')])
statpage('STAT BLOCKS · THE GREAT HALL', 'The Queen’s loyal followers',
 'Magus Holt · 2 court battle-mages · 1 Captain of the Gilded Guard (guard captain) · 2 spies · 4 toughs · High, 5,600 XP. The guard captain, spies and toughs use the statistics in SRD 5.2.1.',
 [holt, mage],
 '<div class="combat-note"><h4>The opening strike</h4><p>Holt and both battle-mages begin the fight having used their opening action on the combined attack Lirien stops. Roll initiative straight after Lirien’s entrance. Holt and the mages are in the musicians’ gallery (15 feet up, reached by a narrow stair at each end); the spies and toughs come out of the servants’ door; the Captain of the Gilded Guard stands by the King.</p></div>')

# ================= 22 WINNING THE ROOM =================
page(cols(
'<h3>Winning the room</h3><p>At any point in the battle, a character can use an action to put evidence in front of the King. Each piece shown is a short, vivid moment: Barnaby’s trembling hands, the smell of the letter, Ashby’s furious voice.</p>' + table(['Evidence shown','The King…'],[
 ['None','…hesitates. He believes his daughter is alive, but not who is to blame. The fight goes on until the complicit are beaten.'],
 ['One piece','…turns to look at his wife. “Cressida?” She says nothing.'],
 ['Two or more','…believes. “Guards. Arrest the Queen.” The honest Gilded Guard turn at once. The remaining fighters lose heart: each makes a DC 13 Wisdom saving throw or surrenders.']]) +
'<h3>With fewer than two</h3><p>The party must win the room another way: beat the complicit, take the Queen, or get Kett, Holt or Lisle to confess. Wilhelmina helps: she tells her son, in front of the whole court, about her own informant.</p>'
'<h3>The Queen’s fate</h3><p>It depends on what the party does and what they found.</p>' + ul(
 '<b>Arrested:</b> she goes quietly at the end, chin up. “I did what was necessary. History will understand me.”',
 '<b>Fled:</b> if the party is slow, she slips out through the side door after her son’s nurse, and escapes with her steward. A loose thread.',
 '<b>Fallen:</b> if the party kills her, the King mourns his wife and his marriage both. Elara watches. Let that land.'),
'<h3>Prince Benedict</h3><p>Benny is two. In every ending he is safe: carried out at the first shout by his nurse, and later found asleep in the royal nursery with a wooden horse. Elara insists on seeing him before anything else is settled. “He didn’t do anything. He’s only little.”</p>' + pic('scene-reunion',250,'A father and his daughter.') +
note('The honest Gilded Guard','Most of the inner-court guard are ordinary soldiers who were told the party were killers. Once the truth is clear, they help. Only the Captain of the Gilded Guard and the steward’s men knew. Make that clear: it matters for how the players feel about the fight.') +
'<h3>After the battle</h3>' + ra(
 'The hall is wrecked: maps everywhere, chairs overturned, smoke curling from the rafters. The King comes down the length of the table, stepping over seals and scrolls, and drops to his knees in front of his daughter.',
 'He doesn’t say anything. He just holds her. Over his shoulder, a tiny figure made of light folds her arms and looks extremely pleased with herself.')))

# ================= 23 ENDING =================
page(cols(
'<h2>Ending — The Tiny Crown</h2>' + ra(
 'Later, when the hall is quiet and the envoys have been taken somewhere with brandy, Elara sits on the edge of the treaty table, swinging her legs. Lirien hovers in front of her face. For the first time, they can see each other.',
 '“You’re very small,” Elara says.',
 '“You’re very rude,” says Lirien. “I have always said so.” And then they are both laughing, and then they are both crying.',
 'Lirien tells her, gently, that she wants to go home: back to the Thistlewood, where the wind is wild, the place she was taken from before Elara’s great-great-great-grandmother was born.') +
ra('Elara is quiet for a long time. Then she picks up a twisted scrap of the broken necklace setting, a little loop of gold with three bent points, and works it carefully between her fingers until it is round.',
 'She holds it out. A crown, no bigger than a ring.',
 'For centuries Lirien watched queens wear crowns. She learned how they walked, how they spoke, which fork was for fish. She never once thought anyone would give one to her, simply because she was loved.',
 'She puts it on. It fits perfectly.',
 '“Queen Lirien,” she says, trying it out. Then, more firmly: “Queen Lirien of the Thistlewood.” She curtseys to Elara, perfectly, the way the old queens did. And then she is gone, a gust of warm air through the open window, out over the roofs of Valenne and south towards the trees.'),
pic('scene-lirien-crown',260,'Queen Lirien of the Thistlewood.') + '<h3>Record what happened</h3>' + ul('Whether the Queen was arrested, fled or fell.',
 'Whether the Quiet Man lived, and what became of him.',
 'Which red herrings the party cleared, and which they wrongly accused.',
 'Whether the woodcutters’ camp got its medicine (the guild remembers).') +
'<h3>Rewards</h3>' + ul('<b>The guild pay:</b> 50 gp each, if the medicine got through.',
 '<b>The King’s gratitude:</b> 250 gp each, a royal writ of safe passage, and a standing invitation to court.',
 '<b>From Elara:</b> each character gets a drawing. They are not very good. Lirien would have said so.',
 '<b>From Wilhelmina:</b> a sharp nod and, to whoever impressed her most, her silver cane’s spare tip. “For luck. Don’t lose it.”') +
'<h3>Loose threads</h3>' + ul('If the Queen fled, she is out there with her steward and a grudge.',
 'Ned Ploughwright prints a pamphlet about the whole affair. It is extremely rude about everyone, including the party.',
 'Some nights in Valenne, when the wind blows from the south, Elara opens her window and swears she can hear singing.')))

# ================= 24 NOTES =================
notes_page()

# ================= 25 QUICK REFERENCE =================
page(cols(
'<h2>GM quick reference</h2><h3>The clocks</h3>' + ul('<b>Day 1:</b> party reaches Fallow’s Rest. The Quiet Man is sent.',
 '<b>Day 2, dusk:</b> the Quiet Man attacks.', '<b>Day 4, noon:</b> the final session. Elara is declared dead if she isn’t there.') +
'<h3>Elara’s Trust (0–5)</h3>' + ul('<b>3:</b> leaves the woods with the party.', '<b>4:</b> tells them who she is; asks for Barnaby.', '<b>5:</b> shows them the gem.',
 'One roll can earn 1 Trust, no more.') +
'<h3>Elara</h3><p>AC 11, 9 HP, never dies. Hides every turn. One warning a round from Lirien.</p>'
'<h3>Encounters</h3>' + table(['Act','Enemies','Difficulty'],[
 ['3','Jory Kett, 4 toughs, 2 scouts','Moderate, 3,800 XP'],
 ['5','8 guards, 2 warrior veterans, 1 spy','Low, 1,800 XP (avoidable)'],
 ['7','Magus Holt, 2 battle-mages, guard captain, 2 spies, 4 toughs','High, 5,600 XP']]),
'<h3>The evidence (any two after Lirien appears)</h3>' + ul('1 · The contract and sketch (Act 3).', '2 · Captain Ashby’s letter (Act 5): <b>the proof</b>.', '3 · Barnaby’s records (Act 4).', '4 · The steward’s ledger (Act 5).') +
'<h3>Key DCs</h3>' + table(['Check','DC'],[
 ['Notice the checkpoint sergeant’s worry (Insight)','13'],['Follow Elara’s footprints (Survival)','10'],['Know the royal ribbon (Investigation)','13'],
 ['Escape Kett’s grab','15'],['Kett telling the truth (Insight)','14'],['Get into Valenne hidden (Stealth, group)','12'],
 ['Slip past Barnaby’s watcher (Stealth)','13'],['Talk past the barracks soldiers (Persuasion/Deception)','15 (18 if warned)'],
 ['Over the drying-yard wall (Stealth, group)','13'],['Match the letter’s folding (Investigation)','12'],['Lift the steward’s ledger (Sleight of Hand)','14'],
 ['Servants’ stair (Stealth, group)','13'],['Royal summons (Intimidation/Persuasion)','14'],['Battle-mage surrenders after Holt falls (Persuasion/Intimidation)','13']])))

# ================= 26 THEATRE OF THE MIND =================
page(cols(
'<h2>Theatre of the mind</h2><p>The whole adventure runs without maps or miniatures. Describe positions by landmarks, not squares, and keep Elara’s position clear at all times: players should always know how far she is from danger.</p>'
'<h3>Fallow’s Rest at dusk</h3><p>The clearing: well in the middle, waystation to the north, stable east, storehouse west, the trees all round. Kett starts in the trees to the south, his scouts up two oaks at the clearing’s edge. Elara starts wherever she was.</p>'
'<h3>The barracks</h3><p>The quay and the gate; inside, the drill yard; behind it the drying yard (washing lines give half cover and hide movement). The spy watches from the gatehouse roof.</p>'
'<h3>The Great Hall</h3><p>Long table down the middle; King at the far end; gallery above the far doors (15 feet up, a stair at each end); servants’ door on the left; side door to the royal apartments on the right. Allies stand with the party at the near doors.</p>',
'<table><thead><tr><th style="text-align:left">Call it</th><th style="text-align:left">Means</th></tr></thead><tbody>'
'<tr><td><b>Right there</b></td><td>Within 5 ft</td></tr><tr><td><b>Close</b></td><td>A few strides, 10–25 ft</td></tr>'
'<tr><td><b>Across the clearing / hall</b></td><td>30–60 ft</td></tr><tr><td><b>Up in the gallery</b></td><td>15 ft up, 60 ft away</td></tr>'
'<tr><td><b>Far</b></td><td>Out of reach this round</td></tr></tbody></table>' +
'<h3>Without the handouts</h3><p>If you have no printer and no phones, read each handout aloud. For the letter, let the players hold the two papers in their imagination: describe the scent, the cream paper with its swan watermark, the fold, the crossed “t”. Ask them what they notice. Don’t tell them.</p>' + pic('scene-thistlewood',300,'The Thistlewood, where Lirien was born.') +
'<h3>Lirien without a voice</h3><p>Lirien speaks only through Elara until the Great Hall. Use Elara’s face: she listens to the air, nods, rolls her eyes, giggles. When Lirien finally speaks in the hall, change your voice completely. Make it big.</p>' +
note('Keeping the party together','Acts 4 and 5 can split the party: some at the candle shop, some at the barracks. Let them, but cut between them often, and bring them together before Act 6.')))

# ================= 27 CHARACTERS =================
page(cols(
'<h2>Appendix — Characters</h2>' +
castp('portrait-elara', '<p><strong>Princess Elara</strong> <em>(nine, heir to the throne).</em> Frightened, suspicious, stubborn, brave. Quotes Lirien constantly. Calls her stepmother “Mother”. Voice: a kitten that has decided to be a lion.</p>') +
castp('portrait-lirien', '<p><strong>Lirien</strong> <em>(wind sprite, centuries old).</em> Trapped in Queen Hespera’s gem for centuries; watched queens rise and fall. Opinionated, loyal, convinced she knows everything about royalty. Voice (when free): a gale in a teacup.</p>') +
castp('portrait-cressida', f'<p><strong>{Q}</strong> <em>(the Queen).</em> Elegant, composed, certain. Wants her son on the throne and believes it will save the realm. Never raises her voice until the end. Voice: still water over a drop.</p>') +
castp('portrait-aldous', '<p><strong>King Aldous</strong> <em>(the King).</em> Gentle, exhausted, honest. Loves his daughter; trusts his wife. Voice: a man reading his own bad news.</p>') +
'<p><strong>Prince Benedict, “Benny”</strong> <em>(two).</em> Sticky, cheerful, innocent. Safe in every ending.</p>' +
castp('portrait-wilhelmina', '<p><strong>Dowager Queen Wilhelmina</strong> <em>(the King’s mother).</em> Tiny, ancient, silver cane. Rude, clever, secretly soft. Voice: a duchess crossed with a pair of scissors.</p>'),
castp('portrait-barnaby', '<p><strong>Barnaby Thrupp</strong> <em>(the dismissed butler).</em> Forty years’ service. Fussy, frightened, loyal to the bone. Voice: a grandfather clock that has been told bad news.</p>') +
castp('portrait-ashby', '<p><strong>Captain Maud Ashby</strong> <em>(Elara’s guard captain).</em> Cropped grey hair, scar through one eyebrow, swears and apologises. Voice: a drill sergeant at a christening.</p>') +
castp('portrait-gideon', '<p><strong>Gideon Fallow</strong> <em>(waystation keeper).</em> Kind, nervous, guilty about telling the patrol. Voice: a robin that has seen a cat.</p>') +
castp('portrait-hettie', '<p><strong>Hettie Marsh</strong> <em>(guild clerk).</em> Brisk, inky, calls everyone “love”. Voice: a kettle just before it boils.</p>') +
castp('portrait-kett', '<p><strong>Jory Kett, “the Quiet Man”</strong> <em>(assassin).</em> Calm, polite, professional. Never met his client. Smells of smoke and oranges.</p>') +
'<p><strong>Magus Sabran Holt</strong> <em>(the Queen’s battle-mage).</em> Cold, loyal, believes in her cause.</p>'
'<p><strong>Percival Lisle</strong> <em>(the Queen’s household steward).</em> Keeps her secret accounts. Thin, grey, careful. Never seen in play unless the party goes looking.</p>'
'<p><strong>Ned Ploughwright</strong> <em>(anti-royalist printer).</em> Loud, inky, rude about the King, innocent of murder.</p>'
'<p><strong>Madame Lucette</strong> <em>(the Queen’s perfumer).</em> Sells the lilac-and-bitter-orange scent; a red herring at most.</p>'
'<p><strong>Queen Hespera</strong> <em>(long dead).</em> The queen consort whose crown first held the gem. The “singing stone” story is hers.</p>'))

# ================= 28 NOTES =================
notes_page()

# ================= 29–34 HANDOUTS =================
def handout(num, name, inner):
    n = len(pages)+1
    pages.append(f'<div class="running" style="--accent:{ACC}"><span>{T}</span><span>PLAYER HANDOUT</span></div><div class="pf-body columns handout-page oo-prop" style="--accent:{ACC}"><div class="layout-cols"><div class="flow-col"><p class="map-eyebrow">PLAYER HANDOUT {num}</p><h3>{name}</h3>{inner}</div></div><div class="oo-qr"><img alt="QR code" src="{BASE}/qr/handout-{num}.png"><span><b>SCAN ME</b>Open “{name}”<br>on your phone</span></div></div><div class="folio-footer"><span>{T}</span><span>{n}</span></div>')
HANDOUTS = []
def H(num, name, inner, phone):
    handout(num, name, inner); HANDOUTS.append((num, name, phone))

H(1, 'The sketch', '<div class="qw-hand ink"><div class="qw-sketch">[ charcoal sketch of a girl of about nine:<br>dark curls, a small serious face, a cut gem on a chain at her throat ]</div><p style="text-align:center"><b>MISSING. HER ROYAL HIGHNESS THE PRINCESS ELARA.</b></p><p style="text-align:center">Nine years. Dark curls. Wears a blue gem on a gold chain. Last seen at the castle of Valenne. Any person with knowledge must report to the Queen’s Guard at once. A reward is offered.</p></div>',
  'MISSING. Her Royal Highness the Princess Elara. Nine years. Dark curls. Wears a blue gem on a gold chain. Last seen at the castle of Valenne. Any person with knowledge must report to the Queen’s Guard at once. A reward is offered.')
H(2, 'The contract', '<div class="qw-hand"><span class="scent">LILAC · BITTER ORANGE</span><p>To the bearer.</p><p>For your discretion in the matter discussed, the sum agreed: one half now, the remainder upon a quiet end to the matter in the forest. There is to be no noise, no witness and no mark that would trouble the search.</p><p>The likeness enclosed is accurate. The matter is small and frightened and will not have gone far.</p><p>You will not seek to know where this comes from. You will be paid as promised.</p><p style="text-align:right">— No signature —</p></div>',
  'To the bearer. For your discretion in the matter discussed, the sum agreed: one half now, the remainder upon a quiet end to the matter in the forest. There is to be no noise, no witness and no mark that would trouble the search. The likeness enclosed is accurate. The matter is small and frightened and will not have gone far. You will not seek to know where this comes from. You will be paid as promised. (No signature. The paper smells strongly of lilac and bitter orange.)')
H(3, 'Barnaby’s records', '<div class="qw-hand ink"><p><b>Household of Her Royal Highness the Princess Elara · Duty roster</b></p><table><thead><tr><th>Post</th><th>Until 2 Kaelum</th><th>From 3 Kaelum</th></tr></thead><tbody><tr><td>Princess’s door, night</td><td>Capt. M. Ashby &amp; two</td><td>Gilded Guard, three</td></tr><tr><td>Princess’s door, day</td><td>Sgt. Penhallow &amp; two</td><td>Gilded Guard, three</td></tr><tr><td>Garden stair</td><td>Guardsman Tibbett</td><td>Gilded Guard, one</td></tr><tr><td>Captain Ashby’s guard</td><td>Princess’s household</td><td>Old barracks, river gate</td></tr></tbody></table><p style="margin-top:14px"><b>ORDER.</b> By Her Majesty’s command, the princess’s guard under Captain Ashby is removed to the old barracks at the river gate until further notice, and the Gilded Guard is assigned to Her Highness’s apartments. This order is not to be discussed.</p><p style="text-align:right">— P. Lisle, Steward of the Queen’s Household</p></div>',
  'Household of Her Royal Highness the Princess Elara. Duty roster. Until 2 Kaelum: Captain Ashby and her guard on the princess’s doors and the garden stair. From 3 Kaelum: the Gilded Guard on every post; Captain Ashby’s guard sent to the old barracks at the river gate. ORDER: By Her Majesty’s command, the princess’s guard under Captain Ashby is removed to the old barracks at the river gate until further notice, and the Gilded Guard is assigned to Her Highness’s apartments. This order is not to be discussed. Signed, P. Lisle, Steward of the Queen’s Household.')
H(4, 'Captain Ashby’s letter', '<div class="qw-hand"><span class="scent">LILAC · BITTER ORANGE</span><p>Captain Ashby,</p><p>We have reason to believe the castle may have been infiltrated. Until this matter is resolved you will report directly and only to Us, and to no other person, however highly placed. You will speak of this to no one.</p><p>Your devotion to Our daughter is known and valued. Trust that We act only for her safety and for the safety of the realm.</p><p style="text-align:right">Cressida, <i>Regina</i></p><div class="seal">C</div></div>',
  'Captain Ashby, We have reason to believe the castle may have been infiltrated. Until this matter is resolved you will report directly and only to Us, and to no other person, however highly placed. You will speak of this to no one. Your devotion to Our daughter is known and valued. Trust that We act only for her safety and for the safety of the realm. Cressida, Regina. (Cream paper with a faint swan watermark, folded in three with the corner tucked in. It smells strongly of lilac and bitter orange.)')
H(5, 'A page from the steward’s ledger', '<div class="qw-hand ink"><p><b>Private account · Q. household · Kaelum</b></p><table><thead><tr><th>Day</th><th>To</th><th>For</th><th>Crowns</th></tr></thead><tbody><tr><td>1</td><td>Gilded Guard, extra duty</td><td>the princess’s apartments</td><td>40</td></tr><tr><td>4</td><td>M. Lucette</td><td>scent, as usual</td><td>12</td></tr><tr><td>6</td><td>J.K.</td><td>the matter, half</td><td>300</td></tr><tr><td>9</td><td>the gate men</td><td>watching the river gate</td><td>24</td></tr><tr><td>12</td><td>patrols, forest road</td><td>the search</td><td>60</td></tr><tr><td>13</td><td>J.K.</td><td>the forest matter, in full on completion</td><td>300</td></tr></tbody></table><p style="margin-top:10px;font-size:12px">Entries in the hand of the steward’s clerk. Initialled P.L.</p></div>',
  'Private account, Q. household, Kaelum. Day 1: Gilded Guard, extra duty, the princess’s apartments, 40 crowns. Day 4: M. Lucette, scent as usual, 12. Day 6: J.K., the matter, half, 300. Day 9: the gate men, watching the river gate, 24. Day 12: patrols, forest road, the search, 60. Day 13: J.K., the forest matter, in full on completion, 300. Initialled P.L.')
H(6, 'The Crooked Quill', '<div class="qw-pamph"><h4>THE CROOKED QUILL</h4><div class="sub">PRINTED IN THE LOWER TOWN · PRICE ONE PENNY · READ IT TWICE</div><p><b>WHERE IS THE PRINCESS?</b> The palace weeps, the Queen leads the search in a very fine cloak, and the King sits in his treaty hall signing away our river tolls to the Free City. Nobody asks who changed the guards. Nobody asks why the butler was sacked.</p><p><b>A ROYAL QUESTION.</b> How many crowns does it take to lose one princess? The Crooked Quill would very much like to know, and would print it if it did.</p><p><b>ALSO.</b> The King’s new hat is a disgrace.</p></div>',
  'THE CROOKED QUILL. Printed in the lower town. Price one penny. Where is the princess? The palace weeps, the Queen leads the search in a very fine cloak, and the King sits in his treaty hall signing away our river tolls to the Free City. Nobody asks who changed the guards. Nobody asks why the butler was sacked. A royal question: how many crowns does it take to lose one princess? The Crooked Quill would very much like to know, and would print it if it did. Also: the King’s new hat is a disgrace.')

# ================= 35–37 PREGENS =================
for k in (1,2,3):
    pages.append(f'<div class="pf-body oo-pregen"><img alt="Pre-generated characters, level 4, page {k}" src="https://oberonandomegaid.github.io/aelderia/characters/handouts/pages/level-04-page-{k}.jpg"></div>')

# ================= 38 NOTES =================
notes_page()

# ================= 39 CREDITS =================
pages.append(f'<div class="running" style="--accent:#51584e"><span>{T}</span><span>CREDITS</span></div><div class="pf-body columns oo-credits" style="--accent:{ACC}"><h2>Credits and licence</h2><p><strong>{T}</strong> is an original adventure by Oberon &amp; Omega, set in the world of Aelderia.</p><h3>Rules licence</h3><p>This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.</p><p>Rules terms used here follow the 2024 revision of the fifth-edition rules as published in SRD 5.2.1. Monsters named in this adventure use the statistics in SRD 5.2.1 unless a full stat block is printed here.</p><p>All characters, places, deities, story text and artwork are © Oberon &amp; Omega. No affiliation with or endorsement by Wizards of the Coast is implied.</p></div><div data-company-watermark="last-page" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:220pt;height:220pt;opacity:0.05;pointer-events:none;z-index:0"><img alt="" style="width:220pt!important;height:220pt!important" src="https://oberonandomegaid.github.io/aelderia/oneshots/shared/oberon-omega-logo.png"></div>')

# ================= 40 BACK =================
pages.append(f'<div class="pf-body edition-cover oo-back" style="--accent:{ACC}"><div class="cv-art"><img alt="" src="{BASE}/img/back.jpg" style="object-position:50% 60%"></div><div class="cv-band"><img class="cv-mark" alt="" src="data:image/svg+xml;base64,{SYMB64}"><p class="bk-blurb">The princess is missing, the kingdom is in mourning, and you have been hired to deliver a crate of medicine. Nobody told you about the wild child at the waystation, or the friend she talks to who isn’t there, or the man in the trees who smells of smoke and oranges. Somebody wants her dead before the bells ring. Somebody very close to the throne.</p><p class="bk-title">The Queen Within</p><p class="cv-meta">LEVEL 4 · 4–6 PLAYERS · 4½ HOURS</p><div class="cv-foot"><span>OBERON &amp; OMEGA</span><img class="bk-logo" alt="Oberon &amp; Omega" src="https://oberonandomegaid.github.io/aelderia/oneshots/shared/oberon-omega-logo.png" style="width:34px!important;height:34px!important;margin:-12px 0 0"><span>AELDERIA</span></div></div></div>')
