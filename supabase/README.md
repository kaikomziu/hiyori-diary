# 毎日の通知（サーバー側）

共有 Supabase（kifnzvktwbomxthzvvgy）に置いている。

- 表 `hd_push_subs`（購読・時刻・tz・書いた日・最後に送った日）、`hd_config`（vapid_public / vapid_private / cron_secret）。どちらも RLS ありポリシーなし（Edge Function の service role だけが触る）
- 関数 `hd_due_subs()`：いま送るべき購読（指定時刻から30分以内・今日未送信・書いた日は除く）
- Edge Function `hd-push`（verify_jwt なし）：subscribe / unsubscribe / written / test / cron
- pg_cron `hd-push-daily`：毎分、送るべき人がいるときだけ hd-push を cron で呼ぶ

# ドライブつなぎっぱなし（hd-auth）

- Edge Function `hd-auth`（verify_jwt なし、Origin が github.io / localhost:8861 のときだけ）：status / exchange / refresh
- GIS のコード方式（initCodeClient, popup）でもらった認可コードを、クライアントシークレットで交換して更新トークンを返す。トークンはサーバーに保存しない（更新トークンは端末の localStorage `hiyori.v1.refresh`）
- シークレットの置き場所：関数の Secrets `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`、または `hd_config` の `google_client_id` / `google_client_secret`
- 未設定のとき（status が ready:false）、アプリは前からのトークン方式（1時間ごと・最初のタップでつなぎ直し）に戻る
- OAuth 同意画面が「テスト中」だと更新トークンは7日で切れる（切れたらタップでつなぎ直し）
