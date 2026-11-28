/* kjv-glossary.js – KJV word list: "Words requiring look up". v7.0.46
   Plain meanings for words and phrases in the King James Version that are old,
   have changed meaning, or name things, measures and customs readers no longer know.
   Offline. Public-domain-style plain glosses written for this app.

   Used by:
     - verse-number tap (Brown suggestions, with the meaning shown)
     - tapping a word (meaning shown first)
     - Menu → KJV word list (browse, search, add your own)

   Line format:  forms ;; meaning ;; kind ;; flags ;; note
     forms  – spellings separated by |  (a form with spaces is a phrase;
              re[label]:pattern is a pattern, shown in lists by its label)
     kind   – old | changed | measure | worship | people | nature | phrase | grammar
     flags  – quiet : explained when tapped, but not painted by the verse-number tap
              sometimes : the KJV sense applies only in some verses (shown as "often means")
*/

const KINDS = {
  old: 'Old word',
  changed: 'Meaning has changed',
  measure: 'Measure, money or time',
  worship: 'Worship, law and faith',
  people: 'People and offices',
  nature: 'Plants, animals and things',
  phrase: 'Saying or idiom',
  grammar: 'Old grammar word',
  mine: 'My word'
};

const RAW = `
abase|abased|abasing|abaseth ;; bring low; humble ;; old
abjects ;; worthless outcasts, the lowest people ;; old
adjure|adjured ;; charge someone solemnly, as under oath ;; old
admiration ;; wonder, astonishment ;; changed
affright|affrighted ;; frighten, frightened ;; old
afore|aforetime ;; before; in former times ;; old
agone ;; ago ;; old
albeit ;; although ;; old
alway ;; always ;; old
amerce ;; fine (make someone pay a money penalty) ;; old
anon ;; at once, immediately ;; old
apace ;; quickly ;; old
apothecary|apothecaries ;; maker of perfumes and ointments ;; people
artillery ;; weapons (here a bow and arrows) ;; changed
asswage|asswaged ;; lessen, go down, subside ;; old
astonied ;; stunned, dismayed ;; old
attent ;; attentive ;; old
avouched ;; openly declared, publicly acknowledged ;; old
backbiters|backbiting|backbiteth ;; slanderers; slander (speaking evil behind someone's back) ;; old
bare ;; carried; or (of a child) gave birth to ;; old ;; quiet sometimes
re[bare a son]:\\bbare\\s+(?:him|her|them|unto\\s+\\w+|a\\s+son|sons|a\\s+daughter|daughters|children|twins|jacob|esau|isaac|ishmael|cain|seth)\\b ;; gave birth to ;; old
beeves ;; cattle, oxen (plural of "beef") ;; old
begat|begot|begotten|beget|begettest|begetteth ;; fathered; became the father (or ancestor) of ;; old
beguile|beguiled|beguiling ;; deceive, deceived ;; old
behoved|behooved ;; was necessary, was fitting ;; old
bestead ;; hard pressed, in distress ;; old
besom ;; broom ;; old
betimes ;; early; in good time ;; old
bewray|bewrayeth|bewrayed ;; reveal, give away, betray ;; old
blains ;; boils, open sores ;; old
bolled ;; in bud, forming seed pods ;; old
bowels ;; inner feelings, the heart, compassion (sometimes the body's inner parts) ;; changed ;; sometimes
bruit ;; rumour, report ;; old
buckler|bucklers ;; small round shield ;; nature
caul|cauls ;; net or band for the hair; also the fatty membrane over the liver ;; nature
careful ;; anxious, full of worry ;; changed ;; sometimes ;; "Be careful for nothing" (Philippians 4:6) means do not be anxious.
carriage|carriages ;; baggage, things carried (not a vehicle) ;; changed
chapiter|chapiters ;; carved top of a pillar ;; nature
chapmen ;; travelling traders, merchants ;; people
charity ;; love (self-giving Christian love) ;; changed
churl|churlish ;; rude, harsh, mean-spirited (person) ;; old
cieled|cieling ;; panelled (with wood) ;; old
clave ;; clung to; or split ;; old
cleave|cleaveth ;; cling to, hold fast; or split apart ;; old ;; sometimes
clouted ;; patched ;; old
cockatrice|cockatrices ;; poisonous snake (adder, viper) ;; nature
coney|conies ;; rock badger (hyrax), a small rock-dwelling animal ;; nature
comfortable|comfortably ;; comforting, encouraging; tenderly ;; changed
communication|communications ;; speech, talk; or sharing, fellowship ;; changed ;; sometimes ;; "Let your communication be, Yea, yea" (Matthew 5:37) means your speech.
concupiscence ;; strong desire, lust ;; old
confection|confectionaries ;; perfume blended from spices; perfume-makers ;; old
contemn|contemned|contemneth ;; despise, treat with contempt ;; old
convenient ;; fitting, proper ;; changed ;; sometimes
conversation ;; conduct, way of life (not talk) ;; changed
corn ;; grain (wheat, barley), not maize ;; changed
cracknels ;; hard biscuits, small cakes ;; old
cumber|cumbereth|cumbered ;; burden; take up ground uselessly; distracted ;; old
cunning ;; skilful, expert (sometimes crafty) ;; changed ;; sometimes
curious ;; skilfully made; (curious arts) magic ;; changed ;; sometimes
damnation|damned|damn ;; condemnation, condemned (judgment) ;; changed ;; sometimes
daysman ;; mediator, umpire between two sides ;; people
ghost ;; spirit (Holy Ghost: the Holy Spirit; gave up the ghost: died) ;; changed ;; quiet
want|wanted|wanteth|wanting ;; lack, be without ;; changed ;; sometimes
alleging ;; showing by evidence, laying out the proof ;; changed
score|twoscore|threescore|fourscore|sixscore ;; a score is twenty (twoscore 40, threescore 60, fourscore 80, sixscore 120) ;; measure
children of israel ;; the people of Israel ;; phrase ;; quiet
dayspring ;; dawn, daybreak ;; old
dearth ;; famine, scarcity of food ;; old
debate ;; strife, quarrelling ;; changed
delicate|delicately|delicates ;; luxurious, pampered; delicacies ;; changed ;; sometimes
discover|discovered|discovereth ;; uncover, lay bare, expose ;; changed ;; sometimes
divers ;; various, several ;; old
dote|doted ;; be foolishly devoted to; lust after ;; old
drave ;; drove ;; old
durst ;; dared ;; old
earing ;; ploughing ;; old
emerods ;; tumours, swellings (perhaps haemorrhoids) ;; old
emulations ;; jealous rivalries ;; old
ensample|ensamples ;; example, pattern ;; old
ensue ;; pursue, follow after ;; changed
eschew|eschewed|escheweth ;; avoid, turn away from ;; old
espoused ;; engaged to be married (betrothed) ;; old
evidence|evidences ;; deed, written record of a purchase ;; changed ;; sometimes
exaction|exactions ;; oppressive demand, harsh tax ;; old
fain ;; gladly, would like to ;; old
fatling|fatlings ;; young animal fattened for food or sacrifice ;; nature
fats ;; vats (for wine or oil) ;; old
fet|fetcht ;; fetched ;; old
fetch a compass|fetched a compass ;; go around, circle round ;; phrase
fitches ;; a seed plant (probably black cumin or spelt) ;; nature
flagon|flagons ;; jug for wine; in some verses a raisin cake ;; nature
fleshhook|fleshhooks ;; fork for lifting meat from the pot ;; nature
flux ;; dysentery ;; old
forasmuch ;; since, because ;; old
forswear ;; break an oath, swear falsely ;; old
forward ;; eager, willing; (set forward) direct, oversee ;; changed ;; quiet sometimes
fowl|fowls ;; bird, birds ;; old
froward|frowardly|frowardness ;; perverse, contrary, stubborn ;; old
fuller|fullers ;; one who washes and whitens cloth ;; people
gainsay|gainsaying|gainsayers ;; speak against, contradict, oppose ;; old
garner|garners ;; granary, storehouse for grain ;; nature
gat ;; got; went ;; old
gay ;; fine, splendid (clothing) ;; changed
gin|gins ;; trap, snare ;; old
girdle|girdles ;; belt, sash ;; nature
glede ;; kite (a bird of prey) ;; nature
graven ;; carved (a graven image is a carved idol) ;; old
greaves ;; armour for the shins ;; nature
grudge|grudging ;; grumble, complain ;; changed ;; sometimes
habergeon|habergeons ;; coat of mail (armour) ;; nature
haft ;; handle (of a dagger) ;; old
hale ;; drag, haul ;; old
halt|halted|halteth ;; lame, limping; to limp ;; changed
haply ;; perhaps, by chance ;; old
hard by ;; near, close beside ;; phrase
hardly ;; with difficulty ;; changed ;; sometimes
heady ;; rash, headstrong ;; old
heretofore ;; before now ;; old
hireling ;; hired worker ;; people
hitherto ;; until now; up to this point ;; old
holden ;; held ;; old
holpen ;; helped ;; old
honest|honestly ;; honourable, of good character, decent ;; changed ;; sometimes
hosen ;; trousers, leggings ;; nature
hough|houghed ;; hamstring (cut the leg tendons of a horse) ;; old
howbeit ;; however, nevertheless ;; old
husbandman|husbandmen ;; farmer, farmers ;; people
husbandry ;; farming; a cultivated field ;; old
implead ;; bring charges against, accuse ;; old
importunity ;; persistence in asking ;; old
inasmuch ;; because, since; to the extent that ;; old
incontinent|incontinency ;; lacking self-control ;; changed
infidel ;; unbeliever ;; old
insomuch ;; so that, to such an extent that ;; old
instantly ;; urgently, earnestly ;; changed
jot ;; the smallest letter (Hebrew yod); the least bit ;; old
kine ;; cows, cattle ;; old
knop|knops ;; ornamental knob or bud ;; nature
laver|lavers ;; large bronze basin for washing ;; worship
leasing ;; lies, falsehood ;; old
let ;; often allow; sometimes hinder, hold back ;; changed ;; quiet sometimes
letteth ;; hinders, holds back ;; changed
re[was let]:\\b(?:was|were|been)\\s+let\\b ;; was hindered, held back ;; changed
lewd|lewdness ;; wicked, base; vile behaviour ;; changed
liberal|liberality|liberally ;; generous, generosity ;; changed
list|listed|listeth ;; wish, please, choose ;; old ;; sometimes
lively ;; living, full of life ;; changed
lucre ;; money, gain (filthy lucre: dishonest gain) ;; old
lunatick ;; having seizures (epileptic) ;; old
lusty ;; vigorous, strong ;; changed
mammon ;; wealth, riches ;; old
manifold ;; many and various ;; old
mansions ;; dwelling places ;; changed
maw ;; stomach ;; old
mean ;; common, lowly, ordinary ;; changed ;; quiet sometimes
meat|meats ;; food (not only flesh) ;; changed
re[it is meet]:\\b(?:it\\s+is|is\\s+it|was|were|seemed|thought\\s+it|it\\s+was|is\\s+not)\\s+(?:not\\s+)?meet\\b|\\bmeet\\s+for\\b ;; fitting, proper, right ;; changed
help meet ;; a helper suited to him (meet = fitting) ;; phrase
mete|meted|meteyard ;; measure, measured ;; old
mincing ;; taking short, dainty steps ;; old
mollified ;; softened, soothed ;; old
morrow ;; the next day ;; old
murrain ;; deadly cattle disease ;; old
naughty|naughtiness ;; worthless, bad, wicked ;; changed
nephews ;; grandchildren, descendants ;; changed
nether ;; lower ;; old
nigh ;; near ;; old
noisome ;; harmful, deadly ;; old
nurture ;; training, discipline ;; old
oblation|oblations ;; offering ;; worship
occupy|occupied|occupieth ;; trade, do business ;; changed ;; sometimes
ouches ;; settings for gems ;; nature
outlandish ;; foreign ;; changed
paps ;; breasts ;; old
pate ;; top of the head ;; old
peculiar ;; specially one's own, a treasured possession ;; changed
peradventure ;; perhaps ;; old
pilled ;; peeled ;; old
pitiful ;; full of pity, compassionate ;; changed
pommels ;; bowl-shaped tops of pillars ;; nature
potsherd|potsherds|sherd|sherds ;; broken piece of pottery ;; nature
presently ;; at once, immediately ;; changed
prevent|prevented|preventest ;; go before, precede, come to meet ;; changed
pricks ;; goads (pointed sticks for driving oxen); in Numbers 33:55 thorns ;; changed ;; sometimes
privily ;; secretly ;; old
proper ;; fine, handsome; one's own ;; changed ;; sometimes
publish|published ;; proclaim, make known ;; changed ;; quiet sometimes
purloining ;; pilfering, stealing small amounts ;; old
quaternion|quaternions ;; squad of four soldiers ;; people
quick ;; living, alive ;; changed ;; sometimes
quicken|quickened|quickeneth|quickening ;; make alive, give life ;; changed
raiment ;; clothing ;; old
ravin|ravening|ravenous ;; prey; greedily tearing prey ;; old
reins ;; kidneys; the inner self (deepest feelings and thoughts) ;; old
rent ;; tore, torn (past of rend) ;; old ;; sometimes
replenish|replenished ;; fill ;; changed
rereward ;; rear guard ;; old
rie ;; spelt (a kind of wheat) ;; nature
road ;; raid ;; changed ;; sometimes
room|rooms ;; place, seat (at a table) ;; changed ;; quiet sometimes
rudiments ;; first principles, basic elements ;; old
scrip ;; small bag for a journey ;; nature
seethe|sod|sodden ;; boil, boiled ;; old
shambles ;; meat market ;; old
shapen ;; shaped, formed ;; old
shew|shewed|sheweth|shewest|shewing ;; show ;; old ;; quiet
silly ;; simple, easily led ;; changed
sincere ;; pure, unmixed ;; changed ;; sometimes
sith ;; since ;; old
smote|smitten|smite|smiteth ;; struck; often killed ;; old ;; quiet
sop ;; piece of bread dipped in the dish ;; nature
sottish ;; foolish, stupid ;; old
spoil|spoils ;; plunder, loot taken in war ;; changed ;; sometimes
stiffnecked ;; stubborn, unwilling to submit ;; phrase
strait|straitly|straitened|straitness ;; narrow; strictly; hemmed in, distressed ;; old
strake ;; struck; lowered (the sails) ;; old
strange ;; foreign ;; changed ;; quiet sometimes
study ;; make every effort, be diligent ;; changed
suborned ;; secretly paid or persuaded to lie ;; old
suffer|suffered|suffereth ;; often allow, permit; sometimes undergo pain ;; changed ;; quiet sometimes
superfluity ;; overflowing excess ;; old
surfeiting ;; overindulgence (in food and drink) ;; old
sware ;; swore ;; old
swaddling ;; strips of cloth wrapped around a newborn ;; old
swine ;; pigs ;; old
tabret|tabrets|timbrel|timbrels ;; tambourine, hand drum ;; nature
taches ;; clasps, hooks ;; nature
tale ;; count, full number (or a story) ;; changed ;; quiet sometimes
tarry|tarried|tarrieth|tarrying ;; stay, wait, delay ;; old
temperance ;; self-control ;; changed
tempt|tempted|tempteth ;; test, put to the test (or entice to sin) ;; changed ;; quiet sometimes
thither|hither|whither|thence|hence|whence ;; there / here / where; from there / from here / from where ;; grammar ;; quiet
tire|tires ;; headdress, head ornaments ;; nature ;; sometimes
tittle ;; small stroke on a letter; the least detail ;; old
travail|travailed|travaileth|travailing ;; hard labour, toil; the pains of childbirth ;; old
trode ;; trod ;; old
trow ;; think, suppose ;; old
twain ;; two ;; old
unawares ;; without knowing; unexpectedly ;; old
unction ;; anointing ;; worship
usury ;; interest charged on a loan (not only excessive interest) ;; changed
vail|vails ;; veil ;; old
verily ;; truly ;; old
vex|vexed|vexation ;; trouble, harass, distress ;; changed
victuals ;; food, provisions ;; old
viol|viols ;; stringed instrument (harp or lute) ;; nature
virtue ;; power, strength ;; changed ;; quiet sometimes ;; "Virtue had gone out of him" (Mark 5:30) means power.
wantonness ;; sexual excess, lack of restraint ;; old
waxed|waxeth|waxen ;; grew, became (waxed old: grew old) ;; old
wealth ;; welfare, well-being ;; changed ;; quiet sometimes
wench ;; young woman, servant girl ;; old
whit ;; the least bit ;; old
wimples ;; shawls, cloaks ;; nature
wist ;; knew ;; old
withal ;; also, besides; with it ;; old
withs ;; fresh cords or bowstrings ;; nature
witty ;; clever, discerning ;; changed
wont ;; accustomed, used to ;; old
wot|wotteth ;; know, knows ;; old
wroth ;; very angry ;; old
wrought ;; worked, made, did ;; old
yea ;; yes; indeed, even ;; old ;; quiet
nay ;; no ;; old ;; quiet
lest ;; so that ... not; for fear that ;; grammar ;; quiet
wherefore ;; therefore; or why ;; grammar ;; quiet
howsoever|whatsoever|whosoever|whithersoever ;; however / whatever / whoever / wherever ;; grammar ;; quiet
thereof|therein|thereon|thereto|whereby|wherein|whereunto|wherewith ;; of it / in it / on it / to it / by which / in which / to which / with which ;; grammar ;; quiet
henceforth|thenceforth ;; from now on; from then on ;; grammar ;; quiet
notwithstanding ;; nevertheless, even so ;; grammar ;; quiet
yonder ;; over there ;; grammar ;; quiet
thee|thou|thy|thine ;; you, your, yours (one person) ;; grammar ;; quiet ;; In the KJV, thee/thou/thy speak to one person; ye/you speak to more than one.
ye ;; you (more than one person) ;; grammar ;; quiet
art|hast|hath|doth|dost|shalt|wilt|canst ;; are / have / has / does / do / shall / will / can ;; grammar ;; quiet
saith|spake|brake ;; says / spoke / broke ;; grammar ;; quiet
cubit|cubits ;; about 18 inches (45 cm): elbow to fingertip ;; measure
span ;; about 9 inches (23 cm): the spread of a hand ;; measure ;; sometimes
handbreadth ;; about 3 inches (7.5 cm) ;; measure
furlong|furlongs ;; about 607 feet (185 m) ;; measure
fathoms ;; about 6 feet (1.8 m), a depth measure ;; measure
sabbath day's journey ;; about 2,000 cubits (a little over half a mile) ;; measure
shekel|shekels ;; a weight of about 0.4 oz (11 g); also a silver coin of that weight ;; measure
gerah|gerahs ;; one twentieth of a shekel ;; measure
bekah ;; half a shekel ;; measure
maneh ;; about 50 shekels (roughly 1¼ lb) ;; measure
talent|talents ;; about 75 lb (34 kg) of silver or gold; a huge sum ;; measure
pence|penny|pennyworth ;; denarius, a silver coin: a day's pay for a labourer ;; measure
farthing|farthings ;; a very small copper coin ;; measure
mite|mites ;; the smallest copper coin ;; measure
ephah ;; dry measure, about 3/5 bushel (22 litres) ;; measure
omer ;; dry measure, a tenth of an ephah (about 2 quarts) ;; measure
homer ;; dry measure, ten ephahs (about 6 bushels) ;; measure
cor ;; the same as a homer, about 6 bushels ;; measure
hin ;; liquid measure, about a gallon (3.7 litres) ;; measure
bath|baths ;; liquid measure, about 6 gallons (22 litres) ;; measure
log of oil ;; a log is a small liquid measure, about 1/3 litre (just over half a pint) ;; measure
cab ;; dry measure, about 2 pints (1.2 litres) ;; measure
firkins ;; liquid measure, about 9 gallons (34 litres) ;; measure
re[fourth watch]:\\b(?:the\\s+)?(?:first|second|third|fourth)\\s+watch\\b ;; a watch was one part of the night (3 or 4 hours) ;; measure
re[third hour]:\\b(?:the\\s+)?third\\s+hour\\b ;; about 9 in the morning ;; measure
re[sixth hour]:\\b(?:the\\s+)?sixth\\s+hour\\b ;; about noon ;; measure
re[ninth hour]:\\b(?:the\\s+)?ninth\\s+hour\\b ;; about 3 in the afternoon ;; measure
re[eleventh hour]:\\b(?:the\\s+)?eleventh\\s+hour\\b ;; about 5 in the afternoon (the last hour of the working day) ;; measure
ephod ;; the priest's sleeveless outer vestment; also used when asking God for guidance ;; worship
urim|thummim ;; objects kept in the high priest's breastplate, used to learn God's will ;; worship
teraphim ;; household idols ;; worship
shewbread ;; the holy bread set out each week on the table before the LORD ;; worship
mercy seat ;; the gold lid of the ark of the covenant, where atoning blood was sprinkled ;; worship
censer|censers ;; pan for carrying burning coals and incense ;; worship
mitre ;; the priest's turban ;; worship
meat offering|meat offerings|meal offering|meal offerings ;; grain offering (flour, oil, incense), not animal meat ;; worship
burnt offering|burnt offerings|burnt sacrifice ;; offering burned completely on the altar ;; worship
peace offering|peace offerings ;; fellowship offering, partly eaten as a shared meal ;; worship
sin offering|sin offerings ;; offering to cover a sin ;; worship
trespass offering|trespass offerings ;; guilt offering, with repayment for a wrong done ;; worship
wave offering|wave offerings|wave breast ;; portion waved before the LORD, then given to the priests ;; worship
heave offering|heave offerings|heave shoulder ;; portion lifted up and set apart for the LORD and the priests ;; worship
drink offering|drink offerings ;; wine poured out as an offering ;; worship
freewill offering|freewill offerings ;; voluntary offering ;; worship
firstfruits ;; the first and best of the harvest, given to God ;; worship
tithe|tithes ;; a tenth given to God ;; worship
jubile ;; the fiftieth year, when land returned to its families and slaves went free ;; worship
holy convocation ;; sacred assembly ;; worship
tabernacle of the congregation ;; the tent of meeting, where God met with Israel ;; worship
phylacteries ;; small boxes holding Scripture, worn on the forehead and arm ;; worship
selah ;; a pause or musical direction in the Psalms (exact meaning uncertain) ;; worship
higgaion ;; a musical direction, perhaps "meditation" (uncertain) ;; worship
maschil ;; title of a teaching psalm (meaning uncertain) ;; worship
michtam ;; psalm title (meaning uncertain) ;; worship
shiggaion|shigionoth ;; psalm title, perhaps a passionate song (uncertain) ;; worship
sheol ;; Hebrew word for the grave, the place of the dead ;; worship
firmament ;; expanse; the sky stretched out like a canopy ;; worship
anathema ;; accursed, devoted to destruction ;; worship
maranatha ;; Aramaic: "Our Lord, come!" ;; worship
raca ;; Aramaic insult: "empty-head, worthless fool" ;; worship
abba ;; Aramaic: "Father" ;; worship
corban ;; "an offering": something vowed to God ;; worship
hosanna ;; "Save now!" (a cry of praise) ;; worship
alleluia ;; "Praise the LORD" ;; worship
leaven|leavened ;; yeast; leavened = made with yeast (leaven often pictures something that spreads, usually sin) ;; worship
unleavened ;; made without yeast ;; worship
grove|groves ;; usually an Asherah pole, a wooden idol of the goddess Asherah (in Genesis 21:33 a tree) ;; worship ;; sometimes
high places ;; hilltop worship sites, often for idols ;; worship
molten ;; cast in metal (a molten image is a metal idol) ;; worship
familiar spirit|familiar spirits ;; a spirit consulted by a medium ;; worship
necromancer ;; one who consults the dead ;; worship
soothsayer|soothsayers|soothsaying ;; fortune-teller ;; worship
divination|divinations|diviners ;; fortune-telling, reading omens ;; worship
propitiation ;; a sacrifice that turns away God's wrath by taking away sin ;; worship
atonement ;; covering for sin that restores peace with God ;; worship
remission ;; forgiveness, release (of sins) ;; worship
reprobate|reprobates ;; rejected, failing the test ;; worship
edify|edified|edifying|edification ;; build up (in faith) ;; worship
regeneration ;; new birth; renewal of all things ;; worship
earnest ;; down payment that guarantees the rest ;; worship ;; quiet sometimes ;; "The earnest of the Spirit" (2 Corinthians 1:22) means a deposit guaranteeing what is to come.
supplication|supplications ;; humble, earnest prayer ;; worship
longsuffering ;; patience, slow to anger ;; worship
lasciviousness ;; shameless sensuality ;; worship
chambering ;; sexual immorality ;; worship
revellings ;; wild parties, drunken carousing ;; worship
seditions ;; rebellions, divisions ;; worship
variance ;; strife, quarrelling ;; worship
whoredom|whoredoms ;; sexual immorality; often unfaithfulness to God by idolatry ;; worship
uncircumcised ;; outside God's covenant; (uncircumcised lips/heart) closed, unresponsive ;; worship ;; sometimes
nethinims ;; temple servants who helped the Levites ;; people
nazarite ;; person under a vow: no wine, no haircut, no touching the dead ;; people
publican|publicans ;; tax collector ;; people
centurion ;; Roman officer over about 100 soldiers ;; people
tetrarch ;; ruler of a region (a minor ruler under Rome) ;; people
deputy ;; Roman governor of a province (proconsul) ;; people ;; sometimes
scribe|scribes ;; expert in the Law of Moses ;; people ;; quiet
pharisee|pharisees ;; strict Jewish party keeping the law and the traditions of the elders ;; people ;; quiet
sadducee|sadducees ;; Jewish priestly party that denied the resurrection ;; people ;; quiet
herodians ;; supporters of Herod's family ;; people
levite|levites ;; member of the tribe of Levi, who served at the tabernacle and temple ;; people ;; quiet
eunuch|eunuchs ;; castrated man; often a royal official ;; people
concubine|concubines ;; secondary wife ;; people
handmaid|handmaiden|handmaids ;; female servant ;; people
bondman|bondmen|bondmaid|bondwoman|bondservant ;; slave ;; people
steward ;; household manager ;; people
bishop ;; overseer (an elder of the church) ;; people
presbytery ;; the body of elders ;; people
deacon|deacons ;; servant, helper in the church ;; people
gentiles ;; the non-Jewish nations ;; people ;; quiet
seer ;; prophet ("one who sees") ;; people
proselyte|proselytes ;; convert to the Jewish faith ;; people
minister ;; servant, attendant ;; changed ;; quiet sometimes
tares ;; darnel, a weed that looks like wheat ;; nature
husks ;; carob pods (pig food) ;; nature
hyssop ;; small bushy plant used for sprinkling ;; nature
gall ;; bitter poison; bitterness ;; nature
wormwood ;; bitter plant; bitterness ;; nature
myrrh ;; fragrant resin used in perfume and burial ;; nature
frankincense ;; fragrant resin burned as incense ;; nature
aloes ;; fragrant wood ;; nature
bdellium ;; fragrant resin (or perhaps a pearl) ;; nature
shittim|shittah ;; acacia (wood or tree) ;; nature
gopher ;; an unknown wood (perhaps cypress) ;; nature
almug|algum ;; a precious wood (perhaps sandalwood) ;; nature
sycomore|sycomores ;; fig-mulberry tree (not the sycamore) ;; nature
teil tree ;; terebinth, a large oak-like tree ;; nature
spikenard ;; costly perfumed ointment made from the nard plant ;; nature
pottage ;; thick stew ;; nature
lentiles ;; lentils ;; nature
parched corn ;; roasted grain ;; nature
mess ;; serving, portion of food ;; nature ;; sometimes
cruse ;; small jar or flask ;; nature
behemoth ;; a huge beast (perhaps the hippopotamus) ;; nature
leviathan ;; great sea creature (perhaps the crocodile) ;; nature
satyr|satyrs ;; wild goat (or goat-demon) ;; nature
hart|harts ;; male deer ;; nature
hind|hinds ;; female deer ;; nature
pygarg ;; a kind of antelope ;; nature
chamois ;; mountain sheep ;; nature
ossifrage ;; bearded vulture ;; nature
bittern ;; a marsh bird (or perhaps the hedgehog) ;; nature
asp|asps ;; poisonous snake (cobra) ;; nature
unicorn|unicorns ;; wild ox ;; changed
nitre ;; natron (a kind of soda), used for washing ;; nature
brimstone ;; burning sulphur ;; nature
ague ;; fever ;; old
psaltery|psalteries ;; stringed instrument (a kind of harp) ;; nature
sackbut ;; stringed instrument (a small triangular harp) ;; nature
dulcimer ;; a musical instrument (perhaps a bagpipe) ;; nature
cornet|cornets ;; horn, ram's-horn trumpet ;; nature
organ|organs ;; pipe or flute (not a keyboard) ;; nature
mantle ;; cloak ;; nature
kerchiefs ;; head coverings, veils ;; nature
manna ;; the bread from heaven in the wilderness (the name means "What is it?") ;; nature
loins ;; waist and hips; the seat of strength; (out of his loins) his descendants ;; old
gave up the ghost|give up the ghost|yielded up the ghost|giveth up the ghost ;; died ;; phrase
re[gird up thy loins]:\\bgirde?d?\\s+up\\s+(?:thy|the|his|your|their)\\s+loins\\b ;; get ready for action (tuck up the long robe into the belt) ;; phrase
re[knew his wife]:\\bknew\\s+(?:[A-Z]\\w+\\s+)?(?:his\\s+wife|her\\s+not|not\\s+a\\s+man|no\\s+man)\\b|\\bknown\\s+(?:a\\s+)?man\\b|\\bknow\\s+not\\s+a\\s+man\\b ;; had marital relations with ("knew not" means had not) ;; phrase
re[lie with]:\\b(?:lie|lay|lain|lieth|lying)\\s+with\\b(?!\\s+(?:my|his|thy|their|our)\\s+fathers) ;; have sexual relations with (in most verses) ;; phrase ;; sometimes
re[went in unto]:\\bwent\\s+in\\s+unto\\s+(?:her|his\\s+wife|hagar|bilhah|zilpah|ruth)\\b ;; had marital relations with ;; phrase
re[uncover nakedness]:\\buncover\\s+(?:the|her|his|thy)\\s+(?:\\w+'?s\\s+)?nakedness\\b|\\buncovered\\s+(?:his|her|their)\\s+(?:\\w+'?s\\s+)?nakedness\\b ;; have sexual relations with (a forbidden relationship) ;; phrase
re[cover his feet]:\\bcover(?:eth)?\\s+his\\s+feet\\b ;; relieve himself ;; phrase
re[pisseth against the wall]:\\bpisseth\\s+against\\s+the\\s+wall\\b ;; (a blunt idiom) every male ;; phrase
re[lifted up his heel]:\\blift(?:ed)?\\s+up\\s+(?:his|the)\\s+heel\\b ;; turned against, betrayed ;; phrase
re[heap coals of fire]:\\bheap\\s+coals\\s+of\\s+fire\\b ;; make him burn with shame by your kindness ;; phrase
re[rent his clothes]:\\brent\\s+(?:his|their|her|my|thy)\\s+(?:clothes|garments?|mantle|robe)\\b ;; tore one's clothing (a sign of grief or horror) ;; phrase
sackcloth ;; rough goat-hair cloth worn in mourning or repentance ;; nature
bowels of mercies ;; deep, heartfelt compassion ;; phrase
god forbid ;; certainly not! (an emphatic no) ;; phrase
god save the king ;; long live the king ;; phrase
the quick and the dead ;; the living and the dead ;; phrase
re[kick against the pricks]:\\bkick\\s+against\\s+the\\s+pricks\\b ;; fight against the goad (resist God and only hurt yourself) ;; phrase
respecter of persons ;; one who shows favouritism ;; phrase
re[children of Belial]:\\b(?:sons?|children|daughter|man|men)\\s+of\\s+belial\\b ;; worthless, wicked people ;; phrase
re[set his face]:\\bset\\s+(?:his|my|their|thy)\\s+face\\b ;; firmly resolved to go, or turned against ;; phrase
re[hewers of wood]:\\bhewers?\\s+of\\s+wood\\b ;; the lowest labourers ;; phrase
beside himself|beside thyself|beside ourselves ;; out of his mind ;; phrase
take thought|taketh thought|taking thought ;; be anxious, worry ;; phrase
of a truth ;; truly ;; phrase ;; quiet
re[to wit]:\\bto\\s+wit\\b ;; namely, that is; (do you to wit) we make known to you ;; phrase
on this wise|after this wise|in like wise ;; in this way ;; phrase
in no wise ;; not at all, by no means ;; phrase
by and by ;; at once, immediately ;; phrase
re[sat at meat]:\\b(?:sat|sit|sitteth|sitting|sate)\\s+at\\s+meat\\b ;; reclined at a meal ;; phrase
re[waxed old]:\\bwax(?:ed|eth|en)?\\s+(?:old|cold|strong|great|fat|rich|hot|dim|sore|worse|bold|wanton|louder)\\b ;; grow (old, cold, strong ...); became ;; phrase
it came to pass ;; it happened ;; phrase ;; quiet
re[from Dan even to Beersheba]:\\bfrom\\s+dan\\s+(?:even\\s+)?to\\s+beer-?sheba\\b ;; the whole land, north to south ;; phrase
`;

