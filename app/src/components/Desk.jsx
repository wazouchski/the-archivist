import React, { useEffect, useState } from 'react';
import {
  listBookmarks,
  removeBookmark,
  setBookmarkNote,
} from '../data/database.js';
import { roomFor } from '../lib/floorplan.js';

/**
 * The Desk — books the seeker has set aside to come back to. Lives as
 * its own nav entry, but it's really just a curated view over the
 * bookmarks table joined to documents. Click a book → opens it in the
 * reader. The reader stamps last_opened_at on visit, which re-sorts the
 * desk so most-recently-opened comes to the top.
 */
export default function Desk({ onOpenById }) {
  const [items, setItems] = useState([]);
  const [editingNoteFor, setEditingNoteFor] = useState(null);   // doc_id or null
  const [noteDraft, setNoteDraft] = useState('');

  useEffect(() => { refresh(); }, []);

  function refresh() { setItems(listBookmarks()); }

  async function handleRemove(docId) {
    await removeBookmark(docId);
    refresh();
  }

  function startEditNote(item) {
    setEditingNoteFor(item.document_id);
    setNoteDraft(item.note || '');
  }

  async function saveNote() {
    await setBookmarkNote(editingNoteFor, noteDraft.trim() || null);
    setEditingNoteFor(null);
    refresh();
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-6">
        <h2 className="font-medieval text-2xl text-gold">Your Desk</h2>
        <p className="text-parchment-400 text-sm font-serif italic">
          Books you've set aside to come back to.
        </p>
        <div className="ornate-divider mt-3">&#10040; &#10040; &#10040;</div>
      </div>

      {items.length === 0 ? (
        <div className="parchment-card p-8 text-center font-serif text-parchment-400">
          <p className="text-parchment-300 mb-2">The desk is bare.</p>
          <p className="text-parchment-500 text-sm italic">
            While reading any document, click <b className="text-gold">✧ Set on the Desk</b> in
            the title bar. It will wait for you here.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map(item => {
            const room = roomFor(item.category);
            const isEditing = editingNoteFor === item.document_id;
            return (
              <li
                key={item.document_id}
                className="parchment-card p-4 hover:border-gold transition-colors group"
              >
                <div className="flex items-start gap-3">
                  <span className="text-2xl flex-shrink-0">{room.glyph}</span>
                  <div className="min-w-0 flex-1">
                    <button
                      onClick={() => onOpenById?.(item.document_id)}
                      className="text-left w-full"
                    >
                      <p className="font-medieval text-parchment-100 group-hover:text-gold transition-colors">
                        {cleanTitle(item.title)}
                      </p>
                      <p className="text-parchment-500 text-xs font-serif italic mt-0.5">
                        {room.name} &middot; set down {timeAgo(item.added_at)}
                        {item.last_opened_at && item.last_opened_at !== item.added_at && (
                          <> &middot; last opened {timeAgo(item.last_opened_at)}</>
                        )}
                      </p>
                    </button>

                    {/* Note line — either a small italic blurb, or an editor */}
                    {!isEditing && item.note && (
                      <p
                        className="text-parchment-300 text-sm font-serif italic mt-2 cursor-text"
                        onClick={() => startEditNote(item)}
                        title="Click to edit"
                      >
                        "{item.note}"
                      </p>
                    )}
                    {isEditing && (
                      <div className="mt-2 space-y-1">
                        <textarea
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          rows={2}
                          autoFocus
                          className="medieval-input w-full rounded-sm font-serif text-sm"
                          placeholder="A line about why you set this aside…"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveNote(); }
                            if (e.key === 'Escape') setEditingNoteFor(null);
                          }}
                        />
                        <div className="flex gap-2 justify-end">
                          <button
                            onClick={() => setEditingNoteFor(null)}
                            className="text-xs font-medieval text-parchment-500 hover:text-parchment-300"
                          >
                            cancel
                          </button>
                          <button
                            onClick={saveNote}
                            className="text-xs font-medieval text-gold/80 hover:text-gold"
                          >
                            save note
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex gap-1 text-xs flex-shrink-0">
                    {!isEditing && !item.note && (
                      <button
                        onClick={() => startEditNote(item)}
                        className="text-parchment-500 hover:text-gold px-2 py-1 font-medieval"
                        title="Add a note"
                      >
                        ✎
                      </button>
                    )}
                    <button
                      onClick={() => handleRemove(item.document_id)}
                      className="text-parchment-500 hover:text-red-400 px-2 py-1"
                      title="Take it off the desk"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// Sacred-texts.com appends " | Internet Sacred Text Archive" to most
// titles; lop it off so the Desk reads cleanly.
function cleanTitle(t) {
  return (t || '')
    .replace(/\s*\|\s*Internet Sacred Text Archive\s*$/i, '')
    .trim() || '(untitled)';
}

function timeAgo(iso) {
  if (!iso) return '';
  // SQLite gives "2026-05-13 17:02:33" UTC — parse as such.
  const d = new Date(iso.replace(' ', 'T') + 'Z');
  if (isNaN(d.getTime())) return iso;
  const secs = Math.max(0, Math.round((Date.now() - d.getTime()) / 1000));
  if (secs < 60) return 'just now';
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString();
}
