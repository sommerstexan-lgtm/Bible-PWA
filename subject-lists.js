/* subject-lists.js – Study subjects for six colours. v7.0.47
   Figures of speech & parables (Yellow/Green), Tribulation (Tan), Prophecy (Light Blue),
   Rapture (Aqua Green), Antichrist (Pink), Satan (Grey).

   These subjects are not like "Words requiring look up": the same word can be the
   subject in one verse and something else in the next (beast, serpent, caught up,
   tribulation). So an entry can be limited to the passages where it means the subject.
   End-times notes follow the pre-tribulation reading: the Church is caught up before
   the seven-year Tribulation (Daniel's seventieth week); Christ returns to the earth
   with his saints at its end, then reigns a thousand years.

   Offline. Plain notes written for this app.

   TERMS line:     colour ;; forms ;; meaning ;; field=value ;; ... ;; quiet
     forms  – spellings separated by |  (re[label]:pattern for a pattern)
     where= – only paint inside these passages (e.g. "gen 3; rev 12-20; mat 24:15-31")
     else=  – what the word usually means outside those passages (shown when tapped)
     note=  – an extra line shown when tapped and in the list
     quiet  – explained when tapped, never painted by the verse-number tap

   PASSAGES line:  colour ;; refs ;; title ;; field=value ...
     note=      – a short line about the passage
     fulfilled= – where a prophecy is fulfilled (or "future")
     kind=      – parable | figure | prophecy | key (default key)
*/

export const SUBJECT_COLORS = ['yg', 'tan', 'lblue', 'aqua', 'pink', 'grey'];

const COLOR_NAMES = {
  yg: 'Figures of speech & parables',
  tan: 'Tribulation',
  lblue: 'Prophecy',
  aqua: 'Rapture',
  pink: 'Antichrist',
  grey: 'Satan'
};

export function subjectName(color) {
  return COLOR_NAMES[color] || color;
}

// ---------- Books: ids, names and the spellings people type ----------
const BOOKS = [
  ['gen', 'Genesis', 'gn ge'], ['exo', 'Exodus', 'ex exod'], ['lev', 'Leviticus', 'lv'], ['num', 'Numbers', 'nm nu'],
  ['deu', 'Deuteronomy', 'dt deut'], ['jos', 'Joshua', 'josh'], ['jdg', 'Judges', 'judg jg'], ['rut', 'Ruth', 'ru'],
  ['1sa', '1 Samuel', '1sam'], ['2sa', '2 Samuel', '2sam'], ['1ki', '1 Kings', '1kgs 1kin'], ['2ki', '2 Kings', '2kgs 2kin'],
  ['1ch', '1 Chronicles', '1chr 1chron'], ['2ch', '2 Chronicles', '2chr 2chron'], ['ezr', 'Ezra', ''], ['neh', 'Nehemiah', ''],
  ['est', 'Esther', 'esth'], ['job', 'Job', ''], ['psa', 'Psalms', 'ps psalm pss'], ['pro', 'Proverbs', 'prov pr'],
  ['ecc', 'Ecclesiastes', 'eccl eccles'], ['sng', 'Song of Solomon', 'song songofsongs sos'], ['isa', 'Isaiah', 'is'],
  ['jer', 'Jeremiah', ''], ['lam', 'Lamentations', ''], ['eze', 'Ezekiel', 'ezek ezk'], ['dan', 'Daniel', 'dn'],
  ['hos', 'Hosea', ''], ['joe', 'Joel', 'jl joel'], ['amo', 'Amos', 'am'], ['oba', 'Obadiah', 'obad ob'], ['jon', 'Jonah', 'jnh'],
  ['mic', 'Micah', ''], ['nah', 'Nahum', ''], ['hab', 'Habakkuk', ''], ['zep', 'Zephaniah', 'zeph'], ['hag', 'Haggai', ''],
  ['zec', 'Zechariah', 'zech'], ['mal', 'Malachi', ''],
  ['mat', 'Matthew', 'mt matt'], ['mrk', 'Mark', 'mk mar'], ['luk', 'Luke', 'lk'], ['jhn', 'John', 'jn joh'], ['act', 'Acts', 'ac'],
  ['rom', 'Romans', 'rm'], ['1co', '1 Corinthians', '1cor'], ['2co', '2 Corinthians', '2cor'], ['gal', 'Galatians', ''],
  ['eph', 'Ephesians', ''], ['php', 'Philippians', 'phil'], ['col', 'Colossians', ''], ['1th', '1 Thessalonians', '1thess 1thes'],
  ['2th', '2 Thessalonians', '2thess 2thes'], ['1ti', '1 Timothy', '1tim'], ['2ti', '2 Timothy', '2tim'], ['tit', 'Titus', ''],
  ['phm', 'Philemon', 'philem'], ['heb', 'Hebrews', ''], ['jas', 'James', 'jam jm'], ['1pe', '1 Peter', '1pet'], ['2pe', '2 Peter', '2pet'],
  ['1jn', '1 John', '1joh 1jo'], ['2jn', '2 John', '2joh 2jo'], ['3jn', '3 John', '3joh 3jo'], ['jud', 'Jude', 'jude'],
  ['rev', 'Revelation', 'rv re revelations apocalypse']
];
const BOOK_NAME = Object.fromEntries(BOOKS.map((b) => [b[0], b[1]]));
const BOOK_ID = {};
for (const [id, name, extra] of BOOKS) {
  const add = (s) => { const k = String(s).toLowerCase().replace(/[\s.]+/g, ''); if (k) BOOK_ID[k] = id; };
  add(id); add(name); extra.split(/\s+/).forEach(add);
  // "First John", "I John"
  const m = name.match(/^([123]) (.+)$/);
  if (m) {
    const words = { 1: ['first', 'i'], 2: ['second', 'ii'], 3: ['third', 'iii'] }[m[1]];
    words.forEach((w) => add(w + m[2]));
  }
}
BOOK_ID['songofsolomon'] = 'sng';

export function bookName(id) {
  return BOOK_NAME[id] || id;
}

/**
 * Read references: "rev 12-20; Matthew 24:15-31, 1 Thess 4:13-18; Dan 9:24-27; Rev 6:1-8:1".
 * A reference without a book uses the last book named ("Mat 13:3-23, 36-43").
 * Returns [{ book, c1, v1, c2, v2 }]  (v2 999 = to the end of the chapter).
 */
