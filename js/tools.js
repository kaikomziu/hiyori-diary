// 書く道具：音声入力・書き出しの型・時刻スタンプ・天気
(function () {
  // ---- 音声入力 ----
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let active = null;

  // カーソルの位置に文字を入れる
  function insertAt(t, text) {
    const s = t.selectionStart ?? t.value.length, e = t.selectionEnd ?? t.value.length;
    t.value = t.value.slice(0, s) + text + t.value.slice(e);
    const p = s + text.length;
    t.setSelectionRange(p, p);
    t.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function attachVoice(btn, target, onError) {
    if (!SR) { btn.hidden = true; return; }
    btn.hidden = false;
    btn.addEventListener('click', () => {
      if (active && active.btn === btn) { active.rec.stop(); return; }
      if (active) active.rec.stop();
      const rec = new SR();
      rec.lang = 'ja-JP';
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (ev) => {
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          if (ev.results[i].isFinal) {
            let text = ev.results[i][0].transcript.trim();
            if (!text) continue;
            if (target.tagName === 'TEXTAREA' && target.id === 'bodyInput' && !/[。！？!?]$/.test(text)) text += '。';
            insertAt(target, text);
          }
        }
      };
      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') onError && onError('マイクが許可されていません');
        else if (ev.error !== 'no-speech' && ev.error !== 'aborted') onError && onError('音声入力でエラーが起きました（' + ev.error + '）');
      };
      rec.onend = () => { btn.classList.remove('listening'); if (active && active.rec === rec) active = null; };
      try {
        rec.start();
        active = { rec, btn };
        btn.classList.add('listening');
        target.focus();
      } catch (e) { onError && onError('音声入力を始められませんでした'); }
    });
  }

  // ---- 書き出しの型 ----
  const TEMPLATES = [
    { name: '3行日記', text: '今日あったこと：\nよかったこと：\n明日やりたいこと：' },
    { name: 'よかったこと3つ', text: '今日よかったこと\n1. \n2. \n3. ' },
    { name: '1日のながれ', text: '朝：\n昼：\n夜：' },
    { name: 'ありがとう日記', text: 'ありがとうと思ったこと：\nだれに：\nどうしてうれしかった：' },
    { name: 'もやもや整理', text: 'もやもやしたこと：\nそのとき思ったこと：\n次はどうしたい：' },
    { name: '今日の学び', text: '今日知ったこと・できるようになったこと：\nもっと知りたいこと：' },
  ];

  function insertTemplate(t, tpl) {
    const v = t.value.replace(/\s+$/, '');
    t.value = v ? v + '\n\n' + tpl.text : tpl.text;
    // 最初の「：」のうしろにカーソルを置く
    const base = v ? v.length + 2 : 0;
    const i = t.value.indexOf('：', base);
    const pos = i >= 0 ? i + 1 : t.value.length;
    t.focus();
    t.setSelectionRange(pos, pos);
    t.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function stamp(t) {
    const d = new Date();
    const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    const before = t.value.slice(0, t.selectionStart ?? t.value.length);
    const head = before && !before.endsWith('\n') ? '\n' : '';
    t.focus();
    insertAt(t, head + '【' + hm + '】');
  }

  // ---- 天気（Open-Meteo。位置はおおまかに丸めて送る）----
  const WEATHER = [
    [[0], '快晴'], [[1, 2], '晴れ'], [[3], 'くもり'], [[45, 48], '霧'],
    [[51, 53, 55, 56, 57], '霧雨'], [[61, 63, 65, 66, 67], '雨'], [[71, 73, 75, 77], '雪'],
    [[80, 81, 82], 'にわか雨'], [[85, 86], 'にわか雪'], [[95, 96, 99], '雷雨'],
  ];
  function weatherLabel(w) {
    if (!w) return '';
    const hit = WEATHER.find(([codes]) => codes.includes(w.code));
    return (hit ? hit[1] : '') + (typeof w.temp === 'number' ? ' ' + Math.round(w.temp) + '℃' : '');
  }

  function fetchWeather() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) { reject(new Error('位置情報が使えません')); return; }
      navigator.geolocation.getCurrentPosition(async (pos) => {
        try {
          const lat = pos.coords.latitude.toFixed(1), lon = pos.coords.longitude.toFixed(1);
          const res = await fetch('https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&current=temperature_2m,weather_code&timezone=auto');
          if (!res.ok) throw new Error('天気を取得できませんでした');
          const j = await res.json();
          resolve({ code: j.current.weather_code, temp: j.current.temperature_2m });
        } catch (e) { reject(e); }
      }, () => reject(new Error('位置情報が許可されていません')), { enableHighAccuracy: false, maximumAge: 3600000, timeout: 10000 });
    });
  }

  window.Tools = { attachVoice, voiceSupported: !!SR, TEMPLATES, insertTemplate, stamp, weatherLabel, fetchWeather };
})();
