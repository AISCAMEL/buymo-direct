import Link from 'next/link';
import Image from 'next/image';
import type { Metadata } from 'next';
import { ShieldCheck, Lock, HandCoins, CheckCircle2, UserCheck, FileCheck2, Headphones } from 'lucide-react';
import { getPricingConfig } from '@/lib/settings';
import { escrowFeeRuleOf } from '@/lib/pricing-config';
import { buyerEscrowFee, escrowFeeRatePercent, ESCROW_FEE_EXAMPLES, ESCROW_FEE_ROUNDING_LABEL, escrowFeeCapReachedAt } from '@/lib/escrow-fee';
import { formatYen } from '@/lib/format';
import { SITE_BASE } from '@/lib/seo';

export const revalidate = 3600;
const BASE = SITE_BASE;

export const metadata: Metadata = {
  title: 'エスクロー決済とは｜安心の個人間・ダイレクト取引｜BUYMO ダイレクト',
  description: 'BUYMO ダイレクトのエスクロー決済は、代金を第三者が一時お預かりし、車両の受け渡しと名義変更が完了してから売主へ送金する仕組み。「お金を払ったのに車が来ない」「車を渡したのに入金されない」を防ぎます。',
  alternates: { canonical: `${BASE}/escrow` },
};

const STEPS = [
  { n: '1', title: '買主が代金をお預け', desc: '購入代金をBUYMO（第三者）が一時お預かり。この時点では売主にはまだ送金されません。', icon: Lock },
  { n: '2', title: '車両の引き渡し・確認', desc: '車両の受け渡しと、名義変更（移転登録）の手続きを進めます。買主が車両を確認します。', icon: FileCheck2 },
  { n: '3', title: '完了後に売主へ送金', desc: '受け渡し・名義変更の完了を確認してから、お預かりした代金を売主へお支払いします。', icon: HandCoins },
];

const SAFEGUARDS = [
  { title: '本人確認（KYC）', desc: '売主・買主の本人確認を実施。なりすまし・架空取引を防ぎます。', icon: UserCheck },
  { title: '車台番号の確認', desc: '車台番号（VIN）を確認し、車両の実在・同一性をチェックします。', icon: FileCheck2 },
  { title: 'トラブル時のサポート', desc: '受け渡し・入金でお困りの際は運営があいだに入り、解決をサポートします。', icon: Headphones },
];

const FAQ = [
  { q: 'エスクロー決済は必ず使わないといけませんか？', a: 'いいえ、任意です。通常はサイト内チャットで当事者どうしが直接取引でき、手数料は0円です。高額取引など安心して進めたい場合に、代金を第三者が一時保全するエスクロー決済（有料）をご利用いただけます。' },
  { q: 'いつ売主にお金が入りますか？', a: '車両の引き渡しと名義変更（移転登録）の完了を確認してから、売主へお支払いします。' },
  { q: '手数料はかかりますか？', a: '' }, // 回答は設定値から組み立てる（下の faqAnswer）
  { q: 'キャンセルはできますか？', a: '受け渡し前で双方の合意がある場合など、状況に応じて対応します。お預かりした代金は条件に従って返金されます。' },
];

export default async function EscrowPage() {
  const cfg = await getPricingConfig();
  const rule = escrowFeeRuleOf(cfg);
  const pct = escrowFeeRatePercent(rule);
  const capYen = formatYen(rule.cap);
  // 上限に達する売買代金（これ以上は上限で頭打ち）
  const capAt = escrowFeeCapReachedAt(rule);
  const examples = [...ESCROW_FEE_EXAMPLES.filter((p) => p < capAt), ...(capAt > 0 ? [capAt] : [])];
  const feeFaq = `通常のチャット取引（エスクローを使わない取引）は手数料0円です。エスクロー決済をご希望・ご選択いただいた場合のみ、買い手に売買代金の${pct}％（上限${capYen}・税込）のエスクロー手数料がかかります。売り手の負担は0円です（名義変更代行・ローン利用時は別途）。買取は手数料0円です。`;
  const faq = FAQ.map((f) => (f.q === '手数料はかかりますか？' ? { ...f, a: feeFaq } : f));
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
        <p className="mb-6 text-sm text-slate-500">エスクロー決済をご希望・ご選択いただいた取引にのみかかります。ご負担は買い手のみで、売り手は0円です。</p>
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-sm">
            <tbody className="divide-y divide-slate-100">
              <tr className="text-slate-600">
                <th scope="row" className="w-1/3 bg-slate-50 px-4 py-2.5 text-left font-bold">ご負担</th>
                <td className="px-4 py-2.5 font-black text-navy-800">買い手のみ（売り手は0円）</td>
              </tr>
              <tr className="text-slate-600">
                <th scope="row" className="bg-slate-50 px-4 py-2.5 text-left font-bold">手数料（税込）</th>
                <td className="px-4 py-2.5 font-black text-navy-800">売買代金の{pct}％（上限{capYen}）</td>
              </tr>
              <tr className="text-slate-600">
                <th scope="row" className="bg-slate-50 px-4 py-2.5 text-left font-bold">かかるとき</th>
                <td className="px-4 py-2.5">エスクロー決済を利用する取引のみ（利用しない取引は0円）</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-sm font-bold text-slate-600">計算の例（買い手のエスクロー手数料）</p>
        <div className="mt-2 overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-left text-slate-500">
                <th className="px-4 py-2.5 font-bold">売買代金</th>
                <th className="px-4 py-2.5 text-right font-bold">手数料（税込）</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {examples.map((p) => (
                <tr key={p} className="text-slate-600">
                  <td className="px-4 py-2.5 font-bold">{p / 10000}万円{p === capAt ? '以上' : ''}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-black text-navy-800">{formatYen(buyerEscrowFee(p, rule))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-400">※ 手数料は売買代金とは別に、買い手のお支払い内訳に表示します。{ESCROW_FEE_ROUNDING_LABEL}、最低手数料はありません。名義変更代行・ローンをご利用の場合は別途料金がかかります。通常のチャット取引（エスクローを使わない取引）は手数料0円です。</p>
      </section>

      {/* 比較 */}
      <section className="rounded-2xl bg-slate-50 p-6">
        <h2 className="mb-4 text-lg font-black text-navy-800">直接現金取引との違い</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-red-100 bg-white p-4">
            <p className="font-bold text-red-600">直接現金でのやり取り</p>
            <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
              <li>・入金・受け渡しのタイミングで不安が残る</li>
              <li>・トラブル時は当事者同士で解決するしかない</li>
              <li>・多額の現金の持ち運びリスク</li>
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
