// メールマガジンの文面まわり（純粋関数だけ。DB・送信は lib/newsletter/server.ts）。
// 管理画面で書いたプレーンテキストを、そのまま安全な HTML メールにする。

export const NEWSLETTER_CATEGORIES = [
  { key: 'weekly', label: '週刊まとめ（新着・値下げ・コラム）' },
  { key: 'new_listings', label: '新着車両' },
  { key: 'price_drop', label: '値下げ' },
  { key: 'column', label: 'コラム' },
  { key: 'franchise', label: '加盟店募集' },
  { key: 'campaign', label: 'キャンペーン' },
  { key: 'notice', label: 'お知らせ' },
] as const;

export type NewsletterCategory = (typeof NEWSLETTER_CATEGORIES)[number]['key'];

export function categoryLabel(key: string): string {
  return NEWSLETTER_CATEGORIES.find((c) => c.key === key)?.label ?? 'お知らせ';
}

export function isNewsletterCategory(v: string): v is NewsletterCategory {
  return NEWSLETTER_CATEGORIES.some((c) => c.key === v);
}

export const SUBJECT_MAX = 200;
export const BODY_MAX = 20000;

/** 件名・本文の入力チェック。問題があれば日本語の理由、なければ null。 */
export function validateNewsletter(subject: string, body: string): string | null {
  if (!subject.trim()) return '件名を入力してください';
  if (subject.trim().length > SUBJECT_MAX) return `件名は${SUBJECT_MAX}文字までです`;
  if (/[\r\n]/.test(subject)) return '件名に改行は入れられません';
  if (!body.trim()) return '本文を入力してください';
  if (body.length > BODY_MAX) return `本文は${BODY_MAX}文字までです`;
  return null;
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 本文中の URL だけをリンクにする（それ以外はすべて文字として出す）。 */
export function bodyToHtml(body: string): string {
  return body
    .trim()
    .split(/\n{2,}/)
    .map((para) => {
      const linked = escapeHtml(para).replace(
        /https?:\/\/[^\s<>"']+/g,
        (url) => `<a href="${url}" style="color:#0F766E;font-weight:700">${url}</a>`,
      );
      return `<p style="margin:0 0 14px;color:#334155;font-size:15px;line-height:1.8">${linked.replace(/\n/g, '<br />')}</p>`;
    })
    .join('\n');
}

export function unsubscribeUrl(siteUrl: string, token: string): string {
  return `${siteUrl.replace(/\/$/, '')}/newsletter/unsubscribe?token=${encodeURIComponent(token)}`;
}

/** 配信停止リンク付きの HTML メール全体。 */
export function renderNewsletterHtml(params: {
  subject: string;
  body: string;
  siteUrl: string;
  unsubscribeUrl: string;
}): string {
  const site = params.siteUrl.replace(/\/$/, '');
  return `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:-apple-system,sans-serif;background:#f8fafc;margin:0;padding:24px">
<div style="max-width:560px;margin:0 auto;background:white;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.1)">
<div style="background:#0C3A44;padding:20px 24px">
  <img src="${site}/brand/buymo-logo-white.png" alt="BUYMO" width="78" height="40" style="display:block;height:40px;width:auto;border:0" />
</div>
<div style="padding:24px">
<h2 style="margin:0 0 16px;color:#0C3A44;font-size:19px;line-height:1.5">${escapeHtml(params.subject.trim())}</h2>
${bodyToHtml(params.body)}
<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #e2e8f0;color:#64748b;font-size:12px;line-height:1.7">
このメールは、BUYMOのマイページでメールマガジンの購読を希望された方にお送りしています。<br />
配信を止める場合は <a href="${escapeHtml(params.unsubscribeUrl)}" style="color:#0F766E">こちらから配信停止</a> できます（ログイン不要）。<br />
購読の設定は <a href="${site}/dashboard/settings" style="color:#0F766E">マイページの通知・メール設定</a> でも変更できます。
</p>
</div>
<div style="background:#f1f5f9;padding:16px 24px;text-align:center;font-size:12px;color:#94a3b8">
  © BUYMO — <a href="${site}" style="color:#64748b">buymo.me</a>
</div>
</div></body></html>`;
}

export type WeeklyItem = { title: string; detail?: string; url: string };

/**
 * 週刊号の下書き文面。新着車両・コラムは実データから差し込み、
 * 値下げ・加盟店募集・キャンペーンは運営が書き足す欄として残す。
 */
export function weeklyDraftBody(params: {
  siteUrl: string;
  listings: WeeklyItem[];
  columns: WeeklyItem[];
}): string {
  const site = params.siteUrl.replace(/\/$/, '');
  const lines: string[] = [
    'こんにちは、BUYMOです。今週のお知らせをお届けします。',
    '',
    '■ 新着車両',
  ];
  if (params.listings.length === 0) {
    lines.push('今週の新着車両はこちらからご覧いただけます。', `${site}/listings`);
  } else {
    for (const l of params.listings) {
      lines.push(`・${l.title}${l.detail ? `（${l.detail}）` : ''}`, `  ${l.url}`);
    }
  }
  lines.push('', '■ 値下げ・おすすめ', '（値下げした車やおすすめがあれば、ここに書き足してください）', `${site}/listings`);
  lines.push('', '■ コラム');
  if (params.columns.length === 0) {
    lines.push('車の売り買いに役立つコラムを公開しています。', `${site}/column`);
  } else {
    for (const c of params.columns) lines.push(`・${c.title}`, `  ${c.url}`);
  }
  lines.push(
    '',
    '■ 加盟店募集',
    'BUYMOでは買取加盟店を募集しています。未経験の方も、事業者の方もご相談ください。',
    `${site}/franchise`,
    '',
    '■ キャンペーン',
    '（キャンペーンがあれば、ここに書き足してください。なければこの欄は消してください）',
    '',
    '車を売りたい・買いたいときは、BUYMOでお気軽にご相談ください。',
  );
  return lines.join('\n');
}

export function weeklyDraftSubject(date: Date): string {
  const jst = new Date(date.getTime() + 9 * 3600_000);
  return `【BUYMO】今週のお知らせ（${jst.getUTCMonth() + 1}月${jst.getUTCDate()}日号）`;
}

/** 配信停止トークンの形（uuid）かどうか。 */
export function isNewsletterToken(v: string | null | undefined): v is string {
  return !!v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}
