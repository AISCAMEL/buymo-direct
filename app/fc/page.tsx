import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, BookOpen, Car, ClipboardCheck, Gavel, Handshake, Lock, MessageCircle, Phone, Sparkles, Users, BadgeCheck, CalendarCheck } from 'lucide-react';
import { MockNotice } from '@/components/MockNotice';
import { ShopClassBadge } from '@/components/ShopClassBadge';
import { PHONE_DISPLAY, PHONE_TEL, PHONE_HOURS, LINE_URL } from '@/lib/contact';
import { SHOP_TAB_LABEL, shopTabHref } from '@/lib/shop-tabs';

// BUYMO加盟店募集LP（第1段階のモック）。本番の URL 案は fc.buymo.me（DNS が必要なため、まずは /fc）。
// 加盟金・月会費などの金額は載せない（説明会・資料・個別のご案内で伝える方針）。
// 掲載店募集（/for-shops）とは入口・文言を分ける。申込フォームは見た目だけ（送信しない）。
export const dynamic = 'force-static';
export const metadata = {
  title: 'BUYMO加盟店募集｜BUYMOの看板で、車の買取を始める',
  description: '車業界がはじめての方も、BUYMOの研修と仕組みで車の買取を始められます。加盟店には買取案件のご紹介や優先表示などの特典があります。まずは無料の説明会へ。',
  robots: { index: false, follow: false },
};

const FOR_WHOM = [
  '副業から、車の買取を始めてみたい',
  '車は好き。でも査定や相場の知識はまだない',
  'いずれは独立して、自分のお店を持ちたい',
  '店舗を構えずに、出張で買取をしたい',
];

const BENEFITS = [
  { icon: BookOpen, title: '研修', body: '査定・商談・手続きまで、研修と動画で一から学べます。開業後もいつでも見返せます。' },
  { icon: Handshake, title: '買取案件のご紹介', body: 'BUYMOに届いた車の買取の相談を、エリアに応じて加盟店にご紹介します。' },
  { icon: Sparkles, title: '優先表示・加盟店バッジ', body: '加盟店の在庫と店舗ページは、BUYMO Directで優先して表示され、BUYMO加盟店のバッジが付きます。' },
  { icon: ClipboardCheck, title: '査定の相談', body: '金額に迷ったときは、BUYMOの担当者に確認しながら進められます。' },
  { icon: Gavel, title: '売り先', body: '業者オークションへの出品のサポートと、BUYMO Directでの直接販売の2つの売り先があります。' },
  { icon: Users, title: '加盟店どうしのつながり', body: '加盟店の仲間とBUYMOの担当者に、いつでも相談できます。' },
];

const FLOW = ['資料請求・セミナー', 'メールでご案内', '担当者と個別相談', '加盟申込', '書類の送付', '加盟審査', '契約', '研修', '開始'];

const FAQ = [
  { q: '加盟金や月々の費用はいくらですか？', a: '費用は、無料説明会と資料でくわしくご説明します。' },
  { q: '車の知識がなくても始められますか？', a: '研修で査定・商談・手続きを学べます。迷ったときは担当者に確認しながら進められます。' },
  { q: '副業でもできますか？', a: 'はい。出張査定やオンライン査定は、空いた時間に対応できます。' },
  { q: 'すでに中古車販売店・買取店を営んでいます。', a: 'お店の在庫を載せたいだけの場合は「BUYMO Direct 掲載店」という別の窓口があります。加盟店としてBUYMOの看板で買取をされたい場合は、こちらの説明会へどうぞ。' },
];

