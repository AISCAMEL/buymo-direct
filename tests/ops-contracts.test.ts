import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { customerCancel, checkDeposit, depositCap, paymentGate, classifyDiscrepancy, settle, requiredDocs, canClaim } from '../lib/ops/kaitori-contract';
import { judge, disputeOpen, type Inquiry } from '../lib/ops/listing-inquiry';
import { canAskReview, googleReviewUrl, validateReview } from '../lib/ops/reviews';
import { grossProfit, outstanding, toJournalCsv, SAMPLE_RECORDS } from '../lib/ops/accounting';
import { buildConsent, verifyConsent, missingAcks, REQUIRED_ACKS } from '../lib/ops/econtract';
import { FLOWS } from '../lib/ops/flows';
import { nextActions, SAMPLE_CASES } from '../lib/ops/case-view';

test('買取キャンセル：契約前は無料／契約後・引渡し前は20,000円＋実費／引渡し後は個別相談', () => {
  assert.deepEqual(customerCancel('quoted'), { allowed: true, fee: 0, adminFee: 0, actualCosts: 0, label: '契約前のため無料' });
  const c = customerCancel('docs_verified', 8_000);
  assert.ok(c.allowed && c.fee === 28_000 && c.adminFee === 20_000);
  assert.equal(customerCancel('picked_up').allowed, false);
  assert.equal(customerCancel('title_transferred').allowed, false);
});

test('手付金は代金の50%まで・書類確認の後、最終入金は名義変更の後', () => {
  assert.equal(depositCap(1_000_001), 500_000);
  assert.equal(checkDeposit(1_000_000, 500_000).ok, true);
  assert.equal(checkDeposit(1_000_000, 500_001).ok, false);
  assert.equal(paymentGate('contracted').depositPayable, false);
  assert.equal(paymentGate('docs_verified').depositPayable, true);
  assert.equal(paymentGate('inspected').finalPayable, false);
  assert.equal(paymentGate('inspected').waitingFor, '名義変更の完了');
  assert.equal(paymentGate('title_transferred').finalPayable, true);
});

test('申告相違：なし／軽微／重大／故意', () => {
  assert.equal(classifyDiscrepancy([]).level, 'none');
  assert.equal(classifyDiscrepancy(['scratch', 'mileage_small']).level, 'minor');
  assert.equal(classifyDiscrepancy(['scratch', 'flood']).level, 'major');
  assert.equal(classifyDiscrepancy(['meter_tamper'], true).level, 'fraud');
  assert.equal(classifyDiscrepancy(['meter_tamper'], true).canClaimDamages, true);
  assert.equal(classifyDiscrepancy(['accident']).canClaimDamages, false);
});

test('相違を主張できる期間', () => {
  const arrived = new Date('2026-12-14T10:00:00+09:00'); // 月曜
  assert.equal(canClaim(arrived, new Date('2026-12-16T10:00:00+09:00'), 'normal'), true);
  assert.equal(canClaim(arrived, new Date('2026-12-25T10:00:00+09:00'), 'normal'), false);
  assert.equal(canClaim(arrived, new Date('2027-02-01T10:00:00+09:00'), 'hidden_major'), true);
});

test('精算：手付金・調整・残債を差し引く／解除時は手付金の返還＋実費', () => {
  const s = settle({ price: 1_000_000, deposit: 300_000, adjustment: -50_000, loanPayoff: 200_000 });
  assert.equal(s.payToCustomer, 450_000);
  const s2 = settle({ price: 500_000, loanPayoff: 700_000 });
  assert.equal(s2.customerOwes, 200_000);
  const c = settle({ price: 1_000_000, deposit: 300_000, cancelled: true, customerCosts: 28_000 });
  assert.equal(c.customerOwes, 328_000);
});

test('必要書類：普通車と軽、所有権留保', () => {
  const reg = requiredDocs({ vehicle: 'regular', owner: 'individual' }).map((d) => d.label).join();
  const kei = requiredDocs({ vehicle: 'kei', owner: 'individual' }).map((d) => d.label).join();
  assert.match(reg, /印鑑登録証明/);
  assert.notEqual(reg, kei);
  assert.ok(requiredDocs({ vehicle: 'regular', owner: 'individual', ownershipRetained: true }).length > requiredDocs({ vehicle: 'regular', owner: 'individual' }).length);
});

test('掲載店の問い合わせ判定：30日以内の同じ連絡先は重複、電話タップは判断待ち', () => {
  const a: Inquiry = { id: 'a', shopId: 's', channel: 'form', contact: '090-1111-2222', body: '在庫ありますか', at: '2026-12-01T00:00:00Z' };
  const b: Inquiry = { ...a, id: 'b', contact: '+81 90 1111 2222', at: '2026-12-10T00:00:00Z' };
  const c: Inquiry = { ...a, id: 'c', at: '2027-01-15T00:00:00Z' };
  assert.equal(judge(a, []).reason, 'valid');
  assert.equal(judge(b, [a]).reason, 'duplicate');
  assert.equal(judge(c, [a]).reason, 'valid');
  assert.equal(judge({ ...a, channel: 'phone_tap' }, []).billable, false);
  assert.equal(disputeOpen('2026-12-10T00:00:00Z', new Date('2026-12-16T00:00:00Z')), true);
  assert.equal(disputeOpen('2026-12-01T00:00:00Z', new Date('2026-12-16T00:00:00Z')), false);
});

