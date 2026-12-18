import Link from 'next/link';
import { MediaFrame, M, RelationBadge, ReviewNote } from '@/components/MediaMock';
import { ADD_FIELDS, MEDIA, RELATION_LABEL, shopById } from '@/lib/media-mock';

export const dynamic = 'force-static';
export const metadata = { title: `掲載店・加盟店の追加枠｜${MEDIA.name}（仮名）モック`, robots: { index: false, follow: false } };

const SLOTS = [
  { id: 'sample-franchise', where: '福島県・宮城県の地域ページ／軽自動車・ミニバン・事故車のジャンルページ' },
  { id: 'sample-listing', where: '福島県の地域ページ／軽自動車・SUVのジャンルページ' },
];

export default function MediaAddMock() {
  return (
    <MediaFrame current={`${M}/add`}>
      <section className="flex flex-col gap-3">
        <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">掲載店・加盟店の追加枠</h1>
        <p className="text-sm leading-relaxed text-slate-700">BUYMO掲載店・BUYMO加盟店が増えたとき、このメディアにどう載るかの見本です。掲載に費用が関わるお店には「PR」と表示し、順位は他のお店と同じ基準の点数だけで決めます。費用の有無で順位は変えません。</p>
        <p className="text-xs text-slate-600">このページから申込・送信はできません（モック）。</p>
      </section>

      <section className="flex flex-col gap-3" aria-label="表示の区分">
        <h2 className="text-xl font-black text-slate-900">表示の区分</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {(['self', 'franchise', 'listing'] as const).map((k) => (
            <div key={k} className="flex flex-col gap-1.5 rounded-xl border border-slate-200 bg-white p-4" data-relation={k}>
              <span className="w-fit rounded bg-slate-900 px-2 py-0.5 text-xs font-black text-white">{RELATION_LABEL[k]!.label}</span>
              <p className="text-sm text-slate-700">{RELATION_LABEL[k]!.note}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3" aria-label="追加した場合の載り方">
        <h2 className="text-xl font-black text-slate-900">追加した場合の載り方（サンプル）</h2>
        {SLOTS.map((s) => {
          const shop = shopById(s.id)!;
          return (
            <div key={s.id} className="flex flex-col gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-white p-4" data-slot={s.id}>
              <div className="flex flex-wrap items-center gap-2"><span className="font-black text-slate-900">{shop.name}</span><RelationBadge shop={shop} /></div>
              <p className="text-sm text-slate-700">自動で載るページ：{s.where}</p>
              <Link href={`${M}/shop/${shop.id}`} className="w-fit text-sm font-bold text-slate-900 underline">お店の詳細（サンプル）を見る</Link>
            </div>
          );
        })}
      </section>

      <section className="flex flex-col gap-3" aria-label="登録する項目">
        <h2 className="text-xl font-black text-slate-900">追加するときに入れる項目</h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="p-3">項目</th><th className="p-3">必須</th><th className="p-3">メモ</th></tr></thead>
            <tbody>{ADD_FIELDS.map((f) => <tr key={f.key} className="border-t border-slate-100"><td className="p-3 font-bold text-slate-900">{f.label}</td><td className="p-3">{f.required ? '必須' : '任意'}</td><td className="p-3 text-slate-600">{f.note}</td></tr>)}</tbody>
          </table>
        </div>
      </section>

      <section className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
        <h2 className="font-black text-slate-900">BUYMOへの掲載・加盟について</h2>
        <p>掲載店・加盟店の募集は BUYMO 本体のページで案内します（料金はページ前面に出さず、個別にご案内）。</p>
        <div className="flex flex-wrap gap-2">
          <Link href="/for-shops" className="rounded-lg border border-slate-900 px-3 py-2 font-bold text-slate-900">掲載店の募集（モック）</Link>
          <Link href="/for-shops?type=franchise" className="rounded-lg border border-slate-300 px-3 py-2 font-bold text-slate-700">加盟店の募集（モック）</Link>
        </div>
      </section>
      <ReviewNote>掲載店の問い合わせをBUYMOの窓口で受けるか、お店に直接つなぐか／再確認の期間</ReviewNote>
    </MediaFrame>
  );
}
