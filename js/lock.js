// パスコードロック（4けた）。日記をのぞき見されないための画面ロック（データの暗号化ではない）
(function () {
  const $ = (id) => document.getElementById(id);
  let mode = 'unlock';   // unlock / set1 / set2 / verify
  let input = '';
  let first = '';
  let fails = 0;
  let waitUntil = 0;
  let hiddenAt = 0;
  let resolver = null;

  async function hash(pin, salt) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  const enabled = () => !!Settings.get('lockHash');

  function open(m, title) {
    mode = m; input = ''; first = '';
    $('lockTitle').textContent = title;
    $('lockMsg').textContent = '';
    $('lockCancel').hidden = m === 'unlock';
    $('lock').hidden = false;
    document.body.classList.add('locked');
    render();
  }
  function close() {
    $('lock').hidden = true;
    document.body.classList.remove('locked');
  }

  function render() {
    [...$('lockDots').children].forEach((d, i) => d.classList.toggle('on', i < input.length));
  }

  function shake(msg) {
    $('lockMsg').textContent = msg;
    $('lockDots').classList.remove('shake'); void $('lockDots').offsetWidth; $('lockDots').classList.add('shake');
    input = ''; render();
  }

  async function done() {
    const pin = input;
    if (mode === 'unlock' || mode === 'verify') {
      if (Date.now() < waitUntil) { shake('少し待ってからもう一度'); return; }
      const ok = (await hash(pin, Settings.get('lockSalt'))) === Settings.get('lockHash');
      if (!ok) {
        fails++;
        if (fails >= 5) { waitUntil = Date.now() + 30000; fails = 0; shake('5回まちがえました。30秒待ってください'); }
        else shake('パスコードがちがいます');
        return;
      }
      fails = 0;
      close();
      if (resolver) { resolver(true); resolver = null; }
    } else if (mode === 'set1') {
      first = pin; input = ''; mode = 'set2';
      $('lockTitle').textContent = 'もう一度入れてください';
      render();
    } else if (mode === 'set2') {
      if (pin !== first) { mode = 'set1'; $('lockTitle').textContent = '新しいパスコード（4けた）'; shake('一致しませんでした。はじめから'); return; }
      const salt = crypto.getRandomValues(new Uint32Array(2)).join('-');
      Settings.set('lockSalt', salt);
      Settings.set('lockHash', await hash(pin, salt));
      close();
      if (resolver) { resolver(true); resolver = null; }
    }
  }

  function press(k) {
    if (k === 'del') { input = input.slice(0, -1); render(); return; }
    if (input.length >= 4) return;
    input += k;
    render();
    if (input.length === 4) setTimeout(done, 120);
  }

  // パスコードを決める（決めたら true）
  function setup() {
    return new Promise((r) => { resolver = r; open('set1', '新しいパスコード（4けた）'); });
  }
  // 今のパスコードを確かめる（やめるときなど）
  function verify() {
    return new Promise((r) => { resolver = r; open('verify', '今のパスコードを入れてください'); });
  }
  function disable() {
    Settings.set('lockHash', '');
    Settings.set('lockSalt', '');
  }

  function init() {
    const pad = $('lockPad');
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].forEach((k) => {
      const b = document.createElement('button');
      b.type = 'button';
      if (!k) { b.className = 'blank'; b.disabled = true; }
      else { b.textContent = k === 'del' ? '←' : k; b.setAttribute('aria-label', k === 'del' ? '1文字消す' : k); b.onclick = () => press(k); }
      pad.appendChild(b);
    });
    $('lockCancel').onclick = () => { close(); if (resolver) { resolver(false); resolver = null; } };
    document.addEventListener('keydown', (e) => {
      if ($('lock').hidden) return;
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
    });
    // 裏に回ってから一定時間たったらロック
    document.addEventListener('visibilitychange', () => {
      if (!enabled()) return;
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt >= (Settings.get('lockAfter') ?? 60) * 1000 && $('lock').hidden) open('unlock', 'パスコードを入れてください');
    });
    if (enabled()) open('unlock', 'パスコードを入れてください');
  }

  window.Lock = { init, enabled, setup, verify, disable };
})();
