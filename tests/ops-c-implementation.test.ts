import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SWITCH_STATE_LABEL, applyEvent, billingState, currentCharges, hasFixedFee, canReceiveInquiry, SAMPLE_PARTNERS, type PartnerAccount } from '../lib/ops/partner-account';
import { buildLedger, record, openDispute, decideDispute, monthlyStatement, issue, markPaid, refreshOverdue, dunningStage, amountLabel, SAMPLE_INQUIRIES, jstMonth } from '../lib/ops/inquiry-ledger';
import { plan, EVENTS, lintMessage, DEFAULT_PREFS } from '../lib/ops/notify';
import { liveView, LIVE_FIXTURES } from '../lib/ops/role-live';
import { ROLES } from '../lib/ops/roles';
import { validateMedia, advance, rank, SAMPLE_MEDIA } from '../lib/ops/media';
import { reviewSchedule, googleLinkFor, suspicious } from '../lib/ops/reviews';
import { PREPARED_INSTAGRAM, lintPost } from '../lib/marketing/prepared-instagram';

const fresh = (): PartnerAccount => ({ id: 'X', name: 'x', tier: 'registered', screening: 'pending', feeConsentId: null, switchState: 'none', unpaid: false, monthCount: 0, monthCap: null });

test('C 段階型：無料登録→審査→同意→掲載店→切替→加盟店。固定費は切替契約から', () => {
  let a = fresh();
  assert.throws(() => applyEvent(a, { type: 'fee_consented', consentId: 'c', at: '2026-12-01' }), /審査の通過後/);
  assert.equal(billingState(a), 'free');
  a = applyEvent(a, { type: 'screening_approved' });
  assert.equal(billingState(a), 'consent_required');
  assert.equal(canReceiveInquiry(a), false);
  a = applyEvent(a, { type: 'fee_consented', consentId: 'c', at: '2026-12-01' });
  assert.equal(a.tier, 'listing');
  assert.deepEqual(currentCharges(a), ['inquiry']);
  assert.equal(hasFixedFee(a), false);
  a = applyEvent(a, { type: 'switch_applied' });
  assert.equal(hasFixedFee(a), false, '申請だけでは固定費なし');
  assert.throws(() => applyEvent(a, { type: 'switch_step', step: 'contract', at: 'x' }), /審査の通過後/);
  a = applyEvent(a, { type: 'screening_approved' });
  a = applyEvent(a, { type: 'switch_step', step: 'contract', at: '2026-12-10' });
  assert.equal(hasFixedFee(a), true);
  assert.throws(() => applyEvent(a, { type: 'switch_withdrawn' }), /解約/);
  a = applyEvent(a, { type: 'switch_step', step: 'open', at: '2026-12-20' });
  assert.equal(a.tier, 'franchise');
  assert.ok(!currentCharges(a).includes('inquiry'), '営業開始で成果課金は止まる');
});

test('加盟店審査の見送りは掲載店に戻る・未払いは掲載停止', () => {
  const r = applyEvent({ ...SAMPLE_PARTNERS[5] }, { type: 'screening_rejected' });
  assert.equal(r.tier, 'listing');
  assert.equal(billingState(SAMPLE_PARTNERS[4]), 'suspended_unpaid');
  assert.equal(canReceiveInquiry(SAMPLE_PARTNERS[4]), false);
});

test('台帳：重複・無効・テストは課金なし、受けない店は記録しない、上限超えは課金なし', () => {
  const l = buildLedger(SAMPLE_INQUIRIES, SAMPLE_PARTNERS);
  const v = (id: string) => l.find((e) => e.inquiryId === id);
  assert.equal(v('Q-01')!.billable, true);
  assert.equal(v('Q-02')!.verdict.reason, 'duplicate');
  assert.equal(v('Q-04')!.verdict.reason, 'test');
  assert.equal(v('Q-05')!.billable, false);
  assert.equal(v('Q-08'), undefined, '無料登録店には記録しない');
  const capped = { ...SAMPLE_PARTNERS[3] };
  const e = record({ id: 'Z', shopId: capped.id, channel: 'form', contact: 'z@example.com', body: 'こんにちは', at: '2026-12-10T00:00:00Z' }, { ...capped, monthCap: 1 }, [{ ...v('Q-01')!, shopId: capped.id, month: '2026-12' }], []);
  assert.equal(e!.overCap, true);
  assert.equal(e!.billable, false);
  assert.equal(jstMonth('2026-11-30T16:00:00Z'), '2026-12');
});

