// AUXILIA Service Worker — offline-first
// Caches pathway JSONs and static assets so the app works without network.

const CACHE_NAME = 'auxilia-v1';
const ASSETS = [
  '/',
  '/index.html',
  '/favicon.svg',
  '/src/main.tsx',
  '/src/App.tsx',
  '/src/index.css',
  '/src/lib/engine.ts',
  '/src/lib/ai-contract.ts',
  '/src/lib/services.ts',
  '/pathways/distress.json',
  '/pathways/substance.json',
  '/pathways/crisis.json',
];

// Install — cache core assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

// Activate — clean old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Fetch — cache-first for assets, network-first for API
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // API requests: try network first, fall back to offline response
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request).catch(() =>
        new Response(
          JSON.stringify({
            error: 'Offline — AUXILIA pathway engine works without network',
            offline: true,
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );
    return;
  }

  // Static assets: cache-first
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        // Cache dynamically fetched assets (like pathway JSONs)
        if (response.ok && request.method === 'GET') {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
        }
        return response;
      });
    })
  );
});
