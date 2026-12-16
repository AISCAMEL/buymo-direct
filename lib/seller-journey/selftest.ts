// 社内テスト：本番の DB で1件を通しで動かす（実在のお客様には送らない・外部への送信は偽物の送り先で記録だけ）。
// 提示 → マイページ選択（チャレンジ）→ 写真 → 条件提示 → 本人の合意 → 出品 → リマインダー対象化（時刻を進めて判定）→ 期限 → 保証。
// 販売者リンク（署名つき・期限つき・使い捨て）の発行 → 検証 → ログインせずに申し込んだ案件の紐づけも確かめる。
// 終わったらテスト用の査定（と、ひもづく記録）を消す。管理画面のボタンから担当者が実行する。
import { createServiceClient } from '@/lib/supabase/service';
import { SupabaseJourneyRepo } from '@/lib/seller-journey/live';
import { journeyConfig } from '@/lib/seller-journey/config';
import { REQUIRED_PHOTOS, verifyLink } from '@/lib/seller-journey/core';
import * as S from '@/lib/seller-journey/service';

export type SelfTestStep = { step: string; ok: boolean; detail?: string };

export async function runSelfTest(adminId: string): Promise<{ ok: boolean; steps: SelfTestStep[] }> {
  const steps: SelfTestStep[] = [];
  const db = createServiceClient() as any;
  const repo = new SupabaseJourneyRepo();
  if (!(await repo.ready())) return { ok: false, steps: [{ step: '表の確認', ok: false, detail: 'seller_journeys がありません' }] };

  const sent: string[] = [];
  let now = new Date();
  const c: S.Ctx = {
    repo, now: () => now, secret: `selftest:${adminId}`, cfg: { ...journeyConfig(), mode: 'pilot' },
    notify: {
      // 偽物の送り先：何も外へ送らず、送ったことだけ記録する
      async email(to, subject) { sent.push(`email:${to}:${subject}`); return { ok: true }; },
      async line(uid, text) { sent.push(`line:${uid}:${text.slice(0, 30)}`); return { ok: true }; },
      opsEmail: () => 'ops@selftest.invalid',
      site: () => 'https://buymo.me',
      async failed(j) { sent.push(`failed:${j.dedupe_key}`); },
    },
  };
  const rec = (step: string, r: { ok: boolean; error?: string } | boolean, detail?: string) => {
    const ok = typeof r === 'boolean' ? r : r.ok;
    steps.push({ step, ok, detail: detail ?? (typeof r === 'object' && !r.ok ? r.error : undefined) });
    return ok;
  };

  // テスト用の査定（担当者自身のアカウント・連絡先は届かないアドレス）
  const { data: ap, error } = await db.from('appraisal_requests').insert({
    user_id: adminId, maker: 'テスト', model: '社内テスト車', year: 2020, mileage_km: 10000, prefecture: '東京都', condition: 'good',
    contact_name: '社内テスト', contact_email: 'selftest@buymo.invalid', notes: '社内テスト（自動で削除）',
  }).select('id').maybeSingle();
  if (error || !ap) return { ok: false, steps: [{ step: 'テスト用の査定を作成', ok: false, detail: error?.message }] };
  const id = (ap as { id: string }).id;
  const staff: S.Viewer = { id: adminId, isAdmin: true };
  const me: S.Viewer = { id: adminId, isAdmin: false };
  let anonId: string | null = null;
  try {
    rec('3つの金額を提示', await S.presentOffer(c, staff, { appraisalId: id, buyPrice: 1_000_000, listPrice: 1_300_000, guaranteePrice: 900_000, pilot: true }));
    rec('提示の通知（メール・LINE）を記録', sent.some((s) => s.startsWith('email:selftest@')) && sent.some((s) => s.startsWith(`line:${adminId}`)));
    const [a, b] = await Promise.all([S.choose(c, me, id, 'challenge'), S.choose(c, me, id, 'buy_now')]);
    rec('マイページで選択（同時に2回押しても1回だけ）', [a, b].filter((x) => x.ok).length === 1);
    rec('他人は選べない', !(await S.choose(c, { id: '00000000-0000-0000-0000-000000000000', isAdmin: false }, id, 'decline')).ok);
    for (const l of REQUIRED_PHOTOS) await S.addPhoto(c, staff, id, { url: `https://buymo.me/selftest/${encodeURIComponent(l)}.jpg`, caption: l });
    const j1 = await repo.getJourney(id);
    for (const p of j1?.photos ?? []) await S.reviewPhoto(c, staff, id, p.url, 'approved');
    rec('出品条件を提示', await S.presentTerms(c, staff, id));
    rec('合意前は出品できない', !(await S.startListing(c, staff, id, null)).ok);
    rec('本人が合意', await S.agree(c, me, id, 1));
    rec('出品開始', await S.startListing(c, staff, id, null));
    now = new Date(now.getTime() + 7 * 86_400_000 + 3_600_000);
    const t1 = await S.tick(c, { appraisalId: id }); const t2 = await S.tick(c, { appraisalId: id });
    rec('1週目のリマインダーが対象になり、1回だけ記録', t1.reminded >= 1 && t2.reminded === 0, `1回目 ${t1.reminded}件・2回目 ${t2.reminded}件`);
    now = new Date(now.getTime() + 24 * 86_400_000);
    await S.tick(c, { appraisalId: id });
    const j2 = await repo.getJourney(id);
    rec('出品期限で「保証を使うか選択待ち」へ', j2?.stage === 'expired', j2?.stage);
    rec('買取保証を選択', await S.claimGuarantee(c, me, id, true));
    const { count } = await db.from('seller_journey_notices').select('dedupe_key', { count: 'exact', head: true }).eq('journey_id', j2!.id);
    rec('送信の記録（重複防止のキー）が残る', (count ?? 0) > 0, `${count}件`);

    // 販売者リンク（署名つき）：発行 → 正しく検証できる／改ざん・別案件・期限切れは通らない
    const link = new URL(S.caseLink(c, id));
    const t = link.searchParams.get('t') ?? '';
    rec('販売者リンクを発行（案件ページ・署名つき）', link.pathname === `/dashboard/appraisal/${id}` && !!t);
    rec('リンクの署名を検証できる', verifyLink(t, id, c.secret, now).ok);
    const tampered = `${t.slice(0, -2)}${t.endsWith('AA') ? 'BB' : 'AA'}`;
    rec('改ざんしたリンクは通らない', !verifyLink(tampered, id, c.secret, now).ok);
    rec('別の案件には使えない', !verifyLink(t, '00000000-0000-0000-0000-000000000000', c.secret, now).ok);
    rec('期限（14日）を過ぎると通らない', !verifyLink(t, id, c.secret, new Date(now.getTime() + 15 * 86_400_000)).ok);

    // ログインせずに申し込んだ案件：リンクがあれば本人のアカウントに紐づく／リンクなし・別人は不可／同じリンクは使い回せない
    const { data: an } = await db.from('appraisal_requests').insert({
      user_id: null, maker: 'テスト', model: '社内テスト車（未ログイン）', year: 2020, mileage_km: 10000, prefecture: '東京都', condition: 'good',
      contact_name: '社内テスト', contact_email: 'selftest@buymo.invalid', notes: '社内テスト（自動で削除）',
    }).select('id').maybeSingle();
    anonId = (an as { id: string } | null)?.id ?? null;
    if (anonId) {
      await S.presentOffer(c, staff, { appraisalId: anonId, buyPrice: 500_000, listPrice: 650_000, guaranteePrice: 450_000, pilot: true });
      const other = { id: '00000000-0000-0000-0000-000000000000', isAdmin: false, email: null };
      rec('リンクなし・メール不一致では紐づかない', !(await S.claimByLink(c, other, anonId, null)).ok);
      const at = new URL(S.caseLink(c, anonId)).searchParams.get('t');
      rec('リンクで本人のアカウントに紐づく', await S.claimByLink(c, { id: adminId, isAdmin: false, email: null }, anonId, at));
      const after = await repo.getAppraisal(anonId);
      rec('紐づいたあとは本人だけが見られる', after?.user_id === adminId && !(await S.claimByLink(c, other, anonId, at)).ok);
      const ja = await repo.getJourney(anonId);
      rec('使ったリンクは記録され、使い回せない', (ja?.used_tokens ?? []).length === 1);
    } else {
      rec('未ログイン案件のテストデータを作成', false);
    }

    rec('外部への送信は偽物の送り先だけ', sent.every((s) => s.includes('selftest') || s.startsWith(`line:${adminId}`)), `${sent.length}件`);
  } catch (e) {
    rec('例外', false, e instanceof Error ? e.message : String(e));
  } finally {
    await db.from('appraisal_requests').delete().eq('id', id); // ひもづく提示・状態・記録も消える（on delete cascade）
    if (anonId) await db.from('appraisal_requests').delete().eq('id', anonId);
    const { count: left } = await db.from('appraisal_requests').select('id', { count: 'exact', head: true }).in('id', [id, ...(anonId ? [anonId] : [])]);
    steps.push({ step: 'テストデータの後片付け', ok: (left ?? 0) === 0, detail: `残り ${left ?? 0}件` });
  }
  return { ok: steps.every((s) => s.ok), steps };
}
