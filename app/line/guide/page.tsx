import Link from 'next/link';
import type { Metadata } from 'next';
import {
  ClipboardCheck, Search, PlusCircle, LayoutList, MessageCircle, MessagesSquare,
  BellRing, ChevronRight, ShieldCheck, LogIn,
} from 'lucide-react';

export const metadata: Metadata = { title: 'LINEでの使い方ガイド', robots: { index: false } };

// LINE ミニアプリの使い方ガイド。リッチメニューの6つのボタン、売る流れ・買う流れ、LINEに届くお知らせ、よくある質問。

const MENU = [
  { key: 'A', icon: ClipboardCheck, title: '無料で買取査定', href: '/listings/valuation', text: '車種・年式・走行距離を入れると、AIのおおよその査定額がすぐ出ます。写真を送ると、プロが正式な買取価格を出します。', accent: true },
  { key: 'B', icon: Search, title: '車を探す', href: '/listings', text: '個人売買の車の一覧です。オーナーから直接買えるので、中間マージンがかかりません。' },
  { key: 'C', icon: PlusCircle, title: '車を出品する', href: '/sell', text: '自分の車を個人売買に出します。写真と情報を入れるだけ。出品の手数料はかかりません。' },
  { key: 'D', icon: LayoutList, title: 'マイページ', href: '/dashboard', text: 'いまやることが上から順に並びます。取引・出品・査定の状況もここで見られます。' },
  { key: 'E', icon: MessageCircle, title: 'メッセージ', href: '/messages', text: '出品者・購入者とのやりとりです。現車確認や試乗の相談もここから。' },
  { key: 'F', icon: MessagesSquare, title: 'トークで相談', href: null, text: 'このトークに「担当者に相談したいです」と送られます。AIが24時間お答えし、必要なときは担当者につなぎます。' },
];

const SELL = [
  { t: '無料で査定', d: '「無料で買取査定」から車の情報を入れます（約3分）。AIのおおよその金額がその場で出ます。' },
  { t: 'プロが査定', d: '写真を送ると、プロが正式な買取価格を出します。結果はこのLINEとマイページに届きます。' },
  { t: '契約・書類', d: '金額に納得したら契約。名義変更などの書類の準備もサポートします。' },
  { t: '引き取り・入金', d: '車の引き取りと書類の確認がすんだら、指定の口座にお振り込みします。' },
];

const BUY = [
  { t: '車を探す', d: '「車を探す」から、気になる車を見つけます。お気に入りに保存もできます。' },
  { t: 'メッセージで相談', d: '「出品者にメッセージを送る」で質問。現車確認や試乗の相談もできます。' },
  { t: 'エスクローで支払い', d: '代金はBUYMO（第三者）がいったんお預かり。車が届く前に売主に渡ることはありません。' },
  { t: '名義変更・受け取り', d: '名義変更も代行します。完了を確認してから、代金が売主に支払われます。' },
];

const NOTICES = ['新着メッセージ', '査定の結果', '取引の進み（入金・名義変更など）', '出品の確認のお知らせ'];

const FAQ = [
  { q: 'ログインは必要ですか？', a: 'LINEの中で開くと、LINEの情報で自動的にログインします。パスワードは要りません。パソコンなどで見るときは「LINEでログイン」を押すと、同じアカウントで使えます。' },
  { q: 'お金はかかりますか？', a: '査定・出品・メッセージは無料です。取引が成立したときの手数料は、それぞれの画面でご案内します。' },
  { q: 'LINEのお知らせを止めたいときは？', a: 'このトークを通知オフにするか、ブロックすると止まります。サイトのマイページの「お知らせ」でも確認できます。' },
  { q: 'メールで登録したアカウントと同じですか？', a: 'LINEでログインしたアカウントは、メールで登録したアカウントとは別になります。どちらか一方でご利用ください。' },
];

