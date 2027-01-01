const CACHE_NAME = 'ogrenci-takip-pwa-v4-b275a13d';
const PRECACHE_ASSETS = ["./assets/ExamsAndGrades-ChqL-C61.js","./assets/MockExams-C8pSh3Ha.js","./assets/QuestionAnalysis-BBEtR9pd.js","./assets/TopicMatrix-Bdo_FgNe.js","./assets/WeeklyReport-BmhLM2B3.js","./assets/WrongQuestionBox-rCE7qc9D.js","./assets/award-BtkdHmTT.js","./assets/bridge-acXrgKq4.js","./assets/index-DQHvEjVL.js","./assets/main-3A3WmFc2.js","./assets/main-DYx1Ue7m.css","./assets/package-4jpwCXov.js","./assets/trending-down-QRwbGm6C.js"];
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  ...PRECACHE_ASSETS,
];

async function discoverRuntimeBundleAssets() {
  if (PRECACHE_ASSETS.length > 0) return [];
  try {
    const res = await fetch('./index.html', { cache: 'reload' });
    if (!res || !res.ok) return [];
    const html = await res.text();
    const matches = html.matchAll(/(?:src|href)=["'](\.\/assets\/[^"'?#]+)["']/gi);
    return Array.from(new Set(Array.from(matches, (m) => m[1])));
  } catch {
    return [];
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        const extraAssets = await discoverRuntimeBundleAssets();
        const urls = Array.from(new Set([...APP_SHELL, ...extraAssets]));
        await cache.addAll(urls);
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key.startsWith('ogrenci-takip-pwa-') && key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (url.pathname.endsWith('/version.json') || url.origin !== self.location.origin) {
    return;
  }

  // Sayfa gezintilerinde ağ öncelikli, çevrimdışıyken önbellek
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            event.waitUntil(
              caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy)).catch(() => {})
            );
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match('./index.html');
          return (
            cached ||
            new Response('Çevrimdışı: Uygulama önbelleği henüz hazır değil.', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            })
          );
        })
    );
    return;
  }

  // Statik varlıklarda önbellek + arka planda güncelleme (hash'li /assets/ doğrudan önbellekten)
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached && url.pathname.includes('/assets/')) {
        return cached;
      }

      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            event.waitUntil(
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {})
            );
          }
          return response;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkFetch);
        return cached;
      }

      return networkFetch.then(
        (res) =>
          res ||
          new Response('', {
            status: 503,
            statusText: 'Offline',
          })
      );
    })
  );
});
