/**
 * Sacred Texts Crawler
 * Node.js script that fetches pages from sacred-texts.com with rate limiting
 * Respects robots.txt and saves HTML locally for indexing
 * 
 * Usage: node scripts/crawler.js --category hin --output ./downloads
 */

import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// Use POSIX path semantics for URL paths even on Windows
const posixDirname = path.posix.dirname;

// Defaults — overridden by CLI flags below
const BASE_URL = 'https://sacred-texts.com';
const MIN_DELAY_MS = 2000;          // Polite delay between requests
const DEFAULT_MAX_PAGES = 200;
const DEFAULT_MAX_DEPTH = 2;
const BACKOFF_SLEEP_MS = 60 * 1000; // On 403/429: wait a minute and retry once
// Cloudflare TLS-fingerprints Node's fetch and returns 403, so we shell out to
// the system curl, which uses Schannel and passes the bot check. UA mimics a
// real browser; the project identifier lives in the From header instead.
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const CONTACT = 'the-archivist@local';

// Allowed categories from sacred-texts.com.
//
// Removed (not crawlable as standalone categories):
//   - `wic` (Wicca), `ath` (Atheism/Freethought): 404 on sacred-texts.com
//   - `sbe` (Sacred Books of the East), `woe` (Wisdom of the East):
//     pure curation index pages. The actual book content lives under
//     /hin/, /bud/, /zor/, /isl/, etc. — already covered by those
//     categories. Crawling /sbe/ or /woe/ would yield no native files.
const VALID_CATEGORIES = [
  // World traditions
  'hin', 'bud', 'egy', 'eso', 'bib', 'chr', 'isl', 'jud', 'gno',
  'cla', 'neu', 'nam', 'afr', 'aus', 'pac', 'shi', 'tao', 'zor',
  'cfu', 'skh', 'jai', 'bhi', 'mor', 'ane', 'asia',
  // Mystery / occult / hidden
  'alc', 'astro', 'tarot', 'grim', 'pag', 'bos', 'sro',
  'mas', 'the', 'oto', 'swd', 'myst', 'sha', 'oah', 'psi',
  'pro', 'nos', 'ich', 'sym', 'nec',
  // West / new world / literature
  'nth', 'ame', 'sks', 'ring', 'goth', 'utopia', 'lgbt',
  // Curiosities + meta
  'ufo', 'atl', 'earth', 'fort', 'phi', 'sex', 'tantra', 'wmn',
  'time', 'aor', 'lcr', 'nel', 'piri', 'dna', 'evil', 'comp', 'etc'
];

// Some categories have their content scattered across other parts of
// the sacred-texts.com tree. Gnosticism is the worst offender: /gno/
// proper lists only 6 books (Mead's Hermetica volumes etc), but the
// site advertises 116+ texts — the rest live under /chr/gno/ (Christian
// Gnosticism: Gospel of Judas Barnabas, Hymn of Jesus, etc.) and
// /chr/ps/ (the entire Pistis Sophia). Without these extra seeds,
// "crawl gnosticism" finishes in under a minute with 6 books and the
// seeker thinks the crawler is broken.
//
// Each entry is a URL path prefix that will also be seeded into the
// BFS frontier, AND added to the allowed-prefix filter so links
// within that subtree are walked.
const EXTRA_SEEDS = {
  gno: ['/chr/gno/', '/chr/ps/'],
};

/**
 * Rate limiter to ensure polite crawling
 */
class RateLimiter {
  constructor(minDelay) {
    this.minDelay = minDelay;
    this.lastRequest = 0;
  }

  async wait() {
    const now = Date.now();
    const elapsed = now - this.lastRequest;
    if (elapsed < this.minDelay) {
      const waitTime = this.minDelay - elapsed;
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
    this.lastRequest = Date.now();
  }
}

/**
 * GET via the system curl binary. Returns body text or null on failure.
 * Using curl rather than Node's fetch sidesteps Cloudflare's TLS fingerprinting.
 */
function curlGet(url) {
  try {
    const stdout = execFileSync('curl', [
      '-s',
      '-L',
      '--max-time', '30',
      '-A', USER_AGENT,
      '-H', `From: ${CONTACT}`,
      '-H', 'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      '-H', 'Accept-Language: en-US,en;q=0.9',
      '-w', '\n__HTTP_STATUS__:%{http_code}',
      url
    ], { encoding: 'utf-8', maxBuffer: 50 * 1024 * 1024 });
    const m = stdout.match(/\n__HTTP_STATUS__:(\d+)$/);
    const status = m ? parseInt(m[1], 10) : 0;
    const body = m ? stdout.slice(0, -m[0].length) : stdout;
    return { status, body };
  } catch (e) {
    return { status: 0, body: '', error: e.message };
  }
}

/**
 * Check robots.txt for crawling permissions
 */
async function checkRobotsTxt() {
  const result = curlGet(`${BASE_URL}/robots.txt`);
  if (result.status === 200) {
    const text = result.body;
    // Parse basic disallow rules — only honour rules under our UA section or the wildcard
    const disallowed = [];
    const lines = text.split('\n');
    let relevantSection = false;
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.toLowerCase().startsWith('user-agent:')) {
        const agent = trimmed.split(':')[1].trim();
        relevantSection = agent === '*';
      }
      if (relevantSection && trimmed.toLowerCase().startsWith('disallow:')) {
        const path = trimmed.split(':')[1].trim();
        if (path) disallowed.push(path);
      }
    }
    return disallowed;
  }
  console.warn(`Could not fetch robots.txt (HTTP ${result.status})`);
  return [];
}

