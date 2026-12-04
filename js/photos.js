// 写真：端末の IndexedDB に保存（localStorage には入りきらないため）。ドライブ同期では appDataFolder に photo-<id>.jpg として置く
(function () {
  const DB = 'hiyori';
  const STORE = 'photos';
  const MAX_SIDE = 1600;
  const QUALITY = 0.82;
  let dbp = null;
  const urls = new Map();

  function db() {
    if (!dbp) {
      dbp = new Promise((resolve, reject) => {
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    }
    return dbp;
  }
  async function tx(mode, fn) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const t = d.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(req && req.result);
      t.onerror = () => reject(t.error);
    });
  }

  const get = (id) => tx('readonly', (s) => s.get(id));
  const put = (rec) => tx('readwrite', (s) => s.put(rec));
  const del = (id) => { revoke(id); return tx('readwrite', (s) => s.delete(id)); };
  const allIds = () => tx('readonly', (s) => s.getAllKeys());
  const has = async (id) => !!(await get(id));

  function revoke(id) { if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); } }

  // 表示用の URL（なければ null）
  async function url(id) {
    if (urls.has(id)) return urls.get(id);
    const rec = await get(id);
    if (!rec) return null;
    const u = URL.createObjectURL(rec.blob);
    urls.set(id, u);
    return u;
  }

  // 選んだ画像を小さくして保存し、id を返す
  async function add(file, date) {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) { bmp = await createImageBitmap(file); }
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(bmp, 0, 0, w, h);
    bmp.close && bmp.close();
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', QUALITY));
    const id = date.replace(/-/g, '') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await put({ id, date, blob, w, h, createdAt: Date.now() });
    // 写真があるときは、ブラウザに消されにくくしてもらう
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    return id;
  }

  // どの日記からも使われていない写真を消す（消した日記の「元に戻す」に間に合うよう、少し古いものだけ）
  async function cleanup(referenced) {
    const ids = await allIds();
    for (const id of ids) {
      if (referenced.has(id)) continue;
      const rec = await get(id);
      if (rec && Date.now() - (rec.createdAt || 0) > 10 * 60 * 1000) await del(id);
    }
  }

  window.Photos = { add, get, put, del, url, has, allIds, cleanup };
})();
