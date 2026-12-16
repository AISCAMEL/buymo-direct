import Link from 'next/link';
import { MockNotice } from '@/components/MockNotice';

// 第1段階モックの目次（Preview 確認用）。
export const dynamic = 'force-static';
export const metadata = { title: '第1段階モック｜BUYMO', robots: { index: false, follow: false } };

const PAGES = [
  { href: '/for-shops', t: '① BUYMO Direct 掲載店募集', b: '外部の販売店・買取店向け。金額は出さず、仕組みの説明まで' },
  { href: '/for-shops/apply', t: '① 掲載の申込フォーム（見た目だけ）', b: '送信はできません' },
  { href: '/fc', t: '② BUYMO加盟店募集LP', b: '本番の URL 案は fc.buymo.me。加盟金・月会費は出しません' },
  { href: '/mock/dealers', t: '③ 店舗紹介（一覧）の区分・バッジ', b: 'サンプル店舗で表示' },
  { href: '/mock/dealers/franchise', t: '③ 店舗ページ（加盟店）', b: '掲載店・直営は一覧から' },
  { href: '/mock/listing-seller', t: '④ 車両詳細の販売者区分', b: 'BUYMO加盟店／BUYMO掲載店／BUYMO直営／個人' },
];

export default function MockIndex() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <MockNotice />
      <h1 className="text-2xl font-black text-navy-800">第1段階モック</h1>
      <ul className="flex flex-col gap-3">
        {PAGES.map((p) => (
          <li key={p.href}>
            <Link href={p.href} className="card block p-4 hover:border-navy-300">
              <p className="font-black text-navy-800">{p.t}</p>
              <p className="mt-1 text-sm text-slate-600">{p.b}</p>
              <p className="mt-1 text-xs text-slate-400">{p.href}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
