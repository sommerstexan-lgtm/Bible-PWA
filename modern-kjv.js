/* modern-kjv.js – modern words and the words the KJV uses for them (v7.53.0).
   Search shows these as tap-to-search suggestions, so a verse remembered in modern
   wording can still be found. Every KJV wording here was checked against the KJV text
   in this app (each finds at least one verse). Keys are lower case. */

// American spelling -> the KJV's spelling.
const SPELLING = {
  honor: ['honour'], honored: ['honoured'], honorable: ['honourable'], honors: ['honours'],
  neighbor: ['neighbour'], neighbors: ['neighbours'],
  savior: ['Saviour'], favor: ['favour'], favored: ['favoured'], labor: ['labour'], labors: ['labours'],
  labored: ['laboured'], color: ['colour'], colors: ['colours'], odor: ['odour'], armor: ['armour'],
  vapor: ['vapour'], rumor: ['rumour'], endeavor: ['endeavour'], valor: ['valour'], behavior: ['behaviour'],
  splendor: ['glory', 'majesty'], defense: ['defence'], offense: ['offence'], offenses: ['offences'],
  jewelry: ['jewels'], gray: ['grey', 'gray']
};

// Modern word or phrase -> KJV wordings. "also": the modern word is in the KJV too.
const MEANING = {
  worry: ['take no thought', 'careful for nothing', 'all your care', 'cast thy burden'],
  worried: ['take no thought', 'careful and troubled', 'troubled'],
  worrying: ['take no thought', 'careful for nothing'],
  anxious: ['take no thought', 'careful for nothing', 'all your care'],
  anxiety: ['take no thought', 'careful for nothing', 'all your care', 'heaviness'],
  stress: ['trouble', 'heavy laden', 'distress'],
  stressed: ['troubled', 'heavy laden', 'distressed'],
  depressed: ['cast down', 'heaviness', 'broken spirit'],
  depression: ['cast down', 'heaviness', 'broken spirit'],
  discouraged: ['cast down', 'faint', 'discouraged'],
  lonely: ['desolate', 'alone', 'forsaken'],
  'holy spirit': ['Holy Ghost', 'Spirit of God', 'Comforter'],
  'self control': ['temperance', 'ruleth his spirit'],
  'self-control': ['temperance', 'ruleth his spirit'],
  kindness: ['lovingkindness', 'kindness'],
  love: ['charity', 'lovingkindness'],
  mercy: ['lovingkindness', 'tender mercies', 'compassion'],
  perseverance: ['endure', 'patience', 'continue', 'perseverance'],
  endurance: ['endure', 'patience', 'longsuffering'],
  patience: ['longsuffering', 'patience'],
  humility: ['lowliness', 'meekness', 'humility'],
  arrogant: ['proud', 'haughty', 'high look'],
  arrogance: ['pride', 'haughty', 'high look'],
  gossip: ['talebearer', 'whisperer', 'tattlers', 'busybodies'],
  slander: ['backbiters', 'slanderers', 'evil report'],
  greed: ['covetousness', 'covetous', 'greedy of gain'],
  money: ['filthy lucre', 'mammon', 'silver', 'money'],
  homeless: ['no certain dwellingplace', 'not where to lay his head'],
  immigrant: ['stranger', 'sojourner'],
  immigrants: ['strangers', 'sojourners'],
  foreigner: ['stranger', 'alien'],
  orphan: ['fatherless'],
  orphans: ['fatherless'],
  divorce: ['putting away', 'divorcement', 'put away'],
  sex: ['knew', 'lie with', 'fornication'],
  'sexual immorality': ['fornication', 'whoredom', 'uncleanness', 'lasciviousness'],
  immorality: ['fornication', 'whoredom', 'uncleanness', 'lasciviousness'],
  homosexual: ['abusers of themselves with mankind', 'against nature', 'vile affections', 'effeminate'],
  alcohol: ['strong drink', 'wine', 'drunkenness'],
  addiction: ['brought under the power', 'servant of sin'],
  demon: ['devil', 'unclean spirit', 'familiar spirit'],
  demons: ['devils', 'unclean spirits'],
  psychic: ['familiar spirit', 'soothsayer', 'wizard', 'divination'],
  'fortune teller': ['soothsayer', 'divination', 'observer of times'],
  astrology: ['astrologers', 'stargazers', 'monthly prognosticators'],
  sheol: ['the grave', 'hell', 'the pit'],
  hades: ['hell', 'the grave'],
  temper: ['wrath', 'slow to anger', 'hasty of spirit'],
  revenge: ['vengeance', 'avenge', 'recompense'],
  messiah: ['Messias', 'Christ', 'anointed'],
  trinity: ['these three are one', 'three that bear record', 'Father, and of the Son'],
  rapture: ['caught up', 'twinkling of an eye'],
  millennium: ['thousand years'],
  generous: ['liberal', 'bountiful', 'cheerful giver'],
  generosity: ['liberality', 'bountifully', 'cheerful giver'],
  stingy: ['churl', 'evil eye', 'withholdeth'],
  lazy: ['slothful', 'sluggard', 'idle'],
  laziness: ['slothfulness', 'idleness', 'sluggard'],
  'hard work': ['diligent', 'labour', 'hand of the diligent'],
  teenager: ['youth', 'young man'],
  teenagers: ['youth', 'young men'],
  kids: ['children', 'little ones'],   // in the KJV "kids" are young goats
  doctor: ['physician'],
  doctors: ['physicians'],
  thankful: ['give thanks', 'thanksgiving', 'thankful'],
  gratitude: ['give thanks', 'thanksgiving'],
  leader: ['ruler', 'captain', 'governor', 'shepherd'],
  leaders: ['rulers', 'captains', 'governors', 'shepherds'],
  authorities: ['higher powers', 'rulers', 'magistrates'],
  taxes: ['tribute', 'custom'],
  tax: ['tribute', 'custom'],
  discipline: ['chasten', 'chastening', 'correction', 'rod'],
  'end times': ['last days', 'latter days', 'end of the world'],
  'second coming': ['coming of the Lord', 'come again', 'his coming'],
  afterlife: ['world to come', 'resurrection', 'eternal life'],
  forgiveness: ['remission', 'forgiveness'],
  bully: ['oppressor', 'oppress', 'violent man'],
  abuse: ['oppress', 'violence', 'oppression'],
  success: ['prosper', 'good success', 'prosperous'],
  successful: ['prosperous', 'prosper'],
  luck: ['chance', 'lot'],
  fate: ['appointed', 'predestinate', 'time and chance'],
  strands: ['threefold cord'],
  'three strands': ['threefold cord'],
  'three strand cord': ['threefold cord'],
  dinosaur: ['behemoth', 'leviathan'],
  dinosaurs: ['behemoth', 'leviathan'],
  hug: ['embrace', 'fell on his neck'],
  kiss: ['kissed', 'holy kiss', 'kiss'],
  goodbye: ['farewell', 'took his leave'],
  boss: ['master', 'masters'],
  employee: ['servant', 'hireling', 'hired servant'],
  employees: ['servants', 'hired servants'],
  salary: ['wages', 'hire'],
  pay: ['wages', 'hire', 'pay'],
  job: ['labour', 'work', 'occupation'],
  retirement: ['old age', 'gray hairs', 'hoary head'],
  aging: ['old age', 'gray hairs', 'hoary head'],
  elderly: ['aged', 'old age', 'ancient'],
  pregnant: ['with child', 'conceived'],
  pregnancy: ['with child', 'conceived', 'womb'],
  baby: ['babe', 'infant', 'child'],
  babies: ['babes', 'infants', 'little ones'],
  infertile: ['barren'],
  'unborn child': ['womb', 'in the womb'],
  friendship: ['friend', 'friends'],
  betrayal: ['betray', 'betrayed', 'familiar friend'],
  jealous: ['envy', 'jealous', 'emulations'],
  jealousy: ['envy', 'envying', 'jealousy'],
  regret: ['repent', 'sorrow', 'godly sorrow'],
  grief: ['sorrow', 'mourning', 'grief'],
  grieving: ['mourn', 'mourning', 'sorrow'],
  encourage: ['exhort', 'comfort', 'strengthen'],
  encouragement: ['exhortation', 'consolation', 'comfort'],
  motivation: ['zeal', 'stir up', 'fervent'],
  passion: ['zeal', 'fervent', 'earnest'],
  passionate: ['zealous', 'fervent', 'earnest'],
  ambition: ['vainglory', 'strife', 'seekest thou great things'],
  priorities: ['seek ye first', 'treasure', 'one thing'],
  goals: ['press toward the mark', 'purpose'],
  plans: ['devices', 'purposes', 'counsel'],
  future: ['tomorrow', 'to morrow', 'latter end', 'hereafter'],
  tomorrow: ['to morrow', 'morrow'],
  today: ['to day', 'this day'],
  'free will': ['willingly', 'freewill offering', 'whosoever will'],
  guidance: ['direct thy paths', 'lead me', 'guide'],
  healthy: ['health', 'whole', 'prosper and be in health'],
  sickness: ['infirmity', 'disease', 'sickness'],
  disabled: ['lame', 'maimed', 'blind', 'infirmity'],
  handicapped: ['lame', 'maimed', 'halt'],
  insomnia: ['sleep', 'slumber', 'watches'],
  vacation: ['rest', 'come ye yourselves apart'],
  social: ['company', 'fellowship', 'communion'],
  community: ['fellowship', 'congregation', 'assembly'],
  pastor: ['pastors', 'shepherd', 'elder', 'bishop'],
  volunteer: ['willingly offered', 'freely', 'willing mind'],
  charity: ['alms', 'charity'],
  donation: ['offering', 'alms', 'gift'],
  donate: ['give', 'offer', 'alms'],
  police: ['officers', 'watchmen'],
  terrorism: ['violence', 'terror', 'bloodthirsty'],
  racism: ['respect of persons', 'one blood', 'neither Jew nor Greek'],
  equality: ['respect of persons', 'neither Jew nor Greek', 'one in Christ'],
  prejudice: ['respect of persons', 'partiality'],
  environment: ['earth', 'creation', 'dress it and to keep it'],
  animals: ['beasts', 'cattle', 'creature'],
};

