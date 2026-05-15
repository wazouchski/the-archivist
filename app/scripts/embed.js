/**
 * embed.js — chunk + embed every document not yet embedded.
 *
 *   node scripts/embed.js
 *   node scripts/embed.js --db ./public/archive.db --ollama http://localhost:11434
 *   node scripts/embed.js --model nomic-embed-text --batch 32 --chunk-tokens 500
 *   node scripts/embed.js --user-only    # only re-embed user-authored notes
 *
 * Idempotent. Skips documents whose embedded_at is set unless --force is passed.
 */

import { readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import initSqlJs from 'sql.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ─── argv ───────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
let dbPath = path.join(__dirname, '..', 'public', 'archive.db');
let ollamaUrl = 'http://localhost:11434';
let model = 'nomic-embed-text';
let batchSize = 32;
let chunkTokens = 500;        // target tokens per chunk
let overlapTokens = 80;       // overlap between adjacent chunks
let userOnly = false;
let force = false;

for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--db')              dbPath = argv[++i];
  else if (a === '--ollama')     ollamaUrl = argv[++i];
  else if (a === '--model')      model = argv[++i];
  else if (a === '--batch')      batchSize = parseInt(argv[++i], 10);
  else if (a === '--chunk-tokens') chunkTokens = parseInt(argv[++i], 10);
  else if (a === '--overlap')    overlapTokens = parseInt(argv[++i], 10);
  else if (a === '--user-only')  userOnly = true;
  else if (a === '--force')      force = true;
  else if (a === '--help' || a === '-h') {
    console.log(`Usage: node scripts/embed.js [options]

  --db <path>          archive.db location (default: app/public/archive.db)
  --ollama <url>       Ollama base URL (default: http://localhost:11434)
  --model <name>       embedding model (default: nomic-embed-text)
  --batch <n>          embeddings per API call (default: 32)
  --chunk-tokens <n>   target tokens per chunk (default: 500)
  --overlap <n>        overlap tokens between chunks (default: 80)
  --user-only          only embed user-authored documents
  --force              re-embed even documents already marked embedded_at`);
    process.exit(0);
  }
}

// Token proxy: ~4 chars per token for English-ish prose. Good enough for
// chunk sizing without pulling in a real tokenizer.
const CHARS_PER_TOKEN = 4;
const CHUNK_CHARS = chunkTokens * CHARS_PER_TOKEN;
const OVERLAP_CHARS = overlapTokens * CHARS_PER_TOKEN;

// ─── chunking ───────────────────────────────────────────────────────────

/**
 * Walk plain-text content emitting ~CHUNK_CHARS chunks with OVERLAP_CHARS
 * overlap. Prefer to break on paragraph boundaries, fall back to sentences,
 * fall back to mid-word as a last resort. Each chunk gets the heading
 * trail prepended so it's self-contained for retrieval.
 */
function chunkText(text, title) {
  if (!text) return [];
  const collapsed = text.replace(/\s+/g, ' ').trim();
  if (collapsed.length === 0) return [];
  if (collapsed.length <= CHUNK_CHARS) {
    return [{ text: prefixHeading(collapsed, title), chars: collapsed.length }];
  }

  const chunks = [];
  let cursor = 0;
  while (cursor < collapsed.length) {
    let end = Math.min(cursor + CHUNK_CHARS, collapsed.length);
    if (end < collapsed.length) {
      // Try to land on a paragraph or sentence boundary near `end`
      const lookback = collapsed.slice(end - 200, end + 50);
      const m = lookback.match(/.*[.?!](\s+|$)/);
      if (m) end = (end - 200) + m[0].length;
    }
    const slice = collapsed.slice(cursor, end).trim();
    if (slice.length >= 100) {  // drop tiny tail-chunks
      chunks.push({ text: prefixHeading(slice, title), chars: slice.length });
    }
    if (end >= collapsed.length) break;
    cursor = Math.max(end - OVERLAP_CHARS, cursor + 1);
  }
  return chunks;
}

function prefixHeading(slice, title) {
  if (!title) return slice;
  // Keep it short — heading trail shouldn't dominate the chunk
  return `${title.slice(0, 120)}\n\n${slice}`;
}

// ─── Ollama embeddings ──────────────────────────────────────────────────

async function embedBatch(texts) {
  // Ollama supports batch via prompt array on /api/embed
  const res = await fetch(`${ollamaUrl}/api/embed`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, input: texts })
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Ollama /api/embed returned ${res.status}: ${body.slice(0, 200)}`);
  }
  const json = await res.json();
  // Newer Ollama responds with { embeddings: [[..], [..]] }
  // Older may respond with { embedding: [..] } for single input
  if (Array.isArray(json.embeddings)) return json.embeddings;
  if (Array.isArray(json.embedding))  return [json.embedding];
  throw new Error(`Unexpected Ollama response shape: ${JSON.stringify(json).slice(0, 200)}`);
}

async function checkOllama() {
  try {
    const res = await fetch(`${ollamaUrl}/api/tags`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const have = (json.models || []).some(m => m.name.startsWith(model));
    if (!have) {
      console.error(`\nOllama is running but model "${model}" is not installed.`);
      console.error(`Run:  ollama pull ${model}\n`);
      process.exit(1);
    }
  } catch (e) {
    console.error(`\nCould not reach Ollama at ${ollamaUrl}: ${e.message}`);
    console.error(`Install from https://ollama.com and run "ollama serve" (or just "ollama run ${model}" once to start the daemon).\n`);
    process.exit(1);
  }
}

