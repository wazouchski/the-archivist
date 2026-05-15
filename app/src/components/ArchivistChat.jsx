import React, { useEffect, useRef, useState } from 'react';
import { chatStream, probeOllama, getOllamaConfig } from '../lib/ollama.js';
import {
  PERSONAS,
  getPersonaId,
  setPersonaId,
  composeSystemPrompt,
  scrubExternalRefs,
} from '../lib/personas.js';
import { retrieveContext } from '../lib/rag.js';
import { recordChatTurn } from '../lib/pet.js';
import SaveToArchiveDialog from './SaveToArchiveDialog.jsx';

/**
 * The Archivist chat. Persona toggle in the header, message list, input
 * box. Each assistant message keeps its retrieved sources for inspection.
 */
export default function ArchivistChat({ onOpenByPath }) {
  const [personaId, setPersona] = useState(getPersonaId());
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [ollamaState, setOllamaState] = useState({ probing: true });
  const [saveDialog, setSaveDialog] = useState(null); // { title, text } or null
  const abortRef = useRef(null);
  const scrollerRef = useRef(null);

  // Probe Ollama on mount so we can show a setup prompt if it isn't reachable.
  useEffect(() => {
    (async () => {
      const probe = await probeOllama();
      setOllamaState({ probing: false, ...probe });
    })();
  }, []);

  // Keep scrolled to bottom as new tokens arrive
  useEffect(() => {
    scrollerRef.current?.scrollTo({ top: scrollerRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, thinking]);

  function changePersona(id) {
    setPersonaId(id);
    setPersona(id);
  }

  /**
   * Open the save dialog seeded from a specific assistant message.
   * Pulls the immediately preceding user message as the suggested title.
   */
  function handleSaveMessage(assistantIdx) {
    const a = messages[assistantIdx];
    if (!a || a.role !== 'assistant') return;
    let question = '';
    for (let i = assistantIdx - 1; i >= 0; i--) {
      if (messages[i].role === 'user') { question = messages[i].content; break; }
    }
    const suggestedTitle = question.length > 80 ? question.slice(0, 80) + '...' : question;
    const body = question
      ? `${question}\n\n${a.content}`
      : a.content;
    setSaveDialog({ title: suggestedTitle || 'Note from the Archivist', text: body });
  }

  async function handleSend() {
    const q = input.trim();
    if (!q || thinking) return;
    setInput('');

    const userMsg = { role: 'user', content: q };
    const placeholder = { role: 'assistant', content: '', sources: [], pending: true };
    setMessages(prev => [...prev, userMsg, placeholder]);
    setThinking(true);

    const ac = new AbortController();
    abortRef.current = ac;

    try {
      // Recent history is folded into named-book detection (not into the
      // embedding query — that stays focused on the current turn). This
      // catches follow-ups like "where can I find that book?" where the
      // book was named in a prior assistant reply.
      const historyText = messages
        .slice(-6) // last few turns each side
        .filter(m => (m.role === 'user' || m.role === 'assistant') && !m.pending)
        .map(m => m.content)
        .join(' ');
      const { contextText, sources, books } = await retrieveContext(q, { k: 6, historyText });
      const systemMsg = { role: 'system', content: composeSystemPrompt(personaId, contextText) };

      // History sent to Ollama: every prior assistant + user turn, but NOT
      // any prior system messages — we recompose system each turn with fresh
      // retrieval grounded in the current question.
      const history = messages
        .filter(m => m.role === 'user' || (m.role === 'assistant' && !m.pending))
        .map(m => ({ role: m.role, content: m.content }));

      const turnMessages = [systemMsg, ...history, userMsg];

      // Stream tokens into the placeholder. We scrub on every render
      // so an external URL never even briefly appears on screen if the
      // model leaks one.
      let acc = '';
      await chatStream({
        messages: turnMessages,
        signal: ac.signal,
        onToken: (t) => {
          acc += t;
          const display = scrubExternalRefs(acc);
          setMessages(prev => {
            const out = [...prev];
            const idx = out.length - 1;
            out[idx] = { ...out[idx], content: display };
            return out;
          });
        },
      });

      // Finalize: scrub once more for safety, attach sources + books,
      // drop pending flag.
      const finalContent = scrubExternalRefs(acc);
      setMessages(prev => {
        const out = [...prev];
        const idx = out.length - 1;
        out[idx] = { ...out[idx], content: finalContent, sources, books, pending: false };
        return out;
      });
      // Feed the Familiar — every question whispered to the archive
      // increments its Curiosity stat.
      try { recordChatTurn(); } catch {}
    } catch (err) {
      setMessages(prev => {
        const out = [...prev];
        const idx = out.length - 1;
        out[idx] = {
          role: 'assistant',
          content: `*The candle gutters.* I couldn't reach the model — ${err.message}`,
          sources: [],
          pending: false,
          error: true,
        };
        return out;
      });
    } finally {
      setThinking(false);
      abortRef.current = null;
    }
  }

  function handleAbort() {
    abortRef.current?.abort();
  }

  // ── Render ──────────────────────────────────────────────────────────

  if (ollamaState.probing) {
    return (
      <div className="text-center text-parchment-300 font-serif p-12">
        <p className="loading-flicker">Listening for the model...</p>
      </div>
    );
  }

  if (!ollamaState.ok) {
    return <OllamaSetupHelp state={ollamaState} onRetry={() => location.reload()} />;
  }
  if (!ollamaState.haveChat || !ollamaState.haveEmbed) {
    return <MissingModelsHelp state={ollamaState} onRetry={() => location.reload()} />;
  }

  const persona = PERSONAS[personaId];

  return (
    <div className="max-w-3xl mx-auto flex flex-col" style={{ height: 'calc(100vh - 180px)' }}>
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="font-medieval text-2xl text-gold">
            {persona.avatar} The Citadel Atrium
          </h2>
          <p className="text-parchment-500 text-xs font-serif italic">
            {persona.name} is a storyteller — for the exact words, walk into the room she names.
          </p>
        </div>
        <PersonaToggle current={personaId} onChange={changePersona} />
      </div>

      {/* Message list */}
      <div
        ref={scrollerRef}
        className="flex-1 overflow-y-auto parchment-card p-4 mb-3 space-y-4"
      >
        {messages.length === 0 && <EmptyState persona={persona} />}
        {messages.map((m, i) => (
          <Message
            key={i}
            message={m}
            persona={persona}
            onOpenByPath={onOpenByPath}
            onSave={m.role === 'assistant' && !m.pending && !m.error
              ? () => handleSaveMessage(i)
              : null}
          />
        ))}
        {thinking && (
          <div className="text-parchment-400 text-sm font-serif italic loading-flicker">
            {persona.name} is thinking...
          </div>
        )}
      </div>

      {/* Input */}
      <div className="flex gap-2">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
          }}
          placeholder="Ask the archive..."
          rows={2}
          disabled={thinking}
          className="medieval-input flex-1 rounded-sm font-serif"
        />
        <button
          onClick={thinking ? handleAbort : handleSend}
          disabled={!thinking && !input.trim()}
          className="medieval-btn rounded-sm disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {thinking ? 'Stop' : 'Send'}
        </button>
      </div>

      {saveDialog && (
        <SaveToArchiveDialog
          initialTitle={saveDialog.title}
          initialText={saveDialog.text}
          onClose={() => setSaveDialog(null)}
        />
      )}
    </div>
  );
}

