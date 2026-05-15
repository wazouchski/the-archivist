import React, { useEffect, useState } from 'react';
import { createUserRoom } from '../data/database.js';

const GLYPHS = ['✶', '🜍', '🜔', '⌬', '☉', '☽', '🜃', '🜂', '⚝', '✺', '⌾', '⌭', '𓂀', '☥', '🪶', '🌿', '🪷', '🕯', '📜', '🧭'];

/**
 * Modal for creating a new user-defined room. Lightweight: name + glyph
 * + mood. The room's slug is derived from the name. Returns the created
 * slug via onClose(slug) when saved, or null on cancel.
 */
export default function CreateRoomDialog({ onClose, initialName = '' }) {
  const [name, setName] = useState(initialName);
  const [glyph, setGlyph] = useState('✶');
  const [mood, setMood] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !saving) onClose?.(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [saving, onClose]);

  async function handleCreate() {
    if (!name.trim()) {
      setError('A room needs a name.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const slug = await createUserRoom({ name, glyph, mood });
      onClose?.(slug);
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-parchment-950/80 p-4"
         onClick={() => !saving && onClose?.(null)}>
      <div className="parchment-card w-full max-w-md p-5 space-y-3"
           onClick={(e) => e.stopPropagation()}>
        <h3 className="font-medieval text-xl text-gold">Carve a new room</h3>
        <p className="text-parchment-400 text-xs font-serif italic">
          Your own corner of the Citadel. Reference material you drop here
          joins the Archivist's memory.
        </p>

        <div className="space-y-1">
          <label className="text-parchment-300 text-xs uppercase tracking-widest font-medieval">Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={saving}
            autoFocus
            className="medieval-input w-full rounded-sm"
            placeholder="e.g. Aunt Mira's Journals"
            onKeyDown={(e) => { if (e.key === 'Enter') handleCreate(); }}
          />
        </div>

        <div className="space-y-1">
          <label className="text-parchment-300 text-xs uppercase tracking-widest font-medieval">Glyph</label>
          <div className="flex flex-wrap gap-1.5">
            {GLYPHS.map(g => (
              <button
                key={g}
                onClick={() => setGlyph(g)}
                disabled={saving}
                className={`text-lg w-9 h-9 rounded-sm border transition-colors flex items-center justify-center ${
                  glyph === g
                    ? 'bg-gold/20 border-gold text-gold'
                    : 'border-gold/30 text-parchment-300 hover:border-gold/60'
                }`}
              >{g}</button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-parchment-300 text-xs uppercase tracking-widest font-medieval">Mood (optional)</label>
          <input
            type="text"
            value={mood}
            onChange={(e) => setMood(e.target.value)}
            disabled={saving}
            className="medieval-input w-full rounded-sm"
            placeholder="e.g. brown ink and pressed flowers"
          />
          <p className="text-parchment-500 text-xs italic">
            A short atmospheric line, shown on hover.
          </p>
        </div>

        {error && (
          <p className="text-red-400 text-sm font-serif">{error}</p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button onClick={() => onClose?.(null)} disabled={saving}
                  className="medieval-btn rounded-sm opacity-70 hover:opacity-100">
            Cancel
          </button>
          <button onClick={handleCreate} disabled={saving || !name.trim()}
                  className="medieval-btn rounded-sm disabled:opacity-50">
            {saving ? 'Creating…' : 'Carve it'}
          </button>
        </div>
      </div>
    </div>
  );
}
