import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkLoginEmailCode, linkedLoginEmail, makeLoginEmailCode, nextSend, resetLogKey } from '../lib/login-email';
import { safeRedirectPath } from '../lib/safe-redirect';

const i = { userId: 'u1', currentEmail: 'line_Ux@line.noreply.buymo.me', newEmail: 'a@example.com' };
const T = 1_800_000_000_000;

test('確認コード：本人・同じメール・期限内だけ通る（小文字・空白・全角は許す）', () => {
  const c = makeLoginEmailCode(i, 's', T);
  assert.match(c, /^[2-9A-HJ-NP-Z]{8}$/);
  assert.ok(checkLoginEmailCode(i, c, 's', T + 20 * 60_000));
  assert.ok(checkLoginEmailCode(i, ` ${c.toLowerCase().slice(0, 4)} ${c.slice(4)} `, 's', T));
  assert.equal(checkLoginEmailCode(i, c, 's', T + 31 * 60_000), false);
  assert.equal(checkLoginEmailCode({ ...i, newEmail: 'b@example.com' }, c, 's', T), false);
  assert.equal(checkLoginEmailCode({ ...i, userId: 'u2' }, c, 's', T), false);
  assert.equal(checkLoginEmailCode({ ...i, currentEmail: 'a@example.com' }, c, 's', T), false);
  assert.equal(checkLoginEmailCode(i, '', 's', T), false);
  assert.equal(checkLoginEmailCode(i, c, '', T), false);
});

test('送信は1分に1通・1日10通まで。翌日は戻る', () => {
  let p = nextSend(null, T)!;
  assert.equal(nextSend(p, T + 59_000), null);
  for (let k = 1; k < 10; k++) p = nextSend(p, T + k * 60_000)!;
  assert.equal(p.n, 10);
  assert.equal(nextSend(p, T + 11 * 60_000), null);
  assert.equal(nextSend(p, T + 86_400_000)?.n, 1);
  assert.doesNotMatch(resetLogKey('a@example.com'), /example/);
});

test('LINEの控え：無ければ null、読めなければ例外（別の会員を作らない）', async () => {
  const svc = (row: unknown, error: unknown = null, email: string | null = 'a@example.com') => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error }) }) }) }),
    auth: { admin: { getUserById: async () => ({ data: { user: email ? { email } : null }, error: null }) } },
  }) as never;
  assert.equal(await linkedLoginEmail(svc(null), 'Ux'), null);
  assert.equal(await linkedLoginEmail(svc({ value: { user_id: 'u1' } }), 'Ux'), 'a@example.com');
  await assert.rejects(linkedLoginEmail(svc(null, { message: 'down' }), 'Ux'));
  await assert.rejects(linkedLoginEmail(svc({ value: { user_id: 'u1' } }, null, null), 'Ux'));
});

test('ログイン後の戻り先はサイト内だけ', () => {
  assert.equal(safeRedirectPath('/admin?x=1', '/'), '/admin?x=1');
  for (const v of ['//evil.example', '/\\evil.example', 'https://evil.example', 'javascript:alert(1)', '/\t/evil.example', '', null]) assert.equal(safeRedirectPath(v, '/d'), '/d');
});
