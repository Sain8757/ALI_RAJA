const CACHE_NAME = 'ali-raja-jmi-v3.99.10';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './css/responsive.css',
  './js/api.js',
  './js/storage.js',
  './js/auth.js',
  './js/generator.js',
  './js/timer.js',
  './js/analytics.js',
  './js/vocab.js',
  './js/dictionary.js',
  './js/studentTools.js',
  './js/studybuddy.js',
  './js/dashboard.js',
  './js/practice.js',
  './js/examination.js',
  './js/results.js',
  './js/mistakes.js',
  './js/daily.js',
  './js/parent.js',
  './js/profile.js',
  './js/schedule.js',
  './js/vc.js',
  './js/app.js',
  './data/subjects.json',
  './data/questions.json',
  './assets/favicon.svg',
  './assets/logo.png',
  './assets/daily-timetable.png',
  './assets/icon-180.png',
  './assets/icon-192.png',
  './assets/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const isPdfJsCdn = url.origin === 'https://cdnjs.cloudflare.com' && url.pathname.includes('/pdf.js/');
  if (url.origin !== self.location.origin && !isPdfJsCdn) return;

  // Never cache API responses in Service Worker Cache API
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', clone));
          }
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return networkResponse;
        })
        .catch(() => cached);

      return cached || fetchPromise;
    })
  );
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (_err) {
    payload = { body: event.data ? event.data.text() : 'Ali, padhai ka time ho gaya!' };
  }
  const title = payload.title || 'ALI RAJA • Study Reminder';
  const body = payload.body || 'Ali, apna timetable chapter open kar lo!';
  const alertMeta = {
    alertId: payload.alertId || (`push_${Date.now()}`),
    title,
    body,
    createdAt: payload.createdAt || Date.now(),
    isParentAlert: Boolean(payload.isParentAlert),
    isVcCall: Boolean(payload.isVcCall),
    callId: payload.callId || null
  };
  const options = {
    body,
    icon: './assets/icon-192.png',
    badge: './assets/icon-192.png',
    tag: payload.tag || 'aliraja-study-reminder',
    renotify: Boolean(payload.renotify),
    data: {
      url: payload.url || './',
      ...alertMeta
    }
  };
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      (alertMeta.isParentAlert || alertMeta.isVcCall)
        ? clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
            for (const client of windowClients) {
              if (client.url && client.url.startsWith(self.location.origin)) {
                try {
                  if (alertMeta.isVcCall) {
                    client.postMessage({
                      type: 'VC_INCOMING_CALL',
                      callId: alertMeta.callId,
                      title,
                      createdAt: alertMeta.createdAt
                    });
                  } else {
                    client.postMessage({
                      type: 'PARENT_ALERT_RECEIVED',
                      fromSwPush: true,
                      alert: alertMeta,
                      url: payload.url || './'
                    });
                  }
                } catch (_err) {}
              }
            }
          })
        : Promise.resolve()
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = (event.notification && event.notification.data) || {};
  const rawUrl = data.url || './';
  const targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url && client.url.startsWith(self.location.origin)) {
          return client.focus().then((focused) => {
            const target = focused || client;
            try {
              target.postMessage({ type: 'OPEN_ALERT_TARGET', url: targetUrl });
              if (data.isVcCall) {
                target.postMessage({
                  type: 'VC_INCOMING_CALL',
                  callId: data.callId || null,
                  title: data.title || event.notification.title || 'Parent Video Call',
                  createdAt: data.createdAt || Date.now()
                });
              } else if (data.isParentAlert && data.body) {
                target.postMessage({
                  type: 'PARENT_ALERT_RECEIVED',
                  fromSwPush: true,
                  alert: {
                    alertId: data.alertId || (`click_${Date.now()}`),
                    title: data.title || event.notification.title || 'Parent Reminder — ALI RAJA',
                    body: data.body,
                    createdAt: data.createdAt || Date.now(),
                    isParentAlert: true
                  },
                  url: targetUrl
                });
              }
            } catch (_err) {}
            return target;
          });
        }
      }
      return clients.openWindow(targetUrl);
    })
  );
});
