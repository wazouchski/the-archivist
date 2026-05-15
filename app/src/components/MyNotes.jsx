import React, { useEffect, useState } from 'react';
import { getUserNotes, getDocument, deleteDocument } from '../data/database.js';
import SaveToArchiveDialog from './SaveToArchiveDialog.jsx';

/**
 * Personal-memory view: lists user-authored notes, lets the seeker open,
 * edit, or delete them. Notes are queryable by the Archivist alongside the
 * crawled corpus.
 */
export default function MyNotes() {
  const [notes, setNotes] = useState([]);
  const [openNote, setOpenNote] = useState(null);   // full doc for reader
  const [editing, setEditing] = useState(null);     // { id, title, category, text }
  const [showNew, setShowNew] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    setNotes(getUserNotes());
  }, [refreshTick]);

  function refresh() { setRefreshTick(t => t + 1); }

  function openForReading(id) {
    const doc = getDocument(id);
    setOpenNote(doc);
  }

  function openForEditing(id) {
    const doc = getDocument(id);
    setEditing({
      id: doc.id,
      title: doc.title,
      category: (doc.category || '').replace(/^usr\//, '') || 'Speculations',
      text: doc.indexed_content || '',
    });
  }

  async function handleDelete(id) {
    if (!confirm('Delete this note? It will also be removed from the Archivist\'s memory.')) return;
    await deleteDocument(id);
    if (openNote?.id === id) setOpenNote(null);
    refresh();
  }

  // ── Reader view for a single note ──────────────────────────────────
  if (openNote) {
    return (
      <div className="max-w-3xl mx-auto">
        <button
          onClick={() => setOpenNote(null)}
          className="medieval-btn rounded-sm mb-4 text-sm opacity-80 hover:opacity-100"
        >
          ← Back to My Notes
        </button>
        <div className="parchment-card p-6">
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <h2 className="font-medieval text-2xl text-gold">{openNote.title}</h2>
            <div className="flex gap-2">
              <button
                onClick={() => openForEditing(openNote.id)}
                className="medieval-btn rounded-sm text-sm"
              >
                Edit
              </button>
              <button
                onClick={() => handleDelete(openNote.id)}
                className="medieval-btn rounded-sm text-sm opacity-70 hover:opacity-100 hover:text-red-400"
              >
                Delete
              </button>
            </div>
          </div>
          <p className="text-parchment-500 text-xs font-serif italic mb-4">
            {openNote.category} · {openNote.path}
          </p>
          <div className="text-parchment-100 font-serif leading-relaxed whitespace-pre-wrap">
            {openNote.indexed_content}
          </div>
        </div>
        {editing && (
          <SaveToArchiveDialog
            editingId={editing.id}
            initialTitle={editing.title}
            initialCategory={editing.category}
            initialText={editing.text}
            onClose={(saved) => {
              setEditing(null);
              if (saved) {
                refresh();
                // Re-load the open note to reflect the edits
                setOpenNote(getDocument(openNote.id));
              }
            }}
          />
        )}
      </div>
    );
  }

  // ── List view ──────────────────────────────────────────────────────
  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="font-medieval text-2xl text-gold">My Notes</h2>
          <p className="text-parchment-500 text-xs font-serif italic">
            Your own writings — woven into the archive's memory.
          </p>
        </div>
        <button
          onClick={() => setShowNew(true)}
          className="medieval-btn rounded-sm"
        >
          + New Note
        </button>
      </div>
      <div className="ornate-divider mb-4">&#10040; &#10040; &#10040;</div>

      {notes.length === 0 ? (
        <div className="parchment-card p-6 text-center font-serif text-parchment-400">
          <p className="text-parchment-300">No notes yet.</p>
          <p className="text-parchment-500 text-sm mt-2 italic">
            Save an insight from a chat, or write a fresh thought. The Archivist will remember.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {notes.map(n => (
            <li key={n.id} className="parchment-card p-3 flex items-center justify-between gap-3 hover:border-gold transition-colors">
              <button
                onClick={() => openForReading(n.id)}
                className="text-left flex-1 min-w-0"
              >
                <div className="font-medieval text-parchment-100 truncate">{n.title}</div>
                <div className="text-parchment-500 text-xs font-serif">
                  {n.category.replace(/^usr\//, '')} · {(n.updated_at || n.created_at)?.slice(0, 10)}
                  {n.embedded_at
                    ? <span className="text-green-700/70 ml-2">indexed</span>
                    : <span className="text-gold/40 ml-2 italic">pending index</span>}
                </div>
              </button>
              <div className="flex gap-1 text-xs">
                <button
                  onClick={() => openForEditing(n.id)}
                  className="text-parchment-500 hover:text-gold px-2 py-1"
                  title="Edit"
                >
                  ✎
                </button>
                <button
                  onClick={() => handleDelete(n.id)}
                  className="text-parchment-500 hover:text-red-400 px-2 py-1"
                  title="Delete"
                >
                  ✕
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {showNew && (
        <SaveToArchiveDialog
          onClose={(saved) => {
            setShowNew(false);
            if (saved) refresh();
          }}
        />
      )}
    </div>
  );
}
