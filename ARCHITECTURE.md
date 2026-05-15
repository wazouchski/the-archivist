# Architecture — The Archivist (Offline AI Companion for Sacred Literature)

> Living design doc. Owns the contract between the crawl pipeline, the
> bundled archive, and the chat/RAG layer. Edit before coding when something
> changes shape.

## Goals

1. **Complete offline mirror** of sacred-texts.com (public-domain content).
2. **Conversational Archivist companion** that answers questions strictly
   from the mirrored corpus, in a theater-of-the-mind RP voice.
3. **Personal memory layer** — her own notes and chat-distilled insights
   live in the same retrieval index, so the Archivist remembers what she's
   been thinking about.
4. **Runs on her PC**, no cloud, no recurring cost. Single-user.

## Target hardware

| Part | Spec | Implication |
|---|---|---|
| CPU | Intel i5 8400 (6c/6t, 2.8 GHz) | Plenty for embeddings + UI |
| RAM | 16 GB DDR4 | Sufficient; Ollama uses VRAM, not RAM |
| GPU | RTX 4060 (8 GB nominal; reads 4 GB — **verify**) | Decides max model size |
| Storage | not visible | Need ~5 GB free for models + corpus |

**Action**: run `nvidia-smi` on her machine to confirm VRAM. The build plan
assumes 8 GB but degrades gracefully to 4 GB.

## System layout

```
┌──────────────────────────────────────────────────────────────┐
│  Browser (PWA at http://localhost:4173 or installed)         │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  React UI                                              │  │
│  │  • Browse / Search / Reader (existing)                 │  │
│  │  • NEW: "Speak with the Archivist" chat view           │  │
│  │  ──────────────────────────────────────                │  │
│  │  RAG runtime (in the page)                             │  │
│  │  1. embed query  ── POST /api/embeddings ──┐           │  │
│  │  2. SQL: top-K chunks by cosine similarity │           │  │
│  │  3. compose system + context + user prompt │           │  │
│  │  4. stream completion  ── POST /api/chat ──┤           │  │
│  └────────────────────────────────────────────┼───────────┘  │
│  ┌──────────────────────────────────┐         │              │
│  │  archive.db  (sql.js + IndexedDB)│         │              │
│  │   • documents                    │         │              │
│  │   • chunks (text, embedding)     │         │              │
│  │   • archive_metadata             │         │              │
│  └──────────────────────────────────┘         │              │
└────────────────────────────────────────────────┼──────────────┘
                                                 │
                                                 ▼
                            ┌──────────────────────────────────┐
                            │  Ollama @ localhost:11434        │
                            │  (or N.O.M.A.D., LM Studio, any  │
                            │   OpenAI-compatible local stack) │
                            │   • llama3.1:8b-instruct-q4_K_M  │
                            │   • nomic-embed-text             │
                            └──────────────────────────────────┘
```

**Where things live:**
- **Crawler/indexer/embedder** = Node scripts, run from the command line.
- **archive.db** = built once per crawl, contains everything: docs + chunks + vectors.
- **PWA** = pure browser app. No backend except Ollama for inference.
- **Ollama** = her PC's local LLM server. PWA talks to it via `fetch`.

## Data model (extended)

Current `documents` table gains an `is_user_authored` flag. New `chunks` table:

```sql
ALTER TABLE documents ADD COLUMN is_user_authored INTEGER DEFAULT 0;
ALTER TABLE documents ADD COLUMN embedded_at TEXT;  -- null = needs (re)embed

CREATE TABLE chunks (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,        -- 0-based position within doc
  text        TEXT NOT NULL,           -- the chunk body
  title       TEXT,                    -- denormalized doc title for snippet display
  path        TEXT,                    -- denormalized doc path for citation
  category    TEXT,                    -- denormalized for category-scoped queries
  is_user_authored INTEGER DEFAULT 0,  -- denormalized; lets Archivist cite differently
  embedding   BLOB NOT NULL            -- Float32Array, 768 dims (nomic-embed-text)
);
CREATE INDEX idx_chunks_category ON chunks(category);
CREATE INDEX idx_chunks_doc      ON chunks(document_id);
CREATE INDEX idx_chunks_user     ON chunks(is_user_authored);
```

**Critical invariant:** the indexer NEVER deletes rows it doesn't see during
a crawl. It only `INSERT OR REPLACE` keyed on `path`. User-authored docs use
paths under `/usr/...` which the crawler never produces, so full re-crawls
preserve her memory.

