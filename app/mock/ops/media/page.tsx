import { OpsFrame, OPS } from '@/components/OpsMock';
import { SAMPLE_MEDIA, MEDIA_KIND_LABEL, MEDIA_STATE_LABEL, SHOP_CLASS_LABEL, RANKING_CRITERIA, rank, validateMedia } from '@/lib/ops/media';
import { REVIEW_SAFEGUARDS, reviewSchedule, suspicious, type ReviewSubmission } from '@/lib/ops/reviews';
import { jpDateTime } from '@/lib/ops/sample-date';

export const dynamic = 'force-static';
export const metadata = { title: 'メディア管理と口コミ（モック）｜BUYMO', robots: { index: false, follow: false } };

const SHOPS = [
  { id: 'S1', name: '見本店C', shopClass: 'listing' as const, sponsored: false, scores: { area: 3, docs: 4, response: 3, verified_reviews: 2 } },
  { id: 'S2', name: '見本店H', shopClass: 'franchise' as const, sponsored: false, scores: { area: 4, docs: 4, response: 4, verified_reviews: 3 } },
  { id: 'S3', name: '見本店J', shopClass: 'listing' as const, sponsored: true, scores: { area: 5, docs: 5, response: 5, verified_reviews: 5 } },
];
const REV: ReviewSubmission[] = [
  { id: 'R1', targetId: 'S1', transactionId: 'T-1', transactionCompleted: true, authorContact: 'a@example.com', deviceId: 'd1', stars: 4, body: '書類の説明がていねいでした。' },
  { id: 'R2', targetId: 'S1', transactionId: null, transactionCompleted: false, authorContact: 'staff@example.com', deviceId: 'd-shop', stars: 5, body: 'とても良いお店です。' },
];
const STAFF = [{ targetId: 'S1', contacts: ['staff@example.com'], deviceIds: ['d-shop'] }];

export default function MediaMock() {
  const r = rank(SHOPS);
  const sched = reviewSchedule(new Date('2026-12-10T10:00:00+09:00'));
  return (
    <OpsFrame current={`${OPS}/media`} title="メディア管理と口コミ" lead="比較ページ・記事・店舗情報・ランキング・エリア/ジャンルを「下書き → 確認 → 公開予約 → 公開」で管理します。根拠のない最上級表現・PR表示の漏れ・掲載店と加盟店の混同は確認で止めます。公開の操作はしていません。">
      <section className="flex flex-col gap-2">
        <h2 className="h-accent text-lg font-black text-navy-800">コンテンツと公開前の確認</h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[560px] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="w-[8.5rem] p-2.5">種類</th><th className="p-2.5">タイトル</th><th className="w-[6rem] whitespace-nowrap p-2.5">状態</th><th className="p-2.5">確認の結果</th></tr></thead>
          <tbody>{SAMPLE_MEDIA.map((m) => { const e = validateMedia(m); return <tr key={m.id} className="border-t border-slate-100 align-top"><td className="p-2.5"><span className="whitespace-nowrap">{MEDIA_KIND_LABEL[m.kind]}</span>{m.shopClass && <span className="block text-xs text-slate-500">{SHOP_CLASS_LABEL[m.shopClass]}</span>}</td><td className="p-2.5 font-bold text-navy-800">{m.title}</td><td className="whitespace-nowrap p-2.5">{MEDIA_STATE_LABEL[m.state]}</td><td className={`p-2.5 ${e.length ? 'text-coral-700' : 'text-leaf-700'}`}>{e.length ? e.join('／') : '問題なし'}</td></tr>; })}</tbody>
        </table></div>
      </section>
      <div className="grid items-start gap-3 md:grid-cols-2">
        <section className="card p-4 text-sm">
          <h3 className="font-black text-navy-800">ランキング（公開する基準で並べる）</h3>
          <p className="mt-1 text-xs text-slate-500">基準：{RANKING_CRITERIA.map((c) => c.label).join('・')}（重みは同じ）</p>
          <ol className="mt-1 list-decimal pl-5">{r.ranked.map((x) => <li key={x.id}>{x.name}（{SHOP_CLASS_LABEL[x.shopClass]}）</li>)}</ol>
          <p className="mt-2 text-xs">PR枠（ランキングとは別に「PR」と表示）：{r.pr.map((x) => x.name).join('・')}</p>
        </section>
        <section className="card p-4 text-sm">
          <h3 className="font-black text-navy-800">口コミの依頼と虚偽の防止</h3>
          <p className="mt-1">依頼する日（完了 12/10 の場合）：{sched.map((d) => jpDateTime(d.toISOString())).join('／')}</p>
          <p className="mt-1">Googleの口コミへの案内は、星の数に関係なく全員に同じように出します（選別しない）。</p>
          <ul className="mt-2 flex flex-col gap-0.5">{REV.map((x) => { const f = suspicious(x, STAFF, REV); return <li key={x.id}>{x.id}：{f.length ? `掲載前に確認（${f.join('・')}）` : '取引確認済み'}</li>; })}</ul>
          <ul className="mt-2 list-disc pl-5 text-xs text-slate-600">{REVIEW_SAFEGUARDS.map((s) => <li key={s}>{s}</li>)}</ul>
        </section>
      </div>
    </OpsFrame>
  );
}
