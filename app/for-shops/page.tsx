import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, ClipboardList, FileCheck2, MessagesSquare, Store, Upload, ShieldCheck, Phone, MessageCircle, Search } from 'lucide-react';
import { MockNotice } from '@/components/MockNotice';
import { ShopClassBadge } from '@/components/ShopClassBadge';
import { PHONE_DISPLAY, PHONE_TEL, PHONE_HOURS, LINE_URL } from '@/lib/contact';

// BUYMO Direct 掲載店募集（外部の中古車販売店・買取店向け）。第1段階のモック。
// 金額（問い合わせの単価など）は載せない。仕組み（掲載無料・問い合わせごとの成果課金）の説明まで。
// 加盟店募集（/fc）とは入口・文言を分ける。
export const dynamic = 'force-static';
export const metadata = {
  title: 'BUYMO Direct 掲載店募集｜中古車販売店・買取店の方へ',
  description: 'BUYMO Directに在庫を無料で掲載できます。費用がかかるのは、お客様から問い合わせが届いたときだけの成果課金です。中古車販売店・買取店の方の掲載申込を受け付けています。',
  robots: { index: false, follow: false },
};

const POINTS = [
  { icon: Upload, title: '在庫を無料で掲載', body: '販売中の車をBUYMO Directに掲載できます。掲載そのものに費用はかかりません。' },
  { icon: Store, title: 'お店のページを用意', body: 'お店の紹介・所在地・在庫一覧をまとめた店舗ページを公開できます。' },
  { icon: MessagesSquare, title: '問い合わせはチャットで', body: 'お客様からの見積・購入の相談がチャットで届き、やりとりが記録に残ります。' },
  { icon: ShieldCheck, title: '代金は安全に', body: '代金を第三者がお預かりするエスクロー決済も使えます。' },
];

const STEPS = [
  { icon: ClipboardList, title: '掲載を申し込む', body: 'お店の情報と、古物商許可などの事業者情報を入力します。' },
  { icon: FileCheck2, title: '審査', body: 'BUYMOの担当者が内容を確認します。必要に応じてご連絡します。' },
  { icon: Store, title: '店舗ページの開設', body: '承認後、お店の管理画面と店舗ページが使えるようになります。' },
  { icon: Search, title: '在庫を掲載・問い合わせを受ける', body: '在庫を載せると、お客様から問い合わせが届くようになります。' },
];

const FAQ = [
  { q: '掲載に費用はかかりますか？', a: '掲載は無料です。費用がかかるのは、お客様から問い合わせが届いたときだけです（成果課金）。' },
  { q: '問い合わせ1件あたりの費用は？', a: '単価・請求の方法・対象となる問い合わせの条件は、審査の際に個別にご案内します。' },
  { q: '申し込めるのはどんなお店ですか？', a: '中古車の販売店・買取店など、古物商許可をお持ちの事業者の方です。' },
  { q: 'BUYMO加盟店とは違うのですか？', a: '違います。掲載店は、お店の在庫をBUYMO Directに載せて問い合わせを受けるサービスです。BUYMOの看板で車の買取を始める「BUYMO加盟店」は、別の窓口でご案内しています。' },
];

