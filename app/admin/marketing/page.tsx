import { requireAdmin } from '@/lib/admin';
import { CHANNEL_LABEL, listDrafts, tableReady } from '@/lib/marketing/drafts';
import { integrations } from '@/lib/marketing/publish';
import { AdminMarketing } from '@/components/AdminMarketing';
import { Megaphone, AlertTriangle } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function AdminMarketingPage() {
  await requireAdmin();
  const ready = await tableReady();
  const drafts = ready ? await listDrafts({ limit: 150 }) : [];
  const ints = integrations();
  const tracking = [
    ['GA4', 'NEXT_PUBLIC_GA4_ID'], ['Google 広告', 'NEXT_PUBLIC_GADS_ID'], ['Google 広告 申込ラベル', 'NEXT_PUBLIC_GADS_LEAD_LABEL'], ['Meta ピクセル', 'NEXT_PUBLIC_META_PIXEL_ID'],
  ].map(([label, key]) => ({ label, key, on: !!process.env[key]?.trim() }));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black"><Megaphone className="h-6 w-6 text-accent-600" /> 買取集客（承認キュー）</h1>
        <p className="text-sm text-slate-500">
          買取コラム・Instagram・Googleビジネスプロフィール（投稿・Q&A）・口コミ返信の下書きを、毎週（月曜）と毎日（口コミ）自動で作ります。
          <b>公開・投稿されるのは「承認」したものだけ</b>です。承認時に日時を入れると、その日時以降の毎日の処理（17時ごろ）で公開・投稿します。
        </p>
      </div>
      {!ready && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>下書きを保存する表（marketing_drafts）がまだありません。<a className="font-bold underline" href="/admin/migrations">データベースの更新</a>で 20240807_marketing_drafts.sql を適用してください。</p>
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="card p-4">
          <h2 className="mb-2 text-sm font-black text-navy-800">投稿先の接続</h2>
          <ul className="space-y-1 text-sm">
            {ints.map((i) => <li key={i.key}>{i.connected ? '✅' : '⚪'} {i.label}{!i.connected && <span className="ml-1 text-xs text-slate-500">（未接続：{i.note}）</span>}</li>)}
          </ul>
          <p className="mt-2 text-xs text-slate-500">未接続の投稿先は、承認後に文面をコピーして手動で投稿し、「手動で投稿済み」を押します。GBP の Q&A は API で投稿できないため常に手動です。</p>
        </div>
        <div className="card p-4">
          <h2 className="mb-2 text-sm font-black text-navy-800">広告の計測（LP のコンバージョン）</h2>
          <ul className="space-y-1 text-sm">{tracking.map((t) => <li key={t.key}>{t.on ? '✅' : '⚪'} {t.label} <span className="text-xs text-slate-500">{t.key}</span></li>)}</ul>
          <p className="mt-2 text-xs text-slate-500">計測するもの：申込完了（generate_lead／Lead）・かんたん査定の結果表示・電話タップ・LINEタップ。ID を入れて再デプロイすると LP で動きます。</p>
        </div>
      </div>
      <AdminMarketing drafts={drafts} labels={CHANNEL_LABEL} ready={ready} />
    </div>
  );
}
