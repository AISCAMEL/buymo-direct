// 承認された下書きを、それぞれの投稿先に出す（承認制。ここが「確定操作」）。
//
// 環境変数（未設定のチャネルは「承認済み・手動投稿待ち」のまま止まり、管理画面に文面のコピーが出る）
//   Instagram（Meta Graph API）：IG_USER_ID・IG_ACCESS_TOKEN（長期トークン）・META_GRAPH_VERSION（任意・既定 v21.0）
//   Googleビジネスプロフィール：GBP_CLIENT_ID・GBP_CLIENT_SECRET・GBP_REFRESH_TOKEN・GBP_ACCOUNT_ID・GBP_LOCATION_ID
//
// メモ
// - 買取コラムは、このサイトの中で公開するだけ（status を published に）。
// - GBP の Q&A は Google 側で API での投稿ができないため、承認後に管理画面の文面を Googleマップ上で手動で投稿する。
import { revalidatePath } from 'next/cache';
import { updateDraft, type Draft, type GbpPostPayload, type InstagramPayload, type ReviewReplyPayload } from '@/lib/marketing/drafts';
import { ruleViolations } from '@/lib/marketing/content';

export type Integration = { key: string; label: string; connected: boolean; note: string };

export function integrations(): Integration[] {
  const has = (...k: string[]) => k.every((x) => !!process.env[x]?.trim());
  return [
    { key: 'ai', label: '文面の自動作成（Claude）', connected: has('ANTHROPIC_API_KEY') || has('OPENROUTER_API_KEY'), note: 'ANTHROPIC_API_KEY' },
    { key: 'instagram', label: 'Instagram 予約投稿', connected: has('IG_USER_ID', 'IG_ACCESS_TOKEN'), note: 'IG_USER_ID・IG_ACCESS_TOKEN' },
    { key: 'gbp', label: 'Googleビジネスプロフィール（投稿・写真・口コミ）', connected: has('GBP_CLIENT_ID', 'GBP_CLIENT_SECRET', 'GBP_REFRESH_TOKEN', 'GBP_ACCOUNT_ID', 'GBP_LOCATION_ID'), note: 'GBP_CLIENT_ID・GBP_CLIENT_SECRET・GBP_REFRESH_TOKEN・GBP_ACCOUNT_ID・GBP_LOCATION_ID' },
    { key: 'slack', label: '下書きができたら Slack に知らせる', connected: has('SLACK_KAITORI_WEBHOOK_URL'), note: 'SLACK_KAITORI_WEBHOOK_URL' },
  ];
}

// ── Instagram ────────────────────────────────────────────────────────

const graph = () => `https://graph.facebook.com/${process.env.META_GRAPH_VERSION?.trim() || 'v21.0'}`;

export async function publishInstagram(p: InstagramPayload): Promise<{ ok: boolean; id?: string; error?: string; manual?: boolean }> {
  const user = process.env.IG_USER_ID?.trim();
  const token = process.env.IG_ACCESS_TOKEN?.trim();
  if (!user || !token) return { ok: false, manual: true, error: 'Instagram が未接続（IG_USER_ID・IG_ACCESS_TOKEN）' };
  if (!p.imageUrl) return { ok: false, error: 'Instagram の投稿には画像（公開URL）が必要です' };
  const caption = [p.caption, p.hashtags.map((h) => `#${h}`).join(' ')].filter(Boolean).join('\n\n');
  const form = (o: Record<string, string>) => new URLSearchParams({ ...o, access_token: token });
  const c = await fetch(`${graph()}/${user}/media`, { method: 'POST', body: form({ image_url: p.imageUrl, caption }) });
  const cj = (await c.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
  if (!c.ok || !cj.id) return { ok: false, error: cj.error?.message ?? `media ${c.status}` };
  const pub = await fetch(`${graph()}/${user}/media_publish`, { method: 'POST', body: form({ creation_id: cj.id }) });
  const pj = (await pub.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
  if (!pub.ok || !pj.id) return { ok: false, error: pj.error?.message ?? `publish ${pub.status}` };
  return { ok: true, id: pj.id };
}

// ── Googleビジネスプロフィール ─────────────────────────────────────

async function gbpToken(): Promise<string | null> {
  const id = process.env.GBP_CLIENT_ID?.trim(); const secret = process.env.GBP_CLIENT_SECRET?.trim(); const refresh = process.env.GBP_REFRESH_TOKEN?.trim();
  if (!id || !secret || !refresh) return null;
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ client_id: id, client_secret: secret, refresh_token: refresh, grant_type: 'refresh_token' }),
  });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string };
  return j.access_token ?? null;
}

function gbpBase(): string | null {
  const a = process.env.GBP_ACCOUNT_ID?.trim(); const l = process.env.GBP_LOCATION_ID?.trim();
  return a && l ? `https://mybusiness.googleapis.com/v4/accounts/${a}/locations/${l}` : null;
}

