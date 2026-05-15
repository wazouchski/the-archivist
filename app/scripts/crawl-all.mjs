/**
 * crawl-all.mjs — orchestrate a full sacred-texts.com mirror.
 *
 * Runs each category through scripts/crawler.js with high page/depth caps
 * and --skip-existing, so the script is resumable. Runs CONCURRENCY crawlers
 * in parallel to keep total wall-clock reasonable while staying polite
 * (each child has its own 2-second rate limiter; aggregate stays well under
 * 2 req/sec to sacred-texts.com).
 *
 * After the mirror completes, runs the indexer once to produce archive.db.
 *
 * Usage:
 *   node scripts/crawl-all.mjs
 *   node scripts/crawl-all.mjs --concurrency 4 --max-pages 10000 --max-depth 6
 *   node scripts/crawl-all.mjs --only hin,bud,eso
 *   node scripts/crawl-all.mjs --skip-indexer
 */

import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { existsSync, copyFileSync } from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.join(__dirname, '..');

// Keep in sync with VALID_CATEGORIES in crawler.js.
// Removed:
//   - `wic` (Wicca), `ath` (Atheism): 404 on sacred-texts.com
//   - `sbe` (Sacred Books of the East), `woe` (Wisdom of the East):
//     pure curation indexes — the books they catalogue live under
//     other categories already and would be double-crawled.
const ALL_CATEGORIES = [
  'hin', 'bud', 'egy', 'eso', 'bib', 'chr', 'isl', 'jud', 'gno',
  'cla', 'neu', 'nam', 'afr', 'aus', 'pac', 'shi', 'tao', 'zor',
  'cfu', 'skh', 'jai', 'bhi', 'mor', 'ane', 'asia',
  'alc', 'astro', 'tarot', 'grim', 'pag', 'bos', 'sro',
  'mas', 'the', 'oto', 'swd', 'myst', 'sha', 'oah', 'psi',
  'pro', 'nos', 'ich', 'sym', 'nec',
  'nth', 'ame', 'sks', 'ring', 'goth', 'utopia', 'lgbt',
  'ufo', 'atl', 'earth', 'fort', 'phi', 'sex', 'tantra', 'wmn',
  'time', 'aor', 'lcr', 'nel', 'piri', 'dna', 'evil', 'comp', 'etc'
];

// --- argv ---
const argv = process.argv.slice(2);
let concurrency = 3;
let maxPages = 5000;
let maxDepth = 5;
let only = null;
let skipIndexer = false;
let skipEmbed = false;
let downloadsDir = path.join(appDir, 'downloads');
let archiveOut = path.join(appDir, 'public', 'archive.db');

for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--concurrency') concurrency = parseInt(argv[++i], 10);
  else if (a === '--max-pages') maxPages = parseInt(argv[++i], 10);
  else if (a === '--max-depth') maxDepth = parseInt(argv[++i], 10);
  else if (a === '--only') only = argv[++i].split(',').map(s => s.trim()).filter(Boolean);
  else if (a === '--skip-indexer') skipIndexer = true;
  else if (a === '--skip-embed')   skipEmbed = true;
  else if (a === '--output') downloadsDir = argv[++i];
  else if (a === '--archive') archiveOut = argv[++i];
  else if (a === '--help' || a === '-h') {
    console.log(`Usage: node scripts/crawl-all.mjs [options]

  --concurrency <n>    parallel crawlers (default: 3)
  --max-pages <n>      max pages per category (default: 5000)
  --max-depth <n>      BFS depth per category (default: 5)
  --only hin,bud       crawl only these categories (default: all 39)
  --output <dir>       downloads dir (default: app/downloads)
  --archive <path>     output archive.db (default: app/public/archive.db)
  --skip-indexer       don't run the indexer at the end
  --skip-embed         don't run the embedder after the indexer
                       (use this if Ollama isn't running and you don't
                       want the helpful error message at the end)`);
    process.exit(0);
  }
}

const categories = only ?? ALL_CATEGORIES;
const invalid = (only ?? []).filter(c => !ALL_CATEGORIES.includes(c));
if (invalid.length) {
  console.error(`Unknown categories: ${invalid.join(', ')}`);
  process.exit(1);
}

