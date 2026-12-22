import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POST } from '../app/api/status/route';

test('申込状況APIはメール＋下4桁と受付番号＋電話の旧照会を拒否する', async () => {
  for (const body of [
    { email: 'person@example.net', tel: '1234' },
    { no: 'WB-00012', tel: '09012345678' },
  ]) {
    const response = await POST(new Request('https://buymo.me/api/status', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }));
    assert.equal(response.status, 400);
    const result = await response.json() as { ok?: boolean; cases?: unknown[]; error?: string };
    assert.equal(result.ok, false);
    assert.equal(result.cases, undefined);
    assert.match(result.error ?? '', /照会方法が変更/);
  }
});