export default function FranchiseLpPage() {
  return (
    <div className="-mx-4 -mt-6">
      <div className="mx-auto max-w-5xl px-4 pt-4">
        <MockNotice>説明会の申込フォームは見た目の確認用で、送信はできません。加盟金・月会費などの金額は、このページには載せない方針です。</MockNotice>
        {/* 種別の切り替え（掲載店募集ページのタブと同じ並び） */}
        <nav aria-label="お店の種別" className="mt-4 grid grid-cols-2 gap-2" data-type-switch>
          <Link href={shopTabHref('listing')} data-tab-link="listing" className="flex min-w-0 flex-col items-center gap-0.5 rounded-2xl border-2 border-navy-200 bg-white px-2 py-3 text-center text-navy-800 hover:border-navy-400">
            <span className="text-[15px] font-black leading-tight sm:text-lg">{SHOP_TAB_LABEL.listing.name}</span>
            <span className="text-[11px] font-bold text-slate-500 sm:text-xs">{SHOP_TAB_LABEL.listing.sub}</span>
          </Link>
          <span aria-current="page" className="flex min-w-0 flex-col items-center gap-0.5 rounded-2xl border-2 border-navy-800 bg-navy-800 px-2 py-3 text-center text-white">
            <span className="text-[15px] font-black leading-tight sm:text-lg">{SHOP_TAB_LABEL.franchise.name}</span>
            <span className="text-[11px] font-bold text-white/80 sm:text-xs">このページ（くわしい説明）</span>
          </span>
        </nav>
        <p className="mt-2 text-xs text-slate-500">
          掲載店と加盟店の違いを並べて見る：<Link href={shopTabHref('franchise')} className="font-bold text-navy-600 underline">掲載店募集ページの「BUYMO加盟店」タブ</Link>
        </p>
      </div>

      {/* ヒーロー */}
      <section className="relative mt-4 overflow-hidden bg-navy-800 text-white">
        <Image src="/images/buymo/dealer-atmosphere.webp" alt="" fill priority className="object-cover opacity-30" sizes="100vw" />
        <div className="relative mx-auto flex max-w-5xl flex-col gap-4 px-5 py-16 sm:py-24">
          <p className="text-xs font-black tracking-widest text-gold-500 sm:text-sm">BUYMO加盟店募集｜車の買取フランチャイズ</p>
          <h1 className="text-3xl font-black leading-tight sm:text-5xl">BUYMOの看板で、<br />車の買取を始める。</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
            車業界がはじめてでも、研修と仕組みで車の買取を始められます。
            加盟店には、BUYMOに届いた買取の相談のご紹介や、BUYMO Directでの優先表示などの特典があります。
          </p>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center">
            <a href="#apply" className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gold-500 px-6 py-4 text-base font-black text-[#2E2408] hover:opacity-90">
              無料説明会に申し込む <ArrowRight className="h-5 w-5" />
            </a>
            <span className="text-center text-xs text-white/80 sm:text-left sm:text-sm">参加無料・オンライン・顔出し不要</span>
          </div>
        </div>
      </section>

      <div className="mx-auto flex max-w-5xl flex-col gap-14 px-5 py-14">
        <section aria-labelledby="whom" className="flex flex-col gap-5">
          <h2 id="whom" className="text-2xl font-black text-navy-800 sm:text-3xl">こんな方に向いています</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {FOR_WHOM.map((p) => (
              <li key={p} className="card px-5 py-4 font-bold text-navy-800">{p}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="benefits" className="flex flex-col gap-5">
          <h2 id="benefits" className="text-2xl font-black text-navy-800 sm:text-3xl">BUYMO加盟店の特典</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {BENEFITS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="card flex flex-col gap-2 p-5">
                <Icon className="h-6 w-6 text-accent-600" aria-hidden />
                <p className="font-black text-navy-800">{title}</p>
                <p className="text-sm leading-relaxed text-slate-600">{body}</p>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-gold-50 p-4 text-sm text-slate-700">
            <BadgeCheck className="h-5 w-5 text-gold-600" aria-hidden />
            加盟店の在庫と店舗ページには <ShopClassBadge cls="franchise" size="sm" /> が付きます。
          </div>
        </section>

        <section aria-labelledby="work" className="flex flex-col gap-5">
          <h2 id="work" className="text-2xl font-black text-navy-800 sm:text-3xl">加盟店の仕事</h2>
          <ol className="grid gap-3 sm:grid-cols-4">
            {[
              { icon: Car, t: '相談を受ける', b: 'ご紹介の案件や地域のお客様から' },
              { icon: ClipboardCheck, t: '査定する', b: '出張査定・写真でのオンライン査定' },
              { icon: Handshake, t: '買い取る', b: '金額にご納得いただけたら成約' },
              { icon: Gavel, t: '売る', b: 'オークションかBUYMO Directで' },
            ].map(({ icon: Icon, t, b }, i) => (
              <li key={t} className="card flex flex-col gap-1 p-4">
                <span className="text-xs font-black text-accent-600">{i + 1}</span>
                <Icon className="h-6 w-6 text-navy-500" aria-hidden />
                <p className="font-black text-navy-800">{t}</p>
                <p className="text-sm text-slate-600">{b}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="flow" className="flex flex-col gap-5">
          <h2 id="flow" className="text-2xl font-black text-navy-800 sm:text-3xl">加盟までの流れ</h2>
          <ol className="flex flex-wrap gap-2">
            {FLOW.map((s, i) => (
              <li key={s} className="flex items-center gap-2 rounded-full border border-navy-100 bg-white px-3 py-1.5 text-sm font-bold text-navy-800">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-navy-600 text-[11px] text-white">{i + 1}</span>{s}
              </li>
            ))}
          </ol>
          <p className="text-sm text-slate-600">費用・契約の条件は、説明会と資料、面談でくわしくご説明します。</p>
          <Link href="/fc/flow" className="inline-flex w-fit items-center gap-1 font-bold text-navy-600 underline underline-offset-4">くわしい流れ（誰が何をするか・特典が始まる時期）を見る →</Link>
        </section>

        <section aria-labelledby="faq" className="flex flex-col gap-3">
          <h2 id="faq" className="text-2xl font-black text-navy-800 sm:text-3xl">よくあるご質問</h2>
          {FAQ.map((f) => (
            <details key={f.q} className="card p-4">
              <summary className="cursor-pointer font-bold text-navy-800">{f.q}</summary>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.a}</p>
            </details>
          ))}
        </section>

        {/* 申込（見た目だけ） */}
        <section id="apply" aria-labelledby="apply-h" className="scroll-mt-20 flex flex-col gap-4">
          <h2 id="apply-h" className="text-2xl font-black text-navy-800 sm:text-3xl">無料説明会・資料のお申し込み</h2>
          <form className="card flex flex-col gap-4 p-5 sm:p-6">
            {[['お名前', 'text'], ['電話番号', 'tel'], ['メールアドレス', 'email'], ['お住まいの都道府県', 'text']].map(([l, t]) => (
              <div key={l} className="flex flex-col gap-1">
                <label className="label" htmlFor={`fc-${l}`}>{l}</label>
                <input id={`fc-${l}`} type={t} className="input" disabled />
              </div>
            ))}
            <div className="flex flex-col gap-1">
              <span className="label">ご希望</span>
              <div className="flex flex-wrap gap-2">
                {['説明会に参加したい', '資料がほしい', '個別に相談したい'].map((v) => (
                  <label key={v} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-500">
                    <input type="checkbox" disabled />{v}
                  </label>
                ))}
              </div>
            </div>
            <button type="button" disabled aria-disabled className="btn w-full cursor-not-allowed bg-slate-300 py-4 text-base font-black text-slate-600">
              <Lock className="h-4 w-4" aria-hidden />申し込む（モックのため送信できません）
            </button>
          </form>
          <div className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
            <a href={PHONE_TEL} className="inline-flex items-center gap-1 font-bold text-navy-600 underline underline-offset-4"><Phone className="h-4 w-4" aria-hidden />{PHONE_DISPLAY}（{PHONE_HOURS}）</a>
            <a href={LINE_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-navy-600 underline underline-offset-4"><MessageCircle className="h-4 w-4" aria-hidden />LINEで相談</a>
            <span className="inline-flex items-center gap-1 text-slate-500"><CalendarCheck className="h-4 w-4" aria-hidden />説明会は随時開催</span>
          </div>
        </section>

        <p className="text-center text-xs text-slate-500">
          中古車販売店・買取店として在庫を載せたい方は、<Link href={shopTabHref('listing')} className="font-bold text-navy-600 underline">BUYMO Direct 掲載店募集（掲載店タブ）</Link>をご覧ください（別の窓口です）。
        </p>
      </div>
    </div>
  );
}
