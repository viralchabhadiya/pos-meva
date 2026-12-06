/* Offline cache when the POS is opened from the sync server (http/https) — e.g. on a phone or tablet.
 * Not used when the POS is opened as a file or inside the desktop / mobile app. */
const CACHE = 'sukhameva-v2.2.0';
const FILES = [
  './', './index.html', './style.css', './fonts.css', './i18n.js', './manifest.json', './icon.png', './icon.svg',
  './lib/qrcode.js', './lib/icons.js', './lib/barcode.js',
  './js/core.js', './js/ui.js', './js/print.js', './js/sell.js', './js/bills.js', './js/stock.js', './js/khata.js', './js/excel.js', './js/stockflow.js',
  './js/expense.js', './js/report.js', './js/settings.js', './js/sync.js', './js/main.js',
  './fonts/hind-latin-400-normal.woff2', './fonts/hind-latin-500-normal.woff2', './fonts/hind-latin-600-normal.woff2', './fonts/hind-latin-700-normal.woff2',
  './fonts/hind-devanagari-400-normal.woff2', './fonts/hind-devanagari-500-normal.woff2', './fonts/hind-devanagari-600-normal.woff2', './fonts/hind-devanagari-700-normal.woff2',
  './fonts/hind-vadodara-gujarati-400-normal.woff2', './fonts/hind-vadodara-gujarati-500-normal.woff2', './fonts/hind-vadodara-gujarati-600-normal.woff2', './fonts/hind-vadodara-gujarati-700-normal.woff2'
];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  // network first (always the newest POS), cached copy when offline
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('./index.html'))));
});
