// Creates the key pair that identifies your notification server to Apple/Google push services.
import { webcrypto as c } from 'node:crypto';
export async function genVapid() {
  const kp = await c.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const raw = Buffer.from(await c.subtle.exportKey('raw', kp.publicKey));
  const jwk = await c.subtle.exportKey('jwk', kp.privateKey);
  return { publicKey: raw.toString('base64url'), privateJwk: JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }) };
}
