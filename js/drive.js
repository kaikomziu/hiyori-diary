// Google ドライブとの同期
// ・日記本体はアプリ専用フォルダ（appDataFolder）の hiyori-diary.json に保存（ユーザーのドライブには見えない）
// ・「バックアップ」「テキスト書き出し」はマイドライブに見えるファイルとして作る（drive.file 権限）
(function () {
  const SCOPES = 'https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/drive.file';
  const FILE_NAME = 'hiyori-diary.json';
  const TOKEN_KEY = 'hiyori.v1.token';
  const API = 'https://www.googleapis.com/drive/v3';
  const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

  let gisLoaded = null;
  let tokenClient = null;
  let token = null;
  // トークンは端末に残す（アプリを閉じても有効期限の約1時間は使える）
  try {
    const t = JSON.parse(localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || 'null');
    if (t && t.exp > Date.now() + 60000) token = t;
    sessionStorage.removeItem(TOKEN_KEY);
  } catch (e) {}
  const saveToken = () => { try { token ? localStorage.setItem(TOKEN_KEY, JSON.stringify(token)) : localStorage.removeItem(TOKEN_KEY); } catch (e) {} };
  if (token) saveToken();
  let pending = null;

  function clientId() {
    return (window.HIYORI_CONFIG.googleClientId || Settings.get('clientId') || '').trim();
  }

  function loadGis() {
    if (gisLoaded) return gisLoaded;
    gisLoaded = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = resolve;
      s.onerror = () => { gisLoaded = null; reject(new Error('Google のログイン部品を読み込めませんでした（オフライン？）')); };
      document.head.appendChild(s);
    });
    return gisLoaded;
  }

  function hasToken() { return !!(token && token.exp > Date.now() + 60000); }

  // ---- つなぎっぱなし（更新トークン）----
  // 一度ログインすると、サーバー（hd-auth）で「更新トークン」をもらい端末に保存する。
  // 以後はアクセストークンが切れても、タップなしで新しいものをもらえる。
  const REFRESH_KEY = 'hiyori.v1.refresh';
  const AUTH_URL = () => window.HIYORI_CONFIG.authUrl || '';
  function getRefresh() {
    try { const r = JSON.parse(localStorage.getItem(REFRESH_KEY) || 'null'); return r && r.cid === clientId() ? r.rt : ''; } catch (e) { return ''; }
  }
  function setRefresh(rt) { try { rt ? localStorage.setItem(REFRESH_KEY, JSON.stringify({ rt, cid: clientId() })) : localStorage.removeItem(REFRESH_KEY); } catch (e) {} }
  const canSilent = () => !!(getRefresh() && Settings.get('driveLinked'));

  async function authCall(body) {
    const res = await fetch(AUTH_URL(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ client_id: clientId() }, body)) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(j.error || 'auth'), { status: res.status, code: j.error });
    return j;
  }
  // サーバーの準備ができているか（クライアントシークレット設定済み・ID 一致）。結果は覚えておく
  let statusP = null;
  function serverReady() {
    if (!AUTH_URL() || !clientId()) return Promise.resolve(false);
    if (!statusP) statusP = authCall({ action: 'status' }).then((j) => !!j.ready).catch(() => { statusP = null; return false; });
    return statusP;
  }
  function setToken(access, expiresIn) {
    token = { access, exp: Date.now() + (expiresIn || 3600) * 1000 };
    saveToken();
  }
  // 更新トークンで新しいアクセストークンをもらう（ポップアップなし）
  async function silent() {
    const rt = getRefresh();
    if (!rt) return false;
    try {
      const j = await authCall({ action: 'refresh', refresh_token: rt });
      setToken(j.access_token, j.expires_in);
      return true;
    } catch (e) {
      if (e.status === 401) setRefresh(''); // 取り消された・期限切れ
      return false;
    }
  }

  // ボタンを押したときに呼ぶ（つなぎっぱなしにできないときだけポップアップが出る）
  function signIn(interactive) {
    if (hasToken()) return Promise.resolve(token.access);
    if (!pending) pending = doSignIn(interactive).finally(() => { pending = null; });
    return pending;
  }
  async function doSignIn(interactive) {
    const id = clientId();
    if (!id) throw new Error('先に設定でクライアント ID を入れてください');
    if (await silent()) return token.access;
    if (interactive === 'silent') throw Object.assign(new Error('もう一度つないでください'), { auth: true });
    const [ready] = await Promise.all([serverReady(), loadGis()]);
    return ready ? codeFlow(id) : tokenFlow(id, interactive);
  }

  // 認可コード方式：サーバーで交換して、更新トークンも受け取る
  function codeFlow(id) {
    return new Promise((resolve, reject) => {
      const client = google.accounts.oauth2.initCodeClient({
        client_id: id,
        scope: SCOPES,
        ux_mode: 'popup',
        callback: async (res) => {
          if (res.error) { reject(new Error('ログインできませんでした: ' + res.error)); return; }
          if (!google.accounts.oauth2.hasGrantedAllScopes(res, ...SCOPES.split(' '))) {
            Settings.set('driveLinked', false);
            reject(new Error('ドライブへのアクセスが許可されませんでした。もう一度つないで、許可画面のチェックをすべて入れてください'));
            return;
          }
          try {
            const j = await authCall({ action: 'exchange', code: res.code });
            setToken(j.access_token, j.expires_in);
            if (j.refresh_token) setRefresh(j.refresh_token);
            Settings.set('driveLinked', true);
            resolve(token.access);
          } catch (e) {
            reject(new Error(e.code === 'scope' ? 'ドライブへのアクセスが許可されませんでした。許可画面のチェックをすべて入れてください' : 'ログインの仕上げに失敗しました（' + (e.code || e.message) + '）'));
          }
        },
        error_callback: (err) => reject(new Error(err && err.type === 'popup_closed' ? 'ログインがキャンセルされました' : 'ログイン画面を開けませんでした')),
      });
      // GIS のコード方式は毎回確認画面を出し、更新トークンも必ず返す（端末ごとに最初の1回だけ通る）
      client.requestCode();
    });
  }

  // 前からの方式（サーバーが使えないとき）：1時間ごとにつなぎ直しが必要
  function tokenFlow(id, interactive) {
    return new Promise((resolve, reject) => {
      tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: id,
        scope: SCOPES,
        callback: (res) => {
          if (res.error) { reject(new Error('ログインできませんでした: ' + res.error)); return; }
          // 許可画面でドライブのチェックを外されたときは、つながなかったことにする
          if (!google.accounts.oauth2.hasGrantedAllScopes(res, ...SCOPES.split(' '))) {
            Settings.set('driveLinked', false);
            reject(new Error('ドライブへのアクセスが許可されませんでした。もう一度つないで、許可画面のチェックをすべて入れてください'));
            return;
          }
          setToken(res.access_token, res.expires_in);
          Settings.set('driveLinked', true);
          resolve(token.access);
        },
        error_callback: (err) => reject(new Error(err && err.type === 'popup_closed' ? 'ログインがキャンセルされました' : 'ログイン画面を開けませんでした')),
      });
      tokenClient.requestAccessToken({ prompt: interactive && !Settings.get('driveLinked') ? 'consent' : '' });
    });
  }

  function signOut() {
    const rt = getRefresh();
    if (window.google && google.accounts) {
      // 更新トークンを取り消すと、この端末からの許可がまとめて消える
      try { if (rt) google.accounts.oauth2.revoke(rt, () => {}); else if (token) google.accounts.oauth2.revoke(token.access, () => {}); } catch (e) {}
    } else if (rt) {
      fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(rt), { method: 'POST' }).catch(() => {});
    }
    token = null;
    saveToken();
    setRefresh('');
    Settings.set('driveLinked', false);
  }

  async function api(url, opts = {}, retried) {
    if (!hasToken() && !(await silent())) throw Object.assign(new Error('ログインの期限が切れました。もう一度つないでください'), { auth: true });
    const res = await fetch(url, Object.assign({}, opts, {
      headers: Object.assign({ Authorization: 'Bearer ' + token.access }, opts.headers || {}),
    }));
    if (res.status === 401 && !retried && getRefresh()) {
      token = null; saveToken();
      if (await silent()) return api(url, opts, true);
    }
    if (res.status === 401) {
      token = null; saveToken();
      throw Object.assign(new Error('ログインの期限が切れました。もう一度つないでください'), { auth: true });
    }
    if (!res.ok) throw await apiError(res);
    return res;
  }

  // Google から返ってきたエラーの理由を、わかる言葉にする
  async function apiError(res) {
    let reason = '', msg = '';
    try {
      const j = await res.json();
      const e = j.error || {};
      msg = e.message || '';
      reason = ((e.errors || [])[0] || {}).reason || '';
      const info = (e.details || []).find((d) => d.reason);
      if (info) reason = reason || info.reason;
      if (/SERVICE_DISABLED|accessNotConfigured/.test(JSON.stringify(e))) reason = 'accessNotConfigured';
      if (/ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficient/i.test(JSON.stringify(e))) reason = reason === 'accessNotConfigured' ? reason : 'insufficientPermissions';
    } catch (e) {}
    console.warn('Drive API error', res.status, reason, msg);
    if (reason === 'accessNotConfigured') {
      return new Error('Google Cloud のプロジェクトで「Google Drive API」が有効になっていません。有効にしてから数分待って、もう一度同期してください');
    }
    if (reason === 'insufficientPermissions') {
      token = null; saveToken(); setRefresh(''); Settings.set('driveLinked', false);
      return Object.assign(new Error('ドライブへのアクセスが許可されていません。もう一度つないで、許可画面のチェックをすべて入れてください'), { auth: true });
    }
    if (/rateLimit|userRateLimit/i.test(reason)) return new Error('ドライブが混んでいます。少し待ってからもう一度どうぞ');
    return new Error('ドライブとの通信に失敗しました (' + res.status + (reason ? ' ' + reason : '') + ')' + (msg ? '：' + msg : ''));
  }

  async function findFile() {
    const q = encodeURIComponent("name='" + FILE_NAME + "'");
    const res = await api(API + '/files?spaces=appDataFolder&q=' + q + '&fields=files(id,modifiedTime)&orderBy=modifiedTime desc');
    const j = await res.json();
    return (j.files || [])[0] || null;
  }

  function multipart(meta, content, mime) {
    const boundary = 'hiyori' + Math.random().toString(36).slice(2);
    const body =
      '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) +
      '\r\n--' + boundary + '\r\nContent-Type: ' + mime + '\r\n\r\n' + content + '\r\n--' + boundary + '--';
    return { body, type: 'multipart/related; boundary=' + boundary };
  }

  // 同期：ドライブの内容を取り込み → 合わせた結果をドライブに書き戻す
  async function sync(interactive) {
    if (!hasToken()) {
      if (interactive) await signIn(true);
      else if (canSilent()) await signIn('silent');
      else return { skipped: true };
    }
    const file = await findFile();
    let pulled = 0;
    if (file) {
      const res = await api(API + '/files/' + file.id + '?alt=media');
      const data = await res.json().catch(() => null);
      if (data && data.entries) pulled = Store.merge(data.entries);
    }
    await syncPhotos();
    const content = JSON.stringify(Store.exportData());
    if (file) {
      await api(UPLOAD + '/files/' + file.id + '?uploadType=media', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: content,
      });
    } else {
      const m = multipart({ name: FILE_NAME, parents: ['appDataFolder'] }, content, 'application/json');
      await api(UPLOAD + '/files?uploadType=multipart', { method: 'POST', headers: { 'Content-Type': m.type }, body: m.body });
    }
    Settings.set('lastSync', Date.now());
    return { pulled };
  }

  // 写真：日記で使っている写真をドライブと端末でそろえ、使われなくなった写真はドライブから消す
  async function listPhotos() {
    const map = new Map();
    let page = '';
    do {
      const q = encodeURIComponent("name contains 'photo-'");
      const res = await api(API + '/files?spaces=appDataFolder&pageSize=1000&q=' + q + '&fields=nextPageToken,files(id,name)' + (page ? '&pageToken=' + page : ''));
      const j = await res.json();
      (j.files || []).forEach((f) => { const m = /^photo-(.+)\.jpg$/.exec(f.name); if (m) map.set(m[1], f.id); });
      page = j.nextPageToken || '';
    } while (page);
    return map;
  }

  async function syncPhotos() {
    if (!window.Photos) return;
    const referenced = new Set();
    const dateOf = {};
    Store.all().forEach((e) => (e.photos || []).forEach((id) => { referenced.add(id); dateOf[id] = e.date; }));
    const remote = await listPhotos();
    for (const id of referenced) {
      const local = await Photos.get(id);
      if (local && !remote.has(id)) {
        const boundary = 'hiyori' + Math.random().toString(36).slice(2);
        const body = new Blob([
          '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' +
          JSON.stringify({ name: 'photo-' + id + '.jpg', parents: ['appDataFolder'], mimeType: 'image/jpeg' }) +
          '\r\n--' + boundary + '\r\nContent-Type: image/jpeg\r\n\r\n',
          local.blob,
          '\r\n--' + boundary + '--',
        ]);
        await api(UPLOAD + '/files?uploadType=multipart', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body });
      } else if (!local && remote.has(id)) {
        const res = await api(API + '/files/' + remote.get(id) + '?alt=media');
        await Photos.put({ id, date: dateOf[id], blob: await res.blob(), createdAt: Date.now() });
      }
    }
    for (const [id, fileId] of remote) {
      if (!referenced.has(id)) await api(API + '/files/' + fileId, { method: 'DELETE' }).catch(() => {});
    }
    Photos.cleanup(referenced).catch(() => {});
  }

  // マイドライブに見えるファイルを作る
  async function saveVisible(name, content, mime) {
    await signIn(true);
    const m = multipart({ name, mimeType: mime }, content, mime + '; charset=UTF-8');
    const res = await api(UPLOAD + '/files?uploadType=multipart&fields=id,webViewLink', {
      method: 'POST', headers: { 'Content-Type': m.type }, body: m.body,
    });
    return res.json();
  }

  // 前につないだことがあるのに期限切れのとき、許可画面なしでつなぎ直す（タップの中で呼ぶ）
  function reconnect() {
    if (hasToken() || !Settings.get('driveLinked') || !clientId()) return null;
    return signIn(false);
  }

  window.Drive = { signIn, reconnect, canSilent, ready: () => hasToken() || canSilent(), serverReady, signOut, sync, saveVisible, hasToken, clientId, isLinked: () => !!Settings.get('driveLinked') };
})();