function escapeReg(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const LETTER = "A-Za-z0-9";

const PATTERN = /^re\[([^\]]+)\]:(.*)$/;

function isPattern(form) {
  return PATTERN.test(form);
}

function formSource(form) {
  const pm = form.match(PATTERN);
  if (pm) return pm[2];
  const words = form.split(/\s+/).filter(Boolean).map((w) => escapeReg(w).replace(/'/g, "['’]"));
  return '\\b' + words.join("[\\s,;:]+") + '(?![' + LETTER + "'’])";
}

function idOf(forms) {
  const pm = String(forms[0] || '').match(PATTERN);
  return (pm ? 'pattern:' + pm[1] : String(forms[0] || '')).toLowerCase();
}

function parseRaw(raw) {
  const out = [];
  for (const line of raw.split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('//')) continue;
    const [formsPart, meaning, kind, flags, note] = t.split(';;').map((x) => (x || '').trim());
    if (!formsPart || !meaning) continue;
    const forms = isPattern(formsPart) ? [formsPart] : formsPart.split('|').map((f) => f.trim()).filter(Boolean);
    const pm = formsPart.match(PATTERN);
    const f = String(flags || '').split(/\s+/);
    out.push({
      id: idOf(forms),
      forms,
      term: pm ? pm[1] : forms[0],
      meaning,
      kind: kind || 'old',
      quiet: f.includes('quiet'),
      sometimes: f.includes('sometimes'),
      note: note || '',
      builtIn: true
    });
  }
  return out;
}

