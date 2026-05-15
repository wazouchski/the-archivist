/**
 * Database module using sql.js (SQLite in the browser)
 * Persists data to IndexedDB for offline-first architecture
 */

import initSqlJs from 'sql.js';
import {
  CREATE_DOCUMENTS_TABLE,
  CREATE_METADATA_TABLE,
  CREATE_ARCHIVE_METADATA_TABLE,
  CREATE_CHUNKS_TABLE,
  CREATE_USER_ROOMS_TABLE,
  CREATE_BOOKMARKS_TABLE,
  CREATE_INDEXES,
  MIGRATIONS_DOCUMENTS,
  SEED_DATA
} from './schema.js';
import { setUserRoomCache } from '../lib/floorplan.js';

const DB_NAME = 'sacred_texts_archive';
const DB_STORE = 'database';

let db = null;

/**
 * Save database to IndexedDB for persistence
 */
async function saveToIndexedDB(data) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = (event) => {
      const idb = event.target.result;
      if (!idb.objectStoreNames.contains(DB_STORE)) {
        idb.createObjectStore(DB_STORE);
      }
    };
    request.onsuccess = (event) => {
      const idb = event.target.result;
      const tx = idb.transaction(DB_STORE, 'readwrite');
      const store = tx.objectStore(DB_STORE);
      store.put(data, 'db');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    };
    request.onerror = () => reject(request.error);
  });
}

/**
 * Load database from IndexedDB
 */
async function loadFromIndexedDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = (event) => {
      const idb = event.target.result;
      if (!idb.objectStoreNames.contains(DB_STORE)) {
        idb.createObjectStore(DB_STORE);
      }
    };
    request.onsuccess = (event) => {
      const idb = event.target.result;
      const tx = idb.transaction(DB_STORE, 'readonly');
      const store = tx.objectStore(DB_STORE);
      const getRequest = store.get('db');
      getRequest.onsuccess = () => resolve(getRequest.result || null);
      getRequest.onerror = () => reject(getRequest.error);
    };
    request.onerror = () => reject(request.error);
  });
}

/**
 * Try to fetch a pre-built archive.db that the indexer wrote into public/.
 * Returns an ArrayBuffer if found, null otherwise.
 */
async function fetchBundledArchive() {
  try {
    const url = `${import.meta.env.BASE_URL}archive.db`;
    const res = await fetch(url);
    if (!res.ok) return null;
    // Vite's dev server falls back to index.html for unknown paths, so guard
    // against accidentally treating that HTML as a sqlite file.
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('text/html')) return null;
    return await res.arrayBuffer();
  } catch {
    return null;
  }
}

/**
 * Initialize the database. Priority order:
 *  1. Saved snapshot in IndexedDB (user has visited before).
 *  2. Pre-built archive.db bundled in public/ (first visit, real data).
 *  3. In-memory seed data (dev / no archive built yet).
 */
export async function initDatabase() {
  const SQL = await initSqlJs({
    locateFile: file => `${import.meta.env.BASE_URL}${file}`
  });

  const savedData = await loadFromIndexedDB();
  if (savedData) {
    db = new SQL.Database(new Uint8Array(savedData));
  } else {
    const bundled = await fetchBundledArchive();
    if (bundled) {
      db = new SQL.Database(new Uint8Array(bundled));
      // Persist to IndexedDB so subsequent loads don't re-fetch the .db blob.
      await persistDatabase();
    } else {
      db = new SQL.Database();
      db.run(CREATE_DOCUMENTS_TABLE);
      db.run(CREATE_METADATA_TABLE);
      db.run(CREATE_ARCHIVE_METADATA_TABLE);
      db.run(CREATE_CHUNKS_TABLE);
      const indexStatements = CREATE_INDEXES.split(';').filter(s => s.trim());
      indexStatements.forEach(stmt => {
        if (stmt.trim()) db.run(stmt);
      });
      await seedDatabase();
    }
  }
  // Idempotent migrations for older databases coming out of IndexedDB or
  // pre-RAG archive.db files. Each step is wrapped because ALTER TABLE ADD
  // COLUMN errors if the column already exists (no IF NOT EXISTS in sqlite).
  applyMigrations();

  // Prime the user-room cache so roomFor() in the floorplan returns the
  // right name/glyph for any imported docs right away (the chat citation
  // formatter, the reader header, etc.).
  setUserRoomCache(listUserRooms());

  return db;
}