test('申立て：期限内だけ、判断は担当者、受理で課金なし', () => {
  const l = buildLedger(SAMPLE_INQUIRIES, SAMPLE_PARTNERS);
  const e = l.find((x) => x.inquiryId === 'Q-07')!;
  assert.throws(() => openDispute(e, '理由', new Date('2026-12-30T00:00:00+09:00')), /期限/);
  const o = openDispute(e, '営業の電話だった', new Date('2026-12-13T00:00:00+09:00'));
  assert.equal(decideDispute(o, true).billable, false);
  assert.equal(decideDispute(o, false).billable, true);
});

test('月次：申立て期間中は集計中、単価未確定は金額未確定で請求不可、未払いの督促は段階的', () => {
  const l = buildLedger(SAMPLE_INQUIRIES, SAMPLE_PARTNERS);
  const s1 = monthlyStatement(l, 'P-003', '2026-12', new Date('2026-12-17T00:00:00+09:00'));
  assert.equal(s1.state, 'draft');
  const s2 = monthlyStatement(l, 'P-003', '2026-12', new Date('2027-01-05T00:00:00+09:00'));
  assert.equal(s2.state, 'locked');
  assert.equal(s2.amount, null);
  assert.match(amountLabel(s2), /未確定/);
  assert.throws(() => issue(s2, '2027-01-31'), /単価/);
  const priced = monthlyStatement(l, 'P-003', '2026-12', new Date('2027-01-05T00:00:00+09:00'), 100);
  const iss = issue(priced, '2027-01-31T00:00:00+09:00');
  const od = refreshOverdue(iss, new Date('2027-02-16T00:00:00+09:00'));
  assert.equal(od.state, 'overdue');
  assert.equal(dunningStage(od, new Date('2027-02-16T00:00:00+09:00'))!.by, 'staff');
  assert.equal(dunningStage(od, new Date('2027-02-02T00:00:00+09:00'))!.by, 'notify');
  assert.equal(markPaid(od).state, 'paid');
});

test('通知：マイページは常に、LINEは連携済みのみ、夜間は翌朝、重複なし、送信しない', () => {
  const at = new Date('2026-12-17T22:30:00+09:00');
  const a = plan({ to: 'u', event: 'docs_missing', ref: 'r', at });
  assert.deepEqual(a.map((x) => x.channel), ['mypage', 'email']);
  assert.ok(a.every((x) => x.dryRun === true));
  assert.equal(a.find((x) => x.channel === 'email')!.sendAt, new Date('2026-12-18T09:00:00+09:00').toISOString());
  assert.equal(a.find((x) => x.channel === 'mypage')!.sendAt, at.toISOString());
  const b = plan({ to: 'u', event: 'docs_missing', ref: 'r', at, prefs: { ...DEFAULT_PREFS, lineLinked: true }, already: a });
  assert.deepEqual(b.map((x) => x.channel), ['line']);
  const muted = plan({ to: 'u', event: 'review_request', ref: 'r', at: new Date('2026-12-17T10:00:00+09:00'), prefs: { ...DEFAULT_PREFS, muted: ['review_request'] } });
  assert.deepEqual(muted.map((x) => x.channel), ['mypage']);
  for (const e of EVENTS) assert.deepEqual(lintMessage(e), [], e.key);
});

test('データ連携：12の立場すべてで組み立てられ、枠（出す項目）は変わらない', () => {
  assert.equal(LIVE_FIXTURES.length, ROLES.length);
  for (const r of ROLES) {
    const f = LIVE_FIXTURES.find((x) => x.role === r.key);
    assert.ok(f, r.key);
    const v = liveView(f!);
    assert.deepEqual(Object.keys(v.sections), Object.keys(r.sections), r.key);
    assert.ok(v.next.length <= 3, `${r.key}: 次にやることは3件まで`);
    assert.ok(!/\d[\d,]*円/.test(JSON.stringify(v.billing ?? {})), `${r.key}: 料金に金額を出さない`);
    if (r.group === 'customer') {
      assert.ok(!/本部/.test(JSON.stringify({ h: v.home, n: v.next, s: v.sections })), `${r.key}: お客様向けに本部`);
      assert.ok(!/AI/.test(JSON.stringify({ h: v.home, n: v.next, s: v.sections }).replace(/自動音声（AI）/g, '')), `${r.key}: お客様向けに「AI」単独`);
    }
  }
  const listing = liveView(LIVE_FIXTURES.find((f) => f.role === 'listing')!);
  assert.match(listing.sections.billing!.rows!.map((x) => x.v).join(), /未確定/);
});

