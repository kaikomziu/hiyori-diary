// ひより日記：Google ドライブにつなぎっぱなしにするための中継
// ・exchange：ログインでもらった「認可コード」を Google でトークンに交換する（クライアントシークレットが要るのでサーバーで行う）
// ・refresh：端末に保存した「更新トークン」で新しいアクセストークンをもらう（タップ不要）
// ・status：この仕組みが使えるか（シークレットが設定済みで、クライアント ID が一致するか）
// トークンはサーバーに保存しない。シークレットは関数の環境変数か hd_config 表に置く。
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

const ALLOWED_ORIGINS = ['https://kaikomziu.github.io', 'http://localhost:8861'];
const SCOPES = ['https://www.googleapis.com/auth/drive.appdata', 'https://www.googleapis.com/auth/drive.file'];

// 設定は1分だけ覚えておく（表を書きかえたらすぐ反映されるように短め）
let cached: { at: number; id: string; secret: string } | null = null;
async function config() {
  if (cached && Date.now() - cached.at < 60000) return cached;
  let id = Deno.env.get('GOOGLE_CLIENT_ID') || '';
  let secret = Deno.env.get('GOOGLE_CLIENT_SECRET') || '';
  if (!id || !secret) {
    const { data } = await db.from('hd_config').select('key,value').in('key', ['google_client_id', 'google_client_secret']);
    const c = Object.fromEntries((data || []).map((r) => [r.key, r.value]));
    id = id || c.google_client_id || '';
    secret = secret || c.google_client_secret || '';
  }
  cached = { at: Date.now(), id: id.trim(), secret: secret.trim() };
  return cached;
}

function cors(req: Request) {
  const o = req.headers.get('origin') || '';
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(o) ? o : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Headers': 'content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  };
}

async function google(params: Record<string, string>) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  });
  const j = await res.json().catch(() => ({}));
  return { ok: res.ok, j };
}

Deno.serve(async (req) => {
  const headers = cors(req);
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  const json = (obj: unknown, status = 200) => new Response(JSON.stringify(obj), { status, headers });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  // ひより日記のページ以外からは使わせない
  const origin = req.headers.get('origin') || '';
  if (!ALLOWED_ORIGINS.includes(origin)) return json({ error: 'forbidden' }, 403);

  let b: Record<string, any>;
  try { b = await req.json(); } catch { return json({ error: 'bad json' }, 400); }

  try {
    const c = await config();
    const clientId = typeof b.client_id === 'string' ? b.client_id.trim() : '';
    const ready = !!(c.id && c.secret && clientId === c.id);

    if (b.action === 'status') return json({ ready });
    if (!ready) return json({ error: 'not_configured' }, 400);

    if (b.action === 'exchange') {
      if (typeof b.code !== 'string' || b.code.length > 2000) return json({ error: 'bad code' }, 400);
      const { ok, j } = await google({
        code: b.code, client_id: c.id, client_secret: c.secret, redirect_uri: 'postmessage', grant_type: 'authorization_code',
      });
      if (!ok) return json({ error: j.error || 'exchange_failed' }, 400);
      const granted = String(j.scope || '').split(' ');
      if (!SCOPES.every((s) => granted.includes(s))) return json({ error: 'scope' }, 400);
      return json({ access_token: j.access_token, expires_in: j.expires_in, refresh_token: j.refresh_token || null });
    }

    if (b.action === 'refresh') {
      if (typeof b.refresh_token !== 'string' || b.refresh_token.length > 2000) return json({ error: 'bad token' }, 400);
      const { ok, j } = await google({
        refresh_token: b.refresh_token, client_id: c.id, client_secret: c.secret, grant_type: 'refresh_token',
      });
      // invalid_grant＝取り消された・期限切れ。アプリ側でつなぎ直してもらう
      if (!ok) return json({ error: j.error || 'refresh_failed' }, j.error === 'invalid_grant' ? 401 : 400);
      return json({ access_token: j.access_token, expires_in: j.expires_in });
    }

    return json({ error: 'unknown action' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: 'server' }, 500);
  }
});
