import Image from 'next/image';
import { ArrowRight, BookOpen, Car, ClipboardCheck, Gavel, JapaneseYen, MessagesSquare, ShieldCheck, Gift } from 'lucide-react';
import { AttributionCapture } from '@/components/AttributionCapture';
import { JoinLeadForm } from '@/components/JoinLeadForm';

// BUYMO加盟店募集（LP）。未経験者向け・PASONAの流れ（悩み→このままだと→解決→流れ→特典→申込み）。
// 費用はページに載せず、無料セミナーで説明する方針。
export const dynamic = 'force-static';
export const metadata = {
  title: 'BUYMO加盟店募集｜未経験から始める車の買取',
  description:
    '車業界がはじめてでも、BUYMOの看板と仕組みで車の買取を始められます。ノウハウは本部がまるごとお教えし、査定は本部がジャッジ、オークション出品は本部が代行。まずは無料オンラインセミナーへ。',
};

const PAINS = [
  '給料は上がらないのに、物価は上がっていく',
  '副業・独立したいが、何から始めればいいか分からない',
  '車は好き。でも査定や相場の知識がない',
  'お客様をどう集めればいいか分からない',
  '名義変更やお金のやり取りでトラブルが怖い',
  '在庫を抱えるほどの資金はない',
];

const SOLUTIONS: { pain: string; title: string; body: string }[] = [
  { pain: '何から始めればいいか分からない', title: 'オンラインの加盟店アカデミー', body: '動画と確認テストで、集客・出張査定・オンライン査定・販売まで一から学べます。' },
  { pain: '査定や相場の知識がない', title: '査定は本部がジャッジ', body: '外部査定システム（ユーストカーハイパー）で出した金額を本部が確認して返すので、高く買いすぎません。営業時間内は即答です。' },
  { pain: 'お客様の集め方が分からない', title: 'BUYMOの看板と集客のノウハウ', body: '看板・店舗QR・チラシの使い方までお教えします。' },
  { pain: '手続きやお金のトラブルが怖い', title: 'エスクロー決済と名義変更代行', body: '代金は第三者がお預かりし、名義変更は本部が代行します。' },
  { pain: '在庫を抱える資金がない', title: '本部の立て替え制度（要審査）', body: '手元の資金が足りないときは、審査のうえ本部が買取資金を立て替えます。' },
  { pain: '買い取っても売り先がない', title: '売り先は2つ', body: '業者オークションへの出品は本部が代行。またはBUYMOダイレクトに載せて、個人のお客様に直接売れます。' },
  { pain: 'ひとりだと続かない', title: '加盟店のコミュニティ', body: '加盟店仲間と本部に、いつでも質問・相談できます。' },
];

const FLOW = [
  { icon: BookOpen, step: '1 学ぶ', title: 'ノウハウ研修', body: '集客・査定・販売までの型を学ぶ' },
  { icon: Car, step: '2 仕入れる', title: '出張査定・オンライン査定', body: 'お客様のもとへ伺う、または写真で査定' },
  { icon: ClipboardCheck, step: '3 査定する', title: '本部がジャッジ', body: '外部査定システムの結果を本部が確認' },
  { icon: JapaneseYen, step: '4 買い取る', title: '資金は本部立て替えも', body: '資金が足りなければ、審査のうえ本部が立て替え' },
  { icon: Gavel, step: '5 売る', title: 'オークション or ダイレクト', body: 'オークションは本部が出品代行' },
];

const GIFTS = [
  { title: '出張査定トーク台本', body: '電話のかけ方から価格の伝え方まで' },
  { title: '査定チェックリスト（PDF）', body: '見落としやすい減点ポイント' },
  { title: '開業収支シミュレーション表', body: '月の台数から利益の目安を計算' },
  { title: '看板デザインを無料作成（加盟後）', body: '店舗QR入りの看板データ' },
];

const FAQ = [
  { q: '車の知識がまったくなくても大丈夫？', a: '研修と本部の査定ジャッジがあるので始められます。詳しくはセミナーでご説明します。' },
  { q: '副業でもできますか？', a: 'はい。出張査定やオンライン査定は、空いた時間に対応できます。' },
  { q: '費用はいくらかかりますか？', a: '加盟金・月額などの費用は、無料セミナーでくわしくご説明します。' },
  { q: 'セミナーで勧誘されますか？', a: '無理な勧誘はありません。全体像だけ聞きたい方も歓迎です。' },
];