test('メディア：最上級・PR表示漏れ・区分の混同を止める。PR枠はランキングに入れない', () => {
  const bad = SAMPLE_MEDIA.find((m) => m.id === 'M-06')!;
  assert.ok(validateMedia(bad).length >= 2);
  assert.throws(() => advance({ ...bad, state: 'review' }, 'scheduled', '2027-01-01'));
  const ok = SAMPLE_MEDIA.find((m) => m.id === 'M-01')!;
  assert.equal(advance(ok, 'scheduled', '2027-01-01').state, 'scheduled');
  assert.throws(() => advance(ok, 'published'));
  assert.ok(validateMedia({ ...ok, kind: 'shop', shopClass: 'listing', body: 'BUYMO加盟店です' }).some((e) => /混ぜない/.test(e)));
  const r = rank([{ id: 'a', name: 'a', shopClass: 'listing', sponsored: true, scores: { area: 9 } }, { id: 'b', name: 'b', shopClass: 'listing', sponsored: false, scores: { area: 1 } }]);
  assert.deepEqual(r.ranked.map((x) => x.id), ['b']);
  assert.deepEqual(r.pr.map((x) => x.id), ['a']);
});

test('口コミ：依頼の予定・Google誘導は星で選別しない・虚偽の疑いを検知', () => {
  assert.equal(reviewSchedule(new Date('2026-12-10T00:00:00Z')).length, 2);
  assert.equal(googleLinkFor(1, 'ChIJabcdefghij'), googleLinkFor(5, 'ChIJabcdefghij'));
  const f = suspicious({ id: 'r', targetId: 's', transactionId: null, transactionCompleted: false, authorContact: 'S@x.com', deviceId: 'd', stars: 5, body: '' }, [{ targetId: 's', contacts: ['s@x.com'], deviceIds: ['d'] }], []);
  assert.equal(f.length, 3);
});

test('Instagram：9本・表現の確認', () => {
  assert.equal(PREPARED_INSTAGRAM.length, 9);
  for (const p of PREPARED_INSTAGRAM) assert.deepEqual(lintPost(p), [], String(p.n));
});

test('提案SQL：migrations の外・既存テーブルを壊さない・RLS あり・戻しがある', () => {
  const sql = readFileSync('docs/setup/proposed/2026-12-17_ops_c_policy.sql', 'utf8');
  const body = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n').toLowerCase();
  assert.ok(!/\bdrop\b/.test(body), 'DROP なし');
  assert.ok(!/\btruncate\b|\bdelete\s+from\b/.test(body));
  const created = [...body.matchAll(/create table if not exists public\.(\w+)/g)].map((m) => m[1]);
  for (const m of body.matchAll(/alter table public\.(\w+)/g)) assert.ok(created.includes(m[1]), `既存テーブル ${m[1]} を変更しない`);
  for (const t of created) assert.ok(body.includes(`alter table public.${t} enable row level security`), `${t}: RLS`);
  const rb = readFileSync('docs/setup/proposed/2026-12-17_ops_c_policy.rollback.sql', 'utf8').toLowerCase();
  const dropped = [...rb.matchAll(/drop table if exists public\.(\w+)/g)].map((m) => m[1]);
  assert.deepEqual([...dropped].sort(), [...created].sort(), '戻しは作ったテーブルだけ');
});

test('画面に内部コード（英語の状態名）を出さない', () => {
  const CODE = /\b(none|apply|disclose|review|contract|training|open|pending|docs_missing|approved|rejected|registered|listing|franchise_review|franchise|draft|locked|issued|paid|overdue|scheduled|published|withdrawn|duplicate|invalid_contact|solicitation|phone_tap|handoff|no_answer|callback|opt_out|mypage|line|email)\b/;
  for (const f of LIVE_FIXTURES) {
    const v = liveView(f);
    const texts: string[] = [v.home.eyebrow, v.home.headline, v.home.sub, ...v.next.map((n) => n.label)];
    for (const s of Object.values(v.sections)) texts.push(s!.summary, ...(s!.rows ?? []).flatMap((r) => [r.k, r.v]), s!.badge?.text ?? '');
    if (v.billing) texts.push(v.billing.plan, v.billing.state, ...v.billing.rows.flatMap((r) => [r.k, r.v]));
    for (const t of texts) assert.ok(!CODE.test(t), `${f.role}: 「${t}」`);
  }
  for (const k of Object.keys(SWITCH_STATE_LABEL)) assert.ok(!CODE.test(SWITCH_STATE_LABEL[k as keyof typeof SWITCH_STATE_LABEL]));
});
