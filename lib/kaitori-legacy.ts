// 旧・車買取サイト（kaitori.carmelonline.jp）から新しい買取LP（kaitori.buymo.me）への引き継ぎ。
//
// ・旧ページは「対応する新ページ」へ 1対1 で 301 転送する（すべてをトップへ送らない）。
// ・対応する新ページが本当に無い旧ページは、トップへ送らず 410（削除済み）を返す。
//   トップへまとめて送ると、検索エンジンには「中身の違うページへの転送（ソフト404）」と見なされ、評価も引き継がれないため。
// ・転送先は新ドメインの正規URL（末尾スラッシュ・ホスト名を含めて canonical と同じ）にして、転送が何段も続かないようにする。
//
// このファイルの設定が働くのは、旧ドメインがこのサイト（Vercel の buymo-direct）に向いているときだけ。
// 旧ドメインを別のサーバーで転送している間は、そのサーバー側に同じ対応表を設定する（docs/kaitori-legacy-redirects.md）。
import { KAITORI_ORIGIN, PUBLISHED_GENRES } from './kaitori-genres';

export const LEGACY_KAITORI_HOSTS = ['kaitori.carmelonline.jp', 'www.kaitori.carmelonline.jp'] as const;

export type LegacyRedirect = { from: string; to: string; note: string };
export type LegacyGone = { path: string; title: string; reason: string };

/** 旧パス → 新URL（301）。旧パスは、検索結果・旧サイトの構成（WordPress）から確認できたもの */
export const LEGACY_KAITORI_REDIRECTS: LegacyRedirect[] = [
  { from: '/', to: `${KAITORI_ORIGIN}/`, note: '旧トップ（車買取ならカーメル）→ 新トップ（BUYMO 車買取）' },
  { from: '/index.php', to: `${KAITORI_ORIGIN}/`, note: 'WordPress のトップの別URL → 新トップ' },
  { from: '/index.html', to: `${KAITORI_ORIGIN}/`, note: 'トップの別URL → 新トップ' },
  { from: '/sitemap.xml', to: `${KAITORI_ORIGIN}/sitemap.xml`, note: '旧サイトマップ → 新サイトマップ' },
  { from: '/wp-sitemap.xml', to: `${KAITORI_ORIGIN}/sitemap.xml`, note: 'WordPress 標準のサイトマップ → 新サイトマップ' },
];

/**
 * 旧ページのうち、対応する新ページが無いもの（410 を返す）。
 * 新しく同じ内容のページ（買取コラムなど）を公開したら、ここから外して LEGACY_KAITORI_REDIRECTS に移す。
 */
export const LEGACY_KAITORI_GONE: LegacyGone[] = [
  {
    path: '/archives/109',
    title: 'メンテナンスノートを用意しておく',
    reason: '旧サイトのブログ記事。新サイトに同じ内容のページ（買取コラム）はまだ無い。ジャンル別ページで整備記録簿に触れているが、記事の代わりにはならない',
  },
];

/** 新サイトで実在する（200で表示される）ページのURL。転送先はこの中から選ぶ */
export function kaitoriLivePages(): string[] {
  return [`${KAITORI_ORIGIN}/`, ...PUBLISHED_GENRES.map((g) => `${KAITORI_ORIGIN}/${g.slug}`), `${KAITORI_ORIGIN}/column`, `${KAITORI_ORIGIN}/sitemap.xml`];
}

/** next.config の redirects() に渡す形（Host が旧ドメインのときだけ・301） */
export function legacyKaitoriNextRedirects() {
  return LEGACY_KAITORI_HOSTS.flatMap((host) =>
    LEGACY_KAITORI_REDIRECTS.map((r) => ({
      source: r.from,
      has: [{ type: 'host' as const, value: host }],
      destination: r.to,
      statusCode: 301 as const,
    })),
  );
}

export function isLegacyKaitoriHost(host: string | null | undefined): boolean {
  const h = String(host ?? '').toLowerCase().replace(/:\d+$/, '');
  return (LEGACY_KAITORI_HOSTS as readonly string[]).includes(h);
}

/** 対応表に無い旧パスへの応答（410・新サイトへの案内つき） */
export function legacyGoneHtml(path: string): string {
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" /><title>このページは終了しました｜BUYMO 車買取</title></head>
<body style="font-family:system-ui,sans-serif;max-width:560px;margin:40px auto;padding:0 16px;line-height:1.8;color:#16323a">
<h1 style="font-size:22px">このページは終了しました</h1>
<p>お探しのページ（${esc(path)}）は、サイトの移転にともない公開を終了しました。</p>
<p>車買取のサービスは <a href="${KAITORI_ORIGIN}/">BUYMO 車買取（${KAITORI_ORIGIN.replace('https://', '')}）</a> で受け付けています。</p>
</body></html>`;
}
