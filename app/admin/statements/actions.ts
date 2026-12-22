'use server';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { redirect } from 'next/navigation';
import { adminContext, logAdminAction } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { getPricingConfig } from '@/lib/settings';
import { createNotification } from '@/lib/notifications';
import { formatYen } from '@/lib/format';
import { canSetStatementStatus, closingEndExclusive } from '@/lib/fee-statement';

type Claimed = { id: string; dealer_id: string; fee_amount: number; tax: number; total: number };
type Table = 'case_charges' | 'sale_commissions';
/** 一度に扱う明細の数（URL が長くなりすぎないように分ける） */
const CHUNK = 100;
/** 加盟店のオーナーへ知らせる（失敗しても請求の処理は止めない）。 */
async function notifyDealer(dealerId: string, title: string, body: string): Promise<void> {
  try {
    const { data } = await createServiceClient().from('dealers').select('owner_id').eq('id', dealerId).maybeSingle();
    const ownerId = (data as { owner_id?: string } | null)?.owner_id;
    if (ownerId) await createNotification(ownerId, 'system', title, body, '/dealer/billing');
  } catch (e) {
    console.error('[billing] 加盟店への通知に失敗:', e instanceof Error ? e.message : e);
  }
}
const chunks = (rows: Claimed[]): string[][] =>
  Array.from({ length: Math.ceil(rows.length / CHUNK) }, (_, i) => rows.slice(i * CHUNK, (i + 1) * CHUNK).map((r) => r.id));
const DEALER_COL: Record<Table, string> = { case_charges: 'partner_id', sale_commissions: 'dealer_id' };

/** 指定した締め日までの未請求手数料を、加盟店ごとに集約して締め請求を発行。 */
export async function closeAllBilling(formData: FormData): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return;
  const back = (kind: 'notice' | 'error', msg: string): never => redirect(`/admin/statements?${kind}=${encodeURIComponent(msg)}`);
  const periodEnd = String(formData.get('period_end') || '').slice(0, 10);
  const endTs = closingEndExclusive(periodEnd);
  if (!endTs) return back('error', '締め日を入れてください。');

  const svc = createServiceClient();
  const cfg = await getPricingConfig();
  const stamp = () => new Date().toISOString();

  // 先に対象の明細を「請求済み」にして確保する。未請求の行だけを更新するので、
  // 同時に2回押されても、同じ明細が2枚の請求書に入ることはない。
  const claim = async (table: Table): Promise<{ rows: Claimed[]; error: string | null }> => {
    const rows: Claimed[] = [];
    for (;;) {
      const { data: found, error: readErr } = await svc.from(table).select('id')
        .eq('status', 'pending').is('statement_id', null).not(DEALER_COL[table], 'is', null).lt('created_at', endTs)
        .limit(CHUNK);
      if (readErr) return { rows, error: readErr.message };
      const ids = ((found ?? []) as { id: string }[]).map((r) => r.id);
      if (!ids.length) return { rows, error: null };
      const { data, error } = await svc.from(table)
        .update({ status: 'invoiced', updated_at: stamp() })
        .in('id', ids).eq('status', 'pending').is('statement_id', null)
        .select('*');
      if (error) return { rows, error: error.message };
      rows.push(...((data ?? []) as any[]).map((r) => ({ id: r.id, dealer_id: r[DEALER_COL[table]], fee_amount: r.fee_amount ?? 0, tax: r.tax ?? 0, total: r.total ?? 0 })));
    }
  };
  const release = async (table: Table, rows: Claimed[]) => {
    for (const ids of chunks(rows)) {
      const { error } = await svc.from(table).update({ status: 'pending', statement_id: null, updated_at: stamp() }).in('id', ids).eq('status', 'invoiced');
      if (error) console.error(`[billing.close] ${table} を未請求に戻せませんでした:`, ids.join(','), error.message);
    }
  };
  const attach = async (table: Table, rows: Claimed[], statementId: string): Promise<string | null> => {
    for (const ids of chunks(rows)) {
      const { error } = await svc.from(table).update({ statement_id: statementId, updated_at: stamp() }).in('id', ids);
      if (error) return error.message;
    }
    return null;
  };

  const matching = await claim('case_charges');
  const sales = await claim('sale_commissions');
  if (matching.error || sales.error) {
    await release('case_charges', matching.rows);
    await release('sale_commissions', sales.rows);
    return back('error', `締められませんでした：${matching.error ?? sales.error}`);
  }

  const dealerIds = Array.from(new Set([...matching.rows, ...sales.rows].map((c) => c.dealer_id)));
  if (dealerIds.length === 0) return back('notice', `${periodEnd} までの未請求の手数料はありません。`);

  const due = new Date(`${periodEnd}T00:00:00Z`);
  due.setUTCDate(due.getUTCDate() + (cfg.billingDueDays || 14));
  const dueStr = due.toISOString().slice(0, 10);

  let issued = 0;
  for (const dealerId of dealerIds) {
    const mine = matching.rows.filter((c) => c.dealer_id === dealerId);
    const mineSales = sales.rows.filter((c) => c.dealer_id === dealerId);
    const all = [...mine, ...mineSales];
    const sum = (rows: Claimed[], k: 'fee_amount' | 'tax' | 'total') => rows.reduce((s, c) => s + c[k], 0);

    const { data: st, error } = await svc.from('fee_statements').insert({
      dealer_id: dealerId,
      period_end: periodEnd,
      matching_total: sum(mine, 'total'),
      sales_total: sum(mineSales, 'total'),
      subtotal: sum(all, 'fee_amount'), tax: sum(all, 'tax'), total: sum(all, 'total'),
      status: 'issued',
      due_date: dueStr,
    }).select('id').single();
    const statementId = (st as { id: string } | null)?.id;
    const failed = error?.message
      ?? (statementId ? (await attach('case_charges', mine, statementId)) ?? (await attach('sale_commissions', mineSales, statementId)) : '請求書の番号を取得できませんでした');
    if (failed) {
      console.error('[billing.close] 請求書を作れませんでした:', dealerId, failed);
      // 明細を未請求に戻し、作りかけの請求書は取り消す（次の締めで請求し直せる）
      await release('case_charges', mine);
      await release('sale_commissions', mineSales);
      if (statementId) await svc.from('fee_statements').update({ status: 'cancelled', updated_at: stamp() }).eq('id', statementId);
      continue;
    }
    issued++;
    const total = sum(all, 'total');
    after(() => notifyDealer(dealerId, '手数料の請求書を発行しました', `ご請求額：${formatYen(total)}（税込）／お支払い期限：${dueStr}`));
  }

  await logAdminAction(ctx, 'billing.close', 'fee_statement', periodEnd, `${issued}件の加盟店を締め`);
  revalidatePath('/admin/statements');
  revalidatePath('/admin/billing');
  revalidatePath('/dealer/billing');
  const ng = dealerIds.length - issued;
  if (ng) return back('error', `${issued}件を発行しました。${ng}件は発行できず、未請求に戻しました。もう一度お試しください。`);
  return back('notice', `${issued}件の加盟店に締め請求を発行しました。`);
}

