/**
 * RAG plumbing: embed a query, retrieve top-K chunks, format a context
 * block suitable for splicing into the system prompt.
 */

import { embedText } from './ollama.js';
import {
  searchChunks,
  searchChunksByBookPrefix,
  getDocumentByPath,
  getBookCatalog,
  countChunksByBookPrefix
} from '../data/database.js';
import { roomFor } from './floorplan.js';

/**
 * Friendly display name for a sacred-texts category code.
 * Keep in sync (loosely) with CategoryBrowser.jsx's icons; we only need
 * names here, not glyphs.
 */
const CATEGORY_LABELS = {
  hin: 'Hinduism', bud: 'Buddhism', egy: 'Egyptian', eso: 'Esoteric',
  bib: 'Bible', chr: 'Christianity', isl: 'Islam', jud: 'Judaism',
  gno: 'Gnosticism', cla: 'Classics', neu: 'Neutral / Comparative',
  nam: 'Native American', afr: 'African', aus: 'Pacific (Australian)',
  pac: 'Pacific', shi: 'Shinto', tao: 'Taoism', zor: 'Zoroastrianism',
  alc: 'Alchemy', astro: 'Astrology',
  tarot: 'Tarot', grim: 'Grimoires', pag: 'Paganism',
  sro: 'Sub Rosa', mas: 'Freemasonry', the: 'Theosophy', oto: 'Thelema',
  ufo: 'UFO Lore', atl: 'Atlantis', earth: 'Earth Mysteries',
  fort: 'Charles Fort', phi: 'Philosophy', sex: 'Sexuality',
  tantra: 'Tantra', wmn: 'Women', time: 'Time', aor: 'Age of Reason',
  // 'ath' (Atheism) and 'wic' (Wicca) removed — both 404 on
  // sacred-texts.com. 'sbe'/'woe' never had entries here — their book
  // contents live under other categories already, so chunks attributed
  // to those codes shouldn't exist.
};

function categoryLabel(code) {
  if (!code) return 'Unknown';
  if (code.startsWith('usr/')) return 'Your Memory';
  return CATEGORY_LABELS[code] || code;
}

/**
 * Pretty short citation that surfaces the ROOM as the first element so
 * the persona can reference it by name when navigating ("Book 18 is in
 * the Hall of the Vedas — shall we walk over?"). Path is kept so the
 * model can produce a clickable citation.
 */
function formatCitation(chunk) {
  if (chunk.is_user_authored) {
    const m = chunk.path?.match(/^\/usr\/[^/]+\/(\d{4}-\d{2}-\d{2})/);
    const date = m ? m[1] : '';
    return `Your Memory · "${chunk.title}"${date ? ` · ${date}` : ''}`;
  }
  const room = roomFor(chunk.category);
  return `${room.name} · ${chunk.title} · ${chunk.path}`;
}

/**
 * Given a chapter path like /bud/ami/ami03.htm, return the book's TOC
 * path (/bud/ami/index.htm). Returns null for paths that don't look like
 * a book chapter (e.g. user notes under /usr/).
 */
function inferTocPath(path) {
  if (!path || !path.startsWith('/')) return null;
  if (path.startsWith('/usr/')) return null;
  // Strip the trailing filename and append index.htm
  const m = path.match(/^(\/[^/]+\/[^/]+)\/[^/]+$/);
  if (!m) return null;
  return `${m[1]}/index.htm`;
}

/**
 * From a list of retrieved chunks, derive the set of distinct books they
 * came from. A "book" is identified by its TOC document path; we only
 * surface books whose TOC actually exists in the archive (no broken links).
 * Each book carries the best (lowest-distance / highest-score) hit count
 * for sort order.
 */
function deriveBooks(chunks) {
  const byToc = new Map();
  for (const c of chunks) {
    if (c.is_user_authored) continue;
    const tocPath = inferTocPath(c.path);
    if (!tocPath) continue;
    // Skip if the chunk IS the TOC itself
    if (c.path === tocPath) {
      if (!byToc.has(tocPath)) byToc.set(tocPath, { tocPath, hits: 0, bestScore: 0 });
    }
    const entry = byToc.get(tocPath) || { tocPath, hits: 0, bestScore: 0 };
    entry.hits += 1;
    entry.bestScore = Math.max(entry.bestScore, c.score);
    byToc.set(tocPath, entry);
  }

  const books = [];
  for (const entry of byToc.values()) {
    const tocDoc = getDocumentByPath(entry.tocPath);
    if (!tocDoc) continue;
    books.push({
      tocPath: entry.tocPath,
      title: tocDoc.title || entry.tocPath,
      category: tocDoc.category,
      categoryLabel: categoryLabel(tocDoc.category),
      hits: entry.hits,
      bestScore: entry.bestScore,
    });
  }
  books.sort((a, b) => b.hits - a.hits || b.bestScore - a.bestScore);
  return books;
}

