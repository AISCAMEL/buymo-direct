// LINEログインの戻り先（コールバックURL）と、プレビュー環境からのログインの中継。
//
// LINE Developers に登録できるコールバックURLは固定のアドレスだけなので、デプロイごとにアドレスが変わる
// Vercel のプレビュー環境では、そのままでは LINE ログインが使えない。そこで、
// プレビューで「LINEでログイン」を押したら本番（buymo.me）の入口に送り、LINE の認証は本番で行い、
// 終わったら元のプレビューに戻してそこでログイン状態にする（Supabase は本番とプレビューで共通）。
// 戻り先は、下の「許可するアドレス」に当てはまるときだけ受け付ける（よそのサイトへは戻さない）。

/** LINE Developers に登録してあるコールバックのアドレス（そのまま LINE 認証をしてよいアドレス）。 */
export function lineCallbackOrigins(): string[] {
  const env = (process.env.LINE_CALLBACK_ORIGINS ?? '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
  return env.length ? env : ['https://buymo.me', 'https://buymo-direct.vercel.app'];
}

/** プレビューのログインを中継する本番のアドレス。 */
export function lineRelayOrigin(): string {
  return (process.env.LINE_RELAY_ORIGIN ?? 'https://buymo.me').replace(/\/$/, '');
}

// BUYMO の Vercel プレビューのアドレス（デプロイごと・ブランチごと）
const PREVIEW_ORIGIN = /^https:\/\/buymo-direct-[a-z0-9-]+-ais-projects-32d56b50\.vercel\.app$/;

/** 認証のあとに戻してよいアドレスか（登録済みのアドレス・BUYMOのプレビュー・開発用の localhost）。 */
export function isAllowedReturnOrigin(origin: string | null | undefined): boolean {
  if (!origin) return false;
  const o = origin.replace(/\/$/, '');
  if (lineCallbackOrigins().includes(o)) return true;
  if (PREVIEW_ORIGIN.test(o)) return true;
  if (process.env.NODE_ENV !== 'production' && /^http:\/\/localhost:\d+$/.test(o)) return true;
  return false;
}

// ── LINEログイン用のチャネルID・シークレット ──────────────────────────────
// LINE_CHANNEL_SECRET は、公式LINEの Webhook 中継（/api/webhooks/line-relay の署名検証）でも
// 使われていて、2026-12-06 に中継側のチャネル（Messaging API）のシークレットが入った。
// LINEログインはチャネル「BUYMOログイン」のシークレットでないとトークン交換が invalid_client で失敗するため、
// ログイン専用の名前（LINE_LOGIN_CHANNEL_ID / LINE_LOGIN_CHANNEL_SECRET）を優先して使う。
// 値の前後の空白・改行（貼り付け時に入りやすい）は取り除く。
// 2026-12-10: Vercel（Production）に LINE_LOGIN_CHANNEL_SECRET を追加。反映のための再デプロイ（動作の変更なし）

function envValue(name: string): string | undefined {
  const v = process.env[name]?.trim();
  return v ? v : undefined;
}

/** LINEログインのチャネルID（LINE_LOGIN_CHANNEL_ID → なければ LINE_CHANNEL_ID）。 */
export function lineLoginChannelId(): string | undefined {
  return envValue('LINE_LOGIN_CHANNEL_ID') ?? envValue('LINE_CHANNEL_ID');
}

/** LINEログインのチャネルシークレット（LINE_LOGIN_CHANNEL_SECRET → なければ LINE_CHANNEL_SECRET）。 */
export function lineLoginChannelSecret(): string | undefined {
  return envValue('LINE_LOGIN_CHANNEL_SECRET') ?? envValue('LINE_CHANNEL_SECRET');
}

/** どの環境変数からシークレットを読んだか（ログ用。値そのものは出さない）。 */
export function lineLoginSecretSource(): 'LINE_LOGIN_CHANNEL_SECRET' | 'LINE_CHANNEL_SECRET' | 'none' {
  if (envValue('LINE_LOGIN_CHANNEL_SECRET')) return 'LINE_LOGIN_CHANNEL_SECRET';
  if (envValue('LINE_CHANNEL_SECRET')) return 'LINE_CHANNEL_SECRET';
  return 'none';
}
