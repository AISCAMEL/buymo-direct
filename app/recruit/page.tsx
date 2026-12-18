import Image from 'next/image';
import { ArrowRight, BookOpen, Car, ClipboardCheck, FileCheck2, MessagesSquare, ShieldCheck, Store } from 'lucide-react';
import { AttributionCapture } from '@/components/AttributionCapture';
import { JoinLeadForm } from '@/components/JoinLeadForm';

// BUYMO掲載店・加盟店募集（C段階型）。
// 無料登録→審査→料金表への電子契約同意→掲載店として問い合わせ課金→加盟店切替時点で初めて固定費。
// 金額はページに載せず、審査OK後の資料内のみで案内する。
export const dynamic = 'force-static';
export const metadata = {
  title: 'BUYMO掲載店・加盟店募集｜販売店の無料登録・掲載無料',
  description:
    '中古車販売店・買取店の方は、BUYMOに無料登録して在庫を無料掲載できます。お客様から問い合わせが来た分だけの成果課金で、加盟店へ切り替えると問い合わせ単価が半額になり、買取案件の配分・研修・優先表示が付きます。まずは無料登録・審査申込から。',
};

const STEPS = [
  { icon: Store, step: 'STEP 1', title: '無料登録', body: '販売店の情報を登録します。登録・掲載は無料です。' },
  { icon: ClipboardCheck, step: 'STEP 2', title: '審査', body: '事業者情報・書類を確認します。' },
  { icon: FileCheck2, step: 'STEP 3', title: '料金表への電子契約同意', body: '料金表を確認し、電子契約で同意してから掲載を始めます。' },
  { icon: MessagesSquare, step: 'STEP 4', title: '掲載店として掲載開始', body: '在庫を掲載し、お客様から問い合わせ（チャット）が来た分だけ課金されます。' },
  { icon: Car, step: 'STEP 5', title: '加盟店へ切替（任意）', body: '加盟店に切り替えた時点で初めて固定費が発生します。切替は任意です。' },
];

const COMPARE = [
  { label: '登録・掲載', listing: '無料', franchise: '無料（同じ掲載仕様）' },
  { label: '問い合わせ課金', listing: '問い合わせ1件ごとに課金', franchise: '問い合わせ単価が半額' },
  { label: '固定費', listing: 'なし', franchise: '加盟店へ切り替えた時点から発生' },
  { label: '買取案件の配分', listing: '—', franchise: 'あり' },
  { label: '研修', listing: '—', franchise: 'あり（加盟店アカデミー）' },
  { label: '優先表示', listing: '—', franchise: 'あり' },
];

const FAQ = [
  { q: '掲載店と加盟店はどう違いますか？', a: '掲載店は、無料登録・審査・料金表への電子契約同意のあと、在庫を無料掲載し、お客様から問い合わせが来た分だけ課金される形です。加盟店は同じ掲載仕様のまま問い合わせ単価が半額になり、買取案件の配分・研修・優先表示が付きます。固定費は加盟店へ切り替えた時点で初めて発生します。' },
  { q: '費用はいくらかかりますか？', a: '登録と掲載は無料です。問い合わせ課金の単価や加盟店の費用は、審査が通ったあとにお渡しする資料の中でご案内します。このページでは金額を表示していません。' },
  { q: '最初から加盟店にならないといけませんか？', a: 'いいえ。まずは掲載店として無料で始められます。加盟店への切替は、掲載の手応えを見てからご判断ください。' },
  { q: 'どんなお店が対象ですか？', a: '中古車販売店・車買取店など、車を取り扱う事業者の方が対象です。審査では事業者情報と書類を確認します。' },
  { q: '申込のあとはどうなりますか？', a: '担当より通常1〜3営業日でご連絡し、審査に必要な書類をご案内します。審査OKのあと、料金表を資料でお渡しし、電子契約で同意いただいてから掲載を開始します。' },
];