/**
 * Idempotent schema migrations. Run every init so old saved databases
 * pick up new tables / columns without manual intervention.
 */
function applyMigrations() {
  db.run(CREATE_ARCHIVE_METADATA_TABLE);
  db.run(CREATE_CHUNKS_TABLE);
  db.run(CREATE_USER_ROOMS_TABLE);
  db.run(CREATE_BOOKMARKS_TABLE);
  for (const stmt of MIGRATIONS_DOCUMENTS) {
    try { db.run(stmt); } catch { /* column already exists — fine */ }
  }
  // Add chunks indexes if the table was just created (idempotent)
  try { db.run('CREATE INDEX IF NOT EXISTS idx_chunks_category ON chunks(category)'); } catch {}
  try { db.run('CREATE INDEX IF NOT EXISTS idx_chunks_doc ON chunks(document_id)'); } catch {}
  try { db.run('CREATE INDEX IF NOT EXISTS idx_chunks_user ON chunks(is_user_authored)'); } catch {}
  try { db.run('CREATE INDEX IF NOT EXISTS idx_documents_user ON documents(is_user_authored)'); } catch {}
}

/**
 * Seed the database with demo content
 */
async function seedDatabase() {
  const insertDoc = db.prepare(
    'INSERT INTO documents (title, path, category, indexed_content, html_content) VALUES (?, ?, ?, ?, ?)'
  );

  SEED_DATA.forEach(doc => {
    insertDoc.run([doc.title, doc.path, doc.category, doc.indexed_content, doc.html_content]);
  });

  insertDoc.free();
  await persistDatabase();
}

/**
 * Persist current database state to IndexedDB
 */
export async function persistDatabase() {
  if (!db) return;
  const data = db.export();
  await saveToIndexedDB(data.buffer);
}

/**
 * Add a new document to the database
 */
export async function addDocument(title, path, category, indexedContent, htmlContent) {
  if (!db) throw new Error('Database not initialized');
  db.run(
    'INSERT OR REPLACE INTO documents (title, path, category, indexed_content, html_content) VALUES (?, ?, ?, ?, ?)',
    [title, path, category, indexedContent, htmlContent]
  );
  await persistDatabase();
}

/**
 * Search documents by content or title
 */
export function searchDocuments(query) {
  if (!db) return [];
  const results = db.exec(
    `SELECT id, title, path, category, 
     SUBSTR(indexed_content, 1, 200) as snippet 
     FROM documents 
     WHERE indexed_content LIKE ? OR title LIKE ? 
     ORDER BY title`,
    [`%${query}%`, `%${query}%`]
  );
  if (results.length === 0) return [];
  return results[0].values.map(row => ({
    id: row[0],
    title: row[1],
    path: row[2],
    category: row[3],
    snippet: row[4]
  }));
}

/**
 * Get documents by category
 */
export function getDocumentsByCategory(category) {
  if (!db) return [];
  const results = db.exec(
    'SELECT id, title, path, category FROM documents WHERE category = ? ORDER BY title',
    [category]
  );
  if (results.length === 0) return [];
  return results[0].values.map(row => ({
    id: row[0],
    title: row[1],
    path: row[2],
    category: row[3]
  }));
}

/**
 * Get all categories with document counts
 */
export function getCategories() {
  if (!db) return [];
  const results = db.exec(
    'SELECT category, COUNT(*) as count FROM documents GROUP BY category ORDER BY category'
  );
  if (results.length === 0) return [];
  return results[0].values.map(row => ({
    category: row[0],
    count: row[1]
  }));
}

/**
 * Enumerate every "book" in the archive — defined as any document whose
 * path looks like /cat/bookdir/index.htm. Category root index pages
 * (/cat/index.htm) are excluded; they aren't books, they're catalogs.
 * Used by retrieval to detect when the seeker mentions a book by name
 * even if semantic search didn't drag in any of its chunks.
 */
export function getBookCatalog() {
  if (!db) return [];
  let rows;
  try {
    rows = db.exec(
      `SELECT id, title, path, category FROM documents
        WHERE path LIKE '/%/%/index.htm'
          AND is_user_authored = 0`
    );
  } catch {
    return [];
  }
  if (rows.length === 0) return [];
  return rows[0].values.map(r => ({ id: r[0], title: r[1], path: r[2], category: r[3] }));
}

/**
 * Count chunks rooted at a given path prefix. Used by retrieval to rank
 * candidate books — the one with more embedded content is more useful
 * to the model than one whose TOC was crawled but whose chapters weren't.
 */
