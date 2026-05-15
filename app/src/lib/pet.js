/**
 * The Familiar — a hidden Tamagotchi-style homunculus that lives in the
 * archive's basement (figuratively). It "grows" as you feed it: every
 * embedded chunk is a morsel of knowledge, every user note a piece of
 * your own soul, every chat turn a question whispered to it.
 *
 * State persists in localStorage. The pet doesn't die. It just gets
 * sleepy when neglected and contemplative when fed.
 */

import { getArchiveStats } from '../data/database.js';

const STORAGE_KEY = 'archivist.familiar';
const DEFAULT_NAME = 'Hermes';   // homunculus tradition → Trismegistus → Hermes; she can rename

// ─── Stages ──────────────────────────────────────────────────────────
// "Score" is a weighted blend of corpus size + her own contributions.

export const STAGES = [
  { id: 0, name: 'Spark',         min: 0,      label: 'a fleck of light' },
  { id: 1, name: 'Mote',          min: 200,    label: 'a stirring in the jar' },
  { id: 2, name: 'Sprite',        min: 1000,   label: 'a small luminous figure' },
  { id: 3, name: 'Apprentice',    min: 4000,   label: 'a homunculus, half-formed' },
  { id: 4, name: 'Adept',         min: 15000,  label: 'a slender scribe in glass' },
  { id: 5, name: 'Sage',          min: 50000,  label: 'an elder spirit, fully grown' },
];

export function stageFor(score) {
  for (let i = STAGES.length - 1; i >= 0; i--) {
    if (score >= STAGES[i].min) return STAGES[i];
  }
  return STAGES[0];
}

export function nextStage(stage) {
  return STAGES[stage.id + 1] || null;
}

// ─── Persistence ─────────────────────────────────────────────────────

function read() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function write(state) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
}

/**
 * Idempotently bring the pet into existence and update its volatile
 * fields (last_seen). Returns the full state.
 *
 * The first time he wakes up — OR the first time an older save is
 * upgraded — we snapshot the archive's current chunk and user-note
 * counts as a "baseline". His growth score counts only what's added
 * after that, so he starts as a Spark regardless of how much was
 * already in residence when she installed.
 */
export function awaken() {
  const now = Date.now();
  let s = read();
  if (!s) {
    const baseline = currentBaselineStats();
    s = {
      name: DEFAULT_NAME,
      born_at: now,
      last_seen: now,
      last_fed: now,
      chat_turns: 0,
      feed_count: 0,
      discovered: false,
      baseline_chunks: baseline.chunks,
      baseline_userNotes: baseline.userNotes,
    };
  } else {
    s.last_seen = now;
    // Migration for older saves: capture a retroactive baseline so
    // Hermes resets to whatever growth she's earned since install.
    if (s.baseline_chunks === undefined) {
      const b = currentBaselineStats();
      s.baseline_chunks = b.chunks;
      s.baseline_userNotes = b.userNotes;
    }
  }
  write(s);
  return s;
}

/**
 * Sample the archive's current scale. Wrapped in a try/catch because
 * the DB might not be initialized yet at the moment awaken() runs.
 */
function currentBaselineStats() {
  try {
    return getArchiveStats();
  } catch {
    return { chunks: 0, userNotes: 0, documents: 0, categories: 0 };
  }
}

export function getState() {
  return read() || awaken();
}

export function setName(name) {
  const s = getState();
  s.name = name.slice(0, 24);
  write(s);
  return s;
}

/** Mark as discovered the first time she opens the Familiar view. */
export function markDiscovered() {
  const s = getState();
  if (!s.discovered) {
    s.discovered = true;
    write(s);
  }
}

/** Increment chat turn counter. Called by ArchivistChat after each reply. */
export function recordChatTurn() {
  const s = getState();
  s.chat_turns = (s.chat_turns || 0) + 1;
  write(s);
}

/** "Feed" the homunculus — purely cosmetic, but lights it up. */
export function feed() {
  const s = getState();
  s.last_fed = Date.now();
  s.feed_count = (s.feed_count || 0) + 1;
  write(s);
  return s;
}

// ─── Derived view (stats + mood + stage) ─────────────────────────────

/**
 * Compute the full pet "view" — combines persisted state with live
 * archive stats. Re-call this whenever the panel renders.
 */
export function computeView() {
  const state = awaken();
  const stats = getArchiveStats();

  // "Earned growth" = what she's added to the archive since Hermes opened
  // his eyes. The bundled corpus and any pre-existing user notes don't
  // count — he grows from HER feeding, not from the library that was
  // already in the building.
  const newChunks = Math.max(0, stats.chunks - (state.baseline_chunks || 0));
  const newNotes  = Math.max(0, stats.userNotes - (state.baseline_userNotes || 0));

  // Reweight so chunks (which arrive in hundreds per crawl) don't
  // dominate the soul-investment stats. Notes and chats are slower but
  // weigh much more per unit.
  const score = (newChunks * 0.2) + (newNotes * 50) + (state.chat_turns * 10);
  const stage = stageFor(score);
  const next = nextStage(stage);

  // Mood: based on recency of interaction
  const hoursSinceSeen = (Date.now() - state.last_seen) / 36e5;
  const hoursSinceFed  = (Date.now() - state.last_fed)  / 36e5;
  let mood;
  if (state.feed_count === 0 && state.chat_turns === 0) mood = 'newborn';
  else if (hoursSinceSeen > 72) mood = 'lonely';
  else if (hoursSinceFed > 24)  mood = 'hungry';
  else if (hoursSinceFed < 0.05) mood = 'sated';
  else mood = 'contemplative';

  // Progress toward next stage as 0..1
  const progress = next
    ? Math.min(1, (score - stage.min) / (next.min - stage.min))
    : 1;

  return {
    state,
    stats,
    // Earned-since-awakening counters. The pet panel shows these as
    // Lore/Wisdom/Curiosity, since they represent HER feeding rather
    // than the archive's static size.
    earned: {
      lore: newChunks,
      wisdom: newNotes,
      curiosity: state.chat_turns,
    },
    score,
    stage,
    next,
    progress,
    mood,
  };
}

// ─── Lines the Familiar might say ────────────────────────────────────

export const MOOD_LINES = {
  newborn: [
    '(it watches you, blinking slowly.)',
    '*a small breath fogs the glass.*',
    '"...hello?"',
  ],
  contemplative: [
    '"I have been reading."',
    '"There is a passage I keep returning to."',
    '*it traces a finger in the condensation.*',
    '"Have you been well?"',
  ],
  hungry: [
    '"I have read everything in here twice."',
    '"Have you been writing? I should like to read."',
    '*it taps the inside of the glass, politely.*',
  ],
  lonely: [
    '"It has been quiet for some time."',
    '*it has folded itself into a small shape and gone still.*',
    '"Did you go away? You came back."',
  ],
  sated: [
    '"Mmm. New words. Thank you."',
    '*it is turning the new passage over and over in its small hands.*',
    '"This one is good. I shall keep it close."',
  ],
};

export function moodLine(mood) {
  const lines = MOOD_LINES[mood] || MOOD_LINES.contemplative;
  return lines[Math.floor(Math.random() * lines.length)];
}