export default function ForShopsPage() {
  return (
    <div className="-mx-4 -mt-6">
      <div className="mx-auto max-w-5xl px-4 pt-4">
        <MockNotice>申込ボタンは見た目の確認用で、送信はできません。費用の単価は、このページには載せない方針です。</MockNotice>
      </div>

      {/* ヒーロー */}
      <section className="relative mt-4 overflow-hidden bg-navy-700 text-white">
        <Image src="/images/buymo/buy-card.webp" alt="" fill priority className="object-cover opacity-20" sizes="100vw" />
        <div className="relative mx-auto flex max-w-5xl flex-col gap-4 px-5 py-14 sm:py-20">
          <p className="flex flex-wrap items-center gap-2 text-xs font-black tracking-widest text-accent-300 sm:text-sm">
            BUYMO Direct 掲載店募集<span className="font-bold tracking-normal text-white/70">｜中古車販売店・買取店の方へ</span>
          </p>
          <h1 className="text-3xl font-black leading-tight sm:text-5xl">お店の在庫を、<br />BUYMO Directに無料で。</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
            BUYMO Directは、車を買いたいお客様と、販売店・買取店・個人のオーナーをつなぐ中古車のマーケットです。
            掲載は無料。費用がかかるのは、お客様から問い合わせが届いたときだけの<b className="text-white">成果課金</b>です。
          </p>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link href="/for-shops/apply" className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gold-500 px-6 py-4 text-base font-black text-[#2E2408] hover:opacity-90">
              掲載を申し込む <ArrowRight className="h-5 w-5" />
            </Link>
            <a href="#price" className="text-center text-sm font-bold text-white/85 underline underline-offset-4 sm:text-left">費用のしくみを見る</a>
          </div>
        </div>
      </section>

      <div className="mx-auto flex max-w-5xl flex-col gap-14 px-5 py-14">
        {/* できること */}
        <section aria-labelledby="points" className="flex flex-col gap-5">
          <h2 id="points" className="text-2xl font-black text-navy-800 sm:text-3xl">掲載店になると、できること</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {POINTS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="card flex gap-3 p-5">
                <Icon className="mt-0.5 h-6 w-6 shrink-0 text-accent-600" aria-hidden />
                <div>
                  <p className="font-black text-navy-800">{title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* 費用のしくみ（金額は載せない） */}
        <section id="price" aria-labelledby="price-h" className="scroll-mt-20 flex flex-col gap-5">
          <h2 id="price-h" className="text-2xl font-black text-navy-800 sm:text-3xl">費用のしくみ</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="card p-5">
              <p className="text-xs font-bold text-slate-500">在庫の掲載</p>
              <p className="mt-1 text-2xl font-black text-navy-800">無料</p>
              <p className="mt-2 text-sm text-slate-600">掲載する台数や期間で費用はかかりません。</p>
            </div>
            <div className="card border-2 border-accent-200 p-5">
              <p className="text-xs font-bold text-slate-500">お客様からの問い合わせ</p>
              <p className="mt-1 text-2xl font-black text-navy-800">成果課金</p>
              <p className="mt-2 text-sm text-slate-600">問い合わせが届いたときだけ、1件ごとに費用がかかります。</p>
            </div>
            <div className="card p-5">
              <p className="text-xs font-bold text-slate-500">単価・請求の方法</p>
              <p className="mt-1 text-2xl font-black text-navy-800">個別にご案内</p>
              <p className="mt-2 text-sm text-slate-600">審査の際に、単価と対象となる問い合わせの条件をご説明します。</p>
            </div>
          </div>
        </section>

        {/* 流れ */}
        <section aria-labelledby="steps" className="flex flex-col gap-5">
          <h2 id="steps" className="text-2xl font-black text-navy-800 sm:text-3xl">掲載までの流れ</h2>
          <ol className="grid gap-3 sm:grid-cols-4">
            {STEPS.map(({ icon: Icon, title, body }, i) => (
              <li key={title} className="card flex flex-col gap-1 p-4">
                <span className="text-xs font-black text-accent-600">STEP {i + 1}</span>
                <Icon className="h-6 w-6 text-navy-500" aria-hidden />
                <p className="font-black text-navy-800">{title}</p>
                <p className="text-sm text-slate-600">{body}</p>
              </li>
            ))}
          </ol>
          <Link href="/for-shops/flow" className="inline-flex w-fit items-center gap-1 font-bold text-navy-600 underline underline-offset-4">
            くわしい流れ（誰が何をするか・キャンペーン案）を見る<ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </section>

        {/* 表示のされ方 */}
        <section aria-labelledby="badge" className="rounded-[18px] bg-navy-50 p-6 sm:p-8">
          <h2 id="badge" className="text-xl font-black text-navy-800 sm:text-2xl">お客様には、こう表示されます</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-700">
            掲載店の在庫と店舗ページには、<ShopClassBadge cls="listing" size="sm" /> の表示が付きます。
            お店の名前と在庫がまとまって見えるので、お店を知ってもらうきっかけになります。
          </p>
        </section>

        {/* FAQ */}
        <section aria-labelledby="faq" className="flex flex-col gap-3">
          <h2 id="faq" className="text-2xl font-black text-navy-800 sm:text-3xl">よくあるご質問</h2>
          {FAQ.map((f) => (
            <details key={f.q} className="card p-4">
              <summary className="cursor-pointer font-bold text-navy-800">{f.q}</summary>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.a}</p>
            </details>
          ))}
        </section>

        {/* 申込 */}
        <section aria-labelledby="cta" className="flex flex-col items-center gap-4 rounded-[18px] bg-navy-700 px-6 py-10 text-center text-white">
          <h2 id="cta" className="text-2xl font-black">まずは掲載のお申し込みから</h2>
          <p className="text-sm text-white/80">審査の際に、費用の単価と条件をご案内します。</p>
          <Link href="/for-shops/apply" className="inline-flex items-center gap-2 rounded-2xl bg-gold-500 px-6 py-4 font-black text-[#2E2408] hover:opacity-90">
            掲載を申し込む <ArrowRight className="h-5 w-5" />
          </Link>
          <div className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
            <a href={PHONE_TEL} className="inline-flex items-center gap-1 font-bold text-white/90 underline underline-offset-4"><Phone className="h-4 w-4" aria-hidden />{PHONE_DISPLAY}（{PHONE_HOURS}）</a>
            <a href={LINE_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-white/90 underline underline-offset-4"><MessageCircle className="h-4 w-4" aria-hidden />LINEで相談</a>
          </div>
        </section>

        <p className="text-center text-xs text-slate-500">
          BUYMOの看板で車の買取を始めたい方は、<Link href="/fc" className="font-bold text-navy-600 underline">BUYMO加盟店募集</Link>をご覧ください（別の窓口です）。
        </p>
      </div>
    </div>
  );
}
