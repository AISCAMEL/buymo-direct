'use server';

import { revalidatePath } from 'next/cache';
import { adminContext, logAdminAction } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { addEvent, cancelContract, contractsWritable, createContract, issueLink, loadContract, refreshContract, sendContract, sendCopies, setTemplateApproval, updateDraft } from '@/lib/contracts/service';
import { TEMPLATES, cleanFields, fieldProblems, isContractType, type ContractType, type Fields, type PartyRole } from '@/lib/contracts/templates';
import { prefillFrom } from '@/lib/contracts/prefill';

export type Res = { error?: string; ok?: string; id?: string; links?: { party: string; url: string; mail: string }[] };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PREVIEW: Res = { error: 'この環境では契約の操作はできません。本番の管理画面で行ってください。' };
const LOGIN: Res = { error: '管理者としてログインしてください。' };

async function run(id: string | null, fn: (svc: ReturnType<typeof createServiceClient>, actor: string, ctx: NonNullable<Awaited<ReturnType<typeof adminContext>>>) => Promise<Res>): Promise<Res> {
  const ctx = await adminContext();
  if (!ctx) return LOGIN;
  if (!contractsWritable()) return PREVIEW;
  try {
    const r = await fn(createServiceClient(), `本部:${ctx.userId}`, ctx);
    revalidatePath('/admin/contracts');
    if (id) revalidatePath(`/admin/contracts/${id}`);
    return r;
  } catch (e) {
    console.error('[contracts] 本部の操作に失敗:', e instanceof Error ? e.message : e);
    return { error: '途中で問題が起きました。画面を開き直して、今の状態を確認してください。' };
  }
}

function partyOf(type: ContractType, f: Fields): { role: PartyRole; name: string } {
  const role = TEMPLATES[type].roles[0].role;
  return { role, name: type === 'kaitori' ? f.seller_name : [f.company, f.rep].filter(Boolean).join(' ') };
}

/** 下書きを作る・直す。個人間売買の契約書は、取引の画面から当事者が作る。 */
export async function saveContract(input: { id: string | null; type: string; fields: Record<string, string>; email: string; isTest: boolean; sourceRef: string | null }): Promise<Res> {
  if (!isContractType(input.type) || input.type === 'c2c_escrow') return { error: '契約の種類を選んでください。' };
  const type = input.type;
  const fields = cleanFields(type, input.fields ?? {});
  const email = String(input.email ?? '').trim().toLowerCase();
  if (email && !EMAIL.test(email)) return { error: 'メールアドレスの形が正しくありません。' };
  const p = partyOf(type, fields);
  if (!p.name) return { error: 'お名前（会社名）を入れてください。' };
  const bad = fieldProblems(type, fields).filter((x) => !x.endsWith('未入力です'));
  if (bad.length) return { error: bad.join('／') };
  return run(input.id, async (svc, actor, ctx) => {
    if (input.id) {
      const error = await updateDraft(svc, input.id, fields, [{ ...p, email: email || null }], actor);
      return error ? { error } : { id: input.id, ok: '保存しました。' };
    }
    const src = await prefillFrom(svc, type, input.sourceRef);
    const r = await createContract(svc, { type, fields, isTest: input.isTest, sourceRef: src.label ? input.sourceRef : null, createdBy: ctx.userId, actor,
      parties: [{ ...p, email: email || null, userId: src.userId && src.email.toLowerCase() === email ? src.userId : null }] });
    if ('error' in r) return r;
    await logAdminAction(ctx, 'e_contract.create', 'e_contract', r.id);
    return { id: r.id, ok: '下書きを作りました。' };
  });
}

export async function sendAction(id: string): Promise<Res> {
  return run(id, async (svc, actor, ctx) => {
    const r = await sendContract(svc, id, actor);
    if ('error' in r) return r;
    await logAdminAction(ctx, 'e_contract.send', 'e_contract', id);
    return { ok: '送付しました。', links: r.links };
  });
}

