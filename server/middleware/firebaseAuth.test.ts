import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { verifyFirebaseJwtWithCerts } from './firebaseAuth';

function toBase64Url(input: string | Buffer): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf-8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function createSignedJwt(
  payload: Record<string, unknown>,
  privateKeyPem: string,
  kid = 'key-1'
): string {
  const header = toBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid }));
  const body = toBase64Url(JSON.stringify(payload));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${body}`);
  signer.end();
  const sig = signer.sign(privateKeyPem);
  return `${header}.${body}.${toBase64Url(sig)}`;
}

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const PROJECT_ID = 'lyrical-factor-4flln';
const NOW = 1_794_800_000;

test('verifies valid Firebase RS256 ID token and extracts claims', () => {
  const token = createSignedJwt(
    {
      aud: PROJECT_ID,
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      sub: 'user_abc123',
      iat: NOW - 60,
      exp: NOW + 3600,
      auth_time: NOW - 60,
      email: 'reader@example.com',
      email_verified: true,
      name: 'Ada Reader',
      firebase: { sign_in_provider: 'google.com' },
    },
    privateKey
  );

  const verified = verifyFirebaseJwtWithCerts(token, {
    projectId: PROJECT_ID,
    certsByKid: { 'key-1': publicKey },
    nowSec: NOW,
  });

  assert.equal(verified.uid, 'user_abc123');
  assert.equal(verified.email, 'reader@example.com');
  assert.equal(verified.emailVerified, true);
  assert.equal(verified.name, 'Ada Reader');
  assert.equal(verified.signInProvider, 'google.com');
});

test('rejects expired token, wrong audience, and tampered payload', () => {
  const expiredToken = createSignedJwt(
    {
      aud: PROJECT_ID,
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      sub: 'user_abc123',
      iat: NOW - 7200,
      exp: NOW - 10,
    },
    privateKey
  );

  assert.throws(
    () =>
      verifyFirebaseJwtWithCerts(expiredToken, {
        projectId: PROJECT_ID,
        certsByKid: { 'key-1': publicKey },
        nowSec: NOW,
      }),
    /expired/i
  );

  const wrongAudToken = createSignedJwt(
    {
      aud: 'other-project',
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      sub: 'user_abc123',
      iat: NOW - 30,
      exp: NOW + 300,
    },
    privateKey
  );

  assert.throws(
    () =>
      verifyFirebaseJwtWithCerts(wrongAudToken, {
        projectId: PROJECT_ID,
        certsByKid: { 'key-1': publicKey },
        nowSec: NOW,
      }),
    /audience mismatch/i
  );

  const validToken = createSignedJwt(
    {
      aud: PROJECT_ID,
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      sub: 'user_abc123',
      iat: NOW - 30,
      exp: NOW + 300,
    },
    privateKey
  );
  const [h, , s] = validToken.split('.');
  const tamperedBody = toBase64Url(
    JSON.stringify({
      aud: PROJECT_ID,
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      sub: 'attacker_uid',
      iat: NOW - 30,
      exp: NOW + 300,
    })
  );

  assert.throws(
    () =>
      verifyFirebaseJwtWithCerts(`${h}.${tamperedBody}.${s}`, {
        projectId: PROJECT_ID,
        certsByKid: { 'key-1': publicKey },
        nowSec: NOW,
      }),
    /signature/i
  );
});
