/* eslint-disable no-restricted-globals */
// service worker بسيط: بيخلي اللوحة تفتح بسرعة وبتحتوي على نسخة احتياطية
// لو النت قطع. مفيش أي بيانات حساسة بتتخزن: الصفحات نفسها محمية بالجلسة
// على السيرفر، والكاش هنا للطلبات الثابتة بس (صفحة القشرة + الأيقونات).
const CACHE = 'amc-shell-v1';
const SHELL = ['/', '/icon-512.png', '/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => undefined));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // أي طلب على الـAPI أو صفحة محمية: شبكة أولًا، ومن غير كاش للردود
  if (url.pathname.startsWith('/api/')) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && (req.destination === 'image' || req.destination === 'style' || req.destination === 'script')) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => undefined);
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('/'))),
  );
});
