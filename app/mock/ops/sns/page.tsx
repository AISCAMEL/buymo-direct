/* eslint-disable @next/next/no-img-element */
import { OpsFrame, OPS } from '@/components/OpsMock';
import { PREPARED_INSTAGRAM, fullCaption, lintPost } from '@/lib/marketing/prepared-instagram';
import { PRESS_DRAFT, PRESS_MEDIA, PRESS_EXCLUDED, PRESS_TODO } from '@/lib/marketing/prepared-press';
import { preparedColumn } from '@/lib/marketing/prepared-columns';

export const dynamic = 'force-static';
export const metadata = { title: 'Instagram・プレスリリース・記事の公開準備（モック）｜BUYMO', robots: { index: false, follow: false } };

export default function SnsMock() {
  const col = preparedColumn('takaku-uru');
  return (
    <OpsFrame current={`${OPS}/sns`} title="Instagram・プレスリリース・記事の公開準備" lead="すべて準備のみです。アカウント連携の変更・投稿・アーカイブ・外部への送信・記事の公開はしていません。公開には本人の操作と承認が必要です。">
      <section className="flex flex-col gap-2">
        <h2 className="h-accent text-lg font-black text-navy-800">Instagram（1案・9枚）</h2>
        <ul className="grid grid-cols-3 gap-1 sm:gap-2" data-ig-grid>
          {[...PREPARED_INSTAGRAM].reverse().map((p) => (
            <li key={p.n} className="overflow-hidden rounded-md bg-slate-100"><img src={p.image} alt={p.headline} width={1080} height={1350} className="aspect-[3/4] w-full object-cover" loading="lazy" /></li>
          ))}
        </ul>
        <p className="text-xs text-slate-500">投稿した後のグリッドの見え方（最後に投稿する9が左上）。</p>
        <details className="card p-4 text-sm"><summary className="cursor-pointer font-black text-navy-800">キャプション（9本）</summary>
          <ol className="mt-2 flex flex-col gap-3">{PREPARED_INSTAGRAM.map((p) => { const e = lintPost(p); return <li key={p.n}><b>{p.n}. {p.headline}</b>{e.length ? <span className="ml-2 text-coral-700">{e.join('・')}</span> : <span className="ml-2 text-xs text-leaf-700">表現の確認OK</span>}<p className="mt-1 whitespace-pre-wrap break-words text-slate-600">{fullCaption(p)}</p></li>; })}</ol>
        </details>
      </section>
      <section className="card flex flex-col gap-2 p-4 text-sm">
        <h2 className="font-black text-navy-800">プレスリリース（無料媒体のみ・未送信）</h2>
        <p className="font-bold">{PRESS_DRAFT.title}</p>
        <p className="text-slate-600">{PRESS_DRAFT.lead}</p>
        <ul className="list-disc pl-5 text-slate-600">{PRESS_DRAFT.points.map((x) => <li key={x}>{x}</li>)}</ul>
        <p className="mt-1 text-xs"><b>媒体：</b>{PRESS_MEDIA.map((m) => `${m.verdict}：${m.name}（${m.cost}）`).join('／')}</p>
        <p className="text-xs text-slate-500">使わない：{PRESS_EXCLUDED.join('／')}</p>
        <p className="text-xs"><b>本人が決めること：</b>{PRESS_TODO.join('・')}</p>
      </section>
      <section className="card flex flex-col gap-2 p-4 text-sm">
        <h2 className="font-black text-navy-800">記事「{col?.label ?? '車を高く売る方法は？'}」</h2>
        <ul className="list-disc pl-5">
          <li>ログインなしの確認：本文・画像・OGP は本番の配信で取得できることを確認済み（12/17）</li>
          <li>公開の手順：/admin/marketing → 用意済み記事を下書き登録 → 承認 → 今すぐ公開（本人のログインが必要）</li>
          <li>公開先：kaitori.buymo.me/column/takaku-uru</li>
          <li>検索結果のタイトルがすぐ変わることは保証できません</li>
        </ul>
      </section>
    </OpsFrame>
  );
}
