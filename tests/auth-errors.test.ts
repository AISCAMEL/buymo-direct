import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authErrorMessage, isNetworkAuthError } from '../lib/auth-errors';

const ascii = /[A-Za-z]{4,}/; // 英語の文がそのまま出ていないか

test('ログイン：認証エラーは日本語にする（英語・内部の文は出さない）', () => {
  const m = authErrorMessage({ code: 'invalid_credentials', message: 'Invalid login credentials', status: 400 }, 'login');
  assert.equal(m, 'メールアドレスまたはパスワードが正しくありません。');
  // code が無い古い形式でも同じ
  assert.equal(authErrorMessage(new Error('Invalid login credentials'), 'login'), m);
  assert.match(authErrorMessage({ code: 'email_not_confirmed', message: 'Email not confirmed' }, 'login'), /確認メール/);
  for (const e of [new Error('Something unexpected: JWT malformed'), { message: 'Database error querying schema', status: 500 }, null, 'x']) {
    const out = authErrorMessage(e, 'login');
    assert.doesNotMatch(out, ascii, out);
  }
});

test('ログイン：未登録・形式の誤りも「正しくありません」にまとめる（登録の有無を出し分けない）', () => {
  const a = authErrorMessage({ code: 'invalid_credentials', status: 400 }, 'login');
  const b = authErrorMessage({ code: 'user_not_found', status: 400 }, 'login');
  const c = authErrorMessage({ code: 'validation_failed', status: 400 }, 'login');
  assert.equal(a, b);
  assert.equal(a, c);
});

test('新規登録：登録済み・形式の誤り・登録停止は同じ文面', () => {
  const a = authErrorMessage({ code: 'user_already_exists', message: 'User already registered', status: 422 }, 'signup');
  const b = authErrorMessage({ code: 'email_address_invalid', status: 400 }, 'signup');
  const c = authErrorMessage({ code: 'signup_disabled', status: 422 }, 'signup');
  assert.equal(a, b);
  assert.equal(a, c);
  assert.match(authErrorMessage({ code: 'weak_password', message: 'Password should be at least 6 characters.' }, 'signup'), /6文字以上/);
});

test('回数制限・通信エラー', () => {
  assert.match(authErrorMessage({ code: 'over_email_send_rate_limit', status: 429 }, 'login'), /時間をおいて/);
  assert.match(authErrorMessage({ message: 'For security purposes, you can only request this after 47 seconds.', status: 429 }, 'signup'), /時間をおいて/);
  const net = { name: 'AuthRetryableFetchError', message: 'Failed to fetch', status: 0 };
  assert.equal(isNetworkAuthError(net), true);
  assert.equal(isNetworkAuthError(new TypeError('Failed to fetch')), true);
  assert.equal(isNetworkAuthError({ code: 'invalid_credentials' }), false);
  assert.match(authErrorMessage(net, 'reset_request'), /通信できません/);
});

test('新しいパスワードの設定：同じパスワード・期限切れのリンク', () => {
  assert.match(authErrorMessage({ code: 'same_password', message: 'New password should be different from the old password.' }, 'reset_update'), /同じパスワード/);
  assert.match(authErrorMessage({ name: 'AuthSessionMissingError', message: 'Auth session missing!' }, 'reset_update'), /有効期限/);
  assert.doesNotMatch(authErrorMessage(new Error('unexpected'), 'reset_update'), ascii);
});
