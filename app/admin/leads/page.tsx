import Link from 'next/link';
import { UserPlus } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { formatDateTime } from '@/lib/format';
import { adminSetLeadStatus, adminConvertLeadToDealer, adminSetLeadCampaign } from '@/app/admin/actions';
import { LEAD_WISH_LABEL, LEAD_STATUS_LABEL, LEAD_STATUS_CLS } from '@/lib/membership';
import { OFFER_INTERVALS_DAYS, campaignPlanForWish } from '@/lib/lead-campaign';
import { CIRCLED, PIPELINE_STAGES, fmtJstDay, isPipelineLead, needsAction, normalizeLead, trackOf } from '@/lib/lead-pipeline';
import { LeadPipelineCard, type CardLead } from '@/components/admin/LeadPipelineCard';

export const dynamic = 'force-dynamic';

type Row = {
  id: string; name: string | null; email: string | null; phone: string | null;
  business_type_wish: string | null; message: string | null; source: string | null;
  status: string; created_at: string; user_id: string | null;
  campaign_status?: string | null; offers_sent?: number | null; last_offer_at?: string | null;
};

const CAMPAIGN_META: Record<string, { label: string; cls: string }> = {
  active: { label: '配信中', cls: 'bg-teal-100 text-teal-700' },
  stopped: { label: '停止中', cls: 'bg-slate-100 text-slate-500' },
  converted: { label: '加盟済み（停止）', cls: 'bg-emerald-100 text-emerald-700' },
  done: { label: '配信完了', cls: 'bg-slate-100 text-slate-500' },
};

const NEXT: { status: string; label: string; cls: string }[] = [
  { status: 'contacted', label: '連絡済み', cls: 'border-blue-300 text-blue-700 hover:bg-blue-50' },
  { status: 'converted', label: '加盟', cls: 'border-emerald-300 text-emerald-700 hover:bg-emerald-50' },
  { status: 'closed', label: '見送り', cls: 'border-slate-300 text-slate-600 hover:bg-slate-50' },
];

const SOURCE_LABEL: Record<string, string> = {
  'fc-lp': 'バイモFC LP（/lp/fc）', fc: 'FCページ（/fc）', 'fc-seminar': '説明会ページ', 'for-shops': '掲載店ページ（/for-shops）',
  recruit: '募集ページ（/recruit）', seminar: 'セミナーページ', join: '申込ページ（/join）',
};

const DAY = 86_400_000;

/** ステップメール（旧ローンチ）の状態の文 */
function campaignTextOf(r: Row): string {
  const camp = r.campaign_status ?? 'active';
  if (camp === 'converted') return '加盟済み（停止）';
  if (camp === 'done') return '配信完了';
  if (camp === 'stopped') return '停止中';
  const plan = campaignPlanForWish(r.business_type_wish);
  if (!plan) return '対象外';
  const sent = r.offers_sent ?? 0;
  if (sent >= plan.intervalsDays.length) return '配信完了';
  const next = Date.parse(r.created_at) + plan.intervalsDays[sent] * DAY;
  return `配信中 ${sent}/${plan.intervalsDays.length}・次は申込${plan.intervalsDays[sent]}日後（${fmtJstDay(new Date(next).toISOString())}）`;
}

const FILTERS = ['all', 'need', ...PIPELINE_STAGES.map((s) => s.key), 'unreachable', 'lost', 'other'] as const;

