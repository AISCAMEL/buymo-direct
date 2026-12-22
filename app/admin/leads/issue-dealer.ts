import 'server-only';
import { createServiceClient } from '@/lib/supabase/service';
import { createNotification } from '@/lib/notifications';
import { dealerFieldsFromLead, type LeadDealerFields, type LeadDealerSource } from '@/lib/lead-dealer';

type LeadForIssue = LeadDealerSource & { user_id?: string | null };
type IssueResult = { ok: true; dealerId: string } | { ok: false; error: string };

/**
 * 本人の加盟店を「承認済み」にする。無ければ承認済みで作り、審査中なら承認する。停止中は承認せずエラーにする。
 * 呼び出し元で管理者確認済みであること。
 */
export async function ensureApprovedDealer(ownerId: string, fields: Partial<LeadDealerFields> & { name: string }): Promise<IssueResult> {
  const svc = createServiceClient();
  const { data: existing, error: readErr } = await svc
    .from('dealers').select('id, status').eq('owner_id', ownerId)
    .order('created_at').limit(1).maybeSingle();
  if (readErr) return { ok: false, error: `加盟店の登録を確認できませんでした：${readErr.message}` };

  const now = new Date().toISOString();
  const cur = existing as { id: string; status: string } | null;
  if (cur?.status === 'approved') return { ok: true, dealerId: cur.id };
  if (cur?.status === 'suspended') return { ok: false, error: 'この方の加盟店は停止中です。加盟店管理で停止を解除してから、もう一度お試しください。' };

  let dealerId: string;
  if (cur) {
    const { data: up, error } = await svc.from('dealers')
      .update({ status: 'approved', approved_at: now, rejection_note: null })
      .eq('id', cur.id).eq('status', 'pending').select('id');
    if (error) return { ok: false, error: `審査中の加盟店を承認できませんでした：${error.message}` };
    if (!up?.length) return { ok: false, error: 'ほかの操作で加盟店の状態が変わりました。画面を読み込み直してから、もう一度お試しください。' };
    dealerId = cur.id;
  } else {
    const { data: created, error } = await svc.from('dealers')
      .insert({ owner_id: ownerId, ...fields, status: 'approved', approved_at: now })
      .select('id').single();
    if (error || !created) return { ok: false, error: `加盟店を作成できませんでした：${error?.message ?? '原因不明'}` };
    dealerId = (created as { id: string }).id;
    const { error: staffErr } = await svc.from('dealer_staff').insert({ dealer_id: dealerId, user_id: ownerId, role: 'owner' });
    if (staffErr) console.error('[issue-dealer] オーナーのスタッフ登録に失敗:', staffErr.message);
  }

  await createNotification(ownerId, 'system', '加盟店として承認されました', '加盟店ページが使えるようになりました。店舗情報をご確認ください。', '/dealer/dashboard')
    .catch((e) => console.error('[issue-dealer] 通知に失敗:', e));
  return { ok: true, dealerId };
}

/**
 * 申込のメールアドレスと一致する会員を探す（メール確認が済んだ会員だけ）。
 * profiles にメールは無いので、認証の会員一覧を順に見る。
 */
export async function findConfirmedUserByEmail(emailRaw: string | null | undefined): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  const email = String(emailRaw ?? '').trim().toLowerCase();
  if (!email) return { ok: false, error: '申込にメールアドレスが無いため、会員とつなげられません。' };
  const svc = createServiceClient();
  const perPage = 1000;
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await svc.auth.admin.listUsers({ page, perPage });
    if (error) return { ok: false, error: `会員を確認できませんでした：${error.message}` };
    const hit = data.users.find((u) => u.email?.toLowerCase() === email);
    if (hit) {
      return hit.email_confirmed_at
        ? { ok: true, userId: hit.id }
        : { ok: false, error: `${email} の会員登録はありますが、メールの確認がまだです。本人に、確認メールのリンクを開くようご案内ください。` };
    }
    if (data.users.length < perPage) break;
  }
  return { ok: false, error: `${email} の会員登録が見つかりません。申込と同じメールアドレスでの会員登録をご案内ください（登録後に、もう一度発行を押してください）。` };
}

/**
 * 申込から加盟店を発行する（承認済みで作成。審査中なら承認）。既に承認済みならその id を返す。
 * 本人の会員登録（user_id）が必要。呼び出し元で管理者確認済みであること。
 */
export async function issueDealerForLead(l: LeadForIssue): Promise<IssueResult> {
  if (!l.user_id) return { ok: false, error: '発行には本人の会員登録が必要です。' };
  const res = await ensureApprovedDealer(l.user_id, dealerFieldsFromLead(l));
  if (!res.ok) return res;
  // 加盟で業者トラック（買取加盟＝全開放）へ
  const { error } = await createServiceClient().from('profiles').update({ account_type: 'business', business_kind: 'buyback' }).eq('id', l.user_id);
  if (error) return { ok: false, error: `会員の区分を変更できませんでした：${error.message}` };
  return res;
}
