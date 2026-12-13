// 運轉帳本 離線快取：先秒開快取版，背景再檢查更新；雲端 API 不經過這裡。
const CACHE = 'ledger-v1';
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', './index.html'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    const update = fetch(req).then(async res => {
      if (res && res.ok) {
        if (hit && req.mode === 'navigate') {
          try {
            const [a, b] = await Promise.all([res.clone().text(), hit.clone().text()]);
            if (a !== b) (await self.clients.matchAll()).forEach(c => c.postMessage({ type: 'update' }));
          } catch (_) {}
        }
        await cache.put(req, res.clone());
      }
      return res;
    }).catch(() => null);
    e.waitUntil(update);
    if (hit) return hit;
    const net = await update;
    if (net) return net;
    return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
  })());
});