// --- banner ---
const startTs = Date.now();
function fmtElapsed() {
  const s = Math.round((Date.now() - startTs) / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}h${String(m).padStart(2, '0')}m${String(sec).padStart(2, '0')}s`;
}

console.log('━'.repeat(70));
console.log('  Sacred Texts — Full Archive Crawl');
console.log('━'.repeat(70));
console.log(`  Categories:  ${categories.length}  (${categories.join(' ')})`);
console.log(`  Concurrency: ${concurrency}`);
console.log(`  Caps:        ${maxPages} pages / depth ${maxDepth} per category`);
console.log(`  Downloads:   ${downloadsDir}`);
console.log(`  Archive out: ${archiveOut}`);
console.log('');
console.log('  This is a long-running job. Hours, possibly overnight.');
console.log('  It IS resumable — Ctrl-C is safe, re-run picks up where it left off.');
console.log('  Files already on disk are skipped, not re-downloaded.');
console.log('━'.repeat(70));
console.log('');

// --- one-category worker ---
function crawlCategory(cat) {
  return new Promise((resolve) => {
    const args = [
      path.join(__dirname, 'crawler.js'),
      '--category', cat,
      '--output', downloadsDir,
      '--max-pages', String(maxPages),
      '--max-depth', String(maxDepth),
      '--skip-existing'
    ];
    const child = spawn(process.execPath, args, {
      cwd: appDir,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let fetched = 0;
    let cached = 0;
    let lastLine = '';
    const onChunk = (buf) => {
      const lines = buf.toString().split(/\r?\n/);
      for (const line of lines) {
        if (!line.trim()) continue;
        lastLine = line;
        if (line.startsWith('Fetched:')) fetched = parseInt(line.split(':')[1].trim(), 10);
        if (line.startsWith('Cached:'))  cached  = parseInt(line.split(':')[1].trim(), 10);
      }
    };
    child.stdout.on('data', onChunk);
    child.stderr.on('data', onChunk);

    const tick = setInterval(() => {
      process.stdout.write(`  [${fmtElapsed()}] ${cat}: ${lastLine.slice(0, 80).padEnd(80)}\r`);
    }, 2000);

    child.on('close', (code) => {
      clearInterval(tick);
      process.stdout.write(' '.repeat(120) + '\r');
      const status = code === 0 ? 'ok' : `EXIT ${code}`;
      console.log(`  [${fmtElapsed()}] ${cat.padEnd(6)} — fetched ${String(fetched).padStart(5)}  cached ${String(cached).padStart(5)}  ${status}`);
      resolve({ cat, fetched, cached, code });
    });
  });
}

// --- pool runner ---
async function runPool(items, n, worker) {
  const queue = [...items];
  const results = [];
  async function next() {
    while (queue.length) {
      const item = queue.shift();
      results.push(await worker(item));
    }
  }
  await Promise.all(Array.from({ length: n }, next));
  return results;
}

// --- indexer ---
function runIndexer() {
  return new Promise((resolve, reject) => {
    console.log('');
    console.log(`  [${fmtElapsed()}] Running indexer...`);
    const child = spawn(process.execPath, [
      path.join(__dirname, 'indexer.js'),
      '--input', downloadsDir,
      '--output', archiveOut
    ], { cwd: appDir, stdio: 'inherit' });
    child.on('close', (code) => code === 0 ? resolve() : reject(new Error(`indexer exit ${code}`)));
  });
}

// Run the embedder (chunks each not-yet-embedded doc and stores vectors
// via local Ollama). Returns true on success, false on graceful failure
// (e.g. Ollama not running). We don't reject — embedding failure is
// recoverable later via `npm run embed`, so the pipeline continues.
function runEmbedder() {
  return new Promise((resolve) => {
    console.log('');
    console.log(`  [${fmtElapsed()}] Embedding new docs (Ollama)...`);
    const child = spawn(process.execPath, [
      path.join(__dirname, 'embed.js'),
      '--db', archiveOut
    ], { cwd: appDir, stdio: 'inherit' });
    child.on('close', (code) => {
      if (code === 0) {
        resolve(true);
      } else {
        console.warn(`  [${fmtElapsed()}] Embedder exited ${code} — skipping.`);
        console.warn('  New docs are searchable in Browse/Search but the Archivist');
        console.warn('  chat won\'t retrieve them until embeddings are generated.');
        console.warn('  To retry later (once Ollama is running):  npm run embed');
        resolve(false);
      }
    });
    child.on('error', (err) => {
      console.warn(`  [${fmtElapsed()}] Could not start embedder: ${err.message}`);
      resolve(false);
    });
  });
}

// After indexing, the new archive.db lives in app/public/archive.db. That's
// the source the dev server uses, but the production / installed app reads
// from app/dist/archive.db (built by vite). Copy the fresh DB across so the
// installed app picks it up on next reload. No-op if dist/ doesn't exist
// (e.g. running in pure dev mode where Vite serves from public/ directly).
function syncArchiveToDist() {
  const distDb = path.join(appDir, 'dist', 'archive.db');
  const distDir = path.dirname(distDb);
  if (!existsSync(distDir)) return false;
  try {
    copyFileSync(archiveOut, distDb);
    console.log(`  [${fmtElapsed()}] Copied archive.db -> dist/`);
    return true;
  } catch (e) {
    console.warn(`  [${fmtElapsed()}] Could not sync to dist/: ${e.message}`);
    return false;
  }
}

// --- main ---
(async () => {
  console.log(`Starting crawl with ${concurrency} parallel workers...\n`);
  const results = await runPool(categories, concurrency, crawlCategory);

  const totalFetched = results.reduce((s, r) => s + r.fetched, 0);
  const totalCached  = results.reduce((s, r) => s + r.cached, 0);
  const failed = results.filter(r => r.code !== 0);

  console.log('');
  console.log('━'.repeat(70));
  console.log(`  Crawl finished in ${fmtElapsed()}`);
  console.log(`  Total fetched: ${totalFetched}`);
  console.log(`  Total cached:  ${totalCached}`);
  if (failed.length) {
    console.log(`  Failed categories: ${failed.map(f => f.cat).join(', ')}`);
  }
  console.log('━'.repeat(70));

  if (!skipIndexer && existsSync(downloadsDir)) {
    try {
      await runIndexer();
      // Order matters: embed BEFORE the dist sync so dist/archive.db
      // contains the new vector rows too.
      let embedded = false;
      if (!skipEmbed) {
        embedded = await runEmbedder();
      }
      syncArchiveToDist();
      console.log(`\n  Done. Total time: ${fmtElapsed()}`);
      console.log(`  Archive written to: ${archiveOut}`);
      if (!skipEmbed && !embedded) {
        console.log(`  Embeddings skipped — re-run later with: npm run embed`);
      }
    } catch (e) {
      console.error(`\n  Indexer failed: ${e.message}`);
      process.exit(2);
    }
  }
})().catch(e => {
  console.error('Fatal:', e);
  process.exit(1);
});