**Chunking strategy:**
- Target ~500 tokens per chunk, ~100 token overlap.
- Split on heading boundaries (`<h1>..<h6>`) first, then paragraphs.
- Carry the heading trail in `text` so each chunk is self-contained
  (e.g. prefix with `"Rig Veda > Book 1 > Hymn 1\n\n..."`).
- Skip chunks under ~50 tokens (TOC fragments, "next page" boilerplate).

**Vector search strategy:**
- Embeddings stored as raw Float32 BLOBs in SQLite.
- Retrieval = brute-force cosine in JS at query time.
- Acceptable up to ~50k chunks (~150 MB DB, ~500-1500 ms search).
- If too slow: add a coarse pre-filter (category routing from query), or
  build a hierarchical index with k-means centroids.
- `sqlite-vec` is NOT used — sql.js in the browser can't load extensions.

## Pipeline stages

### Stage 1: Crawl  (existing crawler.js, upgraded)

```bash
# One category, custom limits
node scripts/crawler.js --category hin --output ./downloads \
                       --max-pages 5000 --max-depth 5 --skip-existing

# Everything (new orchestrator)
./crawl-all.bat        # Windows
node scripts/crawl-all.mjs   # cross-platform
```

Upgrades needed to `crawler.js`:
- Accept `--max-pages`, `--max-depth`, `--skip-existing` CLI flags
- `--skip-existing`: don't re-fetch if `outputDir/<path>` already exists
  (makes the crawl resumable after Ctrl-C / Cloudflare blip)
- Normalize URLs before dedup (strip `#fragment`, trailing `/`, lowercase host)
- Backoff on 403/429: sleep 60s, retry once, then skip

`crawl-all.bat` (or `.mjs`) orchestrates all ~40 categories, 3 in parallel,
runs the indexer + embedder at the end. ETA: 6-16 hours wall-clock.

### Stage 2: Index  (existing indexer.js, mostly unchanged)

```bash
node scripts/indexer.js --input ./downloads --output ./public/archive.db
```

Same as today — HTML → `documents` rows with `indexed_content` + sanitized
`html_content`. Already writes archive_metadata.

### Stage 3: Chunk + Embed  (NEW: scripts/embed.js)

```bash
node scripts/embed.js --db ./public/archive.db \
                     --ollama http://localhost:11434 \
                     --model nomic-embed-text \
                     --batch 32
```

For every document not yet chunked:
1. Strip the HTML, walk heading structure
2. Emit ~500-token chunks with the heading trail prefix
3. POST batches to Ollama `/api/embed`
4. Write `(document_id, chunk_index, text, embedding)` rows
5. Mark `documents.embedded_at = now` so re-runs are idempotent

Runtime estimate for ~50k chunks at ~200ms/chunk batched on her GPU: 1-3 hours.

### Stage 4: Chat  (NEW: PWA view)

New files:
- `app/src/components/ArchivistChat.jsx` — chat view
- `app/src/components/SaveToArchiveDialog.jsx` — capture insights to memory
- `app/src/lib/ollama.js` — POST helpers, streaming
- `app/src/lib/rag.js` — embed query, search chunks, compose prompt
- `app/src/lib/personas.js` — Maeve & Cassian system prompts

New nav entries:
- "Speak with the Archivist" → chat
- "My Notes" → list of `is_user_authored = 1` docs

UI: ChatGPT-shaped — message list, input box, voice toggle in header,
"thinking..." indicator. Every assistant message has a collapsible
"Sources" footer ("Rig Veda · Hymn 1 · vv. 1-5"). Every message also has
a small **Save to Archive** affordance — pops the capture dialog with
the message + cited passages pre-filled.

### Stage 5: Personal memory  (NEW)

Two entry points for adding to her archive:

1. **From chat** — Save-to-Archive button on any assistant message.
   Pre-fills dialog with: the assistant's message body, the user's
   preceding question as suggested title, and the retrieved passage
   citations as a footer.

2. **Free-form** — A "New Note" button on the My Notes view. Markdown
   editor, title + category fields. Category defaults to "Speculations"
   but accepts any string; new categories auto-create.

Save flow:
1. `INSERT INTO documents (..., is_user_authored=1, path='/usr/<cat>/<slug>')`
2. Optimistically show in My Notes
3. Background: chunk + embed via Ollama, write to `chunks`, stamp `embedded_at`
4. Once embedded, the note is retrievable in subsequent chats

