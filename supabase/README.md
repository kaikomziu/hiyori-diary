# 毎日の通知（サーバー側）

共有 Supabase（kifnzvktwbomxthzvvgy）に置いている。

- 表 `hd_push_subs`（購読・時刻・tz・書いた日・最後に送った日）、`hd_config`（vapid_public / vapid_private / cron_secret）。どちらも RLS ありポリシーなし（Edge Function の service role だけが触る）
- 関数 `hd_due_subs()`：いま送るべき購読（指定時刻から30分以内・今日未送信・書いた日は除く）
- Edge Function `hd-push`（verify_jwt なし）：subscribe / unsubscribe / written / test / cron
- pg_cron `hd-push-daily`：毎分、送るべき人がいるときだけ hd-push を cron で呼ぶ
