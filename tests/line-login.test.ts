import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeOAuthState, readOAuthState } from '../lib/oauth-state';
import { isAllowedReturnOrigin, lineCallbackOrigins, lineRelayOrigin } from '../lib/line-login';

const S = 'secret';

test('LINEに登録済みのアドレスと中継先（本番）', () => {
  assert.deepEqual(lineCallbackOrigins(), ['https://buymo.me', 'https://buymo-direct.vercel.app']);
  assert.equal(lineRelayOrigin(), 'https://buymo.me');
});

test('戻してよいアドレス：本番・BUYMOのプレビューだけ（よそのサイト・似せたアドレスは不可）', () => {
  assert.ok(isAllowedReturnOrigin('https://buymo.me'));
  assert.ok(isAllowedReturnOrigin('https://buymo-direct-oivsftnbx-ais-projects-32d56b50.vercel.app'));
  assert.ok(isAllowedReturnOrigin('https://buymo-direct-git-claude-line-login-ais-projects-32d56b50.vercel.app'));
  assert.ok(!isAllowedReturnOrigin('https://evil.example'));
  assert.ok(!isAllowedReturnOrigin('https://buymo-direct-x-ais-projects-32d56b50.vercel.app.evil.example'));
  assert.ok(!isAllowedReturnOrigin('http://buymo-direct-x-ais-projects-32d56b50.vercel.app'));
  assert.ok(!isAllowedReturnOrigin('https://buymo-direct-x-other-team.vercel.app'));
  assert.ok(!isAllowedReturnOrigin(''));
});

test('中継の戻り先は署名つきの state に入り、書きかえると通らない', () => {
  const o = 'https://buymo-direct-abc123-ais-projects-32d56b50.vercel.app';
  const st = makeOAuthState('/dashboard', S, Date.now(), o);
  assert.deepEqual(readOAuthState(st, S), { redirect: '/dashboard', returnOrigin: o });
  const [p, mac] = st.split('.');
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, 'base64url').toString()), o: 'https://evil.example' })).toString('base64url');
  assert.equal(readOAuthState(`${forged}.${mac}`, S), null);
  // 戻り先なし（本番から直接）は今までどおり
  assert.deepEqual(readOAuthState(makeOAuthState('/', S), S), { redirect: '/' });
});

test('LINEログインのシークレット：ログイン専用の名前を優先し、前後の空白を取り除く', async () => {
  const { lineLoginChannelSecret, lineLoginChannelId, lineLoginSecretSource } = await import('../lib/line-login');
  const keep = { ...process.env };
  try {
    process.env.LINE_CHANNEL_SECRET = 'relay-secret';
    process.env.LINE_CHANNEL_ID = '111';
    delete process.env.LINE_LOGIN_CHANNEL_SECRET;
    delete process.env.LINE_LOGIN_CHANNEL_ID;
    assert.equal(lineLoginChannelSecret(), 'relay-secret');
    assert.equal(lineLoginSecretSource(), 'LINE_CHANNEL_SECRET');
    process.env.LINE_LOGIN_CHANNEL_SECRET = '  login-secret\n';
    process.env.LINE_LOGIN_CHANNEL_ID = ' 2011748468 ';
    assert.equal(lineLoginChannelSecret(), 'login-secret');
    assert.equal(lineLoginChannelId(), '2011748468');
    assert.equal(lineLoginSecretSource(), 'LINE_LOGIN_CHANNEL_SECRET');
    process.env.LINE_LOGIN_CHANNEL_SECRET = '   ';
    assert.equal(lineLoginChannelSecret(), 'relay-secret');
  } finally {
    process.env = keep;
  }
});
