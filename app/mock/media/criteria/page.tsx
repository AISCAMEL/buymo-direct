import { MediaFrame, M, ReviewNote } from '@/components/MediaMock';
import { CRITERIA, MEDIA, NEEDS_REVIEW, RELATION_LABEL } from '@/lib/media-mock';

export const dynamic = 'force-static';
export const metadata = { title: `ランキングの基準｜${MEDIA.name}（仮名）モック`, robots: { index: false, follow: false } };

const ADD_STEPS = [
  'お店の情報を登録（名前・対応する都道府県・ジャンル・メディアとの関係：自社／加盟店／掲載店／関係なし）',
  '公式サイトで基準の項目を確認し、「あり／なし／未確認」と出どころ・確認日を入れる',
  '必須の項目（事業者情報）が確認できたら、自動で順位が付く。地域・ジャンルのページにも自動で載る',
  '加盟店・掲載店は「PR」表示が自動で付く。費用の有無で点数・順位は変わらない',
  '確認日から一定期間（例：6か月・要確認）たったら再確認。未確認に戻った項目は0点',
];

export default function MediaCriteriaMock() {
  return (
    <MediaFrame current={`${M}/criteria`}>
      <section className="flex flex-col gap-3">
        <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">ランキングの基準</h1>
        <p className="text-sm leading-relaxed text-slate-700">順位は、公式サイトで誰でも確かめられる事実だけを点数にして決めます。口コミ・満足度・買取額の比較は使いません。費用を受け取っているかどうかで、点数や順位は変えません。</p>
        <ReviewNote>配点はすべて仮置きです。公開前に確定し、変更したときは変更日と内容をこのページに書きます</ReviewNote>
      </section>

      <section aria-labelledby="t" className="flex flex-col gap-2">
        <h2 id="t" className="text-xl font-black text-slate-900">基準と配点（合計100点）</h2>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="px-3 py-2">基準</th><th className="px-3 py-2">配点</th><th className="px-3 py-2">見ること</th><th className="px-3 py-2">確かめ方</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {CRITERIA.map((c) => <tr key={c.key}><td className="px-3 py-2 font-bold">{c.label}{c.required && <span className="ml-1 rounded bg-slate-900 px-1 text-[10px] text-white">必須</span>}</td><td className="px-3 py-2 tabular-nums">{c.points}点</td><td className="px-3 py-2">{c.how}</td><td className="px-3 py-2 text-slate-600">{c.check}</td></tr>)}
            </tbody>
          </table>
        </div>
        <ul className="list-disc pl-5 text-sm text-slate-700">
          <li>未確認の項目は0点。必須の項目が未確認のお店は、順位を付けず「確認中」として載せます。</li>
          <li>同じ点数のお店は同じ順位です。「No.1」「最高値」などの表示はしません。</li>
        </ul>
      </section>

      <section aria-labelledby="pr" className="flex flex-col gap-2">
        <h2 id="pr" className="text-xl font-black text-slate-900">運営・PR表示の考え方</h2>
        <ul className="flex flex-col gap-2 text-sm">
          {(Object.entries(RELATION_LABEL) as [string, { label: string; note: string } | null][]).map(([k, v]) => (
            <li key={k} className="rounded-xl border border-slate-200 bg-white p-3"><b>{v ? v.label : '表示なし（他社・関係なし）'}</b><span className="mt-1 block text-slate-600">{v ? v.note : 'BUYMOと契約・費用のやり取りが無いお店。掲載は許諾を得てから'}</span></li>
          ))}
        </ul>
        <p className="text-sm text-slate-700">表示はお店の名前のすぐ近くに出し、すべてのページの上部に「運営：BUYMO」と明記します（ステルスマーケティング規制への対応）。</p>
      </section>

      <section aria-labelledby="data" className="flex flex-col gap-2" data-plan="data">
        <h2 id="data" className="text-xl font-black text-slate-900">企画：加盟店・掲載店が増えたときの追加方法</h2>
        <p className="text-sm text-slate-700">お店1件＝1つのデータ（対応する都道府県・ジャンル・関係・基準の事実・出どころ・確認日）。地域別・ジャンル別のページは、このデータから自動で作ります。</p>
        <ol className="list-decimal pl-5 text-sm text-slate-700">{ADD_STEPS.map((s) => <li key={s} className="mt-1">{s}</li>)}</ol>
        <p className="text-xs text-slate-600">データの置き場所（案）：はじめはコード内の一覧、件数が増えたら管理画面とデータベースへ。加盟店・掲載店は BUYMO の店舗データ（区分つき）とつなぐ想定。</p>
      </section>

      <section aria-labelledby="rv" className="flex flex-col gap-2">
        <h2 id="rv" className="text-xl font-black text-slate-900">要確認の一覧</h2>
        <ul className="flex flex-col gap-2">{NEEDS_REVIEW.map((n) => <li key={n}><ReviewNote>{n}</ReviewNote></li>)}</ul>
      </section>
    </MediaFrame>
  );
}