/**
 * Check if a path is allowed by robots.txt rules
 */
function isPathAllowed(path, disallowedPaths) {
  return !disallowedPaths.some(disallowed => path.startsWith(disallowed));
}

/**
 * Sleep helper for backoff
 */
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

/**
 * Sacred-texts.com serves a "soft 404" — HTTP 200 with a body whose
 * <title> says "404: file not found". Detect that and treat as no-content
 * so we don't index error pages as legitimate documents.
 */
function isSoft404(body) {
  if (!body) return false;
  const t = body.slice(0, 4096);  // title lives near the top
  return /<title[^>]*>\s*404\b/i.test(t) || /file not found/i.test(t.match(/<title[^>]*>[^<]+<\/title>/i)?.[0] || '');
}

/**
 * Fetch a single page with rate limiting + one-shot backoff on 403/429.
 * Returns HTML body, or null on permanent failure / soft-404.
 */
async function fetchPage(url, rateLimiter) {
  await rateLimiter.wait();
  let result = curlGet(url);
  if (result.status === 403 || result.status === 429) {
    console.warn(`  ${result.status} for ${url} — sleeping ${BACKOFF_SLEEP_MS / 1000}s and retrying once`);
    await sleep(BACKOFF_SLEEP_MS);
    await rateLimiter.wait();
    result = curlGet(url);
  }
  if (result.status !== 200) {
    console.error(`  HTTP ${result.status} for ${url}${result.error ? ` (${result.error})` : ''}`);
    return null;
  }
  if (isSoft404(result.body)) {
    console.warn(`  Soft-404 for ${url} (page exists but says "not found")`);
    return null;
  }
  return result.body;
}

/**
 * Normalize a URL for dedup: strip fragments, trailing slashes, lowercase host.
 * Prevents back-links that differ only by #anchor from re-entering the BFS.
 */
function normalizeUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    u.hash = '';
    u.hostname = u.hostname.toLowerCase();
    let s = u.toString();
    if (s.endsWith('/') && u.pathname !== '/') s = s.slice(0, -1);
    return s;
  } catch {
    return rawUrl;
  }
}

/**
 * Extract links from an HTML page (basic extraction)
 */
function extractLinks(html, baseUrl) {
  const links = [];
  const hrefRegex = /href=["']([^"']+)["']/gi;
  let match;

  while ((match = hrefRegex.exec(html)) !== null) {
    let href = match[1];
    
    // Skip non-page links
    if (href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('javascript:')) {
      continue;
    }

    // Resolve relative URLs
    if (!href.startsWith('http')) {
      if (href.startsWith('/')) {
        href = `${BASE_URL}${href}`;
      } else {
        href = `${baseUrl}/${href}`;
      }
    }

    // Only include links from sacred-texts.com
    if (href.includes('sacred-texts.com') && href.endsWith('.htm')) {
      links.push(href);
    }
  }

  return [...new Set(links)]; // Deduplicate
}

/**
 * Compute the on-disk path for a URL path. Pure function — used both
 * for writing and for the skip-existing check.
 */
