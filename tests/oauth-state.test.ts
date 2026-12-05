import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeOAuthState, readOAuthState } from '../lib/oauth-state';

const S = 'secret';

test('署名つきの state から戻り先を取り出せる（Cookieが無くても）', () => {
  const st = makeOAuthState('/listings/abc/contact?intent=visit', S);
  assert.deepEqual(readOAuthState(st, S), { redirect: '/listings/abc/contact?intent=visit' });
});

test('書きかえ・別の秘密・期限切れは通さない', () => {
  const st = makeOAuthState('/messages', S, 1_000_000);
  assert.equal(readOAuthState(st.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')), S, 1_000_000), null);
  assert.equal(readOAuthState(st, 'other', 1_000_000), null);
  assert.equal(readOAuthState(st, S, 1_000_000 + 16 * 60 * 1000), null);
  assert.equal(readOAuthState('garbage', S), null);
});

test('外部への戻り先は / に置きかえる', () => {
  assert.deepEqual(readOAuthState(makeOAuthState('//evil.example', S), S), { redirect: '/' });
});
