import Link from 'next/link';
import Image from 'next/image';
import type { Metadata } from 'next';
import { ShieldCheck, Lock, HandCoins, CheckCircle2, UserCheck, FileCheck2, Headphones, AlertTriangle, Camera } from 'lucide-react';
import { getPricingConfig } from '@/lib/settings';
import { escrowFeeRuleOf } from '@/lib/pricing-config';
import { buyerEscrowFee, sellerEscrowFee, regularEscrowFeePerParty, escrowFeeRuleLabel, escrowFeeTierRangeLabel, isEscrowFeeCampaignActive, campaignEndLabel, ESCROW_FEE_EXAMPLES } from '@/lib/escrow-fee';
import { titleServiceFee } from '@/lib/title-service';
import { EscrowFlowChart, ImportantNotices, DirectDealFlow, ChatAndVisitGuide, ConsumptionTaxGuide } from '@/components/escrow/EscrowGuideSections';
import { PurchaseRoles } from '@/components/PurchaseRoles';
import { formatYen } from '@/lib/format';
import { SITE_BASE } from '@/lib/seo';

export const revalidate = 300; // キャンペーン終了（日付）を早く反映するため短め
const BASE = SITE_BASE;

export const metadata: Metadata = {
  title: 'エスクロー決済とは｜安心の個人間・ダイレクト取引｜BUYMO ダイレクト',
  description: 'BUYMO ダイレクトのエスクロー決済は、代金を第三者が一時お預かりし、車両の受け渡しと名義変更が完了してから売主へ送金する仕組み。「お金を払ったのに車が来ない」「車を渡したのに入金されない」を防ぎます。',
  alternates: { canonical: `${BASE}/escrow` },
};

const STEPS = [
  { n: '1', title: '買主が代金をお預け', desc: '購入代金をBUYMO（第三者）が一時お預かり。この時点では売主にはまだ送金されません。', icon: Lock },
  { n: '2', title: '車両の引き渡し・確認', desc: '車両の受け渡しと、名義変更（移転登録）の手続きを進めます。買主は実車を掲載写真・説明と照合し、説明どおりなら「受け取り確認」を行います。', icon: FileCheck2 },
  { n: '3', title: '完了後に売主へ送金', desc: '受け渡し（受け取り確認）と名義変更の両方の完了を確認してから、お預かりした代金を売主へお支払いします。どちらか一方だけでは送金しません。', icon: HandCoins },
];

const SAFEGUARDS = [
  { title: '本人確認（KYC）', desc: '売主・買主の本人確認を実施。なりすまし・架空取引を防ぎます。', icon: UserCheck },
  { title: '車台番号の確認', desc: '車台番号（VIN）を確認し、車両の実在・同一性をチェックします。', icon: FileCheck2 },
  { title: 'トラブル時のサポート', desc: '受け取り確認の前に説明と違う点があれば、運営が双方から事情を聞いて事実を確認し、あいだに入って調整します。', icon: Headphones },
];

const FAQ = [
  { q: 'エスクロー決済は必ず使わないといけませんか？', a: 'いいえ、任意です。通常はサイト内チャットで当事者どうしが直接取引でき、手数料は0円です（直接取引0円）。直接取引0円では運営は代金を預からないため、送金保留や返金の調整はありません。高額取引など安心して進めたい場合に、代金を第三者が一時保全するエスクロー決済（有料）をご利用いただけます。' },
  { q: 'いつ売主にお金が入りますか？', a: '車両の受け渡し（買主の受け取り確認）と名義変更（移転登録）の両方の完了を確認してから、売主へお支払いします。どちらか一方だけでは送金しません。' },
  { q: '手数料はかかりますか？', a: '' }, // 回答は設定値から組み立てる（下の faqAnswer）
  { q: 'キャンセルはできますか？', a: '受け渡し前で双方の合意がある場合など、状況に応じて対応します。受け取り確認の前に車両が説明と違う場合は、送金を保留したうえで双方と協議します。受け取り確認・送金後は、不具合を理由とするキャンセル・返金の対象には原則なりません（売り手が隠していた場合の例外あり）。詳しくはキャンセルポリシーをご覧ください。' },
  { q: 'エスクローを使うと、手続きは全部BUYMOがやってくれますか？', a: '' }, // 回答は設定値から組み立てる
];