// ── Subcomponents ───────────────────────────────────────────────────────

function PersonaToggle({ current, onChange }) {
  return (
    <div className="flex gap-1 text-xs font-medieval">
      {Object.values(PERSONAS).map(p => (
        <button
          key={p.id}
          onClick={() => onChange(p.id)}
          title={p.tagline}
          className={`px-3 py-1.5 rounded-sm border transition-all ${
            current === p.id
              ? 'bg-gold/20 border-gold text-gold'
              : 'border-gold/30 text-parchment-400 hover:border-gold/60'
          }`}
        >
          {p.avatar} {p.name}
        </button>
      ))}
    </div>
  );
}

function EmptyState({ persona }) {
  const prompts = persona.id === 'maeve'
    ? [
        '"What does the Bhagavad Gita say about duty?"',
        '"Compare the silence of the Tao with the silence of Zen."',
        '"Tell me a passage about loss."',
      ]
    : [
        '"Tell me the story of the Buddha and the mustard seed."',
        '"What did the Egyptians think happens to the heart?"',
        '"Read me something curious about the dawn."',
      ];
  return (
    <div className="text-center text-parchment-400 font-serif py-8 space-y-3">
      <p className="text-parchment-300 italic">
        {persona.name} waits, listening.
      </p>
      <p className="text-parchment-500 text-xs">Try asking:</p>
      <div className="space-y-1 text-sm text-parchment-300">
        {prompts.map((p, i) => <p key={i}>{p}</p>)}
      </div>
    </div>
  );
}

