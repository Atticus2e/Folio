import { isNativeShell } from '@/components/GoogleButton'

/**
 * Offline support.
 *
 * Two separate jobs:
 *
 *  1. **The shell.** A service worker keeps the built HTML, CSS and JS so Folio
 *     opens with no connection. Without it a phone in a tunnel shows the
 *     browser's own error page, which reads as a broken app.
 *
 *  2. **The book.** Already handled in `store.ts`: every change is written to
 *     localStorage, and a save that fails leaves the cache marked dirty so the
 *     next successful open or save sends it. The only piece missing was
 *     retrying on its own when the connection returns — below.
 *
 * The native shell is skipped: Capacitor serves the bundle from the device, so
 * a service worker there would be a second cache for nothing.
 */

/** True when the browser is definitely offline. */
export function isOffline() {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

/** Registers the worker that lets the shell open without a network. */
export function registerOfflineShell() {
  if (typeof window === 'undefined') return
  if (!('serviceWorker' in navigator)) return
  if (isNativeShell()) return
  // A dev server rebuilds constantly; a cache in front of it only causes stale
  // confusion. The built app is what ships.
  if (import.meta.env.DEV) return

  const start = () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      /* private mode, or a browser that refuses: the app still works online */
    })
  }

  if (document.readyState === 'complete') start()
  else window.addEventListener('load', start, { once: true })
}

/**
 * Asks the worker to take over an already-open page after a deploy, so the
 * first visit after an update is served by the new version.
 */
export function activateWaitingWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  navigator.serviceWorker.ready
    .then((registration) => registration.active?.postMessage('skip-waiting'))
    .catch(() => {})
}

/**
 * Calls `retry` when the connection returns, and whenever the tab is brought
 * back to the foreground — a phone suspends tabs, so `online` alone can be
 * missed while the app sat in the background.
 *
 * Returns a cleanup function.
 */
export function onReconnect(retry: () => void) {
  if (typeof window === 'undefined') return () => {}

  const online = () => retry()
  const visible = () => {
    if (document.visibilityState === 'visible' && !isOffline()) retry()
  }

  window.addEventListener('online', online)
  document.addEventListener('visibilitychange', visible)
  return () => {
    window.removeEventListener('online', online)
    document.removeEventListener('visibilitychange', visible)
  }
}
