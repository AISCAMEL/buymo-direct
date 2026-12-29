import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ClipboardCheck, FileCheck2, MessagesSquare, ShieldCheck, Store } from 'lucide-react';
import { AttributionCapture } from '@/components/AttributionCapture';
import { SITE_BASE, faqPageJsonLd } from '@/lib/seo';
import { JoinLeadForm } from '@/components/JoinLeadForm';

// BUYMO Direct 掲載店募集（Direct側の動線）。
// 無料登録→審査→料金表への電子契約同意→掲載店として問い合わせ課金。固定費なし。
// FC加盟店募集は別ページ /fc。金額はページに載せず、審査OK後の資料内のみで案内する。
export const dynamic = 'force-static';
export const metadata = {
  title: 'BUYMO掲載店募集｜販売店の無料登録・掲載無料',
  description:
    '中古車販売店・買取店の方は、BUYMO Directに無料登録して在庫を無料掲載できます。課金はお客様から問い合わせが来た分だけ、固定費はありません。まずは無料登録・審査申込から。',
  alternates: { canonical: '/for-shops' },
};

const STEPS = [
  { icon: Store, step: 'STEP 1', title: '無料登録', body: '販売店の情報を登録します。登録・掲載は無料です。' },
  { icon: ClipboardCheck, step: 'STEP 2', title: '審査', body: '事業者情報・書類を確認します。' },
  { icon: FileCheck2, step: 'STEP 3', title: '料金表への電子契約同意', body: '料金表を確認し、電子契約で同意してから掲載を始めます。' },
  { icon: MessagesSquare, step: 'STEP 4', title: '掲載店として掲載開始', body: '在庫を掲載し、お客様から問い合わせ（チャット）が来た分だけ課金されます。' },
];

const FAQ = [
  { q: '掲載店とは何ですか？', a: 'BUYMO Directに在庫を無料掲載する販売店です。無料登録・審査・料金表への電子契約同意のあと掲載を開始し、お客様から問い合わせが来た分だけ課金されます。固定費はありません。' },
  { q: '費用はいくらかかりますか？', a: '登録と掲載は無料です。問い合わせ課金の単価は、審査が通ったあとにお渡しする資料の中でご案内します。このページでは金額を表示していません。' },
  { q: 'FC加盟店とは違いますか？', a: 'はい、別の動線です。FC加盟店は買取案件の配分・研修・優先表示がある加盟の形で、専用ページからご相談ください。掲載店として始めたあと、加盟店への切替をご相談いただくこともできます。' },
  { q: 'どんなお店が対象ですか？', a: '中古車販売店・車買取店など、車を取り扱う事業者の方が対象です。審査では事業者情報と書類を確認します。' },
  { q: '申込のあとはどうなりますか？', a: '申込直後に受付メールをお送りします。担当より通常1〜3営業日でご連絡し、審査に必要な書類をご案内します。審査OKのあと、料金表を資料でお渡しし、電子契約で同意いただいてから掲載を開始します。' },
];

export default function ForShopsPage() {
  return (
    <div className="-mx-4 -mt-6">
      <AttributionCapture />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqPageJsonLd(FAQ, `${SITE_BASE}/for-shops`)) }} />
      <section className="relative overflow-hidden bg-navy-800 text-white">
        <Image src="/images/buymo/dealer-atmosphere.webp" alt="" fill priority className="object-cover opacity-30" sizes="100vw" />
        <div className="relative mx-auto flex max-w-5xl flex-col gap-4 px-5 py-16 sm:py-24">
          <p className="text-xs font-black tracking-widest text-gold-500 sm:text-sm">BUYMO掲載店募集｜販売店の方は無料登録から</p>
          <h1 className="text-3xl font-black leading-tight sm:text-5xl">在庫の掲載は無料。<br />問い合わせが来た分だけ。</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
            中古車販売店・買取店の方は、BUYMO Directに無料登録して在庫を無料掲載できます。
            課金はお客様から問い合わせ（チャット）が来た分だけ。固定費はありません。
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-4">
            <a href="#apply" className="inline-flex items-center gap-2 rounded-2xl bg-gold-500 px-6 py-4 text-base font-black text-navy-900 hover:opacity-90">
              無料登録・審査申込 <ArrowRight className="h-5 w-5" />
            </a>
            <span className="text-xs text-white/80 sm:text-sm">
              登録無料・掲載無料・固定費なし<br />
              <b className="text-gold-500">金額は審査OK後の資料でご案内します</b>
            </span>
          </div>
          <p className="text-xs text-white/70">
            FC加盟店をご希望の方は <Link href="/fc" className="font-bold text-gold-500 underline">FC加盟店募集ページ</Link> へ
          </p>
        </div>
      </section>

      <div className="mx-auto flex max-w-5xl flex-col gap-14 px-5 py-14">
        <section aria-labelledby="steps" className="flex flex-col gap-5">
          <h2 id="steps" className="text-2xl font-black text-navy-800 sm:text-3xl">始め方は4ステップ</h2>
          <ol className="grid gap-3 sm:grid-cols-4">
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
            <ShieldCheck className="h-4 w-4 shrink-0" />掲載店は固定費なし。課金は問い合わせが来た分だけです。
          </p>
        </section>

        <section id="apply" aria-labelledby="applyh" className="grid gap-6 rounded-[20px] bg-navy-800 p-6 text-white sm:grid-cols-2 sm:p-8">
          <div className="flex flex-col gap-3">
            <h2 id="applyh" className="text-2xl font-black leading-snug">まずは無料登録・<br />審査申込から。</h2>
            <p className="text-sm leading-relaxed text-white/80">
              販売店の情報をご入力ください。申込直後に受付メールをお送りし、担当より通常1〜3営業日でご連絡して審査に必要な書類をご案内します。
              料金表などの金額は、審査が通ったあとの資料でご案内します。無理な勧誘はありません。
            </p>
            <p className="flex items-center gap-2 text-sm text-white/80"><ShieldCheck className="h-4 w-4 text-gold-500" />登録無料・掲載無料・固定費なし</p>
          </div>
          <div className="text-navy-800">
            <JoinLeadForm source="for-shops" />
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