// 車を受け取った後のトラブルの線引き（段階ごと）。利用規約 第8条の2〜第8条の5・キャンセルポリシー 第5条〜第8条と同じ内容。
const STAGES: { key: string; label: string; money: string; summary: string; points: string[]; note?: string }[] = [
  {
    key: 'before-delivery',
    label: '① 受け渡し前',
    money: '運営が預かり中（売り手へは未送金）',
    summary: '掲載内容と写真で、車の状態を正確に共有する段階です。',
    points: [
      '売り手：傷・へこみ・内装・タイヤ・警告灯・走行距離・付属品などを、写真と説明で正確に記録・掲載します。',
      '買い手：掲載写真・説明を確認し、気になる点は購入前・受け渡し前にチャットで質問します。',
    ],
  },
  {
    key: 'before-confirm',
    label: '② 受け取り確認前',
    money: '運営が預かり中（確認が終わるまで送金を保留できます）',
    summary: '受け渡し時に、実車が掲載内容・事前の説明どおりかを確かめる段階です。',
    points: [
      '車両の状態・装備・走行距離・修復歴などが掲載内容や事前の説明と違う場合、買い手は受け取り確認をせず、写真を撮って速やかに運営へ連絡してください。',
      '運営が買い手・売り手の双方から事情を聞き、掲載内容・写真・チャットのやり取りなどの記録をもとに事実を確認し、あいだに入って調整します。',
      '確認が終わるまでは、売り手への送金を保留できます。',
      '調整の結果として、状態の是正・修理対応・代金の調整・取引の取りやめや返金などを協議する場合があります。',
    ],
    note: '協議の結果は、事実確認の内容と双方の協議によって決まります。特定の結果（修理・減額・返金など）を一律にお約束するものではありません。',
  },
  {
    key: 'after-payout',
    label: '③ 受け取り確認・送金後',
    money: '売り手へ送金済み（運営は代金を預かっていません）',
    summary: '受け取り確認は「説明どおりの車両を受け取った」ことの確認です。',
    points: [
      '受け取り確認を行い、売り手への送金が完了した後に生じた不具合・故障・消耗・経年劣化などは、原則として買い手の負担です。',
      '例外：売り手が知りながら隠していた不具合・事故歴・修復歴や、走行距離などに関する虚偽の説明・重要な事実の不告知が確認できた場合は、売り手の責任となります。',
      'その場合、買い手は根拠となる記録（写真・整備工場の所見・やり取りなど）を添えて運営へ連絡してください。運営が双方の協議を支援します。',
      '受け取り確認の後でも、送金前にこうした事実が分かった場合は、すぐに運営へ連絡してください。確認の間、送金を保留できる場合があります。',
    ],
    note: '送金後は運営が代金を預かっていないため、運営からの返金をお約束するものではありません。解決は売り手・買い手の協議によります。',
  },
  {
    key: 'title',
    label: '④ 名義変更・書類不備',
    money: '名義変更が完了するまで、売り手へは送金しません',
    summary: '名義変更（移転登録）は運営が対応し、完了まで確認・ご案内します。',
    points: [
      '必要書類の不足や記載不備がある場合は、運営から売り手・買い手に再提出やご協力をお願いします。',
      '売り手・買い手は、運営の案内に従って必要書類をご用意・ご返送ください。',
      '受け取り確認が済んでいても、名義変更が完了するまでは売り手へ送金しません。',
    ],
  },
  {
    key: 'direct',
    label: '⑤ 直接取引0円（エスクローなし）',
    money: '運営は代金を預かりません',
    summary: 'エスクローを使わず、当事者どうしで代金をやり取りする取引です（手数料0円）。',
    points: [
      '代金の預かり・送金保留・預かり金を原資とする返金調整など、エスクローを前提とした保護は適用されません。',
      '代金の支払い・受け取りや、受け渡し後のトラブルは、原則として当事者間で解決していただきます。',
      '代金を保全したい場合は、エスクロー決済のご利用をご検討ください。',
    ],
  },
];

