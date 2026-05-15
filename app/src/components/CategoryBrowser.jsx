import React, { useEffect, useState } from 'react';
import { roomFor } from '../lib/floorplan.js';
import { listUserRooms } from '../data/database.js';
import CreateRoomDialog from './CreateRoomDialog.jsx';

/**
 * Category definitions for sacred-texts.com
 * Each category has a code, name, and decorative symbol
 */
const CATEGORIES = [
  { code: 'hin', name: 'Hinduism', symbol: '🕉️' },
  { code: 'bud', name: 'Buddhism', symbol: '☸️' },
  { code: 'egy', name: 'Egyptian', symbol: '𓂀' },
  { code: 'eso', name: 'Esoteric', symbol: '⊛' },
  { code: 'bib', name: 'Bible', symbol: '✝️' },
  { code: 'chr', name: 'Christianity', symbol: '☦️' },
  { code: 'isl', name: 'Islam', symbol: '☪️' },
  { code: 'jud', name: 'Judaism', symbol: '✡️' },
  { code: 'gno', name: 'Gnosticism', symbol: '⊕' },
  { code: 'cla', name: 'Classics', symbol: '🏛️' },
  { code: 'neu', name: 'Legends & Sagas', symbol: '⚔️' },
  { code: 'nam', name: 'Native American', symbol: '🪶' },
  { code: 'afr', name: 'African', symbol: '🌍' },
  { code: 'aus', name: 'Australian', symbol: '🌏' },
  { code: 'pac', name: 'Pacific', symbol: '🌊' },
  { code: 'shi', name: 'Shinto', symbol: '⛩️' },
  { code: 'tao', name: 'Taoism', symbol: '☯️' },
  { code: 'zor', name: 'Zoroastrianism', symbol: '🔥' },
  // 'ath' (Atheism / Freethought) removed — 404 on sacred-texts.com as of 2026.
  { code: 'alc', name: 'Alchemy', symbol: '⚗️' },
  { code: 'astro', name: 'Astrology', symbol: '♈' },
  { code: 'tarot', name: 'Tarot', symbol: '🃏' },
  { code: 'grim', name: 'Grimoires', symbol: '📓' },
  { code: 'pag', name: 'Neopaganism / Wicca', symbol: '🌙' },
  { code: 'bos', name: 'Book of Shadows',     symbol: '✶' },
  { code: 'sro', name: 'Sub Rosa', symbol: '🌹' },
  { code: 'mas', name: 'Freemasonry', symbol: '🔺' },
  { code: 'the', name: 'Theosophy', symbol: '👁️' },
  { code: 'oto', name: 'Thelema', symbol: '⍟' },
  { code: 'ufo', name: 'UFOs', symbol: '🛸' },
  { code: 'atl', name: 'Atlantis', symbol: '🏝️' },
  { code: 'earth', name: 'Earth Mysteries', symbol: '🌐' },
  { code: 'fort', name: 'Fortean', symbol: '❓' },
  { code: 'phi', name: 'Philosophy', symbol: '🦉' },
  { code: 'sex', name: 'Sacred Sexuality', symbol: '♀️' },
  { code: 'tantra', name: 'Tantra', symbol: '🔶' },
  { code: 'wmn', name: 'Women', symbol: '♀️' },
  { code: 'time', name: 'Time', symbol: '⏳' },
  { code: 'aor', name: 'Age of Reason', symbol: '💡' },

  // World traditions
  { code: 'cfu',    name: 'Confucianism',          symbol: '☯' },
  { code: 'skh',    name: 'Sikhism',               symbol: '☬' },
  { code: 'jai',    name: 'Jainism',               symbol: '🪷' },
  { code: 'bhi',    name: 'Baha\'i',               symbol: '⌾' },
  { code: 'mor',    name: 'Mormonism',             symbol: '✺' },
  { code: 'ane',    name: 'Ancient Near East',     symbol: '𒀭' },
  { code: 'asia',   name: 'Asia',                  symbol: '🏯' },
  // 'sbe' (Sacred Books of the East) and 'woe' (Wisdom of the East)
  // intentionally omitted — pure curation indexes on sacred-texts.com
  // whose linked books actually live under /hin/, /bud/, /zor/, /isl/.
  // Listing them here produces an empty room.

  // Mysticism and the hidden
  { code: 'swd',    name: 'Swedenborg',            symbol: '☉' },
  { code: 'myst',   name: 'Mysticism',             symbol: '⊙' },
  { code: 'sha',    name: 'Shamanism',             symbol: '🪘' },
  { code: 'oah',    name: 'Oahspe',                symbol: '❂' },
  { code: 'psi',    name: 'Parapsychology',        symbol: '⌭' },
  { code: 'pro',    name: 'Prophecy',              symbol: '🔮' },
  { code: 'nos',    name: 'Nostradamus',           symbol: '☄' },
  { code: 'ich',    name: 'I Ching',               symbol: '䷀' },
  { code: 'sym',    name: 'Symbolism',             symbol: '⚝' },
  { code: 'nec',    name: 'Necronomicon',          symbol: '🜏' },

  // New world / Western
  { code: 'nth',    name: 'New Thought',           symbol: '☼' },
  { code: 'ame',    name: 'Americana',             symbol: '🦬' },

  // Literature and adjacent
  { code: 'sks',    name: 'Shakespeare',           symbol: '🎭' },
  { code: 'ring',   name: 'Tolkien sources',       symbol: '⌬' },
  { code: 'goth',   name: 'Gothic',                symbol: '🦇' },
  { code: 'utopia', name: 'Utopia',                symbol: '⌂' },
  { code: 'lgbt',   name: 'LGBT',                  symbol: '⚣' },

  // Curiosities
  { code: 'lcr',    name: 'Legendary Creatures',   symbol: '🐉' },
  { code: 'nel',    name: 'Paleolithic',           symbol: '🦴' },
  { code: 'piri',   name: 'Piri Re\'is Map',       symbol: '🗺' },
  { code: 'dna',    name: 'DNA',                   symbol: '🧬' },
  { code: 'evil',   name: 'Evil',                  symbol: '🜺' },
  { code: 'comp',   name: 'Comparative Religion',  symbol: '⚖' },
  { code: 'etc',    name: 'Miscellaneous',         symbol: '🜾' },
];

