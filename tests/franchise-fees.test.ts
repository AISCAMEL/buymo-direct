import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PRICING_DEFAULTS, franchiseInitialCosts, franchiseMonthlyBreakdown, mergePricingConfig } from '../lib/pricing-config';
import { computeFranchiseFee, franchiseFeeLines, readFranchiseBilling } from '../lib/franchise';
import { DEFAULT_SETTINGS, undecided } from '../lib/ops-core/config';
import { TEMPLATES, cleanFields, fieldProblems, renderContract } from '../lib/contracts/templates';

// 加盟店の確定条件（2026-12-24）：加盟時の合計 税込110万円
// ＝加盟金 税込55万円（税別50万円）＋研修費 税込22万円（税別20万円）＋開業サポート費 23万円＋保証金 10万円。
// 月額は税別55,000円（システム利用料22,000円を含む）。

test('加盟時の合計は税込110万円（既定の料金設定）', () => {
  const c = franchiseInitialCosts(PRICING_DEFAULTS);
  assert.deepEqual([c.joining, c.training, c.support, c.deposit, c.total], [550_000, 220_000, 230_000, 100_000, 1_100_000]);
  assert.deepEqual(c.rows.map((r) => r.exclTax), [500_000, 200_000, null, null]);
});

test('本番に残っている旧い保存値（加盟金 税別55万円・新しい項目なし）でも合計は税込110万円', () => {
  const old = mergePricingConfig({ joiningFee: 550_000, franchiseDeposit: 100_000, membershipMonthlyFee: 33_000, franchiseSystemFee: 22_000 });
  assert.equal(franchiseInitialCosts(old).total, 1_100_000);
  assert.equal(franchiseInitialCosts(mergePricingConfig({})).total, 1_100_000);
  // 改定後に画面で保存した値（新しい項目つき）は、550,000 でもそのまま使う
  const saved = mergePricingConfig({ joiningFee: 550_000, franchiseTrainingFee: 200_000, franchiseSupportFee: 230_000 });
  assert.equal(saved.joiningFee, 550_000);
  // 旧い既定と違う額を保存していたら、本部が決めた額として尊重する
  assert.equal(mergePricingConfig({ joiningFee: 300_000 }).joiningFee, 300_000);
  // 保存→読み直しで変わらない
  assert.deepEqual(mergePricingConfig(JSON.parse(JSON.stringify(old))), old);
});

test('加盟店の月額＝会費＋システム利用料＝税別55,000円（システム利用料は内数・二重計上しない）', () => {
  assert.deepEqual(franchiseMonthlyBreakdown(PRICING_DEFAULTS), { membership: 33_000, system: 22_000, total: 55_000 });
  assert.equal(franchiseMonthlyBreakdown(mergePricingConfig({ membershipMonthlyFee: 33_000 })).total, 55_000);
});

test('加盟申込の請求額：振込は税込110万円、カードは加盟金の3.6%（19,800円）だけ上乗せ', () => {
  const inv = computeFranchiseFee(PRICING_DEFAULTS, 'invoice');
  assert.deepEqual(inv, { joiningFee: 550_000, trainingFee: 220_000, supportFee: 230_000, deposit: 100_000, surcharge: 0, total: 1_100_000 });
  const card = computeFranchiseFee(PRICING_DEFAULTS, 'card');
  assert.equal(card.surcharge, 19_800);
  assert.equal(card.total, 1_119_800);
  assert.match(franchiseFeeLines(inv)[0], /加盟時の合計（税込）：1,100,000円/);
  assert.match(franchiseFeeLines(inv)[1], /加盟金 550,000円・研修費 220,000円・開業サポート費 230,000円・保証金 100,000円$/);
  assert.match(franchiseFeeLines(card)[1], /カード決済の手数料 19,800円$/);
});

test('保存済みの旧い申込は「税別・加盟金だけ」のまま読む（書き換えない）', () => {
  assert.deepEqual(readFranchiseBilling({ joining_fee: 550_000, surcharge: 0, total: 550_000 }), { legacy: true, others: 0, taxLabel: '税別' });
  assert.deepEqual(readFranchiseBilling({ joining_fee: 550_000, surcharge: 19_800, total: 569_800 }), { legacy: true, others: 0, taxLabel: '税別' });
  for (const m of ['invoice', 'card'] as const) {
    const f = computeFranchiseFee(PRICING_DEFAULTS, m);
    assert.deepEqual(readFranchiseBilling({ joining_fee: f.joiningFee, surcharge: f.surcharge, total: f.total }), { legacy: false, others: 550_000, taxLabel: '税込' });
  }
});