export function countChunksByBookPrefix(prefix) {
  if (!db) return 0;
  try {
    const r = db.exec('SELECT COUNT(*) FROM chunks WHERE path LIKE ? || \'%\'', [prefix]);
    return r[0]?.values[0][0] || 0;
  } catch {
    return 0;
  }
}

/**
 * Semantic search restricted to chunks under a single book's path
 * prefix. Same shape as searchChunks but filtered — used by the named-
 * book retrieval boost to find the chunks in a specific book that are
 * actually relevant to the seeker's question, instead of just the first
 * N chunks (which are usually book front-matter).
 */
export function searchChunksByBookPrefix(queryVec, prefix, k = 4) {
  if (!db) return [];
  let rows;
  try {
    rows = db.exec(
      `SELECT id, document_id, chunk_index, text, title, path, category,
              is_user_authored, embedding
         FROM chunks WHERE path LIKE ? || '%'`,
      [prefix]
    );
  } catch {
    return [];
  }
  if (rows.length === 0) return [];

  const scored = [];
  for (const r of rows[0].values) {
    const blob = r[8];
    if (!blob) continue;
    const vec = new Float32Array(blob.buffer, blob.byteOffset, blob.byteLength / 4);
    if (vec.length !== queryVec.length) continue;
    // Inline cosine — same math as searchChunks
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < vec.length; i++) {
      dot += queryVec[i] * vec[i];
      na += queryVec[i] * queryVec[i];
      nb += vec[i] * vec[i];
    }
    const score = dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
    scored.push({
      id: r[0], document_id: r[1], chunk_index: r[2], text: r[3],
      title: r[4], path: r[5], category: r[6], is_user_authored: !!r[7],
      score,
    });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, k);
}

/**
 * Pull a sample of chunks from a single book by its directory path
 * prefix (e.g. "/hin/maha/"). Returns the first chunks; mainly used
 * before we have a query vector. Use searchChunksByBookPrefix instead
 * when you can.
 */
export function getChunksByBookPrefix(prefix, limit = 4) {
  if (!db) return [];
  let rows;
  try {
    rows = db.exec(
      `SELECT id, document_id, chunk_index, text, title, path, category, is_user_authored
         FROM chunks
        WHERE path LIKE ? || '%'
        ORDER BY chunk_index ASC
        LIMIT ?`,
      [prefix, limit]
    );
  } catch {
    return [];
  }
  if (rows.length === 0) return [];
  return rows[0].values.map(r => ({
    id: r[0], document_id: r[1], chunk_index: r[2], text: r[3],
    title: r[4], path: r[5], category: r[6], is_user_authored: !!r[7],
    score: 0  // not a similarity score; just a marker
  }));
}

/**
 * Get a single document by path. Used by chat citation links and
 * by in-reader anchor clicks to navigate between sibling chapters.
 */
export function getDocumentByPath(path) {
  if (!db) return null;
  // Try exact match first, then normalized variants
  const candidates = [
    path,
    path.replace(/\.htm$/, ''),
    path + '.htm',
    path.replace(/\/$/, '')
  ];
  for (const p of candidates) {
    const results = db.exec(
      'SELECT id, title, path, category, indexed_content, html_content FROM documents WHERE path = ?',
      [p]
    );
    if (results.length && results[0].values.length) {
      const row = results[0].values[0];
      return { id: row[0], title: row[1], path: row[2], category: row[3], indexed_content: row[4], html_content: row[5] };
    }
  }
  return null;
}

/**
 * Get a single document by ID
 */
export function getDocument(id) {
  if (!db) return null;
  const results = db.exec(
    'SELECT id, title, path, category, indexed_content, html_content FROM documents WHERE id = ?',
    [id]
  );
  if (results.length === 0 || results[0].values.length === 0) return null;
  const row = results[0].values[0];
  return {
    id: row[0],
    title: row[1],
    path: row[2],
    category: row[3],
    indexed_content: row[4],
    html_content: row[5]
  };
}

/**
 * Add metadata to a document
 */
export async function addMetadata(documentId, key, value) {
  if (!db) throw new Error('Database not initialized');
  db.run(
    'INSERT INTO metadata (document_id, key, value) VALUES (?, ?, ?)',
    [documentId, key, value]
  );
  await persistDatabase();
}

/**
 * Get metadata for a document
 */