// Modern words that are also in the KJV (checked against the text): shown as "the KJV also says".
const ALSO = new Set(["discouraged", "holy spirit", "kindness", "love", "mercy", "perseverance", "patience", "humility", "slander", "money", "foreigner", "orphans", "divorce", "temper", "revenge", "messiah", "kids", "doctor", "doctors", "thankful", "leader", "leaders", "authorities", "taxes", "discipline", "forgiveness", "abuse", "success", "kiss", "pay", "job", "friendship", "jealous", "jealousy", "grief", "grieving", "encourage", "passion", "tomorrow", "today", "sickness", "pastor", "charity", "equality"]);

// Where the KJV uses the modern word in another sense.
const NOTES = {
  kids: 'In the KJV, “kids” are young goats.',
  job: 'In the KJV, Job is a man and a book; work is “labour”.',
  temper: 'In the KJV, “temper” means to mix (Exodus 29:2).',
  pay: 'The KJV also uses “pay” for paying vows and debts.',
  passion: 'In the KJV, “passion” means Christ’s suffering (Acts 1:3).',
  charity: 'In the KJV, “charity” means love (1 Corinthians 13).',
  doctor: 'In the KJV, a “doctor” is a teacher of the law (Luke 5:17).',
  doctors: 'In the KJV, “doctors” are teachers of the law (Luke 2:46).'
};

