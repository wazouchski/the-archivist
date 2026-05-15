/**
 * HTML Sanitizer utility using DOMPurify
 * Strips dangerous content from downloaded HTML for safe display
 */

import DOMPurify from 'dompurify';

// Configure DOMPurify with strict settings for sacred text content
const SANITIZE_CONFIG = {
  // Allowed tags - only safe structural and text formatting tags
  ALLOWED_TAGS: [
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'p', 'br', 'hr',
    'ul', 'ol', 'li',
    'blockquote', 'pre', 'code',
    'em', 'strong', 'i', 'b', 'u', 's',
    'sub', 'sup',
    'table', 'thead', 'tbody', 'tr', 'th', 'td',
    'dl', 'dt', 'dd',
    'span', 'div',
    'a',
    'cite', 'abbr'
  ],
  // Allowed attributes - minimal set
  ALLOWED_ATTR: [
    'href', 'title', 'class', 'id',
    'colspan', 'rowspan',
    'align', 'valign'
  ],
  // Forbid dangerous elements explicitly
  FORBID_TAGS: [
    'script', 'style', 'iframe', 'object', 'embed',
    'form', 'input', 'textarea', 'button', 'select',
    'link', 'meta', 'base', 'applet', 'frame', 'frameset'
  ],
  // Forbid dangerous attributes
  FORBID_ATTR: [
    'onerror', 'onload', 'onclick', 'onmouseover', 'onmouseout',
    'onfocus', 'onblur', 'onsubmit', 'onreset', 'onchange',
    'onkeydown', 'onkeyup', 'onkeypress',
    'style', 'bgcolor', 'background'
  ],
  // Don't allow data: URIs in links
  ALLOW_DATA_ATTR: false,
  // Strip all HTML comments
  REMOVE_COMMENTS: true
};

/**
 * Sanitize HTML content for safe display
 * @param {string} html - Raw HTML content to sanitize
 * @returns {string} Sanitized HTML safe for rendering
 */
export function sanitizeHTML(html) {
  if (!html || typeof html !== 'string') return '';
  
  // Pre-processing: remove any script tags and their content manually as extra safety
  let cleaned = html.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
  
  // Remove event handlers that might be in unusual formats
  cleaned = cleaned.replace(/on\w+\s*=\s*["'][^"']*["']/gi, '');
  cleaned = cleaned.replace(/on\w+\s*=\s*[^\s>]*/gi, '');
  
  // Remove javascript: protocol URLs
  cleaned = cleaned.replace(/javascript\s*:/gi, '');
  
  // Remove vbscript: protocol URLs
  cleaned = cleaned.replace(/vbscript\s*:/gi, '');
  
  // Apply DOMPurify sanitization
  const sanitized = DOMPurify.sanitize(cleaned, SANITIZE_CONFIG);
  
  return sanitized;
}

/**
 * Extract plain text from HTML (for indexing purposes)
 * @param {string} html - HTML content
 * @returns {string} Plain text content
 */
export function extractText(html) {
  if (!html || typeof html !== 'string') return '';
  
  // Use DOMPurify to strip all tags
  const text = DOMPurify.sanitize(html, { ALLOWED_TAGS: [] });
  
  // Normalize whitespace
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Sanitize a URL for safe use in links
 * @param {string} url - URL to sanitize
 * @returns {string|null} Sanitized URL or null if unsafe
 */
export function sanitizeURL(url) {
  if (!url || typeof url !== 'string') return null;
  
  const trimmed = url.trim();
  
  // Only allow http, https, and relative URLs
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  
  // Allow relative paths that don't contain dangerous patterns
  if (trimmed.startsWith('/') && !trimmed.includes('..')) {
    return trimmed;
  }
  
  // Block everything else (javascript:, data:, vbscript:, etc.)
  return null;
}
