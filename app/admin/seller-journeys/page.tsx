import Link from 'next/link';
import { requireAdmin } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { SupabaseJourneyRepo } from '@/lib/seller-journey/live';
import { journeyConfig } from '@/lib/seller-journey/config';
import { STAGE_LABEL, deadlines, daysLeft, type Stage } from '@/lib/seller-journey/core';
import type { JourneyRow } from '@/lib/seller-journey/service';
import { selfTestAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: '査定提示〜出品（チャレンジ提案）' };

const fmt = (s: string | null) => (s ? new Date(s).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric' }) : '—');
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');

export default async function SellerJourneysPage({ searchParams }: { searchParams: Promise<{ test?: string }> }) {
  await requireAdmin();
  const { test } = await searchParams;
  let result: { ok: boolean; steps: { step: string; ok: boolean; detail?: string }[] } | null = null;
  try { result = test ? JSON.parse(Buffer.from(test, 'base64url').toString()) : null; } catch { result = null; }
  const repo = new SupabaseJourneyRepo();
  const ready = await repo.ready();
  const cfg = journeyConfig();
  const svc = createServiceClient() as any;
  const rows: (JourneyRow & { car: string })[] = [];
  if (ready) {
    const { data } = await svc.from('seller_journeys').select('*').order('updated_at', { ascending: false }).limit(300);
    const ids = (data ?? []).map((j: JourneyRow) => j.appraisal_id);
    const { data: apps } = ids.length ? await svc.from('appraisal_requests').select('id, maker, model, year').in('id', ids) : { data: [] };
    const car = new Map((apps ?? []).map((a: any) => [a.id, `${a.year}年 ${a.maker} ${a.model}`]));
    for (const j of (data ?? []) as JourneyRow[]) rows.push({ ...j, car: String(car.get(j.appraisal_id) ?? '') });
  }
  const now = new Date();
  const by = (s: Stage[]) => rows.filter((r) => s.includes(r.stage)).length;
  const offered = rows.filter((r) => r.offer).length;
  const chose = rows.filter((r) => r.choice).length;
  const challenged = rows.filter((r) => r.choice === 'challenge').length;
  const listed = rows.filter((r) => r.listing_started_at).length;
  const sold = by(['sold']);
  const ended = by(['sold', 'expired', 'guarantee', 'closed', 'lapsed']);
  const overdue = rows.filter((r) => r.next_contact_at && new Date(r.next_contact_at) < now && !['sold', 'guarantee', 'closed', 'lapsed', 'stopped', 'declined', 'buy_now'].includes(r.stage));

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold">査定提示〜出品（チャレンジ提案）</h1>
      {!ready && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">データベースの表（seller_journeys ほか）がまだありません。Vercel に SUPABASE_DB_URL を登録して再デプロイすると作られます。それまでこの流れは使えません（従来の査定提示は /admin/appraisals から使えます）。</p>}
      <p className="text-xs text-slate-500">機能フラグ SELLER_JOURNEY_MODE={cfg.mode}（off＝使わない／pilot＝担当者が試験運用にした案件だけお客様に表示／on＝全件）。提示は <Link href="/admin/appraisals" className="underline">査定依頼</Link> の各案件の「3つの金額で提示」から。</p>
      <div className="card space-y-2 p-4">
        <form action={selfTestAction} className="flex flex-wrap items-center gap-3">
          <button className="btn-outline text-sm" disabled={!ready}>社内テストを実行（本番DB・あなたのアカウント・送信は偽物の送り先で記録だけ）</button>
          <span className="text-xs text-slate-500">提示→選択→写真→条件→合意→出品→リマインダー→期限→保証を1件通し、終わったらテスト用の記録を消します。</span>
        </form>
        {result && (
          <div className={`rounded-lg p-3 text-sm ${result.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}>
            <p className="font-bold">{result.ok ? '社内テスト：すべて成功' : '社内テスト：失敗あり'}</p>
            <ul className="mt-1 space-y-0.5">{result.steps.map((s, i) => <li key={i}>{s.ok ? '✓' : '✗'} {s.step}{s.detail ? `（${s.detail}）` : ''}</li>)}</ul>
          </div>
        )}
      </div>
      <div className="grid gap-2 text-sm sm:grid-cols-6">
        {[
          ['提示', offered], ['選択済み', `${chose}（${pct(chose, offered)}）`], ['チャレンジ承諾率', pct(challenged, offered)],
          ['写真で止まっている', by(['photos'])], ['出品中', by(['listing'])], ['30日成約率', pct(sold, ended)],
          ['保証行使', `${by(['guarantee'])}（${pct(by(['guarantee']), ended)}）`], ['合意待ち', by(['terms'])], ['連絡期限切れ', overdue.length],
        ].map(([k, v]) => <div key={String(k)} className="card p-3"><p className="text-xs text-slate-500">{k}</p><p className="text-lg font-black">{v}</p></div>)}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-slate-500"><th className="p-2">お車</th><th>状態</th><th>選択</th><th>金額の期限</th><th>出品期限</th><th>次回連絡</th><th>買取との差額（見込み）</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const d = r.offer ? deadlines(r.offer, r.listing_started_at) : null;
              const late = r.next_contact_at && new Date(r.next_contact_at) < now;
              return (
                <tr key={r.id} className="border-t">
                  <td className="p-2"><Link href={`/admin/seller-journeys/${r.appraisal_id}`} className="font-bold text-navy-700 hover:underline">{r.car || r.appraisal_id.slice(0, 8)}</Link>{!r.pilot && <span className="ml-1 text-xs text-amber-700">非表示</span>}</td>
                  <td>{STAGE_LABEL[r.stage]}</td>
                  <td>{r.choice ?? '—'}</td>
                  <td>{d ? `${fmt(d.offerValidUntil)}（${daysLeft(d.offerValidUntil, now)}日）` : '—'}</td>
                  <td>{d?.listingUntil ? `${fmt(d.listingUntil)}（${daysLeft(d.listingUntil, now)}日）` : '—'}</td>
                  <td className={late ? 'font-bold text-red-700' : ''}>{fmt(r.next_contact_at)}</td>
                  <td className="tabular-nums">{r.terms ? `${r.terms.diffVsBuy.toLocaleString('ja-JP')}円` : r.offer ? `${r.offer.diffVsBuy.toLocaleString('ja-JP')}円` : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
