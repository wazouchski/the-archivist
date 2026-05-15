/**
 * importFile.js — turn a dropped File / picked File into the shape the
 * user-import flow expects:
 *
 *   { title, text, html, source, mime, ok, error? }
 *
 * v1 handles text-shaped inputs natively (.txt, .md, .html, .htm, .json).
 * PDF/EPUB/DOCX are reported as unsupported with a friendly hint so the
 * seeker knows what to drop in instead. Adding PDF support later means
 * bundling pdf.js — a real ~1 MB addition we're deferring on purpose.
 */

import DOMPurify from 'dompurify';

const SUPPORTED_EXTS = ['.txt', '.md', '.markdown', '.html', '.htm', '.json'];

const SIZE_LIMIT = 5 * 1024 * 1024;  // 5 MB cap; bigger files chunk into thousands of pieces

/**
 * Read any text-shaped file as UTF-8.
 */
function readAsText(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(typeof r.result === 'string' ? r.result : '');
    r.onerror = () => reject(r.error || new Error('Could not read file'));
    r.readAsText(file);
  });
}

function extOf(name) {
  const m = (name || '').toLowerCase().match(/\.[^.]+$/);
  return m ? m[0] : '';
}

function stripExt(name) {
  return (name || '').replace(/\.[^.]+$/, '') || 'untitled';
}

/**
 * Sanitize HTML and also extract a plain-text version for indexing.
 * DOMPurify here is the same sanitizer the reader uses elsewhere; we
 * keep it strict and rip out scripts/forms/iframes.
 */
function processHtml(rawHtml) {
  const clean = DOMPurify.sanitize(rawHtml, {
    FORBID_TAGS: ['script', 'style', 'iframe', 'form', 'input', 'object', 'embed'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover'],
  });
  // Quick text extraction: parse into a detached document fragment so
  // browsers do the heavy lifting, then take textContent.
  const tmp = document.createElement('div');
  tmp.innerHTML = clean;
  const text = (tmp.textContent || '').replace(/\s+/g, ' ').trim();
  return { html: clean, text };
}

/**
 * Markdown → very plain text. We don't render markdown for storage —
 * the chunker just needs words. If you want styled rendering in the
 * reader later, swap in a markdown-it pass at display time.
 */
function processMarkdown(raw) {
  // Strip fenced code blocks first, then markup. Cheap heuristic; good
  // enough for "drop your reading notes in" use cases.
  let text = raw
    .replace(/```[\s\S]*?```/g, ' ')      // fenced code
    .replace(/`[^`]+`/g, ' ')             // inline code
    .replace(/!\[[^\]]*]\([^)]+\)/g, ' ') // images
    .replace(/\[([^\]]+)]\([^)]+\)/g, '$1') // links → keep text
    .replace(/^#+\s*/gm, '')              // headings
    .replace(/[*_~]+/g, '')               // emphasis
    .replace(/\s+/g, ' ')
    .trim();
  // Cheap HTML preview: paragraphs separated by blank lines.
  const html = '<div>' + raw.split(/\n\s*\n/)
    .map(p => `<p>${escapeHtml(p)}</p>`)
    .join('') + '</div>';
  return { text, html };
}

function processPlain(raw) {
  const text = raw.replace(/\r/g, '').trim();
  const html = '<pre>' + escapeHtml(text) + '</pre>';
  return { text, html };
}

function processJson(raw) {
  // Treat JSON as text; pretty-print so it indexes meaningfully.
  let pretty;
  try { pretty = JSON.stringify(JSON.parse(raw), null, 2); } catch { pretty = raw; }
  return processPlain(pretty);
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * Main entry point. Given a File (from input or drop event), return
 * the import shape. On failure returns { ok: false, error }.
 */
export async function importFile(file) {
  if (!file) return { ok: false, error: 'No file was given.' };
  if (file.size === 0) return { ok: false, error: 'That file is empty.' };
  if (file.size > SIZE_LIMIT) {
    return {
      ok: false,
      error: `${(file.size / 1024 / 1024).toFixed(1)} MB is over the 5 MB import cap. Split the file or paste excerpts as notes instead.`,
    };
  }

  const ext = extOf(file.name);
  const mime = (file.type || '').toLowerCase();

  // Reject the formats we can't read yet (so the user gets a clear "no" instead of silent garbage)
  if (ext === '.pdf' || mime === 'application/pdf') {
    return { ok: false, error: 'PDF import isn\'t wired up yet. Convert to .txt or .md and try again.' };
  }
  if (ext === '.docx' || mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    return { ok: false, error: '.docx isn\'t supported yet. Save as plain text and try again.' };
  }
  if (ext === '.epub' || mime === 'application/epub+zip') {
    return { ok: false, error: 'EPUB isn\'t supported yet. Extract the text first or send a .txt.' };
  }

  if (!SUPPORTED_EXTS.includes(ext) && !mime.startsWith('text/')) {
    return { ok: false, error: `Unsupported file type (${ext || mime || 'unknown'}). Try .txt, .md, .html, or .json.` };
  }

  let raw;
  try { raw = await readAsText(file); }
  catch (e) { return { ok: false, error: `Could not read the file: ${e.message}` }; }

  let processed;
  if (ext === '.html' || ext === '.htm' || mime.includes('html')) {
    processed = processHtml(raw);
  } else if (ext === '.md' || ext === '.markdown' || mime.includes('markdown')) {
    processed = processMarkdown(raw);
  } else if (ext === '.json' || mime.includes('json')) {
    processed = processJson(raw);
  } else {
    processed = processPlain(raw);
  }

  if (!processed.text || processed.text.length < 20) {
    return { ok: false, error: 'After extracting text the file had almost nothing in it. Skipping.' };
  }

  return {
    ok: true,
    title: stripExt(file.name),
    text: processed.text,
    html: processed.html,
    source: `${file.name} (${(file.size / 1024).toFixed(1)} KB)`,
    mime,
  };
}

export const IMPORT_SUPPORTED_DESC = 'Drop a .txt, .md, .html, or .json file (up to 5 MB).';
