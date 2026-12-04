// ひより日記のサービスワーカー：画面のファイルを端末に置いて、オフラインでも開けるようにする
const CACHE = 'hiyori-v0.4.1';
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'js/config.js', 'js/store.js', 'js/drive.js', 'js/helper.js', 'js/notify.js', 'js/photos.js', 'js/tools.js', 'js/motivate.js', 'js/lock.js', 'js/app.js',
  'icons/icon.svg', 'icons/mascot.svg', 'icons/icon-192.png', 'icons/icon-180.png',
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
    // HTTP キャッシュの古いファイルを使わないよう、毎回サーバーに確認する（変わっていなければ軽い）
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});

// 毎日の通知
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'ひより日記', {
    body: d.body || '今日のこと、少しだけ書いてみよう。',
    icon: 'icons/icon-192.png',
    badge: 'icons/badge-96.png',
    tag: 'hiyori-daily',
    renotify: true,
    data: { url: d.url || './' },
  }));
});

// 通知をタップしたら、開いている画面を前に出す（なければ開く）
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data && e.notification.data.url || './', self.registration.scope).href;
  e.waitUntil((async () => {
    const list = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope)) { await c.focus(); c.postMessage({ type: 'open-today' }); return; }
    }
    await clients.openWindow(url);
  })());
});
