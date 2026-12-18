import Link from 'next/link';
import { MockNotice } from '@/components/MockNotice';
import { ShopClassBadge } from '@/components/ShopClassBadge';
import { ActorLegend, MockFlow, CampaignTimeline } from '@/components/MockFlow';
import { FRANCHISE_FLOW, FRANCHISE_PERKS } from '@/lib/shop-flows';

// BUYMO加盟店：資料請求から開始までの流れ（第1段階モック）。掲載店の流れとは別。
export const dynamic = 'force-static';
export const metadata = { title: '加盟店：資料請求から開始まで｜BUYMO', robots: { index: false, follow: false } };

export default function FranchiseFlowPage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <MockNotice>資料請求・セミナー申込・メール・書類送付は動きません。流れと役割分担の確認用です。費用の金額は載せていません。</MockNotice>
      <nav className="text-xs text-slate-500"><Link href="/mock" className="underline">モック目次</Link> › <Link href="/fc" className="underline">加盟店募集</Link> › 加盟までの流れ</nav>
      <header className="flex flex-col gap-2">
        <ShopClassBadge cls="franchise" />
        <h1 className="text-2xl font-black text-navy-800 sm:text-3xl">資料請求から開始までの流れ</h1>
        <p className="text-slate-600">BUYMOの看板で車の買取を始める「BUYMO加盟店」の流れです。掲載店の流れとは別の窓口です。</p>
        <ActorLegend />
      </header>
      <div className="rounded-xl border border-gold-400 bg-gold-50 p-4 text-sm">
        <p className="font-black text-navy-800">加盟店だけの特典</p>
        <p className="mt-1 text-slate-700">{FRANCHISE_PERKS.join('・')}。いずれも、契約・お支払いのあと（下の金色の帯から）始まります。</p>
      </div>
      <MockFlow steps={FRANCHISE_FLOW} perkLabel={`ここから加盟店だけの特典：${FRANCHISE_PERKS.join('・')}`} />
      <CampaignTimeline />
      <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
        在庫を載せて問い合わせを受けるだけの方は、<Link href="/for-shops/flow" className="font-bold text-navy-600 underline">掲載店の流れ</Link>をご覧ください（別の窓口です）。
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href="/fc" className="btn-outline">加盟店募集ページへ戻る</Link>
        <Link href="/fc#apply" className="btn">資料請求（見た目だけ）</Link>
      </div>
    </div>
  );
}
