import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inquiryResultUrl, parseInquiryResult } from '../lib/leads/admin-result';

const ID = '0f8b7c1e-1234-4abc-9def-0123456789ab';

test('操作の結果：一覧ではそのカードへ戻り、カードにも結果を出す', () => {
  const u = inquiryResultUrl({ ok: true, msg: '状態を「査定中」にしました', anchor: ID });
  assert.equal(u, `/admin/inquiries?r=${encodeURIComponent('ok:状態を「査定中」にしました')}&lead=${ID}#${ID}`);
});

test('操作の結果：詳細から押したら詳細に戻る', () => {
  assert.equal(inquiryResultUrl({ ok: false, msg: 'x', anchor: ID }, 'detail'), `/admin/inquiries/${ID}?r=${encodeURIComponent('ng:x')}`);
});

test('操作の結果：申込が分からないとき・おかしな値は一覧の上部だけ', () => {
  assert.equal(inquiryResultUrl({ ok: false, msg: '管理者だけが操作できます' }, 'detail'), `/admin/inquiries?r=${encodeURIComponent('ng:管理者だけが操作できます')}`);
  assert.ok(!inquiryResultUrl({ ok: true, msg: 'a', anchor: '../x' }).includes('../x'));
});

test('?r= の読み取り', () => {
  assert.deepEqual(parseInquiryResult('ok:できました'), { ok: true, msg: 'できました' });
  assert.deepEqual(parseInquiryResult('ng:だめ'), { ok: false, msg: 'だめ' });
  assert.equal(parseInquiryResult(undefined), null);
  assert.equal(parseInquiryResult('ok:' + 'あ'.repeat(300))?.msg.length, 200);
});
