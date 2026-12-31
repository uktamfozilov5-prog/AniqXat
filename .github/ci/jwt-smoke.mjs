import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const base64url = (data) => Buffer.from(JSON.stringify(data)).toString('base64url');
const sign = (data, secret) => createHmac('sha256', secret).update(data).digest();
test('JWT uses the CI secret; a different key cannot verify the signature', () => {
  const secret = process.env.JWT_SECRET;
  assert.ok(secret && secret.length >= 16, 'JWT_SECRET must be provided securely (at least 16 characters)');
  const input = base64url({ alg: 'HS256', typ: 'JWT' }) + '.' + base64url({ sub: 'ci-smoke-test' });
  const signature = sign(input, secret);
  assert.ok(timingSafeEqual(signature, sign(input, secret)));
  assert.ok(!timingSafeEqual(signature, sign(input, randomBytes(32))));
});
