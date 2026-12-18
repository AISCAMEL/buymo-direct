import Link from 'next/link';
import { AttributionCapture } from '@/components/AttributionCapture';
import Image from 'next/image';
import { CheckCircle2, Clock, ShieldCheck, TrendingUp, Users } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { getViewerAccess } from '@/lib/viewer';
import { getPricingConfig } from '@/lib/settings';
import { escrowFeeRuleOf } from '@/lib/pricing-config';
import { escrowFeeRuleLabel } from '@/lib/escrow-fee';
import { formatYen } from '@/lib/format';
import { BusinessOnlyGate } from '@/components/BusinessOnlyGate';
import { FranchiseApplyForm } from '@/components/FranchiseApplyForm';
import { FRANCHISE_STATUS_LABEL, FRANCHISE_STATUS_CLS, PAYMENT_METHOD_LABEL } from '@/lib/franchise';

export const dynamic = 'force-dynamic';
export const metadata = { title: '買取加盟のご案内' };

export default async function FranchisePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const access = user ? await getViewerAccess() : null;
  // 個人には提供しない（まず業者登録へ）
  if (access && !access.businessTrack) return <BusinessOnlyGate feature="買取加盟" source="franchise" />;
  // すでに加盟店
  if (access?.isDealer) {
    return (
      <div className="mx-auto max-w-xl space-y-4 py-12 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
        <h1 className="text-2xl font-black">すでに買取加盟店です</h1>
        <p className="text-sm text-slate-600">加盟店管理から案件・在庫・手数料をご確認いただけます。</p>
        <Link href="/dealer/dashboard" className="btn-accent inline-flex">加盟店ダッシュボードへ</Link>
      </div>
    );
  }

  const cfg = await getPricingConfig();
  const { data: appRow } = user
    ? await supabase
        .from('franchise_applications')
        .select('status, payment_method, total, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
    : { data: null };
  const app = appRow as { status?: string; payment_method?: string; total?: number } | null;
  const pct = `${(cfg.squareSurchargeRate * 100).toFixed(1)}%`;

  const benefits = [
    { icon: TrendingUp, t: '買取で利益を出す仕組み', d: '相場・仕入れ・査定のノウハウと、出品〜決算までの導線。' },
    { icon: ShieldCheck, t: '安心のサポート', d: 'エスクロー・名義変更・保証まで本部が後方支援。' },
    { icon: Users, t: 'コミュニティと学び', d: '買取コミュニティ・実践講座で初心者も伴走。' },
  ];

  const steps = [
    { t: 'お申し込み', d: '加盟申込フォームから、店舗情報とご担当者情報をご入力ください。すでに中古車販売を営む事業者様が対象です。' },
    { t: '審査・ご面談', d: 'お申し込み内容をもとに審査を行います。あわせて、BUYMOの仕組みや費用についてご説明する機会を設け、ご不明点を解消したうえでご判断いただきます。' },
    { t: 'ご契約・加盟金のお支払い', d: `契約内容にご納得いただいた場合のみ、ご契約に進みます。買取加盟金 ${formatYen(cfg.joiningFee)}（税込）をお支払いいただきます。` },
    { t: '店舗登録・研修', d: '加盟店ダッシュボードで店舗情報を登録します。研修コンテンツ（全6章）で、出品・やり取り・査定・買取・手数料の流れを学んでから運用を始める流れです。' },
    { t: '運用開始', d: '在庫の出品や買取査定の受付を開始します。運用後も本部サポート窓口をご利用いただけます。' },
  ];

  const supports = [
    { t: '研修コンテンツ（全6章・準備中）', d: '登録・出品・やり取り・査定・買取・手数料まで、BUYMOの業務の流れを動画と資料で学べるコンテンツを準備中です。' },
    { t: '査定チェックシート', d: '実車確認の見落としを防ぐ、印刷して使えるチェックリストを提供します。' },
    { t: '加盟店ダッシュボード', d: '案件・メッセージ・手数料の見込みと請求予定を1か所で確認できます。' },
    { t: '本部サポート窓口', d: '操作や手続きで分からない点は本部へお問い合わせいただけます（対応時間：平日 10:00〜17:00）。' },
    { t: '買取保証の仕組み', d: '本部が査定額を確定した案件のみ対象です。上限は保証買取価格の範囲内です。' },
  ];

  const faqs = [
    { q: 'どんな店舗が加盟できますか？', a: '中古車販売を営む事業者様が対象です。古物商許可など、営業に必要な許可をお持ちであることが前提です。詳しい加盟条件は審査時にご案内します。' },
    { q: '初期費用はいくらですか？', a: `買取加盟金 ${formatYen(cfg.joiningFee)}（税込）です。これに加えて、有料会員 ${formatYen(cfg.membershipMonthlyFee)}/月（税込）がかかります。案件ごとの手数料は、利益に対して 3% です。` },
    { q: '申し込んだら必ず契約しなければいけませんか？', a: 'いいえ。審査・ご面談で費用と条件をご確認いただき、ご納得いただいた場合のみご契約に進みます。' },
    { q: '研修はありますか？', a: '加盟店ポータルに全6章の研修コンテンツを準備中です。公開され次第、登録から出品、査定、買取、手数料の確認まで、実際の業務の流れに沿って学べます。' },
    { q: '買取保証とは何ですか？', a: '本部が査定額を確定した案件で利用できる保証の仕組みです。上限は保証買取価格の範囲内です。対象条件の詳細はご面談時にご説明します。' },
    { q: '解約はできますか？', a: 'はい。1か月前の申告で解約できます。違約金はなく、最低契約期間もありません。詳細は契約書に定めますので、ご契約前に必ずご確認ください。' },
    { q: '手数料はいくらですか？', a: '成約・買取にかかる手数料は、利益に対して 3% です。ダッシュボードで案件ごとの手数料の見込みを確認できる仕組みがあります。' },
  ];

  return (
    <div className="mx-auto max-w-xl space-y-6 py-6">
      <AttributionCapture />
      <div className="relative overflow-hidden rounded-2xl">
        <Image src="/hero-franchise.jpg" alt="" width={1200} height={480} className="h-40 w-full object-cover sm:h-48" priority />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-900/80 to-navy-700/30" />
        <div className="absolute inset-x-0 bottom-0 p-5 text-white">
          <h1 className="h-accent text-2xl font-black sm:text-3xl">買取加盟のご案内</h1>
          <p className="mt-1 text-sm text-white/85">BUYMO の買取加盟店として、買取ビジネスを始めませんか。</p>
        </div>
      </div>

      {/* 加盟中/申込中の状態 */}
      {app && app.status && app.status !== 'rejected' && app.status !== 'cancelled' ? (
        <div className="card space-y-2 p-6 text-center">
          <span className={`badge ${FRANCHISE_STATUS_CLS[app.status] ?? 'bg-slate-100 text-slate-600'}`}>
            {FRANCHISE_STATUS_LABEL[app.status] ?? app.status}
          </span>
          <p className="flex items-center justify-center gap-2 text-lg font-black">
            <Clock className="h-5 w-5 text-amber-500" /> お申し込みを受け付けました
          </p>
          <p className="text-sm text-slate-500">
            お支払い方法：{PAYMENT_METHOD_LABEL[app.payment_method as 'invoice' | 'card'] ?? app.payment_method}／
            請求総額：{formatYen(app.total ?? 0)}
          </p>
          <p className="text-xs text-slate-400">本部より請求・お手続きのご案内をします。今しばらくお待ちください。</p>
        </div>
      ) : (
        <>
          {/* 価格 */}
          <div className="card card-accent p-6 text-center">
            <p className="text-xs font-bold text-slate-500">買取加盟金（初回のみ）</p>
            <p className="text-4xl font-black text-navy-700">{formatYen(cfg.joiningFee)}</p>
            <p className="mt-1 text-xs text-slate-400">＋ 加盟後の月会費 {formatYen(cfg.membershipMonthlyFee)}（税込）</p>
          </div>

          {/* 費用 */}
          <div className="card card-accent p-6">
            <p className="h-accent font-black text-slate-700">費用</p>
            <dl className="mt-3 divide-y divide-slate-100 text-sm">
              <div className="flex items-baseline justify-between gap-3 py-2">
                <dt className="text-slate-600">買取加盟金</dt>
                <dd className="text-right"><span className="font-bold text-slate-800">{formatYen(cfg.joiningFee)}（税込）</span><br /><span className="text-xs text-slate-400">ご契約時にお支払いいただく初期費用です</span></dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-2">
                <dt className="text-slate-600">有料会員（月額）</dt>
                <dd className="text-right"><span className="font-bold text-slate-800">{formatYen(cfg.membershipMonthlyFee)}/月（税込）</span><br /><span className="text-xs text-slate-400">加盟店向け機能・サポートの利用料です</span></dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-2">
                <dt className="text-slate-600">成約・買取にかかる手数料</dt>
                <dd className="text-right"><span className="font-bold text-slate-800">利益に対して 3%</span><br /><span className="text-xs text-slate-400">案件ごとに発生します。ダッシュボードで案件ごとの手数料の見込みを確認できます</span></dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-2">
                <dt className="text-slate-600">その他の費用</dt>
                <dd className="text-right"><span className="font-bold text-slate-800">なし</span><br /><span className="text-xs text-slate-400">加盟に関する追加費用はありません。オプション機能や追加サービスを利用する場合は、契約前に書面でご案内します</span></dd>
              </div>
            </dl>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-slate-400">
              <li>上記以外に必要な費用が発生する場合は、契約前に書面でご案内します</li>
              <li>費用の改定がある場合は、事前に加盟店へ通知します</li>
            </ul>
          </div>

          {/* ベネフィット */}
          <div className="card card-accent p-6">
            <p className="h-accent font-black text-slate-700">加盟でできること</p>
            <ul className="mt-3 space-y-3">
              {benefits.map((b) => (
                <li key={b.t} className="flex gap-2.5">
                  <b.icon className="mt-0.5 h-5 w-5 shrink-0 text-gold-600" />
                  <div><p className="font-bold text-slate-800">{b.t}</p><p className="text-sm text-slate-500">{b.d}</p></div>
                </li>
              ))}
            </ul>
          </div>

          {/* 加盟の流れ */}
          <div className="card card-accent p-6">
            <p className="h-accent font-black text-slate-700">加盟の流れ</p>
            <ol className="mt-3 space-y-4">
              {steps.map((s, i) => (
                <li key={s.t} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-700 text-xs font-black text-white">{i + 1}</span>
                  <div><p className="font-bold text-slate-800">{s.t}</p><p className="text-sm text-slate-500">{s.d}</p></div>
                </li>
              ))}
            </ol>
          </div>

          {/* サポート内容 */}
          <div className="card card-accent p-6">
            <p className="h-accent font-black text-slate-700">サポート内容</p>
            <ul className="mt-3 space-y-3">
              {supports.map((s) => (
                <li key={s.t} className="flex gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
                  <div><p className="font-bold text-slate-800">{s.t}</p><p className="text-sm text-slate-500">{s.d}</p></div>
                </li>
              ))}
            </ul>
          </div>

          {/* よくある質問 */}
          <div className="card card-accent p-6">
            <p className="h-accent font-black text-slate-700">よくある質問</p>
            <div className="mt-3 space-y-4">
              {faqs.map((f) => (
                <div key={f.q}>
                  <p className="font-bold text-slate-800">Q. {f.q}</p>
                  <p className="mt-0.5 text-sm text-slate-500">A. {f.a}</p>
                </div>
              ))}
            </div>
          </div>

          {/* 参考：案件ごとの取引手数料 */}
          <div className="card card-accent p-6">
            <p className="h-accent font-black text-slate-700">参考：案件ごとの取引手数料</p>
            <p className="mt-2 text-sm text-slate-500">加盟費とは別に、案件ごとに発生する手数料です。</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-500">
              <li>エスクロー手数料：エスクロー利用時のみ・買い手のみ負担で{escrowFeeRuleLabel(escrowFeeRuleOf(cfg))}・税込（売り手は0円）</li>
              <li>ローン手数料：3.6%（下限 ¥11,000）</li>
              <li>名義変更代行：普通車 ¥49,800・軽 ¥39,800</li>
              <li>オークション出品料：¥10,000/台</li>
            </ul>
          </div>

          {/* LINE相談 */}
          <div className="card card-accent p-6 text-center">
            <p className="text-sm text-slate-500">加盟の流れや費用について、まずはLINEでご相談いただけます。</p>
            <a
              href="https://lin.ee/XgqhlBu"
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex rounded-lg bg-[#06C755] px-6 py-3 text-sm font-black text-white transition hover:opacity-90"
            >
              LINEで相談する
            </a>
          </div>

          {/* 申込フォーム（未ログイン時は登録への導線） */}
          {user ? (
            <div className="card cta-strong p-6">
              <p className="h-accent mb-4 font-black text-slate-700">加盟を申し込む</p>
              <FranchiseApplyForm
                joiningFee={cfg.joiningFee}
                surchargeRate={cfg.squareSurchargeRate}
                surchargePercentLabel={pct}
              />
            </div>
          ) : (
            <div className="card cta-strong space-y-3 p-6 text-center">
              <p className="h-accent font-black text-slate-700">加盟のお申し込みには登録が必要です</p>
              <p className="text-sm text-slate-500">まずはプロ登録（無料）または無料登録からお進みください。</p>
              <div className="flex flex-wrap justify-center gap-2">
                <Link href="/join" className="btn-accent inline-flex">プロ登録（無料）へ</Link>
                <Link href="/signup" className="btn-mustard inline-flex">無料登録</Link>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
