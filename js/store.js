// 日記データの保存（この端末の localStorage）
// 1日1件。キーは日付 "YYYY-MM-DD"。消した日記は deleted:true の印を残して同期で伝える。
(function () {
  const KEY = 'hiyori.v1.entries';
  const SKEY = 'hiyori.v1.settings';

  let entries = {};
  try { entries = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { entries = {}; }

  const listeners = new Set();
  function persist() {
    localStorage.setItem(KEY, JSON.stringify(entries));
    listeners.forEach((fn) => fn());
  }

  function isEmpty(e) {
    return !e || (!(e.body || '').trim() && !(e.title || '').trim() && !e.mood && !(e.tags || []).length && !(e.photos || []).length);
  }

  const Store = {
    onChange(fn) { listeners.add(fn); },
    get(date) {
      const e = entries[date];
      return e && !e.deleted ? e : null;
    },
    // 中身を保存。空になったら削除扱いにする
    put(date, data) {
      const now = Date.now();
      const prev = entries[date];
      const next = {
        date,
        mood: data.mood || null,
        title: data.title || '',
        body: data.body || '',
        tags: data.tags || [],
        photos: data.photos || [],
        weather: data.weather || null,
        createdAt: prev && !prev.deleted ? prev.createdAt : now,
        updatedAt: now,
      };
      if (isEmpty(next)) {
        if (prev && !prev.deleted) entries[date] = { date, deleted: true, updatedAt: now };
        else return;
      } else {
        entries[date] = next;
      }
      persist();
    },
    remove(date) {
      entries[date] = { date, deleted: true, updatedAt: Date.now() };
      persist();
    },
    // 消したものを除いた一覧（新しい順）
    all() {
      return Object.values(entries).filter((e) => !e.deleted).sort((a, b) => (a.date < b.date ? 1 : -1));
    },
    raw() { return entries; },
    // 別の場所（ドライブ・ファイル）のデータと合わせる。新しく更新されたほうを残す
    merge(other) {
      let changed = 0;
      for (const [date, e] of Object.entries(other || {})) {
        if (!e || typeof e !== 'object' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
        const mine = entries[date];
        if (!mine || (e.updatedAt || 0) > (mine.updatedAt || 0)) {
          entries[date] = e;
          changed++;
        }
      }
      if (changed) persist();
      return changed;
    },
    exportData() {
      return { app: 'hiyori-diary', version: 1, exportedAt: new Date().toISOString(), entries };
    },
    // 連続で書いている日数（今日か昨日から数える）
    streak(today) {
      let d = new Date(today + 'T00:00:00');
      if (!Store.get(fmt(d))) d.setDate(d.getDate() - 1);
      let n = 0;
      while (Store.get(fmt(d))) { n++; d.setDate(d.getDate() - 1); }
      return n;
    },
  };

  function fmt(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  Store.fmt = fmt;

  // 設定
  const defaults = { clientId: '', geminiKey: '', geminiModel: '', theme: 'auto', font: 'serif', autoSync: true, driveLinked: false, lastSync: 0 };
  let settings = defaults;
  try { settings = Object.assign({}, defaults, JSON.parse(localStorage.getItem(SKEY) || '{}')); } catch (e) {}
  const Settings = {
    get(k) { return settings[k]; },
    set(k, v) { settings[k] = v; localStorage.setItem(SKEY, JSON.stringify(settings)); },
  };

  window.Store = Store;
  window.Settings = Settings;
})();