const BUILT_IN = parseRaw(RAW);

let userEntries = [];   // [{ term, meaning, forms?, note? }]
let hiddenIds = new Set();
let compiled = null;

/** User words and hidden built-ins (saved in settings, so they are in Export). */
export function setUserGlossary(prefs) {
  const p = prefs || {};
  userEntries = Array.isArray(p.entries) ? p.entries.filter((e) => e && e.term && e.meaning) : [];
  hiddenIds = new Set(Array.isArray(p.hidden) ? p.hidden.map((x) => String(x).toLowerCase()) : []);
  compiled = null;
}

function userToEntry(u) {
  const forms = [String(u.term).trim()].concat(
    String(u.forms || '').split(/[|,]/).map((x) => x.trim()).filter(Boolean)
  );
  return {
    id: 'mine:' + forms[0].toLowerCase(),
    forms,
    term: forms[0],
    meaning: String(u.meaning).trim(),
    kind: 'mine',
    quiet: false,
    sometimes: false,
    note: String(u.note || '').trim(),
    builtIn: false
  };
}

function compile() {
  if (compiled) return compiled;
  const mine = userEntries.map(userToEntry);
  const mineForms = new Set([].concat(...mine.map((e) => e.forms.map((f) => f.toLowerCase()))));
  // Your meaning wins over a built-in one for the same word
  const built = BUILT_IN.filter((e) => !e.forms.some((f) => mineForms.has(f.toLowerCase())));
  const all = mine.concat(built);
  const rules = [];
  for (const e of all) {
    for (const form of e.forms) {
      let re;
      try { re = new RegExp(formSource(form), 'gi'); } catch (_) { continue; }
      rules.push({ entry: e, re });
    }
  }
  compiled = { all, rules };
  return compiled;
}

