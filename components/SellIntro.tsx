import Link from 'next/link';
import { Camera, ClipboardList, HandCoins, Search } from 'lucide-react';

// 未ログインの方に見せる「車を出品する」の説明。入力フォーム（下書き・写真の保存）はログイン後に出す。
const STEPS = [
  { icon: ClipboardList, title: '車の情報と写真を登録', desc: '車検証とスマホの写真があれば登録できます。' },
  { icon: Search, title: '掲載・購入希望者とやりとり', desc: '質問や見学の希望は、サイト内のメッセージで届きます。' },
  { icon: HandCoins, title: '引き渡し・入金', desc: 'エスクロー決済なら、代金をお預かりし、引き渡しの確認後にお支払いします。' },
];

const METHODS = [
  { href: '/login?redirect=/sell/wizard', title: 'かんたん出品', desc: '質問に答えるだけで出品ページが完成。AIが相場の目安も出します。目安：約10分', cta: 'ログインして始める →', tag: 'おすすめ' },
  { href: '/sell/omakase', title: 'おまかせ出品', desc: '写真と情報を送るだけ。出品ページの作成はBUYMOのスタッフが行います。', cta: '内容を見て申し込む →', tag: 'ログイン不要' },
  { href: '/login?redirect=/sell', title: '自分で入力して出品', desc: '車の情報・写真・価格をすべて自分で入力します。慣れている方向け。目安：約20分', cta: 'ログインして始める →', tag: null },
];

export function SellIntro() {
  return (
    <div className="mx-auto max-w-3xl space-y-8" data-part="sell-intro">
      <div>
        <h1 className="text-2xl font-black text-navy-800">車を出品する</h1>
        <p className="mt-1 text-sm leading-relaxed text-slate-600">
          個人の方へ直接販売する「ダイレクト販売」です。出品・取引の手数料は0円。売れなかったときは、BUYMOが買い取る買取保証つきです。
        </p>
      </div>

      <section aria-labelledby="sell-intro-methods">
        <h2 id="sell-intro-methods" className="h-accent mb-3 text-lg font-black text-navy-800">出品のしかたは3つ</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {METHODS.map((m) => (
            <Link key={m.title} href={m.href} className="flex flex-col gap-1.5 rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-accent-500 hover:shadow-md">
              {m.tag && <span className="badge-accent self-start">{m.tag}</span>}
              <span className="text-base font-black text-navy-800">{m.title}</span>
              <span className="text-xs leading-relaxed text-slate-500">{m.desc}</span>
              <span className="mt-auto pt-1 text-sm font-black text-accent-600">{m.cta}</span>
            </Link>
          ))}
        </div>
        <p className="mt-3 text-sm text-slate-600">
          はじめての方は <Link href="/signup?redirect=/sell" className="font-bold text-accent-600 underline">無料の会員登録</Link> をしてからお進みください。
        </p>
      </section>

      <section aria-labelledby="sell-intro-flow">
        <h2 id="sell-intro-flow" className="h-accent mb-3 text-lg font-black text-navy-800">出品から入金まで</h2>
        <ol className="grid gap-3 sm:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, desc }, i) => (
            <li key={title} className="card p-4">
              <p className="flex items-center gap-1.5 text-xs font-black text-accent-600"><Icon className="h-4 w-4" />STEP {i + 1}</p>
              <p className="mt-1 font-black text-navy-800">{title}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{desc}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-3 sm:grid-cols-3" aria-label="出品の前に">
        <Link href="/listings/valuation" className="rounded-xl bg-gold-50 px-4 py-3 text-sm hover:bg-gold-100">
          <b className="text-navy-800">すぐに売りたい方は買取査定</b>
          <span className="block text-xs text-slate-500">BUYMOが直接買い取ります。ログイン不要 →</span>
        </Link>
        <Link href="/documents/pictures" className="rounded-xl bg-slate-50 px-4 py-3 text-sm hover:bg-slate-100">
          <b className="flex items-center gap-1 text-navy-800"><Camera className="h-4 w-4" />写真の撮り方</b>
          <span className="block text-xs text-slate-500">撮る角度を見本つきで案内します →</span>
        </Link>
        <Link href="/documents/necessary" className="rounded-xl bg-slate-50 px-4 py-3 text-sm hover:bg-slate-100">
          <b className="text-navy-800">必要な書類</b>
          <span className="block text-xs text-slate-500">車検証・自賠責・リサイクル券など →</span>
        </Link>
      </section>
    </div>
  );
}