export function getMetadata(documentId) {
  if (!db) return [];
  const results = db.exec(
    'SELECT key, value FROM metadata WHERE document_id = ?',
    [documentId]
  );
  if (results.length === 0) return [];
  return results[0].values.map(row => ({
    key: row[0],
    value: row[1]
  }));
}

/**
 * Random chunk from the archive — used by the Familiar to "murmur"
 * a passage. Returns null if the chunks table is empty.
 */
export function getRandomChunk() {
  if (!db) return null;
  try {
    const res = db.exec('SELECT title, category, text, path FROM chunks ORDER BY RANDOM() LIMIT 1');
    if (!res[0] || res[0].values.length === 0) return null;
    const row = res[0].values[0];
    return { title: row[0], category: row[1], text: row[2], path: row[3] };
  } catch {
    return null;
  }
}

/**
 * Stats used by the Familiar (the hidden Tamagotchi-style pet).
 * Cheap to compute; refresh as often as the pet view wants.
 */
export function getArchiveStats() {
  if (!db) return { chunks: 0, documents: 0, userNotes: 0, categories: 0 };
  const out = { chunks: 0, documents: 0, userNotes: 0, categories: 0 };
  try {
    const c = db.exec('SELECT COUNT(*) FROM chunks');
    if (c[0]) out.chunks = c[0].values[0][0];
  } catch {}
  try {
    const d = db.exec('SELECT COUNT(*), SUM(CASE WHEN is_user_authored = 1 THEN 1 ELSE 0 END), COUNT(DISTINCT category) FROM documents');
    if (d[0]) {
      out.documents = d[0].values[0][0];
      out.userNotes = d[0].values[0][1] || 0;
      out.categories = d[0].values[0][2];
    }
  } catch {}
  return out;
}

/**
 * Get archive-wide metadata (built_at, source, etc.) as a flat object.
 */
export function getArchiveMetadata() {
  if (!db) return {};
  let results;
  try {
    results = db.exec('SELECT key, value FROM archive_metadata');
  } catch {
    return {};
  }
  if (results.length === 0) return {};
  const out = {};
  for (const row of results[0].values) {
    out[row[0]] = row[1];
  }
  return out;
}

/**
 * Get total document count
 */
export function getDocumentCount() {
  if (!db) return 0;
  const results = db.exec('SELECT COUNT(*) FROM documents');
  if (results.length === 0) return 0;
  return results[0].values[0][0];
}

/**
 * Delete a document by ID
 */
export async function deleteDocument(id) {
  if (!db) throw new Error('Database not initialized');
  db.run('DELETE FROM metadata WHERE document_id = ?', [id]);
  db.run('DELETE FROM chunks WHERE document_id = ?', [id]);
  db.run('DELETE FROM documents WHERE id = ?', [id]);
  await persistDatabase();
}

// ─── User-authored documents (personal memory) ─────────────────────────

/**
 * Slugify a free-form title into a path-safe segment.
 */
function slugify(s) {
  return s.toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'note';
}

/**
 * Save a user-authored note. Returns the new document's id.
 * Embeddings are NOT computed here — the caller should kick off
 * the embedding job after this returns.
 *
 * @param {Object} opts
 * @param {string} opts.title
 * @param {string} opts.category   - free-form, e.g. "Speculations"
 * @param {string} opts.text       - plain-text body (used for retrieval)
 * @param {string} [opts.html]     - optional rendered HTML for display
 */
export async function saveUserNote({ title, category, text, html }) {
  if (!db) throw new Error('Database not initialized');
  const catSlug = slugify(category || 'speculations');
  const titleSlug = slugify(title);
  const stamp = new Date().toISOString().slice(0, 10);
  const path = `/usr/${catSlug}/${stamp}-${titleSlug}`;

  db.run(
    `INSERT INTO documents
       (title, path, category, indexed_content, html_content,
        is_user_authored, embedded_at)
     VALUES (?, ?, ?, ?, ?, 1, NULL)`,
    [title, path, `usr/${catSlug}`, text, html || `<div>${escapeHtml(text)}</div>`]
  );
  const idRow = db.exec('SELECT last_insert_rowid()')[0].values[0][0];
  await persistDatabase();
  return idRow;
}

/**
 * Update an existing user-authored note. Clears embedded_at so the
 * embedder will re-chunk on next run.
 */
