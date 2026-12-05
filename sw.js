// Офлайн-кэш оболочки приложения. При изменении файлов увеличьте версию.
const CACHE = 'podhod-v2.7.0';
const ASSETS = ['./', './index.html', './styles.css', './app.js', './config.js', './cloud.js', './push.js', './features.js', './exdb.js', './focus.js', './onboarding.js', './exdb/db.json', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
// Фото упражнений — отдельный кэш, не сбрасывается при обновлении версии (файлы не меняются)
const IMG_CACHE = 'podhod-exdb-img-v1';
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== IMG_CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Stale-while-revalidate для своих файлов; запросы к OpenAI не трогаем
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('/oauth.html')) return; // страница входа для ИИ-ассистентов — всегда из сети
  if (/\/exdb\/(img|g)\//.test(url.pathname)) { // фото: сначала кэш, потом сеть
    e.respondWith(caches.open(IMG_CACHE).then(async c => (await c.match(e.request)) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; })));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async cache => {
    const cached = await cache.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) cache.put(e.request, r.clone()); return r; }).catch(() => null);
    return cached || (await net) || (e.request.mode === 'navigate' ? cache.match('./index.html') : Response.error());
  }));
});

// Push-уведомления от сервера (podhod-push)
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Подход', {
    body: d.body || '', tag: d.tag || undefined, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: d.url || './' },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) if ('focus' in c) return c.focus();
    return self.clients.openWindow(e.notification.data?.url || './');
  }));
});
