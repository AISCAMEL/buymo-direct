import { Fragment } from 'react';
import Link from 'next/link';
import { MockNotice } from '@/components/MockNotice';
import { CampaignTimeline } from '@/components/MockFlow';

// 第1段階モックの目次（Preview 確認用）。
export const dynamic = 'force-static';
export const metadata = { title: '第1段階モック｜BUYMO', robots: { index: false, follow: false } };

// 買取ブログモック（PR #94）の Preview。別ブランチなので絶対 URL で張る。
const BLOG_PREVIEW = 'https://buymo-direct-git-claude-kaitori-blog-mock-ais-projects-32d56b50.vercel.app/api/kaitori-blog-mock';

type Item = { href: string; t: string; b: string; external?: boolean };
const GROUPS: { h: string; items: Item[] }[] = [
  {
    h: '掲載店（外部の販売店・買取店）',
    items: [
      { href: '/for-shops', t: '掲載店募集ページ（種別タブ：初期表示は掲載店）', b: '上部のタブで「BUYMO掲載店（無料会員）」と「BUYMO加盟店」を切り替え。金額は出さない' },
      { href: '/for-shops?type=franchise', t: '掲載店募集ページ（加盟店タブを開いた状態）', b: 'URL の ?type=franchise で加盟店タブを指定' },
      { href: '/for-shops/flow', t: '掲載までの流れ（誰が何をするか）', b: '店舗側／BUYMO側の分担。メール・アップロードは見た目だけ' },
      { href: '/for-shops/apply', t: '掲載の申込フォーム（見た目だけ）', b: '送信はできません' },
    ],
  },
  {
    h: '加盟店',
    items: [
      { href: '/fc', t: '加盟店募集LP', b: '本番の URL 案は fc.buymo.me。加盟金・月会費は出しません' },
      { href: '/fc/flow', t: '加盟までの流れ・特典の開始位置', b: '研修・買取案件の配分・優先表示が始まる場所を表示' },
    ],
  },
  {
    h: 'BUYMO Direct 上の見え方',
    items: [
      { href: '/mock/dealers', t: '店舗紹介（一覧）の区分・バッジ', b: 'サンプル店舗で表示' },
      { href: '/mock/dealers/franchise', t: '店舗ページ（加盟店）', b: '掲載店・直営は一覧から' },
      { href: '/mock/listing-seller', t: '車両詳細の販売者区分', b: 'BUYMO加盟店／BUYMO掲載店／BUYMO直営／個人' },
    ],
  },
  {
    h: '全国車買取比較メディア（media.buymo.me 想定・名前は仮名）',
    items: [
      { href: '/mock/media', t: 'トップ（3サイトの役割分担つき）', b: 'メディア名は lib/media-mock.ts の1か所で変更' },
      { href: '/mock/media/ranking', t: '全国ランキング', b: '公開基準で計算。自社サービス・PR表示つき' },
      { href: '/mock/media/area/fukushima', t: '地域別ランキング（福島県）', b: '加盟店・掲載店を地域で自動追加する見本' },
      { href: '/mock/media/genre/kei', t: 'ジャンル別ランキング（軽自動車）', b: '対応ジャンルで自動で載る見本' },
      { href: '/mock/media/shop/buymo', t: '買取店の詳細', b: '公式サイトで確かめた事実・点数の内訳' },
      { href: '/mock/media/criteria', t: 'ランキング基準・PR表示・追加方法', b: '要確認の一覧つき' },
      { href: '/mock/media/cta', t: '査定への導線', b: 'kaitori.buymo.me の無料査定・チャット・LINEへ' },
      { href: '/mock/media/add', t: '掲載店・加盟店の追加枠', b: 'PR表示・載り方・登録項目（申込は作らない）' },
    ],
  },
  {
    h: '全体の配色（イエローの差し色）',
    items: [
      { href: '/mock/theme?v=a&c=mustard', t: '配色モック（3案を切り替えて比較）', b: 'A 現行に近い／B 細いライン／C 少し強め。トップ・車両検索・無料査定・掲載店募集・加盟店LP・店舗一覧の見本。色は仮置き' },
    ],
  },
  {
    h: '買取ブログ・都道府県ページ（PR #94 の Preview）',
    items: [
      { href: `${BLOG_PREVIEW}/index`, t: '買取ブログ（記事一覧）', b: 'kaitori.buymo.me/column を想定', external: true },
      { href: `${BLOG_PREVIEW}/takaku-uru`, t: '買取ブログ（記事）', b: '査定・チャット・LINE へ。Direct は売り方比較の欄だけ', external: true },
      { href: `${BLOG_PREVIEW}/area-fukushima`, t: '都道府県ページ（福島県）', b: 'kaitori.buymo.me/area/福島県 を想定', external: true },
    ],
  },
];

