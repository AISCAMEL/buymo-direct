import Link from 'next/link';
import type { Metadata } from 'next';
import { FileText, ClipboardCheck, Send, CheckCircle2, Car, UserCheck, Download, ArrowRight } from 'lucide-react';
import { SITE_BASE } from '@/lib/seo';
import { getPricingConfig } from '@/lib/settings';
import { titleServiceFee, titleServiceLabel, type TitleService } from '@/lib/title-service';
import { PurchaseRoles } from '@/components/PurchaseRoles';
import { formatYen } from '@/lib/format';

export const revalidate = 3600;
const BASE = SITE_BASE;

export const metadata: Metadata = {
  title: '名義変更代行｜面倒な移転登録をおまかせ｜BUYMO ダイレクト',
  description: '運輸支局での名義変更（移転登録）手続きをBUYMO ダイレクトが代行。エスクロー決済をご利用の取引では必須（買い手負担）。普通車は遠方前提の遠隔（出張封印・行政書士込み）が標準。車庫証明は原則お客様が取得して本部へ送付（代行は任意）。',
  alternates: { canonical: `${BASE}/transfer` },
};

const STEPS = [
  { n: '1', title: '必要書類のご案内', desc: '売主・買主それぞれに必要な書類を分かりやすくご案内します。', icon: FileText },
  { n: '2', title: '書類のご準備・提出', desc: '書類がそろったらBUYMOへ。内容を確認し、陸運局での手続きを代行します。', icon: ClipboardCheck },
  { n: '3', title: '名義変更（移転登録）', desc: '運輸支局・軽自動車検査協会で所有者・使用者の変更手続きを行います。', icon: Send },
  { n: '4', title: '完了のご連絡', desc: '新しい車検証をお届け。名義変更の完了をご連絡します。', icon: CheckCircle2 },
];

const DOCS_SELLER = [
  '車検証（原本）',
  '実印・印鑑証明書（発行後3か月以内）',
  '譲渡証明書（実印を押印）',
  '委任状（実印を押印）',
  '自賠責保険証明書',
  '住所変更がある場合は住民票など',
];
const DOCS_BUYER = [
  '印鑑証明書（発行後3か月以内）',
  '実印',
  '車庫証明（保管場所証明書）※原則お客様が取得し本部へ送付',
  '委任状（実印を押印）',
  'マイナンバー等の本人確認書類',
];

const FAQ = [
  { q: '自分で名義変更するのは大変ですか？', a: '陸運局へ平日に出向き、複数の書類を用意する必要があります。仕事の都合で行けない方や、書類に不安がある方は代行がおすすめです。' },
  { q: '軽自動車でも対応できますか？', a: 'はい。普通車（運輸支局）・軽自動車（軽自動車検査協会）どちらも対応します。' },
  { q: 'どれくらいの期間で完了しますか？', a: '書類がそろってから、通常1〜2週間程度が目安です（地域・混雑状況により前後します）。' },
  { q: '料金はいくらですか？', a: '' }, // 料金設定から組み立てる（下の faqWithPrice）
  { q: 'エスクロー決済を使うと名義変更代行は必須ですか？', a: 'はい。エスクロー決済をご利用の取引では、名義変更代行は外せない必須項目です（買い手負担）。名義変更の完了を確認してから売主へ送金するためです。エスクローを使わない取引では任意です。' },
  { q: '車庫証明も取ってもらえますか？', a: '' }, // 料金設定から組み立てる
];

const PRICE_ROWS: TitleService[] = ['remote', 'standard', 'kei'];

