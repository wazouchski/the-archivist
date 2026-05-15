import React, { useCallback, useEffect, useRef, useState } from 'react';
import { sanitizeHTML } from '../utils/sanitizer.js';
import { roomFor } from '../lib/floorplan.js';
import {
  isBookmarked,
  addBookmark,
  removeBookmark,
  touchBookmark,
} from '../data/database.js';

/**
 * Display sanitized HTML content of a selected document.
 * Internal anchor clicks are intercepted and routed to onOpenByPath
 * so a TOC's chapter links navigate within the app instead of trying
 * to browse to a non-existent URL.
 */
export default function ContentViewer({ document, onBack, onOpenByPath }) {
  const contentRef = useRef(null);
  const [bookmarked, setBookmarked] = useState(false);

  // Re-read bookmark state whenever the doc changes; also stamp the
  // last-opened time when a bookmarked doc is revisited.
  useEffect(() => {
    if (!document) return;
    const on = isBookmarked(document.id);
    setBookmarked(on);
    if (on) touchBookmark(document.id);
  }, [document?.id]);

  async function toggleBookmark() {
    if (!document) return;
    if (bookmarked) {
      await removeBookmark(document.id);
      setBookmarked(false);
    } else {
      await addBookmark(document.id);
      setBookmarked(true);
    }
  }

  if (!document) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-parchment-400 italic font-serif">
          Select a document to view its contents
        </p>
      </div>
    );
  }

  const sanitizedContent = sanitizeHTML(document.html_content || '');

  /**
   * Resolve an in-page anchor href against the current doc's path so
   * relative refs like "ami02.htm" become absolute archive paths like
   * "/bud/ami/ami02.htm". Anything pointing outside sacred-texts.com is
   * left alone (sanitizer already stripped scripts and javascript: URLs).
   */
  const resolveHref = useCallback((href) => {
    if (!href) return null;
    if (href.startsWith('#')) return null; // intra-doc anchor
    let absolute;
    try {
      absolute = new URL(href, `https://sacred-texts.com${document.path.endsWith('.htm') ? document.path : document.path + '/'}`);
    } catch {
      return null;
    }
    if (!absolute.hostname.endsWith('sacred-texts.com')) return null;
    // Drop the protocol+host; return just the path
    return absolute.pathname;
  }, [document.path]);

  // Intercept clicks on anchors inside the rendered HTML.
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    function onClick(e) {
      const a = e.target.closest('a');
      if (!a || !el.contains(a)) return;
      const href = a.getAttribute('href');
      const path = resolveHref(href);
      if (!path) return; // let it fall through (external / in-doc anchor)
      e.preventDefault();
      const opened = onOpenByPath?.(path);
      if (!opened) {
        // Doc isn't in the archive — surface that quietly
        a.style.opacity = '0.4';
        a.title = 'Not in this archive';
      }
    }
    el.addEventListener('click', onClick);
    return () => el.removeEventListener('click', onClick);
  }, [resolveHref, onOpenByPath, sanitizedContent]);

  return (
    <div className="max-w-4xl mx-auto">
      {/* Navigation Bar */}
      <div className="flex items-center justify-between mb-4">
        <button
          onClick={onBack}
          className="medieval-btn rounded-sm text-sm flex items-center gap-2"
        >
          <span>&#8592;</span> Back to the Floorplan
        </button>
        {(() => {
          const room = roomFor(document.category);
          return (
            <div className="text-parchment-400 text-sm font-serif italic" title={room.mood}>
              you are reading in <span className="text-gold not-italic">{room.glyph} {room.name}</span>
            </div>
          );
        })()}
      </div>

      {/* Document Title */}
      <div className="mb-4 pb-3 border-b border-gold/30 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-medieval text-2xl text-gold">{document.title}</h2>
          <p className="text-parchment-400 text-xs mt-1">
            Path: {document.path}
          </p>
        </div>
        <button
          onClick={toggleBookmark}
          title={bookmarked ? 'Take it off the desk' : 'Set on your desk for later'}
          className={`flex-shrink-0 px-3 py-1.5 rounded-sm border font-medieval text-sm transition-colors ${
            bookmarked
              ? 'bg-gold/20 border-gold text-gold'
              : 'border-gold/30 text-parchment-300 hover:border-gold hover:text-gold'
          }`}
        >
          {bookmarked ? '✦ On the Desk' : '✧ Set on the Desk'}
        </button>
      </div>

      {/* Content Display */}
      <div className="content-viewer rounded-sm overflow-y-auto max-h-[calc(100vh-320px)]">
        <div
          ref={contentRef}
          dangerouslySetInnerHTML={{ __html: sanitizedContent }}
        />
      </div>

      {/* Bottom Ornament */}
      <div className="mt-4 text-center">
        <div className="ornate-divider">&#10053; &#10053; &#10053;</div>
      </div>
    </div>
  );
}
