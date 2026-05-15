/**
 * Sacred Texts Indexer
 * Node.js script that parses downloaded HTML files, extracts text content,
 * and indexes them into a SQLite database for the browser app.
 * 
 * Usage: node scripts/indexer.js --input ./downloads --output ./public/archive.db
 */

import { readFileSync, readdirSync, statSync, writeFileSync } from 'fs';
import { join, dirname, extname, relative } from 'path';
import { fileURLToPath } from 'url';
import initSqlJs from 'sql.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Strip HTML tags and extract plain text for indexing
 */
function extractText(html) {
  if (!html) return '';

  // Remove script and style blocks entirely
  let text = html.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
  text = text.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '');

  // Remove HTML tags
  text = text.replace(/<[^>]+>/g, ' ');

  // Decode common HTML entities
  text = text.replace(/&amp;/g, '&');
  text = text.replace(/&lt;/g, '<');
  text = text.replace(/&gt;/g, '>');
  text = text.replace(/&quot;/g, '"');
  text = text.replace(/&#39;/g, "'");
  text = text.replace(/&nbsp;/g, ' ');

  // Normalize whitespace
  text = text.replace(/\s+/g, ' ').trim();

  return text;
}

/**
 * Extract title from HTML
 */
function extractTitle(html, filePath) {
  // Try <title> tag
  const titleMatch = html.match(/<title[^>]*>(.*?)<\/title>/i);
  if (titleMatch && titleMatch[1].trim()) {
    return titleMatch[1].trim();
  }

  // Try <h1> tag
  const h1Match = html.match(/<h1[^>]*>(.*?)<\/h1>/i);
  if (h1Match) {
    return h1Match[1].replace(/<[^>]+>/g, '').trim();
  }

  // Try <h2> tag
  const h2Match = html.match(/<h2[^>]*>(.*?)<\/h2>/i);
  if (h2Match) {
    return h2Match[1].replace(/<[^>]+>/g, '').trim();
  }

  // Fallback to filename
  const parts = filePath.split('/');
  return parts[parts.length - 1].replace(/\.(htm|html)$/i, '');
}

/**
 * Sanitize HTML for safe storage (remove scripts, event handlers, etc.)
 */
function sanitizeForStorage(html) {
  if (!html) return '';

  // Remove script tags and content
  let clean = html.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');

  // Remove style tags and content
  clean = clean.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '');

  // Remove event handlers
  clean = clean.replace(/\s+on\w+\s*=\s*["'][^"']*["']/gi, '');
  clean = clean.replace(/\s+on\w+\s*=\s*[^\s>]*/gi, '');

  // Remove javascript: URLs
  clean = clean.replace(/javascript\s*:/gi, '');

  // Remove iframe, object, embed tags
  clean = clean.replace(/<(iframe|object|embed|applet|frame|frameset)[^>]*>.*?<\/\1>/gi, '');
  clean = clean.replace(/<(iframe|object|embed|applet|frame|frameset)[^>]*\/?>/gi, '');

  // Remove link and meta tags
  clean = clean.replace(/<(link|meta|base)[^>]*\/?>/gi, '');

  // Extract body content if present
  const bodyMatch = clean.match(/<body[^>]*>([\s\S]*)<\/body>/i);
  if (bodyMatch) {
    clean = bodyMatch[1];
  }

  return clean.trim();
}

// Some files live in subdirs of one category but conceptually belong
// to another room. Gnosticism is the case in point: Pistis Sophia and
// the Christian-Gnostic gospels are stored under /chr/ on the source
// site, but the seeker expects them in The Veiled Chamber, not The
// Cathedral. This map says "if the file path starts with X, override
// the auto-detected category to Y." Order matters — first match wins.
//
// Keep in sync with EXTRA_SEEDS in crawler.js: anything seeded across
// categories there should appear here too.
const CATEGORY_OVERRIDES = [
  { prefix: 'chr/gno/', category: 'gno' }, // Christian Gnosticism subdir
  { prefix: 'chr/ps/',  category: 'gno' }, // Pistis Sophia (Mead trans.)
];

/**
 * Determine category from file path. Applies CATEGORY_OVERRIDES first
 * (longer/more-specific prefixes), then falls back to the first path
 * segment.
 */
function getCategoryFromPath(filePath, inputDir) {
  const rel = relative(inputDir, filePath).replace(/\\/g, '/');
  for (const ovr of CATEGORY_OVERRIDES) {
    if (rel.startsWith(ovr.prefix)) return ovr.category;
  }
  const parts = rel.split('/');
  if (parts.length > 0) {
    return parts[0];
  }
  return 'unknown';
}

