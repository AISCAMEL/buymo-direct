// 査定の入口（/api/valuation・/api/appraisal）の入力検証と、販売者リンクの署名の堅さ。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { checkVehicle, checkPhone, checkEmail, checkPhotos, checkDiagnosis, appraisalPhotoPrefix, clip, isUuid, MAX_MILEAGE_KM } from '../lib/appraisal-input';
import { signLink, verifyLink } from '../lib/seller-journey/core';

const NOW = new Date('2026-12-16T00:00:00Z');

test('車両：メーカー必須・年式は1950〜来年・走行距離は0〜200万km。長すぎる名前は切り、状態は決まった値だけ', () => {
  const ok = checkVehicle({ maker: ' トヨタ ', model: 'プリウス', year: '2018', mileageKm: 52000.4, condition: 'excellent' }, NOW);
  assert.deepEqual(ok, { ok: true, value: { maker: 'トヨタ', model: 'プリウス', year: 2018, mileageKm: 52000, condition: 'excellent' } });
  assert.equal(checkVehicle({ maker: '', year: 2018, mileageKm: 1 }, NOW).ok, false);
  assert.equal(checkVehicle({ maker: 'トヨタ', year: 1949, mileageKm: 1 }, NOW).ok, false);
  assert.equal(checkVehicle({ maker: 'トヨタ', year: 2028, mileageKm: 1 }, NOW).ok, false);
  assert.equal(checkVehicle({ maker: 'トヨタ', year: 2027, mileageKm: 1 }, NOW).ok, true);
  assert.equal(checkVehicle({ maker: 'トヨタ', year: 2018.5, mileageKm: 1 }, NOW).ok, false);
  assert.equal(checkVehicle({ maker: 'トヨタ', year: 2018, mileageKm: -1 }, NOW).ok, false);
  assert.equal(checkVehicle({ maker: 'トヨタ', year: 2018, mileageKm: MAX_MILEAGE_KM + 1 }, NOW).ok, false);
  assert.equal(checkVehicle({ maker: 'トヨタ', year: 2018, mileageKm: 'abc' }, NOW).ok, false);
  const long = checkVehicle({ maker: 'あ'.repeat(100), model: 'い'.repeat(200), year: 2018, mileageKm: 1, condition: '<script>' }, NOW);
  assert.ok(long.ok && long.value.maker.length === 40 && long.value.model!.length === 80 && long.value.condition === 'good');
  // 買取LPの「10年以前」は今年−11年を送る → 受け付ける
  assert.equal(checkVehicle({ maker: 'その他', year: NOW.getFullYear() - 11, mileageKm: 120000 }, NOW).ok, true);
});

test('電話番号：国内形式を受け付け、架空パターンや桁・文字の不正を断る', () => {
  assert.equal(checkPhone('090-3210-8765'), '090-3210-8765');
  assert.equal(checkPhone('０９０ー３２１０ー８７６５'), '090-3210-8765');
  assert.equal(checkPhone('+81 50 1721 5674'), '+81 50 1721 5674');
  assert.equal(checkPhone('12345'), null);
  assert.equal(checkPhone('090-1234-abcd'), null);
  assert.equal(checkPhone('0'.repeat(31)), null);
  for (const phone of ['0000000000', '1111111111', '090-0000-0000', '080-1111-2222', '111-1111-1111', '0123456789', '090-1234-567', '090-1234-5678']) {
    assert.equal(checkPhone(phone), null, phone);
  }
  assert.equal(checkPhone('090-3210-8765'), '090-3210-8765');
  assert.equal(checkPhone(undefined), null);
});

test('メール：空は任意（null）、形式違いは false', () => {
  assert.equal(checkEmail(''), null);
  assert.equal(checkEmail(' A@buymo.me '), 'a@buymo.me');
  assert.equal(checkEmail('a@b'), false);
  assert.equal(checkEmail(`${'a'.repeat(250)}@buymo.me`), false);
  for (const email of ['a@example.com', 'a@example.net', 'a@example.test', 'a@fake.example.com', 'a@mailinator.com', 'a@10minutemail.com', 'broken..dot@buymo.me', 'a..b@buymo.me']) {
    assert.equal(checkEmail(email), false, email);
  }
});

test('写真：自社の保存先の URL だけ・20枚まで・説明は40字まで', () => {
  const prefix = appraisalPhotoPrefix('https://x.supabase.co/')!;
  assert.equal(prefix, 'https://x.supabase.co/storage/v1/object/public/listing-images/appraisals/');
  const good = Array.from({ length: 25 }, (_, i) => ({ url: `${prefix}s/${i}.jpg`, caption: 'あ'.repeat(60) }));
  const out = checkPhotos([{ url: 'https://evil.example/x.jpg' }, { url: `${prefix}../../secret` }, { url: 123 }, null, ...good], prefix);
  assert.equal(out.length, 20);
  assert.ok(out.every((p) => p.url.startsWith(prefix) && p.caption!.length === 40));
  assert.deepEqual(checkPhotos('x', prefix), []);
  assert.deepEqual(checkPhotos(good, null), []);
});

test('診断などの自由項目：キー30個・値200字まで、入れ子は捨てる', () => {
  const big = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`k${i}`, 'v'.repeat(300)]));
  const d = checkDiagnosis({ ...big, nested: { a: 1 } });
  assert.equal(Object.keys(d).length, 30);
  assert.ok(Object.values(d).every((v) => v.length === 200));
  assert.deepEqual(checkDiagnosis([1, 2]), {});
  assert.deepEqual(checkDiagnosis({ ok: true, n: 3 }), { ok: 'true', n: '3' });
});

test('共通：clip と isUuid', () => {
  assert.equal(clip('  ab  ', 1), 'a');
  assert.equal(clip('   ', 5), null);
  assert.equal(isUuid('3f2b8c1e-1a2b-4c3d-8e9f-0a1b2c3d4e5f'), true);
  assert.equal(isUuid('3f2b8c1e1a2b4c3d8e9f0a1b2c3d4e5f0000'), false);
  assert.equal(isUuid('../../etc/passwd'), false);
});

test('販売者リンク：期限の欄が数字でない署名は（鍵が正しくても）通さない', () => {
  const id = '3f2b8c1e-1a2b-4c3d-8e9f-0a1b2c3d4e5f';
  const secret = 'test-secret';
  const good = signLink(id, secret, new Date(NOW.getTime() + 86_400_000), 'jti1');
  assert.equal(verifyLink(good, id, secret, NOW).ok, true);
  // 期限が数字でない本文に正しい署名をつけたもの（以前は「期限切れでない」と扱われた）
  const body = `${id}.never.jti1`;
  const sig = createHmac('sha256', secret).update(body).digest('base64url').slice(0, 32);
  assert.deepEqual(verifyLink(`${Buffer.from(body).toString('base64url')}.${sig}`, id, secret, NOW), { ok: false, error: 'bad' });
  // jti の無いもの
  const body2 = `${id}.${Math.floor(NOW.getTime() / 1000) + 3600}.`;
  const sig2 = createHmac('sha256', secret).update(body2).digest('base64url').slice(0, 32);
  assert.deepEqual(verifyLink(`${Buffer.from(body2).toString('base64url')}.${sig2}`, id, secret, NOW), { ok: false, error: 'bad' });
  assert.deepEqual(verifyLink('garbage', id, secret, NOW), { ok: false, error: 'bad' });
});