function Message({ message, persona, onSave, onOpenByPath }) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] px-4 py-2 rounded-sm bg-gold/15 border border-gold/30 text-parchment-100 font-serif whitespace-pre-wrap">
          {message.content}
        </div>
      </div>
    );
  }
  return (
    <div className="flex justify-start">
      <div className="max-w-[90%] space-y-2">
        <div className="px-4 py-3 rounded-sm bg-parchment-900/40 border border-gold/20 text-parchment-100 font-serif whitespace-pre-wrap leading-relaxed">
          <span className="text-gold/60 text-xs font-medieval mr-2">{persona.avatar} {persona.name}:</span>
          {message.content
            ? renderWithCitations(message.content, onOpenByPath)
            : <em className="text-parchment-500">...</em>}
        </div>
        {message.books && message.books.length > 0 && (
          <BooksReferenced books={message.books} onOpenByPath={onOpenByPath} />
        )}
        <div className="flex items-center gap-3">
          {message.sources && message.sources.length > 0 && (
            <Sources sources={message.sources} onOpenByPath={onOpenByPath} />
          )}
          {onSave && (
            <button
              onClick={onSave}
              className="text-xs font-medieval text-gold/60 hover:text-gold transition-colors"
              title="Save this exchange to your archive"
            >
              ✦ Save to Archive
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * "Books referenced" row — surfaces the TOC of each distinct book that the
 * retrieved chunks came from, so the seeker can jump straight to a full
 * table of contents and browse the whole text rather than only the
 * single chapter the model happened to cite.
 */
function BooksReferenced({ books, onOpenByPath }) {
  // De-prefix the book titles when they look like sacred-texts.com's
  // "Foo Index | Internet Sacred Text Archive" pattern.
  const clean = (t) => (t || '')
    .replace(/\s*\|\s*Internet Sacred Text Archive\s*$/i, '')
    .replace(/\s*Index\s*$/i, '');
  return (
    <div className="flex flex-wrap gap-2 items-center text-xs font-serif">
      <span className="text-gold/60 font-medieval">📖 Books in these passages:</span>
      {books.slice(0, 5).map(b => (
        <button
          key={b.tocPath}
          onClick={() => onOpenByPath?.(b.tocPath)}
          title={`Open the table of contents: ${b.tocPath}`}
          className="px-2 py-0.5 rounded-sm border border-gold/30 text-parchment-200 hover:border-gold hover:text-gold transition-colors"
        >
          {clean(b.title)}
          <span className="text-gold/40 ml-1">·</span>
          <span className="text-parchment-500 ml-1">TOC</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Walk an assistant message body and turn any archive paths it mentions
 * into clickable links. Catches both:
 *   - bare paths like /bud/ami/ami03.htm
 *   - parenthesised citations like (Buddhism · Amitabha · /bud/ami/ami03.htm)
 * The path is the active part either way.
 */
function renderWithCitations(text, onOpenByPath) {
  if (!onOpenByPath) return text;
  // Match archive paths: starts with /, two+ segments, ends with .htm or path segment
  const pathRe = /(\/[a-z][a-z0-9]*(?:\/[A-Za-z0-9._-]+)+\.htm)/g;
  const parts = [];
  let lastIdx = 0;
  let m;
  while ((m = pathRe.exec(text)) !== null) {
    if (m.index > lastIdx) parts.push(text.slice(lastIdx, m.index));
    const path = m[1];
    parts.push(
      <button
        key={`${m.index}-${path}`}
        onClick={() => onOpenByPath(path)}
        className="text-gold/90 hover:text-gold underline decoration-dotted underline-offset-2 transition-colors"
        title={`Open ${path}`}
      >
        {path}
      </button>
    );
    lastIdx = m.index + path.length;
  }
  if (lastIdx < text.length) parts.push(text.slice(lastIdx));
  return parts.length > 0 ? parts : text;
}

function Sources({ sources, onOpenByPath }) {
  const [open, setOpen] = useState(false);
  return (
    <details
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="text-xs"
    >
      <summary className="cursor-pointer text-gold/60 hover:text-gold font-medieval inline-block">
        {open ? '▾' : '▸'} {sources.length} sources
      </summary>
      <ul className="mt-2 pl-3 space-y-1.5 border-l border-gold/20">
        {sources.map(s => (
          <li key={s.id} className="font-serif text-parchment-400">
            <span className="text-gold/80">{s.categoryLabel}</span>
            {' · '}
            {onOpenByPath && s.path && !s.is_user_authored ? (
              <button
                onClick={() => onOpenByPath(s.path)}
                className="text-parchment-200 hover:text-gold underline decoration-dotted underline-offset-2 transition-colors text-left"
                title={`Open ${s.path}`}
              >
                {s.title}
              </button>
            ) : (
              <span className="text-parchment-300">{s.title}</span>
            )}
            {' · '}
            <span className="text-parchment-500">{s.score.toFixed(2)}</span>
            <div className="text-parchment-500 italic text-xs mt-0.5 line-clamp-2">
              {s.snippet}
            </div>
          </li>
        ))}
      </ul>
    </details>
  );
}

function OllamaSetupHelp({ state, onRetry }) {
  const cfg = getOllamaConfig();
  return (
    <div className="max-w-2xl mx-auto parchment-card p-6 mt-4 space-y-4">
      <h2 className="font-medieval text-xl text-gold">The Archivist is unreachable</h2>
      <p className="text-parchment-300 font-serif text-sm">
        I couldn't reach an Ollama server at <code className="text-gold">{cfg.baseUrl}</code>.
        {state.error ? <> The error was: <em className="text-parchment-500">{state.error}</em></> : null}
      </p>
      <div className="space-y-2 text-sm text-parchment-300 font-serif">
        <p>To bring the Archivist to life:</p>
        <ol className="list-decimal list-inside space-y-1 text-parchment-400">
          <li>Install Ollama from <span className="text-gold">https://ollama.com</span></li>
          <li>Open a terminal and run <code className="text-gold">ollama pull qwen2.5:7b-instruct-q4_K_M</code></li>
          <li>Run <code className="text-gold">ollama pull nomic-embed-text</code></li>
          <li>
            If the browser blocks cross-origin requests, set the env var{' '}
            <code className="text-gold">OLLAMA_ORIGINS=*</code> and restart Ollama.
          </li>
        </ol>
      </div>
      <button onClick={onRetry} className="medieval-btn rounded-sm">Try again</button>
    </div>
  );
}

function MissingModelsHelp({ state, onRetry }) {
  const cfg = getOllamaConfig();
  return (
    <div className="max-w-2xl mx-auto parchment-card p-6 mt-4 space-y-4">
      <h2 className="font-medieval text-xl text-gold">Ollama is reachable, but the models aren't loaded</h2>
      <p className="text-parchment-300 font-serif text-sm">
        I found the server, but I need both a chat model and an embedding model installed.
      </p>
      <div className="text-sm text-parchment-400 font-serif space-y-1">
        {!state.haveChat && (
          <p>• Run <code className="text-gold">ollama pull {cfg.chatModel}</code></p>
        )}
        {!state.haveEmbed && (
          <p>• Run <code className="text-gold">ollama pull {cfg.embedModel}</code></p>
        )}
      </div>
      <button onClick={onRetry} className="medieval-btn rounded-sm">Try again</button>
    </div>
  );
}
