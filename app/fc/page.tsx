import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, BookOpen, Car, ClipboardCheck, FileCheck2, MessagesSquare, ShieldCheck, Users } from 'lucide-react';
import { AttributionCapture } from '@/components/AttributionCapture';
import { SITE_BASE, faqPageJsonLd } from '@/lib/seo';
import { FranchiseCosts } from '@/components/FranchiseCosts';
import { JoinLeadForm } from '@/components/JoinLeadForm';

// 役割：FC加盟店募集の案内（検索の正規ページ）。/lp/fc（広告・資料請求）と /franchise（会員の申込・申込状況）は canonical をここに向ける。
// BUYMO FC加盟店募集LP（LP側の動線。掲載店募集 /for-shops とは別）。
// 相談・審査申込→資料送付→審査→電子契約→研修→加盟店として開始。
// 費用は /lp/fc と同じ内訳（加盟時の合計110万円・税込）をページに載せる（components/FranchiseCosts）。
export const dynamic = 'force-static';
export const metadata = {
  title: 'BUYMO FC加盟店募集｜買取案件の配分・研修・優先表示',
  description:
    'BUYMOのFC加盟店募集。買取案件の配分、加盟店アカデミーの研修、優先表示、問い合わせ単価の優遇があります。未経験の方も、中古車販売等の事業者の方も対象です。加盟時の費用は合計110万円（税込）、月額55,000円（税別）。まずは無料相談・審査申込から。',
  alternates: { canonical: '/fc' },
};

const STEPS = [
  { icon: Users, step: 'STEP 1', title: '無料相談・審査申込', body: 'お申し込み内容を登録します。説明会でのご相談もできます。' },
  { icon: ClipboardCheck, step: 'STEP 2', title: '審査', body: 'お申し込み内容・書類を確認します。' },
  { icon: FileCheck2, step: 'STEP 3', title: 'ご契約（電子契約）', body: '費用と契約内容をご確認いただき、同意のうえで電子契約します。' },
  { icon: BookOpen, step: 'STEP 4', title: '研修（加盟店アカデミー）', body: '動画と確認テストで、集客・査定・販売の型を学びます。' },
  { icon: Car, step: 'STEP 5', title: '加盟店として開始', body: '在庫掲載に加え、買取案件の配分と優先表示が始まります。' },
];

const FAQ = [
  { q: 'FC加盟店と掲載店はどう違いますか？', a: '掲載店はBUYMO Directに在庫を無料掲載し、問い合わせが来た分だけ課金される形です。FC加盟店は同じ掲載仕様に加え、問い合わせ単価の優遇、買取案件の配分、研修、優先表示が付きます。申込先が分かれているため、加盟をご希望の方はこのページからお申し込みください。' },
  { q: '費用はいくらかかりますか？', a: '加盟金55万円・研修費22万円・開業サポート費23万円・保証金10万円で、合計110万円（税込）です。このほかに月額55,000円（税別）と、1台ごとの出品料・成約手数料がかかります。車を買い取る資金として300万〜500万円も別に必要です。' },
  { q: '未経験でも大丈夫ですか？', a: 'はい。未経験の方も、中古車販売等の事業者の方も対象です。福島本社での3日間の研修と加盟店アカデミーで、集客・査定・販売の型を学べます。古物商許可をお持ちでない方には、申請をサポートします。加盟には審査があります。' },
  { q: 'すでに中古車販売などの事業をしていても加盟できますか？', a: 'はい。いまの事業に買取案件の配分や優先表示を加える形でご加盟いただけます。会社名・屋号をお持ちの方は、お申し込みの際にご記入ください。' },
  { q: '申込のあとはどうなりますか？', a: '申込直後に受付メールをお送りします。担当より通常1〜3営業日でご連絡し、事業の資料をお送りして、審査に必要な書類をご案内します。審査OKのあと、費用と契約内容をご確認いただいて電子契約へ進みます。' },
];