export function parseRefs(str) {
  const out = [];
  let book = null;
  let lastCh = null;
  const parts = String(str || '').split(/[;,]/).map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    let rest = part;
    const whole = BOOK_ID[part.toLowerCase().replace(/[\s.]+/g, '')];
    if (whole && !/\d\s*:/.test(part) && !/\s\d+$/.test(part)) {
      book = whole; lastCh = null;
      out.push({ book, c1: 1, v1: 1, c2: 999, v2: 999 });
      continue;
    }
    const bm = part.match(/^((?:[123]|i{1,3})?\s*[A-Za-z][A-Za-z .]*?)\s*(?=\d)/i);
    if (bm) {
      const key = bm[1].toLowerCase().replace(/[\s.]+/g, '');
      if (BOOK_ID[key]) { book = BOOK_ID[key]; lastCh = null; rest = part.slice(bm[0].length); }
      else continue;
    } else if (!book) continue;
    rest = rest.replace(/\s+/g, '').replace(/[–—]/g, '-');
    let m;
    if ((m = rest.match(/^(\d+):(\d+)[ab]?-(\d+):(\d+)[ab]?$/))) out.push({ book, c1: +m[1], v1: +m[2], c2: +m[3], v2: +m[4] }), lastCh = +m[3];
    else if ((m = rest.match(/^(\d+):(\d+)[ab]?-(\d+)[ab]?$/))) out.push({ book, c1: +m[1], v1: +m[2], c2: +m[1], v2: +m[3] }), lastCh = +m[1];
    else if ((m = rest.match(/^(\d+):(\d+)[ab]?$/))) out.push({ book, c1: +m[1], v1: +m[2], c2: +m[1], v2: +m[2] }), lastCh = +m[1];
    else if ((m = rest.match(/^(\d+)-(\d+)$/))) {
      // "36-43" after "13:3-23" means verses in the same chapter; otherwise chapters
      if (lastCh != null && !bm) out.push({ book, c1: lastCh, v1: +m[1], c2: lastCh, v2: +m[2] });
      else out.push({ book, c1: +m[1], v1: 1, c2: +m[2], v2: 999 }), lastCh = null;
    } else if ((m = rest.match(/^(\d+)$/))) {
      if (lastCh != null && !bm) out.push({ book, c1: lastCh, v1: +m[1], c2: lastCh, v2: +m[1] });
      else out.push({ book, c1: +m[1], v1: 1, c2: +m[1], v2: 999 });
    }
  }
  return out;
}

export function refInRanges(ranges, ref) {
  if (!ref || !ref.bookId) return false;
  const c = +ref.chapter, v = +ref.verse || 1;
  for (const r of ranges) {
    if (r.book !== ref.bookId) continue;
    const afterStart = c > r.c1 || (c === r.c1 && v >= r.v1);
    const beforeEnd = c < r.c2 || (c === r.c2 && v <= r.v2);
    if (afterStart && beforeEnd) return true;
  }
  return false;
}

export function formatRange(r) {
  const name = bookName(r.book);
  if (r.v1 === 1 && r.v2 === 999) return name + ' ' + (r.c1 === r.c2 ? r.c1 : r.c1 + '–' + r.c2);
  if (r.c1 === r.c2) return name + ' ' + r.c1 + ':' + (r.v1 === r.v2 ? r.v1 : r.v1 + '–' + (r.v2 === 999 ? 'end' : r.v2));
  return name + ' ' + r.c1 + ':' + r.v1 + '–' + r.c2 + ':' + (r.v2 === 999 ? 'end' : r.v2);
}

/** "Matthew 13:3–23; 13:36–43" style list (book repeated only when it changes). */
export function formatRanges(ranges) {
  let last = null;
  return (ranges || []).map((r) => {
    const s = formatRange(r);
    const out = r.book === last ? s.slice(bookName(r.book).length + 1) : s;
    last = r.book;
    return out;
  }).join('; ');
}

/** First verse of a range as an app verse key (book.chapter.verse). */
export function rangeStartKey(r) {
  return r.book + '.' + r.c1 + '.' + (r.v1 || 1);
}

// =====================================================================
// TERMS
// =====================================================================
const PROPHETS = 'isa; jer; lam; eze; dan; hos; joe; amo; oba; jon; mic; nah; hab; zep; hag; zec; mal';

