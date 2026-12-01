const CACHE_NAME = 'ksm-radioboss-v4';
const CACHE_NAME = 'ksm-radioboss-v6';
const ASSETS = ['./', 'index.html', 'variables.css', 'style.css', 'peerjs.min.js', 'app.js', 'logo.png', 'manifest.json'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter(x => x !== CACHE_NAME).map(x => caches.delete(x))))); self.clients.claim(); });
self.addEventListener('fetch', (e) => {
    if (!e.request.url.startsWith(self.location.origin)) return;
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
