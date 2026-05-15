import React from 'react';
import { CATEGORIES } from './CategoryBrowser.jsx';

/**
 * List documents filtered by category or search results
 */
export default function DocumentList({ documents, category, onSelectDocument, onBack, isSearchResult, searchQuery }) {
  // Find category info for display
  const categoryInfo = CATEGORIES.find(c => c.code === category);

  return (
    <div>
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-2">
          <button
            onClick={onBack}
            className="medieval-btn rounded-sm text-sm"
          >
            <span>&#8592;</span> Back
          </button>
          {isSearchResult ? (
            <h2 className="font-medieval text-2xl text-gold">
              Search Results for &ldquo;{searchQuery}&rdquo;
            </h2>
          ) : (
            <h2 className="font-medieval text-2xl text-gold flex items-center gap-2">
              {categoryInfo && <span>{categoryInfo.symbol}</span>}
              {categoryInfo ? categoryInfo.name : category}
            </h2>
          )}
        </div>
        <p className="text-parchment-400 text-sm">
          {documents.length} {documents.length === 1 ? 'text' : 'texts'} found
        </p>
        <div className="ornate-divider mt-3">&#10040; &#10040; &#10040;</div>
      </div>

      {/* Document List */}
      {documents.length === 0 ? (
        <div className="parchment-card p-8 text-center">
          <p className="text-parchment-400 font-serif italic text-lg">
            {isSearchResult
              ? 'No texts match your search query.'
              : 'No texts have been indexed in this category yet.'}
          </p>
          <p className="text-parchment-500 text-sm mt-2">
            {isSearchResult
              ? 'Try different keywords or browse by category.'
              : 'Use the Download Manager to fetch texts from sacred-texts.com.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {documents.map(doc => (
            <button
              key={doc.id}
              onClick={() => onSelectDocument(doc.id)}
              className="w-full text-left parchment-card p-4 hover:border-gold transition-all duration-200 group"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <h3 className="font-medieval text-base text-parchment-100 group-hover:text-gold transition-colors">
                    {doc.title}
                  </h3>
                  <p className="text-parchment-500 text-xs mt-1">
                    {doc.path}
                  </p>
                  {doc.snippet && (
                    <p className="text-parchment-300 text-sm mt-2 line-clamp-2 font-serif italic">
                      &ldquo;{doc.snippet}...&rdquo;
                    </p>
                  )}
                </div>
                <span className="text-gold/40 group-hover:text-gold transition-colors flex-shrink-0 text-lg">
                  &#10095;
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
