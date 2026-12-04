// 続けたくなる仕掛け：記録の数字・連続の目標・実績バッジ・書いたあとのひとこと
(function () {
  const GOALS = [3, 7, 14, 30, 50, 100, 200, 365, 500, 1000];

  const parse = (s) => new Date(s + 'T00:00:00');
  const chars = (e) => (e.body || '').replace(/\s/g, '').length;

  function stats() {
    const all = Store.all();
    const dates = all.map((e) => e.date).sort();
    let longest = 0, run = 0, prev = null;
    for (const d of dates) {
      run = prev && (parse(d) - parse(prev)) / 86400000 === 1 ? run + 1 : 1;
      if (run > longest) longest = run;
      prev = d;
    }
    const moods = new Set(all.map((e) => e.mood).filter(Boolean));
    const hours = all.map((e) => new Date(e.createdAt || 0).getHours());
    return {
      days: all.length,
      chars: all.reduce((a, e) => a + chars(e), 0),
      current: Store.streak(Store.fmt(new Date())),
      longest,
      photos: all.reduce((a, e) => a + (e.photos || []).length, 0),
      moods: moods.size,
      maxChars: all.reduce((a, e) => Math.max(a, chars(e)), 0),
      night: hours.some((h) => h >= 0 && h < 4),
      morning: hours.some((h) => h >= 5 && h < 9),
      helper: Settings.get('helperUses') || 0,
      first: dates[0] || null,
    };
  }

  const BADGES = [
    { id: 'first', name: 'はじめの一歩', desc: 'はじめて日記を書いた', ok: (s) => s.days >= 1 },
    { id: 's3', name: '三日坊主こえ', desc: '3日つづけて書いた', ok: (s) => s.longest >= 3 },
    { id: 's7', name: '1週間', desc: '7日つづけて書いた', ok: (s) => s.longest >= 7 },
    { id: 's14', name: '2週間', desc: '14日つづけて書いた', ok: (s) => s.longest >= 14 },
    { id: 's30', name: 'ひと月', desc: '30日つづけて書いた', ok: (s) => s.longest >= 30 },
    { id: 's100', name: '百日', desc: '100日つづけて書いた', ok: (s) => s.longest >= 100 },
    { id: 'd10', name: '10ページ', desc: '10日分書いた', ok: (s) => s.days >= 10 },
    { id: 'd50', name: '50ページ', desc: '50日分書いた', ok: (s) => s.days >= 50 },
    { id: 'd100', name: '100ページ', desc: '100日分書いた', ok: (s) => s.days >= 100 },
    { id: 'd365', name: '1年分', desc: '365日分書いた', ok: (s) => s.days >= 365 },
    { id: 'c10k', name: '1万文字', desc: 'あわせて1万文字書いた', ok: (s) => s.chars >= 10000 },
    { id: 'c100k', name: '10万文字', desc: 'あわせて10万文字書いた', ok: (s) => s.chars >= 100000 },
    { id: 'long', name: 'たっぷり', desc: '1日に1000文字書いた', ok: (s) => s.maxChars >= 1000 },
    { id: 'photo', name: '写真日記', desc: 'はじめて写真を残した', ok: (s) => s.photos >= 1 },
    { id: 'photo30', name: 'アルバム', desc: '写真を30枚残した', ok: (s) => s.photos >= 30 },
    { id: 'moods', name: 'いろんな日', desc: '5つの気分をぜんぶ記録した', ok: (s) => s.moods >= 5 },
    { id: 'helper', name: '相談上手', desc: '「書くことに迷ったら」を5回使った', ok: (s) => s.helper >= 5 },
    { id: 'morning', name: '朝の日記', desc: '朝（5〜9時）に書いた', ok: (s) => s.morning },
    { id: 'night', name: '夜ふかし', desc: '深夜（0〜4時）に書いた', ok: (s) => s.night },
  ];

  function nextGoal(n) { return GOALS.find((g) => g > n) || n + 100; }

  // 新しく取れた実績（取ったことを記録する）
  function newBadges() {
    const s = stats();
    const have = new Set(Settings.get('badges') || []);
    const got = BADGES.filter((b) => b.ok(s) && !have.has(b.id));
    if (got.length) Settings.set('badges', [...have, ...got.map((b) => b.id)]);
    return got;
  }
  function earned() {
    const s = stats();
    const have = new Set(Settings.get('badges') || []);
    return BADGES.map((b) => Object.assign({ got: have.has(b.id) || b.ok(s) }, b));
  }

  // 今週（日〜土）のどの日に書いたか
  function week() {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const start = new Date(t); start.setDate(t.getDate() - t.getDay());
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const s = Store.fmt(d);
      days.push({ date: s, done: !!Store.get(s), today: +d === +t, future: d > t });
    }
    return { days, count: days.filter((d) => d.done).length, goal: Settings.get('weekGoal') || 5 };
  }

  // 書いたあとのひとこと
  function cheer(streak) {
    const goalHit = GOALS.includes(streak);
    if (goalHit) return streak + '日連続、達成！ 次の目標は ' + nextGoal(streak) + '日';
    if (streak >= 2) {
      return [
        '今日も書けたね。連続 ' + streak + '日目',
        streak + '日目。いい調子！ あと ' + (nextGoal(streak) - streak) + '日で ' + nextGoal(streak) + '日連続',
        'おつかれさま。' + streak + '日つづいてるよ',
      ][Math.floor(Math.random() * 3)];
    }
    return ['今日のページができたね', '書けたね、おつかれさま', '今日の自分を残せました'][Math.floor(Math.random() * 3)];
  }

  window.Motivate = { stats, BADGES, earned, newBadges, nextGoal, week, cheer, GOALS };
})();
