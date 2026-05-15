/**
 * The Citadel Floorplan — atmospheric names for each sacred-texts.com
 * category. The Archive isn't a database with tables; it's a *building*
 * with rooms. The Archivist refers to these by name when navigating,
 * and the UI surfaces them in the browse / reader headers.
 *
 * Mapping was chosen for evocation, not literal accuracy. Edit freely
 * to suit her aesthetic.
 */

export const ROOMS = {
  hin:    { name: 'The Hall of the Vedas',      glyph: '🕉️', mood: 'incense and chant' },
  bud:    { name: 'The Lotus Hall',             glyph: '☸️', mood: 'still water' },
  egy:    { name: 'The Riverhouse',             glyph: '𓂀',  mood: 'reed-pen and weighed hearts' },
  eso:    { name: 'The Hermetic Chamber',       glyph: '⊛',  mood: 'an alembic in the corner' },
  bib:    { name: 'The Synaxis',                glyph: '✝️', mood: 'beeswax candles' },
  chr:    { name: 'The Cathedral',              glyph: '☦️', mood: 'cold stone, slow light' },
  isl:    { name: 'The House of Wisdom',        glyph: '☪️', mood: 'tilework, recited Arabic' },
  jud:    { name: 'The Scriptorium',            glyph: '✡️', mood: 'parchment and ink' },
  gno:    { name: 'The Veiled Chamber',         glyph: '⊕',  mood: 'whispered cosmologies' },
  cla:    { name: 'The Pillared Court',         glyph: '🏛️', mood: 'sun on marble' },
  neu:    { name: 'The Crossroads',             glyph: '✦',  mood: 'a meeting place for travelers' },
  nam:    { name: 'The Council Lodge',          glyph: '🪶',  mood: 'pine smoke, drumbeat' },
  afr:    { name: 'The Baobab Hall',            glyph: '🌳',  mood: 'the great tree, story under it' },
  aus:    { name: 'The Songline Gallery',       glyph: '𓊝',  mood: 'paths drawn across red earth' },
  pac:    { name: 'The Outrigger Wing',         glyph: '🌊',  mood: 'salt air, navigation by stars' },
  shi:    { name: 'The Garden Pavilion',        glyph: '⛩️', mood: 'cedar and wind' },
  tao:    { name: 'The Cloud Wing',             glyph: '☯️', mood: 'mountains in mist' },
  zor:    { name: 'The Fire Hall',              glyph: '🔥',  mood: 'an ever-burning hearth' },
  // 'ath' (Atheism / Open Court) removed — 404 on sacred-texts.com.
  alc:    { name: 'The Alembic Wing',           glyph: '🜍',  mood: 'glass, mercury, patience' },
  astro:  { name: 'The Observatory',            glyph: '☉',  mood: 'a brass orrery, slowly turning' },
  tarot:  { name: 'The Cartomancer’s Cabinet', glyph: '🃏', mood: 'a small table, well-shuffled' },
  grim:   { name: 'The Locked Library',         glyph: '🔒', mood: 'older books, chained to the shelf' },
  pag:    { name: 'The Grove',                  glyph: '🌿',  mood: 'standing stones in the open air' },
  bos:    { name: 'The Moon Garden',            glyph: '🌙',  mood: 'silver herbs at midnight, the Book of Shadows kept here' },
  sro:    { name: 'The Sealed Vault',           glyph: '🜔',  mood: 'sub rosa — not for everyone' },
  mas:    { name: 'The Lodge',                  glyph: '⚒️',  mood: 'compass, square, candlelight' },
  the:    { name: 'The Quiet Hall',             glyph: '🜂',  mood: 'theosophy, slow and earnest' },
  oto:    { name: 'The Crowley Cabinet',        glyph: '☥',  mood: 'a single red door' },
  ufo:    { name: 'The Skyward Wing',           glyph: '🛸',  mood: 'a long window, looking up' },
  atl:    { name: 'The Drowned Hall',           glyph: '🌊',  mood: 'water-marked maps' },
  earth:  { name: 'The Old Stones',             glyph: '⛰️',  mood: 'megaliths, ley lines' },
  fort:   { name: 'The Anomalies Cabinet',      glyph: '🜨',  mood: 'newspaper clippings, oddities' },
  phi:    { name: 'The Walking Path',           glyph: '🪞',  mood: 'thinkers, pacing slowly' },
  sex:    { name: 'The Inner Chamber',          glyph: '🜺',  mood: 'closed door, candlelit' },
  tantra: { name: 'The Inner Garden',           glyph: '✿',  mood: 'breath, lotus, body as temple' },
  wmn:    { name: 'The Loom Hall',              glyph: '🕯️',  mood: 'voices long unheard' },
  time:   { name: 'The Hourglass Chamber',      glyph: '⌛',  mood: 'all calendars at once' },
  aor:    { name: 'The Bright Hall',            glyph: '☀️',  mood: 'the Enlightenment, in lamplight' },

  // ─── World traditions ────────────────────────────────────────────
  cfu:    { name: 'The Scholar Pavilion',       glyph: '☯',  mood: 'Analects and the Five Classics' },
  skh:    { name: 'The Gurdwara',               glyph: '☬',  mood: 'Sikh scriptures, kept in light' },
  jai:    { name: 'The Stillness Hall',         glyph: '🪷',  mood: 'Jain — ahimsa, kevala, quiet' },
  bhi:    { name: 'The Nine-Pointed Hall',      glyph: '⌾',  mood: 'Baha\'i texts' },
  mor:    { name: 'The Deseret Hall',           glyph: '✺',  mood: 'Latter-day scriptures' },
  ane:    { name: 'The Cuneiform Vault',        glyph: '𒀭',  mood: 'Gilgamesh, the Enuma Elish, older than parchment' },
  asia:   { name: 'The Eastern Wing',           glyph: '🏯',  mood: 'further reaches of Asia' },
  // 'sbe' (Sacred Books of the East) and 'woe' (Wisdom of the East)
  // removed — their /sbe/ and /woe/ pages on sacred-texts.com are pure
  // curation indexes whose books actually live under /hin/, /bud/,
  // /zor/, /isl/, etc. They'd render as empty rooms.

  // ─── Mysticism and the hidden ────────────────────────────────────
  swd:    { name: 'The Heavenly Hall',          glyph: '☉',  mood: 'Swedenborg — Heaven and Hell, in conversation' },
  myst:   { name: 'The Veil',                   glyph: '⊙',  mood: 'mysticism — the cloud of unknowing' },
  sha:    { name: 'The Drum Hall',              glyph: '🪘',  mood: 'shamanism — the journey out and back' },
  oah:    { name: 'The Spiritualist Hall',      glyph: '❂',  mood: 'Oahspe and the spiritualist canon' },
  psi:    { name: 'The Liminal Hall',           glyph: '⌭',  mood: 'parapsychology — gently empirical' },
  pro:    { name: 'The Oracle Room',            glyph: '🔮',  mood: 'prophecy and divination' },
  nos:    { name: 'The Quatrain Room',          glyph: '☄',  mood: 'Nostradamus — every reading is a Rorschach' },
  ich:    { name: 'The Yarrow Hall',            glyph: '䷀',  mood: 'I Ching — the changes' },
  sym:    { name: 'The Glyph Hall',             glyph: '⚝',  mood: 'symbols and their genealogies' },
  nec:    { name: 'The Forbidden Vault',        glyph: '🜏',  mood: 'Necronomicon lore — handle with humour' },

  // ─── New worlds and the West ─────────────────────────────────────
  nth:    { name: 'The Affirmation Hall',       glyph: '☼',  mood: 'New Thought — Trine, Allen, Wattles' },
  ame:    { name: 'The Frontier Library',       glyph: '🦬',  mood: 'Americana, folklore, the long road' },

  // ─── Literature and adjacent worlds ──────────────────────────────
  sks:    { name: 'The Globe',                  glyph: '🎭',  mood: 'Shakespeare — the wooden O, kept here' },
  ring:   { name: 'The Inkling\'s Den',         glyph: '⌬',  mood: 'sources Tolkien read' },
  goth:   { name: 'The Gothic Crypt',           glyph: '🦇',  mood: 'Dracula, Frankenstein, strangenesses' },
  utopia: { name: 'The Unbuilt City',           glyph: '⌂',  mood: 'utopias and their shadow-cities' },
  lgbt:   { name: 'The Twin Hall',              glyph: '⚣',  mood: 'queer histories of the sacred' },

  // ─── Curiosities ─────────────────────────────────────────────────
  lcr:    { name: 'The Bestiary',               glyph: '🐉',  mood: 'legendary creatures, ordered by claw' },
  nel:    { name: 'The Cave Wing',              glyph: '🦴',  mood: 'paleolithic — what the walls said' },
  piri:   { name: 'The Cartographer Room',      glyph: '🗺',  mood: 'the Piri Re\'is map and its riddles' },
  dna:    { name: 'The Helix Chamber',          glyph: '🧬',  mood: 'the genetic code, considered as text' },
  evil:   { name: 'The Lower Crypt',            glyph: '🜺',  mood: 'the literature of darkness' },
  comp:   { name: 'The Comparative Wing',       glyph: '⚖',  mood: 'Frazer, Campbell — patterns across traditions' },
  etc:    { name: 'The Curiosity Cabinet',      glyph: '🜾',  mood: 'odds and ends, mostly delights' },
  // Personal memory layer
  'usr/speculations': { name: 'Your Speculations', glyph: '✒️', mood: 'your own hand on the page' },
  'usr/practices':    { name: 'Your Practices',    glyph: '🪷',  mood: 'rituals you have shaped' },
  'usr/dreams':       { name: 'Your Dream Book',   glyph: '🌙',  mood: 'the things that came in sleep' },
  'usr/marginalia':   { name: 'Your Marginalia',   glyph: '✎',  mood: 'notes in the margins' },
};

