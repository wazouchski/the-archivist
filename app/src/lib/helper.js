/**
 * Tiny client for the local Node helper service (scripts/serve.mjs).
 * If the helper isn't running, every call resolves to `{ available: false }`
 * and the Populate-Archive affordance hides itself in the UI.
 */

const DEFAULT_BASE = 'http://127.0.0.1:4174';

export function helperBase() {
  return localStorage.getItem('archivist.helperBase') || DEFAULT_BASE;
}

async function tryFetch(path, opts = {}) {
  try {
    const res = await fetch(`${helperBase()}${path}`, {
      ...opts,
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    });
    if (!res.ok) return { available: true, ok: false, status: res.status, body: await res.json().catch(() => null) };
    return { available: true, ok: true, body: await res.json() };
  } catch (e) {
    return { available: false, error: e.message };
  }
}

export function probeHelper() {
  return tryFetch('/health');
}

export function getCrawlStatus() {
  return tryFetch('/crawl/status');
}

export function startCrawl(opts = {}) {
  return tryFetch('/crawl/start', { method: 'POST', body: JSON.stringify(opts) });
}

export function stopCrawl() {
  return tryFetch('/crawl/stop', { method: 'POST' });
}