/**
 * Recursively find all HTML files in a directory
 */
function findHtmlFiles(dir) {
  const files = [];

  function walk(currentDir) {
    const entries = readdirSync(currentDir);
    for (const entry of entries) {
      const fullPath = join(currentDir, entry);
      const stat = statSync(fullPath);
      if (stat.isDirectory()) {
        walk(fullPath);
      } else if (stat.isFile()) {
        const ext = extname(entry).toLowerCase();
        if (ext === '.htm' || ext === '.html') {
          files.push(fullPath);
        }
      }
    }
  }

  walk(dir);
  return files;
}

/**
 * Main indexer function
 */
async function index(inputDir, outputPath) {
  console.log(`\n=== Sacred Texts Indexer ===`);
  console.log(`Input directory: ${inputDir}`);
  console.log(`Output database: ${outputPath}\n`);

  // Find all HTML files
  console.log('Scanning for HTML files...');
  const htmlFiles = findHtmlFiles(inputDir);
  console.log(`Found ${htmlFiles.length} HTML files\n`);

  if (htmlFiles.length === 0) {
    console.log('No HTML files found. Run the crawler first:');
    console.log('  node scripts/crawler.js --category hin --output ./downloads');
    process.exit(0);
  }

  // Initialize SQLite
  const SQL = await initSqlJs();
  const db = new SQL.Database();

  // Create tables
  db.run(`
    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      path TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      indexed_content TEXT,
      html_content TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS metadata (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      document_id INTEGER NOT NULL,
      key TEXT NOT NULL,
      value TEXT,
      FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS archive_metadata (
      key TEXT PRIMARY KEY,
      value TEXT
    )
  `);

  db.run('CREATE INDEX IF NOT EXISTS idx_documents_category ON documents(category)');
  db.run('CREATE INDEX IF NOT EXISTS idx_documents_path ON documents(path)');

  // Process each file
  const insertStmt = db.prepare(
    'INSERT OR REPLACE INTO documents (title, path, category, indexed_content, html_content) VALUES (?, ?, ?, ?, ?)'
  );

  let successCount = 0;
  let errorCount = 0;

  for (let i = 0; i < htmlFiles.length; i++) {
    const filePath = htmlFiles[i];
    const relPath = '/' + relative(inputDir, filePath).replace(/\\/g, '/');

    try {
      const html = readFileSync(filePath, 'utf-8');
      const title = extractTitle(html, filePath);
      const category = getCategoryFromPath(filePath, inputDir);
      const indexedContent = extractText(html);
      const sanitizedHtml = sanitizeForStorage(html);

      insertStmt.run([title, relPath, category, indexedContent, sanitizedHtml]);
      successCount++;

      if ((i + 1) % 10 === 0 || i === htmlFiles.length - 1) {
        console.log(`  Indexed ${i + 1}/${htmlFiles.length} files...`);
      }
    } catch (error) {
      console.error(`  Error processing ${relPath}: ${error.message}`);
      errorCount++;
    }
  }

  insertStmt.free();

  // Stamp the archive with build metadata for the Archive Info view
  const metaStmt = db.prepare('INSERT OR REPLACE INTO archive_metadata (key, value) VALUES (?, ?)');
  metaStmt.run(['source', 'sacred-texts.com']);
  metaStmt.run(['built_at', new Date().toISOString()]);
  metaStmt.run(['document_count', String(successCount)]);
  metaStmt.run(['indexer_version', '1.0.0']);
  metaStmt.free();

  // Export database to file
  const data = db.export();
  const buffer = Buffer.from(data);
  writeFileSync(outputPath, buffer);

  db.close();

  console.log(`\n=== Indexing Complete ===`);
  console.log(`Success: ${successCount}`);
  console.log(`Errors: ${errorCount}`);
  console.log(`Database size: ${(buffer.length / 1024).toFixed(1)} KB`);
  console.log(`Output: ${outputPath}`);
}

// Parse command line arguments
const args = process.argv.slice(2);
let inputDir = join(__dirname, '..', 'downloads');
let outputPath = join(__dirname, '..', 'public', 'archive.db');

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--input' && args[i + 1]) {
    inputDir = args[i + 1];
    i++;
  } else if (args[i] === '--output' && args[i + 1]) {
    outputPath = args[i + 1];
    i++;
  }
}

// Run indexer
index(inputDir, outputPath).catch(error => {
  console.error('Indexer failed:', error);
  process.exit(1);
});
