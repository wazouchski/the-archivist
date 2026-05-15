import React, { useEffect, useState } from 'react';
import { PERSONAS, setPersonaId } from '../lib/personas.js';

const SEEN_KEY = 'archivist.welcomeSeen.v1';

/**
 * First-launch overlay. Maeve and Cassian introduce themselves, the
 * persona toggle is explained, and there's a deliberately vague nod
 * to the Familiar without revealing its location or trigger.
 *
 * Dismissed for good once she's seen it. Bump the version in SEEN_KEY
 * if you want to show a new welcome after a major update.
 */
export default function WelcomeOverlay() {
  const [seen, setSeen] = useState(() => {
    try { return !!localStorage.getItem(SEEN_KEY); } catch { return true; }
  });

  // Esc to dismiss
  useEffect(() => {
    if (seen) return;
    const onKey = (e) => { if (e.key === 'Escape') dismiss(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [seen]);

  function dismiss(picked) {
    if (picked) setPersonaId(picked);
    try { localStorage.setItem(SEEN_KEY, '1'); } catch {}
    setSeen(true);
  }

  if (seen) return null;

  const M = PERSONAS.maeve;
  const C = PERSONAS.cassian;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-parchment-950/85 backdrop-blur-sm p-4">
      <div className="parchment-card w-full max-w-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="text-center">
          <h1 className="font-medieval text-3xl gold-glow mb-1">Welcome to the Citadel</h1>
          <p className="text-parchment-400 text-sm font-serif italic">
            A hush-lit archive of the world's sacred writings.
          </p>
          <div className="ornate-divider mt-3">&#10040; &#10040; &#10040;</div>
        </div>

        {/* The two introductions */}
        <div className="grid md:grid-cols-2 gap-4">
          <Vignette
            persona={M}
            speech={`Hello, traveler. I'm Maeve — keeper of the central desk and rather fond of these books. If you want a calm read and a dry remark or two, I'm your woman.`}
            onChoose={() => dismiss('maeve')}
          />
          <Vignette
            persona={C}
            speech={`*sets down his cup.* Cassian. I've been here longer than is sensible. I'll tell you a story if you ask for one, and grumble at the ancients while I'm at it. Pick me when you fancy company by a fire.`}
            onChoose={() => dismiss('cassian')}
          />
        </div>

        <div className="text-sm font-serif text-parchment-300 space-y-3 px-1">
          <p>
            You can switch between Maeve and Cassian at any time from the
            top of the chat — they share the same library, only the voice
            changes. Whichever of us is on duty, the rooms of the Citadel
            are yours to walk: <span className="text-gold">The Hall of the Vedas</span>,
            {' '}<span className="text-gold">The Lotus Hall</span>,
            {' '}<span className="text-gold">The Hermetic Chamber</span> —
            you'll find them on the floorplan.
          </p>
          <p className="text-parchment-400">
            <span className="text-gold/80">A small caution.</span> We are
            storytellers. For the exact words of any passage, walk into the
            room and read the page yourself — the books are the authority,
            not us.
          </p>
          <p className="text-parchment-400 italic">
            And one more thing — there are corners of the Citadel that
            reveal themselves only to those who linger. Do keep an eye out.
          </p>
        </div>

        <div className="flex justify-center pt-2">
          <button
            onClick={() => dismiss()}
            className="medieval-btn rounded-sm"
          >
            Enter the Citadel
          </button>
        </div>
      </div>
    </div>
  );
}

function Vignette({ persona, speech, onChoose }) {
  return (
    <button
      onClick={onChoose}
      className="parchment-card p-4 text-left border-gold/30 hover:border-gold transition-colors group"
    >
      <div className="flex items-baseline gap-2 mb-2">
        <span className="text-2xl">{persona.avatar}</span>
        <div>
          <p className="font-medieval text-lg text-gold">{persona.name}</p>
          <p className="text-parchment-500 text-xs italic">{persona.tagline}</p>
        </div>
      </div>
      <p className="text-parchment-200 font-serif text-sm leading-relaxed italic">
        "{speech}"
      </p>
      <p className="text-parchment-400 text-xs font-medieval mt-2 group-hover:text-gold transition-colors">
        Begin with {persona.name} →
      </p>
    </button>
  );
}
