// The words of the guide (guide.js shows them). One page for each thing a person wants to do.
// act: the tool its button opens (SHELL_ACTIONS in app.js). covers: other tools the page explains.
// **bold**, and [[page-id]] or [[page-id|words]] for a link. img: a picture in guide/ (studies of Psalm 1 made up for it).
// checks/guide-browser.js fails when a sidebar tool has no page, a link or picture is missing, or a button named here is gone.
export const GROUPS = [
  { id: 'start', label: 'Start here' },
  { id: 'read', label: 'Read and listen' },
  { id: 'words', label: 'What does this word mean?' },
  { id: 'find', label: 'Find things' },
  { id: 'study', label: 'Study a chapter' },
  { id: 'helps', label: 'Commentaries, background and maps' },
  { id: 'notes', label: 'Your notes, colors and lists' },
  { id: 'keep', label: 'Keep it, print it, share it' },
  { id: 'app', label: 'The app itself' }
];

export const PAGES = [
  // ---------- Start here ----------
  { id: 'first-study', group: 'start', icon: '🧭', title: 'Your first study, step by step', one: 'One chapter from start to finish, with a picture for each step', k: 'getting started begin beginner new tutorial how to study walk through lesson',
    what: 'This walks you through one whole study, using Psalm 1, which has only six verses. You do not have to finish in one sitting: everything you write is kept, and the app opens where you left off.',
    steps: [
      { t: 'Open the chapter. Tap **Books**, type **ps 1**, then tap **Go to Psalm 1**.', img: 'books', act: 'books', go: 'Open Books' },
      { t: 'Read it, or listen to it, all the way through. Do it two or three times before you write anything. Tap **▶ Listen** at the top. The first time, it asks you to choose a voice.', img: 'listen-bar', act: 'listen', go: 'Listen to this chapter' },
      { t: 'See which words the writer uses again. Open **Repeats**. Tap a word **(1)** to light it up everywhere in the chapter. In Psalm 1 look at “ungodly”: it stands in the first verse and in the last.', img: 'repeats', act: 'repeats', go: 'Open Repeats' },
      { t: 'Divide the chapter into sections. Open **Structure (add / edit)** and type one line for each section: a letter, its verses, and a few words from the text **(1)**. Then tap **Save outline (2)**. The letters are explained in [[shape-idea|What A, B and A′ mean]], and how to find the sections in [[outline-by-hand]].', img: 'outline', act: 'edit-structure', go: 'Open Structure' },
      { t: 'Look at the shape. **Shape** sets the sections out so you can see which one answers which. Tap a section **(1)** to read it beside its partner.', img: 'shape', act: 'structure-shape', go: 'Open Shape' },
      { t: 'Write what each section says. Under the pair, tap **not yet — write it ›**. It takes you to the right box, with the verses above it. Say in a sentence or two what the section says, and put the words you lean on in quotation marks with their verse: “his delight is in the law of the Lord” (Psalm 1:2).', img: 'shape-pair' },
      { t: 'Keep a key word, if one helps. **Key words** offers the few that return in what you wrote, or look one up **(1)**. See its verses, then **Keep it (2)** or not, and say in a sentence what it helps us see. None is fine.', img: 'key-words', act: 'key-words', go: 'Open Key words' },
      { t: 'Write the teaching point: first what scripture says **(1)**, with the verses, then what we learn from it **(2)**.', img: 'teaching-point', act: 'teaching', go: 'Open Teaching point' },
      { t: 'Let the app check it. **Check** looks for a verse that does not say what you wrote beside it, unfinished sentences and typing slips. It shows the verse beside what you wrote, so you can decide.', img: 'check', act: 'check-writing', go: 'Check my writing' },
      { t: 'Finish. **✅ Wrap up** puts all you wrote into one note, lets you read it over, and saves it in [[general-notes]].', img: 'wrap' },
      { t: 'Back it up. Tap **💾 Back up now**. Your writing is only on this device, so this is the one step never to skip.', img: 'backup', act: 'export', go: 'Open Backups' }
    ],
    tips: ['Not ready for all of that? Read, listen, and write one note on one verse: [[verse-notes]]. That is a study too.', '[[steps]] always says what comes next.'],
    links: [['studies/index.html', 'See finished studies made this way']], see: ['shape-idea', 'chapter-study', 'backups'] },

  { id: 'steps', group: 'start', icon: '📋', title: 'Step by step: a whole chapter in order', one: 'Where you are in a chapter, and what comes next', k: 'steps plan order what next process method finish progress guided why study this way', act: 'steps', name: 'Step by step', covers: ['key-points', 'sections', 'key-words', 'teaching', 'wrap'],
    what: 'Know what scripture says before anyone tells you what it means. Every point you write is tied to its verse, so when you hear a verse quoted you can check it. In Berea they “searched the scriptures daily, whether those things were so” (Acts 17:11). And we are warned: “Add thou not unto his words, lest he reprove thee” (Proverbs 30:6).',
    when: 'You want to study a chapter from beginning to end, or you came back to one and wonder what is left.', where: 'The eight steps are at the top of the sidebar, under the chapter’s name. The gold one is next. **Step by step** over the chapter shows them all with what is written. A step opens where you left it: “Verses 1:3” in the sidebar is the verse you were writing. When you close its window with ×, **← Back to …** at the bottom of the screen takes you there again.',
    steps: [
      { t: 'The yellow button **(1)** opens the next thing to do. Every step is listed under it **(2)**, with what is written so far. Tap any of them, in any order.', img: 'steps' },
      { t: 'Make the **Outline**: [[outline-by-hand|find it yourself]], or ask an AI for one. Then **Listen**, or read, as often as you need. If you read it yourself, tap **I have read it**.' },
      { t: '**Verses**: write one key point for each verse, or none. Tap a word in the verse for its meaning and its Hebrew or Greek. Select words to color them. **Interlinear** shows every word of the verse. **☰ All verses** puts every verse on one page with your note beside it: scroll, write in any box, press Tab for the next, or tap a verse’s number at the top.', img: 'verse-note' },
      { t: '**Sections**: the scripture, with your note under each verse, stands on the left and your box in the middle. What happened here? **Use my notes** puts them in for you, each with its verse. The letters below take you to any section. On the right **(1)** are the names, phrases and words the section shares with its partner, with how many at the top. Everyday words, such as “said” and “day”, are not counted. Tap one to see its verses. **Repeated inside** and **Found elsewhere in this chapter (2)** open the same way, and there you can search the chapter for a word. The app only finds them: what they mean, and whether to use them, is yours to say.', img: 'sections' },
      { t: 'When both sides of a pair are written, the pair has its own screen. On the left is what you wrote for each side, with the verses below. On the right are the names, phrases and words the two share: tap one to see its verses. In the middle is one question: what changed? If you see no clear link, leave it empty and go on.', img: 'sections-pair' },
      { t: '**Key words**: on the left are the words you kept (gold) and a few you might keep (blue). Tap one, or look up any word **(1)**, and its verses and sections show on the right. **Keep it (2)** only if it helps, then say what it helps us see. Five at most. None is fine.', img: 'key-words' },
      { t: '**Check** what you wrote, write the **Teaching point**, and **Wrap up**. Then it says the chapter is finished.' }
    ],
    tips: ['**📋 Steps**, beside the clock, brings you back from any screen. The **×** beside it takes the button away.', 'An outline is a help for reading. It is not scripture: change it when the verses show you something better.'],
    see: ['first-study', 'outline', 'verse-notes', 'wrap-up'] },

  { id: 'find-your-way', group: 'start', icon: '🗺', title: 'Find your way around', one: 'What the main buttons do, and how to find any tool', k: 'screen buttons sidebar toolbar menu navigate find a tool pin keyboard shortcut layout', act: 'show-controls', name: 'the main screen',
    what: 'Nearly everything is reached from four places: the row at the top, the sidebar on the left, the **Tools** button on each verse, and Chapter study.',
    steps: [
      { t: 'The main screen. **(1) ☰** shows or hides the sidebar. **(2) Books** goes to a chapter. **(3) Search** finds words in the Bible. **(4) Menu** has this guide, backups and settings. **(5) Listen** reads the chapter aloud. **(6) Tools** has everything for that one verse. **(7)** The eight steps of a study: see [[steps]].', img: 'reader' },
      { t: 'You need not remember where a tool is. In the sidebar, type in **Find a tool (1)** what you want to do: “map”, “meaning”, “print”. Then tap it **(2)**.', img: 'sidebar-find' },
      { t: 'Tap the **☆** beside a tool to keep it at the top, under **★ Pinned**. The steps of the chapter you are on are at the top.' },
      { t: 'Windows in the way? Tap the button beside the clock **(1)**. It sets every open window aside, just as it is, so you can use the sidebar.', img: 'aside' },
      { t: 'Tap **↩ Back**, in the same place **(1)**, and your windows return where you left them.', img: 'aside2' }
    ],
    tips: ['To close a window, tap **×**. What you typed is kept.', '**← Back** in the sidebar returns you to the place you were before.', 'With a keyboard: **/** jumps to Find a tool, and **Alt+S** sets the windows aside and brings them back.', 'If the top row is hidden, **Show controls** in the sidebar brings it back.'],
    see: ['phone', 'verse-tools', 'text-size'] },

  { id: 'phone', group: 'start', icon: '📱', title: 'On a phone or tablet', one: 'The same tools, where to find them, and how to put the app on your home screen', k: 'phone tablet ipad iphone android install home screen icon small',
    what: 'Everything works on a phone. There is just less room, so the sidebar stays out of the way until you ask for it.',
    steps: [
      { t: 'Tap **☰ (1)** for the sidebar with all the tools. The top row slides: push it sideways with a finger to see more buttons.', img: 'phone' },
      { t: 'To select words in a verse, press and hold on a word, then drag the ends.' },
      { t: 'Put the app on your home screen, so it opens like any other app. On an iPhone or iPad, in Safari: tap **Share**, then **Add to Home Screen**. On Android or a Chromebook, in Chrome: tap **⋮**, then **Install app** or **Add to Home screen**.' }
    ],
    tips: ['Long writing is easier on a computer or a tablet. To move your study between devices, see [[backups]]: they do not share by themselves.'], see: ['find-your-way', 'text-size'] },

  { id: 'shape-idea', group: 'start', icon: '🪜', title: 'What A, B and A′ mean', one: 'The idea behind this way of studying, in two minutes', k: 'structure chiasm outline letters center x prime pairs parallel literary idea method explain',
    what: 'Bible writers often built a chapter in matching parts. The first part is answered by the last, the second by the one before the last, and so on inward. When you read the partners side by side, you see what the writer was pointing to.',
    steps: [
      { t: 'Each section gets a letter. The section that answers **A** is called **A′** (say “A prime”). **B** is answered by **B′**.' },
      { t: 'In Psalm 1, **A** (verses 1 and 2) shows the way of the blessed man, and **A′** (verses 5 and 6) shows the end of the other way. **B** (verse 3) says “like a tree”. **B′** (verse 4) says “like the chaff”.', img: 'shape' },
      { t: 'Some chapters have one section alone in the middle, called **X**. It is often what the chapter turns on.' },
      { t: 'Others simply go forward and are answered in the same order: A B C, then A′ B′ C′. And some chapters have no such shape. Then just use A, B, C for the parts.' },
      { t: 'What shows that two sections belong together? Mostly the writer’s own words, used in both. That is why the study starts with [[repeats]].' }
    ],
    tips: ['There is no prize for finding a shape. If the words do not point to one, leave it.', 'People who study the same chapter can divide it differently. Keep what the text supports.'],
    links: [['studies/index.html', 'See finished studies']], see: ['outline-by-hand', 'outline', 'shape', 'repeats'] },

  // ---------- Read and listen ----------
  { id: 'read', group: 'read', icon: '📖', title: 'Go to a chapter or verse', one: 'Type “jn 3:16”, or pick from the list', k: 'books chapter open go to reference switch previous next read bible navigate', act: 'books', name: 'Books', covers: ['switch-chapter', 'prev', 'next'],
    what: 'All 66 books of the King James Bible are on your device, so reading needs no internet.', where: '**Books** in the top row.',
    steps: [
      { t: 'Tap **Books** and type where you want to go **(1)**. Short names are fine: **ps 1**, **jn 3:16**, **2 chr 20:15**. Then tap **Go to**.', img: 'books' },
      { t: 'Or pick a book from the list, then the chapter number.' },
      { t: '**◀** and **▶** in the top row go to the chapter before and after.' },
      { t: 'Tap the chapter’s name above the text to choose another chapter.' }
    ],
    tips: ['The app opens where you left off.', '**Switch chapter** in the sidebar does the same. While you are in Chapter study, it moves your study to the new chapter.', 'The book **1 Enoch** is there to load too, at the end of the list. It is not part of the King James Bible, and says so.'], see: ['anchor', 'search', 'listen'] },

  { id: 'listen', group: 'read', icon: '🔊', title: 'Listen to the Bible', one: 'Have a chapter, a book or your own list read to you', k: 'audio read aloud narrator voice speed hear play sound pronounce names', act: 'listen', name: 'Listen', covers: ['listen-book', 'listen-to', 'cs-narrator', 'narr-settings'],
    what: 'The app reads aloud. It knows how to say more than three thousand Bible names.', when: 'before you study a chapter, to hear it as a whole; and whenever your eyes are tired.', where: '**▶ Listen** in the top row, or **Listen** in the sidebar.',
    steps: [
      { t: 'The first time, choose a **Reading voice (1)**. The ones called **Natural** sound like a person. The voice you pick downloads once (about 63 MB for the plain Natural voices, more for Natural HD), so do it on Wi-Fi. After that it needs no internet.', img: 'voices', act: 'narr-settings', go: 'Choose a voice' },
      { t: 'Tap **▶ Listen**. The bar at the bottom has play and pause, back and forward. **Order (1)** reads the verses straight through, or pair by pair if the chapter has an outline. **Go to (2)** jumps to another place. **⚙ (3)** changes the voice and speed.', img: 'listen-bar' },
      { t: 'To hear several places one after another, open **Listen to…** and type them, with a semicolon between **(1)**. Then tap **▶ Listen (2)**.', img: 'listen-to', act: 'listen-to', go: 'Listen to…' },
      { t: 'To hear sections in an order you choose, open **Pick the order**. Tap the letters **(2)** in the order you want, or **Structure order (1)** for the pairs, then **Start (3)**.', img: 'pick-order', act: 'cs-narrator', go: 'Pick the order' }
    ],
    tips: ['Is the bar in the way? Tap **▼ Hide**. It goes on reading, and **▲ Narrator** beside the clock brings the bar back.', '**▶ This book** in the sidebar reads the whole book.', 'If a name is said wrong, open **⚙ → Pronunciation**, type the name, and give it a better spelling.', 'If the voice stops and starts, choose a plain **Natural** voice instead of **Natural HD**.', 'Your own notes can be read in a second voice, so you always know which words are yours.'], see: ['commentary', 'chains', 'read'] },

  { id: 'daily', group: 'read', icon: '☀', title: 'Hear your daily readings', one: 'The chapters and verses you like to hear each morning, in one tap', k: 'daily morning wake up devotion every day playlist favorites routine my readings list read along follow', act: 'daily', name: 'Daily listening',
    what: 'Keep a list of the chapters and verses you like to hear each day. One tap reads them to you, one after another, with the words on the screen.', when: 'when you wake up, before you sleep, or any time you want the same passages again.', where: '**☀ Daily** in the clock row at the top, on every screen.',
    steps: [
      { t: 'Tap **☀ Daily**. Type a chapter, a verse or some verses, like **Ps 91** or **John 3:16-21 (3)**. To hear only a part of a chapter, choose the verses under it. Then tap **＋ Add**.', img: 'daily-list', act: 'daily', go: 'Open Daily listening' },
      { t: 'Tap **▶ Listen (1)**. It reads everything that is ticked, in order. Take a tick away **(2)** to leave one out today; it stays in your list. **↑ ↓** change the order, and **✕** takes one off.' },
      { t: 'Read along. The verse being read is lit up **(1)**, and the page moves with it. Tap any verse to read from there.', img: 'daily-read' }
    ],
    tips: ['Has a chapter in your list an outline? **Order** reads it section by section (**Structure**: A, then A′, the center last) or straight through (**Text**). The words on the screen follow the order you choose.', 'Reading a verse you want each day? Tap **Tools** under it, then **☀ + Daily**.', 'Your place in your study does not move.', 'You can close the window and it goes on reading. Tap **☀ Daily** to see the words again.', 'Your list goes along in every backup.'], see: ['listen', 'verse-tools', 'backups'] },

  { id: 'is-it-so', group: 'read', icon: '⚖', title: 'Is it so? Check something you heard', one: 'What you heard, beside what is written', k: 'is it so verify check quote heard sermon preacher someone said misquote does the bible say true acts 17:11 fact', act: 'is-it-so', name: 'Is it so?',
    what: 'You heard a verse quoted, or read something, and want to see what scripture says. Type it as you remember it, and the app puts the verse beside it. In Berea they “searched the scriptures daily, whether those things were so” (Acts 17:11).', when: 'when something sounds off, or you want to be sure.', where: '**Is it so?** in the clock row at the top, on every screen.',
    steps: [
      { t: 'Tap **Is it so?**. Type what you heard **(1)**. It need not be exact. If you were told the verse, type that too, like John 8:32. Then tap **Look it up**.', act: 'is-it-so', go: 'Open Is it so?' },
      { t: 'On the left you see how it compares: word for word, the same in newer words, close but not the same, something left out, or not in the KJV. On the right is the verse itself **(2)**, with what is left out or different marked.', img: 'is-it-so' },
      { t: 'Read the verses before and after it. A verse can be quoted word for word and still be about something else.' },
      { t: 'If you wrote about that chapter, tap **Your notes ↓**. **Elsewhere ↓** opens the cross-references. **Chapter ›** goes to the chapter, and a button brings you back.' }
    ],
    tips: ['You can type only a place: a verse, a chapter like Nehemiah 1, or a book. A chapter shows what you wrote about it first.', 'You can ask about a subject, like “kindness to strangers”. You get a few verses to read.', 'If two verses were joined together, each is shown by itself.', 'It compares words with the KJV. Another translation may word it another way, so “not in the KJV” does not mean that the person was careless.', 'Close it, and you are where you were.'], see: ['find-verses', 'search', 'crossrefs'] },

  { id: 'verse-tools', group: 'read', icon: '🛠', title: 'The buttons on a verse', one: 'Tools, + Collect, and what tapping a word or a number does', k: 'tools verse collect tap number buttons analyze then-now',
    what: 'Each verse has two buttons under it. **Tools** opens everything you can do with that verse. **+ Collect** picks the verse up, to put into a note.',
    steps: [
      { t: 'Tap **Tools (1)**. **Color (2)** marks words, **Note (3)** writes about the verse, **Cross-refs (4)** shows related verses, **Chains (5)** adds it to a list, and **Set Anchor (6)** marks your place.', img: 'verse-tools' },
      { t: 'Tap **any word** in the verse for its meaning: see [[tap-word]].' },
      { t: 'Tap the **verse number** and the app shows, faintly, words it would color and why. Nothing is saved until you tap **Keep**.' },
      { t: 'The small colored labels under a verse (**Note**, **Color**, **X-ref**, **Chain**) mean that something is there. Tap one to open it.' }
    ],
    tips: ['**▶ Verse** in Tools reads that verse aloud. **From here** reads on from it.', '**Then-Now** gives you questions to ask: what did this mean then, what kind of thing is it, what does it mean now?'], see: ['colors', 'verse-notes', 'collect', 'crossrefs'] },

  { id: 'anchor', group: 'read', icon: '⚓', title: 'Mark your place, and get back', one: 'Anchor, Back and the Study trail', k: 'bookmark return place trail history back anchor lost where was i', act: 'set-anchor', name: 'Set Anchor here', covers: ['anchor', 'trail'],
    what: 'Look up as many verses as you like: there are three ways back.',
    steps: [
      { t: '**Anchor** is a bookmark. Tap **Set Anchor here** in the sidebar, under **Go to**. It holds the verse at the top of your screen.', img: 'anchor' },
      { t: 'Wherever you go after that, **Go to Anchor** brings you back to it.', act: 'anchor', go: 'Go to my Anchor' },
      { t: '**← Back**, near the top of the sidebar, takes you back to where you were, whether you left by **Books**, a search or a link. If you were writing in **Shape** or **Word study**, it opens the very box you were in.' },
      { t: '**Study trail** lists the places you have been. Tap one to go there, listen to them all **(1)**, or keep the list as a chain **(2)**.', img: 'trail', act: 'trail', go: 'Open my Study trail' }
    ],
    tips: ['There is one Anchor. Setting a new one replaces it.'], see: ['chains', 'read'] },

  // ---------- Words ----------
  { id: 'tap-word', group: 'words', icon: '👆', title: 'Tap a word for its meaning', one: 'The quickest way to understand a hard word', k: 'meaning definition word tap hebrew greek easton dictionary card',
    what: 'Tap any word in the text. A card tells you what it means, the Hebrew or Greek word behind it, and where else that word is used.',
    steps: [
      { t: 'Tap the word. Old King James words are explained first. Under that is the Hebrew or Greek word in this verse, how to say it, and its meaning.', img: 'word-card' },
      { t: 'Tap **This verse word by word (1)** to see the whole verse that way: [[interlinear]].' },
      { t: 'Further down, the card lists other verses with the same Hebrew or Greek word, even where the English word is different.' },
      { t: 'Know a better way to put it? Tap **Add my meaning (2)**. It is shown from then on.' }
    ],
    tips: ['While you study, the card is shorter: what the word means in that verse, its Hebrew or Greek, and the words beside it. **✍️ Put it in** adds it to your note, and **☆ Keep as a key word** keeps it for later. **More about this word** has the rest: Easton’s Bible Dictionary (who a person was, what a thing was), the full entries and the other verses.', 'To select words instead of opening the card, press and drag across them.'], see: ['dictionary', 'interlinear', 'word-list'] },

  { id: 'dictionary', group: 'words', icon: '📚', title: 'Dictionary (Hebrew and Greek)', one: 'Look up an English word and see every word behind it', k: 'strongs strong bdb brown driver briggs thayer lexicon original language definition number', act: 'dict', name: 'the Dictionary',
    what: 'One English word in the King James Bible can stand for several Hebrew or Greek words. The dictionary shows them all, and how often each is used.', when: 'when you want more than the short meaning on the word card.', where: 'Sidebar → **Words** → **Dictionary**.',
    steps: [
      { t: 'Type an English word **(1)**, such as **blessed**, and tap **Search (2)**.', img: 'dictionary' },
      { t: 'Each result is one Hebrew or Greek word. Tap its number (such as **H1288**) for the full entry.' },
      { t: 'For a longer entry choose **BDB (3)** for the Old Testament or **Thayer’s** for the New.' }
    ],
    tips: ['H means Hebrew, G means Greek. The numbers are Strong’s, used in many Bible books, so you can type one: **H430**.', 'A dictionary lists all a word can mean. The verse decides which one it means there.'], see: ['tap-word', 'interlinear', 'word-study'] },

  { id: 'interlinear', group: 'words', icon: '🔤', title: 'Interlinear: word by word', one: 'The Hebrew or Greek under every word of the chapter', k: 'interlinear hebrew greek original transliteration word by word', act: 'interlinear', name: 'the Interlinear',
    what: 'The whole chapter with the Hebrew word (Greek in the New Testament) under each English word, how to say it, and a short meaning. You do not need to know either language.', when: 'to see whether two English words are really one Hebrew word, which often shows what the writer was tying together.', where: 'Sidebar → **Words** → **Interlinear**.',
    steps: [
      { t: 'Read across. A small blue **×3** means the word comes three times in this chapter. Gold means one Hebrew or Greek word has been put into different English words.', img: 'interlinear' },
      { t: 'Tap a word and every place it comes in the chapter lights up, with its meaning.' },
      { t: 'In that box, **✍️ Insert into my note** puts the word, written up, where you were writing. **+ Collect** picks up all its verses.' }
    ],
    tips: ['Words in grey italics have nothing under them: the translators added them to make good English.'], see: ['tap-word', 'dictionary', 'word-study'] },

  { id: 'word-list', group: 'words', icon: '📜', title: 'Old King James words', one: 'About 460 words that are old, or have changed their meaning', k: 'kjv word list archaic old words glossary thee thou conversation prevent', act: 'word-list', name: 'the KJV word list',
    what: 'Some words are strange (“ague”). Others look familiar but meant something else: “conversation” meant the way a person lives.', where: 'Sidebar → **Words** → **KJV word list**.',
    steps: [
      { t: 'Type a word, or a meaning **(1)**. Or choose a kind, such as **Meaning has changed**, and read through it.', img: 'word-list' },
      { t: '**Find in Bible** shows every verse with that word.' },
      { t: '**My meaning (2)** lets you put it in your own words. **Add a word** adds one that is missing.' }
    ], tips: ['**Don’t suggest** is for words you already know. The app will stop pointing them out.'], see: ['tap-word', 'dictionary', 'measures'] },

  { id: 'measures', group: 'words', icon: '📏', title: 'Cubits, shekels and other measures', one: 'Turn Bible measures into feet, pounds and gallons', k: 'measures weights cubit shekel talent ephah convert feet pounds money distance', act: 'measures', name: 'Biblical measures',
    what: 'Goliath’s height was “six cubits and a span” (1 Samuel 17:4). How tall is that?', where: 'Sidebar → **Words** → **Biblical measures**.',
    steps: [ { t: 'Choose the **Unit**, type how many **(1)**, and the modern sizes appear below.', img: 'measures' }, { t: '**Copy results** copies them, to paste in a note.' } ],
    tips: ['These are good estimates. Measures varied from place to place and over the years.'], see: ['word-list'] },

  { id: 'subjects', group: 'words', icon: '🗂', title: 'Study subjects', one: 'Figures of speech, prophecy, end times: words and passages, gathered', k: 'subjects topics prophecy figures parables tribulation rapture antichrist satan end times', act: 'subjects', name: 'Study subjects',
    what: 'Lists of words, passages, parables and prophecies for six subjects, each with a short explanation.', where: 'Sidebar → **Words** → **Study subjects**.',
    steps: [ { t: 'Choose a subject **(2)**, or type a word **(1)**.', img: 'subjects' }, { t: 'Tap a passage to read it, or **+** to pick it up for a note.' }, { t: '**Add** puts in a word or passage of your own.' } ],
    tips: ['Christians differ on some of these subjects. The lists are a place to begin looking, not the last word.'], see: ['colors', 'search'] },

  // ---------- Find ----------
  { id: 'search', group: 'find', icon: '🔎', title: 'Search the Bible', one: 'Find a verse from a few words you remember', k: 'search concordance find verse word phrase where does it say', act: 'search', name: 'Search',
    what: 'Type the words you remember, in any order.', where: '**Search** in the top row.',
    steps: [
      { t: 'Type your words **(1)**. **planted tree** finds the verses that have both. The line under the box says how the app read what you typed.', img: 'search' },
      { t: 'The verses are grouped by book. Tap a book **(3)** to see them, and tap a verse to go there.' },
      { t: 'To find an exact phrase, use quotation marks: **"tree of life"**. To find either of two words, put **or** between them: **vine or vineyard**.' },
      { t: 'You can type a place, too: **John 3:16**.' }
    ],
    tips: ['Endings count: **bless** also finds blessed and blesseth. Put a word in quotation marks for that exact word only.', 'Numbers work: **40** finds “forty”, and **70** finds “threescore and ten”.', 'If you type a word that is not in the King James Bible, the app suggests the words it uses instead.', '**How to search (2)** shows more examples.'], see: ['focused-search', 'study-index', 'crossrefs'] },

  { id: 'focused-search', group: 'find', icon: '🎯', title: 'Focused search', one: 'Search while keeping one verse in front of you', k: 'focused narrow anchor compare verse search', act: 'focused', name: 'Focused search',
    what: 'Keeps the verse you are working on at the top while you look through results, so you can compare them.', where: 'Sidebar → **Find** → **Focused search**.',
    steps: [ { t: 'Type a word or phrase **(1)**. In the box beside it, type the verse you want to keep in view, such as **Ps 1:3**. Then tap **Search**.', img: 'focused' }, { t: 'Tap a result to see it under **Selected**, right below your verse.' }, { t: '**Minimize** puts it aside with your results kept. Open it again from the sidebar.' } ],
    tips: ['For an ordinary search, [[search]] is simpler.'], see: ['search', 'crossrefs'] },

  { id: 'study-index', group: 'find', icon: '🗃', title: 'Search what you wrote', one: 'Everything you have written about a name, a word or a place', k: 'study index my notes find what did i write search notes summaries', act: 'study-index', name: 'the Study Index', covers: ['cs-search'],
    what: 'One search through all your notes, outlines and summaries. It also counts the word through the whole Bible.', when: 'when you know you wrote about something but not where.', where: 'Sidebar → **Find** → **Search my study**.',
    steps: [
      { t: 'Type a name, word or subject **(1)** and tap **Find (2)**. What you wrote is listed first. Tap one to open it.', img: 'study-index' },
      { t: 'Further down, it shows the word chapter by chapter, and book by book through the Bible.' },
      { t: '**Chapter study search** looks only in your chapter studies: your verse notes, outlines and key verse answers.', img: 'cs-search', act: 'cs-search', go: 'Open Chapter study search' }
    ], tips: ['It suggests other English words for the same Hebrew or Greek word. Tap **+** to add one to the search.'], see: ['general-notes', 'search'] },

  { id: 'crossrefs', group: 'find', icon: '🔗', title: 'Cross-references', one: 'Other verses that speak of the same thing', k: 'cross references related verses tsk treasury of scripture knowledge parallel xref', act: 'crossrefs', name: 'Cross-references',
    what: 'Let Scripture explain Scripture. For each verse there is a list of others on the same matter, from the old **Treasury of Scripture Knowledge**.', where: '**Tools → Cross-refs** on a verse, or the green **X-ref** label.',
    steps: [
      { t: 'The references are grouped by the words they go with. Tap one **(1)** to go to it. **← Back** in the sidebar returns you.', img: 'crossrefs' },
      { t: 'To keep a verse in your own list, type it in the box at the bottom, such as **John 3:16**, and tap **Add Cross-ref**.' },
      { t: 'For the full list, tap **Load for** (the book’s name) at the top of a chapter. It is needed once for each book.' }
    ], tips: ['When several verses belong together in your mind, make a [[chains|chain]] of them.'], see: ['chains', 'search'] },

  // ---------- Study ----------
  { id: 'chapter-study', group: 'study', icon: '✍️', title: 'Chapter study: read it over', one: 'A section of the chapter beside everything you wrote about it', k: 'chapter study read over edit review change my writing workspace', act: 'chapter-study', name: 'Chapter study',
    what: 'The eight steps are where you write. Chapter study is where you read it over: scripture on the left, what you wrote on the right.', where: '**Chapter study** in the top row, or in the sidebar.',
    steps: [
      { t: 'Tap a letter **(1)** for a section of the chapter. Its verses are on the left, and everything you wrote about them is on the right.', img: 'chapter-study' },
      { t: 'To change something, tap **Edit (2)** or the words themselves. It opens where you wrote it, and the way back brings you here.' },
      { t: 'What is for the whole chapter comes last: the teaching point and your key words.' },
      { t: '**Read it as one page** opens the finished note, or what you have so far.' }
    ], tips: ['**All the boxes** opens the older, fuller screen: Key verse, the narrator, the chapter map, Shape and every box there is. It is in the sidebar too.', 'Nothing is asked for here. What is left to do is in [[steps]].'], see: ['steps', 'outline', 'key-verse'] },
  { id: 'all-boxes', group: 'study', icon: '📦', title: 'All the boxes', one: 'Chapter study with every box and tool', k: 'full chapter study boxes key verse narrator map still to write images summary four questions', act: 'all-boxes', name: 'All the boxes',
    what: 'The fuller screen for a chapter, for when you want more than the eight steps ask for.', where: 'Sidebar → **All the boxes**, or the button at the bottom of Chapter study.',
    steps: [
      { t: 'The menu at the top left chooses what you see: **Verses**, **Verse notes**, **Literary structure**, **Key verse** or **Images**.' },
      { t: 'The letters **A**, **B**, **A/A′** jump to that section or pair. The row of buttons under them opens Shape, Word study, Still to write, Check and Wrap up.' },
      { t: 'Choose **Literary structure** to write about each section. Every section has the same five questions, starting with **Main point**. Answer the ones that help **(1)**. You may leave the rest empty.', img: 'cs-struct' },
      { t: 'Not sure what is next? Tap **Still to write**. **Go › (1)** takes you to the box, and a button brings you back to the list. **Written — review (2)** shows what you have done.', img: 'still' }
    ], tips: ['What you type saves by itself.', '**–** puts it aside.'], see: ['chapter-study', 'key-verse', 'shape-idea'] },

  { id: 'repeats', group: 'study', icon: '🔁', title: 'Repeats', one: 'The words the writer uses again and again', k: 'repeats repeated words phrases count lens frequency', act: 'repeats', name: 'Repeats',
    what: 'Writers repeat the words that matter to them. Repeats counts them for you and shows where they fall.', when: 'first, before you divide the chapter into sections.', where: 'Sidebar → **Study this chapter** → **Repeats**.',
    steps: [
      { t: 'Tap a word **(1)** to light it up in the chapter. You can light up to four, each in its own color. This is called the **lens**, and it marks nothing permanently.', img: 'repeats' },
      { t: 'Look at where the word falls. Near the start and the end? It may frame the chapter. In two sections only? They may be a pair. Again and again in one place? That may be one section.' },
      { t: 'Tap **＋ Keep (2)** to keep a word for your [[word-study]].' },
      { t: '**Hebrew / Greek** counts the original words instead of the English ones. **Phrases** finds groups of words.' }
    ], tips: ['Everyday words are left out of the list.'], see: ['outline', 'word-study', 'interlinear'] },

  { id: 'outline-by-hand', group: 'study', icon: '✏️', title: 'Find the outline yourself, without AI', one: 'From the chapter’s own words, one step at a time, with Psalm 1 worked out', k: 'outline literary structure by hand myself own no ai without ai manual pencil paper chiasm how to find sections pairs method divide chapter',
    what: 'You do not need AI for an outline. Everything it rests on is in the chapter: the words the writer uses again, and where they stand. This page finds the outline of Psalm 1 that way, so you can do the same with any chapter. Paper and a few colored pencils work just as well as the screen.',
    when: 'you would rather find it yourself, or you want to test an outline that someone else made.',
    steps: [
      { t: '**Read it.** Listen to the chapter or read it, two or three times. Write nothing yet. Ask only: who is in it, and what happens?', act: 'listen', go: 'Listen to this chapter' },
      { t: '**See what returns.** Look for words and phrases the writer uses again. **Repeats** lists them with their verses. Tap a word **(1)** to light it up in the chapter. In Psalm 1, “ungodly” is in verses 1, 4, 5 and 6, and “sinners” is in verses 1 and 5.', img: 'repeats', act: 'repeats', go: 'Open Repeats' },
      { t: '**Draw the lines.** A new part begins where something changes: who is speaking, the place, the time, or what it is about. Words such as “Then”, “Now”, “Therefore” and “And it came to pass” often stand there. Psalm 1 has four parts: the man who is blessed (verses 1 and 2), what he is like (3), what the ungodly are like (4), and how both ways end (5 and 6).' },
      { t: '**Lay the first part beside the last.** Which words stand in both? In Psalm 1, “ungodly”, “sinners” and “way” are in verse 1, and all three return in verses 5 and 6. So the last part answers the first. Write **A** beside the first and **A′** beside the last.', img: 'outline-marks' },
      { t: '**Go inward.** Do the same with the second part and the one before the last. In Psalm 1 the blessed man is “like a tree” (verse 3), and the ungodly are “like the chaff” (verse 4). The word “like” is in both, and the two are opposites. They are **B** and **B′**. Go on this way until you reach the middle.' },
      { t: '**Look at the middle.** Is one part left there by itself? Call it **X**. Is none left, as in Psalm 1? Then the chapter has no center, and that is fine.' },
      { t: '**No match from the outside in?** Try the same order: does the fourth part answer the first, the fifth the second, and the sixth the third? That is A B C, then A′ B′ C′. If that does not fit either, call the parts A, B, C and D, with no ′ at all. A chapter need not have pairs, and you can study it just as well.' },
      { t: '**Test every pair.** Say which words tie the two together, and in which verses. They should be the writer’s own words, or a plain likeness or opposite in the text. If you cannot show them, take the ′ away. Then see that every verse is in one part, and only one.' },
      { t: '**Write it down.** Open Structure and type one line for each part **(1)**: the letter, its verses, and a few words from the text. Then tap **Save outline (2)**.', img: 'outline', act: 'edit-structure', go: 'Open Structure' },
      { t: '**Look at it once more.** **Shape** sets each part beside its partner. Read each pair again. If the verses show you something better, change the outline. You can do that at any time.', img: 'shape', act: 'structure-shape', go: 'Open Shape' }
    ],
    tips: ['Begin with a short chapter. Three to seven parts are enough for most: a few pairs you can show are better than many you must explain.', 'Does a verse belong half to one part and half to the next? Write **6a** for its first half and **6b** for the rest.', 'A list of names or of builders may be tied by its places and by the people who return in it.', 'Two careful readers can divide a chapter differently. An outline is a help for reading. It is not scripture.', 'No step of a study needs AI. Where you see 💬, or **Copy AI prompt**, you can leave it alone.'],
    links: [['studies/index.html', 'See finished studies, each with its outline']], see: ['shape-idea', 'repeats', 'outline', 'shape'] },

  { id: 'outline', group: 'study', icon: '📝', title: 'Make an outline (Structure)', one: 'Divide the chapter into sections', k: 'structure outline sections add edit ai prompt divide chapter', act: 'edit-structure', name: 'Structure',
    what: 'The outline is the backbone of the study. Shape, Word study and the writing boxes all follow it.', where: '**Add structure** above the chapter, or Sidebar → **Structure (add / edit)**.',
    steps: [
      { t: 'Type one line for each section **(1)**: the letter, then its verses, then a few words from the text. For example: **B 3 “like a tree planted by the rivers of water”**. Then tap **Save outline (2)**.', img: 'outline' },
      { t: 'For the section that answers B, type **B′**. If your keyboard has no ′ use an ordinary apostrophe: **B\'**. Type **X** for a section alone in the center.' },
      { t: 'The letters then appear beside the verses, and in the sidebar under **Show only one section**, where a tap shows only that section.' },
      { t: 'To change it, open Structure again and tap **Edit**.' }
    ],
    tips: ['Not sure how to divide the chapter? [[outline-by-hand]] shows how, one step at a time.', 'Would you like a suggestion instead? **Copy AI prompt** copies a request about this chapter. Paste it into an AI assistant you use, then paste its answer here. Test it against the text: such answers can be wrong.', 'New to this? Read [[shape-idea]].'], see: ['outline-by-hand', 'shape-idea', 'repeats', 'shape'] },

  { id: 'shape', group: 'study', icon: '🪜', title: 'Shape', one: 'See the chapter as pairs, and read each pair side by side', k: 'shape ladder pairs chiasm outline picture compare', act: 'structure-shape', name: 'Shape',
    what: 'Shape draws your outline like steps going in and coming out again. Partners have the same indent.', where: 'Sidebar → **Shape**, or the **Shape** button above the chapter.',
    steps: [
      { t: 'Tap a section **(1)** to open it beside its partner.', img: 'shape' },
      { t: 'You see what you have written for the pair, and what is missing. Tap **not yet — write it › (1)** and you are taken to the box. **← Back to Shape** returns you.', img: 'shape-pair' },
      { t: 'Below that are the words both sections share, and their verses side by side. Tap a word to mark it in both.' },
      { t: '**Save as picture** makes an image of the shape, to print or to send to someone.' }
    ], tips: ['It needs an outline first. See [[outline]].', '**Balanced** means that every section has its partner and no verse is left out.'], see: ['outline', 'word-study', 'teaching-point'] },

  { id: 'word-study', group: 'study', icon: '🔑', title: 'Word study', one: 'Choose the words that carry the chapter, and say why', k: 'word study key words why it matters tag frame echo contrast', act: 'word-study', name: 'Word study',
    what: 'A few words usually carry a chapter. Word study helps you find them, and gives you a place to write why each one matters.', where: 'Sidebar → **Word study**.',
    steps: [
      { t: 'Under **🔑 Finding key words** the app lists words and gives its reasons: in both sister sections, opens and closes the chapter, repeated. Tap **🔑 Key (1)** to keep one or **Skip (2)** to set it aside.', img: 'word-study' },
      { t: 'Tap a word you kept to open it. You see it in its verses, with a box for each section. Write why it matters there **(1)**.', img: 'word-note' },
      { t: 'Beside each box is the Hebrew or Greek word behind it there, with **＋ meaning**. Tap it, then tap the meaning that fits. It is written in the box right below.' },
      { t: 'You can add your own with **Add words**, or tap a word listed under a pair.' }
    ], tips: ['Three to five key words are plenty.', 'A **tag** is a short label: **Frame** (opens and closes something), **Echo** (the partner says it again), **Contrast** (the partner says the opposite) or **Key word**.'], see: ['repeats', 'interlinear', 'dictionary'] },

  { id: 'key-verse', group: 'study', icon: '⭐', title: 'Key verse and chapter summary', one: 'Four questions that sum up a chapter', k: 'key verse summary four questions chapter summary before after unresolved', act: 'notes', name: 'Key verse summary',
    what: 'Which verse is the hinge of the chapter? What came before it, and after it? What is left open? Answer these four and you have a summary.', when: 'on its own, for a shorter study, or as part of a full one.', where: 'Sidebar → **Key verse summary**.',
    steps: [ { t: 'Write your answer under each question **(1)**.', img: 'key-verse' }, { t: 'Tap **Save chapter summary** at the end.' } ],
    tips: ['Your chapter summaries are gathered, in order, in the [[book-study|book summary]].'], see: ['book-study', 'teaching-point'] },

  { id: 'teaching-point', group: 'study', icon: '🎯', title: 'Teaching point', one: 'What scripture says, then what we learn from it', k: 'teaching point main idea one sentence chapter point application', act: 'chapter-points', name: 'Chapter points',
    what: 'This is what the whole study leads to. Many lessons can be drawn from a chapter, but look for the one its writer was making.', where: '**Teaching point** in the steps at the top of the sidebar.',
    steps: [
      { t: 'First say what scripture says **(1)**, with the verses. What you found in Sections stands on the left: **＋ Use it** puts one in the box.', img: 'teaching-point' },
      { t: 'Tap **Verses** on the left for the verses of the chapter. First are those with your words, or words like them; then all of them. **Quote it** puts one in your box with its reference, where your cursor is. **Reference only** puts in just the reference. Select a few words first to quote only those. Whether a verse supports your point is yours to say.', img: 'teaching-verses' },
      { t: 'Then say what we learn from it **(2)**: the lesson, in your own words. Say only what those verses support.' },
      { t: 'If you like, tap **Everything you wrote, with the verses**. **📌 The chapter’s point, in 2 sentences** is there too: what the writer is showing, and where the chapter shows it.' },
      { t: '**Chapter points**, in the sidebar, gathers what you learned from every chapter, in order. It opens on the book you are in: read them in a row before you begin the next chapter, and you hear the story of the book. **What scripture says** opens the verses you gave for it.', img: 'chapter-points' }
    ], tips: ['Does the center say the same? Does the first pair support it? If not, look again at the lesson.'], see: ['wrap-up', 'key-verse', 'book-study'] },

  { id: 'check', group: 'study', icon: '✅', title: 'Check your writing', one: 'Catches wrong verses, unfinished sentences and typing slips', k: 'check proofread spelling mistakes verses quotation wrong reference grammar', act: 'check-writing', name: 'Check your writing', covers: ['spell-help', 'not-kjv'],
    what: 'It reads all you wrote for the chapter and compares every verse you named with the Bible text.', where: 'Step **6** in the sidebar, or Sidebar → **Check your writing**.',
    steps: [
      { t: 'Each finding shows your sentence and what is wrong. Here a verse number is one off. You see the verse you named, and the one that has the words.', img: 'check' },
      { t: '**✓ Fix it here** puts it right in one tap, when the app is sure. **Fix it in its box** takes you there to change it yourself.' },
      { t: 'If you are right and the app is wrong, say so with **It is right**. You have the last word. Under **Optional** are small things you can leave as they are.' },
      { t: 'When nothing is left here, step 6 has its ✓. In **All the boxes** the button says **✓ Spelling**, and a green **✓ Checked** when Claude has also read what you wrote for its meaning, and you decided each correction. Change your writing, and what you changed is to be checked again.' }
    ], tips: ['**Verses that are not the KJV** (type “not the KJV” in Find a tool) looks through everything you wrote, in every chapter, for verses copied from another translation, and shows the KJV beside each. Nothing changes until you tap.', 'Not sure of a box, or stuck on an empty one? **💬 Ask Claude** at its corner copies what the box asks, its verses and what you wrote, and opens Claude to paste it into. You get your words back corrected, or a first draft. Read it against the verses before you keep it.', 'While you write, mistakes show under the box once the sentence is finished, each with its fix. **✓ Check writing** at the corner lists all of them for that box.', 'Under **✓ Check writing**, **Does it say more than the verses do?** copies the box and its verses with a question, and opens Claude to paste it into.', '**Spelling help** in the sidebar, under **Display**, turns the spelling suggestions on or off.', 'It cannot tell whether your thought is true to the passage. For that, tap 💬 **Read it all for meaning, with Claude**. Everything you wrote for the chapter is copied, you paste it into Claude, and paste the answer back. Then you decide each correction, with its reason and verse. Claude can be wrong, so read the verse first.'], see: ['wrap-up', 'chapter-study'] },

  { id: 'wrap-up', group: 'study', icon: '🏁', title: 'Wrap up: finish a chapter', one: 'Turn all you wrote into one finished note', k: 'wrap up finish save general note whole document complete', act: 'steps', name: 'Step by step',
    what: 'Wrap up gathers what you wrote into one document, ready to keep, print or share.', where: 'Step **8** in the sidebar.',
    steps: [
      { t: 'At the top is what is not done, if anything, with a button to go there. You can go on without it.', img: 'wrap' },
      { t: 'Give it a title of a few words. **Read it over before you save it** shows the note just as it will be saved. **✏️ Edit** beside a part takes you to its box and back.' },
      { t: 'The line at the bottom says when the check is done. Tap **✅ Save and finish**. It is now in [[general-notes]]. From there you can read it as one page, print it, or start the next chapter.' }
    ], tips: ['**Open the whole document** gives you the note on one page, to edit as a whole. Older versions are kept there.', 'You can come back later, add more, and wrap up again.'], see: ['general-notes', 'print', 'backups'] },

  { id: 'commentary', group: 'study', icon: '📰', title: 'Read your study as one page', one: 'All you wrote about the chapter, in order, to read or hear', k: 'commentary my own read answers page listen print story', act: 'commentary', name: 'my Commentary',
    what: 'In this app **Commentary** is yours: what you wrote about the sections, set out as a page. For what scholars wrote, see [[research]].', where: 'Sidebar → **Commentary**.',
    steps: [ { t: '**▶ Listen (1)** reads it to you. Hearing your own words is a good way to catch what is not clear. **Print (2)** and **Copy (3)** do what they say.', img: 'commentary' }, { t: '**Pairs** sets partners together. **Story** follows the order of the verses.' }, { t: '**Edit** beside a section lets you change it.' } ],
    tips: ['It opens once you have written about a section in [[chapter-study]].'], see: ['chapter-study', 'research', 'print'] },

  { id: 'book-study', group: 'study', icon: '📘', title: 'Study a whole book', one: 'Its summary, and how its chapters fit together', k: 'book summary structure overview whole book key chapter', act: 'book-summary', name: 'Book summary', covers: ['book-structure'],
    what: 'When you have done several chapters of a book, step back and look at the whole.',
    steps: [
      { t: '**Book summary** lists your chapter summaries in order, then asks five questions about the book. Write under each **(1)**.', img: 'book-summary' },
      { t: '**Book structure** shows which chapters have an outline. You can also write an outline of the whole book there.', img: 'book-structure', act: 'book-structure', go: 'Open Book structure' }
    ], tips: ['**Copy book AI prompt (1)** gathers your own outlines into a request for an AI assistant, if you want a suggestion. Test what it says against the text.'], see: ['key-verse', 'teaching-point'] },

  { id: 'study-time', group: 'study', icon: '⏱', title: 'Clock, study time, timer and alarm', one: 'The bar across the top of the screen', k: 'clock time timer alarm study time stopwatch reminder',
    what: 'The bar stays on top whatever you open, so you always see the time and how long you have studied.',
    steps: [
      { t: '**Study time (1)** counts the time you spend on a chapter. Tap the green **▶** to start. If you forget, the app reminds you. When you stop studying, it pauses by itself.' , img: 'clock' },
      { t: 'To change either one, tap the **chapter name (1)**. **Remind me to start** and **Pause when I stop** each have **Off** and a choice of minutes. Tap a number to turn it on again. The same two are in Settings.' },
      { t: '**Timer (2)** counts down the minutes you choose.' },
      { t: '**Alarm (3)** rings at a set time and shows what you typed, such as “Lunch with Mary”.' }
    ], tips: ['The app must be open for the timer and the alarm to ring.', '**Don’t ask again** on the reminder turns it off. To turn it on again, tap the **chapter name** in the top bar and choose the minutes.'], see: ['chapter-study'] },

  // ---------- Helps ----------
  { id: 'research', group: 'helps', icon: '🎓', title: 'Commentaries and Bible helps', one: 'Adam Clarke, Jamieson-Fausset-Brown and Tyndale, for the chapter you are on', k: 'research commentary scholars clarke jfb jamieson tyndale people prophecy theme study helps', act: 'research', name: 'Research',
    what: 'What others have written about the chapter. A good rule: write your own notes first, then see what they say.', where: '**Research** in the top row.',
    steps: [
      { t: 'Choose a commentary: **Clarke (1)**, **JFB (2)** or **Tyndale (3)**. It needs internet the first time you open a chapter. After that, the chapter is kept on your device.', img: 'research-tabs' },
      { t: '**Places (4)** shows the towns and lands in the chapter on a map. **People (5)** lists who is named in it.' },
      { t: '**Theme** follows an idea through the Bible. Type one word for it, such as **way**, and tap **Scan KJV (1)**. Tap a verse in the list to read it there.', img: 'theme' },
      { t: '**Prophecy** has a link to a free list of prophecies about the Messiah, on another website.' }
    ], tips: ['Clarke wrote around 1820 and JFB in 1871. Tyndale’s notes are modern and short.', 'Commentators disagree at times. Weigh them by the text.'], see: ['context', 'maps', 'commentary'] },

  { id: 'context', group: 'helps', icon: '🏛', title: 'Context', one: 'What the book is about, in a few lines', k: 'context background purpose themes book overview who when', act: 'context', name: 'Context',
    what: 'A short page on why the book was written and its main themes. It needs no internet.', when: 'before you begin a book you do not know well.', where: '**Context** in the top row.',
    steps: [ { t: 'Open it on any chapter. It tells you the book’s purpose, its themes, and where the chapter sits.', img: 'context' } ],
    tips: ['Genesis also has an outline of each chapter. The other books have the overview only.'], see: ['research', 'book-study'] },

  { id: 'maps', group: 'helps', icon: '🌍', title: 'Maps and journeys', one: 'See the places in a chapter, and trace a journey', k: 'map places route journey travel distance geography city miles', act: 'new-route', name: 'a new map', covers: ['places'],
    what: 'See where things happened, how far apart, and draw the way someone went. Maps need the internet.', where: '**Tools → Places** on a verse, or Sidebar → **Maps**.',
    steps: [
      { t: 'For the places in your chapter, tap **Tools** on any verse, then **Places**. Tap a name to see it on the map.' },
      { t: 'To draw a journey, open **New route map**. The buttons are along the bottom of the map.', img: 'map' },
      { t: 'Tap **Add place (1)**. Add the place they set out from first, then each stop in order. Tap a name from the chapter, or type one.' },
      { t: '**Distances (3)** shows the miles between stops. **New route (2)** begins a second journey on the same map. **Save image (4)** makes a picture you can put in a note.' }
    ], tips: ['Distances are in a straight line. The road was longer.', 'Some places are not known for certain. The map shows the usual or the proposed site.', '**Minimize** keeps the map while you read. **Places / Map** in the sidebar brings it back.'], see: ['research', 'measures'] },

  // ---------- Notes ----------
  { id: 'verse-notes', group: 'notes', icon: '🗒', title: 'Write a note on a verse', one: 'The simplest way to begin', k: 'verse notes note comment write image picture shared', act: 'verse-notes', name: 'my Verse notes',
    what: 'A note stays with its verse, and the verse shows a **Note** label from then on.', where: '**Tools → Note** on a verse.',
    steps: [
      { t: 'Tap **Tools** on the verse, then **Note**.', img: 'verse-tools' },
      { t: 'The verse is at the top. Write one key point in the box **(1)**: what happened, who, where and why, as far as the verse says. It saves by itself. Tap a word in the verse for its meaning, or select words to color them. **Also in this chapter**, under the box, names words of the verse that come up again: tap one to read those verses there, with the word marked in both. Go on to the next verse with the button below, or tap **Done**.', img: 'verse-note' },
      { t: 'To see all your verse notes for a chapter, open **Verse notes** in the sidebar. You can read, print or copy them there.' }
    ], tips: ['Write a question, then the words of Scripture that answer it in quotation marks: your question is underlined by itself, so each answer is easy to find.', 'Pictures, linked verses, the range and printing are under **More for this note**.', 'One note can belong to several verses. Under **Linked verses**, type the others.', '**Add image** puts a picture in the note.'], see: ['collect', 'general-notes', 'chapter-study'] },

  { id: 'collect', group: 'notes', icon: '📋', title: 'Put verses into a note', one: 'Pick up verses as you read, then drop them where you write', k: 'collect insert verses quote copy paste clipboard gold tab', 
    what: 'You need never type out a verse. Pick up as many as you like, then put them all in at once.',
    steps: [
      { t: 'Tap **+ Collect (1)** on each verse you want. A gold tab **(2)** at the edge of the screen counts them.', img: 'collect' },
      { t: 'Go to the note you are writing, and tap where the verses should go.' },
      { t: 'Tap the gold tab. Choose how you want them, then tap **Insert ticked verses**. The tab shows only while you have verses collected.' }
    ], tips: ['**+ Collect** is also in search results, cross-references and the word card.', 'Collected verses wait for you, even after you close the app.'], see: ['verse-notes', 'general-notes', 'chains'] },

  { id: 'find-verses', group: 'notes', icon: '🔎', title: 'Find scripture on a subject, or for what you wrote', one: 'Ask in your own words and find the verses', act: 'find-verses', name: 'Find verses', k: 'find verses subject topic question commentary support quoted new testament fulfilled reference insert proof ask ai',
    what: 'You need not know what to search for. Give the app your own sentence, and it finds verses for each thought in it, and where the rest of Scripture quotes the chapter. Or ask about a subject, like “prayer for those you don’t know”.', where: 'Sidebar → **Find verses**. Also **🔎 Find verses**, at the corner of the box you are writing in, and under a General note.',
    steps: [
      { t: 'To look up a subject, open **Find verses** in the sidebar, type it in your own words and tap **🔎 Find**. Topics that fit come first, each with its verses, then the verses that have your words. **+ Collect** keeps a verse for a note; **Open** goes to it.', act: 'find-verses', go: 'Open Find verses' },
      { t: 'For your own writing: write your sentence. Tap where the verses should go, then tap **🔎 Find verses**. To look for one part only, select it first.' },
      { t: 'Read what it found. The words that match are marked, and a line says where the verse comes from.' },
      { t: 'Tap **✍️ Reference** to put in the reference, or **✍️ With the verse** for its words too. References go together in one pair of brackets.' },
      { t: 'Know the verse already? Type it in the box at the top, like Acts 10:43, and tap **🔎 Find**.' },
      { t: 'For harder questions tap **📋 Copy to ask an AI** and paste it into any AI. Paste its answer in the box at the top and tap **🔎 Find**: each verse it names is shown as the KJV has it.' }
    ], tips: ['It matches words and cross-references. It cannot tell whether a verse means what you mean, so read each one first.'], see: ['collect', 'teaching-point', 'check'] },

  { id: 'general-notes', group: 'notes', icon: '📓', title: 'General notes', one: 'Your notebook: finished studies and anything else', k: 'general notes notebook category coverage grid finished studies overview', act: 'general-notes', name: 'General notes',
    what: 'These notes are not tied to one verse. Your finished chapter studies are kept here, along with anything else you write: a person, a theme, a question.', where: 'Sidebar → **My notes & marks** → **General notes**.',
    steps: [
      { t: 'Find a note by typing in the box **(1)**, or by choosing a **Category** or a **Book**. Tap a note to read it.', img: 'general-notes' },
      { t: 'Tap **New note (2)**. Give it a title **(1)** and a category, and write. **Insert verses (2)** puts in verses you collected. Tap **Save (3)**.', img: 'new-note' },
      { t: '**Coverage grid (3 in the first picture)** shows, book by book, which chapters you have studied. **Next missing chapter** goes to the next one that has nothing yet.', img: 'coverage' }
    ], tips: ['Your chapter is shown beside the note as you write, so you can copy from it. **Hide reference** gives you more room.', '**Kings of Israel and Judah** is a note the app put there for you, with dates and reigns. Change it or delete it, as you like.'], see: ['wrap-up', 'study-index', 'print'] },

  { id: 'colors', group: 'notes', icon: '🎨', title: 'Color words in a verse', one: 'Fourteen colors, each with a meaning', k: 'color highlight mark paint underline review tray colours', act: 'colors', name: 'the Color Index', covers: ['review'],
    what: 'Each color stands for something: what Jesus said, figures of speech, prophecy, words to look up. Used the same way every time, colors let you see a theme at a glance.', where: '**Tools → Color** on a verse.',
    steps: [
      { t: 'Tap **Tools**, then **Color**. Press and drag across the words you want, then tap a color **(1)**. Go on to more words if you like, then tap **Done (2)**.', img: 'color-tray' },
      { t: '**Colors** in the top row shows what each color means. **Show all (1)** lists every verse you marked with it.', img: 'colors' },
      { t: '**Review by color** gathers them by book. Choose the color **(1)**, then tap a book.', img: 'review', act: 'review', go: 'Open Review by color' }
    ], tips: ['To take a color off, tap the color’s name under the verse, then **Unpaint this span**. In the color tray, **Clear verse** takes off all of them.', 'Not sure what to mark? Tap the verse number and the app suggests. Nothing is saved until you tap **Keep**.'], see: ['subjects', 'verse-tools'] },

  { id: 'chains', group: 'notes', icon: '⛓', title: 'Chains: your own lists of verses', one: 'Verses on one theme, to read, hear or teach from', k: 'chain list topical series verses theme teach', act: 'chains', name: 'Chains',
    what: 'A chain is a list of verses that belong together, such as “trees and fruit” from Genesis to Revelation. You can walk through it one verse at a time.', where: 'Sidebar → **My notes & marks** → **Chains**.',
    steps: [
      { t: 'Tap **+ New (3)**. Give it a title, add the verses, and say why they belong together. Then save it.', img: 'chains' },
      { t: '**▶ Listen (1)** reads them all. **Step through (2)** takes you to each verse in its chapter, and **Next** goes on to the one after.', img: 'chain-step' },
      { t: 'To add the verse you are reading to a chain, tap **Tools**, then **Chains**.' }
    ], tips: ['**⋯** has more: edit it, copy it, or **Pin to top**.', 'Your [[anchor|Study trail]] can be saved as a chain.'], see: ['crossrefs', 'collect', 'listen'] },

  // ---------- Keep ----------
  { id: 'backups', group: 'keep', icon: '💾', title: 'Backups: keep your study safe', one: 'Please read this one. Your writing is only on this device', k: 'backup save restore export import lost new computer move transfer device automatic folder', act: 'export', name: 'Backups',
    what: 'Nothing you write is sent anywhere. That keeps it private, but if this device is lost, or the browser’s data is cleared, your work goes with it. A backup is one file with everything in it.', when: 'at least once a week, and after any long day of writing.', where: '**Menu → Backups**.',
    steps: [
      { t: 'Tap **💾 Back up now (1)**. A file is saved in your Downloads. Copy it to a second place too, such as a memory stick or your own cloud folder.', img: 'backup' },
      { t: 'In Chrome or Edge on a computer or Chromebook, tap **Choose a folder (2)** once. The app then makes a backup there by itself each day you study.' },
      { t: 'To put a study back, or move it to a new device: open the app there, go to **Backups**, tap **Restore from a backup (3)**, and choose the file.' }
    ], tips: ['Restoring puts the backup’s notes over notes for the same place on that device. If you have written on both, back up both first.', 'Never clear “site data” or “cookies and site data” for this app without a backup.', 'The file holds all your private notes. Take care whom you send it to.'], see: ['print', 'update'] },

  { id: 'print', group: 'keep', icon: '🖨', title: 'Print, copy and share', one: 'On paper, or into an email or document', k: 'print copy paper pdf share email send facebook', act: 'print-copy', name: 'Print or copy',
    what: 'You can print or copy the chapter, your notes on it, your commentary or your summaries.', where: 'Sidebar → **Save & share** → **Print or copy**.',
    steps: [ { t: 'Choose what you want. **Print** opens your printer’s window. **Copy** lets you paste it into an email or a document.', img: 'print' }, { t: 'For a finished study, open it in [[general-notes]] and use **Print** or **Copy** there.' }, { t: 'To make a PDF, choose **Print**, then **Save as PDF** in place of a printer.' } ],
    tips: ['Sending a **backup** file shares everything you have written. To share one study, copy or print it instead.'], see: ['general-notes', 'shape', 'backups'] },

  // ---------- The app ----------
  { id: 'text-size', group: 'app', icon: '🔠', title: 'Bigger letters, easier reading', one: 'Letter size, line spacing, contrast and full screen', k: 'font size bigger larger smaller letters text zoom contrast eyes settings full screen', act: 'font-up', name: 'larger text', covers: ['font-down', 'fullscreen', 'show-controls'],
    what: 'Set the page so that your eyes are comfortable. The app remembers it.',
    steps: [
      { t: 'Tap **A+** in the top row for larger letters and **A−** for smaller. Tap more than once.' },
      { t: '**Menu → Settings** has the letter size **(1)**, the space between lines, and **High contrast (2)**.', img: 'settings' },
      { t: '**⛶** uses the whole screen. Press **Esc**, or tap it again, to leave.', act: 'fullscreen', go: 'Full screen' }
    ], tips: ['To make everything larger, buttons too, use your browser’s own zoom: hold **Ctrl** and press **+** (**⌘** and **+** on a Mac).', 'In this guide, tap a picture to see it bigger.'], see: ['phone', 'find-your-way'] },

  { id: 'update', group: 'app', icon: '🔄', title: 'Updates, and when something goes wrong', one: 'What to try, in order', k: 'update version problem broken stuck help refresh error offline internet clear markers', act: 'menu', name: 'the Menu', covers: ['clear-markers'],
    what: 'Updates change the app and leave your study alone.',
    steps: [
      { t: 'The app looks for a new version when it opens. To look yourself: **Menu → Check for update**.' },
      { t: 'If something looks wrong, close the app and open it again. That settles most things.' },
      { t: 'Still wrong? Make a backup first. Then **Menu → If something is wrong → Get the app’s files again**. Your study is not touched.' },
      { t: 'If a book is missing, use **Menu → Load files**, and load the missing Old or New Testament books.' }
    ], tips: ['Without internet you can still read, search, write and use the dictionaries. You need it for commentaries you have not opened before, maps, updates, and downloading a voice.', '**Clear markers** in the sidebar, under **Display**, clears the small buttons left by windows you put aside.', 'What stays on your device, and what uses the internet, is in **Menu → About, privacy and terms**.'], see: ['backups', 'find-your-way'] }
];
