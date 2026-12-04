// ひより日記：毎日の通知（Web Push）
// action: subscribe / unsubscribe / written / test はアプリから、cron は pg_cron から（合言葉つき）
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

const ALLOWED_ORIGINS = ['https://kaikomziu.github.io', 'http://localhost:8861'];
// 送り先として認めるプッシュサービス（ほかのアドレスに通信させないため）
const PUSH_HOSTS = [/\.googleapis\.com$/, /\.mozilla\.com$/, /\.notify\.windows\.com$/, /\.push\.apple\.com$/, /^web\.push\.apple\.com$/];

const MESSAGES = [
  '今日はどんな一日だった？ ひとことだけでも書いてみよう。',
  '今日よかったこと、ひとつ思い出してみよう。',
  '日記の時間です。迷ったら質問に答えるだけでOK。',
  'おつかれさま。今日のこと、少しだけ残しておこう。',
  '今日の気分は？ 顔をえらぶだけでも記録になるよ。',
];

let vapidReady: Promise<{ secret: string }> | null = null;
function setupVapid() {
  if (!vapidReady) {
    vapidReady = (async () => {
      const { data, error } = await db.from('hd_config').select('key,value');
      if (error) throw error;
      const c = Object.fromEntries((data || []).map((r) => [r.key, r.value]));
      webpush.setVapidDetails('https://kaikomziu.github.io/hiyori-diary/', c.vapid_public, c.vapid_private);
      return { secret: c.cron_secret };
    })();
  }
  return vapidReady;
}

function cors(req: Request) {
  const o = req.headers.get('origin') || '';
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(o) ? o : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Headers': 'content-type, x-cron-secret',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };
}

function validEndpoint(ep: unknown): ep is string {
  if (typeof ep !== 'string' || ep.length > 1000) return false;
  try {
    const u = new URL(ep);
    return u.protocol === 'https:' && PUSH_HOSTS.some((r) => r.test(u.hostname));
  } catch {
    return false;
  }
}

async function send(row: { endpoint: string; p256dh: string; auth: string }, body: string) {
  return webpush.sendNotification(
    { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
    JSON.stringify({ title: 'ひより日記', body, url: './' }),
    { TTL: 60 * 60 * 3, urgency: 'normal', topic: 'hiyori-daily' },
  );
}

Deno.serve(async (req) => {
  const headers = cors(req);
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  const json = (obj: unknown, status = 200) => new Response(JSON.stringify(obj), { status, headers });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  let b: Record<string, any>;
  try { b = await req.json(); } catch { return json({ error: 'bad json' }, 400); }

  try {
    const { secret } = await setupVapid();

    // 定期実行：いま送るべき人に送る
    if (b.action === 'cron') {
      if (req.headers.get('x-cron-secret') !== secret) return json({ error: 'forbidden' }, 403);
      const { data: due, error } = await db.rpc('hd_due_subs');
      if (error) throw error;
      let sent = 0, removed = 0;
      for (const row of due || []) {
        const today = new Date().toLocaleDateString('sv-SE', { timeZone: row.tz });
        try {
          await send(row, MESSAGES[Math.floor(Math.random() * MESSAGES.length)]);
          await db.from('hd_push_subs').update({ last_sent_date: today, fail_count: 0 }).eq('id', row.id);
          sent++;
        } catch (e: any) {
          if (e?.statusCode === 404 || e?.statusCode === 410) {
            await db.from('hd_push_subs').delete().eq('id', row.id);
            removed++;
          } else {
            await db.from('hd_push_subs').update({ last_sent_date: today, fail_count: (row.fail_count || 0) + 1 }).eq('id', row.id);
          }
        }
      }
      return json({ ok: true, sent, removed });
    }

    if (!validEndpoint(b.endpoint)) return json({ error: 'endpoint' }, 400);

    if (b.action === 'subscribe') {
      const time = typeof b.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(b.time) ? b.time : '21:00';
      let tz = typeof b.tz === 'string' ? b.tz : 'Asia/Tokyo';
      try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { tz = 'Asia/Tokyo'; }
      const keys = b.keys || {};
      if (typeof keys.p256dh !== 'string' || typeof keys.auth !== 'string' || keys.p256dh.length > 200 || keys.auth.length > 100) {
        return json({ error: 'keys' }, 400);
      }
      const { error } = await db.from('hd_push_subs').upsert({
        endpoint: b.endpoint, p256dh: keys.p256dh, auth: keys.auth,
        remind_time: time, tz, skip_written: b.skipWritten !== false,
        written_date: typeof b.writtenDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.writtenDate) ? b.writtenDate : null,
        fail_count: 0, updated_at: new Date().toISOString(),
      }, { onConflict: 'endpoint' });
      if (error) throw error;
      return json({ ok: true });
    }

    if (b.action === 'unsubscribe') {
      await db.from('hd_push_subs').delete().eq('endpoint', b.endpoint);
      return json({ ok: true });
    }

    if (b.action === 'written') {
      if (typeof b.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.date)) return json({ error: 'date' }, 400);
      await db.from('hd_push_subs').update({ written_date: b.date }).eq('endpoint', b.endpoint);
      return json({ ok: true });
    }

    if (b.action === 'test') {
      const { data } = await db.from('hd_push_subs').select('*').eq('endpoint', b.endpoint).maybeSingle();
      if (!data) return json({ error: 'not subscribed' }, 404);
      await send(data, 'テスト通知です。この時間に毎日お知らせします。');
      return json({ ok: true });
    }

    return json({ error: 'action' }, 400);
  } catch (e: any) {
    console.error(e);
    return json({ error: 'server', detail: String(e?.body || e?.message || e).slice(0, 300) }, 500);
  }
});