// ─── Named-book detection ─────────────────────────────────────────────

/**
 * Strip the "Index | Internet Sacred Text Archive" cruft from a TOC
 * title to get a useful matchable book name like "The Mahabharata".
 */
function cleanBookName(rawTitle) {
  return (rawTitle || '')
    .replace(/\s*\|\s*Internet Sacred Text Archive\s*$/i, '')
    .replace(/\s*Index\s*$/i, '')
    .trim();
}

// Stopwords we won't let a book be "mentioned" by — too generic to be
// useful matches. Title-specific common words also live here so that, say,
// "Index" or "Sacred" doesn't pull in every book.
const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'in', 'on', 'for', 'with', 'to',
  'from', 'by', 'as', 'at', 'is', 'are', 'be', 'this', 'that',
  'book', 'books', 'part', 'parts', 'vol', 'volume', 'chapter', 'chapters',
  'index', 'internet', 'sacred', 'text', 'texts', 'archive', 'translated',
  'translation', 'edition', 'gospel', 'story',
]);

/**
 * Pull distinctive matchable tokens from a book title. Lowercase + at
 * least 4 chars + not a stopword. So "The Mahabharata, Book 1: Adi Parva"
 * → ['mahabharata', 'parva']. Numeric tokens are dropped.
 */
function tokensFor(name) {
  const norm = name.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  const out = new Set();
  for (const t of norm.split(' ')) {
    if (!t || t.length < 4) continue;
    if (/^\d+$/.test(t)) continue;
    if (STOPWORDS.has(t)) continue;
    out.add(t);
  }
  return [...out];
}

/**
 * Cache the book catalog for the session.
 */
let _bookIndex = null;
function getBookIndex() {
  if (_bookIndex) return _bookIndex;
  const books = getBookCatalog();
  _bookIndex = books.map(b => {
    const name = cleanBookName(b.title);
    return {
      tocPath: b.path,
      dirPrefix: b.path.replace(/index\.htm$/, ''),
      title: b.title,
      cleanName: name,
      tokens: tokensFor(name),
      category: b.category,
    };
  }).filter(b => b.tokens.length > 0);
  return _bookIndex;
}

/**
 * Find books whose distinctive tokens appear in the query as whole words.
 * When several books share a token (e.g. all 18 Mahabharata Parvas match
 * "mahabharata"), rank candidates by HOW MUCH EMBEDDED CONTENT they have
 * in the archive — the book with more chunks is the one the model can
 * actually quote from. Sanskrit-only editions with few crawled chapters
 * lose to richer English translations.
 */
function findMentionedBooks(query) {
  const queryTokens = new Set(
    query.toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(t => t.length >= 4)
  );
  if (queryTokens.size === 0) return [];

  // For every catalog entry whose tokens intersect the query, record it
  // with a usefulness score. Score blends chunk count (more content =
  // more useful) with a language penalty (Sanskrit / non-English editions
  // lose unless they're the only option, since the model can't quote them).
  const matched = [];
  for (const b of getBookIndex()) {
    const hit = b.tokens.find(t => queryTokens.has(t));
    if (!hit) continue;
    const chunks = countChunksByBookPrefix(b.dirPrefix);
    const isNonEnglish = /sanskrit|hebrew|greek|tibetan|chinese|pali/i.test(b.title);
    const score = chunks * (isNonEnglish ? 0.1 : 1);
    matched.push({ book: b, hit, chunks, score });
  }

  // Sort by score desc, dedupe by tocPath, cap.
  matched.sort((a, b) => b.score - a.score);
  const seen = new Set();
  const unique = [];
  for (const { book } of matched) {
    if (seen.has(book.tocPath)) continue;
    seen.add(book.tocPath);
    unique.push(book);
  }
  return unique.slice(0, 3);
}

