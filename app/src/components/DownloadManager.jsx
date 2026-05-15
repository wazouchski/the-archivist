import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getCategories, getDocumentCount, getArchiveMetadata } from '../data/database.js';
import { CATEGORIES } from './CategoryBrowser.jsx';
import { roomFor } from '../lib/floorplan.js';
import { useHelperCrawl } from '../lib/useHelperCrawl.js';

/**
 * Archive Info — what's in residence, broken down by room. Each room
 * gets a Crawl button when the local helper service is reachable, so the
 * seeker can populate just the rooms she wants (rather than launching
 * the full 6–16 hour Citadel-wide mirror from the sidebar).
 */
export default function DownloadManager() {
  const [counts, setCounts] = useState([]);
  const [total, setTotal] = useState(0);
  const [meta, setMeta] = useState({});
  const { helperOk, status, startOne, stop } = useHelperCrawl();
  // Track when a crawl transitioned from running → not running so we can
  // prompt the seeker to reload (the indexer writes new archive.db to disk
  // but the live app is still serving from its IndexedDB snapshot).
  const [crawlJustFinished, setCrawlJustFinished] = useState(false);
  const wasRunningRef = useRef(false);

  useEffect(() => {
    setCounts(getCategories());
    setTotal(getDocumentCount());
    setMeta(getArchiveMetadata());
  }, [status?.running]);  // refresh on crawl boundaries

  useEffect(() => {
    if (wasRunningRef.current && !status?.running) {
      setCrawlJustFinished(true);
    }
    wasRunningRef.current = !!status?.running;
  }, [status?.running]);

  async function handleReloadFromDisk() {
    // Wipe the IndexedDB snapshot so the next init() pulls a fresh
    // archive.db from the static server (which the orchestrator just
    // updated by copying public/ -> dist/).
    await new Promise(resolve => {
      const req = indexedDB.deleteDatabase('sacred_texts_archive');
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    });
    location.reload();
  }

  const countMap = useMemo(() => {
    const m = {};
    counts.forEach(c => { m[c.category] = c.count; });
    return m;
  }, [counts]);

  // Rooms split into "in residence" and "available to crawl"
  const inResidence = CATEGORIES.filter(c => (countMap[c.code] || 0) > 0);
  const available   = CATEGORIES.filter(c => !(countMap[c.code] > 0));

  const built = meta.built_at ? new Date(meta.built_at).toLocaleString() : 'unknown';
  const source = meta.source || 'sacred-texts.com';
  const running = !!status?.running;
  const currentlyCrawling = status?.currentCategory;

  async function handleCrawlOne(code) {
    await startOne(code);
  }
  async function handleStop() {
    await stop();
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-6">
        <h2 className="font-medieval text-2xl text-gold mb-2">Archive Info</h2>
        <p className="text-parchment-400 text-sm font-serif italic">
          What's in residence, and how to invite the rest.
        </p>
        <div className="ornate-divider mt-3">&#10040; &#10040; &#10040;</div>
      </div>

      {/* Overview */}
      <div className="parchment-card p-4 mb-4">
        <h3 className="font-medieval text-lg text-parchment-100 mb-3">Contents</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm font-serif">
          <div>
            <p className="text-parchment-500 text-xs uppercase tracking-widest">Source</p>
            <p className="text-parchment-200">{source}</p>
          </div>
          <div>
            <p className="text-parchment-500 text-xs uppercase tracking-widest">Built</p>
            <p className="text-parchment-200">{built}</p>
          </div>
          <div>
            <p className="text-parchment-500 text-xs uppercase tracking-widest">Total documents</p>
            <p className="text-gold font-medieval text-lg">{total}</p>
          </div>
          <div>
            <p className="text-parchment-500 text-xs uppercase tracking-widest">Rooms in residence</p>
            <p className="text-gold font-medieval text-lg">{inResidence.length} / {CATEGORIES.length}</p>
          </div>
        </div>
      </div>

      {/* "A crawl just finished — pick up the new content" banner */}
      {crawlJustFinished && !running && (
        <div className="parchment-card p-3 mb-4 border-gold/60 flex items-center justify-between gap-3">
          <div className="font-serif text-sm">
            <p className="font-medieval text-gold mb-0.5">A new room has been brought into residence.</p>
            <p className="text-parchment-400 italic text-xs">
              Reload the archive to read what was just gathered.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleReloadFromDisk}
              className="medieval-btn rounded-sm text-sm"
              title="Clears the cached database and re-reads it from disk"
            >
              ✦ Reload
            </button>
            <button
              onClick={() => setCrawlJustFinished(false)}
              className="medieval-btn rounded-sm text-sm opacity-60 hover:opacity-100"
              title="Dismiss; reload later"
            >
              Later
            </button>
          </div>
        </div>
      )}

      {/* Currently crawling banner */}
      {running && (() => {
        const phase = status.phase || 'crawl';
        const pInCur = status.pageInCurrent || 0;
        const pMax = status.pageMaxInCurrent || 0;
        // During a single-room crawl the per-room percent stays at 0% the
        // whole time, so a page-level progress bar is much more honest.
        const isSingleRoom = status.total === 1;
        const pagePct = pMax > 0 ? Math.min(100, Math.round((pInCur / pMax) * 100)) : 0;
        const barPct = phase !== 'crawl' ? 100 : (isSingleRoom ? pagePct : status.percent);

        const phaseLabel = {
          crawl: isSingleRoom
            ? `Crawling${currentlyCrawling ? ` /${currentlyCrawling}/` : ''} — ${pInCur}/${pMax} pages`
            : `Crawling — ${status.percent}%${currentlyCrawling ? ` (in /${currentlyCrawling}/)` : ''}`,
          index: 'Indexing the new pages...',
          embed: 'Generating embeddings (Ollama)...',
          sync:  'Finishing up...',
        }[phase];
        const phaseDetail = {
          crawl: isSingleRoom
            ? (status.lastPagePath ? `last fetched: ${status.lastPagePath}` : 'fetching…')
            : `${status.done}/${status.total} rooms · ${status.totalFetched} new · ${status.totalCached} cached`,
          index: 'Extracting text from each page into the local archive.',
          embed: 'So the Archivist can quote these in chat.',
          sync:  'Copying the fresh archive into the running app.',
        }[phase];
        return (
          <div className="parchment-card p-3 mb-4 border-gold/60">
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="font-medieval text-sm text-gold loading-flicker">
                {phaseLabel}
              </p>
              {phase === 'crawl' && (
                <button onClick={handleStop} className="medieval-btn rounded-sm text-xs opacity-70 hover:opacity-100">
                  Stop
                </button>
              )}
            </div>
            <div className="h-1.5 rounded-full bg-parchment-900/60 border border-gold/20 overflow-hidden">
              <div
                className="h-full bg-gold transition-all duration-500"
                style={{ width: `${barPct}%` }}
              />
            </div>
            <p className="text-parchment-500 text-xs mt-1.5 font-serif italic truncate">
              {phaseDetail}
            </p>
          </div>
        );
      })()}

      {/* In residence */}
      {inResidence.length > 0 && (
        <div className="parchment-card p-4 mb-4">
          <h3 className="font-medieval text-lg text-parchment-100 mb-3">In residence</h3>
          <ul className="space-y-1 text-sm font-serif">
            {inResidence.map(cat => (
              <RoomRow
                key={cat.code}
                cat={cat}
                count={countMap[cat.code]}
                helperOk={helperOk}
                running={running}
                isCurrent={currentlyCrawling === cat.code}
                onCrawl={() => handleCrawlOne(cat.code)}
              />
            ))}
          </ul>
        </div>
      )}

      {/* Available to crawl */}
      {available.length > 0 && (
        <div className="parchment-card p-4 mb-4">
          <h3 className="font-medieval text-lg text-parchment-100 mb-3">
            Available to crawl
          </h3>
          <p className="text-parchment-400 text-xs font-serif italic mb-3">
            {helperOk
              ? 'Click a room to add it to the archive. Each takes a few minutes to a few hours, depending on its size.'
              : 'Run the launcher (or "The Archivist" desktop shortcut) to enable in-app crawling. The room is still browsable on sacred-texts.com.'}
          </p>
          <ul className="space-y-1 text-sm font-serif">
            {available.map(cat => (
              <RoomRow
                key={cat.code}
                cat={cat}
                count={0}
                helperOk={helperOk}
                running={running}
                isCurrent={currentlyCrawling === cat.code}
                onCrawl={() => handleCrawlOne(cat.code)}
              />
            ))}
          </ul>
        </div>
      )}

      {!helperOk && (
        <div className="parchment-card p-4 text-xs font-serif text-parchment-400">
          <p className="mb-2">
            <span className="text-gold/80">Note:</span> the in-app crawl
            button needs the local helper service running. If you're using
            the desktop installer, it starts automatically. From the dev
            server, run:
          </p>
          <pre className="bg-parchment-950 border border-gold/20 rounded p-2 text-xs text-parchment-200 overflow-x-auto font-mono">
{`cd app
npm run helper`}
          </pre>
        </div>
      )}
    </div>
  );
}