const FALLBACK = { name: 'The Outer Galleries', glyph: '🗝️', mood: 'uncatalogued rooms' };

// User-room cache. Mutated whenever createUserRoom/deleteUserRoom is
// called, OR after database init. Keys are `usr/<slug>`. Kept as a
// module-level Map so `roomFor()` stays synchronous everywhere it's used
// (citations, browse cards, reader headers, the persona prompt, etc.).
const USER_ROOM_CACHE = new Map();

export function setUserRoomCache(rooms) {
  USER_ROOM_CACHE.clear();
  for (const r of rooms || []) {
    USER_ROOM_CACHE.set(`usr/${r.slug}`, {
      name: r.name,
      glyph: r.glyph || '✶',
      mood: r.mood || 'a room of your own making',
      userRoom: true,
      slug: r.slug,
    });
  }
}

export function getUserRoomFromCache(category) {
  return USER_ROOM_CACHE.get(category) || null;
}

export function roomFor(category) {
  if (!category) return FALLBACK;
  // Built-in rooms (sacred-texts.com categories + the four fixed usr/* notes folders)
  if (ROOMS[category]) return ROOMS[category];
  if (ROOMS[`usr/${category}`]) return ROOMS[`usr/${category}`];
  // User-defined rooms — registered at app init via setUserRoomCache
  const u = USER_ROOM_CACHE.get(category);
  if (u) return u;
  return FALLBACK;
}

