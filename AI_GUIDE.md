# ひより日記（hiyori-diary）

スマホメインの日記 PWA。静的 HTML/CSS/JS のみ（ビルドなし）。

## ファイル
- `index.html` … 画面（書く / ふりかえり / 設定 ＋ 相談シート）
- `style.css` … 紙とインクのミニマル。960px 以上で PC レイアウト（タブが左）
- `js/config.js` … バージョン・既定の Google クライアント ID・Gemini モデル
- `js/store.js` … localStorage 保存（`hiyori.v1.entries`：日付キー、1日1件、削除は `deleted:true` の印）、設定（`hiyori.v1.settings`）
- `js/drive.js` … Google ドライブ同期（GIS トークン、appDataFolder の `hiyori-diary.json`。updatedAt が新しいほうを残すマージ）。マイドライブへの JSON/テキスト書き出し
- `js/helper.js` … 「書くことに迷ったら」。5問（今日あったこと/よかったこと/気持ち/大変だったこと/明日）＋短い答えには追加質問 → 書くことの案＋下書き。Gemini キーがあれば Gemini で下書き・追加質問
- `js/notify.js` … 毎日の通知（Web Push の購読と hd-push への登録。日記の中身は送らない）
- `js/photos.js` … 写真（IndexedDB `hiyori`/`photos`、1600px・JPEG に縮小、1日6枚まで）。ドライブでは appDataFolder の `photo-<id>.jpg`、同期時に参照されていない写真は削除
- `js/tools.js` … 音声入力（Web Speech）、書き出しの型、時刻スタンプ、天気（Open-Meteo、座標は小数1桁に丸める）
- `js/motivate.js` … 記録の数字・連続の目標・実績バッジ（BADGES 表）・今週の記録・書いたあとのひとこと
- `js/lock.js` … 4けたパスコード（SHA-256＋salt のハッシュだけ保存）、裏に回って lockAfter 秒でロック
- `js/app.js` … 画面の動き全般（スワイプで日付移動、タグ候補、消したら元に戻す、Alt+←/→・Ctrl+S など）
- `supabase/` … 通知のサーバー側（共有 Supabase の hd_* と Edge Function hd-push、pg_cron 毎分）。詳細は supabase/README.md
- `sw.js` … オフライン用キャッシュ（ネット優先）。**更新時は `CACHE` 名も上げる**

## バージョン
`js/config.js` の version、`sw.js` の CACHE、`index.html` の `?v=`（style.css と js）の3か所。

## 確認
プレビュー名 `hiyori-diary`（ポート 8861）。