export default function RecruitPage() {
  return (
    <div className="-mx-4 -mt-6">
      <AttributionCapture />

      {/* ヒーロー */}
      <section className="relative overflow-hidden bg-navy-800 text-white">
        <Image src="/images/buymo/dealer-atmosphere.webp" alt="" fill priority className="object-cover opacity-30" sizes="100vw" />
        <div className="relative mx-auto flex max-w-5xl flex-col gap-4 px-5 py-16 sm:py-24">
          <p className="text-xs font-black tracking-widest text-gold-500 sm:text-sm">BUYMO掲載店・加盟店募集｜販売店の方は無料登録から</p>
          <h1 className="text-3xl font-black leading-tight sm:text-5xl">在庫の掲載は無料。<br />問い合わせが来た分だけ。</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
            中古車販売店・買取店の方は、BUYMOに無料登録して在庫を無料掲載できます。課金はお客様から問い合わせ（チャット）が来た分だけ。
            加盟店へ切り替えると問い合わせ単価が半額になり、買取案件の配分・研修・優先表示が付きます。固定費は加盟店へ切り替えた時点で初めて発生します。
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-4">
            <a href="#apply" className="inline-flex items-center gap-2 rounded-2xl bg-gold-500 px-6 py-4 text-base font-black text-navy-900 hover:opacity-90">
              無料登録・審査申込 <ArrowRight className="h-5 w-5" />
            </a>
            <span className="text-xs text-white/80 sm:text-sm">
              登録無料・掲載無料<br />
              <b className="text-gold-500">金額は審査OK後の資料でご案内します</b>
            </span>
          </div>
        </div>
      </section>

      <div className="mx-auto flex max-w-5xl flex-col gap-14 px-5 py-14">
        {/* C段階型の流れ */}
        <section aria-labelledby="steps" className="flex flex-col gap-5">
          <h2 id="steps" className="text-2xl font-black text-navy-800 sm:text-3xl">始め方は5ステップ</h2>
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
            <ShieldCheck className="h-4 w-4 shrink-0" />掲載店の間は固定費なし。加盟店への切替は任意で、切り替えた時点で初めて固定費が発生します。
          </p>
        </section>

        {/* 掲載店と加盟店の比較 */}
        <section aria-labelledby="compare" className="flex flex-col gap-5">
          <h2 id="compare" className="text-2xl font-black text-navy-800 sm:text-3xl">掲載店と加盟店の違い</h2>
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  <th className="px-5 py-3 font-black text-navy-800">区分</th>
                  <th className="px-5 py-3 font-black text-navy-800">掲載店</th>
                  <th className="px-5 py-3 font-black text-navy-800">加盟店</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {COMPARE.map((r) => (
                  <tr key={r.label}>
                    <th className="px-5 py-3 font-bold text-slate-500">{r.label}</th>
                    <td className="px-5 py-3 text-slate-700">{r.listing}</td>
                    <td className="px-5 py-3 font-bold text-navy-800">{r.franchise}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs leading-relaxed text-slate-500">
            問い合わせ単価や加盟店の費用などの具体的な金額は、審査が通ったあとにお渡しする資料の中でご案内します。まずは掲載店として無料で始め、加盟店への切替は掲載の手応えを見てからご判断ください。
          </p>
        </section>

        {/* 加盟店の特典 */}
        <section aria-labelledby="benefits" className="flex flex-col gap-5">
          <h2 id="benefits" className="text-2xl font-black text-navy-800 sm:text-3xl">加盟店になると付くもの</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="card p-5">
              <MessagesSquare className="h-6 w-6 text-accent-600" />
              <b className="mt-2 block text-navy-800">問い合わせ単価が半額</b>
              <span className="text-sm leading-relaxed text-slate-600">掲載仕様はそのままに、お客様からの問い合わせ1件あたりの課金が掲載店の半額になります。</span>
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

        {/* 申込み：無料登録・審査申込 */}
        <section id="apply" aria-labelledby="applyh" className="grid gap-6 rounded-[20px] bg-navy-800 p-6 text-white sm:grid-cols-2 sm:p-8">
          <div className="flex flex-col gap-3">
            <h2 id="applyh" className="text-2xl font-black leading-snug">まずは無料登録・<br />審査申込から。</h2>
            <p className="text-sm leading-relaxed text-white/80">
              販売店の情報をご入力ください。担当より通常1〜3営業日でご連絡し、審査に必要な書類をご案内します。
              料金表などの金額は、審査が通ったあとの資料でご案内します。無理な勧誘はありません。
            </p>
            <p className="flex items-center gap-2 text-sm text-white/80"><ShieldCheck className="h-4 w-4 text-gold-500" />登録無料・掲載無料・固定費は加盟店切替時点から</p>
          </div>
          <div className="text-navy-800">
            <JoinLeadForm source="recruit" />
          </div>
        </section>

        {/* よくある質問 */}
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
