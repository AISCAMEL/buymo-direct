import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createStatusChallenge,
  createStatusOtpCode,
  createStatusProof,
  readStatusChallenge,
  statusChallengeMatches,
  statusOtpLifetimeMs,
  verifyStatusProof,
} from '../lib/status-otp';

const SECRET = 'unit-test-only-secret';
const NOW = 1_800_000_000_000;

test('申込状況OTPは6桁で、確認期限内だけ利用できる', () => {
  const code = createStatusOtpCode();
  assert.match(code, /^\d{6}$/);
  const token = createStatusChallenge('Person@example.net', code, SECRET, NOW);
  const challenge = readStatusChallenge(token, SECRET, NOW + statusOtpLifetimeMs - 1);
  assert.ok(challenge);
  assert.equal(statusChallengeMatches(challenge, code, SECRET), true);
  assert.equal(statusChallengeMatches(challenge, '000000', SECRET), false);
  assert.equal(readStatusChallenge(token, SECRET, NOW + statusOtpLifetimeMs), null);
});

test('OTPチャレンジは改ざんできず、コードハッシュを復号不能な状態で保護する', () => {
  const token = createStatusChallenge('Person@example.net', '123456', SECRET, NOW);
  assert.equal(readStatusChallenge(`${token}x`, SECRET, NOW), null);
  assert.equal(readStatusChallenge(token, 'other-secret', NOW), null);
  assert.equal(token.includes('123456'), false);
});

test('確認済みメールの証明は改ざんと期限切れを拒否する', () => {
  const proof = createStatusProof('Person@example.net', SECRET, NOW);
  assert.equal(verifyStatusProof(proof, SECRET, NOW), 'person@example.net');
  assert.equal(verifyStatusProof(proof, 'other-secret', NOW), null);
  assert.equal(verifyStatusProof(proof, SECRET, NOW + 15 * 60_000), null);
});
