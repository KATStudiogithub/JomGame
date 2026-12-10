import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  verifyPassword,
  verifyPlainPasswordConstantTime,
  signAdminToken,
  verifyAdminToken,
  extractBearerToken
} from './adminAuth';

test('hashPassword and verifyPassword validate matching passwords and reject wrong passwords', async () => {
  const hash1 = await hashPassword('RahsiaKuat2026!');
  const hash2 = await hashPassword('RahsiaKuat2026!');

  assert.ok(hash1.startsWith('pbkdf2_sha256$100000$'));
  assert.notEqual(hash1, hash2, 'Salted hashes must be unique');

  assert.equal(await verifyPassword('RahsiaKuat2026!', hash1), true);
  assert.equal(await verifyPassword('RahsiaKuat2026!', hash2), true);
  assert.equal(await verifyPassword('SalahKataLaluan', hash1), false);
  assert.equal(await verifyPassword('', hash1), false);
  assert.equal(await verifyPassword('RahsiaKuat2026!', 'invalid-hash'), false);
});

test('verifyPlainPasswordConstantTime checks exact env passwords securely', async () => {
  assert.equal(await verifyPlainPasswordConstantTime('AdminPass#99', 'AdminPass#99'), true);
  assert.equal(await verifyPlainPasswordConstantTime('AdminPass#98', 'AdminPass#99'), false);
  assert.equal(await verifyPlainPasswordConstantTime('', 'AdminPass#99'), false);
});

test('signAdminToken and verifyAdminToken accept valid tokens and reject tampered/expired tokens', async () => {
  const secret = 'test-signing-secret-key-32-bytes-minimum';
  const { token, expiresAt } = await signAdminToken(secret, 3600);

  assert.ok(expiresAt > Date.now());

  const validResult = await verifyAdminToken(token, secret);
  assert.equal(validResult.valid, true);
  assert.equal(validResult.expiresAt, expiresAt);

  // Tampered payload
  const [payloadPart, sigPart] = token.split('.');
  const tamperedToken = `${payloadPart}x.${sigPart}`;
  assert.equal((await verifyAdminToken(tamperedToken, secret)).valid, false);

  // Wrong secret
  assert.equal((await verifyAdminToken(token, 'wrong-secret')).valid, false);

  // Expired token
  const expired = await signAdminToken(secret, -10);
  assert.equal((await verifyAdminToken(expired.token, secret)).valid, false);
});

test('extractBearerToken parses Bearer Authorization header cleanly', () => {
  assert.equal(extractBearerToken('Bearer abc.def'), 'abc.def');
  assert.equal(extractBearerToken('bearer   token123  '), 'token123');
  assert.equal(extractBearerToken('Basic xyz'), null);
  assert.equal(extractBearerToken(null), null);
});