export default function RecruitPage() {
  return (
    <div className="-mx-4 -mt-6">
      <AttributionCapture />

      {/* ヒーロー */}
      <section className="relative overflow-hidden bg-navy-800 text-white">
        <Image src="/images/buymo/dealer-atmosphere.webp" alt="" fill priority className="object-cover opacity-30" sizes="100vw" />
        <div className="relative mx-auto flex max-w-5xl flex-col gap-4 px-5 py-16 sm:py-24">
          <p className="text-xs font-black tracking-widest text-gold-500 sm:text-sm">BUYMO加盟店募集｜未経験から、ノウハウごと学べる車の買取</p>
          <h1 className="text-3xl font-black leading-tight sm:text-5xl">もう一つの収入を、<br />BUYMOの看板で。</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
            車業界がはじめてでも大丈夫。仕入れから販売まで、車の買取のノウハウを本部がまるごとお教えします。査定は本部に聞けて、資金（要審査）と売り先も本部が支えます。
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-4">
            <a href="#apply" className="inline-flex items-center gap-2 rounded-2xl bg-gold-500 px-6 py-4 text-base font-black text-navy-900 hover:opacity-90">
              無料セミナーに申し込む <ArrowRight className="h-5 w-5" />
            </a>
            <span className="text-xs text-white/80 sm:text-sm">
              参加費無料・オンライン・顔出し不要<br />
              <b className="text-gold-500">参加者全員に「はじめの一歩セット」をプレゼント</b>
            </span>
          </div>
        </div>
      </section>

      <div className="mx-auto flex max-w-5xl flex-col gap-14 px-5 py-14">
        {/* P：悩み */}
        <section aria-labelledby="pains" className="flex flex-col gap-5">
          <h2 id="pains" className="text-2xl font-black text-navy-800 sm:text-3xl">こんなお悩み、ありませんか？</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {PAINS.map((p) => (
              <li key={p} className="card px-5 py-4 font-bold text-navy-800">□ {p}</li>
            ))}
          </ul>
        </section>

        {/* A：このままだと */}
        <section aria-labelledby="agitation" className="rounded-[18px] bg-coral-50 p-6 sm:p-8">
          <h2 id="agitation" className="text-xl font-black text-navy-800 sm:text-2xl">ひとりで始めると、つまずくのはここです</h2>
          <p className="mt-3 text-sm leading-loose text-slate-700 sm:text-base">
            相場が分からず高く買ってしまう。集客にお金をかけても問い合わせが来ない。名義変更や代金の支払いでお客様ともめる。
            車の買取は、知識・集客・手続きの3つを<b>ひとりで全部</b>やろうとすると、続けるのが難しい仕事です。
          </p>
        </section>

        {/* S：解決 */}
        <section aria-labelledby="solution" className="flex flex-col gap-5">
          <h2 id="solution" className="text-2xl font-black text-navy-800 sm:text-3xl">その悩み、BUYMOの仕組みで解決できます</h2>
          <div className="card divide-y divide-slate-100 overflow-hidden">
            {SOLUTIONS.map((s) => (
              <div key={s.title} className="grid gap-2 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] sm:items-center sm:gap-6">
                <p className="text-sm font-bold text-slate-500">{s.pain}</p>
                <p className="text-sm leading-relaxed text-slate-700">
                  <b className="text-navy-800">{s.title}</b>。{s.body}
                </p>
              </div>
            ))}
          </div>

          <h3 className="mt-4 text-xl font-black text-navy-800">BUYMO加盟店の仕事の流れ</h3>
          <ol className="grid gap-3 sm:grid-cols-5">
            {FLOW.map(({ icon: Icon, step, title, body }) => (
              <li key={step} className="card flex flex-col gap-1 p-4">
                <Icon className="h-6 w-6 text-accent-600" />
                <span className="mt-1 text-xs font-black text-accent-600">{step}</span>
                <b className="text-navy-800">{title}</b>
                <span className="text-xs leading-relaxed text-slate-500">{body}</span>
              </li>
            ))}
          </ol>
          <p className="flex items-center gap-2 rounded-xl bg-accent-50 px-4 py-3 text-sm font-bold text-accent-700">
            <MessagesSquare className="h-4 w-4 shrink-0" />困ったときは、加盟店のコミュニティで仲間と本部にいつでも相談できます。
          </p>
        </section>

        {/* 実例は了承を得た加盟店から掲載。それまではモデルケース */}
        <section aria-labelledby="example" className="flex flex-col gap-4">
          <h2 id="example" className="text-2xl font-black text-navy-800 sm:text-3xl">1台あたりの流れ（モデルケース）</h2>
          <div className="card grid gap-4 p-6 text-sm leading-relaxed text-slate-700 sm:grid-cols-4">
            <p><b className="block text-navy-800">① 問い合わせ</b>看板QRなどから、出張査定の依頼が届く</p>
            <p><b className="block text-navy-800">② 査定</b>ユーストカーハイパーで査定し、本部がジャッジ</p>
            <p><b className="block text-navy-800">③ 買取</b>契約・書類・入金。資金が足りなければ立て替え（要審査）</p>
            <p><b className="block text-navy-800">④ 販売</b>オークション（本部代行）かBUYMOダイレクトで売る</p>
          </div>
          <p className="text-xs text-slate-500">加盟店の実例は、ご本人の了承を得たものから順に掲載します。</p>
        </section>

        {/* O：特典 */}
        <section aria-labelledby="gifts" className="rounded-[20px] border-2 border-gold-500 bg-white p-6 sm:p-8">
          <p className="flex items-center gap-2 text-xs font-black text-amber-800"><Gift className="h-4 w-4" />セミナー参加特典</p>
          <h2 id="gifts" className="mt-2 text-xl font-black text-navy-800 sm:text-2xl">参加した方全員に、はじめの一歩セットをプレゼント</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-4">
            {GIFTS.map((g, i) => (
              <li key={g.title} className="rounded-2xl bg-amber-50 p-4">
                <span className="text-xs font-black text-amber-800">特典{i + 1}</span>
                <b className="mt-1 block text-navy-800">{g.title}</b>
                <span className="text-xs text-amber-900">{g.body}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm font-bold text-accent-700">毎月開催・定員なし。特典は参加者全員にお渡しします。</p>
        </section>

        {/* A：申込み */}
        <section id="apply" aria-labelledby="applyh" className="grid gap-6 rounded-[20px] bg-navy-800 p-6 text-white sm:grid-cols-2 sm:p-8">
          <div className="flex flex-col gap-3">
            <h2 id="applyh" className="text-2xl font-black leading-snug">まずは無料セミナーで、<br />全体像だけでも。</h2>
            <p className="text-sm leading-relaxed text-white/80">加盟金・月額などの費用や始め方は、セミナーでご説明します。無理な勧誘はありません。</p>
            <p className="flex items-center gap-2 text-sm text-white/80"><ShieldCheck className="h-4 w-4 text-gold-500" />参加費無料・オンライン・顔出し不要</p>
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