const ROLES = [
  {
    host: 'kaitori.buymo.me',
    name: '買取LP＋メディア',
    tone: 'border-coral-500 bg-coral-50',
    items: ['買取LP', 'ジャンル別LP（軽・SUV・事故車など）', '買取ブログ', '都道府県ページ'],
    note: '「売りたい人」を集めて、査定・チャット・LINE へつなぐ',
  },
  {
    host: 'buymo.me',
    name: 'BUYMO本体',
    tone: 'border-navy-500 bg-navy-50',
    items: ['BUYMO本体（トップ・会員）', '無料査定', 'BUYMO Direct 車両検索', '出品'],
    note: '査定の受付と、車を探す・出品する場所',
  },
];

export default function MockIndex() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <MockNotice />
      <h1 className="text-2xl font-black text-navy-800">第1段階モック</h1>

      <section aria-labelledby="roles-h" data-role-map className="flex flex-col gap-3">
        <h2 id="roles-h" className="text-lg font-black text-navy-800">サイトの役割分担（案）</h2>
        <p className="text-sm text-slate-600">買取ブログは BUYMO Direct に埋め込まず、kaitori.buymo.me を「買取LP＋メディア」として育てる案です。</p>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-stretch">
          {ROLES.map((r, i) => (
            <Fragment key={r.host}>
              {i === 1 && (
                <div className="flex items-center justify-center text-center text-xs font-bold text-slate-500" aria-hidden>
                  <span className="sm:hidden">↓ 査定・出品はこちらへ ↓</span>
                  <span className="hidden sm:block">査定<br />出品<br />→</span>
                </div>
              )}
              <div className={`flex min-w-0 flex-col gap-2 rounded-xl border-2 p-4 ${r.tone}`} data-role-host={r.host}>
                <p className="break-all font-mono text-sm font-bold text-navy-800">{r.host}</p>
                <p className="font-black text-navy-800">{r.name}</p>
                <ul className="list-disc pl-5 text-sm text-slate-700">
                  {r.items.map((x) => <li key={x}>{x}</li>)}
                </ul>
                <p className="text-xs text-slate-600">{r.note}</p>
              </div>
            </Fragment>
          ))}
        </div>
        <ul className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
          <li>・ブログ記事 → 無料査定／チャット査定／LINE</li>
          <li>・BUYMO Direct への案内は、記事内の「売り方の比較」欄だけ</li>
          <li>・都道府県ページ → 査定導線・ジャンル別LP・関連ブログ・近隣県・その県の Direct 在庫</li>
        </ul>
      </section>

      {GROUPS.map((g) => (
        <section key={g.h} className="flex flex-col gap-3">
          <h2 className="text-lg font-black text-navy-800">{g.h}</h2>
          <ul className="flex flex-col gap-3">
            {g.items.map((p) => (
              <li key={p.href}>
                {p.external ? (
                  <a href={p.href} target="_blank" rel="noopener noreferrer" className="card block p-4 hover:border-navy-300">
                    <p className="font-black text-navy-800">{p.t} ↗</p>
                    <p className="mt-1 text-sm text-slate-600">{p.b}</p>
                    <p className="mt-1 text-xs text-slate-400">別の Preview（PR #94）</p>
                  </a>
                ) : (
                  <Link href={p.href} className="card block p-4 hover:border-navy-300">
                    <p className="font-black text-navy-800">{p.t}</p>
                    <p className="mt-1 text-sm text-slate-600">{p.b}</p>
                    <p className="mt-1 text-xs text-slate-400">{p.href}</p>
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}

      <CampaignTimeline />
    </div>
  );
}
