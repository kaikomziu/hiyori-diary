// 毎日の通知（Web Push）。購読情報と通知の時刻だけをサーバー（Supabase の hd-push）に送る。日記の中身は送らない
(function () {
  const CFG = window.HIYORI_CONFIG;

  function supported() {
    return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && location.protocol !== 'file:';
  }
  function isIOS() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function standalone() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }

  // 使えないときの理由（使えるなら空）
  function blocker() {
    if (isIOS() && !standalone()) return 'iPhone・iPad では、ホーム画面に追加したアプリから開くと通知を設定できます（iOS 16.4 以降）。';
    if (!supported()) return 'このブラウザは通知に対応していません。';
    if (Notification.permission === 'denied') return '通知がブロックされています。ブラウザ（またはスマホ）の設定で、このサイトの通知を許可してください。';
    return '';
  }

  function b64ToBytes(s) {
    const pad = '='.repeat((4 - (s.length % 4)) % 4);
    const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  }

  async function post(body) {
    const res = await fetch(CFG.pushUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error('通知の設定に失敗しました (' + res.status + (j.error ? ' ' + j.error : '') + ')');
    return j;
  }

  async function currentSub() {
    if (!supported()) return null;
    const reg = await navigator.serviceWorker.ready;
    return reg.pushManager.getSubscription();
  }

  function payload(sub) {
    const j = sub.toJSON();
    const today = Store.fmt(new Date());
    return {
      action: 'subscribe',
      endpoint: j.endpoint,
      keys: j.keys,
      time: Settings.get('notifyTime') || '21:00',
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Tokyo',
      skipWritten: Settings.get('notifySkip') !== false,
      writtenDate: Store.get(today) ? today : null,
    };
  }

  async function enable() {
    const why = blocker();
    if (why) throw new Error(why);
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('通知が許可されませんでした');
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(CFG.vapidPublicKey) });
    await post(payload(sub));
    Settings.set('notifyOn', true);
    Settings.set('notifyCheck', Store.fmt(new Date()));
  }

  async function disable() {
    Settings.set('notifyOn', false);
    const sub = await currentSub();
    if (!sub) return;
    const endpoint = sub.endpoint;
    await sub.unsubscribe().catch(() => {});
    await post({ action: 'unsubscribe', endpoint }).catch(() => {});
  }

  // 時刻などを変えたとき
  async function update() {
    if (!Settings.get('notifyOn')) return;
    const sub = await currentSub();
    if (!sub) return enable();
    await post(payload(sub));
  }

  async function test() {
    const sub = await currentSub();
    if (!sub) throw new Error('先に通知をオンにしてください');
    await post({ action: 'test', endpoint: sub.endpoint });
  }

  // 今日の日記を書いたら知らせる（その日の通知を止めるため。日付だけ送る）
  async function written(date) {
    if (!Settings.get('notifyOn') || Settings.get('notifySkip') === false) return;
    if (date !== Store.fmt(new Date()) || Settings.get('notifyPing') === date) return;
    const sub = await currentSub().catch(() => null);
    if (!sub) return;
    Settings.set('notifyPing', date);
    post({ action: 'written', endpoint: sub.endpoint, date }).catch(() => Settings.set('notifyPing', ''));
  }

  // 1日1回、購読がまだ生きているか確かめて登録しなおす（ブラウザが購読を作り直すことがあるため）
  async function check() {
    if (!Settings.get('notifyOn') || !supported()) return;
    const today = Store.fmt(new Date());
    if (Settings.get('notifyCheck') === today) return;
    try {
      if (Notification.permission !== 'granted') { Settings.set('notifyOn', false); return; }
      await update();
      Settings.set('notifyCheck', today);
    } catch (e) {}
  }

  window.Notify = { supported, blocker, enable, disable, update, test, written, check };
})();
