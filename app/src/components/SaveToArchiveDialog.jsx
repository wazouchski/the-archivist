import React, { useEffect, useRef, useState } from 'react';
import {
  saveUserNote, updateUserNote, embedUserNote, listUserRooms
} from '../data/database.js';
import { embedText } from '../lib/ollama.js';
import { importFile, IMPORT_SUPPORTED_DESC } from '../lib/importFile.js';

// Fallback chip set if the seeker has no formal user rooms yet — gives
// her some on-ramp categories without forcing the Create-Room flow.
const COMMON_CATEGORIES = ['Speculations', 'Practices', 'Dreams', 'Marginalia'];

/**
 * Modal for capturing a thought into the archive's personal memory layer.
 * Two modes:
 *   - Free-form note: type a title + body
 *   - Attach a file: drop in a .txt/.md/.html/.json file, optionally edit
 *     the auto-filled title and body, then save
 *
 * Props:
 *   initialTitle    — suggested title (from the prior user question)
 *   initialCategory — default category
 *   initialText     — body to seed the editor with
 *   editingId       — if set, update existing note instead of inserting
 *   onClose(saved)  — called with true if saved, false on cancel
 */
export default function SaveToArchiveDialog({
  initialTitle = '',
  initialCategory = 'Speculations',
  initialText = '',
  editingId = null,
  onClose,
}) {
  const [title, setTitle] = useState(initialTitle);
  const [category, setCategory] = useState(initialCategory);
  const [text, setText] = useState(initialText);
  const [attachedFile, setAttachedFile] = useState(null);   // { name, sizeKB } | null
  const [importing, setImporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);
  const userRooms = useState(() => listUserRooms())[0];

  // Close on Escape
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !saving && !importing) onClose?.(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [saving, importing, onClose]);

  async function handleAttachFile(files) {
    const file = files?.[0];
    if (!file) return;
    setImporting(true);
    setError('');
    try {
      const result = await importFile(file);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      // Autofill — but only overwrite text/title if they're empty. If the
      // user is mid-typing, preserve what she has and prepend the file
      // content under a divider.
      if (!title.trim()) setTitle(result.title);
      if (!text.trim()) {
        setText(result.text);
      } else {
        setText(prev => `${prev}\n\n— from ${file.name} —\n\n${result.text}`);
      }
      setAttachedFile({ name: file.name, sizeKB: Math.round(file.size / 1024) });
    } catch (e) {
      setError(e.message);
    } finally {
      setImporting(false);
    }
  }

  async function handleSave() {
    if (!title.trim() || !text.trim()) {
      setError('Title and content are both required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      let id;
      if (editingId) {
        await updateUserNote(editingId, { title, category, text });
        id = editingId;
      } else {
        id = await saveUserNote({ title, category, text });
      }
      setStatus('embedding');
      try {
        await embedUserNote(id, { title, category, text }, embedText);
      } catch (e) {
        console.warn('Embedding failed but note is saved:', e.message);
      }
      onClose?.(true);
    } catch (e) {
      setError(e.message);
      setStatus('error');
    } finally {
      setSaving(false);
    }
  }

  const busy = saving || importing;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-parchment-950/80 p-4"
         onClick={() => !busy && onClose?.(false)}>
      <div className="parchment-card w-full max-w-2xl p-5 space-y-3"
           onClick={(e) => e.stopPropagation()}>
        <h3 className="font-medieval text-xl text-gold">
          {editingId ? 'Update Note' : 'Save to the Archive'}
        </h3>
        <p className="text-parchment-400 text-xs font-serif italic">
          This will join the archive and be retrievable in future conversations.
        </p>

        <div className="space-y-1">
          <label className="text-parchment-300 text-xs uppercase tracking-widest font-medieval">Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={busy}
            className="medieval-input w-full rounded-sm"
            placeholder="A short name for this thought"
          />
        </div>

        <div className="space-y-2">
          {/* Private notes — kept off the Floorplan, only visible in My Notes */}
          <div>
            <div className="flex items-baseline justify-between">
              <label className="text-parchment-300 text-xs uppercase tracking-widest font-medieval">Private notes</label>
              <span className="text-parchment-500 text-xs font-serif italic">your drawer; not on the Floorplan</span>
            </div>
            <div className="flex gap-2 flex-wrap mt-1">
              {COMMON_CATEGORIES.map(c => (
                <button
                  key={c}
                  onClick={() => setCategory(c)}
                  disabled={busy}
                  className={`text-xs px-2 py-1 rounded-sm border transition-colors font-serif ${
                    category === c
                      ? 'bg-gold/20 border-gold text-gold'
                      : 'border-gold/30 text-parchment-400 hover:border-gold/60'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* User-defined rooms — these are real corners of the Citadel */}
          {userRooms.length > 0 && (
            <div>
              <div className="flex items-baseline justify-between">
                <label className="text-parchment-300 text-xs uppercase tracking-widest font-medieval">Your rooms</label>
                <span className="text-parchment-500 text-xs font-serif italic">shown on the Floorplan</span>
              </div>
              <div className="flex gap-2 flex-wrap mt-1">
                {userRooms.map(r => {
                  const isSel = category.toLowerCase() === r.name.toLowerCase() ||
                                category === `usr/${r.slug}`;
                  return (
                    <button
                      key={r.slug}
                      onClick={() => setCategory(r.name)}
                      disabled={busy}
                      title={r.mood}
                      className={`text-xs px-2 py-1 rounded-sm border transition-colors font-serif ${
                        isSel
                          ? 'bg-gold/20 border-gold text-gold'
                          : 'border-gold/30 text-parchment-200 hover:border-gold/60'
                      }`}
                    >
                      {r.glyph} {r.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Free-form fallback — handles "I want this elsewhere" */}
          <div>
            <label className="text-parchment-300 text-xs uppercase tracking-widest font-medieval">Or type a destination</label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              disabled={busy}
              className="medieval-input rounded-sm text-sm w-full mt-1"
              placeholder="any name — becomes a private notes category"
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-baseline justify-between gap-2">
            <label className="text-parchment-300 text-xs uppercase tracking-widest font-medieval">Content</label>
            <div className="flex items-center gap-2">
              {attachedFile && (
                <span className="text-parchment-500 text-xs font-serif italic">
                  📎 {attachedFile.name} ({attachedFile.sizeKB} KB)
                </span>
              )}
              <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                accept=".txt,.md,.markdown,.html,.htm,.json,text/*"
                onChange={(e) => handleAttachFile(e.target.files)}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={busy}
                title={IMPORT_SUPPORTED_DESC}
                className="text-xs font-medieval text-gold/70 hover:text-gold transition-colors disabled:opacity-50"
              >
                {importing ? 'reading…' : (attachedFile ? '+ another' : '📎 attach a file')}
              </button>
            </div>
          </div>
          <textarea
            value={text}
            onChange={(e) => { setText(e.target.value); if (attachedFile) setAttachedFile(null); }}
            disabled={busy}
            rows={10}
            className="medieval-input w-full rounded-sm font-serif resize-y"
            placeholder="The thought itself — type or paste, or attach a file with the button above"
          />
        </div>

        {error && (
          <p className="text-red-400 text-sm font-serif">{error}</p>
        )}
        {status === 'embedding' && (
          <p className="text-gold/70 text-sm font-serif loading-flicker">
            Indexing for future retrieval...
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            onClick={() => onClose?.(false)}
            disabled={busy}
            className="medieval-btn rounded-sm opacity-70 hover:opacity-100"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={busy || !title.trim() || !text.trim()}
            className="medieval-btn rounded-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? 'Saving...' : (editingId ? 'Update' : 'Save')}
          </button>
        </div>
      </div>
    </div>
  );
}
