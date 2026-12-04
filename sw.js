// ひより日記のサービスワーカー：画面のファイルを端末に置いて、オフラインでも開けるようにする
const CACHE = 'hiyori-v0.1.1';
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'js/config.js', 'js/store.js', 'js/drive.js', 'js/helper.js', 'js/app.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-180.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 自分のサイトのファイルだけ扱う（Google・Gemini との通信はそのまま通す）
// ネットにつながるときは最新を取り、だめならキャッシュを使う
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
