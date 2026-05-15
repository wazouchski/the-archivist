# The Archivist

> **Status — work in progress.** v1.0 ships the offline reader, the bundled 3-category MVP corpus, the installer, and the optional RAG chat. Active work in progress: full sacred-texts.com mirror, search ranking improvements, more personas, and Mac/Linux installers. Treat the v1.0 surface as stable; everything past it as evolving.

The Archivist v1.0 is an offline-first Progressive Web App for browsing,
searching, and reading a local mirror of public-domain content from
[sacred-texts.com](https://sacred-texts.com). The corpus is bundled as a
SQLite database that runs entirely in the browser via
[sql.js](https://sql.js.org), persists to IndexedDB, and is wrapped in a
medieval-themed reader UI. v1.0 ships with a one-click Windows installer,
a printable install guide and companion guide, a polite resumable crawler
for mirroring the rest of sacred-texts.com, and an optional local-AI
"Archivist" chat that answers strictly from the mirrored corpus using a
retrieval-augmented Ollama backend on `localhost`.

## Why

The texts on sacred-texts.com are public domain but the site is fragile,
slow, and not searchable in any modern sense. The Archivist makes that
corpus genuinely usable: instant full-text search, a comfortable themed
reader, and full availability with the network unplugged. It is also a
deliberate exercise in local-first architecture with a hardened input
surface — every piece of crawled HTML, every search query, every URL
parameter is treated as untrusted before it reaches the DOM or the
database. There is no server, no cloud, and no telemetry.

## Features

- Offline-capable PWA — service worker pre-caches the app shell, fonts,
  WASM, and the bundled archive database so the reader works after a
  single visit with no network
- Local SQLite in the browser via sql.js, persisted to IndexedDB and
  carried across app updates by idempotent schema migrations
- Full-text and semantic search — `LIKE`-based keyword search plus
  cosine similarity over 768-dim chunk embeddings (`nomic-embed-text`)
- Themed reader with sanitized HTML rendering and a category browser
  across 40+ tradition codes (Hindu, Buddhist, Esoteric, etc.)
- Optional local AI Archivist — RAG chat against a local Ollama
  instance with two switchable personas; never reaches the public
  internet at runtime
- Personal memory layer — user-authored notes live in the same
  retrieval index as the corpus and survive re-crawls
- Hardened input handling — DOMPurify sanitization, path-traversal
  prevention, parameterized SQL plus query sanitization, and an
  outbound-domain allow-list (see [Security Notes](#security-notes))
- One-click Windows installer (`Install Archivist.bat`) that verifies
  Node, installs dependencies, builds the production bundle, and drops
  a desktop shortcut
- Polite, resumable crawler with 60-second backoff on 403/429 and
  `--skip-existing` re-runs (`crawl-all.bat` is the double-clickable
  Windows wrapper)
- Printable v1.0 documentation: Install Guide and "The Familiar"
  companion guide, both shipped as PDFs in the release package

## Tech Stack

- React 18.2 + Vite 5
- Tailwind CSS 3.4 + PostCSS 8.4
- sql.js 1.9 (SQLite over WebAssembly)
- IndexedDB (raw `Uint8Array` snapshot for persistence)
- DOMPurify 3 (HTML sanitization at index and render time)
- vite-plugin-pwa 1.3 (Workbox service worker, 200 MB precache cap)
- `@fontsource/medievalsharp`, `@fontsource/unifrakturmaguntia` (bundled fonts, no CDN at runtime)
- Node scripts for the data pipeline: `crawler.js`, `indexer.js`, `embed.js`, `crawl-all.mjs`
- sharp 0.34 for icon generation
- Optional: Ollama running `qwen2.5:7b-instruct` (chat) and
  `nomic-embed-text` (embeddings) on `localhost:11434`

## Setup

Two paths.

**One-click (Windows).** From the unzipped release folder, double-click
`Install Archivist.bat`. It checks for Node, runs `npm install` and
`npm run build` inside `app/`, and places a "The Archivist" shortcut on
the Desktop. After that, double-click the shortcut; `launch.bat` starts
the preview server on `127.0.0.1:4173`, the helper service on
`127.0.0.1:4174`, and opens the browser. Detailed walkthrough lives in
`Install Guide - The Archivist.pdf`.

**Manual (any platform).** Prerequisites: Node 18+, and `curl` on PATH if
you intend to crawl.

```bash
cd app
npm install
npm run dev          # dev server at http://localhost:5173
npm run build        # production bundle into app/dist
npm run preview      # serve dist at http://127.0.0.1:4173
```

The release does not include the bundled archive database in source
control (`app/public/archive.db` is ignored — see
[Building the archive database](#building-the-archive-database)). The MVP
build is a 3-category slice (Hindu, Buddhist, Esoteric — 509 documents,
~3k embedded chunks). To mirror more of sacred-texts.com:

```bash
node scripts/crawl-all.mjs                       # all categories
node scripts/crawl-all.mjs --only hin,bud,eso    # specific ones
node scripts/embed.js                            # (re)embed against Ollama
```

The crawl is polite and resumable; a full mirror takes 6-16 hours
wall-clock. The indexer and embedder are idempotent.

The Archivist chat is **optional**. To enable it: install
[Ollama](https://ollama.com), pull `qwen2.5:7b-instruct` and
`nomic-embed-text`, then set `OLLAMA_ORIGINS=*` (or scope it to
`http://localhost:5173,http://127.0.0.1:4173`) so the browser can reach
`localhost:11434`.

## Architecture

The data layer is a single SQLite file that lives in three places at
once. At build time `scripts/indexer.js` writes `app/public/archive.db`;
on first visit the PWA fetches that blob, hands it to sql.js, and
immediately snapshots it into IndexedDB so subsequent loads skip the
network. All queries — keyword search, category lookups, brute-force
cosine similarity over `Float32Array` embeddings stored as `BLOB` — run
synchronously against the in-memory database, with `persistDatabase()`
writing back to IndexedDB after any mutation. Schema migrations run on
every init and are wrapped in try/catch so older saved databases pick up
new tables (`chunks`, `archive_metadata`) and columns
(`is_user_authored`, `embedded_at`) without intervention.

The security layer (`app/src/utils/sanitizer.js`,
`app/src/utils/security.js`) sits between any untrusted input — crawled
third-party HTML, search queries, deep-link URL parameters, file paths —
and the DOM or database. The PWA layer (`vite-plugin-pwa` + Workbox)
precaches the app shell, sql.js WASM, fonts, and the archive blob with
`maximumFileSizeToCacheInBytes` raised to 200 MB so the database itself
ships into the precache; `clientsClaim` and `skipWaiting` make the
service worker take over on first load. The optional chat layer
(`src/lib/rag.js`, `src/lib/ollama.js`, `src/components/ArchivistChat.jsx`)
embeds the user query, retrieves the top-K chunks by cosine similarity,
composes a strict system + `<context>` + history prompt, and streams the
response from `localhost:11434` while displaying the retrieved sources
underneath every answer as the authoritative grounding record.

## Security Notes

The input surface is real even for a public-domain reader: third-party
HTML, user-supplied search queries, deep-link URL parameters, and
optionally user-authored markdown. Each is treated as untrusted.

- **HTML sanitization** — every document runs through DOMPurify with a
  strict tag/attribute allow-list, an explicit deny-list for
  scripts/forms/iframes/event handlers, and a pre-pass that strips
  `javascript:`/`vbscript:` URLs and inline `on*=` handlers
  (`sanitizer.js`).
- **Path-traversal prevention** — `isPathSafe()` rejects null bytes,
  `..`, URL-encoded traversal (`%2e%2e`), absolute paths outside the
  known sacred-texts category prefixes, Windows drive letters, and
  backslashes (`security.js`).
- **Domain allow-list** — outbound fetches are checked against
  `ALLOWED_DOMAINS` (`sacred-texts.com` only) with protocol restricted
  to `http`/`https`.
- **SQL injection guards** — all queries use sql.js parameter binding;
  `sanitizeSearchQuery()` additionally strips quotes, semicolons, and
  control characters as defense in depth before queries hit the DB.
- **Rate limiting** — outbound crawl traffic goes through a
  `RateLimiter` that enforces a minimum delay between requests.

The optional helper service binds to `127.0.0.1` only, never the public
interface. The PWA only ever talks to `localhost:4173`,
`localhost:4174`, and (optionally) `localhost:11434`.

## Building the archive database

`app/public/archive.db` is excluded from version control because it is
large (the bundled MVP slice alone is ~28 MB; a full mirror is 200 MB+).
To produce it locally:

```bash
cd app
node scripts/crawl-all.mjs          # mirror sacred-texts.com (hours)
node scripts/indexer.js             # build app/public/archive.db
node scripts/embed.js               # add chunk embeddings (requires Ollama)
```

If you want to ship the database from this repository, add it to Git LFS
rather than removing the gitignore entry.

## Documentation

The v1.0 release package includes printable companion documents in the
project root:

- **`Install Guide - The Archivist.pdf`** — step-by-step Windows
  install walkthrough, including the optional Ollama setup
- **`The Familiar - A Companion Guide.pdf`** — companion guide to
  the Archivist personas and the personal memory layer

Design and pipeline notes live in `ARCHITECTURE.md`.

## Screenshots

![Welcome to the Citadel - character intro modal shown on first launch; choose a narrator persona for the Archivist chat](docs/screenshots/01-welcome.png)

![Citadel Floorplan - library overview, each card is a hall corresponding to one of the 40+ tradition codes mirrored from sacred-texts.com](docs/screenshots/02-floorplan.png)

![Inside a hall - reading list for the Hindu collection (139 texts), with sidebar navigation and the medieval reader theme](docs/screenshots/03-reading-list.png)

## Sources

Content is mirrored from [sacred-texts.com](https://sacred-texts.com), a
long-running archive of public-domain religious, mythological, and
folklore texts maintained by John Bruno Hare.

## License

MIT - see [LICENSE](LICENSE).
