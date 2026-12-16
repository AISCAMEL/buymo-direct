import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isAdminUser } from '@/lib/admin';
import { KAITORI_ORIGIN } from '@/lib/kaitori-genres';
import { CHANNELS, createDraft, getDraft, updateDraft, type Channel } from '@/lib/marketing/drafts';
import { draftGbpPost, draftGbpQas, draftInstagram, draftKaitoriColumn, draftReviewReply, ruleViolations } from '@/lib/marketing/content';
import { publishDraft } from '@/lib/marketing/publish';
import { draftReviewReplies } from '@/lib/marketing/run';
import { preparedColumn } from '@/lib/marketing/prepared-columns';

// 管理画面 /admin/marketing の操作。公開・投稿は「承認」「今すぐ公開」を押したときだけ。
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

type Body = {
  action: 'generate' | 'import_prepared' | 'save' | 'approve' | 'reject' | 'publish_now' | 'manual_done' | 'fetch_reviews' | 'add_deal' | 'add_review' | 'reopen';
  id?: string;
  channel?: Channel;
  payload?: Record<string, unknown>;
  title?: string;
  scheduledAt?: string | null;
  opts?: Record<string, string>;
};

async function who(): Promise<string> {
  try { const { data } = await (await createClient()).auth.getUser(); return data.user?.id ? `admin:${data.user.id.slice(0, 8)}` : 'admin'; } catch { return 'admin'; }
}

