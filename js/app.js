// ひより日記：画面まわり
(function () {
  const $ = (id) => document.getElementById(id);
  const CFG = window.HIYORI_CONFIG;
  // 気分の顔（目と口の形を気分ごとに変える）
  const EYE_DOT = '<ellipse cx="14" cy="18" rx="2.1" ry="2.6" fill="#5a4a4f"/><ellipse cx="26" cy="18" rx="2.1" ry="2.6" fill="#5a4a4f"/><circle cx="14.8" cy="17" r=".8" fill="#fff"/><circle cx="26.8" cy="17" r=".8" fill="#fff"/>';
  const MOODS = [
    { v: 1, label: 'つらい', color: 'var(--m1)',
      eyes: '<path d="M11 15.5l5 2M29 15.5l-5 2" stroke="#5a4a4f" stroke-width="1.8" stroke-linecap="round"/>' + EYE_DOT.replace(/cy="18"/g, 'cy="20"').replace(/cy="17"/g, 'cy="19"'),
      mouth: '<path d="M15 29 Q20 24.5 25 29" stroke="#5a4a4f" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M28.5 22.5q1.6 2.6 0 3.6q-1.6-1 0-3.6z" fill="#7fb2ee"/>', blush: false },
    { v: 2, label: 'いまいち', color: 'var(--m2)', eyes: EYE_DOT,
      mouth: '<path d="M14.5 27.5 q2.75-2 5.5 0 t5.5 0" stroke="#5a4a4f" stroke-width="2" fill="none" stroke-linecap="round"/>', blush: false },
    { v: 3, label: 'ふつう', color: 'var(--m3)', eyes: EYE_DOT,
      mouth: '<path d="M16 27 L24 27" stroke="#5a4a4f" stroke-width="2" stroke-linecap="round"/>', blush: true },
    { v: 4, label: '良い', color: 'var(--m4)', eyes: EYE_DOT,
      mouth: '<path d="M15 25.5 Q20 30.5 25 25.5" stroke="#5a4a4f" stroke-width="2" fill="none" stroke-linecap="round"/>', blush: true },
    { v: 5, label: '最高', color: 'var(--m5)',
      eyes: '<path d="M11.5 19 Q14 15.5 16.5 19M23.5 19 Q26 15.5 28.5 19" stroke="#5a4a4f" stroke-width="2" fill="none" stroke-linecap="round"/>',
      mouth: '<path d="M14.5 24.5 Q20 24.5 25.5 24.5 Q25 31 20 31 Q15 31 14.5 24.5z" fill="#5a4a4f"/><path d="M17 29 Q20 27 23 29 Q21.5 31 20 31 Q18.5 31 17 29z" fill="#ff8fa8"/>', blush: true },
  ];
  const WD = ['日', '月', '火', '水', '木', '金', '土'];

  const today = () => Store.fmt(new Date());
  const parse = (s) => new Date(s + 'T00:00:00');
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return Store.fmt(d); };

  let cur = today();        // 書いている日
  let mood = null;
  let dirty = false;
  let saveTimer = null;
  let syncTimer = null;
  let calMonth = cur.slice(0, 7);
  let photos = [];          // この日の写真 id
  let weather = null;       // この日の天気
  let weatherTried = '';    // 天気を取りにいった日（1日1回まで）
  const MAX_PHOTOS = 6;

  function face(m) {
    return '<svg class="face" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="' + m.color + '"/>' +
      '<ellipse cx="13" cy="10.5" rx="5" ry="3" fill="#fff" opacity=".45" transform="rotate(-25 13 10.5)"/>' +
      m.eyes + m.mouth +
      (m.blush ? '<ellipse cx="9.5" cy="24" rx="3.2" ry="2" fill="#ff8fab" opacity=".55"/><ellipse cx="30.5" cy="24" rx="3.2" ry="2" fill="#ff8fab" opacity=".55"/>' : '') +
      '</svg>';
  }

  // お祝いの紙ふぶき（ハート・星・まる）
  function confetti(n = 36) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = document.createElement('div');
    box.className = 'confetti';
    const colors = ['#ff7fa3', '#ffb36b', '#ffd96e', '#8fd8bc', '#a9c7ef', '#c9a8f5'];
    const shapes = ['♥', '★', '●', '✿'];
    for (let i = 0; i < n; i++) {
      const el = document.createElement('i');
      el.textContent = shapes[i % shapes.length];
      el.style.left = Math.random() * 100 + 'vw';
      el.style.color = colors[i % colors.length];
      el.style.fontSize = 10 + Math.random() * 12 + 'px';
      el.style.setProperty('--dx', (Math.random() - .5) * 120 + 'px');
      el.style.setProperty('--r', (Math.random() - .5) * 720 + 'deg');
      el.style.animationDuration = 1.8 + Math.random() * 1.6 + 's';
      el.style.animationDelay = Math.random() * .5 + 's';
      box.appendChild(el);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 4200);
  }

  function toast(msg, ms = 2200, actionLabel, action) {
    const t = $('toast');
    t.textContent = msg;
    if (actionLabel) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'toast-btn'; b.textContent = actionLabel;
      b.onclick = () => { t.classList.remove('show'); action(); };
      t.append(b);
    }
    t.classList.toggle('has-action', !!actionLabel);
    t.classList.add('show');
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove('show'), ms);
  }

  // ---------- 書く ----------
  function renderMoods() {
    $('moodRow').innerHTML = '';
    MOODS.forEach((m) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mood-btn' + (mood === m.v ? ' on' : '');
      b.innerHTML = face(m) + '<span>' + m.label + '</span>';
      b.setAttribute('aria-pressed', mood === m.v);
      b.onclick = () => { mood = mood === m.v ? null : m.v; renderMoods(); markDirty(); };
      $('moodRow').appendChild(b);
    });
  }

  function dateLabel(s) {
    const d = parse(s);
    const t = today();
    const rel = s === t ? '今日' : s === addDays(t, -1) ? 'きのう' : s === addDays(t, 1) ? 'あした' : '';
    return (d.getMonth() + 1) + '月' + d.getDate() + '日（' + WD[d.getDay()] + '）' +
      '<small>' + d.getFullYear() + '年' + (rel ? '・' + rel : '') + '</small>';
  }

  function loadDay(s) {
    flushSave();
    cur = s;
    const e = Store.get(s) || {};
    mood = e.mood || null;
    $('dateText').innerHTML = dateLabel(s);
    $('dateInput').value = s;
    $('titleInput').value = e.title || '';
    $('bodyInput').value = e.body || '';
    $('tagsInput').value = (e.tags || []).map((t) => '#' + t).join(' ');
    photos = (e.photos || []).slice();
    weather = e.weather || null;
    $('deleteBtn').hidden = !Store.get(s);
    $('saveState').textContent = e.updatedAt ? '保存ずみ' : '';
    dirty = false;
    $('todayBtn').hidden = s === today();
    renderMoods();
    updateCount();
    growBody();
    renderMemory();
    renderTagSuggest();
    renderPhotos();
    renderWeather();
    renderWeek();
    $('tplMenu').hidden = true;
  }

  // ---------- 写真 ----------
  async function renderPhotos() {
    const box = $('photoGrid');
    const day = cur;
    box.innerHTML = '';
    for (const id of photos) {
      const u = await Photos.url(id);
      if (day !== cur) return;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'photo';
      if (u) { const img = document.createElement('img'); img.src = u; img.alt = ''; img.loading = 'lazy'; b.appendChild(img); }
      else { b.classList.add('missing'); b.textContent = Drive.isLinked() ? '同期すると表示' : '写真がありません'; }
      b.onclick = () => u && openViewer(id, u);
      box.appendChild(b);
    }
    $('photoBtn').disabled = photos.length >= MAX_PHOTOS;
  }

  function openViewer(id, u) {
    $('viewerImg').src = u;
    $('viewer').hidden = false;
    $('viewerDel').onclick = () => {
      photos = photos.filter((x) => x !== id);
      $('viewer').hidden = true;
      markDirty();
      renderPhotos();
      toast('写真を外しました');
    };
  }

  async function addPhotos(files) {
    const room = MAX_PHOTOS - photos.length;
    const list = [...files].filter((f) => /^image\//.test(f.type)).slice(0, room);
    if ([...files].length > room) toast('写真は1日 ' + MAX_PHOTOS + ' 枚までです');
    const day = cur;
    for (const f of list) {
      try {
        const id = await Photos.add(f, day);
        if (day !== cur) return;
        photos.push(id);
      } catch (e) { toast('この写真は読み込めませんでした'); }
    }
    markDirty();
    renderPhotos();
  }

  // ---------- 天気・今週 ----------
  function renderWeather() {
    $('weatherText').textContent = Tools.weatherLabel(weather);
  }

  async function maybeWeather() {
    if (!Settings.get('weatherOn') || cur !== today() || weather || weatherTried === cur) return;
    weatherTried = cur;
    const day = cur;
    try {
      const w = await Tools.fetchWeather();
      if (day !== cur) return;
      weather = w;
      renderWeather();
      markDirty();
    } catch (e) { /* 天気は取れなくても困らないので黙っておく */ }
  }

  function renderWeek() {
    const w = Motivate.week();
    const box = $('weekRow');
    box.innerHTML = '';
    const dots = document.createElement('span'); dots.className = 'week-dots';
    w.days.forEach((d, i) => {
      const el = document.createElement('i');
      el.className = (d.done ? 'done' : '') + (d.today ? ' today' : '') + (d.future ? ' future' : '');
      el.title = WD[i];
      el.textContent = WD[i];
      dots.appendChild(el);
    });
    const text = document.createElement('span'); text.className = 'week-text';
    const left = Math.max(0, w.goal - w.count);
    text.textContent = left ? w.count + '/' + w.goal + '日' : '達成！';
    text.title = '今週の目標 ' + w.goal + '日';
    const streak = Store.streak(today());
    const st = document.createElement('span'); st.className = 'week-streak';
    st.textContent = streak ? '連続 ' + streak + '日' : '';
    box.append(dots, text, st);
    box.classList.toggle('achieved', !left);
  }

  // 書いたあとのひとこと・新しい実績
  function celebrate() {
    const t = today();
    let delay = 0;
    const e = Store.get(t);
    if (cur === t && Settings.get('cheered') !== t && Settings.get('cheerOn') !== false &&
        e && ((e.body || '').replace(/\s/g, '').length >= 10 || e.mood || (e.photos || []).length)) {
      Settings.set('cheered', t);
      toast(Motivate.cheer(Store.streak(t)), 3200);
      confetti(Motivate.GOALS.includes(Store.streak(t)) ? 70 : 36);
      delay = 3400;
      $('weekRow').classList.add('pop');
      setTimeout(() => $('weekRow').classList.remove('pop'), 900);
    }
    // 新しく取れた実績は、書いた日がいつでも知らせる
    Motivate.newBadges().forEach((b, i) => setTimeout(() => { toast('実績「' + b.name + '」— ' + b.desc, 3200); confetti(24); }, delay + 3400 * i));
  }

  // よく使うタグを候補として出す（タップで追加）
  function renderTagSuggest() {
    const box = $('tagSuggest');
    const now = parseTags($('tagsInput').value);
    const count = {};
    Store.all().forEach((e) => (e.tags || []).forEach((t) => (count[t] = (count[t] || 0) + 1)));
    const list = Object.keys(count).filter((t) => !now.includes(t)).sort((a, b) => count[b] - count[a]).slice(0, 8);
    box.innerHTML = '';
    list.forEach((t) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.textContent = '#' + t;
      b.onclick = () => {
        const v = $('tagsInput').value.trim();
        $('tagsInput').value = (v ? v + ' ' : '') + '#' + t;
        markDirty();
        renderTagSuggest();
      };
      box.appendChild(b);
    });
  }

  function parseTags(v) {
    return [...new Set(v.split(/[\s,、　]+/).map((t) => t.replace(/^#/, '').trim()).filter(Boolean))].slice(0, 20);
  }

  function markDirty() {
    dirty = true;
    $('saveState').textContent = '書いています…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushSave, 700);
    updateCount();
  }

  function flushSave() {
    clearTimeout(saveTimer);
    if (!dirty) return;
    dirty = false;
    Store.put(cur, {
      mood,
      title: $('titleInput').value,
      body: $('bodyInput').value,
      tags: parseTags($('tagsInput').value),
      photos,
      weather,
    });
    $('saveState').textContent = Store.get(cur) ? 'この端末に保存しました' : '';
    $('deleteBtn').hidden = !Store.get(cur);
    if (Store.get(cur)) { Notify.written(cur); maybeWeather(); }
    renderTagSuggest();
    renderWeek();
    celebrate();
    if (!Store.get(cur) && !weather) renderWeather();
    scheduleSync();
  }

  function updateCount() {
    const n = $('bodyInput').value.replace(/\s/g, '').length;
    $('charCount').textContent = n ? n + '文字' : '';
  }

  function growBody() {
    const t = $('bodyInput');
    t.style.height = 'auto';
    t.style.height = Math.max(t.scrollHeight + 4, window.innerHeight * 0.42) + 'px';
  }

  // 1年前・1か月前の同じ日
  function renderMemory() {
    const card = $('memoryCard');
    const d = parse(cur);
    const cands = [];
    const y = new Date(d); y.setFullYear(y.getFullYear() - 1);
    cands.push(['1年前の今日', Store.fmt(y)]);
    const m = new Date(d); m.setMonth(m.getMonth() - 1);
    if (m.getDate() === d.getDate()) cands.push(['1か月前の今日', Store.fmt(m)]);
    const hit = cands.find(([, s]) => Store.get(s));
    if (!hit) { card.hidden = true; return; }
    const e = Store.get(hit[1]);
    card.hidden = false;
    card.innerHTML = '';
    const k = document.createElement('div'); k.className = 'k'; k.textContent = hit[0];
    const p = document.createElement('p'); p.textContent = (e.title ? e.title + '\n' : '') + (e.body || '');
    const b = document.createElement('button'); b.type = 'button'; b.className = 'link-btn'; b.textContent = '読む';
    b.onclick = () => loadDay(hit[1]);
    card.append(k, p, b);
  }

  // ---------- ふりかえり ----------
  function moodColor(v) { const m = MOODS.find((x) => x.v === v); return m ? m.color : 'var(--ink-3)'; }

  function renderCalendar() {
    const [y, mo] = calMonth.split('-').map(Number);
    $('monthText').textContent = y + '年 ' + mo + '月';
    const first = new Date(y, mo - 1, 1);
    const days = new Date(y, mo, 0).getDate();
    const grid = $('calGrid');
    grid.innerHTML = '';
    for (let i = 0; i < first.getDay(); i++) {
      const s = document.createElement('span'); s.className = 'cal-day empty'; grid.appendChild(s);
    }
    let count = 0, chars = 0;
    const moods = {};
    for (let dd = 1; dd <= days; dd++) {
      const s = calMonth + '-' + String(dd).padStart(2, '0');
      const e = Store.get(s);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cal-day' + (e ? ' has' : '') + (s === today() ? ' today' : '') + (s === cur ? ' sel' : '');
      b.innerHTML = '<span>' + dd + '</span><i class="dot"' + (e && e.mood ? ' style="background:' + moodColor(e.mood) + '"' : '') + '></i>';
      b.onclick = () => { loadDay(s); show('write'); };
      grid.appendChild(b);
      if (e) { count++; chars += (e.body || '').replace(/\s/g, '').length; if (e.mood) moods[e.mood] = (moods[e.mood] || 0) + 1; }
    }
    const st = $('monthStats');
    st.textContent = count ? 'この月は ' + count + ' 日書きました・' + chars.toLocaleString() + '文字' : 'この月の日記はまだありません';
    const total = Object.values(moods).reduce((a, b) => a + b, 0);
    if (total) {
      const bar = document.createElement('div'); bar.className = 'mood-bar';
      const legend = document.createElement('div'); legend.className = 'mood-legend';
      MOODS.slice().reverse().forEach((m) => {
        if (!moods[m.v]) return;
        const seg = document.createElement('i');
        seg.style.flex = moods[m.v]; seg.style.background = m.color;
        bar.appendChild(seg);
        const lg = document.createElement('span');
        lg.innerHTML = '<i style="background:' + m.color + '"></i>' + m.label + ' ' + moods[m.v];
        legend.appendChild(lg);
      });
      st.append(bar, legend);
    }
  }

  // 記録カード：数字・この1年・実績・ランダム
  function renderRecord() {
    const s = Motivate.stats();
    const box = $('recordCard');
    box.innerHTML = '';
    if (!s.days) { box.hidden = true; return; }
    box.hidden = false;
    const tiles = document.createElement('div'); tiles.className = 'tiles';
    [['書いた日', s.days + '日'], ['いまの連続', s.current + '日'], ['最長の連続', s.longest + '日'], ['文字数', s.chars.toLocaleString()]].forEach(([k, v]) => {
      const t = document.createElement('div'); t.className = 'tile';
      t.innerHTML = '<b></b><small></small>';
      t.querySelector('b').textContent = v; t.querySelector('small').textContent = k;
      tiles.appendChild(t);
    });
    const goal = document.createElement('div'); goal.className = 'goal';
    const ng = Motivate.nextGoal(s.current);
    goal.innerHTML = '<span></span><div class="goal-bar"><i></i></div>';
    goal.querySelector('span').textContent = s.current ? '次の目標 ' + ng + '日連続まで、あと ' + (ng - s.current) + '日' : '今日書くと、連続記録がはじまります';
    goal.querySelector('i').style.width = Math.min(100, (s.current / ng) * 100) + '%';

    // この1年（53週）
    const heat = document.createElement('div'); heat.className = 'heat-wrap';
    const grid = document.createElement('div'); grid.className = 'heat';
    const end = new Date(); end.setHours(0, 0, 0, 0);
    const start = new Date(end); start.setDate(end.getDate() - end.getDay() - 52 * 7);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const ds = Store.fmt(d);
      const e = Store.get(ds);
      const c = document.createElement('i');
      if (e) {
        c.className = 'on';
        if (e.mood) c.style.background = moodColor(e.mood);
        c.title = ds;
        c.onclick = () => { loadDay(ds); show('write'); };
      }
      grid.appendChild(c);
    }
    heat.appendChild(grid);
    const heatTitle = document.createElement('h3'); heatTitle.textContent = 'この1年';

    // 実績
    const badges = document.createElement('div'); badges.className = 'badges';
    const list = Motivate.earned();
    list.forEach((b) => {
      const el = document.createElement('button');
      el.type = 'button'; el.className = 'badge' + (b.got ? ' got' : '');
      el.textContent = b.got ? b.name : '？';
      el.title = b.desc;
      el.onclick = () => toast((b.got ? '「' + b.name + '」' : 'まだの実績') + '：' + b.desc, 2600);
      badges.appendChild(el);
    });
    const bt = document.createElement('h3'); bt.textContent = '実績 ' + list.filter((b) => b.got).length + '/' + list.length;

    const rnd = document.createElement('button');
    rnd.type = 'button'; rnd.className = 'btn small'; rnd.textContent = 'ランダムに1日読む';
    rnd.onclick = () => {
      const all = Store.all().filter((e) => e.date !== cur);
      if (!all.length) { toast('まだほかの日記がありません'); return; }
      const e = all[Math.floor(Math.random() * all.length)];
      loadDay(e.date); show('write');
    };
    box.append(tiles, goal, heatTitle, heat, bt, badges, rnd);
    requestAnimationFrame(() => { heat.scrollLeft = heat.scrollWidth; });
  }

  function highlight(text, q) {
    const span = document.createElement('span');
    if (!q) { span.textContent = text; return span; }
    const i = text.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) { span.textContent = text; return span; }
    const start = Math.max(0, i - 20);
    span.append((start ? '…' : '') + text.slice(start, i));
    const mk = document.createElement('mark'); mk.textContent = text.slice(i, i + q.length);
    span.append(mk, text.slice(i + q.length));
    return span;
  }

  function renderList() {
    const q = $('searchInput').value.trim();
    let list;
    if (q) {
      const tag = q.startsWith('#') ? q.slice(1) : null;
      list = Store.all().filter((e) => tag
        ? (e.tags || []).some((t) => t.includes(tag))
        : (e.title + '\n' + e.body + '\n' + (e.tags || []).join(' ')).toLowerCase().includes(q.toLowerCase()));
    } else {
      list = Store.all().filter((e) => e.date.startsWith(calMonth));
    }
    const box = $('entryList');
    box.innerHTML = '';
    if (!list.length) {
      const p = document.createElement('p'); p.className = 'empty-note';
      p.textContent = q ? '見つかりませんでした' : (Store.all().length ? 'この月の日記はまだありません' : 'まだ日記がありません。「書く」から始めよう。');
      box.appendChild(p);
      return;
    }
    list.forEach((e) => {
      const d = parse(e.date);
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'entry';
      const dd = document.createElement('div'); dd.className = 'd';
      dd.innerHTML = '<b>' + d.getDate() + '</b><small>' + (q ? (d.getFullYear() % 100) + '/' + (d.getMonth() + 1) : WD[d.getDay()]) + '</small>';
      const t = document.createElement('div'); t.className = 't';
      const dot = document.createElement('i'); dot.className = 'dot'; dot.style.background = e.mood ? moodColor(e.mood) : 'transparent';
      const tt = document.createElement('span');
      tt.textContent = e.title || (e.body || '').split('\n')[0].slice(0, 30) || '（タイトルなし）';
      t.append(dot, tt);
      const s = document.createElement('div'); s.className = 's';
      const bodyText = (e.body || '').replace(/\n+/g, ' ') + ((e.tags || []).length ? '  ' + e.tags.map((x) => '#' + x).join(' ') : '');
      s.appendChild(highlight(bodyText, q && !q.startsWith('#') ? q : ''));
      b.append(dd, t, s);
      if ((e.photos || []).length) {
        b.classList.add('with-photo');
        const th = document.createElement('img'); th.className = 'thumb'; th.alt = '';
        Photos.url(e.photos[0]).then((u) => { if (u) th.src = u; else th.remove(); });
        b.appendChild(th);
      }
      b.onclick = () => { loadDay(e.date); show('write'); };
      box.appendChild(b);
    });
  }

  // ---------- 画面切り替え ----------
  function show(name) {
    if (name !== 'write') flushSave();
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + name));
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === name));
    if (name === 'list') { calMonth = cur.slice(0, 7); renderRecord(); renderCalendar(); renderList(); }
    if (name === 'settings') renderSettings();
    if (name === 'write') requestAnimationFrame(growBody);
    window.scrollTo(0, 0);
  }

  // ---------- 同期 ----------
  function setSync(state, label) {
    $('syncBtn').dataset.state = state;
    $('syncLabel').textContent = label;
  }
  function syncIdleLabel() {
    if (!Drive.isLinked()) return setSync('', 'ローカル');
    if (!Drive.ready()) return setSync('', 'ドライブ（タップでつなぐ）');
    const t = Settings.get('lastSync');
    setSync('ok', t ? '同期 ' + new Date(t).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }) : 'ドライブ');
  }

  let syncing = false;
  async function runSync(interactive) {
    if (syncing) return;
    flushSave();
    if (!Drive.clientId()) {
      if (interactive) { show('settings'); $('clientIdInput').closest('details').open = true; toast('先にクライアント ID を設定してください'); }
      return;
    }
    if (!navigator.onLine) { if (interactive) toast('オフラインです。つながったら同期します'); return; }
    syncing = true;
    setSync('busy', '同期中…');
    try {
      const r = await Drive.sync(interactive);
      if (r.skipped) { syncIdleLabel(); return; }
      if (r.pulled) { loadDay(cur); toast('ドライブから ' + r.pulled + ' 件取り込みました'); }
      else if (interactive) toast('同期しました');
      syncIdleLabel();
    } catch (e) {
      if (e.auth) syncIdleLabel(); else setSync('err', '同期できません');
      if (interactive || e.auth) toast(e.message, 3500);
    } finally {
      syncing = false;
      if ($('view-settings').classList.contains('active')) renderSettings();
      updateStreak();
    }
  }

  function scheduleSync() {
    updateStreak();
    if (!Settings.get('autoSync') || !Drive.ready()) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => runSync(false), 4000);
  }

  function updateStreak() {
    const n = Store.streak(today());
    $('streak').hidden = n < 2;
    $('streak').textContent = n + '日つづけて書いています';
  }

  // ---------- 設定 ----------
  function renderSettings() {
    const linked = Drive.isLinked();
    const t = Settings.get('lastSync');
    $('driveState').textContent = !Drive.clientId()
      ? 'まだ設定されていません（下の「はじめての設定」から）'
      : linked
        ? (Drive.ready() ? 'つながっています' : 'つないだことがあります（もう一度押すと同期）') + (t ? '・最後の同期 ' + new Date(t).toLocaleString('ja-JP') : '')
        : 'つながっていません';
    $('driveConnect').textContent = linked ? '今すぐ同期' : 'つないで同期';
    $('driveDisconnect').hidden = !linked;
    $('autoSync').checked = !!Settings.get('autoSync');
    $('originText').textContent = location.origin;
    $('clientIdInput').value = Settings.get('clientId') || '';
    $('clientIdInput').placeholder = CFG.googleClientId ? '（このサイトで用意済み）' : 'xxxxxxxx.apps.googleusercontent.com';
    $('geminiKeyInput').value = Settings.get('geminiKey') || '';
    $('geminiModelInput').value = Settings.get('geminiModel') || '';
    $('geminiModelInput').placeholder = 'モデル名（空なら ' + CFG.geminiModel + '）';
    segOn('themeSeg', Settings.get('theme'));
    segOn('fontSeg', Settings.get('font'));
    segOn('sizeSeg', Settings.get('size') || 'm');
    renderNotify();
    $('weekGoal').value = String(Settings.get('weekGoal') || 5);
    $('cheerOn').checked = Settings.get('cheerOn') !== false;
    $('weatherOn').checked = !!Settings.get('weatherOn');
    const locked = Lock.enabled();
    $('lockSet').textContent = locked ? 'パスコードを変える' : 'パスコードを設定';
    $('lockOff').hidden = !locked;
    $('lockAfterRow').hidden = !locked;
    $('lockAfter').value = String(Settings.get('lockAfter') ?? 60);
    const all = Store.all();
    const chars = all.reduce((a, e) => a + (e.body || '').replace(/\s/g, '').length, 0);
    $('localStats').textContent = all.length ? all.length + '日分・' + chars.toLocaleString() + '文字（いちばん古い日 ' + all[all.length - 1].date + '）' : 'まだ日記はありません';
    $('versionText').textContent = 'v' + CFG.version;
  }

  function renderNotify() {
    const why = Notify.blocker();
    $('notifyOn').checked = !!Settings.get('notifyOn');
    $('notifyOn').disabled = !!why && !Settings.get('notifyOn');
    $('notifyTime').value = Settings.get('notifyTime') || '21:00';
    $('notifySkip').checked = Settings.get('notifySkip') !== false;
    $('notifyOpts').hidden = !Settings.get('notifyOn');
    $('notifyState').textContent = why;
  }

  function segOn(id, v) {
    document.querySelectorAll('#' + id + ' button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
  }

  function applyLook() {
    const th = Settings.get('theme');
    const dark = th === 'dark' || (th === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.font = Settings.get('font');
    document.documentElement.dataset.size = Settings.get('size') || 'm';
  }

  function download(name, text, mime) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function asText() {
    return Store.all().slice().reverse().map((e) => {
      const d = parse(e.date);
      const m = MOODS.find((x) => x.v === e.mood);
      return '■ ' + d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日（' + WD[d.getDay()] + '）' +
        (m ? '　気分：' + m.label : '') + '\n' + (e.title ? '【' + e.title + '】\n' : '') + (e.body || '') +
        ((e.tags || []).length ? '\n' + e.tags.map((t) => '#' + t).join(' ') : '') + '\n';
    }).join('\n');
  }

  // ---------- はじめる ----------
  function init() {
    if ((Settings.get('designV') || 0) < 4) { Settings.set('font', 'maru'); Settings.set('designV', 4); }
    Lock.init();
    applyLook();
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyLook);

    document.querySelectorAll('.tab').forEach((t) => (t.onclick = () => show(t.dataset.view)));
    $('prevDay').onclick = () => loadDay(addDays(cur, -1));
    $('nextDay').onclick = () => loadDay(addDays(cur, 1));
    $('dateInput').onchange = (e) => e.target.value && loadDay(e.target.value);
    $('titleInput').oninput = markDirty;
    $('bodyInput').oninput = () => { markDirty(); growBody(); };
    $('tagsInput').oninput = markDirty;
    $('deleteBtn').onclick = () => {
      const day = cur;
      const prev = Store.get(day);
      if (!prev) return;
      Store.remove(day);
      loadDay(day);
      scheduleSync();
      toast('この日の日記を消しました', 6000, '元に戻す', () => {
        Store.put(day, prev);
        if (cur === day) loadDay(day);
        scheduleSync();
      });
    };
    $('helpBtn').onclick = () => {
      flushSave();
      Settings.set('helperUses', (Settings.get('helperUses') || 0) + 1);
      Helper.open({
        mood,
        body: $('bodyInput').value,
        onInsert: (text, mode) => {
          if (!text.trim()) return;
          const b = $('bodyInput');
          b.value = mode === 'append' ? b.value.replace(/\s+$/, '') + '\n\n' + text.trim() : text.trim();
          markDirty();
          growBody();
          toast('本文に入れました。自由になおしてね');
        },
      });
    };

    $('todayBtn').onclick = () => loadDay(today());

    // 写真
    $('photoBtn').onclick = () => $('photoInput').click();
    $('photoInput').onchange = (e) => { addPhotos(e.target.files); e.target.value = ''; };
    $('viewerClose').onclick = () => { $('viewer').hidden = true; };
    $('viewer').onclick = (e) => { if (e.target.id === 'viewer') $('viewer').hidden = true; };
    // PC ではドラッグ＆ドロップでも追加できる
    $('view-write').addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
    $('view-write').addEventListener('drop', (e) => { if (e.dataTransfer.files.length) { e.preventDefault(); addPhotos(e.dataTransfer.files); } });

    // 書き出しの型・時刻・音声
    Tools.TEMPLATES.forEach((tpl) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.textContent = tpl.name;
      b.onclick = () => { $('tplMenu').hidden = true; $('tplBtn').setAttribute('aria-expanded', 'false'); Tools.insertTemplate($('bodyInput'), tpl); };
      $('tplMenu').appendChild(b);
    });
    $('tplBtn').onclick = () => {
      const open = $('tplMenu').hidden;
      $('tplMenu').hidden = !open;
      $('tplBtn').setAttribute('aria-expanded', String(open));
    };
    $('stampBtn').onclick = () => Tools.stamp($('bodyInput'));
    Tools.attachVoice($('micBtn'), $('bodyInput'), (m) => toast(m, 3000));
    Tools.attachVoice($('chatMic'), $('chatInput'), (m) => toast(m, 3000));
    $('weekRow').onclick = () => show('list');

    // 続けるため・ロック・天気の設定
    $('weekGoal').onchange = (e) => { Settings.set('weekGoal', +e.target.value); renderWeek(); };
    $('cheerOn').onchange = (e) => Settings.set('cheerOn', e.target.checked);
    $('weatherOn').onchange = (e) => {
      Settings.set('weatherOn', e.target.checked);
      if (e.target.checked) { weatherTried = ''; if (cur === today() && Store.get(cur)) maybeWeather(); }
    };
    $('lockSet').onclick = async () => {
      if (Lock.enabled() && !(await Lock.verify())) return;
      if (await Lock.setup()) toast('パスコードを設定しました');
      renderSettings();
    };
    $('lockOff').onclick = async () => {
      if (!(await Lock.verify())) return;
      Lock.disable(); toast('ロックをやめました'); renderSettings();
    };
    $('lockAfter').onchange = (e) => Settings.set('lockAfter', +e.target.value);

    // 書く画面を左右にスワイプで前後の日へ（入力欄の上では動かさない）
    let sx = 0, sy = 0, st = 0, swOk = false;
    $('view-write').addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      swOk = e.touches.length === 1 && !e.target.closest('input, textarea, button');
      sx = t.clientX; sy = t.clientY; st = Date.now();
    }, { passive: true });
    $('view-write').addEventListener('touchend', (e) => {
      if (!swOk) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) > 70 && Math.abs(dy) < 50 && Date.now() - st < 600) loadDay(addDays(cur, dx < 0 ? 1 : -1));
    }, { passive: true });

    // スマホで文字を打っている間は下のメニューを隠す（キーボードの上に出てこないように）
    document.addEventListener('focusin', (e) => { if (e.target.matches('.view input:not([type=checkbox]):not([type=time]), .view textarea')) document.body.classList.add('typing'); });
    document.addEventListener('focusout', () => document.body.classList.remove('typing'));

    // PC のショートカット：Alt+←/→ で前後の日、Ctrl+S で保存と同期
    document.addEventListener('keydown', (e) => {
      if (!$('helper').hidden) return;
      if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && $('view-write').classList.contains('active')) {
        e.preventDefault(); loadDay(addDays(cur, e.key === 'ArrowLeft' ? -1 : 1));
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault(); flushSave();
        if (Drive.ready()) runSync(true); else toast('保存しました');
      }
    });

    // 毎日の通知
    $('notifyOn').onchange = async (e) => {
      const on = e.target.checked;
      e.target.disabled = true;
      try {
        if (on) { await Notify.enable(); toast('毎日 ' + (Settings.get('notifyTime') || '21:00') + ' にお知らせします'); }
        else { await Notify.disable(); toast('通知をやめました'); }
      } catch (err) { toast(err.message, 4000); }
      e.target.disabled = false;
      renderNotify();
    };
    $('notifyTime').onchange = async (e) => {
      if (!e.target.value) return;
      Settings.set('notifyTime', e.target.value);
      try { await Notify.update(); toast('毎日 ' + e.target.value + ' にお知らせします'); } catch (err) { toast(err.message, 4000); }
    };
    $('notifySkip').onchange = async (e) => {
      Settings.set('notifySkip', e.target.checked);
      try { await Notify.update(); } catch (err) { toast(err.message, 4000); }
    };
    $('notifyTest').onclick = async () => {
      try { await Notify.test(); toast('テスト通知を送りました'); } catch (err) { toast(err.message, 4000); }
    };
    Notify.check();
    // 通知をタップして戻ってきたら今日を開く
    if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'open-today') { loadDay(today()); show('write'); }
    });

    $('sizeSeg').onclick = (e) => { const v = e.target.dataset.v; if (v) { Settings.set('size', v); applyLook(); segOn('sizeSeg', v); growBody(); } };

    $('prevMonth').onclick = () => { const d = parse(calMonth + '-01'); d.setMonth(d.getMonth() - 1); calMonth = Store.fmt(d).slice(0, 7); renderCalendar(); renderList(); };
    $('nextMonth').onclick = () => { const d = parse(calMonth + '-01'); d.setMonth(d.getMonth() + 1); calMonth = Store.fmt(d).slice(0, 7); renderCalendar(); renderList(); };
    $('searchInput').oninput = renderList;

    $('syncBtn').onclick = () => runSync(true);
    $('driveConnect').onclick = () => runSync(true);
    $('driveDisconnect').onclick = () => {
      if (!confirm('ドライブとつなぐのをやめますか？（ドライブの日記もこの端末の日記も消えません）')) return;
      Drive.signOut(); syncIdleLabel(); renderSettings(); toast('つなぐのをやめました');
    };
    $('autoSync').onchange = (e) => Settings.set('autoSync', e.target.checked);
    $('clientIdInput').onchange = (e) => { Settings.set('clientId', e.target.value.trim()); renderSettings(); };
    $('geminiKeyInput').onchange = (e) => { Settings.set('geminiKey', e.target.value.trim()); toast(e.target.value.trim() ? 'Gemini を使います' : 'Gemini を使いません'); };
    $('geminiModelInput').onchange = (e) => Settings.set('geminiModel', e.target.value.trim());
    $('themeSeg').onclick = (e) => { const v = e.target.dataset.v; if (v) { Settings.set('theme', v); applyLook(); segOn('themeSeg', v); } };
    $('fontSeg').onclick = (e) => { const v = e.target.dataset.v; if (v) { Settings.set('font', v); applyLook(); segOn('fontSeg', v); } };

    const stamp = () => Store.fmt(new Date());
    $('driveBackupJson').onclick = async () => {
      try { flushSave(); await Drive.saveVisible('ひより日記_バックアップ_' + stamp() + '.json', JSON.stringify(Store.exportData(), null, 1), 'application/json'); toast('マイドライブに保存しました'); }
      catch (e) { toast(e.message, 3500); }
    };
    $('driveBackupText').onclick = async () => {
      try { flushSave(); await Drive.saveVisible('ひより日記_' + stamp() + '.txt', asText(), 'text/plain'); toast('マイドライブに書き出しました'); }
      catch (e) { toast(e.message, 3500); }
    };
    $('exportBtn').onclick = () => { flushSave(); download('hiyori-diary_' + stamp() + '.json', JSON.stringify(Store.exportData(), null, 1), 'application/json'); };
    $('importInput').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const j = JSON.parse(await f.text());
        if (!j || !j.entries) throw new Error();
        const n = Store.merge(j.entries);
        loadDay(cur); renderSettings(); scheduleSync();
        toast(n + ' 件読み込みました');
      } catch (err) { toast('ひより日記のファイルではないようです'); }
      e.target.value = '';
    };

    // ホーム画面に追加
    let deferred = null;
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; $('installBtn').hidden = false; });
    $('installBtn').onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('installBtn').hidden = true; };
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if (!standalone && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
      $('installHint').textContent = 'iPhone では、Safari の共有ボタン →「ホーム画面に追加」でアプリのように使えます。';
    }

    // 閉じる・裏に回るときは必ず保存
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushSave();
      else {
        refreshToday();
        if (Drive.ready() && Date.now() - (Settings.get('lastSync') || 0) > 30000) runSync(false);
      }
    });
    window.addEventListener('pagehide', flushSave);
    window.addEventListener('online', () => Drive.ready() && runSync(false));
    window.addEventListener('resize', growBody);

    // ほかのタブで書いたら反映
    window.addEventListener('storage', (e) => { if (e.key === 'hiyori.v1.entries' && !dirty) location.reload(); });

    refreshToday();
    loadDay(cur);
    updateStreak();
    syncIdleLabel();
    if (Drive.ready()) runSync(false);
    else if (Drive.isLinked()) Drive.serverReady(); // タップでつなぎ直すときにすぐ画面を開けるよう先に確かめておく

    // 開き直したときにトークンの期限が切れていたら、最初のタップで自動でつなぎ直す
    // （ポップアップはタップの中でしか開けないため。前に許可していれば確認画面は出ない）
    const autoReconnect = (e) => {
      if (Drive.ready() || !Drive.isLinked()) return; // つながっている間は何もしない（あとで切れたときのために待つ）
      if (document.body.classList.contains('locked')) return;
      if (e.target.closest && e.target.closest('#syncBtn, #driveConnect')) return; // ボタン側で同期する
      document.removeEventListener('click', autoReconnect, true);
      const p = Drive.reconnect();
      if (p) p.then(() => runSync(false)).catch(() => syncIdleLabel());
    };
    document.addEventListener('click', autoReconnect, true);

    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  // 開きっぱなしで日付が変わったら、まだ何も書いていなければ新しい「今日」にする
  let openedDay = null;
  function refreshToday() {
    const t = today();
    if (openedDay && openedDay !== t && cur === openedDay && !Store.get(cur) && !dirty) loadDay(t);
    else if (openedDay && openedDay !== t) $('dateText').innerHTML = dateLabel(cur);
    openedDay = t;
  }

  document.addEventListener('DOMContentLoaded', init);
})();