const RECORD_CHECKS = {
  seller: ['傷・へこみ（場所がわかる写真）', '内装（シート・天井・ハンドルなど）', 'タイヤ（溝・ひび）', 'エンジン始動時の警告灯', '走行距離（メーター）', '付属品（スペアキー・取扱説明書・整備記録簿など）', '修復歴・不具合の有無と内容（説明文）'],
  buyer: ['傷・へこみ・内装を掲載写真と見比べる', '装備・付属品がそろっているか', '走行距離が説明どおりか', 'エンジンをかけて警告灯が点いていないか', '鍵（スペアキーを含む）', '名義変更に必要な書類'],
};

export default async function EscrowPage() {
  const cfg = await getPricingConfig();
  const rule = escrowFeeRuleOf(cfg);
  const now = new Date();
  const campaignOn = isEscrowFeeCampaignActive(rule, now);
  const campaignEnd = campaignEndLabel(rule.campaign);
  // 「通常◯円→キャンペーン◯円」の表示（キャンペーン中のみ）
  const feeCell = (fee: number, regular: number) =>
    campaignOn && fee !== regular ? (
      <><span className="mr-1 text-xs font-normal text-slate-400 line-through">通常{formatYen(regular)}</span>{formatYen(fee)}</>
    ) : formatYen(fee);
  const lastMax = rule.tiers.length > 1 ? rule.tiers[rule.tiers.length - 2].max : null;
  const exampleLabel = (p: number) => {
    const man = `${(p / 10000).toLocaleString('ja-JP')}万円`;
    if (lastMax !== null && p > lastMax) return `${man}（${(lastMax / 10000).toLocaleString('ja-JP')}万円超）`;
    return rule.tiers.some((t) => t.max === p) ? `${man}ちょうど` : man;
  };
  const feeFaq = `通常のチャット取引（エスクローを使わない取引）は手数料0円です。エスクロー決済をご希望・ご選択いただいた場合のみ、買い手・売り手の双方から同額（税込）のエスクロー手数料をいただきます：${escrowFeeRuleLabel(rule)}（100万円・200万円・400万円ちょうどは下の区分）。売り手の分は売主への送金額から差し引きます。あわせて名義変更代行（必須・買い手負担）がかかります。買取は手数料0円です。`;
  const rolesFaq = `いいえ、すべてではありません。BUYMOが行うのは代金のお預かりと送金、名義変更代行（必須・買い手負担）です。車庫証明は原則お客様ご自身で取得し本部へ送付していただきます（取得できない方のみ代行・任意${formatYen(cfg.garageProofFee)}）。名義変更に必要な書類のご用意・ご返送、任意保険の手配もお客様です。`;
  const faq = FAQ.map((f) => (f.q === '手数料はかかりますか？' ? { ...f, a: feeFaq } : f.q.startsWith('エスクローを使うと') ? { ...f, a: rolesFaq } : f));
  return (
    <div className="space-y-12">
      {/* ヒーロー */}
      <section className="relative overflow-hidden rounded-2xl px-6 py-12 text-white">
        <Image src="/hero-escrow.jpg" alt="" fill priority sizes="100vw" className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-br from-navy-900/95 to-navy-700/85" />
        <div className="relative">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-bold text-mint-200"><ShieldCheck className="h-4 w-4" />安心の決済</p>
          <h1 className="text-3xl font-black sm:text-4xl">エスクロー決済で、はじめての個人間取引も安心</h1>
          <p className="mt-3 max-w-2xl text-white/85">
            代金を第三者（BUYMO）が一時お預かりし、<strong className="font-bold text-white">車両の受け渡しと名義変更が完了してから</strong>売主へ送金する仕組みです。
            「お金を払ったのに車が来ない」「車を渡したのに入金されない」を防ぎます。
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/listings" className="btn-accent px-6">車を探す</Link>
            <Link href="/sell" className="rounded-xl border border-white/40 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-white/10">出品する</Link>
          </div>
        </div>
      </section>

      {/* 仕組み3ステップ */}
      <section>
        <h2 className="mb-1 text-xl font-black text-navy-800">エスクロー決済の流れ</h2>
        <p className="mb-6 text-sm text-slate-500">お金の動きを「見える化」して、双方が安心して取引できます。</p>
        <div className="grid gap-4 sm:grid-cols-3">
          {STEPS.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.n} className="card relative p-5">
                <div className="mb-3 flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-navy-500 text-sm font-black text-white">{s.n}</span>
                  <Icon className="h-5 w-5 text-navy-500" />
                </div>
                <h3 className="font-black text-navy-800">{s.title}</h3>
                <p className="mt-1 text-sm text-slate-500">{s.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      <ImportantNotices />

      <EscrowFlowChart />

      {/* 安心の仕組み */}
      <section>
        <h2 className="mb-6 text-xl font-black text-navy-800">安心を支える3つの仕組み</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {SAFEGUARDS.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.title} className="rounded-2xl border border-slate-200 bg-white p-5">
                <Icon className="mb-2 h-6 w-6 text-accent-600" />
                <h3 className="font-bold text-navy-800">{s.title}</h3>
                <p className="mt-1 text-sm text-slate-500">{s.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 手数料 */}
      <section>
        <h2 className="mb-1 text-xl font-black text-navy-800">エスクロー手数料</h2>
        <p className="mb-4 text-sm text-slate-500">エスクロー決済をご希望・ご選択いただいた取引にのみかかります。<strong className="text-navy-800">買い手・売り手の双方から同額（税込）</strong>をいただきます。売り手の分は売主への送金額から差し引きます。</p>
        {campaignOn && (
          <div className="mb-4 rounded-xl border-2 border-rose-200 bg-rose-50 p-4" data-testid="escrow-campaign">
            <p className="font-black text-rose-700">{rule.campaign!.name}：エスクロー手数料が半額（{campaignEnd}まで）</p>
            <p className="mt-1 text-xs text-rose-700">日本時間で{campaignEnd}中にエスクロー取引を始めた場合が対象です。翌日以降は通常料金に戻ります。名義変更代行・車庫証明代行は通常料金です。</p>
          </div>
        )}
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-sm" data-testid="escrow-fee-table">
            <thead>
              <tr className="bg-slate-50 text-left text-slate-500">
                <th className="px-4 py-2.5 font-bold">車両価格</th>
                <th className="px-4 py-2.5 text-right font-bold">買い手（税込）{campaignOn && <span className="block text-[10px] font-normal text-rose-600">キャンペーン（{campaignEnd}まで）</span>}</th>
                <th className="px-4 py-2.5 text-right font-bold">売り手（税込）{campaignOn && <span className="block text-[10px] font-normal text-rose-600">キャンペーン（{campaignEnd}まで）</span>}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rule.tiers.map((t, i) => {
                const fee = campaignOn ? rule.campaign!.tiers[i].fee : t.fee;
                return (
                  <tr key={i} className="text-slate-600">
                    <td className="px-4 py-2.5 font-bold">{escrowFeeTierRangeLabel(rule, i)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-black text-navy-800">{feeCell(fee, t.fee)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-black text-navy-800">{feeCell(fee, t.fee)}</td>
                  </tr>
                );
              })}
              <tr className="text-slate-600">
                <td className="px-4 py-2.5 font-bold">エスクローを利用しない取引（直接取引0円）</td>
                <td className="px-4 py-2.5 text-right font-black text-navy-800">0円</td>
                <td className="px-4 py-2.5 text-right font-black text-navy-800">0円</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-400">※ 100万円・200万円・400万円ちょうどは、それぞれ下の区分（例：100万円ちょうどは各{formatYen(buyerEscrowFee(1_000_000, rule, true, now))}）です。{campaignOn && `通常料金：${escrowFeeRuleLabel({ ...rule, campaign: null })}。`}</p>
        <p className="mt-4 text-sm font-bold text-slate-600">計算の例</p>
        <div className="mt-2 overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-sm" data-testid="escrow-fee-examples">
            <thead>
              <tr className="bg-slate-50 text-left text-slate-500">
                <th className="px-4 py-2.5 font-bold">車両価格</th>
                <th className="px-4 py-2.5 text-right font-bold">買い手</th>
                <th className="px-4 py-2.5 text-right font-bold">売り手</th>
                <th className="px-4 py-2.5 text-right font-bold">売り手の手取り</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ESCROW_FEE_EXAMPLES.map((p) => (
                <tr key={p} className="text-slate-600">
                  <td className="px-4 py-2.5 font-bold">{exampleLabel(p)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-black text-navy-800">{feeCell(buyerEscrowFee(p, rule, true, now), regularEscrowFeePerParty(p, rule))}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-black text-navy-800">{feeCell(sellerEscrowFee(p, rule, true, false, now), regularEscrowFeePerParty(p, rule))}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">{campaignOn && <span className="mr-1 text-xs text-slate-400 line-through">通常{formatYen(p - regularEscrowFeePerParty(p, rule))}</span>}{formatYen(p - sellerEscrowFee(p, rule, true, false, now))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-400">※ 買い手の手数料は売買代金とは別に、買い手のお支払い内訳に表示します。売り手の手数料は送金額から差し引きます（個人間の取引）。加盟店が出品する車の売り手側（加盟店）の扱いは加盟店契約によります（買い手側は上の表のとおり）。通常のチャット取引（エスクローを使わない取引）は手数料0円です。</p>
      </section>

      {/* 名義変更代行（エスクロー利用時は必須） */}
      <section>
        <h2 className="mb-1 text-xl font-black text-navy-800">名義変更代行（エスクロー利用時は必須）</h2>
        <p className="mb-4 text-sm text-slate-500">エスクロー決済を利用する取引では、名義変更の完了を確認してから送金するため、名義変更代行は外せない必須項目です（買い手負担・税込）。</p>
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-sm" data-testid="title-service-table">
            <tbody className="divide-y divide-slate-100">
              <tr className="text-slate-600"><th scope="row" className="w-2/3 bg-slate-50 px-4 py-2.5 text-left font-bold">普通車・遠隔（出張封印・行政書士込み）【標準】</th><td className="px-4 py-2.5 text-right font-black tabular-nums text-navy-800">{formatYen(titleServiceFee('remote', cfg))}</td></tr>
              <tr className="text-slate-600"><th scope="row" className="bg-slate-50 px-4 py-2.5 text-left font-bold">普通車・近隣で出張封印が不要な場合</th><td className="px-4 py-2.5 text-right font-black tabular-nums text-navy-800">{formatYen(titleServiceFee('standard', cfg))}</td></tr>
              <tr className="text-slate-600"><th scope="row" className="bg-slate-50 px-4 py-2.5 text-left font-bold">軽自動車</th><td className="px-4 py-2.5 text-right font-black tabular-nums text-navy-800">{formatYen(titleServiceFee('kei', cfg))}</td></tr>
              <tr className="text-slate-600"><th scope="row" className="bg-slate-50 px-4 py-2.5 text-left font-bold">車庫証明の取得代行（任意・ご自身で取得できない方のみ）</th><td className="px-4 py-2.5 text-right font-black tabular-nums text-navy-800">{formatYen(cfg.garageProofFee)}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-400">※ 車庫証明は原則お客様が取得して本部へ送付してください。名義変更代行の料金に車庫証明の取得は含まれません。</p>
      </section>

      <ConsumptionTaxGuide />

      <ChatAndVisitGuide />

      {/* 分担 */}
      <section>
        <h2 className="mb-4 text-xl font-black text-navy-800">お客様がやること／BUYMOがやること</h2>
        <PurchaseRoles pricing={cfg} />
      </section>

      {/* 車を受け取った後のトラブルの線引き */}
      <section id="trouble" data-testid="escrow-trouble">
        <h2 className="mb-1 text-xl font-black text-navy-800">車を受け取った後のトラブルの線引き</h2>
        <p className="mb-4 text-sm text-slate-500">取引の段階ごとに、代金の状態と、売り手・買い手・運営（BUYMO）の対応をまとめました。</p>
        <div className="mb-4 rounded-xl border-2 border-navy-200 bg-navy-50 p-4">
          <p className="flex items-center gap-1.5 font-black text-navy-800"><HandCoins className="h-5 w-5 shrink-0 text-navy-500" />売り手への送金は「受け渡し完了」と「名義変更完了」の両方を確認してから</p>
          <p className="mt-1 text-sm text-slate-600">代金は、車両の受け渡し完了（買い手の受け取り確認）と名義変更完了の両方を運営が確認した後に、売り手へ送金します。どちらか一方だけでは送金しません。</p>
        </div>
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-sm" data-testid="escrow-trouble-table">
            <thead>
              <tr className="bg-slate-50 text-left text-slate-500">
                <th className="px-4 py-2.5 font-bold">段階</th>
                <th className="px-4 py-2.5 font-bold">代金の状態</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {STAGES.map((st) => (
                <tr key={st.key} className="text-slate-600">
                  <td className="whitespace-nowrap px-4 py-2.5 align-top font-bold text-navy-800"><a href={`#stage-${st.key}`} className="hover:underline">{st.label}</a></td>
                  <td className="px-4 py-2.5">{st.money}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 space-y-3">
          {STAGES.map((st) => (
            <div key={st.key} id={`stage-${st.key}`} className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="font-black text-navy-800">{st.label}</h3>
              <p className="mt-0.5 text-xs font-bold text-accent-600">代金：{st.money}</p>
              <p className="mt-2 text-sm text-slate-600">{st.summary}</p>
              <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
                {st.points.map((pt) => (
                  <li key={pt} className="flex gap-1.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />{pt}</li>
                ))}
              </ul>
              {st.note && (
                <p className="mt-3 flex gap-1.5 rounded-lg bg-amber-50 p-3 text-xs text-amber-800"><AlertTriangle className="h-4 w-4 shrink-0" />{st.note}</p>
              )}
            </div>
          ))}
        </div>

        <h3 className="mb-1 mt-6 flex items-center gap-1.5 font-black text-navy-800"><Camera className="h-5 w-5 text-navy-500" />写真と状態の記録が、トラブルを防ぐいちばんの手段です</h3>
        <p className="mb-3 text-sm text-slate-500">事実確認は、掲載内容・写真・チャットのやり取りなどの記録をもとに行います。</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="font-bold text-navy-800">売り手：出品時に写真と説明で正確に記録</p>
            <ul className="mt-2 space-y-1 text-sm text-slate-600">
              {RECORD_CHECKS.seller.map((c) => <li key={c}>・{c}</li>)}
            </ul>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="font-bold text-navy-800">買い手：受け渡し時に実車と掲載写真・説明を照合</p>
            <ul className="mt-2 space-y-1 text-sm text-slate-600">
              {RECORD_CHECKS.buyer.map((c) => <li key={c}>・{c}</li>)}
            </ul>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">※ 受け取り確認は、原則として「説明どおりの車両を受け取った」ことの確認です。気になる点がある場合は、受け取り確認の前に写真を撮って運営へご連絡ください。詳しくは<Link href="/terms" className="text-accent-600 underline">利用規約</Link>・<Link href="/cancellation" className="text-accent-600 underline">キャンセルポリシー</Link>・<Link href="/claims" className="text-accent-600 underline">クレーム・返品対応ポリシー</Link>をご覧ください。</p>
      </section>

      <DirectDealFlow />

      {/* 比較 */}
      <section className="rounded-2xl bg-slate-50 p-6">
        <h2 className="mb-4 text-lg font-black text-navy-800">直接取引0円（エスクローなし）との違い</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-red-100 bg-white p-4">
            <p className="font-bold text-red-600">直接取引0円（当事者どうしで直接やり取り）</p>
            <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
              <li>・入金・受け渡しのタイミングで不安が残る</li>
              <li>・トラブル時は当事者同士で解決するしかない</li>
              <li>・多額の現金の持ち運びリスク</li>
              <li>・運営は代金を預からないため、送金保留・返金の調整はできない</li>
            </ul>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-white p-4">
            <p className="font-bold text-emerald-700">BUYMO エスクロー決済</p>
            <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
              <li className="flex gap-1.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />代金は完了までBUYMOが保管</li>
              <li className="flex gap-1.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />受け渡し・名義変更の確認後に送金</li>
              <li className="flex gap-1.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />トラブル時は運営がサポート</li>
            </ul>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section>
        <h2 className="mb-4 text-xl font-black text-navy-800">よくあるご質問</h2>
        <div className="space-y-3">
          {faq.map((f) => (
            <details key={f.q} className="group rounded-xl border border-slate-200 bg-white p-4">
              <summary className="cursor-pointer list-none font-bold text-navy-800 marker:hidden">
                <span className="text-accent-600">Q. </span>{f.q}
              </summary>
              <p className="mt-2 text-sm text-slate-600">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="rounded-2xl bg-navy-50 p-6 text-center">
        <h2 className="text-lg font-black text-navy-800">安心の取引で、愛車を売買しませんか？</h2>
        <p className="mt-1 text-sm text-slate-500">出品は無料。売れなくても買取保証つきで安心です。</p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <Link href="/sell" className="btn-primary px-6">出品する</Link>
          <Link href="/listings" className="btn-outline px-6">車を探す</Link>
        </div>
      </section>
    </div>
  );
}
