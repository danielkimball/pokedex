/*
 * Runs inside the service worker. The app before the December 2026 redesign never
 * reloads itself, so its open pages are sent to the new version once.
 */
const HANDED_OVER = 'pokedex-redesign';
let replacing = false;

self.addEventListener('install', () => { replacing = Boolean(self.registration.active); });
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    if (await caches.has(HANDED_OVER)) return;
    await caches.open(HANDED_OVER);
    if (!replacing) return;
    await self.clients.claim();
    const pages = await self.clients.matchAll({ type: 'window' });
    // Not awaited: the reload waits for this worker to finish activating.
    for (const page of pages) page.navigate('/').catch(() => {});
  })());
});
