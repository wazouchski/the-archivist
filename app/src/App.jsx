import React, { useState, useEffect, useCallback } from 'react';
import Layout from './components/Layout.jsx';
import CategoryBrowser from './components/CategoryBrowser.jsx';
import SearchBar from './components/SearchBar.jsx';
import DocumentList from './components/DocumentList.jsx';
import ContentViewer from './components/ContentViewer.jsx';
import DownloadManager from './components/DownloadManager.jsx';
import ArchivistChat from './components/ArchivistChat.jsx';
import MyNotes from './components/MyNotes.jsx';
import Desk from './components/Desk.jsx';
import Familiar from './components/Familiar.jsx';
import WelcomeOverlay from './components/WelcomeOverlay.jsx';
import {
  initDatabase,
  searchDocuments,
  getDocumentsByCategory,
  getDocument,
  getDocumentByPath,
  getCategories,
  getDocumentCount
} from './data/database.js';

/**
 * Main App component
 * Manages navigation state and database initialization
 */
export default function App() {
  // Navigation state
  const [currentView, setCurrentView] = useState('browse'); // browse, search, download, documentList, viewer
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [categoryDocuments, setCategoryDocuments] = useState([]);
  const [categoryCounts, setCategoryCounts] = useState([]);
  const [documentCount, setDocumentCount] = useState(0);
  const [isSearching, setIsSearching] = useState(false);

  // Database state
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState(null);

  // Initialize database on mount
  useEffect(() => {
    async function init() {
      try {
        await initDatabase();
        setDbReady(true);
        // Load category counts
        const counts = getCategories();
        setCategoryCounts(counts);
        setDocumentCount(getDocumentCount());
      } catch (error) {
        console.error('Database initialization failed:', error);
        setDbError(error.message);
      }
    }
    init();
  }, []);

  // Handle navigation
  const handleNavigate = useCallback((view) => {
    setCurrentView(view);
    setSelectedDocument(null);
    setSelectedCategory(null);
    setSearchResults([]);
    setSearchQuery('');
  }, []);

  // Handle category selection
  const handleSelectCategory = useCallback((category) => {
    setSelectedCategory(category);
    const docs = getDocumentsByCategory(category);
    setCategoryDocuments(docs);
    setCurrentView('documentList');
  }, []);

  // Handle search
  const handleSearch = useCallback((query) => {
    setIsSearching(true);
    setSearchQuery(query);
    
    // Small delay to show loading state
    setTimeout(() => {
      const results = searchDocuments(query);
      setSearchResults(results);
      setIsSearching(false);
      setCurrentView('searchResults');
    }, 300);
  }, []);

  // Handle document selection
  const handleSelectDocument = useCallback((docId) => {
    const doc = getDocument(docId);
    if (doc) {
      setSelectedDocument(doc);
      setCurrentView('viewer');
    }
  }, []);

  // Open a document by its path string — used by clickable citations in
  // chat responses and by anchor clicks inside the reader (TOC → chapter).
  // Returns true if a matching doc was found and opened.
  const handleOpenByPath = useCallback((path) => {
    if (!path) return false;
    const doc = getDocumentByPath(path);
    if (doc) {
      setSelectedDocument(doc);
      setCurrentView('viewer');
      return true;
    }
    return false;
  }, []);

  // Handle back navigation
  const handleBack = useCallback(() => {
    if (currentView === 'viewer') {
      if (searchQuery) {
        setCurrentView('searchResults');
      } else if (selectedCategory) {
        setCurrentView('documentList');
      } else {
        setCurrentView('browse');
      }
      setSelectedDocument(null);
    } else if (currentView === 'documentList' || currentView === 'searchResults') {
      if (searchQuery) {
        setCurrentView('search');
      } else {
        setCurrentView('browse');
      }
      setSelectedCategory(null);
      setSearchResults([]);
    } else {
      setCurrentView('browse');
    }
  }, [currentView, searchQuery, selectedCategory]);

  // Loading state
  if (!dbReady && !dbError) {
    return (
      <div className="min-h-screen bg-parchment-900 flex items-center justify-center">
        <div className="text-center">
          <h1 className="font-medieval text-3xl gold-glow mb-1">The Archivist</h1>
          <p className="text-parchment-500 text-xs font-serif italic mb-4">
            Offline AI Companion for Sacred Literature
          </p>
          <p className="text-parchment-300 loading-flicker font-serif">
            Lighting the candles in the Citadel...
          </p>
          <div className="ornate-divider mt-4">&#10040; &#10040; &#10040;</div>
        </div>
      </div>
    );
  }

  // Error state
  if (dbError) {
    return (
      <div className="min-h-screen bg-parchment-900 flex items-center justify-center">
        <div className="text-center parchment-card p-8 max-w-md">
          <h1 className="font-medieval text-2xl text-red-400 mb-4">Archive Error</h1>
          <p className="text-parchment-300 font-serif mb-4">
            Failed to initialize the archive database:
          </p>
          <p className="text-red-300 text-sm bg-parchment-950 p-3 rounded">
            {dbError}
          </p>
          <button
            onClick={() => window.location.reload()}
            className="medieval-btn rounded-sm mt-4"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  // Render current view content
  const renderContent = () => {
    switch (currentView) {
      case 'browse':
        return (
          <CategoryBrowser
            onSelectCategory={handleSelectCategory}
            categoryCounts={categoryCounts}
          />
        );

      case 'search':
        return (
          <div>
            <div className="mb-6">
              <h2 className="font-medieval text-2xl text-gold mb-2">Search the Archive</h2>
              <p className="text-parchment-400 text-sm font-serif">
                Search through all indexed sacred texts by title or content
              </p>
              <div className="ornate-divider mt-3">&#10040; &#10040; &#10040;</div>
            </div>
            <SearchBar onSearch={handleSearch} isSearching={isSearching} />
          </div>
        );

      case 'searchResults':
        return (
          <div>
            <SearchBar onSearch={handleSearch} isSearching={isSearching} />
            <DocumentList
              documents={searchResults}
              onSelectDocument={handleSelectDocument}
              onBack={handleBack}
              isSearchResult={true}
              searchQuery={searchQuery}
            />
          </div>
        );

      case 'documentList':
        return (
          <DocumentList
            documents={categoryDocuments}
            category={selectedCategory}
            onSelectDocument={handleSelectDocument}
            onBack={handleBack}
            isSearchResult={false}
          />
        );

      case 'download':
        return <DownloadManager />;

      case 'archivist':
        return <ArchivistChat onOpenByPath={handleOpenByPath} />;

      case 'mynotes':
        return <MyNotes />;

      case 'desk':
        return <Desk onOpenById={handleSelectDocument} />;

      case 'familiar':
        return <Familiar onClose={() => handleNavigate('browse')} />;

      case 'viewer':
        return (
          <ContentViewer
            document={selectedDocument}
            onBack={handleBack}
            onOpenByPath={handleOpenByPath}
          />
        );

      default:
        return (
          <CategoryBrowser
            onSelectCategory={handleSelectCategory}
            categoryCounts={categoryCounts}
          />
        );
    }
  };

  return (
    <>
      <Layout
        currentView={currentView}
        onNavigate={handleNavigate}
        documentCount={documentCount}
      >
        {renderContent()}
      </Layout>
      <WelcomeOverlay />
    </>
  );
}