/** リンクを作り直して送り直す（前のリンクは使えなくなる）。 */
export async function resendAction(id: string, partyId: string): Promise<Res> {
  return run(id, async (svc, actor) => {
    const b = await loadContract(id, svc);
    const party = b?.parties.find((x) => x.id === partyId);
    if (!b || !party || b.contract.status === 'draft' || b.contract.status === 'cancelled') return { error: 'この契約書のリンクは作れません。' };
    const r = await issueLink(svc, b.contract, party, actor);
    return 'error' in r ? r : { ok: '新しいリンクを作りました。前のリンクは使えません。', links: [{ party: party.name, url: r.url, mail: r.mail }] };
  });
}

const METHODS = ['運転免許証などの書類を確認', '対面で本人と書類を確認', '会社の書類と担当者を確認'];
export async function identityAction(id: string, partyId: string, method: string, note: string): Promise<Res> {
  if (!METHODS.includes(method)) return { error: '確認の方法を選んでください。' };
  const memo = note.trim().slice(0, 500);
  if (memo.length < 4) return { error: 'いつ・何を確認したかを、メモに書いてください。' };
  return run(id, async (svc, actor, ctx) => {
    const { data, error } = await svc.from('e_contract_parties').update({ identity_ok_at: new Date().toISOString(), identity_method: method, identity_note: memo, identity_by: ctx.userId })
      .eq('id', partyId).eq('contract_id', id).is('identity_ok_at', null).select('id');
    if (error || !data?.length) return { error: '本人確認を記録できませんでした。画面を開き直してください。' };
    await addEvent(svc, id, 'identity', actor, { party_id: partyId, method, note: memo });
    await logAdminAction(ctx, 'e_contract.identity', 'e_contract', id, method);
    return { ok: '本人確認を記録しました。' };
  });
}

/** 本部が承諾して、契約を完了にする。 */
export async function completeAction(id: string): Promise<Res> {
  return run(id, async (svc, actor, ctx) => {
    const r = await refreshContract(id, svc, { actor });
    if (r?.status !== 'completed') return { error: r?.error ?? '同意がそろっていないため、完了にできません。' };
    await logAdminAction(ctx, 'e_contract.complete', 'e_contract', id);
    return { ok: `契約が完了しました。${r.copies?.sent && !r.copies.failed ? '控えをメールで送りました。' : '控えのメールは送れていません。印刷・PDFの控えを渡すか、「控えをもう一度送る」を押してください。'}` };
  });
}

export async function cancelAction(id: string, reason: string): Promise<Res> {
  const why = reason.trim().slice(0, 300);
  if (!why) return { error: '取り消す理由を書いてください。' };
  return run(id, async (svc, actor, ctx) => {
    const error = await cancelContract(svc, id, why, actor);
    if (error) return { error };
    await logAdminAction(ctx, 'e_contract.cancel', 'e_contract', id, why);
    return { ok: '取り消しました。' };
  });
}

export async function copyAction(id: string): Promise<Res> {
  return run(id, async (svc, actor) => {
    const b = await loadContract(id, svc);
    if (!b || !b.consents.length) return { error: '同意がまだないため、控えは送れません。' };
    const r = await sendCopies(svc, id, actor);
    return r.sent ? { ok: `控えを ${r.sent} 通送りました。${r.failed ? `（${r.failed} 通は送れませんでした）` : ''}` } : { error: '控えのメールは送られていません（宛先がないか、メールの設定がまだです）。' };
  });
}

/** この種類の今の文面を、実際の契約に使ってよいと本部が決める・取りやめる。 */
export async function approveTemplateAction(type: string, on: boolean, confirmed: boolean): Promise<Res> {
  if (!isContractType(type)) return { error: '契約の種類が正しくありません。' };
  if (on && !confirmed) return { error: '文面を確認したことにチェックを入れてください。' };
  return run(null, async (svc, _actor, ctx) => {
    const error = await setTemplateApproval(type, on, ctx.userId, svc);
    if (error) return { error };
    await logAdminAction(ctx, on ? 'e_contract.template_on' : 'e_contract.template_off', 'e_contract_template', `${type}:${TEMPLATES[type].version}`);
    return { ok: on ? '実際の契約に使えるようにしました。' : 'テスト契約だけに戻しました。' };
  });
}
