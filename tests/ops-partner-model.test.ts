import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { activeCharges, chatCharge, CHARGE_RULES, PLANS, switchEligibility, type ChatEvent } from '../lib/ops/partner-model';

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

test('金額を持たない・未確定の扱い・おすすめはC', () => {
  const text = JSON.stringify({ CHARGE_RULES, PLANS });
  assert.doesNotMatch(text, /[0-9０-９][0-9０-９,]*\s*(円|%|％)/);
  assert.equal(CHARGE_RULES.find((r) => r.kind === 'inquiry')!.status, 'decided');
  for (const r of CHARGE_RULES.filter((x) => x.kind !== 'inquiry')) assert.equal(r.status, 'tentative', r.kind);
  assert.deepEqual(PLANS.filter((p) => p.recommended).map((p) => p.key), ['C']);
});

test('文書11：未確定の明記と、条文案（無料登録・切替・SV・同意・ダウングレード）がある', () => {
  const s = fs.readFileSync(path.join(process.cwd(), 'docs/legal/11-partner-model.md'), 'utf8');
  for (const w of ['法務最終確認前', 'すべて未確定', '無料登録規約', '加盟店切替契約', 'SV業務委託契約', 'チャット課金の同意', 'ダウングレード', 'おすすめ案']) assert.match(s, new RegExp(w), w);
  assert.doesNotMatch(s, /[0-9０-９][0-9０-９,]*\s*円/);
});
