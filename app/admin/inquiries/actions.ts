'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { adminContext, isAdminUser, logAdminChange } from '@/lib/admin';
import { deleteLead, liveDeps, registerBlock, releaseBlock, resendJob, restoreLead, setFollowupsStopped, setLeadStatus } from '@/lib/leads/pipeline';
import { reflectToSources } from '@/lib/leads/reflect';
import { retryAuditFailure } from '@/lib/leads/audit';
import { STATUS_LABEL, type LeadStatus } from '@/lib/leads/types';
import { blocksResultUrl, deletedResultUrl, inquiryResultUrl, type InquiryOutcome } from '@/lib/leads/admin-result';
import { BLOCK_KIND_LABEL, type BlockKind } from '@/lib/leads/blocks';

const VALID: LeadStatus[] = ['new', 'contacted', 'in_review', 'quoted', 'won', 'lost', 'closed'];
const isId = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
type Outcome = InquiryOutcome;

/** 操作の結果を画面に出す（?r=…・そのカードにも）。失敗も黙らない。redirect は try の外で呼ぶ */
function show(o: Outcome, back?: FormDataEntryValue | null): never {
  revalidatePath('/admin/inquiries', 'layout');
  redirect(inquiryResultUrl(o, typeof back === 'string' ? back : null));
}
const errText = (e: unknown) => (e instanceof Error ? e.message : '不明なエラー');

async function guard(id: string): Promise<Outcome | null> {
  if (!(await isAdminUser())) return { msg: '管理者だけが操作できます', ok: false };
  if (!isId(id)) return { msg: '操作の内容を確認できませんでした', ok: false };
  return null;
}

export async function setInquiryStatus(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const status = String(formData.get('status') ?? '') as LeadStatus;
  let o = await guard(id);
  if (!o && !VALID.includes(status)) o = { msg: '操作の内容を確認できませんでした', ok: false };
  if (!o) {
    try {
      const deps = await liveDeps();
      const changed = await setLeadStatus(id, status, deps);
      const lead = await deps.store.getLead(id);
      // 元の受付（査定・廃車・お問い合わせ・おまかせ出品）にも反映する。お客様への自動メールは出さない
      const r = lead ? await reflectToSources(lead, status) : { updated: 0, notes: [] };
      if (r.updated) for (const p of ['/admin/appraisals', '/admin/haisha', '/admin/contact', '/admin', '/dashboard/appraisal', '/dashboard/haisha']) revalidatePath(p);
      const head = changed ? `状態を「${STATUS_LABEL[status]}」にしました` : r.updated ? '元の受付の状態をそろえました' : 'すでにその状態です（変更なし）';
      o = { msg: [head, ...r.notes].join('。'), ok: changed || r.updated > 0, anchor: id };
    } catch (e) {
      o = { msg: `状態を変えられませんでした（${errText(e)}）`, ok: false, anchor: id };
    }
  }
  show(o, formData.get('back'));
}

export async function setInquiryFollowups(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const stop = formData.get('stop') === '1';
  let o = await guard(id);
  if (!o) {
    try {
      const changed = await setFollowupsStopped(id, stop, await liveDeps());
      o = { msg: changed ? (stop ? 'お客様への後追いメールを止めました' : '後追いメールを再開しました') : '変更はありませんでした', ok: changed, anchor: id };
    } catch (e) {
      o = { msg: `後追いの設定を変えられませんでした（${errText(e)}）`, ok: false, anchor: id };
    }
  }
  show(o, formData.get('back'));
}

const RESEND_MSG: Record<string, [string, boolean]> = {
  sent: ['再送しました', true],
  skipped: ['送る必要がなくなっていたため、送らずに完了にしました', true],
  failed: ['再送に失敗しました。時間をおいて自動でもう一度送ります', false],
  dead: ['再送に失敗しました（要確認）。宛先や設定を確認してください', false],
  pending: ['送信待ちに戻しました', true],
  missing: ['対象の記録が見つかりませんでした', false],
};

export async function resendInquiryJob(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  let o = await guard(id);
  if (!o) {
    try {
      const [msg, ok] = RESEND_MSG[(await resendJob(id, await liveDeps())) ?? 'missing'] ?? RESEND_MSG.missing;
      o = { msg, ok };
    } catch (e) {
      o = { msg: `再送できませんでした（${errText(e)}）`, ok: false };
    }
  }
  show(o);
}

export async function resendAuditFailure(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  let o = await guard(id);
  if (!o) {
    try {
      const [msg, ok] = RESEND_MSG[await retryAuditFailure(id, await liveDeps())] ?? RESEND_MSG.missing;
      o = { msg, ok };
    } catch (e) {
      o = { msg: `再送できませんでした（${errText(e)}）`, ok: false };
    }
  }
  show(o);
}

// ── 削除（論理削除）・復元 ───────────────────────────────────────────

/** 確認画面から：申込を削除する（データは残り、削除済み一覧から戻せる） */
export async function deleteInquiry(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const ctx = await adminContext();
  let o: Outcome;
  if (!ctx) o = { msg: '管理者だけが操作できます', ok: false };
  else if (!isId(id)) o = { msg: '操作の内容を確認できませんでした', ok: false };
  else if (formData.get('confirm') !== '1') o = { msg: '「内容を確認しました」にチェックを入れてください', ok: false };
  else {
    try {
      const deps = await liveDeps();
      const lead = await deps.store.getLead(id);
      const done = await deleteLead(id, ctx.userId, deps);
      o = done
        ? { msg: `申込を削除しました（${lead?.case_id ?? ''} ${lead?.name ?? ''} 様）。「削除済み」から戻せます`, ok: true }
        : { msg: 'すでに削除されています（変更なし）', ok: false };
      if (done) await logAdminChange(ctx, 'inquiry.delete', 'inquiry', id, null, { case_id: lead?.case_id ?? null }).catch(() => {});
    } catch (e) {
      o = { msg: `削除できませんでした（${errText(e)}）`, ok: false };
    }
  }
  backTo(o.ok ? deletedResultUrl(o) : id && isId(id) ? `/admin/inquiries/${id}/delete?r=${encodeURIComponent(`ng:${o.msg}`)}` : deletedResultUrl(o));
}