/**
 * Pull top-K most relevant chunks for a query. Returns the formatted
 * context block (for the model), the raw chunks (for sources display),
 * and the inferred books with TOC paths (for the "Books referenced" row).
 *
 * Hybrid retrieval: semantic top-K via vector search PLUS, when the
 * query or recent conversation mentions a known book by name, a few
 * seed chunks from that book. The named-book chunks land at the front
 * of the context so the model grounds in the right book even if vector
 * search alone missed it.
 *
 * @param {string} query
 * @param {Object} [opts]
 * @param {number} [opts.k=6]
 * @param {string} [opts.historyText] — recent turns, scanned for named books
 * @returns {Promise<{contextText: string, sources: Array, books: Array}>}
 */
export async function retrieveContext(query, opts = {}) {
  const k = opts.k ?? 6;
  const historyText = opts.historyText || '';
  const queryVec = await embedText(query);
  const semChunks = searchChunks(queryVec, { k });

  // Named-book boost: scan BOTH the current query AND recent conversation
  // for book names in the catalog. This catches follow-ups like "where can
  // I find that book?" where the book was named a turn ago.
  const mentioned = findMentionedBooks(`${query} ${historyText}`);
  const boostedChunks = [];
  for (const m of mentioned) {
    // First: chunks most semantically relevant to the question.
    const sample = searchChunksByBookPrefix(queryVec, m.dirPrefix, 4);
    boostedChunks.push(...sample);
    // Second: if vector search returned nothing from this book, fall
    // back to the TOC chunk itself so the model has SOMETHING concrete
    // grounding the answer in the local archive. Better a TOC than
    // nothing — at minimum the model can name the chapters and offer
    // to walk over.
    if (sample.length === 0) {
      const tocDoc = getDocumentByPath(m.tocPath);
      if (tocDoc) {
        boostedChunks.push({
          id: `toc-${m.tocPath}`,
          document_id: tocDoc.id,
          title: tocDoc.title,
          path: tocDoc.path,
          category: tocDoc.category,
          is_user_authored: 0,
          text: (tocDoc.indexed_content || '').slice(0, 1200) || `Table of contents for ${m.cleanName}.`,
          score: 0,
        });
      }
    }
  }

  // Merge, dedupe by chunk id, with boosted chunks first.
  const seen = new Set();
  const chunks = [];
  for (const c of [...boostedChunks, ...semChunks]) {
    if (seen.has(c.id)) continue;
    seen.add(c.id);
    chunks.push(c);
  }

  if (chunks.length === 0 && mentioned.length === 0) {
    return { contextText: '', sources: [], books: [] };
  }

  const blocks = chunks.map((c, i) => {
    const cite = formatCitation(c);
    return `[Passage ${i + 1}] (${cite})\n${c.text}`;
  });

  // Header inventory of books in residence. IMPERATIVE phrasing — this
  // is the answer when the seeker asks "where can I find X". The model
  // should never send her elsewhere when X is listed here.
  let header = '';
  if (mentioned.length > 0) {
    const list = mentioned.map(m => {
      const room = roomFor(m.category);
      return `  • ${m.cleanName} — in ${room.name} (chip path: ${m.tocPath})`;
    }).join('\n');
    header =
`BOOKS IN RESIDENCE — the seeker named these and THEY ARE HERE in the Citadel.
This is your answer. When the seeker asks where to find one, name the room
and offer to step in; the UI will surface a clickable chip for the table of
contents below your reply. NEVER tell the seeker to look these up elsewhere,
NEVER mention an outside archive, NEVER produce a numbered "to find this"
list. The book is in residence — that is the whole answer.

${list}

`;
  }

  // Books surface: prefer mentioned books up front, then derived from
  // the retrieved chunks (which may or may not overlap).
  const derived = deriveBooks(chunks);
  const mentionedAsBooks = mentioned.map(m => ({
    tocPath: m.tocPath,
    title: m.title,
    category: m.category,
    categoryLabel: categoryLabel(m.category),
    hits: 0,
    bestScore: 0,
    namedByQuery: true,
  }));
  // Dedupe — mentioned ones come first
  const seenToc = new Set();
  const books = [];
  for (const b of [...mentionedAsBooks, ...derived]) {
    if (seenToc.has(b.tocPath)) continue;
    seenToc.add(b.tocPath);
    books.push(b);
  }

  return {
    contextText: header + blocks.join('\n\n---\n\n'),
    sources: chunks.map(c => ({
      id: c.id,
      title: c.title,
      path: c.path,
      category: c.category,
      categoryLabel: categoryLabel(c.category),
      is_user_authored: c.is_user_authored,
      score: c.score,
      snippet: c.text.slice(0, 240),
    })),
    books,
    mentionedBooks: mentioned.map(m => m.cleanName),
  };
}