/**
 * Display sacred-texts.com categories as a browsable grid
 */
export default function CategoryBrowser({ onSelectCategory, categoryCounts }) {
  // Create a map of category counts for quick lookup (canonical rooms +
  // user rooms — user rooms have a "usr/<slug>" category code in the DB).
  const countMap = {};
  if (categoryCounts) {
    categoryCounts.forEach(c => {
      countMap[c.category] = c.count;
    });
  }

  const [userRooms, setUserRooms] = useState(() => listUserRooms());
  const [showCreate, setShowCreate] = useState(false);

  // Refresh user rooms when count map changes — that's our cheapest
  // signal that something archive-state-related has shifted.
  useEffect(() => { setUserRooms(listUserRooms()); }, [categoryCounts]);

  return (
    <div>
      <div className="mb-6">
        <h2 className="font-medieval text-2xl text-gold mb-2">The Citadel Floorplan</h2>
        <p className="text-parchment-400 text-sm font-serif italic">
          Every tradition has its room. Step inside.
        </p>
        <div className="ornate-divider mt-3">&#10040; &#10040; &#10040;</div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
        {CATEGORIES.map(cat => {
          const count = countMap[cat.code] || 0;
          const room = roomFor(cat.code);
          return (
            <button
              key={cat.code}
              onClick={() => onSelectCategory(cat.code)}
              className="category-card text-left flex items-center gap-3 group"
              title={room.mood}
            >
              <span className="text-2xl flex-shrink-0 group-hover:scale-110 transition-transform">
                {room.glyph || cat.symbol}
              </span>
              <div className="min-w-0">
                <p className="font-medieval text-sm text-parchment-100 group-hover:text-gold transition-colors truncate">
                  {room.name}
                </p>
                <p className="text-parchment-500 text-xs truncate">
                  <span className="italic">{cat.name}</span>
                  {count > 0 && <span className="text-gold/60"> · {count}</span>}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* ─── Your own rooms ──────────────────────────────────────── */}
      <div className="mt-10">
        <div className="flex items-baseline justify-between mb-2">
          <h2 className="font-medieval text-2xl text-gold">Your Rooms</h2>
          <button
            onClick={() => setShowCreate(true)}
            className="medieval-btn rounded-sm text-xs"
          >
            + Carve a room
          </button>
        </div>
        <p className="text-parchment-400 text-sm font-serif italic">
          Corners of the Citadel that you built. Drop reference files in via
          the Familiar, or write notes from My Notes.
        </p>
        <div className="ornate-divider mt-3">&#10040; &#10040; &#10040;</div>

        {userRooms.length === 0 ? (
          <p className="text-parchment-500 font-serif italic text-sm py-4">
            None yet. Click <b>+ Carve a room</b> above to make one.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 mt-3">
            {userRooms.map(r => {
              const cat = `usr/${r.slug}`;
              const count = countMap[cat] || 0;
              return (
                <button
                  key={r.slug}
                  onClick={() => onSelectCategory(cat)}
                  className="category-card text-left flex items-center gap-3 group"
                  title={r.mood || 'a room of your own making'}
                >
                  <span className="text-2xl flex-shrink-0 group-hover:scale-110 transition-transform">
                    {r.glyph || '✶'}
                  </span>
                  <div className="min-w-0">
                    <p className="font-medieval text-sm text-parchment-100 group-hover:text-gold transition-colors truncate">
                      {r.name}
                    </p>
                    <p className="text-parchment-500 text-xs truncate">
                      <span className="italic">yours</span>
                      {count > 0 && <span className="text-gold/60"> · {count}</span>}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {showCreate && (
        <CreateRoomDialog onClose={(slug) => {
          setShowCreate(false);
          if (slug) {
            setUserRooms(listUserRooms());
            onSelectCategory(`usr/${slug}`);
          }
        }} />
      )}
    </div>
  );
}

export { CATEGORIES };