/** Every entry: yours first, then built-in A–Z. */
export function allEntries() {
  const { all } = compile();
  const key = (e) => (e.term || e.meaning).toLowerCase();
  return all.slice().sort((a, b) => (a.builtIn === b.builtIn ? key(a).localeCompare(key(b)) : (a.builtIn ? 1 : -1)));
}

export function kindLabel(kind) {
  return KINDS[kind] || 'Word';
}

export function kindList() {
  return Object.entries(KINDS).map(([id, label]) => ({ id, label }));
}

export function isHidden(entry) {
  return !!entry && hiddenIds.has(entry.id);
}

/** Display name for an entry (patterns show the matched words instead). */
export function entryTitle(entry, surface) {
  if (surface) return surface;
  if (entry.term) return entry.term;
  return entry.meaning;
}

/**
 * Look-up words and phrases in a verse, longest first, never overlapping.
 * opts.all: include quiet entries and hidden ones (for "explain everything").
 * Returns [{ start, end, text, entry }]
 */
export function findLookupTerms(text, opts) {
  opts = opts || {};
  const s = String(text || '');
  if (!s) return [];
  const { rules } = compile();
  // Collect every candidate, then keep the longest (a phrase beats a word inside it)
  const cands = [];
  for (let ri = 0; ri < rules.length; ri++) {
    const r = rules[ri];
    const e = r.entry;
    if (!opts.all && (e.quiet || hiddenIds.has(e.id))) continue;
    r.re.lastIndex = 0;
    let m;
    while ((m = r.re.exec(s)) !== null) {
      if (!m[0]) { r.re.lastIndex++; continue; }
      cands.push({ start: m.index, end: m.index + m[0].length, text: m[0], entry: e, order: ri });
    }
  }
  // Longest first; on a tie your own words, then the order of the list
  cands.sort((a, b) => (b.end - b.start) - (a.end - a.start) || a.order - b.order || a.start - b.start);
  const used = new Array(s.length).fill(false);
  const out = [];
  for (const c of cands) {
    let free = true;
    for (let i = c.start; i < c.end; i++) if (used[i]) { free = false; break; }
    if (!free) continue;
    for (let i = c.start; i < c.end; i++) used[i] = true;
    out.push({ start: c.start, end: c.end, text: c.text, entry: c.entry });
  }
  out.sort((a, b) => a.start - b.start);
  return out;
}

