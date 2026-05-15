/**
 * React hook for the local helper service. Exposes the live crawl
 * state plus actions, so any UI surface (sidebar populator, Archive Info
 * per-room buttons, future overlays) can drive the same daemon and see
 * the same status.
 *
 *   const { helperOk, status, startOne, startAll, stop } = useHelperCrawl()
 *
 * When the helper isn't running, helperOk is false and the actions are
 * no-ops. Callers should hide their crawl UI in that case.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { probeHelper, getCrawlStatus, startCrawl, stopCrawl } from './helper.js';

const POLL_MS = 3000;

export function useHelperCrawl() {
  const [helperOk, setHelperOk] = useState(null); // null = probing
  const [status, setStatus] = useState(null);
  const pollRef = useRef(null);

  // Probe once on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const probe = await probeHelper();
      if (cancelled) return;
      setHelperOk(probe.available);
      if (probe.available) {
        const s = await getCrawlStatus();
        if (s.available && s.ok) setStatus(s.body);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Poll while a crawl is running
  useEffect(() => {
    if (!helperOk) return;
    if (status?.running && !pollRef.current) {
      pollRef.current = setInterval(async () => {
        const s = await getCrawlStatus();
        if (s.available && s.ok) setStatus(s.body);
      }, POLL_MS);
    }
    if (!status?.running && pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    return () => {
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    };
  }, [helperOk, status?.running]);

  const refresh = useCallback(async () => {
    const s = await getCrawlStatus();
    if (s.available && s.ok) setStatus(s.body);
  }, []);

  const startOne = useCallback(async (categoryCode) => {
    const r = await startCrawl({ only: [categoryCode], concurrency: 1, maxPages: 5000, maxDepth: 5 });
    if (r.available && r.body?.state) setStatus(r.body.state);
    return r;
  }, []);

  const startMany = useCallback(async (codes) => {
    const r = await startCrawl({ only: codes, concurrency: Math.min(3, codes.length), maxPages: 5000, maxDepth: 5 });
    if (r.available && r.body?.state) setStatus(r.body.state);
    return r;
  }, []);

  const startAll = useCallback(async () => {
    const r = await startCrawl({ concurrency: 3, maxPages: 5000, maxDepth: 5 });
    if (r.available && r.body?.state) setStatus(r.body.state);
    return r;
  }, []);

  const stop = useCallback(async () => {
    const r = await stopCrawl();
    if (r.available && r.body?.state) setStatus(r.body.state);
    return r;
  }, []);

  return {
    helperOk: helperOk === true,
    helperProbing: helperOk === null,
    status,
    refresh,
    startOne,
    startMany,
    startAll,
    stop,
  };
}