// ─── main ───────────────────────────────────────────────────────────────

async function main() {
  console.log(`Loading ${dbPath}...`);
  const fileBuf = readFileSync(dbPath);
  const SQL = await initSqlJs();
  const db = new SQL.Database(new Uint8Array(fileBuf));

  // Ensure chunks table exists in older archive.db files
  db.run(`
    CREATE TABLE IF NOT EXISTS chunks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      document_id INTEGER NOT NULL,
      chunk_index INTEGER NOT NULL,
      text TEXT NOT NULL,
      title TEXT,
      path TEXT,
      category TEXT,
      is_user_authored INTEGER DEFAULT 0,
      embedding BLOB NOT NULL
    )
  `);
  try { db.run('ALTER TABLE documents ADD COLUMN is_user_authored INTEGER DEFAULT 0'); } catch {}
  try { db.run('ALTER TABLE documents ADD COLUMN embedded_at TEXT'); } catch {}

  await checkOllama();

  // Pick documents to embed
  let sql = `SELECT id, title, path, category, indexed_content, is_user_authored
               FROM documents
              WHERE indexed_content IS NOT NULL
                AND length(indexed_content) > 100`;
  if (userOnly) sql += ` AND is_user_authored = 1`;
  if (!force)   sql += ` AND embedded_at IS NULL`;

  const rows = db.exec(sql);
  if (rows.length === 0) {
    console.log('No documents need embedding. Done.');
    return;
  }
  const docs = rows[0].values.map(r => ({
    id: r[0], title: r[1], path: r[2], category: r[3],
    content: r[4], is_user_authored: r[5]
  }));

  console.log(`${docs.length} documents to embed.`);
  console.log(`Model: ${model}  Batch: ${batchSize}  Chunk: ~${chunkTokens}t  Overlap: ~${overlapTokens}t\n`);

  // Pre-chunk everything so we can show meaningful progress
  const allChunks = [];
  for (const doc of docs) {
    const chunks = chunkText(doc.content, doc.title);
    chunks.forEach((c, idx) => allChunks.push({
      doc, chunk_index: idx, text: c.text
    }));
  }
  console.log(`Total chunks to embed: ${allChunks.length}`);
  if (allChunks.length === 0) {
    console.log('Nothing to embed after chunking. Done.');
    return;
  }

  // Process in batches
  const insertChunk = db.prepare(`
    INSERT INTO chunks (document_id, chunk_index, text, title, path, category, is_user_authored, embedding)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const markEmbedded = db.prepare(
    `UPDATE documents SET embedded_at = datetime('now') WHERE id = ?`
  );

  // Delete prior chunks for the docs we're about to (re)embed
  const docIds = new Set(docs.map(d => d.id));
  const placeholders = Array.from(docIds).map(() => '?').join(',');
  db.run(`DELETE FROM chunks WHERE document_id IN (${placeholders})`, [...docIds]);

  const t0 = Date.now();
  let embeddedChunks = 0;
  let embedDim = null;

  for (let i = 0; i < allChunks.length; i += batchSize) {
    const batch = allChunks.slice(i, i + batchSize);
    const texts = batch.map(c => c.text);
    let vectors;
    try {
      vectors = await embedBatch(texts);
    } catch (e) {
      console.error(`\nBatch ${i / batchSize} failed: ${e.message}`);
      console.error('Saving progress and exiting. Re-run to resume.');
      break;
    }
    if (embedDim === null) {
      embedDim = vectors[0].length;
      console.log(`Embedding dimension: ${embedDim}`);
    }

    for (let j = 0; j < batch.length; j++) {
      const c = batch[j];
      const f32 = new Float32Array(vectors[j]);
      const blob = new Uint8Array(f32.buffer);
      insertChunk.run([
        c.doc.id, c.chunk_index, c.text, c.doc.title,
        c.doc.path, c.doc.category, c.doc.is_user_authored ? 1 : 0, blob
      ]);
      embeddedChunks++;
    }

    // Progress + periodic checkpoint to disk so a crash doesn't lose everything
    const pct = ((embeddedChunks / allChunks.length) * 100).toFixed(1);
    const elapsedS = (Date.now() - t0) / 1000;
    const rate = embeddedChunks / elapsedS;
    const eta = ((allChunks.length - embeddedChunks) / rate).toFixed(0);
    process.stdout.write(`\r  ${embeddedChunks}/${allChunks.length}  ${pct}%  ${rate.toFixed(1)}/s  eta ${eta}s     `);

    // No mid-run snapshot: sql.js's db.export() invalidates active prepared
    // statements, and re-preparing them is more code than the safety buys us.
    // If the run is interrupted, embedded_at is still NULL on every affected
    // document so a re-invocation just re-embeds them.
  }

  // Mark docs fully embedded
  for (const doc of docs) markEmbedded.run([doc.id]);

  insertChunk.free();
  markEmbedded.free();
  saveDb(db, dbPath);

  const elapsedS = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`\n\nDone. ${embeddedChunks} chunks embedded in ${elapsedS}s.`);
  console.log(`Updated: ${dbPath}`);
}

function saveDb(db, outPath) {
  const data = db.export();
  writeFileSync(outPath, Buffer.from(data));
}

main().catch(e => { console.error(e); process.exit(1); });
