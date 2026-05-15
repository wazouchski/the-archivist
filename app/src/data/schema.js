/**
 * Database schema for The Archivist
 * Uses sql.js (SQLite in the browser)
 */

export const CREATE_DOCUMENTS_TABLE = `
  CREATE TABLE IF NOT EXISTS documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    path TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    indexed_content TEXT,
    html_content TEXT,
    is_user_authored INTEGER DEFAULT 0,
    embedded_at TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );
`;

// Migrations for databases created before the new columns existed.
// SQLite ignores ADD COLUMN if the column already exists? No — it errors.
// We swallow the error at runtime; see database.js applyMigrations().
export const MIGRATIONS_DOCUMENTS = [
  "ALTER TABLE documents ADD COLUMN is_user_authored INTEGER DEFAULT 0",
  "ALTER TABLE documents ADD COLUMN embedded_at TEXT"
];

export const CREATE_CHUNKS_TABLE = `
  CREATE TABLE IF NOT EXISTS chunks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    document_id INTEGER NOT NULL,
    chunk_index INTEGER NOT NULL,
    text TEXT NOT NULL,
    title TEXT,
    path TEXT,
    category TEXT,
    is_user_authored INTEGER DEFAULT 0,
    embedding BLOB NOT NULL,
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
  );
`;

export const CREATE_METADATA_TABLE = `
  CREATE TABLE IF NOT EXISTS metadata (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    document_id INTEGER NOT NULL,
    key TEXT NOT NULL,
    value TEXT,
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
  );
`;

export const CREATE_ARCHIVE_METADATA_TABLE = `
  CREATE TABLE IF NOT EXISTS archive_metadata (
    key TEXT PRIMARY KEY,
    value TEXT
  );
`;

// User-defined rooms — the seeker can carve out her own corners of the
// Citadel and pour in her own reference material (dropped files, notes,
// fragments). The slug becomes the category-code suffix (paths under
// /usr/<slug>/) so existing query paths still work. Built-in rooms from
// sacred-texts.com use simple codes like "hin"; user rooms use the
// "usr/<slug>" namespace consistently.
export const CREATE_USER_ROOMS_TABLE = `
  CREATE TABLE IF NOT EXISTS user_rooms (
    slug TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    glyph TEXT,
    mood TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
`;

// Bookmarks — the seeker's "books on the desk". One row per saved
// document. PK is document_id so a book can only sit on the desk once;
// adding it again just updates the note + timestamp. ON DELETE CASCADE
// keeps the desk clean if the underlying doc is ever removed.
export const CREATE_BOOKMARKS_TABLE = `
  CREATE TABLE IF NOT EXISTS bookmarks (
    document_id INTEGER PRIMARY KEY,
    added_at TEXT DEFAULT (datetime('now')),
    last_opened_at TEXT,
    note TEXT,
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
  );
`;

export const CREATE_INDEXES = `
  CREATE INDEX IF NOT EXISTS idx_documents_category ON documents(category);
  CREATE INDEX IF NOT EXISTS idx_documents_path ON documents(path);
  CREATE INDEX IF NOT EXISTS idx_documents_user ON documents(is_user_authored);
  CREATE INDEX IF NOT EXISTS idx_metadata_document_id ON metadata(document_id);
  CREATE INDEX IF NOT EXISTS idx_metadata_key ON metadata(key);
  CREATE INDEX IF NOT EXISTS idx_chunks_category ON chunks(category);
  CREATE INDEX IF NOT EXISTS idx_chunks_doc ON chunks(document_id);
  CREATE INDEX IF NOT EXISTS idx_chunks_user ON chunks(is_user_authored);
`;