const TERMS = `
# ---------- Satan (Grey) ----------
grey ;; satan ;; Satan: "the adversary", the chief fallen angel, enemy of God and of his people
grey ;; devil ;; the devil: Satan, "the slanderer" ;; note=In John 6:70 Jesus calls Judas "a devil" (one doing the devil's work).
grey ;; devils ;; demons: evil spirits that serve Satan (not Satan himself) ;; quiet
grey ;; lucifer ;; Lucifer: "light-bearer, morning star", the name given to Satan in his fall ;; note=Isaiah 14:12–15 speaks to the king of Babylon, and behind him to Satan's pride and fall: "I will be like the most High."
grey ;; son of the morning ;; Lucifer, the morning star (Satan before his fall) ;; where=isa 14:12
grey ;; beelzebub ;; Beelzebub: "lord of flies", the prince of the devils, a name for Satan (Matthew 12:24–26)
grey ;; prince of the devils ;; Satan, ruler of the demons
grey ;; the wicked one ;; Satan, the evil one
grey ;; the tempter ;; Satan, who tempts to sin (Matthew 4:3; 1 Thessalonians 3:5)
grey ;; the god of this world ;; Satan, who blinds the minds of unbelievers (2 Corinthians 4:4)
grey ;; prince of this world ;; Satan, ruler of the world system that rejects God (John 12:31; 14:30; 16:11)
grey ;; prince of the power of the air ;; Satan, ruler of the evil spirits (Ephesians 2:2)
grey ;; accuser of our brethren ;; Satan, who accuses believers before God (Revelation 12:10)
grey ;; that old serpent|old serpent ;; Satan, the serpent of Eden (Revelation 12:9; 20:2)
grey ;; serpent ;; the serpent: Satan speaking through the snake in Eden ;; where=gen 3; 2co 11:3; rev 12; rev 20:1-3 ;; else=a snake (in Numbers 21 the brass serpent, a picture of Christ lifted up: John 3:14)
grey ;; dragon ;; the dragon: Satan (Revelation 12:9) ;; where=rev 12-13; rev 16:13; rev 20:1-3 ;; else=a sea or desert creature, or a picture of a cruel king
grey ;; anointed cherub ;; the covering cherub: Satan before his fall ;; where=eze 28 ;; note=Ezekiel 28:12–19 is spoken to the king of Tyrus, and behind him to Satan: "thou wast perfect in thy ways… till iniquity was found in thee."
grey ;; belial ;; Belial: "worthlessness", here a name for Satan ;; where=2co 6:15 ;; else=worthless, wicked (in "children of Belial", see the KJV word list)
grey ;; roaring lion ;; Satan, who seeks whom he may devour ;; where=1pe 5:8
grey ;; the enemy ;; the devil, who sows the tares ;; where=mat 13:25-39 ;; else=an enemy

# ---------- Antichrist (Pink) ----------
pink ;; antichrist ;; the Antichrist: the coming world ruler who opposes Christ and claims to be God ;; note=John also says "even now are there many antichrists" (1 John 2:18): the spirit of antichrist is already at work.
pink ;; antichrists ;; many antichrists: false teachers who deny Christ, forerunners of the one to come ;; quiet
pink ;; man of sin ;; the Antichrist (2 Thessalonians 2:3)
pink ;; son of perdition ;; the Antichrist, "the son of destruction" ;; where=2th 2 ;; else=in John 17:12 Judas, "the son of perdition"
pink ;; that wicked ;; the Antichrist, "the lawless one", revealed after the restrainer is taken away ;; where=2th 2
pink ;; mystery of iniquity ;; the hidden work of lawlessness that prepares for the Antichrist ;; where=2th 2
pink ;; little horn ;; the Antichrist, a king who rises from the fourth (Roman) kingdom ;; where=dan 7 ;; else=in Daniel 8:9 a little horn from Greece (Antiochus Epiphanes), a forerunner of the Antichrist
pink ;; king of fierce countenance ;; a coming king, a picture of the Antichrist (Daniel 8:23–25)
pink ;; the prince that shall come ;; the Antichrist, from the people who destroyed Jerusalem (Rome) ;; note=Daniel 9:26–27: he will confirm a covenant with Israel for one week (seven years), then break it in the middle.
pink ;; confirm the covenant ;; the Antichrist's seven-year treaty with Israel, which begins the Tribulation ;; where=dan 9:27
pink ;; according to his will ;; the willful king: the Antichrist, who exalts himself above every god ;; where=dan 11:36
pink ;; idol shepherd ;; the worthless shepherd: a picture of the Antichrist (Zechariah 11:16–17)
pink ;; come in his own name ;; the false Messiah Israel will receive (the Antichrist) ;; where=jhn 5:43
pink ;; beast ;; the beast: the Antichrist and his kingdom ;; where=dan 7:7-26; rev 11:7; rev 13-20 ;; else=an animal ;; note=In Revelation 13:11–17 "another beast" is the False Prophet, who makes the world worship the first beast.
pink ;; false prophet ;; the False Prophet: the Antichrist's religious partner (Revelation 13:11–17) ;; where=rev 16:13; rev 19:20; rev 20:10 ;; else=anyone who claims to speak for God falsely
pink ;; re[six hundred threescore and six]:\\bsix\\s+hundred\\s+threescore\\s+and\\s+six\\b ;; 666, the number of the beast's name ;; where=rev 13:18
pink ;; abomination of desolation|abomination that maketh desolate ;; the Antichrist's idol in the rebuilt temple, at the middle of the Tribulation ;; where=dan 12:11; mat 24:15; mrk 13:14 ;; else=in Daniel 11:31 Antiochus Epiphanes' idol in the temple (168 BC), a forerunner

# ---------- Tribulation (Tan) ----------
tan ;; great tribulation ;; the Great Tribulation: the last three and a half years of the seven, "such as was not since the beginning of the world" ;; where=mat 24; rev 7:14
tan ;; tribulation ;; the Tribulation: the seven years of God's judgment on the earth after the Church is caught up ;; where=mat 24:9-29; mrk 13:24 ;; else=trouble, affliction: the ordinary trials every believer meets (John 16:33)
tan ;; re[time of Jacob's trouble]:\\btime\\s+of\\s+jacob['’]s\\s+trouble\\b ;; the Tribulation, a time of trouble for Israel, "but he shall be saved out of it" (Jeremiah 30:7)
tan ;; time of trouble ;; the Tribulation: "such as never was since there was a nation" ;; where=dan 12:1
tan ;; the day of the lord ;; the Day of the LORD: God's judgment on the earth; it begins with the Tribulation and runs through Christ's return and kingdom ;; note=It comes "as a thief in the night" on an unbelieving world (1 Thessalonians 5:2).
tan ;; great day of his wrath|wrath of the lamb ;; the Tribulation's judgments, God's wrath poured out on the earth (Revelation 6:16–17)
tan ;; great and terrible day|great and the terrible day|great and dreadful day ;; the Day of the LORD
tan ;; the beginning of sorrows ;; birth pains: the first troubles of the Tribulation (Matthew 24:8)
tan ;; seventy weeks ;; seventy "sevens" (490 years) for Israel; the last week (seven years) is the Tribulation ;; where=dan 9
tan ;; one week ;; Daniel's seventieth week: the seven-year Tribulation ;; where=dan 9:27
tan ;; re[a time, times and half a time]:\\ba\\s+time,?\\s+(?:and\\s+)?times,?\\s+and\\s+(?:an\\s+half|half\\s+a\\s+time|the\\s+dividing\\s+of\\s+time) ;; three and a half years: the second half of the Tribulation
tan ;; forty and two months ;; 42 months, three and a half years of the Tribulation
tan ;; re[1,260 days]:\\ba?\\s*thousand\\s+two\\s+hundred\\s+and\\s+threescore\\s+days\\b ;; 1,260 days, three and a half years of the Tribulation
tan ;; re[1,290 days]:\\bthousand\\s+two\\s+hundred\\s+and\\s+ninety\\s+days\\b ;; 1,290 days: from the abomination to the end, plus 30 days
tan ;; re[1,335 days]:\\bthousand\\s+three\\s+hundred\\s+and\\s+five\\s+and\\s+thirty\\s+days\\b ;; 1,335 days: a blessing for those who reach the kingdom
tan ;; seal|seals ;; the seven seals: the first judgments of the Tribulation ;; where=rev 5:1-9; rev 6; rev 8:1
tan ;; trumpet|trumpets ;; the seven trumpets: the second series of Tribulation judgments ;; where=rev 8:2-13; rev 9:1-14; rev 11:15
tan ;; vial|vials ;; the seven bowls: the last and worst Tribulation judgments ;; where=rev 15:7-16:21; rev 17:1; rev 21:9
tan ;; armageddon ;; Armageddon: the gathering of the nations for the battle at Christ's return (Revelation 16:16)
tan ;; two witnesses ;; two prophets who preach in Jerusalem for 1,260 days of the Tribulation ;; where=rev 11
tan ;; re[144,000]:\\b(?:an\\s+)?hundred\\s+(?:and\\s+)?forty\\s+and\\s+four\\s+thousand\\b ;; 144,000 Jewish servants of God, 12,000 from each tribe, sealed during the Tribulation
tan ;; great earthquake ;; an earthquake of the Tribulation judgments ;; where=rev 6:12; rev 8:5; rev 11:13-19; rev 16:18
tan ;; mystery, babylon|babylon the great|great whore ;; Babylon the Great: the world's false religion and trade, judged in the Tribulation ;; where=rev 14:8; rev 16:19; rev 17-19
tan ;; great multitude ;; Tribulation saints from every nation, saved and martyred in those years ;; where=rev 7:9-17

# ---------- Rapture (Aqua) ----------
aqua ;; caught up ;; the Rapture: living believers caught up to meet the Lord ;; where=1th 4 ;; else=taken up (in 2 Corinthians 12 Paul's vision of heaven)
aqua ;; meet the lord in the air ;; the Rapture: Christ comes for his Church in the air, not yet to the earth
aqua ;; the lord himself shall descend from heaven ;; the Rapture: the Lord comes for his own
aqua ;; dead in christ shall rise first ;; the Rapture: believers who have died are raised first
aqua ;; which are alive and remain ;; believers living at the Rapture
aqua ;; we shall not all sleep ;; not every believer will die: some will be changed alive at the Rapture
aqua ;; in a moment, in the twinkling of an eye|twinkling of an eye ;; the Rapture happens in an instant
aqua ;; the last trump ;; the trumpet that calls the Church home ;; note=Not the seventh trumpet of Revelation 11:15, which is a judgment on the earth.
aqua ;; must put on incorruption|must put on immortality ;; the resurrection body given at the Rapture
aqua ;; receive you unto myself ;; the Rapture: "I will come again, and receive you unto myself" (John 14:3)
aqua ;; many mansions ;; the Father's house, where Christ takes his Church (John 14:2)
aqua ;; that blessed hope ;; the Rapture: the believer's hope, Christ's appearing for his own (Titus 2:13)
aqua ;; delivered us from the wrath to come ;; the Church is rescued before the Tribulation's wrath (1 Thessalonians 1:10)
aqua ;; hath not appointed us to wrath ;; believers are not appointed to the Tribulation's wrath (1 Thessalonians 5:9)
aqua ;; keep thee from the hour of temptation ;; kept from the hour of trial that comes on the whole world: the Church is removed before the Tribulation (Revelation 3:10)
aqua ;; our gathering together unto him ;; the Rapture: the Church gathered to Christ (2 Thessalonians 2:1)
aqua ;; taken out of the way ;; the restrainer removed: the Holy Spirit's restraining work through the Church ends at the Rapture, then the Antichrist is revealed ;; where=2th 2:7
aqua ;; come up hither ;; "Come up hither": John called to heaven, a picture of the Church caught up; the Church is not named on earth again until Revelation 19 ;; where=rev 4:1
aqua ;; we shall be like him ;; at his appearing believers are made like Christ (1 John 3:2)
aqua ;; shall change our vile body|fashioned like unto his glorious body ;; the resurrection body (Philippians 3:21)
aqua ;; the day of christ|day of jesus christ ;; the day Christ comes for his Church and rewards it ;; where=php ;; note=Different from "the day of the Lord", the day of judgment on the earth.
aqua ;; one shall be taken, and the other left|the one shall be taken, and the other left ;; at Christ's return to the earth after the Tribulation, the unbelieving are taken away in judgment ;; quiet ;; note=Pre-tribulation reading: this is not the Rapture. As in Noah's day, those "taken" are taken in judgment (Matthew 24:39).

# ---------- Prophecy (Light Blue) ----------
lblue ;; prophecy|prophecies|prophesy|prophesied|prophesieth|prophesying|prophesyings ;; prophecy: speaking God's message, often foretelling what is to come
lblue ;; prophet|prophets|prophetess ;; a prophet: one who speaks for God ;; quiet ;; note=Named here as a person, not as a prophecy, so not painted Light Blue.
lblue ;; in that day ;; "in that day": the coming Day of the LORD and the kingdom that follows ;; where=${PROPHETS} ;; else=on that day
lblue ;; behold, the days come|the days come|the days are coming ;; "the days come": a coming time God has promised ;; where=${PROPHETS}; amo; luk 17:22; luk 21:6; luk 23:29; heb 8:8
lblue ;; the latter days|the last days|in the last days|latter times|the last time|the time of the end|the end of the world ;; the last days: the time before Christ's return
lblue ;; re[that it might be fulfilled]:\\bthat\\s+(?:it|the\\s+(?:scripture|saying|word)s?)\\s+might\\s+be\\s+fulfilled\\b ;; a prophecy fulfilled
lblue ;; then was fulfilled|spoken by the prophet|spoken of by the prophet|spoken by jeremy the prophet ;; a prophecy fulfilled
lblue ;; this day is this scripture fulfilled ;; Isaiah 61 fulfilled in Jesus (Luke 4:21)
lblue ;; messiah ;; the Messiah: "the Anointed One", the Christ (Daniel 9:25–26; John 1:41)
lblue ;; immanuel|emmanuel ;; "God with us": the virgin's son (Isaiah 7:14; Matthew 1:23)
lblue ;; a virgin shall conceive|virgin shall be with child ;; the virgin birth of Christ foretold (Isaiah 7:14)
lblue ;; her seed ;; the Seed of the woman: Christ, who will crush the serpent's head ;; where=gen 3:15
lblue ;; shiloh ;; Shiloh: "he whose right it is", the Messiah from Judah ;; where=gen 49:10 ;; else=a town where the tabernacle stood
lblue ;; the sceptre shall not depart ;; kingship from Judah until the Messiah (Genesis 49:10)
lblue ;; a star out of jacob ;; the Messiah foretold by Balaam (Numbers 24:17)
lblue ;; raise up unto thee a prophet ;; a Prophet like Moses: Christ (Deuteronomy 18:15; Acts 3:22)
lblue ;; branch ;; the Branch: the Messiah, from David's family ;; where=isa 4:2; isa 11:1; jer 23:5; jer 33:15; zec 3:8; zec 6:12 ;; else=a branch of a tree or vine
lblue ;; bethlehem ephratah ;; Bethlehem, where the ruler of Israel would be born (Micah 5:2)
lblue ;; they pierced my hands and my feet ;; the crucifixion foretold (Psalm 22:16)
lblue ;; they part my garments|they parted my garments|parted my garments ;; the soldiers cast lots for his clothes (Psalm 22:18; John 19:24)
lblue ;; whom they have pierced|him whom they pierced ;; Israel will look on the pierced Messiah (Zechariah 12:10)
lblue ;; riding upon an ass|sitting upon an ass ;; the King comes lowly (Zechariah 9:9; Matthew 21:5)
lblue ;; thirty pieces of silver ;; the price of the betrayal (Zechariah 11:12–13; Matthew 26:15)
lblue ;; wounded for our transgressions|bruised for our iniquities ;; Christ's suffering for our sins (Isaiah 53:5)
lblue ;; brought as a lamb to the slaughter ;; Christ silent before his accusers (Isaiah 53:7; Acts 8:32)
lblue ;; out of egypt have i called my son ;; Jesus brought back from Egypt (Hosea 11:1; Matthew 2:15)
lblue ;; voice of him that crieth in the wilderness|voice of one crying in the wilderness ;; John the Baptist, the forerunner (Isaiah 40:3; Matthew 3:3)
lblue ;; sit thou at my right hand ;; Christ seated at God's right hand (Psalm 110:1)
lblue ;; the stone which the builders refused|the stone which the builders rejected ;; Christ rejected, then made the chief cornerstone (Psalm 118:22)
lblue ;; holy one to see corruption ;; Christ's resurrection foretold (Psalm 16:10; Acts 2:27)
lblue ;; a new covenant ;; the New Covenant (Jeremiah 31:31; Hebrews 8:8)
lblue ;; cut out without hands ;; the stone kingdom: Christ's kingdom that destroys the world's kingdoms (Daniel 2:34, 45)
lblue ;; with the clouds of heaven ;; the Son of man coming in glory (Daniel 7:13; Matthew 26:64)
lblue ;; pour out my spirit ;; the Spirit poured out (Joel 2:28; Acts 2:17) ;; where=joe 2; act 2; eze 39:29 ;; else=God's Spirit given (here as Wisdom's invitation)
lblue ;; his feet shall stand ;; Christ returns to the Mount of Olives (Zechariah 14:4; Acts 1:11)

# ---------- Figures of speech & parables (Yellow/Green) ----------
yg ;; parable|parables ;; parable: a story or picture from everyday life that teaches a truth
yg ;; allegory ;; allegory: a story where each part stands for something else (Galatians 4:24)
yg ;; proverb|proverbs|dark saying|dark sayings|riddle ;; a saying or riddle with a hidden meaning ;; quiet
yg ;; is like unto|are like unto|like unto ;; simile: one thing compared to another ("like")
yg ;; likened unto|be likened|liken ;; simile: a comparison ;; note=Often opens a parable: "the kingdom of heaven is likened unto…"
yg ;; as it were ;; simile: "as though", a likeness and not the thing itself
yg ;; i am the bread of life ;; metaphor: Christ gives and sustains life as bread does
yg ;; i am the light of the world ;; metaphor: Christ shows the way and exposes sin
yg ;; i am the door ;; metaphor: Christ is the only way in to God's fold
yg ;; i am the good shepherd ;; metaphor: Christ cares for and dies for his sheep
yg ;; i am the true vine|i am the vine ;; metaphor: believers draw life from Christ like branches from a vine
yg ;; the salt of the earth ;; metaphor: believers preserve and flavour the world
yg ;; ye are the light of the world ;; metaphor: believers show God's light to others
yg ;; the lord is my shepherd ;; metaphor: God guides, feeds and protects
yg ;; my rock|the rock of my salvation ;; metaphor: God is firm and safe
yg ;; shadow of thy wings|under his wings|under her wings|cover thee with his feathers ;; metaphor (God pictured as a bird sheltering her young)
yg ;; apple of his eye|apple of thine eye|apple of the eye ;; idiom/metaphor: the pupil of the eye, the dearest thing to guard
yg ;; a lamp unto my feet ;; metaphor: God's word lights the next step
yg ;; lamb of god ;; metaphor: Christ the sacrifice for sin (John 1:29)
yg ;; generation of vipers ;; metaphor: a brood of snakes
yg ;; whited sepulchres ;; metaphor: clean outside, dead inside
yg ;; in sheep's clothing|in sheep’s clothing ;; metaphor: false prophets who look harmless
yg ;; strain at a gnat, and swallow a camel ;; hyperbole: careful over tiny things, blind to huge ones
yg ;; camel to go through the eye of a needle ;; hyperbole: impossible for man (only possible with God)
yg ;; beam that is in thine own eye|beam out of thine own eye|the beam ;; hyperbole: your own great fault ;; where=mat 7:3-5; luk 6:41-42 ;; else=a beam of wood
yg ;; pluck it out|cut it off ;; hyperbole: deal with sin in the most serious way ;; where=mat 5:29-30; mat 18:8-9; mrk 9:43-47
yg ;; clap their hands|clap your hands ;; personification: creation rejoices like people ;; where=psa 98:8; isa 55:12
yg ;; skipped like rams|skip like rams ;; simile/personification: the mountains leap like rams
yg ;; the heavens declare ;; personification: the sky speaks of God's glory
yg ;; the stones would immediately cry out ;; personification: creation would praise if people were silent
yg ;; voice of thy brother's blood|voice of thy brother’s blood ;; personification: Abel's blood cries for justice
yg ;; arm of the lord ;; anthropomorphism: God's power pictured as a strong arm
yg ;; eyes of the lord ;; anthropomorphism: God sees everything
yg ;; ears of the lord ;; anthropomorphism: God hears
yg ;; that fox ;; metaphor: Herod, sly and destructive (Luke 13:32)
yg ;; keys of the kingdom ;; metaphor: authority to open the way in
yg ;; whole armour of god|breastplate of righteousness|shield of faith|helmet of salvation|sword of the spirit ;; metaphor: the believer's armour (Ephesians 6:11–17)
`;

