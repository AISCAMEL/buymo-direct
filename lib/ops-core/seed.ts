// 社内テストデータ（実在のお客様・店舗ではない）。テストモードの初期データと、通しのテストで使う。
import * as S from './service';
import type { Ctx } from './service';

export const TEST_MARK = '（テスト）';

/** 事業者4区分＋審査中をそろえる */
export async function seedPartners(c: Ctx) {
  const listing = await S.createPartner(c, { name: `見本自動車${TEST_MARK}`, kind: 'shop', prefecture: '福島県' });
  await S.setScreening(c, listing.id, 'approved', '社内テスト');
  const consent = await S.createContract(c, { type: 'listing_fee_consent', party_type: 'partner', party_id: listing.id });
  await S.sendContract(c, consent.id);
  await S.markSigned(c, consent.id, { name: '料金表への同意（テスト）.pdf', sha256: 'a'.repeat(64), path: 'test/listing-consent.pdf' });

  const fc = await S.createPartner(c, { name: `見本モータース${TEST_MARK}`, kind: 'shop', prefecture: '宮城県' });
  await S.setScreening(c, fc.id, 'approved', '社内テスト');
  const fk = await S.createContract(c, { type: 'franchise', party_type: 'partner', party_id: fc.id });
  await S.sendContract(c, fk.id);
  await S.markSigned(c, fk.id, { name: '加盟店契約（テスト）.pdf', sha256: 'b'.repeat(64), path: 'test/franchise.pdf' });

  const direct = await S.createPartner(c, { name: `BUYMO 福島いわき本店${TEST_MARK}`, kind: 'shop', is_direct: true, prefecture: '福島県' });
  const person = await S.createPartner(c, { name: `個人の出品者${TEST_MARK}`, kind: 'individual' });
  const pending = await S.createPartner(c, { name: `審査中の店${TEST_MARK}`, kind: 'shop', prefecture: '茨城県' });
  return { listing, fc, direct, person, pending };
}

/** isTest：本番DBで社内テストをするときは true（課金・実送信から外す）。テストモードの保存先は本番と別なので false で実際の動きを見る */
export async function seedApplications(c: Ctx, isTest = false) {
  const a = await S.submitApplication(c, { kind: 'kaitori', name: `山田 花子${TEST_MARK}`, phone: '090-0000-0001', email: 'test1@example.com', prefecture: '福島県', vehicle: { maker: 'トヨタ', model: 'アクア', year: 2018, mileage_km: 62000 }, is_test: isTest, source: 'test' });
  const b = await S.submitApplication(c, { kind: 'omakase', name: `佐藤 一郎${TEST_MARK}`, email: 'test2@example.com', line_linked: true, prefecture: '宮城県', vehicle: { maker: 'ホンダ', model: 'フィット', year: 2016, mileage_km: 88000 }, detail: { timing: '3か月以内', wish: '店頭で見てもらいたい' }, is_test: isTest, source: 'test' });
  return { kaitori: a.ok ? a.app : null, omakase: b.ok ? b.app : null };
}

/** テストモードの初期データ一式 */
export async function seedAll(c: Ctx) {
  const p = await seedPartners(c);
  const a = await seedApplications(c);
  await S.dispatch(c);
  return { ...p, ...a };
}
