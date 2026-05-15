import React, { useState } from 'react';
import { useHelperCrawl } from '../lib/useHelperCrawl.js';

/**
 * Sidebar panel: "Populate the entire Citadel" with live progress.
 * For per-room crawling she uses Archive Info → individual room buttons.
 * Hidden when the local helper service isn't reachable.
 */
export default function ArchivePopulator() {
  const { helperOk, status, startAll, stop } = useHelperCrawl();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);

  if (!helperOk) return null;

  const running = !!status?.running;
  const percent = status?.percent ?? 0;
  const done = status?.done ?? 0;
  const total = status?.total ?? 0;

  async function handleStart() {
    setPending(true);
    await startAll();
    setPending(false);
    setConfirming(false);
  }
  async function handleStop() {
    setPending(true);
    await stop();
    setPending(false);
  }

  return (
    <div className="px-4 py-3 border-t border-gold/20 space-y-2">
      <p className="text-gold/60 text-xs uppercase tracking-widest font-medieval">
        The Archive
      </p>

      {!running && !confirming && (
        <button
          onClick={() => setConfirming(true)}
          className="w-full medieval-btn rounded-sm text-xs"
          title="Mirror every room of sacred-texts.com. Hours of crawling."
        >
          ✦ Populate the Citadel
        </button>
      )}

      {!running && confirming && (
        <div className="space-y-2 parchment-card p-2 text-xs font-serif">
          <p className="text-parchment-300">
            Mirror every room of sacred-texts.com onto this machine.
            6–16 hours, but stoppable and resumable.
          </p>
          <div className="flex gap-2">
            <button onClick={handleStart} disabled={pending} className="flex-1 medieval-btn rounded-sm text-xs">
              {pending ? 'Starting...' : 'Begin'}
            </button>
            <button onClick={() => setConfirming(false)} disabled={pending} className="medieval-btn rounded-sm text-xs opacity-70 hover:opacity-100">
              Cancel
            </button>
          </div>
        </div>
      )}

      {running && (() => {
        const phase = status.phase || 'crawl';
        const phaseLabel = { crawl: 'Crawling', index: 'Indexing', embed: 'Embedding', sync: 'Finishing' }[phase];
        const isCrawl = phase === 'crawl';
        return (
          <div className="space-y-1.5 font-serif">
            <div className="flex items-baseline justify-between text-xs">
              <span className="text-gold loading-flicker font-medieval">{phaseLabel}</span>
              <span className="text-parchment-400">{isCrawl ? `${percent}%` : '…'}</span>
            </div>
            <div className="h-1.5 rounded-full bg-parchment-900/60 border border-gold/20 overflow-hidden">
              <div className="h-full bg-gold transition-all duration-500" style={{ width: `${isCrawl ? percent : 100}%` }} />
            </div>
            {isCrawl && (
              <div className="text-parchment-500 text-xs">
                {done}/{total} rooms{status.currentCategory ? ` · in ${status.currentCategory}` : ''}
              </div>
            )}
            {isCrawl && (status.totalFetched > 0 || status.totalCached > 0) && (
              <div className="text-parchment-500 text-xs">
                <span className="text-gold/60">{status.totalFetched}</span> new {' · '}
                <span className="text-gold/60">{status.totalCached}</span> cached
              </div>
            )}
            {isCrawl && (
              <button onClick={handleStop} disabled={pending} className="w-full medieval-btn rounded-sm text-xs mt-1 opacity-70 hover:opacity-100">
                {pending ? 'Stopping...' : 'Stop'}
              </button>
            )}
          </div>
        );
      })()}

      {!running && status?.error && (
        <p className="text-red-400 text-xs font-serif italic">{status.error}</p>
      )}
    </div>
  );
}
