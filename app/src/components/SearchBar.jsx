import React, { useState } from 'react';
import { sanitizeSearchQuery } from '../utils/security.js';

/**
 * Search input component with medieval styling
 * Searches indexed_content in the database
 */
export default function SearchBar({ onSearch, isSearching }) {
  const [query, setQuery] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const sanitized = sanitizeSearchQuery(query);
    if (sanitized.length > 0) {
      onSearch(sanitized);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      handleSubmit(e);
    }
  };

  return (
    <div className="mb-6">
      <form onSubmit={handleSubmit} className="flex gap-3">
        <div className="flex-1 relative">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search the sacred archives..."
            className="medieval-input w-full rounded-sm pr-10"
            aria-label="Search texts"
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gold/40">
            &#128270;
          </span>
        </div>
        <button
          type="submit"
          disabled={isSearching || query.trim().length === 0}
          className="medieval-btn rounded-sm disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSearching ? (
            <span className="loading-flicker">Searching...</span>
          ) : (
            'Search'
          )}
        </button>
      </form>
      <p className="text-parchment-500 text-xs mt-2 italic">
        Search through titles and content of all indexed sacred texts
      </p>
    </div>
  );
}
