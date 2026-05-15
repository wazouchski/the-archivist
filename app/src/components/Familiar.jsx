import React, { useEffect, useMemo, useRef, useState } from 'react';
import { computeView, feed, markDiscovered, moodLine, setName } from '../lib/pet.js';
import {
  getRandomChunk,
  listUserRooms,
  saveImportedDocument,
  embedUserNote,
} from '../data/database.js';
import { importFile, IMPORT_SUPPORTED_DESC } from '../lib/importFile.js';
import { embedText } from '../lib/ollama.js';
import CreateRoomDialog from './CreateRoomDialog.jsx';

/**
 * The Familiar — a homunculus in a bell jar. Hidden behind a small
 * footer glyph. Grows as the archive grows; murmurs random passages from
 * the corpus when fed.
 */
export default function Familiar({ onClose }) {
  const [view, setView] = useState(() => computeView());
  const [murmur, setMurmur] = useState(null); // { text, citation } | null
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(view.state.name);

  // Drop-zone + room picker state
  const [rooms, setRooms] = useState(() => listUserRooms());
  const [dragOver, setDragOver] = useState(false);
  const [pendingFile, setPendingFile] = useState(null);    // File awaiting room choice
  const [targetRoom, setTargetRoom] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const fileInputRef = useRef(null);

  // Mark discovered on first open
  useEffect(() => { markDiscovered(); }, []);

  // Refresh stats every few seconds in case she's chatting in another tab
  useEffect(() => {
    const t = setInterval(() => setView(computeView()), 5000);
    return () => clearInterval(t);
  }, []);

  function refreshRooms() { setRooms(listUserRooms()); }

  function handleFeed() {
    feed();
    const chunk = getRandomChunk();
    if (chunk) {
      // Strip the heading prefix the embedder added back at chunk time
      const body = (chunk.text || '').replace(/^[^\n]{1,140}\n\n/, '').trim();
      const sentence = body.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ').slice(0, 280);
      setMurmur({ text: sentence, citation: `${chunk.category || ''} · ${chunk.title || ''}` });
    } else {
      setMurmur({ text: '*the jar is empty, for now.*', citation: '' });
    }
    setView(computeView());
  }

  function saveName() {
    if (nameDraft.trim() && nameDraft !== view.state.name) {
      setName(nameDraft.trim());
      setView(computeView());
    }
    setEditingName(false);
  }

  // ─── Import flow ──────────────────────────────────────────────────

  function handleFilesPicked(files) {
    setImportError('');
    const file = files?.[0];
    if (!file) return;
    // Two-step: stash the file, ask which room to drop it into.
    setPendingFile(file);
    setTargetRoom(rooms[0]?.slug || '');
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragOver(false);
    handleFilesPicked(e.dataTransfer?.files);
  }

  function handleCreateRoomDuringImport() {
    setShowCreateRoom(true);
  }

  async function performImport() {
    if (!pendingFile || !targetRoom) return;
    setImporting(true);
    setImportError('');
    try {
      const result = await importFile(pendingFile);
      if (!result.ok) {
        setImportError(result.error);
        setImporting(false);
        return;
      }
      const id = await saveImportedDocument({
        roomSlug: targetRoom,
        title: result.title,
        text: result.text,
        html: result.html,
        source: result.source,
      });
      // Embed in foreground so the Archivist can quote it next chat.
      // If Ollama isn't reachable we still keep the doc and surface a soft note.
      try {
        await embedUserNote(id, {
          title: result.title,
          category: targetRoom,
          text: result.text,
        }, embedText);
      } catch (e) {
        console.warn('Embedding skipped:', e.message);
        setImportError('Saved — but Ollama is unreachable, so the chat won\'t retrieve from it until you start Ollama.');
      }
      // Feed the Familiar — a passage from the freshly-imported doc
      feed();
      const sample = result.text.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ').slice(0, 280);
      const room = rooms.find(r => r.slug === targetRoom);
      setMurmur({
        text: sample || '*it takes the scroll into the jar with both hands.*',
        citation: room ? `${room.glyph || '✶'} ${room.name} · ${result.title}` : result.title,
      });
      setView(computeView());
      setPendingFile(null);
    } catch (e) {
      setImportError(e.message);
    } finally {
      setImporting(false);
    }
  }

  const { state, stats, earned, score, stage, next, progress, mood } = view;
  const greet = useMemo(() => moodLine(mood), [mood, state.last_seen, state.feed_count]);

  return (
    <div className="max-w-3xl mx-auto">
      <button onClick={onClose} className="medieval-btn rounded-sm mb-4 text-sm opacity-80 hover:opacity-100">
        ← Back
      </button>

      <div className="parchment-card p-6 grid md:grid-cols-[200px_1fr] gap-6">
        {/* The Jar */}
        <div className="flex flex-col items-center">
          <BellJar stage={stage.id} mood={mood} />
          <div className="text-center mt-3">
            {editingName ? (
              <input
                autoFocus
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={saveName}
                onKeyDown={(e) => { if (e.key === 'Enter') saveName(); if (e.key === 'Escape') setEditingName(false); }}
                className="medieval-input rounded-sm text-center font-medieval"
              />
            ) : (
              <button
                onClick={() => { setNameDraft(state.name); setEditingName(true); }}
                className="font-medieval text-xl text-gold hover:underline"
                title="Click to rename"
              >
                {state.name}
              </button>
            )}
            <p className="text-parchment-500 text-xs font-serif italic mt-1">{stage.label}</p>
          </div>
        </div>

        {/* Stats + interaction */}
        <div className="space-y-4">
          <div>
            <div className="flex items-baseline justify-between">
              <h2 className="font-medieval text-2xl text-gold">{stage.name}</h2>
              <span className="text-parchment-500 text-xs font-serif italic">{mood}</span>
            </div>
            <p className="text-parchment-300 font-serif text-sm mt-1">{greet}</p>
          </div>

          {/* Progress to next stage */}
          {next ? (
            <div>
              <div className="flex justify-between text-xs font-medieval text-parchment-400 mb-1">
                <span>Toward {next.name}</span>
                <span>{Math.round(progress * 100)}%</span>
              </div>
              <div className="h-2 rounded-full bg-parchment-900/60 border border-gold/20 overflow-hidden">
                <div
                  className="h-full bg-gold transition-all duration-700"
                  style={{ width: `${progress * 100}%` }}
                />
              </div>
            </div>
          ) : (
            <p className="text-gold/80 text-sm font-medieval italic">
              ✦ Fully grown. {state.name} has read everything.
            </p>
          )}

          {/* Earned-growth stats. Show the bundled-archive totals as a
              quiet aside underneath, so the seeker can see what was
              already in residence without it juicing Hermes's bars. */}
          <div className="grid grid-cols-3 gap-3 text-sm">
            <Stat label="Lore"      value={earned.lore}      note="passages he's been fed" />
            <Stat label="Wisdom"    value={earned.wisdom}    note="your writings" />
            <Stat label="Curiosity" value={earned.curiosity} note="questions asked" />
          </div>
          <p className="text-parchment-500 text-xs font-serif italic text-center">
            The Citadel itself holds {stats.chunks.toLocaleString()} passages in residence.
            Hermes grows from what you bring him.
          </p>

          {/* Actions */}
          <div className="flex gap-2 pt-1">
            <button onClick={handleFeed} className="medieval-btn rounded-sm text-sm">
              ✦ Feed a passage
            </button>
            <p className="text-parchment-500 text-xs font-serif italic self-center">
              Fed {state.feed_count} {state.feed_count === 1 ? 'time' : 'times'}
            </p>
          </div>

          {/* Murmur */}
          {murmur && (
            <div className="parchment-card p-3 border-gold/30 italic text-parchment-200 font-serif text-sm">
              "{murmur.text}"
              {murmur.citation && (
                <div className="text-parchment-500 text-xs mt-1 not-italic">— {murmur.citation}</div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Drop-zone: feed Hermes a scroll */}
      <div
        className={`mt-4 rounded-sm border-2 border-dashed transition-colors p-5 text-center font-serif ${
          dragOver ? 'border-gold bg-gold/10' : 'border-gold/30 bg-parchment-900/30'
        }`}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        <p className="font-medieval text-gold text-base">
          Feed {state.name} a scroll
        </p>
        <p className="text-parchment-400 text-xs italic mt-1">
          {IMPORT_SUPPORTED_DESC} It will be indexed and joins the Archivist's memory.
        </p>
        <input
          type="file"
          ref={fileInputRef}
          className="hidden"
          accept=".txt,.md,.markdown,.html,.htm,.json,text/*"
          onChange={(e) => handleFilesPicked(e.target.files)}
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          className="medieval-btn rounded-sm text-sm mt-3"
        >
          ✦ Choose a file
        </button>
      </div>

      {/* Stage 2: choose a room for the dropped file */}
      {pendingFile && (
        <div className="parchment-card p-4 mt-3 space-y-3 border-gold/60">
          <div>
            <p className="font-medieval text-sm text-gold">
              {state.name} sniffs the scroll: <span className="font-serif italic text-parchment-200">{pendingFile.name}</span>
            </p>
            <p className="text-parchment-400 text-xs font-serif italic mt-0.5">
              Which room should it live in?
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {rooms.map(r => (
              <button
                key={r.slug}
                onClick={() => setTargetRoom(r.slug)}
                disabled={importing}
                className={`text-xs px-2 py-1 rounded-sm border transition-colors font-serif ${
                  targetRoom === r.slug
                    ? 'bg-gold/20 border-gold text-gold'
                    : 'border-gold/30 text-parchment-200 hover:border-gold/60'
                }`}
                title={r.mood}
              >
                {r.glyph} {r.name}
              </button>
            ))}
            <button
              onClick={handleCreateRoomDuringImport}
              disabled={importing}
              className="text-xs px-2 py-1 rounded-sm border border-gold/30 text-parchment-300 hover:border-gold transition-colors font-serif"
            >
              + new room
            </button>
          </div>

          {importError && (
            <p className="text-red-400 text-sm font-serif">{importError}</p>
          )}

          <div className="flex justify-end gap-2">
            <button onClick={() => { setPendingFile(null); setImportError(''); }}
                    disabled={importing}
                    className="medieval-btn rounded-sm text-sm opacity-70 hover:opacity-100">
              Cancel
            </button>
            <button onClick={performImport}
                    disabled={importing || !targetRoom}
                    className="medieval-btn rounded-sm text-sm disabled:opacity-50">
              {importing ? 'Indexing…' : '✦ Feed it'}
            </button>
          </div>
        </div>
      )}

      <p className="text-parchment-500 text-xs font-serif italic text-center mt-4">
        {state.name} was awakened {new Date(state.born_at).toLocaleDateString()}.
        It exists only on this machine.
      </p>

      {showCreateRoom && (
        <CreateRoomDialog
          onClose={(slug) => {
            setShowCreateRoom(false);
            if (slug) {
              refreshRooms();
              setTargetRoom(slug);
            }
          }}
        />
      )}
    </div>
  );
}

function Stat({ label, value, note }) {
  return (
    <div className="parchment-card p-3 text-center">
      <div className="text-parchment-500 text-xs uppercase tracking-widest font-medieval">{label}</div>
      <div className="text-gold font-medieval text-xl">{value}</div>
      <div className="text-parchment-500 text-xs font-serif italic">{note}</div>
    </div>
  );
}

/**
 * Bell-jar SVG that morphs with stage. Pure SVG + CSS animations; no
 * external assets. Stage 0 is a single drifting mote; later stages add
 * a body, head, robes, then a serene posture.
 */
function BellJar({ stage, mood }) {
  // Pre-render bubble dots — drift up gently
  const bubbles = Array.from({ length: 4 }, (_, i) => ({
    cx: 90 + ((i * 17) % 60) - 30,
    delay: i * 0.7,
    size: 1.5 + (i % 3) * 0.4,
  }));

  // Figure parameters per stage
  const figure = renderFigure(stage, mood);

  return (
    <svg viewBox="0 0 180 220" width="180" height="220" className="block">
      <defs>
        <linearGradient id="glass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e0c878" stopOpacity="0.15" />
          <stop offset="40%" stopColor="#e0c878" stopOpacity="0.05" />
          <stop offset="100%" stopColor="#8b6914" stopOpacity="0.2" />
        </linearGradient>
        <radialGradient id="innerLight" cx="50%" cy="70%" r="50%">
          <stop offset="0%" stopColor="#e0c878" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#e0c878" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="figureGlow" cx="50%" cy="50%" r="60%">
          <stop offset="0%" stopColor="#f4e4c1" stopOpacity="0.95" />
          <stop offset="60%" stopColor="#c9a959" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#8b6914" stopOpacity="0" />
        </radialGradient>
        <style>{`
          @keyframes drift {
            0% { transform: translateY(0); opacity: 0; }
            10% { opacity: 0.6; }
            100% { transform: translateY(-110px); opacity: 0; }
          }
          @keyframes pulse-glow {
            0%, 100% { opacity: 0.7; }
            50% { opacity: 1; }
          }
          .jar-bubble { animation: drift 5s linear infinite; transform-origin: center; }
          .pulse { animation: pulse-glow 3.5s ease-in-out infinite; }
        `}</style>
      </defs>

      {/* Base / stand */}
      <ellipse cx="90" cy="208" rx="55" ry="6" fill="#1a0f06" />
      <rect x="40" y="190" width="100" height="14" rx="2" fill="#3d2b1f" stroke="#8b6914" strokeWidth="1" />
      <rect x="45" y="192" width="90" height="3" fill="#5c4a1a" />

      {/* The jar itself — bell shape */}
      <path
        d="M 60 60
           Q 60 30, 90 30
           Q 120 30, 120 60
           L 130 190
           L 50 190 Z"
        fill="url(#glass)"
        stroke="#c9a959"
        strokeWidth="1.5"
        opacity="0.85"
      />
      {/* Cork / stopper */}
      <rect x="76" y="20" width="28" height="14" rx="3" fill="#5c4a1a" stroke="#8b6914" strokeWidth="1" />
      <rect x="78" y="22" width="24" height="3" fill="#3d2b1f" />

      {/* Inner ambient light (fades in with stage) */}
      <ellipse cx="90" cy="150" rx="35" ry="40" fill="url(#innerLight)" opacity={0.3 + stage * 0.12} />

      {/* The figure */}
      <g transform="translate(90 0)" className="pulse">
        {figure}
      </g>

      {/* Bubbles */}
      {bubbles.map((b, i) => (
        <circle
          key={i}
          cx={b.cx}
          cy={180}
          r={b.size}
          fill="#e0c878"
          opacity="0.5"
          className="jar-bubble"
          style={{ animationDelay: `${b.delay}s` }}
        />
      ))}

      {/* Glass highlight */}
      <path d="M 67 50 Q 65 110, 72 175" stroke="#f4e4c1" strokeWidth="1" fill="none" opacity="0.25" />
    </svg>
  );
}

function renderFigure(stage, mood) {
  // Common: a soft glow halo at the figure's "head" position, scaled by stage.
  // Each stage adds geometry.
  const eyeY = 142 - stage * 6;       // moves up as stage grows
  const closedEyes = mood === 'lonely';

  if (stage === 0) {
    // Just a mote / spark, drifting in the lower jar
    return (
      <g>
        <circle cx="0" cy="160" r="6" fill="url(#figureGlow)" />
        <circle cx="0" cy="160" r="2" fill="#f4e4c1" />
      </g>
    );
  }

  if (stage === 1) {
    // Tiny seed-shape with a hint of a head
    return (
      <g>
        <ellipse cx="0" cy="155" rx="10" ry="14" fill="url(#figureGlow)" />
        <circle cx="0" cy="148" r="5" fill="#f4e4c1" opacity="0.95" />
      </g>
    );
  }

  if (stage === 2) {
    // Small humanoid silhouette, curled
    return (
      <g>
        <ellipse cx="0" cy="155" rx="18" ry="26" fill="url(#figureGlow)" opacity="0.65" />
        <ellipse cx="0" cy="160" rx="10" ry="18" fill="#3d2b1f" opacity="0.7" />
        <circle cx="0" cy="145" r="7" fill="#f4e4c1" opacity="0.95" />
        {closedEyes
          ? <path d="M -3 145 q 3 -2 6 0 M -6 145 q 3 -2 6 0" stroke="#3d2b1f" strokeWidth="0.8" fill="none" />
          : <><circle cx="-2" cy="144" r="0.9" fill="#3d2b1f" /><circle cx="2" cy="144" r="0.9" fill="#3d2b1f" /></>}
      </g>
    );
  }

  if (stage === 3) {
    // Half-formed homunculus standing, robe wisps
    return (
      <g>
        <ellipse cx="0" cy="160" rx="24" ry="35" fill="url(#figureGlow)" opacity="0.55" />
        {/* robe */}
        <path d="M -14 180 L -10 145 Q 0 138, 10 145 L 14 180 Z" fill="#5c4a1a" opacity="0.9" />
        <path d="M -14 180 L -10 145 Q 0 138, 10 145 L 14 180 Z" fill="none" stroke="#c9a959" strokeWidth="0.7" opacity="0.6" />
        {/* head */}
        <circle cx="0" cy="135" r="9" fill="#f4e4c1" />
        {closedEyes
          ? <path d="M -3.5 135 q 3.5 -2 7 0 M -7 135 q 3.5 -2 7 0" stroke="#3d2b1f" strokeWidth="0.9" fill="none" />
          : <><circle cx="-2.5" cy="134" r="1" fill="#3d2b1f" /><circle cx="2.5" cy="134" r="1" fill="#3d2b1f" /></>}
        {/* tiny tuft of hair */}
        <path d="M -4 128 q 4 -4 8 0" stroke="#5c4a1a" strokeWidth="1.2" fill="none" />
      </g>
    );
  }

  if (stage === 4) {
    // Slender scribe with a small scroll
    return (
      <g>
        <ellipse cx="0" cy="155" rx="28" ry="42" fill="url(#figureGlow)" opacity="0.5" />
        {/* robe */}
        <path d="M -17 180 L -11 130 Q 0 122, 11 130 L 17 180 Z" fill="#3d2b1f" stroke="#c9a959" strokeWidth="0.7" />
        <path d="M -11 130 L 11 130" stroke="#c9a959" strokeWidth="0.5" opacity="0.6" />
        {/* head */}
        <circle cx="0" cy="118" r="10" fill="#f4e4c1" />
        {closedEyes
          ? <path d="M -3.5 118 q 3.5 -2 7 0 M -7 118 q 3.5 -2 7 0" stroke="#3d2b1f" strokeWidth="0.9" fill="none" />
          : <><circle cx="-3" cy="117" r="1.1" fill="#3d2b1f" /><circle cx="3" cy="117" r="1.1" fill="#3d2b1f" /></>}
        {/* hood/hair */}
        <path d="M -10 110 q 10 -10 20 0" stroke="#5c4a1a" strokeWidth="1.5" fill="none" />
        {/* scroll in hand */}
        <rect x="6" y="150" width="14" height="4" rx="1" fill="#e0c878" />
        <line x1="9" y1="151" x2="17" y2="151" stroke="#5c4a1a" strokeWidth="0.5" />
      </g>
    );
  }

  // stage 5 — Sage
  return (
    <g>
      <ellipse cx="0" cy="150" rx="32" ry="48" fill="url(#figureGlow)" opacity="0.55" />
      {/* halo */}
      <circle cx="0" cy="108" r="14" fill="none" stroke="#e0c878" strokeWidth="0.8" opacity="0.6" />
      {/* robe */}
      <path d="M -19 180 L -13 122 Q 0 112, 13 122 L 19 180 Z" fill="#2d1b0e" stroke="#e0c878" strokeWidth="0.8" />
      <path d="M -13 122 L 13 122" stroke="#e0c878" strokeWidth="0.6" opacity="0.7" />
      {/* head */}
      <circle cx="0" cy="110" r="11" fill="#f4e4c1" />
      {closedEyes
        ? <path d="M -4 110 q 4 -2 8 0 M -8 110 q 4 -2 8 0" stroke="#3d2b1f" strokeWidth="1" fill="none" />
        : <><circle cx="-3.2" cy="109" r="1.2" fill="#3d2b1f" /><circle cx="3.2" cy="109" r="1.2" fill="#3d2b1f" /></>}
      {/* beard */}
      <path d="M -5 117 q 5 8 10 0 q 0 6 -5 6 q -5 0 -5 -6 Z" fill="#f4e4c1" opacity="0.9" />
      {/* hood */}
      <path d="M -11 102 q 11 -16 22 0" stroke="#3d2b1f" strokeWidth="2" fill="none" />
      {/* hands clasped, holding a tiny book */}
      <rect x="-7" y="155" width="14" height="9" rx="1" fill="#5c4a1a" stroke="#e0c878" strokeWidth="0.6" />
      <line x1="0" y1="155" x2="0" y2="164" stroke="#e0c878" strokeWidth="0.4" />
    </g>
  );
}