export default function FcPage() {
  return (
    <div className="-mx-4 -mt-6">
      <AttributionCapture />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqPageJsonLd(FAQ, `${SITE_BASE}/fc`)) }} />
      <section className="relative overflow-hidden bg-navy-800 text-white">
        <Image src="/images/buymo/dealer-atmosphere.webp" alt="" fill priority className="object-cover opacity-30" sizes="100vw" />
        <div className="relative mx-auto flex max-w-5xl flex-col gap-4 px-5 py-16 sm:py-24">
          <p className="text-xs font-black tracking-widest text-gold-500 sm:text-sm">BUYMO FC加盟店募集</p>
          <h1 className="text-3xl font-black leading-tight sm:text-5xl">BUYMOの看板で、<br />買取と販売を伸ばす。</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
            FC加盟店は、在庫掲載に加えて買取案件の配分・研修・優先表示・問い合わせ単価の優遇が付きます。
            未経験の方も、中古車販売等の事業者の方も対象です。加盟時の費用は合計110万円（税込）、月額55,000円（税別）です。
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-4">
            <a href="#apply" className="inline-flex items-center gap-2 rounded-2xl bg-gold-500 px-6 py-4 text-base font-black text-navy-900 hover:opacity-90">
              無料相談・審査申込 <ArrowRight className="h-5 w-5" />
            </a>
            <Link href="/seminar" className="inline-flex items-center gap-2 rounded-2xl border border-white/40 px-6 py-4 text-base font-black text-white hover:bg-white/10">
              無料オンライン説明会
            </Link>
          </div>
          <p className="text-xs text-white/70">
            在庫掲載だけをご希望の販売店の方は <Link href="/for-shops" className="font-bold text-gold-500 underline">掲載店募集ページ</Link> へ
            <br />会員の方のお申し込み・申込状況の確認は <Link href="/franchise" className="font-bold text-gold-500 underline">こちら</Link>
          </p>
        </div>
      </section>

      <div className="mx-auto flex max-w-5xl flex-col gap-14 px-5 py-14">
        <section aria-labelledby="benefits" className="flex flex-col gap-5">
          <h2 id="benefits" className="text-2xl font-black text-navy-800 sm:text-3xl">加盟店になると付くもの</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="card p-5">
              <MessagesSquare className="h-6 w-6 text-accent-600" />
              <b className="mt-2 block text-navy-800">問い合わせ単価の優遇</b>
              <span className="text-sm leading-relaxed text-slate-600">掲載仕様はそのままに、お客様からの問い合わせ1件あたりの課金が掲載店より優遇されます。</span>
            </div>
            <div className="card p-5">
              <Car className="h-6 w-6 text-accent-600" />
              <b className="mt-2 block text-navy-800">買取案件の配分・優先表示</b>
              <span className="text-sm leading-relaxed text-slate-600">BUYMOに入った買取案件の配分対象になり、在庫や店舗の表示も優先されます。</span>
            </div>
            <div className="card p-5">
              <BookOpen className="h-6 w-6 text-accent-600" />
              <b className="mt-2 block text-navy-800">研修（加盟店アカデミー）</b>
              <span className="text-sm leading-relaxed text-slate-600">動画と確認テストで、集客・査定・販売の型を学べます。</span>
            </div>
          </div>
        </section>

        <section id="price" aria-labelledby="priceh" className="flex flex-col gap-5">
          <h2 id="priceh" className="text-2xl font-black text-navy-800 sm:text-3xl">費用</h2>
          <div className="card p-5 sm:p-6"><FranchiseCosts /></div>
        </section>

        <section aria-labelledby="steps" className="flex flex-col gap-5">
          <h2 id="steps" className="text-2xl font-black text-navy-800 sm:text-3xl">加盟までの5ステップ</h2>
          <ol className="grid gap-3 sm:grid-cols-5">
            {STEPS.map(({ icon: Icon, step, title, body }) => (
              <li key={step} className="card flex flex-col gap-1 p-4">
                <Icon className="h-6 w-6 text-accent-600" />
                <span className="mt-1 text-xs font-black text-accent-600">{step}</span>
                <b className="text-navy-800">{title}</b>
                <span className="text-xs leading-relaxed text-slate-500">{body}</span>
              </li>
            ))}
          </ol>
          <p className="flex items-center gap-2 rounded-xl bg-accent-50 px-4 py-3 text-sm font-bold text-accent-700">
            <ShieldCheck className="h-4 w-4 shrink-0" />お申し込みのあと、担当から事業の資料をお送りします。ご契約は、費用と内容にご納得いただいた場合だけです。
          </p>
        </section>

        <section id="apply" aria-labelledby="applyh" className="grid gap-6 rounded-[20px] bg-navy-800 p-6 text-white sm:grid-cols-2 sm:p-8">
          <div className="flex flex-col gap-3">
            <h2 id="applyh" className="text-2xl font-black leading-snug">まずは無料相談・<br />審査申込から。</h2>
            <p className="text-sm leading-relaxed text-white/80">
              お名前とご連絡先をご入力ください。申込直後に受付メールをお送りし、担当より通常1〜3営業日でご連絡して審査に必要な書類をご案内します。
              未経験の方も、中古車販売等の事業者の方も対象です。無理な勧誘はありません。
            </p>
            <p className="flex items-center gap-2 text-sm text-white/80"><ShieldCheck className="h-4 w-4 text-gold-500" />相談無料・加盟時の合計110万円（税込）</p>
          </div>
          <div className="text-navy-800">
            <JoinLeadForm source="fc" />
          </div>
        </section>

        <section aria-labelledby="faq" className="flex flex-col gap-3">
          <h2 id="faq" className="text-xl font-black text-navy-800">よくある質問</h2>
          <div className="card divide-y divide-slate-100 px-5">
            {FAQ.map((f) => (
              <details key={f.q} className="py-4">
                <summary className="cursor-pointer font-bold text-navy-800">{f.q}</summary>
                <p className="mt-2 text-sm text-slate-600">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
