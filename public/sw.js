// Succezo Business OS Service Worker
// Network-First for App Shell; Cache-First/Fallback for 3D & Static Catalog Assets
// Background Sync & IndexedDB UGC Outbox Relay Support
const CACHE_NAME = 'succezo-os-v6';
const CATALOG_CACHE = 'succezo-catalog-v6';
const THREE_D_CACHE = 'succezo-3d-v6';
const OUTBOX_DB_NAME = 'succezo_offline_outbox_db';
const OUTBOX_STORE_NAME = 'outbox_mutations';

const STATIC_PRECACHE = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/robots.txt',
  '/sitemap.xml',
];

function countPendingOutboxInSw() {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(OUTBOX_DB_NAME, 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(OUTBOX_STORE_NAME)) {
          db.createObjectStore(OUTBOX_STORE_NAME, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('ugc_snapshots')) {
          db.createObjectStore('ugc_snapshots', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('media_assets')) {
          db.createObjectStore('media_assets', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains(OUTBOX_STORE_NAME)) {
            resolve(0);
            return;
          }
          const tx = db.transaction(OUTBOX_STORE_NAME, 'readonly');
          const countReq = tx.objectStore(OUTBOX_STORE_NAME).count();
          countReq.onsuccess = () => resolve(countReq.result || 0);
          countReq.onerror = () => resolve(0);
        } catch {
          resolve(0);
        }
      };
      req.onerror = () => resolve(0);
    } catch {
      resolve(0);
    }
  });
}

async function notifyClientsToFlushOutbox() {
  const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of clientList) {
    client.postMessage({ type: 'TRIGGER_OUTBOX_FLUSH', timestamp: Date.now() });
  }
  return clientList.length;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        cache.addAll(STATIC_PRECACHE).catch((err) => {
          console.warn('Pre-caching partial note:', err);
        })
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (![CACHE_NAME, CATALOG_CACHE, THREE_D_CACHE].includes(key)) {
              return caches.delete(key);
            }
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  if (type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (type === 'REQUEST_OUTBOX_FLUSH') {
    event.waitUntil(notifyClientsToFlushOutbox());
  }
});

// Background Sync for offline UGC mutations (ledger entries, customer notes, orders, content)
self.addEventListener('sync', (event) => {
  if (event.tag === 'succezo-ugc-sync') {
    event.waitUntil(
      (async () => {
        const pending = await countPendingOutboxInSw();
        if (pending > 0) {
          const clientCount = await notifyClientsToFlushOutbox();
          if (clientCount === 0) {
            throw new Error('No active window client to flush authenticated Firebase outbox yet.');
          }
        }
      })()
    );
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('Authorization') || !url.protocol.startsWith('http')) {
    return;
  }

  // Strictly skip dev modules, API endpoints, OAuth routes, and Firebase Auth calls
  if (
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/auth/')
  ) {
    return;
  }

  // 3D Assets
  if (
    url.pathname.includes('/three') ||
    url.pathname.endsWith('.gltf') ||
    url.pathname.endsWith('.glb') ||
    url.pathname.endsWith('.bin') ||
    url.href.includes('three.js') ||
    url.href.includes('threejs')
  ) {
    event.respondWith(
      caches.open(THREE_D_CACHE).then(async (cache) => {
        const cachedResponse = await cache.match(request);
        const fetchPromise = fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(request, networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(() => cachedResponse);

        return cachedResponse || fetchPromise;
      })
    );
    return;
  }

  // Catalog images & icons
  if (url.pathname.startsWith('/assets/') || request.destination === 'image') {
    event.respondWith(
      caches.open(CATALOG_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkFetch = fetch(request)
          .then((netRes) => {
            if (netRes && netRes.status === 200) {
              cache.put(request, netRes.clone());
            }
            return netRes;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    );
    return;
  }

  // Navigation requests
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(async () => (await caches.match('/')) || (await caches.match('/index.html')) || Response.error())
    );
    return;
  }

  // Default Network-First for compiled bundles
  event.respondWith(
    fetch(request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const resClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, resClone));
        }
        return networkResponse;
      })
      .catch(() => caches.match(request))
  );
});
