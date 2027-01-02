// 運轉帳本離線快取；API 請求不經過 Service Worker。
// v18.18.0：Google Drive 雲端備份（設定匯出區＋逾期提示直接備份）。
const CACHE = 'driver-ledger-cache-v18-18-0';
const CACHE_PREFIX = 'driver-ledger-cache-';
const LEGACY_CACHE = 'ledger-v1';

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(['./', './index.html', './chart.min.js']))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => (key === LEGACY_CACHE || (key.startsWith(CACHE_PREFIX) && key !== CACHE)))
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request, { ignoreSearch: true });
    const update = fetch(request).then(async response => {
      if (response && response.ok) {
        if (cached && request.mode === 'navigate') {
          try {
            const [freshText, cachedText] = await Promise.all([
              response.clone().text(),
              cached.clone().text()
            ]);
            if (freshText !== cachedText) {
              (await self.clients.matchAll()).forEach(client => client.postMessage({ type: 'update' }));
            }
          } catch (_) {}
        }
        await cache.put(request, response.clone());
        if (request.mode === 'navigate') { try { await cache.put('./', response.clone()); await cache.put('./index.html', response.clone()); } catch (_) {} }
      }
      return response;
    }).catch(() => null);
    event.waitUntil(update);
    if (cached) return cached;
    const network = await update;
    if (network) return network;
    return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
  })());
});
