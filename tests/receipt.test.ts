import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatReceiptNumber, statusLookupSeed, toReceipt } from '../lib/receipt';

test('受付番号は旧形式も照合できる大文字・共通書式で表示する', () => {
  assert.equal(formatReceiptNumber('cs-7015'), 'CS-7015');
  assert.equal(formatReceiptNumber('WB-00012'), 'WB-00012');
  assert.equal(formatReceiptNumber('7A6602BD'), '7A6602BD');
  assert.equal(formatReceiptNumber(''), null);
  assert.equal(toReceipt({ caseId: 'cs-7015', mail: 'sent' }).caseId, 'CS-7015');
});

test('照会控えは確認済みメールと署名済み証明だけを受け取る', () => {
  assert.deepEqual(statusLookupSeed(' USER@buymo.me ', 'proof'), { e: 'user@buymo.me', proof: 'proof' });
  assert.equal(statusLookupSeed('', 'proof'), null);
  assert.equal(statusLookupSeed('user@buymo.me', ''), null);
});
