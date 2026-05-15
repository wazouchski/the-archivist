/**
 * Security utilities for path traversal prevention and input validation
 */

// Allowed domains for content fetching
const ALLOWED_DOMAINS = [
  'sacred-texts.com',
  'www.sacred-texts.com'
];

// Allowed file extensions for content
const ALLOWED_EXTENSIONS = ['.htm', '.html', '.txt'];

/**
 * Check if a path contains path traversal attempts
 * @param {string} path - Path to validate
 * @returns {boolean} True if path is safe, false if it contains traversal
 */
export function isPathSafe(path) {
  if (!path || typeof path !== 'string') return false;

  // Check for null bytes
  if (path.includes('\0') || path.includes('%00')) return false;

  // Check for path traversal patterns
  if (path.includes('..')) return false;

  // Check for absolute paths (Unix and Windows)
  if (path.startsWith('/') && !path.startsWith('/hin/') && !path.startsWith('/bud/') &&
      !path.startsWith('/egy/') && !path.startsWith('/eso/') && !path.startsWith('/bib/') &&
      !path.startsWith('/chr/') && !path.startsWith('/isl/') && !path.startsWith('/jud/') &&
      !path.startsWith('/gno/') && !path.startsWith('/cla/') && !path.startsWith('/neu/') &&
      !path.startsWith('/nam/') && !path.startsWith('/afr/') && !path.startsWith('/aus/') &&
      !path.startsWith('/pac/') && !path.startsWith('/shi/') && !path.startsWith('/tao/') &&
      !path.startsWith('/zor/') && !path.startsWith('/ath/') && !path.startsWith('/alc/') &&
      !path.startsWith('/astro/') && !path.startsWith('/tarot/') && !path.startsWith('/grim/') &&
      !path.startsWith('/pag/') && !path.startsWith('/wic/') && !path.startsWith('/sro/') &&
      !path.startsWith('/mas/') && !path.startsWith('/the/') && !path.startsWith('/oto/') &&
      !path.startsWith('/ufo/') && !path.startsWith('/atl/') && !path.startsWith('/earth/') &&
      !path.startsWith('/fort/') && !path.startsWith('/phi/') && !path.startsWith('/sex/') &&
      !path.startsWith('/tantra/') && !path.startsWith('/wmn/') && !path.startsWith('/time/') &&
      !path.startsWith('/aor/')) {
    return false;
  }

  // Check for Windows absolute paths
  if (/^[a-zA-Z]:/.test(path)) return false;

  // Check for backslashes (Windows path separators)
  if (path.includes('\\')) return false;

  // Check for URL-encoded traversal
  if (path.includes('%2e%2e') || path.includes('%2E%2E')) return false;

  return true;
}

/**
 * Validate a URL against allowed domains
 * @param {string} url - URL to validate
 * @returns {boolean} True if URL is from an allowed domain
 */
export function isURLAllowed(url) {
  if (!url || typeof url !== 'string') return false;

  try {
    const parsed = new URL(url);
    
    // Only allow http and https protocols
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }

    // Check if domain is in allowed list
    const hostname = parsed.hostname.toLowerCase();
    return ALLOWED_DOMAINS.some(domain => hostname === domain || hostname.endsWith('.' + domain));
  } catch (e) {
    return false;
  }
}

/**
 * Validate file extension
 * @param {string} filename - Filename to check
 * @returns {boolean} True if extension is allowed
 */
export function isExtensionAllowed(filename) {
  if (!filename || typeof filename !== 'string') return false;

  const lower = filename.toLowerCase();
  return ALLOWED_EXTENSIONS.some(ext => lower.endsWith(ext));
}

/**
 * Sanitize a category identifier
 * @param {string} category - Category string to sanitize
 * @returns {string|null} Sanitized category or null if invalid
 */
export function sanitizeCategory(category) {
  if (!category || typeof category !== 'string') return null;

  // Only allow alphanumeric characters and limited punctuation
  const sanitized = category.replace(/[^a-zA-Z0-9_-]/g, '');
  
  if (sanitized.length === 0 || sanitized.length > 20) return null;

  return sanitized;
}

/**
 * Validate and sanitize search query
 * @param {string} query - Search query to sanitize
 * @returns {string} Sanitized query
 */
export function sanitizeSearchQuery(query) {
  if (!query || typeof query !== 'string') return '';

  // Remove SQL injection patterns
  let sanitized = query.replace(/['";\\]/g, '');
  
  // Limit length
  sanitized = sanitized.substring(0, 200);

  // Remove control characters
  sanitized = sanitized.replace(/[\x00-\x1f\x7f]/g, '');

  return sanitized.trim();
}

/**
 * Rate limiter for fetch requests
 */
export class RateLimiter {
  constructor(minDelay = 2000) {
    this.minDelay = minDelay;
    this.lastRequest = 0;
  }

  async waitForSlot() {
    const now = Date.now();
    const elapsed = now - this.lastRequest;
    if (elapsed < this.minDelay) {
      await new Promise(resolve => setTimeout(resolve, this.minDelay - elapsed));
    }
    this.lastRequest = Date.now();
  }
}