function norm(s) { return String(s || '').toLowerCase().replace(/[“”"]/g, '').replace(/\s+/g, ' ').trim(); }

/** KJV wordings for what was typed: the whole search first, then each word in it.
 *  Returns [{ word, kjv: [...], spelling, also, note }] (at most 4 groups). */
export function kjvSuggestions(q) {
  const whole = norm(q).replace(/[,;:.!?]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!whole) return [];
  const out = [];
  const seen = new Set();
  const add = (word) => {
    if (seen.has(word)) return;
    if (SPELLING[word]) { seen.add(word); out.push({ word, kjv: SPELLING[word], spelling: true }); }
    else if (MEANING[word] && MEANING[word].length) {
      seen.add(word);
      out.push({ word, kjv: MEANING[word].filter((k) => k.toLowerCase() !== word), spelling: false, also: ALSO.has(word), note: NOTES[word] || '' });
    }
  };
  add(whole);
  const words = whole.split(' ').filter((w) => w !== 'or');
  // Two-word phrases ("holy spirit", "end times"), then single words.
  const covered = new Set();
  for (let i = 0; i + 1 < words.length; i++) {
    const n = out.length;
    add(words[i] + ' ' + words[i + 1]);
    if (out.length > n) { covered.add(words[i]); covered.add(words[i + 1]); }
  }
  if (out.length && out[0].word === whole) whole.split(' ').forEach((w) => covered.add(w));
  words.filter((w) => !covered.has(w)).forEach(add);
  return out.slice(0, 4);
}

export const MODERN_KJV_COUNT = Object.keys(SPELLING).length + Object.keys(MEANING).length;
export const _ALL = { SPELLING, MEANING };
