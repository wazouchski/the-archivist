import React, { useEffect, useState } from 'react';
import Sidebar from './Sidebar.jsx';
import { getState as getFamiliarState } from '../lib/pet.js';

const SIDEBAR_KEY = 'archivist.sidebarOpen';

/**
 * Main layout component with medieval-themed header, sidebar, and content area
 */
export default function Layout({ children, currentView, onNavigate, documentCount }) {
  // Sidebar open/closed — toggled by the hamburger in the header. Remembered
  // across sessions so she gets her preferred layout back on reload.
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    const v = localStorage.getItem(SIDEBAR_KEY);
    return v === null ? true : v === 'true';
  });
  useEffect(() => {
    localStorage.setItem(SIDEBAR_KEY, String(sidebarOpen));
  }, [sidebarOpen]);

  // The hidden glyph in the footer — pulses faintly until clicked once.
  // After discovery it stays as a small persistent shortcut.
  const [discovered, setDiscovered] = useState(false);
  useEffect(() => {
    try { setDiscovered(!!getFamiliarState().discovered); } catch {}
  }, [currentView]);
  return (
    <div className="min-h-screen bg-parchment-900 flex flex-col">
      {/* Medieval Header */}
      <header className="bg-parchment-950 border-b-2 border-gold px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={() => setSidebarOpen(v => !v)}
            aria-label={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
            title={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
            className="text-gold text-2xl hover:text-gold-light transition-colors leading-none"
          >
            &#9776;
          </button>
          <div>
            <h1 className="font-medieval text-3xl gold-glow tracking-wide leading-tight">
              The Archivist
            </h1>
            <p className="text-parchment-500 text-xs font-serif italic -mt-0.5">
              Offline AI Companion for Sacred Literature
            </p>
          </div>
        </div>
        <div className="text-parchment-300 text-sm font-serif">
          <span className="text-gold">{documentCount}</span> texts in residence
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar Navigation — slide in/out via width transition */}
        <div
          className={`transition-all duration-300 overflow-hidden flex-shrink-0 ${
            sidebarOpen ? 'w-64' : 'w-0'
          }`}
        >
          <Sidebar currentView={currentView} onNavigate={onNavigate} />
        </div>

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-6">
          {children}
        </main>
      </div>

      {/* Footer */}
      <footer className="bg-parchment-950 border-t border-gold/30 px-6 py-3 flex items-center justify-center relative">
        <p className="text-parchment-400 text-xs font-serif">
          <span className="text-gold/60">&#10038;</span>
          {' '}Offline Archive Browser for Sacred-Texts.com{' '}
          <span className="text-gold/60">&#10038;</span>
          {' '}All content sourced from the public domain{' '}
          <span className="text-gold/60">&#10038;</span>
        </p>
        {/* Hidden glyph — a tiny alchemical sigil that pulses until found.
            Once discovered it stays as a quiet shortcut to the Familiar. */}
        <button
          onClick={() => onNavigate('familiar')}
          title={discovered ? 'The Familiar' : ''}
          aria-label="hidden"
          className={`absolute right-3 top-1/2 -translate-y-1/2 text-gold transition-all ${
            discovered ? 'opacity-50 hover:opacity-100 text-base' : 'opacity-20 hover:opacity-80 text-sm familiar-glyph-pulse'
          }`}
          style={{ fontFamily: 'serif' }}
        >
          {/* Alchemical "philosopher's sulfur" — a triangle over a cross */}
          🜍
        </button>
      </footer>
    </div>
  );
}