async function gbpCall(path: string, init: { method: string; body?: unknown }): Promise<{ ok: boolean; json?: Record<string, unknown>; error?: string; manual?: boolean }> {
  const base = gbpBase(); const token = await gbpToken();
  if (!base || !token) return { ok: false, manual: true, error: 'Googleビジネスプロフィールが未接続（GBP_*）' };
  const r = await fetch(`${base}${path}`, {
    method: init.method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const json = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) return { ok: false, error: `GBP ${r.status}: ${JSON.stringify(json).slice(0, 200)}` };
  return { ok: true, json };
}

export async function publishGbpPost(p: GbpPostPayload) {
  const r = await gbpCall('/localPosts', {
    method: 'POST',
    body: {
      languageCode: 'ja',
      topicType: 'STANDARD',
      summary: p.summary,
      callToAction: { actionType: 'LEARN_MORE', url: p.ctaUrl },
      ...(p.imageUrl ? { media: [{ mediaFormat: 'PHOTO', sourceUrl: p.imageUrl }] } : {}),
    },
  });
  // 写真も「写真」タブに追加する（投稿とは別に残る）
  if (r.ok && p.imageUrl) await gbpCall('/media', { method: 'POST', body: { mediaFormat: 'PHOTO', locationAssociation: { category: 'ADDITIONAL' }, sourceUrl: p.imageUrl } }).catch(() => null);
  return r;
}

export async function publishReviewReply(p: ReviewReplyPayload) {
  if (!p.reviewId) return { ok: false, manual: true, error: '口コミIDがないため、Googleマップ上で手動で返信してください' };
  return gbpCall(`/reviews/${encodeURIComponent(p.reviewId)}/reply`, { method: 'PUT', body: { comment: p.reply } });
}

export type GbpReview = { reviewId: string; reviewer: string; rating: number; text: string; hasReply: boolean; createTime: string };

/** 最近の口コミ（返信のないもの）を取る。未接続なら null。 */
export async function fetchGbpReviews(): Promise<GbpReview[] | null> {
  const r = await gbpCall('/reviews?pageSize=50', { method: 'GET' });
  if (!r.ok) return r.manual ? null : [];
  const stars: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
  const list = (r.json?.reviews ?? []) as { reviewId: string; reviewer?: { displayName?: string }; starRating?: string; comment?: string; reviewReply?: unknown; createTime?: string }[];
  return list.map((x) => ({
    reviewId: x.reviewId, reviewer: x.reviewer?.displayName ?? 'お客様', rating: stars[x.starRating ?? ''] ?? 0,
    text: x.comment ?? '', hasReply: !!x.reviewReply, createTime: x.createTime ?? '',
  }));
}

// ── 承認済みの下書きを出す ─────────────────────────────────────────

/** 1件を公開・投稿する。成功で published、未接続なら approved のまま（手動投稿待ち）、失敗で failed。 */
export async function publishDraft(d: Draft): Promise<{ status: Draft['status']; message: string }> {
  const text = JSON.stringify(d.payload);
  const bad = ruleViolations(text);
  if (bad.length) {
    await updateDraft(d.id, { status: 'failed', result: { error: `文面のルール違反：${bad.join('／')}` } });
    return { status: 'failed', message: bad.join('／') };
  }
  const done = async (result: Record<string, unknown>) => {
    await updateDraft(d.id, { status: 'published', published_at: new Date().toISOString(), result });
    return { status: 'published' as const, message: '公開・投稿しました' };
  };
  const fail = async (error: string, manual?: boolean) => {
    if (manual) {
      await updateDraft(d.id, { result: { manual: true, note: error } });
      return { status: 'approved' as const, message: `${error}。文面をコピーして手動で投稿してください（投稿したら「手動で投稿済み」に）` };
    }
    await updateDraft(d.id, { status: 'failed', result: { error } });
    return { status: 'failed' as const, message: error };
  };

  switch (d.channel) {
    case 'kaitori_column': {
      const r = await done({ url: `https://kaitori.buymo.me/column/${(d.payload as { slug?: string }).slug}` });
      // 一覧・記事・サイトマップにすぐ反映する（通常は10分ごとの更新）
      try { revalidatePath('/api/kaitori-column'); revalidatePath('/api/kaitori-column/[slug]', 'page'); revalidatePath('/api/kaitori-sitemap'); } catch { /* 定期処理の外では無視 */ }
      return r;
    }
    case 'instagram': {
      const r = await publishInstagram(d.payload as unknown as InstagramPayload);
      return r.ok ? done({ id: r.id }) : fail(r.error ?? '投稿に失敗', r.manual);
    }
    case 'gbp_post': {
      const r = await publishGbpPost(d.payload as unknown as GbpPostPayload);
      return r.ok ? done({ name: r.json?.name, url: r.json?.searchUrl }) : fail(r.error ?? '投稿に失敗', r.manual);
    }
    case 'review_reply': {
      const r = await publishReviewReply(d.payload as unknown as ReviewReplyPayload);
      return r.ok ? done({ replied: true }) : fail(r.error ?? '返信に失敗', r.manual);
    }
    case 'gbp_qa':
      return fail('Q&A は API で投稿できません', true);
  }
}