export const SEED_DATA = [
  {
    title: "The Rig Veda - Hymn I",
    path: "/hin/rigveda/rv01001",
    category: "hin",
    indexed_content: "I Pray to Agni, the household priest who is the god of the sacrifice, the one who chants and invokes and brings most treasure. Agni deserved the prayers of the ancient sages, and of those of the present too; he will bring the gods here.",
    html_content: "<h1>Rig Veda, Book 1, Hymn 1</h1><h2>Hymn to Agni</h2><p>I pray to Agni, the household priest who is the god of the sacrifice, the one who chants and invokes and brings most treasure.</p><p>Agni deserved the prayers of the ancient sages, and of those of the present too; he will bring the gods here.</p><p>Through Agni one may win wealth, and growth from day to day, glorious and most abounding in heroic sons.</p><p>Agni, the sacrificial ritual that you encompass on every side — only that one goes to the gods.</p><p>Agni, the priest with the sharp sight of a poet, the true and most brilliant, the god will come with the gods.</p>"
  },
  {
    title: "The Dhammapada - Chapter 1: Twin Verses",
    path: "/bud/dhammapada/dhp01",
    category: "bud",
    indexed_content: "All that we are is the result of what we have thought: it is founded on our thoughts, it is made up of our thoughts. If a man speaks or acts with an evil thought, pain follows him, as the wheel follows the foot of the ox that draws the carriage.",
    html_content: "<h1>The Dhammapada</h1><h2>Chapter 1: Twin Verses (Yamakavagga)</h2><p>All that we are is the result of what we have thought: it is founded on our thoughts, it is made up of our thoughts. If a man speaks or acts with an evil thought, pain follows him, as the wheel follows the foot of the ox that draws the carriage.</p><p>All that we are is the result of what we have thought: it is founded on our thoughts, it is made up of our thoughts. If a man speaks or acts with a pure thought, happiness follows him, like a shadow that never leaves him.</p><p>'He abused me, he beat me, he defeated me, he robbed me' — in those who harbour such thoughts hatred will never cease.</p><p>'He abused me, he beat me, he defeated me, he robbed me' — in those who do not harbour such thoughts hatred will cease.</p>"
  },
  {
    title: "The Egyptian Book of the Dead - Plate I",
    path: "/egy/ebod/ebod01",
    category: "egy",
    indexed_content: "Here begin the chapters of coming forth by day, and of the songs of praise and glorifying, and of coming forth from and going into the glorious Khert-Neter in the beautiful Amentet. The Osiris the scribe Ani saith after his death.",
    html_content: "<h1>The Egyptian Book of the Dead</h1><h2>Plate I</h2><p>Here begin the chapters of coming forth by day, and of the songs of praise and glorifying, and of coming forth from and going into the glorious Khert-Neter in the beautiful Amentet.</p><p>The Osiris the scribe Ani saith after his death:</p><p>Homage to thee, O bull of Amentet, Thoth the king of eternity is with me. I am the great god in the boat of the Sun, I have fought for thee. I am one of those gods, those divine chiefs, who proved the truth-speaking of Osiris before his enemies on the day of the weighing of words.</p>"
  },
  {
    title: "The Emerald Tablet of Hermes",
    path: "/eso/emerald/tablet01",
    category: "eso",
    indexed_content: "True, without falsehood, certain and most true, that which is above is as that which is below, and that which is below is as that which is above, for the performance of the miracles of the One Thing. And as all things are from One, by the mediation of One, so all things have their birth from this One Thing by adaptation.",
    html_content: "<h1>The Emerald Tablet of Hermes Trismegistus</h1><p>True, without falsehood, certain and most true, that which is above is as that which is below, and that which is below is as that which is above, for the performance of the miracles of the One Thing.</p><p>And as all things are from One, by the mediation of One, so all things have their birth from this One Thing by adaptation.</p><p>The Sun is its father, the Moon its mother, the Wind carries it in its belly, its nurse is the Earth. This is the father of all perfection, or consummation of the whole world.</p><p>Its power is integrating, if it be turned into earth.</p><p>Separate the earth from the fire, the subtle from the gross, softly with great industry.</p><p>It ascends from earth to heaven and descends again to earth, and receives the power of the superiors and of the inferiors.</p>"
  },
  {
    title: "Genesis Chapter 1",
    path: "/bib/genesis/gen01",
    category: "bib",
    indexed_content: "In the beginning God created the heaven and the earth. And the earth was without form, and void; and darkness was upon the face of the deep. And the Spirit of God moved upon the face of the waters. And God said, Let there be light: and there was light.",
    html_content: "<h1>Genesis</h1><h2>Chapter 1</h2><p>In the beginning God created the heaven and the earth.</p><p>And the earth was without form, and void; and darkness was upon the face of the deep. And the Spirit of God moved upon the face of the waters.</p><p>And God said, Let there be light: and there was light.</p><p>And God saw the light, that it was good: and God divided the light from the darkness.</p><p>And God called the light Day, and the darkness he called Night. And the evening and the morning were the first day.</p>"
  },
  {
    title: "The Quran - Surah Al-Fatiha",
    path: "/isl/quran/surah001",
    category: "isl",
    indexed_content: "In the name of God, the Most Gracious, the Most Merciful. Praise be to God, Lord of all the worlds. The Most Gracious, the Most Merciful. Master of the Day of Judgment. You alone we worship, and You alone we ask for help.",
    html_content: "<h1>The Quran</h1><h2>Surah 1: Al-Fatiha (The Opening)</h2><p>In the name of God, the Most Gracious, the Most Merciful.</p><p>Praise be to God, Lord of all the worlds.</p><p>The Most Gracious, the Most Merciful.</p><p>Master of the Day of Judgment.</p><p>You alone we worship, and You alone we ask for help.</p><p>Guide us on the Straight Path,</p><p>The path of those who have received Your grace; not the path of those who have brought down wrath upon themselves, nor of those who have gone astray.</p>"
  },
  {
    title: "The Tao Te Ching - Chapter 1",
    path: "/tao/taote/ttc01",
    category: "tao",
    indexed_content: "The Tao that can be told is not the eternal Tao. The name that can be named is not the eternal name. The nameless is the beginning of heaven and earth. The named is the mother of ten thousand things.",
    html_content: "<h1>Tao Te Ching</h1><h2>Chapter 1</h2><p>The Tao that can be told is not the eternal Tao.</p><p>The name that can be named is not the eternal name.</p><p>The nameless is the beginning of heaven and earth.</p><p>The named is the mother of ten thousand things.</p><p>Ever desireless, one can see the mystery.</p><p>Ever desiring, one can see the manifestations.</p><p>These two spring from the same source but differ in name; this appears as darkness.</p><p>Darkness within darkness. The gate to all mystery.</p>"
  },
  {
    title: "The Corpus Hermeticum - Book I: Poimandres",
    path: "/gno/hermetica/ch01",
    category: "gno",
    indexed_content: "Once upon a time, when I had begun to think about the things that are, and my thoughts had soared high aloft, while my bodily senses had been put under restraint, there came to me a Being of vast and boundless magnitude.",
    html_content: "<h1>The Corpus Hermeticum</h1><h2>Book I: Poimandres, the Shepherd of Men</h2><p>Once upon a time, when I had begun to think about the things that are, and my thoughts had soared high aloft, while my bodily senses had been put under restraint by sleep — yet not such sleep as that of men weighed down by fullness of food or by bodily weariness — methought there came to me a Being of vast and boundless magnitude, who called me by my name, and said to me:</p><p>\"What wouldst thou hear and see, and what dost thou desire to learn and know?\"</p><p>I said: \"Who art thou?\"</p><p>\"I,\" said he, \"am Poimandres, the Mind of the Sovereignty.\"</p><p>I said: \"I would fain learn the things that are, and understand their nature, and get knowledge of God.\"</p>"
  }
];
