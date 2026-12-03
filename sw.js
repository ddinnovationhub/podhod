// Офлайн-кэш оболочки приложения. При изменении файлов увеличьте версию.
const CACHE = 'podhod-v1.8.0';
const ASSETS = ['./', './index.html', './styles.css', './app.js', './config.js', './cloud.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Stale-while-revalidate для своих файлов; запросы к OpenAI не трогаем
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('/oauth.html')) return; // страница входа для ИИ-ассистентов — всегда из сети
  e.respondWith(caches.open(CACHE).then(async cache => {
    const cached = await cache.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) cache.put(e.request, r.clone()); return r; }).catch(() => null);
    return cached || (await net) || (e.request.mode === 'navigate' ? cache.match('./index.html') : Response.error());
  }));
});