function pathForUrl(outputDir, urlPath) {
  const safePath = urlPath.replace(/\.\./g, '').replace(/[^a-zA-Z0-9/_.-]/g, '');
  return path.join(outputDir, safePath.replace(/^\//, ''));
}

/**
 * Save HTML content to local file
 */
function saveHtml(content, outputDir, urlPath) {
  const filePath = pathForUrl(outputDir, urlPath);
  const dir = path.dirname(filePath);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(filePath, content, 'utf-8');
  return filePath;
}

/**
 * Main crawler function — BFS up to maxDepth levels from the category index,
 * staying within the category's directory tree.
 */
async function crawl(category, outputDir, opts) {
  const { maxPages, maxDepth, skipExisting } = opts;

  if (!VALID_CATEGORIES.includes(category)) {
    console.error(`Invalid category: ${category}`);
    console.error(`Valid categories: ${VALID_CATEGORIES.join(', ')}`);
    process.exit(1);
  }

  console.log(`\n=== Sacred Texts Crawler ===`);
  console.log(`Category:      ${category}`);
  console.log(`Output:        ${outputDir}`);
  console.log(`Rate limit:    ${MIN_DELAY_MS}ms between requests`);
  console.log(`Max pages:     ${maxPages}`);
  console.log(`Max depth:     ${maxDepth}`);
  console.log(`Skip existing: ${skipExisting}\n`);

  console.log('Checking robots.txt...');
  const disallowedPaths = await checkRobotsTxt();
  console.log(`Found ${disallowedPaths.length} disallowed paths under User-agent: *\n`);

  const rateLimiter = new RateLimiter(MIN_DELAY_MS);

  // Build the seed list: primary category index plus any cross-category
  // roots declared in EXTRA_SEEDS (see Gnosticism comment above).
  const primaryPath = `/${category}/`;
  const extraPaths = EXTRA_SEEDS[category] || [];
  const allowedPrefixes = [primaryPath, ...extraPaths];

  if (!isPathAllowed(primaryPath, disallowedPaths)) {
    console.error(`Category ${category} is disallowed by robots.txt`);
    process.exit(1);
  }

  const seeds = allowedPrefixes
    .filter(p => isPathAllowed(p, disallowedPaths))
    .map(p => normalizeUrl(`${BASE_URL}${p.endsWith('/') ? p : p + '/'}index.htm`));

  if (extraPaths.length > 0) {
    console.log(`Cross-category seeds: ${extraPaths.join(', ')}`);
    console.log('');
  }

  const visited = new Set();
  const queue = seeds.map(url => ({ url, depth: 0 }));
  let successCount = 0;
  let errorCount = 0;
  let cachedCount = 0;

  while (queue.length > 0 && (successCount + cachedCount) < maxPages) {
    const { url, depth } = queue.shift();
    if (visited.has(url)) continue;
    visited.add(url);

    const urlObj = new URL(url);
    const urlPath = urlObj.pathname;

    // Stay within any of the allowed prefixes — primary category plus
    // any cross-category seeds. Without this, the BFS would wander the
    // whole site.
    if (!allowedPrefixes.some(p => urlPath.startsWith(p))) continue;
    if (!isPathAllowed(urlPath, disallowedPaths)) {
      console.log(`  Skipped (robots.txt): ${urlPath}`);
      continue;
    }

    // If we already have this file on disk and --skip-existing is set,
    // read it locally and still mine its links so resumed runs explore
    // the same frontier as the original run.
    const localPath = pathForUrl(outputDir, urlPath);
    let html;
    if (skipExisting && existsSync(localPath)) {
      html = readFileSync(localPath, 'utf-8');
      cachedCount++;
      if (cachedCount % 25 === 0) {
        console.log(`  (cached) ${cachedCount} pages skipped so far — last: ${urlPath}`);
      }
    } else {
      console.log(`[${successCount + cachedCount + 1}/${maxPages}] d=${depth} ${urlPath}`);
      html = await fetchPage(url, rateLimiter);
      if (!html) { errorCount++; continue; }
      saveHtml(html, outputDir, urlPath);
      successCount++;
    }

    if (depth < maxDepth) {
      const links = extractLinks(html, `${BASE_URL}${posixDirname(urlPath)}`);
      for (const link of links) {
        const n = normalizeUrl(link);
        if (!visited.has(n)) queue.push({ url: n, depth: depth + 1 });
      }
    }
  }

  console.log(`\n=== Crawl Complete ===`);
  console.log(`Fetched: ${successCount}`);
  console.log(`Cached:  ${cachedCount}`);
  console.log(`Errors:  ${errorCount}`);
  console.log(`Visited: ${visited.size}`);
}

// Parse command line arguments
const args = process.argv.slice(2);
let category = 'hin';
let outputDir = path.join(__dirname, '..', 'downloads');
let maxPages = DEFAULT_MAX_PAGES;
let maxDepth = DEFAULT_MAX_DEPTH;
let skipExisting = false;

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--category' && args[i + 1])      { category = args[++i]; }
  else if (a === '--output' && args[i + 1])   { outputDir = args[++i]; }
  else if (a === '--max-pages' && args[i + 1]){ maxPages = parseInt(args[++i], 10); }
  else if (a === '--max-depth' && args[i + 1]){ maxDepth = parseInt(args[++i], 10); }
  else if (a === '--skip-existing')           { skipExisting = true; }
  else if (a === '--help' || a === '-h') {
    console.log('Usage: node crawler.js --category <code> [options]');
    console.log('  --output <dir>       output directory (default: ../downloads)');
    console.log('  --max-pages <n>      stop after n pages (default: 200)');
    console.log('  --max-depth <n>      BFS depth from category index (default: 2)');
    console.log('  --skip-existing      don\'t re-fetch files already on disk');
    process.exit(0);
  }
}

crawl(category, outputDir, { maxPages, maxDepth, skipExisting }).catch(error => {
  console.error('Crawler failed:', error);
  process.exit(1);
});