/** 削除済み一覧・詳細から：申込を戻す */
export async function restoreInquiry(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const ctx = await adminContext();
  let o: Outcome;
  if (!ctx) o = { msg: '管理者だけが操作できます', ok: false };
  else if (!isId(id)) o = { msg: '操作の内容を確認できませんでした', ok: false };
  else {
    try {
      const deps = await liveDeps();
      const lead = await deps.store.getLead(id);
      const done = await restoreLead(id, deps);
      o = done
        ? { msg: `申込を戻しました（${lead?.case_id ?? ''} ${lead?.name ?? ''} 様）`, ok: true, anchor: id }
        : { msg: '削除されていないため、戻す必要はありません（変更なし）', ok: false };
      if (done) await logAdminChange(ctx, 'inquiry.restore', 'inquiry', id, null, { case_id: lead?.case_id ?? null }).catch(() => {});
    } catch (e) {
      o = { msg: `戻せませんでした（${errText(e)}）`, ok: false };
    }
  }
  show(o, formData.get('back'));
}

// ── ブロック ─────────────────────────────────────────────────────────

const BLOCK_KINDS: BlockKind[] = ['email', 'domain', 'phone'];

function backTo(url: string): never {
  revalidatePath('/admin/inquiries', 'layout');
  redirect(url);
}

/** 確認画面から：選んだ対象をブロックに登録し、申込を見送り／完了にする（申込は消さない） */
export async function blockInquiry(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const kinds = formData.getAll('kind').map(String).filter((k): k is BlockKind => (BLOCK_KINDS as string[]).includes(k));
  const st = String(formData.get('status') ?? 'lost');
  const status = st === 'lost' || st === 'closed' ? st : null;
  const reason = String(formData.get('reason') ?? '').trim().slice(0, 200) || null;
  const ctx = await adminContext();
  let o: Outcome | null = null;
  if (!ctx) o = { msg: '管理者だけが操作できます', ok: false };
  else if (!isId(id)) o = { msg: '操作の内容を確認できませんでした', ok: false };
  else if (formData.get('confirm') !== '1') o = { msg: '「内容を確認しました」にチェックを入れてください', ok: false };
  else if (!kinds.length) o = { msg: 'ブロックする対象を1つ以上選んでください', ok: false };
  if (o) backTo(id && isId(id) ? `/admin/inquiries/${id}/block?r=${encodeURIComponent(`ng:${o.msg}`)}` : blocksResultUrl(o));
  try {
    const r = await registerBlock(id, kinds, { reason, status, by: ctx!.userId }, await liveDeps());
    if (!r) o = { msg: '申込が見つかりませんでした', ok: false };
    else if (!r.blocks.length) o = { msg: `ブロックできませんでした（${r.skipped.map((s) => `${BLOCK_KIND_LABEL[s.kind]}：${s.reason}`).join('／')}）`, ok: false };
    else {
      const what = r.blocks.map((b) => `${BLOCK_KIND_LABEL[b.kind]} ${b.value}${b.created ? '' : '（登録済み）'}`).join('・');
      const st2 = status ? (r.statusChanged ? `申込を「${STATUS_LABEL[status]}」にしました` : `申込はすでに「${STATUS_LABEL[status]}」です`) : '申込の状態は変えていません';
      // 見送り・完了にしたときは、元の受付も「未対応」に残さない
      if (r.statusChanged && status) {
        const lead = await (await liveDeps()).store.getLead(id);
        if (lead) await reflectToSources(lead, status);
      }
      o = { msg: `ブロックしました：${what}。${st2}`, ok: true };
      await logAdminChange(ctx!, 'inquiry.block', 'inquiry', id, null, { blocks: r.blocks, status }).catch(() => {});
    }
  } catch (e) {
    o = { msg: `ブロックできませんでした（${errText(e)}）`, ok: false };
  }
  backTo(o!.ok ? blocksResultUrl(o!) : `/admin/inquiries/${id}/block?r=${encodeURIComponent(`ng:${o!.msg}`)}`);
}

/** ブロック一覧から：解除する（これから届く申込はふだんどおり受け付ける） */
export async function releaseInquiryBlock(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const label = String(formData.get('label') ?? '').slice(0, 200);
  const ctx = await adminContext();
  let o: Outcome;
  if (!ctx) o = { msg: '管理者だけが操作できます', ok: false };
  else if (!isId(id)) o = { msg: '操作の内容を確認できませんでした', ok: false };
  else {
    try {
      const done = await releaseBlock(id, ctx.userId, await liveDeps());
      o = done ? { msg: `ブロックを解除しました：${label}`, ok: true } : { msg: 'すでに解除されています（変更なし）', ok: false };
      if (done) await logAdminChange(ctx, 'inquiry.unblock', 'inquiry_block', id, null, { label }).catch(() => {});
    } catch (e) {
      o = { msg: `解除できませんでした（${errText(e)}）`, ok: false };
    }
  }
  backTo(blocksResultUrl(o));
}
