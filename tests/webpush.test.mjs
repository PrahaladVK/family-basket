// Checks our hand-written Web Push encryption against an independent implementation (http_ece),
// and that VAPID signatures verify.
import assert from 'node:assert/strict';
import { createECDH, randomBytes, webcrypto } from 'node:crypto';
import ece from 'http_ece';
import { encryptPayload, vapidAuth, b64u } from '../worker/src/webpush.js';
import { genVapid } from '../scripts/gen-vapid.mjs';

// A fake "phone": its push keys
const ua = createECDH('prime256v1'); ua.generateKeys();
const authSecret = randomBytes(16);
const msg = JSON.stringify({ title: 'Amma added 3 items', body: 'milk, curd, 2 kg atta 🍚' });

const body = await encryptPayload(msg, ua.getPublicKey().toString('base64url'), authSecret.toString('base64url'));
const plain = ece.decrypt(Buffer.from(body), { version: 'aes128gcm', privateKey: ua, authSecret });
assert.equal(plain.toString('utf8'), msg);
console.log('✓ push payload decrypts correctly (RFC 8291)');

const v = await genVapid();
const header = await vapidAuth('https://web.push.apple.com/abc', { publicKey: v.publicKey, privateJwk: JSON.parse(v.privateJwk), subject: 'mailto:a@b.c' });
const [, t, k] = header.match(/^vapid t=([^,]+), k=(.+)$/);
assert.equal(k, v.publicKey);
const [h, c, s] = t.split('.');
const claims = JSON.parse(Buffer.from(c, 'base64url'));
assert.equal(claims.aud, 'https://web.push.apple.com');
assert.ok(claims.exp > Date.now() / 1000 && claims.exp < Date.now() / 1000 + 86400);
const pub = await webcrypto.subtle.importKey('raw', b64u.decode(v.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
assert.ok(await webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, b64u.decode(s), new TextEncoder().encode(`${h}.${c}`)));
console.log('✓ VAPID signature verifies (RFC 8292)');