function RoomRow({ cat, count, helperOk, running, isCurrent, onCrawl }) {
  const room = roomFor(cat.code);
  return (
    <li className="flex items-center justify-between gap-3 border-b border-gold/10 py-1.5">
      <div className="min-w-0 flex items-center gap-2">
        <span className="text-base flex-shrink-0">{room.glyph}</span>
        <div className="min-w-0">
          <p className="text-parchment-200 truncate">{room.name}</p>
          <p className="text-parchment-500 text-xs truncate">
            <span className="italic">{cat.name}</span>
            {count > 0 && <span className="text-gold/60"> · {count}</span>}
          </p>
        </div>
      </div>
      {helperOk && (
        <button
          onClick={onCrawl}
          disabled={running}
          title={
            isCurrent
              ? 'currently crawling this room'
              : running
                ? 'a crawl is already running — stop it first to switch rooms'
                : count > 0
                  ? 'extend this room — re-runs are resumable'
                  : 'bring this room into residence'
          }
          className={`text-xs font-medieval px-2 py-1 rounded-sm border transition-colors flex-shrink-0 ${
            isCurrent
              ? 'bg-gold/20 border-gold text-gold loading-flicker'
              : running
                ? 'border-gold/20 text-parchment-500 cursor-not-allowed'
                : 'border-gold/40 text-parchment-200 hover:border-gold hover:text-gold'
          }`}
        >
          {isCurrent ? 'crawling...' : count > 0 ? '✦ extend' : '✦ crawl'}
        </button>
      )}
    </li>
  );
}
