// 買取集客の承認キュー（public.marketing_drafts）。
// どのチャネルも「下書き（draft）→ 承認（approved・予定日時つき）→ 公開/投稿（published）」。
// 承認されていないものは、公開・送信・投稿されない。
import { createServiceClient } from '@/lib/supabase/service';

export const CHANNELS = ['kaitori_column', 'instagram', 'gbp_post', 'gbp_qa', 'review_reply'] as const;
export type Channel = (typeof CHANNELS)[number];
export type DraftStatus = 'draft' | 'approved' | 'published' | 'rejected' | 'failed';

export const CHANNEL_LABEL: Record<Channel, string> = {
  kaitori_column: '買取コラム（kaitori.buymo.me/column）',
  instagram: 'Instagram 投稿',
  gbp_post: 'Googleビジネスプロフィール 投稿',
  gbp_qa: 'Googleビジネスプロフィール Q&A',
  review_reply: '口コミへの返信',
};

export type KaitoriColumnPayload = {
  slug: string; title: string; meta: string; html: string; genre?: string | null;
  faqs: { q: string; a: string }[]; keywords: string[];
  /** SNS共有（OGP）画像。kaitori.buymo.me 内のパス（例：/images/kaitori/blog/xxx.jpg）。無いときは買取LPの共通画像 */
  ogImage?: string | null;
  /** 記事の先頭に出す画像（アイキャッチ） */
  eyecatch?: { src: string; alt: string; width: number; height: number } | null;
};
export type InstagramPayload = { caption: string; hashtags: string[]; imageUrl?: string | null; link?: string | null; from?: string };
export type GbpPostPayload = { summary: string; ctaUrl: string; imageUrl?: string | null };
export type GbpQaPayload = { question: string; answer: string };
export type ReviewReplyPayload = { reviewId?: string | null; reviewer?: string | null; rating?: number | null; reviewText: string; reply: string };

export type Draft<P = Record<string, unknown>> = {
  id: string;
  channel: Channel;
  status: DraftStatus;
  title: string | null;
  payload: P;
  source_ref: string | null;
  scheduled_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  published_at: string | null;
  result: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
};

const TABLE = 'marketing_drafts';

export async function tableReady(): Promise<boolean> {
  try {
    const { error } = await createServiceClient().from(TABLE).select('id').limit(1);
    return !error;
  } catch {
    return false;
  }
}

export async function listDrafts(opts: { channel?: Channel; status?: DraftStatus[]; limit?: number } = {}): Promise<Draft[]> {
  try {
    let q = createServiceClient().from(TABLE).select('*').order('created_at', { ascending: false }).limit(opts.limit ?? 100);
    if (opts.channel) q = q.eq('channel', opts.channel);
    if (opts.status?.length) q = q.in('status', opts.status);
    const { data, error } = await q;
    if (error) return [];
    return (data ?? []) as Draft[];
  } catch {
    return [];
  }
}

export async function getDraft(id: string): Promise<Draft | null> {
  const { data } = await createServiceClient().from(TABLE).select('*').eq('id', id).maybeSingle();
  return (data as Draft | null) ?? null;
}

/** 下書きを作る。同じ元（source_ref）からは二度作らない（null を返す）。 */
export async function createDraft(d: { channel: Channel; title?: string | null; payload: Record<string, unknown>; source_ref?: string | null }): Promise<Draft | null> {
  const { data, error } = await createServiceClient()
    .from(TABLE)
    .insert({ channel: d.channel, title: d.title ?? null, payload: d.payload, source_ref: d.source_ref ?? null, status: 'draft' })
    .select('*')
    .maybeSingle();
  if (error) {
    if (/duplicate key|unique/i.test(error.message)) return null;
    throw new Error(error.message);
  }
  return data as Draft;
}

export async function updateDraft(id: string, patch: Partial<Pick<Draft, 'status' | 'title' | 'payload' | 'scheduled_at' | 'approved_by' | 'approved_at' | 'published_at' | 'result'>>): Promise<void> {
  const { error } = await createServiceClient().from(TABLE).update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new Error(error.message);
}

/** 承認済みで、予定日時を過ぎたもの（投稿の対象） */
/** 承認済みで予定日時が来たもの。since を渡すと、それより前の予約分は含めない */
export async function dueApproved(now = new Date(), since?: Date): Promise<Draft[]> {
  try {
    const { data, error } = await createServiceClient()
      .from(TABLE)
      .select('*')
      .eq('status', 'approved')
      .or(since
        ? `and(scheduled_at.is.null,approved_at.gte.${since.toISOString()}),and(scheduled_at.gte.${since.toISOString()},scheduled_at.lte.${now.toISOString()})`
        : `scheduled_at.is.null,scheduled_at.lte.${now.toISOString()}`)
      .order('scheduled_at', { ascending: true })
      .limit(30);
    if (error) return [];
    return (data ?? []) as Draft[];
  } catch {
    return [];
  }
}

/** 公開済みの買取コラム（kaitori.buymo.me/column） */
export async function publishedKaitoriColumns(limit = 100): Promise<Draft<KaitoriColumnPayload>[]> {
  try {
    const { data, error } = await createServiceClient()
      .from(TABLE)
      .select('*')
      .eq('channel', 'kaitori_column')
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .limit(limit);
    if (error) return [];
    return (data ?? []) as Draft<KaitoriColumnPayload>[];
  } catch {
    return [];
  }
}

export async function kaitoriColumnBySlug(slug: string): Promise<Draft<KaitoriColumnPayload> | null> {
  try {
    const { data, error } = await createServiceClient()
      .from(TABLE).select('*').eq('channel', 'kaitori_column').eq('status', 'published').eq('payload->>slug', slug).maybeSingle();
    if (error) return null;
    return (data as Draft<KaitoriColumnPayload> | null) ?? null;
  } catch {
    return null;
  }
}
