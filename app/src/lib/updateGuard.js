/**
 * Service-worker update guard.
 *
 * The problem this exists to solve: when the seeker installs a new
 * Archivist build over an existing one, vite-plugin-pwa's `autoUpdate`
 * mode normally checks for a new service worker on focus events — and
 * in a standalone --app= window, focus events don't fire reliably (the
 * window opens already focused, with no transition to listen for). The
 * net result is the old precached bundle keeps serving even after the
 * new files are on disk, until the seeker clears caches manually.
 *
 * The guard does three things to make upgrades transparent:
 *
 *   1. Force an explicit `registration.update()` on every app launch,
 *      so the browser checks for a new SW immediately rather than
 *      waiting for an event that never comes.
 *
 *   2. Listen for `controllerchange`. With `skipWaiting: true` and
 *      `clientsClaim: true` in the workbox config, a new SW takes
 *      control silently — but the running JS is still the OLD bundle.
 *      We reload the page once on controllerchange so the new
 *      hashed index.html actually loads.
 *
 *   3. Suppress the reload on first-ever launch (no previous
 *      controller existed; this isn't an upgrade) and guard against
 *      reload loops via a sessionStorage flag (cleared automatically
 *      when the window closes).
 *
 * In dev, this is a no-op — Vite's dev server doesn't register a SW.
 */

const RELOAD_FLAG = 'archivist.swReloaded';

export function installUpdateGuard() {
  if (typeof navigator === 'undefined') return;
  if (!('serviceWorker' in navigator)) return;
  if (import.meta.env && import.meta.env.DEV) return;

  // Snapshot whether there was already a controller when this script
  // loaded. If null, the page loaded WITHOUT a SW intercepting — i.e.
  // this is a first-time install. We shouldn't reload in that case;
  // the user is already on the latest bundle.
  const hadInitialController = !!navigator.serviceWorker.controller;
  let reloading = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadInitialController) return; // first install, not an upgrade
    if (reloading) return;
    if (sessionStorage.getItem(RELOAD_FLAG)) return; // already reloaded once
    reloading = true;
    sessionStorage.setItem(RELOAD_FLAG, '1');
    // eslint-disable-next-line no-console
    console.info('[Archivist] New build active — reloading window.');
    window.location.reload();
  });

  // Force a SW update check at launch. Don't await; we want startup to
  // proceed in parallel. If a new SW is found, the controllerchange
  // listener above handles the reload.
  navigator.serviceWorker.ready
    .then(reg => reg.update())
    .catch(err => {
      // eslint-disable-next-line no-console
      console.warn('[Archivist] SW update check failed:', err);
    });
}
