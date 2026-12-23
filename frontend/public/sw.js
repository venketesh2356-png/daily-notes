const CACHE_NAME = 'daily-notes-shell-v3';
const SHARE_DB_NAME = 'daily-notes-share-inbox';
const SHARE_STORE = 'pending';
const SHARE_KEY = 'latest';

function openShareDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SHARE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SHARE_STORE)) {
        db.createObjectStore(SHARE_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function savePendingShareToIdb(payload) {
  const db = await openShareDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SHARE_STORE, 'readwrite');
    tx.objectStore(SHARE_STORE).put(payload, SHARE_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}
const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Web Share Target POST receiver (Android/Chrome/Edge PWA Share Sheet)
  if (
    request.method === 'POST' &&
    url.origin === self.location.origin &&
    url.pathname === '/share-target'
  ) {
    event.respondWith(
      (async () => {
        try {
          const formData = await request.formData();
          const title = String(formData.get('title') || '').slice(0, 240);
          const text = String(formData.get('text') || '').slice(0, 100_000);
          const sharedUrl = String(formData.get('url') || '').slice(0, 2048);
          const rawFiles = formData.getAll('media');
          const files = [];
          for (const item of rawFiles) {
            if (files.length >= 5) break;
            if (item && typeof item === 'object' && typeof item.arrayBuffer === 'function') {
              const size = typeof item.size === 'number' ? item.size : 0;
              if (size <= 0) continue;
              files.push({
                name: String(item.name || 'shared-file').slice(0, 160),
                type: String(item.type || 'application/octet-stream'),
                size,
                blob: item,
              });
            }
          }
          await savePendingShareToIdb({
            title,
            text,
            url: sharedUrl,
            files,
            receivedAt: Date.now(),
          });
        } catch {
          // Redirect cleanly even if form parsing or IndexedDB fails
        }
        return Response.redirect('/?share_inbox=1', 303);
      })()
    );
    return;
  }

  if (request.method !== 'GET') return;

  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
    return;
  }

  // Immutable content-hashed Vite bundles: cache-first
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response && response.status === 200 && response.type === 'basic') {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
            }
            return response;
          })
      )
    );
    return;
  }

  // SPA navigation requests: network-first with cached app shell fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', clone));
          }
          return response;
        })
        .catch(() =>
          caches
            .match(request)
            .then((cached) => cached || caches.match('/index.html'))
        )
    );
    return;
  }

  // Other same-origin static assets: network-first with cache fallback
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => cached || caches.match('/index.html'))
      )
  );
});

// Reminders sent by the API, which arrive even when the app is closed.
self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    // Browsers require a notification for every push, so show a plain one.
  }
  event.waitUntil(
    self.registration.showNotification(message.title || 'Daily Notes', {
      body: message.body || 'You have a reminder',
      tag: message.tag,
      icon: '/icon-192.png',
      data: { noteId: message.noteId },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const noteId = Number(event.notification.data && event.notification.data.noteId) || null;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const app = windows.find((w) => !new URL(w.url).pathname.startsWith('/s/'));
      if (app) {
        // The open app switches notes itself, so nothing being typed is lost.
        if (noteId) app.postMessage({ type: 'OPEN_NOTE', noteId });
        await app.focus();
        return;
      }
      await self.clients.openWindow(noteId ? `/?view=all&note=${noteId}` : '/');
    })()
  );
});