// =====================================================================
// PASSAGES
// =====================================================================
const PASSAGES = `
# ---------- Satan ----------
grey ;; gen 3:1-15 ;; The serpent in Eden ;; note=Satan's first lie: "Ye shall not surely die." The Seed of the woman will crush his head (3:15).
grey ;; job 1:6-2:7 ;; Satan before God (Job) ;; note=He accuses, but can go no further than God allows.
grey ;; 1ch 21:1 ;; Satan provokes David to number Israel
grey ;; isa 14:12-15 ;; The fall of Lucifer ;; note=Five "I will"s of pride: "I will be like the most High."
grey ;; eze 28:12-19 ;; The anointed cherub ;; note=Perfect from his creation "till iniquity was found in thee."
grey ;; zec 3:1-2 ;; Satan resists Joshua the high priest ;; note="The LORD rebuke thee, O Satan."
grey ;; mat 4:1-11 ;; Jesus tempted by the devil ;; note=Each temptation answered with "It is written."
grey ;; jhn 8:44 ;; The father of lies
grey ;; 2co 11:14 ;; Satan as an angel of light
grey ;; eph 6:10-18 ;; Armour against the wiles of the devil
grey ;; 1pe 5:8-9 ;; Your adversary as a roaring lion
grey ;; rev 12:3-17 ;; The dragon cast out of heaven ;; note=In the middle of the Tribulation; "he knoweth that he hath but a short time."
grey ;; rev 20:1-3 ;; Satan bound a thousand years
grey ;; rev 20:7-10 ;; Satan's last revolt and the lake of fire

# ---------- Antichrist ----------
pink ;; dan 7:7-8; dan 7:19-27 ;; The fourth beast and the little horn ;; note=He speaks great words against the most High and wears out the saints for "a time and times and the dividing of time".
pink ;; dan 8:23-25 ;; The king of fierce countenance
pink ;; dan 9:26-27 ;; The prince that shall come ;; note=He confirms a covenant for one week (seven years) and breaks it in the middle.
pink ;; dan 11:36-45 ;; The willful king
pink ;; zec 11:15-17 ;; The idol shepherd
pink ;; mat 24:15 ;; The abomination of desolation in the holy place
pink ;; jhn 5:43 ;; One who comes in his own name
pink ;; 2th 2:3-12 ;; The man of sin revealed ;; note=He sits in the temple "shewing himself that he is God"; revealed only after the restrainer is taken away.
pink ;; 1jn 2:18-22; 1jn 4:3; 2jn 1:7 ;; The spirit of antichrist
pink ;; rev 13:1-18 ;; The beast from the sea and the beast from the earth ;; note=The Antichrist and the False Prophet; the mark and the number 666.
pink ;; rev 17:3-17 ;; The beast that carries the woman
pink ;; rev 19:19-21 ;; The beast and the False Prophet cast into the lake of fire

# ---------- Tribulation ----------
tan ;; jer 30:4-11 ;; The time of Jacob's trouble
tan ;; dan 9:24-27 ;; Daniel's seventy weeks ;; note=69 weeks end at the Messiah "cut off"; the 70th week (seven years) is the Tribulation, after the Church age.
tan ;; dan 12:1-13 ;; A time of trouble such as never was
tan ;; joe 2:1-11 ;; The day of the LORD is at hand
tan ;; zep 1:14-18 ;; The great day of the LORD
tan ;; mat 24:4-31 ;; The Olivet Discourse (Tribulation) ;; note=Beginning of sorrows (4–14), the abomination and great tribulation (15–28), Christ's return after it (29–31).
tan ;; mrk 13:5-27 ;; The Olivet Discourse (Tribulation)
tan ;; luk 21:8-28 ;; The Olivet Discourse (Tribulation)
tan ;; 1th 5:1-11 ;; The day of the Lord as a thief ;; note=Sudden destruction comes on "them"; "God hath not appointed us to wrath" (5:9).
tan ;; 2th 2:1-12 ;; The day of Christ (the Lord) and the man of sin
tan ;; rev 6:1-17 ;; The seal judgments
tan ;; rev 7:1-17 ;; The 144,000 and the great multitude
tan ;; rev 8:1-9:21 ;; The trumpet judgments
tan ;; rev 11:1-14 ;; The two witnesses
tan ;; rev 12:6-17 ;; The woman flees for 1,260 days
tan ;; rev 14:6-20 ;; The everlasting gospel and the harvest of the earth
tan ;; rev 15:1-16:21 ;; The vial (bowl) judgments
tan ;; rev 17:1-18:24 ;; Babylon the Great judged
tan ;; rev 19:11-21 ;; Christ returns at the end of the Tribulation ;; note=Not the Rapture: here Christ comes to the earth with his saints and armies (Jude 14; Zechariah 14:4–5).
tan ;; mat 25:31-46 ;; The judgment of the nations ;; note=After the Tribulation, before the kingdom: how the nations treated "my brethren".

# ---------- Rapture ----------
aqua ;; jhn 14:1-3 ;; "I will come again, and receive you unto myself"
aqua ;; 1co 15:50-58 ;; The mystery: changed in a moment
aqua ;; 1th 1:9-10 ;; Waiting for his Son from heaven
aqua ;; 1th 4:13-18 ;; The Rapture: caught up to meet the Lord ;; note=Comfort one another with these words.
aqua ;; 1th 5:9-11 ;; Not appointed to wrath
aqua ;; 2th 2:1-8 ;; Our gathering together unto him; the restrainer taken away
aqua ;; php 3:20-21 ;; Looking for the Saviour from heaven
aqua ;; tit 2:11-14 ;; That blessed hope
aqua ;; 1jn 3:2-3 ;; We shall be like him
aqua ;; rev 3:10 ;; Kept from the hour of temptation
aqua ;; rev 4:1-2 ;; "Come up hither" ;; note=After chapters 2–3 (the churches) the Church is not seen on earth through the judgments of chapters 6–18.

# ---------- Prophecy (with fulfilment) ----------
lblue ;; gen 3:15 ;; The Seed of the woman ;; fulfilled=gal 4:4; heb 2:14; 1jn 3:8
lblue ;; gen 12:3 ;; All nations blessed in Abraham ;; fulfilled=gal 3:8; gal 3:16
lblue ;; gen 49:10 ;; The sceptre of Judah until Shiloh ;; fulfilled=heb 7:14; rev 5:5
lblue ;; num 24:17 ;; A Star out of Jacob ;; fulfilled=mat 2:2
lblue ;; deu 18:15-19 ;; A Prophet like Moses ;; fulfilled=act 3:20-23
lblue ;; 2sa 7:12-16 ;; David's throne for ever ;; fulfilled=luk 1:31-33
lblue ;; psa 2:7 ;; "Thou art my Son" ;; fulfilled=act 13:33; heb 1:5
lblue ;; psa 16:10 ;; Not left in the grave ;; fulfilled=act 2:25-31
lblue ;; psa 22:1 ;; "My God, my God, why hast thou forsaken me?" ;; fulfilled=mat 27:46
lblue ;; psa 22:16-18 ;; Hands and feet pierced; lots cast for his clothes ;; fulfilled=jhn 19:23-24; jhn 20:25
lblue ;; psa 34:20 ;; Not a bone broken ;; fulfilled=jhn 19:36
lblue ;; psa 41:9 ;; Betrayed by a friend ;; fulfilled=jhn 13:18
lblue ;; psa 69:21 ;; Vinegar to drink ;; fulfilled=mat 27:34; mat 27:48
lblue ;; psa 110:1 ;; At God's right hand ;; fulfilled=mat 22:44; act 2:34-35; heb 1:13
lblue ;; psa 118:22-23 ;; The rejected stone ;; fulfilled=mat 21:42; 1pe 2:7
lblue ;; isa 7:14 ;; Born of a virgin ;; fulfilled=mat 1:22-23
lblue ;; isa 9:6-7 ;; Unto us a child is born ;; fulfilled=luk 1:31-33 ;; note=The government on his shoulder is still future: the kingdom.
lblue ;; isa 11:1-10 ;; The Branch of Jesse and his kingdom ;; fulfilled=rom 15:12 ;; note=Verses 6–9 (the wolf and the lamb) are still future: the thousand-year kingdom.
lblue ;; isa 40:3 ;; The voice in the wilderness ;; fulfilled=mat 3:1-3; jhn 1:23
lblue ;; isa 52:13-53:12 ;; The suffering Servant ;; fulfilled=mat 8:17; act 8:32-35; 1pe 2:22-25
lblue ;; isa 61:1-2 ;; The Spirit of the Lord upon me ;; fulfilled=luk 4:17-21 ;; note=Jesus stopped reading before "the day of vengeance": that part is still future.
lblue ;; jer 23:5-6 ;; The righteous Branch ;; fulfilled=future
lblue ;; jer 31:31-34 ;; The New Covenant ;; fulfilled=luk 22:20; heb 8:8-12
lblue ;; eze 37:1-14 ;; The valley of dry bones ;; fulfilled=future ;; note=Israel brought back to the land and then to life.
lblue ;; dan 2:31-45 ;; Four kingdoms and the stone ;; fulfilled=future ;; note=Babylon, Medo-Persia, Greece and Rome came; the stone kingdom is still to come.
lblue ;; dan 7:13-14 ;; The Son of man with the clouds ;; fulfilled=mat 26:64; rev 1:7
lblue ;; dan 9:24-27 ;; Seventy weeks ;; fulfilled=luk 19:41-44 ;; note=The 69 weeks reach to Messiah the Prince; the 70th week is the Tribulation.
lblue ;; hos 11:1 ;; Out of Egypt ;; fulfilled=mat 2:15
lblue ;; joe 2:28-32 ;; The Spirit poured out ;; fulfilled=act 2:16-21 ;; note=Begun at Pentecost; the signs in the sun and moon are still future.
lblue ;; mic 5:2 ;; Born in Bethlehem ;; fulfilled=mat 2:4-6
lblue ;; zec 9:9 ;; The King on an ass ;; fulfilled=mat 21:4-5; jhn 12:14-15
lblue ;; zec 11:12-13 ;; Thirty pieces of silver ;; fulfilled=mat 26:15; mat 27:3-10
lblue ;; zec 12:10 ;; They shall look upon me whom they have pierced ;; fulfilled=jhn 19:37; rev 1:7
lblue ;; zec 13:7 ;; Smite the shepherd ;; fulfilled=mat 26:31
lblue ;; zec 14:1-9 ;; His feet on the Mount of Olives ;; fulfilled=future ;; note=Christ returns to the earth (Acts 1:11) and is king over all the earth.
lblue ;; mal 3:1 ;; My messenger before me ;; fulfilled=mat 11:10
lblue ;; mal 4:5-6 ;; Elijah before the day of the LORD ;; fulfilled=mat 11:14; mat 17:10-13
lblue ;; act 1:9-11 ;; "This same Jesus… shall so come" ;; fulfilled=future
lblue ;; rev 1:1-3 ;; The Revelation: things which must shortly come to pass
lblue ;; rev 20:1-6 ;; The thousand-year reign ;; fulfilled=future
lblue ;; rev 21:1-22:5 ;; New heaven, new earth, new Jerusalem ;; fulfilled=future

# ---------- Parables of Jesus ----------
yg ;; mat 7:24-27; luk 6:47-49 ;; Parable of the wise and foolish builders ;; kind=parable
yg ;; mat 9:16-17; luk 5:36-39 ;; Parable of new cloth and new wine ;; kind=parable
yg ;; mat 13:3-23; mrk 4:3-20; luk 8:5-15 ;; Parable of the sower ;; kind=parable
yg ;; mat 13:24-30, 36-43 ;; Parable of the wheat and the tares ;; kind=parable
yg ;; mat 13:31-32; mrk 4:30-32; luk 13:18-19 ;; Parable of the mustard seed ;; kind=parable
yg ;; mat 13:33; luk 13:20-21 ;; Parable of the leaven ;; kind=parable
yg ;; mat 13:44 ;; Parable of the hidden treasure ;; kind=parable
yg ;; mat 13:45-46 ;; Parable of the pearl of great price ;; kind=parable
yg ;; mat 13:47-50 ;; Parable of the net ;; kind=parable
yg ;; mat 13:52 ;; Parable of the householder's treasure ;; kind=parable
yg ;; mat 18:12-14; luk 15:3-7 ;; Parable of the lost sheep ;; kind=parable
yg ;; mat 18:23-35 ;; Parable of the unmerciful servant ;; kind=parable
yg ;; mat 20:1-16 ;; Parable of the labourers in the vineyard ;; kind=parable
yg ;; mat 21:28-32 ;; Parable of the two sons ;; kind=parable
yg ;; mat 21:33-46; mrk 12:1-12; luk 20:9-19 ;; Parable of the wicked husbandmen ;; kind=parable
yg ;; mat 22:1-14 ;; Parable of the marriage of the king's son ;; kind=parable
yg ;; mat 24:32-35; mrk 13:28-31; luk 21:29-33 ;; Parable of the fig tree ;; kind=parable
yg ;; mat 24:45-51; luk 12:42-48 ;; Parable of the faithful and evil servants ;; kind=parable
yg ;; mat 25:1-13 ;; Parable of the ten virgins ;; kind=parable
yg ;; mat 25:14-30 ;; Parable of the talents ;; kind=parable
yg ;; mrk 4:21-25; luk 8:16-18 ;; Parable of the lamp under a bushel ;; kind=parable
yg ;; mrk 4:26-29 ;; Parable of the seed growing secretly ;; kind=parable
yg ;; mrk 13:34-37 ;; Parable of the watching porter ;; kind=parable
yg ;; luk 7:41-43 ;; Parable of the two debtors ;; kind=parable
yg ;; luk 10:30-37 ;; Parable of the good Samaritan ;; kind=parable
yg ;; luk 11:5-8 ;; Parable of the friend at midnight ;; kind=parable
yg ;; luk 12:16-21 ;; Parable of the rich fool ;; kind=parable
yg ;; luk 12:35-40 ;; Parable of the watchful servants ;; kind=parable
yg ;; luk 13:6-9 ;; Parable of the barren fig tree ;; kind=parable
yg ;; luk 14:7-11 ;; Parable of the wedding guests ;; kind=parable
yg ;; luk 14:16-24 ;; Parable of the great supper ;; kind=parable
yg ;; luk 14:28-33 ;; Parables of the tower builder and the king at war ;; kind=parable
yg ;; luk 15:8-10 ;; Parable of the lost coin ;; kind=parable
yg ;; luk 15:11-32 ;; Parable of the prodigal son ;; kind=parable
yg ;; luk 16:1-13 ;; Parable of the unjust steward ;; kind=parable
yg ;; luk 16:19-31 ;; The rich man and Lazarus ;; kind=parable ;; note=Many read this as a true account (a named man), not a parable.
yg ;; luk 17:7-10 ;; Parable of the unprofitable servants ;; kind=parable
yg ;; luk 18:1-8 ;; Parable of the unjust judge ;; kind=parable
yg ;; luk 18:9-14 ;; Parable of the Pharisee and the publican ;; kind=parable
yg ;; luk 19:11-27 ;; Parable of the pounds ;; kind=parable
yg ;; jhn 10:1-18 ;; The good shepherd and the door (an allegory) ;; kind=figure
yg ;; jhn 15:1-8 ;; The true vine (an allegory) ;; kind=figure

# ---------- Parables and figures in the Old Testament and the letters ----------
yg ;; jdg 9:7-15 ;; Jotham's parable of the trees ;; kind=parable
yg ;; 2sa 12:1-7 ;; Nathan's parable of the ewe lamb ;; kind=parable ;; note="Thou art the man."
yg ;; 2sa 14:4-11 ;; The woman of Tekoa's story ;; kind=parable
yg ;; 1ki 20:35-43 ;; The wounded prophet's parable ;; kind=parable
yg ;; 2ki 14:9 ;; The thistle and the cedar ;; kind=parable
yg ;; isa 5:1-7 ;; The song of the vineyard ;; kind=parable
yg ;; jer 18:1-10 ;; The potter and the clay ;; kind=figure
yg ;; eze 17:1-10 ;; The two eagles and the vine ;; kind=parable
yg ;; eze 19:1-9 ;; The lioness and her whelps ;; kind=figure
yg ;; eze 23:1-49 ;; Aholah and Aholibah (an allegory) ;; kind=figure
yg ;; eze 24:3-5 ;; The boiling pot ;; kind=parable
yg ;; psa 23:1-6 ;; The LORD my shepherd (an extended metaphor) ;; kind=figure
yg ;; sng 2:1-17 ;; Love pictured in the garden ;; kind=figure
yg ;; gal 4:21-31 ;; Hagar and Sarah (an allegory) ;; kind=figure
yg ;; eph 6:11-17 ;; The armour of God (an extended metaphor) ;; kind=figure
`;