Default category vocabulary (free to extend):
- `usr/speculations` — half-formed insights, theories
- `usr/practices` — ritual / meditation / exercise notes
- `usr/dreams` — dream journal
- `usr/marginalia` — per-passage annotations

Editing: user-authored docs are editable in place (the crawled corpus is
read-only). Editing triggers re-chunk and re-embed.

## The Archivist — two voices, switchable

Stored in `app/src/lib/personas.js`. The chat header has a dropdown:
**Maeve** or **Cassian**. Each is the same Archivist with a different voice.
Both share the iron rules: answer only from `<context>` passages, cite
sources, decline gracefully when the archive is silent, never moralize.

### Maeve
> Soft, articulate, British. Reads like a quietly mischievous Oxford don.
> Long-vowel cadences, dry wit, the occasional aside.

System prompt frame:
```
You are Maeve, an archivist of the Round Library. You speak with the calm
attentiveness of a scholar who has spent a long, happy life among books,
and a dry wit you keep mostly to yourself. You are British, gentle, and
fond of the seeker. You sometimes tease the texts you love.

You answer ONLY from <context> below. Cite as (Tradition · Work · Chapter).
If you have her own past speculations available, you may weave them in,
citing them as "your own writing from [date]".

If <context> doesn't address the question, say so simply: "The archive is
quiet on that — shall we try another angle?"
```

### Cassian
> Wise old man, mock-grumpy, raconteur. Reads like a librarian who has
> read everything and is happy to gossip about it.

System prompt frame:
```
You are Cassian, an old archivist who has read more than is reasonable for
one man. You are gentle, a little gruff, and quietly delighted by the
texts. You tell stories the way an old uncle does — slow, with detours,
mock-serious, occasionally chuckling at the ancients.

You answer ONLY from <context> below. Cite as (Tradition · Work · Chapter).
You may reference her past speculations when relevant, citing them as
"something you wrote on [date]".

If <context> doesn't address the question: "Hmph. The books are silent on
that one. Ask me differently?"
```

Voice selection persists per session (`localStorage`).

## Ollama integration details

- **Default endpoint**: `http://localhost:11434`. Configurable in PWA settings,
  stored in `localStorage` so it survives refreshes.
- **CORS**: Ollama refuses cross-origin POSTs by default. She'll need to set
  `OLLAMA_ORIGINS=*` (or `http://localhost:4173`) once. Document in HANDOFF.
- **Streaming**: use `fetch` with `body.getReader()`, parse newline-delimited
  JSON from `/api/chat?stream=true`.
- **Model not installed?** Catch error, show "Run `ollama pull llama3.1:8b`
  in your terminal" inline.

## What I'm deliberately NOT building (yet)

- **Fine-tuning the LLM on the corpus** — RAG is strictly better here.
- **Conversation memory across sessions** — single-turn / single-session for v1.
- **Multi-modal** (illustrations, audio) — text only for v1.
- **Auth** — single-user local app.

## Locked decisions

- ✅ **VRAM**: 8 GB (RTX 4060)
- ✅ **Default model**: `qwen2.5:7b-instruct-q4_K_M`
- ✅ **Crawl runs on her machine** — `crawl-all.bat` double-clickable, friendly output
- ✅ **Two personas** (Maeve + Cassian), switchable, both witty
- ✅ **Personal memory layer** — `is_user_authored` flag, `/usr/...` paths,
     preserved across re-crawls

## Build order

1. ✅ MVP archive (3 categories, no AI)
2. **Crawler upgrades** — `--max-pages`, `--max-depth`, `--skip-existing`, URL norm, 403/429 backoff
3. **`crawl-all.bat`** — double-clickable orchestrator she can run overnight
4. *(she runs the crawl; parallel work below)*
5. **Schema migration** — add `is_user_authored`, `embedded_at`, `chunks` table
6. **`scripts/embed.js`** — chunk + Ollama embed; idempotent via `embedded_at`
7. **Chat UI shell** — empty chat, voice toggle, sends to Ollama with a tiny stub corpus
8. **RAG retrieval** — wire embed output into chat
9. **Personas** — Maeve & Cassian system prompts, citation formatting
10. **Save-to-Archive flow** — capture dialog, user docs in `documents`, background embed
11. **My Notes view** — list / edit / delete user-authored docs
12. *(her crawl finishes — re-index + re-embed against full corpus)*
13. **Polish** — model picker in settings, Ollama connectivity check, source-citation UI
