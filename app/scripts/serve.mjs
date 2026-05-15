/**
 * Local helper service for the Archivist PWA.
 *
 * The browser can't spawn the crawler — but the PWA can talk to a tiny
 * Node server running on the same machine. This server exposes:
 *
 *   POST /crawl/start    { only?: string[], maxPages?: number, maxDepth?: number }
 *     - starts crawl-all.mjs as a child process (one at a time)
 *   GET  /crawl/status
 *     - returns { running, pid?, startedAt?, percent, currentCategory,
 *                 lastLine, totalFetched, totalCached, error? }
 *   POST /crawl/stop
 *     - kills the running crawler if any
 *   GET  /health
 *     - { ok: true } so the PWA can detect the helper's presence
 *
 * All routes are CORS-open to the dev/preview origins. Listens on
 * 127.0.0.1 only — never bound to a public interface.
 */

import { createServer } from 'http';
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.join(__dirname, '..');

const PORT = parseInt(process.env.ARCHIVIST_HELPER_PORT || '4174', 10);
// Keep in sync with VALID_CATEGORIES in crawler.js.
// Removed: 'wic'/'ath' (404 on sacred-texts.com), 'sbe'/'woe' (pure
// curation indexes — their books live under other categories).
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

// ─── crawl state ────────────────────────────────────────────────────
// phase: 'crawl' | 'index' | 'embed' | 'sync' — reflects which stage of
// the pipeline the orchestrator is currently in.
const state = {
  child: null,
  startedAt: null,
  categories: [],
  doneCategories: new Set(),
  currentCategory: null,
  phase: 'crawl',
  totalFetched: 0,
  totalCached: 0,
  // Live page-level progress within the current category — refreshed
  // every time the crawler logs a "[N/MAX] d=D /path/..." line.
  pageInCurrent: 0,
  pageMaxInCurrent: 0,
  lastPagePath: null,
  lastLine: '',
  error: null,
};

function progressView() {
  const total = state.categories.length || 1;
  const done = state.doneCategories.size;
  const percent = Math.round((done / total) * 100);
  return {
    running: !!state.child,
    pid: state.child?.pid,
    startedAt: state.startedAt,
    percent,
    done,
    total,
    currentCategory: state.currentCategory,
    pageInCurrent: state.pageInCurrent,
    pageMaxInCurrent: state.pageMaxInCurrent,
    lastPagePath: state.lastPagePath,
    phase: state.phase,
    lastLine: state.lastLine.slice(-200),
    totalFetched: state.totalFetched,
    totalCached: state.totalCached,
    error: state.error,
  };
}

function parseLine(line) {
  // Patterns the orchestrator + crawler prints:
  //   "[0h05m12s] hin    — fetched   120  cached    45  ok"   (category summary)
  //   "[0h05m12s] hin: <tail>"                                (category currentLine status)
  //   "[5/5000] d=2 /egy/ebod/ebod05.htm"                     (per-page progress)
  //   "[Hh Mm Ss] Running indexer..." / "Embedding new docs..." / "Copied archive.db"
  const sum = line.match(/\]\s+([a-z]+)\s+—\s+fetched\s+(\d+)\s+cached\s+(\d+)\s+(ok|EXIT \d+)/);
  if (sum) {
    const [, cat, fetched, cached] = sum;
    state.doneCategories.add(cat);
    state.totalFetched += parseInt(fetched, 10);
    state.totalCached += parseInt(cached, 10);
    state.currentCategory = null;
    state.pageInCurrent = 0;
    state.pageMaxInCurrent = 0;
    state.lastPagePath = null;
    return;
  }
  const cur = line.match(/^\s*\[\d+h\d+m\d+s\]\s+([a-z]+):\s+/);
  if (cur) { state.currentCategory = cur[1]; return; }

  // Per-page progress: "[12/200] d=2 /hin/foo.htm"
  const page = line.match(/^\s*\[(\d+)\/(\d+)\]\s+d=\d+\s+(\/[A-Za-z0-9._\/-]+)/);
  if (page) {
    state.pageInCurrent = parseInt(page[1], 10);
    state.pageMaxInCurrent = parseInt(page[2], 10);
    state.lastPagePath = page[3];
    // Derive currentCategory from the path if we haven't seen the category
    // line yet (e.g. when crawling a single room).
    const m2 = page[3].match(/^\/([a-z]+)\//);
    if (m2 && !state.currentCategory) state.currentCategory = m2[1];
    return;
  }

  // Phase transitions
  if (/Running indexer/.test(line))      state.phase = 'index';
  else if (/Embedding new docs/.test(line)) state.phase = 'embed';
  else if (/Copied archive\.db/.test(line)) state.phase = 'sync';
}

