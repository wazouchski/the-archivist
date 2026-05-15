import React from 'react';
import ArchivePopulator from './ArchivePopulator.jsx';
import { getBookmarkCount } from '../data/database.js';

/**
 * Navigation sidebar with links to Browse, Search, and Download sections.
 * The Desk entry shows a small count of bookmarked books waiting there;
 * the count refreshes on every nav action (which forces a re-render).
 */
export default function Sidebar({ currentView, onNavigate }) {
  // Cheap synchronous sql.js read — refreshes whenever the parent rerenders.
  let deskCount = 0;
  try { deskCount = getBookmarkCount(); } catch { /* db not ready yet */ }

  const navItems = [
    { id: 'archivist', label: 'The Archivist', icon: '🕯️' },
    { id: 'browse', label: 'Browse Archive', icon: '📚' },
    { id: 'search', label: 'Search Texts', icon: '🔍' },
    { id: 'mynotes', label: 'My Notes', icon: '✒️' },
    { id: 'desk', label: 'The Desk', icon: '🔖', badge: deskCount },
    { id: 'download', label: 'Archive Info', icon: '🏛️' },
  ];

  return (
    <aside className="w-64 bg-parchment-950 border-r border-gold/30 flex flex-col">
      {/* Navigation Items */}
      <nav className="flex-1 py-4">
        <div className="px-4 mb-4">
          <p className="text-gold/60 text-xs uppercase tracking-widest font-medieval">
            Navigation
          </p>
        </div>
        <ul className="space-y-1">
          {navItems.map(item => (
            <li key={item.id}>
              <button
                onClick={() => onNavigate(item.id)}
                className={`w-full text-left px-4 py-3 flex items-center gap-3 transition-all duration-200 ${
                  currentView === item.id
                    ? 'sidebar-item-active text-gold'
                    : 'text-parchment-200 hover:text-gold hover:bg-parchment-800/30'
                }`}
              >
                <span className="text-lg">{item.icon}</span>
                <span className="font-medieval text-sm flex-1">{item.label}</span>
                {item.badge > 0 && (
                  <span className="text-xs font-medieval text-gold/80 bg-parchment-800/50 border border-gold/30 rounded-sm px-1.5 py-0.5">
                    {item.badge}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {/* Populator (only renders when local helper service is reachable) */}
      <ArchivePopulator />

      {/* Decorative Bottom Section */}
      <div className="p-4 border-t border-gold/20">
        <div className="ornate-divider">&#10040; &#10040; &#10040;</div>
        <p className="text-parchment-500 text-xs text-center mt-2 font-serif italic">
          &ldquo;In the beginning was the Word&rdquo;
        </p>
      </div>
    </aside>
  );
}