const contractFields = (over: Record<string, string> = {}) => cleanFields('franchise', {
  ...Object.fromEntries(TEMPLATES.franchise.fields.map((d) => [d.key, `値_${d.key}`])),
  joining_fee_incl: '550000', training_fee_incl: '220,000円', support_fee_incl: '230000', deposit: '100000', monthly: '55000', ...over,
});

test('加盟店契約書：内訳・税別額・加盟時の合計が税込110万円でそろう', () => {
  const f = contractFields();
  assert.deepEqual(fieldProblems('franchise', f), []);
  const { body } = renderContract('franchise', f, false);
  for (const w of ['・加盟金：550,000円（税込。税別 500,000円）', '・研修費：220,000円（税込。税別 200,000円）', '・開業サポート費：230,000円（税込）', '・保証金：100,000円（税込）', '・加盟時の合計：1,100,000円（税込', '・月額：55,000円（税別。消費税10%を加えた額 60,500円）']) {
    assert.ok(body.includes(w), w);
  }
  assert.ok(!body.includes('605,000'), '加盟金に消費税を二重にかけない');
  assert.match(TEMPLATES.franchise.checks(f)[0], /加盟時に合計 1,100,000円（税込/);
});

test('加盟店契約書：旧い下書きの加盟金（税別）は引き継がず、入れ直すまで送れない', () => {
  const old = cleanFields('franchise', { ...contractFields(), joining_fee: '550000', joining_fee_incl: '', training_fee_incl: '', support_fee_incl: '' });
  assert.equal('joining_fee' in old, false);
  assert.equal(fieldProblems('franchise', old).filter((x) => x.includes('未入力')).length, 3);
});

test('加盟店契約書：改定前に送った契約書の確認事項は、本文と同じ旧い書き方のまま', () => {
  const sent = { joining_fee: '550000', deposit: '100000', monthly: '55000', disclosure: '12月1日' };
  assert.equal(TEMPLATES.franchise.checks(sent)[0], '加盟金 550,000円（税別）、保証金 100,000円（税込）、月額 55,000円（税別）がかかります。');
});

test('/admin/ops：加盟時の費用・月額は確定、出品料・成約手数料は別途（金額・率は未指定）', () => {
  const u = undecided(DEFAULT_SETTINGS).find((x) => x.key === 'franchise_fees');
  assert.ok(u);
  const text = `${u!.label} ${u!.note}`;
  assert.match(text, /出品料・成約手数料は別途（金額・率は未指定）/);
  assert.match(text, /加盟時の合計 1,100,000円（税込。加盟金 550,000円・研修費 220,000円・開業サポート費 230,000円・保証金 100,000円）/);
  assert.match(text, /月額 55,000円（税別・システム利用料22,000円を含む）/);
  assert.match(text, /確定済み/);
});

test('教材・公開ページ・申込フォームに、旧い表記（加盟金 税別55万円・金額は審査後）が残っていない', () => {
  const read = (f: string) => readFileSync(f, 'utf8');
  assert.match(read('lib/academy-data.json'), /加盟時の合計 1,100,000円（税込）/);
  for (const f of ['lib/academy-data.json', 'lib/ops-core/config.ts', 'lib/contracts/templates.ts']) assert.doesNotMatch(read(f), /加盟金 550,000円（税別）/, f);
  for (const f of ['app/fc/page.tsx', 'app/franchise/page.tsx', 'app/seminar/page.tsx', 'components/FranchiseApplyForm.tsx']) {
    assert.doesNotMatch(read(f), /審査OK後|審査が通ったあと|金額を表示していません|すでに中古車販売を営む事業者様/, f);
  }
  for (const f of ['app/fc/page.tsx', 'app/franchise/page.tsx', 'app/seminar/page.tsx']) {
    assert.match(read(f), /<FranchiseCosts/, f);
    assert.match(read(f), /未経験の方も、中古車販売等の事業者の方も対象/, f);
  }
  assert.match(read('app/lp/fc/lp-html.ts'), /未経験の方も、中古車販売等の事業者の方も対象/);
});