/** 締め請求のステータス変更（入金済で内訳手数料も入金済、キャンセルで内訳を差し戻し）。 */
export async function setStatementStatus(statementId: string, status: string): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return;
  const svc = createServiceClient();
  const now = new Date().toISOString();

  const { data: cur } = await svc.from('fee_statements').select('status').eq('id', statementId).maybeSingle();
  const from = (cur as { status: string } | null)?.status;
  revalidatePath(`/admin/statements/${statementId}`);
  if (!from || !canSetStatementStatus(from, status)) return;

  // 今の状態のままのときだけ変える（別の人が先にキャンセル・入金済にしていたら何もしない）
  const { data: changed } = await svc.from('fee_statements').update({ status, updated_at: now }).eq('id', statementId).eq('status', from).select('id, dealer_id, total');
  if (!changed?.length) return;

  // 請求後に免除・取消した明細はそのままにする
  if (status === 'paid') {
    await svc.from('case_charges').update({ status: 'paid', updated_at: now }).eq('statement_id', statementId).eq('status', 'invoiced');
    await svc.from('sale_commissions').update({ status: 'paid', updated_at: now }).eq('statement_id', statementId).eq('status', 'invoiced');
    const st = changed[0] as { dealer_id: string; total: number | null };
    after(() => notifyDealer(st.dealer_id, '手数料のご入金を確認しました', `ご入金額：${formatYen(st.total ?? 0)}（税込）`));
  } else if (status === 'cancelled') {
    // 内訳を締めから外して未請求に戻す
    await svc.from('case_charges').update({ status: 'pending', statement_id: null, updated_at: now }).eq('statement_id', statementId).in('status', ['invoiced', 'paid']);
    await svc.from('sale_commissions').update({ status: 'pending', statement_id: null, updated_at: now }).eq('statement_id', statementId).in('status', ['invoiced', 'paid']);
  }

  await logAdminAction(ctx, `statement.status.${status}`, 'fee_statement', statementId);
  revalidatePath('/admin/statements');
  revalidatePath('/dealer/billing');
}