export default async function TransferPage() {
  const pricing = await getPricingConfig();
  const faq = FAQ.map((f) =>
    f.q === '料金はいくらですか？'
      ? { ...f, a: `名義変更代行の手数料（税込・買い手負担）は、普通車が遠方前提の遠隔（出張封印・行政書士込み）${formatYen(titleServiceFee('remote', pricing))}（標準）、近隣で出張封印が不要な場合は${formatYen(titleServiceFee('standard', pricing))}、軽自動車は${formatYen(titleServiceFee('kei', pricing))}です。` }
      : f.q === '車庫証明も取ってもらえますか？'
      ? { ...f, a: `車庫証明（自動車保管場所証明書）は、原則お客様ご自身で警察署にて取得し、BUYMO本部へ送付していただきます。ご自身で取得できない方だけ、車庫証明の取得代行（任意・${formatYen(pricing.garageProofFee)}）を追加できます。名義変更代行の料金には車庫証明の取得は含まれません。` }
      : f,
  );
  return (
    <div className="space-y-12">
      {/* ヒーロー */}
      <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-accent-600 to-accent-500 px-6 py-12 text-white">
        <p className="mb-2 flex items-center gap-1.5 text-sm font-bold text-green-100"><Car className="h-4 w-4" />名義変更代行</p>
        <h1 className="text-3xl font-black sm:text-4xl">名義変更（移転登録）の手続きを代行します</h1>
        <p className="mt-3 max-w-2xl text-green-50">
          運輸支局での<strong className="font-bold text-white">移転登録（所有者変更）</strong>手続きを、行政書士とBUYMO ダイレクトが代行します。
          エスクロー決済をご利用の取引では必須（買い手負担）です。書類のご用意と、車庫証明の取得・本部への送付はお客様に行っていただきます。
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/contact" className="rounded-xl bg-white px-6 py-2.5 text-sm font-black text-accent-600 transition hover:bg-green-50">相談する（無料）</Link>
          <Link href="/sell" className="rounded-xl border border-white/40 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-white/10">出品する</Link>
        </div>
      </section>

      {/* 流れ */}
      <section>
        <h2 className="mb-1 text-xl font-black text-navy-800">名義変更代行の流れ</h2>
        <p className="mb-6 text-sm text-slate-500">書類のご案内から完了のご連絡まで、しっかりサポートします。</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.n} className="card p-5">
                <div className="mb-3 flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-accent-500 text-sm font-black text-white">{s.n}</span>
                  <Icon className="h-5 w-5 text-accent-600" />
                </div>
                <h3 className="font-black text-navy-800">{s.title}</h3>
                <p className="mt-1 text-sm text-slate-500">{s.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 料金 */}
      <section>
        <h2 className="mb-1 text-xl font-black text-navy-800">名義変更代行の料金（税込・買い手負担）</h2>
        <p className="mb-4 text-sm text-slate-500">エスクロー決済をご利用の取引では必須です（外せません）。エスクローを使わない取引では任意です。</p>
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-sm">
            <tbody className="divide-y divide-slate-100">
              {PRICE_ROWS.map((s) => (
                <tr key={s} className="text-slate-600">
                  <th scope="row" className="bg-slate-50 px-4 py-2.5 text-left font-bold">{titleServiceLabel(s).replace('名義変更代行', '').replace(/^（|）$/g, '')}{s === 'remote' ? '【標準】' : ''}</th>
                  <td className="px-4 py-2.5 text-right font-black tabular-nums text-navy-800">{formatYen(titleServiceFee(s, pricing))}</td>
                </tr>
              ))}
              <tr className="text-slate-600">
                <th scope="row" className="bg-slate-50 px-4 py-2.5 text-left font-bold">車庫証明の取得代行（任意・取得できない方のみ）</th>
                <td className="px-4 py-2.5 text-right font-black tabular-nums text-navy-800">{formatYen(pricing.garageProofFee)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-400">※ 普通車は遠方での取引を前提に、出張封印・行政書士の手続きを含む遠隔を標準とします。買主と車両が同一地方（近隣）で出張封印が不要な場合は近隣の料金です。</p>
      </section>

      {/* 分担 */}
      <section>
        <h2 className="mb-4 text-xl font-black text-navy-800">お客様がやること／BUYMOがやること</h2>
        <PurchaseRoles pricing={pricing} />
      </section>

      {/* 必要書類 */}
      <section>
        <h2 className="mb-1 text-xl font-black text-navy-800">必要書類の目安</h2>
        <p className="mb-6 text-sm text-slate-500">普通車の一般的な例です。車種・状況により異なる場合があります（担当が個別にご案内します）。</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="mb-3 flex items-center gap-2 font-black text-navy-800"><UserCheck className="h-5 w-5 text-navy-500" />売主（今の所有者）</p>
            <ul className="space-y-1.5 text-sm text-slate-600">
              {DOCS_SELLER.map((d) => <li key={d} className="flex gap-1.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />{d}</li>)}
            </ul>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="mb-3 flex items-center gap-2 font-black text-navy-800"><UserCheck className="h-5 w-5 text-accent-600" />買主（新しい所有者）</p>
            <ul className="space-y-1.5 text-sm text-slate-600">
              {DOCS_BUYER.map((d) => <li key={d} className="flex gap-1.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />{d}</li>)}
            </ul>
          </div>
        </div>
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-700">
          ※ 軽自動車は必要書類が異なります（印鑑証明・車庫証明が不要な地域もあります）。詳しくはお問い合わせください。
        </p>
        <Link
          href="/documents/necessary"
          className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50 p-4 transition hover:bg-teal-100"
        >
          <span className="flex items-center gap-2 text-sm font-bold text-teal-800">
            <Download className="h-5 w-5 shrink-0" />
            売る方・買う方／普通車・軽ごとの必要書類と、記入用の様式ダウンロード
          </span>
          <ArrowRight className="h-5 w-5 shrink-0 text-teal-700" />
        </Link>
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
        <h2 className="text-lg font-black text-navy-800">名義変更のご相談は無料です</h2>
        <p className="mt-1 text-sm text-slate-500">必要書類のご案内から、手続き完了までサポートします。</p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <Link href="/contact" className="btn-primary px-6">相談する（無料）</Link>
          <Link href="/documents/necessary" className="btn-outline px-6">必要書類・様式を見る</Link>
          <Link href="/escrow" className="btn-outline px-6">エスクロー決済について</Link>
        </div>
      </section>
    </div>
  );
}