/** The entry for a tapped word: the phrase it sits in first, then the word itself. */
export function lookupAt(verseText, startOffset, word) {
  const text = String(verseText || '');
  if (text && Number.isFinite(startOffset) && startOffset >= 0) {
    const hits = findLookupTerms(text, { all: true });
    const hit = hits.find((h) => startOffset >= h.start && startOffset < h.end);
    if (hit) return hit;
  }
  const w = String(word || '').replace(/^[^A-Za-z]+|[^A-Za-z']+$/g, '');
  if (!w) return null;
  const hits = findLookupTerms(w, { all: true });
  const exact = hits.find((h) => h.start === 0 && h.end === w.length);
  return exact || null;
}

/** Search the word list: term, forms, meaning and note. */
export function searchEntries(query) {
  const q = String(query || '').trim().toLowerCase();
  const list = allEntries();
  if (!q) return list;
  const starts = [];
  const contains = [];
  for (const e of list) {
    const forms = plainForms(e).map((f) => f.toLowerCase());
    if (forms.some((f) => f === q || f.startsWith(q))) starts.push(e);
    else if (forms.some((f) => f.includes(q)) || e.meaning.toLowerCase().includes(q) || e.note.toLowerCase().includes(q)) contains.push(e);
  }
  return starts.concat(contains);
}

/** A search the Bible Search can run for this entry (first plain form). */
export function searchQueryFor(entry, surface) {
  if (surface) return /\s/.test(surface) ? '"' + surface + '"' : surface;
  const form = plainForms(entry)[0] || entry.term;
  if (!form) return '';
  return /\s/.test(form) ? '"' + form + '"' : form;
}

/** Spellings to show and search for (a pattern shows its label). */
export function plainForms(entry) {
  return (entry.forms || []).map((f) => { const pm = f.match(PATTERN); return pm ? pm[1] : f; });
}

export function builtInCount() {
  return BUILT_IN.length;
}
