import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/admin';
import { SupabaseStore } from '@/lib/leads/store';
import { OPEN_STATUSES, isDeletedLead, type Job, type Lead } from '@/lib/leads/types';
import { SupabaseBlockStore, blockChoices, blockedMark, matchBlock, type InquiryBlock } from '@/lib/leads/blocks';
import { parseInquiryResult } from '@/lib/leads/admin-result';
import { BlockConfirmView } from '../../BlockConfirmView';

export const dynamic = 'force-dynamic';
export const metadata = { title: '申込の相手をブロック', robots: { index: false, follow: false } };

const isId = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** 送信記録に残っている「お客様が入力した内容」（社内通知と同じ行）を取り出す */
function contentLines(jobs: Job[]): { lines: string[]; entry: string | null; source: string | null } {
  for (const j of jobs) {
    const i = (j.payload as { i?: { lines?: unknown; entry?: unknown; source?: unknown } })?.i;
    if (i && Array.isArray(i.lines)) return { lines: i.lines.map(String), entry: i.entry ? String(i.entry) : null, source: i.source ? String(i.source) : null };
  }
  return { lines: [], entry: null, source: null };
}

/** ブロックの確認画面：対象（申込者・連絡先・内容）と、選んだ対象に当たる他の申込（影響範囲）を見せてから登録する */
export default async function BlockConfirmPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ r?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const sp = await searchParams;
  if (!isId(id)) notFound();
  const store = new SupabaseStore();
  if (!(await store.ready())) notFound();
  const lead = await store.getLead(id);
  if (!lead) notFound();
  const blocks = new SupabaseBlockStore();
  const blocksReady = await blocks.ready();
  const active: InquiryBlock[] = blocksReady ? await blocks.active().catch(() => []) : [];
  const jobs = await store.jobsForLead(lead.id);
  const content = contentLines(jobs);
  const result = parseInquiryResult(sp.r);
  const mark = blockedMark(lead);

  const choices = await Promise.all(blockChoices(lead).map(async (c) => {
    const already = c.value ? active.find((b) => b.kind === c.kind && b.value === c.value) ?? null : null;
    let others: Lead[] = [];
    if (c.value && !c.disabled) others = (await store.listLeadsMatching(c.kind, c.value, 50).catch(() => [])).filter((l) => l.id !== lead.id && !isDeletedLead(l));
    return { ...c, already, others, openOthers: others.filter((l) => OPEN_STATUSES.includes(l.status)).length };
  }));
  const hit = matchBlock(active, { email: lead.email_norm, phone: lead.phone_norm });

  return <BlockConfirmView lead={lead} content={content} result={result} mark={mark} hit={hit} blocksReady={blocksReady} choices={choices} />;
}