/**
 * Compact one-line "where this passage lives" string. Used in chat,
 * reader headers, and the persona prompt's room-aware nudges.
 */
export function roomLabel(category) {
  const r = roomFor(category);
  return `${r.glyph} ${r.name}`;
}

/**
 * For prompts: build a compact list of rooms in the archive, so the
 * Archivist can name them naturally when navigating.
 */
export function citadelMapForPrompt() {
  return Object.entries(ROOMS)
    .filter(([k]) => !k.startsWith('usr/'))
    .map(([cat, r]) => `  - ${r.name} (the ${humanCategory(cat)} room, code: ${cat})`)
    .join('\n');
}

function humanCategory(cat) {
  // Lightweight humanizer just for prompt readability
  return ({
    hin: 'Hindu', bud: 'Buddhist', egy: 'Egyptian', eso: 'esoteric / Hermetic',
    bib: 'Bible', chr: 'Christian', isl: 'Islamic', jud: 'Jewish',
    gno: 'Gnostic', cla: 'classical antiquity', neu: 'comparative', nam: 'Native American',
    afr: 'African', aus: 'Australian Aboriginal', pac: 'Pacific Islander', shi: 'Shinto',
    cfu: 'Confucian', skh: 'Sikh', jai: 'Jain', bhi: 'Baha\'i', mor: 'Mormon',
    ane: 'Ancient Near Eastern', asia: 'Asian',
    swd: 'Swedenborgian', myst: 'mystical',
    sha: 'shamanic', oah: 'Oahspe / spiritualist', psi: 'parapsychological',
    pro: 'prophetic / divinatory', nos: 'Nostradamus', ich: 'I Ching',
    sym: 'symbolist', nec: 'Necronomicon-lore', nth: 'New Thought',
    ame: 'Americana', sks: 'Shakespearean', ring: 'Tolkienian', goth: 'Gothic',
    utopia: 'utopian', lgbt: 'LGBT', bos: 'Book of Shadows',
    lcr: 'legendary-creature', nel: 'paleolithic', piri: 'Piri Re\'is map',
    dna: 'genetic-code', evil: 'literature-of-evil', comp: 'comparative religion',
    etc: 'miscellaneous',
    tao: 'Taoist', zor: 'Zoroastrian', alc: 'alchemical',
    astro: 'astrological', tarot: 'tarot', grim: 'grimoires', pag: 'pagan',
    sro: 'sub rosa', mas: 'Masonic', the: 'Theosophical',
    oto: 'Thelemic / OTO', ufo: 'UFO lore', atl: 'Atlantis lore',
    earth: 'earth mysteries', fort: 'Fortean', phi: 'philosophical',
    sex: 'sexuality', tantra: 'tantric', wmn: 'women’s writings',
    time: 'time / calendrics', aor: 'Age of Reason / Enlightenment',
  }[cat] || cat);
}
