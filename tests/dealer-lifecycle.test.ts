import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dealerFieldsFromLead, parseLeadMessage, prefectureFromArea } from '../lib/lead-dealer';
import { canSetStatementStatus, closingDateFor, closingEndExclusive } from '../lib/fee-statement';
import { computeCaseFee } from '../lib/matching-fee';
import { partnerNextStatuses } from '../lib/cases';
import { PRICING_DEFAULTS } from '../lib/pricing-config';

const MSG = '申込区分: 掲載店\n会社名・屋号: 株式会社テスト\n店舗名: テスト自動車\nエリア: 福島県いわき市\n---\n店舗名: 自由記入の店名';

test('申込 → 加盟店：店名は 店舗名・会社名・氏名 の順、エリアは審査の内容を優先', () => {
  const f = dealerFieldsFromLead({ name: '導線テスト', phone: '000', message: MSG, business_type_wish: 'dealer_listing' });
  assert.deepEqual(f, { name: 'テスト自動車', company_name: '株式会社テスト', phone: '000', prefecture: '福島県', service_area: '福島県いわき市', business_type: 'corporation' });
  assert.equal(dealerFieldsFromLead({ name: '導線テスト', message: MSG.replace('店舗名: テスト自動車\n', '') }).name, '株式会社テスト');
  assert.equal(dealerFieldsFromLead({ name: '導線テスト', message: '自由記入だけ' }).name, '導線テスト');
  const r = dealerFieldsFromLead({ message: MSG, records: { review: { area: 'いわき市・双葉郡' } } });
  assert.equal(r.service_area, 'いわき市・双葉郡');
  assert.equal(r.prefecture, '福島県', '審査のエリアに都道府県が無ければ申込の内容から');
});

test('自由記入の部分は読まない・都道府県は推測しない', () => {
  assert.equal(parseLeadMessage('申込区分: FC加盟店\n---\n店舗名: 偽').storeName, '');
  assert.equal(prefectureFromArea('いわき市'), null);
  assert.equal(prefectureFromArea('東京'), '東京都');
  assert.equal(prefectureFromArea('宮城県・福島県'), '宮城県');
});

test('締め：日本時間の締め日の終わりまで・月の境目', () => {
  assert.equal(closingEndExclusive('2026-12-31'), '2026-12-31T15:00:00.000Z');
  assert.equal(closingEndExclusive(''), null);
  assert.equal(closingDateFor(new Date('2026-12-31T16:00:00Z'), 0), '2027-01-31', '日本時間ではもう1月');
  assert.equal(closingDateFor(new Date('2026-12-21T00:00:00Z'), 20), '2026-12-20');
});

test('キャンセル済みの請求は入金済みにできない', () => {
  assert.equal(canSetStatementStatus('issued', 'paid'), true);
  assert.equal(canSetStatementStatus('cancelled', 'paid'), false);
  assert.equal(canSetStatementStatus('cancelled', 'cancelled'), false);
  assert.equal(canSetStatementStatus('issued', 'draft'), false);
});

test('案件：直接相談は手数料なし、本部紹介は価格帯の定額、完了へは直接進めない', () => {
  assert.equal(computeCaseFee('PARTNER', 'buyback', 1_000_000, PRICING_DEFAULTS), null);
  const hq = computeCaseFee('HQ', 'buyback', 1_000_000, PRICING_DEFAULTS)!;
  assert.equal(hq.category, '本部紹介料');
  assert.equal(hq.total, hq.feeExclTax + hq.tax);
  assert.equal(computeCaseFee('DIRECT', 'maintenance', 100_000, PRICING_DEFAULTS)!.feeExclTax, 10_000);
  for (const s of ['new', 'accepted', 'in_progress', 'awaiting', 'completed']) assert.ok(!partnerNextStatuses(s).some((n) => n.status === 'completed'));
  assert.deepEqual(partnerNextStatuses('completed'), []);
});