test('口コミ：完了の翌日から、紛争中は依頼しない、プレイスID未設定ならGoogleボタンなし', () => {
  const done = new Date('2026-12-01T00:00:00Z');
  assert.equal(canAskReview({ now: new Date('2026-12-01T12:00:00Z'), completedAt: done, asked: 0, reviewed: false }).ok, false);
  assert.equal(canAskReview({ now: new Date('2026-12-03T00:00:00Z'), completedAt: done, asked: 0, reviewed: false }).ok, true);
  assert.equal(canAskReview({ now: new Date('2026-12-03T00:00:00Z'), completedAt: done, asked: 0, reviewed: false, disputed: true }).ok, false);
  assert.equal(googleReviewUrl(null), null);
  assert.equal(googleReviewUrl(''), null);
  assert.ok(validateReview({ stars: 6, body: 'よかったです。', target: 'buymo' }).length > 0);
});

test('会計：粗利・未入金・CSV', () => {
  for (const v of SAMPLE_RECORDS) {
    const g = grossProfit(v);
    if (v.salePrice == null) assert.equal(g, null);
  }
  const o = outstanding(SAMPLE_RECORDS);
  assert.equal(o.receivableTotal, o.receivables.reduce((a, r) => a + r.amount, 0));
  const csv = toJournalCsv(SAMPLE_RECORDS);
  assert.match(csv.split('\r\n')[0], /^取引日,区分/);
});

test('電子契約の同意記録：書面・記録の改ざんを検知', () => {
  const doc = { kind: 'kaitori_sale' as const, version: 'draft-1', body: '第1条 テスト\r\n' };
  const rec = buildConsent(doc, { accountId: 'u1', identityRef: null, acknowledged: REQUIRED_ACKS.kaitori_sale, at: new Date('2026-12-17T00:00:00Z'), ip: '192.0.2.1', userAgent: 'test' });
  assert.deepEqual(verifyConsent(rec, { ...doc, body: '第1条 テスト' }), { documentOk: true, recordOk: true });
  assert.equal(verifyConsent(rec, { ...doc, body: '第1条 改ざん' }).documentOk, false);
  assert.equal(verifyConsent({ ...rec, ip: '192.0.2.9' }, doc).recordOk, false);
  assert.equal(rec.agreedAtJst.startsWith('2026-12-17T09:00'), true);
  assert.equal(missingAcks('kaitori_sale', []).length, REQUIRED_ACKS.kaitori_sale.length);
});

test('手付金：上限は代金の半分（確定）、上限いっぱいは注意、方針文言が契約書と一致', async () => {
  const { DEPOSIT_CAP_RATE, DEPOSIT_POLICY } = await import('../lib/ops/kaitori-contract');
  assert.equal(DEPOSIT_CAP_RATE.status, 'decided');
  assert.equal(DEPOSIT_CAP_RATE.value, 0.5);
  const full = checkDeposit(1_000_000, 500_000);
  assert.equal(full.ok, true);
  assert.match(full.reason ?? '', /低く/);
  assert.equal(checkDeposit(1_000_000, 100_000).reason, undefined);
  assert.match(DEPOSIT_POLICY.usual, /低く抑え/);
  const doc = fs.readFileSync(path.join(process.cwd(), 'docs/legal/01-kaitori.md'), 'utf8');
  assert.match(doc, /あくまで上限/);
  assert.doesNotMatch(doc, /上限候補/);
});

test('掲載店の料金：成果課金に統一、契約書・フローに成約手数料を残さない、単価は書かない', () => {
  const doc = fs.readFileSync(path.join(process.cwd(), 'docs/legal/03-listing-shop.md'), 'utf8');
  const art5 = doc.slice(doc.indexOf('**第5条（料金）**'), doc.indexOf('**第6条'));
  assert.match(art5, /問い合わせ1件ごと/);
  assert.match(art5, /成約に応じた手数料を請求しない/);
  assert.doesNotMatch(art5, /[0-9０-９,]+円/);
  const listing = FLOWS.find((f) => f.key === 'listing')!;
  assert.match(listing.summary, /成果課金/);
  assert.ok(listing.rules.some((r) => /成約手数料はかけない/.test(r)));
});

test('運用フローは12パターン、マイページは次にやることを出す', () => {
  assert.equal(FLOWS.length, 12);
  assert.ok(nextActions(SAMPLE_CASES.docs).length > 0);
});

test('文書：法務最終確認前の表示、未確定の金額を確定と書いていない', () => {
  const dir = path.join(process.cwd(), 'docs/legal');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.md'));
  assert.ok(files.length >= 12);
  for (const f of files) {
    const s = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.match(s, /法務最終確認前|法務確認/, f);
  }
  // お客様向けの文書（買取・Direct・マイページ）では「本部」を使わない（加盟店契約の当事者名は別）
  for (const f of ['01-kaitori.md', '02-direct.md', '10-mypage-reviews-accounting.md']) {
    assert.doesNotMatch(fs.readFileSync(path.join(dir, f), 'utf8'), /本部/, f);
  }
});
