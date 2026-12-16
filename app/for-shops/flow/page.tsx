import Link from 'next/link';
import { MockNotice } from '@/components/MockNotice';
import { ShopClassBadge } from '@/components/ShopClassBadge';
import { ActorLegend, MockFlow, CampaignTimeline } from '@/components/MockFlow';
import { LISTING_FLOW } from '@/lib/shop-flows';

// BUYMO掲載店：申込から掲載開始までの流れ（第1段階モック）。加盟店の流れとは別。
export const dynamic = 'force-static';
export const metadata = { title: '掲載店：申込から掲載開始まで｜BUYMO Direct', robots: { index: false, follow: false } };

export default function ListingFlowPage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <MockNotice>メール送信・書類のアップロード・申込は動きません。流れと役割分担の確認用です。</MockNotice>
      <nav className="text-xs text-slate-500"><Link href="/mock" className="underline">モック目次</Link> › <Link href="/for-shops" className="underline">掲載店募集</Link> › 掲載までの流れ</nav>
      <header className="flex flex-col gap-2">
        <ShopClassBadge cls="listing" />
        <h1 className="text-2xl font-black text-navy-800 sm:text-3xl">申込から掲載開始までの流れ</h1>
        <p className="text-slate-600">BUYMO Direct に在庫を載せる「BUYMO掲載店」の流れです。誰が何をするかを、店舗側・BUYMO側に分けて示しています。</p>
        <ActorLegend />
      </header>
      <MockFlow steps={LISTING_FLOW} />
      <CampaignTimeline />
      <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
        掲載店には、研修・買取案件の配分・優先表示はありません（加盟店だけの特典です）。BUYMOの看板で買取を始める方は
        <Link href="/fc/flow" className="font-bold text-navy-600 underline">加盟店の流れ</Link>をご覧ください（別の窓口です）。
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href="/for-shops" className="btn-outline">掲載店募集ページへ戻る</Link>
        <Link href="/for-shops/apply" className="btn">申込フォーム（見た目だけ）</Link>
      </div>
    </div>
  );
}
