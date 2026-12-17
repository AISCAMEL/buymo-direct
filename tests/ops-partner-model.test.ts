import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { activeCharges, C_FLOW, C_POLICY, chatCharge, CHARGE_RULES, PLANS, switchEligibility, type ChatEvent } from '../lib/ops/partner-model';
import { ROLES } from '../lib/ops/roles';
import { FLOWS } from '../lib/ops/flows';

const base: ChatEvent = { from: 'customer', handledBy: 'shop', tier: 'listing', firstContact: true, valid: true, consented: true, monthCount: 0, monthCap: 10 };

test('チャット課金：お客様には課金しない／掲載店は最初の有効なやりとりだけ', () => {
  assert.deepEqual([chatCharge(base).charge, chatCharge(base).who], [true, 'shop']);
  assert.equal(chatCharge({ ...base, firstContact: false }).charge, false);
  assert.equal(chatCharge({ ...base, valid: false }).charge, false);
  assert.equal(chatCharge({ ...base, consented: false }).charge, false);
  assert.equal(chatCharge({ ...base, monthCount: 10 }).charge, false);
  assert.equal(chatCharge({ ...base, tier: 'registered' }).charge, false);
});

test('チャット課金：加盟店は自店で受けた分は追加なし、担当者の一次対応は受付したときだけ', () => {
  assert.equal(chatCharge({ ...base, tier: 'franchise' }).charge, false);
  assert.equal(chatCharge({ ...base, tier: 'franchise', handledBy: 'buymo_staff', accepted: false }).charge, false);
  assert.equal(chatCharge({ ...base, tier: 'franchise', handledBy: 'buymo_staff', accepted: true }).who, 'franchise');
});

test('切替：契約前は問い合わせ料金だけ、契約で初期費用、営業開始で問い合わせ料金を止める（二重課金なし）', () => {
  assert.deepEqual(activeCharges('none'), ['inquiry']);
  assert.deepEqual(activeCharges('review'), ['inquiry']);
  assert.ok(activeCharges('contract').includes('joining_fee'));
  assert.ok(!activeCharges('open').includes('inquiry'));
  assert.ok(activeCharges('open').includes('monthly'));
});

test('切替の条件', () => {
  const ok = switchEligibility({ listingMonths: 0, unpaid: false, openComplaints: 0, hasKobutsuLicense: true, agreedDisclosure: true });
  assert.equal(ok.ok, true);
  assert.equal(switchEligibility({ listingMonths: 3, unpaid: true, openComplaints: 0, hasKobutsuLicense: true, agreedDisclosure: true }).ok, false);
});

test('金額を持たない・額は未確定・時期は確定・C を採用し A／B は不採用の記録', () => {
  const text = JSON.stringify({ CHARGE_RULES, PLANS });
  assert.doesNotMatch(text, /[0-9０-９][0-9０-９,]*\s*(円|%|％)/);
  assert.equal(CHARGE_RULES.find((r) => r.kind === 'inquiry')!.status, 'decided');
  for (const r of CHARGE_RULES.filter((x) => x.kind !== 'inquiry')) assert.equal(r.status, 'tentative', r.kind);
  assert.deepEqual(PLANS.filter((p) => p.status === 'adopted').map((p) => p.key), ['C']);
  assert.deepEqual(PLANS.filter((p) => p.status === 'rejected').map((p) => p.key), ['A', 'B']);
  for (const p of PLANS.filter((x) => x.status === 'rejected')) assert.ok(p.whyNot, p.key);
  for (const r of CHARGE_RULES) assert.equal(r.timing, 'decided', r.kind);
});

test('文書11：未確定の明記と、条文案（無料登録・切替・SV・同意・ダウングレード）がある', () => {
  const s = fs.readFileSync(path.join(process.cwd(), 'docs/legal/11-partner-model.md'), 'utf8');
  for (const w of ['法務最終確認前', 'すべて未確定', '無料登録規約', '加盟店切替契約', 'SV業務委託契約', 'チャット課金の同意', 'ダウングレード', '確定方針', 'C 段階型を採用', '不採用']) assert.match(s, new RegExp(w), w);
  assert.doesNotMatch(s, /案A／B／Cのどれにするか/);
  assert.doesNotMatch(s, /[0-9０-９][0-9０-９,]*\s*円/);
});

test('C 段階型の順序：無料登録→審査→料金表に同意→掲載開始→問い合わせで成果課金→切替契約で初めて固定費', () => {
  assert.deepEqual(C_FLOW.map((x) => x.n), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(C_FLOW.map((x) => x.starts), ['none', 'none', 'consent', 'none', 'variable', 'fixed', 'switch']);
  // 固定費は切替契約より前に出てこない
  const fixedAt = C_FLOW.findIndex((x) => x.starts === 'fixed');
  assert.ok(C_FLOW.slice(0, fixedAt).every((x) => !/固定費/.test(x.charge)));
});

test('一貫性：文書03・04・11、運用フロー、立場別マイページ（無料登録店・掲載店・加盟店・SV・本部）が C 段階型を確定方針として示す', () => {
  for (const f of ['03-listing-shop.md', '04-franchise.md', '11-partner-model.md', 'README.md']) {
    const s = fs.readFileSync(path.join(process.cwd(), 'docs/legal', f), 'utf8');
    assert.match(s, /確定方針[^\n]*C 段階型|C 段階型[^\n]*確定方針/, f);
  }
  const listing = FLOWS.find((x) => x.key === 'listing')!;
  assert.ok(listing.rules.some((r) => /確定方針 C 段階型/.test(r)));
  assert.ok(listing.steps.some((st) => /料金表に電子契約で同意/.test(st.do)));
  assert.ok(FLOWS.find((x) => x.key === 'franchise')!.rules.some((r) => /確定方針 C 段階型/.test(r)));
  for (const k of ['registered', 'listing', 'franchise', 'sv', 'hq']) {
    const r = ROLES.find((x) => x.key === k)!;
    assert.ok(r.billing!.rows.some((row) => row.v.includes(C_POLICY.name)), k);
  }
});