export async function updateUserNote(id, { title, category, text, html }) {
  if (!db) throw new Error('Database not initialized');
  db.run(
    `UPDATE documents
       SET title = ?, category = ?, indexed_content = ?, html_content = ?,
           updated_at = datetime('now'), embedded_at = NULL
     WHERE id = ? AND is_user_authored = 1`,
    [title, `usr/${slugify(category)}`, text, html || `<div>${escapeHtml(text)}</div>`, id]
  );
  // Drop old chunks so retrieval doesn't see stale embeddings
  db.run('DELETE FROM chunks WHERE document_id = ?', [id]);
  await persistDatabase();
}

/**
 * List user-authored notes, newest first.
 */
export function getUserNotes() {
  if (!db) return [];
  const results = db.exec(
    `SELECT id, title, category, path, created_at, updated_at, embedded_at
       FROM documents
      WHERE is_user_authored = 1
      ORDER BY COALESCE(updated_at, created_at) DESC`
  );
  if (results.length === 0) return [];
  return results[0].values.map(row => ({
    id: row[0], title: row[1], category: row[2], path: row[3],
    created_at: row[4], updated_at: row[5], embedded_at: row[6]
  }));
}

/**
 * Light HTML escape for the synthetic html_content fallback.
 */
function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ─── User-defined rooms (the Citadel's expanding wing) ───────────────

/**
 * Create a new user room. Returns the slug used for paths/category.
 * Idempotent on slug — if a room with the slugified name already exists
 * we just return its slug.
 */
export async function createUserRoom({ name, glyph, mood }) {
  if (!db) throw new Error('Database not initialized');
  if (!name || !name.trim()) throw new Error('Room name is required');
  const slug = slugify(name);
  const existing = db.exec('SELECT slug FROM user_rooms WHERE slug = ?', [slug]);
  if (existing.length && existing[0].values.length) return slug;
  db.run(
    'INSERT INTO user_rooms (slug, name, glyph, mood) VALUES (?, ?, ?, ?)',
    [slug, name.trim(), glyph || '✶', mood || '']
  );
  await persistDatabase();
  setUserRoomCache(listUserRooms());
  return slug;
}

/**
 * List user rooms — for the Floorplan grid and the room picker.
 */
export function listUserRooms() {
  if (!db) return [];
  let rows;
  try {
    rows = db.exec(
      'SELECT slug, name, glyph, mood, created_at FROM user_rooms ORDER BY created_at ASC'
    );
  } catch {
    return [];
  }
  if (rows.length === 0) return [];
  return rows[0].values.map(r => ({
    slug: r[0], name: r[1], glyph: r[2], mood: r[3], created_at: r[4]
  }));
}

/**
 * Delete a user room and every document under it. Chunks cascade via
 * foreign-key behavior in the chunks table.
 */
export async function deleteUserRoom(slug) {
  if (!db) throw new Error('Database not initialized');
  const category = `usr/${slug}`;
  // Collect ids so we can purge chunks + metadata explicitly
  const docs = db.exec('SELECT id FROM documents WHERE category = ?', [category]);
  const ids = docs.length ? docs[0].values.map(r => r[0]) : [];
  if (ids.length) {
    const placeholders = ids.map(() => '?').join(',');
    db.run(`DELETE FROM chunks WHERE document_id IN (${placeholders})`, ids);
    db.run(`DELETE FROM metadata WHERE document_id IN (${placeholders})`, ids);
    db.run(`DELETE FROM documents WHERE id IN (${placeholders})`, ids);
  }
  db.run('DELETE FROM user_rooms WHERE slug = ?', [slug]);
  await persistDatabase();
  setUserRoomCache(listUserRooms());
}

/**
 * Get archive stats scoped to a user room. Used in the room card
 * to show "12 imported, 3 indexed".
 */
export function getUserRoomStats(slug) {
  if (!db) return { docs: 0, embedded: 0 };
  const category = `usr/${slug}`;
  try {
    const r = db.exec(
      `SELECT
         COUNT(*) AS docs,
         SUM(CASE WHEN embedded_at IS NOT NULL THEN 1 ELSE 0 END) AS embedded
       FROM documents WHERE category = ?`,
      [category]
    );
    if (!r[0]) return { docs: 0, embedded: 0 };
    return { docs: r[0].values[0][0] || 0, embedded: r[0].values[0][1] || 0 };
  } catch {
    return { docs: 0, embedded: 0 };
  }
}

/**
 * Save an imported file as a document in a user room. Returns the
 * new document id. The caller is expected to follow up with
 * embedUserNote() so the new content is retrievable by the Archivist.
 *
 * @param {Object} opts
 * @param {string} opts.roomSlug   - target user room
 * @param {string} opts.title      - usually the filename
 * @param {string} opts.text       - extracted plain text
 * @param {string} [opts.html]     - optional sanitized HTML for display
 * @param {string} [opts.source]   - original filename / mime for the record
 */
export async function saveImportedDocument({ roomSlug, title, text, html, source }) {
  if (!db) throw new Error('Database not initialized');
  if (!text || !text.trim()) throw new Error('Imported document is empty');
  const category = `usr/${slugify(roomSlug)}`;
  const titleSlug = slugify(title || 'untitled');
  const stamp = new Date().toISOString().slice(0, 10);
  const path = `/${category}/${stamp}-${titleSlug}`;

  db.run(
    `INSERT INTO documents
       (title, path, category, indexed_content, html_content,
        is_user_authored, embedded_at)
     VALUES (?, ?, ?, ?, ?, 1, NULL)`,
    [title || 'Imported document', path, category, text, html || `<div>${escapeHtml(text)}</div>`]
  );
  const id = db.exec('SELECT last_insert_rowid()')[0].values[0][0];
  if (source) {
    db.run('INSERT INTO metadata (document_id, key, value) VALUES (?, ?, ?)',
      [id, 'source', source]);
  }
  await persistDatabase();
  return id;
}

// ─── Bookmarks — "books on the desk" ──────────────────────────────────

/**
 * Put a document on the seeker's desk. If it's already there, update
 * the note and bump the added_at timestamp (re-bookmarking surfaces it
 * again). Returns true on success.
 */
export async function addBookmark(documentId, note = null) {
  if (!db) throw new Error('Database not initialized');
  if (!documentId) return false;
  db.run(
    `INSERT INTO bookmarks (document_id, added_at, note)
     VALUES (?, datetime('now'), ?)
     ON CONFLICT(document_id) DO UPDATE SET
       added_at = datetime('now'),
       note = COALESCE(excluded.note, note)`,
    [documentId, note]
  );
  await persistDatabase();
  return true;
}

/**
 * Remove a bookmark by document id.
 */
export async function removeBookmark(documentId) {
  if (!db) throw new Error('Database not initialized');
  db.run('DELETE FROM bookmarks WHERE document_id = ?', [documentId]);
  await persistDatabase();
}

/**
 * Stamp a bookmark as "opened just now". Called by the reader when the
 * seeker visits a bookmarked doc — gives the Desk a sense of recency.
 */
export async function touchBookmark(documentId) {
  if (!db) return;
  try {
    db.run(
      `UPDATE bookmarks SET last_opened_at = datetime('now')
       WHERE document_id = ?`, [documentId]
    );
    await persistDatabase();
  } catch {}
}

/**
 * Sync check used by the reader to render the right toggle state.
 */
export function isBookmarked(documentId) {
  if (!db || !documentId) return false;
  try {
    const r = db.exec('SELECT 1 FROM bookmarks WHERE document_id = ?', [documentId]);
    return !!(r[0] && r[0].values.length);
  } catch {
    return false;
  }
}

/**
 * Update just the personal note on an existing bookmark.
 */
export async function setBookmarkNote(documentId, note) {
  if (!db) throw new Error('Database not initialized');
  db.run('UPDATE bookmarks SET note = ? WHERE document_id = ?', [note, documentId]);
  await persistDatabase();
}

/**
 * Return every book on the desk, newest first. Joins documents so the
 * Desk view can show title, room, path, etc. without an extra query.
 */
export function listBookmarks() {
  if (!db) return [];
  let rows;
  try {
    rows = db.exec(
      `SELECT b.document_id, b.added_at, b.last_opened_at, b.note,
              d.title, d.path, d.category, d.is_user_authored
         FROM bookmarks b
         JOIN documents d ON d.id = b.document_id
        ORDER BY COALESCE(b.last_opened_at, b.added_at) DESC`
    );
  } catch {
    return [];
  }
  if (rows.length === 0) return [];
  return rows[0].values.map(r => ({
    document_id: r[0],
    added_at: r[1],
    last_opened_at: r[2],
    note: r[3],
    title: r[4],
    path: r[5],
    category: r[6],
    is_user_authored: !!r[7],
  }));
}

/**
 * How many bookmarks the seeker has. For the sidebar badge.
 */
export function getBookmarkCount() {
  if (!db) return 0;
  try {
    const r = db.exec('SELECT COUNT(*) FROM bookmarks');
    return r[0]?.values[0][0] || 0;
  } catch {
    return 0;
  }
}

// ─── Browser-side chunking + chunk insertion ──────────────────────────

/**
 * Browser-side text chunker for newly-saved notes. Mirrors scripts/embed.js
 * but kept small — single-note saves rarely produce more than a handful of
 * chunks, so we don't need overlap, sentence-boundary detection, etc.
 */
function chunkForEmbedding(text, title) {
  const collapsed = (text || '').replace(/\s+/g, ' ').trim();
  if (!collapsed) return [];
  const CHARS = 2000;            // ~500 tokens
  const headerPrefix = title ? `${title.slice(0, 120)}\n\n` : '';
  if (collapsed.length <= CHARS) return [headerPrefix + collapsed];
  const chunks = [];
  for (let i = 0; i < collapsed.length; i += CHARS - 200) {
    const slice = collapsed.slice(i, i + CHARS).trim();
    if (slice.length >= 80) chunks.push(headerPrefix + slice);
  }
  return chunks;
}

/**
 * After saving a user note, call this with the doc id + the same
 * { title, category, text } you saved, plus an embedFn (passed in to
 * avoid importing Ollama client from the data layer). Writes chunks rows
 * and stamps documents.embedded_at.
 *
 * @param {number} docId
 * @param {{ title:string, category:string, text:string }} doc
 * @param {(s:string)=>Promise<Float32Array>} embedFn
 */
export async function embedUserNote(docId, doc, embedFn) {
  if (!db) throw new Error('Database not initialized');

  // Clear any pre-existing chunks for this doc (idempotent re-embed)
  db.run('DELETE FROM chunks WHERE document_id = ?', [docId]);

  const chunks = chunkForEmbedding(doc.text, doc.title);
  if (chunks.length === 0) return 0;

  const insertChunk = db.prepare(
    `INSERT INTO chunks (document_id, chunk_index, text, title, path, category, is_user_authored, embedding)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
  );
  // Look up path so chunks.path matches documents.path
  const rows = db.exec('SELECT path FROM documents WHERE id = ?', [docId]);
  const path = rows[0]?.values[0]?.[0] || '';

  for (let i = 0; i < chunks.length; i++) {
    const vec = await embedFn(chunks[i]);
    const blob = new Uint8Array(vec.buffer);
    insertChunk.run([docId, i, chunks[i], doc.title, path, `usr/${slugify(doc.category)}`, blob]);
  }
  insertChunk.free();
  db.run(`UPDATE documents SET embedded_at = datetime('now') WHERE id = ?`, [docId]);
  await persistDatabase();
  return chunks.length;
}

// ─── Chunk retrieval (RAG) ─────────────────────────────────────────────

/**
 * Cosine similarity between two Float32Arrays of the same length.
 */
function cosine(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

/**
 * Brute-force top-K cosine search across all embedded chunks.
 * Acceptable up to ~50k chunks; if the corpus grows past that we add
 * a coarse pre-filter or move to sqlite-vec.
 *
 * @param {Float32Array} queryVec - 768-dim embedding of the user query
 * @param {Object} opts
 * @param {number} [opts.k=8]              - chunks to return
 * @param {boolean} [opts.userOnly=false]  - restrict to user-authored docs
 */
export function searchChunks(queryVec, { k = 8, userOnly = false } = {}) {
  if (!db) return [];
  const sql = userOnly
    ? `SELECT id, document_id, chunk_index, text, title, path, category,
              is_user_authored, embedding
         FROM chunks WHERE is_user_authored = 1`
    : `SELECT id, document_id, chunk_index, text, title, path, category,
              is_user_authored, embedding FROM chunks`;
  const results = db.exec(sql);
  if (results.length === 0) return [];

  const scored = [];
  for (const row of results[0].values) {
    const blob = row[8];
    if (!blob) continue;
    const vec = new Float32Array(blob.buffer, blob.byteOffset, blob.byteLength / 4);
    if (vec.length !== queryVec.length) continue;
    scored.push({
      id: row[0], document_id: row[1], chunk_index: row[2], text: row[3],
      title: row[4], path: row[5], category: row[6],
      is_user_authored: !!row[7], score: cosine(queryVec, vec)
    });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, k);
}
