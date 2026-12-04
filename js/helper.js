// 「書くことに迷ったら」：質問に答えてもらい、書くことの案と下書きを作る
// Gemini キーがあれば Gemini で自然な文に、なければ端末の中だけで組み立てる
(function () {
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  // 質問の流れ（mood は 1:つらい〜5:とても良い）
  const STEPS = [
    {
      key: 'event',
      q: (m) => pick(['今日はどんな一日だった？ なにをしたか、ひとつだけでいいよ。', '今日いちばん覚えていることは？', '今日はなにしてた？ ざっくりで大丈夫。']),
      hints: ['学校・仕事に行った', '家でゆっくりした', '出かけた', '人と会った', 'ゲームした'],
      more: 'どこで？ だれと？ もう少しだけ教えて。',
    },
    {
      key: 'good',
      q: (m) => m && m <= 2
        ? pick(['しんどい日でも、ほんの少しほっとした瞬間はあった？', '小さくていいよ。今日「まあ悪くなかった」ことは？'])
        : pick(['今日よかったこと・うれしかったことは？ 小さなことでも。', '今日ちょっとうれしかったことは？']),
      hints: ['おいしいものを食べた', '天気がよかった', 'ほめられた', 'ちゃんと休めた', '笑った'],
      more: 'どうしてうれしかったんだろう？',
    },
    {
      key: 'feel',
      q: () => pick(['そのとき、どんな気持ちだった？', '今日をひとことで言うと、どんな気分？']),
      hints: ['楽しかった', 'ほっとした', 'つかれた', 'もやもや', 'わくわく'],
      more: 'そう感じたきっかけは何だった？',
    },
    {
      key: 'hard',
      q: () => pick(['ちょっと大変だったこと、もやっとしたことはある？ なければとばしてね。', '今日、うまくいかなかったことはある？（なければとばしてOK）']),
      hints: ['とくになし', '眠かった', '時間が足りなかった', '人間関係'],
      more: '次はどうしたい？',
      skipWords: ['とくになし', 'なし', 'ない', '特になし'],
    },
    {
      key: 'tomorrow',
      q: () => pick(['明日やりたいこと、楽しみなことは？', '明日の自分にひとこと言うなら？']),
      hints: ['早く寝る', 'がんばる', 'ゆっくりする', '〇〇に行く'],
    },
  ];

  const NEG = /(つかれ|疲|しんど|つら|辛|いや|嫌|怒|悲|かなし|眠|ねむ|だる|もやもや|最悪|落ち込)/;
  const POS = /(楽し|たのし|うれし|嬉|よかった|良かった|おいし|美味|最高|わくわく|笑|ほっと|すき|好き)/;

  function react(text, step) {
    if (NEG.test(text)) return pick(['それはおつかれさま。', 'うん、そういう日もあるよね。', '大変だったね。']);
    if (POS.test(text)) return pick(['いいね、それは書いておきたいね。', 'いいなあ。', 'すてき。']);
    return pick(['なるほど。', 'うんうん。', 'そっか。', 'ありがとう。']);
  }

  // ---- 端末内で下書きを組み立てる ----
  const END = /[。！？!?…♪wｗ笑）)」]$/;
  function sentence(s) {
    s = s.trim().replace(/\s+/g, ' ');
    if (!s) return '';
    return END.test(s) ? s : s + '。';
  }
  function short(s, n = 18) { s = s.trim().replace(/[。\s]+$/, ''); return s.length > n ? s.slice(0, n) + '…' : s; }

  function composeLocal(ans, mood) {
    const paras = [];
    const a = (k) => (ans[k] || '').trim();
    const d = (k) => (ans[k + '_more'] || '').trim();
    if (a('event')) {
      let t = a('event');
      if (!/^(今日|きょう|今朝|朝)/.test(t)) t = '今日は' + t;
      paras.push(sentence(t) + (d('event') ? sentence(d('event')) : ''));
    }
    if (a('good')) {
      paras.push((a('event') ? 'いいこともあった。' : '') + sentence(a('good')) + (d('good') ? sentence(d('good')) : ''));
    }
    if (a('feel')) {
      // 気持ちは前の段落につなげる（ひとことだけの段落にしない）
      const f = sentence(a('feel')) + (d('feel') ? sentence(d('feel')) : '');
      if (paras.length) paras[paras.length - 1] += f; else paras.push(f);
    }
    if (a('hard')) {
      paras.push('ちょっと大変だったこともある。' + sentence(a('hard')) + (d('hard') ? sentence(d('hard')) : ''));
    }
    if (a('tomorrow')) {
      let t = a('tomorrow');
      if (!/^(明日|あした)/.test(t)) t = '明日は' + t;
      paras.push(sentence(t));
    }
    const ideas = [];
    if (a('event')) ideas.push('「' + short(a('event')) + '」を、だれと・どこで・なにをしたか順番に書く');
    if (a('good')) ideas.push('「' + short(a('good')) + '」がうれしかった理由をひとことそえる');
    if (a('feel')) ideas.push('「' + short(a('feel')) + '」と感じたきっかけを書く');
    if (a('hard')) ideas.push('「' + short(a('hard')) + '」のこと、次はどうしたいか');
    if (a('tomorrow')) ideas.push('「' + short(a('tomorrow')) + '」への楽しみや心配');
    if (!ideas.length) {
      ideas.push('今日食べたものと、その味', '今日見た景色や空の色', '今日だれかと話したこと', '今の気分を天気にたとえると');
    }
    return { draft: paras.join('\n'), ideas: ideas.slice(0, 4) };
  }

  // ---- Gemini ----
  function gemini() {
    const key = (Settings.get('geminiKey') || '').trim();
    if (!key) return null;
    return { key, model: (Settings.get('geminiModel') || window.HIYORI_CONFIG.geminiModel).trim() };
  }

  async function callGemini(prompt, json) {
    const g = gemini();
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(g.model) + ':generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': g.key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: Object.assign({ temperature: 0.8 }, json ? { responseMimeType: 'application/json' } : {}),
      }),
    });
    if (!res.ok) throw new Error('Gemini に接続できませんでした (' + res.status + ')');
    const j = await res.json();
    const text = (((j.candidates || [])[0] || {}).content || {}).parts?.map((p) => p.text || '').join('') || '';
    if (!text) throw new Error('Gemini から返事がありませんでした');
    return text;
  }

  function memo(ans, ctx) {
    const label = { event: '今日あったこと', good: 'よかったこと', feel: '気持ち', hard: '大変だったこと', tomorrow: '明日のこと' };
    const lines = [];
    for (const s of STEPS) {
      if (ans[s.key]) lines.push('- ' + label[s.key] + ': ' + ans[s.key] + (ans[s.key + '_more'] ? '（' + ans[s.key + '_more'] + '）' : ''));
    }
    (ans.extra || []).forEach((x) => lines.push('- ' + x.q + ': ' + x.a));
    const moodText = ['', 'つらい', 'いまいち', 'ふつう', '良い', 'とても良い'][ctx.mood || 0];
    return (moodText ? '今日の気分: ' + moodText + '\n' : '') + lines.join('\n') +
      (ctx.body.trim() ? '\n\nすでに書いてある本文:\n' + ctx.body.trim().slice(0, 1500) : '');
  }

  async function composeGemini(ans, ctx) {
    const prompt =
      'あなたは日記を書くのを手伝う人です。以下はユーザーが質問に答えたメモです。\n' +
      'ユーザー本人が書いたような、自然な日記の下書きを書いてください。\n' +
      '条件: 一人称の常体（〜だった、〜した）。メモの言葉づかいや雰囲気を生かす。メモにない出来事・人・感情を作らない。' +
      '大げさにしない。絵文字なし。150〜350字。段落は2〜4つで改行で区切る。' +
      (ctx.body.trim() ? 'すでに書いてある本文の続きとして自然につながるようにし、本文の内容はくり返さない。' : '') + '\n' +
      'さらに、この日記をもっとふくらませるための「書くことの案」を3つ、それぞれ25字以内で。\n' +
      'JSON で返す: {"draft": string, "ideas": string[]}\n\n' + memo(ans, ctx);
    const text = await callGemini(prompt, true);
    const j = JSON.parse(text.replace(/^```json|```$/g, '').trim());
    return { draft: String(j.draft || '').trim(), ideas: (j.ideas || []).map(String).slice(0, 4) };
  }

  async function nextQuestionGemini(ans, ctx) {
    const prompt =
      '以下は日記を書くために答えてもらったメモです。日記をもっと深めるために、まだ聞いていない具体的な質問をひとつだけ、' +
      'やさしい話し言葉で35字以内で作ってください。質問文だけを返してください。\n\n' + memo(ans, ctx);
    return (await callGemini(prompt, false)).trim().split('\n')[0].replace(/^["「]|["」]$/g, '');
  }

  const EXTRA_Q = [
    '今日食べたものでいちばんおいしかったのは？',
    '今日だれかと話した？ どんな話をした？',
    '今日見た景色で覚えているものは？',
    '今日の自分をほめるとしたら、どこ？',
    '最近ハマっていることは？',
    '今日聞いた音楽や見た動画は？',
  ];

  // ---- 画面 ----
  const $ = (id) => document.getElementById(id);
  let state = null;

  function addMsg(text, who, cls) {
    const el = document.createElement('div');
    el.className = 'msg ' + who + (cls ? ' ' + cls : '');
    el.textContent = text;
    $('chatLog').appendChild(el);
    $('chatLog').scrollTop = $('chatLog').scrollHeight;
    return el;
  }

  function setHints(list) {
    const box = $('chatHints');
    box.innerHTML = '';
    (list || []).forEach((h) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.textContent = h;
      b.onclick = () => {
        const inp = $('chatInput');
        inp.value = inp.value ? inp.value + '、' + h : h;
        inp.focus();
        autoGrow(inp);
      };
      box.appendChild(b);
    });
  }

  function autoGrow(t) { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 200) + 'px'; }

  function ask() {
    const step = STEPS[state.i];
    if (!step) { finish(); return; }
    if (state.pendingMore) {
      addMsg(step.more, 'bot');
      setHints([]);
    } else {
      addMsg(step.q(state.ctx.mood), 'bot');
      setHints(step.hints);
    }
    $('chatInput').value = '';
    autoGrow($('chatInput'));
    if (!matchMedia('(pointer: coarse)').matches) $('chatInput').focus();
  }

  function answer(text) {
    const step = STEPS[state.i];
    text = text.trim();
    if (state.mode === 'extra') {
      if (text) { addMsg(text, 'me'); state.ans.extra.push({ q: state.extraQ, a: text }); }
      else addMsg('とばす', 'me', 'skip');
      finish();
      return;
    }
    if (!text || (step.skipWords && step.skipWords.includes(text))) {
      addMsg(text || 'とばす', 'me', 'skip');
      state.pendingMore = false;
      state.i++;
      ask();
      return;
    }
    addMsg(text, 'me');
    if (state.pendingMore) {
      state.ans[step.key + '_more'] = text;
      state.pendingMore = false;
      state.i++;
    } else {
      state.ans[step.key] = text;
      // 答えが短いときだけ、もう少しだけ聞く
      if (step.more && text.length <= 6 && !state.askedMore[step.key]) {
        state.askedMore[step.key] = true;
        state.pendingMore = true;
      } else {
        state.i++;
      }
    }
    const typing = addMsg(react(text, step), 'bot');
    typing.classList.add('typing');
    setTimeout(() => { typing.classList.remove('typing'); ask(); }, 350);
  }

  async function finish() {
    $('chatForm').hidden = true;
    setHints([]);
    const g = gemini();
    const wait = addMsg(g ? '下書きを考えているよ…' : 'まとめるね。', 'bot', 'typing');
    let result;
    try {
      result = g ? await composeGemini(state.ans, state.ctx) : composeLocal(state.ans, state.ctx.mood);
    } catch (e) {
      result = composeLocal(state.ans, state.ctx.mood);
      result.note = e.message + '。かんたんな下書きにしたよ。';
    }
    wait.remove();
    showResult(result);
  }

  function showResult(r) {
    const box = $('chatResult');
    box.hidden = false;
    box.innerHTML = '';
    const h1 = document.createElement('h3'); h1.textContent = 'こんなことを書いてみよう';
    const ul = document.createElement('ul');
    r.ideas.forEach((t) => { const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); });
    box.append(h1, ul);
    if (r.note) { const p = document.createElement('p'); p.className = 'muted small'; p.textContent = r.note; box.append(p); }
    const h2 = document.createElement('h3'); h2.textContent = '下書き（なおしてから入れられます）';
    const ta = document.createElement('textarea');
    ta.className = 'draft';
    ta.value = r.draft || '';
    ta.placeholder = '答えがなかったので、上の案を見ながら書いてみてね。';
    box.append(h2, ta);
    const row = document.createElement('div'); row.className = 'btn-row';
    const hasBody = !!state.ctx.body.trim();
    const ins = btn(hasBody ? '本文の最後に足す' : '本文に入れる', 'primary', () => {
      state.ctx.onInsert(ta.value, hasBody ? 'append' : 'replace');
      close();
    });
    const more = btn('もっと聞いて', '', moreQuestion);
    const again = btn('はじめから', '', () => start(state.ctx));
    row.append(ins, more, again);
    box.append(row);
    box.scrollIntoView({ block: 'nearest' });
  }

  async function moreQuestion() {
    $('chatResult').hidden = true;
    let q;
    if (gemini()) {
      const wait = addMsg('…', 'bot', 'typing');
      try { q = await nextQuestionGemini(state.ans, state.ctx); } catch (e) { q = null; }
      wait.remove();
    }
    if (!q) {
      const left = EXTRA_Q.filter((x) => !state.usedExtra.includes(x));
      q = pick(left.length ? left : EXTRA_Q);
    }
    state.usedExtra.push(q);
    state.mode = 'extra';
    state.extraQ = q;
    addMsg(q, 'bot');
    $('chatForm').hidden = false;
    $('chatInput').value = '';
    $('chatInput').focus();
  }

  function btn(label, cls, fn) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn small ' + cls; b.textContent = label; b.onclick = fn;
    return b;
  }

  function start(ctx) {
    state = { ctx, i: 0, ans: { extra: [] }, askedMore: {}, pendingMore: false, mode: 'steps', usedExtra: [] };
    $('chatLog').innerHTML = '';
    $('chatResult').hidden = true;
    $('chatForm').hidden = false;
    addMsg(ctx.body.trim()
      ? '途中まで書いてあるね。続きを考えよう。答えたくない質問は「とばす」で大丈夫。'
      : 'いくつか質問するね。思いついたことをひとことで答えてくれたら、日記の形にするよ。', 'bot');
    ask();
  }

  function open(ctx) {
    $('helper').hidden = false;
    document.body.style.overflow = 'hidden';
    start(ctx);
  }
  function close() {
    $('helper').hidden = true;
    document.body.style.overflow = '';
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('helper').addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
    $('chatForm').addEventListener('submit', (e) => { e.preventDefault(); answer($('chatInput').value); });
    $('chatSkip').onclick = () => answer('');
    $('chatInput').addEventListener('input', (e) => autoGrow(e.target));
    $('chatInput').addEventListener('keydown', (e) => {
      // PC では Enter で送信、Shift+Enter で改行
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !matchMedia('(pointer: coarse)').matches) {
        e.preventDefault(); answer($('chatInput').value);
      }
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('helper').hidden) close(); });
  });

  window.Helper = { open, close, composeLocal };
})();