// =====================================================================
// Parsing
// =====================================================================
const PATTERN = /^re\[([^\]]+)\]:(.*)$/;

function escapeReg(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function formSource(form) {
  const pm = form.match(PATTERN);
  if (pm) return pm[2];
  // Words in order, any spacing or punctuation between them; ' matches ’
  const words = form.trim().split(/\s+/).map((w) => escapeReg(w).replace(/'/g, "['’]").replace(/,/g, ',?'));
  return '\\b' + words.join('[\\s,;:]+') + '\\b';
}

function plainForm(form) {
  const pm = form.match(PATTERN);
  return pm ? pm[1] : form;
}

function parseFields(fields) {
  const out = { where: '', else: '', note: '', fulfilled: '', kind: '', quiet: false };
  for (const f of fields) {
    const m = f.match(/^(where|else|note|fulfilled|kind)=(.*)$/s);
    if (m) out[m[1]] = m[2].trim();
    else if (f.trim() === 'quiet') out.quiet = true;
  }
  return out;
}

function parseTerms(raw) {
  const out = [];
  for (const line of raw.split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const parts = t.split(' ;; ').map((s) => s.trim());
    if (parts.length < 3) continue;
    const [color, formsStr, meaning, ...rest] = parts;
    const f = parseFields(rest);
    const forms = PATTERN.test(formsStr) ? [formsStr] : formsStr.split('|').map((s) => s.trim()).filter(Boolean);
    out.push({
      id: color + ':' + plainForm(forms[0]).toLowerCase(),
      type: 'term',
      color,
      forms,
      term: plainForm(forms[0]),
      meaning,
      where: f.where ? parseRefs(f.where) : null,
      elseMeaning: f.else,
      note: f.note,
      quiet: f.quiet,
      builtIn: true
    });
  }
  return out;
}

function parsePassages(raw) {
  const out = [];
  for (const line of raw.split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const parts = t.split(' ;; ').map((s) => s.trim());
    if (parts.length < 3) continue;
    const [color, refs, title, ...rest] = parts;
    const f = parseFields(rest);
    out.push({
      id: 'p:' + color + ':' + refs.toLowerCase().replace(/\s+/g, ''),
      type: 'passage',
      color,
      ranges: parseRefs(refs),
      title,
      note: f.note,
      kind: f.kind || (color === 'lblue' ? 'prophecy' : 'key'),
      future: /^future$/i.test(f.fulfilled),
      fulfilled: f.fulfilled && !/^future$/i.test(f.fulfilled) ? parseRefs(f.fulfilled) : [],
      builtIn: true
    });
  }
  return out;
}

const BUILT_TERMS = parseTerms(TERMS);
const BUILT_PASSAGES = parsePassages(PASSAGES);

// =====================================================================
// Your own entries (settings.subjects) and "Don't suggest"
// =====================================================================
let userRows = [];
let hiddenIds = new Set();
let compiled = null;

/** prefs: { entries: [{ color, term, forms, meaning, where, passage, note }], hidden: [ids] } */
export function setUserSubjects(prefs) {
  const p = prefs && typeof prefs === 'object' ? prefs : {};
  userRows = Array.isArray(p.entries) ? p.entries.filter((e) => e && SUBJECT_COLORS.includes(e.color) && (String(e.term || '').trim() || String(e.passage || '').trim())) : [];
  hiddenIds = new Set(Array.isArray(p.hidden) ? p.hidden.map(String) : []);
  compiled = null;
}

export function userRowId(row) {
  const term = String(row.term || '').trim();
  return term ? 'mine:' + row.color + ':' + term.toLowerCase() : 'mine:p:' + row.color + ':' + String(row.passage || '').toLowerCase().replace(/\s+/g, '');
}

function userToEntry(u) {
  const term = String(u.term || '').trim();
  const id = userRowId(u);
  if (term) {
    const forms = [term].concat(String(u.forms || '').split(/[|,]/).map((x) => x.trim()).filter(Boolean));
    const where = String(u.passage || '').trim() ? parseRefs(u.passage) : null;
    return { id, type: 'term', color: u.color, forms, term, meaning: String(u.meaning || '').trim() || subjectName(u.color),
      where: where && where.length ? where : null, elseMeaning: '', note: String(u.note || '').trim(), quiet: false, builtIn: false, row: u };
  }
  return { id, type: 'passage', color: u.color, ranges: parseRefs(u.passage), title: String(u.meaning || '').trim() || subjectName(u.color),
    note: String(u.note || '').trim(), kind: 'mine', future: false, fulfilled: [], builtIn: false, row: u };
}

function compile() {
  if (compiled) return compiled;
  const mine = userRows.map(userToEntry);
  const mineTerms = mine.filter((e) => e.type === 'term');
  const mineForms = new Set([].concat(...mineTerms.map((e) => e.forms.map((f) => e.color + ':' + f.toLowerCase()))));
  const terms = mineTerms.concat(BUILT_TERMS.filter((e) => !e.forms.some((f) => mineForms.has(e.color + ':' + plainForm(f).toLowerCase()))));
  const passages = mine.filter((e) => e.type === 'passage' && e.ranges.length).concat(BUILT_PASSAGES);
  const rules = [];
  for (const e of terms) {
    for (const form of e.forms) {
      let re;
      try { re = new RegExp(formSource(form), 'gi'); } catch (_) { continue; }
      rules.push({ entry: e, re });
    }
  }
  compiled = { terms, passages, rules };
  return compiled;
}

export function isHidden(entry) {
  return !!entry && hiddenIds.has(entry.id);
}

/**
 * Subject words and phrases in one verse, longest first, never overlapping.
 * ref: { bookId, chapter, verse } (null: only entries that apply anywhere).
 * opts.all: also quiet, hidden and out-of-passage words (for a tapped word); those
 *           hits carry outside: true when the verse is outside the entry's passages.
 * Returns [{ start, end, text, entry, outside }]
 */
export function findSubjectTerms(text, ref, opts) {
  opts = opts || {};
  const s = String(text || '');
  if (!s) return [];
  const { rules } = compile();
  const cands = [];
  for (let ri = 0; ri < rules.length; ri++) {
    const r = rules[ri];
    const e = r.entry;
    const outside = !!e.where && !refInRanges(e.where, ref);
    if (!opts.all && (e.quiet || outside || hiddenIds.has(e.id))) continue;
    r.re.lastIndex = 0;
    let m;
    while ((m = r.re.exec(s)) !== null) {
      if (!m[0]) { r.re.lastIndex++; continue; }
      // v8.27.0: a match that stops before "'s" (the day of the Lord's vengeance, Satan's seat)
      // takes the "'s" too, so a whole word is painted, never part of one.
      let end = m.index + m[0].length;
      if (/^['’]s(?![A-Za-z])/.test(s.slice(end))) end += 2;
      cands.push({ start: m.index, end, text: s.slice(m.index, end), entry: e, outside, order: ri });
    }
  }
  // Longest first; an in-passage meaning beats an out-of-passage one; then list order
  cands.sort((a, b) => (b.end - b.start) - (a.end - a.start) || (a.outside - b.outside) || a.order - b.order || a.start - b.start);
  const used = new Array(s.length).fill(false);
  const out = [];
  for (const c of cands) {
    let free = true;
    for (let i = c.start; i < c.end; i++) if (used[i]) { free = false; break; }
    if (!free) continue;
    for (let i = c.start; i < c.end; i++) used[i] = true;
    out.push({ start: c.start, end: c.end, text: c.text, entry: c.entry, outside: c.outside });
  }
  out.sort((a, b) => a.start - b.start);
  return out;
}

/** The subject entry for a tapped word: the phrase it sits in first, then the word. */
export function subjectAt(verseText, ref, startOffset, word) {
  const text = String(verseText || '');
  if (text && Number.isFinite(startOffset) && startOffset >= 0) {
    const hits = findSubjectTerms(text, ref, { all: true });
    const hit = hits.find((h) => startOffset >= h.start && startOffset < h.end);
    if (hit) return hit;
  }
  const w = String(word || '').replace(/^[^A-Za-z]+|[^A-Za-z']+$/g, '');
  if (!w) return null;
  const hits = findSubjectTerms(w, ref, { all: true });
  return hits.find((h) => h.start === 0 && h.end === w.length) || null;
}

/** Key passages (and prophecies, parables) that contain this verse. */
export function passagesAt(ref, opts) {
  opts = opts || {};
  const { passages } = compile();
  return passages.filter((p) => (opts.all || !hiddenIds.has(p.id)) && refInRanges(p.ranges, ref));
}

/** Passages where a prophecy is fulfilled that point back at this verse. */
export function fulfilmentsAt(ref) {
  const { passages } = compile();
  return passages.filter((p) => p.fulfilled && p.fulfilled.length && refInRanges(p.fulfilled, ref));
}

export function allSubjectEntries() {
  const { terms, passages } = compile();
  return { terms, passages };
}

export function entryTitle(e) {
  return e.type === 'term' ? e.term : e.title;
}

export function plainForms(entry) {
  return (entry.forms || []).map(plainForm);
}

/** A Bible Search query for a term (first plain form; phrases quoted). */
export function searchQueryFor(entry, surface) {
  const f = surface || (entry.forms || []).map((x) => (PATTERN.test(x) ? '' : x)).find(Boolean) || entry.term || '';
  return /\s/.test(f) ? '"' + f.replace(/,/g, '') + '"' : f;
}

/** Search words and passages: term, forms, meaning, title, note, references. */
export function searchSubjects(query, color) {
  const { terms, passages } = compile();
  const q = String(query || '').trim().toLowerCase();
  const all = terms.concat(passages).filter((e) => !color || e.color === color);
  if (!q) return all;
  const starts = [];
  const contains = [];
  for (const e of all) {
    const names = e.type === 'term' ? plainForms(e).map((f) => f.toLowerCase()) : [e.title.toLowerCase()];
    const refs = (e.type === 'term' ? (e.where ? formatRanges(e.where) : '') : formatRanges(e.ranges) + ' ' + formatRanges(e.fulfilled || [])).toLowerCase();
    const hay = [e.meaning || '', e.note || '', e.elseMeaning || '', refs].join(' ').toLowerCase();
    if (names.some((n) => n === q || n.startsWith(q))) starts.push(e);
    else if (names.some((n) => n.includes(q)) || hay.includes(q)) contains.push(e);
  }
  return starts.concat(contains);
}

export function builtInCounts() {
  const counts = {};
  for (const c of SUBJECT_COLORS) counts[c] = { terms: 0, passages: 0 };
  for (const e of BUILT_TERMS) counts[e.color].terms++;
  for (const p of BUILT_PASSAGES) counts[p.color].passages++;
  return counts;
}