export default async function AdminLeadsPage({ searchParams }: { searchParams: Promise<{ f?: string; error?: string }> }) {
  const sp = await searchParams;
  const filter = (FILTERS as readonly string[]).includes(sp.f ?? '') ? (sp.f as string) : 'all';
  const supabase = await createClient();
  const { data } = await supabase.from('dealer_leads').select('*').order('created_at', { ascending: false });
  const rows = (data ?? []) as Row[];
  // 段取りの列があるか（マイグレーション 20240812 の適用前は従来の表示だけにする）
  const probe = await supabase.from('dealer_leads').select('stage').limit(1);
  const pipelineReady = !probe.error;
  const now = Date.now();

  const pipelineRows = pipelineReady ? rows.filter((r) => isPipelineLead(r.business_type_wish, r.source)) : [];
  const otherRows = pipelineReady ? rows.filter((r) => !isPipelineLead(r.business_type_wish, r.source)) : rows;
  const cards: CardLead[] = pipelineRows.map((r) => ({
    ...normalizeLead(r as unknown as Record<string, unknown>),
    name: r.name, email: r.email, phone: r.phone, message: r.message,
    sourceLabel: SOURCE_LABEL[r.source ?? ''] ?? (r.source || '—'),
    wishLabel: LEAD_WISH_LABEL[r.business_type_wish ?? ''] ?? (r.business_type_wish || '加盟店希望'),
    track: trackOf(r.business_type_wish, r.source),
    campaignText: campaignTextOf(r),
  }));

  const counts: Record<string, number> = { all: cards.length, need: 0, unreachable: 0, lost: 0, other: otherRows.length };
  for (const s of PIPELINE_STAGES) counts[s.key] = 0;
  for (const c of cards) {
    if (c.side_state) counts[c.side_state]++; else counts[c.stage]++;
    if (needsAction(c, now)) counts.need++;
  }
  const shown = filter === 'other' ? [] : cards.filter((c) =>
    filter === 'all' ? true
      : filter === 'need' ? needsAction(c, now)
        : filter === 'lost' || filter === 'unreachable' ? c.side_state === filter
          : !c.side_state && c.stage === filter);
  const showOthers = !pipelineReady || filter === 'all' || filter === 'other';
  const chips: [string, string][] = [
    ['all', 'すべて'], ['need', '要対応'],
    ...PIPELINE_STAGES.map((s) => [s.key, `${CIRCLED[s.no - 1]}${s.short}`] as [string, string]),
    ['unreachable', '連絡つかず'], ['lost', '見送り'], ['other', 'プロ・相談'],
  ];
  const newOthers = otherRows.filter((r) => r.status === 'new').length;

  return (
    <div className="space-y-4">
      <h1 className="flex items-center gap-2 text-2xl font-black"><UserPlus className="h-6 w-6 text-navy-500" />加盟店・プロ希望</h1>
      {sp.error && <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-bold text-red-700">{sp.error}</p>}

      {!pipelineReady && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-bold text-red-700">
          段取り（①〜⑧）の表示には、データベースの更新（マイグレーション 20240812_dealer_lead_pipeline.sql）が必要です。適用されるまでは従来の表示です。
        </p>
      )}

      {pipelineReady && (
        <>
          <p className="text-xs text-slate-500">加盟店・掲載店の申込は「今の段階」と「次にやること」を見て、大きなボタンで1つずつ進めます。メール・LINE は送りません（文面をコピーして担当が送ります）。</p>
          {counts.need > 0 && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-700" data-part="need-alert">
              急ぎ・そろそろ対応が必要な申込が {counts.need} 件あります
            </p>
          )}
          <nav className="flex flex-wrap gap-1.5" aria-label="段階で絞り込む">
            {chips.map(([k, label]) => (
              <Link key={k} href={k === 'all' ? '/admin/leads' : `/admin/leads?f=${k}`} data-filter={k}
                className={`rounded-full border px-3 py-1 text-xs font-bold ${filter === k ? 'border-navy-600 bg-navy-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>
                {label}
                <span className={`ml-1 inline-block min-w-[18px] rounded-full px-1 text-center text-[11px] ${filter === k ? 'bg-white text-navy-700' : k === 'need' && counts.need ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-700'}`}>{counts[k] ?? 0}</span>
              </Link>
            ))}
          </nav>
          {filter !== 'other' && (
            shown.length === 0
              ? <p className="card p-8 text-center text-sm text-slate-500">この条件の申込はありません。</p>
              : <ul className="space-y-2" data-part="pipeline-list">{shown.map((c) => <LeadPipelineCard key={c.id} lead={c} now={now} />)}</ul>
          )}
        </>
      )}

      {showOthers && (
        <section className="space-y-2" data-part="legacy-list">
          {pipelineReady && <h2 className="pt-2 text-lg font-black">プロ（スキル提供）・相談の申込 <span className="text-xs font-normal text-slate-500">従来どおり</span></h2>}
          {newOthers > 0 && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-700">未対応の申込が {newOthers} 件あります</p>}
          {otherRows.length === 0 ? (
            <p className="card p-10 text-center text-sm text-slate-500">申込はまだありません。</p>
          ) : (
            <ul className="space-y-2">
              {otherRows.map((r) => <LegacyLeadCard key={r.id} r={r} />)}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

/** 従来のカード（プロ・相談の申込。マイグレーション前はすべての申込）。中身は変えていない。 */
function LegacyLeadCard({ r }: { r: Row }) {
  return (
    <li className="card p-4" data-legacy-lead={r.id}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-bold">
            {r.name ?? '—'}
            <span className={`badge ${LEAD_STATUS_CLS[r.status] ?? 'bg-slate-100 text-slate-500'}`}>{LEAD_STATUS_LABEL[r.status] ?? r.status}</span>
            {(() => {
              const camp = r.campaign_status ?? 'active';
              const cm = CAMPAIGN_META[camp] ?? CAMPAIGN_META.active;
              return (
                <span className={`badge ${cm.cls}`} title="買取オファー・ローンチ">
                  ローンチ: {cm.label}
                  {camp === 'active' && ` ${r.offers_sent ?? 0}/${OFFER_INTERVALS_DAYS.length}`}
                </span>
              );
            })()}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {LEAD_WISH_LABEL[r.business_type_wish ?? ''] ?? r.business_type_wish} ・ {formatDateTime(r.created_at)}
          </p>
          <p className="mt-1 text-sm text-slate-600">{r.email}{r.phone ? ` ／ ${r.phone}` : ''}</p>
          {r.message && <p className="mt-1 text-sm text-slate-500">{r.message}</p>}
          {r.source && <p className="mt-1 text-[11px] text-slate-400">流入元: {r.source}</p>}
        </div>
        <div className="flex flex-col items-end gap-1.5">
          {r.status !== 'converted' && (
            <form action={adminConvertLeadToDealer.bind(null, r.id)}>
              <button
                disabled={!r.user_id}
                title={r.user_id ? '' : '発行には本人の会員登録が必要です'}
                className="rounded-md bg-navy-600 px-3 py-1.5 text-xs font-black text-white hover:bg-navy-700 disabled:opacity-40"
              >
                加盟店として発行
              </button>
            </form>
          )}
          <div className="flex flex-wrap gap-1">
            {NEXT.map((n) => (
              <form key={n.status} action={adminSetLeadStatus.bind(null, r.id, n.status)}>
                <button disabled={r.status === n.status} className={`rounded-md border px-2.5 py-1 text-xs font-bold transition disabled:opacity-30 ${n.cls}`}>
                  {n.label}
                </button>
              </form>
            ))}
          </div>
          {/* ローンチ手動制御（配信中は停止、停止中は再開） */}
          {(r.campaign_status ?? 'active') === 'active' ? (
            <form action={adminSetLeadCampaign.bind(null, r.id, 'stopped')}>
              <button className="rounded-md border border-amber-300 px-2.5 py-1 text-xs font-bold text-amber-700 transition hover:bg-amber-50">
                ローンチ停止
              </button>
            </form>
          ) : (r.campaign_status ?? 'active') === 'stopped' ? (
            <form action={adminSetLeadCampaign.bind(null, r.id, 'active')}>
              <button className="rounded-md border border-teal-300 px-2.5 py-1 text-xs font-bold text-teal-700 transition hover:bg-teal-50">
                ローンチ再開
              </button>
            </form>
          ) : null}
        </div>
      </div>
    </li>
  );
}