export async function POST(req: Request) {
  if (!(await isAdminUser())) return NextResponse.json({ error: '権限がありません' }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as Body;
  try {
    switch (b.action) {
      case 'import_prepared': {
        // 用意済みの原稿を下書きに登録する（AI は使わない）。同じ記事は二度登録しない。公開は「承認」を押したときだけ。
        const c = preparedColumn(String(b.opts?.key ?? ''));
        if (!c) return NextResponse.json({ error: '記事が見つかりません' }, { status: 400 });
        const bad = ruleViolations(JSON.stringify(c.payload));
        if (bad.length) return NextResponse.json({ error: bad.join('／') }, { status: 400 });
        const draft = await createDraft({ channel: 'kaitori_column', title: c.payload.title, payload: c.payload as unknown as Record<string, unknown>, source_ref: `prepared:${c.key}` });
        if (!draft) return NextResponse.json({ error: 'この記事はすでに登録されています（下書き・承認済み・公開済みの一覧を確認してください）' }, { status: 409 });
        return NextResponse.json({ ok: true, draft });
      }
      case 'generate': {
        const ch = b.channel;
        if (!ch || !(CHANNELS as readonly string[]).includes(ch)) return NextResponse.json({ error: 'チャネルを選んでください' }, { status: 400 });
        if (ch === 'kaitori_column') {
          const p = await draftKaitoriColumn({ genreSlug: b.opts?.genre, topic: b.opts?.topic });
          return NextResponse.json({ ok: true, draft: await createDraft({ channel: ch, title: p.title, payload: p }) });
        }
        if (ch === 'gbp_post') {
          const p = await draftGbpPost({ theme: b.opts?.theme, imageUrl: b.opts?.imageUrl || null });
          return NextResponse.json({ ok: true, draft: await createDraft({ channel: ch, title: p.summary.slice(0, 40), payload: p }) });
        }
        if (ch === 'gbp_qa') {
          const qas = await draftGbpQas(3);
          const out = [];
          for (const qa of qas) out.push(await createDraft({ channel: ch, title: qa.question.slice(0, 60), payload: qa }));
          return NextResponse.json({ ok: true, count: out.length });
        }
        if (ch === 'review_reply') return NextResponse.json(await draftReviewReplies());
        return NextResponse.json({ error: 'Instagram は「コラムから」または「実績から」作ってください' }, { status: 400 });
      }
      case 'add_deal': {
        // 実際の買取実績（管理画面で入力された事実だけ）から Instagram 投稿
        const o = b.opts ?? {};
        if (!o.car) return NextResponse.json({ error: '車種を入れてください' }, { status: 400 });
        const p = await draftInstagram({ kind: 'deal', car: o.car, year: o.year, mileage: o.mileage, price: o.price, note: o.note, imageUrl: o.imageUrl || null });
        return NextResponse.json({ ok: true, draft: await createDraft({ channel: 'instagram', title: `実績：${o.car}`, payload: p }) });
      }
      case 'add_review': {
        // GBP 未接続でも：口コミ本文を貼り付けて返信案を作る（返信は Googleマップで手動）
        const o = b.opts ?? {};
        if (!o.text) return NextResponse.json({ error: '口コミの本文を入れてください' }, { status: 400 });
        const rating = Number(o.rating) || null;
        const reply = await draftReviewReply({ reviewer: o.reviewer, rating, text: o.text });
        return NextResponse.json({ ok: true, draft: await createDraft({ channel: 'review_reply', title: `★${rating ?? '?'} ${o.reviewer || 'お客様'}`, payload: { reviewId: o.reviewId || null, reviewer: o.reviewer || null, rating, reviewText: o.text, reply } }) });
      }
      case 'fetch_reviews':
        return NextResponse.json(await draftReviewReplies());
      case 'save': {
        if (!b.id || !b.payload) return NextResponse.json({ error: 'id/payload' }, { status: 400 });
        await updateDraft(b.id, { payload: b.payload, ...(b.title ? { title: b.title } : {}) });
        return NextResponse.json({ ok: true, warnings: ruleViolations(JSON.stringify(b.payload)) });
      }
      case 'approve': {
        if (!b.id) return NextResponse.json({ error: 'id' }, { status: 400 });
        const d = await getDraft(b.id);
        if (!d) return NextResponse.json({ error: '見つかりません' }, { status: 404 });
        const payload = b.payload ?? d.payload;
        const bad = ruleViolations(JSON.stringify(payload));
        if (bad.length) return NextResponse.json({ error: `文面を直してから承認してください：${bad.join('／')}` }, { status: 400 });
        const at = b.scheduledAt ? new Date(b.scheduledAt) : null;
        await updateDraft(b.id, { payload, status: 'approved', scheduled_at: at && !isNaN(at.getTime()) ? at.toISOString() : null, approved_by: await who(), approved_at: new Date().toISOString(), result: null });
        // 予定日時が今より前（または指定なし）なら、その場で公開・投稿する
        if (!at || at.getTime() <= Date.now()) {
          const fresh = await getDraft(b.id);
          const r = fresh ? await publishDraft(fresh) : { status: 'failed', message: '見つかりません' };
          return NextResponse.json({ ok: r.status !== 'failed', ...r, url: d.channel === 'kaitori_column' ? `${KAITORI_ORIGIN}/column/${(payload as { slug?: string }).slug}` : undefined });
        }
        return NextResponse.json({ ok: true, status: 'approved', message: `予定日時（${at.toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}）以降の毎日の処理で公開・投稿します` });
      }
      case 'publish_now': {
        if (!b.id) return NextResponse.json({ error: 'id' }, { status: 400 });
        const d = await getDraft(b.id);
        if (!d || d.status !== 'approved') return NextResponse.json({ error: '承認済みのものだけ公開できます' }, { status: 400 });
        return NextResponse.json(await publishDraft(d));
      }
      case 'manual_done': {
        if (!b.id) return NextResponse.json({ error: 'id' }, { status: 400 });
        await updateDraft(b.id, { status: 'published', published_at: new Date().toISOString(), result: { manual: true, by: await who() } });
        return NextResponse.json({ ok: true });
      }
      case 'reject':
        if (!b.id) return NextResponse.json({ error: 'id' }, { status: 400 });
        await updateDraft(b.id, { status: 'rejected' });
        return NextResponse.json({ ok: true });
      case 'reopen':
        if (!b.id) return NextResponse.json({ error: 'id' }, { status: 400 });
        await updateDraft(b.id, { status: 'draft', result: null });
        return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: '不明な操作です' }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
