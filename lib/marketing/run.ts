// 買取集客の定期処理（/api/cron/marketing から毎日呼ばれる）。
// - 毎週月曜（日本時間）：買取コラム1本・GBP投稿1本・GBP Q&A 3件・Instagram 投稿（最新の公開コラムから）の下書きを作る
// - 毎日：GBP の新しい口コミ（返信なし）に返信案を作る／承認済みで予定日時を過ぎたものを公開・投稿する
// 下書きができたら Slack（#車買取）に知らせる。公開・投稿は承認されたものだけ。
import { KAITORI_ORIGIN } from '@/lib/kaitori-genres';
import { createDraft, dueApproved, publishedKaitoriColumns, tableReady, type Draft } from '@/lib/marketing/drafts';
import { aiReady, draftGbpPost, draftGbpQas, draftInstagram, draftKaitoriColumn, draftReviewReply } from '@/lib/marketing/content';
import { fetchGbpReviews, publishDraft } from '@/lib/marketing/publish';

export function weekKey(d = new Date()): string {
  const j = new Date(d.getTime() + 9 * 3600_000);
  const day = (j.getUTCDay() + 6) % 7; // 月=0
  const monday = new Date(Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate() - day));
  return monday.toISOString().slice(0, 10);
}

export function isWeeklyDay(d = new Date()): boolean {
  return new Date(d.getTime() + 9 * 3600_000).getUTCDay() === 1;
}

async function notifySlack(text: string) {
  const url = process.env.SLACK_KAITORI_WEBHOOK_URL?.trim();
  if (!url || !/^https:\/\/hooks\.slack\.com\//.test(url)) return;
  await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) }).catch(() => null);
}

export type RunReport = { ok: boolean; created: string[]; published: string[]; errors: string[]; skipped?: string };

export async function generateWeekly(now = new Date(), force = false): Promise<{ created: string[]; errors: string[] }> {
  const created: string[] = []; const errors: string[] = [];
  if (!force && !isWeeklyDay(now)) return { created, errors };
  const wk = weekKey(now);
  const tryMake = async (label: string, fn: () => Promise<Draft | null>) => {
    try { const d = await fn(); if (d) created.push(`${label}：${d.title ?? d.id}`); } catch (e) { errors.push(`${label}：${e instanceof Error ? e.message : e}`); }
  };
  await tryMake('買取コラム', async () => {
    const p = await draftKaitoriColumn();
    return createDraft({ channel: 'kaitori_column', title: p.title, payload: p, source_ref: `week-${wk}` });
  });
  const latest = (await publishedKaitoriColumns(1))[0];
  await tryMake('GBP投稿', async () => {
    const p = await draftGbpPost(latest ? { columnTitle: latest.payload.title, columnUrl: `${KAITORI_ORIGIN}/column/${latest.payload.slug}` } : {});
    return createDraft({ channel: 'gbp_post', title: p.summary.slice(0, 40), payload: p, source_ref: `week-${wk}` });
  });
  await tryMake('GBP Q&A', async () => {
    const qas = await draftGbpQas(3);
    let last: Draft | null = null;
    for (const [i, qa] of qas.entries()) last = (await createDraft({ channel: 'gbp_qa', title: qa.question.slice(0, 60), payload: qa, source_ref: `week-${wk}-${i}` })) ?? last;
    return last;
  });
  if (latest) {
    await tryMake('Instagram', async () => {
      const p = await draftInstagram({ kind: 'column', title: latest.payload.title, meta: latest.payload.meta, url: `${KAITORI_ORIGIN}/column/${latest.payload.slug}`, imageUrl: null });
      return createDraft({ channel: 'instagram', title: latest.payload.title, payload: p, source_ref: `column-${latest.payload.slug}` });
    });
  }
  return { created, errors };
}

export async function draftReviewReplies(): Promise<{ created: string[]; errors: string[]; connected: boolean }> {
  const created: string[] = []; const errors: string[] = [];
  const reviews = await fetchGbpReviews();
  if (reviews === null) return { created, errors, connected: false };
  for (const r of reviews.filter((x) => !x.hasReply && x.text).slice(0, 10)) {
    try {
      const reply = await draftReviewReply({ reviewer: r.reviewer, rating: r.rating, text: r.text });
      const d = await createDraft({ channel: 'review_reply', title: `★${r.rating} ${r.reviewer}`, payload: { reviewId: r.reviewId, reviewer: r.reviewer, rating: r.rating, reviewText: r.text, reply }, source_ref: `review-${r.reviewId}` });
      if (d) created.push(`口コミ返信：★${r.rating} ${r.reviewer}`);
    } catch (e) { errors.push(`口コミ返信：${e instanceof Error ? e.message : e}`); }
  }
  return { created, errors, connected: true };
}

/** 予定日時が来た分を公開する。since（定期処理を動かし始めた日時）より前の予約分は公開しない（管理画面から個別に公開） */
export async function publishDue(now = new Date(), since?: Date): Promise<{ published: string[]; errors: string[] }> {
  const published: string[] = []; const errors: string[] = [];
  for (const d of await dueApproved(now, since)) {
    if ((d.result as { manual?: boolean } | null)?.manual) continue; // 手動投稿待ちは自動では再試行しない
    const r = await publishDraft(d);
    if (r.status === 'published') published.push(`${d.channel}：${d.title ?? d.id}`);
    else if (r.status === 'failed') errors.push(`${d.channel}：${r.message}`);
  }
  return { published, errors };
}

export async function runMarketing(now = new Date(), opts: { forceWeekly?: boolean; since?: Date } = {}): Promise<RunReport> {
  if (!(await tableReady())) return { ok: false, created: [], published: [], errors: [], skipped: 'marketing_drafts が未作成（マイグレーション 20240807 未適用）' };
  const created: string[] = []; const errors: string[] = [];
  if (aiReady()) {
    const w = await generateWeekly(now, opts.forceWeekly);
    created.push(...w.created); errors.push(...w.errors);
    const r = await draftReviewReplies();
    created.push(...r.created); errors.push(...r.errors);
  } else {
    errors.push('文面の自動作成が使えません（ANTHROPIC_API_KEY 未設定）');
  }
  const p = await publishDue(now, opts.since);
  errors.push(...p.errors);
  if (created.length) await notifySlack(`:memo: 買取集客の下書きが ${created.length} 件できました（承認すると公開・投稿されます）\n${created.map((c) => `• ${c}`).join('\n')}\n管理画面：https://buymo.me/admin/marketing`);
  if (p.published.length) await notifySlack(`:white_check_mark: 承認済みの ${p.published.length} 件を公開・投稿しました\n${p.published.map((c) => `• ${c}`).join('\n')}`);
  return { ok: errors.length === 0, created, published: p.published, errors };
}
