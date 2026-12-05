// ひより日記の設定
window.HIYORI_CONFIG = {
  version: '0.4.3',
  // 公開先で使う Google OAuth クライアント ID（空なら設定画面で入力したものを使う）
  googleClientId: '',
  // Gemini の既定モデル（設定画面で変更可）
  geminiModel: 'gemini-2.5-flash',
  // 毎日の通知（Supabase Edge Function hd-push）
  authUrl: 'https://kifnzvktwbomxthzvvgy.supabase.co/functions/v1/hd-auth',
  pushUrl: 'https://kifnzvktwbomxthzvvgy.supabase.co/functions/v1/hd-push',
  vapidPublicKey: 'BAhzxIlHTnOaGMZf1wKrT2KR7ZHHkkB_NE-4dEgui8_2uz8QP-Bw8jYTsiOOFzFBNmEcGRGk1HLJC4gKlpxypR4',
};