function spawnCrawl(opts) {
  if (state.child) return { error: 'crawl already running', state: progressView() };

  // Reset state
  state.child = null;
  state.startedAt = Date.now();
  state.categories = (opts.only && opts.only.length) ? opts.only : ALL_CATEGORIES;
  state.doneCategories = new Set();
  state.phase = 'crawl';
  state.pageInCurrent = 0;
  state.pageMaxInCurrent = 0;
  state.lastPagePath = null;
  state.currentCategory = null;
  state.totalFetched = 0;
  state.totalCached = 0;
  state.lastLine = '';
  state.error = null;

  const args = [path.join(__dirname, 'crawl-all.mjs')];
  if (opts.only && opts.only.length) args.push('--only', opts.only.join(','));
  if (opts.maxPages) args.push('--max-pages', String(opts.maxPages));
  if (opts.maxDepth) args.push('--max-depth', String(opts.maxDepth));
  if (opts.concurrency) args.push('--concurrency', String(opts.concurrency));

  const child = spawn(process.execPath, args, {
    cwd: appDir,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, NO_COLOR: '1' },
  });

  const onChunk = (buf) => {
    const text = buf.toString();
    const lines = text.split(/\r?\n/);
    for (const line of lines) {
      if (!line.trim()) continue;
      state.lastLine = line;
      parseLine(line);
    }
  };
  child.stdout.on('data', onChunk);
  child.stderr.on('data', onChunk);

  child.on('exit', (code, signal) => {
    if (code !== 0 && !signal) state.error = `exited with code ${code}`;
    state.child = null;
    state.currentCategory = null;
  });

  state.child = child;
  return { ok: true, state: progressView() };
}

function stopCrawl() {
  if (!state.child) return { ok: true, state: progressView() };
  try {
    state.child.kill('SIGTERM');
  } catch (e) {
    state.error = e.message;
  }
  return { ok: true, state: progressView() };
}

// ─── HTTP ───────────────────────────────────────────────────────────

function send(res, code, body, headers = {}) {
  const data = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(code, {
    'Content-Type': typeof body === 'string' ? 'text/plain' : 'application/json',
    // Wide-open CORS is safe here because we bind to 127.0.0.1 only.
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    ...headers,
  });
  res.end(data);
}

async function readJson(req) {
  return new Promise((resolve, reject) => {
    let buf = '';
    req.on('data', (c) => { buf += c; if (buf.length > 64 * 1024) reject(new Error('body too large')); });
    req.on('end', () => {
      if (!buf) return resolve({});
      try { resolve(JSON.parse(buf)); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

const server = createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, '');

  if (req.url === '/health') return send(res, 200, { ok: true, service: 'archivist-helper', version: 1 });

  if (req.url === '/crawl/status' && req.method === 'GET') {
    return send(res, 200, progressView());
  }

  if (req.url === '/crawl/start' && req.method === 'POST') {
    try {
      const body = await readJson(req);
      const result = spawnCrawl(body);
      return send(res, result.error ? 409 : 202, result);
    } catch (e) {
      return send(res, 400, { error: e.message });
    }
  }

  if (req.url === '/crawl/stop' && req.method === 'POST') {
    return send(res, 200, stopCrawl());
  }

  send(res, 404, { error: 'not found' });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Archivist helper listening at http://127.0.0.1:${PORT}`);
  console.log('Endpoints: GET /health, GET /crawl/status, POST /crawl/start, POST /crawl/stop');
});

// Graceful shutdown — kill the crawler if we're killed
function shutdown() {
  if (state.child) {
    try { state.child.kill('SIGTERM'); } catch {}
  }
  server.close(() => process.exit(0));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