function Steps({ items }: { items: { t: string; d: string }[] }) {
  return (
    <ol className="space-y-3">
      {items.map((s, i) => (
        <li key={s.t} className="flex gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy-500 text-sm font-black text-white">{i + 1}</span>
          <span className="flex min-w-0 flex-col">
            <b className="text-navy-800">{s.t}</b>
            <span className="text-sm leading-relaxed text-slate-600">{s.d}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

export default function LineGuide() {
  return (
    <div className="-mx-4 -mt-6">
      <section className="bg-navy-800 px-5 pb-6 pt-7 text-white">
        <p className="text-xs font-bold tracking-widest text-accent-200">BUYMO × LINE</p>
        <h1 className="mt-1 text-2xl font-black leading-snug">LINEでの使い方ガイド</h1>
        <p className="mt-1 text-sm text-white/80">トークの下のメニューから、車を売る・買う・相談するがすべてできます。</p>
      </section>

      <div className="mx-auto flex max-w-xl flex-col gap-8 px-4 py-6">
        {/* メニューの見かた */}
        <section>
          <h2 className="mb-1 text-xl font-black text-navy-800">トークの下のメニュー</h2>
          <p className="mb-3 text-sm text-slate-600">BUYMOのトーク画面の下にある6つのボタンです。押すと、それぞれの画面が開きます。</p>
          <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1.5" aria-hidden="true">
            {MENU.map(({ key, icon: Icon, title, accent }) => (
              <div key={key} className={`flex flex-col items-center gap-1 rounded-lg px-1 py-2.5 text-center ${accent ? 'bg-accent-500 text-white' : 'bg-white text-navy-800'}`}>
                <Icon className={`h-5 w-5 ${accent ? 'text-white' : 'text-navy-500'}`} />
                <span className="text-[11px] font-black leading-tight">{title}</span>
                <span className={`text-[10px] font-bold ${accent ? 'text-white/80' : 'text-slate-400'}`}>{key}</span>
              </div>
            ))}
          </div>
          <ul className="space-y-2">
            {MENU.map(({ key, icon: Icon, title, href, text }) => {
              const body = (
                <>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-500"><Icon className="h-5 w-5" /></span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b className="text-navy-800"><span className="mr-1.5 text-xs text-slate-400">{key}</span>{title}</b>
                    <span className="text-sm leading-relaxed text-slate-600">{text}</span>
                  </span>
                  {href && <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-accent-600" />}
                </>
              );
              return (
                <li key={key}>
                  {href ? (
                    <Link href={href} className="card flex items-start gap-3 p-4 transition hover:shadow-md">{body}</Link>
                  ) : (
                    <div className="card flex items-start gap-3 p-4">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {/* 売る流れ */}
        <section className="card p-5">
          <h2 className="mb-4 text-xl font-black text-navy-800">車を売る流れ（買取）</h2>
          <Steps items={SELL} />
          <Link href="/listings/valuation" className="btn-accent mt-5 w-full">無料で査定する</Link>
          <p className="mt-3 text-xs leading-relaxed text-slate-500">
            自分で値段を決めて売りたいときは、
            <Link href="/sell" className="font-bold text-accent-600 underline">個人売買に出品</Link>
            もできます。買い手とのやりとりは「メッセージ」、代金は「エスクロー」で守られます。
          </p>
        </section>

        {/* 買う流れ */}
        <section className="card p-5">
          <h2 className="mb-4 text-xl font-black text-navy-800">車を買う流れ（個人売買）</h2>
          <Steps items={BUY} />
          <Link href="/listings" className="btn-primary mt-5 w-full">車を探す</Link>
          <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-slate-500">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-navy-500" />
            <span>エスクロー決済について詳しくは<Link href="/escrow" className="font-bold text-accent-600 underline">こちら</Link>。</span>
          </p>
        </section>

        {/* お知らせ */}
        <section className="rounded-[18px] bg-navy-50 p-5">
          <h2 className="mb-2 flex items-center gap-2 text-xl font-black text-navy-800"><BellRing className="h-5 w-5 text-navy-500" />このLINEに届くお知らせ</h2>
          <p className="mb-3 text-sm text-slate-600">LINEでログインしていると、次のようなお知らせがこのトークに届きます。お知らせの「開く」を押すと、その画面がすぐ開きます。</p>
          <ul className="grid grid-cols-2 gap-2">
            {NOTICES.map((n) => (
              <li key={n} className="rounded-xl bg-white px-3 py-2 text-sm font-bold text-navy-800">{n}</li>
            ))}
          </ul>
        </section>

        {/* よくある質問 */}
        <section>
          <h2 className="mb-3 text-xl font-black text-navy-800">よくある質問</h2>
          <div className="space-y-2">
            {FAQ.map((f) => (
              <details key={f.q} className="card p-4">
                <summary className="cursor-pointer font-bold text-navy-800">{f.q}</summary>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <Link href="/line" className="flex items-center justify-center gap-2 rounded-2xl bg-navy-800 px-5 py-4 font-black text-white">
          <LogIn className="h-5 w-5" /> LINEのホームへ
        </Link>
      </div>
    </div>
  );
}
