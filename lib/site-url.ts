// メール・社内通知に載せるリンクの土台になるサイトURL（末尾の / なし）。
// 本番の環境変数 NEXT_PUBLIC_SITE_URL は buymo-direct.vercel.app のことがある。そのまま載せると、
// 普段ログインしている buymo.me とは別サイト扱いになり、管理画面が開けない（ログイン画面になる）ため、
// 未設定・https:// の付け忘れ・*.vercel.app のときは正式な buymo.me にする。
import { SITE_BASE } from '@/lib/seo';

export function mailSiteUrl(env: string | undefined = process.env.NEXT_PUBLIC_SITE_URL): string {
  try {
    const u = new URL((env ?? '').trim());
    if (!/^https?:$/.test(u.protocol) || u.hostname.endsWith('.vercel.app')) return SITE_BASE;
    return u.origin;
  } catch {
    return SITE_BASE;
  }
}
